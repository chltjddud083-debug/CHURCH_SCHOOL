/* 월·수 담당자 폰 푸시 발송 (GitHub Actions에서 실행)
   - 서비스 계정 키는 환경변수 FIREBASE_SERVICE_ACCOUNT(JSON 문자열)로만 받는다.
   - 다가오는 주일 담당자(church_week_kinder/elem의 staff)와 이름이 맞는 회원의
     fcmTokens 로 FCM v1 data 메시지를 보낸다. */
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const DB = 'https://churchschool-7aad6-default-rtdb.firebaseio.com';
export const PROJECT = 'churchschool-7aad6';

export function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
/* 이름 비교용: 공백·괄호 설명·선생님/교사 호칭·끝의 b/s 표시를 뗀다 */
export function nameKey(raw) {
  return norm(String(raw || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/선생님|교사/g, '')
    .replace(/[·.,]/g, ''))
    .replace(/([가-힣])[bs]$/i, '$1');
}
/* "홍길동 선생님", "홍길동·김철수", "홍길동 김철수" 같은 표기에서 이름만 뽑는다 */
export function staffNames(raw) {
  return String(raw || '')
    .split(/[·,/&+]|\s+및\s+|\s+/)
    .map((x) => nameKey(x))
    .filter(Boolean);
}
export function pad(n) { return (n < 10 ? '0' : '') + n; }
export function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
/* KST 기준 다가오는 주일이 속한 주의 월요일 키 */
export function mondayKeyKst(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600 * 1000);
  const x = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate());
}
export function addDays(key, n) {
  const p = key.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}
/* 회원의 fcmTokens 에서 [{ key(토큰키), token, ua }] 를 만든다.
   옛 기록처럼 토큰이 문자열이거나 배열이어도 읽는다. */
export function tokenItemsOf(u) {
  const raw = (u && u.fcmTokens) || {};
  const entries = Array.isArray(raw) ? raw.map((t, i) => [String(i), t]) : Object.entries(raw);
  return entries
    .map(([key, t]) => ({
      key,
      token: typeof t === 'string' ? t : (t && t.token ? String(t.token) : ''),
      ua: t && t.ua ? String(t.ua) : '',
    }))
    .filter((t) => t.token);
}
/* Firebase는 배열을 숫자 키 객체로 돌려줄 수 있어 담당자 목록을 배열로 맞춘다 */
export function staffList(raw) {
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (raw && typeof raw === 'object') {
    if (raw.role || raw.name) return [raw];
    return Object.entries(raw)
      .sort((a, b) => (Number(a[0]) - Number(b[0])) || String(a[0]).localeCompare(String(b[0])))
      .map(([, v]) => v)
      .filter(Boolean);
  }
  return [];
}
/* 소속을 부서 코드로: 유치/초등이 분명할 때만 그 부서, 유초등·중고등·미지정·코드값은
   앱 안 담당자 알림(notify.js)과 같이 양쪽 모두 본다. 코드값(elem/kinder)도 읽는다. */
export function deptDiv(dept) {
  const d = norm(dept).toLowerCase();
  if (!d || d.includes('유초등') || d.includes('중고등')) return '';
  if (d === 'kinder' || d.includes('유치')) return 'kinder';
  if (d === 'elem' || d.includes('초등')) return 'elem';
  return '';
}
function prefOff(v) { return v === false || v === 'false' || v === 0; }
/* 담당자 목록과 회원 목록에서 보낼 대상을 만든다. 제외 사유도 함께 세어 로그에 남긴다.
   같은 이름의 회원이 여러 명이면 부서가 분명히 반대인 사람만 빼고 모두에게 보낸다. */
