// 1225-208 브라우저 검증 (Chrome 390×844 · 360×640)
//  A) 우하단 빠른 이동 버튼(↑ ↓ ⌂): 부서 선택·유초등부 메인 메뉴(portal)에서는 숨김,
//     세부 탭(주일·행사·학생·교사·매뉴얼·회원관리)·회계 화면에서는 표시 + 38px 로 축소 + 토스트와 겹치지 않음
//  B) 서비스워커 즉시 업데이트: Cache-Control max-age=600 환경에서
//     새 sw.js → controllerchange → 1회 자동 새로고침, index.html 만 바뀌어도 reload 시 즉시 새 HTML
// usage: node test/browser_1225_208.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1225_208');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

function serve(root, opt) {
  opt = opt || {};
  const state = opt.state || {};
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\.+[\\/\\])+/, ''));
      fs.readFile(file, (err, buf) => {
        if (err) { r.statusCode = 404; r.end('not found'); return; }
        const ext = path.extname(file);
        r.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
        r.setHeader('Cache-Control', opt.cacheControl || 'no-store');
        let body = buf;
        if (ext === '.html' && state.htmlVer) body = Buffer.from(buf.toString('utf8').replace('</body>', '<script>window.__htmlVer="' + state.htmlVer + '";</script></body>'));
        if (file.endsWith('/sw.js') && state.swVer) body = Buffer.from(buf.toString('utf8').replace(/var VERSION = "[^"]+";/, 'var VERSION = "' + state.swVer + '";'));
        r.end(body);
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
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const bad = [];
  const ck = (name, pass, detail) => { if (!pass) bad.push({ name, detail }); };
  const shots = [];
  const errors = [];

  /* ===== A) 우하단 빠른 이동 버튼 ===== */
  {
    const { srv, port } = await serve(ROOT);
    const base = 'http://127.0.0.1:' + port + '/';
    for (const [w, h] of [[390, 844], [360, 640]]) {
      const key = w + 'x' + h, tag = 'FAB ' + w;
      const page = await browser.newPage();
      let collecting = false;
      page.on('console', (m) => { if (collecting && m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
      page.on('pageerror', (e) => { if (collecting) { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') errors.push({ size: key, kind: 'pageerror', text: m.slice(0, 300) }); } });
      page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await page.evaluateOnNewDocument(stubPage, DATA);
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await sleep(300);
      await page.evaluate((u) => {
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_u_owner', String(Date.now()));
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        /* 1225-209: 회계는 유초등부 메뉴(portal) 칸 위에 #acct 칸으로 쌓여야 뒤로가기 두 번 규칙이 성립한다 */
        sessionStorage.removeItem('church_program_dept');
        sessionStorage.setItem('church_hub_tab', 'home');
        sessionStorage.removeItem('church_div');
        sessionStorage.removeItem('ch_visit_stack');
      }, OWNER);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      collecting = true;
      await sleep(1500);
      /* 부서 선택(home) → 유초등부 메뉴(portal) → 회계 클릭으로 진입 */
      await page.evaluate(() => { const b = document.querySelector('.ch-dept[data-dept="유초등부"]'); if (b) b.click(); });
      await sleep(600);
      await page.evaluate(() => { const b = document.querySelector('.ch-menu-item[data-tab="acct"]'); if (b) b.click(); });
      await sleep(1800);
      const shot = async (name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); shots.push(p); return p; };
      const fab = () => page.evaluate(() => {
        const st = document.getElementById('chFabStack');
        if (!st) return null;
        const cs = getComputedStyle(st), r = st.getBoundingClientRect();
        const top = document.getElementById('toTopBtn').getBoundingClientRect();
        const bot = document.getElementById('toBottomBtn').getBoundingClientRect();
        const hb = document.getElementById('homeBtn').getBoundingClientRect();
        return { shown: cs.display !== 'none' && r.width > 0, hide: st.classList.contains('ch-fab-hide'), w: Math.round(top.width), h: Math.round(top.height), gap: Math.round(hb.top - bot.bottom), right: Math.round(innerWidth - r.right), bottom: Math.round(innerHeight - r.bottom) };
      });

      /* 1) 회계 화면: 표시 + 38px */
      const fAcct = await fab();
      ck(tag + ' 회계 화면: 빠른 이동 버튼 표시', fAcct && fAcct.shown && !fAcct.hide, fAcct);
      ck(tag + ' 회계 화면: 버튼 38×38 · 간격 6px · 우측 12px', fAcct && fAcct.w === 38 && fAcct.h === 38 && fAcct.gap === 6 && fAcct.right <= 14, fAcct);
      await shot(`1225_208_1_acct_fab_${w}.png`);

      /* 2) 회계 뒤로가기 1회 → 안내 토스트가 버튼과 겹치지 않음 */
      await page.evaluate(() => history.back());
      await sleep(350);
      const tipBox = await page.evaluate(() => {
        const tip = document.getElementById('chExitTip'), st = document.getElementById('chFabStack');
        if (!tip || !st) return null;
        const a = tip.getBoundingClientRect(), b = st.getBoundingClientRect();
        return { text: tip.textContent, bottomCss: tip.style.bottom, overlap: !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom), tipBottomPx: Math.round(innerHeight - a.bottom), fabTopPx: Math.round(innerHeight - b.top), over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' 회계 뒤로가기 토스트가 빠른 이동 버튼과 겹치지 않는다(bottom 154px)', tipBox && tipBox.text === '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다' && !tipBox.overlap && /154px/.test(tipBox.bottomCss), tipBox);
      ck(tag + ' 토스트 상태 가로 넘침 없음', tipBox && tipBox.over, tipBox);
      await shot(`1225_208_2_acct_toast_${w}.png`);

      /* 3) 뒤로가기 한 번 더(2.5초 안) → 유초등부 메뉴(portal): 버튼 숨김 */
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {}),
        page.evaluate(() => history.back())
      ]);
      await sleep(1300);
      const tab1 = await page.evaluate(() => sessionStorage.getItem('church_hub_tab'));
      const fPortal = await fab();
      ck(tag + ' 유초등부 메인 메뉴(portal): 빠른 이동 버튼 숨김', tab1 === 'portal' && fPortal && !fPortal.shown && fPortal.hide, { tab1, fPortal });
      await shot(`1225_208_3_portal_fab_hidden_${w}.png`);

      /* 4) 세부 탭(주일·행사·학생·교사·매뉴얼): 들어가면 표시 + 38px */
      const clickTab = async (tb) => { await page.evaluate((x) => { const b = document.querySelector('.ch-menu-item[data-tab="' + x + '"]'); if (b) b.click(); }, tb); await sleep(800); };
      const clickBack = async () => { await page.evaluate(() => { const b = document.querySelector('.ch-back'); if (b) b.click(); }); await sleep(600); };
      let detailBad = null;
      for (const tb of ['sunday', 'event', 'student', 'teacher', 'manual']) {
        await clickTab(tb);
        const f = await fab();
        if (!f || !f.shown || f.hide || f.w !== 38) { detailBad = { tb, f }; break; }
        if (tb === 'sunday') await shot(`1225_208_4_sunday_fab_${w}.png`);
        await clickBack();
      }
      ck(tag + ' 세부 탭(주일·행사·학생·교사·매뉴얼): 표시 + 38px', !detailBad, detailBad);

      /* 5) 회원 관리(관리자) 탭: 표시 */
      await page.evaluate(() => { const a = document.getElementById('chAcctBtn'); if (a) a.click(); });
      await sleep(400);
      await page.evaluate(() => { const b = document.getElementById('chAdminBtn'); if (b) b.click(); });
      await sleep(900);
      const tMem = await page.evaluate(() => sessionStorage.getItem('church_hub_tab'));
      const fMem = await fab();
      ck(tag + ' 회원 관리(members) 탭: 표시', tMem === 'members' && fMem && fMem.shown && fMem.w === 38, { tMem, fMem });
      await shot(`1225_208_5_members_fab_${w}.png`);
      await clickBack();

      /* 6) portal → 부서 선택(home): 숨김 */
      await clickBack();
      await sleep(500);
      const tabHome = await page.evaluate(() => sessionStorage.getItem('church_hub_tab'));
      const fHome = await fab();
      ck(tag + ' 부서 선택(home): 빠른 이동 버튼 숨김', tabHome === 'home' && fHome && !fHome.shown && fHome.hide, { tabHome, fHome });
      await shot(`1225_208_6_home_fab_hidden_${w}.png`);

      await page.close();
    }
    srv.close();
  }

  /* ===== B) 서비스워커 즉시 업데이트 (Cache-Control: max-age=600, GitHub Pages 와 동일) ===== */
  {
    const state = { htmlVer: 'V1', swVer: null };
    const { srv, port } = await serve(ROOT, { cacheControl: 'public, max-age=600', state });
    const base = 'http://127.0.0.1:' + port + '/';
    const page = await browser.newPage();
    let navs = 0;
    page.on('request', (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame() && r.resourceType() === 'document') navs++; });
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    const resp = await page.goto(base, { waitUntil: 'load', timeout: 15000 }).catch(() => null);
    const cc = resp ? String(resp.headers()['cache-control'] || '') : '';
    ck('SW 서버 응답 Cache-Control: max-age=600', /max-age=600/.test(cc), cc);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, { timeout: 15000 }).catch(() => {});
    await sleep(600);
    const reg0 = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { has: !!r, uvc: r && r.updateViaCache, ctrl: !!navigator.serviceWorker.controller, ver: window.__htmlVer }; });
    ck('SW 등록: updateViaCache none + controller 활성 + 첫 화면 V1', reg0.has && reg0.uvc === 'none' && reg0.ctrl && reg0.ver === 'V1', reg0);
    ck('첫 설치(기존 controller 없음): controllerchange 와도 자동 새로고침 없음 (1회 로드 그대로)', navs === 1, { navs });

    /* 다음 방문처럼 controller 가 있는 상태에서 페이지를 다시 연 뒤 배포를 가정한다 */
    await page.reload({ waitUntil: 'load', timeout: 15000 }).catch(() => {});
    await sleep(700);
    const navReload = navs;
    ck('같은 버전 재방문: 새로고침 1회만 (추가 리로드 없음)', navReload === 2, { navs, navReload });

    /* 배포: sw.js(VERSION 1225-211) + index.html(V2) 로 교체 → 앱으로 돌아오면(visibilitychange) 바로 감지 */
    state.swVer = '1225-211'; state.htmlVer = 'V2';
    const navBefore = navs;
    const t0 = Date.now();
    await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForFunction(() => window.__htmlVer === 'V2', { timeout: 15000 }).catch(() => {});
    await sleep(700);
    const after = await page.evaluate(() => ({ ver: window.__htmlVer }));
    const elapsed = Date.now() - t0;
    ck('배포 후 visibilitychange → 새 SW 감지 → 자동 1회 새로고침 → 새 HTML(V2) 적용', after.ver === 'V2', { ver: after.ver, elapsed });
    ck('자동 새로고침은 1회만 (반복 리로드 없음)', navs === navBefore + 1, { navBefore, navs, elapsed });

    /* sw.js 변경 없이 index.html 만 바뀌어도(HTTP 캐시 max-age=600 이어도) reload 시 즉시 새 HTML(V3) */
    state.htmlVer = 'V3';
    await page.reload({ waitUntil: 'load', timeout: 15000 }).catch(() => {});
    await sleep(300);
    const v3 = await page.evaluate(() => window.__htmlVer);
    ck('index.html 만 배포돼도(max-age=600 캐시) reload 시 no-store 로 최신 HTML(V3) 수신', v3 === 'V3', v3);

    await page.close();
    srv.close();
  }

  await browser.close();
  const out = { ok: bad.length === 0, bad, shots, errors };
  console.log(JSON.stringify(out, null, 1));
  process.exit(bad.length === 0 && errors.length === 0 ? 0 : 1);
})();
