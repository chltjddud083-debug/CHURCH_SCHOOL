// 1223-155 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 학생 개인 출석 달력 날짜 칸 탭 → 그 학생·그날 출석 확인·수정 팝업(#stuDayEdit, 두 번째 레이어)
//  · 출석/결석/미체크 즉시 저장 + 사유 입력·빠른 선택 + 달력 즉시 반영
//  · 뒤로가기(popstate)로 이 팝업만 닫힘(달력 유지)
//  · 「전체 출석체크로 열기 →」 그 주일 출석체크로 이동
//  · 보기 전용 교사: 확인 전용 팝업(수정 버튼 없음)
// usage: node test/browser_1223_155.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1223_155');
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

const Y = 2026;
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
  u_t7: { name: '손탁안', role: 'teacher', dept: '초등부', uid: 'uid7', tid: 'te7', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 7 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2016-03-02', fphone: '010-1234-5678' },
    s2: { name: '김은후', grade: '5,6학년(남)', cid: 'c2', birth: '2015-07-11' },
    s4: { name: '최하은', grade: '3학년', cid: 'c1', birth: '2016-11-20' },
    s5: { name: '정시우', grade: '5,6학년(남)', cid: 'c2', birth: '2015-04-05' }
  },
  church_att_elem: {
    [Y + '-11-29']: { s1: true, s2: true, s4: true },
    [Y + '-12-06']: { s1: true, s2: true, s4: true, s5: true },
    [Y + '-12-13']: { s1: true, s2: true, s4: true }
  },
  church_tal_elem: { [Y + '-12-13']: { s1: { att: 1, verse: 2 }, s2: { att: 1 } } },
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_stu_kinder: {}, church_att_kinder: {}, church_tal_kinder: {}, church_week_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_week_elem: {}, church_curriculum: {},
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
      : { key: 'u_t7', name: '손탁안', role: 'teacher', dept: '초등부', tid: 'te7', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' } };
    sessionStorage.setItem('church_user', JSON.stringify(u));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  async function openPage(w, h, who) {
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: w + 'x' + h, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(seed, who);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1000);
    /* 메뉴 → 학생관리 → 출석체크 */
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'portal'); if (window.CH && window.CH.hubView) window.CH.hubView(); });
    await sleep(450);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('학생관리') >= 0); if (b) b.click(); });
    await sleep(1100);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.replace(/\s+/g, ' ').trim().indexOf('출석체크') >= 0); if (b) b.click(); });
    await sleep(700);
    return page;
  }
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); report.shots.push(p); };

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const page = await openPage(w, h, 'owner');
    const R = report.sizes[key] = {};

    /* 1) 학생(s1) 달력 열기 */
    await page.evaluate(() => {
      const row = document.querySelector('[data-sid="s1"]');
      const b = row ? Array.from(row.querySelectorAll('button')).find((x) => x.textContent.trim() === '📅') : null;
      if (b) b.click();
    });
    await sleep(500);
    R.calOpen = await page.evaluate(() => {
      const ov = Array.from(document.body.children).find((e) => e.style.position === 'fixed' && e.style.zIndex === '100001');
      const cells = ov ? ov.querySelectorAll('.ch-stu-cal-cell').length : 0;
      return { ov: !!ov, cells, title: ov ? ov.textContent.slice(0, 40) : '' };
    });
    await shot(page, `1223_155_1_calendar_${w}.png`);

    /* 2) 날짜 칸 탭 → 두 번째 레이어 팝업 */
    await page.evaluate((d) => { const c = document.querySelector('.ch-stu-cal-cell[data-date="' + d + '"]'); if (c) c.click(); }, Y + '-12-13');
    await sleep(350);
    R.dayOpen = await page.evaluate(() => {
      const de = document.getElementById('stuDayEdit');
      const cal = Array.from(document.body.children).find((e) => e.style.position === 'fixed' && e.style.zIndex === '100001');
      const box = de ? de.querySelector('.ch-studay-box') : null;
      const br = box ? box.getBoundingClientRect() : null;
      return {
        open: !!de, calStill: !!cal, text: de ? de.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
        pill: document.getElementById('stuDayStatusPill') ? document.getElementById('stuDayStatusPill').textContent : '',
        btns: ['present', 'absent', 'none'].map((k) => !!document.getElementById('stuDaySt_' + k)),
        link: document.getElementById('stuDayOpenCheck') ? document.getElementById('stuDayOpenCheck').textContent : '',
        boxW: br ? Math.round(br.width) : null, boxIn: br ? (br.left >= -0.5 && br.right <= innerWidth + 0.5) : false,
        z: de ? getComputedStyle(de).zIndex : null, over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, `1223_155_2_dayedit_${w}.png`);

    /* 3) 결석 → 즉시 저장 + 사유칸 + 달력 반영 */
    await page.evaluate(() => document.getElementById('stuDaySt_absent').click());
    await sleep(350);
    R.absent = await page.evaluate((d) => ({
      attVal: (window.__db.church_att_elem[d] || {}).s1,
      talAtt: (window.__db.church_tal_elem[d] && window.__db.church_tal_elem[d].s1) ? window.__db.church_tal_elem[d].s1.att : null,
      pill: document.getElementById('stuDayStatusPill').textContent,
      reasonInput: !!document.getElementById('stuDayReason'),
      chips: document.querySelectorAll('.ch-studay-chips button').length,
      cellTxt: (document.querySelector('.ch-stu-cal-cell[data-date="' + d + '"]') || {}).textContent || ''
    }), Y + '-12-13');
    await shot(page, `1223_155_3_absent_${w}.png`);

    /* 4) 빠른 사유 칩 → 즉시 저장 */
    await page.evaluate(() => { const c = Array.from(document.querySelectorAll('.ch-studay-chips button')).find((b) => b.textContent === '감기·병원'); if (c) c.click(); });
    await sleep(300);
    R.reason = await page.evaluate((d) => ({
      rsn: (window.__db.church_absn_elem[d] || {}).s1,
      inputVal: document.getElementById('stuDayReason') ? document.getElementById('stuDayReason').value : '',
      calNote: document.querySelector('body > div[style*="100001"]') ? document.querySelector('body > div[style*="100001"]').textContent.indexOf('감기·병원') >= 0 : false,
      pill: document.getElementById('stuDayStatusPill').textContent
    }), Y + '-12-13');
    await shot(page, `1223_155_4_reason_${w}.png`);

    /* 5) 출석으로 되돌리기 */
    await page.evaluate(() => document.getElementById('stuDaySt_present').click());
    await sleep(350);
    R.present = await page.evaluate((d) => ({
      attVal: (window.__db.church_att_elem[d] || {}).s1,
      rsn: (window.__db.church_absn_elem[d] || {}).s1 === undefined ? null : (window.__db.church_absn_elem[d] || {}).s1,
      talAtt: (window.__db.church_tal_elem[d] && window.__db.church_tal_elem[d].s1) ? window.__db.church_tal_elem[d].s1.att : null,
      pill: document.getElementById('stuDayStatusPill').textContent,
      cellTxt: (document.querySelector('.ch-stu-cal-cell[data-date="' + d + '"]') || {}).textContent || ''
    }), Y + '-12-13');

    /* 6) 뒤로가기(popstate) → 이 팝업만 닫고 달력 유지 */
    await page.evaluate(() => history.back());
    await sleep(450);
    R.back = await page.evaluate(() => ({
      day: !!document.getElementById('stuDayEdit'),
      cal: !!Array.from(document.body.children).find((e) => e.style.position === 'fixed' && e.style.zIndex === '100001')
    }));

    /* 7) 다시 열어 「전체 출석체크로 열기 →」 */
    await page.evaluate((d) => { const c = document.querySelector('.ch-stu-cal-cell[data-date="' + d + '"]'); if (c) c.click(); }, Y + '-12-13');
    await sleep(300);
    await page.evaluate(() => document.getElementById('stuDayOpenCheck').click());
    await sleep(450);
    R.jump = await page.evaluate(() => ({
      day: !!document.getElementById('stuDayEdit'),
      cal: !!Array.from(document.body.children).find((e) => e.style.position === 'fixed' && e.style.zIndex === '100001'),
      jump: document.querySelector('.ch-att-jump') ? document.querySelector('.ch-att-jump').textContent.replace(/\s+/g, ' ').trim() : '',
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    await shot(page, `1223_155_5_attjump_${w}.png`);

    /* 8) 기록 없는 주일(12-20): 결석 → 미체크(삭제) */
    await page.evaluate(() => { const row = document.querySelector('[data-sid="s1"]'); const b = row ? Array.from(row.querySelectorAll('button')).find((x) => x.textContent.trim() === '📅') : null; if (b) b.click(); });
    await sleep(400);
    await page.evaluate((d) => { const c = document.querySelector('.ch-stu-cal-cell[data-date="' + d + '"]'); if (c) c.click(); }, Y + '-12-20');
    await sleep(300);
    R.emptyState = await page.evaluate(() => ({ pill: document.getElementById('stuDayStatusPill').textContent }));
    await page.evaluate(() => document.getElementById('stuDaySt_absent').click());
    await sleep(300);
    R.emptyAbsent = await page.evaluate((d) => ({ attVal: (window.__db.church_att_elem[d] || {}).s1, pill: document.getElementById('stuDayStatusPill').textContent }), Y + '-12-20');
    await page.evaluate(() => document.getElementById('stuDaySt_none').click());
    await sleep(300);
    R.emptyNone = await page.evaluate((d) => {
      const m = window.__db.church_att_elem[d] || {};
      return { has: Object.prototype.hasOwnProperty.call(m, 's1'), pill: document.getElementById('stuDayStatusPill').textContent };
    }, Y + '-12-20');
    await page.evaluate(() => document.getElementById('stuDayCloseBtn').click());
    await sleep(200);

    /* 체크 */
    const ck = (cond, msg) => { if (!cond) bad.push(key + ' ' + msg); };
    ck(R.calOpen.ov && R.calOpen.cells > 50, '달력이 열리지 않음 ' + JSON.stringify(R.calOpen));
    ck(R.dayOpen.open && R.dayOpen.calStill, '날짜 팝업/달력 상태 이상 ' + JSON.stringify(R.dayOpen));
    ck(R.dayOpen.pill.indexOf('출석') >= 0 && R.dayOpen.btns.every(Boolean) && R.dayOpen.link === '전체 출석체크로 열기 →', '팝업 구성 이상 ' + JSON.stringify(R.dayOpen));
    ck(R.dayOpen.text.indexOf('이예승') >= 0 && R.dayOpen.text.indexOf('2026년 12월 13일(일)') >= 0, '팝업 이름/날짜 누락 ' + R.dayOpen.text);
    ck(R.dayOpen.boxIn && R.dayOpen.z === '100002' && R.dayOpen.over, '팝업 레이어/폭 이상 ' + JSON.stringify(R.dayOpen));
    ck(R.absent.attVal === false && R.absent.talAtt == null && R.absent.pill.indexOf('결석') >= 0 && R.absent.reasonInput && R.absent.chips >= 3 && R.absent.cellTxt.indexOf('❌') >= 0, '결석 저장/반영 이상 ' + JSON.stringify(R.absent));
    ck(R.reason.rsn === '감기·병원' && R.reason.inputVal === '감기·병원' && R.reason.calNote, '사유 저장/반영 이상 ' + JSON.stringify(R.reason));
    ck(R.present.attVal === true && R.present.rsn === null && R.present.talAtt === 1 && R.present.pill.indexOf('출석') >= 0 && R.present.cellTxt.indexOf('✅') >= 0, '출석 복원/연동 이상 ' + JSON.stringify(R.present));
    ck(!R.back.day && R.back.cal, '뒤로가기로 팝업만 닫히지 않음 ' + JSON.stringify(R.back));
    ck(!R.jump.day && !R.jump.cal && R.jump.jump.indexOf('이예승') >= 0 && R.jump.jump.indexOf('12월 13일') >= 0, '전체 출석체크 이동 이상 ' + JSON.stringify(R.jump));
    ck(R.emptyState.pill.indexOf('미체크') >= 0, '빈 주일 상태 표시 이상 ' + JSON.stringify(R.emptyState));
    ck(R.emptyAbsent.attVal === false && R.emptyAbsent.pill.indexOf('결석') >= 0, '빈 주일 결석 저장 이상 ' + JSON.stringify(R.emptyAbsent));
    ck(!R.emptyNone.has && R.emptyNone.pill.indexOf('미체크') >= 0, '미체크 삭제 이상 ' + JSON.stringify(R.emptyNone));
    await page.close();
  }

  /* 보기 전용 교사(다른 반) — 확인 전용 팝업 */
  {
    const page = await openPage(390, 844, 'teacher');
    /* 담당 반(c2) 기본 선택을 전체 반으로 바꿔 s1 달력 열기 */
    await page.evaluate(() => { const s = document.querySelector('.ch-stu-filt select.ch-stu-pick'); if (s) { s.value = ''; if (s.onchange) s.onchange(); } });
    await sleep(400);
    await page.evaluate(() => { const row = document.querySelector('[data-sid="s1"]'); const b = row ? Array.from(row.querySelectorAll('button')).find((x) => x.textContent.trim() === '📅') : null; if (b) b.click(); });
    await sleep(400);
    await page.evaluate((d) => { const c = document.querySelector('.ch-stu-cal-cell[data-date="' + d + '"]'); if (c) c.click(); }, Y + '-12-13');
    await sleep(300);
    const ro = report.sizes['ro-readonly'] = await page.evaluate(() => {
      const de = document.getElementById('stuDayEdit');
      return {
        open: !!de,
        txt: de ? de.textContent.replace(/\s+/g, ' ').trim().slice(0, 140) : '',
        hasBtns: !!document.getElementById('stuDaySt_present'),
        hasSave: !!document.getElementById('stuDayReasonSave'),
        link: !!document.getElementById('stuDayOpenCheck')
      };
    });
    await shot(page, '1223_155_6_readonly_390.png');
    if (!ro.open || ro.hasBtns || ro.hasSave || ro.txt.indexOf('🔒 출석 수정은 담당 반 교사·관리자만 할 수 있습니다.') < 0 || !ro.link) bad.push('보기 전용 팝업 이상 ' + JSON.stringify(ro));
    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots.map((p) => path.basename(p)) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1223_155.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close(); await browser.close();
  process.exit(out.ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
