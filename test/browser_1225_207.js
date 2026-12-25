// 1225-207 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 세부 지출 「항목 이동」 드롭다운: 처음엔 현재 항목이 기본 선택 + 이동 버튼 비활성, 다른 항목을 골라야 활성
//  · 회계: 세부 지출에서 뒤로가기 → 항목 목록 / 항목 목록에서 뒤로가기 1회 안내 토스트 + 2회 portal 이동
//  · 허브: 실제 방문 순서의 역방향 뒤로가기 + 새로고침 유지 + 우하단 홈 버튼 → 메뉴(portal)
// usage: node test/browser_1225_207.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1225_207');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\.+[\\/\\])+/, ''));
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
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const bad = [];
  const ck = (name, pass, detail) => { if (!pass) bad.push({ name, detail }); };
  const shots = [];
  const errors = [];

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const tag = w;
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
      sessionStorage.setItem('church_program_dept', '유초등부');
      sessionStorage.removeItem('church_hub_tab');
      sessionStorage.removeItem('church_div');
      sessionStorage.removeItem('ch_visit_stack');
    }, OWNER);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    collecting = true;
    await sleep(1500);
    const shot = async (name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); shots.push(p); return p; };
    const t = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, sel);

    /* 1) 회계 → 세부 지출(간식비) → 항목 이동 모드 */
    await page.evaluate(() => {
      const card = Array.from(document.querySelectorAll('#categoryCardsContainer .category-card')).find((c) => (c.querySelector('.category-name') || {}).textContent === '간식비');
      const btn = card && card.querySelector('.btn-go-detail');
      if (btn) btn.click();
    });
    await sleep(400);
    const st1 = await page.evaluate(() => ({
      detail: document.getElementById('viewDetailInputArea') && getComputedStyle(document.getElementById('viewDetailInputArea')).display !== 'none',
      moveBtn: document.getElementById('btnSubMoveMode') && getComputedStyle(document.getElementById('btnSubMoveMode')).display !== 'none',
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    ck(tag + ' 회계: 세부 지출(간식비) 화면 진입 + 항목 이동 버튼', st1.detail && st1.moveBtn, st1);
    ck(tag + ' 세부 지출 가로 넘침 없음', st1.over, null);

    await page.evaluate(() => document.getElementById('btnSubMoveMode').click());
    await sleep(350);
    const st2 = await page.evaluate(() => {
      const sel = document.getElementById('subMoveTarget');
      const bar = document.getElementById('subMoveBar');
      return {
        barShown: !!bar && getComputedStyle(bar).display !== 'none',
        options: sel ? Array.from(sel.options).map((o) => ({ v: o.value, t: o.textContent })) : [],
        selected: sel ? sel.value : '',
        disabled: sel ? sel.disabled : null,
        applyDisabled: document.getElementById('btnApplySubMove').disabled,
        summary: document.getElementById('subMoveSummary').textContent,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' 항목 이동 드롭다운: 처음 기본값 = 현재 항목(간식비, 맨 앞)', st2.barShown && st2.options.length === 2 && st2.options[0].v === '1001' && st2.options[0].t === '간식비 (현재 · 잔액 160,000원)' && st2.options[1].v === '1002' && st2.options[1].t === '활동비 (잔액 320,000원)' && st2.selected === '1001' && st2.disabled === false, st2.options);
    ck(tag + ' 선택 0건·현재 항목 상태: 이동 버튼 비활성', st2.applyDisabled === true && st2.summary === '선택 0건 · 0원', st2.summary);
    ck(tag + ' 이동 모드 가로 넘침 없음', st2.over, null);
    await page.evaluate(() => document.getElementById('subMoveBar').scrollIntoView({ block: 'center' }));
    await sleep(150);
    await shot(`1225_207_1_move_default_${tag}.png`);

    /* 2) 카드 1건 선택 → 현재 항목이면 여전히 비활성 / 활동비를 고르면 활성 / 다시 현재 항목이면 비활성 */
    await page.evaluate(() => { document.querySelectorAll('#subExpenseListContainer .move-item')[0].click(); });
    await sleep(250);
    const st3 = await page.evaluate(() => ({
      summary: document.getElementById('subMoveSummary').textContent,
      applyDisabled: document.getElementById('btnApplySubMove').disabled,
      sel: document.getElementById('subMoveTarget').value
    }));
    ck(tag + ' 1건 선택 + 기본값(현재 항목): 이동 버튼 비활성 유지', st3.summary === '선택 1건 · 12,000원' && st3.applyDisabled === true && st3.sel === '1001', st3);

    await page.select('#subMoveTarget', '1002');
    await sleep(200);
    const st4 = await page.evaluate(() => ({ sel: document.getElementById('subMoveTarget').value, applyDisabled: document.getElementById('btnApplySubMove').disabled }));
    ck(tag + ' 다른 항목(활동비)을 고르면 이동 버튼 활성', st4.sel === '1002' && st4.applyDisabled === false, st4);
    await shot(`1225_207_2_move_target_${tag}.png`);

    await page.select('#subMoveTarget', '1001');
    await sleep(200);
    const st5 = await page.evaluate(() => ({ sel: document.getElementById('subMoveTarget').value, applyDisabled: document.getElementById('btnApplySubMove').disabled }));
    ck(tag + ' 현재 항목으로 되돌리면 다시 비활성', st5.sel === '1001' && st5.applyDisabled === true, st5);

    /* 이동 모드 취소 → 세부 지출 화면으로 */
    await page.evaluate(() => document.getElementById('btnCancelSubMove').click());
    await sleep(250);

    /* 3) 세부 지출에서 뒤로가기 → 항목 목록 */
    await page.evaluate(() => history.back());
    await sleep(450);
    const st6 = await page.evaluate(() => ({
      manage: document.getElementById('viewManageArea') && getComputedStyle(document.getElementById('viewManageArea')).display !== 'none',
      detail: document.getElementById('viewDetailInputArea') && getComputedStyle(document.getElementById('viewDetailInputArea')).display !== 'none',
      tip: !!document.getElementById('chExitTip'),
      dept: sessionStorage.getItem('church_program_dept')
    }));
    ck(tag + ' 회계 세부에서 뒤로가기 → 유초등부 메뉴가 아니라 항목 목록으로 돌아간다(토스트 없음)', st6.manage && !st6.detail && !st6.tip && st6.dept === '유초등부', st6);

    /* 4) 항목 목록에서 뒤로가기 1회 → 안내 토스트 */
    await page.evaluate(() => history.back());
    await sleep(300);
    const st7 = await page.evaluate(() => {
      const tip = document.getElementById('chExitTip');
      return { tip: tip ? tip.textContent : '', st: history.state && history.state.ch, dept: sessionStorage.getItem('church_program_dept'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' 항목 목록 뒤로가기 1회: 안내 토스트 "뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다" + 안전판 유지', st7.tip === '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다' && st7.st === 'acctGuard' && st7.dept === '유초등부', st7);
    ck(tag + ' 토스트 상태 가로 넘침 없음', st7.over, null);
    await shot(`1225_207_3_acct_back_toast_${tag}.png`);

    /* 4b) 2.5초가 지나면 안내가 사라지고 안전장치가 다시 걸린다 — 그 뒤 한 번 더 누르면 또 안내만 */
    await sleep(2700);
    const st7b = await page.evaluate(() => ({ tip: !!document.getElementById('chExitTip'), dept: sessionStorage.getItem('church_program_dept') }));
    ck(tag + ' 2.5초 뒤 토스트가 사라지고 회계에 그대로 머문다', !st7b.tip && st7b.dept === '유초등부', st7b);
    await page.evaluate(() => history.back());
    await sleep(300);
    const st7c = await page.evaluate(() => ({ tip: (document.getElementById('chExitTip') || {}).textContent || '', dept: sessionStorage.getItem('church_program_dept'), st: history.state && history.state.ch }));
    ck(tag + ' 안내가 사라진 뒤 다시 누른 1회차도 바로 나가지 않고 안내부터', st7c.tip === '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다' && st7c.dept === '유초등부' && st7c.st === 'acctGuard', st7c);

    /* 5) 2.5초 안에 뒤로가기 2회 → 유초등부 메뉴(portal)로 이동(새로고침) */
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {}),
      page.evaluate(() => history.back())
    ]);
    await sleep(1300);
    const st8 = await page.evaluate(() => ({
      gate: document.getElementById('deptLauncher') && getComputedStyle(document.getElementById('deptLauncher')).display !== 'none',
      hubTab: sessionStorage.getItem('church_hub_tab'),
      dept: sessionStorage.getItem('church_program_dept'),
      isPortal: !!document.querySelector('.ch-menu-item[data-tab="sunday"]'),
      menuCount: document.querySelectorAll('.ch-menu-item').length,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    ck(tag + ' 2회째 뒤로가기 → 유초등부 메뉴(portal)로 이동', st8.gate && st8.hubTab === 'portal' && st8.dept === null && st8.isPortal && st8.menuCount === 6, st8);
    ck(tag + ' portal 화면 가로 넘침 없음', st8.over, null);
    await shot(`1225_207_4_portal_${tag}.png`);

    /* 6) 허브: portal → sunday → (메뉴) → portal → student → (메뉴) → portal → event */
    const tabOf = () => page.evaluate(() => sessionStorage.getItem('church_hub_tab'));
    const visits = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('ch_visit_stack') || '[]'));
    const clickTab = async (tab) => { await page.evaluate((tb) => { const b = document.querySelector('.ch-menu-item[data-tab="' + tb + '"]'); if (b) b.click(); }, tab); await sleep(700); };
    const clickBack = async () => { await page.evaluate(() => { const b = document.querySelector('.ch-back'); if (b) b.click(); }); await sleep(500); };

    await clickTab('sunday');
    const tSunday = await tabOf();
    const vis1 = await visits();
    await clickBack();
    await clickTab('student');
    const tStudent = await tabOf();
    const vis2 = await visits();
    await clickBack();
    await clickTab('event');
    const tEvent = await tabOf();
    const vis3 = await visits();
    ck(tag + ' 허브 방문 순서 기록: [home, portal, sunday, portal, student, portal, event]', JSON.stringify(vis3) === JSON.stringify(['home', 'portal', 'sunday', 'portal', 'student', 'portal', 'event']), { vis1, vis2, vis3, tSunday, tStudent, tEvent });
    await shot(`1225_207_5_hub_event_${tag}.png`);

    /* 7) 새로고침 뒤에도 방문 순서 유지 + 뒤로가기 역순 */
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1200);
    const afterReload = { tab: await tabOf(), vis: await visits() };
    ck(tag + ' 새로고침 뒤 현재 탭(event)·방문 스택 유지', afterReload.tab === 'event' && JSON.stringify(afterReload.vis) === JSON.stringify(['home', 'portal', 'sunday', 'portal', 'student', 'portal', 'event']), afterReload);

    const backSeq = [];
    for (let i = 0; i < 6; i++) { await page.evaluate(() => history.back()); await sleep(350); backSeq.push(await page.evaluate(() => (history.state && history.state.ch === 'base') ? 'base' : sessionStorage.getItem('church_hub_tab'))); }
    ck(tag + ' 뒤로가기 = 들어갔던 순서의 역방향(portal→student→portal→sunday→portal→home→base)', backSeq.join('>') === 'portal>student>portal>sunday>portal>home', backSeq.join('>'));
    const overAfterBack = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    ck(tag + ' 뒤로가기 뒤 가로 넘침 없음', overAfterBack, null);
    await shot(`1225_207_6_hub_after_back_${tag}.png`);

    /* 8) 홈 버튼(우하단 동그라미) → 바로 메인 탭(portal) */
    await page.evaluate(() => history.go(2));   // student 근처로 전진 (sunday → portal)
    await sleep(400);
    const beforeHome = await tabOf();
    await page.evaluate(() => { const hb = document.getElementById('homeBtn'); if (hb) hb.click(); });
    await sleep(500);
    const afterHome = await tabOf();
    ck(tag + ' 우하단 홈 버튼 → 두 번 기다리지 않고 바로 메인 탭(portal)', beforeHome && beforeHome !== 'portal' && afterHome === 'portal', { beforeHome, afterHome });

    await page.close();
  }

  await browser.close();
  srv.close();
  const out = { ok: bad.length === 0, bad, shots, errors };
  console.log(JSON.stringify(out, null, 1));
  process.exit(bad.length === 0 && errors.length === 0 ? 0 : 1);
})();
