// 1218-85 검증: 기기 영구 캐시(localStorage) · 8초 타임아웃 · 「🔄 다시 시도」 · 로그아웃 캐시 정리 · 프리페치
//  - 로그인 뒤 메인 화면에서 주요 데이터를 미리 받아 기기 저장소(ch_cache_<회원key>_<경로>)에 채운다
//  - 새로고침(F5) 뒤 서버가 응답하지 않아도 캐시로 0.1초 안에 먼저 그린다
//  - 응답이 없으면 타임아웃 뒤 「🔄 다시 시도」 버튼이 뜨고, 누르면 다시 받아 그린다
//  - 로그아웃하면 기기 캐시를 비운다
// sizes: 390×844 · 1280×900 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 스크린샷
// usage: node test/browser_1218_85.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_85');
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

const Y = new Date().getFullYear();
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 }
};
const DATA = {
  church_users: USERS,
  church_classes: { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: [] } },
  church_teachers: { tmx1: { dept: 'elem', grade: '교무', name: '최성영' } },
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2016-03-02' } },
  church_att_elem: {}, church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
  church_week_elem: {
    [Y + '-12-14']: {
      sunday: Y + '-12-20', topic: '51과 새 하늘과 새 땅', verse: '요한계시록 21:1',
      verseText: '또 내가 새 하늘과 새 땅을 보니 첫 하늘과 첫 땅이 없어졌고', monthVerse: '시편 1:1 복 있는 사람은',
      meetWed: '기도하고 나눔', meetWedBy: '위하영', meetSun: '주일 나눔', meetSunBy: '손탁안', updatedAt: 1
    }
  },
  church_curriculum: { [Y + '-12-20']: { elem: '새 하늘과 새 땅', no: '51' } },
  church_events: { e1: { title: '겨울 수련회', start: Y + '-12-19', end: Y + '-12-20', place: '광양수련원', divs: { elem: 1 } } },
  church_stu_kinder: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_week_kinder: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {}, church_backup: {},
  church_feedback: {}, church_ok: {}, church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}
};

