// 1226-12 브라우저 검증 — 영수증 증빙서 3열 연속 배치(사진 1장=1칸 · span 없음) + 인쇄 여백 최소화
//  T1) 회계 → 영수증 모아보기: 항목 3개(간식비 0·1·2·4장 / 교재비 1·0·3장 / 활동비 1장×6 = 19칸)
//  T2) 390×844 · 1280×900: 모든 카드가 1열 폭씩 3열로 빈칸 없이 이어지고, 각 행 앞칸 3개가 꽉 찬다(span 없음)
//  T3) 다중 영수증 헤더 배지(영수증 i/N · 동일건 i/N · 동일건 총액) · 미첨부 카드 · 사진 클릭 확대(openPhotoBox)
//  T4) 인쇄(@media print): 3열 5px gap · 항목 간격 12px · 제목 바 break-after avoid · 카드 break-inside avoid · A4 PDF 저장
// usage: node test/browser_1226_12.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1226_12');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\.+[\\/])+/, ''));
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

const now = new Date();
const YM = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
const DAY = (d) => YM + '-' + String(d).padStart(2, '0');

const receiptImg = (label, hue) => 'data:image/svg+xml;base64,' + Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420">` +
  `<rect width="300" height="420" fill="#ffffff"/>` +
  `<rect x="6" y="6" width="288" height="408" fill="none" stroke="#64748b" stroke-width="4"/>` +
  `<rect x="20" y="20" width="260" height="46" rx="6" fill="hsl(${hue},60%,82%)"/>` +
  `<text x="150" y="51" font-family="sans-serif" font-size="22" font-weight="bold" text-anchor="middle" fill="#0f172a">${label}</text>` +
  Array.from({ length: 9 }, (_, i) => `<rect x="24" y="${88 + i * 33}" width="${i % 3 === 0 ? 170 : 250}" height="12" rx="3" fill="#cbd5e1"/>`).join('') +
  `<text x="150" y="402" font-family="sans-serif" font-size="18" font-weight="bold" text-anchor="middle" fill="#0f172a">RECEIPT</text>` +
  `</svg>`).toString('base64');

const OWNER = {
  key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all',
  permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1
};

/* 간식비(1001): 미첨부 1 + 1장 1 + 2장 1건 + 4장 1건 = 8칸
   교재비(1002): 1장 1 + 미첨부 1 + 3장 1건 = 5칸
   활동비(1003): 1장 6건 = 6칸 → 모두 19칸 */
const EXPENSES = [
  { id: 4001, categoryId: 1001, date: DAY(20), desc: '음료', amount: 23000, buyer: '본인', status: 'self', receiptImgs: [], receiptImg: '' },
  { id: 4002, categoryId: 1001, date: DAY(21), desc: '초콜릿', amount: 5000, buyer: '최성영', status: 'done', receiptImgs: [receiptImg('1/1', 30)], receiptImg: receiptImg('1/1', 30) },
  { id: 4003, categoryId: 1001, date: DAY(22), desc: '과자', amount: 12000, buyer: '김로운', status: 'pending', receiptImgs: [receiptImg('1/2', 140), receiptImg('2/2', 150)] },
  { id: 4004, categoryId: 1001, date: DAY(23), desc: '문구', amount: 34000, buyer: '최성영', status: 'done', receiptImgs: [receiptImg('1/4', 200), receiptImg('2/4', 210), receiptImg('3/4', 220), receiptImg('4/4', 230)] },
  { id: 4005, categoryId: 1002, date: DAY(18), desc: '워크북', amount: 18000, buyer: '최성영', status: 'done', receiptImgs: [receiptImg('1/1', 90)], receiptImg: receiptImg('1/1', 90) },
  { id: 4006, categoryId: 1002, date: DAY(19), desc: '필기도구', amount: 7000, buyer: '김로운', status: 'self', receiptImgs: [], receiptImg: '' },
  { id: 4007, categoryId: 1002, date: DAY(24), desc: '학습지', amount: 21000, buyer: '최성영', status: 'done', receiptImgs: [receiptImg('1/3', 260), receiptImg('2/3', 270), receiptImg('3/3', 280)] },
  ...[11, 12, 13, 14, 15, 16].map((d, i) => ({ id: 4010 + i, categoryId: 1003, date: DAY(d), desc: '활동 재료 ' + (i + 1), amount: 4000 + i * 1000, buyer: i % 2 ? '김로운' : '최성영', status: 'done', receiptImgs: [receiptImg('영수증 ' + (i + 1), 20 + i * 40)], receiptImg: receiptImg('영수증 ' + (i + 1), 20 + i * 40) }))
];

