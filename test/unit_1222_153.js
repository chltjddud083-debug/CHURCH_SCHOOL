// 1222-153 검증: 뒤로가기 두 번 종료 · 쓰기 비블로킹/이력 필터 · 공지 캐시·병렬 확인 · 공지 저장 즉시 닫힘
// usage: node test/unit_1222_153.js
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('/workspace/jstest/node_modules/jsdom');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const tick = (ms = 50) => new Promise((r) => setTimeout(r, ms));
const results = [];
function ok(name, pass, detail) {
  results.push({ name, pass: !!pass });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 400)));
}

function makeDom() {
  return new JSDOM('<!doctype html><html><head></head><body><div id="authGate" style="display:none"></div></body></html>',
    { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
}
function installMock(w, db, opts) {
  opts = opts || {};
  w.__db = db; w.__calls = []; w.__latency = opts.latency || {};
  w.__fail = opts.fail || (() => false);
  let postSeq = 0;
  function getPath(p) {
    const seg = String(p).split('/').filter(Boolean); let cur = db;
    for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; }
    return cur === undefined ? null : clone(cur);
  }
  function setPath(p, val) {
    const seg = String(p).split('/').filter(Boolean); let cur = db;
    for (let i = 0; i < seg.length - 1; i++) {
      if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {};
      cur = cur[seg[i]];
    }
    if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val;
  }
  function resp(body, status, okFlag, text) {
    return {
      ok: okFlag, status,
      json: () => Promise.resolve(clone(body)),
      text: () => Promise.resolve(text === undefined ? JSON.stringify(body) : text),
      clone: () => resp(body, status, okFlag, text),
    };
  }
  w.fetch = function (url, opt) {
    const u = String(url), m = String((opt && opt.method) || 'GET').toUpperCase();
    if (u.indexOf('firebaseio.com') < 0) return Promise.resolve(resp({}, 200, true));
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    const body = opt && opt.body !== undefined ? JSON.parse(opt.body) : undefined;
    w.__calls.push({ m, p, body, at: Date.now() });
    let out = null;
    if (m === 'GET') out = getPath(p);
    else if (m === 'PUT') { setPath(p, body); out = body; }
    else if (m === 'PATCH') {
      const cur = getPath(p) || {};
      let flat = false;
      if (body && typeof body === 'object') {
        Object.keys(body).forEach((k) => {
          if (k.indexOf('/') >= 0) setPath(p + '/' + k, body[k]);
          else { flat = true; if (body[k] === null) delete cur[k]; else cur[k] = body[k]; }
        });
      }
      if (flat) setPath(p, cur);
      out = getPath(p);
    } else if (m === 'POST') {
      const k = 'k' + (++postSeq);
      setPath(p + '/' + k, body);
      out = { name: k };
    } else if (m === 'DELETE') { setPath(p, null); out = null; }
    const lat = typeof w.__latency === 'function' ? w.__latency(p, m)
      : (w.__latency[p] !== undefined ? w.__latency[p] : (w.__latency[m] !== undefined ? w.__latency[m] : 0));
    const failed = w.__fail(p, m);
    return new Promise((resolve) => setTimeout(() => resolve(failed ? resp({ error: 'fail' }, 500, false, 'fail') : resp(out, 200, true)), lat));
  }
}
function makeHub(db, opts) {
  const w = makeDom();
  w.__gateMode = 'hub';
  w.FBA = { on: false };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.sha256 = (s) => String(s);
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }));
  installMock(w, db || { church_log: {} }, opts);
  w.eval(read('hub-core.js'));
  return w;
}

