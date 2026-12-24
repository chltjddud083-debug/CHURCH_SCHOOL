// 1224-170 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 유초등부 메인 메뉴: 6개 카드 화이트 + 좌측 포인트 바 + 은은한 아이콘 틴트, 상단바 안 잘림,
//    전체공지·개선 건의 2열 균형 바
//  · 상단 계정/메뉴 팝오버: 열기 · 바깥 클릭 · Escape · 뒤로가기(MH)로 닫힘 · 기존 항목(회원 관리·내 정보·앱 설치·로그아웃)
//  · 교사모임 → 교제록: 상단 「교사모임」 안 잘림, 카드 안 중복 제목 없음
//  · 행사관리: 달력 기본 펼침(📋 목록 버튼) · 성탄절·막대 간격(3px 이상, 2026·2027) · 짧은 안내 문구 · 토글
// usage: node test/browser_1224_170.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1224_170');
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
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 }
};
const FELL = {
  fk1: { dept: 'kinder', date: '2026-12-16', title: '유치부 교사 교제의 밤', attendees: ['tk1', 'tk2'], content: '함께 나눈 은혜', author: '최성영', authorKey: 'u_owner', createdAt: 1000 },
  fe1: { dept: 'elem', date: '2026-12-09', title: '초등부 교사 모임', attendees: ['te3', 'te7'], content: '학기 마무리 나눔', author: '위하영', authorKey: 'u_t3', createdAt: 900 }
};
const EVENTS = {
  u1: { title: '연말 수련회', start: '2026-12-25', end: '2026-12-27', divs: { elem: 1 }, place: '순천교회' },
  u2: { title: '성탄 예배', start: '2026-12-25', divs: { elem: 1 } },
  u3: { title: '2027 성탄 예배', start: '2027-12-25', divs: { elem: 1 } }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1' } }, church_stu_kinder: {},
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: FELL,
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
  church_events: EVENTS, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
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
  const ck = (name, pass, detail) => { if (!pass) bad.push({ name, detail }); };

  const seed = (who) => {
    const u = who === 'owner'
      ? { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }
      : { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'all', perms: { elem: 'edit', event: 'edit', teacher: 'edit' } };
    try { localStorage.clear(); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    try { localStorage.setItem('ch_push_intro_' + u.key, '1'); localStorage.setItem('ch_push_intro_v2_' + u.key, '1'); } catch (e) {}
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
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

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const page = await openPortal(w, h, 'owner');
    const R = report.sizes[key] = {};
    const over = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

    /* 1) 메인 메뉴 */
    R.menu = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('.ch-menu-item'));
      const cardInfo = items.map((b) => {
        const cs = getComputedStyle(b), ic = b.querySelector('.ic'), ics = ic ? getComputedStyle(ic) : null;
        return { cls: b.className, bg: cs.backgroundColor, bl: cs.borderLeftWidth, blc: cs.borderLeftColor, brc: cs.borderRightColor, icBg: ics ? ics.backgroundColor : '', nm: b.querySelector('.nm').textContent.trim(), sub: b.querySelector('.sub').textContent.trim() };
      });
      const scr = document.querySelector('.ch-screen'), acct = document.querySelector('.ch-acc-btn'), nm = document.querySelector('.ch-acc-nm');
      const tools = document.querySelector('.ch-nav-tools');
      const tb = tools ? Array.from(tools.querySelectorAll('button')).map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.replace(/\s+/g, ' ').trim(), l: r.left, r: r.right, w: r.width, top: r.top }; }) : [];
      return {
        n: items.length, cards: cardInfo,
        screen: scr ? scr.textContent.trim() : '', screenCut: scr ? scr.scrollWidth > scr.clientWidth + 1 : true,
        acctText: acct ? acct.textContent.replace(/\s+/g, ' ').trim() : '', nameCut: nm ? nm.scrollWidth > nm.clientWidth + 1 : true,
        topBtns: Array.from(document.querySelectorAll('.ch-top button')).filter((b) => !b.closest('#chAcctMenu')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
        tools: tb, toolsSameRow: tb.length === 2 && Math.abs(tb[0].top - tb[1].top) < 2, toolsEqual: tb.length === 2 && Math.abs(tb[0].w - tb[1].w) < 1.5,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1224_170_1_menu_${w}.png`);
    ck(w + ' 메뉴 카드 6개', R.menu.n === 6, R.menu.n);
    ck(w + ' 카드 화이트 배경', R.menu.cards.every((c) => c.bg === 'rgb(255, 255, 255)'), R.menu.cards.map((c) => c.bg));
    ck(w + ' 카드 좌측 4px 포인트 바', R.menu.cards.every((c) => c.bl === '4px' && c.brc === 'rgb(226, 232, 240)'), R.menu.cards.map((c) => c.bl + '/' + c.brc));
    ck(w + ' 6개 서로 다른 포인트 색', new Set(R.menu.cards.map((c) => c.blc)).size === 6, R.menu.cards.map((c) => c.blc));
    ck(w + ' 아이콘 틴트 배경', R.menu.cards.every((c) => c.icBg && c.icBg !== 'rgb(255, 255, 255)' && c.icBg !== 'rgba(0, 0, 0, 0)'), R.menu.cards.map((c) => c.icBg));
    ck(w + ' 상단 제목 안 잘림', !R.menu.screenCut && R.menu.screen.length > 0, R.menu);
    ck(w + ' 계정 이름 안 잘림', !R.menu.nameCut && R.menu.acctText.indexOf('최성영') >= 0, R.menu.acctText);
    ck(w + ' 상단 버튼 2개(뒤로·계정)', R.menu.topBtns.length === 2, R.menu.topBtns);
    ck(w + ' 전체공지·개선 건의 2열 균등', R.menu.tools.length === 2 && R.menu.toolsSameRow && R.menu.toolsEqual, R.menu.tools);
    ck(w + ' 메뉴 가로 넘침 없음', R.menu.over, null);

    /* 2) 계정/메뉴 팝오버 */
    await page.click('#chAcctBtn'); await sleep(200);
    R.pop = await page.evaluate(() => {
      const m = document.getElementById('chAcctMenu');
      return {
        open: !!m && !m.hidden && getComputedStyle(m).display !== 'none',
        items: m ? Array.from(m.querySelectorAll('.ch-acc-mi')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()) : [],
        hov: m ? Array.from(m.querySelectorAll('.ch-acc-mi')).map((b) => ({ hov: b.matches(':hover'), bg: getComputedStyle(b).backgroundColor, foc: document.activeElement === b })) : [],
        ids: m ? Array.from(m.querySelectorAll('.ch-acc-mi')).map((b) => b.id) : [],
        aria: document.getElementById('chAcctBtn').getAttribute('aria-expanded'),
        inView: m ? (() => { const r = m.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; })() : false,
        mh: window.MH ? window.MH.count() : -1, over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1224_170_2_popover_${w}.png`);
    ck(w + ' 팝오버 열림 + 항목 4개(회원관리·내 정보·앱 설치·로그아웃)', R.pop.open && R.pop.items.length === 4 && R.pop.ids.indexOf('chAdminBtn') >= 0 && R.pop.items.join(',').indexOf('회원 관리') >= 0 && R.pop.items.join(',').indexOf('내 정보 변경') >= 0 && R.pop.items.join(',').indexOf('앱 설치') >= 0 && R.pop.items.join(',').indexOf('로그아웃') >= 0, R.pop);
    ck(w + ' 팝오버 화면 안에 들어옴', R.pop.inView && R.pop.over, R.pop);
    ck(w + ' 팝오버 열면 MH 등록', R.pop.mh === 1, R.pop.mh);
    /* 바깥 클릭(상단 바 제목) → 닫힘 */
    const scrRect = await page.evaluate(() => { const r = document.querySelector('.ch-screen').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.click(scrRect.x, scrRect.y); await sleep(200);
    R.popOut = await page.evaluate(() => ({ hidden: document.getElementById('chAcctMenu').hidden, aria: document.getElementById('chAcctBtn').getAttribute('aria-expanded'), mh: window.MH ? window.MH.count() : -1 }));
    ck(w + ' 바깥 클릭으로 닫힘', R.popOut.hidden && R.popOut.aria === 'false' && R.popOut.mh === 0, R.popOut);
    /* Escape → 닫힘 */
    await page.click('#chAcctBtn'); await sleep(150);
    await page.keyboard.press('Escape'); await sleep(200);
    R.popEsc = await page.evaluate(() => ({ hidden: document.getElementById('chAcctMenu').hidden, aria: document.getElementById('chAcctBtn').getAttribute('aria-expanded') }));
    ck(w + ' Escape 로 닫힘', R.popEsc.hidden && R.popEsc.aria === 'false', R.popEsc);
    /* 뒤로가기 → 닫힘 + 화면 유지 */
    await page.click('#chAcctBtn'); await sleep(150);
    await page.evaluate(() => history.back()); await sleep(400);
    R.popBack = await page.evaluate(() => ({ hidden: document.getElementById('chAcctMenu').hidden, mh: window.MH ? window.MH.count() : -1, tab: sessionStorage.getItem('church_hub_tab'), menu: document.querySelectorAll('.ch-menu-item').length }));
    ck(w + ' 뒤로가기로 팝오버만 닫힘', R.popBack.hidden && R.popBack.mh === 0 && R.popBack.tab === 'portal' && R.popBack.menu === 6, R.popBack);

    /* 팝오버 「회원 관리」로 이동 → 뒤로가기로 메뉴에 정상 복귀 */
    await page.click('#chAcctBtn'); await sleep(150);
    await page.click('#chAdminBtn'); await sleep(700);
    R.adminNav = await page.evaluate(() => ({ tab: sessionStorage.getItem('church_hub_tab'), screen: document.querySelector('.ch-screen') ? document.querySelector('.ch-screen').textContent.trim() : '', mh: window.MH ? window.MH.count() : -1, st: history.state }));
    await page.evaluate(() => history.back()); await sleep(600);
    R.adminBack = await page.evaluate(() => ({ tab: sessionStorage.getItem('church_hub_tab'), items: document.querySelectorAll('.ch-menu-item').length, screen: document.querySelector('.ch-screen') ? document.querySelector('.ch-screen').textContent.trim() : '' }));
    ck(w + ' 팝오버 「회원 관리」 이동 + 뒤로가기로 메뉴 복귀', R.adminNav.tab === 'members' && R.adminNav.screen === '회원 관리' && R.adminBack.tab === 'portal' && R.adminBack.items === 6, { nav: R.adminNav, back: R.adminBack });
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'portal'); if (window.CH && window.CH.hubView) window.CH.hubView(); });
    await sleep(500);

    /* 3) 교사모임 → 교제록 */
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.teacher'); if (m) m.click(); });
    await sleep(700);
    R.teacher = await page.evaluate(() => {
      const scr = document.querySelector('.ch-screen');
      return {
        screen: scr ? scr.textContent.trim() : '', screenCut: scr ? scr.scrollWidth > scr.clientWidth + 1 : true,
        acctText: document.querySelector('.ch-acc-btn') ? document.querySelector('.ch-acc-btn').textContent.replace(/\s+/g, ' ').trim() : '',
        nameCut: (() => { const n = document.querySelector('.ch-acc-nm'); return n ? n.scrollWidth > n.clientWidth + 1 : true; })(),
        h2: !!document.querySelector('.ch-h2'),
        tabs: Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('교제록') >= 0); if (b) b.click(); });
    await sleep(350);
    R.fell = await page.evaluate(() => ({
      tab: sessionStorage.getItem('church_tchr_tab'),
      cards: document.querySelectorAll('.ch-tf-card').length,
      h2: !!document.querySelector('.ch-h2'),
      search: !!document.querySelector('.ch-tf-tools .ch-tf-search'),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, `1224_170_3_fellowship_${w}.png`);
    ck(w + ' 교사모임 상단 제목 안 잘림', R.teacher.screen.indexOf('교사모임') >= 0 && !R.teacher.screenCut, R.teacher);
    ck(w + ' 교사모임 계정 이름 안 잘림', !R.teacher.nameCut && R.teacher.acctText.indexOf('최성영') >= 0, R.teacher);
    ck(w + ' 교사모임 카드 안 중복 제목 없음', !R.teacher.h2 && !R.fell.h2, R.teacher);
    ck(w + ' 교제록 화면 열림 + 카드 표시', R.fell.tab === 'fellow' && R.fell.cards >= 1 && R.fell.search, R.fell);
    ck(w + ' 교사모임 가로 넘침 없음', R.teacher.over && R.fell.over, null);

    /* 4) 행사관리 — 기본 진입: 달력 펼침 */
    await page.evaluate(() => { const b = document.querySelector('.ch-top .ch-back'); if (b) b.click(); });
    await sleep(500);
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.event'); if (m) m.click(); });
    await sleep(700);
    R.ev = await page.evaluate(() => {
      const cal = document.querySelector('.ch-ev-calwrap');
      const btn = document.getElementById('chEvCal');
      const body = document.querySelector('.ch-card');
      const topLine = body ? body.querySelector('.ch-h2') : null;
      const total = document.body.innerText;
      const c25 = cal ? cal.querySelector('.ch-ev-cell[data-date="2026-12-25"]') : null;
      const holi = c25 ? c25.querySelector('.ch-ev-holi') : null;
      const bar = cal ? cal.querySelector('.ch-ev-bar[data-eid="u1"]') : null;
      const hr = holi ? holi.getBoundingClientRect() : null, br = bar ? bar.getBoundingClientRect() : null;
      const rulesBtn = cal ? Array.from(cal.querySelectorAll('div')).pop() : null;
      return {
        cal: !!cal, btnText: btn ? btn.textContent.trim() : '', btnPrimary: btn ? btn.className.indexOf('primary') >= 0 : false,
        screen: document.querySelector('.ch-screen') ? document.querySelector('.ch-screen').textContent.trim() : '',
        screenCut: (() => { const s = document.querySelector('.ch-screen'); return s ? s.scrollWidth > s.clientWidth + 1 : true; })(),
        h2: !!topLine,
        guidanceTop: total.indexOf('공동 행사는 유치부·초등부 함께 표시') >= 0 && total.indexOf('양쪽 화면에 모두 나타납니다') < 0,
        guidanceBottom: total.indexOf('칸 탭: 추가 · 막대 탭: 상세 · 밀기: 달 이동') >= 0 && total.indexOf('날짜 칸을 누르면 그 날 행사 추가') < 0,
        holidayName: holi ? holi.textContent.trim() : '', gap: (hr && br) ? (br.top - hr.bottom) : null,
        calTop: cal ? cal.getBoundingClientRect().top : -1,
        over: document.documentElement.scrollWidth <= innerWidth + 1,
        errs: 0
      };
    });
    await shot(page, `1224_170_4_event_default_${w}.png`);
    ck(w + ' 행사관리 기본 진입 시 달력 펼침', R.ev.cal && R.ev.btnText === '📋 목록' && R.ev.btnPrimary, R.ev);
    ck(w + ' 행사관리 상단 제목 「🎉 행사관리」 안 잘림', R.ev.screen.indexOf('행사관리') >= 0 && !R.ev.screenCut, R.ev.screen);
    ck(w + ' 행사관리 카드 안 중복 제목 없음', !R.ev.h2, null);
    ck(w + ' 위·아래 안내 문구 짧게 바뀜', R.ev.guidanceTop && R.ev.guidanceBottom, { t: R.ev.guidanceTop, b: R.ev.guidanceBottom });
    ck(w + ' 2026-12-25 성탄절과 막대 간격 ≥3px', R.ev.holidayName === '성탄절' && R.ev.gap !== null && R.ev.gap >= 3, R.ev.gap);
    ck(w + ' 행사관리 가로 넘침 없음', R.ev.over, null);

    /* 2027년 12월로 이동해 2027-12-25(대체공휴일 아님·성탄절) 칸 간격도 확인 */
    R.gap2027 = await page.evaluate(async () => {
      const nx = document.querySelector('.ch-ev-calwrap button[aria-label="다음 달"]');
      for (let i = 0; i < 12; i++) { const b = document.querySelector('.ch-ev-calwrap button[aria-label="다음 달"]'); if (!b) return { err: 'no next btn at ' + i, tab: sessionStorage.getItem('church_hub_tab'), hasCal: !!document.querySelector('.ch-ev-calwrap'), body: document.body.innerText.slice(0, 120) }; b.click(); await new Promise((r) => setTimeout(r, 30)); }
      const cal = document.querySelector('.ch-ev-calwrap');
      const lbl = cal ? cal.querySelector('b').textContent : '';
      const cell = cal ? cal.querySelector('.ch-ev-cell[data-date="2027-12-25"]') : null;
      const holi = cell ? cell.querySelector('.ch-ev-holi') : null;
      const bar = cal ? cal.querySelector('.ch-ev-bar[data-eid="u3"]') : null;
      const hr = holi ? holi.getBoundingClientRect() : null, br = bar ? bar.getBoundingClientRect() : null;
      return { lbl, name: holi ? holi.textContent.trim() : '', gap: (hr && br) ? (br.top - hr.bottom) : null, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(w + ' 2027-12-25 성탄절과 막대 간격 ≥3px', R.gap2027.lbl === '2027년 12월' && R.gap2027.name === '성탄절' && R.gap2027.gap !== null && R.gap2027.gap >= 3, R.gap2027);
    /* 토글: 📋 목록 → 달력 접기, 📆 달력 → 다시 펼침 */
    R.toggle = await page.evaluate(async () => {
      const b = document.getElementById('chEvCal');
      b.click(); await new Promise((r) => setTimeout(r, 120));
      const off = { cal: !!document.querySelector('.ch-ev-calwrap'), text: b.textContent.trim() };
      b.click(); await new Promise((r) => setTimeout(r, 120));
      const on = { cal: !!document.querySelector('.ch-ev-calwrap'), text: b.textContent.trim() };
      return { off, on };
    });
    ck(w + ' 달력/목록 토글 동작', !R.toggle.off.cal && R.toggle.off.text === '📆 달력' && R.toggle.on.cal && R.toggle.on.text === '📋 목록', R.toggle);

    await page.close();
  }

  /* 일반 교사: 팝오버에 회원 관리 없음 · 📢 전체공지 없음 · 💡 개선 건의만 1열 */
  {
    const page = await openPortal(390, 844, 'teacher');
    await page.click('#chAcctBtn'); await sleep(200);
    const tch = await page.evaluate(() => ({
      items: Array.from(document.querySelectorAll('#chAcctMenu .ch-acc-mi')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
      admin: !!document.getElementById('chAdminBtn'),
      notice: !!document.getElementById('chNoticeAdminBtn'),
      tools: Array.from(document.querySelectorAll('.ch-nav-tools button')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    report.teacher = tch;
    ck('일반 교사 팝오버: 회원 관리 없음 + 나머지 3개', !tch.admin && tch.items.length === 3 && tch.items.join(',').indexOf('내 정보 변경') >= 0 && tch.items.join(',').indexOf('앱 설치') >= 0 && tch.items.join(',').indexOf('로그아웃') >= 0, tch);
    ck('일반 교사: 전체공지 없음 · 개선 건의만', !tch.notice && tch.tools.length === 1 && tch.tools[0].indexOf('개선 건의') >= 0 && tch.over, tch);
    await shot(page, '1224_170_5_teacher_popover_390.png');
    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  ck('콘솔 에러 0', realErrors.length === 0, realErrors.slice(0, 5));
  report.bad = bad;
  fs.writeFileSync(path.join(OUT, 'report_1224_170.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ bad, errors: report.errors.slice(0, 5), shots: report.shots.length }, null, 2));
  await browser.close();
  srv.close();
  process.exit(bad.length ? 1 : 0);
})();
