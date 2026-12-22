/* 월·수 담당자 폰 푸시 발송 (GitHub Actions에서 실행)
   - 서비스 계정 키는 환경변수 FIREBASE_SERVICE_ACCOUNT(JSON 문자열)로만 받는다.
   - 다가오는 주일 담당자(church_week_kinder/elem의 staff)와 이름이 맞는 회원의
     fcmTokens 로 FCM v1 data 메시지를 보낸다. */
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const DB = 'https://churchschool-7aad6-default-rtdb.firebaseio.com';
export const PROJECT = 'churchschool-7aad6';

export function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
/* "홍길동 선생님", "홍길동·김철수" 같은 표기에서 이름만 뽑는다 */
export function staffNames(raw) {
  return String(raw || '')
    .split(/[·,/&+]|\s+및\s+/)
    .map((x) => norm(x.replace(/선생님/g, '')))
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
/* 담당자 목록과 회원 목록에서 보낼 대상 [{name, dept, role, tokens[]}] 을 만든다 */
export function pickTargets(users, weeks) {
  const byName = new Map();
  for (const [key, u] of Object.entries(users || {})) {
    if (!u || u.deletedAt || !u.name) continue;
    if (u.pushPrefs && u.pushPrefs.duty === false) continue;
    const tokens = Object.values(u.fcmTokens || {}).map((t) => t && t.token).filter(Boolean);
    if (!tokens.length) continue;
    byName.set(norm(u.name), { key, name: u.name, dept: u.dept || '', tokens });
  }
  const out = [];
  const DIVS = { kinder: '유치부', elem: '초등부' };
  for (const [div, staff] of Object.entries(weeks || {})) {
    for (const s of Array.isArray(staff) ? staff : []) {
      if (!s || !s.role) continue;
      for (const name of staffNames(s.name)) {
        const u = byName.get(name);
        if (!u) continue;
        if (u.dept && u.dept !== DIVS[div] && u.dept !== '유초등부') continue;
        out.push({ name: u.name, dept: DIVS[div], div, role: s.role, tokens: u.tokens });
      }
    }
  }
  return out;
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
    if (u.pushPrefs && u.pushPrefs.notice === false) { excluded.off++; continue; }
    if (target && DIVS[target] && u.dept && u.dept !== DIVS[target] && u.dept !== '유초등부') { excluded.dept++; continue; }
    const tokens = Object.values(u.fcmTokens || {}).map((t) => t && t.token).filter(Boolean);
    if (tokens.length) out.push({ key, name: u.name, tokens });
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
/* 알림 클릭 딥링크: 공지는 공지 팝업, 담당자는 주일 교회학교 화면으로 */
export function pushLink(kind, div, date) {
  if (kind === 'notice') return './index.html?push=notice';
  if (kind === 'duty') return './index.html?tab=weekly&div=' + (div === 'kinder' ? 'kinder' : 'elem') + (date ? '&date=' + date : '');
  return './index.html';
}
async function sendOne(tok, token, title, body, kind, div, date) {
  const res = await fetch('https://fcm.googleapis.com/v1/projects/' + PROJECT + '/messages:send', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { token, data: { title, body, kind: kind || '', url: pushLink(kind, div, date) }, webpush: { headers: { Urgency: 'high' } } } }),
  });
  return res.ok;
}

async function sendQueue(tok) {
  const queue = await dbGet('church_push_queue', tok);
  const items = Object.entries(queue || {}).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
  if (!items.length) { console.log('발송 대기 공지 없음'); return; }
  const users = await dbGet('church_users', tok);
  for (const [qid, q] of items) {
    if (!q || q.type !== 'notice') {
      console.log('알 수 없는 대기 기록 삭제', qid, q && q.type);
      await dbReq('church_push_queue/' + qid, tok, 'DELETE');
      continue;
    }
    const { targets, excluded } = pickNoticeTargetsDetailed(users, q.target);
    let sent = 0, failed = 0;
    for (const t of targets) {
      for (const token of t.tokens) {
        try {
          if (await sendOne(tok, token, '📢 ' + (q.title || '공지사항'), q.body || '', 'notice')) sent++; else failed++;
        } catch (e) { failed++; }
      }
    }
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
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) { console.log('FIREBASE_SERVICE_ACCOUNT 시크릿이 없어 발송을 건너뜁니다.'); return; }
  const sa = parseServiceAccount(raw);
  const tok = await accessToken(sa);
  if (process.argv.includes('--queue')) { await sendQueue(tok); return; }
  /* --duty 또는 인자 없음: 담당자 알림 발송 (수동 테스트 실행용) */
  const monday = mondayKeyKst();
  const sunday = addDays(monday, 6);
  const [users, kinder, elem] = await Promise.all([
    dbGet('church_users', tok),
    dbGet('church_week_kinder/' + monday + '/staff', tok),
    dbGet('church_week_elem/' + monday + '/staff', tok),
  ]);
  const targets = pickTargets(users, { kinder, elem });
  console.log('월요일', monday, '주일', sunday, '대상', targets.length, '건');
  let sent = 0, failed = 0;
  for (const t of targets) {
    const title = '🔔 이번 주일 담당자 알림';
    const p = sunday.split('-');
    const body = '이번 주일(' + (+p[1]) + '월 ' + (+p[2]) + '일) ' + t.dept + ' ' + t.role + ' 담당입니다. 확인 부탁드려요.';
    for (const token of t.tokens) {
      if (await sendOne(tok, token, title, body, 'duty', t.div, sunday)) sent++; else failed++;
    }
  }
  console.log('발송 성공', sent, '실패', failed);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
