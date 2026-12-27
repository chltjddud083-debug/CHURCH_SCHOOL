// 1226-15 브라우저 검증 (Chrome 390×844 · 360×640) — 학생현황 ↔ 생활기록부(생기부) 부모·보호자 번호 양방향 연동
//  T1) 학생현황 카드: 번호가 비어 있으면 생기부 부·모·보호자 번호를 「생기부」 배지와 함께 표시 · tel:/sms: 링크 · 자기 번호 우선
//  T2) 생활기록부 팝업: 빈 부모 번호 칸에 학생현황 번호를 빌려 표시(「학생현황」 배지) · 가족 줄이 없으면 안내 줄 · 저장해도 생기부 DB 에 새 값 미기록
//  T3) 양쪽 다 있으면 각자 자기 쪽 번호 우선
//  T4) 권한 없는 다른 분반 교사에게는 생기부 번호 미노출(🔒)
//  T5) 학생 상세(달력)에서도 생기부 번호 표시 · 콘솔 에러 0 · 가로 넘침 0
//  스크린샷: roster_1226_15_390px.png · record_borrow_390px.png · record_own_priority_390px.png · detail_390px.png · roster_permission_390px.png · roster_1226_15_360px.png
// usage: node test/browser_1226_15.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1226_15');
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

const TEACHERS = {
  _init: 1,
  te3: { dept: 'elem', name: '위하영', grade: '3학년', cids: ['c1'] },
  te7: { dept: 'elem', name: '손탁안', grade: '5,6학년(남)', cids: ['c2'] },
  tmx1: { dept: 'elem', name: '최성영', grade: '교무' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te7'] }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', kinder: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 1 },
  u_t7: { name: '손탁안', role: 'teacher', dept: '초등부', uid: 'uid7', tid: 'te7', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 7 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', teacher: '위하영', birth: '2017-04-01', mphone: '010-6666-6666' },
    s2: { name: '김은후', grade: '5,6학년(남)', cid: 'c2', teacher: '손탁안', birth: '2015-02-11', fphone: '010-3333-3333', mphone: '010-5555-5555' }
  },
  church_stu_kinder: {},
  church_record_elem: {
    s1: {
      gender: '남', birth: '', school: '', saved: '', savedDate: '', address: '', homePhone: '', mobile: '',
      family: [
        { rel: '부', name: '이아빠', birth: '', saved: 'o', phone: '010-1111-1111', note: '' },
        { rel: '모', name: '이엄마', birth: '', saved: 'o', phone: '', note: '' }
      ],
      grades: {}, updatedAt: 1798100000000, updatedBy: '위하영'
    },
    s2: {
      gender: '남', birth: '', school: '', saved: '', savedDate: '', address: '', homePhone: '', mobile: '',
      family: [
        { rel: '부', name: '김아빠', birth: '', saved: 'o', phone: '010-9999-9999', note: '' },
        { rel: '형', name: '김형', birth: '', saved: '', phone: '010-7777-7777', note: '' }
      ],
      grades: {}, updatedAt: 1798100000000, updatedBy: '손탁안'
    }
  },
  church_record_kinder: {},
  church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {},
  church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {},
  church_manual: {}, church_masters: {}, church_backup: {}, church_feedback: {}, church_ok: { uido: 'admin', uid7: 'member' }, church_pending: {}, church_sharefmt: {}, church_manual_cats: {}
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
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    page.on('console', (m) => { if (m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) report.errors.push({ size: w + 'x' + h, user: userKey, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { const m = String((e && e.message) || e); if (m !== '부서 선택 대기') report.errors.push({ size: w + 'x' + h, user: userKey, kind: 'pageerror', text: m.slice(0, 300) }); });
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
    await page.evaluate(() => {
      if (!document.querySelector('.ch-stu-card')) {
        const b = Array.from(document.querySelectorAll('.ch-stu-tabs button')).find((x) => x.textContent.indexOf('학생 명단') >= 0);
        if (b) b.click();
      }
    });
    await sleep(500);
    return page;
  }

  const cardInfo = (page, nm) => page.evaluate((nm) => {
    const card = Array.from(document.querySelectorAll('.ch-stu-card')).find((c) => c.textContent.indexOf(nm) >= 0);
    if (!card) return null;
    const t = (e) => String(e ? e.textContent : '').replace(/\s+/g, ' ').trim();
    const recBtn = Array.from(card.querySelectorAll('button')).find((b) => b.textContent.indexOf('생활기록부') >= 0);
    return {
      text: t(card),
      badges: Array.from(card.querySelectorAll('.ch-ph-src')).map(t),
      parLines: Array.from(card.querySelectorAll('.ch-stu-par')).map((d) => ({ text: t(d), badge: t(d.querySelector('.ch-ph-src')) })),
      tel: Array.from(card.querySelectorAll('a')).filter((a) => /^tel:/.test(a.getAttribute('href') || '')).map((a) => a.getAttribute('href')),
      sms: Array.from(card.querySelectorAll('a')).filter((a) => /^sms:/.test(a.getAttribute('href') || '')).map((a) => a.getAttribute('href')),
      recBtn: recBtn ? t(recBtn) : '',
      docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth
    };
  }, nm);

  const recState = (page) => page.evaluate(() => {
    const ov = document.getElementById('chRecOverlay');
    if (!ov) return null;
    const t = (e) => String(e ? e.textContent : '').replace(/\s+/g, ' ').trim();
    const rows = Array.from(ov.querySelectorAll('.ch-rec-fam')).map((r) => {
      const inp = r.querySelector('input[type="tel"]');
      return { rel: r.querySelectorAll('input')[0] ? r.querySelectorAll('input')[0].value : '', phoneVal: inp ? inp.value : '', src: inp ? (inp.getAttribute('data-ph-src') || '') : '', borrowedCls: !!(inp && inp.classList.contains('ch-ph-borrowed')), chip: t(r.querySelector('.ch-ph-src')) };
    });
    const strip = ov.querySelector('.ch-rec-borrow');
    return {
      rows,
      strip: strip ? t(strip) : '',
      stripBadges: strip ? strip.querySelectorAll('.ch-ph-src').length : 0,
      stripTel: strip ? Array.from(strip.querySelectorAll('a')).map((a) => a.getAttribute('href')) : [],
      ovOverflow: ov.scrollWidth > ov.clientWidth + 1,
      docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth
    };
  });

  const clickRec = (page, nm) => page.evaluate((nm) => {
    const card = Array.from(document.querySelectorAll('.ch-stu-card')).find((c) => c.textContent.indexOf(nm) >= 0);
    const b = card && Array.from(card.querySelectorAll('button')).find((x) => x.textContent.indexOf('생활기록부') >= 0);
    if (b) b.click(); return !!b;
  }, nm);
  const closeRec = (page) => page.evaluate(() => {
    const ov = document.getElementById('chRecOverlay');
    if (!ov) return;
    const b = Array.from(ov.querySelectorAll('button')).filter((x) => x.textContent.replace(/\s+/g, '') === '닫기')[0];
    if (b) b.click();
  });

  /* ===== 390×844 (대표) ===== */
  {
    const page = await openStudents(390, 844, 'u_owner', 'elem', 'roster');
    /* T1: 학생현황 카드 */
    const c1 = await cardInfo(page, '이예승');
    const c2 = await cardInfo(page, '김은후');
    report.c1 = c1; report.c2 = c2;
    ck('390 T1-1 이예승 카드: 생기부 부 번호 010-1111-1111 표시 + 「생기부」 배지 · selfish? no',
      !!c1 && c1.text.indexOf('010-1111-1111') >= 0 && c1.badges.indexOf('생기부') >= 0 && c1.parLines.some((l) => l.text.indexOf('010-1111-1111') >= 0 && l.badge === '생기부'), c1);
    ck('390 T1-2 이예승 카드: 생기부 부 번호 tel: 링크 · 자기 모 번호 010-6666-6666 은 배지 없이 그대로',
      !!c1 && c1.tel.indexOf('tel:01011111111') >= 0 && c1.text.indexOf('010-6666-6666') >= 0 && c1.parLines.some((l) => l.text.indexOf('010-6666-6666') >= 0 && !l.badge), c1);
    ck('390 T1-3 김은후 카드: 자기 부·모 번호 우선(010-3333-3333 · 010-5555-5555) · 생기부 번호 010-9999-9999 · 형 번호 010-7777-7777 미표시 · 생기부 배지 없음',
      !!c2 && c2.text.indexOf('010-3333-3333') >= 0 && c2.text.indexOf('010-5555-5555') >= 0 && c2.text.indexOf('010-9999-9999') < 0 && c2.text.indexOf('010-7777-7777') < 0 && c2.badges.length === 0, c2);
    ck('390 T1-4 학생 명단 가로 넘침 0', !!c1 && !c1.docOverflow && !!c2 && !c2.docOverflow, { c1: c1 && [c1.scrollW, c1.innerW], c2: c2 && [c2.scrollW, c2.innerW] });
    await shot(page, 'roster_1226_15_390px.png');

    /* T2: 생활기록부(이예승) — 빈 모 칸에 학생현황 번호 빌려 표시 + 저장해도 생기부 DB 에 미기록 */
    await clickRec(page, '이예승'); await sleep(500);
    const r1 = await recState(page);
    report.r1 = r1;
    ck('390 T2-1 이예승 생활기록부: 부 줄은 생기부 자기 번호 010-1111-1111 그대로(배지 없음)',
      !!r1 && r1.rows[0] && r1.rows[0].phoneVal === '010-1111-1111' && !r1.rows[0].src && !r1.rows[0].chip, r1 && r1.rows);
    ck('390 T2-2 이예승 생활기록부: 빈 모 줄에 학생현황 010-6666-6666 를 빌려 표시 + 「학생현황」 배지 + 빌려온 칸 클래스',
      !!r1 && r1.rows[1] && r1.rows[1].phoneVal === '010-6666-6666' && r1.rows[1].src === 'stu' && r1.rows[1].borrowedCls && r1.rows[1].chip === '학생현황', r1 && r1.rows);
    ck('390 T2-3 생활기록부 팝업 가로 넘침 0', !!r1 && !r1.ovOverflow && !r1.docOverflow, r1 && [r1.scrollW, r1.innerW, r1.ovOverflow]);
    await page.evaluate(() => { const sec = Array.from(document.querySelectorAll('#chRecOverlay .ch-rec-sec')).find((x) => x.textContent.indexOf('가족사항') >= 0); if (sec) sec.scrollIntoView({ block: 'start' }); });
    await sleep(200);
    await shot(page, 'record_borrow_390px.png');
    /* 저장: 빌려온 번호는 생기부 DB 에 새로 쓰지 않는다 */
    const beforeNet = await page.evaluate(() => window.__net.length);
    await page.evaluate(() => {
      const t = document.querySelector('#chRecOverlay textarea.ch-rec-op'); if (t) { t.value = '1226-15 연동 저장 검증'; t.dispatchEvent(new Event('input', { bubbles: true })); }
      document.getElementById('chRecSave').click();
    });
    await sleep(600);
    const saved = await page.evaluate((bn) => ({
      rec: (window.__db.church_record_elem || {}).s1 || {},
      writes: window.__net.slice(bn),
      stuWrites: window.__net.filter((x) => x.m !== 'GET' && x.p.indexOf('church_stu_elem') === 0).length
    }), beforeNet);
    report.saved1 = saved;
    ck('390 T2-4 저장해도 생기부 모 줄 phone 은 빈 값 그대로 · 부 줄 010-1111-1111 유지 · 의견만 저장',
      !!saved.rec.family && saved.rec.family[0].phone === '010-1111-1111' && saved.rec.family[1].phone === '' && saved.rec.grades && saved.rec.grades['3학년'] && saved.rec.grades['3학년'].opinion === '1226-15 연동 저장 검증', saved.rec.family);
    ck('390 T2-5 저장 중 학생현황(church_stu_elem) 쓰기 0건', saved.stuWrites === 0, saved.stuWrites);
    await closeRec(page); await sleep(400);

    /* T3: 양쪽 다 있을 때 — 생활기록부는 생기부 자기 번호 우선 + 없는 모 줄은 학생현황에서 빌려 안내 */
    await clickRec(page, '김은후'); await sleep(500);
    const r2 = await recState(page);
    report.r2 = r2;
    ck('390 T3-1 김은후 생활기록부: 부 줄은 생기부 자기 번호 010-9999-9999 우선(학생현황 010-3333-3333 으로 덮지 않음)',
      !!r2 && r2.rows[0] && r2.rows[0].phoneVal === '010-9999-9999' && !r2.rows[0].src, r2 && r2.rows);
    ck('390 T3-2 김은후 생활기록부: 모 줄이 없어 가족사항 위 안내 줄에 학생현황 010-5555-5555 + 「학생현황」 배지 · tel: 링크',
      !!r2 && r2.strip.indexOf('010-5555-5555') >= 0 && r2.strip.indexOf('010-3333-3333') < 0 && r2.stripBadges === 1 && r2.stripTel.indexOf('tel:01055555555') >= 0, { strip: r2 && r2.strip, badges: r2 && r2.stripBadges, tel: r2 && r2.stripTel });
    await page.evaluate(() => { const sec = Array.from(document.querySelectorAll('#chRecOverlay .ch-rec-sec')).find((x) => x.textContent.indexOf('가족사항') >= 0); if (sec) sec.scrollIntoView({ block: 'start' }); });
    await sleep(200);
    await shot(page, 'record_own_priority_390px.png');
    await closeRec(page); await sleep(400);

    /* T5: 학생 상세(달력)에서도 생기부 번호 */
    await page.evaluate(() => {
      const card = Array.from(document.querySelectorAll('.ch-stu-card')).find((c) => c.textContent.indexOf('이예승') >= 0);
      const b = card && Array.from(card.querySelectorAll('button')).find((x) => x.textContent.indexOf('달력') >= 0);
      if (b) b.click();
    });
    await sleep(600);
    const detail = await page.evaluate(() => {
      const ovs = Array.from(document.querySelectorAll('div')).filter((d) => d.style && d.style.position === 'fixed' && d.style.zIndex === '100001');
      const ov = ovs[ovs.length - 1];
      if (!ov) return null;
      const t = (e) => String(e ? e.textContent : '').replace(/\s+/g, ' ').trim();
      return {
        text: t(ov).slice(0, 500),
        hasF: t(ov).indexOf('010-1111-1111') >= 0, hasM: t(ov).indexOf('010-6666-6666') >= 0,
        badge: Array.from(ov.querySelectorAll('.ch-ph-src')).map(t),
        tel: Array.from(ov.querySelectorAll('a')).map((a) => a.getAttribute('href')),
        ovOverflow: ov.scrollWidth > ov.clientWidth + 1,
        docOverflow: document.documentElement.scrollWidth > innerWidth + 1
      };
    });
    report.detail = detail;
    ck('390 T5-1 상세(달력) 팝업: 생기부 부 010-1111-1111 + 생기부 배지 · 모 010-6666-6666 · tel:/sms: 링크 · 넘침 0',
      !!detail && detail.hasF && detail.hasM && detail.badge.indexOf('생기부') >= 0 && detail.tel.indexOf('tel:01011111111') >= 0 && detail.tel.indexOf('sms:01011111111') >= 0 && !detail.ovOverflow && !detail.docOverflow, detail);
    await shot(page, 'detail_390px.png');
    await page.close();
  }

  /* ===== 권한: 다른 분반 교사(손탁안 · 스위치 false)는 이예승 생기부 번호 미노출 ===== */
  {
    const page = await openStudents(390, 844, 'u_t7', 'elem', 'roster');
    await page.evaluate(() => { const s = document.querySelector('.ch-stu-pick'); if (s) { s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); } });
    await sleep(400);
    const c1 = await cardInfo(page, '이예승');
    const c2 = await cardInfo(page, '김은후');
    report.permC1 = c1; report.permC2 = c2;
    ck('390 T4-1 다른 분반 교사: 이예승 카드에 생기부 010-1111-1111 미노출 · 생기부 배지 없음 · 🔒 생활기록부 (자기 번호 010-6666-6666 은 표시)',
      !!c1 && c1.text.indexOf('010-1111-1111') < 0 && c1.badges.length === 0 && c1.recBtn === '🔒 생활기록부' && c1.text.indexOf('010-6666-6666') >= 0, c1);
    ck('390 T4-2 다른 분반 교사: 자기 담당 반 학생(김은후)은 📄 · 자기 번호 우선 그대로 · 가로 넘침 0',
      !!c1 && !c1.docOverflow && !!c2 && c2.text.indexOf('010-3333-3333') >= 0 && c2.text.indexOf('010-9999-9999') < 0 && c2.recBtn === '📄 생활기록부' && !c2.docOverflow, { c1: c1 && c1.docOverflow, c2: c2 && { recBtn: c2.recBtn, text: c2.text } });
    await shot(page, 'roster_permission_390px.png');
    await page.close();
  }

  /* ===== 360×640 레이아웃 점검 ===== */
  {
    const page = await openStudents(360, 640, 'u_owner', 'elem', 'roster');
    const c1 = await cardInfo(page, '이예승');
    ck('360 T1-1 360px 이예승 카드: 생기부 010-1111-1111 + 배지 · 가로 넘침 0', !!c1 && c1.text.indexOf('010-1111-1111') >= 0 && c1.badges.indexOf('생기부') >= 0 && !c1.docOverflow, c1);
    await shot(page, 'roster_1226_15_360px.png');
    await clickRec(page, '이예승'); await sleep(500);
    const r1 = await recState(page);
    ck('360 T2-1 360px 생활기록부: 빈 모 줄에 학생현황 010-6666-6666 + 배지 · 가로 넘침 0', !!r1 && r1.rows[1] && r1.rows[1].phoneVal === '010-6666-6666' && r1.rows[1].chip === '학생현황' && !r1.ovOverflow && !r1.docOverflow, r1);
    await page.close();
  }

  const errors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !/^부서 선택 대기$/.test(e.text));
  ck('콘솔 에러 0', errors.length === 0, errors.slice(0, 5));
  report.errors = errors;
  fs.writeFileSync(path.join(OUT, 'report_1226_15.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ total: report.checks.length, pass: report.checks.filter((x) => x.pass).length, bad: report.bad, errors: errors.slice(0, 5), shots: report.shots }, null, 2));
  await browser.close();
  srv.close();
  process.exit(report.bad.length ? 1 : 0);
})();
