// 1222-153 브라우저 검증 (Chrome 390×844)
//  · 뒤로가기 1회: 팝업 없이 토스트 + base 유지 → 2.5초 뒤 home 항목 복구
//  · 공지 캐시가 있으면 서버 응답 전에 팝업 즉시 표시 (GET 2개 병렬)
//  · 공지 저장: PUT 성공 즉시 모달 닫힘 + 푸시 대기열 실패 시 재시도 후 경고 토스트
//  · 쓰기 이력: 시스템 경로는 기록·사전 GET 없음, 사람이 바꾼 내용만 한글 기록
// usage: node test/browser_1222_153.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1222_153');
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

function baseData(extra) {
  const d = {
    church_users: {
      u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 },
      u_km: { name: '김지훈', role: 'teacher', dept: '초등부', fcmTokens: { tk1: { token: 'TOK1', ua: 'UA' } }, lastSeenAt: 1 },
    },
    church_classes: {}, church_teachers: { tmx1: { dept: 'elem', grade: '교무', name: '최성영' } },
    church_stu_elem: { s1: { name: '이예승', grade: '3학년', teacher: '최성영' } }, church_stu_kinder: {},
    church_att_elem: {}, church_tal_elem: {}, church_tal_kinder: {}, church_att_kinder: {},
    church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
    church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {},
    church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
    church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_pending: {},
    church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
    church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {},
    church_off_elem: {}, church_off_kinder: {}, church_sharefmt: {}, church_manual_cats: {}
  };
  return Object.assign(d, extra || {});
}