async function navTests() {
  const firePop = (w, state) => w.dispatchEvent(new w.PopStateEvent('popstate', { state }));
  function setup() {
    const w = makeDom();
    w.__gateMode = 'hub'; w.__hubCalls = 0;
    w.CH = { hubView() { w.__hubCalls++; } };
    w.MH = { holding() { return false; } };
    w.sessionStorage.setItem('church_hub_tab', 'portal');
    w.eval(read('nav.js'));
    return w;
  }
  const p1 = (async () => {
    const w = setup();
    w.history.replaceState({ ch: 'base' }, '');
    firePop(w, { ch: 'base' });
    const tip = w.document.getElementById('chExitTip');
    ok('nav: 첫 화면 뒤로가기 1회 — 팝업 없이 토스트만', !!tip && tip.textContent.indexOf('한 번 더 누르면 종료') >= 0 && !w.document.querySelector('[role="dialog"]') && w.document.body.textContent.indexOf('앱을 종료하시겠습니까') < 0, tip && tip.textContent);
    ok('nav: 첫 화면 뒤로가기 1회 — 즉시 pushState 하지 않고 base 유지', w.history.state && w.history.state.ch === 'base' && w.__hubCalls === 1 && w.sessionStorage.getItem('church_hub_tab') === 'home', w.history.state);
    await tick(2650);
    ok('nav: 2.5초 뒤 토스트 제거 + home 안전장치 복구', !w.document.getElementById('chExitTip') && w.history.state && w.history.state.ch === 1 && w.history.state.tab === 'home', w.history.state);
  })();
  const p2 = (async () => {
    const w = setup();
    w.history.replaceState({ ch: 'base' }, '');
    firePop(w, { ch: 'base' });
    await tick(100);
    w.NAV.push('portal');
    ok('nav: 뒤로가기 직후 다른 탭 이동(NAV.push) 시 토스트 정리', !w.document.getElementById('chExitTip') && w.history.state.tab === 'portal', w.history.state);
    await tick(2600);
    ok('nav: 스택이 바뀌었으면 2.5초 뒤 복구하지 않음', w.history.state && w.history.state.tab === 'portal', w.history.state);
  })();
  const p3 = (async () => {
    const w = setup();
    Object.defineProperty(w.document, 'hidden', { value: true, configurable: true });
    w.history.replaceState({ ch: 'base' }, '');
    firePop(w, { ch: 'base' });
    await tick(2650);
    ok('nav: 화면이 숨김(document.hidden)이면 복구하지 않음', w.history.state && w.history.state.ch === 'base', w.history.state);
  })();
  await Promise.all([p1, p2, p3]);
}

