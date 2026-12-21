// 1221-130 검증: 초등부 📋 공과·담당자표에서 「월암송」 열 제거
//  · 공과표 머리글에 월암송 없음 · 모든 행의 칸 수 = 머리글 수 · 월암송 값이 표에 없음
//  · 표 저장 시 기존 monthVerse 값을 지우거나 덮지 않음(요청 본문에 monthVerse 없음) · 담당자 수정 저장은 정상
//  · 주일 화면 「🗓 12월 암송」 칸·기본 목록 연동은 그대로 표시
// sizes: 390×844 · 360×640 — 콘솔 에러 0, 가로 넘침 0
// usage: node test/browser_1221_130.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1221_130');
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

const WEEK_KEY = '2026-12-21';
const CUSTOM_MONTH = '월암송 보존 확인용 시편 23:1 여호와는 나의 목자시니';
const DATA = {
  church_users: {
    u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 }
  },
  church_classes: {},
  church_teachers: { tmx1: { dept: 'elem', grade: '교무', name: '최성영' }, tk1: { dept: 'elem', grade: '3학년', name: '김지훈' } },
  church_stu_elem: {}, church_stu_kinder: {},
  church_att_elem: {}, church_tal_elem: {}, church_tal_kinder: {}, church_att_kinder: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
  church_week_elem: {
    [WEEK_KEY]: { sunday: '2026-12-27', topic: '52과 학년을 마치며', monthVerse: CUSTOM_MONTH, updatedAt: 1 }
  },
  church_week_kinder: {}, church_curriculum: {},
  church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {},
  church_backup: {}, church_feedback: {}, church_pending: {}, church_masters: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {},
  church_off_elem: {}, church_off_kinder: {}, church_sharefmt: {}, church_manual_cats: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__writes = [];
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
    else if (m === 'PUT') { body = JSON.parse(opt.body); setPath(p, body); }
    else if (m === 'PATCH') {
      /* Firebase REST PATCH: 본문 키 '2026-12-21/staff' 처럼 '/' 경로를 실제로 내려가며 반영한다 */
      body = JSON.parse(opt.body);
      const base = p ? getPath(p) || {} : db;
      Object.keys(body).forEach((k) => {
        const seg = k.split('/').filter(Boolean); let cur = base;
        for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; }
        if (body[k] === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = body[k];
      });
      if (p) setPath(p, base);
      body = getPath(p);
    }
    else if (m === 'DELETE') { setPath(p, null); body = null; }
    if (m !== 'GET') window.__writes.push({ m, p, raw: opt && opt.body ? String(opt.body) : '' });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  };
  window.__db = db;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [[390, 844], [360, 640]];
