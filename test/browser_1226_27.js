// 1226-27 브라우저 검증
//   ① 교제록 작성 폼: 삼성노트 스타일 툴바(2줄·가로 스크롤·넘침 0) + contenteditable 리치 편집기 · 높이(모바일 260·PC 460)
//   ② 툴바로 굵게·형광펜·글자색·크기·이모티콘·체크박스(클릭 토글 ☐→☑)·구분선 → 저장(기존 content 스키마·sanitize HTML)
//   ③ 저장 후 카드 펼침(.rt-rich)에 서식 정상 표시 + 🔗 공유 문구에 HTML 태그 없이 깔끔한 평문
//   ④ 기존 평문 교제록 열람·수정 저장 시 평문 그대로(태그 0) · 리치 검색은 본문 글자로
//   ⑤ 행사 카드 체크리스트: 접힘=요약(✅ 제목 + ☐/☑ 글자만 · 입력칸/✎/✕/진행막대 없음) · 펼침=작성칸·＋ 추가·글자 클릭 인라인 수정·✕ 삭제
//   ⑥ 주일학교 기능담당자 박스 우측 상단 📋 아이콘 → 그 자리에서 기능 모아보기 팝업(내 기능/전체 기능·필터·닫기) → 카드 클릭 시 그 주일로 이동
//   · 390×844 · 360×640 · 1280×800 · 로컬 mock DB만 사용 · 운영 Firebase 요청 0 · 콘솔 에러 0 · 가로 넘침 0
//  스크린샷(기본 outDir=test/shots): fellow_toolbar_1226_27_390.png · fellow_toolbar_pc_1226_27_1280.png ·
//     fellow_rich_card_1226_27_390.png · events_chk_collapsed_1226_27_390.png · events_chk_expanded_1226_27_390.png ·
//     weekly_duties_icon_1226_27_390.png · weekly_duties_popup_1226_27_390.png
// usage: node test/browser_1226_27.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff': 'font/woff' };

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

const kstToday = () => { const t = new Date(Date.now() + 9 * 3600 * 1000); return t.toISOString().slice(0, 10); };
const addDaysS = (s, n) => { const p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
const dowOf = (s) => new Date(s + 'T00:00:00Z').getUTCDay();
const TODAY = kstToday();
const YM = TODAY.slice(0, 7);
const mondayOf = (s) => { let d = s; while (dowOf(d) !== 1) d = addDaysS(d, -1); return d; };
const MON0 = mondayOf(TODAY);
const NEXT_MON = addDaysS(MON0, 7), NEXT_SUN = addDaysS(NEXT_MON, 6), CUR_SUN = addDaysS(MON0, 6), PAST_MON = addDaysS(MON0, -14);

const U_TEACHER = { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'class', perms: { elem: 'edit', teacher: 'edit', event: 'edit', manual: 'edit' }, createdAt: 3 };
const U_VIEW = { key: 'u_tv', name: '손탁안', role: 'teacher', dept: '초등부', uid: 'uidv', tid: 'te7', scope: 'class', perms: { elem: 'view', teacher: 'view', event: 'view', manual: 'view' }, createdAt: 4 };
const U_OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 };
const USERS = { u_t3: U_TEACHER, u_tv: U_VIEW, u_owner: U_OWNER };

const TEACHERS = {
  _init: 1,
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' },
  te3: { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] },
  te7: { dept: 'elem', grade: '2학년', name: '손탁안', cids: ['c2'] },
  tk1: { dept: 'kinder', grade: '5세반', name: '정행아', cids: ['c3'] },
  tk2: { dept: 'kinder', grade: '보조', name: '김로운', cids: ['c3'] }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 2학년', order: 2, teacherTids: ['te7'] },
  c3: { cid: 'c3', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk1', 'tk2'] }
};
const FELLOW = {
  f1: { dept: 'elem', meetingType: 'wed', date: addDaysS(TODAY, -5), title: '초등 교사 교제', attendees: ['te3', 'te7'], content: '초등 나눔 본문\n둘째 줄 기도제목', author: '최성영', authorKey: 'u_owner', createdAt: 1700000000111 },
  f2: { dept: 'kinder', meetingType: 'sun', date: addDaysS(TODAY, -3), title: '유치 교사 교제', attendees: ['tk1', 'tk2'], content: '유치 나눔 본문입니다. 은혜의 시간', author: '최성영', authorKey: 'u_owner', createdAt: 1700000000222 }
};
const EV_START = addDaysS(TODAY, 7), EV_END = addDaysS(TODAY, 9);
const EVENTS = {
  e1: { title: '연말 수련회', tagId: 'elem', start: EV_START, end: EV_END, divs: { elem: 1 }, place: '순천교회', owner: '최성영', note: '메모 첫째 줄\n둘째 줄', updatedAt: 1700000000000,
    checklist: [{ t: '버스 예약', d: false }, { t: '간식 준비', d: true }, { t: '방 배정', d: false }] },
  e2: { title: '빈 일정', tagId: 'elem', start: addDaysS(TODAY, 8), divs: { elem: 1 }, updatedAt: 1700000000001 }
};
const WEEK_ELEM = {
  [MON0]: { topic: '이번 주 공과', hymn: '참 좋으신 주', staff: [{ role: '공과', name: '위하영' }, { role: '찬율', name: '정행아' }, { role: '암송', name: '손탁안' }] },
  [NEXT_MON]: { topic: '안식일의 주인', hymn: '130장 아름다운 사랑을 나눠요', song: '2-11 내가 증거하노니 1', staff: [{ role: '공과', name: '최성영' }, { role: '찬율', name: '위하영' }, { role: '찬양', name: '손탁안' }, { role: '암송', name: '위하영' }] },
  [PAST_MON]: { topic: '지난 공과 이야기', staff: [{ role: '공과', name: '손탁안' }, { role: '찬율', name: '위하영' }] }
};
const WEEK_KINDER = {
  [NEXT_MON]: { topic: '유치부 공과', song: '체조 1', staff: [{ role: '공과', name: '김로운' }, { role: '손유희', name: '정행아' }] }
};
const BUDGET = {
  state: {
    activeView: 'manage', selectedDept: '유초등부', selectedYearMonth: YM,
    openCategoryIds: [], currentSubCategoryId: null, editingCategoryId: null, editingExpenseId: null,
    voucher: { bank: '', holder: '', account: '', claimant: '' },
    categories: [{ id: 1001, name: '간식비', budget: 200000, support: 0, reserve: 0, yearMonth: YM }],
    expenses: []
  },
  snapshots: [], changeLog: [], restorePw: null, updatedAt: 1000, clientId: 'test', imageTable: {}
};

