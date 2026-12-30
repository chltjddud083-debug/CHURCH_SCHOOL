// 1226-28 브라우저 검증
//   ① 교사모임 출석체크 7일 잠금 — 미래 잠김 · 오늘~7일 열림 · 8일 전~ 잠김 + 🔒 잠금 풀기 → 수정 저장 → 다시 잠그기
//   ② 학생관리 출석체크 7일 잠금 — 미래 · 8일 전~ 잠김 + 🔒 잠금 풀기 (보기 전용은 풀기 버튼 없음)
//   ③ 달란트 지급 7일 잠금 — 미래 · 8일 전~ 잠김 + 🔒 잠금 풀기 (출석 잠금과 따로)
//   ④ Enter → 같은 열 아래 칸 이동(공과표 그리드) · 자동완성 완전일치 숨김(부분→표시, 완전→숨김)
//   ⑤ 주일 담당자 기입·저장 → 📋 기능 모아보기 팝업에 바로 반영 · 부서 필터 유치부/초등부 2개(전체 없음) · 날짜 열 고정
//   ⑥ 공과·담당자표 날짜 열만 왼쪽 고정 · 교사모임 탭 4개(모아보기 제거) · 교제록 공유 문구 📅 날짜 줄부터(중복 없음)
//   · 390×844 · 360×640 · 로컬 mock DB만 사용 · 운영 Firebase 요청 0 · 콘솔 에러 0 · 가로 넘침 0
//  스크린샷(기본 outDir=test/shots): student_att_lock_1226_28_390.png · talent_lock_1226_28_390.png · teacher_att_lock7_1226_28_390.png
// usage: node test/browser_1226_28.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\.+[\/\\])+/, ''));
      fs.readFile(file, (err, buf) => {
        if (err) { r.statusCode = 404; r.end('not found'); return; }
        r.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
        r.setHeader('Cache-Control', 'no-store');
        r.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => res({ srv, port: srv.address().port }));
  });
}

const kstToday = () => { const t = new Date(Date.now() + 9 * 3600 * 1000); return t.toISOString().slice(0, 10); };
const addDaysS = (s, n) => { const p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
const dowOf = (s) => new Date(s + 'T00:00:00Z').getUTCDay();
const diffDays = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const sundayOf = (s) => addDaysS(s, (7 - dowOf(s)) % 7);   /* 이번 주 일요일(오늘 포함) — 앱의 sundayOf 와 같음 */
const TODAY = kstToday();
const YM = TODAY.slice(0, 7);
const SUN0 = sundayOf(TODAY);                       /* 이번 주 주일: 오늘이 주일이면 오늘, 아니면 미래 */
const GAP0 = diffDays(SUN0, TODAY);                 /* 오늘 - 이번 주 주일 (음수면 주일이 미래) */
const SUN_FUT = GAP0 < 0 ? SUN0 : addDaysS(SUN0, 7);   /* 미래 주일(항상 > 오늘) */
const SUN_REC = addDaysS(SUN0, -7);                 /* 지난 주일(1~7일 전 → 열림) */
const SUN_PAST = addDaysS(SUN0, -14);               /* 그 전 주일(8~14일 전 → 잠김) */
const mondayOf = (s) => addDaysS(s, -((dowOf(s) + 6) % 7));
const MON0 = mondayOf(TODAY);
const mondayOfSun = (s) => addDaysS(s, -6);         /* 주일 → 그 주 월요일 */
let _w = TODAY; while (dowOf(_w) !== 3) _w = addDaysS(_w, -1);
const WED_REC = _w;                                 /* 최근 수요일(0~6일 전 → 열림) */
const WED_PAST = addDaysS(WED_REC, -14);            /* 14~20일 전 → 잠김 */

const U_TEACHER = { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'class', perms: { elem: 'edit', teacher: 'edit', event: 'edit', manual: 'edit' }, createdAt: 3 };
const U_VIEW = { key: 'u_tv', name: '손탁안', role: 'teacher', dept: '초등부', uid: 'uidv', tid: 'te7', scope: 'class', perms: { elem: 'view', teacher: 'view', event: 'view', manual: 'view', student: 'view' }, createdAt: 4 };
const U_OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 };
const USERS = { u_t3: U_TEACHER, u_tv: U_VIEW, u_owner: U_OWNER };

