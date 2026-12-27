// 1226-13 브라우저 검증 — 교사 출석 세션 3종(수요교제 · 주일교제[오후] · 주일학교[오전]) + 출석현황 4필터
//  T0) 390×844 · 360×640 · 1280×900: 세션 세그먼트 3버튼(수요교제|주일교제|주일학교) 한 줄 · 글자 잘림 0 · 가로 넘침 0
//      · title/aria-label = 수요 교사모임 (교제) · 주일 교사모임 (오후) · 주일 교회학교 (오전) · 요약 제목 · 콘솔 오류 0
//  T1) 같은 주일(2026-12-27): 주일학교(키 2026-12-27)와 주일교제(키 2026-12-27_pm)를 각각 다르게 체크·토글 해제·지각 사유 입력해도
//      서로 덮어쓰지 않는다 (DB 키로 확인)
//  T2) 출석현황 필터 4개(전체|수요교제|주일교제|주일학교) · 그래프 보기 4개 · 필터별 기록된 모임 수·참석/지각/결석·출석률
//  T3) 사유 목록의 주일교제 날짜 클릭 → 주일교제 세그먼트 활성 · 안내 바에 "주일교제 (오후 교사모임) 출석체크를 수정합니다"
//  스크린샷: att_tabs_390px.png · att_sun_pm_390px.png · stat_filter_390px.png
// usage: node test/browser_1226_13.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1226_13');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\\.+[\\/])+/, ''));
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

const OWNER = {
  key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', scope: 'all',
  permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1
};

const TEACHERS = {
  _init: 1,
  tk1: { dept: 'kinder', grade: '3세반', name: '김유치' },
  tk2: { dept: 'kinder', grade: '보조교사', name: '김로운' },
  te3: { dept: 'elem', grade: '3학년', name: '위하영' },
  te7: { dept: 'elem', grade: '5,6학년(남)', name: '손탁안' }
};

/* 시드 데이터 (2026-12-27 주일 기준 · 테스트 시계 고정)
   - 2026-12-23(수) 수요교제: 참석 3(위하영·손탁안·김유치) · 결석 1(김로운)
   - 2026-12-27(일) 주일학교(오전): 참석 3(위하영·김로운·김유치) · 결석 1(손탁안, 사유 병원)
   - 2026-12-27_pm(일) 주일교제(오후): 참석 1(위하영) · 지각 1(김로운) · 결석 2(손탁안 사유 교통 · 김유치) */
