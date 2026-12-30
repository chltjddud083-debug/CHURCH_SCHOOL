// 1226-22 브라우저 검증 (Chrome 390×844 · 360×640, 로컬 mock DB만 사용 · 운영 DB 쓰기 0)
//  교사모임 교제록 카드 — TOGETHER(동행부) 일정카드 스타일
//  A: 기본 접힘 카드 = 왼쪽 색 띠·● 유치부·D-day·📅 날짜·제목·▾ + 체크리스트 박스만 노출, 수정/삭제·상세는 감춤
//  B: 접힌 상태에서 체크박스 탭 → 체크 저장(완료 수·줄긋기) · 카드는 접힌 그대로(버블링 차단)
//  C: 접힌 상태에서 인라인 항목 추가(+ 항목 추가 Enter) · 인라인 수정(✎ → Enter) · 길게 누르기 → 입력칸 → Esc 취소
//  D: 카드 제목 탭 → 펼침(▴ · 참석 교사·본문·수정/삭제 버튼 노출) → 다시 탭 → 접힘
//  E: 새 기록 모달의 체크리스트 입력칸(#chTfChk)로 새 카드 생성(0/1)
//  · 콘솔 에러 0 · 가로 넘침 0 · 실제 firebase 네트워크 요청 0
//  스크린샷: test/shots/teachers_card_collapsed_1226_22_390.png · teachers_card_expanded_1226_22_390.png
// usage: node test/browser_1226_22.js [rootDir] [outDir]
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

