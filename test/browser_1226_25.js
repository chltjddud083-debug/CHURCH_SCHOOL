// 1226-25 브라우저 검증 — 해당 메뉴 수정 권한(featEdit)이 있으면 부관리자와 동일한 권한
//   · 교사모임(teacher): 일반 교사 + teacher:'edit' → 모든 교사(다른 반·다른 부서·담당 반 없음) 출석 활성·저장,
//     남이 쓴 교제록 펼침 → 수정/삭제 버튼 · 수정 저장 시 원작성자(최성영·u_owner·createdAt) 보존,
//     교사 명단 추가·수정·삭제(삭제는 비밀번호 확인창 유지)
//   · 행사관리(event): 태그 설정 버튼·팝업·저장 · 교사 매뉴얼(manual): ⚙ 분류 관리·분류 추가 저장
//   · 회계(elem:'edit'): 부관리자와 같은 [수정 모드] · 보기(view) 권한만 있으면 [보기 전용]
//   · 보기 전용(teacher/event/manual:'view'): 출석 버튼 비활성 · 수정/삭제 버튼 없음 · 태그 설정/분류 관리 없음
//   · 390×844 · 360×640 · 로컬 mock DB만 사용 · 운영 Firebase 요청 0 · 콘솔 에러 0 · 가로 넘침 0
//  스크린샷(기본 outDir=test/shots): teachers_all_att_1226_25_390.png · teachers_other_fellow_edit_1226_25_390.png ·
//     teachers_roster_1226_25_390.png · events_tag_1226_25_390.png · manual_cats_1226_25_390.png · acct_teacher_edit_1226_25_390.png
// usage: node test/browser_1226_25.js [rootDir] [outDir]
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
const TODAY = kstToday();
const YM = (new Date(Date.now() + 9 * 3600 * 1000).toISOString()).slice(0, 7);

/* u_t3: 일반 교사(담당 반 c1 있음) + teacher/event/manual/elem 수정 권한 — 부관리자가 아닌 교사 */
const U_TEACHER_EDIT = { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'class', perms: { elem: 'edit', teacher: 'edit', event: 'edit', manual: 'edit' }, createdAt: 3 };
/* u_nc: 담당 반이 없는 교사 + teacher 수정 권한 */
const U_NOCLASS_EDIT = { key: 'u_nc', name: '김교무', role: 'teacher', dept: '유초등부', uid: 'uidn', tid: 'tmx1', scope: 'class', perms: { teacher: 'edit' }, createdAt: 5 };
/* u_tv: 보기 전용 교사 — teacher/event/manual/elem 모두 view */
const U_VIEW = { key: 'u_tv', name: '손탁안', role: 'teacher', dept: '초등부', uid: 'uidv', tid: 'te7', scope: 'class', perms: { elem: 'view', teacher: 'view', event: 'view', manual: 'view' }, createdAt: 4 };
const U_OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 };

const USERS = { u_t3: U_TEACHER_EDIT, u_nc: U_NOCLASS_EDIT, u_tv: U_VIEW, u_owner: U_OWNER };