const TEACHERS = {
  _init: 1,
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' },
  te3: { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] },
  te7: { dept: 'elem', grade: '2학년', name: '손탁안', cids: ['c2'] },
  tk1: { dept: 'kinder', grade: '5세반', name: '정행아', cids: ['c3'] },
  tk2: { dept: 'kinder', grade: '보조', name: '김로운', cids: ['c3'] }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 2학년', order: 2, teacherTids: ['te7'] },
  c3: { cid: 'c3', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk1', 'tk2'] }
};
const STUDENTS_ELEM = {
  s1: { name: '이예승', grade: '3학년', teacher: '위하영', cid: 'c1' },
  s2: { name: '김은후', grade: '2학년', teacher: '손탁안', cid: 'c2' }
};
const FELLOW = {
  f1: { dept: 'elem', meetingType: 'wed', date: addDaysS(TODAY, -5), title: '초등 교사 교제', attendees: ['te3', 'te7'], content: '초등 나눔 본문', author: '최성영', authorKey: 'u_owner', createdAt: 1700000000111 },
  f2: { dept: 'kinder', meetingType: 'sun', date: addDaysS(TODAY, -3), title: '유치 교사 교제', attendees: ['tk1', 'tk2'], content: '유치 나눔 본문입니다. 은혜의 시간', author: '최성영', authorKey: 'u_owner', createdAt: 1700000000222 }
};
const WEEK_ELEM = {
  [MON0]: { topic: '이번 주 공과', hymn: '참 좋으신 주', staff: [{ role: '공과', name: '위하영' }, { role: '찬율', name: '정행아' }] }
};
const WEEK_KINDER = {
  [MON0]: { topic: '유치부 공과', song: '체조 1', staff: [{ role: '공과', name: '김로운' }, { role: '손유희', name: '정행아' }] }
};
const BUDGET = {
  state: {
    activeView: 'manage', selectedDept: '유초등부', selectedYearMonth: YM,
    openCategoryIds: [], currentSubCategoryId: null, editingCategoryId: null, editingExpenseId: null,
    voucher: { bank: '', holder: '', account: '', claimant: '' },
    categories: [{ id: 1001, name: '간식비', budget: 200000, support: 0, reserve: 0, yearMonth: YM }],
    expenses: []
  },
  snapshots: [], changeLog: [], restorePw: null, updatedAt: 1000, clientId: 'test', imageTable: {}
};

