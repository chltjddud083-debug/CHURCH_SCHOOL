// 1220-127 검증: 2026-12-27 주일 화면(초등부·유치부) 밴드 테스트 링크(504·505) 원복 확인
//  · 초등부 52과 학년을 마치며 → post/505 없음
//  · 유치부 52과 하나님 감사해요 → post/504 없음
// sizes: 390×844 · 360×640 — 화면·메뉴·문서 어디에도 504/505 링크 없음, 콘솔 에러 0, 가로 넘침 0
// usage: node test/browser_1220_127.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1220_127');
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

const DATA = {
  church_users: {
    u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 }
  },
  church_classes: {},
  church_teachers: { tmx1: { dept: 'elem', grade: '교무', name: '최성영' } },
  church_stu_elem: {}, church_stu_kinder: {},
  church_att_elem: {}, church_tal_elem: {}, church_tal_kinder: {}, church_att_kinder: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
  church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {},
  church_backup: {}, church_feedback: {}, church_pending: {}, church_masters: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {},
  church_off_elem: {}, church_off_kinder: {}, church_sharefmt: {}, church_manual_cats: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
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
    let body = null;
    if (m === 'GET') body = JSON.parse(JSON.stringify(getPath(p)));
    else if (m === 'PUT') { setPath(p, JSON.parse(opt.body)); body = JSON.parse(opt.body); }
    else if (m === 'PATCH') { setPath(p, JSON.parse(opt.body)); body = getPath(p); }
    else if (m === 'DELETE') { setPath(p, null); body = null; }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  };
  window.__db = db;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [[390, 844], [360, 640]];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, assets: [], shots: [], errors: [] };

  const SEED = (div) => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    report.sizes[key] = {};
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(SEED, 'elem');
    /* 실제 딥링크 주소로 2026-12-27 주일 화면을 연다 */
    await page.goto(base + '?tab=weekly&div=elem&date=2026-12-27', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1400);
    report.assets.push.apply(report.assets, await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\?v=/.test(n)).map((n) => n.split('/').pop())));
    const shot = async (name) => { const p = path.join(OUT, name + '_' + w + '.png'); await page.screenshot({ path: p }); report.shots.push(p); };

    const measure = async () => page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const grid = document.querySelector('.ch-wk-grid');
      const boxes = grid ? Array.from(grid.children) : [];
      const topicBox = boxes.find((b) => t(b).indexOf('공과 주제') >= 0);
      const bandBtn = topicBox ? topicBox.querySelector('.ch-band') : null;
      const allBand = Array.from(document.querySelectorAll('a[href*="band.us"]')).map((a) => a.getAttribute('href'));
      const badLinks = allBand.filter((h) => /\/post\/(504|505)(\D|$)/.test(h || ''));
      const html = document.documentElement.outerHTML;
      return {
        dept: sessionStorage.getItem('church_div'),
        date: t(document.querySelector('.ch-drow-lab') || document.querySelector('.ch-wknav')),
        topic: t(topicBox).slice(0, 80),
        hasBand: !!bandBtn,
        bandTip: bandBtn ? (bandBtn.getAttribute('aria-label') || bandBtn.title || '') : '',
        bandLinksOnPage: allBand,
        badBandLinks: badLinks,
        htmlHas504505: /post\/(504|505)(\D|$)/.test(html),
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth
      };
    });
    const openBand = async () => {
      const had = await page.evaluate(() => { const b = document.querySelector('.ch-wk-grid .ch-band'); if (b) { b.click(); return true; } return false; });
      if (!had) return { menu: false, had: false, items: [] };
      await sleep(350);
      return page.evaluate(() => {
        const m = document.querySelector('.ch-bandmenu');
        if (!m) return { menu: false, had: true, items: [] };
        const items = Array.from(m.querySelectorAll('.ch-bandmenu-i')).map((a) => ({ href: a.getAttribute('href'), text: a.textContent.replace(/\s+/g, ' ').trim() }));
        const h = m.querySelector('.ch-bandmenu-h');
        return { menu: true, had: true, head: h ? h.textContent.trim() : '', items };
      });
    };

    /* 초등부 (elem) */
    const eM = await measure();
    const eMenu = await openBand();
    await shot('1220_127_elem_2026-12-27');
    report.sizes[key].elem = Object.assign({}, eM, { bandMenu: eMenu });
    /* 메뉴 닫고 유치부로 전환 */
    await page.evaluate(() => { if (window.CH && window.CH.closeBandMenu) window.CH.closeBandMenu(); const b = document.querySelector('.db-kinder'); if (b) b.click(); });
    await sleep(200);
    await sleep(1200);
    const kM = await measure();
    const kMenu = await openBand();
    await shot('1220_127_kinder_2026-12-27');
    report.sizes[key].kinder = Object.assign({}, kM, { bandMenu: kMenu });
    await page.close();
  }

  const bad = [];
  const has504505 = (x) => /\/post\/(504|505)(\D|$)/.test(String(x || ''));
  Object.keys(report.sizes).forEach((k) => {
    const e = report.sizes[k].elem, kd = report.sizes[k].kinder;
    if (e.dept !== 'elem') bad.push(k + '/초등부 부서 아님: ' + e.dept);
    if (e.topic.indexOf('52과 학년을 마치며') < 0) bad.push(k + '/초등부 공과 제목: ' + e.topic);
    if (e.badBandLinks.length) bad.push(k + '/초등부 화면에 504·505 링크 남음: ' + JSON.stringify(e.badBandLinks));
    if (e.htmlHas504505) bad.push(k + '/초등부 문서 HTML에 post/504·505 문자열 남음');
    if (e.bandMenu.items.some((it) => has504505(it.href))) bad.push(k + '/초등부 밴드 메뉴에 504·505: ' + JSON.stringify(e.bandMenu.items));
    if (e.hasBand !== e.bandMenu.menu) bad.push(k + '/초등부 밴드 아이콘/메뉴 상태 불일치: hasBand=' + e.hasBand + ' menu=' + e.bandMenu.menu);
    if (!e.over) bad.push(k + '/초등부 가로 넘침 ' + e.scrollW + '>' + e.innerW);

    if (kd.dept !== 'kinder') bad.push(k + '/유치부 부서 아님: ' + kd.dept);
    if (kd.topic.indexOf('52과 하나님 감사해요') < 0) bad.push(k + '/유치부 공과 제목: ' + kd.topic);
    if (kd.badBandLinks.length) bad.push(k + '/유치부 화면에 504·505 링크 남음: ' + JSON.stringify(kd.badBandLinks));
    if (kd.htmlHas504505) bad.push(k + '/유치부 문서 HTML에 post/504·505 문자열 남음');
    if (kd.bandMenu.items.some((it) => has504505(it.href))) bad.push(k + '/유치부 밴드 메뉴에 504·505: ' + JSON.stringify(kd.bandMenu.items));
    if (kd.hasBand !== kd.bandMenu.menu) bad.push(k + '/유치부 밴드 아이콘/메뉴 상태 불일치: hasBand=' + kd.hasBand + ' menu=' + kd.bandMenu.menu);
    if (!kd.over) bad.push(k + '/유치부 가로 넘침 ' + kd.scrollW + '>' + kd.innerW);
  });
  const assetsOk = report.assets.some((a) => a === 'weekly.js?v=1220-127') && report.assets.some((a) => a === 'hub.css?v=1220-127') && report.assets.some((a) => a === 'app.css?v=1220-127');
  if (!assetsOk) bad.push('캐시 버전 에셋 요청 확인 실패: ' + JSON.stringify(report.assets.slice(0, 8)));
  if (report.assets.some((a) => /1220-126/.test(a))) bad.push('구버전 1220-126 에셋 요청 남음: ' + JSON.stringify(report.assets.filter((a) => /1220-126/.test(a))));
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, assets: Array.from(new Set(report.assets)) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1220_127.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close();
  process.exit(out.ok ? 0 : 1);
})();
