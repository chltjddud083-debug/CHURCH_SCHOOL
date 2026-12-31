// 1226-31 브라우저 검증 — CHURCH_SCHOOL 💾 자동 백업 · 30일 자동 정리 · 복원 UI
//   ① 관리자로 앱을 열고 6초 뒤 자동 백업 1회: church_backups/2026-12-31 (KST) 생성 · 형식/용량 · 30일 초과(2026-11-30) 삭제 · 경계 2026-12-01 유지
//   ② 하루 1회 중복 방지: 같은 날 다시 열어도 오늘 키 덮어쓰기 0 · PUT 0
//   ③ [💾 백업] 탭의 「💾 자동 백업」 카드: 안내 문구 · 목록(날짜 · 용량 KB · 생성 시각) · 지금 백업 · JSON 다운로드 · 복원(인앱 확인 팝업 1회)
//   ④ 복원: 팝업 취소 → 쓰기 0 · 확인 → 데이터만 복원(church_users/ok/log/manual_files_data 제외)
//   · 390×844 · 360×640(가로 넘침 0) · 로컬 mock DB만 · 운영 Firebase 요청 0 · 콘솔 에러 0 · 시계 2026-12-31 09:05 KST 고정
//  스크린샷(기본 outDir=test/shots): auto_backup_1226_31_390.png
// usage: node test/browser_1226_31.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^((\.\.[\/\\])+)/, ''));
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

const NOW_ISO = '2026-12-31T09:05:00+09:00';
const TS_META_1130 = new Date('2026-11-30T08:00:00+09:00').getTime();
const TS_META_1201 = new Date('2026-12-01T08:30:00+09:00').getTime();

const U_OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 };
const USERS = { u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', salt: 's', hash: 'h', createdAt: 1 }, u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', createdAt: 3 } };

