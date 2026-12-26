// 1226-10 추가 요청 브라우저 검증 (Chrome 390×844 · 360×640)
//  교사 매뉴얼: 수동 링크 붙이기 입력칸 제거 · 첨부파일 클릭 → 앱 안 미리보기 모달(iframe)
//  · 새 탭 링크 · ✕/배경/뒤로가기(MH) 닫힘 · 외부 링크는 새 탭 fallback · 가로 넘침 0 · 콘솔 에러 0
// usage: node test/browser_1226_10_manual.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const PUPPETEER_ENTRY = 'file:///workspace/uilab/node_modules/puppeteer/lib/puppeteer/puppeteer.js';

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1226_10');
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

const DID = '1AbCdEfGhIjKlMnOpQrStUvWxYz01234';
const DURL = 'https://drive.google.com/file/d/' + DID + '/view?usp=drive_link';
const OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', permAdmin: true, perms: { elem: 'edit', mid: 'edit', manual: 'edit', student: 'edit' }, createdAt: 1 };
const DATA = {
  church_users: { u_owner: OWNER }, church_classes: {}, church_teachers: {},
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {}, church_log: {},
  church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {},
  church_manual_cats: {}, church_manual_drive: {},
  church_manual: {
    m1: { id: 'm1', title: '입학식 안내', body: '입학식 준비 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 1, updatedAt: 1000, updatedBy: '최성영',
      attachments: [{ title: '입학식 PPT', url: DURL }, { title: '외부 계획서', url: 'https://example.com/plan.pdf' }] }
  }
};

