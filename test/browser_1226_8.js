// 1226-8 브라우저 검증 (Chrome 390×844 · 360×640) — 교제록 포스터 (참고 페이지 youth-fellowship-poster 기능 동일 반영)
//  T1) 교제록 카드 목록 · 카드의 🖼 포스터 버튼
//  T2) 예전 교제록(f1)에서 🖼 포스터 열기 → 기존 값·attendees 교사 이름 자동 채움 + 미리보기
//  T3) 입력 항목 변경(모임 이름·교제 유형/부서 이름·강사·말씀 주제·참석자 2칸·교제 내용·기도 부탁 행 추가/삭제) → 실시간 미리보기
//  T4) 단체사진 최대 4장·사진 설명·사진 지우기 (DB 미저장)
//  T5) 디자인 4종 전환 · 색상 프리셋 6종+직접 선택
//  T6) 포스터 이미지로 저장 → html2canvas 동적 로드 · 고해상도 PNG
//  T7) 💾 교제록 저장 → church_teacher_fellowship/f1 새 필드 저장 · 카드 표시
//  T8) 저장된 필드가 있는 f3 포스터 복원 + page.goBack() → 포스터만 닫힘
//  T9) 가로 넘침 0 · 콘솔 에러 0
// usage: node test/browser_1226_8.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1226_8');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\.+[\\/])+/, ''));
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

/* 단체사진 테스트용 PNG (그라데이션) */
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function makePng(w, h, base) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = Math.round(base[0] + 50 * x / w);
      raw[o + 1] = Math.round(base[1] + 60 * y / h);
      raw[o + 2] = Math.round(base[2] + 30 * (x + y) / (w + h));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const OWNER = {
  key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all',
  permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit', manual: 'edit' }, createdAt: 1
};
const TE = {
  _init: 1,
  tk1: { dept: 'kinder', name: '김유치', grade: '3세반' },
  tk2: { dept: 'kinder', name: '김로운', grade: '보조교사' },
  te3: { dept: 'elem', name: '위하영', grade: '3학년' },
  te7: { dept: 'elem', name: '손탁안', grade: '5,6학년(남)' }
};
const FELL = {
  f1: { dept: 'kinder', date: '2026-12-16', title: '유치부 교사 교제', attendees: ['tk1', 'tk2'], content: '나눔 첫째 줄\n둘째 줄', author: '최성영', authorKey: 'u_owner', createdAt: 1000 },
  f2: { dept: 'elem', date: '2026-12-09', title: '초등부 교제', attendees: ['te3'], content: '초등 나눔 내용', author: '위하영', authorKey: 'u_t3', createdAt: 900 },
  f3: {
    dept: 'kinder', meetingType: 'wed', date: '2026-12-23', title: '성탄 교제', attendees: ['tk2'],
    org: '유치부 교사', type: '부서별교제', deptName: '찬양부', speaker: '김목사', topic: '평화의 왕',
    design: 'dark', theme: '#3C94D6', names: '김하늘, 이서준', names2: '최은서', cap: '교제 후 단체사진',
    content: '은혜로운 시간', pray: [['김하늘', '건강'], ['', '평안']],
    author: '최성영', authorKey: 'u_owner', createdAt: 1200
  }
};

