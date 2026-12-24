// 1224-171 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 학생관리 → 학생 명단: 각 학생 카드에 📄 생활기록부 버튼 (권한 없으면 🔒)
//  · 김하움 생활기록부 팝업: 인적사항(학생 정보 자동) · 가족사항 4명 · 5세 종합의견 실제 표시
//  · 저장(PUT church_record_kinder/kh) · 다시 열어 확인
//  · 인쇄 / PDF: @media print A4 세로 표 양식(사진 칸 없음)
//  · 권한 스위치 RECORD_OPEN_ALL_TEACHERS = true: 다른 반 담당 교사도 열람·수정 가능
//  · 보기 전용(viewer): 🔒 + 안내 토스트, 팝업 없음
//  · 콘솔 에러 0, 가로 넘침 0
// usage: node test/browser_1224_171.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1224_171');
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
  tk1: { dept: 'kinder', name: '김유치', grade: '3세반', cids: ['ck3'] },
  tk2: { dept: 'kinder', name: '김로운', grade: '5세반', cids: ['ck'] },
  te3: { dept: 'elem', name: '위하영', grade: '3학년', cids: ['c1'] },
  te7: { dept: 'elem', name: '손탁안', grade: '5,6학년(남)', cids: ['c2'] },
  tmx1: { dept: 'elem', name: '최성영', grade: '교무' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te7'] },
  ck: { cid: 'ck', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk2'] },
  ck3: { cid: 'ck3', dept: 'kinder', name: '유치부 3세반', order: 3, teacherTids: ['tk1'] }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', kinder: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 1 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 },
  u_t7: { name: '손탁안', role: 'teacher', dept: '초등부', uid: 'uid7', tid: 'te7', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 7 },
  u_v: { name: '보기교사', role: 'viewer', dept: '초등부', uid: 'uidv', perms: { elem: 'view', student: 'view' }, createdAt: 8 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', teacher: '위하영', birth: '2017-04-01' },
    s2: { name: '김은후', grade: '5,6학년(남)', cid: 'c2', teacher: '손탁안' }
  },
  church_stu_kinder: {
    kh: { name: '김하움', grade: '5세반', cid: 'ck', teacher: '김로운', birth: '2021-05-10', phone: '010-1111-2222' }
  },
  church_record_kinder: {
    kh: {
      gender: '남', birth: '2021-05-10', school: '', saved: '', savedDate: '', address: '', homePhone: '', mobile: '010-1111-2222',
      family: [
        { rel: '부', name: '김현진', birth: '', saved: 'o', phone: '', note: '' },
        { rel: '모', name: '김여원', birth: '', saved: 'o', phone: '', note: '' },
        { rel: '', name: '김하솜', birth: '', saved: '', phone: '', note: '' },
        { rel: '', name: '김하봄', birth: '', saved: '', phone: '', note: '' }
      ],
      grades: { '5세': sauce({ teacher: '김로운', opinion: HAUM_OPINION }) },
      updatedAt: 1798100000000, updatedBy: '김로운'
    }
  },
  church_record_elem: {},
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
  church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin', uid3: 'member', uid7: 'member', uidv: 'member' }, church_pending: {}, church_sharefmt: {}, church_manual_cats: {}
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
  const report = { sizes: {}, errors: [], shots: [], bad: [] };
  const ck = (name, pass, detail) => { if (!pass) report.bad.push({ name, detail }); };

  const seedUser = (u, div, tab) => {
    try { localStorage.clear(); } catch (e) {}
    sessionStorage.setItem('church_user', JSON.stringify(u));
    try { localStorage.setItem('ch_push_intro_' + u.key, '1'); localStorage.setItem('ch_push_intro_v2_' + u.key, '1'); } catch (e) {}
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', div);
    sessionStorage.setItem('church_stu_tab', tab || 'roster');
  };

  async function openStudents(w, h, userKey, div, tab) {
    const page = await browser.newPage();
    const dialogs = [];
    page.__dialogs = dialogs;
    page.on('dialog', async (d) => { dialogs.push(d.message()); try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => report.errors.push({ size: w + 'x' + h, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument(seedUser, JSON.parse(JSON.stringify(USERS[userKey])), div, tab);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1000);
    await page.evaluate((div) => {
      sessionStorage.setItem('church_hub_tab', 'portal');
      sessionStorage.setItem('church_div', div);
      sessionStorage.setItem('church_stu_tab', 'roster');
      if (window.CH && window.CH.hubView) window.CH.hubView();
    }, div);
    await sleep(600);
    await page.evaluate(() => { const m = document.querySelector('.ch-menu-item.student'); if (m) m.click(); });
    await sleep(1100);
    /* 학생 명단 탭이 안 열렸으면 한 번 더 누른다 */
    await page.evaluate(() => {
      if (!document.querySelector('.ch-stu-card')) {
        const b = Array.from(document.querySelectorAll('.ch-stu-tabs button')).find((x) => x.textContent.indexOf('학생 명단') >= 0);
        if (b) b.click();
      }
    });
    await sleep(500);
    return page;
  }
  const shot = async (page, name, opt) => { const p = path.join(OUT, name); await page.screenshot(Object.assign({ path: p }, opt || {})); report.shots.push(p); return p; };
  const clickBtn = (page, rootSel, txt) => page.evaluate((rootSel, txt) => {
    const root = rootSel ? document.querySelector(rootSel) : document;
    if (!root) return false;
    const n = (s) => String(s || '').replace(/\s+/g, '');
    const b = Array.from(root.querySelectorAll('button')).find((x) => n(x.textContent).indexOf(n(txt)) >= 0);
    if (!b) return false;
    b.click(); return true;
  }, rootSel, txt);

  /* ===== 1) 390 / 360: 김하움 생활기록부 표시 · 저장 · 인쇄 ===== */
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const page = await openStudents(w, h, 'u_owner', 'kinder', 'roster');
    const R = report.sizes[key] = {};

    R.roster = await page.evaluate(() => {
      const card = Array.from(document.querySelectorAll('.ch-stu-card')).find((c) => c.textContent.indexOf('김하움') >= 0);
      const all = card ? Array.from(card.querySelectorAll('button')).map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.replace(/\s+/g, ' ').trim(), el: b, l: r.left, r: r.right, top: r.top, bot: r.bottom }; }) : [];
      const fb = all.find((x) => x.t.indexOf('생활기록부') >= 0);
      if (fb && fb.el) fb.el.setAttribute('data-recbtn', '1');
      const cr = card ? card.getBoundingClientRect() : null;
      const overlaps = [];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        if (a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.top < b.bot - 0.5 && b.top < a.bot - 0.5) overlaps.push([a.t, b.t]);
      }
      return { cards: document.querySelectorAll('.ch-stu-card').length, btns: all.map((x) => x.t), overlaps, inCard: !!(fb && cr && fb.l >= cr.left - 0.5 && fb.r <= cr.right + 0.5 && fb.bot <= cr.bottom + 0.5), inView: !!(fb && fb.r <= innerWidth + 0.5 && fb.l >= 0), over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(w + ' 학생 카드에 📄 생활기록부 버튼', R.roster.btns.some((t) => t === '📄 생활기록부'), R.roster.btns);
    ck(w + ' 버튼이 카드·화면 안에 들어오고 서로 겹치지 않는다', R.roster.inCard && R.roster.inView && R.roster.over && R.roster.overlaps.length === 0, { inCard: R.roster.inCard, inView: R.roster.inView, overlaps: R.roster.overlaps });
    await shot(page, `1224_171_1_roster_${w}.png`);

    /* 실제 좌표 클릭(다른 버튼에 가려져 있지 않은지) */
    await page.click('[data-recbtn="1"]');
    await sleep(450);
    R.rec = await page.evaluate(() => {
      const ov = document.getElementById('chRecOverlay');
      if (!ov) return { open: false };
      const bx = ov.firstElementChild;
      const fld = (label) => { const f = Array.from(ov.querySelectorAll('.ch-rec-f')).find((x) => (x.querySelector('span') || x).textContent.indexOf(label) >= 0); return f ? (f.querySelector('input,select,textarea') || {}).value : null; };
      const fam = Array.from(ov.querySelectorAll('.ch-rec-fam')).map((r) => Array.from(r.querySelectorAll('input,select')).map((i) => i.value));
      const op = ov.querySelector('textarea.ch-rec-op');
      const gtab = ov.querySelector('.ch-rec-gtab.on');
      return {
        open: true, txt: ov.innerText.slice(0, 400),
        name: (ov.querySelector('.ch-rec-name') || {}).textContent || '',
        gender: fld('남 / 여'), birth: fld('생년월일'), mobile: fld('휴대폰'),
        famN: fam.length, fam0: fam[0], fam1: fam[1], fam2: fam[2], fam3: fam[3],
        grades: ov.querySelectorAll('.ch-rec-gtab').length, onG: gtab ? gtab.getAttribute('data-g') : '',
        teacher: fld('분반교사'), opLen: op ? op.value.length : 0, opHead: op ? op.value.slice(0, 24) : '', opTail: op ? op.value.slice(-18) : '',
        hasSec: ['▣ 인적사항', '▣ 가족사항', '출결사항 및 특기사항', '교회학교 생활 및 종합의견'].every((s) => ov.innerText.indexOf(s) >= 0),
        ovW: bx.getBoundingClientRect().width, ovLeft: bx.getBoundingClientRect().left, ovRight: bx.getBoundingClientRect().right,
        ovScroll: bx.scrollWidth, ovClient: bx.clientWidth,
        docOver: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(w + ' 김하움 생활기록부 팝업 열림', R.rec.open && R.rec.hasSec, R.rec.txt);
    ck(w + ' 인적사항: 김하움 · 남 · 생년월일/휴대폰 학생 정보 자동', R.rec.name === '김하움' && R.rec.gender === '남' && R.rec.birth === '2021-05-10' && R.rec.mobile === '010-1111-2222', { n: R.rec.name, g: R.rec.gender, b: R.rec.birth, m: R.rec.mobile });
    ck(w + ' 가족사항 4명(김현진·김여원·김하솜·김하봄)', R.rec.famN === 4 && R.rec.fam0 && R.rec.fam0[0] === '부' && R.rec.fam0[1] === '김현진' && R.rec.fam0[3] === 'o' && R.rec.fam1[1] === '김여원' && R.rec.fam2[1] === '김하솜' && R.rec.fam3[1] === '김하봄', [R.rec.fam0, R.rec.fam1, R.rec.fam2, R.rec.fam3]);
    ck(w + ' 학년 탭 9개 · 현재 5세 탭 · 분반교사 김로운 · 5세 종합의견 원문 표시', R.rec.grades === 9 && R.rec.onG === '5세' && R.rec.teacher === '김로운' && R.rec.opLen > 400 && R.rec.opHead.indexOf('유순하며 웃음이 많습니다') === 0 && R.rec.opTail.indexOf('못할때도 있습니다.') >= 0, { g: R.rec.grades, on: R.rec.onG, t: R.rec.teacher, len: R.rec.opLen, head: R.rec.opHead, tail: R.rec.opTail });
    ck(w + ' 팝업이 화면 안에 들어오고 가로 넘침 없음', R.rec.ovLeft >= 0 && R.rec.ovRight <= w + 0.5 && R.rec.ovScroll <= R.rec.ovClient + 1 && R.rec.docOver, { l: R.rec.ovLeft, r: R.rec.ovRight, sw: R.rec.ovScroll, cw: R.rec.ovClient });
    await shot(page, `1224_171_2_record_kimhawom_${w}.png`);
    /* 아래쪽 종합의견까지 보이는 스크롤 스크린샷 */
    await page.evaluate(() => { const t = document.querySelector('#chRecOverlay textarea.ch-rec-op'); if (t) t.scrollIntoView({ block: 'center' }); });
    await sleep(250);
    await shot(page, `1224_171_3_record_opinion_${w}.png`);

    /* 저장: 학교 칸에 값을 넣고 저장 → PUT church_record_kinder/kh */
    await page.evaluate(() => {
      const f = Array.from(document.querySelectorAll('#chRecOverlay .ch-rec-f')).find((x) => (x.querySelector('span') || x).textContent.indexOf('학교') >= 0);
      const i = f.querySelector('input'); i.value = '광양유치원'; i.dispatchEvent(new Event('input', { bubbles: true }));
      const s = document.getElementById('chRecSave'); if (s) s.click();
    });
    await sleep(500);
    R.save = await page.evaluate(() => ({
      put: window.__net.filter((x) => x.m === 'PUT' && x.p === 'church_record_kinder/kh').length,
      school: window.__db.church_record_kinder.kh.school,
      gender: window.__db.church_record_kinder.kh.gender,
      famN: (window.__db.church_record_kinder.kh.family || []).length,
      opOk: ((window.__db.church_record_kinder.kh.grades || {})['5세'] || {}).opinion.indexOf('유순하며 웃음이 많습니다') === 0,
      toast: !!document.getElementById('chSaveToast')
    }));
    ck(w + ' 💾 저장 → PUT church_record_kinder/kh (학교·성별·가족·5세 의견 유지)', R.save.put >= 1 && R.save.school === '광양유치원' && R.save.gender === '남' && R.save.famN === 4 && R.save.opOk, R.save);
    await shot(page, `1224_171_4_saved_${w}.png`);

    /* 인쇄 / PDF (@media print) */
    await page.evaluate(() => { const b = document.getElementById('chRecPrintBtn'); if (b) b.click(); });
    await sleep(250);
    await page.emulateMediaType('print');
    await sleep(200);
    R.print = await page.evaluate(() => {
      const ps = document.getElementById('chRecPrint');
      const others = Array.from(document.body.children).filter((c) => c.id !== 'chRecPrint' && c.tagName !== 'SCRIPT' && getComputedStyle(c).display !== 'none').map((c) => c.id || c.className || c.tagName);
      return {
        cls: document.body.classList.contains('ch-printing-record'), printed: window.__printed || 0,
        exists: !!ps, disp: ps ? getComputedStyle(ps).display : '', tables: ps ? ps.querySelectorAll('table').length : 0,
        title: ps ? (ps.querySelector('h1') || {}).textContent || '' : '',
        txt: ps ? ps.innerText.slice(0, 1200) : '', len: ps ? ps.innerText.length : 0,
        hasPhoto: ps ? ps.innerText.indexOf('사진') >= 0 : true, others,
        scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth
      };
    });
    await shot(page, `1224_171_5_print_kimhawom_${w}.png`, { fullPage: true });
    ck(w + ' 🖨️ 인쇄 / PDF → 인쇄 양식 표시 (body 인쇄 클래스 · 다른 화면 숨김)', R.print.cls && R.print.printed === 1 && R.print.exists && R.print.disp === 'block' && R.print.others.length === 0, R.print.others);
    ck(w + ' 인쇄 양식: 생 활 기 록 부 · 표 4개 · 사진 칸 없음', R.print.title.replace(/\s+/g, '') === '생활기록부' && R.print.tables === 4 && !R.print.hasPhoto, { t: R.print.title, n: R.print.tables, p: R.print.hasPhoto });
    ck(w + ' 인쇄 양식: 김하움·광양유치원·김현진·5세 의견 포함', R.print.txt.indexOf('김하움') >= 0 && R.print.txt.indexOf('광양유치원') >= 0 && R.print.txt.indexOf('김현진') >= 0 && R.print.txt.indexOf('유순하며 웃음이 많습니다') >= 0, R.print.txt.slice(0, 200));
    await page.emulateMediaType('screen');
    await sleep(150);
    /* 닫기 → 인쇄 양식 정리 */
    await clickBtn(page, '#chRecOverlay', '닫기');
    await sleep(350);
    R.close = await page.evaluate(() => ({ ov: !!document.getElementById('chRecOverlay'), ps: !!document.getElementById('chRecPrint'), cls: document.body.classList.contains('ch-printing-record') }));
    ck(w + ' 닫으면 팝업·인쇄 양식이 정리된다', !R.close.ov && !R.close.ps && !R.close.cls, R.close);
    await page.close();
  }

  /* ===== 2) 모든 교사 스위치 ON: 다른 반 담당 교사도 열람·수정 ===== */
  {
    const page = await openStudents(390, 844, 'u_t7', 'elem', 'roster');  // 손탁안: 5,6학년 담당
    /* 기본 필터 = 내 반 → 「전체 반」으로 바꿔 다른 반 학생(이예승)까지 */
    const before = await page.evaluate(() => ({ cards: Array.from(document.querySelectorAll('.ch-stu-card')).map((c) => (c.querySelector('.ch-stu-nm') || c).textContent.trim()) }));
    await page.evaluate(() => { const s = document.querySelector('.ch-stu-pick'); if (s) { s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); } });
    await sleep(350);
    const R = report.otherTeacher = await page.evaluate(() => {
      const card = Array.from(document.querySelectorAll('.ch-stu-card')).find((c) => c.textContent.indexOf('이예승') >= 0);
      const b = card && Array.from(card.querySelectorAll('button')).find((x) => x.textContent.indexOf('생활기록부') >= 0);
      const txt = b ? b.textContent.replace(/\s+/g, ' ').trim() : '';
      if (b) b.setAttribute('data-recbtn2', '1');
      return { before: null, cards: Array.from(document.querySelectorAll('.ch-stu-card')).map((c) => (c.querySelector('.ch-stu-nm') || c).textContent.trim()), btn: txt };
    });
    await page.click('[data-recbtn2="1"]');
    await sleep(400);
    R.open = await page.evaluate(() => !!document.getElementById('chRecOverlay'));
    R.name = await page.evaluate(() => { const n = document.querySelector('#chRecOverlay .ch-rec-name'); return n ? n.textContent : ''; });
    ck('다른 반 교사: 전체 반에서 이예승 카드에 📄 생활기록부 (스위치 ON)', R.btn === '📄 생활기록부' && R.open && R.name === '이예승', R);
    await shot(page, '1224_171_6_other_teacher_elem_390.png');
    /* 수정 저장 */
    await page.evaluate(() => {
      const t = document.querySelector('#chRecOverlay textarea.ch-rec-op'); t.value = '다른 반 담당 교사도 기록을 남길 수 있습니다.'; t.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('chRecSave').click();
    });
    await sleep(500);
    R.saved = await page.evaluate(() => ({
      put: window.__net.filter((x) => x.m === 'PUT' && x.p === 'church_record_elem/s1').length,
      op: (((window.__db.church_record_elem || {}).s1 || {}).grades || {})['3학년'] && window.__db.church_record_elem.s1.grades['3학년'].opinion,
      by: ((window.__db.church_record_elem || {}).s1 || {}).updatedBy
    }));
    ck('다른 반 교사: 수정 저장 → PUT church_record_elem/s1 (updatedBy 손탁안)', R.saved.put >= 1 && R.saved.op === '다른 반 담당 교사도 기록을 남길 수 있습니다.' && R.saved.by === '손탁안', R.saved);
    await page.close();
  }

  /* ===== 3) 보기 전용(viewer): 🔒 + 안내 토스트, 팝업 없음 ===== */
  {
    const page = await openStudents(390, 844, 'u_v', 'elem', 'roster');
    const R = report.viewer = await page.evaluate(() => {
      const card = Array.from(document.querySelectorAll('.ch-stu-card')).find((c) => c.textContent.indexOf('이예승') >= 0);
      const b = card && Array.from(card.querySelectorAll('button')).find((x) => x.textContent.indexOf('생활기록부') >= 0);
      const label = b ? b.textContent.replace(/\s+/g, ' ').trim() : '';
      if (b) b.click();
      return { label, btns: card ? Array.from(card.querySelectorAll('button')).map((x) => x.textContent.replace(/\s+/g, ' ').trim()) : [] };
    });
    await sleep(250);
    R.after = await page.evaluate(() => ({ ov: !!document.getElementById('chRecOverlay'), toast: document.getElementById('chRecToast') ? document.getElementById('chRecToast').textContent : '' }));
    ck('보기 전용: 🔒 생활기록부 버튼', R.label === '🔒 생활기록부', R.btns);
    ck('보기 전용: 클릭 시 팝업 없이 안내 토스트', !R.after.ov && R.after.toast.length > 0, R.after);
    await shot(page, '1224_171_7_viewer_locked_390.png');
    await page.close();
  }

  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  ck('콘솔 에러 0', realErrors.length === 0, realErrors.slice(0, 5));
  fs.writeFileSync(path.join(OUT, 'report_1224_171.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ bad: report.bad, errors: report.errors.slice(0, 5), shots: report.shots.length }, null, 2));
  await browser.close();
  srv.close();
  process.exit(report.bad.length ? 1 : 0);
})();
