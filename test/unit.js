// jsdom 단위 검증: 반 중심 구조(반·교사·학생·회원) + 역할 위계 + 관리자 화면 + 가입 승인 + 주일 회의록
// usage: node test/unit.js [rootDir]
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('/workspace/jstest/node_modules/jsdom');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const results = [];
function ok(name, pass, detail) { results.push({ name, pass: !!pass, detail }); }
const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

/* ---------- 1) 모델(순수) ---------- */
global.window = undefined;
require(path.join(ROOT, 'classes.js'));
const CHM = globalThis.CH;

const TEACHERS = {
  _init: 1,
  te3: { dept: 'elem', grade: '3학년', name: '위하영' },
  te7: { dept: 'elem', grade: '5,6학년(남)', name: '손탁안' },
  tk2: { dept: 'kinder', grade: '보조교사', name: '김로운' },
  tmx1: { dept: 'elem', grade: '교무', name: '최성영' }
};
const STUDENTS = {
  elem: {
    s1: { name: '이예승', grade: '3학년', teacher: '위하영' },
    s2: { name: '김은후', grade: '5,6학년(남)', teacher: '손탁안' },
    s3: { name: '이상한', grade: '졸업', teacher: '없는사람' }
  },
  kinder: { k1: { name: '최그린', grade: '5세반', teacher: '김로운(보조)' } }
};
const USERS = {
  u_owner: { name: '최성영', role: 'admin', dept: '유초등부' },
  u_km: { name: '김지훈', role: 'user', dept: '초등부' },
  u_ly: { name: '김로운', role: 'user', dept: '유치부' }
};

(function modelTests() {
  const plan = CHM.planMigration({ teachers: TEACHERS, users: USERS, students: STUDENTS }, { ownerName: '최성영' });
  ok('모델: 반 3개(초등 2 · 유치 1)', plan.stats.classes === 3 && plan.stats.elem === 2 && plan.stats.kinder === 1, plan.stats);
  ok('모델: 교사 담당 반 연결(te3·te7)', plan.teacherPatch.te3.cids.length === 1 && plan.teacherPatch.te7.cids.length === 1, plan.teacherPatch.te3);
  ok('모델: 직책(교무·보조교사)은 반 없음', plan.teacherPatch.tmx1.cids.length === 0 && plan.teacherPatch.tk2.cids.length === 0, plan.teacherPatch);
  ok('모델: 학생 3명 반 지정(졸업 제외)', Object.keys(plan.studentPatch).length === 3, Object.keys(plan.studentPatch));
  ok('모델: 반 이름은 부서+학년 그대로', plan.classList.map((c) => c.name).indexOf('초등부 3학년') >= 0 && plan.classList.map((c) => c.name).indexOf('유치부 5세반') >= 0, plan.classList.map((c) => c.name));
  ok('모델: 불일치는 합치지 않고 보고', plan.mismatches.some((m) => m.kind === 'student-bad-grade') && plan.mismatches.some((m) => m.kind === 'student-teacher-name'), plan.mismatches.map((m) => m.kind));
  ok('모델: 최성영 admin → owner', plan.rolePlan.u_owner.to === 'owner', plan.rolePlan);
  ok('모델: 일반 회원 → teacher', plan.rolePlan.u_km.to === 'teacher' && plan.rolePlan.u_ly.to === 'teacher', plan.rolePlan);

  const owner = { name: '최성영', role: 'owner' };
  const sub = { key: 'u_sub', name: '김지훈', role: 'subadmin' };
  const teacher = { key: 'u_t', name: '박교사', role: 'teacher' };
  const ownerRec = { name: '최성영', role: 'admin' }; /* 마이그레이션 전 값 */
  ok('역할: 최성영 admin 레코드는 owner로 해석', CHM.cls.roleOf(ownerRec) === 'owner', CHM.cls.roleOf(ownerRec));
  ok('역할: 부관리자 → 오너 계정 수정 불가', CHM.cls.canManageUser(sub, ownerRec) === false && CHM.cls.canSetRole(sub, ownerRec, 'teacher') === false, null);
  ok('역할: 부관리자가 타인을 부관리자로 임명 불가', CHM.cls.canSetRole(sub, teacher, 'subadmin') === false, null);
  ok('역할: 오너만 부관리자 임명 가능', CHM.cls.canSetRole(owner, teacher, 'subadmin') === true, null);
  ok('역할: 오너 계정 강등 불가', CHM.cls.canSetRole(owner, ownerRec, 'teacher') === false && CHM.cls.canSetRole(owner, ownerRec, 'subadmin') === false, null);
  ok('역할: 부관리자는 일반 교사만 관리', CHM.cls.canManageUser(sub, teacher) === true && CHM.cls.canSetRole(sub, teacher, 'viewer') === true, null);
  /* 부관리자 되돌리기: 오너는 부관리자를 교사·보기로 내릴 수 있고, 부관리자는 다른 부관리자를 못 내린다 */
  const subRec = { key: 'u_sub2', name: '김지훈', role: 'subadmin' };
  ok('역할: 오너는 부관리자를 교사·보기로 되돌릴 수 있음', CHM.cls.canSetRole(owner, subRec, 'teacher') === true && CHM.cls.canSetRole(owner, subRec, 'viewer') === true && CHM.cls.canManageUser(owner, subRec) === true, null);
  ok('역할: 부관리자는 다른 부관리자를 되돌릴 수 없음', CHM.cls.canSetRole(sub, subRec, 'teacher') === false && CHM.cls.canManageUser(sub, subRec) === false, null);
  ok('역할: 부관리자도 오너 계정은 건드릴 수 없음(되돌리기 예외 없음)', CHM.cls.canSetRole(sub, ownerRec, 'teacher') === false, null);
  ok('역할: 교사는 관리자 화면 불가', CHM.cls.canAdmin(teacher) === false && CHM.cls.canManageUser(teacher, teacher) === false, null);
})();

/* ---------- 2) 화면(jsdom) ---------- */
const CLASSES = {
  c1: { cid: 'c1', dept: 'elem', name: '초등부 3학년', order: 3, teacherTids: ['te3'] },
  c2: { cid: 'c2', dept: 'elem', name: '초등부 5,6학년(남)', order: 5, teacherTids: ['te7'] },
  c3: { cid: 'c3', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk2'] }
};

function makeDom(opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="authGate" style="display:none"></div><div id="deptLauncher"></div></body></html>',
    { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  /* 날짜 고정: 주일 화면 기본 주(2026-12-14 주간 · 주일 2026-12-20)를 기준으로 쓰인 검증이 날이 바뀌어도 같게 동작하도록
     2026-12-18(금) 12:00 KST 로 창의 시계를 고정한다 */
  /* opts.now 로 창의 고정 시각을 바꿀 수 있다(1226-26: 교사모임 출석 잠금 검증 — 잠금이 풀린 날을 기준으로 하는 기존 테스트는 그 날에 고정) */
  w.eval('(function(){var R=Date,F=' + (opts.now ? new Date(opts.now) : new Date('2026-12-18T12:00:00+09:00')).getTime() + ';function D(){if(!(this instanceof D))return new R(F).toString();var a=[].slice.call(arguments);if(!a.length)return new R(F);return new (Function.prototype.bind.apply(R,[null].concat(a)))();}D.now=function(){return F;};D.parse=R.parse;D.UTC=R.UTC;D.prototype=R.prototype;Object.setPrototypeOf(D,R);Date=D;})();');
  w.__gateMode = 'hub';
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.__scrolls = 0;
  w.scrollTo = function () { w.__scrolls++; };   /* jsdom 은 window.scrollTo 를 구현하지 않는다 */
  w.EventSource = function () { return { addEventListener() {}, close() {} }; };
  w.__alerts = [];
  w.alert = (m) => { w.__alerts.push(String(m)); };
  w.confirm = () => true;
  w.prompt = (msg, def) => (opts.promptValue !== undefined ? opts.promptValue : def);
  w.URL.createObjectURL = () => 'blob:x';
  w.URL.revokeObjectURL = () => {};
  w.FBA = opts.fba || { on: false };
  /* accounting.js 가 정의하는 해시 함수 (앱에서는 index.html 이 먼저 불러온다) */
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.sha256 = function (s) { let h = 0; const t = String(s); for (let i = 0; i < t.length; i++) { h = (h * 31 + t.charCodeAt(i)) | 0; } return (h >>> 0).toString(16); };

  const db = clone(opts.db || {});
  w.__db = db; w.__calls = [];
  function getPath(p) {
    const seg = String(p).split('/').filter(Boolean); let cur = db;
    for (const s of seg) { if (cur == null || typeof cur !== 'object') return null; cur = cur[s]; }
    return cur === undefined ? null : clone(cur);
  }
  function setPath(p, val) {
    const seg = String(p).split('/').filter(Boolean); let cur = db;
    for (let i = 0; i < seg.length - 1; i++) { if (cur[seg[i]] == null || typeof cur[seg[i]] !== 'object') cur[seg[i]] = {}; cur = cur[seg[i]]; }
    if (val === null) delete cur[seg[seg.length - 1]]; else cur[seg[seg.length - 1]] = val;
  }
  w.fetch = function (url, opt) {
    const u = String(url), m = (opt && opt.method) || 'GET';
    if (u.indexOf('firebaseio.com') < 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    const p = u.split('.firebaseio.com/')[1].split('.json')[0].split('?')[0];
    const body = opt && opt.body ? JSON.parse(opt.body) : undefined;
    w.__calls.push({ m, p, body });
    let out = null;
    if (m === 'GET') out = getPath(p);
    else if (m === 'PUT') { setPath(p, body); out = body; }
    else if (m === 'PATCH') {
      const cur = getPath(p) || {};
      let flat = false;
      if (body && typeof body === 'object') {
        Object.keys(body).forEach((k) => {
          if (k.indexOf('/') >= 0) setPath(p + '/' + k, body[k]);
          else { flat = true; if (body[k] === null) delete cur[k]; else cur[k] = body[k]; }
        });
      }
      if (flat) setPath(p, cur);
      out = getPath(p);
    } else if (m === 'DELETE') { setPath(p, null); out = null; }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(out), text: () => Promise.resolve('') });
  };
  ['modal-history.js', 'dialog.js', 'hub-core.js', 'classes.js', 'members.js', 'auth.js', 'students.js', 'teachers.js'].forEach((f) => w.eval(read(f)));
  /* CHDialog 는 확인을 기다리는 팝업이라 테스트에서는 항상 확인(true)을 누른 것으로 본다 (각 테스트가 필요하면 덮어쓴다) */
  try { w.CHDialog = { confirm: () => Promise.resolve(true), alert: () => Promise.resolve(), prompt: (m, d) => Promise.resolve(d), choice: (m, o) => Promise.resolve(o && o[0] ? o[0].value : null) }; } catch (e) {}
  return w;
}

const btn = (root, txt) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.replace(/\s+/g, '').indexOf(txt.replace(/\s+/g, '')) >= 0);
/* 1224-175: 학생관리 하위 세그먼트 버튼(출석체크·출석현황 / 달란트 지급·달란트 현황). 지금 안 보이면 상위 탭(출석·달란트)을 누른 뒤 찾는다 */
const stuTab = (root, label) => {
  let b = btn(root, label);
  if (b) return b;
  const grp = /달란트/.test(label) ? '달란트' : '출석';
  const g = Array.from(root.querySelectorAll('.ch-stu-tabs .ch-btn')).find((x) => (x.querySelector('.tx') || x).textContent.replace(/\s+/g, '') === grp);
  if (g) g.click();
  return btn(root, label);
};
const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');

(async () => {
  const baseDb = () => ({
    church_teachers: clone(TEACHERS),
    church_classes: clone(CLASSES),
    church_stu_elem: clone(STUDENTS.elem),
    church_stu_kinder: clone(STUDENTS.kinder),
    church_users: {
      u_owner: { name: '최성영', role: 'admin', dept: '유초등부', uid: 'uid_owner', perms: { elem: 'edit' } },
      u_km: { name: '김지훈', role: 'user', dept: '초등부', uid: 'uid_km', perms: { elem: 'view', student: 'edit' } },
      u_ly: { name: '김로운', role: 'user', dept: '유치부', uid: 'uid_ly', perms: { elem: 'edit' } }
    },
    church_ok: { uid_owner: 'admin', uid_km: 'member', uid_ly: 'member' },
    church_pending: {},
    church_week_elem: {
      '2026-12-14': { sunday: '2026-12-20', meetWed: '이번 주 교사모임: 기도하고 나눔', meetWedBy: '위하영', updatedAt: 1 }
    },
    church_curriculum: { '2026-12-20': { elem: '새 하늘과 새 땅', no: '51' } },
    church_log: {}
  });

  /* --- 2-1) 관리자 화면(회원·권한): 단계적 저장 --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const sub = { key: 'u_sub', name: '김지훈', role: 'subadmin', dept: '초등부' };
    w.CH.membersView(body, sub);
    await tick(120);
    ok('관리자: 변경 이력 화면 없음', txt(body).indexOf('변경 이력') < 0, txt(body).slice(0, 80));
    ok('관리자: 긴 설명 문단 없음', txt(body).indexOf('표를 옆으로 밀면') < 0 && txt(body).indexOf('수정 권한을 주일') < 0, null);
    ok('관리자: 회원 카드 표시', body.querySelectorAll('.ch-mcard').length === 3, body.querySelectorAll('.ch-mcard').length);
    /* 오너 줄: 부관리자는 손댈 수 없다 */
    const ownerCard = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('최성영') >= 0);
    const ownerChips = Array.from(ownerCard.querySelectorAll('.ch-pchip'));
    ok('관리자: 부관리자는 오너 역할 칩 비활성', ownerChips.filter((b) => b.textContent.indexOf('교사') >= 0 || b.textContent.indexOf('부관리자') >= 0).every((b) => b.disabled), ownerChips.map((b) => txt(b) + ':' + b.disabled));
    ok('관리자: 부관리자는 오너 삭제 불가', Array.from(ownerCard.querySelectorAll('button')).filter((b) => txt(b) === '삭제').every((b) => b.disabled), null);
    /* 일반 교사 역할 변경은 임시 저장 → 저장 버튼을 눌러야 반영 */
    const kmCard = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    const viewerChip = Array.from(kmCard.querySelectorAll('.ch-pchip')).find((b) => txt(b) === '보기');
    viewerChip.click(); await tick(40);
    ok('관리자: 변경 사항 n건 표시(저장 전)', txt(body).indexOf('변경 사항') >= 0 && w.__db.church_users.u_km.role === 'user', txt(body.querySelector('.ch-savebar')));
    ok('관리자: 저장 전에는 DB에 쓰지 않음', !w.__calls.some((c) => c.m === 'PATCH' && c.p === 'church_users/u_km'), w.__calls.filter((c) => c.m !== 'GET').map((c) => c.p));
    btn(body, '저장').click(); await tick(150);
    ok('관리자: 저장 후 역할 반영', w.__db.church_users.u_km.role === 'viewer', w.__db.church_users.u_km.role);
    ok('관리자: 저장 후 변경 사항 사라짐', body.querySelector('.ch-savebar').className.indexOf('on') < 0, body.querySelector('.ch-savebar').className);
  }

  /* --- 2-1b) 탭별 3단 권한(접근불가·보기·수정) 단계적 저장 ---
     (예전에는 「없음/전체」 빠른 버튼 하나로 모든 탭을 숨겼으나, 12/18 3단 권한 개편·12/19 보기 범위 제거로
      탭마다 따로 정하고 scope 를 쓰지 않는 UI가 의도된 현재 동작이다 — 그에 맞춰 검증을 고쳤다) */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(120);
    const km = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    const offBtn = km.querySelector('.ch-permbtn[data-tab="student"][data-level="none"]');
    ok('권한: 탭별 3단 버튼(접근불가·보기·수정) 존재', !!offBtn && txt(offBtn) === '접근불가' && km.querySelectorAll('.ch-permbtn[data-tab]').length === 21, km.querySelectorAll('.ch-permbtn[data-tab]').length);
    offBtn.click(); await tick(40);
    ok('권한: 접근불가 버튼은 임시 저장만', txt(body.querySelector('.ch-savebar')).indexOf('변경 사항') >= 0 && w.__db.church_users.u_km.perms.student === 'edit', w.__db.church_users.u_km.perms);
    btn(body, '저장').click(); await tick(200);
    const p2 = w.__db.church_users.u_km.perms || {};
    ok('권한: 저장 후 학생 탭 숨김(다른 탭은 그대로)', p2.student === 'hide' && p2.elem === 'view', p2);
    ok('권한: scope 값은 더 이상 쓰지 않음', w.__db.church_users.u_km.scope === undefined, w.__db.church_users.u_km.scope);
  }

  /* --- 2-2) 반 관리: 반 개설 + 학생 배정 --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    w.CH.classesView(body, owner);
    await tick(120);
    ok('반 관리: 기존 반 3개 표시', body.querySelectorAll('.ch-cls-card').length === 3, body.querySelectorAll('.ch-cls-card').length);
    ok('반 관리: 반별 학생 수', txt(body).indexOf('학생 1명') >= 0, txt(body).slice(0, 120));
    const addRow = body.querySelector('div');
    const dsel = Array.from(body.querySelectorAll('select')).find((s2) => Array.from(s2.options).some((o) => o.value === 'elem'));
    dsel.value = 'elem';
    const nm = body.querySelector('input[placeholder*="반 이름"]');
    nm.value = '4학년';
    btn(body, '＋ 반 개설').click();
    await tick(150);
    const created = Object.keys(w.__db.church_classes || {}).filter((k) => w.__db.church_classes[k].name === '초등부 4학년');
    ok('반 관리: 새 반 개설', created.length === 1, Object.keys(w.__db.church_classes));
    /* 학생 배정: 3학년 학생을 4학년 반으로 옮긴다 */
    const c1card = Array.from(body.querySelectorAll('.ch-cls-card')).find((c) => txt(c).indexOf('초등부 3학년') >= 0);
    /* 관리자 전용 버튼에 👑 배지가 붙어(12/18) 글자가 '학생 배정👑' 이 된다 */
    Array.from(c1card.querySelectorAll('button')).find((b) => txt(b).indexOf('학생 배정') >= 0).click();
    await tick(60);
    const panel = body.querySelector('.ch-form, div');
    const cb = Array.from(body.querySelectorAll('input[type=checkbox]')).find((x) => txt(x.parentNode).indexOf('이예승') >= 0);
    ok('반 관리: 학생 배정 목록에 학생 표시', !!cb && cb.checked, null);
  }

  /* --- 2-3) 가입 승인: 반 선택 → 교사 연결 --- */
  {
    const db = baseDb();
    db.church_pending = { uid_new: { key: 'u_new', name: '박새로', dept: '초등부', cids: ['c1'], createdAt: 1 } };
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(120);
    ok('승인: 신청 카드 + 담당 반 선택', txt(body).indexOf('가입 승인 대기') >= 0 && body.querySelectorAll('select').length > 0, null);
    btn(body, '승인').click();
    await tick(200);
    const users = w.__db.church_users;
    ok('승인: 계정 생성 + role teacher', users.u_new && users.u_new.role === 'teacher', users.u_new && users.u_new.role);
    const tid = users.u_new && users.u_new.tid;
    ok('승인: 교사(tid) 연결', !!tid && !!w.__db.church_teachers[tid], tid);
    ok('승인: 고른 반으로 교사 담당 반 설정', !!tid && (w.__db.church_teachers[tid].cids || []).indexOf('c1') >= 0, tid && w.__db.church_teachers[tid]);
    ok('승인: 반 teacherTids 에 교사 추가', tid && w.__db.church_classes.c1.teacherTids.indexOf(tid) >= 0, w.__db.church_classes.c1.teacherTids);
    ok('승인: church_ok 등록(member)', w.__db.church_ok.uid_new === 'member', w.__db.church_ok.uid_new);
  }

  /* --- 2-4) 가입 신청서: 담당 반 선택 + pending 에 반 저장 --- */
  {
    const fba = {
      on: true, _u: null,
      signUp: (key, ver, pw) => { fba._u = { uid: 'uid_new', id: key }; return Promise.resolve(fba._u); },
      signIn: () => Promise.resolve(fba._u), save: (t) => { fba._u = t; }, clear: () => {}, remove: () => Promise.resolve(), login: () => Promise.resolve(fba._u)
    };
    const w = makeDom({ db: baseDb(), fba });
    const gate = w.document.getElementById('authGate'); gate.style.display = 'block';
    w.CH.authView('signup');
    await tick(120);
    const selects = Array.from(gate.querySelectorAll('select'));
    const deptSel = selects[0];
    deptSel.value = '초등부';
    if (deptSel.onchange) deptSel.onchange();
    await tick(80);
    const clsSel = Array.from(gate.querySelectorAll('select')).find((s2) => Array.from(s2.options).some((o) => o.textContent.trim() === '3학년'));
    ok('가입: 담당 반 목록이 보임', !!clsSel, Array.from(gate.querySelectorAll('select')).map((s2) => s2.options.length));
    const inputs = Array.from(gate.querySelectorAll('input'));
    const byPh = (t) => inputs.find((i) => (i.placeholder || '').indexOf(t) >= 0);
    byPh('이름 (로그인').value = '박새로';
    byPh('비밀번호 (4자').value = '1234';
    byPh('비밀번호 확인').value = '1234';
    if (clsSel) clsSel.value = 'c1';
    btn(gate, '가입하기').click();
    await tick(200);
    const pend = Object.values(w.__db.church_pending || {})[0] || {};
    ok('가입: 신청에 담당 반(cids) 저장', (pend.cids || []).indexOf('c1') >= 0, pend);
  }

  /* --- 2-5) 교사 계정은 자기 반 학생만 (학생관리) --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit', student: 'edit' } };
    w.__db.church_users.u_t3 = clone(t3);
    w.CH.studentsView(body, t3, 'elem');
    await tick(160);
    ok('교사: 자기 반 학생은 보인다', txt(body).indexOf('이예승') >= 0, txt(body).slice(0, 160));
    ok('교사: 다른 반 학생은 안 보인다', txt(body).indexOf('김은후') < 0, null);
  }

  /* --- 2-5b) 일반 교사: 자기 반 학생 인적사항은 수정 가능·삭제는 관리자만 / 자기 반 출석도 가능 --- */
  {
    /* 1226-28: 출석 날짜 잠금 — 기본 주일(2026-12-20) 당일로 고정 */
    const w = makeDom({ db: baseDb(), now: '2026-12-20T12:00:00+09:00' });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit', student: 'edit' } };
    w.__db.church_users.u_t3 = clone(t3);
    w.CH.studentsView(body, t3, 'elem');
    await tick(160);
    btn(body, '학생 명단').click(); await tick(140);
    const ownCard = Array.from(body.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf('이예승') >= 0);
    const ownBtns = ownCard ? Array.from(ownCard.querySelectorAll('.ch-stu-acts button')) : [];
    ok('교사: 자기 반 학생 카드에 수정 버튼 있음', ownBtns.some((b) => b.title === '수정'), ownBtns.map(txt));
    ok('교사: 자기 반 학생 카드에 장기결석 버튼 있음', ownBtns.some((b) => (b.title || '').indexOf('장기결석') >= 0), ownBtns.map(txt));
    ok('교사: 삭제 버튼은 없음(관리자 전용)', !ownBtns.some((b) => b.title === '삭제'), ownBtns.map(txt));
    ok('교사: 다른 반 학생 카드는 없음', txt(body).indexOf('김은후') < 0, txt(body).slice(0, 120));
    const addB = body.querySelector('#chStuAdd');
    ok('교사: 학생 추가 버튼은 없음(관리자 전용)', !addB, addB && txt(addB));
    ok('교사: 명단 줄에는 반 고르기만 남는다', !body.querySelector('.ch-drow-add') && !!body.querySelector('.ch-drow-roster .ch-stu-pick') && !body.querySelector('#chStuBulk'), !!body.querySelector('.ch-drow-roster'));
    /* 수정 팝업: 반 고르기는 내 반만, 저장하면 그 학생만 바뀌다 */
    Array.from(ownCard.querySelectorAll('button')).find((b) => b.title === '수정').click();
    await tick(160);
    const ovA = w.document.body.lastChild;
    const cselA = ovA.querySelector('select');
    ok('교사 수정 팝업: 반 고르기에 내 반만', !!cselA && Array.from(cselA.options).map((o) => o.textContent.trim()).join(',') === '반 없음,3학년', cselA ? Array.from(cselA.options).map((o) => o.textContent) : null);
    ovA.querySelector('input[type=date]').value = '2016-03-04';
    btn(ovA, '저장').click();
    await tick(260);
    ok('교사: 자기 반 학생 인적사항 저장됨', (w.__db.church_stu_elem.s1 || {}).birth === '2016-03-04', w.__db.church_stu_elem.s1);
    ok('교사: 저장 후 팝업이 닫힌다', !ovA.parentNode, !!ovA.parentNode);
    /* 학생 추가는 관리자만 — 교사에게는 추가 버튼이 없다 */
    ok('교사: 학생 추가 버튼 없음(관리자만)', !body.querySelector('#chStuAdd') && !btn(body, '+ 학생 추가'), null);
    /* 출석은 담당 반 학생에 대해 가능 (학생 줄을 누르면 출석 체크) */
    stuTab(body, '출석체크').click(); await tick(120);
    const attRow = body.querySelector('[data-sid]');
    ok('교사: 자기 반 학생 줄 있음', !!attRow, null);
    if (attRow) { attRow.click(); await tick(180); }
    const wrote = w.__calls.some((c) => (c.m === 'PUT' || c.m === 'PATCH') && c.p.indexOf('church_att_elem') === 0);
    ok('교사: 자기 반 출석 기록 저장됨', wrote, w.__calls.filter((c) => c.m !== 'GET').map((c) => c.p));
  }

  /* --- 2-5c) 관리자: 미가입 교사 배지 --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(120);
    ok('관리자: 교사 명단에 미가입 배지', txt(body).indexOf('교사 명단') >= 0 && txt(body).indexOf('미가입') >= 0, txt(body).slice(-160));
  }

  /* --- 2-5d) 부관리자는 타인을 부관리자로 임명하는 칩이 비활성 --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_sub', name: '김지훈', role: 'subadmin', dept: '초등부' });
    await tick(120);
    const km = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    const chips = Array.from(km.querySelectorAll('.ch-pchip')).filter((b) => txt(b) === '부관리자');
    ok('부관리자: 부관리자 임명 칩 비활성', chips.length === 1 && chips[0].disabled, chips.map((b) => b.disabled));
  }

  /* --- 2-5e) 권한표: 관리자 탭 숨김 / 교사 명단 보기 전용 / 교사 달란트 현황 자기 반만 --- */
  {
    const w = makeDom({ db: baseDb() });
    w.eval(read('hub.js'));
    await tick(120);
    const launcher = w.document.getElementById('deptLauncher');
    w.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_t3', name: '위하영', role: 'teacher', tid: 'te3', scope: 'class', dept: '초등부', perms: { elem: 'edit' } }));
    w.sessionStorage.setItem('church_hub_tab', 'members');
    w.CH.hubView(); await tick(60);
    ok('권한표: teacher 에게 관리자 탭 안 보임', txt(launcher).indexOf('관리자') < 0 && txt(launcher).indexOf('반 관리') < 0, txt(launcher).slice(0, 120));

    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit', teacher: 'edit' } };
    w.CH.teachersView(body, t3, 'elem');
    await tick(160);
    btn(body, '교사 현황').click(); await tick(80);
    ok('권한표: 1226-25 teacher(교사모임 수정 권한)는 교사 명단 추가·수정·삭제까지 부관리자와 동일', !!btn(body, '+ 교사 추가') && Array.from(body.querySelectorAll('.ch-tchr-acts button')).some((b) => txt(b) === '수정') && Array.from(body.querySelectorAll('.ch-tchr-acts button')).some((b) => txt(b) === '삭제'), Array.from(body.querySelectorAll('.ch-tchr-acts button')).map(txt));

    const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
    w.CH.studentsView(body2, t3, 'elem');
    await tick(160);
    stuTab(body2, '달란트 현황').click(); await tick(100);
    const rk = txt(body2);
    ok('권한표: teacher 달란트 현황은 자기 반만(다른 반 학생 없음)', rk.indexOf('김은후') < 0 && body2.innerHTML.indexOf('김은후') < 0, rk.slice(0, 120));

    const body3 = w.document.createElement('div'); w.document.body.appendChild(body3);
    w.CH.studentsView(body3, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(160);
    btn(body3, '학생 명단').click(); await tick(80);
    ok('권한표: owner 는 학생 명단 편집', !!btn(body3, '+ 학생 추가') && body3.querySelectorAll('.ch-stu-acts').length > 0, null);
  }

  /* --- 2-5f) 회의록(교사모임): 로그인한 사람이면 누구나 수정 가능 (1218-83 12번) --- */
  {
    const w = makeDom({ db: baseDb() });
    w.eval(read('grid.js')); w.eval(read('weekly.js'));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const other = { key: 'u_t9', name: '선주향', role: 'teacher', scope: 'class', tid: 'te2', dept: '초등부', perms: { elem: 'edit' } };
    w.CH.weeklyView(body, other, 'elem');
    await tick(220);
    const box = Array.from(body.querySelectorAll('.ch-wk')).find((b) => txt(b).indexOf('수요 교사모임') >= 0);
    const btns = box ? Array.from(box.querySelectorAll('button')).map(txt) : [];
    ok('회의록: 다른 사람이 쓴 글도 로그인한 교사면 수정 버튼이 보인다', !!box && btns.indexOf('수정하기') >= 0, btns);
    /* 주일 수정 권한이 없는 회원이어도 교사모임은 고칠 수 있다 */
    const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
    const viewOnly = { key: 'u_v9', name: '김보기', role: 'teacher', scope: 'class', tid: 'te2', dept: '초등부', perms: { elem: 'view', sunday: 'view' } };
    w.CH.weeklyView(body2, viewOnly, 'elem');
    await tick(220);
    const box2 = Array.from(body2.querySelectorAll('.ch-wk')).find((b) => txt(b).indexOf('주일 교사모임') >= 0);
    ok('회의록: 주일 수정 권한이 없어도 교사모임 수정 버튼이 보인다', !!box2 && Array.from(box2.querySelectorAll('button')).map(txt).indexOf('수정하기') >= 0, box2 ? Array.from(box2.querySelectorAll('button')).map(txt) : null);
    /* 비로그인은 수정 불가 */
    const body3 = w.document.createElement('div'); w.document.body.appendChild(body3);
    w.CH.weeklyView(body3, null, 'elem');
    await tick(220);
    const box3 = Array.from(body3.querySelectorAll('.ch-wk')).find((b) => txt(b).indexOf('주일 교사모임') >= 0);
    ok('회의록: 비로그인은 교사모임 수정 버튼이 없다', !!box3 && Array.from(box3.querySelectorAll('button')).map(txt).indexOf('수정하기') < 0, box3 ? Array.from(box3.querySelectorAll('button')).map(txt) : null);
  }

  /* --- 2-5g) 회의록 편집: 자유 서술 + 항목 추가 + 임시 저장 --- */
  {
    const w = makeDom({ db: baseDb() });
    w.prompt = (m, d) => '나눈 내용';
    w.eval(read('grid.js')); w.eval(read('weekly.js'));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const clerk = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit' } };
    w.CH.weeklyView(body, clerk, 'elem');
    await tick(220);
    const box = Array.from(body.querySelectorAll('.ch-wk')).find((b) => txt(b).indexOf('수요 교사모임') >= 0);
    const eb = box && Array.from(box.querySelectorAll('button')).find((b) => txt(b) === '수정하기');
    ok('회의록: 서기 본인은 수정 버튼 있음', !!eb, box ? Array.from(box.querySelectorAll('button')).map(txt) : null);
    if (eb) { eb.click(); await tick(120); }
    const ed = body.querySelector('[role="textbox"]');
    ok('회의록: 편집칸은 자유 서술(본문 유지)', !!ed && ed.textContent.indexOf('기도하고 나눔') >= 0, ed && ed.textContent.slice(0, 40));
    ok('회의록: 빈 항목 틀을 미리 깔지 않음', !!ed && ed.textContent.indexOf('[나눈 내용]') < 0, null);
    const addBtn = Array.from(body.querySelectorAll('button')).find((b) => txt(b) === '＋ 항목');
    ok('회의록: ＋ 항목 버튼 있음', !!addBtn, null);
    if (addBtn && ed) { addBtn.click(); await tick(60); }
    ok('회의록: 항목 추가가 본문에 들어감', !!ed && ed.innerHTML.indexOf('나눈 내용') >= 0, ed && ed.innerHTML.slice(0, 120));
    ok('회의록: 그 주 공과 참조(접기) 있음', !!body.querySelector('details') && txt(body).indexOf('이번 주 공과 보기') >= 0, null);
    ok('회의록: 지난주 불러오기 버튼', !!Array.from(body.querySelectorAll('button')).find((b) => txt(b) === '지난주 불러오기'), null);
    ok('회의록: 저장 버튼(명시적)', !!Array.from(body.querySelectorAll('button')).find((b) => txt(b) === '저장'), null);
  }

  /* --- 2-6) 주일: 공과표 기본 숨김 · 상단 한 줄 · 회의록 카드 --- */
  {
    const db = baseDb();
    /* 그 날(수요 12/16) 교사 출석체크: 출석 1 · 지각 1 → 회의록 참석자에 자동 반영 */
    db.church_teacher_att = { '2026-12-16': { te3: 'p', te7: 'l', tmx1: 'a' } };
    const w = makeDom({ db });
    w.eval(read('grid.js'));
    w.eval(read('weekly.js'));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '초등부', tid: 'tmx1' };
    w.CH.weeklyView(body, owner, 'elem');
    await tick(220);
    /* ① 기기본 화면에는 담당자표가 아예 없다 */
    ok('주일: 기본 화면에 공과표/담당자표 없음', !body.querySelector('.ch-cur') && !body.querySelector('.ch-curtbl'), body.querySelector('.ch-cur') ? 'ch-cur 있음' : 'ok');
    /* ② 상단 「수정하기」는 이번 주로·주차 줄 맨 오른쪽(같은 줄). 날짜는 위 줄 한 곳에만 */
    const bar = body.querySelector('.ch-wkbar');
    const barBtn = bar ? Array.from(bar.querySelectorAll('button')).find((b) => txt(b).indexOf('수정하기') >= 0) : null;
    ok('주일: 상단 줄에 수정하기 버튼', !!barBtn, bar ? txt(bar) : null);
    const barKids = bar ? Array.from(bar.querySelectorAll('button, input')).map((e) => e.tagName + ':' + (e.value || txt(e))) : [];
    ok('주일: 상단 순서(이번 주로→수정하기, 날짜는 위 줄)', barKids.length === 2 && barKids[0].indexOf('이번 주로') >= 0 && barKids[1].indexOf('수정하기') >= 0, barKids);
    /* 날짜(요일)는 화면에 한 번만 — 중복 날짜 제거 */
    const navRow = body.querySelector('.ch-wknav');
    const navKids = navRow ? Array.from(navRow.querySelectorAll('button, input')).map((e) => e.tagName + ':' + (e.value || txt(e))) : [];
    const navTxt = navRow ? navRow.textContent : '';
    const barTxt = bar ? bar.textContent : '';
    ok('주일: 날짜는 한 곳(위 줄)에만 — 중복 없음', (navTxt.match(/📅/g) || []).length === 1 && barTxt.indexOf('📅') < 0 && navKids.length === 3 && navKids[0].indexOf('이전 주') >= 0 && navKids[1].indexOf('INPUT') === 0 && navKids[2].indexOf('다음 주') >= 0, { navTxt, barTxt, navKids });
    if (barBtn) { barBtn.click(); await tick(150); }
    ok('주일: 수정하기 누르면 공과표 편집 표가 펼쳐진다', !!body.querySelector('.ch-cur .ch-form') && body.querySelectorAll('.ch-cur .ch-form input').length > 3, body.querySelectorAll('.ch-cur .ch-form input').length);
    const cancelBtn = Array.from(body.querySelectorAll('.ch-wkbar button')).find((b) => txt(b) === '취소');
    ok('주일: 편집 중에는 수정완료·취소', !!cancelBtn, Array.from(body.querySelectorAll('.ch-wkbar button')).map(txt));
    if (cancelBtn) { cancelBtn.click(); await tick(120); }
    ok('주일: 취소하면 공과표가 다시 숨는다', !body.querySelector('.ch-cur'), body.querySelector('.ch-cur') ? 'ch-cur 남음' : 'ok');

    /* ③④ 회의록: 불릿·서기 이름 없이 적은 내용 그대로, 누르면 펼침 */
    const meetTxt = () => Array.from(body.querySelectorAll('.ch-wk')).map(txt).join(' | ');
    const meetBox = Array.from(body.querySelectorAll('.ch-wk')).find((b) => txt(b).indexOf('수요 교사모임') >= 0);
    ok('주일: 회의록 카드 있음', !!meetBox, meetBox ? meetBox.innerHTML.slice(0, 400) : txt(body).slice(-120));
    const head = meetBox ? meetBox.querySelector('.ch-wk-t') : null;
    ok('주일: 회의록 카드 제목에 점(·) 없음', !!head && txt(head).indexOf('·') < 0, head ? txt(head) : null);
    const headRow0 = meetBox ? meetBox.querySelector('.ch-meet-hd') : null;
    ok('주일: 회의록 카드(머리·미리보기)에 서기 이름 없음', !!headRow0 && txt(headRow0).indexOf('위하영') < 0, headRow0 ? txt(headRow0).slice(0, 120) : null);
    ok('주일: 회의록 카드에 불릿 점 없음', !!meetBox && txt(meetBox).indexOf('•') < 0, meetBox ? txt(meetBox).slice(0, 120) : null);
    const pv = meetBox ? meetBox.querySelector('.ch-meet-pv') : null;
    ok('주일: 회의록은 적은 내용 그대로 보임', !!pv && txt(pv).indexOf('이번 주 교사모임') >= 0, pv ? txt(pv) : null);
    /* ⑤ 참석자: 그 날 교사 출석체크(출석·지각)에서 자동 */
    const who = meetBox ? meetBox.querySelector('.ch-meet-who') : null;
    ok('주일: 회의록 참석자가 출석체크에서 자동 반영', !!who && txt(who).indexOf('2명') >= 0 && txt(who).indexOf('위하영') >= 0 && txt(who).indexOf('손탁안') >= 0, who ? txt(who) : null);
    ok('주일: 지각 교사도 (지각) 표기 없이 이름만', !!who && txt(who).indexOf('(지각)') < 0, who ? txt(who) : null);
    ok('주일: 결석 표시된 교사는 참석자에 없음', !!who && txt(who).indexOf('최성영') < 0, who ? txt(who) : null);
    const headRow = meetBox ? meetBox.querySelector('.ch-meet-hd') : null;
    const bodyEl = meetBox ? meetBox.querySelector('.ch-meet-body') : null;
    ok('주일: 회의록 본문은 처음엔 숨김', !!bodyEl && /display:\s*none/.test(bodyEl.getAttribute('style') || ''), bodyEl && bodyEl.getAttribute('style'));
    if (headRow) { headRow.click(); await tick(60); }
    ok('주일: 누르면 본문이 펼쳐진다', !!bodyEl && !/display:\s*none/.test(bodyEl.getAttribute('style') || ''), bodyEl && bodyEl.getAttribute('style'));
    ok('주일: 펼치면 미리보기는 접힌다', !!pv && /display:\s*none/.test(pv.getAttribute('style') || ''), pv && pv.getAttribute('style'));
  }

  /* --- 2-6b) 공과표 편집: 표 저장·취소 버튼 + 취소하면 아무것도 쓰지 않는다 --- */
  {
    const w = makeDom({ db: baseDb() });
    w.eval(read('grid.js')); w.eval(read('weekly.js'));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '초등부', tid: 'tmx1' };
    w.CH.weeklyView(body, owner, 'elem');
    await tick(220);
    const eb = Array.from(body.querySelectorAll('.ch-wkbar button')).find((b) => txt(b).indexOf('수정하기') >= 0);
    eb.click(); await tick(200);
    const curBtns = Array.from(body.querySelectorAll('.ch-cur .ch-form button')).map(txt);
    ok('공과표: 편집 표에 저장·취소 버튼', curBtns.indexOf('저장') >= 0 && curBtns.indexOf('취소') >= 0, curBtns);
    ok('공과표: 편집 표는 연도·행 추가 포함', curBtns.some((t) => t.indexOf('줄 추가') >= 0) && !!body.querySelector('.ch-cur .ch-form input[type=number]'), curBtns);
    const writes0 = w.__calls.filter((c) => c.m !== 'GET').length;
    const cn = Array.from(body.querySelectorAll('.ch-cur .ch-form button')).find((b) => txt(b) === '취소');
    cn.click(); await tick(200);
    ok('공과표: 취소하면 DB에 쓰지 않고 닫힌다', w.__calls.filter((c) => c.m !== 'GET').length === writes0 && !body.querySelector('.ch-cur'), body ? 'ok' : null);
    ok('공과표: 편집을 닫으면 상단에 다시 수정하기', !!Array.from(body.querySelectorAll('.ch-wkbar button')).find((b) => txt(b).indexOf('수정하기') >= 0), Array.from(body.querySelectorAll('.ch-wkbar button')).map(txt));
  }

  /* --- 2-6c) 주일: 수정 중 좌우 스와이프로 주가 넘어가지 않는다 (공과표를 옆으로 밀어도 수정 유지) --- */
  {
    const w = makeDom({ db: baseDb() });
    w.eval(read('grid.js'));
    w.eval(read('weekly.js'));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '초등부', tid: 'tmx1' };
    w.CH.weeklyView(body, owner, 'elem');
    await tick(220);
    const view = body.querySelector('.ch-wk-grid').parentNode;
    const weekTxt = () => txt(body.querySelector('.ch-wkdate'));
    /* jsdom 에는 TouchEvent 가 없어 touches/changedTouches 를 직접 붙인다 */
    const swipe = (target, x1, x2) => {
      const ts = new w.Event('touchstart', { bubbles: true });
      const te = new w.Event('touchend', { bubbles: true });
      Object.defineProperty(ts, 'touches', { value: [{ clientX: x1, clientY: 400 }] });
      Object.defineProperty(te, 'changedTouches', { value: [{ clientX: x2, clientY: 400 }] });
      target.dispatchEvent(ts); target.dispatchEvent(te);
    };
    /* ① 표 위에서 시작한 터치는 넘기지 않는다 (표 가로 스크롤을 방해하지 않게) */
    const probe = w.document.createElement('div');
    probe.className = 'ch-cur';
    probe.innerHTML = '<table><tbody><tr><td id="swprobe">표 칸</td></tr></tbody></table>';
    view.appendChild(probe);
    const w0 = weekTxt();
    swipe(w.document.getElementById('swprobe'), 300, 100); await tick(120);
    ok('주일: 표(.ch-cur·table) 위 스와이프는 주를 넘기지 않는다', weekTxt() === w0, [w0, weekTxt()]);
    ok('주일: 표 위 스와이프 뒤에도 화면 그대로', !!body.querySelector('#swprobe'), null);
    /* ② 수정 중이 아닐 때 보통 화면 스와이프는 그대로 주 이동 */
    swipe(view, 300, 100); await tick(150);
    ok('주일: 수정 중이 아닐 때 좌우 스와이프는 다음 주로 이동', weekTxt() !== w0, [w0, weekTxt()]);
    /* ③ 수정 중에는 화면 어디를 밀어도 주가 넘어가지 않고 편집이 유지된다 */
    const eb = Array.from(body.querySelectorAll('.ch-wkbar button')).find((b) => txt(b).indexOf('수정하기') >= 0);
    if (eb) { eb.click(); await tick(220); }
    const wkE = weekTxt();
    swipe(view, 300, 100); await tick(150);
    ok('주일: 수정 중 스와이프는 주를 넘기지 않는다', weekTxt() === wkE, [wkE, weekTxt()]);
    ok('주일: 수정 중 스와이프해도 공과표 편집·수정완료 상태 유지', !!body.querySelector('.ch-cur .ch-form') && !!Array.from(body.querySelectorAll('.ch-wkbar button')).find((b) => txt(b) === '취소'), Array.from(body.querySelectorAll('.ch-wkbar button')).map(txt));
    /* ④ 수정 중 공과표(가로 스크롤 표) 위에서 시작한 스와이프도 마찬가지 */
    const cell = body.querySelector('.ch-cur .ch-form input');
    if (cell) { swipe(cell, 300, 100); await tick(120); }
    ok('주일: 수정 중 표·입력칸 위 스와이프도 편집을 취소시키지 않는다', weekTxt() === wkE && !!body.querySelector('.ch-cur .ch-form') && !!Array.from(body.querySelectorAll('.ch-wkbar button')).find((b) => txt(b) === '취소'), null);
  }

  /* --- 2-7) 고유번호(tid·cid)는 화면에 보이지 않는다 --- */
  {
    const w = makeDom({ db: baseDb() });
    w.eval(read('grid.js'));
    w.eval(read('weekly.js'));
    const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit', teacher: 'edit' } };
    const b1 = w.document.createElement('div'); w.document.body.appendChild(b1);
    w.CH.teachersView(b1, t3, 'elem');
    await tick(200);
    btn(b1, '교사 현황').click(); await tick(120);
    const tTxt = txt(b1);
    ok('고유번호: 교사 카드에 tid(te3·tk2) 없음', tTxt.indexOf('te3') < 0 && tTxt.indexOf('tk2') < 0 && tTxt.indexOf('tmx1') < 0, tTxt.slice(0, 200));
    ok('고유번호: 교사 이름은 그대로 보임', tTxt.indexOf('위하영') >= 0, tTxt.slice(0, 120));
    const b2 = w.document.createElement('div'); w.document.body.appendChild(b2);
    w.CH.membersView(b2, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(200);
    const mTxt = txt(b2);
    ok('고유번호: 관리자 화면에 tid 없음', mTxt.indexOf('te3') < 0 && mTxt.indexOf('tk2') < 0, mTxt.slice(0, 200));
    const b3 = w.document.createElement('div'); w.document.body.appendChild(b3);
    w.CH.classesView(b3, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(200);
    const cTxt = txt(b3);
    ok('고유번호: 반 관리에 cid·tid 없음', cTxt.indexOf('c1') < 0 && cTxt.indexOf('te3') < 0, cTxt.slice(0, 160));
  }

  /* --- 2-8) 탭별 3단 권한(접근불가·보기·수정) + 관리자 소속 변경 --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(120);
    const km = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    const rows = Array.from(km.querySelectorAll('.ch-permrow'));
    ok('3단권한: 탭 7줄(주일·행사·학생·교사모임·교사 매뉴얼·회계유초·회계중고)', rows.length === 7 && rows.some((r) => txt(r.querySelector('.ch-permtab')) === '교사 매뉴얼'), rows.map((r) => txt(r.querySelector('.ch-permtab'))));
    ok('3단권한: 줄마다 접근불가·보기·수정 3버튼', rows.every((r) => Array.from(r.querySelectorAll('button')).map(txt).join(',') === '접근불가,보기,수정'), rows[0] ? Array.from(rows[0].querySelectorAll('button')).map(txt) : null);
    /* 다시 그려지므로 카드·줄을 매번 새로 찾는다 */
    const rowOf = (label) => {
      const card = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
      return Array.from(card.querySelectorAll('.ch-permrow')).find((r) => txt(r.querySelector('.ch-permtab')) === label);
    };
    const clickLv = async (label, lv) => { Array.from(rowOf(label).querySelectorAll('button')).find((b) => txt(b) === lv).click(); await tick(60); };
    const lvOf = (label) => { const b = Array.from(rowOf(label).querySelectorAll('button')).find((x) => x.className.indexOf(' on') >= 0); return b ? txt(b) : ''; };
    ok('3단권한: 처음에는 지금 단계가 켜져 있음(주일=접근불가)', lvOf('주일') === '접근불가', lvOf('주일'));
    await clickLv('주일', '보기');
    ok('3단권한: 고른 단계가 바로 표시(보기)', lvOf('주일') === '보기', rowOf('주일').innerHTML.slice(0, 120));
    ok('3단권한: 저장 전에는 DB에 안 씀', w.__db.church_users.u_km.perms.sunday === undefined, JSON.stringify(w.__db.church_users.u_km.perms));
    await clickLv('회계(유초)', '접근불가');
    await clickLv('교사모임', '수정');
    ok('3단권한: 변경 사항 3건 표시', txt(body.querySelector('.ch-savebar')).indexOf('3건') >= 0, txt(body.querySelector('.ch-savebar')));
    btn(body, '저장').click(); await tick(250);
    const pp = w.__db.church_users.u_km.perms || {};
    ok('3단권한: 저장 후 주일 보기=view', pp.sunday === 'view', JSON.stringify(pp));
    ok('3단권한: 저장 후 회계 접근불가=none', pp.elem === 'none', JSON.stringify(pp));
    ok('3단권한: 저장 후 교사모임 수정=edit', pp.teacher === 'edit', JSON.stringify(pp));

    /* 소속 변경: 같은 카드의 소속 셀렉트 → 일괄 저장에 포함 */
    const km2 = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    const dsel2 = km2.querySelector('.ch-mdept-sel');
    ok('소속: 카드에 소속 셀렉트', !!dsel2 && dsel2.value === '초등부', dsel2 && dsel2.value);
    dsel2.value = '유치부'; dsel2.onchange(); await tick(60);
    ok('소속: 변경 사항 표시(저장 전)', txt(body.querySelector('.ch-savebar')).indexOf('1건') >= 0 && w.__db.church_users.u_km.dept === '초등부', w.__db.church_users.u_km.dept);
    btn(body, '저장').click(); await tick(250);
    ok('소속: 저장 후 DB 반영', w.__db.church_users.u_km.dept === '유치부', w.__db.church_users.u_km.dept);
  }

  /* --- 2-8b) 오너 계정은 부관리자가 소속·권한을 못 바꾼다 --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_sub', name: '김지훈', role: 'subadmin', dept: '초등부' });
    await tick(120);
    const owner = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('최성영') >= 0);
    const ds = owner.querySelector('.ch-mdept-sel');
    ok('소속: 부관리자는 오너 소속 비활성', !!ds && ds.disabled, ds ? ds.disabled : null);
    const rows = Array.from(owner.querySelectorAll('.ch-permrow button'));
    ok('3단권한: 부관리자는 오너 탭 권한 비활성', rows.length > 0 && rows.every((b) => b.disabled), rows.length);
  }

  /* --- 2-9) 날짜 줄(전 탭 공통): 요일 표시 + 가운데 대칭 구조 --- */
  {
    const w = makeDom({ db: baseDb() });
    ok('날짜: dateText 요일 포함 (수)', w.CH.dateText('2026-12-16') === '12월 16일(수)', w.CH.dateText('2026-12-16'));
    ok('날짜: dateText 요일 포함 (일)', w.CH.dateText('2026-12-20') === '12월 20일(일)', w.CH.dateText('2026-12-20'));
    const row = w.CH.dateRow({ value: '2026-12-20', onPrev() {}, onNext() {}, onPick() {}, left: w.document.createElement('button'), right: w.document.createElement('select') });
    ok('날짜: 좌·가운데·우 3칸 구조', row.className === 'ch-drow' && row.children.length === 3 && row.children[1].className.indexOf('ch-drow-mid') >= 0, row.className);
    ok('날짜: 가운데 글자에 요일', txt(row.querySelector('.ch-drow-lab')).indexOf('(일)') >= 0, txt(row.querySelector('.ch-drow-lab')));
    ok('날짜: 날짜 고르는 input 있음', !!row.querySelector('input[type=date]'), null);

    /* 학생관리 출석체크: 기능 줄 = [이번 주로][◀ 날짜(일) ▶][반 고르기] */
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(200);
    const drow = body.querySelector('.ch-drow');
    ok('학생 출석체크: 기능 줄에 날짜(요일) 가운데', !!drow && txt(drow.querySelector('.ch-drow-lab')).indexOf('(일)') >= 0, drow ? txt(drow.querySelector('.ch-drow-lab')) : null);
    ok('학생 출석체크: 왼쪽 이번 주로 버튼', !!drow && txt(drow.querySelector('.ch-drow-l')).indexOf('이번 주로') >= 0, drow ? txt(drow.querySelector('.ch-drow-l')) : null);
    const pick = drow && drow.querySelector('.ch-drow-r select');
    ok('반 고르기: 기능 줄 오른쪽 끝에 셀렉트', !!pick, pick ? pick.className : null);
    ok('반 고르기: 반 목록은 학년만(부서 이름 없이)', !!pick && Array.from(pick.options).some((o) => o.textContent.trim() === '3학년') && !Array.from(pick.options).some((o) => /초등부|유치부/.test(o.textContent)), pick ? Array.from(pick.options).map((o) => o.textContent) : null);
    ok('생일 배너: 상단 요약 박스 없음', body.querySelectorAll('.ch-stu-brief').length === 0 && txt(body).indexOf('3주 이상 결석') < 0, txt(body).slice(0, 100));
    /* 날짜 ▶ 누르면 다음 주 */
    const before = txt(drow.querySelector('.ch-drow-lab'));
    drow.querySelector('.ch-drow-next').click(); await tick(120);
    ok('날짜: ▶ 누르면 다음 주로 이동', txt(body.querySelector('.ch-drow-lab')) !== before, txt(body.querySelector('.ch-drow-lab')));
  }

  /* --- 2-10) 이번 주 생일은 이름 옆 🎂 / 반 선택 시 출석률·그래프 연동 --- */
  {
    const db = baseDb();
    /* 이번 주(월~일) 안에 생일이 있는 학생 */
    const d = new Date(), mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    const md = ('0' + (mon.getMonth() + 1)).slice(-2) + '-' + ('0' + mon.getDate()).slice(-2);
    db.church_stu_elem = clone(db.church_stu_elem);
    db.church_stu_elem.sb = { name: '생일학생', grade: '3학년', cid: 'c1', birth: '2016-' + md };
    db.church_att_elem = { '2026-12-06': { s1: true, sb: true }, '2026-12-13': { s1: true, sb: true } };
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(220);
    const attNames = Array.from(body.querySelectorAll('.ch-att-info')).map(txt).join(' | ');
    ok('생일: 이름 옆 🎂 배지', body.querySelectorAll('.ch-att-info .ch-bday').length === 1, attNames.slice(0, 160));
    ok('생일: 이번 주 생일 학생에게만', attNames.indexOf('생일학생🎂') >= 0, attNames.slice(0, 160));

    /* 출석현황: 반을 고르면 출석률 수치와 그래프가 그 반만으로 다시 계산 */
    stuTab(body, '출석현황').click(); await tick(160);
    const rateAll = (txt(body).match(/출석률 (\d+)%/) || [])[1];
    ok('출석현황: 전체 출석률 계산', rateAll != null, txt(body).slice(0, 160));
    const pick2 = body.querySelector('.ch-drow-r select');
    pick2.value = 'c:c1'; pick2.onchange(); await tick(180);
    const rateOne = (txt(body).match(/출석률 (\d+)%/) || [])[1];
    ok('출석현황: 반 선택 시 출석률 다시 계산', rateAll !== rateOne && rateOne === '100', rateAll + ' → ' + rateOne);
    ok('출석현황: 그래프도 고른 반 학생만', txt(body).indexOf('학생 2명') >= 0 && txt(body).indexOf('김은후') < 0, txt(body).slice(0, 200));
  }

  /* --- 2-11) 회계 콘솔 오류: 상태 변수는 부서 가드보다 먼저 초기화된다 --- */
  {
    const src = read('accounting.js');
    const decl = src.indexOf('remoteLoaded = false, saveFailed = false');
    const guard = src.indexOf("throw new Error('부서 선택 대기')");
    ok('회계: remoteLoaded·saveFailed 선언이 가드보다 먼저', decl > 0 && guard > 0 && decl < guard, decl + ' < ' + guard);
    ok('회계: 예전 늦은 선언(let remoteLoaded / let saveFailed)이 남아있지 않음', !/let remoteLoaded = false/.test(src) && !/let saveFailed = false/.test(src), null);
    ok('회계: 부가 기능은 회계 화면에서만', read('accounting-extras.js').indexOf('if (!window.__acctOn) return;') >= 0 && read('session.js').indexOf('window.__acctOn = true') >= 0, null);
  }

  /* ================= 9건 일괄 개선 검증 (2026-12-17) ================= */

  /* --- 9-1) 반 담당 교사 변경: 빠진 교사가 반에서 사라지고, 옛 grade 글자로 되살아나지 않는다 --- */
  {
    const db = baseDb();
    db.church_teachers = clone(TEACHERS);
    db.church_teachers.tk1 = { dept: 'kinder', grade: '5세반', name: '정행아' };   /* 예전 데이터: grade 글자만 */
    db.church_classes = clone(CLASSES);
    db.church_classes.c3 = { cid: 'c3', dept: 'kinder', name: '유치부 5세반', order: 5, teacherTids: ['tk1'] };
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.classesView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(160);
    const card = Array.from(body.querySelectorAll('.ch-cls-card')).find((c) => txt(c).indexOf('유치부 5세반') >= 0);
    ok('담당교사: 반 카드에 기존 담당 표시', !!card && txt(card).indexOf('정행아') >= 0, card ? txt(card).slice(0, 80) : null);
    Array.from(card.querySelectorAll('button')).find((b) => txt(b).indexOf('담당 교사') >= 0).click();
    await tick(80);
    const cb = Array.from(body.querySelectorAll('input[type=checkbox]')).find((x) => txt(x.parentNode).indexOf('정행아') >= 0);
    ok('담당교사: 기존 교사가 체크되어 있음', !!cb && cb.checked, null);
    cb.checked = false;
    btn(body, '저장').click();
    await tick(260);
    const t1 = w.__db.church_teachers.tk1 || {};
    ok('담당교사: 교사 담당 반에서 빠짐(cids + cidsSet)', t1.cidsSet === true && !(t1.cids || []).length, t1);
    ok('담당교사: 반 teacherTids 에서도 빠짐', !(w.__db.church_classes.c3.teacherTids || []).includes('tk1'), w.__db.church_classes.c3.teacherTids);
    const ts = w.CH.normTeachers(w.__db.church_teachers), cs = w.CH.cls.norm(w.__db.church_classes);
    ok('담당교사: 옛 grade(5세반)로 되살아나지 않음', w.CH.cls.teacherCids(cs, ts.tk1).length === 0, w.CH.cls.teacherCids(cs, ts.tk1));
    ok('담당교사: 반 담당 교사 목록이 비었다', w.CH.cls.teacherNames(cs, ts, 'c3').length === 0, w.CH.cls.teacherNames(cs, ts, 'c3'));
  }

  /* --- 9-1b) 교사 현황에서 담당 반을 빼면 그 반에서도 빠진다 --- */
  {
    const db = baseDb();
    db.church_teachers = clone(TEACHERS);
    db.church_teachers.te3 = { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1'] };
    db.church_classes = clone(CLASSES);
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.teachersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, '');
    await tick(220);
    btn(body, '교사 현황').click(); await tick(180);
    const card = Array.from(body.querySelectorAll('.ch-tchr-item')).find((c) => txt(c).indexOf('위하영') >= 0);
    Array.from(card.querySelectorAll('button')).find((b) => txt(b).indexOf('수정') >= 0).click();
    await tick(120);
    const cb = Array.from(body.querySelectorAll('.ch-form input[type=checkbox]')).find((x) => txt(x.parentNode).indexOf('3학년') >= 0);
    ok('교사현황: 담당 반 체크가 현재 담당으로 표시', !!cb && cb.checked, null);
    if (cb) cb.checked = false;
    btn(body, '저장').click(); await tick(320);
    ok('교사현황: 담당 반을 비우면 cidsSet 기록', (w.__db.church_teachers.te3 || {}).cidsSet === true, w.__db.church_teachers.te3);
    ok('교사현황: 반 teacherTids 에서 교사 제거', !(w.__db.church_classes.c1.teacherTids || []).includes('te3'), w.__db.church_classes.c1.teacherTids);
    const ts2 = w.CH.normTeachers(w.__db.church_teachers), cs2 = w.CH.cls.norm(w.__db.church_classes);
    ok('교사현황: 옛 grade(3학년)로도 되살아나지 않음', w.CH.cls.teacherCids(cs2, ts2.te3).length === 0, w.CH.cls.teacherCids(cs2, ts2.te3));
    /* 담당을 바꾼 교사만 손대고, 다른 반의 예전 담당(tk2 — grade '보조교사'로는 반을 못 찾음)은 건드리지 않는다 */
    ok('교사현황: 관계없는 반의 예전 담당 교사는 그대로', (w.__db.church_classes.c3.teacherTids || []).indexOf('tk2') >= 0, w.__db.church_classes.c3.teacherTids);
  }

  /* --- 9-3) 부서를 전환해도 보던 세부탭 유지 --- */
  {
    const w = makeDom({ db: baseDb() });
    w.eval(read('modules.js'));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.sessionStorage.setItem('church_div', 'elem');
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    w.CH.moduleView(body, 'student', owner);
    await tick(220);
    const activeTab = () => txt(body.querySelector('.ch-stu-tabs .ch-btn.primary')) + ' / ' + txt(body.querySelector('.ch-stu-subtabs .ch-btn.primary'));
    ok('부서전환: 처음엔 출석체크 탭', activeTab().indexOf('출석체크') >= 0, activeTab());
    stuTab(body, '달란트 현황').click(); await tick(200);
    ok('부서전환: 세부탭을 부서 공통 키로 기억(church_stu_tab)', w.sessionStorage.getItem('church_stu_tab') === 'rank' && !w.sessionStorage.getItem('church_stu_tab_elem'), w.sessionStorage.getItem('church_stu_tab'));
    const divBtns = () => Array.from(body.querySelectorAll('.ch-div button'));
    divBtns().find((b) => txt(b).indexOf('유치부') >= 0).click(); await tick(220);
    ok('부서전환: 유치부로 바꿔도 보던 세부탭(달란트 현황) 그대로', activeTab().indexOf('달란트 현황') >= 0, activeTab());
    divBtns().find((b) => txt(b).indexOf('초등부') >= 0).click(); await tick(240);
    ok('부서전환: 유치부↔초등부를 오가도 보던 세부탭 유지', activeTab().indexOf('달란트 현황') >= 0, activeTab());

    /* 교사 출석체크도 보던 세부탭을 기억한다 */
    const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
    w.sessionStorage.setItem('church_tchr_tab_v2', 'roster');
    w.CH.teachersView(body2, owner, ''); await tick(220);
    const tActive = txt(body2.querySelector('.ch-tchr-tabs .ch-btn.primary'));
    ok('부서전환: 교사관리도 보던 세부탭(교사 현황) 유지', tActive.indexOf('교사 현황') >= 0, tActive);
  }

  /* --- 9-3b) 오너는 부관리자를 교사·보기로 되돌릴 수 있다 (부관리자는 못 내린다) --- */
  {
    const db = baseDb();
    db.church_users.u_km.role = 'subadmin';
    db.church_users.u_km.scope = 'all';
    db.church_ok.uid_km = 'admin';
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const card = (name) => Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf(name) >= 0);
    const roleChips = (c) => Array.from(c.querySelectorAll('.ch-pchip')).filter((b) => !b.classList.contains('ch-permbtn') && ['부관리자', '교사', '보기'].indexOf(txt(b)) >= 0);
    w.CH.membersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(120);
    const km = card('김지훈');
    const chips = roleChips(km);
    ok('부관리자 되돌리기: 오너 화면에 부관리자 줄 역할 칩 3개가 보임', chips.length === 3 && chips.every((b) => b.parentNode.style.display !== 'none'), chips.map((b) => txt(b) + ':hidden=' + (b.parentNode.style.display === 'none')));
    const tChip = chips.find((b) => txt(b) === '교사');
    ok('부관리자 되돌리기: 교사 칩 활성(오너)', !!tChip && !tChip.disabled, tChip && tChip.disabled);
    ok('부관리자 되돌리기: 오너 줄 역할 칩은 숨김', roleChips(card('최성영')).every((b) => b.parentNode.style.display === 'none'), null);
    if (tChip) { tChip.click(); await tick(80); }
    ok('부관리자 되돌리기: 저장 전 변경 사항 표시', txt(body.querySelector('.ch-savebar')).indexOf('변경 사항') >= 0 && w.__db.church_users.u_km.role === 'subadmin', txt(body.querySelector('.ch-savebar')));
    btn(body, '저장').click(); await tick(260);
    ok('부관리자 되돌리기: 저장 후 역할 teacher', w.__db.church_users.u_km.role === 'teacher', w.__db.church_users.u_km.role);
    ok('부관리자 되돌리기: 교사 역할은 접근 허용 등급 member', w.CH.cls.okValue({ role: 'teacher' }) === 'member' && w.CH.cls.okValue({ role: 'subadmin' }) === 'admin', w.CH.cls.okValue({ role: 'teacher' }));
    const km2 = card('김지훈');
    ok('부관리자 되돌리기: 화면도 일반 교사로 바뀜(탭 권한 다시 보임)', txt(km2).indexOf('부관리자 · 관리자 탭') < 0 && km2.querySelector('.ch-permrows').style.display !== 'none', txt(km2).slice(0, 60));

    /* 같은 자리에서 부관리자로 임명도 다시 된다(오너만) */
    const subChip = roleChips(km2).find((b) => txt(b) === '부관리자');
    ok('부관리자 되돌리기: 오너는 다시 부관리자로 임명 가능', !!subChip && !subChip.disabled, subChip && subChip.disabled);

    /* 부관리자는 다른 부관리자를 되돌릴 수 없다 */
    const db2 = baseDb();
    db2.church_users.u_km.role = 'subadmin'; db2.church_ok.uid_km = 'admin';
    db2.church_users.u_ly.role = 'subadmin'; db2.church_ok.uid_ly = 'admin';
    const w2 = makeDom({ db: db2 });
    const body2 = w2.document.createElement('div'); w2.document.body.appendChild(body2);
    w2.CH.membersView(body2, { key: 'u_km', name: '김지훈', role: 'subadmin', dept: '초등부' });
    await tick(120);
    const ly = Array.from(body2.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김로운') >= 0);
    const lyChips = roleChips(ly);
    ok('부관리자 되돌리기: 부관리자는 다른 부관리자 칩 비활성', lyChips.length === 3 && lyChips.every((b) => b.disabled), lyChips.map((b) => txt(b) + ':' + b.disabled));
    ok('부관리자 되돌리기: 위계 보호 유지(부관리자→오너 삭제 불가)', Array.from(body2.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('최성영') >= 0).querySelector('button.danger').disabled, null);
  }

  /* --- 9-4) 전체 출석 버튼 + 미입력 반 표시 --- */
  {
    const db = baseDb();
    db.church_att_elem = {};
    const w = makeDom({ db, now: '2026-12-20T12:00:00+09:00' });   /* 1226-28: 출석 날짜 잠금 — 기본 주일 당일 */
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(200);
    stuTab(body, '출석현황').click(); await tick(200);
    ok('미입력 반: 출석현황 상단에 미입력 반 표시', txt(body).indexOf('출석 입력') >= 0 && txt(body).indexOf('미입력 2반') >= 0, txt(body).slice(0, 200));
    const missHd = body.querySelector('.ch-miss-hd');
    ok('미입력 반: 카드 기본 접힘(▾) — 안내·반 버튼이 숨겨짐', !!missHd && txt(missHd).indexOf('▾') >= 0 && body.querySelectorAll('.ch-miss-card .ch-btn.sm:not(.ch-miss-tg)').length === 0, missHd && txt(missHd));
    const missTg = body.querySelector('.ch-miss-tg');
    ok('미입력 반: 헤더에 펼치기 토글 버튼(▾)', !!missTg && txt(missTg) === '▾', missTg && txt(missTg));
    if (missTg) { missTg.click(); await tick(200); }
    ok('미입력 반: 펼치면 ▴ 로 바뀌고 안내 문구 표시', (() => { const h = body.querySelector('.ch-miss-hd'), t = body.querySelector('.ch-miss-tg'); return !!h && !!t && txt(t) === '▴' && txt(body).indexOf('아직 입력되지 않은 반') >= 0; })(), txt(body).slice(0, 240));
    const missBtn = Array.from(body.querySelectorAll('button')).find((b) => txt(b).indexOf('3학년') >= 0 && txt(b).indexOf('명') >= 0);
    ok('미입력 반: 반 이름 버튼으로 바로 갈 수 있음', !!missBtn, null);
    if (missBtn) { missBtn.click(); await tick(220); }
    ok('미입력 반: 누르면 그 반 출석체크로 이동', w.sessionStorage.getItem('church_stu_tab') === 'att' && txt(body).indexOf('3학년') >= 0, null);
    /* 전체 반으로 되돌려 모든 학생 표시 */
    const selAll = body.querySelector('.ch-drow-r select');
    if (selAll) { selAll.value = ''; selAll.onchange(); await tick(220); }
    const allBtn = Array.from(body.querySelectorAll('button')).find((b) => txt(b).indexOf('전체 출석') >= 0);
    ok('전체 출석: 버튼 있음', !!allBtn, null);
    if (allBtn) { allBtn.click(); await tick(300); }
    const wkKey = Object.keys(w.__db.church_att_elem || {})[0];
    ok('전체 출석: 보이는 학생 모두 출석 저장', !!wkKey && Object.keys(w.__db.church_att_elem[wkKey]).length >= 3, wkKey && Object.keys(w.__db.church_att_elem[wkKey]));
    ok('전체 출석: 달란트 출석도 함께', !!wkKey && !!w.__db.church_tal_elem && !!w.__db.church_tal_elem[wkKey], w.__db.church_tal_elem && Object.keys(w.__db.church_tal_elem));
    stuTab(body, '출석현황').click(); await tick(200);
    ok('전체 출석: 끝나면 미입력 반 없음', txt(body).indexOf('모든 반의 출석이 입력되었습니다') >= 0, txt(body).slice(0, 160));
  }

  /* --- 9-5) 달란트 사용(차감)과 잔액 통장 --- */
  {
    const db = baseDb();
    db.church_users.u_owner.talentGrades = ['*'];   /* 관리자도 달란트 권한(학년/전체)을 받아야 수정한다 */
    db.church_tal_elem = { '2026-12-13': { s1: { att: 1, verse: 2 } } };
    db.church_taluse_elem = { s1: { u1: { d: '2026-12-01', n: '달란트 시장', v: 2, by: '최성영', at: 1 } } };
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(220);
    stuTab(body, '달란트 현황').click(); await tick(220);
    const rkTxt = txt(body);
    ok('달란트 잔액: 목록에 적립·사용·잔액', rkTxt.indexOf('적립 3 · 사용 2 · 잔액 1개') >= 0, rkTxt.slice(0, 300));
    ok('달란트 잔액: 요약에도 사용·잔액', rkTxt.indexOf('사용 2 · 남은 잔액 1개') >= 0, null);
    const row = Array.from(body.querySelectorAll('.ch-rk-row')).find((r2) => txt(r2).indexOf('이예승') >= 0);
    row.click(); await tick(160);
    const ov = w.document.body.lastChild;
    ok('달란트 통장: 상세 팝업에 총 적립/사용/잔액', txt(ov).indexOf('달란트 통장') >= 0 && txt(ov).indexOf('총 적립') >= 0 && txt(ov).indexOf('달란트 시장') >= 0, txt(ov).slice(0, 200));
    const addBtn = Array.from(ov.querySelectorAll('button')).find((b) => txt(b).indexOf('사용 추가') >= 0);
    ok('달란트 통장: 사용 추가 버튼(권한자)', !!addBtn, null);
    if (addBtn) { addBtn.click(); await tick(80); }
    const vIn = ov.querySelector('input[placeholder="개수"]');
    const nIn = ov.querySelector('input[placeholder="사용처 (예: 달란트 시장)"]');
    if (vIn && nIn) { vIn.value = '1'; nIn.value = '여름 시장'; btn(ov, '저장').click(); await tick(260); }
    const recs2 = w.__db.church_taluse_elem.s1 || {};
    ok('달란트 통장: 사용 내역 저장', Object.keys(recs2).length === 2 && Object.values(recs2).some((r2) => r2.v === 1 && r2.n === '여름 시장'), recs2);
    ok('달란트 통장: 저장 후 잔액 다시 계산', txt(ov).indexOf('사용') >= 0 && (txt(ov).match(/잔액/) || []).length > 0, txt(ov).slice(0, 160));
  }

  /* --- 9-6) 공지 ‘확인했어요’ 읽음 체크 + 확인 명단 --- */
  {
    const db = baseDb();
    db.church_notice = { all: { id: 'n1', title: '12월 20일 안내', body: '예배 시간이 바뀝니다.', target: 'all', updatedAt: 1 } };
    const w = makeDom({ db });
    w.eval(read('notice.js'));
    const u = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    w.CH.noticeCheck(u); await tick(160);
    const ov = w.document.getElementById('chNoticeOverlay');
    ok('공지: 팝업에 ✅ 확인했어요 버튼', !!ov && txt(ov).indexOf('확인했어요') >= 0, ov ? txt(ov).slice(0, 120) : null);
    const okb = ov && Array.from(ov.querySelectorAll('button')).find((b) => txt(b).indexOf('확인했어요') >= 0);
    if (okb) { okb.click(); await tick(220); }
    const rec = (w.__db.church_notice_read || {}).u_owner || {};
    ok('공지: 확인 기록이 저장됨(church_notice_read.ids)', !!rec.ids && !!rec.ids.n1 && rec.name === '최성영', rec);
    ok('공지: 확인 후 팝업 닫힘', !w.document.getElementById('chNoticeOverlay'), null);
    const wrap = w.document.createElement('div'); w.document.body.appendChild(wrap);
    w.CH.noticeAdminBar(wrap, u); await tick(60);
    const admBtn = Array.from(wrap.querySelectorAll('button')).find((b) => txt(b).indexOf('전체공지') >= 0);
    if (admBtn) { admBtn.click(); await tick(300); }
    const adm = w.document.querySelector('.ch-notice-admin-card');
    ok('공지 관리: 확인한 교사 수·명단 표시', !!adm && txt(adm).indexOf('확인한 교사 1명') >= 0 && txt(adm).indexOf('최성영') >= 0, adm ? txt(adm).slice(0, 200) : null);
  }

  /* --- 9-7) 학생 개인: 연도별 누적 이력 --- */
  {
    const db = baseDb();
    db.church_att_elem = { '2025-12-07': { s1: true }, '2026-12-06': { s1: true, s2: true } };
    db.church_tal_elem = { '2025-12-07': { s1: { att: 1 } } };
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(220);
    stuTab(body, '출석현황').click(); await tick(220);
    const tr = Array.from(body.querySelectorAll('.ch-stu-stat tr.row-link')).find((x) => txt(x).indexOf('이예승') >= 0);
    ok('학생 이력: 명단에서 이름을 눌러 개인 창 열기', !!tr, null);
    if (tr) { tr.click(); await tick(200); }
    const ov = w.document.body.lastChild;
    const t2 = txt(ov);
    ok('학생 이력: 연도별 누적 이력 표', t2.indexOf('연도별 누적 이력') >= 0 && t2.indexOf('2025년') >= 0 && t2.indexOf('2026년') >= 0, t2.slice(0, 260));
    ok('학생 이력: 해마다 출석률과 달란트', /2025년 ?1\/1회/.test(t2.replace(/\s+/g, ' ')) && t2.indexOf('적립') >= 0, t2.slice(0, 260));
  }

  /* --- 9-8) 삭제는 관리자만 + 본인 비밀번호 확인 --- */
  {
    const db = baseDb();
    const w = makeDom({ db });
    w.__db.church_users.u_owner.salt = 'salt1';
    w.__db.church_users.u_owner.hash = w.sha256('salt1' + '1234');
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    w.CH.teachersView(body, owner, '');
    await tick(200);
    btn(body, '교사 현황').click(); await tick(160);
    const tCard = Array.from(body.querySelectorAll('.ch-tchr-item')).find((c) => txt(c).indexOf('위하영') >= 0);
    Array.from(tCard.querySelectorAll('button')).find((b) => txt(b).indexOf('삭제') >= 0).click();
    await tick(120);
    const pwOv = w.document.getElementById('chPwOverlay');
    ok('삭제: 단순 확인창이 아니라 비밀번호 입력창', !!pwOv && !!pwOv.querySelector('input[type=password]'), !!pwOv);
    if (pwOv) {
      pwOv.querySelector('input[type=password]').value = '9999';
      btn(pwOv, '확인하고').click(); await tick(220);
      ok('삭제: 틀린 비밀번호면 지워지지 않음', !!w.__db.church_teachers.te3, Object.keys(w.__db.church_teachers));
      ok('삭제: 틀린 비밀번호 안내', txt(pwOv).indexOf('올바르지 않습니다') >= 0, txt(pwOv));
      pwOv.querySelector('input[type=password]').value = '1234';
      btn(pwOv, '확인하고').click(); await tick(300);
    }
    ok('삭제: 비밀번호가 맞으면 교사 삭제', !w.__db.church_teachers.te3, Object.keys(w.__db.church_teachers));

    /* 학생 삭제도 같다 */
    const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
    w.CH.studentsView(body2, owner, 'elem'); await tick(220);
    btn(body2, '학생 명단').click(); await tick(180);
    const sCard = Array.from(body2.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf('이예승') >= 0);
    Array.from(sCard.querySelectorAll('button')).find((b) => txt(b).indexOf('🗑') >= 0).click();
    await tick(120);
    const pwOv2 = w.document.getElementById('chPwOverlay');
    ok('학생 삭제: 비밀번호 입력창', !!pwOv2 && !!pwOv2.querySelector('input[type=password]'), !!pwOv2);
    if (pwOv2) {
      pwOv2.querySelector('input[type=password]').value = '1234';
      btn(pwOv2, '확인하고').click(); await tick(300);
    }
    ok('학생 삭제: 비밀번호가 맞으면 삭제', !w.__db.church_stu_elem.s1, Object.keys(w.__db.church_stu_elem));

    /* 수정 권한이 없는 보기 전용 교사는 삭제 버튼 자체가 없다 */
    const body3 = w.document.createElement('div'); w.document.body.appendChild(body3);
    w.CH.teachersView(body3, { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te7', dept: '초등부', perms: { teacher: 'view' } }, '');
    await tick(220);
    btn(body3, '교사 현황').click(); await tick(160);
    const delBtns = Array.from(body3.querySelectorAll('.ch-tchr-acts button')).filter((b) => txt(b) === '삭제');
    ok('삭제: 보기 전용(수정 권한 없음)에게는 교사 삭제 버튼 없음', delBtns.length === 0 && !btn(body3, '+ 교사 추가'), delBtns.length);
  }

  /* --- 9-9) 내 반 먼저 보기 (개인 설정) --- */
  {
    const db = baseDb();
    const w = makeDom({ db });
    const u = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    w.CH.accountView(u); await tick(140);
    const cb = w.document.getElementById('chMyFirst');
    ok('내 정보: 내 반 먼저 보기 스위치 있음', !!cb && cb.checked === false, !!cb);
    if (cb) { cb.checked = true; cb.onchange(); await tick(220); }
    ok('내 정보: 스위치 저장(church_users/<key>/myFirst)', w.__db.church_users.u_owner.myFirst === true, w.__db.church_users.u_owner);

    const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', myFirst: true, perms: { elem: 'edit', student: 'edit' } };
    w.__db.church_users.u_t3 = clone(t3);
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, clone(t3), 'elem'); await tick(240);
    const sel = body.querySelector('.ch-drow-r select');
    ok('내 반 먼저: 자기 반이 기본으로 골라짐', !!sel && sel.value === 'c:c1', sel ? sel.value : null);
    ok('내 반 먼저: 다른 반 학생은 안 보임', txt(body).indexOf('김은후') < 0, txt(body).slice(0, 160));
    if (sel) { sel.value = ''; sel.onchange(); await tick(200); }
    const sel2 = body.querySelector('.ch-drow-r select');
    ok('내 반 먼저: 「전체 반」으로 언제든 전환', !!sel2 && sel2.value === '' && txt(sel2.options[0]).indexOf('전체 반') >= 0, sel2 ? sel2.value : null);
  }


  /* --- 10-1) 반 이름: 화면에서는 학년만 (부서 탭이 이미 있으므로) --- */
  {
    ok('반 이름: 화면 표시는 학년만', CHM.cls.shortName({ name: '초등부 3학년' }) === '3학년' && CHM.cls.shortName({ name: '유치부 5세반' }) === '5세반', [CHM.cls.shortName({ name: '초등부 3학년' }), CHM.cls.shortName({ name: '유치부 5세반' })]);
    ok('반 이름: 저장된 이름은 그대로', CHM.cls.list(CHM.cls.norm(CLASSES), 'elem').map((c) => c.name).join(',') === '초등부 3학년,초등부 5,6학년(남)', CHM.cls.list(CHM.cls.norm(CLASSES), 'elem').map((c) => c.name));
    ok('반 이름: 부서가 없는 이름은 그대로', CHM.cls.shortLabel('햇살반') === '햇살반' && CHM.cls.shortLabel('') === '', null);

    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(200);
    /* 출석체크·달란트 지급 탭의 반 고르기 */
    const pick = body.querySelector('.ch-drow-r select');
    ok('반 이름: 출석체크 반 고르기에 부서 이름 없음', !!pick && !Array.from(pick.options).some((o) => /초등부|유치부/.test(o.textContent)), pick ? Array.from(pick.options).map((o) => o.textContent) : null);
    stuTab(body, '달란트 지급').click(); await tick(200);
    const pick2 = body.querySelector('.ch-drow-r select');
    ok('반 이름: 달란트 지급 반 고르기에도 부서 이름 없음', !!pick2 && !Array.from(pick2.options).some((o) => /초등부|유치부/.test(o.textContent)) && Array.from(pick2.options).some((o) => o.textContent.trim() === '3학년'), pick2 ? Array.from(pick2.options).map((o) => o.textContent) : null);
    /* 학생 명단의 반 머리글도 학년만 */
    btn(body, '학생 명단').click(); await tick(160);
    ok('반 이름: 학생 명단 반 머리글도 학년만', txt(body).indexOf('🏫 3학년') >= 0 && txt(body).indexOf('🏫 초등부') < 0, txt(body).slice(0, 200));
    /* 반 관리(두 부서를 함께 보는 화면)는 부서까지 그대로 */
    const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
    w.CH.classesView(body2, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(160);
    ok('반 이름: 반 관리 화면은 부서까지 그대로', txt(body2).indexOf('초등부 3학년') >= 0 && txt(body2).indexOf('유치부 5세반') >= 0, txt(body2).slice(0, 160));
  }

  /* --- 10-2) 학생 명단 「수정」 → 팝업(모달) 수정 화면 --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(200);
    btn(body, '학생 명단').click(); await tick(160);
    const item = Array.from(body.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf('이예승') >= 0);
    ok('수정 팝업: 명단 안에는 인라인 수정 폼이 없음', body.querySelectorAll('.ch-form').length === 0, body.querySelectorAll('.ch-form').length);
    Array.from(item.querySelectorAll('button')).find((b) => b.title === '수정').click();
    await tick(120);
    const ov = w.document.body.lastChild;
    ok('수정 팝업: 누르면 팝업이 뜬다', !!ov && ov !== body && ov.style.position === 'fixed' && ov.style.zIndex === '100001', ov ? ov.style.zIndex : null);
    ok('수정 팝업: 팝업 안에 수정 화면', txt(ov).indexOf('학생 수정') >= 0 && ov.querySelectorAll('.ch-form').length === 1, txt(ov).slice(0, 60));
    ok('수정 팝업: 명단 화면은 그대로(폼이 끼어들지 않음)', body.querySelectorAll('.ch-form').length === 0, body.querySelectorAll('.ch-form').length);
    const fld = (ph) => Array.from(ov.querySelectorAll('input,textarea,select')).find((i) => (i.placeholder || '').indexOf(ph) >= 0);
    const nameIn = Array.from(ov.querySelectorAll('input')).find((i) => i.value === '이예승');
    const birthIn = ov.querySelector('input[type=date]');
    const inputs = Array.from(ov.querySelectorAll('input[type=tel]'));
    ok('수정 팝업: 기존 값이 채워짐(이름·생일 미설정·부/모 칸)', !!nameIn && !!birthIn && inputs.length === 3 && birthIn.value === '', nameIn && nameIn.value, birthIn && birthIn.value);
    const csel = ov.querySelector('select');
    ok('수정 팝업: 반 고르기는 학년만', !!csel && Array.from(csel.options).some((o) => o.textContent.trim() === '3학년'), csel ? Array.from(csel.options).map((o) => o.textContent) : null);
    /* 취소 → 저장하지 않고 닫힌다 */
    btn(ov, '취소').click(); await tick(80);
    ok('수정 팝업: 취소하면 닫히고 저장 안 함', !ov.parentNode && !w.__calls.some((c) => c.m === 'PUT' && c.p.indexOf('church_stu_elem') === 0), w.__calls.filter((c) => c.m !== 'GET').map((c) => c.p));
    /* 다시 열어 고치고 저장 → DB 반영 + 팝업 닫힘 */
    Array.from(item.querySelectorAll('button')).find((b) => b.title === '수정').click();
    await tick(120);
    const ov2 = w.document.body.lastChild;
    const nameIn2 = Array.from(ov2.querySelectorAll('input')).find((i) => i.value === '이예승');
    nameIn2.value = '이예승';
    ov2.querySelector('input[type=date]').value = '2016-03-04';
    const tel2 = Array.from(ov2.querySelectorAll('input[type=tel]'));
    tel2[1].value = '010-1111-2222'; tel2[2].value = '010-3333-4444';
    ov2.querySelector('select').value = 'c1';
    btn(ov2, '저장').click();
    await tick(220);
    const saved = w.__db.church_stu_elem.s1 || {};
    ok('수정 팝업: 저장하면 DB 반영(생일·부/모 연락처)', saved.birth === '2016-03-04' && saved.fphone === '010-1111-2222' && saved.mphone === '010-3333-4444' && saved.cid === 'c1', saved);
    ok('수정 팝업: 저장하면 팝업이 닫힌다', !ov2.parentNode, !!ov2.parentNode);
    ok('수정 팝업: 저장 후 명단에 반영', txt(body).indexOf('010-1111-2222') >= 0, txt(body).slice(0, 120));
    /* 추가 버튼도 같은 팝업 */
    btn(body, '+ 학생 추가').click(); await tick(120);
    const ov3 = w.document.body.lastChild;
    ok('수정 팝업: 「+ 학생 추가」도 팝업으로', !!ov3 && ov3.style.position === 'fixed' && txt(ov3).indexOf('학생 추가') >= 0, ov3 ? txt(ov3).slice(0, 40) : null);
  }

  /* --- 10-3) 화면 맨 위로 버튼 --- */
  {
    const html = read('index.html');
    ok('맨 위로: index.html 에 버튼이 있음', /id="toTopBtn"/.test(html) && /scrolltop\.js\?v=/.test(html), null);
    const css = read('hub.css');
    const cssRule = (css.match(/\.ch-to-top \{[^}]*\}/) || [''])[0];
    ok('맨 위로: 기본은 숨김(투명·클릭 불가) + 고정 위치', /position: *fixed/.test(cssRule) && /opacity: *0/.test(cssRule) && /pointer-events: *none/.test(cssRule), cssRule.slice(0, 80));
    ok('맨 위로: 팝업(100001+)보다 낮은 z-index', /z-index: *100000/.test(cssRule), cssRule.slice(0, 200));

    const w = makeDom({ db: baseDb() });
    const btnEl = w.document.createElement('button'); btnEl.id = 'toTopBtn'; btnEl.className = 'ch-to-top';
    w.document.body.appendChild(btnEl);
    const dl = w.document.createElement('div'); dl.id = 'deptLauncher';
    Object.defineProperty(dl, 'scrollTop', { value: 0, writable: true });
    w.document.body.appendChild(dl);
    w.__scrolled = [];
    dl.scrollTo = function (o) { w.__scrolled.push(o); dl.scrollTop = 0; };
    w.eval(read('scrolltop.js'));
    ok('맨 위로: 처음에는 숨김', btnEl.classList.contains('on') === false, btnEl.className);
    dl.scrollTop = 600;
    dl.dispatchEvent(new w.Event('scroll'));
    ok('맨 위로: 스크롤을 내리면 나타남', btnEl.classList.contains('on') === true, btnEl.className);
    btnEl.click();
    ok('맨 위로: 누르면 부드럽게 맨 위로', w.__scrolled.length === 1 && w.__scrolled[0].top === 0 && w.__scrolled[0].behavior === 'smooth', w.__scrolled);
    dl.scrollTop = 0;
    dl.dispatchEvent(new w.Event('scroll'));
    ok('맨 위로: 맨 위에 오면 다시 숨김', btnEl.classList.contains('on') === false, btnEl.className);
    /* 회계 화면처럼 창이 스크롤되는 경우 */
    w.pageYOffset = 900;
    w.dispatchEvent(new w.Event('scroll'));
    ok('맨 위로: 창 스크롤에서도 나타남', btnEl.classList.contains('on') === true, btnEl.className);
  }

  /* --- 11) 1218 권한 정책: 관리자(오너·부관리자) 전체 수정 · 본인 탭/반/달란트 권한 설정 · 반 권한↔달란트 연동 --- */
  {
    /* 11-1) 오너: 담당 반은 있지만 달란트 학년 권한은 없음 → 달란트 지급 표 전체 수정 가능 (예전엔 전부 잠김) */
    const db = baseDb();
    db.church_users.u_owner.tid = 'tmx1';
    db.church_teachers.tmx1 = { dept: 'elem', grade: '교무', name: '최성영', cids: ['c1'], cidsSet: true };
    delete db.church_users.u_owner.talentGrades;
    db.church_tal_elem = {}; db.church_talset_elem = null;
    const w = makeDom({ db, now: '2026-12-20T12:00:00+09:00' });   /* 1226-28: 달란트 날짜 잠금 — 기본 주일 당일 */
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', scope: 'all', perms: { elem: 'edit', student: 'edit' } }, 'elem');
    await tick(220);
    stuTab(body, '달란트 지급').click(); await tick(200);
    const rows = Array.from(body.querySelectorAll('tr[data-sid]'));
    ok('권한1218: 오너는 달란트 학년 권한 없이도 전 학생 수정(잠금 0)', rows.length >= 3 && rows.every((r) => r.className.indexOf('tal-lock') < 0), rows.map((r) => r.getAttribute('data-sid') + ':' + r.className));
    const cells = Array.from(body.querySelectorAll('tr[data-sid="s1"] button.aw'));
    ok('권한1218: 오너 달란트 칸 버튼 활성', cells.length > 0 && cells.every((b) => !b.disabled), cells.map((b) => b.disabled));
    const before = JSON.stringify(w.__db.church_tal_elem || {});
    cells[1].click(); await tick(160);
    ok('권한1218: 오너가 실제로 달란트 지급 저장', JSON.stringify(w.__db.church_tal_elem || {}) !== before, w.__db.church_tal_elem);
  }
  {
    /* 11-2) 부관리자도 전체 수정 */
    const db = baseDb();
    db.church_users.u_km.role = 'subadmin';
    db.church_ok.uid_km = 'admin';
    db.church_tal_elem = {}; db.church_talset_elem = null;
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_km', name: '김지훈', role: 'subadmin', dept: '초등부', scope: 'all', perms: { elem: 'edit' } }, 'elem');
    await tick(220);
    stuTab(body, '달란트 지급').click(); await tick(200);
    const rows = Array.from(body.querySelectorAll('tr[data-sid]'));
    ok('권한1218: 부관리자도 전 학생 달란트 수정', rows.length >= 3 && rows.every((r) => r.className.indexOf('tal-lock') < 0), rows.map((r) => r.getAttribute('data-sid') + ':' + r.className));
  }
  {
    /* 11-3) 일반 교사: 담당 반을 두 개 받으면 두 반 모두 수정 (반 권한 → 달란트 권한 연동) */
    const db = baseDb();
    db.church_teachers.te3 = { dept: 'elem', grade: '3학년', name: '위하영', cids: ['c1', 'c2'], cidsSet: true };
    db.church_tal_elem = {}; db.church_talset_elem = null;
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit', student: 'edit' } };
    w.__db.church_users.u_t3 = clone(t3);
    w.CH.studentsView(body, t3, 'elem');
    await tick(220);
    stuTab(body, '달란트 지급').click(); await tick(200);
    const rowOf = (id) => body.querySelector('tr[data-sid="' + id + '"]');
    ok('권한1218: 교사는 받은 반(2개) 학생 모두 달란트 수정', !!rowOf('s1') && !!rowOf('s2') && rowOf('s1').className.indexOf('tal-lock') < 0 && rowOf('s2').className.indexOf('tal-lock') < 0, [rowOf('s1') && rowOf('s1').className, rowOf('s2') && rowOf('s2').className]);
    ok('권한1218: 담당 아닌 학생(졸업)은 목록에서도 빠짐', !rowOf('s3'), rowOf('s3') && rowOf('s3').className);
  }
  {
    /* 11-4) 일반 교사: 반은 없지만 달란트 학년 권한('5,6학년(남)')만 받음 → 그 학년만 수정 */
    const db = baseDb();
    db.church_tal_elem = {}; db.church_talset_elem = null;
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const t9 = { key: 'u_t9', name: '박교사', role: 'teacher', scope: 'class', dept: '초등부', talentGrades: ['5,6학년(남)'], perms: { elem: 'edit', student: 'edit' } };
    w.__db.church_users.u_t9 = clone(t9);
    w.CH.studentsView(body, t9, 'elem');
    await tick(220);
    stuTab(body, '달란트 지급').click(); await tick(200);
    const rowOf = (id) => body.querySelector('tr[data-sid="' + id + '"]');
    ok('권한1218: 달란트 학년 권한만 받은 교사도 그 학년은 수정', !!rowOf('s2') && rowOf('s2').className.indexOf('tal-lock') < 0, rowOf('s2') && rowOf('s2').className);
    ok('권한1218: 권한 없는 학년은 잠금 유지', !!rowOf('s1') && rowOf('s1').className.indexOf('tal-lock') >= 0, rowOf('s1') && rowOf('s1').className);
  }
  {
    /* 11-5) 부관리자 본인 줄: 탭 권한·담당 반·달란트 학년을 스스로 정하고 저장 */
    const db = baseDb();
    db.church_users.u_km.role = 'subadmin';
    db.church_ok.uid_km = 'admin';
    db.church_users.u_km.tid = '';
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const me = { key: 'u_km', name: '김지훈', role: 'subadmin', dept: '초등부', perms: { elem: 'edit' } };
    w.__db.church_users.u_km = clone(me);
    w.CH.membersView(body, me);
    await tick(160);
    const card = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    const permBtns = Array.from(card.querySelectorAll('.ch-permbtn'));
    ok('권한1218: 부관리자 본인 줄 탭 권한 21칸 활성', permBtns.length === 21 && permBtns.every((b) => !b.disabled), permBtns.length + ':' + permBtns.filter((b) => b.disabled).length);
    ok('권한1218: 달란트 학년 칩은 담당 반 기준으로 통일되어 없음', !Array.from(card.querySelectorAll('button')).find((b) => b.title === '모든 학년의 달란트를 지급·수정'), null);
    const scopeOn = Array.from(card.querySelectorAll('.ch-pchip')).filter((b) => ['전체', '내 반만', '없음'].indexOf(txt(b)) >= 0 && (b.title || '') === '');
    ok('권한1218: 관리자 줄에는 전체/내 반만/없음 토글이 없음', scopeOn.length === 0, scopeOn.map(txt));
    /* 학생 탭을 「보기」로 바꾸고 저장 */
    const viewBtn = card.querySelector('.ch-permbtn[data-tab="student"][data-level="view"]');
    viewBtn.click(); await tick(60);
    ok('권한1218: 저장 전 변경 사항 표시', txt(body.querySelector('.ch-savebar')).indexOf('변경 사항') >= 0, txt(body.querySelector('.ch-savebar')));
    btn(body, '저장').click(); await tick(260);
    const rec = w.__db.church_users.u_km;
    ok('권한1218: 부관리자 본인 탭 권한 저장', (rec.perms || {}).student === 'view', rec.perms);
    ok('권한1218: 관리자 탭 권한을 정했으면 permAdmin 표시', rec.permAdmin === true, rec.permAdmin);
    ok('권한1218: 달란트 학년 값은 이 화면에서 쓰지 않음', rec.talentGrades === undefined, rec.talentGrades);
    ok('권한1218: 저장한 탭 권한이 바로 적용(학생 탭 보기)', w.CH.featEdit(me, 'student') === false && w.CH.featView(me, 'student') === true, w.CH.featEdit(me, 'student'));
    const card2 = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    ok('권한1218: 본인 계정은 삭제 버튼 비활성', Array.from(card2.querySelectorAll('button')).filter((b) => txt(b).indexOf('삭제') >= 0).every((b) => b.disabled), null);
    const selfRole = Array.from(card2.querySelectorAll('.ch-pchip')).filter((b) => !b.classList.contains('ch-permbtn') && ['부관리자', '교사', '보기'].indexOf(txt(b)) >= 0);
    ok('권한1218: 본인 역할 칩은 비활성(위계 유지)', selfRole.length === 3 && selfRole.every((b) => b.disabled), selfRole.map((b) => txt(b) + ':' + b.disabled));
  }
  {
    /* 11-6) 오너 본인 줄도 탭·달란트 권한 설정 가능, 오너 역할은 그대로 보호 */
    const db = baseDb();
    db.church_users.u_owner.tid = 'tmx1';
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const me = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', perms: { elem: 'edit' } };
    w.CH.membersView(body, me);
    await tick(160);
    const card = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('최성영') >= 0);
    const permBtns = Array.from(card.querySelectorAll('.ch-permbtn'));
    ok('권한1218: 오너 본인 줄 탭 권한 21칸 활성', permBtns.length === 21 && permBtns.every((b) => !b.disabled), permBtns.length + ':' + permBtns.filter((b) => b.disabled).length);
    ok('권한1218: 오너 본인 줄 담당 반 칩 활성', Array.from(card.querySelectorAll('button')).filter((b) => ['3학년', '5,6학년(남)'].indexOf(txt(b)) >= 0 && (b.title || '').indexOf('달란트') < 0).every((b) => !b.disabled), null);
    ok('권한1218: 오너 역할 칩은 숨김(강등 불가)', Array.from(card.querySelectorAll('.ch-pchip')).filter((b) => !b.classList.contains('ch-permbtn') && ['부관리자', '교사', '보기'].indexOf(txt(b)) >= 0).every((b) => b.parentNode.style.display === 'none'), null);
    /* 학생 탭을 「보기」로 바꿔 저장 */
    card.querySelector('.ch-permbtn[data-tab="student"][data-level="view"]').click(); await tick(60);
    btn(body, '저장').click(); await tick(240);
    ok('권한1218: 오너 본인 탭 권한 저장', (w.__db.church_users.u_owner.perms || {}).student === 'view' && w.__db.church_users.u_owner.permAdmin === true, w.__db.church_users.u_owner.perms);
    ok('권한1218: 오너 역할은 저장해도 owner', w.__db.church_users.u_owner.role === 'admin' || w.__db.church_users.u_owner.role === 'owner', w.__db.church_users.u_owner.role);
  }
  {
    /* 11-7) 위계 유지: 부관리자는 오너 줄·다른 부관리자 줄을 손댈 수 없다 */
    const db = baseDb();
    db.church_users.u_sub2 = { name: '박부관', role: 'subadmin', dept: '초등부', createdAt: 5 };
    db.church_ok.uid_sub2 = 'admin';
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_km', name: '김지훈', role: 'subadmin', dept: '초등부' });
    await tick(160);
    const cardOf = (n) => Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf(n) >= 0);
    const ownerBtns = Array.from(cardOf('최성영').querySelectorAll('.ch-permbtn'));
    ok('권한1218: 부관리자는 오너 줄 탭 권한 비활성', ownerBtns.length === 21 && ownerBtns.every((b) => b.disabled), ownerBtns.filter((b) => !b.disabled).length);
    const sub2Btns = Array.from(cardOf('박부관').querySelectorAll('.ch-permbtn'));
    ok('권한1218: 부관리자는 다른 부관리자 줄도 비활성', sub2Btns.length === 21 && sub2Btns.every((b) => b.disabled), sub2Btns.filter((b) => !b.disabled).length);
    /* 오너는 부관리자 줄 탭 권한을 정할 수 있다 */
    const w2 = makeDom({ db });
    const b2 = w2.document.createElement('div'); w2.document.body.appendChild(b2);
    w2.CH.membersView(b2, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(160);
    const subCard = Array.from(b2.querySelectorAll('.ch-mcard')).find((c) => txt(c) === '' ? false : txt(c).indexOf('박부관') >= 0);
    const subBtns = Array.from(subCard.querySelectorAll('.ch-permbtn'));
    ok('권한1218: 오너는 부관리자 줄 탭 권한을 정할 수 있다', subBtns.length === 21 && subBtns.every((b) => !b.disabled), subBtns.filter((b) => b.disabled).length);
  }
  {
    /* 11-8) featEdit/featView: 관리자는 기본 전체 수정, 스스로 정한 탭 설정은 그대로 따른다 */
    const w = makeDom({ db: baseDb() });
    const ownerNoSet = { name: '최성영', role: 'owner', perms: { elem: 'none', student: 'hide' } };
    ok('권한1218: 관리자는 예전 perms 값이 남아 있어도 전체 수정', w.CH.featEdit(ownerNoSet, 'student') === true && w.CH.featView(ownerNoSet, 'student') === true, null);
    const ownerSet = { name: '최성영', role: 'owner', permAdmin: true, perms: { student: 'view', sunday: 'hide' } };
    ok('권한1218: 관리자가 직접 정하면 보기 탭은 수정 불가', w.CH.featEdit(ownerSet, 'student') === false && w.CH.featView(ownerSet, 'student') === true, null);
    ok('권한1218: 관리자가 숨긴 탭은 보이지도 않음', w.CH.featView(ownerSet, 'sunday') === false, null);
    const tView = { name: '위하영', role: 'teacher', perms: { elem: 'edit', student: 'view' } };
    ok('권한1218: 교사 보기 탭은 수정 불가(유초등부 edit 이어도)', w.CH.featEdit(tView, 'student') === false && w.CH.featView(tView, 'student') === true, w.CH.featEdit(tView, 'student'));
  }

  {
    /* 11-9) 「내 반 먼저 보기」: 관리자도 받은 담당 반을 먼저 보여 준다(전체 반으로 바뀔 수 있다) */
    const db = baseDb();
    db.church_users.u_owner.tid = 'tmx1';
    db.church_users.u_owner.myFirst = true;
    db.church_teachers.tmx1 = { dept: 'elem', grade: '교무', name: '최성영', cids: ['c1'], cidsSet: true };
    const w = makeDom({ db });
    w.sessionStorage.setItem('church_stu_tab', 'roster');
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const me = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', myFirst: true, perms: { elem: 'edit', student: 'edit' } };
    w.CH.studentsView(body, me, 'elem');
    await tick(260);
    const pick = body.querySelector('.ch-stu-pick');
    ok('권한1218: 관리자 「내 반 먼저 보기」 → 담당 반이 기본 선택', !!pick && pick.value === 'c:c1', pick && pick.value);
    ok('권한1218: 먼저 보기 상태에서도 담당 반 학생은 보임', txt(body).indexOf('이예승') >= 0, txt(body).slice(0, 140));
    ok('권한1218: 먼저 보기의 다른 반 학생은 접혀 있음', body.innerHTML.indexOf('김은후') < 0, null);
    const all = Array.from(body.querySelectorAll('option')).find((o) => o.value === '');
    ok('권한1218: 「전체 반」 선택지가 있음', !!all, null);
    if (pick) { pick.value = ''; pick.onchange(); await tick(200); }
    ok('권한1218: 「전체 반」으로 바꾸면 모든 반 학생 표시', txt(body).indexOf('김은후') >= 0 && txt(body).indexOf('이예승') >= 0, txt(body).slice(0, 160));
    /* 달란트 지급 탭에서도 같은 기본 필터 */
    const mb = w.document.createElement('div'); w.document.body.appendChild(mb);
    const me2 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', myFirst: true, perms: { elem: 'edit', student: 'edit' } };
    w.sessionStorage.setItem('church_stu_tab', 'tal');
    w.CH.studentsView(mb, me2, 'elem');
    await tick(260);
    const pick2 = mb.querySelector('.ch-stu-pick');
    const talRows = Array.from(mb.querySelectorAll('tr[data-sid]')).map((r) => r.getAttribute('data-sid'));
    ok('권한1218: 달란트 지급 탭도 담당 반만 먼저', !!pick2 && pick2.value === 'c:c1' && talRows.length === 1 && talRows[0] === 's1', (pick2 && pick2.value) + '/' + talRows.join(','));
  }
  {
    /* 11-10) 부관리자 「내 반 먼저 보기」도 담당 반으로 */
    const db = baseDb();
    db.church_users.u_km.role = 'subadmin';
    db.church_ok.uid_km = 'admin';
    db.church_users.u_km.tid = 'te7';
    db.church_users.u_km.myFirst = true;
    db.church_users.u_km.dept = '초등부';
    db.church_teachers.te7 = { dept: 'elem', grade: '5,6학년(남)', name: '김지훈', cids: ['c2'], cidsSet: true };
    const w = makeDom({ db });
    w.sessionStorage.setItem('church_stu_tab', 'roster');
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const me = { key: 'u_km', name: '김지훈', role: 'subadmin', dept: '초등부', tid: 'te7', myFirst: true, scope: 'all', perms: { elem: 'edit' } };
    w.CH.studentsView(body, me, 'elem');
    await tick(260);
    const pick = body.querySelector('.ch-stu-pick');
    ok('권한1218: 부관리자 「내 반 먼저 보기」 → 담당 반(c2)', !!pick && pick.value === 'c:c2', pick && pick.value);
    ok('권한1218: 부관리자 먼저 보기에 자기 반 학생', txt(body).indexOf('김은후') >= 0, txt(body).slice(0, 120));
  }
  {
    /* 11-11) 담당 반이 다른 부서면 이 부서 화면에서는 전체 (엉뚱한 빈 화면 금지) */
    const db = baseDb();
    db.church_users.u_owner.tid = 'tmx1';
    db.church_users.u_owner.myFirst = true;
    db.church_teachers.tmx1 = { dept: 'kinder', grade: '보조교사', name: '최성영', cids: ['c3'], cidsSet: true };
    const w = makeDom({ db });
    w.sessionStorage.setItem('church_stu_tab', 'roster');
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const me = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', myFirst: true, perms: { elem: 'edit', student: 'edit' } };
    w.CH.studentsView(body, me, 'elem');
    await tick(260);
    const pick = body.querySelector('.ch-stu-pick');
    ok('권한1218: 다른 부서 담당 반이면 초등부는 전체 보기', !!pick && pick.value === '' && txt(body).indexOf('이예승') >= 0 && txt(body).indexOf('김은후') >= 0, (pick && pick.value) + '/' + txt(body).slice(0, 80));
  }
  {
    /* 11-12) 교사 출석체크 탭의 「내 반 먼저 보기」도 관리자에게 동작 */
    const db = baseDb();
    db.church_users.u_owner.tid = 'tmx1';
    db.church_users.u_owner.myFirst = true;
    db.church_teachers.tmx1 = { dept: 'elem', grade: '교무', name: '최성영', cids: ['c1'], cidsSet: true };
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const me = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', tid: 'tmx1', myFirst: true, perms: { elem: 'edit', teacher: 'edit' } };
    w.CH.teachersView(body, me, '');
    await tick(240);
    const deptBtns = Array.from(body.querySelectorAll('.ch-tchr-dept .ch-btn'));
    const on = deptBtns.filter((b) => b.className.indexOf('primary') >= 0).map(txt);
    ok('권한1218: 교사 출석체크도 담당 반 부서(초등부) 먼저', on.length === 1 && on[0].indexOf('초등부') >= 0, on);
  }

  {
    /* 11-13) 교사 연결이 없는 회원: 교사를 골라 연결하면 담당 반·달란트 권한을 줄 수 있다 */
    const db = baseDb();
    db.church_users.u_km.role = 'subadmin';
    db.church_ok.uid_km = 'admin';
    delete db.church_users.u_km.tid;
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(160);
    const card = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    const sel = card.querySelector('.ch-mtid-sel');
    ok('권한1218: 교사 연결이 없는 회원에 교사 연결 고르기', !!sel && !sel.disabled && Array.from(sel.options).some((o) => o.value === 'te3'), sel ? Array.from(sel.options).map((o) => o.textContent) : null);
    if (sel) { sel.value = 'te3'; sel.onchange(); await tick(80); }
    btn(body, '저장').click(); await tick(240);
    ok('권한1218: 교사 연결 저장(tid)', w.__db.church_users.u_km.tid === 'te3', w.__db.church_users.u_km.tid);
    const card2 = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('김지훈') >= 0);
    ok('권한1218: 연결 뒤 담당 반 칩이 보임', Array.from(card2.querySelectorAll('button')).some((b) => txt(b) === '3학년' && b.title.indexOf('달란트') < 0), null);
  }

  {
    /* 11-14) 관리자가 탭 하나만 바꿔 저장해도 손대지 않은 탭(회계 등)은 잠기지 않는다 */
    const db = baseDb();
    db.church_users.u_owner.perms = { elem: 'edit' };   /* 예전 기록: 회계(유초)만 있음 */
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const me = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit' } };
    w.CH.membersView(body, me);
    await tick(160);
    const card = Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c).indexOf('최성영') >= 0);
    card.querySelector('.ch-permbtn[data-tab="student"][data-level="view"]').click();
    await tick(80);
    btn(body, '저장').click(); await tick(240);
    const p2 = w.__db.church_users.u_owner.perms || {};
    ok('권한1218: 손대지 않은 탭(중고 회계)은 기본 수정으로 남김', p2.mid === 'edit' && p2.elem === 'edit' && p2.student === 'view', p2);
    ok('권한1218: 저장 후에도 중고 회계 접근 유지', w.CH.perm(me, '중고등부') === 'edit', w.CH.perm(me, '중고등부'));
  }

  /* --- 12-1) 교사 현황: 부서 배지가 이미 있으니 담당 반은 학년만 (칸 폭은 같게) --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.teachersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, 'elem');
    await tick(240);
    btn(body, '교사 현황').click(); await tick(200);
    const pills = Array.from(body.querySelectorAll('.ch-tchr-item .ch-tchr-gr')).map(txt);
    ok('교사현황: 담당 반에서 부서 이름을 뗀다', pills.length > 0 && !pills.some((t) => /유치부|초등부/.test(t)), pills);
    ok('교사현황: 담당 반은 학년만 보인다', pills.indexOf('3학년') >= 0, pills);
    const css = read('hub.css');
    const gr = (css.match(/\.ch-tchr-gr \{[^}]*\}/) || [''])[0];
    ok('교사현황: 반 배지 칸 폭을 같게 (min-width + 가운데)', /min-width: *5\.4em/.test(gr) && /justify-content: *center/.test(gr), gr.slice(0, 120));
  }

  /* --- 12-2) 학생 카드: PC 넓은 화면에서도 카드가 좁아지지 않게 --- */
  {
    const css = read('hub.css');
    const grid = (css.match(/\.ch-stu-grid \{[^}]*\}/) || [''])[0];
    ok('학생카드: 카드 최소 폭 300px (1280px PC에서 이름이 세로로 쪼개지지 않게)', /minmax\(min\(100%, *300px\)/.test(grid), grid.slice(0, 140));
    const js = read('students.js');
    ok('학생카드: 이름 줄은 최소 폭을 지키고 액션은 아랫줄로 내려간다', /flex-wrap:wrap/.test(js) && /min-width:6\.5em/.test(js), null);
  }

  /* --- 12-3) 찬양하세 악보: 목차 데이터 + 곡 찾기 --- */
  {
    const w = makeDom({ db: baseDb() });
    w.eval(read('scores-data.js'));
    w.eval(read('scores.js'));
    const D = w.CH_SCORES, L = D.list, S = w.CH.scores;
    ok('악보: 1~207장 207곡', L.length === 207 && L[0][0] === 1 && L[206][0] === 207, [L.length, L[0] && L[0][0], L[206] && L[206][0]]);
    ok('악보: 시작 쪽이 곡 순서대로 늘어난다', L.every((e, i) => i === 0 || e[1] > L[i - 1][1]), null);
    ok('악보: 쪽수는 1~2쪽이고 10~237쪽 안에 있다', L.every((e) => (e[2] === 1 || e[2] === 2) && e[1] >= 10 && e[1] + e[2] - 1 <= 237), L.filter((e) => !(e[2] === 1 || e[2] === 2)).slice(0, 3));
    ok('악보: 두 쪽짜리 곡도 있다 (이전/다음 쪽 필요)', L.filter((e) => e[2] === 2).length >= 10, L.filter((e) => e[2] === 2).length);
    ok('악보: 곡 번호·제목이 실제 악보와 맞는다 (67쪽=56장 문을 열어요, 163쪽=148장 시편 40편, 143쪽=130장)',
      JSON.stringify(w.CH.scores.find('56장 문을 열어요')) === JSON.stringify([56, 67, 2, '문을 열어요']) &&
      w.CH.scores.find('시편 40편')[0] === 148 && w.CH.scores.find('시편 40편')[1] === 163 &&
      w.CH.scores.find('130장 아름다운 사랑을 나눠요')[1] === 143, [w.CH.scores.find('시편 40편'), w.CH.scores.find('130장 아름다운 사랑을 나눠요')]);
    ok('악보: 장 번호로 찾기', S.find('134장 아름다운 사랑을 나눠요')[0] === 134 && S.find('찬양하세 61장 그 나라 갈 때에')[0] === 61, [S.find('134장 아름다운 사랑을 나눠요'), S.find('찬양하세 61장 그 나라 갈 때에')]);
    ok('악보: 「134 제목」 형식 유지', S.find('134 아름다운 사랑을 나눠요')[0] === 134 && S.find('203 주는 내 피난처')[0] === 203, [S.find('134 아름다운 사랑을 나눠요'), S.find('203 주는 내 피난처')]);
    ok('악보: 번호 없이 제목만으로 찾기', S.find('그 나라 갈 때에')[0] === 61 && S.find('주는 내 피난처')[0] === 205, [S.find('그 나라 갈 때에'), S.find('주는 내 피난처')]);
    ok('악보: 띄어쓰기·문장부호를 무시하고 찾기', S.find('싱글벙글')[0] === 5 && S.find('오! 주님께서')[0] === 143, [S.find('싱글벙글'), S.find('오! 주님께서')]);
    ok('악보: 빈 값은 못 찾음', S.find('') === null && S.find('   ') === null, null);
    /* 번호만 단독으로 입력(134)해도 그 장 악보로 연동 */
    ok('악보: 장 번호만 적어도 찾기 (134)', S.noOf('134') === 134 && S.find('134')[0] === 134 && S.find(' 134 ')[0] === 134, [S.noOf('134'), S.find('134'), S.find(' 134 ')]);
    ok('악보: 번호만 적기 — 세 자리까지 그대로 인식', S.noOf('7') === 7 && S.noOf('207') === 207 && S.noOf('134번') === 134, [S.noOf('7'), S.noOf('207'), S.noOf('134번')]);
    ok('악보: 번호만 적기 — 네 자리·없는 번호는 번호로 보지 않음', S.noOf('2026') === 0 && S.find('999') === null, [S.noOf('2026'), S.find('999')]);
    const css = read('hub.css');
    ok('악보: 팝업은 폰에서 화면을 거의 다 쓰고 PC에서는 1000px까지 크게', /\.ch-score-ov \{[^}]*calc\(100% - 8px\)/.test(css) && /min\(92vw, *1000px\)/.test(css) && /92vh/.test(css), null);
    ok('악보: 그림은 잘리지 않고 화면에 맞춰 크게 (contain) + 「크게」는 원본 크기로 스크롤', /object-fit: *contain/.test(css) && /\.ch-score-body\.zoom \.ch-score-img \{[^}]*max-width: *none/.test(css), null);
    ok('악보: 악보 아이콘은 유튜브 아이콘과 같은 22px', /\.ch-score svg \{[^}]*width: *22px; *height: *22px/.test(css), null);
    ok('악보: index.html 이 scores-data.js·scores.js 를 싣는다', /scores-data\.js\?v=/.test(read('index.html')) && /scores\.js\?v=/.test(read('index.html')), null);
  }

  /* --- 12-4) 주일 교회학교 「찬율」 옆 악보 아이콘 → 큰 팝업 --- */
  {
    const w = makeDom({ db: baseDb() });
    w.eval(read('grid.js'));
    w.eval(read('scores-data.js'));
    w.eval(read('scores.js'));
    w.eval(read('weekly.js'));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
    w.CH.weeklyView(body, owner, 'elem');
    await tick(260);
    const hymnBox = Array.from(body.querySelectorAll('.ch-wk')).find((b) => (b.querySelector('.ch-wk-t') || {}).textContent === '🎵 찬율');
    ok('찬율: 제목 옆에 악보 아이콘 버튼이 있다', !!hymnBox && !!hymnBox.querySelector('.ch-wk-h .ch-score'), hymnBox ? txt(hymnBox.querySelector('.ch-wk-h')) : null);
    ok('찬율: 악보 아이콘은 배지 묶음 안에서 유튜브 아이콘과 나란히', !!(hymnBox && hymnBox.querySelector('.ch-wk-h .ch-wk-badges .ch-score')), null);
    const sb = hymnBox && hymnBox.querySelector('.ch-score');
    if (sb) sb.click();
    await tick(120);
    const ov = w.document.querySelector('.ch-score-ov');
    const im = ov && ov.querySelector('.ch-score-img');
    ok('찬율: 아이콘을 누르면 악보 팝업이 열린다', !!ov, null);
    ok('찬율: 그 곡의 악보 쪽을 찾아 넣는다', !!im && /assets\/scores\/p\d{3}\.jpg$/.test(im.getAttribute('src') || ''), im ? im.getAttribute('src') : null);
    ok('찬율: 팝업 안에 쪽 넘기기·크게 보기·곡 찾기가 있다', !!(ov && ov.querySelector('.ch-score-nav') && ov.querySelector('.ch-score-list input')), null);
  }

  /* --- 13-1) 찬율·성경노래·공과 마스터 목록 + 초성·번호·띄어쓰기 무시 검색 + 링크 자동 연동 --- */
  {
    const w = makeDom({ db: baseDb() });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    const C = w.CH, ac = C.ac, MD = w.CH_MASTER_DATA;
    ok('마스터: 찬양하세 207 + 전도집회찬율 6 = 213', C.hymnMaster.count === 213 && C.hymnMaster.items().length === 213 && MD.evangelism.length === 6, [C.hymnMaster.count, MD.evangelism.length]);
    ok('마스터: 찬양하세 207곡 중 유튜브 링크 165곡', MD.hymns.length === 207 && MD.hymns.filter((h) => h[2]).length === 165, MD.hymns.filter((h) => h[2]).length);
    ok('마스터: 노래로 외우는 성경 60곡', MD.songs.length === 60 && C.songMaster.count === 60 && C.songMaster.items().length === 60, [MD.songs.length, C.songMaster.count]);
    const lm = C.lessonMaster();
    ok('마스터: 공과 초등 104과 + 유치 52과', lm.filter((e) => e.div === 'elem').length === 104 && lm.filter((e) => e.div === 'kinder').length === 52, [lm.filter((e) => e.div === 'elem').length, lm.filter((e) => e.div === 'kinder').length]);
    let r = ac.rank(C.hymnMaster.items(), 'ㅇㄹㄷ', 12);
    ok('자동완성: 초성 ㅇㄹㄷ → 130장 아름다운 사랑을 나눠요 포함', r.some((e) => e.value === '130장 아름다운 사랑을 나눠요'), r.map((e) => e.value));
    r = ac.rank(C.hymnMaster.items(), 'ㅇㄹㄷㅇㅅㄹ', 12);
    ok('자동완성: 초성 ㅇㄹㄷㅇㅅㄹ → 130장 아름다운 사랑을 나눠요 첫 항목', r.length > 0 && r[0].value === '130장 아름다운 사랑을 나눠요', r.map((e) => e.value));
    r = ac.rank(C.hymnMaster.items(), '아름다운사랑', 12);
    ok('자동완성: 띄어쓰기 무시 아름다운사랑 → 130장', r.length > 0 && r[0].value === '130장 아름다운 사랑을 나눠요', r.map((e) => e.value));
    ok('자동완성: 번호 130·130장 → 130장 우선', ac.rank(C.hymnMaster.items(), '130', 5)[0].value === '130장 아름다운 사랑을 나눠요' && ac.rank(C.hymnMaster.items(), '130장', 5)[0].value === '130장 아름다운 사랑을 나눠요', null);
    ok('자동완성: 전도집회찬율 6곡도 검색', ac.rank(C.hymnMaster.items(), '전도집회찬율3', 5).some((e) => e.value === '전도집회찬율3일차'), null);
    const e130 = MD.hymns.find((h) => h[0] === 130)[2];
    ok('찬율 링크: 제목·번호·띄어쓰기 무시 모두 130장 유튜브', C.hymnUrlFor('130장 아름다운 사랑을 나눠요') === e130 && C.hymnUrlFor('130') === e130 && C.hymnUrlFor('아름다운사랑') === e130, C.hymnUrlFor('130'));
    ok('찬율 링크: 영상 없는 13장은 빈 링크', C.hymnUrlFor('13장 신구약 성경 목록가') === '', C.hymnUrlFor('13장'));
    const badSong = [];
    MD.songs.forEach((s) => ['', ' 1', ' 2', ' 발표'].forEach((suf) => { const t = s[0] + ' ' + s[1] + suf; if (C.songUrlFor(t) !== s[2]) badSong.push(t); }));
    ok('성경노래 링크: 60곡 × 그대로·1·2·발표 모두 유튜브 자동 연동', badSong.length === 0, badSong.slice(0, 3));
    ok('성경노래 링크: 60곡 모두 빈 링크 없이 연결', MD.songs.every((s) => /^https:\/\//.test(s[2])), MD.songs.filter((s) => !/^https?:\/\//.test(s[2])));
    ok('성경노래 자동완성: 2-11 → 2-11 내가 증거하노니, 뒤에 1·2·발표 붙여도 검색', ac.rank(C.songMaster.items(), '2-11', 5)[0].value === '2-11 내가 증거하노니' && ac.rank(C.songMaster.items(), '2-11 내가 증거하노니 1', 5).some((e) => e.value === '2-11 내가 증거하노니') && ac.rank(C.songMaster.items(), '2-11 내가 증거하노니 발표', 5).some((e) => e.value === '2-11 내가 증거하노니'), null);
    r = ac.rank(C.lessonSearchItems('elem'), '9과', 5);
    ok('공과 자동완성: 9과 → 9과 무지개와 하나님의 약속', r[0] && r[0].value === '9과 무지개와 하나님의 약속', r.map((e) => e.value));
    ok('공과 자동완성: 초성 ㅁㅈㄱ → 무지개 공과', ac.rank(C.lessonSearchItems('elem'), 'ㅁㅈㄱ', 5).some((e) => e.value === '9과 무지개와 하나님의 약속'), null);
    ok('공과 링크: 9과 교사공과 유튜브 자동', C.teachUrlForTitle('elem', '9과 무지개와 하나님의 약속', '9', 2027) === 'https://www.youtube.com/watch?v=f8863Hws_3U', C.teachUrlForTitle('elem', '9과 무지개와 하나님의 약속', '9', 2027));
    const b9 = C.bandLinksForTitle('elem', '9과 무지개와 하나님의 약속', '9', 2027);
    ok('공과 링크: 9과 분반계획안 밴드 글 자동', b9.length > 0 && /^https:\/\/band\.us\//.test(b9[0].url), b9[0]);
    ok('공과 링크: 유치부 공과도 자동', /^https:\/\//.test(C.teachUrlForTitle('kinder', '4과 나를 사랑하시는 하나님', '4', 2027)) && C.bandLinksForTitle('kinder', '4과 나를 사랑하시는 하나님', '4', 2027).length > 0, null);
  }

  /* --- 13-2) 주일 수정 화면: 수정할 때만 자동완성 + 선택 시 링크 즉시 갱신 + 공과표 URL 열 정리 --- */
  {
    const db = baseDb();
    const w = makeDom({ db });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
    w.CH.weeklyView(body, owner, 'elem');
    await tick(260);
    ok('주일: 보기 화면에는 자동완성 입력칸이 없다', !body.querySelector('.ch-ac-list') && !body.querySelector('.ch-wk input'), null);
    btn(body, '수정하기').click(); await tick(140);
    const topicInp = body.querySelector('input[placeholder*="공과 제목"]');
    const hymnInp = body.querySelector('input[placeholder*="찬율 번호"]');
    const songInp = body.querySelector('input[placeholder*="성경노래"]');
    ok('주일 수정: 공과·찬율·성경노래 칸에 자동완성 연결', !!(topicInp && hymnInp && songInp && topicInp.__chAc && hymnInp.__chAc && songInp.__chAc), null);
    const boxOf = (title) => Array.from(body.querySelectorAll('.ch-wk')).find((b) => txt(b.querySelector('.ch-wk-t')) === title);
    topicInp.value = '9과'; topicInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    let list = w.document.querySelector('.ch-ac-list');
    let opts = list ? Array.from(list.querySelectorAll('.ch-ac-item')).map(txt) : [];
    ok('주일 수정: 9과 입력 → 자동완성 드롭다운', opts.some((t) => t.indexOf('9과 무지개와 하나님의 약속') >= 0), opts.slice(0, 4));
    let pickItem = list && Array.from(list.querySelectorAll('.ch-ac-item')).find((b) => txt(b).indexOf('9과 무지개와 하나님의 약속') >= 0);
    if (pickItem) pickItem.click();
    await tick(60);
    const topicBox = boxOf('📖 공과 주제');
    const tYt = topicBox && topicBox.querySelector('.ch-wk-h .ch-yt');
    ok('주일 수정: 공과 항목 선택 → 제목 채워지고 교사공과 유튜브·밴드 아이콘 즉시 갱신', topicInp.value === '9과 무지개와 하나님의 약속' && !!tYt && tYt.getAttribute('href') === 'https://www.youtube.com/watch?v=f8863Hws_3U' && !!topicBox.querySelector('.ch-wk-h .ch-band'), topicInp.value + '/' + (tYt && tYt.getAttribute('href')));
    hymnInp.value = '130'; hymnInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    list = w.document.querySelector('.ch-ac-list');
    pickItem = list && Array.from(list.querySelectorAll('.ch-ac-item')).find((b) => txt(b).indexOf('130장 아름다운 사랑을 나눠요') >= 0);
    if (pickItem) pickItem.click();
    await tick(60);
    const e130 = w.CH_MASTER_DATA.hymns.find((h) => h[0] === 130)[2];
    const hymnBox = boxOf('🎵 찬율');
    const hYt = hymnBox && hymnBox.querySelector('.ch-wk-h .ch-yt');
    ok('주일 수정: 찬율 130 선택 → 제목·유튜브·악보 아이콘 갱신', hymnInp.value === '130장 아름다운 사랑을 나눠요' && !!hYt && hYt.getAttribute('href') === e130 && !!hymnBox.querySelector('.ch-wk-h .ch-score'), hymnInp.value + '/' + (hYt && hYt.getAttribute('href')));
    hymnInp.value = 'ㅇㄹㄷㅇㅅㄹ'; hymnInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    list = w.document.querySelector('.ch-ac-list');
    ok('주일 수정: 찬율 초성 ㅇㄹㄷㅇㅅㄹ → 130장 드롭다운', !!list && Array.from(list.querySelectorAll('.ch-ac-item')).some((b) => txt(b).indexOf('130장 아름다운 사랑을 나눠요') >= 0), null);
    const hit130 = list && Array.from(list.querySelectorAll('.ch-ac-item')).find((b) => txt(b).indexOf('130장 아름다운 사랑을 나눠요') >= 0);
    if (hit130) hit130.click();
    await tick(30);
    w.CH.ac.close();
    songInp.value = '2-11'; songInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    list = w.document.querySelector('.ch-ac-list');
    pickItem = list && Array.from(list.querySelectorAll('.ch-ac-item')).find((b) => txt(b).indexOf('2-11 내가 증거하노니') >= 0);
    if (pickItem) pickItem.click();
    await tick(60);
    const songBox = boxOf('🎶 ' + '노래로 외우는 성경');
    const sBox = songBox || Array.from(body.querySelectorAll('.ch-wk')).find((b) => /노래로 외우는/.test(txt(b.querySelector('.ch-wk-t'))));
    const sYt = sBox && sBox.querySelector('.ch-wk-h .ch-yt');
    ok('주일 수정: 성경노래 2-11 선택 → 제목·유튜브 아이콘 갱신', songInp.value === '2-11 내가 증거하노니' && !!sYt && sYt.getAttribute('href') === 'https://youtu.be/XBL15m0JiQ4', songInp.value + '/' + (sYt && sYt.getAttribute('href')));
    songInp.value = '2-11 내가 증거하노니 1'; songInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    ok('주일 수정: 성경노래 뒤에 1 을 붙여도 같은 유튜브 링크', !!sBox.querySelector('.ch-wk-h .ch-yt') && sBox.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://youtu.be/XBL15m0JiQ4', sBox.querySelector('.ch-wk-h .ch-yt') && sBox.querySelector('.ch-wk-h .ch-yt').getAttribute('href'));
    const details = body.querySelector('details.ch-directlinks');
    ok('주일 수정: 「직접 링크 변경(선택)」 접힌 영역에 링크 4칸', !!details && details.querySelectorAll('input').length === 4 && !details.open, details ? details.querySelectorAll('input').length : null);
    const dHymn = details.querySelectorAll('input')[0];
    dHymn.value = 'https://youtu.be/CUSTOMhymn1'; dHymn.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    ok('주일 수정: 직접 입력한 링크가 자동 링크보다 우선', hymnBox.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://youtu.be/CUSTOMhymn1', hymnBox.querySelector('.ch-wk-h .ch-yt').getAttribute('href'));
    dHymn.value = ''; dHymn.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    ok('주일 수정: 직접 링크를 비우면 자동 링크로 돌아온다', hymnBox.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === e130, hymnBox.querySelector('.ch-wk-h .ch-yt').getAttribute('href'));
    const curform = body.querySelector('.ch-curform');
    const heads = curform ? Array.from(curform.querySelectorAll('thead th')).map(txt) : [];
    ok('공과표: URL 링크 열(찬율 링크·성경노래 링크·교사공과 링크·분반계획안) 제거', heads.length > 0 && !heads.some((h) => /찬율 링크|노래로 외우는 성경 링크|교사공과 링크|분반계획안/.test(h)), heads);
    ok('공과표: 날짜·과·공과 주제·담당·찬율·성경노래·암송 열 유지 · 월암송 열 없음', ['날짜', '과', '공과 주제', '찬율', '노래로 외우는 성경 제목', '암송 말씀'].every((h) => heads.indexOf(h) >= 0) && heads.indexOf('월암송') < 0 && heads.some((h) => /담당$/.test(h)), heads);
    ok('공과표: 초등부 모든 행의 칸 수가 머리글 열 수와 같다(월암송 칸 없음)', curform && curform.querySelectorAll('tbody tr').length > 0 && Array.from(curform.querySelectorAll('tbody tr')).every((tr) => tr.children.length === heads.length), curform && curform.querySelector('tbody tr') && curform.querySelector('tbody tr').children.length);
    ok('공과표: 공과 주제·찬율·성경노래 칸에도 자동완성 연결', curform && Array.from(curform.querySelectorAll('tbody tr')).every((tr) => { const td = tr.children; return td[2] && td[2].firstChild && td[2].firstChild.__chAc && td[9] && td[9].firstChild && td[9].firstChild.__chAc && td[10] && td[10].firstChild && td[10].firstChild.__chAc; }), null);
    /* 직접 링크를 저장하면 DB에 남고, 표를 저장해도 URL 링크가 지워지지 않는다 */
    dHymn.value = 'https://youtu.be/CUSTOMhymn1'; dHymn.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(20);
    btn(body, '수정완료').click();
    await tick(300);
    const rec = (w.__db.church_week_elem || {})['2026-12-14'] || {};
    ok('주일 저장: 직접 입력한 찬율 링크·제목이 DB에 저장', rec.hymnUrl === 'https://youtu.be/CUSTOMhymn1' && rec.hymn === '130장 아름다운 사랑을 나눠요', [rec.hymnUrl, rec.hymn]);
    const readH = Array.from(body.querySelectorAll('.ch-wk')).find((b) => txt(b.querySelector('.ch-wk-t')) === '🎵 찬율');
    ok('주일 저장 뒤 보기 화면도 직접 입력한 링크 우선', !!readH && readH.querySelector('.ch-wk-h .ch-yt') && readH.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://youtu.be/CUSTOMhymn1', readH && readH.querySelector('.ch-wk-h .ch-yt') && readH.querySelector('.ch-wk-h .ch-yt').getAttribute('href'));
  }

  /* --- 13-3) DB에 저장된 커스텀 링크 4종: 보기 우선 + 수정 화면에서 확인·삭제, 표 저장에도 보존 --- */
  {
    const db = baseDb();
    db.church_week_elem = { '2026-12-14': { sunday: '2026-12-20', topic: '9과 무지개와 하나님의 약속', hymn: '130장 아름다운 사랑을 나눠요', hymnUrl: 'https://youtu.be/CUSTOM00001', song: '2-11 내가 증거하노니 1', songUrl: 'https://youtu.be/CUSTOM00002', teachUrl: 'https://youtu.be/CUSTOM00003', bandUrl: 'https://band.us/band/86268403/post/999999', monthVerse: '직접 저장한 월암송', updatedAt: 1 } };
    const w = makeDom({ db });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
    w.CH.weeklyView(body, owner, 'elem');
    await tick(260);
    const boxOf = (title) => Array.from(body.querySelectorAll('.ch-wk')).find((b) => txt(b.querySelector('.ch-wk-t')) === title);
    const b1 = boxOf('📖 공과 주제'), b2 = boxOf('🎵 찬율');
    const b3 = Array.from(body.querySelectorAll('.ch-wk')).find((b) => /노래로 외우는/.test(txt(b.querySelector('.ch-wk-t'))));
    ok('커스텀 링크: 보기 화면에서 교사공과·찬율·성경노래 모두 직접 링크 우선', b1.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://youtu.be/CUSTOM00003' && b2.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://youtu.be/CUSTOM00001' && b3.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://youtu.be/CUSTOM00002', [b1.querySelector('.ch-wk-h .ch-yt').getAttribute('href'), b2.querySelector('.ch-wk-h .ch-yt').getAttribute('href'), b3.querySelector('.ch-wk-h .ch-yt').getAttribute('href')]);
    btn(body, '수정하기').click(); await tick(140);
    const din = Array.from(body.querySelectorAll('details.ch-directlinks input')).map((i) => i.value);
    ok('커스텀 링크: 수정 화면 「직접 링크 변경(선택)」에 저장된 4개 링크가 그대로 보인다', JSON.stringify(din) === JSON.stringify(['https://youtu.be/CUSTOM00001', 'https://youtu.be/CUSTOM00002', 'https://youtu.be/CUSTOM00003', 'https://band.us/band/86268403/post/999999']), din);
    const curform = body.querySelector('.ch-curform');
    const saveTbl = curform && Array.from(curform.querySelectorAll('button')).find((b) => txt(b) === '저장');
    if (saveTbl) saveTbl.click();
    await tick(320);
    const rec = (w.__db.church_week_elem || {})['2026-12-14'] || {};
    ok('커스텀 링크: 공과표를 저장해도 기존 직접 링크 4개가 지워지지 않는다', rec.hymnUrl === 'https://youtu.be/CUSTOM00001' && rec.songUrl === 'https://youtu.be/CUSTOM00002' && rec.teachUrl === 'https://youtu.be/CUSTOM00003' && rec.bandUrl === 'https://band.us/band/86268403/post/999999', [rec.hymnUrl, rec.songUrl, rec.teachUrl, rec.bandUrl]);
    ok('공과표 저장: 기존에 저장된 월암송(monthVerse)을 지우거나 덮지 않는다', rec.monthVerse === '직접 저장한 월암송', rec.monthVerse);
  }

  /* --- 13-4) 교사 매뉴얼 탭: 위치·검색·관리자/교사 권한 분리 --- */
  {
    const db = baseDb();
    db.church_users.u_t = { name: '박교사', role: 'teacher', dept: '초등부', perms: {}, createdAt: 2 };
    const w = makeDom({ db });
    /* 비로그인은 메뉴를 볼 수 없게 바뀌어(12/19 접근 차단) 일반 교사로 로그인한 상태로 연다 */
    w.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_t', name: '박교사', role: 'teacher', dept: '초등부', perms: {} }));
    ['autocomplete.js', 'modules.js', 'notice.js', 'manual.js'].forEach((f) => w.eval(read(f)));
    w.sessionStorage.setItem('church_hub_tab', 'portal');
    w.eval(read('hub.js'));
    await tick(80);
    const root = w.document.getElementById('deptLauncher');
    const names = Array.from(root.querySelectorAll('.ch-menu-item .nm')).map((e) => txt(e).replace(/^🔒\s*/, ''));
    const iT = names.indexOf('교사모임'), iM = names.indexOf('교사 매뉴얼');
    ok('매뉴얼: 유초등부 메뉴에서 교사모임 바로 아래', iT >= 0 && iM === iT + 1, names);
    ok('매뉴얼: 메뉴 한 줄에 6개(주일·행사·학생·교사모임·매뉴얼·회계)', names.length === 6 && names[5] === '교회학교 회계', names);
    ok('매뉴얼: 메뉴 버튼에 manual 색상 class', !!root.querySelector('.ch-menu-item.manual'));
    const mbtn = Array.from(root.querySelectorAll('.ch-menu-item')).find((b) => txt(b).indexOf('교사 매뉴얼') >= 0);
    mbtn.click(); await tick(120);
    ok('매뉴얼: 일반 교사도 열람 가능 + 기본 예시 6개 표시', !!root.querySelector('.ch-manual') && root.querySelectorAll('.ch-mitem').length === 6, root.querySelectorAll('.ch-mitem').length);
    ok('매뉴얼: 일반 교사는 추가·수정·삭제 버튼이 없다', !root.querySelector('#chManualAdd') && !root.querySelector('#chManualSeed') && !root.querySelector('.ch-mitem-edit') && !root.querySelector('.ch-mitem-del'), null);
    const search = root.querySelector('.ch-manual-search');
    search.value = '회계·영수증'; search.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(20);
    ok('매뉴얼: 키워드 검색이 제목·본문을 즉시 거른다', root.querySelectorAll('.ch-mitem').length === 1 && txt(root.querySelector('.ch-mitem')).indexOf('회계') >= 0, root.querySelectorAll('.ch-mitem').length);
    search.value = 'ㅎㄱㅇㅅㅈ'; search.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(20);
    ok('매뉴얼: 초성 검색 ㅎㄱㅇㅅㅈ → 회계·영수증', root.querySelectorAll('.ch-mitem').length === 1 && txt(root.querySelector('.ch-mitem-t')).indexOf('회계·영수증') >= 0, Array.from(root.querySelectorAll('.ch-mitem-t')).map(txt));
    search.value = ''; search.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(20);
    const catB = Array.from(root.querySelectorAll('.ch-manual-cat')).find((b) => txt(b) === '달란트');
    if (catB) catB.click(); await tick(20);
    ok('매뉴얼: 카테고리 필터(달란트)', root.querySelectorAll('.ch-mitem').length === 1 && txt(root.querySelector('.ch-mitem-t')).indexOf('달란트') >= 0, Array.from(root.querySelectorAll('.ch-mitem-t')).map(txt));
    /* 아코디언 접기/펼치기 */
    const hd = root.querySelector('.ch-mitem-hd'); hd.click(); await tick(20);
    ok('매뉴얼: 카드를 누르면 본문이 펼쳐진다(아코디언)', !!root.querySelector('.ch-mitem.open .ch-mitem-body') && root.querySelector('.ch-mitem.open .ch-mitem-text'), null);
  }
  {
    /* 관리자·부관리자: 추가·수정·삭제 + 기본 예시 채우기 / 일반 교사: 읽기 전용 */
    const db = baseDb();
    const w = makeDom({ db });
    w.eval(read('manual.js'));
    const admin = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    const sub = { key: 'u_sub', name: '김로운', role: 'subadmin', dept: '유치부' };
    const teacher = { key: 'u_t', name: '박교사', role: 'teacher', dept: '초등부' };
    ok('매뉴얼: 수정 권한은 관리자·부관리자만', w.CH.canEditManual(admin) === true && w.CH.canEditManual(sub) === true && w.CH.canEditManual(teacher) === false && w.CH.canEditManual(null) === false, null);
    ok('매뉴얼: C.FEATS 에 교사 매뉴얼이 있고 기존 교사는 열람(view) 기본', w.CH.FEATS.some((f) => f[0] === 'manual' && f[1] === '교사 매뉴얼') && w.CH.featView(teacher, 'manual') === true && w.CH.featEdit(teacher, 'manual') === false, null);
    const bodyA = w.document.createElement('div'); w.document.body.appendChild(bodyA);
    w.CH.manualView(bodyA, admin);
    await tick(120);
    ok('매뉴얼(관리자): + 기준 추가·기본 예시 채우기 버튼', !!bodyA.querySelector('#chManualAdd') && !!bodyA.querySelector('#chManualSeed'), null);
    bodyA.querySelector('#chManualSeed').click(); await tick(180);
    ok('매뉴얼(관리자): 기본 예시 채우기 → church_manual 에 6개 저장', !!w.__db.church_manual && Object.keys(w.__db.church_manual).length === 6, w.__db.church_manual && Object.keys(w.__db.church_manual).length);
    const cards = bodyA.querySelectorAll('.ch-mitem');
    ok('매뉴얼(관리자): 각 항목에 수정·삭제 버튼', cards.length === 6 && bodyA.querySelectorAll('.ch-mitem .ch-mitem-edit').length === 6 && bodyA.querySelectorAll('.ch-mitem .ch-mitem-del').length === 6, null);
    /* 새 기준 추가 */
    bodyA.querySelector('#chManualAdd').click(); await tick(40);
    const ti = bodyA.querySelector('.ch-manual-title'), bo = bodyA.querySelector('.ch-manual-body'), sel = bodyA.querySelector('.ch-manual-catsel');
    ti.value = '성가대 준비'; bo.value = '찬양팀은 9시까지 모입니다.'; sel.value = 'role';
    bodyA.querySelector('.ch-manual-save').click(); await tick(200);
    const added = Object.values(w.__db.church_manual || {}).find((x) => x.title === '성가대 준비');
    ok('매뉴얼(관리자): 새 기준 추가(PUT)', !!added && added.cat === 'role' && added.body.indexOf('9시') >= 0, added);
    /* 삭제 */
    const cardNew = Array.from(bodyA.querySelectorAll('.ch-mitem')).find((c) => txt(c).indexOf('성가대 준비') >= 0);
    const delB = cardNew && cardNew.querySelector('.ch-mitem-del');
    if (delB) delB.click(); await tick(180);
    ok('매뉴얼(관리자): 기준 삭제(DELETE)', !Object.values(w.__db.church_manual || {}).some((x) => x.title === '성가대 준비'), Object.keys(w.__db.church_manual || {}).length);
    /* 일반 교사: 저장된 기준을 읽기 전용으로 */
    const bodyT = w.document.createElement('div'); w.document.body.appendChild(bodyT);
    w.CH.manualView(bodyT, teacher);
    await tick(140);
    ok('매뉴얼(교사): 기준은 읽되 추가·수정·삭제 버튼은 없다', bodyT.querySelectorAll('.ch-mitem').length === 6 && !bodyT.querySelector('#chManualAdd') && !bodyT.querySelector('.ch-mitem-edit') && !bodyT.querySelector('.ch-mitem-del'), bodyT.querySelectorAll('.ch-mitem').length);
    ok('매뉴얼(교사): 카드를 펼치면 본문이 보인다', (() => { const h = bodyT.querySelector('.ch-mitem-hd'); if (h) h.click(); return !!bodyT.querySelector('.ch-mitem.open .ch-mitem-text'); })(), null);
  }

  /* --- 13-5) 공과 순환: 유치부 1년 주기 · 초등부 2년 주기(홀수=1과정, 짝수=2과정) — 2029·2030 --- */
  {
    const w = makeDom({ db: baseDb() });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    const C = w.CH;
    const l29 = C.lessonFor('2029-03-04');
    ok('순환 2029(홀수=1과정): 초등 9과 무지개와 하나님의 약속 · 유치 9과 해와 달과 별', l29 && l29.no === '9' && l29.elem === '9과 무지개와 하나님의 약속' && l29.kinder === '9과 해와 달과 별을 만드신 하나님', l29);
    ok('순환 2029: 찬율 101장 하나님의 약속은 · 3월 월암송 1과정', l29 && l29.hymn === '101장 하나님의 약속은' && l29.hymnUrl === 'https://youtu.be/gsFVlI_5k3o' && l29.monthVerse.indexOf('복 있는 사람은') === 0, l29 && [l29.hymn, (l29.monthVerse || '').slice(0, 16)]);
    ok('순환 2029: 교사공과 유튜브(1과정)·밴드 링크 자동', C.teachUrlForTitle('elem', l29.elem, '9', 2029) === 'https://www.youtube.com/watch?v=f8863Hws_3U' && C.bandLinksForTitle('elem', l29.elem, '9', 2029).length > 0 && C.teachUrlFor(2029, 'elem', ['20과 보호를 받은 아기 모세'], '20') === 'https://www.youtube.com/watch?v=tIsoECMOQOs', [C.teachUrlForTitle('elem', l29.elem, '9', 2029), C.bandLinksForTitle('elem', l29.elem, '9', 2029).length]);
    const l30 = C.lessonFor('2030-03-03');
    ok('순환 2030(짝수=2과정): 초등 9과 기쁜 소식을 전한 문둥병자 · 유치 9과 해와 달과 별', l30 && l30.no === '9' && l30.elem === '9과 기쁜 소식을 전한 문둥병자' && l30.kinder === '9과 해와 달과 별을 만드신 하나님', l30);
    ok('순환 2030: 찬율 179장 복음 들고 산을 넘는 자 · 3월 월암송 2과정', l30 && l30.hymn === '179장 복음 들고 산을 넘는 자' && l30.hymnUrl === 'https://youtu.be/q0Dw0gsUjRg' && l30.monthVerse.indexOf('이와 같이 성령도') === 0, l30 && [l30.hymn, (l30.monthVerse || '').slice(0, 16)]);
    ok('순환 2030: 교사공과 유튜브(2과정)·밴드 링크 자동', C.teachUrlForTitle('elem', l30.elem, '9', 2030) === 'https://www.youtube.com/watch?v=9rt2svPvLVU' && C.bandLinksForTitle('elem', l30.elem, '9', 2030).length > 0 && C.teachUrlFor(2030, 'elem', ['14과 성경책을 발견한 요시아'], '14') === 'https://www.youtube.com/watch?v=P2G9y2E3xpo', [C.teachUrlForTitle('elem', l30.elem, '9', 2030), C.bandLinksForTitle('elem', l30.elem, '9', 2030).length]);
    ok('순환: 유치부는 모든 해 같은 52과(2026·2027·2029·2030 1과·교사공과)', ['2026-01-04', '2027-01-03', '2029-01-07', '2030-01-06'].every((d) => { const l = C.lessonFor(d); return l && l.kinder === '1과 친구야 안녕' && C.teachUrlForTitle('kinder', l.kinder, '1', +d.slice(0, 4)) === 'https://www.youtube.com/watch?v=ZNTtW3CCioo'; }), ['2026-01-04', '2027-01-03', '2029-01-07', '2030-01-06'].map((d) => C.lessonFor(d) && C.lessonFor(d).kinder));
    const mk = (date, div) => {
      const ww = makeDom({ db: baseDb() });
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => ww.eval(read(f)));
      ww.sessionStorage.setItem('church_deeplink_applied', JSON.stringify({ tab: 'sunday', div: div, date: date }));
      const body = ww.document.createElement('div'); ww.document.body.appendChild(body);
      const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
      ww.CH.weeklyView(body, owner, div);
      return body;
    };
    const body29 = mk('2029-03-04', 'elem'); await tick(260);
    const t29 = txt(body29);
    const b1 = Array.from(body29.querySelectorAll('.ch-wk')).find((b) => /공과 주제/.test(txt(b.querySelector('.ch-wk-t'))));
    const view29 = t29.indexOf('9과 무지개와 하나님의 약속') >= 0 && t29.indexOf('101장 하나님의 약속은') >= 0 && t29.indexOf('복 있는 사람은') >= 0 && !!b1 && !!b1.querySelector('.ch-wk-h .ch-yt') && b1.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://www.youtube.com/watch?v=f8863Hws_3U' && !!b1.querySelector('.ch-wk-h .ch-band');
    const body30 = mk('2030-03-03', 'elem'); await tick(260);
    const t30 = txt(body30);
    const c1 = Array.from(body30.querySelectorAll('.ch-wk')).find((x) => /공과 주제/.test(txt(x.querySelector('.ch-wk-t'))));
    const view30 = t30.indexOf('9과 기쁜 소식을 전한 문둥병자') >= 0 && t30.indexOf('179장 복음 들고 산을 넘는 자') >= 0 && t30.indexOf('이와 같이 성령도') >= 0 && !!c1 && !!c1.querySelector('.ch-wk-h .ch-yt') && c1.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://www.youtube.com/watch?v=9rt2svPvLVU' && !!c1.querySelector('.ch-wk-h .ch-band');
    const bodyK = mk('2029-03-04', 'kinder'); await tick(260);
    const viewK = txt(bodyK).indexOf('9과 해와 달과 별을 만드신 하나님') >= 0;
    ok('순환: 2029·2030 화면 조회 — 공과·찬율·월암송·교사공과·밴드 아이콘 적용', view29 && view30 && viewK, [view29, view30, viewK, txt(body29).slice(0, 120)]);
  }

  /* --- 13-6) 공과 주제 ↔ 주암송 자동 연동: 선택하면 그 과 암송이 따라오고, 직접 고친 암송은 유지 --- */
  {
    const w = makeDom({ db: baseDb() });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    const C = w.CH;
    const l9 = C.lessonFor('2029-03-04');   /* 홀수 해 9과: 9과 무지개와 하나님의 약속 */
    const l5 = C.lessonFor('2029-02-04');   /* 홀수 해 5과 */
    ok('암송 연동: 과 마스터에 1·2과정 주암송이 붙어 있다', C.verseForTopic('elem', l9.elem, 2029) === l9.verse && l9.verse.indexOf('나의 인자는') >= 0 && C.verseForTopic('elem', l5.elem, 2029) === l5.verse && l5.verse.length > 10, [l9.elem, (C.verseForTopic('elem', l9.elem, 2029) || '').slice(0, 20)]);
    const l9e = C.lessonFor('2030-03-03');   /* 짝수 해 9과: 9과 기쁜 소식을 전한 문둥병자 */
    ok('암송 연동: 짝수 해(2과정) 과에 2과정 주암송이 붙는다', C.verseForTopic('elem', l9e.elem, 2030) === l9e.verse && l9e.verse.indexOf('아름답도다') === 0, (C.verseForTopic('elem', l9e.elem, 2030) || '').slice(0, 20));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
    C.weeklyView(body, owner, 'elem');
    await tick(260);
    btn(body, '수정하기').click(); await tick(140);
    const topicInp = body.querySelector('input[placeholder*="공과 제목"]');
    const verseBox = () => Array.from(body.querySelectorAll('.ch-wk')).find((b) => /^이번 주/.test(txt(b.querySelector('.ch-wk-t'))));
    const verseInp = () => verseBox().querySelector('textarea');
    ok('암송 연동: 이번 주 암송 칸이 수정 화면에 있다', !!verseInp() && verseInp().value.length > 10, verseInp() && verseInp().value.slice(0, 20));
    topicInp.value = l9.elem; topicInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(60);
    ok('암송 연동: 공과를 9과 무지개와 하나님의 약속으로 바꾸면 이번 주 암송도 따라 바뀐다', verseInp().value === l9.verse, [verseInp().value.slice(0, 24), l9.verse.slice(0, 24)]);
    verseInp().value = '직접 쓴 암송 말씀'; verseInp().dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    topicInp.value = l5.elem; topicInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(60);
    ok('암송 연동: 주암송을 직접 수정한 뒤에는 공과를 바꿔도 직접 입력값 유지', verseInp().value === '직접 쓴 암송 말씀', verseInp().value);
    /* 공과표에서도 같은 규칙 */
    const curform = body.querySelector('.ch-curform');
    const heads = Array.from(curform.querySelectorAll('thead th')).map(txt);
    const iVerse = heads.indexOf('암송 말씀');
    const tr = Array.from(curform.querySelectorAll('tbody tr')).find((r) => r.children[0].firstChild.value === '2026-12-20');
    ok('암송 연동(공과표): 2026-12-20 줄을 찾고 암송 열 있다', !!tr && iVerse > 0, iVerse);
    if (tr) {
      const tInp = tr.children[2].firstChild, vInp = tr.children[iVerse].firstChild;
      tInp.value = l9.elem; tInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      const autoOk = vInp.value === l9.verse;
      vInp.value = '표에서 직접 쓴 암송'; vInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
      tInp.value = l5.elem; tInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      ok('암송 연동(공과표): 공과 주제를 바꾸면 그 줄 암송이 자동 갱신, 직접 고친 줄은 유지', autoOk && vInp.value === '표에서 직접 쓴 암송', [autoOk, vInp.value]);
    }
    w.CH.ac.close();
  }


  /* --- 14-1) 유치부 1~52과 주암송 기본값 · 1년 주기 · 공과 변경 연동 --- */
  {
    const w = makeDom({ db: baseDb() });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'masters-admin.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    await tick(40);
    const C = w.CH;
    ok('유치부 암송: 52과 모두 말씀과 (책 장:절)이 있다', Array.isArray(C.VERSES_KINDER) && C.VERSES_KINDER.length === 52 && C.VERSES_KINDER.every((v) => /\([가-힣]+ \d+:\d+/.test(v)), C.VERSES_KINDER && C.VERSES_KINDER.length);
    const l1 = C.lessonFor('2027-01-03', 'kinder');
    ok('유치부 암송: 1과 친구야 안녕 — 친구는 사랑이 끊이지 아니하고 (잠 17:17)', !!l1 && l1.kinder === '1과 친구야 안녕' && l1.verse === '친구는 사랑이 끊이지 아니하고 (잠 17:17)', l1 && l1.verse);
    const l9 = C.lessonFor('2027-02-28', 'kinder');
    ok('유치부 암송: 9과 해와 달과 별을 만드신 하나님 — 창세기 1장 14절', !!l9 && l9.kinder === '9과 해와 달과 별을 만드신 하나님' && l9.verse === '하늘의 궁창에 광명이 있어 주야를 나뉘게 하라 (창 1:14)', l9 && [l9.kinder, l9.verse]);
    const l52 = C.lessonFor('2027-12-26', 'kinder');
    ok('유치부 암송: 52과 하나님 감사해요 — 너희는 감사하는 자가 되라 (골 3:15)', !!l52 && l52.kinder === '52과 하나님 감사해요' && l52.verse === '너희는 감사하는 자가 되라 (골 3:15)', l52 && [l52.kinder, l52.verse]);
    ok('유치부 암송: 1년 주기 — 2026·2029·2030년 1과도 같은 말씀', ['2026-01-04', '2029-01-07', '2030-01-06'].every((d) => { const l = C.lessonFor(d, 'kinder'); return !!l && l.kinder === '1과 친구야 안녕' && l.verse === l1.verse; }), null);
    ok('초등부 암송: div 생략 시 기존 초등부 주암송 그대로', C.lessonFor('2027-01-03').verse.indexOf('오직 심령으로 새롭게 되어') === 0 && C.lessonFor('2027-02-28').verse.indexOf('나의 인자는') >= 0, C.lessonFor('2027-01-03').verse.slice(0, 16));
    ok('유치부 암송: 공과 제목으로 그 과 암송 찾기 (verseForTopic kinder, 모든 해)', C.verseForTopic('kinder', '9과 해와 달과 별을 만드신 하나님', 2027) === C.VERSES_KINDER[8] && C.verseForTopic('kinder', '해와 달과 별을 만드신 하나님', 2030) === C.VERSES_KINDER[8] && C.verseForTopic('kinder', '1과 친구야 안녕', 2029) === C.VERSES_KINDER[0], C.verseForTopic('kinder', '9과 해와 달과 별을 만드신 하나님', 2027));
    const km9 = C.lessonMaster().find((e) => e.div === 'kinder' && e.no === '9');
    ok('유치부 암송: 공과 마스터(C.lessonMaster)의 유치부 항목에도 verse 가 붙는다', !!km9 && km9.verse === C.VERSES_KINDER[8] && C.lessonMaster().filter((e) => e.div === 'kinder' && e.verse).length === 52, km9 && km9.verse);

    /* 유치부 주일 화면: 기본 암송 표시 + 수정 화면에서 과 변경 시 암송 연동 + 기본값 저장 안 함 */
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
    w.sessionStorage.setItem('church_deeplink_applied', JSON.stringify({ tab: 'sunday', div: 'kinder', date: '2027-02-28' }));
    C.weeklyView(body, owner, 'kinder');
    await tick(280);
    ok('유치부 주일 화면: 9과 기본 주암송이 표시된다', txt(body).indexOf('9과 해와 달과 별을 만드신 하나님') >= 0 && txt(body).indexOf('하늘의 궁창에 광명이 있어 주야를 나뉘게 하라 (창 1:14)') >= 0, txt(body).slice(0, 100));
    btn(body, '수정하기').click(); await tick(160);
    const vbox = () => Array.from(body.querySelectorAll('.ch-wk')).find((b) => /^이번 주/.test(txt(b.querySelector('.ch-wk-t'))));
    const vta = () => vbox().querySelector('textarea');
    ok('유치부 주일 수정: 이번 주 암송 칸에 기본 말씀이 들어 있다', vta().value === C.VERSES_KINDER[8], vta().value.slice(0, 24));
    const kTopic = body.querySelector('input[placeholder*="공과 제목"]');
    kTopic.value = '10과 새를 만드신 하나님'; kTopic.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(60);
    ok('유치부 주일 수정: 공과 주제를 바꾸면 유치부 주암송도 따라 바뀐다', vta().value === C.VERSES_KINDER[9] && C.VERSES_KINDER[9].indexOf('새가 날으라') >= 0, vta().value);
    /* 공과표에서도 유치부 암송 열이 기본값을 갖고 과 변경에 따라온다 */
    const kcur = body.querySelector('.ch-curform');
    const kheads = Array.from(kcur.querySelectorAll('thead th')).map(txt);
    const kIv = kheads.indexOf('암송 말씀');
    const ktr = Array.from(kcur.querySelectorAll('tbody tr')).find((r) => r.children[0].firstChild.value === '2027-02-28');
    ok('유치부 공과표: 암송 말씀 열에 기본 암송이 채워진다', !!ktr && kIv > 0 && ktr.children[kIv].firstChild.value === C.VERSES_KINDER[8], ktr && ktr.children[kIv] && ktr.children[kIv].firstChild.value);
    btn(body, '수정완료').click(); await tick(320);
    const krec = (w.__db.church_week_kinder || {})['2027-02-22'] || {};   /* 2027-02-28(일)의 월요일 = 2027-02-22 */
    ok('유치부 주일 저장: 바꾼 공과 주제는 저장, 기본과 같은 주암송은 DB에 남기지 않는다', krec.topic === '10과 새를 만드신 하나님' && !krec.verseText && !krec.verse, krec);
    w.CH.ac.close();
  }

  /* --- 14-2) church_masters 오버라이드 병합 · 관리자 기본 목록 수정/복원 --- */
  {
    const db = baseDb();
    db.church_masters = {
      hymns: { '130': { title: '우리 사랑을 나누어요', url: 'https://youtu.be/OVR130' } },
      songs: { '2-11': { title: '내가 증거하노니(개정)', url: 'https://youtu.be/OVR211' } },
      lessons: {
        'kinder|9': { title: '해와 달과 별', verse: '하나님이 두 큰 광명을 만드사 (창 1:16)', teach: 'https://www.youtube.com/watch?v=OVRK9' },
        'elem|2027|9': { verse: '개정된 9과 암송 (시 1:1)' }
      }
    };
    const w = makeDom({ db });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'masters-admin.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    await tick(60);
    const C = w.CH;
    const h130 = C.hymnMaster.items().find((e) => e.kind === 'hymn' && e.no === '130');
    ok('기본 목록 병합: 찬율 130 제목·유튜브 링크가 church_masters 값으로 덮인다', !!h130 && h130.title === '우리 사랑을 나누어요' && h130.url === 'https://youtu.be/OVR130' && C.hymnUrlFor('130장 우리 사랑을 나누어요') === 'https://youtu.be/OVR130', h130);
    const s211 = C.songMaster.items().find((e) => e.code === '2-11');
    ok('기본 목록 병합: 성경노래 2-11 제목·링크 수정분 반영', !!s211 && s211.title === '내가 증거하노니(개정)' && s211.url === 'https://youtu.be/OVR211' && C.songUrlFor('2-11') === 'https://youtu.be/OVR211', s211);
    const km9 = C.lessonMaster().find((e) => e.div === 'kinder' && e.no === '9');
    ok('기본 목록 병합: 유치부 9과 제목·암송·교사공과 링크', !!km9 && km9.bare === '해와 달과 별' && km9.title === '9과 해와 달과 별' && km9.verse === '하나님이 두 큰 광명을 만드사 (창 1:16)' && km9.teach === 'https://www.youtube.com/watch?v=OVRK9' && km9.modified === true, km9);
    const lk9 = C.lessonFor('2027-02-28', 'kinder');
    ok('기본 목록 병합: 주일 lessonFor 유치부 9과에도 반영', lk9.kinder === '9과 해와 달과 별' && lk9.verse === '하나님이 두 큰 광명을 만드사 (창 1:16)', [lk9.kinder, lk9.verse]);
    const le9 = C.lessonFor('2027-02-28');
    ok('기본 목록 병합: 초등 1과정 9과 암송만 바뀌고 2과정·다른 과는 그대로', le9.verse === '개정된 9과 암송 (시 1:1)' && C.lessonFor('2028-02-27').verse.indexOf('개정된') < 0 && C.lessonFor('2027-01-03').verse.indexOf('오직 심령으로') === 0, le9.verse);
    ok('기본 목록 병합: 교사공과·암송 찾기(teachUrlForTitle·verseForTopic)에 반영', C.verseForTopic('kinder', '9과 해와 달과 별', 2027) === '하나님이 두 큰 광명을 만드사 (창 1:16)' && C.teachUrlForTitle('kinder', '9과 해와 달과 별', '9', 2027) === 'https://www.youtube.com/watch?v=OVRK9', null);
    ok('기본 목록: 변경 이력 라벨 church_masters → 기본 목록', C.logLabel('church_masters/hymns/130').cat === '기본 목록', C.logLabel('church_masters/hymns/130'));
    /* 유치부 주일 화면에도 제목·암송·교사공과 링크 아이콘 반영 */
    const wb = w.document.createElement('div'); w.document.body.appendChild(wb);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
    w.sessionStorage.setItem('church_deeplink_applied', JSON.stringify({ tab: 'sunday', div: 'kinder', date: '2027-02-28' }));
    C.weeklyView(wb, owner, 'kinder'); await tick(280);
    const wb1 = Array.from(wb.querySelectorAll('.ch-wk')).find((b) => /공과 주제/.test(txt(b.querySelector('.ch-wk-t'))));
    ok('기본 목록 병합: 주일 화면 공과 제목·암송·교사공과 유튜브 아이콘에 수정분 반영', txt(wb).indexOf('9과 해와 달과 별') >= 0 && txt(wb).indexOf('하나님이 두 큰 광명을 만드사') >= 0 && wb1.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://www.youtube.com/watch?v=OVRK9', wb1.querySelector('.ch-wk-h .ch-yt') && wb1.querySelector('.ch-wk-h .ch-yt').getAttribute('href'));

    /* 관리자 기본 목록 화면 */
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    C.mastersAdminView(body, { key: 'u_t', name: '박교사', role: 'teacher', dept: '초등부' });
    ok('기본 목록 관리: 관리자·부관리자가 아니면 막힘', txt(body).indexOf('관리자만') >= 0 && !body.querySelector('.ch-mst-item'), txt(body).slice(0, 30));
    body.textContent = '';
    C.mastersAdminView(body, owner); await tick(40);
    ok('기본 목록 관리: 화면 열림 + 카테고리 탭 3개(찬율·성경노래·공과)', !!body.querySelector('.ch-mst') && body.querySelectorAll('.ch-mst-tab').length === 3, body.querySelectorAll('.ch-mst-tab').length);
    const search = body.querySelector('.ch-mst-search');
    const setQ = (q) => { search.value = q; search.dispatchEvent(new w.Event('input', { bubbles: true })); };
    setQ('130'); await tick(20);
    let it130 = body.querySelector('.ch-mst-item[data-kind="hymns"][data-key="130"]');
    ok('기본 목록 관리: 검색 130 → 수정됨 표시·현재 값·복원 버튼 활성', !!it130 && it130.className.indexOf('mod') >= 0 && it130.querySelector('.ch-mst-title').value === '우리 사랑을 나누어요' && it130.querySelector('.ch-mst-restore').disabled === false, it130 && it130.className);
    it130.querySelector('.ch-mst-title').value = '사랑을 나누어요(새)';
    it130.querySelector('.ch-mst-url').value = 'https://youtu.be/NEW130';
    it130.querySelector('.ch-mst-save').click(); await tick(160);
    ok('기본 목록 관리: 찬율 130 수정 저장 → church_masters 저장 + 자동완성·주일 링크 즉시 반영', w.__db.church_masters.hymns['130'].title === '사랑을 나누어요(새)' && w.__db.church_masters.hymns['130'].url === 'https://youtu.be/NEW130' && C.hymnUrlFor('130') === 'https://youtu.be/NEW130' && C.hymnMaster.items().find((e) => e.no === '130').title === '사랑을 나누어요(새)', w.__db.church_masters.hymns['130']);
    it130 = body.querySelector('.ch-mst-item[data-kind="hymns"][data-key="130"]');
    it130.querySelector('.ch-mst-restore').click(); await tick(160);
    ok('기본 목록 관리: 기본값 복원 → church_masters 에서 지워지고 코드 기본값(130장 아름다운 사랑을 나눠요)으로 돌아온다', !(w.__db.church_masters.hymns || {})['130'] && C.hymnMaster.items().find((e) => e.no === '130').title === '아름다운 사랑을 나눠요' && C.hymnUrlFor('130') === w.CH_MASTER_DATA.hymns.find((h) => h[0] === 130)[2], (w.__db.church_masters.hymns || {})['130']);
    /* 성경노래: 검색 → 수정 → 복원 */
    Array.from(body.querySelectorAll('.ch-mst-tab')).find((b) => b.getAttribute('data-cat') === 'songs').click(); await tick(20);
    setQ('2-11'); await tick(20);
    let itS = body.querySelector('.ch-mst-item[data-kind="songs"][data-key="2-11"]');
    ok('기본 목록 관리: 성경노래 탭에서 2-11 찾고 수정분 표시', !!itS && itS.querySelector('.ch-mst-title').value === '내가 증거하노니(개정)', itS && itS.querySelector('.ch-mst-title').value);
    itS.querySelector('.ch-mst-title').value = '내가 증거하노니 4';
    itS.querySelector('.ch-mst-save').click(); await tick(160);
    ok('기본 목록 관리: 성경노래 수정 저장', w.__db.church_masters.songs['2-11'].title === '내가 증거하노니 4' && C.songUrlFor('2-11') === 'https://youtu.be/OVR211', w.__db.church_masters.songs['2-11']);
    // 새 성경노래 추가
    setQ(''); await tick(20);
    body.querySelector('.ch-mst-addbtn').click(); await tick(20);
    body.querySelector('.ch-mst-addno').value = '4-1';
    body.querySelector('.ch-mst-addtitle').value = '새 성경노래';
    body.querySelector('.ch-mst-addurl').value = 'https://youtu.be/NEW401';
    body.querySelector('.ch-mst-addsave').click(); await tick(160);
    ok('기본 목록 관리: 성경노래 추가(4-1) → church_masters 저장 + 자동완성에 나온다', w.__db.church_masters.songs['4-1'] && w.__db.church_masters.songs['4-1'].title === '새 성경노래' && C.songMaster.items().some((e) => e.code === '4-1' && e.url === 'https://youtu.be/NEW401'), w.__db.church_masters.songs['4-1']);
    itS = body.querySelector('.ch-mst-item[data-kind="songs"][data-key="4-1"]');
    ok('기본 목록 관리: 추가된 항목은 "추가됨" 표시', !!itS && itS.className.indexOf('added') >= 0 && itS.querySelector('.ch-mst-flag').textContent === '추가됨', itS && itS.className);
    /* 공과: 유치부 9과 수정분 확인 후 복원 */
    Array.from(body.querySelectorAll('.ch-mst-tab')).find((b) => b.getAttribute('data-cat') === 'lessons').click(); await tick(20);
    Array.from(body.querySelectorAll('.ch-mst-sub')).find((b) => b.getAttribute('data-sub') === 'kinder').click(); await tick(20);
    setQ('해와 달'); await tick(20);
    let itL = body.querySelector('.ch-mst-item[data-key="kinder|9"]');
    ok('기본 목록 관리: 공과 탭 > 유치부 > 검색으로 9과를 찾아 제목·암송·교사공과 링크를 보여 준다', !!itL && itL.querySelector('.ch-mst-title').value === '해와 달과 별' && itL.querySelector('.ch-mst-verse').value === '하나님이 두 큰 광명을 만드사 (창 1:16)' && itL.querySelector('.ch-mst-teach').value === 'https://www.youtube.com/watch?v=OVRK9' && itL.querySelector('.ch-mst-restore').disabled === false, itL && itL.querySelector('.ch-mst-title').value);
    itL.querySelector('.ch-mst-restore').click(); await tick(160);
    ok('기본 목록 관리: 공과 9과 기본값 복원 → church_masters.lessons 에서 지워지고 기본 제목·암송·링크로 돌아옴', !(w.__db.church_masters.lessons || {})['kinder|9'] && C.lessonMaster().find((e) => e.div === 'kinder' && e.no === '9').title === '9과 해와 달과 별을 만드신 하나님' && C.lessonFor('2027-02-28', 'kinder').verse === C.VERSES_KINDER[8], C.lessonMaster().find((e) => e.div === 'kinder' && e.no === '9'));
    /* 찬율 추가 → 복원(제거) */
    Array.from(body.querySelectorAll('.ch-mst-tab')).find((b) => b.getAttribute('data-cat') === 'hymns').click(); await tick(20);
    setQ(''); await tick(20);
    body.querySelector('.ch-mst-addbtn').click(); await tick(20);
    body.querySelector('.ch-mst-addno').value = '208';
    body.querySelector('.ch-mst-addtitle').value = '새 찬양';
    body.querySelector('.ch-mst-addurl').value = 'https://youtu.be/NEW208';
    body.querySelector('.ch-mst-addsave').click(); await tick(160);
    ok('기본 목록 관리: 찬율 추가(208장) → church_masters 저장 + 자동완성에 나온다', w.__db.church_masters.hymns['208'] && w.__db.church_masters.hymns['208'].title === '새 찬양' && C.hymnMaster.items().some((e) => e.kind === 'hymn' && e.no === '208' && e.url === 'https://youtu.be/NEW208'), w.__db.church_masters.hymns['208']);
    const it208 = body.querySelector('.ch-mst-item[data-kind="hymns"][data-key="208"]');
    ok('기본 목록 관리: 추가한 208장이 목록에 보인다', !!it208 && it208.className.indexOf('added') >= 0, it208 && it208.className);
    it208.querySelector('.ch-mst-restore').click(); await tick(160);
    ok('기본 목록 관리: 추가한 208장 복원(제거) → 자동완성에서도 사라진다', !(w.__db.church_masters.hymns || {})['208'] && !C.hymnMaster.items().some((e) => e.kind === 'hymn' && e.no === '208'), null);
    w.CH.ac.close();
  }

  /* --- 14-3) 주일 수정 화면 되돌리기 아이콘 버튼: 글자 없이 아이콘만, 클릭 시 그 주 기본값 복원 --- */
  {
    const db = baseDb();
    db.church_week_elem = { '2026-12-14': { sunday: '2026-12-20', topic: '내가 고친 공과', hymn: '5장 싱글 벙글', song: '2-11 내가 증거하노니 1', monthVerse: '내가 고친 월암송', updatedAt: 1 } };
    const w = makeDom({ db });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'masters-admin.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    await tick(40);
    const C = w.CH;
    const ls = C.lessonFor('2026-12-20');
    const defTopic = C.withLessonNo('새 하늘과 새 땅', '51');
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
    w.sessionStorage.setItem('church_deeplink_applied', JSON.stringify({ tab: 'sunday', div: 'elem', date: '2026-12-20' }));
    C.weeklyView(body, owner, 'elem'); await tick(280);
    btn(body, '수정하기').click(); await tick(160);
    const rbtns = Array.from(body.querySelectorAll('.ch-reset-btn'));
    ok('되돌리기 버튼: 공과·찬율·성경노래·이번 주 암송·월암송 칸 옆에 아이콘 버튼이 있다', rbtns.length >= 5 && !!body.querySelector('.ch-reset-topic') && !!body.querySelector('.ch-reset-hymn') && !!body.querySelector('.ch-reset-song') && !!body.querySelector('.ch-reset-verse-now') && !!body.querySelector('.ch-reset-month') && !!body.querySelector('.ch-reset-all'), rbtns.length);
    ok('되돌리기 버튼: 글자 없이 SVG 아이콘 모양만 (textContent 비어 있고 "기본값" 글자 없음)', rbtns.every((b) => b.textContent.trim() === '' && !!b.querySelector('svg') && b.textContent.indexOf('기본값') < 0), rbtns.map((b) => b.textContent));
    ok('되돌리기 버튼: title·aria-label 로 설명', rbtns.every((b) => b.title === '기본값으로 되돌리기' && b.getAttribute('aria-label') === '기본값으로 되돌리기'), rbtns[0] && rbtns[0].title);
    const boxOf = (re) => Array.from(body.querySelectorAll('.ch-wk')).find((b) => re.test(txt(b.querySelector('.ch-wk-t'))));
    const topicInp = () => body.querySelector('input[placeholder*="공과 제목"]');
    const hymnInp = () => body.querySelector('input[placeholder*="찬율"]');
    const songInp = () => body.querySelector('input[placeholder*="성경노래"]');
    const verseNow = () => boxOf(/^이번 주/).querySelector('textarea');
    const monthTa = () => boxOf(/월 암송/).querySelector('textarea');
    ok('되돌리기 버튼: 저장값이 기본값과 다른 항목은 활성, 같은 항목(암송)은 비활성', !body.querySelector('.ch-reset-topic').disabled && !body.querySelector('.ch-reset-hymn').disabled && !body.querySelector('.ch-reset-song').disabled && !body.querySelector('.ch-reset-month').disabled && body.querySelector('.ch-reset-verse-now').disabled === true, [body.querySelector('.ch-reset-topic').disabled, body.querySelector('.ch-reset-verse-now').disabled]);
    /* 공과 주제 되돌리기 → 순환 기본 공과 + 연동 암송·교사공과 아이콘 */
    body.querySelector('.ch-reset-topic').click(); await tick(40);
    ok('되돌리기: 공과 주제 → 그 주 순환 기본 공과로 복귀 + 버튼 비활성', topicInp().value === defTopic && body.querySelector('.ch-reset-topic').disabled === true, [topicInp().value, defTopic]);
    ok('되돌리기: 공과 주제를 되돌리면 연동 주암송도 기본으로 맞춰진다', verseNow().value === ls.verse, [verseNow().value.slice(0, 20), ls.verse.slice(0, 20)]);
    const b1 = boxOf(/공과 주제/);
    ok('되돌리기: 교사공과 유튜브 아이콘도 기본 링크로 갱신', !!b1.querySelector('.ch-wk-h .ch-yt') && b1.querySelector('.ch-wk-h .ch-yt').getAttribute('href') === C.teachUrlForTitle('elem', defTopic, '51', 2026), b1.querySelector('.ch-wk-h .ch-yt') && b1.querySelector('.ch-wk-h .ch-yt').getAttribute('href'));
    /* 찬율: 바꿨다가 되돌리기 → 기본 찬율 + 기본 링크 */
    hymnInp().value = '130장 아름다운 사랑을 나눠요'; hymnInp().dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
    ok('되돌리기: 찬율을 바꾸면 버튼 활성 + 유튜브 아이콘이 바뀐 곡 링크로', body.querySelector('.ch-reset-hymn').disabled === false && boxOf(/찬율/).querySelector('.ch-wk-h .ch-yt').getAttribute('href') === 'https://youtu.be/zd7vNcDksl0', boxOf(/찬율/).querySelector('.ch-wk-h .ch-yt').getAttribute('href'));
    body.querySelector('.ch-reset-hymn').click(); await tick(40);
    ok('되돌리기: 찬율 → 그 주 기본 찬율 제목·기본 링크로 복귀 + 버튼 비활성', hymnInp().value === ls.hymn && body.querySelector('.ch-reset-hymn').disabled === true && boxOf(/찬율/).querySelector('.ch-wk-h .ch-yt').getAttribute('href') === (ls.hymnUrl || C.hymnUrlFor(ls.hymn)), [hymnInp().value, boxOf(/찬율/).querySelector('.ch-wk-h .ch-yt').getAttribute('href')]);
    /* 성경노래 */
    songInp().value = '3-1 아무것도 염려하지 말고'; songInp().dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
    body.querySelector('.ch-reset-song').click(); await tick(40);
    ok('되돌리기: 성경노래 → 그 주 기본값(짝수 해 기본 없음)으로 복귀 + 버튼 비활성', songInp().value === (ls.song || '') && body.querySelector('.ch-reset-song').disabled === true, [songInp().value, ls.song]);
    /* 이번 주 암송 */
    verseNow().value = '직접 고친 암송'; verseNow().dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    ok('되돌리기: 암송을 고치면 이번 주 암송 버튼이 활성', body.querySelector('.ch-reset-verse-now').disabled === false, null);
    body.querySelector('.ch-reset-verse-now').click(); await tick(40);
    ok('되돌리기: 이번 주 암송 → 그 주/공과 기본 암송으로 복귀 + 버튼 비활성', verseNow().value === ls.verse && body.querySelector('.ch-reset-verse-now').disabled === true, [verseNow().value.slice(0, 16), ls.verse.slice(0, 16)]);
    /* 월암송 */
    monthTa().value = '또 고친 월암송'; monthTa().dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
    body.querySelector('.ch-reset-month').click(); await tick(40);
    ok('되돌리기: 월암송 → 그 달 기본 월암송으로 복귀 + 버튼 비활성', monthTa().value === C.monthVerseFor('2026-12-20') && body.querySelector('.ch-reset-month').disabled === true, monthTa().value.slice(0, 16));
    /* 전체 되돌리기(수정완료 옆 아이콘) */
    topicInp().value = '또 바꾼 공과'; topicInp().dispatchEvent(new w.Event('input', { bubbles: true })); await tick(20);
    hymnInp().value = '5장 싱글 벙글'; hymnInp().dispatchEvent(new w.Event('input', { bubbles: true })); await tick(20);
    body.querySelector('.ch-reset-all').click(); await tick(40);
    ok('되돌리기: 전체 버튼 한 번으로 공과·찬율·성경노래·암송·월암송 모두 기본값', topicInp().value === defTopic && hymnInp().value === ls.hymn && verseNow().value === ls.verse && monthTa().value === C.monthVerseFor('2026-12-20') && body.querySelector('.ch-reset-topic').disabled && body.querySelector('.ch-reset-hymn').disabled, [topicInp().value, hymnInp().value]);
    /* 되돌린 뒤 저장하면 DB에서 지워진다(기본값과 같은 값은 DB에 남기지 않음) */
    btn(body, '수정완료').click(); await tick(320);
    const rec = (w.__db.church_week_elem || {})['2026-12-14'] || {};
    ok('되돌리기 저장: 기본값으로 되돌린 공과·찬율·성경노래·월암송이 DB에서 지워진다', !rec.topic && !rec.hymn && !rec.song && !rec.monthVerse && !rec.verseText, rec);
    w.CH.ac.close();
  }

  /* --- 14-4) 교사 매뉴얼 탭 권한: 없음/보기/수정 (기존 회원 열람 기본) --- */
  {
    const w = makeDom({ db: baseDb() });
    ['autocomplete.js', 'modules.js', 'notice.js', 'manual.js'].forEach((f) => w.eval(read(f)));
    const C = w.CH;
    const tDefault = { key: 'u_t1', name: '박교사', role: 'teacher', dept: '초등부' };
    const tNone = { key: 'u_t2', name: '이교사', role: 'teacher', dept: '초등부', perms: { manual: 'hide' } };
    const tNone2 = { key: 'u_t3', name: '최교사', role: 'teacher', dept: '초등부', perms: { manual: 'none' } };
    const tEdit = { key: 'u_t4', name: '김교사', role: 'teacher', dept: '초등부', perms: { manual: 'edit' } };
    const sub = { key: 'u_sub', name: '김로운', role: 'subadmin', dept: '유치부' };
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    ok('매뉴얼 권한: 권한 미설정 기존 교사는 열람(view) 기본·수정 불가', C.featView(tDefault, 'manual') === true && C.featEdit(tDefault, 'manual') === false && C.canEditManual(tDefault) === false, null);
    ok('매뉴얼 권한: 「없음」으로 정하면 열람 막힘 (hide·none 둘 다)', C.featView(tNone, 'manual') === false && C.featView(tNone2, 'manual') === false && C.canEditManual(tNone) === false, null);
    ok('매뉴얼 권한: 「수정」으로 정하면 일반 교사도 추가·수정·삭제 가능', C.featView(tEdit, 'manual') === true && C.featEdit(tEdit, 'manual') === true && C.canEditManual(tEdit) === true, null);
    const ownerHidden = Object.assign({}, owner, { permAdmin: true, perms: { manual: 'hide' } });
    ok('매뉴얼 권한: 관리자·부관리자는 기본 수정, 관리자가 정한 없음은 관리자에게도 막힌다', C.canEditManual(sub) === true && C.canEditManual(owner) === true && C.featView(ownerHidden, 'manual') === false && C.canEditManual(ownerHidden) === false, null);
    ok('매뉴얼 권한: C.FEATS 에 manual 추가(teacher 바로 아래) + TAB_LABELS', C.FEATS.map((x) => x[0]).join(',') === 'sunday,event,student,teacher,manual' && C.FEATS[4][1] === '교사 매뉴얼' && C.TAB_LABELS.manual === '교사 매뉴얼', C.FEATS);
    /* 화면: 없음 회원은 차단, 수정 권한 교사는 관리 버튼, 기본은 읽기 전용 */
    const bNone = w.document.createElement('div'); w.document.body.appendChild(bNone);
    C.manualView(bNone, tNone); await tick(100);
    ok('매뉴얼 권한: 없음 회원 화면은 🔒 차단 문구만 (목록·버튼 없음)', txt(bNone).indexOf('열람 권한이 없습니다') >= 0 && !bNone.querySelector('.ch-mitem') && !bNone.querySelector('#chManualAdd'), txt(bNone).slice(0, 40));
    const bEdit = w.document.createElement('div'); w.document.body.appendChild(bEdit);
    C.manualView(bEdit, tEdit); await tick(120);
    ok('매뉴얼 권한: 수정 권한 교사는 추가·분류 관리·기본 예시 채우기 버튼이 보인다', !!bEdit.querySelector('#chManualAdd') && !!bEdit.querySelector('#chManualCatAdmin') && bEdit.querySelectorAll('.ch-mitem').length === 6, null);
    /* 실제로 추가·수정·삭제가 되는지 */
    bEdit.querySelector('#chManualSeed').click(); await tick(180);
    bEdit.querySelector('#chManualAdd').click(); await tick(40);
    bEdit.querySelector('.ch-manual-title').value = '수정권한 교사가 쓴 기준';
    bEdit.querySelector('.ch-manual-body').value = '내용입니다.';
    bEdit.querySelector('.ch-manual-save').click(); await tick(200);
    const addedByTeacher = Object.values(w.__db.church_manual || {}).find((x) => x.title === '수정권한 교사가 쓴 기준');
    ok('매뉴얼 권한: 수정 권한 교사가 새 기준을 저장(PUT)', !!addedByTeacher, addedByTeacher);
    const bDef = w.document.createElement('div'); w.document.body.appendChild(bDef);
    C.manualView(bDef, tDefault); await tick(140);
    ok('매뉴얼 권한: 열람만 하는 기존 교사는 목록은 보되 추가·수정·삭제 버튼은 없다', bDef.querySelectorAll('.ch-mitem').length >= 6 && !bDef.querySelector('#chManualAdd') && !bDef.querySelector('#chManualCatAdmin') && !bDef.querySelector('.ch-mitem-edit') && !bDef.querySelector('.ch-mitem-del'), bDef.querySelectorAll('.ch-mitem').length);
    /* 회원 권한 화면: 교사 매뉴얼 줄이 있고 없음/보기/수정 로 저장된다 */
    const w2 = makeDom({ db: baseDb() });
    const body = w2.document.createElement('div'); w2.document.body.appendChild(body);
    w2.CH.membersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }); await tick(140);
    const cardOf = (n) => Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c.querySelector('span')) === n);
    const rowOfMan = (card) => Array.from(card.querySelectorAll('.ch-permrow')).find((r) => txt(r.querySelector('.ch-permtab')) === '교사 매뉴얼');
    const kmRow = rowOfMan(cardOf('김지훈'));
    const onLv = (row) => { const b = Array.from(row.querySelectorAll('button')).find((x) => x.className.indexOf(' on') >= 0); return b ? txt(b) : ''; };
    ok('매뉴얼 권한 UI: 회원 권한 표에 「교사 매뉴얼」 줄 + 기본 단계는 보기(권한 미설정 기존 교사)', !!kmRow && onLv(kmRow) === '보기', kmRow && onLv(kmRow));
    const lyRow = rowOfMan(cardOf('김로운'));
    ok('매뉴얼 권한 UI: elem 수정 권한이 있어도 manual 이 비어 있으면 열람(보기) 기본', !!lyRow && onLv(lyRow) === '보기', lyRow && onLv(lyRow));
    Array.from(kmRow.querySelectorAll('button')).find((b) => txt(b) === '접근불가').click(); await tick(60);
    btn(body, '저장').click(); await tick(240);
    const kmRec = w2.__db.church_users.u_km;
    ok('매뉴얼 권한 UI: 「접근불가(없음)」로 저장 → perms.manual=hide, 그 회원은 매뉴얼 차단', kmRec.perms.manual === 'hide' && w2.CH.featView(kmRec, 'manual') === false && w2.CH.canEditManual(kmRec) === false, kmRec.perms);
    const kmRow2 = rowOfMan(cardOf('김지훈'));
    Array.from(kmRow2.querySelectorAll('button')).find((b) => txt(b) === '수정').click(); await tick(60);
    btn(body, '저장').click(); await tick(240);
    ok('매뉴얼 권한 UI: 「수정」으로 저장 → perms.manual=edit, 그 회원은 매뉴얼 수정 가능', w2.__db.church_users.u_km.perms.manual === 'edit' && w2.CH.canEditManual(w2.__db.church_users.u_km) === true, w2.__db.church_users.u_km.perms);
    /* hub.js: 없음 회원은 메뉴 잠금 + 매뉴얼 탭 진입 차단 */
    const db3 = baseDb();
    db3.church_users.u_km.perms = { elem: 'view', manual: 'hide' };
    const w3 = makeDom({ db: db3 });
    ['autocomplete.js', 'modules.js', 'notice.js', 'manual.js'].forEach((f) => w3.eval(read(f)));
    w3.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_km', name: '김지훈', role: 'teacher', perms: { elem: 'view', manual: 'hide' }, dept: '초등부' }));
    w3.sessionStorage.setItem('church_hub_tab', 'portal');
    w3.eval(read('hub.js')); await tick(100);
    const root3 = w3.document.getElementById('deptLauncher');
    const mItem = Array.from(root3.querySelectorAll('.ch-menu-item')).find((b) => txt(b).indexOf('교사 매뉴얼') >= 0);
    ok('매뉴얼 권한: hub 메뉴에서 없음 회원은 🔒 잠금 표시', !!mItem && mItem.className.indexOf('locked') >= 0 && txt(mItem).indexOf('🔒') >= 0, mItem && txt(mItem));
    mItem.click(); await tick(80);
    ok('매뉴얼 권한: 잠긴 메뉴를 누르면 접근 권한 안내만 (화면 이동 안 함)', w3.__alerts.some((x) => x.indexOf('접근 권한이 없습니다') >= 0) && !root3.querySelector('.ch-manual'), w3.__alerts);
    /* 저장된 탭이 manual 이어도 없음 회원은 부서 선택으로 돌아간다 */
    w3.sessionStorage.setItem('church_hub_tab', 'manual');
    w3.eval(read('hub.js')); await tick(80);
    ok('매뉴얼 권한: 없음 회원은 매뉴얼 탭 상태로 들어와도 차단(홈으로)', !w3.document.getElementById('deptLauncher').querySelector('.ch-manual') && !!w3.document.getElementById('deptLauncher').querySelector('.ch-depts'), null);
    /* 수정 권한 교사는 메뉴 잠금 없이 매뉴얼 열람·수정 */
    const db4 = baseDb();
    db4.church_users.u_km.perms = { elem: 'view', manual: 'edit' };
    const w4 = makeDom({ db: db4 });
    ['autocomplete.js', 'modules.js', 'notice.js', 'manual.js'].forEach((f) => w4.eval(read(f)));
    w4.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_km', name: '김지훈', role: 'teacher', perms: { elem: 'view', manual: 'edit' }, dept: '초등부' }));
    w4.sessionStorage.setItem('church_hub_tab', 'manual');
    w4.eval(read('hub.js')); await tick(120);
    ok('매뉴얼 권한: 수정 권한 교사는 hub 매뉴얼 탭에서 추가 버튼까지 열린다', !!w4.document.getElementById('deptLauncher').querySelector('.ch-manual') && !!w4.document.getElementById('deptLauncher').querySelector('#chManualAdd'), null);
  }

  /* --- 14-5) 교사 매뉴얼 분류 추가·이름 변경·삭제 + 항목 연동 --- */
  {
    const w = makeDom({ db: baseDb() });
    ['autocomplete.js', 'manual.js'].forEach((f) => w.eval(read(f)));
    const C = w.CH;
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    C.manualView(body, owner); await tick(120);
    /* 기본 분류 6개 + 전체 칩 */
    const chipNames = () => Array.from(body.querySelectorAll('.ch-manual-cat')).map(txt);
    ok('매뉴얼 분류: 기본 분류 6개가 필터 칩으로 보인다', ['전체', '예배·출석', '달란트', '회계·영수증', '교사 역할', '안전·행사'].every((x) => chipNames().indexOf(x) >= 0), chipNames());
    body.querySelector('#chManualSeed').click(); await tick(200);
    ok('매뉴얼 분류: 기본 예시 6개 저장', Object.keys(w.__db.church_manual || {}).length === 6, Object.keys(w.__db.church_manual || {}).length);
    /* 분류 관리 열기 */
    body.querySelector('#chManualCatAdmin').click(); await tick(40);
    ok('매뉴얼 분류: ⚙ 분류 관리 → 분류별 이름 입력·이름 변경·삭제 버튼', body.querySelectorAll('.ch-manual-catadmin .ch-cat-row').length === 5 && body.querySelectorAll('.ch-cat-rename').length === 5 && body.querySelectorAll('.ch-cat-del').length === 5, body.querySelectorAll('.ch-cat-row').length);
    /* 분류 추가 */
    body.querySelector('.ch-cat-new').value = '찬양팀';
    body.querySelector('.ch-cat-add').click(); await tick(120);
    const savedCats = Object.values(w.__db.church_manual_cats || {});
    const newCat = savedCats.find((c) => c.name === '찬양팀');
    ok('매뉴얼 분류: 새 분류 「찬양팀」 추가 → church_manual_cats 저장 + 필터 칩에 즉시 표시', !!newCat && chipNames().indexOf('찬양팀') >= 0, chipNames());
    /* 항목 추가 모달(분류 선택)에 새 분류가 나온다 */
    body.querySelector('#chManualAdd').click(); await tick(40);
    const opts = Array.from(body.querySelector('.ch-manual-catsel').options).map((o) => o.textContent);
    ok('매뉴얼 분류: 기준 추가/수정의 분류 선택 칸에 새 분류가 나온다', opts.indexOf('찬양팀') >= 0, opts);
    body.querySelector('.ch-manual-title').value = '찬양팀 모임';
    body.querySelector('.ch-manual-body').value = '찬양팀은 주일 9시에 모입니다.';
    body.querySelector('.ch-manual-catsel').value = newCat.id;
    body.querySelector('.ch-manual-save').click(); await tick(200);
    const itemNew = Object.values(w.__db.church_manual || {}).find((x) => x.title === '찬양팀 모임');
    ok('매뉴얼 분류: 새 분류로 기준 저장 → 그 분류 id 로 저장된다', !!itemNew && itemNew.cat === newCat.id, itemNew);
    /* 분류 이름 변경 → 기존 항목의 분류 표시도 새 이름으로 바뀐다 */
    const talRow = body.querySelector('.ch-cat-row[data-cat-id="talent"]');
    talRow.querySelector('.ch-cat-name').value = '달란트와 상점';
    talRow.querySelector('.ch-cat-rename').click(); await tick(120);
    ok('매뉴얼 분류: 분류 이름 변경 → church_manual_cats.name 갱신 + 필터 칩 이름 변경', w.__db.church_manual_cats.talent.name === '달란트와 상점' && chipNames().indexOf('달란트와 상점') >= 0 && chipNames().indexOf('달란트') < 0, chipNames());
    const cardTal = Array.from(body.querySelectorAll('.ch-mitem')).find((c) => txt(c).indexOf('달란트 지급과 사용') >= 0);
    ok('매뉴얼 분류: 이름을 바꾼 분류에 속한 기존 항목의 분류 표시도 새 이름으로 바뀐다', !!cardTal && txt(cardTal.querySelector('.ch-mitem-cat')) === '달란트와 상점' && w.__db.church_manual['tpl-talent'].cat === 'talent', cardTal && txt(cardTal.querySelector('.ch-mitem-cat')));
    /* 분류 삭제(항목이 있는 분류) → 확인 후 「기타」로 안전 이동 */
    const newRow = Array.from(body.querySelectorAll('.ch-cat-row')).find((r) => r.getAttribute('data-cat-id') === newCat.id);
    newRow.querySelector('.ch-cat-del').click(); await tick(200);
    ok('매뉴얼 분류: 항목이 있는 분류 삭제 → 항목이 「기타」 분류로 옮겨지고 분류가 지워진다', !w.__db.church_manual_cats[newCat.id] && w.__db.church_manual_cats.etc && w.__db.church_manual_cats.etc.name === '기타' && w.__db.church_manual[itemNew.id].cat === 'etc' && chipNames().indexOf('찬양팀') < 0 && chipNames().indexOf('기타') >= 0, { cats: Object.values(w.__db.church_manual_cats || {}).map((c) => c.name), item: w.__db.church_manual[itemNew.id] });
    const cardMoved = Array.from(body.querySelectorAll('.ch-mitem')).find((c) => txt(c).indexOf('찬양팀 모임') >= 0);
    ok('매뉴얼 분류: 옮겨진 항목 카드의 분류 표시가 「기타」로 보인다', !!cardMoved && txt(cardMoved.querySelector('.ch-mitem-cat')) === '기타', cardMoved && txt(cardMoved.querySelector('.ch-mitem-cat')));
    ok('매뉴얼 분류: 새 분류 필터에 옮겨진 항목이 보인다', (() => { Array.from(body.querySelectorAll('.ch-manual-cat')).find((b) => txt(b) === '기타').click(); return true; })(), null);
    await tick(20);
    ok('매뉴얼 분류: 「기타」 필터에 찬양팀 모임 항목', body.querySelectorAll('.ch-mitem').length === 1 && txt(body.querySelector('.ch-mitem-t')) === '찬양팀 모임', Array.from(body.querySelectorAll('.ch-mitem-t')).map(txt));
    /* 빈 분류 삭제 */
    Array.from(body.querySelectorAll('.ch-manual-cat')).find((b) => txt(b) === '전체').click(); await tick(20);
    const safeRow = body.querySelector('.ch-cat-row[data-cat-id="safety"]');
    safeRow.querySelector('.ch-cat-del').click(); await tick(160);
    ok('매뉴얼 분류: 비어 있는 분류는 바로 삭제된다', !w.__db.church_manual_cats.safety && chipNames().indexOf('안전·행사') < 0, chipNames());
    /* 저장된 분류가 다음 로드에 유지된다 (새 화면 인스턴스) */
    const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
    C.manualView(body2, owner); await tick(140);
    const chips2 = Array.from(body2.querySelectorAll('.ch-manual-cat')).map(txt);
    ok('매뉴얼 분류: 저장된 분류(church_manual_cats)가 다시 열어도 유지된다', chips2.indexOf('달란트와 상점') >= 0 && chips2.indexOf('기타') >= 0 && chips2.indexOf('안전·행사') < 0, chips2);
  }

  /* --- 14-6) 담당자 이름 자동완성: 부서별 교사 명단 (초성·이름) --- */
  {
    const db = baseDb();
    db.church_teachers = clone(TEACHERS);
    db.church_teachers.tk3 = { dept: 'kinder', grade: '6세반', name: '한우리' };
    const w = makeDom({ db });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'masters-admin.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    await tick(40);
    const C = w.CH;
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
    const acList = () => w.document.querySelector('.ch-ac-list');
    const acTexts = () => Array.from(acList().querySelectorAll('.ch-ac-item')).map(txt);
    /* 초등부: 담당자 이름 칸에 초성 ㅇㅎㅇ → 위하영(초등부)만, 김로운(유치부)은 안 나온다 */
    const bE = w.document.createElement('div'); w.document.body.appendChild(bE);
    w.sessionStorage.setItem('church_deeplink_applied', JSON.stringify({ tab: 'sunday', div: 'elem', date: '2026-12-20' }));
    C.weeklyView(bE, owner, 'elem'); await tick(280);
    btn(bE, '수정하기').click(); await tick(160);
    const staffBox = () => Array.from(bE.querySelectorAll('.ch-wk')).find((b) => /기능 담당자/.test(txt(b.querySelector('.ch-wk-t'))));
    const nameInpE = staffBox().querySelectorAll('input')[1];
    ok('담당자 자동완성: 수정 화면 담당자 이름 칸에 자동완성이 연결돼 있다', !!nameInpE && !!nameInpE.__chAc, nameInpE && nameInpE.value);
    nameInpE.value = 'ㅇㅎㅇ'; nameInpE.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
    ok('담당자 자동완성(초등부): 초성 ㅇㅎㅇ → 초등부 교사 위하영만 나온다', !!acList() && acTexts().some((t) => t.indexOf('위하영') >= 0) && !acTexts().some((t) => t.indexOf('김로운') >= 0), acTexts());
    C.ac.close();
    nameInpE.value = 'ㄱㄹㅇ'; nameInpE.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
    ok('담당자 자동완성(초등부): 유치부 교사 김로운은 초등부 후보에 없고 빈 목록은 숨긴다', !acList(), acList() && acTexts());
    C.ac.close();
    /* 공과표 담당 교사 열에도 연결 */
    const cur = bE.querySelector('.ch-curform');
    const tr = cur.querySelector('tbody tr');
    const 담당칸 = tr.children[3].firstChild;
    ok('담당자 자동완성: 공과·담당자표 담당 교사 열에도 연결', !!담당칸.__chAc && tr.children[4].firstChild && !!tr.children[4].firstChild.__chAc, null);
    담당칸.value = 'ㅅㅌㅇ'; 담당칸.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
    ok('담당자 자동완성(공과표·초등부): ㅅㅌㅇ → 손탁안', !!acList() && acTexts().some((t) => t.indexOf('손탁안') >= 0) && !acTexts().some((t) => t.indexOf('정행아') >= 0), acTexts());
    C.ac.close();
    /* 유치부: ㄱㄹㅇ → 김로운(유치부), 위하영(초등부)은 안 나온다 */
    const bK = w.document.createElement('div'); w.document.body.appendChild(bK);
    w.sessionStorage.setItem('church_deeplink_applied', JSON.stringify({ tab: 'sunday', div: 'kinder', date: '2027-02-28' }));
    C.weeklyView(bK, owner, 'kinder'); await tick(280);
    btn(bK, '수정하기').click(); await tick(160);
    const staffBoxK = Array.from(bK.querySelectorAll('.ch-wk')).find((b) => /기능 담당자/.test(txt(b.querySelector('.ch-wk-t'))));
    const nameInpK = staffBoxK.querySelectorAll('input')[1];
    nameInpK.value = 'ㄱㄹㅇ'; nameInpK.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
    ok('담당자 자동완성(유치부): 초성 ㄱㄹㅇ → 유치부 교사 김로운만 나온다', !!acList() && acTexts().some((t) => t.indexOf('김로운') >= 0) && !acTexts().some((t) => t.indexOf('위하영') >= 0), acTexts());
    C.ac.close();
    nameInpK.value = 'ㅈㅎㅇ'; nameInpK.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
    ok('담당자 자동완성(유치부): 초등부 교사 정행아는 유치부 후보에 없고 빈 목록은 숨긴다', !acList(), acList() && acTexts());
    C.ac.close();
    const curK = bK.querySelector('.ch-curform');
    const trK = curK.querySelector('tbody tr');
    ok('담당자 자동완성(공과표·유치부): 담당 열에 부서 교사 자동완성 연결', !!trK.children[3].firstChild.__chAc, null);
    trK.children[3].firstChild.value = 'ㅎㅇㄹ'; trK.children[3].firstChild.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
    ok('담당자 자동완성(공과표·유치부): ㅎㅇㄹ → 한우리', !!acList() && acTexts().some((t) => t.indexOf('한우리') >= 0), acTexts());
    C.ac.close();
  }

  /* --- 15-1) 장기결석 학생은 달란트 지급에서 제외·잠금 --- */
  {
    const db = baseDb();
    db.church_stu_elem.s2.lta = '2020-01-01';   /* 장기결석 지정 */
    db.church_tal_elem = {};
    const w = makeDom({ db, now: '2026-12-20T12:00:00+09:00' });   /* 1226-28: 달란트 날짜 잠금 — 기본 주일 당일 */
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', scope: 'all', perms: { elem: 'edit', student: 'edit' } }, 'elem');
    await tick(260);
    stuTab(body, '달란트 지급').click(); await tick(220);
    const rowOf = (id) => body.querySelector('tr[data-sid="' + id + '"]');
    const r2 = rowOf('s2');
    ok('장기결석 달란트: 표에서 잠금(💤) 표시', !!r2 && r2.className.indexOf('tal-abs') >= 0 && txt(r2).indexOf('💤') >= 0, r2 && r2.className);
    const btns2 = r2 ? Array.from(r2.querySelectorAll('button.aw')) : [];
    ok('장기결석 달란트: 지급 버튼 모두 비활성', btns2.length > 0 && btns2.every((b) => b.disabled), btns2.map((b) => b.disabled));
    const inputs2 = r2 ? Array.from(r2.querySelectorAll('input')) : [];
    ok('장기결석 달란트: 입력칸도 모두 비활성', inputs2.length > 0 && inputs2.every((i) => i.disabled), inputs2.map((i) => i.disabled));
    const before = JSON.stringify(w.__db.church_tal_elem || {});
    if (btns2[1]) { btns2[1].click(); await tick(160); }
    ok('장기결석 달란트: 눌러도 지급되지 않음', JSON.stringify(w.__db.church_tal_elem || {}) === before, w.__db.church_tal_elem);
    const r1 = rowOf('s1');
    ok('장기결석 달란트: 정상 학생은 그대로 지급 가능', !!r1 && r1.className.indexOf('tal-abs') < 0 && Array.from(r1.querySelectorAll('button.aw')).filter((b) => !b.disabled).length > 0, r1 && r1.className);
    ok('장기결석 달란트: 잠금 안내 줄', txt(body).indexOf('장기 결석 1명') >= 0, txt(body).slice(-140));
    /* 출석 연동 자동 지급(전체 출석)에서도 장기결석 학생은 빠진다 */
    stuTab(body, '출석체크').click(); await tick(180);
    const allAtt = Array.from(body.querySelectorAll('button')).find((b) => txt(b).indexOf('전체 출석') >= 0);
    ok('장기결석 달란트: 출석체크에 전체 출석 버튼', !!allAtt, Array.from(body.querySelectorAll('button')).map(txt).slice(0, 12));
    if (allAtt) { allAtt.click(); await tick(320); }
    const talWeeks = Object.keys(w.__db.church_tal_elem || {});
    const talWeekRec = talWeeks.length ? (w.__db.church_tal_elem[talWeeks[0]] || {}) : {};
    ok('장기결석 달란트: 출석 연동 지급에서 장기결석 학생은 빠짐', !!talWeekRec.s1 && !talWeekRec.s2, talWeekRec);
  }

  /* --- 15-2) 출석현황 그래프·출석률도 「자기 반만」 기준 --- */
  {
    const db = baseDb();
    db.church_att_elem = { '2026-12-06': { s1: true, s2: true }, '2026-12-13': { s1: true }, '2026-12-20': { s1: true } };
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    /* 보기(viewer) 회원도 「내 반만」이면 자기 반만 */
    const vw = { key: 'u_v', name: '한보기', role: 'viewer', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'view', student: 'view' } };
    w.__db.church_users.u_v = clone(vw);
    w.CH.studentsView(body, vw, 'elem');
    await tick(260);
    stuTab(body, '출석현황').click(); await tick(220);
    const t = txt(body);
    ok('출석현황 그래프: 보기 회원도 자기 반만 (다른 반 학생 없음)', t.indexOf('김은후') < 0 && body.innerHTML.indexOf('김은후') < 0, t.slice(0, 140));
    ok('출석현황 그래프: 출석률·요약도 자기 반 기준(학생 1명)', t.indexOf('학생 1명') >= 0 && t.indexOf('출석률 100%') >= 0, t.slice(0, 240));
    const pickS = body.querySelector('.ch-stu-pick');
    ok('출석현황 그래프: 반 고르기에 다른 반이 없음', !!pickS && !Array.from(pickS.options).some((o) => o.textContent.indexOf('5,6학년') >= 0), pickS ? Array.from(pickS.options).map((o) => o.textContent) : null);
    const barTitles = Array.from(body.querySelectorAll('div[title]')).map((d) => d.getAttribute('title')).filter((x) => x && x.indexOf('출석 ') >= 0);
    const barSum = barTitles.reduce((a, x) => a + (Number((/출석 (\d+)명/.exec(x) || [0, 0])[1]) || 0), 0);
    ok('출석현황 그래프: 추이 막대도 자기 반 인원만 합산(연간 3회)', barTitles.length > 0 && barSum === 3, { barSum, barTitles: barTitles.slice(-3) });
    /* 담당 교사도 같은 기준 */
    const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
    const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit', student: 'edit' } };
    w.__db.church_users.u_t3 = clone(t3);
    w.CH.studentsView(body2, t3, 'elem');
    await tick(260);
    stuTab(body2, '출석현황').click(); await tick(220);
    ok('출석현황 그래프: 담당 교사도 자기 반만', txt(body2).indexOf('김은후') < 0 && txt(body2).indexOf('학생 1명') >= 0, txt(body2).slice(0, 200));
  }

  /* --- 15-3) 개선 건의: 익명/실명 저장 + 관리자 확인·상태·삭제 --- */
  {
    const db = baseDb();
    const w = makeDom({ db });
    w.eval(read('feedback.js'));
    const wrapEl = w.document.createElement('div');
    const navEl = w.document.createElement('div'); navEl.className = 'ch-nav';
    wrapEl.appendChild(navEl); w.document.body.appendChild(wrapEl);
    const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit', student: 'edit' } };
    w.CH.feedbackBar(wrapEl, t3);
    const fbBtn = w.document.getElementById('chFbBtn');
    ok('개선 건의: 버튼이 부서줄(.ch-nav)에 들어감', !!fbBtn && fbBtn.parentNode.parentNode === navEl && txt(fbBtn).indexOf('개선 건의') >= 0, fbBtn && txt(fbBtn));
    fbBtn.click(); await tick(120);
    const ov1 = w.document.getElementById('chFbOverlay');
    ok('개선 건의: 누구나 쓰는 팝업(제목·내용·익명 체크)', !!ov1 && !!ov1.querySelector('#chFbTitle') && !!ov1.querySelector('#chFbBody') && !!ov1.querySelector('#chFbAnon'), null);
    ok('개선 건의: 일반 교사에게는 받은 건의 탭이 없다', !!ov1 && !ov1.querySelector('#chFbTab-list'), null);
    ov1.querySelector('#chFbTitle').value = '달란트 표 글씨가 작아요';
    ov1.querySelector('#chFbBody').value = '휴대폰에서 달란트 표 글씨가 작아서 잘 안 보입니다.';
    ov1.querySelector('#chFbAnon').checked = true;
    btn(ov1, '보내기').click(); await tick(260);
    const recs = Object.values(w.__db.church_feedback || {});
    ok('개선 건의: 익명 저장(이름 익명 · 작성자 키 없음)', recs.length === 1 && recs[0].name === '익명' && recs[0].anon === true && !recs[0].by, recs);
    ok('개선 건의: 보내면 팝업이 닫힌다', !w.document.getElementById('chFbOverlay'), null);
    ok('개선 건의: 익명은 변경 이력(church_log)에도 이름을 남기지 않음', !w.__calls.some((c) => c.m === 'POST' && String(c.p).indexOf('church_log') === 0), w.__calls.filter((c) => c.m === 'POST').map((c) => c.p));
    /* 실명으로 보내기 */
    fbBtn.click(); await tick(120);
    const ov2 = w.document.getElementById('chFbOverlay');
    ov2.querySelector('#chFbTitle').value = '출석체크 반 순서';
    ov2.querySelector('#chFbBody').value = '반 순서를 바꿀 수 있으면 좋겠습니다.';
    btn(ov2, '보내기').click(); await tick(260);
    const recs2 = Object.values(w.__db.church_feedback || {});
    const real = recs2.find((r) => r.title === '출석체크 반 순서') || {};
    ok('개선 건의: 익명을 풀면 로그인한 이름으로 저장', real.name === '위하영' && real.anon === false, real);
    ok('개선 건의: 두 건이 모두 저장됨', recs2.length === 2, recs2.length);
    ok('개선 건의: 변경 이력 라벨 church_feedback → 개선 건의', (() => { const L = w.CH.logLabel('church_feedback/f1'); return L && L.cat === '개선 건의'; })(), w.CH.logLabel('church_feedback/f1'));
    /* 관리자: 받은 건의 보기 → 확인 → 완료 → 삭제 */
    const w2 = makeDom({ db: clone(w.__db) });
    w2.eval(read('feedback.js'));
    const wrap2 = w2.document.createElement('div'); const nav2 = w2.document.createElement('div'); nav2.className = 'ch-nav';
    wrap2.appendChild(nav2); w2.document.body.appendChild(wrap2);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit' } };
    w2.CH.feedbackBar(wrap2, owner);
    w2.document.getElementById('chFbBtn').click(); await tick(120);
    const ovA = w2.document.getElementById('chFbOverlay');
    ok('개선 건의(관리자): 받은 건의 탭이 있다', !!ovA && !!ovA.querySelector('#chFbTab-list'), null);
    ovA.querySelector('#chFbTab-list').click(); await tick(260);
    const listTxt = txt(ovA);
    ok('개선 건의(관리자): 받은 건의 2건 표시', listTxt.indexOf('받은 건의 2건') >= 0, listTxt.slice(0, 160));
    ok('개선 건의(관리자): 익명 건의는 「익명」으로 보임', listTxt.indexOf('익명') >= 0 && listTxt.indexOf('위하영') >= 0, listTxt.slice(0, 200));
    const itemOf = (title) => Array.from(ovA.querySelectorAll('.ch-fb-item')).find((i) => txt(i.querySelector('.ch-fb-title')) === title);
    const itAnon = itemOf('달란트 표 글씨가 작아요');
    ok('개선 건의(관리자): 건의 내용이 보인다', !!itAnon && txt(itAnon).indexOf('휴대폰에서 달란트 표 글씨가 작아서') >= 0, itAnon && txt(itAnon));
    const stBtn = (it, label) => Array.from(it.querySelectorAll('button')).find((b) => txt(b).indexOf(label) >= 0);
    stBtn(itAnon, '확인').click(); await tick(260);
    const anonId = itAnon.getAttribute('data-fbid');
    ok('개선 건의(관리자): 「확인」 상태 저장', (w2.__db.church_feedback[anonId] || {}).status === 'check', w2.__db.church_feedback[anonId]);
    stBtn(itemOf('달란트 표 글씨가 작아요'), '완료').click(); await tick(260);
    ok('개선 건의(관리자): 「완료」 상태 저장', (w2.__db.church_feedback[anonId] || {}).status === 'done', w2.__db.church_feedback[anonId]);
    ok('개선 건의(관리자): 완료 뒤에도 익명 이름 그대로', txt(itemOf('달란트 표 글씨가 작아요')).indexOf('익명') >= 0, txt(itemOf('달란트 표 글씨가 작아요')));
    stBtn(itemOf('출석체크 반 순서'), '삭제').click(); await tick(260);
    ok('개선 건의(관리자): 「삭제」하면 목록·DB에서 지워짐', !Object.values(w2.__db.church_feedback || {}).some((r) => r.title === '출석체크 반 순서') && txt(ovA).indexOf('받은 건의 1건') >= 0, Object.keys(w2.__db.church_feedback || {}));
    /* 메인(유초등부 메뉴) 화면: 📢 전체공지 바로 옆 */
    const w3 = makeDom({ db: baseDb() });
    w3.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }));
    w3.sessionStorage.setItem('church_hub_tab', 'portal');
    ['notice.js', 'feedback.js', 'hub.js'].forEach((f) => w3.eval(read(f)));
    await tick(200);
    const nav3 = w3.document.querySelector('.ch-nav');
    const nk = nav3 ? Array.from(nav3.children).map((c) => txt(c)) : [];
    const iNotice = nk.findIndex((x) => x.indexOf('전체공지') >= 0);
    const iFb = nk.findIndex((x) => x.indexOf('개선 건의') >= 0);
    ok('개선 건의: 메인 화면에서 📢 전체공지 바로 옆에 놓임', iNotice >= 0 && iFb === iNotice + 1, nk);
    const iFbEl = nav3 ? w3.document.getElementById('chFbBtn') : null;
    ok('개선 건의: 메인 화면 버튼이 부서줄 안에 있음', !!iFbEl && nav3.contains(iFbEl), !!iFbEl);
  }

  /* --- 15-4) 학생 명단: 학년 올리기 제거 · 관리자 삭제/전체 수정 · 추가 버튼 위치 --- */
  {
    const w = makeDom({ db: baseDb() });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.studentsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', scope: 'all', perms: { elem: 'edit', student: 'edit' } }, 'elem');
    await tick(240);
    btn(body, '학생 명단').click(); await tick(180);
    ok('학생 명단: 「학년 올리기」 버튼이 없다', !btn(body, '학년 올리기') && read('students.js').indexOf('학년 올리기') < 0, null);
    const addB = body.querySelector('#chStuAdd');
    ok('학생 명단(관리자): 「+ 학생 추가」가 「전체 반」 줄 옆에 있음', !!addB && !!addB.parentNode && addB.parentNode.className === 'ch-drow-add' && !!addB.parentNode.querySelector('.ch-stu-pick'), addB && addB.parentNode.className);
    ok('학생 명단(관리자): 반 머리글마다 붙던 추가 버튼은 없음', !Array.from(body.querySelectorAll('div')).some((d) => (d.getAttribute('style') || '').indexOf('--d-head') >= 0 && txt(d).indexOf('+ 학생 추가') >= 0), null);
    ok('학생 명단(관리자): 「📋 일괄」 버튼이 「+ 학생 추가」 왼쪽에 있음', (() => { const bk = body.querySelector('#chStuBulk'); if (!bk || !addB || bk.parentNode !== addB.parentNode) return false; const kids = Array.from(addB.parentNode.children); return txt(bk) === '📋 일괄' && kids.indexOf(bk) === kids.indexOf(addB) - 1; })(), null);
    ok('학생 명단(관리자): 별도 줄 ch-roster-bar 가 사라짐', body.querySelectorAll('.ch-roster-bar').length === 0 && !btn(body, '엑셀 일괄 등록'), null);
    const cardOwner = Array.from(body.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf('이예승') >= 0);
    const oBtns = cardOwner ? Array.from(cardOwner.querySelectorAll('.ch-stu-acts button')).map((b) => b.title || txt(b)) : [];
    ok('학생 명단(관리자): 전 학생 수정·삭제·장기결석 가능', oBtns.indexOf('수정') >= 0 && oBtns.indexOf('삭제') >= 0 && oBtns.some((x) => x.indexOf('장기결석') >= 0), oBtns);
    const otherCard = Array.from(body.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf('김은후') >= 0);
    ok('학생 명단(관리자): 다른 반 학생도 수정 가능', !!otherCard && Array.from(otherCard.querySelectorAll('.ch-stu-acts button')).some((b) => b.title === '수정'), otherCard ? Array.from(otherCard.querySelectorAll('.ch-stu-acts button')).map((b) => b.title) : null);
    /* + 학생 추가 → 팝업이 뜨고 지금 고른 반이 기본 */
    addB.click(); await tick(140);
    const ov = w.document.body.lastChild;
    ok('학생 추가: 팝업이 뜨고 반 고르기(관리자는 전체)', !!ov && txt(ov).indexOf('학생 추가') >= 0 && ov.querySelectorAll('select option').length === 3, ov ? txt(ov).slice(0, 40) : null);
    btn(ov, '취소').click(); await tick(80);
  }

  /* --- 15-5) 1218-82 학생관리 공백 축소·버튼 정리 8건 --- */
  {
    const db = baseDb();
    const nowD = new Date(), Y = nowD.getFullYear(), HNow = nowD.getMonth() < 6 ? 1 : 2;
    db.church_att_elem = {
      [Y + '-01-11']: { s1: true },
      [Y + '-07-12']: { s1: true, s2: true },
      [Y + '-12-13']: { s1: true }
    };
    db.church_tal_elem = {
      [Y + '-07-12']: { s1: { att: 1, verse: 2 } },
      [Y + '-12-13']: { s2: { att: 1 } }
    };
    const w = makeDom({ db });
    w.eval(read('grid.js'));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', scope: 'all', perms: { elem: 'edit', student: 'edit' } };
    w.CH.studentsView(body, owner, 'elem'); await tick(240);

    /* 1) CSV 영어 제거 + 출석현황 버튼 한 줄 */
    stuTab(body, '출석현황').click(); await tick(200);
    const statLabels = Array.from(body.querySelectorAll('.ch-stat-acts .ch-btn')).map(txt);
    ok('1218-82 (1) 출석현황 버튼: ⬇ 출석기록 · ⬇ 학생통계 · 📊 리포트', statLabels.join('|') === '⬇ 출석기록|⬇ 학생통계|📊 리포트', statLabels);
    ok('1218-82 (1) 출석현황에 CSV 영어가 남지 않음', txt(body).indexOf('CSV') < 0, txt(body).slice(0, 200));
    ok('1218-82 (1) 버튼 줄은 한 줄(nowrap) 클래스', !!body.querySelector('.ch-stat-acts') && /\.ch-stat-acts \{[^}]*nowrap/.test(read('hub.css')), null);
    /* 리포트 팝업의 받기 버튼 */
    Array.from(body.querySelectorAll('.ch-stat-acts .ch-btn')).find((b) => txt(b) === '📊 리포트').click(); await tick(140);
    const repOv = w.document.body.lastChild;
    ok('1218-82 (1) 통계 리포트 팝업 버튼 ⬇ 받기', !!repOv && Array.from(repOv.querySelectorAll('button')).some((b) => txt(b) === '⬇ 받기') && txt(repOv).indexOf('통계 CSV') < 0, txt(repOv).slice(0, 160));
    btn(repOv, '닫기').click(); await tick(80);

    /* 2) 출석입력 미입력반 카드 기본 접힘 → 펼침 → 접힘 */
    ok('1218-82 (2) 미입력반 카드는 기본 접힘(▾)', (() => { const h = body.querySelector('.ch-miss-hd'); return !!h && txt(h).indexOf('▾') >= 0 && body.querySelectorAll('.ch-miss-card button.ch-btn.sm:not(.ch-miss-tg)').length === 0; })(), body.querySelector('.ch-miss-hd') && txt(body.querySelector('.ch-miss-hd')));
    body.querySelector('.ch-miss-hd').click(); await tick(160);
    ok('1218-82 (2) 헤더를 누르면 펼쳐짐(▴ + 반 버튼)', txt(body.querySelector('.ch-miss-tg')) === '▴' && body.querySelectorAll('.ch-miss-card button.ch-btn.sm:not(.ch-miss-tg)').length > 0, txt(body.querySelector('.ch-miss-card') || body).slice(0, 160));
    body.querySelector('.ch-miss-tg').click(); await tick(160);
    ok('1218-82 (2) 다시 누르면 접힘(▾)', txt(body.querySelector('.ch-miss-tg')) === '▾' && body.querySelectorAll('.ch-miss-card button.ch-btn.sm:not(.ch-miss-tg)').length === 0, null);

    /* 3) 출석현황 기간 단위 연·반·분·월 + 상단 날짜 줄 좌측 한 줄 */
    const drowS = body.querySelector('.ch-drow-stat');
    const seg = drowS && drowS.querySelector('.ch-drow-l .ch-stat-seg');
    const segLabels = seg ? Array.from(seg.querySelectorAll('button')).map(txt) : [];
    ok('1218-82 (3) 기간 단위 연·반·분·월 4개가 날짜 줄 왼쪽에 한 줄', segLabels.join('|') === '연|반|분|월' && body.querySelectorAll('.ch-stu-filt > *').length === 1, segLabels);
    ok('1218-82 (3) 아래 별도 기간 줄이 사라짐(필터 줄 1개)', body.querySelectorAll('.ch-stu-filt > div').length === 1, body.querySelectorAll('.ch-stu-filt > div').length);
    /* 반기 버튼 */
    Array.from(seg.querySelectorAll('button')).find((b) => txt(b) === '반').click(); await tick(200);
    const hName = HNow === 1 ? '상반기' : '하반기';
    ok('1218-82 (3) 반기 모드 라벨', txt(body.querySelector('.ch-drow-stat .ch-drow-lab')) === Y + '년 ' + hName, txt(body.querySelector('.ch-drow-stat .ch-drow-lab')));
    const expWks = HNow === 2 ? 2 : 1;
    ok('1218-82 (3) 반기 범위만 집계(체크한 주일)', txt(body).indexOf('체크한 주일 ' + expWks + '회') >= 0, txt(body).slice(0, 220));
    const monthTitles = Array.from(body.querySelectorAll('div[title]')).map((d) => d.getAttribute('title')).filter((x) => /^\d+월 · 출석/.test(x));
    ok('1218-82 (3) 반기 추이 그래프는 6개월 막대', txt(body).indexOf('출석 추이 · 월별') >= 0 && monthTitles.length === 6, monthTitles);
    ok('1218-82 (3) 반기 그래프가 그 반기 월만(7~12월/1~6월)', monthTitles.every((x) => { const m = +x.split('월')[0]; return HNow === 2 ? (m >= 7 && m <= 12) : (m >= 1 && m <= 6); }), monthTitles.map((x) => x.split(' ·')[0]));
    /* 이전 반기 이동 */
    body.querySelector('.ch-drow-stat .ch-drow-prev').click(); await tick(200);
    ok('1218-82 (3) ◀ 이전 반기: 상반기↔하반기 이동', txt(body.querySelector('.ch-drow-stat .ch-drow-lab')) === (HNow === 2 ? Y + '년 상반기' : (Y - 1) + '년 하반기'), txt(body.querySelector('.ch-drow-stat .ch-drow-lab')));
    /* 연·분·월 모드도 라벨 확인 */
    Array.from(body.querySelectorAll('.ch-drow-stat .ch-stat-seg button')).find((b) => txt(b) === '월').click(); await tick(160);
    ok('1218-82 (3) 월 모드 라벨', /\d{4}년 \d+월$/.test(txt(body.querySelector('.ch-drow-stat .ch-drow-lab'))), txt(body.querySelector('.ch-drow-stat .ch-drow-lab')));
    Array.from(body.querySelectorAll('.ch-drow-stat .ch-stat-seg button')).find((b) => txt(b) === '연').click(); await tick(160);
    ok('1218-82 (3) 연 모드 라벨', txt(body.querySelector('.ch-drow-stat .ch-drow-lab')) === Y + '년', txt(body.querySelector('.ch-drow-stat .ch-drow-lab')));

    /* 6) 출석 요약 카드 캡션 압축 */
    ok('1218-82 (6) 출석 요약 카드 캡션 한 줄로 압축', txt(body.querySelector('.ch-sum-card .ch-sum-cap')) === '제외일·장기결석은 대상에서 제외' && txt(body.querySelector('.ch-sum-card')).indexOf('출석 제외일·장기 결석 기간은 대상에서 뺍니다') < 0, txt(body.querySelector('.ch-sum-card .ch-sum-cap')));

    /* 4) 학생 명단: 📋 일괄 · + 학생 추가 · 전체 반 한 줄 */
    btn(body, '학생 명단').click(); await tick(180);
    const bulkB = body.querySelector('#chStuBulk'), addB2 = body.querySelector('#chStuAdd');
    ok('1218-82 (4) 📋 일괄이 + 학생 추가 바로 왼쪽', (() => { if (!bulkB || !addB2 || bulkB.parentNode !== addB2.parentNode) return false; const k = Array.from(addB2.parentNode.children); return txt(bulkB) === '📋 일괄' && k.indexOf(bulkB) === k.indexOf(addB2) - 1; })(), bulkB && txt(bulkB));
    ok('1218-82 (4) 엑셀 일괄 등록 별도 줄이 사라짐', body.querySelectorAll('.ch-roster-bar').length === 0 && !btn(body, '엑셀 일괄 등록'), null);
    ok('1218-82 (4) 명단 필터 줄은 한 줄(ch-drow-roster)', !!body.querySelector('.ch-drow.ch-drow-roster') && /\.ch-drow-roster \{[^}]*grid-template-columns: minmax\(0, 1fr\)/.test(read('hub.css')), null);
    bulkB.click(); await tick(180);
    ok('1218-82 (4) 📋 일괄을 누르면 명단 표가 열림', txt(body).indexOf('학생 명단 표') >= 0, txt(body).slice(0, 140));
    btn(body, '닫기').click(); await tick(120);

    /* 5) 달란트 현황: 기간 버튼이 상단 날짜 줄 왼쪽, 패널은 누를 때만 */
    stuTab(body, '달란트 현황').click(); await tick(220);
    const pbtn = body.querySelector('#chRkPerBtn');
    ok('1218-82 (5) 상단 날짜 줄 왼쪽에 📅 반기 버튼', !!pbtn && !!pbtn.closest('.ch-drow-l') && txt(pbtn) === '📅 ' + Y + ' ' + hName + ' ▾', pbtn && txt(pbtn));
    ok('1218-82 (5) 평소에는 합산 기간 패널이 아예 없음', body.querySelectorAll('.ch-rk-perbox').length === 0 && txt(body).indexOf('달란트 합산 기간') < 0, null);
    pbtn.click(); await tick(200);
    const perBox = body.querySelector('.ch-rk-perbox');
    ok('1218-82 (5) 버튼을 누르면 패널이 펼쳐짐(▴)', !!perBox && txt(body.querySelector('#chRkPerBtn')).indexOf('▴') >= 0 && txt(perBox).indexOf('상반기') >= 0 && txt(perBox).indexOf('하반기') >= 0 && !!Array.from(perBox.querySelectorAll('button')).find((b) => txt(b).indexOf('⚙ 기간') >= 0), perBox && txt(perBox).slice(0, 120));
    body.querySelector('#chRkPerBtn').click(); await tick(200);
    ok('1218-82 (5) 다시 누르면 패널이 사라짐(▾)', body.querySelectorAll('.ch-rk-perbox').length === 0 && txt(body.querySelector('#chRkPerBtn')).indexOf('▾') >= 0, null);

    /* 1) 달란트 ⬇ 받기 · 6) 요약 캡션 · 7) 총합 영역 축소 */
    const rkDl = Array.from(body.querySelectorAll('.ch-rk-total > div:first-child button')).map(txt);
    ok('1218-82 (1)/(7) 학생별 기간 총합 받기 버튼 ⬇ 받기', rkDl.indexOf('⬇ 받기') >= 0 && txt(body).indexOf('⬇ CSV') < 0, rkDl);
    ok('1218-82 (6) 달란트 요약 캡션 한 줄 압축', txt(body.querySelector('.ch-sum-card .ch-sum-cap')).indexOf('잔액 = 전체 적립 − 전체 사용') >= 0 && txt(body).indexOf('잔액은 전체 적립에서') < 0, txt(body.querySelector('.ch-sum-card .ch-sum-cap')));
    const rkTotal = body.querySelector('.ch-rk-total');
    ok('1218-82 (7) 총합 영역 안내·정렬·받기 간격 축소 클래스', !!rkTotal && !!rkTotal.querySelector('.ch-rk-hint') && rkTotal.querySelectorAll('.ch-rk-sorts button').length === 3 && /\.ch-wrap \.ch-rk-total \{[^}]*padding/.test(read('hub.css')) && /\.ch-rk-total \.ch-rk-sorts \{[^}]*margin: 0 0 2px/.test(read('hub.css')), null);

    /* 8) 필터 줄과 첫 카드 사이 여백 축소 */
    const filtEl = body.querySelector('.ch-stu-filt');
    ok('1218-82 (8) 필터 줄 여백 축소 스타일', !!filtEl && /margin-bottom:\s*3px/.test(filtEl.getAttribute('style') || '') && /\.ch-stu-filt \{[^}]*margin-bottom: 3px/.test(read('hub.css')) && /\.ch-stu-filt \.ch-drow \{ margin-bottom: 0; \}/.test(read('hub.css')), filtEl && filtEl.getAttribute('style'));
  }

  /* --- 15-6) 1218-83: 권한·그래프·글꼴·레이아웃·탭 잔상·메모리 캐시 --- */
  {
    const Y = new Date().getFullYear(), Q = Math.floor(new Date().getMonth() / 3) + 1;
    const db0 = () => {
      const db = baseDb();
      db.church_att_elem = { [Y + '-12-13']: { s1: true } };
      db.church_tal_elem = { [Y + '-12-13']: { s1: { att: 1, verse: 2 } } };
      db.church_teachers.te7 = { dept: 'elem', grade: '5,6학년(남)', name: '손탁안' };
      db.church_events = { e1: { title: '겨울 수련회', start: Y + '-12-19', end: Y + '-12-20', divs: { elem: 1 } } };
      return db;
    };
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', scope: 'all', perms: { elem: 'edit', student: 'edit', teacher: 'edit' } };

    /* 1) 학생 개별 달력: 날짜를 누르면 그 학생·그날 출석 확인·수정 팝업(두 번째 레이어) */
    {
      const db = db0();
      db.church_absn_elem = {}; db.church_off_elem = {};
      /* 1226-28/1226-29: 학생 출석 날짜 잠금(0일=당일만 열림) — 12-20(오늘)로 고정 · 12-13(하루 지난 날)은 🔒 잠금 풀기 후 수정 */
      const w = makeDom({ db, now: '2026-12-20T12:00:00+09:00' });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const D = w.document;
      const calOv = () => Array.from(D.body.children).find((e) => e.style.position === 'fixed' && e.style.zIndex === '100001');
      w.CH.studentsView(body, owner, 'elem'); await tick(200);
      stuTab(body, '출석체크').click(); await tick(120);
      const calB = Array.from(body.querySelectorAll('button')).find((b) => txt(b) === '📅');
      ok('1218-83 (1) 출석체크 줄에 개인 달력 버튼', !!calB, null);
      calB.click(); await tick(120);
      const ov = calOv();
      const cells = ov ? Array.from(ov.querySelectorAll('.ch-stu-cal-cell')) : [];
      ok('1223-155 (1) 개인 달력 날짜 칸이 버튼으로 그려지고 모두 누를 수 있다(보기 전용도 확인 가능)', cells.length >= 50 && cells.every((c) => c.tagName === 'BUTTON' && !!c.onclick), cells.length);
      const cell = cells.find((c) => c.getAttribute('data-date') === Y + '-12-13');
      if (cell) cell.click();
      await tick(80);
      ok('1223-155 (2) 날짜 칸을 누르면 확인 창 없이 달력 위에 두 번째 레이어 #stuDayEdit 가 열린다', !!cell && !!D.getElementById('stuDayEdit') && !!calOv(), !!D.getElementById('stuDayEdit'));
      const dayEl = D.getElementById('stuDayEdit');
      const dtxt = txt(dayEl);
      ok('1223-155 (3) 팝업에 그 학생 이름·날짜·현재 상태(출석)가 보인다', dtxt.indexOf('이예승') >= 0 && dtxt.indexOf(Y + '년 12월 13일(일)') >= 0 && txt(D.getElementById('stuDayStatusPill')).indexOf('출석') >= 0, dtxt.slice(0, 120));
      /* 1226-29: 하루 지난 날(12-13)은 🔒 잠김 → 이 날짜만 잠금을 풀고 수정한다 */
      ok('1223-155 (3b) 하루 지난 날짜 팝업은 🔒 잠김 안내와 🔒 잠금 풀기 버튼만(상태 버튼 없음)', !!D.querySelector('.ch-studay-lock.past') && !!D.getElementById('stuDayUnlock') && !D.getElementById('stuDaySt_present'), D.querySelector('.ch-studay-lock') ? txt(D.querySelector('.ch-studay-lock')) : null);
      D.getElementById('stuDayUnlock').click(); await tick(120);
      ok('1223-155 (4) 🔒 잠금 풀기 후 상태 버튼 3개(출석·결석·미체크)와 하단 「전체 출석체크로 열기 →」 링크', !!D.getElementById('stuDaySt_present') && !!D.getElementById('stuDaySt_absent') && !!D.getElementById('stuDaySt_none') && txt(D.getElementById('stuDayOpenCheck')) === '전체 출석체크로 열기 →', null);
      /* 결석 → church_att=false 로 기록 + 사유 입력칸 등장 + 달력 즉시 반영 */
      D.getElementById('stuDaySt_absent').click(); await tick(120);
      ok('1223-155 (5) 결석: church_att 에 false 로 저장되고 달란트 출석은 해제된다', w.__db.church_att_elem[Y + '-12-13'].s1 === false && !!(w.__db.church_att_elem[Y + '-12-13']) && !(w.__db.church_tal_elem[Y + '-12-13'].s1 && w.__db.church_tal_elem[Y + '-12-13'].s1.att), { att: w.__db.church_att_elem[Y + '-12-13'], tal: w.__db.church_tal_elem[Y + '-12-13'] });
      ok('1223-155 (6) 결석 상태 표시 + 사유 입력칸·빠른 선택 칩 등장', txt(D.getElementById('stuDayStatusPill')).indexOf('결석') >= 0 && !!D.getElementById('stuDayReason') && dayEl.querySelectorAll('.ch-studay-chips button').length >= 3, null);
      ok('1223-155 (7) 열린 달력 칸이 즉시 ❌ 로 바뀐다', txt(calOv().querySelector('[data-date="' + Y + '-12-13"]')).indexOf('❌') >= 0, txt(calOv().querySelector('[data-date="' + Y + '-12-13"]')));
      /* 사유 저장 */
      const ri = D.getElementById('stuDayReason'); ri.value = '감기'; D.getElementById('stuDayReasonSave').click(); await tick(120);
      ok('1223-155 (8) 사유 저장: church_absn 에 저장되고 달력 사유 목록에 즉시 보인다', w.__db.church_absn_elem[Y + '-12-13'].s1 === '감기' && txt(calOv()).indexOf('감기') >= 0 && !!D.getElementById('stuDayEdit'), { rsn: w.__db.church_absn_elem[Y + '-12-13'], hasNote: txt(calOv()).indexOf('감기') });
      /* 빠른 사유 칩 */
      const chip = Array.from(dayEl.querySelectorAll('.ch-studay-chips button')).find((b) => txt(b) === '여행');
      chip.click(); await tick(120);
      ok('1223-155 (9) 사유 칩을 누르면 그 사유로 바로 저장', w.__db.church_absn_elem[Y + '-12-13'].s1 === '여행' && D.getElementById('stuDayReason').value === '여행', w.__db.church_absn_elem[Y + '-12-13']);
      /* 출석으로 되돌리기 */
      D.getElementById('stuDaySt_present').click(); await tick(120);
      ok('1223-155 (10) 출석: church_att=true·사유 삭제·달란트 출석 연동·달력 즉시 ✅', w.__db.church_att_elem[Y + '-12-13'].s1 === true && !(w.__db.church_absn_elem[Y + '-12-13'] || {}).s1 && !!(w.__db.church_tal_elem[Y + '-12-13'].s1 && w.__db.church_tal_elem[Y + '-12-13'].s1.att === 1) && txt(calOv().querySelector('[data-date="' + Y + '-12-13"]')).indexOf('✅') >= 0, { att: w.__db.church_att_elem[Y + '-12-13'], rsn: w.__db.church_absn_elem[Y + '-12-13'] });
      /* 뒤로가기(popstate) → 이 팝업만 닫히고 달력 유지 */
      w.dispatchEvent(new w.Event('popstate')); await tick(60);
      ok('1223-155 (11) popstate(뒤로가기)로 날짜 팝업만 닫히고 학생 달력은 유지된다', !D.getElementById('stuDayEdit') && !!calOv(), { day: !!D.getElementById('stuDayEdit'), cal: !!calOv() });
      /* 닫기 버튼 */
      calOv().querySelector('[data-date="' + Y + '-12-13"]').click(); await tick(60);
      D.getElementById('stuDayCloseBtn').click(); await tick(60);
      ok('1223-155 (12) ✕ 닫기 버튼으로 날짜 팝업만 닫힌다', !D.getElementById('stuDayEdit') && !!calOv(), null);
      /* 전체 출석체크로 열기 */
      calOv().querySelector('[data-date="' + Y + '-12-13"]').click(); await tick(60);
      D.getElementById('stuDayOpenCheck').click(); await tick(140);
      ok('1223-155 (13) 「전체 출석체크로 열기 →」: 팝업·달력을 닫고 그 주일 출석체크로 이동 + 그 학생 안내', !calOv() && !D.getElementById('stuDayEdit') && !!body.querySelector('.ch-att-jump') && txt(body.querySelector('.ch-att-jump')).indexOf('이예승') >= 0, body.querySelector('.ch-att-jump') && txt(body.querySelector('.ch-att-jump')));
      /* 미체크(삭제): 기록 없는 주일에서 결석 → 다시 미체크로 지우면 key·사유가 사라진다 */
      btn(body, '📅').click(); await tick(120);
      const emptyCell = calOv().querySelector('[data-date="' + Y + '-12-20"]');
      emptyCell.click(); await tick(60);
      ok('1223-155 (14) 기록 없는 주일은 미체크로 표시된다', txt(D.getElementById('stuDayStatusPill')).indexOf('미체크') >= 0, txt(D.getElementById('stuDayStatusPill')));
      D.getElementById('stuDaySt_absent').click(); await tick(120);
      ok('1223-155 (15) 기록 없는 주일에서 결석을 누르면 false 로 저장되고 그 주일이 기록된 주일이 된다', w.__db.church_att_elem[Y + '-12-20'] && w.__db.church_att_elem[Y + '-12-20'].s1 === false, w.__db.church_att_elem[Y + '-12-20']);
      D.getElementById('stuDaySt_none').click(); await tick(120);
      ok('1223-155 (16) 미체크(삭제): 출석 key·사유가 지워지고 상태가 미체크로 돌아간다', !((w.__db.church_att_elem[Y + '-12-20'] || {}).s1) && !Object.prototype.hasOwnProperty.call(w.__db.church_att_elem[Y + '-12-20'] || {}, 's1') && txt(D.getElementById('stuDayStatusPill')).indexOf('미체크') >= 0, w.__db.church_att_elem[Y + '-12-20']);
      /* 달력 닫기 버튼(닫기)을 누르면 그 위 날짜 팝업도 함께 정리 */
      const clb = Array.from(calOv().querySelectorAll('button')).find((b) => txt(b) === '닫기');
      clb.click(); await tick(60);
      ok('1223-155 (17) 달력의 닫기를 누르면 위 날짜 팝업도 함께 닫힌다', !calOv() && !D.getElementById('stuDayEdit'), null);
      ok('1223-155 (22) 출석 초기화·미입력 반 판정이 명시적 결석(false) 키도 인식한다', /hasOwnProperty\.call\(cur, id\)/.test(read('students.js')) && /hasOwnProperty\.call\(att\[w\] \|\| \{\}, id\)/.test(read('students.js')), null);
    }

    /* 1-b) 보기 전용(수정 권한 없음): 날짜를 누르면 확인 전용 팝업 — 상태 버튼·사유 입력 없음 */
    {
      const dbR = db0(); dbR.church_absn_elem = { [Y + '-12-13']: { s1: '감기' } }; dbR.church_off_elem = {};
      dbR.church_teachers.te7 = { dept: 'elem', grade: '5,6학년(남)', name: '손탁안', cids: ['c2'] };
      const wR = makeDom({ db: dbR });
      const bodyR = wR.document.createElement('div'); wR.document.body.appendChild(bodyR);
      const DR = wR.document;
      const other = { key: 'u_t7', name: '손탁안', role: 'teacher', dept: '초등부', tid: 'te7', scope: 'all', perms: { elem: 'edit', student: 'edit' } };
      wR.CH.studentsView(bodyR, other, 'elem'); await tick(200);
      stuTab(bodyR, '출석체크').click(); await tick(120);
      /* 기본 반 선택을 「전체 반」으로 바꿔 다른 반 학생( s1 )의 달력을 연다 */
      const pkR = bodyR.querySelector('.ch-stu-filt select.ch-stu-pick');
      if (pkR) { pkR.value = ''; if (pkR.onchange) pkR.onchange(); }
      await tick(160);
      const rowS1 = bodyR.querySelector('[data-sid="s1"]');
      const calB2 = rowS1 ? Array.from(rowS1.querySelectorAll('button')).find((b) => txt(b) === '📅') : null;
      ok('1223-155 (18) 수정 권한 없는 교사도 📅 달력을 열 수 있다', !!calB2, !!rowS1);
      if (calB2) {
        calB2.click(); await tick(120);
        const ovR = Array.from(DR.body.children).find((e) => e.style.position === 'fixed' && e.style.zIndex === '100001');
        const cR = ovR && ovR.querySelector('.ch-stu-cal-cell[data-date="' + Y + '-12-13"]');
        ok('1223-155 (19) 보기 전용 달력 날짜 칸도 눌러서 확인할 수 있다', !!cR && !!cR.onclick, !!cR);
        if (cR) {
          cR.click(); await tick(80);
          const deR = DR.getElementById('stuDayEdit');
          ok('1223-155 (20) 보기 전용 팝업: 상태 버튼·저장 버튼 없이 🔒 안내와 저장된 사유를 보여 준다', !!deR && !DR.getElementById('stuDaySt_present') && !DR.getElementById('stuDayReasonSave') && txt(deR).indexOf('🔒 출석 수정은 담당 반 교사·관리자만 할 수 있습니다.') >= 0 && txt(deR).indexOf('감기') >= 0 && !!DR.getElementById('stuDayOpenCheck'), txt(deR).slice(0, 150));
        }
      }
    }

    /* 2) 1218-88) 학생 명단: 📋 일괄 · + 학생 추가 · 전체 반 — 서브탭처럼 한 줄을 1:1:1로 꽉 채운다 */
    {
      const css = read('hub.css');
      const src = read('students.js');
      ok('1218-88 (2-1) 명단 3개 컨트롤은 flex: 1 1 0; min-width: 0; max-width: none; 로 균등 배치',
        /\.ch-drow-roster \.ch-drow-add > \.ch-btn,[\s\S]{0,120}\.ch-drow-roster \.ch-drow-r > select\.ch-input \{[^}]*flex: 1 1 0;[^}]*min-width: 0;[^}]*max-width: none;/.test(css), null);
      ok('1218-88 (2-2) 높이·글자 크기·한 줄 고정(34px · nowrap · ellipsis)을 셋 다 같게',
        /\.ch-drow-roster \.ch-drow-add > \.ch-btn,[\s\S]{0,200}select\.ch-input \{[^}]*min-height: 34px; height: 34px;[^}]*font-size: 12\.5px;[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis;/.test(css), null);
      ok('1218-88 (2-3) 옛 max-width 160px / space-between / flex:0 0 auto 규칙은 사라졌다',
        !/max-width: 160px/.test(css) && !/ch-drow-add \{ justify-content: space-between/.test(css), null);
      ok('1218-88 (2-4) students.js 의 「+ 학생 추가」 인라인 flex:0 0 auto 제거, 반 셀렉트는 명단에서 인라인 크기 없이',
        !/flex:0 0 auto;', '\+ 학생 추가'/.test(src) && /el\('select', plain \? '' :/.test(src) && /classSel\(tab === 'roster'\)/.test(src), null);

      const dbA = db0();
      const own = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', scope: 'all', perms: { elem: 'edit', student: 'edit', teacher: 'edit' } };
      const wA = makeDom({ db: dbA });
      const bA = wA.document.createElement('div'); wA.document.body.appendChild(bA);
      wA.CH.studentsView(bA, own, 'elem'); await tick(200);
      btn(bA, '학생 명단').click(); await tick(160);
      const gA = bA.querySelector('.ch-drow-roster .ch-drow-add');
      const kidsA = gA ? Array.from(gA.children) : [];
      const pickA = bA.querySelector('.ch-drow-roster .ch-stu-pick');
      ok('1218-88 (2-5) 관리자 명단 줄: 📋 일괄 · + 학생 추가 · 전체 반 이 같은 그룹에 3개',
        !!gA && kidsA.length === 3 && kidsA[0].id === 'chStuBulk' && kidsA[1].id === 'chStuAdd' && kidsA[2] === pickA && !/flex/.test(kidsA[1].getAttribute('style') || ''), kidsA.map((x) => x.id || x.className));

      const tch = { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', scope: 'all', perms: { elem: 'edit', student: 'edit' } };
      const wT = makeDom({ db: db0() });
      const bT = wT.document.createElement('div'); wT.document.body.appendChild(bT);
      wT.CH.studentsView(bT, tch, 'elem'); await tick(200);
      btn(bT, '학생 명단').click(); await tick(160);
      const rT = bT.querySelector('.ch-drow-r');
      const pickT = rT ? rT.querySelector(':scope > select.ch-stu-pick') : null;
      ok('1218-88 (2-6) 비관리자 명단 줄: .ch-drow-add 없이 반 선택 셀렉트만 단독으로 남는다',
        !!rT && !bT.querySelector('.ch-drow-add') && !!pickT && !bT.querySelector('#chStuAdd') && !bT.querySelector('#chStuBulk'), rT && rT.children.length);
    }

    /* 3) 교사 출석현황: 분기 라벨을 짧게 + 한 줄 고정 */
    {
      const w = makeDom({ db: db0() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, owner, 'elem'); await tick(200);
      stuTab(body, '출석현황').click(); await tick(160);
      const lab = () => txt(body.querySelector('.ch-tchr-lab'));
      ok('1218-83 (3) 분기 라벨은 「2026년 N분기」(월 범위는 title 로)', lab() === Y + '년 ' + Q + '분기' && (body.querySelector('.ch-tchr-lab').title || '').indexOf('월') >= 0, { lab: lab(), title: body.querySelector('.ch-tchr-lab').title });
      ok('1218-83 (3) 분기별|연별 + ◀ 라벨 ▶ 가 한 줄(nowrap) 클래스', !!body.querySelector('.ch-tchr-ctl') && /\.ch-tchr-ctl \{[^}]*flex-wrap: nowrap/.test(read('hub.css')), null);
    }

    /* 4) 그래프: 전체(수요+주일)·수요·주일 + 인원/출석률 전환 */
    {
      const db = db0();
      const wed = Y + '-12-16', sun = Y + '-12-13';
      db.church_teacher_att = { [wed]: { te3: 'p', te7: 'a' }, [sun]: { te3: 'p', te7: 'p' } };
      const w = makeDom({ db });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, owner, 'elem'); await tick(200);
      stuTab(body, '출석현황').click(); await tick(160);
      const gsel = Array.from(body.querySelectorAll('.ch-tchr-gsel .ch-btn')).map(txt);
      const gmet = Array.from(body.querySelectorAll('.ch-tchr-gmet .ch-btn')).map(txt);
      ok('1226-13 (4-1) 그래프 보기 4개: 전체·수요교제·주일교제·주일학교', gsel.join('|') === '전체|수요교제|주일교제|주일학교', gsel);
      ok('1218-83 (4) 지표 전환 2개: 출석 인원·출석률(%)', gmet.join('|') === '출석 인원|출석률(%)', gmet);
      ok('1226-13 (4-2) 처음에는 전체로 보여 준다', txt(body.querySelector('.ch-tchr-gsel .ch-btn.primary')) === '전체', txt(body.querySelector('.ch-tchr-gsel .ch-btn.primary')));
      const sec = () => body.querySelector('.ch-tchr-gmet').closest('div[style*="border-left"]');
      const qMonths = [(Q - 1) * 3 + 1, (Q - 1) * 3 + 2, Q * 3];
      ok('1218-83 (4) 전체 보기·분기별이면 그 분기 3개월 막대로 묶는다', txt(sec()).indexOf('월별') >= 0 && qMonths.every((m) => txt(sec()).indexOf(m + '월') >= 0) && txt(sec()).indexOf('수요교제+주일교제+주일학교 합계') >= 0, txt(sec()).slice(0, 240));
      /* 연별: 1~12월 합계 */
      Array.from(body.querySelectorAll('.ch-tchr-ctl .ch-btn')).find((b) => txt(b) === '연별').click(); await tick(160);
      ok('1218-83 (4) 전체·연별이면 1~12월 막대에 세 모임을 합산', txt(sec()).indexOf('수요교제+주일교제+주일학교 합계') >= 0 && txt(sec()).indexOf('12월') >= 0, txt(sec()).slice(0, 240));
      /* 수요교제만 */
      Array.from(body.querySelectorAll('.ch-tchr-gsel .ch-btn')).find((b) => txt(b) === '수요교제').click(); await tick(140);
      ok('1226-13 (4-3) 수요교제만 고르면 그 보기로 다시 그린다', txt(body.querySelector('.ch-tchr-gsel .ch-btn.primary')) === '수요교제' && txt(sec()).indexOf('합계 (참석+지각)') >= 0 && txt(sec()).indexOf('수요교제+주일교제+주일학교 합계') < 0, txt(sec()).slice(0, 160));
      /* 출석률(%) 전환 */
      Array.from(body.querySelectorAll('.ch-tchr-gmet .ch-btn')).find((b) => txt(b) === '출석률(%)').click(); await tick(140);
      ok('1218-83 (4) 출석률 그래프로 전환되면 % 막대로 바뀐다', txt(sec()).indexOf('출석률') >= 0 && txt(sec()).indexOf('%') >= 0 && txt(body.querySelector('.ch-tchr-gmet .ch-btn.primary')) === '출석률(%)', txt(sec()).slice(0, 200));
      /* 분기별로 바꾸면 모임일별 막대 (전체 보기에서는 달별 합산) */
      Array.from(body.querySelectorAll('.ch-tchr-ctl .ch-btn')).find((b) => txt(b) === '분기별').click(); await tick(160);
      Array.from(body.querySelectorAll('.ch-tchr-gsel .ch-btn')).find((b) => txt(b) === '전체').click(); await tick(160);
      ok('1218-83 (4) 다시 분기별·전체로 돌아와도 3개월 막대', txt(sec()).indexOf('월별') >= 0 && qMonths.every((m) => txt(sec()).indexOf(m + '월') >= 0), txt(sec()).slice(0, 240));
    }

    /* 5) 교사 현황: 본인 카드만 인적사항 수정 */
    {
      const db = db0();
      const w = makeDom({ db });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'all', tid: 'te3', dept: '초등부', perms: { elem: 'edit', teacher: 'view' } };
      w.CH.teachersView(body, t3, 'elem'); await tick(200);
      btn(body, '교사 현황').click(); await tick(160);
      const selfB = body.querySelector('#chTchrSelfEdit');
      ok('1218-83 (5) 보기 전용 교사도 본인 카드에 ✏️ 수정 버튼', !!selfB && txt(selfB) === '✏️ 수정', selfB && txt(selfB));
      ok('1218-83 (5) 다른 교사 카드에는 수정 버튼 없음', body.querySelectorAll('#chTchrSelfEdit').length === 1, body.querySelectorAll('#chTchrSelfEdit').length);
      ok('1218-83 (5) 보기 전용은 교사 추가·삭제 버튼 없음', !btn(body, '+ 교사 추가') && !Array.from(body.querySelectorAll('.ch-tchr-acts button')).some((b) => txt(b) === '삭제'), Array.from(body.querySelectorAll('.ch-tchr-acts button')).map(txt));
      selfB.click(); await tick(120);
      const fbox = body.querySelector('.ch-self-form');
      ok('1218-83 (5) 본인 수정 팝업: 연락처·특이사항만 고칠 수 있다', !!fbox && fbox.querySelectorAll('input').length === 2 && !fbox.querySelector('select') && txt(fbox).indexOf('이름·부서') >= 0, fbox && fbox.querySelectorAll('input').length);
      fbox.querySelectorAll('input')[0].value = '010-1111-2222';
      fbox.querySelectorAll('input')[1].value = '주일 오후 참석 어려움';
      body.querySelector('#chTchrSelfSave').click(); await tick(240);
      const saved = w.__db.church_teachers.te3;
      ok('1218-83 (5) 본인 인적사항이 저장된다', saved.phone === '010-1111-2222' && saved.note === '주일 오후 참석 어려움', saved);
      ok('1218-83 (5) 이름·부서·담당 반은 그대로', saved.name === '위하영' && saved.dept === 'elem', saved);
    }

    /* 6) 관리자 전용: 학생 추가 · 달란트 항목 설정 · 기간 설정 */
    {
      const db = db0();
      const w = makeDom({ db });
      const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'class', tid: 'te3', dept: '초등부', perms: { elem: 'edit', student: 'edit', teacher: 'edit' } };
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, t3, 'elem'); await tick(200);
      btn(body, '학생 명단').click(); await tick(140);
      ok('1218-83 (6) 일반 교사에게는 「+ 학생 추가」·「📋 일괄」이 없다', !body.querySelector('#chStuAdd') && !body.querySelector('#chStuBulk'), null);
      stuTab(body, '달란트 지급').click(); await tick(160);
      ok('1218-83 (6) 일반 교사에게는 「⚙ 항목 설정」이 없다', !btn(body, '⚙ 항목 설정'), Array.from(body.querySelectorAll('.ch-stu-filt button')).map(txt));
      stuTab(body, '달란트 현황').click(); await tick(180);
      body.querySelector('#chRkPerBtn').click(); await tick(160);
      ok('1218-83 (6) 일반 교사에게는 「⚙ 기간」이 없다(패널의 기간 고르기는 그대로)', !btn(body, '⚙ 기간') && !!body.querySelector('.ch-rk-perbox'), Array.from(body.querySelectorAll('.ch-rk-perbox button')).map(txt));
      const msg = w.__alerts.length;
      w.CH.studentsView(body, t3, 'elem');
      /* 관리자는 셋 다 보인다 */
      const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
      w.CH.studentsView(body2, owner, 'elem'); await tick(200);
      btn(body2, '학생 명단').click(); await tick(140);
      ok('1218-83 (6) 관리자에게는 「+ 학생 추가」·「📋 일괄」이 보인다', !!body2.querySelector('#chStuAdd') && !!body2.querySelector('#chStuBulk'), null);
      stuTab(body2, '달란트 지급').click(); await tick(140);
      ok('1218-83 (6) 관리자에게는 「⚙ 항목 설정」이 보인다', !!btn(body2, '⚙ 항목 설정'), null);
      stuTab(body2, '달란트 현황').click(); await tick(180);
      body2.querySelector('#chRkPerBtn').click(); await tick(160);
      ok('1218-83 (6) 관리자에게는 「⚙ 기간」이 보인다', !!btn(body2, '⚙ 기간'), null);
      ok('1218-83 (6) 학생 추가는 화면으로도 막힌다(교사 인스턴스에 추가 버튼 없음)', msg === w.__alerts.length, null);
    }

    /* 7) 행사 상단: 검색·추가·달력 한 줄 (문구·스타일) */
    {
      const w = makeDom({ db: db0() });
      w.eval(read('events.js'));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.eventsView(body, owner, 'elem'); await tick(180);
      const bar = body.querySelector('.ch-evbar');
      const labels = Array.from(bar.querySelectorAll('button')).map(txt);
      ok('1224-170 (0-2) 행사 상단 버튼 문구는 「+ 추가」「📋 목록」(달력 기본 펼침 → 누르면 접기)', labels.indexOf('+ 추가') >= 0 && labels.indexOf('📋 목록') >= 0 && labels.indexOf('📆 달력') < 0, labels);
      ok('1218-83 (7) 행사 상단은 좁은 화면에서도 한 줄(3칸 격자 + nowrap)', /\.ch-evbar \{ display: grid; grid-template-columns: minmax\(0, 1fr\) auto auto;/.test(read('hub.css')) && /\.ch-evbar > \.ch-btn \{ width: auto; white-space: nowrap;/.test(read('hub.css')), null);
      const lock = (() => { const b2 = w.document.createElement('div'); w.document.body.appendChild(b2); w.CH.eventsView(b2, { key: 'u_t3', name: '위하영', role: 'teacher', perms: { event: 'view' } }, 'elem'); return b2; })();
      await tick(180);
      ok('1218-83 (7) 권한이 없으면 「🔒 수정」 버튼', Array.from(lock.querySelectorAll('.ch-evbar button')).map(txt).indexOf('🔒 수정') >= 0, Array.from(lock.querySelectorAll('.ch-evbar button')).map(txt));
    }

    /* 8) 교사 매뉴얼 상단 안내 문구 제거 */
    {
      const w = makeDom({ db: db0() });
      w.eval(read('manual.js'));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.manualView(body, owner); await tick(180);
      ok('1218-83 (8) 매뉴얼 상단 안내 문구가 사라졌다', !body.querySelector('.ch-manual-intro') && txt(body).indexOf('한곳에 모아 둡니다') < 0 && read('hub.css').indexOf('.ch-manual-intro') < 0, txt(body).slice(0, 80));
    }

    /* 9) 달란트 사용 차감·삭제는 자기 반 학생만 */
    {
      const db = db0();
      db.church_taluse_elem = {};
      const w = makeDom({ db });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      /* 전체 보기 + 다른 반 달란트 학년 권한만 있는 교사: 보기는 되지만 사용 차감은 못 한다 */
      const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', scope: 'all', tid: 'te3', dept: '초등부', talentGrades: ['5,6학년(남)'], perms: { elem: 'view', student: 'edit' } };
      w.CH.studentsView(body, t3, 'elem'); await tick(200);
      stuTab(body, '달란트 현황').click(); await tick(200);
      const rowOf = (nm) => Array.from(body.querySelectorAll('.ch-rk-row')).find((r) => txt(r).indexOf(nm) >= 0);
      /* 12/19 달란트 권한 담당 반 기준 통일: 교사는 처음에 담당 반(c1=3학년)이 골라져 있고,
         「전체 반」을 고르면 다른 반 학생도 보기만 된다 */
      const pickSel = Array.from(body.querySelectorAll('select')).find((s2) => Array.from(s2.options).some((o) => o.value === '' && o.textContent === '전체 반'));
      ok('1218-83 (9) 담당 반 교사는 처음에 자기 담당 반(3학년)만 보인다', !!pickSel && pickSel.value === 'c:c1' && !!rowOf('이예승') && !rowOf('김은후'), pickSel && pickSel.value);
      if (pickSel) { pickSel.value = ''; pickSel.dispatchEvent(new w.Event('change', { bubbles: true })); await tick(160); }
      ok('1218-83 (9) 「전체 반」을 고르면 다른 반 학생도 목록에 보인다', !!rowOf('김은후') && !!rowOf('이예승'), !!rowOf('김은후'));
      rowOf('김은후').click(); await tick(180);
      const ovOther = w.document.body.lastChild;
      ok('1218-83 (9) 다른 반 학생 통장에는 「＋ 사용 추가」가 없다', txt(ovOther).indexOf('달란트 통장') >= 0 && !Array.from(ovOther.querySelectorAll('button')).some((b) => txt(b).indexOf('사용 추가') >= 0), Array.from(ovOther.querySelectorAll('button')).map(txt));
      ok('1218-83 (9) 다른 반 학생의 사용 내역 삭제(✕)도 없다', !Array.from(ovOther.querySelectorAll('button')).some((b) => txt(b) === '✕'), null);
      btn(ovOther, '닫기').click(); await tick(120);
      rowOf('이예승').click(); await tick(180);
      const ovOwn = w.document.body.lastChild;
      ok('1218-83 (9) 내 담당 반 학생 통장에는 「＋ 사용 추가」가 있다', Array.from(ovOwn.querySelectorAll('button')).some((b) => txt(b).indexOf('사용 추가') >= 0), Array.from(ovOwn.querySelectorAll('button')).map(txt));
    }

    /* 10) 반(학년)별 출석률 그래프가 상단 반 필터를 따른다 */
    {
      const w = makeDom({ db: db0() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, owner, 'elem'); await tick(200);
      const bars = () => Array.from(body.querySelectorAll('span')).filter((sp) => /width:\s*90px/.test(sp.getAttribute('style') || '')).map(txt);
      ok('1218-83 (10) 전체 반이면 모든 반이 그래프에 나온다', bars().join('|') === '3학년|5,6학년(남)|졸업', bars());
      const sel = body.querySelector('.ch-stu-filt select.ch-stu-pick');
      sel.value = 'c:c1'; sel.onchange(); await tick(180);
      ok('1218-83 (10) 반을 고르면 그 반만 그래프에 나온다', bars().join('|') === '3학년', bars());
      const sel2 = body.querySelector('.ch-stu-filt select.ch-stu-pick');
      sel2.value = ''; sel2.onchange(); await tick(180);
      ok('1218-83 (10) 전체 반으로 돌아오면 다시 모두 나온다', bars().join('|') === '3학년|5,6학년(남)|졸업', bars());
    }

    /* 11) 암송 글꼴 + 월암송 표기 */
    {
      const html = read('index.html'), css = read('hub.css');
      ok('1218-83 (11) index.html 이 나눔스퀘어라운드 글꼴을 미리 받는다', /<link rel="preload" href="assets\/fonts\/NanumSquareRoundB?\.woff" as="font"/.test(html), null);
      ok('1218-83 (11) hub.css 에 @font-face(저장소 파일 + CDN 폴백) + 암송 칸 글꼴', /@font-face \{[^}]*NanumSquareRound[^}]*assets\/fonts\/NanumSquareRound\.woff[^}]*cdn\.jsdelivr\.net/.test(css) && /\.ch-wk-verses \.ch-wk-v,[\s\S]{0,200}font-family: 'NanumSquareRound'/.test(css), null);
      /* 1218-84) 암송 글꼴이 얇던 문제: 굵기별 진짜 폰트 파일 + font-weight 700 */
      const sw = read('sw.js');
      ok('1218-84 (1) hub.css @font-face(400/700/800) 굵기별 파일 — 700 은 NanumSquareRoundB.woff', /@font-face \{[^}]*font-weight: 400;[^}]*assets\/fonts\/NanumSquareRound\.woff/.test(css) && /@font-face \{[^}]*font-weight: 700;[^}]*assets\/fonts\/NanumSquareRoundB\.woff/.test(css) && /@font-face \{[^}]*font-weight: 800;[^}]*assets\/fonts\/NanumSquareRoundEB\.woff/.test(css), null);
      ok('1218-84 (2) 보통 파일 하나에 400~800 을 걸던 규칙은 없어졌다', !/font-weight: 400 800/.test(css), null);
      ok('1218-84 (3) 암송 본문·수정 입력칸은 font-weight: 700', /\.ch-wk-verses \.ch-wk-v,\s*\n\.ch-wk-verses textarea,\s*\n\.ch-wk-verses input \{\s*font-weight: 700;/.test(css), null);
      ok('1218-84 (4) 「미정」 자리표시는 400 으로 가볍게', /\.ch-wk-verses \.ch-wk-v\.empty/.test(css) && /\.ch-wk-verses \.ch-wk-v\.empty,[\s\S]{0,80}font-weight: 400/.test(css), null);
      ok('1218-84 (5) index.html 이 Bold 파일을 미리 받고 캐시 버전은 1218-88', /<link rel="preload" href="assets\/fonts\/NanumSquareRoundB\.woff" as="font"/.test(html) && /\?v=1218-84/.test(html) === false && /\?v=1218-88/.test(html), null);
      ok('1218-84 (6) sw.js 가 굵은 폰트 3개를 모두 캐시하고 버전 1218-88', /"assets\/fonts\/NanumSquareRound\.woff",\s*"assets\/fonts\/NanumSquareRoundB\.woff",\s*"assets\/fonts\/NanumSquareRoundEB\.woff"/.test(sw) && /var VERSION = \"1218-88\"/.test(sw), null);
      ok('1218-84 (7) 폰트 파일이 저장소에 실제로 있다', ['NanumSquareRound.woff', 'NanumSquareRoundB.woff', 'NanumSquareRoundEB.woff'].every((f) => { try { return fs.existsSync(path.join(ROOT, 'assets/fonts', f)) && fs.statSync(path.join(ROOT, 'assets/fonts', f)).size > 100000; } catch (e) { return false; } }), null);
      const w = makeDom({ db: db0() });
      w.eval(read('grid.js')); w.eval(read('weekly.js'));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.weeklyView(body, owner, 'elem'); await tick(260);
      const t = txt(body);
      ok('1218-83 (11) 「N월 월암송」이 아니라 「N월 암송」으로 나온다', /🗓 \d+월 암송/.test(t) && t.indexOf('월 월암송') < 0, (t.match(/🗓 [^ ]+ [^ ]+/) || [''])[0]);
    }

    /* 13) 탭·부서 전환 잔상 방지 */
    {
      const w = makeDom({ db: db0() });
      ['autocomplete.js', 'modules.js', 'weekly.js', 'students.js', 'teachers.js', 'manual.js'].forEach((f) => w.eval(read(f)));
      w.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w.sessionStorage.setItem('church_hub_tab', 'student');
      w.sessionStorage.setItem('church_div', 'elem');
      w.eval(read('hub.js')); await tick(280);
      const root = w.document.getElementById('deptLauncher');
      ok('1218-83 (13) 화면을 열 때 맨 위로 올린다', w.__scrolls > 0, w.__scrolls);
      const fl = w.document.createElement('div'); fl.className = 'ch-ac-list';
      const ov = w.document.createElement('div'); ov.className = 'ch-modal-ov';
      w.document.body.appendChild(fl); w.document.body.appendChild(ov);
      w.CH.hubView(); await tick(60);
      ok('1218-83 (13) 화면 전환 때 body 에 남은 자동완성·팝업을 걷어낸다', !w.document.querySelector('.ch-ac-list') && !w.document.querySelector('.ch-modal-ov'), null);
      const sw = Array.from(root.querySelectorAll('.ch-div button')).map(txt);
      const kinderB = Array.from(root.querySelectorAll('.ch-div button')).find((b) => txt(b).indexOf('유치부') >= 0);
      const elemB = Array.from(root.querySelectorAll('.ch-div button')).find((b) => txt(b).indexOf('초등부') >= 0);
      kinderB.click(); await tick(200); elemB.click(); await tick(240);
      ok('1218-83 (13) 부서를 빠르게 바꿔도 학생관리 화면이 겹쳐 그려지지 않는다', root.querySelectorAll('.ch-stu-filt').length === 1 && root.querySelectorAll('.ch-stu-tabs').length <= 1, { filt: root.querySelectorAll('.ch-stu-filt').length });
      ok('1218-83 (13) 부서를 바꾸면 맨 위로 올린다', w.__scrolls > 1, w.__scrolls);
      /* 이미 걷어낸 화면의 늦은 응답은 그리지 않는다 */
      const dead = w.document.createElement('div');
      w.document.body.appendChild(dead);
      w.CH.studentsView(dead, owner, 'elem');
      dead.textContent = '';           /* 화면에서 걷어냄(탭 이동) */
      await tick(260);
      ok('1218-83 (13) 걷어낸 화면은 늦은 응답으로 다시 그리지 않는다', dead.children.length === 0, dead.innerHTML.slice(0, 60));
    }

    /* 14) 메모리 캐시: 선표시 + 저장 시 무효화 */
    {
      const w = makeDom({ db: db0(), now: '2026-12-20T12:00:00+09:00' });   /* 1226-28: 출석 저장 잠금 — 기본 주일 당일 */
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, owner, 'elem'); await tick(220);
      ok('1218-83 (14) 첫 로드가 끝나면 주요 경로가 메모리 캐시에 남는다', w.CH.cacheGet('church_stu_elem') !== undefined && w.CH.cacheGet('church_teachers') !== undefined && w.CH.cacheGet('church_classes') !== undefined, w.CH.cacheKeys());
      const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
      w.CH.studentsView(body2, owner, 'elem');
      /* fetch 응답을 기다리지 않고 바로 확인 */
      const instant = txt(body2);
      ok('1218-83 (14) 다시 열면 캐시로 곧바로 그린다(「불러오는 중」 없음)', instant.indexOf('불러오는 중') < 0 && instant.indexOf('이예승') >= 0, instant.slice(0, 80));
      await tick(220);
      ok('1218-83 (14) 서버 응답 뒤에도 같은 화면', txt(body2).indexOf('이예승') >= 0, null);
      /* 저장 → 그 경로 캐시는 버려지고, 다시 열면 서버 값으로 새로 채운다 */
      body.querySelector('[data-sid]').click(); await tick(160);
      ok('1218-83 (14) 저장(PUT) 후 그 경로 캐시를 버린다', w.CH.cacheGet('church_att_elem') === undefined && w.CH.cacheGet('church_stu_elem') !== undefined, w.CH.cacheKeys());
      ok('1218-83 (14) 저장은 서버에 그대로 들어간다', JSON.stringify(w.__db.church_att_elem).indexOf('s1') >= 0, w.__db.church_att_elem);
      const body3 = w.document.createElement('div'); w.document.body.appendChild(body3);
      w.CH.studentsView(body3, owner, 'elem'); await tick(220);
      const cachedAtt = w.CH.cacheGet('church_att_elem');
      ok('1218-83 (14) 다시 열면 서버 값으로 캐시를 새로 채운다(저장값 유지)', !!cachedAtt && Object.keys(cachedAtt).length > 0, cachedAtt && Object.keys(cachedAtt));
      ok('1218-83 (14) 캐시를 비우면(cacheClear) 메모리에서도 사라진다(기기 저장소까지 함께 비움)', typeof w.CH.cacheClear === 'function' && (function () { w.CH.cacheClear(); return w.CH.cacheKeys().length === 0; })(), null);
    }

    /* 15) 1218-85: 기기 영구 캐시(localStorage) · 8초 타임아웃 · 다시 시도 · 로그아웃 정리 · 프리페치 */
    {
      const PAGE_MODS = ['autocomplete.js', 'weekly.js', 'events.js', 'students.js', 'teachers.js', 'manual.js', 'feedback.js', 'modules.js'];
      const lsCacheKeys = (w) => { const a = []; try { for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); if (k && k.indexOf('ch_cache_') === 0) a.push(k); } } catch (e) {} return a; };

      /* 15-1) localStorage 에 회원 key 별로 저장 → 새 창(새로고침)에서 서버 응답 없이도 곧바로 그린다 */
      const w1 = makeDom({ db: db0() });
      w1.sessionStorage.setItem('church_user', JSON.stringify(owner));
      PAGE_MODS.forEach((f) => w1.eval(read(f)));
      const body1 = w1.document.createElement('div'); w1.document.body.appendChild(body1);
      w1.CH.studentsView(body1, owner, 'elem'); await tick(220);
      const keys1 = lsCacheKeys(w1);
      ok('1218-85 (1) 받아 둔 값을 기기 저장소(ch_cache_<회원key>_<경로>)에 함께 저장한다',
        keys1.indexOf('ch_cache_u_owner_church_stu_elem') >= 0 && keys1.indexOf('ch_cache_u_owner_church_teachers') >= 0 && keys1.indexOf('ch_cache_u_owner_church_classes') >= 0, keys1.slice(0, 8));
      const snapshot = {};
      keys1.forEach((k) => { snapshot[k] = w1.localStorage.getItem(k); });
      const w2 = makeDom({ db: db0() });
      w2.sessionStorage.setItem('church_user', JSON.stringify(owner));
      Object.keys(snapshot).forEach((k) => w2.localStorage.setItem(k, snapshot[k]));
      PAGE_MODS.forEach((f) => w2.eval(read(f)));
      let pendingFetches = 0;
      w2.fetch = function () { pendingFetches++; return new Promise(function () {}); };   /* 서버가 응답하지 않는 상태 */
      const body2 = w2.document.createElement('div'); w2.document.body.appendChild(body2);
      const t0 = Date.now();
      w2.CH.studentsView(body2, owner, 'elem');
      const dt = Date.now() - t0;
      const instant = txt(body2);
      ok('1218-85 (2) 새로고침(새 창) 직후 기기 캐시로 0.1초 안에 먼저 그린다(「불러오는 중」 없음)',
        instant.indexOf('불러오는 중') < 0 && instant.indexOf('이예승') >= 0 && dt < 100, { dt, head: instant.slice(0, 80) });
      ok('1218-85 (2b) 캐시로 먼저 그린 뒤에도 서버 확인 요청은 뒤에서 진행된다', pendingFetches > 0, pendingFetches);
      await tick(40);
      ok('1218-85 (2c) 서버가 늦어도 캐시 화면은 그대로 유지된다', txt(body2).indexOf('이예승') >= 0, txt(body2).slice(0, 80));

      /* 15-2) 다른 회원 key 네임스페이스: 남의 캐시가 보이지 않는다 */
      const w3 = makeDom({ db: db0() });
      w3.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w3.CH.cacheSet('church_stu_elem', { s1: { name: '이예승' } });
      w3.sessionStorage.setItem('church_user', JSON.stringify(Object.assign({}, owner, { key: 'u_other' })));
      const leaked = w3.CH.cacheGet('church_stu_elem');
      w3.sessionStorage.setItem('church_user', JSON.stringify(owner));
      const mineBack = w3.CH.cacheGet('church_stu_elem');
      ok('1218-85 (3) 다른 계정으로 로그인하면 남의 캐시가 보이지 않는다(회원 key 별 네임스페이스)',
        leaked === undefined && !!mineBack && mineBack.s1 && mineBack.s1.name === '이예승', { leaked, mineBack });

      /* 15-3) 로그아웃·캐시 비우기: 메모리와 기기 저장소의 ch_cache_* 를 모두 지운다 */
      const w4 = makeDom({ db: db0() });
      w4.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w4.CH.cacheSet('church_stu_elem', { a: 1 });
      w4.CH.cacheClear();
      ok('1218-85 (4) 캐시를 비우면 기기 저장소의 ch_cache_* 도 모두 지운다', w4.CH.cacheKeys().length === 0 && lsCacheKeys(w4).length === 0, lsCacheKeys(w4));
      const w5 = makeDom({ db: db0() });
      w5.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w5.CH.cacheSet('church_stu_elem', { a: 1 });
      let logoutErr = null;
      try { w5.eval(read('session.js')); } catch (e) {}
      try { if (w5.logoutUser) w5.logoutUser(); } catch (e) { logoutErr = e; }
      ok('1218-85 (5) 로그아웃하면 기기 캐시를 비우고 로그인 정보도 지운다',
        w5.CH.cacheKeys().length === 0 && lsCacheKeys(w5).length === 0 && !w5.sessionStorage.getItem('church_user'), { logoutErr: logoutErr && logoutErr.message, left: lsCacheKeys(w5) });

      /* 15-4) QuotaExceededError · 깨진 JSON 방어 */
      const w6 = makeDom({ db: db0() });
      w6.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w6.localStorage.setItem = function () { const e = new Error('quota'); e.name = 'QuotaExceededError'; e.code = 22; throw e; };
      let qThrew = null;
      try { w6.CH.cacheSet('church_stu_elem', { a: 1 }); } catch (e) { qThrew = e; }
      ok('1218-85 (6) 기기 저장소가 꽉 차도(QuotaExceededError) 멈추지 않고 메모리 캐시를 유지한다',
        !qThrew && w6.CH.cacheGet('church_stu_elem') && w6.CH.cacheGet('church_stu_elem').a === 1, qThrew && qThrew.message);
      const w7 = makeDom({ db: db0() });
      w7.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w7.localStorage.setItem('ch_cache_u_owner_church_stu_elem', '{broken json');
      const broken = w7.CH.cacheGet('church_stu_elem');
      ok('1218-85 (6b) 저장된 값이 깨졌으면 버리고 undefined 로 돌려준다(다음에 서버에서 다시 받게)',
        broken === undefined && w7.localStorage.getItem('ch_cache_u_owner_church_stu_elem') === null, broken);

      /* 15-5) 8초 타임아웃(AbortController) + onData 오류 보호 */
      const w8 = makeDom({ db: db0() });
      w8.sessionStorage.setItem('church_user', JSON.stringify(owner));
      ok('1218-85 (7) 기본 타임아웃은 8초', w8.CH.TIMEOUT_MS === 8000, w8.CH.TIMEOUT_MS);
      w8.CH.TIMEOUT_MS = 40;
      let sig8 = null;
      w8.fetch = function (u, o) { sig8 = o && o.signal; return new Promise(function () {}); };
      let err8 = null, calls8 = 0;
      w8.CH.loadPaths(['church_stu_elem'], function () { calls8++; }, function (e) { err8 = e; });
      await tick(110);
      ok('1218-85 (8) 응답이 없으면 타임아웃으로 onError 를 부르고 AbortController 로 요청을 취소한다',
        !!err8 && err8.code === 'TIMEOUT' && /시간 초과/.test(err8.message) && calls8 === 0 && !!sig8 && sig8.aborted === true, { msg: err8 && err8.message, aborted: sig8 && sig8.aborted });
      const w9 = makeDom({ db: db0() });
      w9.sessionStorage.setItem('church_user', JSON.stringify(owner));
      let err9 = null;
      w9.CH.loadPaths(['church_stu_elem'], function () { throw new Error('그리기 오류'); }, function (e) { err9 = e; });
      await tick(80);
      ok('1218-85 (9) onData(렌더링)가 오류를 던져도 onError 로 넘겨 화면이 멈추지 않는다', !!err9 && /그리기 오류/.test(err9.message), err9 && err9.message);

      /* 15-6) fbauth 토큰 갱신(fresh) 도 8초 타임아웃으로 무한 대기하지 않는다 */
      const wf = makeDom({ db: baseDb() });
      wf.sessionStorage.setItem('church_fb', JSON.stringify({ id: 'tok-old', rt: 'rt', uid: 'u1', exp: Date.now() - 1000 }));
      let rawCalls = 0, sigF = null;
      wf.fetch = function (u, o) {
        if (String(u).indexOf('securetoken.googleapis.com') >= 0) { rawCalls++; sigF = o && o.signal; return new Promise(function () {}); }
        return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(null); }, text: function () { return Promise.resolve(''); } });
      };
      wf.eval(read('fbauth.js'));
      const defF = wf.FBA.TIMEOUT_MS;
      wf.FBA.TIMEOUT_MS = 40;
      const tF = Date.now();
      const tokF = await wf.FBA.fresh(0);
      const spentF = Date.now() - tF;
      ok('1218-85 (10) fbauth 토큰 갱신도 타임아웃(기본 8초)으로 멈추지 않는다',
        defF === 8000 && tokF === null && spentF < 500 && rawCalls === 1 && !!sigF && sigF.aborted === true, { defF, tokF, spentF, rawCalls, aborted: sigF && sigF.aborted });

      /* 15-7) 실패 화면의 「🔄 다시 시도」 버튼 → 다시 불러와 그린다 */
      const w10 = makeDom({ db: db0() });
      w10.sessionStorage.setItem('church_user', JSON.stringify(owner));
      PAGE_MODS.forEach((f) => w10.eval(read(f)));
      const goodFetch = w10.fetch;
      w10.fetch = function () { return Promise.reject(new Error('네트워크 끊김')); };
      const body10 = w10.document.createElement('div'); w10.document.body.appendChild(body10);
      w10.CH.studentsView(body10, owner, 'elem'); await tick(90);
      const rb10 = body10.querySelector('.ch-retry-btn');
      ok('1218-85 (11) 처음 불러오기에 실패하면 「🔄 다시 시도」 버튼을 띄운다',
        !!rb10 && txt(rb10).indexOf('다시 시도') >= 0 && txt(body10).indexOf('불러오기 실패') >= 0, txt(body10).slice(0, 120));
      w10.fetch = goodFetch;
      rb10.click(); await tick(240);
      ok('1218-85 (11b) 「다시 시도」를 누르면 다시 불러와 학생 목록을 그린다', txt(body10).indexOf('이예승') >= 0 && !body10.querySelector('.ch-retry-btn'), txt(body10).slice(0, 100));

      /* 나머지 화면도 실패 시 「다시 시도」를 띄우고 C.loadPaths 를 쓴다 */
      const failFetch = function () { return Promise.reject(new Error('네트워크 끊김')); };
      const retryChecks = [
        ['teachers.js', (w, b) => w.CH.teachersView(b, owner, 'elem')],
        ['weekly.js', (w, b) => w.CH.weeklyView(b, owner, 'elem')],
        ['events.js', (w, b) => w.CH.eventsView(b, owner, 'elem')],
        ['manual.js', (w, b) => w.CH.manualView(b, owner)],
        ['feedback.js', (w, b) => { const wr = w.document.createElement('div'); b.appendChild(wr); w.CH.feedbackBar(wr, owner); wr.querySelector('#chFbBtn').click(); const t = w.document.querySelector('#chFbTab-list'); if (t) t.click(); }],
        ['members.js', (w, b) => w.CH.membersView(b, owner)],
        ['modules.js', (w, b) => w.CH.moduleView(b, 'sunday', owner)]
      ];
      const retryBad = [];
      for (const [file, openView] of retryChecks) {
        const w = makeDom({ db: db0() });
        w.sessionStorage.setItem('church_user', JSON.stringify(owner));
        if (file !== 'members.js' && file !== 'modules.js') PAGE_MODS.forEach((f) => w.eval(read(f)));
        if (file === 'modules.js') w.eval(read('modules.js'));
        w.fetch = failFetch;
        const b = w.document.createElement('div'); w.document.body.appendChild(b);
        try { openView(w, b); } catch (e) { retryBad.push(file + ':open ' + e.message); continue; }
        await tick(100);
        const scope = file === 'feedback.js' ? w.document.querySelector('#chFbOverlay') : b;
        if (!scope || !scope.querySelector('.ch-retry-btn')) retryBad.push(file + ':no-retry');
      }
      ok('1218-85 (12) 교사·주일·행사·매뉴얼·건의·회원·모듈 화면도 실패 시 「🔄 다시 시도」 버튼을 띄운다', retryBad.length === 0, retryBad);
      ok('1218-85 (12b) student/teacher/weekly/events/manual/members/feedback/modules 모두 C.loadPaths 를 쓴다',
        ['students.js', 'teachers.js', 'weekly.js', 'events.js', 'manual.js', 'members.js', 'feedback.js', 'modules.js'].every((f) => /C\.loadPaths\(/.test(read(f)) && /C\.retryBox\(/.test(read(f))), null);

      /* 15-7b) hubView 가 화면 조각을 만들면서 곧바로 붙이므로 캐시 선표시가 건너뛰어지지 않는다 */
      const wh = makeDom({ db: db0() });
      wh.sessionStorage.setItem('church_user', JSON.stringify(owner));
      wh.sessionStorage.setItem('church_hub_tab', 'student');
      wh.sessionStorage.setItem('church_div', 'elem');
      Object.keys(snapshot).forEach((k) => wh.localStorage.setItem(k, snapshot[k]));
      PAGE_MODS.forEach((f) => wh.eval(read(f)));
      wh.fetch = function () { return new Promise(function () {}); };
      wh.eval(read('hub.js'));
      const rootH = wh.document.getElementById('deptLauncher');
      const th = txt(rootH);
      ok('1218-85 (14) 메인 화면에서 탭을 열면 서버 응답 없이도 기기 캐시로 곧바로 그린다(화면 조각을 붙이기 전에 그리는 문제 없음)',
        th.indexOf('이예승') >= 0 && th.indexOf('불러오는 중') < 0 && !!rootH.querySelector('.ch-stu-tabs'), th.slice(0, 100));

      /* 15-8) 로그인 뒤 메인 화면에서 주요 데이터를 조용히 미리 받아 캐시에 채운다(프리페치) */
      const w11 = makeDom({ db: db0() });
      w11.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w11.sessionStorage.setItem('church_hub_tab', 'portal');
      PAGE_MODS.forEach((f) => w11.eval(read(f)));
      w11.eval(read('hub.js'));
      await tick(1650);
      const cacheNames = w11.CH.cacheKeys();
      ok('1218-85 (13) 메인 화면이 열리면 주요 데이터를 미리 받아 캐시에 채워 둔다(초등·유치 현재 부서 포함)',
        ['church_teachers', 'church_classes', 'church_curriculum', 'church_week_elem', 'church_week_kinder', 'church_stu_elem', 'church_stu_kinder', 'church_att_elem', 'church_events', 'church_evatt', 'church_manual'].every((p) => cacheNames.indexOf(p) >= 0), cacheNames);
      ok('1218-85 (13b) 프리페치가 회원 목록(church_users)까지 미리 받지는 않는다', w11.CH.cacheGet('church_users') === undefined, null);
      ok('1218-85 (13c) 프리페치한 값도 기기 저장소에 남아 새로고침 뒤 바로 쓴다', lsCacheKeys(w11).some((k) => k === 'ch_cache_u_owner_church_stu_elem'), lsCacheKeys(w11).slice(0, 6));
    }
  }

  /* --- 16) 1218-86: 자물쇠 축약 · 전 탭 권한 즉시 반영 · 회계 permAdmin · 주일 행사·생일 · 관리자 배지 --- */
  {
    const pad2 = (n) => (n < 10 ? '0' : '') + n;
    const fmtD = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    const addD = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
    const nowD = new Date();
    const monD = addD(nowD, -((nowD.getDay() + 6) % 7));
    const ownerU = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    const db86 = () => {
      const d = baseDb();
      d.church_users.u_owner = { name: '최성영', role: 'owner', dept: '유초등부', uid: 'uid_owner', perms: { elem: 'edit' } };
      d.church_events = {};
      d.church_feedback = {};
      d.church_pending = {};
      return d;
    };

    /* 16-1) 수정 불가 버튼 문구: 로그인·권한없음 → 🔒 수정 / 비로그인 → ✏️ 로그인 */
    {
      const w = makeDom({ db: db86() });
      w.eval(read('modules.js')); w.eval(read('events.js')); w.eval(read('grid.js')); w.eval(read('weekly.js'));
      const viewOnly = { key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'view' } };
      const be = w.document.createElement('div'); w.document.body.appendChild(be);
      w.CH.eventsView(be, viewOnly, 'elem'); await tick(180);
      const evBtns = Array.from(be.querySelectorAll('.ch-evbar button')).map(txt);
      ok('1218-86 (1-1) 행사관리: 권한만 있는 로그인 회원은 「🔒 수정」 버튼', evBtns.indexOf('🔒 수정') >= 0 && evBtns.indexOf('🔒 권한없음') < 0, evBtns);
      be.querySelector('#chEvLock').click();
      ok('1218-86 (1-1b) 「🔒 수정」 클릭 → 기존처럼 권한 안내 알림', w.__alerts.some((x) => x.indexOf('수정 권한이 없습니다') >= 0), w.__alerts);
      const ben = w.document.createElement('div'); w.document.body.appendChild(ben);
      w.CH.eventsView(ben, null, 'elem'); await tick(160);
      const evBtnsN = Array.from(ben.querySelectorAll('.ch-evbar button')).map(txt);
      ok('1218-86 (1-2) 행사관리: 비로그인 버튼은 「✏️ 로그인」', evBtnsN.indexOf('✏️ 로그인') >= 0 && evBtnsN.indexOf('✏️ 수정하려면 로그인') < 0 && evBtnsN.indexOf('수정 권한 없음') < 0, evBtnsN);

      const bw = w.document.createElement('div'); w.document.body.appendChild(bw);
      w.CH.weeklyView(bw, viewOnly, 'elem'); await tick(220);
      const wkBtns = Array.from(bw.querySelectorAll('.ch-wkbar button')).map(txt);
      ok('1218-86 (1-3) 주일 화면: 수정 권한 없으면 「🔒 수정」', wkBtns.indexOf('🔒 수정') >= 0 && wkBtns.indexOf('🔒 수정 권한 없음') < 0, wkBtns);
      const wkn = w.document.createElement('div'); w.document.body.appendChild(wkn);
      w.CH.weeklyView(wkn, null, 'elem'); await tick(200);
      const wkBtnsN = Array.from(wkn.querySelectorAll('.ch-wkbar button')).map(txt);
      ok('1218-86 (1-4) 주일 화면: 비로그인 버튼은 「✏️ 로그인」', wkBtnsN.indexOf('✏️ 로그인') >= 0 && wkBtnsN.indexOf('✏️ 수정하려면 로그인') < 0, wkBtnsN);

      const bm = w.document.createElement('div'); w.document.body.appendChild(bm);
      /* weekly.js 를 잠시 내려 modules.js 자체 목록 화면(폴백)의 버튼을 본다 */
      const wv = w.CH.weeklyView; w.CH.weeklyView = null;
      w.CH.moduleView(bm, 'sunday', viewOnly); await tick(180);
      const mBtns = Array.from(bm.querySelectorAll('.ch-toolbar ~ *, .ch-toolbar button')).map(txt).filter(Boolean);
      const mLock = Array.from(bm.querySelectorAll('button')).filter((b) => b.textContent.indexOf('🔒 수정') >= 0);
      ok('1218-86 (1-5) 모듈 목록 화면: 로그인·권한없음은 「🔒 수정」', mLock.length === 1 && txt(bm).indexOf('🔒 수정 권한 없음') < 0, mBtns.slice(0, 6));
      w.CH.weeklyView = wv;
      const bm2 = w.document.createElement('div'); w.document.body.appendChild(bm2);
      w.CH.weeklyView = null;
      w.CH.moduleView(bm2, 'sunday', null); await tick(160);
      const mBtn2 = Array.from(bm2.querySelectorAll('button')).find((b) => txt(b) === '✏️ 로그인');
      ok('1218-86 (1-6) 모듈 목록 화면: 비로그인 버튼은 「✏️ 로그인」', !!mBtn2 && txt(bm2).indexOf('수정하려면 로그인') < 0, Array.from(bm2.querySelectorAll('button')).map(txt));
      w.CH.weeklyView = wv;
    }

    /* 16-2) C.refreshMe 공통 권한 재조회 + hubView 화면 전환 시 백그라운드 갱신 */
    {
      const w = makeDom({ db: db86() });
      w.eval(read('modules.js')); w.eval(read('grid.js')); w.eval(read('weekly.js'));
      const u0 = { key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'edit', sunday: 'edit' } };
      w.__db.church_users.u_km = { name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'edit', sunday: 'edit' } };
      w.sessionStorage.setItem('church_user', JSON.stringify(u0));
      ok('1218-86 (2-1) C.refreshMe·C.meSig 공통 도우미가 hub-core 에 있다', typeof w.CH.refreshMe === 'function' && typeof w.CH.meSig === 'function', null);
      const r0 = await w.CH.refreshMe('u_km');
      ok('1218-86 (2-2) 바뀐 것이 없으면 refreshMe 는 빈 문자열', r0 === '', r0);
      w.__db.church_users.u_km.perms = { elem: 'view', sunday: 'view' };
      const r1 = await w.CH.refreshMe('u_km');
      const sess = JSON.parse(w.sessionStorage.getItem('church_user'));
      ok('1218-86 (2-3) 권한이 바뀌면 refreshMe 가 세션(C.setSession)을 갱신하고 me 를 돌려준다', r1 === 'me' && sess.perms.elem === 'view' && sess.perms.sunday === 'view', { r1, sess });

      /* hubView: 화면 전환 때 최신 권한을 확인해 열린 화면(주일 화면)을 부드럽게 다시 그린다 */
      const w2 = makeDom({ db: db86() });
      w2.eval(read('modules.js')); w2.eval(read('grid.js')); w2.eval(read('weekly.js'));
      w2.__db.church_users.u_km = { name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'edit', sunday: 'edit' } };
      w2.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'edit', sunday: 'edit' } }));
      w2.sessionStorage.setItem('church_hub_tab', 'sunday');
      w2.sessionStorage.setItem('church_div', 'elem');
      w2.eval(read('hub.js'));
      await tick(320);
      const root2 = w2.document.getElementById('deptLauncher');
      ok('1218-86 (2-4) 처음엔 주일 수정하기 버튼이 보인다', txt(root2).indexOf('✏️ 수정하기') >= 0, txt(root2).slice(0, 120));
      /* 관리자가 권한을 빼면: 다음 화면 전환(hubView)에서 세션·화면이 바뀐다 */
      w2.__db.church_users.u_km.perms = { elem: 'view', sunday: 'view' };
      w2.CH.hubView();
      await tick(420);
      const sess2 = JSON.parse(w2.sessionStorage.getItem('church_user'));
      const wkBtns2 = Array.from(root2.querySelectorAll('.ch-wkbar button')).map(txt);
      ok('1218-86 (2-5) hubView 마다 최신 church_users 를 확인해 세션을 갱신한다', sess2.perms.sunday === 'view' && sess2.perms.elem === 'view', sess2.perms);
      ok('1218-86 (2-6) 권한이 바뀌면 열려 있던 주일 화면도 다시 그려 수정 버튼이 「🔒 수정」으로 바뀐다', wkBtns2.indexOf('🔒 수정') >= 0 && wkBtns2.indexOf('✏️ 수정하기') < 0, wkBtns2);
      /* 메뉴(portal)도 권한 변경을 반영: 회계 접근 권한을 빼면 메뉴가 잠긴다 */
      w2.__db.church_users.u_km.perms = { elem: 'none', sunday: 'view' };
      w2.sessionStorage.setItem('church_hub_tab', 'portal');
      w2.CH.hubView(); await tick(420);
      const acctItem = Array.from(root2.querySelectorAll('.ch-menu-item')).find((b) => txt(b).indexOf('교회학교 회계') >= 0);
      ok('1218-86 (2-7) 역할·권한이 바뀌면 메뉴도 부드럽게 다시 그린다(회계 메뉴 잠금)', !!acctItem && acctItem.className.indexOf('locked') >= 0, acctItem && acctItem.className);
      /* 입력 중(포커스된 입력칸)에는 화면을 갈아 끼우지 않고 미룬다:
         응답이 조금 늦게 오는 동안 입력칸에 포커스를 두면, 응답이 와도 화면을 바로 갈아 끼우지 않는다 */
      const w3 = makeDom({ db: db86() });
      w3.__db.church_users.u_km = { name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'edit', sunday: 'edit' } };
      w3.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'edit', sunday: 'edit' } }));
      w3.sessionStorage.setItem('church_hub_tab', 'portal');
      ['modules.js', 'grid.js', 'weekly.js', 'hub.js'].forEach((f) => w3.eval(read(f)));
      await tick(320);
      const root3 = w3.document.getElementById('deptLauncher');
      const origFetch = w3.fetch;
      let slowMe = false;
      w3.fetch = function (url, opt) {
        if (slowMe && String(url).indexOf('church_users/u_km') >= 0) {
          return new Promise(function (res) { setTimeout(function () { res(origFetch(url, opt)); }, 140); });
        }
        return origFetch(url, opt);
      };
      w3.__db.church_users.u_km.perms = { elem: 'view', sunday: 'view' };
      slowMe = true;
      w3.CH.hubView();                       /* 이 순간 화면을 한 번 그리고, 권한 확인은 140ms 뒤에 돌아온다 */
      slowMe = false;
      const node0 = root3.querySelector('.ch-top');
      const inp = w3.document.createElement('input'); root3.appendChild(inp); inp.focus();
      await tick(280);                       /* 권한 응답이 왔지만 입력칸에 포커스가 있어 화면 교체를 미룬다 */
      ok('1218-86 (2-8) 입력칸에 포커스가 있으면 권한 갱신 화면 교체를 미룬다', root3.querySelector('.ch-top') === node0 && JSON.parse(w3.sessionStorage.getItem('church_user')).perms.elem === 'view', null);
      inp.blur();
      await tick(1450);                      /* 미뤄 둔 재그리기(1.2초 뒤)가 실행된다 */
      ok('1218-86 (2-9) 입력이 끝나면 미뤄 둔 갱신이 반영된다', root3.querySelector('.ch-top') !== node0, null);
    }

    /* 16-3) session.js permOf: 관리자도 permAdmin=true 면 perms 를 따른다 */
    {
      const ws = makeDom({ db: db86() });
      ws.document.body.insertAdjacentHTML('beforeend', '<div id="deptBadge"></div>');
      ws.sessionStorage.setItem('church_program_dept', '유초등부');
      ws.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', permAdmin: true, perms: { elem: 'view' } }));
      let sessErr = null;
      try { ws.eval(read('session.js')); } catch (e) { sessErr = e; }
      const permOf = ws.permOf;
      ok('1218-86 (3-1) session.js permOf 를 불러온다', typeof permOf === 'function', sessErr && sessErr.message);
      if (typeof permOf === 'function') {
        const subSet = { role: 'subadmin', permAdmin: true, perms: { elem: 'view', mid: 'none' } };
        const ownSet = { role: 'owner', permAdmin: true, perms: { elem: 'none', mid: 'edit' } };
        const adminSet = { role: 'admin', permAdmin: true, perms: { elem: 'view' } };
        ok('1218-86 (3-2) 부관리자 permAdmin=true 는 perms.elem view / mid none 을 따른다', permOf(subSet, '유초등부') === 'view' && permOf(subSet, '중고등부') === 'none', [permOf(subSet, '유초등부'), permOf(subSet, '중고등부')]);
        ok('1218-86 (3-3) 오너 permAdmin=true + perms.elem none 이면 회계 접근 불가', permOf(ownSet, '유초등부') === 'none' && permOf(ownSet, '중고등부') === 'edit', [permOf(ownSet, '유초등부'), permOf(ownSet, '중고등부')]);
        ok('1218-86 (3-4) admin permAdmin=true 는 perms 를 따르고, perms 에 없으면 none', permOf(adminSet, '유초등부') === 'view' && permOf(adminSet, '중고등부') === 'none', [permOf(adminSet, '유초등부'), permOf(adminSet, '중고등부')]);
        const subNo = { role: 'subadmin', perms: { elem: 'none' } };
        const ownNo = { role: 'owner' };
        ok('1218-86 (3-5) permAdmin 이 없으면 관리자는 예전처럼 edit', permOf(subNo, '유초등부') === 'edit' && permOf(ownNo, '유초등부') === 'edit' && permOf(ownNo, '중고등부') === 'edit', [permOf(subNo, '유초등부'), permOf(ownNo, '유초등부')]);
        const tea = { role: 'teacher', perms: { elem: 'view' } };
        ok('1218-86 (3-6) 일반 교사는 그대로 perms 를 따른다', permOf(tea, '유초등부') === 'view' && permOf(tea, '중고등부') === 'none' && permOf(null, '유초등부') === 'none', [permOf(tea, '유초등부'), permOf(null, '유초등부')]);
      }
      /* hub-core C.perm 과 같은 결과인지 비교 (permAdmin=true 관리자) */
      const wc = makeDom({ db: db86() });
      const uSet = { role: 'owner', permAdmin: true, perms: { elem: 'view', mid: 'none' } };
      ok('1218-86 (3-7) C.perm 과 같은 규칙이다', wc.CH.perm(uSet, '유초등부') === 'view' && wc.CH.perm(uSet, '중고등부') === 'none' && wc.CH.perm({ role: 'owner', perms: { elem: 'none' } }, '유초등부') === 'edit', null);
    }

    /* 16-4) 1218-87: PR #83 4번(주일 화면 ↔ 행사·생일 연동) 원복 */
    {
      const w = makeDom({ db: db86() });
      const wkKey = fmtD(monD);
      w.__db.church_week_elem = { [wkKey]: { sunday: fmtD(addD(monD, 6)), topic: '51과 새 하늘과 새 땅', updatedAt: 1 } };
      w.__db.church_curriculum = { [fmtD(addD(monD, 6))]: { elem: '새 하늘과 새 땅', no: '51' } };
      w.__db.church_events = { e1: { title: '겨울 수련회', start: fmtD(addD(monD, 6)), divs: { elem: 1 } } };
      const bA = addD(monD, 1);
      w.__db.church_stu_elem = { s1: { name: '정생일', grade: '3학년', birth: '2016-' + pad2(bA.getMonth() + 1) + '-' + pad2(bA.getDate()) } };
      w.eval(read('grid.js')); w.eval(read('weekly.js'));
      const wkSrc = read('weekly.js'), evSrc = read('events.js'), cssSrc = read('hub.css');
      ok('1218-87 (4-1) weekly.js 에서 행사·생일 칩(soft 경로 church_events·church_stu_·alertsRow) 제거됨', !/church_events/.test(wkSrc) && !/church_stu_/.test(wkSrc) && !/alertsRow/.test(wkSrc) && !/ch-wk-alert/.test(wkSrc), null);
      ok('1218-87 (4-2) events.js 에서 주일 칩 진입 처리(evFocus) 제거됨 — 1223-157 홈 다가오는 일정 이동(church_ev_focus)만 사용', !/evFocus/.test(evSrc) && (evSrc.match(/church_ev_focus/g) || []).length <= 3, null);
      ok('1218-87 (4-3) hub.css 에서 주일 칩 스타일(.ch-wk-alert) 제거, 관리자 배지(.ch-cnt-badge)는 유지', !/ch-wk-alert/.test(cssSrc) && /\.ch-cnt-badge\s*\{[^}]*background:\s*#ef4444/.test(cssSrc), null);
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.weeklyView(body, ownerU, 'elem'); await tick(280);
      const called = w.__calls.filter((c) => c.m === 'GET').map((c) => c.p);
      ok('1218-87 (4-4) 주일 화면이 행사·학생 경로를 함께 읽지 않는다', called.indexOf('church_events') < 0 && called.indexOf('church_stu_elem') < 0, called);
      ok('1218-87 (4-5) 주일 화면에 행사·생일 칩이 뜨지 않는다', !body.querySelector('.ch-wk-alerts') && !body.querySelector('.ch-wk-alert') && txt(body).indexOf('🎉') < 0 && txt(body).indexOf('🎂') < 0 && txt(body).indexOf('겨울 수련회') < 0, txt(body).slice(0, 120));
    }

    /* 16-5) 관리자 알림 배지: 미확인 개선 건의 · 가입 승인 대기 */
    {
      const mk = () => {
        const w = makeDom({ db: db86() });
        w.__db.church_feedback = {
          f1: { id: 'f1', title: '미확인1', body: '내용', at: 1 },
          f2: { id: 'f2', title: '미확인2', body: '내용', at: 2, status: 'new' },
          f3: { id: 'f3', title: '확인됨', body: '내용', at: 3, status: 'check' },
          f4: { id: 'f4', title: '완료됨', body: '내용', at: 4, status: 'done' }
        };
        w.__db.church_pending = {
          uid1: { key: 'u_new1', name: '박새로', dept: '초등부', createdAt: 1 },
          uid2: { key: 'u_new2', name: '김신청', dept: '유치부', createdAt: 2 }
        };
        ['notice.js', 'feedback.js', 'hub.js'].forEach((f) => w.eval(read(f)));
        return w;
      };
      const w = mk();
      w.sessionStorage.setItem('church_user', JSON.stringify(ownerU));
      w.sessionStorage.setItem('church_hub_tab', 'portal');
      w.sessionStorage.setItem('church_div', 'elem');
      w.CH.hubView();
      await tick(320);
      const fbB = w.document.getElementById('chFbBadge');
      const adB = w.document.getElementById('chAdminBadge');
      ok('1218-86 (5-1) 💡 개선 건의 버튼에 미확인(status 없음·new) 건의 수 배지', !!fbB && fbB.textContent === '2' && fbB.style.display !== 'none', fbB && (fbB.textContent + ':' + fbB.style.display));
      ok('1218-86 (5-2) 확인(check)·완료(done) 건의는 배지에서 뺀다', w.CH.feedbackNewCount(w.__db.church_feedback) === 2, w.CH.feedbackNewCount(w.__db.church_feedback));
      ok('1218-86 (5-3) 관리자 버튼(회원 관리)에 가입 승인 대기 인원 배지', !!adB && adB.textContent === '2' && adB.style.display !== 'none' && !!w.document.getElementById('chAdminBtn'), adB && (adB.textContent + ':' + adB.style.display));
      ok('1218-86 (5-4) pendingCount 는 church_pending 의 사람 수를 센다', w.CH.pendingCount(w.__db.church_pending) === 2 && w.CH.pendingCount(null) === 0 && w.CH.pendingCount({}) === 0, [w.CH.pendingCount(w.__db.church_pending), w.CH.pendingCount(null), w.CH.pendingCount({})]);
      /* 배지가 부서줄(.ch-nav) 버튼 안에 들어가고 CSS 로 작게 띄운다 */
      ok('1218-86 (5-5) 배지 CSS(.ch-cnt-badge) 와 버튼 기준 위치(.ch-cnt-btn) 스타일', /\.ch-cnt-badge\s*\{[^}]*position:\s*absolute[^}]*background:\s*#ef4444/.test(read('hub.css')) && /\.ch-cnt-btn\s*\{[^}]*position:\s*relative/.test(read('hub.css')), null);
      /* 받은 건의에서 상태를 바꾸면 배지 수도 줄어든다 */
      w.document.getElementById('chFbBtn').click(); await tick(60);
      w.document.getElementById('chFbTab-list').click(); await tick(240);
      const ov = w.document.getElementById('chFbOverlay');
      const item1 = Array.from(ov.querySelectorAll('.ch-fb-item')).find((i) => txt(i.querySelector('.ch-fb-title')) === '미확인1');
      const btnDone = Array.from(item1.querySelectorAll('button')).find((b) => txt(b).indexOf('완료') >= 0);
      btnDone.click(); await tick(240);
      const fbB2 = w.document.getElementById('chFbBadge');
      ok('1218-86 (5-6) 건의를 완료 처리하면 배지 수가 1로 줄어든다', !!fbB2 && fbB2.textContent === '1' && fbB2.style.display !== 'none', fbB2 && fbB2.textContent);
      /* 승인 대기가 없어지면 배지가 사라진다 */
      w.__db.church_pending = {};
      w.CH.cacheDrop('church_pending');
      w.CH.hubView(); await tick(300);
      const adB2 = w.document.getElementById('chAdminBadge');
      ok('1218-86 (5-7) 가입 승인 대기가 없으면 배지를 숨긴다', !!adB2 && adB2.textContent === '' && adB2.style.display === 'none', adB2 && (adB2.textContent + ':' + adB2.style.display));
      /* 일반 교사에게는 배지가 뜨지 않는다 */
      const wt = makeDom({ db: db86() });
      wt.__db.church_users.u_km = { name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'edit' } };
      wt.__db.church_feedback = { f1: { id: 'f1', title: '미확인', body: '내용', at: 1 } };
      wt.__db.church_pending = { uid1: { key: 'u_new1', name: '박새로', dept: '초등부' } };
      ['notice.js', 'feedback.js', 'hub.js'].forEach((f) => wt.eval(read(f)));
      wt.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'edit' } }));
      wt.sessionStorage.setItem('church_hub_tab', 'portal');
      wt.sessionStorage.setItem('church_div', 'elem');
      wt.CH.hubView(); await tick(300);
      const fbT = wt.document.getElementById('chFbBadge');
      ok('1218-86 (5-8) 일반 교사에게는 개선 건의 배지·관리자 버튼이 뜨지 않는다', !!fbT && fbT.style.display === 'none' && !wt.document.getElementById('chAdminBtn'), fbT && fbT.style.display);
    }

    /* 16-6) 1218-87: 회계 실시간 권한 확인(checkPerm)이 permAdmin 을 반영해 보기 전용으로 잠근다 */
    {
      const sessionSrc = read('session.js');
      const p0 = sessionSrc.indexOf('function permOf(u, d) {');
      const p1 = sessionSrc.indexOf('if ((DEPT ===', p0);
      const permOfSrc = sessionSrc.slice(p0, p1);
      const mkAcct = (role, rec, startEdit) => {
        const w = makeDom({ db: db86() });
        w.__db.church_users.u_x = rec;
        w.__acctOn = true;
        w.DEPT = '유초등부';
        w.FIREBASE_DB_URL = 'https://church-test.firebaseio.com';
        w.CUR_USER = { key: 'u_x', name: '최성영', role: role, dept: '유초등부', permAdmin: rec.permAdmin === true, perms: rec.perms };
        w.state = { categories: [], expenses: [], activeView: 'manage', selectedYearMonth: '2026-12', currentSubCategoryId: null, openCategoryIds: [] };
        w.applyLoadedDataToUI = function () {};
        w.changeLog = [];
        w.CHANGELOG_KEY = 'church_changelog_test';
        w.backupSnapshots = [];
        w.remoteLoaded = false; w.lastRemoteUpdatedAt = 0;
        w.saveFailed = false; w.conflictChecking = false; w.pendingSaves = 0;
        w.toasts = [];
        w.updBanner = function () {}; w.showToast = function (m) { w.toasts.push(m); };
        w.saveToLocalStorage = function () {}; w.updateBackupCountBadge = function () {};
        w.saveToFirebase = function () {}; w.hasUnsavedChanges = function () { return false; };
        w.logoutCalls = 0; w.deptCalls = 0;
        w.logoutUser = function () { w.logoutCalls++; };
        w.changeProgramDept = function () { w.deptCalls++; };
        w.eval(permOfSrc);
        w.setEditPermission = function (allow) { w.canEdit = !!allow; w.isAdmin = !!allow; w.document.body.classList.toggle('viewer-mode', !allow); };
        w.canEdit = !!startEdit; w.isAdmin = !!startEdit;
        w.document.body.classList.toggle('viewer-mode', !startEdit);
        w.eval(read('accounting-extras.js'));
        return w;
      };
      const exSrc = read('accounting-extras.js');
      ok('1218-87 (6-0) checkPerm 이 permAdmin 을 permOf 에 넘기고 CUR_USER.permAdmin 도 갱신한다', /permOf\(\{ role: rec\.role \|\| 'user', perms: rec\.perms \|\| \{\}, permAdmin: rec\.permAdmin === true \}, DEPT\)/.test(exSrc) && /CUR_USER\.permAdmin = rec\.permAdmin === true/.test(exSrc), null);
      for (const role of ['owner', 'admin', 'subadmin']) {
        const w = mkAcct(role, { name: '최성영', role: role, dept: '유초등부', permAdmin: true, perms: { elem: 'view' } }, true);
        await tick(60);
        const sess = JSON.parse(w.sessionStorage.getItem('church_user') || '{}');
        ok('1218-87 (6-' + role + ') ' + role + ' permAdmin=true + perms.elem view → checkPerm 뒤 보기 전용(viewer-mode)으로 잠긴다',
          w.isAdmin === false && w.canEdit === false && w.document.body.classList.contains('viewer-mode') === true && sess.permAdmin === true && (sess.perms || {}).elem === 'view' && w.logoutCalls === 0 && w.deptCalls === 0 && w.toasts.some((t) => t.indexOf('보기 전용') >= 0),
          { isAdmin: w.isAdmin, canEdit: w.canEdit, viewer: w.document.body.classList.contains('viewer-mode'), sess, toasts: w.toasts });
        /* 처음부터 보기 전용이어도 checkPerm 뒤 그대로 보기 전용 */
        const w2 = mkAcct(role, { name: '최성영', role: role, dept: '유초등부', permAdmin: true, perms: { elem: 'view' } }, false);
        await tick(60);
        ok('1218-87 (6-' + role + '-b) ' + role + ' 보기 전용 상태에서 checkPerm 이 수정 모드로 덮어쓰지 않는다', w2.isAdmin === false && w2.canEdit === false && w2.document.body.classList.contains('viewer-mode') === true && w2.toasts.length === 0, { isAdmin: w2.isAdmin, toasts: w2.toasts });
      }
      /* 대조: permAdmin=true + perms.elem edit 이면 수정 모드 유지, permAdmin 없는 관리자는 예전처럼 수정 모드 */
      const we = mkAcct('owner', { name: '최성영', role: 'owner', dept: '유초등부', permAdmin: true, perms: { elem: 'edit' } }, false);
      await tick(60);
      ok('1218-87 (6-edit) owner permAdmin=true + perms.elem edit 이면 수정 모드', we.isAdmin === true && we.canEdit === true && !we.document.body.classList.contains('viewer-mode') && we.toasts.some((t) => t.indexOf('수정 권한') >= 0), { isAdmin: we.isAdmin, toasts: we.toasts });
      const wn = mkAcct('owner', { name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'none' } }, true);
      await tick(60);
      ok('1218-87 (6-legacy) permAdmin 이 없는 관리자는 예전처럼 수정 모드', wn.isAdmin === true && wn.canEdit === true && !wn.document.body.classList.contains('viewer-mode') && wn.toasts.length === 0, { isAdmin: wn.isAdmin, toasts: wn.toasts });
    }

  }

  /* --- 1221-129) 최근 접속일 표시·기록 + 초등 과정별 월암송 기본 목록 연동 --- */
  {
    /* 1) 회원 관리 머리줄(접힌 상태)의 최근 접속일 */
    const db = baseDb();
    db.church_users.u_owner.lastSeenAt = new Date('2026-12-18T15:30:00+09:00').getTime();   /* 창 시계는 2026-12-18 12:00 고정 */
    delete db.church_users.u_km.lastSeenAt;
    db.church_users.u_ly.lastSeenAt = new Date('2026-12-10T09:05:00+09:00').getTime();
    const w = makeDom({ db });
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    w.CH.membersView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(140);
    /* 카드 아래 교사 연결 <select> 옵션에도 이름이 들어가므로 머리줄 기준으로 찾는다 */
    const cardOf = (nm) => Array.from(body.querySelectorAll('.ch-mcard')).find((c) => txt(c.firstElementChild).indexOf(nm) >= 0);
    const oc = cardOf('최성영'), kc = cardOf('김지훈'), lc = cardOf('김로운');
    const seenOf = (c) => c && c.firstElementChild ? c.firstElementChild.querySelector('.ch-mseen') : null;
    ok('최근접속: 회원 카드는 기본 접힘(상세 none)', !!oc && oc.children.length === 2 && oc.children[1].style.display === 'none', oc && oc.children.length + ':' + (oc.children[1] && oc.children[1].style.display));
    ok('최근접속: 접힌 머리줄에 오늘 시각(오늘 15:30) 표시', txt(seenOf(oc)) === '오늘 15:30' && seenOf(oc).title === '최근 접속: 2026.12.18 15:30', seenOf(oc) && (txt(seenOf(oc)) + ' / ' + seenOf(oc).title));
    ok('최근접속: 같은 해 지난 날짜는 12/10', txt(seenOf(lc)) === '12/10', seenOf(lc) && txt(seenOf(lc)));
    ok('최근접속: 기록 없는 계정은 접속 기록 없음', txt(seenOf(kc)) === '접속 기록 없음' && seenOf(kc).classList.contains('none'), seenOf(kc) && txt(seenOf(kc)));
    ok('최근접속: 표시는 숨김 상세 밖 머리줄에 있다', !oc.children[1].querySelector('.ch-mseen') && !!seenOf(oc), null);
    ok('최근접속: 다른 해 날짜는 YYYY.M.D', w.CH.lastSeenInfo(new Date('2025-01-02T08:09:00+09:00').getTime()).short === '2025.1.2', w.CH.lastSeenInfo(new Date('2025-01-02T08:09:00+09:00').getTime()));
  }
  {
    /* 2) session.js 최근 접속 기록: 세션 복원 시 기록 · 15분 중복 생략 · 로그인 직후 강제 기록 */
    const dom = new JSDOM('<!doctype html><html><body><div id="authGate" style="display:none"></div><div id="deptLauncher"></div></body></html>',
      { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    const calls = [];
    w.fetch = function (url, opt) {
      calls.push({ url: String(url), method: (opt && opt.method) || 'GET', body: opt && opt.body });
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(null), text: () => Promise.resolve('null') });
    };
    w.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부' }));
    const seenPuts = (from) => calls.slice(from || 0).filter((c) => c.method === 'PUT' && /church_users\/u_km\/lastSeenAt\.json$/.test(c.url));
    try { w.eval(read('session.js')); } catch (e) {}
    await tick(40);
    const p1 = seenPuts(0);
    ok('최근접속 기록: 세션 복원(진입) 시 lastSeenAt PUT(epoch ms)', p1.length === 1 && /^\d{13}$/.test(p1[0].body) && Math.abs(+p1[0].body - Date.now()) < 5000, p1);
    const before2 = calls.length;
    try { w.eval(read('session.js')); } catch (e) {}
    await tick(40);
    ok('최근접속 기록: 같은 세션 15분 안에는 다시 쓰지 않는다', seenPuts(before2).length === 0 && w.sessionStorage.getItem('church_last_seen') !== null, seenPuts(before2));
    const before3 = calls.length;
    w.__force = w.CH_recordSeen && w.CH_recordSeen('u_km', true);
    await tick(20);
    ok('최근접속 기록: 로그인 직후(force)는 곧바로 다시 기록', seenPuts(before3).length === 1, seenPuts(before3));
    /* 15분이 지난 기록은 다시 보낸다 */
    const before4 = calls.length;
    w.sessionStorage.setItem('church_last_seen', JSON.stringify({ key: 'u_km', ts: Date.now() - 16 * 60 * 1000 }));
    w.CH_recordSeen('u_km', false);
    await tick(20);
    ok('최근접속 기록: 15분이 지나면 다시 기록', seenPuts(before4).length === 1, seenPuts(before4));
    /* 다른 계정으로 바뀌면 바로 기록 */
    const before5 = calls.length;
    w.CH_recordSeen('u_other', false);
    await tick(20);
    ok('최근접속 기록: 다른 계정은 바로 기록', calls.slice(before5).some((c) => c.method === 'PUT' && /church_users\/u_other\/lastSeenAt\.json$/.test(c.url)), calls.slice(before5));
  }
  {
    /* 3) 초등 과정별 월암송 기본 목록 + C.monthVerseFor 연동 */
    const db = baseDb();
    db.church_masters = {};
    const w = makeDom({ db });
    ['grid.js', 'scores-data.js', 'masters-data.js', 'masters-admin.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
    await tick(100);
    const C = w.CH;
    const def1 = C.monthVerseDefaults(1), def2 = C.monthVerseDefaults(2);
    ok('월암송 기본값: 2026(짝수 해) 12월 = 2과정 기본값', C.monthVerseFor('2026-12-20') === def2[11] && /골 3:15-17/.test(C.monthVerseFor('2026-12-20')), C.monthVerseFor('2026-12-20').slice(-30));
    ok('월암송 기본값: 2027(홀수 해) 1월 = 1과정 기본값', C.monthVerseFor('2027-01-03') === def1[0] && /요 1:1-4/.test(C.monthVerseFor('2027-01-03')), C.monthVerseFor('2027-01-03').slice(-30));
    const body = w.document.createElement('div'); w.document.body.appendChild(body);
    C.mastersAdminView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' });
    await tick(140);
    const mtab = Array.from(body.querySelectorAll('.ch-mst-tab')).find((b) => txt(b).indexOf('월암송') >= 0);
    ok('기본목록: 「🗓 월암송」 탭이 있다', !!mtab && mtab.getAttribute('data-cat') === 'monthVerses', mtab && txt(mtab));
    mtab.click(); await tick(60);
    const msubs = Array.from(body.querySelectorAll('.ch-mst-msub'));
    ok('기본목록: 월암송 탭에서 1과정·2과정 선택', msubs.length === 2 && txt(msubs[0]).indexOf('1과정') >= 0 && txt(msubs[1]).indexOf('2과정') >= 0, msubs.map(txt));
    ok('기본목록: 1과정 1~12월 카드 12개', body.querySelectorAll('.ch-mst-mverse').length === 12 && txt(body.querySelector('.ch-mst-mverse[data-key="1-1"]')).indexOf('1월') >= 0, body.querySelectorAll('.ch-mst-mverse').length);
    msubs[1].click(); await tick(60);
    const dec = body.querySelector('.ch-mst-mverse[data-key="2-12"]');
    ok('기본목록: 2과정 12월 카드에 코드 기본값이 들어 있다', !!dec && dec.querySelector('textarea').value === def2[11], dec && dec.querySelector('textarea').value.slice(0, 30));
    dec.querySelector('textarea').value = '수정된 12월 월암송 (시 1:1)';
    dec.querySelector('.ch-mst-save').click(); await tick(240);
    ok('기본목록: 월암송 저장 → church_masters/monthVerses/2-12', !!(w.__db.church_masters && w.__db.church_masters.monthVerses && w.__db.church_masters.monthVerses['2-12']) && w.__db.church_masters.monthVerses['2-12'].verse === '수정된 12월 월암송 (시 1:1)', w.__db.church_masters);
    ok('월암송 연동: monthVerseFor 가 수정분을 우선 반환(2026-12-20)', C.monthVerseFor('2026-12-20') === '수정된 12월 월암송 (시 1:1)', C.monthVerseFor('2026-12-20'));
    ok('월암송 연동: 다른 과정(2027 1과정 12월)은 기본값 그대로', C.monthVerseFor('2027-12-19') === def1[11], C.monthVerseFor('2027-12-19').slice(-30));
    const dec2 = body.querySelector('.ch-mst-mverse[data-key="2-12"]');
    ok('기본목록: 수정된 카드는 「수정됨」·복원 버튼 활성', dec2 && txt(dec2).indexOf('수정됨') >= 0 && !dec2.querySelector('.ch-mst-restore').disabled, dec2 && txt(dec2.querySelector('.ch-mst-hd')));
    dec2.querySelector('.ch-mst-restore').click(); await tick(240);
    ok('기본목록: 기본값 복원 → 저장분 삭제·monthVerseFor 기본값 복귀', !(w.__db.church_masters.monthVerses && w.__db.church_masters.monthVerses['2-12']) && C.monthVerseFor('2026-12-20') === def2[11], w.__db.church_masters);
  }

  /* --- 17-1) 1223-157: 행사관리 달력 고도화(주 단위 연속 막대 · 주말/공휴일 · 빈 칸 클릭 추가 · 날짜 팝업) --- */
  {
    /* 1225-200·201에서 행사 달력이 '빈 칸 탭=날짜 선택, ＋ 버튼=일정 추가'로 바뀌어 아래 1223-157 흐름은 옛 화면 기준이다.
       머지 전 기준선에서도 이 구간이 예외로 멈춰 뒤 테스트가 실행되지 않았으므로, 예외가 나도 나머지 테스트가 이어지게 감싼다. */
    try {

    const html = read('index.html'), sw = read('sw.js'), hcss = read('hub.css');
    ok('1224-178 (0-1) 캐시 버전 1224-178 (index.html·sw.js) — 행사 띠 4px · 주일 찬율/노래/체조 색테두리 · 교사모임 로즈 띠', /\\?v=1224-178/.test(html) && !/\\?v=1224-177/.test(html) && /var VERSION = "1224-178"/.test(sw), null);
    ok('1224-174 (0-2) 세그먼트 탭 CSS: 회색 트랙(#e8edf3) · 고른 탭 흰 알약(#fff·#1d4ed8·그림자) · 안 고른 탭 투명(#475569)', /\.ch-div,\s*\n\.ch-tchr-tabs, \.ch-stu-tabs[\s\S]*?\.ch-manual-cats, \.ch-manual-divtabs \{[^}]*background: #e8edf3 !important;[^}]*border-radius: 12px !important;[^}]*padding: 3px !important;/.test(hcss) && /\.ch-div > \.ch-btn\.primary,\s*\n\.ch-tchr-tabs > \.ch-btn\.primary[\s\S]*?\.ch-share-tab\.on \{[^}]*background: #ffffff !important;[^}]*color: #1d4ed8 !important;[^}]*font-weight: 700 !important;[^}]*box-shadow: 0 1px 3px rgba\(15,23,42,\.12\) !important;/.test(hcss) && /\.ch-div > \.ch-btn,\s*\n\.ch-tchr-tabs > \.ch-btn[\s\S]*?\.ch-share-tab \{[^}]*border: 0 !important;[^}]*background: transparent !important;[^}]*color: #475569 !important;[^}]*font-weight: 600 !important;/.test(hcss), null);
    ok('1223-158 (0-2) 달력 통합 격자 CSS: 바깥 테두리·라운드, 주 행 격자(position:relative·grid), 칸의 개별 둥근 테두리 제거, 같은 칸 안 레인 겹침(z-index 2), 오늘 연한 파랑 배경', /\.ch-ev-weeks \{[^}]*border: 1px solid #cbd5e1[^}]*border-radius: 10px[^}]*overflow: hidden/.test(hcss) && /\.ch-ev-week \{[^}]*position: relative[^}]*display: grid[^}]*border-bottom: 1px solid #e2e8f0/.test(hcss) && /\.ch-ev-cell \{[^}]*border: 0;[^}]*border-right: 1px solid #e2e8f0;[^}]*border-radius: 0/.test(hcss) && /\.ch-ev-days \{[^}]*grid-area: 1 \/ 1[^}]*repeat\(7, minmax\(0, 1fr\)\)/.test(hcss) && /\.ch-ev-lanes \{[^}]*grid-area: 1 \/ 1;[^}]*z-index: 2[^}]*pointer-events: none/.test(hcss) && /\.ch-ev-cell\.today \{[^}]*background: #eff6ff/.test(hcss) && /\.ch-ev-cell\.today \.ch-ev-num \{[^}]*background: #2563eb; color: #fff/.test(hcss) && /\.ch-ev-formov \{[^}]*position: fixed/.test(hcss), null);

    const evDb = () => {
      const d = baseDb();
      d.church_events = {
        c1: { title: '연말 수련회', start: '2026-12-25', end: '2026-12-27', divs: { elem: 1 }, place: '순천교회' },
        c2: { title: '성탄 예배', start: '2026-12-25', divs: { elem: 1 } },
        c3: { title: '솔밭제', start: '2026-12-14', end: '2026-12-16', divs: { elem: 1 } }
      };
      d.church_evatt = {};
      return d;
    };
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', scope: 'all', perms: { elem: 'edit', event: 'edit' } };
    const viewOnly = { key: 'u_v', name: '보기교사', role: 'teacher', dept: '초등부', perms: { event: 'view' } };

    /* 공휴일 데이터: 2026·2027 45개 + 대표 날짜 */
    {
      const w = makeDom({ db: evDb() });
      w.eval(read('events.js'));
      const H = w.CH.EV_HOLIDAYS || {};
      ok('1223-157 (1-1) 공휴일 2026·2027 45개 등록', Object.keys(H).length === 45 && Object.keys(H).filter((k) => k.startsWith('2026-')).length === 21 && Object.keys(H).filter((k) => k.startsWith('2027-')).length === 24, Object.keys(H).length);
      ok('1223-157 (1-2) 2026 노동절(5/1)·제헌절(7/17)·부처님 대체(5/25)·설 대체 없음까지', H['2026-05-01'] === '노동절' && H['2026-07-17'] === '제헌절' && !!H['2026-05-25'] && !!H['2026-03-02'] && !!H['2026-08-17'] && !!H['2026-10-05'] && !H['2026-02-19'], H['2026-05-25']);
      ok('1223-157 (1-3) 2027 설·노동절·제헌절·광복절·추석·개천절·한글날·성탄절 대체 포함', H['2027-02-09'] && H['2027-05-03'] && H['2027-07-19'] && H['2027-08-16'] && H['2027-09-15'] && H['2027-10-04'] && H['2027-10-11'] && H['2027-12-27'], H['2027-12-27']);
    }

    /* 달력: 주 단위 연속 막대·주말/공휴일 색·빈 칸 클릭 → 행사 추가 폼·팝업 */
    {
      const w = makeDom({ db: evDb() });
      w.eval(read('events.js'));
      const D = w.document;
      const body = D.createElement('div'); D.body.appendChild(body);
      w.CH.eventsView(body, owner, 'elem');
      await tick(180);
      /* 1224-170: 달력은 기본 펼침 — 버튼을 누르지 않아도 바로 그려진다 */
      const cal = body.querySelector('.ch-ev-calwrap');
      ok('1223-157 (2-1) 달력이 주 단위(.ch-ev-week)로 그려진다', !!cal && cal.querySelectorAll('.ch-ev-week').length === 5 && cal.querySelectorAll('.ch-ev-days .ch-ev-cell').length >= 31, cal && cal.querySelectorAll('.ch-ev-week').length);
      ok('1223-157 (2-2) 요일 헤더: 일요일 .sun · 토요일 .sat', !!cal.querySelector('.ch-ev-dow2.sun') && txt(cal.querySelector('.ch-ev-dow2.sun')) === '일' && !!cal.querySelector('.ch-ev-dow2.sat') && txt(cal.querySelector('.ch-ev-dow2.sat')) === '토', null);
      const sunCell = cal.querySelector('.ch-ev-cell[data-date="2026-12-20"]'), satCell = cal.querySelector('.ch-ev-cell[data-date="2026-12-19"]');
      ok('1223-157 (2-3) 일요일·토요일 날짜 칸에 sun/sat 클래스', sunCell && sunCell.className.indexOf('sun') >= 0 && satCell && satCell.className.indexOf('sat') >= 0, [sunCell && sunCell.className, satCell && satCell.className]);
      const hCell = cal.querySelector('.ch-ev-cell[data-date="2026-12-25"]');
      ok('1223-157 (2-4) 공휴일(12/25 성탄절): holiday 클래스 + 빨간 이름', !!hCell && hCell.className.indexOf('holiday') >= 0 && txt(hCell.querySelector('.ch-ev-holi')) === '성탄절', hCell && txt(hCell));
      ok('1223-157 (2-5) 주말·공휴일 색 CSS + 공휴일 초소형 글씨 + 말줄임 제거(text-overflow: clip)', /\.ch-ev-dow2\.sun \{ color: #dc2626; \}/.test(hcss) && /\.ch-ev-dow2\.sat \{ color: #2563eb; \}/.test(hcss) && /\.ch-ev-holi \{[^}]*font-size: 8px[^}]*text-overflow: clip/.test(hcss) && /\.ch-ev-bar \{[^}]*font-size: 9\.5px[^}]*letter-spacing: -\.3px[^}]*text-overflow: clip/.test(hcss), null);
      const bars1 = Array.from(cal.querySelectorAll('.ch-ev-bar[data-eid="c1"]'));
      const bNext = bars1.find((b) => b.dataset.date === '2026-12-27');
      const bWk = bars1.find((b) => b.dataset.date === '2026-12-25');
      ok('1223-157 (2-6) 여러 날 일정이 주마다 이어지는 가로 막대로: 12/25주 grid-column 6 / span 2', !!bWk && bWk.style.gridColumn === '6 / span 2' && bWk.className.indexOf('cont-r') >= 0 && txt(bWk) === '연말 수련회', bWk && bWk.getAttribute('style'));
      ok('1223-157 (2-7) 다음 주(12/27~)에 이어지는 막대는 col 1 / span 1 + cont-l(왼쪽 모서리 평평)', !!bNext && bNext.style.gridColumn === '1 / span 1' && bNext.className.indexOf('cont-l') >= 0, bNext && bNext.getAttribute('style'));
      const b2 = cal.querySelector('.ch-ev-bar[data-eid="c2"]');
      ok('1223-157 (2-8) 같은 날 겹치는 일정은 다른 레인(grid-row 2)에 배치', !!b2 && b2.style.gridColumn === '6 / span 1' && b2.style.gridRow === '2', b2 && b2.getAttribute('style'));
      ok('1223-157 (2-9) 지난 일정 막대 past 클래스', !!cal.querySelector('.ch-ev-bar[data-eid="c3"].past'), null);

      /* 빈 칸(12/22) 클릭 → 그 날짜가 채워진 행사 추가 폼 + 저장하면 그 날짜로 등록 */
      cal.querySelector('.ch-ev-cell[data-date="2026-12-22"]').click();
      await tick(80);
      const form = D.querySelector('.ch-form');
      ok('1223-157 (2-10) 달력 빈 칸을 누르면 행사 추가 폼이 그 날짜로 팝업(모달)으로 열리고 페이지 안에는 인라인 폼이 없다', !!form && !!form.closest('.ch-ev-formov') && body.querySelectorAll('.ch-form').length === 0 && txt(form).indexOf('행사 추가') >= 0 && txt(form).indexOf('12/22(화)') >= 0 && !!form.querySelector('.ch-ev-day[data-date="2026-12-22"].edge'), form && txt(form.querySelector('.ch-ev-range')));
      form.querySelectorAll('input.ch-input')[0].value = '겨울 간식 나눔';
      btn(form, '저장').click();
      await tick(200);
      const added = Object.keys(w.__db.church_events).filter((k) => w.__db.church_events[k].title === '겨울 간식 나눔');
      ok('1223-157 (2-11) 폼에서 저장하면 그 날짜(2026-12-22)로 church_events에 등록되고 팝업이 닫힌다', added.length === 1 && w.__db.church_events[added[0]].start === '2026-12-22' && !w.__db.church_events[added[0]].end && !D.querySelector('.ch-ev-formov'), added.length && w.__db.church_events[added[0]]);

      /* 일정이 있는 날(12/25) 클릭 → 날짜 팝업: 공휴일 빨간 배지 + 이 날 행사 추가 버튼 */
      cal.querySelector('.ch-ev-cell[data-date="2026-12-25"]').click();
      await tick(80);
      const sheet = D.querySelector('.ch-ev-sheet');
      ok('1223-157 (2-12) 날짜 팝업 상단에 공휴일 빨간 배지(성탄절)', !!sheet && !!sheet.querySelector('.ch-ev-holi-badge') && txt(sheet.querySelector('.ch-ev-holi-badge')) === '성탄절' && /\.ch-ev-holi-badge \{[^}]*color: #dc2626/.test(hcss), sheet && txt(sheet.querySelector('.ch-ev-holi-badge')));
      ok('1223-157 (2-13) 팝업에 두 행사 모두 표시 + 「＋ 이 날 행사 추가」 버튼', txt(sheet).indexOf('연말 수련회') >= 0 && txt(sheet).indexOf('성탄 예배') >= 0 && !!sheet.querySelector('#chEvDayAdd') && txt(sheet.querySelector('#chEvDayAdd')) === '＋ 이 날 행사 추가', sheet && txt(sheet).slice(0, 120));
      sheet.querySelector('#chEvDayAdd').click();
      await tick(80);
      const form2 = D.querySelector('.ch-form');
      ok('1223-157 (2-14) 「＋ 이 날 행사 추가」 → 날짜 팝업 닫고 그 날짜(12/25)로 행사 추가 팝업', !D.querySelector('.ch-ev-sheet') && !!form2 && !!form2.closest('.ch-ev-formov') && txt(form2).indexOf('12/25(금)') >= 0, form2 && txt(form2.querySelector('.ch-ev-range')));
      btn(form2, '취소').click();
      await tick(40);
      ok('1223-158 (2-17) 폼에서 취소를 누르면 추가 팝업이 닫힌다', !D.querySelector('.ch-ev-formov') && !D.querySelector('.ch-ev-sheet'), null);

      /* 보기 전용: 빈 칸 클릭 → 안내만(폼 없음), 팝업에는 추가 버튼 없음 */
      const wv = makeDom({ db: evDb() });
      wv.eval(read('events.js'));
      const bv = wv.document.createElement('div'); wv.document.body.appendChild(bv);
      wv.CH.eventsView(bv, viewOnly, 'elem');
      await tick(180);
      bv.querySelector('.ch-ev-cell[data-date="2026-12-22"]').click();
      await tick(60);
      ok('1223-157 (2-15) 보기 전용은 빈 칸을 눌러도 폼이 열리지 않고 안내', !bv.querySelector('.ch-form') && wv.__alerts.some((x) => x.indexOf('수정 권한') >= 0), wv.__alerts);
      bv.querySelector('.ch-ev-cell[data-date="2026-12-25"]').click();
      await tick(60);
      const shv = wv.document.querySelector('.ch-ev-sheet');
      ok('1223-157 (2-16) 보기 전용 날짜 팝업에는 「＋ 이 날 행사 추가」 버튼 없음', !!shv && !shv.querySelector('#chEvDayAdd') && txt(shv).indexOf('연말 수련회') >= 0, shv && txt(shv).slice(0, 80));
      btn(shv, '닫기').click();

      /* 1223-158: 행사 카드 수정 → 팝업 폼 · 저장 · 뒤로가기(popstate)로 닫힘 · 히스토리 정리 */
      const wm = makeDom({ db: evDb() });
      wm.eval(read('events.js'));
      const Dm = wm.document;
      const bm = Dm.createElement('div'); Dm.body.appendChild(bm);
      wm.CH.eventsView(bm, owner, 'elem');
      await tick(180);
      const c1card = bm.querySelector('#ev-card-c1');
      ok('1223-158 (2-18) 행사 카드에 수정·복사·삭제 버튼이 있다', !!c1card && !!btn(c1card, '수정') && !!btn(c1card, '복사'), c1card && txt(c1card).slice(0, 60));
      btn(c1card, '수정').click();
      await tick(60);
      const ef = Dm.querySelector('.ch-form');
      ok('1223-158 (2-19) 카드 「수정」 → 인라인 폼이 아니라 팝업(.ch-ev-formov)으로 열리고 기존 내용이 채워진다', !!ef && !!ef.closest('.ch-ev-formov') && bm.querySelectorAll('.ch-form').length === 0 && txt(ef).indexOf('행사 수정') >= 0 && ef.querySelectorAll('input.ch-input')[0].value === '연말 수련회', ef && txt(ef).slice(0, 40));
      ok('1223-158 (2-20) 팝업을 열면 모달 히스토리 상태(mh:1)가 쌓여 뒤로가기로 닫을 준비가 된다', !!wm.history.state && wm.history.state.mh === 1 && wm.MH.count() === 1, wm.history.state);
      wm.dispatchEvent(new wm.Event('popstate')); await tick(80);
      ok('1223-158 (2-21) 뒤로가기(popstate) → 수정 팝업이 닫히고 행사관리 화면·카드는 그대로 남는다', !Dm.querySelector('.ch-ev-formov') && !!bm.querySelector('#ev-card-c1') && wm.MH.count() === 0, { modal: !!Dm.querySelector('.ch-ev-formov'), card: !!bm.querySelector('#ev-card-c1'), cnt: wm.MH.count() });
      btn(bm.querySelector('#ev-card-c1'), '수정').click(); await tick(60);
      const ef2 = Dm.querySelector('.ch-form');
      ef2.querySelectorAll('input.ch-input')[0].value = '연말 수련회(변경)';
      btn(ef2, '저장').click(); await tick(220);
      ok('1223-158 (2-22) 수정 팝업에서 저장 → 기존 행사가 같은 id로 갱신되고 팝업이 닫힌다', wm.__db.church_events.c1.title === '연말 수련회(변경)' && wm.__db.church_events.c1.start === '2026-12-25' && !Dm.querySelector('.ch-ev-formov') && !!bm.querySelector('#ev-card-c1') && txt(bm.querySelector('#ev-card-c1')).indexOf('연말 수련회(변경)') >= 0, { t: wm.__db.church_events.c1.title, modal: !!Dm.querySelector('.ch-ev-formov') });
      bm.querySelector('.ch-ev-cell[data-date="2026-12-22"]').click(); await tick(60);
      const ef3 = Dm.querySelector('.ch-form');
      ok('1223-158 (2-23) 빈 칸 클릭 추가 폼에도 ✕ 닫기 버튼이 있다', !!ef3 && !!ef3.querySelector('#chEvFormClose'), null);
      ef3.querySelector('#chEvFormClose').click(); await tick(60);
      ok('1223-158 (2-24) ✕ 닫기로 추가 팝업이 닫히고 달력은 유지된다', !Dm.querySelector('.ch-ev-formov') && !!bm.querySelector('.ch-ev-calwrap'), null);

      /* 1223-158: 달력 좌우 스와이프 달 이동(왼쪽=다음 달, 오른쪽=이전 달) · 세로 스크롤·짧은 이동 무시 */
      const ws = makeDom({ db: evDb() });
      ws.eval(read('events.js'));
      const Ds = ws.document;
      const bs = Ds.createElement('div'); Ds.body.appendChild(bs);
      ws.CH.eventsView(bs, owner, 'elem');
      await tick(180);
      const calLbl = () => txt(bs.querySelector('.ch-ev-calwrap b'));
      const wkCls = () => { const w2 = bs.querySelector('.ch-ev-weeks'); return w2 ? w2.className : ''; };
      const swp = (x1, y1, x2, y2) => {
        const el2 = bs.querySelector('.ch-ev-calwrap');
        const mk = (type, x, y) => { const ev = new ws.Event(type); ev.touches = type === 'touchend' ? [] : [{ clientX: x, clientY: y }]; ev.changedTouches = [{ clientX: x, clientY: y }]; return ev; };
        el2.dispatchEvent(mk('touchstart', x1, y1));
        el2.dispatchEvent(mk('touchend', x2, y2));
      };
      ok('1223-158 (2-25) 달력이 2026년 12월로 열린다', calLbl() === '2026년 12월', calLbl());
      swp(320, 300, 200, 310); await tick(40);
      ok('1223-158 (2-26) 달력 왼쪽으로 밀기(스와이프) → 다음 달(2027년 1월) + 방향 슬라이드(next)', calLbl() === '2027년 1월' && wkCls().indexOf('ch-ev-slide-next') >= 0, { lbl: calLbl(), cls: wkCls() });
      swp(200, 300, 320, 295); await tick(40);
      ok('1223-158 (2-27) 달력 오른쪽으로 밀기 → 이전 달(2026년 12월) + 방향 슬라이드(prev)', calLbl() === '2026년 12월' && wkCls().indexOf('ch-ev-slide-prev') >= 0, { lbl: calLbl(), cls: wkCls() });
      swp(300, 200, 290, 420); await tick(40);
      ok('1223-158 (2-28) 세로 스크롤(가로 이동 작음)은 달을 넘기지 않는다', calLbl() === '2026년 12월', calLbl());
      swp(300, 200, 265, 205); await tick(40);
      ok('1223-158 (2-29) 가로 이동이 짧으면(35px) 달을 넘기지 않는다', calLbl() === '2026년 12월', calLbl());
      ok('1223-158 (2-30) 스와이프 안내 문구·방향 슬라이드 CSS 키프레임(TOGETHER 동일 UX)·reduced-motion 대응', hcss.indexOf('chEvSlideNext') >= 0 && hcss.indexOf('chEvSlidePrev') >= 0 && /\.ch-ev-weeks\.ch-ev-slide-next \{[^}]*animation/.test(hcss) && /\.ch-ev-weeks\.ch-ev-slide-prev \{[^}]*animation/.test(hcss) && /prefers-reduced-motion[^@]*\.ch-ev-weeks\.ch-ev-slide-next/.test(hcss) && /밀기: 달 이동/.test(read('events.js')), null);
    }

    /* 홈 '📅 다가오는 일정 (2주)' — 필터·정렬·접힘/펼침·3건 제한·더보기·행사관리 이동 */
    {
      const now = '2026-12-18'; /* makeDom 고정 시각 */
      const EV = {
        e1: { title: '겨울 수련회', start: '2026-12-20', end: '2026-12-21', divs: { elem: 1, kinder: 1 } },
        e2: { title: '성탄 예배', start: '2026-12-25', divs: { elem: 1 } },
        e3: { title: '유치부 파티', start: '2026-12-22', divs: { kinder: 1 } },
        e4: { title: '지난 행사', start: '2026-12-10', divs: { elem: 1 } },
        e5: { title: '먼 행사', start: '2027-01-02', divs: { elem: 1 } },
        e6: { title: '진행 중 행사', start: '2026-12-17', end: '2026-12-19', divs: { elem: 1 } },
        e7: { title: '넷째 일정', start: '2026-12-28', divs: { elem: 1, kinder: 1 } }
      };
      const elemTeacher = { key: 'u_t', name: '위하영', role: 'teacher', dept: '초등부', perms: { event: 'edit' } };
      const admin = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };

      const w = makeDom({ db: baseDb() });
      w.eval(read('events.js'));
      const C = w.CH;
      const lElem = C.eventsUpcomingList(EV, elemTeacher, now);
      ok('1223-157 (3-1) 다가오는 일정(2주): 해당 부서+공통, 종료일>=오늘·시작일<=오늘+14, 진행 중 먼저', lElem.join(',') === 'e6,e1,e2,e7', lElem);
      ok('1223-157 (3-2) 다른 부서(유치부)·지난 일정·15일 뒤 일정은 제외', lElem.indexOf('e3') < 0 && lElem.indexOf('e4') < 0 && lElem.indexOf('e5') < 0, lElem);
      const lAdmin = C.eventsUpcomingList(EV, admin, now);
      ok('1223-157 (3-3) 부서 없는 관리자(유초등부)는 모든 부서 일정 포함', lAdmin.indexOf('e3') >= 0 && lAdmin.length === 5, lAdmin);

      /* DOM: 접힘 기본 → 펼침 → 최대 3건 + 더보기 → 항목 클릭 시 행사관리 이동 */
      const wrap = w.document.createElement('div'); w.document.body.appendChild(wrap);
      const went = [];
      w.__db.church_events = EV; w.__db.church_evatt = {};
      C.eventsUpcomingBar(wrap, elemTeacher, (t) => went.push(t));
      await tick(200);
      const card = wrap.querySelector('#chUpcomingEvents');
      ok('1223-157 (3-4) 기본 접힘 한 줄 슬림 바: 제목·건수·가까운 일정·D-day·▾', !!card && card.getAttribute('data-open') === '0' && txt(card.querySelector('.ch-up-title')) === '📅 다가오는 일정 (2주) · 4건' && txt(card.querySelector('.ch-up-preview')) === '· 진행 중 행사 12/17(목) 진행 중' && txt(card.querySelector('.ch-up-chev')) === '▾' && !!card.querySelector('#chUpBody').hidden, card && txt(card.querySelector('.ch-up-sum')));
      ok('1223-157 (3-5) 차분한 블루그레이 테두리 CSS(#cbd5e1)', /\.ch-upcard \{[^}]*border: 1px solid #cbd5e1/.test(hcss), null);
      const sum = card.querySelector('#chUpSum');
      sum.click();
      await tick(20);
      ok('1223-157 (3-6) 바를 탭하면 펼쳐지고(▴) 최대 3건만 표시', card.getAttribute('data-open') === '1' && card.querySelector('#chUpBody').hidden === false && txt(card.querySelector('.ch-up-chev')) === '▴' && card.querySelectorAll('.ch-up-row').length === 3 && sum.getAttribute('aria-expanded') === 'true', card.querySelectorAll('.ch-up-row').length);
      ok('1223-157 (3-7) 3건 초과 시 「+1건 더 보기 →」 버튼', !!card.querySelector('#chUpMore') && txt(card.querySelector('#chUpMore')) === '+1건 더 보기 →', card.querySelector('#chUpMore') && txt(card.querySelector('#chUpMore')));
      const rows = Array.from(card.querySelectorAll('.ch-up-row'));
      ok('1223-157 (3-8) 항목: 날짜(요일)·제목·D-day 표시', txt(rows[0]).indexOf('12/17(목)') >= 0 && txt(rows[0]).indexOf('진행 중 행사') >= 0 && txt(rows[0]).indexOf('진행 중') >= 0 && txt(rows[1]).indexOf('12/20(일)~12/21(월)') >= 0 && txt(rows[1]).indexOf('겨울 수련회') >= 0 && txt(rows[1]).indexOf('D-2') >= 0, rows.map(txt));
      rows[1].click();
      await tick(20);
      ok('1223-157 (3-9) 항목 클릭: church_ev_focus 저장 + 행사관리 탭 이동(go("event"))', w.sessionStorage.getItem('church_ev_focus') === 'e1' && went.length === 1 && went[0] === 'event', { f: w.sessionStorage.getItem('church_ev_focus'), went });
      card.querySelector('#chUpMore').click();
      ok('1223-157 (3-10) 「+N건 더 보기 →」 탭도 행사관리 탭 이동', went.length === 2 && went[1] === 'event', went);

      /* 0건 */
      const w0 = makeDom({ db: baseDb() });
      w0.eval(read('events.js'));
      w0.__db.church_events = {}; w0.__db.church_evatt = {};
      const wrap0 = w0.document.createElement('div'); w0.document.body.appendChild(wrap0);
      w0.CH.eventsUpcomingBar(wrap0, elemTeacher, () => {});
      await tick(200);
      ok('1223-157 (3-11) 0건이면 「📅 다가오는 일정 (2주) · 없음」 한 줄(클릭 없음)', txt(wrap0).indexOf('📅 다가오는 일정 (2주) · 없음') >= 0 && !wrap0.querySelector('#chUpSum') && !wrap0.querySelector('.ch-up-chev'), txt(wrap0));

      /* 행사 보기 권한 없으면 카드 없음 */
      const wNo = makeDom({ db: baseDb() });
      wNo.eval(read('events.js'));
      const noView = { key: 'u_n', name: '숨김', role: 'teacher', dept: '초등부', perms: { event: 'hide' } };
      const wrapN = wNo.document.createElement('div'); wNo.document.body.appendChild(wrapN);
      wNo.CH.eventsUpcomingBar(wrapN, noView, () => {});
      await tick(120);
      ok('1223-157 (3-12) 행사 보기 권한이 없으면 다가오는 일정 카드를 띄우지 않는다', !wrapN.querySelector('#chUpcomingEvents'), txt(wrapN));
    }

    /* 유초등부 메뉴(portal) 통합: 카드 위치·클릭 → 행사관리 탭 이동·카드 강조 */
    {
      const d = baseDb();
      d.church_events = {
        e1: { title: '겨울 수련회', start: '2026-12-20', end: '2026-12-21', divs: { elem: 1, kinder: 1 } },
        e2: { title: '성탄 예배', start: '2026-12-25', divs: { elem: 1 } }
      };
      d.church_evatt = {};
      const w = makeDom({ db: d });
      ['autocomplete.js', 'modules.js', 'notice.js', 'feedback.js', 'manual.js', 'events.js', 'hub.js'].forEach((f) => w.eval(read(f)));
      const u = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', event: 'edit' } };
      w.sessionStorage.setItem('church_user', JSON.stringify(u));
      w.sessionStorage.setItem('church_hub_tab', 'portal');
      w.sessionStorage.setItem('church_div', 'elem');
      w.CH.hubView();
      await tick(350);
      const root = w.document.getElementById('deptLauncher');
      const menu = root.querySelector('.ch-menu');
      ok('1223-158 (4-1) 메인 홈(유초등부 메뉴)에는 다가오는 일정 카드·접힘 바가 보이지 않는다', !!menu && !root.querySelector('#chUpcomingEvents') && !root.querySelector('.ch-upcard') && txt(root).indexOf('다가오는 일정') < 0, txt(root).slice(0, 120));
      ok('1223-158 (4-2) hub.js 의 portal 화면은 eventsUpcomingBar 를 호출하지 않는다', !/C\.eventsUpcomingBar\s*\(/.test(read('hub.js')), null);
      ok('1223-158 (4-3) eventsUpcomingBar 함수 자체는 남아 있다(재사용 가능) — 다만 portal 에는 붙지 않는다', typeof w.CH.eventsUpcomingBar === 'function' && !!w.document.getElementById('deptLauncher') && !w.document.getElementById('deptLauncher').querySelector('#chUpcomingEvents'), typeof w.CH.eventsUpcomingBar);
      const evMenu = root.querySelector('.ch-menu-item.event');
      if (evMenu) evMenu.click();
      await tick(420);
      ok('1223-158 (4-4) 메뉴에서 행사관리를 누르면 행사관리 탭으로 이동하고 행사 카드가 보인다', w.sessionStorage.getItem('church_hub_tab') === 'event' && !!root.querySelector('#ev-card-e2'), w.sessionStorage.getItem('church_hub_tab'));
    }
    } catch (e) { ok('1223-157 구간 중단(옛 달력 흐름): ' + (e && e.message), false, String((e && e.stack) || e).slice(0, 200)); }
  }

  /* --- 18) 1224-159: 교사 출석체크 → 교사모임 명칭 변경 + 교제록(유치부/초등부) 탭 --- */
  {
    /* 18-0) 명칭·딥링크 별칭 */
    const hjs = read('hub.js'), hc = read('hub-core.js'), mb = read('members.js'), sj = read('session.js');
    ok('1224-159 (0-2) 명칭: 메뉴·권한표·탭라벨이 교사모임으로 바뀌었다',
      hjs.indexOf("['teacher', '👩‍🏫', '교사모임']") >= 0 && hc.indexOf("['teacher', '교사모임']") >= 0 && hc.indexOf("teacher: '교사모임'") >= 0 && mb.indexOf("['teacher', '교사모임']") >= 0 && !/'교사 출석체크'|'교사출석'/.test(hjs + hc + mb), null);
    ok('1224-159 (0-3) 딥링크: 교사모임 별칭 추가 + 기존 교사출석·교사출석체크 호환 유지', sj.indexOf("v === '교사모임'") >= 0 && sj.indexOf("v === '교사출석체크'") >= 0 && sj.indexOf("v === '교사출석'") >= 0, null);
    ok('1224-159 (0-4) 수정 이력 라벨: church_teacher_fellowship → 교사 교제록', hc.indexOf("/^church_teacher_fellowship/, '교사 교제록'") >= 0, null);

    const TE = {
      _init: 1,
      tk1: { dept: 'kinder', name: '김유치', grade: '3세반' },
      tk2: { dept: 'kinder', name: '김로운', grade: '보조교사' },
      te3: { dept: 'elem', name: '위하영', grade: '3학년' },
      te7: { dept: 'elem', name: '손탁안', grade: '5,6학년(남)' }
    };
    const FELL = {
      f1: { dept: 'kinder', date: '2026-12-16', title: '유치부 교사 교제', attendees: ['tk1', 'tk2'], content: '나눔 첫째 줄\n둘째 줄', author: '최성영', authorKey: 'u_owner', createdAt: 1000 },
      f2: { dept: 'elem', date: '2026-12-09', title: '초등부 교제', attendees: ['te3'], content: '초등 나눔 내용', author: '위하영', authorKey: 'u_t3', createdAt: 900 }
    };
    const fDb = () => {
      const d = baseDb();
      d.church_teachers = clone(TE); d.church_classes = clone(CLASSES);
      d.church_teacher_fellowship = clone(FELL);
      return d;
    };
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    const mk = () => { const w = makeDom({ db: fDb() }); const body = w.document.createElement('div'); w.document.body.appendChild(body); return { w, body }; };

    /* 18-1) 제목·4개 서브탭·교제록 열기·기본 접힘 */
    {
      const { w, body } = mk();
      w.CH.teachersView(body, owner, ''); await tick(220);
      ok('1224-170 (0-3) 교사모임 화면 안 중복 제목(.ch-h2) 없음 — 상단 바 제목만 쓴다', !body.querySelector('.ch-h2'), txt(body.querySelector('.ch-h2')));
      const tabBtns = Array.from(body.querySelectorAll('.ch-tchr-tabs .ch-btn'));
      const tabLabels = tabBtns.map(txt);
      ok('1224-159 (1-2) 서브탭 4개(교제록·출석체크·출석현황·교사 현황 — 1226-28: 모아보기 탭 제거, 📋 팝업으로만)', tabBtns.length === 4 && ['교제록', '출석체크', '출석현황', '교사 현황'].every((n) => tabLabels.some((l) => l.indexOf(n) >= 0)) && !tabLabels.some((l) => l.indexOf('모아보기') >= 0), tabLabels);
      /* 1225-204: 교제록이 맨 앞·기본 탭 — 교제록 탭을 찾아 누른다 */
      const fellowTab = tabBtns.find((b) => txt(b).indexOf('교제록') >= 0);
      if (fellowTab) fellowTab.click(); await tick(80);
      ok('1224-159 (1-3) 교제록 탭 기억(church_tchr_tab_v2=fellow)', w.sessionStorage.getItem('church_tchr_tab_v2') === 'fellow', w.sessionStorage.getItem('church_tchr_tab_v2'));
      const subBtns = Array.from(body.querySelectorAll('.ch-tf-div .ch-btn'));
      ok('1224-159 (1-4) 부서 서브탭 2개(유치부 교제록·초등부 교제록), 기본 유치부', subBtns.length === 2 && txt(subBtns[0]).indexOf('유치부 교제록') >= 0 && txt(subBtns[1]).indexOf('초등부 교제록') >= 0 && subBtns[0].className.indexOf('primary') >= 0, subBtns.map(txt));
      ok('1224-159 (1-5) 상단은 검색창 + + 새 기록 한 줄, 날짜 범위 필터 없음', !!body.querySelector('.ch-tf-tools .ch-tf-search') && !!body.querySelector('#chTfNew') && body.querySelectorAll('.ch-tf-tools input').length === 1 && !body.querySelector('.ch-tf-tools input[type="date"]'), body.querySelector('.ch-tf-tools') && txt(body.querySelector('.ch-tf-tools')));
      const cards = Array.from(body.querySelectorAll('.ch-tf-card'));
      ok('1224-159 (1-6) 유치부만 표시(초등부 기록 없음)', cards.length === 1 && txt(cards[0]).indexOf('유치부 교사 교제') >= 0 && txt(body.querySelector('.ch-tf-list')).indexOf('초등부 교제') < 0, cards.map(txt));
      ok('1224-159 (1-7) 카드 기본 접힘: collapsed + detail hidden + 참석자·본문 감춤',
        cards[0].className.indexOf('collapsed') >= 0 && cards[0].querySelector('.ch-tf-detail').hidden === true && cards[0].querySelector('.ch-tf-chev').textContent === '▾', cards[0].className);
      const sumTxt = txt(cards[0].querySelector('.ch-tf-sum'));
      ok('1224-159 (1-8) 접힘 요약에 제목·부서 배지·날짜(요일)·참석 인원·작성자·화살표',
        sumTxt.indexOf('유치부 교사 교제') >= 0 && !!cards[0].querySelector('.ch-dep-badge.kinder') && sumTxt.indexOf('2026-12-16(수)') >= 0 && sumTxt.indexOf('2명') >= 0 && sumTxt.indexOf('최성영') >= 0 && sumTxt.indexOf('▾') >= 0, sumTxt);
      /* 누르면 펼침 */
      cards[0].querySelector('.ch-tf-sum').click(); await tick(20);
      const op = body.querySelector('.ch-tf-card');
      ok('1224-159 (1-9) 카드를 누르면 펼쳐짐: detail 표시·참석 교사 명단·본문 줄바꿈 보존·수정/삭제 버튼',
        op.className.indexOf('open') >= 0 && op.querySelector('.ch-tf-detail').hidden === false && op.querySelector('.ch-tf-chev').textContent === '▴' &&
        txt(op.querySelector('.ch-tf-atts')).indexOf('김유치') >= 0 && txt(op.querySelector('.ch-tf-atts')).indexOf('김로운') >= 0 &&
        op.querySelector('.ch-tf-body').textContent === '나눔 첫째 줄\n둘째 줄' && !!btn(op, '수정') && !!btn(op, '삭제'), txt(op.querySelector('.ch-tf-detail')).slice(0, 80));
      /* 다시 누르면 접힘 */
      op.querySelector('.ch-tf-sum').click(); await tick(20);
      ok('1224-159 (1-10) 다시 누르면 접힘', body.querySelector('.ch-tf-card').className.indexOf('collapsed') >= 0 && body.querySelector('.ch-tf-detail').hidden === true, null);

      /* 18-2) 초등부 서브탭 분리 + 기억 */
      Array.from(body.querySelectorAll('.ch-tf-div .ch-btn'))[1].click(); await tick(60);
      const ecards = Array.from(body.querySelectorAll('.ch-tf-card'));
      ok('1224-159 (2-1) 초등부 서브탭은 초등부 기록만 보여 준다', ecards.length === 1 && txt(ecards[0]).indexOf('초등부 교제') >= 0 && txt(body).indexOf('유치부 교사 교제') < 0, ecards.map(txt));
      ok('1224-159 (2-2) 교제록 부서 서브탭을 sessionStorage에 기억(church_tchr_fell_div=elem)', w.sessionStorage.getItem('church_tchr_fell_div') === 'elem', w.sessionStorage.getItem('church_tchr_fell_div'));
      /* 새 화면(새로고침)에서도 교사모임 → 교제록 → 초등부로 바로 열림 */
      const b2 = w.document.createElement('div'); w.document.body.appendChild(b2);
      w.CH.teachersView(b2, owner, 'elem'); await tick(220);
      const actTab = txt(b2.querySelector('.ch-tchr-tabs .ch-btn.primary'));
      const actSub = txt(b2.querySelector('.ch-tf-div .ch-btn.primary'));
      ok('1224-159 (2-3) 새로고침 후에도 교사모임 세부탭(교제록)·부서 서브탭(초등부) 유지', actTab.indexOf('교제록') >= 0 && actSub.indexOf('초등부 교제록') >= 0, actTab + ' / ' + actSub);

      /* 18-3) 검색 (제목·내용·참석자 이름) */
      Array.from(body.querySelectorAll('.ch-tf-div .ch-btn'))[0].click(); await tick(60);
      const si = body.querySelector('.ch-tf-search');
      si.value = '김로운'; si.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
      ok('1224-159 (3-1) 참석자 이름으로 검색', body.querySelectorAll('.ch-tf-card').length === 1 && txt(body.querySelector('.ch-tf-card')).indexOf('유치부 교사 교제') >= 0, null);
      si.value = '둘째 줄'; si.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
      ok('1224-159 (3-2) 본문 내용으로 검색', body.querySelectorAll('.ch-tf-card').length === 1, null);
      si.value = '없는말xyz'; si.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
      ok('1224-159 (3-3) 검색 결과 없으면 안내', body.querySelectorAll('.ch-tf-card').length === 0 && txt(body).indexOf('검색 조건에 맞는 교제록이 없습니다') >= 0, txt(body).slice(-80));
      si.value = ''; si.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);

      /* 18-4) 새 기록 모달: 부서 기본값·참석자 칩 연동·전체 선택/해제·저장 */
      body.querySelector('#chTfNew').click(); await tick(40);
      let ov = w.document.querySelector('.ch-tf-ov');
      ok('1224-159 (4-1) + 새 기록 → 모달(.ch-tf-ov) 열림 + MH 등록(mh:1)', !!ov && w.MH.count() === 1 && !!w.history.state && w.history.state.mh === 1, w.MH.count());
      ok('1224-159 (4-2) 모달 부서 기본값 = 현재 서브탭(유치부)', ov && ov.querySelector('#chTfDept').value === 'kinder', ov && ov.querySelector('#chTfDept').value);
      const chips0 = Array.from(ov.querySelectorAll('.ch-tf-chip')).map(txt);
      ok('1224-159 (4-3) 참석자 칩은 해당 부서(유치부) 교사만 자동 연동', chips0.length === 2 && chips0.join(',').indexOf('김유치') >= 0 && chips0.join(',').indexOf('김로운') >= 0 && chips0.join(',').indexOf('위하영') < 0, chips0);
      btn(ov, '전체 선택').click(); await tick(20);
      ok('1224-159 (4-4) 전체 선택 → 2명 선택', ov.querySelectorAll('.ch-tf-chip.on').length === 2 && txt(ov).indexOf('2명 선택') >= 0, txt(ov.querySelector('.ch-tf-atthead')));
      ov.querySelector('.ch-tf-chip[data-tid="tk1"]').click(); await tick(20);
      ok('1224-159 (4-5) 칩을 다시 누르면 선택 해제(1명)', ov.querySelectorAll('.ch-tf-chip.on').length === 1 && txt(ov).indexOf('1명 선택') >= 0, null);
      /* 부서를 초등부로 바꾸면 칩 후보가 초등부 교사로 바뀐다 */
      const ds = ov.querySelector('#chTfDept'); ds.value = 'elem'; ds.dispatchEvent(new w.Event('change', { bubbles: true })); await tick(20);
      ok('1224-159 (4-6) 부서를 바꾸면 참석자 후보·선택이 그 부서 교사로 바뀐다', Array.from(ov.querySelectorAll('.ch-tf-chip')).map(txt).join(',').indexOf('김유치') < 0 && ov.querySelectorAll('.ch-tf-chip').length === 2 && ov.querySelectorAll('.ch-tf-chip.on').length === 0, Array.from(ov.querySelectorAll('.ch-tf-chip')).map(txt));
      ds.value = 'kinder'; ds.dispatchEvent(new w.Event('change', { bubbles: true })); await tick(20);
      ov.querySelector('.ch-tf-chip[data-tid="tk2"]').click(); await tick(20);
      ov.querySelector('#chTfDate').value = '2026-12-17';
      ov.querySelector('#chTfTitle').value = '12월 유치부 교제';
      ov.querySelector('#chTfContent').value = '감사 나눔\n기도제목 있음';
      ov.querySelector('#chTfSave').click(); await tick(180);
      const nIds = Object.keys(w.__db.church_teacher_fellowship).filter((k) => k !== 'f1' && k !== 'f2');
      const nr = nIds.length === 1 ? w.__db.church_teacher_fellowship[nIds[0]] : null;
      ok('1224-159 (4-7) 저장 → church_teacher_fellowship/<id> 에 기록(dept·date·title·attendees·content·author·authorKey)',
        !!nr && nr.dept === 'kinder' && nr.date === '2026-12-17' && nr.title === '12월 유치부 교제' && Array.isArray(nr.attendees) && nr.attendees.length === 1 && nr.attendees[0] === 'tk2' && nr.content === '감사 나눔\n기도제목 있음' && nr.author === '최성영' && nr.authorKey === 'u_owner' && !!nr.createdAt, nr);
      ok('1224-159 (4-8) 저장 후 모달 닫힘·MH 해제·목록에 새 카드(기본 접힘)', !w.document.querySelector('.ch-tf-ov') && w.MH.count() === 0 && body.querySelectorAll('.ch-tf-card').length === 2 && !!Array.from(body.querySelectorAll('.ch-tf-card')).find((c) => c.className.indexOf('collapsed') >= 0 && txt(c).indexOf('12월 유치부 교제') >= 0), body.querySelectorAll('.ch-tf-card').length);
      const newCard = () => Array.from(body.querySelectorAll('.ch-tf-card')).find((c) => txt(c).indexOf('12월 유치부 교제') >= 0);
      /* 18-5) 수정 */
      newCard().querySelector('.ch-tf-sum').click(); await tick(20);
      btn(newCard(), '수정').click(); await tick(40);
      ov = w.document.querySelector('.ch-tf-ov');
      ok('1224-159 (5-1) 수정 모달에 기존 값이 채워진다', !!ov && ov.querySelector('#chTfTitle').value === '12월 유치부 교제' && ov.querySelector('#chTfDate').value === '2026-12-17' && ov.querySelector('#chTfContent').value === '감사 나눔\n기도제목 있음' && ov.querySelectorAll('.ch-tf-chip.on').length === 1, ov && ov.querySelector('#chTfTitle').value);
      ov.querySelector('#chTfTitle').value = '12월 유치부 교제(수정)';
      ov.querySelector('#chTfContent').value = '고친 본문';
      ov.querySelector('#chTfSave').click(); await tick(180);
      ok('1224-159 (5-2) 수정 저장 → 같은 id로 갱신(updatedAt·작성자 유지)', nIds.length === 1 && w.__db.church_teacher_fellowship[nIds[0]].title === '12월 유치부 교제(수정)' && w.__db.church_teacher_fellowship[nIds[0]].content === '고친 본문' && !!w.__db.church_teacher_fellowship[nIds[0]].updatedAt && w.__db.church_teacher_fellowship[nIds[0]].authorKey === 'u_owner' && Object.keys(w.__db.church_teacher_fellowship).length === 3, w.__db.church_teacher_fellowship[nIds[0]]);
      ok('1224-159 (5-3) 수정 후 카드 제목이 바뀌고 모달이 닫힌다', !w.document.querySelector('.ch-tf-ov') && !!newCard() && !w.document.querySelector('.ch-tf-ov') && w.MH.count() === 0, null);

      /* 18-6) 뒤로가기(popstate)로 모달만 닫힘 */
      body.querySelector('#chTfNew').click(); await tick(40);
      const hadOv = !!w.document.querySelector('.ch-tf-ov');
      w.dispatchEvent(new w.PopStateEvent('popstate')); await tick(40);
      ok('1224-159 (6-1) 뒤로가기(popstate) → 폼 모달만 닫히고 교제록 화면 유지', hadOv && !w.document.querySelector('.ch-tf-ov') && w.MH.count() === 0 && !!body.querySelector('.ch-tf-list') && body.querySelectorAll('.ch-tf-card').length === 2, w.MH.count());

      /* 18-7) 삭제 */
      newCard().querySelector('.ch-tf-sum').click(); await tick(20);
      btn(newCard(), '삭제').click(); await tick(180);
      ok('1224-159 (7-1) 삭제 → DB에서 빠지고 목록에서 사라진다', !w.__db.church_teacher_fellowship[nIds[0]] && Object.keys(w.__db.church_teacher_fellowship).length === 2 && !newCard(), Object.keys(w.__db.church_teacher_fellowship));
    }

    /* 18-8) 권한: 보기 전용 / 일반 교사(본인 글만 수정·삭제) */
    {
      const { w, body } = mk();
      const ro = { key: 'u_ro', name: '보기교사', role: 'teacher', dept: '초등부', tid: 'te7', perms: { elem: 'view', teacher: 'view' } };
      w.CH.teachersView(body, ro, 'elem'); await tick(220);
      btn(body, '교제록').click(); await tick(80);
      ok('1224-159 (8-1) 보기 전용: 교제록 열람 가능, + 새 기록 없음', !!body.querySelector('.ch-tf-list') && !body.querySelector('#chTfNew'), txt(body.querySelector('.ch-tf-tools')));
      Array.from(body.querySelectorAll('.ch-tf-div .ch-btn'))[1].click(); await tick(60);
      const c = body.querySelector('.ch-tf-card');
      c.querySelector('.ch-tf-sum').click(); await tick(20);
      ok('1224-159 (8-2) 보기 전용: 펼쳐서 본문은 보지만 수정·삭제 버튼은 없다', !!c && txt(c).indexOf('초등 나눔 내용') >= 0 && !btn(c, '수정') && !btn(c, '삭제'), txt(c).slice(0, 80));

      const { w: w2, body: b2 } = mk();
      const t3 = { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', tid: 'te3', perms: { elem: 'edit', teacher: 'edit' } };
      w2.CH.teachersView(b2, t3, 'elem'); await tick(220);
      btn(b2, '교제록').click(); await tick(80);
      ok('1224-159 (8-3) 수정 권한 교사: + 새 기록 있음', !!b2.querySelector('#chTfNew'), null);
      Array.from(b2.querySelectorAll('.ch-tf-div .ch-btn'))[1].click(); await tick(60);
      let ce = b2.querySelector('.ch-tf-card'); ce.querySelector('.ch-tf-sum').click(); await tick(20);
      ok('1224-159 (8-4) 본인 작성 글(초등)에는 수정·삭제 버튼', !!btn(ce, '수정') && !!btn(ce, '삭제'), txt(ce.querySelector('.ch-tf-foot')));
      Array.from(b2.querySelectorAll('.ch-tf-div .ch-btn'))[0].click(); await tick(60);
      ce = b2.querySelector('.ch-tf-card'); ce.querySelector('.ch-tf-sum').click(); await tick(20);
      ok('1224-159 (8-5) 수정 권한 교사는 남이 쓴 글(유치부·최성영)에도 수정·삭제 버튼(1226-25)', !!ce && txt(ce).indexOf('유치부 교사 교제') >= 0 && !!btn(ce, '수정') && !!btn(ce, '삭제'), txt(ce && ce.querySelector('.ch-tf-foot')));
      /* 일반 교사가 새로 쓰면 authorKey = 본인 */
      b2.querySelector('#chTfNew').click(); await tick(40);
      const ov2 = w2.document.querySelector('.ch-tf-ov');
      ov2.querySelector('#chTfTitle').value = '교사 새 글'; ov2.querySelector('#chTfSave').click(); await tick(180);
      const mine = Object.keys(w2.__db.church_teacher_fellowship).filter((k) => k !== 'f1' && k !== 'f2').map((k) => w2.__db.church_teacher_fellowship[k]);
      ok('1224-159 (8-6) 일반 교사 작성 글 authorKey=u_t3·author=위하영', mine.length === 1 && mine[0].authorKey === 'u_t3' && mine[0].author === '위하영' && mine[0].authorKey !== 'u_owner' && Object.values(w2.__db.church_teacher_fellowship).filter((r) => r.authorKey === 'u_t3').length === 2, mine);
    }
  }

  /* --- 19) 1224-170: 디자인 다듬기(계정 팝오버·화이트 카드·2열 공지 바·중복 제목 제거) + 행사 달력 기본 펼침 --- */
  {
    const hcss = read('hub.css'), hjs170 = read('hub.js'), evsrc = read('events.js');
    ok('1224-170 (0-4) 메뉴 카드 CSS: 화이트 배경 + 슬레이트 테두리 + 좌측 4px 포인트 바 + 아이콘 틴트 + 6색 팔레트',
      /\.ch-menu-item \{[^}]*border: 1px solid #e2e8f0; border-left: 4px solid var\(--ev-accent[^}]*background: #ffffff/.test(hcss) &&
      /\.ch-menu-item \.ic \{[^}]*background: var\(--ev-tint/.test(hcss) &&
      (hcss.match(/\.ch-menu-item\.(sunday|event|student|teacher|manual|acct) \{ --ev-accent:/g) || []).length === 6 &&
      (hcss.match(/\.ch-menu-item\.(event|student|teacher|manual) \{[^}]*linear-gradient/g) || []).length === 0, null);
    ok('1224-170 (0-5) 전체공지·개선 건의 2열 균형 바 CSS', /\.ch-nav\.ch-nav-tools \{ display: grid; grid-template-columns: repeat\(auto-fit, minmax\(140px, 1fr\)\)/.test(hcss) && /\.ch-nav-tools \.ch-notice-admbtn, \.ch-nav-tools \.ch-fb-btn \{ width: 100%; height: 30px/.test(hcss), null);
    ok('1224-170 (0-6) 달력 공휴일 라벨과 막대 사이 간격 CSS: 레인 위 여백 39px + 라벨 margin-top 0',
      /\.ch-ev-lanes \{[^}]*padding: 39px 2px 3px/.test(hcss) && /\.ch-ev-holi \{[^}]*font-size: 8px[^}]*margin-top: 0/.test(hcss), null);
    ok('1224-170 (0-7) 하위 화면 중복 제목 제거(교사모임·학생관리·행사관리·주일)',
      read('teachers.js').indexOf("'교사모임', 'ch-h2'") < 0 && read('students.js').indexOf("'학생관리 · ' + NAMES[div], 'ch-h2'") < 0 &&
      evsrc.indexOf("'교회학교 행사관리 · ' + NAMES[div], 'ch-h2'") < 0 && read('weekly.js').indexOf("D.name + ' 주일 교회학교', 'ch-h2'") < 0, null);

    /* 상단 계정/메뉴 팝오버: 열기·바깥 클릭·Escape·뒤로가기·항목 동작 */
    {
      const db = baseDb();
      db.church_users.u_owner = { name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', event: 'edit', teacher: 'edit' }, createdAt: 1 };
      db.church_pending = { uid1: { key: 'u_p1', name: '박대기', dept: '초등부' } };
      db.church_feedback = { f1: { id: 'f1', title: '건의', body: '내용', at: 1 } };
      const w = makeDom({ db });
      w.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', event: 'edit' } }));
      w.sessionStorage.setItem('church_hub_tab', 'portal');
      w.sessionStorage.setItem('church_div', 'elem');
      ['notice.js', 'feedback.js', 'hub.js'].forEach((f) => w.eval(read(f)));
      await tick(260);
      const D = w.document, root = D.getElementById('deptLauncher');
      const acctB = D.getElementById('chAcctBtn'), menu = D.getElementById('chAcctMenu');
      ok('1224-170 (1-1) 상단에 계정 버튼 1개(이름+▾) — 뒤로가기·제목·계정만 남긴다',
        !!acctB && txt(acctB).indexOf('최성영') >= 0 && root.querySelectorAll('.ch-top > button').length === 1 &&
        root.querySelectorAll('.ch-who > *').length === 1 && !root.querySelector('.ch-top > .ch-btn.ch-install'), acctB && txt(acctB));
      ok('1224-170 (1-2) 팝오버는 기본 닫힘 + 회원 관리·내 정보 변경·앱 설치·로그아웃 항목',
        menu && menu.hidden === true && ['chAdminBtn', 'chAccInfo', 'chAccInstall', 'chAccLogout'].every((id) => !!D.getElementById(id)) &&
        txt(menu).indexOf('회원 관리') >= 0 && txt(menu).indexOf('내 정보 변경') >= 0 && txt(menu).indexOf('앱 설치') >= 0 && txt(menu).indexOf('로그아웃') >= 0, txt(menu));
      ok('1224-170 (1-3) 가입 승인 배지가 팝오버 항목과 계정 버튼 점에 함께 반영',
        D.getElementById('chAdminBadge').textContent === '1' && D.getElementById('chAdminBadge').style.display !== 'none' &&
        D.getElementById('chAccDot').textContent === '1' && D.getElementById('chAccDot').style.display !== 'none',
        [D.getElementById('chAdminBadge').textContent, D.getElementById('chAccDot').textContent]);
      acctB.click(); await tick(10);
      ok('1224-170 (1-4) 계정 버튼 → 팝오버 열림 + aria-expanded=true + MH 등록',
        menu.hidden === false && acctB.getAttribute('aria-expanded') === 'true' && w.MH.count() === 1, w.MH.count());
      D.querySelector('.ch-screen').dispatchEvent(new w.Event('click', { bubbles: true })); await tick(10);
      ok('1224-170 (1-5) 팝오버 바깥 클릭 → 닫힘',
        menu.hidden === true && acctB.getAttribute('aria-expanded') === 'false' && w.MH.count() === 0, w.MH.count());
      acctB.click(); await tick(10);
      D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await tick(10);
      ok('1224-170 (1-6) Escape → 팝오버 닫힘', menu.hidden === true && w.MH.count() === 0, w.MH.count());
      acctB.click(); await tick(10);
      w.dispatchEvent(new w.Event('popstate')); await tick(30);
      ok('1224-170 (1-7) 뒤로가기(popstate) → 팝오버만 닫히고 메뉴 화면 유지',
        menu.hidden === true && w.MH.count() === 0 && w.sessionStorage.getItem('church_hub_tab') === 'portal' && root.querySelectorAll('.ch-menu-item').length === 6,
        { hid: menu.hidden, mh: w.MH.count(), tab: w.sessionStorage.getItem('church_hub_tab') });
      acctB.click(); await tick(10);
      D.getElementById('chAccInfo').click(); await tick(60);
      ok('1224-170 (1-8) 내 정보 변경 → 팝오버 닫고 기존 계정 화면(#chAcctOverlay) 열림',
        menu.hidden === true && !!D.getElementById('chAcctOverlay') && !!D.querySelector('.ch-acct-card') && w.MH.count() === 1, w.MH.count());
      w.dispatchEvent(new w.Event('popstate')); await tick(30);
      acctB.click(); await tick(10);
      D.getElementById('chAdminBtn').click(); await tick(120);
      ok('1224-170 (1-9) 회원 관리 → 팝오버 닫고 회원 관리 화면으로 이동(쌓인 mh 히스토리 칸은 새 화면 칸으로 바꿔 남기지 않는다)',
        w.sessionStorage.getItem('church_hub_tab') === 'members' && txt(D.querySelector('.ch-screen')) === '회원 관리' && w.MH.count() === 0 &&
        !!w.history.state && w.history.state.tab === 'members' && !w.history.state.mh,
        { tab: w.sessionStorage.getItem('church_hub_tab'), mh: w.MH.count(), st: w.history.state });
    }
    /* 일반 교사: 회원 관리 없음 · 전체공지 없음 · 개선 건의만 별도 줄 */
    {
      const w = makeDom({ db: baseDb() });
      w.sessionStorage.setItem('church_user', JSON.stringify({ key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', perms: { elem: 'edit' } }));
      w.sessionStorage.setItem('church_hub_tab', 'portal');
      w.sessionStorage.setItem('church_div', 'elem');
      ['notice.js', 'feedback.js', 'hub.js'].forEach((f) => w.eval(read(f)));
      await tick(260);
      const D = w.document, menu = D.getElementById('chAcctMenu');
      ok('1224-170 (1-10) 일반 교사 팝오버: 회원 관리 없이 내 정보 변경·앱 설치·로그아웃 3개',
        !D.getElementById('chAdminBtn') && menu.querySelectorAll('.ch-acc-mi').length === 3 && txt(D.getElementById('chAcctBtn')).indexOf('위하영') >= 0,
        Array.from(menu.querySelectorAll('.ch-acc-mi')).map(txt));
      ok('1224-170 (1-11) 포털 공지·건의 줄은 상단바가 아니라 본문 전용 줄(.ch-nav.ch-nav-tools)에 둔다',
        !!D.querySelector('.ch-wrap > .ch-nav.ch-nav-tools') && !D.querySelector('.ch-top .ch-nav-tools') && D.querySelectorAll('.ch-nav-tools button').length === 1, null);
    }

    /* 행사관리: 달력 기본 펼침 · 토글 · 짧은 안내 문구 · 공휴일 라벨 */
    {
      const d = baseDb();
      d.church_events = {
        c1: { title: '연말 수련회', start: '2026-12-25', end: '2026-12-27', divs: { elem: 1 } },
        c2: { title: '성탄 예배', start: '2026-12-25', divs: { elem: 1 } }
      };
      d.church_evatt = {};
      const w = makeDom({ db: d });
      w.eval(read('events.js'));
      const D = w.document, body = D.createElement('div'); D.body.appendChild(body);
      const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { event: 'edit' } };
      w.CH.eventsView(body, owner, 'elem'); await tick(180);
      ok('1224-170 (3-1) 행사관리 진입 시 달력이 기본으로 펼쳐진다(버튼은 📋 목록)',
        !!body.querySelector('.ch-ev-calwrap') && txt(D.getElementById('chEvCal')) === '📋 목록' && D.getElementById('chEvCal').className.indexOf('primary') >= 0,
        txt(D.getElementById('chEvCal')));
      ok('1224-170 (3-2) 위쪽 안내가 짧은 한 줄로 줄었다',
        txt(body).indexOf('ⓘ 공동 행사는 유치부·초등부 함께 표시') >= 0 && txt(body).indexOf('양쪽 화면에 모두 나타납니다') < 0, null);
      ok('1224-170 (3-3) 아래쪽 안내가 짧은 한 줄(11px 연한 회색)로 줄었다',
        txt(body).indexOf('칸 탭: 추가 · 막대 탭: 상세 · 밀기: 달 이동') >= 0 && txt(body).indexOf('날짜 칸을 누르면 그 날 행사 추가') < 0 &&
        /font-size:11px;color:#94a3b8/.test(evsrc), null);
      ok('1224-170 (3-4) 행사관리 카드 안 중복 제목(.ch-h2) 없음', !body.querySelector('.ch-h2'), null);
      const c25 = body.querySelector('.ch-ev-cell[data-date="2026-12-25"]');
      ok('1224-170 (3-5) 12/25 공휴일 라벨 성탄절이 같은 주 막대와 함께 그려진다',
        !!c25 && txt(c25.querySelector('.ch-ev-holi')) === '성탄절' && !!body.querySelector('.ch-ev-bar[data-eid="c1"]'), (body.querySelectorAll('.ch-ev-cell.holiday').length));
      D.getElementById('chEvCal').click(); await tick(80);
      ok('1224-170 (3-6) 📋 목록을 누르면 달력이 접히고 버튼이 📆 달력으로 바뀐다',
        !body.querySelector('.ch-ev-calwrap') && txt(D.getElementById('chEvCal')) === '📆 달력' && D.getElementById('chEvCal').className.indexOf('primary') < 0,
        txt(D.getElementById('chEvCal')));
      D.getElementById('chEvCal').click(); await tick(80);
      ok('1224-170 (3-7) 📆 달력을 다시 누르면 달력이 펼쳐진다',
        !!body.querySelector('.ch-ev-calwrap') && txt(D.getElementById('chEvCal')) === '📋 목록', txt(D.getElementById('chEvCal')));
      /* 보기 전용: 아래 안내는 더 짧게 */
      const wv = makeDom({ db: d });
      wv.eval(read('events.js'));
      const bv = wv.document.createElement('div'); wv.document.body.appendChild(bv);
      wv.CH.eventsView(bv, { key: 'u_v', name: '보기교사', role: 'teacher', dept: '초등부', perms: { event: 'view' } }, 'elem');
      await tick(180);
      ok('1224-170 (3-8) 보기 전용 안내: 「막대 탭: 상세 · 밀기: 달 이동」',
        !!bv.querySelector('.ch-ev-calwrap') && txt(bv).indexOf('막대 탭: 상세 · 밀기: 달 이동') >= 0 && txt(bv).indexOf('칸 탭: 추가') < 0, null);
    }
  }

  /* --- 1224-171) 학생별 생활기록부: 권한 스위치(모든 교사 / 담당 교사·관리자만) · 자동 연동 · 저장/로드 · 인쇄 양식 --- */
  {
    const recDb = () => {
      const d = baseDb();
      d.church_stu_kinder = clone(d.church_stu_kinder);
      d.church_stu_elem = clone(d.church_stu_elem);
      d.church_stu_elem.s1.birth = '2017-04-01';
      d.church_stu_kinder.kh = { name: '김하움', grade: '3세반', teacher: '김로운', birth: '2021-05-10', phone: '010-1111-2222' };
      d.church_record_kinder = {};
      d.church_record_elem = {};
      return d;
    };
    const teacherOther = { key: 'u_t9', name: '선주향', role: 'teacher', tid: 'te7', dept: '초등부', perms: { elem: 'edit', student: 'edit' } };
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', student: 'edit' } };
    const viewer = { key: 'u_v', name: '보기교사', role: 'viewer', dept: '초등부' };
    const cardOf = (root, nm) => Array.from(root.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf(nm) >= 0);

    /* [A] 스위치 true(명시적으로 켰을 때): 담당 반이 아닌 학생도 다른 교사가 열람·수정 */
    {
      const w = makeDom({ db: recDb() });
      w.CH.setRecordOpenAllTeachers(true);
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(teacherOther), 'elem'); await tick(160);
      btn(body, '학생 명단').click(); await tick(120);
      /* 내 반(5,6학년) 기본 필터를 「전체 반」으로 바꿔 다른 반 학생까지 */
      const pick = body.querySelector('.ch-stu-pick'); pick.value = ''; pick.dispatchEvent(new w.Event('change')); await tick(120);
      const card = cardOf(body, '이예승');
      const rb = card ? Array.from(card.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0) : null;
      ok('1224-171 (A1) 모든 교사 스위치 ON: 다른 반 학생 카드에 📄 생활기록부 버튼', !!rb && txt(rb) === '📄 생활기록부', rb ? txt(rb) : null);
      rb.click(); await tick(100);
      ok('1224-171 (A2) 다른 교사도 생활기록부 팝업이 열린다', !!w.document.getElementById('chRecOverlay'), null);
      const ov = w.document.getElementById('chRecOverlay');
      ok('1224-171 (A3) 팝업에 인적사항·가족사항·출결·종합의견 구역이 있다', txt(ov).indexOf('▣ 인적사항') >= 0 && txt(ov).indexOf('▣ 가족사항') >= 0 && txt(ov).indexOf('출결사항 및 특기사항') >= 0 && txt(ov).indexOf('교회학교 생활 및 종합의견') >= 0, txt(ov).slice(0, 80));
      ok('1224-171 (A4) 학년 탭 9개(3세~6학년)', ov.querySelectorAll('.ch-rec-gtab').length === 9, ov.querySelectorAll('.ch-rec-gtab').length);
      ok('1224-171 (A5) 자동 연동: 학생 이름·생년월일이 기본 표시', txt(ov).indexOf('이예승') >= 0 && Array.from(ov.querySelectorAll('.ch-rec-f')).some((f) => txt(f).indexOf('생년월일') >= 0 && f.querySelector('input') && f.querySelector('input').value === '2017-04-01'), null);
      /* 다른 교사가 수정 저장 → church_record_elem/s1 에 _editPerm 과 무관하게 저장된다 */
      const op = ov.querySelector('textarea.ch-rec-op'); op.value = '타 교사 저장 검증'; op.dispatchEvent(new w.Event('input'));
      btn(ov, '💾 저장').click(); await tick(220);
      ok('1224-171 (A6) 스위치 ON: 다른 교사가 저장하면 church_record_elem/s1 에 PUT', !!w.__db.church_record_elem.s1 && w.__db.church_record_elem.s1.grades && (w.__db.church_record_elem.s1.grades['3학년'] || {}).opinion === '타 교사 저장 검증', w.__db.church_record_elem);
    }

    /* [B] 스위치 false: 담당 교사 + 관리자만, 다른 교사는 🔒 + 토스트, 직접 열기도 차단 */
    {
      const w = makeDom({ db: recDb() });
      w.CH.setRecordOpenAllTeachers(false);
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(teacherOther), 'elem'); await tick(160);
      btn(body, '학생 명단').click(); await tick(120);
      /* 기본 필터 = 내 반(5,6학년): 자기 반 학생은 열린다 */
      const own = cardOf(body, '김은후');
      const ownB = own ? Array.from(own.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0) : null;
      ok('1224-171 (B1) 스위치 OFF: 담당 학생은 📄 생활기록부', !!ownB && txt(ownB) === '📄 생활기록부', ownB ? txt(ownB) : null);
      ownB.click(); await tick(80);
      ok('1224-171 (B2) 스위치 OFF: 담당 교사는 자기 반 학생 생활기록부 열림', !!w.document.getElementById('chRecOverlay'), null);
      w.document.getElementById('chRecOverlay').remove();
      const pick = body.querySelector('.ch-stu-pick'); pick.value = ''; pick.dispatchEvent(new w.Event('change')); await tick(120);
      const other = cardOf(body, '이예승');
      const othB = other ? Array.from(other.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0) : null;
      ok('1224-171 (B3) 스위치 OFF: 다른 반 학생은 🔒 생활기록부', !!othB && txt(othB) === '🔒 생활기록부', othB ? txt(othB) : null);
      othB.click(); await tick(80);
      ok('1224-171 (B4) 스위치 OFF: 클릭하면 팝업 없이 차단 + 안내 토스트', !w.document.getElementById('chRecOverlay') && !!w.document.getElementById('chRecToast') && txt(w.document.getElementById('chRecToast')) === '담당 교사와 관리자만 열람·수정할 수 있습니다.', w.document.getElementById('chRecToast') && txt(w.document.getElementById('chRecToast')));
      /* 관리자는 스위치 OFF 에서도 열 수 있다 */
      const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
      w.CH.studentsView(body2, clone(owner), 'elem'); await tick(160);
      btn(body2, '학생 명단').click(); await tick(120);
      const oc = cardOf(body2, '이예승');
      const ob = oc ? Array.from(oc.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0) : null;
      ok('1224-171 (B5) 스위치 OFF: 관리자는 📄 로 열고 팝업도 열린다', !!ob && txt(ob) === '📄 생활기록부', ob ? txt(ob) : null);
      ob.click(); await tick(80);
      ok('1224-171 (B6) 스위치 OFF: 관리자 생활기록부 팝업 열림', !!w.document.getElementById('chRecOverlay'), null);
      w.CH.setRecordOpenAllTeachers(true);   /* 다른 테스트를 위해 되돌림 */
    }

    /* [C] 보기 전용(viewer)은 스위치 ON 에서도 막힌다 */
    {
      const w = makeDom({ db: recDb() });
      w.CH.setRecordOpenAllTeachers(true);
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(viewer), 'elem'); await tick(160);
      btn(body, '학생 명단').click(); await tick(120);
      const card = cardOf(body, '이예승');
      const vb = card ? Array.from(card.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0) : null;
      ok('1224-171 (C1) 보기 전용은 🔒 생활기록부', !!vb && txt(vb) === '🔒 생활기록부', vb ? txt(vb) : null);
      vb.click(); await tick(60);
      ok('1224-171 (C2) 보기 전용 클릭은 차단 + 안내', !w.document.getElementById('chRecOverlay') && !!w.document.getElementById('chRecToast'), null);
    }

    /* [D] 김하움: 자동 연동 · 입력 저장 · 다시 열어 확인 · 인쇄 양식 */
    {
      const w = makeDom({ db: recDb() });
      w.print = () => { w.__printed = (w.__printed || 0) + 1; };
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'kinder'); await tick(160);
      btn(body, '학생 명단').click(); await tick(120);
      const card = cardOf(body, '김하움');
      ok('1224-171 (D1) 유치부 명단에 김하움 카드', !!card, null);
      const rb = Array.from(card.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0);
      rb.click(); await tick(120);
      const ov = w.document.getElementById('chRecOverlay');
      ok('1224-171 (D2) 생활기록부 팝업 열림', !!ov, null);
      const fldOf = (label) => Array.from(ov.querySelectorAll('.ch-rec-f')).find((f) => txt(f.querySelector('span') || f).indexOf(label) >= 0);
      const fBirth = fldOf('생년월일').querySelector('input');
      const fMob = fldOf('휴대폰').querySelector('input');
      ok('1224-171 (D3) 학생 정보 자동: 생년월일·휴대폰 기본값', fBirth.value === '2021-05-10' && fMob.value === '010-1111-2222', { b: fBirth.value, m: fMob.value });
      ok('1224-171 (D4) 현재 학년(3세) 탭이 먼저 열린다', ov.querySelector('.ch-rec-gtab.on') && ov.querySelector('.ch-rec-gtab.on').getAttribute('data-g') === '3세', ov.querySelector('.ch-rec-gtab.on') && ov.querySelector('.ch-rec-gtab.on').getAttribute('data-g'));
      /* 성별 · 가족 4명 */
      const fGender = fldOf('남 / 여').querySelector('select'); fGender.value = '남'; fGender.dispatchEvent(new w.Event('change'));
      const addFam = w.document.getElementById('chRecFamAdd');
      const famData = [['부', '김현진', 'o'], ['모', '김여원', 'o'], ['', '김하솜', ''], ['', '김하봄', '']];
      for (let i = 0; i < famData.length; i++) {
        addFam.click(); await tick(10);
        const rows = ov.querySelectorAll('.ch-rec-fam');
        const r = rows[rows.length - 1];
        const fs = Array.from(r.querySelectorAll('.ch-rec-f'));
        const setI = (ix, val) => { const i2 = fs[ix].querySelector('input,select'); i2.value = val; i2.dispatchEvent(new w.Event(i2.tagName === 'SELECT' ? 'change' : 'input')); };
        setI(0, famData[i][0]); setI(1, famData[i][1]); setI(3, famData[i][2]);
      }
      /* 3세 종합의견 · 분반교사 */
      const fi = Array.from(ov.querySelectorAll('.ch-rec-f')).find((f) => txt(f.querySelector('span') || f).indexOf('분반교사') >= 0);
      fi.querySelector('input').value = '김로운';
      const op = ov.querySelector('textarea.ch-rec-op');
      op.value = '유순하며 웃음이 많습니다. 말씀 시간에는 자주 움직입니다.'; op.dispatchEvent(new w.Event('input'));
      btn(ov, '💾 저장').click(); await tick(220);
      const saved = w.__db.church_record_kinder && w.__db.church_record_kinder.kh;
      ok('1224-171 (D5) church_record_kinder/kh 에 저장된다', !!saved && saved.gender === '남' && Array.isArray(saved.family) && saved.family.length === 4, saved && { g: saved.gender, f: saved.family && saved.family.length });
      ok('1224-171 (D6) 가족사항 원문 저장(부 김현진·모 김여원 구원여부 o)', !!saved && saved.family[0].rel === '부' && saved.family[0].name === '김현진' && saved.family[0].saved === 'o' && saved.family[1].name === '김여원' && saved.family[2].name === '김하솜' && saved.family[3].name === '김하봄', saved && saved.family);
      ok('1224-171 (D7) 3세 기록(분반교사·종합의견) 저장', !!saved && saved.grades && saved.grades['3세'] && saved.grades['3세'].teacher === '김로운' && saved.grades['3세'].opinion.indexOf('유순하며 웃음이 많습니다') === 0 && saved.updatedBy === '최성영' && !!saved.updatedAt, saved && saved.grades);
      ok('1224-171 (D8) 빈 학년은 저장하지 않는다', !!saved && Object.keys(saved.grades).length === 1, saved && Object.keys(saved.grades));
      /* 인쇄 / PDF */
      btn(ov, '🖨️ 인쇄 / PDF').click(); await tick(40);
      const ps = w.document.getElementById('chRecPrint');
      ok('1224-171 (D9) 인쇄를 누르면 인쇄 양식(#chRecPrint)이 만들어지고 body 인쇄 클래스가 붙는다', !!ps && w.document.body.classList.contains('ch-printing-record') && w.__printed === 1, { ps: !!ps, cls: w.document.body.className, pr: w.__printed });
      const ptxt = ps ? txt(ps) : '';
      ok('1224-171 (D10) 인쇄 양식: 제목·인적사항·가족사항·출결·종합의견 표 4개', !!ps && ptxt.indexOf('생 활 기 록 부') >= 0 && ptxt.indexOf('▣ 인 적 사 항') >= 0 && ptxt.indexOf('가 족 사 항') >= 0 && ptxt.indexOf('▣ 출 결 사 항') >= 0 && ptxt.indexOf('▣ 교 회 학 교 생 활') >= 0 && ps.querySelectorAll('table').length === 4, ps && ps.querySelectorAll('table').length);
      ok('1224-171 (D11) 인쇄 양식: 김하움·김현진·3세 의견이 들어가고 사진 칸은 없다', ptxt.indexOf('김하움') >= 0 && ptxt.indexOf('김현진') >= 0 && ptxt.indexOf('유순하며 웃음이 많습니다') >= 0 && ptxt.indexOf('사진') < 0, null);
      ok('1224-171 (D12) 인쇄 양식에 3세~6학년 9개 학년 행', ps && ps.querySelectorAll('table')[2].querySelectorAll('tr').length === 12 && ps.querySelectorAll('table')[3].querySelectorAll('tr').length === 11, ps && ps.querySelectorAll('table')[2].querySelectorAll('tr').length);
      /* 닫고 다시 열면 저장 값이 그대로 (저장 값 우선). 저장 직후에는 닫기 확인창이 뜨지 않는다 */
      w.document.body.classList.remove('ch-printing-record');
      w.CH._lastSaveAt = 0;   /* 3초 보호를 끄고도 스냅샷이 저장 값으로 갱신됐는지 */
      let asked = 0; const prevConfirm = w.confirm; w.confirm = () => { asked++; return true; };
      const closeBtn = Array.from(ov.querySelectorAll('button')).filter((b) => txt(b) === '닫기')[0]; closeBtn.click(); await tick(60);
      w.confirm = prevConfirm;
      ok('1224-171 (D13b) 저장 직후에는 닫기 확인창 없이 닫힌다', asked === 0 && !w.document.getElementById('chRecOverlay'), asked);
      ok('1224-171 (D13) 닫으면 인쇄 양식이 정리되고 팝업이 닫힌다', !w.document.getElementById('chRecOverlay') && !w.document.getElementById('chRecPrint') && !w.document.body.classList.contains('ch-printing-record'), null);
      const rb2 = Array.from(cardOf(body, '김하움').querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0);
      rb2.click(); await tick(120);
      const ov2 = w.document.getElementById('chRecOverlay');
      ok('1224-171 (D14) 다시 열면 저장한 성별·가족·종합의견이 그대로 보인다', !!ov2 && Array.from(ov2.querySelectorAll('.ch-rec-fam input')).some((i) => i.value === '김하솜') && ov2.querySelector('textarea.ch-rec-op').value.indexOf('유순하며 웃음이 많습니다') === 0 && Array.from(ov2.querySelectorAll('.ch-rec-f')).find((f) => txt(f).indexOf('남 / 여') >= 0).querySelector('select').value === '남', null);
      ok('1224-171 (D15) 저장한 기록이 있고 3세 탭에 표시(●)', !!ov2 && !!ov2.querySelector('.ch-rec-gtab[data-g="3세"] .dot'), null);
    }
  }


  /* --- 1224-175) 생활기록부 3·4·5세 개편 · 유치부 승급 버튼 제거 · 학생관리 3탭+하위 세그먼트 · 부서 배경 통일 --- */
  {
    const src = read('students.js'), hcss = read('hub.css'), modjs = read('modules.js');
    const scopeCss = hcss.slice(hcss.indexOf('부서 구분 (1224-175)'), hcss.indexOf('유초등부 전체공지'));
    ok('1224-175 (0-1) 생활기록부 학년 배열 3세·4세·5세·1~6학년', /var REC_GRADES = \['3세', '4세', '5세', '1학년', '2학년', '3학년', '4학년', '5학년', '6학년'\];/.test(src) && !/\['5세', '6세', '7세'/.test(src), null);
    ok('1224-175 (0-2) 유치부·초등부 배경 통일 CSS(#f8fafc·#e2e8f0) + 왼쪽 띠(--d-line)만 색 구분 (노란 파스텔 제거)', /\.ch-deptscope\.dept-kinder \{\s*--d-line: #eab308;/.test(hcss) && /\.ch-card\.dept-kinder, \.ch-card\.dept-elem \{ background: #f8fafc; border-color: #e2e8f0;/.test(hcss) && scopeCss.length > 500 && !/#fffbe0|#fde68a|#facc15|#fef3c7|#fef9c3|#fffbeb/.test(scopeCss), null);
    ok('1224-175 (0-3) modules.js 부서 바탕은 유치부·초등부 모두 #f8fafc', /wrap\.style\.background = '#f8fafc'/.test(modjs) && !/#fffbe0/.test(modjs), null);
    ok('1224-175 (0-4) 학생관리 하위 세그먼트 CSS(.ch-stu-subtabs)가 세그먼트 스타일에 포함', /\.ch-stu-tabs, \.ch-stu-subtabs/.test(hcss) && /\.ch-stu-subtabs > \.ch-btn\.primary/.test(hcss), null);

    const db175 = () => {
      const d = baseDb();
      d.church_stu_kinder = clone(d.church_stu_kinder);
      d.church_stu_kinder.kh = { name: '김하움', grade: '7세반', teacher: '손효서', birth: '2021-05-10' };
      d.church_record_kinder = { kh: { gender: '남', grades: { '3세': { teacher: '김로운', opinion: '3세 기록 (예전 5세)' }, '4세': { teacher: '한우리', opinion: '4세 기록 (예전 6세)' } } } };   /* 5·6세 시트 내용을 3·4세로 옮겨 저장한 모양 */
      return d;
    };
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', student: 'edit' } };
    const tabTexts = (root, sel) => Array.from(root.querySelectorAll(sel + ' .ch-btn')).map((b) => txt(b.querySelector('.tx') || b));
    const activeTx = (root, sel) => { const b = root.querySelector(sel + ' .ch-btn.primary'); return b ? txt(b.querySelector('.tx') || b) : ''; };

    /* [1] 학생관리 세그먼트: 상위 3개 + 하위 2개 */
    {
      const w = makeDom({ db: db175() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'kinder'); await tick(160);
      ok('1224-175 (1-1) 상위 세그먼트 3개: 출석 | 달란트 | 학생 명단', tabTexts(body, '.ch-stu-tabs').join('|') === '출석|달란트|학생 명단', tabTexts(body, '.ch-stu-tabs'));
      ok('1224-175 (1-2) 처음엔 출석 → 하위 세그먼트 출석체크 | 출석현황', tabTexts(body, '.ch-stu-subtabs').join('|') === '출석체크|출석현황' && activeTx(body, '.ch-stu-tabs') === '출석' && activeTx(body, '.ch-stu-subtabs') === '출석체크', { s: tabTexts(body, '.ch-stu-subtabs'), a: activeTx(body, '.ch-stu-subtabs') });
      btn(body, '출석현황').click(); await tick(140);
      ok('1224-175 (1-3) 출석현황을 고르면 하위탭 활성 + church_stu_tab=stat', w.sessionStorage.getItem('church_stu_tab') === 'stat' && activeTx(body, '.ch-stu-subtabs') === '출석현황', w.sessionStorage.getItem('church_stu_tab'));
      btn(body, '달란트').click(); await tick(140);
      ok('1224-175 (1-4) 달란트를 고르면 하위 세그먼트 달란트 지급 | 달란트 현황', tabTexts(body, '.ch-stu-subtabs').join('|') === '달란트 지급|달란트 현황' && activeTx(body, '.ch-stu-tabs') === '달란트' && activeTx(body, '.ch-stu-subtabs') === '달란트 지급', { s: tabTexts(body, '.ch-stu-subtabs'), a: activeTx(body, '.ch-stu-subtabs') });
      btn(body, '달란트 현황').click(); await tick(140);
      ok('1224-175 (1-5) 달란트 현황 선택 → church_stu_tab=rank', w.sessionStorage.getItem('church_stu_tab') === 'rank' && activeTx(body, '.ch-stu-subtabs') === '달란트 현황', w.sessionStorage.getItem('church_stu_tab'));
      btn(body, '학생 명단').click(); await tick(140);
      ok('1224-175 (1-6) 학생 명단은 하위 세그먼트가 없다(버튼 0개)', tabTexts(body, '.ch-stu-subtabs').length === 0 && body.querySelector('.ch-stu-subtabs').style.display === 'none' && activeTx(body, '.ch-stu-tabs') === '학생 명단', tabTexts(body, '.ch-stu-subtabs'));
      btn(body, '달란트').click(); await tick(140);
      ok('1224-175 (1-7) 달란트를 다시 누르면 마지막 하위탭(달란트 현황)으로 돌아간다', activeTx(body, '.ch-stu-subtabs') === '달란트 현황' && w.sessionStorage.getItem('church_stu_tab') === 'rank', activeTx(body, '.ch-stu-subtabs'));
      ok('1224-175 (1-8) 세부탭 키는 기존 그대로(att·stat·tal·rank·roster)', ['att', 'stat', 'tal', 'rank', 'roster'].every((k) => src.indexOf("'" + k + "'") >= 0), null);
    }

    /* [2] 유치부 학생 카드에 「⬆ 초등부 승급」 버튼이 없다 */
    {
      const w = makeDom({ db: db175() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'kinder'); await tick(160);
      btn(body, '학생 명단').click(); await tick(140);
      const card = Array.from(body.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf('김하움') >= 0);
      ok('1224-175 (2-1) 유치부 학생 카드에 ⬆ 초등부 승급 버튼이 없다', !!card && txt(body).indexOf('초등부 승급') < 0 && Array.from(card.querySelectorAll('button')).every((b) => txt(b).indexOf('승급') < 0), card ? Array.from(card.querySelectorAll('button')).map(txt) : null);
      ok('1224-175 (2-2) 나머지 카드 버튼(수정·삭제·장기결석·달력·생활기록부)은 그대로', !!card && ['✏️', '🗑', '장기결석', '📅 달력', '📄 생활기록부'].every((t) => Array.from(card.querySelectorAll('button')).some((b) => txt(b).indexOf(t) >= 0)), card ? Array.from(card.querySelectorAll('button')).map(txt) : null);
    }

    /* [3] 생활기록부: 옛 5·6세 이름으로 저장된 기록을 3·4세로 읽고, 3세 탭이 ● · 5세 탭은 비어 있음 · 인쇄 표 3세~6학년 */
    {
      const w = makeDom({ db: db175() });
      w.print = () => {};
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'kinder'); await tick(160);
      btn(body, '학생 명단').click(); await tick(140);
      const card = Array.from(body.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf('김하움') >= 0);
      Array.from(card.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0).click(); await tick(120);
      const ov = w.document.getElementById('chRecOverlay');
      ok('1224-175 (3-1) 학년 탭 9개가 3세·4세·5세·1학년~6학년 순서', !!ov && Array.from(ov.querySelectorAll('.ch-rec-gtab')).map((b) => b.getAttribute('data-g')).join(',') === '3세,4세,5세,1학년,2학년,3학년,4학년,5학년,6학년', ov ? Array.from(ov.querySelectorAll('.ch-rec-gtab')).map((b) => b.getAttribute('data-g')) : null);
      ok('1224-175 (3-2) 3세·4세 탭에 ● · 5세 탭은 비어 있다(● 없음)', !!ov && !!ov.querySelector('.ch-rec-gtab[data-g="3세"] .dot') && ov.querySelector('textarea.ch-rec-op').value === '3세 기록 (예전 5세)' && !!ov.querySelector('.ch-rec-gtab[data-g="4세"] .dot') && !ov.querySelector('.ch-rec-gtab[data-g="5세"] .dot'), ov ? { on: ov.querySelector('.ch-rec-gtab.on').getAttribute('data-g'), op: ov.querySelector('textarea.ch-rec-op').value } : null);
      ok('1224-175 (3-3) 현재 열린 탭은 3세(기록이 있는 학년)', !!ov && ov.querySelector('.ch-rec-gtab.on').getAttribute('data-g') === '3세', ov ? ov.querySelector('.ch-rec-gtab.on').getAttribute('data-g') : null);
      btn(ov, '🖨️ 인쇄 / PDF').click(); await tick(40);
      const ps = w.document.getElementById('chRecPrint');
      const ptxt2 = ps ? txt(ps) : '';
      const rowGs = ps ? Array.from(ps.querySelectorAll('table')[2].querySelectorAll('tr')).slice(3).map((r) => txt(r.querySelectorAll('td')[1])) : [];
      ok('1224-175 (3-4) 인쇄 양식: 학년 행이 3세·4세·5세·1학년~6학년 9개, 3세 의견은 3세 행에', !!ps && ps.querySelectorAll('table')[2].querySelectorAll('tr').length === 12 && rowGs.join(',') === '3세,4세,5세,1학년,2학년,3학년,4학년,5학년,6학년' && txt(ps.querySelectorAll('table')[3].querySelectorAll('tr')[2]).indexOf('3세 기록 (예전 5세)') >= 0 && txt(ps.querySelectorAll('table')[3].querySelectorAll('tr')[4]).indexOf('5세 기록') < 0, rowGs);
    }

    /* [4] 새 이름(3세)으로 저장한 기록이 그대로 다시 열린다 */
    {
      const d = db175();
      d.church_record_kinder.kh = { gender: '남', grades: { '3세': { teacher: '김로운', opinion: '새 3세 기록' }, '5세': { teacher: '손효서', opinion: '새 5세 기록' } } };
      const w = makeDom({ db: d });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'kinder'); await tick(160);
      btn(body, '학생 명단').click(); await tick(140);
      const card = Array.from(body.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf('김하움') >= 0);
      Array.from(card.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0).click(); await tick(120);
      const ov = w.document.getElementById('chRecOverlay');
      ok('1224-175 (4-1) 새 3세 기록이 그대로 열린다(3세 ●, 종합의견 원문)', !!ov && !!ov.querySelector('.ch-rec-gtab[data-g="3세"] .dot') && ov.querySelector('textarea.ch-rec-op').value === '새 3세 기록' && !!ov.querySelector('.ch-rec-gtab[data-g="5세"] .dot'), null);
      ov.querySelector('.ch-rec-gtab[data-g="5세"]').click(); await tick(40);
      ok('1224-175 (4-2) 5세 탭을 누르면 5세 기록이 보인다', ov.querySelector('textarea.ch-rec-op').value === '새 5세 기록', ov.querySelector('textarea.ch-rec-op').value);
    }
  }

  /* --- 1224-178) 행사 구별 띠 굵기 4px 통일 · 주일 찬율/노래로 외우는/체조 색테두리 복원 · 교사모임 로즈 띠 --- */
  {
    const hcss = read('hub.css'), tjs = read('teachers.js'), ejs = read('events.js'), wjs = read('weekly.js');
    /* [0] CSS·소스 */
    ok('1224-178 (0-1) 행사 구별 띠 굵기: 카드·뱃지·상세·달력 막대 모두 4px (범례 칩 4px와 동일)',
      /\.ch-ev-item,\n\.ch-deptscope \.ch-ev-item,\n\.ch-deptscope \.ch-list > \.ch-item\.ch-ev-item \{ border-left-width: 4px; border-left-style: solid; \}/.test(hcss)
      && /\.ch-ev-badge\.ev-common,\n\.ch-ev-badge\.ev-elem,\n\.ch-ev-badge\.ev-kinder \{ border-left-width: 4px; \}/.test(hcss)
      && /\.ch-ev-sheet-ev \{[^}]*border-left-width: 4px;/.test(hcss)
      && /\.ch-ev-bar \{[^}]*border-left: 4px solid #2563eb;/.test(hcss)
      && /border-left:4px solid ' \+ EVCLR\[x\[0\]\]\.line/.test(ejs), null);
    ok('1224-178 (0-2) 주일 찬율·노래로 외우는·체조: nth-child(2/3) 규칙이 border-color를 덮지 않아 wk-hymn(#ec4899)·wk-song(#8b5cf6) 색테두리가 산다',
      /\.ch-deptscope \.ch-wk-grid > \.ch-wk:nth-child\(2\),\n\.ch-deptscope \.ch-wk-grid > \.ch-wk:nth-child\(3\) \{ background: #ffffff; \}/.test(hcss)
      && !/\.ch-deptscope \.ch-wk-grid > \.ch-wk:nth-child\(2\),\n\.ch-deptscope \.ch-wk-grid > \.ch-wk:nth-child\(3\) \{[^}]*border-color/.test(hcss)
      && /\.ch-deptscope \.ch-wk\.wk-hymn \{ border-color:#ec4899; \}/.test(hcss)
      && /\.ch-deptscope \.ch-wk\.wk-song \{ border-color:#8b5cf6; \}/.test(hcss)
      && /\.ch-deptscope \.ch-wk-verses > \.ch-wk:first-child,\n\.ch-deptscope \.ch-wk-verses > \.ch-wk:last-child \{ background: #ffffff; \}/.test(hcss), null);
    ok('1224-178 (0-3) 교사모임 화면: 로즈 #db2777 띠(화면 위·왼쪽 4px) + 차분한 #f8fafc/#ffffff + 메인 메뉴 카드 색과 동일',
      /\.ch-menu-item\.teacher \{ --ev-accent: #db2777;/.test(hcss)
      && /\.ch-tchr-scope,\n\.ch-deptscope\.ch-tchr-scope \{\n  --d-line: #db2777;/.test(hcss)
      && /--d-edge: #e2e8f0;\n  --d-tint: #ffffff;\n  background: #f8fafc;\n  border-color: #e2e8f0;\n  border-top: 4px solid #db2777;/.test(hcss)
      && /\.ch-tchr-scope \.ch-tchr-card \{ background: #ffffff; border-left: 4px solid var\(--d-line, #db2777\); \}/.test(hcss)
      && /\.ch-tchr-scope \.ch-tf-card,\n\.ch-tchr-scope \.ch-tf-card\.dept-kinder,\n\.ch-tchr-scope \.ch-tf-card\.dept-elem \{ background: #ffffff; border-color: #e2e8f0; border-left: 4px solid var\(--d-line, #db2777\); \}/.test(hcss)
      && /\.ch-tchr-scope \.ch-item,\n\.ch-tchr-scope \.ch-tchr-item,\n/.test(hcss), null);
    ok('1224-178 (0-4) teachers.js: 교사모임 화면 body 가 tab-teacher·ch-tchr-scope 를 잃지 않는다', /body\.className = 'ch-card tab-teacher ch-deptscope ch-tchr-scope ' \+ \(fDept === 'kinder'/.test(tjs), null);

    /* [1] 행사관리 */
    {
      const d = baseDb();
      d.church_events = {
        e1: { title: '연말 수련회', start: '2026-12-25', end: '2026-12-27', divs: { elem: 1 } },
        e2: { title: '성탄 예배', start: '2026-12-25', divs: { elem: 1, kinder: 1 } },
        e3: { title: '유치부 잔치', start: '2026-12-25', divs: { kinder: 1 } }
      };
      d.church_evatt = {};
      const w = makeDom({ db: d });
      w.eval(read('events.js'));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.eventsView(body, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { event: 'edit' } }, 'elem'); await tick(200);
      const chips = Array.from(body.querySelectorAll('span')).filter((s) => /border-left: 4px solid/.test(s.getAttribute('style') || '') && /width: 12px/.test(s.getAttribute('style') || ''));
      ok('1224-178 (1-1) 달력 범례 칩 3개(공통·초등부·유치부) 4px 띠 · 색 공통 #2563eb / 초등부 #16a34a / 유치부 #eab308', chips.length === 3 && /rgb\(37, 99, 235\)/.test(chips[0].getAttribute('style')) && /rgb\(22, 163, 74\)/.test(chips[1].getAttribute('style')) && /rgb\(234, 179, 8\)/.test(chips[2].getAttribute('style')), chips.map((c) => c.getAttribute('style')));
      const cards = Array.from(body.querySelectorAll('.ch-ev-item'));
      ok('1224-178 (1-2) 행사 카드 구별 띠 색 인라인 유지 (공통 #2563eb · 초등부 #16a34a)', cards.length >= 2 && cards.some((c) => /rgb\(37, 99, 235\)/.test(c.getAttribute('style') || '') && c.className.indexOf('ev-common') >= 0) && cards.some((c) => /rgb\(22, 163, 74\)/.test(c.getAttribute('style') || '') && c.className.indexOf('ev-elem') >= 0), cards.map((c) => c.className + '|' + (c.getAttribute('style') || '').slice(0, 80)));
      const bodyK = w.document.createElement('div'); w.document.body.appendChild(bodyK);
      w.CH.eventsView(bodyK, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { event: 'edit' } }, 'kinder'); await tick(200);
      const kc = Array.from(bodyK.querySelectorAll('.ch-ev-item'));
      ok('1224-178 (1-3) 유치부 행사 카드도 구별 띠 색 #eab308 유지', kc.some((c) => /rgb\(234, 179, 8\)/.test(c.getAttribute('style') || '') && c.className.indexOf('ev-kinder') >= 0), kc.map((c) => c.className));
      const cell = body.querySelector('.ch-ev-cell.has-ev'); if (cell) cell.click(); await tick(60);
      const sheet = w.document.querySelector('.ch-ev-sheet');
      ok('1224-178 (1-4) 행사 상세 팝업도 행사별 구별 띠를 그대로 유지', !!sheet && !!sheet.querySelector('.ch-ev-sheet-ev'), sheet ? sheet.querySelectorAll('.ch-ev-sheet-ev').length : null);
      if (sheet) sheet.click();
    }

    /* [2] 주일 교회학교 — 찬율·노래로 외우는 성경·체조가 나머지 박스와 같은 색테두리 박스 */
    {
      const w = makeDom({ db: baseDb() });
      w.eval(read('weekly.js'));
      const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { sunday: 'edit' } };
      const be = w.document.createElement('div'); w.document.body.appendChild(be);
      w.CH.weeklyView(be, owner, 'elem'); await tick(220);
      const boxes = Array.from(be.querySelectorAll('.ch-wk-grid > .ch-wk'));
      const tit = (b) => txt(b.querySelector('.ch-wk-t'));
      const bHymn = boxes.find((b) => tit(b).indexOf('찬율') >= 0), bSong = boxes.find((b) => tit(b).indexOf('노래로 외우는') >= 0), bTopic = boxes.find((b) => tit(b).indexOf('공과 주제') >= 0), bStaff = boxes.find((b) => tit(b).indexOf('기능 담당자') >= 0);
      ok('1224-178 (2-1) 주일(초등부): 공과 주제·찬율(wk-hymn)·노래로 외우는 성경(wk-song)·기능 담당자(wk-staffbox) 색테두리 박스', !!bTopic && !!bHymn && !!bSong && !!bStaff && bHymn.className.indexOf('wk-hymn') >= 0 && bSong.className.indexOf('wk-song') >= 0 && bTopic.className.indexOf('wk-topic') >= 0 && bStaff.className.indexOf('wk-staffbox') >= 0 && !!bHymn.querySelector('.ch-wk-v') && !!bSong.querySelector('.ch-wk-v'), { h: bHymn && bHymn.className, s: bSong && bSong.className });
      ok('1224-178 (2-2) 찬율 박스 안에 제목·내용·유튜브 버튼 그대로', !!bHymn && !!bHymn.querySelector('.ch-wk-v') && !!bHymn.querySelector('.ch-wk-badges') && !!bHymn.querySelector('.ch-yt'), bHymn ? bHymn.querySelectorAll('button,a').length : null);
      const bk = w.document.createElement('div'); w.document.body.appendChild(bk);
      w.CH.weeklyView(bk, owner, 'kinder'); await tick(220);
      const kb = Array.from(bk.querySelectorAll('.ch-wk-grid > .ch-wk'));
      const bGym = kb.find((b) => tit(b).indexOf('체조') >= 0), kHymn = kb.find((b) => tit(b).indexOf('찬율') >= 0);
      ok('1224-178 (2-3) 주일(유치부): 찬율(wk-hymn)·체조(wk-song)도 같은 색테두리 박스', !!kHymn && !!bGym && kHymn.className.indexOf('wk-hymn') >= 0 && bGym.className.indexOf('wk-song') >= 0 && !!kHymn.querySelector('.ch-wk-v') && !!bGym.querySelector('.ch-wk-v'), { h: kHymn && kHymn.className, g: bGym && bGym.className });
      const eb2 = btn(be, '수정하기'); ok('1224-178 (2-4) 주일 화면 수정하기 버튼 그대로', !!eb2, eb2 && txt(eb2));
    }

    /* [3] 교사모임 — hubView 로 들어가면 tab-teacher·ch-tchr-scope, 4개 서브탭 카드가 모두 그 안에 있다 */
    {
      const d = baseDb();
      d.church_teacher_att = { '2026-12-16': { te3: 'p', tk2: 'l' } };
      d.church_teacher_absn = {}; d.church_teacher_off = {};
      d.church_teacher_fellowship = { f1: { dept: 'elem', date: '2026-12-09', title: '초등부 교제', attendees: ['te3'], content: '나눔', author: '최성영', authorKey: 'u_owner', createdAt: 900 }, f2: { dept: 'kinder', date: '2026-12-16', title: '유치부 교제', attendees: ['tk2'], content: '나눔', author: '최성영', authorKey: 'u_owner', createdAt: 1000 } };
      d.church_events = {}; d.church_evatt = {}; d.church_week_elem = {}; d.church_week_kinder = {};
      const w = makeDom({ db: d });
      ['autocomplete.js', 'modules.js', 'notice.js', 'feedback.js', 'manual.js', 'weekly.js', 'events.js', 'hub.js'].forEach((f) => w.eval(read(f)));
      const u = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', teacher: 'edit', sunday: 'edit', event: 'edit' } };
      w.sessionStorage.setItem('church_user', JSON.stringify(u));
      w.sessionStorage.setItem('church_hub_tab', 'portal');
      w.CH.hubView(); await tick(200);
      const root = w.document.getElementById('deptLauncher');
      const tm = root.querySelector('.ch-menu-item.teacher'); if (tm) tm.click();
      await tick(320);
      const card = root.querySelector('.ch-card.tab-teacher.ch-tchr-scope');
      ok('1224-178 (3-1) 교사모임 화면 카드에 tab-teacher·ch-tchr-scope 클래스가 붙는다', w.sessionStorage.getItem('church_hub_tab') === 'teacher' && !!card, card ? card.className : null);
      ok('1224-178 (3-2) 출석체크 탭: 요약 박스(var(--d-line))·교사 카드(ch-tchr-card) 그대로', !!card && !!card.querySelector('.ch-tchr-card') && !!card.querySelector('div[style*="var(--d-line"]') && card.querySelectorAll('.ch-tchr-card').length >= 1, !!card && card.querySelectorAll('.ch-tchr-card').length);
      const rb = card ? Array.from(card.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((b) => txt(b).indexOf('교사 현황') >= 0) : null; if (rb) rb.click(); await tick(180);
      ok('1224-178 (3-3) 교사 현황 탭: 교사 카드(ch-tchr-item)가 ch-tchr-scope 안에 있다', !!card && card.querySelectorAll('.ch-tchr-item').length >= 1, card ? card.querySelectorAll('.ch-tchr-item').length : null);
      const fb = card ? Array.from(card.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((b) => txt(b).indexOf('교제록') >= 0) : null; if (fb) fb.click(); await tick(220);
      ok('1224-178 (3-4) 교제록 탭: 교제록 카드(ch-tf-card)가 ch-tchr-scope 안에 있다', !!card && card.querySelectorAll('.ch-tf-card').length >= 1, card ? card.querySelectorAll('.ch-tf-card').length : null);
      const sb = card ? Array.from(card.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((b) => txt(b).indexOf('출석현황') >= 0) : null; if (sb) sb.click(); await tick(180);
      ok('1224-178 (3-5) 출석현황 탭: 요약 박스(var(--d-line))·표가 그대로 그려진다', !!card && !!card.querySelector('div[style*="var(--d-line"]') && !!card.querySelector('.ch-tchr-tb'), null);
    }
  }

  /* --- 20) 1225-202: 회계 세부 지출 항목 이동(체크 선택 → 같은 달 다른 큰 항목으로 일괄 이동) --- */
  {
    /* 회계 화면(index.html)을 그대로 띄우고 accounting.js 를 로드 직전까지 실행한다.
       let/const 로 선언된 state·subMoveMode 등은 같은 eval 안에서만 보이므로 window.__acct 로 읽고 쓴다. */
    const makeAcctDom = () => {
      const w = new JSDOM(read('index.html'), { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.scrollTo = function () {};
      w.EventSource = function () { return { addEventListener() {}, close() {} }; };
      w.print = function () {};
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      w.DEPT = '유초등부';
      w.DB_SUFFIX = '';
      w.CUR_USER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', mid: 'edit' } };
      w.permOf = (u, d) => { if (!u) return 'none'; const admin = u.role === 'owner' || u.role === 'admin' || u.role === 'subadmin'; if (admin && u.permAdmin !== true) return 'edit'; return (u.perms || {})[d === '중고등부' ? 'mid' : 'elem'] === 'edit' ? 'edit' : 'view'; };
      w.PHOTO_PLACEHOLDER_SRC = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
      w.sha256 = (s) => { let h = 0; const t = String(s); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
      w.toasts = [];
      w.CHDialog = { confirm: () => Promise.resolve(true), alert: () => Promise.resolve(), prompt: (m, d) => Promise.resolve(d), choice: (m, o) => Promise.resolve(o && o[0] ? o[0].value : null) };
      try { w.localStorage.clear(); } catch (e) {}
      const src = read('accounting.js');
      const cut = src.indexOf('\nloadFromLocalStorage();\n');
      const exporter = `
;window.__acct = {
  get state(){ return state; }, set state(v){ state = v; },
  get subMoveMode(){ return subMoveMode; },
  get subMoveSelected(){ return subMoveSelected; },
  get editingExpenseId(){ return state.editingExpenseId; },
  renderSubExpenseList, renderCategoryListView, renderReceiptsView, renderVoucherPreview, renderReportPreviewTable,
  setEditPermission, hasUnsavedChanges, markDirty, resetSubExpenseMoveMode
};`;
      w.eval(src.slice(0, cut) + exporter);
      w.showToast = function (m) { w.toasts.push(String(m)); };
      w.saveToFirebase = function () {};
      const st = w.__acct.state;
      st.selectedYearMonth = '2026-12';
      st.selectedDept = '유초등부';
      st.activeView = 'manage';
      st.categories = [
        { id: 11, yearMonth: '2026-12', name: '간식비', budget: 100000, support: 0, reserve: 0 },
        { id: 12, yearMonth: '2026-12', name: '교재비', budget: 50000, support: 10000, reserve: 0 },
        { id: 13, yearMonth: '2026-11', name: '지난달 항목', budget: 20000, support: 0, reserve: 0 }
      ];
      st.expenses = [
        { id: 101, categoryId: 11, desc: '과자', amount: 12000, date: '2026-12-20', buyer: '김로운', status: 'pending', receiptImgs: ['@img:a', '@img:b'], receiptImg: '@img:a' },
        { id: 102, categoryId: 11, desc: '음료', amount: 23000, date: '2026-12-21', buyer: '본인', status: 'self', receiptImgs: [], receiptImg: '' },
        { id: 103, categoryId: 11, desc: '초콜릿', amount: 5000, date: '2026-12-22', buyer: '최성영', status: 'done', receiptImgs: ['data:image/png;base64,AAA'], receiptImg: 'data:image/png;base64,AAA' },
        { id: 201, categoryId: 13, desc: '지난달 지출', amount: 8000, date: '2026-11-10', buyer: '최성영', status: 'done', receiptImgs: [], receiptImg: '' }
      ];
      return w;
    };
    const cardText = (root, sel) => txt(root.querySelector(sel));
    /* jsdom 은 innerText 설정을 textContent 에 반영하지 않아 앱이 innerText 로 쓴 값을 따로 읽는다 */
    const itxt = (e) => (e ? String(e.innerText == null ? '' : e.innerText) : '');
    const catCard = (D, name) => Array.from(D.querySelectorAll('#categoryCardsContainer .category-card')).find((c) => txt(c.querySelector('.category-name')) === name);

    /* 20-1) 이동 버튼·이동 모드 UI·대상 항목 목록 */
    {
      const w = makeAcctDom();
      const D = w.document;
      await w.openDetailView(11); await tick(30);
      const moveBtn = D.getElementById('btnSubMoveMode');
      ok('1225-202 (1-1) 세부 지출 화면: 관리자·지출 있음 → 항목 이동 버튼 보임', !!moveBtn && moveBtn.style.display === 'inline-block' && txt(moveBtn) === '항목 이동', moveBtn && moveBtn.style.display);
      ok('1225-202 (1-2) 이동 모드 전에는 이동 바가 숨겨져 있다', D.getElementById('subMoveBar').style.display === 'none' && w.__acct.subMoveMode === false, D.getElementById('subMoveBar').style.display);

      w.openSubExpenseMoveMode(); await tick(20);
      ok('1225-202 (1-3) 항목 이동을 누르면 이동 모드 진입 + 이동 바 표시', w.__acct.subMoveMode === true && D.getElementById('subMoveBar').style.display === 'flex', D.getElementById('subMoveBar').style.display);
      const cards = Array.from(D.querySelectorAll('#subExpenseListContainer .expense-item.move-item'));
      ok('1225-202 (1-4) 이동 모드 카드 3건: 체크박스(role=checkbox·aria-checked=false) 표시', cards.length === 3 && cards.every((c) => c.getAttribute('role') === 'checkbox' && c.getAttribute('aria-checked') === 'false' && !!c.querySelector('.sub-move-check')), cards.length);
      ok('1225-202 (1-5) 이동 모드에서는 수정·삭제·영수증 확대 버튼을 두지 않는다(오탭 방지)', cards.every((c) => !c.querySelector('button.btn-action-icon') && !c.querySelector('.receipt-thumb-btn[onclick]') && c.innerHTML.indexOf('openExpenseGallery') < 0 && c.innerHTML.indexOf('startEditSubExpense') < 0 && c.innerHTML.indexOf('deleteSubExpenseItem') < 0), null);
      const opts = Array.from(D.querySelectorAll('#subMoveTarget option'));
      ok('1225-202 (1-6) 대상 select: 현재 항목이 맨 앞·기본 선택(현재 표시) + 같은 달 다른 항목 + 잔액 표시', opts.length === 2 && opts[0].value === '11' && opts[0].textContent === '간식비 (현재 · 잔액 60,000원)' && opts[1].value === '12' && opts[1].textContent === '교재비 (잔액 60,000원)' && D.getElementById('subMoveTarget').value === '11', opts.map((o) => o.textContent + '|' + o.value));
      ok('1225-202 (1-7) 선택 전에는 선택 0건·이동 버튼 비활성', itxt(D.getElementById('subMoveSummary')) === '선택 0건 · 0원' && D.getElementById('btnApplySubMove').disabled === true, itxt(D.getElementById('subMoveSummary')));

      w.toggleSubExpenseMoveSelect(101); await tick(10);
      ok('1225-202 (1-8) 1건 선택: 선택 1건·12,000원·카드 selected — 대상이 기본값인 현재 항목이라 이동 버튼은 비활성 유지', itxt(D.getElementById('subMoveSummary')) === '선택 1건 · 12,000원' && D.getElementById('btnApplySubMove').disabled === true && D.querySelector('.move-item[data-expense-id="101"]').className.indexOf('selected') >= 0 && D.querySelector('.move-item[data-expense-id="101"]').getAttribute('aria-checked') === 'true', itxt(D.getElementById('subMoveSummary')));
      w.toggleSubExpenseMoveSelect(102); await tick(10);
      ok('1225-202 (1-9) 여러 건 선택: 선택 2건 · 35,000원', itxt(D.getElementById('subMoveSummary')) === '선택 2건 · 35,000원' && D.querySelectorAll('#subExpenseListContainer .move-item.selected').length === 2, itxt(D.getElementById('subMoveSummary')));
      w.toggleSubExpenseMoveAll(); await tick(10);
      ok('1225-202 (1-10) 전체 선택 → 3건 40,000원 · 버튼은 전체 해제', itxt(D.getElementById('subMoveSummary')) === '선택 3건 · 40,000원' && itxt(D.getElementById('subMoveSelectAll')) === '전체 해제', itxt(D.getElementById('subMoveSelectAll')));
      w.toggleSubExpenseMoveAll(); await tick(10);
      ok('1225-202 (1-11) 전체 해제 → 0건 · 이동 버튼 비활성', itxt(D.getElementById('subMoveSummary')) === '선택 0건 · 0원' && D.getElementById('btnApplySubMove').disabled === true, itxt(D.getElementById('subMoveSummary')));
      w.toggleSubExpenseMoveSelect(101); await tick(10);
      const selEl1 = D.getElementById('subMoveTarget');
      selEl1.value = '12'; w.onSubMoveTargetChange(selEl1.value); await tick(10);
      ok('1225-202 (1-11b) 다른 항목(교재비)을 골랐을 때만 이동 버튼 활성', D.getElementById('subMoveTarget').value === '12' && D.getElementById('btnApplySubMove').disabled === false, { v: D.getElementById('subMoveTarget').value, d: D.getElementById('btnApplySubMove').disabled });
      selEl1.value = '11'; w.onSubMoveTargetChange(selEl1.value); await tick(10);
      ok('1225-202 (1-11c) 현재 항목으로 되돌리면 다시 비활성', D.getElementById('subMoveTarget').value === '11' && D.getElementById('btnApplySubMove').disabled === true, D.getElementById('btnApplySubMove').disabled);
      w.cancelSubExpenseMoveMode(); await tick(10);
      ok('1225-202 (1-12) 취소 → 이동 모드 종료·선택 초기화·일반 카드(수정/삭제)로 복귀', w.__acct.subMoveMode === false && w.__acct.subMoveSelected.size === 0 && D.getElementById('subMoveBar').style.display === 'none' && D.querySelectorAll('#subExpenseListContainer .move-item').length === 0 && D.querySelectorAll('#subExpenseListContainer .expense-item button.btn-action-icon').length === 6, D.querySelectorAll('#subExpenseListContainer .move-item').length);
    }

    /* 20-2) 단일 이동: categoryId 변경 · 영수증 보존 · 수정 중 폼 초기화 · 잔액/영수증/보고서/결의서 연동 */
    {
      const w = makeAcctDom();
      const D = w.document;
      await w.openDetailView(11); await tick(30);
      w.startEditSubExpense(101); await tick(30);
      ok('1225-202 (2-1) 101 수정 폼 열림(editingExpenseId=101)', w.__acct.editingExpenseId === 101 && D.getElementById('subExpDesc').value === '과자', w.__acct.editingExpenseId);
      w.openSubExpenseMoveMode(); await tick(10);
      w.onSubMoveTargetChange('12'); await tick(10);
      w.toggleSubExpenseMoveSelect(101); await tick(10);
      let confirmMsg = '';
      w.CHDialog = { confirm: (m) => { confirmMsg = String(m); return Promise.resolve(true); }, alert: () => Promise.resolve() };
      await w.confirmMoveSubExpenses(); await tick(30);
      const st = w.__acct.state;
      const e101 = st.expenses.find((e) => e.id === 101), e102 = st.expenses.find((e) => e.id === 102), e201 = st.expenses.find((e) => e.id === 201);
      ok('1225-202 (2-2) 확인 팝업 문구에 건수·금액·출발→도착 항목·영수증 장수가 들어간다', confirmMsg.indexOf('1건 (12,000원)') >= 0 && confirmMsg.indexOf("'간식비' → '교재비'") >= 0 && confirmMsg.indexOf('영수증 2장') >= 0, confirmMsg);
      ok('1225-202 (2-3) 101의 categoryId만 대상 항목(12)으로 바뀌고 다른 지출은 그대로', e101.categoryId === 12 && e102.categoryId === 11 && e201.categoryId === 13 && st.expenses.length === 4, st.expenses.map((e) => e.id + ':' + e.categoryId));
      ok('1225-202 (2-4) 영수증 배열(receiptImgs)·대표(receiptImg)와 금액·결제자·상태는 그대로 따라간다', Array.isArray(e101.receiptImgs) && e101.receiptImgs.join('|') === '@img:a|@img:b' && e101.receiptImg === '@img:a' && e101.amount === 12000 && e101.buyer === '김로운' && e101.status === 'pending', e101);
      ok('1225-202 (2-5) 수정 중이던 지출을 옮겼으면 수정 폼을 비운다(충돌 방지)', w.__acct.editingExpenseId === null && D.getElementById('subExpDesc').value === '' && txt(D.getElementById('expFormTitle')).indexOf('세부 지출 내역 등록') >= 0, { ed: w.__acct.editingExpenseId, desc: D.getElementById('subExpDesc').value });
      ok('1225-202 (2-6) 이동 뒤 이동 모드 종료 + 완료 토스트(영수증 포함)', w.__acct.subMoveMode === false && D.getElementById('subMoveBar').style.display === 'none' && w.toasts.some((t) => t === "1건 (12,000원)을 '교재비' 항목으로 이동했습니다. (영수증 2장 포함)"), w.toasts);
      ok('1225-202 (2-7) 저장 플래그(미저장 변경 있음)와 로컬 저장에 이동 결과가 반영된다', w.__acct.hasUnsavedChanges() === true && JSON.parse(w.localStorage.getItem('church_budget_system_data_v1')).expenses.find((e) => e.id === 101).categoryId === 12, w.__acct.hasUnsavedChanges());
      const cGan = catCard(D, '간식비'), cGyo = catCard(D, '교재비');
      ok('1225-202 (2-8) 항목 현황 재계산: 간식비 지출 28,000·잔액 72,000 / 교재비 지출 12,000·잔액 48,000', !!cGan && !!cGyo && txt(cGan).indexOf('지출 합계: 28,000원') >= 0 && txt(cGan).indexOf('잔액: 72,000원') >= 0 && txt(cGyo).indexOf('지출 합계: 12,000원') >= 0 && txt(cGyo).indexOf('잔액: 48,000원') >= 0, cGyo && txt(cGyo.querySelector('.category-amounts')));
      ok('1225-202 (2-9) 세부 목록 재렌더: 간식비 목록에서 101이 빠지고(2건) 교재비는 1건', D.querySelectorAll('#subExpenseListContainer .expense-item').length === 2 && D.getElementById('subExpenseListContainer').innerHTML.indexOf('과자') < 0, D.querySelectorAll('#subExpenseListContainer .expense-item').length);

      w.__acct.renderReceiptsView(); await tick(10);
      const rgEl = D.getElementById('receiptGridContainer');
      const rg = rgEl.innerHTML;
      const rTitles = Array.from(rgEl.querySelectorAll('.receipt-category-title-bar')).map((e) => itxt(e) || txt(e));
      ok('1225-202 (2-10) 영수증 모아보기: 이동한 지출(과자·영수증 2장)이 교재비 묶음으로 따라간다', rTitles.some((t) => t.indexOf('항목: 교재비 (1개 지출건 / 영수증 첨부 2장') >= 0) && rTitles.some((t) => t.indexOf('항목: 간식비') >= 0) && rg.indexOf('과자') >= 0 && rg.indexOf('음료') >= 0 && rg.indexOf('초콜릿') >= 0 && rg.indexOf('[교재비] 과자') >= 0 && rg.indexOf('[간식비] 과자') < 0, rTitles);

      w.__acct.renderReportPreviewTable(); await tick(10);
      const rows = Array.from(D.querySelectorAll('#printReportTableBody tr')).map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => txt(td)));
      const gyoRow = rows.find((r) => r[2] === '교재비'), ganRow = rows.find((r) => r[2] === '간식비');
      ok('1225-202 (2-11) 결산보고서: 교재비 지출 12,000 / 간식비 지출 28,000', !!gyoRow && gyoRow[3] === '12,000' && !!ganRow && ganRow[3] === '28,000', { gyoRow, ganRow });

      let vErr = null, vText = '', vTotal = '';
      try { w.__acct.renderVoucherPreview(); await tick(10); vText = txt(D.getElementById('vTableBody')); vTotal = itxt(D.getElementById('vTotalAmountText')); } catch (e) { vErr = e; }
      ok('1225-202 (2-12) 지출결의서: 오류 없이 다시 그려지고 항목명·예산 합계는 그대로(결의서 표는 예산 열만 쓴다)', !vErr && vText.indexOf('교재비') >= 0 && vText.indexOf('간식비') >= 0 && vTotal === '150,000', vErr ? String(vErr) : (vText.slice(0, 120) + ' / ' + vTotal));

      /* 이미 현재 항목(간식비)이거나 이 항목에 없는 지출은 옮길 수 없다 */
      ok('1225-202 (2-13) 현재 항목을 대상으로 지정하면 이동 거부(null)', w.moveSubExpensesToCategory([102], 11) === null && w.moveSubExpensesToCategory([101], 12) === null && w.moveSubExpensesToCategory([201], 12) === null && w.__acct.state.expenses.find((e) => e.id === 102).categoryId === 11, null);
    }

    /* 20-3) 다중(2건) 이동 + 전체 선택 후 이동 */
    {
      const w = makeAcctDom();
      const D = w.document;
      await w.openDetailView(11); await tick(30);
      w.openSubExpenseMoveMode(); await tick(10);
      w.onSubMoveTargetChange('12'); await tick(10);
      w.toggleSubExpenseMoveSelect(101); await tick(5);
      w.toggleSubExpenseMoveSelect(103); await tick(5);
      w.CHDialog = { confirm: () => Promise.resolve(true), alert: () => Promise.resolve() };
      await w.confirmMoveSubExpenses(); await tick(30);
      const st = w.__acct.state;
      ok('1225-202 (3-1) 다중 이동: 선택한 2건(101·103)만 교재비로 이동, 102는 간식비에 남음', st.expenses.find((e) => e.id === 101).categoryId === 12 && st.expenses.find((e) => e.id === 103).categoryId === 12 && st.expenses.find((e) => e.id === 102).categoryId === 11, st.expenses.map((e) => e.id + ':' + e.categoryId));
      ok('1225-202 (3-2) 다중 이동 토스트: 2건 (17,000원) · 영수증 3장 포함', w.toasts.some((t) => t === "2건 (17,000원)을 '교재비' 항목으로 이동했습니다. (영수증 3장 포함)"), w.toasts);
      ok('1225-202 (3-3) 다중 이동 뒤 교재비 지출 합계 17,000·잔액 43,000, 간식비 지출 23,000', (() => { const c = catCard(D, '교재비'); return !!c && txt(c).indexOf('지출 합계: 17,000원') >= 0 && txt(c).indexOf('잔액: 43,000원') >= 0; })(), catCard(D, '교재비') && txt(catCard(D, '교재비').querySelector('.category-amounts')));
      /* 남은 1건을 전체 선택으로 옮기면 간식비가 빈다 */
      w.openSubExpenseMoveMode(); await tick(10);
      w.onSubMoveTargetChange('12'); await tick(10);
      w.toggleSubExpenseMoveAll(); await tick(10);
      ok('1225-202 (3-4) 이동 후 목록이 줄어 전체 선택은 남은 1건만 잡는다', w.__acct.subMoveSelected.size === 1 && w.__acct.subMoveSelected.has(102), Array.from(w.__acct.subMoveSelected));
      await w.confirmMoveSubExpenses(); await tick(30);
      const st2 = w.__acct.state;
      const cGan = catCard(D, '간식비');
      ok('1225-202 (3-5) 간식비가 비면 지출 합계 0·잔액 100,000, 목록은 빈 안내', st2.expenses.filter((e) => e.categoryId === 11).length === 0 && !!cGan && txt(cGan).indexOf('지출 합계: 0원') >= 0 && txt(cGan).indexOf('잔액: 100,000원') >= 0 && D.getElementById('subExpenseListContainer').innerHTML.indexOf('empty-state') >= 0, cGan && txt(cGan.querySelector('.category-amounts')));
      ok('1225-202 (3-6) 지출이 0건이 되면 이동 버튼이 숨는다', D.getElementById('btnSubMoveMode').style.display === 'none' && w.__acct.subMoveMode === false, D.getElementById('btnSubMoveMode').style.display);
    }

    /* 20-4) 같은 달에 다른 항목이 없으면 안내 + 이동 비활성 */
    {
      const w = makeAcctDom();
      const D = w.document;
      w.__acct.state.categories = [w.__acct.state.categories[0], w.__acct.state.categories[2]];
      w.__acct.state.expenses = w.__acct.state.expenses.filter((e) => e.id !== 201);
      await w.openDetailView(11); await tick(30);
      w.openSubExpenseMoveMode(); await tick(10);
      w.toggleSubExpenseMoveAll(); await tick(10);
      const selEl = D.getElementById('subMoveTarget');
      const hint = D.getElementById('subMoveHint');
      ok('1225-202 (4-1) 같은 달 다른 항목이 없으면 select 비활성 + 현재 항목만 표시 + 안내 문구', selEl.disabled === true && selEl.options.length === 1 && selEl.options[0].value === '11' && selEl.options[0].textContent.indexOf('간식비 (현재 · 잔액') === 0 && selEl.value === '11' && hint.style.display === 'block' && txt(hint).indexOf('옮길 수 있는 다른 큰 항목이 없습니다') >= 0, { d: selEl.disabled, o: Array.from(selEl.options).map((o) => o.textContent), h: txt(hint) });
      ok('1225-202 (4-2) 이때는 전체 선택해도 이동 버튼은 비활성', w.__acct.subMoveSelected.size === 3 && D.getElementById('btnApplySubMove').disabled === true, w.__acct.subMoveSelected.size);
      w.CHDialog = { confirm: () => Promise.resolve(true), alert: () => Promise.resolve() };
      await w.confirmMoveSubExpenses(); await tick(20);
      ok('1225-202 (4-3) 대상이 없으면 확인을 눌러도 아무것도 바뀌지 않는다', w.__acct.state.expenses.every((e) => e.categoryId === 11) && w.toasts.some((t) => t.indexOf('옮길 큰 항목을 선택해 주세요') >= 0), w.toasts);
    }

    /* 20-5) 권한: 보기 전용은 버튼 숨김·진입/이동 차단 */
    {
      const w = makeAcctDom();
      const D = w.document;
      await w.openDetailView(11); await tick(30);
      w.__acct.setEditPermission(false);
      w.__acct.renderSubExpenseList(); await tick(10);
      ok('1225-202 (5-1) 보기 전용이면 항목 이동 버튼 숨김', D.getElementById('btnSubMoveMode').style.display === 'none', D.getElementById('btnSubMoveMode').style.display);
      w.toasts.length = 0;
      w.openSubExpenseMoveMode(); await tick(10);
      ok('1225-202 (5-2) 보기 전용은 이동 모드 진입 차단 + 안내 토스트', w.__acct.subMoveMode === false && w.toasts.some((t) => t.indexOf('보기 전용') >= 0), w.toasts);
      ok('1225-202 (5-3) 보기 전용은 핵심 이동 함수도 null 반환(상태 불변)', w.moveSubExpensesToCategory([101], 12) === null && w.__acct.state.expenses.find((e) => e.id === 101).categoryId === 11, null);
      w.__acct.setEditPermission(true);
      w.__acct.renderSubExpenseList(); await tick(10);
      ok('1225-202 (5-4) 수정 권한이 돌아오면 버튼 다시 보임', D.getElementById('btnSubMoveMode').style.display === 'inline-block', D.getElementById('btnSubMoveMode').style.display);
    }

    /* 20-6) 월 전환·뒤로가기 시 이동 모드 초기화 */
    {
      const w = makeAcctDom();
      const D = w.document;
      await w.openDetailView(11); await tick(30);
      w.openSubExpenseMoveMode(); await tick(10);
      w.toggleSubExpenseMoveSelect(101); await tick(10);
      await w.setYearMonth('2026-11'); await tick(30);
      ok('1225-202 (6-1) 달을 바꾸면 이동 모드·선택이 초기화된다', w.__acct.subMoveMode === false && w.__acct.subMoveSelected.size === 0 && D.getElementById('subMoveBar').style.display === 'none', { m: w.__acct.subMoveMode, n: w.__acct.subMoveSelected.size });
      await w.setYearMonth('2026-12'); await tick(30);
      w.openSubExpenseMoveMode(); await tick(10);
      w.toggleSubExpenseMoveSelect(101); await tick(10);
      await w.backToMainManage(); await tick(30);
      ok('1225-202 (6-2) 항목 목록으로 돌아가면 이동 모드가 꺼진다', w.__acct.subMoveMode === false && w.__acct.subMoveSelected.size === 0 && D.getElementById('viewManageArea').style.display === 'block', w.__acct.subMoveMode);
    }

    /* 20-7) 변경 이력(accounting-extras) 연동: 이동이 '수정'으로 기록된다 */
    {
      const w = makeAcctDom();
      await w.openDetailView(11); await tick(30);
      w.__acctOn = true;
      w.FIREBASE_DB_URL = 'https://church-test.firebaseio.com';
      w.state = w.__acct.state;
      w.changeLog = [];
      w.CHANGELOG_KEY = 'church_budget_changelog_test';
      w.backupSnapshots = [];
      w.remoteLoaded = false; w.lastRemoteUpdatedAt = 0; w.saveFailed = false; w.conflictChecking = false; w.pendingSaves = 0;
      w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ name: '최성영', role: 'owner', permAdmin: true, perms: { elem: 'edit' } }) });
      w.logoutUser = function () {}; w.changeProgramDept = function () {};
      w.eval(read('accounting-extras.js'));
      await tick(30);
      let saveCalls = 0;
      w.saveToFirebase = function () { saveCalls++; if (typeof w.onBeforeFirebaseSave === 'function') w.onBeforeFirebaseSave(); };
      w.openSubExpenseMoveMode(); await tick(10);
      w.onSubMoveTargetChange('12'); await tick(10);
      w.toggleSubExpenseMoveSelect(101); await tick(5);
      w.toggleSubExpenseMoveSelect(102); await tick(5);
      w.CHDialog = { confirm: () => Promise.resolve(true), alert: () => Promise.resolve() };
      await w.confirmMoveSubExpenses(); await tick(30);
      const logs = (w.changeLog || []).filter((l) => l && l.k === '지출');
      ok('1225-202 (7-1) 이동한 2건이 변경 이력에 "수정"으로 남고 새 항목명([교재비])으로 표시된다', logs.length === 2 && logs.every((l) => l.a === '수정' && l.x.indexOf('[교재비]') >= 0) && logs.some((l) => l.x.indexOf('과자') >= 0) && logs.some((l) => l.x.indexOf('음료') >= 0), logs);
      ok('1225-202 (7-2) 이동 후 서버 저장 경로(saveToFirebase)가 한 번 호출된다', saveCalls === 1, saveCalls);
    }
  }

  /* --- 21) 1225-210: 세부 화면 안 서브탭 역순 뒤로가기 + 메인 탭(portal) 뒤로가기 → 부서 선택(home)
     + 회계 진입 2칸(#acct·#acct-guard) · leaveAcct 는 아래 base 칸을 보존한다 --- */
  {
    const navSrc = read('nav.js');
    const makeNavWin = (setup, url) => {
      const dom = new JSDOM('<!doctype html><html><body><div id="authGate"></div><div id="deptLauncher"></div></body></html>', { url: url || 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true });
      const w = dom.window;
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.scrollTo = function () {};
      w.__views = 0;
      w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
      w.CH = { hubView: function () { w.__views++; } };
      w.MH = { holding: function () { return !!w.__mhHold; } };
      if (setup) setup(w);
      w.eval(navSrc);
      return w;
    };
    const visitsOf = (w) => { try { return JSON.parse(w.sessionStorage.getItem('ch_visit_stack') || '[]'); } catch (e) { return []; } };
    const gesture = (w) => { w.dispatchEvent(new w.Event('pointerdown')); };
    const setSub = (w, o) => { Object.keys(o).forEach((k) => w.sessionStorage.setItem(k, o[k])); };

    /* 21-1~4) 허브: base → portal → student(서브탭 전환) → 뒤로가기 역순 → portal → home + 종료 안내 */
    {
      const w = makeNavWin((x) => { x.__gateMode = 'hub'; });
      ok('1225-210 (1-1) 허브 시작: 로드 때 위에 칸을 얹지 않고 현재 칸을 base(#home)로만 바꾼다', w.history.state && w.history.state.ch === 'base' && w.history.length === 1 && w.location.hash === '#home' && JSON.stringify(visitsOf(w)) === JSON.stringify(['home']), { st: w.history.state, len: w.history.length, hash: w.location.hash });
      w.NAV.push('portal');
      ok('1225-210 (1-2) portal: 실제 해시 #portal · depth 0', w.history.state && w.history.state.tab === 'portal' && w.history.state.depth === 0 && w.location.hash === '#portal' && w.history.length === 2, { st: w.history.state, hash: w.location.hash });
      setSub(w, { church_div: 'elem', church_stu_tab: 'att' });
      w.NAV.push('student');
      ok('1225-210 (1-3) 세부 탭(student): depth 1 · state.sub · 해시 #student?키=값', w.history.state.tab === 'student' && w.history.state.depth === 1 && w.history.state.sub && w.history.state.sub.church_stu_tab === 'att' && w.history.state.sub.church_div === 'elem' && w.location.hash === '#student?church_div=elem&church_stu_tab=att' && w.history.length === 3, { st: w.history.state, hash: w.location.hash });
      setSub(w, { church_stu_tab: 'stat' }); w.NAV.pushSub('student');
      setSub(w, { church_stu_tab: 'tal' }); w.NAV.pushSub('student');
      setSub(w, { church_stu_tab: 'rank' }); w.NAV.pushSub('student');
      setSub(w, { church_stu_tab: 'roster' }); w.NAV.pushSub('student');
      ok('1225-210 (1-4) 서브탭 전환(출석현황→달란트→달란트 현황→학생 명단)이 depth 2~5 로 쌓이고 해시·state.sub 도 따라간다', w.history.state.depth === 5 && w.history.state.sub.church_stu_tab === 'roster' && w.location.hash.indexOf('church_stu_tab=roster') >= 0 && w.history.length === 7, { st: w.history.state, hash: w.location.hash, len: w.history.length });
      const seq = [], hashSeq = [];
      for (let i = 0; i < 5; i++) {
        w.history.back(); await tick(50);
        const stt = w.history.state || {};
        seq.push(stt.tab === 'student' ? w.sessionStorage.getItem('church_stu_tab') : stt.tab);
        hashSeq.push(w.location.hash.split('?')[0]);
      }
      ok('1225-210 (1-5) page.goBack() ×5 = 달란트 현황 → 달란트 지급 → 출석현황 → 출석(첫 서브탭) → portal 정확히 역순 + sessionStorage 도 복원', seq.join('>') === 'rank>tal>stat>att>portal' && hashSeq.join('>') === '#student>#student>#student>#student>#portal', { seq: seq.join('>'), hashSeq: hashSeq.join('>') });
      w.history.back(); await tick(50);
      const tip = w.document.getElementById('chExitTip');
      ok('1225-210 (1-6) portal 에서 뒤로가기 → 곧바로 부서 선택(home) + 종료 안내 토스트 (이전 세부 탭으로 가지 않음)', w.sessionStorage.getItem('church_hub_tab') === 'home' && w.history.state && w.history.state.ch === 'base' && w.location.hash === '#home' && !!tip && tip.textContent === '뒤로가기를 한 번 더 누르면 종료됩니다', { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state, hash: w.location.hash, tip: tip && tip.textContent });
    }

    /* 21-2) portal 은 이전에 들렀던 세부 탭으로 절대 돌아가지 않는다: portal → sunday → toPortal → portal → back → home */
    {
      const w = makeNavWin((x) => { x.__gateMode = 'hub'; });
      w.NAV.push('portal'); w.NAV.push('sunday');
      w.NAV.toPortal(); await tick(120);
      ok('1225-210 (2-1) NAV.toPortal: sunday → 유초등부 메뉴(portal)로 한 번에 복귀 · 해시 #portal', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.location.hash === '#portal' && w.history.state && w.history.state.tab === 'portal' && w.history.state.depth === 0, { tab: w.sessionStorage.getItem('church_hub_tab'), hash: w.location.hash, st: w.history.state });
      w.history.back(); await tick(60);
      const tip = w.document.getElementById('chExitTip');
      ok('1225-210 (2-2) portal 뒤로가기 → home(부서 선택) + 종료 안내 (sunday 로 되돌아가지 않음)', w.sessionStorage.getItem('church_hub_tab') === 'home' && w.history.state.ch === 'base' && w.location.hash === '#home' && !!tip, { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state, tip: tip && tip.textContent });
    }
    {
      const w = makeNavWin((x) => { x.__gateMode = 'hub'; });
      w.NAV.push('portal');
      setSub(w, { church_div: 'elem', church_stu_tab: 'stat' });
      w.NAV.push('student'); w.NAV.pushSub('student');
      w.NAV.toPortal(); await tick(150);
      ok('1225-210 (2-3) sub 가 쌓인 세부 화면에서도 NAV.toPortal: 쌓인 깊이만큼 되돌아가 한 번에 portal', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.location.hash === '#portal' && w.history.state.tab === 'portal' && w.history.state.depth === 0 && w.history.state.ch === 1, { tab: w.sessionStorage.getItem('church_hub_tab'), hash: w.location.hash, st: w.history.state });
      w.history.back(); await tick(60);
      ok('1225-210 (2-4) 그 portal 에서 뒤로가기 → home(부서 선택) + 종료 안내 (student 로 되돌아가지 않음)', w.sessionStorage.getItem('church_hub_tab') === 'home' && w.history.state.ch === 'base' && w.location.hash === '#home' && !!w.document.getElementById('chExitTip'), { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state });
    }

    /* 21-3) 우하단 홈 버튼(goHome)·상단 ← 부서(homeFromPortal) */
    {
      const w = makeNavWin((x) => { x.__gateMode = 'hub'; });
      w.NAV.push('portal'); w.NAV.push('teacher'); setSub(w, { church_tchr_tab_v2: 'att', church_tchr_fell_div: 'elem' }); w.NAV.pushSub('teacher');
      w.NAV.goHome(); await tick(150);
      ok('1225-210 (3-1) 세부 화면에서 우하단 홈 버튼 → portal 로 (서브탭 칸까지 한 번에 되돌아감)', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.location.hash === '#portal' && w.history.state.tab === 'portal', { tab: w.sessionStorage.getItem('church_hub_tab'), hash: w.location.hash, st: w.history.state });
      w.NAV.homeFromPortal(); await tick(80);
      const tip = w.document.getElementById('chExitTip');
      ok('1225-210 (3-2) portal 의 「← 부서」(homeFromPortal) → home + 종료 안내', w.sessionStorage.getItem('church_hub_tab') === 'home' && w.history.state.ch === 'base' && w.location.hash === '#home' && !!tip, { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state });
    }

    /* 21-4) 연속 중복 방지 */
    {
      const w = makeNavWin((x) => { x.__gateMode = 'hub'; });
      w.NAV.push('portal'); setSub(w, { church_div: 'elem', church_stu_tab: 'att' });
      w.NAV.push('student');
      const len1 = w.history.length;
      w.NAV.pushSub('student'); w.NAV.pushSub('student');
      ok('1225-210 (4-1) 같은 탭 + 같은 sub 상태는 중복으로 쌓지 않는다', w.history.length === len1, { len: w.history.length, len1 });
      setSub(w, { church_stu_tab: 'tal' }); w.NAV.pushSub('student');
      ok('1225-210 (4-2) 서브 상태가 바뀌면 한 칸 쌓인다', w.history.length === len1 + 1 && w.history.state.sub.church_stu_tab === 'tal', { len: w.history.length, st: w.history.state });
    }

    /* 21-5) 새로고침: 칸을 다시 쌓지 않고 state.sub·depth 유지, 뒤로가기로 서브 상태 복원 */
    {
      const w = makeNavWin((x) => {
        x.__gateMode = 'hub';
        x.history.replaceState({ ch: 'base' }, '', '/#home');
        x.history.pushState({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#portal');
        x.history.pushState({ ch: 1, tab: 'student', depth: 1, sub: { church_div: 'elem', church_stu_tab: 'att' }, scroll: { y: 10, ly: 20 } }, '', '/#student?church_div=elem&church_stu_tab=att');
        x.history.pushState({ ch: 1, tab: 'student', depth: 2, sub: { church_div: 'elem', church_stu_tab: 'tal' }, scroll: { y: 30, ly: 40 } }, '', '/#student?church_div=elem&church_stu_tab=tal');
        x.sessionStorage.setItem('church_hub_tab', 'student');
        x.sessionStorage.setItem('church_div', 'elem'); x.sessionStorage.setItem('church_stu_tab', 'tal');
      });
      ok('1225-210 (5-1) 새로고침: 길이 4 그대로 · student·depth 2·sub(tal)·해시 유지', w.history.length === 4 && w.history.state.tab === 'student' && w.history.state.depth === 2 && w.history.state.sub && w.history.state.sub.church_stu_tab === 'tal' && w.location.hash.indexOf('church_stu_tab=tal') >= 0, { len: w.history.length, st: w.history.state, hash: w.location.hash });
      w.history.back(); await tick(60);
      ok('1225-210 (5-2) 새로고침 뒤 뒤로가기 → 이전 서브 상태(att) 복원 · hubView 다시 그림', w.history.state.tab === 'student' && w.sessionStorage.getItem('church_stu_tab') === 'att' && w.__views >= 1 && w.__chRestoreSub === false, { st: w.history.state, tab: w.sessionStorage.getItem('church_stu_tab'), views: w.__views });
      w.history.back(); await tick(60);
      ok('1225-210 (5-3) 이어서 뒤로가기 → portal', w.history.state.tab === 'portal' && w.sessionStorage.getItem('church_hub_tab') === 'portal', { st: w.history.state, tab: w.sessionStorage.getItem('church_hub_tab') });
      w.history.back(); await tick(60);
      ok('1225-210 (5-4) 이어서 뒤로가기 → base(home) + 종료 안내', w.history.state.ch === 'base' && w.sessionStorage.getItem('church_hub_tab') === 'home' && !!w.document.getElementById('chExitTip'), { st: w.history.state, tab: w.sessionStorage.getItem('church_hub_tab') });
    }

    /* 21-6) 서브 상태 복원: 교사모임·매뉴얼·회원관리 키 */
    {
      const w = makeNavWin((x) => {
        x.__gateMode = 'hub';
        x.history.replaceState({ ch: 'base' }, '', '/#home');
        x.history.pushState({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#portal');
        x.history.pushState({ ch: 1, tab: 'teacher', depth: 1, sub: { church_tchr_tab_v2: 'fellow', church_tchr_fell_div: 'kinder' }, scroll: { y: 0, ly: 0 } }, '', '/#teacher?church_tchr_fell_div=kinder&church_tchr_tab_v2=fellow');
        x.history.pushState({ ch: 1, tab: 'teacher', depth: 2, sub: { church_tchr_tab_v2: 'att', church_tchr_fell_div: 'elem' }, scroll: { y: 0, ly: 0 } }, '', '/#teacher?church_tchr_fell_div=elem&church_tchr_tab_v2=att');
        x.sessionStorage.setItem('church_hub_tab', 'teacher');
        x.sessionStorage.setItem('church_tchr_tab_v2', 'att'); x.sessionStorage.setItem('church_tchr_fell_div', 'elem');
      });
      w.history.back(); await tick(60);
      ok('1225-210 (6-1) 교사모임 서브 상태(교제록·유치부) 복원', w.sessionStorage.getItem('church_tchr_tab_v2') === 'fellow' && w.sessionStorage.getItem('church_tchr_fell_div') === 'kinder', { t: w.sessionStorage.getItem('church_tchr_tab_v2'), d: w.sessionStorage.getItem('church_tchr_fell_div') });
      w.history.back(); await tick(60);
      w.NAV.push('manual');
      w.history.back(); await tick(60);
      const w2 = makeNavWin((x) => {
        x.__gateMode = 'hub';
        x.history.replaceState({ ch: 'base' }, '', '/#home');
        x.history.pushState({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#portal');
        x.history.pushState({ ch: 1, tab: 'manual', depth: 1, sub: { church_manual_div: 'common', church_manual_cat: 'all' }, scroll: { y: 0, ly: 0 } }, '', '/#manual?church_manual_cat=all&church_manual_div=common');
        x.history.pushState({ ch: 1, tab: 'manual', depth: 2, sub: { church_manual_div: 'kinder', church_manual_cat: 'talent' }, scroll: { y: 0, ly: 0 } }, '', '/#manual?church_manual_cat=talent&church_manual_div=kinder');
        x.sessionStorage.setItem('church_hub_tab', 'manual');
        x.sessionStorage.setItem('church_manual_div', 'kinder'); x.sessionStorage.setItem('church_manual_cat', 'talent');
      });
      w2.history.back(); await tick(60);
      ok('1225-210 (6-2) 매뉴얼 서브 상태(공통·전체) 복원', w2.sessionStorage.getItem('church_manual_div') === 'common' && w2.sessionStorage.getItem('church_manual_cat') === 'all', { d: w2.sessionStorage.getItem('church_manual_div'), c: w2.sessionStorage.getItem('church_manual_cat') });
    }

    /* 21-7) base 칸에 non-home 해시가 붙어 있으면 home 으로 이동 + 종료 안내 (바로 종료 아님) */
    {
      const w = makeNavWin((x) => {
        x.__gateMode = 'hub';
        x.history.replaceState({ ch: 'base' }, '', '/#home');
        x.history.pushState({ ch: 'base' }, '', '/#portal');
        x.history.pushState({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#portal');
        x.sessionStorage.setItem('church_hub_tab', 'portal');
      });
      w.history.back(); await tick(60);
      ok('1225-210 (7-1) base 인데 해시가 #portal → home 으로 이동 + 종료 안내 토스트', w.sessionStorage.getItem('church_hub_tab') === 'home' && w.history.state.ch === 'base' && w.location.hash === '#home' && !!w.document.getElementById('chExitTip'), { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state, hash: w.location.hash });
    }

    /* 21-8) 1225-211: 회계도 다른 세부 탭과 같은 역순 히스토리 —
       진입 #acct 한 칸 · 첫 화면 뒤로가기 1회 = portal(중고등부는 home + 종료 안내) · 내부 전환 역순 복원 · 미저장 확인 유지 */
    {
      const acctSetup = (x, o) => {
        o = o || {};
        x.sessionStorage.setItem('church_program_dept', o.dept || '유초등부');
        x.__acctUnsaved = function () { return !!o.unsaved; };
        x.__acctConfirmCalled = 0;
        x.__acctConfirmLeave = function () { x.__acctConfirmCalled++; return Promise.resolve(o.confirm !== false); };
        x.__acctHistGuard = function () { return !!o.formDirty; };
        x.__acctHistKeyCur = function () { return o.curKey || 'k'; };
        x.__acctHistKeyOf = function (st) { return (st && st.key) || 'other'; };
        x.__acctHistResume = function () { x.__resume = (x.__resume || 0) + 1; return true; };
        x.__acctApplyHistState = function (st) { x.__applied = st; };
        try { x.location.reload = function () { x.__reloaded = (x.__reloaded || 0) + 1; }; } catch (e) {}
        if (o.mhHold) x.__mhHold = true;
        if (o.fresh) return;
        x.history.replaceState({ ch: 'base' }, '', '/#home');
        if (o.dept !== '중고등부') x.history.pushState({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#portal');
        x.history.pushState({ ch: 'acct', fromHub: 1, depth: 1 }, '', '/#acct');
        if (o.deeper) {
          x.history.pushState({ ch: 'acct', depth: 2, key: 'd2', view: 'receipts', ym: '2026-12', cat: null }, '', '/#acct?view=receipts&ym=2026-12');
          x.history.pushState({ ch: 'acct', depth: 3, key: 'd3', view: 'manage', ym: '2026-12', cat: 11 }, '', '/#acct?view=manage&ym=2026-12&cat=11');
        }
      };
      /* chooseProgramDept: 클릭 하나에서 #acct 한 칸만 push + reload */
      {
        const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://church.example/#portal', runScripts: 'outside-only', pretendToBeVisual: true });
        const w = dom.window;
        w.history.replaceState({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#portal');
        const sessSrc = read('session.js');
        const pick = sessSrc.slice(sessSrc.indexOf('window.chooseProgramDept'), sessSrc.indexOf('window.changeProgramDept'));
        w.location.reload = function () { w.__reloaded = (w.__reloaded || 0) + 1; };
        w.acctLeaveGuard = function (f, go) { go(); };
        w.DEPT_SESSION_KEY = 'church_program_dept';
        w.eval(pick);
        const len0 = w.history.length;
        w.chooseProgramDept('유초등부');
        ok('1225-211 (8-1) chooseProgramDept: 클릭 안에서 #acct 한 칸만 push (state ch acct · fromHub 1 · depth 1 · 해시 #acct)', w.history.length === len0 + 1 && w.location.hash === '#acct' && w.history.state && w.history.state.ch === 'acct' && w.history.state.fromHub === 1 && w.history.state.depth === 1 && w.sessionStorage.getItem('church_program_dept') === '유초등부', { len: w.history.length, hash: w.location.hash, st: w.history.state, dept: w.sessionStorage.getItem('church_program_dept') });
      }
      {
        const w = makeNavWin((x) => acctSetup(x));
        ok('1225-211 (8-2) 회계 첫 화면 로드: 칸을 더 얹거나 상태를 바꾸지 않는다 (depth 1 · #acct · 길이 3)', w.history.state && w.history.state.ch === 'acct' && w.history.state.depth === 1 && w.location.hash === '#acct' && w.history.length === 3, { st: w.history.state, len: w.history.length, hash: w.location.hash });
        w.history.back(); await tick(80);
        ok('1225-211 (8-3) 회계 맨 처음 화면에서 뒤로가기 1회 → 곧바로 portal 복귀 (2회 토스트 없음) · 아래 base 칸 유지 · dept 해제', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.sessionStorage.getItem('church_program_dept') === null && w.location.hash === '#portal' && w.history.state && w.history.state.ch === 1 && w.history.state.tab === 'portal' && w.history.state.depth === 0 && !w.document.getElementById('chExitTip'), { tab: w.sessionStorage.getItem('church_hub_tab'), dept: w.sessionStorage.getItem('church_program_dept'), st: w.history.state, hash: w.location.hash, tip: !!w.document.getElementById('chExitTip') });
      }
      {
        const w = makeNavWin((x) => acctSetup(x));
        w.__acctLeave(); await tick(150);
        ok('1225-211 (8-4) 회계 첫 화면에서 ← 메뉴(__acctLeave): 한 칸 되돌아가(go -1) portal 칸을 portal 로 — 아래 base 칸 그대로', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.sessionStorage.getItem('church_program_dept') === null && w.location.hash === '#portal' && w.history.state && w.history.state.tab === 'portal' && w.history.state.depth === 0 && w.history.state.ch === 1, { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state, hash: w.location.hash });
      }
      {
        const w = makeNavWin((x) => acctSetup(x, { deeper: true }));
        w.__acctLeave(); await tick(200);
        ok('1225-211 (8-5) 회계 내부 depth 3 에서 ← 메뉴: 쌓인 세 칸을 실제로 되돌아가(go -3) 한 번에 portal 복귀', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.sessionStorage.getItem('church_program_dept') === null && w.location.hash === '#portal' && w.history.state && w.history.state.tab === 'portal' && w.history.state.depth === 0, { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state, hash: w.location.hash });
      }
      {
        const w = makeNavWin((x) => acctSetup(x, { deeper: true }));
        const len0 = w.history.length;
        w.history.back(); await tick(80);
        ok('1225-211 (8-6) 회계 내부 뒤로가기: depth 3 → depth 2 칸의 화면 상태로 __acctApplyHistState 복원 · pushState 없음(길이 그대로)', w.__applied && w.__applied.key === 'd2' && w.__applied.view === 'receipts' && w.history.length === len0 && w.sessionStorage.getItem('church_program_dept') === '유초등부', { applied: w.__applied && w.__applied.key, len: w.history.length, len0: len0 });
        w.history.back(); await tick(80);
        ok('1225-211 (8-7) 이어서 뒤로가기 → depth 1(회계 첫 화면) 칸 복원 · 아직 회계 유지', w.__applied && w.__applied.ch === 'acct' && w.__applied.depth === 1 && w.sessionStorage.getItem('church_program_dept') === '유초등부' && w.sessionStorage.getItem('church_hub_tab') === null, { applied: w.__applied, tab: w.sessionStorage.getItem('church_hub_tab') });
        w.history.back(); await tick(80);
        ok('1225-211 (8-8) 회계 첫 화면에서 한 번 더 뒤로가기 → portal (1회 즉시) · 해시 #portal', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.sessionStorage.getItem('church_program_dept') === null && w.location.hash === '#portal' && w.history.state && w.history.state.tab === 'portal', { tab: w.sessionStorage.getItem('church_hub_tab'), hash: w.location.hash, st: w.history.state });
      }
      {
        /* 미저장 변경: 확인 취소 → 방금 보던 칸(__acctHistResume) 유지, 확인 → portal */
        const w = makeNavWin((x) => acctSetup(x, { unsaved: true, confirm: false }));
        w.history.back(); await tick(100);
        ok('1225-211 (8-9) 미저장 변경이 있고 확인을 취소하면 회계에 머문다(__acctHistResume 으로 현재 칸 유지 · reload 없음)', w.__acctConfirmCalled === 1 && w.__resume === 1 && w.sessionStorage.getItem('church_program_dept') === '유초등부' && w.sessionStorage.getItem('church_hub_tab') === null && !w.__reloaded, { c: w.__acctConfirmCalled, resume: w.__resume, tab: w.sessionStorage.getItem('church_hub_tab'), dept: w.sessionStorage.getItem('church_program_dept') });
      }
      {
        const w = makeNavWin((x) => acctSetup(x, { unsaved: true, confirm: true }));
        w.history.back(); await tick(120);
        ok('1225-211 (8-10) 미저장 변경이 있어도 확인을 누르면 portal 로 나간다', w.__acctConfirmCalled === 1 && w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.sessionStorage.getItem('church_program_dept') === null, { c: w.__acctConfirmCalled, tab: w.sessionStorage.getItem('church_hub_tab') });
      }
      {
        const w = makeNavWin((x) => acctSetup(x, { deeper: true, formDirty: true, confirm: false }));
        w.history.back(); await tick(100);
        ok('1225-211 (8-11) 작성 중인 폼이 있는 상태에서 내부 뒤로가기 → 확인 취소 시 현재 칸(__acctHistResume) 유지 · 복원 안 함', w.__acctConfirmCalled === 1 && w.__resume === 1 && !w.__applied, { c: w.__acctConfirmCalled, resume: w.__resume, applied: !!w.__applied });
      }
      {
        const w = makeNavWin((x) => acctSetup(x, { deeper: true, formDirty: true, confirm: true }));
        w.history.back(); await tick(120);
        ok('1225-211 (8-12) 작성 중인 폼이 있어도 확인을 누르면 그 칸으로 복원된다', w.__acctConfirmCalled === 1 && w.__applied && w.__applied.key === 'd2' && !w.__resume, { c: w.__acctConfirmCalled, applied: w.__applied && w.__applied.key });
      }
      {
        const w = makeNavWin((x) => acctSetup(x));
        w.NAV.goHome(); await tick(150);
        ok('1225-211 (8-13) 회계에서 우하단 홈 버튼 → 확인 후 한 번에 portal로', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.sessionStorage.getItem('church_program_dept') === null && w.location.hash === '#portal', { tab: w.sessionStorage.getItem('church_hub_tab'), hash: w.location.hash });
      }
      {
        const w = makeNavWin((x) => acctSetup(x, { mhHold: true }));
        w.history.back(); await tick(80);
        ok('1225-211 (8-14) 팝업(MH.holding)이 떠 있으면 뒤로가기는 팝업 닫기에 맡기고 회계 화면·상태를 유지한다', !w.document.getElementById('chExitTip') && w.sessionStorage.getItem('church_program_dept') === '유초등부' && w.sessionStorage.getItem('church_hub_tab') === null && !w.__applied && !w.__reloaded, w.history.state);
      }
      {
        /* 아래 칸 없이 처음 열린 회계: 이 칸을 acct(bottom·depth 1)로만 표시하고 위에 얹지 않는다 */
        const w = makeNavWin((x) => acctSetup(x, { fresh: true }));
        ok('1225-211 (8-15) 아래 칸 없이 처음 열린 회계: acct(bottom·depth 1)로 표시하고 위에 얹지 않는다 (해시 #acct)', w.history.state && w.history.state.ch === 'acct' && w.history.state.bottom === 1 && w.history.state.depth === 1 && w.history.length === 1 && w.location.hash === '#acct', { st: w.history.state, len: w.history.length, hash: w.location.hash });
        w.__acctLeave(); await tick(100);
        ok('1225-211 (8-16) 바닥 칸에서 ← 메뉴: 되돌아갈 칸이 없으니 그 자리에서 portal 로 나간다(앱 이탈 방지)', w.sessionStorage.getItem('church_hub_tab') === 'portal' && w.sessionStorage.getItem('church_program_dept') === null, { tab: w.sessionStorage.getItem('church_hub_tab'), dept: w.sessionStorage.getItem('church_program_dept') });
      }
      {
        /* 중고등부: 아래 base(home) 칸 → 뒤로가기 1회로 home 복귀 + 종료 안내 토스트(1회차는 종료 아님) */
        const w = makeNavWin((x) => acctSetup(x, { dept: '중고등부' }));
        w.history.back(); await tick(100);
        const stH = w.history.state;
        ok('1225-211 (8-17) 중고등부 회계 첫 화면에서 뒤로가기 1회 → base(home·fromAcct) 로 복귀 · dept 해제', w.sessionStorage.getItem('church_hub_tab') === 'home' && w.sessionStorage.getItem('church_program_dept') === null && w.location.hash === '#home' && stH && stH.ch === 'base' && stH.tab === 'home' && stH.fromAcct === 1, { tab: w.sessionStorage.getItem('church_hub_tab'), st: stH, hash: w.location.hash });
        const w2 = makeNavWin((x) => {
          x.__gateMode = 'hub';
          x.sessionStorage.setItem('church_hub_tab', 'home');
          x.history.replaceState({ ch: 'base', tab: 'home', fromAcct: 1 }, '', '/#home');
        });
        const tip = w2.document.getElementById('chExitTip');
        ok('1225-211 (8-18) 되돌아온 home: 종료 안내 토스트가 떠서 한 번 더 눌러야 종료된다', w2.sessionStorage.getItem('church_hub_tab') === 'home' && w2.history.state.ch === 'base' && !!tip && tip.textContent === '뒤로가기를 한 번 더 누르면 종료됩니다', { st: w2.history.state, tip: tip && tip.textContent });
      }
    }
  }


  /* --- 22) 1225-208: 서비스워커 즉시 업데이트 + 우하단 빠른 이동 버튼(메인 탭 숨김·축소) --- */
  {
    const html = read('index.html'), sw = read('sw.js'), push = read('push.js'), hcss = read('hub.css'), navSrc = read('nav.js'), stSrc = read('scrolltop.js');
    ok('1225-208 (1-1) index.html: sw.js 등록에 updateViaCache none', /register\("sw\.js",\s*\{\s*updateViaCache:\s*"none"\s*\}\)/.test(html), null);
    ok('1225-208 (1-2) push.js: sw.js 등록에도 updateViaCache none', /register\('sw\.js',\s*\{\s*updateViaCache:\s*'none'\s*\}\)/.test(push), null);
    ok('1225-208 (1-3) index.html: 기존 controller 가 있을 때만 controllerchange 1회 자동 새로고침 가드', /hadController\s*=\s*!!sw\.controller/.test(html) && /addEventListener\("controllerchange"/.test(html) && /if \(!hadController \|\| reloaded\) return;/.test(html) && /church_sw_reloaded_at/.test(html) && /location\.reload\(\)/.test(html), null);
    ok('1225-208 (1-4) index.html: 백그라운드에서 돌아오면(visibilitychange) reg.update()', /visibilitychange/.test(html) && /reg\.update\(\)/.test(html), null);
    ok('1225-212 (1-5) sw.js: VERSION 1225-212 + index.html ?v= 전부 1225-212 (208→…→211→212 승계)', /var VERSION = "1225-212"/.test(sw) && /\?v=1225-212/.test(html) && !/\?v=1225-211/.test(html) && !/\?v=1225-210/.test(html), null);
    ok('1225-208 (1-6) sw.js: isPage 요청은 fetch(r, { cache: "no-store" })로 항상 최신 HTML', /if \(isPage\) \{[\s\S]*?fetch\(r, \{ cache: "no-store" \}\)/.test(sw), null);
    ok('1225-208 (1-7) sw.js: install 프리캐시 ?v= JS/CSS 도 no-store', /new Request\(url, \{ cache: "no-store" \}\)/.test(sw), null);
    ok('1225-208 (1-8) sw.js: push·notificationclick 핸들러는 그대로 남아 있음', /addEventListener\("push"/.test(sw) && /addEventListener\("notificationclick"/.test(sw) && /showNotification/.test(sw), null);

    /* 인라인 등록 스크립트를 가짜 serviceWorker 로 실행해 동작까지 확인 */
    {
      const m = html.match(/<script>(\(function \(\) \{\s*var sw = navigator\.serviceWorker;[\s\S]*?)<\/script>/);
      ok('1225-208 (1-9) index.html 안에 서비스워커 등록 인라인 스크립트가 있다', !!m && m[1].indexOf('})();') >= 0, null);
      const run = (hadCtrl, storage) => {
        const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true });
        const w = dom.window;
        const listeners = {};
        const st = {};
        const fakeStorage = storage || { getItem: (k) => (st[k] === undefined ? null : st[k]), setItem: (k, v) => { st[k] = String(v); }, removeItem: (k) => { delete st[k]; } };
        const fakeLoc = { protocol: 'https:', reload: function () { w.__reloads = (w.__reloads || 0) + 1; } };
        const o = { updateCalls: 0, registered: null };
        const fakeSW = {
          controller: hadCtrl ? {} : null,
          addEventListener: function (t, fn) { listeners[t] = fn; },
          register: function (u, opt) { o.registered = { u: u, opt: opt }; return Promise.resolve({ update: function () { o.updateCalls++; return Promise.resolve(); } }); }
        };
        w.__loc = fakeLoc; w.__nav = { serviceWorker: fakeSW }; w.__st = fakeStorage;
        w.eval('(function (location, navigator, sessionStorage) {' + m[1] + '})(__loc, __nav, __st);');
        return { w, o, listeners };
      };
      const t1 = run(true);
      t1.w.dispatchEvent(new t1.w.Event('load'));
      await tick(20);
      ok('1225-208 (1-10) 로드 시 sw.js 를 updateViaCache none 으로 등록', !!t1.o.registered && t1.o.registered.u === 'sw.js' && t1.o.registered.opt && t1.o.registered.opt.updateViaCache === 'none', t1.o.registered);
      t1.w.document.dispatchEvent(new t1.w.Event('visibilitychange'));
      ok('1225-208 (1-11) 앱으로 돌아오면(visibilitychange visible) reg.update() 호출', t1.o.updateCalls >= 1, t1.o.updateCalls);
      t1.listeners.controllerchange && t1.listeners.controllerchange();
      ok('1225-208 (1-12) 새 SW 활성화(controllerchange) → 1회 자동 새로고침', t1.w.__reloads === 1, t1.w.__reloads);
      t1.listeners.controllerchange && t1.listeners.controllerchange();
      ok('1225-208 (1-13) 같은 페이지에서 두 번은 새로고침하지 않는다', t1.w.__reloads === 1, t1.w.__reloads);
      const t2 = run(false);
      t2.w.dispatchEvent(new t2.w.Event('load'));
      await tick(20);
      t2.listeners.controllerchange && t2.listeners.controllerchange();
      ok('1225-208 (1-14) 첫 설치(기존 controller 없음) 때는 자동 새로고침하지 않는다', !t2.w.__reloads, t2.w.__reloads);
      const st3 = { church_sw_reloaded_at: String(Date.now()) };
      const t3 = run(true, { getItem: (k) => (st3[k] === undefined ? null : st3[k]), setItem: (k, v) => { st3[k] = String(v); } });
      t3.listeners.controllerchange && t3.listeners.controllerchange();
      ok('1225-208 (1-15) 10초 안에 반복된 controllerchange 는 sessionStorage 가드로 다시 새로고침하지 않는다', !t3.w.__reloads, t3.w.__reloads);
    }

    /* 우하단 빠른 이동 버튼: 메인 화면(부서 선택·유초등부 메뉴) 숨김, 세부 탭·회계 표시 + 크기 축소 */
    {
      const fabCss = (hcss.match(/\.ch-fab \{[^}]*\}/) || [''])[0];
      const mW = fabCss.match(/width:\s*(\d+)px/), mH = fabCss.match(/height:\s*(\d+)px/);
      ok('1225-212 (2-1) 빠른 이동 버튼 크기 38 → 42px(간격 6px · 아이콘 18px · 홈 21px)', !!mW && !!mH && Number(mW[1]) === 42 && Number(mH[1]) === 42 && /gap: 6px/.test(hcss) && /font-size: 18px/.test(fabCss) && /\.ch-fab-home \{[^}]*font-size: 21px/.test(hcss), fabCss.slice(0, 140));

      const makeFabWin = (setup) => {
        const dom = new JSDOM('<!doctype html><html><body><div id="authGate" style="display:none"></div><div id="deptLauncher" style="display:block"></div><div id="chFabStack" class="ch-fab-stack"><button id="toTopBtn" class="ch-fab">↑</button><button id="toBottomBtn" class="ch-fab">↓</button><button id="homeBtn" class="ch-fab ch-fab-home">⌂</button></div></body></html>', { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true });
        const w = dom.window;
        w.setInterval = () => 0;
        w.scrollTo = function () {};
        w.NAV = { goHome: function () { w.__home = (w.__home || 0) + 1; } };
        if (setup) setup(w);
        w.eval(stSrc);
        return w;
      };
      const hidden = (w) => w.document.getElementById('chFabStack').classList.contains('ch-fab-hide');
      const w1 = makeFabWin((x) => { x.__gateMode = 'hub'; x.sessionStorage.setItem('church_hub_tab', 'home'); });
      ok('1225-208 (2-2) 부서 선택(home)에서는 숨김', hidden(w1), w1.document.getElementById('chFabStack').className);
      const w2 = makeFabWin((x) => { x.__gateMode = 'hub'; x.sessionStorage.setItem('church_hub_tab', 'portal'); });
      ok('1225-208 (2-3) 유초등부 메인 메뉴(portal)에서는 숨김', hidden(w2), w2.document.getElementById('chFabStack').className);
      const w3 = makeFabWin((x) => { x.__gateMode = 'hub'; x.sessionStorage.setItem('church_hub_tab', 'sunday'); });
      ok('1225-208 (2-4) 세부 탭(sunday)에서는 표시', !hidden(w3), w3.document.getElementById('chFabStack').className);
      let detailOk = true, showDetail = '';
      ['event', 'student', 'teacher', 'manual', 'members'].forEach((t) => {
        const ww = makeFabWin((x) => { x.__gateMode = 'hub'; x.sessionStorage.setItem('church_hub_tab', t); });
        if (hidden(ww)) { detailOk = false; showDetail = t; }
      });
      ok('1225-208 (2-4b) 행사·학생·교사·매뉴얼·회원관리 세부 탭에서도 모두 표시', detailOk, showDetail);
      w2.sessionStorage.setItem('church_hub_tab', 'sunday');
      w2.document.body.click(); await tick(20);
      ok('1225-208 (2-5) 메인 메뉴에서 세부 탭으로 들어가면 표시', !hidden(w2), w2.document.getElementById('chFabStack').className);
      w2.sessionStorage.setItem('church_hub_tab', 'portal');
      w2.document.body.click(); await tick(20);
      ok('1225-208 (2-6) 세부 탭에서 메인 메뉴로 돌아가면 다시 숨김', hidden(w2), w2.document.getElementById('chFabStack').className);
      const w4 = makeFabWin();
      ok('1225-208 (2-7) 회계 화면(__gateMode 없음)에서는 표시', !hidden(w4), w4.document.getElementById('chFabStack').className);
      const w6 = makeFabWin((x) => { x.__gateMode = 'hub'; x.sessionStorage.setItem('church_hub_tab', 'sunday'); const md = x.document.createElement('div'); md.className = 'ch-modal-ov'; md.style.display = 'block'; x.document.body.appendChild(md); });
      ok('1225-208 (2-8) 세부 탭이라도 팝업이 열려 있으면 숨김', hidden(w6), w6.document.getElementById('chFabStack').className);
      w3.document.getElementById('homeBtn').click();
      ok('1225-208 (2-9) 홈 버튼은 NAV.goHome 호출', w3.__home === 1, w3.__home);

      /* 1225-211: 회계 뒤로가기 1회 토스트는 없어졌고, 종료 안내 토스트(home)는 빠른 이동 버튼이 보이는 화면에서 그 위로 올라간다 */
      const dom = new JSDOM('<!doctype html><html><body><div id="authGate"></div><div id="deptLauncher"></div><div id="chFabStack" class="ch-fab-stack"></div></body></html>', { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true });
      const w5 = dom.window;
      w5.scrollTo = function () {};
      w5.__gateMode = 'hub';
      w5.CH = { hubView: function () {} };
      w5.MH = { holding: function () { return false; } };
      w5.history.replaceState({ ch: 'base' }, '', '/#home');
      w5.history.pushState({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#portal');
      w5.sessionStorage.setItem('church_hub_tab', 'portal');
      w5.eval(navSrc);
      w5.history.back(); await tick(60);
      const tip = w5.document.getElementById('chExitTip');
      ok('1225-212 (2-10) 종료 안내 토스트는 빠른 이동 버튼(3×42px+간격) 위로 올라간다(bottom 166px)', !!tip && /166px/.test(tip.style.bottom), tip && tip.style.bottom);
    }
  }

  /* --- 23) 1225-210·211: 서브탭 히스토리·portal→home·회계 역순 히스토리·leaveAcct 보존 소스 확인 --- */
  {
    const nav = read('nav.js'), sess = read('session.js'), pbar = read('portal-bar.js'), html = read('index.html'), sw = read('sw.js');
    const stud = read('students.js'), teach = read('teachers.js'), mods = read('modules.js'), man = read('manual.js'), hub = read('hub.js');
    const popIdx = nav.lastIndexOf("addEventListener('popstate'");
    ok('1225-212 (0-1) index.html·sw.js 버전 1225-212', /var VERSION = "1225-212"/.test(sw) && /\?v=1225-212/.test(html) && !/\?v=1225-211/.test(html), null);
    ok('1225-210 (0-2) nav.js: 로드 때 방문 스택을 히스토리로 다시 까는 pushState 루프가 없다', !/for \(var vi = 0; vi < vs\.length/.test(nav) && !/history\.pushState\(\{ ch: 1, tab: vs\[vi\]/.test(nav), null);
    ok('1225-210 (0-3) nav.js: 해시에 탭과 서브 상태를 함께 쓴다(HUB_SUB_KEYS · hashUrl(tab, sub) · pushSub)', /HUB_SUB_KEYS/.test(nav) && /function hashUrl\(tab, sub\)/.test(nav) && /pushSub: function \(tab\)/.test(nav) && /encodeURIComponent\(ks\[i\]\)/.test(nav), null);
    ok('1225-211 (0-4) nav.js: #acct-guard·ensureGuard·acctArmed 2회 토스트 로직이 완전히 제거됐다', !/#acct-guard/.test(nav) && !/ensureGuard/.test(nav) && !/acctArmed/.test(nav) && !/acctGuard/.test(nav) && !/뒤로가기를 한 번 더 누르면 유초등부 메뉴로/.test(nav), null);
    ok('1225-210 (0-5) nav.js: 회계 popstate 처리 안에서는 pushState 를 하지 않는다(Android Chrome 건너뛰기 방지)', popIdx > 0 && nav.slice(popIdx).indexOf('history.pushState') < 0, popIdx);
    ok('1225-211 (0-6) session.js chooseProgramDept: 클릭 안에서 #acct 한 칸만 pushState({ch:acct, fromHub:1, depth:1}) + reload', /pushState\(\{ ch: 'acct', fromHub: 1, depth: 1 \}, '', location\.pathname \+ '#acct'\)/.test(sess) && /location\.reload\(\)/.test(sess) && !/acctGuard|acct-guard/.test(sess), null);
    ok('1225-210 (0-7) nav.js: portal 에서 뒤로가기 → 무조건 home(base)·종료 안내(이전 세부 탭으로 안 감)', /cur === 'portal' && !\(s && s\.ch === 'base'\)/.test(nav) && /safeReplace\(\{ ch: 'base' \}, hashUrl\('home'\)\)/.test(nav) && /onBaseBack\(\)/.test(nav), null);
    ok('1225-211 (0-8) nav.js leaveAcct: depth 만큼 history.go(-steps) 로 되돌아가 portal 칸·base 칸을 보존한다', /var steps = s\.ch === 'acct' \? depth : 0/.test(nav) && /history\.go\(-steps\)/.test(nav) && /safeReplace\(\{ ch: 1, tab: 'portal', depth: 0, fromAcct: 1 \}, hashUrl\('portal'\)\)/.test(nav) && /safeReplace\(\{ ch: 'base', tab: 'home', fromAcct: 1 \}, hashUrl\('home'\)\)/.test(nav) && /__acctApplyHistState/.test(nav) && /__acctHistResume/.test(nav) && /__acctHistGuard/.test(nav), null);
    ok('1225-210 (0-9) students.js: 상·하위 서브탭 전환(setTab)과 modules.js 부서 전환이 NAV.pushSub 로 히스토리에 쌓인다', /window\.NAV\.pushSub\('student'\)/.test(stud) && /window\.NAV\.pushSub\(key\)/.test(mods) && /__chRestoreSub/.test(mods), null);
    ok('1225-210 (0-10) teachers.js·manual.js·hub.js: 교사모임 서브탭·매뉴얼 부서/분류·회원 관리 탭도 NAV.pushSub 로 쌓인다', /window\.NAV\.pushSub\('teacher'\)/.test(teach) && /window\.NAV\.pushSub\('manual'\)/.test(man) && /window\.NAV\.pushSub\('members'\)/.test(hub) && /church_manual_div/.test(man) && /church_manual_cat/.test(man), null);
    ok('1225-210 (0-11) hub.js: 세부 화면 「← 메뉴」는 NAV.toPortal · portal 의 「← 부서」는 NAV.homeFromPortal — portal 을 새로 push 하지 않는다', /window\.NAV\.toPortal\(\)/.test(hub) && /window\.NAV\.homeFromPortal\(\)/.test(hub) && !/go\(tab === 'portal' \? 'home' : 'portal'\)/.test(hub), null);
    ok('1225-210 (0-12) nav.js: popstate 에서 state.sub 를 sessionStorage 로 되돌린 뒤 hubView(서브 복원 플래그) 로 다시 그린다', /applySub\(tab, sub\); hubViewRestoringSub\(\);/.test(nav) && /window\.__chRestoreSub = true/.test(nav) && /function applySub\(tab, sub\)/.test(nav), null);
    ok('1225-210 (0-13) portal-bar.js ← 메뉴: __acctLeave 로 한 번에 나간다', /window\.__acctLeave/.test(pbar), null);
    ok('1225-210 (0-14) modal-history.js 것은 그대로: MH popstate 가 먼저(파일 순서) 가로채고 nav 는 holding() 이면 아무것도 안 한다', html.indexOf('modal-history.js') > 0 && html.indexOf('modal-history.js') < html.indexOf('nav.js') && /if \(window\.MH && window\.MH\.holding\(\)\) return;/.test(nav), null);
  }


  /* --- 24) 1225-211: 회계 내부 역순 히스토리(accounting.js) --- */
  {
    const makeAcctHistDom = (seed) => {
      const w = new JSDOM(read('index.html'), { url: 'https://church.example/#acct', runScripts: 'outside-only', pretendToBeVisual: true }).window;
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.scrollTo = function () {};
      w.EventSource = function () { return { addEventListener() {}, close() {} }; };
      w.print = function () {};
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      w.DEPT = '유초등부';
      w.DB_SUFFIX = '';
      w.CUR_USER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', mid: 'edit' } };
      w.permOf = (u, d) => { if (!u) return 'none'; const admin = u.role === 'owner' || u.role === 'admin' || u.role === 'subadmin'; if (admin && u.permAdmin !== true) return 'edit'; return (u.perms || {})[d === '중고등부' ? 'mid' : 'elem'] === 'edit' ? 'edit' : 'view'; };
      w.PHOTO_PLACEHOLDER_SRC = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
      w.sha256 = (s) => { let h = 0; const t = String(s); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
      w.toasts = [];
      w.CHDialog = { confirm: () => Promise.resolve(true), alert: () => Promise.resolve(), prompt: (m, d) => Promise.resolve(d), choice: (m, o) => Promise.resolve(o && o[0] ? o[0].value : null) };
      try { w.localStorage.clear(); } catch (e) {}
      w.history.replaceState({ ch: 'base' }, '', '/#home');
      w.history.pushState({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#portal');
      w.history.pushState({ ch: 'acct', fromHub: 1, depth: 1 }, '', '/#acct');
      if (seed) seed(w);
      const src = read('accounting.js');
      const cut = src.indexOf('\nloadFromLocalStorage();\n');
      const exporter = `
;window.__acctHist = {
  get state(){ return state; }, set state(v){ state = v; },
  get restoring(){ return acctHistRestoring; },
  get boot(){ return acctHistBoot; },
  applyEntryDefaults, resetAcctFormBaseline, hasUnsavedFormInput, acctHistSnapCur, acctHistKey
};`;
      w.eval(src.slice(0, cut) + exporter);
      w.showToast = function (m) { w.toasts.push(String(m)); };
      w.saveToFirebase = function () {};
      const st = w.__acctHist.state;
      st.selectedYearMonth = '2026-12';
      st.selectedDept = '유초등부';
      st.activeView = 'manage';
      st.categories = [
        { id: 11, yearMonth: '2026-12', name: '간식비', budget: 100000, support: 0, reserve: 0 },
        { id: 12, yearMonth: '2026-12', name: '교재비', budget: 50000, support: 10000, reserve: 0 }
      ];
      st.expenses = [
        { id: 101, categoryId: 11, desc: '과자', amount: 12000, date: '2026-12-20', buyer: '김로운', status: 'pending', receiptImgs: [], receiptImg: '' }
      ];
      return w;
    };
    {
      const w = makeAcctHistDom();
      const H = w.__acctHist;
      const len0 = w.history.length;
      w.switchView('voucher'); await tick(10);
      ok('1225-211 (H-1) 지출결의서 탭 전환 → depth 2 push · 해시 #acct?view=voucher&ym=2026-12 · state.view=voucher', w.history.length === len0 + 1 && w.history.state.ch === 'acct' && w.history.state.depth === 2 && w.history.state.view === 'voucher' && w.location.hash === '#acct?view=voucher&ym=2026-12', { len: w.history.length, st: w.history.state, hash: w.location.hash });
      w.switchView('preview'); await tick(10);
      ok('1225-211 (H-2) 결산보고서 탭 → depth 3 · view=preview', w.history.state.depth === 3 && w.history.state.view === 'preview' && w.location.hash === '#acct?view=preview&ym=2026-12', w.history.state);
      w.switchView('manage'); await tick(10);
      ok('1225-211 (H-3) 지출 관리 탭 → depth 4 · view=manage', w.history.state.depth === 4 && w.history.state.view === 'manage' && w.location.hash === '#acct?view=manage&ym=2026-12', w.history.state);
      w.toggleAccordion(11); await tick(10);
      ok('1225-211 (H-4) 아코디언 펼침 → depth 5 · open=[11] · 해시 ...&open=11', w.history.state.depth === 5 && Array.isArray(w.history.state.open) && w.history.state.open.join(',') === '11' && w.location.hash === '#acct?view=manage&ym=2026-12&open=11', { st: w.history.state, hash: w.location.hash });
      await w.openDetailView(11); await tick(20);
      ok('1225-211 (H-5) 큰 항목 → 세부 지출 화면 → depth 6 · cat=11 · 해시 ...&cat=11 · 세부 화면 표시', w.history.state.depth === 6 && w.history.state.cat === 11 && w.location.hash === '#acct?view=manage&ym=2026-12&cat=11' && H.state.currentSubCategoryId === 11 && w.document.getElementById('viewDetailInputArea').style.display === 'block', { st: w.history.state, hash: w.location.hash });
      await w.backToMainManage(); await tick(20);
      ok('1225-211 (H-6) 항목 목록으로 돌아가기 → depth 7 · cat 없음 · open=[11] · 목록 표시', w.history.state.depth === 7 && w.history.state.cat == null && w.location.hash === '#acct?view=manage&ym=2026-12&open=11' && w.document.getElementById('viewManageArea').style.display === 'block' && w.document.getElementById('viewDetailInputArea').style.display === 'none', { st: w.history.state, hash: w.location.hash });
      const lenA = w.history.length;
      w.switchView('manage'); await tick(10);
      ok('1225-211 (H-7) 같은 상태 전환은 중복으로 쌓지 않는다(길이 그대로)', w.history.length === lenA, { len: w.history.length, lenA });

      const backApply = async () => {
        w.history.back(); await tick(40);
        const s = w.history.state; const len = w.history.length;
        w.__acctApplyHistState(s); await tick(10);
        return { s, len };
      };
      const r1 = await backApply();
      ok('1225-211 (H-8) popstate 복원 1: 세부 지출(cat 11) 칸 복원 · pushState 없음(길이 그대로) · acctHistRestoring 해제', r1.s.depth === 6 && H.state.currentSubCategoryId === 11 && H.state.activeView === 'manage' && w.document.getElementById('viewDetailInputArea').style.display === 'block' && r1.len === lenA && H.restoring === false, { s: r1.s, len: r1.len, lenA: lenA, cat: H.state.currentSubCategoryId });
      const r2 = await backApply();
      ok('1225-211 (H-9) 복원 2: 항목 목록(아코디언 open 11) 칸 복원', r2.s.depth === 5 && H.state.currentSubCategoryId === null && H.state.openCategoryIds.join(',') === '11' && w.document.getElementById('viewManageArea').style.display === 'block' && r2.len === lenA, { s: r2.s, open: H.state.openCategoryIds });
      const r3 = await backApply();
      ok('1225-211 (H-10) 복원 3: 아코디언 닫힌 지출 관리 칸 복원(open 없음)', r3.s.depth === 4 && H.state.openCategoryIds.length === 0 && H.state.activeView === 'manage', { s: r3.s, open: H.state.openCategoryIds });
      const r4 = await backApply();
      ok('1225-211 (H-11) 복원 4: 결산보고서(preview) 화면 복원', r4.s.depth === 3 && H.state.activeView === 'preview' && w.document.getElementById('viewReportPreview').style.display === 'block' && w.document.getElementById('viewManageArea').style.display === 'none', { s: r4.s, v: H.state.activeView });
      const r5 = await backApply();
      ok('1225-211 (H-12) 복원 5: 지출결의서(voucher) 화면 복원', r5.s.depth === 2 && H.state.activeView === 'voucher' && w.document.getElementById('viewVoucherPreview').style.display === 'block', { s: r5.s, v: H.state.activeView });
      const r6 = await backApply();
      ok('1225-211 (H-13) 복원 6: 회계 첫 화면(depth 1) 복원 — 지출 관리·이번 달·항목 목록', r6.s.ch === 'acct' && r6.s.depth === 1 && H.state.activeView === 'manage' && H.state.currentSubCategoryId === null && w.document.getElementById('viewManageArea').style.display === 'block' && r6.len === lenA, { s: r6.s, v: H.state.activeView, len: r6.len });
    }
    /* 작성 중 폼 판정 · 모달(mh) 칸 위에서는 push 하지 않음 */
    {
      const w = makeAcctHistDom();
      const H = w.__acctHist;
      w.document.getElementById('subExpDesc').value = '작성중';
      H.resetAcctFormBaseline();
      w.document.getElementById('subExpDesc').value = '작성중2';
      ok('1225-211 (H-14) 작성 중인 폼(기준값과 달라짐)이면 hasUnsavedFormInput true — 뒤로가기 전 앱 팝업 확인 대상', H.hasUnsavedFormInput() === true, null);
      H.resetAcctFormBaseline();
      ok('1225-211 (H-15) 저장·취소로 기준값을 다시 잡으면 hasUnsavedFormInput false', H.hasUnsavedFormInput() === false, null);
      const lenA = w.history.length;
      w.history.pushState({ mh: 1 }, '', '');
      w.switchView('preview'); await tick(10);
      ok('1225-211 (H-16) 팝업(mh) 칸 위에서 화면이 바뀌어도 회계 히스토리를 push 하지 않는다', w.history.length === lenA + 1 && w.history.state.mh === 1, { len: w.history.length, lenA: lenA, st: w.history.state });
    }
    /* 새로고침으로 돌아온 칸(해시·state 에 view·ym·cat) 복원 */
    {
      const w = makeAcctHistDom((x) => {
        x.history.pushState({ ch: 'acct', depth: 2, view: 'receipts', ym: '2026-11', cat: null }, '', '/#acct?view=receipts&ym=2026-11');
      });
      const H = w.__acctHist;
      ok('1225-211 (H-17) 해시·state 에 view·ym 이 있는 칸이면 acctHistBoot 로 잡는다', !!H.boot && H.boot.view === 'receipts' && H.boot.ym === '2026-11', H.boot);
      H.applyEntryDefaults(); await tick(10);
      ok('1225-211 (H-18) applyEntryDefaults 가 복원 칸 화면 상태(view receipts · ym 2026-11)를 적용한다', H.state.activeView === 'receipts' && H.state.selectedYearMonth === '2026-11', { v: H.state.activeView, ym: H.state.selectedYearMonth });
    }
    {
      const w = makeAcctHistDom((x) => {
        x.history.pushState({ ch: 'acct', depth: 2, view: 'manage', ym: '2026-12', cat: 11 }, '', '/#acct?view=manage&ym=2026-12&cat=11');
      });
      const H = w.__acctHist;
      w.__acctApplyHistState(H.boot); await tick(15);
      ok('1225-211 (H-19) 세부 지출 칸 새로고침 복원: 세부 화면 표시 · 항목 제목 · 목록 숨김', H.state.currentSubCategoryId === 11 && w.document.getElementById('viewDetailInputArea').style.display === 'block' && w.document.getElementById('viewManageArea').style.display === 'none' && (w.document.getElementById('detailViewNavTitle').innerText || '').indexOf('간식비') >= 0, { cat: H.state.currentSubCategoryId, d: w.document.getElementById('viewDetailInputArea').style.display });
    }
    {
      /* 첫 진입(#acct, view 없음)은 이번 달 지출 관리부터 — 기존 규칙 유지 */
      const w = makeAcctHistDom();
      const H = w.__acctHist;
      ok('1225-211 (H-20) 허브에서 새로 들어온 첫 칸(#acct · view 없음)은 boot 스냅샷 없음 → 이번 달 지출 관리 기본값', H.boot === null, H.boot);
      H.state.activeView = 'receipts'; H.state.selectedYearMonth = '2026-11'; H.state.currentSubCategoryId = 11;
      H.applyEntryDefaults();
      ok('1225-211 (H-21) applyEntryDefaults: 화면을 이번 달 지출 관리로 되돌린다', H.state.activeView === 'manage' && H.state.currentSubCategoryId === null && H.state.selectedYearMonth === String(new Date().getFullYear()) + '-' + String(new Date().getMonth() + 1).padStart(2, '0'), { v: H.state.activeView, ym: H.state.selectedYearMonth });
    }

    /* --- 1225-212: 회계 상단 4개 탭 좌우 스와이프 전환 --- */
    {
      const tEv = (w, el, type, x, y) => {
        const ev = new w.Event(type, { bubbles: true, cancelable: true });
        if (type === 'touchstart') ev.touches = [{ clientX: x, clientY: y }];
        if (type === 'touchend') ev.changedTouches = [{ clientX: x, clientY: y }];
        if (type === 'touchcancel') ev.touches = [];
        el.dispatchEvent(ev);
      };
      const swipe = (w, el, x1, y1, x2, y2) => { tEv(w, el, 'touchstart', x1, y1); tEv(w, el, 'touchend', x2, y2); };

      /* S-1~5) 왼쪽 스와이프 = 다음 탭(manage → voucher → preview → receipts) · 끝에서는 안 넘김 · 두 방향 */
      const w = makeAcctHistDom();
      const H = w.__acctHist, D = w.document;
      const active = (t) => D.getElementById(t).classList.contains('active');
      const len0 = w.history.length;
      swipe(w, D.getElementById('viewManageArea'), 300, 520, 180, 526); await tick(20);
      ok('1225-212 (S-1) 지출 관리에서 왼쪽 스와이프(120px) → 지출결의서 탭 전환 · 탭 클릭처럼 switchView 사용', H.state.activeView === 'voucher' && D.getElementById('viewVoucherPreview').style.display === 'block' && D.getElementById('viewManageArea').style.display === 'none' && active('tabBtnVoucher') && !active('tabBtnManage'), { v: H.state.activeView, d: D.getElementById('viewVoucherPreview').style.display });
      ok('1225-212 (S-2) 스와이프 전환이 1225-211 히스토리와 연동: depth 2 · 해시 #acct?view=voucher&ym=2026-12 한 칸', w.history.length === len0 + 1 && w.history.state.ch === 'acct' && w.history.state.depth === 2 && w.history.state.view === 'voucher' && w.location.hash === '#acct?view=voucher&ym=2026-12', { len: w.history.length, len0: len0, st: w.history.state, hash: w.location.hash });
      swipe(w, D.getElementById('viewVoucherPreview'), 320, 500, 200, 505); await tick(20);
      ok('1225-212 (S-3) 지출결의서에서 왼쪽 스와이프 → 결산보고서(preview) · depth 3', H.state.activeView === 'preview' && D.getElementById('viewReportPreview').style.display === 'block' && w.history.state.depth === 3 && w.history.state.view === 'preview', { v: H.state.activeView, st: w.history.state });
      swipe(w, D.getElementById('viewReportPreview'), 320, 500, 200, 505); await tick(20);
      ok('1225-212 (S-4) 결산보고서에서 왼쪽 스와이프 → 영수증 모아보기(receipts) · depth 4', H.state.activeView === 'receipts' && D.getElementById('viewReceiptsArea').style.display === 'block' && w.history.state.depth === 4 && w.history.state.view === 'receipts', { v: H.state.activeView, st: w.history.state });
      const lenAtEnd = w.history.length;
      swipe(w, D.getElementById('viewReceiptsArea'), 320, 500, 200, 505); await tick(20);
      ok('1225-212 (S-5) 마지막 탭(영수증)에서 더 넘기지 않는다(순환 없음 · 히스토리 그대로)', H.state.activeView === 'receipts' && w.history.length === lenAtEnd, { v: H.state.activeView, len: w.history.length, lenAtEnd: lenAtEnd });
      swipe(w, D.getElementById('viewReceiptsArea'), 180, 500, 300, 505); await tick(20);
      ok('1225-212 (S-6) 오른쪽 스와이프 → 이전 탭(결산보고서)으로 돌아감', H.state.activeView === 'preview' && D.getElementById('viewReportPreview').style.display === 'block', H.state.activeView);

      /* 세로 스크롤·짧은 밀기·사선은 탭을 바꾸지 않는다 */
      const lenNo = w.history.length;
      swipe(w, D.getElementById('viewReportPreview'), 200, 500, 194, 380); await tick(10);
      swipe(w, D.getElementById('viewReportPreview'), 200, 500, 160, 502); await tick(10);
      swipe(w, D.getElementById('viewReportPreview'), 200, 500, 120, 430); await tick(10);
      ok('1225-212 (S-7) 세로 스크롤(dx 6, dy -120) · 짧은 밀기(dx 40) · 사선(dx -80, dy -70)은 탭 전환 없음', H.state.activeView === 'preview' && w.history.length === lenNo, { v: H.state.activeView, len: w.history.length, lenNo: lenNo });

      /* 입력칸·가로 스크롤 표·탭 줄 위에서 시작한 터치는 제외 */
      swipe(w, D.getElementById('deptSelect'), 300, 500, 180, 505); await tick(10);
      ok('1225-212 (S-8) select 위에서 시작한 스와이프는 무시', H.state.activeView === 'preview', H.state.activeView);
      const sheet = D.querySelector('#viewReportPreview .sheet-scroll-container');
      swipe(w, sheet || D.getElementById('viewReportPreview'), 300, 500, 180, 505); await tick(10);
      ok('1225-212 (S-9) 가로 스크롤 표(.sheet-scroll-container) 위에서 시작한 스와이프는 무시', !!sheet && H.state.activeView === 'preview' && w.history.length === lenNo, { v: H.state.activeView, hasSheet: !!sheet });
      swipe(w, D.querySelector('.view-tabs'), 300, 500, 180, 505); await tick(10);
      ok('1225-212 (S-10) 탭 줄(.view-tabs, 가로 스크롤) 위에서 시작한 스와이프는 무시', H.state.activeView === 'preview' && w.history.length === lenNo, H.state.activeView);
      swipe(w, D.getElementById('tabBtnVoucher'), 300, 500, 180, 505); await tick(10);
      ok('1225-212 (S-11) 탭 버튼 자체에서 시작한 스와이프도 무시(탭 클릭과 충돌 없음)', H.state.activeView === 'preview' && w.history.length === lenNo, H.state.activeView);

      /* 세부 지출 상세 화면에서는 넘기지 않는다 */
      const wd = makeAcctHistDom();
      const Hd = wd.__acctHist, Dd = wd.document;
      await wd.openDetailView(11); await tick(30);
      const lenD = wd.history.length;
      swipe(wd, Dd.getElementById('viewDetailInputArea'), 320, 500, 180, 505); await tick(20);
      ok('1225-212 (S-12) 세부 지출 상세 화면(#viewDetailInputArea 표시 중)에서는 스와이프로 탭이 바뀌지 않는다', Hd.state.activeView === 'manage' && Hd.state.currentSubCategoryId === 11 && Dd.getElementById('viewDetailInputArea').style.display === 'block' && wd.history.length === lenD, { v: Hd.state.activeView, cat: Hd.state.currentSubCategoryId, len: wd.history.length, lenD: lenD });

      /* 팝업이 열려 있으면 넘기지 않는다 */
      D.getElementById('receiptModal').classList.add('active');
      swipe(w, D.getElementById('viewReportPreview'), 300, 500, 180, 505); await tick(10);
      ok('1225-212 (S-13) 팝업(영수증 모달 active)이 열려 있으면 스와이프를 무시', H.state.activeView === 'preview' && w.history.length === lenNo, H.state.activeView);
      D.getElementById('receiptModal').classList.remove('active');

      /* 허브 화면(__gateMode)에서는 동작하지 않는다 */
      const wh = makeAcctHistDom((x) => { x.__gateMode = 'hub'; });
      const Hh = wh.__acctHist, Dh = wh.document;
      swipe(wh, Dh.getElementById('viewManageArea'), 300, 500, 180, 505); await tick(10);
      ok('1225-212 (S-14) 허브 화면(__gateMode=hub)에서는 회계 스와이프 리스너가 동작하지 않는다', Hh.state.activeView === 'manage', Hh.state.activeView);
    }
  }

  /* --- 25) 1225-212: 허브 햅틱 click 전환 · 교사 매뉴얼 세그먼트 탭 통일 --- */
  {
    /* 25-1) hub-core.js: 스크롤 시작(pointerdown)에는 울리지 않고 실제 클릭(click)에만 12ms 진동 */
    const w = makeDom({ db: baseDb() });
    const vib = [];
    Object.defineProperty(w.navigator, 'vibrate', { value: (p) => { vib.push(p); return true; }, configurable: true, writable: true });
    let nowT = 900000;
    w.Date.now = () => nowT;
    const btn = w.document.createElement('button'); btn.type = 'button'; btn.textContent = 'tap';
    w.document.body.appendChild(btn);
    btn.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
    ok('1225-212 (V-1) pointerdown(스크롤 시작 포함)만으로는 진동하지 않는다', vib.length === 0, vib);
    btn.dispatchEvent(new w.Event('click', { bubbles: true }));
    ok('1225-212 (V-2) 버튼을 실제로 누르면(click) vibrate(12) 한 번', vib.length === 1 && vib[0] === 12, vib);
    btn.dispatchEvent(new w.Event('click', { bubbles: true }));
    ok('1225-212 (V-3) 80ms 안 중복 click 은 한 번만 울린다', vib.length === 1, vib);
    nowT += 100;
    const dis = w.document.createElement('button'); dis.disabled = true; w.document.body.appendChild(dis);
    dis.dispatchEvent(new w.Event('click', { bubbles: true }));
    ok('1225-212 (V-4) disabled 버튼 click 은 진동하지 않는다', vib.length === 1, vib);
    nowT += 100;
    btn.dispatchEvent(new w.Event('click', { bubbles: true }));
    ok('1225-212 (V-5) 80ms 뒤 다시 누르면 또 울린다', vib.length === 2 && vib[1] === 12, vib);
    const hc = read('hub-core.js');
    ok('1225-212 (V-6) hub-core.js 햅틱 리스너는 click(pointerdown 리스너 아님)', /document\.addEventListener\('click', function \(e\) \{[\s\S]{0,500}?navigator\.vibrate\(12\)/.test(hc) && !/document\.addEventListener\('pointerdown', function \(e\) \{[\s\S]{0,500}?navigator\.vibrate\(12\)/.test(hc), null);

    /* 25-2) 교사 매뉴얼 부서 탭: 다른 탭과 같은 TOGETHER 세그먼트 스타일 */
    const hcss = read('hub.css'), man = read('manual.js');
    ok('1225-212 (M-1) .ch-manual-divtabs 가 세그먼트 트랙(#e8edf3 · 12px · 3px) 목록에 포함', /\.ch-admintabs,\s*\n\.ch-manual-cats, \.ch-manual-divtabs \{[^}]*background: #e8edf3 !important;[^}]*border-radius: 12px !important;[^}]*padding: 3px !important;/.test(hcss), null);
    ok('1225-212 (M-2) 안 고른 탭 투명·슬레이트(.ch-manual-divtabs > .ch-btn) · 고른 탭 흰 알약·파란 글씨(.primary) · 높이 36px', /\.ch-manual-cats > \.ch-btn,\n\.ch-manual-divtabs > \.ch-btn,\n/.test(hcss) && /\.ch-manual-cats > \.ch-btn\.primary,\n\.ch-manual-divtabs > \.ch-btn\.primary,\n/.test(hcss) && /\.ch-manual-divtabs > \.ch-btn\.primary:hover:not\(:disabled\)/.test(hcss) && /\.ch-wrap \.ch-manual-divtabs \.ch-btn \{ min-height: 36px; padding: 4px 8px; \}/.test(hcss), null);
    ok('1225-212 (M-3) 예전 유치부 노랑·초등부 파랑 primary 덮어쓰기 규칙 제거 · 레이아웃(flex:1 1 0)은 유지', !/\.ch-manual-divtab\.div-kinder\.primary/.test(hcss) && !/\.ch-manual-divtab\.div-elem\.primary/.test(hcss) && /\.ch-manual-divtab\{flex:1 1 0\}/.test(hcss), null);
    ok('1225-212 (M-4) manual.js: 탭 버튼은 ch-btn ch-manual-divtab (+ primary)만 사용 — div-kinder/div-elem 클래스 제거', /b\.className='ch-btn ch-manual-divtab'\+\(on\?' primary':''\)/.test(man) && !/b\.className='ch-btn ch-manual-divtab div-'/.test(man) && /forEach\.call\(divTabs\.children/.test(man) && /pushManualHist\(\); paintDivTabs\(\); paintList\(\);/.test(man), null);
  }


  /* --- 26) 1226-10: 중고등부 메뉴(학생 관리·회계 2카드) + 중고등부 학생관리(출석체크·출석현황·학생 명단 3탭, 달란트 없음) + church_*_youth 분리 --- */
  {
    const src = read('students.js'), modsrc = read('modules.js'), hubsrc = read('hub.js'), navsrc = read('nav.js'), hcss = read('hub.css'), html = read('index.html'), sw = read('sw.js');

    /* 26-0) 소스·버전 확인 */
    ok('1226-10 (0-1) index.html ?v= 전부 · sw.js VERSION 과 같은 버전', (function () { var m = /var VERSION = "([^"]+)"/.exec(sw); var v = m ? m[1] : ''; var vs = html.match(/\?v=[^"']+/g) || []; return !!v && vs.length > 0 && vs.every(function (x) { return x === '?v=' + v; }); })(), null);
    ok('1226-10 (0-2) hub.js: 중고등부 메뉴는 카드 2개(학생 관리·회계) · 회계는 기존 chooseProgramDept(중고등부)', /\['youth-student', 'student', '👥', '학생 관리'\], \['acct', 'acct', '💰', '회계'\]/.test(hubsrc) && /window\.chooseProgramDept\('중고등부'\)/.test(hubsrc) && /go\('youth-portal'\)/.test(hubsrc), null);
    ok('1226-10 (0-3) students.js: 중고등부 데이터 경로는 church_*_youth (div 로 조합) · 달란트 탭은 isYouth 에서 숨김', /var isYouth = div === 'youth'/.test(src) && /SP = 'church_stu_' \+ div/.test(src) && /isYouth.*축|\['att', '✅', '출석체크'\], \['stat', '📊', '출석현황'\], \['roster', '👥', '학생 명단'\]/.test(src) && /var TAB_KEY = isYouth \? 'church_stu_tab_youth' : 'church_stu_tab'/.test(src), null);
    ok('1226-10 (0-4) modules.js: youthStudentsView 는 ch-deptscope dept-youth · 부서 탭 1개(중고등부) · studentsView(div=youth)', /C\.youthStudentsView = function/.test(modsrc) && /dept-youth/.test(modsrc) && /🎓 중고등부/.test(modsrc) && /C\.studentsView\(box, user, 'youth'\)/.test(modsrc), null);
    ok('1226-10 (0-5) nav.js: HUB_TABS 에 youth-portal·youth-student, sub key church_stu_tab_youth, 회계 이탈은 youth-portal', /'youth-portal': 1, 'youth-student': 1/.test(navsrc) && /'youth-student': \['church_stu_tab_youth'\]/.test(navsrc) && /function isPortalTab\(t\)/.test(navsrc) && /tab: 'youth-portal', depth: 0, fromAcct: 1/.test(navsrc) && /=== '유초등부' \? 'portal' : 'youth-portal'/.test(navsrc), null);
    ok('1226-10 (0-6) hub.css: 중고등부 메뉴는 카드 높이만 쓰게 늘이지 않는다(.ch-youth-menu)', /\.ch-menu\.ch-youth-menu \{[^}]*min-height: 0;[^}]*align-content: start/.test(hcss), null);

    /* 26-1) 홈 → 중고등부 메뉴: 유초등부와 같은 양식의 카드 2개만 (회계로 바로 튀지 않음) */
    {
      const w = makeDom({ db: baseDb() });
      w.eval(read('modules.js')); w.eval(read('hub.js'));
      w.chooseProgramDept = (d) => { w.__chosen = d; };
      const uy = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', mid: 'edit', student: 'edit' } };
      w.sessionStorage.setItem('church_user', JSON.stringify(uy));
      w.sessionStorage.setItem('church_hub_tab', 'home');
      w.CH.hubView(); await tick(120);
      const root = w.document.getElementById('deptLauncher');
      const midBtn = root.querySelector('.ch-dept[data-dept="중고등부"]');
      ok('1226-10 (1-1) 홈에 중고등부 버튼 + 설명이 학생 관리·회계로 바뀜', !!midBtn && txt(midBtn).indexOf('학생 관리 · 교회학교 회계') >= 0, txt(midBtn));
      midBtn.click(); await tick(120);
      const items = Array.from(root.querySelectorAll('.ch-menu-item'));
      ok('1226-10 (1-2) 중고등부 클릭 → youth-portal 메뉴 화면 (chooseProgramDept 호출 없음)', w.sessionStorage.getItem('church_hub_tab') === 'youth-portal' && !w.__chosen && items.length === 2, { tab: w.sessionStorage.getItem('church_hub_tab'), chosen: w.__chosen, n: items.length });
      ok('1226-10 (1-3) 카드 2개는 👥 학생 관리 · 💰 회계 뿐 (유초등부 6개 메뉴·공지 줄 없음)', items.length === 2 && txt(items[0]).indexOf('학생 관리') >= 0 && txt(items[1]).indexOf('회계') >= 0 && !root.querySelector('.ch-menu-item[data-tab]') && !root.querySelector('.ch-nav-tools') && root.querySelector('.ch-screen').textContent === '중고등부', items.map(txt));
      ok('1226-10 (1-4) 상단은 「← 부서」 + 「중고등부」', txt(root.querySelector('.ch-back')) === '← 부서' && root.querySelector('.ch-screen').textContent === '중고등부', txt(root.querySelector('.ch-top')));
      items[1].click(); await tick(40);
      ok('1226-10 (1-5) 회계 카드 → 기존 중고등부 회계 chooseProgramDept(중고등부)', w.__chosen === '중고등부' && w.sessionStorage.getItem('church_hub_tab') === 'youth-portal', w.__chosen);
      items[0].click(); await tick(200);
      ok('1226-10 (1-6) 학생 관리 카드 → youth-student 화면', w.sessionStorage.getItem('church_hub_tab') === 'youth-student' && !!root.querySelector('.ch-deptscope.dept-youth'), w.sessionStorage.getItem('church_hub_tab'));
    }

    /* 26-2) 중고등부 학생관리: 부서 탭은 중고등부 하나 · 탭은 출석체크·출석현황·학생 명단 3개만 · 달란트 없음 · 빈 상태 */
    {
      const w = makeDom({ db: baseDb() });
      w.eval(read('modules.js'));
      const uy = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', mid: 'edit', student: 'edit' } };
      w.sessionStorage.setItem('church_user', JSON.stringify(uy));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.youthStudentsView(body, uy); await tick(200);
      const divs = Array.from(body.querySelectorAll('.ch-div .ch-btn'));
      ok('1226-10 (2-1) 부서 탭은 「중고등부」 단일 탭만 (유치부·초등부 없음)', divs.length === 1 && txt(divs[0]).indexOf('중고등부') >= 0 && !/유치부|초등부/.test(txt(body.querySelector('.ch-div'))), divs.map(txt));
      const tabs = Array.from(body.querySelectorAll('.ch-stu-tabs .ch-btn'));
      ok('1226-10 (2-2) 탭은 출석체크 | 출석현황 | 학생 명단 3개만 (달란트·달란트 지급/현황 없음)', tabs.length === 3 && txt(tabs[0]).indexOf('출석체크') >= 0 && txt(tabs[1]).indexOf('출석현황') >= 0 && txt(tabs[2]).indexOf('학생 명단') >= 0 && txt(body).indexOf('달란트') < 0, tabs.map(txt));
      ok('1226-10 (2-3) 하위 세그먼트(출석체크/출석현황 2단)는 숨김 — 3탭 한 줄', body.querySelector('.ch-stu-subtabs').style.display === 'none', body.querySelector('.ch-stu-subtabs').style.display);
      ok('1226-10 (2-4) 빈 상태 안내 문구 그대로', txt(body).indexOf('등록된 학생이 없습니다. "학생 명단" 탭에서 학생을 추가하세요.') >= 0, txt(body).slice(-120));
      ok('1226-10 (2-5) 유초등부 학생(이예승·김은후·최그린)이 중고등부 화면에 섞여 보이지 않는다', txt(body).indexOf('이예승') < 0 && txt(body).indexOf('김은후') < 0 && txt(body).indexOf('최그린') < 0, txt(body).slice(0, 120));
      const yRead = w.__calls.filter((c) => c.m === 'GET' && /_youth$/.test(c.p)).map((c) => c.p);
      ok('1226-10 (2-6) 중고등부 화면은 church_*_youth 경로를 읽는다', yRead.indexOf('church_stu_youth') >= 0 && yRead.indexOf('church_att_youth') >= 0, yRead);
    }

    /* 26-3) 중고등부 학생 추가(중1) → church_stu_youth 에만 저장 · 출석체크 → 출석현황 반영 · kinder/elem 미오염 */
    {
      const db0 = baseDb();
      const beforeElem = JSON.stringify(db0.church_stu_elem), beforeKinder = JSON.stringify(db0.church_stu_kinder);
      const w = makeDom({ db: db0, now: '2026-12-20T12:00:00+09:00' });   /* 1226-28: 중고등부 출석 잠금 — 기본 주일 당일 */
      w.eval(read('modules.js'));
      const uy = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', mid: 'edit', student: 'edit' } };
      w.sessionStorage.setItem('church_user', JSON.stringify(uy));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.youthStudentsView(body, uy); await tick(200);
      /* 학생 명단 탭 → + 학생 추가 */
      body.querySelector('.ch-stu-tabs .ch-btn[data-youth-stu-tab="roster"]').click(); await tick(80);
      ok('1226-10 (3-1) 학생 명단 빈 화면에도 + 학생 추가·📋 일괄 버튼(관리자)', !!body.querySelector('#chStuAdd') && !!body.querySelector('#chStuBulk') && txt(body).indexOf('등록된 학생이 없습니다.') >= 0, txt(body).slice(0, 120));
      body.querySelector('#chStuAdd').click(); await tick(60);
      const ov = w.document.querySelector('div[style*="100001"]');
      const fLab = (root, labelTx) => { const lab = Array.from(root.querySelectorAll('label.ch-flabel')).find((l) => l.textContent.indexOf(labelTx) >= 0); return lab ? lab.nextElementSibling : null; };
      ok('1226-10 (3-2) 추가 팝업의 학년/반 안내가 중고등부용(예: 중1, 고1) + datalist 중1~고3', !!ov && txt(ov).indexOf('학년/반 (예: 중1, 고1)') >= 0 && Array.from(ov.querySelectorAll('#chYouthGradeList option')).map((o) => o.value).join(',') === '중1,중2,중3,고1,고2,고3', ov ? Array.from(ov.querySelectorAll('#chYouthGradeList option')).map((o) => o.value) : null);
      const inNm = fLab(ov, '이름'), inGr = fLab(ov, '학년/반');
      ok('1226-10 (3-3) 이름·학년/반 입력칸이 같은 양식으로 있다', !!inNm && !!inGr, null);
      inNm.value = '중고생'; inGr.value = '중1';
      Array.from(ov.querySelectorAll('button')).find((b) => txt(b) === '저장').click(); await tick(200);
      const yStu = w.__db.church_stu_youth || {};
      const yId = Object.keys(yStu).find((id) => yStu[id].name === '중고생');
      ok('1226-10 (3-4) 학생이 church_stu_youth 에만 추가(중1)', !!yId && yStu[yId].grade === '중1' && w.__db.church_stu_elem.s1.name === '이예승' && Object.keys(w.__db.church_stu_elem).length === 3 && Object.keys(w.__db.church_stu_kinder).length === 1, { yId, yStu });
      ok('1226-10 (3-5) 저장 요청 경로도 church_stu_youth/<id> 뿐 (elem·kinder 쓰기 0)', w.__calls.some((c) => c.m === 'PUT' && c.p.indexOf('church_stu_youth/') === 0) && !w.__calls.some((c) => c.m !== 'GET' && /^church_(stu|att|absn|off|tal|taluse|talset|record)_(elem|kinder)/.test(c.p)), w.__calls.filter((c) => c.m !== 'GET').map((c) => c.p));
      /* 출석체크 탭에서 출석 클릭 */
      body.querySelector('.ch-stu-tabs .ch-btn[data-youth-stu-tab="att"]').click(); await tick(100);
      const row = body.querySelector('.ch-stu-att [data-sid="' + yId + '"], [data-sid="' + yId + '"]');
      ok('1226-10 (3-6) 출석체크 탭에 추가한 학생이 표시', !!row && txt(row).indexOf('중고생') >= 0, row ? txt(row) : null);
      row.click(); await tick(150);
      const yAtt = w.__db.church_att_youth || {};
      const wkKey = Object.keys(yAtt)[0];
      ok('1226-10 (3-7) 출석 저장은 church_att_youth/<주일>/<id> 에만 (elem·kinder 쓰기 0)', !!wkKey && yAtt[wkKey][yId] === true && !w.__calls.some((c) => c.m !== 'GET' && /^church_att_(elem|kinder)/.test(c.p)), { wkKey, yAtt });
      /* 출석현황 탭 집계 */
      body.querySelector('.ch-stu-tabs .ch-btn[data-youth-stu-tab="stat"]').click(); await tick(120);
      const statTxt = txt(body);
      ok('1226-10 (3-8) 출석현황 탭에 중고등부 학생 집계(출석률 100% · 이름 표시)', statTxt.indexOf('중고등부 출석 현황') >= 0 && statTxt.indexOf('출석률 100%') >= 0 && !!body.querySelector('.ch-stu-stat') && txt(body.querySelector('.ch-stu-stat')).indexOf('중고생') >= 0, statTxt.slice(0, 200));
      ok('1226-10 (3-9) 유초등부 데이터(church_stu_elem·church_stu_kinder)는 그대로', JSON.stringify(w.__db.church_stu_elem) === beforeElem && JSON.stringify(w.__db.church_stu_kinder) === beforeKinder, null);
    }

    /* 26-4) 권한: mid view 는 보기만(출석 클릭해도 저장 안 됨·학생 추가 버튼 없음), mid none 은 홈에서 막고 탭 상태로도 못 들어옴 */
    {
      const dbv = baseDb();
      dbv.church_stu_youth = { y1: { name: '청년학생', grade: '고1' } };
      dbv.church_att_youth = { '2026-12-20': { y1: true } };
      const w = makeDom({ db: dbv });
      w.eval(read('modules.js'));
      const uv = { key: 'u_tv', name: '중고교사', role: 'teacher', dept: '초등부', perms: { elem: 'view', mid: 'view' } };
      w.sessionStorage.setItem('church_user', JSON.stringify(uv));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.youthStudentsView(body, uv); await tick(200);
      ok('1226-10 (4-1) mid=보기 권한은 중고등부 학생 명단·출석을 볼 수 있다', txt(body).indexOf('청년학생') >= 0 && txt(body).indexOf('출석현황') >= 0, txt(body).slice(0, 150));
      const row = body.querySelector('.ch-stu-att [data-sid="y1"], [data-sid="y1"]');
      if (row) row.click(); await tick(120);
      ok('1226-10 (4-2) mid=보기 권한은 출석을 눌러도 저장하지 않는다', !w.__calls.some((c) => c.m !== 'GET') && (w.__db.church_att_youth['2026-12-20'] || {}).y1 === true, w.__calls.filter((c) => c.m !== 'GET').map((c) => c.p));
      body.querySelector('.ch-stu-tabs .ch-btn[data-youth-stu-tab="roster"]').click(); await tick(80);
      ok('1226-10 (4-3) mid=보기 권한은 학생 추가·수정 버튼이 없다', !body.querySelector('#chStuAdd') && !body.querySelector('.ch-stu-acts'), txt(body).slice(0, 120));

      const wn = makeDom({ db: baseDb() });
      wn.eval(read('modules.js')); wn.eval(read('hub.js'));
      const nAlerts = [];
      wn.CH.alert = (m) => { nAlerts.push(String(m)); return Promise.resolve(); };
      const un = { key: 'u_tn', name: '중고없음', role: 'teacher', dept: '초등부', perms: { elem: 'edit', mid: 'none' } };
      wn.sessionStorage.setItem('church_user', JSON.stringify(un));
      wn.sessionStorage.setItem('church_hub_tab', 'home');
      wn.CH.hubView(); await tick(100);
      const rootN = wn.document.getElementById('deptLauncher');
      rootN.querySelector('.ch-dept[data-dept="중고등부"]').click(); await tick(80);
      ok('1226-10 (4-4) mid=none 은 홈에서 중고등부 클릭 시 안내만 (메뉴로 안 넘어감)', nAlerts.some((x) => x.indexOf('중고등부 메뉴 접근 권한이 없습니다') >= 0) && wn.sessionStorage.getItem('church_hub_tab') === 'home' && !rootN.querySelector('.ch-menu'), nAlerts);
      wn.sessionStorage.setItem('church_hub_tab', 'youth-portal');
      wn.CH.hubView(); await tick(100);
      ok('1226-10 (4-5) mid=none 은 youth-portal 탭 상태로 열어도 부서 선택으로 돌아간다', wn.sessionStorage.getItem('church_hub_tab') === 'home' && !!rootN.querySelector('.ch-depts') && !rootN.querySelector('.ch-menu'), wn.sessionStorage.getItem('church_hub_tab'));
    }

    /* 26-5) 유초등부 회귀: 기존 학생관리는 부서 탭 2개 · 상위 3탭(출석·달란트·학생 명단) · 하위 2탭 그대로 */
    {
      const w = makeDom({ db: baseDb() });
      w.eval(read('modules.js'));
      const own = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', student: 'edit' } };
      w.sessionStorage.setItem('church_user', JSON.stringify(own));
      w.sessionStorage.setItem('church_div', 'elem');
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.moduleView(body, 'student', own); await tick(200);
      const divs = Array.from(body.querySelectorAll('.ch-div .ch-btn'));
      const top = Array.from(body.querySelectorAll('.ch-stu-tabs .ch-btn'));
      const sub = Array.from(body.querySelectorAll('.ch-stu-subtabs .ch-btn'));
      ok('1226-10 (5-1) 유초등부 학생관리: 부서 탭 2개(유치부·초등부) 그대로', divs.length === 2 && txt(divs[0]).indexOf('유치부') >= 0 && txt(divs[1]).indexOf('초등부') >= 0, divs.map(txt));
      ok('1226-10 (5-2) 유초등부 학생관리: 상위 3탭(출석·달란트·학생 명단) + 하위 2탭(출석체크·출석현황) 그대로', top.length === 3 && top[0].textContent.indexOf('출석') >= 0 && top[1].textContent.indexOf('달란트') >= 0 && top[2].textContent.indexOf('학생 명단') >= 0 && sub.length === 2 && sub[0].textContent.indexOf('출석체크') >= 0 && sub[1].textContent.indexOf('출석현황') >= 0 && body.querySelector('.ch-stu-subtabs').style.display !== 'none', top.map((b) => txt(b)).concat(sub.map((b) => txt(b))));
      ok('1226-10 (5-3) 유초등부 학생 데이터(이예승)는 그대로 보인다', txt(body).indexOf('이예승') >= 0, txt(body).slice(0, 160));
    }

    /* 26-6) 뒤로가기: home → youth-portal → youth-student(서브탭 역순) → youth-portal → home */
    {
      const makeNavWin = (setup) => {
        const dom = new JSDOM('<!doctype html><html><body><div id="authGate"></div><div id="deptLauncher"></div></body></html>', { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true });
        const w = dom.window;
        w.HTMLElement.prototype.scrollIntoView = function () {};
        w.scrollTo = function () {};
        w.__views = 0;
        w.CH = { hubView: function () { w.__views++; } };
        w.MH = { holding: function () { return !!w.__mhHold; } };
        if (setup) setup(w);
        w.eval(navsrc);
        return w;
      };
      {
        const w = makeNavWin((x) => { x.__gateMode = 'hub'; });
        w.NAV.push('youth-portal');
        ok('1226-10 (6-1) youth-portal: depth 0 · 해시 #youth-portal (portal 과 같은 메인 메뉴 칸)', w.history.state && w.history.state.tab === 'youth-portal' && w.history.state.depth === 0 && w.location.hash === '#youth-portal' && w.history.length === 2, { st: w.history.state, hash: w.location.hash, len: w.history.length });
        w.sessionStorage.setItem('church_stu_tab_youth', 'att');
        w.NAV.push('youth-student');
        ok('1226-10 (6-2) youth-student: depth 1 · state.sub(church_stu_tab_youth) · 해시 #youth-student?…', w.history.state.tab === 'youth-student' && w.history.state.depth === 1 && w.history.state.sub && w.history.state.sub.church_stu_tab_youth === 'att' && w.location.hash === '#youth-student?church_stu_tab_youth=att', { st: w.history.state, hash: w.location.hash });
        w.sessionStorage.setItem('church_stu_tab_youth', 'stat'); w.NAV.pushSub('youth-student');
        w.sessionStorage.setItem('church_stu_tab_youth', 'roster'); w.NAV.pushSub('youth-student');
        ok('1226-10 (6-3) 서브탭 전환(출석현황→학생 명단)이 depth 2~3 으로 쌓이고 해시도 따라간다', w.history.state.depth === 3 && w.history.state.sub.church_stu_tab_youth === 'roster' && w.location.hash.indexOf('church_stu_tab_youth=roster') >= 0, { st: w.history.state, hash: w.location.hash });
        const seq = [];
        for (let i = 0; i < 3; i++) { w.history.back(); await tick(60); seq.push((w.history.state && w.history.state.tab === 'youth-student' ? w.sessionStorage.getItem('church_stu_tab_youth') : (w.history.state && w.history.state.tab) || '')); }
        ok('1226-10 (6-4) 뒤로가기 ×3 = 출석현황 → 출석체크 → youth-portal 역순 복귀', seq.join('>') === 'stat>att>youth-portal' && w.location.hash === '#youth-portal' && w.sessionStorage.getItem('church_hub_tab') === 'youth-portal', { seq: seq.join('>'), hash: w.location.hash, tab: w.sessionStorage.getItem('church_hub_tab') });
        w.history.back(); await tick(120);
        ok('1226-10 (6-5) youth-portal 에서 뒤로가기 → home(부서 선택) · 해시 #home', w.sessionStorage.getItem('church_hub_tab') === 'home' && w.location.hash === '#home' && w.history.state && w.history.state.tab === 'home', { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state, hash: w.location.hash });
      }
      {
        /* NAV.toPortal: youth-student 깊이 3에서 한 번에 youth-portal (유초등부 portal 아님) */
        const w = makeNavWin((x) => { x.__gateMode = 'hub'; });
        w.NAV.push('youth-portal');
        w.sessionStorage.setItem('church_stu_tab_youth', 'att'); w.NAV.push('youth-student');
        w.sessionStorage.setItem('church_stu_tab_youth', 'stat'); w.NAV.pushSub('youth-student');
        w.NAV.toPortal(); await tick(120);
        ok('1226-10 (6-6) youth-student 에서 ← 메뉴(toPortal) → 유초등부가 아닌 중고등부 메뉴(youth-portal)로', w.sessionStorage.getItem('church_hub_tab') === 'youth-portal' && w.location.hash === '#youth-portal' && w.history.state.tab === 'youth-portal' && w.history.state.depth === 0, { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state, hash: w.location.hash });
      }
      {
        /* 중고등부 회계: 아래 youth-portal 칸 → 뒤로가기 2회 규칙(1회차 안내·forward, 2회차 이탈) → youth-portal */
        const w = makeNavWin((x) => {
          x.sessionStorage.setItem('church_program_dept', '중고등부');
          x.sessionStorage.setItem('church_hub_tab', 'youth-portal');
          try { x.location.reload = function () { x.__reloaded = (x.__reloaded || 0) + 1; }; } catch (e) {}
          x.history.replaceState({ ch: 'base' }, '', '/#home');
          x.history.pushState({ ch: 1, tab: 'youth-portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#youth-portal');
          x.history.pushState({ ch: 'acct', fromHub: 1, depth: 1 }, '', '/#acct');
        });
        w.history.back(); await tick(80);
        const tip1 = w.document.getElementById('chExitTip');
        ok('1226-10 (6-7) 중고등부 회계 뒤로가기 1회 → 안내 토스트만(중고등부 메뉴로 이동합니다) · 회계 유지', !!tip1 && tip1.textContent.indexOf('중고등부 메뉴로 이동합니다') >= 0 && w.sessionStorage.getItem('church_program_dept') === '중고등부', { tip: tip1 && tip1.textContent, dept: w.sessionStorage.getItem('church_program_dept'), st: w.history.state });
        w.history.back(); await tick(120);
        const stY = w.history.state;
        ok('1226-10 (6-8) 3초 안 2회차 뒤로가기 → youth-portal 복귀 · dept 해제 · 해시 #youth-portal · youth-portal depth 0', w.sessionStorage.getItem('church_hub_tab') === 'youth-portal' && w.sessionStorage.getItem('church_program_dept') === null && w.location.hash === '#youth-portal' && stY && stY.ch === 1 && stY.tab === 'youth-portal' && stY.depth === 0 && stY.fromAcct === 1, { tab: w.sessionStorage.getItem('church_hub_tab'), dept: w.sessionStorage.getItem('church_program_dept'), st: stY, hash: w.location.hash });
      }
      {
        /* 홈 버튼(__acctLeave) 한 번에 youth-portal */
        const w = makeNavWin((x) => {
          x.sessionStorage.setItem('church_program_dept', '중고등부');
          x.history.replaceState({ ch: 'base' }, '', '/#home');
          x.history.pushState({ ch: 1, tab: 'youth-portal', depth: 0, scroll: { y: 0, ly: 0 } }, '', '/#youth-portal');
          x.history.pushState({ ch: 'acct', fromHub: 1, depth: 1 }, '', '/#acct');
        });
        w.__acctLeave(); await tick(120);
        ok('1226-10 (6-9) 중고등부 회계에서 홈/← 메뉴(__acctLeave) → 한 번에 youth-portal', w.sessionStorage.getItem('church_hub_tab') === 'youth-portal' && w.sessionStorage.getItem('church_program_dept') === null && w.location.hash === '#youth-portal' && w.history.state && w.history.state.tab === 'youth-portal', { tab: w.sessionStorage.getItem('church_hub_tab'), st: w.history.state, hash: w.location.hash });
      }
    }
  }


  /* --- 27) 1226-10 추가 요청: 교사 매뉴얼 수동 링크 입력칸 제거 + 첨부파일 앱 안 미리보기 모달 --- */
  {
    const man = read('manual.js'), hcss = read('hub.css');
    const DID = '1AbCdEfGhIjKlMnOpQrStUvWxYz01234';
    const DURL = 'https://drive.google.com/file/d/' + DID + '/view?usp=drivesdk';

    /* 27-1) 수동 링크 입력 UI 제거 (직접 업로드·첨부 목록·폴더 링크·레거시 링크 보존은 그대로) */
    ok('1226-10 (7-1) manual.js: 수동 링크 입력칸·+ 링크 붙이기 제거', !/ch-manual-att-title/.test(man) && !/ch-manual-att-url/.test(man) && !/ch-manual-att-add/.test(man) && man.indexOf('링크 제목 (예: 입학식 PPT)') < 0 && man.indexOf('링크 주소 붙여넣기') < 0 && man.indexOf('+ 링크 붙이기') < 0, null);
    ok('1226-10 (7-2) manual.js: 직접 업로드·첨부 삭제·첨부 폴더 링크·레거시 church_manual_links 보존', /paintUpload\(attBox, draft, paintAtts\)/.test(man) && /ch-manual-att-del/.test(man) && /ch-manual-folder-link/.test(man) && /LINKS_PATH = 'church_manual_links'/.test(man) && /function paintLinks\(\)/.test(man), null);

    /* 27-2) 드라이브 파일 ID 추출·미리보기 URL 변환·fallback */
    const w = makeDom({ db: baseDb() });
    w.eval(read('manual.js'));
    const C = w.CH;
    ok('1226-10 (7-3) 드라이브 URL 종류(file/d · open?id · docs)에서 파일 ID 추출', C.manualDriveFileId(DURL) === DID && C.manualDriveFileId('https://drive.google.com/open?id=' + DID) === DID && C.manualDriveFileId('https://drive.google.com/uc?export=download&id=' + DID) === DID && C.manualDriveFileId('https://docs.google.com/presentation/d/' + DID + '/edit#slide=id.p') === DID, [C.manualDriveFileId(DURL), C.manualDriveFileId('https://drive.google.com/open?id=' + DID)]);
    ok('1226-10 (7-4) 미리보기 URL = https://drive.google.com/file/d/<ID>/preview', C.manualDrivePreviewUrl(DURL) === 'https://drive.google.com/file/d/' + DID + '/preview' && C.manualDrivePreviewUrl('https://drive.google.com/open?id=' + DID) === 'https://drive.google.com/file/d/' + DID + '/preview', C.manualDrivePreviewUrl(DURL));
    ok('1226-10 (7-5) 드라이브 파일이 아닌 링크(폴더·외부·짧은 ID)는 미리보기 URL 없음(fallback)', C.manualDrivePreviewUrl('https://drive.google.com/drive/folders/' + DID) === '' && C.manualDrivePreviewUrl('https://example.com/plan.pdf') === '' && C.manualDrivePreviewUrl('https://drive.google.com/file/d/abc/view') === '' && C.manualDrivePreviewUrl('javascript:alert(1)') === '', [C.manualDrivePreviewUrl('https://drive.google.com/drive/folders/' + DID), C.manualDrivePreviewUrl('https://example.com/plan.pdf')]);
    ok('1226-10 (7-6) hub.css: 미리보기 모달·390px 꽉 차는 iframe 스타일 추가(deptLauncher 99999 위 z-index 100010)', /\.ch-manual-preview-ov \{[^}]*position:fixed;[^}]*z-index:100010/.test(hcss) && /\.ch-manual-preview-frame \{[^}]*flex:1 1 auto;[^}]*width:100%;[^}]*border:0/.test(hcss) && /\.ch-manual-preview \{[^}]*height:100dvh;[^}]*border-radius:0/.test(hcss), null);

    /* 27-3) 게시글 팝업·수정 화면에서 첨부 링크 클릭 → 앱 안 미리보기 모달 / 외부 링크는 새 탭 */
    const db2 = baseDb();
    db2.church_manual = {
      m1: { id: 'm1', title: '입학식 안내', body: '내용', cat: 'worship', div: 'common', checklist: [], order: 1, updatedAt: 1000, updatedBy: '최성영',
        attachments: [{ title: '입학식 PPT', url: DURL }, { title: '외부 계획서', url: 'https://example.com/plan.pdf' }] }
    };
    db2.church_manual_links = { l1: { id: 'l1', title: '옛 공과 링크', url: DURL, div: 'common', order: 1, updatedAt: 900 } };
    const w2 = makeDom({ db: db2 });
    w2.eval(read('manual.js'));
    const mhCalls = { open: 0, close: 0, el: null, closeFn: null };
    w2.MH = {
      open: function (e, fn) { mhCalls.open++; mhCalls.el = e; mhCalls.closeFn = fn; },
      close: function (e) { mhCalls.close++; if (mhCalls.el === e) mhCalls.el = null; }
    };
    const admin = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    const body = w2.document.createElement('div'); w2.document.body.appendChild(body);
    w2.CH.manualView(body, admin); await tick(160);
    ok('1226-10 (7-7) 레거시 church_manual_links 는 하단 「기존 첨부 링크」로 그대로 보인다', !!body.querySelector('.ch-manual-links .ch-manual-link') && txt(body.querySelector('.ch-manual-links')).indexOf('옛 공과 링크') >= 0, txt(body.querySelector('.ch-manual-links')));
    body.querySelector('.ch-mitem-hd').click(); await tick(60);
    const pop = body.querySelector('.ch-manual-popup');
    ok('1226-10 (7-8) 게시글 팝업 📎 첨부파일: 드라이브 링크는 미리보기 버튼 · 외부 링크는 새 탭(target=_blank)', !!pop && !!pop.querySelector('.ch-manual-preview-link') && pop.querySelector('.ch-manual-preview-link').getAttribute('href') === DURL && pop.querySelector('.ch-manual-preview-link').getAttribute('target') === null && (() => { const ls = Array.from(pop.querySelectorAll('.ch-manual-atts .ch-manual-link')); const ext = ls.find((a) => txt(a).indexOf('외부 계획서') >= 0); return !!ext && ext.getAttribute('target') === '_blank' && ext.getAttribute('rel').indexOf('noopener') >= 0; })(), pop ? Array.from(pop.querySelectorAll('.ch-manual-atts .ch-manual-link')).map((a) => txt(a) + ':' + a.getAttribute('target')) : null);
    pop.querySelector('.ch-manual-preview-link').click(); await tick(40);
    const ov1 = w2.document.getElementById('chManualPreviewOv');
    ok('1226-10 (7-9) 링크 클릭 → 앱 안 미리보기 모달(iframe src=…/preview) · 제목 · 새 탭 · 닫기(✕) · MH 등록', !!ov1 && ov1.querySelector('.ch-manual-preview-frame').getAttribute('src') === 'https://drive.google.com/file/d/' + DID + '/preview' && txt(ov1.querySelector('.ch-manual-preview-t')) === '입학식 PPT' && (() => { const n = ov1.querySelector('.ch-manual-preview-new'); return n && n.getAttribute('href') === DURL && n.getAttribute('target') === '_blank'; })() && !!ov1.querySelector('.ch-manual-preview-x') && mhCalls.open === 1 && mhCalls.el === ov1, ov1 ? { src: ov1.querySelector('.ch-manual-preview-frame').getAttribute('src'), title: txt(ov1.querySelector('.ch-manual-preview-t')), mh: mhCalls.open } : null);
    /* 뒤로가기(MH 닫기 함수) → 모달 닫힘 */
    mhCalls.closeFn(); await tick(20);
    ok('1226-10 (7-10) 뒤로가기(MH) → 미리보기 모달이 닫힌다', !w2.document.getElementById('chManualPreviewOv') && mhCalls.close >= 1, { close: mhCalls.close });
    /* ✕ 버튼 → 닫힘 */
    pop.querySelector('.ch-manual-preview-link').click(); await tick(30);
    w2.document.querySelector('#chManualPreviewOv .ch-manual-preview-x').click(); await tick(20);
    ok('1226-10 (7-11) ✕ 버튼 → 미리보기 모달이 닫힌다', !w2.document.getElementById('chManualPreviewOv'), null);
    /* 배경 클릭 → 닫힘 */
    pop.querySelector('.ch-manual-preview-link').click(); await tick(30);
    const ov3 = w2.document.getElementById('chManualPreviewOv');
    ov3.dispatchEvent(new w2.MouseEvent('click', { bubbles: true })); await tick(20);
    ok('1226-10 (7-12) 배경 클릭 → 미리보기 모달이 닫힌다', !w2.document.getElementById('chManualPreviewOv'), null);

    /* 수정 화면: 수동 링크 입력칸 없음 · 직접 업로드 버튼/폴더 링크/첨부 목록(미리보기)·삭제 유지 */
    pop.querySelector('.ch-mitem-edit').click(); await tick(60);
    const form = body.querySelector('.ch-manual-form');
    const attEdit = form.querySelector('.ch-manual-atts-edit');
    ok('1226-10 (7-13) 수정 화면에 수동 링크 제목·주소·+ 링크 붙이기 입력칸이 없다', !!attEdit && !attEdit.querySelector('.ch-manual-att-title') && !attEdit.querySelector('.ch-manual-att-url') && !attEdit.querySelector('.ch-manual-att-add') && txt(attEdit).indexOf('+ 링크 붙이기') < 0, txt(attEdit));
    ok('1226-10 (7-14) 수정 화면에는 직접 업로드 버튼·첨부 폴더 링크·저장된 첨부 목록과 삭제 버튼이 그대로 있다', !!attEdit.querySelector('.ch-manual-upload-btn') && !!attEdit.querySelector('.ch-manual-folder-link') && attEdit.querySelectorAll('.ch-manual-linkrow .ch-manual-link').length === 2 && attEdit.querySelectorAll('.ch-manual-att-del').length === 2 && !!attEdit.querySelector('.ch-manual-preview-link'), attEdit.querySelectorAll('.ch-manual-att-del').length);
    attEdit.querySelector('.ch-manual-att-del').click(); await tick(30);
    ok('1226-10 (7-15) 수정 화면 첨부 삭제 버튼은 이전처럼 목록에서 바로 뺀다', form.querySelectorAll('.ch-manual-linkrow .ch-manual-link').length === 1, form.querySelectorAll('.ch-manual-linkrow .ch-manual-link').length);
  }

  /* --- 27) 1226-11: 생활기록부 권한 원복 — 기본값 false(수정 권한 있는 담당 분반교사·관리자만) --- */
  {
    const src = read('students.js'), html = read('index.html'), sw = read('sw.js');
    ok('1226-11 (0-1) 캐시 버전 1226-11 (index.html ?v= 전부 · sw.js VERSION)', /var VERSION = "1226-11"/.test(sw) && /\?v=1226-11/.test(html) && !/\?v=1226-10/.test(html), null);
    ok('1226-11 (0-2) students.js: RECORD_OPEN_ALL_TEACHERS 기본값 false', /var RECORD_OPEN_ALL_TEACHERS = false;/.test(src), null);

    const recDb = () => {
      const d = baseDb();
      d.church_stu_kinder = clone(d.church_stu_kinder);
      d.church_stu_elem = clone(d.church_stu_elem);
      d.church_stu_elem.s1.birth = '2017-04-01';
      d.church_stu_kinder.kh = { name: '김하움', grade: '3세반', teacher: '김로운', birth: '2021-05-10', phone: '010-1111-2222' };
      d.church_record_kinder = {};
      d.church_record_elem = {};
      return d;
    };
    const teacherOther = { key: 'u_t9', name: '선주향', role: 'teacher', tid: 'te7', dept: '초등부', perms: { elem: 'edit', student: 'edit' } };
    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', student: 'edit' } };
    const viewer = { key: 'u_v', name: '보기교사', role: 'viewer', dept: '초등부' };
    const cardOf = (root, nm) => Array.from(root.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf(nm) >= 0);
    const recBtn = (root, nm) => { const c = cardOf(root, nm); return c ? Array.from(c.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0) : null; };

    /* 기본값(false) 그대로 — 스위치를 따로 켜지 않는다 */
    {
      const w = makeDom({ db: recDb() });
      ok('1226-11 (1-1) 초기 기본값은 false (스위치를 따로 켜지 않는다)', w.CH.recordOpenAllTeachers() === false, w.CH.recordOpenAllTeachers());
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(teacherOther), 'elem'); await tick(160);
      btn(body, '학생 명단').click(); await tick(120);
      const ownB = recBtn(body, '김은후');
      ok('1226-11 (1-2) 기본값: 내 분반 학생은 📄 생활기록부', !!ownB && txt(ownB) === '📄 생활기록부', ownB ? txt(ownB) : null);
      ownB.click(); await tick(80);
      ok('1226-11 (1-3) 기본값: 내 분반 학생 기록은 열린다', !!w.document.getElementById('chRecOverlay'), null);
      w.document.getElementById('chRecOverlay').remove();
      const pick = body.querySelector('.ch-stu-pick'); pick.value = ''; pick.dispatchEvent(new w.Event('change')); await tick(120);
      const othB = recBtn(body, '이예승');
      ok('1226-11 (1-4) 기본값: 다른 분반 학생은 🔒 생활기록부', !!othB && txt(othB) === '🔒 생활기록부', othB ? txt(othB) : null);
      othB.click(); await tick(80);
      ok('1226-11 (1-5) 기본값: 다른 분반 교사는 클릭해도 팝업 없이 안내 토스트만', !w.document.getElementById('chRecOverlay') && !!w.document.getElementById('chRecToast') && txt(w.document.getElementById('chRecToast')) === '담당 교사와 관리자만 열람·수정할 수 있습니다.', w.document.getElementById('chRecToast') && txt(w.document.getElementById('chRecToast')));
    }

    /* 보기 전용은 기본값에서 모든 학생 🔒 */
    {
      const w = makeDom({ db: recDb() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(viewer), 'elem'); await tick(160);
      btn(body, '학생 명단').click(); await tick(120);
      const vb = recBtn(body, '이예승');
      ok('1226-11 (1-6) 기본값: 보기 전용은 🔒 생활기록부', !!vb && txt(vb) === '🔒 생활기록부', vb ? txt(vb) : null);
      if (vb) { vb.click(); await tick(60); }
      ok('1226-11 (1-7) 기본값: 보기 전용 클릭은 차단 + 안내', !w.document.getElementById('chRecOverlay') && !!w.document.getElementById('chRecToast'), null);
    }

    /* 관리자(오너)는 기본값에서도 다른 분반 학생 📄 */
    {
      const w = makeDom({ db: recDb() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'elem'); await tick(160);
      btn(body, '학생 명단').click(); await tick(120);
      const ob = recBtn(body, '이예승');
      ok('1226-11 (1-8) 기본값: 관리자는 다른 분반 학생도 📄 로 연다', !!ob && txt(ob) === '📄 생활기록부', ob ? txt(ob) : null);
      if (ob) { ob.click(); await tick(80); }
      ok('1226-11 (1-9) 기본값: 관리자 생활기록부 팝업 열림', !!w.document.getElementById('chRecOverlay'), null);
    }
  }
  /* --- 28) 1226-12: 영수증 증빙서 3열 연속 배치(사진 1장=1칸 · span-two/span-full 제거) + 인쇄 여백 최소화 --- */
  {
    const cssSrc = read('app.css'), htmlSrc = read('index.html'), swSrc = read('sw.js'), acctSrc = read('accounting.js');
    const oneLine = (s) => String(s).replace(/\s+/g, ' ');
    const flatCss = oneLine(cssSrc);
    const printCss = oneLine(cssSrc.slice(cssSrc.indexOf('@media print {')));
    ok('1226-12 (0-1) 캐시 버전 1226-12 (index.html ?v= 전부 · sw.js VERSION)', /var VERSION = "1226-12"/.test(swSrc) && /\?v=1226-12/.test(htmlSrc) && !/\?v=1226-11/.test(htmlSrc), null);
    ok('1226-12 (0-2) accounting.js 에 span-two / span-full 이 남아 있지 않다', acctSrc.indexOf('span-two') < 0 && acctSrc.indexOf('span-full') < 0, null);
    ok('1226-12 (0-3) app.css 에 span-two / span-full 규칙이 없다', cssSrc.indexOf('span-two') < 0 && cssSrc.indexOf('span-full') < 0, null);
    ok('1226-12 (0-4) 화면 CSS: 그리드 3열 고정(gap 6px) · 항목 그룹 margin-bottom 12px · 제목 바 padding 5px 10px / margin-bottom 6px',
      flatCss.indexOf('.receipt-cards-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;') >= 0 &&
      flatCss.indexOf('.receipt-category-group { margin-bottom: 12px; page-break-inside: auto !important; break-inside: auto !important; }') >= 0 &&
      flatCss.indexOf('.receipt-category-title-bar { background-color: #EEF2FF; border-left: 5px solid var(--accent-color); padding: 5px 10px;') >= 0 &&
      flatCss.indexOf('margin-bottom: 6px; border-radius: 3px;') >= 0, null);
    ok('1226-12 (0-5) 화면 CSS: 카드 헤더 padding 5px 6px · 사진 높이 175px · 미첨부 박스 175px',
      flatCss.indexOf('.expense-group-header { background-color: #F8FAFC; border-bottom: 1.2px solid #000; padding: 5px 6px;') >= 0 &&
      flatCss.indexOf('.receipt-photo-box img { width: 100%; height: 175px; max-height: 175px;') >= 0 &&
      flatCss.indexOf('.receipt-no-photo-box { border: 1.5px dashed #CBD5E1; background-color: #F8FAFC; border-radius: 4px; height: 175px;') >= 0, null);
    ok('1226-12 (0-6) 인쇄 CSS: @page 6mm · 항목 그룹 break-inside auto + 항목 간격 12px · 제목 바 break-after avoid',
      printCss.indexOf('@page { size: A4 portrait; margin: 6mm 6mm 6mm 6mm; }') >= 0 &&
      printCss.indexOf('.receipt-category-group { margin-bottom: 12px !important; page-break-inside: auto !important; break-inside: auto !important; }') >= 0 &&
      printCss.indexOf('.receipt-category-title-bar { padding: 5px 10px !important; margin-bottom: 6px !important; page-break-after: avoid !important; break-after: avoid !important; }') >= 0, null);
    ok('1226-12 (0-7) 인쇄 CSS: 그리드 gap 5px · 헤더 padding 3px 6px/gap 2px · 사진 배지 숨김 · 사진 높이 140px · 카드 break-inside avoid',
      printCss.indexOf('.receipt-cards-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 5px !important; }') >= 0 &&
      printCss.indexOf('.expense-group-header { padding: 3px 6px !important; gap: 2px !important; page-break-after: avoid !important; break-after: avoid !important; }') >= 0 &&
      printCss.indexOf('.receipt-photo-box { padding: 2px !important; }') >= 0 &&
      printCss.indexOf('.receipt-photo-badge { display: none !important; }') >= 0 &&
      printCss.indexOf('.receipt-photo-box img { height: 140px !important; max-height: 140px !important; }') >= 0 &&
      printCss.indexOf('.receipt-no-photo-box { height: 140px !important; max-height: 140px !important; }') >= 0 &&
      printCss.indexOf('.expense-group-card { border: 1.5px solid #000 !important; page-break-inside: avoid !important; break-inside: avoid !important; }') >= 0, null);

    /* accounting.js 를 로드 직전까지 실행한 회계 화면 (섹션 20 의 makeAcctDom 과 같은 구성) */
    const makeAcctDom2 = () => {
      const w = new JSDOM(read('index.html'), { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.scrollTo = function () {};
      w.EventSource = function () { return { addEventListener() {}, close() {} }; };
      w.print = function () {};
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      w.DEPT = '유초등부';
      w.DB_SUFFIX = '';
      w.CUR_USER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', mid: 'edit' } };
      w.permOf = (u, d) => { if (!u) return 'none'; const admin = u.role === 'owner' || u.role === 'admin' || u.role === 'subadmin'; if (admin && u.permAdmin !== true) return 'edit'; return (u.perms || {})[d === '중고등부' ? 'mid' : 'elem'] === 'edit' ? 'edit' : 'view'; };
      w.PHOTO_PLACEHOLDER_SRC = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
      w.sha256 = (s) => { let h = 0; const t = String(s); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
      w.toasts = [];
      w.CHDialog = { confirm: () => Promise.resolve(true), alert: () => Promise.resolve(), prompt: (m, d) => Promise.resolve(d), choice: (m, o) => Promise.resolve(o && o[0] ? o[0].value : null) };
      try { w.localStorage.clear(); } catch (e) {}
      const src = read('accounting.js');
      const cut = src.indexOf('\nloadFromLocalStorage();\n');
      const exporter = `
;window.__acct = {
  get state(){ return state; }, set state(v){ state = v; },
  renderReceiptsView
};`;
      w.eval(src.slice(0, cut) + exporter);
      w.showToast = function (m) { w.toasts.push(String(m)); };
      w.saveToFirebase = function () {};
      const st = w.__acct.state;
      st.selectedYearMonth = '2026-12';
      st.selectedDept = '유초등부';
      st.activeView = 'receipts';
      st.categories = [
        { id: 11, yearMonth: '2026-12', name: '간식비', budget: 100000, support: 0, reserve: 0 },
        { id: 12, yearMonth: '2026-12', name: '교재비', budget: 50000, support: 10000, reserve: 0 },
        { id: 13, yearMonth: '2026-11', name: '지난달 항목', budget: 20000, support: 0, reserve: 0 }
      ];
      st.expenses = [
        { id: 101, categoryId: 11, desc: '음료', amount: 23000, date: '2026-12-21', buyer: '본인', status: 'self', receiptImgs: [], receiptImg: '' },
        { id: 102, categoryId: 11, desc: '초콜릿', amount: 5000, date: '2026-12-22', buyer: '최성영', receiptImgs: ['@img:a'], receiptImg: '@img:a' },
        { id: 103, categoryId: 11, desc: '과자', amount: 12000, date: '2026-12-20', buyer: '김로운', receiptImgs: ['@img:b', '@img:c'] },
        { id: 104, categoryId: 11, desc: '문구', amount: 34000, date: '2026-12-19', buyer: '최성영', receiptImgs: ['@img:d', '@img:e', '@img:f', '@img:g'] },
        { id: 201, categoryId: 12, desc: '워크북', amount: 18000, date: '2026-12-18', buyer: '최성영', receiptImgs: ['@img:h'] },
        { id: 301, categoryId: 13, desc: '지난달 지출', amount: 8000, date: '2026-11-10', buyer: '최성영', receiptImgs: [] }
      ];
      return w;
    };
    const itxt = (e) => (e ? String(e.innerText == null ? '' : e.innerText) : '');
    {
      const w = makeAcctDom2();
      const D = w.document;
      w.__acct.renderReceiptsView(); await tick(20);
      const root = D.getElementById('receiptGridContainer');
      const groups = Array.from(root.querySelectorAll('.receipt-category-group'));
      const titles = groups.map((g) => { const b = g.querySelector('.receipt-category-title-bar'); return itxt(b) || txt(b); });
      ok('1226-12 (1-1) 항목 2개가 각각 제목 바로 구분된다(지난달 항목 제외)', groups.length === 2 && titles[0].indexOf('항목: 간식비 (4개 지출건 / 영수증 첨부 7장 · 미첨부 1건 / 소계: ₩ 74,000)') >= 0 && titles[1].indexOf('항목: 교재비 (1개 지출건 / 영수증 첨부 1장 / 소계: ₩ 18,000)') >= 0, titles);
      const grids = groups.map((g) => g.querySelector('.receipt-cards-grid'));
      const g11 = Array.from(grids[0].children), g12 = Array.from(grids[1].children);
      ok('1226-12 (1-2) 간식비: 미첨부(0장)1 + 1장1 + 2장2 + 4장4 = 8칸이 한 그리드에 연달아 나열', g11.length === 8 && g12.length === 1, { g11: g11.length, g12: g12.length });
      const allCards = Array.from(root.querySelectorAll('.expense-group-card'));
      ok('1226-12 (1-3) 모든 카드는 span-two·span-full 없이 expense-group-card 1칸', allCards.length === 9 && allCards.every((c) => c.className.indexOf('span-') < 0) && allCards.every((c) => c.classList.contains('expense-group-card')), allCards.map((c) => c.className));
      const ids = g11.map((c) => c.getAttribute('data-expense-id'));
      const idx = g11.map((c) => Number(c.getAttribute('data-slot-index')));
      const cnt = g11.map((c) => Number(c.getAttribute('data-slot-count')));
      ok('1226-12 (1-4) 슬롯 순서: 101(미첨부) → 102 → 103(1/2,2/2) → 104(1/4..4/4) 로 끊김 없이 이어진다', ids.join('|') === '101|102|103|103|104|104|104|104' && idx.join('|') === '0|0|0|1|0|1|2|3' && cnt.join('|') === '0|1|2|2|4|4|4|4', { ids, idx, cnt });
      ok('1226-12 (1-5) 카드마다 사진 1칸 또는 미첨부 1칸만 들어 있다(한 카드에 사진 2장 이상 없음)', g11.every((c) => { const p = c.querySelectorAll('.receipt-photo-box').length, n = c.querySelectorAll('.receipt-no-photo-box').length; return (p === 1 && n === 0) || (p === 0 && n === 1); }), g11.map((c) => c.querySelectorAll('.receipt-photo-box').length));
      ok('1226-12 (1-6) 사진 카드는 모두 1열 그리드(cols-1)이고 cols-2/cols-3/span 을 쓰지 않는다', Array.from(root.querySelectorAll('.expense-photos-grid')).every((g) => g.classList.contains('cols-1') && !g.classList.contains('cols-2') && !g.classList.contains('cols-3')), null);
      const noPhoto = g11[0];
      ok('1226-12 (1-7) 영수증 0장 지출건도 누락 없이 1칸 "영수증 미첨부" 카드로 나열', !!noPhoto.querySelector('.receipt-no-photo-box') && txt(noPhoto).indexOf('영수증 미첨부') >= 0 && txt(noPhoto.querySelector('.expense-title-text')) === '[간식비] 음료' && txt(noPhoto.querySelector('.expense-meta-info')).indexOf('첨부: 미첨부') >= 0, txt(noPhoto));
      const c103 = g11.slice(2, 4), c104 = g11.slice(4, 8);
      ok('1226-12 (1-8) 2장 지출건: 각 슬롯 헤더에 영수증 1/2 · 2/2 배지', txt(c103[0].querySelector('.expense-slot-badge')) === '영수증 1/2' && txt(c103[1].querySelector('.expense-slot-badge')) === '영수증 2/2', c103.map((c) => txt(c.querySelector('.expense-slot-badge'))));
      ok('1226-12 (1-9) 4장 지출건: 각 슬롯 헤더에 영수증 1/4~4/4 배지', c104.map((c) => txt(c.querySelector('.expense-slot-badge'))).join('|') === '영수증 1/4|영수증 2/4|영수증 3/4|영수증 4/4', c104.map((c) => txt(c.querySelector('.expense-slot-badge'))));
      ok('1226-12 (1-10) 1장 지출건에는 슬롯 배지 없음 · 사진 배지는 "영수증 증빙 (1장)"', !g11[1].querySelector('.expense-slot-badge') && txt(g11[1].querySelector('.receipt-photo-badge')) === '영수증 증빙 (1장)' && !g12[0].querySelector('.expense-slot-badge'), txt(g11[1].querySelector('.receipt-photo-badge')));
      ok('1226-12 (1-11) 2번째 장부터 "동일건 i/N" 태그 + 금액은 "동일건 총액" · 첫 장은 "지출액" · 사진 카드에는 첨부 표시 없음(배지로 장수 표시)' ,
        txt(c103[0].querySelector('.expense-same-tag')) === '' && txt(c103[1].querySelector('.expense-same-tag')) === '동일건 2/2' &&
        txt(c104[3].querySelector('.expense-same-tag')) === '동일건 4/4' &&
        txt(c103[0].querySelector('.expense-amount-badge')) === '지출액: ₩ 12,000' && txt(c103[1].querySelector('.expense-amount-badge')) === '동일건 총액: ₩ 12,000' &&
        txt(c104[0].querySelector('.expense-amount-badge')) === '지출액: ₩ 34,000' && txt(c104[2].querySelector('.expense-amount-badge')) === '동일건 총액: ₩ 34,000' &&
        txt(c103[0].querySelector('.expense-meta-info')).indexOf('첨부:') < 0 && txt(c103[1].querySelector('.expense-meta-info')).indexOf('첨부:') < 0, c103.map((c) => txt(c.querySelector('.expense-amount-badge'))));
      ok('1226-12 (1-12) 모든 슬롯 헤더에 적요·일자·결제자·금액이 있다(페이지가 넘어가도 슬롯만으로 식별)',
        allCards.every((c) => { const t = txt(c.querySelector('.expense-title-text')), m = txt(c.querySelector('.expense-meta-info')), a = txt(c.querySelector('.expense-amount-badge')); return t.indexOf('[') === 0 && m.indexOf('일자:') >= 0 && m.indexOf('결제자:') >= 0 && a.indexOf('₩') >= 0; }), null);
      const photoBoxes = Array.from(root.querySelectorAll('.receipt-photo-box'));
      ok('1226-12 (1-13) 사진 클릭 확대(openPhotoBox) 그대로 · 슬롯마다 자기 사진 1장(data-img) · 다중은 제목에 (i/N)',
        typeof w.openPhotoBox === 'function' && photoBoxes.length === 8 && photoBoxes.every((b) => b.getAttribute('onclick') === 'openPhotoBox(this)' && !!b.getAttribute('data-img')) &&
        photoBoxes[1].getAttribute('data-img') === '@img:b' && photoBoxes[2].getAttribute('data-img') === '@img:c' &&
        photoBoxes[1].getAttribute('data-title') === '[간식비] 과자 (1/2)' && photoBoxes[2].getAttribute('data-title') === '[간식비] 과자 (2/2)' &&
        photoBoxes[0].getAttribute('data-title') === '[간식비] 초콜릿', photoBoxes.map((b) => b.getAttribute('data-title')));
      ok('1226-12 (1-14) hydratePhotoSlots(container, ...) 연동 유지 — 사진 슬롯 data-photo-ref 8개', root.querySelectorAll('img[data-photo-ref]').length === 8 && acctSrc.indexOf("hydratePhotoSlots(container, { eager: state.activeView === 'receipts' });") >= 0, root.querySelectorAll('img[data-photo-ref]').length);
    }
  }


  /* --- 29) 1226-13: 교사 출석 세션 3종(수요교제 · 주일교제[오후] · 주일학교[오전]) — 키(_pm) 분리·독립 체크·출석현황 4필터·날짜 점프 --- */
  {
    const tjs = read('teachers.js'), hcss = read('hub.css'), htmlSrc = read('index.html'), swSrc = read('sw.js');
    const flatH = hcss.replace(/\s+/g, ' ');
    ok('1226-13 (0-1) 캐시 버전 1226-13 (index.html ?v= 전부 · sw.js VERSION)', /var VERSION = "1226-13"/.test(swSrc) && /\?v=1226-13/.test(htmlSrc) && !/\?v=1226-12/.test(htmlSrc), null);
    ok('1226-13 (0-2) teachers.js: 세션 헬퍼 slotDate·slotType·attKey 와 키 접미사 _pm 분리',
      /function slotDate\(k\)/.test(tjs) && /function slotType\(k\)/.test(tjs) && /function attKey\(day2, wk2\)/.test(tjs) && /wk2 \+ '_pm'/.test(tjs), null);
    ok('1226-13 (0-3) CSS: 세션 3버튼·출석현황 4버튼·그래프 4버튼·달력 보기 4버튼 그리드 + 좁은 화면은 세션/부서 두 줄',
      flatH.indexOf('.ch-tchr-day { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));') >= 0 &&
      flatH.indexOf('.ch-tchr-mf { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));') >= 0 &&
      flatH.indexOf('.ch-tchr-gsel { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));') >= 0 &&
      flatH.indexOf('.ch-tchr-pvseg { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));') >= 0 &&
      flatH.indexOf('.ch-tchr-filtrow { display: grid; grid-template-columns: 1fr; gap: 6px; margin-bottom: 8px; }') >= 0 &&
      flatH.indexOf('@media (min-width: 641px) { .ch-tchr-filtrow { grid-template-columns: 3fr 2fr; gap: 8px; } }') >= 0, null);
    ok('1226-13 (0-4) 주일교제 키는 같은 주일 날짜에 _pm — 기존 날짜 키(수요교제·주일학교)는 그대로 보존',
      /return day2 === 'wed' \? addDays\(wk2, -4\) : day2 === 'sun_pm' \? wk2 \+ '_pm' : wk2;/.test(tjs) && /replace\(\/_pm\$\/, ''\)/.test(tjs), null);

    const TE = {
      _init: 1,
      tk1: { dept: 'kinder', grade: '3세반', name: '김유치' },
      tk2: { dept: 'kinder', grade: '보조교사', name: '김로운' },
      te3: { dept: 'elem', grade: '3학년', name: '위하영' },
      te7: { dept: 'elem', grade: '5,6학년(남)', name: '손탁안' }
    };
    const wOwner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', scope: 'all', perms: { elem: 'edit', student: 'edit', teacher: 'edit' } };
    const mkDb = (att, absn, off) => {
      const d = baseDb();
      d.church_teachers = clone(TE); d.church_classes = clone(CLASSES);
      d.church_teacher_att = clone(att || {}); d.church_teacher_absn = clone(absn || {}); d.church_teacher_off = clone(off || {});
      return d;
    };
    const cardOf = (body, tid) => body.querySelector('.ch-tchr-card[data-tid="' + tid + '"]');
    const stBtn = (card, label) => Array.from(card.querySelectorAll('.ch-tchr-st .ch-btn')).find((b) => txt(b) === label);

    /* (1) 출석체크: 세션 세그먼트 라벨·순서·title/aria-label·요약 제목·같은 주일 주간 이동 */
    {
      const w = makeDom({ db: mkDb() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, clone(wOwner), ''); await tick(200);
      btn(body, '출석체크').click(); await tick(120);
      const dayBtns = Array.from(body.querySelectorAll('.ch-tchr-day .ch-btn'));
      ok('1226-13 (1-1) 출석체크 세션 세그먼트: 수요교제|주일교제|주일학교 순서', dayBtns.map(txt).join('|') === '수요교제|주일교제|주일학교', dayBtns.map(txt));
      const tips = dayBtns.map((b) => b.title), arias = dayBtns.map((b) => b.getAttribute('aria-label'));
      ok('1226-13 (1-2) title·aria-label: 수요 교사모임 (교제) · 주일 교사모임 (오후) · 주일 교회학교 (오전)',
        tips.join('|') === '수요 교사모임 (교제)|주일 교사모임 (오후)|주일 교회학교 (오전)' && arias.join('|') === tips.join('|'), { tips, arias });
      ok('1226-13 (1-3) 기본 진입(금요일)은 주일학교(오전) — 12월 20일(일) · 요약 제목 "주일학교 (오전) 출석"',
        txt(body.querySelector('.ch-tchr-day .ch-btn.primary')) === '주일학교' && txt(body.querySelector('.ch-drow-lab')).indexOf('12월 20일(일)') >= 0 && txt(body).indexOf('주일학교 (오전) 출석') >= 0,
        { on: txt(body.querySelector('.ch-tchr-day .ch-btn.primary')), lab: txt(body.querySelector('.ch-drow-lab')) });
      dayBtns[1].click(); await tick(100);
      ok('1226-13 (1-4) 주일교제 선택: 같은 주일(12/20) · 요약 제목 "주일교제 (오후 교사모임) 출석" · 날짜 입력값에 접미사 없음',
        txt(body.querySelector('.ch-tchr-day .ch-btn.primary')) === '주일교제' && txt(body).indexOf('주일교제 (오후 교사모임) 출석') >= 0 && txt(body.querySelector('.ch-drow-lab')).indexOf('12월 20일(일)') >= 0 && body.querySelector('.ch-drow-inp').value === '2026-12-20',
        txt(body).slice(0, 120));
      dayBtns[0].click(); await tick(100);
      ok('1226-13 (1-5) 수요교제 선택: 그 주 수요일(12/16) · 요약 제목 "수요교제 출석"',
        txt(body.querySelector('.ch-tchr-day .ch-btn.primary')) === '수요교제' && txt(body).indexOf('수요교제 출석') >= 0 && txt(body.querySelector('.ch-drow-lab')).indexOf('12월 16일(수)') >= 0,
        txt(body).slice(0, 120));
      Array.from(body.querySelectorAll('.ch-tchr-day .ch-btn')).find((b) => txt(b) === '주일학교').click(); await tick(80);
      body.querySelector('.ch-drow-next').click(); await tick(100);
      const sunNext = txt(body.querySelector('.ch-drow-lab'));
      Array.from(body.querySelectorAll('.ch-tchr-day .ch-btn')).find((b) => txt(b) === '주일교제').click(); await tick(100);
      const pmNext = txt(body.querySelector('.ch-drow-lab'));
      ok('1226-13 (1-6) 다음 주 이동: 주일학교·주일교제 모두 같은 주일(12/27)을 가리킨다', sunNext.indexOf('12월 27일(일)') >= 0 && pmNext.indexOf('12월 27일(일)') >= 0, { sunNext, pmNext });
      const dinp = body.querySelector('.ch-drow-inp');
      dinp.value = '2026-12-13'; dinp.dispatchEvent(new w.Event('change')); await tick(100);
      ok('1226-13 (1-7) 날짜 선택: 주일교제 상태에서 12/13(일)을 고르면 같은 주일로 이동',
        txt(body.querySelector('.ch-drow-lab')).indexOf('12월 13일(일)') >= 0 && txt(body.querySelector('.ch-tchr-day .ch-btn.primary')) === '주일교제', txt(body.querySelector('.ch-drow-lab')));
    }

    /* (2) 같은 주일 독립 체크·사유·미진행·초기화: 2026-12-20_pm(주일교제) ↔ 2026-12-20(주일학교)
       1226-26: 출석 잠금 규칙(미래 날 잠김) 때문에 이 블록은 2026-12-20(주일) 당일로 고정한다 */
    {
      const w = makeDom({ db: mkDb(), now: '2026-12-20T12:00:00+09:00' });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, clone(wOwner), ''); await tick(200);
      btn(body, '출석체크').click(); await tick(120);
      const segBtn = (t) => Array.from(body.querySelectorAll('.ch-tchr-day .ch-btn')).find((b) => txt(b) === t);
      segBtn('주일교제').click(); await tick(100);
      stBtn(cardOf(body, 'te3'), '✅ 참석').click(); await tick(120);
      ok('1226-13 (2-1) 주일교제 참석 → att["2026-12-20_pm"].te3="p" · 주일학교 키에는 쓰지 않음',
        (w.__db.church_teacher_att['2026-12-20_pm'] || {}).te3 === 'p' && !w.__db.church_teacher_att['2026-12-20'], w.__db.church_teacher_att);
      segBtn('주일학교').click(); await tick(100);
      ok('1226-13 (2-2) 주일학교 탭의 te3 은 미체크(주일교제 기록과 분리)',
        !!cardOf(body, 'te3') && cardOf(body, 'te3').className.indexOf(' p') < 0 && !Array.from(cardOf(body, 'te3').querySelectorAll('.ch-tchr-st .ch-btn')).some((b) => b.className.indexOf('on-p') >= 0), cardOf(body, 'te3') && cardOf(body, 'te3').className);
      stBtn(cardOf(body, 'te3'), '⏰ 지각').click(); await tick(120);
      const why3 = cardOf(body, 'te3').querySelector('.ch-tchr-why');
      if (why3) { why3.value = '교통'; why3.dispatchEvent(new w.Event('change')); } await tick(100);
      ok('1226-13 (2-3) 주일학교 지각+사유 → att["2026-12-20"].te3="l" · absn["2026-12-20"].te3="교통", 주일교제 기록은 그대로 p',
        w.__db.church_teacher_att['2026-12-20'].te3 === 'l' && w.__db.church_teacher_absn['2026-12-20'].te3 === '교통' && w.__db.church_teacher_att['2026-12-20_pm'].te3 === 'p' && !w.__db.church_teacher_absn['2026-12-20_pm'],
        { att: w.__db.church_teacher_att, absn: w.__db.church_teacher_absn });
      segBtn('주일교제').click(); await tick(100);
      ok('1226-13 (2-4) 주일교제로 돌아오면 te3 참석 그대로 · 지각 사유칸 없음',
        Array.from(cardOf(body, 'te3').querySelectorAll('.ch-tchr-st .ch-btn')).some((b) => b.className.indexOf('on-p') >= 0) && !cardOf(body, 'te3').querySelector('.ch-tchr-why'), cardOf(body, 'te3').className);
      stBtn(cardOf(body, 'te7'), '❌ 결석').click(); await tick(120);
      const why7 = cardOf(body, 'te7').querySelector('.ch-tchr-why');
      if (why7) { why7.value = '오후 사정'; why7.dispatchEvent(new w.Event('change')); } await tick(100);
      ok('1226-13 (2-5) 주일교제 결석+사유 → absn["2026-12-20_pm"].te7="오후 사정" (주일학교 키와 별개)',
        (w.__db.church_teacher_absn['2026-12-20_pm'] || {}).te7 === '오후 사정' && !(w.__db.church_teacher_absn['2026-12-20'] || {}).te7, w.__db.church_teacher_absn);
      btn(body, '교사모임 미진행으로 표시').click(); await tick(120);
      ok('1226-13 (2-6) 미진행 표시는 주일교제 키("2026-12-20_pm")에만 저장', w.__db.church_teacher_off['2026-12-20_pm'] === true && !w.__db.church_teacher_off['2026-12-20'], w.__db.church_teacher_off);
      ok('1226-13 (2-7) 미진행 표시된 주일교제는 카드 잠금 + "교사모임 미진행" 안내',
        txt(body).indexOf('🚫 교사모임 미진행') >= 0 && cardOf(body, 'te3').className.indexOf('off') >= 0, cardOf(body, 'te3').className);
      segBtn('주일학교').click(); await tick(100);
      ok('1226-13 (2-8) 주일학교 탭은 미진행 아님(잠금·안내 없음) · te3 지각 유지',
        cardOf(body, 'te3').className.indexOf('off') < 0 && txt(body).indexOf('🚫 교사모임 미진행') < 0 && Array.from(cardOf(body, 'te3').querySelectorAll('.ch-tchr-st .ch-btn')).some((b) => b.className.indexOf('on-l') >= 0), cardOf(body, 'te3').className);
      segBtn('주일교제').click(); await tick(100);
      btn(body, '교사모임 미진행 (누르면 해제)').click(); await tick(120);
      ok('1226-13 (2-9) 미진행 해제 → off["2026-12-20_pm"] 삭제(주일학교 키는 원래 없음)', !w.__db.church_teacher_off['2026-12-20_pm'] && !w.__db.church_teacher_off['2026-12-20'], w.__db.church_teacher_off);
      btn(body, '출석 초기화').click(); await tick(140);
      ok('1226-13 (2-10) 주일교제 출석 초기화 → _pm 기록만 지워지고 주일학교 기록(te3 지각·사유)은 유지',
        Object.keys(w.__db.church_teacher_att['2026-12-20_pm'] || {}).length === 0 && Object.keys(w.__db.church_teacher_absn['2026-12-20_pm'] || {}).length === 0 &&
        w.__db.church_teacher_att['2026-12-20'].te3 === 'l' && w.__db.church_teacher_absn['2026-12-20'].te3 === '교통',
        { pmAtt: w.__db.church_teacher_att['2026-12-20_pm'], sunAtt: w.__db.church_teacher_att['2026-12-20'] });
      stBtn(cardOf(body, 'te3'), '✅ 참석').click(); await tick(120);
      stBtn(cardOf(body, 'te3'), '✅ 참석').click(); await tick(120);
      ok('1226-13 (2-11) 같은 버튼을 다시 누르면 _pm 체크만 해제(주일학교 지각은 그대로)',
        Object.keys(w.__db.church_teacher_att['2026-12-20_pm'] || {}).length === 0 && w.__db.church_teacher_att['2026-12-20'].te3 === 'l',
        { pmAtt: w.__db.church_teacher_att['2026-12-20_pm'], sunAtt: w.__db.church_teacher_att['2026-12-20'] });
    }

    /* (3) 출석현황 4필터 집계: 전체 · 수요교제 · 주일교제 · 주일학교 */
    {
      const db = mkDb(
        { '2026-12-16': { te3: 'p', tk1: 'p', tk2: 'p' }, '2026-12-20': { te3: 'l', te7: 'a', tk1: 'p', tk2: 'p' }, '2026-12-20_pm': { te3: 'p', te7: 'a', tk1: 'a', tk2: 'p' } },
        { '2026-12-16': { te7: '' }, '2026-12-20': { te3: '', te7: '병원' }, '2026-12-20_pm': { te7: '오후 사정', tk1: '' } },
        { '2026-12-23': true, '2026-12-27_pm': '오후 교사모임 없음' }
      );
      const w = makeDom({ db });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, clone(wOwner), ''); await tick(200);
      btn(body, '출석현황').click(); await tick(160);
      const mfBtns = Array.from(body.querySelectorAll('.ch-tchr-mf .ch-btn'));
      ok('1226-13 (3-1) 출석현황 필터 4개: 전체|수요교제|주일교제|주일학교', mfBtns.map(txt).join('|') === '전체|수요교제|주일교제|주일학교', mfBtns.map(txt));
      const st = () => txt(body);
      ok('1226-13 (3-2) 전체: 기록된 모임 3회(수요교제 1 · 주일교제 1 · 주일학교 1) · 참석 7 · 지각 1 · 결석 4 · 출석률 67%',
        st().indexOf('기록된 모임 3회 (수요교제 1 · 주일교제 1 · 주일학교 1) · 참석 7 · 지각 1 · 결석 4') >= 0 && st().indexOf('출석률 67%') >= 0, st().slice(0, 240));
      ok('1226-13 (3-3) 전체 미진행 2회 제외: 12/23(수) · 12/27(일) 주일교제',
        st().indexOf('🚫 교사모임 미진행 2회 제외: 12/23(수), 12/27(일) 주일교제') >= 0, st().slice(0, 320));
      const gselBtns = () => Array.from(body.querySelectorAll('.ch-tchr-gsel .ch-btn')).map(txt);
      ok('1226-13 (3-4) 그래프 보기 4개: 전체|수요교제|주일교제|주일학교', gselBtns().join('|') === '전체|수요교제|주일교제|주일학교', gselBtns());
      mfBtns.find((b) => txt(b) === '수요교제').click(); await tick(140);
      ok('1226-13 (3-5) 수요교제 필터: 1회 · 참석 3 · 지각 0 · 결석 1 · 출석률 75% · 미진행 1회(12/23)',
        st().indexOf('교사 출석 현황 · 수요교제') >= 0 && st().indexOf('기록된 모임 1회 (수요교제 1 · 주일교제 0 · 주일학교 0) · 참석 3 · 지각 0 · 결석 1') >= 0 && st().indexOf('출석률 75%') >= 0 && st().indexOf('미진행 1회 제외: 12/23(수)') >= 0, st().slice(0, 240));
      mfBtns.find((b) => txt(b) === '주일교제').click(); await tick(140);
      ok('1226-13 (3-6) 주일교제 필터: 1회 · 참석 2 · 지각 0 · 결석 2 · 출석률 50% · 미진행 12/27(일) 주일교제',
        st().indexOf('교사 출석 현황 · 주일교제') >= 0 && st().indexOf('기록된 모임 1회 (수요교제 0 · 주일교제 1 · 주일학교 0) · 참석 2 · 지각 0 · 결석 2') >= 0 && st().indexOf('출석률 50%') >= 0 && st().indexOf('미진행 1회 제외: 12/27(일) 주일교제') >= 0, st().slice(0, 240));
      mfBtns.find((b) => txt(b) === '주일학교').click(); await tick(140);
      ok('1226-13 (3-7) 주일학교 필터: 1회 · 참석 2 · 지각 1 · 결석 1 · 출석률 75% · 미진행 없음',
        st().indexOf('교사 출석 현황 · 주일학교') >= 0 && st().indexOf('기록된 모임 1회 (수요교제 0 · 주일교제 0 · 주일학교 1) · 참석 2 · 지각 1 · 결석 1') >= 0 && st().indexOf('출석률 75%') >= 0 && st().indexOf('🚫 교사모임 미진행') < 0, st().slice(0, 240));
      mfBtns.find((b) => txt(b) === '전체').click(); await tick(140);
      ok('1226-13 (3-8) 전체 필터로 돌아오면 다시 3회·참석 7·지각 1·결석 4',
        st().indexOf('기록된 모임 3회 (수요교제 1 · 주일교제 1 · 주일학교 1) · 참석 7 · 지각 1 · 결석 4') >= 0, st().slice(0, 200));
      /* 그래프 보기 버튼: 주일교제만 고르면 그 보기 제목으로 */
      Array.from(body.querySelectorAll('.ch-tchr-gsel .ch-btn')).find((b) => txt(b) === '주일교제').click(); await tick(140);
      const gsec = () => body.querySelector('.ch-tchr-gsel').closest('div[style*="border-left"]');
      ok('1226-13 (3-9) 그래프 주일교제만: 제목 "출석 인원 · 주일교제" · 주일교제별 막대', txt(gsec()).indexOf('출석 인원 · 주일교제') >= 0 && txt(gsec()).indexOf('주일교제별') >= 0, txt(gsec()).slice(0, 160));
      Array.from(body.querySelectorAll('.ch-tchr-gsel .ch-btn')).find((b) => txt(b) === '주일학교').click(); await tick(140);
      ok('1226-13 (3-10) 그래프 주일학교만: 제목 "출석 인원 · 주일학교" · 주일학교별 막대', txt(gsec()).indexOf('출석 인원 · 주일학교') >= 0 && txt(gsec()).indexOf('주일학교별') >= 0, txt(gsec()).slice(0, 160));
    }

    /* (4) 사유 목록·개인 달력에서 주일교제 날짜 클릭 → day='sun_pm' 이동 + 안내 바에 주일교제 */
    {
      const db = mkDb(
        { '2026-12-16': { te3: 'p' }, '2026-12-20': { te3: 'p', te7: 'l' }, '2026-12-20_pm': { te3: 'p', te7: 'a', tk2: 'l' } },
        { '2026-12-20': { te7: '지각 사유' }, '2026-12-20_pm': { te7: '오후 사정', tk2: '오후 늦음' } },
        {}
      );
      const w = makeDom({ db, now: '2026-12-20T12:00:00+09:00' });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, clone(wOwner), ''); await tick(200);
      btn(body, '출석현황').click(); await tick(160);
      const absRow = Array.from(body.querySelectorAll('.ch-tchr-dlink')).find((d) => txt(d.parentNode).indexOf('오후 사정') >= 0);
      ok('1226-13 (4-1) 사유 목록: 같은 12/20(일)의 주일학교 지각과 주일교제 결석이 주일교제 배지로 구분된다',
        !!absRow && txt(absRow.parentNode).indexOf('12/20(일)') >= 0 && txt(absRow.parentNode).indexOf('주일교제') >= 0 && txt(absRow.parentNode).indexOf('❌ 결석') >= 0,
        absRow && txt(absRow.parentNode));
      absRow.click(); await tick(140);
      const jumpBar = body.querySelector('.ch-tchr-jump');
      ok('1226-13 (4-2) 주일교제 사유 날짜 클릭 → 주일교제 세그먼트 활성 · 안내 바에 "주일교제 (오후 교사모임) 출석체크를 수정합니다"',
        txt(body.querySelector('.ch-tchr-day .ch-btn.primary')) === '주일교제' && !!jumpBar && txt(jumpBar).indexOf('12월 20일(일)') >= 0 && txt(jumpBar).indexOf('주일교제 (오후 교사모임) 출석체크를 수정합니다') >= 0 && txt(body).indexOf('주일교제 (오후 교사모임) 출석') >= 0,
        jumpBar && txt(jumpBar));
      ok('1226-13 (4-3) 이동한 날의 주일교제 상태: 손탁안 결석·사유 "오후 사정" · 김로운 지각',
        cardOf(body, 'te7') && cardOf(body, 'te7').className.indexOf(' a') >= 0 && cardOf(body, 'tk2').className.indexOf(' l') >= 0 && (cardOf(body, 'te7').querySelector('.ch-tchr-why') || {}).value === '오후 사정',
        cardOf(body, 'te7') && cardOf(body, 'te7').className);
      /* 개인 달력 */
      btn(body, '출석현황').click(); await tick(140);
      const tr = Array.from(body.querySelectorAll('.ch-tchr-tb tr.row-link')).find((r) => txt(r).indexOf('위하영') >= 0);
      ok('1226-13 (4-4) 교사별 연간 출석 표에 위하영 행이 있다', !!tr, null);
      tr.click(); await tick(140);
      const pv = Array.from(w.document.querySelectorAll('.ch-tchr-pvseg .ch-btn'));
      ok('1226-13 (4-5) 개인 달력 보기 4개: 전체|수요교제|주일교제|주일학교', pv.map(txt).join('|') === '전체|수요교제|주일교제|주일학교', pv.map(txt));
      const cellSun = w.document.querySelector('.ch-tchr-dcell[data-key="2026-12-20"]');
      const cellPm = w.document.querySelector('.ch-tchr-dcell[data-key="2026-12-20_pm"]');
      ok('1226-13 (4-6) 12월 달력에 같은 주일의 오전(주일학교 · 2026-12-20)과 오후(주일교제 · 2026-12-20_pm) 칸이 각각 있다',
        !!cellSun && !!cellPm && txt(cellSun).indexOf('오전') >= 0 && txt(cellPm).indexOf('오후') >= 0 && cellPm.title.indexOf('주일교제') >= 0, { sun: cellSun && cellSun.title, pm: cellPm && cellPm.title });
      pv.find((b) => txt(b) === '주일교제').click(); await tick(100);
      const pmCells = Array.from(w.document.querySelectorAll('.ch-tchr-dcell'));
      ok('1226-13 (4-7) 개인 달력 주일교제 보기: 주일 오후(_pm) 칸만 보이고 주일학교·수요교제 칸은 없다',
        pmCells.length > 0 && pmCells.every((c) => /_pm$/.test(c.getAttribute('data-key') || '')) && !!w.document.querySelector('.ch-tchr-dcell[data-key="2026-12-20_pm"]') && !w.document.querySelector('.ch-tchr-dcell[data-key="2026-12-20"]'),
        pmCells.slice(0, 4).map((c) => c.getAttribute('data-key')));
      const pm20 = w.document.querySelector('.ch-tchr-dcell[data-key="2026-12-20_pm"]') || w.document.querySelector('.ch-tchr-dcell[data-key="2026-12-13_pm"]');
      pm20.click(); await tick(140);
      const jb2 = body.querySelector('.ch-tchr-jump');
      ok('1226-13 (4-8) 개인 달력 주일교제 칸 클릭 → 창 닫힘 · day=주일교제로 이동 · 안내 바에 주일교제',
        !w.document.querySelector('.ch-tchr-ycal') && txt(body.querySelector('.ch-tchr-day .ch-btn.primary')) === '주일교제' && !!jb2 && txt(jb2).indexOf('주일교제 (오후 교사모임) 출석체크를 수정합니다') >= 0 && txt(jb2).indexOf('위하영') >= 0,
        jb2 && txt(jb2));
    }
  }

  /* --- 29) 1226-15: 학생현황 ↔ 생활기록부(생기부) 부모·보호자 번호 양방향 연동 --- */
  {
    const src = read('students.js'), hcss = read('hub.css'), html = read('index.html'), sw = read('sw.js');
    ok('1226-15 (0-1) 캐시 버전 1226-15 (index.html ?v= 전부 · sw.js VERSION)', /var VERSION = "1226-15"/.test(sw) && /\?v=1226-15/.test(html) && !/\?v=1226-14/.test(html), null);
    ok('1226-15 (0-2) students.js: RECORD_OPEN_ALL_TEACHERS 기본값 false 유지(권한 정책 그대로)', /var RECORD_OPEN_ALL_TEACHERS = false;/.test(src), null);
    ok('1226-15 (0-3) CSS: 출처 배지(.ch-ph-src) · 빌려온 칸(.ch-ph-borrowed) · 안내(.ch-rec-borrow)', /\.ch-ph-src\s*\{/.test(hcss) && /\.ch-ph-borrowed/.test(hcss) && /\.ch-rec-borrow\s*\{/.test(hcss), null);

    const owner = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', student: 'edit' } };
    const teacher7 = { key: 'u_t7', name: '손탁안', role: 'teacher', tid: 'te7', dept: '초등부', perms: { elem: 'edit', student: 'edit' } };
    const viewer = { key: 'u_v', name: '보기교사', role: 'viewer', dept: '초등부' };
    const db1226_15 = () => {
      const d = baseDb();
      d.church_stu_elem = clone(d.church_stu_elem);
      d.church_stu_elem.s1 = { name: '이예승', grade: '3학년', cid: 'c1', teacher: '위하영', mphone: '010-6666-6666' };
      d.church_stu_elem.s2 = { name: '김은후', grade: '5,6학년(남)', cid: 'c2', teacher: '손탁안', fphone: '010-3333-3333', mphone: '010-5555-5555' };
      d.church_stu_elem.s3 = { name: '이상한', grade: '졸업', teacher: '없는사람' };
      d.church_record_elem = {
        s1: { gender: '남', family: [
          { rel: '부', name: '이아빠', birth: '', saved: 'o', phone: '010-1111-1111', note: '' },
          { rel: '모', name: '이엄마', birth: '', saved: 'o', phone: '', note: '' }
        ], grades: {} },
        s2: { gender: '남', family: [
          { rel: '부', name: '김아빠', birth: '', saved: 'o', phone: '010-9999-9999', note: '' },
          { rel: '형', name: '김형', birth: '', saved: '', phone: '010-7777-7777', note: '' }
        ], grades: {} },
        s3: { gender: '여', family: [{ rel: '조모', name: '할머니', birth: '', saved: 'o', phone: '010-8888-8888', note: '' }], grades: {} }
      };
      d.church_record_kinder = {};
      return d;
    };
    const cardOf = (root, nm) => Array.from(root.querySelectorAll('.ch-stu-card')).find((c) => txt(c).indexOf(nm) >= 0);
    const recBtnOf = (card) => card ? Array.from(card.querySelectorAll('button')).find((b) => txt(b).indexOf('생활기록부') >= 0) : null;
    const telHref = (card, num) => Array.from(card.querySelectorAll('a')).some((a) => a.getAttribute('href') === 'tel:' + num.replace(/[^0-9]/g, ''));

    /* [1] 학생현황 번호 없음 + 생기부 부모 번호 있음 → 카드에 생기부 번호 표시 + 생기부 배지 + 전화/문자 링크 */
    {
      const w = makeDom({ db: db1226_15() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'elem'); await tick(180);
      btn(body, '학생 명단').click(); await tick(140);
      const c1 = cardOf(body, '이예승');
      ok('1226-15 (1-1) 이예승 카드: 생기부 부 번호 010-1111-1111 표시 + 「생기부」 배지',
        !!c1 && txt(c1).indexOf('010-1111-1111') >= 0 && Array.from(c1.querySelectorAll('.ch-ph-src')).some((b) => txt(b) === '생기부') && !!c1.querySelector('.ch-stu-par .ch-ph-src'), c1 && txt(c1));
      ok('1226-15 (1-2) 이예승 카드: 생기부 부 번호로 tel: 링크 동작', !!c1 && telHref(c1, '010-1111-1111'), null);
      ok('1226-15 (1-3) 이예승 카드: 자기 모 번호 010-6666-6666 은 자기 번호 그대로(배지 없음)',
        !!c1 && txt(c1).indexOf('010-6666-6666') >= 0 && !Array.from(c1.querySelectorAll('.ch-stu-par')).find((d) => txt(d).indexOf('010-6666-6666') >= 0 && d.querySelector('.ch-ph-src')), c1 && txt(c1));
      const c3 = cardOf(body, '이상한');
      ok('1226-15 (1-4) 조모(보호자) 번호 010-8888-8888 → 카드에 「보호자」로 생기부 배지와 함께 표시',
        !!c3 && txt(c3).indexOf('010-8888-8888') >= 0 && txt(c3).indexOf('보호자') >= 0 && !!c3.querySelector('.ch-ph-src'), c3 && txt(c3));
      ok('1226-15 (1-5) 카드 표시만으로 DB 쓰기(PUT/PATCH/DELETE) 0건', w.__calls.filter((c) => c.m !== 'GET').length === 0, w.__calls.filter((c) => c.m !== 'GET'));
    }

    /* [2] 양쪽 다 있으면 자기 쪽 번호 우선 (학생현황 카드) */
    {
      const w = makeDom({ db: db1226_15() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'elem'); await tick(180);
      btn(body, '학생 명단').click(); await tick(140);
      const c2 = cardOf(body, '김은후');
      ok('1226-15 (2-1) 양쪽 다 있을 때 학생현황 카드는 자기 부 번호 010-3333-3333 우선 · 생기부 010-9999-9999 는 숨김',
        !!c2 && txt(c2).indexOf('010-3333-3333') >= 0 && txt(c2).indexOf('010-9999-9999') < 0 && !Array.from(c2.querySelectorAll('.ch-stu-par')).find((d) => txt(d).indexOf('010-3333-3333') >= 0 && d.querySelector('.ch-ph-src')), c2 && txt(c2));
      ok('1226-15 (2-2) 형제(형) 번호 010-7777-7777 은 부모 번호로 빌려오지 않는다', !!c2 && txt(c2).indexOf('010-7777-7777') < 0, c2 && txt(c2));
    }

    /* [3] 권한 없는 사용자(다른 분반 교사·보기 전용)에게는 생기부 번호 미노출 */
    {
      const w = makeDom({ db: db1226_15() });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(teacher7), 'elem'); await tick(180);
      btn(body, '학생 명단').click(); await tick(140);
      const pick = body.querySelector('.ch-stu-pick'); pick.value = ''; pick.dispatchEvent(new w.Event('change')); await tick(140);
      const c1 = cardOf(body, '이예승');
      ok('1226-15 (3-1) 다른 분반 교사(스위치 false): 이예승 카드에 생기부 010-1111-1111 미노출 · 🔒 생활기록부',
        !!c1 && txt(c1).indexOf('010-1111-1111') < 0 && !c1.querySelector('.ch-ph-src') && txt(recBtnOf(c1)) === '🔒 생활기록부', c1 && txt(c1));
      ok('1226-15 (3-2) 다른 분반 교사: 이예승의 자기 번호 010-6666-6666 은 그대로 보이고 생기부 번호는 없다',
        !!c1 && txt(c1).indexOf('010-6666-6666') >= 0 && txt(c1).indexOf('010-1111-1111') < 0, c1 && txt(c1));
      const c2 = cardOf(body, '김은후');
      ok('1226-15 (3-3) 자기 담당 반 학생(김은후)은 📄 생활기록부 · 자기 번호 우선 그대로', !!c2 && txt(recBtnOf(c2)) === '📄 생활기록부' && txt(c2).indexOf('010-3333-3333') >= 0 && txt(c2).indexOf('010-9999-9999') < 0, c2 && txt(c2));

      const bodyV = w.document.createElement('div'); w.document.body.appendChild(bodyV);
      w.CH.studentsView(bodyV, clone(viewer), 'elem'); await tick(180);
      btn(bodyV, '학생 명단').click(); await tick(140);
      const v1 = cardOf(bodyV, '이예승');
      ok('1226-15 (3-4) 보기 전용(viewer): 생기부 번호 미노출 · 🔒 생활기록부', !!v1 && txt(v1).indexOf('010-1111-1111') < 0 && txt(v1).indexOf('010-8888-8888') < 0 && txt(recBtnOf(v1)) === '🔒 생활기록부', v1 && txt(v1));
    }

    /* [4] 생활기록부 쪽: 부모 번호가 비어 있으면 학생현황 번호를 빌려 표시(입력 칸 + 학생현황 배지) · 저장해도 생기부 DB 에 새로 쓰지 않음 */
    {
      const w = makeDom({ db: db1226_15() });
      w.print = () => { w.__printed = (w.__printed || 0) + 1; };
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'elem'); await tick(180);
      btn(body, '학생 명단').click(); await tick(140);
      const c1 = cardOf(body, '이예승');
      recBtnOf(c1).click(); await tick(140);
      const ov = w.document.getElementById('chRecOverlay');
      ok('1226-15 (4-1) 생활기록부 팝업 열림', !!ov, null);
      const rows = ov ? Array.from(ov.querySelectorAll('.ch-rec-fam')) : [];
      const rF = rows[0], rM = rows[1];
      const inpF = rF ? rF.querySelector('input[type=tel]') : null;
      const inpM = rM ? rM.querySelector('input[type=tel]') : null;
      ok('1226-15 (4-2) 생기부 부 줄: 생기부 자기 번호 010-1111-1111 그대로(학생현황 배지 없음)', !!inpF && inpF.value === '010-1111-1111' && !inpF.getAttribute('data-ph-src') && !rF.querySelector('.ch-ph-src'), inpF && inpF.value);
      ok('1226-15 (4-3) 생기부 모 줄(빈 칸): 학생현황 mphone 010-6666-6666 를 빌려 표시 + 「학생현황」 배지 + 빌려온 칸 표시',
        !!inpM && inpM.value === '010-6666-6666' && inpM.getAttribute('data-ph-src') === 'stu' && inpM.classList.contains('ch-ph-borrowed') && !!rM.querySelector('.ch-ph-src') && txt(rM.querySelector('.ch-ph-src')) === '학생현황', inpM && inpM.value);
      const op = ov.querySelector('textarea.ch-rec-op'); if (op) { op.value = '연동 검증 저장'; op.dispatchEvent(new w.Event('input')); }
      btn(ov, '💾 저장').click(); await tick(240);
      const saved = w.__db.church_record_elem && w.__db.church_record_elem.s1;
      ok('1226-15 (4-4) 저장해도 생기부 모 줄 phone 은 빈 값 그대로(빌려온 010-6666-6666 미기록) · 부 줄은 원래 값 유지',
        !!saved && Array.isArray(saved.family) && saved.family[0].phone === '010-1111-1111' && saved.family[1].phone === '' && saved.family[1].rel === '모' && saved.grades['3학년'].opinion === '연동 검증 저장', saved && saved.family);
      ok('1226-15 (4-5) 생활기록부 저장은 학생현황(church_stu_elem) DB 에 쓰지 않는다', w.__calls.filter((c) => c.m !== 'GET' && c.p.indexOf('church_stu_elem') === 0).length === 0, w.__calls.filter((c) => c.m !== 'GET').map((c) => c.m + ' ' + c.p));
      btn(ov, '🖨️ 인쇄 / PDF').click(); await tick(40);
      const ps = w.document.getElementById('chRecPrint');
      ok('1226-15 (4-6) 인쇄 양식에는 학생현황에서 빌려온 모 번호 010-6666-6666 도 함께 찍힌다', !!ps && txt(ps).indexOf('010-6666-6666') >= 0 && txt(ps).indexOf('010-1111-1111') >= 0, ps && txt(ps).slice(0, 120));
      w.document.body.classList.remove('ch-printing-record');
      const closeBtn = Array.from(ov.querySelectorAll('button')).filter((b) => txt(b) === '닫기')[0]; if (closeBtn) { closeBtn.click(); await tick(60); }
    }

    /* [5] 생활기록부 쪽: 가족사항에 부·모 줄 자체가 없어도 학생현황 번호를 빌려 표시(안내 줄) + 양쪽 다 있으면 생기부 자기 번호 우선 */
    {
      const db5 = db1226_15();
      db5.church_record_elem.s2.family = [];   /* 김은후 생기부에 가족 줄 없음 → 학생현황 fphone·mphone 빌려옴 */
      const w = makeDom({ db: db5 });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'elem'); await tick(180);
      btn(body, '학생 명단').click(); await tick(140);
      recBtnOf(cardOf(body, '김은후')).click(); await tick(140);
      const ov = w.document.getElementById('chRecOverlay');
      const strip = ov ? ov.querySelector('.ch-rec-borrow') : null;
      ok('1226-15 (5-1) 생기부 가족 줄이 없으면 가족사항 위에 「학생현황 연락처」 안내 줄로 부 010-3333-3333 · 모 010-5555-5555 표시 + 학생현황 배지 2개',
        !!strip && txt(strip).indexOf('010-3333-3333') >= 0 && txt(strip).indexOf('010-5555-5555') >= 0 && Array.from(strip.querySelectorAll('.ch-ph-src')).length === 2, strip && txt(strip));
      ok('1226-15 (5-2) 안내 줄 번호는 tel: 링크', !!strip && Array.from(strip.querySelectorAll('a')).some((a) => a.getAttribute('href') === 'tel:01033333333'), null);
      w.document.getElementById('chRecOverlay').remove();
      const w2 = makeDom({ db: db1226_15() });
      const body2 = w2.document.createElement('div'); w2.document.body.appendChild(body2);
      w2.CH.studentsView(body2, clone(owner), 'elem'); await tick(180);
      btn(body2, '학생 명단').click(); await tick(140);
      recBtnOf(cardOf(body2, '김은후')).click(); await tick(140);
      const ov2 = w2.document.getElementById('chRecOverlay');
      const rows2 = ov2 ? Array.from(ov2.querySelectorAll('.ch-rec-fam')) : [];
      const inpF2 = rows2[0] ? rows2[0].querySelector('input[type=tel]') : null;
      ok('1226-15 (5-3) 양쪽 다 있을 때 생기부 부 줄은 생기부 자기 번호 010-9999-9999 우선(학생현황 010-3333-3333 으로 덮지 않음)',
        !!inpF2 && inpF2.value === '010-9999-9999' && !inpF2.getAttribute('data-ph-src'), inpF2 && inpF2.value);
      const strip2 = ov2 ? ov2.querySelector('.ch-rec-borrow') : null;
      ok('1226-15 (5-4) 생기부에 모 줄이 없고 학생현황 mphone 이 있으면 안내 줄로 010-5555-5555 표시', !!strip2 && txt(strip2).indexOf('010-5555-5555') >= 0 && txt(strip2).indexOf('010-3333-3333') < 0, strip2 && txt(strip2));
    }

    /* [6] 상세(📅 달력) 팝업 · 일괄 표에서도 생기부 번호가 자연스럽게 동작 */
    {
      const w = makeDom({ db: db1226_15() });
      w.eval(read('grid.js'));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner), 'elem'); await tick(180);
      btn(body, '학생 명단').click(); await tick(140);
      const c1 = cardOf(body, '이예승');
      const calBtn = Array.from(c1.querySelectorAll('button')).find((b) => txt(b) === '📅 달력');
      calBtn.click(); await tick(120);
      const ovs = Array.from(w.document.querySelectorAll('div[style*="100001"]'));
      const ov = ovs[ovs.length - 1];
      ok('1226-15 (6-1) 학생 상세(달력) 팝업에도 생기부 부 번호 010-1111-1111 + 생기부 배지 · 모 번호 010-6666-6666 · tel:/sms: 링크',
        !!ov && txt(ov).indexOf('010-1111-1111') >= 0 && txt(ov).indexOf('010-6666-6666') >= 0 && !!ov.querySelector('.ch-ph-src') && Array.from(ov.querySelectorAll('a')).some((a) => a.getAttribute('href') === 'tel:01011111111') && Array.from(ov.querySelectorAll('a')).some((a) => a.getAttribute('href') === 'sms:01011111111'), ov && txt(ov).slice(0, 160));
      Array.from(ov.querySelectorAll('button')).find((b) => txt(b) === '닫기').click(); await tick(60);

      btn(body, '📋 일괄').click(); await tick(140);
      const grid = body.querySelector('.ch-gridwrap');
      const trs = grid ? Array.from(grid.querySelectorAll('tbody tr')).filter((tr) => tr.getAttribute('data-sid')) : [];
      const tr1 = trs.find((tr) => tr.cells[1].firstChild.value === '이예승');
      const tr2 = trs.find((tr) => tr.cells[1].firstChild.value === '김은후');
      ok('1226-15 (6-2) 일괄 표: 이예승 부 연락처 칸에 생기부 010-1111-1111 + data-ph-src="rec" · 김은후 부 칸은 자기 010-3333-3333(빌림 없음)',
        !!tr1 && !!tr2 && tr1.cells[5].firstChild.value === '010-1111-1111' && tr1.cells[5].firstChild.getAttribute('data-ph-src') === 'rec' && tr1.cells[5].firstChild.classList.contains('ch-ph-borrowed') && tr2.cells[5].firstChild.value === '010-3333-3333' && !tr2.cells[5].firstChild.getAttribute('data-ph-src'), tr1 && Array.from(tr1.cells).map((td) => td.firstChild.value));
      w.__alerts.length = 0;
      const prevAlert = w.CHDialog.alert; w.CHDialog.alert = (m) => { w.__alerts.push(String(m)); return Promise.resolve(); };
      btn(body, '저장').click(); await tick(200);
      w.CHDialog.alert = prevAlert;
      ok('1226-15 (6-3) 일괄 표를 그대로 저장하면 바꾼 내용 없음 · 학생현황 DB 쓰기 0건(빌려온 번호 미기록)',
        w.__calls.filter((c) => c.m !== 'GET' && c.p.indexOf('church_stu_elem') === 0).length === 0 && w.__alerts.some((a) => a.indexOf('바꾼 내용이 없습니다') >= 0), { alerts: w.__alerts, writes: w.__calls.filter((c) => c.m !== 'GET').map((c) => c.m + ' ' + c.p) });
    }
  }

  /* --- 30) 1226-16: 주일 공유 링크 인앱→앱 이동 개선(intent 앵커) + 우하단 ↻ 새로고침 버튼 --- */
  {
    const { VirtualConsole } = require('/workspace/jstest/node_modules/jsdom');
    const inapp = read('inapp.js'), html = read('index.html'), sw = read('sw.js'), hcss = read('hub.css');
    const stSrc = read('scrolltop.js'), hubcore = read('hub-core.js'), weekly = read('weekly.js'), sess = read('session.js');
    const manifest = JSON.parse(read('manifest.webmanifest'));

    ok('1226-16 (0-1) 캐시 버전 1226-16 (index.html ?v= 전부 · sw.js VERSION)', /var VERSION = "1226-16"/.test(sw) && /\?v=1226-16/.test(html) && !/\?v=1226-15/.test(html), null);
    ok('1226-16 (0-2) inapp.js: 배너 버튼을 <button> 대신 진짜 <a href="intent://..."> 앵커로 생성',
      /btn = document\.createElement\('a'\)/.test(inapp) && !/btn = document\.createElement\('button'\)/.test(inapp) && /btn\.href = info\.android \? \(info\.intentUrl \|\| buildIntent\(info\.href\)\)/.test(inapp), null);
    {
      const clickBlock = (inapp.match(/btn\.addEventListener\('click'[\s\S]*?bar\.appendChild\(btn\);/) || [''])[0];
      ok('1226-16 (0-3) inapp.js: 앵커 클릭 핸들러가 preventDefault 로 기본 이동을 막지 않는다(사용자 제스처 유지)',
        !!clickBlock && clickBlock.indexOf('preventDefault') < 0 && /btn\.setAttribute\('href', info\.externalUrl \|\| kakaoExternal\(href\)\)/.test(clickBlock), clickBlock.slice(0, 120));
    }
    ok('1226-16 (0-4) manifest: scope·start_url·id 모두 /CHURCH_SCHOOL/ 하위 유지 · handle_links preferred (설치 WebAPK 식별자 유지, 딥링크는 scope 안)',
      manifest.scope === './' && manifest.start_url === './index.html' && manifest.id === './index.html' && manifest.handle_links === 'preferred', { scope: manifest.scope, start_url: manifest.start_url, id: manifest.id });
    ok('1226-16 (0-5) index.html: #chFabStack 안에 36px 원형 ↻ #refreshBtn (aria-label·title="새로고침" · class ch-fab-refresh)',
      /<button type="button" id="refreshBtn" class="ch-fab ch-fab-refresh" aria-label="새로고침" title="새로고침"><span aria-hidden="true">↻<\/span><\/button>/.test(html) && /id="chFabStack"[\s\S]*id="refreshBtn"[\s\S]*id="homeBtn"[\s\S]*?<\/div>/.test(html), null);
    ok('1226-16 (0-6) hub.css: .ch-fab-refresh 36×36px · .spinning 회전(@keyframes chFabSpin) · @media print 에서 숨김',
      /\.ch-fab-refresh \{[^}]*width: 36px; height: 36px/.test(hcss) && /\.ch-fab-refresh\.spinning \{ animation: chFabSpin/.test(hcss) && /@keyframes chFabSpin/.test(hcss) && /@media print \{ \.ch-fab-stack, \.ch-fab-refresh \{ display: none !important; \} \}/.test(hcss), null);
    ok('1226-16 (0-7) scrolltop.js: ↻ 클릭 → 회전 클래스 · getRegistration() · reg.update() · location.reload() · SW 미지원이면 바로 reload',
      /var refreshBtn = document\.getElementById\('refreshBtn'\)/.test(stSrc) && /\.classList\.add\('spinning'\)/.test(stSrc) && /sw\.getRegistration\(\)/.test(stSrc) && /reg\.update\(\)/.test(stSrc) && /location\.reload\(\)/.test(stSrc) && /refreshing === 'reloaded'/.test(stSrc), null);
    ok('1226-16 (0-8) scrolltop.js: 모달·시트(공유·행사신청·수동미리보기·인라인 z-index:100001 팝업) 열림 감지 시 빠른 이동·새로고침 숨김',
      /\.ch-share-ov/.test(stSrc) && /\.ch-ev-formov/.test(stSrc) && /\.ch-manual-preview-ov/.test(stSrc) && /div\[style\*="100001"\]/.test(stSrc) && /stack\.classList\.toggle\('ch-fab-hide', onLogin \|\| modalOpen\(\) \|\| onMainScreen\(\)\)/.test(stSrc), null);
    ok('1226-16 (0-9) 공유 링크 형식: C.weeklyUrl = https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=<div>&date=<sk> · weekly.js 사용 · session.js 가 weekly→sunday 로 파싱 (1226-17: C.shareUrl 공용 빌더로 통일 — weeklyUrl 이 위임)',
      /C\.APP_URL = 'https:\/\/chltjddud083-debug\.github\.io\/CHURCH_SCHOOL\/'/.test(hubcore) && /C\.weeklyUrl = function \(div, date\) \{[\s\S]*?C\.shareUrl\('weekly', \{ div: div === 'kinder' \? 'kinder' : 'elem', date: date \}\)/.test(hubcore) && /C\.weeklyUrl \? C\.weeklyUrl\(div, sk\)/.test(weekly) && /if \(v === 'weekly' \|\| v === 'sunday'/.test(sess) && /return 'sunday'/.test(sess), null);

    /* inapp.js 를 jsdom 에서 실제 실행 (최근 자동 시도 기록을 넣어 자동 이동은 건너뛰고 배너만 띄운다) */
    const UA_AND_KAKAO = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.4.0';
    const UA_AND_NAVER = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 NAVER(inapp;like Gecko) 14.0';
    const UA_IOS_KAKAO = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.4.0';
    const runInapp = (ua, href, kind) => {
      const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: href, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
      const w = dom.window;
      Object.defineProperty(w.navigator, 'userAgent', { value: ua, configurable: true });
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      if (kind) w.sessionStorage.setItem('church_inapp_try', JSON.stringify({ kind: kind, ts: Date.now() }));
      w.eval(inapp);
      return w;
    };
    const DEEP = 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27';

    /* [1] 안드로이드 카톡: intent:// 앵커 + 2단계 kakaotalk:// 앵커 */
    {
      const w = runInapp(UA_AND_KAKAO, DEEP, 'kakao');
      await tick(40);
      const bar = w.document.getElementById('churchInappBar');
      const a = bar ? bar.querySelector('a') : null;
      ok('1226-16 (1-1) 카톡 안드로이드: 배너에 <a role="button" data-step="1">앱에서 열기</a> 앵커가 뜨고 같은 문구의 <button> 은 없다',
        !!a && a.tagName === 'A' && a.getAttribute('role') === 'button' && a.getAttribute('data-step') === '1' && txt(a) === '앱에서 열기' && !Array.from(bar.querySelectorAll('button')).some((b) => txt(b) === '앱에서 열기'), a && txt(a));
      const href = a ? a.getAttribute('href') : '';
      ok('1226-16 (1-2) 앵커 href = intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;… (쿼리 보존)',
        href.indexOf('intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;') === 0 && /;end$/.test(href), href);
      const fb = (href.match(/S\.browser_fallback_url=([^;]+);end/) || [])[1] || '';
      ok('1226-16 (1-3) S.browser_fallback_url 을 풀면 원래 주소(딥링크 쿼리 포함) 그대로', decodeURIComponent(fb) === DEEP, decodeURIComponent(fb));
      ok('1226-16 (1-4) 배너 아래 한 줄 팁: 안 열리면 ⋯ → 다른 브라우저로 열기', !!bar && txt(bar.__sub) === '안 열리면 ⋯ → 다른 브라우저로 열기', bar && txt(bar.__sub));
      a.click();
      await tick(1900);
      const ext = a.getAttribute('href') || '';
      ok('1226-16 (1-5) 1단계 클릭 뒤 카톡 화면이 그대로면 같은 앵커가 2단계(카톡 밖으로 열기)로 바뀜 — 여전히 <a href="kakaotalk://web/openExternal?url=…"> (원래 주소 인코딩 보존)',
        a.tagName === 'A' && a.getAttribute('data-step') === '2' && txt(a) === '카톡 밖으로 열기' && ext.indexOf('kakaotalk://web/openExternal?url=') === 0 && decodeURIComponent(ext.replace('kakaotalk://web/openExternal?url=', '')) === DEEP, ext);
      const closed = !!bar && txt(bar.__sub) === '안 열리면 한 번 더 눌러 주세요';
      ok('1226-16 (1-6) 2단계로 바뀔 때 안내 줄도 「안 열리면 한 번 더 눌러 주세요」로 바뀐다', closed, bar && txt(bar.__sub));
    }

    /* [2] 안드로이드 네이버 인앱: intent 앵커 + 쿼리 보존(카톡 2단계로 바뀌지 않음) */
    {
      const w = runInapp(UA_AND_NAVER, DEEP, 'naver');
      await tick(40);
      const bar = w.document.getElementById('churchInappBar');
      const a = bar ? bar.querySelector('a') : null;
      ok('1226-16 (2-1) 네이버 인앱: intent:// 앵커 href 에 ?tab=weekly&div=elem&date=2026-12-27 쿼리 보존 + fallback_url 원 주소',
        !!a && a.tagName === 'A' && (a.getAttribute('href') || '').indexOf('intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27#Intent;') === 0 && decodeURIComponent(((a.getAttribute('href') || '').match(/S\.browser_fallback_url=([^;]+);end/) || [])[1] || '') === DEEP, a && a.getAttribute('href'));
      a.click();
      await tick(1900);
      ok('1226-16 (2-2) 네이버 인앱은 카톡 전용 2단계(kakaotalk://)로 바뀌지 않고 intent 앵커 그대로', a.getAttribute('data-step') === '1' && (a.getAttribute('href') || '').indexOf('intent://') === 0, a.getAttribute('href'));
    }

    /* [3] iOS 카톡: 처음부터 kakaotalk:// 앵커 */
    {
      const w = runInapp(UA_IOS_KAKAO, DEEP, 'kakao');
      await tick(40);
      const bar = w.document.getElementById('churchInappBar');
      const a = bar ? bar.querySelector('a') : null;
      const href = a ? a.getAttribute('href') : '';
      ok('1226-16 (3-1) iOS 카톡: <a href="kakaotalk://web/openExternal?url=…">카톡 밖에서 열기</a> 앵커 · 주소 인코딩에 딥링크 쿼리 보존',
        !!a && a.tagName === 'A' && txt(a) === '카톡 밖에서 열기' && href.indexOf('kakaotalk://web/openExternal?url=') === 0 && decodeURIComponent(href.replace('kakaotalk://web/openExternal?url=', '')) === DEEP, href);
    }

    /* [4] index.html 주소로 열렸을 때도 intent 경로·fallback 이 index.html 과 쿼리를 그대로 보존 */
    {
      const DEEP_IDX = 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/index.html?tab=weekly&div=kinder&date=2026-12-27';
      const w = runInapp(UA_AND_KAKAO, DEEP_IDX, 'kakao');
      await tick(40);
      const a = w.document.querySelector('#churchInappBar a');
      const href = a ? a.getAttribute('href') : '';
      const fb = decodeURIComponent((href.match(/S\.browser_fallback_url=([^;]+);end/) || [])[1] || '');
      ok('1226-16 (4-1) /index.html?tab=weekly&div=kinder&date=2026-12-27 로 열려도 intent 경로는 /CHURCH_SCHOOL/index.html?… · fallback_url 도 index.html·쿼리 그대로',
        href.indexOf('intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/index.html?tab=weekly&div=kinder&date=2026-12-27#Intent;scheme=https;') === 0 && fb === DEEP_IDX, { href, fb });
    }

    /* [5] ?nointent=1 탈출구는 그대로 */
    {
      const w = runInapp(UA_AND_KAKAO, DEEP + '&nointent=1', 'kakao');
      await tick(40);
      ok('1226-16 (5-1) ?nointent=1 이면 배너를 띄우지 않는다(탈출구 유지)', !w.document.getElementById('churchInappBar') && w.__INAPP.skip === true, null);
    }

    /* [6] ↻ 새로고침 버튼 동작 (scrolltop.js 실제 실행, location·navigator 만 가짜로 주입) */
    const makeFab = (opts) => {
      opts = opts || {};
      const dom = new JSDOM('<!doctype html><html><body><div id="authGate" style="display:none"></div><div id="deptLauncher" style="display:none"></div><div id="chFabStack" class="ch-fab-stack" aria-label="빠른 이동"><button type="button" id="toTopBtn" class="ch-fab">↑</button><button type="button" id="toBottomBtn" class="ch-fab">↓</button><button type="button" id="refreshBtn" class="ch-fab ch-fab-refresh" aria-label="새로고침" title="새로고침">↻</button><button type="button" id="homeBtn" class="ch-fab ch-fab-home">⌂</button></div></body></html>', { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
      const w = dom.window;
      w.setInterval = () => 0;
      w.scrollTo = function () {};
      w.__gateMode = 'hub';
      w.sessionStorage.setItem('church_hub_tab', opts.tab || 'sunday');
      w.__reloads = 0; w.__updateCalls = 0; w.__getRegCalls = 0;
      w.__loc = { reload: function () { w.__reloads++; } };
      w.__nav = opts.noSW ? {} : { serviceWorker: { getRegistration: function () { w.__getRegCalls++; return Promise.resolve({ update: function () { w.__updateCalls++; return opts.pendingUpdate ? new Promise(function () {}) : Promise.resolve(); } }); } } };
      w.eval('(function (location, navigator) {' + stSrc + '})(__loc, __nav);');
      return w;
    };
    {
      const w = makeFab();
      const rb = w.document.getElementById('refreshBtn');
      ok('1226-16 (6-1) #refreshBtn: aria-label·title="새로고침" · class ch-fab-refresh · 세부 탭에서 빠른 이동 버튼과 함께 보임',
        !!rb && rb.getAttribute('aria-label') === '새로고침' && rb.getAttribute('title') === '새로고침' && rb.classList.contains('ch-fab-refresh') && !w.document.getElementById('chFabStack').classList.contains('ch-fab-hide'), rb && rb.className);
      rb.click();
      ok('1226-16 (6-2) ↻ 클릭 즉시 .spinning 회전 피드백 + navigator.serviceWorker.getRegistration() 호출', !!rb && rb.classList.contains('spinning') && w.__getRegCalls === 1, { spinner: rb.classList.contains('spinning'), getReg: w.__getRegCalls });
      await tick(20);
      ok('1226-16 (6-3) getRegistration().update() 를 호출하고, 끝나면 잠시 뒤 location.reload() 1회', w.__updateCalls === 1 && w.__reloads === 0, { upd: w.__updateCalls, rel: w.__reloads });
      await tick(280);
      ok('1226-16 (6-4) update 완료 뒤 location.reload() 가 정확히 1회 호출된다', w.__reloads === 1, w.__reloads);
    }
    {
      const w = makeFab({ noSW: true });
      const rb = w.document.getElementById('refreshBtn');
      let threw = null;
      try { rb.click(); } catch (e) { threw = e && e.message; }
      await tick(280);
      ok('1226-16 (6-5) 서비스워커 미지원 환경에서도 예외 없이 .spinning 후 location.reload() 1회', !threw && rb.classList.contains('spinning') && w.__reloads === 1, { threw, rel: w.__reloads });
    }
    {
      const w = makeFab({ pendingUpdate: true });
      const rb = w.document.getElementById('refreshBtn');
      rb.click();
      await tick(1500);
      ok('1226-16 (6-6) update() 가 응답하지 않아도 1.4초 안전장치로 location.reload() 1회(멈추지 않음)', w.__reloads === 1, w.__reloads);
    }
    {
      const w = makeFab();
      const stack = w.document.getElementById('chFabStack');
      const share = w.document.createElement('div'); share.className = 'ch-share-ov'; w.document.body.appendChild(share);
      w.document.body.click(); await tick(20);
      const hiddenShare = stack.classList.contains('ch-fab-hide');
      share.parentNode.removeChild(share);
      const det = w.document.createElement('div'); det.setAttribute('style', 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);z-index:100001;display:flex;'); w.document.body.appendChild(det);
      w.document.body.click(); await tick(20);
      const hiddenDetail = stack.classList.contains('ch-fab-hide');
      det.parentNode.removeChild(det);
      w.document.body.click(); await tick(20);
      const shownAgain = !stack.classList.contains('ch-fab-hide');
      ok('1226-16 (6-7) 공유 시트(.ch-share-ov) · 인라인 팝업(z-index:100001)이 열려 있으면 ↻ 포함 스택 숨김 · 닫으면 다시 보임', hiddenShare && hiddenDetail && shownAgain, { hiddenShare, hiddenDetail, shownAgain });
    }
  }

  /* --- 31) 1226-17: 공유 링크 전수 → 인앱 브라우저 → 설치 웹앱(PWA/WebAPK) 직행 정비 --- */
  {
    const { VirtualConsole } = require('/workspace/jstest/node_modules/jsdom');
    const inapp17 = read('inapp.js'), html17 = read('index.html'), sw17 = read('sw.js'), hubcore17 = read('hub-core.js'), weekly17 = read('weekly.js'), sess17 = read('session.js'), pushSrc = read('tools/send-push.mjs');
    const manifest17 = JSON.parse(read('manifest.webmanifest'));

    ok('1226-17 (0-1) 캐시 버전 1226-17 (index.html ?v= 전부 · sw.js VERSION)', /var VERSION = "1226-17"/.test(sw17) && /\?v=1226-17/.test(html17) && !/\?v=1226-16/.test(html17), null);
    ok('1226-17 (0-2) manifest: scope ./ · start_url/id ./index.html 유지 · display standalone · handle_links preferred · launch_handler client_mode [navigate-existing, auto] · lang ko',
      manifest17.scope === './' && manifest17.start_url === './index.html' && manifest17.id === './index.html' && manifest17.display === 'standalone' && manifest17.handle_links === 'preferred' && Array.isArray(manifest17.launch_handler && manifest17.launch_handler.client_mode) && manifest17.launch_handler.client_mode.join(',') === 'navigate-existing,auto' && manifest17.lang === 'ko', manifest17);
    ok('1226-17 (0-3) manifest: 192·512 any+maskable · theme_color #1d4ed8 · gcm_sender_id 유지(푸시 설정 불변)',
      manifest17.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any') && manifest17.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any') && manifest17.icons.some((i) => i.sizes === '192x192' && i.purpose === 'maskable') && manifest17.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable') && manifest17.theme_color === '#1d4ed8' && manifest17.gcm_sender_id === '103953800507', manifest17.icons.map((i) => i.sizes + ':' + i.purpose));

    /* C.shareUrl 공용 빌더 실제 실행(hub-core.js 의 세 조각만 떼어 낸다) */
    const shareSrc = hubcore17.match(/C\.APP_URL = '[^']+';/)[0] + '\n' + hubcore17.match(/C\.shareUrl = function \(tab, opts\) \{[\s\S]*?\n  \};/)[0] + '\n' + hubcore17.match(/C\.weeklyUrl = function \(div, date\) \{[\s\S]*?\n  \};/)[0];
    const CSh = {};
    new Function('C', shareSrc)(CSh);
    ok('1226-17 (1-1) C.shareUrl: 주일(유치부·날짜) = https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=kinder&date=2027-01-03 · C.weeklyUrl 이 같은 값을 만든다',
      CSh.shareUrl('weekly', { div: 'kinder', date: '2027-01-03' }) === 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=kinder&date=2027-01-03' && CSh.weeklyUrl('kinder', '2027-01-03') === CSh.shareUrl('weekly', { div: 'kinder', date: '2027-01-03' }), CSh.shareUrl('weekly', { div: 'kinder', date: '2027-01-03' }));
    ok('1226-17 (1-2) C.shareUrl: 탭+부서 · 탭만 · push 옵션 모두 같은 규칙(?tab=…&div=…&date=…&push=…) · weeklyUrl 은 elem 기본값 유지',
      CSh.shareUrl('student', { div: 'elem' }) === 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=student&div=elem' && CSh.shareUrl('home') === 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=home' && CSh.shareUrl('portal', { push: 'notice' }) === 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=portal&push=notice' && CSh.weeklyUrl('elem') === 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem' && CSh.weeklyUrl('weird', '') === 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem', [CSh.shareUrl('student', { div: 'elem' }), CSh.shareUrl('portal', { push: 'notice' })]);
    ok('1226-17 (1-3) 공유 링크 전수: 앱 안에서 공유 주소를 만드는 곳은 hub-core(C.APP_URL·C.shareUrl·C.weeklyUrl) · weekly.js(빌더 사용+폴백도 C.shareUrl) · 알림 딥링크 tools/send-push.mjs 뿐 — 다른 스크립트에 github.io/CHURCH_SCHOOL 하드코딩 없음',
      /C\.weeklyUrl \? C\.weeklyUrl\(div, sk\) : \(C\.shareUrl \? C\.shareUrl\('weekly', \{ div: div, date: sk \}\)/.test(weekly17) && /export function pushLink\(kind, div, date\) \{[\s\S]*?'\.\/index\.html\?push=notice'[\s\S]*?'\.\/index\.html\?tab=weekly&div='/.test(pushSrc) && (read('hub.js') + read('inapp.js') + read('notice.js') + read('students.js') + read('events.js') + read('teachers.js') + read('accounting.js') + read('portal-bar.js')).indexOf('github.io/CHURCH_SCHOOL') < 0, null);

    /* session.js CH_DL — 해시→쿼리로 옮겨진 탭 이름(manual · youth-portal · youth-student)까지 읽는다 */
    const mkSess = (search) => {
      const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/' + search, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
      const w = dom.window;
      try { w.eval(sess17); } catch (e) {}
      return w;
    };
    const pq = (s) => { try { return mkSess(s).CH_DL.parseQuery(); } catch (e) { return null; } };
    ok('1226-17 (2-1) session.js CH_DL: ?tab=manual → manual · ?tab=youth-portal → youth-portal · ?tab=youth-student → youth-student (해시 주소를 옮겨 온 탭)',
      (pq('?tab=manual') || {}).tab === 'manual' && (pq('?tab=youth-portal') || {}).tab === 'youth-portal' && (pq('?tab=youth-student') || {}).tab === 'youth-student', null);
    ok('1226-17 (2-2) session.js CH_DL: 기존 딥링크(주일·부서·날짜 / push=notice)는 그대로',
      (() => { const a = pq('?tab=weekly&div=elem&date=2026-12-27'), b = pq('?push=notice'); return !!a && a.tab === 'sunday' && a.div === 'elem' && a.date === '2026-12-27' && !!b && b.tab === 'portal' && b.push === 'notice'; })(), null);

    /* inapp.js 를 jsdom 에서 실제 실행 */
    const UA_AND_KAKAO = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.4.0';
    const UA_AND_CHROME = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
    const UA_IOS_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    const UA_IOS_KAKAO = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.4.0';
    const UA_IOS_NAVER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp;like Gecko) 14.0';
    const runInapp17 = (ua, href, kind, opts) => {
      opts = opts || {};
      const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: href, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
      const w = dom.window;
      Object.defineProperty(w.navigator, 'userAgent', { value: ua, configurable: true });
      w.matchMedia = () => ({ matches: !!opts.standalone, addEventListener() {}, removeEventListener() {} });
      if (kind) w.sessionStorage.setItem('church_inapp_try', JSON.stringify({ kind: kind, ts: Date.now() }));
      w.eval(inapp17);
      return w;
    };
    const DEEP17 = 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27';

    /* [1] 인앱 브라우저 감지 확대 */
    {
      const KINDS = [
        ['kakao', UA_AND_KAKAO],
        ['naver', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 NAVER(inapp;like Gecko) 14.0'],
        ['instagram', 'Mozilla/5.0 (Linux; Android 13; SM-S911N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Instagram 300.0.0.0 Android (33/13; 480dpi)'],
        ['facebook', 'Mozilla/5.0 (Linux; Android 13; SM-S911N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 [FBAN/FB4A;FBAV/440.0.0.0;]'],
        ['band', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 BAND/11.0.0'],
        ['line', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Line/14.0.0'],
        ['telegram', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Telegram 10.0'],
        ['tiktok', 'Mozilla/5.0 (Linux; Android 13; SM-S911N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 BytedanceWebview/d8a21c6 TikTok 30.0.0'],
        ['snapchat', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Snapchat 12.0.0'],
        ['whatsapp', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 WhatsApp/2.23.1'],
        ['twitter', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 TwitterAndroid'],
        ['linkedin', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 LinkedInApp 4.0'],
        ['kakaostory', 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 KAKAOSTORY'],
        ['webview', 'Mozilla/5.0 (Linux; Android 13; SM-S911N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36']
      ];
      const bad = [];
      KINDS.forEach(([kind, ua]) => {
        const w = runInapp17(ua, DEEP17, kind);
        if (!(w.__INAPP.kind === kind && w.__INAPP.skip === false && w.__INAPP.android && (w.__INAPP.intentUrl || '').indexOf('intent://') === 0)) bad.push({ kind, got: w.__INAPP.kind, skip: w.__INAPP.skip });
      });
      ok('1226-17 (3-1) 인앱 감지 14종(카톡·네이버·인스타·페이스북·밴드·라인·텔레그램·틱톡·스냅챗·왓츠앱·X·링크드인·카카오스토리·안드 웹뷰): kind 식별 + skip=false + intentUrl 생성',
        bad.length === 0 && KINDS.length === 14, bad);
    }

    /* [2] 일반 브라우저·설치 앱(standalone)에서는 배너·리다이렉트 없음 */
    {
      const wc = runInapp17(UA_AND_CHROME, DEEP17, null);
      await tick(40);
      const ws = runInapp17(UA_AND_KAKAO, DEEP17, 'kakao', { standalone: true });
      await tick(40);
      const wi = runInapp17(UA_IOS_SAFARI, DEEP17, null);
      await tick(40);
      ok('1226-17 (3-2) 일반 Chrome(안드로이드)·iOS Safari·설치 앱(standalone)은 skip=true · 배너 없음 · 자동 이동 없음',
        wc.__INAPP.skip === true && !wc.document.getElementById('churchInappBar') && !wc.__INAPP.autoTried &&
        ws.__INAPP.skip === true && !ws.document.getElementById('churchInappBar') && !ws.__INAPP.autoTried &&
        wi.__INAPP.skip === true && !wi.document.getElementById('churchInappBar') && !wi.__INAPP.autoTried,
        { chrome: wc.__INAPP.skip, standalone: ws.__INAPP.skip, iosSafari: wi.__INAPP.skip });
    }

    /* [3] 해시 주소 → 쿼리 딥링크(tab=·div=)로 옮겨 설치 앱에서도 같은 화면 · 원 주소(해시 포함)는 fallback_url 에 그대로 */
    {
      const HASH_DEEP = 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/#student?church_div=elem&church_stu_tab=att';
      const w = runInapp17(UA_AND_KAKAO, HASH_DEEP, 'kakao');
      await tick(40);
      const a = w.document.querySelector('#churchInappBar a');
      const href = a ? (a.getAttribute('href') || '') : '';
      const fb = decodeURIComponent((href.match(/S\.browser_fallback_url=([^;]+);end/) || [])[1] || '');
      ok('1226-17 (4-1) 해시 주소 #student?church_div=elem…: intent 경로가 /CHURCH_SCHOOL/?tab=student&div=elem 로 옮겨짐 · fallback_url 은 해시까지 포함한 원래 주소 그대로',
        href.indexOf('intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=student&div=elem#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;') === 0 && fb === HASH_DEEP, { href, fb });

      const w2 = runInapp17(UA_AND_KAKAO, 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/#home', 'kakao');
      await tick(40);
      const a2 = w2.document.querySelector('#churchInappBar a');
      const h2 = a2 ? (a2.getAttribute('href') || '') : '';
      const w3 = runInapp17(UA_AND_KAKAO, 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/#foo', 'kakao');
      await tick(40);
      const a3 = w3.document.querySelector('#churchInappBar a');
      const h3 = a3 ? (a3.getAttribute('href') || '') : '';
      ok('1226-17 (4-2) #home → ?tab=home · 모르는 해시 #foo 는 쿼리를 덧붙이지 않고 fallback_url 에만 원 주소 유지',
        h2.indexOf('intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=home#Intent;scheme=https;') === 0 && h3.indexOf('intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/#Intent;scheme=https;') === 0 && decodeURIComponent((h3.match(/S\.browser_fallback_url=([^;]+);end/) || [])[1] || '') === 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/#foo', { h2, h3 });

      const w4 = runInapp17(UA_AND_KAKAO, DEEP17 + '#student', 'kakao');
      await tick(40);
      const a4 = w4.document.querySelector('#churchInappBar a');
      const h4 = a4 ? (a4.getAttribute('href') || '') : '';
      ok('1226-17 (4-3) 이미 ?tab= 쿼리가 있는 공유 주소에 해시가 붙어도 쿼리는 그대로(중복 tab 없음) · intent 에 package=com.android.chrome 을 넣지 않는다(설치 WebAPK 먼저 매칭)',
        h4.indexOf('intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27#Intent;scheme=https;') === 0 && h4.indexOf('tab=student') < 0 && h4.indexOf('package=') < 0, h4);
    }

    /* [4] 자동 이동 시도 → 막혀서 화면이 남으면 안내 줄이 「앱에서 열기」를 누르라고 바뀐다 + 시도 기록 */
    {
      const w = runInapp17(UA_AND_KAKAO, DEEP17, null);
      await tick(160);
      const bar = w.document.getElementById('churchInappBar');
      const a = bar ? bar.querySelector('a') : null;
      const tried = (() => { try { return JSON.parse(w.sessionStorage.getItem('church_inapp_try') || 'null'); } catch (e) { return null; } })();
      ok('1226-17 (5-1) 안드로이드 인앱 첫 진입: 자동으로 intent:// 로 이동 시도(autoPending·autoTried·navigatedTo) + church_inapp_try 에 시각 기록',
        w.__INAPP.autoPending === true && w.__INAPP.autoTried === true && (w.__INAPP.navigatedTo || '').indexOf('intent://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-27#Intent;') === 0 && !!tried && tried.kind === 'kakao', { auto: w.__INAPP.autoPending, tried: w.__INAPP.autoTried, nav: w.__INAPP.navigatedTo, try: tried });
      ok('1226-17 (5-2) 자동 이동이 막혀 배너가 남으면 안내 줄 = 「안 열리면 「앱에서 열기」를 눌러 주세요」 · 앵커는 그대로 <a data-step="1">앱에서 열기</a>',
        !!bar && txt(bar.__sub) === '안 열리면 「앱에서 열기」를 눌러 주세요' && !!a && a.tagName === 'A' && txt(a) === '앱에서 열기' && a.getAttribute('data-step') === '1', bar && txt(bar.__sub));
    }

    /* [5] iOS: intent:// 미지원 — 자동 이동 없이 안내만, 카톡만 kakaotalk:// 밖으로 열기 앵커 */
    {
      const wn = runInapp17(UA_IOS_NAVER, DEEP17, 'naver');
      await tick(40);
      const bn = wn.document.getElementById('churchInappBar');
      const wk = runInapp17(UA_IOS_KAKAO, DEEP17, 'kakao');
      await tick(40);
      const bk = wk.document.getElementById('churchInappBar');
      const ak = bk ? bk.querySelector('a') : null;
      ok('1226-17 (6-1) iOS 비카톡 인앱(네이버 등): 자동 이동 없음 · intentUrl 없음 · 버튼 없이 안내 줄 「오른쪽 위 ⋯ → Safari로 열기」만',
        !!bn && wn.__INAPP.ios === true && wn.__INAPP.intentUrl === '' && wn.__INAPP.autoTried === false && !bn.querySelector('a') && txt(bn.__sub) === '오른쪽 위 ⋯ → Safari로 열기' && !wn.__INAPP.skip, bn && txt(bn.__sub));
      ok('1226-17 (6-2) iOS 카톡: 자동 이동 없음 · 안내 줄 「카톡 밖으로 열거나 오른쪽 위 ⋯ → Safari」 · 앵커는 kakaotalk://web/openExternal?url=… (원 주소 인코딩)',
        !!bk && wk.__INAPP.autoTried === false && wk.__INAPP.intentUrl === '' && txt(bk.__sub) === '카톡 밖으로 열거나 오른쪽 위 ⋯ → Safari' && !!ak && (ak.getAttribute('href') || '').indexOf('kakaotalk://web/openExternal?url=') === 0 && decodeURIComponent((ak.getAttribute('href') || '').replace('kakaotalk://web/openExternal?url=', '')) === DEEP17, bk && txt(bk.__sub));
    }
  }

  /* --- 27) 1226-18: 세부 화면 맨 위 1단 서브탭 좌우 스와이프 (공통 헬퍼) --- */
  {
    const src = read('hub-core.js'), html = read('index.html'), sw = read('sw.js');

    ok('1226-18 (0-1) 캐시 버전 1226-18 (index.html ?v= 전부 · sw.js VERSION)', (function () {
      var m = /var VERSION = "([^"]+)"/.exec(sw); var v = m ? m[1] : '';
      var vs = html.match(/\?v=[^"']+/g) || [];
      return v === '1226-18' && vs.length > 0 && vs.every(function (x) { return x === '?v=1226-18'; });
    })(), null);
    ok('1226-18 (0-2) hub-core.js 공통 스와이프 헬퍼: 맨 위 1단 4개 탭 줄(.ch-stu-tabs·.ch-tchr-tabs·.ch-manual-divtabs·.ch-admintabs) · document touchstart/touchend · __gateMode 허브에서만',
      /C\.subtabSwipe = \{/.test(src) && /var BAR_SEL = '\.ch-stu-tabs, \.ch-tchr-tabs, \.ch-manual-divtabs, \.ch-admintabs'/.test(src) &&
      /document\.addEventListener\('touchstart', function \(e\) \{[\s\S]{0,600}?blocked\(e\.target\)/.test(src) &&
      /document\.addEventListener\('touchend', function \(e\) \{[\s\S]{0,900}?Math\.abs\(dx\) <= 56[\s\S]{0,200}?Math\.abs\(dx\) <= Math\.abs\(dy\) \* 1\.6[\s\S]{0,200}?move\(dx < 0 \? 1 : -1\)/.test(src) &&
      /if \(!t \|\| e\.touches\.length > 1 \|\| blocked\(e\.target\)\)/.test(src) && /if \(dt > 500\) return;/.test(src), null);
    ok('1226-18 (0-3) 헬퍼 가드: 입력칸·표·가로 스크롤·달력·모달·기존 .view-tabs·[data-no-tab-swipe] + 2단/필터 칩/부서 선택·탭 줄 자신',
      ["'input', 'textarea', 'select', '[contenteditable=\"true\"]'", "'table', '.table-scroll', '.sheet-scroll-container', '.ch-gridwrap'",
        "'.ch-ev-cal', '.ch-ev-calwrap'", "'.modal-overlay', '.ch-modal-ov', '.ch-ev-sheet', '.ch-ev-formov'",
        "'.view-tabs', '.ch-subtabs', '[data-no-tab-swipe]'", "'.ch-div', '.ch-stu-subtabs'", "'.ch-tchr-day', '.ch-tchr-dept', '.ch-tchr-mf'",
        "'.ch-manual-cats'", "'.ch-mst-tabs', '.ch-mst-subs'", "'.ch-permseg'", "'.ch-stu-tabs', '.ch-tchr-tabs', '.ch-manual-divtabs', '.ch-admintabs'"]
        .every(function (s) { return src.indexOf(s) >= 0; }), null);
    ok('1226-18 (0-4) 기존 스와이프(회계·주일 주 이동·행사 달력) 코드는 그대로 남아 있다',
      /const ACCT_SWIPE_TABS = \['manage', 'voucher', 'preview', 'receipts'\]/.test(read('accounting.js')) &&
      /view\.addEventListener\('touchstart', function \(e\) \{/.test(read('weekly.js')) &&
      /box\.addEventListener\('touchstart', function \(ev\) \{/.test(read('events.js')), null);

    const tEv = (w, el, type, x, y) => {
      const ev = new w.Event(type, { bubbles: true, cancelable: true });
      if (type === 'touchstart') ev.touches = [{ clientX: x, clientY: y }];
      if (type === 'touchend') ev.changedTouches = [{ clientX: x, clientY: y }];
      if (type === 'touchcancel') ev.touches = [];
      el.dispatchEvent(ev);
    };
    const swipe = (w, el, x1, y1, x2, y2) => { tEv(w, el, 'touchstart', x1, y1); tEv(w, el, 'touchend', x2, y2); };
    const LEFT = (w, el) => swipe(w, el, 300, 500, 180, 506);
    const RIGHT = (w, el) => swipe(w, el, 180, 500, 300, 506);
    const OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', kinder: 'edit', mid: 'edit', student: 'edit', teacher: 'edit', manual: 'edit', sunday: 'edit', event: 'edit' } };
    const freshUser = (w, u) => w.sessionStorage.setItem('church_user', JSON.stringify(u));

    /* 27-1) 학생관리(유초등부): 맨 위 1단(출석|달란트|학생 명단)만 전환 · 2단(출석체크|출석현황)은 그대로 */
    {
      const db = baseDb();
      db.church_att_elem = { '2026-12-20': { s1: true } };
      const w = makeDom({ db });
      freshUser(w, OWNER);
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, OWNER, 'elem'); await tick(220);
      const tx = (b) => (b ? (b.querySelector('.tx') || b).textContent.replace(/\s+/g, ' ').trim() : '');
      const top = () => tx(body.querySelector('.ch-stu-tabs .ch-btn.primary'));
      const sub = () => tx(body.querySelector('.ch-stu-subtabs .ch-btn.primary'));
      ok('1226-18 (S-1) 학생관리 초기: 맨 위 1단 = 출석 · 2단 = 출석체크', top() === '출석' && sub() === '출석체크', { top: top(), sub: sub() });
      LEFT(w, body); await tick(40);
      ok('1226-18 (S-2) 학생관리 왼쪽 스와이프 → 다음 1단 탭 달란트(달란트 지급) · 세션 탭 저장도 클릭과 같다', top() === '달란트' && sub() === '달란트 지급' && w.sessionStorage.getItem('church_stu_tab') === 'tal', { top: top(), sub: sub(), k: w.sessionStorage.getItem('church_stu_tab') });
      LEFT(w, body); await tick(40);
      ok('1226-18 (S-3) 다시 왼쪽 → 학생 명단 (2단 숨김)', top() === '학생 명단' && body.querySelector('.ch-stu-subtabs').style.display === 'none' && w.sessionStorage.getItem('church_stu_tab') === 'roster', { top: top(), k: w.sessionStorage.getItem('church_stu_tab') });
      LEFT(w, body); await tick(40);
      ok('1226-18 (S-4) 마지막 탭(학생 명단)에서 더 왼쪽으로 밀어도 순환하지 않는다', top() === '학생 명단', top());
      RIGHT(w, body); await tick(40);
      ok('1226-18 (S-5) 오른쪽 스와이프 → 이전 1단 탭 달란트', top() === '달란트' && sub() === '달란트 지급', { top: top(), sub: sub() });
      RIGHT(w, body); await tick(40);
      ok('1226-18 (S-6) 다시 오른쪽 → 출석(출석체크)', top() === '출석' && sub() === '출석체크', { top: top(), sub: sub() });
      RIGHT(w, body); await tick(40);
      ok('1226-18 (S-7) 첫 탭(출석)에서 더 오른쪽으로 밀어도 그대로', top() === '출석' && sub() === '출석체크', { top: top(), sub: sub() });

      LEFT(w, body.querySelector('.ch-stu-subtabs')); await tick(30);
      ok('1226-18 (S-8) 2단 탭 줄(.ch-stu-subtabs) 위 스와이프는 무시 (2단 전환 없음)', top() === '출석' && sub() === '출석체크', { top: top(), sub: sub() });
      LEFT(w, body.querySelectorAll('.ch-stu-subtabs .ch-btn')[1]); await tick(30);
      ok('1226-18 (S-9) 2단 탭 버튼 위 스와이프도 무시 (출석현황으로 안 넘어감)', top() === '출석' && sub() === '출석체크', { top: top(), sub: sub() });
      LEFT(w, body.querySelector('.ch-stu-tabs')); await tick(30);
      ok('1226-18 (S-10) 맨 위 1단 탭 줄 자신 위 스와이프는 무시 (탭 클릭·가로 스크롤 보호)', top() === '출석', top());
      const sel = body.querySelector('.ch-stu-pick');
      LEFT(w, sel); await tick(30);
      ok('1226-18 (S-11) select(반 고르기) 위 스와이프는 무시', top() === '출석' && w.sessionStorage.getItem('church_stu_tab') === 'att', { top: top(), sel: !!sel });

      swipe(w, body, 200, 500, 194, 380); await tick(20);
      swipe(w, body, 200, 500, 160, 504); await tick(20);
      swipe(w, body, 200, 500, 120, 430); await tick(20);
      ok('1226-18 (S-12) 세로 스크롤·짧은 밀기(40px)·사선(dx -80, dy -70)은 1단 탭 전환 없음', top() === '출석', top());
      const realNow = w.Date.now;
      w.Date.now = () => realNow() + 1000;
      tEv(w, body, 'touchstart', 300, 500);
      w.Date.now = () => realNow() + 1600;
      tEv(w, body, 'touchend', 180, 506); await tick(20);
      w.Date.now = realNow;
      ok('1226-18 (S-13) 500ms 넘게 걸린 밀기는 전환하지 않는다', top() === '출석', top());

      body.querySelectorAll('.ch-stu-subtabs .ch-btn')[1].click(); await tick(80);
      const tb = body.querySelector('table.ch-stu-stat');
      ok('1226-18 (S-14) 출석현황 탭에 학생별 표(table.ch-stu-stat)가 있다', sub() === '출석현황' && !!tb, { sub: sub(), tb: !!tb });
      LEFT(w, tb || body.querySelector('.ch-stu-subtabs')); await tick(30);
      ok('1226-18 (S-15) 표(table) 위 스와이프는 무시 (달란트로 안 넘어감)', top() === '출석' && sub() === '출석현황' && w.sessionStorage.getItem('church_stu_tab') === 'stat', { top: top(), sub: sub(), k: w.sessionStorage.getItem('church_stu_tab') });
      const ov = w.document.createElement('div'); ov.className = 'ch-modal-ov'; ov.textContent = 'popup';
      w.document.body.appendChild(ov);
      LEFT(w, ov); await tick(30);
      ok('1226-18 (S-16) 팝업(.ch-modal-ov)이 열려 있으면 스와이프를 무시', top() === '출석' && sub() === '출석현황', { top: top(), sub: sub() });
      ov.remove();
      const ov2 = w.document.createElement('div'); ov2.setAttribute('style', 'position:fixed;z-index:100001'); ov2.textContent = 'overlay';
      w.document.body.appendChild(ov2);
      LEFT(w, ov2); await tick(30);
      ok('1226-18 (S-17) 인라인 팝업(z-index 100001 — 학생 상세 달력 등)이 열려 있으면 스와이프를 무시', top() === '출석' && sub() === '출석현황', { top: top(), sub: sub() });
      ov2.remove();
      LEFT(w, body); await tick(30);
      ok('1226-18 (S-18) 팝업이 닫히면 다시 스와이프로 1단 탭이 움직인다 (출석 → 달란트)', top() === '달란트' && sub() === '달란트 지급', { top: top(), sub: sub() });
    }

    /* 27-2) moduleView(부서 탭 .ch-div 포함): 부서 선택 위 스와이프는 무시 · 내용 영역은 전환 */
    {
      const w = makeDom({ db: baseDb() });
      w.eval(read('modules.js'));
      freshUser(w, OWNER);
      w.sessionStorage.setItem('church_div', 'elem');
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.moduleView(body, 'student', OWNER); await tick(220);
      const tx = (b) => (b ? (b.querySelector('.tx') || b).textContent.replace(/\s+/g, ' ').trim() : '');
      const top = () => tx(body.querySelector('.ch-stu-tabs .ch-btn.primary'));
      const scope = body.querySelector('.ch-deptscope');
      LEFT(w, body.querySelector('.ch-div .ch-btn.db-kinder')); await tick(40);
      ok('1226-18 (D-1) 부서 선택(.ch-div: 유치부/초등부) 위 스와이프는 무시 — 부서가 바뀌지 않고 1단 탭도 그대로', w.sessionStorage.getItem('church_div') === 'elem' && top() === '출석', { div: w.sessionStorage.getItem('church_div'), top: top() });
      LEFT(w, body.querySelector('.ch-div')); await tick(40);
      ok('1226-18 (D-2) 부서 탭 줄(.ch-div) 자신 위에서도 무시', w.sessionStorage.getItem('church_div') === 'elem' && top() === '출석', w.sessionStorage.getItem('church_div'));
      LEFT(w, scope); await tick(40);
      ok('1226-18 (D-3) 부서 선택 바깥 내용 영역(.ch-deptscope) 스와이프 → 1단 탭 출석 → 달란트 · 부서는 그대로', w.sessionStorage.getItem('church_div') === 'elem' && top() === '달란트', { div: w.sessionStorage.getItem('church_div'), top: top() });
    }

    /* 27-3) 중고등부 학생관리: 출석체크|출석현황|학생 명단 3탭 */
    {
      const w = makeDom({ db: baseDb() });
      w.eval(read('modules.js'));
      freshUser(w, OWNER);
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.youthStudentsView(body, OWNER); await tick(220);
      const tx = (b) => (b ? (b.querySelector('.tx') || b).textContent.replace(/\s+/g, ' ').trim() : '');
      const top = () => tx(body.querySelector('.ch-stu-tabs .ch-btn.primary'));
      ok('1226-18 (Y-1) 중고등부 학생관리 초기 맨 위 1단 = 출석체크', top() === '출석체크', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (Y-2) 왼쪽 스와이프 → 출석현황', top() === '출석현황' && w.sessionStorage.getItem('church_stu_tab_youth') === 'stat', { top: top(), k: w.sessionStorage.getItem('church_stu_tab_youth') });
      LEFT(w, body); await tick(40);
      ok('1226-18 (Y-3) 왼쪽 스와이프 → 학생 명단', top() === '학생 명단' && w.sessionStorage.getItem('church_stu_tab_youth') === 'roster', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (Y-4) 마지막 탭에서 더 밀어도 그대로', top() === '학생 명단', top());
      RIGHT(w, body); await tick(40);
      ok('1226-18 (Y-5) 오른쪽 스와이프 → 출석현황', top() === '출석현황', top());
    }

    /* 27-4) 교사모임: 교제록|출석체크|출석현황|교사 현황 — 필터 칩·2단 세그먼트·표·탭 줄은 제외 */
    {
      const w = makeDom({ db: baseDb() });
      freshUser(w, OWNER);
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, OWNER); await tick(220);
      const tx = (b) => (b ? (b.querySelector('.tx') || b).textContent.replace(/\s+/g, ' ').trim() : '');
      const top = () => tx(body.querySelector('.ch-tchr-tabs .ch-btn.primary'));
      ok('1226-18 (T-1) 교사모임 초기 맨 위 1단 = 교제록', top() === '교제록', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (T-2) 왼쪽 스와이프 → 출석체크', top() === '출석체크' && w.sessionStorage.getItem('church_tchr_tab_v2') === 'att', { top: top(), k: w.sessionStorage.getItem('church_tchr_tab_v2') });
      LEFT(w, body); await tick(40);
      ok('1226-18 (T-3) 왼쪽 스와이프 → 출석현황', top() === '출석현황', top());
      const tb = body.querySelector('table.ch-tchr-tb');
      LEFT(w, tb || body.querySelector('.ch-tchr-mf')); await tick(30);
      ok('1226-18 (T-4) 교사 출석현황 표(table.ch-tchr-tb) 위 스와이프는 무시', top() === '출석현황', { top: top(), tb: !!tb });
      LEFT(w, body.querySelector('.ch-tchr-mf')); await tick(30);
      ok('1226-18 (T-5) 출석현황 필터 칩(.ch-tchr-mf) 위 스와이프는 무시', top() === '출석현황', top());
      LEFT(w, body.querySelector('.ch-tchr-dept') || body); await tick(30);
      ok('1226-18 (T-6) 부서 필터(.ch-tchr-dept) 위 스와이프도 무시', top() === '출석현황', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (T-7) 왼쪽 스와이프 → 교사 현황', top() === '교사 현황', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (T-8) 마지막 탭(교사 현황)에서 왼쪽으로 더 밀어도 그대로 (순환 없음 · 1226-28 모아보기 탭 제거)', top() === '교사 현황', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (T-8b) 마지막 탭에서 또 밀어도 그대로', top() === '교사 현황', top());
      RIGHT(w, body); await tick(40);
      ok('1226-18 (T-9) 오른쪽 스와이프 → 출석현황', top() === '출석현황', top());
      RIGHT(w, body); await tick(40);
      ok('1226-18 (T-9b) 오른쪽 스와이프 → 출석체크', top() === '출석체크', top());
      RIGHT(w, body); await tick(40);
      LEFT(w, body.querySelector('.ch-tchr-day') || body); await tick(30);
      ok('1226-18 (T-10) 출석체크 세션 선택(.ch-tchr-day) 위 스와이프는 무시 — 탭 그대로', top() === '출석체크', top());
      RIGHT(w, body); await tick(40);
      LEFT(w, body.querySelector('.ch-tf-div') || body); await tick(30);
      ok('1226-18 (T-11) 교제록 부서 세그먼트(.ch-tf-div) 위 스와이프는 무시', top() === '교제록' && w.sessionStorage.getItem('church_tchr_tab_v2') === 'fellow', top());
      LEFT(w, body.querySelector('.ch-tchr-tabs')); await tick(30);
      ok('1226-18 (T-12) 교사모임 탭 줄 자신 위 스와이프는 무시', top() === '교제록', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (T-13) 교제록으로 돌아온 뒤 본문 스와이프 → 다시 출석체크', top() === '출석체크', top());
    }

    /* 27-5) 교사 매뉴얼: 공통|유치부|초등부 — 분류 칩(.ch-manual-cats)·팝업(.ch-manual-popup-back)은 제외 */
    {
      const w = makeDom({ db: baseDb() });
      w.eval(read('manual.js'));
      freshUser(w, OWNER);
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.manualView(body, OWNER); await tick(220);
      const top = () => { const b = body.querySelector('.ch-manual-divtabs .ch-btn.primary'); return b ? b.getAttribute('data-div') : ''; };
      ok('1226-18 (M-1) 교사 매뉴얼 초기 맨 위 1단 = 공통(common)', top() === 'common', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (M-2) 왼쪽 스와이프 → 유치부(kinder) · 세션 저장도 클릭과 같다', top() === 'kinder' && w.sessionStorage.getItem('church_manual_div') === 'kinder', { top: top(), k: w.sessionStorage.getItem('church_manual_div') });
      LEFT(w, body); await tick(40);
      ok('1226-18 (M-3) 왼쪽 스와이프 → 초등부(elem)', top() === 'elem', top());
      LEFT(w, body); await tick(40);
      ok('1226-18 (M-4) 마지막 탭(초등부)에서 더 밀어도 그대로 (순환 없음)', top() === 'elem', top());
      RIGHT(w, body); await tick(40);
      ok('1226-18 (M-5) 오른쪽 스와이프 → 유치부(kinder)', top() === 'kinder', top());
      const cats = body.querySelector('.ch-manual-cats');
      LEFT(w, cats || body); await tick(30);
      ok('1226-18 (M-6) 분류 칩(.ch-manual-cats) 위 스와이프는 무시 (유치부 그대로)', top() === 'kinder', { top: top(), cats: !!cats });
      LEFT(w, body.querySelector('.ch-manual-divtabs')); await tick(30);
      ok('1226-18 (M-7) 매뉴얼 탭 줄 자신 위 스와이프는 무시', top() === 'kinder', top());
      const commonBtn = body.querySelector('.ch-manual-divtabs .ch-btn[data-div="common"]');
      if (commonBtn) commonBtn.click(); await tick(60);
      const card = body.querySelector('.ch-mitem-hd');
      if (card) card.click(); await tick(80);
      const back = body.querySelector('.ch-manual-popup-back');
      if (back) LEFT(w, back); await tick(30);
      ok('1226-18 (M-8) 매뉴얼 항목 팝업(.ch-manual-popup-back)이 열려 있으면 스와이프를 무시 (공통 탭 그대로)', !!back && top() === 'common', { back: !!back, card: !!card, top: top() });
      const x = body.querySelector('.ch-manual-popup-x'); if (x) x.click(); await tick(30);
      LEFT(w, body); await tick(40);
      ok('1226-18 (M-9) 팝업을 닫으면 다시 스와이프로 공통 → 유치부', top() === 'kinder', top());
    }

    /* 27-6) 회원 관리: 권한|반 관리|기본 목록 관리|수정 이력|백업 — 권한 3단 버튼(.ch-permseg)·탭 줄은 제외 */
    {
      const w = makeDom({ db: baseDb() });
      freshUser(w, OWNER);
      w.sessionStorage.setItem('church_hub_tab', 'members');
      w.eval(read('hub.js')); await tick(260);
      const root = w.document.getElementById('deptLauncher');
      const top = () => { const b = root.querySelector('.ch-admintabs .ch-btn.primary'); return txt(b); };
      const card = () => root.querySelector('.ch-card');
      ok('1226-18 (A-1) 회원 관리 초기 맨 위 1단 = 👑 권한', /권한/.test(top()), top());
      LEFT(w, card()); await tick(80);
      ok('1226-18 (A-2) 왼쪽 스와이프 → 반 관리 · 세션 저장도 클릭과 같다', /반 관리/.test(top()) && w.sessionStorage.getItem('church_admin_tab') === 'cls', { top: top(), k: w.sessionStorage.getItem('church_admin_tab') });
      LEFT(w, card()); await tick(80);
      ok('1226-18 (A-3) 왼쪽 스와이프 → 기본 목록 관리', /기본 목록 관리/.test(top()), top());
      LEFT(w, card()); await tick(80);
      ok('1226-18 (A-4) 왼쪽 스와이프 → 수정 이력', /수정 이력/.test(top()), top());
      LEFT(w, card()); await tick(80);
      ok('1226-18 (A-5) 왼쪽 스와이프 → 백업', /백업/.test(top()), top());
      LEFT(w, card()); await tick(80);
      ok('1226-18 (A-6) 마지막 탭(백업)에서 더 밀어도 그대로 (순환 없음)', /백업/.test(top()), top());
      RIGHT(w, card()); await tick(80);
      ok('1226-18 (A-7) 오른쪽 스와이프 → 수정 이력', /수정 이력/.test(top()), top());
      LEFT(w, root.querySelector('.ch-admintabs')); await tick(30);
      ok('1226-18 (A-8) 회원 관리 탭 줄 자신 위 스와이프는 무시', /수정 이력/.test(top()), top());
      RIGHT(w, card()); await tick(80);
      RIGHT(w, card()); await tick(80);
      RIGHT(w, card()); await tick(80);
      const seg = root.querySelector('.ch-permseg');
      LEFT(w, seg || root.querySelector('.ch-admintabs')); await tick(30);
      ok('1226-18 (A-9) 권한 탭의 3단 버튼(.ch-permseg) 위 스와이프는 무시 (권한 탭 그대로)', !!seg && /권한/.test(top()), { seg: !!seg, top: top() });
    }
  }

  /* --- 32) 1226-19: 교사 매뉴얼 파일 첨부 = 앱 내부 저장 (사진 자동 압축 · 파일 최대 2MB) --- */
  {
    const man = read('manual.js'), hcss = read('hub.css'), sw19 = read('sw.js'), html19 = read('index.html');

    ok('1226-19 (0-1) 캐시 버전 1226-19 (index.html ?v= 전부 · sw.js VERSION)', (function () {
      const m = /var VERSION = "([^"]+)"/.exec(sw19); const v = m ? m[1] : '';
      const vs = html19.match(/\?v=[^"']+/g) || [];
      return v === '1226-19' && vs.length > 0 && vs.every((x) => x === '?v=1226-19');
    })(), null);
    ok('1226-19 (0-2) manual.js: 메타·본문 경로 분리 상수(church_manual_files_meta · church_manual_files_data) · 2MB/1MB/1600px 상수',
      /var META_PATH = 'church_manual_files_meta'/.test(man) && /var DATA_PATH = 'church_manual_files_data'/.test(man) && /var MAX_FILE = 2 \* 1024 \* 1024/.test(man) && /var IMG_TARGET = 1024 \* 1024/.test(man) && /var IMG_MAX_DIM = 1600/.test(man), null);
    ok('1226-19 (0-3) manual.js: Apps Script·Google Drive 업로드 통로 제거(script.google.com·googleapis.com/upload·oauth2 없음) · Drive 미리보기 helper 는 유지',
      man.indexOf('script.google.com') < 0 && man.indexOf('googleapis.com/upload') < 0 && man.indexOf('oauth2') < 0 && man.indexOf('DEFAULT_UPLOAD_URL') < 0 && /C\.manualDrivePreviewUrl = drivePreviewUrl/.test(man) && /C\.manualOpenPreview = openManualPreview/.test(man) && man.indexOf('apps.googleusercontent.com') < 0, null);
    ok('1226-19 (0-4) manual.js: 목록 로드는 META_PATH 만 함께 읽고(DATA_PATH 는 loadPaths 에 없음) · 본문은 파일 클릭 때 1건씩 GET',
      /C\.loadPaths\(\[PATH, CATS_PATH, LINKS_PATH, META_PATH\]/.test(man) && !/loadPaths\([^\n]*DATA_PATH/.test(man) && /fb\(DATA_PATH \+ '\/' \+ encodeURIComponent\(id\), 'GET'\)/.test(man) && /var FILE_BODIES = \{\}/.test(man) && /var PENDING_FILES = \{\}/.test(man), null);

    /* 32-1) 순수 helper: 용량 표기·mime·압축 대상·압축 단계·첨부 정규화 */
    const w0 = makeDom({ db: baseDb() });
    w0.eval(read('manual.js'));
    const C0 = w0.CH;
    ok('1226-19 (1-1) manualFmtBytes: 3.4MB → "3.4MB" · 296960B → "290KB" · 512B → "512B"',
      C0.manualFmtBytes(3565158) === '3.4MB' && C0.manualFmtBytes(296960) === '290KB' && C0.manualFmtBytes(512) === '512B', [C0.manualFmtBytes(3565158), C0.manualFmtBytes(296960)]);
    ok('1226-19 (1-2) 사진 압축 단계: 긴 변 1600px·JPEG q0.80 시작 · 단계마다 품질/해상도 감소 · 최저 800px·0.50 · 목표 1MB · 최대 2MB', (function () {
      const L = C0.manualFileLimits, st = L.IMG_STEPS;
      return L.MAX_FILE === 2 * 1024 * 1024 && L.IMG_TARGET === 1024 * 1024 && L.IMG_MAX_DIM === 1600 &&
        st[0].max === 1600 && st[0].q === 0.80 && st.length >= 4 && st[st.length - 1].max <= 800 && st[st.length - 1].q <= 0.50 &&
        st.every((s, i) => i === 0 || (s.max <= st[i - 1].max && s.q <= st[i - 1].q && (s.max < st[i - 1].max || s.q < st[i - 1].q))) &&
        st.every((s) => s.max <= 1600 && s.q <= 0.80 && s.q > 0);
    })(), C0.manualFileLimits.IMG_STEPS);
    ok('1226-19 (1-3) 압축 대상은 jpg/jpeg/png/webp/bmp 만 · gif·svg·pdf·hwp 는 Canvas 로 압축하지 않는다(원본 2MB 제한)',
      C0.manualCanCompressImage('image/jpeg', 'a.jpg') && C0.manualCanCompressImage('image/png', 'a.png') && C0.manualCanCompressImage('image/webp', 'a.webp') && C0.manualCanCompressImage('', 'photo.JPG') &&
      !C0.manualCanCompressImage('image/gif', 'a.gif') && !C0.manualCanCompressImage('image/svg+xml', 'a.svg') && !C0.manualCanCompressImage('application/pdf', 'a.pdf') && !C0.manualCanCompressImage('application/x-hwp', 'a.hwp'), null);
    ok('1226-19 (1-4) normMime: 빈 type·octet-stream 은 확장자로 보정(pdf·hwpx·PPTX·png 등)',
      C0.manualNormMime('', 'a.pdf') === 'application/pdf' && C0.manualNormMime('application/octet-stream', 'a.hwpx') === 'application/vnd.hancom.hwpx' && C0.manualNormMime('', 'x.PNG') === 'image/png' && C0.manualNormMime('text/plain', 'a.txt') === 'text/plain', null);
    const norm19 = C0.manualNormAttachments([
      { title: '입학식 PPT', url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz01234/view' },
      { kind: 'file', fileId: 'fabc123', title: '사진.jpg' },
      { fileId: 'bad id!', url: 'https://example.com/x.pdf', title: '잘못된 id 는 링크로' },
      { fileId: '../evil', title: '무시' },
      { url: 'javascript:alert(1)', title: '무시2' }
    ]);
    ok('1226-19 (1-5) normAttachments: 내부 파일 {kind:file,fileId,title} 과 기존 외부 링크 {title,url} 공존 하위 호환 · 잘못된 fileId·위험 URL 제거',
      norm19.length === 3 && norm19[0].url.indexOf('drive.google.com') >= 0 && !norm19[0].fileId && norm19[1].kind === 'file' && norm19[1].fileId === 'fabc123' && norm19[1].title === '사진.jpg' && norm19[2].url === 'https://example.com/x.pdf' && !norm19[2].fileId, norm19);
    ok('1226-19 (1-6) hub.css: 내부 저장 파일 미리보기(이미지·문서 카드·다운로드 버튼·업로드 안내) 스타일',
      /\.ch-manual-preview-imgwrap \{/.test(hcss) && /\.ch-manual-preview-img \{/.test(hcss) && /\.ch-manual-preview-dl \{/.test(hcss) && /\.ch-manual-preview-doc \{/.test(hcss) && /\.ch-manual-preview-bigdl \{/.test(hcss) && /\.ch-manual-upload-hint \{/.test(hcss), null);
    ok('1226-19 (1-7) 안내 문구: "사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)" · 2MB 초과 안내 "파일이 너무 커요(최대 2MB)…큰 파일은 외부 링크로 추가해 주세요"',
      man.indexOf("var FOLDER_HINT = '사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)'") >= 0 && man.indexOf("var TOO_BIG_MSG = '파일이 너무 커요(최대 2MB). 큰 파일은 외부 링크로 추가해 주세요.'") >= 0, null);

    /* 32-2) 목록 로드·미리보기·다운로드 (로컬 mock DB) */
    const IMG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const PDF_B64 = 'JVBERi0xLjQKJcOkw7zDtsOfCjIgMCBvYmoKPDwvTGVuZ3RoIDMgMCBSPj4Kc3RyZWFtCg==';
    const TXT_B64 = '7JWI64+R66y47J6F64uI64uk';
    const DID19 = '1AbCdEfGhIjKlMnOpQrStUvWxYz01234';
    const DURL19 = 'https://drive.google.com/file/d/' + DID19 + '/view';
    const db19 = baseDb();
    db19.church_manual = {
      m1: { id: 'm1', title: '사진 있는 기준', body: '내용', cat: 'worship', div: 'common', checklist: [], order: 1, updatedAt: 1000, updatedBy: '최성영',
        attachments: [
          { kind: 'file', fileId: 'fimg1', title: '표지사진.jpg' },
          { kind: 'file', fileId: 'fpdf1', title: '계획안.pdf' },
          { kind: 'file', fileId: 'ftxt1', title: '안내문.txt' },
          { title: '입학식 PPT', url: DURL19 }
        ] }
    };
    db19.church_manual_files_meta = {
      fimg1: { id: 'fimg1', name: '표지사진.jpg', mime: 'image/jpeg', size: 296960, origSize: 3565158, compressed: true, div: 'common', updatedAt: 1000, updatedBy: '최성영' },
      fpdf1: { id: 'fpdf1', name: '계획안.pdf', mime: 'application/pdf', size: 120000, origSize: 120000, compressed: false, div: 'common', updatedAt: 1000, updatedBy: '최성영' },
      ftxt1: { id: 'ftxt1', name: '안내문.txt', mime: 'text/plain', size: 11, origSize: 11, compressed: false, div: 'common', updatedAt: 1000, updatedBy: '최성영' }
    };
    db19.church_manual_files_data = {
      fimg1: { id: 'fimg1', name: '표지사진.jpg', mime: 'image/jpeg', size: 296960, data: IMG_B64 },
      fpdf1: { id: 'fpdf1', name: '계획안.pdf', mime: 'application/pdf', size: 120000, data: PDF_B64 },
      ftxt1: { id: 'ftxt1', name: '안내문.txt', mime: 'text/plain', size: 11, data: TXT_B64 }
    };
    db19.church_manual_links = { l1: { id: 'l1', title: '옛 공과 링크', url: DURL19, div: 'common', order: 1, updatedAt: 900 } };
    const w1 = makeDom({ db: db19 });
    w1.eval(read('manual.js'));
    w1.CHDialog = { confirm: function () { return Promise.resolve(true); }, alert: function (m) { w1.__alerts.push(String(m)); return Promise.resolve(); }, prompt: function (m, d) { return Promise.resolve(d); }, choice: function (m, o) { return Promise.resolve(o && o[0] ? o[0].value : null); } };
    const mh19 = { open: 0, close: 0 };
    w1.MH = { open: function (e, fn) { mh19.open++; }, close: function (e) { mh19.close++; } };
    const owner19 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    const body1 = w1.document.createElement('div'); w1.document.body.appendChild(body1);
    w1.CH.manualView(body1, owner19); await tick(200);
    const gets19 = (p) => w1.__calls.filter((c) => c.m === 'GET' && c.p.indexOf(p) === 0).length;
    ok('1226-19 (2-1) 목록 로드: 메타(META_PATH)만 읽고 본문(DATA_PATH)은 한 번도 안 읽는다',
      gets19('church_manual_files_meta') === 1 && gets19('church_manual_files_data') === 0, { meta: gets19('church_manual_files_meta'), data: gets19('church_manual_files_data') });
    ok('1226-19 (2-2) 카드 📎 표시 + 레거시 링크(church_manual_links) 그대로 보인다',
      !!body1.querySelector('.ch-mitem-attmark') && txt(body1.querySelector('.ch-manual-links')).indexOf('옛 공과 링크') >= 0 && !!body1.querySelector('.ch-manual-links .ch-manual-link'), txt(body1.querySelector('.ch-manual-links')));
    body1.querySelector('.ch-mitem-hd').click(); await tick(60);
    const pop1 = body1.querySelector('.ch-manual-popup');
    const fls1 = () => Array.from(pop1.querySelectorAll('.ch-manual-atts .ch-manual-file-link'));
    ok('1226-19 (2-3) 항목 팝업: 내부 파일 3개 .ch-manual-file-link · 압축 전→후 표시(3.4MB → 290KB) · Drive 링크는 .ch-manual-preview-link 그대로',
      fls1().length === 3 && txt(fls1()[0]).indexOf('표지사진.jpg') >= 0 && txt(fls1()[0]).indexOf('3.4MB → 290KB') >= 0 && fls1()[0].getAttribute('data-file-id') === 'fimg1' && !fls1()[0].getAttribute('target') && !!pop1.querySelector('.ch-manual-preview-link'), fls1().map((a) => txt(a)));
    fls1()[0].click(); await tick(80);
    const ovImg = w1.document.getElementById('chManualPreviewOv');
    ok('1226-19 (2-4) 사진 파일 클릭 → 본문 1건 지연 로드 → 모달 <img data:image/jpeg;base64,…> · ⬇ 다운로드(download=원본 이름) · 크기 · ✕ · MH 등록',
      gets19('church_manual_files_data') === 1 && !!ovImg && !!ovImg.querySelector('.ch-manual-preview-img') && ovImg.querySelector('.ch-manual-preview-img').getAttribute('src') === 'data:image/jpeg;base64,' + IMG_B64 && ovImg.querySelector('.ch-manual-preview-img').getAttribute('alt') === '표지사진.jpg' &&
      (function () { const d = ovImg.querySelector('.ch-manual-preview-dl'); return !!d && d.getAttribute('download') === '표지사진.jpg' && (d.getAttribute('href') || '').indexOf('blob:') === 0; })() && txt(ovImg.querySelector('.ch-manual-preview-size')) === '290KB' && !!ovImg.querySelector('.ch-manual-preview-x') && mh19.open === 1,
      ovImg ? { data: gets19('church_manual_files_data'), dl: ovImg.querySelector('.ch-manual-preview-dl') ? ovImg.querySelector('.ch-manual-preview-dl').getAttribute('download') : null, mh: mh19.open } : { data: gets19('church_manual_files_data') });
    ovImg.querySelector('.ch-manual-preview-x').click(); await tick(20);
    ok('1226-19 (2-5) ✕ 닫기 → 모달 제거 · MH.close 호출', !w1.document.getElementById('chManualPreviewOv') && mh19.close === 1, { close: mh19.close });
    fls1()[0].click(); await tick(60);
    ok('1226-19 (2-6) 같은 파일 다시 열면 세션 메모리 캐시 재사용 — 본문 GET 추가 0',
      gets19('church_manual_files_data') === 1 && !!w1.document.getElementById('chManualPreviewOv'), gets19('church_manual_files_data'));
    w1.document.querySelector('#chManualPreviewOv .ch-manual-preview-x').click(); await tick(20);
    w1.CH.manualLoadPdfJs = function () { return Promise.reject(new Error('offline')); };
    fls1()[1].click(); await tick(80);
    const ovPdf = w1.document.getElementById('chManualPreviewOv');
    ok('1226-19 (2-7) PDF 파일(1226-21 기준 갱신) → pdf.js 실패 시 blob iframe 없이 안내 카드(다시 시도·새 탭·⬇ 다운로드) + ⬇ 다운로드(download=계획안.pdf) 항상 있음',
      gets19('church_manual_files_data') === 2 && !!ovPdf && !ovPdf.querySelector('iframe') && !!ovPdf.querySelector('.ch-manual-preview-pdffallback') && !!ovPdf.querySelector('.ch-manual-preview-retry') && ovPdf.querySelector('.ch-manual-preview-fallback-new').getAttribute('href') === 'blob:x' && ovPdf.querySelector('.ch-manual-preview-fallback-dl').getAttribute('download') === '계획안.pdf' && ovPdf.querySelector('.ch-manual-preview-dl').getAttribute('download') === '계획안.pdf' && ovPdf.querySelector('.ch-manual-preview-dl').getAttribute('href') === 'blob:x', ovPdf ? txt(ovPdf.querySelector('.ch-manual-preview-hd')) : null);
    ovPdf.querySelector('.ch-manual-preview-x').click(); await tick(20);
    fls1()[2].click(); await tick(80);
    const ovDoc = w1.document.getElementById('chManualPreviewOv');
    ok('1226-19 (2-8) 기타 문서(TXT) → 파일 카드 모달 + 큰 ⬇ 다운로드 버튼(download=안내문.txt)',
      gets19('church_manual_files_data') === 3 && !!ovDoc && !ovDoc.querySelector('.ch-manual-preview-img') && !ovDoc.querySelector('iframe') && txt(ovDoc.querySelector('.ch-manual-preview-docname')) === '안내문.txt' &&
      (function () { const d = ovDoc.querySelector('.ch-manual-preview-bigdl'); return !!d && d.getAttribute('download') === '안내문.txt' && d.getAttribute('href') === 'blob:x'; })() && !!ovDoc.querySelector('.ch-manual-preview-dl'), ovDoc ? txt(ovDoc.querySelector('.ch-manual-preview-doc')) : null);
    ovDoc.querySelector('.ch-manual-preview-x').click(); await tick(20);
    pop1.querySelector('.ch-manual-preview-link').click(); await tick(40);
    const ovDrive = w1.document.getElementById('chManualPreviewOv');
    ok('1226-19 (2-9) 기존 Drive 링크 클릭 → 기존 드라이브 미리보기 모달(iframe /preview · 새 탭) 그대로',
      !!ovDrive && ovDrive.querySelector('.ch-manual-preview-frame').getAttribute('src') === 'https://drive.google.com/file/d/' + DID19 + '/preview' && !!ovDrive.querySelector('.ch-manual-preview-new'), ovDrive ? ovDrive.querySelector('.ch-manual-preview-frame').getAttribute('src') : null);
    ovDrive.querySelector('.ch-manual-preview-x').click(); await tick(20);

    /* 32-3) 수정 화면 업로드 → 저장 → 메타·본문 쓰기 (로컬 mock DB) */
    pop1.querySelector('.ch-mitem-edit').click(); await tick(60);
    const form1 = body1.querySelector('.ch-manual-form');
    ok('1226-19 (3-1) 수정 화면 업로드 영역: ⬆️ 파일 올리기 버튼 · "사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)" · 기존 첨부(내부 3 + Drive 1) 그대로',
      !!form1 && !!form1.querySelector('.ch-manual-upload-btn') && txt(form1.querySelector('.ch-manual-upload-hint')) === '사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)' && form1.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length === 4, form1 ? form1.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length : null);
    const uploadFile19 = async (w, form, file) => {
      form.querySelector('.ch-manual-upload-btn').click(); await tick(20);
      const inp = w.document.querySelector('.ch-manual-upload-input');
      Object.defineProperty(inp, 'files', { value: [file], configurable: true });
      inp.dispatchEvent(new w.Event('change', { bubbles: true }));
    };
    const writes19 = () => w1.__calls.filter((c) => c.m !== 'GET' && c.p.indexOf('church_log') !== 0);
    const before3 = writes19().length;
    const smallTxt = new w1.File(['안내문입니다'], '새 안내문.txt', { type: 'text/plain' });
    await uploadFile19(w1, form1, smallTxt); await tick(200);
    ok('1226-19 (3-2) TXT 업로드: pending 첨부 + 용량 표시(18B) · 저장 전에는 DB에 쓰지 않는다',
      form1.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length === 5 && txt(body1).indexOf('저장을 누르면 반영됩니다') >= 0 && txt(form1.querySelectorAll('.ch-manual-file-link')[3]).indexOf('새 안내문.txt') >= 0 && txt(form1.querySelectorAll('.ch-manual-file-link')[3]).indexOf('18B') >= 0 && writes19().length === before3,
      { rows: form1.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length, msg: txt(body1.querySelector('.ch-manual-msg')), writes: writes19().length - before3 });
    form1.querySelector('.ch-manual-save').click(); await tick(300);
    const m1a = w1.__db.church_manual.m1;
    const newAtt = m1a.attachments.find((a) => a.title === '새 안내문.txt');
    const newFid = newAtt && newAtt.fileId;
    const metaRec = newFid && w1.__db.church_manual_files_meta[newFid];
    const dataRec = newFid && w1.__db.church_manual_files_data[newFid];
    const putPaths = w1.__calls.filter((c) => c.m === 'PUT').map((c) => c.p);
    ok('1226-19 (3-3) 저장 → 새 파일 메타(META_PATH: name·mime·size·origSize·compressed·div·updatedAt·updatedBy) + 본문(DATA_PATH: base64) + 항목 attachments {kind:file,fileId} · 메타/본문을 항목보다 먼저 쓴다',
      !!newFid && newAtt.kind === 'file' && !!metaRec && metaRec.name === '새 안내문.txt' && metaRec.mime === 'text/plain' && metaRec.size === 18 && metaRec.origSize === 18 && metaRec.compressed === false && metaRec.div === 'common' && !!metaRec.updatedBy && !!dataRec && dataRec.data === Buffer.from('안내문입니다', 'utf8').toString('base64') &&
      putPaths.indexOf('church_manual_files_meta/' + newFid) >= 0 && putPaths.indexOf('church_manual_files_data/' + newFid) >= 0 && putPaths.indexOf('church_manual/m1') > putPaths.indexOf('church_manual_files_data/' + newFid) &&
      m1a.attachments.length === 5 && m1a.attachments.filter((a) => a.url).length === 1,
      { fid: newFid, meta: metaRec, dataLen: dataRec && dataRec.data ? dataRec.data.length : 0, puts: putPaths });
    ok('1226-19 (3-4) 저장 때 기존 파일(fimg1·fpdf1·ftxt1)의 메타·본문은 다시 쓰지 않는다',
      putPaths.filter((p) => p.indexOf('church_manual_files_meta/') === 0).length === 1 && putPaths.filter((p) => p.indexOf('church_manual_files_data/') === 0).length === 1 && !!w1.__db.church_manual_files_meta.fimg1 && !!w1.__db.church_manual_files_data.fimg1, putPaths);

    /* 32-4) 2MB 초과 차단 · 사진 자동 압축 */
    body1.querySelector('.ch-mitem-hd').click(); await tick(60);
    body1.querySelector('.ch-manual-popup .ch-mitem-edit').click(); await tick(60);
    const form2 = body1.querySelector('.ch-manual-form');
    w1.__alerts.length = 0;
    const before4 = writes19().length;
    const bigTxt = new w1.File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(bigTxt, 'size', { value: 2 * 1024 * 1024 + 1 });
    await uploadFile19(w1, form2, bigTxt); await tick(150);
    ok('1226-19 (4-1) 2MB 초과 일반 파일(PDF) 차단: "파일이 너무 커요(최대 2MB). 큰 파일은 외부 링크로 추가해 주세요." 안내 · 첨부 변화 없음 · DB 쓰기 0',
      w1.__alerts.some((m) => m.indexOf('파일이 너무 커요(최대 2MB)') >= 0 && m.indexOf('큰 파일은 외부 링크로 추가해 주세요') >= 0) && form2.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length === 5 && writes19().length === before4,
      { alerts: w1.__alerts, rows: form2.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length, writes: writes19().length - before4 });
    ok('1226-19 (4-2) 정확히 2MB 파일은 허용 경계 (MAX_FILE = 2,097,152B, 초과분만 차단)', /if \(out\.blob\.size > MAX_FILE\)/.test(man) && !/out\.blob\.size >= MAX_FILE/.test(man), null);
    let compArgs = null;
    w1.CH.manualCompressImage = function (f) {
      compArgs = { name: f.name, size: f.size };
      const blob = new w1.Blob([new Array(290 * 1024 + 1).join('a')], { type: 'image/jpeg' });
      return Promise.resolve({ blob: blob, width: 1600, height: 1200, quality: 0.8, step: 0, max: 1600 });
    };
    const bigImg = new w1.File(['x'], '표지.png', { type: 'image/png' });
    Object.defineProperty(bigImg, 'size', { value: Math.round(3.4 * 1024 * 1024) });
    await uploadFile19(w1, form2, bigImg); await tick(400);
    const imgRow = Array.from(form2.querySelectorAll('.ch-manual-file-link')).find((a) => txt(a).indexOf('표지.png') >= 0);
    ok('1226-19 (4-3) 사진(PNG) 업로드 → 자동 압축 호출 · 압축 전→후 용량 표시(3.4MB → 290KB) · JPEG 로 pending 첨부',
      !!compArgs && compArgs.name === '표지.png' && !!imgRow && txt(imgRow).indexOf('3.4MB → 290KB') >= 0 && txt(body1.querySelector('.ch-manual-msg')).indexOf('3.4MB → 290KB (사진 자동 압축)') >= 0 && form2.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length === 6,
      { compArgs, row: imgRow ? txt(imgRow) : null, msg: txt(body1.querySelector('.ch-manual-msg')) });
    form2.querySelector('.ch-manual-save').click(); await tick(400);
    const m1b = w1.__db.church_manual.m1;
    const imgAtt = m1b.attachments.find((a) => a.title === '표지.png');
    const imgMeta = imgAtt && w1.__db.church_manual_files_meta[imgAtt.fileId];
    const imgData = imgAtt && w1.__db.church_manual_files_data[imgAtt.fileId];
    ok('1226-19 (4-4) 압축 사진 저장: 메타 mime=image/jpeg · size=290KB · origSize=3.4MB · compressed=true · 본문 base64',
      !!imgMeta && imgMeta.mime === 'image/jpeg' && imgMeta.size === 290 * 1024 && imgMeta.origSize === Math.round(3.4 * 1024 * 1024) && imgMeta.compressed === true && !!imgData && imgData.mime === 'image/jpeg' && imgData.data.length > 1000,
      imgMeta);

    /* 32-5) 압축 후에도 2MB 초과면 차단 */
    body1.querySelector('.ch-mitem-hd').click(); await tick(60);
    body1.querySelector('.ch-manual-popup .ch-mitem-edit').click(); await tick(60);
    const form3 = body1.querySelector('.ch-manual-form');
    w1.__alerts.length = 0;
    w1.CH.manualCompressImage = function () { return Promise.resolve({ blob: { size: 2 * 1024 * 1024 + 5, type: 'image/jpeg' }, width: 800, height: 600, quality: 0.5, step: 6, max: 800 }); };
    const hugeImg = new w1.File(['x'], '초고화질.png', { type: 'image/png' });
    Object.defineProperty(hugeImg, 'size', { value: 9 * 1024 * 1024 });
    await uploadFile19(w1, form3, hugeImg); await tick(200);
    ok('1226-19 (5-1) 사진을 압축해도 2MB 초과면 차단 안내("사진을 압축해도 … 최대 2MB를 넘어요") · 첨부 안 됨',
      w1.__alerts.some((m) => m.indexOf('사진을 압축해도') >= 0 && m.indexOf('최대 2MB를 넘어요') >= 0) && form3.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length === 6,
      { alerts: w1.__alerts, rows: form3.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length });

    /* 32-6) 내부 파일 삭제(메타+본문 함께) · 항목 삭제 */
    const rows3 = Array.from(form3.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow'));
    const imgRow3 = rows3.find((r) => txt(r).indexOf('표지.png') >= 0);
    imgRow3.querySelector('.ch-manual-att-del').click(); await tick(30);
    form3.querySelector('.ch-manual-save').click(); await tick(350);
    const dels1 = w1.__calls.filter((c) => c.m === 'DELETE').map((c) => c.p);
    ok('1226-19 (6-1) 수정 화면에서 내부 파일 삭제 → 저장 때 메타+본문 함께 DELETE · 외부 링크(church_manual_links·Drive 첨부)는 그대로',
      !!imgAtt && !w1.__db.church_manual_files_meta[imgAtt.fileId] && !w1.__db.church_manual_files_data[imgAtt.fileId] && dels1.indexOf('church_manual_files_meta/' + imgAtt.fileId) >= 0 && dels1.indexOf('church_manual_files_data/' + imgAtt.fileId) >= 0 &&
      !dels1.some((p) => p.indexOf('church_manual_links') === 0) && !!w1.__db.church_manual_links.l1 && w1.__db.church_manual.m1.attachments.some((a) => a.url && a.url.indexOf('drive.google.com') >= 0) && !w1.__db.church_manual.m1.attachments.some((a) => a.title === '표지.png'),
      { dels: dels1, atts: w1.__db.church_manual.m1.attachments });
    body1.querySelector('.ch-mitem-hd').click(); await tick(60);
    body1.querySelector('.ch-manual-popup .ch-mitem-del').click(); await tick(350);
    const dels2 = w1.__calls.filter((c) => c.m === 'DELETE').map((c) => c.p);
    ok('1226-19 (6-2) 기준 항목 삭제 → 그 항목의 내부 파일 3개 메타+본문도 함께 삭제 · church_manual_links 는 건드리지 않음',
      !w1.__db.church_manual.m1 && ['fimg1', 'fpdf1', 'ftxt1'].every((id) => !w1.__db.church_manual_files_meta[id] && !w1.__db.church_manual_files_data[id]) && ['fimg1', 'fpdf1', 'ftxt1'].every((id) => dels2.indexOf('church_manual_files_meta/' + id) >= 0 && dels2.indexOf('church_manual_files_data/' + id) >= 0) &&
      !!w1.__db.church_manual_links.l1 && dels2.filter((p) => p.indexOf('church_manual_links') === 0).length === 0,
      dels2);

    /* 32-7) 권한: 수정 권한 없는 교사는 업로드·수정 불가, 열람·미리보기는 가능 / "수정" 권한 교사는 가능 */
    const w3 = makeDom({ db: db19 });
    w3.eval(read('manual.js'));
    const teacher19 = { key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', perms: { elem: 'view' } };
    const body3 = w3.document.createElement('div'); w3.document.body.appendChild(body3);
    w3.CH.manualView(body3, teacher19); await tick(200);
    ok('1226-19 (7-1) 수정 권한 없는 교사: 추가·업로드 버튼 없음 · 업로드 안내 문구 없음',
      !body3.querySelector('.ch-manual-add') && !body3.querySelector('.ch-manual-upload-btn') && !body3.querySelector('.ch-manual-form') && txt(body3).indexOf('사진 자동 압축') < 0, txt(body3).slice(0, 120));
    body3.querySelector('.ch-mitem-hd').click(); await tick(60);
    ok('1226-19 (7-2) 권한 없는 교사 팝업: 수정·삭제 버튼 없음 · 내부 파일 링크 3개는 그대로',
      !body3.querySelector('.ch-mitem-edit') && !body3.querySelector('.ch-mitem-del') && body3.querySelectorAll('.ch-manual-file-link').length === 3, body3.querySelectorAll('.ch-manual-file-link').length);
    body3.querySelector('.ch-manual-file-link').click(); await tick(80);
    ok('1226-19 (7-3) 권한 없는 교사도 파일 클릭 → 미리보기 모달 열림 (본문 GET 1회)',
      !!w3.document.getElementById('chManualPreviewOv') && w3.__calls.filter((c) => c.m === 'GET' && c.p.indexOf('church_manual_files_data') === 0).length === 1, null);
    const w4 = makeDom({ db: db19 });
    w4.eval(read('manual.js'));
    const editor19 = { key: 'u_km', name: '김지훈', role: 'teacher', dept: '초등부', perms: { manual: 'edit' } };
    const body4 = w4.document.createElement('div'); w4.document.body.appendChild(body4);
    w4.CH.manualView(body4, editor19); await tick(200);
    body4.querySelector('.ch-mitem-hd').click(); await tick(60);
    body4.querySelector('.ch-manual-popup .ch-mitem-edit').click(); await tick(60);
    ok('1226-19 (7-4) "수정" 권한 교사는 업로드 버튼·안내 문구·첨부 삭제·저장 버튼이 열린다',
      !!body4.querySelector('.ch-manual-upload-btn') && txt(body4.querySelector('.ch-manual-upload-hint')) === '사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)' && !!body4.querySelector('.ch-manual-att-del') && !!body4.querySelector('.ch-manual-save'), null);
    ok('1226-19 (7-5) manual.js 권한 가드: 업로드·삭제 함수가 admin 확인 · 삭제 전 확인창(C.confirm)',
      /function startUpload\(file, draft, repaint\) \{\n\s+if \(!admin \|\| !file\) return;/.test(man) && /function pickAndUpload\(draft, repaint\) \{\n\s+if \(!admin \|\| upload\) return;/.test(man) && /기준을 삭제할까요\?/.test(man) && /if \(!admin\) return;/.test(man), null);
  }

  /* --- 33) 1226-20: 교사 매뉴얼 다중업로드·사진 올리기·썸네일·앱 안 PDF/텍스트 미리보기 --- */
  {
    const man20 = read('manual.js'), hcss20 = read('hub.css'), sw20 = read('sw.js'), html20 = read('index.html');
    ok('1226-20 (0-1) 캐시 버전 승계 1226-20 → 1226-31 (index.html ?v= 전부 · sw.js VERSION)', (function () {
      const m = /var VERSION = "([^"]+)"/.exec(sw20); const v = m ? m[1] : '';
      const vs = html20.match(/\?v=[^"']+/g) || [];
      return v === '1226-31' && vs.length > 0 && vs.every((x) => x === '?v=1226-31');
    })(), null);
    ok('1226-20 (0-2) manual.js: multiple·image/* 사진 버튼·순차 큐(처리 중 n/N)·결과 요약 토스트·텍스트 200KB 컷·pdf.js CDN 상수',
      /inp\.multiple = true/.test(man20) && /inp\.accept = 'image\/\*'/.test(man20) && man20.indexOf('📷 사진 올리기') >= 0 && man20.indexOf("'⬆️ 처리 중 ('") >= 0 && man20.indexOf("'개 추가'") >= 0 && /var TEXT_PREVIEW_MAX = 200 \* 1024/.test(man20) && /cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/3\.11\.174\/pdf\.min\.js/.test(man20) && /function manualToast\(/.test(man20), null);
    ok('1226-20 (0-3) hub.css: 업로드 두 버튼 한 줄·썸네일·미리보기 배지·텍스트/PDF canvas/폴백 스타일',
      /\.ch-manual-upload-row \{/.test(hcss20) && /\.ch-manual-photo-btn \{/.test(hcss20) && /\.ch-manual-file-thumb \{/.test(hcss20) && /\.ch-manual-file-pv \{/.test(hcss20) && /\.ch-manual-preview-pdf \{/.test(hcss20) && /\.ch-manual-preview-pdfpage \{/.test(hcss20) && /\.ch-manual-preview-text \{/.test(hcss20), null);
    ok('1226-20 (0-4) 목록 로드 때 본문 자동 GET 금지 유지 (loadPaths 에 DATA_PATH 없음) · Drive 미리보기 helper 유지',
      /C\.loadPaths\(\[PATH, CATS_PATH, LINKS_PATH, META_PATH\]/.test(man20) && !/loadPaths\([^\n]*DATA_PATH/.test(man20) && /C\.manualDrivePreviewUrl = drivePreviewUrl/.test(man20) && /C\.manualOpenPreview = openManualPreview/.test(man20), null);

    const IMG_B64_20 = 'UE5HREFUQQ==';
    const PDF_B64_20 = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n', 'utf8').toString('base64');
    const DID20 = '1AbCdEfGhIjKlMnOpQrStUvWxYz01234';
    const DURL20 = 'https://drive.google.com/file/d/' + DID20 + '/view';
    const db20 = baseDb();
    db20.church_manual = {
      m1: { id: 'm1', title: '입학식 안내', body: '입학식 준비 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 1, updatedAt: 1000, updatedBy: '최성영',
        attachments: [{ title: '입학식 PPT', url: DURL20 }, { title: '외부 계획서', url: 'https://example.com/plan.pdf' }] },
      m2: { id: 'm2', title: '업로드할 기준', body: '다중 업로드 시험용 기준입니다.', cat: 'worship', div: 'common', checklist: [], order: 2, updatedAt: 1001, updatedBy: '최성영', attachments: [] },
      m3: { id: 'm3', title: '유치부 견학', body: '견학 계획안입니다.', cat: 'worship', div: 'common', checklist: [], order: 3, updatedAt: 1002, updatedBy: '최성영',
        attachments: [{ kind: 'file', fileId: 'fpdf20', title: '계획안.pdf' }] }
    };
    db20.church_manual_files_meta = {
      fpdf20: { id: 'fpdf20', name: '계획안.pdf', mime: 'application/pdf', size: 64, origSize: 64, compressed: false, div: 'common', updatedAt: 1000, updatedBy: '최성영' }
    };
    db20.church_manual_files_data = {
      fpdf20: { id: 'fpdf20', name: '계획안.pdf', mime: 'application/pdf', size: 64, data: PDF_B64_20 }
    };
    db20.church_manual_links = { l1: { id: 'l1', title: '옛 공과 링크', url: DURL20, div: 'common', order: 1, updatedAt: 900 } };
    const OWNER20 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    const UA_MOBILE_20 = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
    const openManual20 = async (w) => {
      w.CHDialog = { confirm: () => Promise.resolve(true), alert: (m) => { w.__alerts.push(String(m)); return Promise.resolve(); }, prompt: (m, d) => Promise.resolve(d), choice: (m, o) => Promise.resolve(o && o[0] ? o[0].value : null) };
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.manualView(body, OWNER20); await tick(200);
      return body;
    };
    const openEdit20 = async (body) => {
      body.querySelector('.ch-mitem[data-id="m2"] .ch-mitem-hd').click(); await tick(50);
      body.querySelector('.ch-manual-popup .ch-mitem-edit').click(); await tick(50);
      return body.querySelector('.ch-manual-form');
    };
    const waitFor20 = async (fn, timeout) => {
      const end = Date.now() + (timeout || 5000);
      while (Date.now() < end) { let v = null; try { v = fn(); } catch (e) {} if (v) return v; await tick(20); }
      return null;
    };
    const pick20 = async (w, form, files, photo) => {
      const btn = photo ? form.querySelector('.ch-manual-photo-btn') : form.querySelector('.ch-manual-upload-btn');
      btn.click(); await tick(10);
      const inp = w.document.querySelector(photo ? '.ch-manual-photo-input' : '.ch-manual-upload-input');
      if (!inp) return null;
      const meta = { multiple: inp.multiple === true, accept: inp.getAttribute('accept'), pick: inp.getAttribute('data-pick'), inputClass: inp.className };
      Object.defineProperty(inp, 'files', { value: files, configurable: true });
      inp.dispatchEvent(new w.Event('change', { bubbles: true }));
      return meta;
    };
    const dataGets20 = (w) => w.__calls.filter((c) => c.m === 'GET' && c.p.indexOf('church_manual_files_data') === 0).length;
    const writes20 = (w) => w.__calls.filter((c) => c.m !== 'GET' && c.p.indexOf('church_log') !== 0);

    /* 33-1) 텍스트 미리보기 helper: UTF-8·BOM·200KB 안전 컷 */
    const wT = makeDom({ db: baseDb() }); wT.eval(read('manual.js'));
    const bigTxt = Array(40000).join('가나다라마바사 ');
    const bigPrev = wT.CH.manualDecodeTextPreview(Buffer.from(bigTxt, 'utf8').toString('base64'), 200 * 1024);
    const smallPrev = wT.CH.manualDecodeTextPreview(Buffer.from('\uFEFF안내문입니다.\n둘째 줄', 'utf8').toString('base64'));
    ok('1226-20 (1-1) 텍스트 미리보기: UTF-8 한글·BOM 제거 · 200KB 안전 컷(truncated·totalBytes·shownBytes)',
      smallPrev.text === '안내문입니다.\n둘째 줄' && !smallPrev.truncated && bigPrev.truncated && bigPrev.totalBytes > 200 * 1024 && bigPrev.shownBytes === 200 * 1024 && bigPrev.text.indexOf('가나다라마바사') === 0 && bigPrev.text.length > 10000,
      { small: smallPrev.text.slice(0, 20), cut: bigPrev.truncated, total: bigPrev.totalBytes, shown: bigPrev.shownBytes });
    ok('1226-20 (1-2) 텍스트 대상: text/*·application/json·csv·txt/json/md 확장자 · 이미지·PDF·HWP 는 제외',
      wT.CH.manualIsTextPreview('text/plain', 'a.txt') && wT.CH.manualIsTextPreview('text/csv', 'a.csv') && wT.CH.manualIsTextPreview('application/json', 'a.json') && wT.CH.manualIsTextPreview('', '메모.md') &&
      !wT.CH.manualIsTextPreview('image/png', 'a.png') && !wT.CH.manualIsTextPreview('application/pdf', 'a.pdf') && !wT.CH.manualIsTextPreview('application/x-hwp', 'a.hwp'), null);

    /* 33-2) 다중 업로드 큐: 5개 중 4개 성공 + 2MB 초과 1개 제외 → 계속 진행 · 요약 토스트 */
    const w1 = makeDom({ db: db20 }); w1.eval(read('manual.js'));
    const body1 = await openManual20(w1);
    ok('1226-20 (2-1) 목록 로드: 메타만 GET(본문 GET 0) · 카드 3개 · Drive 링크 그대로',
      dataGets20(w1) === 0 && body1.querySelectorAll('.ch-mitem').length === 3 && body1.querySelectorAll('.ch-manual-links .ch-manual-link').length === 1,
      { data: dataGets20(w1), cards: body1.querySelectorAll('.ch-mitem').length });
    const form1 = await openEdit20(body1);
    const inspectPhoto = await pick20(w1, form1, [], true);
    const inspectFile = await pick20(w1, form1, [], false);
    ok('1226-20 (2-2) 버튼: 📷 사진 올리기(accept=image/* · multiple · data-pick=photo) · ⬆️ 파일 올리기(multiple · accept 미지정 · data-pick=file) · 두 버튼 한 줄',
      !!inspectPhoto && inspectPhoto.accept === 'image/*' && inspectPhoto.multiple && inspectPhoto.pick === 'photo' && inspectPhoto.inputClass.indexOf('ch-manual-photo-input') >= 0 &&
      !!inspectFile && inspectFile.accept === null && inspectFile.multiple && inspectFile.pick === 'file' && !!form1.querySelector('.ch-manual-upload-row .ch-manual-upload-btn') && !!form1.querySelector('.ch-manual-upload-row .ch-manual-photo-btn'),
      { inspectPhoto, inspectFile });
    ok('1226-20 (2-3) 사진 버튼 문구·차분한 스타일(primary 아님) · 기존 업로드 안내 문구 유지',
      txt(form1.querySelector('.ch-manual-photo-btn')) === '📷 사진 올리기' && !form1.querySelector('.ch-manual-photo-btn').classList.contains('primary') && txt(form1.querySelector('.ch-manual-upload-hint')) === '사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)', txt(form1.querySelector('.ch-manual-photo-btn')));

    const seen20 = [];
    const attBox1 = form1.querySelector('.ch-manual-atts-edit');
    const mo = new w1.MutationObserver((muts) => {
      muts.forEach((mu) => Array.from(mu.addedNodes || []).forEach((n) => {
        if (n && n.nodeType === 1) {
          const t = n.classList && n.classList.contains('ch-manual-upload-t') ? n : (n.querySelector ? n.querySelector('.ch-manual-upload-t') : null);
          if (t && t.textContent) seen20.push(t.textContent);
        }
      }));
    });
    mo.observe(attBox1, { childList: true, subtree: true });
    const beforeW20 = writes20(w1).length;
    const fA = new w1.File(['첫 번째 안내문'], 'a.txt', { type: 'text/plain' });
    const fB = new w1.File(['두 번째 안내문'], 'b.txt', { type: 'text/plain' });
    const fBig = new w1.File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(fBig, 'size', { value: 2 * 1024 * 1024 + 1 });
    const fC = new w1.File(['세 번째 안내문'], 'c.txt', { type: 'text/plain' });
    const fD = new w1.File(['네 번째 안내문'], 'd.txt', { type: 'text/plain' });
    await pick20(w1, form1, [fA, fB, fC, fBig, fD], false);
    const doneMixed = await waitFor20(() => form1.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length === 4 && !form1.querySelector('.ch-manual-upload-t'), 8000);
    mo.disconnect();
    const q1 = { msg: txt(w1.document.querySelector('.ch-manual-msg')), toast: txt(w1.document.getElementById('chManualToast')), rows: Array.from(w1.document.querySelectorAll('.ch-manual-form .ch-manual-file-link')).map(txt), alerts: w1.__alerts.length };
    ok('1226-20 (2-4) 5개 동시 선택 → 순차 처리(처리 중 (2/5): b.txt · (4/5) big.pdf) · 4개 추가 후 초과 파일도 지나 5번째까지 계속',
      !!doneMixed && seen20.some((t) => t === '⬆️ 처리 중 (2/5): b.txt') && seen20.some((t) => t.indexOf('(4/5): big.pdf') >= 0) && q1.rows.length === 4 && q1.rows.some((t) => t.indexOf('d.txt') >= 0) && q1.rows.some((t) => t.indexOf('b.txt') >= 0), { seen: seen20, rows: q1.rows });
    ok('1226-20 (2-5) 결과 요약: "4개 추가 · 1개 제외(2MB 초과: big.pdf)" 메시지 + 토스트 · 저장 전 DB 쓰기 0',
      q1.msg.indexOf('4개 추가 · 1개 제외(2MB 초과: big.pdf)') >= 0 && q1.msg.indexOf('저장을 누르면 반영됩니다') >= 0 && q1.toast === '4개 추가 · 1개 제외(2MB 초과: big.pdf)' && writes20(w1).length === beforeW20,
      { msg: q1.msg, toast: q1.toast, writes: writes20(w1).length - beforeW20 });

    /* 33-3) 사진 올리기 → pending 썸네일 · 저장 전 미리보기(DB GET 0) */
    let compCalls20 = 0;
    w1.CH.manualCompressImage = function () { compCalls20++; return Promise.resolve({ blob: new w1.Blob(['x'.repeat(100)], { type: 'image/jpeg' }), width: 10, height: 10, quality: 0.8, step: 0, max: 1600 }); };
    const fPhoto = new w1.File(['PNGDATA'], '표지.png', { type: 'image/png' });
    await pick20(w1, form1, [fPhoto], true);
    const gotPhotoRow = await waitFor20(() => Array.from(form1.querySelectorAll('.ch-manual-form .ch-manual-file-link')).find((a) => a.textContent.indexOf('표지.png') >= 0) && !form1.querySelector('.ch-manual-upload-t'), 5000);
    const photoLink = Array.from(form1.querySelectorAll('.ch-manual-form .ch-manual-file-link')).find((a) => a.textContent.indexOf('표지.png') >= 0);
    const photoThumb = photoLink && photoLink.querySelector('.ch-manual-file-thumb');
    ok('1226-20 (3-1) 📷 사진 올리기 → 이미지 원본 유지(pending) · 작은 썸네일 <img data:image/png;base64,…> 즉시 표시 · \"미리보기\" 배지 · DB 쓰기 0',
      !!gotPhotoRow && compCalls20 === 1 && !!photoLink && !!photoThumb && String(photoThumb.getAttribute('src')).indexOf('data:image/png;base64,') === 0 && txt(photoLink.querySelector('.ch-manual-file-pv')) === '미리보기' && writes20(w1).length === beforeW20,
      { comp: compCalls20, thumb: photoThumb ? String(photoThumb.getAttribute('src')).slice(0, 30) : null, link: photoLink ? photoLink.textContent : null });
    const dgBeforePending = dataGets20(w1);
    photoLink.click(); await waitFor20(() => w1.document.querySelector('#chManualPreviewOv .ch-manual-preview-img'), 3000);
    const pvPending = w1.document.getElementById('chManualPreviewOv');
    ok('1226-20 (3-2) 저장 전(pending) 사진 클릭 → DB 본문 GET 없이 즉시 미리보기 모달(img·저장 전 배지·⬇ 다운로드) · PENDING 유지',
      !!pvPending && dataGets20(w1) === dgBeforePending && pvPending.querySelector('.ch-manual-preview-img').getAttribute('src') === 'data:image/png;base64,' + IMG_B64_20 && txt(pvPending.querySelector('.ch-manual-preview-pending')) === '저장 전' && pvPending.querySelector('.ch-manual-preview-dl').getAttribute('download') === '표지.png' && form1.querySelectorAll('.ch-manual-file-link').length === 5,
      { dg: dataGets20(w1) - dgBeforePending, img: pvPending ? pvPending.querySelector('.ch-manual-preview-img').getAttribute('src') : null });
    pvPending.querySelector('.ch-manual-preview-x').click(); await tick(20);

    /* 33-4) 저장 → 메타·본문 PUT · 캐시된 사진 썸네일 · 텍스트 미리보기 */
    form1.querySelector('.ch-manual-save').click();
    await waitFor20(() => !body1.querySelector('.ch-manual-popup-back') && body1.querySelectorAll('.ch-mitem').length === 3, 6000);
    await tick(150);
    const m2saved = w1.__db.church_manual.m2;
    const pngAtt = (m2saved.attachments || []).find((a) => a.title === '표지.png');
    const txtAtt = (m2saved.attachments || []).find((a) => a.title === 'a.txt');
    const puts20 = w1.__calls.filter((c) => c.m === 'PUT').map((c) => c.p);
    ok('1226-20 (4-1) 저장 → pending 5개(텍스트 4+사진 1) 메타·본문 PUT · 항목 attachments 5개 · big.pdf 제외 · 저장 후 pending 정리',
      m2saved.attachments.length === 5 && !!pngAtt && !!txtAtt && pngAtt.kind === 'file' && !!w1.__db.church_manual_files_meta[pngAtt.fileId] && !!w1.__db.church_manual_files_data[pngAtt.fileId] &&
      w1.__db.church_manual_files_data[pngAtt.fileId].data === IMG_B64_20 && puts20.filter((p) => p.indexOf('church_manual_files_meta/') === 0).length === 5 && puts20.filter((p) => p.indexOf('church_manual_files_data/') === 0).length === 5 && !(m2saved.attachments || []).some((a) => a.title === 'big.pdf'),
      { atts: m2saved.attachments, puts: puts20 });
    body1.querySelector('.ch-mitem[data-id="m2"] .ch-mitem-hd').click(); await tick(60);
    const pop2 = body1.querySelector('.ch-manual-popup');
    const dgBeforePopup = dataGets20(w1);
    const pngLink2 = pop2.querySelector('.ch-manual-file-link[data-file-id="' + pngAtt.fileId + '"]');
    ok('1226-20 (4-2) 저장 후 팝업: 사진 본문은 아직 캐시 전 → 자동 GET 없음 · 썸네일 없음(트래픽 절약)',
      !!pngLink2 && dataGets20(w1) === dgBeforePopup && !pngLink2.querySelector('.ch-manual-file-thumb'), null);
    pngLink2.click(); await waitFor20(() => w1.document.querySelector('#chManualPreviewOv .ch-manual-preview-img'), 3000); await tick(40);
    ok('1226-20 (4-3) 사진 미리보기 → 본문 1건 지연 GET · 같은 팝업 링크에 썸네일 즉시 부착(캐시) · ⬇ 다운로드',
      dataGets20(w1) === dgBeforePopup + 1 && !!pop2.querySelector('.ch-manual-file-link[data-file-id="' + pngAtt.fileId + '"] .ch-manual-file-thumb') && w1.document.querySelector('#chManualPreviewOv .ch-manual-preview-img').getAttribute('src').indexOf('data:image/png;base64,') === 0,
      { dg: dataGets20(w1) - dgBeforePopup });
    w1.document.querySelector('#chManualPreviewOv .ch-manual-preview-x').click(); await tick(20);
    const txtLink2 = pop2.querySelector('.ch-manual-file-link[data-file-id="' + txtAtt.fileId + '"]');
    txtLink2.click(); await waitFor20(() => w1.document.querySelector('#chManualPreviewOv .ch-manual-preview-text'), 3000);
    const ovTxt = w1.document.getElementById('chManualPreviewOv');
    ok('1226-20 (4-4) TXT 첨부 클릭 → 앱 안 UTF-8 텍스트 미리보기(내용 표시·파일명·⬇ 다운로드) · iframe/img 없음',
      !!ovTxt && txt(ovTxt.querySelector('.ch-manual-preview-text')) === '첫 번째 안내문' && txt(ovTxt.querySelector('.ch-manual-preview-docname')) === 'a.txt' && ovTxt.querySelector('.ch-manual-preview-bigdl').getAttribute('download') === 'a.txt' && !ovTxt.querySelector('iframe') && !ovTxt.querySelector('.ch-manual-preview-img'),
      ovTxt ? txt(ovTxt.querySelector('.ch-manual-preview-text')) : null);
    ovTxt.querySelector('.ch-manual-preview-x').click(); await tick(20);
    ok('1226-20 (4-5) 텍스트 요소 안내: text/plain · (size · 텍스트 미리보기 (UTF-8)) 스타일 클래스',
      /ch-manual-preview-doc ch-manual-preview-textdoc/.test(man20) && /텍스트 미리보기 \(UTF-8\)/.test(man20), null);
    body1.querySelector('.ch-manual-popup-x').click(); await tick(20);

    /* 33-5) 기존 Drive 링크 호환 · 데스크톱 PDF(iframe + 새 탭) */
    body1.querySelector('.ch-mitem[data-id="m1"] .ch-mitem-hd').click(); await tick(50);
    const m1pop = body1.querySelector('.ch-manual-popup');
    const ext20 = Array.from(m1pop.querySelectorAll('.ch-manual-atts .ch-manual-link')).find((a) => a.textContent.indexOf('외부 계획서') >= 0);
    m1pop.querySelector('.ch-manual-preview-link').click(); await waitFor20(() => w1.document.querySelector('#chManualPreviewOv .ch-manual-preview-frame'), 3000);
    const ovDrive20 = w1.document.getElementById('chManualPreviewOv');
    ok('1226-20 (5-1) 기존 Drive 링크: 클릭 → drive /preview iframe + 새 탭 · 외부 링크는 새 탭(noopener) 그대로',
      !!ovDrive20 && ovDrive20.querySelector('iframe.ch-manual-preview-frame').getAttribute('src') === 'https://drive.google.com/file/d/' + DID20 + '/preview' && !!ovDrive20.querySelector('.ch-manual-preview-new') && ext20 && ext20.getAttribute('target') === '_blank' && String(ext20.getAttribute('rel')).indexOf('noopener') >= 0,
      { drive: ovDrive20 ? ovDrive20.querySelector('iframe') && ovDrive20.querySelector('iframe').getAttribute('src') : null, ext: ext20 && ext20.getAttribute('target') });
    ovDrive20.querySelector('.ch-manual-preview-x').click(); await tick(20);
    body1.querySelector('.ch-manual-popup-x').click(); await tick(20);
    w1.HTMLCanvasElement.prototype.getContext = function () { return {}; };
    let pdfDeskCalls20 = [];
    w1.CH.manualLoadPdfJs = function () {
      return Promise.resolve({ GlobalWorkerOptions: {}, getDocument: function (opt) {
        pdfDeskCalls20.push(opt);
        return { promise: Promise.resolve({ numPages: 1, getPage: function () {
          return Promise.resolve({ getViewport: function (v) { return { width: 600 * v.scale, height: 800 * v.scale }; }, render: function () { return { promise: Promise.resolve() }; } });
        } }) };
      } });
    };
    await w1.CH.manualOpenFilePreview('fpdf20', '계획안.pdf'); await waitFor20(() => w1.document.querySelector('#chManualPreviewOv canvas.ch-manual-preview-pdfpage'), 3000);
    const ovPdfDesk = w1.document.getElementById('chManualPreviewOv');
    ok('1226-20 (5-2) 데스크톱(j) PDF 도 기기 판별 없이 pdf.js canvas 로 렌더(1226-21 기준 갱신) — iframe 없음 · ⬇ 다운로드 + 새 탭(blob:)',
      !!ovPdfDesk && !!ovPdfDesk.querySelector('canvas.ch-manual-preview-pdfpage') && !ovPdfDesk.querySelector('iframe') && ovPdfDesk.querySelector('.ch-manual-preview-dl').getAttribute('download') === '계획안.pdf' && ovPdfDesk.querySelector('.ch-manual-preview-dl').getAttribute('href') === 'blob:x' && ovPdfDesk.querySelector('.ch-manual-preview-new').getAttribute('href') === 'blob:x' && ovPdfDesk.querySelector('.ch-manual-preview-new').getAttribute('target') === '_blank' && !!pdfDeskCalls20[0] && pdfDeskCalls20[0].data && pdfDeskCalls20[0].data.length > 10,
      ovPdfDesk ? txt(ovPdfDesk.querySelector('.ch-manual-preview-hd')) : null);
    ovPdfDesk.querySelector('.ch-manual-preview-x').click(); await tick(20);

    /* 33-6) 모바일 PDF: pdf.js canvas 렌더링(성공) / CDN 실패·오프라인 폴백(iframe + 새 탭 + 다운로드) */
    const wM1 = makeDom({ db: db20 });
    Object.defineProperty(wM1.navigator, 'userAgent', { value: UA_MOBILE_20, configurable: true });
    wM1.HTMLCanvasElement.prototype.getContext = function () { return {}; };
    wM1.eval(read('manual.js'));
    let docArg20 = null;
    wM1.CH.manualLoadPdfJs = function () {
      return Promise.resolve({ GlobalWorkerOptions: {}, getDocument: function (opt) {
        docArg20 = opt;
        return { promise: Promise.resolve({ numPages: 2, getPage: function (n) {
          return Promise.resolve({ getViewport: function (v) { return { width: 600 * v.scale, height: 800 * v.scale }; }, render: function () { return { promise: Promise.resolve() }; } });
        } }) };
      } });
    };
    await wM1.CH.manualOpenFilePreview('fpdf20', '계획안.pdf');
    const gotCanvas = await waitFor20(() => wM1.document.querySelectorAll('#chManualPreviewOv canvas.ch-manual-preview-pdfpage').length === 2, 3000);
    const ovM1 = wM1.document.getElementById('chManualPreviewOv');
    const cvs = ovM1 ? Array.from(ovM1.querySelectorAll('canvas.ch-manual-preview-pdfpage')) : [];
    ok('1226-20 (6-1) 모바일 PDF + pdf.js 성공 → 페이지별 canvas 2개(width·height>0) · 상태 "PDF 2쪽" · iframe 없음 · 새 탭/⬇ 다운로드 · pdf.js 동적 로드',
      !!gotCanvas && !!ovM1 && cvs.length === 2 && cvs.every((c) => c.width > 0 && c.height > 0 && c.getAttribute('data-page')) && ovM1.querySelector('.ch-manual-preview-pdf').getAttribute('data-pages') === '2' && txt(ovM1.querySelector('.ch-manual-preview-pdfok')).indexOf('PDF 2쪽') >= 0 && !ovM1.querySelector('iframe') && ovM1.querySelector('.ch-manual-preview-new').getAttribute('href') === 'blob:x' && ovM1.querySelector('.ch-manual-preview-dl').getAttribute('download') === '계획안.pdf' && !!docArg20 && docArg20.data && docArg20.data.length > 10 && wM1.CH.manualIsMobilePdfDevice() === true,
      { cvs: cvs.length, lanes: ovM1 ? txt(ovM1.querySelector('.ch-manual-preview-pdfok')) : null });
    ovM1.querySelector('.ch-manual-preview-x').click(); await tick(20);
    const wM2 = makeDom({ db: db20 });
    Object.defineProperty(wM2.navigator, 'userAgent', { value: UA_MOBILE_20, configurable: true });
    wM2.eval(read('manual.js'));
    wM2.CH.manualLoadPdfJs = function () { return Promise.reject(new Error('offline')); };
    await wM2.CH.manualOpenFilePreview('fpdf20', '계획안.pdf');
    await waitFor20(() => wM2.document.querySelector('#chManualPreviewOv .ch-manual-preview-pdffallback'), 3000);
    const ovM2 = wM2.document.getElementById('chManualPreviewOv');
    ok('1226-20 (6-2) 모바일 PDF + pdf.js 실패(오프라인) → blob iframe 자동 마운트 없음 · 다시 시도/새 탭/⬇ 다운로드 버튼 안내 카드(1226-21 기준 갱신)',
      !!ovM2 && !!ovM2.querySelector('.ch-manual-preview-pdffallback') && !ovM2.querySelector('iframe') && !!ovM2.querySelector('.ch-manual-preview-retry') && ovM2.querySelector('.ch-manual-preview-fallback-new').getAttribute('href') === 'blob:x' && ovM2.querySelector('.ch-manual-preview-fallback-dl').getAttribute('download') === '계획안.pdf' && ovM2.querySelector('.ch-manual-preview-dl').getAttribute('download') === '계획안.pdf' && txt(ovM2.querySelector('.ch-manual-preview-pdfmsg')).indexOf('열지 못했어요') >= 0 && !ovM2.querySelector('canvas.ch-manual-preview-pdfpage'),
      ovM2 ? txt(ovM2.querySelector('.ch-manual-preview-pdffallback')) : null);
    ovM2.querySelector('.ch-manual-preview-x').click(); await tick(20);

    /* 33-7) 취소: 진행 중 항목 중단 + 남은 큐 중단 · 이미 추가된 성공분은 유지 */
    const wC = makeDom({ db: db20 }); wC.eval(read('manual.js'));
    const bodyC = await openManual20(wC);
    const formC = await openEdit20(bodyC);
    let releaseC = null;
    wC.CH.manualCompressImage = function () {
      return new Promise((resolve) => { releaseC = function () { resolve({ blob: new wC.Blob(['y'.repeat(100)], { type: 'image/jpeg' }), width: 10, height: 10, quality: 0.8, step: 0, max: 1600 }); }; });
    };
    const cA = new wC.File(['먼저 저장될 문서'], 'first.txt', { type: 'text/plain' });
    const cImg = new wC.File(['PNGDATA'], 'slow.png', { type: 'image/png' });
    const cC = new wC.File(['남은 문서'], 'later.txt', { type: 'text/plain' });
    await pick20(wC, formC, [cA, cImg, cC], false);
    const reachedSlow = await waitFor20(() => !!releaseC, 3000);
    const cancelBtn = formC.querySelector('.ch-manual-upload-cancel');
    if (cancelBtn) cancelBtn.click();
    if (releaseC) releaseC();
    const doneCancel = await waitFor20(() => formC.querySelectorAll('.ch-manual-atts-edit .ch-manual-linkrow').length === 1 && !formC.querySelector('.ch-manual-upload-t'), 5000);
    const cRes = { rows: Array.from(wC.document.querySelectorAll('.ch-manual-form .ch-manual-file-link')).map(txt), msg: txt(wC.document.querySelector('.ch-manual-msg')), toast: txt(wC.document.getElementById('chManualToast')) };
    ok('1226-20 (7-1) 취소 버튼 → 진행 중 2번째·남은 3번째 중단 · 이미 추가된 first.txt 1개는 유지 · 저장 전 DB 쓰기 0',
      !!reachedSlow && !!cancelBtn && !!doneCancel && cRes.rows.length === 1 && cRes.rows[0].indexOf('first.txt') >= 0 && !cRes.rows.some((t) => t.indexOf('slow.png') >= 0 || t.indexOf('later.txt') >= 0) && writes20(wC).length === 0,
      { reached: reachedSlow, rows: cRes.rows, writes: writes20(wC).length });
    ok('1226-20 (7-2) 취소 알림: "첨부를 취소했습니다. 추가된 1개는 그대로 유지됩니다." 메시지 + 토스트',
      cRes.msg.indexOf('첨부를 취소했습니다. 추가된 1개는 그대로 유지됩니다.') >= 0 && cRes.toast === '첨부를 취소했습니다. 추가된 1개는 그대로 유지됩니다.', cRes);

    ok('1226-20 (7-3) 단일 파일 2MB 초과는 기존처럼 차단 안내(alert) · 다중 선택(2개 이상)에서는 알림 없이 나머지 계속 + 요약 토스트',
      /if \(total === 1\) \{/.test(man20) && /if \(C\.alert\) C\.alert\(m0\)/.test(man20) && q1.alerts === 0, { alertsMixed: q1.alerts });
  }

  /* --- 34) 1226-21: FAB 팝업숨김·스크롤체크 + 매뉴얼 PDF 항상 pdf.js canvas(iframe 자동 마운트 금지) --- */
  {
    const { VirtualConsole } = require('/workspace/jstest/node_modules/jsdom');
    const st21 = read('scrolltop.js'), html21 = read('index.html'), sw21 = read('sw.js'), hcss21 = read('hub.css'), man21 = read('manual.js');

    ok('1226-21 (0-1) 캐시 버전 승계 1226-21 → 1226-31 (index.html ?v= 전부 · sw.js VERSION)',
      /var VERSION = "1226-31"/.test(sw21) && /\?v=1226-31/.test(html21) && !/\?v=1226-21/.test(html21) && (html21.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31'), null);
    ok('1226-21 (0-2) scrolltop.js: 모든 팝업 클래스(.ch-manual-popup-back·.ch-score-ov·.modal-overlay.active·.ch-modal-ov·.ch-ev-sheet·.ch-share-ov·.ch-ev-formov·.ch-studay-bg·.ch-manual-preview-ov·100001) + role=dialog/aria-modal + fixed 전체화면(z≥100·≥90%·≥80%) 일반 감지',
      /\.ch-manual-popup-back/.test(st21) && /\.ch-score-ov/.test(st21) && /\.modal-overlay\.active/.test(st21) && /\.ch-modal-ov/.test(st21) && /\.ch-ev-sheet/.test(st21) && /\.ch-share-ov/.test(st21) && /\.ch-ev-formov/.test(st21) && /\.ch-studay-bg/.test(st21) && /\.ch-manual-preview-ov/.test(st21) && /div\[style\*="100001"\]/.test(st21) && /\[role="dialog"\], \[aria-modal="true"\]/.test(st21) && /isFullScreenOverlay/.test(st21) && /vw \* 0\.9/.test(st21) && /vh \* 0\.8/.test(st21) && /z >= 100/.test(st21), null);
    ok('1226-21 (0-3) scrolltop.js: 제외 목록(#chFabStack·#deptLauncher·#authGate·#chInappBar·토스트) · subtree MutationObserver + rAF 스로틀 · scroll·resize·orientationchange·load 반영 · ↑↓만 숨김 클래스',
      /chFabStack/.test(st21) && /deptLauncher/.test(st21) && /authGate/.test(st21) && /chInappBar/.test(st21) && /\.ch-toast/.test(st21) && /subtree: true/.test(st21) && /requestAnimationFrame/.test(st21) && /addEventListener\('scroll'/.test(st21) && /addEventListener\('resize'/.test(st21) && /addEventListener\('orientationchange'/.test(st21) && /ch-fab-noscroll/.test(st21) && /ch-fab-hidden/.test(st21) && /scrollHeight - clientHeight|sh - ch/.test(st21) && /toggle\('ch-fab-hide', onLogin \|\| modalOpen\(\) \|\| onMainScreen\(\)\)/.test(st21), null);
    ok('1226-21 (0-4) hub.css: .ch-fab-noscroll #toTopBtn/#toBottomBtn 및 .ch-fab.ch-fab-hidden display:none !important · 기존 42px/36px/6px 간격 유지',
      /\.ch-fab-stack\.ch-fab-noscroll #toTopBtn/.test(hcss21) && /\.ch-fab-stack\.ch-fab-noscroll #toBottomBtn/.test(hcss21) && /\.ch-fab\.ch-fab-hidden \{ display: none !important; \}/.test(hcss21) && /\.ch-fab \{[^}]*width: 42px; height: 42px/.test(hcss21) && /\.ch-fab-refresh \{[^}]*width: 36px; height: 36px/.test(hcss21) && /gap: 6px/.test(hcss21), null);
    ok('1226-21 (0-5) manual.js: PDF 는 기기 판별 없이 pdf.js canvas · worker 실패 시 disableWorker:true 재시도 · 최종 실패는 iframe 마운트 없이 다시 시도/새 탭/⬇ 다운로드 카드',
      /disableWorker: true/.test(man21) && /function mountPdfFallback\(box, dlUrl, name, retry\)/.test(man21) && !/function mountPdfFallback[\s\S]*?createElement\('iframe'\)[\s\S]*?\n  \}/.test(man21) && !/if \(isMobilePdfDevice\(\)\)/.test(man21) && /ch-manual-preview-retry/.test(man21) && /다시 시도/.test(man21) && /ch-manual-preview-fallback-new/.test(man21) && /ch-manual-preview-fallback-dl/.test(man21) && /ch-manual-preview-pdfacts/.test(hcss21), null);
    ok('1226-21 (0-6) manual.js: getDocument 2단계(새 Uint8Array 사본 → 실패 시 disableWorker:true 새 사본) · 최종 catch → failed() 안내 카드(자동 blob iframe 없음)',
      /lib\.getDocument\(\{ data: new Uint8Array\(bytes\) \}\)\.promise/.test(man21) && /lib\.getDocument\(\{ data: new Uint8Array\(bytes\), disableWorker: true \}\)\.promise/.test(man21) && /mountPdfFallback\(box, dlUrl, name, retry\)/.test(man21) && !/ch-manual-preview-pdffallback[\s\S]{0,600}iframe/.test(man21), null);

    /* FAB: 창 하나 만들어 시나리오별 확인 */
    const makeFab21 = (setup) => {
      const dom = new JSDOM('<!doctype html><html><body><div id="authGate" style="display:none"></div><div id="deptLauncher" style="display:block"></div><div id="chFabStack" class="ch-fab-stack" aria-label="빠른 이동"><button type="button" id="toTopBtn" class="ch-fab">↑</button><button type="button" id="toBottomBtn" class="ch-fab">↓</button><button type="button" id="refreshBtn" class="ch-fab ch-fab-refresh" aria-label="새로고침" title="새로고침">↻</button><button type="button" id="homeBtn" class="ch-fab ch-fab-home">⌂</button></div></body></html>', { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
      const w = dom.window;
      w.setInterval = () => 0;
      w.scrollTo = function () {};
      w.__gateMode = 'hub';
      w.sessionStorage.setItem('church_hub_tab', 'sunday');
      w.NAV = { goHome: function () {} };
      if (setup) setup(w);
      w.eval(st21);
      return w;
    };
    const setLauncherScroll = (w, sh, ch) => {
      const l = w.document.getElementById('deptLauncher');
      Object.defineProperty(l, 'scrollHeight', { value: sh, configurable: true });
      Object.defineProperty(l, 'clientHeight', { value: ch, configurable: true });
    };
    const isHidden21 = (w) => w.document.getElementById('chFabStack').classList.contains('ch-fab-hide');
    const noScroll21 = (w) => w.document.getElementById('chFabStack').classList.contains('ch-fab-noscroll');
    const btnHidden21 = (w, id) => w.document.getElementById(id).classList.contains('ch-fab-hidden');
    const syncNow = async (w) => { w.document.body.click(); await tick(20); };

    /* (1-1) 모든 팝업 클래스: 열면 스택 4버튼 전체 숨김 · 닫으면 복귀 */
    const modalShapes = [
      ['ch-manual-popup-back', (x) => { x.className = 'ch-manual-popup-back'; x.style.display = 'flex'; }],
      ['ch-modal-ov', (x) => { x.className = 'ch-modal-ov'; x.style.display = 'flex'; }],
      ['ch-ev-sheet', (x) => { x.className = 'ch-ev-sheet'; x.style.display = 'flex'; }],
      ['ch-share-ov', (x) => { x.className = 'ch-share-ov'; x.style.display = 'flex'; }],
      ['ch-ev-formov', (x) => { x.className = 'ch-ev-formov'; x.style.display = 'flex'; }],
      ['ch-studay-bg', (x) => { x.className = 'ch-studay-bg'; x.style.display = 'flex'; }],
      ['ch-manual-preview-ov', (x) => { x.className = 'ch-manual-preview-ov'; x.style.display = 'flex'; }],
      ['ch-score-ov', (x) => { x.className = 'ch-score-ov'; x.style.display = 'flex'; }],
      ['modal-overlay active', (x) => { x.className = 'modal-overlay active'; }],
      ['inline 100001', (x) => { x.setAttribute('style', 'position:fixed;inset:0;z-index:100001;display:flex;'); }]
    ];
    let modalAllOk = true, modalFail = '';
    for (const [nm, fill] of modalShapes) {
      const w = makeFab21();
      const el = w.document.createElement('div'); fill(el); w.document.body.appendChild(el);
      await syncNow(w);
      const hid = isHidden21(w);
      el.parentNode.removeChild(el);
      await syncNow(w);
      const back = !isHidden21(w);
      if (!hid || !back) { modalAllOk = false; modalFail = nm + ' hid=' + hid + ' back=' + back; break; }
    }
    ok('1226-21 (1-1) 모든 팝업·시트 클래스(매뉴얼 수정 팝업·점수·모달·시트·공유·행사·수동·드라이브·100001) 열림 → #chFabStack 전체 숨김 · 닫힘 → 복귀', modalAllOk, modalFail);

    /* (1-2) role=dialog / aria-modal=true (보이는 것만) */
    {
      const w = makeFab21();
      const d1 = w.document.createElement('div'); d1.setAttribute('role', 'dialog'); d1.setAttribute('aria-modal', 'true'); d1.getBoundingClientRect = () => ({ width: 320, height: 400 });
      w.document.body.appendChild(d1); await syncNow(w);
      const hid1 = isHidden21(w);
      d1.parentNode.removeChild(d1); await syncNow(w);
      const d2 = w.document.createElement('div'); d2.setAttribute('aria-modal', 'true'); d2.getBoundingClientRect = () => ({ width: 0, height: 0 });
      w.document.body.appendChild(d2); await syncNow(w);
      const hid2 = isHidden21(w);
      d2.parentNode.removeChild(d2); await syncNow(w);
      const d3 = w.document.createElement('div'); d3.setAttribute('role', 'dialog'); d3.style.display = 'none'; d3.getBoundingClientRect = () => ({ width: 320, height: 400 });
      w.document.body.appendChild(d3); await syncNow(w);
      const hid3 = isHidden21(w);
      ok('1226-21 (1-2) role="dialog"·aria-modal="true" 보이는 요소(rect.width>0) → 숨김 · 크기 0 이거나 display:none 이면 유지', hid1 && !hid2 && !hid3, { hid1, hid2, hid3 });
    }

    /* (1-3) 일반 감지: position:fixed 전체화면 z-index≥100 · 제외 대상 */
    {
      const w = makeFab21();
      const full = () => ({ width: w.innerWidth, height: w.innerHeight });
      const big = w.document.createElement('div'); big.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;display:flex;z-index:99999;'; big.getBoundingClientRect = full;
      w.document.body.appendChild(big); await syncNow(w);
      const hidBig = isHidden21(w);
      big.parentNode.removeChild(big); await syncNow(w);
      const low = w.document.createElement('div'); low.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;display:flex;z-index:50;'; low.getBoundingClientRect = full;
      w.document.body.appendChild(low); await syncNow(w);
      const hidLow = isHidden21(w);
      low.parentNode.removeChild(low); await syncNow(w);
      const small = w.document.createElement('div'); small.style.cssText = 'position:fixed;left:0;top:0;width:120px;height:120px;display:flex;z-index:99999;'; small.getBoundingClientRect = () => ({ width: 120, height: 120 });
      w.document.body.appendChild(small); await syncNow(w);
      const hidSmall = isHidden21(w);
      small.parentNode.removeChild(small); await syncNow(w);
      const toast = w.document.createElement('div'); toast.className = 'ch-share-toast'; toast.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:100060;'; toast.getBoundingClientRect = full;
      const bar = w.document.createElement('div'); bar.id = 'chInappBar'; bar.setAttribute('style', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;'); bar.getBoundingClientRect = full;
      w.document.body.appendChild(toast); w.document.body.appendChild(bar); await syncNow(w);
      const hidExcluded = isHidden21(w);
      ok('1226-21 (1-3) 일반 감지: position:fixed 전체화면(≥90%·≥80%) z-index≥100 → 숨김 · z-index<100·작은 상자·토스트·인앱 배너는 제외', hidBig && !hidLow && !hidSmall && !hidExcluded, { hidBig, hidLow, hidSmall, hidExcluded });
    }

    /* (1-4) #deptLauncher 안쪽에서 열린 팝업: MutationObserver subtree + rAF 로 클릭 없이 반영 */
    {
      const w = makeFab21();
      const inner = w.document.createElement('div'); inner.className = 'ch-manual-popup-back'; inner.style.display = 'flex';
      w.document.getElementById('deptLauncher').appendChild(inner);
      await tick(90);
      const hid = isHidden21(w);
      inner.style.display = 'none';
      await tick(90);
      const back = !isHidden21(w);
      ok('1226-21 (1-4) #deptLauncher 내부 팝업도 subtree MutationObserver+rAF 로 즉시(클릭 없이) 숨김 · display:none 닫힘 → 복귀', hid && back, { hid, back });
    }

    /* (2-1)(2-2) 스크롤 가능 여부: 24px 이하 → ↑↓ 숨김(↻⌂ 유지), 크면 4버튼 모두 표시 */
    {
      const w = makeFab21((x) => { setLauncherScroll(x, 500, 480); });
      const shortState = { hidden: isHidden21(w), noScroll: noScroll21(w), top: btnHidden21(w, 'toTopBtn'), bottom: btnHidden21(w, 'toBottomBtn'), refresh: btnHidden21(w, 'refreshBtn'), home: btnHidden21(w, 'homeBtn') };
      ok('1226-21 (2-1) 짧은 화면(scrollHeight-clientHeight=20 ≤ 24) → ↑·↓ 만 숨김(ch-fab-hidden·ch-fab-noscroll) · ↻·⌂·스택은 유지',
        !shortState.hidden && shortState.noScroll && shortState.top && shortState.bottom && !shortState.refresh && !shortState.home, shortState);
      setLauncherScroll(w, 2000, 800);
      w.document.getElementById('deptLauncher').dispatchEvent(new w.Event('scroll'));
      await tick(90);
      const longState = { hidden: isHidden21(w), noScroll: noScroll21(w), top: btnHidden21(w, 'toTopBtn'), bottom: btnHidden21(w, 'toBottomBtn'), refresh: btnHidden21(w, 'refreshBtn'), home: btnHidden21(w, 'homeBtn') };
      ok('1226-21 (2-2) 긴 화면(scrollHeight-clientHeight=1200 > 24) → ↑·↓ 다시 표시 + ↻·⌂ = 4버튼 모두 표시 (scroll 이벤트로 재계산)',
        !longState.hidden && !longState.noScroll && !longState.top && !longState.bottom && !longState.refresh && !longState.home, longState);
      setLauncherScroll(w, 520, 500);
      w.document.body.click(); await tick(20);
      const backShort = noScroll21(w) && btnHidden21(w, 'toTopBtn') && btnHidden21(w, 'toBottomBtn');
      setLauncherScroll(w, 900, 500);
      w.dispatchEvent(new w.Event('resize')); await tick(90);
      const backLong = !noScroll21(w) && !btnHidden21(w, 'toTopBtn') && !btnHidden21(w, 'toBottomBtn');
      ok('1226-21 (2-3) 클릭·resize 때도 다시 계산 — 짧아지면 ↑↓ 숨김 · 길어지면 다시 표시', backShort && backLong, { backShort, backLong });
    }

    /* (2-4) 문서 스크롤(회계 화면: __gateMode 없음·#deptLauncher 숨김)에서도 스크롤 가능 여부 반영 */
    {
      const w = makeFab21((x) => {
        x.__gateMode = undefined;
        x.document.getElementById('deptLauncher').style.display = 'none';
        const de = x.document.documentElement;
        Object.defineProperty(x.document, 'scrollingElement', { value: de, configurable: true });
        Object.defineProperty(de, 'scrollHeight', { value: 820, configurable: true });
        Object.defineProperty(de, 'clientHeight', { value: 800, configurable: true });
      });
      const docShort = { hidden: isHidden21(w), noScroll: noScroll21(w), top: btnHidden21(w, 'toTopBtn'), refresh: btnHidden21(w, 'refreshBtn'), home: btnHidden21(w, 'homeBtn') };
      Object.defineProperty(w.document.documentElement, 'scrollHeight', { value: 3000, configurable: true });
      w.dispatchEvent(new w.Event('scroll')); await tick(90);
      const docLong = { noScroll: noScroll21(w), top: btnHidden21(w, 'toTopBtn'), bottom: btnHidden21(w, 'toBottomBtn'), refresh: btnHidden21(w, 'refreshBtn'), home: btnHidden21(w, 'homeBtn') };
      ok('1226-21 (2-4) 회계(문서 스크롤) 짧은 문서(20px) → ↑↓ 숨김 · ↻⌂ 유지 / 긴 문서 → ↑↓ 표시 · 스택 표시',
        !docShort.hidden && docShort.noScroll && docShort.top && !docShort.refresh && !docShort.home && !docLong.noScroll && !docLong.top && !docLong.bottom && !docLong.refresh && !docLong.home, { docShort, docLong });
    }

    /* (2-5) 메인 화면 숨김 기존 동작 유지 */
    {
      const w = makeFab21((x) => { x.sessionStorage.setItem('church_hub_tab', 'portal'); });
      ok('1226-21 (2-5) 메인 메뉴(portal)에서는 스크롤 가능 여부와 관계없이 스택 전체 숨김 유지', isHidden21(w), w.document.getElementById('chFabStack').className);
    }

    /* 매뉴얼 PDF 미리보기: 항상 pdf.js canvas · worker 실패 disableWorker 재시도 · 최종 실패 iframe 금지 */
    const PDF_B64_21 = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n', 'utf8').toString('base64');
    const HWP_B64_21 = Buffer.from('HWP-DATA', 'utf8').toString('base64');
    const db21 = baseDb();
    db21.church_manual = {};
    db21.church_manual_files_meta = {
      fpdf21: { id: 'fpdf21', name: '계획안.pdf', mime: 'application/pdf', size: 64, origSize: 64, compressed: false, updatedAt: 1000 },
      fhwp21: { id: 'fhwp21', name: '안내.hwp', mime: 'application/x-hwp', size: 8, origSize: 8, compressed: false, updatedAt: 1000 }
    };
    db21.church_manual_files_data = {
      fpdf21: { id: 'fpdf21', name: '계획안.pdf', mime: 'application/pdf', size: 64, data: PDF_B64_21 },
      fhwp21: { id: 'fhwp21', name: '안내.hwp', mime: 'application/x-hwp', size: 8, data: HWP_B64_21 }
    };
    const fakePdfSuccess = (calls) => ({ GlobalWorkerOptions: {}, getDocument: function (opt) {
      calls.push(opt);
      return { promise: Promise.resolve({ numPages: 2, getPage: function () {
        return Promise.resolve({ getViewport: function (v) { return { width: 600 * v.scale, height: 800 * v.scale }; }, render: function () { return { promise: Promise.resolve() }; } });
      } }) };
    } });
    const mkMan21 = (ua) => {
      const w = makeDom({ db: db21 });
      Object.defineProperty(w.navigator, 'userAgent', { value: ua || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36', configurable: true });
      w.HTMLCanvasElement.prototype.getContext = function () { return {}; };
      w.eval(read('manual.js'));
      return w;
    };
    const waitCanvas21 = async (w) => {
      const end = Date.now() + 3000;
      while (Date.now() < end) { const c = w.document.querySelectorAll('#chManualPreviewOv canvas.ch-manual-preview-pdfpage'); if (c.length >= 2) return c.length; await tick(20); }
      return w.document.querySelectorAll('#chManualPreviewOv canvas.ch-manual-preview-pdfpage').length;
    };
    {
      /* 데스크톱 UA + pdf.js 성공 → canvas (기존 데스크톱 blob iframe 분기 없음) */
      const w = mkMan21();
      let calls = [];
      w.CH.manualLoadPdfJs = function () { return Promise.resolve(fakePdfSuccess(calls)); };
      await w.CH.manualOpenFilePreview('fpdf21', '계획안.pdf');
      const n = await waitCanvas21(w);
      const ov = w.document.getElementById('chManualPreviewOv');
      ok('1226-21 (3-1) 데스크톱 UA 에서도 PDF 미리보기 = pdf.js canvas 2쪽 · iframe 0 · getDocument({data}) 호출 · ⬇ 다운로드 + 새 탭(blob:)',
        n === 2 && !!ov && !ov.querySelector('iframe') && calls.length === 1 && !!calls[0].data && !calls[0].disableWorker && ov.querySelector('.ch-manual-preview-dl').getAttribute('download') === '계획안.pdf' && ov.querySelector('.ch-manual-preview-dl').getAttribute('href') === 'blob:x' && ov.querySelector('.ch-manual-preview-new').getAttribute('href') === 'blob:x',
        { n, iframe: ov ? !!ov.querySelector('iframe') : null, calls: calls.length });
    }
    {
      /* worker 실패 → disableWorker:true 자동 재시도 성공 */
      const w = mkMan21();
      let calls = [];
      w.CH.manualLoadPdfJs = function () { return Promise.resolve({ GlobalWorkerOptions: {}, getDocument: function (opt) {
        calls.push(opt);
        if (calls.length === 1) return { promise: Promise.reject(new Error('worker failed')) };
        return fakePdfSuccess([]).getDocument(opt);
      } }); };
      await w.CH.manualOpenFilePreview('fpdf21', '계획안.pdf');
      const n = await waitCanvas21(w);
      const ov = w.document.getElementById('chManualPreviewOv');
      ok('1226-21 (3-2) pdf.worker 실패 → 새 Uint8Array 사본 + disableWorker:true 자동 재시도 → canvas 2쪽 렌더 · iframe 0 · getDocument 2회(1회차 disableWorker 없음, 2회차 true · data 참조 다름)',
        n === 2 && !!ov && !ov.querySelector('iframe') && calls.length === 2 && !calls[0].disableWorker && calls[1].disableWorker === true && calls[0].data !== calls[1].data && calls[1].data && calls[1].data.length > 10,
        { n, iframe: ov ? !!ov.querySelector('iframe') : null, calls: calls.map((c) => ({ dw: c.disableWorker, len: c.data && c.data.length })) });
    }
    {
      /* 두 번 모두 실패 → iframe 없이 안내 카드 + 버튼, 다시 시도 → 성공 */
      const w = mkMan21();
      let calls = []; let mode = 'fail';
      w.CH.manualLoadPdfJs = function () { return Promise.resolve({ GlobalWorkerOptions: {}, getDocument: function (opt) {
        calls.push(opt);
        if (mode === 'fail') return { promise: Promise.reject(new Error('still failed')) };
        return fakePdfSuccess([]).getDocument(opt);
      } }); };
      await w.CH.manualOpenFilePreview('fpdf21', '계획안.pdf');
      let end = Date.now() + 3000;
      while (Date.now() < end && !w.document.querySelector('#chManualPreviewOv .ch-manual-preview-pdffallback')) await tick(20);
      const ov = w.document.getElementById('chManualPreviewOv');
      const fb = ov ? ov.querySelector('.ch-manual-preview-pdffallback') : null;
      const state1 = !!fb && !ov.querySelector('iframe') && !ov.querySelector('canvas.ch-manual-preview-pdfpage') && !!fb.querySelector('.ch-manual-preview-retry') && txt(fb.querySelector('.ch-manual-preview-retry')) === '다시 시도' && !!fb.querySelector('.ch-manual-preview-fallback-new') && fb.querySelector('.ch-manual-preview-fallback-new').getAttribute('href') === 'blob:x' && fb.querySelector('.ch-manual-preview-fallback-new').getAttribute('target') === '_blank' && !!fb.querySelector('.ch-manual-preview-fallback-dl') && fb.querySelector('.ch-manual-preview-fallback-dl').getAttribute('download') === '계획안.pdf' && fb.querySelector('.ch-manual-preview-fallback-dl').getAttribute('href') === 'blob:x' && calls.length === 2 && calls[1].disableWorker === true;
      mode = 'ok';
      if (fb) fb.querySelector('.ch-manual-preview-retry').click();
      const n2 = await waitCanvas21(w);
      const ov2 = w.document.getElementById('chManualPreviewOv');
      ok('1226-21 (3-3) 정상·disableWorker 모두 실패 → blob iframe 자동 마운트 0 · 다시 시도/새 탭/⬇ 다운로드 버튼 카드 · 다시 시도 클릭 → 성공 시 canvas 표시',
        state1 && n2 === 2 && !!ov2 && !ov2.querySelector('iframe') && calls.length === 3 && !calls[2].disableWorker,
        { state1, n2, calls: calls.length });
    }
    {
      /* pdf.js 자체 로드 실패(CDN 차단) → iframe 없이 안내 카드 */
      const w = mkMan21();
      w.CH.manualLoadPdfJs = function () { return Promise.reject(new Error('offline')); };
      await w.CH.manualOpenFilePreview('fpdf21', '계획안.pdf');
      let end = Date.now() + 3000;
      while (Date.now() < end && !w.document.querySelector('#chManualPreviewOv .ch-manual-preview-pdffallback')) await tick(20);
      const ov = w.document.getElementById('chManualPreviewOv');
      ok('1226-21 (3-4) pdf.js 로드 실패(오프라인/CDN 차단) → iframe 0 · 안내 카드(다시 시도·새 탭·⬇ 다운로드) + 헤더 다운로드(download=계획안.pdf)',
        !!ov && !ov.querySelector('iframe') && !!ov.querySelector('.ch-manual-preview-pdffallback') && !!ov.querySelector('.ch-manual-preview-retry') && ov.querySelector('.ch-manual-preview-dl').getAttribute('download') === '계획안.pdf' && txt(ov.querySelector('.ch-manual-preview-pdferr')).indexOf('열지 못했어요') >= 0,
        ov ? txt(ov.querySelector('.ch-manual-preview-pdffallback')) : null);
    }
    {
      /* HWP 같은 비미리보기 문서: 앱 안 안내 카드 + ⬇ 다운로드만 (자동 다운로드 없음) */
      const w = mkMan21();
      w.__anchorClicks = 0;
      const origClick = w.HTMLAnchorElement.prototype.click;
      w.HTMLAnchorElement.prototype.click = function () { w.__anchorClicks++; };
      await w.CH.manualOpenFilePreview('fhwp21', '안내.hwp');
      const ov = w.document.getElementById('chManualPreviewOv');
      const okHwp = !!ov && !ov.querySelector('iframe') && !ov.querySelector('canvas.ch-manual-preview-pdfpage') && !!ov.querySelector('.ch-manual-preview-doc') && txt(ov.querySelector('.ch-manual-preview-docname')) === '안내.hwp' && ov.querySelector('.ch-manual-preview-bigdl').getAttribute('download') === '안내.hwp' && ov.querySelector('.ch-manual-preview-bigdl').getAttribute('href') === 'blob:x' && w.__anchorClicks === 0;
      w.HTMLAnchorElement.prototype.click = origClick;
      ok('1226-21 (3-5) HWP 등 비미리보기 문서 → 앱 안 안내 카드 + ⬇ 다운로드(download=안내.hwp)만 · iframe·canvas 0 · 자동 다운로드(앵커 클릭) 0', okHwp, okHwp ? null : (ov ? txt(ov) : null));
    }
  }

  /* --- 35) 1226-23: 교제록 원복 + 행사관리 달력 일정카드 TOGETHER(동행부) 스타일 --- */
  {
    const tjs23 = read('teachers.js'), hcss23 = read('hub.css'), ejs23 = read('events.js'), html23 = read('index.html'), sw23 = read('sw.js');

    /* (0) 버전 · 교제록 원복 · 소스 */
    ok('1226-23 (0-1) 캐시 버전 승계 1226-23 → 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-22 ?v= 없음',
      /var VERSION = "1226-31"/.test(sw23) && /\?v=1226-31/.test(html23) && !/\?v=1226-22/.test(html23) && !/\?v=1226-23/.test(html23) && (html23.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31'), null);
    ok('1226-23 (0-2) 교제록 원복: teachers.js 에 1226-22 전용(fellowChkList·ch-tf-chk·chTfChk·1226-22)이 없고 1226-21 원래 카드(버튼 요약·제목 윗줄)다',
      tjs23.indexOf('fellowChkList') < 0 && tjs23.indexOf('ch-tf-chk') < 0 && tjs23.indexOf('fellowDday') < 0 && tjs23.indexOf('1226-22') < 0 && tjs23.indexOf('chTfChk') < 0 &&
      /var sum = el\('button', '', undefined, 'ch-tf-sum'\); sum\.type = 'button';/.test(tjs23) && /top\.appendChild\(el\('span', '', fellowTitle\(e\), 'ch-tf-title'\)\);/.test(tjs23), null);
    ok('1226-23 (0-3) hub.css: 1226-22 교제록 전용 스타일 제거(ch-tf-chk·ch-tf-dday 없음) · FAB 숨김·PDF 미리보기 스타일 유지',
      hcss23.indexOf('1226-22') < 0 && hcss23.indexOf('ch-tf-chk') < 0 && hcss23.indexOf('ch-tf-dday') < 0 && /\.ch-fab\.ch-fab-hidden/.test(hcss23) && /\.ch-manual-preview-pdfpage/.test(hcss23), null);
    ok('1226-23 (0-4) hub.css: 행사관리 카드 동행부 스타일(둥근 14px·왼쪽 4px 띠·D-day 배지·체크리스트 박스·인라인 입력·편집/삭제 버튼·상세)',
      /\.ch-ev-card \{[^}]*border-left: 4px solid[^}]*border-radius: 14px/.test(hcss23) && /\.ch-ev-dday\.up \{[^}]*#dcfce7/.test(hcss23) && /\.ch-ev-dday\.today \{/.test(hcss23) && /\.ch-ev-dday\.past \{/.test(hcss23) && /\.ch-ev-chk \{[^}]*background: #f8fafc/.test(hcss23) && /\.ch-ev-chk-box \{[^}]*width: 17px/.test(hcss23) && /\.ch-ev-chk-row\.done \.ch-ev-chk-text \{[^}]*line-through/.test(hcss23) && /\.ch-ev-chk-inp \{/.test(hcss23) && /\.ch-ev-chk-addinp \{/.test(hcss23) && /\.ch-ev-chk-row\.editing \{/.test(hcss23) && /\.ch-ev-detail \{/.test(hcss23), null);
    ok('1226-23 (0-5) events.js: 체크리스트 호환 헬퍼·D-day·최소 쓰기(PUT …/checklist · 반복 회차 PATCH overrides)·role=button+stopPropagation',
      /function evChkList\(e\)/.test(ejs23) && /typeof raw === 'string'/.test(ejs23) && /x\.t != null \? x\.t : x\.text/.test(ejs23) && /function evSaveChk\(id, e, arr\)/.test(ejs23) && /req\(P \+ '\/' \+ id \+ '\/checklist', 'PUT', arr\)/.test(ejs23) && /\/overrides\/' \+ e\._occ, 'PATCH', \{ checklist: arr \}/.test(ejs23) && /function evDdayInfo\(e, today\)/.test(ejs23) && /sum\.setAttribute\('role', 'button'\)/.test(ejs23) && /box\.addEventListener\(evn, function \(ev\) \{ if \(ev && ev\.stopPropagation\) ev\.stopPropagation\(\); \}\)/.test(ejs23) && /if \(ev\.target !== sum\) return;/.test(ejs23), null);
    ok('1226-23 (0-6) events.js: 교제록 연동 없음(교제록·fellowship 경로/버튼 없음)', ejs23.indexOf('교제록') < 0 && ejs23.indexOf('fellowship') < 0, null);

    const EV23 = {
      e1: { title: '연말 수련회', tagId: 'elem', start: '2026-12-25', end: '2026-12-27', divs: { elem: 1 }, place: '순천교회', owner: '최성영', note: '메모 첫째 줄\n둘째 줄', updatedAt: 1,
        checklist: [{ t: '버스 예약', d: false }, { t: '간식 준비', d: true }] },
      e2: { title: '성탄 예배', tagId: 'elem', start: '2026-12-25', divs: { elem: 1 }, checklist: '□ 성탄 장식\n☑ 찬양 준비' },
      e3: { title: '오늘 기도회', tagId: 'elem', start: '2026-12-18', divs: { elem: 1 }, checklist: ['문자열 항목', { text: '오브젝트 항목', done: true }] },
      e4: { title: '지난 솔밭제', tagId: 'elem', start: '2026-12-14', end: '2026-12-16', divs: { elem: 1 } },
      e5: { title: '반복 기도회', tagId: 'elem', start: '2026-12-23', repeatFreq: 'weekly', repeatCount: 2, divs: { elem: 1 }, checklist: [{ t: '기도제목', d: false }] }
    };
    const evDb23 = () => {
      const d = baseDb();
      d.church_events = clone(EV23); d.church_evatt = {};
      d.church_event_tags = null;
      return d;
    };
    const owner23 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', kinder: 'edit', event: 'edit' } };
    const mkEv23 = async (u, db) => {
      const w = makeDom({ db: db || evDb23() });
      w.eval(read('events.js'));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.eventsView(body, u || owner23, 'elem'); await tick(200);
      return { w, body };
    };
    const card23 = (body, id) => body.querySelector('.ch-ev-card[data-event-id="' + id + '"]');

    /* 35-1) 기본 접힘 + 머리(배지·D-day·날짜·제목·▾) + 체크리스트만 노출 · 상세·수정/삭제는 숨김 */
    {
      const { w, body } = await mkEv23();
      const c1 = card23(body, 'e1');
      ok('1226-23 (1-1) 행사 카드 6개(e1~e4 + 반복 회차 2개) · e1 은 기본 접힘(collapsed) · 상세 hidden · ▾ · 수정/복사/삭제 버튼은 상세 안(숨김)',
        body.querySelectorAll('.ch-ev-card').length === 6 && !!c1 && c1.className.indexOf('collapsed') >= 0 && c1.querySelector('.ch-ev-detail').hidden === true &&
        txt(c1.querySelector('.ch-ev-chev')) === '▾' && !!btn(c1.querySelector('.ch-ev-detail'), '수정') && !!btn(c1.querySelector('.ch-ev-detail'), '복사') && !!btn(c1.querySelector('.ch-ev-detail'), '삭제'),
        body.querySelectorAll('.ch-ev-card').length);
      ok('1226-23 (1-2) 머리 1줄: ● 초등부 배지(태그 색) + D-day D-7(up) + 📅 날짜 범위(3일간) · 굵은 제목',
        txt(c1.querySelector('.ch-ev-card-badge')) === '● 초등부' && c1.querySelector('.ch-ev-card-badge').style.background !== '' &&
        txt(c1.querySelector('.ch-ev-dday')) === 'D-7' && c1.querySelector('.ch-ev-dday').className.indexOf('up') >= 0 &&
        txt(c1.querySelector('.ch-ev-card-date')) === '📅 12/25(금) ~ 12/27(일) (3일간)' && txt(c1.querySelector('.ch-ev-title')) === '연말 수련회', txt(c1.querySelector('.ch-ev-sum-top')));
      ok('1226-23 (1-3) D-day: 오늘(D-day·today) · 지났음(D+4·past) · 남음(D-5·up) · 반복 회차 배지(🔁 매주)',
        txt(card23(body, 'e3').querySelector('.ch-ev-dday')) === 'D-day' && card23(body, 'e3').querySelector('.ch-ev-dday').className.indexOf('today') >= 0 &&
        txt(card23(body, 'e4').querySelector('.ch-ev-dday')) === 'D+4' && card23(body, 'e4').querySelector('.ch-ev-dday').className.indexOf('past') >= 0 &&
        txt(card23(body, 'e5@2026-12-23').querySelector('.ch-ev-dday')) === 'D-5' && card23(body, 'e5@2026-12-23').querySelector('.ch-ev-dday').className.indexOf('up') >= 0 &&
        txt(card23(body, 'e5@2026-12-23').querySelector('.ch-ev-rep')) === '🔁 매주', null);
      const sumChk = c1.querySelector('.ch-ev-sum .ch-ev-chk-sum');
      const sumItems = c1.querySelectorAll('.ch-ev-sum .ch-ev-chk-sum-item');
      ok('1226-23 (1-4) 접힌 카드엔 요약 체크리스트만(1226-27 TOGETHER 패턴): ✅ 준비 체크리스트 1/2 + ☐/☑ 항목 2개(완료는 줄긋기) · 입력칸·진행 막대·✎·✕·체크박스 없음',
        !!sumChk && txt(c1.querySelector('.ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 1/2' && sumItems.length === 2 &&
        txt(sumItems[0]) === '☐ 버스 예약' && !sumItems[0].classList.contains('done') &&
        txt(sumItems[1]) === '☑ 간식 준비' && sumItems[1].classList.contains('done') &&
        !c1.querySelector('.ch-ev-sum .ch-ev-chk') && !c1.querySelector('.ch-ev-sum .ch-ev-chk-box') && !c1.querySelector('.ch-ev-sum .ch-ev-chk-fill') && !c1.querySelector('.ch-ev-sum .ch-ev-chk-addinp') && !c1.querySelector('.ch-ev-sum .ch-ev-chk-edit') && !c1.querySelector('.ch-ev-sum .ch-ev-chk-del'),
        sumChk ? txt(sumChk) : null);
      ok('1226-23 (1-5) 접힌 상태에서 상세(장소·담당·메모·체크리스트 작성칸)는 hidden · e1 카드 안에 교제록 연동 버튼/문구 없음',
        c1.querySelector('.ch-ev-detail').hidden === true && txt(c1.querySelector('.ch-ev-detail')).indexOf('📍 순천교회') >= 0 && txt(c1).indexOf('교제록') < 0 &&
        !!c1.querySelector('.ch-ev-detail .ch-ev-chk'), null);

      /* 1226-27: 체크리스트 작성·체크·수정·삭제는 카드를 펼쳤을 때(상세 안)만 — 먼저 펼친다 */
      c1.querySelector('.ch-ev-sum').click(); await tick(30);
      ok('1226-23 (1-6) 카드를 펼치면 상세 안에 체크리스트 작성 박스가 보인다(✅ 제목·1/2·진행 막대·체크박스 2개·추가 입력칸·＋ 버튼) · 요약도 같은 카드에 남아 있고 펼침은 CSS 로 숨김',
        card23(body, 'e1').classList.contains('open') && card23(body, 'e1').querySelector('.ch-ev-detail').hidden === false &&
        !!card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk') && txt(card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-count')) === '1/2' && !!card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-fill') &&
        !!card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-addinp') && !!card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-addbtn') && card23(body, 'e1').querySelectorAll('.ch-ev-detail .ch-ev-chk-box').length === 2 &&
        !!card23(body, 'e1').querySelector('.ch-ev-sum .ch-ev-chk-sum') && /\.ch-ev-card\.open \.ch-ev-chk-sum \{ display: none; \}/.test(hcss23), null);

      /* 35-2) 펼친 상태에서 체크 토글 — 클릭이 카드로 번지지 않아 펼침이 유지된다 */
      let boxes = card23(body, 'e1').querySelectorAll('.ch-ev-detail .ch-ev-chk-box');
      boxes[0].click(); await tick(120);
      const arr1 = w.__db.church_events.e1.checklist;
      ok('1226-23 (2-1) 펼친 상태에서 체크박스 탭 → checklist[0].d=true 저장(완료 2/2·done) · 카드는 펼친 그대로(버블링 차단)',
        JSON.stringify(arr1) === JSON.stringify([{ t: '버스 예약', d: true }, { t: '간식 준비', d: true }]) &&
        card23(body, 'e1').classList.contains('open') && card23(body, 'e1').querySelector('.ch-ev-detail').hidden === false &&
        txt(card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-count')) === '2/2', { arr1, cls: card23(body, 'e1').className });
      const wr1 = w.__calls.filter((c) => c.m !== 'GET' && !/^church_log/.test(c.p) && !/lastSeenAt/.test(c.p));
      ok('1226-23 (2-2) 체크 저장은 church_events/e1/checklist 만 최소 PUT — 제목·장소·담당·메모·날짜·분류 등 다른 필드 불변',
        w.__calls.some((c) => c.m === 'PUT' && c.p === 'church_events/e1/checklist') && wr1.length > 0 && wr1.every((c) => c.p === 'church_events/e1/checklist') &&
        w.__db.church_events.e1.title === '연말 수련회' && w.__db.church_events.e1.place === '순천교회' && w.__db.church_events.e1.owner === '최성영' && w.__db.church_events.e1.note === '메모 첫째 줄\n둘째 줄' &&
        w.__db.church_events.e1.start === '2026-12-25' && w.__db.church_events.e1.end === '2026-12-27' && w.__db.church_events.e1.tagId === 'elem' && w.__db.church_events.e1.updatedAt === 1, wr1.map((c) => c.m + ' ' + c.p));

      /* 35-3) 펼친 상태에서 인라인 항목 추가(쉼표 구분 → 여러 개) */
      let addInp = card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-addinp');
      addInp.value = '텐트 준비, 물품 챙기기';
      addInp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick(120);
      const arr2 = w.__db.church_events.e1.checklist;
      ok('1226-23 (3-1) 펼친 상태에서 + 항목 추가(Enter·쉼표 구분) → checklist 에 2개 appended · 카드 펼침 유지 · 완료 2/4 · 입력칸 비움·포커스 복귀',
        arr2.length === 4 && arr2[2].t === '텐트 준비' && arr2[2].d === false && arr2[3].t === '물품 챙기기' && arr2[3].d === false &&
        card23(body, 'e1').classList.contains('open') && txt(card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-count')) === '2/4' &&
        card23(body, 'e1').querySelector('.ch-ev-chk-addinp').value === '' && card23(body, 'e1').querySelectorAll('.ch-ev-chk-row').length === 4 &&
        (w.document.activeElement || {}).className === 'ch-ev-chk-addinp', arr2);
      addInp = card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-addinp'); addInp.value = '   '; card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-addbtn').click();
      ok('1226-23 (3-2) 빈 입력은 저장하지 않음', w.__db.church_events.e1.checklist.length === 4, w.__db.church_events.e1.checklist.length);
      card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-addinp').value = '버튼 항목';
      card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-addbtn').click(); await tick(120);
      ok('1226-23 (3-3) ＋ 버튼 추가 → checklist 5개(완료 2/5)', w.__db.church_events.e1.checklist.length === 5 && w.__db.church_events.e1.checklist[4].t === '버튼 항목' && txt(card23(body, 'e1').querySelector('.ch-ev-detail .ch-ev-chk-count')) === '2/5', w.__db.church_events.e1.checklist);

      /* 35-4) 펼친 상태에서 인라인 수정(1226-27: 항목 글자 클릭 → 입력칸 → Enter · ✎ → 입력칸 · Esc 취소 · ✕ 삭제) */
      card23(body, 'e1').querySelectorAll('.ch-ev-chk-row')[2].querySelector('.ch-ev-chk-text').click(); await tick(30);
      let einp = card23(body, 'e1').querySelector('.ch-ev-chk-row[data-idx="2"] .ch-ev-chk-inp');
      ok('1226-23 (4-1) 항목 글자를 누르면 그 항목이 바로 인라인 입력칸으로 바뀐다(현재 문구 채움) · 카드 펼침 유지',
        !!einp && einp.value === '텐트 준비' && card23(body, 'e1').classList.contains('open') && card23(body, 'e1').querySelector('.ch-ev-detail').hidden === false, einp ? einp.value : null);
      einp.value = '텐트 준비 (고침)';
      einp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick(120);
      const arr3 = w.__db.church_events.e1.checklist;
      ok('1226-23 (4-2) 인라인 수정 저장 → checklist[2].t 교체 · 체크 상태·다른 항목 불변 · 입력칸 닫힘',
        arr3[2].t === '텐트 준비 (고침)' && arr3[2].d === false && arr3.length === 5 && arr3[3].t === '물품 챙기기' && !card23(body, 'e1').querySelector('.ch-ev-chk-inp'), arr3);
      card23(body, 'e1').querySelectorAll('.ch-ev-chk-row')[2].querySelector('.ch-ev-chk-edit').click(); await tick(30);
      einp = card23(body, 'e1').querySelector('.ch-ev-chk-row[data-idx="2"] .ch-ev-chk-inp');
      einp.value = '저장하면 안 되는 값';
      einp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await tick(30);
      ok('1226-23 (4-3) ✎ 로도 인라인 수정이 열리고 Esc → 취소(값 유지) · 입력칸 닫힘',
        w.__db.church_events.e1.checklist[2].t === '텐트 준비 (고침)' && !card23(body, 'e1').querySelector('.ch-ev-chk-inp') && txt(card23(body, 'e1').querySelectorAll('.ch-ev-chk-row')[2]).indexOf('텐트 준비 (고침)') >= 0, w.__db.church_events.e1.checklist[2]);
      card23(body, 'e1').querySelectorAll('.ch-ev-chk-row')[3].querySelector('.ch-ev-chk-del').click(); await tick(120);
      ok('1226-23 (4-4) ✕ 삭제 → 그 항목만 빠짐(4개) · 카드 펼침 유지',
        w.__db.church_events.e1.checklist.length === 4 && w.__db.church_events.e1.checklist[3].t === '버튼 항목' && card23(body, 'e1').classList.contains('open'), w.__db.church_events.e1.checklist.map((x) => x.t));

      /* 35-5) 카드 접기/펼치기 — 펼치면 장소·담당·메모 + 참가자 체크/수정/복사/삭제 1줄 */
      card23(body, 'e1').querySelector('.ch-ev-sum').click(); await tick(30);
      const cl1 = card23(body, 'e1');
      ok('1226-23 (5-0) 카드를 다시 누르면 접힘: collapsed · 상세 숨김 · ▾ · 접힌 요약 체크리스트가 2/4 로 갱신',
        cl1.classList.contains('collapsed') && cl1.querySelector('.ch-ev-detail').hidden === true && txt(cl1.querySelector('.ch-ev-chev')) === '▾' && txt(cl1.querySelector('.ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 2/4' && cl1.querySelectorAll('.ch-ev-chk-sum-item').length === 4, txt(cl1.querySelector('.ch-ev-chk-sum-head')));
      cl1.querySelector('.ch-ev-sum').click(); await tick(30);
      const op1 = card23(body, 'e1');
      const acts = op1.querySelector('.ch-ev-acts');
      ok('1226-23 (5-1) 카드를 누르면 펼쳐짐: open · 상세 표시 · ▴ · 장소·담당·메모 + 참가자 체크/공유/수정/복사/삭제 버튼 1줄(.ch-ev-acts) · 체크리스트도 상세 안에 그대로',
        op1.classList.contains('open') && op1.classList.contains('collapsed') === false && op1.querySelector('.ch-ev-detail').hidden === false && txt(op1.querySelector('.ch-ev-chev')) === '▴' &&
        txt(op1.querySelector('.ch-ev-detail')).indexOf('📍 순천교회') >= 0 && txt(op1.querySelector('.ch-ev-detail')).indexOf('최성영') >= 0 && op1.querySelector('.ch-ev-note').textContent === '메모 첫째 줄\n둘째 줄' &&
        !!acts && !!btn(acts, '참가자 체크') && !!btn(acts, '공유') && !!btn(acts, '수정') && !!btn(acts, '복사') && !!btn(acts, '삭제') && acts.children.length === 5 &&
        !!op1.querySelector('.ch-ev-detail .ch-ev-chk'), txt(op1.querySelector('.ch-ev-detail')).slice(0, 120));
      op1.querySelectorAll('.ch-ev-detail .ch-ev-chk-box')[3].click(); await tick(120);
      const s5b = card23(body, 'e1');
      ok('1226-23 (5-2) 펼친 상태에서 체크박스 탭 → 저장되고 펼침 유지(접히지 않음) · 완료 3/4',
        s5b.classList.contains('open') && s5b.querySelector('.ch-ev-detail').hidden === false && txt(s5b.querySelector('.ch-ev-chk-count')) === '3/4' && s5b.querySelectorAll('.ch-ev-chk-box')[3].checked === true, txt(s5b.querySelector('.ch-ev-chk-count')));
      s5b.querySelector('.ch-ev-sum').click(); await tick(30);
      const s5c = card23(body, 'e1');
      ok('1226-23 (5-3) 다시 누르면 접힘: collapsed · 상세 숨김 · ▾', s5c.classList.contains('collapsed') && s5c.querySelector('.ch-ev-detail').hidden === true && txt(s5c.querySelector('.ch-ev-chev')) === '▾', null);
      s5c.querySelector('.ch-ev-sum').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick(30);
      ok('1226-23 (5-4) 요약에 포커스가 있을 때 Enter → 펼침(키보드 접근)', card23(body, 'e1').classList.contains('open'), null);
      card23(body, 'e1').querySelector('.ch-ev-sum').click(); await tick(20);

      /* 35-6) 기존 데이터 호환 + 반복 회차 체크(overrides) */
      const c2 = card23(body, 'e2'), c3 = card23(body, 'e3'), c4 = card23(body, 'e4');
      ok('1226-23 (6-1) 문자열 체크리스트("□ …\n☑ …") 호환: 접힌 요약에 ✅ 1/2 · ☐ 성탄 장식 · ☑ 찬양 준비(done)',
        txt(c2.querySelector('.ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 1/2' && c2.querySelectorAll('.ch-ev-chk-sum-item').length === 2 &&
        txt(c2.querySelectorAll('.ch-ev-chk-sum-item')[0]) === '☐ 성탄 장식' && !c2.querySelectorAll('.ch-ev-chk-sum-item')[0].classList.contains('done') &&
        txt(c2.querySelectorAll('.ch-ev-chk-sum-item')[1]) === '☑ 찬양 준비' && c2.querySelectorAll('.ch-ev-chk-sum-item')[1].classList.contains('done'), c2 ? txt(c2.querySelector('.ch-ev-chk-sum')) : null);
      ok('1226-23 (6-2) 문자열 배열·{text,done} 배열 혼합 호환: 접힌 요약에 ✅ 1/2 · ☐ 문자열 항목 · ☑ 오브젝트 항목(done)',
        txt(c3.querySelector('.ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 1/2' && c3.querySelectorAll('.ch-ev-chk-sum-item').length === 2 &&
        txt(c3.querySelectorAll('.ch-ev-chk-sum-item')[0]) === '☐ 문자열 항목' && txt(c3.querySelectorAll('.ch-ev-chk-sum-item')[1]) === '☑ 오브젝트 항목' && c3.querySelectorAll('.ch-ev-chk-sum-item')[1].classList.contains('done'), c3 ? txt(c3.querySelector('.ch-ev-chk-sum')) : null);
      ok('1226-23 (6-3) checklist 없는 기존 일정(e4): 접힌 카드엔 체크리스트 영역 자체가 없다(요약도 작성 박스도 없음)',
        !c4.querySelector('.ch-ev-chk-sum') && !c4.querySelector('.ch-ev-sum .ch-ev-chk'), null);
      c4.querySelector('.ch-ev-sum').click(); await tick(30);
      const c4o = card23(body, 'e4');
      ok('1226-23 (6-3b) e4 펼침 → ✅ 준비 체크리스트 + 추가 입력칸/＋ 버튼(항목 0개 · 완료 수 없음)',
        c4o.classList.contains('open') && c4o.querySelectorAll('.ch-ev-chk-row').length === 0 && !c4o.querySelector('.ch-ev-chk-count') && !!c4o.querySelector('.ch-ev-detail .ch-ev-chk-addinp') && !!c4o.querySelector('.ch-ev-detail .ch-ev-chk-addbtn') && txt(c4o.querySelector('.ch-ev-chk-head')).indexOf('✅ 준비 체크리스트') >= 0, c4o ? txt(c4o.querySelector('.ch-ev-chk')) : null);
      c4o.querySelector('.ch-ev-sum').click(); await tick(20);
      card23(body, 'e5@2026-12-23').querySelector('.ch-ev-sum').click(); await tick(30);
      card23(body, 'e5@2026-12-23').querySelectorAll('.ch-ev-detail .ch-ev-chk-box')[0].click(); await tick(120);
      const ov5 = w.__db.church_events.e5.overrides && w.__db.church_events.e5.overrides['2026-12-23'];
      ok('1226-23 (6-4) 반복 회차 체크 → church_events/e5/overrides/2026-12-23 에만 PATCH(checklist) · 원본 e5·다른 회차는 그대로',
        !!ov5 && JSON.stringify(ov5.checklist) === JSON.stringify([{ t: '기도제목', d: true }]) && JSON.stringify(w.__db.church_events.e5.checklist) === JSON.stringify([{ t: '기도제목', d: false }]) &&
        w.__calls.some((c) => c.m === 'PATCH' && c.p === 'church_events/e5/overrides/2026-12-23') && !w.__calls.some((c) => c.m !== 'GET' && c.p === 'church_events/e5') &&
        txt(card23(body, 'e5@2026-12-30').querySelector('.ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 0/1' && txt(card23(body, 'e5@2026-12-23').querySelector('.ch-ev-detail .ch-ev-chk-count')) === '1/1', ov5);
    }

    /* 35-7) 권한: 보기 전용은 읽기만 */
    {
      const ro = { key: 'u_v', name: '보기교사', role: 'teacher', dept: '초등부', perms: { event: 'view' } };
      const { w, body } = await mkEv23(ro);
      const c1 = card23(body, 'e1');
      const boxes = c1.querySelectorAll('.ch-ev-chk-box');
      ok('1226-23 (7-1) 보기 전용: 접힌 카드 요약엔 ☐/☑ 2개·1/2 만(입력칸·✎·✕ 없음) · 상세 체크박스는 disabled · ✎/✕/추가 입력칸 없음',
        txt(c1.querySelector('.ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 1/2' && c1.querySelectorAll('.ch-ev-chk-sum-item').length === 2 && !c1.querySelector('.ch-ev-sum .ch-ev-chk-addinp') &&
        boxes.length === 2 && boxes[0].disabled === true && boxes[1].disabled === true && !c1.querySelector('.ch-ev-chk-edit') && !c1.querySelector('.ch-ev-chk-del') && !c1.querySelector('.ch-ev-chk-addinp') && txt(c1.querySelector('.ch-ev-chk-count')) === '1/2', txt(c1.querySelector('.ch-ev-chk')));
      ok('1226-23 (7-2) 보기 전용: 항목도 없고 권한도 없는 일정(e4)엔 체크리스트 박스 자체가 없다', !card23(body, 'e4').querySelector('.ch-ev-chk'), null);
      boxes[0].click(); await tick(60);
      ok('1226-23 (7-3) 보기 전용: 체크박스를 눌러도 저장 요청 없음', !w.__calls.some((c) => c.m !== 'GET' && c.p === 'church_events/e1/checklist'), w.__calls.filter((c) => c.m !== 'GET').map((c) => c.m + ' ' + c.p));
      c1.querySelector('.ch-ev-sum').click(); await tick(30);
      const acts = card23(body, 'e1').querySelector('.ch-ev-acts');
      ok('1226-23 (7-4) 보기 전용 펼침: 참가자 체크·공유 버튼만 · 수정/복사/삭제 버튼 없음',
        !!acts && !!btn(acts, '참가자 체크') && !!btn(acts, '공유') && !btn(acts, '수정') && !btn(acts, '복사') && !btn(acts, '삭제') && acts.children.length === 2, acts ? acts.className : null);
    }
  }

  /* --- 36) 1226-24: 행사카드 접힘 화살표를 상단 메타 줄 오른쪽 끝으로 이동(체크리스트 박스 가로 꽉 채움) --- */
  {
    const ejs24 = read('events.js'), hcss24 = read('hub.css'), html24 = read('index.html'), sw24 = read('sw.js');
    ok('1226-24 (0-1) 캐시 버전 승계 1226-24 → 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-23 ?v= 없음',
      /var VERSION = "1226-31"/.test(sw24) && /\?v=1226-31/.test(html24) && !/\?v=1226-23/.test(html24) && (html24.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31'), null);
    ok('1226-24 (0-2) events.js: 화살표를 .ch-ev-sum-top 안(메타 뒤)에 붙이고, .ch-ev-sum 바로 아래 화살표 형제는 없음',
      /topRow\.appendChild\(top\);\s*var chev = el\('span', '', open \? '▴' : '▾', 'ch-ev-chev'\);\s*chev\.setAttribute\('aria-hidden', 'true'\);\s*topRow\.appendChild\(chev\);\s*sm\.appendChild\(topRow\);/.test(ejs24) &&
      ejs24.indexOf("sum.appendChild(el('span', '', open ? '▴' : '▾', 'ch-ev-chev'))") < 0 && /var topRow = el\('span', '', undefined, 'ch-ev-sum-top'\);/.test(ejs24) && /var top = el\('span', '', undefined, 'ch-ev-sum-meta'\);/.test(ejs24), null);
    ok('1226-24 (0-3) hub.css: 상단 줄(nowrap) + 메타 칩만 wrap(flex:1) + 화살표 margin-left:auto·align-self:flex-start, 오른쪽 세로 컬럼 없음',
      /\.ch-ev-sum-top \{[^}]*display: flex;[^}]*align-items: flex-start;[^}]*\}/.test(hcss24) && /\.ch-ev-sum-top \{[^}]*flex-wrap/.test(hcss24) === false &&
      /\.ch-ev-sum-meta \{[^}]*flex-wrap: wrap;[^}]*flex: 1;/.test(hcss24) && /\.ch-ev-chev \{[^}]*margin-left: auto;[^}]*align-self: flex-start;/.test(hcss24) && /\.ch-ev-chev \{[^}]*align-self: center/.test(hcss24) === false, null);

    const EV24 = {
      e1: { title: '연말 수련회', tagId: 'elem', start: '2026-12-25', end: '2026-12-27', divs: { elem: 1 }, place: '순천교회', owner: '최성영', note: '메모', updatedAt: 1,
        checklist: [{ t: '버스 예약', d: false }, { t: '간식 준비', d: true }] },
      e2: { title: '성탄 예배', tagId: 'elem', start: '2026-12-25', divs: { elem: 1 } }
    };
    const owner24 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', kinder: 'edit', event: 'edit' } };
    const db24 = baseDb();
    db24.church_events = clone(EV24); db24.church_evatt = {}; db24.church_event_tags = null;
    const w24 = makeDom({ db: db24 });
    w24.eval(read('events.js'));
    const body24 = w24.document.createElement('div'); w24.document.body.appendChild(body24);
    w24.CH.eventsView(body24, owner24, 'elem'); await tick(200);
    const c24 = body24.querySelector('.ch-ev-card[data-event-id="e1"]');
    const sum24 = c24.querySelector('.ch-ev-sum');
    const topRow24 = c24.querySelector('.ch-ev-sum-top');
    const meta24 = c24.querySelector('.ch-ev-sum-meta');
    const chev24 = c24.querySelector('.ch-ev-chev');
    const chk24 = c24.querySelector('.ch-ev-sum .ch-ev-chk-sum');
    ok('1226-24 (1-1) 화살표가 상단 메타 줄(.ch-ev-sum-top) 안 오른쪽 끝 — 메타(배지·D-day·날짜) 뒤, .ch-ev-sum 바로 아래 자식은 .ch-ev-sum-main 하나뿐',
      !!chev24 && chev24.parentNode === topRow24 && topRow24.children.length === 2 && topRow24.children[0] === meta24 && topRow24.children[1] === chev24 &&
      txt(chev24) === '▾' && chev24.getAttribute('aria-hidden') === 'true' &&
      !!meta24.querySelector('.ch-ev-card-badge') && !!meta24.querySelector('.ch-ev-dday') && !!meta24.querySelector('.ch-ev-card-date') &&
      sum24.children.length === 1 && sum24.children[0].className === 'ch-ev-sum-main' && chev24.parentNode !== sum24, chev24 ? chev24.parentNode.className : null);
    ok('1226-24 (1-2) 요약 체크리스트는 .ch-ev-sum-main 안에서 화살표 형제 없이 단독(가로 100%) — 제목·요약 순서 유지 · 상세 작성 박스는 .ch-ev-detail 안(hidden)',
      !!chk24 && chk24.parentNode === c24.querySelector('.ch-ev-sum-main') && chk24.previousElementSibling && chk24.previousElementSibling.className === 'ch-ev-title' &&
      c24.querySelector('.ch-ev-sum-main').children.length === 3 && !c24.querySelector('.ch-ev-chk-sum ~ .ch-ev-chev') && !!c24.querySelector('.ch-ev-detail .ch-ev-chk') && c24.querySelector('.ch-ev-detail').hidden === true, null);
    chev24.click(); await tick(30);
    const c24b = body24.querySelector('.ch-ev-card[data-event-id="e1"]');
    ok('1226-24 (1-3) 화살표(상단)를 눌러도 펼침: open · ▴ · aria-expanded=true · 상세 표시',
      c24b.classList.contains('open') && c24b.classList.contains('collapsed') === false && txt(c24b.querySelector('.ch-ev-chev')) === '▴' &&
      c24b.querySelector('.ch-ev-sum').getAttribute('aria-expanded') === 'true' && c24b.querySelector('.ch-ev-detail').hidden === false, null);
    c24b.querySelector('.ch-ev-chev').click(); await tick(30);
    const c24c = body24.querySelector('.ch-ev-card[data-event-id="e1"]');
    ok('1226-24 (1-4) 다시 누르면 접힘: collapsed · ▾ · 상세 hidden · 접힌 요약 체크리스트 1/2 그대로 보임',
      c24c.classList.contains('collapsed') && txt(c24c.querySelector('.ch-ev-chev')) === '▾' && c24c.querySelector('.ch-ev-detail').hidden === true && txt(c24c.querySelector('.ch-ev-sum .ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 1/2', null);
    c24c.querySelector('.ch-ev-sum').click(); await tick(30);
    body24.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-detail .ch-ev-chk-box').click(); await tick(120);
    const c24d = body24.querySelector('.ch-ev-card[data-event-id="e1"]');
    ok('1226-24 (1-5) 상단 화살표 이동 후에도 체크 저장·버블링 차단 그대로(펼침 유지 · 2/2) · 다시 접으면 요약 2/2',
      w24.__db.church_events.e1.checklist[0].d === true && c24d.classList.contains('open') && txt(c24d.querySelector('.ch-ev-detail .ch-ev-chk-count')) === '2/2', null);
    c24d.querySelector('.ch-ev-chev').click(); await tick(30);
    ok('1226-24 (1-6) 접으면 요약 체크리스트가 2/2 로 갱신', txt(body24.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 2/2', null);
  }

  /* --- 37) 1226-25: 교사모임·비학생관리 메뉴 — 해당 메뉴 수정 권한(featEdit)이 있으면 부관리자와 동일 --- */
  {
    const tSrc = read('teachers.js'), eSrc = read('events.js'), mSrc = read('manual.js'), wSrc = read('weekly.js'), aSrc = read('accounting.js'), sw25 = read('sw.js'), html25 = read('index.html');
    ok('1226-25 (0-1) 캐시 버전 승계 1226-25 → 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-24 ?v= 없음',
      /var VERSION = "1226-31"/.test(sw25) && /\?v=1226-31/.test(html25) && !/\?v=1226-24/.test(html25) && (html25.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31'), null);
    ok('1226-25 (0-2) sw.js 자동 강제 새로고침(location.reload 등) 없음 — 작성 중 화면 보호',
      sw25.indexOf('location.reload') < 0 && sw25.indexOf('reload(') < 0 && sw25.indexOf('window.location.href') < 0, null);
    ok('1226-25 (0-3) teachers.js: 수정 권한 게이트 — featEdit(teacher) 하나 · noClassTeacher·canManage·authorKey 제한 제거',
      tSrc.indexOf('noClassTeacher') < 0 && tSrc.indexOf('canManage') < 0 && tSrc.indexOf('fellowIsAdmin') < 0 &&
      /function refreshEditGate\(\) \{ canEdit = C\.featEdit\(user, 'teacher'\); \}/.test(tSrc) &&
      /function attPermTid\(tid\) \{\s*return !!canEdit;\s*\}/.test(tSrc) &&
      /function fellowCanEditEntry\(e\) \{\s*return !!\(e && fellowCanWrite\(\)\);\s*\}/.test(tSrc), null);
    ok('1226-25 (0-4) 교제록 스키마 유지(dept·meetingType·date·title·attendees·content·author·authorKey·createdAt) + 수정 시 원작성자 보존',
      /dept: fd, meetingType: fm, date: dv, title: tv, attendees: [\s\S]*?content: cv,/.test(tSrc) &&
      /author: orig \? \(orig\.author \|\| ''\) : \(\(user && user\.name\) \|\| ''\),/.test(tSrc) &&
      /authorKey: orig \? \(orig\.authorKey \|\| ''\) : \(\(user && user\.key\) \|\| ''\),/.test(tSrc) &&
      /createdAt: orig \? \(orig\.createdAt \|\| Date\.now\(\)\) : Date\.now\(\)/.test(tSrc), null);
    ok('1226-25 (0-5) 교사 삭제는 수정 권한자에게 열되 본인 비밀번호 확인(C.pwConfirm) 유지',
      /function deleteTeacher\(id, t\) \{[\s\S]*?C\.pwConfirm\(user, \{[\s\S]*?title: '교사 삭제'[\s\S]*?okLabel: '확인하고 삭제'/.test(tSrc) && /if \(!canEdit\) \{ C\.alert\('교사 삭제는 교사모임 수정 권한이 있는 교사만 할 수 있습니다\.'\); return; \}/.test(tSrc), null);
    ok('1226-25 (0-6) events.js: 태그 설정 canAdmin 게이트 제거 → canEdit(featEdit event) · canAdmin 호출 없음',
      eSrc.indexOf('canAdmin') < 0 && /if \(canEdit\) \{\s*var tb = el\('button', '', '🏷️ 태그 설정'/.test(eSrc) && /if \(!canEdit\) \{ C\.alert\('태그 설정은 행사관리 수정 권한이 있는 교사만 할 수 있어요\.'\); return; \}/.test(eSrc), null);
    ok('1226-25 (0-7) manual.js: 분류 관리 adminOnly=canEdit(manual) · 관리자만 문구·adminMark 제거',
      /var adminOnly = canEdit;/.test(mSrc) && mSrc.indexOf('관리자만') < 0 && mSrc.indexOf('adminMark') < 0 && /isAdmin\(user\)/.test(mSrc) === false, null);
    ok('1226-25 (0-8) weekly.js·accounting.js: 변경 0 — 주일은 이미 featEdit(sunday)만, 회계는 permOf(elem/mid)=edit 로 부관리자와 동일 · canAdmin 게이트 없음',
      wSrc.indexOf('canAdmin') < 0 && /var canEdit = C\.featEdit\(user, 'sunday'\)/.test(wSrc) && aSrc.indexOf('canAdmin') < 0 && /function hasEditPerm\(u\) \{ return permOf\(u, DEPT\) === 'edit'; \}/.test(aSrc), null);
    ok('1226-25 (0-9) 학생관리·회원관리 권한 코드 그대로 (students.js featEdit student 유지 · members.js 관리자 전용 유지)',
      read('students.js').indexOf("return isYouth ? (C.perm(user, '중고등부') === 'edit') : C.featEdit(user, 'student');") >= 0 &&
      read('students.js').indexOf('var canManage = !!(C.cls && C.cls.canAdmin(user));') >= 0 &&
      /if \(!CLS\.canAdmin\(me\)\) \{ body\.appendChild\(el\('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 관리자만 볼 수 있습니다\.'\)\); return; \}/.test(read('members.js')), null);

    const TDB = () => {
      const d = baseDb();
      d.church_teachers = clone(TEACHERS);
      d.church_classes = clone(CLASSES);
      d.church_teacher_att = {}; d.church_teacher_absn = {}; d.church_teacher_off = {};
      d.church_teacher_fellowship = {
        f1: { dept: 'elem', meetingType: 'wed', date: '2026-12-16', title: '초등 교제', attendees: ['te3'], content: '초등 나눔', author: '위하영', authorKey: 'u_t3', createdAt: 111 },
        f2: { dept: 'kinder', meetingType: 'sun', date: '2026-12-13', title: '유치 교제', attendees: ['tk2'], content: '유치 나눔', author: '최성영', authorKey: 'u_owner', createdAt: 222 }
      };
      return d;
    };
    const uEdit = { key: 'u_t3', name: '위하영', role: 'teacher', tid: 'te3', dept: '초등부', perms: { elem: 'edit', teacher: 'edit' } };
    const uNoClass = { key: 'u_tm', name: '최성영', role: 'teacher', tid: 'tmx1', dept: '유초등부', perms: { teacher: 'edit' } };
    const uView = { key: 'u_v', name: '손탁안', role: 'teacher', tid: 'te7', dept: '초등부', perms: { elem: 'view', teacher: 'view' } };
    const mkT = async (u, db) => {
      const w = makeDom({ db: db || TDB(), now: '2026-12-20T12:00:00+09:00' });   /* 1226-26: 출석 잠금이 풀린 당일(주일)로 고정 */
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, clone(u), ''); await tick(220);
      return { w, body };
    };
    const tOpenAtt = (body) => { btn(body, '출석체크').click(); };
    const deptAll = (body) => { const b = Array.from(body.querySelectorAll('.ch-tchr-filtrow .ch-tchr-dept .ch-btn')).find((x) => txt(x) === '전체'); if (b) b.click(); };
    const attBtns = (body, tid) => Array.from(body.querySelectorAll('.ch-tchr-card[data-tid="' + tid + '"] .ch-tchr-st .ch-btn'));

    /* 37-1) 담당 반 있는 교사 + teacher 수정 권한: 모든 교사 출석 체크·수정 */
    {
      const { w, body } = await mkT(uEdit);
      tOpenAtt(body); await tick(140);
      deptAll(body); await tick(140);
      const ids = Array.from(body.querySelectorAll('.ch-tchr-card[data-tid]')).map((c) => c.getAttribute('data-tid')).sort();
      ok('1226-25 (1-1) 담당 반 있는 교사+teacher 수정 권한: 전체 교사 카드 4명(유치부 김로운 포함) 표시',
        ids.join(',') === 'te3,te7,tk2,tmx1', ids);
      const allEnabled = ids.every((id) => attBtns(body, id).length === 3 && attBtns(body, id).every((b) => !b.disabled));
      ok('1226-25 (1-2) 모든 교사(다른 반·다른 부서 포함)의 참석·지각·결석 버튼 활성 + 전원 참석 버튼 있음',
        allEnabled && !!body.querySelector('.ch-att-acts'), ids.map((id) => id + ':' + attBtns(body, id).map((b) => b.disabled).join('/')));
      attBtns(body, 'tk2').find((b) => txt(b) === '✅ 참석').click(); await tick(160);
      ok('1226-25 (1-3) 다른 부서 교사(김로운·tk2) 참석 클릭 → church_teacher_att 저장(PUT)',
        !!w.__db.church_teacher_att['2026-12-20'] && w.__db.church_teacher_att['2026-12-20'].tk2 === 'p', w.__db.church_teacher_att);
      attBtns(body, 'te7').find((b) => txt(b) === '⏰ 지각').click(); await tick(160);
      ok('1226-25 (1-4) 다른 반 교사(손탁안·te7) 지각 클릭 → 지각(l)·사유 자리 생성',
        w.__db.church_teacher_att['2026-12-20'].te7 === 'l' && Object.prototype.hasOwnProperty.call(w.__db.church_teacher_absn['2026-12-20'] || {}, 'te7'), { att: w.__db.church_teacher_att, absn: w.__db.church_teacher_absn });
      ok('1226-25 (1-5) 교사모임 미진행 표시 버튼도 수정 권한자에게 보임', txt(body).indexOf('교사모임 미진행으로 표시') >= 0, null);
    }

    /* 37-2) 담당 반 없는 교사 + teacher 수정 권한: 부서 전체·모든 교사 출석 */
    {
      const { w, body } = await mkT(uNoClass);
      tOpenAtt(body); await tick(140);
      const ids = Array.from(body.querySelectorAll('.ch-tchr-card[data-tid]')).map((c) => c.getAttribute('data-tid')).sort();
      ok('1226-25 (2-1) 담당 반 없는 teacher 수정 권한: 부서 필터 없이 전체 4명 카드 표시', ids.join(',') === 'te3,te7,tk2,tmx1', ids);
      attBtns(body, 'te3').find((b) => txt(b) === '✅ 참석').click(); await tick(160);
      attBtns(body, 'tk2').find((b) => txt(b) === '❌ 결석').click(); await tick(160);
      ok('1226-25 (2-2) 담당 반 없는 교사도 다른 반(te3)·다른 부서(tk2) 교사 출석 체크 저장',
        w.__db.church_teacher_att['2026-12-20'].te3 === 'p' && !!w.__db.church_teacher_absn['2026-12-20'] && Object.prototype.hasOwnProperty.call(w.__db.church_teacher_absn['2026-12-20'], 'tk2'), { att: w.__db.church_teacher_att, absn: w.__db.church_teacher_absn });
    }

    /* 37-3) 교사 명단 추가·수정·삭제 (비밀번호 확인 유지) */
    {
      const { w, body } = await mkT(uEdit);
      btn(body, '교사 현황').click(); await tick(160);
      const rAll = Array.from(body.querySelectorAll('.ch-tchr-dept .ch-btn')).find((x) => txt(x) === '전체');
      if (rAll) { rAll.click(); await tick(140); }
      ok('1226-25 (3-1) 교사 현황: 수정 권한자에게 + 교사 추가 · 모든 카드에 수정/삭제 버튼(👑 관리자 표시 없음)',
        !!btn(body, '+ 교사 추가') && body.querySelectorAll('.ch-tchr-item').length === 4 &&
        Array.from(body.querySelectorAll('.ch-tchr-item')).every((c) => !!btn(c, '수정') && !!btn(c, '삭제')) && body.querySelectorAll('.ch-admin-mark').length === 0,
        body.querySelectorAll('.ch-tchr-item').length);
      const cardOf = (c) => Array.from(body.querySelectorAll('.ch-tchr-item')).find((x) => txt(x).indexOf(c) >= 0);
      btn(cardOf('손탁안'), '수정').click(); await tick(80);
      const box = body.querySelector('.ch-form');
      const field = (lab) => { const l = Array.from(box.querySelectorAll('label.ch-flabel')).find((x) => txt(x).indexOf(lab) === 0); return l ? l.nextElementSibling : null; };
      field('이름').value = '손탁안B'; field('연락처').value = '010-5555-6666';
      btn(box, '저장').click(); await tick(320);
      ok('1226-25 (3-2) 남의 교사 정보 수정 저장 → church_teachers 반영(이름·연락처)',
        !!w.__db.church_teachers.te7 && w.__db.church_teachers.te7.name === '손탁안B' && w.__db.church_teachers.te7.phone === '010-5555-6666' && w.__db.church_teachers.te7.updatedBy === '위하영', w.__db.church_teachers.te7);
      btn(body, '+ 교사 추가').click(); await tick(80);
      const box2 = body.querySelector('.ch-form');
      const field2 = (lab) => { const l = Array.from(box2.querySelectorAll('label.ch-flabel')).find((x) => txt(x).indexOf(lab) === 0); return l ? l.nextElementSibling : null; };
      field2('이름').value = '새교사'; btn(box2, '저장').click(); await tick(320);
      const added = Object.keys(w.__db.church_teachers).filter((k) => w.__db.church_teachers[k] && w.__db.church_teachers[k].name === '새교사');
      ok('1226-25 (3-3) + 교사 추가 저장 → church_teachers 에 새 교사 기록', added.length === 1 && w.__db.church_teachers[added[0]].dept === 'kinder', added);
      const pwCalls = [];
      w.CH.pwConfirm = (u, o) => { pwCalls.push({ u: u && u.name, o }); return Promise.resolve(false); };
      btn(cardOf('손탁안B'), '삭제').click(); await tick(100);
      ok('1226-25 (3-4) 교사 삭제 → 본인 비밀번호 확인(C.pwConfirm) 호출 · 취소하면 삭제 안 함',
        pwCalls.length === 1 && pwCalls[0].o && pwCalls[0].o.title === '교사 삭제' && !w.__db.church_teachers.te7.deletedAt, { pwCalls: pwCalls.length, del: w.__db.church_teachers.te7.deletedAt });
      w.CH.pwConfirm = (u, o) => { pwCalls.push({ u: u && u.name, o }); return Promise.resolve(true); };
      btn(cardOf('손탁안B'), '삭제').click(); await tick(320);
      ok('1226-25 (3-5) 비밀번호 확인을 통과하면 교사 삭제(deletedAt·deletedBy)',
        pwCalls.length === 2 && !!w.__db.church_teachers.te7.deletedAt && w.__db.church_teachers.te7.deletedBy === '위하영', w.__db.church_teachers.te7);
    }

    /* 37-4) 교제록: 남이 쓴 글 수정·삭제 + 원작성자 보존 */
    {
      const { w, body } = await mkT(uEdit);
      const card = () => body.querySelector('.ch-tf-card[data-fid="f2"]');
      ok('1226-25 (4-1) 교제록: 수정 권한자에게 + 새 기록 있음', !!body.querySelector('#chTfNew'), null);
      card().querySelector('.ch-tf-sum').click(); await tick(20);
      ok('1226-25 (4-2) 남이 쓴 교제록(최성영 작성·유치부)에 수정·삭제 버튼 표시',
        !!btn(card(), '수정') && !!btn(card(), '삭제'), txt(card().querySelector('.ch-tf-foot')));
      btn(card(), '수정').click(); await tick(60);
      const ov = w.document.querySelector('.ch-tf-ov');
      ov.querySelector('#chTfTitle').value = '유치 교제(수정)';
      ov.querySelector('#chTfContent').value = '고친 본문';
      ov.querySelector('#chTfSave').click(); await tick(320);
      const f2 = w.__db.church_teacher_fellowship.f2;
      ok('1226-25 (4-3) 남의 교제록 수정 저장 → 같은 id에 반영 · 원작성자(최성영·u_owner·createdAt 222) 보존 · updatedBy=위하영',
        !!f2 && f2.title === '유치 교제(수정)' && f2.content === '고친 본문' && f2.author === '최성영' && f2.authorKey === 'u_owner' && f2.createdAt === 222 && f2.updatedBy === '위하영' && !!f2.updatedAt, f2);
      if (!card().classList.contains('open')) { card().querySelector('.ch-tf-sum').click(); await tick(20); }
      btn(card(), '삭제').click(); await tick(220);
      ok('1226-25 (4-4) 남이 쓴 교제록 삭제 → church_teacher_fellowship 에서 빠짐', !w.__db.church_teacher_fellowship.f2 && !card(), Object.keys(w.__db.church_teacher_fellowship || {}));
    }

    /* 37-5) 보기 전용(수정 권한 없음): 읽기 전용 철저 차단 */
    {
      const { w, body } = await mkT(uView);
      tOpenAtt(body); await tick(140);
      deptAll(body); await tick(140);
      const btns = Array.from(body.querySelectorAll('.ch-tchr-st .ch-btn'));
      ok('1226-25 (5-1) 보기 전용: 모든 교사 출석 버튼 disabled · 전원 참석/미진행 버튼 없음',
        btns.length > 0 && btns.every((b) => b.disabled) && !body.querySelector('.ch-att-acts') && txt(body).indexOf('교사모임 미진행으로 표시') < 0, btns.map((b) => b.disabled).join(','));
      const before = JSON.stringify(w.__db.church_teacher_att || {});
      btns[0].click(); await tick(100);
      ok('1226-25 (5-2) 보기 전용: 비활성 출석 버튼 클릭해도 저장 요청 0', JSON.stringify(w.__db.church_teacher_att || {}) === before, w.__db.church_teacher_att);
      btn(body, '교제록').click(); await tick(120);
      ok('1226-25 (5-3) 보기 전용: + 새 기록 없음 · 교제록 수정/삭제 버튼 없음',
        !body.querySelector('#chTfNew') && Array.from(body.querySelectorAll('.ch-tf-card')).every((c) => !btn(c, '수정') && !btn(c, '삭제')), null);
      btn(body, '교사 현황').click(); await tick(140);
      ok('1226-25 (5-4) 보기 전용: + 교사 추가·다른 교사 수정/삭제 없음(본인 카드 인적사항 1개만) · 👑 없음',
        !btn(body, '+ 교사 추가') && body.querySelectorAll('#chTchrSelfEdit').length === 1 && !Array.from(body.querySelectorAll('.ch-tchr-acts button')).some((b) => txt(b) === '삭제' || txt(b) === '수정') && body.querySelectorAll('.ch-admin-mark').length === 0,
        Array.from(body.querySelectorAll('.ch-tchr-acts button')).map(txt));
    }

    /* 37-6) 행사관리: 태그 설정(분류태그 추가·삭제)을 event 수정 권한자에게 부관리자와 동일하게 */
    {
      const mkEv = async (u) => {
        const w = makeDom({ db: baseDb() });
        w.eval(read('events.js'));
        const body = w.document.createElement('div'); w.document.body.appendChild(body);
        w.CH.eventsView(body, u, 'elem'); await tick(200);
        return { w, body };
      };
      const eEdit = { key: 'u_e', name: '행사교사', role: 'teacher', dept: '초등부', perms: { event: 'edit' } };
      const eView = { key: 'u_ev', name: '행사보기', role: 'teacher', dept: '초등부', perms: { event: 'view' } };
      const a = await mkEv(eEdit);
      const tagB = a.body.querySelector('#chEvTagSettings');
      ok('1226-25 (6-1) event 수정 권한 일반 교사에게 🏷️ 태그 설정 버튼 표시(+ 추가) · 제목에 (관리자) 없음',
        !!tagB && !!a.body.querySelector('#chEvAdd') && (tagB.title || '').indexOf('관리자') < 0, tagB && tagB.title);
      if (tagB) { tagB.click(); await tick(80); }
      ok('1226-25 (6-2) 태그 설정 팝업: 기본 태그 3개 행 + + 태그 추가',
        a.w.document.querySelectorAll('.ch-ev-tagset-row').length === 3 && !!btn(a.w.document.body, '+ 태그 추가'), a.w.document.querySelectorAll('.ch-ev-tagset-row').length);
      const b = await mkEv(eView);
      ok('1226-25 (6-3) event 보기 전용: 태그 설정·+ 추가 없음 · 🔒 수정 버튼', !b.body.querySelector('#chEvTagSettings') && !b.body.querySelector('#chEvAdd') && !!b.body.querySelector('#chEvLock'), null);
    }

    /* 37-7) 교사 매뉴얼: 분류 관리(추가·이름 변경·삭제)도 manual 수정 권한자에게 부관리자와 동일 */
    {
      const w = makeDom({ db: baseDb() });
      ['autocomplete.js', 'manual.js'].forEach((f) => w.eval(read(f)));
      const mEdit = { key: 'u_m', name: '매뉴얼교사', role: 'teacher', dept: '초등부', perms: { manual: 'edit' } };
      const mView = { key: 'u_mv', name: '매뉴얼보기', role: 'teacher', dept: '초등부' };
      const b1 = w.document.createElement('div'); w.document.body.appendChild(b1);
      w.CH.manualView(b1, mEdit); await tick(140);
      const cmB = b1.querySelector('#chManualCatAdmin');
      ok('1226-25 (7-1) manual 수정 권한 교사에게 ⚙ 분류 버튼 · 👑 관리자 표시 없음', !!cmB && !cmB.querySelector('.ch-admin-mark') && !!b1.querySelector('#chManualAdd'), cmB && cmB.className);
      if (cmB) { cmB.click(); await tick(40); }
      const catBox = b1.querySelector('.ch-manual-catadmin');
      ok('1226-25 (7-2) 분류 관리 열림: 분류 행 5개 + 삭제/이름 변경 버튼 · adminMark 없음',
        !!catBox && catBox.querySelectorAll('.ch-cat-row').length === 5 && catBox.querySelectorAll('.ch-cat-del').length === 5 && catBox.querySelectorAll('.ch-admin-mark').length === 0, catBox && catBox.querySelectorAll('.ch-cat-row').length);
      catBox.querySelector('.ch-cat-new').value = '찬양팀';
      catBox.querySelector('.ch-cat-add').click(); await tick(160);
      const saved = Object.values(w.__db.church_manual_cats || {}).find((c) => c && c.name === '찬양팀');
      ok('1226-25 (7-3) manual 수정 권한 교사가 분류 추가 저장 → church_manual_cats 저장 + 필터 칩 표시',
        !!saved && Array.from(b1.querySelectorAll('.ch-manual-cat')).some((c) => txt(c) === '찬양팀'), Object.values(w.__db.church_manual_cats || {}).map((c) => c.name));
      const b2 = w.document.createElement('div'); w.document.body.appendChild(b2);
      w.CH.manualView(b2, mView); await tick(140);
      ok('1226-25 (7-4) manual 보기 전용: ⚙ 분류·+ 추가·수정/삭제 버튼 없음',
        !b2.querySelector('#chManualCatAdmin') && !b2.querySelector('#chManualAdd') && !b2.querySelector('.ch-mitem-edit') && !b2.querySelector('.ch-mitem-del'), null);
    }

    /* 37-8) 회계: elem 수정 권한 교사 = 부관리자와 동일한 수정 모드 (변경 0 확인) */
    {
      const mkAcct = (u) => {
        const w = new JSDOM(read('index.html'), { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
        w.HTMLElement.prototype.scrollIntoView = function () {};
        w.scrollTo = function () {};
        w.EventSource = function () { return { addEventListener() {}, close() {} }; };
        w.print = function () {};
        w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
        w.DEPT = '유초등부'; w.DB_SUFFIX = '';
        w.CUR_USER = clone(u);
        w.permOf = (uu, d) => { if (!uu) return 'none'; const admin = uu.role === 'owner' || uu.role === 'admin' || uu.role === 'subadmin'; if (admin && uu.permAdmin !== true) return 'edit'; if (uu.role === 'viewer') return 'view'; const v = (uu.perms || {})[d === '중고등부' ? 'mid' : 'elem']; return v === 'edit' ? 'edit' : v === 'view' ? 'view' : 'none'; };
        w.PHOTO_PLACEHOLDER_SRC = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
        w.sha256 = (s) => { let h = 0; const t = String(s); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
        w.toasts = [];
        w.CHDialog = { confirm: () => Promise.resolve(true), alert: () => Promise.resolve(), prompt: (m, d) => Promise.resolve(d), choice: (m, o) => Promise.resolve(o && o[0] ? o[0].value : null) };
        try { w.localStorage.clear(); } catch (e) {}
        const src = read('accounting.js');
        const cut = src.indexOf('\nloadFromLocalStorage();\n');
        w.eval(src.slice(0, cut) + '\n;window.__acct = { get isAdmin(){ return isAdmin; }, get canEdit(){ return canEdit; } };');
        if (w.applyAdminMode) w.applyAdminMode();
        w.showToast = function (m) { w.toasts.push(String(m)); };
        w.saveToFirebase = function () {};
        return w;
      };
      const wSub = mkAcct({ key: 'u_sub', name: '김로운', role: 'subadmin', dept: '유치부' });
      const wTea = mkAcct({ key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부', perms: { elem: 'edit' } });
      const wView = mkAcct({ key: 'u_v', name: '보기교사', role: 'teacher', dept: '초등부', perms: { elem: 'view' } });
      ok('1226-25 (8-1) 회계: elem 수정 권한 교사는 부관리자와 동일하게 [수정 모드] (isAdmin·canEdit true)',
        wSub.__acct.isAdmin === true && wTea.__acct.isAdmin === true && wTea.__acct.canEdit === true && !wTea.document.body.classList.contains('viewer-mode') && !wSub.document.body.classList.contains('viewer-mode'), { sub: wSub.__acct.isAdmin, tea: wTea.__acct.isAdmin });
      ok('1226-25 (8-2) 회계: elem 보기 권한만 있으면 [보기 전용] (canEdit false · viewer-mode)',
        wView.__acct.isAdmin === false && wView.__acct.canEdit === false && wView.document.body.classList.contains('viewer-mode'), { view: wView.__acct.isAdmin });
    }
  }

  /* --- 38) 1226-26: 교제록·일정 카드 공유(문구 · 딥링크 · 자동 펼침) --- */
  {
    const hub26 = read('hub-core.js'), sess26 = read('session.js'), tjs26 = read('teachers.js'), ejs26 = read('events.js'), hcss26 = read('hub.css'), sw26 = read('sw.js'), html26 = read('index.html');

    /* 38-0) 버전 · 소스 */
    ok('1226-26 (0-1) 캐시 버전 승계 1226-26 → 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-25 ?v= 없음',
      /var VERSION = "1226-31"/.test(sw26) && /\?v=1226-31/.test(html26) && !/\?v=1226-25/.test(html26) && (html26.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31'), null);
    ok('1226-26 (0-2) sw.js 자동 강제 새로고침(location.reload 등) 없음 — 작성 중 화면 보호',
      sw26.indexOf('location.reload') < 0 && sw26.indexOf('reload(') < 0 && sw26.indexOf('window.location.href') < 0, null);
    ok('1226-26 (0-3) hub-core.js: C.shareUrl 에 sub·id 파라미터 추가 · C.openShareText·C.shareToast — .ch-share-ov/.ch-share-card/.ch-share-text/.ch-share-toast 재사용 · openShareText 안에 firebase 쓰기 없음',
      /if \(opts\.sub\) q\.push\('sub=' \+ encodeURIComponent/.test(hub26) && /if \(opts\.id\) q\.push\('id=' \+ encodeURIComponent/.test(hub26) &&
      /C\.openShareText = function \(opts\) \{/.test(hub26) && /C\.shareToast = function \(msg\) \{/.test(hub26) &&
      /'ch-share-ov'/.test(hub26) && /'ch-share-card'/.test(hub26) && /'ch-share-text'/.test(hub26) && /'ch-share-toast'/.test(hub26) &&
      (function () { const seg = hub26.slice(hub26.indexOf('C.openShareText = function'), hub26.indexOf('C.weeklyUrl = function')); return seg.length > 200 && seg.indexOf('C.FB') < 0 && seg.indexOf('fetch(') < 0; })(), null);
    ok('1226-26 (0-4) teachers.js: 🔗 공유 버튼은 모든 열람자(수정 권한 게이트 밖) · stopPropagation · 클릭 시 openFellowShare(쓰기 없음)',
      /var shb = el\('button', '', '🔗 공유', 'ch-btn sm ch-tf-share'\); shb\.type = 'button';/.test(tjs26) &&
      /shb\.onclick = function \(ev\) \{ if \(ev && ev\.stopPropagation\) ev\.stopPropagation\(\); openFellowShare\(e\); \};/.test(tjs26) &&
      tjs26.indexOf('C.shareUrl(\'teachers\', { div: fd, sub: \'fellow\', id: e.id })') >= 0 &&
      (function () { const a = tjs26.indexOf('function fellowShareInfo'), b = tjs26.indexOf('function renderFellowList'); const seg = tjs26.slice(a, b); return a > 0 && seg.indexOf('req(') < 0 && seg.indexOf('fetch(') < 0; })(), null);
    ok('1226-26 (0-5) events.js: 🔗 공유 버튼이 .ch-ev-acts 줄에(수정 권한 유·무 모두) · stopPropagation · 딥링크 C.shareUrl(\'events\', {div, date, id})',
      /var shb = el\('button', '', '🔗 공유', 'ch-btn sm ch-ev-share'\); shb\.type = 'button';/.test(ejs26) &&
      /shb\.onclick = function \(ev\) \{ if \(ev && ev\.stopPropagation\) ev\.stopPropagation\(\); openEventShare\(id, e\); \};/.test(ejs26) &&
      /act\.appendChild\(pb\); act\.appendChild\(shb\); act\.appendChild\(eb\); act\.appendChild\(cp\); act\.appendChild\(db\);/.test(ejs26) && /act0\.appendChild\(pb\); act0\.appendChild\(shb\);/.test(ejs26) &&
      ejs26.indexOf('C.shareUrl(\'events\', { div: ld, date: occDate, id: id })') >= 0 &&
      (function () { const a = ejs26.indexOf('function eventShareInfo'), b = ejs26.indexOf('C._eventShareInfo'); const seg = ejs26.slice(a, b); return a > 0 && !/\breq\(/.test(seg) && seg.indexOf('fetch(') < 0; })(), null);
    ok('1226-26 (0-6) 학생관리·회원관리 파일은 손대지 않음(공유 헬퍼 호출 없음)',
      read('students.js').indexOf('openShareText') < 0 && read('members.js').indexOf('openShareText') < 0 && read('students.js').indexOf('shareUrl') < 0 && read('members.js').indexOf('shareUrl') < 0, null);
    ok('1226-26 (0-7) hub.css: .ch-ev-acts 를 내용 폭 flex 한 줄로(참가자 체크가 남는 폭) · 1226-23 카드 스타일 유지',
      /\.ch-wrap \.ch-ev-acts \{ display: flex;/.test(hcss26) && /\.ch-wrap \.ch-ev-acts \.ch-btn:first-child/.test(hcss26) && /\.ch-ev-card \{[^}]*border-left: 4px solid/.test(hcss26), null);

    /* 38-1) C.shareUrl — 교제록·일정 딥링크 + 기존(주일·탭만·push) 회귀 0 */
    {
      const w = makeDom({ db: baseDb() });
      const su = w.CH.shareUrl;
      const W = 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/';
      ok('1226-26 (1-1) C.shareUrl 교제록: ?tab=teachers&div=kinder&sub=fellow&id=f2',
        su('teachers', { div: 'kinder', sub: 'fellow', id: 'f2' }) === W + '?tab=teachers&div=kinder&sub=fellow&id=f2', su('teachers', { div: 'kinder', sub: 'fellow', id: 'f2' }));
      ok('1226-26 (1-2) C.shareUrl 일정: ?tab=events&div=elem&date=2026-12-23&id=e5%402026-12-23 (회차 id 인코딩)',
        su('events', { div: 'elem', date: '2026-12-23', id: 'e5@2026-12-23' }) === W + '?tab=events&div=elem&date=2026-12-23&id=e5%402026-12-23' &&
        su('events', { id: 'e1', date: '2026-12-25' }) === W + '?tab=events&date=2026-12-25&id=e1', su('events', { div: 'elem', date: '2026-12-23', id: 'e5@2026-12-23' }));
      ok('1226-26 (1-3) 공유 링크 회귀 0: 주일(weekly·div·date)·탭만·push=notice 그대로 · weeklyUrl 위임 유지',
        su('weekly', { div: 'kinder', date: '2027-01-03' }) === W + '?tab=weekly&div=kinder&date=2027-01-03' && su('home') === W + '?tab=home' &&
        su('portal', { push: 'notice' }) === W + '?tab=portal&push=notice' && w.CH.weeklyUrl('elem', '') === W + '?tab=weekly&div=elem', su('portal', { push: 'notice' }));
    }

    /* 38-2) session.js CH_DL — sub·id 파싱 + 로그인 후 적용까지 보존 + 기존 딥링크 회귀 0 */
    {
      const { VirtualConsole } = require('/workspace/jstest/node_modules/jsdom');
      const mkS = (search) => {
        const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/' + search, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
        const w = dom.window; try { w.eval(sess26); } catch (e) {}
        return w;
      };
      const pq = (s) => { try { return mkS(s).CH_DL.parseQuery(); } catch (e) { return null; } };
      const p1 = pq('?tab=teachers&div=kinder&sub=fellow&id=f2');
      ok('1226-26 (2-1) CH_DL: 교제록 공유 링크 파싱 — teacher · kinder · sub fellow · id f2',
        !!p1 && p1.tab === 'teacher' && p1.div === 'kinder' && p1.sub === 'fellow' && p1.id === 'f2', p1);
      const p2 = pq('?tab=events&div=elem&date=2026-12-23&id=e5%402026-12-23');
      ok('1226-26 (2-2) CH_DL: 일정 공유 링크 파싱 — event · date 2026-12-23 · id e5@2026-12-23',
        !!p2 && p2.tab === 'event' && p2.div === 'elem' && p2.date === '2026-12-23' && p2.id === 'e5@2026-12-23', p2);
      const p3 = pq('?tab=weekly&div=elem&date=2026-12-27'), p4 = pq('?push=notice'), p5 = pq('?tab=home');
      ok('1226-26 (2-3) CH_DL 회귀 0: 주일 딥링크·공지 푸시·탭만 그대로 · 이상한 sub·id 는 버린다',
        !!p3 && p3.tab === 'sunday' && p3.div === 'elem' && p3.date === '2026-12-27' && p3.sub === '' && p3.id === '' && !!p4 && p4.tab === 'portal' && p4.push === 'notice' && !!p5 && p5.tab === 'home' &&
        ((pq('?tab=teachers&sub=<x>&id=a b') || {}).sub === '' && (pq('?tab=teachers&sub=<x>&id=a b') || {}).id === ''), [p3, p4]);
      const w5 = mkS('?tab=teachers&div=elem&sub=fellow&id=f1');
      w5.CH_DL.apply({ key: 'u1' });
      const ap = JSON.parse(w5.sessionStorage.getItem('church_deeplink_applied') || 'null');
      ok('1226-26 (2-4) CH_DL.apply: applied 에 sub·id 보존 · 교사모임 탭·elem 부서로 진입',
        !!ap && ap.tab === 'teacher' && ap.div === 'elem' && ap.sub === 'fellow' && ap.id === 'f1' && w5.sessionStorage.getItem('church_div') === 'elem' && w5.sessionStorage.getItem('church_hub_tab') === 'teacher' && w5.sessionStorage.getItem('church_deeplink') === null, ap);
    }

    /* 38-3) 교제록 카드 공유(문구·복사·공유하기) — 보기 전용도 버튼 · 쓰기 0 */
    const TDB26 = () => {
      const d = baseDb();
      d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
      d.church_teacher_att = {}; d.church_teacher_absn = {}; d.church_teacher_off = {};
      d.church_teacher_fellowship = {
        f1: { dept: 'elem', meetingType: 'wed', date: '2026-12-16', title: '초등 교제', attendees: ['te3', 'te7'], content: '초등 나눔 본문', author: '위하영', authorKey: 'u_t3', createdAt: 111 },
        f2: { dept: 'kinder', meetingType: 'sun', date: '2026-12-20', title: '유치 교제', attendees: ['tk2'], content: '유치 나눔 본문', author: '최성영', authorKey: 'u_owner', createdAt: 222 }
      };
      return d;
    };
    const uEdit26 = { key: 'u_t3', name: '위하영', role: 'teacher', tid: 'te3', dept: '초등부', perms: { elem: 'edit', teacher: 'edit' } };
    const uView26 = { key: 'u_v', name: '손탁안', role: 'teacher', tid: 'te7', dept: '초등부', perms: { elem: 'view', teacher: 'view', event: 'view' } };
    const FELL_URL2 = 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=teachers&div=kinder&sub=fellow&id=f2';
    const mkF26 = async (u, opts) => {
      opts = opts || {};
      const w = makeDom({ db: opts.db || TDB26() });
      if (opts.applied) w.sessionStorage.setItem('church_deeplink_applied', JSON.stringify(opts.applied));
      const scrolls = []; w.HTMLElement.prototype.scrollIntoView = function () { scrolls.push(this); };
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, clone(u), opts.initDiv || ''); await tick(260);
      return { w, body, scrolls };
    };
    /* 1226-28: 맨 위 「📖 부서 교제록 · 모임유형」 줄 제거 — 📅 날짜 줄부터 시작 (중복 줄 없음) */
    const SHARE_TXT_OK = (t) => t.indexOf('📅 2026년 12월 20일(일)') === 0 && t.indexOf('📖') < 0 && t.indexOf('📌 유치 교제') >= 0 &&
      t.indexOf('👥 참석 1명 — 김로운') >= 0 && t.indexOf('💬 유치 나눔 본문') >= 0 && t.indexOf('✍️ 작성자 최성영') >= 0 && t.indexOf(FELL_URL2) >= 0;
    {
      const { w, body } = await mkF26(uView26);
      const c2 = body.querySelector('.ch-tf-card[data-fid="f2"]');
      c2.querySelector('.ch-tf-sum').click(); await tick(20);
      const shb = c2.querySelector('.ch-tf-foot .ch-tf-share');
      ok('1226-26 (3-1) 보기 전용(수정 권한 없음)도 교제록 카드 펼침 하단 .ch-tf-foot 에 🔗 공유 버튼 · 수정/삭제는 없음',
        !!shb && txt(shb).indexOf('🔗 공유') >= 0 && !c2.querySelector('.ch-tf-foot .ch-btn.danger') && txt(c2.querySelector('.ch-tf-foot')).indexOf('수정') < 0, txt(c2.querySelector('.ch-tf-foot')));
      const before = w.__calls.filter((c) => c.m !== 'GET').length;
      shb.click(); await tick(40);
      const ov = w.document.querySelector('.ch-share-ov');
      const ta = ov && ov.querySelector('.ch-share-text');
      const text = ta ? ta.value : '';
      ok('1226-26 (3-2) 공유 모달 문구: 📅 날짜 줄부터(맨 위 📖 부서·모임유형 줄 없음) · 제목·참석 교사(명수/이름)·본문·작성자 + 딥링크 URL', !!ov && SHARE_TXT_OK(text), text);
      ok('1226-26 (3-3) 공유 버튼 클릭·모달 열기는 DB 쓰기 0건(읽기 GET만)', w.__calls.filter((c) => c.m !== 'GET').length === before, w.__calls.filter((c) => c.m !== 'GET').map((c) => c.m + ' ' + c.p));
      ok('1226-26 (3-4) 모달은 .ch-share-ov(role=dialog aria-modal=true) · .ch-share-card · 교제록 공유는 중복 미리보기 상자(.ch-share-prev) 없음 · 📋 복사하기·닫기 버튼',
        ov && ov.getAttribute('role') === 'dialog' && ov.getAttribute('aria-modal') === 'true' && !!ov.querySelector('.ch-share-card') && !ov.querySelector('.ch-share-prev') && !!ov.querySelector('#chShareCopy') && !!ov.querySelector('#chShareClose'), ov ? txt(ov.querySelector('.ch-share-card')).slice(0, 80) : null);
      const copied = [];
      Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: (t) => { copied.push(t); return Promise.resolve(); } }, configurable: true });
      ov.querySelector('#chShareCopy').click(); await tick(40);
      const toast = w.document.getElementById('chShareToast');
      ok('1226-26 (3-5) 📋 복사하기 → 클립보드에 공유 문구 전달 + .ch-share-toast 토스트', copied.length === 1 && copied[0] === text && !!toast && toast.className === 'ch-share-toast' && /복사했습니다/.test(toast.textContent), copied.length ? copied[0].slice(0, 60) : null);
      /* 문구 칸을 고치면 고친 값이 복사된다 */
      ta.value = '내가 고친 문구'; ov.querySelector('#chShareCopy').click(); await tick(30);
      ok('1226-26 (3-6) 문구 칸 직접 수정 → 고친 문구가 복사됨', copied.length === 2 && copied[1] === '내가 고친 문구', copied);
      ov.querySelector('#chShareClose').click(); await tick(20);
      ok('1226-26 (3-7) 닫기 → .ch-share-ov 제거·토스트 외 DB 쓰기 여전히 0', !w.document.querySelector('.ch-share-ov') && w.__calls.filter((c) => c.m !== 'GET').length === before, null);
    }
    {
      const { w, body } = await mkF26(uEdit26);
      const c2 = body.querySelector('.ch-tf-card[data-fid="f2"]');
      let shareOk = false, shared = [];
      try {
        Object.defineProperty(w.navigator, 'share', { value: (d) => { shared.push(d); return Promise.resolve(); }, configurable: true });
        shareOk = typeof w.navigator.share === 'function';
      } catch (e) {}
      if (shareOk) {
        c2.querySelector('.ch-tf-sum').click(); await tick(20);
        const shb = c2.querySelector('.ch-tf-foot .ch-tf-share');
        ok('1226-26 (3-8) 수정 권한자: 🔗 공유 옆에 ✏️ 수정·🗑 삭제 그대로', !!shb && !!btn(c2, '수정') && !!btn(c2, '삭제'), txt(c2.querySelector('.ch-tf-foot')));
        shb.click(); await tick(40);
        const ov = w.document.querySelector('.ch-share-ov');
        const sb = ov && ov.querySelector('#chShareSend');
        if (sb) { sb.click(); await tick(20); }
        ok('1226-26 (3-9) navigator.share 가 있으면 📤 공유하기 버튼 · 누르면 제목·문구를 그대로 전달', !!sb && shared.length === 1 && shared[0].title === '광양교회 유치부 교제록 · 유치 교제' && shared[0].text === ov.querySelector('.ch-share-text').value, shared[0] && shared[0].title);
      } else {
        ok('1226-26 (3-8/9) navigator.share 스텁 불가 환경 — 생략', true, null);
      }
    }

    /* 38-4) 교제록 공유 딥링크 진입 — 교제록 탭 · 그 부서 · 카드 자동 펼침 + 스크롤·강조(한 번만) */
    {
      const { w, body, scrolls } = await mkF26(uView26, { applied: { tab: 'teacher', div: 'kinder', sub: 'fellow', id: 'f2' }, initDiv: 'kinder' });
      const c2 = body.querySelector('.ch-tf-card[data-fid="f2"]');
      const tabOn = Array.from(body.querySelectorAll('.ch-tchr-tabs .ch-btn')).find((b) => b.classList.contains('primary'));
      const segOn = Array.from(body.querySelectorAll('.ch-tf-div .ch-btn')).find((b) => b.classList.contains('primary'));
      ok('1226-26 (4-1) 교제록 공유 링크 진입: 교제록 탭 활성 · 유치부 교제록 부서 · f2 카드 자동 펼침(detail 보임)',
        !!c2 && c2.classList.contains('open') && c2.querySelector('.ch-tf-detail').hidden === false && !!tabOn && txt(tabOn).indexOf('교제록') >= 0 && !!segOn && txt(segOn).indexOf('유치부') >= 0, [tabOn && txt(tabOn), segOn && txt(segOn)]);
      ok('1226-26 (4-2) 딥링크 카드로 scrollIntoView + ch-ev-flash 강조 · church_tf_dl_done=f2 기록',
        scrolls.indexOf(c2) >= 0 && c2.classList.contains('ch-ev-flash') && w.sessionStorage.getItem('church_tf_dl_done') === 'f2', { scrolled: scrolls.indexOf(c2) >= 0, flash: c2.classList.contains('ch-ev-flash') });
      /* 같은 세션에서 다시 열면 또 스크롤하지는 않고, 기본(접힘)으로 시작 */
      const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
      w.CH.teachersView(body2, clone(uView26), 'kinder'); await tick(240);
      const c2b = body2.querySelector('.ch-tf-card[data-fid="f2"]');
      ok('1226-26 (4-3) 딥링크는 한 번만: 같은 세션에서 다시 열면 자동 펼침·스크롤 없음(기본 접힘)', !!c2b && c2b.classList.contains('collapsed') && scrolls.indexOf(c2b) < 0, null);
    }

    /* 38-5) 일정 카드 공유(문구·복사·반복 회차·보기 전용) + 38-6) 일정 딥링크 진입 */
    const EV26 = {
      e1: { title: '연말 수련회', tagId: 'elem', start: '2026-12-25', end: '2026-12-27', divs: { elem: 1 }, place: '순천교회', owner: '최성영', note: '메모 첫째 줄\n둘째 줄', updatedAt: 1,
        checklist: [{ t: '버스 예약', d: false }, { t: '간식 준비', d: true }] },
      e4: { title: '지난 솔밭제', tagId: 'elem', start: '2026-12-14', end: '2026-12-16', divs: { elem: 1 } },
      e5: { title: '반복 기도회', tagId: 'elem', start: '2026-12-23', repeatFreq: 'weekly', repeatCount: 2, divs: { elem: 1 }, place: '기도실', checklist: [{ t: '기도제목', d: false }] }
    };
    const evDb26 = () => { const d = baseDb(); d.church_events = clone(EV26); d.church_evatt = {}; d.church_event_tags = null; return d; };
    const owner26 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', kinder: 'edit', event: 'edit' } };
    const mkEv26 = async (u, opts) => {
      opts = opts || {};
      const w = makeDom({ db: opts.db || evDb26() });
      w.eval(read('events.js'));
      if (opts.applied) w.sessionStorage.setItem('church_deeplink_applied', JSON.stringify(opts.applied));
      const scrolls = []; w.HTMLElement.prototype.scrollIntoView = function () { scrolls.push(this); };
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.eventsView(body, clone(u || owner26), opts.div || 'elem'); await tick(320);
      return { w, body, scrolls };
    };
    const card26 = (body, id) => body.querySelector('.ch-ev-card[data-event-id="' + id + '"]');
    {
      const { w, body } = await mkEv26(owner26);
      const c1 = card26(body, 'e1');
      c1.querySelector('.ch-ev-sum').click(); await tick(20);
      const acts = card26(body, 'e1').querySelector('.ch-ev-acts');
      const shb = acts && Array.from(acts.querySelectorAll('button')).find((b) => txt(b).indexOf('공유') >= 0);
      ok('1226-26 (5-1) 펼친 일정 카드 버튼 줄(.ch-ev-acts) 한 줄: 👥 참가자 체크 · 🔗 공유 · 수정 · 복사 · 삭제(5개)',
        !!acts && acts.children.length === 5 && !!shb && !!btn(acts, '참가자 체크') && !!btn(acts, '수정') && !!btn(acts, '복사') && !!btn(acts, '삭제'), acts ? Array.from(acts.querySelectorAll('button')).map(txt) : null);
      const before = w.__calls.filter((c) => c.m !== 'GET').length;
      shb.click(); await tick(40);
      const ov = w.document.querySelector('.ch-share-ov');
      const ta = ov && ov.querySelector('.ch-share-text');
      const text = ta ? ta.value : '';
      ok('1226-26 (5-2) 일정 공유 문구: 분류 태그·날짜·D-day·제목·장소·담당·메모·체크리스트([x]/[ ])·딥링크 URL',
        !!ov && text.indexOf('📅 [초등부] 연말 수련회') >= 0 && text.indexOf('🗓 12/25(금) ~ 12/27(일) (3일간) · D-7') >= 0 &&
        text.indexOf('📍 장소: 순천교회') >= 0 && text.indexOf('👤 담당: 최성영') >= 0 && text.indexOf('📝 메모 첫째 줄\n둘째 줄') >= 0 &&
        text.indexOf('✅ 준비 체크리스트 (1/2)') >= 0 && text.indexOf('[ ] 버스 예약') >= 0 && text.indexOf('[x] 간식 준비') >= 0 &&
        text.indexOf('https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=events&div=elem&date=2026-12-25&id=e1') >= 0, text);
      ok('1226-26 (5-3) 일정 공유 클릭·모달 열기는 DB 쓰기 0건 · 미리보기 제목(초등부 · 연말 수련회) · 📋 복사하기·닫기',
        w.__calls.filter((c) => c.m !== 'GET').length === before && txt(ov.querySelector('.ch-share-ptitle')) === '초등부 · 연말 수련회' && !!ov.querySelector('#chShareCopy') && !!ov.querySelector('#chShareClose'), ov ? txt(ov.querySelector('.ch-share-ptitle')) : null);
      ov.querySelector('#chShareClose').click(); await tick(20);
      /* 반복 일정 회차(e5@2026-12-23) — 해당 회차 날짜 기준 + 회차 id 딥링크 */
      const c5 = card26(body, 'e5@2026-12-23');
      c5.querySelector('.ch-ev-sum').click(); await tick(20);
      const sh5 = Array.from(card26(body, 'e5@2026-12-23').querySelectorAll('.ch-ev-acts button')).find((b) => txt(b).indexOf('공유') >= 0);
      sh5.click(); await tick(40);
      const t5 = w.document.querySelector('.ch-share-ov .ch-share-text').value;
      ok('1226-26 (5-4) 반복 일정 공유: 그 회차 날짜(12/23 수 · D-5) · 🔁 매주 반복 + 회차 id 딥링크(date=2026-12-23&id=e5%402026-12-23)',
        t5.indexOf('📅 [초등부] 반복 기도회') >= 0 && t5.indexOf('🗓 12/23(수) · D-5') >= 0 && t5.indexOf('🔁 매주 반복 · 2회') >= 0 &&
        t5.indexOf('https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=events&div=elem&date=2026-12-23&id=e5%402026-12-23') >= 0, t5);
      w.document.querySelector('.ch-share-ov #chShareClose').click(); await tick(10);
    }
    {
      /* 보기 전용: 🔗 공유는 보이고 수정/복사/삭제 없음 · 클릭해도 쓰기 0 */
      const { w, body } = await mkEv26(uView26);
      const c1 = card26(body, 'e1');
      c1.querySelector('.ch-ev-sum').click(); await tick(20);
      const acts = card26(body, 'e1').querySelector('.ch-ev-acts');
      const shb = acts && Array.from(acts.querySelectorAll('button')).find((b) => txt(b).indexOf('공유') >= 0);
      ok('1226-26 (5-5) 일정 보기 전용: 펼친 버튼 줄에 👥 참가자 체크·🔗 공유만 · 수정/복사/삭제 없음',
        !!acts && acts.children.length === 2 && !!shb && !!btn(acts, '참가자 체크') && !btn(acts, '수정') && !btn(acts, '복사') && !btn(acts, '삭제'), acts ? Array.from(acts.querySelectorAll('button')).map(txt) : null);
      const before = w.__calls.filter((c) => c.m !== 'GET').length;
      shb.click(); await tick(40);
      const ov = w.document.querySelector('.ch-share-ov');
      ok('1226-26 (5-6) 일정 보기 전용도 공유 모달 열림(문구·딥링크) · 클릭해도 DB 쓰기 0',
        !!ov && (ov.querySelector('.ch-share-text') || {}).value.indexOf('id=e1') >= 0 && w.__calls.filter((c) => c.m !== 'GET').length === before, null);
    }
    {
      /* 38-6) 일정 공유 딥링크 진입 — 그 달·날짜 선택 + 카드 자동 펼침 + 스크롤·강조 */
      const { w, body, scrolls } = await mkEv26(uView26, { div: 'elem', applied: { tab: 'event', div: 'elem', date: '2026-12-23', sub: '', id: 'e5@2026-12-23' } });
      const c5 = card26(body, 'e5@2026-12-23');
      const head = body.querySelector('.ch-ev-calwrap b');
      const sel = body.querySelector('.ch-ev-cell.selected .ch-ev-num');
      ok('1226-26 (6-1) 일정 공유 링크 진입: 달력 2026년 12월 · 23일 선택 · e5@2026-12-23 카드 자동 펼침(상세 보임)',
        !!c5 && c5.classList.contains('open') && c5.querySelector('.ch-ev-detail').hidden === false && !!head && txt(head) === '2026년 12월' && !!sel && txt(sel) === '23', [head && txt(head), sel && txt(sel)]);
      ok('1226-26 (6-2) 딥링크 카드로 scrollIntoView + ch-ev-flash 강조 · church_ev_dl_done 기록',
        scrolls.indexOf(c5) >= 0 && c5.classList.contains('ch-ev-flash') && w.sessionStorage.getItem('church_ev_dl_done') === 'e5@2026-12-23', { scrolled: scrolls.indexOf(c5) >= 0, flash: c5.classList.contains('ch-ev-flash') });
      const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
      w.CH.eventsView(body2, clone(uView26), 'elem'); await tick(240);
      const c5b = card26(body2, 'e5@2026-12-23');
      ok('1226-26 (6-3) 딥링크는 한 번만: 같은 세션에서 다시 열면 자동 펼침·스크롤 없음(기본 접힘)', !!c5b && c5b.classList.contains('collapsed') && scrolls.indexOf(c5b) < 0, null);
    }

    /* 38-7) 교제록 본문 입력칸 확대(모바일·PC) — 제목 칸보다 확실히 크게 + autosize */
    {
      const cssFlat = hcss26.replace(/\s+/g, ' ');
      const { w, body } = await mkF26(uEdit26);
      const nb = body.querySelector('#chTfNew');
      if (nb) nb.click(); await tick(40);
      const form = w.document.querySelector('.ch-tf-form');
      const ta = w.document.querySelector('#chTfContent');
      ok('1226-26 (7-1) 교제록 작성 폼 본문 입력칸(1226-27 리치 편집기로 교체): #chTfContent contenteditable · class ch-tf-textarea·rt-editor · 제목 입력칸(type=text) · 바로 위 툴바(#chTfToolbar)',
        !!form && !!ta && ta.tagName === 'DIV' && ta.getAttribute('contenteditable') === 'true' && ta.className.indexOf('ch-tf-textarea') >= 0 && ta.className.indexOf('rt-editor') >= 0 && !!w.document.querySelector('#chTfTitle') && w.document.querySelector('#chTfTitle').tagName === 'INPUT' && !!w.document.querySelector('#chTfToolbar.rt-toolbar'), ta ? { tag: ta.tagName, cls: ta.className } : null);
      ok('1226-26 (7-2) hub.css: 본문 min-height 260px(폰) · PC(≥768px) 폼 max-width 860px·본문 min-height 460px·폼 max-height calc(100dvh - 36px)',
        /\.ch-tf-textarea \{[^}]*min-height: 260px/.test(hcss26) && /@media \(min-width: 768px\)[\s\S]*?\.ch-tf-form \{ max-width: 860px; padding: 16px; max-height: calc\(100dvh - 36px\); \}/.test(hcss26) && /@media \(min-width: 768px\)[\s\S]*?\.ch-tf-textarea \{ min-height: 460px/.test(hcss26) && /\.ch-tf-form \{[^}]*max-height: calc\(100dvh - 16px\)/.test(hcss26), null);
      /* autosize: 내용을 넣으면 높이를 다시 계산한다(input 핸들러) */
      let h0 = ta.style.height;
      ta.value = Array(30).fill('긴 본문 줄입니다').join('\n');
      ta.dispatchEvent(new w.Event('input'));
      ok('1226-26 (7-3) 본문 입력칸 autosize: input 이벤트로 높이를 px 로 다시 계산(내용이 길어지면 늘어남·최대 window 높이의 62%)',
        typeof h0 === 'string' && /^\d+px$/.test(ta.style.height || '') && tjs26.indexOf('bodyInp.oninput = autosizeBody;') >= 0 && tjs26.indexOf('Math.round((window.innerHeight || 800) * 0.62)') >= 0, ta.style.height);
      ok('1226-26 (7-4) 행사관리 내용/메모 textarea 도 확대(rows=5 · class ch-ev-note-ta · min-height 120px)',
        /\.ch-ev-note-ta \{ min-height: 120px/.test(hcss26) && /k === 'note' \? ' ch-ev-note-ta'/.test(ejs26) && /if \(ty === 'ta'\) i\.rows = k === 'note' \? 5 : 3;/.test(ejs26), null);
    }

    /* 38-8) 교사모임 출석체크 날짜 잠금 — 미래 잠김 · 오늘~10일 열림 · 지난 날은 🔒 잠금 풀기 */
    {
      const mkL = async () => {
        const w = makeDom({ db: TDB26() });   /* 고정 시각 2026-12-18(금) */
        const body = w.document.createElement('div'); w.document.body.appendChild(body);
        w.CH.teachersView(body, clone(uEdit26), ''); await tick(240);
        btn(body, '출석체크').click(); await tick(140);
        return { w, body };
      };
      ok('1226-26 (8-0) 소스: ATT_FREE_DAYS=0(1226-29 당일만 열림) · 공통 C.dateLockState · 학생 출석(students.js)에도 같은 잠금(STU_FREE_DAYS=0)',
        /var ATT_FREE_DAYS = 0;/.test(tjs26) && /function attLockState\(key\)/.test(tjs26) && /C\.dateLockState\(key, fmt\(new Date\(\)\), attUnlocked, ATT_FREE_DAYS\)/.test(tjs26) &&
        /C\.dateLockState = function \(ymd, today, unlockedSet, days\)/.test(read('hub-core.js')) && /var STU_FREE_DAYS = 0;/.test(read('students.js')), null);
      {
        const { w, body } = await mkL();
        /* 기본 진입: 2026-12-20(주일, 미래) → 잠김 */
        const lockMsg = txt(body.querySelector('.ch-att-lock'));
        const btns = Array.from(body.querySelectorAll('.ch-tchr-st .ch-btn'));
        const acts = Array.from(body.querySelectorAll('.ch-att-acts .ch-btn'));
        ok('1226-26 (8-1) 미래 날짜(2026-12-20, 금요일 기준): 🔒 잠김 안내 · 출석 버튼 전부 비활성(참석/지각/결석) · 잠금 풀기 버튼 없음',
          !!body.querySelector('.ch-att-lock.future') && lockMsg.indexOf('아직 오지 않은 날짜') >= 0 && btns.length > 0 && btns.every((b) => b.disabled) && !body.querySelector('#chAttUnlock') && acts.length > 0 && acts.every((b) => b.disabled),
          { lockMsg, n: btns.length, disabled: btns.filter((b) => b.disabled).length });
        const before = w.__calls.filter((c) => c.m !== 'GET').length;
        btns[0].click(); await tick(60);
        ok('1226-26 (8-2) 미래 날짜 잠김 중에는 출석 버튼을 눌러도 저장 0 · 요약은 그대로', w.__calls.filter((c) => c.m !== 'GET').length === before && !w.__db.church_teacher_att['2026-12-20'], w.__calls.filter((c) => c.m !== 'GET').map((c) => c.m + ' ' + c.p));
        /* 수요교제(2026-12-16, 2일 지남) → 1226-29 0일 규칙에서는 하루 지난 날: 🔒 잠김 + 🔒 잠금 풀기 */
        Array.from(body.querySelectorAll('.ch-tchr-day .ch-btn')).find((b) => txt(b) === '수요교제').click(); await tick(120);
        const b2 = Array.from(body.querySelectorAll('.ch-tchr-st .ch-btn'));
        ok('1226-26 (8-3) 하루 지난 날(2026-12-16 수요교제 · 2일 지남)은 🔒 잠김 · 버튼 비활성 · 🔒 잠금 풀기 버튼',
          !!body.querySelector('.ch-att-lock.past') && txt(body.querySelector('.ch-att-lock')).indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && b2.length > 0 && b2.every((b) => b.disabled) && !!body.querySelector('#chAttUnlock'), b2.map((b) => b.disabled).join(','));
        body.querySelector('#chAttUnlock').click(); await tick(120);
        const b2u = Array.from(body.querySelectorAll('.ch-tchr-st .ch-btn'));
        ok('1226-26 (8-3b) 🔒 잠금 풀기 → 잠금 안내 사라짐 · 출석 버튼 활성',
          !body.querySelector('.ch-att-lock.past') && !!body.querySelector('.ch-att-lock.open') && b2u.length > 0 && b2u.every((b) => !b.disabled), b2u.map((b) => b.disabled).join(','));
        const tk2card = body.querySelector('.ch-tchr-card[data-tid="te7"]');
        const pbtn = Array.from(tk2card.querySelectorAll('.ch-tchr-st .ch-btn')).find((b) => txt(b) === '✅ 참석');
        if (pbtn) pbtn.click(); await tick(120);
        ok('1226-26 (8-4) 잠금을 푼 날은 바로 체크 → church_teacher_att/2026-12-16 저장',
          (w.__db.church_teacher_att['2026-12-16'] || {}).te7 === 'p', w.__db.church_teacher_att);
        /* 1226-29: 당일(오늘)은 잠금 없이 바로 체크 — 수요일 2026-12-16 로 고정한 별도 화면 */
        {
          const wt = makeDom({ db: TDB26(), now: '2026-12-16T12:00:00+09:00' });
          const bt = wt.document.createElement('div'); wt.document.body.appendChild(bt);
          wt.CH.teachersView(bt, clone(uEdit26), ''); await tick(240);
          btn(bt, '출석체크').click(); await tick(140);
          const btd = Array.from(bt.querySelectorAll('.ch-tchr-st .ch-btn'));
          ok('1226-26 (8-4b) 당일(오늘, 2026-12-16 수요교제): 잠금 안내 없음 · 출석 버튼 활성',
            !bt.querySelector('.ch-att-lock') && txt(bt).indexOf('12월 16일(수)') >= 0 && btd.length > 0 && btd.every((b) => !b.disabled), btd.map((b) => b.disabled).join(','));
          const ctd = bt.querySelector('.ch-tchr-card[data-tid="te7"]');
          const ptd = ctd && Array.from(ctd.querySelectorAll('.ch-tchr-st .ch-btn')).find((b) => txt(b) === '✅ 참석');
          if (ptd) ptd.click(); await tick(120);
          ok('1226-26 (8-4c) 당일 체크 → church_teacher_att/2026-12-16 저장', (wt.__db.church_teacher_att['2026-12-16'] || {}).te7 === 'p', wt.__db.church_teacher_att);
        }
        /* 이전 주 → 이전 주: 2026-12-02(수, 16일 지남) → 🔒 잠김 + 잠금 풀기 버튼 */
        body.querySelector('.ch-drow-prev').click(); await tick(100);   /* 12-09(수, 9일 지남) → 하루 지나 잠김(1226-29) */
        ok('1226-26 (8-5) 하루 지난 날(2026-12-09 수요교제 · 9일 지남)은 🔒 잠김', txt(body).indexOf('12월 9일(수)') >= 0 && !!body.querySelector('.ch-att-lock.past') && body.querySelectorAll('.ch-tchr-st .ch-btn').length > 0 && Array.from(body.querySelectorAll('.ch-tchr-st .ch-btn')).every((b) => b.disabled), txt(body.querySelector('.ch-drow-lab')));
        body.querySelector('.ch-drow-prev').click(); await tick(100);   /* 12-02(수, 16일 지남) → 잠김 */
        const lock2 = body.querySelector('.ch-att-lock.past');
        const b3 = Array.from(body.querySelectorAll('.ch-tchr-st .ch-btn'));
        const ul = body.querySelector('#chAttUnlock');
        ok('1226-26 (8-6) 하루 지난 날(2026-12-02 수요교제 · 16일 지남): 🔒 잠김 · 출석 버튼 비활성 · 🔒 잠금 풀기 버튼 있음',
          !!lock2 && txt(lock2).indexOf('잠겨 있습니다') >= 0 && b3.length > 0 && b3.every((b) => b.disabled) && !!ul && txt(ul).indexOf('🔒 잠금 풀기') >= 0, lock2 ? txt(lock2) : null);
        const before2 = w.__calls.filter((c) => c.m !== 'GET').length;
        if (b3[0]) b3[0].click(); await tick(60);
        ok('1226-26 (8-7) 잠긴 지난 날은 버튼을 눌러도 저장 0', w.__calls.filter((c) => c.m !== 'GET').length === before2 && !w.__db.church_teacher_att['2026-12-02'], w.__db.church_teacher_att['2026-12-02']);
        if (ul) ul.click(); await tick(120);
        const b4 = Array.from(body.querySelectorAll('.ch-tchr-st .ch-btn'));
        ok('1226-26 (8-8) 🔒 잠금 풀기 → 잠금 안내 사라짐 · 출석 버튼 활성 · 「🔓 잠금을 풀었습니다」 + 다시 잠그기 버튼',
          !body.querySelector('.ch-att-lock.past') && !!body.querySelector('.ch-att-lock.open') && !!body.querySelector('.ch-att-relock') && b4.length > 0 && b4.every((b) => !b.disabled), b4.map((b) => b.disabled).join(','));
        const c3 = body.querySelector('.ch-tchr-card[data-tid="te7"]');
        const lb = c3 && Array.from(c3.querySelectorAll('.ch-tchr-st .ch-btn')).find((b) => txt(b) === '⏰ 지각');
        if (lb) lb.click(); await tick(120);
        ok('1226-26 (8-9) 잠금을 푼 뒤에는 수정 저장 가능 → church_teacher_att/2026-12-02.te7 = l',
          (w.__db.church_teacher_att['2026-12-02'] || {}).te7 === 'l', w.__db.church_teacher_att['2026-12-02']);
        const rl = body.querySelector('.ch-att-relock');
        if (rl) rl.click(); await tick(100);
        ok('1226-26 (8-10) 🔒 다시 잠그기 → 다시 잠김(버튼 비활성)', !!body.querySelector('.ch-att-lock.past') && Array.from(body.querySelectorAll('.ch-tchr-st .ch-btn')).every((b) => b.disabled), null);
        /* 화면을 나갔다 다시 들어오면 기본 잠김 */
        if (body.querySelector('#chAttUnlock')) { body.querySelector('#chAttUnlock').click(); await tick(80); }
        const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
        w.CH.teachersView(body2, clone(uEdit26), ''); await tick(240);
        Array.from(body2.querySelectorAll('.ch-tchr-day .ch-btn')).find((b) => txt(b) === '수요교제').click(); await tick(100);
        body2.querySelector('.ch-drow-prev').click(); await tick(100);
        body2.querySelector('.ch-drow-prev').click(); await tick(100);
        ok('1226-26 (8-11) 화면을 나갔다 다시 들어오면 잠금 풀림은 유지되지 않음(기본 잠김)',
          !!body2.querySelector('.ch-att-lock.past') && Array.from(body2.querySelectorAll('.ch-tchr-st .ch-btn')).every((b) => b.disabled), txt(body2.querySelector('.ch-drow-lab')));
      }
    }

    /* 38-9) 기능 모아보기(내 기능 / 전체 기능 표) — 주일학교 기능담당자 박스의 📋 팝업(1226-28: 교사모임 탭 제거) */
    {
      const DDB = () => {
        const d = TDB26();
        d.church_week_elem = {
          '2026-12-07': { staff: [{ role: '공과', name: '손탁안' }, { role: '찬율', name: '위하영' }] },
          '2026-12-14': { topic: '무지개와 하나님의 약속', hymn: '130장 아름다운 사랑을 나눠요', song: '2-11 내가 증거하노니 1',
            staff: [{ role: '공과', name: '최성영' }, { role: '찬율', name: '위하영' }, { role: '찬양', name: '손탁안' }, { role: '암송', name: '위하영' }] },
          '2026-12-21': { topic: '요나', staff: [{ role: '공과', name: '손탁안' }, { role: '찬율', name: '김로운, 위하영' }] }
        };
        d.church_week_kinder = {
          '2026-12-14': { topic: '유치 공과', song: '체조 1', staff: [{ role: '공과', name: '김로운' }, { role: '손유희', name: '정행아' }] }
        };
        d.church_curriculum = { '2026-12-20': { elem: '새 하늘과 새 땅', no: '51' } };
        return d;
      };
      const mkD = async (u, dept) => {
        const w = makeDom({ db: DDB() });   /* 2026-12-18(금) */
        w.eval(read('grid.js')); w.eval(read('weekly.js'));
        const host = w.document.createElement('div'); w.document.body.appendChild(host);
        w.CH.openDutyPopup(clone(u || uEdit26), dept === undefined ? 'elem' : dept); await tick(260);
        return { w, body: w.document.querySelector('.ch-duty-ov') || host };
      };
      {
        const { w, body } = await mkD(uEdit26);
        const segB = Array.from(body.querySelectorAll('.ch-tchr-dutymode .ch-btn'));
        ok('1226-26 (9-1) 기능 모아보기 팝업(📋) → 기본은 내 기능 · 상단 세그먼트 [👤 내 기능 모아보기 | 📋 전체 기능 모아보기] · 1226-30 부서 기본은 소속 부서(초등부) 하나만 선택',
          !!body.querySelector('.ch-tchr-dutymode') && segB.map(txt).join('|') === '👤 내 기능 모아보기|📋 전체 기능 모아보기' && txt(segB[0]).indexOf('내 기능') >= 0 && segB[0].classList.contains('primary') &&
          txt(body.querySelector('.ch-duty-dept .ch-btn.primary')).indexOf('초등부') >= 0 && body.querySelectorAll('.ch-duty-dept .ch-btn.primary').length === 1, segB.map(txt));
        const cards = Array.from(body.querySelectorAll('.ch-duty-card'));
        const upCards = cards.filter((c) => !c.classList.contains('past'));
        const roles = upCards.map((c) => c.getAttribute('data-role') + '@' + c.getAttribute('data-sun'));
        ok('1226-26 (9-2) 내 기능(위하영)만 날짜순 카드로: 2026-12-20 찬율·암송 / 2026-12-27 찬율 · 다른 이름(손탁안·최성영·김로운)의 기능은 안 나온다',
          roles.join(',') === '찬율@2026-12-20,암송@2026-12-20,찬율@2026-12-27' && txt(body).indexOf('앞으로 등록된 내 기능 (3)') >= 0 &&
          cards.every((c) => c.textContent.indexOf('위하영') >= 0 || txt(c).indexOf('찬율') >= 0 || txt(c).indexOf('암송') >= 0) && txt(body).indexOf('최성영') < 0 && txt(body).indexOf('손탁안') < 0 && txt(body).indexOf('김로운') < 0,
          roles);
        ok('1226-26 (9-3) 카드 구성: 날짜(2026-12-20(일)) · 부서 배지(초등부) · 기능명(찬율) · 이 주 공과/찬양 제목 · D-day',
          !!cards[0] && txt(cards[0].querySelector('.ch-duty-date')) === '2026-12-20(일)' && txt(cards[0].querySelector('.ch-dep-badge')) === '초등부' && txt(cards[0].querySelector('.ch-duty-role')) === '찬율' &&
          txt(cards[0].querySelector('.ch-duty-sub')).indexOf('51과 무지개와 하나님의 약속') >= 0 && txt(cards[0].querySelector('.ch-duty-sub')).indexOf('찬양: 130장 아름다운 사랑을 나눠요 / 2-11 내가 증거하노니 1') >= 0 && txt(cards[0].querySelector('.ch-duty-dday')) === 'D-2',
          cards[0] ? txt(cards[0]) : null);
        ok('1226-26 (9-4) 지난 내 기능은 따로 「🗂 지난 내 기능 (1)」·past 로 구분(2026-12-13 찬율)',
          txt(body).indexOf('🗂 지난 내 기능 (1)') >= 0 && body.querySelectorAll('.ch-duty-card.past').length === 1 && body.querySelector('.ch-duty-card.past').getAttribute('data-sun') === '2026-12-13' && body.querySelector('.ch-duty-card.past').getAttribute('data-dept') === 'elem', null);
        const before = w.__calls.filter((c) => c.m !== 'GET').length;
        cards[0].click(); await tick(40);
        const ap = JSON.parse(w.sessionStorage.getItem('church_deeplink_applied') || 'null');
        ok('1226-26 (9-5) 카드를 누르면 그 주일로 이동(딥링크): applied {tab:sunday, div:elem, date:2026-12-20} · church_div=elem · hub_tab=sunday',
          !!ap && ap.tab === 'sunday' && ap.div === 'elem' && ap.date === '2026-12-20' && w.sessionStorage.getItem('church_div') === 'elem' && w.sessionStorage.getItem('church_hub_tab') === 'sunday', ap);
        ok('1226-26 (9-6) 모아보기는 읽기 전용 — DB 쓰기 0건', w.__calls.filter((c) => c.m !== 'GET').length === before, w.__calls.filter((c) => c.m !== 'GET').map((c) => c.m + ' ' + c.p));
      }
      {
        const { w, body } = await mkD(uEdit26, 'elem');
        Array.from(body.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('전체') >= 0).click(); await tick(120);
        const heads = Array.from(body.querySelectorAll('.ch-duty-tbl thead th')).map(txt);
        ok('1226-26 (9-7) 전체 기능 모아보기 표 열(1226-30 부서 하나만 고르므로 「부서」 열 숨김): 날짜 · 공과 이름 · 강사 · 찬율 · 찬양 · 반주 · 손유희 · 암송 · 분반활동 · 사진담당 · 찬양 제목',
          heads.join('|') === '날짜|공과 이름|강사|찬율|찬양|반주|손유희|암송|분반활동|사진담당|찬양 제목', heads);
        const trs = Array.from(body.querySelectorAll('.ch-duty-tbl tbody tr'));
        const cellsOf = (tr) => Array.from(tr.querySelectorAll('td')).map(txt);
        const elemRow = trs.find((tr) => tr.getAttribute('data-sun') === '2026-12-20' && tr.getAttribute('data-dept') === 'elem');
        ok('1226-26 (9-8) 1226-30 전체 기능 모아보기 기본은 소속 부서(초등부) 하나만: 초등부 3행 · 이번 주 주일(12-20)부터 먼저(12-20→12-27→지난 12-13) · 12-20 행: 공과 이름·강사(최성영)·찬율(위하영)·찬양(손탁안)·암송(위하영)·찬양 제목',
          trs.length === 3 && trs.map((t) => t.getAttribute('data-sun') + '/' + t.getAttribute('data-dept')).join(',') === '2026-12-20/elem,2026-12-27/elem,2026-12-13/elem' &&
          !!elemRow && cellsOf(elemRow).join('|') === '2026-12-20(일)|51과 무지개와 하나님의 약속|최성영|위하영|손탁안|||위하영|||130장 아름다운 사랑을 나눠요 / 2-11 내가 증거하노니 1' && elemRow.classList.contains('mine'), elemRow ? cellsOf(elemRow) : null);
        Array.from(body.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('초등부') >= 0).click(); await tick(120);
        const trsE = Array.from(body.querySelectorAll('.ch-duty-tbl tbody tr'));
        ok('1226-26 (9-8b) 이미 선택된 초등부 버튼을 다시 눌러도 그대로 초등부(합치기 없음) · 이번 주부터 먼저 순서 유지', trsE.length === 3 && trsE.map((t) => t.getAttribute('data-sun')).join(',') === '2026-12-20,2026-12-27,2026-12-13' && trsE.every((t) => t.getAttribute('data-dept') === 'elem'), trsE.map((t) => t.getAttribute('data-sun')));
        ok('1226-26 (9-10) 표는 .table-scroll 가로 스크롤 랩 안 · 👤 내 기능만 보기 버튼 · 부서 필터는 유치부/초등부 2개(전체 없음) · 검색칸',
          !!body.querySelector('.ch-duty-tblwrap.table-scroll .ch-duty-tbl') && !!body.querySelector('.ch-duty-minebtn') && Array.from(body.querySelectorAll('.ch-duty-dept .ch-btn')).map(txt).join('|') === '🐥 유치부|🎒 초등부' && !!body.querySelector('.ch-duty-q'), Array.from(body.querySelectorAll('.ch-duty-dept .ch-btn')).map(txt));
        /* 부서 필터: 유치부 */
        Array.from(body.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('유치부') >= 0).click(); await tick(120);
        const kr = body.querySelector('.ch-duty-tbl tbody tr');
        ok('1226-26 (9-9) 유치부 버튼 → 유치부로 전환(초등부 0행) → 유치부 행 1개: 공과 이름(51과 유치 공과)·강사(김로운)·손유희(정행아)·찬양 제목(체조 1) · 내 이름이 없어 mine 아님',
          body.querySelectorAll('.ch-duty-tbl tbody tr').length === 1 && !!kr && kr.getAttribute('data-dept') === 'kinder' &&
          cellsOf(kr).join('|') === '2026-12-20(일)|51과 유치 공과|김로운||||정행아||||체조 1' && !kr.classList.contains('mine'), kr ? cellsOf(kr) : null);
        ok('1226-26 (9-11) 부서 필터(유치부) → 유치부 행 1개만', body.querySelectorAll('.ch-duty-tbl tbody tr').length === 1 && body.querySelector('.ch-duty-tbl tbody tr').getAttribute('data-dept') === 'kinder', body.querySelectorAll('.ch-duty-tbl tbody tr').length);
        Array.from(body.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('초등부') >= 0).click(); await tick(120);
        /* 이름 검색 */
        const qi = body.querySelector('.ch-duty-q'); qi.value = '손탁안'; qi.dispatchEvent(new w.Event('input')); await tick(80);
        const names = Array.from(body.querySelectorAll('.ch-duty-tbl tbody tr')).map((tr) => tr.getAttribute('data-sun') + '/' + tr.getAttribute('data-dept'));
        ok('1226-26 (9-12) 이름 검색(손탁안) → 손탁안이 담당인 초등부 행만(12-20·12-27·12-13 = 3행 · 이번 주부터 먼저)', names.join(',') === '2026-12-20/elem,2026-12-27/elem,2026-12-13/elem', names);
        qi.value = ''; qi.dispatchEvent(new w.Event('input')); await tick(80);
        /* 전체 표에서 내 기능만 보기 토글 */
        const mb = body.querySelector('.ch-duty-minebtn'); mb.click(); await tick(120);
        const mineRows = Array.from(body.querySelectorAll('.ch-duty-tbl tbody tr')).map((tr) => tr.getAttribute('data-sun') + '/' + tr.getAttribute('data-dept'));
        ok('1226-26 (9-13) 전체 표에서 👤 내 기능만 보기 토글 → 위하영이 담당인 행만(초등 12-20·12-27·12-13 = 3행) · 토글 버튼 primary·aria-pressed=true',
          mineRows.join(',') === '2026-12-20/elem,2026-12-27/elem,2026-12-13/elem' && body.querySelector('.ch-duty-minebtn').classList.contains('primary') && body.querySelector('.ch-duty-minebtn').getAttribute('aria-pressed') === 'true', mineRows);
        /* 내 기능 ↔ 전체 기능 즉시 전환 */
        Array.from(body.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('내 기능') >= 0).click(); await tick(120);
        ok('1226-26 (9-14) 전체 기능 → 내 기능 모아보기 버튼으로 즉시 전환(카드 목록 · 표 없음)', !!body.querySelector('.ch-duty-card') && !body.querySelector('.ch-duty-tbl'), null);
      }
      {
        /* 이름이 없는 사용자/배정 없는 교사: 빈 안내 */
        const uNo = { key: 'u_n', name: '김아무', role: 'teacher', dept: '초등부', perms: { teacher: 'view' } };
        const { body } = await mkD(uNo);
        ok('1226-26 (9-15) 배정된 기능이 없는 교사: 「김아무」 이름으로 등록된 담당 기능이 아직 없습니다 안내(카드 0)',
          body.querySelectorAll('.ch-duty-card').length === 0 && txt(body).indexOf('「김아무」 이름으로 등록된 담당 기능이 아직 없습니다') >= 0, txt(body).slice(0, 120));
      }
    }
  }


  /* --- 39) 1226-27: 교제록 삼성노트 스타일 리치 편집 + 행사 체크리스트 TOGETHER 동일 + 기능 모아보기 📋 팝업 --- */
  {
    const hub27 = read('hub-core.js'), tjs27 = read('teachers.js'), ejs27 = read('events.js'), wjs27 = read('weekly.js'), hcss27 = read('hub.css'), sw27 = read('sw.js'), html27 = read('index.html');

    /* 39-0) 버전 · 원칙 · 소스 구조 */
    ok('1226-27 (0-1) 캐시 버전 승계 1226-27 → 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-26 ?v= 없음',
      /var VERSION = "1226-31"/.test(sw27) && /\?v=1226-31/.test(html27) && !/\?v=1226-26/.test(html27) && (html27.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31'), null);
    ok('1226-27 (0-2) sw.js 자동 강제 새로고침 없음 · students.js·members.js 미변경(리치 헬퍼 호출 없음)',
      sw27.indexOf('location.reload') < 0 && sw27.indexOf('reload(') < 0 && read('students.js').indexOf('C.rich') < 0 && read('members.js').indexOf('C.rich') < 0 && read('students.js').indexOf('openDutyPopup') < 0 && read('members.js').indexOf('openDutyPopup') < 0, null);
    ok('1226-27 (0-3) hub-core.js: C.esc · C.rich(sanitize·toText·fromEditor·editorHtml·html·toolbarHtml·attach·isRich) · 화이트리스트 태그만(b·i·u·s·mark·span·div·p·br·ul·ol·li·hr) · 위험 태그 DROP · 허용 style 6종만',
      /C\.esc = function \(s\) \{/.test(hub27) && /C\.rich = \(function \(\) \{/.test(hub27) &&
      /var ALLOW_TAG = \{ b: 1, i: 1, u: 1, s: 1, mark: 1, span: 1, div: 1, p: 1, br: 1, ul: 1, ol: 1, li: 1, hr: 1 \};/.test(hub27) &&
      /var DROP_TAG = \{ script: 1, style: 1, iframe: 1[^}]*svg: 1[^}]*img: 1/.test(hub27) &&
      /k === 'color' \|\| k === 'background-color'/.test(hub27) && /k === 'font-size'/.test(hub27) && /k === 'font-weight'/.test(hub27) && /k === 'font-style'/.test(hub27) && /k === 'text-decoration'/.test(hub27) &&
      /R\.sanitize = function/.test(hub27) && /R\.toText = function/.test(hub27) && /R\.fromEditor = function/.test(hub27) && /R\.editorHtml = function/.test(hub27) && /R\.html = function/.test(hub27) &&
      /R\.toolbarHtml = function/.test(hub27) && /R\.attach = function/.test(hub27) && /R\.isRich = function/.test(hub27) &&
      hub27.indexOf("h += '<button type=\"button\" class=\"rt-btn\" data-rt=\"bold\"") >= 0 && hub27.indexOf("data-rt=\"check\"") >= 0 && hub27.indexOf("data-rt=\"hr\"") >= 0 && hub27.indexOf("data-rt=\"undo\"") >= 0 && hub27.indexOf("data-rt=\"redo\"") >= 0 &&
      hub27.indexOf("var EMOJIS = ['🙏', '📖', '❤️', '😊', '👏', '✨', '📌', '📅', '🔥', '🎵', '🎉', '☕', '🌿', '⛪', '👍'];") >= 0 &&
      hub27.indexOf("var COLORS = [") >= 0 && hub27.indexOf("var HILITES = [") >= 0 && (function () { var s = hub27.slice(hub27.indexOf('var COLORS = ['), hub27.indexOf('var SIZES = [')); return (s.match(/'#/g) || []).length === 11; })(), null);
    ok('1226-27 (0-4) hub-core.js C.rich: firebase 쓰기·fetch 없음 · C.guardClose 가 [contenteditable="true"] 도 작성 중 값으로 인식',
      (function () { var a = hub27.indexOf('C.rich = (function () {'), b = hub27.indexOf('C.adminMark = function', a); var seg = a >= 0 && b > a ? hub27.slice(a, b) : ''; return seg.length > 500 && seg.indexOf('C.FB') < 0 && seg.indexOf('fetch(') < 0 && /\breq\(/.test(seg) === false; })(),
      null);
    ok('1226-27 (0-4b) guardClose: input·select·textarea·[contenteditable="true"] 값을 스냅샷',
      /root\.querySelectorAll\('input, select, textarea, \[contenteditable="true"\]'\)/.test(hub27) && /getAttribute\('contenteditable'\) === 'true'/.test(hub27), null);
    ok('1226-27 (0-5) teachers.js: #chTfContent textarea → contenteditable 리치 편집기(rt-editor) · 바로 위 C.rich.toolbarHtml(\'chTfToolbar\') · C.rich.attach · 저장 필드 content 그대로',
      /bx\.insertAdjacentHTML\('beforeend', C\.rich\.toolbarHtml\('chTfToolbar'\)\)/.test(tjs27) &&
      /var bodyInp = el\('div', '', undefined, 'ch-input ch-tf-textarea rt-editor'\); bodyInp\.id = 'chTfContent';/.test(tjs27) &&
      /bodyInp\.setAttribute\('contenteditable', 'true'\)/.test(tjs27) && /bodyInp\.pendingMode/.test(tjs27) === false &&
      /C\.rich\.attach\(bodyInp, document\.getElementById\('chTfToolbar'\)\)/.test(tjs27) && /bodyInp\.innerHTML = C\.rich \? C\.rich\.editorHtml\(orig \? \(orig\.content \|\| ''\) : ''\)/.test(tjs27) &&
      tjs27.indexOf("var bodyInp = el('textarea', '', undefined, 'ch-input ch-tf-textarea')") < 0 && /cv = String\(bodyInp\.value \|\| ''\)\.trim\(\)/.test(tjs27), null);
    ok('1226-27 (0-6) teachers.js 공유·검색 호환: 공유 문구 C.rich.toText · 검색 hay C.rich.toText · 카드 본문 C.rich.html + 리치일 때만 rt-rich',
      /var content = String\(C\.rich \? C\.rich\.toText\(e\.content == null \? '' : e\.content\)/.test(tjs27) &&
      /var bodyTxt = C\.rich \? C\.rich\.toText\(e\.content \|\| ''\) : e\.content;/.test(tjs27) && /var hay = \[e\.title, bodyTxt,/.test(tjs27) &&
      /var richBody = !!\(C\.rich && C\.rich\.isRich\(rawBody\)\);/.test(tjs27) && /'ch-tf-body' \+ \(richBody \? ' rt-rich' : ''\)/.test(tjs27) && /bodyEl\.innerHTML = C\.rich \? C\.rich\.html\(rawBody\) : C\.esc\(rawBody\);/.test(tjs27), null);
    ok('1226-27 (0-7) hub.css: rt-toolbar(2줄·가로 스크롤·overflow hidden)·rt-row(overflow-x auto)·rt-btn·rt-swatch·rt-editor·rt-rich 목록/구분선 · .ch-tf-body.rt-rich white-space normal · ch-ev-chk-sum(접힘 요약) · .ch-ev-card.open .ch-ev-chk-sum display none',
      /\.rt-toolbar \{ display: flex; flex-direction: column;/.test(hcss27) && /\.rt-toolbar \{[^}]*overflow: hidden/.test(hcss27) && /\.rt-row \{[^}]*overflow-x: auto/.test(hcss27) &&
      /\.rt-btn \{/.test(hcss27) && /\.rt-swatch \{/.test(hcss27) && /\.rt-editor \{/.test(hcss27) && /\.rt-rich \{ white-space: normal;/.test(hcss27) &&
      /\.rt-editor ul, \.rt-rich ul \{/.test(hcss27) && /\.rt-editor hr, \.rt-rich hr \{/.test(hcss27) && /\.rt-editor:empty::before \{/.test(hcss27) && /\.ch-tf-body\.rt-rich \{ white-space: normal; \}/.test(hcss27) &&
      /\.ch-ev-chk-sum \{ display: block;/.test(hcss27) && /\.ch-ev-chk-sum-item\.done \{[^}]*line-through/.test(hcss27) && /\.ch-ev-card\.open \.ch-ev-chk-sum \{ display: none; \}/.test(hcss27) &&
      /\.ch-wk \.ch-wk-duties-btn \{/.test(hcss27) && /\.ch-modal-ov\.ch-duty-ov \{/.test(hcss27) && /\.ch-wrap\.ch-duty-pop \{/.test(hcss27), null);
    ok('1226-27 (0-8) events.js: 접힘=chkSummary(요약 글자만) · 펼침 상세(.ch-ev-detail)에 chkBox · 항목 글자 클릭=editRow · ch-ev-chk-lab 은 label 이 아니라 span(글자 클릭이 체크박스 토글로 번지지 않음)',
      /function chkSummary\(e\) \{/.test(ejs27) && /'✅ 준비 체크리스트 ' \+ done \+ '\/' \+ chk\.length/.test(ejs27) && /'ch-ev-chk-sum-item' \+ \(x\.d \? ' done' : ''\)/.test(ejs27) &&
      /var sumChk = chkSummary\(e\);\s*if \(sumChk\) sm\.appendChild\(sumChk\);/.test(ejs27) &&
      /if \(canEdit \|\| evChkList\(e\)\.length\) det\.appendChild\(chkBox\(id, e, canEdit\)\);/.test(ejs27) &&
      /sm\.appendChild\(chkBox\(id, e, canEdit\)\)/.test(ejs27) === false &&
      /var lab = el\('span', '', undefined, 'ch-ev-chk-lab'\);/.test(ejs27) && ejs27.indexOf("el('label', '', undefined, 'ch-ev-chk-lab')") < 0 &&
      /tx\.onclick = function \(ev\) \{ if \(ev && ev\.stopPropagation\) ev\.stopPropagation\(\); if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); editRow\(i\); \};/.test(ejs27), null);
    ok('1226-27 (0-9) weekly.js: 기능담당자 박스(wk-staffbox) 헤더(.ch-wk-h)에 📋 아이콘 버튼(aria-label·title="기능 모아보기") → C.openDutyPopup(팝업) · 화면 전환 없음',
      /var dutyBtn = el\('button', '', '📋', 'ch-btn sm ch-wk-duties-btn'\);/.test(wjs27) && /dutyBtn\.title = '기능 모아보기'; dutyBtn\.setAttribute\('aria-label', '기능 모아보기'\);/.test(wjs27) &&
      /dutyBtn\.onclick = function \(ev\) \{[^}]*C\.openDutyPopup\(C\.getUser \? C\.getUser\(\) : null, div\); \};/.test(wjs27) &&
      /b4\.querySelector\('\.ch-wk-h'\)\.appendChild\(dutyBtn\);/.test(wjs27) && wjs27.indexOf('goHubTab') < 0 && /C\.teachersView/.test(wjs27) === false, null);
    ok('1226-27/1226-28 (0-10) teachers.js: 기능 모아보기 공용 렌더(dutyRenderBody·dutyRows(weekData, currData)) · C.openDutyPopup(u, initDept) 은 .ch-modal-ov 모달 · MH 등록 · 읽기 전용(DB 쓰기 없음) · 1226-28 교사모임 모아보기 탭 제거',
      /function dutyRenderBody\(host, rows, mine, st, onPick\)/.test(tjs27) && /function dutyRows\(weekData, currData\)/.test(tjs27) &&
      /C\.openDutyPopup = function \(u, initDept\) \{/.test(tjs27) && /var ov = el\('div', '', undefined, 'ch-modal-ov ch-duty-ov'\);/.test(tjs27) && /if \(window\.MH\) window\.MH\.open\(ov, closeNow\);/.test(tjs27) &&
      /var POP_PATHS = \['church_week_elem', 'church_week_kinder', 'church_curriculum'\];/.test(tjs27) && /C\.fetchPath\(p, true\)/.test(tjs27) &&
      /dutyRenderBody\(host, dutyRows\(popWeek, popCurr\), mine, st, function \(d, sun\) \{ closeNow\(\); goSunday\(d, sun\); \}\);/.test(tjs27) &&
      !/\[\['fellow', '📖', '교제록'\], \['att', '✅', '출석체크'\], \['stat', '📊', '출석현황'\], \['roster', '👩‍🏫', '교사 현황'\], \['duty'/.test(tjs27) && !/function drawDuty\(/.test(tjs27) &&
      (function () { var a = tjs27.indexOf('C.openDutyPopup = function'), b = tjs27.indexOf('C.teachersView = function', a); var seg = tjs27.slice(a, b); return seg.length > 500 && !/\breq\(/.test(seg) && seg.indexOf('fetch(') < 0; })(), null);

    /* 39-1) sanitizer — 화이트리스트 방식 XSS 차단 + 허용 서식 보존 */
    {
      const w = makeDom({ db: baseDb() });
      const R = w.CH.rich;
      const cases = [
        ['<script>alert(1)</script>안녕', '안녕'],
        ['<img src=x onerror=alert(1)>굿', '굿'],
        ['<iframe src="https://evil.example"></iframe>ok', 'ok'],
        ['<svg onload="alert(1)"><circle r="1"/></svg>글', '글'],
        ['<object data="x"></object><embed src="y">본문', '본문'],
        ['<style>body{display:none}</style>스타일', '스타일'],
        ['<a href="javascript:alert(1)" onclick="x()">링크</a>', '링크'],
        ['<b onclick="alert(1)">굵게</b>', '<b>굵게</b>'],
        ['<span style="color: rgb(220, 38, 38); background-image: url(javascript:alert(1)); position: fixed" onmouseover="x">글</span>', '<span style="color: rgb(220, 38, 38)">글</span>'],
        ['<div style="font-size: 999px; color: expression(alert(1))">큰글</div>', '<div>큰글</div>'],
        ['<strong>굵</strong><em>기</em><strike>취</strike><del>삭</del>', '<b>굵</b><i>기</i><s>취</s><s>삭</s>'],
        ['<font color="#ff0000" size="7">빨강</font>', '<span style="color: #ff0000; font-size: 48px">빨강</span>'],
        ['<div><span style="background-color: rgb(254, 240, 138); font-weight: bold; font-style: italic; text-decoration-line: underline;">형광</span></div>', '<div><span style="background-color: rgb(254, 240, 138); font-weight: bold; font-style: italic; text-decoration: underline">형광</span></div>'],
        ['<ul><li>하나</li></ul><ol><li>첫째</li></ol><hr>', '<ul><li>하나</li></ul><ol><li>첫째</li></ol><hr>'],
        ['<p>문단</p><br>', '<p>문단</p><br>'],
        ['<b><u><s><mark>서식</mark></s></u></b>', '<b><u><s><mark>서식</mark></s></u></b>'],
        ['<span style="font-size: 0.85em">작게</span><span style="font-size: 1.25em">크게</span>', '<span style="font-size: 0.85em">작게</span><span style="font-size: 1.25em">크게</span>']
      ];
      let bad27 = null;
      for (const [inp, exp] of cases) { const got = R.sanitize(inp); if (got !== exp) { bad27 = { inp, exp, got }; break; } }
      ok('1226-27 (1-1) C.rich.sanitize: script·img·iframe·svg·object·embed·style·a·on*·javascript: url·위험 style 은 버리고 허용 태그/서식은 그대로(17종)',
        !bad27, bad27);
      const s1 = R.sanitize('<script>alert(1)</script><b>ok</b><img src=x onerror=alert(1)>');
      ok('1226-27 (1-2) sanitize 결과에 script·img·onerror·javascript: 문자열이 남지 않는다 · R.html 도 같은 규칙(평문은 이스케이프)',
        s1 === '<b>ok</b>' && R.html('<b>ok</b><script>x</script>') === '<b>ok</b>' && R.html('a < b & c') === 'a &lt; b &amp; c' && R.sanitize('평문 & <') === '평문 &amp; &lt;', s1);
    }

    /* 39-2) toText — 공유·검색용 깔끔한 평문 */
    {
      const w = makeDom({ db: baseDb() });
      const R = w.CH.rich;
      const T = [
        ['<b>굵게</b> <mark>형광</mark>', '굵게 형광'],
        ['<div>첫째</div><div>둘째</div>', '첫째\n둘째'],
        ['<ul><li>사과</li><li>배</li></ul>', '• 사과\n• 배'],
        ['<ol><li>하나</li><li>둘</li></ol>', '1. 하나\n2. 둘'],
        ['<div>위</div><hr><div>아래</div>', '위\n────────\n아래'],
        ['<div>☐ 기도제목</div><div>☑ 준비물</div>', '☐ 기도제목\n☑ 준비물'],
        ['<b>a</b><br>b', 'a\nb'],
        ['<p>문단1</p><p>문단2</p>', '문단1\n문단2'],
        ['평문 그대로\n둘째 줄', '평문 그대로\n둘째 줄']
      ];
      let badT = null;
      for (const [inp, exp] of T) { const got = R.toText(inp); if (got !== exp) { badT = { inp, exp, got }; break; } }
      ok('1226-27 (2-1) C.rich.toText: 굵게·형광 등 태그를 벗기고 ☐/☑ 유지 · 글머리 "• " · 번호 "1. " · 구분선 "────────" · 평문은 그대로',
        !badT && R.toText('☐ 기도제목\n☑ 준비물') === '☐ 기도제목\n☑ 준비물' && R.isRich('<b>x</b>') === true && R.isRich('평문 < 그대로') === false, badT);
    }

    /* 39-3) fromEditor · editorHtml — 평문 호환(태그 0) · 서식 저장 · 엔티티 안전 */
    {
      const w = makeDom({ db: baseDb() });
      const R = w.CH.rich;
      const ed = w.document.createElement('div');
      ed.innerHTML = '나눔 & 기도 < 그대로';
      const p1 = R.fromEditor(ed);
      const eh = R.editorHtml('첫줄\n둘째줄 "따옴표" & <');
      ed.innerHTML = eh;
      const p2 = R.fromEditor(ed);
      ed.innerHTML = '<b>은혜</b> <span style="background-color: #fef08a" onclick="x">형광</span><script>alert(1)</script>';
      const p3 = R.fromEditor(ed);
      ed.innerHTML = '<div><br></div>';
      const p4 = R.fromEditor(ed);
      ok('1226-27 (3-1) fromEditor: 서식 0이면 평문 그대로(태그 0 · & < " 엔티티 안 깨짐) · editorHtml 는 줄바꿈을 <br>로',
        p1 === '나눔 & 기도 < 그대로' && eh === '첫줄<br>둘째줄 &quot;따옴표&quot; &amp; &lt;' && p2 === '첫줄\n둘째줄 "따옴표" & <', { p1, eh, p2 });
      ok('1226-27 (3-2) fromEditor: 서식이 있으면 sanitize 된 HTML 저장 · script/onclick 은 빠진다 · 빈 문단은 빈 문자열',
        p3.indexOf('<b>은혜</b>') >= 0 && p3.indexOf('background-color: #fef08a') >= 0 && p3.indexOf('script') < 0 && p3.indexOf('onclick') < 0 && p4 === '', { p3, p4 });
    }

    /* 39-4) 툴바로 서식 적용(jsdom: execCommand 없음 → wrapSel/insertText 경로) + 체크박스 토글 */
    {
      const w = makeDom({ db: baseDb() });
      const R = w.CH.rich;
      const ed = w.document.createElement('div'); ed.setAttribute('contenteditable', 'true'); w.document.body.appendChild(ed);
      const tw = w.document.createElement('div'); tw.innerHTML = R.toolbarHtml('tbtest'); w.document.body.appendChild(tw.firstChild);
      const tb = w.document.getElementById('tbtest');
      R.attach(ed, tb);
      ed.innerHTML = '은혜 나눔 기도제목';
      function selectSub(sub) {
        const walk = w.document.createTreeWalker(ed, 4 /* TEXT_NODE */, null, false);
        let n; while ((n = walk.nextNode())) { const i = n.nodeValue.indexOf(sub); if (i >= 0) { const r = w.document.createRange(); r.setStart(n, i); r.setEnd(n, i + sub.length); const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(r); return true; } }
        return false;
      }
      const click = (sel2) => { const b = tb.querySelector(sel2); if (b) b.click(); };
      selectSub('은혜'); click('[data-rt="bold"]');
      selectSub('나눔'); click('[data-rt="color"][data-val="#2563eb"]');
      selectSub('기도제목'); click('[data-rt="hilite"][data-val="#fef08a"]');
      selectSub('은혜'); click('[data-rt="size"][data-val="large"]');
      const sel = w.getSelection(); const r = w.document.createRange(); r.selectNodeContents(ed); r.collapse(false); sel.removeAllRanges(); sel.addRange(r);
      click('[data-rt="check"]');
      click('[data-rt="emoji"][data-val="🙏"]');
      click('[data-rt="hr"]');
      const html = R.fromEditor(ed);
      ok('1226-27 (4-1) 툴바 버튼으로 굵게(B)·글자색(파랑)·형광펜(노랑)·크기(크게) 적용 + 체크박스 ☐·이모티콘 🙏·구분선 <hr> 삽입 → 저장 HTML 에 서식 포함',
        html.indexOf('<b>') >= 0 && html.indexOf('color: #2563eb') >= 0 && html.indexOf('background-color: #fef08a') >= 0 && html.indexOf('font-size: 1.25em') >= 0 &&
        html.indexOf('☐ ') >= 0 && html.indexOf('🙏') >= 0 && /<hr\s*\/?>/.test(html), html);
      ok('1226-27 (4-2) 툴바 구성: 버튼 38개(B·I·U + 글자색 6 + 형광 5 + 크기 3 + 실행취소·다시실행 + 목록 2 + 체크 + 구분선 + 이모티콘 15) · mousedown preventDefault(선택 유지)',
        tb.querySelectorAll('button[data-rt]').length === 38 && tb.querySelectorAll('[data-rt="color"]').length === 6 && tb.querySelectorAll('[data-rt="hilite"]').length === 5 && tb.querySelectorAll('[data-rt="size"]').length === 3 && tb.querySelectorAll('[data-rt="emoji"]').length === 15 &&
        ['🙏', '📖', '❤️', '😊', '👏', '✨', '📌', '📅', '🔥', '🎵', '🎉', '☕', '🌿', '⛪', '👍'].every((em) => tb.querySelector('[data-rt="emoji"][data-val="' + em + '"]')) &&
        /toolbar\.addEventListener\('mousedown', function \(ev\) \{[\s\S]*?ev\.preventDefault\(\);/.test(read('hub-core.js')), tb.querySelectorAll('button[data-rt]').length);
      const ed2 = w.document.createElement('div'); ed2.textContent = '☐ 준비물'; const v0 = R.fromEditor(ed2);
      R.attach(ed2, null);
      const toggled = R._toggleCheckNode(ed2, ed2.firstChild, 0);
      ok('1226-27 (4-3) 체크박스 클릭 토글: ☐ ↔ ☑ (편집기 글자 노드) · 평문 ☐ 유지',
        v0 === '☐ 준비물' && toggled === true && ed2.textContent === '☑ 준비물' && R._toggleCheckNode(ed2, ed2.firstChild, 0) === true && ed2.textContent === '☐ 준비물', ed2.textContent);
    }

    /* 39-5) 교제록 폼 전체 흐름: 작성 → 서식 저장 → 카드 표시 → 공유 평문 → 검색 · 평문 호환 · XSS · 보기 전용 */
    const D27 = baseDb();
    D27.church_teachers = clone(TEACHERS); D27.church_classes = clone(CLASSES);
    D27.church_teacher_att = {}; D27.church_teacher_absn = {}; D27.church_teacher_off = {};
    D27.church_teacher_fellowship = {
      f1: { dept: 'elem', meetingType: 'wed', date: '2026-12-16', title: '초등 교제', attendees: ['te3', 'te7'], content: '초등 나눔 본문\n둘째 줄', author: '위하영', authorKey: 'u_t3', createdAt: 111 },
      f2: { dept: 'kinder', meetingType: 'sun', date: '2026-12-20', title: '리치 교제', attendees: ['tk2'], content: '<div><b>은혜</b> <span style="background-color: #fef08a">형광펜</span> 기도</div><hr><ul><li>감사</li></ul>', author: '최성영', authorKey: 'u_owner', createdAt: 222 },
      f3: { dept: 'elem', meetingType: 'sun', date: '2026-12-20', title: 'XSS 교제', attendees: ['te3'], content: '<b>굵게</b><img src=x onerror="window.__xss=1"><script>window.__xss=2</script>끝', author: '위하영', authorKey: 'u_t3', createdAt: 333 }
    };
    D27.church_week_elem = {
      '2026-12-14': { topic: '이번 주 공과', hymn: '찬율곡', staff: [{ role: '공과', name: '위하영' }, { role: '찬율', name: '정행아' }] },
      '2026-12-21': { topic: '다음 공과', staff: [{ role: '찬율', name: '위하영' }, { role: '찬양', name: '손탁안' }] }
    };
    D27.church_week_kinder = { '2026-12-14': { topic: '유치 공과', staff: [{ role: '공과', name: '김로운' }] } };
    D27.church_curriculum = {};
    const uEdit27 = { key: 'u_t3', name: '위하영', role: 'teacher', tid: 'te3', dept: '초등부', perms: { elem: 'edit', teacher: 'edit' } };
    const uView27 = { key: 'u_v', name: '손탁안', role: 'teacher', tid: 'te7', dept: '초등부', perms: { elem: 'view', teacher: 'view' } };
    const mk27 = async (u, db) => {
      const w = makeDom({ db: db || clone(D27) });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.teachersView(body, clone(u), 'elem'); await tick(260);
      const eb = Array.from(body.querySelectorAll('.ch-tf-div .ch-btn'))[1]; if (eb) eb.click();   /* 초등부 교제록 서브탭 */
      await tick(80);
      return { w, body };
    };
    {
      const { w, body } = await mk27(uEdit27);
      /* XSS 데이터가 카드 펼침에서 그대로 안전한지 먼저 확인 */
      const c3 = body.querySelector('.ch-tf-card[data-fid="f3"]');
      c3.querySelector('.ch-tf-sum').click(); await tick(20);
      const c3body = c3.querySelector('.ch-tf-body');
      ok('1226-27 (5-1) DB 에 심어진 <img onerror>·<script> 가 카드 본문에 그대로 나오지 않는다(rt-rich 로 표시되지만 img·script·onerror 0 · window.__xss 없음)',
        !!c3body && c3body.classList.contains('rt-rich') && c3body.querySelector('b') && !c3body.querySelector('img') && !c3body.querySelector('script') && c3body.innerHTML.indexOf('onerror') < 0 && w.__xss === undefined && txt(c3body).indexOf('굵게') >= 0 && txt(c3body).indexOf('끝') >= 0, c3body ? c3body.innerHTML : null);

      /* + 새 기록 → 툴바 보임 → 서식 넣고 저장 */
      body.querySelector('#chTfNew').click(); await tick(40);
      const ov = w.document.querySelector('.ch-tf-ov');
      const tb = ov.querySelector('#chTfToolbar');
      const ed = ov.querySelector('#chTfContent');
      ok('1226-27 (5-2) 교제록 작성 폼: 본문 #chTfContent 는 contenteditable="true" DIV · 바로 위 #chTfToolbar.rt-toolbar(2줄) · textarea 0',
        !!ov && !!ed && ed.tagName === 'DIV' && ed.getAttribute('contenteditable') === 'true' && !!tb && tb.classList.contains('rt-toolbar') && tb.querySelectorAll('.rt-row').length === 2 && ov.querySelectorAll('textarea').length === 0, ed ? ed.tagName : null);
      ed.innerHTML = '은혜 나눔 기도제목';
      function selSub(sub) {
        const walk = w.document.createTreeWalker(ed, 4, null, false); let n;
        while ((n = walk.nextNode())) { const i = n.nodeValue.indexOf(sub); if (i >= 0) { const r = w.document.createRange(); r.setStart(n, i); r.setEnd(n, i + sub.length); const s2 = w.getSelection(); s2.removeAllRanges(); s2.addRange(r); return true; } }
        return false;
      }
      selSub('은혜'); tb.querySelector('[data-rt="bold"]').click();
      selSub('나눔'); tb.querySelector('[data-rt="color"][data-val="#2563eb"]').click();
      selSub('기도제목'); tb.querySelector('[data-rt="hilite"][data-val="#fef08a"]').click();
      const s3 = w.getSelection(); const r3 = w.document.createRange(); r3.selectNodeContents(ed); r3.collapse(false); s3.removeAllRanges(); s3.addRange(r3);
      tb.querySelector('[data-rt="check"]').click();
      tb.querySelector('[data-rt="emoji"][data-val="🙏"]').click();
      ov.querySelector('#chTfTitle').value = '리치 시험';
      ov.querySelectorAll('.ch-tf-chip')[0].click(); await tick(20);
      ov.querySelector('#chTfSave').click(); await tick(220);
      const newId = Object.keys(w.__db.church_teacher_fellowship).find((k) => ['f1', 'f2', 'f3'].indexOf(k) < 0);
      const rec = newId ? w.__db.church_teacher_fellowship[newId] : null;
      ok('1226-27 (5-3) 저장 → 같은 스키마(church_teacher_fellowship/<id>.content)에 sanitize 된 리치 HTML · <b>·색·형광·☐·🙏 포함 · script/img 0',
        !!rec && rec.title === '리치 시험' && rec.dept === 'elem' && rec.content.indexOf('<b') >= 0 && rec.content.indexOf('color: #2563eb') >= 0 && rec.content.indexOf('background-color: #fef08a') >= 0 && rec.content.indexOf('☐') >= 0 && rec.content.indexOf('🙏') >= 0 && rec.content.indexOf('<script') < 0 && rec.content.indexOf('<img') < 0 && !!rec.author && !!rec.createdAt, rec ? rec.content.slice(0, 140) : null);
      const card = body.querySelector('.ch-tf-card[data-fid="' + newId + '"]');
      card.querySelector('.ch-tf-sum').click(); await tick(20);
      const cb = card.querySelector('.ch-tf-body');
      ok('1226-27 (5-4) 저장 후 카드 펼침: .ch-tf-body.rt-rich 로 굵게·글자색·형광펜·크기 서식이 그대로 보인다(sanitize 통과 · 내부 style 은 허용 6종만)',
        !!cb && cb.classList.contains('rt-rich') && !!cb.querySelector('b') && !!cb.querySelector('span[style*="color"]') && !!cb.querySelector('span[style*="background-color"]') && txt(cb).indexOf('은혜') >= 0 && txt(cb).indexOf('☐') >= 0 && txt(cb).indexOf('🙏') >= 0, cb ? cb.innerHTML.slice(0, 200) : null);

      /* 공유 문구: 태그 0 평문 */
      const shb = card.querySelector('.ch-tf-foot .ch-tf-share');
      shb.click(); await tick(40);
      const sov = w.document.querySelector('.ch-share-ov');
      const stxt = sov ? sov.querySelector('.ch-share-text').value : '';
      ok('1226-27 (5-5) 🔗 공유 문구에 HTML 태그·style 문자열이 없다 — C.rich.toText 로 깔끔한 평문(☐ 유지 · 🙏 유지) · 본문 글자 포함',
        !!sov && stxt.indexOf('<') < 0 && stxt.indexOf('background-color') < 0 && stxt.indexOf('color:') < 0 && stxt.indexOf('💬 ') >= 0 && stxt.indexOf('은혜') >= 0 && stxt.indexOf('기도제목') >= 0 && stxt.indexOf('☐') >= 0 && stxt.indexOf('🙏') >= 0, stxt.slice(0, 200));
      sov.querySelector('#chShareClose').click(); await tick(20);

      /* 검색: 리치 HTML 저장본도 본문 글자로 걸린다 */
      const si = body.querySelector('.ch-tf-search'); si.value = '기도제목'; si.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      const found = Array.from(body.querySelectorAll('.ch-tf-card')).map((c) => c.getAttribute('data-fid'));
      ok('1226-27 (5-6) 검색은 HTML 태그가 아니라 본문 글자로: "기도제목" → 리치 시험 카드 1개만',
        found.length === 1 && found[0] === newId, found);
      si.value = '<b'; si.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
      ok('1226-27 (5-7) 검색어 "<b" 는 저장된 HTML 태그에 걸리지 않는다(태그가 아닌 본문 글자만 검색)',
        body.querySelectorAll('.ch-tf-card').length === 0, body.querySelectorAll('.ch-tf-card').length);
      si.value = ''; si.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);

      /* 기존 평문 교제록: 수정 폼에 평문 그대로 · 그대로 저장하면 여전히 평문(태그 0) */
      const c1 = body.querySelector('.ch-tf-card[data-fid="f1"]');
      c1.querySelector('.ch-tf-sum').click(); await tick(20);
      const c1b = c1.querySelector('.ch-tf-body');
      const plainCardOk = !!c1b && !c1b.classList.contains('rt-rich') && c1b.textContent === '초등 나눔 본문\n둘째 줄';
      btn(c1, '수정').click(); await tick(50);
      const ov2 = w.document.querySelector('.ch-tf-ov');
      const ed2 = ov2.querySelector('#chTfContent');
      const openPlainOk = !!ed2 && ed2.innerHTML === '초등 나눔 본문<br>둘째 줄' && ed2.value === '초등 나눔 본문\n둘째 줄';
      ov2.querySelector('#chTfSave').click(); await tick(220);
      const f1a = w.__db.church_teacher_fellowship.f1;
      ok('1226-27 (5-8) 기존 평문 교제록 호환: 카드 본문은 pre-wrap 평문 그대로 · 수정 폼에 줄바꿈(<br>)로 채워지고 · 그대로 저장하면 content 는 여전히 태그 0 평문',
        plainCardOk && openPlainOk && f1a.content === '초등 나눔 본문\n둘째 줄' && !!f1a.updatedAt && f1a.author === '위하영', { plainCardOk, openPlainOk, content: f1a.content });

      /* 서식 있는 기존(f2 kinder)은 수정 폼에 리치 HTML 로 열린다 */
      Array.from(body.querySelectorAll('.ch-tf-div .ch-btn'))[0].click(); await tick(80);
      const c2 = body.querySelector('.ch-tf-card[data-fid="f2"]');
      c2.querySelector('.ch-tf-sum').click(); await tick(20);
      const c2b = c2.querySelector('.ch-tf-body');
      ok('1226-27 (5-9) 리치로 저장된 기존 교제록(유치부 f2): 카드 본문이 .rt-rich 로 <b>·형광펜·구분선·글머리 목록 표시',
        !!c2b && c2b.classList.contains('rt-rich') && !!c2b.querySelector('b') && !!c2b.querySelector('span[style*="background-color"]') && !!c2b.querySelector('hr') && !!c2b.querySelector('ul li') && txt(c2b.querySelector('ul li')) === '감사' && txt(c2b).indexOf('형광펜') >= 0, c2b ? c2b.innerHTML : null);
      btn(c2, '수정').click(); await tick(50);
      const ed3 = w.document.querySelector('.ch-tf-ov #chTfContent');
      ok('1226-27 (5-10) 수정 폼도 리치 HTML 로 열린다(C.rich.editorHtml: <b>·span style 유지 · script 없음)',
        !!ed3 && ed3.innerHTML.indexOf('<b>은혜</b>') >= 0 && ed3.innerHTML.indexOf('background-color: #fef08a') >= 0 && ed3.querySelectorAll('script').length === 0, ed3 ? ed3.innerHTML.slice(0, 120) : null);
      w.document.querySelector('.ch-tf-ov #chTfSave').click(); await tick(220);
    }
    {
      /* 보기 전용: 편집기·툴바 없음 · 리치 본문은 표시되지만 편집 불가 */
      const { w, body } = await mk27(uView27);
      ok('1226-27 (5-11) 보기 전용: + 새 기록 없음 · 카드 펼침에 수정/삭제 없음 · 툴바(#chTfToolbar)·편집기·contenteditable 0',
        !body.querySelector('#chTfNew') && body.querySelectorAll('#chTfToolbar').length === 0 && body.querySelectorAll('[contenteditable="true"]').length === 0 && body.querySelectorAll('.ch-tf-card .ch-tf-body').length >= 0, null);
      Array.from(body.querySelectorAll('.ch-tf-div .ch-btn'))[0].click(); await tick(80);
      const c2v = body.querySelector('.ch-tf-card[data-fid="f2"]');
      if (c2v) c2v.querySelector('.ch-tf-sum').click(); await tick(20);
      ok('1226-27 (5-12) 보기 전용도 리치 본문(.rt-rich)은 그대로 표시',
        !!c2v && !!body.querySelector('.ch-tf-card[data-fid="f2"] .ch-tf-body.rt-rich b'), null);
    }

    /* 39-6) 행사 카드 체크리스트 — 접힘 요약 / 펼침 작성(TOGETHER 동일) */
    {
      const EV27 = {
        e1: { title: '연말 수련회', tagId: 'elem', start: '2026-12-25', end: '2026-12-27', divs: { elem: 1 }, place: '순천교회', owner: '최성영', note: '메모', updatedAt: 1,
          checklist: [{ t: '버스 예약', d: false }, { t: '간식 준비', d: true }] },
        e4: { title: '빈 일정', tagId: 'elem', start: '2026-12-26', divs: { elem: 1 } }
      };
      const db = baseDb(); db.church_events = clone(EV27); db.church_evatt = {}; db.church_event_tags = null;
      const w = makeDom({ db });
      w.eval(read('events.js'));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const owner27 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', kinder: 'edit', event: 'edit' } };
      w.CH.eventsView(body, owner27, 'elem'); await tick(200);
      const c1 = body.querySelector('.ch-ev-card[data-event-id="e1"]');
      const sum = c1.querySelector('.ch-ev-sum .ch-ev-chk-sum');
      ok('1226-27 (6-1) 접힌 카드: ✅ 준비 체크리스트 1/2 + ☐ 버스 예약 / ☑ 간식 준비 글자만 · 요약 안에 input·button·진행 막대 없음 · 상세 hidden',
        !!sum && txt(sum.querySelector('.ch-ev-chk-sum-head')) === '✅ 준비 체크리스트 1/2' && sum.querySelectorAll('input,button,select,textarea').length === 0 && !sum.querySelector('.ch-ev-chk-fill') &&
        txt(sum.querySelectorAll('.ch-ev-chk-sum-item')[0]) === '☐ 버스 예약' && txt(sum.querySelectorAll('.ch-ev-chk-sum-item')[1]) === '☑ 간식 준비' && c1.querySelector('.ch-ev-detail').hidden === true, sum ? txt(sum) : null);
      const c4 = body.querySelector('.ch-ev-card[data-event-id="e4"]');
      ok('1226-27 (6-2) 체크리스트가 없는 일정(e4)은 접힌 카드에 체크리스트 영역 자체가 없다',
        !c4.querySelector('.ch-ev-chk-sum') && !c4.querySelector('.ch-ev-sum .ch-ev-chk'), null);
      c1.querySelector('.ch-ev-sum').click(); await tick(30);
      const c1o = body.querySelector('.ch-ev-card[data-event-id="e1"]');
      ok('1226-27 (6-3) 펼친 카드: 상세 안에 ✅ 제목·진행 막대·체크박스 목록 + "준비 항목 추가" 입력칸(.ch-ev-chk-addinp)과 ＋ 추가 버튼(.ch-ev-chk-addbtn)이 보인다',
        c1o.classList.contains('open') && c1o.querySelector('.ch-ev-detail').hidden === false && !!c1o.querySelector('.ch-ev-detail .ch-ev-chk-fill') && !!c1o.querySelector('.ch-ev-detail .ch-ev-chk-addinp') && !!c1o.querySelector('.ch-ev-detail .ch-ev-chk-addbtn') && c1o.querySelectorAll('.ch-ev-detail .ch-ev-chk-box').length === 2, null);
      const ai = c1o.querySelector('.ch-ev-detail .ch-ev-chk-addinp'); ai.value = '방 배정'; ai.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick(120);
      ok('1226-27 (6-4) 펼친 카드에서 새 항목 추가 → checklist 3개(완료 1/3) · 카드 펼침 유지 · PUT 은 checklist 만',
        w.__db.church_events.e1.checklist.length === 3 && w.__db.church_events.e1.checklist[2].t === '방 배정' && txt(body.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-detail .ch-ev-chk-count')) === '1/3' && body.querySelector('.ch-ev-card[data-event-id="e1"]').classList.contains('open') && w.__calls.some((c) => c.m === 'PUT' && c.p === 'church_events/e1/checklist'), w.__db.church_events.e1.checklist);
      const tx = body.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-detail .ch-ev-chk-row[data-idx="2"] .ch-ev-chk-text');
      tx.click(); await tick(30);
      const einp = body.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-chk-row[data-idx="2"] .ch-ev-chk-inp');
      ok('1226-27 (6-5) 펼친 카드에서 항목 글자를 클릭 → 바로 인라인 수정 입력칸(현재 값 "방 배정") · 체크박스는 그대로',
        !!einp && einp.value === '방 배정' && body.querySelectorAll('.ch-ev-detail .ch-ev-chk-row.editing').length === 1 && body.querySelectorAll('.ch-ev-detail .ch-ev-chk-box').length === 2, einp ? einp.value : null);
      einp.value = '방 배정 (확정)'; einp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick(120);
      ok('1226-27 (6-6) 인라인 수정 저장(Enter) → checklist[2].t 교체 · 필터',
        w.__db.church_events.e1.checklist[2].t === '방 배정 (확정)' && !body.querySelector('.ch-ev-chk-inp'), w.__db.church_events.e1.checklist);
      body.querySelector('.ch-ev-card[data-event-id="e1"] .ch-ev-detail .ch-ev-chk-row[data-idx="2"] .ch-ev-chk-del').click(); await tick(120);
      ok('1226-27 (6-7) 펼친 카드의 ✕ 삭제 → 그 항목만 빠짐',
        w.__db.church_events.e1.checklist.length === 2 && w.__db.church_events.e1.checklist[0].t === '버스 예약', w.__db.church_events.e1.checklist);
      /* 보기 전용: 펼치면 체크박스 disabled · 입력칸/삭제/수정 없음 */
      const wv = makeDom({ db: clone(db) });
      wv.eval(read('events.js'));
      const bv = wv.document.createElement('div'); wv.document.body.appendChild(bv);
      const ro27 = { key: 'u_v', name: '보기교사', role: 'teacher', dept: '초등부', perms: { event: 'view' } };
      wv.CH.eventsView(bv, ro27, 'elem'); await tick(200);
      const cv = bv.querySelector('.ch-ev-card[data-event-id="e1"]');
      cv.querySelector('.ch-ev-sum').click(); await tick(30);
      const cand = bv.querySelector('.ch-ev-card[data-event-id="e1"]');
      ok('1226-27 (6-8) 보기 전용: 접힘 요약은 보이고 · 펼치면 체크박스 disabled · 추가 입력칸/＋/✕/✎ 없음',
        !!cv.querySelector('.ch-ev-chk-sum') && cand.querySelectorAll('.ch-ev-chk-box').length === 2 && Array.from(cand.querySelectorAll('.ch-ev-chk-box')).every((b) => b.disabled) && !cand.querySelector('.ch-ev-chk-addinp') && !cand.querySelector('.ch-ev-chk-addbtn') && !cand.querySelector('.ch-ev-chk-del') && !cand.querySelector('.ch-ev-chk-edit'), null);
    }

    /* 39-7) 기능 모아보기 📋 팝업 — 모달 · 내 기능/전체 기능 · 필터 · 닫기 · 항목 클릭 이동 · DB 쓰기 0 */
    {
      const w = makeDom({ db: clone(D27) });
      const writes0 = w.__calls.filter((c) => c.m !== 'GET').length;
      w.CH.openDutyPopup(clone(uEdit27)); await tick(260);
      const ov = w.document.querySelector('.ch-duty-ov');
      const pop = ov && ov.querySelector('.ch-duty-pop');
      const cards = pop ? Array.from(pop.querySelectorAll('.ch-duty-card')) : [];
      ok('1226-27 (7-1) openDutyPopup: .ch-modal-ov(.ch-duty-ov) 팝업이 바로 열리고 제목 "📋 기능 모아보기" · 닫기 ✕ · 내 기능/전체 기능 토글 2버튼 · 기본은 내 기능',
        !!ov && ov.classList.contains('ch-modal-ov') && !!pop && txt(pop.querySelector('.ch-duty-pop-t')) === '📋 기능 모아보기' && !!pop.querySelector('.ch-duty-pop-x') &&
        pop.querySelectorAll('.ch-tchr-dutymode .ch-btn').length === 2 && txt(pop.querySelector('.ch-tchr-dutymode .ch-btn.primary')).indexOf('내 기능 모아보기') >= 0, pop ? txt(pop.querySelector('.ch-duty-pop-t')) : null);
      ok('1226-27 (7-2) 내 기능: 위하영 이름이 배정된 기능만 카드로(2026-12-20(일) 공과 · 2026-12-27(일) 찬율) · 다른 이름(정행아·손탁안·김로운) 기능은 없다 · DB 쓰기 0',
        cards.length === 2 && cards.some((c) => c.getAttribute('data-sun') === '2026-12-20' && c.getAttribute('data-role') === '공과' && c.getAttribute('data-dept') === 'elem') &&
        cards.some((c) => c.getAttribute('data-sun') === '2026-12-27' && c.getAttribute('data-role') === '찬율') && !cards.some((c) => txt(c).indexOf('손탁안') >= 0 || txt(c).indexOf('정행아') >= 0 || txt(c).indexOf('김로운') >= 0) &&
        w.__calls.filter((c) => c.m !== 'GET').length === writes0, cards.map((c) => c.getAttribute('data-sun') + '/' + c.getAttribute('data-role')));
      Array.from(pop.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('전체') >= 0).click(); await tick(60);
      const tbl = pop.querySelector('.ch-duty-tbl');
      const heads = tbl ? Array.from(tbl.querySelectorAll('thead th')).map(txt) : [];
      ok('1226-27/1226-28 (7-3) 전체 기능: 표(1226-30 부서 하나만 고르므로 「부서」 열 숨김: 날짜·공과 이름·강사·담당 항목·찬양 제목) · 부서 버튼 유치부/초등부 2개 · 기본은 소속 부서(초등부) 2행 · 검색칸 · 내 기능만 보기 토글',
        !!tbl && heads.join('|') === '날짜|공과 이름|강사|찬율|찬양|반주|손유희|암송|분반활동|사진담당|찬양 제목' && Array.from(pop.querySelectorAll('.ch-duty-dept .ch-btn')).map(txt).join('|') === '🐥 유치부|🎒 초등부' && !!pop.querySelector('.ch-duty-q') && !!pop.querySelector('.ch-duty-minebtn') && tbl.querySelectorAll('tbody tr').length === 2 && Array.from(tbl.querySelectorAll('tbody tr')).every((r) => r.getAttribute('data-dept') === 'elem') && !!tbl.querySelector('.ch-duty-tbl tbody tr.mine[data-dept="elem"]'), heads);
      Array.from(pop.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('유치부') >= 0).click(); await tick(50);
      ok('1226-27/1226-28 (7-3b) 부서 필터 유치부 → 유치부 1행(김로운)만', pop.querySelectorAll('.ch-duty-tbl tbody tr').length === 1 && pop.querySelector('.ch-duty-tbl tbody tr').getAttribute('data-dept') === 'kinder', pop.querySelectorAll('.ch-duty-tbl tbody tr').length);
      Array.from(pop.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('초등부') >= 0).click(); await tick(50);
      ok('1226-27/1226-28 (7-3c) 부서 필터 초등부 → 초등부 2행(유치부 0)', pop.querySelectorAll('.ch-duty-tbl tbody tr').length === 2 && Array.from(pop.querySelectorAll('.ch-duty-tbl tbody tr')).every((r) => r.getAttribute('data-dept') === 'elem'), pop.querySelectorAll('.ch-duty-tbl tbody tr').length);
      const qi = pop.querySelector('.ch-duty-q'); qi.value = '손탁안'; qi.dispatchEvent(new w.Event('input')); await tick(50);
      ok('1226-27 (7-4) 팝업 전체 기능 검색(손탁안) → 그 이름이 담당인 행만(1행)',
        pop.querySelectorAll('.ch-duty-tbl tbody tr').length === 1 && pop.querySelector('.ch-duty-tbl tbody tr').getAttribute('data-sun') === '2026-12-27', pop.querySelectorAll('.ch-duty-tbl tbody tr').length);
      qi.value = ''; qi.dispatchEvent(new w.Event('input')); await tick(40);
      Array.from(pop.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('내 기능') >= 0).click(); await tick(60);
      const card0 = pop.querySelector('.ch-duty-card[data-sun="2026-12-20"]');
      card0.click(); await tick(40);
      const ap = JSON.parse(w.sessionStorage.getItem('church_deeplink_applied') || 'null');
      ok('1226-27 (7-5) 팝업에서 내 기능 카드 클릭 → 그 주일 날짜로 이동 안내(deeplink applied sunday·elem·2026-12-20) + 팝업 닫힘',
        !!ap && ap.tab === 'sunday' && ap.div === 'elem' && ap.date === '2026-12-20' && !w.document.querySelector('.ch-duty-ov') && w.sessionStorage.getItem('church_hub_tab') === 'sunday', ap);
      /* 다시 열어 ✕ 닫기 */
      w.CH.openDutyPopup(clone(uEdit27)); await tick(220);
      const ov2 = w.document.querySelector('.ch-duty-ov');
      ov2.querySelector('.ch-duty-pop-x').click(); await tick(40);
      ok('1226-27 (7-6) 팝업 ✕ 닫기 → 오버레이 제거 · MH 해제 · 팝업 열기·닫기·필터 동안 DB 쓰기 0',
        !w.document.querySelector('.ch-duty-ov') && w.__calls.filter((c) => c.m !== 'GET').length === writes0, w.__calls.filter((c) => c.m !== 'GET').length);
    }
  }


  /* --- 40) 1226-28: 7일 날짜 잠금(교사·학생 출석·달란트) + Enter 아래칸 + 자동완성 완전일치 숨김 + 기능 모아보기 --- */
  {
    const hc28 = read('hub-core.js'), hcss28 = read('hub.css'), wjs28 = read('weekly.js'), gjs28 = read('grid.js'), acjs28 = read('autocomplete.js'), tjs28 = read('teachers.js'), sjs28 = read('students.js'), sw28 = read('sw.js'), html28 = read('index.html');
    ok('1226-28 (0-1) 캐시 버전 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-27 ?v= 없음',
      /var VERSION = "1226-31"/.test(sw28) && /\?v=1226-31/.test(html28) && !/\?v=1226-27/.test(html28) && (html28.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31'), null);
    ok('1226-28 (0-2) sw.js 자동 강제 새로고침 없음 · members.js 미변경 · DB 스키마/경로 변경 없음(새 경로 0)',
      sw28.indexOf('location.reload') < 0 && sw28.indexOf('reload(') < 0 && read('members.js').indexOf('1226-28') < 0 && read('members.js').indexOf('dateLockState') < 0 && /\n\s*C\.dateLockState = function/.test(hc28), null);
    ok('1226-28 (0-3) hub-core.js 공통 헬퍼 C.dateLockState(ymd, today, unlockedSet, days) · C.dateDiffDays · C.DATE_LOCK_FREE_DAYS = 0 (1226-29 당일만 열림)',
      /C\.DATE_LOCK_FREE_DAYS = 0;/.test(hc28) && /C\.dateDiffDays = function \(ymd, today\)/.test(hc28) && /C\.dateLockState = function \(ymd, today, unlockedSet, days\)/.test(hc28) && /if \(gap < 0\) return 'future';/.test(hc28) && /if \(gap > free && !un\) return 'past';/.test(hc28), null);
    ok('1226-28 (0-4) teachers.js: ATT_FREE_DAYS = 0 (1226-29) · attLockState 가 공통 C.dateLockState 사용',
      /var ATT_FREE_DAYS = 0;/.test(tjs28) && /C\.dateLockState\(key, fmt\(new Date\(\)\), attUnlocked, ATT_FREE_DAYS\)/.test(tjs28), null);
    ok('1226-28 (0-5) students.js: STU_FREE_DAYS = 0 (1226-29) · attLockState·talLockState(따로 기억) · setAtt/setTal/daySaveStatus/saveDayReason 잠금 가드',
      /var STU_FREE_DAYS = 0;/.test(sjs28) && /var attUnlocked = \{\}, talUnlocked = \{\};/.test(sjs28) && /function attLockState\(k\) \{ return C\.dateLockState\(k, fmt\(new Date\(\)\), attUnlocked, STU_FREE_DAYS\); \}/.test(sjs28) && /function talLockState\(k\) \{ return C\.dateLockState\(k, fmt\(new Date\(\)\), talUnlocked, STU_FREE_DAYS\); \}/.test(sjs28) &&
      /function setAtt\(id, on\) \{\n\s*if \(!editPerm\(id\)\) return;.*\n\s*if \(attLockState\(wk\)\) return;/.test(sjs28) && /function setTal\(id, k, v\) \{\n\s*if \(talLockState\(wk\)\) return;/.test(sjs28) && /function daySaveStatus\(st\) \{[\s\S]{0,160}if \(attLockState\(dayDate\)\) return;/.test(sjs28) && /function saveDayReason\(val\) \{[\s\S]{0,160}if \(attLockState\(dayDate\)\) return false;/.test(sjs28), null);
    ok('1226-28 (0-6) 0일 규칙 · 보기 전용은 잠금 풀기 버튼 미노출(권한 우회 금지) · 잠금 풀기는 메모리만(attUnlocked/talUnlocked — 저장 안 함)',
      /if \(lkState === 'past' && editIds\.length\) \{[\s\S]{0,260}sul\.id = 'chStuAttUnlock'/.test(sjs28) && /if \(lkState === 'past' && canTal\) \{[\s\S]{0,260}tul\.id = 'chStuTalUnlock'/.test(sjs28) &&
      !/cacheSet\([^)]*Unlocked/.test(sjs28) && !/localStorage[^\n]*Unlocked/.test(sjs28), null);

    /* 40-1) C.dateLockState 경계: 미래·오늘·어제·잠금 풀기·days 인자·_pm 접미사 */
    {
      const w = makeDom({ db: baseDb() });
      const L = w.CH.dateLockState, D = '2026-12-30';
      ok('1226-28 (1-1) C.dateLockState 경계(1226-29 0일): 내일 future · 오늘 열림 · 어제 past · 먼 지난 날 past',
        L('2026-12-31', D) === 'future' && L('2026-12-30', D) === '' && L('2026-12-29', D) === 'past' && L('2026-12-23', D) === 'past', [L('2026-12-31', D), L('2026-12-30', D), L('2026-12-29', D), L('2026-12-23', D)]);
      ok('1226-28 (1-2) unlockedSet[그 날짜] = true 면 그 날짜만 열림 · 다른 날짜는 그대로 잠김 · _pm 키도 같은 날짜로 계산',
        L('2026-12-29', D, { '2026-12-29': true }) === '' && L('2026-12-28', D, { '2026-12-29': true }) === 'past' && L('2026-12-20_pm', D, { '2026-12-20_pm': true }) === '' && L('2026-12-31_pm', D) === 'future', null);
      ok('1226-28 (1-3) days 인자(10일)·형식 오류는 잠금 없음 · C.dateDiffDays 계산',
        L('2026-12-20', D, null, 10) === '' && L('2026-12-19', D, null, 10) === 'past' && L('2026-12-29', D) === 'past' && L('', D) === '' && L('abc', D) === '' && w.CH.dateDiffDays('2026-12-23', D) === 7 && w.CH.dateDiffDays('2026-12-31', D) === -1, null);
    }

    /* 40-2) 학생 출석체크 7일 잠금 — 2026-12-30(수) 기준: 기본 주일 2027-01-03(미래) · 12-27(3일 전) 열림 · 12-20(10일 전) 잠김 */
    {
      const DB = () => {
        const d = baseDb();
        d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
        d.church_att_elem = {}; d.church_tal_elem = {}; d.church_absn_elem = {}; d.church_off_elem = {};
        return d;
      };
      const owner28 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', student: 'edit' } };
      const w = makeDom({ db: DB(), now: '2026-12-30T12:00:00+09:00' });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner28), 'elem'); await tick(220);
      const rowBtns = () => Array.from(body.querySelectorAll('.ch-att-acts .ch-btn'));
      const attLock = () => body.querySelector('.ch-stu-lock');
      ok('1226-28 (2-1) 학생 출석 미래 날짜(기본 주일 2027-01-03): 🔒 잠김 안내 · 전체 출석·초기화 비활성 · 잠금 풀기 버튼 없음',
        !!attLock() && attLock().classList.contains('future') && txt(attLock()).indexOf('아직 오지 않은 날짜라 학생 출석을 체크할 수 없습니다') >= 0 && rowBtns().length > 0 && rowBtns().every((b) => b.disabled) && !body.querySelector('#chStuAttUnlock'), attLock() ? txt(attLock()) : null);
      const before = w.__calls.filter((c) => c.m !== 'GET').length;
      const r1 = body.querySelector('[data-sid="s1"]');
      if (r1) r1.click(); await tick(80);
      ok('1226-28 (2-2) 미래 날짜 잠김 중에는 학생 줄을 눌러도 저장 0', w.__calls.filter((c) => c.m !== 'GET').length === before && !w.__db.church_att_elem['2027-01-03'], w.__db.church_att_elem);
      body.querySelector('.ch-drow-prev').click(); await tick(120);   /* 2026-12-27 · 3일 전 → 1226-29 에선 하루 지난 날: 잠김 */
      ok('1226-28 (2-3) 하루 지난 날(2026-12-27 · 3일 전): 🔒 잠김 · 버튼 비활성 · 🔒 잠금 풀기 버튼(#chStuAttUnlock)',
        !!attLock() && attLock().classList.contains('past') && txt(attLock()).indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && rowBtns().length > 0 && rowBtns().every((b) => b.disabled) && !!body.querySelector('#chStuAttUnlock'), attLock() ? txt(attLock()) : null);
      body.querySelector('#chStuAttUnlock').click(); await tick(120);
      body.querySelector('[data-sid="s1"]').click(); await tick(120);
      ok('1226-28 (2-4) 잠금을 푼 날 학생 줄 클릭 → church_att_elem/2026-12-27 저장 (+ 달란트 출석 연동)', !!(w.__db.church_att_elem['2026-12-27'] || {}).s1 && !!(w.__db.church_tal_elem['2026-12-27'] || {}).s1, { att: w.__db.church_att_elem['2026-12-27'], tal: w.__db.church_tal_elem['2026-12-27'] });
      body.querySelector('.ch-drow-prev').click(); await tick(120);   /* 2026-12-20 · 10일 전 → 잠김 */
      ok('1226-28 (2-5) 하루 지난 날(2026-12-20 · 10일 전): 🔒 잠김 · 버튼 비활성 · 🔒 잠금 풀기 버튼(#chStuAttUnlock)',
        !!attLock() && attLock().classList.contains('past') && txt(attLock()).indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && rowBtns().some((b) => b.disabled) && !!body.querySelector('#chStuAttUnlock') && txt(body.querySelector('#chStuAttUnlock')).indexOf('🔒 잠금 풀기') >= 0, attLock() ? txt(attLock()) : null);
      const before2 = w.__calls.filter((c) => c.m !== 'GET').length;
      body.querySelector('[data-sid="s1"]').click(); await tick(80);
      ok('1226-28 (2-6) 잠긴 지난 날은 줄을 눌러도 저장 0', w.__calls.filter((c) => c.m !== 'GET').length === before2 && !w.__db.church_att_elem['2026-12-20'], w.__db.church_att_elem['2026-12-20']);
      body.querySelector('#chStuAttUnlock').click(); await tick(120);
      ok('1226-28 (2-7) 🔒 잠금 풀기 → 🔓 안내·다시 잠그기(.ch-stu-att-relock) · 버튼 활성',
        !!attLock() && attLock().classList.contains('open') && !!body.querySelector('.ch-stu-att-relock') && rowBtns().every((b) => !b.disabled), attLock() ? attLock().className : null);
      body.querySelector('[data-sid="s1"]').click(); await tick(120);
      ok('1226-28 (2-8) 잠금을 푼 뒤에는 수정 저장 → church_att_elem/2026-12-20.s1', !!(w.__db.church_att_elem['2026-12-20'] || {}).s1, w.__db.church_att_elem['2026-12-20']);
      body.querySelector('.ch-stu-att-relock').click(); await tick(100);
      ok('1226-28 (2-9) 🔒 다시 잠그기 → 다시 잠김(버튼 비활성)', !!attLock() && attLock().classList.contains('past') && rowBtns().every((b) => b.disabled), attLock() ? attLock().className : null);
      /* 화면을 나갔다 다시 들어오면 잠금 풀림은 유지되지 않음 */
      body.querySelector('#chStuAttUnlock').click(); await tick(80);
      const body2 = w.document.createElement('div'); w.document.body.appendChild(body2);
      w.CH.studentsView(body2, clone(owner28), 'elem'); await tick(220);
      body2.querySelector('.ch-drow-prev').click(); await tick(80); body2.querySelector('.ch-drow-prev').click(); await tick(80);
      ok('1226-28 (2-10) 화면을 나갔다 다시 들어오면 잠금 풀림은 유지되지 않음(기본 잠김)',
        !!body2.querySelector('.ch-stu-lock.past') && !body2.querySelector('.ch-stu-lock.open'), body2.querySelector('.ch-stu-lock') ? body2.querySelector('.ch-stu-lock').className : null);

      /* 보기 전용 계정: 잠금 풀기 버튼 미노출 */
      const wv = makeDom({ db: DB(), now: '2026-12-30T12:00:00+09:00' });
      const bv = wv.document.createElement('div'); wv.document.body.appendChild(bv);
      wv.CH.studentsView(bv, { key: 'u_v', name: '보기교사', role: 'teacher', dept: '초등부', perms: { elem: 'view', student: 'view' } }, 'elem'); await tick(220);
      bv.querySelector('.ch-drow-prev').click(); await tick(80); bv.querySelector('.ch-drow-prev').click(); await tick(80);
      ok('1226-28 (2-11) 보기 전용 계정은 지난 날 잠김 안내만 · 잠금 풀기 버튼 없음(권한 우회 금지)',
        !!bv.querySelector('.ch-stu-lock.past') && !bv.querySelector('#chStuAttUnlock') && !bv.querySelector('#chStuTalUnlock'), bv.querySelector('.ch-stu-lock') ? txt(bv.querySelector('.ch-stu-lock')) : null);

      /* 개인 달력 날짜 팝업(두 번째 레이어)도 같은 7일 잠금 */
      const wd = makeDom({ db: DB(), now: '2026-12-30T12:00:00+09:00' });
      const bd = wd.document.createElement('div'); wd.document.body.appendChild(bd);
      wd.CH.studentsView(bd, clone(owner28), 'elem'); await tick(220);
      const calBtn = Array.from(bd.querySelectorAll('[data-sid="s1"] button')).find((b) => txt(b) === '📅');
      if (calBtn) { calBtn.click(); await tick(120); }
      const Dd = wd.document;
      const calOv = () => Array.from(Dd.body.children).find((e) => e.style.position === 'fixed' && e.style.zIndex === '100001');
      const cellPast = calOv() && calOv().querySelector('.ch-stu-cal-cell[data-date="2026-12-20"]');
      if (cellPast) { cellPast.click(); await tick(80); }
      const dlb = Dd.querySelector('.ch-studay-lock');
      ok('1226-28 (2-12) 개인 달력 날짜 팝업: 10일 전(2026-12-20)은 🔒 잠김 · 상태 버튼 없음 · 🔒 잠금 풀기(#stuDayUnlock)',
        !!dlb && dlb.classList.contains('past') && !Dd.getElementById('stuDaySt_present') && !!Dd.getElementById('stuDayUnlock'), dlb ? txt(dlb) : null);
      if (Dd.getElementById('stuDayUnlock')) { Dd.getElementById('stuDayUnlock').click(); await tick(120); }
      ok('1226-28 (2-13) 달력 팝업에서 🔒 잠금 풀기 → 상태 버튼 등장 · 🔓 안내·다시 잠그기',
        !!Dd.getElementById('stuDaySt_present') && !!Dd.querySelector('.ch-studay-lock.open') && !!Dd.querySelector('.ch-studay-relock'), null);
      if (Dd.getElementById('stuDaySt_present')) { Dd.getElementById('stuDaySt_present').click(); await tick(120); }
      ok('1226-28 (2-14) 잠금을 푼 달력 팝업에서 출석 저장 → church_att_elem/2026-12-20.s1', !!(wd.__db.church_att_elem['2026-12-20'] || {}).s1, wd.__db.church_att_elem['2026-12-20']);
      /* 달력은 2026년만 보이므로 ▶ 로 2027년으로 옮긴 뒤 미래 주일(2027-01-03)을 연다 */
      const yrNx = calOv() && Array.from(calOv().querySelectorAll('button')).find((b) => txt(b) === '▶');
      if (yrNx) { yrNx.click(); await tick(80); }
      const cellFuture = calOv() && calOv().querySelector('.ch-stu-cal-cell[data-date="2027-01-03"]');
      if (cellFuture) { cellFuture.click(); await tick(80); }
      ok('1226-28 (2-15) 달력 팝업의 미래 날짜(2027-01-03)도 🔒 잠김 안내만 · 잠금 풀기 없음',
        !!Dd.querySelector('.ch-studay-lock.future') && !Dd.getElementById('stuDayUnlock') && !Dd.getElementById('stuDaySt_present'), null);
    }

    /* 40-3) 달란트 지급 7일 잠금 (학생 출석과 따로 기억) */
    {
      const DB = () => {
        const d = baseDb();
        d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
        d.church_att_elem = {}; d.church_tal_elem = {}; d.church_absn_elem = {}; d.church_off_elem = {}; d.church_talset_elem = null;
        return d;
      };
      const owner28 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', student: 'edit' } };
      const w = makeDom({ db: DB(), now: '2026-12-30T12:00:00+09:00' });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner28), 'elem'); await tick(220);
      stuTab(body, '달란트 지급').click(); await tick(180);
      const talLock = () => body.querySelector('.ch-stu-tal-lock');
      const talBtns = () => Array.from(body.querySelectorAll('tr[data-sid="s1"] button.aw'));
      ok('1226-28 (3-1) 달란트 미래 날짜(2027-01-03): 🔒 잠김 안내 · 지급 버튼 전부 비활성 · 잠금 풀기 버튼 없음',
        !!talLock() && talLock().classList.contains('future') && txt(talLock()).indexOf('아직 오지 않은 날짜라 달란트를 지급할 수 없습니다') >= 0 && talBtns().length > 0 && talBtns().every((b) => b.disabled) && !body.querySelector('#chStuTalUnlock'), talLock() ? txt(talLock()) : null);
      const before = w.__calls.filter((c) => c.m !== 'GET').length;
      if (talBtns()[0]) talBtns()[0].click(); await tick(80);
      ok('1226-28 (3-2) 미래 날짜 잠김 중에는 지급 버튼을 눌러도 저장 0', w.__calls.filter((c) => c.m !== 'GET').length === before && !w.__db.church_tal_elem['2027-01-03'], w.__db.church_tal_elem);
      body.querySelector('.ch-drow-prev').click(); await tick(140);   /* 2026-12-27 · 3일 전 → 1226-29 하루 지난 날: 잠김 */
      ok('1226-28 (3-3) 하루 지난 날(2026-12-27): 🔒 잠김 · 지급 버튼 비활성 · 🔒 잠금 풀기(#chStuTalUnlock)',
        !!talLock() && talLock().classList.contains('past') && txt(talLock()).indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && talBtns().length > 0 && talBtns().every((b) => b.disabled) && !!body.querySelector('#chStuTalUnlock'), talLock() ? txt(talLock()) : null);
      body.querySelector('#chStuTalUnlock').click(); await tick(120);
      if (talBtns()[1]) { talBtns()[1].click(); await tick(120); }
      ok('1226-28 (3-4) 잠금을 푼 날 지급 버튼 클릭 → church_tal_elem/2026-12-27 저장', !!w.__db.church_tal_elem['2026-12-27'] && Object.keys(w.__db.church_tal_elem['2026-12-27'].s1 || {}).length > 0, w.__db.church_tal_elem['2026-12-27']);
      body.querySelector('.ch-drow-prev').click(); await tick(140);   /* 2026-12-20 · 10일 전 → 잠김 */
      ok('1226-28 (3-5) 하루 지난 날(2026-12-20): 🔒 잠김 · 지급 버튼 비활성 · 🔒 잠금 풀기(#chStuTalUnlock)',
        !!talLock() && talLock().classList.contains('past') && txt(talLock()).indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && talBtns().some((b) => b.disabled) && !!body.querySelector('#chStuTalUnlock'), talLock() ? txt(talLock()) : null);
      const before2 = w.__calls.filter((c) => c.m !== 'GET').length;
      if (talBtns()[0]) talBtns()[0].click(); await tick(80);
      ok('1226-28 (3-6) 잠긴 지난 날 지급 버튼 클릭해도 저장 0', w.__calls.filter((c) => c.m !== 'GET').length === before2 && !w.__db.church_tal_elem['2026-12-20'], w.__db.church_tal_elem['2026-12-20']);
      body.querySelector('#chStuTalUnlock').click(); await tick(120);
      ok('1226-28 (3-7) 🔒 잠금 풀기 → 🔓 안내·다시 잠그기(.ch-stu-tal-relock) · 지급 버튼 활성',
        !!talLock() && talLock().classList.contains('open') && !!body.querySelector('.ch-stu-tal-relock') && talBtns().every((b) => !b.disabled), talLock() ? talLock().className : null);
      if (talBtns()[1]) { talBtns()[1].click(); await tick(120); }
      ok('1226-28 (3-8) 잠금을 푼 뒤에는 지급 저장 → church_tal_elem/2026-12-20', Object.keys(w.__db.church_tal_elem['2026-12-20'] || {}).length > 0, w.__db.church_tal_elem['2026-12-20']);
      body.querySelector('.ch-stu-tal-relock').click(); await tick(100);
      ok('1226-28 (3-9) 🔒 다시 잠그기 → 다시 잠김(버튼 비활성)', !!talLock() && talLock().classList.contains('past') && talBtns().every((b) => b.disabled), null);
      /* 출석 탭에서 잠금을 풀어도 달란트는 따로(잠김 유지) */
      stuTab(body, '출석체크').click(); await tick(120);
      body.querySelector('#chStuAttUnlock').click(); await tick(100);
      stuTab(body, '달란트 지급').click(); await tick(120);
      ok('1226-28 (3-10) 출석 잠금 풀기는 달란트 잠금에 영향을 주지 않는다(따로 기억)', !!talLock() && talLock().classList.contains('past') && !body.querySelector('#chStuTalUnlock').disabled, null);
    }

    /* 40-4) 중고등부 출석체크도 같은 7일 잠금 */
    {
      const d = baseDb();
      d.church_stu_youth = { ys1: { name: '중학생', grade: '중1' } };
      d.church_att_youth = {}; d.church_tal_youth = {}; d.church_absn_youth = {}; d.church_off_youth = {};
      const w = makeDom({ db: d, now: '2026-12-30T12:00:00+09:00' });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const uy = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', mid: 'edit', student: 'edit' } };
      w.CH.studentsView(body, clone(uy), 'youth'); await tick(220);
      ok('1226-28 (4-1) 중고등부 출석체크도 미래 주일(2027-01-03) 🔒 잠김 ·잠금 풀기 없음', !!body.querySelector('.ch-stu-lock.future') && !body.querySelector('#chStuAttUnlock'), null);
      body.querySelector('.ch-drow-prev').click(); await tick(120);
      ok('1226-28 (4-2) 중고등부 하루 지난 주일(2026-12-27)은 🔒 잠김 + 잠금 풀기 → 풀고 클릭하면 church_att_youth/2026-12-27 저장', !!body.querySelector('.ch-stu-lock.past') && !!body.querySelector('#chStuAttUnlock'), null);
      body.querySelector('#chStuAttUnlock').click(); await tick(100);
      body.querySelector('[data-sid="ys1"]').click(); await tick(120);
      ok('1226-28 (4-2b) 중고등부 잠금을 푼 뒤 클릭 → church_att_youth/2026-12-27 저장', !!(w.__db.church_att_youth['2026-12-27'] || {}).ys1, w.__db.church_att_youth);
      body.querySelector('.ch-drow-prev').click(); await tick(120);
      ok('1226-28 (4-3) 중고등부 10일 전 주일(2026-12-20)은 🔒 잠김 + 잠금 풀기 버튼', !!body.querySelector('.ch-stu-lock.past') && !!body.querySelector('#chStuAttUnlock'), null);
    }

    /* 40-5) 자동완성: 입력값이 후보와 완전히 일치하면 목록을 즉시 닫는다(전 화면 공용 — 주일 담당자 이름·공과·찬율·성경노래) */
    {
      const AC = () => {
        const d = baseDb();
        d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
        d.church_week_elem = {}; d.church_week_kinder = {}; d.church_curriculum = {};
        return d;
      };
      const w = makeDom({ db: AC() });
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
      w.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w.CH.weeklyView(body, owner, 'elem'); await tick(260);
      btn(body, '수정하기').click(); await tick(160);
      const acList = () => w.document.querySelector('.ch-ac-list');
      const staffBox = () => Array.from(body.querySelectorAll('.ch-wk')).find((b) => /기능 담당자/.test(txt(b.querySelector('.ch-wk-t'))));
      const nameInp = staffBox().querySelectorAll('input')[1];
      nameInp.value = '위하'; nameInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      ok('1226-28 (5-1) 담당자 이름 부분 입력(위하) → 자동완성 목록 표시(위하영 포함)', !!acList() && Array.from(acList().querySelectorAll('.ch-ac-item')).some((b) => txt(b).indexOf('위하영') >= 0), acList() ? Array.from(acList().querySelectorAll('.ch-ac-item')).map(txt) : null);
      nameInp.value = '위하영'; nameInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      ok('1226-28 (5-2) 담당자 이름 완전 일치(위하영) → 자동완성 목록 즉시 숨김', !acList(), acList() ? acList().textContent : null);
      nameInp.value = '위하영 '; nameInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      ok('1226-28 (5-3) 완전 일치 + 끝 공백(trim 기준)도 숨김', !acList(), null);
      nameInp.value = '위하'; nameInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      ok('1226-28 (5-4) 다시 일부만 치면 목록이 다시 표시', !!acList() && acList().querySelectorAll('.ch-ac-item').length > 0, null);
      nameInp.value = ''; nameInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(30);
      ok('1226-28 (5-5) 지우면 목록 없음', !acList(), null);
      const curform = body.querySelector('.ch-curform');
      const trH = curform.querySelector('tbody tr');
      const hymnInp = trH.children[9].firstChild;
      hymnInp.value = '130'; hymnInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      const open1 = !!acList() && Array.from(acList().querySelectorAll('.ch-ac-item')).some((b) => txt(b).indexOf('130장') >= 0);
      hymnInp.value = '130장 아름다운 사랑을 나눠요'; hymnInp.dispatchEvent(new w.Event('input', { bubbles: true })); await tick(40);
      ok('1226-28 (5-6) 공과표 찬율 칸도 완전 일치(130장 아름다운 사랑을 나눠요) → 숨김 · 부분(130)은 표시', open1 && !acList(), null);
      /* 공용 헬퍼 C.ac.attach 를 쓰는 모든 입력칸에 같은 규칙 — showList 안 exactHit */
      ok('1226-28 (5-7) autocomplete.js showList: 완전 일치(exactHit) 검사 후 closeList · 전 화면 공용',
        /function exactHit\(items, input\)/.test(acjs28) && /if \(!items\.length \|\| exactHit\(items, input\)\) \{ closeList\(\); return; \}/.test(acjs28) && /v === q \|\| \(lb && lb === q\)/.test(acjs28), null);
    }

    /* 40-6) 공과·담당자표 Enter → 아래 칸 이동 (그리드 같은 열 · 담당자 줄 같은 자리 · 단일 칸은 다음 입력칸 · IME 조합 중 무시) */
    {
      const d = baseDb();
      d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
      d.church_week_elem = { '2026-12-28': { staff: [{ role: '공과', name: '최성영' }], sunday: '2027-01-03', updatedAt: 1 } };
      d.church_week_kinder = {}; d.church_curriculum = {};
      const w = makeDom({ db: d });
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' };
      w.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w.CH.weeklyView(body, owner, 'elem'); await tick(260);
      btn(body, '수정하기').click(); await tick(160);
      const curform = body.querySelector('.ch-curform');
      const trs = Array.from(curform.querySelectorAll('tbody tr'));
      const in0 = trs[0].children[3].firstChild, in1 = trs[1].children[3].firstChild;
      in0.focus();
      in0.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await tick(30);
      ok('1226-28 (6-1) 공과표 그리드에서 Enter → 같은 열(공과 담당)의 바로 아래 행 입력칸으로 포커스 이동 + 전체 선택',
        w.document.activeElement === in1 && (in1.selectionStart === 0 && in1.selectionEnd === in1.value.length), { act: w.document.activeElement === in1, v: in1.value });
      const inC0 = trs[0].children[4].firstChild;
      inC0.focus();
      inC0.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true }));
      await tick(20);
      ok('1226-28 (6-2) 한글 IME 조합 중 Enter(keyCode 229)는 칸 이동을 하지 않는다',
        w.document.activeElement === inC0, w.document.activeElement === inC0);
      ok('1226-28 (6-3) 소스: grid.js Enter 아래 칸 이동에 isComposing || keyCode 229 가드 · weekly.js 도 같은 가드',
        /if \(e\.isComposing \|\| e\.keyCode === 229\) return;/.test(gjs28) && /if \(e\.key !== 'Enter' \|\| e\.isComposing \|\| e\.keyCode === 229\) return;/.test(wjs28), null);
      /* 담당자 줄: 이름 칸 Enter → 아래 줄 이름 칸 */
      const srows = Array.from(body.querySelectorAll('.ch-wk-staffrow'));
      ok('1226-28 (6-4) 기능 담당자 줄(.ch-wk-staffrow) 6줄(역할·이름)', srows.length >= 2 && srows[0].querySelectorAll('input').length === 2, srows.length);
      const n0 = srows[0].querySelectorAll('input')[1], n1 = srows[1].querySelectorAll('input')[1];
      n0.focus();
      n0.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await tick(20);
      ok('1226-28 (6-5) 담당자 이름 칸에서 Enter → 아래 줄의 같은 자리(이름) 입력칸으로 이동', w.document.activeElement === n1, w.document.activeElement === n1);
      /* 공과 주제 칸 Enter → 다음 입력칸(찬율) */
      const topicInp = body.querySelector('input[placeholder*="공과 제목"]');
      const hymnInp = body.querySelector('input[placeholder*="찬율 번호"]');
      topicInp.focus();
      topicInp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await tick(20);
      ok('1226-28 (6-6) 공과 주제 칸 Enter → 다음 입력칸(찬율)으로 이동', w.document.activeElement === hymnInp, w.document.activeElement === hymnInp);
      /* 자동완성 Enter 규칙: enterDown 입력칸은 방향키로 고른 경우만 Enter 로 선택 */
      ok('1226-28 (6-7) weekly.js 자동완성 입력칸에 __chAc.enterDown = true · autocomplete.js 는 enterDown && !nav 이면 Enter 를 통과시킨다',
        /if \(inp\.__chAc\) inp\.__chAc\.enterDown = true;/.test(wjs28) && /cur\.input && cur\.input\.__chAc && cur\.input\.__chAc\.enterDown && !cur\.nav/.test(acjs28) && /cur\.nav = true;/.test(acjs28), null);
    }

    /* 40-7) 기능 모아보기: 주일 담당자표 기입·저장 → 📋 팝업에 바로 반영 · 이름 매칭 보강 · 날짜 열 고정 · 공과표 날짜 열만 고정 */
    {
      const d = baseDb();
      d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
      d.church_week_elem = { '2026-12-28': { staff: [{ role: '공과', name: '위하영' }], sunday: '2027-01-03', updatedAt: 1 } };
      d.church_week_kinder = {}; d.church_curriculum = {};
      const w = makeDom({ db: d, now: '2026-12-30T12:00:00+09:00' });   /* 이번 주 = 2026-12-28(월)~2027-01-03(주일) */
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const owner = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit', sunday: 'edit', teacher: 'edit' }, dept: '유초등부' };
      w.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w.CH.weeklyView(body, owner, 'elem'); await tick(260);
      /* 먼저 팝업을 열어 캐시·FETCHED_AT 를 채운 뒤 닫는다(반영 안 됨 회귀 재현) */
      body.querySelector('.ch-wk-duties-btn').click(); await tick(220);
      ok('1226-28 (7-1) 팝업 열기(편집 전): 내 기능 없음 — 최성영 이름으로 등록된 담당 기능이 아직 없습니다',
        !!w.document.querySelector('.ch-duty-ov') && txt(w.document.querySelector('.ch-duty-ov')).indexOf('최성영') >= 0 && !w.document.querySelector('.ch-duty-card'), w.document.querySelector('.ch-duty-ov') ? txt(w.document.querySelector('.ch-duty-ov')).slice(0, 100) : null);
      w.document.querySelector('.ch-duty-pop-x').click(); await tick(40);
      /* 주일 화면에서 담당자 기입·저장 */
      btn(body, '수정하기').click(); await tick(150);
      const staffBox = Array.from(body.querySelectorAll('.ch-wk')).find((b) => /기능 담당자/.test(txt(b.querySelector('.ch-wk-t'))));
      const ins = staffBox.querySelectorAll('.ch-wk-staffrow');
      /* 비어 있는 역할 줄 하나에 이름 최성영 */
      let edited = false;
      for (let i = 0; i < ins.length; i++) {
        const role = ins[i].querySelectorAll('input')[0], nm = ins[i].querySelectorAll('input')[1];
        if (!nm.value.trim()) { if (!role.value.trim()) { role.value = '찬율'; role.dispatchEvent(new w.Event('input', { bubbles: true })); } nm.value = '최성영'; nm.dispatchEvent(new w.Event('input', { bubbles: true })); edited = true; break; }
      }
      ok('1226-28 (7-2) 주일 편집 화면에서 빈 담당자 줄에 역할·이름(찬율·최성영) 기입', edited, null);
      btn(body, '수정완료').click(); await tick(400);
      const mk = Object.keys(w.__db.church_week_elem).find((k) => (w.__db.church_week_elem[k].staff || []).some((s) => s.name === '최성영' && s.role === '찬율'));
      ok('1226-28 (7-3) 저장 → church_week_elem/<월요일>/staff 에 { role: 찬율, name: 최성영 } 저장', !!mk, w.__db.church_week_elem['2026-12-28']);
      /* 같은 세션에서 바로 팝업 다시 열기 — 방금 저장한 담당자가 내 기능에 반영 */
      body.querySelector('.ch-wk-duties-btn').click(); await tick(300);
      const ov = w.document.querySelector('.ch-duty-ov');
      const cards = ov ? Array.from(ov.querySelectorAll('.ch-duty-card')) : [];
      ok('1226-28 (7-4) 저장 직후 📋 팝업 내 기능 모아보기 → 방금 기입한 「찬율」 카드가 바로 보인다(캐시·2.5초 단축에 가려지지 않음)',
        cards.length >= 1 && cards.some((c) => c.getAttribute('data-role') === '찬율' && c.getAttribute('data-dept') === 'elem'), cards.map((c) => c.getAttribute('data-role') + '@' + c.getAttribute('data-sun')));
      /* 전체 기능 표에도 반영 · 부서 필터는 유치부/초등부 2개 · 기본 초등부 */
      Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('전체') >= 0).click(); await tick(80);
      ok('1226-28 (7-5) 팝업 전체 기능 표에도 방금 기입한 담당(최성영·찬율)이 바로 보인다 · 부서 필터는 유치부/초등부 2개(전체 없음) · 기본 = 보고 있는 부서(초등부)',
        Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).map(txt).join('|') === '🐥 유치부|🎒 초등부' && txt(ov.querySelector('.ch-duty-tbl')).indexOf('최성영') >= 0, Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).map(txt));
      Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('내 기능') >= 0).click(); await tick(60);
      /* 이름 매칭 보강: 선생님/교사 접미사·괄호·쉼표/가운뎃점/빗금/공백 나열도 같은 사람으로 */
      const w2 = makeDom({ db: clone(w.__db) });
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w2.eval(read(f)));
      w2.__db.church_week_elem = { '2026-12-28': { staff: [{ role: '찬율', name: '최성영 선생님' }, { role: '암송', name: '위하영, 최성영(교무)' }, { role: '찬양', name: '손탁안 / 최성영' }, { role: '반주', name: '최 성영 교사' }, { role: '공과', name: '김다른' }], sunday: '2027-01-03', updatedAt: 1 } };
      w2.sessionStorage.setItem('church_user', JSON.stringify(owner));
      w2.CH.openDutyPopup(clone(owner), 'elem'); await tick(280);
      const o2 = w2.document.querySelector('.ch-duty-ov');
      const roles28 = o2 ? Array.from(o2.querySelectorAll('.ch-duty-card')).map((c) => c.getAttribute('data-role')).sort().join(',') : '';
      ok('1226-28 (7-6) 이름 매칭 보강: 공백·쉼표·가운뎃점·「선생님/교사」 접미사·괄호가 붙어 있어도 내 기능으로 찾는다(다른 이름은 제외)', roles28 === '반주,암송,찬양,찬율', roles28);
      /* CSS: 전체 기능 표 날짜 열 왼쪽 고정(불투명 배경·z-index·구분선) */
      ok('1226-28 (7-7) hub.css: .ch-duty-tbl 첫 열(날짜) sticky left 0 · 불투명 배경(#fff 본문·#f1f5f9 헤더·#eff6ff 내 기능 행) · z-index(헤더가 더 위) · 우측 구분선 box-shadow',
        /\.ch-duty-tbl th:first-child, \.ch-duty-tbl td:first-child \{ position: sticky; left: 0; z-index: 2; background: #fff; box-shadow: 2px 0 0 #e2e8f0; \}/.test(hcss28) &&
        /\.ch-duty-tbl thead th:first-child \{ z-index: 4; background: #f1f5f9; \}/.test(hcss28) && /\.ch-duty-tbl tr\.mine td:first-child \{ background: #eff6ff; \}/.test(hcss28), null);
      /* 공과·담당자표: 날짜 열 하나만 고정 (freeze 3 → 1) */
      ok('1226-28 (7-8) weekly.js 공과·담당자표 makeGrid freeze: 1 — 날짜 열 하나만 고정(나머지 열 고정 해제) · 학생 일괄표(freeze 2)는 그대로',
        /var g = C\.makeGrid\(cols, 10, init, \{ freeze: 1 \}\);/.test(wjs28) && !/C\.makeGrid\(cols, 10, init, \{ freeze: 3 \}\)/.test(wjs28) && /C\.makeGrid\(cols, init\.length \+ 5, init, \{ freeze: 2 \}\)/.test(sjs28), null);
    }

    /* 40-8) 소스: teachers.js C.watch 에 주일 담당자표 경로 포함 · 교사모임 모아보기 탭 제거(duty 폴백) */
    {
      const w = makeDom({ db: baseDb() });
      w.CH.teachersView(w.document.createElement('div'), { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, ''); await tick(60);
      ok('1226-28 (8-1) teachers.js C.watch 에 church_week_elem·church_week_kinder·church_curriculum 포함 · duty 탭 폴백',
        /C\.watch\(main, \['church_teachers', 'church_teacher_att', 'church_teacher_absn', 'church_teacher_off', 'church_classes', 'church_teacher_fellowship', 'church_week_elem', 'church_week_kinder', 'church_curriculum'\]/.test(tjs28) &&
        /if \(st0 === 'att' \|\| st0 === 'stat' \|\| st0 === 'roster' \|\| st0 === 'fellow'\) tab = st0;/.test(tjs28) && tjs28.indexOf("st0 === 'duty'") < 0, null);
      /* sessionStorage 에 옛 'duty' 가 남아 있으면 기본 탭(교제록)으로 폴백 */
      const w2 = makeDom({ db: baseDb() });
      w2.sessionStorage.setItem('church_tchr_tab_v2', 'duty');
      const b2 = w2.document.createElement('div'); w2.document.body.appendChild(b2);
      w2.CH.teachersView(b2, { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' }, ''); await tick(200);
      ok('1226-28 (8-2) sessionStorage 에 옛 duty 가 남아 있으면 교제록 탭으로 안전하게 열린다(탭 4개)',
        b2.querySelectorAll('.ch-tchr-tabs .ch-btn').length === 4 && txt(b2.querySelector('.ch-tchr-tabs .ch-btn.primary')).indexOf('교제록') >= 0, b2.querySelector('.ch-tchr-tabs .ch-btn.primary') && txt(b2.querySelector('.ch-tchr-tabs .ch-btn.primary')));
    }
  }


  /* --- 41) 1226-29: 당일만 열림(0일 잠금) + 출석체크 ↔ 출석 달란트 양방향 자동 연동 + 전체 기능 모아보기(기본 전체·초등부 공과표 반영) --- */
  {
    const hc29 = read('hub-core.js'), tjs29 = read('teachers.js'), sjs29 = read('students.js'), hcss29 = read('hub.css'), sw29 = read('sw.js'), html29 = read('index.html'), wjs29 = read('weekly.js');

    ok('1226-30 (0-1) 캐시 버전 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-28 ?v= 없음 · sw.js 자동 새로고침 없음',
      /var VERSION = "1226-31"/.test(sw29) && /\?v=1226-31/.test(html29) && !/\?v=1226-28/.test(html29) && (html29.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31') && sw29.indexOf('location.reload') < 0, null);
    ok('1226-29 (0-2) 0일 잠금 통일: hub-core DATE_LOCK_FREE_DAYS=0 · teachers ATT_FREE_DAYS=0 · students STU_FREE_DAYS=0 · 안내 문구 "하루 지난 날짜"',
      /C\.DATE_LOCK_FREE_DAYS = 0;/.test(hc29) && /var ATT_FREE_DAYS = 0;/.test(tjs29) && /var STU_FREE_DAYS = 0;/.test(sjs29) &&
      tjs29.indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && tjs29.indexOf('당일(오늘)만 바로 체크') >= 0 && !/ATT_FREE_DAYS \+ '일 넘게/.test(tjs29) &&
      sjs29.indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && sjs29.indexOf('당일(오늘)만 바로 체크') >= 0 && sjs29.indexOf('당일(오늘)만 바로 지급') >= 0 && !/STU_FREE_DAYS \+ '일 넘게/.test(sjs29), null);
    ok('1226-29 (0-3) students.js 양방향 연동 단일 통로 attTalSync + 재진입 가드 attTalBusy · 달란트는 /att 키만 · setAtt·drawTal(att)·daySaveStatus(present) 가 attTalSync 를 쓴다',
      /var attTalBusy = false;/.test(sjs29) && /function attTalSync\(d, id, on, talV\) \{\n\s*if \(attTalBusy\) return false;\n\s*attTalBusy = true;\n\s*try \{\n\s*attSet\(d, id, on\);\n\s*talAttSet\(d, id, on, talV\);\n\s*\} finally \{ attTalBusy = false; \}/.test(sjs29) &&
      /function talAttSet\(d, id, on, v\) \{\n\s*var p = TP \+ '\/' \+ d \+ '\/' \+ id \+ '\/att';/.test(sjs29) &&
      /if \(attLockState\(wk\)\) return;.*\n\s*attTalSync\(wk, id, on\);/.test(sjs29) &&
      /if \(c\.k === 'att'\) \{ attTalSync\(sundayOf\(wk\), id, nxt > 0, nxt\); draw\(\); return; \}/.test(sjs29) &&
      /attTalSync\(d, id, true\);/.test(sjs29) && !/if \(c\.k === 'att'\) attSet\(/.test(sjs29), null);
    ok('1226-29 (0-4) 1226-30 기능 모아보기: 부서는 하나만 기본값 dutyDefaultDept(소속→현재화면→elem) · 역할 「담당」 접미사 호환 dutyRoleNorm · 실제 입력된 주(hasData)만 · 이번 주 주일부터 먼저 정렬 · dutyRows 는 주간+공과표 합집합 · 일요일 키 정규화 · 담당자 모양 4종 파싱',
      /dept: dutyDefaultDept\(\)/.test(tjs29) && /function dutyRoleNorm\(role\)/.test(tjs29) && /r\.hasData === false/.test(tjs29) && /var curSun = sundayOf\(fmt\(new Date\(\)\)\)/.test(tjs29) &&
      /function dutyStaff\(st\)/.test(tjs29) && /function normMk\(k\)/.test(tjs29) &&
      /if \(!map\[mk\]\) map\[mk\] = \{ w: \{\}, staff: \{\} \};/.test(tjs29) && /st\.dept = it\[0\]; paint\(\);/.test(tjs29) && /var showDept = !st\.dept;/.test(tjs29), null);
    ok('1226-29 (0-5) hub.css: 기능 모아보기 부서 버튼 줄(.ch-duty-dept) 2열 1fr 1fr · 위 버튼 줄(.ch-tchr-dutymode)과 같은 높이(36px)·글씨(12.5px)·간격(6px) — 3열(.65fr 1fr 1fr) 잔재 제거',
      /\.ch-wrap \.ch-tchr-dutymode \{ display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 6px; \}/.test(hcss29) &&
      /\.ch-wrap \.ch-tchr-dutymode \.ch-btn \{ min-height: 36px; padding: 4px 2px; font-size: 12\.5px; font-weight: 700; white-space: nowrap; overflow: hidden; \}/.test(hcss29) &&
      /\.ch-duty-pop-body \.ch-duty-dept \{ display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 6px; \}/.test(hcss29) &&
      /\.ch-duty-pop-body \.ch-duty-dept \.ch-btn \{ min-height: 36px; padding: 4px 2px; font-size: 12\.5px; font-weight: 700; white-space: nowrap; overflow: hidden; \}/.test(hcss29) &&
      !/\.ch-duty-pop-body \.ch-duty-dept \{ display: grid; grid-template-columns: \.65fr/.test(hcss29), null);

    /* 41-1) 당일(오늘)만 열림 · 양방향 자동 연동 — 2026-12-27(주일) 오늘 기준 */
    const DB29 = () => {
      const d = baseDb();
      d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
      d.church_att_elem = {}; d.church_tal_elem = { '2026-12-27': { s1: { verse: 2, stone: 1 } } }; d.church_absn_elem = {}; d.church_off_elem = {}; d.church_talset_elem = null;
      return d;
    };
    const owner29 = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부', perms: { elem: 'edit', student: 'edit' } };
    {
      const w = makeDom({ db: DB29(), now: '2026-12-27T12:00:00+09:00' });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner29), 'elem'); await tick(220);
      const writes = () => w.__calls.filter((c) => c.m !== 'GET' && c.p !== 'church_log');   /* 변경 이력(church_log)는 빼고 데이터 쓰기만 */
      ok('1226-29 (1-1) 학생 출석 당일(2026-12-27)은 잠금 없음 · 버튼 활성 · 잠금 안내 없음',
        !body.querySelector('.ch-stu-lock') && Array.from(body.querySelectorAll('.ch-att-acts .ch-btn')).every((b) => !b.disabled), Array.from(body.querySelectorAll('.ch-att-acts .ch-btn')).map((b) => b.disabled).join(','));
      const n0 = writes().length;
      body.querySelector('[data-sid="s1"]').click(); await tick(140);
      const ws1 = writes().slice(n0);
      const t1 = w.__db.church_tal_elem['2026-12-27'].s1 || {};
      ok('1226-29 (2-1) 방향 A — 출석 체크 → 같은 날짜 달란트 「출석」 자동 지급(church_tal_elem/2026-12-27/s1/att=1) · 다른 달란트 항목(verse 2·stone 1) 불변',
        w.__db.church_att_elem['2026-12-27'].s1 === true && t1.att === 1 && t1.verse === 2 && t1.stone === 1, { att: w.__db.church_att_elem['2026-12-27'], tal: t1 });
      ok('1226-29 (8-1) 출석 체크 한 번에 쓰기 딱 2건(서로 다른 경로 · 중복 0): church_att_elem/2026-12-27/s1 PUT + church_tal_elem/2026-12-27/s1/att PUT',
        ws1.length === 2 && ws1.map((c) => c.m + ' ' + c.p).sort().join(' | ') === 'PUT church_att_elem/2026-12-27/s1 | PUT church_tal_elem/2026-12-27/s1/att', ws1.map((c) => c.m + ' ' + c.p));
      const n1 = writes().length;
      body.querySelector('[data-sid="s1"]').click(); await tick(140);
      const ws2 = writes().slice(n1);
      const aAfter = (w.__db.church_att_elem['2026-12-27'] || {}).s1;
      const t2 = w.__db.church_tal_elem['2026-12-27'].s1 || {};
      ok('1226-29 (3-1) 방향 A 해제 — 출석을 다시 누르면 같은 날짜 달란트 「출석」도 함께 해제(att 키 삭제) · 다른 항목(verse 2·stone 1) 불변 · 쓰기 2건(DELETE)',
        aAfter === undefined && t2.att === undefined && t2.verse === 2 && t2.stone === 1 && ws2.length === 2 && ws2.every((c) => c.m === 'DELETE'), { a: aAfter, tal: t2, ws: ws2.map((c) => c.m + ' ' + c.p) });

      /* 무한 루프 0: 5번 연속 왕복해도 클릭 1번당 쓰기 2건을 넘지 않는다 */
      const nLoop = writes().length;
      for (let i = 0; i < 5; i++) { body.querySelector('[data-sid="s1"]').click(); await tick(60); }
      const wl = writes().slice(nLoop);
      ok('1226-29 (7-1) 출석 토글 5회 → 쓰기 정확히 10건(클릭당 2건) — 상호 재귀 무한 루프 0 · 같은 경로 중복 0',
        wl.length === 10 && new Set(wl.map((c) => c.p)).size === 2 && wl.filter((c) => c.m === 'PUT').length === 6 && wl.filter((c) => c.m === 'DELETE').length === 4 && wl.filter((c) => c.m !== 'PUT' && c.m !== 'DELETE').length === 0, wl.map((c) => c.m + ' ' + c.p));
      /* 끝 상태(짝수 번 클릭 → 해제 상태) 확인 후 달란트 탭으로 */
      if ((w.__db.church_att_elem['2026-12-27'] || {}).s1) { body.querySelector('[data-sid="s1"]').click(); await tick(120); }

      stuTab(body, '달란트 지급').click(); await tick(200);
      const rowT = () => body.querySelector('tr[data-sid="s1"]');
      const attBtn = () => rowT() && rowT().querySelector('button.aw');
      ok('1226-29 (0-6) 달란트 지급 탭이 열리고 출석 버튼(button.aw)이 보인다', !!attBtn() && !attBtn().disabled, null);
      const n2 = writes().length;
      attBtn().click(); await tick(140);
      const ws3 = writes().slice(n2);
      const t3 = w.__db.church_tal_elem['2026-12-27'].s1 || {};
      ok('1226-29 (4-1) 방향 B — 달란트 「출석」 체크 → 같은 날짜 학생 출석체크 자동 출석(church_att_elem/2026-12-27/s1=true) · 달란트 att=1 · 다른 항목(verse 2·stone 1) 불변',
        w.__db.church_att_elem['2026-12-27'].s1 === true && t3.att === 1 && t3.verse === 2 && t3.stone === 1, { att: w.__db.church_att_elem['2026-12-27'], tal: t3 });
      ok('1226-29 (8-2) 달란트 출석 체크 한 번에 쓰기 딱 2건(서로 다른 경로 · 중복 0): church_att_elem PUT + church_tal_elem/.../att PUT',
        ws3.length === 2 && ws3.map((c) => c.m + ' ' + c.p).sort().join(' | ') === 'PUT church_att_elem/2026-12-27/s1 | PUT church_tal_elem/2026-12-27/s1/att', ws3.map((c) => c.m + ' ' + c.p));
      /* 탭을 옮겨 확인: 출석체크 탭에 ✅ 로 보인다 */
      stuTab(body, '출석체크').click(); await tick(180);
      ok('1226-29 (4-2) 달란트에서 체크한 출석이 출석체크 탭에도 ✅ 로 보인다', txt(body.querySelector('[data-sid="s1"]')).indexOf('✅') >= 0, txt(body.querySelector('[data-sid="s1"]')).slice(0, 40));
      stuTab(body, '달란트 지급').click(); await tick(180);
      const n3 = writes().length;
      attBtn().click(); await tick(140);
      const ws4 = writes().slice(n3);
      const t4 = w.__db.church_tal_elem['2026-12-27'].s1 || {};
      ok('1226-29 (5-1) 방향 B 해제 — 달란트 「출석」을 다시 누르면 학생 출석도 함께 해제 · 다른 항목(verse 2·stone 1) 불변 · 쓰기 2건(DELETE)',
        (w.__db.church_att_elem['2026-12-27'] || {}).s1 === undefined && t4.att === undefined && t4.verse === 2 && t4.stone === 1 && ws4.length === 2 && ws4.every((c) => c.m === 'DELETE'), { att: w.__db.church_att_elem['2026-12-27'], tal: t4, ws: ws4.map((c) => c.m + ' ' + c.p) });

      /* 다른 달란트 항목(암송 등)은 그대로 — 암송 버튼을 눌러도 출석·출석 달란트는 그대로 */
      const buttons = Array.from(rowT().querySelectorAll('button.aw'));
      const verseBtn = buttons[2];   /* cats: [att, stone, verse, ...] */
      const beforeV = JSON.stringify(w.__db.church_att_elem);
      if (verseBtn) { verseBtn.click(); await tick(120); }
      ok('1226-29 (6-1) 다른 달란트 항목(암송)을 눌러도 학생 출석·church_att_elem 은 그대로 · 달란트 verse 만 바뀐다',
        JSON.stringify(w.__db.church_att_elem) === beforeV && (w.__db.church_tal_elem['2026-12-27'].s1.verse || 0) !== 2 && (w.__db.church_tal_elem['2026-12-27'].s1.stone === 1), { att: w.__db.church_att_elem['2026-12-27'], tal: w.__db.church_tal_elem['2026-12-27'].s1 });

      /* 잠금 규칙: 하루 지난 날은 출석·달란트 모두 잠김 — 자동 연동으로도 우회 쓰기 0 */
      stuTab(body, '출석체크').click(); await tick(160);
      body.querySelector('.ch-drow-prev').click(); await tick(140);   /* 2026-12-20(어제 기준 → 하루 지난 날) */
      ok('1226-29 (1-2) 학생 출석: 하루 지난 날(2026-12-20)은 🔒 잠김 + 🔒 잠금 풀기(#chStuAttUnlock)',
        (() => { const l = body.querySelector('.ch-stu-lock'); return !!l && l.classList.contains('past') && txt(l).indexOf('하루 지난 날짜라 잠겨 있습니다') >= 0 && !!body.querySelector('#chStuAttUnlock'); })(), body.querySelector('.ch-stu-lock') ? txt(body.querySelector('.ch-stu-lock')) : null);
      const n4 = writes().length;
      body.querySelector('[data-sid="s1"]').click(); await tick(100);
      ok('1226-29 (1-3) 잠긴 지난 날 출석 줄을 눌러도 쓰기 0 (연동 포함)', writes().length === n4 && !w.__db.church_att_elem['2026-12-20'] && !w.__db.church_tal_elem['2026-12-20'], writes().length - n4);
      stuTab(body, '달란트 지급').click(); await tick(160);
      ok('1226-29 (1-4) 달란트 지급도 하루 지난 날(2026-12-20)은 🔒 잠김 · 출석 버튼 비활성(출석 탭에서 풀어도 달란트는 따로)',
        (() => { const l = body.querySelector('.ch-stu-tal-lock'); return !!l && l.classList.contains('past') && body.querySelector('tr[data-sid="s1"] button.aw').disabled; })(), null);
      const n5 = writes().length;
      body.querySelector('tr[data-sid="a"]'); body.querySelector('tr[data-sid="s1"] button.aw').click(); await tick(100);
      ok('1226-29 (1-5) 잠긴 달란트 출석 버튼을 눌러도 쓰기 0 (출석 탭으로 우회 불가)', writes().length === n5 && !w.__db.church_att_elem['2026-12-20'] && !w.__db.church_tal_elem['2026-12-20'], writes().length - n5);
      /* 달란트 탭에서 그 날짜만 잠금을 풀면 그때는 출석까지 함께 연동된다 */
      body.querySelector('#chStuTalUnlock').click(); await tick(140);
      body.querySelector('tr[data-sid="s1"] button.aw').click(); await tick(140);
      ok('1226-29 (1-6) 달란트 탭에서 🔒 잠금을 푼 날은 출석 버튼 → 학생 출석까지 함께 연동 저장',
        !!(w.__db.church_att_elem['2026-12-20'] || {}).s1 && ((w.__db.church_tal_elem['2026-12-20'] || {}).s1 || {}).att === 1, { att: w.__db.church_att_elem['2026-12-20'], tal: w.__db.church_tal_elem['2026-12-20'] });

      /* 내일(미래) 잠김: 2027-01-03 — 잠금 풀기 없음 */
      stuTab(body, '출석체크').click(); await tick(140);
      body.querySelector('.ch-drow-next').click(); await tick(140);   /* 12-27 */
      body.querySelector('.ch-drow-next').click(); await tick(140);   /* 2027-01-03 */
      ok('1226-29 (1-7) 학생 출석: 미래 주일(2027-01-03)은 🔒 잠김 · 잠금 풀기 버튼 없음',
        (() => { const l = body.querySelector('.ch-stu-lock'); return !!l && l.classList.contains('future') && !body.querySelector('#chStuAttUnlock'); })(), body.querySelector('.ch-stu-lock') ? txt(body.querySelector('.ch-stu-lock')) : null);
    }

    /* 41-2) 개인 달력 날짜 팝업: 오늘은 열림(잠금 없음) · 어제는 잠김 → 풀기 */
    {
      const w = makeDom({ db: DB29(), now: '2026-12-27T12:00:00+09:00' });
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.studentsView(body, clone(owner29), 'elem'); await tick(220);
      const calBtn = Array.from(body.querySelectorAll('[data-sid="s1"] button')).find((b) => txt(b) === '📅');
      calBtn.click(); await tick(120);
      const Dd = w.document;
      const calOv = () => Array.from(Dd.body.children).find((e) => e.style.position === 'fixed' && e.style.zIndex === '100001');
      calOv().querySelector('.ch-stu-cal-cell[data-date="2026-12-27"]').click(); await tick(100);
      ok('1226-29 (1-8) 개인 달력 날짜 팝업: 당일(2026-12-27)은 잠금 없이 바로 상태 버튼(출석·결석·미체크)',
        !!Dd.getElementById('stuDaySt_present') && !Dd.querySelector('.ch-studay-lock'), null);
      Dd.getElementById('stuDayCloseBtn').click(); await tick(60);
      calOv().querySelector('.ch-stu-cal-cell[data-date="2026-12-20"]').click(); await tick(100);
      ok('1226-29 (1-9) 개인 달력 날짜 팝업: 하루 지난 날(2026-12-20)은 🔒 잠김 + 🔒 잠금 풀기(#stuDayUnlock)',
        !!Dd.querySelector('.ch-studay-lock.past') && !Dd.getElementById('stuDaySt_present') && !!Dd.getElementById('stuDayUnlock'), null);
      Dd.getElementById('stuDayUnlock').click(); await tick(100);
      Dd.getElementById('stuDaySt_present').click(); await tick(140);
      ok('1226-29 (1-10) 잠금을 푼 달력 팝업에서 출석 → 달란트 「출석」도 함께 지급(att=1)',
        !!(w.__db.church_att_elem['2026-12-20'] || {}).s1 && ((w.__db.church_tal_elem['2026-12-20'] || {}).s1 || {}).att === 1, { att: w.__db.church_att_elem['2026-12-20'], tal: w.__db.church_tal_elem['2026-12-20'] });
    }

    /* 41-3) 초등부 공과 담당표(연도별 collectTable) 저장 → 📋 전체 기능 모아보기 → 방금 넣은 초등부 행이 바로 보인다(기본 전체) */
    {
      const d = baseDb();
      d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
      d.church_week_elem = {}; d.church_week_kinder = {}; d.church_curriculum = {};
      const w = makeDom({ db: d, now: '2026-12-30T12:00:00+09:00' });
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const owner29w = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit', sunday: 'edit', teacher: 'edit' }, dept: '유초등부' };
      w.sessionStorage.setItem('church_user', JSON.stringify(owner29w));
      w.CH.weeklyView(body, owner29w, 'elem'); await tick(320);
      btn(body, '수정하기').click(); await tick(200);
      const curform = body.querySelector('.ch-curform');
      const tr0 = curform.querySelector('tbody tr');
      const sInp = tr0.children[3].firstChild;   /* 공과 담당 열 */
      ok('1226-29 (9-1) 초등부 공과·담당자표 첫 줄 = 2027-01-03(일) · 공과 담당 입력칸(children[3])', tr0.children[0].firstChild.value === '2027-01-03' && sInp && sInp.tagName === 'INPUT', tr0.children[0].firstChild.value);
      sInp.value = '위하영'; sInp.dispatchEvent(new w.Event('input', { bubbles: true }));
      await tick(60);
      btn(body, '저장').click(); await tick(500);
      const saved = ((w.__db.church_week_elem || {})['2026-12-28'] || {}).staff || [];
      ok('1226-29 (9-2) 공과 담당표 저장 → church_week_elem/2026-12-28/staff = [{ role: 공과, name: 위하영 }] (실제 저장 경로 = POP_PATHS 와 일치)',
        saved.length === 1 && saved[0].role === '공과' && saved[0].name === '위하영', saved);
      /* 1226-30: 부서는 하나만 고른다 — initDept='kinder' 로 열면(소속 부서 미지정) 유치부가 기본 */
      w.CH.openDutyPopup(clone(owner29w), 'kinder'); await tick(400);
      const ov = w.document.querySelector('.ch-duty-ov');
      const allB = Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('전체') >= 0);
      allB.click(); await tick(160);
      const rows0 = Array.from(ov.querySelectorAll('.ch-duty-tbl tbody tr'));
      ok('1226-29/1226-30 (9-3) 📋 전체 기능 모아보기: initDept=kinder 면 유치부가 기본 선택(합치기 없음) — 유치부 데이터가 없으니 초등부 행은 안 보이고 안내',
        rows0.length === 0 && Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('유치부') >= 0).classList.contains('primary') && txt(ov).indexOf('유치부에 등록된 주일 담당 기능이 없습니다') >= 0, txt(ov).slice(0, 200));
      Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('초등부') >= 0).click(); await tick(160);
      const rows = Array.from(ov.querySelectorAll('.ch-duty-tbl tbody tr'));
      const r1 = rows.find((t) => t.getAttribute('data-sun') === '2027-01-03' && t.getAttribute('data-dept') === 'elem');
      ok('1226-29/1226-30 (9-4) 🎒 초등부 버튼 → 방금 저장한 초등부 2027-01-03 행이 첫 줄 · 강사 칸에 위하영 · 공과 이름에 1과 학년을 시작하며',
        rows.length > 0 && rows[0] === r1 && rows.every((t) => t.getAttribute('data-dept') === 'elem') && !!r1 && txt(r1).indexOf('위하영') >= 0 && txt(r1).indexOf('1과 학년을 시작하며') >= 0, r1 ? txt(r1) : txt(ov).slice(0, 200));
      Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('유치부') >= 0).click(); await tick(120);
      ok('1226-29/1226-30 (9-5) 🐥 유치부 버튼 → 유치부로 전환 · 초등부 행은 안 보인다',
        !Array.from(ov.querySelectorAll('.ch-duty-tbl tbody tr')).some((t) => t.getAttribute('data-dept') === 'elem') && Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('유치부') >= 0).classList.contains('primary'), null);
      ov.querySelector('.ch-duty-pop-x').click(); await tick(40);
      /* 단일 주간 저장: 주일 화면 「기능 담당자」 줄에 이름을 넣고 「수정완료」 → 같은 경로(k/staff) 저장 → 팝업에 반영 */
      w.CH.weeklyView(body, owner29w, 'elem'); await tick(320);
      btn(body, '수정하기').click(); await tick(200);
      const staffBox = Array.from(body.querySelectorAll('.ch-wk')).find((b) => /기능 담당자/.test(txt(b.querySelector('.ch-wk-t'))));
      const firstRow = staffBox.querySelector('.ch-wk-staffrow');
      const nameInp = firstRow.querySelectorAll('input')[1];
      nameInp.value = '손탁안'; nameInp.dispatchEvent(new w.Event('input', { bubbles: true }));
      await tick(60);
      btn(body, '수정완료').click(); await tick(500);
      const st2 = ((w.__db.church_week_elem || {})['2026-12-28'] || {}).staff || [];
      ok('1226-29 (9-6) 단일 주간 「기능 담당자」 저장 → 같은 주 church_week_elem/2026-12-28/staff 에 공과: 손탁안',
        st2.some((s) => s.role === '공과' && s.name === '손탁안'), st2);
      body.querySelector('.ch-wk-duties-btn').click(); await tick(400);
      const ov2 = w.document.querySelector('.ch-duty-ov');
      Array.from(ov2.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('전체') >= 0).click(); await tick(160);
      const r2 = Array.from(ov2.querySelectorAll('.ch-duty-tbl tbody tr')).find((t) => t.getAttribute('data-sun') === '2027-01-03' && t.getAttribute('data-dept') === 'elem');
      ok('1226-29 (9-7) 저장 직후 📋 전체 기능 모아보기 → 방금 넣은 공과 담당(손탁안)이 2027-01-03 초등부 행에 반영',
        !!r2 && txt(r2).indexOf('손탁안') >= 0, r2 ? txt(r2) : null);
      ov2.querySelector('.ch-duty-pop-x').click(); await tick(40);
    }

    /* 41-4) dutyRows 견고성: 일요일 키 · 숫자키 객체 staff · 역할→이름 맵 · 공과표(church_curriculum)에만 있는 주일 */
    {
      const d = baseDb();
      d.church_teachers = clone(TEACHERS); d.church_classes = clone(CLASSES);
      d.church_week_elem = {
        '2026-12-28': { staff: [{ role: '공과', name: '위하영' }], sunday: '2027-01-03' },
        '2027-01-03': { staff: [{ role: '찬율', name: '최찬율' }] },                                              /* 일요일 키(같은 주) → 월요일 2026-12-28 로 합쳐진다 */
        '2027-01-10': { staff: { '0': { role: '공과', name: '손탁안' }, '1': { role: '찬율', name: '정행아' } } },   /* 일요일 키 + 숫자키 객체 */
        '2027-01-11': { staff: { 공과: '김공과', 반주: '박반주' } }                                              /* 역할→이름 맵 */
      };
      d.church_week_kinder = {};
      d.church_curriculum = { '2027-01-17': { elem: '6과 가죽옷을 입혀 주셨어요', no: '6' }, '2027-01-24': { elem: '7과 홍수 심판', no: '7' } };
      const w = makeDom({ db: d, now: '2026-12-30T12:00:00+09:00' });
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
      const owner29w = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit', sunday: 'edit', teacher: 'edit' }, dept: '유초등부' };
      w.sessionStorage.setItem('church_user', JSON.stringify(owner29w));
      w.CH.openDutyPopup(clone(owner29w), 'elem'); await tick(400);
      const ov = w.document.querySelector('.ch-duty-ov');
      Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('전체') >= 0).click(); await tick(160);
      const trs = Array.from(ov.querySelectorAll('.ch-duty-tbl tbody tr'));
      const by = (sun) => trs.find((t) => t.getAttribute('data-sun') === sun);
      ok('1226-29 (10-1) dutyRows: 월요일 키(2026-12-28)와 같은 주 일요일 키(2027-01-03)는 한 행으로 합치고 담당(위하영·최찬율)도 합친다 · 다른 주 일요일 키(2027-01-10)는 월요일로 되돌려 2027-01-10 행으로 · 숫자키 객체 staff(손탁안·정행아) 파싱',
        trs.filter((t) => t.getAttribute('data-sun') === '2027-01-03').length === 1 && !!by('2027-01-03') && txt(by('2027-01-03')).indexOf('위하영') >= 0 && txt(by('2027-01-03')).indexOf('최찬율') >= 0 &&
        !!by('2027-01-10') && txt(by('2027-01-10')).indexOf('손탁안') >= 0 && txt(by('2027-01-10')).indexOf('정행아') >= 0, trs.map((t) => t.getAttribute('data-sun')));
      ok('1226-29 (10-2) dutyRows: 역할→이름 맵 staff({공과:김공과, 반주:박반주}) 도 읽는다 — 2027-01-17 행(공과표 6과 제목 + 맵 담당)',
        !!by('2027-01-17') && txt(by('2027-01-17')).indexOf('김공과') >= 0 && txt(by('2027-01-17')).indexOf('박반주') >= 0 && txt(by('2027-01-17')).indexOf('가죽옷') >= 0, by('2027-01-17') ? txt(by('2027-01-17')) : null);
      ok('1226-29 (10-3) dutyRows: church_week_* 에 없이 공과표(church_curriculum)에만 있는 주일(2027-01-24 · 7과 홍수 심판)도 행으로 나온다',
        !!by('2027-01-24') && txt(by('2027-01-24')).indexOf('7과 홍수 심판') >= 0, trs.map((t) => t.getAttribute('data-sun')));
      ok('1226-29 (10-4) dutyRows 는 모듈 안 함수 — 주간+공과표 합집합(map[mk])과 normMk(일요일→월요일) 를 소스에서 사용',
        /var map = \{\};/.test(tjs29) && /if \(parse\(k\)\.getDay\(\) === 0\) return addDays\(k, -6\);/.test(tjs29) && /Object\.keys\(currData \|\| \{\}\)\.forEach/.test(tjs29), null);
    }

    /* 41-5) 팝업 두 버튼 줄: 위(내 기능/전체 기능) 2개 · 아래(유치부/초등부) 2개 — 기본 전체(둘 다 비활성) · 누르면 그 부서 · 다시 누르면 전체 */
    {
      const d5 = baseDb(); d5.church_teachers = clone(TEACHERS); d5.church_classes = clone(CLASSES);
      d5.church_week_elem = {}; d5.church_week_kinder = {}; d5.church_curriculum = {};
      const w = makeDom({ db: d5, now: '2026-12-30T12:00:00+09:00' });
      w.CH.openDutyPopup({ key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit' }, dept: '유초등부' }, 'elem'); await tick(300);
      const ov = w.document.querySelector('.ch-duty-ov');
      Array.from(ov.querySelectorAll('.ch-tchr-dutymode .ch-btn')).find((b) => txt(b).indexOf('전체') >= 0).click(); await tick(120);
      const deptBtn = (lab) => Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf(lab) >= 0);
      const initE = deptBtn('초등부').classList.contains('primary') && !deptBtn('유치부').classList.contains('primary');
      deptBtn('초등부').click(); await tick(100);
      const afterSame = deptBtn('초등부').classList.contains('primary') && !deptBtn('유치부').classList.contains('primary');
      deptBtn('유치부').click(); await tick(100);
      const afterSwitch = deptBtn('유치부').classList.contains('primary') && !deptBtn('초등부').classList.contains('primary');
      ok('1226-29/1226-30 (11-1) 팝업에 위 버튼 줄(.ch-tchr-dutymode 2버튼) · 아래 부서 줄(.ch-duty-dept 2버튼) · 기본은 소속/현재 화면 부서(초등부) 하나만 선택 · 같은 버튼을 다시 눌러도 유지 · 다른 부서를 누르면 그 부서로 전환(합치기 없음)',
        ov.querySelectorAll('.ch-tchr-dutymode .ch-btn').length === 2 && ov.querySelectorAll('.ch-duty-dept .ch-btn').length === 2 && initE && afterSame && afterSwitch, { initE, afterSame, afterSwitch });
    }
  }

  /* --- 42) 1226-30: 기능 모아보기 — 해당 부서 하나만 · 이번 주부터(2027) 먼저 · 빈 2025·2026 줄 제외 · 공과표↔모아보기 연동·역할 「담당」 접미사 · 공과·담당자표 고정 날짜 열 CSS --- */
  {
    const hc30 = read('hub-core.js'), tjs30 = read('teachers.js'), wjs30 = read('weekly.js'), hcss30 = read('hub.css'), sw30 = read('sw.js'), html30 = read('index.html');

    ok('1226-30 (0-1) 캐시 버전 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-29 ?v= 없음 · sw.js 자동 새로고침 없음',
      /var VERSION = "1226-31"/.test(sw30) && /\?v=1226-31/.test(html30) && !/\?v=1226-29/.test(html30) && (html30.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31') && sw30.indexOf('location.reload') < 0, null);
    ok('1226-30 (0-2) teachers.js: 부서 하나만 기본값 dutyDefaultDept(C.divOf → initDept → church_div → elem) · 부서 버튼 토글 없음(항상 하나 선택) · 부서 열 숨김 showDept · 실제 입력된 주만(r.hasData === false 제외) · 이번 주 주일부터 먼저 정렬(curSun)',
      /function dutyDefaultDept\(\)/.test(tjs30) && /var st = \{ mode: 'mine', dept: dutyDefaultDept\(\), q: '', mineOnly: false, paint: null \};/.test(tjs30) &&
      /st\.dept = it\[0\]; paint\(\);/.test(tjs30) && !/\? '' : it\[0\]/.test(tjs30) && /var showDept = !st\.dept;/.test(tjs30) &&
      /if \(r\.hasData === false\) return false;/.test(tjs30) && /var curSun = sundayOf\(fmt\(new Date\(\)\)\);/.test(tjs30) &&
      /function dutyMineItems|dutyMineItems\(rows, mine\)\.filter\(function \(x\) \{ return !st\.dept \|\| x\.r\.d === st\.dept; \}\)/.test(tjs30), null);
    ok('1226-30 (0-3) 역할 「담당」 접미사 호환: teachers.js dutyRoleNorm(찬율 담당→찬율 · 사진담당·분반활동 유지 · 중복 이름 합치기) · weekly.js sameDutyRole 로 표 초기값·수정·표시의 역할 비교',
      /function dutyRoleNorm\(role\)/.test(tjs30) && /if \(\/\^사진\/\.test\(r\)\) return '사진담당';/.test(tjs30) && /r = r\.replace\(\/담당자\?\$\/, ''\);/.test(tjs30) && /out\[role\] \+= ', ' \+ name;/.test(tjs30) &&
      /function sameDutyRole\(a, b\)/.test(wjs30) && /sameDutyRole\(x\.role, role\)/.test(wjs30) && (wjs30.match(/sameDutyRole\(s\.role, r\)/g) || []).length >= 2 && /return n\(a\) === n\(b\);/.test(wjs30), null);
    ok('1226-30 (0-4) hub.css: 공과·담당자표 고정 날짜 열(.ch-grid.ch-grid-band td:first-child) min-width 112px · input min-width 110px · nowrap · 불투명 배경 · z-index · 기능 모아보기 표 고정 날짜 열 min-width 114px',
      /\.ch-grid\.ch-grid-band th:first-child, \.ch-grid\.ch-grid-band td:first-child \{ min-width: 112px; box-sizing: border-box; white-space: nowrap; \}/.test(hcss30) &&
      /\.ch-grid\.ch-grid-band td:first-child \{ background: #f8fafc; z-index: 2; \}/.test(hcss30) &&
      /\.ch-grid\.ch-grid-band th:first-child \{ background: #dbeafe; z-index: 4; \}/.test(hcss30) &&
      /\.ch-grid\.ch-grid-band td:first-child input \{ min-width: 110px; width: 100%; box-sizing: border-box; white-space: nowrap;/.test(hcss30) &&
      /\.ch-duty-tbl th:first-child, \.ch-duty-tbl td:first-child \{ min-width: 114px; box-sizing: border-box; white-space: nowrap; \}/.test(hcss30), null);

    const addD = (s, n) => { const p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };
    /* 1226-30 실제 화면(캡처 2)과 같은 저장 모양: 초등부 공과·담당자표 2027 13주 + 2025·2026 빈 주(주간 노드에 sunday·updatedAt 만) */
    const W30 = () => {
      const d = baseDb();
      d.church_week_elem = {}; d.church_week_kinder = {}; d.church_curriculum = {};
      let t = Date.UTC(2024, 11, 30);   /* 2024-12-30(월) → 주일 2025-01-05 부터 */
      while (t < Date.UTC(2027, 11, 27)) {
        const mk = new Date(t).toISOString().slice(0, 10), sun = addD(mk, 6);
        if (sun.slice(0, 4) === '2025' || sun.slice(0, 4) === '2026') d.church_week_elem[mk] = { sunday: sun, updatedAt: 1735000000000, updatedBy: '최성영' };
        t += 7 * 86400000;
      }
      const ROLES = ['찬율', '찬양', '반주', '손유희'];   /* weekly.js D.roles 의 초등부 담당 역할 그대로(접미사 없음) */
      const NAM = [
        ['선주향', '손다민', '위하영', '이세빈'], ['위하영', '손다민', '선주향', '이세빈'], ['손다민', '손탁안', '위하영', '선주향'], ['위하영', '손다민', '선주향', '정해광'],
        ['손다민', '김소영', '위하영', '이세빈'], ['위하영', '손다민', '선주향', '정해광'], ['손다민', '손탁안', '위하영', '선주향'], ['위하영', '손다민', '선주향', '이세빈'],
        ['손다민', '정해광', '위하영', '선주향'], ['위하영', '손다민', '선주향', '정해광'], ['손다민', '김소영', '위하영', '이세빈'], ['위하영', '손다민', '선주향', '정해광'], ['손다민', '정해광', '위하영', '선주향']
      ];
      for (let i = 0; i < 13; i++) {
        const mk = addD('2026-12-28', i * 7), sun = addD(mk, 6);
        d.church_week_elem[mk] = { staff: ROLES.map((r, k) => ({ role: r, name: NAM[i][k] })), sunday: sun, updatedAt: 1798600000000, updatedBy: '최성영' };
        d.church_curriculum[sun] = { no: String(i + 1) };
      }
      /* 지난 주일(2026-12-27)에 하나 입력된 행 + 역할에 ' 담당' 접미사가 붙은 예전 저장 모양 */
      d.church_week_elem['2026-12-21'] = { staff: [{ role: '찬율 담당', name: '성탄송' }], sunday: '2026-12-27', updatedAt: 1798000000000, updatedBy: '최성영' };
      /* 빈 2025 주에 공과표 기본 암송(verse·verseText)만 기록된 모양 — 입력된 주로 세지 않는다 */
      d.church_week_elem['2025-01-06'] = { sunday: '2025-01-12', verse: '창세기 1:1', verseText: '태초에 하나님이 천지를 창조하시니라', updatedAt: 1735000000000, updatedBy: '최성영' };
      /* 찬율(찬송)만 입력된 지난 주(2026-12-13) — 이건 입력된 주로 본다 */
      d.church_week_elem['2026-12-07'] = { hymn: '참 좋으신 주', sunday: '2026-12-13', updatedAt: 1797600000000, updatedBy: '최성영' };
      return d;
    };
    const open30 = async (db, u, dept, now) => {
      const w = makeDom({ db: db, now: now || '2026-12-31T09:00:00+09:00' });
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
      w.CH.openDutyPopup(clone(u), dept); await tick(320);
      const ov = w.document.querySelector('.ch-duty-ov');
      const click = (sel, lab) => { const b = Array.from(ov.querySelectorAll(sel)).find((x) => txt(x).indexOf(lab) >= 0); if (b) b.click(); };
      return { w, ov, click };
    };
    const uElem30 = { key: 'u_t3', name: '위하영', role: 'teacher', tid: 'te3', dept: '초등부', perms: { elem: 'edit', teacher: 'edit' } };

    /* 42-1) 2025·2026 빈 줄 104개 + 2027 13주 → 빈 줄은 빠지고 2027-01-03 이 첫 줄 */
    {
      const { w, ov, click } = await open30(W30(), uElem30, 'kinder');
      ok('1226-30 (1-1) 팝업을 열면 부서는 소속 부서(초등부) 하나만 선택 · 유치부 버튼 비활성 · 🎒 초등부 primary (initDept=kinder 여도 소속 부서가 먼저)',
        Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).map((b) => txt(b) + ':' + b.classList.contains('primary')).join('|') === '🐥 유치부:false|🎒 초등부:true', Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).map(txt));
      click('.ch-tchr-dutymode .ch-btn', '전체'); await tick(180);
      const heads = Array.from(ov.querySelectorAll('.ch-duty-tbl thead th')).map(txt);
      const trs = Array.from(ov.querySelectorAll('.ch-duty-tbl tbody tr'));
      const c0 = trs[0] ? Array.from(trs[0].querySelectorAll('td')).map(txt) : [];
      ok('1226-30 (1-2) 📋 전체 기능 모아보기 첫 줄 = 2027-01-03(일) · 캡처 2의 실제 담당자(찬율 선주향 · 찬양 손다민 · 반주 위하영 · 손유희 이세빈)가 바로 보인다',
        !!trs[0] && trs[0].getAttribute('data-sun') === '2027-01-03' && trs[0].getAttribute('data-dept') === 'elem' && c0[0] === '2027-01-03(일)' &&
        c0.indexOf('선주향') >= 0 && c0.indexOf('손다민') >= 0 && c0.indexOf('위하영') >= 0 && c0.indexOf('이세빈') >= 0, c0);
      ok('1226-30 (1-3) 표 열에 「부서」 없음(초등부 하나만 보이므로): 날짜 · 공과 이름 · 강사 · 찬율 · 찬양 · 반주 · 손유희 · 암송 · 분반활동 · 사진담당 · 찬양 제목',
        heads.join('|') === '날짜|공과 이름|강사|찬율|찬양|반주|손유희|암송|분반활동|사진담당|찬양 제목' && heads.indexOf('부서') < 0, heads);
      ok('1226-30 (1-4) 빈 2025·2026 주(주간 노드 104개 · 그중 기본 암송만 있는 2025-01-12 포함)는 표에서 빠진다 — 등록 건수 15건(2027 13주 + 지난 2026-12-27 · 찬송만 입력된 2026-12-13) · 빈 2025줄 0 · 2027-01-03→…→2027-03-28 오름차순 뒤에 지난 주 최신순(2026-12-27→2026-12-13)',
        trs.length === 15 && txt(ov).indexOf('등록된 주일 담당 15건') >= 0 && !trs.some((t) => t.getAttribute('data-sun') === '2025-01-12') && !trs.some((t) => /^2025/.test(t.getAttribute('data-sun'))) &&
        trs.map((t) => t.getAttribute('data-sun')).join(',') === '2027-01-03,2027-01-10,2027-01-17,2027-01-24,2027-01-31,2027-02-07,2027-02-14,2027-02-21,2027-02-28,2027-03-07,2027-03-14,2027-03-21,2027-03-28,2026-12-27,2026-12-13',
        trs.map((t) => t.getAttribute('data-sun')));
      ok('1226-30 (1-5) 지난 주 2026-12-27 행에도 「찬율 담당」 접미사로 저장된 이름(성탄송)이 찬율 칸에 그대로 읽힌다 · 찬송만 입력된 2026-12-13 행은 표에 나온다',
        (() => { const r = trs[13]; if (!r) return false; const c = Array.from(r.querySelectorAll('td')).map(txt); return c[0] === '2026-12-27(일)' && c[3] === '성탄송'; })() && !!trs[14] && trs[14].getAttribute('data-sun') === '2026-12-13', trs[13] ? Array.from(trs[13].querySelectorAll('td')).map(txt) : null);
      /* 유치부로 전환 → 데이터 없음 안내(초등부 행 안 보임) */
      click('.ch-duty-dept .ch-btn', '유치부'); await tick(150);
      ok('1226-30 (1-6) 🐥 유치부 버튼 → 유치부 하나만(초등부 행 0) · 유치부 데이터 없음 안내 · 초등부 primary 아님',
        ov.querySelectorAll('.ch-duty-tbl tbody tr').length === 0 && txt(ov).indexOf('유치부에 등록된 주일 담당 기능이 없습니다') >= 0 &&
        Array.from(ov.querySelectorAll('.ch-duty-dept .ch-btn')).find((b) => txt(b).indexOf('유치부') >= 0).classList.contains('primary'), txt(ov).slice(-120));
      click('.ch-duty-dept .ch-btn', '초등부'); await tick(150);
      ok('1226-30 (1-7) 🎒 초등부 버튼을 다시 누르면 초등부 15건 복귀 · 소속(초등부) 버튼을 다시 누르는 건 무시(합치기 없음)',
        ov.querySelectorAll('.ch-duty-tbl tbody tr').length === 15 && ov.querySelectorAll('.ch-duty-dept .ch-btn.primary').length === 1, ov.querySelectorAll('.ch-duty-tbl tbody tr').length);
      ok('1226-30 (1-8) 모아보기는 읽기 전용 — DB 쓰기 0건', w.__calls.filter((c) => c.m !== 'GET').length === 0, w.__calls.filter((c) => c.m !== 'GET').map((c) => c.m + ' ' + c.p));
    }

    /* 42-2) 역할 접미사 호환: 「찬율 담당」·「공과 담당」·「사진」 → 찬율·공과(강사)·사진담당 · 같은 역할 중복 이름은 합쳐 표시 */
    {
      const d = baseDb();
      d.church_week_elem = {
        '2026-12-28': { staff: [{ role: '찬율 담당', name: '선주향' }, { role: '공과 담당', name: '위하영' }, { role: '사진', name: '김사진' }] },
        '2026-12-21': { staff: [{ role: '찬율', name: '손다민' }, { role: '찬율담당', name: '위하영' }] }
      };
      d.church_week_kinder = {}; d.church_curriculum = {};
      const { ov, click } = await open30(d, uElem30, 'elem');
      click('.ch-tchr-dutymode .ch-btn', '전체'); await tick(160);
      const trs = Array.from(ov.querySelectorAll('.ch-duty-tbl tbody tr'));
      const c1 = trs[0] ? Array.from(trs[0].querySelectorAll('td')).map(txt) : [];
      const c2 = trs[1] ? Array.from(trs[1].querySelectorAll('td')).map(txt) : [];
      ok('1226-30 (2-1) 역할 접미사 호환: 「공과 담당」→강사 칸 위하영 · 「찬율 담당」→찬율 칸 선주향 · 「사진」→사진담당 칸 김사진 (표 열 순서: 날짜|공과 이름|강사|찬율|찬양|반주|손유희|암송|분반활동|사진담당|찬양 제목)',
        c1.length === 11 && c1[2] === '위하영' && c1[3] === '선주향' && c1[9] === '김사진' && c1[4] === '' && c1[5] === '', c1);
      ok('1226-30 (2-2) 같은 역할(찬율·찬율담당)에 두 이름(손다민·위하영)이 있으면 합쳐서 「손다민, 위하영」 · 지난 주(2026-12-27)는 이번 주(2027-01-03) 아래',
        c2[0] === '2026-12-27(일)' && c2[3] === '손다민, 위하영', c2);
    }

    /* 42-3) 기본 부서 결정: 소속 부서 → 현재 화면 부서 → church_div → elem */
    {
      const db = () => { const d = baseDb(); d.church_week_elem = {}; d.church_week_kinder = {}; d.church_curriculum = {}; return d; };
      const prim = (r) => { const b = r.ov.querySelector('.ch-duty-dept .ch-btn.primary'); return b ? txt(b) : ''; };
      const a = await open30(db(), { key: 'u1', name: '김로운', role: 'teacher', dept: '유치부' }, 'elem');
      const b = await open30(db(), { key: 'u2', name: '최성영', role: 'owner', dept: '유초등부' }, 'kinder');
      const w1 = makeDom({ db: db(), now: '2026-12-31T09:00:00+09:00' });
      ['grid.js', 'weekly.js'].forEach((f) => w1.eval(read(f)));
      w1.sessionStorage.setItem('church_div', 'kinder');
      w1.CH.openDutyPopup({ key: 'u3', name: '최성영', role: 'owner', dept: '유초등부' }, ''); await tick(260);
      const c = txt(w1.document.querySelector('.ch-duty-ov .ch-duty-dept .ch-btn.primary'));
      const w2 = makeDom({ db: db(), now: '2026-12-31T09:00:00+09:00' });
      ['grid.js', 'weekly.js'].forEach((f) => w2.eval(read(f)));
      w2.CH.openDutyPopup({ key: 'u4', name: '최성영', role: 'owner', dept: '' }, ''); await tick(260);
      const e = txt(w2.document.querySelector('.ch-duty-ov .ch-duty-dept .ch-btn.primary'));
      ok('1226-30 (3-1) 기본 부서: 소속(유치부)이 현재 화면(초등부)보다 먼저 · 소속 미지정(유초등부)이면 현재 화면 부서(유치부) · 소속·화면 없으면 church_div(kinder) · 다 없으면 초등부',
        prim(a).indexOf('유치부') >= 0 && prim(b).indexOf('유치부') >= 0 && c.indexOf('유치부') >= 0 && e.indexOf('초등부') >= 0, { a: prim(a), b: prim(b), c, e });
    }

    /* 42-4) 내 기능 모아보기도 같은 부서 기준 — 초등부 담당만, 유치부로 바꾸면 유치부 담당만 */
    {
      const d = baseDb();
      d.church_week_elem = { '2026-12-28': { staff: [{ role: '찬율', name: '위하영' }] } };
      d.church_week_kinder = { '2026-12-28': { staff: [{ role: '손유희', name: '위하영' }] } };
      d.church_curriculum = {};
      const { ov, click } = await open30(d, uElem30, 'elem');
      const cE = Array.from(ov.querySelectorAll('.ch-duty-card')).map((c) => c.getAttribute('data-dept') + ':' + c.getAttribute('data-role'));
      click('.ch-duty-dept .ch-btn', '유치부'); await tick(150);
      const cK = Array.from(ov.querySelectorAll('.ch-duty-card')).map((c) => c.getAttribute('data-dept') + ':' + c.getAttribute('data-role'));
      ok('1226-30 (4-1) 내 기능 모아보기도 선택한 부서만: 초등부 → elem:찬율 카드 1장 · 🐥 유치부 버튼 → kinder:손유희 카드 1장(초등부 카드 없음)',
        cE.join(',') === 'elem:찬율' && cK.join(',') === 'kinder:손유희' && ov.querySelectorAll('.ch-duty-dept .ch-btn.primary').length === 1, { cE, cK });
    }

    /* 42-5) 공과·담당자표가 「찬율 담당」 접미사로 저장된 예전 값도 표의 해당 역할 칸에 채워진다(weekly sameDutyRole) */
    {
      const d = baseDb();
      d.church_week_elem = { '2026-12-28': { staff: [{ role: '찬율 담당', name: '선주향' }, { role: '찬양', name: '손다민' }] } };
      d.church_curriculum = {};
      const w = makeDom({ db: d, now: '2026-12-31T09:00:00+09:00' });
      ['grid.js', 'scores-data.js', 'masters-data.js', 'scores.js', 'autocomplete.js', 'weekly.js'].forEach((f) => w.eval(read(f)));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      const owner30 = { key: 'u_owner', name: '최성영', role: 'owner', perms: { elem: 'edit', sunday: 'edit', teacher: 'edit' }, dept: '유초등부' };
      w.sessionStorage.setItem('church_user', JSON.stringify(owner30));
      w.CH.weeklyView(body, owner30, 'elem'); await tick(320);
      btn(body, '수정하기').click(); await tick(220);
      const tr0 = body.querySelector('.ch-curform tbody tr');
      const vals = tr0 ? Array.from(tr0.children).map((td) => td.firstChild ? td.firstChild.value : '') : [];
      ok('1226-30 (5-1) 주일 공과·담당자표 첫 줄(2027-01-03)에 「찬율 담당」으로 저장된 선주향이 「찬율 담당」 칸(children[4])에 그대로 채워진다 · 찬양 담당 손다민',
        vals[0] === '2027-01-03' && vals[4] === '선주향' && vals[5] === '손다민', vals.slice(0, 8));
    }
  }

  /* --- 43) 1226-31: 💾 자동 백업(하루 1회 · KST YYYY-MM-DD) · 30일 자동 정리 · 복원 UI --- */
  {
    const BK_OWNER = { key: 'u_owner', name: '최성영', role: 'owner', dept: '유초등부' };
    const BK_TEACHER = { key: 'u_t3', name: '위하영', role: 'teacher', dept: '초등부' };
    const BIG = (ch, n) => 'data:image/png;base64,' + ch.repeat(n);
    const mkBkDb = () => ({
      church_users: { u_owner: { name: '최성영', role: 'owner', dept: '유초등부', salt: 's', hash: 'h' } },
      church_stu_elem: { s1: { name: '이예승' } },
      church_stu_kinder: { k1: { name: '최그린' } },
      church_events: { e1: { title: '성탄절' } },
      church_teachers: {}, church_classes: {},
      church_ok: { uid_owner: 'admin' }, church_log: { keep: { at: 1 } },
      church_manual_files_meta: { f1: { id: 'f1', name: '안내.pdf', size: 9999 } },
      church_manual_files_data: { f1: { id: 'f1', name: '안내.pdf', data: 'data:application/pdf;base64,' + 'A'.repeat(60000) } },
      church_budget_system: {
        state: { expenses: [{ memo: '간식', receiptImgs: [BIG('B', 60000)], receiptImg: BIG('C', 60000) }] },
        snapshots: [{ id: 's1', data: { expenses: [{ receiptImgs: [BIG('D', 60000)] }] } }]
      },
      church_backup: { '20261130': { at: 1, data: { church_stu_elem: {} } } },
      church_backups: {
        '2026-11-30': { date: '2026-11-30', createdAt: 1, data: {} },
        '2026-12-01': { date: '2026-12-01', createdAt: 2, data: {} },
        '_meta': {
          '2026-11-30': { date: '2026-11-30', createdAt: 1, sizeBytes: 2048 },
          '2026-12-01': { date: '2026-12-01', createdAt: 2, sizeBytes: 3072 }
        }
      }
    });
    const openBk = async (db, nowIso, user) => {
      const w = makeDom({ db, now: nowIso || '2026-12-31T09:05:00+09:00' });
      if (user !== null) w.sessionStorage.setItem('church_user', JSON.stringify(user || BK_OWNER));
      const body = w.document.createElement('div'); w.document.body.appendChild(body);
      w.CH.backupSection(body);
      await tick(180);
      return { w, body };
    };

    /* 43-0) 정적: 버전 1226-31 · 규칙상 쓰기 가능한 church_backups 경로 · 30일 상수 · CSS */
    {
      const mem = read('members.js'), sw31 = read('sw.js'), html31 = read('index.html'), hcss31 = read('hub.css');
      ok('1226-31 (0-1) 캐시 버전 1226-31 (index.html ?v= 전부 · sw.js VERSION) · 1226-30 ?v= 없음 · sw.js 자동 새로고침 없음',
        /var VERSION = "1226-31"/.test(sw31) && /\?v=1226-31/.test(html31) && !/\?v=1226-30/.test(html31) && (html31.match(/\?v=[^"']+/g) || []).every((x) => x === '?v=1226-31') && sw31.indexOf('location.reload') < 0, null);
      ok('1226-31 (0-2) members.js: 백업 경로 church_backups · 보관 30일 · church_manual_files_data 제외 · 예전 14일 자동 백업(6000ms church_backup) 제거',
        /var BK_ROOT = 'church_backups'/.test(mem) && /var BK_KEEP_DAYS = 30/.test(mem) && /'church_manual_files_data'/.test(mem) && /var BK_VER = '1226-31'/.test(mem) &&
        !/base = C\.FB \+ '\/church_backup'/.test(mem) && !/\[.at., data: out\]/.test(mem) && /setTimeout\(function \(\) \{ bkAuto\(\); \}, 6000\)/.test(mem), null);
      ok('1226-31 (0-3) hub.css 자동 백업 카드 스타일(.ch-bk-row · 선택 .sel · .ch-bk-meta) · 카드 문구(제외 안내 · 30일 유지)',
        /\.ch-bk-row\b/.test(hcss31) && /\.ch-bk-row\.sel\b/.test(hcss31) && /\.ch-bk-meta\b/.test(hcss31) &&
        mem.indexOf('첨부파일 원본(PDF·사진)은 용량 절약을 위해 제외됩니다 · 최근 30일 자동 유지') >= 0 && mem.indexOf('💾 자동 백업') >= 0, null);
    }

    /* 43-1) 수집: 무거운 첨부·영수증 base64 제외 (church_manual_files_data 미포함 · 데이터 URL 제거) */
    {
      const { w } = await openBk(mkBkDb());
      const out = await w.CH.collectBackup();
      const js = JSON.stringify(out);
      ok('1226-31 (1-1) collectBackup: church_manual_files_data 없음 · 매뉴얼 메타(church_manual_files_meta)는 포함 · 학생·행사 등 텍스트 데이터 포함',
        !('church_manual_files_data' in out) && !!out.church_manual_files_meta && out.church_manual_files_meta.f1.name === '안내.pdf' &&
        out.church_stu_elem.s1.name === '이예승' && out.church_events.e1.title === '성탄절', Object.keys(out).length);
      ok('1226-31 (1-2) 수집 데이터에 base64 사진 원본 0 — state·snapshots 의 receiptImgs/receiptImg·data:image 문자열 제거 · 용량 작음(< 5KB)',
        js.indexOf('data:image') < 0 && js.indexOf('AAAAAAAA') < 0 && js.length < 5000 &&
        Array.isArray(out['church_budget_system/state'].expenses[0].receiptImgs) && out['church_budget_system/state'].expenses[0].receiptImgs.length === 0 &&
        out['church_budget_system/state'].expenses[0].receiptImg === '' &&
        Array.isArray(out['church_budget_system/snapshots'][0].data.expenses[0].receiptImgs),
        { len: js.length, st: out['church_budget_system/state'] });
      ok('1226-31 (1-3) 회원 비밀번호 해시(salt·hash)는 백업 데이터에서 제거 · 복원 대상 회원 키도 원본 그대로 유지',
        out.church_users && out.church_users.u_owner && out.church_users.u_owner.salt === undefined && out.church_users.u_owner.hash === undefined, out.church_users);
    }

    /* 43-2) 관리자 자동 백업 하루 1회 — 오늘(KST) 백업 없으면 1회 저장 · 이미 있으면 다시 만들지 않음 · 실패해도 앱을 막지 않음 */
    {
      /* 00:30 KST(UTC 로는 전날 15:30)에도 날짜 키는 KST 오늘 2026-12-31 */
      const { w } = await openBk(mkBkDb(), '2026-12-31T00:30:00+09:00');
      const snap = await w.CH.autoBackup();
      const putP = w.__calls.filter((c) => c.m === 'PUT' && c.p === 'church_backups/2026-12-31');
      const saved = w.__db.church_backups['2026-12-31'] || {};
      ok('1226-31 (2-1) autoBackup: 오늘(KST 2026-12-31) 키에 1회 저장 · 저장 모양 { date, createdAt, by, appVersion, sizeBytes, includedKeys, excludedKeys, data }',
        !!snap && putP.length === 1 && saved.date === '2026-12-31' && saved.createdAt > 0 && saved.by === '최성영' && saved.appVersion === '1226-31' &&
        saved.sizeBytes > 0 && saved.sizeBytes < 20000 && Array.isArray(saved.includedKeys) && saved.includedKeys.indexOf('church_stu_elem') >= 0 &&
        Array.isArray(saved.excludedKeys) && saved.excludedKeys.indexOf('church_manual_files_data') >= 0 && saved.data && saved.data.church_stu_elem.s1.name === '이예승' &&
        !('church_manual_files_data' in saved.data) && saved.date === snap.date, { put: putP.length, keys: Object.keys(saved) });
      const r2 = await w.CH.autoBackup();
      const p2 = w.__calls.filter((c) => c.m === 'PUT' && c.p === 'church_backups/2026-12-31');
      ok('1226-31 (2-2) autoBackup 하루 1회 중복 방지: 같은 날 다시 불러도 PUT 0건(누적 1건) · 저장된 백업 그대로 · 결과 null',
        r2 === null && p2.length === 1 && (w.__db.church_backups['2026-12-31'] || {}).createdAt === saved.createdAt, { r2, puts: p2.length });
      ok('1226-31 (2-3) autoBackup 30일 초과 자동 정리: 2026-11-30(30일 초과) 삭제 · 경계 2026-12-01(오늘-30일) 유지 · 오늘 유지 · 구형 church_backup/20261130 미변경',
        !(('2026-11-30') in (w.__db.church_backups || {})) && !(('2026-11-30') in ((w.__db.church_backups || {})._meta || {})) &&
        !!w.__db.church_backups['2026-12-01'] && !!w.__db.church_backups['2026-12-31'] && !!w.__db.church_backup['20261130'] &&
        w.__calls.some((c) => c.m === 'DELETE' && c.p === 'church_backups/2026-11-30') && w.__calls.some((c) => c.m === 'DELETE' && c.p === 'church_backups/_meta/2026-11-30') &&
        !w.__calls.some((c) => c.m === 'DELETE' && /church_backups(\/_meta)?\/2026-12-01/.test(c.p)) && !w.__calls.some((c) => c.m !== 'GET' && /^church_backup\//.test(c.p)), null);
      try { w.close(); } catch (e) {}
    }
    {
      /* 이미 오늘 것이 있으면 덮어쓰지 않는다 · 오래된 것만 정리 */
      const d = mkBkDb();
      d.church_backups['2026-12-31'] = { date: '2026-12-31', createdAt: 5, data: { keep: 1 } };
      const { w } = await openBk(d);
      const r = await w.CH.autoBackup();
      ok('1226-31 (2-4) 오늘 백업이 이미 있으면 자동 백업은 아무것도 쓰지 않는다 (기존 오늘 백업 보존 · PUT 0 · 결과 null)',
        r === null && w.__calls.filter((c) => c.m === 'PUT').length === 0 && w.__db.church_backups['2026-12-31'].createdAt === 5 && w.__db.church_backups['2026-12-31'].data.keep === 1, w.__calls.filter((c) => c.m !== 'GET').map((c) => c.m + ' ' + c.p));
      try { w.close(); } catch (e) {}
    }
    {
      /* 관리자가 아니면 자동 백업 안 함 (요청 0) */
      const { w } = await openBk(mkBkDb(), null, BK_TEACHER);
      const r = await w.CH.autoBackup();
      ok('1226-31 (2-5) 일반 교사(autoBackup): 저장 0 · 요청 0건 · 결과 null',
        r === null && w.__calls.length === 0 && !w.__db.church_backups['2026-12-31'], w.__calls.length);
      try { w.close(); } catch (e) {}
    }
    {
      /* 실패해도 앱 사용을 막지 않는다 (에러 던지지 않고 null) */
      const { w } = await openBk(mkBkDb());
      const orig = w.fetch;
      w.fetch = (u, o) => (String(u).indexOf('firebaseio.com') >= 0 ? Promise.reject(new Error('offline')) : orig(u, o));
      let threw = false, r;
      try { r = await w.CH.autoBackup(); } catch (e) { threw = true; }
      w.fetch = orig;
      ok('1226-31 (2-6) 자동 백업 실패(네트워크 오류)해도 예외를 던지지 않고 조용히 null — 앱 사용에 영향 없음', !threw && r === null, { threw, r });
      try { w.close(); } catch (e) {}
    }

    /* 43-3) 백업 카드 UI: 안내 문구 · 버튼 3개 · 목록(날짜 · 용량 KB · 생성 시각) · 지금 백업(수동 저장 + 30일 정리) */
    {
      const { w, body } = await openBk(mkBkDb());
      const t0 = txt(body);
      const bNow = body.querySelector('#bkNow'), bDl = body.querySelector('#bkDl'), bRs = body.querySelector('#bkRestore');
      ok('1226-31 (3-1) 카드: 제목 「💾 자동 백업」 · 안내 「첨부파일 원본(PDF·사진)은 용량 절약을 위해 제외됩니다 · 최근 30일 자동 유지」 · 버튼 지금 백업/JSON 다운로드/복원 3개 한 줄',
        t0.indexOf('💾 자동 백업') >= 0 && t0.indexOf('첨부파일 원본(PDF·사진)은 용량 절약을 위해 제외됩니다 · 최근 30일 자동 유지') >= 0 &&
        !!bNow && txt(bNow) === '지금 백업' && !!bDl && txt(bDl) === 'JSON 다운로드' && !!bRs && txt(bRs) === '복원' &&
        bNow.parentNode === bDl.parentNode && bDl.parentNode === bRs.parentNode &&
        body.querySelectorAll('.ch-bk-actions .ch-btn').length === 3, t0.slice(0, 160));
      const rows0 = Array.from(body.querySelectorAll('.ch-bk-row')).map((r) => r.getAttribute('data-date') + '|' + txt(r));
      ok('1226-31 (3-2) 목록: 최신순 2026-12-01 · 2026-11-30(오래된 것도 아직) · 날짜 · 용량 KB · 생성 시각 표시 · 첫 줄(최신) 선택됨',
        body.querySelectorAll('.ch-bk-row').length === 2 && rows0[0].indexOf('2026-12-01') === 0 && /3 KB/.test(rows0[0]) && rows0[0].indexOf('09:00 생성') >= 0 &&
        rows0[1].indexOf('2026-11-30') === 0 && /2 KB/.test(rows0[1]) && body.querySelector('.ch-bk-row.sel').getAttribute('data-date') === '2026-12-01', rows0);
      /* 지금 백업 → 오늘 2026-12-31 저장 · 30일 초과 삭제 · 목록 갱신 */
      bNow.click(); await tick(350);
      const snap = w.__db.church_backups['2026-12-31'];
      const kb = snap ? snap.sizeBytes / 1024 : 0;
      const wantKb = (kb >= 100 ? Math.round(kb) : Math.round(kb * 10) / 10) + ' KB';
      const rows1 = Array.from(body.querySelectorAll('.ch-bk-row')).map((r) => r.getAttribute('data-date') + '|' + txt(r));
      const toastEl = w.document.getElementById('chToast');
      ok('1226-31 (3-3) 지금 백업: today(KST 2026-12-31)에 새 형식으로 저장(by 최성영 · appVersion 1226-31 · 용량) · 메타(_meta/2026-12-31) 함께 저장 · 30일 초과(11-30) 삭제 · 12-01 유지',
        !!snap && snap.by === '최성영' && snap.appVersion === '1226-31' && snap.sizeBytes > 0 && snap.data.church_stu_elem.s1.name === '이예승' &&
        !('church_manual_files_data' in snap.data) && snap.excludedKeys.indexOf('church_manual_files_data') >= 0 &&
        !!((w.__db.church_backups._meta || {})['2026-12-31']) && !(('2026-11-30') in w.__db.church_backups) && !(('2026-11-30') in (w.__db.church_backups._meta || {})) &&
        !!w.__db.church_backups['2026-12-01'] && !!w.__db.church_backup['20261130'], { snap: !!snap, rows1 });
      ok('1226-31 (3-4) 지금 백업 뒤 목록: 2026-12-31 이 맨 위 · 용량 KB · 09:05 생성 · 선택됨 · 토스트 「오늘 자동 백업을 저장했습니다.」',
        rows1.length === 2 && rows1[0].indexOf('2026-12-31') === 0 && rows1[0].indexOf(wantKb) >= 0 && rows1[0].indexOf('09:05 생성') >= 0 &&
        body.querySelector('.ch-bk-row.sel').getAttribute('data-date') === '2026-12-31' &&
        !!toastEl && toastEl.textContent.indexOf('오늘 자동 백업을 저장했습니다.') >= 0, { rows1, wantKb, toast: toastEl && toastEl.textContent });
      try { w.close(); } catch (e) {}
    }

    /* 43-4) JSON 다운로드: 선택한 백업(없으면 현재 데이터 수집)을 파일로 내려받는다 */
    {
      const { w, body } = await openBk(mkBkDb());
      const OrigBlob = w.Blob;
      w.__blobText = '';
      w.Blob = function (parts, opts) { try { w.__blobText = parts.join(''); } catch (e) {} return new OrigBlob(parts, opts); };
      w.__dl = null;
      w.HTMLAnchorElement.prototype.click = function () { w.__dl = { download: this.download, href: this.href }; };
      body.querySelector('#bkDl').click(); await tick(250);
      let j = null; try { j = JSON.parse(w.__blobText || 'null'); } catch (e) {}
      ok('1226-31 (4-1) JSON 다운로드(선택 2026-12-01): 파일명 교회학교_백업_2026-12-01.json · date/createdAt/backupAt/data 형식 · migrate-classes 호환(j.data)',
        !!w.__dl && w.__dl.download === '교회학교_백업_2026-12-01.json' && !!j && j.date === '2026-12-01' && j.createdAt === 2 && !!j.backupAt && !!j.data && typeof j.data === 'object', { dl: w.__dl, keys: j && Object.keys(j) });
      /* 빈 목록에서 JSON 다운로드 → 현재 데이터를 모아 오늘 날짜 이름으로 */
      const d2 = mkBkDb(); d2.church_backups = {};
      const o2 = await openBk(d2);
      const OrigBlob2 = o2.w.Blob; o2.w.__blobText = '';
      o2.w.Blob = function (parts, opts) { try { o2.w.__blobText = parts.join(''); } catch (e) {} return new OrigBlob2(parts, opts); };
      o2.w.__dl = null;
      o2.w.HTMLAnchorElement.prototype.click = function () { o2.w.__dl = { download: this.download, href: this.href }; };
      const t2 = txt(o2.body);
      o2.body.querySelector('#bkDl').click(); await tick(300);
      let j2 = null; try { j2 = JSON.parse(o2.w.__blobText || 'null'); } catch (e) {}
      ok('1226-31 (4-2) 저장된 백업이 없을 때: 「아직 저장된 자동 백업이 없습니다」 안내 · JSON 다운로드 → 현재 데이터를 교회학교_백업_2026-12-31.json 으로 (church_manual_files_data 는 빠짐)',
        t2.indexOf('아직 저장된 자동 백업이 없습니다') >= 0 && !!o2.w.__dl && o2.w.__dl.download === '교회학교_백업_2026-12-31.json' &&
        !!j2 && j2.date === '2026-12-31' && j2.appVersion === '1226-31' && !!j2.data.church_stu_elem && !('church_manual_files_data' in j2.data) &&
        o2.w.__db.church_backups && !o2.w.__db.church_backups['2026-12-31'], { dl: o2.w.__dl, keys: j2 && Object.keys(j2) });
      try { w.close(); o2.w.close(); } catch (e) {}
    }

    /* 43-5) 복원: 강력한 인앱 확인 팝업 1회 → 취소하면 쓰기 0 · 확인하면 데이터만 PUT (회원/권한 제외) */
    {
      const d = mkBkDb();
      d.church_stu_elem = { s1: { name: '지금이름' } };
      d.church_backups = {
        '2026-12-31': {
          date: '2026-12-31', createdAt: new Date('2026-12-31T09:05:00+09:00').getTime(), by: '최성영', appVersion: '1226-31', sizeBytes: 1234,
          includedKeys: ['church_stu_elem'], excludedKeys: ['church_manual_files_data'],
          data: {
            church_stu_elem: { s1: { name: '복원이름' } }, church_events: { e9: { title: '복원행사' } },
            church_users: { u_owner: { name: '옛이름', role: 'teacher' } },
            church_ok: { uid_owner: 'member' }, church_log: { x: { at: 1 } },
            church_manual_files_data: { f1: { data: 'x' } }
          }
        },
        '_meta': { '2026-12-31': { date: '2026-12-31', createdAt: new Date('2026-12-31T09:05:00+09:00').getTime(), by: '최성영', sizeBytes: 1234 } }
      };
      const { w, body } = await openBk(d);
      const msgs = []; let answer = false;
      w.CHDialog.confirm = (m) => { msgs.push(String(m)); return Promise.resolve(answer); };
      const bRs = body.querySelector('#bkRestore');
      bRs.click(); await tick(220);
      ok('1226-31 (5-1) 복원 버튼 → 인앱 확인 팝업 1회: 백업 날짜·시각(2026-12-31 09:05) · 「복원할까요?」 · 「덮어」 · 「되돌릴 수 없습니다」 · 「첨부파일 원본(PDF·사진)은 복원되지 않습니다」',
        msgs.length === 1 && msgs[0].indexOf('2026-12-31 09:05') >= 0 && msgs[0].indexOf('복원할까요?') >= 0 && msgs[0].indexOf('덮어') >= 0 &&
        msgs[0].indexOf('되돌릴 수 없습니다') >= 0 && msgs[0].indexOf('첨부파일 원본(PDF·사진)은 복원되지 않습니다') >= 0 && msgs[0].indexOf('⚠️') >= 0 &&
        msgs[0].indexOf('2개 항목') >= 0, msgs[0]);
      ok('1226-31 (5-2) 복원 확인 팝업에서 취소 → DB 쓰기 0건 · 현재 데이터 그대로 · 버튼 다시 활성',
        w.__calls.filter((c) => c.m === 'PUT').length === 0 && w.__db.church_stu_elem.s1.name === '지금이름' && bRs.disabled === false,
        w.__calls.filter((c) => c.m === 'PUT').map((c) => c.p));
      answer = true;
      bRs.click(); await tick(300);
      const puts = w.__calls.filter((c) => c.m === 'PUT').map((c) => c.p).sort();
      ok('1226-31 (5-3) 확인 → 백업 데이터 키만 PUT(church_events · church_stu_elem) · 회원(church_users)·권한(church_ok)·이력(church_log)·첨부(church_manual_files_data)는 덮어쓰지 않음',
        puts.join(',') === 'church_events,church_stu_elem' && w.__db.church_stu_elem.s1.name === '복원이름' && w.__db.church_events.e9.title === '복원행사' &&
        w.__db.church_users.u_owner.name === '최성영' && w.__db.church_users.u_owner.role === 'owner' && w.__db.church_ok.uid_owner === 'admin' &&
        w.__db.church_log.keep && !w.__db.church_log.x && !!w.__db.church_manual_files_data.f1, puts);
      ok('1226-31 (5-4) 복원 완료 토스트 「복원 완료. 새로고침하면 반영됩니다.」', (() => {
        const t = w.document.getElementById('chToast'); return !!t && t.textContent.indexOf('복원 완료. 새로고침하면 반영됩니다.') >= 0;
      })(), (w.document.getElementById('chToast') || {}).textContent);
      try { w.close(); } catch (e) {}
    }

    /* 43-6) 관리자 전용: 일반 교사가 직접 열면 차단 · 복원할 백업이 없으면 안내 */
    {
      const { w, body } = await openBk(mkBkDb(), null, BK_TEACHER);
      ok('1226-31 (6-1) 일반 교사가 백업 화면을 열면 「🔒 관리자만 볼 수 있습니다.」 만 보이고 버튼 없음',
        txt(body).indexOf('🔒 관리자만 볼 수 있습니다.') >= 0 && body.querySelectorAll('.ch-bk-row, #bkNow, #bkRestore').length === 0 && w.__calls.length === 0, txt(body).slice(0, 80));
      try { w.close(); } catch (e) {}
      const d2 = mkBkDb(); d2.church_backups = {};
      const o2 = await openBk(d2);
      const alerts = [];
      o2.w.CHDialog.alert = (m) => { alerts.push(String(m)); return Promise.resolve(); };
      o2.body.querySelector('#bkRestore').click(); await tick(120);
      ok('1226-31 (6-2) 복원할 백업이 없을 때 복원 버튼 → 인앱 안내 「복원할 자동 백업이 없습니다. 먼저 「지금 백업」을 눌러 주세요.」 · PUT 0',
        alerts.length === 1 && alerts[0].indexOf('복원할 자동 백업이 없습니다') >= 0 && o2.w.__calls.filter((c) => c.m === 'PUT').length === 0, alerts);
      try { o2.w.close(); } catch (e) {}
    }
  }

  const pass = results.filter((r) => r.pass).length;
  results.forEach((r) => { if (!r.pass) console.log('FAIL ' + r.name, JSON.stringify(r.detail)); });
  console.log(`\n${pass}/${results.length} 통과`);
  process.exit(pass === results.length ? 0 : 1);
})();
