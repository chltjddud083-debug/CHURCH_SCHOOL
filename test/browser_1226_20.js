// 1226-20 브라우저 검증 (Chrome 390×844 · 360×640, 로컬 mock DB만 사용 · 운영 DB 쓰기 0)
//  교사 매뉴얼: 다중 업로드 · 📷 사진 올리기 · 썸네일 · 저장 전 pending 미리보기 · 모바일 PDF pdf.js canvas · 텍스트 미리보기
//   B: 파일/사진 버튼 한 줄 배치(360·390) · 파일 버튼 multiple(accept 없음) · 사진 버튼 image/*·multiple
//   M: 사진 2장 + 실제 유치부 견학 계획안 PDF(35KB) 3개 동시 선택 → 순차 큐(1/3→2/3→3/3) → pending 3건 · 사진 압축 전→후 · 즉시 썸네일
//   P: 저장 전 pending 사진 미리보기 — DB 본문 GET 0 · 저장 전 배지 · ⬇ 다운로드
//   S: 저장 → 메타/본문/항목 순서 PUT(6+1) · 사진 meta compressed · PDF mime
//   R: 모바일 PDF 미리보기 — pdf.js CDN(허용) → 페이지별 canvas 실제 픽셀 렌더 · iframe 없음 · 새 탭/다운로드 · PDF 미리보기 스크린샷
//   I: 저장 후 사진 미리보기(본문 1건 지연 GET) · 캐시 썸네일 부착 · 텍스트(UTF-8) 미리보기
//   · 콘솔 에러 0 · 가로 넘침 0
//  스크린샷: test/shots/manual_multi_upload_1226_20_390.png · manual_pdf_preview_1226_20_390.png (390 대표)
// usage: node test/browser_1226_20.js [rootDir] [outDir] [realPdfPath]
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const zlib = require('zlib');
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
function makePng(file, w, h, x0, x1, y0, y1, seed0) {
  const rowLen = 1 + w * 3, raw = Buffer.alloc(rowLen * h);
  let s = BigInt(seed0 || 88172645463325252n);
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
const TXT_KO = '교회학교 안내문입니다. 이번 주 견학 준비물과 일정을 확인해 주세요.\n둘째 줄: 오전 9시 20분까지 등원';
const TXT_B64 = Buffer.from(TXT_KO, 'utf8').toString('base64');
const DATA = {
  church_users: { u_owner: OWNER }, church_classes: {}, church_teachers: {},
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {}, church_log: {},
  church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin' }, church_pending: {}, church_sharefmt: {},
  church_manual_cats: { worship: { id: 'worship', name: '예배·출석', order: 1 }, etc: { id: 'etc', name: '기타', order: 9 } },
  church_manual_files_meta: {
    ftxt20: { id: 'ftxt20', name: '안내문.txt', mime: 'text/plain', size: Buffer.byteLength(TXT_KO, 'utf8'), origSize: Buffer.byteLength(TXT_KO, 'utf8'), compressed: false, div: 'common', updatedAt: 1000, updatedBy: '최성영' }
  },
  church_manual_files_data: {
    ftxt20: { id: 'ftxt20', name: '안내문.txt', mime: 'text/plain', size: Buffer.byteLength(TXT_KO, 'utf8'), data: TXT_B64 }
  },
  church_manual_links: { l1: { id: 'l1', title: '옛 공과 링크', url: DURL, div: 'common', order: 1, updatedAt: 900 } },
  church_manual: {
    m1: { id: 'm1', title: '입학식 안내', body: '입학식 준비 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 1, updatedAt: 1000, updatedBy: '최성영',
      attachments: [{ title: '입학식 PPT', url: DURL }, { title: '외부 계획서', url: 'https://example.com/plan.pdf' }] },
    m2: { id: 'm2', title: '업로드할 기준', body: '파일 첨부 시험용 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 2, updatedAt: 1001, updatedBy: '최성영', attachments: [] },
    m3: { id: 'm3', title: '텍스트 미리보기', body: '안내문 첨부 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 3, updatedAt: 1002, updatedBy: '최성영',
      attachments: [{ kind: 'file', fileId: 'ftxt20', title: '안내문.txt' }] }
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
  if (!fs.existsSync(REAL_PDF)) { console.error('실제 PDF 없음: ' + REAL_PDF); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ch1226_20_'));
  const pngPath1 = path.join(tmp, '유치부 활동사진1.png');
  const pngPath2 = path.join(tmp, '유치부 활동사진2.png');
  const pngSize1 = makePng(pngPath1, 1800, 1350, 100, 1300, 100, 1000, 88172645463325252n);
  const pngSize2 = makePng(pngPath2, 1500, 1100, 80, 1100, 80, 800, 12345678901234567n);
  const pdfSize = fs.statSync(REAL_PDF).size;

  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { checks: [], errors: [], shots: [], bad: [], pngSize1, pngSize2, pdfSize };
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
    page.on('request', (req) => {
      try {
        const u = req.url();
        if (u.indexOf(base) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0 || u.indexOf('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/') === 0) req.continue();
        else req.abort();
      } catch (e) {}
    });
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
  const dataGets = (page) => page.evaluate(() => window.__net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_data') === 0).length);
  const writes = (page) => page.evaluate(() => window.__net.filter((x) => x.m !== 'GET' && x.p.indexOf('church_log') !== 0).length);
  const openItem = async (page, id) => {
    await page.evaluate((id) => { const c = document.querySelector('.ch-mitem[data-id="' + id + '"] .ch-mitem-hd'); if (c) c.click(); }, id);
    await waitFn(page, () => !!document.querySelector('.ch-manual-popup'), null, 3000);
  };
  const openEdit = async (page) => {
    await page.click('.ch-manual-popup .ch-mitem-edit');
    await waitFn(page, () => !!document.querySelector('.ch-manual-form'), null, 3000);
  };
  const closePopup = async (page) => {
    await page.evaluate(() => { const x = document.querySelector('.ch-manual-popup-x'); if (x) x.click(); });
    await sleep(180);
  };
  const saveEdit = async (page) => {
    await page.click('.ch-manual-form .ch-manual-save');
    await waitFn(page, () => !document.querySelector('.ch-manual-popup-back') && document.querySelectorAll('.ch-mitem').length >= 3, null, 8000);
    await sleep(250);
  };
  const clickFileLink = async (page, where, name) => {
    await page.evaluate((where, name) => {
      const root = document.querySelector(where);
      const a = Array.from((root || document).querySelectorAll('.ch-manual-file-link')).find((x) => x.textContent.indexOf(name) >= 0);
      if (a) a.click();
    }, where, name);
  };

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    const page = await openManual(w, h, tag);

    /* L: 목록 로드 — 본문 자동 GET 없음 */
    const l0 = await page.evaluate(() => ({
      cards: document.querySelectorAll('.ch-mitem').length,
      dataGets: window.__net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_data') === 0).length,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    ck(tag + ' L-1 목록 로드: 카드 3개 · 본문 자동 GET 0 · 가로 넘침 0', l0.cards === 3 && l0.dataGets === 0 && l0.over, l0);

    /* B: 수정 화면 두 버튼 한 줄 배치 */
    await openItem(page, 'm2');
    await openEdit(page);
    const b0 = await page.evaluate(() => {
      const f = document.querySelector('.ch-manual-form');
      const row = f.querySelector('.ch-manual-upload-row');
      const ub = f.querySelector('.ch-manual-upload-btn'), pb = f.querySelector('.ch-manual-photo-btn');
      const rr = row ? row.getBoundingClientRect() : null;
      const ur = ub ? ub.getBoundingClientRect() : null, pr = pb ? pb.getBoundingClientRect() : null;
      return {
        hasFile: !!ub, hasPhoto: !!pb, fileText: ub && ub.textContent.trim(), photoText: pb && pb.textContent.trim(),
        photoPrimary: pb && pb.classList.contains('primary'),
        sameLine: !!ur && !!pr && Math.abs(ur.top - pr.top) <= 1 && ur.right <= pr.left + 1 && Math.abs(ur.height - pr.height) <= 1,
        rowFits: !!rr && rr.left >= 0 && rr.right <= innerWidth + 1 && row.scrollWidth <= row.clientWidth + 1,
        hint: (f.querySelector('.ch-manual-upload-hint') || {}).textContent,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' B-1 업로드 버튼 한 줄: ⬆️ 파일 올리기 + 📷 사진 올리기(차분한 기본 버튼) · 같은 높이·나란히 · 행 넘침 0', b0.hasFile && b0.hasPhoto && b0.fileText === '⬆️ 파일 올리기' && b0.photoText === '📷 사진 올리기' && !b0.photoPrimary && b0.sameLine && b0.rowFits && b0.over, b0);

    /* input 속성 확인 (파일=multiple·accept 없음 / 사진=multiple·image/*) */
    const attr = { file: null, photo: null };
    for (const kind of ['file', 'photo']) {
      const clicked = await page.evaluate((kind) => {
        const f = document.querySelector('.ch-manual-form');
        const b = f.querySelector(kind === 'photo' ? '.ch-manual-photo-btn' : '.ch-manual-upload-btn');
        let info = null; let inp = null;
        const orig = HTMLInputElement.prototype.click;
        HTMLInputElement.prototype.click = function () { if (this.type === 'file') { info = { multiple: this.multiple === true, accept: this.getAttribute('accept'), pick: this.getAttribute('data-pick'), cls: this.className }; } };
        try { b.click(); } catch (e) {}
        HTMLInputElement.prototype.click = orig;
        inp = document.querySelector(kind === 'photo' ? '.ch-manual-photo-input' : '.ch-manual-upload-input');
        if (inp && inp.parentNode) inp.parentNode.removeChild(inp);
        return info;
      }, kind);
      attr[kind] = clicked;
    }
    ck(tag + ' B-2 파일 선택 input: 파일 버튼 multiple=true·accept 없음 · 사진 버튼 multiple=true·accept=image/*', !!attr.file && attr.file.multiple && attr.file.accept === null && !!attr.photo && attr.photo.multiple && attr.photo.accept === 'image/*', attr);

    /* M: 사진 2장 + 실제 PDF 3개 동시 선택 → 순차 큐 */
    await page.evaluate(() => {
      window.__seenProgress = [];
      window.__progMo = new MutationObserver((muts) => {
        muts.forEach((mu) => Array.from(mu.addedNodes || []).forEach((n) => {
          if (n && n.nodeType === 1) {
            const t = n.classList && n.classList.contains('ch-manual-upload-t') ? n : (n.querySelector ? n.querySelector('.ch-manual-upload-t') : null);
            if (t && t.textContent && window.__seenProgress.indexOf(t.textContent) < 0) window.__seenProgress.push(t.textContent);
          }
        }));
      });
      const ab = document.querySelector('.ch-manual-form .ch-manual-atts-edit');
      if (ab) window.__progMo.observe(ab, { childList: true, subtree: true });
    });
    const beforeW = await writes(page);
    const [fc] = await Promise.all([page.waitForFileChooser({ timeout: 6000 }), page.click('.ch-manual-form .ch-manual-upload-btn')]);
    await fc.accept([pngPath1, pngPath2, REAL_PDF]);
    const got3 = await waitFn(page, () => document.querySelectorAll('.ch-manual-form .ch-manual-file-link').length === 3 && !document.querySelector('.ch-manual-upload-t'), null, 90000);
    await page.evaluate(() => { if (window.__progMo) window.__progMo.disconnect(); });
    const m0 = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('.ch-manual-form .ch-manual-file-link')).map((a) => ({
        name: (a.querySelector('.ch-manual-file-name') || {}).textContent || a.textContent,
        size: (a.querySelector('.ch-manual-file-size') || {}).textContent || '',
        pv: !!a.querySelector('.ch-manual-file-pv'),
        thumb: !!a.querySelector('.ch-manual-file-thumb'),
        thumbSrc: (a.querySelector('.ch-manual-file-thumb') || {}).getAttribute ? (a.querySelector('.ch-manual-file-thumb') || {}).getAttribute('src') : ''
      }));
      return { links, seen: window.__seenProgress, msg: (document.querySelector('.ch-manual-msg') || {}).textContent || '', toast: (document.getElementById('chManualToast') || {}).textContent || '', writes: window.__net.filter((x) => x.m !== 'GET' && x.p.indexOf('church_log') !== 0).length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const photoLinks = m0.links.filter((x) => x.name.indexOf('유치부 활동사진') >= 0);
    const pdfLink = m0.links.find((x) => x.name.indexOf('유치부 견학 계획안') >= 0);
    ck(tag + ' M-1 3개 동시 선택 → pending 3건 등록 · 사진 2장 압축 전→후 표시 · PDF 원본 용량 · 모두 \"미리보기\" 배지 · 저장 전 DB 쓰기 0',
      !!got3 && m0.links.length === 3 && photoLinks.length === 2 && photoLinks.every((x) => /→/.test(x.size) && /KB|MB/.test(x.size)) && !!pdfLink && /KB/.test(pdfLink.size) && m0.links.every((x) => x.pv) && m0.writes === beforeW && m0.over, m0);
    ck(tag + ' M-2 순차 큐 진행 문구 \"… (2/3): …\" 확인 · 사진 pending 썸네일 <img data:image/jpeg;base64,…> 2개 즉시 표시 · 요약 \"3개 추가\" 토스트',
      m0.seen.some((t) => t.indexOf('(2/3)') >= 0) && photoLinks.length === 2 && photoLinks.every((x) => x.thumb && x.thumbSrc.indexOf('data:image/jpeg;base64,') === 0) && !pdfLink.thumb && m0.toast === '3개 추가' && m0.msg.indexOf('3개 추가') >= 0,
      { seen: m0.seen, links: m0.links, toast: m0.toast, msg: m0.msg });

    /* 대표 스크린샷 (390): 다중 업로드 + 사진 올리기 버튼 */
    await page.evaluate(() => { const r = document.querySelector('.ch-manual-form .ch-manual-upload-row'); if (r) r.scrollIntoView({ block: 'center' }); });
    await sleep(250);
    if (w === 390) await shot(page, 'manual_multi_upload_1226_20_390.png');
    else await shot(page, 'manual_multi_upload_1226_20_360.png');

    /* P: 저장 전 pending 사진 미리보기 — DB GET 0 */
    const dg0 = await dataGets(page);
    await clickFileLink(page, '.ch-manual-form', '유치부 활동사진1');
    const gotPvPending = await waitFn(page, () => { const im = document.querySelector('#chManualPreviewOv .ch-manual-preview-img'); return im && im.complete && im.naturalWidth > 0; }, null, 8000);
    await sleep(200);
    const p0 = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv'); if (!ov) return null;
      const im = ov.querySelector('.ch-manual-preview-img'); const dl = ov.querySelector('.ch-manual-preview-dl');
      return {
        img: !!im, srcHead: im ? String(im.getAttribute('src')).slice(0, 23) : '', natW: im ? im.naturalWidth : 0, natH: im ? im.naturalHeight : 0,
        pending: (ov.querySelector('.ch-manual-preview-pending') || {}).textContent, dlDownload: dl && dl.getAttribute('download'), dlHref: dl ? String(dl.getAttribute('href')).slice(0, 11) : '',
        dataGets: window.__net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_data') === 0).length,
        writes: window.__net.filter((x) => x.m !== 'GET' && x.p.indexOf('church_log') !== 0).length,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' P-1 저장 전 pending 사진 클릭 → DB 본문 GET 0 · 즉시 모달 <img data:image/jpeg;base64> · \"저장 전\" 배지 · ⬇ 다운로드 · 넘침 0',
      !!gotPvPending && !!p0 && p0.img && p0.srcHead.indexOf('data:image/jpeg;base64,') === 0 && p0.natW > 0 && p0.pending === '저장 전' && p0.dlDownload.indexOf('유치부 활동사진1') === 0 && p0.dlHref.indexOf('blob:') === 0 && p0.dataGets === dg0 && p0.writes === beforeW && p0.over, { gotPvPending, p0 });
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(200);
    await waitFn(page, () => { const t = document.getElementById('chManualToast'); return !t || t.className.indexOf('hide') >= 0; }, null, 5000);

    /* S: 저장 */
    await saveEdit(page);
    const s0 = await page.evaluate(() => {
      const m2 = window.__db.church_manual.m2; const atts = m2.attachments || [];
      const metas = atts.map((a) => window.__db.church_manual_files_meta[a.fileId]);
      const datas = atts.map((a) => window.__db.church_manual_files_data[a.fileId]);
      const puts = window.__net.filter((x) => x.m === 'PUT').map((x) => x.p);
      return { atts, metas, dataLens: datas.map((d) => d ? (d.data || '').length : 0), dataMimes: datas.map((d) => d ? d.mime : ''), puts, m2Put: puts.indexOf('church_manual/m2'), lastFilePut: Math.max(...atts.map((a) => Math.max(puts.indexOf('church_manual_files_meta/' + a.fileId), puts.indexOf('church_manual_files_data/' + a.fileId)))) };
    });
    const photosMeta = (s0.metas || []).filter((m) => m && m.mime === 'image/jpeg');
    const pdfMeta = (s0.metas || []).find((m) => m && m.mime === 'application/pdf');
    const MAXF = 2 * 1024 * 1024;
    ck(tag + ' S-1 저장 → 항목 3개 · 메타/본문 각 3건 PUT(항목보다 먼저) · 사진 compressed=true·size<origSize·≤2MB · PDF mime=application/pdf·compressed=false',
      s0.atts.length === 3 && s0.atts.every((a) => a.kind === 'file') && photosMeta.length === 2 && photosMeta.every((m) => m.compressed === true && m.size <= MAXF && m.size < m.origSize && m.origSize > 1024 * 1024) && !!pdfMeta && pdfMeta.compressed === false && pdfMeta.name.indexOf('유치부 견학 계획안') === 0 && s0.puts.filter((p) => p.indexOf('church_manual_files_meta/') === 0).length === 3 && s0.puts.filter((p) => p.indexOf('church_manual_files_data/') === 0).length === 3 && s0.m2Put >= 0 && s0.lastFilePut < s0.m2Put && s0.dataLens.every((n) => n > 100) && s0.dataMimes.filter((x) => x === 'image/jpeg').length === 2 && s0.dataMimes.filter((x) => x === 'application/pdf').length === 1,
      { atts: s0.atts, metas: s0.metas, puts: s0.puts, dataLens: s0.dataLens });

    /* R: 저장 후 m2 — PDF pdf.js canvas 미리보기 (CDN 허용) */
    const dgPostSave = await dataGets(page);
    await openItem(page, 'm2');
    const dgAfterOpen = await dataGets(page);
    const rNoThumb = await page.evaluate(() => ({ thumbs: document.querySelectorAll('.ch-manual-popup .ch-manual-file-thumb').length, links: document.querySelectorAll('.ch-manual-popup .ch-manual-file-link').length }));
    ck(tag + ' R-0 저장 후 팝업 열기: 첨부 3개 · 팝업에서 본문 자동 GET 추가 0(아직 캐시 전 썸네일 0)', rNoThumb.links === 3 && dgAfterOpen === dgPostSave && rNoThumb.thumbs === 0, { dgPostSave, dgAfterOpen, rNoThumb });
    await clickFileLink(page, '.ch-manual-popup', '유치부 견학 계획안');
    const gotCanvas = await waitFn(page, () => { const ov = document.getElementById('chManualPreviewOv'); return ov && ov.querySelectorAll('canvas.ch-manual-preview-pdfpage').length >= 1 && !!ov.querySelector('.ch-manual-preview-pdfok'); }, null, 45000);
    await sleep(500);
    const r0 = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv'); if (!ov) return null;
      const cvs = Array.from(ov.querySelectorAll('canvas.ch-manual-preview-pdfpage'));
      const px = cvs.map((c) => {
        const cx = c.getContext('2d'); const w = c.width, h = c.height; let nonWhite = 0, samples = 0;
        try {
          const d = cx.getImageData(0, 0, w, h).data;
          for (let i = 0; i < d.length; i += 4 * 101) { samples++; if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) nonWhite++; }
        } catch (e) {}
        return { w, h, nonWhite, samples, page: c.getAttribute('data-page') };
      });
      const box = ov.querySelector('.ch-manual-preview-pdf'); const r = ov.querySelector('.ch-manual-preview').getBoundingClientRect();
      return {
        cvs: cvs.length, px, status: (ov.querySelector('.ch-manual-preview-pdfok') || {}).textContent || '', pagesAttr: box && box.getAttribute('data-pages'),
        iframe: !!ov.querySelector('iframe'), newHref: (ov.querySelector('.ch-manual-preview-new') || {}).getAttribute && ov.querySelector('.ch-manual-preview-new').getAttribute('href'), newTarget: ov.querySelector('.ch-manual-preview-new') && ov.querySelector('.ch-manual-preview-new').getAttribute('target'),
        dlDownload: ov.querySelector('.ch-manual-preview-dl') && ov.querySelector('.ch-manual-preview-dl').getAttribute('download'), dlHref: String(ov.querySelector('.ch-manual-preview-dl').getAttribute('href')).slice(0, 5),
        boxW: Math.round(r.width), boxH: Math.round(r.height), vw: innerWidth, vh: innerHeight, over: document.documentElement.scrollWidth <= innerWidth + 1,
        dataGets: window.__net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_data') === 0).length
      };
    });
    ck(tag + ' R-1 모바일 PDF → pdf.js 페이지별 canvas 실제 렌더(픽셀 비백색 > 0 · 높이/폭 > 200) · iframe 없음 · 상태 \"PDF N쪽 · 앱에서 바로 보기\" · ⬇ 다운로드 + 새 탭',
      !!gotCanvas && !!r0 && r0.cvs >= 1 && r0.px.every((p) => p.w > 200 && p.h > 200 && p.nonWhite > 0) && r0.px.some((p) => p.nonWhite > 10) && !r0.iframe && /^PDF \d+쪽 · 앱에서 바로 보기$/.test(r0.status) && r0.pagesAttr === String(r0.cvs) && r0.dlDownload.indexOf('유치부 견학 계획안') === 0 && r0.dlHref === 'blob:' && r0.newHref && r0.newHref.indexOf('blob:') === 0 && r0.newTarget === '_blank' && r0.boxW <= r0.vw && r0.boxH <= r0.vh && r0.over && r0.dataGets === dgAfterOpen + 1,
      r0);
    if (w === 390) await shot(page, 'manual_pdf_preview_1226_20_390.png');
    else await shot(page, 'manual_pdf_preview_1226_20_360.png');
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(250);

    /* I: 사진 미리보기(저장 후 지연 GET) + 캐시 썸네일 · 텍스트 미리보기 */
    const dg1 = await dataGets(page);
    await clickFileLink(page, '.ch-manual-popup', '유치부 활동사진2');
    const gotImg2 = await waitFn(page, () => { const im = document.querySelector('#chManualPreviewOv .ch-manual-preview-img'); return im && im.complete && im.naturalWidth > 0; }, null, 8000);
    await sleep(150);
    const i0 = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv'); if (!ov) return null;
      const im = ov.querySelector('.ch-manual-preview-img'); const dl = ov.querySelector('.ch-manual-preview-dl');
      const link = Array.from(document.querySelectorAll('.ch-manual-popup .ch-manual-file-link')).find((a) => a.textContent.indexOf('유치부 활동사진2') >= 0);
      const th = link && link.querySelector('.ch-manual-file-thumb');
      return { img: !!im, srcHead: im ? String(im.getAttribute('src')).slice(0, 23) : '', natW: im ? im.naturalWidth : 0, dl: dl && dl.getAttribute('download'), pending: !!ov.querySelector('.ch-manual-preview-pending'),
        thumb: !!th, thumbSrc: th ? String(th.getAttribute('src')).slice(0, 23) : '', dataGets: window.__net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_data') === 0).length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' I-1 저장 후 사진 미리보기: 본문 1건 지연 GET · 실제 <img> 로드 · \"저장 전\" 배지 없음 · 같은 팝업 링크에 캐시 썸네일 즉시 부착 · ⬇ 다운로드',
      !!gotImg2 && !!i0 && i0.img && i0.srcHead.indexOf('data:image/jpeg;base64,') === 0 && i0.natW > 0 && i0.dl.indexOf('유치부 활동사진2') === 0 && !i0.pending && i0.thumb && i0.thumbSrc.indexOf('data:image/jpeg;base64,') === 0 && i0.dataGets === dg1 + 1 && i0.over, { gotImg2, i0 });
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(200);
    await closePopup(page);

    await openItem(page, 'm3');
    const dg2 = await dataGets(page);
    await clickFileLink(page, '.ch-manual-popup', '안내문.txt');
    const gotTxt = await waitFn(page, () => !!document.querySelector('#chManualPreviewOv .ch-manual-preview-text'), null, 5000);
    const t0 = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv'); if (!ov) return null;
      const pre = ov.querySelector('.ch-manual-preview-text'); const big = ov.querySelector('.ch-manual-preview-bigdl'); const name = ov.querySelector('.ch-manual-preview-docname');
      return { text: pre ? pre.textContent : '', name: name && name.textContent, bigDl: big && big.getAttribute('download'), bigHref: big ? String(big.getAttribute('href')).slice(0, 5) : '', iframe: !!ov.querySelector('iframe'), img: !!ov.querySelector('.ch-manual-preview-img'), dataGets: window.__net.filter((x) => x.m === 'GET' && x.p.indexOf('church_manual_files_data') === 0).length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' I-2 텍스트 첨부 → 앱 안 UTF-8 미리보기(한글 내용·파일명·큰 ⬇ 다운로드) · 본문 1건 지연 GET · iframe/img 없음 · 넘침 0',
      !!gotTxt && !!t0 && t0.text.indexOf('교회학교 안내문입니다') >= 0 && t0.text.indexOf('오전 9시 20분까지 등원') >= 0 && t0.name === '안내문.txt' && t0.bigDl === '안내문.txt' && t0.bigHref === 'blob:' && !t0.iframe && !t0.img && t0.dataGets === dg2 + 1 && t0.over, t0);
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(150);
    await closePopup(page);

    const end0 = await page.evaluate(() => ({ cards: document.querySelectorAll('.ch-mitem').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck(tag + ' E-1 마무리: 목록 카드 3개 · 가로 넘침 0', end0.cards === 3 && end0.over, end0);

    await page.close();
  }

  fs.writeFileSync(path.join(OUT, 'report_1226_20.json'), JSON.stringify({ total: report.checks.length, pass: report.checks.filter((x) => x.pass).length, failed: report.bad, consoleErrors: report.errors, shots: report.shots, pngSize1, pngSize2, pdfSize }, null, 2));
  await browser.close(); srv.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  if (report.errors.length) console.log('CONSOLE ERRORS:\n' + report.errors.map((e) => JSON.stringify(e)).join('\n'));
  if (report.bad.length) { console.log('FAILED ' + report.bad.length + ' / ' + report.checks.length); report.bad.forEach((b) => console.log('FAIL ' + b.name + ' ' + JSON.stringify(b.detail).slice(0, 800))); process.exit(1); }
  console.log('ALL ' + report.checks.length + ' CHECKS PASSED · console errors ' + report.errors.length + ' · png1 ' + pngSize1 + 'B · png2 ' + pngSize2 + 'B · pdf ' + pdfSize + 'B · shots: ' + report.shots.length);
  report.shots.forEach((s) => console.log(s));
})();