const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: STUDENTS_ELEM, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_week_elem: WEEK_ELEM, church_week_kinder: WEEK_KINDER, church_curriculum: {}, church_events: {}, church_evatt: {}, church_event_tags: {},
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {},
  church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual: {}, church_manual_cats: {}, church_manual_files_meta: {}, church_manual_files_data: {}, church_manual_links: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: FELLOW,
  church_record_elem: {}, church_record_kinder: {}, church_budget_system: BUDGET
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__db = db;
  window.__net = [];
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
  try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.resolve() } }); } catch (e) {}
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  function getPath(p) { const seg = p.split('/').filter(Boolean); let cur = db; for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; } return cur === undefined ? null : cur; }
  function setPath(p, val) { const seg = p.split('/').filter(Boolean); let cur = db; for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; } if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val; }
  const reply = (v) => Promise.resolve({ ok: true, status: 200, headers: { get: () => '"etag"' }, json: () => Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))), text: () => Promise.resolve(JSON.stringify(v === undefined ? null : v)), clone: () => null });
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : reply({});
    const m = ((opt && opt.method) || 'GET').toUpperCase();
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    if (m === 'GET') return reply(getPath(p));
    let body = null; try { body = opt && opt.body ? JSON.parse(opt.body) : null; } catch (e) {}
    if (m === 'PUT') { setPath(p, body); return reply(body); }
    if (m === 'PATCH') {
      const cur = getPath(p);
      if (body && typeof body === 'object' && Object.keys(body).some((k) => k.indexOf('/') >= 0)) Object.keys(body).forEach((k) => setPath(p + '/' + k, body[k]));
      else if (cur && typeof cur === 'object' && !Array.isArray(cur) && body && typeof body === 'object') { Object.assign(cur, body); setPath(p, cur); }
      else setPath(p, body);
      return reply(getPath(p));
    }
    if (m === 'DELETE') { setPath(p, null); return reply(null); }
    if (m === 'POST') return reply(body);
    return reply(getPath(p));
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000,
    env: Object.assign({}, process.env, { TZ: 'Asia/Seoul' }),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  let pass = 0, total = 0;
  const ck = (name, ok, detail) => { total++; if (ok) pass++; else console.log('  ✗ FAIL ' + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 300) : '')); };
  const errors = []; let realFirebase = 0;

  const newPage = async (w, h, user) => {
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0 && m.text().indexOf('navigator.vibrate') < 0) errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기' && m !== '교회학교 회계 접근 권한 없음') errors.push({ size: w + 'x' + h, kind: 'pageerror', text: m.slice(0, 300) }); });
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setRequestInterception(true);
    page.on('request', (req) => { try { const u = req.url(); if (u.indexOf('.firebaseio.com') >= 0) { realFirebase++; req.abort(); return; } if (u.indexOf(base) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) req.continue(); else req.abort(); } catch (e) {} });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {} });
    await page.evaluateOnNewDocument((u) => {
      try {
        if (sessionStorage.getItem('__seeded_1226_28')) return;
        sessionStorage.setItem('__seeded_1226_28', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_' + u.key, '1');
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        sessionStorage.setItem('church_hub_tab', 'home');
        sessionStorage.setItem('church_div', 'elem');
      } catch (e) {}
    }, user);
    return page;
  };
  const gotoPortal = async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => !!document.querySelector('.ch-dept[data-dept="유초등부"]'), { timeout: 10000 }).catch(() => {});
    await sleep(350);
    await page.click('.ch-dept[data-dept="유초등부"]');
    await page.waitForFunction(() => !!document.querySelector('.ch-menu-item'), { timeout: 8000 }).catch(() => {});
    await sleep(400);
  };
  const openMenu = async (page, tab) => {
    await page.evaluate((t) => { const b = document.querySelector('.ch-menu-item[data-tab="' + t + '"]'); if (b) b.click(); }, tab);
    await sleep(900);
  };
  const shot = async (page, name) => { await sleep(120); await page.screenshot({ path: path.join(OUT, name) }); };
  const clickBtn = async (page, sel, text) => page.evaluate(({ sel, text }) => {
    const b = Array.from(document.querySelectorAll(sel)).find((x) => x.textContent.replace(/\s+/g, '').indexOf(text.replace(/\s+/g, '')) >= 0);
    if (b) { b.click(); return true; } return false;
  }, { sel, text });
  const acceptDialogs = async (page, max) => {
    for (let i = 0; i < (max || 6); i++) {
      const clicked = await page.evaluate(() => {
        const ov = document.querySelector('.ch-dialog-ov');
        if (!ov) return false;
        const b = ov.querySelector('button.ch-btn.primary') || ov.querySelector('button.ch-btn');
        if (b) { b.click(); return true; }
        return false;
      });
      if (!clicked) { await sleep(120); if (!(await page.evaluate(() => !!document.querySelector('.ch-dialog-ov')))) break; }
      await sleep(220);
    }
  };
  const over = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    /* ============ A) 교사모임 출석체크 7일 잠금 ============ */
    {
      const page = await newPage(w, h, U_TEACHER);
      await gotoPortal(page);
      await openMenu(page, 'teacher');
      await page.waitForFunction(() => !!document.querySelector('.ch-tchr-tabs .ch-btn'), { timeout: 8000 }).catch(() => {});
      await sleep(300);
      const ntabs = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
      ck(tag + ' A0 교사모임 상단 탭 4개(교제록·출석체크·출석현황·교사 현황) — 모아보기 탭 없음', ntabs.length === 4 && !ntabs.some((t) => t.indexOf('모아보기') >= 0), ntabs);
      await clickBtn(page, '.ch-tchr-tabs .ch-btn', '출석체크'); await sleep(350);
      await clickBtn(page, '.ch-tchr-day .ch-btn', '수요교제'); await sleep(300);   /* 최근 수요일(0~6일 전) → 열림 */
      const open1 = await page.evaluate(() => ({ lock: !!document.querySelector('.ch-att-lock'), dis: Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn')).filter((b) => b.disabled).length, n: document.querySelectorAll('.ch-tchr-st .ch-btn').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
      ck(tag + ' A1 최근 수요일(' + WED_REC + ' · ' + diffDays(WED_REC, TODAY) + '일 전): 잠금 없음 · 출석 버튼 활성 · 가로 넘침 0', !open1.lock && open1.n > 0 && open1.dis === 0 && open1.over, open1);
      /* 미래: 주일학교 세션(이번 주 주일) — 오늘이 주일이면 다음 주로 */
      await clickBtn(page, '.ch-tchr-day .ch-btn', '주일학교'); await sleep(260);
      if (GAP0 >= 0) { await page.evaluate(() => { const b = document.querySelector('.ch-drow-next'); if (b) b.click(); }); await sleep(280); }
      const fut = await page.evaluate(() => { const l = document.querySelector('.ch-att-lock'); const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn')); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', n: btns.length, dis: btns.filter((b) => b.disabled).length, unlock: !!document.querySelector('#chAttUnlock'), over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
      ck(tag + ' A2 미래 주일(' + SUN_FUT + '): 🔒 잠김 안내(아직 오지 않은 날짜) · 출석 버튼 전부 비활성 · 잠금 풀기 버튼 없음 · 가로 넘침 0', fut.cls.indexOf('future') >= 0 && fut.txt.indexOf('아직 오지 않은 날짜') >= 0 && fut.n > 0 && fut.dis === fut.n && !fut.unlock && fut.over, fut);
      if (GAP0 >= 0) { await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(240); }   /* 주일 당일이면 다음 주로 갔다가 되돌림 */
      /* 지난 날: 수요교제로 돌아가 2주 전(14~20일 전) → 잠김 + 잠금 풀기 */
      await clickBtn(page, '.ch-tchr-day .ch-btn', '수요교제'); await sleep(240);
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(240);
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(260);
      const past = await page.evaluate(() => { const l = document.querySelector('.ch-att-lock'); const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn')); const ul = document.querySelector('#chAttUnlock'); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', n: btns.length, dis: btns.filter((b) => b.disabled).length, ul: ul ? ul.textContent.trim() : '', over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
      ck(tag + ' A3 7일 넘게 지난 수요일(' + WED_PAST + ' · ' + diffDays(WED_PAST, TODAY) + '일 전): 🔒 잠김 · 버튼 비활성 · 🔒 잠금 풀기 버튼 · 가로 넘침 0', past.cls.indexOf('past') >= 0 && past.txt.indexOf('7일 넘게 지난 날짜') >= 0 && past.n > 0 && past.dis === past.n && past.ul.indexOf('🔒 잠금 풀기') >= 0 && past.over, past);
      if (w === 390) await shot(page, 'teacher_att_lock7_1226_28_390.png');
      await page.evaluate(() => { const b = document.querySelector('#chAttUnlock'); if (b) b.click(); }); await sleep(260);
      const unl = await page.evaluate(() => { const l = document.querySelector('.ch-att-lock'); const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn')); return { open: !!document.querySelector('.ch-att-lock.open'), relock: !!document.querySelector('.ch-att-relock'), dis: btns.filter((b) => b.disabled).length, n: btns.length }; });
      ck(tag + ' A4 🔒 잠금 풀기 → 🔓 안내·다시 잠그기 버튼 · 출석 버튼 활성', unl.open && unl.relock && unl.n > 0 && unl.dis === 0, unl);
      await page.evaluate(() => { const btns = Array.from(document.querySelectorAll('.ch-tchr-card[data-tid="te7"] .ch-tchr-st .ch-btn')); if (btns[0]) btns[0].click(); }); await sleep(600);
      const savedT = await page.evaluate((d) => ({ v: (window.__db.church_teacher_att[d] || {}).te7, has: !!window.__db.church_teacher_att[d] }), WED_PAST);
      ck(tag + ' A5 잠금을 푼 뒤 참석 클릭 → 저장됨(church_teacher_att/' + WED_PAST + '.te7 = p)', savedT.v === 'p', savedT);
      await page.evaluate(() => { const b = document.querySelector('.ch-att-relock'); if (b) b.click(); }); await sleep(240);
      const re = await page.evaluate(() => ({ past: !!document.querySelector('.ch-att-lock.past'), dis: Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn')).every((b) => b.disabled) }));
      ck(tag + ' A6 🔒 다시 잠그기 → 다시 잠김(버튼 비활성)', re.past && re.dis, re);
      ck(tag + ' A7 가로 넘침 0', await over(page), null);
      await page.close();
    }

    /* ============ B) 학생관리 출석체크 7일 잠금 ============ */
    let pageS = null;
    {
      const page = await newPage(w, h, U_OWNER);
      pageS = page;
      await gotoPortal(page);
      await openMenu(page, 'student');
      await page.waitForFunction(() => !!document.querySelector('.ch-stu-tabs .ch-btn'), { timeout: 8000 }).catch(() => {});
      await sleep(400);
      await clickBtn(page, '.ch-stu-tabs .ch-btn', '출석'); await sleep(240);
      await clickBtn(page, '.ch-stu-subtabs .ch-btn', '출석체크'); await sleep(320);
      /* 오늘이 주일이면 다음 주로 → 미래 주일 */
      if (GAP0 >= 0) { await page.evaluate(() => { const b = document.querySelector('.ch-drow-next'); if (b) b.click(); }); await sleep(280); }
      const sf = await page.evaluate(() => { const l = document.querySelector('.ch-stu-lock'); const acts = Array.from(document.querySelectorAll('.ch-att-acts .ch-btn')); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', acts: acts.length, dis: acts.filter((b) => b.disabled).length, unlock: !!document.querySelector('#chStuAttUnlock'), rows: document.querySelectorAll('[data-sid]').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
      ck(tag + ' B1 학생 출석 미래 주일(' + SUN_FUT + '): 🔒 잠김 안내 · 전체 출석·초기화 비활성 · 잠금 풀기 없음 · 가로 넘침 0', sf.cls.indexOf('future') >= 0 && sf.txt.indexOf('아직 오지 않은 날짜') >= 0 && sf.acts > 0 && sf.dis === sf.acts && !sf.unlock && sf.rows > 0 && sf.over, sf);
      if (GAP0 >= 0) { await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(260); }
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(320);   /* 지난 주일(1~7일 전) → 열림 */
      const sOpen = await page.evaluate(() => ({ lock: !!document.querySelector('.ch-stu-lock'), rows: document.querySelectorAll('[data-sid]').length }));
      ck(tag + ' B2 지난 주일(' + SUN_REC + ' · ' + diffDays(SUN_REC, TODAY) + '일 전): 잠금 없음 · 학생 줄 있음', !sOpen.lock && sOpen.rows > 0, sOpen);
      await page.evaluate(() => { const r = document.querySelector('[data-sid="s1"]'); if (r) r.click(); }); await sleep(600);
      ck(tag + ' B3 잠금 없는 날 학생 줄 클릭 → church_att_elem/' + SUN_REC + '.s1 저장', await page.evaluate((d) => !!(window.__db.church_att_elem[d] || {}) && (window.__db.church_att_elem[d] || {}).s1 === true, SUN_REC), null);
      ck(tag + ' B4 가로 넘침 0(출석)', await over(page), null);
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(340);   /* 8~14일 전 → 잠김 */
      const sp = await page.evaluate(() => { const l = document.querySelector('.ch-stu-lock'); const acts = Array.from(document.querySelectorAll('.ch-att-acts .ch-btn')); const ul = document.querySelector('#chStuAttUnlock'); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', acts: acts.length, dis: acts.filter((b) => b.disabled).length, ul: ul ? ul.textContent.trim() : '', over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
      ck(tag + ' B5 8일 전~ 주일(' + SUN_PAST + ' · ' + diffDays(SUN_PAST, TODAY) + '일 전): 🔒 잠김 · 버튼 비활성 · 🔒 잠금 풀기 · 가로 넘침 0', sp.cls.indexOf('past') >= 0 && sp.txt.indexOf('7일 넘게 지난 날짜') >= 0 && sp.acts > 0 && sp.dis === sp.acts && sp.ul.indexOf('🔒 잠금 풀기') >= 0 && sp.over, sp);
      if (w === 390) await shot(page, 'student_att_lock_1226_28_390.png');
      await page.evaluate(() => { const b = document.querySelector('#chStuAttUnlock'); if (b) b.click(); }); await sleep(280);
      const su = await page.evaluate(() => ({ open: !!document.querySelector('.ch-stu-lock.open'), relock: !!document.querySelector('.ch-stu-att-relock'), dis: Array.from(document.querySelectorAll('.ch-att-acts .ch-btn')).filter((b) => b.disabled).length }));
      ck(tag + ' B6 🔒 잠금 풀기 → 🔓 안내·다시 잠그기 · 버튼 활성', su.open && su.relock && su.dis === 0, su);
      await page.evaluate(() => { const r = document.querySelector('[data-sid="s1"]'); if (r) r.click(); }); await sleep(600);
      ck(tag + ' B7 잠금을 푼 뒤 학생 줄 클릭 → church_att_elem/' + SUN_PAST + '.s1 저장', await page.evaluate((d) => (window.__db.church_att_elem[d] || {}).s1 === true, SUN_PAST), null);
      await page.evaluate(() => { const b = document.querySelector('.ch-stu-att-relock'); if (b) b.click(); }); await sleep(240);
      ck(tag + ' B8 🔒 다시 잠그기 → 다시 잠김', await page.evaluate(() => !!document.querySelector('.ch-stu-lock.past') && Array.from(document.querySelectorAll('.ch-att-acts .ch-btn')).every((b) => b.disabled)), null);

      /* ============ C) 달란트 지급 7일 잠금 ============ */
      await clickBtn(page, '.ch-stu-tabs .ch-btn', '달란트'); await sleep(260);
      await clickBtn(page, '.ch-stu-subtabs .ch-btn', '달란트 지급'); await sleep(340);
      /* 지금 보는 주일(SUN_PAST) → 잠김 + 잠금 풀기 */
      const tp = await page.evaluate(() => { const l = document.querySelector('.ch-stu-tal-lock'); const btns = Array.from(document.querySelectorAll('tr[data-sid="s1"] button.aw')); const ul = document.querySelector('#chStuTalUnlock'); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', n: btns.length, dis: btns.filter((b) => b.disabled).length, ul: ul ? ul.textContent.trim() : '', over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
      ck(tag + ' C1 달란트 8일 전~ 주일(' + SUN_PAST + '): 🔒 잠김 · 지급 버튼 비활성 · 🔒 잠금 풀기 · 가로 넘침 0', tp.cls.indexOf('past') >= 0 && tp.txt.indexOf('7일 넘게 지난 날짜') >= 0 && tp.n > 0 && tp.dis === tp.n && tp.ul.indexOf('🔒 잠금 풀기') >= 0 && tp.over, tp);
      if (w === 390) await shot(page, 'talent_lock_1226_28_390.png');
      /* 다음 주 → 다음 주 → (오늘이 주일이면 한 번 더) 미래 주일 → 미래 잠김 (달란트 탭에는 「이번 주로」 버튼이 없다) */
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-next'); if (b) b.click(); }); await sleep(260);
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-next'); if (b) b.click(); }); await sleep(260);
      if (GAP0 >= 0) { await page.evaluate(() => { const b = document.querySelector('.ch-drow-next'); if (b) b.click(); }); await sleep(280); }
      const tf = await page.evaluate(() => { const l = document.querySelector('.ch-stu-tal-lock'); const btns = Array.from(document.querySelectorAll('tr[data-sid="s1"] button.aw')); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', n: btns.length, dis: btns.filter((b) => b.disabled).length, unlock: !!document.querySelector('#chStuTalUnlock') }; });
      ck(tag + ' C2 달란트 미래 주일(' + SUN_FUT + '): 🔒 잠김 안내(아직 오지 않은 날짜) · 지급 버튼 전부 비활성 · 잠금 풀기 없음', tf.cls.indexOf('future') >= 0 && tf.txt.indexOf('아직 오지 않은 날짜') >= 0 && tf.n > 0 && tf.dis === tf.n && !tf.unlock, tf);
      if (GAP0 >= 0) { await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(260); }
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(340);   /* 지난 주일 → 열림 */
      const tOpen = await page.evaluate(() => ({ lock: !!document.querySelector('.ch-stu-tal-lock'), dis: Array.from(document.querySelectorAll('tr[data-sid="s1"] button.aw')).filter((b) => b.disabled).length, n: document.querySelectorAll('tr[data-sid="s1"] button.aw').length }));
      ck(tag + ' C3 달란트 지난 주일(' + SUN_REC + ' · ' + diffDays(SUN_REC, TODAY) + '일 전): 잠금 없음 · 지급 버튼 활성', !tOpen.lock && tOpen.n > 0 && tOpen.dis === 0, tOpen);
      await page.evaluate(() => { const b = document.querySelector('tr[data-sid="s1"] button.aw'); if (b) b.click(); }); await sleep(600);
      ck(tag + ' C4 잠금 없는 날 지급 버튼 클릭 → church_tal_elem/' + SUN_REC + ' 저장', await page.evaluate((d) => !!(window.__db.church_tal_elem[d] || {}).s1, SUN_REC), null);
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(320);   /* 8일 전~ → 잠김 */
      await page.evaluate(() => { const b = document.querySelector('#chStuTalUnlock'); if (b) b.click(); }); await sleep(280);
      const tu = await page.evaluate(() => ({ open: !!document.querySelector('.ch-stu-tal-lock.open'), relock: !!document.querySelector('.ch-stu-tal-relock'), dis: Array.from(document.querySelectorAll('tr[data-sid="s1"] button.aw')).filter((b) => b.disabled).length }));
      ck(tag + ' C5 🔒 잠금 풀기(달란트) → 🔓 안내·다시 잠그기 · 지급 버튼 활성', tu.open && tu.relock && tu.dis === 0, tu);
      await page.evaluate(() => { const b = document.querySelector('tr[data-sid="s1"] button.aw'); if (b) b.click(); }); await sleep(600);
      ck(tag + ' C6 잠금을 푼 뒤 지급 클릭 → church_tal_elem/' + SUN_PAST + ' 저장', await page.evaluate((d) => !!(window.__db.church_tal_elem[d] || {}).s1, SUN_PAST), null);
      await page.evaluate(() => { const b = document.querySelector('.ch-stu-tal-relock'); if (b) b.click(); }); await sleep(240);
      ck(tag + ' C7 🔒 다시 잠그기 → 다시 잠김(버튼 비활성)', await page.evaluate(() => !!document.querySelector('.ch-stu-tal-lock.past') && Array.from(document.querySelectorAll('tr[data-sid="s1"] button.aw')).every((b) => b.disabled)), null);
      ck(tag + ' C8 가로 넘침 0(달란트)', await over(page), null);
      await page.close();
    }

    /* ============ D) 보기 전용 계정: 잠금 풀기 버튼 미노출 ============ */
    {
      const page = await newPage(w, h, U_VIEW);
      await gotoPortal(page);
      await openMenu(page, 'student');
      await page.waitForFunction(() => !!document.querySelector('.ch-stu-tabs .ch-btn'), { timeout: 8000 }).catch(() => {});
      await sleep(350);
      await clickBtn(page, '.ch-stu-tabs .ch-btn', '출석'); await sleep(220);
      await clickBtn(page, '.ch-stu-subtabs .ch-btn', '출석체크'); await sleep(300);
      for (let i = 0; i < 3; i++) { await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(220); }
      const v = await page.evaluate(() => ({ past: !!document.querySelector('.ch-stu-lock.past'), unlock: !!document.querySelector('#chStuAttUnlock') || !!document.querySelector('#chStuTalUnlock') }));
      ck(tag + ' D1 보기 전용 계정: 지난 날 잠김 안내만 · 잠금 풀기 버튼 없음(권한 우회 금지)', v.past && !v.unlock, v);
      await page.close();
    }

    /* ============ E) 주일학교: Enter·자동완성·담당자 저장→팝업 반영·날짜 열 고정·교제록 공유 ============ */
    {
      const page = await newPage(w, h, U_OWNER);
      await gotoPortal(page);
      await openMenu(page, 'sunday');
      await page.waitForFunction(() => !!document.querySelector('.ch-wk-duties-btn'), { timeout: 8000 }).catch(() => {});
      await sleep(400);
      await page.evaluate(() => { const b = document.querySelector('.eb-slot .ch-btn'); if (b) b.click(); }); await sleep(420);
      await page.waitForFunction(() => !!document.querySelector('.ch-curform .ch-gridwrap'), { timeout: 6000 }).catch(() => {});
      const eg = await page.evaluate(() => {
        const cur = document.querySelector('.ch-curform'); if (!cur) return { miss: true };
        const trs = Array.from(cur.querySelectorAll('tbody tr'));
        const in0 = trs[0].children[3].firstChild, in1 = trs[1].children[3].firstChild;
        in0.focus();
        const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        in0.dispatchEvent(ev);
        const moved = document.activeElement === in1;
        /* 한글 IME 조합 중(keyCode 229) Enter 는 이동하지 않는다 */
        in0.focus();
        const evIme = new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true });
        Object.defineProperty(evIme, 'keyCode', { get: () => 229 });
        in0.dispatchEvent(evIme);
        const stayed = document.activeElement === in0;
        return { moved, stayed, ev: ev.defaultPrevented, over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' E1 공과표 그리드 Enter → 같은 열(공과 담당) 아래 행 입력칸으로 포커스 이동 · IME 조합 중 Enter 는 무시 · 가로 넘침 0', !eg.miss && eg.moved && eg.stayed && eg.ev && eg.over, eg);
      /* 자동완성: 담당자 이름 부분 → 표시, 완전 일치 → 숨김 */
      const acSel = '.ch-wk-staffrow input';
      const acPos = await page.evaluate((s) => { const inp = document.querySelectorAll(s)[1]; if (!inp) return null; inp.focus(); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); return true; }, acSel);
      if (acPos) {
        await page.keyboard.type('위하', { delay: 40 }); await sleep(200);
        const part = await page.evaluate(() => { const l = document.querySelector('.ch-ac-list'); return { list: !!l, items: l ? Array.from(l.querySelectorAll('.ch-ac-item')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()) : [] }; });
        await page.keyboard.type('영', { delay: 40 }); await sleep(220);
        const full = await page.evaluate(() => !!document.querySelector('.ch-ac-list'));
        ck(tag + ' E2 담당자 이름 부분 입력(위하) → 자동완성 목록 표시 · 완전 일치(위하영) → 목록 즉시 숨김', part.list && part.items.some((t) => t.indexOf('위하영') >= 0) && !full, { part: part.items, full });
      } else ck(tag + ' E2 담당자 이름 입력칸', false, null);
      /* 담당자 기입 → 저장 → 📋 팝업 내 기능 모아보기에 반영 */
      const edited = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('.ch-wk-staffrow'));
        for (const r of rows) {
          const ins = r.querySelectorAll('input'); const role = ins[0], nm = ins[1];
          if (role.value.trim() === '찬율') { nm.value = '최성영'; nm.dispatchEvent(new Event('input', { bubbles: true })); return true; }
        }
        return false;
      });
      await clickBtn(page, 'button', '수정완료'); await sleep(250);
      await acceptDialogs(page, 6); await sleep(700); await acceptDialogs(page, 4); await sleep(300);
      const savedStaff = await page.evaluate((mk) => { const w = (window.__db.church_week_elem || {})[mk] || {}; return (w.staff || []).some((s) => s.role === '찬율' && s.name === '최성영'); }, MON0);
      ck(tag + ' E3 주일 편집 화면에서 담당자(찬율·최성영) 기입 → 수정완료 저장 → church_week_elem/' + MON0 + '.staff 반영', edited && savedStaff, { edited, savedStaff });
      await page.waitForFunction(() => !!document.querySelector('.ch-wk-duties-btn'), { timeout: 6000 }).catch(() => {});
      await sleep(300);
      await page.evaluate(() => { const b = document.querySelector('.ch-wk-duties-btn'); if (b) b.click(); }); await sleep(650);
      const pop = await page.evaluate(() => {
        const ov = document.querySelector('.ch-duty-ov'); if (!ov) return { miss: true };
        const cards = Array.from(ov.querySelectorAll('.ch-duty-card')).map((c) => c.getAttribute('data-role') + '@' + c.getAttribute('data-sun') + '@' + c.getAttribute('data-dept'));
        const modeBtns = Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn'));
        return { cards, title: (ov.querySelector('.ch-duty-pop-t') || {}).textContent || '', over: ov.scrollWidth <= innerWidth + 2 };
      });
      ck(tag + ' E4 저장 직후 📋 기능 모아보기 팝업 → 내 기능 모아보기에 방금 기입한 「찬율」 카드가 바로 반영', !pop.miss && pop.cards.some((c) => c.indexOf('찬율@') === 0 && c.indexOf('@elem') >= 0), pop.cards);
      await clickBtn(page, '.ch-duty-ov .ch-tchr-dutymode .ch-btn', '전체'); await sleep(320);
      const tblChk = await page.evaluate(() => {
        const ov = document.querySelector('.ch-duty-ov'); if (!ov) return { miss: true };
        const deptBtns = Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).map((b) => b.textContent.replace(/\s+/g, ' ').trim());
        const prim = ov.querySelector('.ch-duty-dept .ch-btn.primary');
        const tbl = ov.querySelector('.ch-duty-tbl'); const wrap = ov.querySelector('.ch-duty-tblwrap');
        if (!tbl || !wrap) return { deptBtns, prim: prim ? prim.textContent.trim() : '', noTbl: true };
        const headTxt = tbl.querySelector('thead').textContent.replace(/\s+/g, ' ');
        const td0 = tbl.querySelector('tbody tr td');
        const before = { left: Math.round(td0.getBoundingClientRect().left), bg: getComputedStyle(td0).backgroundColor, pos: getComputedStyle(td0).position, z: getComputedStyle(td0).zIndex, wrapLeft: Math.round(wrap.getBoundingClientRect().left) };
        wrap.scrollLeft = wrap.scrollWidth;
        const after = { left: Math.round(td0.getBoundingClientRect().left), bg: getComputedStyle(td0).backgroundColor };
        const th0 = tbl.querySelector('thead th');
        return { deptBtns, prim: prim ? prim.textContent.trim() : '', hasChoi: tbl.textContent.indexOf('최성영') >= 0, headTxt: headTxt.slice(0, 60), before, after, scrollMoved: wrap.scrollLeft > 0, thPos: getComputedStyle(th0).position, thZ: getComputedStyle(th0).zIndex, thBg: getComputedStyle(th0).backgroundColor, over: ov.scrollWidth <= innerWidth + 2 };
      });
      ck(tag + ' E5 전체 기능 팝업: 부서 필터 유치부/초등부 2개(전체 없음) · 기본 초등부 · 방금 기입한 최성영 표시 · 가로 넘침 0', !tblChk.miss && tblChk.deptBtns.join('|') === '🐥 유치부|🎒 초등부' && (tblChk.prim || '').indexOf('초등부') >= 0 && tblChk.hasChoi && tblChk.over, tblChk);
      ck(tag + ' E6 전체 기능 표 날짜 열 왼쪽 고정: 가로 스크롤 후에도 td/ th 의 왼쪽 위치 유지 · position sticky · 불투명 배경(본문/헤더) · 헤더 z-index 더 위', !tblChk.noTbl && tblChk.scrollMoved && Math.abs(tblChk.after.left - tblChk.before.left) <= 1 && tblChk.before.pos === 'sticky' && tblChk.thPos === 'sticky' && !/rgba\(0,\s*0,\s*0,\s*0\)|transparent/.test(tblChk.before.bg) && !/rgba\(0,\s*0,\s*0,\s*0\)|transparent/.test(tblChk.thBg) && Number(tblChk.thZ) > Number(tblChk.before.z), tblChk);
      await page.evaluate(() => { const b = document.querySelector('.ch-duty-pop-x'); if (b) b.click(); }); await sleep(200);
      /* 공과·담당자표: 날짜 열만 고정 */
      await page.evaluate(() => { const b = document.querySelector('.eb-slot .ch-btn'); if (b) b.click(); }); await sleep(450);
      const gridChk = await page.evaluate(() => {
        const wrap = document.querySelector('.ch-curform .ch-gridwrap'); if (!wrap) return { miss: true };
        const tbl = wrap.querySelector('table'); const tr = tbl.querySelector('tbody tr');
        const td0 = tr.children[0], td1 = tr.children[1], td2 = tr.children[2];
        const th0 = tbl.querySelector('thead th');
        const b0 = Math.round(td0.getBoundingClientRect().left), b2 = Math.round(td2.getBoundingClientRect().left);
        wrap.scrollLeft = Math.min(wrap.scrollWidth, 600);
        const a0 = Math.round(td0.getBoundingClientRect().left), a2 = Math.round(td2.getBoundingClientRect().left);
        const cs0 = getComputedStyle(td0), cs2 = getComputedStyle(td2), csh = getComputedStyle(th0);
        return { scrolled: wrap.scrollLeft > 0, b0, a0, b2, a2, p0: cs0.position, p2: cs2.position, bg0: cs0.backgroundColor, ph: csh.position, bgh: csh.backgroundColor, text0: td0.firstChild.value };
      });
      ck(tag + ' E7 공과·담당자표: 가로 스크롤 후에도 「날짜」 열만 왼쪽 고정(sticky · 위치 유지 · 불투명 배경) · 다른 열(과)은 함께 밀림', !gridChk.miss && gridChk.scrolled && Math.abs(gridChk.a0 - gridChk.b0) <= 1 && gridChk.p0 === 'sticky' && gridChk.ph === 'sticky' && gridChk.p2 !== 'sticky' && gridChk.a2 < gridChk.b2 && !/rgba\(0,\s*0,\s*0,\s*0\)|transparent/.test(gridChk.bg0), gridChk);
      ck(tag + ' E8 가로 넘침 0(주일학교)', await over(page), null);
      /* 교제록 공유 문구: 📅 날짜 줄부터 · 중복 미리보기 없음 — ← 메뉴로 돌아가 교사모임 열기 */
      await page.evaluate(() => { const b = document.querySelector('.ch-back'); if (b) b.click(); }); await sleep(800);
      await openMenu(page, 'teacher');
      await page.waitForFunction(() => !!document.querySelector('.ch-tf-card'), { timeout: 8000 }).catch(() => {});
      await sleep(350);
      await clickBtn(page, '.ch-tf-div .ch-btn', '유치부'); await sleep(300);
      await page.evaluate(() => { const b = document.querySelector('.ch-tf-card .ch-tf-sum'); if (b) b.click(); }); await sleep(250);
      const shb = await page.evaluate(() => { const b = document.querySelector('.ch-tf-card .ch-tf-foot .ch-tf-share'); if (b) { b.click(); return true; } return false; });
      await sleep(350);
      const share = await page.evaluate(() => {
        const ov = document.querySelector('.ch-share-ov'); if (!ov) return null;
        const ta = ov.querySelector('.ch-share-text');
        return { first: ta ? ta.value.split('\n')[0] : '', hasBook: ta ? ta.value.indexOf('📖') >= 0 : false, prev: !!ov.querySelector('.ch-share-prev'), copy: !!ov.querySelector('#chShareCopy') };
      });
      ck(tag + ' E9 교제록 공유 문구: 맨 위 📖 줄 없이 「📅 날짜」 줄부터 · 모달 상단 중복 미리보기 상자(.ch-share-prev) 없음', !!share && share.first.indexOf('📅') === 0 && !share.hasBook && !share.prev && share.copy, share);
      await page.close();
    }
  }

  console.log('\n1226-28 브라우저 검증: ' + pass + '/' + total + ' 통과 · 콘솔 에러 ' + errors.length + ' · 실제 firebase 요청 ' + realFirebase);
  if (errors.length) console.log('errors:', JSON.stringify(errors.slice(0, 8)));
  const okAll = pass === total && errors.length === 0 && realFirebase === 0;
  await browser.close(); srv.close();
  process.exit(okAll ? 0 : 1);
})();
