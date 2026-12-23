// 1223-157/158 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 메인 홈(portal): '📅 다가오는 일정 (2주)' 카드가 보이지 않는다 (1223-158 사용자 요청으로 제거)
//  · 행사관리 달력: 네이버 캘린더식 7열 통합 격자 — 날짜 숫자·공휴일·일정 막대가 같은 칸 안에 · 주 단위 연속 막대
//  · 행사 추가·수정: 인라인 폼이 아니라 팝업(모달) · 브라우저 뒤로가기로 닫힘 · 저장 시 카드 갱신
//  · 빈 칸 클릭 → 그 날짜로 행사 추가 팝업 · 날짜 팝업(공휴일 배지 + ＋ 이 날 행사 추가)
//  · 보기 전용 교사: 빈 칸 안내만 · 팝업에 추가 버튼 없음
// usage: node test/browser_1223_157.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1223_157');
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
const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const NOW = new Date();
const TODAY = ymd(NOW);
const addDays = (n) => { const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate()); d.setDate(d.getDate() + n); return ymd(d); };
const D2 = addDays(2), D4 = addDays(4), D1 = addDays(1), D8 = addDays(8), D11 = addDays(11), D13 = addDays(13), D20 = addDays(20);
const DEC = (TODAY.slice(0, 7) === '2026-12');
const DATES = { D1, D2, D4, D8, D11, D13, D20 };

