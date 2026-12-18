// 1218-87 검증: PR #83 4번(주일 행사·생일 칩) 원복 · 회계 checkPerm permAdmin 반영(보기 전용 잠금)
// sizes: 390×844 · 1280×900 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 스크린샷
// usage: node test/browser_1218_87.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_87');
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

const pad2 = (n) => (n < 10 ? '0' : '') + n;
const fmtD = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const addD = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const NOW = new Date();
const MON = addD(NOW, -((NOW.getDay() + 6) % 7));      /* 보고 있는 주간 월요일 */
const WEEK_KEY = fmtD(MON);
const SUN = addD(MON, 6);
const SAT = addD(MON, 5);
const BDAY_IN = addD(MON, 2);                          /* 이번 주 수요일생 */
const bdStr = (d, y) => y + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const YM = NOW.getFullYear() + '-' + pad2(NOW.getMonth() + 1);

const OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' } };
/* 1218-87 회계 잠금 검증 대상: 오너가 본인이 탭 권한을 직접 정함(permAdmin) + 회계 보기 권한만(view) */
const OWNER_VIEW = { key: 'u_view', name: '최성영', role: 'owner', dept: '유초등부', permAdmin: true, perms: { elem: 'view', mid: 'view', sunday: 'view', event: 'view', student: 'view', teacher: 'view', manual: 'view' } };
const TEACHER_VIEW = { key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'class', perms: { elem: 'view', sunday: 'view', event: 'view', student: 'view', teacher: 'view', manual: 'view' } };

