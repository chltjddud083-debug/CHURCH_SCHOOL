// 1226-16 브라우저 검증 (Chrome 390×844 · 360×640)
//  T1) 카톡 안드로이드 UA + 주일 공유 딥링크(/?tab=weekly&div=elem&date=2026-12-27):
//      · 📲 배너의 '앱에서 열기'가 <a href="intent://..."> 앵커 · 쿼리·fallback_url 보존 · 한 줄 팁
//      · 딥링크 진입 → 주일 탭 · 초등부 · 2026-12-27 주 화면으로 이동 · 주소 쿼리 정리
//  T2) 우하단 ↻ 새로고침 버튼(36px): 위치·크기·aria · 클릭 시 .spinning + SW update + location.reload()
//      · 모달(공유 시트) 열림 시 숨김 · 인쇄(@media print) 숨김 · 가로 넘침 0
//  스크린샷: inapp_banner_390px.png · fab_refresh_390px.png · fab_refresh_360px.png
// usage: node test/browser_1226_16.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1226_16');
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

const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', kinder: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit', manual: 'edit', members: 'edit' }, permAdmin: true, createdAt: 1 }
};
const DATA = {
  church_users: USERS,
  church_classes: { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['tmx1'] } },
  church_teachers: { tmx1: { dept: 'elem', name: '최성영', grade: '교무' } },
  church_stu_elem: {}, church_stu_kinder: {},
  church_week_elem: { '2026-12-21': { sunday: '2026-12-27', topic: '예수님은 우리의 구주', hymn: '찬송 1장', updatedAt: 1 } },
  church_week_kinder: {},
  church_record_elem: {}, church_record_kinder: {},
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_curriculum: {}, church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin' }, church_pending: {}, church_sharefmt: {}, church_manual_cats: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__net = [];
  window.print = function () { window.__printed = (window.__printed || 0) + 1; };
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