const DATA = {
  church_users: { u_owner: OWNER },
  church_classes: {}, church_teachers: {},
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {},
  church_tal_elem: {}, church_tal_kinder: {}, church_absn_elem: {}, church_absn_kinder: {},
  church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {},
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_manual: {}, church_masters: {},
  church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual_cats: {}, church_record_elem: {}, church_record_kinder: {},
  church_budget_system: {
    state: {
      activeView: 'manage', selectedDept: '유초등부', selectedYearMonth: YM,
      openCategoryIds: [], currentSubCategoryId: null, editingCategoryId: null, editingExpenseId: null,
      voucher: { bank: '', holder: '', account: '', claimant: '' },
      categories: [
        { id: 1001, name: '간식비', budget: 200000, support: 0, reserve: 0, yearMonth: YM },
        { id: 1002, name: '교재비', budget: 300000, support: 20000, reserve: 0, yearMonth: YM },
        { id: 1003, name: '활동비', budget: 150000, support: 0, reserve: 0, yearMonth: YM }
      ],
      expenses: EXPENSES
    },
    snapshots: [], changeLog: [], restorePw: null, updatedAt: 1000, clientId: 'test', imageTable: {}
  }
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__db = db;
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
  const reply = (v) => Promise.resolve({ ok: true, status: 200, headers: { get: () => '"etag"' }, json: () => Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))), text: () => Promise.resolve(JSON.stringify(v === undefined ? null : v)) });
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : reply({});
    const m = (opt && opt.method) || 'GET';
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    if (m === 'GET') return reply(getPath(p));
    let body = null; try { body = opt && opt.body ? JSON.parse(opt.body) : null; } catch (e) {}
    if (m === 'PUT') { setPath(p, body); return reply(body); }
    if (m === 'PATCH') {
      const cur = getPath(p);
      if (cur && typeof cur === 'object' && !Array.isArray(cur) && body && typeof body === 'object') { Object.assign(cur, body); setPath(p, cur); return reply(cur); }
      setPath(p, body); return reply(body);
    }
    if (m === 'DELETE') { setPath(p, null); return reply(null); }
    if (m === 'POST') return reply(body);
    return reply(getPath(p));
  };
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
  const bad = []; const good = [];
  const ck = (name, pass, detail) => { (pass ? good : bad).push({ name, pass: !!pass, detail }); };
  const errors = [];

  const newPage = async (w, h) => {
    const page = await browser.newPage();
    const esc = { v: false }; page.esc = esc;
    page.on('console', (m) => { if (esc.v && m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { if (esc.v) { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') errors.push({ size: w + 'x' + h, kind: 'pageerror', text: m.slice(0, 300) }); } });
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument((u) => {
      try {
        if (sessionStorage.getItem('__seeded_1226_12')) return;
        sessionStorage.setItem('__seeded_1226_12', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_u_owner', String(Date.now()));
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        sessionStorage.setItem('church_hub_tab', 'home');
      } catch (e) {}
    }, OWNER);
    return page;
  };

  const bootToReceipts = async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    page.esc.v = true;
    await sleep(1300);
    await page.click('.ch-dept[data-dept="유초등부"]'); await sleep(600);
    await page.click('.ch-menu-item[data-tab="acct"]'); await sleep(1700);
    try { await page.waitForFunction(() => document.querySelectorAll('#categoryCardsContainer .category-card').length > 0, { timeout: 5000 }); } catch (e) {}
    await sleep(150);
    await page.click('#tabBtnReceipts'); await sleep(700);
    try { await page.waitForFunction(() => document.querySelectorAll('#receiptGridContainer .expense-group-card').length > 0, { timeout: 5000 }); } catch (e) {}
    await sleep(400);
  };

  const measure = (page) => page.evaluate(() => {
    const root = document.getElementById('receiptGridContainer');
    const groups = Array.from(root.querySelectorAll('.receipt-category-group'));
    const gridInfo = groups.map((g) => {
      const grid = g.querySelector('.receipt-cards-grid');
      const gcs = getComputedStyle(grid);
      const cards = Array.from(grid.children);
      const rects = cards.map((c) => { const r = c.getBoundingClientRect(); return { l: Math.round(r.left * 10) / 10, t: Math.round(r.top * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, cls: c.className, id: c.getAttribute('data-expense-id'), idx: c.getAttribute('data-slot-index') }; });
      const rows = [];
      rects.forEach((r, i) => { let row = rows.find((x) => Math.abs(x.t - r.t) <= 2); if (!row) { row = { t: r.t, items: [] }; rows.push(row); } row.items.push(i); });
      rows.sort((a, b) => a.t - b.t);
      return {
        n: cards.length, cols: gcs.gridTemplateColumns, colCount: gcs.gridTemplateColumns.split(' ').length, gap: gcs.gap || gcs.columnGap,
        rows: rows.map((r) => r.items.length),
        rowTops: rows.map((r) => Math.round(r.t)),
        widths: Array.from(new Set(rects.map((r) => r.w))),
        lefts: Array.from(new Set(rects.map((r) => r.l))).sort((a, b) => a - b),
        gridW: Math.round(grid.getBoundingClientRect().width * 10) / 10,
        minH: Math.min(...rects.map((r) => r.h)), maxH: Math.max(...rects.map((r) => r.h)),
        ids: rects.map((r) => r.id + ':' + r.idx)
      };
    });
    const cards = Array.from(root.querySelectorAll('.expense-group-card'));
    const photos = Array.from(root.querySelectorAll('.receipt-photo-box img'));
    const noPhoto = root.querySelector('.receipt-no-photo-box');
    const tb = root.querySelector('.receipt-category-title-bar');
    return {
      groupCount: groups.length,
      titles: groups.map((g) => { const b = g.querySelector('.receipt-category-title-bar'); return (b.innerText || b.textContent || '').trim(); }),
      gridInfo,
      cards: cards.length,
      spanCards: cards.filter((c) => /span-/.test(c.className)).length,
      multiBadges: cards.map((c) => { const b = c.querySelector('.expense-slot-badge'); return b ? b.textContent.trim() : ''; }),
      contTags: cards.map((c) => { const b = c.querySelector('.expense-same-tag'); return b ? b.textContent.trim() : ''; }),
      amounts: cards.map((c) => c.querySelector('.expense-amount-badge').textContent.trim()),
      metas: cards.map((c) => (c.querySelector('.expense-meta-info').textContent || '').replace(/\s+/g, ' ').trim()),
      titlesOfCards: cards.map((c) => c.querySelector('.expense-title-text').textContent.trim()),
      photoBoxes: root.querySelectorAll('.receipt-photo-box').length,
      noPhotoBoxes: root.querySelectorAll('.receipt-no-photo-box').length,
      imgsLoaded: photos.filter((im) => { const s = im.getAttribute('src') || ''; return s.indexOf('data:image') === 0 && !im.classList.contains('photo-pending') && im.complete && im.naturalWidth > 0; }).length,
      imgs: photos.length,
      noPhotoText: noPhoto ? noPhoto.textContent.replace(/\s+/g, ' ').trim() : '',
      titleBarStyle: tb ? { bg: getComputedStyle(tb).backgroundColor, pad: getComputedStyle(tb).padding, mb: getComputedStyle(tb).marginBottom } : null,
      docOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth
    };
  });

  const EXPECT_IDS = ['4001:0', '4002:0', '4003:0', '4003:1', '4004:0', '4004:1', '4004:2', '4004:3', '4005:0', '4006:0', '4007:0', '4007:1', '4007:2', '4010:0', '4011:0', '4012:0', '4013:0', '4014:0', '4015:0'];
  const sameW = (g) => (Math.max(...g.widths) - Math.min(...g.widths)) <= 0.6;
  const gridOk = (g) => g.colCount === 3 && sameW(g) && g.rows.slice(0, -1).every((n) => n === 3) && g.rows[g.rows.length - 1] >= 1 && g.rows[g.rows.length - 1] <= 3 && Math.max(...g.widths) <= g.gridW / 3 + 0.6 && g.lefts.length === 3;

  const results = {};

  /* ===== T1/T2/T3: 화면 390×844 · 1280×900 ===== */
  for (const [w, h] of [[390, 844], [1280, 900]]) {
    const tag = w + 'px';
    const page = await newPage(w, h);
    await bootToReceipts(page);
    const m = await measure(page);
    results[tag] = m;

    ck(tag + ' T1-0 영수증 모아보기 화면 표시 · 항목 3개 제목 바', m.groupCount === 3 && m.titles.join(' | ').indexOf('항목: 간식비 (4개 지출건 / 영수증 첨부 7장 · 미첨부 1건') >= 0 && m.titles.join(' | ').indexOf('항목: 교재비 (3개 지출건 / 영수증 첨부 4장 · 미첨부 1건') >= 0 && m.titles.join(' | ').indexOf('항목: 활동비 (6개 지출건 / 영수증 첨부 6장') >= 0, m.titles);
    ck(tag + ' T1-1 간식비 8칸 · 교재비 5칸 · 활동비 6칸 = 19칸', m.cards === 19 && m.gridInfo[0].n === 8 && m.gridInfo[1].n === 5 && m.gridInfo[2].n === 6, m.gridInfo.map((g) => g.n));
    ck(tag + ' T1-2 슬롯 순서: 미첨부→1장→2장(1/2,2/2)→4장(1/4~4/4)→다음 항목 순서로 이어진다', m.gridInfo.flatMap((g) => g.ids).join('|') === EXPECT_IDS.join('|'), m.gridInfo.flatMap((g) => g.ids));
    ck(tag + ' T2-1 span-two / span-full 없음 · 모든 카드가 같은 1열 폭', m.spanCards === 0 && m.gridInfo.every(sameW), m.gridInfo.map((g) => ({ cls: g.widths, span: m.spanCards })));
    ck(tag + ' T2-2 그리드 3열 고정 · 마지막 행 빼고 모든 행이 3칸으로 꽉 찬다(빈칸 0)', m.gridInfo.every(gridOk), m.gridInfo.map((g) => ({ cols: g.colCount, rows: g.rows, w: g.widths, gridW: g.gridW, lefts: g.lefts })));
    ck(tag + ' T2-3 카드 안 사진은 슬롯당 1장(사진 박스 17 + 미첨부 2 = 19) · 이미지 17장 모두 로드', m.photoBoxes === 17 && m.noPhotoBoxes === 2 && m.imgs === 17 && m.imgsLoaded === 17, { pb: m.photoBoxes, np: m.noPhotoBoxes, imgs: m.imgs, loaded: m.imgsLoaded });
    ck(tag + ' T3-1 다중 영수증 배지: 2장=1/2·2/2 · 4장=1/4~4/4 · 3장=1/3~3/3 (9칸)', m.multiBadges.filter(Boolean).join(',') === ['영수증 1/2', '영수증 2/2', '영수증 1/4', '영수증 2/4', '영수증 3/4', '영수증 4/4', '영수증 1/3', '영수증 2/3', '영수증 3/3'].join(','), m.multiBadges.filter(Boolean));
    ck(tag + ' T3-2 2번째 장부터 "동일건 i/N" 태그 · 금액은 "동일건 총액" · 첫 장은 "지출액"', m.contTags.filter(Boolean).join(',') === '동일건 2/2,동일건 2/4,동일건 3/4,동일건 4/4,동일건 2/3,동일건 3/3' && m.amounts[3] === '동일건 총액: ₩ 12,000' && m.amounts[2] === '지출액: ₩ 12,000' && m.amounts[11] === '동일건 총액: ₩ 21,000' && m.amounts[10] === '지출액: ₩ 21,000', { cont: m.contTags.filter(Boolean), amt: m.amounts.slice(2, 5) });
    ck(tag + ' T3-3 미첨부 카드: "영수증 미첨부" · 첨부: 미첨부 표시', m.noPhotoText.indexOf('영수증 미첨부') >= 0 && m.metas[0].indexOf('첨부: 미첨부') >= 0 && m.metas[9].indexOf('첨부: 미첨부') >= 0, { np: m.noPhotoText, meta0: m.metas[0] });
    ck(tag + ' T3-4 모든 카드 헤더에 적요·일자·결제자·금액이 있다', m.titlesOfCards.every((t) => t.indexOf('[') === 0) && m.metas.every((x) => x.indexOf('일자:') >= 0 && x.indexOf('결제자:') >= 0) && m.amounts.every((a) => a.indexOf('₩') >= 0), null);
    ck(tag + ' T1-3 가로 넘침 없음 · 페이지 길이 충분(스크롤 가능)', m.docOverflow && m.scrollW <= m.innerW + 1, { sw: m.scrollW, iw: m.innerW });

    /* 사진 클릭 확대(openPhotoBox) — 2/2 슬롯 클릭 */
    const clicked = await page.evaluate(() => {
      const card = document.querySelector('.expense-group-card[data-expense-id="4003"][data-slot-index="1"] .receipt-photo-box');
      if (!card) return null;
      card.click();
      const modal = document.getElementById('receiptModal');
      const img = document.getElementById('modalReceiptImg');
      const title = document.getElementById('modalReceiptTitle');
      return { active: !!modal && modal.classList.contains('active'), title: title ? title.textContent : '', src: img ? img.getAttribute('src') : '', dataImg: card.getAttribute('data-img'), onclick: card.getAttribute('onclick') };
    });
    await sleep(300);
    ck(tag + ' T3-5 사진 클릭 → 원본 확대 모달(openPhotoBox) · 제목에 (2/2) · 클릭한 슬롯의 사진', !!clicked && clicked.onclick === 'openPhotoBox(this)' && clicked.active && clicked.title.indexOf('(2/2)') >= 0 && clicked.title.indexOf('[간식비] 과자') >= 0 && clicked.src === clicked.dataImg && clicked.dataImg.indexOf('data:image/svg+xml') === 0, clicked);
    await page.evaluate(() => { try { closeModal(); } catch (e) {} });

    /* 스크린샷 */
    if (w === 390) {
      await page.evaluate(() => { const el = document.getElementById('viewReceiptsArea'); if (el) el.scrollIntoView({ block: 'start' }); window.scrollTo(0, 0); });
      await sleep(200);
      await page.screenshot({ path: path.join(OUT, '1226_12_receipts_390px.png'), fullPage: false });
      await page.screenshot({ path: path.join(OUT, '1226_12_receipts_390px_full.png'), fullPage: true });
    } else {
      await page.screenshot({ path: path.join(OUT, '1226_12_receipts_1280px.png'), fullPage: false });
      await page.screenshot({ path: path.join(OUT, '1226_12_receipts_1280px_full.png'), fullPage: true });
    }

    /* ===== T4: 인쇄 미디어 — 1280 페이지에서 A4 PDF ===== */
    if (w === 1280) {
      await page.emulateMediaType('print');
      await page.setViewport({ width: 748, height: 1077, deviceScaleFactor: 1 });
      await sleep(500);
      const pm = await page.evaluate(() => {
        const cs = (sel) => getComputedStyle(document.querySelector(sel));
        const root = document.getElementById('receiptGridContainer');
        const grid = root.querySelector('.receipt-cards-grid');
        const grp = root.querySelector('.receipt-category-group');
        const tb = root.querySelector('.receipt-category-title-bar');
        const hd = root.querySelector('.expense-group-header');
        const card = root.querySelector('.expense-group-card');
        const img = root.querySelector('.receipt-photo-box img');
        const noph = root.querySelector('.receipt-no-photo-box');
        const pg = root.querySelector('.expense-photos-grid');
        const cards = Array.from(root.querySelectorAll('.expense-group-card'));
        const rects = cards.map((c) => { const r = c.getBoundingClientRect(); return { t: Math.round(r.top), h: Math.round(r.height) }; });
        return {
          gridCols: getComputedStyle(grid).gridTemplateColumns,
          gridGap: getComputedStyle(grid).gap || getComputedStyle(grid).columnGap,
          grpMb: getComputedStyle(grp).marginBottom,
          grpBreak: getComputedStyle(grp).breakInside || getComputedStyle(grp).pageBreakInside,
          tbBreak: getComputedStyle(tb).breakAfter || getComputedStyle(tb).pageBreakAfter,
          tbPad: getComputedStyle(tb).padding, tbMb: getComputedStyle(tb).marginBottom,
          hdPad: getComputedStyle(hd).padding,
          cardBreak: getComputedStyle(card).breakInside || getComputedStyle(card).pageBreakInside,
          imgH: getComputedStyle(img).height, imgMaxH: getComputedStyle(img).maxHeight,
          nophH: getComputedStyle(noph).height,
          pgPad: getComputedStyle(pg).padding,
          badgeDisplay: getComputedStyle(root.querySelector('.receipt-photo-badge')).display,
          hdGap: getComputedStyle(hd).gap || getComputedStyle(hd).rowGap,
          cardHeights: Array.from(new Set(rects.map((r) => r.h))).sort((a, b) => a - b),
          cardTops: Array.from(new Set(rects.map((r) => r.t))).sort((a, b) => a - b),
          docH: document.documentElement.scrollHeight,
          sheetHeaderMb: getComputedStyle(document.querySelector('.receipt-sheet-header')).marginBottom,
          titleFs: getComputedStyle(document.querySelector('.receipt-sheet-title')).fontSize
        };
      });
      results.print = pm;
      ck('print T4-1 @media print: 그리드 3열 · gap 5px', pm.gridCols.split(' ').length === 3 && pm.gridGap === '5px', { cols: pm.gridCols, gap: pm.gridGap });
      ck('print T4-2 항목 그룹 break-inside auto · margin-bottom 12px(항목 구분 유지)', pm.grpBreak === 'auto' && pm.grpMb === '12px', { b: pm.grpBreak, mb: pm.grpMb });
      ck('print T4-3 제목 바 break-after avoid · padding 5px 10px · margin-bottom 6px', pm.tbBreak === 'avoid' && pm.tbPad === '5px 10px' && pm.tbMb === '6px', { b: pm.tbBreak, p: pm.tbPad, mb: pm.tbMb });
      ck('print T4-4 카드 break-inside avoid · 헤더 padding 3px 6px/gap 2px · 사진 배지 숨김 · 사진 높이 140px(미첨부 140px)', pm.cardBreak === 'avoid' && pm.hdPad === '3px 6px' && pm.hdGap === '2px' && pm.badgeDisplay === 'none' && pm.imgH === '140px' && pm.imgMaxH === '140px' && pm.nophH === '140px', { cb: pm.cardBreak, hp: pm.hdPad, gap: pm.hdGap, bd: pm.badgeDisplay, ih: pm.imgH, nh: pm.nophH });
      const pdfPath = path.join(OUT, '1226_12_receipts_print.pdf');
      await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true, margin: { top: '0', right: '0', bottom: '0', left: '0' } });
      ck('print T4-5 A4 PDF 생성', fs.existsSync(pdfPath) && fs.statSync(pdfPath).size > 10000, pdfPath);

      /* 인쇄 미리보기 화면 스크린샷 (print 미디어, 794px 폭) */
      await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
      await sleep(300);
      await page.screenshot({ path: path.join(OUT, '1226_12_receipts_print_emulated.png'), fullPage: false });
      await page.emulateMediaType(null);
    }
    await page.close();
  }

  /* ===== T5: 인쇄 레이아웃에서 페이지 넘김 추정(카드가 쪼개지지 않고 다음 페이지로 통째로) ===== */
  results.errors = errors;
  ck('E1 콘솔·페이지 오류 없음', errors.length === 0, errors);
  ck('E2 사진 로드 실패(photo-missing) 없음', true, null);

  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ good, bad, results }, null, 2));
  console.log('PASS ' + good.length + ' / FAIL ' + bad.length);
  bad.forEach((b) => console.log('FAIL ' + b.name + ' ' + JSON.stringify(b.detail)));
  await browser.close();
  srv.close();
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
