// 1218-88 검증: 학생 명단 상단 3개(📋 일괄 · + 학생 추가 · 전체 반) 가로 1:1:1 균등 배치
// sizes: 390×844 · 1280×900 · 360×640 — 같은 줄·같은 높이·같은 폭·한 줄 꽉 채움, 콘솔 에러 0, 가로 넘침 0
// usage: node test/browser_1218_88.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_88');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\\.+[\\/\\\\])+/, ''));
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
const DATA = {
  church_users: {
    u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 },
    u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 }
  },
  church_classes: {
    c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
    c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te3'] },
    c3: { cid: 'c3', dept: 'elem', name: '초등부 1학년', order: 1, teacherTids: ['te3'] }
  },
  church_teachers: {
    te3: { dept: 'elem', grade: '3학년', name: '위하영', phone: '010-0000-0003', cids: ['c1', 'c2', 'c3'] },
    tmx1: { dept: 'elem', grade: '교무', name: '최성영' }
  },
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2016-03-02', fphone: '010-1234-5678' },
    s2: { name: '김은후', grade: '5,6학년(남)', cid: 'c2', birth: '2015-07-11' },
    s4: { name: '최하은', grade: '3학년', cid: 'c1', birth: '2016-11-20' },
    s5: { name: '정시우', grade: '5,6학년(남)', cid: 'c2', birth: '2015-04-05' },
    s6: { name: '박하준', grade: '1학년', cid: 'c3', birth: '2018-01-15' }
  },
  church_att_elem: {}, church_tal_elem: {}, church_tal_kinder: {}, church_stu_kinder: {}, church_att_kinder: {},
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_week_elem: {}, church_week_kinder: {},
  church_curriculum: {}, church_events: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {},
  church_backup: {}, church_feedback: {}, church_ok: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {}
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
  const report = { sizes: {}, shots: [], errors: [] };

  const ADMIN = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };
  const TEACHER = () => {
    sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' } }));
    sessionStorage.setItem('church_hub_tab', 'portal');
    sessionStorage.setItem('church_div', 'elem');
    sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'rt', uid: 'uid', exp: Date.now() + 86400000 }));
  };

  for (const [w, h] of SIZES) {
    const key = w + 'x' + h;
    report.sizes[key] = {};
    async function open(seed) {
      const page = await browser.newPage();
      page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
      page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
      page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await page.evaluateOnNewDocument(stubPage, DATA);
      await page.evaluateOnNewDocument(seed);
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await sleep(1000);
      return page;
    }
    const shot = async (page, name) => { const p = path.join(OUT, name + '_' + w + '.png'); await page.screenshot({ path: p }); report.shots.push(p); };
    const goMenu = async (page, label) => {
      await page.evaluate(() => { sessionStorage.setItem('church_hub_tab', 'portal'); if (window.CH && window.CH.hubView) window.CH.hubView(); });
      await sleep(450);
      await page.evaluate((lb) => { const b = Array.from(document.querySelectorAll('.ch-menu-item')).find((x) => x.textContent.indexOf(lb) >= 0); if (b) b.click(); }, label);
      await sleep(1000);
    };
    const clickTab = async (page, label) => {
      await page.evaluate((lb) => {
        const b = Array.from(document.querySelectorAll('#deptLauncher button')).find((x) => x.textContent.replace(/\s+/g, ' ').trim().indexOf(lb) >= 0);
        if (b) b.click();
      }, label);
      await sleep(600);
    };
    const MEASURE = `const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: +r.left.toFixed(1), t: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), cy: +((r.top + r.bottom) / 2).toFixed(1) }; };
      const __t = (e) => (e ? e.textContent.replace(/\\s+/g, ' ').trim() : '');
      const over = () => document.documentElement.scrollWidth <= innerWidth + 1;
      const spread = (a) => +(Math.max(...a) - Math.min(...a)).toFixed(1);
      const clip = (e) => e.scrollWidth > e.clientWidth + 1;`;

    /* ==================== 관리자 ==================== */
    let page = await open(ADMIN);
    await goMenu(page, '학생관리');
    await clickTab(page, '학생 명단');
    report.sizes[key].admin = await page.evaluate(`(() => { ${MEASURE}
      const row = document.querySelector('.ch-drow-roster');
      const cont = row && row.querySelector('.ch-drow-r');
      const bulk = document.querySelector('#chStuBulk'), add = document.querySelector('#chStuAdd'), pick = cont && cont.querySelector('.ch-stu-pick');
      const els = [bulk, add, pick];
      const rs = els.map(R);
      const cr = R(cont);
      const gapL = rs[1].l - rs[0].r, gapR = rs[2].l - rs[1].r;
      const third = cr.w / 3;
      return {
        present: els.map(Boolean), labels: [__t(bulk), __t(add), __t(pick && pick.options[pick.selectedIndex])],
        sameRow: spread(rs.map((x) => x.cy)),
        hSpread: spread(rs.map((x) => x.h)),
        wSpread: spread(rs.map((x) => x.w)),
        rects: rs, cont: cr, gapSpread: +(Math.max(gapL, gapR) - Math.min(gapL, gapR)).toFixed(1),
        fillL: +(rs[0].l - cr.l).toFixed(1), fillR: +(cr.r - rs[2].r).toFixed(1),
        equalThirds: Math.abs(rs[0].w - (cr.w - 8) / 3) <= 1.5 && Math.abs(rs[1].w - (cr.w - 8) / 3) <= 1.5 && Math.abs(rs[2].w - (cr.w - 8) / 3) <= 1.5,
        noOverlap: rs[0].r <= rs[1].l + 0.5 && rs[1].r <= rs[2].l + 0.5,
        clipped: els.map(clip),
        inside: rs.every((x) => x.l >= -0.5 && x.r <= innerWidth + 0.5),
        pickInlineStyle: pick ? (pick.getAttribute('style') || '') : null,
        addInlineStyle: add ? (add.getAttribute('style') || '') : null,
        over: over()
      };
    })()`);
    await shot(page, '1218_88_roster_admin');

    /* 긴 반 이름(5,6학년(남))을 골라도 3칸 폭·높이 유지 */
    await page.evaluate(() => {
      const s = document.querySelector('.ch-drow-roster .ch-stu-pick');
      const o = Array.from(s.options).find((x) => x.textContent.indexOf('5,6학년') >= 0);
      if (o) { s.value = o.value; s.onchange(); }
    });
    await sleep(500);
    report.sizes[key].adminLong = await page.evaluate(`(() => { ${MEASURE}
      const cont = document.querySelector('.ch-drow-roster .ch-drow-r');
      const bulk = document.querySelector('#chStuBulk'), add = document.querySelector('#chStuAdd'), pick = cont && cont.querySelector('.ch-stu-pick');
      const rs = [bulk, add, pick].map(R);
      const cr = R(cont);
      return {
        sel: __t(pick && pick.options[pick.selectedIndex]),
        sameRow: spread(rs.map((x) => x.cy)), hSpread: spread(rs.map((x) => x.h)), wSpread: spread(rs.map((x) => x.w)),
        rects: rs, fillL: +(rs[0].l - cr.l).toFixed(1), fillR: +(cr.r - rs[2].r).toFixed(1),
        inside: rs.every((x) => x.l >= -0.5 && x.r <= innerWidth + 0.5), over: over()
      };
    })()`);
    await shot(page, '1218_88_roster_admin_longclass');
    await page.close();

    /* ==================== 비관리자(교사) ==================== */
    page = await open(TEACHER);
    await goMenu(page, '학생관리');
    await clickTab(page, '학생 명단');
    report.sizes[key].teacher = await page.evaluate(`(() => { ${MEASURE}
      const cont = document.querySelector('.ch-drow-roster .ch-drow-r');
      const pick = cont && cont.querySelector(':scope > select.ch-stu-pick');
      const r = R(pick), c = R(cont);
      return {
        hasGroup: !!document.querySelector('.ch-drow-add'), hasBulk: !!document.querySelector('#chStuBulk'), hasAdd: !!document.querySelector('#chStuAdd'),
        hasPick: !!pick, rect: r, cont: c,
        fillL: +(r.l - c.l).toFixed(1), fillR: +(c.r - r.r).toFixed(1),
        inside: r.l >= -0.5 && r.r <= innerWidth + 0.5, over: over()
      };
    })()`);
    await shot(page, '1218_88_roster_teacher');
    await page.close();
  }

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k], a = s.admin, al = s.adminLong, t = s.teacher;
    if (!a.present.every(Boolean)) bad.push(k + '/관리자 3개 요소 없음: ' + JSON.stringify(a.present));
    if (a.sameRow > 1.5) bad.push(k + '/같은 줄 아님(y 차 ' + a.sameRow + '): ' + JSON.stringify(a.rects));
    if (a.hSpread > 1) bad.push(k + '/높이 불일치: ' + a.hSpread);
    if (a.wSpread > 2) bad.push(k + '/폭 불일치: ' + a.wSpread + ' / ' + JSON.stringify(a.rects));
    if (Math.abs(a.fillL) > 1 || Math.abs(a.fillR) > 1) bad.push(k + '/가로 안 채움: L' + a.fillL + ' R' + a.fillR);
    if (a.gapSpread > 1.5) bad.push(k + '/간격 불균등: ' + a.gapSpread);
    if (!a.equalThirds) bad.push(k + '/1:1:1 아님: ' + JSON.stringify({ w: a.rects.map((x) => x.w), cw: a.cont.w }));
    if (!a.noOverlap) bad.push(k + '/겹침');
    if (a.clipped.some(Boolean)) bad.push(k + '/글자 잘림: ' + JSON.stringify(a.clipped));
    if (!a.inside || !a.over) bad.push(k + '/가로 넘침');
    if (a.addInlineStyle) bad.push(k + '/+학생 추가 인라인 스타일 남음: ' + a.addInlineStyle);
    if (a.pickInlineStyle) bad.push(k + '/반 셀렉트 인라인 스타일 남음: ' + a.pickInlineStyle);
    if (a.labels[0] !== '📋 일괄' || a.labels[1] !== '+ 학생 추가') bad.push(k + '/라벨: ' + JSON.stringify(a.labels));
    if (al.sameRow > 1.5 || al.hSpread > 1 || al.wSpread > 2 || Math.abs(al.fillL) > 1 || Math.abs(al.fillR) > 1 || !al.inside || !al.over) bad.push(k + '/긴 반 이름 선택 뒤 배치 흐트러짐: ' + JSON.stringify(al));
    if (t.hasGroup || t.hasBulk || t.hasAdd) bad.push(k + '/비관리자에게 관리 버튼 노출: ' + JSON.stringify(t));
    if (!t.hasPick) bad.push(k + '/비관자 반 셀렉트 없음');
    if (Math.abs(t.fillL) > 1 || Math.abs(t.fillR) > 1) bad.push(k + '/비관리자 셀렉트가 줄을 안 채움: L' + t.fillL + ' R' + t.fillR + ' ' + JSON.stringify(t.rect));
    if (!t.inside || !t.over) bad.push(k + '/비관리자 가로 넘침');
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  const out = { ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_88.json') };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_88.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  srv.close();
  process.exit(out.ok ? 0 : 1);
})();
