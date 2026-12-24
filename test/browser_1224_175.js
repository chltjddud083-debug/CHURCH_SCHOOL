// 1224-175 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 학생관리 세그먼트: 상위 3개(출석 | 달란트 | 학생 명단) 한 줄 + 하위 2개(출석체크|출석현황 · 달란트 지급|달란트 현황)
//  · 유치부·초등부 배경 통일(#f8fafc / 카드 #ffffff / 테두리 #e2e8f0) — 왼쪽 세로 띠 색만 부서 구별(유치부 앰버 · 초등부 블루)
//  · 유치부 학생 카드에 「⬆ 초등부 승급」 버튼 없음
//  · 김하움 생활기록부: 3세·4세·5세·1학년~6학년 9탭, 3세 ● · 5세 비어 있음(● 없음) · 종합의견 원문
//  · 인쇄 미리보기(@media print): 3세·4세·5세·1학년~6학년 표
//  · 390·360px 가로 넘침 0 · 콘솔 에러 0
// usage: node test/browser_1224_175.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1224_175');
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

const HAUM_OPINION = '유순하며 웃음이 많습니다. 말씀 시간이나 분반 시간과 같은 긴 시간 앉아있어야 할때는 자주 움직이며 집중하기 어려워하는 듯 보이지만 말씀이나 교사의 말을 잘 듣고 있습니다. 특히 예수님 관련 공과에 관심을 가지며 십자가에서 고난을 받은 예수님, 예수님의 부활에 대해 관심을 가지고 질문합니다. 감수성과 공감능력이 높아 슬픈 내용을 들으면 눈물을 보이기도 합니다. 슬프거나 화날때는 눈물을 흘리거나 앉아있던 자리를 떠나 나가려고 하는 모습을 보일때도 있습니다. 마음을 알아주고 공감해주는 것이 중요하며 스킨십(안아주거나 머리를 쓰다듬어 주거나 눈맞춤 등)으로 관심을 표현해주는 것도 하움이와 가까워 질수있는 방법입니다. 가족과 친구, 교사를 좋아하고 표현을 아끼지 않습니다. 부모님께서 어린 세자녀가 있기에 머릿돌, 암송 등을 세심히 살펴주시기 어려워 꾸준히 해오지 못할때도 있습니다.';
const sauce = (g) => Object.assign({ area: '', attDays: '', absSick: '', absUnexcused: '', absOther: '', attNote: '', hobby: '', dream: '', teacher: '', opinion: '' }, g || {});

