// 1226-17 브라우저 검증 (Chrome 390×844 · 360×640) — 공유 링크 → 설치 웹앱 직행 정비
//  T1) 카톡 안드로이드 UA + 주일 공유 딥링크(/?tab=weekly&div=elem&date=2026-12-27):
//      📲 배너 <a href="intent://..."> 앵커 · 쿼리 보존 · fallback_url · 딥링크 진입 화면
//  T2) 카톡 안드로이드 UA + 해시 주소(/#student?church_div=elem&church_stu_tab=att):
//      intent 경로가 ?tab=student&div=elem 로 옮겨짐 · fallback_url 은 해시 포함 원 주소 · 화면은 학생 탭
//  T3) 네이버 안드로이드 인앱(360×640): intent 앵커 · 카톡 2단계로 안 바뀜 · 가로 넘침 0
//  T4) iOS 카톡: intent 없음 · kakaotalk://web/openExternal 앵커 · iOS 안내 문구
//  T5) 일반 Chrome(안드로이드): 배너 없음 · 딥링크 정상 진입 · 🔗 공유 모달의 링크 = C.shareUrl 규칙
//  T6) 카톡 첫 진입(자동 이동 시도 상태): rAF 가 멈춘 상황에서 배너 안내 줄이 「앱에서 열기」를 누르라고 바뀜 + 시도 기록
//  스크린샷: inapp17_kakao_390px.png · inapp17_hash_390px.png · inapp17_naver_360px.png
// usage: node test/browser_1226_17.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1226_17');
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

const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', kinder: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit', manual: 'edit', members: 'edit' }, permAdmin: true, createdAt: 1 }
};
const DATA = {
  church_users: USERS,
  church_classes: { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['tmx1'] } },
  church_teachers: { tmx1: { dept: 'elem', name: '최성영', grade: '교무' } },
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', teacher: '최성영' } }, church_stu_kinder: {},
  church_week_elem: { '2026-12-21': { sunday: '2026-12-27', topic: '예수님은 우리의 구주', hymn: '찬송 1장', updatedAt: 1 } },
  church_week_kinder: {},
  church_record_elem: {}, church_record_kinder: {},
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_curriculum: {}, church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin' }, church_pending: {}, church_sharefmt: {}, church_manual_cats: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__net = [];
  window.print = function () { window.__printed = (window.__printed || 0) + 1; };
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
    else if (m === 'POST') body = JSON.parse(opt.body || 'null');
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)), clone: () => null });
  };
  window.__db = db;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const UA_KAKAO = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.4.0';
