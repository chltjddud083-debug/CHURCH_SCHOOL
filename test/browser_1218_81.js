// 1218-81 검증: ① 장기결석 달란트 잠금 ② 출석현황 그래프 자기 반만 ③ 메인 개선 건의(익명·관리자 확인)
//            ④ 학생 명단 권한(자기 반 수정·삭제는 관리자) · 학년 올리기 제거 · 추가 버튼 전체 반 옆
// sizes: 390×844 · 1280×900 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 스크린샷
// usage: node test/browser_1218_81.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_81');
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
    s3: { name: '박잠금', grade: '3학년', cid: 'c1', birth: '2016-09-09', lta: '2020-01-01' }
  },
  church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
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
  const OVER = `(() => { const root = document.querySelector('#deptLauncher') || document.body; return JSON.stringify({ vw: innerWidth, overX: document.documentElement.scrollWidth > innerWidth + 1 || root.scrollWidth > root.clientWidth + 1, rootSW: root.scrollWidth, rootCW: root.clientWidth }); })()`;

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

    /* ---------- 1) 관리자 메인: 📢 전체공지 옆 💡 개선 건의 → 익명 보내기 → 받은 건의 확인·상태·삭제 ---------- */
    let page = await open(ADMIN, 1000);
    report.sizes[key].portal = JSON.parse(await page.evaluate(`(() => {
      const nav = document.querySelector('.ch-nav');
      const kids = nav ? Array.from(nav.children).map((c) => c.textContent.replace(/\\s+/g, ' ').trim()) : [];
      const fb = document.getElementById('chFbBtn');
      const nb = document.getElementById('chNoticeAdminBtn');
      const iN = kids.findIndex((x) => x.indexOf('전체공지') >= 0), iF = kids.findIndex((x) => x.indexOf('개선 건의') >= 0);
      return JSON.stringify({
        kids, fbInNav: !!(fb && nav && nav.contains(fb)), noticeInNav: !!(nb && nav && nav.contains(nb)),
        fbAfterNotice: iN >= 0 && iF === iN + 1,
        fbStyle: fb ? { h: Math.round(fb.getBoundingClientRect().height), fs: getComputedStyle(fb).fontSize } : null,
        over: JSON.parse(${OVER})
      });
    })()`));
    await shot(page, '1218_81_portal');
    /* 개선 건의 작성(익명) */
    await page.evaluate(() => { document.getElementById('chFbBtn').click(); });
    await sleep(400);
    report.sizes[key].fbForm = JSON.parse(await page.evaluate(`(() => {
      const ov = document.getElementById('chFbOverlay');
      return JSON.stringify({
        open: !!ov, title: !!document.querySelector('#chFbTitle'), body: !!document.querySelector('#chFbBody'),
        anon: !!document.querySelector('#chFbAnon'), listTab: !!document.querySelector('#chFbTab-list'),
        over: JSON.parse(${OVER})
      });
    })()`));
    await shot(page, '1218_81_feedback_form');
    await page.evaluate(() => {
      document.querySelector('#chFbTitle').value = '달란트 표 글씨가 작아요';
      document.querySelector('#chFbBody').value = '휴대폰에서 달란트 표 글씨가 작아서 잘 안 보입니다. 조금만 크게 해 주세요.';
      document.querySelector('#chFbAnon').checked = true;
      document.getElementById('chFbSend').click();
    });
    await sleep(700);
    report.sizes[key].fbSent = JSON.parse(await page.evaluate(`(() => {
      const recs = Object.values(window.__db.church_feedback || {});
      return JSON.stringify({
        count: recs.length, rec: recs[0] || null,
        closed: !document.getElementById('chFbOverlay'),
        toast: !!document.getElementById('chFbToast'),
        logPosted: (window.__net || []).some((c) => c.m === 'POST' && String(c.p).indexOf('church_log') === 0),
        over: JSON.parse(${OVER})
      });
    })()`));
    /* 받은 건의: 확인 → 완료 → 삭제 */
    await page.evaluate(() => { document.getElementById('chFbBtn').click(); });
    await sleep(350);
    await page.evaluate(() => { document.getElementById('chFbTab-list').click(); });
    await sleep(500);
    report.sizes[key].fbList = JSON.parse(await page.evaluate(`(() => {
      const ov = document.getElementById('chFbOverlay');
      const it = ov && ov.querySelector('.ch-fb-item');
      return JSON.stringify({
        items: ov ? ov.querySelectorAll('.ch-fb-item').length : 0,
        text: ov ? ov.innerText.replace(/\\s+/g, ' ').slice(0, 160) : '',
        anon: !!(it && it.innerText.indexOf('익명') >= 0),
        buttons: it ? Array.from(it.querySelectorAll('button')).map((b) => b.textContent.trim()) : [],
        over: JSON.parse(${OVER})
      });
    })()`));
    await shot(page, '1218_81_feedback_list');
    await page.evaluate(() => {
      const it = document.querySelector('.ch-fb-item');
      Array.from(it.querySelectorAll('button')).find((b) => b.textContent.trim() === '확인').click();
    });
    await sleep(500);
    report.sizes[key].fbCheck = JSON.parse(await page.evaluate(`(() => {
      const recs = Object.values(window.__db.church_feedback || {});
      return JSON.stringify({ status: recs[0] && recs[0].status, chip: document.querySelector('.ch-fb-chip') ? document.querySelector('.ch-fb-chip').textContent.trim() : '' });
    })()`));
    await page.evaluate(() => {
      const it = document.querySelector('.ch-fb-item');
      Array.from(it.querySelectorAll('button')).find((b) => b.textContent.trim() === '완료').click();
    });
    await sleep(500);
    report.sizes[key].fbDone = JSON.parse(await page.evaluate(`(() => {
      const recs = Object.values(window.__db.church_feedback || {});
      return JSON.stringify({ status: recs[0] && recs[0].status, chip: document.querySelector('.ch-fb-chip') ? document.querySelector('.ch-fb-chip').textContent.trim() : '', over: JSON.parse(${OVER}) });
    })()`));
    await page.evaluate(() => {
      const it = document.querySelector('.ch-fb-item');
      Array.from(it.querySelectorAll('button')).find((b) => b.textContent.trim() === '삭제').click();
    });
    await sleep(600);
    report.sizes[key].fbDeleted = JSON.parse(await page.evaluate(`(() => JSON.stringify({
      count: Object.keys(window.__db.church_feedback || {}).length,
      items: document.querySelectorAll('.ch-fb-item').length,
      text: (document.getElementById('chFbOverlay') || document.body).innerText.replace(/\\s+/g, ' ').slice(0, 80),
      over: JSON.parse(${OVER})
    }))()`));
    await page.evaluate(() => { const x = document.getElementById('chFbClose'); if (x) x.click(); });
    await sleep(250);
    /* 관리자 학생 명단: 학년 올리기 없음 · 추가 버튼 전체 반 옆 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('학생관리') >= 0); if (b) b.click(); });
    await sleep(900);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.indexOf('학생 명단') >= 0); if (b) b.click(); });
    await sleep(600);
    report.sizes[key].rosterAdmin = JSON.parse(await page.evaluate(`(() => {
      const add = document.getElementById('chStuAdd');
      const pick = document.querySelector('.ch-stu-pick');
      const cards = Array.from(document.querySelectorAll('.ch-stu-card'));
      return JSON.stringify({
        addNextToPick: !!(add && pick && add.parentNode === pick.parentNode && add.parentNode.className === 'ch-drow-add'),
        noPromote: !Array.from(document.querySelectorAll('button')).some((b) => b.textContent.indexOf('학년 올리기') >= 0),
        bulk: !!Array.from(document.querySelectorAll('button')).find((b) => b.textContent.indexOf('엑셀 일괄 등록') >= 0),
        cardBtns: cards.length ? Array.from(cards[0].querySelectorAll('.ch-stu-acts button')).map((b) => b.title || b.textContent.trim()) : [],
        over: JSON.parse(${OVER})
      });
    })()`));
    await shot(page, '1218_81_roster_admin');
    await page.close();

    /* ---------- 2) 담당 교사: 자기 반 명단 수정 · 장기결석 달란트 잠금 · 출석현황 자기 반만 ---------- */
    page = await open(TEACHER, 1000);
    report.sizes[key].teacherPortal = JSON.parse(await page.evaluate(`(() => {
      const fb = document.getElementById('chFbBtn');
      return JSON.stringify({ hasFb: !!fb, noticeBtn: !!document.getElementById('chNoticeAdminBtn'), over: JSON.parse(${OVER}) });
    })()`));
    await shot(page, '1218_81_portal_teacher');
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf('학생관리') >= 0); if (b) b.click(); });
    await sleep(900);
    /* 달란트 지급: 장기결석 학생 잠금 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.indexOf('달란트 지급') >= 0); if (b) b.click(); });
    await sleep(700);
    report.sizes[key].talLock = JSON.parse(await page.evaluate(`(() => {
      const r3 = document.querySelector('tr[data-sid="s3"]');
      const r1 = document.querySelector('tr[data-sid="s1"]');
      return JSON.stringify({
        absRow: !!r3 && r3.className.indexOf('tal-abs') >= 0,
        absMark: !!r3 && r3.innerText.indexOf('💤') >= 0,
        absDisabled: !!r3 && Array.from(r3.querySelectorAll('button.aw, input')).every((b) => b.disabled),
        normalEnabled: !!r1 && Array.from(r1.querySelectorAll('button.aw')).some((b) => !b.disabled),
        note: (document.body.innerText.match(/장기 결석 \\d+명[^\\n]*/) || [''])[0],
        otherClass: !!document.querySelector('tr[data-sid="s2"]'),
        over: JSON.parse(${OVER})
      });
    })()`));
    await shot(page, '1218_81_talent_lock');
    /* 눌러도 지급되지 않는다 */
    await page.evaluate(() => {
      const r3 = document.querySelector('tr[data-sid="s3"]');
      const b = r3.querySelectorAll('button.aw')[1]; if (b) b.click();
    });
    await sleep(400);
    report.sizes[key].talLockClick = JSON.parse(await page.evaluate(`(() => {
      const t = window.__db.church_tal_elem || {};
      const weeks = Object.keys(t);
      return JSON.stringify({ weeks: weeks.length, hasS3: weeks.some((k) => t[k] && t[k].s3) });
    })()`));
    /* 학생 명단: 자기 반 수정 가능 · 삭제 없음 · 추가 버튼 전체 반 옆 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.indexOf('학생 명단') >= 0); if (b) b.click(); });
    await sleep(700);
    report.sizes[key].rosterTeacher = JSON.parse(await page.evaluate(`(() => {
      const add = document.getElementById('chStuAdd');
      const pick = document.querySelector('.ch-stu-pick');
      const cards = Array.from(document.querySelectorAll('.ch-stu-card'));
      const names = cards.map((c) => (c.querySelector('.ch-stu-nm') || {}).textContent || '');
      const btns = cards.length ? Array.from(cards[0].querySelectorAll('.ch-stu-acts button')).map((b) => b.title || b.textContent.trim()) : [];
      return JSON.stringify({
        addNextToPick: !!(add && pick && add.parentNode === pick.parentNode),
        names, btns,
        noDelete: btns.indexOf('삭제') < 0,
        noPromote: !Array.from(document.querySelectorAll('button')).some((b) => b.textContent.indexOf('학년 올리기') >= 0),
        noOtherClass: names.join(',').indexOf('김은후') < 0,
        over: JSON.parse(${OVER})
      });
    })()`));
    await shot(page, '1218_81_roster_teacher');
    /* 출석현황: 자기 반만 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.indexOf('출석현황') >= 0); if (b) b.click(); });
    await sleep(700);
    report.sizes[key].statScope = JSON.parse(await page.evaluate(`(() => {
      const t = document.body.innerText.replace(/\\s+/g, ' ');
      return JSON.stringify({
        hasOther: t.indexOf('김은후') >= 0,
        summary: (t.match(/체크한 주일 \\d+회 · 출석 \\d+ \\/ 대상 \\d+ · 학생 \\d+명/) || [''])[0],
        pickOptions: Array.from(document.querySelectorAll('.ch-stu-pick option')).map((o) => o.textContent.trim()),
        over: JSON.parse(${OVER})
      });
    })()`));
    await shot(page, '1218_81_stat_scope');
    await page.close();
  }

  await browser.close();
  srv.close();

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    const checkOver = (label, m) => { if (m && m.over && m.over.overX) bad.push(k + '/' + label + ' 가로 넘침 ' + m.over.rootSW + '>' + m.over.rootCW); };
    ['portal', 'fbForm', 'fbSent', 'fbList', 'fbDone', 'fbDeleted', 'rosterAdmin', 'teacherPortal', 'talLock', 'rosterTeacher', 'statScope'].forEach((n) => checkOver(n, s[n]));
    if (!s.portal || !s.portal.fbInNav || !s.portal.noticeInNav || !s.portal.fbAfterNotice) bad.push(k + '/메인 개선 건의 버튼 위치: ' + JSON.stringify(s.portal));
    if (!s.fbForm || !s.fbForm.open || !s.fbForm.title || !s.fbForm.body || !s.fbForm.anon || !s.fbForm.listTab) bad.push(k + '/개선 건의 작성 팝업: ' + JSON.stringify(s.fbForm));
    if (!s.fbSent || s.fbSent.count !== 1 || !s.fbSent.rec || s.fbSent.rec.name !== '익명' || s.fbSent.rec.anon !== true || s.fbSent.closed !== true) bad.push(k + '/개선 건의 익명 저장: ' + JSON.stringify(s.fbSent));
    if (s.fbSent && s.fbSent.logPosted) bad.push(k + '/개선 건의 익명이 변경 이력에 남음: ' + JSON.stringify(s.fbSent));
    if (!s.fbList || s.fbList.items !== 1 || !s.fbList.anon) bad.push(k + '/받은 건의 목록: ' + JSON.stringify(s.fbList));
    if (!s.fbCheck || s.fbCheck.status !== 'check' || s.fbCheck.chip !== '확인') bad.push(k + '/건의 상태(확인): ' + JSON.stringify(s.fbCheck));
    if (!s.fbDone || s.fbDone.status !== 'done' || s.fbDone.chip !== '완료') bad.push(k + '/건의 상태(완료): ' + JSON.stringify(s.fbDone));
    if (!s.fbDeleted || s.fbDeleted.count !== 0 || s.fbDeleted.items !== 0) bad.push(k + '/건의 삭제: ' + JSON.stringify(s.fbDeleted));
    if (!s.rosterAdmin || !s.rosterAdmin.addNextToPick || !s.rosterAdmin.noPromote || !s.rosterAdmin.bulk || s.rosterAdmin.cardBtns.indexOf('삭제') < 0) bad.push(k + '/관리자 명단: ' + JSON.stringify(s.rosterAdmin));
    if (!s.teacherPortal || !s.teacherPortal.hasFb) bad.push(k + '/교사 메인 개선 건의 버튼: ' + JSON.stringify(s.teacherPortal));
    if (!s.talLock || !s.talLock.absRow || !s.talLock.absMark || !s.talLock.absDisabled || !s.talLock.normalEnabled || s.talLock.otherClass) bad.push(k + '/장기결석 달란트 잠금: ' + JSON.stringify(s.talLock));
    if (!s.talLockClick || s.talLockClick.hasS3) bad.push(k + '/장기결석 달란트 지급 차단: ' + JSON.stringify(s.talLockClick));
    if (!s.rosterTeacher || !s.rosterTeacher.addNextToPick || !s.rosterTeacher.noDelete || !s.rosterTeacher.noPromote || !s.rosterTeacher.noOtherClass || s.rosterTeacher.btns.indexOf('수정') < 0) bad.push(k + '/교사 명단 권한: ' + JSON.stringify(s.rosterTeacher));
    if (!s.statScope || s.statScope.hasOther || s.statScope.pickOptions.some((x) => x.indexOf('5,6학년') >= 0)) bad.push(k + '/출석현황 자기 반: ' + JSON.stringify(s.statScope));
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  console.log(JSON.stringify({ ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_81.json') }, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_81.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  process.exit(bad.length === 0 && realErrors.length === 0 ? 0 : 1);
})();
