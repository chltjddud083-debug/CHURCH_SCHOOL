// 1226-30 브라우저 검증 — 교회학교 모아보기·공과표 연동·정렬 1226-30
//   ① 초등부 공과·담당자표(2027) 고정 「날짜」 열: 스크롤 전·후 모두 2027-01-03 잘림 0 · 옆 찬율 담당 칸과 겹침 0 (getBoundingClientRect + 글자폭 검증)
//   ② 공과표에 캡처 2와 같은 담당자(찬율 선주향 · 찬양 손다민 · 반주 위하영 · 손유희 이세빈) 입력 → 저장 → church_week_elem/2026-12-28.staff
//   ③ 📋 기능 모아보기: 열자마자 첫 줄 2027-01-03(일) · 입력한 담당자 바로 보임 · 2025·2026 빈 줄 0 · 부서는 소속(초등부) 하나만 · 「부서」 열 없음
//   ④ 모아보기 표 고정 날짜 열 가로 스크롤 후에도 잘림·겹침 0 · 위/아래 버튼 줄 50:50 정렬 유지
//   · 390×844 · 360×640 · 로컬 mock DB만 · 운영 Firebase 요청 0 · 콘솔 에러 0 · 가로 넘침 0 · 시계 2026-12-31 09:00 KST 고정
//  스크린샷(기본 outDir=test/shots): duty_popup_2027_1226_30_390.png · weekly_table_sticky_1226_30_390.png
// usage: node test/browser_1226_30.js [rootDir] [outDir]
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

/* 1226-30: 시계를 2026-12-31(목) 09:00 KST 로 고정 — 실제 보고 시점과 같게: 이번 주 주일 = 2027-01-03,
   공과·담당자표 기본 연도 = 2027, 공과표 첫 줄 = 2027-01-03 */
