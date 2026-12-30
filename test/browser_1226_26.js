// 1226-26 브라우저 검증
//   ① 교제록 카드 공유(🔗 공유 → 문구·복사/토스트) ② 교제록 공유 딥링크(?tab=teachers&div=kinder&sub=fellow&id=f2) 자동 펼침
//   ③ 행사관리 일정 카드 공유(문구·복사/토스트) ④ 일정 공유 딥링크(?tab=events&div=elem&date=…&id=e1) 자동 펼침
//   ⑤ 교제록 본문 입력칸 확대 — 모바일 390×844 · PC 1280×800 (줄 수·폭·높이·autosize·가로 넘침 0)
//   ⑥ 교사모임 출석체크 날짜 잠금 — 미래 잠김 · 10일 안 열림 · 지난 날 🔒 잠금 풀기 → 저장
//   ⑦ 기능 모아보기 — 내 기능 모아보기 / 전체 기능 모아보기(표: 공과 이름·강사·담당 항목·찬양 제목) · 필터 · 내 기능만 보기 · 항목 클릭 이동
//   · 로컬 mock DB만 사용 · 운영 Firebase 요청 0 · 콘솔 에러 0 · 가로 넘침 0
//  스크린샷(기본 outDir=test/shots): fellow_share_1226_26_390.png · event_share_1226_26_390.png ·
//     fellow_form_tall_1226_26_390.png · fellow_form_pc_1226_26_1280.png ·
//     teacher_att_lock_1226_26_390.png · teacher_att_unlock_1226_26_390.png ·
//     my_duties_1226_26_390.png · all_duties_1226_26_390.png
// usage: node test/browser_1226_26.js [rootDir] [outDir]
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
const NEXT_MON = addDaysS(MON0, 7), NEXT_SUN = addDaysS(NEXT_MON, 6);
const PAST_MON = addDaysS(MON0, -14), PAST_SUN = addDaysS(PAST_MON, 6);
const CUR_SUN = addDaysS(MON0, 6);
let _d = TODAY; while (dowOf(_d) !== 3) _d = addDaysS(_d, -1); const RECENT_WED = _d;          /* 0~6일 전 수요일 → 열림 */
let _f = addDaysS(TODAY, 1); while (dowOf(_f) !== 3) _f = addDaysS(_f, 1); const FUTURE_WED = _f;  /* 1~7일 뒤 수요일 → 잠김 */
const PAST_WED = addDaysS(RECENT_WED, -14);                                                  /* 14~20일 전 수요일 → 잠김(풀기) */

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
  f1: { dept: 'elem', meetingType: 'wed', date: addDaysS(TODAY, -5), title: '초등 교사 교제', attendees: ['te3', 'te7'], content: '초등 나눔 본문', author: '최성영', authorKey: 'u_owner', createdAt: 1700000000111 },
  f2: { dept: 'kinder', meetingType: 'sun', date: addDaysS(TODAY, -3), title: '유치 교사 교제', attendees: ['tk1', 'tk2'], content: '유치 나눔 본문입니다. 은혜의 시간', author: '최성영', authorKey: 'u_owner', createdAt: 1700000000222 }
};
const EV_START = addDaysS(TODAY, 7), EV_END = addDaysS(TODAY, 9);
const EVENTS = {
  e1: { title: '연말 수련회', tagId: 'elem', start: EV_START, end: EV_END, divs: { elem: 1 }, place: '순천교회', owner: '최성영', note: '메모 첫째 줄\n둘째 줄', updatedAt: 1700000000000,
    checklist: [{ t: '버스 예약', d: false }, { t: '간식 준비', d: true }, { t: '방 배정', d: false }] },
  e5: { title: '반복 기도회', tagId: 'elem', start: EV_START, repeatFreq: 'weekly', repeatCount: 2, divs: { elem: 1 }, place: '기도실', checklist: [{ t: '기도제목', d: false }] }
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
        if (sessionStorage.getItem('__seeded_1226_26')) return;
        sessionStorage.setItem('__seeded_1226_26', '1');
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
    await sleep(900);
  };
  const openTeacherTab = async (page, label) => {
    await page.evaluate((lb) => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf(lb) >= 0); if (b) b.click(); }, label);
    await sleep(450);
  };
  const shot = async (page, name) => { await sleep(150); const p = path.join(OUT, name); await page.screenshot({ path: p }); return p; };
  const setDrowDate = async (page, d) => {
    await page.evaluate((dv) => { const inp = document.querySelector('.ch-drow-inp'); if (!inp) return; inp.value = dv; inp.dispatchEvent(new Event('change', { bubbles: true })); }, d);
    await sleep(350);
  };

  /* ================= 390×844 · 360×640: 교제록 공유 + 일정 공유 + 딥링크 ================= */
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    /* ---- 교제록 공유 (보기 전용 사용자도 버튼 보임) ---- */
    {
      const page = await newPage(w, h, U_VIEW);
      await gotoPortal(page);
      await openMenu(page, 'teacher');
      await page.waitForFunction(() => document.querySelectorAll('.ch-tf-card').length >= 1, { timeout: 8000 }).catch(() => {});
      await sleep(450);
      await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f2"]'); const s = c && c.querySelector('.ch-tf-sum'); if (s) s.click(); });
      await sleep(250);
      const sh = await page.evaluate(() => {
        const c = document.querySelector('.ch-tf-card[data-fid="f2"]');
        const b = c && c.querySelector('.ch-tf-foot .ch-tf-share');
        return { open: c ? c.classList.contains('open') : false, has: !!b, label: b ? b.textContent.trim() : '', edit: !!(c && Array.from(c.querySelectorAll('.ch-tf-foot button')).some((x) => x.textContent.indexOf('수정') >= 0)), over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' A1 보기 전용도 교제록 카드 펼침 하단에 🔗 공유 버튼 · 수정/삭제 없음 · 가로 넘침 0', sh.open && sh.has && sh.label.indexOf('공유') >= 0 && !sh.edit && sh.over, sh);
      const writesBefore = await page.evaluate(() => window.__net.filter((x) => x.m !== 'GET').length);
      await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f2"]'); const b = c && c.querySelector('.ch-tf-foot .ch-tf-share'); if (b) b.click(); });
      await page.waitForFunction(() => !!document.querySelector('.ch-share-ov .ch-share-text'), { timeout: 5000 }).catch(() => {});
      await sleep(250);
      const modal = await page.evaluate(() => {
        const ov = document.querySelector('.ch-share-ov'); const ta = ov && ov.querySelector('.ch-share-text');
        const t = ta ? ta.value : '';
        return { role: ov ? ov.getAttribute('role') : '', modal: ov ? ov.getAttribute('aria-modal') : '', text: t, title: ov && ov.querySelector('.ch-share-ptitle') ? ov.querySelector('.ch-share-ptitle').textContent : '', copy: !!document.querySelector('#chShareCopy'), close: !!document.querySelector('#chShareClose'),
          url: t.indexOf('https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=teachers&div=kinder&sub=fellow&id=f2') >= 0, over: document.documentElement.scrollWidth <= innerWidth + 1, fabs: !!document.querySelector('#chFabStack.ch-fab-hide') };
      });
      ck(tag + ' A2 교제록 공유 모달 문구: 부서(유치부 교제록)·모임(주일 교사모임)·날짜·제목(유치 교사 교제)·참석 2명(정행아, 김로운)·본문·작성자(최성영)·딥링크',
        modal.role === 'dialog' && modal.modal === 'true' && modal.text.indexOf('📖 유치부 교제록 · 주일 교사모임') >= 0 && modal.text.indexOf('📌 유치 교사 교제') >= 0 &&
        modal.text.indexOf('👥 참석 2명 — 정행아, 김로운') >= 0 && modal.text.indexOf('💬 유치 나눔 본문입니다. 은혜의 시간') >= 0 && modal.text.indexOf('✍️ 작성자 최성영') >= 0 && modal.url && /📅 \d{4}년 \d+월 \d+일\(일\)/.test(modal.text), modal.text);
      ck(tag + ' A3 모달: .ch-share-ov(role=dialog)·미리보기 제목(유치부 교제록 · 유치 교사 교제)·📋 복사하기·닫기 · 열려 있는 동안 FAB 숨김 · 가로 넘침 0',
        modal.title === '유치부 교제록 · 유치 교사 교제' && modal.copy && modal.close && modal.fabs && modal.over, modal.title);
      await page.evaluate(() => { const b = document.querySelector('#chShareCopy'); if (b) b.click(); });
      await sleep(300);
      const cp = await page.evaluate(() => { const t = document.getElementById('chShareToast'); const ta = document.querySelector('.ch-share-text'); return { copied: (window.__copied || [])[0] || '', same: (window.__copied || [])[0] === (ta ? ta.value : null), toast: t ? t.textContent : '', writes: window.__net.filter((x) => x.m !== 'GET').length }; });
      ck(tag + ' A4 📋 복사하기 → 클립보드에 문구 그대로 + .ch-share-toast 토스트 · 공유 클릭·모달 동안 DB 쓰기 0',
        cp.same && /복사했습니다/.test(cp.toast) && cp.writes === writesBefore, cp);
      if (w === 390) await shot(page, 'fellow_share_1226_26_390.png');
      await page.evaluate(() => { const b = document.querySelector('#chShareClose'); if (b) b.click(); });
      await sleep(200);
      const closed = await page.evaluate(() => !document.querySelector('.ch-share-ov'));
      ck(tag + ' A5 닫기 → 공유 모달 제거', closed, null);
      await page.close();
    }
    /* ---- 일정 카드 공유 ---- */
    {
      const page = await newPage(w, h, U_TEACHER);
      await gotoPortal(page);
      await openMenu(page, 'event');
      await page.waitForFunction(() => document.querySelectorAll('.ch-ev-card').length >= 1, { timeout: 8000 }).catch(() => {});
      await sleep(450);
      await page.evaluate(() => { const c = document.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-sum'); if (c) c.click(); });
      await sleep(250);
      const acts = await page.evaluate(() => {
        const c = document.querySelector('.ch-ev-card[data-event-id="e1"]'); const a = c && c.querySelector('.ch-ev-acts');
        return { open: c ? c.classList.contains('open') : false, labels: a ? Array.from(a.querySelectorAll('button')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()) : [], over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' B1 펼친 일정 카드 버튼 줄(.ch-ev-acts) 한 줄: 참가자 체크 · 🔗 공유 · 수정 · 복사 · 삭제(5개) · 가로 넘침 0',
        acts.open && acts.labels.length === 5 && acts.labels[1].indexOf('공유') >= 0 && acts.labels.some((x) => x.indexOf('참가자 체크') >= 0) && acts.labels.some((x) => x === '수정') && acts.labels.some((x) => x === '복사') && acts.labels.some((x) => x === '삭제') && acts.over, acts.labels);
      const writesBefore = await page.evaluate(() => window.__net.filter((x) => x.m !== 'GET').length);
      await page.evaluate(() => { const c = document.querySelector('.ch-ev-card[data-event-id="e1"]'); const b = c && Array.from(c.querySelectorAll('.ch-ev-acts button')).find((x) => x.textContent.indexOf('공유') >= 0); if (b) b.click(); });
      await page.waitForFunction(() => !!document.querySelector('.ch-share-ov .ch-share-text'), { timeout: 5000 }).catch(() => {});
      await sleep(250);
      const modal = await page.evaluate(() => {
        const ov = document.querySelector('.ch-share-ov'); const ta = ov && ov.querySelector('.ch-share-text');
        const t = ta ? ta.value : '';
        return { text: t, title: ov && ov.querySelector('.ch-share-ptitle') ? ov.querySelector('.ch-share-ptitle').textContent : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' B2 일정 공유 문구: 분류 태그[초등부]·날짜 범위(3일간)·D-day·제목(연말 수련회)·장소·담당·메모·체크리스트([x]/[ ])·딥링크',
        modal.text.indexOf('📅 [초등부] 연말 수련회') >= 0 && /🗓 \d+\/\d+\(.\) ~ \d+\/\d+\(.\) \(3일간\) · D-7/.test(modal.text) && modal.text.indexOf('📍 장소: 순천교회') >= 0 && modal.text.indexOf('👤 담당: 최성영') >= 0 &&
        modal.text.indexOf('📝 메모 첫째 줄\n둘째 줄') >= 0 && modal.text.indexOf('✅ 준비 체크리스트 (1/3)') >= 0 && modal.text.indexOf('[ ] 버스 예약') >= 0 && modal.text.indexOf('[x] 간식 준비') >= 0 && modal.text.indexOf('[ ] 방 배정') >= 0 &&
        modal.text.indexOf('https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=events&div=elem&date=' + EV_START + '&id=e1') >= 0, modal.text);
      ck(tag + ' B3 모달 미리보기 제목(초등부 · 연말 수련회) · 가로 넘침 0', modal.title === '초등부 · 연말 수련회' && modal.over, modal.title);
      await page.evaluate(() => { const b = document.querySelector('#chShareCopy'); if (b) b.click(); });
      await sleep(300);
      const cp = await page.evaluate(() => { const t = document.getElementById('chShareToast'); const ta = document.querySelector('.ch-share-text'); return { same: (window.__copied || [])[0] === (ta ? ta.value : null), toast: t ? t.textContent : '', writes: window.__net.filter((x) => x.m !== 'GET').length }; });
      ck(tag + ' B4 📋 복사하기 → 클립보드 문구 + 토스트 · 공유 클릭·모달 동안 DB 쓰기 0', cp.same && /복사했습니다/.test(cp.toast) && cp.writes === writesBefore, cp);
      if (w === 390) await shot(page, 'event_share_1226_26_390.png');
      await page.close();
    }
    /* ---- 딥링크: 교제록 공유 링크로 진입 ---- */
    {
      const page = await newPage(w, h, U_VIEW);
      await page.goto(base + '?tab=teachers&div=kinder&sub=fellow&id=f2', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await page.waitForFunction(() => document.querySelectorAll('.ch-tf-card').length >= 1, { timeout: 10000 }).catch(() => {});
      await sleep(700);
      const dl = await page.evaluate(() => {
        const c = document.querySelector('.ch-tf-card[data-fid="f2"]'); const det = c && c.querySelector('.ch-tf-detail');
        const tab = document.querySelector('.ch-tchr-tabs .ch-btn.primary'); const seg = document.querySelector('.ch-tf-div .ch-btn.primary');
        const r = c ? c.getBoundingClientRect() : null;
        return { open: c ? c.classList.contains('open') : false, detShown: det && det.hidden === false, tab: tab ? tab.textContent.replace(/\s+/g, '') : '', seg: seg ? seg.textContent.replace(/\s+/g, '') : '', inView: !!r && r.top < innerHeight && r.bottom > 0, flash: c ? c.classList.contains('ch-ev-flash') : false, over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      ck(tag + ' C1 교제록 공유 링크(?tab=teachers&div=kinder&sub=fellow&id=f2) 진입 → 교제록 탭 · 유치부 부서 · f2 카드 자동 펼침 + 화면 안으로 스크롤 · 가로 넘침 0',
        dl.open && dl.detShown && dl.tab.indexOf('교제록') >= 0 && dl.seg.indexOf('유치부') >= 0 && dl.inView && dl.over, dl);
      await page.close();
    }
    /* ---- 딥링크: 일정 공유 링크로 진입 ---- */
    {
      const page = await newPage(w, h, U_TEACHER);
      await page.goto(base + '?tab=events&div=elem&date=' + EV_START + '&id=e1', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await page.waitForFunction(() => document.querySelectorAll('.ch-ev-card').length >= 1, { timeout: 10000 }).catch(() => {});
      await sleep(800);
      const dl = await page.evaluate(() => {
        const c = document.querySelector('.ch-ev-card[data-event-id="e1"]'); const det = c && c.querySelector('.ch-ev-detail');
        const hd = document.querySelector('.ch-ev-calwrap b'); const sel = document.querySelector('.ch-ev-cell.selected .ch-ev-num');
        const r = c ? c.getBoundingClientRect() : null;
        return { open: c ? c.classList.contains('open') : false, detShown: det && det.hidden === false, head: hd ? hd.textContent : '', sel: sel ? sel.textContent : '', inView: !!r && r.top < innerHeight && r.bottom > 0, over: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      const expHead = EV_START.slice(0, 4) + '년 ' + (+EV_START.slice(5, 7)) + '월';
      ck(tag + ' C2 일정 공유 링크(?tab=events&div=elem&date=' + EV_START + '&id=e1) 진입 → 달력 ' + expHead + ' · ' + (+EV_START.slice(8, 10)) + '일 선택 · e1 카드 자동 펼침 + 화면 안으로 스크롤 · 가로 넘침 0',
        dl.open && dl.detShown && dl.head === expHead && dl.sel === String(+EV_START.slice(8, 10)) && dl.inView && dl.over, dl);
      await page.close();
    }
  }

  /* ================= 교제록 본문 입력칸 확대: 모바일 390×844 + PC 1280×800 ================= */
  {
    const page = await newPage(390, 844, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'teacher');
    await page.waitForFunction(() => !!document.querySelector('#chTfNew') || document.querySelectorAll('.ch-tf-card').length >= 1, { timeout: 8000 }).catch(() => {});
    await sleep(450);
    await page.evaluate(() => { const b = document.querySelector('#chTfNew'); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('#chTfContent'), { timeout: 5000 }).catch(() => {});
    await sleep(350);
    const m = await page.evaluate(() => {
      const ta = document.querySelector('#chTfContent'), tt = document.querySelector('#chTfTitle'), form = document.querySelector('.ch-tf-form');
      const rt = ta.getBoundingClientRect(), rf = form.getBoundingClientRect();
      return { rows: ta.rows, h: Math.round(rt.height), w: Math.round(rt.width), titleH: Math.round(tt.getBoundingClientRect().height), formW: Math.round(rf.width), lh: parseFloat(getComputedStyle(ta).lineHeight), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const lines = Math.round(m.h / (m.lh || 22));
    ck('390px D1 교제록 작성 폼 본문 textarea: rows=' + m.rows + ' · 높이 ' + m.h + 'px(약 ' + lines + '줄) · 제목 칸 높이 ' + m.titleH + 'px 보다 확실히 큼 · 폼 ' + m.formW + 'px · 가로 넘침 0',
      m.rows >= 12 && m.h >= 240 && lines >= 10 && m.h > m.titleH * 3 && m.formW <= 390 && m.over, m);
    /* 긴 내용을 넣어도 autosize 로 늘어나고 가로 넘침 0 */
    const long = await page.evaluate(() => {
      const ta = document.querySelector('#chTfContent');
      const before = Math.round(ta.getBoundingClientRect().height);
      ta.value = Array.from({ length: 40 }, (_, i) => (i + 1) + '번째 줄: 은혜와 기도제목을 길게 적어 봅니다 ' + '가나다라마바사아자차'.repeat(2)).join('\n');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      const after = Math.round(ta.getBoundingClientRect().height);
      const form = document.querySelector('.ch-tf-form');
      return { before, after, maxForm: Math.round(form.scrollHeight), clientForm: Math.round(form.clientHeight), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px D2 긴 내용(40줄) 입력 → autosize 로 높이 증가(' + long.before + '→' + long.after + 'px, 폼 안에서 스크롤) · 가로 넘침 0',
      long.after > long.before && long.over, long);
    await shot(page, 'fellow_form_tall_1226_26_390.png');
    await page.close();
  }
  {
    const page = await newPage(1280, 800, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'teacher');
    await page.waitForFunction(() => !!document.querySelector('#chTfNew') || document.querySelectorAll('.ch-tf-card').length >= 1, { timeout: 8000 }).catch(() => {});
    await sleep(450);
    await page.evaluate(() => { const b = document.querySelector('#chTfNew'); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('#chTfContent'), { timeout: 5000 }).catch(() => {});
    await sleep(350);
    const m = await page.evaluate(() => {
      const ta = document.querySelector('#chTfContent'), form = document.querySelector('.ch-tf-form');
      const rt = ta.getBoundingClientRect(), rf = form.getBoundingClientRect();
      return { rows: ta.rows, h: Math.round(rt.height), w: Math.round(rt.width), formW: Math.round(rf.width), formH: Math.round(rf.height), lh: parseFloat(getComputedStyle(ta).lineHeight), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const lines = Math.round(m.h / (m.lh || 22));
    ck('1280px E1 PC(1280×800) 교제록 작성 폼: 폼 폭 ' + m.formW + 'px(≥700) · 본문 높이 ' + m.h + 'px(약 ' + lines + '줄, ≥420) · 가로 넘침 0',
      m.formW >= 700 && m.formW <= 900 && m.h >= 420 && lines >= 16 && m.formH <= 800 && m.over, m);
    await shot(page, 'fellow_form_pc_1226_26_1280.png');
    await page.close();
  }

  /* ================= 교사모임 출석체크 날짜 잠금 ================= */
  {
    const page = await newPage(390, 844, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'teacher');
    await page.waitForFunction(() => !!document.querySelector('.ch-tchr-tabs'), { timeout: 8000 }).catch(() => {});
    await sleep(450);
    await openTeacherTab(page, '출석체크');
    await page.waitForFunction(() => !!document.querySelector('.ch-tchr-day'), { timeout: 8000 }).catch(() => {});
    await sleep(350);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-day .ch-btn')).find((x) => x.textContent.trim() === '수요교제'); if (b) b.click(); });
    await sleep(350);

    /* ① 미래 날짜(FUTURE_WED) → 잠김 */
    await setDrowDate(page, FUTURE_WED);
    const fut = await page.evaluate(() => {
      const lock = document.querySelector('.ch-att-lock');
      const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn'));
      const acts = Array.from(document.querySelectorAll('.ch-att-acts .ch-btn'));
      return { cls: lock ? lock.className : '', txt: lock ? lock.textContent.replace(/\s+/g, ' ').trim() : '', btns: btns.length, disabled: btns.filter((b) => b.disabled).length, actsDisabled: acts.length > 0 && acts.every((b) => b.disabled), unlock: !!document.querySelector('#chAttUnlock'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px F1 미래 날짜(' + FUTURE_WED + ' 수요교제): 🔒 잠김 안내(아직 오지 않은 날짜) · 출석 버튼 전부 비활성 · 잠금 풀기 버튼 없음 · 가로 넘침 0',
      fut.cls.indexOf('future') >= 0 && fut.txt.indexOf('아직 오지 않은 날짜') >= 0 && fut.btns > 0 && fut.disabled === fut.btns && fut.actsDisabled && !fut.unlock && fut.over, fut);
    const w0 = await page.evaluate(() => window.__net.filter((x) => x.m !== 'GET').length);
    await page.evaluate(() => { const b = document.querySelector('.ch-tchr-st .ch-btn'); if (b) b.click(); });
    await sleep(200);
    const w1 = await page.evaluate((k) => ({ writes: window.__net.filter((x) => x.m !== 'GET').length, saved: !!((window.__db.church_teacher_att || {})[k]) }), FUTURE_WED);
    ck('390px F2 잠긴 미래 날짜는 눌러도 저장 0', w1.writes === w0 && !w1.saved, w1);
    await shot(page, 'teacher_att_lock_1226_26_390.png');

    /* ② 오늘~10일 안(RECENT_WED) → 잠금 없음 */
    await setDrowDate(page, RECENT_WED);
    const rec = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn'));
      return { lab: document.querySelector('.ch-drow-lab') ? document.querySelector('.ch-drow-lab').textContent : '', lock: !!document.querySelector('.ch-att-lock'), btns: btns.length, disabled: btns.filter((b) => b.disabled).length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px F3 최근 날짜(' + RECENT_WED + ' 수요교제 · 오늘~10일 안): 잠금 없음 · 출석 버튼 활성 · 가로 넘침 0', !rec.lock && rec.btns > 0 && rec.disabled === 0 && rec.over, rec);

    /* ③ 2주 넘게 지난 날(PAST_WED) → 🔒 잠금 풀기 → 활성 → 저장 */
    await setDrowDate(page, PAST_WED);
    const past = await page.evaluate(() => {
      const lock = document.querySelector('.ch-att-lock');
      const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn'));
      const ul = document.querySelector('#chAttUnlock');
      return { cls: lock ? lock.className : '', txt: lock ? lock.textContent.replace(/\s+/g, ' ').trim() : '', btns: btns.length, disabled: btns.filter((b) => b.disabled).length, unlock: ul ? ul.textContent.trim() : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px G1 2주 넘게 지난 날(' + PAST_WED + ' 수요교제): 🔒 잠김 · 출석 버튼 비활성 · 🔒 잠금 풀기 버튼 · 가로 넘침 0',
      past.cls.indexOf('past') >= 0 && past.txt.indexOf('잠겨 있습니다') >= 0 && past.btns > 0 && past.disabled === past.btns && past.unlock.indexOf('잠금 풀기') >= 0 && past.over, past);
    const w2 = await page.evaluate(() => window.__net.filter((x) => x.m !== 'GET').length);
    await page.evaluate(() => { const b = document.querySelector('#chAttUnlock'); if (b) b.click(); });
    await sleep(350);
    const un = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn'));
      return { locked: !!document.querySelector('.ch-att-lock.past'), open: !!document.querySelector('.ch-att-lock.open'), relock: !!document.querySelector('.ch-att-relock'), btns: btns.length, disabled: btns.filter((b) => b.disabled).length };
    });
    ck('390px G2 🔒 잠금 풀기 → 잠금 해제 안내(🔓) · 출석 버튼 활성 · 🔒 다시 잠그기 버튼', !un.locked && un.open && un.relock && un.btns > 0 && un.disabled === 0, un);
    await page.evaluate(() => {
      const c = document.querySelector('.ch-tchr-card[data-tid="te7"]');
      const b = c && Array.from(c.querySelectorAll('.ch-tchr-st .ch-btn')).find((x) => x.textContent.replace(/\s+/g, ' ').trim() === '✅ 참석');
      if (b) b.click();
    });
    await sleep(500);
    const saved = await page.evaluate((k) => { const a = (window.__db.church_teacher_att || {})[k] || {}; return { te7: a.te7 || '', writes: window.__net.filter((x) => x.m !== 'GET').map((x) => x.m + ' ' + x.p) }; }, PAST_WED);
    ck('390px G3 잠금을 푼 뒤 참석 클릭 → 저장됨(church_teacher_att/' + PAST_WED + '.te7 = p)', saved.te7 === 'p' && saved.writes.some((x) => x === 'PUT church_teacher_att/' + PAST_WED + '/te7'), saved);
    await shot(page, 'teacher_att_unlock_1226_26_390.png');
    await page.close();
  }

  /* ================= 기능 모아보기: 내 기능 / 전체 기능 표 ================= */
  {
    const page = await newPage(390, 844, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'teacher');
    await page.waitForFunction(() => !!document.querySelector('.ch-tchr-tabs'), { timeout: 8000 }).catch(() => {});
    await sleep(450);
    const dutyTab = await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('모아보기') >= 0); if (b) b.click(); return !!b; });
    await page.waitForFunction(() => !!document.querySelector('.ch-tchr-dutymode'), { timeout: 5000 }).catch(() => {});
    await sleep(400);
    const mine = await page.evaluate(() => {
      const seg = Array.from(document.querySelectorAll('.ch-tchr-dutymode .ch-btn')).map((b) => b.textContent.replace(/\s+/g, ' ').trim());
      const cards = Array.from(document.querySelectorAll('.ch-duty-card'));
      const up = cards.filter((c) => !c.classList.contains('past')).map((c) => ({ role: c.getAttribute('data-role'), sun: c.getAttribute('data-sun'), dept: c.getAttribute('data-dept'), txt: c.textContent.replace(/\s+/g, ' ').trim() }));
      const past = cards.filter((c) => c.classList.contains('past')).map((c) => c.getAttribute('data-role') + '@' + c.getAttribute('data-sun'));
      return { seg, up, past, bodyTxt: (document.querySelector('.ch-card.tab-teacher') || document.body).innerText, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px H1 모아보기 탭 → 상단 버튼 [👤 내 기능 모아보기 | 📋 전체 기능 모아보기] · 기본 내 기능 · 가로 넘침 0',
      dutyTab && mine.seg.join('|') === '👤 내 기능 모아보기|📋 전체 기능 모아보기' && mine.over, mine.seg);
    const upKeys = mine.up.map((x) => x.role + '@' + x.sun);
    ck('390px H2 내 기능 모아보기: 위하영에게 배정된 항목만 날짜 오름차순 카드(앞으로 ' + mine.up.length + '건: ' + upKeys.slice(0, 3).join(', ') + ' …) · 다른 이름(손탁안·최성영·김로운·정행아)의 기능은 안 나온다',
      mine.up.length >= 2 && mine.up[0].sun <= mine.up[mine.up.length - 1].sun && mine.up.every((x) => x.sun >= TODAY) &&
      mine.bodyTxt.indexOf('최성영') < 0 && mine.bodyTxt.indexOf('손탁안') < 0 && mine.bodyTxt.indexOf('김로운') < 0 && mine.bodyTxt.indexOf('정행아') < 0 &&
      mine.up.some((x) => x.role === '찬율' && x.sun === NEXT_SUN) && mine.up.some((x) => x.role === '암송' && x.sun === NEXT_SUN) && mine.up.some((x) => x.role === '공과' && x.sun === CUR_SUN), mine.up);
    ck('390px H3 지난 내 기능은 따로 구분(🗂 지난 내 기능) · past 카드', mine.past.length >= 1 && mine.bodyTxt.indexOf('지난 내 기능') >= 0, mine.past);
    await shot(page, 'my_duties_1226_26_390.png');
    /* 항목 클릭 → 해당 주일(주일 담당자표)로 이동 */
    await page.evaluate((sun) => {
      const c = Array.from(document.querySelectorAll('.ch-duty-card')).find((x) => x.getAttribute('data-sun') === sun && !x.classList.contains('past'));
      if (c) c.click();
    }, NEXT_SUN);
    await sleep(2100);
    const moved = await page.evaluate((sun) => {
      const lab = document.querySelector('.ch-wkdate') || document.querySelector('.ch-drow-lab');
      const d = new Date(sun + 'T00:00:00Z');
      const want = (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일(일)';
      return { tab: sessionStorage.getItem('church_hub_tab') || '', label: lab ? lab.textContent.trim() : '', want, onSunday: !!document.querySelector('.ch-wk-note') || (document.body.innerText || '').indexOf('주일 교회학교') >= 0 || !!document.querySelector('.ch-wkbar'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    }, NEXT_SUN);
    ck('390px H4 내 기능 카드 클릭 → 그 주일 담당자표(주일 탭)로 이동: 화면 날짜 ' + moved.want + ' · tab=sunday · 가로 넘침 0',
      moved.tab === 'sunday' && moved.label.indexOf(moved.want) >= 0 && moved.onSunday && moved.over, moved);
    await page.close();
  }
  {
    const page = await newPage(390, 844, U_TEACHER);
    await gotoPortal(page);
    await openMenu(page, 'teacher');
    await page.waitForFunction(() => !!document.querySelector('.ch-tchr-tabs'), { timeout: 8000 }).catch(() => {});
    await sleep(450);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('모아보기') >= 0); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('.ch-tchr-dutymode'), { timeout: 5000 }).catch(() => {});
    await sleep(350);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((x) => x.textContent.indexOf('전체') >= 0); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('.ch-duty-tbl'), { timeout: 5000 }).catch(() => {});
    await sleep(400);
    const all = await page.evaluate(() => {
      const heads = Array.from(document.querySelectorAll('.ch-duty-tbl thead th')).map((t) => t.textContent.trim());
      const trs = Array.from(document.querySelectorAll('.ch-duty-tbl tbody tr'));
      const rows = trs.map((tr) => ({ sun: tr.getAttribute('data-sun'), dept: tr.getAttribute('data-dept'), cells: Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim()), mine: tr.classList.contains('mine') }));
      const wrap = document.querySelector('.ch-duty-tblwrap');
      return { heads, rows, scrolled: wrap ? wrap.scrollWidth >= wrap.clientWidth : false, wrapOver: wrap ? (wrap.scrollWidth > wrap.clientWidth) : false, over: document.documentElement.scrollWidth <= innerWidth + 1, mineBtn: !!document.querySelector('.ch-duty-minebtn'), q: !!document.querySelector('.ch-duty-q'), deptBtns: document.querySelectorAll('.ch-duty-dept .ch-btn').length };
    });
    ck('390px I1 전체 기능 모아보기 표 열: 날짜 · 부서 · 공과 이름 · 강사 · 찬율 · 찬양 · 반주 · 손유희 · 암송 · 분반활동 · 사진담당 · 찬양 제목',
      all.heads.join('|') === '날짜|부서|공과 이름|강사|찬율|찬양|반주|손유희|암송|분반활동|사진담당|찬양 제목', all.heads);
    const nextElem = all.rows.find((r) => r.sun === NEXT_SUN && r.dept === 'elem');
    const nextKinder = all.rows.find((r) => r.sun === NEXT_SUN && r.dept === 'kinder');
    ck('390px I2 전체 표: 모든 주일·이름 표시(4행) · 초등부 행(공과 이름·강사 최성영·찬율 위하영·찬양 손탁안·암송 위하영·찬양 제목) · 유치부 행(강사 김로운·손유희 정행아·체조 1) · 내 이름 행 mine 강조',
      all.rows.length === 4 && !!nextElem && nextElem.cells[2].indexOf('안식일의 주인') >= 0 && nextElem.cells[3] === '최성영' && nextElem.cells[4] === '위하영' && nextElem.cells[5] === '손탁안' && nextElem.cells[8] === '위하영' && nextElem.cells[11] === '130장 아름다운 사랑을 나눠요 / 2-11 내가 증거하노니 1' && nextElem.mine === true &&
      !!nextKinder && nextKinder.cells[3] === '김로운' && nextKinder.cells[7] === '정행아' && nextKinder.cells[11] === '체조 1' && nextKinder.mine === false, { nextElem, nextKinder });
    ck('390px I3 표는 .table-scroll 랩 안 가로 스크롤(페이지 가로 넘침 0) · 부서 필터 3버튼 · 검색칸 · 👤 내 기능만 보기 버튼', all.wrapOver && all.over && all.deptBtns === 3 && all.q && all.mineBtn, { wrapOver: all.wrapOver, over: all.over });
    await shot(page, 'all_duties_1226_26_390.png');
    /* 필터: 부서 유치부 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-duty-dept .ch-btn')).find((x) => x.textContent.indexOf('유치부') >= 0); if (b) b.click(); });
    await sleep(350);
    const f1 = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-duty-tbl tbody tr')).map((tr) => tr.getAttribute('data-dept')));
    ck('390px I4 부서 필터(유치부) → 유치부 행만(1행)', f1.length === 1 && f1[0] === 'kinder', f1);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-duty-dept .ch-btn')).find((x) => x.textContent.trim() === '전체'); if (b) b.click(); });
    await sleep(350);
    /* 검색: 손탁안 */
    await page.evaluate(() => { const i = document.querySelector('.ch-duty-q'); if (i) { i.value = '손탁안'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await sleep(300);
    const f2 = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-duty-tbl tbody tr')).map((tr) => tr.getAttribute('data-sun') + '/' + tr.getAttribute('data-dept')));
    ck('390px I5 이름 검색(손탁안) → 손탁안이 담당인 행만(3행)', f2.length === 3 && f2.every((x) => x.endsWith('/elem')), f2);
    await page.evaluate(() => { const i = document.querySelector('.ch-duty-q'); if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await sleep(300);
    /* 전체 표에서 내 기능만 보기 토글 */
    await page.evaluate(() => { const b = document.querySelector('.ch-duty-minebtn'); if (b) b.click(); });
    await sleep(400);
    const f3 = await page.evaluate(() => ({ rows: Array.from(document.querySelectorAll('.ch-duty-tbl tbody tr')).map((tr) => tr.getAttribute('data-sun') + '/' + tr.getAttribute('data-dept')), on: (document.querySelector('.ch-duty-minebtn') || {}).getAttribute ? document.querySelector('.ch-duty-minebtn').getAttribute('aria-pressed') : '', txt: document.querySelector('.ch-duty-minebtn') ? document.querySelector('.ch-duty-minebtn').textContent : '' }));
    ck('390px I6 전체 표에서 👤 내 기능만 보기 토글 → 위하영이 담당인 행만(3행) · 버튼 ✓ 표시(aria-pressed=true)', f3.rows.length === 3 && f3.on === 'true' && f3.txt.indexOf('내 기능만 보기') >= 0, f3);
    /* 두 보기 즉시 전환 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((x) => x.textContent.indexOf('내 기능') >= 0); if (b) b.click(); });
    await sleep(400);
    const back = await page.evaluate(() => ({ cards: document.querySelectorAll('.ch-duty-card').length, tbl: !!document.querySelector('.ch-duty-tbl') }));
    ck('390px I7 전체 기능 → 👤 내 기능 모아보기 버튼으로 즉시 전환(카드 목록 · 표 없음)', back.cards >= 2 && !back.tbl, back);
    await page.close();
  }

  const pass = good.length; const total = good.length + bad.length;
  bad.forEach((b) => console.log('FAIL ' + b.name, JSON.stringify(b.detail)));
  console.log('\n1226-26 브라우저 검증: ' + pass + '/' + total + ' 통과 · 콘솔 에러 ' + errors.length + ' · 실제 firebase 요청 ' + realFirebase);
  if (errors.length) console.log('ERRORS', JSON.stringify(errors.slice(0, 8)));
  await browser.close();
  srv.close();
  process.exit(bad.length === 0 && errors.length === 0 && realFirebase === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
