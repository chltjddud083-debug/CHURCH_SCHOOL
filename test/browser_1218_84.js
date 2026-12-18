// 1218-84 검증: 암송 글꼴이 얇아 보이던 문제 → 나눔스퀘어라운드 진짜 Bold(700)/ExtraBold(800) 적용
//  - document.fonts 에 700·800 웹폰트가 실제로 load 되었는지
//  - .ch-wk-v 의 computed font-weight === 700, .ch-wk-v.big === 800, 「미정」은 400
//  - CDP CSS.getPlatformFontsForNode 로 그 글자가 어느 폰트 파일로 그려졌는지
//    (나눔스퀘어라운드는 굵기가 달라도 글자 폭이 같아서 폭 비교로는 구분되지 않는다 → 그린 폰트 파일 이름으로 확인)
//  - 콘솔 에러 0 · 가로 넘침 0 · 스크린샷(암송 카드 확대 + 전체 화면)
// sizes: 390×844 · 1280×900 · 360×640
// usage: node test/browser_1218_84.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_84');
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

const Y = new Date().getFullYear();
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 }
};
const DATA = {
  church_users: USERS,
  church_classes: { c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: [] } },
  church_teachers: { tmx1: { dept: 'elem', grade: '교무', name: '최성영' } },
  church_stu_elem: { s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2016-03-02' } },
  church_att_elem: {}, church_teacher_att: {}, church_teacher_absn: {},
  church_week_elem: {
    [Y + '-12-14']: {
      sunday: Y + '-12-20',
      topic: '51과 새 하늘과 새 땅',
      verse: '요한계시록 21:1',
      verseText: '또 내가 새 하늘과 새 땅을 보니 첫 하늘과 첫 땅이 없어졌고',
      monthVerse: '시편 1:1 복 있는 사람은 악인들의 꾀를 따르지 아니하며',
      meetWed: '기도하고 나눔', meetWedBy: '위하영', meetSun: '주일 나눔', meetSunBy: '손탁안', updatedAt: 1
    }
  },
  church_curriculum: { [Y + '-12-20']: { elem: '새 하늘과 새 땅', no: '51' } },
  church_events: {}, church_stu_kinder: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_week_kinder: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {}, church_backup: {},
  church_feedback: {}, church_ok: {}, church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_teacher_off: {}
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  function getPath(p) {
    const seg = p.split('/').filter(Boolean); let cur = db;
    for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; }
    return cur === undefined ? null : cur;
  }
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    const m = (opt && opt.method) || 'GET';
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    const body = m === 'GET' ? JSON.parse(JSON.stringify(getPath(p))) : getPath(p);
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [[390, 844], [1280, 900], [360, 640]];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const report = { sizes: {}, shots: [], errors: [] };

  const ADMIN = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    report.sizes[key] = {};
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(ADMIN);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await page.evaluate(() => {
      window.__t = (e) => (e && e.textContent ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    });
    await sleep(900);
    const goMenu = async (label) => {
      await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'portal'); if (window.CH && window.CH.hubView) window.CH.hubView(); });
      await sleep(450);
      await page.evaluate((lb) => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf(lb) >= 0); if (b) b.click(); }, label);
      await sleep(1200);
      // 웹폰트가 다 받아질 때까지(최대 6초)
      await page.evaluate(async () => { try { await Promise.all([document.fonts.load('700 15px NanumSquareRound'), document.fonts.load('800 19px NanumSquareRound')]); await document.fonts.ready; } catch (e) {} });
      await page.evaluate(() => new Promise((r) => setTimeout(r, 350)));
    };
    await goMenu('주일 교회학교');

    report.sizes[key] = await page.evaluate(`(() => {
      const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };
      const v = document.querySelector('.ch-wk-verses .ch-wk-v');
      const vb = document.querySelector('.ch-wk .ch-wk-v.big');
      const emptyEl = Array.from(document.querySelectorAll('.ch-wk-v')).find((e) => __t(e) === '미정') || null;
      const cs = v ? getComputedStyle(v) : null;
      const faces = Array.from(document.fonts || []).map((f) => ({ family: f.family, weight: f.weight, status: f.status }));
      return {
        fontFamily: cs ? cs.fontFamily : '', fontWeight: cs ? cs.fontWeight : '',
        bigWeight: vb ? getComputedStyle(vb).fontWeight : null,
        emptyWeight: emptyEl ? getComputedStyle(emptyEl).fontWeight : null,
        fontCheck700: document.fonts.check('700 15px NanumSquareRound'),
        fontCheck800: document.fonts.check('800 19px NanumSquareRound'),
        fontCheck400: document.fonts.check('400 15px NanumSquareRound'),
        faces,
        verseText: v ? __t(v) : '', verses: document.querySelectorAll('.ch-wk-verses .ch-wk-v').length,
        bigText: vb ? __t(vb) : '',
        docW: document.documentElement.scrollWidth, innerW: innerWidth,
        wide: (() => { const a = []; document.querySelectorAll('*').forEach((el) => { const r = el.getBoundingClientRect(); if (r.right > innerWidth + 1) a.push(el.tagName + '.' + String(el.className || '').slice(0, 40) + ' r=' + Math.round(r.right)); }); return a.slice(0, 8); })(),
        box: R(document.querySelector('.ch-wk-verses')),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    })()`);

    /* CDP: 그 글자를 실제로 어느 폰트 파일이 그렸는지 */
    try {
      const client = await page.target().createCDPSession();
      await client.send('DOM.enable'); await client.send('CSS.enable');
      const doc = await client.send('DOM.getDocument', { depth: -1 });
      const fontsOf = async (sel) => {
        const q = await client.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: sel });
        if (!q || !q.nodeId) return null;
        const pf = await client.send('CSS.getPlatformFontsForNode', { nodeId: q.nodeId });
        return (pf.fonts || []).map((f) => ({ family: f.familyName, postScript: f.postScriptName, glyphs: f.glyphCount, isCustom: f.isCustomFont }));
      };
      report.sizes[key].platformFonts = await fontsOf('.ch-wk-verses .ch-wk-v');
      report.sizes[key].platformFontsBig = await fontsOf('.ch-wk .ch-wk-v.big');
      await client.detach();
    } catch (e) { report.sizes[key].platformFontsError = String(e && e.message).slice(0, 200); }

    /* 스크린샷: 암송 카드 확대 + 전체 화면 */
    const card = await page.$('.ch-wk-verses');
    if (card) {
      const p1 = path.join(OUT, '1218_84_verse_card_' + w + '.png');
      await card.screenshot({ path: p1 }); report.shots.push(p1);
    }
    const p2 = path.join(OUT, '1218_84_weekly_' + w + '.png');
    await page.screenshot({ path: p2 }); report.shots.push(p2);

    /* 수정 모드 입력칸(textarea)도 700 인지 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => __t(x).indexOf('수정') >= 0); if (b) b.click(); });
    await sleep(700);
    report.sizes[key].edit = await page.evaluate(`(() => {
      const ta = document.querySelector('.ch-wk-verses textarea');
      const inp = document.querySelector('.ch-wk-verses input');
      return { taWeight: ta ? getComputedStyle(ta).fontWeight : null, taFamily: ta ? getComputedStyle(ta).fontFamily : null,
        inpWeight: inp ? getComputedStyle(inp).fontWeight : null,
        over: document.documentElement.scrollWidth <= innerWidth + 1 };
    })()`);
    const p3 = path.join(OUT, '1218_84_edit_' + w + '.png');
    await page.screenshot({ path: p3 }); report.shots.push(p3);

    await page.close();
  }

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    if (!/NanumSquareRound/.test(s.fontFamily || '')) bad.push(k + '/폰트 패밀리: ' + s.fontFamily);
    if (s.fontWeight !== '700') bad.push(k + '/암송 본문 font-weight: ' + s.fontWeight);
    if (s.bigWeight !== '800') bad.push(k + '/제목 font-weight: ' + s.bigWeight);
    if (s.emptyWeight !== '400') bad.push(k + '/「미정」 font-weight: ' + s.emptyWeight);
    if (!s.fontCheck700 || !s.fontCheck800) bad.push(k + '/웹폰트 로드: ' + JSON.stringify({ c700: s.fontCheck700, c800: s.fontCheck800 }));
    const pf = (s.platformFonts || []).map((f) => f.postScript || f.family).join(',');
    if (!/NanumSquareRoundB$/.test(pf) && !/,NanumSquareRoundB,/.test(',' + pf + ',')) bad.push(k + '/암송 본문이 그려진 폰트(Bold 파일이어야 함): ' + pf);
    const pfb = (s.platformFontsBig || []).map((f) => f.postScript || f.family).join(',');
    if (!/NanumSquareRoundEB/.test(pfb)) bad.push(k + '/제목이 그려진 폰트(ExtraBold 파일이어야 함): ' + pfb);
    if (!s.over) bad.push(k + '/가로 넘침: ' + JSON.stringify({ docW: s.docW, innerW: s.innerW, wide: s.wide }));
    if (s.edit && s.edit.taWeight !== '700') bad.push(k + '/수정 입력칸 font-weight: ' + JSON.stringify(s.edit));
    if (s.edit && !s.edit.over) bad.push(k + '/수정 모드 가로 넘침');
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_84.json') };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_84.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close();
  process.exit(out.ok ? 0 : 1);
})();