const EXPECTED_HEADS = ['날짜', '과', '공과 주제', '공과 담당', '찬율 담당', '찬양 담당', '반주 담당', '손유희 담당', '암송 담당', '찬율', '노래로 외우는 성경 제목', '암송 말씀'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, assets: [], shots: [], errors: [] };

  const SEED = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    report.sizes[key] = {};
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300), stack: String((e && e.stack) || '').slice(0, 600) }));
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(SEED);
    await page.goto(base + '?tab=weekly&div=elem&date=2026-12-27', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1600);
    report.assets.push.apply(report.assets, await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\?v=/.test(n)).map((n) => n.split('/').pop())));

    /* ① 보기 화면: 주일 월암송 칸은 그대로 표시 */
    const view = await page.evaluate((custom) => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const boxes = Array.from(document.querySelectorAll('.ch-wk'));
      const mb = boxes.find((b) => /월 암송/.test(t(b.querySelector('.ch-wk-t'))));
      return {
        dept: sessionStorage.getItem('church_div'),
        date: t(document.querySelector('.ch-drow-lab') || document.querySelector('.ch-wknav')),
        monthTitle: mb ? t(mb.querySelector('.ch-wk-t')) : '',
        monthText: mb ? t(mb.querySelector('.ch-wk-v')) : '',
        hasCustom: mb ? t(mb.querySelector('.ch-wk-v')).indexOf(custom) >= 0 : false,
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth
      };
    }, CUSTOM_MONTH);

    /* ② 수정하기 → 공과표 열 확인 */
    await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const b = Array.from(document.querySelectorAll('button')).find((x) => t(x).indexOf('수정하기') >= 0);
      if (b) b.click();
    });
    await sleep(450);
    const edit = await page.evaluate((custom) => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const cf = document.querySelector('.ch-curform');
      if (!cf) return { hasForm: false };
      const heads = Array.from(cf.querySelectorAll('thead th')).map(t);
      const trs = Array.from(cf.querySelectorAll('tbody tr'));
      const row = trs.find((tr) => tr.firstChild && tr.firstChild.firstChild && tr.firstChild.firstChild.value === '2026-12-27');
      const vals = row ? Array.from(row.children).map((td) => (td.firstChild ? td.firstChild.value : '')) : [];
      const allInputs = Array.from(cf.querySelectorAll('tbody input'));
      return {
        hasForm: true, heads, rowCount: trs.length,
        cellsMatchHeads: trs.length > 0 && trs.every((tr) => tr.children.length === heads.length),
        rowCells: vals.length, rowVals: vals,
        hasMonthHead: heads.indexOf('월암송') >= 0,
        hasMonthValue: allInputs.some((i) => i.value === custom || i.value.indexOf(custom) >= 0),
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth
      };
    }, CUSTOM_MONTH);

    /* ③ 같은 행 「공과 담당」을 바꾸고 표만 저장 → monthVerse 보존 확인 */
    await page.evaluate(() => {
      const cf = document.querySelector('.ch-curform');
      const heads = Array.from(cf.querySelectorAll('thead th')).map((x) => x.textContent.replace(/\s+/g, ' ').trim());
      const col = heads.indexOf('공과 담당');
      const row = Array.from(cf.querySelectorAll('tbody tr')).find((tr) => tr.firstChild && tr.firstChild.firstChild && tr.firstChild.firstChild.value === '2026-12-27');
      if (row && col >= 0) {
        const inp = row.children[col].firstChild;
        inp.value = '손탁안';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    if (w === 390) {
      await page.evaluate(() => {
        const cf = document.querySelector('.ch-curform');
        if (cf && cf.scrollIntoView) cf.scrollIntoView({ block: 'start' });
      });
      await sleep(250);
      const sp = path.join(OUT, '1221_130_1_elem_table_390.png');
      await page.screenshot({ path: sp });
      report.shots.push(sp);
    }

    await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const cf = document.querySelector('.ch-curform');
      const b = cf && Array.from(cf.querySelectorAll('button')).find((x) => t(x) === '저장');
      if (b) b.click();
    });
    await sleep(1400);
    const saved = await page.evaluate((wk) => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const rec = ((window.__db || {}).church_week_elem || {})[wk] || {};
      const writes = (window.__writes || []).filter((x) => /church_week_elem/.test(x.p));
      const mb = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /월 암송/.test(t(b.querySelector('.ch-wk-t'))));
      return {
        recMonth: rec.monthVerse || '', staff: rec.staff || [],
        wroteMonth: writes.some((x) => /monthVerse/.test(x.raw)),
        wroteStaff: writes.some((x) => /손탁안/.test(x.raw)),
        formClosed: !document.querySelector('.ch-curform'),
        monthTextAfter: mb ? t(mb.querySelector('.ch-wk-v')) : '',
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth
      };
    }, WEEK_KEY);

    report.sizes[key] = Object.assign({}, report.sizes[key], { view, edit, saved });
    await page.close();
  }

  /* 전체 열(날짜~암송 말씀, 월암송 없음)이 한눈에 보이는 넓은 화면 스크린샷 1장 */
  {
    const page = await browser.newPage();
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: 1500, height: 950, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(SEED);
    await page.goto(base + '?tab=weekly&div=elem&date=2026-12-27', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1600);
    await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const b = Array.from(document.querySelectorAll('button')).find((x) => t(x).indexOf('수정하기') >= 0);
      if (b) b.click();
    });
    await sleep(450);
    await page.evaluate(() => {
      const cf = document.querySelector('.ch-curform');
      if (cf && cf.scrollIntoView) cf.scrollIntoView({ block: 'start' });
      /* 넓은 화면에서도 오른쪽 끝 열(찬율·노래로 외우는 성경 제목·암송 말씀)이 보이도록 가로 스크롤 끝으로 */
      const gw = cf && cf.querySelector('.ch-gridwrap');
      if (gw) gw.scrollLeft = gw.scrollWidth;
    });
    await sleep(250);
    const sp2 = path.join(OUT, '1221_130_2_elem_table_allcols_1500.png');
    await page.screenshot({ path: sp2 });
    report.shots.push(sp2);
    await page.close();
  }

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    if (s.view.dept !== 'elem') bad.push(k + '/초등부 부서 아님: ' + s.view.dept);
    if (s.view.monthTitle.indexOf('12월 암송') < 0) bad.push(k + '/주일 월암송 칸 제목: ' + s.view.monthTitle);
    if (!s.view.hasCustom) bad.push(k + '/주일 월암송 칸에 기존 값 없음: ' + s.view.monthText.slice(0, 50));
    if (!s.view.over) bad.push(k + '/보기 화면 가로 넘침 ' + s.view.scrollW + '>' + s.view.innerW);

    if (!s.edit.hasForm) { bad.push(k + '/공과표 없음'); return; }
    if (JSON.stringify(s.edit.heads) !== JSON.stringify(EXPECTED_HEADS)) bad.push(k + '/공과표 머리글: ' + JSON.stringify(s.edit.heads));
    if (s.edit.hasMonthHead) bad.push(k + '/공과표에 월암송 열 남음: ' + JSON.stringify(s.edit.heads));
    if (!s.edit.cellsMatchHeads) bad.push(k + '/공과표 행 칸 수 불일치');
    if (!s.edit.rowVals.length || s.edit.rowVals[0] !== '2026-12-27') bad.push(k + '/2026-12-27 행 없음: ' + JSON.stringify(s.edit.rowVals));
    if (s.edit.hasMonthValue) bad.push(k + '/공과표에 월암송 값이 들어 있음');
    if (!s.edit.over) bad.push(k + '/수정 화면 가로 넘침 ' + s.edit.scrollW + '>' + s.edit.innerW);

    if (s.saved.recMonth !== CUSTOM_MONTH) bad.push(k + '/공과표 저장 뒤 monthVerse 변경됨: ' + s.saved.recMonth);
    if (s.saved.wroteMonth) bad.push(k + '/공과표 저장 요청에 monthVerse 포함됨');
    if (!s.saved.staff.some((x) => x.role === '공과' && x.name === '손탁안')) bad.push(k + '/공과표 담당 저장 안 됨: ' + JSON.stringify(s.saved.staff));
    if (!s.saved.wroteStaff) bad.push(k + '/저장 요청에 담당 수정 없음');
    if (!s.saved.formClosed) bad.push(k + '/저장 뒤 공과표 안 닫힘');
    if (s.saved.monthTextAfter.indexOf(CUSTOM_MONTH) < 0) bad.push(k + '/저장 뒤 주일 월암송 칸 값 사라짐: ' + s.saved.monthTextAfter.slice(0, 50));
    if (!s.saved.over) bad.push(k + '/저장 뒤 가로 넘침 ' + s.saved.scrollW + '>' + s.saved.innerW);
  });
  const assetsOk = report.assets.some((a) => a === 'weekly.js?v=1221-130') && report.assets.some((a) => a === 'hub.css?v=1221-130') && report.assets.some((a) => a === 'app.css?v=1221-130') && report.assets.some((a) => a === 'session.js?v=1221-130');
  if (!assetsOk) bad.push('캐시 버전 에셋 요청 확인 실패: ' + JSON.stringify(Array.from(new Set(report.assets)).slice(0, 10)));
  if (report.assets.some((a) => /1221-129/.test(a))) bad.push('구버전 1221-129 에셋 요청 남음');
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, assets: Array.from(new Set(report.assets)) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1221_130.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close();
  process.exit(out.ok ? 0 : 1);
})();
