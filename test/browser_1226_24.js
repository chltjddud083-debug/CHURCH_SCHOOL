// 1226-24 브라우저 검증 (Chrome 390×844 · 360×640, 로컬 mock DB만 사용 · 운영 DB 쓰기 0)
//  행사카드 접힘 화살표(▾/▴)를 오른쪽 세로 컬럼 → 상단 메타 줄 오른쪽 끝으로 이동(1226-23 회귀 + 레이아웃 검증)
//  L: 화살표가 .ch-ev-sum-top 안 마지막 자식 · y좌표가 체크리스트 박스 상단보다 위 · 오른쪽 끝 고정 · .ch-ev-sum 자식은 .ch-ev-sum-main 하나뿐
//  L: 체크리스트 박스가 카드 안쪽 가로폭을 꽉 채움(오른쪽 여백 = .ch-ev-sum padding-right 뿐 · 이전 18px 화살표 컬럼 없음)
//  A~F: 1226-23 검증 그대로 — 기본 접힘·체크 저장(버블링 차단·최소 PUT)·인라인 추가/수정/삭제·펼침/접힘·교제록 원복
//  · 콘솔 에러 0 · 가로 넘침 0 · 실제 firebase 네트워크 요청 0
//  스크린샷: test/shots/events_card_arrow_top_1226_24_390.png · events_card_arrow_top_expanded_1226_24_390.png
// usage: node test/browser_1226_24.js [rootDir] [outDir]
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
const EVENTS = {
  e1: { title: '연말 수련회', tagId: 'elem', start: addDaysS(TODAY, 7), end: addDaysS(TODAY, 9), divs: { elem: 1 }, place: '순천교회', owner: '최성영', note: '메모 첫째 줄\n둘째 줄', updatedAt: 1767000000000,
    checklist: [{ t: '버스 예약', d: false }, { t: '간식 준비', d: true }] },
  e2: { title: '성탄 예배', tagId: 'elem', start: addDaysS(TODAY, 5), divs: { elem: 1 }, checklist: '□ 성탄 장식\n☑ 찬양 준비' },
  e3: { title: '지난 솔밭제', tagId: 'elem', start: addDaysS(TODAY, -6), end: addDaysS(TODAY, -4), divs: { elem: 1 }, place: '솔밭' }
};
const FELL = {
  f1: { dept: 'kinder', meetingType: 'wed', date: addDaysS(TODAY, 2), title: '수요 교사모임 교제', attendees: ['tk1', 'tk2'], content: '나눈 이야기', author: '최성영', authorKey: 'u_owner', createdAt: 1767000000001 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: EVENTS, church_evatt: {}, church_event_tags: {}, church_log: {},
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
  const openPage = async (w, h, tag, url, readyFn) => {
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
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await waitFn(page, readyFn, null, 8000);
    await sleep(350);
    return page;
  };
  const state = (page) => page.evaluate(() => {
    const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const c1 = document.querySelector('.ch-ev-card[data-event-id="e1"]');
    if (!c1) return { missing: true };
    const det = c1.querySelector('.ch-ev-detail');
    const editB = Array.from(c1.querySelectorAll('.ch-ev-detail button')).find((b) => b.textContent.indexOf('수정') >= 0);
    const delB = Array.from(c1.querySelectorAll('.ch-ev-detail button')).find((b) => b.textContent.indexOf('삭제') >= 0);
    const copyB = Array.from(c1.querySelectorAll('.ch-ev-detail button')).find((b) => b.textContent.indexOf('복사') >= 0);
    const rows = Array.from(c1.querySelectorAll('.ch-ev-detail .ch-ev-chk-row'));
    const sumChk = c1.querySelector('.ch-ev-sum .ch-ev-chk-sum');
    const detChk = c1.querySelector('.ch-ev-detail .ch-ev-chk');
    return {
      cards: document.querySelectorAll('.ch-ev-card').length,
      cls: c1.className, open: c1.classList.contains('open'), collapsed: c1.classList.contains('collapsed'),
      detHidden: det.hidden, detVisible: vis(det), editVisible: vis(editB), delVisible: vis(delB), copyVisible: vis(copyB),
      inner: c1.innerText || '', detailTxt: det.innerText || '',
      chev: c1.querySelector('.ch-ev-chev').textContent,
      dday: (c1.querySelector('.ch-ev-dday') || {}).textContent || '', ddayCls: (c1.querySelector('.ch-ev-dday') || {}).className || '',
      date: (c1.querySelector('.ch-ev-card-date') || {}).textContent || '', badge: (c1.querySelector('.ch-ev-card-badge') || {}).textContent || '',
      title: (c1.querySelector('.ch-ev-title') || {}).textContent || '',
      /* 1226-27 TOGETHER 패턴: 접힘 = 요약(.ch-ev-chk-sum) 글자만 · 펼침 상세 = 작성 박스(.ch-ev-chk) */
      sumVisible: vis(sumChk), sumInteractive: sumChk ? sumChk.querySelectorAll('input,button,select,textarea').length : -1,
      sumHead: (c1.querySelector('.ch-ev-chk-sum-head') || {}).textContent || '',
      sumItems: Array.from(c1.querySelectorAll('.ch-ev-chk-sum-item')).map((x) => x.textContent),
      chkVisible: vis(detChk), chkCount: (detChk && detChk.querySelector('.ch-ev-chk-count') ? detChk.querySelector('.ch-ev-chk-count') : {}).textContent || '',
      rows: rows.map((r) => ({ t: (r.querySelector('.ch-ev-chk-text') || {}).textContent || '', done: r.classList.contains('done'), checked: !!(r.querySelector('.ch-ev-chk-box') || {}).checked })),
      addVisible: vis(c1.querySelector('.ch-ev-detail .ch-ev-chk-addinp')), addVal: (c1.querySelector('.ch-ev-detail .ch-ev-chk-addinp') || {}).value || '',
      editing: !!c1.querySelector('.ch-ev-chk-inp'),
      note: (c1.querySelector('.ch-ev-note') || {}).textContent || '',
      active: (document.activeElement && document.activeElement.className) || '',
      over: document.documentElement.scrollWidth <= innerWidth + 1,
      /* 1226-24: 화살표 상단 이동·요약 체크리스트 가로 꽉 참 레이아웃 측정 (1226-27: 요약 .ch-ev-chk-sum 기준) */
      lay: (function () {
        const sum = c1.querySelector('.ch-ev-sum'), topRow = c1.querySelector('.ch-ev-sum-top'), meta = c1.querySelector('.ch-ev-sum-meta');
        const chev = c1.querySelector('.ch-ev-chev'), chk = c1.querySelector('.ch-ev-chk-sum'), sm = c1.querySelector('.ch-ev-sum-main');
        if (!sum || !topRow || !meta || !chev || !chk || !sm) return null;
        const cr = c1.getBoundingClientRect(), sr = sum.getBoundingClientRect(), tr = topRow.getBoundingClientRect(), mr = meta.getBoundingClientRect();
        const vr = chev.getBoundingClientRect(), kr = chk.getBoundingClientRect();
        return {
          chevInTop: chev.parentNode === topRow, chevLast: topRow.lastElementChild === chev, topChildren: topRow.children.length,
          sumChildren: sum.children.length, sumChildCls: (sum.children[0] || {}).className || '', chevParentIsSum: chev.parentNode === sum,
          chkParentIsSm: chk.parentNode === sm, chkPrevCls: (chk.previousElementSibling || {}).className || '',
          chevTopMinusChkTop: Math.round(vr.top - kr.top), chevTopMinusSumTop: Math.round(vr.top - sr.top), chevBottomVsChkTop: Math.round(vr.bottom - kr.top),
          chevRightGap: Math.round(sr.right - vr.right), cardRightGap: Math.round(cr.right - vr.right),
          chevCenterFromRight: Math.round(cr.right - (vr.left + vr.width / 2)), cardWidth: Math.round(cr.width),
          chevLeftMinusMetaRight: Math.round(vr.left - mr.right), chevVsMetaTop: Math.round(vr.top - mr.top),
          chkLeftGap: Math.round(kr.left - cr.left), chkRightGap: Math.round(cr.right - kr.right), chkWidth: Math.round(kr.width), cardInnerW: Math.round(cr.width - 4 - 1 - 12 - 11),
          sumInnerW: Math.round(sr.width - 12 - 11), chkTopMinusTitleBottom: Math.round(kr.top - (c1.querySelector('.ch-ev-title') || kr).getBoundingClientRect().bottom),
          sumChildCount: sum.querySelectorAll(':scope > *').length, chevSiblingOfChk: !!c1.querySelector('.ch-ev-chk-sum ~ .ch-ev-chev')
        };
      })()
    };
  });
  const dbE1 = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__db.church_events.e1)));

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    const page = await openPage(w, h, tag, base + '?tab=events&div=elem', () => document.querySelectorAll('.ch-ev-card').length >= 3);
    const sel = '.ch-ev-card[data-event-id="e1"]';

    /* A) 기본 접힘(1226-27 TOGETHER 패턴): 요약 체크리스트 글자만 · 상세·작성칸·수정/삭제는 감춤 */
    const s0 = await state(page);
    ck(tag + ' A1 기본 접힘 카드: collapsed · detail 숨김 · ▾ · 수정/삭제/복사 버튼 안 보임(innerText 에도 없음) · 메모 감춤',
      !s0.missing && s0.collapsed && s0.detHidden === true && s0.detVisible === false && s0.editVisible === false && s0.delVisible === false && s0.copyVisible === false &&
      s0.chev === '▾' && s0.inner.indexOf('수정') < 0 && s0.inner.indexOf('삭제') < 0 && s0.inner.indexOf('메모 첫째 줄') < 0, s0);
    ck(tag + ' A2 머리 1줄: ● 초등부 배지 · D-day(D-7 초록) · 📅 날짜 범위 · 굵은 제목',
      s0.badge === '● 초등부' && s0.dday === 'D-7' && s0.ddayCls.indexOf('up') >= 0 && /^📅 \d{1,2}\/\d{1,2}\([일월화수목금토]\) ~ \d{1,2}\/\d{1,2}\([일월화수목금토]\) \(3일간\)$/.test(s0.date) && s0.title === '연말 수련회',
      { badge: s0.badge, dday: s0.dday, date: s0.date, title: s0.title });
    ck(tag + ' A3 접힌 카드엔 요약 체크리스트만(TOGETHER 동일): ✅ 준비 체크리스트 1/2 + ☐ 버스 예약 · ☑ 간식 준비 글자만 · 입력칸·✎·✕·진행막대·체크박스 없음 · 교제록 연동 없음',
      s0.sumVisible === true && s0.sumHead === '✅ 준비 체크리스트 1/2' && s0.sumItems.length === 2 && s0.sumItems[0] === '☐ 버스 예약' && s0.sumItems[1] === '☑ 간식 준비' &&
      s0.sumInteractive === 0 && s0.chkVisible === false && s0.addVisible === false && s0.inner.indexOf('교제록') < 0, s0);
    ck(tag + ' A4 초기 가로 넘침 0', s0.over === true, s0.over);
    ck(tag + ' A5 카드 3개(e1·e2·e3) · e2 문자열 체크리스트 요약 1/2 · e3 지난 일정(D+4 회색)', await page.evaluate(() => {
      const c2 = document.querySelector('.ch-ev-card[data-event-id="e2"]'), c3 = document.querySelector('.ch-ev-card[data-event-id="e3"]');
      return document.querySelectorAll('.ch-ev-card').length === 3 && !!c2 && !!c3 &&
        (c2.querySelector('.ch-ev-chk-sum-head') || {}).textContent === '✅ 준비 체크리스트 1/2' && (c2.querySelector('.ch-ev-dday') || {}).textContent === 'D-5' &&
        (c3.querySelector('.ch-ev-dday') || {}).className.indexOf('past') >= 0 && /^D\+/.test((c3.querySelector('.ch-ev-dday') || {}).textContent || '') && c3.className.indexOf('is-past') >= 0 && !c3.querySelector('.ch-ev-sum .ch-ev-chk-sum');
    }), null);
    ck(tag + ' L1 화살표가 상단 메타 줄(.ch-ev-sum-top) 안 마지막 자식 · .ch-ev-sum 자식은 .ch-ev-sum-main 하나뿐(예전 오른쪽 화살표 컬럼 없음)',
      !!s0.lay && s0.lay.chevInTop === true && s0.lay.chevLast === true && s0.lay.topChildren === 2 && s0.lay.sumChildren === 1 && s0.lay.sumChildCls === 'ch-ev-sum-main' && s0.lay.chevParentIsSum === false && s0.lay.sumChildCount === 1, s0.lay);
    ck(tag + ' L2 화살표 y좌표가 체크리스트 요약 박스 상단보다 위(상단 줄) · 메타 줄과 같은 높이 · 메타와 겹치지 않음',
      !!s0.lay && s0.lay.chevTopMinusChkTop < -20 && s0.lay.chevBottomVsChkTop <= 0 && s0.lay.chevTopMinusSumTop <= 14 && s0.lay.chevTopMinusSumTop >= 8 && s0.lay.chevVsMetaTop === 0 && s0.lay.chevLeftMinusMetaRight >= 0, s0.lay);
    ck(tag + ' L3 화살표가 카드 오른쪽 끝(오른쪽 padding 11px 안쪽) · 오른쪽 절반에 위치',
      !!s0.lay && s0.lay.chevRightGap >= 11 && s0.lay.chevRightGap <= 12 && s0.lay.cardRightGap >= 12 && s0.lay.cardRightGap <= 17 && s0.lay.chevCenterFromRight < s0.lay.cardWidth / 2, s0.lay);
    ck(tag + ' L4 체크리스트 요약 박스가 카드 안쪽 가로폭을 꽉 채움(오른쪽 여백 최소 · 이전 18px 화살표 컬럼 제거)',
      !!s0.lay && s0.lay.chkParentIsSm === true && s0.lay.chkPrevCls === 'ch-ev-title' && s0.lay.chevSiblingOfChk === false && s0.lay.chkWidth >= s0.lay.cardWidth - 60 && s0.lay.chkRightGap <= 30 && s0.lay.chkTopMinusTitleBottom >= 4, s0.lay);
    /* 1226-27: 체크리스트 작성·체크·수정·삭제는 카드를 펼쳤을 때만 — 먼저 펼친다 */
    await page.click(sel + ' .ch-ev-title');
    await sleep(320);
    const s0o = await state(page);
    ck(tag + ' A6 카드를 펼치면 상세 안에 체크리스트 작성 박스가 보인다(✅ 제목·1/2·진행 막대·체크박스 2개·추가 입력칸·＋ 버튼) · 접힘 요약은 CSS 로 숨김',
      s0o.open === true && s0o.chkVisible === true && s0o.chkCount === '1/2' && s0o.rows.length === 2 && s0o.addVisible === true && s0o.sumVisible === false, { open: s0o.open, chkVisible: s0o.chkVisible, chkCount: s0o.chkCount, addVisible: s0o.addVisible, sumVisible: s0o.sumVisible });

    /* B) 펼친 상태에서 체크박스 토글 — 카드 펼침 유지(버블링 차단) */
    await page.evaluate(() => document.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-detail .ch-ev-chk-row[data-idx="0"] .ch-ev-chk-box').click());
    await sleep(350);
    const s1 = await state(page); const d1 = await dbE1(page);
    ck(tag + ' B1 펼친 상태에서 체크박스 탭 → checklist[0].d=true 저장 · 완료 2/2 · 줄긋기 · 카드는 펼친 그대로',
      d1.checklist[0].d === true && s1.chkCount === '2/2' && s1.rows[0].done === true && s1.rows[0].checked === true && s1.open && s1.detHidden === false && s1.detVisible === true, { d1, s1 });
    ck(tag + ' B2 체크 저장은 checklist 필드만 최소 쓰기 — 제목·장소·담당·메모·날짜 등 다른 필드 불변',
      d1.title === '연말 수련회' && d1.place === '순천교회' && d1.owner === '최성영' && d1.note === '메모 첫째 줄\n둘째 줄' && JSON.stringify(d1.divs) === JSON.stringify({ elem: 1 }) && d1.updatedAt === 1767000000000, d1);
    ck(tag + ' B3 저장 후 가로 넘침 0', s1.over === true, s1.over);

    /* C) 펼친 상태에서 인라인 항목 추가 · 글자 클릭 수정 · ✎ 수정 · 길게 누르기 수정 */
    await page.click(sel + ' .ch-ev-detail .ch-ev-chk-addinp');
    await page.type(sel + ' .ch-ev-detail .ch-ev-chk-addinp', '새 항목 추가');
    await page.keyboard.press('Enter');
    await sleep(400);
    const s2 = await state(page); const d2 = await dbE1(page);
    ck(tag + ' C1 펼친 상태에서 + 항목 추가(Enter) → checklist 3개 · 2/3 · 입력칸 비움 · 추가칸에 포커스 유지 · 펼침 유지',
      d2.checklist.length === 3 && d2.checklist[2].t === '새 항목 추가' && d2.checklist[2].d === false && s2.rows.length === 3 && s2.chkCount === '2/3' &&
      s2.addVal === '' && s2.active.indexOf('ch-ev-chk-addinp') >= 0 && s2.open && s2.detVisible === true, { d2, s2 });
    /* 1226-27: 항목 글자를 누르면 바로 인라인 수정 입력칸 */
    await page.click(sel + ' .ch-ev-chk-row[data-idx="2"] .ch-ev-chk-text');
    await sleep(220);
    const s3 = await state(page);
    const einp = await page.evaluate((sel) => { const i = document.querySelector(sel + ' .ch-ev-chk-row[data-idx="2"] .ch-ev-chk-inp'); return i ? { v: i.value, active: document.activeElement === i } : null; }, sel);
    ck(tag + ' C2 항목 글자를 누르면 그 항목이 인라인 입력칸으로 바뀐다(현재 문구·포커스) · 펼침 유지',
      s3.editing === true && !!einp && einp.v === '새 항목 추가' && einp.active === true && s3.open && s3.detVisible === true, { s3, einp });
    await page.evaluate((sel) => { const i = document.querySelector(sel + ' .ch-ev-chk-row[data-idx="2"] .ch-ev-chk-inp'); i.value = ''; }, sel);
    await page.type(sel + ' .ch-ev-chk-row[data-idx="2"] .ch-ev-chk-inp', '새 항목(수정)');
    await page.keyboard.press('Enter');
    await sleep(380);
    const s4 = await state(page); const d4 = await dbE1(page);
    ck(tag + ' C3 인라인 수정 저장(Enter) → checklist[2].t 교체 · 입력칸 닫힘 · 행 문구 바뀜 · 펼침 유지',
      d4.checklist[2].t === '새 항목(수정)' && d4.checklist.length === 3 && s4.editing === false && s4.rows[2].t === '새 항목(수정)' && s4.open && s4.chkCount === '2/3', { d4, s4 });
    await page.evaluate((sel) => { const r = document.querySelector(sel + ' .ch-ev-chk-row[data-idx="1"]'); r.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })); }, sel);
    await sleep(750);
    const lp = await page.evaluate((sel) => { const i = document.querySelector(sel + ' .ch-ev-chk-row[data-idx="1"] .ch-ev-chk-inp'); return i ? { v: i.value, active: document.activeElement === i } : null; }, sel);
    ck(tag + ' C4 체크리스트 항목을 길게 누르면(약 0.5초) 그 항목이 인라인 입력칸으로 바뀐다', !!lp && lp.v === '간식 준비' && lp.active === true && (await state(page)).open, lp);
    await page.keyboard.press('Escape');
    await sleep(260);
    const s5 = await state(page);
    ck(tag + ' C5 Esc 로 수정 취소 → 입력칸 닫힘 · 값 유지 · 펼침 유지', s5.editing === false && s5.rows[1].t === '간식 준비' && s5.open, s5);
    ck(tag + ' C6 추가·수정 후 가로 넘침 0', s5.over === true, s5.over);

    /* D) 펼친 카드 상세 확인 → 접기(요약 3/3) → 다시 펼침 */
    const s6 = await state(page);
    ck(tag + ' D1 펼친 카드: open · ▴ · detail 보임 · 참가자 체크/공유/수정/복사/삭제 버튼 보임 · 장소·담당·메모 보임 · 체크리스트 작성 박스 그대로',
      s6.open === true && s6.collapsed === false && s6.chev === '▴' && s6.detHidden === false && s6.detVisible === true && s6.editVisible === true && s6.delVisible === true && s6.copyVisible === true &&
      s6.detailTxt.indexOf('📍 순천교회') >= 0 && s6.detailTxt.indexOf('최성영') >= 0 && s6.note === '메모 첫째 줄\n둘째 줄' && s6.chkVisible === true && s6.chkCount === '2/3' &&
      s6.inner.indexOf('수정') >= 0 && s6.inner.indexOf('삭제') >= 0 && s6.inner.indexOf('참가자 체크') >= 0 && s6.inner.indexOf('공유') >= 0, s6);
    ck(tag + ' D2 펼친 상태 가로 넘침 0 · 참가자 체크/공유/수정/복사/삭제 버튼이 한 줄에 정렬됨', await page.evaluate((sel) => {
      const acts = document.querySelector(sel + ' .ch-ev-acts');
      if (!acts) return false;
      const bs = Array.from(acts.querySelectorAll('button')).map((b) => b.getBoundingClientRect());
      const sameLine = bs.length === 5 && bs.every((r) => Math.abs(r.top - bs[0].top) < 2);
      return sameLine && document.documentElement.scrollWidth <= innerWidth + 1;
    }, sel), null);
    if (w === 390) {
      await page.evaluate(() => { const c = document.querySelector('.ch-ev-card[data-event-id="e1"]'); try { c.scrollIntoView({ block: 'center' }); } catch (e) {} });
      await sleep(220);
      await shot(page, 'events_card_arrow_top_expanded_1226_24_390.png');
    }
    await page.evaluate(() => document.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-detail .ch-ev-chk-row[data-idx="2"] .ch-ev-chk-box').click());
    await sleep(320);
    const s6b = await state(page);
    ck(tag + ' D3 펼친 상태에서 체크박스 탭 → 저장되고 펼침 유지(접히지 않음)', s6b.open === true && s6b.chkCount === '3/3' && s6b.rows[2].done === true && s6b.rows[2].checked === true, s6b);
    await page.click(sel + ' .ch-ev-title');
    await sleep(280);
    const s7 = await state(page);
    ck(tag + ' D4 다시 탭 → 접힘: collapsed · detail 숨김 · ▾ · 수정/삭제 다시 감춤 · 접힘 요약이 3/3 으로 갱신',
      s7.collapsed === true && s7.detHidden === true && s7.detVisible === false && s7.editVisible === false && s7.delVisible === false && s7.chev === '▾' &&
      s7.sumVisible === true && s7.sumHead === '✅ 준비 체크리스트 3/3' && s7.chkVisible === false, s7);
    ck(tag + ' D5 접힘 후 가로 넘침 0', s7.over === true, s7.over);

    /* F) 쓰기 경로 확인 — checklist 필드만 최소 PUT, 그 밖의 쓰기 없음 */
    const wr = await page.evaluate(() => (window.__net || []).filter((x) => x.m !== 'GET').map((x) => x.m + ' ' + x.p));
    const badWr = wr.filter((x) => !/PUT church_events\/e1\/checklist$/.test(x) && !/^POST church_log$/.test(x) && !/^PUT church_users\/u_owner\/lastSeenAt$/.test(x));
    ck(tag + ' F1 쓰기는 church_events/e1/checklist 최소 PUT 뿐 (church_log 이력·lastSeenAt 제외) — 다른 경로 쓰기 0',
      wr.some((x) => /PUT church_events\/e1\/checklist$/.test(x)) && badWr.length === 0, wr);
    ck(tag + ' F2 가로 넘침 0 (최종)', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), null);
    await page.close();
  }

  /* E) 교사모임(교제록) 탭 원복 확인 — 1226-22 체크리스트 박스·D-day 없음, 원래 버튼 요약 카드 */
  {
    const page = await openPage(390, 844, '390px-teacher', base + '?tab=teacher', () => document.querySelectorAll('.ch-tf-card').length >= 1);
    const t0 = await page.evaluate(() => {
      const card = document.querySelector('.ch-tf-card[data-fid="f1"]');
      if (!card) return { missing: true };
      const sum = card.querySelector('.ch-tf-sum');
      return {
        cards: document.querySelectorAll('.ch-tf-card').length,
        sumTag: sum ? sum.tagName : '', sumRole: sum ? (sum.getAttribute('role') || '') : '',
        chkCount: document.querySelectorAll('.ch-tf-chk, .ch-tf-chk-box, .ch-tf-chk-addinp').length,
        ddayCount: document.querySelectorAll('.ch-tf-dday').length,
        detailHidden: card.querySelector('.ch-tf-detail').hidden,
        titleInTop: !!card.querySelector('.ch-tf-sum-top .ch-tf-title'),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck('E1 교제록 탭 원복: 카드 요약은 원래 <button>(role 없음) · 1226-22 체크리스트 박스/D-day 없음 · 상세 숨김(기본 접힘) · 가로 넘침 0',
      !t0.missing && t0.cards >= 1 && t0.sumTag === 'BUTTON' && t0.sumRole === '' && t0.chkCount === 0 && t0.ddayCount === 0 && t0.detailHidden === true && t0.titleInTop === true && t0.over === true, t0);
    await page.close();
  }

  ck('운영 Firebase(실제 네트워크) 요청 0건 — 모든 데이터는 로컬 mock DB', report.realFirebase === 0, report.realFirebase);
  ck('콘솔 에러 0 · pageerror 0', report.errors.length === 0, report.errors.slice(0, 5));
  ck('실패 점검 0건', report.bad.length === 0, report.bad.map((b) => b.name));

  const pass = report.checks.filter((c) => c.pass).length;
  const summary = { pass, total: report.checks.length, bad: report.bad, errors: report.errors, realFirebase: report.realFirebase, shots: report.shots };
  fs.writeFileSync(path.join(OUT, 'report_1226_24.json'), JSON.stringify(Object.assign(summary, { checks: report.checks }), null, 2));
  console.log(`\n1226-24 브라우저 검증: ${pass}/${report.checks.length} 통과 · 콘솔 에러 ${report.errors.length} · 실제 firebase 요청 ${report.realFirebase}`);
  report.bad.forEach((b) => console.log('FAIL ' + b.name, JSON.stringify(b.detail).slice(0, 500)));
  await browser.close(); srv.close();
  process.exit(report.bad.length === 0 && report.errors.length === 0 ? 0 : 1);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
