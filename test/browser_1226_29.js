// 1226-29 브라우저 검증
//   ① 학생관리 출석체크 ↔ 달란트 「출석」 양방향 자동 연동 (출석→달란트, 달란트→출석, 해제도 양쪽)
//   ② 당일만 열림(0일) 잠금 — 당일 열림 · 하루 지난 날 🔒 잠김 + 잠금 풀기 · 다음 주일(미래) 잠김
//   ③ 주일학교 초등부 공과·담당자표 저장 → 📋 전체 기능 모아보기(기본 전체 부서) → 방금 저장한 초등부 행이 보임
//   ④ 기능 모아보기 두 버튼 줄(내 기능/전체 기능 ↔ 유치부/초등부) 좌우 끝선·너비·높이 픽셀 일치
//   · 390×844 · 360×640 · 로컬 mock DB만 · 운영 Firebase 요청 0 · 콘솔 에러 0 · 가로 넘침 0 · 시계 2027-01-03(주일) 고정
//  스크린샷(기본 outDir=test/shots): att_tal_sync_1226_29_390.png · lock_1day_1226_29_390.png · duty_popup_align_1226_29_390.png
// usage: node test/browser_1226_29.js [rootDir] [outDir]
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

/* 1226-29: 시계를 2027-01-03(주일) 12:00 KST 로 고정 — 당일만 열림 잠금/오늘 열림 검증이 실제 날짜와 무관하게 같게 동작 */
const NOW_ISO = '2027-01-03T12:00:00+09:00';
const TODAY = '2027-01-03';
const YM = TODAY.slice(0, 7);
const addDaysS = (s, n) => { const p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
const dowOf = (s) => new Date(s + 'T00:00:00Z').getUTCDay();
const diffDays = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const sundayOf = (s) => addDaysS(s, (7 - dowOf(s)) % 7);
const mondayOf = (s) => addDaysS(s, -((dowOf(s) + 6) % 7));
const SUN0 = '2027-01-03';        /* 이번 주 주일 = 오늘 · 열림 */
const SUN_FUT = '2027-01-10';     /* 다음 주일(미래) · 잠김 */
const SUN_REC = '2026-12-27';     /* 지난 주일(하루 지난 날) · 잠김 + 잠금 풀기 */
const SUN_PAST = '2026-12-20';
const MON0 = '2026-12-28';
const mondayOfSun = (s) => addDaysS(s, -6);
const WED_REC = '2026-12-30';
const WED_PAST = '2026-12-16';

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
        if (sessionStorage.getItem('__seeded_1226_29')) return;
        sessionStorage.setItem('__seeded_1226_29', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_' + u.key, '1');
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        sessionStorage.setItem('church_hub_tab', 'home');
        sessionStorage.setItem('church_div', 'elem');
      } catch (e) {}
    }, user);
    await page.evaluateOnNewDocument((nowIso) => {
      try {
        var R = Date, F = new Date(nowIso).getTime();
        function D() { if (!(this instanceof D)) return new R(F).toString(); var a = [].slice.call(arguments); if (!a.length) return new R(F); return new (Function.prototype.bind.apply(R, [null].concat(a)))(); }
        D.now = function () { return F; }; D.parse = R.parse; D.UTC = R.UTC; D.prototype = R.prototype; Object.setPrototypeOf(D, R); Date = D;
      } catch (e) {}
    }, NOW_ISO);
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

    /* ============ A) 학생관리: 출석체크 ↔ 출석 달란트 양방향 자동 연동 + 당일만 열림 잠금 ============ */
    {
      const page = await newPage(w, h, U_OWNER);
      await gotoPortal(page);
      await openMenu(page, 'student');
      await page.waitForFunction(() => !!document.querySelector('.ch-stu-tabs .ch-btn'), { timeout: 8000 }).catch(() => {});
      await sleep(420);
      await clickBtn(page, '.ch-stu-tabs .ch-btn', '출석'); await sleep(260);
      await clickBtn(page, '.ch-stu-subtabs .ch-btn', '출석체크'); await sleep(360);
      const d0 = await page.evaluate(() => ({ lock: !!document.querySelector('.ch-stu-lock'), rows: document.querySelectorAll('[data-sid]').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
      ck(tag + ' A1 학생 출석 당일(' + TODAY + ' 주일): 잠금 없음 · 학생 줄 있음 · 가로 넘침 0', !d0.lock && d0.rows > 0 && d0.over, d0);
      await page.evaluate(() => { const r = document.querySelector('[data-sid="s1"]'); if (r) r.click(); }); await sleep(700);
      const a1 = await page.evaluate(() => { const att = (window.__db.church_att_elem['2027-01-03'] || {}).s1; const tal = ((window.__db.church_tal_elem['2027-01-03'] || {}).s1 || {}).att; return { att, tal }; });
      ck(tag + ' A2 방향 A: 출석 체크 → church_att_elem/2027-01-03.s1 = true + 같은 날짜 달란트 「출석」 자동 지급(att = 1)', a1.att === true && a1.tal === 1, a1);
      if (w === 390) await shot(page, 'att_tal_sync_1226_29_390.png');
      await page.evaluate(() => { const r = document.querySelector('[data-sid="s1"]'); if (r) r.click(); }); await sleep(700);
      const a2 = await page.evaluate(() => { const att = (window.__db.church_att_elem['2027-01-03'] || {}).s1; const tal = ((window.__db.church_tal_elem['2027-01-03'] || {}).s1 || {}).att; return { att, tal }; });
      ck(tag + ' A3 방향 A 해제: 출석을 다시 누르면 달란트 「출석」도 함께 해제(att 사라짐)', a2.att === undefined && a2.tal === undefined, a2);

      /* 방향 B: 달란트 지급 탭에서 「출석」을 누르면 학생 출석도 체크 */
      await clickBtn(page, '.ch-stu-tabs .ch-btn', '달란트'); await sleep(280);
      await clickBtn(page, '.ch-stu-subtabs .ch-btn', '달란트 지급'); await sleep(380);
      const t0 = await page.evaluate(() => ({ lock: !!document.querySelector('.ch-stu-tal-lock'), btns: document.querySelectorAll('tr[data-sid="s1"] button.aw').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
      ck(tag + ' A4 달란트 지급 탭 당일(' + TODAY + '): 잠금 없음 · 지급 버튼 있음 · 가로 넘침 0', !t0.lock && t0.btns > 0 && t0.over, t0);
      await page.evaluate(() => { const b = document.querySelector('tr[data-sid="s1"] button.aw'); if (b) b.click(); }); await sleep(700);
      const b1 = await page.evaluate(() => { const att = (window.__db.church_att_elem['2027-01-03'] || {}).s1; const tal = ((window.__db.church_tal_elem['2027-01-03'] || {}).s1 || {}).att; return { att, tal }; });
      ck(tag + ' A5 방향 B: 달란트 「출석」 체크 → 같은 날짜 학생 출석 자동 체크(church_att_elem/2027-01-03.s1 = true · att = 1)', b1.att === true && b1.tal === 1, b1);
      await clickBtn(page, '.ch-stu-tabs .ch-btn', '출석'); await sleep(260);
      await clickBtn(page, '.ch-stu-subtabs .ch-btn', '출석체크'); await sleep(360);
      const seen = await page.evaluate(() => { const r = document.querySelector('[data-sid="s1"]'); return { txt: r ? r.textContent.replace(/\s+/g, ' ').trim().slice(0, 20) : '', on: r ? r.textContent.indexOf('✅') >= 0 : false }; });
      ck(tag + ' A6 달란트에서 체크한 출석이 출석체크 탭에도 ✅ 로 보인다', seen.on, seen);
      await clickBtn(page, '.ch-stu-tabs .ch-btn', '달란트'); await sleep(260);
      await clickBtn(page, '.ch-stu-subtabs .ch-btn', '달란트 지급'); await sleep(360);
      await page.evaluate(() => { const b = document.querySelector('tr[data-sid="s1"] button.aw'); if (b) b.click(); }); await sleep(700);
      const b2 = await page.evaluate(() => { const att = (window.__db.church_att_elem['2027-01-03'] || {}).s1; const tal = ((window.__db.church_tal_elem['2027-01-03'] || {}).s1 || {}).att; return { att, tal }; });
      ck(tag + ' A7 방향 B 해제: 달란트 「출석」을 다시 누르면 학생 출석도 함께 해제', b2.att === undefined && b2.tal === undefined, b2);

      /* 잠금: 지난 주일(2026-12-27) → 하루 지난 날 🔒 잠김 + 잠금 풀기 */
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-prev'); if (b) b.click(); }); await sleep(380);
      const lp = await page.evaluate(() => { const l = document.querySelector('.ch-stu-tal-lock'); const btns = Array.from(document.querySelectorAll('tr[data-sid="s1"] button.aw')); const ul = document.querySelector('#chStuTalUnlock'); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', n: btns.length, dis: btns.filter((b) => b.disabled).length, ul: ul ? ul.textContent.trim() : '', over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
      ck(tag + ' A8 달란트 하루 지난 날(' + SUN_REC + '): 🔒 잠김 안내(하루 지난 날짜) · 지급 버튼 비활성 · 🔒 잠금 풀기 · 가로 넘침 0', lp.cls.indexOf('past') >= 0 && lp.txt.indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && lp.txt.indexOf('당일(오늘)만') >= 0 && lp.n > 0 && lp.dis === lp.n && lp.ul.indexOf('🔒 잠금 풀기') >= 0 && lp.over, lp);
      const nBefore = await page.evaluate(() => !window.__db.church_tal_elem['2026-12-27']);
      await page.evaluate(() => { const b = document.querySelector('tr[data-sid="s1"] button.aw'); if (b) b.click(); }); await sleep(400);
      const nAfter = await page.evaluate(() => !window.__db.church_tal_elem['2026-12-27'] && !(window.__db.church_att_elem['2026-12-27'] || {}).s1);
      ck(tag + ' A9 잠긴 달란트 버튼을 눌러도 저장 0(출석 우회 포함)', nBefore && nAfter, { nBefore, nAfter });
      await page.evaluate(() => { const b = document.querySelector('#chStuTalUnlock'); if (b) b.click(); }); await sleep(300);
      await page.evaluate(() => { const b = document.querySelector('tr[data-sid="s1"] button.aw'); if (b) b.click(); }); await sleep(700);
      const lu = await page.evaluate(() => ({ att: (window.__db.church_att_elem['2026-12-27'] || {}).s1, tal: ((window.__db.church_tal_elem['2026-12-27'] || {}).s1 || {}).att }));
      ck(tag + ' A10 잠금을 푼 날 달란트 「출석」 클릭 → 학생 출석까지 함께 연동 저장', lu.att === true && lu.tal === 1, lu);

      /* 출석 탭에서 지난 주일 잠김 화면(대표 스크린샷) */
      await clickBtn(page, '.ch-stu-tabs .ch-btn', '출석'); await sleep(260);
      await clickBtn(page, '.ch-stu-subtabs .ch-btn', '출석체크'); await sleep(380);
      const al = await page.evaluate(() => { const l = document.querySelector('.ch-stu-lock'); const acts = Array.from(document.querySelectorAll('.ch-att-acts .ch-btn')); const ul = document.querySelector('#chStuAttUnlock'); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', dis: acts.filter((b) => b.disabled).length, acts: acts.length, ul: ul ? ul.textContent.trim() : '' }; });
      ck(tag + ' A11 학생 출석 하루 지난 날(' + SUN_REC + '): 🔒 잠김 · 전체 출석/초기화 비활성 · 🔒 잠금 풀기 버튼', al.cls.indexOf('past') >= 0 && al.txt.indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && al.acts > 0 && al.dis === al.acts && al.ul.indexOf('🔒 잠금 풀기') >= 0, al);
      if (w === 390) await shot(page, 'lock_1day_1226_29_390.png');
      const beforeC = await page.evaluate(() => JSON.stringify(window.__db.church_att_elem['2026-12-27'] || {}));
      await page.evaluate(() => { const r = document.querySelector('[data-sid="s2"]'); if (r) r.click(); }); await sleep(400);
      const afterC = await page.evaluate(() => JSON.stringify(window.__db.church_att_elem['2026-12-27'] || {}));
      ck(tag + ' A12 잠긴 출석 줄을 눌러도 저장 0', beforeC === afterC, { beforeC, afterC });

      /* 다음 주일(미래) → 잠김 · 잠금 풀기 없음 */
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-next'); if (b) b.click(); }); await sleep(300);
      await page.evaluate(() => { const b = document.querySelector('.ch-drow-next'); if (b) b.click(); }); await sleep(340);
      const fut = await page.evaluate(() => { const l = document.querySelector('.ch-stu-lock'); return { cls: l ? l.className : '', txt: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', unlock: !!document.querySelector('#chStuAttUnlock') }; });
      ck(tag + ' A13 다음 주일(' + SUN_FUT + ' · 미래): 🔒 잠김 안내(아직 오지 않은 날짜) · 잠금 풀기 없음', fut.cls.indexOf('future') >= 0 && fut.txt.indexOf('아직 오지 않은 날짜') >= 0 && !fut.unlock, fut);
      ck(tag + ' A14 가로 넘침 0(학생관리)', await over(page), null);
      await page.close();
    }

    /* ============ B) 주일학교: 초등부 공과 담당표 저장 → 📋 전체 기능 모아보기 반영 · 버튼 정렬 ============ */
    {
      const page = await newPage(w, h, U_OWNER);
      await gotoPortal(page);
      await openMenu(page, 'sunday');
      await page.waitForFunction(() => !!document.querySelector('.ch-wk-duties-btn'), { timeout: 8000 }).catch(() => {});
      await sleep(420);
      await page.evaluate(() => { const b = document.querySelector('.eb-slot .ch-btn'); if (b) b.click(); }); await sleep(450);
      await page.waitForFunction(() => !!document.querySelector('.ch-curform .ch-gridwrap'), { timeout: 6000 }).catch(() => {});
      const c0 = await page.evaluate(() => {
        const tr = document.querySelector('.ch-curform tbody tr'); if (!tr) return null;
        const inp = tr.children[3].firstChild; inp.value = '위하영'; inp.dispatchEvent(new Event('input', { bubbles: true }));
        return { date: tr.children[0].firstChild.value, val: inp.value };
      });
      await sleep(150);
      await clickBtn(page, '.ch-curform button', '저장'); await sleep(320);
      await acceptDialogs(page, 6); await sleep(900); await acceptDialogs(page, 4); await sleep(350);
      const saved = await page.evaluate(() => ((window.__db.church_week_elem['2026-12-28'] || {}).staff || []).map((s) => s.role + ':' + s.name));
      ck(tag + ' B1 초등부 공과·담당자표 첫 줄(' + (c0 ? c0.date : '') + ') 공과 담당 위하영 저장 → church_week_elem/2026-12-28.staff 에 { role: 공과, name: 위하영 }', !!c0 && c0.date === '2027-01-03' && saved.indexOf('공과:위하영') >= 0, saved);
      await page.waitForFunction(() => !!document.querySelector('.ch-wk-duties-btn'), { timeout: 6000 }).catch(() => {});
      await sleep(350);
      await page.evaluate(() => { const b = document.querySelector('.ch-wk-duties-btn'); if (b) b.click(); }); await sleep(800);
      await clickBtn(page, '.ch-duty-ov .ch-tchr-dutymode .ch-btn', '전체'); await sleep(400);
      const pop = await page.evaluate(() => {
        const ov = document.querySelector('.ch-duty-ov'); if (!ov) return { miss: true };
        const tbl = ov.querySelector('.ch-duty-tbl'); if (!tbl) return { noTbl: true };
        const rows = Array.from(tbl.querySelectorAll('tbody tr'));
        const r1 = rows.find((t) => t.getAttribute('data-sun') === '2027-01-03' && t.getAttribute('data-dept') === 'elem');
        const dbtns = Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn'));
        const mbtns = Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn'));
        const rect = (b) => { const r = b.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
        return { rows: rows.length, r1: r1 ? r1.textContent.replace(/\s+/g, ' ').trim() : '', prim: dbtns.filter((b) => b.classList.contains('primary')).length,
          deptLabels: dbtns.map((b) => b.textContent.trim()), modeRects: mbtns.map(rect), deptRects: dbtns.map(rect), over: ov.scrollWidth <= innerWidth + 2 };
      });
      ck(tag + ' B2 📋 전체 기능 모아보기(1226-30: 부서는 소속/화면 부서 하나만): 초등부 primary 1 · 방금 저장한 초등부 2027-01-03 행이 강사 위하영으로 보인다 · 가로 넘침 0',
        !pop.miss && !pop.noTbl && pop.rows > 0 && pop.prim === 1 && pop.r1.indexOf('위하영') >= 0 && pop.over, pop);
      const mr = pop.modeRects || [], dr = pop.deptRects || [];
      const alignOk = mr.length === 2 && dr.length === 2 && mr[0].l === dr[0].l && mr[1].r === dr[1].r && Math.abs(mr[0].w - dr[0].w) <= 1 && Math.abs(mr[1].w - dr[1].w) <= 1 && mr[0].h === dr[0].h && mr[1].h === dr[1].h;
      ck(tag + ' B3 버튼 정렬: 위(내 기능/전체 기능) 줄과 아래(유치부/초등부) 줄의 좌우 끝선·너비·높이가 픽셀 단위로 같다(50:50)', alignOk, { mr, dr });
      if (w === 390) await shot(page, 'duty_popup_align_1226_29_390.png');
      await clickBtn(page, '.ch-duty-ov .ch-duty-dept .ch-btn', '초등부'); await sleep(300);
      const p2 = await page.evaluate(() => { const rows = Array.from(document.querySelectorAll('.ch-duty-ov .ch-duty-tbl tbody tr')); return { n: rows.length, allElem: rows.every((r) => r.getAttribute('data-dept') === 'elem'), has: rows.some((r) => (r.textContent || '').indexOf('위하영') >= 0), prim: document.querySelectorAll('.ch-duty-ov .ch-duty-dept .ch-btn.primary').length }; });
      ck(tag + ' B4 🎒 초등부 필터 → 초등부 행만 · 위하영 행 유지 · primary 1', p2.allElem && p2.has && p2.prim === 1, p2);
      await clickBtn(page, '.ch-duty-ov .ch-duty-dept .ch-btn', '초등부'); await sleep(300);
      const p3 = await page.evaluate(() => document.querySelectorAll('.ch-duty-ov .ch-duty-dept .ch-btn.primary').length);
      ck(tag + ' B5 이미 고른 부서 버튼을 다시 눌러도 그대로 그 부서 하나만(1226-30: 합치기 없음 · primary 1)', p3 === 1, p3);
      ck(tag + ' B6 가로 넘침 0(주일학교·팝업)', await over(page), null);
      await page.close();
    }
  }

  console.log('\n1226-29 브라우저 검증: ' + pass + '/' + total + ' 통과 · 콘솔 에러 ' + errors.length + ' · 실제 firebase 요청 ' + realFirebase);
  if (errors.length) console.log('errors:', JSON.stringify(errors.slice(0, 8)));
  const okAll = pass === total && errors.length === 0 && realFirebase === 0;
  await browser.close(); srv.close();
  process.exit(okAll ? 0 : 1);
})();
