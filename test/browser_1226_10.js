// 1226-10 브라우저 검증 (Chrome 390×844 · 360×640)
//  T1) home → 중고등부 메뉴(학생 관리·회계 2카드) → 학생 관리(중고등부 탭 1개 · 출석체크|출석현황|학생 명단 3탭, 달란트 없음)
//      → 빈 상태 → 학생 추가(중1) → church_stu_youth 에만 저장 → 출석체크 → 출석현황 반영 → 뒤로가기 역순 → youth-portal → home
//  T2) home → 중고등부 메뉴 → 회계(기존 중고등부 회계: church_budget_system_mid) → 뒤로가기(2회 규칙) → youth-portal → home → 종료 안내 → 2회차 종료
// usage: node test/browser_1226_10.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const PUPPETEER_ENTRY = 'file:///workspace/uilab/node_modules/puppeteer/lib/puppeteer/puppeteer.js';

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1226_10');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\\.+[\\/])+/, ''));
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

const OWNER = {
  key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all',
  permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1
};

const DATA = {
  church_users: { u_owner: OWNER },
  church_classes: {}, church_teachers: {},
  church_stu_elem: { e1: { name: '초등학생', grade: '1학년' } }, church_stu_kinder: { k1: { name: '유치부생', grade: '3세반' } },
  church_stu_youth: {}, church_att_youth: {}, church_absn_youth: {}, church_off_youth: {}, church_tal_youth: {}, church_taluse_youth: {},
  church_talset_youth: null, church_talper_youth: null, church_record_youth: {},
  church_att_elem: {}, church_att_kinder: {},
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
      categories: [{ id: 1001, name: '간식비', budget: 200000, support: 0, reserve: 0, yearMonth: YM }], expenses: []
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
      expenses: []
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
  const pmod = await import(PUPPETEER_ENTRY);
  const puppeteer = pmod.default || pmod;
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
  const asserts = [];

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
        if (sessionStorage.getItem('__seeded_1226_10')) return;
        sessionStorage.setItem('__seeded_1226_10', '1');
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
    const hub = !!l && getComputedStyle(l).display !== 'none';
    const overDoc = document.documentElement.scrollWidth <= innerWidth + 1;
    const overHub = !hub || (l && l.scrollWidth <= l.clientWidth + 1);
    const tx = (e) => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    return {
      hash: location.hash, tab: sessionStorage.getItem('church_hub_tab'), dept: sessionStorage.getItem('church_program_dept'),
      ytab: sessionStorage.getItem('church_stu_tab_youth'), state: history.state, len: history.length, hub, acct: !l || getComputedStyle(l).display === 'none',
      tip: (() => { const t = document.getElementById('chExitTip'); return t ? t.textContent : ''; })(),
      manage: vis('viewManageArea'), deptBadge: tx(document.getElementById('deptBadge')),
      cats: Array.from(document.querySelectorAll('#categoryCardsContainer .category-name')).map((e) => e.textContent),
      menuNames: Array.from(document.querySelectorAll('.ch-menu-item .nm')).map(tx),
      menuCount: document.querySelectorAll('.ch-menu-item').length, menuDataTabs: document.querySelectorAll('.ch-menu-item[data-tab]').length,
      screenTitle: tx(document.querySelector('#deptLauncher .ch-screen')), backText: tx(document.querySelector('#deptLauncher .ch-back')),
      homeShown: !!document.querySelector('#deptLauncher .ch-depts'),
      deptTabs: Array.from(document.querySelectorAll('#deptLauncher .ch-deptscope .ch-div .ch-btn')).map(tx),
      stuTabs: Array.from(document.querySelectorAll('#deptLauncher .ch-stu-tabs .ch-btn .tx')).map(tx),
      subDisp: (() => { const s = document.querySelector('#deptLauncher .ch-stu-subtabs'); return s ? getComputedStyle(s).display : ''; })(),
      scopeCls: (() => { const s = document.querySelector('#deptLauncher .ch-deptscope'); return s ? s.className : ''; })(),
      cards: document.querySelectorAll('#deptLauncher .ch-stu-card').length,
      attRows: document.querySelectorAll('#deptLauncher [data-sid]').length,
      statText: tx(document.querySelector('#deptLauncher .ch-stu-stat')), bodyText: tx(document.getElementById('deptLauncher')),
      over: overDoc && overHub
    };
  });
  const goBack = async (page, ms) => { await page.goBack({ timeout: 700 }).catch(() => {}); await sleep(ms == null ? 450 : ms); };
  const click = async (page, sel, ms) => { await page.click(sel); await sleep(ms == null ? 450 : ms); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); shots.push(p); return p; };
  const noElemWrite = (net) => net.filter((n) => n.m !== 'GET' && /^church_(stu|att|absn|off|tal|taluse|talset|record)_(elem|kinder)/.test(n.p)).length === 0;

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';

    /* ===== T1) 중고등부 메뉴 → 학생 관리 → 학생 추가·출석·출석현황 → 뒤로가기 역순 → youth-portal → home ===== */
    {
      const page = await newPage(w, h);
      const len0 = await bootHub(page);
      const s0 = await st(page);
      ck(tag + ' T1-0 허브 시작: base·#home·홈 화면', s0.len === len0 && s0.state && s0.state.ch === 'base' && s0.hash === '#home' && s0.tab === 'home' && s0.homeShown, s0);

      await click(page, '.ch-dept[data-dept="중고등부"]', 600);
      const sP = await st(page);
      ck(tag + ' T1-1 홈→중고등부: youth-portal(유초등부처럼 메뉴 화면) · depth 0 · #youth-portal · 회계로 바로 안 튐', sP.hub && sP.tab === 'youth-portal' && sP.hash === '#youth-portal' && sP.state && sP.state.ch === 1 && sP.state.tab === 'youth-portal' && sP.state.depth === 0 && sP.acct === false && sP.dept === null, sP);
      ck(tag + ' T1-2 중고등부 메뉴는 카드 2개(학생 관리·회계)만 · 유초등부 6메뉴 아님 · 제목 중고등부', sP.menuCount === 2 && sP.menuNames.join(',') === '학생 관리,회계' && sP.menuDataTabs === 0 && sP.screenTitle === '중고등부' && sP.backText === '← 부서' && sP.over, { names: sP.menuNames, title: sP.screenTitle, back: sP.backText, over: sP.over });
      if (w === 390) await shot(page, '1226_10_youth_portal_390px.png');

      await click(page, '.ch-menu-item[data-ytab="youth-student"]', 900);
      const sS = await st(page);
      ck(tag + ' T1-3 중고등부→학생 관리: youth-student · depth 1 · #youth-student?… · 제목 학생 관리 · ← 메뉴', sS.tab === 'youth-student' && sS.state && sS.state.tab === 'youth-student' && sS.state.depth === 1 && sS.hash.indexOf('#youth-student') === 0 && sS.screenTitle === '학생 관리' && sS.backText === '← 메뉴', { tab: sS.tab, st: sS.state, hash: sS.hash, title: sS.screenTitle });
      ck(tag + ' T1-4 부서 탭은 중고등부 하나만 (유치부·초등부 없음)', sS.deptTabs.length === 1 && sS.deptTabs[0].indexOf('중고등부') >= 0 && /dept-youth/.test(sS.scopeCls), { tabs: sS.deptTabs, cls: sS.scopeCls });
      ck(tag + ' T1-5 탭은 출석체크|출석현황|학생 명단 3개만 · 달란트 없음 · 2단 하위탭 숨김', sS.stuTabs.join('|') === '출석체크|출석현황|학생 명단' && sS.subDisp === 'none' && sS.bodyText.indexOf('달란트') < 0, { tabs: sS.stuTabs, sub: sS.subDisp });
      ck(tag + ' T1-6 빈 상태 안내 문구 · 유초등부 학생 안 섞임 · 가로 넘침 없음', sS.bodyText.indexOf('등록된 학생이 없습니다. "학생 명단" 탭에서 학생을 추가하세요.') >= 0 && sS.bodyText.indexOf('초등학생') < 0 && sS.bodyText.indexOf('유치부생') < 0 && sS.over, { over: sS.over });
      if (w === 390) await shot(page, '1226_10_youth_student_empty_390px.png');

      /* 학생 명단 탭 → + 학생 추가(중1) */
      await click(page, '[data-youth-stu-tab="roster"]', 350);
      const sR0 = await st(page);
      ck(tag + ' T1-7 학생 명단 탭: 빈 명단 + 추가/일괄 버튼 · depth 2 · sub roster', sR0.ytab === 'roster' && sR0.state.depth === 2 && sR0.state.sub && sR0.state.sub.church_stu_tab_youth === 'roster' && sR0.bodyText.indexOf('등록된 학생이 없습니다.') >= 0 && await page.$('#chStuAdd') !== null && await page.$('#chStuBulk') !== null, sR0.state);
      await click(page, '#chStuAdd', 250);
      const formInfo = await page.evaluate(() => {
        const ov = document.querySelector('div[style*="100001"]');
        if (!ov) return null;
        const fLab = (t) => { const l = Array.from(ov.querySelectorAll('label.ch-flabel')).find((x) => x.textContent.indexOf(t) >= 0); return l ? l.nextElementSibling : null; };
        const gOpts = Array.from(ov.querySelectorAll('#chYouthGradeList option')).map((o) => o.value);
        const nm = fLab('이름'), gr = fLab('학년/반');
        if (nm) nm.value = '중고생';
        if (gr) gr.value = '중1';
        const sv = Array.from(ov.querySelectorAll('button')).find((b) => b.textContent.trim() === '저장');
        if (sv) sv.click();
        return { gOpts, gradeLabel: gr ? gr.closest('label') ? '' : '' : '', hasGrade: !!gr };
      });
      await sleep(500);
      ck(tag + ' T1-8 추가 팝업: 학년 선택 옵션 중1~고3(datalist) · 이름/학년 칸 있음', !!formInfo && formInfo.gOpts.join(',') === '중1,중2,중3,고1,고2,고3' && formInfo.hasGrade, formInfo);

      const db1 = await page.evaluate(() => {
        const y = window.__db.church_stu_youth || {};
        const id = Object.keys(y).find((k) => y[k] && y[k].name === '중고생');
        return {
          id, rec: id ? y[id] : null, yCount: Object.keys(y).length,
          elem: Object.keys(window.__db.church_stu_elem || {}), kinder: Object.keys(window.__db.church_stu_kinder || {}),
          elemRec: (window.__db.church_stu_elem || {}).e1, kinderRec: (window.__db.church_stu_kinder || {}).k1,
          badWrites: window.__net.filter((n) => n.m !== 'GET' && /^church_(stu|att|absn|off|tal|taluse|talset|record)_(elem|kinder)/.test(n.p)).map((n) => n.m + ' ' + n.p)
        };
      });
      ck(tag + ' T1-9 학생은 church_stu_youth 에만 저장(중1) · elem/kinder 쓰기 0 · 유초등부 데이터 그대로', !!db1.id && db1.rec.grade === '중1' && db1.yCount === 1 && db1.elem.join(',') === 'e1' && db1.kinder.join(',') === 'k1' && db1.elemRec.name === '초등학생' && db1.kinderRec.name === '유치부생' && db1.badWrites.length === 0, db1);
      const sR1 = await st(page);
      ck(tag + ' T1-10 학생 명단 카드 표시(중고생 · 🏫 중1) · 가로 넘침 없음', sR1.cards === 1 && sR1.bodyText.indexOf('중고생') >= 0 && sR1.bodyText.indexOf('중1') >= 0 && sR1.over, { cards: sR1.cards, over: sR1.over });
      if (w === 390) await shot(page, '1226_10_youth_student_roster_390px.png');

      /* 출석체크 탭 → 출석 클릭 */
      await click(page, '[data-youth-stu-tab="att"]', 350);
      const sA0 = await st(page);
      ck(tag + ' T1-11 출석체크 탭: 학생 줄 표시 · depth 3 · sub att', sA0.ytab === 'att' && sA0.state.depth === 3 && sA0.attRows === 1 && sA0.bodyText.indexOf('중고생') >= 0 && sA0.over, { rows: sA0.attRows, st: sA0.state });
      if (w === 390) await shot(page, '1226_10_youth_student_att_390px.png');
      await click(page, '#deptLauncher [data-sid]', 600);
      const db2 = await page.evaluate(() => {
        const a = window.__db.church_att_youth || {}; const k = Object.keys(a)[0] || '';
        const y = window.__db.church_stu_youth || {}; const id = Object.keys(y)[0] || '';
        return { k, v: k ? a[k][id] : null, yTal: window.__db.church_tal_youth || null,
          elemAtt: window.__db.church_att_elem || {}, kinderAtt: window.__db.church_att_kinder || {},
          badWrites: window.__net.filter((n) => n.m !== 'GET' && /^church_(att|absn|off)_(elem|kinder)/.test(n.p)).map((n) => n.m + ' ' + n.p) };
      });
      ck(tag + ' T1-12 출석 클릭 → church_att_youth/<주일>/<id>=true · elem/kinder 출석 쓰기 0', !!db2.k && db2.v === true && Object.keys(db2.elemAtt).length === 0 && Object.keys(db2.kinderAtt).length === 0 && db2.badWrites.length === 0, db2);

      /* 출석현황 탭 */
      await click(page, '[data-youth-stu-tab="stat"]', 420);
      const sSt = await st(page);
      ck(tag + ' T1-13 출석현황: 출석률 100% · 학생별 표에 중고생 · 가로 넘침 없음', sSt.ytab === 'stat' && sSt.state.depth === 4 && sSt.bodyText.indexOf('중고등부 출석 현황') >= 0 && sSt.bodyText.indexOf('출석률 100%') >= 0 && sSt.statText.indexOf('중고생') >= 0 && sSt.over, { rate100: sSt.bodyText.indexOf('출석률 100%') >= 0, over: sSt.over });
      if (w === 390) await shot(page, '1226_10_youth_student_stat_390px.png');

      /* 뒤로가기 역순: stat → att → roster → att → youth-portal */
      const seq = [];
      for (let i = 0; i < 4; i++) {
        await goBack(page, 550);
        const x = await st(page);
        seq.push(x.tab === 'youth-student' ? x.ytab : x.tab);
      }
      ck(tag + ' T1-14 뒤로가기 ×4 = 출석체크 → 학생 명단 → 출석체크 → youth-portal (역순 복원)', seq.join('>') === 'att>roster>att>youth-portal', seq.join('>'));
      const sBackP = await st(page);
      ck(tag + ' T1-15 youth-portal 복귀: #youth-portal · depth 0 · 카드 2개', sBackP.hub && sBackP.tab === 'youth-portal' && sBackP.hash === '#youth-portal' && sBackP.state && sBackP.state.tab === 'youth-portal' && sBackP.state.depth === 0 && sBackP.menuCount === 2, sBackP.state);

      /* youth-portal 뒤로가기 → home */
      await goBack(page, 550);
      const sHome = await st(page);
      ck(tag + ' T1-16 youth-portal 뒤로가기 → home(부서 선택) · 해시 #home · 앱 유지', !page.leftApp && sHome.hub && sHome.tab === 'home' && sHome.hash === '#home' && sHome.homeShown, { tab: sHome.tab, st: sHome.state, hash: sHome.hash, tip: sHome.tip });
      await goBack(page, 450);
      const sTip = await st(page);
      ck(tag + ' T1-17 home 뒤로가기 1회차 → 종료 안내 토스트 · 아직 앱 유지', !page.leftApp && sTip.tab === 'home' && sTip.tip === '뒤로가기를 한 번 더 누르면 종료됩니다', { tip: sTip.tip, tab: sTip.tab });
      await goBack(page, 700);
      ck(tag + ' T1-18 home 에서 2회차 뒤로가기 → 앱 종료(페이지 이탈)', page.leftApp, { left: page.leftApp });
      await page.close();
    }

    /* ===== T2) home → 중고등부 메뉴 → 회계(기존 중고등부 회계) → 뒤로가기(2회 규칙) → youth-portal → home → 종료 ===== */
    {
      const page = await newPage(w, h);
      await bootHub(page);
      await click(page, '.ch-dept[data-dept="중고등부"]', 550);
      await click(page, '.ch-menu-item[data-ytab="acct"]', 1900);
      try { await page.waitForFunction(() => document.querySelectorAll('#categoryCardsContainer .category-card').length > 0, { timeout: 5000 }); } catch (e) {}
      await sleep(250);
      const sA = await st(page);
      ck(tag + ' T2-1 중고등부 메뉴→회계: 기존 중고등부 회계 열림(#acct · depth 1 · dept 중고등부 · 중고등 데이터)', sA.acct && sA.hub === false && sA.dept === '중고등부' && sA.hash === '#acct' && sA.state && sA.state.ch === 'acct' && sA.state.fromHub === 1 && sA.state.depth === 1 && sA.deptBadge.indexOf('중고등부') >= 0 && sA.cats.indexOf('중고등 간식비') >= 0 && sA.manage && sA.over, { dept: sA.dept, hash: sA.hash, st: sA.state, cats: sA.cats, over: sA.over });
      if (w === 390) await shot(page, '1226_10_youth_acct_390px.png');

      await goBack(page, 550);
      const sB1 = await st(page);
      ck(tag + ' T2-2 회계 뒤로가기 1회차 → 안내(중고등부 메뉴로 이동합니다)만 · 회계 유지(2회 규칙)', sB1.acct && sB1.dept === '중고등부' && sB1.tip === '뒤로가기를 한 번 더 누르면 중고등부 메뉴로 이동합니다' && sB1.state && sB1.state.ch === 'acct', { tip: sB1.tip, st: sB1.state, dept: sB1.dept });
      await goBack(page, 1700);
      try { await page.waitForFunction(() => { const l = document.getElementById('deptLauncher'); return l && getComputedStyle(l).display !== 'none'; }, { timeout: 5000 }); } catch (e) {}
      await sleep(300);
      const sB2 = await st(page);
      ck(tag + ' T2-3 3초 안 2회차 뒤로가기 → youth-portal 복귀 · dept 해제 · #youth-portal · 카드 2개', !page.leftApp && sB2.hub && sB2.tab === 'youth-portal' && sB2.dept === null && sB2.hash === '#youth-portal' && sB2.state && sB2.state.tab === 'youth-portal' && sB2.state.depth === 0 && sB2.menuCount === 2, { tab: sB2.tab, dept: sB2.dept, st: sB2.state, hash: sB2.hash });
      await goBack(page, 550);
      const sH = await st(page);
      ck(tag + ' T2-4 이어서 뒤로가기 → home(부서 선택) · #home', !page.leftApp && sH.hub && sH.tab === 'home' && sH.hash === '#home' && sH.homeShown, { tab: sH.tab, st: sH.state, hash: sH.hash });
      await goBack(page, 450);
      const sT = await st(page);
      ck(tag + ' T2-5 home 뒤로가기 1회차 → 종료 안내', !page.leftApp && sT.tip === '뒤로가기를 한 번 더 누르면 종료됩니다', sT.tip);
      await goBack(page, 700);
      ck(tag + ' T2-6 2회차 뒤로가기 → 앱 종료', page.leftApp, page.leftApp);
      await page.close();
    }
  }

  const report = { checksFailed: bad, consoleErrors: errors, shots, tests: asserts.length };
  fs.writeFileSync(path.join(OUT, 'report_1226_10.json'), JSON.stringify(report, null, 2));
  await browser.close();
  srv.close();
  if (errors.length) console.log('CONSOLE ERRORS:\n' + errors.map((e) => JSON.stringify(e)).join('\n'));
  if (bad.length) {
    console.log('FAILED ' + bad.length + ' checks');
    bad.forEach((b) => console.log('FAIL ' + b.name + ' ' + JSON.stringify(b.detail).slice(0, 500)));
    process.exit(1);
  }
  console.log('ALL CHECKS PASSED · console errors 0 · shots: ' + shots.length);
  shots.forEach((s) => console.log(s));
})();
