// 1225-202 브라우저 검증 (Chrome 390×844 · 360×640)
//  · 세부 지출 화면의 「항목 이동」 버튼 → 이동 모드(체크박스 카드) → 여러 건 선택 → 대상 항목 select → 확인 팝업 → 이동
//  · 이동 후 목록·항목 잔액·로컬 저장에 반영, 가로 넘침 0, 콘솔 에러 0, 스크린샷 저장
// usage: node test/browser_1225_202.js [rootDir] [outDir]
const fs = require('fs');
const path = require('path');
const http = require('http');
const puppeteer = require('/workspace/uilab/node_modules/puppeteer');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || path.join(__dirname, 'shots_1225_202');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const rel = u === '/' ? '/index.html' : u;
      const file = path.join(root, path.normalize(rel).replace(/^(\.+[\\/\\])+/, ''));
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

const now = new Date();
const YM = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
const PREV_YM = (() => { const d = new Date(now.getFullYear(), now.getMonth() - 1, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })();
const IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const DAY = (d) => YM + '-' + String(d).padStart(2, '0');

const OWNER = {
  key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', uid: 'uido', tid: 'tmx1', scope: 'all',
  permAdmin: true, perms: { elem: 'edit', mid: 'edit', sunday: 'edit', event: 'edit', student: 'edit', teacher: 'edit' }, createdAt: 1
};

const DATA = {
  church_users: { u_owner: OWNER },
  church_classes: {}, church_teachers: {},
  church_stu_elem: {}, church_stu_kinder: {}, church_att_elem: {}, church_att_kinder: {},
  church_tal_elem: {}, church_tal_kinder: {}, church_absn_elem: {}, church_absn_kinder: {},
  church_off_elem: {}, church_off_kinder: {}, church_taluse_elem: {}, church_taluse_kinder: {},
  church_talset_elem: null, church_talset_kinder: null, church_talper_elem: null, church_talper_kinder: null,
  church_teacher_att: {}, church_teacher_absn: {}, church_teacher_off: {}, church_teacher_fellowship: {},
  church_week_elem: {}, church_week_kinder: {}, church_curriculum: {}, church_events: {}, church_evatt: {},
  church_log: {}, church_notice: {}, church_notice_read: {}, church_push_queue: {}, church_manual: {}, church_masters: {},
  church_backup: {}, church_feedback: {}, church_ok: {}, church_pending: {}, church_sharefmt: {}, church_manual_cats: {}, church_record_elem: {}, church_record_kinder: {},
  /* 회계 화면(유초등부) 가짜 데이터: 이번 달 큰 항목 2개(간식비·활동비) + 지난달 항목 1개, 간식비에 세부 지출 3건 */
  church_budget_system: {
    state: {
      activeView: 'manage', selectedDept: '유초등부', selectedYearMonth: YM,
      openCategoryIds: [], currentSubCategoryId: null, editingCategoryId: null, editingExpenseId: null,
      voucher: { bank: '', holder: '', account: '', claimant: '' },
      categories: [
        { id: 1001, name: '간식비', budget: 200000, support: 0, reserve: 0, yearMonth: YM },
        { id: 1002, name: '활동비', budget: 300000, support: 20000, reserve: 0, yearMonth: YM },
        { id: 1003, name: '지난달 항목', budget: 50000, support: 0, reserve: 0, yearMonth: PREV_YM }
      ],
      expenses: [
        { id: 2001, categoryId: 1001, date: DAY(20), desc: '과자 구입', amount: 12000, buyer: '김로운', status: 'pending', receiptImgs: [IMG], receiptImg: IMG },
        { id: 2002, categoryId: 1001, date: DAY(21), desc: '음료 구입', amount: 23000, buyer: '본인', status: 'self', receiptImgs: [], receiptImg: '' },
        { id: 2003, categoryId: 1001, date: DAY(22), desc: '초콜릿', amount: 5000, buyer: '최성영', status: 'done', receiptImgs: [], receiptImg: '' }
      ]
    },
    snapshots: [], changeLog: [], restorePw: null, updatedAt: 1000, clientId: 'test', imageTable: {}
  }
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
  const { srv, port } = await serve(ROOT);
  const base = 'http://127.0.0.1:' + port + '/';
  const CHROME = '/workspace/.cache/puppeteer/chrome/linux-160.0.8195.19/chrome-linux64/chrome';
  process.env.LD_LIBRARY_PATH = '/workspace/.apt/root/usr/lib/x86_64-linux-gnu:/workspace/libdl/root/usr/lib/x86_64-linux-gnu';
  process.env.FONTCONFIG_PATH = process.env.FONTCONFIG_PATH || '/workspace/.apt/root/etc/fonts';
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, protocolTimeout: 180000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none', '--single-process', '--no-zygote'] });
  const bad = [];
  const ck = (name, pass, detail) => { if (!pass) bad.push({ name, detail }); };
  const shots = [];
  const errors = [];

  for (const [w, h] of [[390, 844], [360, 640]]) {
    const key = w + 'x' + h;
    const tag = w;
    const page = await browser.newPage();
    let collecting = false;   /* 첫 로드는 허브(부서 선택 전)라 회계 스크립트가 설계상 '부서 선택 대기'로 멈춘다 — 회계 화면 리로드 뒤부터만 기록한다 */
    page.on('console', (m) => { if (collecting && m.type() === 'error' && m.text().indexOf('Failed to load resource') < 0) errors.push({ size: key, kind: 'console', text: m.text().slice(0, 300) }); });
    page.on('pageerror', (e) => { if (collecting) errors.push({ size: key, kind: 'pageerror', text: String((e && e.message) || e).slice(0, 300) }); });
    page.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(stubPage, DATA);
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await sleep(300);
    await page.evaluate((u) => {
      try { localStorage.clear(); } catch (e) {}
      sessionStorage.setItem('church_fb', JSON.stringify({ id: 't', rt: 'Rt', uid: 'uid', exp: Date.now() + 86400000 }));
      sessionStorage.setItem('church_user', JSON.stringify(u));
      sessionStorage.setItem('church_program_dept', '유초등부');
      sessionStorage.removeItem('church_hub_tab');
      sessionStorage.removeItem('church_div');
    }, OWNER);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    collecting = true;
    await sleep(1500);
    const shot = async (name, opt) => { const p = path.join(OUT, name); await page.screenshot(Object.assign({ path: p }, opt || {})); shots.push(p); return p; };

    /* 1) 회계 → 세부 지출 화면 진입: 항목 이동 버튼 보임 */
    const step1 = await page.evaluate(() => {
      const card = Array.from(document.querySelectorAll('#categoryCardsContainer .category-card')).find((c) => (c.querySelector('.category-name') || {}).textContent === '간식비');
      const btn = card && card.querySelector('.btn-go-detail');
      if (btn) btn.click();
      const b = document.getElementById('btnSubMoveMode');
      const cs = b ? getComputedStyle(b) : null;
      return { hasDetail: !!document.querySelector('#viewDetailInputArea'), btnShown: !!b && cs.display !== 'none', btnText: b ? b.textContent.trim() : '', over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    await sleep(300);
    const step1b = await page.evaluate(() => {
      const b = document.getElementById('btnSubMoveMode');
      return { shown: !!b && getComputedStyle(b).display !== 'none', text: b ? b.textContent.trim() : '', cards: document.querySelectorAll('#subExpenseListContainer .expense-item').length, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' 세부 지출 화면: 항목 이동 버튼 보임', step1b.shown && step1b.text === '항목 이동' && step1b.cards === 3, step1b);
    ck(tag + ' 세부 지출 화면 가로 넘침 없음', step1b.over, null);

    /* 2) 항목 이동 모드 진입 */
    await page.evaluate(() => { document.getElementById('btnSubMoveMode').click(); });
    await sleep(350);
    const step2 = await page.evaluate(() => {
      const bar = document.getElementById('subMoveBar');
      const cards = Array.from(document.querySelectorAll('#subExpenseListContainer .move-item'));
      const sel = document.getElementById('subMoveTarget');
      const r = bar ? bar.getBoundingClientRect() : null;
      return {
        barShown: !!bar && getComputedStyle(bar).display !== 'none',
        cards: cards.length,
        roles: cards.every((c) => c.getAttribute('role') === 'checkbox' && c.querySelector('.sub-move-check')),
        noActionBtns: cards.every((c) => !c.querySelector('button.btn-action-icon') && !c.querySelector('[onclick*="openExpenseGallery"]')),
        options: sel ? Array.from(sel.options).map((o) => o.textContent) : [],
        optionVals: sel ? Array.from(sel.options).map((o) => o.value) : [],
        applyDisabled: document.getElementById('btnApplySubMove').disabled,
        summary: document.getElementById('subMoveSummary').textContent,
        barW: r ? Math.round(r.width) : 0, barH: r ? Math.round(r.height) : 0,
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' 이동 모드: 이동 바 표시 + 카드 3건 체크박스 + 수정/삭제 버튼 없음', step2.barShown && step2.cards === 3 && step2.roles && step2.noActionBtns, step2);
    ck(tag + ' 대상 select: 같은 달 다른 항목만(활동비) · 현재 항목(간식비) 제외', step2.options.length === 1 && step2.options[0].indexOf('활동비') === 0 && step2.options[0].indexOf('잔액 320,000원') >= 0 && step2.optionVals[0] === '1002', step2.options);
    ck(tag + ' 아직 선택 전: 선택 0건·이동 버튼 비활성', step2.summary === '선택 0건 · 0원' && step2.applyDisabled, step2.summary);
    ck(tag + ' 이동 바 가로 넘침 없음', step2.over, null);
    await page.evaluate(() => document.getElementById('subMoveBar').scrollIntoView({ block: 'center' }));
    await sleep(150);
    await shot(`1225_202_1_move_mode_${tag}.png`);

    /* 3) 카드 2건 탭해서 선택 */
    await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('#subExpenseListContainer .move-item'));
      cards[0].click(); cards[1].click();
    });
    await sleep(350);
    const step3 = await page.evaluate(() => ({
      summary: document.getElementById('subMoveSummary').textContent,
      selected: document.querySelectorAll('#subExpenseListContainer .move-item.selected').length,
      applyDisabled: document.getElementById('btnApplySubMove').disabled,
      allBtn: document.getElementById('subMoveSelectAll').textContent,
      over: document.documentElement.scrollWidth <= innerWidth + 1
    }));
    ck(tag + ' 카드 2건 탭 선택: 선택 2건 · 35,000원 · 이동 버튼 활성', step3.summary === '선택 2건 · 35,000원' && step3.selected === 2 && step3.applyDisabled === false, step3);
    ck(tag + ' 선택 상태 가로 넘침 없음', step3.over, null);
    await shot(`1225_202_2_selected_${tag}.png`);

    /* 4) 이동 → 앱 확인 팝업 */
    await page.evaluate(() => document.getElementById('btnApplySubMove').click());
    await sleep(350);
    const step4 = await page.evaluate(() => {
      const ov = document.querySelector('.ch-dialog-ov');
      const btns = ov ? Array.from(ov.querySelectorAll('button')).map((b) => b.textContent.trim()) : [];
      return { shown: !!ov, text: ov ? ov.textContent.replace(/\s+/g, ' ').trim() : '', btns, over: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    ck(tag + ' 이동 확인 팝업: 건수·금액·간식비 → 활동비·영수증 1장 문구', step4.shown && step4.text.indexOf('2건 (35,000원)') >= 0 && step4.text.indexOf("'간식비' → '활동비'") >= 0 && step4.text.indexOf('영수증 1장') >= 0 && step4.btns.indexOf('확인') >= 0, step4);
    ck(tag + ' 확인 팝업 가로 넘침 없음', step4.over, null);
    await shot(`1225_202_3_confirm_${tag}.png`);

    /* 5) 확인 → 이동 완료 */
    await page.evaluate(() => {
      const ov = document.querySelector('.ch-dialog-ov');
      const ok = ov && Array.from(ov.querySelectorAll('button')).find((b) => b.textContent.trim() === '확인');
      if (ok) ok.click();
    });
    await sleep(700);
    const step5 = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('church_budget_system_data_v1') || '{}');
      const ex = saved.expenses || [];
      const cGan = Array.from(document.querySelectorAll('#categoryCardsContainer .category-card')).find((c) => (c.querySelector('.category-name') || {}).textContent === '간식비');
      const cHwal = Array.from(document.querySelectorAll('#categoryCardsContainer .category-card')).find((c) => (c.querySelector('.category-name') || {}).textContent === '활동비');
      const toast = document.getElementById('toast');
      return {
        cats: Object.fromEntries(ex.map((e) => [e.id, e.categoryId])),
        r2001: (ex.find((e) => e.id === 2001) || {}).receiptImgs,
        barShown: getComputedStyle(document.getElementById('subMoveBar')).display !== 'none',
        leftCards: document.querySelectorAll('#subExpenseListContainer .expense-item').length,
        moveItem: document.querySelectorAll('#subExpenseListContainer .move-item').length,
        toast: toast ? toast.textContent.trim() : '',
        ganTxt: cGan ? cGan.textContent.replace(/\s+/g, ' ') : '',
        hwalTxt: cHwal ? cHwal.textContent.replace(/\s+/g, ' ') : '',
        over: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
    ck(tag + ' 이동 결과: 2001·2002만 활동비(1002)로, 2003은 간식비(1001)에 남음', step5.cats['2001'] === 1002 && step5.cats['2002'] === 1002 && step5.cats['2003'] === 1001, step5.cats);
    ck(tag + ' 영수증 배열(receiptImgs)이 지출과 함께 그대로 보존', Array.isArray(step5.r2001) && step5.r2001.length === 1, step5.r2001);
    ck(tag + ' 완료 토스트 표시', step5.toast.indexOf("2건 (35,000원)을 '활동비' 항목으로 이동했습니다.") >= 0, step5.toast);
    ck(tag + ' 이동 뒤 이동 모드 종료·목록 1건으로 감소', step5.barShown === false && step5.leftCards === 1 && step5.moveItem === 0, step5);
    ck(tag + ' 항목 현황 재계산: 간식비 지출 5,000·잔액 195,000 / 활동비 지출 35,000·잔액 285,000',
      step5.ganTxt.indexOf('지출 합계: 5,000원') >= 0 && step5.ganTxt.indexOf('잔액: 195,000원') >= 0 && step5.hwalTxt.indexOf('지출 합계: 35,000원') >= 0 && step5.hwalTxt.indexOf('잔액: 285,000원') >= 0,
      { gan: step5.ganTxt.slice(0, 160), hwal: step5.hwalTxt.slice(0, 160) });
    ck(tag + ' 이동 후 가로 넘침 없음', step5.over, null);
    await page.evaluate(() => document.getElementById('subExpenseListContainer').scrollIntoView({ block: 'start' }));
    await sleep(150);
    await shot(`1225_202_4_after_${tag}.png`);

    await page.close();
  }

  await browser.close();
  srv.close();
  const out = { ok: bad.length === 0, bad, shots, errors };
  console.log(JSON.stringify(out, null, 1));
  process.exit(bad.length === 0 && errors.length === 0 ? 0 : 1);
})();
