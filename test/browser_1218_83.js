// 1218-83 검증: 14건 (학생 달력 확인창 · 명단 반 select 폭 · 교사 그래프 한 줄·지표 전환 ·
//   교사 본인 수정 · 관리자 전용 버튼 · 행사 상단 한 줄 · 매뉴얼 문구 · 달란트 사용 권한 ·
//   반별 출석률 필터 · 암송 글꼴/월암송 · 교사모임 누구나 · 탭 잔상 · 메모리 캐시)
// sizes: 390×844 · 1280×900 · 360×640 — 콘솔 에러 0, 가로 넘침 0, 스크린샷
// usage: node test/browser_1218_83.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1218_83');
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
const TEACHERS = {
  _init: 1,
  te3: { dept: 'elem', grade: '3학년', name: '위하영', phone: '010-0000-0003', cids: ['c1'] },
  te7: { dept: 'elem', grade: '5,6학년(남)', name: '손탁안', cids: ['c2'] },
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' }
};
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te7'] }
};
const USERS = {
  u_owner: { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1 },
  u_t3: { name: '위하영', role: 'teacher', dept: '초등부', uid: 'uid3', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit', sunday: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 3 }
};
const DATA = {
  church_users: USERS, church_classes: CLASSES, church_teachers: TEACHERS,
  church_stu_elem: {
    s1: { name: '이예승', grade: '3학년', cid: 'c1', birth: '2016-03-02', fphone: '010-1234-5678' },
    s2: { name: '김은후', grade: '5,6학년(남)', cid: 'c2', birth: '2015-07-11' },
    s4: { name: '최하은', grade: '3학년', cid: 'c1', birth: '2016-11-20' },
    s5: { name: '정시우', grade: '5,6학년(남)', cid: 'c2', birth: '2015-04-05' }
  },
  church_att_elem: {
    [Y + '-11-29']: { s1: true, s2: true, s4: true },
    [Y + '-12-06']: { s1: true, s2: true, s4: true, s5: true },
    [Y + '-12-13']: { s1: true, s2: true, s4: true }
  },
  church_teacher_att: {
    [Y + '-12-02']: { te3: 'p', te7: 'a' },
    [Y + '-12-06']: { te3: 'p', te7: 'p' },
    [Y + '-12-09']: { te3: 'l', te7: 'p' },
    [Y + '-12-13']: { te3: 'p', te7: 'a' },
    [Y + '-12-16']: { te3: 'p', te7: 'p' }
  },
  church_teacher_absn: { [Y + '-12-13']: { te7: '출장' } },
  church_week_elem: {
    [Y + '-12-14']: {
      sunday: Y + '-12-20', topic: '51과 새 하늘과 새 땅', verse: '요한계시록 21:1', verseText: '또 내가 새 하늘과 새 땅을 보니',
      monthVerse: '시편 1:1 복 있는 사람은', meetWed: '기도하고 나눔', meetWedBy: '위하영', meetSun: '주일 나눔', meetSunBy: '손탁안', updatedAt: 1
    }
  },
  church_curriculum: { [Y + '-12-20']: { elem: '새 하늘과 새 땅', no: '51' } },
  church_events: {
    e1: { title: '겨울 수련회', start: Y + '-12-19', end: Y + '-12-20', place: '광양수련원', divs: { elem: 1 } },
    e2: { title: '성탄 발표회', start: Y + '-12-25', divs: { elem: 1, kinder: 1 } }
  },
  church_stu_kinder: {}, church_att_kinder: {}, church_tal_elem: {}, church_tal_kinder: {},
  church_week_kinder: {}, church_evatt: {}, church_log: {}, church_notice: {}, church_manual: {}, church_backup: {},
  church_feedback: {}, church_ok: {}, church_taluse_elem: {}, church_taluse_kinder: {}, church_talset_elem: null, church_talset_kinder: null,
  church_talper_elem: null, church_talper_kinder: null, church_absn_elem: {}, church_absn_kinder: {}, church_off_elem: {}, church_off_kinder: {},
  church_teacher_off: {}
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
    async function open(seed, wait) {
      const page = await browser.newPage();
      page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
      page.on('pageerror', (e) => report.errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }));
      page.on('dialog', async (d) => { report.dialogs.push({ size: key, type: d.type(), msg: d.message().slice(0, 120) }); try { await d.accept(); } catch (e) {} });
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await page.evaluateOnNewDocument(stubPage, DATA);
      await page.evaluateOnNewDocument(seed);
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
      await page.evaluate(() => {
        window.__t = (e) => (e && e.textContent ? e.textContent.replace(/\s+/g, ' ').trim() : '');
        window.__ov = () => Array.from(document.querySelectorAll('body > div')).filter((d) => d.style.position === 'fixed' && d.style.zIndex === '100001').pop() || null;
      });
      await sleep(wait || 900);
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
    const R = `const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), cy: Math.round((r.top + r.bottom) / 2) }; };
      const __t = (e) => (e ? e.textContent.replace(/\\s+/g, ' ').trim() : '');
      const over = () => document.documentElement.scrollWidth <= innerWidth + 1;
      const rowOK = (arr, tol) => arr.length > 0 && Math.max(...arr.map((x) => x.cy)) - Math.min(...arr.map((x) => x.cy)) <= (tol || 6);
      const overlaps = (arr) => arr.some((a, i) => i > 0 && a.l < arr[i - 1].r - 0.5);
      const inside = (arr) => arr.every((x) => x.r <= innerWidth + 0.5 && x.l >= -0.5);`;

    /* ==================== 관리자 ==================== */
    let page = await open(ADMIN, 1000);
    await goMenu(page, '학생관리');

    /* (2) 학생 명단: 세 컨트롤 폭 균형 */
    await clickTab(page, '학생 명단');
    report.sizes[key].roster = await page.evaluate(`(() => { ${R}
      const bulk = document.querySelector('#chStuBulk'), add = document.querySelector('#chStuAdd'), pick = document.querySelector('.ch-drow-roster .ch-stu-pick');
      const rr = [bulk, add, pick].map(R).filter(Boolean);
      const row = document.querySelector('.ch-drow-roster');
      return { labels: [__t(bulk), __t(add), __t(pick && pick.options[pick.selectedIndex])], sameRow: rowOK(rr), overlap: overlaps(rr), inside: inside(rr),
        pickW: pick ? Math.round(pick.getBoundingClientRect().width) : null, rowIn: row ? R(row).r <= innerWidth + 0.5 : null,
        widths: rr.map((x) => x.w), over: over() };
    })()`);
    await shot(page, '1218_83_roster');

    /* (10) 반별 출석률 필터 */
    await clickTab(page, '출석체크');
    report.sizes[key].gradeAll = await page.evaluate(`(() => { ${R}
      const labels = Array.from(document.querySelectorAll('span')).filter((s) => /width:\\s*90px/.test(s.getAttribute('style') || '')).map(__t);
      return { labels, over: over() };
    })()`);
    await shot(page, '1218_83_att_grades_all');
    await page.evaluate(() => { const s = document.querySelector('.ch-stu-filt select.ch-stu-pick'); const o = Array.from(s.options).find((x) => x.textContent.indexOf('3학년') >= 0); s.value = o.value; s.onchange(); });
    await sleep(500);
    report.sizes[key].gradeOne = await page.evaluate(`(() => { ${R}
      const labels = Array.from(document.querySelectorAll('span')).filter((s) => /width:\\s*90px/.test(s.getAttribute('style') || '')).map(__t);
      return { labels, over: over() };
    })()`);
    await shot(page, '1218_83_att_grades_one');

    /* (1) 개인 달력 확인 창 */
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-stu-filt select.ch-stu-pick option')); const s = document.querySelector('.ch-stu-filt select.ch-stu-pick'); s.value = ''; if (s.onchange) s.onchange(); });
    await sleep(400);
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent.trim() === '📅'); if (b) b.click(); });
    await sleep(600);
    report.sizes[key].calendar = await page.evaluate(`(() => { ${R}
      const ov = __ov();
      const cells = Array.from(ov.querySelectorAll('div')).filter((d) => /width:\\s*26px/.test(d.getAttribute('style') || '') && d.onclick);
      return { cells: cells.length, over: document.documentElement.scrollWidth <= innerWidth + 1, ovFixed: ov.style.position === 'fixed' };
    })()`);
    await shot(page, '1218_83_student_calendar');
    const beforeDlg = report.dialogs.length;
    await page.evaluate(() => { const ov = __ov(); const c = Array.from(ov.querySelectorAll('div')).filter((d) => /width:\s*26px/.test(d.getAttribute('style') || '') && d.onclick); if (c[1]) c[1].click(); });
    await sleep(700);
    report.sizes[key].calendarJump = await page.evaluate(`(() => { ${R}
      const ovs = Array.from(document.querySelectorAll('body > div')).filter((d) => d.style.position === 'fixed' && d.style.zIndex === '100001');
      return { jump: !!document.querySelector('.ch-att-jump'), overlays: ovs.length, tab: __t(document.querySelector('.ch-stu-tabs .primary')) };
    })()`);
    report.sizes[key].calendarDialogs = report.dialogs.slice(beforeDlg).map((d) => d.msg);
    await shot(page, '1218_83_att_jump');

    /* (6) 관리자에게는 일괄·추가·항목 설정·기간 */
    await clickTab(page, '학생 명단');
    report.sizes[key].adminBtns = await page.evaluate(`(() => { ${R}
      return { bulk: !!document.querySelector('#chStuBulk'), add: !!document.querySelector('#chStuAdd'), over: over() };
    })()`);
    await clickTab(page, '달란트 지급');
    report.sizes[key].adminTal = await page.evaluate(`(() => { ${R}
      return { setting: Array.from(document.querySelectorAll('.ch-stu-filt button')).some((b) => __t(b).indexOf('항목 설정') >= 0), over: over() };
    })()`);
    await clickTab(page, '달란트 현황');
    await page.evaluate(() => { const b = document.querySelector('#chRkPerBtn'); if (b) b.click(); });
    await sleep(400);
    report.sizes[key].adminPer = await page.evaluate(`(() => { ${R}
      return { per: Array.from(document.querySelectorAll('.ch-rk-perbox button')).some((b) => __t(b).indexOf('⚙ 기간') >= 0), over: over(),
        rows: document.querySelectorAll('.ch-rk-row').length, tab: __t(document.querySelector('.ch-stu-tabs .primary')),
        bodyHas: document.body.innerText.indexOf('김은후') >= 0, fixed: Array.from(document.querySelectorAll('body > div')).map((d) => d.style.zIndex).join(',') };
    })()`);
    await page.close();

    /* ==================== 교사 ==================== */
    page = await open(TEACHER, 1000);
    /* (5) 교사 현황: 본인 카드만 ✏️ 수정 */
    await goMenu(page, '교사 출석체크');
    await clickTab(page, '교사 현황');
    report.sizes[key].teacherRoster = await page.evaluate(`(() => { ${R}
      const self = document.querySelector('#chTchrSelfEdit');
      const cards = Array.from(document.querySelectorAll('.ch-tchr-item'));
      const selfCard = self ? self.closest('.ch-tchr-item') : null;
      return { self: !!self, selfName: selfCard ? __t(selfCard.querySelector('.ch-tchr-nm')) : '', selfCount: document.querySelectorAll('#chTchrSelfEdit').length,
        add: !!Array.from(document.querySelectorAll('button')).find((b) => __t(b) === '+ 교사 추가'),
        del: Array.from(document.querySelectorAll('.ch-tchr-acts button')).some((b) => __t(b) === '삭제'),
        cards: cards.length, selfIn: self ? R(self).r <= innerWidth + 0.5 : null, over: over() };
    })()`);
    await shot(page, '1218_83_teacher_roster');
    await page.evaluate(() => { const b = document.querySelector('#chTchrSelfEdit'); if (b) b.click(); });
    await sleep(500);
    report.sizes[key].teacherSelfForm = await page.evaluate(`(() => { ${R}
      const f = document.querySelector('.ch-self-form');
      return { form: !!f, inputs: f ? f.querySelectorAll('input').length : 0, select: !!(f && f.querySelector('select')), over: over() };
    })()`);
    await shot(page, '1218_83_teacher_self_form');

    /* (3)(4) 교사 출석현황 그래프 */
    await clickTab(page, '출석현황');
    report.sizes[key].tchrStat = await page.evaluate(`(() => { ${R}
      const ctl = document.querySelector('.ch-tchr-ctl');
      const seg = Array.from(document.querySelectorAll('.ch-tchr-seg .ch-btn')).map(R);
      const pgB = Array.from(document.querySelectorAll('.ch-tchr-pg > *')).map(R);
      const ctlParts = seg.concat(pgB);
      const lab = document.querySelector('.ch-tchr-lab');
      const gsel = Array.from(document.querySelectorAll('.ch-tchr-gsel .ch-btn'));
      const gr = gsel.map(R);
      const gmet = Array.from(document.querySelectorAll('.ch-tchr-gmet .ch-btn')).map(R);
      return {
        lab: __t(lab), labTitle: lab ? lab.title : '',
        oneRow: rowOK(ctlParts, 4), ctlH: ctl ? R(ctl).h : null, overlap: overlaps(seg.concat(pgB)), inside: inside(ctlParts),
        gselLabels: gsel.map(__t), gselRow: rowOK(gr, 4), gselOverlap: overlaps(gr), gselInside: inside(gr),
        gmetLabels: Array.from(document.querySelectorAll('.ch-tchr-gmet .ch-btn')).map(__t), gmetInside: inside(gmet),
        over: over()
      };
    })()`);
    await shot(page, '1218_83_tchr_stat_quarter');
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-gmet .ch-btn')).find((x) => __t(x).indexOf('출석률') >= 0); if (b) b.click(); });
    await sleep(500);
    report.sizes[key].tchrRate = await page.evaluate(`(() => { ${R}
      const sec = document.querySelector('.ch-tchr-gmet').closest('div[style*="border-left"]');
      const vals = Array.from(sec.querySelectorAll('div')).filter((d) => getComputedStyle(d).fontWeight === '700').map(__t);
      return { hasPct: __t(sec).indexOf('%') >= 0, title: __t(sec).slice(0, 30), active: __t(document.querySelector('.ch-tchr-gmet .ch-btn.primary')), over: over() };
    })()`);
    await shot(page, '1218_83_tchr_stat_rate');
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-tchr-gsel .ch-btn')).find((x) => __t(x) === '수요 교사모임'); if (b) b.click(); });
    await sleep(400);
    report.sizes[key].tchrWed = await page.evaluate(`(() => { ${R}
      const sec = document.querySelector('.ch-tchr-gmet').closest('div[style*="border-left"]');
      return { active: __t(document.querySelector('.ch-tchr-gsel .ch-btn.primary')), cap: __t(sec).slice(0, 60), over: over() };
    })()`);

    /* (6) 교사에게 없는 버튼 + (9) 사용 권한 */
    await goMenu(page, '학생관리');
    await clickTab(page, '학생 명단');
    report.sizes[key].teacherStu = await page.evaluate(`(() => { ${R}
      return { add: !!document.querySelector('#chStuAdd'), bulk: !!document.querySelector('#chStuBulk'), pick: !!document.querySelector('.ch-drow-roster .ch-stu-pick'), over: over() };
    })()`);
    await clickTab(page, '달란트 지급');
    report.sizes[key].teacherTal = await page.evaluate(`(() => { ${R}
      return { setting: Array.from(document.querySelectorAll('.ch-stu-filt button')).some((b) => __t(b).indexOf('항목 설정') >= 0), over: over() };
    })()`);
    await clickTab(page, '달란트 현황');
    await page.evaluate(() => { const b = document.querySelector('#chRkPerBtn'); if (b) b.click(); });
    await sleep(400);
    report.sizes[key].teacherPer = await page.evaluate(`(() => { ${R}
      return { per: Array.from(document.querySelectorAll('.ch-rk-perbox button')).some((b) => __t(b).indexOf('⚙ 기간') >= 0), over: over(),
        rows: document.querySelectorAll('.ch-rk-row').length, tab: __t(document.querySelector('.ch-stu-tabs .primary')),
        bodyHas: document.body.innerText.indexOf('김은후') >= 0, fixed: Array.from(document.querySelectorAll('body > div')).map((d) => d.style.zIndex).join(',') };
    })()`);
    await page.evaluate(() => { const b = document.querySelector('#chRkPerBtn'); if (b) b.click(); });
    await sleep(300);
    await page.evaluate(() => { const r = Array.from(document.querySelectorAll('.ch-rk-row')).find((x) => __t(x).indexOf('김은후') >= 0); if (r) r.click(); });
    await sleep(600);
    report.sizes[key].bankOther = await page.evaluate(`(() => { ${R}
      const ov = __ov();
      return { opened: !!ov && __t(ov).indexOf('달란트 통장') >= 0, add: !!ov && Array.from(ov.querySelectorAll('button')).some((b) => __t(b).indexOf('사용 추가') >= 0), over: over(), rows: document.querySelectorAll('.ch-rk-row').length };
    })()`);
    await shot(page, '1218_83_bank_other');
    await page.evaluate(() => { const o = __ov(); if (!o) return; const b = Array.from(o.querySelectorAll('button')).find((x) => __t(x) === '닫기'); if (b) b.click(); });
    await sleep(400);
    await page.evaluate(() => { const r = Array.from(document.querySelectorAll('.ch-rk-row')).find((x) => __t(x).indexOf('이예승') >= 0); if (r) r.click(); });
    await sleep(600);
    report.sizes[key].bankOwn = await page.evaluate(`(() => { ${R}
      const ov = __ov();
      return { add: !!ov && Array.from(ov.querySelectorAll('button')).some((b) => __t(b).indexOf('사용 추가') >= 0), over: over(), rows: document.querySelectorAll('.ch-rk-row').length };
    })()`);
    await page.evaluate(() => { const o = __ov(); if (!o) return; const b = Array.from(o.querySelectorAll('button')).find((x) => __t(x) === '닫기'); if (b) b.click(); });
    await sleep(300);
    await page.close();

    /* ==================== 행사·주일·매뉴얼·잔상 ==================== */
    page = await open(ADMIN, 1000);
    await goMenu(page, '행사관리');
    report.sizes[key].evbar = await page.evaluate(`(() => { ${R}
      const bar = document.querySelector('.ch-evbar');
      const items = Array.from(bar.children).map(R);
      const btns = Array.from(bar.querySelectorAll('button'));
      return { labels: btns.map(__t), inputW: bar.querySelector('input') ? R(bar.querySelector('input')).w : null,
        sameRow: rowOK(items, 6), overlap: overlaps(items), inside: inside(items), barH: bar ? R(bar).h : null, over: over() };
    })()`);
    await shot(page, '1218_83_events_bar');

    /* 주일 화면: 암송 글꼴·월암송 표기·교사모임 수정 버튼 */
    await goMenu(page, '주일 교회학교');
    await sleep(600);
    report.sizes[key].weekly = await page.evaluate(`(() => { ${R}
      const v = document.querySelector('.ch-wk-verses .ch-wk-v');
      const ff = v ? getComputedStyle(v).fontFamily : '';
      const fonts = Array.from(document.fonts || []).map((f) => f.family);
      const wk = __t(document.body);
      const meetBtns = Array.from(document.querySelectorAll('.ch-wk')).filter((b) => /교사모임/.test(__t(b.querySelector('.ch-wk-t')))).map((b) => Array.from(b.querySelectorAll('button')).map(__t));
      return { font: ff, loaded: fonts.join(','), monthVerse: (wk.match(/🗓 [^ ]+ [^ ]+/) || [''])[0], doubleMonth: wk.indexOf('월 월암송') >= 0, meetBtns, over: over() };
    })()`);
    await shot(page, '1218_83_weekly_verse');

    /* 매뉴얼: 상단 문구 없음 */
    await goMenu(page, '교사 매뉴얼');
    report.sizes[key].manual = await page.evaluate(`(() => { ${R}
      return { intro: !!document.querySelector('.ch-manual-intro'), text: __t(document.body).indexOf('한곳에 모아 둡니다') >= 0, over: over() };
    })()`);
    await shot(page, '1218_83_manual');

    /* 잔상: 부서 빠른 전환 + 남은 팝업 정리 */
    await goMenu(page, '학생관리');
    await page.evaluate(() => { window.scrollTo(0, 600); });
    await sleep(200);
    await page.evaluate(() => { const f = document.createElement('div'); f.className = 'ch-ac-list'; f.textContent = 'x'; document.body.appendChild(f); });
    await goMenu(page, '학생관리');
    report.sizes[key].floats = await page.evaluate(`(() => { ${R}
      return { ac: document.querySelectorAll('.ch-ac-list').length, scrollY: Math.round(window.scrollY) };
    })()`);
    const flick = async () => {
      const bs = await page.evaluate(() => Array.from(document.querySelectorAll('.ch-div button')).map((b) => b.textContent));
      await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-div button')).find((x) => x.textContent.indexOf('유치부') >= 0); if (b) b.click(); });
      await sleep(120);
      await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-div button')).find((x) => x.textContent.indexOf('초등부') >= 0); if (b) b.click(); });
      await sleep(100);
      await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.ch-div button')).find((x) => x.textContent.indexOf('유치부') >= 0); if (b) b.click(); });
      await sleep(700);
      return bs;
    };
    await flick();
    report.sizes[key].flicker = await page.evaluate(`(() => { ${R}
      return { filt: document.querySelectorAll('.ch-stu-filt').length, tabs: document.querySelectorAll('.ch-stu-tabs').length,
        mains: document.querySelectorAll('.ch-stu-filt ~ div').length, ac: document.querySelectorAll('.ch-ac-list').length,
        scrollY: Math.round(window.scrollY), dept: __t(document.querySelector('.ch-div .primary')), over: over() };
    })()`);
    await shot(page, '1218_83_after_dept_flicker');
    await page.close();
  }

  await browser.close();
  srv.close();

  const bad = [];
  Object.keys(report.sizes).forEach((k) => {
    const s = report.sizes[k];
    const overCheck = (label, m) => { if (m && m.over === false) bad.push(k + '/' + label + ' 가로 넘침'); };
    ['roster', 'gradeAll', 'gradeOne', 'calendar', 'calendarJump', 'adminBtns', 'adminTal', 'adminPer', 'teacherRoster', 'teacherSelfForm', 'tchrStat', 'tchrRate', 'tchrWed', 'teacherStu', 'teacherTal', 'teacherPer', 'bankOther', 'bankOwn', 'evbar', 'weekly', 'manual', 'flicker'].forEach((n) => overCheck(n, s[n]));
    const ro = s.roster || {};
    if (ro.labels.join('|') !== '📋 일괄|+ 학생 추가|전체 반' || !ro.sameRow || ro.overlap || !ro.inside) bad.push(k + '/명단 세 컨트롤: ' + JSON.stringify(ro));
    if (ro.pickW == null || ro.pickW > (k === '1280x900' ? 170 : 130)) bad.push(k + '/전체 반 select 폭: ' + ro.pickW);
    if (ro.widths && ro.widths[0] && ro.widths[1] && Math.abs(ro.widths[0] - ro.widths[1]) > 60) bad.push(k + '/버튼 폭 균형: ' + JSON.stringify(ro.widths));
    const ga = s.gradeAll || {}, go = s.gradeOne || {};
    if (!(ga.labels || []).includes('3학년') || !(ga.labels || []).some((x) => x.indexOf('5,6') >= 0)) bad.push(k + '/반별 그래프 전체: ' + JSON.stringify(ga.labels));
    if ((go.labels || []).join('|') !== '3학년') bad.push(k + '/반별 그래프 반 필터: ' + JSON.stringify(go.labels));
    const ca = s.calendar || {};
    if (!ca.cells || ca.cells < 20) bad.push(k + '/개인 달력 칸: ' + JSON.stringify(ca));
    const cj = s.calendarJump || {};
    if (!cj.jump || cj.overlays !== 0) bad.push(k + '/달력 확인 후 이동: ' + JSON.stringify(cj));
    const cdlg = s.calendarDialogs || [];
    if (!cdlg.some((m) => /출석체크로 이동하시겠습니까\?$/.test(m))) bad.push(k + '/달력 확인 창 문구: ' + JSON.stringify(cdlg));
    const ab = s.adminBtns || {};
    if (!ab.bulk || !ab.add) bad.push(k + '/관리자 학생 추가 버튼: ' + JSON.stringify(ab));
    if (!(s.adminTal || {}).setting) bad.push(k + '/관리자 항목 설정: ' + JSON.stringify(s.adminTal));
    if (!(s.adminPer || {}).per) bad.push(k + '/관리자 기간 설정: ' + JSON.stringify(s.adminPer));
    const tr = s.teacherRoster || {};
    if (!tr.self || tr.selfCount !== 1 || tr.add || tr.del) bad.push(k + '/교사 본인만 수정: ' + JSON.stringify(tr));
    if (tr.selfName && tr.selfName.indexOf('위하영') < 0) bad.push(k + '/교사 본인 카드 이름: ' + tr.selfName);
    const tf = s.teacherSelfForm || {};
    if (!tf.form || tf.inputs !== 2 || tf.select) bad.push(k + '/본인 수정 팝업: ' + JSON.stringify(tf));
    const ts = s.tchrStat || {};
    if (!/년 \d분기$/.test(ts.lab || '') || (ts.labTitle || '').indexOf('월') < 0) bad.push(k + '/분기 라벨: ' + JSON.stringify({ lab: ts.lab, title: ts.labTitle }));
    if (!ts.oneRow || ts.overlap || !ts.inside || ts.ctlH > 44) bad.push(k + '/그래프 조작 줄 한 줄: ' + JSON.stringify({ oneRow: ts.oneRow, h: ts.ctlH, overlap: ts.overlap, inside: ts.inside }));
    if (ts.gselLabels.join('|') !== '전체(수요+주일)|수요 교사모임|주일' || !ts.gselRow || ts.gselOverlap || !ts.gselInside) bad.push(k + '/그래프 보기 3개 한 줄: ' + JSON.stringify({ l: ts.gselLabels, row: ts.gselRow, ov: ts.gselOverlap, inside: ts.gselInside }));
    if (ts.gmetLabels.join('|') !== '출석 인원|출석률(%)' || !ts.gmetInside) bad.push(k + '/지표 전환 버튼: ' + JSON.stringify(ts.gmetLabels));
    const tr2 = s.tchrRate || {};
    if (!tr2.hasPct || tr2.active !== '출석률(%)') bad.push(k + '/출석률 그래프: ' + JSON.stringify(tr2));
    if (!tr2.title || tr2.title.indexOf('출석률') < 0) bad.push(k + '/출석률 제목: ' + tr2.title);
    const tw = s.tchrWed || {};
    if (tw.active !== '수요 교사모임') bad.push(k + '/수요 보기 전환: ' + JSON.stringify(tw));
    const tst = s.teacherStu || {};
    if (tst.add || tst.bulk || !tst.pick) bad.push(k + '/교사 학생 추가 차단: ' + JSON.stringify(tst));
    if ((s.teacherTal || {}).setting) bad.push(k + '/교사 항목 설정 노출');
    if ((s.teacherPer || {}).per) bad.push(k + '/교사 기간 설정 노출');
    const bo = s.bankOther || {}, bw = s.bankOwn || {};
    if (!bo.opened || bo.add) bad.push(k + '/다른 반 학생 사용 차감 차단: ' + JSON.stringify(bo));
    if (!bw.add) bad.push(k + '/본인 반 학생 사용 추가: ' + JSON.stringify(bw));
    const ev = s.evbar || {};
    if (ev.labels.join('|') !== '+ 추가|📆 달력' || !ev.sameRow || ev.overlap || !ev.inside || ev.barH > 52) bad.push(k + '/행사 상단 한 줄: ' + JSON.stringify(ev));
    if (ev.inputW == null || ev.inputW < (k === '1280x900' ? 400 : 90)) bad.push(k + '/행사 검색창 폭: ' + ev.inputW);
    const wk = s.weekly || {};
    if (!/NanumSquareRound/.test(wk.font || '')) bad.push(k + '/암송 글꼴: ' + wk.font);
    if (!/^\d+월 암송/.test((wk.monthVerse || '').replace(/^🗓 /, ''))) bad.push(k + '/월암송 표기: ' + wk.monthVerse);
    if (wk.doubleMonth) bad.push(k + '/월 월암송 중복');
    if (!(wk.meetBtns || []).every((arr) => arr.indexOf('수정하기') >= 0)) bad.push(k + '/교사모임 수정 버튼: ' + JSON.stringify(wk.meetBtns));
    const man = s.manual || {};
    if (man.intro || man.text) bad.push(k + '/매뉴얼 상단 문구: ' + JSON.stringify(man));
    const fl = s.flicker || {};
    if (fl.filt > 1 || fl.tabs > 1 || fl.ac !== 0 || fl.scrollY > 40) bad.push(k + '/탭 잔상: ' + JSON.stringify(fl));
  });
  const INTENTIONAL = /^부서 선택 대기$/;
  const realErrors = report.errors.filter((e) => !/Failed to load resource/.test(e.text) && !INTENTIONAL.test(e.text));
  console.log(JSON.stringify({ ok: bad.length === 0 && realErrors.length === 0, bad, consoleErrors: realErrors, consoleErrorsCount: report.errors.length, sizes: Object.keys(report.sizes), shots: report.shots, report: path.join(OUT, 'report_1218_83.json') }, null, 2));
  fs.writeFileSync(path.join(OUT, 'report_1218_83.json'), JSON.stringify({ report, bad, realErrors }, null, 2));
  process.exit(bad.length === 0 && realErrors.length === 0 ? 0 : 1);
})();
