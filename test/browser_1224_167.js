// 1224-167 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 교제록 새 기록 모달: 제목 입력칸 없음 · 「수요 교사모임 / 주일 교사모임」 버튼(날짜 요일 자동 선택)
//  · 카드 헤더 모임명 표시 · 기존 기록(meetingType 없음)은 title 그대로 · 검색(모임명·제목·본문·참석자)
//  · 하단 고정 6탭 바(주일·행사·학생·교사·매뉴얼·회계): 메뉴·기능 화면 모두 표시, 부서 선택·로그인 전 숨김
//  · 권한 없는 탭은 잠금(🔒) 표시, 누르면 이동 없이 토스트 「접근 권한이 없습니다」
//  · 하단 바가 마지막 카드를 가리지 않음(padding-bottom) · 가로 넘침 0 · 콘솔 에러 0
//  · 회계 화면(portal-bar.js)에도 같은 하단 바 · 탭 이동(goHubTab)
// usage: node test/browser_1224_167.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1224_167');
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

const TEACHERS = {
  _init: 1,
  tk1: { dept: 'kinder', name: '김유치', grade: '3세반', cids: ['ck'] },
  tk2: { dept: 'kinder', name: '김로운', grade: '보조교사' },
  te3: { dept: 'elem', name: '위하영', grade: '3학년', cids: ['c1'] },
  te7: { dept: 'elem', name: '손탁안', grade: '5,6학년(남)', cids: ['c2'] },
  tmx1: { dept: 'elem', name: '최성영', grade: '교무' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te7'] },
  ck: { cid: 'ck', dept: 'kinder', name: '유치부 3세반', order: 3, teacherTids: ['tk1'] }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 },
  u_ro: { name: '보기교사', role: 'teacher', dept: '초등부', uid: 'uidro', tid: 'te7', scope: 'all', perms: { elem: 'view', event: 'view', teacher: 'view' }, createdAt: 4 },
  /* 제한 권한: 주일·교사·매뉴얼만 열람, 행사(권한 없음)·학생(숨김)·회계(부서 권한 없음)는 잠금 */
  u_lim: { name: '제한교사', role: 'teacher', dept: '초등부', uid: 'uidlim', tid: 'te7', scope: 'all', perms: { elem: 'none', sunday: 'view', teacher: 'view', student: 'hide' }, createdAt: 5 }
};
const FELL = {
  fk1: { dept: 'kinder', date: '2026-12-16', title: '유치부 교사 교제의 밤', attendees: ['tk1', 'tk2'], content: '함께 나눈 은혜\n기도제목: 아이들 건강', author: '최성영', authorKey: 'u_owner', createdAt: 1000 },
  fk2: { dept: 'kinder', date: '2026-12-20', meetingType: 'sun', title: '주일 교사모임', attendees: ['tk1'], content: '주일 나눔', author: '최성영', authorKey: 'u_owner', createdAt: 1100 },
  fe1: { dept: 'elem', date: '2026-12-09', title: '초등부 교사 모임', attendees: ['te3', 'te7'], content: '학기 마무리 나눔', author: '위하영', authorKey: 'u_t3', createdAt: 900 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1' } }, church_stu_kinder: {},
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: FELL,
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
  church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual_cats: {}
};
const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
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
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)), clone: () => null });
  };
  window.__db = db;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, errors: [], shots: [] };
  const bad = [];

  const seed = (who) => {
    const u = who === 'owner'
      ? { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, uid: 'uido', createdAt: 1 }
      : who === 'lim'
        ? { key: 'u_lim', name: '제한교사', role: 'teacher', dept: '초등부', tid: 'te7', scope: 'all', perms: { elem: 'none', sunday: 'view', teacher: 'view', student: 'hide' }, uid: 'uidlim', createdAt: 5 }
        : { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'all', perms: { elem: 'edit', teacher: 'edit' } };
    try { localStorage.clear(); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    try { localStorage.setItem('ch_push_intro_' + u.key, '1'); localStorage.setItem('ch_push_intro_v2_' + u.key, '1'); } catch (e) {}
    if (!sessionStorage.getItem('church_hub_tab')) sessionStorage.setItem('church_hub_tab', 'portal');
    if (!sessionStorage.getItem('church_div')) sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  async function openPortal(w, h, who) {
    const page = await browser.newPage();
    const dialogs = [];
    page.__dialogs = dialogs;
    page.on('dialog', async (d) => { dialogs.push(d.message()); try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: w + 'x' + h, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(seed, who);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1000);
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'portal'); if (window.CH && window.CH.hubView) window.CH.hubView(); });
    await sleep(600);
    return page;
  }
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); report.shots.push(p); return p; };

  const barInfo = () => {
    const bar = document.getElementById('chBtmBar');
    if (!bar) return { exists: false };
    const r = bar.getBoundingClientRect();
    const items = Array.from(bar.querySelectorAll('.ch-btm-item'));
    const rs = items.map((b) => b.getBoundingClientRect());
    const cs = getComputedStyle(bar);
    return {
      exists: true, cls: bar.className, pos: cs.position, bottom: Math.round(r.bottom), innerH: innerHeight, innerW: innerWidth,
      left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), height: Math.round(r.height),
      n: items.length, tabs: items.map((b) => b.getAttribute('data-tab')), labels: items.map((b) => { const l = b.querySelector('.ch-btm-lb'); return l ? l.textContent.trim() : b.textContent.trim(); }),
      active: items.filter((b) => b.className.indexOf('active') >= 0).map((b) => b.getAttribute('data-tab')),
      locked: items.filter((b) => b.className.indexOf('locked') >= 0).map((b) => b.getAttribute('data-tab')),
      locks: items.map((b) => { const l = b.querySelector('.ch-btm-lock'); return l ? l.textContent : ''; }),
      oneRow: rs.every((x) => Math.abs(x.top - rs[0].top) < 2 && Math.abs(x.height - rs[0].height) < 2),
      minItemW: Math.round(Math.min.apply(null, rs.map((x) => x.width))), maxItemW: Math.round(Math.max.apply(null, rs.map((x) => x.width))),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    };
  };

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const page = await openPortal(w, h, 'owner');
    const R = report.sizes[key] = {};

    /* 1) 메뉴(portal): 하단 6탭 바 · 활성 없음 · 잠금 없음 */
    R.portal = await page.evaluate(barInfo);
    await shot(page, `1224_167_1_menu_bar_${w}.png`);

    /* 2) 하단 탭 「교사」 → 교사모임 → 교제록 */
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="teacher"]'); if (b) b.click(); });
    await sleep(900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('교제록') >= 0); if (b) b.click(); });
    await sleep(350);
    R.fellow = await page.evaluate(() => {
      const wrap = document.querySelector('#deptLauncher .ch-wrap');
      const cards = Array.from(document.querySelectorAll('.ch-tf-card'));
      const titles = Array.from(document.querySelectorAll('.ch-tf-title')).map((e) => e.textContent.trim());
      const root = document.getElementById('deptLauncher');
      root.scrollTop = root.scrollHeight;
      const bar = document.getElementById('chBtmBar');
      const br = bar ? bar.getBoundingClientRect() : null;
      const last = cards[cards.length - 1];
      const lr = last ? last.getBoundingClientRect() : null;
      return {
        tab: sessionStorage.getItem('church_hub_tab'), tchr: sessionStorage.getItem('church_tchr_tab'),
        h2: (document.querySelector('.ch-h2') || {}).textContent || '',
        wrapPad: wrap ? getComputedStyle(wrap).paddingBottom : '',
        hasBarClass: !!(wrap && wrap.className.indexOf('has-btmbar') >= 0),
        cards: cards.length, titles,
        lastCardClear: !!(lr && br && lr.bottom <= br.top + 1),
        lastBottom: lr ? Math.round(lr.bottom) : -1, barTop: br ? Math.round(br.top) : -1,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    R.fellow.bar = await page.evaluate(barInfo);
    await page.evaluate(() => { const root = document.getElementById('deptLauncher'); if (root) root.scrollTop = 0; });
    await sleep(150);
    await shot(page, `1224_167_2_fellowship_bar_${w}.png`);

    /* 3) + 새 기록 모달: 제목 없음 · 수요/주일 버튼 · 날짜 요일 자동 선택 */
    await page.evaluate(() => { const b = document.getElementById('chTfNew'); if (b) b.click(); });
    await sleep(300);
    R.modal = await page.evaluate(() => {
      const ov = document.querySelector('.ch-tf-ov');
      const f = ov ? ov.querySelector('.ch-tf-form') : null;
      const btns = f ? Array.from(f.querySelectorAll('.ch-tf-mtype .ch-btn')) : [];
      const sel = () => { const b = f.querySelector('.ch-tf-mtype .ch-btn.primary'); return b ? b.getAttribute('data-mtype') : ''; };
      const di = f.querySelector('#chTfDate');
      const set = (v) => { di.value = v; di.dispatchEvent(new Event('change', { bubbles: true })); };
      const r = { open: !!ov, hasTitle: !!(f && f.querySelector('#chTfTitle')), hasType: !!(f && f.querySelector('#chTfType')), btnTexts: btns.map((b) => b.textContent.trim()), defaultDate: di.value, defSel: sel(), over: document.documentElement.scrollWidth <= innerWidth + 1 };
      set('2026-12-23'); r.wed = sel();
      set('2026-12-20'); r.sun = sel();
      set('2026-12-23'); set('2026-12-22'); r.keep = sel();
      return r;
    });
    await shot(page, `1224_167_3_new_modal_${w}.png`);

    /* 수요 교사모임 선택 · 저장 → 카드 표시 */
    await page.evaluate(() => {
      const f = document.querySelector('.ch-tf-ov .ch-tf-form');
      const wed = f.querySelector('.ch-tf-mtype .ch-btn[data-mtype="wed"]'); if (wed) wed.click();
      f.querySelector('#chTfContent').value = 'E2E 수요 나눔';
      f.querySelector('#chTfSave').click();
    });
    await sleep(600);
    R.saved = await page.evaluate(() => {
      const db = window.__db.church_teacher_fellowship || {};
      const ids = Object.keys(db).filter((k) => ['fk1', 'fk2', 'fe1'].indexOf(k) < 0);
      const rec = ids.length === 1 ? db[ids[0]] : null;
      const card = Array.from(document.querySelectorAll('.ch-tf-card')).find((c) => c.getAttribute('data-fid') === ids[0]);
      const titles = Array.from(document.querySelectorAll('.ch-tf-title')).map((e) => e.textContent.trim());
      return { n: ids.length, rec, modal: !!document.querySelector('.ch-tf-ov'), cardTitle: card ? card.querySelector('.ch-tf-title').textContent.trim() : '', titles, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    /* 검색: 모임명 · 예전 title */
    R.search = await page.evaluate(() => {
      const si = document.querySelector('.ch-tf-search');
      const q = (v) => { si.value = v; si.dispatchEvent(new Event('input', { bubbles: true })); };
      const n = () => document.querySelectorAll('.ch-tf-card').length;
      q('수요 교사모임'); const a = n();
      q('주일 교사모임'); const b = document.querySelectorAll('.ch-tf-card').length;
      q('유치부 교사 교제의 밤'); const c = n();
      q('주일 나눔'); const d = n();
      q('');
      return { a, b, c, d, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });

    /* 4) 메뉴 화면(home=부서 선택)에서는 하단 바 숨김 */
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'home'); window.CH.hubView(); });
    await sleep(300);
    R.home = await page.evaluate(() => ({ bar: !!document.getElementById('chBtmBar'), depts: !!document.querySelector('.ch-depts'), bodyCls: document.body.className, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'portal'); window.CH.hubView(); });
    await sleep(250);

    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    const bp = R.portal;
    ck(bp.exists && bp.pos === 'fixed' && Math.abs(bp.bottom - bp.innerH) <= 1 && bp.left === 0 && Math.abs(bp.right - bp.innerW) <= 1 && bp.n === 6 && bp.tabs.join(',') === 'sunday,event,student,teacher,manual,acct' && bp.labels.join(',') === '주일,행사,학생,교사,매뉴얼,회계' && bp.active.length === 0 && bp.locked.length === 0 && bp.oneRow && bp.over, 'portal bar ' + JSON.stringify(bp));
    ck(R.fellow.tab === 'teacher' && R.fellow.tchr === 'fellow' && R.fellow.h2 === '교사모임' && R.fellow.bar.exists && R.fellow.bar.active.join(',') === 'teacher' && R.fellow.bar.n === 6 && R.fellow.hasBarClass && parseInt(R.fellow.wrapPad, 10) >= 70 && R.fellow.lastCardClear && R.fellow.over, 'fellow ' + JSON.stringify(R.fellow));
    ck(R.fellow.cards === 2 && R.fellow.titles.indexOf('주일 교사모임') >= 0 && R.fellow.titles.indexOf('유치부 교사 교제의 밤') >= 0, 'fellow titles ' + JSON.stringify(R.fellow.titles));
    ck(R.modal.open && !R.modal.hasTitle && R.modal.hasType && R.modal.btnTexts.join(',') === '수요 교사모임,주일 교사모임' && R.modal.defSel === 'sun' && R.modal.wed === 'wed' && R.modal.sun === 'sun' && R.modal.keep === 'wed' && R.modal.over, 'modal ' + JSON.stringify(R.modal));
    ck(!R.saved.modal && R.saved.n === 1 && R.saved.rec && R.saved.rec.meetingType === 'wed' && R.saved.rec.title === '수요 교사모임' && R.saved.rec.date === '2026-12-22' && R.saved.cardTitle === '수요 교사모임' && R.saved.over, 'saved ' + JSON.stringify(R.saved));
    ck(R.search.a === 1 && R.search.b === 1 && R.search.c === 1 && R.search.d === 1 && R.search.over, 'search ' + JSON.stringify(R.search));
    ck(!R.home.bar && R.home.depts && R.home.bodyCls.indexOf('ch-has-btmbar') < 0 && R.home.over, 'home ' + JSON.stringify(R.home));

    await page.close();
  }

  /* 5) 제한 권한 계정(390×844): 잠긴 탭 표시 · 잠긴 탭 클릭 시 이동 없음 + 토스트 */
  {
    const key = 'lim-390x844';
    const page = await openPortal(390, 844, 'lim');
    const R = report.sizes[key] = {};
    R.portal = await page.evaluate(barInfo);
    await shot(page, '1224_167_4_limited_locked_390.png');
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="event"]'); if (b) b.click(); });
    await sleep(250);
    R.lockedClick = await page.evaluate(() => {
      const t = document.getElementById('chBtmToast');
      return { tab: sessionStorage.getItem('church_hub_tab'), toast: t ? t.textContent.trim() : '', hidden: !t || t.className.indexOf('hide') >= 0, bar: !!document.getElementById('chBtmBar'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, '1224_167_5_limited_toast_390.png');
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="teacher"]'); if (b) b.click(); });
    await sleep(700);
    R.afterUnlocked = await page.evaluate(() => ({
      tab: sessionStorage.getItem('church_hub_tab'),
      h2: (document.querySelector('.ch-h2') || {}).textContent || '',
      bar: (function () { const bar = document.getElementById('chBtmBar'); return bar ? { active: Array.from(bar.querySelectorAll('.ch-btm-item.active')).map((b) => b.getAttribute('data-tab')), locked: Array.from(bar.querySelectorAll('.ch-btm-item.locked')).map((b) => b.getAttribute('data-tab')) } : null; })(),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, '1224_167_6_limited_teacher_390.png');
    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    ck(R.portal.exists && R.portal.n === 6 && R.portal.locked.join(',') === 'event,student,acct' && R.portal.locks[1] === '🔒' && R.portal.locks[2] === '🔒' && R.portal.locks[5] === '🔒' && R.portal.locks[0] === '' && R.portal.oneRow && R.portal.over, 'lim portal ' + JSON.stringify(R.portal));
    ck(R.lockedClick.tab === 'portal' && R.lockedClick.toast === '접근 권한이 없습니다' && !R.lockedClick.hidden && R.lockedClick.bar && R.lockedClick.over, 'lim lockedClick ' + JSON.stringify(R.lockedClick));
    ck(R.afterUnlocked.tab === 'teacher' && R.afterUnlocked.h2 === '교사모임' && R.afterUnlocked.bar && R.afterUnlocked.bar.active.join(',') === 'teacher' && R.afterUnlocked.bar.locked.join(',') === 'event,student,acct' && R.afterUnlocked.over, 'lim afterUnlocked ' + JSON.stringify(R.afterUnlocked));
    await page.close();
  }

  /* 6) 회계 화면(390×844): 같은 하단 6탭 바(회계 활성) · 「주일」 탭으로 이동(goHubTab) */
  {
    const key = 'acct-390x844';
    const page = await openPortal(390, 844, 'owner');
    const R = report.sizes[key] = {};
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="acct"]'); if (b) b.click(); });
    await sleep(1800);
    R.acct = await page.evaluate(() => ({
      dept: sessionStorage.getItem('church_program_dept'),
      htmlCls: document.documentElement.className,
      bodyCls: document.body.className,
      bar: (function () { const bar = document.getElementById('chBtmBar'); if (!bar) return { exists: false }; const items = Array.from(bar.querySelectorAll('.ch-btm-item')); const r = bar.getBoundingClientRect(); return { exists: true, inBody: bar.parentNode === document.body, pos: getComputedStyle(bar).position, bottom: Math.round(r.bottom), innerH: innerHeight, n: items.length, tabs: items.map((b) => b.getAttribute('data-tab')), active: items.filter((b) => b.className.indexOf('active') >= 0).map((b) => b.getAttribute('data-tab')), labels: items.map((b) => b.textContent.trim()), over: document.documentElement.scrollWidth <= innerWidth + 1 }; })()
    }));
    await shot(page, '1224_167_7_acct_bar_390.png');
    await page.evaluate(() => { const b = document.querySelector('#chBtmBar .ch-btm-item[data-tab="sunday"]'); if (b) b.click(); });
    await sleep(1800);
    R.backToSunday = await page.evaluate(() => ({
      dept: sessionStorage.getItem('church_program_dept'),
      tab: sessionStorage.getItem('church_hub_tab'),
      bar: (function () { const bar = document.getElementById('chBtmBar'); return bar ? { n: bar.querySelectorAll('.ch-btm-item').length, active: Array.from(bar.querySelectorAll('.ch-btm-item.active')).map((b) => b.getAttribute('data-tab')) } : null; })(),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    ck(R.acct.dept === '유초등부' && R.acct.bar.exists && R.acct.bar.inBody && R.acct.bar.pos === 'fixed' && Math.abs(R.acct.bar.bottom - R.acct.bar.innerH) <= 1 && R.acct.bar.n === 6 && R.acct.bar.tabs.join(',') === 'sunday,event,student,teacher,manual,acct' && R.acct.bar.active.join(',') === 'acct' && R.acct.bar.over && R.acct.htmlCls.indexOf('ch-btm-acct') >= 0, 'acct ' + JSON.stringify(R.acct));
    ck(R.backToSunday.dept === null && R.backToSunday.tab === 'sunday' && R.backToSunday.bar && R.backToSunday.bar.n === 6 && R.backToSunday.bar.active.join(',') === 'sunday' && R.backToSunday.over, 'backToSunday ' + JSON.stringify(R.backToSunday));
    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots.map((p) => path.basename(p)) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1224_167.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close(); await browser.close();
  process.exit(out.ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