const UA_NAVER = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 NAVER(inapp;like Gecko) 14.0';
const UA_IOS_KAKAO = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.4.0';
const UA_CHROME = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { checks: [], errors: [], shots: [], bad: [] };
  const ck = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail }); if (!pass) report.bad.push({ name, detail }); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); report.shots.push(p); return p; };
  const watch = (page, tag) => {
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) report.errors.push({ tag, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') report.errors.push({ tag, kind: 'pageerror', text: m.slice(0, 300) }); });
  };
  const uOwner = JSON.parse(JSON.stringify(USERS.u_owner)); uOwner.key = 'u_owner';
  const seedDeep = (u, recentTry) => {
    try { localStorage.clear(); } catch (e) {}
    try { localStorage.setItem('ch_push_intro_v3_' + u.key, '1'); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    if (recentTry) sessionStorage.setItem('church_inapp_try', JSON.stringify({ kind: recentTry, ts: Date.now() }));
  };
  const openInapp = async (w, h, ua, url, recentTry, tag) => {
    const page = await browser.newPage();
    watch(page, tag);
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.setUserAgent(ua);
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => {
      try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {}
    });
    await page.evaluateOnNewDocument(seedDeep, JSON.parse(JSON.stringify(uOwner)), recentTry || null);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1300);
    return page;
  };
  const readBar = (page) => page.evaluate(() => {
    const bar = document.getElementById('churchInappBar');
    const a = bar ? bar.querySelector('a') : null;
    const href = a ? (a.getAttribute('href') || '') : '';
    let fbDec = '';
    const m = href.match(/S\.browser_fallback_url=([^;]+);end/);
    if (m) { try { fbDec = decodeURIComponent(m[1]); } catch (e) {} }
    const r = bar ? bar.getBoundingClientRect() : null;
    return {
      bar: !!bar, tag: a ? a.tagName : '', text: a ? String(a.textContent || '').trim() : '', step: a ? a.getAttribute('data-step') : '',
      href, fbDec, tip: bar && bar.__sub ? String(bar.__sub.textContent || '').trim() : '',
      barW: bar ? bar.scrollWidth : 0, barCW: bar ? bar.clientWidth : 0, top: r ? r.top : -1,
      docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      inapp: window.__INAPP ? { kind: window.__INAPP.kind, android: window.__INAPP.android, ios: window.__INAPP.ios, skip: window.__INAPP.skip, intentUrl: window.__INAPP.intentUrl } : null,
      loc: location.pathname + location.search + location.hash, search: location.search,
      hubTab: sessionStorage.getItem('church_hub_tab'), div: sessionStorage.getItem('church_div'),
      bodyText: document.body ? document.body.innerText.replace(/\s+/g, ' ').slice(0, 400) : ''
    };
  });

  /* ===== T1: 카톡 안드로이드 + 주일 공유 딥링크 (390×844) ===== */
  {
    const deep = base + '?tab=weekly&div=elem&date=2026-12-27';
    const page = await openInapp(390, 844, UA_KAKAO, deep, 'kakao', 'kakao-deep');
    const info = await readBar(page);
    report.t1 = info;
    ck('390 T1-1 카톡 안드로이드: 배너 <a role="button" data-step="1">앱에서 열기</a> · intent://<host>/?tab=weekly&div=elem&date=2026-12-27#Intent;scheme=http;action=…BROWSABLE;S.browser_fallback_url=…;end · fallback_url 디코드 = 원래 딥링크 주소 그대로(쿼리 보존, package 없음)',
      info.bar && info.tag === 'A' && info.text === '앱에서 열기' && info.step === '1' && info.href.indexOf('intent://127.0.0.1:' + port + '/?tab=weekly&div=elem&date=2026-12-27#Intent;scheme=http;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=') === 0 && /;end$/.test(info.href) && info.fbDec === deep && info.href.indexOf('package=') < 0, info.href);
    ck('390 T1-2 배너 아래 한 줄 팁 = 「안 열리면 ⋯ → 다른 브라우저로 열기」 · 배너 가로 넘침 0 · 화면 위쪽(top=0) 고정',
      info.tip === '안 열리면 ⋯ → 다른 브라우저로 열기' && info.barW <= info.barCW + 1 && !info.docOverflow && info.top === 0, { tip: info.tip, w: [info.barW, info.barCW], top: info.top });
    ck('390 T1-3 딥링크 진입: 주일 탭 · 초등부(elem) · 2026-12-27 주 화면 · 주소 쿼리 정리',
      info.hubTab === 'sunday' && info.div === 'elem' && info.search === '' && info.bodyText.indexOf('12월 27일') >= 0, { hubTab: info.hubTab, div: info.div, search: info.search, body: info.bodyText.slice(0, 180) });
    await shot(page, 'inapp17_kakao_390px.png');
    await page.close();
  }

  /* ===== T2: 카톡 안드로이드 + 해시 주소 (390×844) ===== */
  {
    const hashUrl = base + '#student?church_div=elem&church_stu_tab=att';
    const page = await openInapp(390, 844, UA_KAKAO, hashUrl, 'kakao', 'kakao-hash');
    const info = await readBar(page);
    report.t2 = info;
    ck('390 T2-1 카톡 + 해시 주소: intent 경로가 /?tab=student&div=elem 로 옮겨짐 · fallback_url 디코드 = 해시까지 포함한 원래 주소 그대로',
      info.bar && info.tag === 'A' && info.href.indexOf('intent://127.0.0.1:' + port + '/?tab=student&div=elem#Intent;scheme=http;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=') === 0 && info.fbDec === hashUrl, { href: info.href, fb: info.fbDec });
    ck('390 T2-2 해시 주소로 열린 화면: 학생관리(student) 탭 · 초등부(elem) 선택 상태 그대로',
      info.hubTab === 'student' && info.div === 'elem' && info.bodyText.length > 20, { hubTab: info.hubTab, div: info.div, body: info.bodyText.slice(0, 120) });
    await shot(page, 'inapp17_hash_390px.png');
    await page.close();
  }

  /* ===== T3: 네이버 안드로이드 인앱 (360×640) ===== */
  {
    const deep = base + '?tab=weekly&div=kinder&date=2026-12-27';
    const page = await openInapp(360, 640, UA_NAVER, deep, 'naver', 'naver');
    const info = await readBar(page);
    report.t3 = info;
    ck('360 T3-1 네이버 인앱: kind=naver · intent 앵커(data-step=1, 「앱에서 열기」) · 쿼리 보존 · 카톡 전용 2단계 아님',
      info.inapp && info.inapp.kind === 'naver' && info.bar && info.tag === 'A' && info.step === '1' && info.text === '앱에서 열기' && info.href.indexOf('intent://127.0.0.1:' + port + '/?tab=weekly&div=kinder&date=2026-12-27#Intent;scheme=http;') === 0, info.href);
    ck('360 T3-2 360×640 배너 가로 넘침 0 · 유치부(kinder) 딥링크 진입',
      info.barW <= info.barCW + 1 && !info.docOverflow && info.div === 'kinder' && info.hubTab === 'sunday', { w: [info.barW, info.barCW], div: info.div, tab: info.hubTab });
    await shot(page, 'inapp17_naver_360px.png');
    await page.close();
  }

  /* ===== T4: iOS 카톡 ===== */
  {
    const deep = base + '?tab=weekly&div=elem&date=2026-12-27';
    const page = await openInapp(390, 844, UA_IOS_KAKAO, deep, 'kakao', 'ios-kakao');
    const info = await readBar(page);
    report.t4 = info;
    ck('390 T4-1 iOS 카톡: intent:// 없음(intentUrl="") · 앵커는 kakaotalk://web/openExternal?url=… (딥링크 인코딩 보존) · 안내 줄 「카톡 밖으로 열거나 오른쪽 위 ⋯ → Safari」',
      info.bar && info.tag === 'A' && info.text === '카톡 밖에서 열기' && info.href.indexOf('kakaotalk://web/openExternal?url=') === 0 && decodeURIComponent(info.href.replace('kakaotalk://web/openExternal?url=', '')) === deep && info.inapp && info.inapp.intentUrl === '' && info.tip === '카톡 밖으로 열거나 오른쪽 위 ⋯ → Safari', { href: info.href, tip: info.tip });
    await page.close();
  }

  /* ===== T5: 일반 Chrome — 배너 없음 · 딥링크 정상 · 공유 모달 링크 = C.shareUrl 규칙 ===== */
  {
    const deep = base + '?tab=weekly&div=elem&date=2026-12-27';
    const page = await openInapp(390, 844, UA_CHROME, deep, null, 'chrome');
    const info = await readBar(page);
    report.t5 = info;
    ck('390 T5-1 일반 안드로이드 Chrome: inapp skip=true · 📲 배너 없음 · 딥링크는 그대로 주일·초등부·2026-12-27 로 진입',
      !!info.inapp && info.inapp.skip === true && !info.bar && info.hubTab === 'sunday' && info.div === 'elem' && info.bodyText.indexOf('12월 27일') >= 0, { skip: info.inapp && info.inapp.skip, bar: info.bar, tab: info.hubTab });
    const shareRes = await page.evaluate(() => {
      const b = document.querySelector('.ch-share-btn'); if (b) b.click();
      return { clicked: !!b, info: window.CH && window.CH.lastShareInfo ? { url: window.CH.lastShareInfo.url, div: window.CH.lastShareInfo.div, date: window.CH.lastShareInfo.date, textSimple: window.CH.lastShareInfo.textSimple } : null, api: window.CH && window.CH.shareUrl ? window.CH.shareUrl('weekly', { div: 'elem', date: '2026-12-27' }) : '' };
    });
    await sleep(500);
    const ov = await page.evaluate(() => !!document.querySelector('.ch-share-ov'));
    report.t5share = shareRes;
    ck('390 T5-2 🔗 공유 모달: lastShareInfo.url = C.shareUrl 규칙(운영 주소 https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27) · 간단 링크 본문에 그 주소 포함',
      shareRes.clicked && !!shareRes.info && shareRes.info.url === 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27' && shareRes.info.textSimple.indexOf(shareRes.info.url) >= 0 && ov, shareRes);
    await page.close();
  }

  /* ===== T6: 카톡 첫 진입 — 자동 이동 시도 상태 (rAF 가 콜백을 안 부르게 막아 navigate 없이 배너만) ===== */
  {
    const deep = base + '?tab=weekly&div=elem&date=2026-12-27';
    const page = await browser.newPage();
    watch(page, 'kakao-auto');
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    await page.setUserAgent(UA_KAKAO);
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(() => {
      try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => undefined }); } catch (e) {}
      window.requestAnimationFrame = function () { window.__rafBlocked = (window.__rafBlocked || 0) + 1; return 1; };
    });
    await page.evaluateOnNewDocument(seedDeep, JSON.parse(JSON.stringify(uOwner)), null);
    await page.goto(deep, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1300);
    const info = await page.evaluate(() => {
      const bar = document.getElementById('churchInappBar');
      const a = bar ? bar.querySelector('a') : null;
      let tried = null; try { tried = JSON.parse(sessionStorage.getItem('church_inapp_try') || 'null'); } catch (e) {}
      return {
        autoPending: !!(window.__INAPP && window.__INAPP.autoPending), autoTried: !!(window.__INAPP && window.__INAPP.autoTried),
        rafBlocked: window.__rafBlocked || 0, try: tried, tip: bar && bar.__sub ? String(bar.__sub.textContent || '').trim() : '',
        tag: a ? a.tagName : '', step: a ? a.getAttribute('data-step') : '', text: a ? String(a.textContent || '').trim() : ''
      };
    });
    report.t6 = info;
    ck('390 T6-1 카톡 첫 진입: autoPending=true · church_inapp_try 기록 · 안내 줄 = 「안 열리면 「앱에서 열기」를 눌러 주세요」 · 앵커 그대로(data-step=1, 앱에서 열기)',
      info.autoPending === true && info.rafBlocked > 0 && !!info.try && info.try.kind === 'kakao' && info.tip === '안 열리면 「앱에서 열기」를 눌러 주세요' && info.tag === 'A' && info.step === '1' && info.text === '앱에서 열기', info);
    await page.close();
  }

  /* 운영 Firebase RTDB 쓰기/삭제 0건 확인은 T5 페이지에서 수집한 __net 으로 확인할 수 없으므로(닫힘) 별도 보고하지 않고 콘솔 에러만 본다 */
  const errors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  ck('콘솔 에러 0 (모든 시나리오)', errors.length === 0, errors.slice(0, 5));
  report.errors = errors;
  fs.writeFileSync(path.join(OUT, 'report_1226_17.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ total: report.checks.length, pass: report.checks.filter((x) => x.pass).length, bad: report.bad, errors: errors.slice(0, 5), shots: report.shots }, null, 2));
  await browser.close();
  srv.close();
  process.exit(report.bad.length ? 1 : 0);
})();
