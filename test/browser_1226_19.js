// 1226-19 브라우저 검증 (Chrome 390×844 · 360×640, 로컬 mock DB만 사용 · 운영 DB 쓰기 0)
//  교사 매뉴얼 파일 첨부 = 앱 내부(Firebase RTDB) 저장
//   L: 목록 로드 — 메타(META_PATH)만 읽고 본문(DATA_PATH) GET 0 · 카드 📎 · 레거시 링크 그대로 · 가로 넘침 0
//   D: 기존 Drive 링크 미리보기 모달(iframe /preview) 하위 호환
//   U: 수정 화면 업로드 영역(⬆️ 파일 올리기 · "사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)")
//   I: 큰 PNG 사진 업로드 → Canvas 자동 압축 → 압축 전→후 용량 표시 → 저장(메타/본문 분리 PUT) → 미리보기 모달(<img>) · ⬇ 다운로드(download=원본 이름)
//   P: PDF(안내 카드 + ⬇ 다운로드, blob iframe 자동 마운트 없음 1226-21) · TXT(문서 카드) 첨부 → 저장 → 미리보기·다운로드 버튼
//   B: 2MB 초과 파일 차단 안내(.ch-dialog-ov) · 첨부 안 됨
//   X: 수정 화면에서 내부 파일 삭제 → 저장 → 메타+본문 DELETE · 기존 외부 링크·church_manual_links 그대로
//   · 본문 지연 로드 1회 + 세션 메모리 캐시 재사용(재열람 GET 추가 0) · 콘솔 에러 0 · 가로 넘침 0
//  스크린샷: test/shots/manual_internal_file_1226_19_390.png · manual_internal_preview_1226_19_390.png 등
// usage: node test/browser_1226_19.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const zlib = require('zlib');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots');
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

/* PNG 생성(외부 라이브러리 없이): 부드러운 그라데이션 + 1200×900 잡음 영역 → PNG 약 3.5MB, JPEG 압축 시 크게 줄어든다 */
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(t, d) {
  const l = Buffer.alloc(4); l.writeUInt32BE(d.length);
  const tb = Buffer.from(t, 'ascii');
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([tb, d])));
  return Buffer.concat([l, tb, d, c]);
}
function makePng(file, w, h, x0, x1, y0, y1) {
  const rowLen = 1 + w * 3, raw = Buffer.alloc(rowLen * h);
  let s = 88172645463325252n;
  const rnd = () => { s ^= s << 13n; s &= 0xffffffffffffffffn; s ^= s >> 7n; s ^= s << 17n; s &= 0xffffffffffffffffn; return Number(s & 255n); };
  for (let y = 0; y < h; y++) {
    const o = y * rowLen;
    for (let x = 0; x < w; x++) {
      let r = (x * 255 / w) | 0, g = (y * 255 / h) | 0, b = ((x + y) * 255 / (w + h)) | 0;
      if (x >= x0 && x < x1 && y >= y0 && y < y1) { r = rnd(); g = rnd(); b = rnd(); }
      raw[o + 1 + x * 3] = r; raw[o + 2 + x * 3] = g; raw[o + 3 + x * 3] = b;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })), pngChunk('IEND', Buffer.alloc(0))]);
  fs.writeFileSync(file, png);
  return png.length;
}

