// 1225-210 브라우저 검증 (Chrome 390×844 · 360×640) — 실제 page.goBack() 으로만 검증
//  T1) 회계 진입 직후 무터치 뒤로가기: 1회차 토스트·유지 → 2회차 portal → 뒤로가기 home+토스트 → 2회차 종료
//  T2) 회계 ← 메뉴 → portal → 뒤로가기 = home+토스트
//  T3) 회계 세부 지출 → 뒤로가기 = 항목 목록 → 뒤로가기 = portal
//  T4) 학생관리 서브탭 역순(달란트 현황→달란트→출석현황→출석→portal)
//  T5) 부서 전환 역순 + portal 은 이전 세부 탭으로 돌아가지 않음
//  T6) 교사모임 서브탭·교제록 부서 역순
//  T7) 매뉴얼 서브탭 역순 + 새로고침 유지
// usage: node test/browser_1225_210.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1225_210');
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
        if (sessionStorage.getItem('__seeded_210')) return;
        sessionStorage.setItem('__seeded_210', '1');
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
    await click(page, '.ch-menu-item[data-tab="acct"]');             // portal → 회계 (실제 클릭 → #acct·#acct-guard push + reload)
    await sleep(1300);
  };

  /* 화면 안 서브 상태 키 읽기 */
  const sst = (page) => page.evaluate(() => ({
    div: sessionStorage.getItem('church_div'),
    stuTab: sessionStorage.getItem('church_stu_tab'),
    tchTab: sessionStorage.getItem('church_tchr_tab_v2'),
    fell: sessionStorage.getItem('church_tchr_fell_div'),
    manDiv: sessionStorage.getItem('church_manual_div'),
    manCat: sessionStorage.getItem('church_manual_cat'),
    admTab: sessionStorage.getItem('church_admin_tab'),
    hash: location.hash,
    tab: sessionStorage.getItem('church_hub_tab'),
    len: history.length,
    state: history.state
  }));
  /* 실제 마우스 클릭(제스처)으로 selector 안의 글자에 맞는 버튼을 누른다 */
  const clickBtn = async (page, sel, txt) => {
    const hs = await page.$$(sel);
    for (const h of hs) {
      const t = await h.evaluate((x) => (x.textContent || '').replace(/\s+/g, ''));
      if (t.indexOf(txt) >= 0) {
        await h.evaluate((x) => { try { x.scrollIntoView({ block: 'center' }); } catch (e) {} });
        await h.click();
        await sleep(420);
        return true;
      }
    }
    return false;
  };

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';

    /* ===== T1) 회계 진입 직후 무터치 뒤로가기 (메인 버그): 1회차 토스트·유지 → 2회차 portal → 뒤로가기 = home(부서 선택)+토스트 → 2회차 = 종료 ===== */
    {
      const page = await newPage(w, h);
      const len0 = await bootHub(page);
      const s0 = await st(page);
      ck(tag + ' T1-0 허브 시작: base·#home·히스토리 안 얹음', s0.len === len0 && s0.state && s0.state.ch === 'base' && s0.hash === '#home' && s0.tab === 'home', s0);
      await click(page, '.ch-dept[data-dept="유초등부"]');           // home → portal
      const sP = await st(page);
      ck(tag + ' T1-1 portal: #portal · depth 0', sP.hash === '#portal' && sP.state && sP.state.tab === 'portal' && sP.state.depth === 0 && sP.tab === 'portal' && sP.menu === 6, sP);
      await page.click('.ch-menu-item[data-tab="acct"]');
      await sleep(1600);
      const sA = await st(page);
      ck(tag + ' T1-2 회계 진입: 클릭 안에서 #acct + #acct-guard 두 칸 push → state acctGuard · 해시 #acct-guard', sA.acct && sA.dept === '유초등부' && sA.hash === '#acct-guard' && sA.state && sA.state.ch === 'acctGuard' && sA.state.fromHub === 1 && sA.len === sP.len + 2, { sA, lenP: sP.len });
      await goBack(page);                                            // 무터치 즉시 뒤로가기 1회차
      const sA1 = await st(page);
      ck(tag + ' T1-3 무터치 즉시 뒤로가기 1회차: 앱 이탈 없이 회계 유지 + 안내 토스트', !page.leftApp && sA1.acct && sA1.dept === '유초등부' && sA1.tip === '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다' && sA1.hash === '#acct', { sA1, left: page.leftApp });
      await shot(page, `1225_210_T1_acct_toast_${tag}.png`);
      await goBack(page);                                            // 2.5초 안 2회차 → portal
      await sleep(1400);
      const sA2 = await st(page);
      ck(tag + ' T1-4 2회차 뒤로가기(2.5초 안) → 유초등부 메뉴(portal) 복귀 · #portal · 부서 해제', !page.leftApp && sA2.hub && sA2.tab === 'portal' && sA2.dept === null && sA2.hash === '#portal' && sA2.menu === 6, { sA2, left: page.leftApp });
      await shot(page, `1225_210_T1_portal_${tag}.png`);
      await goBack(page);                                            // portal → home(부서 선택) + 종료 안내
      const sA3 = await st(page);
      ck(tag + ' T1-5 portal에서 뒤로가기 → 곧바로 부서 선택(home) + 종료 안내 토스트(앱 안 꺼짐)', !page.leftApp && sA3.tab === 'home' && sA3.state && sA3.state.ch === 'base' && sA3.hash === '#home' && sA3.tip === '뒤로가기를 한 번 더 누르면 종료됩니다', { sA3, left: page.leftApp });
      await shot(page, `1225_210_T1_home_toast_${tag}.png`);
      await goBack(page);                                            // 2.5초 안 2회차 → 종료
      await sleep(350);
      ck(tag + ' T1-6 home에서 2.5초 안 2회차 뒤로가기 → 앱 실제 종료(페이지 이탈)', page.leftApp, { left: page.leftApp });
      await page.close();
    }

    /* ===== T2) 회계에서 「← 메뉴」 → portal, 뒤로가기는 home(부서 선택)+토스트 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      await page.click('.ch-pbar .ch-btn');
      await sleep(1500);
      const s = await st(page);
      ck(tag + ' T2-1 회계에서 ← 메뉴 한 번 → 바로 portal · #portal · 아래 base 칸 유지', !page.leftApp && s.hub && s.tab === 'portal' && s.dept === null && s.hash === '#portal', s);
      await goBack(page);
      const s2 = await st(page);
      ck(tag + ' T2-2 이어서 뒤로가기 → 부서 선택(home) + 종료 안내 (앱 이탈 없음)', !page.leftApp && s2.tab === 'home' && s2.tip === '뒤로가기를 한 번 더 누르면 종료됩니다', { s2, left: page.leftApp });
      await page.close();
    }

    /* ===== T3) 회계 세부 지출 → 뒤로가기는 항목 목록 우선 → 다음 뒤로가기는 portal ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await enterAcct(page);
      await page.evaluate(() => {
        const card = Array.from(document.querySelectorAll('#categoryCardsContainer .category-card')).find((c) => (c.querySelector('.category-name') || {}).textContent === '간식비');
        const btn = card && card.querySelector('.btn-go-detail');
        if (btn) btn.scrollIntoView({ block: 'center' });
      });
      await sleep(150);
      await page.click('#categoryCardsContainer .category-card .btn-go-detail');
      await sleep(500);
      const sd = await st(page);
      ck(tag + ' T3-1 세부 지출 진입', sd.detail && sd.dept === '유초등부', sd);
      await goBack(page);
      const sl = await st(page);
      ck(tag + ' T3-2 세부에서 뒤로가기 → 항목 목록 복귀 (회계 유지 · 토스트 없음)', sl.manage && !sl.detail && !sl.tip && sl.dept === '유초등부', sl);
      await goBack(page);
      await sleep(1400);
      const sp = await st(page);
      ck(tag + ' T3-3 목록에서 뒤로가기 → portal 복귀 (앱 이탈 없음)', !page.leftApp && sp.hub && sp.tab === 'portal' && sp.dept === null && sp.menu === 6, { sp, left: page.leftApp });
      await page.close();
    }

    /* ===== T4) 학생관리 안 서브탭 역순: 출석 → 출석현황 → 달란트 → 달란트 현황 → 학생 명단 → goBack ×5 = 역순 → portal ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="유초등부"]');
      await click(page, '.ch-menu-item[data-tab="student"]');
      await sleep(900);
      const s0 = await sst(page);
      ck(tag + ' T4-0 학생관리 진입: 첫 서브탭=출석(att)·기본 부서(kinder) · 해시에 서브 상태', s0.tab === 'student' && s0.stuTab === 'att' && s0.div === 'kinder' && s0.hash.indexOf('#student?') === 0 && s0.hash.indexOf('church_stu_tab=att') >= 0 && s0.hash.indexOf('church_div=kinder') >= 0 && s0.state && s0.state.sub && s0.state.sub.church_stu_tab === 'att' && s0.state.sub.church_div === 'kinder', s0);
      const c1 = await clickBtn(page, '.ch-stu-subtabs button', '출석현황');
      const s1 = await sst(page);
      const c2 = await clickBtn(page, '.ch-stu-tabs button', '달란트');
      const s2 = await sst(page);
      const c3 = await clickBtn(page, '.ch-stu-subtabs button', '달란트현황');
      const s3 = await sst(page);
      const c4 = await clickBtn(page, '.ch-stu-tabs button', '학생명단');
      const s4 = await sst(page);
      ck(tag + ' T4-1 클릭으로 서브탭 전환: stat → tal → rank → roster 가 히스토리(state.sub·해시)에 쌓인다', c1 && c2 && c3 && c4 && s1.stuTab === 'stat' && s2.stuTab === 'tal' && s3.stuTab === 'rank' && s4.stuTab === 'roster' && s4.state && s4.state.sub && s4.state.sub.church_stu_tab === 'roster' && s4.hash.indexOf('church_stu_tab=roster') >= 0 && s4.len > s0.len, { s0, s1, s2, s3, s4 });
      await shot(page, `1225_210_T4_roster_${tag}.png`);
      const seq = [];
      for (let i = 0; i < 5; i++) { await goBack(page); const x = await sst(page); seq.push(x.tab === 'student' ? x.stuTab : x.tab); }
      ck(tag + ' T4-2 page.goBack() ×5 → 달란트 현황 → 달란트 → 출석현황 → 출석 → 유초등부 메뉴(portal) 정확히 역순', seq.join('>') === 'rank>tal>stat>att>portal', seq.join('>'));
      const sr = await sst(page);
      ck(tag + ' T4-3 맨 처음 서브탭 다음 뒤로가기는 portal (해시 #portal)', sr.tab === 'portal' && sr.hash === '#portal', sr);
      await goBack(page);
      const sh = await st(page);
      ck(tag + ' T4-4 portal에서 뒤로가기 → 부서 선택(home) + 종료 안내', sh.tab === 'home' && sh.tip === '뒤로가기를 한 번 더 누르면 종료됩니다' && !page.leftApp, sh);
      await page.close();
    }

    /* ===== T5) 부서 전환(유치부↔초등부) 역순 + portal 은 이전 세부 탭으로 돌아가지 않는다 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="유초등부"]');
      await click(page, '.ch-menu-item[data-tab="student"]');
      await sleep(800);
      const d0 = await sst(page);
      const k1 = await clickBtn(page, '.ch-div button', '초등부');
      const d1 = await sst(page);
      const k2 = await clickBtn(page, '.ch-div button', '유치부');
      const d2 = await sst(page);
      ck(tag + ' T5-1 부서 전환 초등부→유치부가 히스토리에 쌓인다', k1 && k2 && d0.div === 'kinder' && d1.div === 'elem' && d2.div === 'kinder' && d2.len === d0.len + 2, { d0, d1, d2 });
      await goBack(page);
      const b1 = await sst(page);
      ck(tag + ' T5-2 뒤로가기 → 초등부 화면 복원', b1.div === 'elem' && b1.tab === 'student', b1);
      await goBack(page);
      const b2 = await sst(page);
      ck(tag + ' T5-3 뒤로가기 → 처음(유치부) 화면', b2.div === 'kinder' && b2.tab === 'student', b2);
      await goBack(page);
      const b3 = await sst(page);
      ck(tag + ' T5-4 뒤로가기 → portal', b3.tab === 'portal' && b3.hash === '#portal', b3);
      /* 여기서 다시 sunday 를 들렀다가 ← 메뉴 → portal → 뒤로가기: 절대 sunday 로 돌아가지 않고 home */
      await click(page, '.ch-menu-item[data-tab="sunday"]');
      await sleep(600);
      const su = await sst(page);
      await click(page, '.ch-back');
      await sleep(500);
      const pr = await sst(page);
      await goBack(page);
      const hm = await st(page);
      ck(tag + ' T5-5 sunday → ← 메뉴 → portal → 뒤로가기 = home(부서 선택), sunday 로 되돌아가지 않음', su.tab === 'sunday' && pr.tab === 'portal' && hm.tab === 'home' && hm.state && hm.state.ch === 'base' && hm.tip === '뒤로가기를 한 번 더 누르면 종료됩니다', { su, pr, hm });
      await page.close();
    }

    /* ===== T6) 교사모임 서브탭·교제록 부서 탭 역순 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="유초등부"]');
      await click(page, '.ch-menu-item[data-tab="teacher"]');
      await sleep(1000);
      const t0 = await sst(page);
      ck(tag + ' T6-0 교사모임 진입: 첫 서브탭=교제록(fellow)·유치부(kinder)', t0.tab === 'teacher' && t0.tchTab === 'fellow' && t0.fell === 'kinder' && t0.state && t0.state.sub && t0.state.sub.church_tchr_tab_v2 === 'fellow' && t0.state.sub.church_tchr_fell_div === 'kinder' && t0.hash.indexOf('#teacher?') === 0, t0);
      const a = await clickBtn(page, '.ch-tchr-tabs button', '출석체크');
      const t1 = await sst(page);
      const b = await clickBtn(page, '.ch-tchr-tabs button', '출석현황');
      const t2 = await sst(page);
      const c = await clickBtn(page, '.ch-tchr-tabs button', '교사현황');
      const t3 = await sst(page);
      const d = await clickBtn(page, '.ch-tchr-tabs button', '교제록');
      const t4 = await sst(page);
      const e = await clickBtn(page, '.ch-tf-div button', '초등부교제록');
      const t5 = await sst(page);
      ck(tag + ' T6-1 서브탭 전환 att→stat→roster→fellow→교제록 초등부가 히스토리에 쌓인다', a && b && c && d && e && t1.tchTab === 'att' && t2.tchTab === 'stat' && t3.tchTab === 'roster' && t4.tchTab === 'fellow' && t5.fell === 'elem' && t5.state && t5.state.sub && t5.state.sub.church_tchr_fell_div === 'elem', { t0, t1, t2, t3, t4, t5 });
      const seq = [];
      for (let i = 0; i < 6; i++) {
        await goBack(page);
        const x = await sst(page);
        seq.push(x.tab === 'teacher' ? (x.tchTab === 'fellow' ? 'fellow:' + x.fell : x.tchTab) : x.tab);
      }
      ck(tag + ' T6-2 page.goBack() ×6 → fellow:kinder → roster → stat → att → fellow:kinder → portal (교사모임 안 역순)', seq.join('>') === 'fellow:kinder>roster>stat>att>fellow:kinder>portal', seq.join('>'));
      await page.close();
    }

    /* ===== T7) 매뉴얼·회원관리 서브탭 역순 + 새로고침 뒤에도 역순 유지 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="유초등부"]');
      await click(page, '.ch-menu-item[data-tab="manual"]');
      await sleep(800);
      const m0 = await sst(page);
      const ma = await clickBtn(page, '.ch-manual-divtabs button', '유치부');
      const mb = await clickBtn(page, '.ch-manual-cats button', '달란트');
      const m2 = await sst(page);
      ck(tag + ' T7-1 매뉴얼 부서탭·분류칩이 히스토리에 쌓인다', ma && mb && m0.tab === 'manual' && m0.state && m0.state.sub && m0.state.sub.church_manual_div === 'common' && m2.manDiv === 'kinder' && m2.manCat === 'talent' && m2.state.sub.church_manual_cat === 'talent', { m0, m2 });
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await sleep(1200);
      const m3 = await sst(page);
      ck(tag + ' T7-2 새로고침: 칸을 다시 쌓지 않고 manual·유치부·달란트 유지', m3.tab === 'manual' && m3.manDiv === 'kinder' && m3.manCat === 'talent' && m3.state && m3.state.tab === 'manual', m3);
      await goBack(page);
      const mb1 = await sst(page);
      ck(tag + ' T7-3 뒤로가기 → 분류 전체 · 유치부 유지', mb1.tab === 'manual' && mb1.manDiv === 'kinder' && mb1.manCat === 'all', mb1);
      await goBack(page);
      const mb2 = await sst(page);
      ck(tag + ' T7-4 뒤로가기 → 공통 탭 복원', mb2.tab === 'manual' && mb2.manDiv === 'common', mb2);
      await goBack(page);
      const mb3 = await sst(page);
      ck(tag + ' T7-5 뒤로가기 → portal', mb3.tab === 'portal' && mb3.hash === '#portal', mb3);
      await page.close();
    }
    /* ===== T8) 팝업(MH) 뒤로가기는 팝업만 닫는다(화면 이동 없음) · 우하단 홈 버튼 · 한 번에 한 단계 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="유초등부"]');
      await click(page, '.ch-menu-item[data-tab="student"]');
      await sleep(800);
      await clickBtn(page, '.ch-stu-subtabs button', '출석현황');
      const s0 = await sst(page);
      await page.click('#chAcctBtn');
      await sleep(300);
      const m0 = await page.evaluate(() => { const m = document.getElementById('chAcctMenu'); return { open: !!m && getComputedStyle(m).display !== 'none', state: history.state }; });
      ck(tag + ' T8-1 계정 메뉴 팝업 열림(MH {mh:1} 칸)', m0.open && m0.state && m0.state.mh === 1, m0);
      await goBack(page);
      const m1 = await page.evaluate(() => { const m = document.getElementById('chAcctMenu'); return { open: !!m && getComputedStyle(m).display !== 'none', state: history.state, hash: location.hash, stuTab: sessionStorage.getItem('church_stu_tab'), tab: sessionStorage.getItem('church_hub_tab') }; });
      ck(tag + ' T8-2 팝업에서 뒤로가기 → 팝업만 닫히고 화면 그대로(출석현황 · state student/stat)', !m1.open && m1.tab === 'student' && m1.stuTab === 'stat' && m1.state && m1.state.tab === 'student' && m1.hash === s0.hash, { m1, hash0: s0.hash });
      await goBack(page);
      const m2 = await sst(page);
      ck(tag + ' T8-3 이어서 뒤로가기 → 정확히 한 단계(출석체크로)', m2.tab === 'student' && m2.stuTab === 'att' && m2.state && m2.state.depth === 1, m2);
      await goBack(page);
      const m3 = await sst(page);
      ck(tag + ' T8-4 이어서 뒤로가기 → portal', m3.tab === 'portal' && m3.hash === '#portal', m3);
      /* 우하단 홈 버튼: 세부 화면 → portal 한 번에 */
      await click(page, '.ch-menu-item[data-tab="student"]');
      await sleep(700);
      await clickBtn(page, '.ch-stu-tabs button', '달란트');
      const g0 = await sst(page);
      await page.click('#homeBtn');
      await sleep(700);
      const g1 = await sst(page);
      ck(tag + ' T8-5 우하단 홈 버튼 → portal 로 한 번에 (서브탭 칸까지 되돌아감)', g0.tab === 'student' && g1.tab === 'portal' && g1.hash === '#portal' && g1.state && g1.state.tab === 'portal' && g1.state.depth === 0, { g0, g1 });
      await goBack(page);
      const g2 = await st(page);
      ck(tag + ' T8-6 이어서 뒤로가기 → 부서 선택(home) + 종료 안내', g2.tab === 'home' && g2.tip === '뒤로가기를 한 번 더 누르면 종료됩니다' && !page.leftApp, g2);
      await page.close();
    }
  }

  await browser.close();
  srv.close();
  const out = { ok: bad.length === 0, bad, shots, errors };
  console.log(JSON.stringify(out, null, 1));
  process.exit(bad.length === 0 && errors.length === 0 ? 0 : 1);
})();