const DATA = {
  church_users: {
    u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uid_owner', permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 },
    u_km: { name: '김지훈', role: 'teacher', dept: '초등부', uid: 'uid_km', tid: 'te3', scope: 'class', perms: { elem: 'view', sunday: 'view', event: 'view', student: 'view', teacher: 'view', manual: 'view' }, createdAt: 2 },
    u_view: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uid_view', permAdmin: true, perms: { elem: 'view', mid: 'view', sunday: 'view', event: 'view', student: 'view', teacher: 'view', manual: 'view' }, createdAt: 3 }
  },
  church_classes: { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] } },
  church_teachers: { tmx1: { dept: 'elem', grade: '교무', name: '최성영' }, te3: { dept: 'elem', grade: '3학년', name: '김지훈', cids: ['c1'], cidsSet: true } },
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', teacher: '김지훈', birth: '2016-03-02' },
    s2: { name: '박하늘', grade: '3학년', cid: 'c1', teacher: '김지훈', birth: bdStr(BDAY_IN, 2015) }
  },
  church_stu_kinder: { k1: { name: '최그린', grade: '5세반', birth: bdStr(BDAY_IN, 2021) } },
  church_events: {
    e1: { title: '겨울 수련회', start: fmtD(SAT), end: fmtD(SUN), place: '광양수련원', divs: { elem: 1 }, checklist: [] },
    e2: { title: '다음 주 송년예배', start: fmtD(addD(MON, 12)), divs: { elem: 1, kinder: 1 } }
  },
  church_week_elem: { [WEEK_KEY]: { sunday: fmtD(SUN), topic: '51과 새 하늘과 새 땅', verse: '요한계시록 21:1', verseText: '또 내게 새 하늘과 새 땅을 보니', monthVerse: '시편 1:1 복 있는 사람은', updatedAt: 1 } },
  church_week_kinder: { [WEEK_KEY]: { sunday: fmtD(SUN), topic: '51과 새 하늘과 새 땅', updatedAt: 1 } },
  church_curriculum: { [fmtD(SUN)]: { elem: '새 하늘과 새 땅', no: '51', kinder: '새 하늘과 새 땅' } },
  church_feedback: {
    f1: { id: 'f1', title: '달란트 표 글씨가 작아요', body: '작아요', name: '위하영', anon: false, div: '초등부', at: Date.now() - 3600000 },
    f2: { id: 'f2', title: '출석체크 반 순서', body: '순서', name: '익명', anon: true, div: '초등부', at: Date.now() - 7200000, status: 'new' }
  },
  church_pending: { uid_new1: { key: 'u_new1', name: '박새로', dept: '초등부', createdAt: 1 }, uid_new2: { key: 'u_new2', name: '김신청', dept: '유치부', createdAt: 2 } },
  church_att_elem: {}, church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
  church_tal_elem: {}, church_tal_kinder: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {}, church_backup: {},
  church_ok: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_att_kinder: {}, church_sharefmt: null,
  /* 회계 화면(유초등부) 가짜 데이터 */
  church_budget_system: {
    state: {
      activeView: 'manage', selectedDept: '유초등부', selectedYearMonth: YM,
      openCategoryIds: ['c1'], currentSubCategoryId: null, editingCategoryId: null, editingExpenseId: null,
      voucher: { bank: '', holder: '', account: '', claimant: '' },
      categories: [
        { id: 'c1', name: '간식비', budget: 500000, yearMonth: YM },
        { id: 'c2', name: '활동비', budget: 300000, yearMonth: YM }
      ],
      expenses: [
        { id: 'e1', categoryId: 'c1', date: fmtD(SUN), desc: '주일 간식', amount: 45000, buyer: '김지훈', status: 'done', receiptImgs: [] }
      ]
    },
    snapshots: [], changeLog: [], restorePw: null, updatedAt: 1000, clientId: 'test'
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
  const reply = (v) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))), text: () => Promise.resolve(JSON.stringify(v === undefined ? null : v)) });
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
const SIZES = [[390, 844], [1280, 900], [360, 640]];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, shots: [], errors: [] };

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(350);

    /* 1) 주일 화면(관리자 로그인): 행사·생일 칩이 뜨지 않는다 */
    await page.evaluate((u) => {
      try { localStorage.clear(); } catch (e) {}
      sessionStorage.removeItem('church_program_dept');
      sessionStorage.setItem('church_user', JSON.stringify(u));
      sessionStorage.setItem('church_hub_tab', 'sunday');
      sessionStorage.setItem('church_div', 'elem');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
    }, OWNER);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1400);
    const weekly = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      const t = root ? root.textContent : '';
      return {
        rootShown: !!root && getComputedStyle(root).display !== 'none',
        hasGrid: !!root && !!root.querySelector('.ch-wk-grid'),
        alertRow: !!root && !!root.querySelector('.ch-wk-alerts'),
        alertChip: !!root && !!root.querySelector('.ch-wk-alert'),
        chipEmoji: t.indexOf('🎉') >= 0 || t.indexOf('🎂') >= 0,
        evTitleShown: t.indexOf('겨울 수련회') >= 0,
        editBtn: (Array.from((root || document).querySelectorAll('.ch-wkbar button')).find((b) => b.textContent.indexOf('수정하기') >= 0) || {}).textContent || '',
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const p1 = path.join(OUT, '1218_87_weekly_no_chips_' + w + '.png');
    await page.screenshot({ path: p1 }); report.shots.push(p1);

    /* 1-b) 유지 확인: PR #83 1번(자물쇠 축약) — 행사관리 화면 「🔒 수정」 */
    await page.evaluate((u) => {
      sessionStorage.setItem('church_user', JSON.stringify(u));
      sessionStorage.setItem('church_hub_tab', 'event');
      sessionStorage.setItem('church_div', 'elem');
    }, TEACHER_VIEW);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1100);
    const evLock = await page.evaluate(() => {
      const b = document.getElementById('chEvLock');
      const root = document.getElementById('deptLauncher');
      return {
        txt: b ? b.textContent.trim() : '',
        oldLong: !!root && (root.textContent.indexOf('권한없음') >= 0 || root.textContent.indexOf('수정 권한 없음') >= 0),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });

    /* 2) 회계 화면: owner + permAdmin:true + perms:{elem:'view'} → checkPerm 뒤에도 보기 전용 */
    await page.evaluate((u) => {
      try { localStorage.clear(); } catch (e) {}
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
      sessionStorage.setItem('church_user', JSON.stringify(u));
      sessionStorage.setItem('church_program_dept', '유초등부');
      sessionStorage.removeItem('church_hub_tab');
      sessionStorage.removeItem('church_div');
    }, OWNER_VIEW);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1600);
    const acct1 = await page.evaluate(async () => {
      const u = JSON.parse(sessionStorage.getItem('church_user') || '{}');
      const guard = (typeof window.guardRestore === 'function') ? await window.guardRestore() : null;
      const badge = document.getElementById('modeBadge');
      const cf = document.getElementById('categoryFormCard');
      const nets = (window.__net || []).filter((x) => x.m === 'GET' && x.p === 'church_users/u_view').length;
      return {
        isAdmin: (typeof isAdmin !== 'undefined') ? isAdmin : null,
        canEdit: (typeof canEdit !== 'undefined') ? canEdit : null,
        viewerMode: document.body.classList.contains('viewer-mode'),
        badge: badge ? badge.textContent.trim() : '',
        deptBadge: (document.getElementById('deptBadge') || {}).textContent || '',
        sessPermAdmin: u.permAdmin, sessElem: (u.perms || {}).elem,
        checkPermCalls: nets,
        guardRestore: guard,
        formHidden: !!cf && getComputedStyle(cf).display === 'none',
        hasData: (document.body.textContent || '').indexOf('간식비') >= 0,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const p2 = path.join(OUT, '1218_87_acct_viewonly_' + w + '.png');
    await page.screenshot({ path: p2 }); report.shots.push(p2);

    /* 화면 전환 시점에 다시 도는 checkPerm(visibilitychange) 뒤에도 그대로 보기 전용 */
    await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(600);
    const acct2 = await page.evaluate(async () => {
      const u = JSON.parse(sessionStorage.getItem('church_user') || '{}');
      const nets = (window.__net || []).filter((x) => x.m === 'GET' && x.p === 'church_users/u_view').length;
      return {
        isAdmin: (typeof isAdmin !== 'undefined') ? isAdmin : null,
        canEdit: (typeof canEdit !== 'undefined') ? canEdit : null,
        viewerMode: document.body.classList.contains('viewer-mode'),
        badge: (document.getElementById('modeBadge') || {}).textContent.trim(),
        sessPermAdmin: u.permAdmin, sessElem: (u.perms || {}).elem,
        checkPermCalls: nets,
        guardRestore: (typeof window.guardRestore === 'function') ? await window.guardRestore() : null,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });

    report.sizes[key] = { weekly, evLock, acct1, acct2 };
    await page.close();
  }

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    if (!s.weekly.rootShown || !s.weekly.hasGrid) bad.push(k + '/주일 화면 렌더: ' + JSON.stringify(s.weekly));
    if (s.weekly.alertRow || s.weekly.alertChip || s.weekly.chipEmoji || s.weekly.evTitleShown) bad.push(k + '/주일 칩이 아직 뜬다: ' + JSON.stringify(s.weekly));
    if (!s.weekly.over) bad.push(k + '/주일 가로 넘침');
    if (s.evLock.txt.indexOf('🔒 수정') < 0 || s.evLock.oldLong) bad.push(k + '/행사관리 자물쇠 버튼(유지 확인): ' + JSON.stringify(s.evLock));
    if (!s.evLock.over) bad.push(k + '/행사관리 가로 넘침');
    if (s.acct1.isAdmin !== false || s.acct1.canEdit !== false || !s.acct1.viewerMode) bad.push(k + '/회계가 수정 모드로 풀림: ' + JSON.stringify(s.acct1));
    if (s.acct1.badge.indexOf('[보기 전용]') < 0 || s.acct1.badge.indexOf('[수정 모드]') >= 0) bad.push(k + '/회계 배지: ' + JSON.stringify(s.acct1.badge));
    if (s.acct1.sessPermAdmin !== true || s.acct1.sessElem !== 'view') bad.push(k + '/세션 permAdmin·perms: ' + JSON.stringify(s.acct1));
    if (!(s.acct1.checkPermCalls >= 1)) bad.push(k + '/checkPerm 미실행: ' + s.acct1.checkPermCalls);
    if (s.acct1.guardRestore !== false || !s.acct1.formHidden) bad.push(k + '/수정 차단 확인: ' + JSON.stringify({ g: s.acct1.guardRestore, hidden: s.acct1.formHidden }));
    if (!s.acct1.hasData) bad.push(k + '/회계 데이터 미표시');
    if (!s.acct1.over) bad.push(k + '/회계 가로 넘침');
    if (s.acct2.isAdmin !== false || s.acct2.canEdit !== false || !s.acct2.viewerMode) bad.push(k + '/checkPerm 재실행 뒤 수정 모드로 풀림: ' + JSON.stringify(s.acct2));
    if (s.acct2.badge.indexOf('[보기 전용]') < 0 || s.acct2.badge.indexOf('[수정 모드]') >= 0) bad.push(k + '/회계 배지(재실행): ' + JSON.stringify(s.acct2.badge));
    if (!(s.acct2.checkPermCalls > s.acct1.checkPermCalls)) bad.push(k + '/checkPerm 재실행 안 됨: ' + s.acct1.checkPermCalls + '→' + s.acct2.checkPermCalls);
    if (s.acct2.guardRestore !== false) bad.push(k + '/재실행 뒤 guardRestore: ' + s.acct2.guardRestore);
    if (!s.acct2.over) bad.push(k + '/회계(재실행) 가로 넘침');
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_87.json') };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_87.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close();
  process.exit(out.ok ? 0 : 1);
})();
