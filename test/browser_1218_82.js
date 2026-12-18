// 1218-82 검증: 학생관리 공백 축소·버튼 정리 8건
//  ① CSV 영어 제거·출석현황 버튼 한 줄  ② 미입력반 카드 기본 접힘/펼침
//  ③ 기간 단위 연·반·분·월 (날짜 줄 좌측 한 줄)  ④ 📋 일괄 · + 학생 추가 · 전체 반 한 줄
//  ⑤ 달란트 기간 버튼 상단 이동·패널 접힘  ⑥ 요약 카드 여백·캡션 압축
//  ⑦ 학생별 기간 총합 정렬·받기 간격 축소  ⑧ 필터 줄과 첫 카드 사이 여백 축소
// sizes: 390×844 · 1280×900 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 스크린샷
// usage: node test/browser_1218_82.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_82');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg' };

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
  te3: { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] },
  te7: { dept: 'elem', grade: '5,6학년(남)', name: '손탁안', cids: ['c2'] },
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te7'] }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'class', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2016-03-02' },
    s2: { name: '김은후', grade: '5,6학년(남)', cid: 'c2', birth: '2015-07-11' },
    s3: { name: '박장기', grade: '3학년', cid: 'c1', birth: '2016-09-09', lta: '2020-01-01' },
    s4: { name: '최하은', grade: '3학년', cid: 'c1', birth: '2016-11-20' },
    s5: { name: '정시우', grade: '5,6학년(남)', cid: 'c2', birth: '2015-04-05' }
  },
  church_att_elem: {
    '2026-01-11': { s1: true, s2: true },
    '2026-06-14': { s1: true, s2: true, s4: true },
    '2026-07-05': { s1: true, s2: true, s4: true, s5: true },
    '2026-07-12': { s1: true, s2: true, s4: true, s5: true },
    '2026-12-06': { s1: true, s2: true, s4: true, s5: true },
    '2026-12-13': { s1: true, s2: true, s4: true }
  },
  church_tal_elem: {
    '2026-07-12': { s1: { att: 1, verse: 2 }, s2: { att: 1 }, s4: { stone: 1 } },
    '2026-12-06': { s1: { att: 1, stone: 1 }, s4: { verse: 1 }, s5: { att: 1 } },
    '2026-12-13': { s1: { att: 1, verse: 2 }, s2: { att: 1, offer: 1 }, s4: { att: 1, verse: 1 }, s5: { att: 1 } }
  },
  church_stu_kinder: {}, church_att_kinder: {}, church_tal_kinder: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_teacher_att: {}, church_teacher_absn: {},
  church_teacher_off: {}, church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {}, church_backup: {},
  church_feedback: {}, church_ok: {}, church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}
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
    if (u.indexOf('firebaseio.com/') < 0) return origFetch ? origFetch(url, opt) : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    const m = (opt && opt.method) || 'GET';
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    window.__net.push({ m, p });
    let body = null;
    if (m === 'GET') body = JSON.parse(JSON.stringify(getPath(p)));
    else if (m === 'PUT') { setPath(p, JSON.parse(opt.body)); body = JSON.parse(opt.body); }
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
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  };
  window.__db = db;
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
  const report = { sizes: {}, shots: [], errors: [], dialogs: [] };

  const ADMIN = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };
  const TEACHER = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'class', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    report.sizes[key] = {};
    async function open(seed, wait) {
      const page = await browser.newPage();
      page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
      page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String(e && e.message || e).slice(0, 300) }));
      page.on('dialog', async (d) => { report.dialogs.push({ size: key, type: d.type(), msg: d.message().slice(0, 120) }); try { await d.accept(); } catch (e) {} });
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await page.evaluateOnNewDocument(stubPage, DATA);
      await page.evaluateOnNewDocument(seed);
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await sleep(wait || 900);
      return page;
    }
    const shot = async (page, name) => { const p = path.join(OUT, name + '_' + w + '.png'); await page.screenshot({ path: p }); report.shots.push(p); };
    const clickTab = async (page, label) => {
      await page.evaluate((lb) => {
        const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.replace(/\s+/g, ' ').trim().indexOf(lb) >= 0);
        if (b) b.click();
      }, label);
      await sleep(650);
    };

    /* ================= 관리자: 8건 ================= */
    let page = await open(ADMIN, 1000);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('학생관리') >= 0); if (b) b.click(); });
    await sleep(900);

    /* --- 출석현황: ①②③⑥⑧ --- */
    await clickTab(page, '출석현황');
    report.sizes[key].statCollapsed = await page.evaluate(() => {
      const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), cy: Math.round((r.top + r.bottom) / 2) }; };
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const over = document.documentElement.scrollWidth <= innerWidth + 1;
      const acts = Array.from(document.querySelectorAll('.ch-stat-acts .ch-btn'));
      const ar = acts.map(R);
      const actsSameRow = ar.length === 3 && Math.max(...ar.map((x) => x.t)) - Math.min(...ar.map((x) => x.t)) <= 1;
      const actsOverlap = ar.some((a, i) => i > 0 && a.l < ar[i - 1].r - 0.5);
      const actsIn = ar.every((x) => x.r <= innerWidth && x.l >= 0);
      const actsStyle = (() => { const e = document.querySelector('.ch-stat-acts'); if (!e) return null; const c = getComputedStyle(e); return { wrap: c.flexWrap, oneRow: e.getBoundingClientRect().height <= 48 }; })();
      const missCard = document.querySelector('.ch-miss-card');
      const missHd = document.querySelector('.ch-miss-hd');
      const missTg = document.querySelector('.ch-miss-tg');
      const missBodyBtns = Array.from(document.querySelectorAll('.ch-miss-card button')).filter((b) => !b.classList.contains('ch-miss-tg'));
      const drow = document.querySelector('.ch-drow-stat');
      const segBtns = Array.from(document.querySelectorAll('.ch-drow-stat .ch-stat-seg .ch-btn'));
      const sr = segBtns.map(R);
      const segSameRow = sr.length === 4 && Math.max(...sr.map((x) => x.t)) - Math.min(...sr.map((x) => x.t)) <= 1;
      const segOverlap = sr.some((a, i) => i > 0 && a.l < sr[i - 1].r - 0.5);
      const drowR = R(drow); const segR = segBtns.length ? R(segBtns[0]) : null;
      const segInLeft = !!document.querySelector('.ch-drow-stat .ch-drow-l .ch-stat-seg');
      const mid = document.querySelector('.ch-drow-stat .ch-drow-mid'); const sel = document.querySelector('.ch-drow-stat .ch-drow-r select');
      const drowParts = [segR, R(mid), R(sel)].filter(Boolean);
      const rowOneLine = !!drowR && drowR.h <= 46 && Math.max(...drowParts.map((x) => x.cy)) - Math.min(...drowParts.map((x) => x.cy)) <= 10;
      const filt = document.querySelector('.ch-stu-filt'); const main = document.querySelector('.ch-stu-filt + div');
      const firstCard = main && main.firstElementChild;
      const gap = !!(filt && firstCard) && Math.round(firstCard.getBoundingClientRect().top - filt.getBoundingClientRect().bottom);
      const sumCap = document.querySelector('.ch-sum-card .ch-sum-cap');
      const sumCard = document.querySelector('.ch-sum-card');
      return {
        over, actsLabels: acts.map(txt), actsSameRow, actsOverlap, actsIn, actsStyle,
        missCollapsed: !!missHd && txt(missTg) === '▾' && txt(missHd).indexOf('미입력') >= 0 && missBodyBtns.length === 0,
        missCardH: missCard ? Math.round(missCard.getBoundingClientRect().height) : null,
        segLabels: segBtns.map(txt), segSameRow, segOverlap, segInLeft, drowH: drowR && drowR.h, rowOneLine,
        filterCardGap: gap,
        sumCap: txt(sumCap), oldSumText: document.body.innerText.indexOf('출석 제외일·장기 결석 기간은') >= 0,
        sumPadTop: sumCard ? getComputedStyle(sumCard).paddingTop : null,
        tab: 'stat'
      };
    });
    await shot(page, '1218_82_stat_collapsed');

    /* 미입력반 펼침 → 접힘 */
    await page.evaluate(() => { const t = document.querySelector('.ch-miss-tg'); if (t) t.click(); });
    await sleep(420);
    report.sizes[key].missOpen = await page.evaluate(() => {
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const tg = document.querySelector('.ch-miss-tg');
      const card = document.querySelector('.ch-miss-card');
      const btns = Array.from(document.querySelectorAll('.ch-miss-card button')).filter((b) => !b.classList.contains('ch-miss-tg'));
      return { open: txt(tg) === '▴' && btns.length > 0 && txt(card).indexOf('아직 입력되지 않은 반') >= 0, toggle: txt(tg), btnCount: btns.length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, '1218_82_stat_miss_open');
    await page.evaluate(() => { const t = document.querySelector('.ch-miss-tg'); if (t) t.click(); });
    await sleep(380);
    report.sizes[key].missClosed = await page.evaluate(() => {
      const tg = document.querySelector('.ch-miss-tg');
      const btns = Array.from(document.querySelectorAll('.ch-miss-card button')).filter((b) => !b.classList.contains('ch-miss-tg'));
      return { closed: !!tg && tg.textContent.trim() === '▾' && btns.length === 0 };
    });

    /* 반기 모드 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-drow-stat .ch-stat-seg .ch-btn')).find((x) => x.textContent.trim() === '반'); if (b) b.click(); });
    await sleep(520);
    report.sizes[key].statHalf = await page.evaluate(() => {
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const drow = document.querySelector('.ch-drow-stat');
      const segBtns = Array.from(document.querySelectorAll('.ch-drow-stat .ch-stat-seg .ch-btn'));
      const sr = segBtns.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top }; });
      const months = Array.from(document.querySelectorAll('div[title]')).map((d) => d.getAttribute('title')).filter((x) => /^\d+월 · 출석/.test(x)).map((x) => parseInt(x, 10));
      const lab = txt(document.querySelector('.ch-drow-stat .ch-drow-lab'));
      return {
        lab, segSameRow: sr.length === 4 && Math.max(...sr.map((x) => x.t)) - Math.min(...sr.map((x) => x.t)) <= 1,
        segOverlap: sr.some((a, i) => i > 0 && a.l < sr[i - 1].r - 0.5),
        active: txt(segBtns.find((b) => b.classList.contains('primary'))),
        monthCount: months.length, months,
        graph: txt(document.body).indexOf('출석 추이 · 월별') >= 0,
        weeks: (txt(document.body).match(/체크한 주일 (\d+)회/) || [])[1] || '',
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, '1218_82_stat_half');
    /* 이전 반기 */
    await page.evaluate(() => { const b = document.querySelector('.ch-drow-stat .ch-drow-prev'); if (b) b.click(); });
    await sleep(480);
    report.sizes[key].statHalfPrev = await page.evaluate(() => {
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const lab = txt(document.querySelector('.ch-drow-stat .ch-drow-lab'));
      const months = Array.from(document.querySelectorAll('div[title]')).map((d) => d.getAttribute('title')).filter((x) => /^\d+월 · 출석/.test(x)).map((x) => parseInt(x, 10));
      return { lab, monthCount: months.length, months, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    /* 연 모드로 복귀 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-drow-stat .ch-stat-seg .ch-btn')).find((x) => x.textContent.trim() === '연'); if (b) b.click(); });
    await sleep(420);

    /* --- 학생 명단: ④⑧ --- */
    await clickTab(page, '학생 명단');
    report.sizes[key].roster = await page.evaluate(() => {
      const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), cy: Math.round((r.top + r.bottom) / 2), w: Math.round(r.width), h: Math.round(r.height) }; };
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const bulk = document.querySelector('#chStuBulk'); const add = document.querySelector('#chStuAdd'); const pick = document.querySelector('.ch-drow-roster .ch-stu-pick');
      const rr = [bulk, add, pick].map(R).filter(Boolean);
      const sameRow = rr.length === 3 && Math.max(...rr.map((x) => x.cy)) - Math.min(...rr.map((x) => x.cy)) <= 8;
      const overlap = rr.some((a, i) => i > 0 && a.l < rr[i - 1].r - 0.5);
      const inside = rr.every((x) => x.r <= innerWidth && x.l >= 0);
      const order = bulk && add && bulk.parentNode === add.parentNode && Array.from(add.parentNode.children).indexOf(bulk) === Array.from(add.parentNode.children).indexOf(add) - 1;
      const filt = document.querySelector('.ch-stu-filt'); const main = document.querySelector('.ch-stu-filt + div'); const firstCard = main && main.firstElementChild;
      const gap = !!(filt && firstCard) && Math.round(firstCard.getBoundingClientRect().top - filt.getBoundingClientRect().bottom);
      return {
        bulkLabel: txt(bulk), addLabel: txt(add), pickLabel: pick ? pick.options[pick.selectedIndex].textContent.trim() : '',
        sameRow, overlap, inside, order, noBar: document.querySelectorAll('.ch-roster-bar').length === 0 && !Array.from(document.querySelectorAll('button')).some((b) => b.textContent.indexOf('엑셀 일괄 등록') >= 0),
        filterCardGap: gap, over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, '1218_82_roster');
    /* 일괄 열기 */
    await page.evaluate(() => { const b = document.querySelector('#chStuBulk'); if (b) b.click(); });
    await sleep(600);
    report.sizes[key].rosterBulk = await page.evaluate(() => {
      const t = document.body.innerText.replace(/\s+/g, ' ');
      return { open: t.indexOf('학생 명단 표') >= 0, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await shot(page, '1218_82_roster_bulk');
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.replace(/\s+/g, '').trim() === '닫기'); if (b) b.click(); });
    await sleep(300);

    /* --- 달란트 현황: ⑤⑥⑦①⑧ --- */
    await clickTab(page, '달란트 현황');
    report.sizes[key].rankCollapsed = await page.evaluate(() => {
      const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const btn = document.querySelector('#chRkPerBtn');
      const inLeft = !!(btn && btn.closest('.ch-drow-l'));
      const drow = btn && btn.closest('.ch-drow');
      const dr = R(drow);
      const bR = R(btn);
      const sel = drow && drow.querySelector('.ch-drow-r select');
      const sr = R(sel);
      const oneLine = !!(dr && bR && sr) && dr.h <= 46 && Math.abs((bR.t + bR.b) / 2 - (sr.t + sr.b) / 2) <= 10;
      const dl = Array.from(document.querySelectorAll('.ch-rk-total > div:first-child button')).map(txt);
      const sorts = Array.from(document.querySelectorAll('.ch-rk-total .ch-rk-sorts .ch-btn'));
      const sortR = sorts.map(R);
      const sortSameRow = sortR.length === 3 && Math.max(...sortR.map((x) => x.t)) - Math.min(...sortR.map((x) => x.t)) <= 1;
      const sortOverlap = sortR.some((a, i) => i > 0 && a.l < sortR[i - 1].r - 0.5);
      const hint = document.querySelector('.ch-rk-hint');
      const totalCard = document.querySelector('.ch-rk-total');
      const sumCap = document.querySelector('.ch-sum-card .ch-sum-cap');
      const sumCard = document.querySelector('.ch-sum-card');
      const filt = document.querySelector('.ch-stu-filt'); const main = document.querySelector('.ch-stu-filt + div'); const firstCard = main && main.firstElementChild;
      const gap = !!(filt && firstCard) && Math.round(firstCard.getBoundingClientRect().top - filt.getBoundingClientRect().bottom);
      return {
        btnLabel: txt(btn), inLeft, oneLine,
        panelAbsent: document.querySelectorAll('.ch-rk-perbox').length === 0 && document.body.innerText.indexOf('달란트 합산 기간') < 0,
        dl, sortLabels: sorts.map(txt), sortSameRow, sortOverlap,
        hint: !!hint && hint.getBoundingClientRect().height <= 20,
        hintSize: hint ? getComputedStyle(hint).fontSize : null,
        totalPadTop: totalCard ? getComputedStyle(totalCard).paddingTop : null,
        sumCap: txt(sumCap), oldSum: document.body.innerText.indexOf('잔액은 전체 적립에서') >= 0,
        sumPadTop: sumCard ? getComputedStyle(sumCard).paddingTop : null,
        filterCardGap: gap, over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, '1218_82_rank_collapsed');
    /* 기간 패널 열기 */
    await page.evaluate(() => { const b = document.querySelector('#chRkPerBtn'); if (b) b.click(); });
    await sleep(520);
    report.sizes[key].rankOpen = await page.evaluate(() => {
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const box = document.querySelector('.ch-rk-perbox');
      const btn = document.querySelector('#chRkPerBtn');
      const lines = box ? Array.from(box.querySelectorAll('.ch-rk-line')) : [];
      const overflowLine = lines.some((ln) => ln.scrollWidth > ln.clientWidth + 1);
      return {
        open: !!box && txt(btn).indexOf('▴') >= 0 && txt(box).indexOf('상반기') >= 0 && txt(box).indexOf('하반기') >= 0 && Array.from(box.querySelectorAll('button')).some((b) => txt(b).indexOf('⚙ 기간') >= 0),
        lineOverflow: overflowLine, over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, '1218_82_rank_period_open');
    await page.evaluate(() => { const b = document.querySelector('#chRkPerBtn'); if (b) b.click(); });
    await sleep(420);
    report.sizes[key].rankClosed = await page.evaluate(() => ({ hidden: document.querySelectorAll('.ch-rk-perbox').length === 0 && (document.querySelector('#chRkPerBtn') || {}).textContent.indexOf('▾') >= 0 }));
    /* 받기 버튼·정렬 동작 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-rk-total .ch-rk-sorts .ch-btn')).find((x) => x.textContent.indexOf('많은 순') >= 0); if (b) b.click(); });
    await sleep(420);
    report.sizes[key].rankSort = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.ch-rk-row'));
      return { rows: rows.length, first: rows.length ? rows[0].innerText.replace(/\s+/g, ' ').slice(0, 40) : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await page.close();

    /* ================= 담당 교사: 명단 한 줄 (일괄 버튼 없음) ================= */
    page = await open(TEACHER, 1000);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('학생관리') >= 0); if (b) b.click(); });
    await sleep(900);
    await clickTab(page, '학생 명단');
    report.sizes[key].rosterTeacher = await page.evaluate(() => {
      const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), cy: Math.round((r.top + r.bottom) / 2), w: Math.round(r.width) }; };
      const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
      const add = document.querySelector('#chStuAdd'); const pick = document.querySelector('.ch-drow-roster .ch-stu-pick');
      const rr = [add, pick].map(R).filter(Boolean);
      const sameRow = rr.length === 2 && Math.abs(rr[0].cy - rr[1].cy) <= 8;
      const overlap = rr.length === 2 && rr[0].r > rr[1].l + 0.5;
      return {
        bulkHidden: !document.querySelector('#chStuBulk'),
        addLabel: txt(add), sameRow, overlap,
        inside: rr.every((x) => x.r <= innerWidth && x.l >= 0),
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    await shot(page, '1218_82_roster_teacher');
    await page.close();
  }

  await browser.close();
  srv.close();

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    const overCheck = (label, m) => { if (m && m.over === false) bad.push(k + '/' + label + ' 가로 넘침'); };
    ['statCollapsed', 'missOpen', 'statHalf', 'statHalfPrev', 'roster', 'rosterBulk', 'rankCollapsed', 'rankOpen', 'rankSort', 'rosterTeacher'].forEach((n) => overCheck(n, s[n]));
    const st = s.statCollapsed || {};
    if (st.actsLabels.join('|') !== '⬇ 출석기록|⬇ 학생통계|📊 리포트') bad.push(k + '/출석현황 버튼 이름: ' + JSON.stringify(st.actsLabels));
    if (!st.actsSameRow || st.actsOverlap || !st.actsIn || !st.actsStyle || st.actsStyle.wrap !== 'nowrap' || !st.actsStyle.oneRow) bad.push(k + '/출석현황 버튼 한 줄: ' + JSON.stringify({ same: st.actsSameRow, overlap: st.actsOverlap, in: st.actsIn, style: st.actsStyle }));
    if (!st.missCollapsed) bad.push(k + '/미입력반 기본 접힘: ' + JSON.stringify(st));
    if (st.segLabels.join('|') !== '연|반|분|월' || !st.segSameRow || st.segOverlap || !st.segInLeft) bad.push(k + '/기간 단위 좌측 한 줄: ' + JSON.stringify(st));
    if (!st.rowOneLine) bad.push(k + '/출석현황 날짜 줄 한 줄 아님: h=' + st.drowH);
    if (st.filterCardGap == null || st.filterCardGap > 6) bad.push(k + '/필터-첫카드 여백: ' + st.filterCardGap);
    if (st.sumCap !== '제외일·장기결석은 대상에서 제외' || st.oldSumText) bad.push(k + '/출석 요약 캡션: ' + JSON.stringify(st.sumCap));
    if (parseFloat(st.sumPadTop) > 8) bad.push(k + '/출석 요약 패딩: ' + st.sumPadTop);
    const mo = s.missOpen || {};
    if (!mo.open) bad.push(k + '/미입력반 펼침: ' + JSON.stringify(mo));
    if (!s.missClosed || !s.missClosed.closed) bad.push(k + '/미입력반 다시 접힘: ' + JSON.stringify(s.missClosed));
    const sh = s.statHalf || {};
    if (!/년 (상반기|하반기)$/.test(sh.lab || '') || sh.active !== '반' || sh.monthCount !== 6 || !sh.graph || !sh.segSameRow || sh.segOverlap || sh.weeks !== '4') bad.push(k + '/반기 모드: ' + JSON.stringify(sh));
    const sp = s.statHalfPrev || {};
    if (!/년 (상반기|하반기)$/.test(sp.lab || '') || sp.lab === sh.lab || sp.monthCount !== 6) bad.push(k + '/이전 반기: ' + JSON.stringify(sp));
    const ro = s.roster || {};
    if (ro.bulkLabel !== '📋 일괄' || ro.addLabel !== '+ 학생 추가' || !ro.sameRow || ro.overlap || !ro.inside || !ro.order || !ro.noBar) bad.push(k + '/명단 버튼 한 줄: ' + JSON.stringify(ro));
    if (ro.filterCardGap == null || ro.filterCardGap > 6) bad.push(k + '/명단 필터-첫카드 여백: ' + ro.filterCardGap);
    if (!s.rosterBulk || !s.rosterBulk.open) bad.push(k + '/일괄 열기: ' + JSON.stringify(s.rosterBulk));
    const rk = s.rankCollapsed || {};
    if (!/^📅 .+ ▾$/.test(rk.btnLabel || '') || !rk.inLeft || !rk.oneLine) bad.push(k + '/달란트 기간 버튼 상단: ' + JSON.stringify({ btn: rk.btnLabel, inLeft: rk.inLeft, oneLine: rk.oneLine }));
    if (!rk.panelAbsent) bad.push(k + '/달란트 기간 패널 기본 숨김 실패');
    if (rk.dl.indexOf('⬇ 받기') < 0) bad.push(k + '/달란트 받기 버튼: ' + JSON.stringify(rk.dl));
    if (rk.sortLabels.join('|') !== '학년 순|많은 순|적은 순' || !rk.sortSameRow || rk.sortOverlap) bad.push(k + '/정렬 버튼 한 줄: ' + JSON.stringify({ labels: rk.sortLabels, same: rk.sortSameRow, ov: rk.sortOverlap }));
    if (rk.sumCap.indexOf('잔액 = 전체 적립 − 전체 사용') < 0 || rk.oldSum) bad.push(k + '/달란트 요약 캡션: ' + JSON.stringify(rk.sumCap));
    if (parseFloat(rk.sumPadTop) > 8 || parseFloat(rk.totalPadTop) > 8) bad.push(k + '/달란트 카드 패딩: ' + JSON.stringify({ sum: rk.sumPadTop, total: rk.totalPadTop }));
    if (!rk.hint) bad.push(k + '/총합 안내 줄 압축: ' + JSON.stringify({ hint: rk.hint, size: rk.hintSize }));
    if (rk.filterCardGap == null || rk.filterCardGap > 6) bad.push(k + '/달란트 필터-첫카드 여백: ' + rk.filterCardGap);
    const rko = s.rankOpen || {};
    if (!rko.open || rko.lineOverflow) bad.push(k + '/달란트 기간 패널 열기: ' + JSON.stringify(rko));
    if (!s.rankClosed || !s.rankClosed.hidden) bad.push(k + '/달란트 기간 패널 닫기: ' + JSON.stringify(s.rankClosed));
    if (!s.rankSort || s.rankSort.rows < 1) bad.push(k + '/달란트 정렬 후 목록: ' + JSON.stringify(s.rankSort));
    const rt = s.rosterTeacher || {};
    if (!rt.bulkHidden || rt.addLabel !== '+ 학생 추가' || !rt.sameRow || rt.overlap || !rt.inside) bad.push(k + '/교사 명단 한 줄: ' + JSON.stringify(rt));
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  console.log(JSON.stringify({ ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_82.json') }, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_82.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  process.exit(bad.length === 0 && realErrors.length === 0 ? 0 : 1);
})();
