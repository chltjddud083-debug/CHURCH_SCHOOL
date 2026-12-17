// 1218-80 검증: 유치부 52과 주암송 · 관리자 기본 목록 관리 · 주일 수정 되돌리기 아이콘 · 매뉴얼 탭 권한/분류 관리 · 담당자 이름 초성 자동완성(부서별)
// sizes: 390×844 · 1280×900 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 스크린샷
// usage: node test/browser_1218_80.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_80');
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
  te7: { dept: 'elem', grade: '5,6학년(남)', name: '손탁안' },
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' },
  tk1: { dept: 'kinder', grade: '5세반', name: '정행아' },
  tk2: { dept: 'kinder', grade: '5세반 보조', name: '김로운' },
  tk3: { dept: 'kinder', grade: '6세반', name: '한우리' }
};
const CLASSES = { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] } };
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', talentGrades: ['*'], perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'class', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 },
  u_t4: { name: '박교사', role: 'teacher', dept: '초등부', uid: 'uid4', scope: 'class', perms: { elem: 'view', sunday: 'view', manual: 'hide' }, createdAt: 4 }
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
      } else if (patch && typeof patch === 'object' && p.indexOf('/') >= 0) {
        const cur = getPath(p) || {};
        Object.keys(patch).forEach((k) => { if (patch[k] === null) delete cur[k]; else cur[k] = patch[k]; });
        setPath(p, cur);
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
  const report = { sizes: {}, shots: [], errors: [], dialogs: [] };

  const ADMIN = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };
  const ADMIN_KINDER = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'kinder');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };
  const TEACHER_NONE = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_t4', name: '박교사', role: 'teacher', dept: '초등부', scope: 'class', perms: { elem: 'view', sunday: 'view', manual: 'hide' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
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
      page.on('dialog', async (d) => { report.dialogs.push({ size: key, type: d.type(), msg: d.message().slice(0, 120) }); try { await d.accept(); } catch (e) {} });
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await page.evaluateOnNewDocument(stubPage, DATA);
      await page.evaluateOnNewDocument(seed);
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await sleep(wait || 900);
      return page;
    }

    /* 1) 관리자 탭 > 📚 기본 목록 관리: 검색·수정·저장·기본값 복원 */
    let page = await open(ADMIN, 900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent.trim() === '관리자'); if (b) b.click(); });
    await sleep(700);
    report.sizes[key].adminTabs = JSON.parse(await page.evaluate(`(() => JSON.stringify({ tabs: Array.from(document.querySelectorAll('.ch-admintabs button')).map((b) => b.textContent.trim()), over: JSON.parse(${OVER}) }))()`));
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-admintabs button')).find((x) => x.textContent.indexOf('기본 목록') >= 0); if (b) b.click(); });
    await sleep(800);
    report.sizes[key].mstOpen = JSON.parse(await page.evaluate(`(() => JSON.stringify({ open: !!document.querySelector('.ch-mst'), cats: Array.from(document.querySelectorAll('.ch-mst-tab')).map((b) => b.textContent.trim()), items: document.querySelectorAll('.ch-mst-item').length, over: JSON.parse(${OVER}) }))()`));
    await page.evaluate(() => { const s = document.querySelector('.ch-mst-search'); s.value = '130'; s.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(250);
    report.sizes[key].mst130 = JSON.parse(await page.evaluate(`(() => { const it = document.querySelector('.ch-mst-item[data-kind="hymns"][data-key="130"]'); return JSON.stringify({ found: !!it, title: it ? it.querySelector('.ch-mst-title').value : '', url: it ? it.querySelector('.ch-mst-url').value : '', restoreDisabled: it ? it.querySelector('.ch-mst-restore').disabled : null, over: JSON.parse(${OVER}) }); })()`));
    if (w === 390) { const p = path.join(OUT, '1218_80_masters_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    if (w === 1280) { const p = path.join(OUT, '1218_80_masters_1280.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    /* 수정 저장 → 자동완성·주일 링크 반영 → 복원 */
    await page.evaluate(() => {
      const it = document.querySelector('.ch-mst-item[data-kind="hymns"][data-key="130"]');
      it.querySelector('.ch-mst-title').value = '아름다운 사랑을 나누어요(수정)';
      it.querySelector('.ch-mst-url').value = 'https://youtu.be/OVR130';
      it.querySelector('.ch-mst-save').click();
    });
    await sleep(700);
    report.sizes[key].mstSaved = JSON.parse(await page.evaluate(`(() => JSON.stringify({ db: (window.__db.church_masters && window.__db.church_masters.hymns && window.__db.church_masters.hymns['130']) || null, ac: window.CH.hymnMaster.items().find((e) => e.no === '130').title, href: window.CH.hymnUrlFor('130'), over: JSON.parse(${OVER}) }))()`));
    await page.evaluate(() => { const it = document.querySelector('.ch-mst-item[data-kind="hymns"][data-key="130"]'); it.querySelector('.ch-mst-restore').click(); });
    await sleep(700);
    report.sizes[key].mstRestored = JSON.parse(await page.evaluate(`(() => { const it = document.querySelector('.ch-mst-item[data-kind="hymns"][data-key="130"]'); return JSON.stringify({ db: (window.__db.church_masters && window.__db.church_masters.hymns && window.__db.church_masters.hymns['130']) || null, title: it ? it.querySelector('.ch-mst-title').value : '', ac: window.CH.hymnMaster.items().find((e) => e.no === '130').title, over: JSON.parse(${OVER}) }); })()`));
    /* 공과 탭 > 유치부 > 9과 확인 */
    await page.evaluate(() => {
      Array.from(document.querySelectorAll('.ch-mst-tab')).find((b) => b.getAttribute('data-cat') === 'lessons').click();
    });
    await sleep(250);
    await page.evaluate(() => {
      Array.from(document.querySelectorAll('.ch-mst-sub')).find((b) => b.getAttribute('data-sub') === 'kinder').click();
      const s = document.querySelector('.ch-mst-search'); s.value = '해와 달'; s.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await sleep(300);
    report.sizes[key].mstLesson = JSON.parse(await page.evaluate(`(() => { const it = document.querySelector('.ch-mst-item[data-key="kinder|9"]'); return JSON.stringify({ found: !!it, title: it ? it.querySelector('.ch-mst-title').value : '', verse: it ? it.querySelector('.ch-mst-verse').value : '', over: JSON.parse(${OVER}) }); })()`));
    if (w === 390) { const p = path.join(OUT, '1218_80_masters_lesson_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    await page.close();

    /* 2) 주일 수정(초등부): 되돌리기 아이콘 + 담당자 초성 자동완성(초등부만) */
    page = await open(ADMIN, 900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('주일 교회학교') >= 0); if (b) b.click(); });
    await sleep(900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.indexOf('수정하기') >= 0); if (b) b.click(); });
    await sleep(450);
    report.sizes[key].resetBtns = JSON.parse(await page.evaluate(`(() => {
      const bs = Array.from(document.querySelectorAll('.ch-reset-btn'));
      return JSON.stringify({
        count: bs.length, textEmpty: bs.every((b) => b.textContent.trim() === ''), hasSvg: bs.every((b) => !!b.querySelector('svg')),
        titles: bs.every((b) => b.title === '기본값으로 되돌리기' && b.getAttribute('aria-label') === '기본값으로 되돌리기'),
        verseDisabled: (document.querySelector('.ch-reset-verse-now') || {}).disabled,
        topicDisabled: (document.querySelector('.ch-reset-topic') || {}).disabled,
        over: JSON.parse(${OVER})
      });
    })()`));
    /* 찬율 변경 → 되돌리기 클릭 → 기본값 복귀 + 비활성 + 유튜브 링크 갱신 */
    await page.evaluate(() => {
      const i = document.querySelector('input[placeholder*="찬율 번호"]'); i.value = '130장 아름다운 사랑을 나눠요'; i.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await sleep(250);
    report.sizes[key].resetBefore = JSON.parse(await page.evaluate(`(() => {
      const bs = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /찬율/.test((b.querySelector('.ch-wk-t') || {}).textContent || ''));
      const a = bs && bs.querySelector('.ch-wk-h .ch-yt');
      return JSON.stringify({ disabled: document.querySelector('.ch-reset-hymn').disabled, href: a ? a.getAttribute('href') : '' });
    })()`));
    await page.evaluate(() => { document.querySelector('.ch-reset-hymn').click(); });
    await sleep(300);
    report.sizes[key].resetAfter = JSON.parse(await page.evaluate(`(() => {
      const inp = document.querySelector('input[placeholder*="찬율 번호"]');
      const bs = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /찬율/.test((b.querySelector('.ch-wk-t') || {}).textContent || ''));
      const a = bs && bs.querySelector('.ch-wk-h .ch-yt');
      return JSON.stringify({ hymn: inp.value, disabled: document.querySelector('.ch-reset-hymn').disabled, href: a ? a.getAttribute('href') : '', over: JSON.parse(${OVER}) });
    })()`));
    /* 담당자 이름 초성 자동완성: 초등부 ㅇㅎㅇ → 위하영만 */
    await page.evaluate(() => {
      const box = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /기능 담당자/.test((b.querySelector('.ch-wk-t') || {}).textContent || ''));
      const inp = box.querySelectorAll('input')[1]; inp.value = 'ㅇㅎㅇ'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await sleep(300);
    report.sizes[key].teacherAcElem = JSON.parse(await page.evaluate(`(() => JSON.stringify({ items: Array.from(document.querySelectorAll('.ch-ac-item')).map((b) => b.textContent.replace(/\\\\s+/g, ' ').trim()), over: JSON.parse(${OVER}) }))()`));
    if (w === 390) { const p = path.join(OUT, '1218_80_weekly_reset_ac_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    if (w === 360) { const p = path.join(OUT, '1218_80_weekly_reset_ac_360.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    if (w === 1280) { const p = path.join(OUT, '1218_80_weekly_reset_ac_1280.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    /* 공과표 담당 열: 초성 ㅅㅌㅇ → 손탁안 */
    await page.evaluate(() => {
      if (window.CH.ac) window.CH.ac.close();
      const tr = document.querySelector('.ch-curform tbody tr');
      const inp = tr.children[3].firstChild; inp.value = 'ㅅㅌㅇ'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await sleep(300);
    report.sizes[key].teacherAcTable = JSON.parse(await page.evaluate(`(() => JSON.stringify({ items: Array.from(document.querySelectorAll('.ch-ac-item')).map((b) => b.textContent.replace(/\\\\s+/g, ' ').trim()), over: JSON.parse(${OVER}) }))()`));
    await page.close();

    /* 3) 주일(유치부): 52과 기본 암송 표시 + 수정 화면 과 변경 연동 + 유치부 교사만 자동완성 */
    page = await open(ADMIN_KINDER, 900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('주일 교회학교') >= 0); if (b) b.click(); });
    await sleep(1000);
    report.sizes[key].kinderView = JSON.parse(await page.evaluate(`(() => {
      const t = document.body.innerText || '';
      const ls = window.CH.lessonFor('2026-12-20', 'kinder');
      return JSON.stringify({ hasVerse: t.indexOf(ls.verse) >= 0, verse: ls.verse, kinder: ls.kinder, btns: Array.from(document.querySelectorAll('button')).map((b) => b.textContent.trim()).filter((x) => x.indexOf('수정') >= 0), text: t.replace(/\\s+/g, ' ').slice(0, 180), over: JSON.parse(${OVER}) });
    })()`));
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.indexOf('수정하기') >= 0); if (b) b.click(); });
    await sleep(450);
    const kBefore = await page.evaluate(() => {
      const box = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /^이번 주/.test((b.querySelector('.ch-wk-t') || {}).textContent || ''));
      if (!box) return 'NO_BOX:' + document.body.innerText.replace(/\\s+/g, ' ').slice(0, 120);
      return box.querySelector('textarea').value;
    });
    await page.evaluate(() => {
      const i = document.querySelector('input[placeholder*="공과 제목"]'); if (i) { i.value = '40과 물로 포도주를 만드셨어요'; i.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    await sleep(300);
    report.sizes[key].kinderEdit = JSON.parse(await page.evaluate(`(() => {
      const box = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /^이번 주/.test((b.querySelector('.ch-wk-t') || {}).textContent || ''));
      return JSON.stringify({ before: ${JSON.stringify(kBefore)}, after: box ? box.querySelector('textarea').value : 'NO_BOX', over: JSON.parse(${OVER}) });
    })()`));
    await page.evaluate(() => {
      const box = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /기능 담당자/.test((b.querySelector('.ch-wk-t') || {}).textContent || ''));
      const inp = box.querySelectorAll('input')[1]; inp.value = 'ㄱㄹㅇ'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await sleep(300);
    report.sizes[key].teacherAcKinder = JSON.parse(await page.evaluate(`(() => JSON.stringify({ items: Array.from(document.querySelectorAll('.ch-ac-item')).map((b) => b.textContent.replace(/\\\\s+/g, ' ').trim()), over: JSON.parse(${OVER}) }))()`));
    if (w === 390) { const p = path.join(OUT, '1218_80_kinder_edit_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    await page.close();

    /* 4) 교사 매뉴얼: 분류 관리(추가·이름 변경·삭제) + 항목 연동 */
    page = await open(ADMIN, 900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('교사 매뉴얼') >= 0); if (b) b.click(); });
    await sleep(800);
    await page.evaluate(() => { const b = document.querySelector('#chManualSeed'); if (b) b.click(); });
    await sleep(800);
    await page.evaluate(() => { const b = document.querySelector('#chManualCatAdmin'); if (b) b.click(); });
    await sleep(300);
    report.sizes[key].manualCatsOpen = JSON.parse(await page.evaluate(`(() => JSON.stringify({ rows: document.querySelectorAll('.ch-cat-row').length, chips: Array.from(document.querySelectorAll('.ch-manual-cat')).map((b) => b.textContent.trim()), over: JSON.parse(${OVER}) }))()`));
    await page.evaluate(() => {
      document.querySelector('.ch-cat-new').value = '찬양팀';
      document.querySelector('.ch-cat-add').click();
    });
    await sleep(500);
    await page.evaluate(() => {
      const row = document.querySelector('.ch-cat-row[data-cat-id="talent"]');
      row.querySelector('.ch-cat-name').value = '달란트와 상점';
      row.querySelector('.ch-cat-rename').click();
    });
    await sleep(500);
    report.sizes[key].manualCatsChanged = JSON.parse(await page.evaluate(`(() => {
      const tal = Array.from(document.querySelectorAll('.ch-mitem')).find((c) => (c.textContent || '').indexOf('달란트 지급과 사용') >= 0);
      return JSON.stringify({
        chips: Array.from(document.querySelectorAll('.ch-manual-cat')).map((b) => b.textContent.trim()),
        talBadge: tal ? tal.querySelector('.ch-mitem-cat').textContent.trim() : '',
        db: Object.values((window.__db.church_manual_cats) || {}).map((c) => c.name),
        over: JSON.parse(${OVER})
      });
    })()`));
    if (w === 390) { const p = path.join(OUT, '1218_80_manual_cats_390.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    if (w === 1280) { const p = path.join(OUT, '1218_80_manual_cats_1280.png'); await page.screenshot({ path: p }); report.shots.push(p); }
    /* 새 분류로 기준 하나 추가 → 그 분류를 삭제하면 「기타」로 옮겨진다 */
    await page.evaluate(() => { const b = document.querySelector('#chManualAdd'); if (b) b.click(); });
    await sleep(250);
    await page.evaluate(() => {
      document.querySelector('.ch-manual-title').value = '찬양팀 모임';
      document.querySelector('.ch-manual-body').value = '찬양팀은 주일 9시에 모입니다.';
      const sel = document.querySelector('.ch-manual-catsel');
      const opt = Array.from(sel.options).find((o) => o.textContent === '찬양팀');
      sel.value = opt ? opt.value : sel.value;
      document.querySelector('.ch-manual-save').click();
    });
    await sleep(800);
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll('.ch-cat-row')).find((r) => r.querySelector('.ch-cat-name').value === '찬양팀');
      row.querySelector('.ch-cat-del').click();
    });
    await sleep(500);
    report.sizes[key].manualCatsDeleted = JSON.parse(await page.evaluate(`(() => JSON.stringify({ chips: Array.from(document.querySelectorAll('.ch-manual-cat')).map((b) => b.textContent.trim()), over: JSON.parse(${OVER}) }))()`));
    await page.close();

    /* 5) 매뉴얼 권한 없음 회원: 메뉴 잠금 + 차단 */
    page = await open(TEACHER_NONE, 900);
    report.sizes[key].manualLocked = JSON.parse(await page.evaluate(`(() => {
      const it = Array.from(document.querySelectorAll('.ch-menu-item')).find((b) => b.textContent.indexOf('교사 매뉴얼') >= 0);
      return JSON.stringify({ locked: it ? it.className.indexOf('locked') >= 0 : null, text: it ? it.textContent.replace(/\\\\s+/g, ' ').trim().slice(0, 30) : '', over: JSON.parse(${OVER}) });
    })()`));
    await page.evaluate(() => { const it = Array.from(document.querySelectorAll('.ch-menu-item')).find((b) => b.textContent.indexOf('교사 매뉴얼') >= 0); if (it) it.click(); });
    await sleep(300);
    report.sizes[key].manualBlocked = JSON.parse(await page.evaluate(`(() => JSON.stringify({ stillPortal: !!document.querySelector('.ch-menu'), manual: !!document.querySelector('.ch-manual'), over: JSON.parse(${OVER}) }))()`));
    await page.close();
  }

  await browser.close();
  srv.close();

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    const checkOver = (label, m) => { if (m && m.over && m.over.overX) bad.push(k + '/' + label + ' 가로 넘침 ' + m.over.rootSW + '>' + m.over.rootCW); };
    ['adminTabs', 'mstOpen', 'mst130', 'mstSaved', 'mstRestored', 'mstLesson', 'resetBtns', 'resetBefore', 'resetAfter', 'teacherAcElem', 'teacherAcTable', 'kinderView', 'kinderEdit', 'teacherAcKinder', 'manualCatsOpen', 'manualCatsChanged', 'manualCatsDeleted', 'manualLocked', 'manualBlocked'].forEach((n) => checkOver(n, s[n]));
    if (!s.adminTabs || s.adminTabs.tabs.length !== 4 || !s.adminTabs.tabs.some((x) => x.indexOf('기본 목록') >= 0)) bad.push(k + '/관리자 탭: ' + JSON.stringify(s.adminTabs && s.adminTabs.tabs));
    if (!s.mstOpen || !s.mstOpen.open || s.mstOpen.cats.length !== 3) bad.push(k + '/기본 목록 화면: ' + JSON.stringify(s.mstOpen));
    if (!s.mst130 || !s.mst130.found || s.mst130.title !== '아름다운 사랑을 나눠요' || s.mst130.restoreDisabled !== true) bad.push(k + '/130장 검색: ' + JSON.stringify(s.mst130));
    if (!s.mstSaved || !s.mstSaved.db || s.mstSaved.db.title !== '아름다운 사랑을 나누어요(수정)' || s.mstSaved.ac !== '아름다운 사랑을 나누어요(수정)' || s.mstSaved.href !== 'https://youtu.be/OVR130') bad.push(k + '/기본 목록 저장: ' + JSON.stringify(s.mstSaved));
    if (!s.mstRestored || s.mstRestored.db !== null || s.mstRestored.title !== '아름다운 사랑을 나눠요' || s.mstRestored.ac !== '아름다운 사랑을 나눠요') bad.push(k + '/기본 목록 복원: ' + JSON.stringify(s.mstRestored));
    if (!s.mstLesson || !s.mstLesson.found || s.mstLesson.title !== '해와 달과 별을 만드신 하나님' || s.mstLesson.verse.indexOf('하늘의 궁창에 광명이 있어') !== 0) bad.push(k + '/공과 9과: ' + JSON.stringify(s.mstLesson));
    if (!s.resetBtns || s.resetBtns.count < 6 || !s.resetBtns.textEmpty || !s.resetBtns.hasSvg || !s.resetBtns.titles || s.resetBtns.verseDisabled !== true || s.resetBtns.topicDisabled !== true) bad.push(k + '/되돌리기 버튼: ' + JSON.stringify(s.resetBtns));
    if (!s.resetBefore || s.resetBefore.disabled !== false || s.resetBefore.href !== 'https://youtu.be/zd7vNcDksl0') bad.push(k + '/찬율 변경 뒤: ' + JSON.stringify(s.resetBefore));
    if (!s.resetAfter || s.resetAfter.disabled !== true || s.resetAfter.href !== 'https://youtu.be/F2Zc16Xb3nM' || s.resetAfter.hymn !== '61장 그 나라 갈 때에') bad.push(k + '/찬율 되돌리기: ' + JSON.stringify(s.resetAfter));
    const te = (s.teacherAcElem && s.teacherAcElem.items) || [];
    if (!te.some((x) => x.indexOf('위하영') >= 0) || te.some((x) => x.indexOf('김로운') >= 0 || x.indexOf('정행아') >= 0)) bad.push(k + '/초등부 담당자 자동완성: ' + JSON.stringify(te));
    const tt = (s.teacherAcTable && s.teacherAcTable.items) || [];
    if (!tt.some((x) => x.indexOf('손탁안') >= 0) || tt.some((x) => x.indexOf('한우리') >= 0)) bad.push(k + '/공과표 초등부 담당자 자동완성: ' + JSON.stringify(tt));
    if (!s.kinderView || !s.kinderView.hasVerse) bad.push(k + '/유치부 기본 암송 표시: ' + JSON.stringify(s.kinderView));
    if (!s.kinderEdit || s.kinderEdit.after.indexOf('그 영광을 나타내시매') !== 0) bad.push(k + '/유치부 공과 변경 암송 연동: ' + JSON.stringify(s.kinderEdit));
    const tk = (s.teacherAcKinder && s.teacherAcKinder.items) || [];
    if (!tk.some((x) => x.indexOf('김로운') >= 0) || tk.some((x) => x.indexOf('위하영') >= 0 || x.indexOf('손탁안') >= 0)) bad.push(k + '/유치부 담당자 자동완성: ' + JSON.stringify(tk));
    if (!s.manualCatsOpen || s.manualCatsOpen.rows !== 5) bad.push(k + '/매뉴얼 분류 관리: ' + JSON.stringify(s.manualCatsOpen));
    if (!s.manualCatsChanged || s.manualCatsChanged.chips.indexOf('찬양팀') < 0 || s.manualCatsChanged.chips.indexOf('달란트와 상점') < 0 || s.manualCatsChanged.talBadge !== '달란트와 상점') bad.push(k + '/매뉴얼 분류 변경: ' + JSON.stringify(s.manualCatsChanged));
    if (!s.manualCatsDeleted || s.manualCatsDeleted.chips.indexOf('찬양팀') >= 0 || s.manualCatsDeleted.chips.indexOf('기타') < 0) bad.push(k + '/매뉴얼 분류 삭제: ' + JSON.stringify(s.manualCatsDeleted));
    if (!s.manualLocked || s.manualLocked.locked !== true) bad.push(k + '/매뉴얼 없음 메뉴 잠금: ' + JSON.stringify(s.manualLocked));
    if (!s.manualBlocked || s.manualBlocked.manual !== false || s.manualBlocked.stillPortal !== true) bad.push(k + '/매뉴얼 없음 차단: ' + JSON.stringify(s.manualBlocked));
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  console.log(JSON.stringify({ ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_80.json') }, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_80.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  process.exit(bad.length === 0 && realErrors.length === 0 ? 0 : 1);
})();