const TEACHERS = {
  _init: 1,
  te3: { dept: 'elem', grade: '3학년', name: '위하영', phone: '010-0000-0003', cids: ['c1'] },
  te7: { dept: 'elem', grade: '5,6학년(남)', name: '손탁안', cids: ['c2'] },
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te7'] }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 },
  u_ro: { name: '보기교사', role: 'teacher', dept: '초등부', uid: 'uidro', tid: 'te7', scope: 'all', perms: { elem: 'view', event: 'view' }, createdAt: 4 }
};
const EVENTS = {
  u1: { title: '연말 수련회', start: D2, end: D4, divs: { elem: 1, kinder: 1 }, place: '순천교회', note: '여러 날 일정' },
  u2: { title: '성탄 예배', start: D2, divs: { elem: 1 } },
  u3: { title: '송년 기도회', start: D8, divs: { elem: 1 } },
  u4: { title: '신년 예배', start: D11, divs: { elem: 1, kinder: 1 } },
  u5: { title: '겨울 캠프', start: D13, divs: { elem: 1 } },
  u6: { title: '유치부 크리스마스', start: D1, divs: { kinder: 1 } },
  u7: { title: '먼 봄 행사', start: D20, divs: { elem: 1 } }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1' } },
  church_stu_kinder: {},
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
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
  const report = { today: TODAY, sizes: {}, errors: [], shots: [] };
  const bad = [];

  const seed = (who) => {
    const u = who === 'owner'
      ? { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }
      : who === 'ro'
        ? { key: 'u_ro', name: '보기교사', role: 'teacher', dept: '초등부', tid: 'te7', scope: 'all', perms: { elem: 'view', event: 'view' } }
        : { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'all', perms: { elem: 'edit', event: 'edit' } };
    sessionStorage.setItem('church_user', JSON.stringify(u));
    try { localStorage.setItem('ch_push_intro_' + u.key, '1'); } catch (e) {}   /* 폰 알림 안내 팝업이 모달 레이어를 차지하지 않게 */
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

    /* 1) 메인 홈(portal): '📅 다가오는 일정 (2주)' 카드가 보이지 않는다 (1223-158 사용자 요청) */
    R.home = await page.evaluate(() => ({
      hasCard: !!document.getElementById('chUpcomingEvents'),
      hasUpcard: !!document.querySelector('.ch-upcard'),
      hasSum: !!document.getElementById('chUpSum'),
      menuItems: document.querySelectorAll('.ch-menu-item').length,
      textHasUpcoming: document.body.textContent.indexOf('다가오는 일정') >= 0,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, `1223_157_1_home_no_upcoming_${w}.png`);

    /* 2) 메뉴에서 행사관리 탭 이동 */
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.event'); if (m) m.click(); });
    await sleep(700);
    R.eventTab = await page.evaluate(() => ({
      tab: sessionStorage.getItem('church_hub_tab'), card: !!document.getElementById('ev-card-u3'), calBtn: !!document.getElementById('chEvCal'),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));

    /* 3) 카드 「수정」 → 인라인 폼이 아니라 팝업(모달) · 뒤로가기로 닫힘 · 다시 열어 수정 저장 */
    const openEdit = async (eid) => {
      await page.evaluate((id) => {
        const c = document.getElementById('ev-card-' + id);
        const b = c ? Array.from(c.querySelectorAll('button')).find((x) => x.textContent.trim() === '수정') : null;
        if (b) b.click();
      }, eid);
      await sleep(300);
    };
    await openEdit('u3');
    R.editModal = await page.evaluate(() => {
      const ov = document.querySelector('.ch-ev-formov');
      const f = ov ? ov.querySelector('.ch-form') : null;
      return {
        open: !!ov, inModal: !!f, inlineForms: document.querySelectorAll('.ch-list .ch-form, .ch-ev-calwrap .ch-form').length,
        head: f ? f.querySelector('.ch-ev-form-hd').textContent.replace(/\s+/g, ' ').trim() : '',
        titleVal: f ? f.querySelectorAll('input.ch-input')[0].value : '',
        fixed: ov ? getComputedStyle(ov).position : '', z: ov ? getComputedStyle(ov).zIndex : '',
        hist: !!(history.state && history.state.mh === 1), mh: window.MH ? window.MH.count() : -1,
        closeBtn: !!(f && f.querySelector('#chEvFormClose')),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1223_157_2_edit_modal_${w}.png`);

    /* 브라우저 뒤로가기(popstate) → 팝업만 닫히고 행사관리 화면 유지 */
    await page.evaluate(() => { history.back(); });
    await sleep(450);
    R.backClose = await page.evaluate(() => ({
      modal: !!document.querySelector('.ch-ev-formov'), sheet: !!document.querySelector('.ch-ev-sheet'),
      eventView: !!document.getElementById('chEvCal') && !!document.getElementById('ev-card-u3'),
      mh: window.MH ? window.MH.count() : -1,
      tab: sessionStorage.getItem('church_hub_tab'), over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, `1223_157_3_after_back_${w}.png`);

    /* 다시 열어 제목 수정 → 저장하면 카드에 반영되고 팝업이 닫힌다 */
    await openEdit('u3');
    await page.evaluate(() => {
      const f = document.querySelector('.ch-ev-formov .ch-form');
      if (!f) return;
      f.querySelectorAll('input.ch-input')[0].value = '송년 기도회(수정)';
      const b = Array.from(f.querySelectorAll('button')).find((x) => x.textContent.trim() === '저장');
      if (b) b.click();
    });
    await sleep(500);
    R.editSave = await page.evaluate(() => ({
      modal: !!document.querySelector('.ch-ev-formov'),
      card: document.getElementById('ev-card-u3') ? document.getElementById('ev-card-u3').textContent.replace(/\s+/g, ' ').trim() : '',
      dbTitle: window.__db && window.__db.church_events && window.__db.church_events.u3 ? window.__db.church_events.u3.title : '',
      mh: window.MH ? window.MH.count() : -1,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));

    /* 4) 달력 열기: 주 단위 연속 막대 · 일/토 · 공휴일 · 말줄임 없음 */
    await page.evaluate(() => document.getElementById('chEvCal').click());
    await sleep(350);
    R.calendar = await page.evaluate((dt) => {
      const cal = document.querySelector('.ch-ev-calwrap');
      if (!cal) return { exists: false };
      const bar = cal.querySelector('.ch-ev-bar[data-eid="u1"]');
      const bar2 = cal.querySelector('.ch-ev-bar[data-eid="u2"]');
      const bars = Array.from(cal.querySelectorAll('.ch-ev-bar[data-eid="u1"]')).map((b) => ({ date: b.dataset.date, gc: b.style.gridColumn, cls: b.className }));
      const cs = bar ? getComputedStyle(bar) : null;
      const holi = cal.querySelector('.ch-ev-cell.holiday .ch-ev-holi');
      const hcs = holi ? getComputedStyle(holi) : null;
      const numCs = holi ? getComputedStyle(holi.previousElementSibling) : null;
      const sunCs = cal.querySelector('.ch-ev-dow2.sun') ? getComputedStyle(cal.querySelector('.ch-ev-dow2.sun')) : null;
      const satCs = cal.querySelector('.ch-ev-dow2.sat') ? getComputedStyle(cal.querySelector('.ch-ev-dow2.sat')) : null;
      const c25 = document.querySelector('.ch-ev-cell[data-date="2026-12-25"]');
      const wk = cal.querySelector('.ch-ev-week');
      const b2r = bar2 ? bar2.getBoundingClientRect() : null, c25r = c25 ? c25.getBoundingClientRect() : null;
      return {
        exists: true, weeks: cal.querySelectorAll('.ch-ev-week').length,
        bars, bar2: bar2 ? { gc: bar2.style.gridColumn, gr: bar2.style.gridRow } : null,
        barText: bar ? bar.textContent : '', barOverflow: cs ? cs.textOverflow : '', barSize: cs ? cs.fontSize : '', barLS: cs ? cs.letterSpacing : '',
        holidayName: holi ? holi.textContent : '', holiSize: hcs ? hcs.fontSize : '', holiOverflow: hcs ? hcs.textOverflow : '', holiColor: hcs ? hcs.color : '', numColor: numCs ? numCs.color : '',
        c25: c25 ? { cls: c25.className, num: c25.querySelector('.ch-ev-num').textContent, numColor: getComputedStyle(c25.querySelector('.ch-ev-num')).color } : null,
        sunColor: sunCs ? sunCs.color : '', satColor: satCs ? satCs.color : '',
        weekPos: wk ? getComputedStyle(wk).position : '',
        cellRadius: c25 ? getComputedStyle(c25).borderRadius : '',
        cellBorderLeft: c25 ? getComputedStyle(c25).borderLeftWidth : '',
        inside: !!(b2r && c25r && b2r.top >= c25r.top - 0.5 && b2r.bottom <= c25r.bottom + 0.5 && b2r.left >= c25r.left - 1.5 && b2r.right <= c25r.right + 1.5),
        geom: b2r && c25r ? { top: Math.round(b2r.top - c25r.top), bottom: Math.round(c25r.bottom - b2r.bottom), left: Math.round(b2r.left - c25r.left), right: Math.round(c25r.right - b2r.right) } : null,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    }, DATES);
    await shot(page, `1223_157_4_calendar_${w}.png`);

    /* 4b) 달력 좌우 스와이프 → 달 이동 (왼쪽=다음 달, 오른쪽=이전 달) · 세로 스크롤 무시 */
    R.swipe = await page.evaluate(() => {
      const label = () => { const c = document.querySelector('.ch-ev-calwrap b'); return c ? c.textContent : ''; };
      const cls = () => { const wk = document.querySelector('.ch-ev-weeks'); return wk ? wk.className : ''; };
      const sw = (x1, y1, x2, y2) => {
        const el = document.querySelector('.ch-ev-calwrap');
        const mk = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
        el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk(x1, y1)], targetTouches: [mk(x1, y1)], changedTouches: [mk(x1, y1)] }));
        el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [mk(x2, y2)] }));
      };
      const before = label();
      sw(340, 300, 180, 310);
      const afterLeft = label(), clsLeft = cls();
      sw(180, 300, 340, 305);
      const backLabel = label(), clsRight = cls();
      sw(300, 200, 292, 420);
      const afterVert = label();
      return { before, afterLeft, clsLeft, backLabel, clsRight, afterVert, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, `1223_157_4b_calendar_after_swipe_${w}.png`);

    /* 5) 날짜 팝업(일정 있는 날): 공휴일 배지 + 이 날 행사 추가 */
    await page.evaluate(() => { const c = document.querySelector('.ch-ev-cell[data-date="2026-12-25"]'); if (c) c.click(); });
    await sleep(300);
    R.popup = await page.evaluate(() => {
      const sh = document.querySelector('.ch-ev-sheet');
      return {
        open: !!sh,
        text: sh ? sh.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
        badge: sh && sh.querySelector('.ch-ev-holi-badge') ? sh.querySelector('.ch-ev-holi-badge').textContent : '',
        badgeColor: sh && sh.querySelector('.ch-ev-holi-badge') ? getComputedStyle(sh.querySelector('.ch-ev-holi-badge')).color : '',
        addBtn: sh && sh.querySelector('#chEvDayAdd') ? sh.querySelector('#chEvDayAdd').textContent : '',
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1223_157_5_day_popup_${w}.png`);

    /* 6) 「＋ 이 날 행사 추가」 → 그 날짜(12/25)로 행사 추가 팝업 */
    await page.evaluate(() => { const b = document.getElementById('chEvDayAdd'); if (b) b.click(); });
    await sleep(300);
    R.addFromPopup = await page.evaluate(() => {
      const ov = document.querySelector('.ch-ev-formov');
      const f = ov ? ov.querySelector('.ch-form') : null;
      const edge = f ? f.querySelector('.ch-ev-day.edge') : null;
      return { sheetClosed: !document.querySelector('.ch-ev-sheet'), form: !!f, inModal: !!ov, range: f ? f.querySelector('.ch-ev-range').textContent : '', edge: edge ? edge.dataset.date : '', head: f ? f.querySelector('.ch-ev-form-hd').textContent.replace(/\s+/g, ' ').trim() : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, `1223_157_6_add_form_${w}.png`);
    await page.evaluate(() => { const f = document.querySelector('.ch-form'); if (f) { const b = Array.from(f.querySelectorAll('button')).find((x) => x.textContent.trim() === '취소'); if (b) b.click(); } });
    await sleep(200);
    R.addCancel = await page.evaluate(() => ({ modal: !!document.querySelector('.ch-ev-formov'), cal: !!document.querySelector('.ch-ev-calwrap') }));

    /* 7) 달력 빈 칸(12/22) 클릭 → 그 날짜로 추가 팝업 → ✕ 닫기 */
    await page.evaluate(() => { const c = document.querySelector('.ch-ev-cell[data-date="2026-12-22"]'); if (c) c.click(); });
    await sleep(250);
    R.emptyClick = await page.evaluate(() => {
      const ov = document.querySelector('.ch-ev-formov');
      const f = ov ? ov.querySelector('.ch-form') : null;
      const edge = f ? f.querySelector('.ch-ev-day.edge') : null;
      return { form: !!f, modal: !!ov, range: f ? f.querySelector('.ch-ev-range').textContent : '', edge: edge ? edge.dataset.date : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await page.evaluate(() => { const b = document.getElementById('chEvFormClose'); if (b) b.click(); });
    await sleep(200);
    R.emptyClose = await page.evaluate(() => ({ modal: !!document.querySelector('.ch-ev-formov'), cal: !!document.querySelector('.ch-ev-calwrap') }));

    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    ck(!R.home.hasCard && !R.home.hasUpcard && !R.home.hasSum && R.home.menuItems >= 5 && !R.home.textHasUpcoming && R.home.over, '메인 홈 다가오는 일정 제거 이상 ' + JSON.stringify(R.home));
    ck(R.eventTab.tab === 'event' && R.eventTab.card && R.eventTab.calBtn && R.eventTab.over, '행사관리 이동 이상 ' + JSON.stringify(R.eventTab));
    ck(R.editModal.open && R.editModal.inModal && R.editModal.inlineForms === 0 && R.editModal.head.indexOf('행사 수정') >= 0 && R.editModal.titleVal === '송년 기도회' && R.editModal.fixed === 'fixed' && R.editModal.hist && R.editModal.mh === 1 && R.editModal.closeBtn && R.editModal.over, '수정 팝업 이상 ' + JSON.stringify(R.editModal));
    ck(!R.backClose.modal && !R.backClose.sheet && R.backClose.eventView && R.backClose.mh === 0 && R.backClose.tab === 'event' && R.backClose.over, '뒤로가기 닫힘 이상 ' + JSON.stringify(R.backClose));
    ck(!R.editSave.modal && R.editSave.card.indexOf('송년 기도회(수정)') >= 0 && R.editSave.dbTitle === '송년 기도회(수정)' && R.editSave.mh === 0 && R.editSave.over, '수정 저장 이상 ' + JSON.stringify(R.editSave));
    ck(R.calendar.exists && R.calendar.weeks >= 4 && R.calendar.barText === '연말 수련회' && R.calendar.barOverflow === 'clip' && /^9(\.5)?px$/.test(R.calendar.barSize) && R.calendar.barLS !== 'normal', '달력 막대 스타일 이상 ' + JSON.stringify(R.calendar));
    ck(R.calendar.bars.length === 2 && R.calendar.bars[0].gc === '6 / span 2' && R.calendar.bars[0].cls.indexOf('cont-r') >= 0 && R.calendar.bars[1].gc === '1 / span 1' && R.calendar.bars[1].cls.indexOf('cont-l') >= 0, '주 단위 연속 막대 이상 ' + JSON.stringify(R.calendar.bars));
    ck(R.calendar.bar2 && R.calendar.bar2.gc === '6 / span 1' && R.calendar.bar2.gr === '2', '겹침 레인 이상 ' + JSON.stringify(R.calendar.bar2));
    ck(R.calendar.sunColor === 'rgb(220, 38, 38)' && R.calendar.satColor === 'rgb(37, 99, 235)', '요일 색 이상 ' + R.calendar.sunColor + '/' + R.calendar.satColor);
    ck(R.calendar.weekPos === 'relative' && R.calendar.cellRadius === '0px' && R.calendar.cellBorderLeft === '0px' && R.calendar.inside, '달력 통합 격자(막대가 날짜 칸 안에) 이상 ' + JSON.stringify({ weekPos: R.calendar.weekPos, cellRadius: R.calendar.cellRadius, cellBorderLeft: R.calendar.cellBorderLeft, inside: R.calendar.inside, geom: R.calendar.geom }));
    if (DEC) {
      ck(R.calendar.holidayName === '성탄절' && R.calendar.holiSize === '8px' && R.calendar.holiOverflow === 'clip' && R.calendar.holiColor === 'rgb(220, 38, 38)' && R.calendar.c25 && R.calendar.c25.cls.indexOf('holiday') >= 0 && R.calendar.c25.numColor === 'rgb(220, 38, 38)', '공휴일 표시 이상 ' + JSON.stringify(R.calendar));
    }
    ck(R.calendar.over, '달력 가로 넘침');
    ck(R.swipe.before === '2026년 12월' && R.swipe.afterLeft === '2027년 1월' && R.swipe.clsLeft.indexOf('ch-ev-slide-next') >= 0 && R.swipe.backLabel === '2026년 12월' && R.swipe.clsRight.indexOf('ch-ev-slide-prev') >= 0 && R.swipe.afterVert === '2026년 12월' && R.swipe.over, '달력 스와이프 달 이동 이상 ' + JSON.stringify(R.swipe));
    ck(R.popup.open && (DEC ? R.popup.badge === '성탄절' && R.popup.badgeColor === 'rgb(220, 38, 38)' : true) && R.popup.addBtn === '＋ 이 날 행사 추가' && R.popup.text.indexOf('연말 수련회') >= 0 && R.popup.text.indexOf('성탄 예배') >= 0 && R.popup.over, '날짜 팝업 이상 ' + JSON.stringify(R.popup));
    ck(R.addFromPopup.sheetClosed && R.addFromPopup.form && R.addFromPopup.inModal && R.addFromPopup.head.indexOf('행사 추가') >= 0 && R.addFromPopup.range.indexOf((DEC ? '12/25(금)' : R.addFromPopup.range)) >= 0 && (DEC ? R.addFromPopup.edge === '2026-12-25' : true) && R.addFromPopup.over, '팝업 추가 폼 이상 ' + JSON.stringify(R.addFromPopup));
    ck(!R.addCancel.modal && R.addCancel.cal, '추가 팝업 취소 닫힘 이상 ' + JSON.stringify(R.addCancel));
    ck(R.emptyClick.form && R.emptyClick.modal && (DEC ? R.emptyClick.range.indexOf('12/22(화)') >= 0 && R.emptyClick.edge === '2026-12-22' : true) && R.emptyClick.over, '빈 칸 클릭 폼 이상 ' + JSON.stringify(R.emptyClick));
    ck(!R.emptyClose.modal && R.emptyClose.cal, '✕ 닫기 이상 ' + JSON.stringify(R.emptyClose));
    await page.close();
  }

  /* 일반 교사(초등부, 수정 권한) + 보기 전용 교사: 부서 필터·권한 */
  {
    const key = 'elem-teacher-390x844';
    const page = await openPortal(390, 844, 'elemteach');
    const R = report.sizes[key] = {};
    R.portal = await page.evaluate(() => ({
      hasCard: !!document.getElementById('chUpcomingEvents'), hasUpcard: !!document.querySelector('.ch-upcard'),
      textHasUpcoming: document.body.textContent.indexOf('다가오는 일정') >= 0,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.event'); if (m) m.click(); });
    await sleep(600);
    R.evt = await page.evaluate(() => ({
      tab: sessionStorage.getItem('church_hub_tab'),
      cards: document.querySelectorAll('.ch-ev-item').length,
      hasKinderOnly: document.body.textContent.indexOf('유치부 크리스마스') >= 0,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    if (R.portal.hasCard || R.portal.hasUpcard || R.portal.textHasUpcoming || !R.portal.over || R.evt.tab !== 'event' || R.evt.cards !== 6 || R.evt.hasKinderOnly || !R.evt.over) bad.push(key + ' 초등부 교사 포털/행사 필터 이상 ' + JSON.stringify(R));
    await page.close();
  }
  {
    const key = 'ro-teacher-390x844';
    const page = await openPortal(390, 844, 'ro');
    const R = report.sizes[key] = {};
    R.portal = await page.evaluate(() => ({
      hasCard: !!document.getElementById('chUpcomingEvents'), hasUpcard: !!document.querySelector('.ch-upcard'),
      textHasUpcoming: document.body.textContent.indexOf('다가오는 일정') >= 0
    }));
    await page.evaluate(() => { const c = document.querySelector('.ch-menu-item.event'); if (c) c.click(); });
    await sleep(700);
    await page.evaluate(() => { const b = document.getElementById('chEvCal'); if (b) b.click(); });
    await sleep(350);
    await page.evaluate(() => { const c = document.querySelector('.ch-ev-cell[data-date="2026-12-22"]'); if (c) c.click(); });
    await sleep(200);
    R.emptyClick = await page.evaluate(() => ({ form: !!document.querySelector('.ch-form'), alerts: 0 }));
    R.dialogs = page.__dialogs.slice();
    await page.evaluate(() => { const c = document.querySelector('.ch-ev-cell[data-date="2026-12-25"]'); if (c) c.click(); });
    await sleep(250);
    R.popup = await page.evaluate(() => {
      const sh = document.querySelector('.ch-ev-sheet');
      return { open: !!sh, addBtn: !!(sh && sh.querySelector('#chEvDayAdd')), text: sh ? sh.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, '1223_157_7_readonly_390.png');
    if (R.portal.hasCard || R.portal.hasUpcard || R.portal.textHasUpcoming || R.emptyClick.form || !R.dialogs.some((d) => d.indexOf('수정 권한') >= 0) || !R.popup.open || R.popup.addBtn || !R.popup.over) bad.push(key + ' 보기 전용 이상 ' + JSON.stringify(R));
    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots.map((p) => path.basename(p)) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1223_157.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close(); await browser.close();
  process.exit(out.ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
