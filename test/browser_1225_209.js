// 1225-209 브라우저 검증 (Chrome 390×844 · 360×640) — 실제 page.goBack() 으로만 검증
//  A) 허브 방문 역순: 클릭 이동 → page.goBack() 연속 → 역순 복귀 (해시도 함께) / 로드 때 pushState 없음
//  B) 새로고침 뒤 역순: portal → sunday → portal → student → reload → goBack → portal → sunday → portal
//  C) 회계 뒤로가기: 터치(제스처=안전판) → 세부 지출 → goBack → 항목 목록 → goBack 1회차 토스트·유지 → 2회차 portal
//  D) 회계에서 ← 메뉴 / 우하단 홈 버튼 → 한 번에 portal
//  E) 회계 로드 직후 터치 없이 goBack → 앱 밖으로 이탈하지 않고 안전하게 portal (Android Chrome 개입 대응)
// usage: node test/browser_1225_209.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1225_209');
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
    /* 로그인된 세션으로 앱을 처음 여는 것과 같게: 첫 문서에서만(리로드 때는 다시 건드리지 않게) 세션을 채운다 */
    await page.evaluateOnNewDocument((u, origin) => {
      try {
        if (location.origin !== origin) return;
        if (sessionStorage.getItem('__seeded_209')) return;
        sessionStorage.setItem('__seeded_209', '1');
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
  const st = (page) => page.evaluate(() => ({
    hash: location.hash,
    tab: sessionStorage.getItem('church_hub_tab'),
    dept: sessionStorage.getItem('church_program_dept'),
    state: history.state,
    len: history.length,
    hub: (() => { const l = document.getElementById('deptLauncher'); return !!l && getComputedStyle(l).display !== 'none'; })(),
    acct: (() => { const l = document.getElementById('deptLauncher'); return !l || getComputedStyle(l).display === 'none'; })(),
    tip: (() => { const t = document.getElementById('chExitTip'); return t ? t.textContent : ''; })(),
    detail: (() => { const d = document.getElementById('viewDetailInputArea'); return !!d && d.style.display !== 'none'; })(),
    manage: (() => { const d = document.getElementById('viewManageArea'); return !!d && d.style.display !== 'none'; })(),
    menu: document.querySelectorAll('.ch-menu-item').length,
    over: document.documentElement.scrollWidth <= innerWidth + 1
  }));
  const goBack = async (page) => {
    await page.goBack({ timeout: 700 }).catch(() => {});
    await sleep(450);
  };
  const click = async (page, sel) => { await page.click(sel); await sleep(600); };
  const pushTab = async (page, t) => { await page.evaluate((x) => window.NAV.push(x), t); await sleep(250); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); shots.push(p); return p; };
  const enterAcct = async (page) => {
    await click(page, '.ch-dept[data-dept="유초등부"]');            // home → portal (실제 클릭)
    await click(page, '.ch-menu-item[data-tab="acct"]');             // portal → 회계 (실제 클릭 → #acct push + reload)
    await sleep(1300);
  };

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';

    /* ===== A) 허브: 실제 클릭 이동 → page.goBack() 역순 (해시 포함) ===== */
    {
      const page = await newPage(w, h);
      const len0 = await bootHub(page);
      const s0 = await st(page);
      ck(tag + ' A0 허브 시작: 로드 때 히스토리를 얹지 않는다(길이 그대로 · base · #home)', s0.len === len0 && s0.state && s0.state.ch === 'base' && s0.hash === '#home' && s0.tab === 'home', { s0, len0 });

      await click(page, '.ch-dept[data-dept="유초등부"]');
      const s1 = await st(page);
      ck(tag + ' A1 portal 클릭 → 해시 #portal · state tab=portal', s1.hash === '#portal' && s1.state && s1.state.tab === 'portal' && s1.tab === 'portal' && s1.menu === 6, s1);
      await click(page, '.ch-menu-item[data-tab="sunday"]');
      const s2 = await st(page);
      ck(tag + ' A2 sunday 클릭 → 해시 #sunday', s2.hash === '#sunday' && s2.state && s2.state.tab === 'sunday' && s2.tab === 'sunday', s2);
      await click(page, '.ch-back');                      // ← 메뉴 → portal
      await click(page, '.ch-menu-item[data-tab="student"]');
      const s3 = await st(page);
      ck(tag + ' A3 student 클릭 → 해시 #student', s3.hash === '#student' && s3.state && s3.state.tab === 'student' && s3.tab === 'student', s3);
      await click(page, '.ch-back');
      await click(page, '.ch-menu-item[data-tab="event"]');
      const s4 = await st(page);
      ck(tag + ' A4 event 클릭 → 해시 #event', s4.hash === '#event' && s4.state && s4.state.tab === 'event', s4);
      await shot(page, `1225_209_A_event_${tag}.png`);

      const seq = [], hseq = [];
      for (let i = 0; i < 5; i++) { await goBack(page); const s = await st(page); seq.push(s.tab); hseq.push(s.hash); }
      ck(tag + ' A5 page.goBack() ×5 = 실제 방문의 역순(portal→student→portal→sunday→portal) + 해시도 역순', seq.join('>') === 'portal>student>portal>sunday>portal' && hseq.join('>') === '#portal>#student>#portal>#sunday>#portal', { seq: seq.join('>'), hseq: hseq.join('>') });
      await goBack(page);                                // → home(base) 종료 안내
      const sHome = await st(page);
      ck(tag + ' A6 한 번 더 뒤로가기 → 부서 선택(home)으로 가며 종료 안내 토스트', sHome.tab === 'home' && sHome.state && sHome.state.ch === 'base' && sHome.tip.indexOf('한 번 더 누르면 종료') >= 0 && !page.leftApp, { tab: sHome.tab, tip: sHome.tip, left: page.leftApp });
      await page.close();
    }

    /* ===== A2) 클릭 없이 탭만 연속 이동(portal→sunday→student→event) → goBack ×3 = student→sunday→portal ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="유초등부"]');
      await pushTab(page, 'sunday'); await pushTab(page, 'student'); await pushTab(page, 'event');
      const a = await st(page);
      ck(tag + ' A2-1 이동 순서대로 해시 #event · state tab=event', a.hash === '#event' && a.state && a.state.tab === 'event', a);
      const seq = [];
      for (let i = 0; i < 3; i++) { await goBack(page); seq.push((await st(page)).tab); }
      ck(tag + ' A2-2 page.goBack() ×3 → student → sunday → portal 정확히 역순', seq.join('>') === 'student>sunday>portal', seq.join('>'));
      await page.close();
    }

    /* ===== B) 새로고침 뒤 역순 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="유초등부"]');      // #portal
      await click(page, '.ch-menu-item[data-tab="sunday"]');    // #sunday
      await click(page, '.ch-back');                            // #portal
      await click(page, '.ch-menu-item[data-tab="student"]');   // #student
      const before = await st(page);
      const lenBefore = before.len;
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await sleep(1300);
      const afterReload = await st(page);
      ck(tag + ' B1 새로고침: 칸을 다시 쌓지 않고(길이 그대로) student·#student 유지', afterReload.tab === 'student' && afterReload.hash === '#student' && afterReload.len === lenBefore && afterReload.state && afterReload.state.ch === 1 && afterReload.state.tab === 'student', { before: { len: lenBefore }, after: afterReload });
      const seq = [], hseq = [];
      for (let i = 0; i < 3; i++) { await goBack(page); const s = await st(page); seq.push(s.tab); hseq.push(s.hash); }
      ck(tag + ' B2 새로고침 뒤 page.goBack(): portal → sunday → portal (해시도 함께)', seq.join('>') === 'portal>sunday>portal' && hseq.join('>') === '#portal>#sunday>#portal', { seq: seq.join('>'), hseq: hseq.join('>') });
      await shot(page, `1225_209_B_after_reload_back_${tag}.png`);
      await page.close();
    }

    /* ===== C) 회계 뒤로가기: 세부 → 목록 → 1회차 토스트 → 2회차 portal ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="유초등부"]');   // #portal
      const atPortal = await st(page);
      await click(page, '.ch-menu-item[data-tab="acct"]');   // #acct (클릭 제스처) + reload
      await sleep(1500);
      const sAcct = await st(page);
      ck(tag + ' C1 회계 진입: 해시 #acct · state ch:acct · 회계 화면 · 히스토리 1칸만 늘어남(로드 때 안전판 얹지 않음)', sAcct.hash === '#acct' && sAcct.state && sAcct.state.ch === 'acct' && sAcct.dept === '유초등부' && sAcct.acct && sAcct.len === atPortal.len + 1, { sAcct, atPortalLen: atPortal.len });

      /* 세부 지출로 진입 (실제 클릭 = 터치 제스처 → 안전판 #acct-guard) */
      await page.evaluate(() => {
        const card = Array.from(document.querySelectorAll('#categoryCardsContainer .category-card')).find((c) => (c.querySelector('.category-name') || {}).textContent === '간식비');
        const btn = card && card.querySelector('.btn-go-detail');
        if (btn) btn.scrollIntoView({ block: 'center' });
      });
      await sleep(150);
      await page.click('#categoryCardsContainer .category-card .btn-go-detail');
      await sleep(500);
      const sDetail = await st(page);
      ck(tag + ' C2 세부 지출 진입: 터치(제스처)에서 안전판 #acct-guard 한 칸 + 세부 화면', sDetail.detail && sDetail.hash === '#acct-guard' && sDetail.state && sDetail.state.ch === 'acctGuard', sDetail);
      await shot(page, `1225_209_C_detail_${tag}.png`);

      await goBack(page);
      const sList = await st(page);
      ck(tag + ' C3 세부에서 page.goBack() → 항목 목록으로 복귀 (토스트 없음 · 회계 유지)', sList.manage && !sList.detail && !sList.tip && sList.dept === '유초등부' && sList.hash === '#acct', sList);

      await goBack(page);
      const s1st = await st(page);
      ck(tag + ' C4 항목 목록에서 page.goBack() 1회차 → 안내 토스트 + 회계 유지(앱 이탈 없음)', s1st.tip === '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다' && s1st.dept === '유초등부' && !s1st.hub && !page.leftApp, s1st);
      await shot(page, `1225_209_C_toast_${tag}.png`);

      await goBack(page);   // 2.5초 안 2회차 → portal (reload)
      await sleep(1400);
      const sPortal = await st(page);
      ck(tag + ' C5 2회차 page.goBack()(2.5초 안) → 유초등부 메뉴(portal)로 이동 · 해시 #portal · 부서 해제', sPortal.hub && sPortal.tab === 'portal' && sPortal.dept === null && sPortal.hash === '#portal' && sPortal.menu === 6 && !page.leftApp, sPortal);
      await shot(page, `1225_209_C_portal_${tag}.png`);
      await page.close();
    }

    /* ===== D) 회계에서 ← 메뉴 / 우하단 홈 버튼 → 한 번에 portal ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      const sD0 = await st(page);
      ck(tag + ' D0 회계 화면 진입', sD0.acct && sD0.dept === '유초등부' && sD0.hash === '#acct', sD0);
      await page.click('.ch-pbar .ch-btn');
      await sleep(1400);
      const sD1 = await st(page);
      ck(tag + ' D1 회계에서 ← 메뉴 클릭 한 번 → 바로 portal', sD1.hub && sD1.tab === 'portal' && sD1.dept === null && sD1.hash === '#portal' && !page.leftApp, sD1);

      await click(page, '.ch-menu-item[data-tab="acct"]');
      await sleep(1500);
      const sD2 = await st(page);
      ck(tag + ' D2 다시 회계 진입', sD2.acct && sD2.dept === '유초등부', sD2);
      await page.click('#homeBtn');
      await sleep(1400);
      const sD3 = await st(page);
      ck(tag + ' D3 회계에서 우하단 홈 버튼 클릭 한 번 → 바로 portal', sD3.hub && sD3.tab === 'portal' && sD3.dept === null && !page.leftApp, sD3);
      await shot(page, `1225_209_D_home_btn_portal_${tag}.png`);
      await page.close();
    }

    /* ===== E) 회계 로드 직후 터치 없이 page.goBack() → 이탈 없이 portal로 안전하게 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      const sE0 = await st(page);
      ck(tag + ' E0 회계 로드 직후: 터치 전 state 는 ch:acct · 해시 #acct (안전판 얹지 않음)', sE0.state && sE0.state.ch === 'acct' && sE0.hash === '#acct' && sE0.dept === '유초등부', sE0);
      await goBack(page);
      const sE1 = await st(page);
      ck(tag + ' E1 터치 없이 page.goBack() 1회차: 앱 밖으로 이탈하지 않고 회계 유지 + 안내 토스트', !page.leftApp && sE1.dept === '유초등부' && !sE1.hub && sE1.tip === '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다', { sE1, left: page.leftApp });
      await goBack(page);
      await sleep(1400);
      const sE2 = await st(page);
      ck(tag + ' E2 이어서 page.goBack() 2회차: 안전하게 portal(유초등부 메뉴)로 돌아온다 (about:blank 등 외부 이탈 없음)', !page.leftApp && sE2.hub && sE2.tab === 'portal' && sE2.dept === null && sE2.menu === 6, { sE2, left: page.leftApp });
      await shot(page, `1225_209_E_safe_portal_${tag}.png`);
      await page.close();
    }
  }

  await browser.close();
  srv.close();
  const out = { ok: bad.length === 0, bad, shots, errors };
  console.log(JSON.stringify(out, null, 1));
  process.exit(bad.length === 0 && errors.length === 0 ? 0 : 1);
})();