async function hubTests() {
  /* 1) 캐시 없는 첫 쓰기도 사전 GET 을 기다리지 않고 바로 반환 + 새 값 한글 기록 */
  {
    const w = makeHub({ church_log: {} }, { latency: (p, m) => (m === 'GET' && p === 'church_notice/all' ? 800 : 10) });
    const t0 = Date.now();
    const res = await w.fetch(w.CH.FB + '/church_notice/all.json', { method: 'PUT', body: JSON.stringify({ id: 'n1', title: '새 공지', body: '내용', target: 'all', updatedAt: 1, updatedBy: '최성영' }) });
    const dt = Date.now() - t0;
    ok('쓰기: 캐시 없는 첫 저장도 사전 GET 을 기다리지 않고 즉시 반환', dt < 200 && res.ok, dt);
    const put = w.__calls.find((c) => c.m === 'PUT'), get = w.__calls.find((c) => c.m === 'GET' && c.p === 'church_notice/all');
    ok('쓰기: PUT 이 즉시 전송되고(블로킹 없음) 이전 값 GET 은 백그라운드', !!put && put.at - t0 < 60 && !!get && get.at - t0 < 60, w.__calls.map((c) => c.m + ' ' + c.p));
    await tick(650);
    const logs = Object.values(w.__db.church_log || {});
    ok('이력: 이전 값을 못 읽어도 새 값을 읽기 쉬운 한글로 기록', logs.length === 1 && /^새 값: /.test(logs[0].chg) && logs[0].chg.indexOf('제목 새 공지') >= 0 && logs[0].cat === '공지', logs[0]);
  }
  /* 2) 캐시 이전 값이 있으면 추가 GET 없이 이전 >>> 새 */
  {
    const db = { church_log: {}, church_notice: { all: { id: 'old', title: '이전 제목', body: '이전 내용', target: 'all', updatedAt: 1 } } };
    const w = makeHub(db);
    w.CH.cacheSet('church_notice', clone(db.church_notice));
    const t0 = Date.now();
    await w.fetch(w.CH.FB + '/church_notice/all.json', { method: 'PUT', body: JSON.stringify({ id: 'new', title: '새 제목', body: '새 내용', target: 'all', updatedAt: 2, updatedBy: '최성영' }) });
    ok('쓰기: 캐시 이전 값이 있으면 추가 GET 없이 즉시 저장', Date.now() - t0 < 100 && !w.__calls.some((c) => c.m === 'GET'), w.__calls.map((c) => c.m + ' ' + c.p));
    await tick(80);
    const logs = Object.values(w.__db.church_log);
    ok('이력: 공지 제목·본문 수정이 이전 >>> 새 로 기록', logs.length === 1 && logs[0].cat === '공지' && /제목: 이전 제목 >>> 새 제목/.test(logs[0].chg) && /내용: 이전 내용 >>> 새 내용/.test(logs[0].chg), logs[0]);
  }
  /* 3) 학생 이름·담당자·행사 추가/삭제에서 읽기 쉬운 한글로 기록 */
  {
    const db = {
      church_log: {},
      church_stu_elem: { s1: { name: '이예승', grade: '3학년', teacher: '위하영' } },
      church_week_elem: { '2026-12-21': { staff: [{ role: '공과', name: '홍길동' }], updatedAt: 1 } },
      church_events: { ev1: { title: '여름 행사', date: '2026-07-20' } },
    };
    const w = makeHub(db);
    w.CH.cacheSet('church_stu_elem', clone(db.church_stu_elem));
    w.CH.cacheSet('church_week_elem', clone(db.church_week_elem));
    w.CH.cacheSet('church_events', clone(db.church_events));
    const FB = w.CH.FB;
    await w.fetch(FB + '/church_stu_elem/s1.json', { method: 'PATCH', body: JSON.stringify({ name: '이예승2' }) });
    await w.fetch(FB + '/church_week_elem/2026-12-21.json', { method: 'PATCH', body: JSON.stringify({ staff: [{ role: '공과', name: '김철수' }] }) });
    await w.fetch(FB + '/church_events/ev1.json', { method: 'DELETE' });
    await w.fetch(FB + '/church_events/ev2.json', { method: 'PUT', body: JSON.stringify({ title: '겨울 행사', date: '2026-12-30' }) });
    await tick(150);
    const logs = Object.values(w.__db.church_log);
    ok('이력: 학생 이름 수정', logs.some((l) => l.cat === '학생' && /이름: 이예승 >>> 이예승2/.test(l.chg)), logs);
    ok('이력: 담당자 변경', logs.some((l) => /담당자 공과: 홍길동 >>> 김철수/.test(l.chg)), logs);
    ok('이력: 행사 삭제', logs.some((l) => l.m === 'DELETE' && l.cat === '행사관리' && /제목 여름 행사/.test(l.chg) && />>> \(없음\)/.test(l.chg)), logs);
    ok('이력: 행사 추가', logs.some((l) => l.m === 'PUT' && l.cat === '행사관리' && /겨울 행사/.test(l.chg) && /\(없음\)/.test(l.chg)), logs);
  }
  /* 4) fcmTokens/pushPrefs/lastSeenAt/notice_read/push_queue 등 시스템 쓰기는 기록·사전 GET 모두 안 함 */
  {
    const db = { church_log: {}, church_users: { u_km: { name: '김지훈', dept: '초등부', pushPrefs: { notice: true }, fcmTokens: { tk1: { token: 'TOK1', ua: 'UA' } }, lastSeenAt: 1 } } };
    const w = makeHub(db);
    const FB = w.CH.FB;
    await w.fetch(FB + '/church_users/u_km/fcmTokens/tk2.json', { method: 'PATCH', body: JSON.stringify({ token: 'TOK2', at: 123, ua: 'SamsungBrowser' }) });
    await w.fetch(FB + '/church_users/u_km/pushPrefs.json', { method: 'PATCH', body: JSON.stringify({ notice: false, duty: false }) });
    await w.fetch(FB + '/church_users/u_km/lastSeenAt.json', { method: 'PATCH', body: JSON.stringify({ x: 1 }) });
    await w.fetch(FB + '/church_push_queue.json', { method: 'POST', body: JSON.stringify({ type: 'notice', title: '공지', target: 'all', at: 1 }) });
    await w.fetch(FB + '/church_notice_read/u_km.json', { method: 'PUT', body: JSON.stringify({ id: 'n1', ids: { n1: 1 }, at: 1, name: '김지훈' }) });
    await w.fetch(FB + '/church_users/u_km/fcmTokens.json', { method: 'PATCH', body: JSON.stringify({ tk3: { token: 'TOK3', ua: 'UA' } }) });
    await w.fetch(FB + '/church_users/u_km.json', { method: 'PATCH', body: JSON.stringify({ pushPrefs: { notice: true }, permAdmin: true, cidsSet: true }) });
    await w.fetch(FB + '/church_users/u_km.json', { method: 'PATCH', body: JSON.stringify({ 'fcmTokens/tk4': { token: 'TOK4' }, lastSeenAt: 5 }) });
    await tick(700);
    const gets = w.__calls.filter((c) => c.m === 'GET').map((c) => c.p);
    ok('이력 제외: 시스템 경로 쓰기는 church_log 미기록', Object.keys(w.__db.church_log || {}).length === 0, w.__db.church_log);
    ok('이력 제외: 시스템 경로 쓰기는 사전 GET 도 호출 안 함', gets.length === 0, gets);
  }
  /* 5) 회원 이름 변경 + 내부 키 혼합: 사람이 바꾼 이름만 기록 */
  {
    const db = { church_log: {}, church_users: { u_km: { name: '김지훈', dept: '초등부', pushPrefs: { notice: true }, fcmTokens: { tk1: { token: 'TOK1' } }, lastSeenAt: 1 } } };
    const w = makeHub(db);
    w.CH.cacheSet('church_users/u_km', clone(db.church_users.u_km));
    await w.fetch(w.CH.FB + '/church_users/u_km.json', { method: 'PATCH', body: JSON.stringify({ name: '김지훈2', pushPrefs: { notice: false } }) });
    await tick(100);
    const logs = Object.values(w.__db.church_log);
    ok('이력: 회원 이름 변경은 기록하고 pushPrefs 변경은 빼고 표시', logs.length === 1 && /이름: 김지훈 >>> 김지훈2/.test(logs[0].chg) && logs[0].chg.indexOf('pushPrefs') < 0 && logs[0].chg.indexOf('prefs') < 0, logs[0]);
  }
  /* 6) 큰 변경(big)은 카테고리명 + 한글 안내만, 사전 GET 없음 */
  {
    const w = makeHub({ church_log: {} });
    const bigBody = JSON.stringify({ s1: { name: '이예승', photo: 'data:image/jpeg;base64,' + 'A'.repeat(61000) } });
    await w.fetch(w.CH.FB + '/church_stu_elem.json', { method: 'PUT', body: bigBody });
    await tick(80);
    const logs = Object.values(w.__db.church_log);
    ok('이력: 큰 변경은 카테고리명 + 한글 안내만(이전 값 GET 없음)', logs.length === 1 && logs[0].cat === '학생' && logs[0].chg.indexOf('학생 내용이 크게 바뀌어') >= 0 && logs[0].sum === '' && !w.__calls.some((c) => c.m === 'GET'), { logs, calls: w.__calls.map((c) => c.m + ' ' + c.p) });
  }
}