const stubPage = (data, opt) => {
  opt = opt || {};
  const db = JSON.parse(JSON.stringify(data));
  window.__writes = []; window.__calls = []; window.__resolved = [];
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
  window.fetch = function (url, o) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, o) : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve(''), clone: () => null });
    const m = ((o && o.method) || 'GET').toUpperCase();
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__calls.push({ m, p, at: Date.now() });
    let out = null, status = 200, okFlag = true, text = '';
    if (opt.failPush && p === 'church_push_queue' && m === 'POST') {
      okFlag = false; status = 500; out = { error: 'fail' }; text = 'fail';
    } else if (m === 'GET') out = JSON.parse(JSON.stringify(getPath(p)));
    else if (m === 'PUT') { out = JSON.parse(o.body); setPath(p, out); }
    else if (m === 'PATCH') {
      const body = JSON.parse(o.body), base = p ? getPath(p) || {} : db;
      let flat = false;
      Object.keys(body).forEach((k) => {
        const seg = k.split('/').filter(Boolean); let cur = base;
        if (seg.length > 1) { for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; } }
        if (body[k] === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = body[k];
        if (seg.length === 1) flat = true;
      });
      if (p) setPath(p, base); out = getPath(p);
    } else if (m === 'DELETE') { setPath(p, null); out = null; }
    else if (m === 'POST') { setPath(p + '/k' + (window.__calls.length), JSON.parse(o.body)); out = { name: 'k' }; }
    if (m !== 'GET') window.__writes.push({ m, p, raw: o && o.body ? String(o.body) : '' });
    const delay = (opt.getDelay && m === 'GET') ? opt.getDelay : 0;
    const payload = out;
    return new Promise((resolve) => setTimeout(() => { window.__resolved.push({ m, p, at: Date.now() }); resolve({ ok: okFlag, status, json: () => Promise.resolve(payload), text: () => Promise.resolve(text || JSON.stringify(payload)) }); }, delay));
  };
  window.__db = db;
};
const SEED = () => {
  sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
  sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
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
  const report = { errors: [], checks: {}, assets: [] };
  const bad = [];
  async function newPage(data, opt) {
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, data, opt || {});
    await page.evaluateOnNewDocument(SEED);
    return page;
  }

  /* A) 뒤로가기: 토스트만, base 유지, 2.5초 뒤 복구 */
  {
    const page = await newPage(baseData(), {});
    await page.goto(base + '?tab=portal', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1400);
    await page.evaluate(() => {
      history.replaceState({ ch: 'base' }, '');
      history.pushState({ ch: 1, tab: 'home' }, '');
      history.pushState({ ch: 1, tab: 'portal' }, '');
      history.back();
    });
    await sleep(200);
    await page.evaluate(() => history.back());
    await sleep(200);
    const first = await page.evaluate(() => {
      const tip = document.getElementById('chExitTip');
      return {
        tip: tip ? tip.textContent : '',
        dialog: !!document.querySelector('[role="dialog"]'),
        exitText: document.body.textContent.indexOf('앱을 종료하시겠습니까') >= 0,
        state: history.state,
        tab: sessionStorage.getItem('church_hub_tab'),
      };
    });
    await sleep(2700);
    const later = await page.evaluate(() => ({ tip: !!document.getElementById('chExitTip'), state: history.state }));
    report.checks.nav = { first, later };
    if (first.tip.indexOf('한 번 더 누르면 종료') < 0) bad.push('뒤로가기 토스트 없음: ' + JSON.stringify(first));
    if (first.dialog || first.exitText) bad.push('뒤로가기 때 종료 팝업이 뜸: ' + JSON.stringify(first));
    if (!first.state || first.state.ch !== 'base') bad.push('뒤로가기 직후 base 유지 안 됨: ' + JSON.stringify(first.state));
    if (first.tab !== 'home') bad.push('뒤로가기 후 홈 탭 아님: ' + first.tab);
    if (later.tip) bad.push('2.5초 뒤 토스트가 남아 있음');
    if (!later.state || later.state.ch !== 1 || later.state.tab !== 'home') bad.push('2.5초 뒤 home 항목 복구 안 됨: ' + JSON.stringify(later.state));
    report.assets = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\?v=/.test(n)).map((n) => n.split('/').pop()));
    await page.screenshot({ path: path.join(OUT, '1222_153_nav.png') });
    await page.close();
  }

  /* B) 공지 캐시 우선 표시 + GET 2개 병렬 */
  {
    const notice = { id: 'n2', title: '빠른 공지', body: '내용입니다', target: 'all', updatedAt: 100 };
    const page = await newPage(baseData({ church_notice: { all: notice }, church_notice_read: {} }), { getDelay: 1200 });
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('church_notice_cache_v1', JSON.stringify({ all: { id: 'n2', title: '빠른 공지', body: '내용입니다', target: 'all', updatedAt: 100 } }));
      localStorage.setItem('church_notice_read_cache_u_owner', JSON.stringify({ n1: 1 }));
    });
    await page.goto(base + '?tab=portal', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    /* 페이지가 막 뜼을 때: 캐시 우선 팝업이 서버 GET 응답(1.2초 지연) 전에 이미 떴는지 */
    const boot = await page.evaluate(() => {
      const ov = document.getElementById('chNoticeOverlay');
      const gets = window.__calls.filter((c) => c.m === 'GET' && (c.p === 'church_notice' || c.p.indexOf('church_notice_read') === 0));
      const resolved = window.__resolved.filter((c) => c.m === 'GET' && (c.p === 'church_notice' || c.p.indexOf('church_notice_read') === 0));
      const out = { ov: ov ? ov.textContent.slice(0, 60) : '', gets: gets.length, resolved: resolved.length, tab: sessionStorage.getItem('church_hub_tab') };
      if (!ov && window.CH && CH.getUser && CH.getUser()) {
        /* 기본 화면이 포털이 아니었다면 포털 화면을 한 번 그려 noticeCheck 를 바로 탄다 */
        sessionStorage.setItem('church_hub_tab', 'portal');
        const t0 = performance.now();
        if (CH.hubView) CH.hubView();
        const ov2 = document.getElementById('chNoticeOverlay');
        out.ms = performance.now() - t0; out.fallbackText = ov2 ? ov2.textContent.slice(0, 60) : '';
        out.resolvedAfter = window.__resolved.filter((c) => c.m === 'GET' && (c.p === 'church_notice' || c.p.indexOf('church_notice_read') === 0)).length;
      }
      return out;
    });
    await sleep(1400);
    const after = await page.evaluate(() => ({
      ovs: document.querySelectorAll('#chNoticeOverlay').length,
      text: document.getElementById('chNoticeOverlay') ? document.getElementById('chNoticeOverlay').textContent.slice(0, 60) : '',
      gets: window.__calls.filter((c) => c.m === 'GET' && (c.p === 'church_notice' || c.p.indexOf('church_notice_read') === 0)).map((c) => ({ p: c.p, at: c.at })),
      resolved: window.__resolved.filter((c) => c.m === 'GET' && (c.p === 'church_notice' || c.p.indexOf('church_notice_read') === 0)).length,
    }));
    report.checks.noticeCache = { boot, after };
    const bootShown = boot.ov || boot.fallbackText;
    if (!bootShown || bootShown.indexOf('빠른 공지') < 0) bad.push('캐시 우선 팝업이 바로 안 뜼: ' + JSON.stringify(boot));
    if ((boot.resolved || boot.resolvedAfter || 0) !== 0) bad.push('서버 GET 응답 뒤에야 팝업이 뜼: ' + JSON.stringify(boot));
    if (after.ovs !== 1 || after.text.indexOf('빠른 공지') < 0) bad.push('서버 응답 뒤 팝업 상태 이상: ' + JSON.stringify(after));
    const g = after.gets;
    if (g.length < 2 || Math.abs(g[0].at - g[1].at) > 80) bad.push('공지 GET 두 개가 병렬이 아님: ' + JSON.stringify(g));
    await page.screenshot({ path: path.join(OUT, '1222_153_notice_cache.png') });
    await page.close();
  }

  /* C) 공지 저장 즉시 닫힘 + 푸시 대기열 실패 재시도 후 경고 토스트 */
  {
    const page = await newPage(baseData(), { failPush: true });
    await page.goto(base + '?tab=portal', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1200);
    await page.evaluate(() => {
      sessionStorage.setItem('church_hub_tab', 'portal');
      if (window.CH && CH.hubView) CH.hubView();
    });
    await sleep(400);
    const opened = await page.evaluate(() => {
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const b = Array.from(document.querySelectorAll('button')).find((x) => t(x).indexOf('전체공지') >= 0);
      if (b) b.click();
      return !!b;
    });
    await sleep(350);
    await page.evaluate(() => {
      document.getElementById('chNoticeTitle').value = '새 공지 제목';
      document.getElementById('chNoticeBody').value = '새 공지 내용';
      document.getElementById('chNoticeSave').click();
    });
    await sleep(80);
    const immediate = await page.evaluate(() => {
      const toast = document.getElementById('chNoticeToast');
      return { card: !!document.querySelector('.ch-notice-admin-card'), toast: toast ? toast.textContent : '', pushCalls: window.__calls.filter((c) => c.p === 'church_push_queue').length };
    });
    await sleep(1000);
    const final = await page.evaluate(() => {
      const toast = document.getElementById('chNoticeToast');
      return { toast: toast ? toast.textContent : '', pushCalls: window.__calls.filter((c) => c.p === 'church_push_queue').length, notice: window.__db.church_notice.all || null };
    });
    report.checks.noticeSave = { opened, immediate, final };
    if (!opened) bad.push('전체공지 버튼 없음');
    if (immediate.card) bad.push('공지 저장 직후 모달이 바로 안 닫힘: ' + JSON.stringify(immediate));
    if (immediate.toast.indexOf('게시되었습니다') < 0) bad.push('공지 저장 완료 토스트 없음: ' + JSON.stringify(immediate));
    if (final.pushCalls !== 2) bad.push('푸시 대기열 재시도 횟수 이상: ' + final.pushCalls);
    if (final.toast.indexOf('푸시 알림 등록에 실패') < 0) bad.push('푸시 실패 경고 토스트 없음: ' + JSON.stringify(final.toast));
    if (!final.notice || final.notice.title !== '새 공지 제목') bad.push('공지 저장 안 됨: ' + JSON.stringify(final.notice));
    await page.screenshot({ path: path.join(OUT, '1222_153_notice_save.png') });
    await page.close();
  }

  /* D) 쓰기 이력: 시스템 경로 제외 + 사람이 바꾼 내용만 한글 기록 */
  {
    const page = await newPage(baseData(), {});
    await page.goto(base + '?tab=portal', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1200);
    const logCheck = await page.evaluate(async () => {
      const FB = CH.FB;
      const before = window.__calls.length;
      await fetch(FB + '/church_users/u_km/fcmTokens/tk2.json', { method: 'PATCH', body: JSON.stringify({ token: 'TOK2', ua: 'SamsungBrowser' }) });
      await fetch(FB + '/church_users/u_km/pushPrefs.json', { method: 'PATCH', body: JSON.stringify({ notice: false }) });
      await fetch(FB + '/church_users/u_km/lastSeenAt.json', { method: 'PUT', body: JSON.stringify(2) });
      await fetch(FB + '/church_push_queue.json', { method: 'POST', body: JSON.stringify({ type: 'notice', title: '공지', target: 'all', at: 1 }) });
      await fetch(FB + '/church_notice_read/u_km.json', { method: 'PUT', body: JSON.stringify({ id: 'n1', ids: { n1: 1 }, at: 1 }) });
      await new Promise((r) => setTimeout(r, 120));
      const afterSystem = { logs: Object.keys(window.__db.church_log || {}).length, gets: window.__calls.slice(before).filter((c) => c.m === 'GET').map((c) => c.p) };
      /* 캐시 이전 값이 있는 실제 내용 변경 */
      CH.cacheSet('church_stu_elem', JSON.parse(JSON.stringify(window.__db.church_stu_elem)));
      await fetch(FB + '/church_stu_elem/s1.json', { method: 'PATCH', body: JSON.stringify({ name: '이예승2' }) });
      await new Promise((r) => setTimeout(r, 150));
      return { afterSystem, logs: Object.values(window.__db.church_log || {}) };
    });
    const logs = logCheck.logs;
    report.checks.log = { afterSystem: logCheck.afterSystem, logs };
    if (logCheck.afterSystem.logs !== 0) bad.push('시스템 경로 쓰기가 이력에 기록됨: ' + logCheck.afterSystem.logs);
    // 사전 GET 은 시스템 경로로 안 가는지 (앱 로딩 중 GET 들은 제외: 시스템 경로 포함 여부만 확인)
    if (logCheck.afterSystem.gets.some((p) => /fcmTokens|pushPrefs|lastSeenAt|church_push_queue|church_notice_read/.test(p))) bad.push('시스템 경로 사전 GET 발생: ' + logCheck.afterSystem.gets.join(','));
    if (!logs.some((l) => l.cat === '학생' && /이름: 이예승 >>> 이예승2/.test(l.chg))) bad.push('학생 이름 변경 이력 이상: ' + JSON.stringify(logs).slice(0, 400));
    await page.close();
  }

  const assetsOk = report.assets.some((a) => a === 'nav.js?v=1222-153') && report.assets.some((a) => a === 'hub-core.js?v=1222-153') && report.assets.some((a) => a === 'notice.js?v=1222-153') && report.assets.some((a) => a === 'sw.js?v=1222-153' || true);
  if (!report.assets.some((a) => a === 'nav.js?v=1222-153') || !report.assets.some((a) => a === 'hub-core.js?v=1222-153') || !report.assets.some((a) => a === 'notice.js?v=1222-153')) bad.push('캐시 버전 에셋 확인 실패: ' + JSON.stringify(Array.from(new Set(report.assets)).slice(0, 12)));
  if (report.assets.some((a) => /1222-152/.test(a))) bad.push('구버전 1222-152 에셋 요청 남음');
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, checks: Object.keys(report.checks), shots: fs.readdirSync(OUT) };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1222_153.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close(); await browser.close();
  process.exit(out.ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
