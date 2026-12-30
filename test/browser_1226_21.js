// 1226-21 브라우저 검증 (Chrome 390×844 · 360×640, 로컬 mock DB만 사용 · 운영 DB 쓰기 0)
//  A: 짧은 화면(스크롤 불가) → FAB ↑·↓ 숨김, ↻·⌂ 표시 (ch-fab-noscroll·ch-fab-hidden)
//  B: 매뉴얼 수정 팝업(.ch-manual-popup-back) → #chFabStack 4버튼 전부 숨김 · 삭제·사진 올리기 겹침 0
//  C: 매뉴얼 PDF 미리보기 팝업(#chManualPreviewOv) → FAB 전체 숨김 · pdf.js canvas 렌더 · iframe 0 · download 이벤트 0
//  D: pdf.worker 실패(1회차 reject) → disableWorker:true 재시도 → canvas 렌더 · iframe 0 · download 0
//  E: pdf.js 완전 실패(CDN 차단) → iframe 자동 마운트 0 · 다시 시도/새 탭/⬇ 다운로드 카드만 · download 0
//  F: 긴 화면(스크롤 가능) → ↑·↓·↻·⌂ 4버튼 모두 표시
//  스크린샷: test/shots/fab_hidden_modal_1226_21_390.png · fab_noscroll_1226_21_390.png
//  usage: node test/browser_1226_21.js [rootDir] [outDir] [realPdfPath]
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots');
const REAL_PDF = process.argv[4] || '/workspace/attachments/2026-12-30/유치부 견학 계획안-db9f1e424700490fb7c071a687eaf4f0.pdf';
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

const OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', permAdmin: true, perms: { elem: 'edit', kinder: 'edit', mid: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit', manual: 'edit', members: 'edit' }, createdAt: 1 };

