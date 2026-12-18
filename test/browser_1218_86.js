// 1218-86 검증: 자물쇠 축약 · 전 탭 권한 즉시 반영 · 회계 permAdmin · 주일↔행사·생일 연동 · 관리자 알림 배지
// sizes: 390×844 · 1280×900 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 스크린샷
// usage: node test/browser_1218_86.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_86');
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
const NEXT_SAT = addD(MON, 12);                        /* 다음 주 토요일 (14일 안) */
const OLD = addD(MON, -30);
const BDAY_IN = addD(MON, 2);                          /* 이번 주 수요일생 */
const BDAY_OUT = addD(MON, 9);                         /* 다음 주(주간 밖) 생일 */
const bdStr = (d, y) => y + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());

const OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' } };
const TEACHER_EDIT = { key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'class', perms: { elem: 'view', sunday: 'edit', event: 'edit', student: 'view', teacher: 'view', manual: 'view' } };

const DATA = {
  church_users: {
    u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uid_owner', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 },
    u_km: { name: '김지훈', role: 'teacher', dept: '초등부', uid: 'uid_km', tid: 'te3', scope: 'class', perms: { elem: 'view', sunday: 'edit', event: 'edit', student: 'view', teacher: 'view', manual: 'view' }, createdAt: 2 }
  },
  church_classes: { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] } },
  church_teachers: { tmx1: { dept: 'elem', grade: '교무', name: '최성영' }, te3: { dept: 'elem', grade: '3학년', name: '김지훈', cids: ['c1'], cidsSet: true } },
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', teacher: '김지훈', birth: '2016-03-02' },
    s2: { name: '박하늘', grade: '3학년', cid: 'c1', teacher: '김지훈', birth: bdStr(BDAY_IN, 2015) },
    s3: { name: '한주간밖', grade: '3학년', cid: 'c1', teacher: '김지훈', birth: bdStr(BDAY_OUT, 2015) }
  },
  church_stu_kinder: { k1: { name: '최그린', grade: '5세반', birth: bdStr(BDAY_IN, 2021) } },
  church_events: {
    e1: { title: '겨울 수련회', start: fmtD(SAT), end: fmtD(SUN), place: '광양수련원', divs: { elem: 1 }, checklist: [{ t: '차량 예약', d: false }] },
    e2: { title: '다음 주 송년예배', start: fmtD(NEXT_SAT), divs: { elem: 1, kinder: 1 } },
    e3: { title: '지난 여름 수련회', start: fmtD(OLD), divs: { elem: 1 } },
    e4: { title: '유치부 전용 행사', start: fmtD(SAT), divs: { kinder: 1 } }
  },
  church_week_elem: { [WEEK_KEY]: { sunday: fmtD(SUN), topic: '51과 새 하늘과 새 땅', verse: '요한계시록 21:1', verseText: '또 내가 새 하늘과 새 땅을 보니 첫 하늘과 첫 땅이 없어졌고', monthVerse: '시편 1:1 복 있는 사람은', updatedAt: 1 } },
  church_week_kinder: { [WEEK_KEY]: { sunday: fmtD(SUN), topic: '51과 새 하늘과 새 땅', updatedAt: 1 } },
  church_curriculum: { [fmtD(SUN)]: { elem: '새 하늘과 새 땅', no: '51', kinder: '새 하늘과 새 땅' } },
  church_feedback: {
    f1: { id: 'f1', title: '달란트 표 글씨가 작아요', body: '휴대폰에서 달란트 표 글씨가 작아서 안 보여요.', name: '위하영', anon: false, div: '초등부', at: Date.now() - 3600000 },
    f2: { id: 'f2', title: '출석체크 반 순서', body: '반 순서를 바꾸고 싶어요.', name: '익명', anon: true, div: '초등부', at: Date.now() - 7200000, status: 'new' },
    f3: { id: 'f3', title: '이미 확인한 건의', body: '확인 중입니다.', name: '김지훈', anon: false, div: '초등부', at: Date.now() - 86400000, status: 'check' },
    f4: { id: 'f4', title: '이미 완료한 건의', body: '고쳤습니다.', name: '김지훈', anon: false, div: '초등부', at: Date.now() - 172800000, status: 'done' }
  },
  church_pending: {
    uid_new1: { key: 'u_new1', name: '박새로', dept: '초등부', createdAt: 1 },
    uid_new2: { key: 'u_new2', name: '김신청', dept: '유치부', createdAt: 2 }
  },
  church_att_elem: {}, church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
  church_tal_elem: {}, church_tal_kinder: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {}, church_backup: {},
  church_ok: {}, church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_att_kinder: {}, church_sharefmt: null, church_teacher_absn_mid: null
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
    /* 관리자(오너)로 로그인 상태 + 메인(메뉴) 화면 */
    await page.evaluate((u) => {
      try { localStorage.clear(); } catch (e) {}
      sessionStorage.setItem('church_user', JSON.stringify(u));
      sessionStorage.setItem('church_hub_tab', 'portal');
      sessionStorage.setItem('church_div', 'elem');
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    }, OWNER);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1200);

    /* 1) 메인 화면: 개선 건의 배지 2 · 가입 승인 대기 배지 2 */
    const portal = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      const fb = document.getElementById('chFbBadge'), ad = document.getElementById('chAdminBadge');
      const rb = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) }; };
      return {
        fbTxt: fb && fb.textContent, fbShown: !!fb && fb.style.display !== 'none' && fb.offsetWidth > 0, fbRect: rb(fb),
        adTxt: ad && ad.textContent, adShown: !!ad && ad.style.display !== 'none' && ad.offsetWidth > 0, adRect: rb(ad),
        adminBtn: !!document.getElementById('chAdminBtn'),
        fbInNav: !!document.getElementById('chFbBtn') && !!document.getElementById('chFbBtn').closest('.ch-nav'),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const p1 = path.join(OUT, '1218_86_portal_badges_' + w + '.png');
    await page.screenshot({ path: p1 }); report.shots.push(p1);

    /* 2) 개선 건의 팝업: 받은 건의 → 미확인 건의를 「완료」 → 배지 2 → 1 */
    await page.evaluate(() => { document.getElementById('chFbBtn').click(); });
    await sleep(150);
    await page.evaluate(() => { const t = document.getElementById('chFbTab-list'); if (t) t.click(); });
    await sleep(500);
    const p2 = path.join(OUT, '1218_86_feedback_modal_' + w + '.png');
    await page.screenshot({ path: p2 }); report.shots.push(p2);
    const fbDone = await page.evaluate(() => {
      const ov = document.getElementById('chFbOverlay');
      const items = ov ? Array.from(ov.querySelectorAll('.ch-fb-item')) : [];
      const it = items.find((i) => { const t = i.querySelector('.ch-fb-title'); return t && t.textContent.trim() === '달란트 표 글씨가 작아요'; });
      if (!it) return { clicked: false, items: items.length };
      const b = Array.from(it.querySelectorAll('button')).find((x) => x.textContent.trim() === '완료');
      if (b) b.click();
      return { clicked: !!b };
    });
    await sleep(500);
    const fbBadge2 = await page.evaluate(() => { const fb = document.getElementById('chFbBadge'); return { txt: fb && fb.textContent, shown: !!fb && fb.style.display !== 'none' }; });
    await page.evaluate(() => { const x = document.getElementById('chFbClose'); if (x) x.click(); });
    await sleep(120);

    /* 3) 주일 화면: 행사·생일 칩 */
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'sunday'); sessionStorage.setItem('church_div', 'elem'); window.CH.hubView(); });
    await sleep(800);
    const weekly = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      const row = root.querySelector('.ch-wk-alerts');
      const chips = row ? Array.from(row.querySelectorAll('.ch-wk-alert')) : [];
      const rr = row ? row.getBoundingClientRect() : null;
      return {
        hasRow: !!row,
        chips: chips.map((c) => c.textContent.trim()),
        evIds: chips.filter((c) => c.hasAttribute('data-ev-id')).map((c) => c.getAttribute('data-ev-id')),
        bdayIds: chips.filter((c) => c.hasAttribute('data-bday-id')).map((c) => c.getAttribute('data-bday-id')),
        rowRight: rr ? Math.round(rr.right) : null,
        rowTop: rr ? Math.round(rr.top) : null,
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        editBtn: (Array.from(root.querySelectorAll('.ch-wkbar button')).find((b) => b.textContent.indexOf('수정하기') >= 0) || {}).textContent || ''
      };
    });
    const p3 = path.join(OUT, '1218_86_weekly_chips_' + w + '.png');
    await page.screenshot({ path: p3 }); report.shots.push(p3);

    /* 행사 칩 클릭 → 행사관리 탭 + 달력 펼침 + 카드 */
    await page.evaluate(() => { const c = document.querySelector('.ch-wk-alert[data-ev-id="e1"]'); if (c) c.click(); });
    await sleep(900);
    const evView = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      return {
        tab: sessionStorage.getItem('church_hub_tab'),
        hasCal: !!root.querySelector('.ch-ev-cell'),
        hasCard: !!document.getElementById('ev-card-e1'),
        hasTitle: root.textContent.indexOf('겨울 수련회') >= 0,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const p4 = path.join(OUT, '1218_86_events_from_chip_' + w + '.png');
    await page.screenshot({ path: p4 }); report.shots.push(p4);

    /* 생일 칩 클릭 → 학생관리 명단 탭 */
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'sunday'); sessionStorage.setItem('church_div', 'elem'); window.CH.hubView(); });
    await sleep(700);
    await page.evaluate(() => { const c = document.querySelector('.ch-wk-alert[data-bday-id="s2"]'); if (c) c.click(); });
    await sleep(900);
    const bdayView = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      return {
        tab: sessionStorage.getItem('church_hub_tab'),
        stuTab: sessionStorage.getItem('church_stu_tab'),
        hasName: root.textContent.indexOf('박하늘') >= 0,
        roster: !!root.querySelector('.ch-stu-card'),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const p5 = path.join(OUT, '1218_86_student_from_bday_' + w + '.png');
    await page.screenshot({ path: p5 }); report.shots.push(p5);

    /* 4) 전 탭 권한 즉시 반영: 김지훈(교사)이 주일 화면을 보다가 관리자가 권한을 view 로 바꾸면 다음 화면 전환에서 잠금 버튼 */
    await page.evaluate((u) => {
      try { window.CH.cacheClear(); } catch (e) {}
      sessionStorage.setItem('church_user', JSON.stringify(u));
      sessionStorage.setItem('church_hub_tab', 'sunday');
      sessionStorage.setItem('church_div', 'elem');
    }, TEACHER_EDIT);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1100);
    const beforePerm = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      return { edit: Array.from(root.querySelectorAll('.ch-wkbar button')).some((b) => b.textContent.indexOf('수정하기') >= 0), txt: (root.querySelector('.ch-wkbar') || {}).textContent || '' };
    });
    await page.evaluate(() => {
      window.__db.church_users.u_km.perms = { elem: 'view', sunday: 'view', event: 'view', student: 'view', teacher: 'view', manual: 'view' };
      window.CH.hubView();   /* 다음 화면 전환 → 최신 권한 확인 → 바뀌면 화면을 부드럽게 다시 그림 */
    });
    await sleep(900);
    const afterPerm = await page.evaluate(() => {
      const root = document.getElementById('deptLauncher');
      const sess = JSON.parse(sessionStorage.getItem('church_user') || '{}');
      const btns = Array.from(root.querySelectorAll('.ch-wkbar button'));
      const lb = btns.find((b) => b.textContent.indexOf('🔒') >= 0);
      const lr = lb ? lb.getBoundingClientRect() : null;
      const t = root.textContent;
      return {
        sundayPerm: (sess.perms || {}).sunday, elemPerm: (sess.perms || {}).elem,
        lockTxt: lb ? lb.textContent.trim() : '',
        hasEdit: btns.some((b) => b.textContent.indexOf('수정하기') >= 0),
        oldLong: t.indexOf('수정 권한 없음') >= 0 || t.indexOf('수정하려면 로그인') >= 0,
        lockRight: lr ? Math.round(lr.right) : null,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const p6 = path.join(OUT, '1218_86_weekly_lock_' + w + '.png');
    await page.screenshot({ path: p6 }); report.shots.push(p6);

    /* 행사관리 화면의 자물쇠 버튼도 같은 축약 문구 */
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'event'); sessionStorage.setItem('church_div', 'elem'); window.CH.hubView(); });
    await sleep(800);
    const evLock = await page.evaluate(() => {
      const b = document.getElementById('chEvLock');
      const r = b ? b.getBoundingClientRect() : null;
      const root = document.getElementById('deptLauncher');
      return { txt: b ? b.textContent.trim() : '', right: r ? Math.round(r.right) : null, oldLong: root.textContent.indexOf('권한없음') >= 0, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const p7 = path.join(OUT, '1218_86_events_lock_' + w + '.png');
    await page.screenshot({ path: p7 }); report.shots.push(p7);

    report.sizes[key] = { portal, fbDone, fbBadge2, weekly, evView, bdayView, beforePerm, afterPerm, evLock };
    await page.close();
  }

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    if (!s.portal.fbShown || s.portal.fbTxt !== '2') bad.push(k + '/개선 건의 배지: ' + JSON.stringify(s.portal));
    if (!s.portal.adShown || s.portal.adTxt !== '2') bad.push(k + '/가입 승인 배지: ' + JSON.stringify(s.portal));
    if (!s.portal.adminBtn || !s.portal.fbInNav) bad.push(k + '/버튼 위치: ' + JSON.stringify(s.portal));
    const W = +k.split('x')[0];
    if (!s.portal.fbRect || s.portal.fbRect.right > W + 1 || s.portal.fbRect.y < 0 || !s.portal.adRect || s.portal.adRect.right > W + 1 || s.portal.adRect.y < 0) bad.push(k + '/배지 화면 밖: ' + JSON.stringify({ fb: s.portal.fbRect, ad: s.portal.adRect }));
    if (!s.portal.over) bad.push(k + '/메인 가로 넘침');
    if (!s.fbDone.clicked) bad.push(k + '/건의 완료 클릭 실패: ' + JSON.stringify(s.fbDone));
    if (s.fbBadge2.txt !== '1' || !s.fbBadge2.shown) bad.push(k + '/건의 완료 뒤 배지 1: ' + JSON.stringify(s.fbBadge2));
    if (!s.weekly.hasRow || s.weekly.chips.length !== 3) bad.push(k + '/주일 칩: ' + JSON.stringify(s.weekly));
    if (s.weekly.evIds.join(',') !== 'e1,e2') bad.push(k + '/주일 행사 칩(이번 주·다음 주): ' + JSON.stringify(s.weekly));
    if (s.weekly.bdayIds.join(',') !== 's2') bad.push(k + '/주일 생일 칩: ' + JSON.stringify(s.weekly));
    if (s.weekly.chips.some((c) => c.indexOf('유치부 전용') >= 0 || c.indexOf('지난 여름') >= 0 || c.indexOf('한주간밖') >= 0)) bad.push(k + '/주일 칩 제외 대상: ' + JSON.stringify(s.weekly.chips));
    if (!s.weekly.over) bad.push(k + '/주일 가로 넘침');
    if (s.evView.tab !== 'event' || !s.evView.hasCal || !s.evView.hasCard || !s.evView.hasTitle) bad.push(k + '/행사 칩 이동: ' + JSON.stringify(s.evView));
    if (!s.evView.over) bad.push(k + '/행사관리 가로 넘침');
    if (s.bdayView.tab !== 'student' || s.bdayView.stuTab !== 'roster' || !s.bdayView.hasName || !s.bdayView.roster) bad.push(k + '/생일 칩 이동: ' + JSON.stringify(s.bdayView));
    if (!s.bdayView.over) bad.push(k + '/학생관리 가로 넘침');
    if (!s.beforePerm.edit) bad.push(k + '/권한 바뀌기 전 수정하기: ' + JSON.stringify(s.beforePerm));
    if (s.afterPerm.sundayPerm !== 'view' || s.afterPerm.elemPerm !== 'view') bad.push(k + '/세션 권한 갱신: ' + JSON.stringify(s.afterPerm));
    if (s.afterPerm.lockTxt.indexOf('🔒 수정') < 0 || s.afterPerm.hasEdit || s.afterPerm.oldLong) bad.push(k + '/권한 바뀐 뒤 주일 잠금 버튼: ' + JSON.stringify(s.afterPerm));
    if (!s.afterPerm.over) bad.push(k + '/주일(잠금) 가로 넘침');
    if (s.evLock.txt.indexOf('🔒 수정') < 0 || s.evLock.oldLong) bad.push(k + '/행사관리 잠금 버튼: ' + JSON.stringify(s.evLock));
    if (!s.evLock.over) bad.push(k + '/행사관리(잠금) 가로 넘침');
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_86.json') };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_86.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close();
  process.exit(out.ok ? 0 : 1);
})();
