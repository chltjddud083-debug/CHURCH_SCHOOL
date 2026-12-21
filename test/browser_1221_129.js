// 1221-129 검증:
//  ① 관리자 → 👑 권한: 접힌 회원 카드 머리줄에 최근 접속일 표시 + 로그인 시 lastSeenAt 기록
//  ② 📚 기본 목록 관리 → 🗓 월암송: 1·2과정 1~12월 편집·저장·기본값 복원
//  ③ 주일 화면 🗓 월암송 칸·되돌리기 반영 · 공과표에는 월암송 열이 없다
// sizes: 390×844 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 머리줄 한 줄 유지
// usage: node test/browser_1221_129.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1221_129');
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

const NOW = Date.now();
const OLD_SAME_YEAR = new Date(NOW); OLD_SAME_YEAR.setDate(OLD_SAME_YEAR.getDate() - 2); OLD_SAME_YEAR.setHours(9, 10, 0, 0);
const OLD_OTHER_YEAR = new Date(2025, 2, 4, 8, 5, 0).getTime();

const DATA = {
  church_users: {
    u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1, lastSeenAt: 1 },
    u_sub: { name: '김지훈', role: 'subadmin', dept: '초등부', uid: 'uidk', tid: 'tk1', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 2 },
    u_ly: { name: '김로운', role: 'teacher', dept: '유치부', uid: 'uidl', perms: { elem: 'view' }, createdAt: 3, lastSeenAt: OLD_SAME_YEAR.getTime() },
    u_old: { name: '박장로', role: 'teacher', dept: '초등부', uid: 'uido2', perms: { elem: 'view' }, createdAt: 4, lastSeenAt: OLD_OTHER_YEAR }
  },
  church_classes: {},
  church_teachers: { tmx1: { dept: 'elem', grade: '교무', name: '최성영' }, tk1: { dept: 'elem', grade: '3학년', name: '김지훈' } },
  church_stu_elem: {}, church_stu_kinder: {},
  church_att_elem: {}, church_tal_elem: {}, church_tal_kinder: {}, church_att_kinder: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
  church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {},
  church_backup: {}, church_feedback: {}, church_pending: {}, church_masters: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {},
  church_off_elem: {}, church_off_kinder: {}, church_sharefmt: {}, church_manual_cats: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__writes = [];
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
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    const m = (opt && opt.method) || 'GET';
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    let body = null;
    if (m === 'GET') body = JSON.parse(JSON.stringify(getPath(p)));
    else if (m === 'PUT') { body = JSON.parse(opt.body); setPath(p, body); }
    else if (m === 'PATCH') { body = JSON.parse(opt.body); const cur = getPath(p) || {}; Object.keys(body).forEach((k) => { if (body[k] === null) delete cur[k]; else cur[k] = body[k]; }); setPath(p, cur); body = getPath(p); }
    else if (m === 'DELETE') { setPath(p, null); body = null; }
    if (m !== 'GET') window.__writes.push({ m, p, body: body == null ? null : JSON.parse(JSON.stringify(body)) });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  };
  window.__db = db;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [[390, 844], [360, 640]];
