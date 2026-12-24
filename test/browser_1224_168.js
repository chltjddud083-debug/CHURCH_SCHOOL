// 1224-168 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 메인 홈 = TOGETHER 스타일 요약 대시보드(다가오는 일정 접힘 바 · 주일 · 학생 출석 · 교사모임/교제록 · 회계 잔액)
//  · 하단 고정 5탭 바: 주일 · 학생 · 교사 · 회계 · 설정 (권한 없는 탭은 🔒 잠금 + 토스트)
//  · 교사 탭 서브탭 4개: 일정 | 교사모임 | 교사 교제록 | 임원 교제록(관리자 전용 🔒)
//  · 설정 탭 서브탭 3개: 내 정보 | 매뉴얼 | 관리자(관리자 전용 🔒)
//  · 뒤로가기(popstate): 탭 → 메인 홈 / 메인 홈 → 토스트 「한 번 더 누르면 종료됩니다」 / 모달 → 모달만 닫힘
//  · 우하단 플로팅 스택(↑ ↓ 🏠) + 회계 화면 하단 5탭 / 콘솔 에러 0 · 가로 넘침 0
// usage: node test/browser_1224_168.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1224_168');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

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

const TEACHERS = {
  _init: 1,
  tk1: { dept: 'kinder', name: '김유치', grade: '3세반', cids: ['ck'] },
  tk2: { dept: 'kinder', name: '김로운', grade: '보조교사' },
  te3: { dept: 'elem', name: '위하영', grade: '3학년', cids: ['c1'] },
  te7: { dept: 'elem', name: '손탁안', grade: '5,6학년(남)', cids: ['c2'] },
  tmx1: { dept: 'elem', name: '최성영', grade: '교무' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te7'] },
  ck: { cid: 'ck', dept: 'kinder', name: '유치부 3세반', order: 3, teacherTids: ['tk1'] }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 },
  u_lim: { name: '제한교사', role: 'teacher', dept: '초등부', uid: 'uidlim', tid: 'te7', scope: 'all', perms: { elem: 'none', sunday: 'view', teacher: 'view', student: 'hide' }, createdAt: 5 }
};
const pad2 = (n) => (n < 10 ? '0' : '') + n;
const fmtD = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const T0 = new Date();
const TODAY = fmtD(T0);
const MON = new Date(T0.getFullYear(), T0.getMonth(), T0.getDate() - ((T0.getDay() + 6) % 7));
const SUN = new Date(MON.getFullYear(), MON.getMonth(), MON.getDate() + 6);
const LAST_SUN = new Date(T0.getFullYear(), T0.getMonth(), T0.getDate() - T0.getDay());
const addD = (d, n) => fmtD(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
const md = (s) => (+s.slice(5, 7)) + '/' + (+s.slice(8, 10));
const dayTxt = (s) => md(s) + '(' + DOW[new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getDay()] + ')';
const MONKEY = fmtD(MON), SUNKEY = fmtD(SUN), LSKEY = fmtD(LAST_SUN), YM = TODAY.slice(0, 7);
const EV1 = addD(T0, 1), EV2 = addD(T0, 2), EV2E = addD(T0, 3), EV3 = addD(T0, 4), EV4 = addD(T0, 5), EVP = addD(T0, -3);
const TATT = addD(T0, -1), FELL1 = addD(T0, -2), FELL2 = addD(T0, -9), EXECD = addD(T0, -5);

const FELL = {
  fk1: { dept: 'kinder', date: FELL1, meetingType: 'wed', title: '수요 교사모임', attendees: ['tk1', 'tk2'], content: '함께 나눈 은혜\n기도제목: 아이들 건강', author: '최성영', authorKey: 'u_owner', createdAt: 1000 },
  fk2: { dept: 'elem', date: FELL2, meetingType: 'sun', title: '주일 교사모임', attendees: ['te3', 'te7'], content: '학기 마무리 나눔', author: '위하영', authorKey: 'u_t3', createdAt: 900 },
  fe1: { dept: 'elem', date: FELL2, title: '초등부 교사 모임', attendees: ['te3'], content: '옛 기록 나눔', author: '위하영', authorKey: 'u_t3', createdAt: 800 }
};
const EXEC = {
  ex1: { date: EXECD, title: '12월 임원 모임', attendees: '최성영, 김로운', content: '송년 계획 나눔', author: '최성영', authorKey: 'u_owner', createdAt: 800 }
};
const EVENTS = {
  ev1: { title: '성탄 예배', start: EV1, divs: { elem: 1, kinder: 1 } },
  ev2: { title: '연말 수련회', start: EV2, end: EV2E, divs: { elem: 1 } },
  ev3: { title: '유치부 성탄 파티', start: EV3, divs: { kinder: 1 } },
  ev4: { title: '신년 기도회', start: EV4, divs: { elem: 1, kinder: 1 } },
  evp: { title: '지난 일정', start: EVP, divs: { elem: 1 } }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1' }, s2: { name: '김은후', grade: '5,6학년(남)', cid: 'c2' }, s3: { name: '최그림', cid: 'c1' }, s4: { name: '최그린', cid: 'c1' } },
  church_stu_kinder: { k1: { name: '김하늘', cid: 'ck' }, k2: { name: '박별', cid: 'ck' } },
  church_att_elem: (function () { const o = {}; o[LSKEY] = { s1: true, s2: true, s3: false, s4: true }; return o; })(),
  church_att_kinder: (function () { const o = {}; o[LSKEY] = { k1: true, k2: false }; return o; })(),
  church_tal_elem: {}, church_tal_kinder: {}, church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: (function () { const o = {}; o[TATT] = { te3: 'p', te7: 'p', tk1: 'p' }; return o; })(), church_teacher_absn: {}, church_teacher_off: {},
  church_teacher_fellowship: FELL, church_exec_fellowship: EXEC,
  church_week_elem: (function () { const o = {}; o[MONKEY] = { topic: '51과 새 하늘과 새 땅', staff: [{ role: '공과', name: '위하영' }, { role: '찬양', name: '손탁안' }] }; return o; })(),
  church_week_kinder: (function () { const o = {}; o[MONKEY] = { topic: '성탄 이야기', staff: [{ role: '공과', name: '김유치' }] }; return o; })(),
  church_curriculum: {},
  church_events: EVENTS, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual_cats: {},
  church_budget_system: { state: { categories: [{ id: 'bc1', yearMonth: YM, budget: 100000, support: 20000, reserve: 5000 }], expenses: [{ categoryId: 'bc1', amount: 25000, status: 'done' }], changeLog: [] } }
};
const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__net = [];
  /* 헤드리스에서는 사용자 탭이 없어 navigator.vibrate 가 콘솔 에러를 내므로 스텁으로 바꾼다 */
  window.__vibCalls = [];
  try { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: function () { window.__vibCalls.push(1); return true; } }); } catch (e) {}
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  function getPath(p) {
    const seg = p.split('/').filter(Boolean); let cur = db;
    for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; }
    return cur === undefined ? null : cur;
  }
  function setPath(p, val) {
    const seg = p.split('/').filter(Boolean); let cur = db;
    for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; }
    if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val;
  }
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve(''), clone: () => null });
    const m = ((opt && opt.method) || 'GET').toUpperCase();
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    let body = null;
    if (m === 'GET') body = JSON.parse(JSON.stringify(getPath(p)));
    else if (m === 'PUT') { const v = JSON.parse(opt.body); setPath(p, v); body = v; }
    else if (m === 'PATCH') {
      const patch = JSON.parse(opt.body);
      if (patch && typeof patch === 'object' && Object.keys(patch).some((k) => k.indexOf('/') >= 0)) {
        Object.keys(patch).forEach((k) => setPath(p + '/' + k, patch[k]));
      } else if (patch && typeof patch === 'object' && p.indexOf('/') >= 0) {
        const cur = getPath(p) || {};
        Object.keys(patch).forEach((k) => { if (patch[k] === null) delete cur[k]; else cur[k] = patch[k]; });
        setPath(p, cur);
      } else setPath(p, patch);
      body = getPath(p);
    } else if (m === 'DELETE') { setPath(p, null); body = null; }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)), clone: () => null });
  };
  window.__db = db;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, errors: [], shots: [] };
  const bad = [];

  const seed = (who) => {
    const u = who === 'owner'
      ? { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, uid: 'uido', createdAt: 1 }
      : who === 'lim'
        ? { key: 'u_lim', name: '제한교사', role: 'teacher', dept: '초등부', tid: 'te7', scope: 'all', perms: { elem: 'none', sunday: 'view', teacher: 'view', student: 'hide' }, uid: 'uidlim', createdAt: 5 }
        : { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'all', perms: { elem: 'edit', teacher: 'edit' } };
    try { localStorage.clear(); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    try { sessionStorage.setItem('church_hub_tab', 'portal'); sessionStorage.setItem('church_div', 'elem'); sessionStorage.removeItem('church_teacher_sub'); sessionStorage.removeItem('church_settings_sub'); localStorage.setItem('ch_push_intro_' + u.key, '1'); localStorage.setItem('ch_push_intro_v2_' + u.key, '1'); } catch (e) {}
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  async function openPage(w, h, who, tab) {
    const page = await browser.newPage();
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: w + 'x' + h, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(seed, who);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1000);
    if (tab) {
      await page.evaluate((t) => { sessionStorage.setItem('church_hub_tab', t); if (window.CH && window.CH.hubView) window.CH.hubView(); }, tab);
      await sleep(700);
    } else await sleep(600);
    await dismissNotify(page);
    return page;
  }
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); report.shots.push(p); return p; };
  /* 주일 담당자 알림 팝업(기존 기능)이 스크린샷을 가리지 않게 「나중에」로 닫는다 */
  const dismissNotify = async (page) => {
    await page.evaluate(() => { const ov = document.getElementById('chNotifyOverlay'); if (!ov) return; const b = Array.from(ov.querySelectorAll('button')).find((x) => /나중에/.test(x.textContent)); if (b) b.click(); });
    await sleep(300);
  };

  const barInfo = () => {
    const bar = document.getElementById('chBtmBar');
    if (!bar) return { exists: false };
    const r = bar.getBoundingClientRect();
    const items = Array.from(bar.querySelectorAll('.ch-btm-item'));
    const rs = items.map((b) => b.getBoundingClientRect());
    const cs = getComputedStyle(bar);
    const root = document.getElementById('deptLauncher');
    return {
      exists: true, pos: cs.position, bottom: Math.round(r.bottom), innerH: innerHeight, innerW: innerWidth,
      left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), height: Math.round(r.height),
      n: items.length, tabs: items.map((b) => b.getAttribute('data-tab')),
      labels: items.map((b) => { const l = b.querySelector('.ch-btm-lb'); return l ? l.textContent.trim() : b.textContent.trim(); }),
      active: items.filter((b) => b.className.indexOf('active') >= 0).map((b) => b.getAttribute('data-tab')),
      locked: items.filter((b) => b.className.indexOf('locked') >= 0).map((b) => b.getAttribute('data-tab')),
      locks: items.map((b) => { const l = b.querySelector('.ch-btm-lock'); return l ? l.textContent : ''; }),
      oneRow: rs.every((x) => Math.abs(x.top - rs[0].top) < 2 && Math.abs(x.height - rs[0].height) < 2),
      minItemW: Math.round(Math.min.apply(null, rs.map((x) => x.width))), maxItemW: Math.round(Math.max.apply(null, rs.map((x) => x.width))),
      over: document.documentElement.scrollWidth <= innerWidth + 1 && (!root || root.scrollWidth <= root.clientWidth + 1)
    };
  };
  const fabInfo = () => {
    const f = document.getElementById('chFabs');
    if (!f) return { exists: false };
    const cs = getComputedStyle(f);
    const r = f.getBoundingClientRect();
    const bar = document.getElementById('chBtmBar');
    const br = bar ? bar.getBoundingClientRect() : null;
    const home = f.querySelector('#fabHome');
    const t = f.querySelector('#fabTop'), b = f.querySelector('#fabBottom');
    const hr = home ? home.getBoundingClientRect() : null, tr = t ? t.getBoundingClientRect() : null, br2 = b ? b.getBoundingClientRect() : null;
    return {
      exists: true, cls: f.className, pos: cs.position, right: Math.round(innerWidth - r.right), bottomGap: br ? Math.round(br.top - r.bottom) : null,
      order: tr && br2 && hr ? (tr.top < br2.top && br2.top < hr.top) : false,
      homeDisplay: home ? getComputedStyle(home).display : '', topDisplay: t ? getComputedStyle(t).display : '', botDisplay: b ? getComputedStyle(b).display : '',
      overBar: br ? r.bottom <= br.top : null, over: document.documentElement.scrollWidth <= innerWidth + 1
    };
  };

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const page = await openPage(w, h, 'owner');
    const R = report.sizes[key] = {};

    /* 1) 요약 홈 대시보드 */
    R.dash = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      const cards = Array.from(document.querySelectorAll('.ch-dcard')).map((c) => c.getAttribute('data-card') + '|' + c.textContent.replace(/\s+/g, ' ').trim());
      const up = document.getElementById('chUpcomingEvents');
      const upR = up ? up.getBoundingClientRect() : null;
      const grid = document.querySelector('.ch-dash-grid');
      const gcs = grid ? getComputedStyle(grid) : null;
      const tabbar = document.getElementById('chBtmBar');
      const br = tabbar ? tabbar.getBoundingClientRect() : null;
      const wrap = document.querySelector('#deptLauncher .ch-wrap');
      return {
        cards, dash: !!document.querySelector('.ch-dash'), oldMenu: !!document.querySelector('.ch-menu'),
        upTitle: up ? (up.querySelector('.ch-up-title') || {}).textContent : '', upOpen: up ? up.getAttribute('data-open') : '', upHidden: up ? up.querySelector('#chUpBody').hidden : null,
        cols: gcs ? gcs.gridTemplateColumns.split(' ').length : 0,
        wrapPad: wrap ? getComputedStyle(wrap).paddingBottom : '', hasBar: !!(wrap && wrap.className.indexOf('has-btmbar') >= 0),
        topTitle: (document.querySelector('.ch-brand-name') || {}).textContent || '',
        topBtns: Array.from(document.querySelectorAll('.ch-top button')).map((b) => b.id || b.textContent.trim()).join(','),
        over: document.documentElement.scrollWidth <= innerWidth + 1 && root.scrollWidth <= root.clientWidth + 1
      };
    });
    R.dashBar = await page.evaluate(barInfo);
    R.dashFab = await page.evaluate(fabInfo);
    await shot(page, `1224_168_1_dashboard_${w}.png`);

    /* 일정 바 펼침 */
    await page.evaluate(() => { const b = document.getElementById('chUpSum'); if (b) b.click(); });
    await sleep(200);
    R.upOpen = await page.evaluate(() => {
      const up = document.getElementById('chUpcomingEvents');
      const rows = Array.from(up.querySelectorAll('.ch-up-row'));
      return { open: up.getAttribute('data-open'), rows: rows.length, texts: rows.map((r) => r.textContent.replace(/\s+/g, ' ').trim()), more: (document.getElementById('chUpMore') || {}).textContent || '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, `1224_168_2_dashboard_upcoming_${w}.png`);
    await page.evaluate(() => { const b = document.getElementById('chUpSum'); if (b) b.click(); });
    await sleep(150);

    /* 2) 교사 탭 → 서브탭 4개 (일정 | 교사모임 | 교사 교제록 | 임원 교제록) */
    await page.evaluate(() => { document.querySelector('#chBtmBar .ch-btm-item[data-tab="teacher"]').click(); });
    await sleep(900);
    R.teacherMeet = await page.evaluate(() => {
      const st = Array.from(document.querySelectorAll('.ch-subtab'));
      const rs = st.map((b) => b.getBoundingClientRect());
      const h2 = (document.querySelector('.ch-h2') || {}).textContent || '';
      const tt = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).map((b) => b.textContent.trim());
      return {
        tab: sessionStorage.getItem('church_hub_tab'), sub: sessionStorage.getItem('church_teacher_sub'),
        labels: st.map((b) => b.textContent.replace(/🔒/g, '').trim()),
        subs: st.map((b) => b.getAttribute('data-sub')),
        active: st.filter((b) => b.className.indexOf('active') >= 0).map((b) => b.getAttribute('data-sub')),
        oneRow: rs.every((x) => Math.abs(x.top - rs[0].top) < 2),
        minW: Math.round(Math.min.apply(null, rs.map((x) => x.width))),
        overflows: st.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()),
        h2, tchrTabs: tt, hasTchrTabs: document.querySelectorAll('.ch-tchr-tabs .ch-btn').length,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    R.teacherBar = await page.evaluate(barInfo);
    R.teacherFab = await page.evaluate(fabInfo);
    await shot(page, `1224_168_3_teacher_meet_${w}.png`);

    /* 일정 서브탭 */
    await page.evaluate(() => { document.querySelector('.ch-subtab[data-sub="sched"]').click(); });
    await sleep(900);
    R.teacherSched = await page.evaluate(() => ({
      sub: sessionStorage.getItem('church_teacher_sub'), h2: (document.querySelector('.ch-h2') || {}).textContent || '',
      hasAdd: !!document.getElementById('chEvAdd'), events: document.querySelectorAll('[id^="ev-card-"]').length,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, `1224_168_4_teacher_sched_${w}.png`);

    /* 교사 교제록 서브탭 */
    await page.evaluate(() => { document.querySelector('.ch-subtab[data-sub="fell"]').click(); });
    await sleep(800);
    R.teacherFell = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.ch-tf-card'));
      const root = document.getElementById('deptLauncher');
      root.scrollTop = root.scrollHeight;
      const bar = document.getElementById('chBtmBar');
      const br = bar ? bar.getBoundingClientRect() : null;
      const last = cards[cards.length - 1];
      const lr = last ? last.getBoundingClientRect() : null;
      return {
        sub: sessionStorage.getItem('church_teacher_sub'), h2: (document.querySelector('.ch-h2') || {}).textContent || '',
        cards: cards.length, titles: Array.from(document.querySelectorAll('.ch-tf-title')).map((e) => e.textContent.trim()),
        hasSearch: !!document.querySelector('.ch-tf-search'), hasNew: !!document.getElementById('chTfNew'),
        divBtns: Array.from(document.querySelectorAll('.ch-tf-div .ch-btn')).map((b) => b.textContent.trim()),
        lastClear: !!(lr && br && lr.bottom <= br.top + 1), over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await page.evaluate(() => { const r = document.getElementById('deptLauncher'); r.scrollTop = 0; });
    await sleep(150);
    await shot(page, `1224_168_5_teacher_fellowship_${w}.png`);

    /* 교사 교제록 새 기록 모달 + 뒤로가기 닫힘 */
    await page.evaluate(() => { document.getElementById('chTfNew').click(); });
    await sleep(300);
    R.fellModal = await page.evaluate(() => {
      const ov = document.querySelector('.ch-tf-ov');
      return { open: !!ov, mh: !!(window.MH && window.MH.count() === 1), hasType: !!document.querySelector('#chTfType'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, `1224_168_6_fellowship_modal_${w}.png`);

    /* 3) 임원 교제록 서브탭 (관리자) */
    await page.goBack().catch(() => {});
    await sleep(500);
    R.afterBack = await page.evaluate(() => ({
      modal: !!document.querySelector('.ch-tf-ov'), mh: window.MH ? window.MH.count() : -1,
      tab: sessionStorage.getItem('church_hub_tab'), sub: sessionStorage.getItem('church_teacher_sub'),
      h2: (document.querySelector('.ch-h2') || {}).textContent || '', over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await page.evaluate(() => { document.querySelector('.ch-subtab[data-sub="exec"]').click(); });
    await sleep(800);
    R.teacherExec = await page.evaluate(() => ({
      sub: sessionStorage.getItem('church_teacher_sub'), h2: (document.querySelector('.ch-h2') || {}).textContent || '',
      cards: document.querySelectorAll('.ch-ef-card').length, titles: Array.from(document.querySelectorAll('.ch-ef-title')).map((e) => e.textContent.trim()),
      hasNew: !!document.getElementById('chEfNew'), hasSearch: !!document.querySelector('.ch-ef-search'),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, `1224_168_7_teacher_exec_${w}.png`);

    /* 4) 뒤로가기: 탭(교사) → 메인 홈 대시보드 */
    await page.goBack().catch(() => {});
    await sleep(700);
    R.backToHome = await page.evaluate(() => ({
      tab: sessionStorage.getItem('church_hub_tab'), dash: !!document.querySelector('.ch-dash'),
      state: window.history.state, over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    /* 메인 홈에서 뒤로가기 1회 → 토스트 */
    await page.goBack().catch(() => {});
    await sleep(350);
    R.exitTip = await page.evaluate(() => {
      const t = document.getElementById('chExitTip');
      return { tip: t ? t.textContent.trim() : '', visible: !!t && t.getBoundingClientRect().width > 0, dash: !!document.querySelector('.ch-dash'), state: window.history.state, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, `1224_168_8_home_exit_tip_${w}.png`);
    await sleep(2200);
    R.exitTipGone = await page.evaluate(() => ({ tip: !!document.getElementById('chExitTip'), state: window.history.state }));

    /* 5) 설정 탭: 내 정보 → 매뉴얼 → 관리자 */
    await page.evaluate(() => { window.CH.hubView(); });
    await sleep(500);
    await page.evaluate(() => { document.querySelector('#chBtmBar .ch-btm-item[data-tab="settings"]').click(); });
    await sleep(800);
    R.setMe = await page.evaluate(() => {
      const st = Array.from(document.querySelectorAll('.ch-subtab'));
      return {
        tab: sessionStorage.getItem('church_hub_tab'), labels: st.map((b) => b.textContent.replace(/🔒/g, '').trim()),
        active: st.filter((b) => b.className.indexOf('active') >= 0).map((b) => b.getAttribute('data-sub')),
        prof: (document.querySelector('.ch-set-prof') || {}).textContent.replace(/\s+/g, ' ').trim(),
        acct: !!document.getElementById('chAcctBtn'), logout: !!document.getElementById('chLogoutBtn'),
        tools: Array.from(document.querySelectorAll('.ch-nav-tools button')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
        oneRow: st.every((b) => Math.abs(b.getBoundingClientRect().top - st[0].getBoundingClientRect().top) < 2),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1224_168_9_settings_me_${w}.png`);
    await page.evaluate(() => { document.querySelector('.ch-subtab[data-sub="manual"]').click(); });
    await sleep(800);
    R.setManual = await page.evaluate(() => ({ sub: sessionStorage.getItem('church_settings_sub'), manual: !!document.querySelector('.ch-manual'), search: !!document.querySelector('.ch-manual-search'), add: !!document.getElementById('chManualAdd'), over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    await shot(page, `1224_168_10_settings_manual_${w}.png`);
    await page.evaluate(() => { document.querySelector('.ch-subtab[data-sub="admin"]').click(); });
    await sleep(900);
    R.setAdmin = await page.evaluate(() => ({
      sub: sessionStorage.getItem('church_settings_sub'), admintabs: Array.from(document.querySelectorAll('.ch-admintabs .ch-btn')).map((b) => b.textContent.trim()),
      cards: document.querySelectorAll('.ch-mcard').length, adminBtn: !!document.getElementById('chAdminBtn'), over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, `1224_168_11_settings_admin_${w}.png`);

    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    const d = R.dash, b = R.dashBar;
    ck(d.dash && !d.oldMenu && d.cards.length === 4 && d.cards.map((c) => c.split('|')[0]).join(',') === 'sunday,student,teacher,acct', 'dash cards ' + JSON.stringify(d.cards));
    ck(d.upTitle === '📅 다가오는 일정 (2주) · 4건' && d.upOpen === '0' && d.upHidden === true, 'up bar ' + d.upTitle + '/' + d.upOpen);
    ck(d.cards[0].indexOf(dayTxt(SUNKEY)) >= 0 && d.cards[0].indexOf('51과 새 하늘과 새 땅') >= 0 && d.cards[0].indexOf('위하영·손탁안') >= 0 && d.cards[0].indexOf('성탄 이야기') >= 0 && d.cards[0].indexOf('김유치') >= 0, 'sunday card ' + dayTxt(SUNKEY) + ' / ' + d.cards[0]);
    ck(d.cards[1].indexOf('67%') >= 0 && d.cards[1].indexOf(dayTxt(LSKEY) + ' 1/2명') >= 0 && d.cards[1].indexOf(dayTxt(LSKEY) + ' 3/4명') >= 0, 'student card ' + d.cards[1]);
    ck(d.cards[2].indexOf(dayTxt(FELL1) + ' 수요 교사모임') >= 0 && d.cards[2].indexOf(dayTxt(TATT) + ' 3명 참석') >= 0, 'teacher card ' + d.cards[2]);
    ck(d.cards[3].indexOf('100,000원') >= 0 && d.cards[3].indexOf('25,000원') >= 0, 'acct card ' + d.cards[3]);
    ck(d.cols === 1 && b.exists && b.pos === 'fixed' && Math.abs(b.bottom - b.innerH) <= 1 && b.n === 5 && b.tabs.join(',') === 'sunday,student,teacher,acct,settings' && b.labels.join(',') === '주일,학생,교사,회계,설정' && b.active.length === 0 && b.locked.length === 0 && b.oneRow && b.over, 'dash bar ' + JSON.stringify(b));
    ck(d.hasBar && parseInt(d.wrapPad, 10) >= 80, 'dash pad ' + d.wrapPad);
    ck(R.dashFab.exists && R.dashFab.pos === 'fixed' && R.dashFab.right === 12 && R.dashFab.cls.indexOf('at-home') >= 0 && R.dashFab.homeDisplay === 'none' && R.dashFab.topDisplay !== 'none' && R.dashFab.botDisplay !== 'none' && R.dashFab.overBar && R.dashFab.over, 'dash fab ' + JSON.stringify(R.dashFab));
    ck(R.upOpen.open === '1' && R.upOpen.rows === 3 && R.upOpen.more === '+1건 더 보기 →' && R.upOpen.over, 'up open ' + JSON.stringify(R.upOpen));
    ck(R.teacherMeet.tab === 'teacher' && R.teacherMeet.sub === 'meet' && R.teacherMeet.labels.join(',') === '📅일정,👩‍🏫교사모임,📖교사 교제록,🗂임원 교제록' && R.teacherMeet.subs.join(',') === 'sched,meet,fell,exec' && R.teacherMeet.active.join(',') === 'meet' && R.teacherMeet.h2 === '교사모임' && R.teacherMeet.oneRow && R.teacherMeet.overflows.length === 0 && R.teacherMeet.over, 'teacher meet ' + JSON.stringify(R.teacherMeet));
    ck(R.teacherBar.active.join(',') === 'teacher' && R.teacherBar.locked.length === 0 && R.teacherBar.over, 'teacher bar ' + JSON.stringify(R.teacherBar));
    ck(R.teacherFab.exists && R.teacherFab.cls.indexOf('at-home') < 0 && R.teacherFab.homeDisplay !== 'none' && R.teacherFab.bottomGap !== null && R.teacherFab.bottomGap >= 0 && R.teacherFab.overBar, 'teacher fab ' + JSON.stringify(R.teacherFab));
    ck(R.teacherSched.sub === 'sched' && R.teacherSched.h2.indexOf('행사관리') >= 0 && R.teacherSched.hasAdd && R.teacherSched.events >= 4 && R.teacherSched.over, 'sched ' + JSON.stringify(R.teacherSched));
    ck(R.teacherFell.sub === 'fell' && R.teacherFell.h2 === '교사 교제록' && R.teacherFell.cards === 1 && R.teacherFell.titles.join(',') === '수요 교사모임' && R.teacherFell.hasSearch && R.teacherFell.hasNew && R.teacherFell.divBtns.length === 2 && R.teacherFell.lastClear && R.teacherFell.over, 'fell ' + JSON.stringify(R.teacherFell));
    ck(R.fellModal.open && R.fellModal.mh && R.fellModal.hasType && R.fellModal.over, 'fell modal ' + JSON.stringify(R.fellModal));
    ck(!R.afterBack.modal && R.afterBack.mh === 0 && R.afterBack.tab === 'teacher' && R.afterBack.sub === 'fell' && R.afterBack.h2 === '교사 교제록' && R.afterBack.over, 'afterBack ' + JSON.stringify(R.afterBack));
    ck(R.teacherExec.sub === 'exec' && R.teacherExec.h2 === '임원 교제록' && R.teacherExec.cards === 1 && R.teacherExec.titles.join(',') === '12월 임원 모임' && R.teacherExec.hasNew && R.teacherExec.hasSearch && R.teacherExec.over, 'exec ' + JSON.stringify(R.teacherExec));
    ck(R.backToHome.tab === 'portal' && R.backToHome.dash && R.backToHome.over, 'backToHome ' + JSON.stringify(R.backToHome));
    ck(R.exitTip.tip === '한 번 더 누르면 종료됩니다' && R.exitTip.visible && R.exitTip.dash && R.exitTip.over, 'exitTip ' + JSON.stringify(R.exitTip));
    ck(!R.exitTipGone.tip && R.exitTipGone.state && R.exitTipGone.state.ch === 1 && R.exitTipGone.state.tab === 'portal', 'exitTipGone ' + JSON.stringify(R.exitTipGone));
    ck(R.setMe.tab === 'settings' && R.setMe.labels.length === 3 && R.setMe.active.join(',') === 'me' && R.setMe.prof.indexOf('최성영') >= 0 && R.setMe.prof.indexOf('관리자') >= 0 && R.setMe.acct && R.setMe.logout && R.setMe.oneRow && R.setMe.over, 'setMe ' + JSON.stringify(R.setMe));
    ck(R.setMe.tools.some((x) => x.indexOf('전체공지') >= 0) && R.setMe.tools.some((x) => x.indexOf('개선 건의') >= 0), 'set tools ' + JSON.stringify(R.setMe.tools));
    ck(R.setManual.sub === 'manual' && R.setManual.manual && R.setManual.search && R.setManual.add && R.setManual.over, 'setManual ' + JSON.stringify(R.setManual));
    ck(R.setAdmin.sub === 'admin' && R.setAdmin.admintabs.length === 5 && R.setAdmin.admintabs.join(',').indexOf('백업') >= 0 && R.setAdmin.cards >= 1 && R.setAdmin.adminBtn && R.setAdmin.over, 'setAdmin ' + JSON.stringify(R.setAdmin));

    await page.close();
  }

  /* 6) 제한 권한 계정(390×844): 잠긴 탭·서브탭 🔒 + 토스트 */
  {
    const key = 'lim-390x844';
    const page = await openPage(390, 844, 'lim');
    const R = report.sizes[key] = {};
    R.bar = await page.evaluate(barInfo);
    R.dash = await page.evaluate(() => ({
      cards: Array.from(document.querySelectorAll('.ch-dcard')).map((c) => c.getAttribute('data-card') + ':' + (c.className.indexOf('locked') >= 0 ? 'lock' : 'open')),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, '1224_168_12_limited_dashboard_390.png');
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="student"]'); if (b) b.click(); });
    await sleep(250);
    R.lockedClick = await page.evaluate(() => { const t = document.getElementById('chBtmToast'); return { tab: sessionStorage.getItem('church_hub_tab'), toast: t ? t.textContent.trim() : '', hidden: !t || t.className.indexOf('hide') >= 0, over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    await shot(page, '1224_168_13_limited_toast_390.png');
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="teacher"]'); if (b) b.click(); });
    await sleep(800);
    await dismissNotify(page);
    R.teacher = await page.evaluate(() => ({
      tab: sessionStorage.getItem('church_hub_tab'), sub: sessionStorage.getItem('church_teacher_sub'),
      subs: Array.from(document.querySelectorAll('.ch-subtab')).map((b) => b.getAttribute('data-sub') + ':' + (b.className.indexOf('locked') >= 0 ? 'lock' : 'open') + ':' + b.textContent.replace(/🔒/g, '').trim()),
      h2: (document.querySelector('.ch-h2') || {}).textContent || '', over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, '1224_168_14_limited_teacher_390.png');
    await page.evaluate(() => { const b = document.querySelector('.ch-subtab[data-sub="exec"]'); if (b) b.click(); });
    await sleep(250);
    R.execLock = await page.evaluate(() => { const t = document.getElementById('chBtmToast'); return { toast: t ? t.textContent.trim() : '', sub: sessionStorage.getItem('church_teacher_sub'), exec: !!document.querySelector('.ch-ef-card'), over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    await shot(page, '1224_168_15_limited_exec_lock_390.png');
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="settings"]'); if (b) b.click(); });
    await sleep(700);
    await dismissNotify(page);
    R.settings = await page.evaluate(() => ({
      subs: Array.from(document.querySelectorAll('.ch-subtab')).map((b) => b.getAttribute('data-sub') + ':' + (b.className.indexOf('locked') >= 0 ? 'lock' : 'open')),
      adminBtn: !!document.getElementById('chAdminBtn'), notice: !!document.getElementById('chNoticeAdminBtn'), fb: !!document.getElementById('chFbBtn'),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await page.evaluate(() => { const b = document.querySelector('.ch-subtab[data-sub="admin"]'); if (b) b.click(); });
    await sleep(250);
    R.adminLock = await page.evaluate(() => { const t = document.getElementById('chBtmToast'); return { toast: t ? t.textContent.trim() : '', sub: sessionStorage.getItem('church_settings_sub'), over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    await shot(page, '1224_168_16_limited_settings_390.png');
    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    ck(R.bar.exists && R.bar.n === 5 && R.bar.locked.filter((x) => x === 'student' || x === 'acct').length === 2 && R.bar.locked.indexOf('sunday') < 0 && R.bar.locked.indexOf('teacher') < 0 && R.bar.locked.indexOf('settings') < 0 && R.bar.oneRow && R.bar.over, 'lim bar ' + JSON.stringify(R.bar));
    ck(R.dash.cards.indexOf('student:lock') >= 0 && R.dash.cards.indexOf('acct:lock') >= 0 && R.dash.cards.indexOf('sunday:open') >= 0 && R.dash.over, 'lim dash ' + JSON.stringify(R.dash.cards));
    ck(R.lockedClick.tab === 'portal' && R.lockedClick.toast === '접근 권한이 없습니다' && !R.lockedClick.hidden && R.lockedClick.over, 'lim click ' + JSON.stringify(R.lockedClick));
    ck(R.teacher.tab === 'teacher' && R.teacher.sub === 'meet' && R.teacher.h2 === '교사모임' && R.teacher.subs.indexOf('sched:lock:📅일정') >= 0 && R.teacher.subs.indexOf('exec:lock:🗂임원 교제록') >= 0 && R.teacher.subs.indexOf('meet:open:👩‍🏫교사모임') >= 0 && R.teacher.over, 'lim teacher ' + JSON.stringify(R.teacher));
    ck(R.execLock.toast === '관리자만 접근할 수 있습니다' && R.execLock.sub === 'meet' && !R.execLock.exec && R.execLock.over, 'lim exec ' + JSON.stringify(R.execLock));
    ck(R.settings.subs.indexOf('admin:lock') >= 0 && !R.settings.adminBtn && !R.settings.notice && R.settings.fb && R.settings.over, 'lim settings ' + JSON.stringify(R.settings));
    ck(R.adminLock.toast === '관리자만 접근할 수 있습니다' && R.adminLock.sub === 'me' && R.adminLock.over, 'lim admin ' + JSON.stringify(R.adminLock));
    await page.close();
  }

  /* 7) 회계 화면(390×844): 같은 하단 5탭 바(회계 활성) + 플로팅 스택 */
  {
    const key = 'acct-390x844';
    const page = await openPage(390, 844, 'owner');
    const R = report.sizes[key] = {};
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="acct"]'); if (b) b.click(); });
    await sleep(2000);
    R.acct = await page.evaluate(() => {
      const bar = document.getElementById('chBtmBar');
      const items = bar ? Array.from(bar.querySelectorAll('.ch-btm-item')) : [];
      const r = bar ? bar.getBoundingClientRect() : null;
      const f = document.getElementById('chFabs');
      const fr = f ? f.getBoundingClientRect() : null;
      return {
        dept: sessionStorage.getItem('church_program_dept'), htmlCls: document.documentElement.className,
        title: document.title,
        bar: bar ? { inBody: bar.parentNode === document.body, pos: getComputedStyle(bar).position, bottom: Math.round(r.bottom), innerH: innerHeight, n: items.length, tabs: items.map((b) => b.getAttribute('data-tab')), labels: items.map((b) => { const l = b.querySelector('.ch-btm-lb'); return l ? l.textContent.trim() : ''; }), active: items.filter((b) => b.className.indexOf('active') >= 0).map((b) => b.getAttribute('data-tab')), top: Math.round(r.top) } : null,
        fab: f ? { cls: f.className, pos: getComputedStyle(f).position, overBar: bar ? fr.bottom <= r.top : null, right: Math.round(innerWidth - fr.right), home: getComputedStyle(f.querySelector('#fabHome')).display } : null,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, '1224_168_17_acct_bar_390.png');
    /* 회계 화면에서 🏠 → 메인 홈 대시보드 */
    await page.evaluate(() => { document.getElementById('fabHome').click(); });
    await sleep(2000);
    R.homeFromAcct = await page.evaluate(() => ({
      dept: sessionStorage.getItem('church_program_dept'), tab: sessionStorage.getItem('church_hub_tab'),
      dash: !!document.querySelector('.ch-dash'), bar: (function () { const b = document.getElementById('chBtmBar'); return b ? { n: b.querySelectorAll('.ch-btm-item').length, active: Array.from(b.querySelectorAll('.ch-btm-item.active')).map((x) => x.getAttribute('data-tab')) } : null; })(),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, '1224_168_18_home_from_acct_390.png');
    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    ck(R.acct.dept === '유초등부' && R.acct.bar && R.acct.bar.inBody && R.acct.bar.pos === 'fixed' && Math.abs(R.acct.bar.bottom - R.acct.bar.innerH) <= 1 && R.acct.bar.n === 5 && R.acct.bar.tabs.join(',') === 'sunday,student,teacher,acct,settings' && R.acct.bar.labels.join(',') === '주일,학생,교사,회계,설정' && R.acct.bar.active.join(',') === 'acct' && R.acct.htmlCls.indexOf('ch-btm-acct') >= 0 && R.acct.over, 'acct bar ' + JSON.stringify(R.acct.bar));
    ck(R.acct.fab && R.acct.fab.pos === 'fixed' && R.acct.fab.overBar && R.acct.fab.right === 12 && R.acct.fab.home !== 'none' && R.acct.over, 'acct fab ' + JSON.stringify(R.acct.fab));
    ck(R.homeFromAcct.dept === null && R.homeFromAcct.tab === 'portal' && R.homeFromAcct.dash && R.homeFromAcct.bar && R.homeFromAcct.bar.n === 5 && R.homeFromAcct.bar.active.length === 0 && R.homeFromAcct.over, 'homeFromAcct ' + JSON.stringify(R.homeFromAcct));
    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots.map((p) => path.basename(p)) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1224_168.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close(); await browser.close();
  process.exit(out.ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