const TEACHERS = {
  _init: 1,
  tmx1: { dept: 'elem', grade: '교무', name: '김교무' },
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
/* 남이 쓴 교제록(최성영 작성) — 원작성자 보존 확인용 */
const FELLOW = {
  f1: { dept: 'elem', meetingType: 'wed', date: addDaysS(TODAY, -7), title: '초등 교사 교제', attendees: ['te3'], content: '초등 나눔 본문', author: '최성영', authorKey: 'u_owner', createdAt: 1700000000111 },
  f2: { dept: 'kinder', meetingType: 'sun', date: addDaysS(TODAY, -3), title: '유치 교사 교제', attendees: ['tk1', 'tk2'], content: '유치 나눔 본문', author: '최성영', authorKey: 'u_owner', createdAt: 1700000000222 }
};
const EVENTS = {
  e1: { title: '연말 수련회', tagId: 'elem', start: addDaysS(TODAY, 7), end: addDaysS(TODAY, 9), divs: { elem: 1 }, place: '순천교회', owner: '최성영', note: '메모', updatedAt: 1700000000000 }
};
const BUDGET = {
  state: {
    activeView: 'manage', selectedDept: '유초등부', selectedYearMonth: YM,
    openCategoryIds: [], currentSubCategoryId: null, editingCategoryId: null, editingExpenseId: null,
    voucher: { bank: '', holder: '', account: '', claimant: '' },
    categories: [
      { id: 1001, name: '간식비', budget: 200000, support: 0, reserve: 0, yearMonth: YM },
      { id: 1002, name: '교재비', budget: 300000, support: 20000, reserve: 0, yearMonth: YM }
    ],
    expenses: [
      { id: 4001, categoryId: 1001, date: YM + '-20', desc: '음료', amount: 23000, buyer: '본인', status: 'self', receiptImgs: [], receiptImg: '' }
    ]
  },
  snapshots: [], changeLog: [], restorePw: null, updatedAt: 1000, clientId: 'test', imageTable: {}
};

const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: EVENTS, church_evatt: {}, church_event_tags: {},
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {},
  church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual: {}, church_manual_cats: {}, church_manual_files_meta: {}, church_manual_files_data: {}, church_manual_links: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: FELLOW,
  church_record_elem: {}, church_record_kinder: {}, church_budget_system: BUDGET
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__db = db;
  window.__net = [];
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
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
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기' && m !== '교회학교 회계 접근 권한 없음') errors.push({ size: w + 'x' + h, kind: 'pageerror', text: m.slice(0, 300) }); });
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setRequestInterception(true);
    page.on('request', (req) => { try { const u = req.url(); if (u.indexOf('.firebaseio.com') >= 0) { realFirebase++; req.abort(); return; } if (u.indexOf(base) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) req.continue(); else req.abort(); } catch (e) {} });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {} });
    await page.evaluateOnNewDocument((u) => {
      try {
        if (sessionStorage.getItem('__seeded_1226_25')) return;
        sessionStorage.setItem('__seeded_1226_25', '1');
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
    await sleep(800);
  };
  const openTeacher = async (page, tabLabel) => {
    await openMenu(page, 'teacher');
    await page.waitForFunction(() => !!document.querySelector('.ch-tchr-tabs'), { timeout: 8000 }).catch(() => {});
    await sleep(500);
    if (tabLabel) await page.evaluate((lb) => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf(lb) >= 0); if (b) b.click(); }, tabLabel);
    await sleep(450);
  };
  const clickDeptAll = (page) => page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-dept .ch-btn')).find((x) => x.textContent.trim() === '전체'); if (b) b.click(); return !!b; });
  const shot = async (page, name) => { await page.evaluate(() => { try { window.scrollTo(0, 0); } catch (e) {} }); await sleep(120); const p = path.join(OUT, name); await page.screenshot({ path: p }); return p; };

  /* ================= 390×844 · 360×640: 교사모임 핵심(수정 권한 교사) ================= */
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    const page = await newPage(w, h, U_TEACHER_EDIT);
    await gotoPortal(page);
    await openTeacher(page, '출석체크');
    await page.waitForFunction(() => document.querySelectorAll('.ch-tchr-card[data-tid]').length > 0, { timeout: 8000 }).catch(() => {});
    await clickDeptAll(page); await sleep(450);

    const att = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.ch-tchr-card[data-tid]'));
      const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn'));
      return {
        ids: cards.map((c) => c.getAttribute('data-tid')).sort(),
        btnN: btns.length,
        disabledN: btns.filter((b) => b.disabled).length,
        acts: !!document.querySelector('.ch-att-acts'),
        offBtn: (document.body.innerText || '').indexOf('교사모임 미진행으로 표시') >= 0,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' A1 teacher 수정 권한 일반 교사: 모든 교사 카드 5명(유치부 정행아·김로운 포함)', att.ids.join(',') === 'te3,te7,tk1,tk2,tmx1', att.ids);
    ck(tag + ' A2 모든 교사(다른 반·다른 부서·담당 반 없음) 참석·지각·결석 15버튼 활성 + 전원 참석 + 교사모임 미진행 버튼',
      att.btnN === 15 && att.disabledN === 0 && att.acts && att.offBtn, att);
    ck(tag + ' A3 가로 넘침 0', att.over === true, att.over);

    await page.evaluate(() => { const c = document.querySelector('.ch-tchr-card[data-tid="tk2"]'); const b = c && Array.from(c.querySelectorAll('.ch-tchr-st .ch-btn')).find((x) => x.textContent.replace(/\s+/g, ' ').trim() === '✅ 참석'); if (b) b.click(); });
    await sleep(350);
    await page.evaluate(() => { const c = document.querySelector('.ch-tchr-card[data-tid="te7"]'); const b = c && Array.from(c.querySelectorAll('.ch-tchr-st .ch-btn')).find((x) => x.textContent.replace(/\s+/g, ' ').trim() === '⏰ 지각'); if (b) b.click(); });
    await sleep(350);
    const attDb = await page.evaluate(() => {
      const a = window.__db.church_teacher_att || {}, ab = window.__db.church_teacher_absn || {};
      const has = (m, id, v) => Object.keys(m).some((k) => m[k] && m[k][id] === v);
      return { tk2p: has(a, 'tk2', 'p'), te7l: has(a, 'te7', 'l'), te7a: Object.keys(ab).some((k) => ab[k] && Object.prototype.hasOwnProperty.call(ab[k], 'te7')), writes: window.__net.filter((x) => x.m !== 'GET').map((x) => x.m + ' ' + x.p) };
    });
    ck(tag + ' B1 다른 부서 교사(김로운·tk2) 참석 클릭 → church_teacher_att 저장(PUT)',
      attDb.tk2p && attDb.writes.some((x) => x.indexOf('PUT church_teacher_att/') === 0 && x.endsWith('/tk2')), attDb);
    ck(tag + ' B2 다른 반 교사(손탁안·te7) 지각 클릭 → att l + 불참사유 자리 생성',
      attDb.te7l && attDb.te7a, attDb);

    if (w === 390) await shot(page, 'teachers_all_att_1226_25_390.png');

    /* 교제록: 남이 쓴 글 수정·삭제 + 원작성자 보존 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('교제록') >= 0); if (b) b.click(); });
    await sleep(450);
    await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f2"]'); const s = c && c.querySelector('.ch-tf-sum'); if (s) s.click(); });
    await sleep(200);
    const fell = await page.evaluate(() => {
      const c = document.querySelector('.ch-tf-card[data-fid="f2"]');
      if (!c) return { missing: true, cards: document.querySelectorAll('.ch-tf-card').length };
      const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && r.width > 0 && r.height > 0; };
      const fb = (lb) => Array.from(c.querySelectorAll('.ch-tf-foot button')).find((b) => b.textContent.indexOf(lb) >= 0);
      const eb = fb('수정'), db = fb('삭제');
      return { open: c.classList.contains('open'), eb: !!eb, db: !!db, ebVis: vis(eb), dbVis: vis(db), author: (c.querySelector('.ch-tf-author') || {}).textContent || '', newBtn: !!document.querySelector('#chTfNew'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' C1 남이 쓴 교제록(최성영 작성·유치부) 펼침: 수정·삭제 버튼 보임 · 작성자 최성영 · + 새 기록 있음 · 가로 넘침 0',
      !fell.missing && fell.open && fell.eb && fell.db && fell.ebVis && fell.dbVis && fell.author.indexOf('최성영') >= 0 && fell.newBtn && fell.over, fell);

    if (w === 390) {
      await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f2"]'); try { c.scrollIntoView({ block: 'center' }); } catch (e) {} });
      await sleep(200);
      await page.screenshot({ path: path.join(OUT, 'teachers_other_fellow_edit_1226_25_390.png') });
    }

    await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f2"]'); const b = c && Array.from(c.querySelectorAll('.ch-tf-foot button')).find((x) => x.textContent.indexOf('수정') >= 0); if (b) b.click(); });
    await sleep(450);
    await page.evaluate(() => { const ov = document.querySelector('.ch-tf-ov'); if (!ov) return; ov.querySelector('#chTfTitle').value = '유치 교사 교제(수정) 1226-25'; ov.querySelector('#chTfContent').value = '권한 확장 후 고친 본문'; });
    await page.evaluate(() => { const b = document.querySelector('#chTfSave'); if (b) b.click(); });
    await page.waitForFunction(() => !document.querySelector('.ch-tf-ov'), { timeout: 6000 }).catch(() => {});
    await sleep(450);
    const f2 = await page.evaluate(() => JSON.parse(JSON.stringify((window.__db.church_teacher_fellowship || {}).f2 || null)));
    ck(tag + ' C2 남의 교제록 수정 저장 → 제목·본문 반영 · 원작성자(최성영·u_owner·createdAt) 보존 · updatedBy=위하영',
      !!f2 && f2.title === '유치 교사 교제(수정) 1226-25' && f2.content === '권한 확장 후 고친 본문' && f2.author === '최성영' && f2.authorKey === 'u_owner' && f2.createdAt === 1700000000222 && f2.updatedBy === '위하영' && !!f2.updatedAt, f2);

    /* 교사 현황: 수정 권한 교사는 모든 교사 카드 수정·삭제 · + 교사 추가 · 삭제는 비밀번호 확인창 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('교사 현황') >= 0); if (b) b.click(); });
    await sleep(450);
    await clickDeptAll(page); await sleep(450);
    const ros = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.ch-tchr-item'));
      const hasBtn = (c, lb) => Array.from(c.querySelectorAll('.ch-tchr-acts button')).some((b) => b.textContent.trim() === lb);
      return { n: cards.length, add: Array.from(document.querySelectorAll('button')).some((b) => b.textContent.indexOf('+ 교사 추가') >= 0), editN: cards.filter((c) => hasBtn(c, '수정')).length, delN: cards.filter((c) => hasBtn(c, '삭제')).length, marks: document.querySelectorAll('.ch-admin-mark').length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' D1 교사 현황: 카드 5명 모두 수정·삭제 버튼 + + 교사 추가 · 👑 관리자 표시 없음 · 가로 넘침 0',
      ros.n === 5 && ros.add && ros.editN === 5 && ros.delN === 5 && ros.marks === 0 && ros.over, ros);

    if (w === 390) await shot(page, 'teachers_roster_1226_25_390.png');

    /* 다른 교사(정행아) 수정 저장 */
    await page.evaluate(() => { const c = Array.from(document.querySelectorAll('.ch-tchr-item')).find((x) => x.textContent.indexOf('정행아') >= 0); const b = c && Array.from(c.querySelectorAll('.ch-tchr-acts button')).find((x) => x.textContent.trim() === '수정'); if (b) b.click(); });
    await sleep(350);
    await page.evaluate(() => { const box = document.querySelector('.ch-form'); if (!box) return; const lab = Array.from(box.querySelectorAll('label.ch-flabel')).find((l) => l.textContent.trim() === '이름'); const inp = lab && lab.nextElementSibling; if (inp) inp.value = '정행아B'; });
    await page.evaluate(() => { const box = document.querySelector('.ch-form'); const b = box && Array.from(box.querySelectorAll('button')).find((x) => x.textContent.trim() === '저장'); if (b) b.click(); });
    await sleep(700);
    const tk1 = await page.evaluate(() => JSON.parse(JSON.stringify((window.__db.church_teachers || {}).tk1 || null)));
    ck(tag + ' D2 남의 교사 정보 수정 저장 → church_teachers.tk1 이름 변경·updatedBy=위하영',
      !!tk1 && tk1.name === '정행아B' && tk1.updatedBy === '위하영', tk1);

    /* 교사 삭제 → 비밀번호 확인창 유지(취소하면 삭제 안 됨) */
    await page.evaluate(() => { const c = Array.from(document.querySelectorAll('.ch-tchr-item')).find((x) => x.textContent.indexOf('정행아B') >= 0); const b = c && Array.from(c.querySelectorAll('.ch-tchr-acts button')).find((x) => x.textContent.trim() === '삭제'); if (b) b.click(); });
    await sleep(400);
    const pw = await page.evaluate(() => { const ov = document.getElementById('chPwOverlay'); return { exists: !!ov, title: ov ? (ov.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) : '' }; });
    ck(tag + ' D3 교사 삭제 클릭 → 본인 비밀번호 확인창(#chPwOverlay) 열림 (수정 권한 교사도 비밀번호 확인)',
      pw.exists && pw.title.indexOf('교사 삭제') >= 0, pw);
    await page.evaluate(() => { const ov = document.getElementById('chPwOverlay'); const b = ov && Array.from(ov.querySelectorAll('button')).find((x) => x.textContent.trim() === '취소'); if (b) b.click(); });
    await sleep(300);
    const still = await page.evaluate(() => { const t = (window.__db.church_teachers || {}).tk1 || {}; return { deleted: !!t.deletedAt, name: t.name }; });
    ck(tag + ' D4 비밀번호 확인 취소 → 삭제되지 않음(deletedAt 없음)', !still.deleted && still.name === '정행아B', still);

    await page.close();
  }

  /* ================= 390×844: 담당 반 없는 교사 + teacher 수정 권한 ================= */
  {
    const page = await newPage(390, 844, U_NOCLASS_EDIT);
    await gotoPortal(page);
    await openTeacher(page, '출석체크');
    await page.waitForFunction(() => document.querySelectorAll('.ch-tchr-card[data-tid]').length > 0, { timeout: 8000 }).catch(() => {});
    await sleep(300);
    const s = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.ch-tchr-card[data-tid]'));
      const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn'));
      return { ids: cards.map((c) => c.getAttribute('data-tid')).sort(), btnN: btns.length, disabledN: btns.filter((b) => b.disabled).length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px E1 담당 반 없는 teacher 수정 권한: 부서 필터 없이 전체 5명 카드 · 15버튼 활성 · 가로 넘침 0',
      s.ids.join(',') === 'te3,te7,tk1,tk2,tmx1' && s.btnN === 15 && s.disabledN === 0 && s.over, s);
    await page.evaluate(() => { const c = document.querySelector('.ch-tchr-card[data-tid="tk1"]'); const b = c && Array.from(c.querySelectorAll('.ch-tchr-st .ch-btn')).find((x) => x.textContent.replace(/\s+/g, ' ').trim() === '✅ 참석'); if (b) b.click(); });
    await sleep(350);
    const okDb = await page.evaluate(() => Object.keys(window.__db.church_teacher_att || {}).some((k) => (window.__db.church_teacher_att[k] || {}).tk1 === 'p'));
    ck('390px E2 담당 반 없는 교사도 다른 부서 교사(정행아·tk1) 출석 체크 저장', okDb, await page.evaluate(() => window.__db.church_teacher_att));
    await page.close();
  }

  /* ================= 390×844: 행사관리(태그 설정) · 교사 매뉴얼(분류 관리) · 회계(수정 모드) ================= */
  {
    /* 행사관리: event 수정 권한 교사 */
    const page = await newPage(390, 844, U_TEACHER_EDIT);
    await gotoPortal(page);
    await openMenu(page, 'event');
    await page.waitForFunction(() => !!document.querySelector('.ch-ev-legend') || !!document.querySelector('#chEvTagSettings'), { timeout: 8000 }).catch(() => {});
    await sleep(400);
    const ev = await page.evaluate(() => {
      const tb = document.querySelector('#chEvTagSettings');
      return { tag: !!tb, title: tb ? (tb.title || '') : '', add: !!document.querySelector('#chEvAdd'), lock: !!document.querySelector('#chEvLock'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px F1 event 수정 권한 일반 교사: 🏷️ 태그 설정 버튼 · + 추가 있음 · 제목에 (관리자) 없음 · 가로 넘침 0',
      ev.tag && ev.title.indexOf('관리자') < 0 && ev.add && !ev.lock && ev.over, ev);
    await page.evaluate(() => { const b = document.querySelector('#chEvTagSettings'); if (b) b.click(); });
    await page.waitForFunction(() => document.querySelectorAll('.ch-ev-tagset-row').length >= 3, { timeout: 5000 }).catch(() => {});
    await sleep(250);
    const tagOpen = await page.evaluate(() => ({ rows: document.querySelectorAll('.ch-ev-tagset-row').length, add: Array.from(document.querySelectorAll('.ch-ev-formov button')).some((b) => b.textContent.indexOf('+ 태그 추가') >= 0), over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck('390px F2 태그 설정 팝업: 기본 태그 3행 + + 태그 추가 · 가로 넘침 0', tagOpen.rows === 3 && tagOpen.add && tagOpen.over, tagOpen);
    await shot(page, 'events_tag_1226_25_390.png');
    await page.evaluate(() => { const ov = document.querySelector('.ch-ev-formov'); const b = Array.from(ov.querySelectorAll('button')).find((x) => x.textContent.indexOf('+ 태그 추가') >= 0); if (b) b.click(); });
    await sleep(200);
    await page.evaluate(() => { const rows = document.querySelectorAll('.ch-ev-tagset-row'); const row = rows[rows.length - 1]; const inp = row.querySelector('input.ch-input'); if (inp) inp.value = '캠프'; });
    await page.evaluate(() => { const ov = document.querySelector('.ch-ev-formov'); const b = Array.from(ov.querySelectorAll('button')).find((x) => x.textContent.trim() === '저장'); if (b) b.click(); });
    await page.waitForFunction(() => !document.querySelector('.ch-ev-formov'), { timeout: 5000 }).catch(() => {});
    await sleep(350);
    const tagSaved = await page.evaluate(() => Object.values(window.__db.church_event_tags || {}).some((t) => t && t.label === '캠프'));
    ck('390px F3 event 수정 권한 교사가 새 태그 「캠프」 추가 저장 → church_event_tags 저장', tagSaved, await page.evaluate(() => window.__db.church_event_tags));
    await page.close();
  }
  {
    /* 교사 매뉴얼: manual 수정 권한 교사 */
    const page = await newPage(390, 844, U_TEACHER_EDIT);
    await gotoPortal(page);
    await openMenu(page, 'manual');
    await page.waitForFunction(() => !!document.querySelector('.ch-manual'), { timeout: 8000 }).catch(() => {});
    await sleep(600);
    const man = await page.evaluate(() => {
      const cm = document.querySelector('#chManualCatAdmin');
      return { catBtn: !!cm, mark: cm ? !!cm.querySelector('.ch-admin-mark') : null, add: !!document.querySelector('#chManualAdd'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px G1 manual 수정 권한 일반 교사: ⚙ 분류 버튼(+ 추가) · 👑 관리자 표시 없음 · 가로 넘침 0', man.catBtn && man.mark === false && man.add && man.over, man);
    await page.evaluate(() => { const b = document.querySelector('#chManualCatAdmin'); if (b) b.click(); });
    await sleep(250);
    const catOpen = await page.evaluate(() => ({ rows: document.querySelectorAll('.ch-manual-catadmin .ch-cat-row').length, del: document.querySelectorAll('.ch-cat-del').length, marks: document.querySelectorAll('.ch-manual-catadmin .ch-admin-mark').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck('390px G2 분류 관리 열림: 분류 행 5개 + 삭제 버튼 · 👑 없음 · 가로 넘침 0', catOpen.rows === 5 && catOpen.del === 5 && catOpen.marks === 0 && catOpen.over, catOpen);
    await page.evaluate(() => { const inp = document.querySelector('.ch-cat-new'); if (inp) inp.value = '찬양팀'; const b = document.querySelector('.ch-cat-add'); if (b) b.click(); });
    await sleep(600);
    const catSaved = await page.evaluate(() => ({ saved: Object.values(window.__db.church_manual_cats || {}).some((c) => c && c.name === '찬양팀'), chip: Array.from(document.querySelectorAll('.ch-manual-cat')).some((c) => c.textContent.trim() === '찬양팀') }));
    ck('390px G3 manual 수정 권한 교사가 분류 「찬양팀」 추가 저장 → church_manual_cats 저장 + 칩 표시', catSaved.saved && catSaved.chip, catSaved);
    await shot(page, 'manual_cats_1226_25_390.png');
    await page.close();
  }
  {
    /* 회계: elem 수정 권한 교사 = 부관리자와 동일 [수정 모드] */
    const page = await newPage(390, 844, U_TEACHER_EDIT);
    await gotoPortal(page);
    await openMenu(page, 'acct');
    await page.waitForFunction(() => !!document.getElementById('modeBadge') && document.querySelectorAll('#categoryCardsContainer .category-card').length > 0, { timeout: 12000 }).catch(() => {});
    await sleep(500);
    const acct = await page.evaluate(() => ({ badge: (document.getElementById('modeBadge') || {}).textContent || '', viewer: document.body.classList.contains('viewer-mode'), cards: document.querySelectorAll('#categoryCardsContainer .category-card').length, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck('390px H1 회계: elem 수정 권한 일반 교사는 [수정 모드] (viewer-mode 아님) · 가로 넘침 0', acct.badge.indexOf('[수정 모드]') >= 0 && !acct.viewer && acct.cards >= 2 && acct.over, acct);
    await shot(page, 'acct_teacher_edit_1226_25_390.png');
    await page.close();
  }
  {
    /* 회계: elem 보기 권한만 있는 교사는 [보기 전용] */
    const page = await newPage(390, 844, U_VIEW);
    await gotoPortal(page);
    await openMenu(page, 'acct');
    await page.waitForFunction(() => !!document.getElementById('modeBadge'), { timeout: 12000 }).catch(() => {});
    await sleep(600);
    const acct = await page.evaluate(() => ({ badge: (document.getElementById('modeBadge') || {}).textContent || '', viewer: document.body.classList.contains('viewer-mode') }));
    ck('390px H2 회계: elem 보기 권한만 있으면 [보기 전용] · viewer-mode', acct.badge.indexOf('[보기 전용]') >= 0 && acct.viewer, acct);
    await page.close();
  }

  /* ================= 390×844: 보기 전용(수정 권한 없음) — 읽기 전용 철저 차단 ================= */
  {
    const page = await newPage(390, 844, U_VIEW);
    await gotoPortal(page);
    /* 교사모임 출석체크 */
    await openTeacher(page, '출석체크');
    await page.waitForFunction(() => document.querySelectorAll('.ch-tchr-card[data-tid]').length > 0, { timeout: 8000 }).catch(() => {});
    await clickDeptAll(page); await sleep(450);
    const att = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('.ch-tchr-st .ch-btn'));
      return { btnN: btns.length, disabledN: btns.filter((b) => b.disabled).length, acts: !!document.querySelector('.ch-att-acts'), off: (document.body.innerText || '').indexOf('교사모임 미진행으로 표시') >= 0, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck('390px V1 보기 전용: 모든 교사 출석 버튼 비활성 · 전원 참석/미진행 버튼 없음 · 가로 넘침 0',
      att.btnN > 0 && att.disabledN === att.btnN && !att.acts && !att.off && att.over, att);
    await page.evaluate(() => { const b = document.querySelectorAll('.ch-tchr-st .ch-btn')[0]; if (b) b.click(); });
    await sleep(250);
    const attDb = await page.evaluate(() => Object.keys(window.__db.church_teacher_att || {}).length);
    ck('390px V2 보기 전용: 비활성 출석 버튼 클릭해도 저장 0', attDb === 0, attDb);
    /* 교제록 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('교제록') >= 0); if (b) b.click(); });
    await sleep(450);
    await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f2"]'); const s = c && c.querySelector('.ch-tf-sum'); if (s) s.click(); });
    await sleep(200);
    const fell = await page.evaluate(() => {
      const c = document.querySelector('.ch-tf-card[data-fid="f2"]');
      const fb = (lb) => c ? Array.from(c.querySelectorAll('button')).some((b) => b.textContent.indexOf(lb) >= 0) : null;
      return { open: c ? c.classList.contains('open') : null, newBtn: !!document.querySelector('#chTfNew'), edit: fb('수정'), del: fb('삭제') };
    });
    ck('390px V3 보기 전용: + 새 기록 없음 · 교제록 펼쳐도 수정/삭제 버튼 없음', fell.open && !fell.newBtn && fell.edit === false && fell.del === false, fell);
    /* 교사 현황 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('교사 현황') >= 0); if (b) b.click(); });
    await sleep(450);
    await clickDeptAll(page); await sleep(450);
    const ros = await page.evaluate(() => {
      const acts = Array.from(document.querySelectorAll('.ch-tchr-acts button')).map((b) => b.textContent.trim());
      return { add: Array.from(document.querySelectorAll('button')).some((b) => b.textContent.indexOf('+ 교사 추가') >= 0), selfN: document.querySelectorAll('#chTchrSelfEdit').length, acts, marks: document.querySelectorAll('.ch-admin-mark').length };
    });
    ck('390px V4 보기 전용: + 교사 추가 없음 · 다른 교사 수정/삭제 없음(본인 인적사항 1개만) · 👑 없음',
      !ros.add && ros.selfN === 1 && ros.acts.length === 1 && ros.acts[0].indexOf('수정') >= 0 && ros.marks === 0, ros);
    await page.close();
  }
  {
    /* 보기 전용: 행사관리 태그 설정 없음 · 매뉴얼 분류 관리 없음 */
    const page = await newPage(390, 844, U_VIEW);
    await gotoPortal(page);
    await openMenu(page, 'event');
    await page.waitForFunction(() => !!document.querySelector('.ch-ev-legend'), { timeout: 8000 }).catch(() => {});
    await sleep(350);
    const ev = await page.evaluate(() => ({ tag: !!document.querySelector('#chEvTagSettings'), add: !!document.querySelector('#chEvAdd'), lock: !!document.querySelector('#chEvLock') }));
    ck('390px V5 보기 전용 행사관리: 태그 설정·+ 추가 없음 · 🔒 수정 버튼', !ev.tag && !ev.add && ev.lock, ev);
    /* 서브탭(드로어) 없이 매뉴얼로: ← 메뉴로 돌아가지 않고 location 직접 이동하지 않음 → 새로portal 부터 열기 */
    await page.close();

    const page2 = await newPage(390, 844, U_VIEW);
    await gotoPortal(page2);
    await openMenu(page2, 'manual');
    await page2.waitForFunction(() => !!document.querySelector('.ch-manual'), { timeout: 8000 }).catch(() => {});
    await sleep(500);
    const man = await page2.evaluate(() => ({ catBtn: !!document.querySelector('#chManualCatAdmin'), add: !!document.querySelector('#chManualAdd'), edit: !!document.querySelector('.ch-mitem-edit'), del: !!document.querySelector('.ch-mitem-del') }));
    ck('390px V6 보기 전용 매뉴얼: ⚙ 분류·+ 추가·수정/삭제 버튼 없음', !man.catBtn && !man.add && !man.edit && !man.del, man);
    await page2.close();
  }

  const pass = good.length; const total = good.length + bad.length;
  bad.forEach((b) => console.log('FAIL ' + b.name, JSON.stringify(b.detail)));
  console.log('\n1226-25 브라우저 검증: ' + pass + '/' + total + ' 통과 · 콘솔 에러 ' + errors.length + ' · 실제 firebase 요청 ' + realFirebase);
  if (errors.length) console.log('ERRORS', JSON.stringify(errors.slice(0, 8)));
  await browser.close();
  srv.close();
  process.exit(bad.length === 0 && errors.length === 0 && realFirebase === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