const OVERRIDE = '수정된 12월 월암송 (시 1:1) — 관리자 기본 목록에서 고친 본문';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, assets: [], shots: [], errors: [] };

  const SEED = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
    sessionStorage.setItem('church_admin_tab', 'perm');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    report.sizes[key] = {};
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300), stack: String((e && e.stack) || '').slice(0, 600) }));
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(SEED);
    await page.goto(base + '?tab=members', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1500);
    report.assets.push.apply(report.assets, await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\?v=/.test(n)).map((n) => n.split('/').pop())));
    const shot = async (name) => { const p = path.join(OUT, name + '_' + w + '.png'); await page.screenshot({ path: p }); report.shots.push(p); };

    /* ① 회원 권한 탭: 접힌 카드 머리줄 최근 접속일 */
    const seen = await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const cards = Array.from(document.querySelectorAll('.ch-mcard')).map((c) => {
        const head = c.firstElementChild;
        const s = head ? head.querySelector('.ch-mseen') : null;
        return {
          name: t(head ? head.children[0] : null),
          headText: t(head),
          seen: s ? t(s) : '',
          seenTitle: s ? s.title : '',
          visible: !!(s && s.offsetParent !== null),
          collapsed: c.children.length === 2 && c.children[1].style.display === 'none',
          headH: head ? Math.round(head.getBoundingClientRect().height) : 0,
          headW: head ? Math.round(head.getBoundingClientRect().width) : 0,
          headSW: head ? head.scrollWidth : 0,
          cardSW: c.scrollWidth, cardCW: c.clientWidth,
          inHeadOnly: !!(s && !c.children[1].querySelector('.ch-mseen'))
        };
      });
      return {
        cards,
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
        lastSeenDb: (window.__db.church_users.u_owner || {}).lastSeenAt,
        writes: window.__writes.filter((x) => /lastSeenAt/.test(x.p))
      };
    });
    await shot('1221_129_1_perm_lastseen');

    /* ② 기본 목록 관리 → 월암송 */
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('.ch-admintabs .ch-btn')).find((x) => x.textContent.indexOf('기본 목록 관리') >= 0);
      if (b) b.click();
    });
    await sleep(400);
    await page.evaluate(() => {
      const b = document.querySelector('.ch-mst-tab[data-cat="monthVerses"]');
      if (b) b.click();
    });
    await sleep(200);
    await page.evaluate(() => {
      const b = document.querySelector('.ch-mst-msub[data-mcourse="2"]');
      if (b) b.click();
    });
    await sleep(250);
    const mst = await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const cards = Array.from(document.querySelectorAll('.ch-mst-mverse'));
      const dec = document.querySelector('.ch-mst-mverse[data-key="2-12"]');
      return {
        tabs: Array.from(document.querySelectorAll('.ch-mst-tab')).map(t),
        subs: Array.from(document.querySelectorAll('.ch-mst-msub')).map(t),
        n: cards.length,
        keys: cards.map((c) => c.getAttribute('data-key')),
        decVal: dec ? dec.querySelector('textarea').value : '',
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth
      };
    });
    await shot('1221_129_2_mst_monthverse');

    /* 2과정 12월 본문 수정 저장 → DB */
    const saved = await page.evaluate((ov) => {
      const dec = document.querySelector('.ch-mst-mverse[data-key="2-12"]');
      if (!dec) return { ok: false };
      dec.querySelector('textarea').value = ov;
      dec.querySelector('.ch-mst-save').click();
      return { ok: true };
    }, OVERRIDE);
    await sleep(500);
    const savedDb = await page.evaluate(() => {
      const m = (window.__db.church_masters || {}).monthVerses || {};
      const dec = document.querySelector('.ch-mst-mverse[data-key="2-12"]');
      return {
        rec: m['2-12'] || null,
        flag: dec ? dec.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) : '',
        restoreEnabled: dec ? !dec.querySelector('.ch-mst-restore').disabled : false,
        msg: (document.querySelector('.ch-mst-msg') || {}).textContent || ''
      };
    });

    /* ③ 주일 화면(초등부) 월암송 반영 */
    await page.evaluate(() => {
      sessionStorage.setItem('church_hub_tab', 'sunday');
      sessionStorage.setItem('church_div', 'elem');
      window.CH.hubView();
    });
    await sleep(1500);
    const wk = await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const boxOf = (re) => Array.from(document.querySelectorAll('.ch-wk')).find((b) => re.test(t(b.querySelector('.ch-wk-t'))));
      const mb = boxOf(/월 암송/);
      return {
        tab: sessionStorage.getItem('church_hub_tab'),
        glyphs: !!document.querySelector('.ch-wk'),
        monthTitle: mb ? t(mb.querySelector('.ch-wk-t')) : '',
        monthText: mb ? t(mb.querySelector('.ch-wk-v')) : '',
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth
      };
    });
    /* 수정하기 → 월암송 칸에 수정분이 기본값으로 → 바꾼 뒤 되돌리기 → 취소 */
    const edit = await page.evaluate(async () => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const b = Array.from(document.querySelectorAll('button')).find((x) => t(x).indexOf('수정하기') >= 0);
      if (b) b.click();
      return { clicked: !!b };
    });
    await sleep(350);
    const editState = await page.evaluate((ov) => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const mb = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /월 암송/.test(t(b.querySelector('.ch-wk-t'))));
      const inp = mb ? mb.querySelector('input, textarea') : null;
      const reset = mb ? mb.querySelector('.ch-reset-month') : null;
      const before = inp ? inp.value : '';
      const disabledBefore = reset ? reset.disabled : null;
      let resetVal = null, disabledAfter = null;
      if (inp && reset) {
        inp.value = '임시로 바꾼 값';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        const enabledAfterInput = !reset.disabled;
        if (enabledAfterInput) reset.click();
        resetVal = inp.value;
        disabledAfter = reset.disabled;
        var flag = enabledAfterInput;
      }
      const curForm = document.querySelector('.ch-curform');
      const inCurForm = curForm ? Array.from(curForm.querySelectorAll('input')).some((i) => i.value === ov) : false;
      const curHeads = curForm ? Array.from(curForm.querySelectorAll('thead th')).map((x) => t(x)) : [];
      return { before, disabledBefore, resetVal, disabledAfter, flag, hasCurForm: !!curForm, inCurForm, hasMonthCol: curHeads.indexOf('월암송') >= 0, curHeads };
    }, OVERRIDE);
    await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      /* 회계 숨김 버튼(#btnCancelCatEdit, '취소')을 누르지 않게 주일 수정 바(.ch-wkbar) 안의 취소만 고른다 */
      const c = Array.from(document.querySelectorAll('.ch-wkbar button')).find((x) => t(x) === '취소');
      if (c) c.click();
    });
    await sleep(300);
    await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const mb = Array.from(document.querySelectorAll('.ch-wk')).find((b) => /월 암송/.test(t(b.querySelector('.ch-wk-t'))));
      if (mb && mb.scrollIntoView) mb.scrollIntoView({ block: 'center' });
    });
    await sleep(200);
    await shot('1221_129_3_sunday_monthverse');

    /* 2과정 12월 기본값 복원 → DB 삭제 확인 (다음 사이즈를 위해 페이지 새로 열리므로 여기서만) */
    report.sizes[key] = { seen, mst, saved, savedDb, wk, edit, editState };
    await page.close();
  }

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    const card = (nm) => s.seen.cards.find((c) => c.name === nm) || {};
    const owner = card('최성영'), sub = card('김지훈'), ly = card('김로운'), old = card('박장로');
    if (s.seen.cards.length !== 4) bad.push(k + '/회원 카드 4개: ' + s.seen.cards.length);
    if (!/^오늘 \d\d:\d\d$/.test(owner.seen)) bad.push(k + '/최성영 최근 접속일: ' + owner.seen);
    if (sub.seen !== '접속 기록 없음') bad.push(k + '/김지훈 기록 없음 표시: ' + sub.seen);
    const d = new Date(OLD_SAME_YEAR);
    if (ly.seen !== ((d.getMonth() + 1) + '/' + d.getDate())) bad.push(k + '/김로운 지난 날짜 표시: ' + ly.seen + ' (기대 ' + ((d.getMonth() + 1) + '/' + d.getDate()) + ')');
    if (old.seen !== '2025.3.4') bad.push(k + '/박장로 다른 해 표시: ' + old.seen);
    if (!owner.seenTitle || owner.seenTitle.indexOf('최근 접속:') !== 0) bad.push(k + '/최근 접속 title: ' + owner.seenTitle);
    s.seen.cards.forEach((c) => {
      if (!c.collapsed) bad.push(k + '/' + c.name + ' 카드가 기본 접힘 아님');
      if (!c.visible) bad.push(k + '/' + c.name + ' 최근 접속일이 보이지 않음');
      if (!c.inHeadOnly) bad.push(k + '/' + c.name + ' 최근 접속일이 상세 안에도 있음');
      if (c.headH > 26) bad.push(k + '/' + c.name + ' 머리줄 2줄 이상: 높이 ' + c.headH);
      if (c.headSW > c.headW + 1) bad.push(k + '/' + c.name + ' 머리줄 가로 넘침 ' + c.headSW + '>' + c.headW);
      if (c.cardSW > c.cardCW + 1) bad.push(k + '/' + c.name + ' 카드 가로 넘침');
    });
    if (!s.seen.over) bad.push(k + '/회원 화면 가로 넘침 ' + s.seen.scrollW + '>' + s.seen.innerW);
    if (!s.seen.writes.some((x) => x.m === 'PUT' && x.p === 'church_users/u_owner/lastSeenAt' && /^\d{13}$/.test(String(x.body)))) bad.push(k + '/로그인 시 lastSeenAt 기록 없음: ' + JSON.stringify(s.seen.writes));
    if (!(s.seen.lastSeenDb > 0 && Math.abs(s.seen.lastSeenDb - NOW) < 120000)) bad.push(k + '/lastSeenAt 값: ' + s.seen.lastSeenDb);

    if (s.mst.tabs.indexOf('🗓 월암송') < 0) bad.push(k + '/🗓 월암송 탭 없음: ' + JSON.stringify(s.mst.tabs));
    if (s.mst.subs.length !== 2 || s.mst.subs[0].indexOf('1과정') < 0 || s.mst.subs[1].indexOf('2과정') < 0) bad.push(k + '/과정 선택 버튼: ' + JSON.stringify(s.mst.subs));
    if (s.mst.n !== 12) bad.push(k + '/월암송 카드 12개: ' + s.mst.n);
    if (s.mst.keys.join(',') !== Array.from({ length: 12 }, (_, i) => '2-' + (i + 1)).join(',')) bad.push(k + '/월암송 카드 키: ' + JSON.stringify(s.mst.keys));
    if (s.mst.decVal.indexOf('골 3:15-17') < 0) bad.push(k + '/2과정 12월 기본값: ' + s.mst.decVal.slice(-30));
    if (!s.mst.over) bad.push(k + '/월암송 화면 가로 넘침 ' + s.mst.scrollW + '>' + s.mst.innerW);
    if (!s.saved.ok) bad.push(k + '/월암송 저장 버튼 동작 안 함');
    if (!s.savedDb.rec || s.savedDb.rec.verse !== OVERRIDE) bad.push(k + '/월암송 DB 저장: ' + JSON.stringify(s.savedDb.rec));
    if (s.savedDb.flag.indexOf('수정됨') < 0) bad.push(k + '/저장 뒤 카드 표시: ' + s.savedDb.flag);
    if (!s.savedDb.restoreEnabled) bad.push(k + '/저장 뒤 기본값 복원 버튼 비활성');
    if (s.savedDb.msg.indexOf('저장했습니다') < 0) bad.push(k + '/저장 안내 문구: ' + s.savedDb.msg);

    if (s.wk.tab !== 'sunday' || !s.wk.glyphs) bad.push(k + '/주일 화면 안 열림');
    if (s.wk.monthTitle.indexOf('월 암송') < 0) bad.push(k + '/주일 월암송 칸 제목: ' + s.wk.monthTitle);
    if (s.wk.monthText.indexOf(OVERRIDE) < 0) bad.push(k + '/주일 월암송 칸에 수정분 반영 안 됨: ' + s.wk.monthText.slice(0, 60));
    if (!s.wk.over) bad.push(k + '/주일 화면 가로 넘침 ' + s.wk.scrollW + '>' + s.wk.innerW);
    if (!s.edit.clicked) bad.push(k + '/주일 수정하기 버튼 없음');
    if (s.editState.before !== OVERRIDE) bad.push(k + '/수정 칸 기본값이 수정분 아님: ' + s.editState.before.slice(0, 40));
    if (s.editState.disabledBefore !== true) bad.push(k + '/수정 전 되돌리기 버튼이 비활성이 아님');
    if (s.editState.flag !== true) bad.push(k + '/값을 바꾸면 되돌리기 버튼 활성화 안 됨');
    if (s.editState.resetVal !== OVERRIDE) bad.push(k + '/되돌리기(.ch-reset-month) 결과: ' + String(s.editState.resetVal).slice(0, 40));
    if (s.editState.disabledAfter !== true) bad.push(k + '/되돌린 뒤 버튼 비활성 아님');
    if (!s.editState.hasCurForm) bad.push(k + '/공과표가 수정 화면에 없음');
    if (s.editState.inCurForm || s.editState.hasMonthCol) bad.push(k + '/공과표에 월암송 열이 남아 있음: ' + JSON.stringify(s.editState.curHeads));
  });
  const assetsOk = report.assets.some((a) => a === 'weekly.js?v=1221-129') && report.assets.some((a) => a === 'hub.css?v=1221-129') && report.assets.some((a) => a === 'app.css?v=1221-129') && report.assets.some((a) => a === 'session.js?v=1221-129');
  if (!assetsOk) bad.push('캐시 버전 에셋 요청 확인 실패: ' + JSON.stringify(Array.from(new Set(report.assets)).slice(0, 10)));
  if (report.assets.some((a) => /1220-128/.test(a))) bad.push('구버전 1220-128 에셋 요청 남음');
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, assets: Array.from(new Set(report.assets)) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1221_129.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close();
  process.exit(out.ok ? 0 : 1);
})();