const DID = '1AbCdEfGhIjKlMnOpQrStUvWxYz01234';
const DURL = 'https://drive.google.com/file/d/' + DID + '/view';
const OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', permAdmin: true, perms: { elem: 'edit', kinder: 'edit', mid: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit', manual: 'edit', members: 'edit' }, createdAt: 1 };
const DATA = {
  church_users: { u_owner: OWNER }, church_classes: {}, church_teachers: {},
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {}, church_log: {},
  church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin' }, church_pending: {}, church_sharefmt: {},
  church_manual_cats: { worship: { id: 'worship', name: '예배·출석', order: 1 }, etc: { id: 'etc', name: '기타', order: 9 } },
  church_manual_drive: {},
  church_manual_files_meta: {},
  church_manual_files_data: {},
  church_manual_links: { l1: { id: 'l1', title: '옛 공과 링크', url: DURL, div: 'common', order: 1, updatedAt: 900 } },
  church_manual: {
    m1: { id: 'm1', title: '입학식 안내', body: '입학식 준비 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 1, updatedAt: 1000, updatedBy: '최성영',
      attachments: [{ title: '입학식 PPT', url: DURL }, { title: '외부 계획서', url: 'https://example.com/plan.pdf' }] },
    m2: { id: 'm2', title: '업로드할 기준', body: '파일 첨부 시험용 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 2, updatedAt: 1001, updatedBy: '최성영', attachments: [] }
  }
};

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
    else if (m === 'POST') body = JSON.parse(opt.body || 'null');
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)), clone: () => null });
  };
  window.__db = db;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA_CHROME = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ch1226_19_'));
  const pngPath = path.join(tmp, '표지.png');
  const pngSize = makePng(pngPath, 1800, 1350, 100, 1300, 100, 1000);
  const pdfPath = path.join(tmp, '계획안.pdf');
  fs.writeFileSync(pdfPath, '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
  const txtPath = path.join(tmp, '안내문.txt');
  fs.writeFileSync(txtPath, '교회학교 안내문입니다. 파일 첨부 시험용 문서입니다.\n', 'utf8');
  const bigPath = path.join(tmp, 'too_big.pdf');
  fs.writeFileSync(bigPath, Buffer.alloc(2 * 1024 * 1024 + 64, 0x61));

  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { checks: [], errors: [], shots: [], bad: [], pngSize };
  const ck = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail: pass ? undefined : detail }); if (!pass) report.bad.push({ name, detail }); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); report.shots.push(p); return p; };
  const watch = (page, tag) => {
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) report.errors.push({ tag, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기' && m !== '교회학교 회계 접근 권한 없음') report.errors.push({ tag, kind: 'pageerror', text: m.slice(0, 300) }); });
  };
  const seedDeep = (u) => {
    try { localStorage.clear(); } catch (e) {}
    try { localStorage.setItem('ch_push_intro_v3_' + u.key, '1'); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };
  const openManual = async (w, h, tag) => {
    const page = await browser.newPage();
    watch(page, tag);
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setUserAgent(UA_CHROME);
    await page.setRequestInterception(true);
    page.on('request', (req) => { try { const u = req.url(); if (u.indexOf(base) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) req.continue(); else req.abort(); } catch (e) {} });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {} });
    await page.evaluateOnNewDocument(seedDeep, JSON.parse(JSON.stringify(OWNER)));
    await page.goto(base + '?tab=manual', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1800);
    return page;
  };
  const waitFn = async (page, fn, arg, timeout) => {
    const end = Date.now() + (timeout || 8000);
    while (Date.now() < end) {
      const v = await page.evaluate(fn, arg).catch(() => null);
      if (v) return v;
      await sleep(150);
    }
    return null;
  };
  const over = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const chooseFile = async (page, selector, filePath) => {
    const [fc] = await Promise.all([page.waitForFileChooser({ timeout: 6000 }), page.click(selector)]);
    await fc.accept([filePath]);
  };
  const openItem = async (page, id) => {
    await page.evaluate((id) => { const c = document.querySelector('.ch-mitem[data-id="' + id + '"] .ch-mitem-hd'); if (c) c.click(); }, id);
    await waitFn(page, () => !!document.querySelector('.ch-manual-popup'), null, 3000);
  };
  const openEdit = async (page) => {
    await page.click('.ch-manual-popup .ch-mitem-edit');
    await waitFn(page, () => !!document.querySelector('.ch-manual-form'), null, 3000);
  };
  const saveEdit = async (page) => {
    await page.click('.ch-manual-form .ch-manual-save');
    await waitFn(page, () => !document.querySelector('.ch-manual-popup-back') && document.querySelectorAll('.ch-mitem').length >= 2, null, 6000);
    await sleep(250);
  };
  const closePopup = async (page) => {
    await page.evaluate(() => { const x = document.querySelector('.ch-manual-popup-x'); if (x) x.click(); });
    await sleep(200);
  };
  const waitRow = (page, name, timeout) => waitFn(page, (name) => Array.from(document.querySelectorAll('.ch-manual-form .ch-manual-file-link')).some((a) => a.textContent.indexOf(name) >= 0), name, timeout || 25000);
  const dataGets = (page) => page.evaluate(() => window.__net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_data') === 0).length);

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    const page = await openManual(w, h, tag);

    /* L: 목록 로드 */
    const s0 = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.ch-mitem')).map((c) => ({ id: c.getAttribute('data-id'), att: !!c.querySelector('.ch-mitem-attmark') }));
      const net = window.__net || [];
      return {
        n: cards.length,
        m1att: !!(cards.find((c) => c.id === 'm1') || {}).att,
        m2att: !!(cards.find((c) => c.id === 'm2') || {}).att,
        dataGets: net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_data') === 0).length,
        metaGets: net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_meta') === 0).length,
        links: !!document.querySelector('.ch-manual-links .ch-manual-link'),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' L-1 목록 로드: 카드 2개 · 메타만 GET(본문 GET 0) · 📎 표시 · 레거시 링크 그대로 · 가로 넘침 0', s0.n === 2 && s0.m1att && !s0.m2att && s0.dataGets === 0 && s0.metaGets >= 1 && s0.links && s0.over, s0);

    /* D: 기존 Drive 링크 미리보기 하위 호환 */
    await openItem(page, 'm1');
    const dPre = await page.evaluate(() => {
      const p = document.querySelector('.ch-manual-popup');
      const ls = Array.from(p.querySelectorAll('.ch-manual-atts .ch-manual-link'));
      const ext = ls.find((a) => a.textContent.indexOf('외부 계획서') >= 0);
      return { n: ls.length, prev: !!p.querySelector('.ch-manual-preview-link'), extTarget: ext && ext.getAttribute('target'), extRel: ext && ext.getAttribute('rel'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' D-1 기존 첨부(Drive 링크 2개·외부 링크): 미리보기 버튼·외부 링크 새 탭 그대로 · 넘침 0', dPre.n === 2 && dPre.prev && dPre.extTarget === '_blank' && dPre.extRel.indexOf('noopener') >= 0 && dPre.over, dPre);
    await page.click('.ch-manual-popup .ch-manual-preview-link');
    await waitFn(page, () => !!document.querySelector('#chManualPreviewOv .ch-manual-preview-frame'), null, 3000);
    const dOv = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv');
      if (!ov) return null;
      const fr = ov.querySelector('.ch-manual-preview-frame');
      const nw = ov.querySelector('.ch-manual-preview-new');
      return { src: fr && fr.getAttribute('src'), newHref: nw && nw.getAttribute('href'), x: !!ov.querySelector('.ch-manual-preview-x'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' D-2 Drive 링크 클릭 → 기존 미리보기 모달(iframe drive /preview · 새 탭 · ✕) 그대로', !!dOv && dOv.src === 'https://drive.google.com/file/d/' + DID + '/preview' && dOv.newHref === DURL && dOv.x && dOv.over, dOv);
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(200);
    await closePopup(page);

    /* U: 업로드 영역 */
    await openItem(page, 'm2');
    await openEdit(page);
    const u0 = await page.evaluate(() => {
      const f = document.querySelector('.ch-manual-form');
      const a = f.querySelector('.ch-manual-atts-edit');
      return {
        btn: !!a.querySelector('.ch-manual-upload-btn'),
        btnText: (a.querySelector('.ch-manual-upload-btn') || {}).textContent,
        hint: (a.querySelector('.ch-manual-upload-hint') || {}).textContent,
        folder: !!a.querySelector('.ch-manual-folder-link'),
        rows: a.querySelectorAll('.ch-manual-linkrow').length,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' U-1 수정 화면 업로드 영역: ⬆️ 파일 올리기 · "사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)" · 첨부 폴더 링크 · 넘침 0', u0.btn && u0.hint === '사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)' && u0.folder && u0.rows === 0 && u0.over, u0);

    /* I: PNG 사진 업로드 → 자동 압축 → 저장 */
    await chooseFile(page, '.ch-manual-form .ch-manual-upload-btn', pngPath);
    const gotImgRow = await waitRow(page, '표지.png', 30000);
    const up1 = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.ch-manual-form .ch-manual-file-link'));
      const row = rows.find((a) => a.textContent.indexOf('표지.png') >= 0);
      const msg = document.querySelector('.ch-manual-msg');
      const net = window.__net || [];
      const mm = (x) => x.p.indexOf('church_manual') === 0;
      return { row: row ? row.textContent : '', size: row && row.querySelector('.ch-manual-file-size') ? row.querySelector('.ch-manual-file-size').textContent : '', msg: msg ? msg.textContent : '', writes: net.filter((x) => x.m !== 'GET' && mm(x)).length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' I-1 큰 PNG 사진 업로드 → Canvas 자동 압축 · 압축 전→후 용량 표시(…→…) · 저장 전 DB 쓰기 0 · 넘침 0',
      !!gotImgRow && /→/.test(up1.size) && /MB → /.test(up1.size) && up1.msg.indexOf('사진 자동 압축') >= 0 && up1.msg.indexOf('저장을 누르면 반영됩니다') >= 0 && up1.writes === 0 && up1.over, up1);
    if (w === 390) await shot(page, 'manual_internal_file_1226_19_390.png');
    else await shot(page, 'manual_internal_file_1226_19_360.png');

    await saveEdit(page);
    const sv1 = await page.evaluate(() => {
      const m2 = window.__db.church_manual.m2;
      const att = (m2.attachments || []).find((a) => a.title === '표지.png');
      const fid = att && att.fileId;
      const meta = fid ? window.__db.church_manual_files_meta[fid] : null;
      const data = fid ? window.__db.church_manual_files_data[fid] : null;
      const puts = (window.__net || []).filter((x) => x.m === 'PUT').map((x) => x.p);
      return { att: att || null, fid: fid || '', meta: meta || null, dataLen: data ? (data.data || '').length : 0, dataMime: data ? data.mime : '', puts, attCount: (m2.attachments || []).length };
    });
    const MAXF = 2 * 1024 * 1024;
    ck(tag + ' I-2 저장 → 항목 attachments {kind:file,fileId} · 메타(name·mime=image/jpeg·size·origSize·compressed=true·div·updatedAt·updatedBy) · 본문 base64 · 메타→본문→항목 순서로 PUT',
      !!sv1.fid && sv1.att.kind === 'file' && sv1.attCount === 1 && !!sv1.meta && sv1.meta.name === '표지.png' && sv1.meta.mime === 'image/jpeg' && sv1.meta.compressed === true && sv1.meta.origSize > 1024 * 1024 && sv1.meta.size <= MAXF && sv1.meta.size < sv1.meta.origSize && sv1.meta.div === 'common' && !!sv1.meta.updatedBy && sv1.dataLen > 1000 && sv1.dataMime === 'image/jpeg' &&
      sv1.puts.indexOf('church_manual_files_meta/' + sv1.fid) >= 0 && sv1.puts.indexOf('church_manual_files_data/' + sv1.fid) >= 0 && sv1.puts.indexOf('church_manual/m2') > sv1.puts.indexOf('church_manual_files_data/' + sv1.fid),
      sv1);

    /* I-3: 내부 파일 미리보기 모달 */
    await openItem(page, 'm2');
    const rowInfo = await page.evaluate(() => {
      const p = document.querySelector('.ch-manual-popup');
      const a = p.querySelector('.ch-manual-atts .ch-manual-file-link');
      return { text: a ? a.textContent : '', fid: a ? a.getAttribute('data-file-id') : '', hasAtts: !!p.querySelector('.ch-manual-atts') };
    });
    ck(tag + ' I-3 항목 팝업 첨부 목록: 내부 파일 링크(📎 표지.png · 크기) 그대로 표시', rowInfo.hasAtts && rowInfo.text.indexOf('표지.png') >= 0 && rowInfo.text.indexOf('→') >= 0 && rowInfo.fid === sv1.fid, rowInfo);
    const g0 = await dataGets(page);
    await page.click('.ch-manual-popup .ch-manual-atts .ch-manual-file-link');
    await waitFn(page, () => !!document.querySelector('#chManualPreviewOv .ch-manual-preview-img'), null, 5000);
    await sleep(400);
    const pv1 = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv');
      if (!ov) return null;
      const im = ov.querySelector('.ch-manual-preview-img');
      const dl = ov.querySelector('.ch-manual-preview-dl');
      const sz = ov.querySelector('.ch-manual-preview-size');
      const r = ov.querySelector('.ch-manual-preview').getBoundingClientRect();
      return {
        hasImg: !!im, srcHead: im ? String(im.getAttribute('src')).slice(0, 30) : '', natW: im ? im.naturalWidth : 0, natH: im ? im.naturalHeight : 0, complete: im ? im.complete : false,
        dlDownload: dl ? dl.getAttribute('download') : '', dlHref: dl ? String(dl.getAttribute('href')).slice(0, 12) : '', size: sz ? sz.textContent : '',
        x: !!ov.querySelector('.ch-manual-preview-x'), mw: Math.round(r.width), mh: Math.round(r.height), vw: innerWidth, vh: innerHeight, over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' I-4 파일 클릭 → 본문 1건 지연 GET → 미리보기 모달 <img data:image/jpeg;base64> · 긴 변 ≤1600px 로 압축 · ⬇ 다운로드(download=표지.png · blob:) · 크기 표시 · 화면 안에 꽉 참 · 넘침 0',
      (await dataGets(page)) === g0 + 1 && !!pv1 && pv1.hasImg && pv1.srcHead.indexOf('data:image/jpeg;base64,') === 0 && pv1.complete && Math.max(pv1.natW, pv1.natH) <= 1600 && Math.max(pv1.natW, pv1.natH) >= 800 && pv1.dlDownload === '표지.png' && pv1.dlHref.indexOf('blob:') === 0 && pv1.size.length > 0 && pv1.x && pv1.over && pv1.mw <= pv1.vw && pv1.mh <= pv1.vh,
      { pv1, g0, g1: await dataGets(page) });
    if (w === 390) await shot(page, 'manual_internal_preview_1226_19_390.png');
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(250);
    const g1 = await dataGets(page);
    await page.click('.ch-manual-popup .ch-manual-atts .ch-manual-file-link');
    await waitFn(page, () => !!document.querySelector('#chManualPreviewOv .ch-manual-preview-img'), null, 4000);
    ck(tag + ' I-5 같은 파일 다시 열기 → 세션 메모리 캐시 재사용(본문 GET 추가 0) · 미리보기 다시 열림', (await dataGets(page)) === g1 && await page.evaluate(() => !!document.getElementById('chManualPreviewOv')), { g1, g2: await dataGets(page) });
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(200);

    /* P: PDF·TXT 첨부 → 저장 → 미리보기·다운로드 */
    await openEdit(page);
    await chooseFile(page, '.ch-manual-form .ch-manual-upload-btn', pdfPath);
    const gotPdf = await waitRow(page, '계획안.pdf', 10000);
    await sleep(200);
    await chooseFile(page, '.ch-manual-form .ch-manual-upload-btn', txtPath);
    const gotTxt = await waitRow(page, '안내문.txt', 10000);
    ck(tag + ' P-1 PDF·TXT 첨부: 일반 파일은 원본 그대로(pending 3개) · 압축 안 함', !!gotPdf && !!gotTxt && await page.evaluate(() => document.querySelectorAll('.ch-manual-form .ch-manual-file-link').length === 3), { gotPdf, gotTxt });
    await saveEdit(page);
    const sv2 = await page.evaluate(() => {
      const m2 = window.__db.church_manual.m2;
      const pdf = (m2.attachments || []).find((a) => a.title === '계획안.pdf');
      const txt = (m2.attachments || []).find((a) => a.title === '안내문.txt');
      const pm = pdf ? window.__db.church_manual_files_meta[pdf.fileId] : null;
      const tm = txt ? window.__db.church_manual_files_meta[txt.fileId] : null;
      return { atts: m2.attachments, pdfFid: pdf && pdf.fileId, txtFid: txt && txt.fileId, pm, tm, pdfData: pdf ? (window.__db.church_manual_files_data[pdf.fileId] || {}).mime : '', txtData: txt ? (window.__db.church_manual_files_data[txt.fileId] || {}).mime : '' };
    });
    ck(tag + ' P-2 저장: PDF(mime application/pdf · compressed=false) · TXT(text/plain) 메타+본문 저장', sv2.atts.length === 3 && !!sv2.pdfFid && !!sv2.txtFid && sv2.pm && sv2.pm.mime === 'application/pdf' && sv2.pm.compressed === false && sv2.pdfData === 'application/pdf' && sv2.tm && sv2.tm.mime === 'text/plain' && sv2.txtData === 'text/plain', sv2);

    await openItem(page, 'm2');
    await page.evaluate(() => { const a = Array.from(document.querySelectorAll('.ch-manual-popup .ch-manual-file-link')).find((x) => x.textContent.indexOf('계획안.pdf') >= 0); if (a) a.click(); });
    await waitFn(page, () => !!document.querySelector('#chManualPreviewOv .ch-manual-preview-pdffallback'), null, 15000);
    const pvPdf = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv');
      if (!ov) return null;
      const box = ov.querySelector('.ch-manual-preview-pdffallback');
      const fr = ov.querySelector('iframe');
      const dl = ov.querySelector('.ch-manual-preview-dl');
      const fdl = box ? box.querySelector('.ch-manual-preview-fallback-dl') : null;
      const fnew = box ? box.querySelector('.ch-manual-preview-fallback-new') : null;
      const retry = box ? box.querySelector('.ch-manual-preview-retry') : null;
      return { src: fr ? String(fr.getAttribute('src')).slice(0, 8) : '', fallback: !!box, retry: !!retry, fnewHref: fnew ? String(fnew.getAttribute('href')).slice(0, 8) : '', fdlDownload: fdl ? fdl.getAttribute('download') : '', dlDownload: dl ? dl.getAttribute('download') : '', dlHref: dl ? String(dl.getAttribute('href')).slice(0, 8) : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' P-3 PDF 미리보기 모달(1226-21 기준 갱신): pdf.js CDN 차단 시 blob iframe 자동 마운트 0 · 다시 시도/새 탭/⬇ 다운로드 안내 카드 · ⬇ 다운로드(download=계획안.pdf) 항상 있음 · 넘침 0', !!pvPdf && pvPdf.fallback && pvPdf.src === '' && pvPdf.retry && pvPdf.fnewHref === 'blob:htt' && pvPdf.fdlDownload === '계획안.pdf' && pvPdf.dlDownload === '계획안.pdf' && pvPdf.dlHref === 'blob:htt' && pvPdf.over, pvPdf);
    if (w === 390) await shot(page, 'manual_internal_pdf_1226_19_390.png');
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(200);

    await page.evaluate(() => { const a = Array.from(document.querySelectorAll('.ch-manual-popup .ch-manual-file-link')).find((x) => x.textContent.indexOf('안내문.txt') >= 0); if (a) a.click(); });
    await waitFn(page, () => !!document.querySelector('#chManualPreviewOv .ch-manual-preview-doc'), null, 5000);
    const pvDoc = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv');
      if (!ov) return null;
      const big = ov.querySelector('.ch-manual-preview-bigdl');
      const dl = ov.querySelector('.ch-manual-preview-dl');
      return { name: (ov.querySelector('.ch-manual-preview-docname') || {}).textContent, noImg: !ov.querySelector('.ch-manual-preview-img'), noFrame: !ov.querySelector('iframe'), bigDownload: big ? big.getAttribute('download') : '', bigHref: big ? String(big.getAttribute('href')).slice(0, 8) : '', dl: dl ? dl.getAttribute('download') : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' P-4 TXT 문서: 문서 카드 모달(이름·크기) + 큰 ⬇ 다운로드(download=안내문.txt) · 헤더 ⬇ 다운로드 · 넘침 0', !!pvDoc && pvDoc.name === '안내문.txt' && pvDoc.noImg && pvDoc.noFrame && pvDoc.bigDownload === '안내문.txt' && pvDoc.bigHref === 'blob:htt' && pvDoc.dl === '안내문.txt' && pvDoc.over, pvDoc);
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(200);

    /* B: 2MB 초과 차단 */
    await openEdit(page);
    const b0 = await page.evaluate(() => ({ rows: document.querySelectorAll('.ch-manual-form .ch-manual-linkrow').length, metas: Object.keys(window.__db.church_manual_files_meta).length }));
    await chooseFile(page, '.ch-manual-form .ch-manual-upload-btn', bigPath);
    await waitFn(page, () => !!document.querySelector('.ch-dialog-ov'), null, 6000);
    const dlg = await page.evaluate(() => { const d = document.querySelector('.ch-dialog-ov'); return d ? { text: d.textContent, role: d.getAttribute('role') } : null; });
    ck(tag + ' B-1 2MB 초과 PDF 업로드 → 차단 안내 팝업("파일이 너무 커요(최대 2MB). 큰 파일은 외부 링크로 추가해 주세요.")', !!dlg && dlg.role === 'alertdialog' && dlg.text.indexOf('파일이 너무 커요(최대 2MB)') >= 0 && dlg.text.indexOf('큰 파일은 외부 링크로 추가해 주세요') >= 0, dlg);
    await page.evaluate(() => { const b = document.querySelector('.ch-dialog-ov .ch-btn'); if (b) b.click(); });
    await waitFn(page, () => !document.querySelector('.ch-dialog-ov'), null, 3000);
    const b1 = await page.evaluate(() => ({ rows: document.querySelectorAll('.ch-manual-form .ch-manual-linkrow').length, metas: Object.keys(window.__db.church_manual_files_meta).length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck(tag + ' B-2 확인 누르면 팝업 닫힘 · 첨부 목록·메타 변화 없음 · 넘침 0', b1.rows === b0.rows && b1.metas === b0.metas && b1.over, { b0, b1 });

    /* X: 내부 파일 삭제 → 메타+본문 DELETE · 외부 링크 보존 */
    const pdfFid = sv2.pdfFid;
    await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.ch-manual-form .ch-manual-linkrow'));
      const r = rows.find((x) => x.textContent.indexOf('계획안.pdf') >= 0);
      const b = r && r.querySelector('.ch-manual-att-del'); if (b) b.click();
    });
    await sleep(200);
    await saveEdit(page);
    const del1 = await page.evaluate((fid, DURL) => {
      const m2 = window.__db.church_manual.m2;
      const dels = (window.__net || []).filter((x) => x.m === 'DELETE').map((x) => x.p);
      return {
        atts: (m2.attachments || []).map((a) => a.title || a.url),
        metaGone: !window.__db.church_manual_files_meta[fid],
        dataGone: !window.__db.church_manual_files_data[fid],
        delMeta: dels.indexOf('church_manual_files_meta/' + fid) >= 0,
        delData: dels.indexOf('church_manual_files_data/' + fid) >= 0,
        linkDels: dels.filter((p) => p.indexOf('church_manual_links') === 0).length,
        linksOk: !!window.__db.church_manual_links.l1,
        m1Ok: window.__db.church_manual.m1.attachments.length === 2 && window.__db.church_manual.m1.attachments[0].url === DURL,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    }, pdfFid, DURL);
    ck(tag + ' X-1 수정 화면에서 PDF 삭제 → 저장 때 메타+본문 함께 DELETE · 항목에서 제외 · 외부 링크(church_manual_links·m1 Drive 첨부) 그대로 · 넘침 0',
      del1.atts.indexOf('계획안.pdf') < 0 && del1.atts.indexOf('표지.png') >= 0 && del1.atts.indexOf('안내문.txt') >= 0 && del1.metaGone && del1.dataGone && del1.delMeta && del1.delData && del1.linkDels === 0 && del1.linksOk && del1.m1Ok && del1.over, del1);

    const sEnd = await page.evaluate(() => ({ cards: document.querySelectorAll('.ch-mitem').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck(tag + ' X-2 삭제 후 목록 정상(카드 2개) · 가로 넘침 0', sEnd.cards === 2 && sEnd.over, sEnd);

    await page.close();
  }

  fs.writeFileSync(path.join(OUT, 'report_1226_19.json'), JSON.stringify({ total: report.checks.length, pass: report.checks.filter((x) => x.pass).length, failed: report.bad, consoleErrors: report.errors, shots: report.shots, pngSize }, null, 2));
  await browser.close(); srv.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  if (report.errors.length) console.log('CONSOLE ERRORS:\n' + report.errors.map((e) => JSON.stringify(e)).join('\n'));
  if (report.bad.length) { console.log('FAILED ' + report.bad.length + ' / ' + report.checks.length); report.bad.forEach((b) => console.log('FAIL ' + b.name + ' ' + JSON.stringify(b.detail).slice(0, 600))); process.exit(1); }
  console.log('ALL ' + report.checks.length + ' CHECKS PASSED · console errors 0 · png ' + pngSize + 'B · shots: ' + report.shots.length);
  report.shots.forEach((s) => console.log(s));
})();
