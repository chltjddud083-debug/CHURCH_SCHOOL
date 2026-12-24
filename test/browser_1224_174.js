// 1224-174 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 행사관리: 유치부/초등부 부서 세그먼트 탭(회색 트랙 + 흰 알약 + 파란 글씨) · 달력 기본 펼침 · 「+ 추가」 가독성
//  · 교사모임 → 교제록: 서브탭 4개 + 유치부/초등부 교제록 세그먼트 탭 (전환 포함)
//  · 학생관리 → 학생 명단(📄 생활기록부 버튼·팝업 학년 탭) · 출석현황(연·반·분·월 미니 세그먼트) · 유치부 전환
//  · 390·360px 가로 넘침 0 · 콘솔 에러 0
// usage: node test/browser_1224_174.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1224_174');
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
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2017-04-01' } },
  church_stu_kinder: { kh: { name: '김하움', grade: '5세', cid: 'ck', birth: '2021-05-10', phone: '010-1111-2222' } },
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: FELL,
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
  church_events: EVENTS, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual_cats: {},
  church_record_elem: {}, church_record_kinder: {}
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
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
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

  /* 페이지 안에서 세그먼트 트랙·버튼의 실제 계산 스타일 읽기 */
  const segProbe = () => {
    window.__seg = (sel) => {
      const t = document.querySelector(sel);
      if (!t) return null;
      const cs = getComputedStyle(t);
      return {
        track: { bg: cs.backgroundColor, radius: cs.borderRadius, pad: cs.paddingTop, gap: cs.columnGap },
        items: Array.from(t.querySelectorAll(':scope > .ch-btn, :scope > .ch-rec-gtab, :scope > .ch-share-tab')).map((b) => {
          const s = getComputedStyle(b);
          return { text: b.textContent.replace(/\s+/g, ' ').trim(), active: b.classList.contains('primary') || b.classList.contains('on'), bg: s.backgroundColor, color: s.color, weight: s.fontWeight, border: s.borderTopWidth, shadow: s.boxShadow, h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width) };
        })
      };
    };
    window.__over = () => document.documentElement.scrollWidth <= innerWidth + 1;
    window.__wrapCls = () => { const w = document.querySelector('.ch-deptscope'); return w ? w.className : ''; };
    window.__findBtn = (sel, txt) => Array.from(document.querySelectorAll(sel)).find((b) => b.textContent.replace(/\s+/g, ' ').trim().indexOf(txt) >= 0);
  };
  const segOk = (info, opt) => {
    opt = opt || {};
    const radius = opt.radius || '12px', pad = opt.pad || '3px';
    return !!info
      && info.track.bg === 'rgb(232, 237, 243)'
      && info.track.radius === radius && info.track.pad === pad
      && info.items.length > 0
      && info.items.some((i) => i.active)
      && info.items.filter((i) => i.active).every((i) => i.bg === 'rgb(255, 255, 255)' && i.color === 'rgb(29, 78, 216)' && i.weight === '700' && i.shadow !== 'none')
      && info.items.filter((i) => !i.active).every((i) => i.bg === 'rgba(0, 0, 0, 0)' && i.color === 'rgb(71, 85, 105)' && i.weight === '600' && i.border === '0px');
  };

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const page = await openPortal(w, h, 'owner');
    await page.evaluate(segProbe);
    const R = report.sizes[key] = {};

    /* ===== 1) 행사관리: 유치부·초등부 세그먼트 탭 + 달력 기본 펼침 ===== */
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.event'); if (m) m.click(); });
    await sleep(1000);
    await page.evaluate(segProbe);
    R.eventElem = await page.evaluate(() => {
      const ab = document.getElementById('chEvAdd'); const s = ab ? getComputedStyle(ab) : null;
      return {
        dept: window.__seg('.ch-div'), wrap: window.__wrapCls(),
        cal: !!document.querySelector('.ch-ev-calwrap'), calBtn: document.getElementById('chEvCal') ? document.getElementById('chEvCal').textContent.trim() : '',
        add: ab ? { text: ab.textContent.trim(), color: s.color, bgImage: s.backgroundImage, bgColor: s.backgroundColor, weight: s.fontWeight, opacity: s.opacity, h: Math.round(ab.getBoundingClientRect().height), w: Math.round(ab.getBoundingClientRect().width) } : null,
        screen: document.querySelector('.ch-screen') ? document.querySelector('.ch-screen').textContent.trim() : '',
        over: window.__over()
      };
    });
    await shot(page, `1224_174_1_event_elem_${w}.png`);
    ck(w + ' 행사관리(초등부) 부서 세그먼트: 회색 트랙 + 흰 알약 + 파란 글씨', segOk(R.eventElem.dept) && R.eventElem.wrap.indexOf('dept-elem') >= 0, R.eventElem.dept);
    ck(w + ' 행사관리 초등부: 고른 탭이 흰 알약(초등부)', R.eventElem.dept && R.eventElem.dept.items.filter((i) => i.active).length === 1 && R.eventElem.dept.items.find((i) => i.active).text.indexOf('초등부') >= 0, R.eventElem.dept && R.eventElem.dept.items);
    ck(w + ' 행사관리 달력 기본 펼침', R.eventElem.cal && R.eventElem.calBtn === '📋 목록', R.eventElem);
    ck(w + ' 행사관리 + 추가 버튼 읽기 쉬움(진한 글씨·불투명)', !!R.eventElem.add && R.eventElem.add.weight === '800' && R.eventElem.add.opacity === '1' && ((R.eventElem.add.color === 'rgb(255, 255, 255)' && R.eventElem.add.bgImage.indexOf('59, 130, 246') >= 0) || (R.eventElem.add.color === 'rgb(66, 32, 6)' && R.eventElem.add.bgImage.indexOf('255, 251, 235') >= 0)), R.eventElem.add);
    ck(w + ' 행사관리(초등부) 가로 넘침 없음', R.eventElem.over, null);

    /* 유치부 탭으로 전환 → 파스텔 노랑이 아니라 흰 알약이어야 한다 */
    await page.evaluate(() => { const b = window.__findBtn('.ch-div .ch-btn', '유치부'); if (b) b.click(); });
    await sleep(600);
    R.eventKinder = await page.evaluate(() => {
      const ab = document.getElementById('chEvAdd'); const s = ab ? getComputedStyle(ab) : null;
      return {
        dept: window.__seg('.ch-div'), wrap: window.__wrapCls(),
        cal: !!document.querySelector('.ch-ev-calwrap'),
        add: ab ? { color: s.color, bgImage: s.backgroundImage, weight: s.fontWeight, opacity: s.opacity } : null,
        over: window.__over()
      };
    });
    await shot(page, `1224_174_1_event_kinder_${w}.png`);
    ck(w + ' 행사관리(유치부) 부서 세그먼트도 흰 알약 + 파란 글씨(노란 파스텔 제거)', segOk(R.eventKinder.dept) && R.eventKinder.wrap.indexOf('dept-kinder') >= 0 && R.eventKinder.dept.items.find((i) => i.active).text.indexOf('유치부') >= 0, R.eventKinder.dept);
    ck(w + ' 행사관리 유치부: 달력 유지 + + 추가 읽기 쉬움', R.eventKinder.cal && !!R.eventKinder.add && R.eventKinder.add.weight === '800' && R.eventKinder.add.opacity === '1', R.eventKinder.add);
    ck(w + ' 행사관리(유치부) 가로 넘침 없음', R.eventKinder.over, null);
    /* 초등부로 되돌리기 */
    await page.evaluate(() => { const b = window.__findBtn('.ch-div .ch-btn', '초등부'); if (b) b.click(); });
    await sleep(500);

    /* ===== 2) 교사모임 → 교제록: 서브탭 + 유치부/초등부 교제록 세그먼트 탭 ===== */
    await page.evaluate(() => { const b = document.querySelector('.ch-top .ch-back'); if (b) b.click(); });
    await sleep(600);
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.teacher'); if (m) m.click(); });
    await sleep(1000);
    await page.evaluate(segProbe);
    R.teacher = await page.evaluate(() => ({ tabs: window.__seg('.ch-tchr-tabs'), screen: document.querySelector('.ch-screen') ? document.querySelector('.ch-screen').textContent.trim() : '', over: window.__over() }));
    ck(w + ' 교사모임 서브탭 4개가 회색 트랙 + 흰 알약', segOk(R.teacher.tabs) && R.teacher.tabs.items.length === 4, R.teacher.tabs);
    ck(w + ' 교사모임 화면 열림 + 가로 넘침 없음', R.teacher.screen.indexOf('교사모임') >= 0 && R.teacher.over, R.teacher.screen);

    await page.evaluate(() => { const b = window.__findBtn('.ch-tchr-tabs .ch-btn', '교제록'); if (b) b.click(); });
    await sleep(700);
    R.fell = await page.evaluate(() => ({ tabs: window.__seg('.ch-tchr-tabs'), div: window.__seg('.ch-tf-div'), cards: document.querySelectorAll('.ch-tf-card').length, search: !!document.querySelector('.ch-tf-search'), newBtn: !!document.getElementById('chTfNew'), over: window.__over() }));
    await shot(page, `1224_174_2_fellowship_kinder_${w}.png`);
    ck(w + ' 교제록 서브탭: 교제록이 흰 알약으로 선택', segOk(R.fell.tabs) && R.fell.tabs.items.find((i) => i.active).text.indexOf('교제록') >= 0, R.fell.tabs);
    ck(w + ' 교제록 유치부/초등부 세그먼트 탭: 회색 트랙 + 흰 알약', segOk(R.fell.div) && R.fell.div.items.length === 2 && R.fell.div.items.some((i) => i.active && i.text.indexOf('유치부 교제록') >= 0), R.fell.div);
    ck(w + ' 교제록 목록·검색·+ 새 기록 정상', R.fell.cards >= 1 && R.fell.search && R.fell.newBtn, { c: R.fell.cards, s: R.fell.search, n: R.fell.newBtn });
    ck(w + ' 교제록(유치부) 가로 넘침 없음', R.fell.over, null);

    await page.evaluate(() => { const b = window.__findBtn('.ch-tf-div .ch-btn', '초등부 교제록'); if (b) b.click(); });
    await sleep(600);
    R.fellElem = await page.evaluate(() => ({ div: window.__seg('.ch-tf-div'), cards: document.querySelectorAll('.ch-tf-card').length, over: window.__over() }));
    await shot(page, `1224_174_2_fellowship_elem_${w}.png`);
    ck(w + ' 교제록 초등부 탭으로 전환: 흰 알약 이동 + 카드 표시', segOk(R.fellElem.div) && R.fellElem.div.items.find((i) => i.active).text.indexOf('초등부 교제록') >= 0 && R.fellElem.cards >= 1 && R.fellElem.over, R.fellElem);

    /* ===== 3) 학생관리 → 학생 명단(생활기록부 버튼) · 출석현황(연·반·분·월) ===== */
    await page.evaluate(() => { const b = document.querySelector('.ch-top .ch-back'); if (b) b.click(); });
    await sleep(600);
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.student'); if (m) m.click(); });
    await sleep(1000);
    await page.evaluate(segProbe);
    R.stuAtt = await page.evaluate(() => ({ tabs: window.__seg('.ch-stu-tabs'), dept: window.__seg('.ch-div'), over: window.__over() }));
    ck(w + ' 학생관리 서브탭 5개가 회색 트랙 + 흰 알약', segOk(R.stuAtt.tabs) && R.stuAtt.tabs.items.length === 5, R.stuAtt.tabs);
    ck(w + ' 학생관리 부서 세그먼트도 동일 스타일', segOk(R.stuAtt.dept), R.stuAtt.dept);

    await page.evaluate(() => { const b = window.__findBtn('.ch-stu-tabs .ch-btn', '학생 명단'); if (b) b.click(); });
    await sleep(800);
    R.roster = await page.evaluate(() => {
      const rb = document.querySelector('.ch-rec-open');
      return { tabs: window.__seg('.ch-stu-tabs'), recBtn: rb ? rb.textContent.trim() : '', recDisabled: rb ? rb.disabled : null, cards: document.querySelectorAll('.ch-stu-card').length, over: window.__over() };
    });
    await shot(page, `1224_174_3_roster_elem_${w}.png`);
    ck(w + ' 학생 명단 탭이 흰 알약으로 선택', segOk(R.roster.tabs) && R.roster.tabs.items.find((i) => i.active).text.indexOf('학생 명단') >= 0, R.roster.tabs);
    ck(w + ' 학생 카드에 📄 생활기록부 버튼 정상 표시', R.roster.cards >= 1 && R.roster.recBtn === '📄 생활기록부' && R.roster.recDisabled === false, R.roster);
    ck(w + ' 학생 명단(초등부) 가로 넘침 없음', R.roster.over, null);

    /* 생활기록부 팝업 → 학년 탭 세그먼트 확인 */
    await page.evaluate(() => { const rb = document.querySelector('.ch-rec-open'); if (rb) rb.click(); });
    await sleep(700);
    R.record = await page.evaluate(() => {
      const ov = document.getElementById('chRecOverlay');
      return { overlay: !!ov, tabs: window.__seg('.ch-rec-gtabs'), on: ov && ov.querySelector('.ch-rec-gtab.on') ? ov.querySelector('.ch-rec-gtab.on').getAttribute('data-g') : '', over: window.__over() };
    });
    await shot(page, `1224_174_4_record_${w}.png`);
    ck(w + ' 생활기록부 팝업 열림 + 학년 탭 9개가 회색 트랙 + 흰 알약', R.record.overlay && segOk(R.record.tabs) && R.record.tabs.items.length === 9 && R.record.on === '3학년', R.record);
    ck(w + ' 생활기록부 팝업 가로 넘침 없음', R.record.over, null);
    await page.evaluate(() => { const ov = document.getElementById('chRecOverlay'); const b = ov ? Array.from(ov.querySelectorAll('button')).find((x) => x.textContent.trim() === '닫기') : null; if (b) b.click(); });
    await sleep(400);

    /* 출석현황 탭 → 연·반·분·월 미니 세그먼트 */
    await page.evaluate(() => { const b = window.__findBtn('.ch-stu-tabs .ch-btn', '출석현황'); if (b) b.click(); });
    await sleep(800);
    R.stat = await page.evaluate(() => ({ tabs: window.__seg('.ch-stu-tabs'), stat: window.__seg('.ch-drow-stat .ch-stat-seg'), over: window.__over() }));
    await shot(page, `1224_174_5_stat_elem_${w}.png`);
    ck(w + ' 출석현황 탭이 흰 알약으로 선택', segOk(R.stat.tabs) && R.stat.tabs.items.find((i) => i.active).text.indexOf('출석현황') >= 0, R.stat.tabs);
    ck(w + ' 출석현황 연·반·분·월 미니 세그먼트(얇은 회색 트랙 + 흰 알약)', segOk(R.stat.stat, { radius: '10px', pad: '2px' }) && R.stat.stat.items.length === 4, R.stat.stat);
    ck(w + ' 출석현황 가로 넘침 없음', R.stat.over, null);

    /* 유치부로 전환 → 학생 명단(김하움) + 생활기록부 버튼 */
    await page.evaluate(() => { const b = window.__findBtn('.ch-div .ch-btn', '유치부'); if (b) b.click(); });
    await sleep(800);
    await page.evaluate(() => { const b = window.__findBtn('.ch-stu-tabs .ch-btn', '학생 명단'); if (b) b.click(); });
    await sleep(800);
    R.rosterKinder = await page.evaluate(() => {
      const rb = document.querySelector('.ch-rec-open');
      return { tabs: window.__seg('.ch-stu-tabs'), dept: window.__seg('.ch-div'), wrap: window.__wrapCls(), recBtn: rb ? rb.textContent.trim() : '', over: window.__over() };
    });
    await shot(page, `1224_174_3_roster_kinder_${w}.png`);
    ck(w + ' 유치부 학생 명단: 서브탭·부서 탭 모두 흰 알약(노란 파스텔 제거)', segOk(R.rosterKinder.tabs) && segOk(R.rosterKinder.dept) && R.rosterKinder.wrap.indexOf('dept-kinder') >= 0, { t: R.rosterKinder.tabs, d: R.rosterKinder.dept });
    ck(w + ' 유치부 학생 카드에도 📄 생활기록부 버튼 정상', R.rosterKinder.recBtn === '📄 생활기록부', R.rosterKinder.recBtn);
    ck(w + ' 유치부 학생 명단 가로 넘침 없음', R.rosterKinder.over, null);

    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  ck('콘솔 에러 0', realErrors.length === 0, realErrors.slice(0, 5));
  report.bad = bad;
  fs.writeFileSync(path.join(OUT, 'report_1224_174.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ bad, errors: report.errors.slice(0, 5), shots: report.shots.length }, null, 2));
  await browser.close();
  srv.close();
  process.exit(bad.length ? 1 : 0);
})();
