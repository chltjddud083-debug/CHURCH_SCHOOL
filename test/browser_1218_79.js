// 1218-79 검증: 교사 매뉴얼 탭(메뉴 위치·검색·아코디언·관리자 편집) + 주일 수정 자동완성/링크 자동 연동
// sizes: 390×844 · 1280×900 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 스크린샷
// usage: node test/browser_1218_79.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_79');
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

const TEACHERS = { _init: 1, te3: { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] }, tmx1: { dept: 'elem', grade: '교무', name: '최성영' } };
const CLASSES = { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] } };
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', talentGrades: ['*'], perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'class', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2016-03-02' } },
  church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_teacher_att: {}, church_teacher_absn: {},
  church_teacher_off: {}, church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {}, church_backup: {},
  church_ok: {}, church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}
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
    else if (m === 'PATCH') {
      const patch = JSON.parse(opt.body);
      if (patch && typeof patch === 'object' && Object.keys(patch).some((k) => k.indexOf('/') >= 0)) {
        Object.keys(patch).forEach((k) => setPath(p + '/' + k, patch[k]));
      } else setPath(p, patch);
      body = getPath(p);
    } else if (m === 'DELETE') { setPath(p, null); body = null; }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  };
  window.__db = db;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [[390, 844], [1280, 900], [360, 640]];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, shots: [], errors: [] };

  const ADMIN = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };
  const OVER = `(() => { const root = document.querySelector('#deptLauncher') || document.body; return JSON.stringify({ vw: innerWidth, overX: document.documentElement.scrollWidth > innerWidth + 1 || root.scrollWidth > root.clientWidth + 1, rootSW: root.scrollWidth, rootCW: root.clientWidth }); })()`;

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    report.sizes[key] = {};
    async function open(seed, wait) {
      const page = await browser.newPage();
      page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
      page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String(e && e.message || e).slice(0, 300) }));
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await page.evaluateOnNewDocument(stubPage, DATA);
      await page.evaluateOnNewDocument(seed);
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await sleep(wait || 900);
      return page;
    }

    /* 1) 유초등부 메뉴: 교사 매뉴얼이 교사 출석체크 바로 아래 */
    let page = await open(ADMIN, 900);
    report.sizes[key].portal = JSON.parse(await page.evaluate(`(() => {
      const names = Array.from(document.querySelectorAll('.ch-menu-item .nm')).map((e) => e.textContent.replace(/^🔒\\s*/, '').trim());
      return JSON.stringify({ names, manualClass: !!document.querySelector('.ch-menu-item.manual'), over: JSON.parse(${OVER}) });
    })()`));
    if (w === 390) { const p = path.join(OUT, '1218_79_portal_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    await page.close();

    /* 2) 교사 매뉴얼 탭: 기본 예시 → 기본 예시 채우기 → 검색/초성/카테고리/아코디언/수정 폼 */
    page = await open(ADMIN, 900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('교사 매뉴얼') >= 0); if (b) b.click(); });
    await sleep(700);
    report.sizes[key].manual = JSON.parse(await page.evaluate(`(() => {
      const t = (document.body.innerText || '');
      return JSON.stringify({ over: JSON.parse(${OVER}), samples: document.querySelectorAll('.ch-mitem').length, hasAdd: !!document.querySelector('#chManualAdd'), hasSeed: !!document.querySelector('#chManualSeed'), hasSearch: !!document.querySelector('.ch-manual-search'), textSample: t.slice(0, 120) });
    })()`));
    if (w === 390) { const p = path.join(OUT, '1218_79_manual_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    if (w === 1280) { const p = path.join(OUT, '1218_79_manual_1280.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    await page.evaluate(() => { const b = document.querySelector('#chManualSeed'); if (b) b.click(); });
    await sleep(700);
    report.sizes[key].seeded = JSON.parse(await page.evaluate(`(() => JSON.stringify({ cards: document.querySelectorAll('.ch-mitem').length, edits: document.querySelectorAll('.ch-mitem-edit').length, dels: document.querySelectorAll('.ch-mitem-del').length, seedGone: !document.querySelector('#chManualSeed'), over: JSON.parse(${OVER}) }))()`));
    await page.evaluate(() => { const s = document.querySelector('.ch-manual-search'); s.value = 'ㅎㄱㅇㅅㅈ'; s.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(200);
    report.sizes[key].search = JSON.parse(await page.evaluate(`(() => JSON.stringify({ cards: document.querySelectorAll('.ch-mitem').length, titles: Array.from(document.querySelectorAll('.ch-mitem-t')).map((e) => e.textContent) }))()`));
    await page.evaluate(() => { const s = document.querySelector('.ch-manual-search'); s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); const c = Array.from(document.querySelectorAll('.ch-manual-cat')).find((b) => b.textContent.trim() === '달란트'); if (c) c.click(); });
    await sleep(200);
    report.sizes[key].cat = JSON.parse(await page.evaluate(`(() => JSON.stringify({ cards: document.querySelectorAll('.ch-mitem').length, titles: Array.from(document.querySelectorAll('.ch-mitem-t')).map((e) => e.textContent) }))()`));
    await page.evaluate(() => { const c = Array.from(document.querySelectorAll('.ch-manual-cat')).find((b) => b.textContent.trim() === '전체'); if (c) c.click(); });
    await sleep(150);
    await page.evaluate(() => { const h = document.querySelector('.ch-mitem-hd'); if (h) h.click(); });
    await sleep(200);
    report.sizes[key].accordion = JSON.parse(await page.evaluate(`(() => JSON.stringify({ open: document.querySelectorAll('.ch-mitem.open').length, text: (document.querySelector('.ch-mitem.open .ch-mitem-text') || {}).textContent ? true : false, over: JSON.parse(${OVER}) }))()`));
    if (w === 390) { const p = path.join(OUT, '1218_79_manual_open_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    await page.evaluate(() => { const e = document.querySelector('.ch-mitem-edit'); if (e) e.click(); });
    await sleep(250);
    report.sizes[key].editForm = JSON.parse(await page.evaluate(`(() => JSON.stringify({ form: !!document.querySelector('.ch-manual-form'), titleInput: !!document.querySelector('.ch-manual-title'), over: JSON.parse(${OVER}) }))()`));
    if (w === 360) { const p = path.join(OUT, '1218_79_manual_edit_360.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    await page.close();

    /* 3) 주일 수정: 자동완성 + 링크 즉시 갱신 + 공과표 URL 열 제거 */
    page = await open(ADMIN, 1000);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('주일 교회학교') >= 0); if (b) b.click(); });
    await sleep(900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent.indexOf('수정하기') >= 0); if (b) b.click(); });
    await sleep(350);
    await page.evaluate(() => { const i = document.querySelector('input[placeholder*="공과 제목"]'); i.value = '9과'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(250);
    report.sizes[key].acOpen = JSON.parse(await page.evaluate(`(() => JSON.stringify({ list: !!document.querySelector('.ch-ac-list'), items: Array.from(document.querySelectorAll('.ch-ac-item')).slice(0, 5).map((b) => b.textContent.replace(/\\s+/g, ' ').trim()), over: JSON.parse(${OVER}) }))()`));
    if (w === 390) { const p = path.join(OUT, '1218_79_autocomplete_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    if (w === 360) { const p = path.join(OUT, '1218_79_autocomplete_360.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-ac-item')).find((x) => x.textContent.indexOf('9과 무지개와 하나님의 약속') >= 0); if (b) b.click(); });
    await sleep(200);
    await page.evaluate(() => { const i = document.querySelector('input[placeholder*="찬율 번호"]'); i.value = 'ㅇㄹㄷㅇㅅㄹ'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(200);
    const acHymn = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-ac-item')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-ac-item')).find((x) => x.textContent.indexOf('130장 아름다운 사랑을 나눠요') >= 0); if (b) b.click(); });
    await sleep(200);
    await page.evaluate(() => { const i = document.querySelector('input[placeholder*="성경노래"]'); i.value = '2-11'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(200);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-ac-item')).find((x) => x.textContent.indexOf('2-11 내가 증거하노니') >= 0); if (b) b.click(); });
    await sleep(250);
    report.sizes[key].weeklyEdit = JSON.parse(await page.evaluate(`(() => {
      const boxes = Array.from(document.querySelectorAll('.ch-wk'));
      const find = (re) => boxes.find((b) => re.test((b.querySelector('.ch-wk-t') || {}).textContent || ''));
      const yt = (b) => { const a = b && b.querySelector('.ch-wk-h .ch-yt'); return a ? a.getAttribute('href') : ''; };
      const b1 = find(/공과 주제/), b2 = find(/찬율/), b3 = find(/노래로 외우는/);
      const heads = Array.from(document.querySelectorAll('.ch-curform thead th')).map((x) => x.textContent.trim());
      return JSON.stringify({
        acHymn: ${JSON.stringify(acHymn)},
        topic: (document.querySelector('input[placeholder*="공과 제목"]') || {}).value,
        hymn: (document.querySelector('input[placeholder*="찬율 번호"]') || {}).value,
        song: (document.querySelector('input[placeholder*="성경노래"]') || {}).value,
        teachHref: yt(b1), bandIcon: !!(b1 && b1.querySelector('.ch-wk-h .ch-band')),
        hymnHref: yt(b2), scoreIcon: !!(b2 && b2.querySelector('.ch-wk-h .ch-score')),
        songHref: yt(b3),
        heads, hasLinkCols: heads.some((x) => /찬율 링크|노래로 외우는 성경 링크|교사공과 링크|분반계획안/.test(x)),
        directLinks: document.querySelectorAll('details.ch-directlinks input').length,
        verse: (() => { const b = boxes.find((x) => /^이번 주/.test(((x.querySelector('.ch-wk-t') || {}).textContent || '').trim())); const t = b && b.querySelector('textarea'); return t ? t.value.slice(0, 40) : ''; })(),
        over: JSON.parse(${OVER})
      });
    })()`));
    if (w === 1280) { const p = path.join(OUT, '1218_79_weekly_edit_1280.png'); await page.screenshot({ path: p, fullPage: false }); report.shots.push(p); }
    await page.close();
  }

  await browser.close();
  srv.close();

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    const checkOver = (label, m) => { if (m && m.over && m.over.overX) bad.push(k + '/' + label + ' 가로 넘침 ' + m.over.rootSW + '>' + m.over.rootCW); };
    checkOver('portal', s.portal); checkOver('manual', s.manual); checkOver('seeded', s.seeded); checkOver('accordion', s.accordion); checkOver('editForm', s.editForm); checkOver('acOpen', s.acOpen); checkOver('weeklyEdit', s.weeklyEdit);
    if (!s.portal || s.portal.names.indexOf('교사 매뉴얼') < 0 || s.portal.names.indexOf('교사 매뉴얼') !== s.portal.names.indexOf('교사 출석체크') + 1) bad.push(k + '/매뉴얼 메뉴 위치: ' + JSON.stringify(s.portal && s.portal.names));
    if (!s.portal || !s.portal.manualClass) bad.push(k + '/manual 메뉴 class 없음');
    if (!s.manual || s.manual.samples !== 6 || !s.manual.hasAdd || !s.manual.hasSeed || !s.manual.hasSearch) bad.push(k + '/매뉴얼 첫 화면 이상: ' + JSON.stringify(s.manual));
    if (!s.seeded || s.seeded.cards !== 6 || s.seeded.edits !== 6 || s.seeded.dels !== 6 || !s.seeded.seedGone) bad.push(k + '/기본 예시 채우기 뒤 이상: ' + JSON.stringify(s.seeded));
    if (!s.search || s.search.cards !== 1 || (s.search.titles[0] || '').indexOf('회계') < 0) bad.push(k + '/매뉴얼 초성 검색 이상: ' + JSON.stringify(s.search));
    if (!s.cat || s.cat.cards !== 1 || (s.cat.titles[0] || '').indexOf('달란트') < 0) bad.push(k + '/매뉴얼 카테고리 필터 이상: ' + JSON.stringify(s.cat));
    if (!s.accordion || s.accordion.open !== 1 || !s.accordion.text) bad.push(k + '/매뉴얼 아코디언 이상: ' + JSON.stringify(s.accordion));
    if (!s.editForm || !s.editForm.form || !s.editForm.titleInput) bad.push(k + '/매뉴얼 수정 폼 이상: ' + JSON.stringify(s.editForm));
    if (!s.acOpen || !s.acOpen.list || !s.acOpen.items.some((x) => x.indexOf('9과 무지개와 하나님의 약속') >= 0)) bad.push(k + '/자동완성 목록 이상: ' + JSON.stringify(s.acOpen));
    const we = s.weeklyEdit || {};
    if (we.topic !== '9과 무지개와 하나님의 약속') bad.push(k + '/공과 선택 값: ' + we.topic);
    if (we.teachHref !== 'https://www.youtube.com/watch?v=f8863Hws_3U') bad.push(k + '/교사공과 유튜브: ' + we.teachHref);
    if (!we.bandIcon) bad.push(k + '/밴드 아이콘 없음');
    if (we.hymn !== '130장 아름다운 사랑을 나눠요' || we.hymnHref !== 'https://youtu.be/zd7vNcDksl0' || !we.scoreIcon) bad.push(k + '/찬율 자동완성·링크: ' + we.hymn + ' / ' + we.hymnHref + ' / ' + we.scoreIcon);
    if (we.song !== '2-11 내가 증거하노니' || we.songHref !== 'https://youtu.be/XBL15m0JiQ4') bad.push(k + '/성경노래 자동완성·링크: ' + we.song + ' / ' + we.songHref);
    if (we.hasLinkCols) bad.push(k + '/공과표 URL 열 남음: ' + JSON.stringify(we.heads));
    if (!we.heads || we.heads.indexOf('찬율') < 0 || we.heads.indexOf('노래로 외우는 성경 제목') < 0 || we.heads.indexOf('암송 말씀') < 0) bad.push(k + '/공과표 열 누락: ' + JSON.stringify(we.heads));
    if (we.heads && we.heads.indexOf('월암송') >= 0) bad.push(k + '/공과표에 월암송 열이 남아 있음: ' + JSON.stringify(we.heads));
    if (we.directLinks !== 4) bad.push(k + '/직접 링크 4칸 아님: ' + we.directLinks);
    if (!we.verse || we.verse.indexOf('나의 인자는') < 0) bad.push(k + '/공과 선택 시 주암송 자동 연동 이상: ' + we.verse);
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  console.log(JSON.stringify({ ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_79.json') }, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_79.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  process.exit(bad.length === 0 && realErrors.length === 0 ? 0 : 1);
})();
