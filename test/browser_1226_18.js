// 1226-18 브라우저 검증 (Chrome 390×844 · 360×640) — 세부 화면 맨 위 1단 서브탭 좌우 스와이프
//  T1 학생관리(초등부): 출석|달란트|학생 명단 1단만 스와이프 전환 · 2단(출석체크|출석현황)·부서 선택(.ch-div)·
//     표(.ch-stu-stat)·select·팝업(z-index 100001) 위 스와이프는 무시 · 세로/짧게/사선/느린 밀기 무시
//  T2 교사모임: 교제록|출석체크|출석현황|교사 현황 1단 전환 · 필터 칩(.ch-tchr-mf·.ch-tchr-dept·.ch-tchr-day·.ch-tf-div)·
//     표(.ch-tchr-tb)·탭 줄 위 무시
//  T3 교사 매뉴얼: 공통|유치부|초등부 1단 전환 · 분류 칩(.ch-manual-cats)·팝업(.ch-manual-popup-back) 위 무시
//  T4 회원 관리: 권한|반 관리|기본 목록 관리|수정 이력|백업 1단 전환 · 기본 목록 내부 탭(.ch-mst-tabs)·권한 3단(.ch-permseg) 위 무시
//  T5 중고등부 학생관리: 출석체크|출석현황|학생 명단 1단 전환
//  T6 회계: 기존 .view-tabs 스와이프(1225-212) 그대로 동작 (회귀)
//  T7 주일: 주 이동 스와이프(weekly.js) 그대로 동작하고 탭 스와이프 헬퍼가 방해하지 않는다 (회귀)
//  T8 행사관리: 달력 달 이동 스와이프(events.js) 그대로 동작 (회귀)
//  · 콘솔 에러 0 · 가로 넘침 0 (390×844 전 화면, 360×640 학생·교사모임)
//  스크린샷: test/shots/subtab_swipe_1226_18_390.png 외
// usage: node test/browser_1226_18.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots');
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
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', perms: { elem: 'edit', kinder: 'edit', mid: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit', manual: 'edit', members: 'edit' }, permAdmin: true, createdAt: 1 }
};
const TEACHERS = {
  _init: 1,
  tmx1: { dept: 'elem', grade: '교무', name: '최성영', cids: ['c1'] },
  te3: { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] },
  tk2: { dept: 'kinder', grade: '5세반', name: '김로운', cids: ['c2'] }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['tmx1', 'te3'] },
  c2: { cid: 'c2', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk2'] }
};
const MANUAL = {
  m1: { id: 'm1', title: '주일 예배 안내', body: '예배 순서 안내', cat: 'worship', div: 'common', updatedAt: 1, updatedBy: '최성영' },
  m2: { id: 'm2', title: '유치부 등원 안내', body: '등원 시간 안내', cat: 'worship', div: 'kinder', updatedAt: 2, updatedBy: '최성영' },
  m3: { id: 'm3', title: '초등부 준비물', body: '성경 지참', cat: 'worship', div: 'elem', updatedAt: 3, updatedBy: '최성영' }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1' }, s2: { name: '김은후', grade: '3학년', cid: 'c1' } },
  church_stu_kinder: { k1: { name: '최그린', grade: '5세반', cid: 'c2' } },
  church_stu_youth: { y1: { name: '청년학생', grade: '고1' } },
  church_week_elem: {
    '2026-12-21': { sunday: '2026-12-27', topic: '예수님은 우리의 구주', hymn: '찬송 1장', updatedAt: 1 },
    '2026-12-28': { sunday: '2027-01-03', topic: '새해 첫 주일', hymn: '찬송 2장', updatedAt: 2 }
  },
  church_week_kinder: {},
  church_record_elem: {}, church_record_kinder: {},
  church_att_elem: { '2026-12-20': { s1: true }, '2026-12-27': { s1: true } },
  church_att_kinder: {}, church_att_youth: {},
  church_tal_elem: {}, church_tal_kinder: {}, church_tal_youth: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_curriculum: {},
  church_events: { e1: { title: '성탄 예배', start: '2026-12-25', divs: { elem: 1, kinder: 1 } }, e2: { title: '신년 예배', start: '2027-01-03', divs: { elem: 1 } } },
  church_evatt: {}, church_event_tags: null,
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: MANUAL, church_manual_cats: { worship: { id: 'worship', name: '예배', order: 1 } }, church_manual_links: {}, church_manual_drive: {},
  church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin' }, church_pending: {}, church_sharefmt: {}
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
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기' && m !== '교회학교 회계 접근 권한 없음') report.errors.push({ tag, kind: 'pageerror', text: m.slice(0, 300) }); });
  };
  const uOwner = JSON.parse(JSON.stringify(USERS.u_owner)); uOwner.key = 'u_owner';
  const seedDeep = (u) => {
    try { localStorage.clear(); } catch (e) {}
    try { localStorage.setItem('ch_push_intro_v3_' + u.key, '1'); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };
  const openDeep = async (w, h, url, tag) => {
    const page = await browser.newPage();
    watch(page, tag);
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setUserAgent(UA_CHROME);
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => {
      try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {}
    });
    await page.evaluateOnNewDocument(seedDeep, JSON.parse(JSON.stringify(uOwner)));
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1700);
    return page;
  };
  const openAcct = async (w, h, tag) => {
    const page = await browser.newPage();
    watch(page, tag);
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setUserAgent(UA_CHROME);
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => {
      try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {}
    });
    await page.evaluateOnNewDocument(seedDeep, JSON.parse(JSON.stringify(uOwner)));
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(400);
    await page.evaluate((u) => {
      sessionStorage.setItem('church_user', JSON.stringify(u));
      sessionStorage.setItem('church_program_dept', '유초등부');
      sessionStorage.removeItem('church_hub_tab');
      sessionStorage.removeItem('church_div');
      try { sessionStorage.removeItem('ch_visit_stack'); } catch (e) {}
    }, JSON.parse(JSON.stringify(uOwner)));
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1700);
    return page;
  };

  /* 좌표 스와이프: TouchEvent 를 실제로 던진다 (회계·달력 테스트와 같은 방식) */
  const swipe = (page, sel, x1, y1, x2, y2) => page.evaluate((sel, x1, y1, x2, y2) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const mk = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk(x1, y1)], targetTouches: [mk(x1, y1)], changedTouches: [mk(x1, y1)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [mk(x2, y2)] }));
    return true;
  }, sel, x1, y1, x2, y2);
  const LEFT = (page, sel) => swipe(page, sel, 300, 520, 180, 526);
  const RIGHT = (page, sel) => swipe(page, sel, 180, 520, 300, 526);
  const over = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  /* ===== T1: 학생관리 (390×844) ===== */
  {
    const page = await openDeep(390, 844, base + '?tab=student&div=elem', 'student');
    const info = () => page.evaluate(() => {
      const tx = (b) => (b ? (b.querySelector('.tx') || b).textContent.replace(/\s+/g, ' ').trim() : '');
      const div = document.querySelector('.ch-div .ch-btn.primary');
      return {
        top: tx(document.querySelector('.ch-stu-tabs .ch-btn.primary')),
        sub: tx(document.querySelector('.ch-stu-subtabs .ch-btn.primary')),
        div: div ? div.textContent.trim() : '',
        tab: sessionStorage.getItem('church_stu_tab'),
        divKey: sessionStorage.getItem('church_div'),
        subHidden: document.querySelector('.ch-stu-subtabs') ? document.querySelector('.ch-stu-subtabs').style.display === 'none' : null,
        table: !!document.querySelector('table.ch-stu-stat'),
        overlay: !!document.querySelector('div[style*="100001"]'),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const s0 = await info();
    report.t1 = { s0 };
    ck('390 T1-1 학생관리 초기: 부서 초등부 · 맨 위 1단 출석 · 2단 출석체크 · 가로 넘침 0', s0.div.indexOf('초등부') >= 0 && s0.top === '출석' && s0.sub === '출석체크' && s0.over, s0);
    await LEFT(page, '.ch-deptscope'); await sleep(120);
    const s1 = await info();
    ck('390 T1-2 왼쪽 스와이프(본문 .ch-deptscope) → 1단 출석 → 달란트(달란트 지급) · 세션 탭 저장', s1.top === '달란트' && s1.sub === '달란트 지급' && s1.tab === 'tal' && s1.divKey === 'elem', s1);
    await shot(page, 'subtab_swipe_1226_18_390.png');
    await LEFT(page, '.ch-deptscope'); await sleep(120);
    const s2 = await info();
    ck('390 T1-3 다시 왼쪽 → 학생 명단 (2단 숨김)', s2.top === '학생 명단' && s2.subHidden === true && s2.tab === 'roster', s2);
    await shot(page, 'subtab_swipe_1226_18_student_roster_390.png');
    await LEFT(page, '.ch-deptscope'); await sleep(120);
    const s3 = await info();
    ck('390 T1-4 마지막 탭(학생 명단)에서 더 왼쪽으로 밀어도 순환하지 않는다', s3.top === '학생 명단', s3);
    await RIGHT(page, '.ch-deptscope'); await sleep(120);
    const s4 = await info();
    ck('390 T1-5 오른쪽 스와이프 → 이전 1단 탭 달란트', s4.top === '달란트' && s4.sub === '달란트 지급', s4);
    await RIGHT(page, '.ch-deptscope'); await sleep(120);
    const s5 = await info();
    ck('390 T1-6 다시 오른쪽 → 출석(출석체크)', s5.top === '출석' && s5.sub === '출석체크', s5);
    await RIGHT(page, '.ch-deptscope'); await sleep(120);
    const s6 = await info();
    ck('390 T1-7 첫 탭(출석)에서 더 오른쪽으로 밀어도 그대로', s6.top === '출석' && s6.sub === '출석체크', s6);

    /* 2단·부서·select·탭 줄 위 스와이프는 무시 */
    await LEFT(page, '.ch-stu-subtabs'); await sleep(100);
    const s7 = await info();
    ck('390 T1-8 2단 탭 줄(.ch-stu-subtabs) 위 스와이프는 무시 (출석체크 그대로)', s7.top === '출석' && s7.sub === '출석체크', s7);
    await LEFT(page, '.ch-stu-subtabs .ch-btn:nth-child(2)'); await sleep(100);
    const s8 = await info();
    ck('390 T1-9 2단 탭 버튼(출석현황) 위 스와이프도 무시', s8.top === '출석' && s8.sub === '출석체크', s8);
    await LEFT(page, '.ch-div'); await sleep(100);
    const s9 = await info();
    ck('390 T1-10 부서 선택(.ch-div: 유치부/초등부) 위 스와이프는 무시 — 부서·탭 그대로', s9.divKey === 'elem' && s9.top === '출석', s9);
    await LEFT(page, '.ch-stu-pick'); await sleep(100);
    const s10 = await info();
    ck('390 T1-11 select(반 고르기 .ch-stu-pick) 위 스와이프는 무시', s10.top === '출석' && s10.tab === 'att', s10);
    await LEFT(page, '.ch-stu-tabs'); await sleep(100);
    const s11 = await info();
    ck('390 T1-12 맨 위 1단 탭 줄(.ch-stu-tabs) 자신 위 스와이프는 무시', s11.top === '출석', s11);

    /* 세로·짧게·사선은 무시 */
    await swipe(page, '.ch-deptscope', 200, 500, 194, 380); await sleep(60);
    await swipe(page, '.ch-deptscope', 200, 500, 160, 504); await sleep(60);
    await swipe(page, '.ch-deptscope', 200, 500, 120, 430); await sleep(80);
    const s12 = await info();
    ck('390 T1-13 세로 스크롤·짧은 밀기(40px)·사선(dx -80, dy -70)은 1단 탭 전환 없음', s12.top === '출석', s12);

    /* 500ms 넘게 걸린 밀기는 무시 */
    await page.evaluate(() => {
      const el = document.querySelector('.ch-deptscope');
      const mk = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk(300, 500)], targetTouches: [mk(300, 500)], changedTouches: [mk(300, 500)] }));
    });
    await sleep(650);
    await page.evaluate(() => {
      const el = document.querySelector('.ch-deptscope');
      const mk = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [mk(180, 506)] }));
    });
    await sleep(100);
    const s13 = await info();
    ck('390 T1-14 500ms 넘게 걸린 밀기는 전환하지 않는다', s13.top === '출석', s13);

    /* 출석현황 표 위 스와이프 무시 */
    await page.evaluate(() => { const b = document.querySelectorAll('.ch-stu-subtabs .ch-btn')[1]; if (b) b.click(); });
    await sleep(300);
    const s14 = await info();
    ck('390 T1-15 출석현황 탭 전환: 학생별 표(table.ch-stu-stat) 표시', s14.sub === '출석현황' && s14.table && s14.tab === 'stat', s14);
    await LEFT(page, 'table.ch-stu-stat'); await sleep(120);
    const s15 = await info();
    ck('390 T1-16 표(table.ch-stu-stat) 위 스와이프는 무시 (달란트로 안 넘어감)', s15.top === '출석' && s15.sub === '출석현황' && s15.tab === 'stat', s15);

    /* 팝업(학생 추가, z-index 100001) 위 스와이프 무시 */
    await page.evaluate(() => { const b = document.querySelector('.ch-stu-tabs .ch-btn:nth-child(3)'); if (b) b.click(); });
    await sleep(250);
    await page.evaluate(() => { const b = document.getElementById('chStuAdd'); if (b) b.click(); });
    await sleep(300);
    const s16 = await info();
    await LEFT(page, 'div[style*="100001"]'); await sleep(120);
    const s17 = await info();
    ck('390 T1-17 학생 추가 팝업(z-index 100001)이 열려 있으면 스와이프를 무시 (학생 명단 그대로)', s16.overlay && s17.top === '학생 명단' && s17.tab === 'roster', { s16, s17 });
    await page.evaluate(() => { const o = document.querySelector('div[style*="100001"]'); if (!o) return; const b = Array.from(o.querySelectorAll('button')).find((x) => x.textContent.trim() === '취소'); if (b) b.click(); });
    await sleep(250);
    await LEFT(page, '.ch-deptscope'); await sleep(150);
    const s18 = await info();
    ck('390 T1-18 팝업이 닫히면 다시 스와이프로 1단 탭이 움직인다 (학생 명단 → 마지막이라 그대로)', s18.top === '학생 명단' && !s18.overlay, s18);
    await RIGHT(page, '.ch-deptscope'); await sleep(150);
    const s19 = await info();
    ck('390 T1-19 오른쪽 스와이프 → 달란트 (팝업 닫힌 뒤 정상 동작)', s19.top === '달란트', s19);
    ck('390 T1-20 학생관리 전 과정 가로 넘침 0', await over(page), null);
    await page.close();
  }

  /* ===== T2: 교사모임 (390×844) ===== */
  {
    const page = await openDeep(390, 844, base + '?tab=teacher', 'teacher');
    const info = () => page.evaluate(() => {
      const tx = (b) => (b ? (b.querySelector('.tx') || b).textContent.replace(/\s+/g, ' ').trim() : '');
      return {
        top: tx(document.querySelector('.ch-tchr-tabs .ch-btn.primary')),
        tab: sessionStorage.getItem('church_tchr_tab_v2'),
        table: !!document.querySelector('table.ch-tchr-tb'),
        mf: !!document.querySelector('.ch-tchr-mf'),
        day: !!document.querySelector('.ch-tchr-day'),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const s0 = await info();
    ck('390 T2-1 교사모임 초기: 맨 위 1단 교제록 · 가로 넘침 0', s0.top === '교제록' && s0.over, s0);
    await LEFT(page, '.ch-card.tab-teacher'); await sleep(150);
    const s1 = await info();
    ck('390 T2-2 왼쪽 스와이프 → 출석체크', s1.top === '출석체크' && s1.tab === 'att', s1);
    await LEFT(page, '.ch-card.tab-teacher'); await sleep(200);
    const s2 = await info();
    ck('390 T2-3 왼쪽 스와이프 → 출석현황 (표 ch-tchr-tb 표시)', s2.top === '출석현황' && s2.table && s2.mf, s2);
    await LEFT(page, 'table.ch-tchr-tb'); await sleep(120);
    const s3 = await info();
    ck('390 T2-4 교사 출석현황 표(table.ch-tchr-tb) 위 스와이프는 무시', s3.top === '출석현황', s3);
    await LEFT(page, '.ch-tchr-mf'); await sleep(120);
    const s4 = await info();
    ck('390 T2-5 출석현황 필터 칩(.ch-tchr-mf) 위 스와이프는 무시', s4.top === '출석현황', s4);
    await LEFT(page, '.ch-tchr-dept'); await sleep(120);
    const s5 = await info();
    ck('390 T2-6 부서 필터(.ch-tchr-dept) 위 스와이프도 무시', s5.top === '출석현황', s5);
    await LEFT(page, '.ch-card.tab-teacher'); await sleep(200);
    const s6 = await info();
    ck('390 T2-7 왼쪽 스와이프 → 교사 현황', s6.top === '교사 현황', s6);
    await LEFT(page, '.ch-card.tab-teacher'); await sleep(120);
    const s7 = await info();
    ck('390 T2-8 마지막 탭(교사 현황)에서 더 밀어도 그대로 (순환 없음)', s7.top === '교사 현황', s7);
    await RIGHT(page, '.ch-card.tab-teacher'); await sleep(200);
    const s8 = await info();
    ck('390 T2-9 오른쪽 스와이프 → 출석현황', s8.top === '출석현황', s8);
    await RIGHT(page, '.ch-card.tab-teacher'); await sleep(200);
    await LEFT(page, '.ch-tchr-day'); await sleep(120);
    const s9 = await info();
    ck('390 T2-10 출석체크 세션 선택(.ch-tchr-day: 수요교제|주일교제|주일학교) 위 스와이프는 무시', s9.top === '출석체크' && s9.day, s9);
    await RIGHT(page, '.ch-card.tab-teacher'); await sleep(200);
    await LEFT(page, '.ch-tf-div'); await sleep(120);
    const s10 = await info();
    ck('390 T2-11 교제록 부서 세그먼트(.ch-tf-div) 위 스와이프는 무시', s10.top === '교제록' && s10.tab === 'fellow', s10);
    await LEFT(page, '.ch-tchr-tabs'); await sleep(120);
    const s11 = await info();
    ck('390 T2-12 교사모임 탭 줄(.ch-tchr-tabs) 자신 위 스와이프는 무시', s11.top === '교제록', s11);
    await LEFT(page, '.ch-card.tab-teacher'); await sleep(150);
    const s12 = await info();
    ck('390 T2-13 본문 스와이프 → 다시 출석체크 · 가로 넘침 0', s12.top === '출석체크' && await over(page), s12);
    await shot(page, 'subtab_swipe_1226_18_teacher_390.png');
    await page.close();
  }

  /* ===== T3: 교사 매뉴얼 (390×844) ===== */
  {
    const page = await openDeep(390, 844, base + '?tab=manual', 'manual');
    const info = () => page.evaluate(() => {
      const b = document.querySelector('.ch-manual-divtabs .ch-btn.primary');
      return {
        top: b ? b.getAttribute('data-div') : '',
        saved: sessionStorage.getItem('church_manual_div'),
        cats: !!document.querySelector('.ch-manual-cats'),
        cards: document.querySelectorAll('.ch-mitem-hd').length,
        popup: !!document.querySelector('.ch-manual-popup-back'),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const s0 = await info();
    ck('390 T3-1 교사 매뉴얼 초기: 맨 위 1단 공통 · 분류 칩·항목 카드 · 가로 넘침 0', s0.top === 'common' && s0.cats && s0.cards > 0 && s0.over, s0);
    await LEFT(page, '.ch-manual'); await sleep(120);
    const s1 = await info();
    ck('390 T3-2 왼쪽 스와이프 → 유치부(kinder) · 세션 저장', s1.top === 'kinder' && s1.saved === 'kinder', s1);
    await LEFT(page, '.ch-manual'); await sleep(120);
    const s2 = await info();
    ck('390 T3-3 왼쪽 스와이프 → 초등부(elem)', s2.top === 'elem', s2);
    await LEFT(page, '.ch-manual'); await sleep(120);
    const s3 = await info();
    ck('390 T3-4 마지막 탭(초등부)에서 더 밀어도 그대로 (순환 없음)', s3.top === 'elem', s3);
    await RIGHT(page, '.ch-manual'); await sleep(120);
    const s4 = await info();
    ck('390 T3-5 오른쪽 스와이프 → 유치부', s4.top === 'kinder', s4);
    await LEFT(page, '.ch-manual-cats'); await sleep(120);
    const s5 = await info();
    ck('390 T3-6 분류 칩(.ch-manual-cats) 위 스와이프는 무시 (유치부 그대로)', s5.top === 'kinder', s5);
    await LEFT(page, '.ch-manual-divtabs'); await sleep(120);
    const s6 = await info();
    ck('390 T3-7 매뉴얼 탭 줄(.ch-manual-divtabs) 자신 위 스와이프는 무시', s6.top === 'kinder', s6);
    await page.evaluate(() => { const b = document.querySelector('.ch-manual-divtabs .ch-btn[data-div="common"]'); if (b) b.click(); });
    await sleep(200);
    await page.evaluate(() => { const b = document.querySelector('.ch-mitem-hd'); if (b) b.click(); });
    await sleep(250);
    const s7 = await info();
    await LEFT(page, '.ch-manual-popup-back'); await sleep(120);
    const s8 = await info();
    ck('390 T3-8 매뉴얼 항목 팝업(.ch-manual-popup-back)이 열려 있으면 스와이프를 무시 (공통 그대로)', s7.popup && s8.top === 'common' && s8.saved === 'common', { s7, s8 });
    await page.evaluate(() => { const b = document.querySelector('.ch-manual-popup-x'); if (b) b.click(); });
    await sleep(200);
    await LEFT(page, '.ch-manual'); await sleep(150);
    const s9 = await info();
    ck('390 T3-9 팝업을 닫으면 다시 스와이프로 공통 → 유치부 · 가로 넘침 0', s9.top === 'kinder' && !s9.popup && await over(page), s9);
    await shot(page, 'subtab_swipe_1226_18_manual_390.png');
    await page.close();
  }

  /* ===== T4: 회원 관리 (390×844) ===== */
  {
    const page = await openDeep(390, 844, base + '?tab=members', 'members');
    const info = () => page.evaluate(() => {
      const b = document.querySelector('.ch-admintabs .ch-btn.primary');
      return {
        top: b ? b.textContent.replace(/\s+/g, ' ').trim() : '',
        saved: sessionStorage.getItem('church_admin_tab'),
        mstTabs: document.querySelectorAll('.ch-mst-tabs .ch-btn').length,
        mstTop: (() => { const x = document.querySelector('.ch-mst-tabs .ch-btn.primary'); return x ? x.textContent.trim() : ''; })(),
        permSeg: document.querySelectorAll('.ch-permseg').length,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const s0 = await info();
    ck('390 T4-1 회원 관리 초기: 맨 위 1단 = 권한 · 가로 넘침 0', s0.top.indexOf('권한') >= 0 && s0.permSeg > 0 && s0.over, s0);
    await LEFT(page, '.ch-members .ch-card'); await sleep(250);
    const s1 = await info();
    ck('390 T4-2 왼쪽 스와이프 → 반 관리 · 세션 저장', s1.top.indexOf('반 관리') >= 0 && s1.saved === 'cls', s1);
    await LEFT(page, '.ch-members .ch-card'); await sleep(400);
    const s2 = await info();
    ck('390 T4-3 왼쪽 스와이프 → 기본 목록 관리 (내부 탭 .ch-mst-tabs 표시)', s2.top.indexOf('기본 목록 관리') >= 0 && s2.mstTabs === 4, s2);
    await LEFT(page, '.ch-mst-tabs'); await sleep(150);
    const s2b = await info();
    ck('390 T4-4 기본 목록 내부 탭(.ch-mst-tabs) 위 스와이프는 무시 — 1단·내부 탭 그대로', s2b.top.indexOf('기본 목록 관리') >= 0 && s2b.mstTop === s2.mstTop, { s2, s2b });
    await LEFT(page, '.ch-members .ch-card'); await sleep(400);
    const s3 = await info();
    ck('390 T4-5 왼쪽 스와이프 → 수정 이력', s3.top.indexOf('수정 이력') >= 0, s3);
    await LEFT(page, '.ch-members .ch-card'); await sleep(350);
    const s4 = await info();
    ck('390 T4-6 왼쪽 스와이프 → 백업', s4.top.indexOf('백업') >= 0, s4);
    await LEFT(page, '.ch-members .ch-card'); await sleep(250);
    const s5 = await info();
    ck('390 T4-7 마지막 탭(백업)에서 더 밀어도 그대로 (순환 없음)', s5.top.indexOf('백업') >= 0, s5);
    await RIGHT(page, '.ch-members .ch-card'); await sleep(350);
    const s6 = await info();
    ck('390 T4-8 오른쪽 스와이프 → 수정 이력', s6.top.indexOf('수정 이력') >= 0, s6);
    await LEFT(page, '.ch-admintabs'); await sleep(150);
    const s7 = await info();
    ck('390 T4-9 회원 관리 탭 줄(.ch-admintabs) 자신 위 스와이프는 무시', s7.top.indexOf('수정 이력') >= 0, s7);
    await RIGHT(page, '.ch-members .ch-card'); await sleep(400);
    await RIGHT(page, '.ch-members .ch-card'); await sleep(350);
    await RIGHT(page, '.ch-members .ch-card'); await sleep(350);
    const s8 = await info();
    await LEFT(page, '.ch-permseg'); await sleep(150);
    const s9 = await info();
    ck('390 T4-10 권한 탭의 3단 버튼(.ch-permseg) 위 스와이프는 무시 (권한 탭 그대로)', s8.top.indexOf('권한') >= 0 && s9.top.indexOf('권한') >= 0 && s9.saved === 'perm', { s8, s9 });
    ck('390 T4-11 회원 관리 전 과정 가로 넘침 0', await over(page), null);
    await shot(page, 'subtab_swipe_1226_18_members_390.png');
    await page.close();
  }

  /* ===== T5: 중고등부 학생관리 (390×844) ===== */
  {
    const page = await openDeep(390, 844, base + '?tab=youth-student', 'youth');
    const info = () => page.evaluate(() => {
      const tx = (b) => (b ? (b.querySelector('.tx') || b).textContent.replace(/\s+/g, ' ').trim() : '');
      return {
        top: tx(document.querySelector('.ch-stu-tabs .ch-btn.primary')),
        saved: sessionStorage.getItem('church_stu_tab_youth'),
        tabs: document.querySelectorAll('.ch-stu-tabs .ch-btn').length,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const s0 = await info();
    ck('390 T5-1 중고등부 학생관리 초기: 출석체크|출석현황|학생 명단 3탭 · 맨 위 1단 출석체크 · 가로 넘침 0', s0.top === '출석체크' && s0.tabs === 3 && s0.over, s0);
    await LEFT(page, '.ch-deptscope'); await sleep(150);
    const s1 = await info();
    ck('390 T5-2 왼쪽 스와이프 → 출석현황', s1.top === '출석현황' && s1.saved === 'stat', s1);
    await LEFT(page, '.ch-deptscope'); await sleep(150);
    const s2 = await info();
    ck('390 T5-3 왼쪽 스와이프 → 학생 명단', s2.top === '학생 명단' && s2.saved === 'roster', s2);
    await LEFT(page, '.ch-deptscope'); await sleep(150);
    const s3 = await info();
    ck('390 T5-4 마지막 탭에서 더 밀어도 그대로', s3.top === '학생 명단', s3);
    await RIGHT(page, '.ch-deptscope'); await sleep(150);
    const s4 = await info();
    ck('390 T5-5 오른쪽 스와이프 → 출석현황', s4.top === '출석현황', s4);
    await page.close();
  }

  /* ===== T6: 회계 — 기존 .view-tabs 스와이프(1225-212) 회귀 ===== */
  {
    const page = await openAcct(390, 844, 'acct');
    const info = () => page.evaluate(() => {
      const act = (id) => { const b = document.getElementById(id); return !!b && b.classList.contains('active'); };
      const vis = (id) => { const e = document.getElementById(id); return !!e && e.style.display !== 'none'; };
      return {
        acct: !!window.__acctOn,
        tabs: document.querySelectorAll('.view-tabs .tab-btn').length,
        manage: vis('viewManageArea'), voucher: vis('viewVoucherPreview'), preview: vis('viewReportPreview'), receipts: vis('viewReceiptsArea'),
        active: ['tabBtnManage', 'tabBtnVoucher', 'tabBtnPreview', 'tabBtnReceipts'].find(act) || '',
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    const s0 = await info();
    ck('390 T6-1 회계 화면: 지출 관리|지출결의서|결산보고서|영수증 4탭 · 초기 지출 관리 · 가로 넘침 0', s0.acct && s0.tabs === 4 && s0.manage && s0.active === 'tabBtnManage' && s0.over, s0);
    await LEFT(page, '#viewManageArea'); await sleep(150);
    const s1 = await info();
    ck('390 T6-2 회계 왼쪽 스와이프 → 지출결의서 (1225-212 회귀)', s1.voucher && s1.active === 'tabBtnVoucher', s1);
    await LEFT(page, '#viewVoucherPreview'); await sleep(150);
    const s2 = await info();
    ck('390 T6-3 왼쪽 스와이프 → 결산보고서', s2.preview && s2.active === 'tabBtnPreview', s2);
    await LEFT(page, '#viewReportPreview'); await sleep(150);
    const s3 = await info();
    ck('390 T6-4 왼쪽 스와이프 → 영수증 모아보기', s3.receipts && s3.active === 'tabBtnReceipts', s3);
    await LEFT(page, '#viewReceiptsArea'); await sleep(150);
    const s4 = await info();
    ck('390 T6-5 마지막 탭(영수증)에서 더 밀어도 그대로 (순환 없음)', s4.receipts && s4.active === 'tabBtnReceipts', s4);
    await RIGHT(page, '#viewReceiptsArea'); await sleep(150);
    const s5 = await info();
    ck('390 T6-6 오른쪽 스와이프 → 결산보고서', s5.preview && s5.active === 'tabBtnPreview', s5);
    await page.close();
  }

  /* ===== T7: 주일 — 주 이동 스와이프 회귀 (탭 스와이프 헬퍼가 방해하지 않는다) ===== */
  {
    const page = await openDeep(390, 844, base + '?tab=weekly&div=elem&date=2026-12-27', 'weekly');
    const lbl = () => page.evaluate(() => { const e = document.querySelector('.ch-wkdate'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
    const w0 = await lbl();
    await LEFT(page, '.ch-wk'); await sleep(250);
    const w1 = await lbl();
    ck('390 T7-1 주일: 왼쪽 스와이프 → 다음 주(2027-01-03)로 이동 (weekly.js 기존 동작 유지)', w0.indexOf('12월 27일') >= 0 && w1.indexOf('1월 3일') >= 0, { w0, w1 });
    await RIGHT(page, '.ch-wk'); await sleep(250);
    const w2 = await lbl();
    ck('390 T7-2 주일: 오른쪽 스와이프 → 원래 주(12월 27일)로 (탭 스와이프 헬퍼는 주일 화면에서 아무것도 안 한다)', w2.indexOf('12월 27일') >= 0 && await over(page), { w2 });
    await page.close();
  }

  /* ===== T8: 행사관리 — 달력 달 이동 스와이프 회귀 ===== */
  {
    const page = await openDeep(390, 844, base + '?tab=events', 'events');
    const lbl = () => page.evaluate(() => { const e = document.querySelector('.ch-ev-calwrap b'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
    const m0 = await lbl();
    await LEFT(page, '.ch-ev-cell'); await sleep(300);
    const m1 = await lbl();
    ck('390 T8-1 행사관리: 달력 왼쪽 스와이프 → 다음 달로 이동 (events.js 기존 동작 유지)', !!m0 && m0 !== m1, { m0, m1 });
    await RIGHT(page, '.ch-ev-cell'); await sleep(300);
    const m2 = await lbl();
    ck('390 T8-2 행사관리: 오른쪽 스와이프 → 원래 달로 · 가로 넘침 0', m2 === m0 && await over(page), { m0, m2 });
    await page.close();
  }

  /* ===== T9: 360×640 — 학생관리·교사모임 스와이프 + 가로 넘침 0 ===== */
  {
    const page = await openDeep(360, 640, base + '?tab=student&div=elem', 'student-360');
    const top = () => page.evaluate(() => { const b = document.querySelector('.ch-stu-tabs .ch-btn.primary'); const t = b && b.querySelector('.tx'); return t ? t.textContent.trim() : ''; });
    await LEFT(page, '.ch-deptscope'); await sleep(150);
    const t1 = await top();
    ck('360 학생관리: 왼쪽 스와이프 → 달란트 · 가로 넘침 0', t1 === '달란트' && await over(page), t1);
    await page.close();
    const p2 = await openDeep(360, 640, base + '?tab=teacher', 'teacher-360');
    const top2 = () => p2.evaluate(() => { const b = document.querySelector('.ch-tchr-tabs .ch-btn.primary'); const t = b && b.querySelector('.tx'); return t ? t.textContent.trim() : ''; });
    await LEFT(p2, '.ch-card.tab-teacher'); await sleep(150);
    const u1 = await top2();
    ck('360 교사모임: 왼쪽 스와이프 → 출석체크 · 가로 넘침 0', u1 === '출석체크' && await over(p2), u1);
    await p2.close();
  }

  const errors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  ck('콘솔 에러 0 (모든 시나리오)', errors.length === 0, errors.slice(0, 5));
  report.errors = errors;
  fs.writeFileSync(path.join(OUT, 'report_1226_18.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ total: report.checks.length, pass: report.checks.filter((x) => x.pass).length, bad: report.bad, errors: errors.slice(0, 5), shots: report.shots }, null, 2));
  await browser.close();
  srv.close();
  process.exit(report.bad.length ? 1 : 0);
})();