const NOW_ISO = '2026-12-31T09:00:00+09:00';
const TODAY = '2026-12-31';
const YM = TODAY.slice(0, 7);
const addDaysS = (s, n) => { const p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
const mondayOf = (s) => addDaysS(s, -((new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7));

const U_TEACHER = { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'class', perms: { elem: 'edit', teacher: 'edit', event: 'edit', manual: 'edit' }, createdAt: 3 };
const U_OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 };
const USERS = { u_t3: U_TEACHER, u_owner: U_OWNER };

const TEACHERS = {
  _init: 1,
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' },
  te3: { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] },
  te7: { dept: 'elem', grade: '2학년', name: '손탁안', cids: ['c2'] },
  t_sjx: { dept: 'elem', grade: '1학년', name: '선주향', cids: ['c1'] },
  t_sdm: { dept: 'elem', grade: '2학년', name: '손다민', cids: ['c2'] },
  t_ise: { dept: 'elem', grade: '4학년', name: '이세빈', cids: ['c1'] },
  tk1: { dept: 'kinder', grade: '5세반', name: '정행아', cids: ['c3'] },
  tk2: { dept: 'kinder', grade: '보조', name: '김로운', cids: ['c3'] }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 2학년', order: 2, teacherTids: ['te7'] },
  c3: { cid: 'c3', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk1', 'tk2'] }
};
const STUDENTS_ELEM = { s1: { name: '이예승', grade: '3학년', teacher: '위하영', cid: 'c1' } };

/* 실제 DB 처럼: 2025·2026 모든 주일(104주)은 sunday·updatedAt 만 있는 빈 주간 노드 — 그대로 두면 예전처럼 빈 줄이 먼저 보였다 */
const WEEK_ELEM = (() => {
  const o = {};
  let t = Date.UTC(2024, 11, 30);   /* 2024-12-30(월) → 주일 2025-01-05 부터 */
  while (t < Date.UTC(2027, 11, 27)) {
    const mk = new Date(t).toISOString().slice(0, 10), sun = addDaysS(mk, 6);
    if (sun.slice(0, 4) === '2025' || sun.slice(0, 4) === '2026') o[mk] = { sunday: sun, updatedAt: 1735000000000, updatedBy: '최성영' };
    t += 7 * 86400000;
  }
  /* 빈 2025 주에 공과표 기본 암송(verse·verseText)만 기록된 모양도 실제 DB 처럼 섞어 둔다 — 빈 줄로 취급해야 한다 */
  o['2025-01-06'] = { sunday: '2025-01-12', verse: '창세기 1:1', verseText: '태초에 하나님이 천지를 창조하시니라', updatedAt: 1735000000000, updatedBy: '최성영' };
  return o;
})();
const WEEK_KINDER = {};
const CURR = { '2027-01-03': { no: '1' } };

const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: STUDENTS_ELEM, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_week_elem: WEEK_ELEM, church_week_kinder: WEEK_KINDER, church_curriculum: CURR, church_events: {}, church_evatt: {}, church_event_tags: {},
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {},
  church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual: {}, church_manual_cats: {}, church_manual_files_meta: {}, church_manual_files_data: {}, church_manual_links: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_record_elem: {}, church_record_kinder: {}, church_budget_system: {}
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
  const ck = (name, ok, detail) => { total++; if (ok) pass++; else console.log('  ✗ FAIL ' + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 400) : '')); };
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
        if (sessionStorage.getItem('__seeded_1226_30')) return;
        sessionStorage.setItem('__seeded_1226_30', '1');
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
    const page = await newPage(w, h, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'sunday');
    await page.waitForFunction(() => !!document.querySelector('.ch-wk-duties-btn'), { timeout: 8000 }).catch(() => {});
    await sleep(420);

    /* ============ W) 초등부 공과·담당자표(2027) — 고정 날짜 열 잘림·겹침 검사 + 캡처 2 담당자 입력·저장 ============ */
    await page.evaluate(() => { const b = document.querySelector('.eb-slot .ch-btn'); if (b) b.click(); }); await sleep(450);
    await page.waitForFunction(() => !!document.querySelector('.ch-curform .ch-gridwrap'), { timeout: 6000 }).catch(() => {});
    await sleep(500);

    const t0 = await page.evaluate(() => {
      const f = document.querySelector('.ch-curform'); if (!f) return null;
      const yr = f.querySelector('input[type="number"]');
      const tr = f.querySelector('tbody tr');
      return { year: yr ? yr.value : '', date: tr ? tr.children[0].firstChild.value : '', cols: Array.from(f.querySelectorAll('thead th')).map((th) => th.textContent.trim()) };
    });
    ck(tag + ' W1 공과·담당자표: 기본 연도 2027 · 첫 줄 2027-01-03 · 열 「날짜|과|공과 주제|공과 담당|찬율 담당|찬양 담당|반주 담당|손유희 담당|암송 담당|찬율|노래로 외우는 성경 제목|암송 말씀」',
      !!t0 && t0.year === '2027' && t0.date === '2027-01-03' && t0.cols.join('|') === '날짜|과|공과 주제|공과 담당|찬율 담당|찬양 담당|반주 담당|손유희 담당|암송 담당|찬율|노래로 외우는 성경 제목|암송 말씀', t0);

    /* 캡처 2 와 같은 담당자 입력: 2027-01-03 찬율 선주향 · 찬양 손다민 · 반주 위하영 · 손유희 이세빈 */
    await page.evaluate(() => {
      const tr = document.querySelector('.ch-curform tbody tr');
      const vals = { 4: '선주향', 5: '손다민', 6: '위하영', 7: '이세빈' };
      Object.keys(vals).forEach((k) => { const inp = tr.children[+k].firstChild; inp.value = vals[k]; inp.dispatchEvent(new Event('input', { bubbles: true })); });
    });
    await sleep(200);

    const geo0 = await page.evaluate(() => {
      const wrap = document.querySelector('.ch-curform .ch-gridwrap');
      const tr = wrap.querySelector('tbody tr');
      const r = (e) => { const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(1), r: +b.right.toFixed(1), w: +b.width.toFixed(1) }; };
      const td0 = tr.children[0], inp0 = td0.firstChild, td4 = tr.children[4];
      const cs = getComputedStyle(inp0);
      const cvs = document.createElement('canvas').getContext('2d'); cvs.font = cs.fontSize + ' ' + cs.fontFamily;
      return { wr: r(wrap), td0: r(td0), inp0: r(inp0), td4: r(td4), inp0Client: inp0.clientWidth, textW: +cvs.measureText(inp0.value).width.toFixed(1),
        bg: getComputedStyle(td0).backgroundColor, z: getComputedStyle(td0).zIndex, pos: getComputedStyle(td0).position, sw: wrap.scrollWidth, cw: wrap.clientWidth };
    });
    ck(tag + ' W2 스크롤 전: 날짜 칸 폭 ≥110 · 입력칸 폭 ≥106 · 「2027-01-03」 글자폭이 입력칸 안에 들어감(잘림 0) · 날짜 칸 오른쪽 ≤ 찬율 담당 칸 왼쪽(겹침 0) · 고정(sticky)·불투명 배경·z-index≥2',
      geo0.td0.w >= 110 && geo0.inp0.w >= 106 && geo0.textW <= geo0.inp0Client && geo0.td0.r <= geo0.td4.l + 0.5 && geo0.pos === 'sticky' && geo0.bg === 'rgb(248, 250, 252)' && +geo0.z >= 2, geo0);

    /* 가로 스크롤: 찬율 담당 칸이 날짜 칸 바로 오른쪽에서 시작하도록(캡처 2 처럼 왼쪽 고정 상태) */
    const target = await page.evaluate(() => {
      const wrap = document.querySelector('.ch-curform .ch-gridwrap');
      const tr = wrap.querySelector('tbody tr');
      const wr = wrap.getBoundingClientRect(), td0 = tr.children[0].getBoundingClientRect(), td4 = tr.children[4].getBoundingClientRect();
      const off4 = td4.left - wr.left + wrap.scrollLeft;
      const dateW = td0.width;
      wrap.scrollLeft = Math.max(0, Math.round(off4 - dateW - 2));
      return { want: Math.round(off4 - dateW - 2) };
    });
    await sleep(250);
    const geo1 = await page.evaluate(() => {
      const wrap = document.querySelector('.ch-curform .ch-gridwrap');
      const tr = wrap.querySelector('tbody tr');
      const r = (e) => { const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(1), r: +b.right.toFixed(1), w: +b.width.toFixed(1) }; };
      const td0 = tr.children[0], inp0 = td0.firstChild, td4 = tr.children[4];
      const cs = getComputedStyle(inp0);
      const cvs = document.createElement('canvas').getContext('2d'); cvs.font = cs.fontSize + ' ' + cs.fontFamily;
      return { wr: r(wrap), td0: r(td0), inp0: r(inp0), td4: r(td4), sl: wrap.scrollLeft, inp0Client: inp0.clientWidth, textW: +cvs.measureText(inp0.value).width.toFixed(1),
        bg: getComputedStyle(td0).backgroundColor, z: getComputedStyle(td0).zIndex, pos: getComputedStyle(td0).position, inpVal: inp0.value, val4: td4.firstChild.value };
    });
    ck(tag + ' W3 가로 스크롤 후: 날짜 칸이 왼쪽에 고정(sticky · 왼쪽 끝 = 스크롤 영역 왼쪽) · 폭 ≥110 유지 · 「2027-01-03」 잘림 0 · 옆 찬율 담당 칸(선주향)이 날짜 칸 오른쪽에서 시작(겹침 0)',
      geo1.sl > 0 && Math.abs(geo1.td0.l - (geo1.wr.l + 1)) <= 3 && geo1.td0.w >= 110 && geo1.inp0.w >= 106 && geo1.textW <= geo1.inp0Client &&
      geo1.td0.r <= geo1.td4.l + 0.5 && geo1.pos === 'sticky' && geo1.bg === 'rgb(248, 250, 252)' && +geo1.z >= 2 && geo1.val4 === '선주향' && geo1.inpVal === '2027-01-03', Object.assign({ target }, geo1));
    if (w === 390) { await page.evaluate(() => { const f = document.querySelector('.ch-curform'); if (f && f.scrollIntoView) f.scrollIntoView({ block: 'start' }); }); await sleep(350); await shot(page, 'weekly_table_sticky_1226_30_390.png'); }

    /* 저장 → weekly.js 가 church_week_elem/2026-12-28/staff 로 저장 */
    await clickBtn(page, '.ch-curform button', '저장'); await sleep(350);
    await acceptDialogs(page, 8); await sleep(1000); await acceptDialogs(page, 6); await sleep(400);
    const saved = await page.evaluate(() => ((window.__db.church_week_elem || {})['2026-12-28'] || {}).staff || []);
    ck(tag + ' W4 저장 → church_week_elem/2026-12-28.staff = 찬율:선주향 · 찬양:손다민 · 반주:위하영 · 손유희:이세빈 (공과표 저장 모양 = 모아보기 POP_PATHS 가 읽는 경로)',
      saved.map((s) => s.role + ':' + s.name).join(',') === '찬율:선주향,찬양:손다민,반주:위하영,손유희:이세빈', saved);
    const wcount = await page.evaluate(() => Object.keys(window.__db.church_week_elem || {}).length);
    ck(tag + ' W5 저장 뒤에도 DB 에는 빈 주간 노드가 많다(2025·2026 빈 주 + 저장으로 생긴 2027 빈 주) — 팝업에서 이 빈 줄들이 걸러져야 한다', wcount >= 104, wcount);

    /* ============ P) 📋 기능 모아보기: 열자마자 2027-01-03 · 초등부 하나만 · 빈 2025 줄 없음 ============ */
    await page.waitForFunction(() => !!document.querySelector('.ch-wk-duties-btn'), { timeout: 6000 }).catch(() => {});
    await sleep(450);
    await page.evaluate(() => { const b = document.querySelector('.ch-wk-duties-btn'); if (b) b.click(); }); await sleep(1000);
    const p1 = await page.evaluate(() => {
      const ov = document.querySelector('.ch-duty-ov'); if (!ov) return { miss: true };
      const mode = Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn')).map((b) => b.textContent.trim() + (b.classList.contains('primary') ? '*' : ''));
      const dept = Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).map((b) => b.textContent.trim() + (b.classList.contains('primary') ? '*' : ''));
      const cards = Array.from(ov.querySelectorAll('.ch-duty-card')).map((c) => c.getAttribute('data-dept') + ':' + c.getAttribute('data-role') + ':' + ((c.querySelector('.ch-duty-date') || {}).textContent || ''));
      const txtAll = ov.textContent.replace(/\s+/g, ' ');
      return { mode, dept, cards, empty: txtAll.indexOf('이름으로 등록된 담당 기능이 아직 없습니다') >= 0 };
    });
    ck(tag + ' P1 📋 팝업 첫 화면: 기본 「내 기능 모아보기」 · 부서는 소속(초등부) 하나만 선택(초등부 primary · 유치부 아님) · 방금 넣은 2027-01-03 반주 담당(위하영) 카드가 보인다',
      !p1.miss && p1.mode.join('|') === '👤 내 기능 모아보기*|📋 전체 기능 모아보기' && p1.dept.join('|') === '🐥 유치부|🎒 초등부*' && p1.cards.join(',') === 'elem:반주:2027-01-03(일)' && !p1.empty, p1);

    await clickBtn(page, '.ch-duty-ov .ch-tchr-dutymode .ch-btn', '전체'); await sleep(500);
    const p2 = await page.evaluate(() => {
      const ov = document.querySelector('.ch-duty-ov');
      const tbl = ov && ov.querySelector('.ch-duty-tbl'); if (!tbl) return { noTbl: true, text: ov ? ov.textContent.replace(/\s+/g, ' ').slice(0, 240) : '' };
      const rows = Array.from(tbl.querySelectorAll('tbody tr'));
      const r0 = rows[0] ? Array.from(rows[0].querySelectorAll('td')).map((td) => td.textContent.replace(/\s+/g, ' ').trim()) : [];
      const heads = Array.from(tbl.querySelectorAll('thead th')).map((th) => th.textContent.trim());
      const dbtns = Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn'));
      const mbtns = Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn'));
      const rect = (b) => { const r = b.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
      return { rows: rows.length, suns: rows.map((r) => r.getAttribute('data-sun')), r0, heads,
        r0dept: rows[0] ? rows[0].getAttribute('data-dept') : '', r0mine: rows[0] ? rows[0].classList.contains('mine') : false,
        count: (ov.textContent.match(/등록된 주일 담당 \d+건/) || [''])[0],
        prim: dbtns.filter((b) => b.classList.contains('primary')).length, deptLabels: dbtns.map((b) => b.textContent.trim()),
        modeRects: mbtns.map(rect), deptRects: dbtns.map(rect), over: ov.scrollWidth <= innerWidth + 2 };
    });
    ck(tag + ' P2 전체 기능 모아보기 첫 화면: 첫 줄이 2027-01-03(일) · 선주향/손다민/위하영/이세빈이 바로 보임 · 「부서」 열 없음 · 2025·2026 빈 줄 0(등록 1건 · 행 1개) · 초등부 하나만 primary',
      !p2.noTbl && p2.rows === 1 && p2.suns[0] === '2027-01-03' && p2.r0dept === 'elem' && p2.r0[0] === '2027-01-03(일)' &&
      p2.r0.indexOf('선주향') >= 0 && p2.r0.indexOf('손다민') >= 0 && p2.r0.indexOf('위하영') >= 0 && p2.r0.indexOf('이세빈') >= 0 && p2.r0mine &&
      p2.heads.join('|') === '날짜|공과 이름|강사|찬율|찬양|반주|손유희|암송|분반활동|사진담당|찬양 제목' && p2.count === '등록된 주일 담당 1건' && p2.prim === 1 && p2.deptLabels.join('|') === '🐥 유치부|🎒 초등부' && p2.over,
      p2);
    if (w === 390) await shot(page, 'duty_popup_2027_1226_30_390.png');

    const mr = p2.modeRects || [], dr = p2.deptRects || [];
    const alignOk = mr.length === 2 && dr.length === 2 && mr[0].l === dr[0].l && mr[1].r === dr[1].r && Math.abs(mr[0].w - dr[0].w) <= 1 && Math.abs(mr[1].w - dr[1].w) <= 1 && mr[0].h === dr[0].h && mr[1].h === dr[1].h;
    ck(tag + ' P3 버튼 정렬 유지: 위(내 기능/전체 기능) 줄과 아래(유치부/초등부) 줄의 좌우 끝선·너비·높이가 50:50 으로 픽셀 단위 일치', alignOk, { mr, dr });

    /* 모아보기 표 고정 날짜 열: 가로 스크롤 후에도 잘림·겹침 0 */
    await page.evaluate(() => { const wrap = document.querySelector('.ch-duty-ov .ch-duty-tblwrap'); if (wrap) wrap.scrollLeft = 240; });
    await sleep(250);
    const p4 = await page.evaluate(() => {
      const wrap = document.querySelector('.ch-duty-ov .ch-duty-tblwrap'); if (!wrap) return null;
      const tr = wrap.querySelector('tbody tr'); if (!tr) return { noRow: true };
      const r = (e) => { const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(1), r: +b.right.toFixed(1), w: +b.width.toFixed(1) }; };
      const td0 = tr.children[0], th0 = wrap.querySelector('thead th');
      const cs = getComputedStyle(td0);
      const cvs = document.createElement('canvas').getContext('2d'); cvs.font = cs.fontSize + ' ' + cs.fontFamily;
      return { wr: r(wrap), td0: r(td0), th0: r(th0), txtW: +cvs.measureText(td0.textContent).width.toFixed(1),
        pad: parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), sl: wrap.scrollLeft, sw: wrap.scrollWidth, cw: wrap.clientWidth,
        pos: getComputedStyle(td0).position, bg: getComputedStyle(td0).backgroundColor, z: getComputedStyle(td0).zIndex, txt: td0.textContent.trim() };
    });
    ck(tag + ' P4 모아보기 표 가로 스크롤 후: 고정 날짜 열이 왼쪽에 · 폭 ≥114 · 「2027-01-03(일)」 글자폭+패딩 ≤ 칸 폭(잘림 0) · 불투명 배경(흰색/내 기능 파랑) · z-index≥2',
      !!p4 && p4.sl > 0 && Math.abs(p4.td0.l - (p4.wr.l + 1)) <= 3 && p4.td0.w >= 114 && p4.txtW + p4.pad <= p4.td0.w && p4.pos === 'sticky' && (p4.bg === 'rgb(255, 255, 255)' || p4.bg === 'rgb(239, 246, 255)') && +p4.z >= 2 && p4.txt === '2027-01-03(일)', p4);

    /* 부서 전환: 유치부 → 데이터 없음 안내(초등부 행 안 보임) · 다시 초등부 → 복귀 */
    await clickBtn(page, '.ch-duty-ov .ch-duty-dept .ch-btn', '유치부'); await sleep(350);
    const p5 = await page.evaluate(() => {
      const ov = document.querySelector('.ch-duty-ov');
      const rows = Array.from(ov.querySelectorAll('.ch-duty-tbl tbody tr'));
      const btns = Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn'));
      return { n: rows.length, elem: rows.filter((r) => r.getAttribute('data-dept') === 'elem').length, txt: ov.textContent.replace(/\s+/g, ' '),
        prim: btns.filter((b) => b.classList.contains('primary')).map((b) => b.textContent.trim()) };
    });
    ck(tag + ' P5 🐥 유치부 버튼 → 유치부 하나만(초등부 행 0) · 「유치부에 등록된 주일 담당 기능이 없습니다」 안내 · primary 유치부 1개',
      p5.n === 0 && p5.elem === 0 && p5.txt.indexOf('유치부에 등록된 주일 담당 기능이 없습니다') >= 0 && p5.prim.join('') === '🐥 유치부', p5);
    await clickBtn(page, '.ch-duty-ov .ch-duty-dept .ch-btn', '초등부'); await sleep(350);
    const p6 = await page.evaluate(() => {
      const ov = document.querySelector('.ch-duty-ov');
      const rows = Array.from(ov.querySelectorAll('.ch-duty-tbl tbody tr'));
      const btns = Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn'));
      return { n: rows.length, sun0: rows[0] ? rows[0].getAttribute('data-sun') : '', prim: btns.filter((b) => b.classList.contains('primary')).map((b) => b.textContent.trim()) };
    });
    ck(tag + ' P6 🎒 초등부 버튼 → 2027-01-03 1건 복귀 · primary 초등부 1개(합치기 없음)', p6.n === 1 && p6.sun0 === '2027-01-03' && p6.prim.join('') === '🎒 초등부', p6);

    ck(tag + ' P7 가로 넘침 0 (주일·팝업)', await over(page), null);
    await page.close();
  }

  console.log('\n1226-30 브라우저 검증: ' + pass + '/' + total + ' 통과 · 콘솔 에러 ' + errors.length + ' · 실제 firebase 요청 ' + realFirebase);
  if (errors.length) console.log('errors:', JSON.stringify(errors.slice(0, 8)));
  const okAll = pass === total && errors.length === 0 && realFirebase === 0;
  await browser.close(); srv.close();
  process.exit(okAll ? 0 : 1);
})();