const BIG_PDF = 'data:application/pdf;base64,' + 'A'.repeat(60000);
const BIG_IMG = (c) => 'data:image/png;base64,' + c.repeat(60000);
const mkData = () => ({
  church_users: JSON.parse(JSON.stringify(USERS)),
  church_teachers: { _init: 1, tmx1: { dept: 'elem', grade: '교무', name: '최성영' } },
  church_classes: { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: [] } },
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', teacher: '위하영', cid: 'c1' } },
  church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: {}, church_talset_kinder: {}, church_talper_elem: {}, church_talper_kinder: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: { e1: { title: '성탄절', date: '2026-12-25' } }, church_evatt: {},
  church_log: { keep: { at: 1 } }, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {},
  church_ok: { uido: 'admin', uid3: 'member' }, church_pending: {}, church_sharefmt: {},
  church_manual: {}, church_manual_cats: {},
  church_manual_files_meta: { f1: { id: 'f1', name: '안내.pdf', mime: 'application/pdf', size: 9999 } },
  church_manual_files_data: { f1: { id: 'f1', name: '안내.pdf', mime: 'application/pdf', size: 9999, data: BIG_PDF } },
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_record_elem: {}, church_record_kinder: {},
  church_backup: { '20261130': { at: 1, data: { church_stu_elem: {} } } },
  church_budget_system: {
    state: { expenses: [{ memo: '간식', receiptImgs: [BIG_IMG('B')], receiptImg: BIG_IMG('C') }] },
    snapshots: [{ id: 's1', data: { expenses: [{ receiptImgs: [BIG_IMG('D')] }] } }]
  },
  church_backups: {
    '2026-11-30': { date: '2026-11-30', createdAt: TS_META_1130, by: '최성영', appVersion: '1226-30', sizeBytes: 2048, includedKeys: [], excludedKeys: [], data: { church_stu_elem: { s1: { name: '아주옛날' } } } },
    '2026-12-01': { date: '2026-12-01', createdAt: TS_META_1201, by: '최성영', appVersion: '1226-30', sizeBytes: 3072, includedKeys: [], excludedKeys: [], data: { church_stu_elem: { s1: { name: '옛이름' } } } },
    '_meta': {
      '2026-11-30': { date: '2026-11-30', createdAt: TS_META_1130, by: '최성영', appVersion: '1226-30', sizeBytes: 2048 },
      '2026-12-01': { date: '2026-12-01', createdAt: TS_META_1201, by: '최성영', appVersion: '1226-30', sizeBytes: 3072 }
    }
  }
});

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__db = db;
  window.__net = [];
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
  try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.resolve() } }); } catch (e) {}
  /* JSON 다운로드 Blob 가로채기 (파일 이름은 anchor.download 로, 내용은 __lastBlob 으로 확인) */
  try {
    const origCO = URL.createObjectURL.bind(URL);
    URL.createObjectURL = function (b) { window.__lastBlob = b; return origCO(b); };
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { window.__lastDl = { download: this.download, href: this.href }; try { /* jsdom 아님: 실제 이동 막기 */ } catch (e) {} };
  } catch (e) {}
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  function getPath(p) { const seg = p.split('/').filter(Boolean); let cur = db; for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; } return cur === undefined ? null : cur; }
  function setPath(p, val) { const seg = p.split('/').filter(Boolean); let cur = db; for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; } if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val; }
  const reply = (v) => Promise.resolve({ ok: true, status: 200, headers: { get: () => '"etag"' }, json: () => Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))), text: () => Promise.resolve(JSON.stringify(v === undefined ? null : v)), clone: () => null });
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : reply({});
    const m = ((opt && opt.method) || 'GET').toUpperCase();
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    if (m === 'GET') return reply(getPath(p));
    let body = null; try { body = opt && opt.body ? JSON.parse(opt.body) : null; } catch (e) {}
    if (m === 'PUT') { setPath(p, body); return reply(body); }
    if (m === 'PATCH') {
      const cur = getPath(p);
      if (body && typeof body === 'object' && Object.keys(body).some((k) => k.indexOf('/') >= 0)) Object.keys(body).forEach((k) => setPath(p + '/' + k, body[k]));
      else if (cur && typeof cur === 'object' && !Array.isArray(cur) && body && typeof body === 'object') { Object.assign(cur, body); setPath(p, cur); }
      else setPath(p, body);
      return reply(getPath(p));
    }
    if (m === 'DELETE') { setPath(p, null); return reply(null); }
    if (m === 'POST') return reply(body);
    return reply(getPath(p));
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
  let pass = 0, total = 0;
  const ck = (name, ok, detail) => { total++; if (ok) pass++; else console.log('  ✗ FAIL ' + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 500) : '')); };
  const errors = []; let realFirebase = 0;

  const newPage = async (w, h, user, data) => {
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0 && m.text().indexOf('navigator.vibrate') < 0) errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기' && m !== '교회학교 회계 접근 권한 없음') errors.push({ size: w + 'x' + h, kind: 'pageerror', text: m.slice(0, 300) }); });
    page.on('dialog', async (d) => { try { await d.dismiss(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setRequestInterception(true);
    page.on('request', (req) => { try { const u = req.url(); if (u.indexOf('.firebaseio.com') >= 0) { realFirebase++; req.abort(); return; } if (u.indexOf(base) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) req.continue(); else req.abort(); } catch (e) {} });
    await page.evaluateOnNewDocument(stubPage, data || mkData());
    await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {} });
    await page.evaluateOnNewDocument((u) => {
      try {
        if (sessionStorage.getItem('__seeded_1226_31')) return;
        sessionStorage.setItem('__seeded_1226_31', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_' + u.key, '1');
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        sessionStorage.setItem('church_hub_tab', 'members');
        sessionStorage.setItem('church_admin_tab', 'perm');
        sessionStorage.setItem('church_div', 'elem');
      } catch (e) {}
    }, user);
    await page.evaluateOnNewDocument((nowIso) => {
      try {
        var R = Date, F = new Date(nowIso).getTime();
        function D() { if (!(this instanceof D)) return new R(F).toString(); var a = [].slice.call(arguments); if (!a.length) return new R(F); return new (Function.prototype.bind.apply(R, [null].concat(a)))(); }
        D.now = function () { return F; }; D.parse = R.parse; D.UTC = R.UTC; D.prototype = R.prototype; Object.setPrototypeOf(D, R); Date = D;
      } catch (e) {}
    }, NOW_ISO);
    return page;
  };
  const shot = async (page, name) => { await sleep(150); await page.screenshot({ path: path.join(OUT, name) }); };
  const over = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const clickBtn = async (page, sel, text) => page.evaluate(({ sel, text }) => {
    const b = Array.from(document.querySelectorAll(sel)).find((x) => x.textContent.replace(/\s+/g, '').indexOf(text.replace(/\s+/g, '')) >= 0);
    if (b) { b.click(); return true; } return false;
  }, { sel, text });

  /* ======================= 390×844 메인 ======================= */
  {
    const page = await newPage(390, 844, U_OWNER);
    await page.goto(base + '?tab=members', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => !!document.querySelector('.ch-admintabs'), { timeout: 12000 }).catch(() => {});
    await sleep(300);

    /* A) 자동 백업 (관리자 접속 6초 뒤 하루 1회) */
    const auto0 = await page.evaluate(() => ({ has: !!((window.__db.church_backups || {})['2026-12-31']) }));
    ck('390 A1 6초 전에는 아직 오늘 자동 백업이 없다', auto0.has === false, auto0);
    await page.waitForFunction(() => !!((window.__db.church_backups || {})['2026-12-31']), { timeout: 9000 }).catch(() => {});
    await sleep(350);
    const a1 = await page.evaluate(() => {
      const b = window.__db.church_backups || {};
      const s = b['2026-12-31'] || null, m = (b._meta || {})['2026-12-31'] || null;
      let t = ''; try { t = JSON.stringify(s && s.data); } catch (e) {}
      return {
        s, m, hasOld: !!b['2026-11-30'], hasBound: !!b['2026-12-01'], metaOld: !!((b._meta || {})['2026-11-30']),
        legacy: !!(window.__db.church_backup || {})['20261130'],
        big: t.indexOf('data:image') >= 0 || t.indexOf('AAAAAAAA') >= 0, manualData: !!(s && s.data && s.data.church_manual_files_data),
        puts: window.__net.filter((x) => x.m === 'PUT' && x.p === 'church_backups/2026-12-31').length,
        metaPuts: window.__net.filter((x) => x.m === 'PUT' && x.p === 'church_backups/_meta/2026-12-31').length,
        delOld: window.__net.filter((x) => x.m === 'DELETE' && x.p === 'church_backups/2026-11-30').length,
        delOldMeta: window.__net.filter((x) => x.m === 'DELETE' && x.p === 'church_backups/_meta/2026-11-30').length,
        delBound: window.__net.filter((x) => x.m === 'DELETE' && /church_backups(\/_meta)?\/2026-12-01/.test(x.p)).length,
        delLegacy: window.__net.filter((x) => x.m === 'DELETE' && /^church_backup\//.test(x.p)).length,
        keys: s ? Object.keys(s) : []
      };
    });
    ck('390 A2 관리자로 앱을 열고 6초 뒤 자동 백업 1회: church_backups/2026-12-31 (KST 오늘) · { date, createdAt, by, appVersion, sizeBytes, includedKeys, excludedKeys, data }',
      !!a1.s && a1.puts === 1 && a1.s.date === '2026-12-31' && a1.s.createdAt === new Date(NOW_ISO).getTime() && a1.s.by === '최성영' && a1.s.appVersion === '1226-31' &&
      a1.s.sizeBytes > 0 && a1.s.sizeBytes < 30000 && Array.isArray(a1.s.includedKeys) && a1.s.includedKeys.indexOf('church_stu_elem') >= 0 &&
      Array.isArray(a1.s.excludedKeys) && a1.s.excludedKeys.indexOf('church_manual_files_data') >= 0 && a1.s.data.church_stu_elem.s1.name === '이예승' &&
      a1.keys.join(',') === 'date,createdAt,by,appVersion,sizeBytes,includedKeys,excludedKeys,data', a1);
    ck('390 A3 무거운 원본 제외: 첨부 church_manual_files_data 없음 · data:image/base64 0 · 용량 수십 KB 이하 · 메타(_meta/2026-12-31)도 저장',
      !a1.manualData && !a1.big && a1.s.sizeBytes < 30000 && !!a1.m && a1.m.sizeBytes === a1.s.sizeBytes && a1.metaPuts === 1, { size: a1.s && a1.s.sizeBytes, m: a1.m, big: a1.big });
    ck('390 A4 30일 초과 자동 정리: 2026-11-30 삭제(본문+메타) · 경계 2026-12-01 유지 · 구형 church_backup/20261130 미변경',
      a1.hasOld === false && a1.metaOld === false && a1.hasBound === true && a1.delOld === 1 && a1.delOldMeta === 1 && a1.delBound === 0 && a1.delLegacy === 0 && a1.legacy === true, a1);

    /* B) [💾 백업] 탭 → 💾 자동 백업 카드 */
    await clickBtn(page, '.ch-admintabs .ch-btn', '백업');
    await page.waitForFunction(() => !!document.querySelector('.ch-bk-row'), { timeout: 6000 }).catch(() => {});
    await sleep(450);
    const u1 = await page.evaluate(() => {
      const box = document.querySelector('.ch-bk'); if (!box) return { miss: true };
      const rows = Array.from(box.querySelectorAll('.ch-bk-row')).map((r) => ({ date: r.getAttribute('data-date'), sel: r.classList.contains('sel'), txt: r.textContent.replace(/\s+/g, ' ').trim() }));
      const acts = Array.from(box.querySelectorAll('.ch-bk-actions .ch-btn')).map((b) => b.textContent.trim());
      const r = (b) => { const q = b.getBoundingClientRect(); return { l: Math.round(q.left), r: Math.round(q.right), w: Math.round(q.width), t: Math.round(q.top), h: Math.round(q.height) }; };
      const ab = Array.from(box.querySelectorAll('.ch-bk-actions .ch-btn')).map(r);
      return { title: (box.querySelector('.ch-bk-title') || {}).textContent || '', note: (box.querySelector('.ch-bk-note') || {}).textContent || '', rows, acts, ab,
        selInfo: (box.querySelector('.ch-bk-selinfo') || {}).textContent || '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    const kb = a1.s.sizeBytes / 1024, wantKb = (kb >= 100 ? Math.round(kb) : Math.round(kb * 10) / 10) + ' KB';
    ck('390 B1 카드: 「💾 자동 백업」 · 안내 「첨부파일 원본(PDF·사진)은 용량 절약을 위해 제외됩니다 · 최근 30일 자동 유지」 · 버튼 [지금 백업 | JSON 다운로드 | 복원] 3개 한 줄 · 가로 넘침 0',
      !u1.miss && u1.title === '💾 자동 백업' && u1.note === '첨부파일 원본(PDF·사진)은 용량 절약을 위해 제외됩니다 · 최근 30일 자동 유지' &&
      u1.acts.join('|') === '지금 백업|JSON 다운로드|복원' && u1.ab.length === 3 && u1.ab[0].t === u1.ab[1].t && u1.ab[1].t === u1.ab[2].t && u1.over, u1);
    ck('390 B2 목록(최신순): 2026-12-31 선택 · 용량 KB · 09:05 생성 / 그 아래 2026-12-01 · 3 KB · 08:30 생성 (11-30 은 정리됨)',
      u1.rows.length === 2 && u1.rows[0].date === '2026-12-31' && u1.rows[0].sel && u1.rows[0].txt.indexOf(wantKb) >= 0 && u1.rows[0].txt.indexOf('09:05 생성') >= 0 &&
      u1.rows[1].date === '2026-12-01' && !u1.rows[1].sel && u1.rows[1].txt.indexOf('3 KB') >= 0 && u1.rows[1].txt.indexOf('08:30 생성') >= 0, { rows: u1.rows, wantKb });
    await shot(page, 'auto_backup_1226_31_390.png');

    /* C) 지금 백업 (수동) → 오늘 키 갱신 · 30일 정리 유지 */
    const putBefore = a1.puts;
    await page.evaluate(() => { const b = document.querySelector('#bkNow'); if (b) b.click(); });
    await sleep(1200);
    const c1 = await page.evaluate(() => ({
      puts: window.__net.filter((x) => x.m === 'PUT' && x.p === 'church_backups/2026-12-31').length,
      meta: window.__net.filter((x) => x.m === 'PUT' && x.p === 'church_backups/_meta/2026-12-31').length,
      toast: (document.getElementById('chToast') || {}).textContent || '',
      sel: (document.querySelector('.ch-bk-row.sel') || {}).getAttribute ? document.querySelector('.ch-bk-row.sel').getAttribute('data-date') : '',
      n: document.querySelectorAll('.ch-bk-row').length,
      btn: (document.querySelector('#bkNow') || {}).textContent || ''
    }));
    ck('390 C1 지금 백업: 오늘 키에 다시 저장(PUT +1) · 토스트 「오늘 자동 백업을 저장했습니다.」 · 목록 그대로(2개) · 2026-12-31 선택 · 버튼 복귀',
      c1.puts === putBefore + 1 && c1.meta >= 2 && c1.toast.indexOf('오늘 자동 백업을 저장했습니다.') >= 0 && c1.sel === '2026-12-31' && c1.n === 2 && c1.btn.trim() === '지금 백업', c1);

    /* D) JSON 다운로드 */
    await page.evaluate(() => { const b = document.querySelector('#bkDl'); if (b) b.click(); });
    await sleep(700);
    const d1 = await page.evaluate(async () => {
      const dl = window.__lastDl || null; let j = null;
      try { j = JSON.parse(await window.__lastBlob.text()); } catch (e) {}
      return { dl, j, keys: j ? Object.keys(j) : [] };
    });
    ck('390 D1 JSON 다운로드: 교회학교_백업_2026-12-31.json · { date, createdAt, by, appVersion, sizeBytes, includedKeys, excludedKeys, data, backupAt } · 첨부 원본 없음',
      !!d1.dl && d1.dl.download === '교회학교_백업_2026-12-31.json' && !!d1.j && d1.j.date === '2026-12-31' && d1.j.appVersion === '1226-31' &&
      !!d1.j.backupAt && d1.j.data.church_stu_elem.s1.name === '이예승' && !('church_manual_files_data' in d1.j.data) &&
      JSON.stringify(d1.j.data).indexOf('data:image') < 0 && JSON.stringify(d1.j.data).indexOf('AAAAAAAA') < 0, { dl: d1.dl, keys: d1.keys });

    /* E) 복원: 인앱 확인 팝업 1회 — 취소(쓰기 0) → 확인(데이터 복원) */
    await page.evaluate(() => { window.__db.church_stu_elem.s1.name = '바뀐이름'; window.__db.church_events.e1.title = '바뀐행사'; });
    const putN0 = await page.evaluate(() => window.__net.filter((x) => x.m === 'PUT').length);
    await page.evaluate(() => { const b = document.querySelector('#bkRestore'); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('.ch-dialog-ov'), { timeout: 4000 }).catch(() => {});
    await sleep(200);
    const e1 = await page.evaluate(() => {
      const ov = document.querySelector('.ch-dialog-ov'); if (!ov) return { miss: true };
      const msg = (ov.textContent || '').replace(/\s+/g, ' ').trim();
      const okb = Array.from(ov.querySelectorAll('button')).map((b) => ({ t: b.textContent.trim(), cls: b.className }));
      return { msg, okb, role: ov.getAttribute('role'), modal: ov.getAttribute('aria-modal') };
    });
    ck('390 E1 복원 → 인앱 확인 팝업 1회(role=dialog·aria-modal) · 「2026-12-31 09:05 자동 백업으로 복원할까요?」 · 「덮어」 · 「되돌릴 수 없습니다」 · 「첨부파일 원본(PDF·사진)은 복원되지 않습니다」 · 확인 버튼 danger',
      !e1.miss && e1.role === 'dialog' && e1.modal === 'true' && e1.msg.indexOf('2026-12-31 09:05') >= 0 && e1.msg.indexOf('복원할까요?') >= 0 &&
      e1.msg.indexOf('덮어') >= 0 && e1.msg.indexOf('되돌릴 수 없습니다') >= 0 && e1.msg.indexOf('첨부파일 원본(PDF·사진)은 복원되지 않습니다') >= 0 &&
      e1.okb.some((b) => b.t === '확인' && /danger/.test(b.cls)) && e1.okb.some((b) => b.t === '취소'), e1);
    await clickBtn(page, '.ch-dialog-ov button', '취소');
    await sleep(400);
    const e2 = await page.evaluate(() => ({
      dialogs: document.querySelectorAll('.ch-dialog-ov').length,
      name: window.__db.church_stu_elem.s1.name, title: window.__db.church_events.e1.title,
      puts: window.__net.filter((x) => x.m === 'PUT').length
    }));
    ck('390 E2 복원 팝업에서 취소 → 팝업 닫힘 · DB 쓰기 0 · 현재 데이터 그대로(바뀐이름·바뀐행사)',
      e2.dialogs === 0 && e2.puts === putN0 && e2.name === '바뀐이름' && e2.title === '바뀐행사', { putN0, e2 });

    await page.evaluate(() => { const b = document.querySelector('#bkRestore'); if (b) b.click(); });
    await page.waitForFunction(() => !!document.querySelector('.ch-dialog-ov'), { timeout: 4000 }).catch(() => {});
    await sleep(200);
    const netMark = await page.evaluate(() => window.__net.length);
    await clickBtn(page, '.ch-dialog-ov button', '확인');
    await page.waitForFunction(() => window.__db.church_stu_elem.s1.name === '이예승', { timeout: 5000 }).catch(() => {});
    await sleep(500);
    const e3 = await page.evaluate((netMark) => {
      const allPuts = window.__net.slice(netMark).filter((x) => x.m === 'PUT' && !/\/lastSeenAt$/.test(x.p)).map((x) => x.p);
      return {
        name: window.__db.church_stu_elem.s1.name, title: window.__db.church_events.e1.title,
        usersOk: window.__db.church_users.u_owner && window.__db.church_users.u_owner.role === 'owner' && window.__db.church_users.u_owner.salt === 's',
        okKeep: window.__db.church_ok && window.__db.church_ok.uido === 'admin' && window.__db.church_ok.uid3 === 'member',
        logKeep: window.__db.church_log && !!window.__db.church_log.keep,
        manualData: !!(window.__db.church_manual_files_data || {}).f1,
        allPuts,
        toast: (document.getElementById('chToast') || {}).textContent || '',
        dialogs: document.querySelectorAll('.ch-dialog-ov').length
      };
    }, netMark);
    const bad = e3.allPuts.filter((p) => /^(church_users|church_ok|church_pending|church_log|church_manual_files_data|church_backups|church_backup|church_feedback|church_push_queue|church_notice_read|church_sharefmt)/.test(p));
    ck('390 E3 확인 → 백업 내용으로 복원(학생 이예승 · 행사 성탄절) · 회원/권한/이력/첨부 원본은 덮어쓰지 않음 · 금지 경로 PUT 0 · 「복원 완료. 새로고침하면 반영됩니다.」 토스트',
      e3.name === '이예승' && e3.title === '성탄절' && e3.usersOk && e3.okKeep && e3.logKeep && e3.manualData && bad.length === 0 &&
      e3.allPuts.indexOf('church_stu_elem') >= 0 && e3.allPuts.indexOf('church_events') >= 0 && e3.toast.indexOf('복원 완료. 새로고침하면 반영됩니다.') >= 0 && e3.dialogs === 0,
      { e3, bad });

    ck('390 F1 화면 가로 넘침 0 (백업 카드 · 복원 후)', await over(page), null);
    await page.close();
  }

  /* ======================= 하루 1회 중복 방지 (같은 날 다시 열기) ======================= */
  {
    const data = mkData();
    /* 오늘(2026-12-31) 자동 백업이 이미 있는 상태 (createdAt 고정값) */
    const todaySnap = { date: '2026-12-31', createdAt: 111, by: '최성영', appVersion: '1226-31', sizeBytes: 999, includedKeys: ['church_stu_elem'], excludedKeys: ['church_manual_files_data'], data: { church_stu_elem: { s1: { name: '이미오늘' } } } };
    data.church_backups = { '2026-12-31': todaySnap, '_meta': { '2026-12-31': { date: '2026-12-31', createdAt: 111, by: '최성영', sizeBytes: 999 } }, '2026-11-30': { date: '2026-11-30', createdAt: 1, data: {} } };
    const page = await newPage(390, 844, U_OWNER, data);
    await page.goto(base + '?tab=members', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => !!document.querySelector('.ch-admintabs'), { timeout: 12000 }).catch(() => {});
    await sleep(7200);
    const r = await page.evaluate(() => ({
      s: window.__db.church_backups['2026-12-31'],
      puts: window.__net.filter((x) => x.m === 'PUT' && /^church_backups\//.test(x.p)).length,
      old: !!window.__db.church_backups['2026-11-30'],
      delOld: window.__net.filter((x) => x.m === 'DELETE' && x.p === 'church_backups/2026-11-30').length
    }));
    ck('390 G1 같은 날 다시 열기(오늘 백업 이미 있음): 오늘 백업 덮어쓰기 0(PUT 0 · createdAt 111 그대로 · 이름 「이미오늘」 유지) · 30일 초과 11-30 만 정리',
      r.s && r.s.createdAt === 111 && r.s.data.church_stu_elem.s1.name === '이미오늘' && r.puts === 0 && r.old === false && r.delOld === 1, r);
    await page.close();
  }

  /* ======================= 360×640 가로 넘침 ======================= */
  {
    const page = await newPage(360, 640, U_OWNER);
    await page.goto(base + '?tab=members', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => !!document.querySelector('.ch-admintabs'), { timeout: 12000 }).catch(() => {});
    await sleep(250);
    await clickBtn(page, '.ch-admintabs .ch-btn', '백업');
    await page.waitForFunction(() => !!document.querySelector('.ch-bk-row'), { timeout: 10000 }).catch(() => {});
    await sleep(300);
    const s = await page.evaluate(() => {
      const box = document.querySelector('.ch-bk'); if (!box) return { miss: true };
      const rows = box.querySelectorAll('.ch-bk-row').length;
      const meta = Array.from(box.querySelectorAll('.ch-bk-meta')).map((e) => { const r = e.getBoundingClientRect(); return { r: Math.round(r.right), txt: e.textContent.trim() }; });
      return { rows, over: document.documentElement.scrollWidth <= innerWidth + 1, overBox: box.scrollWidth <= box.clientWidth + 1, metaRight: Math.max.apply(null, meta.map((m) => m.r).concat([0])), iw: innerWidth, meta };
    });
    ck('360 H1 360×640 자동 백업 카드: 행 표시 · 가로 넘침 0(문서·카드) · 용량·시각 문구가 화면 안에 들어옴',
      !s.miss && s.rows >= 1 && s.over && s.overBox && s.metaRight <= s.iw, s);
    await page.close();
  }

  console.log('\n1226-31 브라우저 검증: ' + pass + '/' + total + ' 통과 · 콘솔 에러 ' + errors.length + ' · 실제 firebase 요청 ' + realFirebase);
  if (errors.length) console.log('errors:', JSON.stringify(errors.slice(0, 8)));
  const okAll = pass === total && errors.length === 0 && realFirebase === 0;
  await browser.close(); srv.close();
  process.exit(okAll ? 0 : 1);
})();