function makeData(nItems) {
  const pdfSize = fs.statSync(REAL_PDF).size;
  const pdfB64 = fs.readFileSync(REAL_PDF).toString('base64');
  const manual = {
    m1: { id: 'm1', title: '입학식 안내', body: '입학식 준비 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 1, updatedAt: 1000, updatedBy: '최성영',
      attachments: [{ kind: 'file', fileId: 'fpdf21', title: '유치부 견학 계획안.pdf' }] }
  };
  for (let i = 2; i <= nItems; i++) {
    manual['m' + i] = { id: 'm' + i, title: '기준 항목 ' + i, body: '내용 ' + i, cat: 'worship', div: 'common', checklist: [], order: i, updatedAt: 1000 + i, updatedBy: '최성영', attachments: [] };
  }
  return {
    church_users: { u_owner: OWNER }, church_classes: {}, church_teachers: {},
    church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
    church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
    church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
    church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {}, church_log: {},
    church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin' }, church_pending: {}, church_sharefmt: {},
    church_manual_cats: { worship: { id: 'worship', name: '예배·출석', order: 1 }, etc: { id: 'etc', name: '기타', order: 9 } },
    church_manual_files_meta: {
      fpdf21: { id: 'fpdf21', name: '유치부 견학 계획안.pdf', mime: 'application/pdf', size: pdfSize, origSize: pdfSize, compressed: false, div: 'common', updatedAt: 1000, updatedBy: '최성영' }
    },
    church_manual_files_data: {
      fpdf21: { id: 'fpdf21', name: '유치부 견학 계획안.pdf', mime: 'application/pdf', size: pdfSize, data: pdfB64 }
    },
    church_manual_links: {},
    church_manual: manual
  };
}

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__net = [];
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  function getPath(p) { const seg = p.split('/').filter(Boolean); let cur = db; for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; } return cur === undefined ? null : cur; }
  function setPath(p, val) { const seg = p.split('/').filter(Boolean); let cur = db; for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; } if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val; }
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve(''), clone: () => null });
    const m = ((opt && opt.method) || 'GET').toUpperCase();
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    let body = null;
    if (m === 'GET') body = JSON.parse(JSON.stringify(getPath(p)));
    else if (m === 'PUT') { const v = JSON.parse(opt.body); setPath(p, v); body = v; }
    else if (m === 'PATCH') { const patch = JSON.parse(opt.body); setPath(p, patch); body = getPath(p); }
    else if (m === 'DELETE') { setPath(p, null); body = null; }
    else if (m === 'POST') body = JSON.parse(opt.body || 'null');
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)), clone: () => null });
  };
  window.__db = db;
};
const seedDeep = (u) => {
  try { localStorage.clear(); } catch (e) {}
  try { localStorage.setItem('ch_push_intro_v3_' + u.key, '1'); } catch (e) {}
  sessionStorage.setItem('church_user', JSON.stringify(u));
  sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA_CHROME = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const PDFJS_PREFIX = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/';

(async () => {
  if (!fs.existsSync(REAL_PDF)) { console.error('실제 PDF 없음: ' + REAL_PDF); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const dlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ch1226_21_dl_'));
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { checks: [], errors: [], shots: [], bad: [] };
  const ck = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail: pass ? undefined : detail }); if (!pass) report.bad.push({ name, detail }); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); report.shots.push(p); return p; };
  const watch = (page, tag) => {
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) report.errors.push({ tag, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') report.errors.push({ tag, kind: 'pageerror', text: m.slice(0, 300) }); });
  };
  const waitFn = async (page, fn, arg, timeout) => {
    const end = Date.now() + (timeout || 8000);
    while (Date.now() < end) {
      const v = await page.evaluate(fn, arg).catch(() => null);
      if (v) return v;
      await sleep(120);
    }
    return null;
  };

  let totalDownloads = 0;
  const openManual = async (w, h, tag, data, opts) => {
    opts = opts || {};
    const page = await browser.newPage();
    watch(page, tag);
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setUserAgent(UA_CHROME);
    const cdp = await page.createCDPSession();
    await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir }).catch(() => {});
    await cdp.send('Page.enable').catch(() => {});
    let pageDl = 0;
    cdp.on('Page.downloadWillBegin', () => { pageDl++; totalDownloads++; });
    page.__dlCount = () => pageDl;
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      try {
        const u = req.url();
        if (opts.blockPdfJs && u.indexOf(PDFJS_PREFIX) === 0) { req.abort(); return; }
        if (u.indexOf(base) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0 || u.indexOf(PDFJS_PREFIX) === 0) req.continue();
        else req.abort();
      } catch (e) {}
    });
    await page.evaluateOnNewDocument(stubPage, data);
    await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {} });
    await page.evaluateOnNewDocument(seedDeep, JSON.parse(JSON.stringify(OWNER)));
    await page.goto(base + '?tab=manual', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    // 목록 로드 대기
    await waitFn(page, () => document.querySelectorAll('.ch-mitem').length >= 1, null, 8000);
    await sleep(400);
    return page;
  };
  const fabState = (page) => page.evaluate(() => {
    const stack = document.getElementById('chFabStack');
    const cs = (el) => getComputedStyle(el);
    const rect = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
    const out = { stackDisplay: cs(stack).display, stackHideClass: stack.classList.contains('ch-fab-hide'), noScrollClass: stack.classList.contains('ch-fab-noscroll'), buttons: {} };
    ['toTopBtn', 'toBottomBtn', 'refreshBtn', 'homeBtn'].forEach((id) => {
      const el = document.getElementById(id); const r = el.getBoundingClientRect();
      out.buttons[id] = { display: cs(el).display, hiddenClass: el.classList.contains('ch-fab-hidden'), w: Math.round(r.width), h: Math.round(r.height), shown: cs(el).display !== 'none' && r.width > 0 && r.height > 0 };
    });
    const l = document.getElementById('deptLauncher');
    out.scroll = { sh: l.scrollHeight, ch: l.clientHeight, diff: l.scrollHeight - l.clientHeight };
    out.over = document.documentElement.scrollWidth <= innerWidth + 1;
    out.writes = (window.__net || []).filter((x) => x.m !== 'GET').length;
    return out;
  });
  const allShown = (s) => s.stackDisplay !== 'none' && !s.stackHideClass && ['toTopBtn', 'toBottomBtn', 'refreshBtn', 'homeBtn'].every((id) => s.buttons[id].shown);
  const allHidden = (s) => s.stackHideClass || (s.stackDisplay === 'none' && ['toTopBtn', 'toBottomBtn', 'refreshBtn', 'homeBtn'].every((id) => !s.buttons[id].shown));
  const onlyRefreshHome = (s) => !s.stackHideClass && s.stackDisplay !== 'none' && s.noScrollClass && !s.buttons.toTopBtn.shown && !s.buttons.toBottomBtn.shown && s.buttons.refreshBtn.shown && s.buttons.homeBtn.shown && s.buttons.toTopBtn.display === 'none' && s.buttons.toBottomBtn.display === 'none';
  const overlapInfo = (page, sel) => page.evaluate((sel) => {
    const b = document.querySelector(sel); if (!b) return null;
    try { b.scrollIntoView({ block: 'center' }); } catch (e) {}
    const r = b.getBoundingClientRect();
    const fabRects = ['toTopBtn', 'toBottomBtn', 'refreshBtn', 'homeBtn'].map((id) => document.getElementById(id).getBoundingClientRect()).filter((x) => x.width > 0 && x.height > 0);
    const inter = (a, c) => Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)) * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top));
    const overlapSum = fabRects.reduce((acc, f) => acc + inter(r, f), 0);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, fabVisibleRects: fabRects.length, overlapSum: Math.round(overlapSum), centerHitsBtn: !!(hit && (hit === b || b.contains(hit) || hit.contains(b))), centerEl: hit ? (hit.id || hit.className || hit.tagName) : null, text: (b.textContent || '').trim().slice(0, 30) };
  }, sel);
  const closePopup = async (page) => { await page.evaluate(() => { const x = document.querySelector('.ch-manual-popup-x'); if (x) x.click(); }); await sleep(220); };
  const openItem = async (page, id) => {
    await page.evaluate((id) => { const c = document.querySelector('.ch-mitem[data-id="' + id + '"] .ch-mitem-hd'); if (c) c.click(); }, id);
    await waitFn(page, () => !!document.querySelector('.ch-manual-popup'), null, 3000);
    await sleep(140);
  };
  const clickPdfLink = async (page) => {
    await page.evaluate(() => {
      const a = Array.from(document.querySelectorAll('.ch-manual-popup .ch-manual-file-link')).find((x) => x.textContent.indexOf('유치부 견학 계획안') >= 0);
      if (a) a.click();
    });
  };
  const closePreview = async (page) => { await page.evaluate(() => { const x = document.querySelector('#chManualPreviewOv .ch-manual-preview-x'); if (x) x.click(); }); await waitFn(page, () => !document.getElementById('chManualPreviewOv'), null, 3000); await sleep(160); };
  const pdfCanvasInfo = (page) => page.evaluate(() => {
    const ov = document.getElementById('chManualPreviewOv'); if (!ov) return null;
    const cvs = Array.from(ov.querySelectorAll('canvas.ch-manual-preview-pdfpage'));
    const px = cvs.map((c) => {
      const cx = c.getContext('2d'); const w = c.width, h = c.height; let nonWhite = 0, samples = 0;
      try { const d = cx.getImageData(0, 0, w, h).data; for (let i = 0; i < d.length; i += 4 * 101) { samples++; if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) nonWhite++; } } catch (e) {}
      return { w, h, nonWhite, samples, page: c.getAttribute('data-page') };
    });
    return {
      cvs: cvs.length, px, status: (ov.querySelector('.ch-manual-preview-pdfok') || {}).textContent || '',
      boxPages: (ov.querySelector('.ch-manual-preview-pdf') || { getAttribute: () => null }).getAttribute('data-pages'),
      iframes: ov.querySelectorAll('iframe').length, blobIframe: !!ov.querySelector('iframe[src^="blob:"]'),
      fallback: !!ov.querySelector('.ch-manual-preview-pdffallback'),
      dlDownload: (ov.querySelector('.ch-manual-preview-dl') || { getAttribute: () => '' }).getAttribute('download') || '',
      dlHrefHead: String((ov.querySelector('.ch-manual-preview-dl') || { getAttribute: () => '' }).getAttribute('href') || '').slice(0, 5),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    };
  });

  const shortData = makeData(1);
  const longData = makeData(30);

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';

    /* A~D: 짧은 화면 + 매뉴얼 수정 팝업 + PDF 미리보기(canvas) + worker 재시도 */
    {
      const page = await openManual(w, h, tag + ' short', shortData);
      const listLoaded = await page.evaluate(() => ({ cards: document.querySelectorAll('.ch-mitem').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
      const s0 = await fabState(page);
      ck(tag + ' A-1 짧은 화면(스크롤 불가, diff ' + s0.scroll.diff + 'px ≤ 24) → FAB 스택 표시 · ↑/↓ 만 숨김(display none·ch-fab-hidden·ch-fab-noscroll) · ↻/⌂ 표시',
        listLoaded.cards === 1 && listLoaded.over && s0.scroll.diff <= 24 && onlyRefreshHome(s0) && s0.buttons.refreshBtn.w > 0 && s0.buttons.homeBtn.w > 0 && s0.over, { listLoaded, s0 });
      if (w === 390) await shot(page, 'fab_noscroll_1226_21_390.png');

      /* B: 보기 팝업의 「삭제」 버튼과 FAB 겹침 0 */
      await openItem(page, 'm1');
      const s1 = await fabState(page);
      const ovDel = await overlapInfo(page, '.ch-manual-popup .ch-mitem-del');
      await sleep(120);
      ck(tag + ' B-1 매뉴얼 보기 팝업(.ch-manual-popup-back) → #chFabStack 4버튼 전부 숨김 · 삭제 버튼과 겹침 0 · 버튼 가운데 클릭 대상 = 삭제 버튼',
        allHidden(s1) && !!ovDel && ovDel.fabVisibleRects === 0 && ovDel.overlapSum === 0 && ovDel.centerHitsBtn && ovDel.text === '삭제', { s1, ovDel });

      /* B: 수정 팝업의 「사진 올리기」 버튼과 FAB 겹침 0 */
      await page.click('.ch-manual-popup .ch-mitem-edit');
      await waitFn(page, () => !!document.querySelector('.ch-manual-form'), null, 3000);
      await sleep(200);
      const s2 = await fabState(page);
      const ovPhoto = await overlapInfo(page, '.ch-manual-form .ch-manual-photo-btn');
      await sleep(160);
      const s2b = await fabState(page);
      ck(tag + ' B-2 매뉴얼 수정 팝업 → #chFabStack 4버튼 전부 숨김 · 사진 올리기 버튼과 겹침 0 · 버튼 가운데 클릭 대상 = 사진 올리기',
        allHidden(s2b) && !!ovPhoto && ovPhoto.fabVisibleRects === 0 && ovPhoto.overlapSum === 0 && ovPhoto.centerHitsBtn && ovPhoto.text === '📷 사진 올리기', { s2b, ovPhoto });
      if (w === 390) await shot(page, 'fab_hidden_modal_1226_21_390.png');
      else await shot(page, 'fab_hidden_modal_1226_21_360.png');

      /* 닫으면 복귀 */
      await closePopup(page);
      const s3 = await fabState(page);
      ck(tag + ' B-3 팝업을 닫으면 FAB 복귀 — 짧은 화면이라 ↻·⌂ 만 표시(↑·↓ 숨김)', onlyRefreshHome(s3), s3);

      /* C: PDF 미리보기 팝업 → FAB 숨김 · pdf.js canvas 렌더 · iframe 0 · download 0 */
      await openItem(page, 'm1');
      const dlBeforePdf = page.__dlCount();
      await clickPdfLink(page);
      const gotCanvas = await waitFn(page, () => { const ov = document.getElementById('chManualPreviewOv'); return ov && ov.querySelectorAll('canvas.ch-manual-preview-pdfpage').length >= 1 && !!ov.querySelector('.ch-manual-preview-pdfok'); }, null, 60000);
      await sleep(500);
      const s4 = await fabState(page);
      const c0 = await pdfCanvasInfo(page);
      const dlAfterPdf = page.__dlCount();
      ck(tag + ' C-1 매뉴얼 PDF 미리보기 팝업 → #chFabStack 4버튼 숨김 · pdf.js 페이지별 canvas 실제 픽셀(비백색>0) · iframe 0 · blob iframe 0 · 다운로드 이벤트 0',
        allHidden(s4) && !!gotCanvas && !!c0 && c0.cvs >= 1 && c0.px.every((p) => p.w > 200 && p.h > 200 && p.nonWhite > 0) && c0.px.some((p) => p.nonWhite > 10) && /^PDF \d+쪽 · 앱에서 바로 보기$/.test(c0.status) && c0.boxPages === String(c0.cvs) && c0.iframes === 0 && !c0.blobIframe && !c0.fallback && c0.dlDownload.indexOf('유치부 견학 계획안') === 0 && c0.dlHrefHead === 'blob:' && c0.over && dlAfterPdf === dlBeforePdf,
        { s4, c0: { cvs: c0 && c0.cvs, px: c0 && c0.px, status: c0 && c0.status, iframes: c0 && c0.iframes, fallback: c0 && c0.fallback }, dlBeforePdf, dlAfterPdf });
      await closePreview(page);

      /* D: pdf.worker 실패 → disableWorker:true 자동 재시도 성공 */
      const wrapped = await page.evaluate(() => {
        const lib = window.pdfjsLib;
        if (!lib || typeof lib.getDocument !== 'function') return { ok: false, why: 'no lib' };
        window.__pdfCalls = [];
        const orig = lib.getDocument.bind(lib);
        const wl = Object.create(lib);
        const wrapFn = function (opt) {
          window.__pdfCalls.push({ disableWorker: !!(opt && opt.disableWorker === true), len: opt && opt.data ? opt.data.length : 0 });
          if (window.__pdfCalls.length === 1) return { promise: Promise.reject(new Error('worker failed (test)')) };
          return orig(opt);
        };
        try { Object.defineProperty(wl, 'getDocument', { value: wrapFn, writable: true, configurable: true }); } catch (e) { return { ok: false, why: 'wl:' + e }; }
        try { Object.defineProperty(window, 'pdfjsLib', { value: wl, writable: true, configurable: true }); } catch (e) { return { ok: false, why: String(e) }; }
        return { ok: true };
      });
      const dlBeforeRetry = page.__dlCount();
      await page.evaluate(() => { const a = Array.from(document.querySelectorAll('.ch-manual-popup .ch-manual-file-link')).find((x) => x.textContent.indexOf('유치부 견학 계획안') >= 0); if (a) a.click(); });
      await sleep(150);
      const gotCanvas2 = await waitFn(page, () => { const ov = document.getElementById('chManualPreviewOv'); return ov && ov.querySelectorAll('canvas.ch-manual-preview-pdfpage').length >= 1 && !!ov.querySelector('.ch-manual-preview-pdfok'); }, null, 60000);
      await sleep(400);
      const calls = await page.evaluate(() => window.__pdfCalls || []);
      const s5 = await fabState(page);
      const c1 = await pdfCanvasInfo(page);
      ck(tag + ' D-1 pdf.worker 1회차 실패 → disableWorker:true 새 바이트로 자동 재시도 → canvas 렌더 · 호출 2회(2회차 disableWorker=true) · iframe 0 · 다운로드 이벤트 0',
        wrapped.ok && !!gotCanvas2 && calls.length === 2 && calls[0].disableWorker === false && calls[1].disableWorker === true && calls[0].len > 1000 && calls[1].len === calls[0].len && !!c1 && c1.cvs >= 1 && c1.iframes === 0 && !c1.blobIframe && allHidden(s5) && page.__dlCount() === dlBeforeRetry,
        { wrapped, caught: !!gotCanvas2, calls, c1: c1 && { cvs: c1.cvs, iframes: c1.iframes, status: c1.status }, dl: page.__dlCount() - dlBeforeRetry });
      await closePreview(page);
      await closePopup(page);

      const end0 = await fabState(page);
      const nonLogWrites = await page.evaluate(() => (window.__net || []).filter((x) => x.m !== 'GET' && x.p.indexOf('church_log') !== 0 && !/^church_users\/[^/]+\/lastSeenAt$/.test(x.p)).map((x) => x.m + ' ' + x.p));
      ck(tag + ' D-2 미리보기·팝업 닫은 뒤 목록 복귀: 가로 넘침 0 · 모의 DB 데이터 쓰기 0(자동 church_log·lastSeenAt 제외) · 짧은 화면 ↑↓ 숨김 유지', end0.over && nonLogWrites.length === 0 && onlyRefreshHome(end0), { end0, nonLogWrites });
      await page.close();
    }

    /* E: pdf.js 완전 실패(CDN 차단) → iframe 자동 마운트 0 · 안내 카드 버튼만 · download 0 */
    {
      const page = await openManual(w, h, tag + ' fail', shortData, { blockPdfJs: true });
      await openItem(page, 'm1');
      const dlBeforeFail = page.__dlCount();
      await clickPdfLink(page);
      const gotFb = await waitFn(page, () => !!document.querySelector('#chManualPreviewOv .ch-manual-preview-pdffallback'), null, 25000);
      await sleep(400);
      const s6 = await fabState(page);
      const fb = await page.evaluate(() => {
        const ov = document.getElementById('chManualPreviewOv'); if (!ov) return null;
        const box = ov.querySelector('.ch-manual-preview-pdffallback');
        const retry = box ? box.querySelector('.ch-manual-preview-retry') : null;
        const nw = box ? box.querySelector('.ch-manual-preview-fallback-new') : null;
        const dl = box ? box.querySelector('.ch-manual-preview-fallback-dl') : null;
        const hdl = ov.querySelector('.ch-manual-preview-dl');
        return {
          fallback: !!box, iframes: ov.querySelectorAll('iframe').length, blobIframes: ov.querySelectorAll('iframe[src^="blob:"]').length, canvas: ov.querySelectorAll('canvas.ch-manual-preview-pdfpage').length,
          retryText: retry ? retry.textContent.trim() : '', newHref: nw ? String(nw.getAttribute('href')).slice(0, 5) : '', newTarget: nw ? nw.getAttribute('target') : '', newRel: nw ? nw.getAttribute('rel') : '',
          dlText: dl ? dl.textContent.trim() : '', dlDownload: dl ? dl.getAttribute('download') : '', dlHref: dl ? String(dl.getAttribute('href')).slice(0, 5) : '',
          headerDl: hdl ? hdl.getAttribute('download') : '', msg: (box ? box.textContent : '').trim(), over: document.documentElement.scrollWidth <= innerWidth + 1
        };
      });
      const dlAfterFail = page.__dlCount();
      ck(tag + ' E-1 pdf.js 로드 실패(CDN 차단) → blob iframe 자동 마운트 0 · canvas 0 · 안내 카드 + 다시 시도/새 탭/⬇ 다운로드 버튼만 · 다운로드 이벤트 0 · FAB 숨김',
        !!gotFb && !!fb && fb.fallback && fb.iframes === 0 && fb.blobIframes === 0 && fb.canvas === 0 && fb.retryText === '다시 시도' && fb.newHref === 'blob:' && fb.newTarget === '_blank' && String(fb.newRel).indexOf('noopener') >= 0 && fb.dlText.indexOf('다운로드') >= 0 && fb.dlDownload.indexOf('유치부 견학 계획안') === 0 && fb.dlHref === 'blob:' && fb.headerDl.indexOf('유치부 견학 계획안') === 0 && fb.msg.indexOf('열지 못했어요') >= 0 && fb.over && dlAfterFail === dlBeforeFail && allHidden(s6),
        { gotFb, fb, dlBeforeFail, dlAfterFail, s6 });
      await page.close();
    }

    /* F: 긴 화면(스크롤 가능) → 4버튼 모두 표시 */
    {
      const page = await openManual(w, h, tag + ' long', longData);
      const cards = await waitFn(page, () => document.querySelectorAll('.ch-mitem').length >= 30, null, 8000);
      await sleep(250);
      const s7 = await fabState(page);
      ck(tag + ' F-1 긴 화면(카드 30개, diff ' + s7.scroll.diff + 'px > 24) → ↑·↓·↻·⌂ 4버튼 모두 표시 · ch-fab-noscroll 없음 · 가로 넘침 0',
        !!cards && s7.scroll.diff > 24 && allShown(s7) && !s7.noScrollClass && s7.over, { cards, s7 });
      if (w === 390) await shot(page, 'fab_long_1226_21_390.png');
      await page.close();
    }
  }

  /* 다운로드 폴더에 파일이 하나도 생기지 않았는지(자동 다운로드 0) */
  const dlFiles = fs.readdirSync(dlDir).filter((f) => !f.endsWith('.crdownload'));
  ck('전체: 브라우저 다운로드 이벤트 0건 · 다운로드 폴더 빈 상태', totalDownloads === 0 && dlFiles.length === 0, { totalDownloads, dlFiles });
  ck('전체: 콘솔 에러 0건', report.errors.length === 0, report.errors.slice(0, 5));

  fs.writeFileSync(path.join(OUT, 'report_1226_21.json'), JSON.stringify({ total: report.checks.length, pass: report.checks.filter((x) => x.pass).length, failed: report.bad, consoleErrors: report.errors, shots: report.shots, totalDownloads }, null, 2));
  await browser.close(); srv.close();
  try { fs.rmSync(dlDir, { recursive: true, force: true }); } catch (e) {}
  if (report.errors.length) console.log('CONSOLE ERRORS:\n' + report.errors.map((e) => JSON.stringify(e)).join('\n'));
  if (report.bad.length) { console.log('FAILED ' + report.bad.length + ' / ' + report.checks.length); report.bad.forEach((b) => console.log('FAIL ' + b.name + ' ' + JSON.stringify(b.detail).slice(0, 1000))); process.exit(1); }
  console.log('ALL ' + report.checks.length + ' CHECKS PASSED · console errors ' + report.errors.length + ' · downloads ' + totalDownloads + ' · shots: ' + report.shots.length);
  report.shots.forEach((s) => console.log(s));
})();