const DATA = {
  church_users: { u_owner: OWNER },
  church_classes: {},
  church_teachers: TE,
  church_teacher_fellowship: FELL,
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {},
  church_tal_elem: {}, church_tal_kinder: {}, church_absn_elem: {}, church_absn_kinder: {},
  church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {},
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_manual: {}, church_masters: {},
  church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual_cats: {},
  church_record_elem: {}, church_record_kinder: {}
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

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const P1 = path.join(OUT, '_group1.png'), P2 = path.join(OUT, '_group2.png');
  fs.writeFileSync(P1, makePng(480, 320, [150, 120, 200]));
  fs.writeFileSync(P2, makePng(480, 320, [90, 140, 190]));
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const baseUrl = new URL(base);
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const bad = [];
  const ck = (name, pass, detail) => { if (!pass) bad.push({ name, detail }); };
  const shots = [];
  const errors = [];

  const newPage = async (w, h) => {
    const page = await browser.newPage();
    const esc = { v: false };
    page.esc = esc;
    page.on('console', (m) => { if (esc.v && m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) errors.push({ size: w + 'x' + h, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { if (esc.v) { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') errors.push({ size: w + 'x' + h, kind: 'pageerror', text: m.slice(0, 300) }); } });
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.leftApp = false;
    page.on('framenavigated', (fr) => {
      if (fr !== page.mainFrame()) return;
      try { const u = new URL(fr.url()); if (u.origin !== baseUrl.origin) page.leftApp = true; } catch (e) { page.leftApp = true; }
    });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.evaluateOnNewDocument((u, origin) => {
      try {
        if (location.origin !== origin) return;
        if (sessionStorage.getItem('__seeded_1226_8')) return;
        sessionStorage.setItem('__seeded_1226_8', '1');
        try { localStorage.clear(); } catch (e) {}
        localStorage.setItem('ch_push_intro_v3_u_owner', String(Date.now()));
        sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
        sessionStorage.setItem('church_user', JSON.stringify(u));
        sessionStorage.setItem('church_hub_tab', 'home');
      } catch (e) {}
    }, OWNER, baseUrl.origin);
    return page;
  };
  const bootHub = async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(1300);
    page.esc.v = true;
  };
  const click = async (page, sel) => { await page.click(sel); await sleep(600); };
  const shot = async (page, name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); shots.push(p); return p; };
  const setVal = async (page, sel, val) => {
    await page.$eval(sel, (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, val);
    await sleep(150);
  };
  const pvState = (page) => page.evaluate(() => {
    const q = (id) => document.getElementById(id);
    const pv = q('chTfpPoster');
    const cs = pv ? getComputedStyle(pv) : null;
    const body = document.querySelector('.ch-tfp-body');
    const panel = document.querySelector('.ch-tfp');
    const t1 = document.querySelector('.ch-tfp-t1');
    return {
      open: !!document.querySelector('.ch-tfp-ov'),
      design: pv ? pv.getAttribute('data-design') : '',
      am: cs ? cs.getPropertyValue('--am').trim() : '',
      y: cs ? cs.getPropertyValue('--y').trim() : '',
      yb: cs ? cs.getPropertyValue('--yb').trim() : '',
      fs: cs ? cs.fontSize : '',
      bg: cs ? cs.backgroundColor : '',
      bgImg: cs ? cs.backgroundImage : '',
      t1Color: t1 ? getComputedStyle(t1).color : '',
      org: q('chTfpPOrg') ? q('chTfpPOrg').textContent : '',
      date: q('chTfpPDate') ? q('chTfpPDate').textContent : '',
      kind: q('chTfpPKind') ? q('chTfpPKind').textContent : '',
      att: q('chTfpPAtt') ? !q('chTfpPAtt').hidden : false,
      l1: q('chTfpPL1') ? q('chTfpPL1').textContent : '',
      l2: q('chTfpPL2') ? q('chTfpPL2').textContent : '',
      pn: q('chTfpPN') ? q('chTfpPN').textContent : '',
      cnt: q('chTfpCnt') ? q('chTfpCnt').textContent : '',
      wordHidden: q('chTfpPWord') ? q('chTfpPWord').hidden : true,
      topic: q('chTfpPTopic') ? q('chTfpPTopic').textContent : '',
      spk: q('chTfpPSpk') ? q('chTfpPSpk').textContent : '',
      photoHidden: q('chTfpPPhoto') ? q('chTfpPPhoto').hidden : true,
      pics: document.querySelectorAll('#chTfpPPics .ch-tfp-ph').length,
      cap: q('chTfpPCap') ? q('chTfpPCap').textContent : '',
      capHidden: q('chTfpPCap') ? q('chTfpPCap').hidden : true,
      contentHidden: q('chTfpPContent') ? q('chTfpPContent').hidden : true,
      content: q('chTfpPContentText') ? q('chTfpPContentText').textContent : '',
      prayHidden: q('chTfpPPray') ? q('chTfpPPray').hidden : true,
      pray: q('chTfpPPrayList') ? Array.from(q('chTfpPPrayList').children).map((li) => li.textContent) : [],
      prayRows: document.querySelectorAll('.ch-tfp-pr').length,
      dlOpts: q('chTfpRoster') ? q('chTfpRoster').querySelectorAll('option').length : 0,
      photoName: q('chTfpPhotoName') ? q('chTfpPhotoName').textContent : '',
      photoClearHidden: q('chTfpPhotoClear') ? q('chTfpPhotoClear').hidden : true,
      deptWHidden: q('chTfpDeptW') ? q('chTfpDeptW').hidden : true,
      dbSave: !!q('chTfpDbSave'),
      saveMsg: q('chTfpSaveMsg') ? q('chTfpSaveMsg').textContent : '',
      capInput: q('chTfpCap') ? q('chTfpCap').value : '',
      mh: !!(history.state && history.state.mh),
      over: document.documentElement.scrollWidth <= innerWidth + 1,
      panelW: panel ? Math.round(panel.getBoundingClientRect().width) : 0,
      vw: innerWidth,
      bodyOver: body ? body.scrollWidth <= body.clientWidth + 1 : true,
      pvRight: pv ? Math.round(pv.getBoundingClientRect().right) : 0,
      pvLeft: pv ? Math.round(pv.getBoundingClientRect().left) : 0,
      swChecked: Array.from(document.querySelectorAll('.ch-tfp-swbtn')).map((b) => b.getAttribute('aria-checked'))
    };
  });

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const tag = w + 'px';
    const page = await newPage(w, h);
    await bootHub(page);
    await click(page, '.ch-dept[data-dept="유초등부"]');
    await click(page, '.ch-menu-item[data-tab="teacher"]');
    await sleep(1200);

    /* ===== T1) 교제록 카드 목록 · 🖼 포스터 버튼 ===== */
    const list = await page.evaluate(() => ({
      cards: Array.from(document.querySelectorAll('.ch-tf-card')).map((c) => ({ fid: c.getAttribute('data-fid'), txt: c.textContent.replace(/\s+/g, ' ').trim().slice(0, 100) })),
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    ck(tag + ' T1-1 교제록 목록: 유치부 카드 2개(f3 최신·f1), 가로 넘침 0', list.cards.length === 2 && list.cards[0].fid === 'f3' && list.cards[1].fid === 'f1' && list.over, list);
    await page.click('.ch-tf-card[data-fid="f1"] .ch-tf-sum'); await sleep(300);
    await page.click('.ch-tf-card[data-fid="f3"] .ch-tf-sum'); await sleep(300);
    const b1 = await page.evaluate(() => {
      const c = document.querySelector('.ch-tf-card[data-fid="f3"]');
      const b = c.querySelector('.ch-tf-poster-btn'); const r = b ? b.getBoundingClientRect() : null;
      return { has: !!b, txt: b ? b.textContent : '', h: r ? Math.round(r.height) : 0, inView: r ? (r.right <= innerWidth + 1 && r.left >= -1) : false, over: document.documentElement.scrollWidth <= innerWidth + 1, cardTxt: c.textContent.replace(/\s+/g, ' ').trim().slice(0, 160) };
    });
    ck(tag + ' T1-2 카드 펼침: 🖼 포스터 버튼 표시(화면 안·가로 넘침 0) + f3 카드에 말씀·기도 부탁 표시', b1.has && b1.txt.indexOf('포스터') >= 0 && b1.h >= 24 && b1.inView && b1.over && b1.cardTxt.indexOf('강사 김목사') >= 0 && b1.cardTxt.indexOf('김하늘 — 건강') >= 0, b1);
    await shot(page, `1226_8_cards_${tag}.png`);

    /* ===== T2) 예전 교제록(f1)에서 🖼 포스터 열기 → 기존 값 자동 채움 ===== */
    await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f1"]'); c.scrollIntoView({ block: 'center' }); c.querySelector('.ch-tf-poster-btn').click(); });
    await sleep(600);
    let s = await pvState(page);
    ck(tag + ' T2-1 카드 🖼 포스터 → 모달 열림 · MH 1칸 · 날짜/모임이름/전체교제/참석자(attendees 자동)·교제내용 채워짐',
      s.open && s.mh && s.org === '유치부' && s.date === '26.12.16 (수)' && s.kind === '전체교제' && s.att && s.l1 === '형제 : 김유치, 김로운' && s.pn === '총 2명' && s.cnt === '2명' &&
      s.content === '나눔 첫째 줄\n둘째 줄' && !s.contentHidden && s.wordHidden && s.photoHidden && s.prayHidden && s.dbSave && parseFloat(s.fs) >= 10, s);
    ck(tag + ' T2-2 모달 가로 넘침 0 (문서·패널·본문·포스터)', s.over && s.panelW <= s.vw && s.bodyOver && s.pvRight <= s.vw + 1 && s.pvLeft >= -1, { over: s.over, panelW: s.panelW, vw: s.vw, bodyOver: s.bodyOver, pvRight: s.pvRight, pvLeft: s.pvLeft });
    await shot(page, `1226_8_form_${tag}.png`);

    /* ===== T3) 입력 변경 → 실시간 미리보기 ===== */
    await setVal(page, '#chTfpOrg', '아이사랑부');
    s = await pvState(page);
    ck(tag + ' T3-1 모임 이름 변경 → 포스터 반영', s.org === '아이사랑부', s.org);
    await page.evaluate(() => document.querySelector('.ch-tfp-type button[data-val="부서별교제"]').click()); await sleep(200);
    s = await pvState(page);
    ck(tag + ' T3-2 「부서별교제」 → 부서 이름 칸 표시 · 유형만 먼저 표시', !s.deptWHidden && s.kind === '부서별교제', { deptWHidden: s.deptWHidden, kind: s.kind });
    await setVal(page, '#chTfpDeptName', '찬양부');
    s = await pvState(page);
    ck(tag + ' T3-3 부서 이름 입력 → 「찬양부 부서별교제」', s.kind === '찬양부 부서별교제', s.kind);
    await page.click('#chTfpSpeaker'); await page.type('#chTfpSpeaker', '김목사'); await sleep(250);
    s = await pvState(page);
    ck(tag + ' T3-4 강사 입력(실제 타이핑) → 오늘의 말씀 섹션 표시(강사 줄, 주제는 아직 빈칸)', !s.wordHidden && s.spk === '강사 김목사' && s.topic === '', s.spk);
    await setVal(page, '#chTfpTopic', '평화의 왕');
    s = await pvState(page);
    ck(tag + ' T3-5 말씀 주제 반영', s.topic === '평화의 왕' && !s.wordHidden, s.topic);
    await setVal(page, '#chTfpNames2', '최은서 정하린');
    s = await pvState(page);
    ck(tag + ' T3-6 자매 명단 추가 → 줄·총 인원 4명', s.l2 === '자매 : 최은서, 정하린' && s.pn === '총 4명' && s.cnt === '4명', [s.l2, s.pn, s.cnt]);
    await setVal(page, '#chTfpContent', '은혜 나눔');
    s = await pvState(page);
    ck(tag + ' T3-7 교제 내용 변경 반영', s.content === '은혜 나눔', s.content);
    await page.click('#chTfpAddPray'); await sleep(250);
    await page.evaluate(() => {
      const rows = document.querySelectorAll('.ch-tfp-pr');
      const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      set(rows[0].querySelector('.ch-tfp-pn'), '김유치'); set(rows[0].querySelector('.ch-tfp-pq'), '아이들 건강');
      set(rows[1].querySelector('.ch-tfp-pn'), '김로운'); set(rows[1].querySelector('.ch-tfp-pq'), '평안');
    }); await sleep(250);
    s = await pvState(page);
    ck(tag + ' T3-8 + 기도 부탁 추가 → 행 2개·포스터 목록 2줄(이름 굵게 — 제목)·datalist 교사 4명',
      s.prayRows === 2 && !s.prayHidden && s.pray.length === 2 && s.pray[0] === '김유치 — 아이들 건강' && s.pray[1] === '김로운 — 평안' && s.dlOpts === 4, { rows: s.prayRows, pray: s.pray, dl: s.dlOpts });
    await page.evaluate(() => document.querySelector('.ch-tfp-pr .ch-tfp-prdel').click()); await sleep(250);
    s = await pvState(page);
    ck(tag + ' T3-9 기도 부탁 행 삭제 → 1줄만 남김', s.prayRows === 1 && s.pray.length === 1 && s.pray[0] === '김로운 — 평안', { rows: s.prayRows, pray: s.pray });

    /* ===== T4) 단체사진(최대 4장)·사진 설명·사진 지우기 ===== */
    await (await page.$('#chTfpPhoto')).uploadFile(P1, P2); await sleep(1500);
    await setVal(page, '#chTfpCap', '교제 후 단체사진');
    s = await pvState(page);
    ck(tag + ' T4-1 사진 2장 선택 → 미리보기 사진 2장·"2장 선택됨"·지우기 버튼·사진 설명',
      s.pics === 2 && !s.photoHidden && s.photoName === '2장 선택됨' && !s.photoClearHidden && s.cap === '교제 후 단체사진' && !s.capHidden, { pics: s.pics, name: s.photoName, cap: s.cap, capHidden: s.capHidden });
    await (await page.$('#chTfpPhoto')).uploadFile(P1, P2, P1, P2, P1); await sleep(1500);
    s = await pvState(page);
    ck(tag + ' T4-2 사진 5장 넣어도 최대 4장까지만', s.pics === 4 && s.photoName === '4장 선택됨', { pics: s.pics, name: s.photoName });
    await page.evaluate(() => document.getElementById('chTfpPhotoClear').click()); await sleep(300);
    s = await pvState(page);
    ck(tag + ' T4-3 사진 지우기 → 사진·미리보기 사진 카드·캡션 사라짐', s.pics === 0 && s.photoHidden && s.photoName === '' && s.photoClearHidden && s.capHidden, { pics: s.pics, photoHidden: s.photoHidden, capHidden: s.capHidden });
    await (await page.$('#chTfpPhoto')).uploadFile(P1, P2); await sleep(1500);

    /* ===== T5) 디자인 4종 · 색상 6종+직접 선택 ===== */
    const designs = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-tfp-design button')).map((b) => b.textContent.trim()));
    ck(tag + ' T5-1 디자인 타입 4종 버튼', designs.join(',') === '클립보드,미니멀,파스텔,모던다크', designs);
    await page.evaluate(() => document.querySelector('.ch-tfp-design button[data-val="minimal"]').click()); await sleep(200);
    s = await pvState(page);
    ck(tag + ' T5-2 미니멀 → data-design="minimal" · 흰 배경', s.design === 'minimal' && s.bg === 'rgb(255, 255, 255)', { d: s.design, bg: s.bg });
    await page.evaluate(() => document.querySelector('.ch-tfp-design button[data-val="pastel"]').click()); await sleep(200);
    s = await pvState(page);
    ck(tag + ' T5-3 파스텔 → data-design="pastel" · 그라데이션 배경', s.design === 'pastel' && /linear-gradient/.test(s.bgImg), { d: s.design, bgImg: s.bgImg });
    await page.evaluate(() => document.querySelector('.ch-tfp-design button[data-val="dark"]').click()); await sleep(200);
    s = await pvState(page);
    ck(tag + ' T5-4 모던다크 → data-design="dark" · 어두운 배경', s.design === 'dark' && s.bg === 'rgb(35, 32, 29)', { d: s.design, bg: s.bg });
    const swLabels = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-tfp-swbtn')).map((b) => b.getAttribute('aria-label')));
    ck(tag + ' T5-5 색상 프리셋 6종(노랑·하늘·연두·분홍·보라·주황)', swLabels.join(',') === '노랑,하늘,연두,분홍,보라,주황', swLabels);
    await page.evaluate(() => document.querySelector('.ch-tfp-design button[data-val="pastel"]').click());
    await page.evaluate(() => document.querySelector('.ch-tfp-swbtn[aria-label="보라"]').click()); await sleep(250);
    s = await pvState(page);
    ck(tag + ' T5-6 보라 선택 → --am #8A62D6 · 제목 색 rgb(138,98,214) · 스와치 aria-checked', s.am === '#8A62D6' && s.t1Color === 'rgb(138, 98, 214)' && s.swChecked[4] === 'true' && s.swChecked[0] === 'false', { am: s.am, t1: s.t1Color, sw: s.swChecked });
    await page.evaluate(() => { const c = document.getElementById('chTfpColor'); c.value = '#2e86de'; c.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(250);
    s = await pvState(page);
    ck(tag + ' T5-7 직접 고르기 #2e86de → --am #2e86de · 제목 색 rgb(46,134,222) · 프리셋 해제', s.am === '#2e86de' && s.t1Color === 'rgb(46, 134, 222)' && s.swChecked.every((v) => v === 'false'), { am: s.am, y: s.y, yb: s.yb, t1: s.t1Color, sw: s.swChecked });
    await page.evaluate(() => document.querySelector('.ch-tfp-design button[data-val="pastel"]').click());
    await page.evaluate(() => document.querySelector('.ch-tfp-swbtn[aria-label="하늘"]').click()); await sleep(250);
    await page.evaluate(() => { const pv = document.getElementById('chTfpPoster'); pv.scrollIntoView({ block: 'start' }); }); await sleep(300);
    await shot(page, `1226_8_design_color_${tag}.png`);

    /* ===== T6) 포스터 이미지로 저장 (html2canvas 동적 로드 → 고해상도 PNG) ===== */
    await page.evaluate(() => {
      window.__png = null;
      const orig = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (cb, type, q) {
        return orig.call(this, (b) => { window.__png = { w: this.width, h: this.height, type: b && b.type, size: b && b.size }; cb(b); }, type, q);
      };
      const oc = URL.createObjectURL.bind(URL);
      window.__blobs = [];
      URL.createObjectURL = function (b) { window.__blobs.push({ size: b && b.size, type: b && b.type }); return oc(b); };
    });
    const beforeH2C = await page.evaluate(() => typeof window.html2canvas);
    await page.evaluate(() => document.getElementById('chTfpSaveImg').click());
    await page.waitForFunction(() => { const m = document.getElementById('chTfpSaveMsg'); return m && m.textContent && m.textContent.indexOf('만드는 중') < 0; }, { timeout: 30000 }).catch(() => {});
    await sleep(600);
    s = await pvState(page);
    const png = await page.evaluate(() => ({ png: window.__png, blobs: window.__blobs, h2c: typeof window.html2canvas }));
    ck(tag + ' T6-1 첫 저장 전에는 html2canvas 없음 → 버튼을 누르면 동적으로 불러와 저장', beforeH2C === 'undefined' && png.h2c === 'function' && s.saveMsg === '저장했어요.', { beforeH2C, h2c: png.h2c, msg: s.saveMsg });
    ck(tag + ' T6-2 고해상도 PNG 생성(scale>=2 · 너비 1080 이상 · PNG · 10KB 이상)', !!png.png && png.png.w >= 1080 && png.png.w >= 1080 && png.png.type === 'image/png' && png.png.size > 10000 && png.blobs.length >= 1, png);

    /* ===== T7) 💾 교제록 저장 → DB에 새 필드 저장 (사진은 저장하지 않는다) ===== */
    await page.evaluate(() => document.getElementById('chTfpDbSave').click()); await sleep(1100);
    const db1 = await page.evaluate(() => window.__db.church_teacher_fellowship.f1);
    ck(tag + ' T7-1 💾 수정 저장 → church_teacher_fellowship/f1 에 새 필드 저장(org·type·deptName·speaker·topic·design·theme·names·names2·cap·pray·content) + 기존 dept·title·attendees·author 유지',
      !!db1 && db1.org === '아이사랑부' && db1.type === '부서별교제' && db1.deptName === '찬양부' && db1.speaker === '김목사' && db1.topic === '평화의 왕' &&
      db1.design === 'pastel' && db1.theme === '#3C94D6' && db1.names === '김유치, 김로운' && db1.names2 === '최은서 정하린' && db1.cap === '교제 후 단체사진' &&
      db1.content === '은혜 나눔' && Array.isArray(db1.pray) && db1.pray.length === 1 && db1.pray[0][0] === '김로운' && db1.pray[0][1] === '평안' &&
      db1.dept === 'kinder' && db1.title === '유치부 교사 교제' && db1.attendees.join(',') === 'tk1,tk2' && db1.author === '최성영' && !!db1.updatedAt && !db1.photo && !db1.photos, db1);
    const after = await page.evaluate(() => ({ open: !!document.querySelector('.ch-tfp-ov'), card: (document.querySelector('.ch-tf-card[data-fid="f1"]') || {}).textContent.replace(/\s+/g, ' ').trim().slice(0, 240), over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck(tag + ' T7-2 저장 후 모달 닫힘 · 카드에 새 내용(찬양부 부서별교제·강사·말씀·기도 부탁) 표시 · 넘침 0', !after.open && after.card.indexOf('찬양부 부서별교제') >= 0 && after.card.indexOf('강사 김목사') >= 0 && after.card.indexOf('말씀 평화의 왕') >= 0 && after.card.indexOf('김로운 — 평안') >= 0 && after.over, after);

    /* ===== T8) 저장된 필드가 있는 f3 포스터 복원 + 뒤로가기 ===== */
    await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f3"]'); c.scrollIntoView({ block: 'center' }); c.querySelector('.ch-tf-poster-btn').click(); });
    await sleep(600);
    let s3 = await pvState(page);
    ck(tag + ' T8-1 f3 포스터: 저장된 names/names2·pray·design dark·색 하늘 복원',
      s3.open && s3.design === 'dark' && s3.am === '#3C94D6' && s3.swChecked[1] === 'true' && s3.l1 === '형제 : 김하늘, 이서준' && s3.l2 === '자매 : 최은서' && s3.pray.length === 2 && s3.pray[0] === '김하늘 — 건강' &&
      s3.org === '유치부 교사' && s3.kind === '찬양부 부서별교제' && s3.spk === '강사 김목사' && s3.topic === '평화의 왕' && s3.capInput === '교제 후 단체사진' && s3.capHidden === true && s3.date === '26.12.23 (수)', s3);
    await page.goBack({ timeout: 800 }).catch(() => {}); await sleep(600);
    s3 = await pvState(page);
    const afterBack = await page.evaluate(() => ({ open: !!document.querySelector('.ch-tfp-ov'), list: !!document.querySelector('.ch-tf-list'), over: document.documentElement.scrollWidth <= innerWidth + 1 }));
    ck(tag + ' T8-2 page.goBack() → 포스터만 닫히고 교제록 화면 유지(앱 이탈 없음·MH 해제)', !afterBack.open && afterBack.list && !page.leftApp && !s3.mh && afterBack.over, { afterBack, mh: s3.mh, left: page.leftApp });

    /* ===== T9) 콘솔 에러 0 ===== */
    const errs = errors.filter((e) => e.size === w + 'x' + h);
    ck(tag + ' T9-1 콘솔 에러 0', errs.length === 0, errs);
    await page.close();
  }

  /* ===== 넓은 화면(1280×900) 대표 스크린샷: 폼 + 미리보기 두 열 ===== */
  {
    const page = await newPage(1280, 900);
    await bootHub(page);
    await click(page, '.ch-dept[data-dept="유초등부"]');
    await click(page, '.ch-menu-item[data-tab="teacher"]'); await sleep(1100);
    await page.evaluate(() => { const c = document.querySelector('.ch-tf-card[data-fid="f3"]'); c.querySelector('.ch-tf-sum').click(); });
    await sleep(400);
    await page.evaluate(() => document.querySelector('.ch-tf-card[data-fid="f3"] .ch-tf-poster-btn').click()); await sleep(700);
    const wide = await page.evaluate(() => {
      const f = document.querySelector('.ch-tfp-form').getBoundingClientRect(), p = document.querySelector('.ch-tfp-pvcol').getBoundingClientRect();
      return { sideBySide: p.left >= f.right - 1, over: document.documentElement.scrollWidth <= innerWidth + 1, panelW: Math.round(document.querySelector('.ch-tfp').getBoundingClientRect().width) };
    });
    ck('1280 T10-1 넓은 화면: 폼·미리보기 두 열 · 가로 넘침 0', wide.sideBySide && wide.over && wide.panelW <= 1080, wide);
    await shot(page, '1226_8_form_preview_1280.png');
    await page.close();
  }

  await browser.close();
  srv.close();
  try { fs.unlinkSync(P1); fs.unlinkSync(P2); } catch (e) {}
  console.log(JSON.stringify({ ok: bad.length === 0, bad, shots, errors }, null, 1));
  process.exit(bad.length === 0 ? 0 : 1);
})().catch((e) => { console.error('E2E ERROR', e); process.exit(2); });