export function pickTargetsDetailed(users, weeks) {
  const byName = new Map();
  for (const [key, u] of Object.entries(users || {})) {
    if (!u || u.deletedAt || !u.name) continue;
    const tokenItems = tokenItemsOf(u);
    const nn = nameKey(u.name);
    const arr = byName.get(nn) || [];
    arr.push({
      key, name: u.name, dept: u.dept || '', div: deptDiv(u.dept),
      off: !!(u.pushPrefs && prefOff(u.pushPrefs.duty)),
      tokens: tokenItems.map((t) => t.token), tokenItems,
    });
    byName.set(nn, arr);
  }
  const out = [];
  const seen = new Set();
  const excluded = { noMatch: 0, off: 0, dept: 0, noToken: 0 };
  const staffCounts = {};
  const DIVS = { kinder: '유치부', elem: '초등부' };
  for (const [div, rawStaff] of Object.entries(weeks || {})) {
    const staff = staffList(rawStaff);
    staffCounts[div] = staff.length;
    for (const s of staff) {
      if (!s || !s.name) continue;
      const role = String(s.role || '담당').trim() || '담당';
      for (const name of staffNames(s.name)) {
        const cands = byName.get(name) || [];
        if (!cands.length) { excluded.noMatch++; continue; }
        for (const u of cands) {
          if (u.off) { excluded.off++; continue; }
          if (u.div && u.div !== div) { excluded.dept++; continue; }
          if (!u.tokenItems.length) { excluded.noToken++; continue; }
          const id = u.key + '|' + div + '|' + role + '|' + name;
          if (seen.has(id)) continue;
          seen.add(id);
          out.push({ key: u.key, userKey: u.key, name: u.name, dept: DIVS[div], div, role, tokens: u.tokens, tokenItems: u.tokenItems });
        }
      }
    }
  }
  return { targets: out, excluded, staffCounts };
}
export function pickTargets(users, weeks) {
  return pickTargetsDetailed(users, weeks).targets;
}

/* 공지 푸시 대상: 공지 알림 켠(기본 켜짐) 토큰 보유 회원. target이 kinder/elem이면 그 부서+유초등부만.
   제외 사유별 인원도 함께 세어 발송 로그에 남긴다. */
export function pickNoticeTargetsDetailed(users, target) {
  const DIVS = { kinder: '유치부', elem: '초등부' };
  const out = [];
  const excluded = { deleted: 0, off: 0, dept: 0, noToken: 0 };
  for (const [key, u] of Object.entries(users || {})) {
    if (!u || !u.name) continue;
    if (u.deletedAt) { excluded.deleted++; continue; }
    if (u.pushPrefs && prefOff(u.pushPrefs.notice)) { excluded.off++; continue; }
    const ud = deptDiv(u.dept); if (target && DIVS[target] && ud && ud !== target) { excluded.dept++; continue; }
    const tokenItems = tokenItemsOf(u);
    if (tokenItems.length) out.push({ key, name: u.name, tokens: tokenItems.map((t) => t.token), tokenItems });
    else excluded.noToken++;
  }
  return { targets: out, excluded };
}
export function pickNoticeTargets(users, target) {
  return pickNoticeTargetsDetailed(users, target).targets;
}

/* 공지 대기 기록 처리 판단: 대상 0명/전부 실패면 지우지 않고 재시도하되 횟수를 제한한다.
   워크플로가 10분마다 도므로 12회 = 약 2시간까지 재시도한다. */
export const QUEUE_MAX_TRIES = 12;
export function queueDecision({ targetCount, sent, failed, tries }) {
  const next = (tries || 0) + 1;
  if (sent > 0) return { keep: false, tries: next, reason: failed ? '일부 실패했지만 발송됨' : '발송 완료' };
  const why = targetCount === 0 ? '대상 0명' : '전부 실패';
  if (next >= QUEUE_MAX_TRIES) return { keep: false, tries: next, reason: why + ' — 재시도 ' + next + '회 초과로 포기' };
  return { keep: true, tries: next, reason: why + ' — 재시도 예정 (' + next + '/' + QUEUE_MAX_TRIES + ')' };
}

/* 담당자 알림 지연 방지: 월·수 09:00 예약(GitHub cron)이 밀리거나 빠지면
   5분마다 도는 공지 대기열 실행에서 09:05~12:00(KST) 사이에 다시 보낸다.
   발송 기록(church_push_duty_sent/<날짜>)이 완료면 다시 보내지 않아 중복이 없다. */
export function kstDateKey(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600 * 1000);
  return kst.getUTCFullYear() + '-' + pad(kst.getUTCMonth() + 1) + '-' + pad(kst.getUTCDate());
}
export function dutyRetryWindow(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600 * 1000);
  const day = kst.getUTCDay();
  const mins = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  return (day === 1 || day === 3) && mins >= 9 * 60 + 5 && mins < 12 * 60;
}
export const DUTY_MAX_TRIES = 12;
export function dutyDecision({ record, targetCount, sent, failed }) {
  const tries = ((record && record.tries) || 0) + 1;
  if (sent > 0) return { done: true, tries, reason: failed ? '일부 실패했지만 발송됨' : '발송 완료' };
  const why = targetCount === 0 ? '대상 0명' : '전부 실패';
  if (tries >= DUTY_MAX_TRIES) return { done: true, tries, reason: why + ' — 재시도 ' + tries + '회 초과로 포기' };
  return { done: false, tries, reason: why + ' — 재시도 예정 (' + tries + '/' + DUTY_MAX_TRIES + ')' };
}

