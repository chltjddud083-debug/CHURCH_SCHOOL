// Chrome 헤드리스 검증: 390×844 · 768×1024 · 1280×900 · 1920×1080
// - 관리자(권한·반 관리) · 학생관리(교사/관리자) · 주일(공과표·회의록) 가로 넘침 0, 버튼 줄바꿈/여백 실측
// - 주일 첫 화면 세로 스크롤 before(main) / after(작업본) 비교
// usage: node test/browser.js <rootDir> <outDir> <tag>
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots');
const TAG = process.argv[4] || 'cls';
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg' };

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
  te3: { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] },
  te2: { dept: 'elem', grade: '2학년', name: '선주향', cids: ['c2'] },
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' },
  tk1: { dept: 'kinder', grade: '5세반', name: '정행아', cids: ['c3'] },
  tk2: { dept: 'kinder', grade: '보조교사', name: '김로운' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 2학년', order: 2, teacherTids: ['te2'] },
  c3: { cid: 'c3', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk1'] }
};
const STU = {
  s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2016-03-02', mphone: '010-1111-2222' },
  s2: { name: '박유나', grade: '3학년', cid: 'c1', birth: '2016-07-21' },
  s3: { name: '김현율', grade: '2학년', cid: 'c2', birth: '2017-01-11', fphone: '010-3333-4444' },
  s4: { name: '김관유', grade: '2학년', cid: 'c2', birth: '2017-09-09' }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 },
  u_sub: { name: '김로운', role: 'subadmin', dept: '유치부', uid: 'uids', tid: 'tk2', scope: 'all', createdAt: 2 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'class', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 }
};
const DATA = {
  church_users: USERS,
  church_classes: CLASSES,
  church_teachers: TEACHERS,
  church_stu_elem: STU,
  church_stu_kinder: { k1: { name: '최그린', grade: '5세반', cid: 'c3' } },
  church_att_elem: {}, church_att_kinder: {},
  church_tal_elem: {}, church_tal_kinder: {},
  church_talset_elem: [{ k: 'att', n: '출석', v: 1 }, { k: 'etc', n: '기타', v: '' }],
  church_talset_kinder: null, church_talper_elem: null, church_absn_elem: {}, church_absn_kinder: {},
  church_off_elem: {}, church_off_kinder: {},
  church_week_elem: { '2026-12-14': { sunday: '2026-12-20', meetWed: '기도하고 나눔\n참석: 위하영, 선주향', meetWedBy: '위하영', updatedAt: 1 } },
  church_week_kinder: {},
  church_curriculum: { '2026-12-20': { elem: '새 하늘과 새 땅', no: '51' } },
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
  church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_backup: {}, church_ok: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__net = [];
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
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    const m = (opt && opt.method) || 'GET';
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    let body = null;
    if (m === 'GET') body = JSON.parse(JSON.stringify(getPath(p)));
    else if (m === 'PUT') { setPath(p, JSON.parse(opt.body)); body = JSON.parse(opt.body); }
    else if (m === 'PATCH') { setPath(p, JSON.parse(opt.body)); body = getPath(p); }
    else if (m === 'DELETE') { setPath(p, null); body = null; }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function blockExternal(page) {
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const u = req.url();
    if (/^http:\/\/127\.0\.0\.1/.test(u) || /^data:/.test(u)) return req.continue();
    return req.abort().catch(() => {});
  });
}
const SIZES = [[390, 844], [768, 1024], [1280, 900], [1920, 1080]];