const DATA = {
  church_users: { u_owner: OWNER },
  church_classes: {}, church_teachers: TEACHERS,
  church_teacher_att: {
    '2026-12-23': { te3: 'p', te7: 'p', tk1: 'p' },
    '2026-12-27': { te3: 'p', tk2: 'p', tk1: 'p' },
    '2026-12-27_pm': { te3: 'p', tk2: 'l' }
  },
  church_teacher_absn: {
    '2026-12-23': { tk2: '' },
    '2026-12-27': { te7: '병원' },
    '2026-12-27_pm': { te7: '교통', tk1: '' }
  },
  church_teacher_off: {}, church_teacher_fellowship: {},
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {},
  church_tal_elem: {}, church_tal_kinder: {}, church_absn_elem: {}, church_absn_kinder: {},
  church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {},
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_manual: {}, church_masters: {},
  church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual_cats: {},
  church_record_elem: {}, church_record_kinder: {}, church_budget_system: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__db = db;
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
  const reply = (v) => Promise.resolve({ ok: true, status: 200, headers: { get: () => '"etag"' }, json: () => Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))), text: () => Promise.resolve(JSON.stringify(v === undefined ? null : v)) });
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : reply({});
    const m = (opt && opt.method) || 'GET';
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    if (m === 'GET') return reply(getPath(p));
    let body = null; try { body = opt && opt.body ? JSON.parse(opt.body) : null; } catch (e) {}
    if (m === 'PUT') { setPath(p, body); return reply(body); }
    if (m === 'PATCH') {
      const cur = getPath(p);
      if (cur && typeof cur === 'object' && !Array.isArray(cur) && body && typeof body === 'object') { Object.assign(cur, body); setPath(p, cur); return reply(cur); }
      setPath(p, body); return reply(body);
    }
    if (m === 'DELETE') { setPath(p, null); return reply(null); }
    if (m === 'POST') return reply(body);
    return reply(getPath(p));
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FIXED = new Date('2026-12-27T11:00:00+09:00').getTime();   /* 주일 오전 · 이번 주 주일 = 2026-12-27 */

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const bad = []; const good = [];
  const ck = (name, pass, detail) => { (pass ? good : bad).push({ name, pass: !!pass, detail }); };
  const errors = [];

  const newPage = async (w, h) => {
    const page = await browser.newPage();
    const esc = { v: false }; page.esc = esc;
    page.on('console', (m) => { if (esc.v && m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { if (esc.v) { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') errors.push({ size: w + 'x' + h, kind: 'pageerror', text: m.slice(0, 300) }); } });
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    try { await page.emulateTimezone('Asia/Seoul'); } catch (e) {}
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument((F) => {
      const R = Date;
      function D() { if (!(this instanceof D)) return new R(F).toString(); const a = [].slice.call(arguments); if (!a.length) return new R(F); return new (Function.prototype.bind.apply(R, [null].concat(a)))(); }
      D.now = function () { return F; }; D.parse = R.parse; D.UTC = R.UTC; D.prototype = R.prototype; Object.setPrototypeOf(D, R);
      window.Date = D;
      try {
        if (sessionStorage.getItem('__seeded_1226_13')) return;
        sessionStorage.setItem('__seeded_1226_13', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_u_owner', '1');
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: 4102444800000 }));
        sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', scope: 'all', permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 }));
        sessionStorage.setItem('church_hub_tab', 'home');
      } catch (e) {}
    }, FIXED);
    return page;
  };

  const bootToTeacherAtt = async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
    page.esc.v = true;
    await page.waitForFunction(() => !!document.querySelector('.ch-dept[data-dept="유초등부"]'), { timeout: 10000 }).catch(() => {});
    await sleep(500);
    await page.click('.ch-dept[data-dept="유초등부"]');
    await page.waitForFunction(() => !!document.querySelector('.ch-menu-item[data-tab="teacher"]'), { timeout: 8000 }).catch(() => {});
    await sleep(600);
    await page.click('.ch-menu-item[data-tab="teacher"]');
    await page.waitForFunction(() => !!document.querySelector('.ch-tchr-tabs'), { timeout: 8000 }).catch(() => {});
    await sleep(600);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf('출석체크') >= 0); if (b) b.click(); });
    await page.waitForFunction(() => document.querySelectorAll('.ch-tchr-day .ch-btn').length === 3, { timeout: 8000 }).catch(() => {});
    await sleep(400);
  };

  const measure = (page) => page.evaluate(() => {
    const day = document.querySelector('.ch-tchr-day');
    if (!day) return { missing: true };
    const btns = Array.from(day.querySelectorAll('.ch-btn'));
    const rect = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left * 10) / 10, t: Math.round(r.top * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, r: Math.round(r.right * 10) / 10, b: Math.round(r.bottom * 10) / 10 }; };
    const rs = btns.map(rect);
    const filtrow = document.querySelector('.ch-tchr-filtrow');
    const dept = document.querySelector('.ch-tchr-filtrow .ch-tchr-dept');
    const dbtns = dept ? Array.from(dept.querySelectorAll('.ch-btn')) : [];
    const drs = dbtns.map(rect);
    const titleDiv = Array.from(document.querySelectorAll('div')).find((d) => /^📅 \d{4}년/.test(d.textContent.trim()) && d.children.length === 0);
    const jumpBar = document.querySelector('.ch-tchr-jump');
    const filterRow = btns.length ? btns[0].parentNode.parentNode : null;
    return {
      labels: btns.map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
      titles: btns.map((b) => b.title),
      arias: btns.map((b) => b.getAttribute('aria-label')),
      active: (day.querySelector('.ch-btn.primary') || {}).textContent ? day.querySelector('.ch-btn.primary').textContent.trim() : '',
      rs,
      sameRow: rs.length === 3 && (Math.max(...rs.map((r) => r.t)) - Math.min(...rs.map((r) => r.t)) <= 1),
      clipped: btns.map((b) => ({ tx: b.textContent.trim(), sw: b.scrollWidth, cw: b.clientWidth, sh: b.scrollHeight, ch: b.clientHeight })),
      rowOverflow: day.scrollWidth > day.clientWidth + 1,
      rowRightOk: rs.length === 3 && Math.max(...rs.map((r) => r.r)) <= innerWidth + 0.5,
      filtCols: filtrow ? getComputedStyle(filtrow).gridTemplateColumns : '',
      deptSameRow: drs.length === 3 && (Math.max(...drs.map((r) => r.t)) - Math.min(...drs.map((r) => r.t)) <= 1),
      deptClipped: dbtns.map((b) => ({ tx: b.textContent.trim(), sw: b.scrollWidth, cw: b.clientWidth })),
      deptOverflow: dept ? dept.scrollWidth > dept.clientWidth + 1 : true,
      title: titleDiv ? titleDiv.textContent.trim() : '',
      dateLab: (document.querySelector('.ch-drow-lab') || {}).textContent || '',
      dateVal: (document.querySelector('.ch-drow-inp') || {}).value || '',
      jump: jumpBar ? jumpBar.textContent.replace(/\s+/g, ' ').trim() : '',
      docOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth
    };
  });

  const clickDay = (page, label) => page.evaluate((lb) => { const b = Array.from(document.querySelectorAll('.ch-tchr-day .ch-btn')).find((x) => x.textContent.trim() === lb); if (b) b.click(); return !!b; }, label);
  const clickCard = (page, tid, label) => page.evaluate((tid, lb) => {
    const c = document.querySelector('.ch-tchr-card[data-tid="' + tid + '"]');
    if (!c) return { ok: false, why: 'no card' };
    const b = Array.from(c.querySelectorAll('.ch-tchr-st .ch-btn')).find((x) => x.textContent.replace(/\s+/g, ' ').trim() === lb);
    if (!b) return { ok: false, why: 'no btn', txt: c.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) };
    if (b.disabled) return { ok: false, why: 'disabled' };
    b.click(); return { ok: true, cls: c.className };
  }, tid, label);
  const setWhy = (page, tid, val) => page.evaluate((tid, val) => { const inp = document.querySelector('.ch-tchr-card[data-tid="' + tid + '"] .ch-tchr-why'); if (!inp) return false; inp.value = val; inp.dispatchEvent(new Event('change', { bubbles: true })); return true; }, tid, val);
  const cardState = (page, tid) => page.evaluate((tid) => {
    const c = document.querySelector('.ch-tchr-card[data-tid="' + tid + '"]');
    if (!c) return null;
    const on = Array.from(c.querySelectorAll('.ch-tchr-st .ch-btn')).filter((b) => /on-[pla]/.test(b.className)).map((b) => b.textContent.replace(/\s+/g, ' ').trim());
    const why = c.querySelector('.ch-tchr-why');
    return { cls: c.className, on, why: why ? why.value : null, off: /\boff\b/.test(c.className) };
  }, tid);
  const dbSnap = (page) => page.evaluate(() => ({ att: JSON.parse(JSON.stringify(window.__db.church_teacher_att || {})), absn: JSON.parse(JSON.stringify(window.__db.church_teacher_absn || {})), off: JSON.parse(JSON.stringify(window.__db.church_teacher_off || {})) }));
  const clickTab = (page, label) => page.evaluate((lb) => { const b = Array.from(document.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((x) => x.textContent.indexOf(lb) >= 0); if (b) b.click(); return !!b; }, label);

  const results = {};

  /* ===== T0: 레이아웃 (390×844 · 360×640 · 1280×900) ===== */
  for (const [w, h] of [[390, 844], [360, 640], [1280, 900]]) {
    const tag = w + 'px';
    const page = await newPage(w, h);
    await bootToTeacherAtt(page);
    const m = await measure(page);
    results[tag] = m;
    ck(tag + ' T0-1 세션 세그먼트 3버튼: 수요교제|주일교제|주일학교', !m.missing && m.labels.join('|') === '수요교제|주일교제|주일학교', m.labels);
    ck(tag + ' T0-2 title·aria-label: 수요 교사모임 (교제) · 주일 교사모임 (오후) · 주일 교회학교 (오전)',
      !m.missing && m.titles.join('|') === '수요 교사모임 (교제)|주일 교사모임 (오후)|주일 교회학교 (오전)' && m.arias.join('|') === m.titles.join('|'), { titles: m.titles, arias: m.arias });
    ck(tag + ' T0-3 세 버튼이 한 줄(같은 top) · 세로로 접히지 않음(높이 44px 이하) · 글자 잘림 없음',
      !m.missing && m.sameRow && m.clipped.every((c) => c.sw <= c.cw + 1 && c.sh <= c.ch + 1 && c.ch <= 46), m.clipped);
    ck(tag + ' T0-4 세그먼트·문서 가로 넘침 0 (오른쪽 경계 안에 들어옴)', !m.missing && !m.rowOverflow && m.rowRightOk && m.docOverflow, { rowOverflow: m.rowOverflow, docOverflow: m.docOverflow, sw: m.scrollW, iw: m.innerW });
    ck(tag + ' T0-5 부서 세그먼트(전체·유치부·초등부) 한 줄 · 잘림 없음 · 넘침 0', !m.missing && m.deptSameRow && m.deptClipped.every((c) => c.sw <= c.cw + 1) && !m.deptOverflow, m.deptClipped);
    ck(tag + ' T0-6 기본 진입(주일)은 주일학교(오전) · 요약 제목 "주일학교 (오전) 출석" · 날짜 12월 27일(일)',
      !m.missing && m.active === '주일학교' && m.title.indexOf('12월 27일(일) 주일학교 (오전) 출석') >= 0 && m.dateLab.indexOf('12월 27일(일)') >= 0 && m.dateVal === '2026-12-27', { active: m.active, title: m.title, dateLab: m.dateLab, dateVal: m.dateVal });
    if (w === 390) {
      await page.screenshot({ path: path.join(OUT, 'att_tabs_390px.png'), fullPage: false });
      /* 주일교제 탭 선택 → 요약 제목·키·스크린샷 */
      await clickDay(page, '주일교제'); await sleep(400);
      const m2 = await measure(page);
      results['390px_sun_pm'] = m2;
      ck('390px T0-7 주일교제 선택: 세그먼트 활성 · 요약 제목 "주일교제 (오후 교사모임) 출석" · 같은 주일 2026-12-27(날짜 입력값 접미사 없음)',
        m2.active === '주일교제' && m2.title.indexOf('12월 27일(일) 주일교제 (오후 교사모임) 출석') >= 0 && m2.dateLab.indexOf('12월 27일(일)') >= 0 && m2.dateVal === '2026-12-27', { active: m2.active, title: m2.title, dateLab: m2.dateLab, dateVal: m2.dateVal });
      await page.screenshot({ path: path.join(OUT, 'att_sun_pm_390px.png'), fullPage: false });
    }
    await page.close();
  }

  /* ===== T1 + T2 + T3: 390×844 한 페이지에서 상호작용 ===== */
  {
    const page = await newPage(390, 844);
    await bootToTeacherAtt(page);

    /* T1) 같은 주일 독립 체크 — 현재 주일학교 탭 */
    const seedA = await dbSnap(page);
    ck('T1-0 시드: 주일학교 2026-12-27 에 위하영 p, 주일교제 2026-12-27_pm 에 위하영 p(따로) · 손탁안은 주일학교 결석(병원)',
      seedA.att['2026-12-27'].te3 === 'p' && seedA.att['2026-12-27_pm'].te3 === 'p' && seedA.absn['2026-12-27'].te7 === '병원' && seedA.absn['2026-12-27_pm'].te7 === '교통', seedA);

    /* 주일학교(오전): 손탁안을 결석→참석으로 */
    const c0 = await cardState(page, 'te7');
    const r1 = await clickCard(page, 'te7', '✅ 참석'); await sleep(450);
    const db1 = await dbSnap(page);
    ck('T1-1 주일학교에서 손탁안 참석 체크 → att["2026-12-27"].te7="p" · absn["2026-12-27"].te7 삭제 · 주일교제["2026-12-27_pm"] 손탁안 결석(교통)은 그대로',
      c0 && c0.on.join(',') === '❌ 결석' && r1.ok && db1.att['2026-12-27'].te7 === 'p' && !db1.absn['2026-12-27'].te7 &&
      db1.att['2026-12-27_pm'].te7 === undefined && db1.absn['2026-12-27_pm'].te7 === '교통' && db1.att['2026-12-27_pm'].te3 === 'p',
      { before: c0, r1, att: db1.att, absn: db1.absn });
    const c1 = await cardState(page, 'te7');
    ck('T1-2 화면: 주일학교 손탁안 카드가 참석으로 바뀐다', c1 && c1.on.join(',') === '✅ 참석' && /\bp\b/.test(c1.cls), c1);

    /* 주일교제(오후)로 전환: 손탁안은 여전히 결석(교통) · 김유치 결석 · 김로운 지각 */
    await clickDay(page, '주일교제'); await sleep(400);
    const pm7 = await cardState(page, 'te7'), pmK2 = await cardState(page, 'tk2'), pmK1 = await cardState(page, 'tk1');
    ck('T1-3 주일교제 탭: 손탁안은 결석(사유 교통) 그대로 — 주일학교 참석 체크가 덮어쓰지 않는다',
      pm7 && pm7.on.join(',') === '❌ 결석' && pm7.why === '교통' && pmK2 && pmK2.on.join(',') === '⏰ 지각' && pmK1 && pmK1.on.join(',') === '❌ 결석', { pm7, pmK2, pmK1 });

    /* 주일교제: 위하영 참석을 다시 눌러 해제(토글) → _pm 키만 지워지고 주일학교 p 유지 */
    await clickCard(page, 'te3', '✅ 참석'); await sleep(450);
    const db2 = await dbSnap(page);
    ck('T1-4 주일교제에서 위하영 참석 토글 해제 → att["2026-12-27_pm"].te3 삭제 · 주일학교 att["2026-12-27"].te3="p" 유지',
      db2.att['2026-12-27_pm'].te3 === undefined && db2.att['2026-12-27'].te3 === 'p', { att: db2.att });

    /* 주일교제: 위하영 지각 + 사유 '오후 늦음' → _pm 지각, 주일학교는 여전히 참석 */
    await clickCard(page, 'te3', '⏰ 지각'); await sleep(400);
    const setOk = await setWhy(page, 'te3', '오후 늦음'); await sleep(450);
    const db3 = await dbSnap(page);
    const pm3 = await cardState(page, 'te3');
    ck('T1-5 주일교제에서 위하영 지각+사유 "오후 늦음" → att["2026-12-27_pm"].te3="l" · absn["2026-12-27_pm"].te3="오후 늦음" · 주일학교 att["2026-12-27"].te3="p" 는 그대로',
      setOk && db3.att['2026-12-27_pm'].te3 === 'l' && db3.absn['2026-12-27_pm'].te3 === '오후 늦음' && db3.att['2026-12-27'].te3 === 'p' && db3.absn['2026-12-27'].te3 === undefined && pm3 && pm3.on.join(',') === '⏰ 지각' && pm3.why === '오후 늦음',
      { att: db3.att, absn: db3.absn, card: pm3 });

    /* 주일학교 탭으로 돌아가 확인: 위하영 참석 · 손탁안 참석 (오후 변경과 무관) */
    await clickDay(page, '주일학교'); await sleep(400);
    const sun3 = await cardState(page, 'te3'), sun7 = await cardState(page, 'te7');
    ck('T1-6 주일학교 탭: 위하영 참석 · 손탁안 참석 (주일교제의 지각·해제가 주일학교에 번지지 않는다)',
      sun3 && sun3.on.join(',') === '✅ 참석' && sun3.why === null && sun7 && sun7.on.join(',') === '✅ 참석', { sun3, sun7 });

    /* 현재 DB(변이 후): 수요교제 3p·1a / 주일교제 0p·2l(위하영·김로운)·2a(손탁안·김유치) / 주일학교 4p */

    /* T2) 출석현황 4필터 */
    await clickTab(page, '출석현황'); await sleep(700);
    const mf = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-tchr-mf .ch-btn')).map((b) => b.textContent.trim()));
    ck('T2-1 출석현황 필터 4버튼: 전체|수요교제|주일교제|주일학교', mf.join('|') === '전체|수요교제|주일교제|주일학교', mf);
    const gsel = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-tchr-gsel .ch-btn')).map((b) => b.textContent.trim()));
    ck('T2-2 그래프 보기 4버튼: 전체|수요교제|주일교제|주일학교', gsel.join('|') === '전체|수요교제|주일교제|주일학교', gsel);

    const readStat = (p) => p.evaluate(() => {
      const sec = Array.from(document.querySelectorAll('div')).find((d) => /^📊/.test(d.textContent.trim()) && d.children.length === 0);
      const wrap = sec ? sec.parentNode.parentNode : null;
      const kids = wrap ? Array.from(wrap.children) : [];
      const pick = (re) => { const k = kids.find((c) => re.test(c.textContent.trim())); return k ? k.textContent.replace(/\s+/g, ' ').trim() : ''; };
      const mfb = Array.from(document.querySelectorAll('.ch-tchr-mf .ch-btn'));
      const rs = mfb.map((b) => { const r = b.getBoundingClientRect(); return { t: Math.round(r.top * 10) / 10, sw: b.scrollWidth, cw: b.clientWidth }; });
      const gb = Array.from(document.querySelectorAll('.ch-tchr-gsel .ch-btn'));
      const grs = gb.map((b) => { const r = b.getBoundingClientRect(); return { t: Math.round(r.top * 10) / 10, sw: b.scrollWidth, cw: b.clientWidth }; });
      return {
        title: sec ? sec.textContent.trim() : '', rate: pick(/^출석률/), line: pick(/^기록된 모임/), off: pick(/^🚫/),
        active: (document.querySelector('.ch-tchr-mf .ch-btn.primary') || {}).textContent ? document.querySelector('.ch-tchr-mf .ch-btn.primary').textContent.trim() : '',
        mfSameRow: rs.length === 4 && (Math.max(...rs.map((r) => r.t)) - Math.min(...rs.map((r) => r.t)) <= 1),
        mfClipped: mfb.map((b) => ({ tx: b.textContent.trim(), sw: b.scrollWidth, cw: b.clientWidth })),
        gselSameRow: grs.length === 4 && (Math.max(...grs.map((r) => r.t)) - Math.min(...grs.map((r) => r.t)) <= 1),
        gselClipped: gb.map((b) => ({ tx: b.textContent.trim(), sw: b.scrollWidth, cw: b.clientWidth })),
        docOverflow: document.documentElement.scrollWidth <= innerWidth + 1, scrollW: document.documentElement.scrollWidth, innerW: innerWidth
      };
    });
    const clickMf = (p, lb) => p.evaluate((lb) => { const b = Array.from(document.querySelectorAll('.ch-tchr-mf .ch-btn')).find((x) => x.textContent.trim() === lb); if (b) b.click(); return !!b; }, lb);

    const sAll = await readStat(page); results.statAll = sAll;
    ck('T2-3 전체 필터: 기록된 모임 3회 (수요교제 1 · 주일교제 1 · 주일학교 1) · 참석 7 · 지각 2 · 결석 3 · 출석률 75%',
      sAll.active === '전체' && sAll.line.indexOf('기록된 모임 3회 (수요교제 1 · 주일교제 1 · 주일학교 1) · 참석 7 · 지각 2 · 결석 3') >= 0 && sAll.rate === '출석률 75%', sAll);
    ck('T2-4 390px: 출석현황 필터 4버튼·그래프 보기 4버튼 모두 한 줄 · 글자 잘림 0 · 가로 넘침 0',
      sAll.mfSameRow && sAll.mfClipped.every((c) => c.sw <= c.cw + 1) && sAll.gselSameRow && sAll.gselClipped.every((c) => c.sw <= c.cw + 1) && sAll.docOverflow,
      { mf: sAll.mfClipped, gsel: sAll.gselClipped, sw: sAll.scrollW, iw: sAll.innerW });

    await clickMf(page, '수요교제'); await sleep(450);
    const sWed = await readStat(page); results.statWed = sWed;
    ck('T2-5 수요교제 필터: 1회 (수요교제 1 · 주일교제 0 · 주일학교 0) · 참석 3 · 지각 0 · 결석 1 · 출석률 75%',
      sWed.active === '수요교제' && sWed.title.indexOf('교사 출석 현황 · 수요교제') >= 0 && sWed.line.indexOf('기록된 모임 1회 (수요교제 1 · 주일교제 0 · 주일학교 0) · 참석 3 · 지각 0 · 결석 1') >= 0 && sWed.rate === '출석률 75%', sWed);

    await clickMf(page, '주일교제'); await sleep(450);
    const sPm = await readStat(page); results.statPm = sPm;
    ck('T2-6 주일교제 필터: 1회 (수요교제 0 · 주일교제 1 · 주일학교 0) · 참석 0 · 지각 2 · 결석 2 · 출석률 50%',
      sPm.active === '주일교제' && sPm.title.indexOf('교사 출석 현황 · 주일교제') >= 0 && sPm.line.indexOf('기록된 모임 1회 (수요교제 0 · 주일교제 1 · 주일학교 0) · 참석 0 · 지각 2 · 결석 2') >= 0 && sPm.rate === '출석률 50%', sPm);
    await page.screenshot({ path: path.join(OUT, 'stat_filter_390px.png'), fullPage: false });

    await clickMf(page, '주일학교'); await sleep(450);
    const sSun = await readStat(page); results.statSun = sSun;
    ck('T2-7 주일학교 필터: 1회 (수요교제 0 · 주일교제 0 · 주일학교 1) · 참석 4 · 지각 0 · 결석 0 · 출석률 100%',
      sSun.active === '주일학교' && sSun.title.indexOf('교사 출석 현황 · 주일학교') >= 0 && sSun.line.indexOf('기록된 모임 1회 (수요교제 0 · 주일교제 0 · 주일학교 1) · 참석 4 · 지각 0 · 결석 0') >= 0 && sSun.rate === '출석률 100%', sSun);

    await clickMf(page, '전체'); await sleep(450);
    const sAll2 = await readStat(page);
    ck('T2-8 전체로 돌아오면 다시 3회 · 참석 7 · 지각 2 · 결석 3 · 75%', sAll2.line.indexOf('기록된 모임 3회 (수요교제 1 · 주일교제 1 · 주일학교 1) · 참석 7 · 지각 2 · 결석 3') >= 0 && sAll2.rate === '출석률 75%', sAll2);

    /* T3) 사유 목록에서 주일교제 날짜 클릭 → day=sun_pm 이동 + 안내 바 */
    const jumpInfo = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('.ch-tchr-dlink'));
      const hit = links.find((d) => d.parentNode && d.parentNode.textContent.indexOf('오후 늦음') >= 0);
      if (!hit) return { found: false, rows: links.map((d) => d.parentNode ? d.parentNode.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) : '') };
      const rowText = hit.parentNode.textContent.replace(/\s+/g, ' ').trim();
      hit.click();
      return { found: true, rowText };
    });
    await sleep(500);
    const afterJump = await measure(page);
    const jumpCard3 = await cardState(page, 'te3');
    results.afterJump = afterJump;
    ck('T3-1 사유 목록: 12/20 이 아닌 12/27(일) 주일교제 지각 행에 "주일교제" 배지가 붙어 구분된다',
      jumpInfo.found && jumpInfo.rowText.indexOf('12/27(일)') >= 0 && jumpInfo.rowText.indexOf('주일교제') >= 0 && jumpInfo.rowText.indexOf('오후 늦음') >= 0, jumpInfo);
    ck('T3-2 주일교제 사유 날짜 클릭 → 출석체크 탭 · 세그먼트 주일교제 활성 · 안내 바에 "주일교제 (오후 교사모임) 출석체크를 수정합니다" · 요약 제목 "주일교제 (오후 교사모임) 출석"',
      !afterJump.missing && afterJump.active === '주일교제' && afterJump.jump.indexOf('12월 27일(일)') >= 0 && afterJump.jump.indexOf('주일교제 (오후 교사모임) 출석체크를 수정합니다') >= 0 && afterJump.jump.indexOf('위하영') >= 0 && afterJump.title.indexOf('주일교제 (오후 교사모임) 출석') >= 0,
      { jump: afterJump.jump, active: afterJump.active, title: afterJump.title });
    ck('T3-3 이동한 날(주일교제) 화면: 위하영 지각+사유 "오후 늦음" · 손탁안 결석+사유 "교통"',
      jumpCard3 && jumpCard3.on.join(',') === '⏰ 지각' && jumpCard3.why === '오후 늦음' && (await cardState(page, 'te7')).why === '교통', jumpCard3);

    /* 주간 이동(다음 주)으로 주일교제·주일학교가 같은 주일을 보는지 */
    await clickDay(page, '주일학교'); await sleep(300);
    await page.evaluate(() => { document.querySelector('.ch-drow-next').click(); }); await sleep(350);
    const sunNext = (await measure(page)).dateLab;
    await clickDay(page, '주일교제'); await sleep(350);
    const pmNextM = await measure(page);
    ck('T3-4 다음 주 이동: 주일학교·주일교제 모두 같은 주일(1월 3일(일))을 가리킨다', sunNext.indexOf('1월 3일(일)') >= 0 && pmNextM.dateLab.indexOf('1월 3일(일)') >= 0, { sunNext, pmNext: pmNextM.dateLab });

    /* T3-5 개인 달력: 같은 주일에 오전(주일학교)·오후(주일교제) 칸이 각각 있고, 주일교제 칸을 누르면 day=주일교제로 이동 */
    await clickTab(page, '출석현황'); await sleep(600);
    await page.evaluate(() => {
      const tr = Array.from(document.querySelectorAll('.ch-tchr-tb tr.row-link')).find((r) => r.textContent.indexOf('위하영') >= 0);
      if (tr) tr.click();
    });
    await sleep(500);
    const cal = await page.evaluate(() => {
      const pv = Array.from(document.querySelectorAll('.ch-tchr-pvseg .ch-btn')).map((b) => b.textContent.trim());
      const cSun = document.querySelector('.ch-tchr-dcell[data-key="2026-12-27"]');
      const cPm = document.querySelector('.ch-tchr-dcell[data-key="2026-12-27_pm"]');
      const info = (c) => c ? { txt: c.textContent.replace(/\s+/g, ' ').trim(), title: c.title, cls: c.className } : null;
      return { pv, sun: info(cSun), pm: info(cPm), overlay: !!document.querySelector('.ch-tchr-ycal') };
    });
    results.calendar = cal;
    ck('T3-5 개인 달력 보기 4버튼(전체|수요교제|주일교제|주일학교) · 12월에 오전(주일학교 2026-12-27)과 오후(주일교제 2026-12-27_pm) 칸이 각각 있다',
      cal.overlay && cal.pv.join('|') === '전체|수요교제|주일교제|주일학교' && !!cal.sun && !!cal.pm && cal.sun.txt.indexOf('오전') >= 0 && cal.pm.txt.indexOf('오후') >= 0 && cal.pm.title.indexOf('주일교제') >= 0,
      cal);
    await page.evaluate(() => { const y = document.querySelector('.ch-tchr-mo'); if (y) y.scrollIntoView({ block: 'start' }); });
    await sleep(200);
    await page.screenshot({ path: path.join(OUT, 'cal_all_390px.png'), fullPage: false });
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-pvseg .ch-btn')).find((x) => x.textContent.trim() === '주일교제'); if (b) b.click(); });
    await sleep(350);
    await page.screenshot({ path: path.join(OUT, 'cal_sun_pm_390px.png'), fullPage: false });
    const calClick = await page.evaluate(() => {
      const c = document.querySelector('.ch-tchr-dcell[data-key="2026-12-27_pm"]');
      if (c) c.click();
      return !!c;
    });
    await sleep(500);
    const afterCal = await measure(page);
    ck('T3-6 개인 달력 주일교제 칸 클릭 → 창 닫힘 · day=주일교제 이동 · 안내 바에 "주일교제 (오후 교사모임) 출석체크를 수정합니다"',
      calClick && afterCal.active === '주일교제' && afterCal.jump.indexOf('주일교제 (오후 교사모임) 출석체크를 수정합니다') >= 0 && afterCal.jump.indexOf('12월 27일(일)') >= 0 && afterCal.title.indexOf('주일교제 (오후 교사모임) 출석') >= 0,
      { calClick, jump: afterCal.jump, active: afterCal.active, title: afterCal.title });

    await page.close();
  }

  results.errors = errors;
  ck('E1 콘솔·페이지 오류 없음', errors.length === 0, errors);

  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ good, bad, results }, null, 2));
  console.log('PASS ' + good.length + ' / FAIL ' + bad.length);
  bad.forEach((b) => console.log('FAIL ' + b.name + ' ' + JSON.stringify(b.detail)));
  await browser.close();
  srv.close();
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