const UA_KAKAO = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.4.0';
const UA_CHROME = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { checks: [], errors: [], shots: [], bad: [] };
  const ck = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail }); if (!pass) report.bad.push({ name, detail }); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); report.shots.push(p); return p; };
  const watch = (page, tag) => {
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) report.errors.push({ tag, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') report.errors.push({ tag, kind: 'pageerror', text: m.slice(0, 300) }); });
  };

  const seedDeep = (u, recentTry) => {
    try { localStorage.clear(); } catch (e) {}
    try { localStorage.setItem('ch_push_intro_v3_' + u.key, '1'); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    if (recentTry) sessionStorage.setItem('church_inapp_try', JSON.stringify({ kind: recentTry, ts: Date.now() }));
  };

  const uOwner = JSON.parse(JSON.stringify(USERS.u_owner)); uOwner.key = 'u_owner';

  /* ===== T1: 카톡 인앱 UA + 공유 딥링크 배너 (390×844) ===== */
  {
    const page = await browser.newPage();
    watch(page, 'kakao');
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    await page.setUserAgent(UA_KAKAO);
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => {
      try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {}
    });
    await page.evaluateOnNewDocument(seedDeep, JSON.parse(JSON.stringify(uOwner)), 'kakao');
    const deep = base + '?tab=weekly&div=elem&date=2026-12-27';
    const bu = new URL(base);
    const expHost = bu.host, expScheme = 'http';
    await page.goto(deep, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1400);

    const info = await page.evaluate(() => {
      const bar = document.getElementById('churchInappBar');
      if (!bar) return { bar: false };
      const a = bar.querySelector('a');
      const btns = Array.from(bar.querySelectorAll('button')).map((b) => String(b.textContent || '').replace(/\s+/g, ' ').trim());
      const r = bar.getBoundingClientRect();
      const t2 = bar.__sub;
      let fbRaw = '', fbDec = '';
      const href = a ? (a.getAttribute('href') || '') : '';
      const m = href.match(/S\.browser_fallback_url=([^;]+);end/);
      if (m) { fbRaw = m[1]; try { fbDec = decodeURIComponent(m[1]); } catch (e) {} }
      return {
        bar: true, tag: a ? a.tagName : '', text: a ? String(a.textContent || '').trim() : '', role: a ? a.getAttribute('role') : '', step: a ? a.getAttribute('data-step') : '',
        href, fbDec, tip: t2 ? String(t2.textContent || '').trim() : '', btns,
        barW: bar.scrollWidth, barCW: bar.clientWidth, top: r.top, barH: Math.round(r.height),
        docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        inapp: window.__INAPP ? { kind: window.__INAPP.kind, android: window.__INAPP.android, skip: window.__INAPP.skip } : null,
        hubTab: sessionStorage.getItem('church_hub_tab'), div: sessionStorage.getItem('church_div'),
        applied: sessionStorage.getItem('church_deeplink_applied'),
        locationSearch: location.search, locationPath: location.pathname,
        bodyText: document.body ? document.body.innerText.replace(/\s+/g, ' ').slice(0, 600) : ''
      };
    });
    report.banner = info;
    ck('390 T1-1 카톡 UA: 📲 배너가 뜨고 1탭 버튼은 <a role="button" data-step="1">앱에서 열기</a> (같은 문구 <button> 없음)',
      info.bar && info.tag === 'A' && info.text === '앱에서 열기' && info.role === 'button' && info.step === '1' && !info.btns.some((b) => b === '앱에서 열기'), info);
    ck('390 T1-2 앵커 href = intent://<host>/?tab=weekly&div=elem&date=2026-12-27#Intent;scheme=<scheme>;action=android.intent.action.VIEW;category=…BROWSABLE;S.browser_fallback_url=…;end · fallback_url 디코드 = 원래 딥링크 주소 그대로(쿼리 보존, 운영에선 https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly… 가 된다)',
      (info.href || '').indexOf('intent://' + expHost + '/?tab=weekly&div=elem&date=2026-12-27#Intent;scheme=' + expScheme + ';action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=') === 0 && /;end$/.test(info.href || '') && info.fbDec === base + '?tab=weekly&div=elem&date=2026-12-27', info.href);
    ck('390 T1-3 배너 아래 한 줄 팁 = 「안 열리면 ⋯ → 다른 브라우저로 열기」 · 배너 가로 넘침 0',
      info.tip === '안 열리면 ⋯ → 다른 브라우저로 열기' && info.barW <= info.barCW + 1 && !info.docOverflow, { tip: info.tip, w: [info.barW, info.barCW], doc: info.docOverflow });
    ck('390 T1-4 딥링크 진입: 주일 탭 · 초등부(elem) · 2026-12-27 주 화면으로 이동하고 주소의 쿼리는 정리됨',
      info.hubTab === 'sunday' && info.div === 'elem' && /"date":"2026-12-27"/.test(info.applied || '') && info.locationSearch === '' && info.bodyText.indexOf('12월 27일') >= 0, { hubTab: info.hubTab, div: info.div, applied: info.applied, search: info.locationSearch, body: info.bodyText.slice(0, 200) });
    await shot(page, 'inapp_banner_390px.png');
    await page.close();
  }

  /* ===== T2: 우하단 ↻ 새로고침 버튼 (390×844) ===== */
  const openSunday = async (w, h) => {
    const page = await browser.newPage();
    watch(page, 'chrome-' + w);
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setUserAgent(UA_CHROME);
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => {
      window.__swGetReg = 0; window.__swUpdates = 0; window.__reloads = 0;
      const fake = {
        controller: null,
        addEventListener() {},
        register() { return Promise.resolve({ update() { return Promise.resolve(); } }); },
        getRegistration() {
          window.__swGetReg++;
          return Promise.resolve({ update() { window.__swUpdates++; sessionStorage.setItem('__e2e_sw_updates', String(window.__swUpdates)); return new Promise((r) => setTimeout(r, 60)); } });
        }
      };
      try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: fake }); } catch (e) { window.__swErr = e && e.message; }
      const n = Number(sessionStorage.getItem('__e2e_loads') || '0') + 1;
      sessionStorage.setItem('__e2e_loads', String(n));
      window.__loadNo = n;
    });
    await page.evaluateOnNewDocument(() => {
      try { localStorage.setItem('ch_push_intro_v3_u_owner', '1'); } catch (e) {}
      sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', kinder: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit', manual: 'edit', members: 'edit' }, permAdmin: true, createdAt: 1 }));
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
      if (!sessionStorage.getItem('church_hub_tab')) sessionStorage.setItem('church_hub_tab', 'portal');
    });
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(900);
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item[data-tab="sunday"]'); if (m) m.click(); });
    await sleep(1200);
    return page;
  };

  {
    const page = await openSunday(390, 844);
    const fab = await page.evaluate(() => {
      const rb = document.getElementById('refreshBtn');
      const st = document.getElementById('chFabStack');
      if (!rb || !st) return { exists: false };
      const r = rb.getBoundingClientRect(), rr = st.getBoundingClientRect();
      const cs = getComputedStyle(rb);
      const inStack = st.contains(rb);
      const children = Array.from(st.querySelectorAll('button')).map((b) => b.id);
      return {
        exists: true, aria: rb.getAttribute('aria-label'), title: rb.getAttribute('title'), cls: rb.className, text: rb.textContent.trim(),
        w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom),
        stackHidden: st.classList.contains('ch-fab-hide'), inStack, children,
        radius: cs.borderRadius, cursor: cs.cursor,
        docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        hubTab: sessionStorage.getItem('church_hub_tab'), hasWeekly: !!document.querySelector('.ch-wknav'), hasSundayText: document.body.innerText.indexOf('주일 교회학교') >= 0, body: document.body.innerText.replace(/\s+/g, ' ').slice(0, 200)
      };
    });
    report.fab = fab;
    ck('390 T2-1 #refreshBtn: 36×36 원형 · aria-label/title="새로고침" · 텍스트 ↻ · #chFabStack 안(↓ 와 ⌂ 사이) · 주일 화면에서 표시',
      fab.exists && fab.aria === '새로고침' && fab.title === '새로고침' && fab.text === '↻' && fab.w === 36 && fab.h === 36 && fab.inStack && fab.children.join(',') === 'toTopBtn,toBottomBtn,refreshBtn,homeBtn' && !fab.stackHidden && /50%/.test(fab.radius || ''), fab);
    ck('390 T2-2 우하단 모서리 배치(화면 안, right≈378 · bottom≈796 부근) · 가로 넘침 0',
      fab.exists && fab.right <= 390 && fab.right >= 360 && fab.bottom <= 844 && fab.bottom >= 770 && !fab.docOverflow, { right: fab.right, bottom: fab.bottom, doc: fab.docOverflow });
    ck('390 T2-3 주일 화면 정상 표시(메뉴 진입 뒤 주일 교회학교 화면 · 주 이동 줄 .ch-wknav 있음)', fab.hubTab === 'sunday' && fab.hasWeekly && fab.hasSundayText, fab.body);
    await shot(page, 'fab_refresh_390px.png');

    /* 클릭 → .spinning 즉시 + SW getRegistration().update() + reload */
    const before = await page.evaluate(() => ({ loads: Number(sessionStorage.getItem('__e2e_loads') || '1'), hubTab: sessionStorage.getItem('church_hub_tab') }));
    const clickRes = await page.evaluate(() => {
      const rb = document.getElementById('refreshBtn');
      rb.click();
      return { spinning: rb.classList.contains('spinning') };
    });
    await sleep(80);
    const mid = await page.evaluate(() => ({ getReg: window.__swGetReg, updates: window.__swUpdates }));
    ck('390 T2-4 ↻ 클릭 즉시 .spinning 회전 클래스가 붙는다', clickRes.spinning === true, clickRes);
    ck('390 T2-5 클릭 → navigator.serviceWorker.getRegistration() 호출 → reg.update() 1회 호출', mid.getReg === 1 && mid.updates === 1, mid);
    await sleep(900);
    const after = await page.evaluate(() => ({
      loads: Number(sessionStorage.getItem('__e2e_loads') || '1'), hubTab: sessionStorage.getItem('church_hub_tab'),
      swUpdatesSaved: sessionStorage.getItem('__e2e_sw_updates'), hasFab: !!document.getElementById('refreshBtn'), stackHidden: (document.getElementById('chFabStack') || { classList: { contains: () => true } }).classList.contains('ch-fab-hide')
    }));
    ck('390 T2-6 update 완료 뒤 location.reload() 로 페이지가 다시 로드된다(로드 횟수 1→2) · 주일 탭·버튼 그대로 복원',
      after.loads === before.loads + 1 && after.hubTab === 'sunday' && after.hasFab && after.swUpdatesSaved === '1', { before, after });

    /* 공유 모달(시트) 열림 → 자동 숨김 */
    await page.evaluate(() => { const b = document.querySelector('.ch-share-btn'); if (b) b.click(); });
    await sleep(900);
    const modalState = await page.evaluate(() => {
      const ov = document.querySelector('.ch-share-ov');
      const st = document.getElementById('chFabStack');
      const rb = document.getElementById('refreshBtn');
      const r = rb.getBoundingClientRect();
      return { ovOpen: !!ov, hidden: st.classList.contains('ch-fab-hide'), display: getComputedStyle(st).display, rbVisible: r.width > 0 && r.height > 0 && getComputedStyle(rb).visibility !== 'hidden', stackDisplay: getComputedStyle(st).display };
    });
    ck('390 T2-7 공유 모달(.ch-share-ov)이 열려 있으면 ↻ 포함 플로팅 스택이 자동 숨김(display:none)',
      modalState.ovOpen && modalState.hidden && modalState.stackDisplay === 'none', modalState);
    await page.evaluate(() => { const b = document.querySelector('.ch-share-x'); if (b) b.click(); });
    await sleep(700);
    const modalClosed = await page.evaluate(() => {
      const st = document.getElementById('chFabStack');
      const rb = document.getElementById('refreshBtn');
      const r = rb.getBoundingClientRect();
      const hit = Array.from(document.querySelectorAll('.ch-modal-ov, .ch-ev-sheet, .ch-share-ov, .ch-ev-formov, .ch-studay-bg, .ch-manual-preview-ov, div[style*="100001"]')).map((e) => ({ cls: e.className, id: e.id, disp: e.style.display, z: e.style.zIndex }));
      return { ovOpen: !!document.querySelector('.ch-share-ov'), hidden: st.classList.contains('ch-fab-hide'), rbVisible: r.width > 0 && r.height > 0, hit, tab: sessionStorage.getItem('church_hub_tab') };
    });
    ck('390 T2-8 모달을 닫으면 ↻ 버튼이 다시 보인다', !modalClosed.ovOpen && !modalClosed.hidden && modalClosed.rbVisible, modalClosed);

    /* 인쇄(@media print) 숨김 */
    await page.emulateMediaType('print');
    await sleep(120);
    const pr = await page.evaluate(() => {
      const rb = document.getElementById('refreshBtn');
      const st = document.getElementById('chFabStack');
      return { rbDisplay: getComputedStyle(rb).display, stackDisplay: getComputedStyle(st).display };
    });
    await page.emulateMediaType('screen');
    ck('390 T2-9 @media print 에서 ↻ 새로고침 버튼(과 스택) 숨김', pr.rbDisplay === 'none' && pr.stackDisplay === 'none', pr);

    report.net = await page.evaluate(() => window.__net.filter((x) => x.m !== 'GET'));
    ck('390 T2-10 운영 Firebase RTDB 쓰기/삭제 0건 (탭 이동·새로고침·모달만)', report.net.length === 0, report.net.slice(0, 5));
    await page.close();
  }

  /* ===== 360×640 레이아웃 점검 ===== */
  {
    const page = await openSunday(360, 640);
    const fab = await page.evaluate(() => {
      const rb = document.getElementById('refreshBtn');
      const st = document.getElementById('chFabStack');
      if (!rb) return null;
      const r = rb.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), hidden: st.classList.contains('ch-fab-hide'), docOverflow: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    ck('360 T2-1 360×640: ↻ 36×36 · 화면 안 우하단 · 표시 · 가로 넘침 0', !!fab && fab.w === 36 && fab.h === 36 && !fab.hidden && fab.right <= 360 && fab.bottom <= 640 && !fab.docOverflow, fab);
    await shot(page, 'fab_refresh_360px.png');
    await page.close();
  }

  const errors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  ck('콘솔 에러 0', errors.length === 0, errors.slice(0, 5));
  report.errors = errors;
  fs.writeFileSync(path.join(OUT, 'report_1226_16.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ total: report.checks.length, pass: report.checks.filter((x) => x.pass).length, bad: report.bad, errors: errors.slice(0, 5), shots: report.shots }, null, 2));
  await browser.close();
  srv.close();
  process.exit(report.bad.length ? 1 : 0);
})();