/* 시크릿에 붙여넣을 때 private_key 안 줄바꿈이 실제 줄바꿈(제어문자)으로
   들어가 JSON 파싱이 깨질 수 있어, 문자열 안 제어문자를 이스케이프해 다시 파싱한다 */
export function parseServiceAccount(raw) {
  let sa;
  try { sa = JSON.parse(raw); } catch (e) {
    let out = '', inStr = false, esc = false;
    for (const ch of String(raw)) {
      if (inStr && !esc && ch < ' ') {
        out += ch === '\n' ? '\\n' : ch === '\r' ? '\\r' : ch === '\t' ? '\\t'
          : '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0');
        continue;
      }
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\' && inStr) esc = true;
      else if (ch === '"') inStr = !inStr;
    }
    sa = JSON.parse(out);
  }
  if (sa && typeof sa.private_key === 'string') sa.private_key = sa.private_key.replace(/\\n/g, '\n');
  return sa;
}

async function accessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  });
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + sig }),
  });
  if (!res.ok) throw new Error('OAuth 실패 ' + res.status);
  return (await res.json()).access_token;
}
async function dbReq(path, tok, method, body) {
  const res = await fetch(DB + '/' + path + '.json', {
    method,
    headers: { Authorization: 'Bearer ' + tok, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error('DB ' + method + ' 실패 ' + path + ' ' + res.status);
  return res.json();
}
async function dbGet(path, tok) {
  const res = await fetch(DB + '/' + path + '.json', { headers: { Authorization: 'Bearer ' + tok } });
  if (!res.ok) throw new Error('DB 읽기 실패 ' + path + ' ' + res.status);
  return res.json();
}
/* 공지 알림 제목: 상태바에 앱 이름과 공지 제목이 먼저 보이게 한다.
   제목이 없으면 '공지사항'으로, 이미 앱 이름이 붙어 있으면 그대로 둔다. */
export const APP_NAME = '광양교회 교회학교';
export function noticePushTitle(title) {
  const t = String(title || '').replace(/^📢\s*/, '').trim();
  if (!t) return APP_NAME + ' · 공지사항';
  if (t === APP_NAME || t.startsWith(APP_NAME + ' ·')) return t;
  return APP_NAME + ' · ' + t;
}
/* 알림 클릭 딥링크: 공지는 공지 팝업, 담당자는 주일 교회학교 화면으로 */
export function pushLink(kind, div, date) {
  if (kind === 'notice') return './index.html?push=notice';
  if (kind === 'duty') return './index.html?tab=weekly&div=' + (div === 'kinder' ? 'kinder' : 'elem') + (date ? '&date=' + date : '');
  return './index.html';
}
/* FCM v1 오류 응답을 해석한다: { status, statusName, errorCode, code, message, unregistered }.
   만료/무효 토큰: errorCode UNREGISTERED 또는 HTTP 404 / status NOT_FOUND */
export function isExpiredToken(status, errorCode, statusName) {
  const ec = String(errorCode || '').toUpperCase();
  const sn = String(statusName || '').toUpperCase();
  return ec === 'UNREGISTERED' || ec === 'NOT_REGISTERED' || Number(status) === 404 || sn === 'NOT_FOUND';
}
export function parseFcmError(status, body) {
  let j = null;
  if (body && typeof body === 'object') j = body;
  else if (typeof body === 'string' && body.trim()) {
    try { j = JSON.parse(body); } catch (e) { j = null; }
  }
  const err = j && typeof j === 'object' && j.error && typeof j.error === 'object' ? j.error : {};
  let errorCode = '';
  for (const d of Array.isArray(err.details) ? err.details : []) {
    if (d && d.errorCode) { errorCode = String(d.errorCode); break; }
  }
  const statusName = err.status ? String(err.status) : '';
  let message = err.message ? String(err.message) : '';
  if (!message && typeof body === 'string') message = body.trim().slice(0, 200);
  const code = errorCode || statusName || '';
  return {
    status: Number(status) || 0,
    statusName,
    errorCode,
    code,
    message,
    unregistered: isExpiredToken(status, errorCode, statusName),
  };
}
/* 민감한 토큰 원문은 로그에 남기지 않는다 (메시지 안에 섞여 있을 때도 앞뒤만 남김) */
export function maskToken(token) {
  const t = String(token || '');
  if (t.length <= 12) return t.slice(0, 2) + '…';
  return t.slice(0, 6) + '…' + t.slice(-4);
}
/* 삭제할 토큰 경로: church_users/<userKey>/fcmTokens/<tokenKey> */
export function tokenDeletePath(userKey, tokenKey) {
  return 'church_users/' + encodeURIComponent(userKey) + '/fcmTokens/' + encodeURIComponent(tokenKey);
}
/* 지연 없이 닿게 모든 플랫폼 최고 우선순위로 보낸다.
   webpush Urgency high + TTL, Android priority high, iOS apns-priority 10. */
export function buildMessage(token, title, body, kind, div, date) {
  return { message: {
    token,
    data: { title, body, kind: kind || '', url: pushLink(kind, div, date) },
    android: { priority: 'high', ttl: '86400s' },
    apns: { headers: { 'apns-priority': '10', 'apns-push-type': 'alert' } },
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  } };
}
async function sendOne(tok, token, title, body, kind, div, date) {
  let res;
  try {
    res = await fetch('https://fcm.googleapis.com/v1/projects/' + PROJECT + '/messages:send', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildMessage(token, title, body, kind, div, date)),
    });
  } catch (e) {
    return { ok: false, status: 0, code: 'NETWORK', message: (e && e.message) || String(e), unregistered: false };
  }
  if (res.ok) return { ok: true, status: res.status, code: '', message: '', unregistered: false };
  let text = '';
  try { text = await res.text(); } catch (e) {}
  const p = parseFcmError(res.status, text);
  return { ok: false, status: res.status, code: p.code, message: p.message, unregistered: p.unregistered };
}

function logFailure(kindLabel, userKey, item, r) {
  const ua = String((item && item.ua) || '').slice(0, 120);
  let message = String((r && r.message) || '').slice(0, 200);
  if (item && item.token) message = message.split(item.token).join(maskToken(item.token));
  console.log('  ✗ ' + kindLabel + ' 실패 — 회원', userKey || '?', '/ 토큰키', (item && item.key) || '?',
    '| 상태', (r && r.status) || '-', (r && r.code ? '(' + r.code + ')' : ''),
    '| 메시지:', message || '(없음)',
    '| UA:', ua || '(없음)', /SamsungBrowser/i.test(ua) ? '[SamsungBrowser]' : '');
}
/* 만료/무효 토큰은 해당 회원의 fcmTokens 에서 지운다 */
async function deleteToken(tok, userKey, tokenKey) {
  if (!userKey || !tokenKey) return false;
  try {
    await dbReq(tokenDeletePath(userKey, tokenKey), tok, 'DELETE');
    console.log('  ↳ 만료/무효 토큰 삭제 완료:', userKey + '/' + tokenKey);
    return true;
  } catch (e) {
    console.log('  ↳ 만료/무효 토큰 삭제 실패:', userKey + '/' + tokenKey, e && e.message ? e.message : e);
    return false;
  }
}
async function sendAll(tok, userKey, item, title, body, kind, div, date) {
  let r;
  try { r = await sendOne(tok, item.token, title, body, kind, div, date); }
  catch (e) { r = { ok: false, status: 0, code: 'ERROR', message: (e && e.message) || String(e), unregistered: false }; }
  if (r.ok) return true;
  logFailure(kind === 'notice' ? '공지 푸시' : '담당자 푸시', userKey, item, r);
  if (r.unregistered) await deleteToken(tok, userKey, item.key);
  return false;
}

async function sendQueue(tok) {
  const queue = await dbGet('church_push_queue', tok);
  const items = Object.entries(queue || {}).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
  if (!items.length) console.log('발송 대기 공지 없음');
  const users = items.length ? await dbGet('church_users', tok) : null;
  for (const [qid, q] of items) {
    if (!q || q.type !== 'notice') {
      console.log('알 수 없는 대기 기록 삭제', qid, q && q.type);
      await dbReq('church_push_queue/' + qid, tok, 'DELETE');
      continue;
    }
    const { targets, excluded } = pickNoticeTargetsDetailed(users, q.target);
    const jobs = [];
    for (const t of targets) for (const item of t.tokenItems || [])
      jobs.push(sendAll(tok, t.key, item, noticePushTitle(q.title), q.body || '', 'notice'));
    const results = await Promise.all(jobs);
    const sent = results.filter(Boolean).length, failed = results.length - sent;
    const exTotal = excluded.deleted + excluded.off + excluded.dept + excluded.noToken;
    console.log('공지 푸시', q.title, '대상', targets.length, '성공', sent, '실패', failed,
      '| 제외', exTotal, '명 (알림 끔', excluded.off, '/ 토큰 없음', excluded.noToken,
      '/ 다른 부서', excluded.dept, '/ 삭제 계정', excluded.deleted + ')');
    const d = queueDecision({ targetCount: targets.length, sent, failed, tries: q.tries });
    if (d.keep) {
      await dbReq('church_push_queue/' + qid, tok, 'PATCH', { tries: d.tries, lastTryAt: Date.now(), lastError: d.reason });
      console.log('대기 기록 유지:', d.reason);
    } else {
      if (sent === 0) console.log('대기 기록 삭제:', d.reason);
      await dbReq('church_push_queue/' + qid, tok, 'DELETE');
    }
  }
  /* 월·수 오전에는 담당자 알림이 아직 안 갔으면 여기서 바로 다시 보낸다 */
  if (dutyRetryWindow()) await sendDuty(tok, false);
}

async function sendDuty(tok, force) {
  const monday = mondayKeyKst();
  const sunday = addDays(monday, 6);
  const dateKey = kstDateKey();
  const record = await dbGet('church_push_duty_sent/' + dateKey, tok).catch(() => null);
  if (!force && record && record.done) {
    console.log('담당자 푸시 오늘 이미 발송됨 (' + dateKey + ') — 건너뜀');
    return;
  }
  if (!force && record && record.claimed && Date.now() - (record.at || 0) < 5 * 60 * 1000) {
    console.log('담당자 푸시 다른 실행이 발송 중 — 건너뜀');
    return;
  }
  await dbReq('church_push_duty_sent/' + dateKey, tok, 'PUT',
    { at: Date.now(), monday, sunday, tries: (record && record.tries) || 0, done: false, claimed: true }).catch(() => {});
  const [users, kinder, elem] = await Promise.all([
    dbGet('church_users', tok),
    dbGet('church_week_kinder/' + monday + '/staff', tok),
    dbGet('church_week_elem/' + monday + '/staff', tok),
  ]);
  const { targets, excluded, staffCounts } = pickTargetsDetailed(users, { kinder, elem });
  console.log('월요일', monday, '주일', sunday, '대상', targets.length, '건',
    '| 담당자 유치부', staffCounts.kinder || 0, '초등부', staffCounts.elem || 0,
    '| 제외 이름일치회원없음', excluded.noMatch, '/ 알림끔', excluded.off,
    '/ 다른부서', excluded.dept, '/ 토큰없음', excluded.noToken);
  const jobs = [];
  for (const t of targets) {
    const title = '🔔 이번 주일 담당자 알림';
    const p = sunday.split('-');
    const body = '이번 주일(' + (+p[1]) + '월 ' + (+p[2]) + '일) ' + t.dept + ' ' + t.role + ' 담당입니다. 확인 부탁드려요.';
    for (const item of t.tokenItems || [])
      jobs.push(sendAll(tok, t.userKey || t.key, item, title, body, 'duty', t.div, sunday));
  }
  const results = await Promise.all(jobs);
  const sent = results.filter(Boolean).length, failed = results.length - sent;
  console.log('발송 성공', sent, '실패', failed);
  const d = dutyDecision({ record, targetCount: targets.length, sent, failed });
  await dbReq('church_push_duty_sent/' + dateKey, tok, 'PUT',
    { at: Date.now(), monday, sunday, tries: d.tries, done: d.done, claimed: false, reason: d.reason }).catch(() => {});
  console.log('담당자 발송 기록:', d.reason);
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) { console.log('FIREBASE_SERVICE_ACCOUNT 시크릿이 없어 발송을 건너뜁니다.'); return; }
  const sa = parseServiceAccount(raw);
  const tok = await accessToken(sa);
  if (process.argv.includes('--queue')) { await sendQueue(tok); return; }
  /* --duty 또는 인자 없음: 담당자 알림. 수동 실행(workflow_dispatch)은 테스트라
     오늘 이미 보냈어도 다시 보내고, 예약 실행은 발송 기록이 있으면 건너뛴다. */
  const force = process.argv.includes('--force') || process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  await sendDuty(tok, force);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