const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_week_elem: WEEK_ELEM, church_week_kinder: WEEK_KINDER, church_curriculum: {}, church_events: EVENTS, church_evatt: {}, church_event_tags: {},
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {},
  church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual: {}, church_manual_cats: {}, church_manual_files_meta: {}, church_manual_files_data: {}, church_manual_links: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: FELLOW,
  church_record_elem: {}, church_record_kinder: {}, church_budget_system: BUDGET
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__db = db;
  window.__net = [];
  window.__copied = [];
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
  try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied.push(String(t)); return Promise.resolve(); } } }); } catch (e) {}
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  function getPath(p) { const seg = p.split('/').filter(Boolean); let cur = db; for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; } return cur === undefined ? null : cur; }
  function setPath(p, val) { const seg = p.split('/').filter(Boolean); let cur = db; for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; } if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val; }
  const reply = (v) => Promise.resolve({ ok: true, status: 200, headers: { get: () => '"etag"' }, json: () => Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))), text: () => Promise.resolve(JSON.stringify(v === undefined ? null : v)), clone: () => null });
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : reply({});
    const m = ((opt && opt.method) || 'GET').toUpperCase();
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    if (m === 'GET') return reply(getPath(p));
    let body = null; try { body = opt && opt.body ? JSON.parse(opt.body) : null; } catch (e) {}
    if (m === 'PUT') { setPath(p, body); return reply(body); }
    if (m === 'PATCH') {
      const cur = getPath(p);
      if (body && typeof body === 'object' && Object.keys(body).some((k) => k.indexOf('/') >= 0)) Object.keys(body).forEach((k) => setPath(p + '/' + k, body[k]));
      else if (cur && typeof cur === 'object' && !Array.isArray(cur) && body && typeof body === 'object') { Object.assign(cur, body); setPath(p, cur); }
      else setPath(p, body);
      return reply(getPath(p));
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
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000,
    env: Object.assign({}, process.env, { TZ: 'Asia/Seoul' }),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const bad = []; const good = [];
  const ck = (name, pass, detail) => { (pass ? good : bad).push({ name, pass: !!pass, detail }); };
  const errors = []; let realFirebase = 0;

  const newPage = async (w, h, user) => {
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0 && m.text().indexOf('navigator.vibrate') < 0) errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기' && m !== '교회학교 회계 접근 권한 없음') errors.push({ size: w + 'x' + h, kind: 'pageerror', text: m.slice(0, 300) }); });
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setRequestInterception(true);
    page.on('request', (req) => { try { const u = req.url(); if (u.indexOf('.firebaseio.com') >= 0) { realFirebase++; req.abort(); return; } if (u.indexOf(base) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) req.continue(); else req.abort(); } catch (e) {} });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {} });
    await page.evaluateOnNewDocument((u) => {
      try {
        if (sessionStorage.getItem('__seeded_1226_27')) return;
        sessionStorage.setItem('__seeded_1226_27', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_' + u.key, '1');
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        sessionStorage.setItem('church_hub_tab', 'home');
      } catch (e) {}
    }, user);
    return page;
  };

  const gotoPortal = async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => !!document.querySelector('.ch-dept[data-dept="유초등부"]'), { timeout: 10000 }).catch(() => {});
    await sleep(400);
    await page.click('.ch-dept[data-dept="유초등부"]');
    await page.waitForFunction(() => !!document.querySelector('.ch-menu-item[data-tab="teacher"]'), { timeout: 8000 }).catch(() => {});
    await sleep(450);
  };
  const openMenu = async (page, tab) => {
    await page.evaluate((t) => { const b = document.querySelector('.ch-menu-item[data-tab="' + t + '"]'); if (b) b.click(); }, tab);
    await sleep(950);
  };
  const shot = async (page, name) => { await sleep(150); const p = path.join(OUT, name); await page.screenshot({ path: p }); return p; };

  /* 툴바로 서식 적용: 텍스트 선택 → 버튼 클릭(programmatic) */
  const selectText = async (page, sel, sub) => page.evaluate(({ sel, sub }) => {
    const root = document.querySelector(sel); if (!root) return false;
    try { root.focus(); } catch (e) {}
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null); let n;
    while ((n = walker.nextNode())) {
      const i = n.nodeValue.indexOf(sub);
      if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + sub.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; }
    }
    return false;
  }, { sel, sub });
  const clickTool = async (page, attr) => page.evaluate((a) => { const b = document.querySelector('#chTfToolbar ' + a); if (b) b.click(); return !!b; }, attr);
  const caretEnd = async (page, sel) => page.evaluate((s2) => {
    const ed = document.querySelector(s2); if (!ed) return false;
    ed.focus();
    const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true;
  }, sel);

  /* ================= 모바일 390×844 · 360×640 ================= */
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    /* ---- A) 교제록 리치 편집기: 폼·툴바·서식·저장·카드·공유·검색·평문 호환 ---- */
    {
      const page = await newPage(w, h, U_TEACHER);
      await gotoPortal(page);
      await openMenu(page, 'teacher');
      await page.waitForFunction(() => !!document.querySelector('#chTfNew') && document.querySelectorAll('.ch-tf-card').length >= 1, { timeout: 8000 }).catch(() => {});
      await sleep(400);
      /* 초등부 교제록 서브탭 */
      await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tf-div .ch-btn')).find((x) => x.textContent.indexOf('초등부') >= 0); if (b) b.click(); });
      await sleep(350);
      await page.evaluate(() => { const b = document.querySelector('#chTfNew'); if (b) b.click(); });
      await page.waitForFunction(() => !!document.querySelector('#chTfContent') && document.querySelector('#chTfContent').getAttribute('contenteditable') === 'true', { timeout: 5000 }).catch(() => {});
      await sleep(350);
      const f1 = await page.evaluate(() => {
        const ed = document.querySelector('#chTfContent'), tb = document.querySelector('#chTfToolbar'), form = document.querySelector('.ch-tf-form');
        if (!ed || !tb) return { miss: true };
        const rt = ed.getBoundingClientRect(), rf = form.getBoundingClientRect();
        const toolBtns = tb.querySelectorAll('button[data-rt]');
        return { tag: ed.tagName, ce: ed.getAttribute('contenteditable'), h: Math.round(rt.height), rows: tb.querySelectorAll('.rt-row').length, btns: toolBtns.length,
          tbW: Math.round(tb.getBoundingClientRect().width), tbScrollW: tb.scrollWidth, tbClientW: tb.clientWidth, formW: Math.round(rf.width), ta: document.querySelectorAll('.ch-tf-ov textarea').length,
          rowScrollable: Array.from(tb.querySelectorAll('.rt-row')).some((r) => r.scrollWidth > r.clientWidth), over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' A1 교제록 작성 폼: 본문 #chTfContent contenteditable DIV · 바로 위 툴바 2줄·버튼 38개 · 높이 ' + f1.h + 'px(≥240) · 폼 ' + f1.formW + 'px(≤화면) · 가로 넘침 0',
        !f1.miss && f1.tag === 'DIV' && f1.ce === 'true' && f1.rows === 2 && f1.btns === 38 && f1.h >= 240 && f1.formW <= w && f1.ta === 0 && f1.over && f1.tbW <= f1.formW + 1, f1);

      /* 본문 입력 → 서식 */
      await page.evaluate(() => {
        const ed = document.querySelector('#chTfContent');
        ed.innerHTML = '은혜 나눔 기도제목';
        ed.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await selectText(page, '#chTfContent', '은혜'); await clickTool(page, '[data-rt="bold"]'); await sleep(80);
      const afterBold = await page.evaluate(() => { const ed = document.querySelector('#chTfContent'); return { b: ed.querySelector('b') ? ed.querySelector('b').textContent : '', html: ed.innerHTML }; });
      ck(tag + ' A2 툴바 굵게(B) → 선택한 "은혜" 가 <b> 로 감싸진다', afterBold.b === '은혜', afterBold);
      await selectText(page, '#chTfContent', '나눔'); await clickTool(page, '[data-rt="color"][data-val="#2563eb"]'); await sleep(80);
      await selectText(page, '#chTfContent', '기도제목'); await clickTool(page, '[data-rt="hilite"][data-val="#fef08a"]'); await sleep(80);
      await selectText(page, '#chTfContent', '나눔'); await clickTool(page, '[data-rt="size"][data-val="large"]'); await sleep(80);
      const afterFmt = await page.evaluate(() => {
        const ed = document.querySelector('#chTfContent');
        return { html: ed.innerHTML, color: !!(ed.querySelector('[style*="color"]') || ed.querySelector('font[color]')), bg: /background-color|bgcolor/i.test(ed.innerHTML), size: /font-size:\s*1\.25em/.test(ed.innerHTML) };
      });
      ck(tag + ' A3 툴바 글자색(파랑 #2563eb)·형광펜(노랑 #fef08a)·크기(크게 1.25em) → 편집기 안에 색·형광·크기 스타일이 들어간다',
        afterFmt.color && afterFmt.bg && afterFmt.size, afterFmt);
      await caretEnd(page, '#chTfContent');
      await clickTool(page, '[data-rt="check"]'); await sleep(60);
      await clickTool(page, '[data-rt="emoji"][data-val="🙏"]'); await sleep(60);
      await clickTool(page, '[data-rt="hr"]'); await sleep(80);
      const afterIns = await page.evaluate(() => { const ed = document.querySelector('#chTfContent'); return { txt: ed.textContent, hr: !!ed.querySelector('hr'), html: ed.innerHTML.slice(0, 400) }; });
      ck(tag + ' A4 ☐ 체크(입력)·🙏 이모티콘·구분선(<hr>) 삽입 → 본문에 ☐·🙏·hr 이 들어간다',
        afterIns.txt.indexOf('☐') >= 0 && afterIns.txt.indexOf('🙏') >= 0 && afterIns.hr, afterIns);

      /* ☐ 글자 클릭 → ☑ 토글 (편집기에서 클릭 토글) */
      await page.evaluate(() => { const ed = document.querySelector('#chTfContent'); try { ed.scrollIntoView({ block: 'center' }); } catch (e) {} });
      await sleep(150);
      const pos = await page.evaluate(() => {
        const ed = document.querySelector('#chTfContent');
        const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT, null); let n;
        while ((n = walker.nextNode())) { const i = n.nodeValue.indexOf('☐'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); const rc = r.getBoundingClientRect(); if (rc.width > 0) return { x: rc.left + rc.width / 2, y: rc.top + rc.height / 2 }; } }
        return null;
      });
      if (pos) await page.mouse.click(pos.x, pos.y);
      await sleep(250);
      const toggled = await page.evaluate(() => document.querySelector('#chTfContent').textContent);
      ck(tag + ' A5 편집기에서 ☐ 글자를 클릭 → 바로 ☑ 로 토글된다', toggled.indexOf('☑') >= 0, toggled);

      /* 툴바가 보이는 상태 스크린샷(390) */
      await page.evaluate(() => { const tb = document.querySelector('#chTfToolbar'); try { tb.scrollIntoView({ block: 'center' }); } catch (e) {} });
      await sleep(200);
      if (w === 390) await shot(page, 'fellow_toolbar_1226_27_390.png');

      /* 제목·참석자·저장 */
      await page.evaluate(() => {
        const t = document.querySelector('#chTfTitle'); if (t) { t.value = '리치 시험 교제'; t.dispatchEvent(new Event('input', { bubbles: true })); }
        const ch = document.querySelector('.ch-tf-chip'); if (ch) ch.click();
      });
      await sleep(120);
      await page.evaluate(() => { const b = document.querySelector('#chTfSave'); if (b) b.click(); });
      await page.waitForFunction(() => !document.querySelector('.ch-tf-ov'), { timeout: 6000 }).catch(() => {});
      await sleep(500);
      const saved = await page.evaluate(() => {
        const db = window.__db.church_teacher_fellowship; const id = Object.keys(db).find((k) => k !== 'f1' && k !== 'f2');
        const r = id ? db[id] : null;
        return { id, title: r && r.title, content: r && r.content, hasB: !!r && /<b[\s>]/.test(r.content), hasColor: !!r && /color:\s*(rgb\(37, 99, 235\)|#2563eb)/i.test(r.content), hasBg: !!r && /background-color:\s*(rgb\(254, 240, 138\)|#fef08a)/i.test(r.content),
          hasSize: !!r && /font-size:\s*1\.25em/.test(r.content), hasCheck: !!r && r.content.indexOf('☑') >= 0, hasEmoji: !!r && r.content.indexOf('🙏') >= 0, hasHr: !!r && /<hr/i.test(r.content),
          clean: !!r && r.content.indexOf('<script') < 0 && r.content.indexOf('<img') < 0 && r.content.indexOf('onerror') < 0 && r.content.indexOf('<font') < 0 };
      });
      ck(tag + ' A6 저장 → 기존 스키마(church_teacher_fellowship/<id>.content)에 sanitize 된 리치 HTML: <b>·파랑·형광·1.25em·☑·🙏·<hr> · script/img/font 0',
        !!saved.id && saved.title === '리치 시험 교제' && saved.hasB && saved.hasColor && saved.hasBg && saved.hasSize && saved.hasCheck && saved.hasEmoji && saved.hasHr && saved.clean, saved);

      /* 카드 펼침 → 서식 표시 */
      const cardInfo = await page.evaluate((id) => {
        const c = document.querySelector('.ch-tf-card[data-fid="' + id + '"]');
        if (!c) return { miss: true };
        const s = c.querySelector('.ch-tf-sum'); if (s) s.click();
        return { ok: true };
      }, saved.id);
      await sleep(300);
      const cardView = await page.evaluate((id) => {
        const c = document.querySelector('.ch-tf-card[data-fid="' + id + '"]'); if (!c) return { miss: true };
        const bd = c.querySelector('.ch-tf-body');
        if (!bd) return { body: false };
        const cs = getComputedStyle(bd.querySelector('b') || bd);
        return { body: true, rich: bd.classList.contains('rt-rich'), bold: !!bd.querySelector('b') && parseInt(cs.fontWeight, 10) >= 700, colorEl: !!bd.querySelector('span[style*="color"]'), bgEl: !!bd.querySelector('span[style*="background"]'), hr: !!bd.querySelector('hr'),
          txt: bd.textContent, over: document.documentElement.scrollWidth <= innerWidth + 1 };
      }, saved.id);
      ck(tag + ' A7 저장 후 카드 펼침: .ch-tf-body.rt-rich 로 굵게(800)·글자색·형광펜·구분선이 정상 표시 · 가로 넘침 0',
        !cardView.miss && cardView.body && cardView.rich && cardView.bold && cardView.colorEl && cardView.bgEl && cardView.hr && cardView.over && cardView.txt.indexOf('은혜') >= 0, cardView);
      if (w === 390) {
        await page.evaluate((id) => { const c = document.querySelector('.ch-tf-card[data-fid="' + id + '"]'); try { c.scrollIntoView({ block: 'center' }); } catch (e) {} }, saved.id);
        await sleep(200);
        await shot(page, 'fellow_rich_card_1226_27_390.png');
      }

      /* 공유 문구는 태그 0 평문 */
      const writesBefore = await page.evaluate(() => window.__net.filter((x) => x.m !== 'GET' && !/lastSeenAt|church_log|church_push/.test(x.p)).length);
      await page.evaluate((id) => { const c = document.querySelector('.ch-tf-card[data-fid="' + id + '"]'); const b = c && c.querySelector('.ch-tf-foot .ch-tf-share'); if (b) b.click(); }, saved.id);
      await page.waitForFunction(() => !!document.querySelector('.ch-share-ov .ch-share-text'), { timeout: 5000 }).catch(() => {});
      await sleep(250);
      const sh = await page.evaluate(() => {
        const ta = document.querySelector('.ch-share-ov .ch-share-text'); const t = ta ? ta.value : '';
        return { tag: t.indexOf('<') >= 0, styleTxt: /background-color|color:\s*(#|rgb)/i.test(t), hasB : t.indexOf('💬 은혜') >= 0, txt: t, check: t.indexOf('☑') >= 0, emoji: t.indexOf('🙏') >= 0, hr: t.indexOf('────────') >= 0,
          writes: window.__net.filter((x) => x.m !== 'GET' && !/lastSeenAt|church_log|church_push/.test(x.p)).length };
      });
      ck(tag + ' A8 🔗 공유 문구: HTML 태그·style 문자열 0 · ☑·🙏 유지 · 구분선 ──────── 평문 · 본문 글자 포함 · 공유 동안 DB 쓰기 0',
        !sh.tag && !sh.styleTxt && sh.hasB && sh.check && sh.emoji && sh.hr && sh.writes === writesBefore, { tag: sh.tag, styleTxt: sh.styleTxt, text: sh.txt.slice(0, 240) });
      await page.evaluate(() => { const b = document.querySelector('#chShareClose'); if (b) b.click(); });
      await sleep(200);

      /* 검색은 본문 글자로 (태그가 아니라) */
      await page.evaluate(() => { const i = document.querySelector('.ch-tf-search'); if (i) { i.value = '은혜'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
      await sleep(350);
      const foundRich = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-tf-card')).map((c) => c.getAttribute('data-fid')));
      await page.evaluate(() => { const i = document.querySelector('.ch-tf-search'); if (i) { i.value = '<b'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
      await sleep(300);
      const foundTag = await page.evaluate(() => document.querySelectorAll('.ch-tf-card').length);
      await page.evaluate(() => { const i = document.querySelector('.ch-tf-search'); if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } });
      await sleep(300);
      ck(tag + ' A9 검색은 HTML 태그가 아니라 본문 글자로: "은혜" → 리치 시험 카드만 · "<b" → 0건',
        foundRich.length === 1 && foundRich[0] === saved.id && foundTag === 0, { foundRich, foundTag });

      /* 기존 평문 교제록: 표시 그대로 · 수정 폼은 <br> · 그대로 저장 시 평문 유지 */
      await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f1"] .ch-tf-sum'); if (c) c.click(); });
      await sleep(250);
      const plainBefore = await page.evaluate(() => {
        const c = document.querySelector('.ch-tf-card[data-fid="f1"]'); const bd = c && c.querySelector('.ch-tf-body');
        return { rich: bd ? bd.classList.contains('rt-rich') : null, text: bd ? bd.textContent : '' };
      });
      await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f1"]'); const b = Array.from(c.querySelectorAll('.ch-tf-foot button')).find((x) => x.textContent.indexOf('수정') >= 0); if (b) b.click(); });
      await page.waitForFunction(() => !!document.querySelector('.ch-tf-ov #chTfContent'), { timeout: 5000 }).catch(() => {});
      await sleep(300);
      const plainForm = await page.evaluate(() => { const ed = document.querySelector('#chTfContent'); return { html: ed ? ed.innerHTML : '', txt: ed ? ed.innerText : '' }; });
      await page.evaluate(() => { const b = document.querySelector('#chTfSave'); if (b) b.click(); });
      await page.waitForFunction(() => !document.querySelector('.ch-tf-ov'), { timeout: 6000 }).catch(() => {});
      await sleep(400);
      const plainAfter = await page.evaluate(() => window.__db.church_teacher_fellowship.f1.content);
      ck(tag + ' A10 기존 평문 교제록 호환: 카드 본문은 pre-wrap 평문 그대로(rt-rich 아님) · 수정 폼에 줄바꿈(<br>)로 채워지고 · 그대로 저장하면 content 는 태그 0 평문',
        plainBefore.rich === false && plainBefore.text === '초등 나눔 본문\n둘째 줄 기도제목' && plainForm.html === '초등 나눔 본문<br>둘째 줄 기도제목' && plainForm.txt === '초등 나눔 본문\n둘째 줄 기도제목' && plainAfter === '초등 나눔 본문\n둘째 줄 기도제목', { plainBefore, plainForm, plainAfter });
      await page.close();
    }

    /* ---- B) 행사 카드 체크리스트: 접힘 요약 · 펼침 작성 · 글자 클릭 수정 ---- */
    {
      const page = await newPage(w, h, U_TEACHER);
      await gotoPortal(page);
      await openMenu(page, 'event');
      await page.waitForFunction(() => document.querySelectorAll('.ch-ev-card').length >= 1, { timeout: 8000 }).catch(() => {});
      await sleep(450);
      const collapsed = await page.evaluate(() => {
        const c = document.querySelector('.ch-ev-card[data-event-id="e1"]');
        if (!c) return { miss: true };
        const sum = c.querySelector('.ch-ev-sum .ch-ev-chk-sum');
        const det = c.querySelector('.ch-ev-detail');
        const inp = c.querySelector('.ch-ev-chk-addinp'), edit = c.querySelector('.ch-ev-chk-edit'), del = c.querySelector('.ch-ev-chk-del');
        const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
        const e2 = document.querySelector('.ch-ev-card[data-event-id="e2"]');
        return { collapsed: c.classList.contains('collapsed'), detHidden: det ? det.hidden : null,
          sum: !!sum, head: sum && sum.querySelector('.ch-ev-chk-sum-head') ? sum.querySelector('.ch-ev-chk-sum-head').textContent : '', items: sum ? Array.from(sum.querySelectorAll('.ch-ev-chk-sum-item')).map((x) => x.textContent) : [],
          sumInteractive: sum ? sum.querySelectorAll('input,button,select,textarea').length : -1, sumBar: !!(sum && sum.querySelector('.ch-ev-chk-fill')),
          visInp: vis(inp), visEdit: vis(edit), visDel: vis(del), e2Sum: !!(e2 && e2.querySelector('.ch-ev-chk-sum')), e2ChkVis: !!(e2 && vis(e2.querySelector('.ch-ev-chk-sum'))) || !!(e2 && vis(e2.querySelector('.ch-ev-chk'))),
          over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' B1 접힌 일정 카드(체크리스트 있음): ✅ 준비 체크리스트 1/3 + ☐/☑ 항목 3개 글자만 보이고 입력칸·✎·✕·진행 막대 없음 · 상세 hidden · 가로 넘침 0',
        !collapsed.miss && collapsed.collapsed && collapsed.detHidden === true && collapsed.sum && collapsed.head === '✅ 준비 체크리스트 1/3' && collapsed.items.join('|') === '☐ 버스 예약|☑ 간식 준비|☐ 방 배정' &&
        collapsed.sumInteractive === 0 && !collapsed.sumBar && !collapsed.visInp && !collapsed.visEdit && !collapsed.visDel && collapsed.over, collapsed);
      ck(tag + ' B2 체크리스트가 없는 접힌 일정 카드(e2): 체크리스트 영역이 화면에 없다(요약 0 · 작성 박스도 상세 hidden 안이라 안 보임)',
        !collapsed.e2Sum && !collapsed.e2ChkVis, { e2Sum: collapsed.e2Sum, e2ChkVis: collapsed.e2ChkVis });
      if (w === 390) {
        await page.evaluate(() => { const c = document.querySelector('.ch-ev-card[data-event-id="e1"]'); try { c.scrollIntoView({ block: 'center' }); } catch (e) {} });
        await sleep(200);
        await shot(page, 'events_chk_collapsed_1226_27_390.png');
      }

      /* 카드 펼침 → 작성칸·＋ 추가 보임 */
      await page.evaluate(() => { const c = document.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-sum'); if (c) c.click(); });
      await sleep(300);
      const expanded = await page.evaluate(() => {
        const c = document.querySelector('.ch-ev-card[data-event-id="e1"]'); const det = c.querySelector('.ch-ev-detail');
        const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
        const ai = det.querySelector('.ch-ev-chk-addinp'), ab = det.querySelector('.ch-ev-chk-addbtn'), bar = det.querySelector('.ch-ev-chk-fill'), sum = c.querySelector('.ch-ev-sum .ch-ev-chk-sum');
        return { open: c.classList.contains('open'), detShown: det.hidden === false, visInp: vis(ai), visBtn: vis(ab), visBar: vis(bar), ph: ai ? ai.getAttribute('placeholder') : '', btnTxt: ab ? ab.textContent : '',
          sumShown: sum ? vis(sum) : null, boxes: det.querySelectorAll('.ch-ev-chk-box').length, count: det.querySelector('.ch-ev-chk-count') ? det.querySelector('.ch-ev-chk-count').textContent : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' B3 카드를 펼치면 상세에 ✅ 준비 체크리스트·진행 막대·체크박스 3개·"준비 항목 추가 (Enter)" 입력칸과 ＋ 추가 버튼이 보인다 · 접힘 요약은 CSS 로 숨김 · 가로 넘침 0',
        expanded.open && expanded.detShown && expanded.visInp && expanded.visBtn && expanded.visBar && (expanded.ph || '').indexOf('준비 항목 추가') >= 0 && expanded.btnTxt === '＋' && expanded.sumShown === false && expanded.boxes === 3 && expanded.count === '1/3' && expanded.over, expanded);

      /* 새 항목 추가(Enter) */
      const added = await page.evaluate(async () => {
        const ai = document.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-detail .ch-ev-chk-addinp');
        if (!ai) return { miss: true };
        ai.focus(); ai.value = '텐트 준비';
        ai.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await new Promise((r) => setTimeout(r, 400));
        const c = document.querySelector('.ch-ev-card[data-event-id="e1"]');
        const arr = window.__db.church_events.e1.checklist;
        return { arr: arr.map((x) => x.t + ':' + (x.d ? 1 : 0)), count: c.querySelector('.ch-ev-chk-count') ? c.querySelector('.ch-ev-chk-count').textContent : '', open: c.classList.contains('open'), rows: c.querySelectorAll('.ch-ev-detail .ch-ev-chk-row').length };
      });
      ck(tag + ' B4 펼친 카드에서 새 항목 "텐트 준비" 입력 → Enter → checklist 4개(1/4) 저장 · 펼침 유지 · 입력칸 비움',
        !added.miss && added.arr.length === 4 && added.arr[3] === '텐트 준비:0' && added.count === '1/4' && added.open && added.rows === 4, added);

      /* 항목 글자 클릭 → 인라인 수정 → 저장 */
      await page.evaluate(() => { const tx = document.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-detail .ch-ev-chk-row[data-idx="3"] .ch-ev-chk-text'); if (tx) tx.click(); });
      await sleep(250);
      const editing = await page.evaluate(() => {
        const c = document.querySelector('.ch-ev-card[data-event-id="e1"]');
        const inp = c.querySelector('.ch-ev-chk-row[data-idx="3"] .ch-ev-chk-inp'); const r = inp ? inp.getBoundingClientRect() : null;
        return { has: !!inp, val: inp ? inp.value : '', visible: !!r && r.width > 0 && r.height > 0, editingRow: c.querySelectorAll('.ch-ev-chk-row.editing').length };
      });
      ck(tag + ' B5 펼친 카드에서 항목 글자("텐트 준비")를 클릭 → 바로 인라인 수정 입력칸이 열린다(현재 값 채움 · 화면에 보임)',
        editing.has && editing.val === '텐트 준비' && editing.visible && editing.editingRow === 1, editing);
      const edited = await page.evaluate(async () => {
        const inp = document.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-chk-inp');
        if (!inp) return { miss: true };
        inp.value = '텐트 준비 완료';
        inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await new Promise((r) => setTimeout(r, 400));
        const c = document.querySelector('.ch-ev-card[data-event-id="e1"]');
        const arr = window.__db.church_events.e1.checklist;
        return { arr: arr.map((x) => x.t), inpGone: !c.querySelector('.ch-ev-chk-inp'), txt: Array.from(c.querySelectorAll('.ch-ev-detail .ch-ev-chk-row')).map((x) => x.textContent.replace(/\s+/g, ' ').trim()).join(' | '), open: c.classList.contains('open') };
      });
      ck(tag + ' B6 인라인 수정창에서 Enter 저장 → checklist[3].t = "텐트 준비 완료" · 입력칸 닫힘 · 펼침 유지',
        !edited.miss && edited.arr[3] === '텐트 준비 완료' && edited.inpGone && edited.open && edited.txt.indexOf('텐트 준비 완료') >= 0, edited);
      if (w === 390) {
        await page.evaluate(() => { const c = document.querySelector('.ch-ev-card[data-event-id="e1"]'); try { c.scrollIntoView({ block: 'center' }); } catch (e) {} });
        await sleep(200);
        await shot(page, 'events_chk_expanded_1226_27_390.png');
      }
      /* 접으면 요약이 갱신 */
      await page.evaluate(() => { const c = document.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-sum'); if (c) c.click(); });
      await sleep(250);
      const reSum = await page.evaluate(() => { const c = document.querySelector('.ch-ev-card[data-event-id="e1"]'); const h = c.querySelector('.ch-ev-chk-sum-head'); return { head: h ? h.textContent : '', items: Array.from(c.querySelectorAll('.ch-ev-chk-sum-item')).map((x) => x.textContent) }; });
      ck(tag + ' B7 다시 접으면 요약 체크리스트가 1/4 · ☐ 텐트 준비 완료 로 갱신',
        reSum.head === '✅ 준비 체크리스트 1/4' && reSum.items[3] === '☐ 텐트 준비 완료', reSum);
      await page.close();
    }

    /* ---- C) 주일학교 기능담당자 박스 📋 아이콘 → 기능 모아보기 팝업 ---- */
    {
      const page = await newPage(w, h, U_TEACHER);
      await gotoPortal(page);
      await openMenu(page, 'sunday');
      await page.waitForFunction(() => !!document.querySelector('.ch-wk.wk-staffbox .ch-wk-duties-btn'), { timeout: 8000 }).catch(() => {});
      await sleep(450);
      const ic = await page.evaluate(() => {
        const b = document.querySelector('.ch-wk.wk-staffbox .ch-wk-duties-btn'); const box = document.querySelector('.ch-wk.wk-staffbox'); const hd = box ? box.querySelector('.ch-wk-h') : null;
        const sg = box ? box.querySelector('.ch-wk-staff') : null;
        if (!b) return { miss: true };
        const rb = b.getBoundingClientRect(), rh = hd ? hd.getBoundingClientRect() : null, rs = sg ? sg.getBoundingClientRect() : null, rbox = box.getBoundingClientRect();
        return { txt: b.textContent.trim(), aria: b.getAttribute('aria-label'), title: b.title, inHd: b.parentNode === hd, rightGap: Math.round(rbox.right - rb.right), topGap: Math.round(rb.top - rh.top),
          aboveList: rs ? rb.bottom <= rs.top + 2 : null, nearRight: rb.right >= rbox.right - 30, over: document.documentElement.scrollWidth <= innerWidth + 1, inViewAfterScroll: null, boxTop: Math.round(rbox.top), vh: innerHeight };
      });
      ck(tag + ' C1 주일학교 기능담당자 박스(.wk-staffbox) 헤더(.ch-wk-h) 우측 상단에 📋 아이콘 버튼(aria-label·title="기능 모아보기") · 명단 위 · 박스 오른쪽 끝 · 가로 넘침 0',
        !ic.miss && ic.txt === '📋' && ic.aria === '기능 모아보기' && ic.title === '기능 모아보기' && ic.inHd && ic.nearRight && ic.aboveList && ic.over, ic);
      await page.evaluate(() => { const box = document.querySelector('.ch-wk.wk-staffbox'); try { box.scrollIntoView({ block: 'center' }); } catch (e) {} });
      await sleep(250);
      if (w === 390) await shot(page, 'weekly_duties_icon_1226_27_390.png');

      /* 클릭 → 그 자리에서 팝업(화면 전환/reload 없음) */
      const before = await page.evaluate(() => ({ writes: window.__net.filter((x) => x.m !== 'GET' && !/lastSeenAt|church_log|church_push/.test(x.p)).length, href: location.href, staff: !!document.querySelector('.ch-wk.wk-staffbox') }));
      await page.evaluate(() => { const b = document.querySelector('.ch-wk.wk-staffbox .ch-wk-duties-btn'); if (b) b.click(); });
      await page.waitForFunction(() => !!document.querySelector('.ch-duty-ov .ch-duty-card, .ch-duty-ov .ch-duty-tbl, .ch-duty-ov .ch-duty-pop-body'), { timeout: 6000 }).catch(() => {});
      await sleep(500);
      const pop = await page.evaluate(() => {
        const ov = document.querySelector('.ch-duty-ov'); const pop2 = ov ? ov.querySelector('.ch-duty-pop') : null;
        if (!ov) return { miss: true };
        const modeBtns = pop2 ? Array.from(pop2.querySelectorAll('.ch-tchr-dutymode .ch-btn')) : [];
        const cards = pop2 ? Array.from(pop2.querySelectorAll('.ch-duty-card')) : [];
        const r = pop2 ? pop2.getBoundingClientRect() : null;
        return { modalOv: ov.classList.contains('ch-modal-ov'), onWeekly: !!document.querySelector('.ch-wk.wk-staffbox'), title: pop2 && pop2.querySelector('.ch-duty-pop-t') ? pop2.querySelector('.ch-duty-pop-t').textContent.trim() : '',
          modes: modeBtns.map((b) => b.textContent.replace(/\s+/g, ' ').trim()), mineOn: modeBtns.some((b) => b.classList.contains('primary') && b.textContent.indexOf('내 기능') >= 0), cards: cards.map((c) => c.getAttribute('data-sun') + '/' + c.getAttribute('data-role') + '/' + c.getAttribute('data-dept')),
          closeX: !!(pop2 && pop2.querySelector('.ch-duty-pop-x')), inView: !!r && r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1, over: document.documentElement.scrollWidth <= innerWidth + 1,
          fabHidden: !!document.querySelector('#chFabStack.ch-fab-hide'), writes: window.__net.filter((x) => x.m !== 'GET' && !/lastSeenAt|church_log|church_push/.test(x.p)).length };
      });
      ck(tag + ' C2 📋 클릭 → 화면 전환 없이 그 자리에서 팝업(.ch-modal-ov.ch-duty-ov) 열림 · 제목 "📋 기능 모아보기" · 내 기능/전체 기능 토글 · 닫기 ✕ · 내 기능 카드(위하영: ' + CUR_SUN + ' 공과) · FAB 숨김 · 가로 넘침 0',
        !pop.miss && pop.modalOv && pop.onWeekly && pop.title === '📋 기능 모아보기' && pop.modes.length === 2 && pop.mineOn && pop.cards.some((c) => c.indexOf(CUR_SUN + '/공과/elem') === 0) && pop.cards.length >= 1 && pop.closeX && pop.inView && pop.over && pop.fabHidden && pop.writes === before.writes, pop);
      if (w === 390) await shot(page, 'weekly_duties_popup_1226_27_390.png');

      /* 전체 기능 전환 → 표 · 필터/검색 · 내 기능만 보기 */
      await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-duty-ov .ch-tchr-dutymode .ch-btn')).find((x) => x.textContent.indexOf('전체') >= 0); if (b) b.click(); });
      await sleep(400);
      const tbl = await page.evaluate(() => {
        const t = document.querySelector('.ch-duty-ov .ch-duty-tbl'); if (!t) return { miss: true };
        const pop2 = document.querySelector('.ch-duty-ov .ch-duty-pop');
        return { heads: Array.from(t.querySelectorAll('thead th')).map((x) => x.textContent.trim()).join('|'), rows: t.querySelectorAll('tbody tr').length, wrap: !!document.querySelector('.ch-duty-ov .ch-duty-tblwrap.table-scroll'),
          deptBtns: pop2.querySelectorAll('.ch-duty-dept .ch-btn').length, q: !!pop2.querySelector('.ch-duty-q'), mineBtn: !!pop2.querySelector('.ch-duty-minebtn'), over: document.documentElement.scrollWidth <= innerWidth + 1, popOver: (() => { const pr = pop2.getBoundingClientRect(); return pr.left >= -1 && pr.right <= innerWidth + 1; })() };
      });
      ck(tag + ' C3 팝업 전체 기능 모아보기: 표(12열) · 부서 필터 3버튼 · 검색칸 · 내 기능만 보기 토글 · 표는 .table-scroll 안 가로 스크롤 · 페이지 가로 넘침 0',
        !tbl.miss && tbl.heads === '날짜|부서|공과 이름|강사|찬율|찬양|반주|손유희|암송|분반활동|사진담당|찬양 제목' && tbl.rows >= 4 && tbl.wrap && tbl.deptBtns === 3 && tbl.q && tbl.mineBtn && tbl.over && tbl.popOver, tbl);
      await page.evaluate(() => { const i = document.querySelector('.ch-duty-ov .ch-duty-q'); if (i) { i.value = '손탁안'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
      await sleep(350);
      const fRows = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-duty-ov .ch-duty-tbl tbody tr')).map((tr) => tr.getAttribute('data-sun') + '/' + tr.getAttribute('data-dept')));
      ck(tag + ' C4 팝업 전체 표에서 이름 검색(손탁안) → 손탁안 담당 행만 걸러진다', fRows.length >= 1 && fRows.every((x) => x.endsWith('/elem')), fRows);
      /* 내 기능으로 전환 후 닫기 ✕ */
      await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-duty-ov .ch-tchr-dutymode .ch-btn')).find((x) => x.textContent.indexOf('내 기능') >= 0); if (b) b.click(); });
      await sleep(350);
      await page.evaluate(() => { const b = document.querySelector('.ch-duty-ov .ch-duty-pop-x'); if (b) b.click(); });
      await sleep(300);
      const closed = await page.evaluate(() => ({ gone: !document.querySelector('.ch-duty-ov'), onWeekly: !!document.querySelector('.ch-wk.wk-staffbox'), writes: window.__net.filter((x) => x.m !== 'GET' && !/lastSeenAt|church_log|church_push/.test(x.p)).length, allWrites: window.__net.filter((x) => x.m !== 'GET').map((x) => x.m + ' ' + x.p) }));
      ck(tag + ' C5 팝업 ✕ 닫기 → 오버레이 제거 · 주일학교 화면 그대로 · 팝업 열기·전환·검색·닫기 동안 DB 쓰기 0',
        closed.gone && closed.onWeekly && closed.writes === before.writes, closed);
      await page.close();
    }
  }

  /* ---- C6) 팝업에서 내 기능 카드 클릭 → 그 주일 날짜로 이동(주일 화면 + 딥링크) ---- */
  {
    const page = await newPage(390, 844, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'sunday');
    await page.waitForFunction(() => !!document.querySelector('.ch-wk.wk-staffbox .ch-wk-duties-btn'), { timeout: 8000 }).catch(() => {});
    await sleep(400);
    await page.evaluate(() => { const b = document.querySelector('.ch-wk.wk-staffbox .ch-wk-duties-btn'); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('.ch-duty-ov .ch-duty-card'), { timeout: 6000 }).catch(() => {});
    await sleep(400);
    const target = await page.evaluate(() => { const c = document.querySelector('.ch-duty-ov .ch-duty-card'); return c ? { sun: c.getAttribute('data-sun'), dept: c.getAttribute('data-dept'), role: c.getAttribute('data-role') } : null; });
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {}),
      page.evaluate(() => { const c = document.querySelector('.ch-duty-ov .ch-duty-card'); if (c) c.click(); })
    ]);
    await sleep(900);
    const afterNav = await page.evaluate(() => {
      let ap = null; try { ap = JSON.parse(sessionStorage.getItem('church_deeplink_applied') || 'null'); } catch (e) {}
      return { popGone: !document.querySelector('.ch-duty-ov'), ap, hudTab: sessionStorage.getItem('church_hub_tab'), onSunday: !!document.querySelector('.ch-wk.wk-staffbox') || !!document.querySelector('.ch-wk-topic'), url: location.href };
    });
    ck('390px C6 팝업에서 내 기능 카드(' + (target ? target.sun + ' ' + target.role : '') + ') 클릭 → 팝업 닫히고 그 주일 날짜로 이동(applied tab=sunday · div · date · 주일 화면)',
      !!target && afterNav.popGone && !!afterNav.ap && afterNav.ap.tab === 'sunday' && afterNav.ap.div === target.dept && afterNav.ap.date === target.sun && afterNav.hudTab === 'sunday' && afterNav.onSunday, afterNav);
    await page.close();
  }

  /* ================= PC 1280×800: 교제록 폼 폭 860 · 본문 높이 460 + 툴바 ================= */
  {
    const page = await newPage(1280, 800, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'teacher');
    await page.waitForFunction(() => !!document.querySelector('#chTfNew'), { timeout: 8000 }).catch(() => {});
    await sleep(450);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tf-div .ch-btn')).find((x) => x.textContent.indexOf('초등부') >= 0); if (b) b.click(); });
    await sleep(350);
    await page.evaluate(() => { const b = document.querySelector('#chTfNew'); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('#chTfContent'), { timeout: 5000 }).catch(() => {});
    await sleep(350);
    const pc = await page.evaluate(() => {
      const ed = document.querySelector('#chTfContent'), tb = document.querySelector('#chTfToolbar'), form = document.querySelector('.ch-tf-form');
      const re = ed.getBoundingClientRect(), rf = form.getBoundingClientRect(), rt = tb.getBoundingClientRect();
      return { formW: Math.round(rf.width), formH: Math.round(rf.height), edH: Math.round(re.height), edW: Math.round(re.width), tbH: Math.round(rt.height), rows: tb.querySelectorAll('.rt-row').length, ce: ed.getAttribute('contenteditable'), over: document.documentElement.scrollWidth <= innerWidth + 1, formTop: Math.round(rf.top), formBottom: Math.round(rf.bottom), vh: innerHeight };
    });
    ck('1280px D1 PC(1280×800) 교제록 작성 폼: 폼 폭 ' + pc.formW + 'px(≥700·≤900) · 본문 높이 ' + pc.edH + 'px(≥420) · 툴바 2줄(' + pc.tbH + 'px) · 폼이 화면 안 · 가로 넘침 0',
      pc.formW >= 700 && pc.formW <= 900 && pc.edH >= 420 && pc.rows === 2 && pc.ce === 'true' && pc.formTop >= -1 && pc.formBottom <= 800 + 1 && pc.over, pc);
    /* PC에서도 서식 동작 확인 */
    await page.evaluate(() => { const ed = document.querySelector('#chTfContent'); ed.innerHTML = 'PC 은혜 나눔'; ed.dispatchEvent(new Event('input', { bubbles: true })); });
    await selectText(page, '#chTfContent', '은혜'); await clickTool(page, '[data-rt="bold"]'); await sleep(60);
    await selectText(page, '#chTfContent', '나눔'); await clickTool(page, '[data-rt="hilite"][data-val="#bbf7d0"]'); await sleep(80);
    const pcFmt = await page.evaluate(() => { const ed = document.querySelector('#chTfContent'); return { b: ed.querySelector('b') ? ed.querySelector('b').textContent : '', bg: /background-color|bgcolor/i.test(ed.innerHTML) }; });
    ck('1280px D2 PC에서도 툴바로 굵게·형광펜(연두) 적용 → 편집기에 <b>·형광 스타일',
      pcFmt.b === '은혜' && pcFmt.bg, pcFmt);
    await page.evaluate(() => { const tb = document.querySelector('#chTfToolbar'); try { tb.scrollIntoView({ block: 'center' }); } catch (e) {} });
    await sleep(200);
    await shot(page, 'fellow_toolbar_pc_1226_27_1280.png');
    /* 저장 → 카드 서식 */
    await page.evaluate(() => { const b = document.querySelector('#chTfSave'); if (b) b.click(); });
    await page.waitForFunction(() => !document.querySelector('.ch-tf-ov'), { timeout: 6000 }).catch(() => {});
    await sleep(500);
    const pcSaved = await page.evaluate(() => {
      const db = window.__db.church_teacher_fellowship; const id = Object.keys(db).find((k) => k !== 'f1' && k !== 'f2'); const r = id ? db[id] : null;
      if (!r) return { miss: true };
      const c = document.querySelector('.ch-tf-card[data-fid="' + id + '"]'); if (c) { const s = c.querySelector('.ch-tf-sum'); if (s) s.click(); }
      return { content: r.content, id };
    });
    await sleep(300);
    const pcCard = await page.evaluate((id) => { const c = document.querySelector('.ch-tf-card[data-fid="' + id + '"]'); const bd = c && c.querySelector('.ch-tf-body'); return { rich: bd ? bd.classList.contains('rt-rich') : null, b: !!(bd && bd.querySelector('b')), bg: !!(bd && bd.querySelector('span[style*="background"]')) }; }, pcSaved.id);
    ck('1280px D3 PC 저장 → 리치 HTML(<b>·형광) 저장 · 카드 펼침 .rt-rich 에서 서식 표시',
      !!pcSaved.id && /<b[\s>]/.test(pcSaved.content) && /background-color/i.test(pcSaved.content) && pcCard.rich && pcCard.b && pcCard.bg, { saved: pcSaved.content && pcSaved.content.slice(0, 160), pcCard });
    await page.close();
  }

  /* ---- PC에서도 팝업(넓은 표) ---- */
  {
    const page = await newPage(1280, 800, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'sunday');
    await page.waitForFunction(() => !!document.querySelector('.ch-wk.wk-staffbox .ch-wk-duties-btn'), { timeout: 8000 }).catch(() => {});
    await sleep(400);
    await page.evaluate(() => { const b = document.querySelector('.ch-wk.wk-staffbox .ch-wk-duties-btn'); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('.ch-duty-ov .ch-duty-card'), { timeout: 6000 }).catch(() => {});
    await sleep(400);
    const pcPop = await page.evaluate(() => { const pop = document.querySelector('.ch-duty-ov .ch-duty-pop'); const r = pop ? pop.getBoundingClientRect() : null; return { w: r ? Math.round(r.width) : 0, inView: !!r && r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1, over: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    ck('1280px E1 PC 팝업: 폭 ' + pcPop.w + 'px(≤860) · 화면 안 · 가로 넘침 0', pcPop.w >= 400 && pcPop.w <= 860 && pcPop.inView && pcPop.over, pcPop);
    await page.close();
  }

  const pass = good.length; const total = good.length + bad.length;
  bad.forEach((b) => console.log('FAIL ' + b.name, JSON.stringify(b.detail)));
  console.log('\n1226-27 브라우저 검증: ' + pass + '/' + total + ' 통과 · 콘솔 에러 ' + errors.length + ' · 실제 firebase 요청 ' + realFirebase);
  if (errors.length) console.log('ERRORS', JSON.stringify(errors.slice(0, 8)));
  await browser.close();
  srv.close();
  process.exit(bad.length === 0 && errors.length === 0 && realFirebase === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
