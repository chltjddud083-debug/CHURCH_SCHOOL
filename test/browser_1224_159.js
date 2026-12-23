// 1224-159 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 유초등부 메뉴 「교사 출석체크」 → 「교사모임」
//  · 교사모임 안에 새 서브탭 「교제록」: 🐥 유치부 / 🎒 초등부 분리 · 상단 검색창 + 「+ 새 기록」 한 줄(날짜 범위 없음)
//  · 목록 카드 기본 접힘 → 누르면 펼침(참석 교사·본문 줄바꿈·수정/삭제)
//  · 새 기록 모달(window.MH): 뒤로가기로 닫힘 · 참석자 칩 부서 연동 · 저장/수정/삭제
//  · 보기 전용 계정: + 새 기록·수정·삭제 없음, 열람·펼침만
// usage: node test/browser_1224_159.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1224_159');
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
  u_ro: { name: '보기교사', role: 'teacher', dept: '초등부', uid: 'uidro', tid: 'te7', scope: 'all', perms: { elem: 'view', event: 'view', teacher: 'view' }, createdAt: 4 }
};
const FELL = {
  fk1: { dept: 'kinder', date: '2026-12-16', title: '유치부 교사 교제의 밤', attendees: ['tk1', 'tk2'], content: '함께 나눈 은혜\n기도제목: 아이들 건강', author: '최성영', authorKey: 'u_owner', createdAt: 1000 },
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
      ? { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }
      : who === 'ro'
        ? { key: 'u_ro', name: '보기교사', role: 'teacher', dept: '초등부', tid: 'te7', scope: 'all', perms: { elem: 'view', event: 'view', teacher: 'view' } }
        : { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'all', perms: { elem: 'edit', teacher: 'edit' } };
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
    const ov = (page) => document.documentElement.scrollWidth <= innerWidth + 1;

    /* 1) 메뉴: 교사 출석체크 → 교사모임 */
    R.menu = await page.evaluate(() => {
      const m = document.querySelector('.ch-menu-item.teacher .nm');
      return { text: m ? m.textContent.replace(/\s+/g, ' ').trim() : '', all: Array.from(document.querySelectorAll('.ch-menu-item .nm')).map((e) => e.textContent.replace(/\s+/g, ' ').trim()), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, `1224_159_1_menu_teacher_${w}.png`);

    /* 2) 교사모임 열기 → 서브탭 4개(… · 교제록) */
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.teacher'); if (m) m.click(); });
    await sleep(900);
    R.view = await page.evaluate(() => ({
      tab: sessionStorage.getItem('church_hub_tab'),
      h2: (document.querySelector('.ch-h2') || {}).textContent || '',
      tabs: Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
      fellowTab: !!Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((b) => b.textContent.indexOf('교제록') >= 0),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('교제록') >= 0); if (b) b.click(); });
    await sleep(300);

    /* 3) 교제록 접힘: 유치부 서브탭 · 검색+새 기록 한 줄 · 날짜 범위 없음 · 카드 기본 접힘 */
    R.collapsed = await page.evaluate(() => {
      const tools = document.querySelector('.ch-tf-tools');
      const s = tools ? tools.querySelector('.ch-tf-search') : null, n = tools ? tools.querySelector('#chTfNew') : null;
      const sb = s ? s.getBoundingClientRect() : null, nb = n ? n.getBoundingClientRect() : null;
      const cards = Array.from(document.querySelectorAll('.ch-tf-card'));
      return {
        tab: sessionStorage.getItem('church_tchr_tab'),
        div: sessionStorage.getItem('church_tchr_fell_div'),
        subs: Array.from(document.querySelectorAll('.ch-tf-div .ch-btn')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
        subActive: (document.querySelector('.ch-tf-div .ch-btn.primary') || {}).textContent || '',
        search: !!s, searchType: s ? s.type : '', newBtn: n ? n.textContent.trim() : '',
        sameRow: !!(sb && nb && Math.abs(sb.top - nb.top) < 8 && nb.right <= innerWidth + 1),
        dateInputs: tools ? tools.querySelectorAll('input[type="date"]').length : -1,
        cards: cards.length,
        collapsed: cards.every((c) => c.className.indexOf('collapsed') >= 0 && c.querySelector('.ch-tf-detail').hidden === true && c.querySelector('.ch-tf-chev').textContent === '▾'),
        summary: cards[0] ? cards[0].querySelector('.ch-tf-sum').textContent.replace(/\s+/g, ' ').trim() : '',
        hasKinder: document.querySelector('.ch-tf-list').textContent.indexOf('유치부 교사 교제의 밤') >= 0,
        hasElem: document.querySelector('.ch-tf-list').textContent.indexOf('초등부 교사 모임') >= 0,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1224_159_2_fellowship_collapsed_${w}.png`);

    /* 4) 카드 탭 → 펼침(참석 명단·본문 줄바꿈·수정/삭제) */
    await page.evaluate(() => { const c = document.querySelector('.ch-tf-card .ch-tf-sum'); if (c) c.click(); });
    await sleep(200);
    R.open = await page.evaluate(() => {
      const c = document.querySelector('.ch-tf-card');
      const body = c ? c.querySelector('.ch-tf-body') : null;
      return {
        open: !!c && c.className.indexOf('open') >= 0 && c.querySelector('.ch-tf-detail').hidden === false,
        chev: c ? c.querySelector('.ch-tf-chev').textContent : '',
        atts: c ? c.querySelector('.ch-tf-atts').textContent.replace(/\s+/g, ' ').trim() : '',
        body: body ? body.textContent : '', ws: body ? getComputedStyle(body).whiteSpace : '',
        editBtn: !!(c && Array.from(c.querySelectorAll('button')).find((b) => b.textContent.indexOf('수정') >= 0)),
        delBtn: !!(c && Array.from(c.querySelectorAll('button')).find((b) => b.textContent.indexOf('삭제') >= 0)),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1224_159_3_fellowship_open_${w}.png`);

    /* 초등부 서브탭 분리 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tf-div .ch-btn')).find((x) => x.textContent.indexOf('초등부') >= 0); if (b) b.click(); });
    await sleep(250);
    R.elem = await page.evaluate(() => ({
      div: sessionStorage.getItem('church_tchr_fell_div'),
      cards: document.querySelectorAll('.ch-tf-card').length,
      text: (document.querySelector('.ch-tf-list') || {}).textContent || '',
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tf-div .ch-btn')).find((x) => x.textContent.indexOf('유치부') >= 0); if (b) b.click(); });
    await sleep(250);

    /* 5) + 새 기록 모달 */
    await page.evaluate(() => { const b = document.getElementById('chTfNew'); if (b) b.click(); });
    await sleep(300);
    R.modal = await page.evaluate(() => {
      const m = document.querySelector('.ch-tf-ov'), f = m ? m.querySelector('.ch-tf-form') : null;
      return {
        open: !!m, modalClass: m ? m.className : '', mh: window.MH ? window.MH.count() : -1, hist: !!(history.state && history.state.mh === 1),
        dept: f ? f.querySelector('#chTfDept').value : '',
        chips: f ? Array.from(f.querySelectorAll('.ch-tf-chip')).map((c) => c.textContent.trim()) : [],
        title: f ? (f.querySelector('#chTfTitle') || {}).placeholder || '' : '',
        hasDate: !!(f && f.querySelector('#chTfDate')), hasContent: !!(f && f.querySelector('#chTfContent')),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1224_159_4_new_modal_${w}.png`);

    /* 뒤로가기(popstate) → 모달만 닫힘 */
    await page.evaluate(() => { history.back(); });
    await sleep(450);
    R.back = await page.evaluate(() => ({
      modal: !!document.querySelector('.ch-tf-ov'), list: !!document.querySelector('.ch-tf-list'),
      mh: window.MH ? window.MH.count() : -1, tab: sessionStorage.getItem('church_tchr_tab'),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));

    /* 다시 열어 작성 → 저장 → 목록에 기본 접힘 카드로 추가 */
    await page.evaluate(() => { const b = document.getElementById('chTfNew'); if (b) b.click(); });
    await sleep(250);
    R.save = await page.evaluate(async () => {
      const f = document.querySelector('.ch-tf-ov .ch-tf-form');
      Array.from(f.querySelectorAll('button')).find((b) => b.textContent.indexOf('전체 선택') >= 0).click();
      return true;
    }).catch(() => false);
    await page.evaluate(() => {
      const f = document.querySelector('.ch-tf-ov .ch-tf-form');
      const chips = Array.from(f.querySelectorAll('.ch-tf-chip'));
      /* 김로운(tk2)만 남기고 김유치(tk1) 해제 */
      const k = f.querySelector('.ch-tf-chip[data-tid="tk1"]'); if (k) k.click();
      f.querySelector('#chTfDate').value = '2026-12-17';
      f.querySelector('#chTfTitle').value = 'E2E 새 교제록';
      f.querySelector('#chTfContent').value = '첫 줄\n둘째 줄';
      f.querySelector('#chTfSave').click();
    });
    await sleep(600);
    R.saved = await page.evaluate(() => {
      const db = (window.__db.church_teacher_fellowship || {});
      const ids = Object.keys(db).filter((k) => k !== 'fk1' && k !== 'fe1');
      const r = ids.length === 1 ? db[ids[0]] : null;
      const cards = Array.from(document.querySelectorAll('.ch-tf-card'));
      const nc = cards.find((c) => c.textContent.indexOf('E2E 새 교제록') >= 0);
      return {
        modal: !!document.querySelector('.ch-tf-ov'), mh: window.MH ? window.MH.count() : -1,
        n: ids.length, rec: r, id: ids[0] || '',
        cards: cards.length, newCollapsed: !!(nc && nc.className.indexOf('collapsed') >= 0 && nc.querySelector('.ch-tf-detail').hidden === true),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });

    /* 수정 */
    await page.evaluate(() => {
      const c = Array.from(document.querySelectorAll('.ch-tf-card')).find((x) => x.textContent.indexOf('E2E 새 교제록') >= 0);
      if (c) { c.querySelector('.ch-tf-sum').click(); }
    });
    await sleep(200);
    await page.evaluate(() => {
      const c = Array.from(document.querySelectorAll('.ch-tf-card')).find((x) => x.textContent.indexOf('E2E 새 교제록') >= 0);
      const b = c ? Array.from(c.querySelectorAll('button')).find((x) => x.textContent.indexOf('수정') >= 0) : null;
      if (b) b.click();
    });
    await sleep(300);
    R.editOpen = await page.evaluate(() => {
      const f = document.querySelector('.ch-tf-ov .ch-tf-form');
      return { open: !!f, title: f ? f.querySelector('#chTfTitle').value : '', date: f ? f.querySelector('#chTfDate').value : '', on: f ? f.querySelectorAll('.ch-tf-chip.on').length : -1, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await page.evaluate(() => {
      const f = document.querySelector('.ch-tf-ov .ch-tf-form');
      f.querySelector('#chTfTitle').value = 'E2E 새 교제록(수정)';
      f.querySelector('#chTfSave').click();
    });
    await sleep(600);
    R.edited = await page.evaluate(() => {
      const db = (window.__db.church_teacher_fellowship || {});
      const ids = Object.keys(db).filter((k) => k !== 'fk1' && k !== 'fe1');
      const r = ids.length === 1 ? db[ids[0]] : null;
      const cards = Array.from(document.querySelectorAll('.ch-tf-card'));
      const nc = cards.find((c) => c.textContent.indexOf('E2E 새 교제록(수정)') >= 0);
      return { modal: !!document.querySelector('.ch-tf-ov'), n: Object.keys(db).length, title: r ? r.title : '', updated: !!(r && r.updatedAt), authorKey: r ? r.authorKey : '', card: !!nc, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });

    /* 삭제 */
    await page.evaluate(() => {
      const c = Array.from(document.querySelectorAll('.ch-tf-card')).find((x) => x.textContent.indexOf('E2E 새 교제록(수정)') >= 0);
      if (c) { if (c.className.indexOf('open') < 0) c.querySelector('.ch-tf-sum').click(); }
    });
    await sleep(200);
    await page.evaluate(() => {
      const c = Array.from(document.querySelectorAll('.ch-tf-card')).find((x) => x.textContent.indexOf('E2E 새 교제록(수정)') >= 0);
      const b = c ? Array.from(c.querySelectorAll('button')).find((x) => x.textContent.indexOf('삭제') >= 0) : null;
      if (b) b.click();
    });
    await sleep(600);
    R.deleted = await page.evaluate(() => ({
      n: Object.keys(window.__db.church_teacher_fellowship || {}).length,
      cards: document.querySelectorAll('.ch-tf-card').length,
      gone: document.querySelector('.ch-tf-list').textContent.indexOf('E2E 새 교제록') < 0,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));

    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    ck(R.menu.text === '교사모임' && R.menu.all.indexOf('교사 출석체크') < 0 && R.menu.over, '메뉴 명칭 이상 ' + JSON.stringify(R.menu));
    ck(R.view.tab === 'teacher' && R.view.h2 === '교사모임' && R.view.tabs.length === 4 && R.view.fellowTab && R.view.over, '교사모임 화면 이상 ' + JSON.stringify(R.view));
    ck(R.collapsed.tab === 'fellow' && R.collapsed.subs.length === 2 && R.collapsed.subs[0].indexOf('유치부 교제록') >= 0 && R.collapsed.subs[1].indexOf('초등부 교제록') >= 0 && R.collapsed.subActive.indexOf('유치부') >= 0 && R.collapsed.search && R.collapsed.searchType === 'search' && R.collapsed.newBtn === '+ 새 기록' && R.collapsed.sameRow && R.collapsed.dateInputs === 0 && R.collapsed.cards === 1 && R.collapsed.collapsed && R.collapsed.hasKinder && !R.collapsed.hasElem && R.collapsed.over, '교제록 접힘 이상 ' + JSON.stringify(R.collapsed));
    ck(R.open.open && R.open.chev === '▴' && R.open.atts.indexOf('김유치') >= 0 && R.open.atts.indexOf('김로운') >= 0 && R.open.body === '함께 나눈 은혜\n기도제목: 아이들 건강' && R.open.ws === 'pre-wrap' && R.open.editBtn && R.open.delBtn && R.open.over, '교제록 펼침 이상 ' + JSON.stringify(R.open));
    ck(R.elem.div === 'elem' && R.elem.cards === 1 && R.elem.text.indexOf('초등부 교사 모임') >= 0 && R.elem.text.indexOf('유치부 교사 교제의 밤') < 0 && R.elem.over, '초등부 서브탭 이상 ' + JSON.stringify(R.elem));
    ck(R.modal.open && R.modal.modalClass.indexOf('ch-tf-ov') >= 0 && R.modal.mh === 1 && R.modal.hist && R.modal.dept === 'kinder' && R.modal.chips.length === 2 && R.modal.hasDate && R.modal.hasContent && R.modal.over, '새 기록 모달 이상 ' + JSON.stringify(R.modal));
    ck(!R.back.modal && R.back.list && R.back.mh === 0 && R.back.tab === 'fellow' && R.back.over, '뒤로가기 닫힘 이상 ' + JSON.stringify(R.back));
    ck(!R.saved.modal && R.saved.mh === 0 && R.saved.n === 1 && R.saved.rec && R.saved.rec.dept === 'kinder' && R.saved.rec.date === '2026-12-17' && R.saved.rec.title === 'E2E 새 교제록' && R.saved.rec.content === '첫 줄\n둘째 줄' && Array.isArray(R.saved.rec.attendees) && R.saved.rec.attendees.length === 1 && R.saved.rec.attendees[0] === 'tk2' && R.saved.rec.author === '최성영' && R.saved.rec.authorKey === 'u_owner' && R.saved.cards === 2 && R.saved.newCollapsed && R.saved.over, '저장 이상 ' + JSON.stringify(R.saved));
    ck(R.editOpen.open && R.editOpen.title === 'E2E 새 교제록' && R.editOpen.date === '2026-12-17' && R.editOpen.on === 1 && R.editOpen.over, '수정 모달 이상 ' + JSON.stringify(R.editOpen));
    ck(!R.edited.modal && R.edited.n === 3 && R.edited.title === 'E2E 새 교제록(수정)' && R.edited.updated && R.edited.authorKey === 'u_owner' && R.edited.card && R.edited.over, '수정 저장 이상 ' + JSON.stringify(R.edited));
    ck(R.deleted.n === 2 && R.deleted.cards === 1 && R.deleted.gone && R.deleted.over, '삭제 이상 ' + JSON.stringify(R.deleted));
    await page.close();
  }

  /* 보기 전용 교사: 열람·펼침만, + 새 기록·수정·삭제 없음 */
  {
    const key = 'ro-390x844';
    const page = await openPortal(390, 844, 'ro');
    const R = report.sizes[key] = {};
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.teacher'); if (m) m.click(); });
    await sleep(900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('교제록') >= 0); if (b) b.click(); });
    await sleep(300);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tf-div .ch-btn')).find((x) => x.textContent.indexOf('초등부') >= 0); if (b) b.click(); });
    await sleep(250);
    R.ro = await page.evaluate(() => {
      const hasNew = !!document.getElementById('chTfNew');
      const c = document.querySelector('.ch-tf-card');
      if (c) c.querySelector('.ch-tf-sum').click();
      const c2 = document.querySelector('.ch-tf-card');
      return {
        h2: (document.querySelector('.ch-h2') || {}).textContent || '', hasNew, cards: document.querySelectorAll('.ch-tf-card').length,
        open: !!(c2 && c2.className.indexOf('open') >= 0 && c2.querySelector('.ch-tf-detail').hidden === false),
        text: c2 ? c2.querySelector('.ch-tf-detail').textContent.replace(/\s+/g, ' ').trim() : '',
        editBtn: !!(c2 && Array.from(c2.querySelectorAll('button')).find((b) => b.textContent.indexOf('수정') >= 0)),
        delBtn: !!(c2 && Array.from(c2.querySelectorAll('button')).find((b) => b.textContent.indexOf('삭제') >= 0)),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, '1224_159_5_readonly_390.png');
    if (R.ro.h2 !== '교사모임' || R.ro.hasNew || R.ro.cards !== 1 || !R.ro.open || R.ro.text.indexOf('학기 마무리 나눔') < 0 || R.ro.editBtn || R.ro.delBtn || !R.ro.over) bad.push(key + ' 보기 전용 이상 ' + JSON.stringify(R.ro));
    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots.map((p) => path.basename(p)) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1224_159.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close(); await browser.close();
  process.exit(out.ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