const MEASURE = `(() => {
  const txt = (e) => (e ? e.textContent.replace(/\\s+/g, ' ').trim() : '');
  const rect = (e) => { const b = e.getBoundingClientRect(); return { w: +b.width.toFixed(1), h: +b.height.toFixed(1), top: Math.round(b.top) }; };
  /* 버튼 줄: 서로 다른 top 값이 곧 줄 수 */
  function rowsOf(sel) {
    const els = Array.from(document.querySelectorAll(sel));
    const tops = Array.from(new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))));
    return { count: els.length, rows: tops.length, labels: els.map(txt).slice(0, 12) };
  }
  const actions = Array.from(document.querySelectorAll('.ch-stu-acts .ch-btn, .ch-tchr-acts .ch-btn'));
  const actSizes = actions.map((b) => { const r = rect(b); return { t: txt(b), w: r.w, h: r.h }; });
  const nameInfo = document.querySelector('.ch-stu-nm');
  const acts = document.querySelector('.ch-stu-acts');
  const gap = (nameInfo && acts) ? +(acts.getBoundingClientRect().left - nameInfo.getBoundingClientRect().right).toFixed(1) : null;
  const wrap = document.querySelector('.ch-wrap');
  const root = document.querySelector('#deptLauncher') || document.body;
  return JSON.stringify({
    vw: innerWidth, vh: innerHeight,
    docSW: root.scrollWidth, bodySW: document.body.scrollWidth,
    overflowX: root.scrollWidth > root.clientWidth + 1,
    scrollH: root.scrollHeight, viewH: innerHeight,
    rootH: root.offsetHeight, rootW: root.clientWidth,
    clsCards: document.querySelectorAll('.ch-cls-card').length,
    meetCards: document.querySelectorAll('.ch-meet-hd').length,
    wrapW: wrap ? +wrap.getBoundingClientRect().width.toFixed(1) : null,
    wrapMax: wrap ? getComputedStyle(wrap).maxWidth : null,
    bodyFont: getComputedStyle(document.body).fontSize,
    stuActs: rowsOf('.ch-stu-acts'),
    stuActSizes: actSizes.slice(0, 4),
    nameToActsGap: gap,
    toolbar: rowsOf('.ch-toolbar .ch-btn'),
    wkbar: rowsOf('.ch-wkbar .ch-btn'),
    admintabs: rowsOf('.ch-admintabs .ch-btn'),
    curBtns: rowsOf('.ch-cur .ch-btn'),
    curTblW: (() => { const t = document.querySelector('.ch-curtbl'); return t ? { w: +t.getBoundingClientRect().width.toFixed(1), sw: t.scrollWidth, cw: t.clientWidth } : null; })(),
    cards: document.querySelectorAll('.ch-mcard').length,
    badges: Array.from(document.querySelectorAll('.ch-badge')).map(txt),
    hasHistory: document.body.innerText.indexOf('변경 이력') >= 0,
    hasLongDesc: /표를 옆으로 밀면|할 수 있습니다\\.|나눠 지정합니다/.test(document.body.innerText),
    savebar: (() => { const s = document.querySelector('.ch-savebar'); return s ? { cls: s.className, h: Math.round(s.getBoundingClientRect().height) } : null; })(),
    meetCollapsed: (() => { const b = document.querySelector('.ch-meet-body'); return b ? /display:\\s*none/.test(b.getAttribute('style') || '') : null; })(),
    textSample: txt(root).slice(0, 160)
  });
})()`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { root: ROOT, sizes: {}, shots: [] };

  async function open(w, h, seedFn, wait) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(seedFn);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(wait || 900);
    return page;
  }

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    report.sizes[key] = {};

    /* 1) 관리자 → 권한 */
    let page = await open(w, h, () => {
      sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
      sessionStorage.setItem('church_hub_tab', 'members');
      sessionStorage.setItem('church_admin_tab', 'perm');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    });
    report.sizes[key].admin = JSON.parse(await page.evaluate(MEASURE));
    if (w === 390) { await page.screenshot({ path: path.join(OUT, TAG + '_admin_390.png'), fullPage: false }); report.shots.push(path.join(OUT, TAG + '_admin_390.png')); }
    await page.close();

    /* 2) 관리자 → 반 관리 */
    page = await open(w, h, () => {
      sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
      sessionStorage.setItem('church_hub_tab', 'members');
      sessionStorage.setItem('church_admin_tab', 'cls');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    });
    report.sizes[key].classes = JSON.parse(await page.evaluate(MEASURE));
    if (w === 1280) { await page.screenshot({ path: path.join(OUT, TAG + '_classes_1280.png'), fullPage: false }); report.shots.push(path.join(OUT, TAG + '_classes_1280.png')); }
    await page.close();

    /* 3) 학생관리(교사: 자기 반) */
    page = await open(w, h, () => {
      sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'class', perms: { elem: 'edit', student: 'edit' } }));
      sessionStorage.setItem('church_hub_tab', 'student');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    });
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-stu-tabs .ch-btn')).find((x) => x.textContent.indexOf('학생 명단') >= 0); if (b) b.click(); });
    await sleep(600);
    report.sizes[key].studentsTeacher = JSON.parse(await page.evaluate(MEASURE));
    await page.close();

    /* 4) 학생관리(관리자: 명단 편집 버튼 크기) */
    page = await open(w, h, () => {
      sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', student: 'edit' } }));
      sessionStorage.setItem('church_hub_tab', 'student');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    });
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-stu-tabs .ch-btn')).find((x) => x.textContent.indexOf('학생 명단') >= 0); if (b) b.click(); });
    await sleep(600);
    report.sizes[key].studentsAdmin = JSON.parse(await page.evaluate(MEASURE));
    if (w === 390) { await page.screenshot({ path: path.join(OUT, TAG + '_students_390.png'), fullPage: false }); report.shots.push(path.join(OUT, TAG + '_students_390.png')); }
    await page.close();

    /* 5) 주일(공과표 읽기 + 회의록 접힘) */
    page = await open(w, h, () => {
      sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', sunday: 'edit' } }));
      sessionStorage.setItem('church_hub_tab', 'sunday');
      sessionStorage.setItem('church_div', 'elem');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    });
    report.sizes[key].weekly = JSON.parse(await page.evaluate(MEASURE));
    if (w === 390) { await page.screenshot({ path: path.join(OUT, TAG + '_weekly_390.png'), fullPage: false }); report.shots.push(path.join(OUT, TAG + '_weekly_390.png')); }
    await page.close();
  }

  /* 6) before(main) / after: 주일 첫 화면 세로 스크롤 */
  const baseDir = path.join(__dirname, 'base_main');
  if (fs.existsSync(baseDir)) {
    const b2 = await serve(baseDir);
    const p2 = await browser.newPage();
    await p2.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    await p2.evaluateOnNewDocument(stubPage, DATA);
    await p2.evaluateOnNewDocument(() => {
      sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '초등부', perms: { elem: 'edit', sunday: 'edit' } }));
      sessionStorage.setItem('church_hub_tab', 'sunday');
      sessionStorage.setItem('church_div', 'elem');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    });
    await p2.goto('http://127.0.0.1:' + b2.port + '/', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1000);
    report.beforeWeekly = JSON.parse(await p2.evaluate(MEASURE));
    await p2.screenshot({ path: path.join(OUT, TAG + '_weekly_before_390.png'), fullPage: false });
    report.shots.push(path.join(OUT, TAG + '_weekly_before_390.png'));
    await p2.close();
    b2.srv.close();
  }

  await browser.close();
  srv.close();
  fs.writeFileSync(path.join(OUT, TAG + '_report.json'), JSON.stringify(report, null, 2));
  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    Object.keys(report.sizes[k]).forEach((v) => {
      const m = report.sizes[k][v];
      if (m.overflowX) bad.push(k + '/' + v + ' 가로 넘침 ' + m.docSW);
    });
  });
  console.log(JSON.stringify({
    ok: bad.length === 0,
    overflow: bad,
    widths: Object.keys(report.sizes),
    before: report.beforeWeekly && { scrollH: report.beforeWeekly.scrollH },
    after: report.sizes['390x844'].weekly.scrollH,
    shots: report.shots
  }, null, 2));
  process.exit(0);
})();