/* 오늘 날짜(KST) 기준 상대 날짜로 D-day 를 결정적으로 만든다 */
const kstToday = () => { const t = new Date(Date.now() + 9 * 3600 * 1000); return t.toISOString().slice(0, 10); };
const addDaysS = (s, n) => { const p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
const TODAY = kstToday();

const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', perms: { elem: 'edit', kinder: 'edit', mid: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit', manual: 'edit', members: 'edit' }, permAdmin: true, createdAt: 1 }
};
const TEACHERS = {
  _init: 1,
  tmx1: { dept: 'elem', grade: '교무', name: '최성영', cids: ['c1'] },
  te3: { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] },
  tk1: { dept: 'kinder', grade: '5세반', name: '김유치', cids: ['c2'] },
  tk2: { dept: 'kinder', grade: '5세반', name: '김로운', cids: ['c2'] }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['tmx1', 'te3'] },
  c2: { cid: 'c2', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk1', 'tk2'] }
};
const FELL = {
  f1: { dept: 'kinder', meetingType: 'wed', date: addDaysS(TODAY, 2), title: '수요 교사모임 교제록', attendees: ['tk1', 'tk2'], content: '나눈 이야기\n기도제목: 아이들 건강', author: '최성영', authorKey: 'u_owner', createdAt: 1767000000000,
    checklist: [{ t: '연간 예산 세우기', d: false }, { t: '심방 진행방식 교제', d: true }] },
  f2: { dept: 'kinder', meetingType: 'sun', date: addDaysS(TODAY, -3), title: '주일 교사모임', attendees: ['tk1'], content: '지난 주일 나눔', author: '김로운', authorKey: 'u_ly', createdAt: 1767000000001,
    checklist: '□ 기도제목 나누기\n☑ 준비물 챙기기' },
  f3: { dept: 'kinder', meetingType: 'wed', date: TODAY, title: '오늘 모임', attendees: [], content: '', author: '최성영', authorKey: 'u_owner', createdAt: 1767000000002,
    checklist: [{ t: '오늘 항목', d: false }] }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {}, church_log: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: FELL,
  church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin' }, church_pending: {}, church_sharefmt: {}, church_manual: {},
  church_manual_cats: {}, church_manual_files_meta: {}, church_manual_files_data: {}, church_manual_links: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__net = [];
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  function getPath(p) { const seg = p.split('/').filter(Boolean); let cur = db; for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; } return cur === undefined ? null : cur; }
  function setPath(p, val) { const seg = p.split('/').filter(Boolean); let cur = db; for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; } if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val; }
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
      if (patch && typeof patch === 'object' && Object.keys(patch).some((k) => k.indexOf('/') >= 0)) Object.keys(patch).forEach((k) => setPath(p + '/' + k, patch[k]));
      else setPath(p, patch);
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
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000,
    env: Object.assign({}, process.env, { TZ: 'Asia/Seoul' }),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { checks: [], errors: [], shots: [], bad: [], realFirebase: 0 };
  const ck = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail: pass ? undefined : detail }); if (!pass) report.bad.push({ name, detail }); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); report.shots.push(p); return p; };
  const watch = (page, tag) => {
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) report.errors.push({ tag, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기' && m !== '교회학교 회계 접근 권한 없음') report.errors.push({ tag, kind: 'pageerror', text: m.slice(0, 300) }); });
  };
  const waitFn = async (page, fn, arg, timeout) => {
    const end = Date.now() + (timeout || 8000);
    while (Date.now() < end) { const v = await page.evaluate(fn, arg).catch(() => null); if (v) return v; await sleep(120); }
    return null;
  };
  const uOwner = JSON.parse(JSON.stringify(USERS.u_owner)); uOwner.key = 'u_owner';
  const seedDeep = (u) => {
    try { localStorage.clear(); } catch (e) {}
    try { localStorage.setItem('ch_push_intro_v3_' + u.key, '1'); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };
  const openTeacher = async (w, h, tag) => {
    const page = await browser.newPage();
    watch(page, tag);
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setUserAgent(UA_CHROME);
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      try {
        const u = req.url();
        if (u.indexOf('.firebaseio.com') >= 0) { report.realFirebase++; req.abort(); return; }   /* 실제 운영 DB 요청은 0 이어야 한다 */
        if (u.indexOf(base) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) req.continue();
        else req.abort();
      } catch (e) {}
    });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {} });
    await page.evaluateOnNewDocument(seedDeep, JSON.parse(JSON.stringify(uOwner)));
    await page.goto(base + '?tab=teacher', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await waitFn(page, () => document.querySelectorAll('.ch-tf-card').length >= 3, null, 8000);
    await sleep(350);
    return page;
  };
  const state = (page) => page.evaluate(() => {
    const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const c1 = document.querySelector('.ch-tf-card[data-fid="f1"]');
    if (!c1) return { missing: true };
    const det = c1.querySelector('.ch-tf-detail');
    const editB = Array.from(c1.querySelectorAll('.ch-tf-detail button')).find((b) => b.textContent.indexOf('수정') >= 0);
    const delB = Array.from(c1.querySelectorAll('.ch-tf-detail button')).find((b) => b.textContent.indexOf('삭제') >= 0);
    const rows = Array.from(c1.querySelectorAll('.ch-tf-chk-row'));
    return {
      cards: document.querySelectorAll('.ch-tf-card').length,
      cls: c1.className, open: c1.classList.contains('open'), collapsed: c1.classList.contains('collapsed'),
      detHidden: det.hidden, detVisible: vis(det), editVisible: vis(editB), delVisible: vis(delB),
      inner: c1.innerText || '',
      chev: c1.querySelector('.ch-tf-chev').textContent,
      dday: (c1.querySelector('.ch-tf-dday') || {}).textContent || '', ddayCls: (c1.querySelector('.ch-tf-dday') || {}).className || '',
      date: (c1.querySelector('.ch-tf-date') || {}).textContent || '', dept: (c1.querySelector('.ch-dep-badge') || {}).textContent || '',
      meet: (c1.querySelector('.ch-tf-meet-badge') || {}).textContent || '',
      chkVisible: vis(c1.querySelector('.ch-tf-chk')), chkCount: (c1.querySelector('.ch-tf-chk-count') || {}).textContent || '',
      rows: rows.map((r) => ({ t: (r.querySelector('.ch-tf-chk-text') || {}).textContent || '', done: r.classList.contains('done'), checked: !!(r.querySelector('.ch-tf-chk-box') || {}).checked, deco: (r.querySelector('.ch-tf-chk-text') ? getComputedStyle(r.querySelector('.ch-tf-chk-text')).textDecorationLine : '') || '' })),
      addVisible: vis(c1.querySelector('.ch-tf-chk-addinp')), addVal: (c1.querySelector('.ch-tf-chk-addinp') || {}).value || '',
      editing: !!c1.querySelector('.ch-tf-chk-inp'),
      atts: (c1.querySelector('.ch-tf-atts') || {}).textContent || '', body: (c1.querySelector('.ch-tf-body') || {}).textContent || '',
      active: (document.activeElement && document.activeElement.className) || '',
      over: document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  const dbF1 = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__db.church_teacher_fellowship.f1)));

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    const page = await openTeacher(w, h, tag);
    const sel = '.ch-tf-card[data-fid="f1"]';

    /* A) 기본 접힘: 동행부 스타일 머리 + 체크리스트만 노출 · 수정/삭제·상세는 감춤 */
    const s0 = await state(page);
    ck(tag + ' A1 기본 접힘 카드: collapsed · detail 숨김 · ▾ · 수정/삭제 버튼 안 보임(innerText에도 없음)',
      !s0.missing && s0.collapsed && s0.detHidden === true && s0.detVisible === false && s0.editVisible === false && s0.delVisible === false && s0.chev === '▾' && s0.inner.indexOf('수정') < 0 && s0.inner.indexOf('삭제') < 0, s0);
    ck(tag + ' A2 머리 1줄: ● 유치부 배지 · 수요 교사모임 · D-day(D-2 초록) · 📅 날짜(요일)',
      s0.dept.indexOf('● 유치부') >= 0 && s0.meet === '수요 교사모임' && s0.dday === 'D-2' && s0.ddayCls.indexOf('up') >= 0 && /^📅 \d{4}-\d{2}-\d{2}\([일월화수목금토]\)$/.test(s0.date), { dept: s0.dept, meet: s0.meet, dday: s0.dday, date: s0.date });
    ck(tag + ' A3 접힌 카드 안 체크리스트 박스: 보임 · ✅ 준비 체크리스트 1/2 · 항목 2개(☑ 항목 줄긋기) · 추가 입력칸 보임',
      s0.chkVisible === true && s0.chkCount === '1/2' && s0.rows.length === 2 && s0.rows[0].t === '연간 예산 세우기' && s0.rows[0].done === false && s0.rows[0].checked === false &&
      s0.rows[1].t === '심방 진행방식 교제' && s0.rows[1].done === true && s0.rows[1].checked === true && s0.rows[1].deco.indexOf('line-through') >= 0 && s0.addVisible === true, s0);
    ck(tag + ' A4 초기 가로 넘침 0', s0.over === true, s0.over);
    if (w === 390) {
      await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f1"]'); try { c.scrollIntoView({ block: 'center' }); } catch (e) {} });
      await sleep(200);
      await shot(page, 'teachers_card_collapsed_1226_22_390.png');
    }

    /* B) 접힌 상태에서 체크박스 토글 — 카드가 저절로 펼쳐지지 않는다(버블링 차단) */
    await page.evaluate(() => document.querySelector('.ch-tf-card[data-fid="f1"] .ch-tf-chk-row[data-idx="0"] .ch-tf-chk-box').click());
    await sleep(350);
    const s1 = await state(page); const d1 = await dbF1(page);
    ck(tag + ' B1 접힌 상태에서 체크박스 탭 → checklist[0].d=true 저장 · 완료 2/2 · 줄긋기 · 카드는 접힌 그대로',
      d1.checklist[0].d === true && s1.chkCount === '2/2' && s1.rows[0].done === true && s1.rows[0].checked === true && s1.rows[0].deco.indexOf('line-through') >= 0 && s1.collapsed && s1.detHidden === true && s1.detVisible === false, { d1, s1 });
    ck(tag + ' B2 체크 저장은 checklist 필드만 최소 쓰기 — 제목·본문·참석자 등 다른 필드 불변',
      d1.title === '수요 교사모임 교제록' && d1.content === '나눈 이야기\n기도제목: 아이들 건강' && JSON.stringify(d1.attendees) === JSON.stringify(['tk1', 'tk2']) && d1.authorKey === 'u_owner' && d1.createdAt === 1767000000000, d1);
    ck(tag + ' B3 저장 후 가로 넘침 0', s1.over === true, s1.over);

    /* C) 접힌 상태에서 인라인 항목 추가 · 인라인 수정 · 길게 누르기 수정 */
    await page.click(sel + ' .ch-tf-chk-addinp');
    await page.type(sel + ' .ch-tf-chk-addinp', '새 항목 추가');
    await page.keyboard.press('Enter');
    await sleep(350);
    const s2 = await state(page); const d2 = await dbF1(page);
    ck(tag + ' C1 접힌 상태에서 + 항목 추가(Enter) → checklist 3개 · 2/3 · 입력칸 비움 · 추가칸에 포커스 유지 · 카드 접힘 유지',
      d2.checklist.length === 3 && d2.checklist[2].t === '새 항목 추가' && d2.checklist[2].d === false && s2.rows.length === 3 && s2.chkCount === '2/3' &&
      s2.addVal === '' && s2.active.indexOf('ch-tf-chk-addinp') >= 0 && s2.collapsed && s2.detVisible === false, { d2, s2 });
    /* ✎ 인라인 수정 */
    await page.click(sel + ' .ch-tf-chk-row[data-idx="2"] .ch-tf-chk-edit');
    await sleep(180);
    const s3 = await state(page);
    const einp = await page.evaluate((sel) => { const i = document.querySelector(sel + ' .ch-tf-chk-row[data-idx="2"] .ch-tf-chk-inp'); return i ? { v: i.value, active: document.activeElement === i } : null; }, sel);
    ck(tag + ' C2 ✎ 를 누르면 그 항목이 인라인 입력칸으로 바뀐다(현재 문구·포커스) · 카드 접힘 유지',
      s3.editing === true && !!einp && einp.v === '새 항목 추가' && einp.active === true && s3.collapsed && s3.detVisible === false, { s3, einp });
    await page.evaluate((sel) => { const i = document.querySelector(sel + ' .ch-tf-chk-row[data-idx="2"] .ch-tf-chk-inp'); i.value = ''; }, sel);
    await page.type(sel + ' .ch-tf-chk-row[data-idx="2"] .ch-tf-chk-inp', '새 항목(수정)');
    await page.keyboard.press('Enter');
    await sleep(350);
    const s4 = await state(page); const d4 = await dbF1(page);
    ck(tag + ' C3 인라인 수정 저장(Enter) → checklist[2].t 교체 · 입력칸 닫힘 · 행 문구 바뀜 · 카드 접힘 유지',
      d4.checklist[2].t === '새 항목(수정)' && d4.checklist.length === 3 && s4.editing === false && s4.rows[2].t === '새 항목(수정)' && s4.collapsed && s4.chkCount === '2/3', { d4, s4 });
    /* 길게 누르기(약 0.5초) → 인라인 입력칸 → Esc 취소 */
    await page.evaluate((sel) => { const r = document.querySelector(sel + ' .ch-tf-chk-row[data-idx="1"]'); r.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })); }, sel);
    await sleep(750);
    const lp = await page.evaluate((sel) => { const i = document.querySelector(sel + ' .ch-tf-chk-row[data-idx="1"] .ch-tf-chk-inp'); return i ? { v: i.value, active: document.activeElement === i } : null; }, sel);
    ck(tag + ' C4 체크리스트 항목을 길게 누르면(약 0.5초) 그 항목이 인라인 입력칸으로 바뀐다', !!lp && lp.v === '심방 진행방식 교제' && lp.active === true && (await state(page)).collapsed, lp);
    await page.keyboard.press('Escape');
    await sleep(220);
    const s5 = await state(page);
    ck(tag + ' C5 Esc 로 수정 취소 → 입력칸 닫힘 · 값 유지 · 카드 접힘 유지', s5.editing === false && s5.rows[1].t === '심방 진행방식 교제' && s5.collapsed, s5);
    ck(tag + ' C6 추가·수정 후 가로 넘침 0', s5.over === true, s5.over);

    /* D) 카드 제목 탭 → 펼침(상세·참석 교사·수정/삭제 버튼) → 다시 탭 → 접힘 */
    await page.click(sel + ' .ch-tf-title');
    await sleep(260);
    const s6 = await state(page);
    ck(tag + ' D1 카드 제목 탭 → 펼침: open · ▴ · detail 보임 · 수정/삭제 버튼 보임 · 참석 교사·본문 보임 · 체크리스트 그대로',
      s6.open === true && s6.collapsed === false && s6.chev === '▴' && s6.detHidden === false && s6.detVisible === true && s6.editVisible === true && s6.delVisible === true &&
      s6.atts.indexOf('김유치') >= 0 && s6.atts.indexOf('김로운') >= 0 && s6.body === '나눈 이야기\n기도제목: 아이들 건강' && s6.chkVisible === true && s6.chkCount === '2/3' && s6.inner.indexOf('수정') >= 0 && s6.inner.indexOf('삭제') >= 0, s6);
    ck(tag + ' D2 펼친 상태 가로 넘침 0', s6.over === true, s6.over);
    if (w === 390) {
      await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f1"]'); try { c.scrollIntoView({ block: 'center' }); } catch (e) {} });
      await sleep(200);
      await shot(page, 'teachers_card_expanded_1226_22_390.png');
    }
    /* 펼친 상태에서도 체크리스트 체크는 카드를 접지 않는다 */
    await page.evaluate(() => document.querySelector('.ch-tf-card[data-fid="f1"] .ch-tf-chk-row[data-idx="2"] .ch-tf-chk-box').click());
    await sleep(300);
    const s6b = await state(page);
    ck(tag + ' D3 펼친 상태에서 체크박스 탭 → 저장되고 펼침 유지(접히지 않음)', s6b.open === true && s6b.chkCount === '3/3' && s6b.rows[2].done === true && s6b.rows[2].checked === true, s6b);
    await page.click(sel + ' .ch-tf-title');
    await sleep(260);
    const s7 = await state(page);
    ck(tag + ' D4 다시 탭 → 접힘: collapsed · detail 숨김 · ▾ · 수정/삭제 다시 감춤', s7.collapsed === true && s7.detHidden === true && s7.detVisible === false && s7.editVisible === false && s7.delVisible === false && s7.chev === '▾', s7);
    ck(tag + ' D5 접힘 후 가로 넘침 0', s7.over === true, s7.over);

    /* E) 새 기록 모달: 체크리스트 입력칸(#chTfChk) → 새 카드 0/1 */
    await page.evaluate(() => { const b = document.getElementById('chTfNew'); if (b) b.click(); });
    await waitFn(page, () => !!document.querySelector('.ch-tf-ov'), null, 3000);
    await sleep(150);
    const hasChk = await page.evaluate(() => !!document.querySelector('.ch-tf-ov #chTfChk'));
    await page.type('.ch-tf-ov #chTfTitle', '모달 체크 기록');
    await page.type('.ch-tf-ov #chTfChk', '모달 체크 항목');
    await page.evaluate(() => { const b = document.getElementById('chTfSave'); if (b) b.click(); });
    await sleep(450);
    const e1 = await page.evaluate(() => {
      const list = window.__db.church_teacher_fellowship; const id = Object.keys(list).find((k) => !['f1', 'f2', 'f3'].includes(k));
      const rec = id ? list[id] : null;
      const card = id ? document.querySelector('.ch-tf-card[data-fid="' + id + '"]') : null;
      return { hasChk: !!document.querySelector('.ch-tf-ov'), id, rec, cards: document.querySelectorAll('.ch-tf-card').length, cnt: card ? (card.querySelector('.ch-tf-chk-count') || {}).textContent || '' : '', collapsed: card ? card.classList.contains('collapsed') : false, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' E1 새 기록 모달에 체크리스트 입력칸 · 저장 → checklist:[{t,d:false}] 저장 · 새 카드 접힘 상태로 0/1 표시',
      hasChk === true && !!e1.rec && JSON.stringify(e1.rec.checklist) === JSON.stringify([{ t: '모달 체크 항목', d: false }]) && e1.cards === 4 && e1.cnt === '0/1' && e1.collapsed === true && e1.over === true, e1);

    /* F) 쓰기 경로 확인 — 체크리스트 필드와 새 기록 저장 외 다른 DB 경로 쓰기 없음 */
    const wr = await page.evaluate(() => (window.__net || []).filter((x) => x.m !== 'GET').map((x) => x.m + ' ' + x.p));
    const badWr = wr.filter((x) => !/PUT church_teacher_fellowship\/f1\/checklist$/.test(x) && !/PUT church_teacher_fellowship\/tf[a-z0-9]+$/.test(x) && !/^POST church_log$/.test(x) && !/^PUT church_users\/u_owner\/lastSeenAt$/.test(x));
    ck(tag + ' F1 쓰기는 f1/checklist 최소 PUT·새 기록 PUT(모달)만 (church_log 이력·lastSeenAt 제외) — 다른 경로 쓰기 0',
      wr.some((x) => /PUT church_teacher_fellowship\/f1\/checklist$/.test(x)) && wr.some((x) => /PUT church_teacher_fellowship\/tf[a-z0-9]+$/.test(x)) && !wr.some((x) => /church_teacher_fellowship\/f1(\/|$)/.test(x) && !/PUT church_teacher_fellowship\/f1\/checklist$/.test(x) && !/^GET /.test(x)) && badWr.length === 0, wr);
    ck(tag + ' F2 가로 넘침 0 (최종)', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), null);
    await page.close();
  }

  ck('운영 Firebase(실제 네트워크) 요청 0건 — 모든 데이터는 로컬 mock DB', report.realFirebase === 0, report.realFirebase);
  ck('콘솔 에러 0 · pageerror 0', report.errors.length === 0, report.errors.slice(0, 5));
  ck('실패 점검 0건', report.bad.length === 0, report.bad.map((b) => b.name));

  const pass = report.checks.filter((c) => c.pass).length;
  const summary = { pass, total: report.checks.length, bad: report.bad, errors: report.errors, realFirebase: report.realFirebase, shots: report.shots };
  fs.writeFileSync(path.join(OUT, 'report_1226_22.json'), JSON.stringify(Object.assign(summary, { checks: report.checks }), null, 2));
  console.log(`\n1226-22 브라우저 검증: ${pass}/${report.checks.length} 통과 · 콘솔 에러 ${report.errors.length} · 실제 firebase 요청 ${report.realFirebase}`);
  report.bad.forEach((b) => console.log('FAIL ' + b.name, JSON.stringify(b.detail).slice(0, 400)));
  await browser.close(); srv.close();
  process.exit(report.bad.length === 0 && report.errors.length === 0 ? 0 : 1);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