/* Firebase 요청을 가로채는 스텁. localStorage.__test_hang === '1' 이면 GET 요청이 응답하지 않는다 */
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
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    const m = (opt && opt.method) || 'GET';
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    if (m === 'GET') {
      if (localStorage.getItem('__test_hang') === '1') return new Promise(function () {});   /* 응답 없음 */
      const body = JSON.parse(JSON.stringify(getPath(p)));
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
    }
    const body = getPath(p);
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [[390, 844], [1280, 900], [360, 640]];
const LS_PREFIX = 'ch_cache_u_owner_';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, shots: [], errors: [] };

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(400);
    /* 로그인 상태로 새로고침 (같은 탭이라 sessionStorage 유지) */
    await page.evaluate(() => {
      try { localStorage.clear(); } catch (e) {}
      sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
      sessionStorage.setItem('church_hub_tab', 'portal');
      sessionStorage.setItem('church_div', 'elem');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    });
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1800);   /* 프리페치(350ms 뒤 시작, 4개씩 150ms 간격)가 끝날 때까지 */

    const prefetch = await page.evaluate(() => {
      const ls = Object.keys(localStorage).filter((k) => k.indexOf('ch_cache_u_owner_') === 0);
      const net = window.__net.filter((x) => x.m === 'GET').map((x) => x.p);
      const root = document.getElementById('deptLauncher');
      return {
        lsCount: ls.length, lsHasElem: ls.indexOf('ch_cache_u_owner_church_stu_elem') >= 0, lsHasKinder: ls.indexOf('ch_cache_u_owner_church_stu_kinder') >= 0,
        lsHasUsers: ls.some((k) => k.indexOf('church_users') >= 0),
        netTeachers: net.indexOf('church_teachers') >= 0, netWeek: net.indexOf('church_week_elem') >= 0, netEvents: net.indexOf('church_events') >= 0,
        portal: !!root.querySelector('.ch-menu-item.sunday'), txt: root.textContent.replace(/\s+/g, ' ').trim().slice(0, 60),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const p1 = path.join(OUT, '1218_85_portal_' + w + '.png');
    await page.screenshot({ path: p1 }); report.shots.push(p1);

    /* 주일 교회학교 탭: 캐시로 바로 뜨고 실제 내용이 보인다 */
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'sunday'); window.CH.hubView(); });
    await sleep(600);
    const weekly = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      const t = root.textContent.replace(/\s+/g, ' ');
      return { hasTopic: t.indexOf('51과 새 하늘과 새 땅') >= 0, noLoading: t.indexOf('불러오는 중') < 0, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const p2 = path.join(OUT, '1218_85_weekly_' + w + '.png');
    await page.screenshot({ path: p2 }); report.shots.push(p2);

    /* 새로고침 + 서버 무응답: 기기 캐시로 0.1초 안에 먼저 그린다 */
    await page.evaluate(() => { localStorage.setItem('__test_hang', '1'); sessionStorage.setItem('church_hub_tab', 'portal'); sessionStorage.setItem('church_div', 'elem'); });
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(120);
    const instant = await page.evaluate(() => {
      const t0 = performance.now();
      sessionStorage.setItem('church_hub_tab', 'student');
      sessionStorage.setItem('church_div', 'elem');
      window.CH.hubView();
      const dt = performance.now() - t0;
      const root = document.getElementById('deptLauncher');
      const t = root.textContent.replace(/\s+/g, ' ').trim();
      return {
        dt: Math.round(dt * 10) / 10, hasStudent: t.indexOf('이예승') >= 0, noLoading: t.indexOf('불러오는 중') < 0,
        retry: !!root.querySelector('.ch-retry-btn'),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await sleep(80);   /* 캐시로 그린 뒤 뒤에서 진행되는 서버 확인 요청 */
    instant.netStudent = await page.evaluate(() => window.__net.filter((x) => x.p === 'church_stu_elem').length);
    const p3 = path.join(OUT, '1218_85_instant_' + w + '.png');
    await page.screenshot({ path: p3 }); report.shots.push(p3);

    /* 타임아웃(기본 8초 → 검증에서는 450ms) + 「다시 시도」 → 누르면 다시 받아 그린다 */
    await page.evaluate(() => {
      window.CH.cacheClear();
      try { Object.keys(localStorage).filter((k) => k.indexOf('ch_cache_') === 0).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
      window.__defTimeout = window.CH.TIMEOUT_MS;
      window.__defFbaTimeout = window.FBA ? window.FBA.TIMEOUT_MS : null;
      window.CH.TIMEOUT_MS = 450;
      sessionStorage.setItem('church_hub_tab', 'student');
      sessionStorage.setItem('church_div', 'elem');
      window.CH.hubView();
    });
    await sleep(150);
    const mid = await page.evaluate(() => {
      const r = document.getElementById('deptLauncher');
      return { loading: r.textContent.indexOf('불러오는 중') >= 0, retry: !!r.querySelector('.ch-retry-btn') };
    });
    await sleep(650);
    const timed = await page.evaluate(() => {
      const r = document.getElementById('deptLauncher');
      const t = r.textContent.replace(/\s+/g, ' ').trim();
      const rb = r.querySelector('.ch-retry-btn');
      return { retry: !!rb, retryTxt: rb ? rb.textContent.trim() : '', errText: t.indexOf('불러오기 실패') >= 0, over: document.documentElement.scrollWidth <= innerWidth + 1, defTimeout: window.__defTimeout, defFba: window.__defFbaTimeout };
    });
    const p4 = path.join(OUT, '1218_85_retry_' + w + '.png');
    await page.screenshot({ path: p4 }); report.shots.push(p4);

    await page.evaluate(() => { localStorage.removeItem('__test_hang'); const rb = document.querySelector('.ch-retry-btn'); if (rb) rb.click(); });
    await sleep(700);
    const restored = await page.evaluate(() => {
      const r = document.getElementById('deptLauncher');
      const t = r.textContent.replace(/\s+/g, ' ').trim();
      return { hasStudent: t.indexOf('이예승') >= 0, retry: !!r.querySelector('.ch-retry-btn'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const p5 = path.join(OUT, '1218_85_restored_' + w + '.png');
    await page.screenshot({ path: p5 }); report.shots.push(p5);

    /* 로그아웃: 기기 캐시를 비운다 (그 회원 네임스페이스의 캐시가 사라져야 한다. 로그아웃 뒤 비로그인 화면이 다시 받는 공개 데이터는 guest 네임스페이스로만 남는다) */
    const beforeLogout = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('ch_cache_u_owner_') === 0).length);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 12000 }).catch(() => null),
      page.evaluate(() => window.logoutUser())
    ]);
    await sleep(500);
    const loggedOut = await page.evaluate(() => ({
      ownerCache: Object.keys(localStorage).filter((k) => k.indexOf('ch_cache_u_owner_') === 0).length,
      otherCache: Object.keys(localStorage).filter((k) => k.indexOf('ch_cache_') === 0 && k.indexOf('ch_cache_u_owner_') !== 0).length,
      user: sessionStorage.getItem('church_user'), fb: sessionStorage.getItem('church_fb'),
      loginShown: document.getElementById('authGate').style.display === 'block' || document.body.textContent.indexOf('로그인') >= 0
    }));

    report.sizes[key] = { prefetch, weekly, instant, timeout: { mid, timed }, restored, logout: { beforeLogout, loggedOut } };
    await page.close();
  }

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    if (!s.prefetch.lsHasElem || !s.prefetch.lsHasKinder) bad.push(k + '/프리페치 localStorage: ' + JSON.stringify(s.prefetch));
    if (s.prefetch.lsHasUsers) bad.push(k + '/프리페치가 church_users 까지 받음');
    if (!s.prefetch.netTeachers || !s.prefetch.netWeek || !s.prefetch.netEvents) bad.push(k + '/프리페치 요청 누락: ' + JSON.stringify(s.prefetch));
    if (!s.prefetch.portal) bad.push(k + '/메인(메뉴) 화면 표시 안 됨');
    if (!s.prefetch.over) bad.push(k + '/메인 가로 넘침');
    if (!s.weekly.hasTopic || !s.weekly.noLoading) bad.push(k + '/주일 탭: ' + JSON.stringify(s.weekly));
    if (!s.weekly.over) bad.push(k + '/주일 가로 넘침');
    if (!s.instant.hasStudent || !s.instant.noLoading || s.instant.retry || s.instant.dt >= 100 || s.instant.netStudent < 1) bad.push(k + '/새로고침 직후 캐시 선표시: ' + JSON.stringify(s.instant));
    if (s.instant.dt >= 100) bad.push(k + '/캐시 선표시 시간 0.1초 초과: ' + s.instant.dt + 'ms');
    if (!s.instant.over) bad.push(k + '/학생(캐시) 가로 넘침');
    if (s.timeout.timed.defTimeout !== 8000 || s.timeout.timed.defFba !== 8000) bad.push(k + '/기본 타임아웃 8초 아님: ' + JSON.stringify({ ch: s.timeout.timed.defTimeout, fba: s.timeout.timed.defFba }));
    if (!s.timeout.mid.loading || s.timeout.mid.retry) bad.push(k + '/타임아웃 전 상태: ' + JSON.stringify(s.timeout.mid));
    if (!s.timeout.timed.retry || s.timeout.timed.retryTxt.indexOf('다시 시도') < 0 || !s.timeout.timed.errText) bad.push(k + '/타임아웃 뒤 다시 시도 버튼: ' + JSON.stringify(s.timeout.timed));
    if (!s.timeout.timed.over) bad.push(k + '/다시 시도 화면 가로 넘침');
    if (!s.restored.hasStudent || s.restored.retry) bad.push(k + '/다시 시도 뒤 복구: ' + JSON.stringify(s.restored));
    if (!s.restored.over) bad.push(k + '/복구 화면 가로 넘침');
    if (!(s.logout.beforeLogout > 0) || s.logout.loggedOut.ownerCache !== 0 || s.logout.loggedOut.user || s.logout.loggedOut.fb) bad.push(k + '/로그아웃 캐시 정리: ' + JSON.stringify(s.logout));
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_85.json') };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_85.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close();
  process.exit(out.ok ? 0 : 1);
})();