async function noticeTests() {
  function makeNoticeDom(db, beforeScripts) {
    const w = makeHub(db);
    if (beforeScripts) beforeScripts(w);
    w.eval(read('notice.js'));
    return w;
  }
  const u = { key: 'u_owner', name: '최성영', role: 'admin', dept: '유초등부' };

  /* 1) 기본: 공지 확인 → 읽음 저장 → 팝업 닫힘 + 캐시 저장 */
  {
    const db = { church_log: {}, church_notice: { all: { id: 'n1', title: '12월 20일 안내', body: '예배 시간이 바뀝니다.', target: 'all', updatedAt: 1 } } };
    const w = makeNoticeDom(db);
    w.CH.noticeCheck(u); await tick(80);
    const ov = w.document.getElementById('chNoticeOverlay');
    ok('공지: 팝업 표시', !!ov && ov.textContent.indexOf('12월 20일 안내') >= 0, ov && ov.textContent.slice(0, 100));
    const okb = ov && Array.from(ov.querySelectorAll('button')).find((b) => b.textContent.indexOf('확인했어요') >= 0);
    if (okb) { okb.click(); await tick(120); }
    ok('공지: 확인 후 팝업 닫힘 + 읽음 저장', !w.document.getElementById('chNoticeOverlay') && !!(w.__db.church_notice_read.u_owner || {}).ids.n1, w.__db.church_notice_read);
    ok('공지: 서버 응답 캐시 저장(localStorage)', !!w.localStorage.getItem('church_notice_cache_v1') && !!w.localStorage.getItem('church_notice_read_cache_u_owner'), null);
    /* 같은 창에서 다시 noticeCheck 해도 이미 확인한 공지는 다시 뜨지 않는다 */
    w.CH.noticeCheck(u); await tick(80);
    ok('공지: 확인한 공지는 다시 뜨지 않음', !w.document.getElementById('chNoticeOverlay'), null);
  }

  /* 2) 캐시 우선: 서버가 느려도 캐시로 바로 팝업 + GET 두 개 병렬 */
  {
    const db = { church_log: {}, church_notice: { all: { id: 'n2', title: '빠른 공지', body: '내용', target: 'all', updatedAt: 100 } }, church_notice_read: {} };
    const w = makeNoticeDom(db, (win) => {
      win.localStorage.setItem('church_notice_cache_v1', JSON.stringify({ all: { id: 'n2', title: '빠른 공지', body: '내용', target: 'all', updatedAt: 100 } }));
      win.localStorage.setItem('church_notice_read_cache_u_owner', JSON.stringify({ n1: 1 }));
      win.__latency = (p, m) => (m === 'GET' ? 300 : 0);
    });
    const t0 = Date.now();
    w.CH.noticeCheck(u);
    await tick(60);
    const ov = w.document.getElementById('chNoticeOverlay');
    ok('공지: 캐시가 있으면 서버 응답 전에 바로 팝업', !!ov && Date.now() - t0 < 250 && ov.textContent.indexOf('빠른 공지') >= 0, Date.now() - t0);
    const gets = w.__calls.filter((c) => c.m === 'GET');
    ok('공지: church_notice 와 church_notice_read 를 병렬로 요청', gets.length === 2 && Math.abs(gets[0].at - gets[1].at) < 30, gets.map((c) => c.p + '@' + c.at));
    await tick(400);
    ok('공지: 서버 응답 뒤에도 같은 팝업 유지(중복 안 뜸)', w.document.querySelectorAll('#chNoticeOverlay').length === 1 && w.document.body.textContent.indexOf('빠른 공지') >= 0, null);
  }

  /* 3) 캐시에 이미 읽은 공지가 있으면 다시 띄우지 않는다 */
  {
    const db = { church_log: {}, church_notice: { all: { id: 'n3', title: '읽은 공지', body: '내용', target: 'all', updatedAt: 100 } }, church_notice_read: { u_owner: { id: 'n3', ids: { n3: 1 }, at: 1, name: '최성영' } } };
    const w = makeNoticeDom(db, (win) => {
      win.localStorage.setItem('church_notice_cache_v1', JSON.stringify({ all: { id: 'n3', title: '읽은 공지', body: '내용', target: 'all', updatedAt: 100 } }));
      win.localStorage.setItem('church_notice_read_cache_u_owner', JSON.stringify({ n3: 1 }));
    });
    w.CH.noticeCheck(u); await tick(120);
    ok('공지: 이미 읽은 공지(서버 읽음 캐시)는 다시 안 뜸', !w.document.getElementById('chNoticeOverlay'), null);
  }

  /* 4) 낡은 캐시로 띄운 팝업이 서버에선 이미 읽은 공지면 자동으로 닫힘 */
  {
    const db = { church_log: {}, church_notice: { all: { id: 'n4', title: '낡은 캐시 공지', body: '내용', target: 'all', updatedAt: 100 } }, church_notice_read: { u_owner: { id: 'n4', ids: { n4: 1 }, at: 1, name: '최성영' } } };
    const w = makeNoticeDom(db, (win) => {
      win.localStorage.setItem('church_notice_cache_v1', JSON.stringify({ all: { id: 'n4', title: '낡은 캐시 공지', body: '내용', target: 'all', updatedAt: 100 } }));
      win.localStorage.setItem('church_notice_read_cache_u_owner', JSON.stringify({ n1: 1 }));
      win.__latency = (p, m) => (m === 'GET' ? 150 : 0);
    });
    w.CH.noticeCheck(u);
    await tick(40);
    const shownFast = !!w.document.getElementById('chNoticeOverlay');
    await tick(250);
    ok('공지: 캐시로 먼저 띄웠다가 서버가 이미 읽음이면 자동으로 닫힘', shownFast && !w.document.getElementById('chNoticeOverlay'), { shownFast });
  }

  /* 5) 공지 저장: PUT 성공 즉시 모달 닫힘 + 푸시 대기열 실패 시 1회 재시도 후 경고 토스트 */
  {
    const db = { church_log: {}, church_notice: {}, church_notice_read: {} };
    const w = makeNoticeDom(db, (win) => {
      win.__fail = (p, m) => (p === 'church_push_queue' && m === 'POST');
      win.__latency = (p, m) => (m === 'GET' ? 5 : (p === 'church_push_queue' ? 30 : 5));
    });
    const wrap = w.document.createElement('div'); w.document.body.appendChild(wrap);
    w.CH.noticeAdminBar(wrap, u); await tick(20);
    const admBtn = Array.from(wrap.querySelectorAll('button')).find((b) => b.textContent.indexOf('전체공지') >= 0);
    admBtn.click(); await tick(80);
    const card = w.document.querySelector('.ch-notice-admin-card');
    ok('공지 관리: 모달 열림', !!card, null);
    w.document.getElementById('chNoticeTitle').value = '새 공지 제목';
    w.document.getElementById('chNoticeBody').value = '새 공지 내용';
    w.document.getElementById('chNoticeSave').click();
    await tick(40);
    ok('공지 저장: PUT 성공 직후 모달이 먼저 닫히고 완료 토스트 표시', !w.document.querySelector('.ch-notice-admin-card') && !!w.document.getElementById('chNoticeToast') && w.document.getElementById('chNoticeToast').textContent.indexOf('게시되었습니다') >= 0, w.document.getElementById('chNoticeToast') && w.document.getElementById('chNoticeToast').textContent);
    await tick(900);
    const pushCalls = w.__calls.filter((c) => c.p === 'church_push_queue');
    const toast = w.document.getElementById('chNoticeToast');
    ok('공지 저장: 푸시 대기열 실패는 1회 재시도 후 경고 토스트', pushCalls.length === 2 && !!toast && toast.textContent.indexOf('푸시 알림 등록에 실패') >= 0, { n: pushCalls.length, toast: toast && toast.textContent });
    ok('공지 저장: 공지 데이터는 저장됨', !!(w.__db.church_notice.all && w.__db.church_notice.all.title === '새 공지 제목'), w.__db.church_notice);
  }
}

(async () => {
  await navTests();
  await hubTests();
  await noticeTests();
  const pass = results.filter((r) => r.pass).length;
  console.log('\n' + pass + '/' + results.length + ' 통과');
  process.exit(pass === results.length ? 0 : 1);
})();
