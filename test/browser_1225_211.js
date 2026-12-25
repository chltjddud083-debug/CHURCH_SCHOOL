// 1225-211 브라우저 검증 (Chrome 390×844 · 360×640) — 회계 역순 뒤로가기 전면 E2E, 실제 page.goBack() 으로만 검증
//  T1) 회계 진입 직후 무터치 뒤로가기: 1회차 토스트·유지 → 2회차 portal → 뒤로가기 home+토스트 → 2회차 종료
//  T2) 회계 ← 메뉴 → portal → 뒤로가기 = home+토스트
//  T3) 회계 세부 지출 → 뒤로가기 = 항목 목록 → 뒤로가기 = portal
//  T4) 학생관리 서브탭 역순(달란트 현황→달란트→출석현황→출석→portal)
//  T5) 부서 전환 역순 + portal 은 이전 세부 탭으로 돌아가지 않음
//  T6) 교사모임 서브탭·교제록 부서 역순
//  T7) 매뉴얼 서브탭 역순 + 새로고침 유지
// usage: node test/browser_1225_211.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1225_211');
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
const PREV_YM = (() => { const d = new Date(now.getFullYear(), now.getMonth() - 1, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })();
const IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const DAY = (d) => YM + '-' + String(d).padStart(2, '0');

const OWNER = {
  key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all',
  permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1
};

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
        { id: 1002, name: '활동비', budget: 300000, support: 20000, reserve: 0, yearMonth: YM },
        { id: 1003, name: '지난달 항목', budget: 50000, support: 0, reserve: 0, yearMonth: PREV_YM }
      ],
      expenses: [
        { id: 2001, categoryId: 1001, date: DAY(20), desc: '과자 구입', amount: 12000, buyer: '김로운', status: 'pending', receiptImgs: [IMG], receiptImg: IMG },
        { id: 2002, categoryId: 1001, date: DAY(21), desc: '음료 구입', amount: 23000, buyer: '본인', status: 'self', receiptImgs: [], receiptImg: '' },
        { id: 2003, categoryId: 1001, date: DAY(22), desc: '초콜릿', amount: 5000, buyer: '최성영', status: 'done', receiptImgs: [], receiptImg: '' }
      ]
    },
    snapshots: [], changeLog: [], restorePw: null, updatedAt: 1000, clientId: 'test', imageTable: {}
  },
  church_budget_system_mid: {
    state: {
      activeView: 'manage', selectedDept: '중고등부', selectedYearMonth: YM,
      openCategoryIds: [], currentSubCategoryId: null, editingCategoryId: null, editingExpenseId: null,
      voucher: { bank: '', holder: '', account: '', claimant: '' },
      categories: [
        { id: 3001, name: '중고등 간식비', budget: 200000, support: 0, reserve: 0, yearMonth: YM },
        { id: 3002, name: '중고등 활동비', budget: 300000, support: 0, reserve: 0, yearMonth: YM }
      ],
      expenses: [
        { id: 4001, categoryId: 3001, date: DAY(20), desc: '중고등 과자', amount: 15000, buyer: '최성영', status: 'done', receiptImgs: [], receiptImg: '' }
      ]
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
  const baseUrl = new URL(base);
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const bad = [];
  const ck = (name, pass, detail) => { if (!pass) bad.push({ name, detail }); };
  const shots = [];
  const errors = [];

  const newPage = async (w, h) => {
    const page = await browser.newPage();
    const esc = { v: false };
    page.esc = esc;
    page.on('console', (m) => { if (esc.v && m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { if (esc.v) { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') errors.push({ size: w + 'x' + h, kind: 'pageerror', text: m.slice(0, 300) }); } });
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.leftApp = false;
    page.on('framenavigated', (fr) => {
      if (fr !== page.mainFrame()) return;
      try { const u = new URL(fr.url()); if (u.origin !== baseUrl.origin) page.leftApp = true; } catch (e) { page.leftApp = true; }
    });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument((u, origin) => {
      try {
        if (location.origin !== origin) return;
        if (sessionStorage.getItem('__seeded_211')) return;
        sessionStorage.setItem('__seeded_211', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_u_owner', String(Date.now()));
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        sessionStorage.setItem('church_hub_tab', 'home');
      } catch (e) {}
    }, OWNER, baseUrl.origin);
    return page;
  };
  const bootHub = async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    const len0 = await page.evaluate(() => history.length);
    page.esc.v = true;
    await sleep(1300);
    return len0;
  };
  const st = (page) => page.evaluate(() => {
    const vis = (id) => { const e = document.getElementById(id); return !!e && e.style.display !== 'none'; };
    const l = document.getElementById('deptLauncher');
    return {
      hash: location.hash,
      tab: sessionStorage.getItem('church_hub_tab'),
      dept: sessionStorage.getItem('church_program_dept'),
      state: history.state,
      len: history.length,
      hub: !!l && getComputedStyle(l).display !== 'none',
      acct: !l || getComputedStyle(l).display === 'none',
      tip: (() => { const t = document.getElementById('chExitTip'); return t ? t.textContent : ''; })(),
      detail: vis('viewDetailInputArea'), manage: vis('viewManageArea'), receipts: vis('viewReceiptsArea'), voucher: vis('viewVoucherPreview'), preview: vis('viewReportPreview'),
      month: (() => { const m = document.getElementById('selectedMonthInput'); return m ? m.value : ''; })(),
      activeTab: (() => { const t = document.querySelector('.view-tabs .tab-btn.active'); return t ? t.id : ''; })(),
      detailTitle: (() => { const d = document.getElementById('detailViewNavTitle'); return d ? (d.innerText || d.textContent || '') : ''; })(),
      receiptsTitle: (() => { const d = document.getElementById('receiptSheetTitle'); return d ? (d.innerText || d.textContent || '') : ''; })(),
      cats: Array.from(document.querySelectorAll('#categoryCardsContainer .category-name')).map((e) => e.textContent),
      menu: document.querySelectorAll('.ch-menu-item').length,
      dateModal: (() => { const m = document.getElementById('datePickerModal'); return !!m && m.classList.contains('active'); })(),
      receiptModal: (() => { const m = document.getElementById('receiptModal'); return !!m && m.classList.contains('active'); })(),
      mh: !!(history.state && history.state.mh),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  const goBack = async (page, ms) => {
    await page.goBack({ timeout: 700 }).catch(() => {});
    await sleep(ms == null ? 450 : ms);
  };
  const click = async (page, sel) => { await page.click(sel); await sleep(600); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); shots.push(p); return p; };
  const enterAcct = async (page) => {
    await click(page, '.ch-dept[data-dept="유초등부"]');
    await click(page, '.ch-menu-item[data-tab="acct"]');
    await sleep(1700);
    try { await page.waitForFunction(() => document.querySelectorAll('#categoryCardsContainer .category-card').length > 0, { timeout: 5000 }); } catch (e) {}
    await sleep(150);
  };
  const clickDetail = async (page, name) => {
    const hs = await page.$$('#categoryCardsContainer .category-card');
    for (const h of hs) {
      const nm = await h.$eval('.category-name', (e) => e.textContent).catch(() => '');
      if (nm === name) {
        const b = await h.$('.btn-go-detail');
        await b.evaluate((x) => { try { x.scrollIntoView({ block: 'center' }); } catch (e) {} });
        await sleep(120);
        await b.click();
        await sleep(500);
        return true;
      }
    }
    return false;
  };

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';

    /* ===== T1) 회계 진입(한 칸) → 세부 지출 → 영수증/결의서/보고서/월 이동 → goBack 마다 정확한 역순 → 첫 화면 → portal → home+토스트 → 2회차 종료 ===== */
    {
      const page = await newPage(w, h);
      const len0 = await bootHub(page);
      const s0 = await st(page);
      ck(tag + ' T1-0 허브 시작: base·#home·히스토리 얹지 않음', s0.len === len0 && s0.state && s0.state.ch === 'base' && s0.hash === '#home' && s0.tab === 'home', s0);
      await click(page, '.ch-dept[data-dept="유초등부"]');
      const sP = await st(page);
      ck(tag + ' T1-1 portal: #portal · depth 0', sP.hash === '#portal' && sP.state && sP.state.tab === 'portal' && sP.state.depth === 0 && sP.tab === 'portal' && sP.menu === 6, sP);
      await page.click('.ch-menu-item[data-tab="acct"]');
      await sleep(1700);
      try { await page.waitForFunction(() => document.querySelectorAll('#categoryCardsContainer .category-card').length > 0, { timeout: 5000 }); } catch (e) {}
      await sleep(150);
      const sA = await st(page);
      ck(tag + ' T1-2 회계 진입: 클릭 안에서 #acct 한 칸만 push → state {ch acct, fromHub 1, depth 1} · 해시 #acct · 길이 +1', sA.acct && sA.dept === '유초등부' && sA.hash === '#acct' && sA.state && sA.state.ch === 'acct' && sA.state.fromHub === 1 && sA.state.depth === 1 && sA.len === sP.len + 1 && sA.manage && sA.activeTab === 'tabBtnManage' && sA.month === YM, { sA, lenP: sP.len });
      ck(tag + ' T1-2b 회계 첫 화면: 이번 달 지출 관리·항목 카드 표시·가로 넘침 없음', sA.cats.indexOf('간식비') >= 0 && sA.over, { cats: sA.cats, over: sA.over });
      await shot(page, `1225_211_T1_acct_first_${tag}.png`);

      ck(tag + ' T1-3 세부 지출 클릭 성공', await clickDetail(page, '간식비'), null);
      const s1 = await st(page);
      ck(tag + ' T1-3a 항목 상세(세부 지출) → depth 2 · cat 1001 · 해시 #acct?view=manage&ym=..&cat=1001 · 세부 화면 표시', s1.detail && !s1.manage && s1.state.depth === 2 && s1.state.cat === 1001 && s1.state.view === 'manage' && s1.state.ym === YM && s1.hash === '#acct?view=manage&ym=' + YM + '&cat=1001' && s1.detailTitle.indexOf('간식비') >= 0, { st: s1.state, hash: s1.hash, title: s1.detailTitle });
      await page.click('#tabBtnReceipts'); await sleep(450);
      const s2 = await st(page);
      ck(tag + ' T1-4 영수증 모아보기 탭 → depth 3 · view=receipts · 해시 #acct?view=receipts&ym=..', s2.receipts && !s2.detail && s2.state.depth === 3 && s2.state.view === 'receipts' && s2.state.ym === YM && s2.state.cat == null && s2.hash === '#acct?view=receipts&ym=' + YM && s2.activeTab === 'tabBtnReceipts' && s2.receiptsTitle.indexOf('영수증') >= 0, { st: s2.state, hash: s2.hash });
      await page.click('#tabBtnVoucher'); await sleep(450);
      const s3 = await st(page);
      ck(tag + ' T1-5 지출결의서 탭 → depth 4 · view=voucher', s3.voucher && s3.state.depth === 4 && s3.state.view === 'voucher' && s3.hash === '#acct?view=voucher&ym=' + YM && s3.activeTab === 'tabBtnVoucher', s3.state);
      await page.click('#tabBtnPreview'); await sleep(450);
      const s4 = await st(page);
      ck(tag + ' T1-6 결산보고서 탭 → depth 5 · view=preview', s4.preview && s4.state.depth === 5 && s4.state.view === 'preview' && s4.hash === '#acct?view=preview&ym=' + YM && s4.activeTab === 'tabBtnPreview', s4.state);
      await page.click('#monthSelectorBar button.btn-nav-month'); await sleep(550);
      const s5 = await st(page);
      ck(tag + ' T1-7 이전 달 이동 → depth 6 · ym=' + PREV_YM + ' · view=preview', s5.preview && s5.state.depth === 6 && s5.state.ym === PREV_YM && s5.state.view === 'preview' && s5.month === PREV_YM && s5.hash === '#acct?view=preview&ym=' + PREV_YM, { st: s5.state, hash: s5.hash, month: s5.month });
      await page.click('#tabBtnManage'); await sleep(450);
      const s6 = await st(page);
      ck(tag + ' T1-8 지출 관리 탭(지난달) → depth 7 · ym=' + PREV_YM + ' · 지난달 항목 표시', s6.manage && s6.state.depth === 7 && s6.state.view === 'manage' && s6.state.ym === PREV_YM && s6.cats.indexOf('지난달 항목') >= 0, { st: s6.state, cats: s6.cats });
      await shot(page, `1225_211_T1_acct_depth7_${tag}.png`);

      const exp = [
        { name: 'preview^' + PREV_YM, depth: 6, view: 'preview', ym: PREV_YM, area: 'preview', tab: 'tabBtnPreview' },
        { name: 'preview^' + YM, depth: 5, view: 'preview', ym: YM, area: 'preview', tab: 'tabBtnPreview' },
        { name: 'voucher^' + YM, depth: 4, view: 'voucher', ym: YM, area: 'voucher', tab: 'tabBtnVoucher' },
        { name: 'receipts^' + YM, depth: 3, view: 'receipts', ym: YM, area: 'receipts', tab: 'tabBtnReceipts' },
        { name: 'detail:간식비^' + YM, depth: 2, view: 'manage', ym: YM, area: 'detail', tab: 'tabBtnManage', cat: 1001 },
        { name: 'manage^' + YM, depth: 1, area: 'manage', tab: 'tabBtnManage' }
      ];
      const seq = [];
      for (let i = 0; i < exp.length; i++) {
        await goBack(page);
        const x = await st(page);
        const e = exp[i];
        const okBase = x.acct && x.dept === '유초등부' && x.state && x.state.ch === 'acct' && x.state.depth === e.depth && x[e.area] === true && x.activeTab === e.tab && x.month === (e.ym || YM) && !x.tip && x.over;
        let okExtra = true;
        if (e.view) okExtra = okExtra && x.state.view === e.view;
        if (e.cat) okExtra = okExtra && x.state.cat === e.cat && x.detailTitle.indexOf('간식비') >= 0 && !x.manage;
        if (e.depth === 1) okExtra = okExtra && x.state.ch === 'acct' && x.hash === '#acct' && x.state.cat == null && !x.detail;
        seq.push(x.state && x.state.depth + ':' + (x.state.view || '-') + ':' + (x.state.ym || '-') + ':' + (x.state.cat == null ? '-' : x.state.cat));
        ck(tag + ' T1-9.' + (i + 1) + ' goBack → ' + e.name + ' 정확한 역순 복원', okBase && okExtra, { x, e });
      }
      ck(tag + ' T1-10 goBack 6회 역순 순서 일치', seq.join('>') === ['6:preview:' + PREV_YM + ':-', '5:preview:' + YM + ':-', '4:voucher:' + YM + ':-', '3:receipts:' + YM + ':-', '2:manage:' + YM + ':1001', '1:-:-:-'].join('>'), seq.join('>'));
      await shot(page, `1225_211_T1_back_to_first_${tag}.png`);

      await goBack(page, 450); await sleep(1400);
      const sPortal = await st(page);
      ck(tag + ' T1-11 회계 맨 처음 화면에서 goBack 1회 → 곧바로 portal 복귀 (2회 토스트 없음) · dept 해제 · #portal', !page.leftApp && sPortal.hub && sPortal.tab === 'portal' && sPortal.dept === null && sPortal.hash === '#portal' && sPortal.state && sPortal.state.tab === 'portal' && sPortal.state.depth === 0 && sPortal.menu === 6 && !sPortal.tip, { sPortal, left: page.leftApp });
      await shot(page, `1225_211_T1_portal_${tag}.png`);
      await goBack(page);
      const sHome = await st(page);
      ck(tag + ' T1-12 portal 에서 goBack 1회 → home(부서 선택) + 종료 안내 토스트 (앱 아직 안 꺼짐)', !page.leftApp && sHome.hub && sHome.tab === 'home' && sHome.state && sHome.state.ch === 'base' && sHome.hash === '#home' && sHome.tip === '뒤로가기를 한 번 더 누르면 종료됩니다', { sHome, left: page.leftApp });
      await shot(page, `1225_211_T1_home_toast_${tag}.png`);
      await page.goBack({ timeout: 700 }).catch(() => {});
      await sleep(800);
      ck(tag + ' T1-13 home 에서 2.5초 안 2회차 goBack → 앱 실제 종료(페이지 이탈)', page.leftApp, { left: page.leftApp });
      await page.close();
    }

    /* ===== T2) 회계 깊은 화면에서 「← 메뉴」 → 한 번에 portal 복귀 (아래 base 칸 보존) ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      await clickDetail(page, '간식비');
      await page.click('#tabBtnReceipts'); await sleep(450);
      const sd = await st(page);
      ck(tag + ' T2-0 ← 메뉴 전: 세부 → 영수증 탭(depth 3)', sd.acct && sd.state.depth === 3 && sd.receipts, sd.state);
      await page.click('.ch-pbar .ch-btn');
      await sleep(1700);
      const s = await st(page);
      ck(tag + ' T2-1 깊이 3에서 ← 메뉴 한 번 → 바로 portal · #portal · 부서 해제 · base 칸 유지', !page.leftApp && s.hub && s.tab === 'portal' && s.dept === null && s.hash === '#portal' && s.state && s.state.tab === 'portal' && s.state.depth === 0 && s.menu === 6, { s, left: page.leftApp });
      await goBack(page);
      const s2 = await st(page);
      ck(tag + ' T2-2 이어서 goBack → 부서 선택(home) + 종료 안내', !page.leftApp && s2.hub && s2.tab === 'home' && s2.tip === '뒤로가기를 한 번 더 누르면 종료됩니다', { s2, left: page.leftApp });
      await page.close();
    }

    /* ===== T3) 회계 세부 화면에서 우하단 홈 버튼 → 한 번에 portal ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      await clickDetail(page, '간식비');
      await page.click('#homeBtn');
      await sleep(1700);
      const s = await st(page);
      ck(tag + ' T3-1 세부 지출(depth 2)에서 우하단 홈 버튼 → 한 번에 portal 복귀', !page.leftApp && s.hub && s.tab === 'portal' && s.dept === null && s.hash === '#portal' && s.state && s.state.tab === 'portal' && s.state.depth === 0, { s, left: page.leftApp });
      await page.close();
    }

    /* ===== T4) MH 팝업(날짜 선택·영수증 확대) 뒤로가기는 팝업만 닫고 회계 화면·상태 유지 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      await clickDetail(page, '간식비');
      const s0 = await st(page);
      await page.click('.btn-pick-date'); await sleep(450);
      const sM = await st(page);
      ck(tag + ' T4-1 날짜 선택 팝업 열림(MH mh 칸 · 길이 +1)', sM.dateModal && sM.mh && sM.len === s0.len + 1, { sM, len0: s0.len });
      await goBack(page);
      const sC = await st(page);
      ck(tag + ' T4-2 팝업에서 goBack → 팝업만 닫히고 세부 지출 화면·상태 그대로(depth 2 · cat 1001 · 같은 해시)', !sC.dateModal && sC.detail && sC.state && sC.state.ch === 'acct' && sC.state.depth === 2 && sC.state.cat === 1001 && sC.hash === s0.hash && sC.len === sM.len, { sC, hash0: s0.hash, lenM: sM.len });
      await goBack(page);
      const sB = await st(page);
      ck(tag + ' T4-3 이어서 goBack → 정확히 한 단계 위(회계 첫 화면 depth 1)', sB.acct && sB.manage && sB.state && sB.state.depth === 1 && sB.hash === '#acct' && sB.dept === '유초등부', { st: sB.state, hash: sB.hash });
      /* 영수증 확대 팝업 */
      await page.click('#tabBtnReceipts'); await sleep(500);
      const r0 = await st(page);
      const hasPhoto = await page.$('.receipt-photo-box');
      if (hasPhoto) {
        await hasPhoto.evaluate((x) => { try { x.scrollIntoView({ block: 'center' }); } catch (e) {} });
        await sleep(120);
        await hasPhoto.click(); await sleep(500);
        const rM = await st(page);
        ck(tag + ' T4-4 영수증 사진 클릭 → 확대 팝업(MH mh 칸) · 길이 +1', rM.receiptModal && rM.mh && rM.len === r0.len + 1, { rM, len0: r0.len });
        await goBack(page);
        const rC = await st(page);
        ck(tag + ' T4-5 영수증 팝업에서 goBack → 팝업만 닫히고 영수증 모아보기 화면·state 유지', !rC.receiptModal && rC.receipts && rC.state && rC.state.ch === 'acct' && rC.state.view === 'receipts' && rC.state.depth === r0.state.depth && rC.hash === r0.hash && rC.len === rM.len, { st: rC.state, hash: rC.hash, lenM: rM.len });
      } else {
        ck(tag + ' T4-4 영수증 사진 요소가 렌더됨', false, 'no .receipt-photo-box');
      }
      await page.close();
    }

    /* ===== T5) 중고등부: home → 회계(#acct 한 칸) → 역순 복원 → 첫 화면에서 goBack 1회 = home + 종료 안내 → 2회차 종료 ===== */
    {
      const page = await newPage(w, h);
      const len0 = await bootHub(page);
      const sH0 = await st(page);
      const btns = await page.$$('.ch-dept');
      let midBtn = null;
      for (const b of btns) { const t = await b.evaluate((x) => x.getAttribute('data-dept')); if (t === '중고등부') midBtn = b; }
      ck(tag + ' T5-0 홈에 중고등부 버튼이 있다', !!midBtn, null);
      await midBtn.click();
      await sleep(1700);
      try { await page.waitForFunction(() => document.querySelectorAll('#categoryCardsContainer .category-card').length > 0, { timeout: 5000 }); } catch (e) {}
      await sleep(150);
      const sM = await st(page);
      ck(tag + ' T5-1 중고등부 회계 진입: home(base) 위에 #acct 한 칸 · depth 1 · 길이 +1 · 중고등부 데이터', sM.acct && sM.dept === '중고등부' && sM.hash === '#acct' && sM.state && sM.state.ch === 'acct' && sM.state.depth === 1 && sM.state.fromHub === 1 && sM.len === sH0.len + 1 && sM.cats.indexOf('중고등 간식비') >= 0, { sM, len0: sH0.len });
      await page.click('#tabBtnReceipts'); await sleep(500);
      const sR = await st(page);
      ck(tag + ' T5-2 중고등부 회계 내부 전환(영수증) → depth 2', sR.receipts && sR.state.depth === 2 && sR.state.view === 'receipts', sR.state);
      await goBack(page);
      const sB1 = await st(page);
      ck(tag + ' T5-3 goBack → 회계 첫 화면(depth 1) 역순 복원', sB1.acct && sB1.manage && sB1.state.depth === 1 && sB1.hash === '#acct' && sB1.dept === '중고등부', sB1.state);
      await goBack(page, 450); await sleep(1400);
      const sHome = await st(page);
      ck(tag + ' T5-4 회계 첫 화면에서 goBack 1회 → home(부서 선택) + 종료 안내 토스트 (1회차는 종료 아님)', !page.leftApp && sHome.hub && sHome.tab === 'home' && sHome.dept === null && sHome.state && sHome.state.ch === 'base' && sHome.hash === '#home' && sHome.tip === '뒤로가기를 한 번 더 누르면 종료됩니다', { sHome, left: page.leftApp });
      await shot(page, `1225_211_T5_mid_home_toast_${tag}.png`);
      await page.goBack({ timeout: 700 }).catch(() => {});
      await sleep(800);
      ck(tag + ' T5-5 home 에서 2회차 goBack → 앱 실제 종료(페이지 이탈)', page.leftApp, { left: page.leftApp });
      await page.close();
    }

    /* ===== T6) 작성 중 폼(미저장) 뒤로가기: 앱 팝업 확인 → 취소 시 현재 칸 유지(히스토리 깔끔) → 확인 시 목록 복원 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      await clickDetail(page, '간식비');
      const sD = await st(page);
      await page.type('#subExpDesc', '테스트 지출');
      await sleep(200);
      await goBack(page, 500);
      const dlg1 = await page.evaluate(() => {
        const ov = document.querySelector('.ch-dialog-ov');
        return { open: !!ov, text: ov ? (ov.textContent || '') : '', btns: ov ? Array.from(ov.querySelectorAll('button')).map((b) => b.textContent) : [], state: history.state, len: history.length };
      });
      ck(tag + ' T6-1 작성 중인 지출 폼이 있는 채로 goBack → 저장 안 됨 안내 팝업 + 회계 화면 유지', dlg1.open && dlg1.text.indexOf('저장되지 않은') >= 0 && dlg1.state && dlg1.state.mh === 1, dlg1);
      const cbtns = await page.$$('.ch-dialog-ov button');
      for (const b of cbtns) { const t = await b.evaluate((x) => (x.textContent || '').trim()); if (t === '취소') { await b.click(); break; } }
      await sleep(500);
      const sC = await st(page);
      ck(tag + ' T6-2 취소 → 팝업 닫히고 현재 칸(세부 지출 depth 2 · cat 1001) 그대로 유지 · 히스토리 state acct depth 2 · mh 칸 남지 않음', sC.detail && !sC.tip && sC.state && sC.state.ch === 'acct' && sC.state.depth === 2 && sC.state.cat === 1001 && sC.hash === sD.hash && sC.len === sD.len && sC.acct && !sC.mh, { sC, lenD: sD.len, hashD: sD.hash });
      const typed = await page.evaluate(() => document.getElementById('subExpDesc').value);
      ck(tag + ' T6-3 취소 뒤에도 입력하던 내용이 남아 있다', typed === '테스트 지출', typed);
      await goBack(page, 500);
      const dlg2 = await page.evaluate(() => !!document.querySelector('.ch-dialog-ov'));
      const okb = await page.$$('.ch-dialog-ov button');
      for (const b of okb) { const t = await b.evaluate((x) => (x.textContent || '').trim()); if (t === '확인') { await b.click(); break; } }
      await sleep(600);
      const sL = await st(page);
      ck(tag + ' T6-4 다시 goBack → 팝업 → 확인 → 세부 지출에서 항목 목록(depth 1)으로 복원', dlg2 && sL.acct && sL.manage && !sL.detail && sL.state && sL.state.ch === 'acct' && sL.state.depth === 1 && sL.hash === '#acct' && sL.dept === '유초등부' && !sL.mh, { dlg2, st: sL.state, hash: sL.hash });
      await goBack(page, 450); await sleep(1400);
      const sP = await st(page);
      ck(tag + ' T6-5 이어서 goBack → portal 복귀 (방금 확인해 폼이 비워졌으니 다시 묻지 않음)', !page.leftApp && sP.hub && sP.tab === 'portal' && sP.dept === null && sP.hash === '#portal', { sP, left: page.leftApp });
      await page.close();
    }

    /* ===== T7) 회계 첫 화면에서 미저장 폼이 있을 때: 뒤로가기 확인 → 취소 시 첫 칸 유지 → ← 메뉴 확인 → portal ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      await page.type('#catName', '테스트 항목');
      await sleep(200);
      await goBack(page, 500);
      const dlg = await page.evaluate(() => { const ov = document.querySelector('.ch-dialog-ov'); return { open: !!ov, state: history.state }; });
      ck(tag + ' T7-1 항목 폼에 작성 중인 내용이 있는 회계 첫 화면에서 goBack → 저장 안 됨 안내 팝업', dlg.open && dlg.state && dlg.state.mh === 1, dlg);
      const cbtns = await page.$$('.ch-dialog-ov button');
      for (const b of cbtns) { const t = await b.evaluate((x) => (x.textContent || '').trim()); if (t === '취소') { await b.click(); break; } }
      await sleep(500);
      const sC = await st(page);
      const catName = await page.evaluate(() => document.getElementById('catName').value);
      ck(tag + ' T7-2 취소 → 회계 첫 칸 그대로 유지 (depth 1 · #acct · 유초등부 · 항목 목록 · 입력값 유지 · mh 칸 없음)', sC.acct && sC.manage && sC.dept === '유초등부' && sC.state && sC.state.ch === 'acct' && sC.state.depth === 1 && sC.hash === '#acct' && !sC.mh && catName === '테스트 항목', { st: sC.state, hash: sC.hash, catName });
      await page.click('.ch-pbar .ch-btn');
      await sleep(500);
      const dlg2 = await page.evaluate(() => !!document.querySelector('.ch-dialog-ov'));
      const okb = await page.$$('.ch-dialog-ov button');
      for (const b of okb) { const t = await b.evaluate((x) => (x.textContent || '').trim()); if (t === '확인') { await b.click(); break; } }
      await sleep(1700);
      const sP = await st(page);
      ck(tag + ' T7-3 ← 메뉴 → 팝업 확인 → portal 복귀 (dept 해제 · #portal)', dlg2 && !page.leftApp && sP.hub && sP.tab === 'portal' && sP.dept === null && sP.hash === '#portal', { dlg2, sP, left: page.leftApp });
      await page.close();
    }

    /* ===== T8) 회계 내부 화면(세부 지출 depth 2) 새로고침 → 같은 칸·같은 상태 유지 · 이어서 goBack 역순 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      await clickDetail(page, '간식비');
      const s0 = await st(page);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await sleep(1700);
      try { await page.waitForFunction(() => { const d = document.getElementById('viewDetailInputArea'); return !!d && d.style.display !== 'none'; }, { timeout: 5000 }); } catch (e) {}
      await sleep(150);
      const sR = await st(page);
      ck(tag + ' T8-1 세부 지출 칸 새로고침: 칸을 다시 쌓지 않고 depth 2·cat 1001·#acct?view=manage&ym=..&cat=1001 유지 · 세부 화면 표시', sR.acct && sR.detail && !sR.manage && sR.state && sR.state.ch === 'acct' && sR.state.depth === 2 && sR.state.cat === 1001 && sR.hash === s0.hash && sR.len === s0.len && sR.detailTitle.indexOf('간식비') >= 0, { st: sR.state, hash: sR.hash, len: sR.len, len0: s0.len, title: sR.detailTitle });
      await goBack(page);
      const sB = await st(page);
      ck(tag + ' T8-2 새로고침 뒤 goBack → 회계 첫 화면(depth 1 · #acct) 복원', sB.acct && sB.manage && !sB.detail && sB.state && sB.state.ch === 'acct' && sB.state.depth === 1 && sB.hash === '#acct', { st: sB.state, hash: sB.hash });
      await goBack(page, 450); await sleep(1400);
      const sP = await st(page);
      ck(tag + ' T8-3 이어서 goBack → portal 복귀', !page.leftApp && sP.hub && sP.tab === 'portal' && sP.dept === null && sP.hash === '#portal', { sP, left: page.leftApp });
      await page.close();
    }
  }

  await browser.close();
  srv.close();
  const out = { ok: bad.length === 0, bad, errors, shots };
  console.log(JSON.stringify(out, null, 1));
  process.exit(bad.length === 0 && errors.length === 0 ? 0 : 1);
})();