const TEACHERS = {
  _init: 1,
  tk1: { dept: 'kinder', name: '정행아', grade: '3세반', cids: ['ck3'] },
  tk4: { dept: 'kinder', name: '손효서', grade: '5세반', cids: ['ck5'] },
  te3: { dept: 'elem', name: '위하영', grade: '3학년', cids: ['c1'] },
  tmx1: { dept: 'elem', name: '최성영', grade: '교무' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  ck3: { cid: 'ck3', dept: 'kinder', name: '유치부 3세반', order: 3, teacherTids: ['tk1'] },
  ck4: { cid: 'ck4', dept: 'kinder', name: '유치부 4세반', order: 4, teacherTids: [] },
  ck5: { cid: 'ck5', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk4'] }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', teacher: '위하영', birth: '2018-03-06' },
    s2: { name: '김은후', grade: '5,6학년(남)', birth: '2015-08-17' }
  },
  church_stu_kinder: {
    gr: { name: '최그린', grade: '5세반', cid: 'ck3' },   /* 반은 3세반, 학년 글자는 예전 5세반 */
    kh: { name: '김하움', grade: '7세반', cid: 'ck5', teacher: '손효서(정), 박예진(부)', birth: '', phone: '010-5573-4240' }
  },
  church_record_kinder: {
    kh: {
      gender: '남', birth: '', school: '', saved: '', savedDate: '', address: '', homePhone: '', mobile: '',
      family: [
        { rel: '부', name: '김현진', birth: '', saved: 'o', phone: '', note: '' },
        { rel: '모', name: '김여원', birth: '', saved: 'o', phone: '', note: '' },
        { rel: '', name: '김하솜', birth: '', saved: '', phone: '', note: '' },
        { rel: '', name: '김하봄', birth: '', saved: '', phone: '', note: '' }
      ],
      grades: { '3세': sauce({ teacher: '김로운', opinion: HAUM_OPINION }) },
      updatedAt: 1798100000000, updatedBy: '최성영'
    }
  },
  church_record_elem: {},
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
  church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual_cats: {}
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

  const seed = () => {
    const u = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } };
    try { localStorage.clear(); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    try { localStorage.setItem('ch_push_intro_u_owner', '1'); localStorage.setItem('ch_push_intro_v2_u_owner', '1'); } catch (e) {}
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  async function openPortal(w, h) {
    const page = await browser.newPage();
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: w + 'x' + h, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(seed);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1000);
    await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'portal'); if (window.CH && window.CH.hubView) window.CH.hubView(); });
    await sleep(600);
    return page;
  }
  const shot = async (page, name, opt) => { const p = path.join(OUT, name); await page.screenshot(Object.assign({ path: p }, opt || {})); report.shots.push(p); return p; };

  const probe = () => {
    window.__seg = (sel) => {
      const t = document.querySelector(sel);
      if (!t) return null;
      const cs = getComputedStyle(t);
      return {
        track: { bg: cs.backgroundColor, radius: cs.borderRadius, pad: cs.paddingTop, gap: cs.columnGap },
        items: Array.from(t.querySelectorAll(':scope > .ch-btn, :scope > .ch-rec-gtab')).map((b) => {
          const s = getComputedStyle(b);
          const r = b.getBoundingClientRect();
          return { text: b.textContent.replace(/\s+/g, ' ').trim(), active: b.classList.contains('primary') || b.classList.contains('on'), bg: s.backgroundColor, color: s.color, weight: s.fontWeight, border: s.borderTopWidth, shadow: s.boxShadow, top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width), g: b.getAttribute('data-g') || '', dot: !!b.querySelector('.dot') };
        }),
        disp: cs.display, count: t.querySelectorAll(':scope > .ch-btn').length
      };
    };
    window.__over = () => document.documentElement.scrollWidth <= innerWidth + 1;
    window.__wrapCls = () => { const w = document.querySelector('.ch-deptscope'); return w ? w.className : ''; };
    window.__findBtn = (sel, txt) => Array.from(document.querySelectorAll(sel)).find((b) => b.textContent.replace(/\s+/g, ' ').trim().indexOf(txt) >= 0);
    window.__style = (sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); return { bg: s.backgroundColor, border: s.borderTopColor, left: s.borderLeftColor, lw: s.borderLeftWidth, color: s.color, shadow: s.boxShadow }; };
  };
  const segOk = (info) => !!info && info.track.bg === 'rgb(232, 237, 243)' && info.track.radius === '12px'
    && info.items.length > 0 && info.items.some((i) => i.active)
    && info.items.filter((i) => i.active).every((i) => i.bg === 'rgb(255, 255, 255)' && i.color === 'rgb(29, 78, 216)' && i.weight === '700' && i.shadow !== 'none')
    && info.items.filter((i) => !i.active).every((i) => i.bg === 'rgba(0, 0, 0, 0)' && i.color === 'rgb(71, 85, 105)' && i.weight === '600' && i.border === '0px');

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const page = await openPortal(w, h);
    await page.evaluate(probe);
    const R = report.sizes[key] = {};

    /* ===== 1) 학생관리 진입: 상위 3탭(출석 | 달란트 | 학생 명단) + 하위 2탭 ===== */
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.student'); if (m) m.click(); });
    await sleep(1100);
    await page.evaluate(probe);
    R.stuElem = await page.evaluate(() => ({
      tabs: window.__seg('.ch-stu-tabs'), sub: window.__seg('.ch-stu-subtabs'), dept: window.__seg('.ch-div'),
      wrap: window.__wrapCls(), wrapStyle: window.__style('.ch-deptscope'), over: window.__over()
    }));
    await shot(page, `1224_175_1_student_att_elem_${w}.png`);
    ck(w + ' 학생관리 상위 세그먼트 3개: 출석 | 달란트 | 학생 명단 (한 줄)', R.stuElem.tabs && R.stuElem.tabs.items.map((i) => i.text).join('|').replace(/[^가-힣|]/g, '') === '출석|달란트|학생명단' && R.stuElem.tabs.items.every((i) => i.top === R.stuElem.tabs.items[0].top) && segOk(R.stuElem.tabs), R.stuElem.tabs && R.stuElem.tabs.items.map((i) => ({ t: i.text, top: i.top })));
    ck(w + ' 처음엔 출석 → 하위 세그먼트 출석체크 | 출석현황', R.stuElem.sub && R.stuElem.sub.items.map((i) => i.text).join('|').replace(/[^가-힣|]/g, '') === '출석체크|출석현황' && R.stuElem.sub.items.find((i) => i.active).text.indexOf('출석체크') >= 0 && segOk(R.stuElem.sub), R.stuElem.sub && R.stuElem.sub.items.map((i) => ({ t: i.text, a: i.active })));
    ck(w + ' 초등부 배경: 차분한 슬레이트(#f8fafc) · 카드 왼쪽 띠 블루', R.stuElem.wrap.indexOf('dept-elem') >= 0 && R.stuElem.wrapStyle && R.stuElem.wrapStyle.bg === 'rgb(248, 250, 252)', R.stuElem.wrapStyle);
    ck(w + ' 학생관리(초등부) 가로 넘침 없음', R.stuElem.over, null);

    /* 달란트 탭 → 하위 달란트 지급 | 달란트 현황 */
    await page.evaluate(() => { const b = window.__findBtn('.ch-stu-tabs .ch-btn', '달란트'); if (b) b.click(); });
    await sleep(800);
    R.tal = await page.evaluate(() => ({ tabs: window.__seg('.ch-stu-tabs'), sub: window.__seg('.ch-stu-subtabs'), over: window.__over() }));
    await shot(page, `1224_175_2_student_tal_elem_${w}.png`);
    ck(w + ' 달란트 탭 → 하위 세그먼트 달란트 지급 | 달란트 현황', R.tal.tabs && R.tal.tabs.items.find((i) => i.active).text.indexOf('달란트') >= 0 && R.tal.sub && R.tal.sub.items.map((i) => i.text).join('|').replace(/[^가-힣|]/g, '') === '달란트지급|달란트현황' && segOk(R.tal.sub), R.tal.sub && R.tal.sub.items.map((i) => ({ t: i.text, a: i.active })));
    ck(w + ' 달란트(초등부) 가로 넘침 없음', R.tal.over, null);

    /* 유치부로 전환 → 배경·띠 색 확인 */
    await page.evaluate(() => { const b = window.__findBtn('.ch-div .ch-btn', '유치부'); if (b) b.click(); });
    await sleep(900);
    R.talKinder = await page.evaluate(() => ({ tabs: window.__seg('.ch-stu-tabs'), sub: window.__seg('.ch-stu-subtabs'), dept: window.__seg('.ch-div'), wrap: window.__wrapCls(), wrapStyle: window.__style('.ch-deptscope'), rowStyle: window.__style('.ch-tal tbody tr td, .ch-tal tr td'), over: window.__over() }));
    await shot(page, `1224_175_2_student_tal_kinder_${w}.png`);
    ck(w + ' 유치부 배경도 같은 #f8fafc (초등부와 통일)', R.talKinder.wrap.indexOf('dept-kinder') >= 0 && R.talKinder.wrapStyle && R.talKinder.wrapStyle.bg === 'rgb(248, 250, 252)', R.talKinder.wrapStyle);

    /* 출석 탭 → 출석체크 화면 (하위 세그먼트 유지) */
    await page.evaluate(() => { const b = window.__findBtn('.ch-stu-tabs .ch-btn', '출석'); if (b) b.click(); });
    await sleep(700);
    R.attKinder = await page.evaluate(() => ({ sub: window.__seg('.ch-stu-subtabs'), rows: document.querySelectorAll('.ch-att-grid > div, [data-sid]').length, over: window.__over() }));
    ck(w + ' 출석 탭으로 돌아오면 하위 출석체크 | 출석현황', R.attKinder.sub && R.attKinder.sub.items.map((i) => i.text).join('|').replace(/[^가-힣|]/g, '') === '출석체크|출석현황' && segOk(R.attKinder.sub), R.attKinder.sub && R.attKinder.sub.items.map((i) => i.text));

    /* 유치부 학생 명단 */
    await page.evaluate(() => { const b = window.__findBtn('.ch-stu-tabs .ch-btn', '학생 명단'); if (b) b.click(); });
    await sleep(800);
    R.rosterKinder = await page.evaluate(() => {
      const rb = document.querySelector('.ch-rec-open');
      const cards = Array.from(document.querySelectorAll('.ch-stu-card'));
      const c0 = document.querySelector('.ch-stu-card');
      return {
        tabs: window.__seg('.ch-stu-tabs'), sub: window.__seg('.ch-stu-subtabs'), dept: window.__seg('.ch-div'),
        wrap: window.__wrapCls(), wrapStyle: window.__style('.ch-deptscope'), cardStyle: c0 ? window.__style('.ch-stu-card') : null,
        cards: cards.map((c) => (c.querySelector('.ch-stu-nm') || c).textContent.trim()),
        btns: cards.length ? Array.from(cards[0].querySelectorAll('button')).map((b) => b.textContent.replace(/\s+/g, ' ').trim()) : [],
        promote: document.body.innerText.indexOf('초등부 승급') >= 0, recBtn: rb ? rb.textContent.trim() : '', over: window.__over()
      };
    });
    await shot(page, `1224_175_3_roster_kinder_${w}.png`);
    ck(w + ' 학생 명단 선택 시 하위 세그먼트 없음(숨김)', R.rosterKinder.sub && R.rosterKinder.sub.count === 0 && R.rosterKinder.sub.disp === 'none' && R.rosterKinder.tabs.items.find((i) => i.active).text.indexOf('학생 명단') >= 0, R.rosterKinder.sub);
    ck(w + ' 유치부 학생 카드에 「⬆ 초등부 승급」 버튼 없음', R.rosterKinder.cards.indexOf('김하움') >= 0 && !R.rosterKinder.promote && !R.rosterKinder.btns.some((t) => t.indexOf('승급') >= 0) && R.rosterKinder.btns.some((t) => t.indexOf('생활기록부') >= 0), R.rosterKinder.btns);
    ck(w + ' 유치부 카드: 흰 바탕 · 테두리 슬레이트 · 왼쪽 띠 앰버(#eab308)', R.rosterKinder.cardStyle && R.rosterKinder.cardStyle.bg === 'rgb(255, 255, 255)' && R.rosterKinder.cardStyle.left === 'rgb(234, 179, 8)' && R.rosterKinder.cardStyle.lw === '5px', R.rosterKinder.cardStyle);
    ck(w + ' 유치부 학생 명단 가로 넘침 없음', R.rosterKinder.over, null);

    /* 유치부 출석현황·학생 명단 비교용 초등부 띠 색은 위 stuElem에서 확인한 .ch-deptscope 배경으로 갈음. 초등부 명단 카드 띠 확인 */
    /* ===== 2) 김하움 생활기록부: 3세 탭 ● · 5세 비어 있음 ===== */
    await page.evaluate(() => { const c = Array.from(document.querySelectorAll('.ch-stu-card')).find((x) => x.textContent.indexOf('김하움') >= 0); const b = c && Array.from(c.querySelectorAll('button')).find((x) => x.textContent.indexOf('생활기록부') >= 0); if (b) b.click(); });
    await sleep(700);
    await page.evaluate(probe);
    R.rec = await page.evaluate(() => {
      const ov = document.getElementById('chRecOverlay');
      const on = ov && ov.querySelector('.ch-rec-gtab.on');
      const op = ov && ov.querySelector('textarea.ch-rec-op');
      return {
        open: !!ov, tabs: window.__seg('.ch-rec-gtabs'),
        grades: ov ? Array.from(ov.querySelectorAll('.ch-rec-gtab')).map((b) => b.getAttribute('data-g')).join(',') : '',
        on: on ? on.getAttribute('data-g') : '', op: op ? op.value : '', teacher: (() => { const f = Array.from(ov.querySelectorAll('.ch-rec-f')).find((x) => x.textContent.indexOf('분반교사') >= 0); const i = f && f.querySelector('input'); return i ? i.value : ''; })(),
        dots: ov ? Array.from(ov.querySelectorAll('.ch-rec-gtab')).filter((b) => b.querySelector('.dot')).map((b) => b.getAttribute('data-g')) : [],
        over: document.documentElement.scrollWidth <= innerWidth + 1, ovScroll: ov ? ov.scrollWidth <= ov.clientWidth + 1 : false,
        hd: (ov && ov.querySelector('div[style*="font-size:12px"]') || {}).textContent || ''
      };
    });
    await shot(page, `1224_175_4_record_kimhawom_${w}.png`);
    ck(w + ' 생활기록부 9개 학년 탭: 3세,4세,5세,1학년~6학년', R.rec.open && R.rec.grades === '3세,4세,5세,1학년,2학년,3학년,4학년,5학년,6학년' && segOk(R.rec.tabs), R.rec.grades);
    ck(w + ' 3세 탭에 ● · 5세 탭은 비어 있음(● 없음)', R.rec.on === '3세' && R.rec.dots.join(',') === '3세' && R.rec.op.indexOf('유순하며 웃음이 많습니다') === 0 && R.rec.op.length > 400 && R.rec.teacher === '김로운', { on: R.rec.on, dots: R.rec.dots, len: R.rec.op.length, t: R.rec.teacher });
    ck(w + ' 생활기록부 팝업 가로 넘침 없음', R.rec.over && R.rec.ovScroll, null);
    await page.evaluate(() => { const t = document.querySelector('#chRecOverlay textarea.ch-rec-op'); if (t) t.scrollIntoView({ block: 'center' }); });
    await sleep(250);
    await shot(page, `1224_175_4_record_opinion_${w}.png`);
    /* 5세 탭을 눌러 빈 탭 확인 */
    await page.evaluate(() => { const b = document.querySelector('.ch-rec-gtab[data-g="5세"]'); if (b) b.click(); });
    await sleep(300);
    R.rec5 = await page.evaluate(() => { const ov = document.getElementById('chRecOverlay'); const op = ov && ov.querySelector('textarea.ch-rec-op'); return { on: ov && ov.querySelector('.ch-rec-gtab.on').getAttribute('data-g'), op: op ? op.value : '' }; });
    ck(w + ' 5세 탭은 비어 있다 (종합의견 빈칸)', R.rec5.on === '5세' && R.rec5.op === '', R.rec5);
    await page.evaluate(() => { const b = document.querySelector('.ch-rec-gtab[data-g="3세"]'); if (b) b.click(); });
    await sleep(250);

    /* ===== 3) 인쇄 미리보기: 3세 · 4세 · 5세 · 1학년 ~ 6학년 표 ===== */
    await page.evaluate(() => { const b = document.getElementById('chRecPrintBtn'); if (b) b.click(); });
    await sleep(300);
    await page.emulateMediaType('print');
    await sleep(250);
    R.print = await page.evaluate(() => {
      const ps = document.getElementById('chRecPrint');
      const t2 = ps ? ps.querySelectorAll('table')[2] : null;
      const t3 = ps ? ps.querySelectorAll('table')[3] : null;
      return {
        cls: document.body.classList.contains('ch-printing-record'), printed: window.__printed || 0,
        exists: !!ps, tables: ps ? ps.querySelectorAll('table').length : 0,
        grades: t2 ? Array.from(t2.querySelectorAll('tr')).slice(3).map((r) => { const td = r.querySelectorAll('td')[1]; return td ? td.textContent.trim() : ''; }).filter((x) => x) : [],
        opGrades: t3 ? Array.from(t3.querySelectorAll('tr')).slice(2).map((r) => { const td = r.querySelectorAll('td')[0]; return td ? td.textContent.trim() : ''; }).filter((x) => x) : [],
        txt: ps ? ps.innerText.slice(0, 1500) : '',
        hasPhoto: ps ? ps.innerText.indexOf('사진') >= 0 : true
      };
    });
    await shot(page, `1224_175_5_print_kimhawom_${w}.png`, { fullPage: true });
    ck(w + ' 인쇄 미리보기: 표 4개 · 사진 칸 없음 · 인쇄 클래스', R.print.cls && R.print.printed === 1 && R.print.exists && R.print.tables === 4 && !R.print.hasPhoto, { c: R.print.cls, n: R.print.tables, p: R.print.hasPhoto });
    ck(w + ' 인쇄 양식 학년 행: 3세·4세·5세·1학년~6학년 9개', R.print.grades.join(',') === '3세,4세,5세,1학년,2학년,3학년,4학년,5학년,6학년' && R.print.opGrades.join(',') === '3세,4세,5세,1학년,2학년,3학년,4학년,5학년,6학년', R.print.grades);
    ck(w + ' 인쇄 양식에 김하움·김현진·3세 원문 의견', R.print.txt.indexOf('김하움') >= 0 && R.print.txt.indexOf('김현진') >= 0 && R.print.txt.indexOf('유순하며 웃음이 많습니다') >= 0, null);
    await page.emulateMediaType('screen');
    await sleep(150);
    await page.evaluate(() => { const ov = document.getElementById('chRecOverlay'); const b = ov ? Array.from(ov.querySelectorAll('button')).find((x) => x.textContent.trim() === '닫기') : null; if (b) b.click(); });
    await sleep(350);

    /* ===== 4) 초등부 학생 명단: 같은 흰 바탕 · 왼쪽 띠 블루 ===== */
    await page.evaluate(() => { const b = window.__findBtn('.ch-div .ch-btn', '초등부'); if (b) b.click(); });
    await sleep(900);
    R.rosterElem = await page.evaluate(() => {
      const c0 = document.querySelector('.ch-stu-card');
      return { wrap: window.__wrapCls(), wrapStyle: window.__style('.ch-deptscope'), cardStyle: c0 ? window.__style('.ch-stu-card') : null, over: window.__over() };
    });
    await shot(page, `1224_175_3_roster_elem_${w}.png`);
    ck(w + ' 초등부 카드: 유치부와 같은 흰 바탕 · 왼쪽 띠만 블루(#3b82f6)', R.rosterElem.wrap.indexOf('dept-elem') >= 0 && R.rosterElem.cardStyle && R.rosterElem.cardStyle.bg === 'rgb(255, 255, 255)' && R.rosterElem.cardStyle.left === 'rgb(59, 130, 246)' && R.rosterElem.wrapStyle.bg === 'rgb(248, 250, 252)', { c: R.rosterElem.cardStyle, w: R.rosterElem.wrapStyle });
    ck(w + ' 초등부 학생 명단 가로 넘침 없음', R.rosterElem.over, null);

    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  ck('콘솔 에러 0', realErrors.length === 0, realErrors.slice(0, 5));
  report.bad = bad;
  fs.writeFileSync(path.join(OUT, 'report_1224_175.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ bad, errors: report.errors.slice(0, 5), shots: report.shots.length }, null, 2));
  await browser.close();
  srv.close();
  process.exit(bad.length ? 1 : 0);
})();