const stubPage = (data) => {
  const db = JSON.parse(JSON.stringify(data));
  window.__db = db;
  window.EventSource = function () { return { addEventListener() {}, close() {}, onerror: null, readyState: 2 }; };
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  function getPath(p) { const seg = p.split('/').filter(Boolean); let cur = db; for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; } return cur === undefined ? null : cur; }
  function setPath(p, val) { const seg = p.split('/').filter(Boolean); let cur = db; for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; } if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val; }
  const reply = (v) => Promise.resolve({ ok: true, status: 200, headers: { get: () => '"etag"' }, json: () => Promise.resolve(v === undefined ? null : JSON.parse(JSON.stringify(v))), text: () => Promise.resolve(JSON.stringify(v === undefined ? null : v)) });
  window.fetch = function (url, opt) {
    const u = String(url);
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : reply({});
    const m = (opt && opt.method) || 'GET';
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    if (m === 'GET') return reply(getPath(p));
    let body = null; try { body = opt && opt.body ? JSON.parse(opt.body) : null; } catch (e) {}
    if (m === 'PUT') { setPath(p, body); return reply(body); }
    if (m === 'DELETE') { setPath(p, null); return reply(null); }
    return reply(body);
  };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const pmod = await import(PUPPETEER_ENTRY);
  const puppeteer = pmod.default || pmod;
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const baseUrl = new URL(base);
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const bad = [], errors = [], shots = [];
  const ck = (name, pass, detail) => { if (!pass) bad.push({ name, detail }); };
  const newPage = async (w, h) => {
    const page = await browser.newPage();
    const esc = { v: false }; page.esc = esc;
    page.on('console', (m) => { if (esc.v && m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) errors.push({ size: w + 'x' + h, text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { if (esc.v) errors.push({ size: w + 'x' + h, text: String((e && e.message) || e).slice(0, 300) }); });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    /* 미리보기 iframe 이 실제 drive.google.com 으로 나가지 않게 외부 요청을 막는다(오프라인 테스트) */
    await page.setRequestInterception(true);
    page.on('request', (req) => { try { const u = req.url(); if (u.indexOf(baseUrl.origin) === 0 || u.indexOf('about:') === 0 || u.indexOf('data:') === 0) req.continue(); else req.abort(); } catch (e) {} });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument((u, origin) => {
      try {
        if (location.origin !== origin) return;
        if (sessionStorage.getItem('__seeded_manual_1226_10')) return;
        sessionStorage.setItem('__seeded_manual_1226_10', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_u_owner', String(Date.now()));
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        sessionStorage.setItem('church_hub_tab', 'home');
      } catch (e) {}
    }, OWNER, baseUrl.origin);
    return page;
  };
  const tx = (s) => s.replace(/\s+/g, ' ').trim();

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    const page = await newPage(w, h);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    page.esc.v = true;
    await sleep(1300);
    await page.click('.ch-dept[data-dept="유초등부"]'); await sleep(500);
    await page.click('.ch-menu-item[data-tab="manual"]'); await sleep(500);
    await page.click('.ch-mitem-hd'); await sleep(400);
    const pop = await page.evaluate(() => {
      const p = document.querySelector('.ch-manual-popup');
      if (!p) return null;
      const ls = Array.from(p.querySelectorAll('.ch-manual-atts .ch-manual-link'));
      const prev = p.querySelector('.ch-manual-preview-link');
      const ext = ls.find((a) => a.textContent.indexOf('외부 계획서') >= 0);
      return { n: ls.length, prevHref: prev && prev.getAttribute('href'), prevTarget: prev && prev.getAttribute('target'), extTarget: ext && ext.getAttribute('target'), extRel: ext && ext.getAttribute('rel'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' M-1 게시글 팝업 첨부: 드라이브 링크는 미리보기 · 외부 링크는 새 탭(_blank) fallback · 넘침 0', !!pop && pop.n === 2 && pop.prevHref === DURL && pop.prevTarget === null && pop.extTarget === '_blank' && pop.extRel.indexOf('noopener') >= 0 && pop.over, pop);

    await page.click('.ch-manual-popup .ch-manual-preview-link'); await sleep(600);
    const m1 = await page.evaluate(() => {
      const ov = document.getElementById('chManualPreviewOv');
      if (!ov) return null;
      const fr = ov.querySelector('.ch-manual-preview-frame');
      const nw = ov.querySelector('.ch-manual-preview-new');
      const r = ov.getBoundingClientRect();
      return { src: fr && fr.getAttribute('src'), title: (ov.querySelector('.ch-manual-preview-t') || {}).textContent, newHref: nw && nw.getAttribute('href'), newTarget: nw && nw.getAttribute('target'), hasX: !!ov.querySelector('.ch-manual-preview-x'), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight, over: document.documentElement.scrollWidth <= innerWidth + 1, mh: !!(history.state && history.state.mh) };
    });
    ck(tag + ' M-2 클릭 → 앱 안 미리보기 모달: iframe=/preview · 제목 · 새 탭 · ✕ · 화면에 꽉 참 · MH 기록 · 넘침 0', !!m1 && m1.src === 'https://drive.google.com/file/d/' + DID + '/preview' && tx(m1.title) === '입학식 PPT' && m1.newHref === DURL && m1.newTarget === '_blank' && m1.hasX && m1.mh && m1.over && m1.w <= m1.vw && m1.h <= m1.vh && m1.w >= m1.vw - 2, m1);
    if (w === 390) { const p = path.join(OUT, '1226_10_manual_preview_390px.png'); await page.screenshot({ path: p }); shots.push(p); }

    /* ✕ 닫기 */
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(500);
    ck(tag + ' M-3 ✕ → 미리보기 모달 닫힘 · 매뉴얼 팝업 유지', await page.evaluate(() => !document.getElementById('chManualPreviewOv') && !!document.querySelector('.ch-manual-popup')), null);

    /* 배경 클릭 닫기 */
    await page.click('.ch-manual-popup .ch-manual-preview-link'); await sleep(500);
    await page.evaluate(() => { const ov = document.getElementById('chManualPreviewOv'); const r = ov.getBoundingClientRect(); ov.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 2, clientY: 2 })); }); await sleep(300);
    ck(tag + ' M-4 배경 클릭 → 미리보기 모달 닫힘', await page.evaluate(() => !document.getElementById('chManualPreviewOv')), null);

    /* 뒤로가기(MH) 닫기 */
    await page.click('.ch-manual-popup .ch-manual-preview-link'); await sleep(500);
    const beforeBack = await page.evaluate(() => ({ ov: !!document.getElementById('chManualPreviewOv'), mh: !!(history.state && history.state.mh), tab: sessionStorage.getItem('church_hub_tab') }));
    await page.goBack({ timeout: 700 }).catch(() => {}); await sleep(600);
    const afterBack = await page.evaluate(() => ({ ov: !!document.getElementById('chManualPreviewOv'), pop: !!document.querySelector('.ch-manual-popup'), tab: sessionStorage.getItem('church_hub_tab'), hash: location.hash, over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck(tag + ' M-5 뒤로가기 → 미리보기 모달만 닫히고 매뉴얼 화면 유지', beforeBack.ov && beforeBack.mh && !afterBack.ov && afterBack.pop && afterBack.tab === 'manual' && afterBack.over, { beforeBack, afterBack });

    /* 수정 화면: 수동 링크 입력칸 없음 · 업로드/폴더/첨부 목록(미리보기) 유지 */
    await page.click('.ch-manual-popup .ch-mitem-edit'); await sleep(400);
    const ed = await page.evaluate(() => {
      const f = document.querySelector('.ch-manual-form');
      if (!f) return null;
      const a = f.querySelector('.ch-manual-atts-edit');
      return { hasTitleInput: !!f.querySelector('.ch-manual-att-title'), hasUrlInput: !!f.querySelector('.ch-manual-att-url'), hasAddBtn: !!f.querySelector('.ch-manual-att-add'), hasUpload: !!a.querySelector('.ch-manual-upload-btn'), hasFolder: !!a.querySelector('.ch-manual-folder-link'), links: a.querySelectorAll('.ch-manual-linkrow .ch-manual-link').length, dels: a.querySelectorAll('.ch-manual-att-del').length, prev: !!a.querySelector('.ch-manual-preview-link'), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' M-6 수정 화면: 링크 제목·주소·+ 링크 붙이기 없음 · 업로드 버튼·첨부 폴더 링크·첨부 2개·삭제·미리보기 유지 · 넘침 0', !!ed && !ed.hasTitleInput && !ed.hasUrlInput && !ed.hasAddBtn && ed.hasUpload && ed.hasFolder && ed.links === 2 && ed.dels === 2 && ed.prev && ed.over, ed);
    await page.click('.ch-manual-form .ch-manual-preview-link'); await sleep(500);
    ck(tag + ' M-7 수정 화면 첨부 클릭도 앱 안 미리보기 모달', await page.evaluate(() => { const ov = document.getElementById('chManualPreviewOv'); return !!ov && ov.querySelector('.ch-manual-preview-frame').getAttribute('src') === 'https://drive.google.com/file/d/' + '1AbCdEfGhIjKlMnOpQrStUvWxYz01234' + '/preview'; }), null);
    if (w === 390) { const p = path.join(OUT, '1226_10_manual_edit_390px.png'); await page.screenshot({ path: p }); shots.push(p); }
    await page.click('#chManualPreviewOv .ch-manual-preview-x'); await sleep(300);
    await page.close();
  }

  fs.writeFileSync(path.join(OUT, 'report_1226_10_manual.json'), JSON.stringify({ checksFailed: bad, consoleErrors: errors, shots }, null, 2));
  await browser.close(); srv.close();
  if (errors.length) console.log('CONSOLE ERRORS:\n' + errors.map((e) => JSON.stringify(e)).join('\n'));
  if (bad.length) { console.log('FAILED ' + bad.length); bad.forEach((b) => console.log('FAIL ' + b.name + ' ' + JSON.stringify(b.detail).slice(0, 500))); process.exit(1); }
  console.log('ALL MANUAL CHECKS PASSED · console errors 0 · shots: ' + shots.length);
  shots.forEach((s) => console.log(s));
})();
