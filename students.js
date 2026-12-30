/* 학생관리 - 출석현황/출석체크, 달란트 지급, 달란트 현황, 학생 명단 (유치부·초등부 각각 따로 저장)
   1226-10: 중고등부(youth)도 같은 양식으로 추가 — 달란트 탭 없이 출석체크·출석현황·학생 명단 3개만,
   데이터는 church_*_youth 경로로 분리(부서 탭은 중고등부 하나만)
   1226-11: 생활기록부 권한을 기본값 false(수정 권한 있는 담당 분반교사·관리자만)로 되돌림 */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var NAMES = { kinder: '유치부', elem: '초등부', youth: '중고등부' };
  var CATS = {
    kinder: [['att', '출석'], ['stone', '머릿돌'], ['verse', '암송'], ['offer', '헌금'], ['morning', '아침미션'], ['song', '체조'], ['etc', '기타']],
    elem: [['att', '출석'], ['stone', '머릿돌'], ['verse', '암송'], ['offer', '헌금'], ['morning', '아침미션'], ['song', '노래로외우는성경'], ['etc', '기타']],
    youth: [['att', '출석'], ['stone', '머릿돌'], ['verse', '암송'], ['offer', '헌금'], ['morning', '아침미션'], ['song', '노래로외우는성경'], ['etc', '기타']]
  };
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  /* 달란트 표 머리글: 좁은 화면(≤480px)에서는 짧은 이름으로 줄여 390px 폭에도 들어가게 */
  var SHORTN = { att: '출석', stone: '머릿돌', verse: '암송', offer: '헌금', morning: '아침', song: '노래' };
  function catHead(c) {
    /* 머리글에는 이름만 보여 준다. 최대 개수는 칸을 누를 때 안내(title)로 확인한다 (2026-12-25 사용자 지시) */
    var full = c.old ? c.n : (c.v == null && c.k !== 'etc' ? c.n + ' (±)' : c.n);
    /* 짧은 머리글은 기본 이름일 때만 줄여 쓰고, 설정에서 바꾼 이름은 정한 그대로 보여 준다 */
    var defN = null;
    ['kinder', 'elem', 'youth'].forEach(function (d) { (CATS[d] || []).forEach(function (x) { if (x[0] === c.k) defN = x[1]; }); });
    var sh = (SHORTN[c.k] && c.n === defN) ? SHORTN[c.k] : String(c.n);
    if (!c.old && c.k !== 'etc' && c.v == null) sh += '±';
    var th = el('th', '', undefined, 'cath');
    th.title = full;
    th.appendChild(el('span', '', full, 'h-full'));
    th.appendChild(el('span', '', sh, 'h-short'));
    return th;
  }

  /* ===== 학생별 생활기록부 (1224-171) =====
     권한 스위치 RECORD_OPEN_ALL_TEACHERS
       true  = 로그인한 누구나(보기 전용·학생관리 수정 권한 없는 계정·다른 부서 교사 포함) 열람·수정
       false = 수정 권한 있는 담당 분반교사 + 관리자만 열람·수정 (다른 교사·보기 전용은 🔒 잠금)
     비로그인 계정은 어느 쪽이든 막는다. 학생관리 탭 자체의 접근 권한은 바꾸지 않는다.
     기본값 false (2026-12-27 사용자 지시: "생활기록부 권한 다 열어논 거 기존대로 수정 권한 있는 분반교사만 수정 가능하게") */
  var RECORD_OPEN_ALL_TEACHERS = false;
  C.setRecordOpenAllTeachers = function (v) { RECORD_OPEN_ALL_TEACHERS = !!v; };
  C.recordOpenAllTeachers = function () { return RECORD_OPEN_ALL_TEACHERS; };
  var REC_GRADES = ['3세', '4세', '5세', '1학년', '2학년', '3학년', '4학년', '5학년', '6학년'];
  /* 중고등부 생활기록부 학년 탭 (1226-10) — 유초등부 학년은 건드리지 않는다 */
  var YOUTH_REC_GRADES = ['중1', '중2', '중3', '고1', '고2', '고3'];
  var ALL_REC_GRADES = REC_GRADES.concat(YOUTH_REC_GRADES);
  var REC_FIELDS = ['area', 'attDays', 'attP', 'attL', 'attA', 'absSick', 'absUnexcused', 'absOther', 'attNote', 'hobby', 'dream', 'teacher', 'opinion'];
  function recEmptyGrade() { var g = {}; REC_FIELDS.forEach(function (k) { g[k] = ''; }); return g; }
  function recNormGrade(g) {
    var o = recEmptyGrade();
    if (g && typeof g === 'object') REC_FIELDS.forEach(function (k) { o[k] = g[k] == null ? '' : String(g[k]); });
    return o;
  }
  function recHasGrade(g) { return !!g && REC_FIELDS.some(function (k) { return String(g[k] == null ? '' : g[k]).trim() !== ''; }); }
  function recNormFamily(f) {
    f = f && typeof f === 'object' ? f : {};
    return { rel: f.rel == null ? '' : String(f.rel), name: f.name == null ? '' : String(f.name), birth: f.birth == null ? '' : String(f.birth), saved: f.saved == null ? '' : String(f.saved), phone: f.phone == null ? '' : String(f.phone), note: f.note == null ? '' : String(f.note) };
  }
  /* 저장된 생활기록부를 화면·저장이 쓰는 모양으로 맞춘다 */
  function recNorm(rec) {
    rec = rec && typeof rec === 'object' ? rec : {};
    var grades = {};
    if (rec.grades && typeof rec.grades === 'object') ALL_REC_GRADES.forEach(function (g) { if (rec.grades[g]) grades[g] = recNormGrade(rec.grades[g]); });
    return {
      gender: rec.gender == null ? '' : String(rec.gender), birth: rec.birth == null ? '' : String(rec.birth), school: rec.school == null ? '' : String(rec.school),
      saved: rec.saved == null ? '' : String(rec.saved), savedDate: rec.savedDate == null ? '' : String(rec.savedDate),
      address: rec.address == null ? '' : String(rec.address), homePhone: rec.homePhone == null ? '' : String(rec.homePhone), mobile: rec.mobile == null ? '' : String(rec.mobile),
      family: (Array.isArray(rec.family) ? rec.family : []).map(recNormFamily),
      grades: grades, updatedAt: rec.updatedAt || 0, updatedBy: rec.updatedBy || ''
    };
  }
  function recSavedLabel(v) { v = String(v || '').trim(); return v === 'o' || v === 'O' ? 'O' : v === 'x' || v === 'X' ? 'X' : v; }

  /* ===== 1226-15: 학생현황 ↔ 생활기록부(생기부) 번호 연동 도우미 =====
     원본 DB 는 건드리지 않고 화면에 보여 줄 때만 반대쪽 번호를 빌려온다.
     · 생활기록부 가족사항(family)의 관계(rel)에서 부·모·보호자 번호만 뽑는다 — 형제·자매 번호는 부모 번호로 쓰지 않는다.
     · '010-' 처럼 번호라 보기 어려운 값은 빌려오지 않는다. */
  function phStr(p) { return String(p == null ? '' : p).trim(); }
  function phOk(p) { return String(p == null ? '' : p).replace(/[^0-9]/g, '').length >= 8; }
  function recRelRole(rel) {
    var r = String(rel == null ? '' : rel).replace(/\s+/g, '').toLowerCase();
    if (!r) return '';
    if (r.indexOf('부모') >= 0) return 'p';   /* 부모 = 한 번호 → 보호자 칸/줄에 빌려온다 */
    if (r === '부' || r.indexOf('아버지') >= 0 || r.indexOf('아빠') >= 0 || r.indexOf('부친') >= 0 || r.indexOf('father') >= 0 || r === 'dad') return 'f';
    if (r === '모' || r.indexOf('어머니') >= 0 || r.indexOf('엄마') >= 0 || r.indexOf('모친') >= 0 || r.indexOf('mother') >= 0 || r === 'mom') return 'm';
    if (r.indexOf('보호자') >= 0 || r.indexOf('후견') >= 0 || r.indexOf('guardian') >= 0 || r.indexOf('조모') >= 0 || r.indexOf('조부') >= 0 || r.indexOf('할머니') >= 0 || r.indexOf('할아버지') >= 0 || r.indexOf('이모') >= 0 || r.indexOf('고모') >= 0 || r.indexOf('삼촌') >= 0 || r.indexOf('숙모') >= 0 || r.indexOf('친척') >= 0 || r.indexOf('지인') >= 0) return 'g';
    return '';
  }
  function recParentPhones(rec) {
    var out = { fphone: '', mphone: '', gphone: '', pphone: '' };
    var fam = rec && Array.isArray(rec.family) ? rec.family : [];
    fam.forEach(function (row) {
      var ph = phStr(row && row.phone);
      if (!phOk(ph)) return;
      var role = recRelRole(row && row.rel);
      if (role === 'f' && !out.fphone) out.fphone = ph;
      else if (role === 'm' && !out.mphone) out.mphone = ph;
      else if (role === 'g' && !out.gphone) out.gphone = ph;
      else if (role === 'p' && !out.pphone) out.pphone = ph;
    });
    if (out.pphone) out.gphone = out.pphone;   /* 「부모」 번호가 있으면 보호자 번호로 우선 */
    return out;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return fmt(d); }
  function sundayOf(s) { var d = parse(s), dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow + 6); return fmt(d); }
  function nice(s) { var d = parse(s); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DOW[d.getDay()] + ')'; }
  function short(s) { var d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function req(path, method, body) {
    return fetch(C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); })
      .then(function (v) { if (method !== 'GET' && C.saveToast) C.saveToast(true); return v; },
            function (e) { if (method !== 'GET' && C.saveToast) C.saveToast(false); throw e; });
  }
  C.studentsView = function (body, user, div) {
    var isYouth = div === 'youth';
    /* 권한: 유치부·초등부는 기존 featEdit('student'), 중고등부는 중고등부(mid) 권한의 수정만 허용 */
    function calcCanEdit() { return isYouth ? (C.perm(user, '중고등부') === 'edit') : C.featEdit(user, 'student'); }
    var canEdit = calcCanEdit();
    var GRADES = isYouth ? YOUTH_REC_GRADES : REC_GRADES;   /* 생활기록부 학년 탭: 유초등부 3세~6학년 · 중고등부 중1~고3 */
    /* 명단(학생 정보) 추가·수정·삭제는 관리자(owner·subadmin) 전용. 출석·달란트는 담당 반 교사도 가능 */
    var canManage = !!(C.cls && C.cls.canAdmin(user));
    /* 달란트 지급·수정·사용 권한 — 담당 반(및 관리자) 기준으로만 정한다:
       · 관리자(오너·부관리자): 전체
       · 담당 반(여러 반 포함)이 있으면 그 반 학생만. 담당 반이 없으면 지급할 수 없다.
       예전 달란트 학년 권한·보기 범위(scope)·학생의 담당 교사 이름으로는 권한이 생기지 않는다 */
    function talPerm(id) {
      if (!canEdit) return false;
      if (C.cls && C.cls.canAdmin(user)) return true;
      if (isYouth) return canEdit;
      var cid = C.cls ? C.cls.ofStudent(classes, stu[id], div) : '';
      return !!cid && ownCids.indexOf(cid) >= 0;   /* 내가 맡은 반 학생 */
    }
    /* 달란트 「사용(차감)」·사용 내역 삭제 권한도 같은 기준 — 관리자 또는 본인 담당 반 학생만 */
    function usePerm(id) { return talPerm(id); }
    /* 회원 정보를 다시 읽어 이름·권한을 최신으로 (관리자가 방금 준 권한도 다음 새로고침에 반영)
       실제 재조회·세션 갱신은 공통 도우미 C.refreshMe 가 맡는다 ( 다른 탭도 hub.js 에서 같은 일을 한다 ) */
    function loadMe() {
      if (!user || !user.key) return Promise.resolve('');
      if (!C.refreshMe) return Promise.resolve('');
      var before = JSON.stringify([user.role, user.perms || {}, user.permAdmin === true]);
      return C.refreshMe(user.key).then(function (ch) {
        if (!ch) return '';
        var nu = C.getUser();
        if (!nu) return '';
        user.name = nu.name || user.name;
        user.role = nu.role || user.role;
        if (nu.perms) user.perms = nu.perms;
        user.dept = nu.dept || user.dept;
        user.permAdmin = nu.permAdmin === true;
        myFirst = nu.myFirst === true;
        user.tid = nu.tid || user.tid || '';
        canEdit = calcCanEdit();
        canManage = !!(C.cls && C.cls.canAdmin(user));
        refreshScope();
        if (JSON.stringify([user.role, user.perms || {}, user.permAdmin === true]) === before) return '';
        return 'me';
      }).catch(function () { return ''; });
    }
    var SP = 'church_stu_' + div, AP = 'church_att_' + div, RP = 'church_absn_' + div, OP = 'church_off_' + div, TP = 'church_tal_' + div;
    /* 학생별 생활기록부: church_record_<div>/<학생id> */
    var RECP = 'church_record_' + div;
    var TS = 'church_talset_' + div, cats = CATS[div].map(function (x) { return { k: x[0], n: x[1], v: 1 }; });
    /* 달란트 시장 등에서 쓴(차감) 내역 — church_taluse_<div>/<학생id>/<기록id> = { d, n, v, by, at } */
    var UP = 'church_taluse_' + div;
    var stu = {}, att = {}, tal = {}, rsn = {}, off = {}, uses = {}, recs = {};
    /* 반 중심 구조: 교사(tid)·반(cid) 명단. 못 읽어도 화면은 기존처럼 동작한다 */
    var teachers = {}, classes = {}, myCids = [], ownCids = [], scopeAll = false, viewDept = false;
    var wk = sundayOf(fmt(new Date())), tab = 'att', fGrade = '', fPick = '', fTeacher = '', cMode = 'y', cYear = new Date().getFullYear(), cQ = Math.floor(new Date().getMonth() / 3) + 1, cM = new Date().getMonth() + 1, cH = Math.floor(new Date().getMonth() / 6) + 1, showSet = false, selId = '', bulkOpen = false, statRsnAll = false, missOpen = false;
    /* 부서(유치부↔초등부)를 전환해도 보던 세부탭을 그대로 연다 — 부서 공통 키(교사관리와 같은 방식).
       중고등부는 달란트 탭이 없으니 별도 키(church_stu_tab_youth)에 출석체크·출석현황·학생 명단만 둔다 */
    var YOUTH_TABS = ['att', 'stat', 'roster'];
    var TAB_KEY = isYouth ? 'church_stu_tab_youth' : 'church_stu_tab';
    try { var st0 = sessionStorage.getItem(TAB_KEY); if (st0 && (isYouth ? YOUTH_TABS.indexOf(st0) >= 0 : ['att', 'stat', 'roster', 'tal', 'rank'].indexOf(st0) >= 0)) tab = st0; } catch (e) {}
    /* 1225-210: 첫 진입에도 기본 서브탭을 기록해 히스토리 state.sub 가 되돌릴 값을 갖게 한다 */
    try { if (!sessionStorage.getItem(TAB_KEY)) sessionStorage.setItem(TAB_KEY, tab); } catch (e) {}
    /* 1224-175: 상위 세그먼트 3개(출석 | 달란트 | 학생 명단)로 묶고, 출석·달란트를 고르면 바로 아래 하위 세그먼트가 나뉜다.
       마지막으로 보던 하위 탭을 기억해 상위 탭을 다시 누르면 그 하위 탭으로 돌아간다 */
    var lastAtt = tab === 'stat' ? 'stat' : 'att', lastTal = tab === 'rank' ? 'rank' : 'tal';
    function setTab(t) {
      if (isYouth && YOUTH_TABS.indexOf(t) < 0) t = 'att';
      tab = t;
      if (t === 'att' || t === 'stat') lastAtt = t;
      if (t === 'tal' || t === 'rank') lastTal = t;
      if (t !== 'roster') bulkOpen = false;
      jumpTo = null; hitId = '';
      try { sessionStorage.setItem(TAB_KEY, t); } catch (e) {}
      /* 1225-210: 상위·하위 서브탭 전환도 뒤로가기 역순에 쌓는다(클릭 제스처 안에서 불린다) */
      try { if (window.NAV && window.NAV.pushSub) { if (isYouth) window.NAV.pushSub('youth-student'); else window.NAV.pushSub('student'); } } catch (e) {}
    }
    /* 개인 설정 「내 반 먼저 보기」: 담당 반이 기본 필터로 골라진다 (「전체 반」으로 언제든 바꿈) */
    var myFirst = !!(user && user.myFirst), fPickInit = false, fPickTouched = false;
    /* 달란트 현황: 합산 기간(반기 단위 기본)과 정렬 기준. 반기 날짜는 기간 설정(church_talper_*)에서 온다 */
    var PP = 'church_talper_' + div;
    var rkSort = 'grade', rkFrom = '', rkTo = '', perCfg = null;
    /* 상세 팝업의 「수정」 → 달란트 지급 탭 그 날짜로 이동 (jumpTo: 안내 줄, hitId: 그 학생 행 강조) */
    var jumpTo = null, hitId = '';
    /* 1226-28/1226-29: 학생 출석·달란트 날짜 잠금 — 0일(당일만 열림) 기준 · 교사모임 출석과 같은 공통 C.dateLockState.
       날짜 키는 그 주 주일(wk) · 개인 달력의 날짜(d).
       · 미래(날짜 > 오늘): 잠김 — 그 날 00:00 이 지나면 자동으로 열린다.
       · 오늘(당일): 잠금 없이 바로 체크·수정.
       · 하루 지난 날(어제~): 🔒 잠김 — 🔒 잠금 풀기 버튼으로 그 날짜만 연다(메모리에만 · 화면을 나가면 다시 잠김).
       출석(attUnlocked)과 달란트(talUnlocked)는 따로 기억한다. 보기 전용·권한 없는 계정은 잠금 풀기 버튼도 없다. */
    var STU_FREE_DAYS = 0;
    var attUnlocked = {}, talUnlocked = {};
    function attLockState(k) { return C.dateLockState(k, fmt(new Date()), attUnlocked, STU_FREE_DAYS); }
    function talLockState(k) { return C.dateLockState(k, fmt(new Date()), talUnlocked, STU_FREE_DAYS); }
    function lockWhy(lkState) { return lkState === 'future' ? '아직 오지 않은 날짜라 잠겨 있습니다' : '하루 지난 날짜라 잠겨 있습니다'; }
    /* 달란트 현황의 합산 기간 영역은 기본으로 접어 둔다 (자주 안 쓰니까) */
    var perOpen = false;

    /* 1224-170: 상단 바에 이미 화면 제목이 있어 카드 안 중복 제목은 두지 않는다 */
    var tabs = el('div', '', undefined, 'ch-stu-tabs');
    var subTabs = el('div', '', undefined, 'ch-stu-subtabs');
    var filt = el('div', 'display:flex;flex-direction:column;gap:4px;margin-bottom:3px;', undefined, 'ch-stu-filt');
    /* 핵심 데이터(명단·출석)가 받아 둔 값으로 있으면 「불러오는 중...」을 아예 띄우지 않는다 */
    var main = el('div', '', (C.cacheGet(SP) !== undefined && C.cacheGet(AP) !== undefined) ? '' : '불러오는 중...');
    body.appendChild(tabs); body.appendChild(subTabs); body.appendChild(filt); body.appendChild(main);

    function applyAll(r) {
      stu = r[0] || {}; att = r[1] || {}; tal = r[2] || {}; rsn = r[4] || {}; off = r[5] || {};
      if (C.replayPending) { var roots = {}; roots[AP] = att; roots[TP] = tal; roots[RP] = rsn; roots[OP] = off; C.replayPending(roots); }
      teachers = C.normTeachers(r[8]); classes = C.cls ? C.cls.norm(r[9]) : {};
      uses = r[7] || {};
      recs = r[10] || {};
      cats = parseCats(r[3]);
      perCfg = parsePer(r[6]);
      refreshScope();
      applyMyFirst();
      draw();
    }
    /* 읽는 경로: 화면(탭)을 다시 열 때 이 캐시로 곧바로 그린다 (hub-core 의 C.loadPaths) */
    var PATHS = [SP, AP, TP, TS, RP, OP, PP, UP, 'church_teachers', 'church_classes', RECP];
    function load() {
      /* 받아 둔 값이 있으면 「불러오는 중...」 없이 바로 그리고, 서버 응답이 오면 달라졌을 때만 다시 그린다 */
      C.loadPaths(PATHS, function (vals, fromCache) {
        if (!C.alive(main)) return;
        applyAll(vals);
        /* 내 권한은 서버에서 한 번 더 확인한다 (관리자가 방금 준 권한도 바로 반영) */
        loadMe().then(function (ch) { if (ch === 'me' && C.alive(main)) { refreshScope(); draw(); } });
      }, function (e) {
        if (!C.alive(main)) return;
        if (C.cacheGet(SP) === undefined) C.retryBox(main, e, function () { main.textContent = '불러오는 중...'; load(); });
      }, [TP, TS, RP, OP, PP, UP, 'church_teachers', 'church_classes', RECP]);
    }
    /* 기본 반 선택: 담당 반이 있는 일반 교사는 처음 열 때 자기 담당 반이 기본으로 골라진다(계정마다, 출석·달란트 공통).
       다른 학년/반이나 「전체 반」으로 바꿔 볼 수 있고, 바꾼 뒤에는 다시 덮지 않는다.
       관리자·보기 전용은 개인 설정 「내 반 먼저 보기」가 켜졌을 때만 담당 반을 먼저 보여 준다 */
    function applyMyFirst() {
      if (fPickInit || fPickTouched || fPick) return;
      var isTeacher = !!(C.cls && C.cls.roleOf(user) === 'teacher');
      if (!isTeacher && !myFirst) { fPickInit = true; return; }
      var cid = (ownCids || []).filter(function (c) { return classes[c] && classes[c].dept === div; })[0];
      if (!cid) return;   /* 반 정보가 아직 안 왔을 수 있어 다음 로드에서 다시 시도 */
      fPickInit = true;
      fPick = 'c:' + cid;
    }
    /* 보기 범위와 수정 범위를 나눈다(예전 scope 전체/내 반만/없음 선택은 폐지 — 기존 데이터가 있어도 쓰지 않는다):
       · 로그인한 교사·보기 전용·관리자: 유치부·초등부 모두 들어가 전체 학생 현황·달란트를 볼 수 있다.
         (담당 반이 없거나 회원-교사 연결이 아직 없어도 다른 부서 화면이 비어 보이지 않는다)
       · 출석·달란트·인적사항 수정은 지금 보고 있는 부서에 자기 담당 반이 있을 때만 켜지고,
         그 안에서도 자기 담당 반 학생만(editPerm·talPerm) 고칠 수 있다. 다른 부서·다른 반은 보기만.
       ownCids: 내가 맡은 반(관리자 포함) — 기본 반 선택과 수정 판정이 이 값을 쓴다 */
    function ownInDiv() {
      return ownCids.some(function (cid) { return classes[cid] && classes[cid].dept === div; });
    }
    function refreshScope() {
      myCids = []; ownCids = []; scopeAll = false; viewDept = false;
      if (!user || !C.cls || !teachers) return;
      ownCids = C.cls.myCids(classes, teachers, user) || [];
      myCids = ownCids.slice();
      scopeAll = true;   /* 보기는 유치부·초등부 전체 반 */
      /* 중고등부는 반(클래스) 구조 없이 중고등부(mid) 권한만으로 본다/고친다 */
      if (isYouth) { viewDept = false; canEdit = C.perm(user, '중고등부') === 'edit'; return; }
      viewDept = !(C.cls.canAdmin(user) || ownInDiv());
      canEdit = C.featEdit(user, 'student') && !viewDept;
    }
    function inScope(id) {
      if (scopeAll || viewDept) return true;
      var cid = C.cls.ofStudent(classes, stu[id], div);
      return !!cid && myCids.indexOf(cid) >= 0;
    }
    /* 수정 가능 학생: 관리자 전체, 일반 교사는 자기 담당 반 학생만 (다른 반은 보기만) */
    function editPerm(id) {
      if (!canEdit) return false;
      if (canManage) return true;
      if (isYouth) return true;   /* 중고등부(mid) 수정 권한이 있으면 중고등부 학생 전체 */
      var cid = C.cls ? C.cls.ofStudent(classes, stu[id], div) : '';
      return !!cid && ownCids.indexOf(cid) >= 0;
    }
    /* 생활기록부 열람·수정 권한 (RECORD_OPEN_ALL_TEACHERS 스위치로 결정)
       · true : 로그인한 누구나 모든 학생 기록 열람·수정 가능 (보기 전용·담당 반 아님·다른 부서·학생관리 수정 권한 없음 포함)
       · false: 관리자 + 수정 권한 있는 담당 분반교사(editPerm)만, 다른 교사·보기 전용은 🔒 */
    function recordPerm(id) {
      if (!user) return false;
      if (RECORD_OPEN_ALL_TEACHERS) return true;
      if (canManage) return true;
      return editPerm(id);
    }
    function recordDenyMsg() {
      return RECORD_OPEN_ALL_TEACHERS ? '로그인한 계정만 열람·수정할 수 있습니다.' : '담당 교사와 관리자만 열람·수정할 수 있습니다.';
    }
    function recToast(msg) {
      var t = document.getElementById('chRecToast');
      if (!t) { t = el('div', '', undefined, 'ch-toast'); t.id = 'chRecToast'; document.body.appendChild(t); }
      t.textContent = msg; t.className = 'ch-toast';
      clearTimeout(recToast._t);
      recToast._t = setTimeout(function () { t.className = 'ch-toast hide'; }, 2400);
    }
    /* 1226-15: 생활기록부 가족사항에서 빌려올 부·모·보호자 번호.
       생활기록부 열람 권한(recordPerm)이 없는 사용자에게는 생기부 번호를 절대 돌려주지 않는다. */
    function recPhoneFallback(id) {
      if (!recordPerm(id)) return { fphone: '', mphone: '', gphone: '' };
      var rp = recParentPhones(recNorm(recs[id]));
      return { fphone: rp.fphone, mphone: rp.mphone, gphone: rp.gphone };
    }
    /* 학생현황에 보여 줄 번호 한 벌: 자기 번호가 있으면 자기 번호(src ''), 비어 있으면 생기부 번호(src 'rec') */
    function stuPhoneView(id) {
      var s = stu[id] || {};
      var own = { phone: phStr(s.phone), fphone: phStr(s.fphone), mphone: phStr(s.mphone), gphone: phStr(s.gphone) };
      var rc = recPhoneFallback(id);
      function pick(k) {
        if (phOk(own[k])) return { v: own[k], src: '' };
        if (phOk(rc[k])) return { v: rc[k], src: 'rec' };
        if (own[k]) return { v: own[k], src: '' };   /* 직접 적은 값은 형식이 조금 달라도 그대로 보여 준다 */
        return { v: '', src: '' };
      }
      var v = { phone: pick('phone'), fphone: pick('fphone'), mphone: pick('mphone'), gphone: pick('gphone') };
      /* 보호자 번호는 부·모 번호가 모두 비었을 때만 카드에 보인다 (기존 규칙과 같음) */
      v.guardian = (!v.fphone.v && !v.mphone.v) ? v.gphone : { v: '', src: '' };
      return v;
    }
    function phSrcBadge(src, label) {
      if (src !== 'rec') return null;
      var b = el('span', '', label || '생기부', 'ch-ph-src');
      b.title = '생활기록부 가족사항에 있는 번호를 불러와 보여 줍니다';
      return b;
    }
    function ctxDate() { return (tab === 'att' || tab === 'tal') ? wk : fmt(new Date()); }
    function isDel(id) { var d = stu[id] && stu[id].deletedAt; return !!d && ctxDate() < d; }
    function allIds() { return Object.keys(stu).filter(function (id) { return stu[id] && stu[id].name && inScope(id) && !(stu[id].deletedAt && ctxDate() >= stu[id].deletedAt); }); }
    // 달란트 항목 설정: v 는 최대 달란트, s 는 한 번 누를 때 올라가는 양(없으면 한 번에 최대까지).
    // v 가 빈칸(또는 숫자 아님)이면 지급할 때 직접 입력하는 '임의' 항목으로 본다.
    function parseCats(list) {
      /* Firebase가 배열을 숫자 키 객체({"0":{...},"1":{...}})로 돌려줄 수 있어 배열로 되돌린다.
         이걸 안 하면 정해 둔 항목이 기본값(전부 최대 1)으로 되돌아가 보인다 */
      if (list && !Array.isArray(list) && typeof list === 'object') {
        list = Object.keys(list).sort(function (a, b) { return (Number(a) || 0) - (Number(b) || 0); }).map(function (k) { return list[k]; });
      }
      if (!list || !list.length) return cats;
      var out = list.filter(function (c) { return c && c.k && c.n; }).map(function (c) {
        var v = c.v;
        if (v === '' || v == null) v = null;
        else { v = Number(v); v = isFinite(v) ? Math.trunc(v) : null; }
        var st = Number(c.s); st = (v != null && v > 0 && isFinite(st) && Math.trunc(st) >= 1) ? Math.min(Math.trunc(st), v) : null;
        return { k: c.k, n: c.n, v: v, s: st };
      });
      return out.length ? out : cats;
    }
    function sortAge(a, b) {
      var x = stu[a], y = stu[b];
      if (x.birth && y.birth) { if (x.birth !== y.birth) return x.birth < y.birth ? -1 : 1; }
      else if (x.birth || y.birth) return x.birth ? -1 : 1;
      return String(x.name).localeCompare(String(y.name), 'ko');
    }
    function visible() {
      return allIds().filter(function (id) {
        return pickMatch(id) && (!fTeacher || stu[id].teacher === fTeacher);
      }).sort(function (a, b) {
        var ga = stu[a].grade || '', gb = stu[b].grade || '';
        if (ga !== gb) { if (!ga) return 1; if (!gb) return -1; return ga.localeCompare(gb, 'ko', { numeric: true }); }
        return String(stu[a].name).localeCompare(String(stu[b].name), 'ko');
      });
    }
    function away(id, w) { var l = stu[id] && stu[id].lta; return !!l && w >= l; }
    /* 반 이름: cid 가 있으면 반 이름, 없으면 예전 학년/반 글자 — 부서 탭이 이미 있어 학년만 쓴다 */
    function stuCls(id) {
      var s = stu[id] || {};
      return C.cls.shortLabel(C.cls.nameOf(classes, C.cls.ofStudent(classes, s, div)) || s.grade || '');
    }
    /* 담당 교사 이름들: 반의 담당 교사를 먼저, 없으면 예전 담당 교사 글자 */
    function stuTeachers(id) {
      var s = stu[id] || {}, cid = C.cls.ofStudent(classes, s, div);
      var n = cid ? C.cls.teacherNames(classes, teachers, cid) : [];
      if (n.length) return n;
      return String(s.teacher || '').split(/[,·\/&、]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x && !C.blankName(x); });
    }
    function groups(ids) {
      var out = [], idx = {};
      ids.forEach(function (id) { var g = stuCls(id) || '반 미지정'; if (!(g in idx)) { idx[g] = out.length; out.push({ g: g, ids: [] }); } out[idx[g]].ids.push(id); });
      var order = {};
      C.cls.list(classes, div).forEach(function (c, i) { order[C.cls.shortLabel(c.name)] = i; });
      return out.sort(function (a, b) {
        var ia = order[a.g] == null ? 999 : order[a.g], ib = order[b.g] == null ? 999 : order[b.g];
        if (ia !== ib) return ia - ib;
        return String(a.g).localeCompare(String(b.g), 'ko', { numeric: true });
      });
    }
    function tHead(ids) {
      var names = [];
      (ids || []).forEach(function (id) { stuTeachers(id).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
      if (names.length) return names;
      var o = {}; (ids || []).forEach(function (id) { if (stu[id].teacher) o[stu[id].teacher] = 1; });
      return Object.keys(o);
    }
    /* 반(학년) 머리: 🏫 반 · 담임 이름(작은 선생님) (n명) */
    function gHead(g, n, onAdd, ids) {
      var h = el('div', 'margin:10px 0 6px;padding:4px 10px;background:var(--d-head,#e0e7ff);color:var(--d-head-ink,#3730a3);font-weight:700;border-radius:8px;font-size:13px;display:flex;align-items:center;gap:8px;');
      var lb = el('span', 'flex:1;');
      lb.appendChild(document.createTextNode('🏫 ' + g));
      var tn = tHead(ids);
      if (tn.length) {
        lb.appendChild(document.createTextNode(' · '));
        tn.forEach(function (nm, i) { if (i) lb.appendChild(document.createTextNode(', ')); lb.appendChild(C.nameEl(nm)); });
      }
      lb.appendChild(document.createTextNode(' (' + n + '명)'));
      h.appendChild(lb);
      if (onAdd) { var b = el('button', 'white-space:nowrap;', '+ 학생 추가', 'ch-btn sm'); b.type = 'button'; b.onclick = onAdd; h.appendChild(b); }
      return h;
    }
    function uniq(k) { var o = {}; allIds().forEach(function (id) { if (stu[id][k]) o[stu[id][k]] = 1; }); return Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); }); }

    function drawTabs() {
      tabs.textContent = '';
      /* 1226-10: 중고등부는 출석체크 | 출석현황 | 학생 명단 3개만 (달란트 없음) */
      if (isYouth) {
        subTabs.textContent = ''; subTabs.style.display = 'none';
        [['att', '✅', '출석체크'], ['stat', '📊', '출석현황'], ['roster', '👥', '학생 명단']].forEach(function (t) {
          var b = el('button', '', undefined, 'ch-btn' + (tab === t[0] ? ' primary' : '')); b.type = 'button'; b.title = t[2];
          b.setAttribute('data-youth-stu-tab', t[0]);
          b.appendChild(el('span', '', t[1], 'ic'));
          b.appendChild(el('span', '', t[2], 'tx'));
          b.onclick = function () { if (tab === t[0]) return; setTab(t[0]); draw(); };
          tabs.appendChild(b);
        });
        return;
      }
      var grp = (tab === 'att' || tab === 'stat') ? 'att' : (tab === 'tal' || tab === 'rank') ? 'tal' : 'roster';
      /* 상위 세그먼트 3개: 출석 | 달란트 | 학생 명단 */
      [['att', '✅', '출석', lastAtt], ['tal', '🪙', '달란트', lastTal], ['roster', '👥', '학생 명단', 'roster']].forEach(function (t) {
        var b = el('button', '', undefined, 'ch-btn' + (grp === t[0] ? ' primary' : '')); b.type = 'button'; b.title = t[2];
        b.appendChild(el('span', '', t[1], 'ic'));
        b.appendChild(el('span', '', t[2], 'tx'));
        b.onclick = function () { if (grp === t[0]) return; setTab(t[3]); draw(); };
        tabs.appendChild(b);
      });
      /* 하위 세그먼트: 출석 → 출석체크 | 출석현황 · 달란트 → 달란트 지급 | 달란트 현황 (학생 명단은 없음) */
      subTabs.textContent = '';
      if (grp !== 'roster') {
        var subs = grp === 'att' ? [['att', '✅', '출석체크'], ['stat', '📊', '출석현황']] : [['tal', '🪙', '달란트 지급'], ['rank', '🏆', '달란트 현황']];
        subs.forEach(function (t) {
          var b = el('button', '', undefined, 'ch-btn' + (tab === t[0] ? ' primary' : '')); b.type = 'button'; b.title = t[2];
          b.appendChild(el('span', '', t[1], 'ic'));
          b.appendChild(el('span', '', t[2], 'tx'));
          b.onclick = function () { if (tab === t[0]) return; setTab(t[0]); draw(); };
          subTabs.appendChild(b);
        });
      }
      subTabs.style.display = grp === 'roster' ? 'none' : '';
    }
    /* 이번 주 생일: 예전 상단 요약 바 대신 이름 옆에 🎂 로 표시한다 */
    var bdMap = {};
    function weekBirthdays() {
      var d = new Date(), mk = fmt(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))), out = {};
      allIds().forEach(function (id) {
        var s = stu[id].birth; if (!s) return;
        var p = String(s).split('-'); if (p.length < 3) return;
        for (var i = 0; i < 7; i++) {
          var k = addDays(mk, i), dd = parse(k);
          if (dd.getMonth() + 1 === +p[1] && dd.getDate() === +p[2]) { out[id] = (+p[1]) + '/' + (+p[2]); break; }
        }
      });
      return out;
    }
    /* 이름이 들어가는 자리 뒤에 붙이는 🎂 (이번 주 생일이 아니면 null) */
    function bdBadge(id) {
      var md = bdMap[id]; if (!md) return null;
      var b = el('span', 'margin-left:3px;font-size:12px;', '🎂', 'ch-bday');
      b.title = '이번 주 생일 (' + md + ')';
      return b;
    }
    function absBadge(id) {
      var n = absentWeeks(id); if (n < 2) return null;
      var b = el('span', 'margin-left:4px;font-size:11px;color:#c2410c;font-weight:700;', n + '주 연속결석');
      b.title = n + '주 연속 결석 중';
      return b;
    }
    /* ---- 반(학년) 고르기: 실제 반(cid)을 먼저, 반이 없는 예전 학생은 학년 글자 ---- */
    function pickMatch(id) {
      if (!fPick) return true;
      var s = stu[id] || {}, cid = C.cls ? C.cls.ofStudent(classes, s, div) : '';
      if (fPick.indexOf('c:') === 0) return cid === fPick.slice(2);
      return !cid && (s.grade || '') === fPick.slice(2);
    }
    function fLabel() {
      if (!fPick) return '';
      if (fPick.indexOf('c:') === 0) return C.cls.shortLabel(C.cls.nameOf(classes, fPick.slice(2)) || '');
      return fPick.slice(2);
    }
    function clsOptions() {
      var out = [];
      (C.cls ? C.cls.list(classes, div) : []).forEach(function (c) {
        var n = 0; allIds().forEach(function (id) { if (C.cls.ofStudent(classes, stu[id], div) === c.cid) n++; });
        if (n) out.push({ v: 'c:' + c.cid, t: C.cls.shortName(c) });
      });
      var gs = {};
      allIds().forEach(function (id) {
        var s = stu[id]; var cid = C.cls ? C.cls.ofStudent(classes, s, div) : '';
        if (!cid && s.grade) gs[s.grade] = 1;
      });
      Object.keys(gs).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); }).forEach(function (g) { out.push({ v: 'g:' + g, t: g }); });
      return out;
    }
    /* 반 고르는 셀렉트 — 기능 줄(서브탭 바로 밑)의 오른쪽 끝에 놓는다.
       plain=true(학생 명단)면 인라인 크기를 비우고 hub.css 의 3칸 균등 배치 규칙을 따른다 */
    function classSel(plain) {
      var opts = clsOptions();
      if (fPick && !opts.some(function (o) { return o.v === fPick; })) fPick = '';
      var s = el('select', plain ? '' : 'height:32px;margin:0;padding:0 6px;font-size:12.5px;', undefined, 'ch-input ch-stu-pick');
      var o0 = el('option', '', '전체 반'); o0.value = ''; s.appendChild(o0);
      opts.forEach(function (o) { var x = el('option', '', o.t); x.value = o.v; s.appendChild(x); });
      s.value = fPick; s.title = '반(학년) 골라 보기';
      s.onchange = function () { fPick = s.value; fPickTouched = true; draw(); };
      return s;
    }
    function drawFilter() {
      filt.textContent = '';
      var cs = classSel(tab === 'roster');
      /* 출석체크 · 달란트 지급: 왼쪽 버튼 / 가운데 주일 날짜(요일까지) / 오른쪽 반 고르기 */
      if (tab === 'att' || tab === 'tal') {
        var left = null;
        if (tab === 'att') {
          left = el('button', '', '이번 주로', 'ch-btn sm'); left.type = 'button';
          left.onclick = function () { wk = sundayOf(fmt(new Date())); draw(); };
        } else if (canManage) {
          left = C.adminMark(el('button', '', '⚙ 항목 설정', 'ch-btn sm')); left.type = 'button'; left.title = '달란트 기준·항목 설정 (관리자만)';
          left.onclick = function () { showSet = !showSet; draw(); };
        }
        filt.appendChild(C.dateRow({
          value: wk, left: left, right: cs,
          prevTitle: '이전 주', nextTitle: '다음 주', pickTitle: '날짜를 골라 그 주일로 이동',
          onPrev: function () { wk = addDays(wk, -7); draw(); },
          onNext: function () { wk = addDays(wk, 7); draw(); },
          onPick: function (v) { wk = sundayOf(v); draw(); }
        }));
      }
      /* 출석현황: 좌측 기간 단위(연·반·분·월) / 가운데 ◀ 기간 ▶ / 우측 반 고르기 — 한 줄 */
      if (tab === 'stat') {
        var segp = el('div', '', undefined, 'ch-seg ch-stat-seg');
        [['y', '연', '연간 (1~12월)'], ['h', '반', '반기 (상반기 1~6월 · 하반기 7~12월)'], ['q', '분', '분기 (3개월)'], ['m', '월', '한 달']].forEach(function (t) {
          var b = el('button', '', t[1], 'ch-btn sm' + (cMode === t[0] ? ' primary' : '')); b.type = 'button';
          b.title = t[2]; b.setAttribute('data-mode', t[0]);
          b.onclick = function () { cMode = t[0]; missOpen = false; draw(); };
          segp.appendChild(b);
        });
        var srow = C.dateRow({
          label: statLabel(), left: segp, right: cs,
          prevTitle: '이전 기간', nextTitle: '다음 기간',
          onPrev: function () { statShift(-1); }, onNext: function () { statShift(1); }
        });
        srow.className += ' ch-drow-stat';
        filt.appendChild(srow);
      }
      /* 달란트 현황: 좌측 합산 기간 버튼(누르면 설정 패널 펼침) / 우측 반 고르기 */
      if (tab === 'rank') {
        ensureRange();
        var pbtn = el('button', '', rkTopLabel(), 'ch-btn sm ch-rk-topbtn' + (perOpen ? ' primary' : ''));
        pbtn.type = 'button'; pbtn.id = 'chRkPerBtn';
        pbtn.title = perOpen ? '합산 기간 설정 접기' : '합산 기간(연도·상반기·하반기·날짜) 바꾸기';
        pbtn.onclick = function () { perOpen = !perOpen; draw(); };
        filt.appendChild(C.dateRow({ left: pbtn, right: cs, noCenter: true }));
      }
      /* 학생 명단: 「📋 일괄」·「+ 학생 추가」는 관리자(오너·부관리자)만, 반 고르기는 모두 한 줄에 */
      if (tab === 'roster') {
        var right = cs;
        if (canManage) {
          var grp = el('div', '', undefined, 'ch-drow-add');
          var bk = csvBtn('📋 일괄', function () { bulkOpen = true; draw(); });
          bk.className += ' ch-bulk-btn'; bk.id = 'chStuBulk';
          bk.title = '엑셀 일괄 등록 (아래 학생 명단 전체가 표에 들어가고, 표에서 고친 내용이 명단과 바로 연동됩니다)';
          grp.appendChild(C.adminMark(bk));
          var addB = el('button', '', '+ 학생 추가', 'ch-btn sm primary'); addB.type = 'button';
          addB.id = 'chStuAdd'; addB.title = '새 학생 등록 (관리자만 · 지금 고른 반이 기본으로 들어갑니다)';
          addB.onclick = function () { stuForm(null, { grade: /^g:/.test(fPick) ? fPick.slice(2) : '', teacher: fTeacher, cid: /^c:/.test(fPick) ? fPick.slice(2) : '' }); };
          grp.appendChild(C.adminMark(addB));
          grp.appendChild(cs);
          right = grp;
        }
        var rrow = C.dateRow({ right: right, noCenter: true });
        rrow.className += ' ch-drow-roster';
        filt.appendChild(rrow);
      }
    }
    /* 달란트 현황 상단 기간 버튼 글자: 예) 📅 2026 하반기 ▾ (직접 고른 기간이면 날짜로) */
    function rkTopLabel() {
      ensureRange();
      var fy = rkFrom.slice(0, 4), ty = rkTo.slice(0, 4), h = halfOfRange(rkFrom, rkTo), t;
      if (h) t = fy + ' ' + halfName(h);
      else t = fy === ty ? fy + ' ' + mdy(rkFrom) + '~' + mdy(rkTo) : rkFrom + '~' + rkTo;
      return '📅 ' + t + (perOpen ? ' ▴' : ' ▾');
    }
    var lastDrawTab = '';
    function draw() {
      if (!C.alive(main)) return;
      /* 재렌더 시 가로 스크롤·페이지 위치 유지 (같은 탭에서만) */
      var same = lastDrawTab === tab, talOld = same ? main.querySelector('.ch-tal') : null;
      var sl = talOld && talOld.parentNode ? talOld.parentNode.scrollLeft : 0, sy = same ? window.scrollY : 0;
      bdMap = allIds().length ? weekBirthdays() : {}; drawTabs(); drawFilter(); main.textContent = '';
      ({ att: drawAtt, stat: drawStat, tal: drawTal, rank: drawRank, roster: drawRoster })[tab]();
      lastDrawTab = tab;
      if (same) {
        var talNew = main.querySelector('.ch-tal');
        if (talNew && talNew.parentNode && sl) talNew.parentNode.scrollLeft = sl;
        if (sy && window.scrollY !== sy) window.scrollTo(0, sy);
      }
    }

    function bars(items, max, color, onclick, h) {
      var wrap = el('div', 'display:flex;align-items:flex-end;gap:4px;height:' + (h || 110) + 'px;padding:6px 0;overflow-x:auto;');
      items.forEach(function (it) {
        var col = el('div', 'flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;cursor:' + (onclick ? 'pointer' : 'default') + ';');
        if (it.title) col.title = it.title;
        col.appendChild(el('div', 'font-size:11px;font-weight:700;color:#334155;', String(it.v)));
        col.appendChild(el('div', 'width:70%;border-radius:4px 4px 0 0;background:' + (it.cur ? 'var(--d-bar-now,#1d4ed8)' : color) + ';height:' + (max ? Math.max(2, it.v / max * 100 * ((h || 110) - 36) / 100) : 2) + 'px;'));
        col.appendChild(el('div', 'font-size:9px;color:#64748b;margin-top:2px;white-space:nowrap;', it.l));
        if (onclick) col.onclick = function () { onclick(it); };
        wrap.appendChild(col);
      });
      return wrap;
    }
    function hbar(label, v, max, text, color) {
      var r = el('div', 'display:flex;align-items:center;gap:8px;margin:3px 0;font-size:13px;');
      r.appendChild(el('span', 'width:90px;flex-shrink:0;', label));
      var o = el('div', 'flex:1;height:14px;background:var(--d-track,#e2e8f0);border-radius:7px;overflow:hidden;');
      o.appendChild(el('div', 'height:100%;background:' + (color || 'var(--d-fill,#16a34a)') + ';width:' + (max > 0 ? Math.max(0, Math.min(100, Math.round(v / max * 100))) : 0) + '%;'));
      r.appendChild(o); r.appendChild(el('span', 'width:80px;text-align:right;font-weight:700;', text));
      return r;
    }
    function section(title, right) {
      var b = el('div', 'background:var(--d-tint,#f8fbff);border:1px solid var(--d-edge,#bfdbfe);border-left:4px solid var(--d-line,#3b82f6);border-radius:10px;padding:10px 8px;margin-bottom:10px;');
      var h = el('div', 'display:flex;align-items:center;gap:6px;margin-bottom:6px;');
      h.appendChild(el('div', 'font-weight:700;color:var(--d-ink,#1e3a8a);flex:1;min-width:0;', title));
      if (right) h.appendChild(right);
      b.appendChild(h); return b;
    }

    function dl(name, rows) {
      var t = '\ufeff' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' }));
      a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    function csvBtn(label, fn) { var b = el('button', '', label, 'ch-btn sm'); b.type = 'button'; b.onclick = fn; return b; }
    /* 장기결석 기준: 가장 최근 지난 주일(오늘이 주일이면 오늘 포함). 아직 오지 않은 주일은 세지 않는다 */
    function lastSunday() { var d = new Date(); return addDays(sundayOf(fmt(d)), d.getDay() === 0 ? 0 : -7); }
    function absentWeeks(id, w) {
      w = w || wk;
      var cap = lastSunday(); if (w > cap) w = cap;
      var ws = Object.keys(att).filter(function (s) { return s <= w && !off[s] && att[s] && Object.keys(att[s]).length; }).sort().reverse(), n = 0;
      for (var i = 0; i < ws.length; i++) { if (att[ws[i]][id]) break; n++; }
      return n;
    }
    function telLinks(p, src) {
      var wrap = el('span'), num = String(p || '').replace(/[^0-9+]/g, '');
      wrap.appendChild(document.createTextNode(p + ' '));
      if (num) {
        var a = el('a', 'margin-right:6px;white-space:nowrap;', '📞 전화'); a.href = 'tel:' + num;
        var m = el('a', 'white-space:nowrap;', '💬 문자'); m.href = 'sms:' + num;
        wrap.appendChild(a); wrap.appendChild(m);
      }
      var b = phSrcBadge(src); if (b) wrap.appendChild(b);
      return wrap;
    }
    /* 보호자 부/모 한 줄: 👪 부 010-0000-0000 (번호를 누르면 바로 전화). 생기부에서 빌린 번호면 「생기부」 배지 */
    function parLine(label, num, src) {
      var d = el('div', '', undefined, 'ch-stu-meta ch-stu-par');
      d.appendChild(el('span', '', '👪 ' + label, 'lb'));
      var a = el('a', '', String(num)); a.href = 'tel:' + String(num).replace(/[^0-9+]/g, '');
      d.appendChild(document.createTextNode(' ')); d.appendChild(a);
      var b = phSrcBadge(src); if (b) d.appendChild(b);
      return d;
    }

    /* ---- 학생 개인 출석 달력 / 연간 통계 ---- */
    function overlay(w) {
      var ov = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);z-index:100001;display:flex;align-items:center;justify-content:center;padding:10px;');
      var bx = el('div', 'background:#fff;border-radius:14px;max-width:' + w + 'px;width:100%;max-height:92vh;overflow:auto;padding:14px;box-sizing:border-box;');
      ov.appendChild(bx);
      var api = { ov: ov, bx: bx };
      var gc = C.guardClose(ov, function () {
        if (api.beforeClose) { try { api.beforeClose(); } catch (e) {} }   /* 그 위에 뜬 두 번째 레이어(날짜 팝업) 정리 */
        if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.remove();
      });
      api.close = gc.close; api.reset = gc.reset;   /* reset: 저장 직후 닫기 확인창을 띄우지 않게 초기값을 다시 찍는다 */
      ov.onclick = function (e) { if (e.target === ov) api.close(); };
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, api.close);   /* 뒤로가기 → 이 창만 닫힘 */
      return api;
    }
    function recWeeks() { return Object.keys(att).filter(function (s) { return !off[s] && att[s] && Object.keys(att[s]).length; }).sort(); }
    // 올해 출석 기록이 있는 (제외일 아닌) 주를 한 번도 빠지지 않았으면 개근 중인 주 수, 아니면 0
    function streak(id) {
      var ys = wk.slice(0, 4), ws = recWeeks().filter(function (k) { return k <= wk && k.slice(0, 4) === ys && !away(id, k); });
      if (ws.length < 2) return 0;
      for (var i = 0; i < ws.length; i++) if (!att[ws[i]][id]) return 0;
      return ws.length;
    }
    /* 학생 한 명의 연도별(학년별) 누적 이력 — 그 해 출석률 · 달란트 적립/사용 (기록이 있는 해만, 최근 해부터) */
    function historyYears(id) {
      var ys = {};
      recWeeks().forEach(function (k) { ys[k.slice(0, 4)] = 1; });
      Object.keys(tal).forEach(function (k) { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) ys[k.slice(0, 4)] = 1; });
      useRecs(id).forEach(function (u2) { if (u2.d) ys[u2.d.slice(0, 4)] = 1; });
      return Object.keys(ys).filter(function (y) { return /^\d{4}$/.test(y); }).sort().reverse().map(function (y) {
        var wks = recWeeks().filter(function (k) { return k.slice(0, 4) === y && !away(id, k); });
        var p = wks.filter(function (k) { return att[k][id]; }).length;
        return { y: y, n: wks.length, att: p, rate: wks.length ? Math.round(p / wks.length * 100) : null, earn: earnSum(id, y + '-01-01', y + '-12-31'), use: useSum(id, y + '-01-01', y + '-12-31') };
      });
    }
    function showStu(id) {
      var s = stu[id], o = overlay(560), bx = o.bx, cm = new Date(); cm.setDate(1);
      /* 날짜 칸 탭 → 이 달력 위에 두 번째 레이어(그 학생·그날 출석 확인·수정 시트, #stuDayEdit)를 띄운다.
         · 출석: church_att_<div>/<주일>/<학생> = true (+ 달란트 출석 연동)
         · 결석: false 로 기록해 체크 기록이 없던 주일도 '결석'으로 남긴다 (+ 사유는 church_absn_)
         · 미체크(삭제): 출석·사유·달란트 출석을 모두 지운다
         · 뒤로가기·✕ → 이 시트만 닫고 달력은 유지, 「전체 출석체크로 열기 →」는 그 주일 출석체크로 이동 */
      var dayEl = null, dayDate = '';
      o.beforeClose = function () { closeDay(); };
      function dayRsn(d) { return ((rsn[d] || {})[id]) || ''; }
      function dayState(d) {
        if (att[d] && att[d][id]) return 'present';
        if (dayRsn(d)) return 'absent';
        if (att[d] && Object.keys(att[d]).length) return 'absent';
        return 'none';
      }
      function closeDay() {
        if (!dayEl) return;
        var e = dayEl; dayEl = null; dayDate = '';
        if (window.MH) { try { window.MH.close(e); } catch (er) {} }
        if (e.parentNode) e.parentNode.removeChild(e);
      }
      function refreshDayBody() {
        if (!dayEl) return;
        var host = dayEl.querySelector('#stuDayBody');
        if (host) { host.textContent = ''; host.appendChild(dayBody()); }
      }
      function refreshAfterDay() {
        paint();           /* 달력·연도 요약 즉시 갱신 */
        refreshDayBody();  /* 열린 시트의 현재 상태 갱신 */
        draw();            /* 뒤의 출석현황·출석체크 통계도 즉시 갱신 */
      }
      function dayBody() {
        var d = dayDate, box = el('div');
        if (!d) return box;
        var who = el('div', 'display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:6px;');
        who.appendChild(el('b', 'font-size:18px;color:#0f172a;', s.name));
        who.appendChild(el('span', 'font-size:13px;color:#64748b;', nice(d)));
        box.appendChild(who);
        if (off[d]) box.appendChild(el('div', 'margin:4px 0;padding:6px 10px;background:#f1f5f9;border-radius:8px;font-size:12.5px;color:#475569;', '🚫 출석 제외일' + (off[d] !== true ? ' · ' + off[d] : '') + ' — 출석 집계에서 빠집니다.'));
        if (away(id, d)) box.appendChild(el('div', 'margin:4px 0;padding:6px 10px;background:#fffbeb;border-radius:8px;font-size:12.5px;color:#b45309;', '💤 장기결석 (' + (s.lta || '') + '부터) — 출석 집계에서 빠집니다.'));
        var stt = dayState(d), canPerm = editPerm(id);
        var dlk = attLockState(d), dlocked = !!dlk;
        var cur = el('div', 'display:flex;align-items:center;gap:8px;margin:8px 0 4px;');
        cur.appendChild(el('span', 'font-size:12.5px;color:#64748b;font-weight:700;', '현재 상태'));
        var pill = el('span', 'padding:3px 11px;border-radius:999px;font-size:13px;font-weight:800;color:#fff;background:' + (stt === 'present' ? '#16a34a' : stt === 'absent' ? '#dc2626' : '#94a3b8') + ';', stt === 'present' ? '✅ 출석' : stt === 'absent' ? '❌ 결석' : '– 미체크');
        pill.id = 'stuDayStatusPill';
        cur.appendChild(pill);
        box.appendChild(cur);
        var rsnV = dayRsn(d);
        if (!canPerm) {
          box.appendChild(el('div', 'margin:4px 0 8px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#475569;', '사유: ' + (rsnV || '—')));
          box.appendChild(el('div', 'margin:8px 0;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12.5px;color:#64748b;', '🔒 출석 수정은 담당 반 교사·관리자만 할 수 있습니다.'));
        } else if (dlocked) {
          /* 1226-29: 미래 날·하루 지난 날은 잠김 — 그 날 00:00 에 자동으로 열리거나 🔒 잠금 풀기로 연다 */
          var dlb = el('div', 'margin:6px 0 8px;padding:8px 10px;border-radius:10px;background:#fef3c7;border:1px solid #fcd34d;font-size:12.5px;color:#92400e;font-weight:700;line-height:1.45;', undefined, 'ch-att-lock ch-studay-lock ' + dlk);
          dlb.appendChild(el('div', '', dlk === 'future' ? '🔒 아직 오지 않은 날짜라 학생 출석을 체크할 수 없습니다' : '🔒 하루 지난 날짜라 잠겨 있습니다'));
          dlb.appendChild(el('div', 'font-weight:600;margin-top:2px;', dlk === 'future' ? nice(d) + '이(가) 되면 자정이 지나 자동으로 열립니다' : '당일(오늘)만 바로 체크 · 수정하려면 🔒 잠금 풀기'));
          if (dlk === 'past') {
            var dul = el('button', '', '🔒 잠금 풀기', 'ch-btn sm ch-att-unlock'); dul.type = 'button'; dul.id = 'stuDayUnlock';
            dul.style.cssText = 'margin-top:6px;';
            dul.onclick = function () { attUnlocked[d] = true; refreshAfterDay(); };
            dlb.appendChild(dul);
          }
          box.appendChild(dlb);
          if (rsnV) box.appendChild(el('div', 'margin:4px 0 8px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#475569;', '사유: ' + rsnV));
        } else {
          if (attUnlocked[d]) {
            var dlr = el('div', 'margin:6px 0 8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;', undefined, 'ch-att-lock open ch-studay-lock');
            dlr.appendChild(el('span', 'flex:1;min-width:0;font-size:12.5px;color:#166534;font-weight:700;', '🔓 잠금을 풀었습니다 — 이 날짜를 수정할 수 있습니다'));
            var drl = el('button', '', '🔒 다시 잠그기', 'ch-btn sm ch-att-relock ch-studay-relock'); drl.type = 'button';
            drl.onclick = function () { delete attUnlocked[d]; refreshAfterDay(); };
            dlr.appendChild(drl); box.appendChild(dlr);
          }
          var btns = el('div', '', undefined, 'ch-studay-btns');
          [['present', '✅ 출석', 'on-p'], ['absent', '❌ 결석', 'on-a'], ['none', '미체크(삭제)', 'on-n']].forEach(function (b) {
            var bt = el('button', '', b[1], (stt === b[0] ? b[2] : ''));
            bt.type = 'button'; bt.id = 'stuDaySt_' + b[0]; bt.setAttribute('data-st', b[0]);
            if (stt === b[0]) bt.setAttribute('aria-pressed', 'true');
            bt.onclick = function () {
              if (b[0] === stt) { refreshDayBody(); return; }   /* 이미 그 상태 */
              daySaveStatus(b[0]);
            };
            btns.appendChild(bt);
          });
          box.appendChild(btns);
          if (stt === 'absent') {
            box.appendChild(el('div', 'font-size:12.5px;font-weight:700;color:#475569;margin:2px 0 4px;', '결석 사유'));
            var chips = el('div', '', undefined, 'ch-studay-chips');
            ['감기·병원', '여행', '가족 일정', '수련회'].forEach(function (w) {
              var ch = el('button', '', w, rsnV === w ? 'on' : ''); ch.type = 'button';
              ch.onclick = function () {
                var inp0 = document.querySelector('#stuDayReason'); if (inp0) inp0.value = w;
                saveDayReason(w);
              };
              chips.appendChild(ch);
            });
            box.appendChild(chips);
            var row = el('div', '', undefined, 'ch-studay-reason-row');
            var inp = el('input', '', undefined, 'ch-input'); inp.id = 'stuDayReason'; inp.type = 'text'; inp.maxLength = 80;
            inp.placeholder = '사유 입력 (예: 감기, 여행, 개인 사정)'; inp.value = rsnV;
            inp.onchange = function () { saveDayReason(inp.value); };
            inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } };
            var sv = el('button', '', '저장', 'ch-btn sm'); sv.type = 'button'; sv.id = 'stuDayReasonSave';
            sv.onclick = function () { saveDayReason(inp.value); };
            row.appendChild(inp); row.appendChild(sv);
            box.appendChild(row);
            box.appendChild(el('div', 'font-size:11.5px;color:#94a3b8;margin-top:3px;', '비워 두면 사유 없이 결석으로 저장됩니다.'));
          } else if (stt === 'present') {
            box.appendChild(el('div', 'font-size:12px;color:#64748b;margin:4px 0;', '출석으로 기록되어 있습니다. 결석으로 바꾸면 사유를 남길 수 있습니다.'));
          } else {
            box.appendChild(el('div', 'font-size:12px;color:#64748b;margin:4px 0;', '이 주일은 아직 출석 기록이 없습니다. 출석·결석을 누르면 바로 저장됩니다.'));
          }
        }
        var foot = el('div', 'margin-top:12px;padding-top:8px;border-top:1px solid #e2e8f0;display:flex;justify-content:center;');
        var lnk = el('button', '', '전체 출석체크로 열기 →', 'ch-studay-link');
        lnk.type = 'button'; lnk.id = 'stuDayOpenCheck'; lnk.onclick = openDayInCheck;
        foot.appendChild(lnk); box.appendChild(foot);
        return box;
      }
      function openDay(k) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(k))) return;
        dayDate = k;
        if (!dayEl) {
          dayEl = el('div', '', undefined, 'ch-studay-bg');
          dayEl.id = 'stuDayEdit';
          dayEl.onclick = function (e) { if (e.target === dayEl) closeDay(); };
          var sheet = el('div', '', undefined, 'ch-studay-box');
          sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', '출석 확인·수정');
          var hd = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:4px;');
          hd.appendChild(el('div', 'flex:1;font-size:15px;font-weight:800;color:#1e3a8a;', '출석 확인 · 수정'));
          var xb = el('button', '', '✕', 'ch-studay-x'); xb.type = 'button'; xb.id = 'stuDayCloseBtn'; xb.setAttribute('aria-label', '닫기');
          xb.onclick = closeDay; hd.appendChild(xb);
          sheet.appendChild(hd);
          var host = el('div'); host.id = 'stuDayBody';
          sheet.appendChild(host);
          dayEl.appendChild(sheet);
          document.body.appendChild(dayEl);
          if (window.MH) window.MH.open(dayEl, closeDay);
        }
        refreshDayBody();
      }
      function daySaveStatus(st) {
        if (!editPerm(id) || !dayDate) return;
        if (attLockState(dayDate)) return;   /* 1226-29: 잠긴 날짜는 저장하지 않는다 */
        var d = dayDate;
        (att[d] = att[d] || {});
        if (st === 'present') {
          attTalSync(d, id, true);      /* 출석 + 사유 삭제 + 달란트 「출석」 지급 (1226-29 양방향 연동) */
        } else if (st === 'absent') {
          att[d][id] = false;           /* 명시적 결석: 체크 기록 없는 주일도 '결석'으로 남는다 */
          C.queuedReq(AP + '/' + d + '/' + id, 'PUT', false).catch(function () { load(); });
          talAttSet(d, id, false);      /* 결석 → 달란트 「출석」 해제 */
        } else if (st === 'none') {
          delete att[d][id];
          C.queuedReq(AP + '/' + d + '/' + id, 'DELETE').catch(function () { load(); });
          talAttSet(d, id, false);      /* 미체크 → 달란트 「출석」 해제 */
          if ((rsn[d] || {})[id]) { delete rsn[d][id]; C.queuedReq(RP + '/' + d + '/' + id, 'DELETE').catch(function () { load(); }); }
        } else return;
        refreshAfterDay();
      }
      function saveDayReason(val) {
        if (!editPerm(id) || !dayDate) return false;
        if (attLockState(dayDate)) return false;   /* 1226-28: 잠긴 날짜는 사유도 고치지 않는다 */
        if (dayState(dayDate) !== 'absent') return false;
        var d = dayDate, v = String(val == null ? '' : val).trim().slice(0, 80), curR = dayRsn(d);
        if (v === curR) return true;
        rsn[d] = rsn[d] || {};
        if (v) rsn[d][id] = v; else delete rsn[d][id];
        (v ? C.queuedReq(RP + '/' + d + '/' + id, 'PUT', v) : C.queuedReq(RP + '/' + d + '/' + id, 'DELETE')).catch(function () { load(); });
        paint();
        refreshDayBody();
        return true;
      }
      function openDayInCheck() {
        if (!dayDate) return;
        var d = dayDate;
        closeDay();
        o.close();
        hitId = id;
        jumpAtt(d);
      }
      function paint() {
        var scy = bx.scrollTop;
        bx.textContent = '';
        var hd = el('div', 'display:flex;align-items:center;gap:8px;');
        hd.appendChild(el('b', 'flex:1;font-size:18px;', s.name));
        var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { o.close(); }; hd.appendChild(cl);
        bx.appendChild(hd);
        var sub = el('div', 'font-size:13px;color:#64748b;margin:2px 0 6px;');
        var cl2 = stuCls(id), tns = stuTeachers(id);
        if (cl2) sub.appendChild(document.createTextNode(cl2));
        if (cl2 && tns.length) sub.appendChild(document.createTextNode(' · '));
        tns.forEach(function (n, i) { if (i) sub.appendChild(document.createTextNode(', ')); sub.appendChild(C.nameEl(n)); });
        bx.appendChild(sub);
        var pg = el('div', 'margin-bottom:6px;');
        var pv = stuPhoneView(id);   /* 1226-15: 비어 있으면 생활기록부 부·모·보호자 번호를 빌려 표시 */
        if (pv.fphone.v) { var pf = el('div'); pf.appendChild(document.createTextNode('👪 부 ')); pf.appendChild(telLinks(pv.fphone.v, pv.fphone.src)); pg.appendChild(pf); }
        if (pv.mphone.v) { var pm = el('div'); pm.appendChild(document.createTextNode('👪 모 ')); pm.appendChild(telLinks(pv.mphone.v, pv.mphone.src)); pg.appendChild(pm); }
        if (pv.guardian.v) { var pg0 = el('div'); pg0.appendChild(document.createTextNode('👪 보호자 ')); pg0.appendChild(telLinks(pv.guardian.v, pv.guardian.src)); pg.appendChild(pg0); }
        if (pv.phone.v) { var ps = el('div'); ps.appendChild(document.createTextNode('📞 본인 ')); ps.appendChild(telLinks(pv.phone.v, pv.phone.src)); pg.appendChild(ps); }
        if (pg.childNodes.length) bx.appendChild(pg);
        var rw = recWeeks().filter(function (k) { return !away(id, k); }), yr = cm.getFullYear();
        var py = rw.filter(function (k) { return k.slice(0, 4) === String(yr); }), pp = py.filter(function (k) { return att[k][id]; }).length;
        var ab = absentWeeks(id);
        bx.appendChild(el('div', 'font-size:13px;margin-bottom:6px;', yr + '년 출석 ' + pp + '/' + py.length + '회' + (py.length ? ' (' + Math.round(pp / py.length * 100) + '%)' : '') + (ab >= 3 ? '  ❗ ' + ab + '주 연속 결석' : '')));
        if (s.lta) bx.appendChild(el('div', 'font-size:12px;color:#b45309;', '💤 장기 결석 ' + s.lta + '부터'));
        /* 연도별 누적 이력 (출석률 · 달란트 적립/사용) — 기록이 없으면 안내 */
        var hy = historyYears(id);
        var hb = el('div', 'margin:6px 0 8px;border:1px solid #e2e8f0;border-radius:10px;padding:6px 8px;background:#fff;');
        hb.appendChild(el('div', 'font-size:12.5px;font-weight:700;color:#334155;margin-bottom:3px;', '📈 연도별 누적 이력'));
        if (!hy.length) hb.appendChild(el('div', 'font-size:12px;color:#94a3b8;', '과거 기록이 없습니다. 출석·달란트가 쌓이면 해마다 여기에 보입니다.'));
        else {
          var ht = el('table', 'width:100%;border-collapse:collapse;font-size:12.5px;');
          var hr2 = el('tr');
          ['연도', '출석', '출석률', '달란트'].forEach(function (h) { hr2.appendChild(el('th', 'text-align:left;padding:3px 4px;color:#475569;font-size:11.5px;border-bottom:1px solid #e2e8f0;', h)); });
          ht.appendChild(hr2);
          hy.forEach(function (y) {
            var tr = el('tr');
            tr.appendChild(el('td', 'padding:3px 4px;font-weight:700;white-space:nowrap;', y.y + '년'));
            tr.appendChild(el('td', 'padding:3px 4px;white-space:nowrap;', y.att + '/' + y.n + '회'));
            tr.appendChild(el('td', 'padding:3px 4px;font-weight:700;white-space:nowrap;color:' + rateInk(y.rate) + ';', y.rate == null ? '–' : y.rate + '%'));
            tr.appendChild(el('td', 'padding:3px 4px;', '적립 ' + y.earn + ' · 사용 ' + y.use + ' · 잔액 ' + (y.earn - y.use)));
            ht.appendChild(tr);
          });
          hb.appendChild(ht);
          hb.appendChild(el('div', 'font-size:11px;color:#94a3b8;margin-top:3px;', '출석률은 그 해 출석 대상 주일 기준입니다.'));
        }
        bx.appendChild(hb);
        var nv = el('div', 'display:flex;align-items:center;justify-content:space-between;margin:6px 0;');
        var pv = el('button', '', '◀', 'ch-btn sm'), nx = el('button', '', '▶', 'ch-btn sm'); pv.type = nx.type = 'button';
        pv.onclick = function () { cm.setFullYear(cm.getFullYear() - 1); paint(); }; nx.onclick = function () { cm.setFullYear(cm.getFullYear() + 1); paint(); };
        nv.appendChild(pv); nv.appendChild(el('b', '', cm.getFullYear() + '년 (일요일만)')); nv.appendChild(nx); bx.appendChild(nv);
        var notes = [], yg = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;');
        for (var mo = 0; mo < 12; mo++) {
          var mc = el('div', 'border:1px solid #e2e8f0;border-radius:8px;padding:4px 6px;');
          mc.appendChild(el('div', 'font-size:12px;font-weight:700;color:#475569;margin-bottom:3px;', (mo + 1) + '월'));
          var mr = el('div', 'display:flex;gap:3px;flex-wrap:wrap;');
          var lastD = new Date(cm.getFullYear(), mo + 1, 0).getDate();
          for (var d = 1; d <= lastD; d++) {
            var dt = new Date(cm.getFullYear(), mo, d); if (dt.getDay() !== 0) continue;
            var k = fmt(dt), mark = '', bg = '#fff', bd = '#e2e8f0', rec = att[k] && Object.keys(att[k]).length;
            if (off[k]) { mark = '🚫'; bg = '#f1f5f9'; if (off[k] !== true) notes.push(short(k) + ' 제외: ' + off[k]); }
            else if (away(id, k)) { mark = '💤'; bg = '#f1f5f9'; }
            else if (att[k] && att[k][id]) { mark = '✅'; bg = '#f0fdf4'; bd = '#16a34a'; }
            else if (rec) { mark = '❌'; bg = '#fef2f2'; bd = '#fca5a5'; var r = (rsn[k] || {})[id]; if (r) notes.push(short(k) + ' ' + r); }
            var c = el('button', 'width:26px;height:36px;padding:1px 0 0;border:1px solid ' + bd + ';background:' + bg + ';border-radius:5px;font-size:10px;color:#64748b;text-align:center;box-sizing:border-box;line-height:1.2;cursor:pointer;font-family:inherit;', undefined, 'ch-stu-cal-cell');
            c.type = 'button';
            c.setAttribute('data-date', k);
            c.title = nice(k) + (editPerm(id) ? ' 출석 확인·수정' : ' 출석 확인');
            c.setAttribute('aria-label', nice(k) + ' ' + (mark === '✅' ? '출석' : mark === '❌' ? '불참' : mark === '💤' ? '장기결석' : mark === '🚫' ? '제외' : '기록 없음') + (editPerm(id) ? ' · 눌러서 수정' : ' · 눌러서 확인'));
            c.appendChild(el('span', 'display:block;', String(d))); c.appendChild(el('span', 'display:block;font-size:13px;line-height:1.1;', mark));
            /* 날짜를 누르면 그 학생·그 날 출석 확인·수정 팝업(두 번째 레이어) — 수정 권한이 없으면 확인 전용 */
            c.onclick = (function (day) { return function () { openDay(day); }; })(k);
            mr.appendChild(c);
          }
          mc.appendChild(mr); yg.appendChild(mc);
        }
        bx.appendChild(yg);
        bx.appendChild(el('div', 'font-size:11px;color:#94a3b8;margin-top:6px;', '✅ 출석 · ❌ 불참 · 💤 장기결석 · 🚫 제외 — 날짜를 누르면 그 날 출석을 ' + (editPerm(id) ? '확인·수정합니다' : '확인합니다')));
        if (notes.length) bx.appendChild(el('div', 'margin-top:6px;font-size:12px;color:#b45309;white-space:pre-wrap;', '불참/제외 사유\n' + notes.join('\n')));
        bx.scrollTop = scy;
      }
      paint();
    }
    function showReport(year) {
      var o = overlay(720), bx = o.bx, ys = String(year);
      var wks = recWeeks().filter(function (k) { return k.slice(0, 4) === ys; });
      var ids = allIds().sort(function (a, b) { return (stu[a].grade || '').localeCompare(stu[b].grade || '', 'ko', { numeric: true }) || sortAge(a, b); });
      var rows = ids.map(function (id) {
        var el2 = wks.filter(function (k) { return !away(id, k); }), p = el2.filter(function (k) { return att[k][id]; }).length, t = 0;
        Object.keys(tal).forEach(function (k) { if (k.slice(0, 4) === ys) cats.forEach(function (c) { t += tv(k, id, c.k); }); });
        return { id: id, n: el2.length, p: p, rate: el2.length ? p / el2.length : 0, t: t };
      });
      var hd = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:8px;');
      hd.appendChild(el('b', 'flex:1;font-size:18px;', '📊 ' + year + '년 ' + NAMES[div] + ' 통계 리포트'));
      var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { o.close(); }; hd.appendChild(cl); bx.appendChild(hd);
      if (!wks.length) { bx.appendChild(el('div', 'color:#94a3b8;padding:10px;', '이 해의 출석 기록이 없습니다.')); return; }
      var sums = wks.map(function (k) { return ids.filter(function (id) { return att[k][id] && !away(id, k); }).length; });
      var tot = sums.reduce(function (a, b) { return a + b; }, 0), mxI = sums.indexOf(Math.max.apply(null, sums)), mnI = sums.indexOf(Math.min.apply(null, sums));
      var sec = section('요약');
      sec.appendChild(el('div', 'font-size:13px;line-height:1.7;white-space:pre-wrap;', '출석 체크한 주일 ' + wks.length + '회 · 주일 평균 ' + (tot / wks.length).toFixed(1) + '명\n최다 ' + sums[mxI] + '명 (' + short(wks[mxI]) + ') · 최소 ' + sums[mnI] + '명 (' + short(wks[mnI]) + ')\n달란트 총 지급 ' + rows.reduce(function (a, r) { return a + r.t; }, 0) + '개'));
      bx.appendChild(sec);
      var full = rows.filter(function (r) { return r.n >= 1 && r.p === r.n; });
      var s2 = section('🏅 개근 (' + full.length + '명)');
      s2.appendChild(el('div', 'font-size:13px;', full.length ? full.map(function (r) { return stu[r.id].name; }).join(', ') : '없음')); bx.appendChild(s2);
      var tp = rows.slice().sort(function (a, b) { return b.p - a.p || b.t - a.t; }).slice(0, 5), tt = rows.slice().sort(function (a, b) { return b.t - a.t; }).slice(0, 5);
      var s3 = section('🏆 출석 TOP5 / 달란트 TOP5');
      s3.appendChild(el('div', 'font-size:13px;line-height:1.7;white-space:pre-wrap;', '출석: ' + tp.map(function (r, i) { return (i + 1) + '. ' + stu[r.id].name + ' ' + r.p + '회'; }).join(' · ') + '\n달란트: ' + tt.map(function (r, i) { return (i + 1) + '. ' + stu[r.id].name + ' ' + r.t + '개'; }).join(' · '))); bx.appendChild(s3);
      var tb = el('table', 'width:100%;border-collapse:collapse;font-size:13px;'), th = 'border:1px solid #cbd5e1;padding:4px 6px;background:var(--d-head,#e0e7ff);', td = 'border:1px solid #e2e8f0;padding:4px 6px;';
      var hr = el('tr'); ['이름', '학년/반', '출석', '출석률', '달란트'].forEach(function (h) { hr.appendChild(el('th', th, h)); }); tb.appendChild(hr);
      rows.forEach(function (r) {
        var tr = el('tr'); [stu[r.id].name, stu[r.id].grade || '', r.p + '/' + r.n, Math.round(r.rate * 100) + '%', r.t].forEach(function (v) { tr.appendChild(el('td', td, String(v))); }); tb.appendChild(tr);
      });
      var tw = el('div', 'overflow:auto;margin-top:8px;'); tw.appendChild(tb); bx.appendChild(tw);
      var dlb = csvBtn('⬇ 받기', function () {
        dl(NAMES[div] + '_통계_' + year + '.csv', [['이름', '학년/반', '담당 교사', '출석 횟수', '대상 주일', '출석률(%)', '개근', '달란트']].concat(rows.map(function (r) { return [stu[r.id].name, stu[r.id].grade || '', stu[r.id].teacher || '', r.p, r.n, Math.round(r.rate * 100), r.n >= 1 && r.p === r.n ? 'O' : '', r.t]; })));
      });
      dlb.style.marginTop = '10px'; bx.appendChild(dlb);
    }
    /* ---- 출석 ---- */
    /* 달란트 '출석' 항목 점수 (항목 설정의 출석 값, 비어 있으면 1) */
    function attVal() {
      for (var i = 0; i < cats.length; i++) if (cats[i].k === 'att') return cats[i].v == null ? 1 : cats[i].v;
      return 1;
    }
    /* 출석체크 저장 (로컬 반영 + 서버) — 한 주는 '그 주가 끝나는 주일' 키로 저장한다 */
    function attSet(d, id, on) {
      var p = AP + '/' + d + '/' + id;
      (att[d] = att[d] || {});
      if (on) {
        att[d][id] = true;
        if ((rsn[d] || {})[id]) { delete rsn[d][id]; C.queuedReq(RP + '/' + d + '/' + id, 'DELETE').catch(function () {}); }
      } else delete att[d][id];
      return (on ? C.queuedReq(p, 'PUT', true) : C.queuedReq(p, 'DELETE')).catch(function () { load(); });
    }
    /* 달란트 '출석' 항목 저장 (로컬 반영 + 서버) — v 를 주면 그 값, 없으면 항목 설정값(attVal), 0·빈값이면 해제.
       달란트 쪽의 「출석」(att) 키 하나만 쓴다 — 다른 항목(머릿돌·암송·헌금·아침미션·노래·기타·비고)은 건드리지 않는다. */
    function talAttSet(d, id, on, v) {
      var p = TP + '/' + d + '/' + id + '/att';
      var val = on ? ((v == null || v === '') ? attVal() : v) : 0;
      (tal[d] = tal[d] || {}); (tal[d][id] = tal[d][id] || {});
      if (val) tal[d][id].att = val; else delete tal[d][id].att;
      return (val ? C.queuedReq(p, 'PUT', val) : C.queuedReq(p, 'DELETE')).catch(function () { load(); });
    }
    /* 1226-29: 출석체크 ↔ 출석 달란트 양방향 자동 연동 — 이 헬퍼 하나가 유일한 통로다.
       · 방향 A(출석 → 달란트): 출석을 체크하면 같은 날짜 달란트 「출석」도 지급, 해제하면 함께 해제.
       · 방향 B(달란트 → 출석): 달란트 「출석」을 지급하면 같은 날짜 학생 출석도 출석, 해제하면 함께 미체크.
       · 달란트는 「출석」(att) 항목만 바뀐다 — 다른 달란트 항목은 절대 건드리지 않는다.
       · attTalBusy 로 재진입을 막아 서로를 다시 부르는 무한 루프 0 · 같은 경로를 두 번 쓰지 않는다.
       · 잠금: 부르는 쪽(출석체크 탭·달란트 지급 탭·개인 달력)이 각자 잠금을 먼저 확인한 뒤에만 불린다.
         그래서 잠긴 날짜에서 자동 연동으로 잠금을 우회해 쓰는 일은 없다. */
    var attTalBusy = false;
    function attTalSync(d, id, on, talV) {
      if (attTalBusy) return false;
      attTalBusy = true;
      try {
        attSet(d, id, on);
        talAttSet(d, id, on, talV);
      } finally { attTalBusy = false; }
      return true;
    }
    function setAtt(id, on) {
      if (!editPerm(id)) return;   /* 다른 반 학생은 보기만 — 출석 체크 불가 */
      if (attLockState(wk)) return;   /* 1226-29: 미래 날·하루 지난 날은 체크하지 않는다 */
      attTalSync(wk, id, on);        /* 출석체크 → 달란트 출석 양방향 연동 */
      draw();
    }
    /* ---- 출석현황 (기간·학년 필터 · 출석률 요약 · 추이 · 학생별 표 · 사유/장기결석) ---- */
    /* 기간: 연간(cMode 'y') · 반기('h') · 분기('q') · 월('m') — 상단 필터에서 고른다 */
    function statRange() {
      if (cMode === 'm') return [new Date(cYear, cM - 1, 1), new Date(cYear, cM, 0)];
      if (cMode === 'h') return [new Date(cYear, (cH - 1) * 6, 1), new Date(cYear, cH * 6, 0)];
      if (cMode === 'q') return [new Date(cYear, (cQ - 1) * 3, 1), new Date(cYear, cQ * 3, 0)];
      return [new Date(cYear, 0, 1), new Date(cYear, 11, 31)];
    }
    function statLabel() {
      if (cMode === 'm') return cYear + '년 ' + cM + '월';
      if (cMode === 'h') return cYear + '년 ' + (cH === 1 ? '상반기' : '하반기');
      if (cMode === 'q') return cYear + '년 ' + cQ + '분기';
      return cYear + '년';
    }
    function statShift(n) {
      if (cMode === 'y') cYear += n;
      else if (cMode === 'h') { cH += n; if (cH < 1) { cH = 2; cYear--; } else if (cH > 2) { cH = 1; cYear++; } }
      else if (cMode === 'm') { cM += n; if (cM < 1) { cM = 12; cYear--; } else if (cM > 12) { cM = 1; cYear++; } }
      else { cQ += n; if (cQ < 1) { cQ = 4; cYear--; } else if (cQ > 4) { cQ = 1; cYear++; } }
      draw();
    }
    /* 기간 안에서 출석체크가 된 (출석 제외일이 아닌) 주일들 */
    function statWeeks() {
      var r = statRange(), a = fmt(r[0]), b = fmt(r[1]);
      return recWeeks().filter(function (s) { return s >= a && s <= b; });
    }
    /* 장기 결석 계산 기준: 오늘(이번 주일)에 기록이 있으면 오늘, 없으면 최근 기록 주일 */
    function statRef() {
      var today = lastSunday(), ws = recWeeks(), past = ws.filter(function (s) { return s <= today; });
      return past.length ? past[past.length - 1] : (ws.length ? ws[ws.length - 1] : wk);
    }
    function stuStat(id, wks) {
      var t = wks.filter(function (k) { return !away(id, k); });
      var p = t.filter(function (k) { return att[k][id]; }).length;
      return { t: t.length, p: p, a: t.length - p, rate: t.length ? Math.round(p / t.length * 100) : null };
    }
    function rateInk(r) { return r == null ? '#94a3b8' : r >= 80 ? '#15803d' : r >= 50 ? '#b45309' : '#b91c1c'; }
    /* 이번 주일(w) 기준 출석 입력이 아직 없는 반 목록 — 학생은 있는데 출석·사유·달란트 출석이 하나도 없는 반 */
    function missingClasses(w) {
      if (!C.cls) return [];
      var out = [];
      C.cls.list(classes, div).forEach(function (c) {
        var ids = allIds().filter(function (id) { return C.cls.ofStudent(classes, stu[id], div) === c.cid; });
        if (!ids.length) return;
        var any = ids.some(function (id) {
          return Object.prototype.hasOwnProperty.call(att[w] || {}, id) || !!((rsn[w] || {})[id]) || !!(((tal[w] || {})[id] || {}).att);
        });
        if (!any) out.push({ cid: c.cid, name: C.cls.shortName(c), n: ids.length });
      });
      return out;
    }
    /* 개인 달력·출석현황에서 날짜를 누르면 그 주일 출석체크로 이동 (달란트 「수정」과 같은 방식) */
    function jumpAtt(day) {
      wk = sundayOf(day);
      var jid = hitId || (jumpTo && jumpTo.id) || '';
      setTab('att'); showSet = false;
      jumpTo = { s: wk, id: jid };
      draw();
    }
    function drawStat() {
      var wks = statWeeks(), ids = visible();
      var rows = ids.map(function (id) { return { id: id, r: stuStat(id, wks) }; });
      var totT = 0, totP = 0;
      rows.forEach(function (x) { totT += x.r.t; totP += x.r.p; });
      var rate = totT ? Math.round(totP / totT * 100) : 0;

      var sum = section('📊 ' + statLabel() + ' ' + NAMES[div] + ' 출석 현황' + (fLabel() ? ' · ' + fLabel() : ''));
      sum.className += ' ch-sum-card ch-stat-sum';
      sum.appendChild(el('div', 'font-size:24px;font-weight:800;color:var(--d-ink2,#1d4ed8);line-height:1.1;', '출석률 ' + rate + '%'));
      sum.appendChild(el('div', 'font-size:13px;color:#475569;margin-top:1px;', '체크한 주일 ' + wks.length + '회 · 출석 ' + totP + ' / 대상 ' + totT + ' · 학생 ' + rows.length + '명'));
      sum.appendChild(el('div', '', '제외일·장기결석은 대상에서 제외', 'ch-sum-cap'));
      var acts = el('div', '', undefined, 'ch-stat-acts');
      acts.appendChild(csvBtn('⬇ 출석기록', function () {
        var r = statRange(), out = [['날짜', '요일', '이름', '학년/반', '담당 교사', '상태', '결석 사유']];
        wks.forEach(function (k) {
          ids.forEach(function (id) {
            var aw = away(id, k), on = att[k][id], why = ((rsn[k] || {})[id]) || '';
            out.push([k, DOW[parse(k).getDay()], stu[id].name, stu[id].grade || '', stu[id].teacher || '', aw ? '장기결석' : (on ? '출석' : '결석'), aw ? '' : why]);
          });
        });
        dl(NAMES[div] + '_출석기록_' + fmt(r[0]) + '~' + fmt(r[1]) + '.csv', out);
      }));
      acts.appendChild(csvBtn('⬇ 학생통계', function () {
        var r = statRange();
        dl(NAMES[div] + '_출석통계_' + fmt(r[0]) + '~' + fmt(r[1]) + '.csv',
          [['이름', '학년/반', '담당 교사', '출석', '결석', '대상 주일', '출석률(%)']].concat(rows.map(function (x) {
            return [stu[x.id].name, stu[x.id].grade || '', stu[x.id].teacher || '', x.r.p, x.r.a, x.r.t, x.r.rate == null ? '' : x.r.rate];
          })));
      }));
      acts.appendChild(csvBtn('📊 리포트', function () { showReport(cYear); }));
      sum.appendChild(acts);
      main.appendChild(sum);

      /* 이번 주일 출석 입력이 안 된 반 — 기본은 접힘(▾), 헤더를 누르면 미입력 반 안내와 반 버튼이 펼쳐진다 */
      if (C.cls) {
        var miss = missingClasses(wk), allCls = C.cls.list(classes, div).filter(function (c) {
          return allIds().some(function (id) { return C.cls.ofStudent(classes, stu[id], div) === c.cid; });
        });
        if (allCls.length) {
          var mrt = el('div', 'display:inline-flex;align-items:center;gap:4px;flex:0 0 auto;');
          mrt.appendChild(el('span', 'font-size:11.5px;color:#64748b;font-weight:600;', miss.length ? '미입력 ' + miss.length + '반' : '모두 입력됨'));
          var mtg = el('button', '', missOpen ? '▴' : '▾', 'ch-btn sm ch-miss-tg'); mtg.type = 'button';
          mtg.title = missOpen ? '출석 입력 현황 접기' : '출석 입력 현황 펼치기';
          mtg.setAttribute('aria-expanded', missOpen ? 'true' : 'false');
          mtg.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); missOpen = !missOpen; draw(); };
          mrt.appendChild(mtg);
          var mb = section('📌 출석 입력 · ' + short(wk) + ' 주일', mrt);
          mb.className += ' ch-miss-card' + (missOpen ? ' open' : '');
          var mh = mb.firstChild; mh.className += ' ch-miss-hd'; mh.title = missOpen ? '접기' : '펼치기';
          mh.onclick = function () { missOpen = !missOpen; draw(); };
          if (missOpen) {
            if (!miss.length) {
              mb.appendChild(el('div', 'font-size:12.5px;color:#15803d;font-weight:700;', '모든 반의 출석이 입력되었습니다 ✅'));
            } else {
              mb.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin:-2px 0 5px;', '출석체크가 아직 입력되지 않은 반입니다. 반 이름을 누르면 그 반 출석으로 바로 갑니다.'));
              var chb = el('div', 'display:flex;flex-wrap:wrap;gap:6px;');
              miss.forEach(function (m) {
                var bb = el('button', '', '🏫 ' + m.name + ' (' + m.n + '명)', 'ch-btn sm'); bb.type = 'button';
                bb.title = m.name + ' 출석체크로 이동';
                bb.onclick = function () {
                  setTab('att');
                  fPick = 'c:' + m.cid; fPickTouched = true; bulkOpen = false; jumpTo = null; hitId = ''; draw();
                };
                chb.appendChild(bb);
              });
              mb.appendChild(chb);
            }
          }
          main.appendChild(mb);
        }
      }

      /* 추이: 연간·반기이면 월별, 분기·월이면 주일별 */
      var isMonth = cMode === 'y' || cMode === 'h';
      var g1 = section('📈 출석 추이 · ' + (isMonth ? '월별' : '주별'));
      function cntOn(k) { var n = 0; ids.forEach(function (id) { if (!away(id, k) && att[k][id]) n++; }); return n; }
      function tgtOn(k) { var n = 0; ids.forEach(function (id) { if (!away(id, k)) n++; }); return n; }
      var items = [], mx = 1;
      if (isMonth) {
        var mStart = cMode === 'h' ? (cH - 1) * 6 : 0, mN = cMode === 'h' ? 6 : 12;
        for (var m = 0; m < mN; m++) items.push({ l: (mStart + m + 1) + '월', v: 0, t: 0 });
        wks.forEach(function (k) { var it = items[parse(k).getMonth() - mStart]; if (it) { it.v += cntOn(k); it.t += tgtOn(k); } });
      } else {
        wks.forEach(function (k) { items.push({ l: short(k), v: cntOn(k), t: tgtOn(k), cur: k === wk }); });
      }
      var sumV = 0, sumT = 0;
      items.forEach(function (it) {
        mx = Math.max(mx, it.v); sumV += it.v; sumT += it.t;
        it.title = it.l + ' · 출석 ' + it.v + (isMonth ? '명 합계' : '/' + it.t + '명') + (it.t ? ' (' + Math.round(it.v / it.t * 100) + '%)' : '');
      });
      g1.appendChild(bars(items, mx, cMode === 'y' ? 'var(--d-bar-year,#86efac)' : 'var(--d-bar,#93c5fd)', null));
      g1.appendChild(el('div', 'font-size:11px;color:#64748b;', (isMonth ? '월별 출석 인원 합계' : '주일별 출석 인원') + ' · 평균 출석률 ' + (sumT ? Math.round(sumV / sumT * 100) : 0) + '%'));
      main.appendChild(g1);

      /* 학생별 표 — 이름(줄)을 누르면 개인 출석 달력 */
      var tsec = section('👤 학생별 출석 (' + statLabel() + ')', el('span', 'font-size:11.5px;color:#64748b;font-weight:600;', '이름을 누르면 개인 달력'));
      if (!ids.length) tsec.appendChild(el('div', 'color:#94a3b8;padding:8px;font-size:13px;', allIds().length ? '조건에 맞는 학생이 없습니다.' : '등록된 학생이 없습니다. "학생 명단" 탭에서 학생을 추가하세요.'));
      else if (!wks.length) tsec.appendChild(el('div', 'color:#94a3b8;padding:8px;font-size:13px;', '이 기간에 출석체크 기록이 없습니다.'));
      else {
        var tw = el('div', 'overflow-x:auto;');
        var tb = el('table', '', undefined, 'ch-stu-stat');
        var hr = el('tr'); ['이름', '학년/반', '담당', '출석', '결석', '출석률'].forEach(function (h) { hr.appendChild(el('th', '', h)); });
        tb.appendChild(hr);
        rows.forEach(function (x) {
          var s = stu[x.id], tr = el('tr', '', undefined, 'row-link');
          tr.title = s.name + ' 개인 출석 달력 보기';
          tr.onclick = function () { showStu(x.id); };
          var ntd = el('td', '', undefined, 'nm');
          ntd.appendChild(el('b', '', s.name));
          var bdS = bdBadge(x.id); if (bdS) ntd.appendChild(bdS);
          ntd.appendChild(el('span', 'margin-left:4px;font-size:11px;opacity:.6;', '📅', 'cal-ic'));
          tr.appendChild(ntd);
          tr.appendChild(el('td', '', s.grade || ''));
          var ct = el('td', '', undefined, 'tch');
          if (s.teacher && !C.blankName(s.teacher)) ct.appendChild(C.nameEl(s.teacher)); else ct.textContent = '–';
          tr.appendChild(ct);
          tr.appendChild(el('td', 'color:#15803d;font-weight:700;', String(x.r.p)));
          tr.appendChild(el('td', 'color:#b91c1c;font-weight:700;', String(x.r.a)));
          tr.appendChild(el('td', 'font-weight:700;color:' + rateInk(x.r.rate) + ';', x.r.rate == null ? '–' : x.r.rate + '%'));
          tb.appendChild(tr);
        });
        tw.appendChild(tb); tsec.appendChild(tw);
      }
      main.appendChild(tsec);

      /* 결석 사유 모아보기 — 줄을 누르면 그 날 출석체크로 이동 */
      var abAll = [];
      wks.slice().reverse().forEach(function (k) {
        ids.forEach(function (id) {
          if (away(id, k) || att[k][id]) return;
          abAll.push({ k: k, id: id, r: ((rsn[k] || {})[id]) || '' });
        });
      });
      var withR = abAll.filter(function (x) { return x.r; });
      var shownList = statRsnAll ? abAll : withR;
      var tg = el('button', '', statRsnAll ? '사유 있는 것만' : '사유 없는 결석도', 'ch-btn sm'); tg.type = 'button';
      tg.title = '입력된 사유가 없는 결석까지 모두 보기';
      tg.onclick = function () { statRsnAll = !statRsnAll; draw(); };
      var asec = section('📝 결석 사유 (' + abAll.length + '건)', tg);
      asec.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin:-2px 0 4px;', '사유 입력 ' + withR.length + '건' + (canEdit ? ' · 담당 반 학생은 날짜를 눌러 그 날 출석체크로 이동해 바로 고칠 수 있습니다.' : '')));
      if (!shownList.length) asec.appendChild(el('div', 'color:#94a3b8;padding:6px;font-size:13px;', statRsnAll ? '기록된 결석이 없습니다.' : '입력된 결석 사유가 없습니다.'));
      var cap = 200;
      shownList.slice(0, cap).forEach(function (x) {
        var row = el('div', 'display:flex;flex-wrap:wrap;gap:2px 8px;align-items:baseline;padding:5px 0;border-bottom:1px solid #e2e8f0;font-size:13.5px;' + (editPerm(x.id) ? 'cursor:pointer;' : ''), undefined, 'ch-ab-row');
        row.appendChild(el('span', 'flex:0 0 auto;color:#64748b;font-size:12.5px;white-space:nowrap;', short(x.k) + '(' + DOW[parse(x.k).getDay()] + ')'));
        row.appendChild(el('b', 'flex:0 0 auto;color:' + (editPerm(x.id) ? '#1d4ed8' : '#1e293b') + ';', stu[x.id].name));
        row.appendChild(el('span', 'flex:0 0 auto;font-size:12px;color:#64748b;', stu[x.id].grade || ''));
        row.appendChild(el('span', 'flex:1 1 120px;min-width:0;color:#b91c1c;', x.r || '(사유 미입력)'));
        if (editPerm(x.id)) {
          row.title = nice(x.k) + ' ' + stu[x.id].name + ' 출석체크 수정';
          row.onclick = function () { hitId = x.id; jumpTo = { s: x.k, id: x.id }; jumpAtt(x.k); };
        }
        asec.appendChild(row);
      });
      if (shownList.length > cap) asec.appendChild(el('div', 'font-size:11.5px;color:#94a3b8;margin-top:4px;', '최근 ' + cap + '건만 표시했습니다. 전체는 「출석기록」으로 받아 보세요.'));
      main.appendChild(asec);

      /* 3주 이상 연속 결석 */
      var ref = statRef();
      var lng = ids.map(function (id) { return { id: id, n: absentWeeks(id, ref) }; }).filter(function (x) { return x.n >= 3; }).sort(function (a, b) { return b.n - a.n; });
      var ob = section('⚠ 장기 결석 (3주 이상 연속 · ' + lng.length + '명)', el('span', 'font-size:11.5px;color:#64748b;', '기준 ' + short(ref) + ' 주일'));
      if (!lng.length) ob.appendChild(el('div', 'color:#94a3b8;padding:6px;font-size:13px;', '3주 이상 연속 결석한 학생이 없습니다.'));
      else {
        var og = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:8px;'); ob.appendChild(og);
        lng.forEach(function (x) {
          var s = stu[x.id], c = el('div', 'padding:8px 10px;background:#fff7ed;border:1px solid #fdba74;border-radius:8px;font-size:13px;' + (canEdit ? 'cursor:pointer;' : ''));
          c.appendChild(el('b', '', s.name)); c.appendChild(el('span', 'color:#c2410c;margin-left:6px;', x.n + '주 연속 결석'));
          var sub = el('div', 'color:#64748b;');
          var cl4 = stuCls(x.id), tn4 = stuTeachers(x.id);
          if (cl4) sub.appendChild(document.createTextNode(cl4));
          if (cl4 && tn4.length) sub.appendChild(document.createTextNode(' · '));
          tn4.forEach(function (n, i) { if (i) sub.appendChild(document.createTextNode(', ')); sub.appendChild(C.nameEl(n)); });
          c.appendChild(sub);
          var pvL = stuPhoneView(x.id);   /* 1226-15: 비어 있으면 생기부 번호로 폴백 */
          var phPick = pvL.fphone.v ? pvL.fphone : (pvL.mphone.v ? pvL.mphone : (pvL.gphone.v ? pvL.gphone : pvL.phone));
          if (phPick.v) { var pr = el('div'); pr.appendChild(telLinks(phPick.v, phPick.src)); c.appendChild(pr); }
          c.onclick = function () { showStu(x.id); };
          og.appendChild(c);
        });
      }
      main.appendChild(ob);

      /* 기간 개근 */
      var full = rows.filter(function (x) { return x.r.t >= 2 && x.r.p === x.r.t; });
      if (full.length) {
        var gb = section('🏅 기간 개근 (' + full.length + '명)');
        var gc = el('div', 'display:flex;flex-wrap:wrap;gap:6px;'); gb.appendChild(gc);
        full.forEach(function (x) { gc.appendChild(el('span', 'padding:4px 10px;background:#fef9c3;border:1px solid #fde047;border-radius:999px;font-size:13px;', '🏅 ' + stu[x.id].name + ' ' + x.r.t + '주')); });
        main.appendChild(gb);
      }
    }
    function drawAtt() {
      var allV = visible(), ids = allV.filter(function (id) { return !away(id, wk); }), cur = att[wk] || {};
      var pres = ids.filter(function (id) { return cur[id]; }).length;
      var lkState = attLockState(wk), locked = !!lkState;
      /* 개인 달력·출석현황에서 날짜를 눌러 넘어온 경우: 어느 날·누구를 고치는지 안내 */
      if (jumpTo) {
        var jb = el('div', '', undefined, 'ch-tal-jump ch-att-jump');
        jb.appendChild(el('span', 'flex:1;min-width:0;', '📅 ' + nice(jumpTo.s) + ' 출석체크를 수정합니다' +
          (stu[jumpTo.id] ? ' · ' + (stu[jumpTo.id].name || '') : '') + ' — 아래 학생을 눌러 고치세요.'));
        var jx = el('button', '', '✕', 'ch-btn sm'); jx.type = 'button'; jx.title = '안내 닫기';
        jx.onclick = function () { jumpTo = null; hitId = ''; draw(); };
        jb.appendChild(jx);
        main.appendChild(jb);
      }
      var top = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:10px;align-items:stretch;margin-bottom:10px;');
      var sum = section('📅 ' + nice(wk) + ' 출석');
      sum.appendChild(el('div', 'font-size:22px;font-weight:800;color:var(--d-ink2,#1d4ed8);', pres + ' / ' + ids.length + '명 (' + (ids.length ? Math.round(pres / ids.length * 100) : 0) + '%)'));
      var editIds = ids.filter(editPerm);   /* 전체 출석·초기화는 수정 가능한(담당 반) 학생만 */
      /* 1226-29: 날짜 잠금 안내 — 당일(오늘)만 바로 체크, 미래 날은 자정이 지나 자동으로 열리고, 하루 지난 날은 🔒 잠금 풀기로 연다 */
      if (locked) {
        var slb = el('div', 'margin-top:8px;padding:8px 10px;border-radius:10px;background:#fef3c7;border:1px solid #fcd34d;font-size:12.5px;color:#92400e;font-weight:700;line-height:1.45;', undefined, 'ch-att-lock ch-stu-lock ' + lkState);
        slb.appendChild(el('div', '', lkState === 'future' ? '🔒 아직 오지 않은 날짜라 학생 출석을 체크할 수 없습니다' : '🔒 하루 지난 날짜라 잠겨 있습니다'));
        slb.appendChild(el('div', 'font-weight:600;margin-top:2px;', lkState === 'future' ? nice(wk) + '이(가) 되면 자정이 지나 자동으로 열립니다' : '당일(오늘)만 바로 체크 · 수정하려면 🔒 잠금 풀기'));
        if (lkState === 'past' && editIds.length) {
          var sul = el('button', '', '🔒 잠금 풀기', 'ch-btn sm ch-att-unlock'); sul.type = 'button'; sul.id = 'chStuAttUnlock';
          sul.style.cssText = 'margin-top:6px;';
          sul.onclick = function () { attUnlocked[wk] = true; draw(); };
          slb.appendChild(sul);
        }
        sum.appendChild(slb);
      } else if (attUnlocked[wk] && editIds.length) {
        var slr = el('div', 'margin-top:8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;', undefined, 'ch-att-lock open ch-stu-lock');
        slr.appendChild(el('span', 'flex:1;min-width:0;font-size:12.5px;color:#166534;font-weight:700;', '🔓 잠금을 풀었습니다 — 이 날짜를 수정할 수 있습니다'));
        var srl = el('button', '', '🔒 다시 잠그기', 'ch-btn sm ch-att-relock ch-stu-att-relock'); srl.type = 'button';
        srl.onclick = function () { delete attUnlocked[wk]; draw(); };
        slr.appendChild(srl); sum.appendChild(slr);
      }
      if (editIds.length) {
        var bt = el('div', 'margin-top:8px;display:flex;gap:6px;', undefined, 'ch-att-acts');
        var all = el('button', '', '✅ 전체 출석', 'ch-btn sm primary'); all.type = 'button';
        all.title = '아래 보이는 학생을 모두 출석으로 한 번에 체크합니다 (결석한 학생만 나중에 빼면 됩니다)';
        all.disabled = locked;
        all.onclick = function () {
          if (locked) return;
          var body2 = {}, tb2 = {}; (att[wk] = att[wk] || {}); (tal[wk] = tal[wk] || {});
          editIds.forEach(function (id) {
            att[wk][id] = true; body2[id] = true;
            tal[wk][id] = tal[wk][id] || {}; tal[wk][id].att = attVal(); tb2[id] = { att: attVal() };
          });
          draw();
          C.queuedReq(AP + '/' + wk, 'PATCH', body2).catch(function () { load(); });
          C.queuedReq(TP + '/' + wk, 'PATCH', tb2).catch(function () { load(); });   /* 달란트 출석도 함께 */
        };
        var none = el('button', '', '출석 초기화', 'ch-btn sm danger'); none.type = 'button';
        none.disabled = locked;
        none.onclick = async function () {
          if (locked) return;
          if (!(await C.confirm('이 주의 (현재 보이는) 출석을 모두 해제할까요?\n달란트 「출석」 항목도 함께 해제됩니다.'))) return;
          var b2 = {}, tb2 = {}; (tal[wk] = tal[wk] || {});
          editIds.forEach(function (id) {
            if (Object.prototype.hasOwnProperty.call(cur, id)) { delete cur[id]; b2[id] = null; }   /* 명시적 결석(false) 키도 함께 지운다 */
            if (tal[wk][id] && tal[wk][id].att != null) { delete tal[wk][id].att; tb2[id] = { att: null }; }
          });
          draw();
          C.queuedReq(AP + '/' + wk, 'PATCH', b2).catch(function () { load(); });
          if (Object.keys(tb2).length) C.queuedReq(TP + '/' + wk, 'PATCH', tb2).catch(function () { load(); });
        };
        var ob2 = el('button', '', off[wk] ? '🚫 제외일 해제' : '🚫 출석 제외일', 'ch-btn sm'); ob2.type = 'button';
        ob2.title = '명절·행사 등으로 출석을 안 하는 주일 (개근·결석 계산에서 제외)';
        ob2.disabled = locked;
        ob2.onclick = async function () {
          if (locked) return;
          if (off[wk]) {
            if (!(await C.confirm('이 주일의 출석 제외 지정을 해제할까요?'))) return;
            delete off[wk]; draw(); C.queuedReq(OP + '/' + wk, 'DELETE').catch(function () { load(); });
          } else {
            var why = await C.prompt('출석을 안 하는 이유 (예: 설날, 추석, 수련회)', ''); if (why === null) return;
            off[wk] = why.trim() || true; draw(); C.queuedReq(OP + '/' + wk, 'PUT', off[wk]).catch(function () { load(); });
          }
        };
        bt.appendChild(all); bt.appendChild(none); if (canManage) bt.appendChild(ob2); sum.appendChild(bt);   /* 제외일은 부서 전체에 걸리므로 관리자만 */
      }
      if (off[wk]) sum.appendChild(el('div', 'margin-top:6px;padding:6px 10px;background:#f1f5f9;border-radius:8px;font-size:13px;color:#475569;', '🚫 출석 제외일' + (off[wk] !== true ? ' · ' + off[wk] : '') + ' (개근·결석 계산에서 제외됩니다)'));
      top.appendChild(sum);

      /* 반(학년)별 출석률: 지금 화면에 보이는 학생(상단 반 고르기·담당 교사 필터 반영)만 집계한다.
         「전체 반」을 고르면 권한 범위 안의 모든 반이 나오고, 특정 반을 고르면 그 반만 나온다 */
      var shownForGrades = allV.filter(function (id) { return stu[id].grade; });
      var gradeList = [], gradeSeen = {};
      shownForGrades.forEach(function (id) { var g = stu[id].grade; if (!gradeSeen[g]) { gradeSeen[g] = 1; gradeList.push(g); } });
      gradeList.sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); });
      if (gradeList.length) {
        var g2 = section('🏫 반별 출석률 · ' + short(wk) + (fLabel() ? ' · ' + fLabel() : ''));
        gradeList.forEach(function (g) {
          var m = shownForGrades.filter(function (id) { return stu[id].grade === g && !away(id, wk); }), p = m.filter(function (id) { return cur[id]; }).length;
          g2.appendChild(hbar(g, p, m.length, p + '/' + m.length + ' (' + (m.length ? Math.round(p / m.length * 100) : 0) + '%)'));
        });
        top.appendChild(g2);
      }

      main.appendChild(top);

      var lst = section('📝 출석체크');
      if (!ids.length) lst.appendChild(el('div', 'color:#94a3b8;padding:10px;', allIds().length ? '조건에 맞는 학생이 없습니다.' : '등록된 학생이 없습니다. "학생 명단" 탭에서 학생을 추가하세요.'));
      var total = Object.keys(att).filter(function (s) { return s <= wk; });
      groups(ids).forEach(function (grp) { lst.appendChild(gHead(grp.g, grp.ids.length, null, grp.ids)); var gg = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:6px;'); lst.appendChild(gg); grp.ids.forEach(function (id) {
        var s = stu[id], stk = streak(id), on = !!cur[id], cnt = total.filter(function (d) { return att[d] && att[d][id]; }).length, abw = on ? 0 : absentWeeks(id);
        var row = el('div', 'display:flex;align-items:center;gap:6px;padding:6px 8px;margin-bottom:6px;border-radius:10px;border:2px solid ' + (on ? '#16a34a' : abw >= 3 ? '#f97316' : '#e2e8f0') + ';background:' + (on ? '#f0fdf4' : '#fff') + ';cursor:' + (editPerm(id) && !locked ? 'pointer' : 'default') + ';');
        row.appendChild(el('div', 'font-size:18px;width:22px;text-align:center;', on ? '✅' : '⬜'));
        var info = el('div', 'flex:1;min-width:0;', undefined, 'ch-att-info');
        var nmRow = el('div', 'font-weight:700;font-size:15.5px;line-height:1.3;');
        nmRow.appendChild(document.createTextNode((abw >= 3 ? '❗' : '') + (stk ? '🏅' : '') + s.name));
        var bdB = bdBadge(id); if (bdB) nmRow.appendChild(bdB);
        var abB = absBadge(id); if (abB) nmRow.appendChild(abB);
        if (isDel(id)) { row.style.opacity = '.55'; row.style.filter = 'grayscale(1)'; }
        info.appendChild(nmRow);
        info.appendChild(el('div', 'font-size:13px;color:#64748b;', '누적 ' + cnt + '회' + (abw >= 3 ? ' · ' + abw + '주 결석' : '') + (stk ? ' · 개근중 ' + stk + '주' : '')));
        row.appendChild(info);
        var cbt = el('button', 'flex:0 0 auto;border:0;background:transparent;font-size:16px;padding:0 2px;cursor:pointer;', '📅'); cbt.type = 'button'; cbt.title = '개인 출석 달력';
        cbt.onclick = function (ev) { ev.stopPropagation(); showStu(id); }; row.appendChild(cbt);
        row.onclick = function () { if (locked) return; setAtt(id, !on); };
        row.style.marginBottom = '0';
        var cell = el('div'); row.setAttribute('data-sid', id); cell.appendChild(row);
        if (!on) {
          var rs = ((rsn[wk] || {})[id]) || '';
          if (editPerm(id) && !locked) {
            var ri = el('input', 'width:100%;margin:2px 0 0;box-sizing:border-box;height:24px;min-height:0;padding:0 6px;font-size:12px;border-radius:6px;', undefined, 'ch-input'); ri.placeholder = '비고(사유)'; ri.value = rs;
            ri.onclick = function (e) { e.stopPropagation(); };
            ri.onchange = function () {
              var v = ri.value.trim(); rsn[wk] = rsn[wk] || {};
              if (v) rsn[wk][id] = v; else delete rsn[wk][id];
              (v ? C.queuedReq(RP + '/' + wk + '/' + id, 'PUT', v) : C.queuedReq(RP + '/' + wk + '/' + id, 'DELETE')).catch(function () { load(); });
            };
            cell.appendChild(ri);
          } else if (rs) cell.appendChild(el('div', 'font-size:11px;color:#b45309;margin:1px 4px;', '비고: ' + rs));
        }
        gg.appendChild(cell);
      }); });
      var awayList = allV.filter(function (id) { return away(id, wk); });
      if (awayList.length) lst.appendChild(el('div', 'margin-top:10px;font-size:12px;color:#b45309;', '💤 장기 결석 제외 ' + awayList.length + '명: ' + awayList.map(function (id) { return stu[id].name + '(' + stu[id].lta + '~)'; }).join(', ')));
      main.appendChild(lst);
      /* 달력·출석현황에서 넘어온 학생: 그 자리까지 스크롤하고 잠깐 노랗게 */
      if (hitId) {
        var hit = null;
        [].forEach.call(lst.querySelectorAll('[data-sid]'), function (x) { if (x.getAttribute('data-sid') === hitId) hit = x; });
        if (hit) {
          hit.classList.add('ch-att-hit');
          try { hit.scrollIntoView({ block: 'center' }); } catch (e) {}
          (function (n) { setTimeout(function () { if (n.parentNode) n.classList.remove('ch-att-hit'); }, 2600); })(hit);
        }
        hitId = '';
      }
    }

    /* ---- 달란트 지급 ---- */
    // 항목 설정값: ''(빈칸) 또는 숫자가 아닌 값은 '임의 지급'(null)으로 본다.
    function catNum(v) { if (v === '' || v == null) return null; var n = Number(v); return isFinite(n) ? Math.trunc(n) : null; }
    function intOr(v) { var t = String(v == null ? '' : v).trim(); if (!t) return ''; var n = Number(t); return isFinite(n) ? Math.trunc(n) : ''; }
    function tv(s, id, k) { return Number(((tal[s] || {})[id] || {})[k]) || 0; }
    function setTal(id, k, v) {
      if (talLockState(wk)) return;   /* 1226-28: 미래 날·잠긴 지난 날은 달란트를 고치지 않는다 */
      var p = TP + '/' + wk + '/' + id + '/' + k;
      tal[wk] = tal[wk] || {}; tal[wk][id] = tal[wk][id] || {};
      if (v === '' || v === 0 || v == null) delete tal[wk][id][k]; else tal[wk][id][k] = v;
      (v === '' || v === 0 || v == null ? C.queuedReq(p, 'DELETE') : C.queuedReq(p, 'PUT', v)).catch(function () { load(); });
    }
    function saveCats(list) {
      var prev = cats;
      cats = list;
      // 서버에는 빈칸을 ''로 보낸다 (빈칸 = 임의 지급 항목)
      var payload = list.map(function (c) { var o = { k: c.k, n: c.n, v: c.v == null ? '' : c.v }; if (c.s) o.s = c.s; return o; });
      return req(TS, 'PUT', payload).then(function (v) {
        /* 저장한 설정을 캐시에도 넣어, 탭을 다시 열거나 폴링이 돌 때 옛 설정으로 표가 되돌아가지 않게 한다 */
        if (C.cacheSet) C.cacheSet(TS, payload);
        return v;
      }, function (e) { cats = prev; throw e; });
    }
    function drawSettings(box) {
      if (!canManage) return;   /* 달란트 항목 설정은 관리자(오너·부관리자)만 */
      var wrap = el('div', 'background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px;margin-bottom:8px;');
      wrap.appendChild(el('div', 'font-weight:800;margin-bottom:4px;font-size:16px;color:#451a03;', '⚙ 달란트 항목 설정'));
      wrap.appendChild(el('div', 'font-size:13px;font-weight:600;color:#78350f;margin-bottom:8px;line-height:1.55;', '최대는 한 주에 받을 수 있는 가장 많은 달란트, 한 번에는 누를 때마다 올라가는 양이에요. 예: 최대 3 · 한 번에 1이면 3번 눌러야 3개가 돼요. 한 번을 비우면 한 번에 최대까지 차고, 최대까지 찬 뒤 한 번 더 누르면 0으로 돌아가요.'));
      var rows = cats.map(function (c) { return { k: c.k, n: c.n, v: c.v, s: c.s || null }; }), list = el('div');
      function paint() {
        list.textContent = '';
        rows.forEach(function (r, i) {
          var row = el('div', 'display:flex;flex-direction:column;gap:5px;margin-bottom:10px;');
          var ctl = el('div', 'display:flex;gap:6px;align-items:center;');
          var n = el('input', 'width:100%;box-sizing:border-box;height:38px;margin:0;padding:0 9px;font-size:15px;font-weight:700;color:#111827;background:#fff;', undefined, 'ch-input'); n.value = r.n; n.placeholder = '항목 이름'; n.oninput = function () { r.n = n.value; };
          var v = el('input', 'width:54px;height:38px;margin:0;padding:0 4px;font-size:15px;font-weight:700;color:#111827;background:#fff;text-align:center;', undefined, 'ch-input');
          v.type = 'number'; v.step = '1'; v.inputMode = 'numeric'; v.value = r.v == null ? '' : r.v; v.placeholder = '빈칸';
          v.title = '최대 달란트 · 빈칸이면 지급할 때 직접 입력 (마이너스 가능)';
          v.oninput = function () { r.v = catNum(v.value); };
          var st = el('input', 'width:54px;height:38px;margin:0;padding:0 4px;font-size:15px;font-weight:700;color:#111827;background:#fff;text-align:center;', undefined, 'ch-input');
          st.type = 'number'; st.step = '1'; st.min = '1'; st.inputMode = 'numeric'; st.value = r.s == null ? '' : r.s; st.placeholder = '최대';
          st.title = '한 번 누를 때 올라가는 양 · 비우면 한 번에 최대까지';
          st.oninput = function () { var q = catNum(st.value); r.s = (q != null && q >= 1) ? q : null; };
          var x = C.adminMark(el('button', '', '✕', 'ch-btn sm danger')); x.type = 'button'; x.style.minHeight = '38px'; x.onclick = function () { rows.splice(i, 1); paint(); };
          row.appendChild(n); ctl.appendChild(el('span', 'font-size:13px;font-weight:700;color:#78350f;white-space:nowrap;', '최대')); ctl.appendChild(v); ctl.appendChild(el('span', 'font-size:13px;font-weight:700;color:#78350f;white-space:nowrap;', '개 · 한 번에')); ctl.appendChild(st); ctl.appendChild(el('span', 'font-size:13px;font-weight:700;color:#78350f;white-space:nowrap;', '개씩')); ctl.appendChild(x); row.appendChild(ctl); list.appendChild(row);
        });
      }
      paint(); wrap.appendChild(list);
      var act = el('div', 'display:flex;gap:6px;margin-top:6px;');
      var add = el('button', '', '+ 항목 추가', 'ch-btn sm'); add.type = 'button';
      add.onclick = function () { rows.push({ k: 'c' + Date.now().toString(36), n: '', v: 1, s: null }); paint(); };
      var ok = el('button', '', '저장', 'ch-btn sm primary'); ok.type = 'button';
      ok.onclick = function () {
        var clean = rows.filter(function (r) { return String(r.n).trim(); }).map(function (r) { var st = (r.v != null && r.v > 0 && r.s != null && r.s >= 1) ? Math.min(r.s, r.v) : null; return { k: r.k, n: String(r.n).trim(), v: r.v == null ? null : r.v, s: st }; });
        if (!clean.length) { C.alert('항목이 최소 하나는 있어야 합니다.'); return; }
        saveCats(clean).then(function () { showSet = false, selId = ''; draw(); }).catch(function (e) { draw(); C.alert('저장 실패: ' + e.message); });
      };
      var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { showSet = false, selId = ''; draw(); };
      act.appendChild(C.adminMark(add)); act.appendChild(C.adminMark(ok)); act.appendChild(cl); wrap.appendChild(act);
      box.appendChild(wrap);
    }
    function drawTal() {
      var ids = visible();
      var lkState = talLockState(wk), locked = !!lkState;
      var canTal = canEdit && ids.some(talPerm);   /* 이 화면에서 지급 권한이 있는 학생이 한 명이라도 있는가 */
      /* 표 머리: 제목만 — 반 고르기와 ⚙ 항목 설정은 서브탭 바로 밑 기능 줄(전 탭 공통 자리)에 있다 */
      var box = section('🪙 달란트 지급' + (canEdit ? '' : ' (보기 전용)'), null);
      if (jumpTo) {
        var jb = el('div', '', undefined, 'ch-tal-jump');
        jb.appendChild(el('span', 'flex:1;min-width:0;', '📅 ' + nice(jumpTo.s) + ' 내역을 수정합니다' +
          (stu[jumpTo.id] ? ' · ' + (stu[jumpTo.id].name || '') : '') + ' — 아래 표에서 고치세요.'));
        var jx = el('button', '', '✕', 'ch-btn sm'); jx.type = 'button'; jx.title = '안내 닫기';
        jx.onclick = function () { jumpTo = null; hitId = ''; draw(); };
        jb.appendChild(jx);
        main.appendChild(jb);
      }
      if (showSet && canManage) drawSettings(box);
      /* 1226-29: 달란트 날짜 잠금 안내 — 학생 출석과 같은 0일(당일만 열림) 규칙 · 이 탭에서만 잠금을 푼다 */
      if (locked) {
        var tlb = el('div', 'padding:8px 10px;border-radius:10px;background:#fef3c7;border:1px solid #fcd34d;font-size:12.5px;color:#92400e;font-weight:700;line-height:1.45;margin-bottom:8px;', undefined, 'ch-att-lock ch-stu-tal-lock ' + lkState);
        tlb.appendChild(el('div', '', lkState === 'future' ? '🔒 아직 오지 않은 날짜라 달란트를 지급할 수 없습니다' : '🔒 하루 지난 날짜라 잠겨 있습니다'));
        tlb.appendChild(el('div', 'font-weight:600;margin-top:2px;', lkState === 'future' ? nice(wk) + '이(가) 되면 자정이 지나 자동으로 열립니다' : '당일(오늘)만 바로 지급 · 수정하려면 🔒 잠금 풀기'));
        if (lkState === 'past' && canTal) {
          var tul = el('button', '', '🔒 잠금 풀기', 'ch-btn sm ch-att-unlock'); tul.type = 'button'; tul.id = 'chStuTalUnlock';
          tul.style.cssText = 'margin-top:6px;';
          tul.onclick = function () { talUnlocked[wk] = true; draw(); };
          tlb.appendChild(tul);
        }
        box.appendChild(tlb);
      } else if (talUnlocked[wk] && canTal) {
        var tlr = el('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;margin-bottom:8px;', undefined, 'ch-att-lock open ch-stu-tal-lock');
        tlr.appendChild(el('span', 'flex:1;min-width:0;font-size:12.5px;color:#166534;font-weight:700;', '🔓 잠금을 풀었습니다 — 이 날짜를 수정할 수 있습니다'));
        var trl = el('button', '', '🔒 다시 잠그기', 'ch-btn sm ch-att-relock ch-stu-tal-relock'); trl.type = 'button';
        trl.onclick = function () { delete talUnlocked[wk]; draw(); };
        tlr.appendChild(trl); box.appendChild(tlr);
      }
      if (!ids.length) box.appendChild(el('div', 'color:#94a3b8;padding:10px;', '표시할 학생이 없습니다.'));
      else {
        var wrap = el('div', 'overflow-x:auto;');
        var t = el('table', '', undefined, 'ch-tal');
        var hr = el('tr'); hr.appendChild(el('th', '', '이름', 'nmh'));
        hr.appendChild(el('th', '', '합계', 'svh'));
        cats.forEach(function (c) { hr.appendChild(catHead(c)); });
        hr.appendChild(el('th', '', '비고', 'nth'));
        t.appendChild(hr);
        var colSum = {}, grand = 0, ncol = cats.length + 3, lockN = 0, absN = 0;
        groups(ids).forEach(function (grp) {
          var gr = el('tr', '', undefined, 'grp'), gtd = el('td');
          gtd.appendChild(document.createTextNode(grp.g));
          var gtn = tHead(grp.ids);
          if (gtn.length) {
            gtd.appendChild(document.createTextNode(' · '));
            gtn.forEach(function (nm, i) { if (i) gtd.appendChild(document.createTextNode(', ')); gtd.appendChild(C.nameEl(nm)); });
          }
          gtd.appendChild(document.createTextNode(' (' + grp.ids.length + '명)'));
          gtd.colSpan = ncol; gr.appendChild(gtd); t.appendChild(gr);
          grp.ids.forEach(function (id) {
            var r = el('tr'), sum = 0;
            /* 장기결석(s.lta) 학생은 그 주일부터 달란트 지급 대상에서 잠근다 — 실수로 지급되지 않게 */
            var abs = away(id, wk);
            var ok = talPerm(id) && !abs;
            r.setAttribute('data-sid', id);
            if (abs) { r.className += ' tal-abs'; absN++; }
            else if (!ok) { r.className += ' tal-lock'; lockN++; }
            var nm = el('td', '', undefined, 'nm');
            nm.appendChild(document.createTextNode(stu[id].name));
            var bdT = bdBadge(id); if (bdT) nm.appendChild(bdT);
            if (isDel(id)) nm.style.color = '#94a3b8';
            if (abs) nm.appendChild(el('span', '', '💤', 'tal-ico'));
            else if (!ok) nm.appendChild(el('span', '', '🔒', 'tal-ico'));
            nm.title = stu[id].name + (abs ? ' · 장기결석(' + stu[id].lta + '부터) — 달란트 지급에서 제외됩니다'
              : ok ? '' : ' · 담당 반 교사만 수정할 수 있습니다'); r.appendChild(nm);
            var svTd = el('td', '', '', 'sv'); r.appendChild(svTd);
            cats.forEach(function (c) {
              var td = el('td', '', undefined, 'c'), v = tv(wk, id, c.k);
              sum += v; colSum[c.k] = (colSum[c.k] || 0) + v;
              if (c.v == null) {   /* 최대를 정한 항목(기타 포함)은 설정대로 단계 지급, 빈칸만 직접 입력 */
                var ei = el('input', '', undefined, 'ch-input num'); ei.type = 'number'; ei.step = '1'; ei.inputMode = 'numeric';
                ei.value = v ? String(v) : ''; ei.disabled = !canEdit || !ok || locked; ei.placeholder = abs ? '💤' : (locked ? '🔒' : '±');
                ei.title = locked ? lockWhy(lkState) : (ok ? '직접 입력 (마이너스 가능)' : (abs ? '💤 장기결석 학생은 달란트를 지급하지 않습니다' : '담당 반 교사만 수정할 수 있습니다'));
                ei.onchange = function () {
                  if (locked) return;
                  var nv = intOr(ei.value);
                  /* 1226-29: 「출석」 항목이 직접 입력형이어도 학생 출석과 함께 바뀐다 */
                  if (c.k === 'att') { attTalSync(sundayOf(wk), id, nv !== '' && nv > 0, nv); draw(); return; }
                  setTal(id, c.k, nv); draw();
                };
                td.appendChild(ei); r.appendChild(td); return;
              }
              var step = (c.v > 0 && c.s && c.s >= 1) ? Math.min(c.s, c.v) : c.v;
              var nxt = (c.v > 0) ? (v >= c.v ? 0 : Math.min(c.v, v + step)) : (v ? 0 : c.v);
              var bt = el('button', '', v ? String(v) : '·', 'aw' + (v ? (c.v > 0 && v < c.v ? ' part' : ' on full') : ''));
              bt.type = 'button'; bt.disabled = !canEdit || !ok || locked;
              bt.title = locked ? lockWhy(lkState) : (abs ? '💤 장기결석 학생은 달란트를 지급하지 않습니다' : !ok ? '담당 반 교사만 수정할 수 있습니다' : (c.n + ' 최대 ' + c.v + '개 · 지금 ' + v + '개, 누르면 ' + nxt + '개' + (c.k === 'att' ? ' · 출석체크와 함께 바뀝니다' : '')));
              bt.onclick = function () {
                if (locked) return;
                /* 1226-29: 달란트 「출석」 클릭 → 같은 날짜 학생 출석체크도 함께 (양방향 자동 연동 · 다른 항목은 그대로) */
                if (c.k === 'att') { attTalSync(sundayOf(wk), id, nxt > 0, nxt); draw(); return; }
                setTal(id, c.k, nxt);
                draw();
              };
              td.appendChild(bt); r.appendChild(td);
            });
            grand += sum;
            svTd.textContent = String(sum);
            var nt = el('td', '', undefined, 'ntc');
            var ni = el('input', '', undefined, 'ch-input nt'); ni.value = ((tal[wk] || {})[id] || {}).note || ''; ni.placeholder = locked ? '🔒' : (abs ? '💤' : ok ? '비고' : '🔒'); ni.disabled = !canEdit || !ok || locked;
            ni.title = locked ? lockWhy(lkState) : '';
            ni.onchange = function () { if (locked) return; setTal(id, 'note', ni.value.trim()); };
            nt.appendChild(ni); r.appendChild(nt);
            t.appendChild(r);
          });
        });
        var fr = el('tr'); fr.appendChild(el('td', '', '합계', 'sf stick'));
        fr.appendChild(el('td', '', String(grand), 'sf total'));
        cats.forEach(function (c) { fr.appendChild(el('td', '', String(colSum[c.k] || 0), 'sf')); });
        fr.appendChild(el('td', '', undefined, 'sf'));
        t.appendChild(fr); wrap.appendChild(t); box.appendChild(wrap);
        if (lockN) box.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin-top:5px;',
          '🔒 잠긴 학생 ' + lockN + '명 — 담당 반 교사만 지급·수정할 수 있습니다.'));
        if (absN) box.appendChild(el('div', 'font-size:11.5px;color:#b45309;font-weight:700;margin-top:5px;',
          '💤 장기 결석 ' + absN + '명 — 장기결석 기간에는 달란트를 지급하지 않습니다(입력칸 잠금).'));
        /* 상세 팝업에서 넘어온 경우: 그 학생 행까지 스크롤하고 잠깐 노랗게 표시 */
        if (hitId) {
          var htr = null;
          [].forEach.call(t.querySelectorAll('tr[data-sid]'), function (x) { if (x.getAttribute('data-sid') === hitId) htr = x; });
          if (htr) {
            htr.classList.add('hit');
            try { htr.scrollIntoView({ block: 'center' }); } catch (e) {}
            (function (tr) { setTimeout(function () { if (tr.parentNode) tr.classList.remove('hit'); }, 2600); })(htr);
          }
          hitId = '';
        }
      }
      main.appendChild(box);
    }
    /* ---- 달란트 현황 (기간 합산 · 순위 정렬 · 개별 상세 팝업) ---- */
    /* 반기 날짜: 기본은 상반기 1~6월 · 하반기 7~12월. [⚙ 기간 설정] 으로 달란트 시장 일정에 맞춰 저장하면
       그 날짜를 쓰고, 다른 연도에는 같은 월·일로 적용된다. (예: 2026-01-04~06-28 → 2027-01-04~06-28) */
    function defPer(y) { return { h1s: y + '-01-01', h1e: y + '-06-30', h2s: y + '-07-01', h2e: y + '-12-31' }; }
    function dateStr(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !isNaN(parse(String(v)).getTime()); }
    function parsePer(raw) {
      if (!raw || typeof raw !== 'object') return null;
      var k = ['h1s', 'h1e', 'h2s', 'h2e'], o = {};
      for (var i = 0; i < k.length; i++) { if (!dateStr(raw[k[i]])) return null; o[k[i]] = String(raw[k[i]]); }
      return o;
    }
    function shiftYear(s, dy) {
      if (!dy) return s;
      var p = String(s).split('-'), y = +p[0] + dy, m = +p[1], d = +p[2];
      var last = new Date(y, m, 0).getDate();
      if (d > last) d = last;
      return y + '-' + pad(m) + '-' + pad(d);
    }
    function halfRange(y, h) {
      var base = (perCfg && perCfg['h' + h + 's']) ? perCfg : defPer(y);
      var dy = y - (+String(base['h' + h + 's']).slice(0, 4));
      return [shiftYear(base['h' + h + 's'], dy), shiftYear(base['h' + h + 'e'], dy)];
    }
    function halfName(h) { return h === 1 ? '상반기' : '하반기'; }
    /* 오늘이 설정된 어느 반기에 속하는지 (둘 다 아니면 월로: 1~6월 상반기) */
    function halfOf(d) {
      var y = d.getFullYear(), t = fmt(d), r1 = halfRange(y, 1), r2 = halfRange(y, 2);
      if (t >= r1[0] && t <= r1[1]) return 1;
      if (t >= r2[0] && t <= r2[1]) return 2;
      return d.getMonth() >= 6 ? 2 : 1;
    }
    function mdy(s) { var p = String(s).split('-'); return (+p[1]) + '.' + (+p[2]); }
    function ensureRange() {
      if (rkFrom && rkTo) return;
      var d = new Date(), r = halfRange(d.getFullYear(), halfOf(d));
      rkFrom = r[0]; rkTo = r[1];
    }
    function allRange() {
      var ks = Object.keys(tal).filter(function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }).sort();
      var now = fmt(new Date());
      return ks.length ? [ks[0], ks[ks.length - 1]] : [now, now];
    }
    /* 지금 범위가 설정된 반기와 똑같으면 그 반기 이름으로 */
    function halfOfRange(from, to) {
      var y = +String(from).slice(0, 4);
      if (!isFinite(y)) return 0;
      for (var h = 1; h <= 2; h++) { var r = halfRange(y, h); if (from === r[0] && to === r[1]) return h; }
      return 0;
    }
    function rkPeriodText() {
      ensureRange();
      var fy = rkFrom.slice(0, 4), ty = rkTo.slice(0, 4), h = halfOfRange(rkFrom, rkTo);
      if (h) {
        var d = defPer(+fy), isDef = rkFrom === d['h' + h + 's'] && rkTo === d['h' + h + 'e'];
        return fy + '년 ' + halfName(h) + ' (' + (isDef ? (h === 1 ? '1~6월' : '7~12월') : mdy(rkFrom) + ' ~ ' + mdy(rkTo)) + ')';
      }
      return fy === ty ? fy + '년 ' + mdy(rkFrom) + ' ~ ' + mdy(rkTo) : rkFrom + ' ~ ' + rkTo;
    }
    /* 접힌 기간 바에 쓰는 짧은 표기: 「2026 하반기 (07.01~12.31)」 */
    function mdy2(s) { var p = String(s).split('-'); return p[1] + '.' + p[2]; }
    function rkShort() {
      ensureRange();
      var fy = rkFrom.slice(0, 4), ty = rkTo.slice(0, 4), h = halfOfRange(rkFrom, rkTo);
      var body = mdy2(rkFrom) + '~' + mdy2(rkTo);
      if (h) return fy + ' ' + halfName(h) + ' (' + body + ')';
      return fy === ty ? fy + ' ' + body : rkFrom + '~' + rkTo;
    }
    function rkWeeks() { ensureRange(); return Object.keys(tal).filter(function (s) { return s >= rkFrom && s <= rkTo; }).sort(); }    function rkCatName(k) {
      for (var i = 0; i < cats.length; i++) if (cats[i].k === k) return cats[i].n;
      var d = CATS[div]; for (var j = 0; j < d.length; j++) if (d[j][0] === k) return d[j][1];
      return k;
    }
    /* 선택 기간 안에서 학생별 총합·항목 합계·지급 내역(최신순)을 만든다 */
    function rkRows() {
      ensureRange();
      var known = {}; cats.forEach(function (c) { known[c.k] = 1; });
      var ws = rkWeeks();
      return visible().map(function (id) {
        var by = {}, tot = 0, days = [];
        cats.forEach(function (c) { by[c.k] = 0; });
        ws.forEach(function (s) {
          var r = (tal[s] || {})[id];
          if (!r || typeof r !== 'object') return;
          var d = 0, cells = [];
          cats.forEach(function (c) { var v = tv(s, id, c.k); if (v) { by[c.k] += v; d += v; cells.push({ n: c.n, v: v }); } });
          /* 설정에서 지운 예전 항목도 합계에서 빠지지 않게 */
          Object.keys(r).forEach(function (k) {
            if (k === 'note' || known[k]) return;
            var v = Number(r[k]) || 0;
            if (v) { d += v; cells.push({ n: rkCatName(k), v: v }); }
          });
          var note = r.note ? String(r.note) : '';
          if (d || note) days.push({ s: s, v: d, cells: cells, note: note });
          tot += d;
        });
        days.sort(function (a, b) { return a.s < b.s ? 1 : (a.s > b.s ? -1 : 0); });   /* 최신순 */
        return { id: id, by: by, tot: tot, days: days, use: useSum(id, rkFrom, rkTo), bank: talBank(id) };
      });
    }
    function byName(a, b) { return String(stu[a.id].name || '').localeCompare(String(stu[b.id].name || ''), 'ko'); }

    /* ---------- 달란트 통장: 적립 · 사용(차감) · 잔액 ----------
       사용 내역은 달란트 기록(church_tal_*)과 따로 둔다 — 주일 지급 표의 합계를 건드리지 않게.
       church_taluse_<div>/<학생id>/<기록id> = { d: 'YYYY-MM-DD', n: '달란트 시장', v: 50, by, at } */
    function useRecs(id) {
      var o = (uses || {})[id];
      if (!o || typeof o !== 'object') return [];
      return Object.keys(o).map(function (k) {
        var r = o[k] || {};
        return { id: k, d: String(r.d || ''), n: String(r.n || ''), v: Number(r.v) || 0, by: String(r.by || ''), at: Number(r.at) || 0 };
      }).sort(function (a, b) { return a.d === b.d ? (b.at - a.at) : (a.d < b.d ? 1 : -1); });
    }
    function useSum(id, from, to) {
      return useRecs(id).filter(function (r) { return (!from || r.d >= from) && (!to || r.d <= to); })
        .reduce(function (s, r) { return s + (Number(r.v) || 0); }, 0);
    }
    /* 기간 안에 받은 달란트 합계 — 지급 표의 모든 항목(설정에서 지운 예전 항목 포함), 비고는 뺀다 */
    function earnSum(id, from, to) {
      var t = 0;
      Object.keys(tal).forEach(function (s) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return;
        if (from && s < from) return;
        if (to && s > to) return;
        var r = (tal[s] || {})[id];
        if (!r || typeof r !== 'object') return;
        Object.keys(r).forEach(function (k) { if (k === 'note') return; t += Number(r[k]) || 0; });
      });
      return t;
    }
    function talBank(id) {
      var earned = earnSum(id, '', ''), used = useSum(id, '', '');
      return { earned: earned, used: used, bal: earned - used };
    }
    function dataYears() {
      var o = {}, cy = +rkFrom.slice(0, 4), nowY = new Date().getFullYear();
      o[nowY] = 1; o[nowY + 1] = 1;
      if (isFinite(cy) && cy > 1990) o[cy] = 1;
      if (perCfg) { var py = +String(perCfg.h1s).slice(0, 4); if (isFinite(py) && py > 1990) o[py] = 1; }
      Object.keys(tal).forEach(function (s) { var y = +String(s).slice(0, 4); if (isFinite(y) && y > 1990) o[y] = 1; });
      return Object.keys(o).map(Number).sort(function (a, b) { return a - b; });
    }

    /* ⚙ 반기 기간 설정 팝업 — 달란트 시장 일정에 맞춰 상반기·하반기 시작·종료일을 저장(church_talper_*) */
    function showPerSet(curH) {
      if (!canManage) { C.alert('기간 설정은 관리자(오너·부관리자)만 바꿀 수 있습니다.'); return; }
      var y = +rkFrom.slice(0, 4), r1 = halfRange(y, 1), r2 = halfRange(y, 2);
      var o = overlay(520), bx = o.bx;
      var hd = el('div', 'display:flex;align-items:center;gap:8px;');
      hd.appendChild(el('b', 'flex:1;min-width:0;font-size:17px;', '⚙ 반기 기간 설정 (' + y + '년)'));
      var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { o.close(); }; hd.appendChild(cl);
      bx.appendChild(hd);
      bx.appendChild(el('div', 'font-size:12px;color:#64748b;line-height:1.45;margin:2px 0 8px;white-space:pre-line;',
        '달란트 시장(장터) 일정에 맞춰 상반기·하반기 시작일과 종료일을 정하는 곳입니다.\n' +
        '저장하면 함께 쓰는 모든 기기에서 같은 기간으로 합산되고, 다음 해에는 같은 월·일로 적용됩니다.' +
        (perCfg ? '' : '\n지금은 기본값(1~6월 · 7~12월)으로 계산하고 있습니다.')));
      var ins = {};
      [[1, '상반기'], [2, '하반기']].forEach(function (h) {
        var r = h[0] === 1 ? r1 : r2;
        var box = el('div', 'border:1px solid #e2e8f0;border-radius:10px;padding:8px;margin-bottom:8px;');
        box.appendChild(el('div', 'font-weight:700;font-size:13px;color:#1e3a8a;margin-bottom:4px;', h[1] + (curH === h[0] ? '  ← 지금 보고 있는 기간' : '')));
        var row = el('div', 'display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:4px;align-items:center;');
        var a = el('input', '', undefined, 'ch-input'); a.type = 'date'; a.value = r[0]; a.title = h[1] + ' 시작일';
        var b = el('input', '', undefined, 'ch-input'); b.type = 'date'; b.value = r[1]; b.title = h[1] + ' 종료일';
        row.appendChild(a); row.appendChild(el('span', 'font-size:12px;color:#64748b;text-align:center;', '~')); row.appendChild(b);
        box.appendChild(row); bx.appendChild(box);
        ins[h[0]] = [a, b];
      });
      var act = el('div', 'display:flex;gap:6px;flex-wrap:wrap;');
      var sv = el('button', 'flex:1 1 auto;', '저장', 'ch-btn primary'); sv.type = 'button';
      sv.onclick = function () {
        var v = {};
        for (var h = 1; h <= 2; h++) {
          var a = ins[h][0].value, b = ins[h][1].value;
          if (!dateStr(a) || !dateStr(b)) { C.alert(halfName(h) + ' 시작일과 종료일을 모두 골라 주세요.'); return; }
          if (a > b) { C.alert(halfName(h) + ' 시작일이 종료일보다 늦습니다.'); return; }
          v['h' + h + 's'] = a; v['h' + h + 'e'] = b;
        }
        req(PP, 'PUT', v).then(function () {
          perCfg = v;
          var h = curH || halfOfRange(rkFrom, rkTo) || halfOf(new Date()), r = halfRange(y, h);
          rkFrom = r[0]; rkTo = r[1];
          o.close(); draw();
        }).catch(function (e) {
          C.alert('기간 설정 저장 실패: ' + e.message + '\n(파이어베이스 규칙에서 church_talper_* 쓰기가 풀려 있는지 확인해 주세요)');
        });
      };
      var rs = el('button', '', '기본값으로', 'ch-btn sm'); rs.type = 'button';
      rs.onclick = function () {
        var d = defPer(y);
        ins[1][0].value = d.h1s; ins[1][1].value = d.h1e; ins[2][0].value = d.h2s; ins[2][1].value = d.h2e;
      };
      act.appendChild(C.adminMark(sv)); act.appendChild(rs); bx.appendChild(act);
      bx.appendChild(el('div', 'font-size:11.5px;color:#94a3b8;margin-top:6px;', '설정은 ' + NAMES[div] + ' 달란트 현황에만 적용됩니다.'));
    }

    /* 학생 한 명의 기간 내 지급 내역 팝업 (뒤로가기 → 이 팝업만 닫힘: MH) */
    function showTalRow(r) {
      var s = stu[r.id] || {}, o = overlay(660), bx = o.bx;
      var hd = el('div', 'display:flex;align-items:center;gap:8px;');
      hd.appendChild(el('b', 'flex:1;min-width:0;font-size:18px;', (s.name || '') + ' 달란트 내역'));
      var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { o.close(); }; hd.appendChild(cl);
      bx.appendChild(hd);
      var sub = el('div', 'font-size:12.5px;color:#64748b;margin:2px 0 8px;');
      sub.appendChild(document.createTextNode(stuCls(r.id) || '반 미지정'));
      stuTeachers(r.id).forEach(function (n, i) { sub.appendChild(document.createTextNode(i ? ', ' : ' · ')); sub.appendChild(C.nameEl(n)); });
      bx.appendChild(sub);
      var paid = r.days.filter(function (d) { return d.v !== 0; }).length;
      var pb = el('div', 'background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px 10px;margin-bottom:8px;');
      pb.appendChild(el('div', 'font-size:12px;color:#92400e;', '📅 ' + rkPeriodText()));
      pb.appendChild(el('div', 'font-size:22px;font-weight:800;color:#b45309;line-height:1.25;', '총 ' + r.tot + '개'));
      pb.appendChild(el('div', 'font-size:11.5px;color:#64748b;', rkFrom + ' ~ ' + rkTo + ' · 지급 ' + paid + '회 · ' + r.days.length + '주 기록'));
      bx.appendChild(pb);

      /* 🪙 달란트 통장 — 전체 적립 / 사용 / 잔액 + 사용(차감) 내역 입력·삭제 */
      var bankBox = el('div');
      bx.appendChild(bankBox);
      var useForm = el('div', 'display:none;border:1px dashed #cbd5e1;border-radius:9px;padding:6px;margin-top:6px;background:#fff;');
      var uDate = el('input', '', undefined, 'ch-input'); uDate.type = 'date'; uDate.value = fmt(new Date()); uDate.title = '사용한 날짜';
      var uVal = el('input', '', undefined, 'ch-input'); uVal.type = 'number'; uVal.step = '1'; uVal.inputMode = 'numeric'; uVal.placeholder = '개수'; uVal.title = '사용한 달란트 개수';
      var uItem = el('input', '', undefined, 'ch-input'); uItem.placeholder = '사용처 (예: 달란트 시장)';
      var uRow = el('div', 'display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:4px;');
      uRow.appendChild(uDate); uRow.appendChild(uVal);
      var uActs = el('div', 'display:flex;gap:4px;margin-top:4px;');
      var uSave = el('button', '', '저장', 'ch-btn sm primary'); uSave.type = 'button';
      var uCancel = el('button', '', '취소', 'ch-btn sm'); uCancel.type = 'button';
      uActs.appendChild(uSave); uActs.appendChild(uCancel);
      useForm.appendChild(uItem); useForm.appendChild(uRow); useForm.appendChild(uActs);

      function paintBank() {
        bankBox.textContent = '';
        var b = talBank(r.id), can = usePerm(r.id);   /* 사용 차감·삭제는 관리자 또는 본인 담당 반 학생만 */
        var bb = section('🪙 달란트 통장');
        var line = el('div', 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:2px 0 6px;');
        [['총 적립', b.earned, '#b45309'], ['사용', b.used, '#b91c1c'], ['잔액', b.bal, '#0f766e']].forEach(function (x) {
          var c = el('div', 'background:#fff;border:1px solid #e2e8f0;border-radius:9px;padding:6px 4px;text-align:center;');
          c.appendChild(el('div', 'font-size:11.5px;color:#64748b;font-weight:700;', x[0]));
          c.appendChild(el('div', 'font-size:18px;font-weight:800;line-height:1.2;color:' + x[2] + ';', String(x[1])));
          line.appendChild(c);
        });
        bb.appendChild(line);
        var recs = useRecs(r.id);
        if (!recs.length) bb.appendChild(el('div', 'font-size:12.5px;color:#94a3b8;', '아직 사용 내역이 없습니다.' + (can ? ' 「＋ 사용 추가」로 달란트 시장에서 쓴 달란트를 적어 두세요.' : '')));
        recs.forEach(function (u2) {
          var row2 = el('div', 'display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid #e2e8f0;font-size:13px;');
          row2.appendChild(el('span', 'flex:0 0 auto;color:#64748b;font-size:12px;white-space:nowrap;', u2.d ? mdy(u2.d) : '—'));
          row2.appendChild(el('span', 'flex:1 1 auto;min-width:0;', u2.n || '사용'));
          row2.appendChild(el('b', 'flex:0 0 auto;color:#b91c1c;white-space:nowrap;', '-' + u2.v + '개'));
          if (can) {
            var xb = el('button', '', '✕', 'ch-btn sm danger'); xb.type = 'button'; xb.title = '이 사용 내역 지우기';
            xb.onclick = async function () {
              if (!(await C.confirm((u2.d ? mdy(u2.d) + ' ' : '') + (u2.n || '사용') + ' -' + u2.v + '개 내역을 지울까요?'))) return;
              req(UP + '/' + r.id + '/' + u2.id, 'DELETE').then(function () {
                if (uses[r.id]) delete uses[r.id][u2.id];
                paintBank(); draw();
              }).catch(function (e) { C.alert('삭제 실패: ' + e.message); });
            };
            row2.appendChild(xb);
          }
          bb.appendChild(row2);
        });
        if (can) {
          var add = el('button', '', '＋ 사용 추가', 'ch-btn sm primary'); add.type = 'button'; add.style.marginTop = '6px';
          add.onclick = function () { useForm.style.display = ''; try { uItem.focus(); } catch (e) {} };
          bb.appendChild(add);
          bb.appendChild(useForm);
          uSave.onclick = async function () {
            var v = Math.abs(Number(uVal.value) || 0), d = uDate.value || fmt(new Date()), n = uItem.value.trim() || '달란트 사용';
            if (!v) { await C.alert('사용한 달란트 개수를 입력하세요.'); try { uVal.focus(); } catch (e) {} return; }
            var uid2 = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
            var rec2 = { d: d, n: n, v: v, by: (user && user.name) || '', at: Date.now() };
            uSave.disabled = true;
            req(UP + '/' + r.id + '/' + uid2, 'PUT', rec2).then(function () {
              uses[r.id] = uses[r.id] || {}; uses[r.id][uid2] = rec2;
              uSave.disabled = false; uVal.value = ''; uItem.value = ''; useForm.style.display = 'none';
              paintBank(); draw();
            }).catch(function (e) { uSave.disabled = false; C.alert('저장 실패: ' + e.message); });
          };
          uCancel.onclick = function () { useForm.style.display = 'none'; };
        }
        bankBox.appendChild(bb);
      }
      paintBank();
      var cts = cats.map(function (c) { return { l: c.n, v: r.by[c.k] || 0 }; }).filter(function (x) { return x.v; });
      if (cts.length) {
        var cmax = cts.reduce(function (m, x) { return Math.max(m, x.v); }, 0);
        var cb = section('항목별 합계');
        cts.forEach(function (x) { cb.appendChild(hbar(x.l, x.v, cmax, x.v + '개', '#f59e0b')); });
        bx.appendChild(cb);
      }
      /* 날짜별 내역 — 달란트 지급 표와 같은 항목 열로 칸칸이 (항목 설정을 바꾸면 그대로 따라간다) */
      var db = section('받은 내역 · 날짜별 (최신순)');
      if (!r.days.length) db.appendChild(el('div', 'color:#94a3b8;padding:8px 2px;font-size:13px;', '이 기간에 받은 달란트가 없습니다.'));
      else {
        var multiYear = rkFrom.slice(0, 4) !== rkTo.slice(0, 4);
        var known = {}; cats.forEach(function (c) { known[c.k] = 1; });
        var cols = cats.slice();
        /* 설정에서 지운 예전 항목도 칸으로 보여 준다 (합계와 어긋나지 않게) */
        r.days.forEach(function (d) {
          var rec = ((tal[d.s] || {})[r.id]) || {};
          Object.keys(rec).forEach(function (k) {
            if (k === 'note' || known[k]) return;
            if (!(Number(rec[k]) || 0)) return;
            known[k] = 1; cols.push({ k: k, n: rkCatName(k), v: null, old: 1 });
          });
        });
        var wrap = el('div', '', undefined, 'ch-tald-wrap');
        var t = el('table', '', undefined, 'ch-tal ch-tal-d');
        var hr = el('tr');
        hr.appendChild(el('th', '', '날짜', 'dth'));
        cols.forEach(function (c) { hr.appendChild(catHead(c)); });
        hr.appendChild(el('th', '', '비고', 'dnth'));
        hr.appendChild(el('th', '', '합계', 'dsvh'));
        hr.appendChild(el('th', '', '수정', 'dedh'));
        t.appendChild(hr);
        var colSum = {}, grand = 0;
        r.days.forEach(function (d) {
          var rec = ((tal[d.s] || {})[r.id]) || {}, dt = parse(d.s), sum = 0;
          var tr = el('tr'), td0 = el('td', '', undefined, 'ddt');
          td0.title = (multiYear ? d.s : mdy(d.s)) + '(' + DOW[dt.getDay()] + ') 달란트 지급으로 이동';
          if (multiYear) td0.appendChild(el('i', '', d.s.slice(2, 4) + '.', 'dyr'));
          td0.appendChild(el('b', '', mdy(d.s), 'dmd'));
          td0.appendChild(el('span', '', '(' + DOW[dt.getDay()] + ')', 'ddow'));
          tr.appendChild(td0);
          cols.forEach(function (c) {
            var v = Number(rec[c.k]) || 0; sum += v; colSum[c.k] = (colSum[c.k] || 0) + v;
            tr.appendChild(el('td', '', v ? String(v) : '·', 'dc' + (v ? ' on' : '')));
          });
          grand += sum;
          var nt = el('td', '', undefined, 'dnt');
          if (d.note) { nt.title = d.note; nt.appendChild(el('span', '', d.note, 'dntx')); nt.appendChild(el('span', '', '📝', 'dnem')); nt.classList.add('has'); }
          else nt.appendChild(document.createTextNode('·'));
          tr.appendChild(nt);
          tr.appendChild(el('td', '', (sum > 0 ? '+' : '') + sum, 'dsv'));
          var ed = el('td', '', undefined, 'ded');
          if (talPerm(r.id)) {
            var eb = el('button', '', '수정', 'tald-ed'); eb.type = 'button';
            eb.title = mdy(d.s) + ' 달란트 지급 화면에서 고치기';
            eb.onclick = function () { goEdit(d.s); };
            ed.appendChild(eb);
          } else { ed.appendChild(el('span', '', '🔒', 'tald-lock')); ed.title = '담당 반 교사만 수정할 수 있습니다'; }
          tr.appendChild(ed);
          t.appendChild(tr);
          if (d.note) {   /* 좁은 화면에서는 비고를 다음 줄에 통으로 (글자가 잘리지 않게) */
            var nr = el('tr', '', undefined, 'dnote'), ntd = el('td');
            ntd.colSpan = cols.length + 4; ntd.textContent = '📝 ' + d.note;
            nr.appendChild(ntd); t.appendChild(nr);
          }
        });
        var fr = el('tr'); fr.appendChild(el('td', '', '합계', 'ddt sum'));
        cols.forEach(function (c) { fr.appendChild(el('td', '', String(colSum[c.k] || 0), 'dc dsum')); });
        fr.appendChild(el('td', '', undefined, 'dnt'));
        fr.appendChild(el('td', '', String(grand), 'dsv dsum'));
        fr.appendChild(el('td', '', undefined, 'ded'));
        t.appendChild(fr);
        wrap.appendChild(t); db.appendChild(wrap);
        db.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin-top:5px;',
          talPerm(r.id) ? '「수정」을 누르면 이 날짜의 달란트 지급 화면으로 바로 넘어갑니다. (· 는 받지 않은 항목)' : '🔒 담당 반 교사만 수정할 수 있습니다. (· 는 받지 않은 항목)'));
      }
      bx.appendChild(db);

      /* 그 날짜의 「달란트 지급」으로 이동: 팝업을 닫고(뒤로가기 히스토리 정리) 탭·날짜·학생 행을 맞춘다 */
      function goEdit(day) {
        o.close();
        setTab('tal');
        wk = day;

        jumpTo = { s: day, id: r.id }; hitId = r.id;
        draw();
      }
    }

    function drawRank() {
      ensureRange();
      var rows = rkRows();
      /* 순위: 기간 총합 많은 순, 동점은 이름순 (표시 순서와 무관하게 같은 순위) */
      rows.slice().sort(function (a, b) { return b.tot - a.tot || byName(a, b); }).forEach(function (r, i, arr) {
        r.rank = (i > 0 && arr[i - 1].tot === r.tot) ? arr[i - 1].rank : i + 1;
      });
      var shown = rows.slice();
      if (rkSort === 'many') shown.sort(function (a, b) { return b.tot - a.tot || byName(a, b); });
      else if (rkSort === 'few') shown.sort(function (a, b) { return a.tot - b.tot || byName(a, b); });
      /* 학년 순은 visible() 가 이미 학년 오름차순 → 같은 학년 안 이름 가나다순 */

      var total = rows.reduce(function (s, r) { return s + r.tot; }, 0);
      var paid = rows.filter(function (r) { return r.days.length; }).length;

      /* 1) 합산 기간 — 기본은 접혀 있어 공백이 없고, 상단 필터의 「📅 2026 하반기 ▾」 버튼을 눌렀을 때만 펼친다 */
      if (perOpen) {
        var perBox = section('📅 달란트 합산 기간');
        perBox.className += ' ch-rk-perbox';
        var cy = +rkFrom.slice(0, 4), yrs = dataYears();
        var l1 = el('div', '', undefined, 'ch-rk-line');
        var ys = el('select', 'flex:1 1 auto;width:auto;min-width:0;height:34px;margin:0;padding:0 6px;font-size:13px;', undefined, 'ch-input');
        yrs.forEach(function (y) { var op = el('option', '', y + '년'); op.value = String(y); ys.appendChild(op); });
        ys.value = String(cy);
        ys.onchange = function () { var h = halfOfRange(rkFrom, rkTo) || 1, r = halfRange(+ys.value, h); rkFrom = r[0]; rkTo = r[1]; draw(); };
        l1.appendChild(ys);
        var hNow = halfOfRange(rkFrom, rkTo);
        [[1, '상반기'], [2, '하반기']].forEach(function (h) {
          var b = el('button', '', h[1], 'ch-btn sm' + (hNow === h[0] ? ' primary' : '')); b.type = 'button';
          b.title = h[1] + ' 기간으로 합산 (' + halfRange(+rkFrom.slice(0, 4), h[0])[0] + ' ~ ' + halfRange(+rkFrom.slice(0, 4), h[0])[1] + ')';
          b.onclick = function () { var r = halfRange(+rkFrom.slice(0, 4), h[0]); rkFrom = r[0]; rkTo = r[1]; draw(); };
          l1.appendChild(b);
        });
        /* ⚙ 기간(상·하반기 전체 기간 저장)은 관리자만 — 일반 교사는 위의 기간 고르기로 자기 화면만 바꾼다 */
        if (canManage) {
          var gb = el('button', '', '⚙ 기간', 'ch-btn sm'); gb.type = 'button';
          gb.title = '상반기·하반기 기간 설정 (달란트 시장 일정에 맞게 · 관리자만)';
          gb.onclick = function () { showPerSet(hNow); };
          l1.appendChild(C.adminMark(gb));
        }
        var perBody = el('div', '', undefined, 'ch-rk-perbody');
        perBody.appendChild(l1);
        var l2 = el('div', '', undefined, 'ch-rk-line ch-rk-dates');
        var d1 = el('input', '', undefined, 'ch-input'); d1.type = 'date'; d1.value = rkFrom; d1.title = '시작일';
        d1.onchange = function () { if (!d1.value) return; rkFrom = d1.value; if (rkTo < rkFrom) rkTo = rkFrom; draw(); };
        var d2 = el('input', '', undefined, 'ch-input'); d2.type = 'date'; d2.value = rkTo; d2.title = '종료일';
        d2.onchange = function () { if (!d2.value) return; rkTo = d2.value; if (rkFrom > rkTo) rkFrom = rkTo; draw(); };
        l2.appendChild(d1); l2.appendChild(el('span', 'font-size:12px;color:#64748b;text-align:center;', '~')); l2.appendChild(d2);
        perBody.appendChild(l2);
        var l3 = el('div', '', undefined, 'ch-rk-line');
        function shiftHalf(n) {
          var h = halfOfRange(rkFrom, rkTo) || 1, y = +rkFrom.slice(0, 4);
          var idx = y * 2 + (h - 1) + n, r = halfRange(Math.floor(idx / 2), (idx % 2) + 1);
          rkFrom = r[0]; rkTo = r[1]; draw();
        }
        [['◀ 이전', function () { shiftHalf(-1); }], ['이번 반기', function () { var d = new Date(), r = halfRange(d.getFullYear(), halfOf(d)); rkFrom = r[0]; rkTo = r[1]; draw(); }],
          ['다음 ▶', function () { shiftHalf(1); }], ['전체', function () { var r = allRange(); rkFrom = r[0]; rkTo = r[1]; draw(); }]].forEach(function (t) {
          var b = el('button', '', t[0], 'ch-btn sm'); b.type = 'button'; b.onclick = t[1]; l3.appendChild(b);
        });
        perBody.appendChild(l3);
        perBody.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin-top:4px;white-space:pre-line;',
          '상반기 ' + mdy(halfRange(cy, 1)[0]) + '~' + mdy(halfRange(cy, 1)[1]) + ' · 하반기 ' + mdy(halfRange(cy, 2)[0]) + '~' + mdy(halfRange(cy, 2)[1]) +
          (perCfg ? '  (⚙ 기간에서 정한 날짜)' : '  (기본값' + (canManage ? ' — ⚙ 기간에서 달란트 시장 일정에 맞게 바꿀 수 있습니다' : '') + ')') + '\n날짜를 직접 바꾸면 그 기간으로 다시 계산됩니다.'));
        perBox.appendChild(perBody);
        main.appendChild(perBox);
      }

      /* 2) 요약 */
      var sum = section('🪙 ' + rkPeriodText() + ' 달란트 총합');
      sum.className += ' ch-sum-card ch-rank-sum';
      sum.appendChild(el('div', 'font-size:22px;font-weight:800;color:#b45309;line-height:1.15;', '총 ' + total + '개'));
      var totUse = rows.reduce(function (s2, r) { return s2 + r.use; }, 0), totBal = rows.reduce(function (s2, r) { return s2 + r.bank.bal; }, 0);
      sum.appendChild(el('div', 'font-size:12.5px;color:#0f766e;font-weight:700;margin-top:1px;', '적립 ' + total + ' · 사용 ' + totUse + ' · 남은 잔액 ' + totBal + '개'));
      sum.appendChild(el('div', 'font-size:12.5px;color:#64748b;line-height:1.3;', '학생 ' + rows.length + '명 · 1인 평균 ' + (rows.length ? (total / rows.length).toFixed(1) : 0) + '개 · 받은 학생 ' + paid + '명'));
      sum.appendChild(el('div', '', rkFrom + ' ~ ' + rkTo + ' · 잔액 = 전체 적립 − 전체 사용', 'ch-sum-cap'));
      main.appendChild(sum);

      /* 3) 학생별 기간 총합 목록 (누르면 상세 팝업) */
      var csv = csvBtn('⬇ 받기', function () {
        var head = ['이름', '학년/반', '담당 교사'].concat(cats.map(function (c) { return c.n; }), ['기간 적립', '기간 사용', '잔액', '전체 적립', '전체 사용', '지급 횟수', '순위']);
        var body = rows.map(function (r) {
          return [stu[r.id].name, stu[r.id].grade || '', stu[r.id].teacher || ''].concat(cats.map(function (c) { return r.by[c.k] || 0; }),
            [r.tot, r.use, r.bank.bal, r.bank.earned, r.bank.used, r.days.filter(function (d) { return d.v !== 0; }).length, r.rank]);
        });
        dl(NAMES[div] + '_달란트_' + rkFrom + '~' + rkTo + '.csv', [['기간', rkFrom + ' ~ ' + rkTo]].concat([head], body));
      });
      var lb = section('🏆 학생별 기간 총합', csv);
      lb.className += ' ch-rk-total';
      var srt = el('div', '', undefined, 'ch-rk-sorts');
      [['grade', '학년 순'], ['many', '많은 순'], ['few', '적은 순']].forEach(function (t) {
        var b = el('button', '', t[1], 'ch-btn sm' + (rkSort === t[0] ? ' primary' : '')); b.type = 'button';
        b.onclick = function () { rkSort = t[0]; draw(); };
        srt.appendChild(b);
      });
      lb.appendChild(srt);
      lb.appendChild(el('div', '', '이름을 누르면 이 기간에 언제·무엇으로 받았는지 열립니다.', 'ch-rk-hint'));
      if (!shown.length) lb.appendChild(el('div', 'color:#94a3b8;padding:10px;', '표시할 학생이 없습니다.'));
      shown.forEach(function (r) {
        var s = stu[r.id] || {};
        var row = el('div', '', undefined, 'ch-rk-row'); row.title = (s.name || '') + ' 기간 내역 보기';
        row.onclick = function () { showTalRow(r); };
        row.appendChild(el('span', '', r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank + '위', 'ch-rk-rank' + (r.rank <= 3 ? '' : ' low')));
        var nm = el('div', '', undefined, 'ch-rk-nm');
        var nmLine = el('div', '', undefined, 'ch-rk-name');
        nmLine.appendChild(document.createTextNode(s.name || ''));
        var bdK = bdBadge(r.id); if (bdK) nmLine.appendChild(bdK);
        nm.appendChild(nmLine);
        var sb = el('div', '', undefined, 'ch-rk-sub');
        sb.appendChild(document.createTextNode(stuCls(r.id) || '반 미지정'));
        stuTeachers(r.id).forEach(function (n, i) { sb.appendChild(document.createTextNode(i ? ', ' : ' · ')); sb.appendChild(C.nameEl(n)); });
        sb.appendChild(document.createTextNode(' · ' + r.days.filter(function (d) { return d.v !== 0; }).length + '회'));
        nm.appendChild(sb); row.appendChild(nm);
        /* 달란트 통장: 이 기간 적립 · 사용 · 남은 잔액 (잔액 = 전체 적립 − 전체 사용) */
        var bb = el('div', '', undefined, 'ch-rk-sub ch-rk-bank');
        bb.style.color = '#0f766e'; bb.style.fontWeight = '700';
        bb.textContent = '적립 ' + r.tot + ' · 사용 ' + r.use + ' · 잔액 ' + r.bank.bal + '개';
        bb.title = '이 기간 적립 ' + r.tot + '개 · 이 기간 사용 ' + r.use + '개\n잔액 ' + r.bank.bal + '개 (전체 적립 ' + r.bank.earned + ' − 전체 사용 ' + r.bank.used + ')';
        nm.appendChild(bb);
        row.appendChild(el('span', '', r.tot + '개', 'ch-rk-tot'));
        row.appendChild(el('span', '', '›', 'ch-rk-go'));
        lb.appendChild(row);
      });
      main.appendChild(lb);

      /* 4) 기간 항목별 합계 */
      var cts = cats.map(function (c) { return { l: c.n, v: rows.reduce(function (s2, r) { return s2 + (r.by[c.k] || 0); }, 0) }; }).filter(function (x) { return x.v; });
      if (cts.length) {
        var cb = section('📊 ' + rkPeriodText() + ' 항목별 합계');
        var cmax = cts.reduce(function (m, x) { return Math.max(m, x.v); }, 0);
        cts.forEach(function (x) { cb.appendChild(hbar(x.l, x.v, cmax, x.v + '개', '#f59e0b')); });
        main.appendChild(cb);
      }
    }

    function stuForm(id, rec) {
      rec = rec || {};
      /* 학생 추가는 관리자(오너·부관리자)만 — 담당 교사는 자기 반 학생 인적사항만 고칠 수 있다 */
      if (!id && !canManage) { C.alert('학생 추가는 관리자(오너·부관리자)만 할 수 있습니다.\n인적사항 수정은 담당 반 학생 카드에서 할 수 있습니다.'); return; }
      /* 수정·추가 화면은 명단 위에 끼어들지 않고 팝업(모달)으로 뜨게 한다 */
      var o = overlay(520);
      var hd = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:8px;');
      hd.appendChild(el('b', 'flex:1;min-width:0;font-size:15px;', (id ? '✏️ 학생 수정' : '➕ 학생 추가')));
      var xb = el('button', '', '닫기', 'ch-btn sm'); xb.type = 'button'; xb.onclick = function () { o.close(); };
      hd.appendChild(xb); o.bx.appendChild(hd);
      var box = el('div', '', undefined, 'ch-form'), f = {};
      /* 옛 「보호자 번호」 하나로만 저장된 학생: 값을 지우지 않고 부/모 칸으로 옮길 수 있게 안내 */
      var legacy = String(rec.gphone || '').trim();
      var legacyHint = !rec.fphone && !rec.mphone && legacy ? legacy : '';
      [['name', '이름'], ['grade', isYouth ? '학년/반 (예: 중1, 고1)' : '학년/반 (예: 1학년, 햇살반)'], ['teacher', '담당 교사'], ['birth', '생년월일 (모르면 비워 두세요 · 선택)', 'date'], ['phone', '본인 연락처 (있으면)', 'tel'], ['fphone', '부 연락처 (아버지)', 'tel'], ['mphone', '모 연락처 (어머니)', 'tel'], ['lta', '장기 결석 시작일 (비우면 정상 출석 대상)', 'date'], ['note', '특이사항', 'ta']].forEach(function (c) {
        box.appendChild(el('label', '', c[1], 'ch-flabel'));
        var i = c[2] === 'ta' ? el('textarea', '', undefined, 'ch-input') : el('input', '', undefined, 'ch-input');
        if (c[2] === 'ta') i.rows = 2; else i.type = c[2] || 'text';
        i.value = rec[c[0]] || ''; f[c[0]] = i;
        if (c[0] === 'birth') {
          /* 생일은 선택 — 안드로이드 날짜 선택기는 한 번 고른 날을 지우기 어려워 「비우기」를 둔다 */
          var bdRow = el('div', 'display:flex;gap:6px;align-items:center;');
          i.style.flex = '1 1 auto'; i.style.minWidth = '0';
          var bdClr = el('button', 'flex:0 0 auto;', '비우기', 'ch-btn sm'); bdClr.type = 'button'; bdClr.title = '생일을 모르면 비워 두세요';
          bdClr.onclick = function () { i.value = ''; };
          bdRow.appendChild(i); bdRow.appendChild(bdClr); box.appendChild(bdRow);
        } else box.appendChild(i);
        if (c[0] === 'grade' && isYouth) {
          /* 중고등부 학년 선택 옵션: 중1·중2·중3·고1·고2·고3 (직접 입력도 가능) */
          i.setAttribute('list', 'chYouthGradeList');
          i.placeholder = '예: 중1, 고1';
          var yd = document.createElement('datalist'); yd.id = 'chYouthGradeList';
          YOUTH_REC_GRADES.forEach(function (g) { var op = document.createElement('option'); op.value = g; yd.appendChild(op); });
          box.appendChild(yd);
        }
        if (c[0] === 'mphone' && legacyHint) {
          var lg = el('div', 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:4px 0 0;font-size:12.5px;color:#64748b;');
          lg.appendChild(el('span', '', '기존 보호자 번호 ' + legacyHint + ' — 지금은 카드에 「보호자」로 보입니다.'));
          [['부에 넣기', 'fphone'], ['모에 넣기', 'mphone']].forEach(function (x) {
            var b = el('button', '', x[0], 'ch-btn sm'); b.type = 'button';
            b.onclick = function () { f[x[1]].value = legacyHint; };
            lg.appendChild(b);
          });
          box.appendChild(lg);
        }
      });
      /* 1226-15: 내 쪽 부·모 번호가 비어 있고 생기부에 번호가 있으면 빈 칸에 안내(placeholder)만 보여 준다 — 저장 값은 건드리지 않는다 */
      if (id && recordPerm(id)) {
        var rFb = recPhoneFallback(id);
        if (!f.fphone.value && rFb.fphone) { f.fphone.placeholder = '생기부 ' + rFb.fphone; f.fphone.title = '생활기록부 가족사항에 있는 번호입니다. 여기에 적어 저장하면 학생현황에도 저장됩니다.'; }
        if (!f.mphone.value && rFb.mphone) { f.mphone.placeholder = '생기부 ' + rFb.mphone; f.mphone.title = '생활기록부 가족사항에 있는 번호입니다. 여기에 적어 저장하면 학생현황에도 저장됩니다.'; }
      }
      /* 반(클래스) — 고르면 학년/반 글자도 맞춰 넣는다. 관리자가 아니면 자기 담당 반만 고를 수 있다 */
      var cList = C.cls.list(classes, div).filter(function (c) { return canManage || ownCids.indexOf(c.cid) >= 0; }), csel = null;
      if (cList.length) {
        box.appendChild(el('label', '', '반', 'ch-flabel'));
        csel = el('select', '', undefined, 'ch-input');
        var oc = document.createElement('option'); oc.value = ''; oc.textContent = '반 없음'; csel.appendChild(oc);
        cList.forEach(function (c) { var o = document.createElement('option'); o.value = c.cid; o.textContent = C.cls.shortName(c); csel.appendChild(o); });
        csel.value = C.cls.ofStudent(classes, rec, div) || '';
        csel.onchange = function () {
          var c = csel.value ? classes[csel.value] : null;
          if (c && !f.grade.value.trim()) f.grade.value = C.cls.stripDept(c.name);
        };
        box.appendChild(csel);
      }
      var hl = el('label', 'display:flex;gap:6px;align-items:center;margin-top:8px;'); var hc = el('input'); hc.type = 'checkbox'; hc.checked = !!rec.hasPhone;
      hl.appendChild(hc); hl.appendChild(el('span', '', '본인 연락처 있음')); box.appendChild(hl);
      f.phone.oninput = function () { if (f.phone.value.trim()) hc.checked = true; };
      /* 저장·취소는 팝업 아래에 붙여 둔다 — 목록이 길어도 버튼이 화면 밖으로 밀리지 않는다 */
      var act = el('div', 'position:sticky;bottom:-14px;margin:10px -14px -14px;padding:10px 14px;background:#fff;border-top:1px solid #e2e8f0;border-radius:0 0 14px 14px;display:flex;gap:8px;justify-content:flex-end;', undefined, 'ch-actions');
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
      var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button'; cn.onclick = function () { o.close(); };
      sv.onclick = function () {
        if (!(canManage || (canEdit && (!id || editPerm(id))))) { C.alert('학생 인적사항은 관리자와 담당 반 교사만 수정할 수 있습니다.'); return; }
        var out = { updatedBy: user.name, updatedAt: Date.now(), hasPhone: hc.checked || !!f.phone.value.trim() };
        ['name', 'grade', 'teacher', 'birth', 'phone', 'fphone', 'mphone', 'note', 'lta'].forEach(function (k) { out[k] = f[k].value.trim(); });
        /* 옛 보호자 번호는 지우지 않고 그대로 둔다. 부/모 칸에 같은 번호가 들어갔을 때만 중복 저장을 피한다 */
        out.gphone = String(rec.gphone || '').trim();
        if (out.gphone && (out.gphone === out.fphone || out.gphone === out.mphone)) out.gphone = '';
        if (!out.lta) delete out.lta;
        if (!out.birth) delete out.birth;
        if (csel) {
          if (csel.value && classes[csel.value]) {
            out.cid = csel.value;
            if (!out.grade) out.grade = C.cls.stripDept(classes[csel.value].name);
          } else delete out.cid;
        }
        if (!out.name) { C.alert('이름을 입력하세요.'); return; }
        var nid = id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
        sv.disabled = true;
        req(SP + '/' + nid, 'PUT', out).then(function () { stu[nid] = out; o.close(); draw(); })
          .catch(function (e) { sv.disabled = false; C.alert('저장 실패: ' + e.message); });
      };
      act.appendChild(sv); act.appendChild(cn); o.bx.appendChild(box); o.bx.appendChild(act);
    }

    /* ---- 학생별 생활기록부 (1224-171) ----
       구글 시트 양식(인적사항 · 가족사항 · 출결사항 및 특기사항 · 교회학교 생활 및 종합의견)을 그대로 따른다.
       사진 칸은 제외. 저장 경로 church_record_<div>/<학생id>. */
    function recGuessGrade(s, id) {
      /* 반 이름(3세반·3학년 …)을 먼저 보고, 없으면 학생의 학년 글자를 본다. 예전 「5·6·7세」 글자만 남은
         학생은 3·4·5세와 맞지 않으므로 기본은 맨 아래(3세)로 둔다 */
      var cands = [];
      if (id) cands.push(stuCls(id));
      cands.push(String((s && s.grade) || ''));
      for (var c = 0; c < cands.length; c++) {
        var g = cands[c];
        for (var i = 0; i < GRADES.length; i++) if (g.indexOf(GRADES[i]) >= 0) return GRADES[i];
      }
      return GRADES[0];
    }
    function showRecord(id) {
      /* 직접 열기 차단: 권한 없는 계정은 팝업을 만들지 않는다 */
      if (!recordPerm(id)) { recToast(recordDenyMsg()); return; }
      var st = stu[id] || {};
      var doc = recNorm(recs[id]);
      var autoName = String(st.name || '');
      var autoBirth = doc.birth || String(st.birth || '');
      var autoMobile = doc.mobile || String(st.phone || st.mphone || st.fphone || st.gphone || '');
      /* 1226-15: 생기부 쪽 부모 번호가 비어 있으면 학생현황의 부·모·보호자 번호를 빌려 표시(저장하면 생기부에는 빈 값 유지) */
      var stuPh = { fphone: phStr(st.fphone), mphone: phStr(st.mphone), gphone: phStr(st.gphone), phone: phStr(st.phone) };
      function stuBorrowPhone(role) {
        if (role === 'f') return phOk(stuPh.fphone) ? stuPh.fphone : '';
        if (role === 'm') return phOk(stuPh.mphone) ? stuPh.mphone : '';
        if (role === 'g') return phOk(stuPh.gphone) ? stuPh.gphone : '';
        if (role === 'p') { var arr = [stuPh.fphone, stuPh.mphone, stuPh.gphone].filter(phOk); return arr[0] || ''; }
        return '';
      }
      function stuBorrowBadge() { var b = el('span', '', '학생현황', 'ch-ph-src'); b.title = '학생현황에 있는 번호를 불러와 보여 줍니다'; return b; }
      /* 첫 화면은 기록 유무와 상관없이 현재 학년 탭으로 연다 */
      var curG = recGuessGrade(st, id);
      var o = overlay(640), bx = o.bx;
      o.ov.id = 'chRecOverlay';
      function cleanPrint() {
        document.body.classList.remove('ch-printing-record');
        var ps = document.getElementById('chRecPrint'); if (ps && ps.parentNode) ps.parentNode.removeChild(ps);
      }
      o.beforeClose = cleanPrint;

      function inputEl(val, type, ph) { var i = el('input'); i.type = type || 'text'; i.value = val == null ? '' : String(val); if (ph) i.placeholder = ph; return i; }
      function selectEl(opts, val) {
        var s = el('select');
        opts.forEach(function (x) { var op = el('option', '', x[1]); op.value = x[0]; s.appendChild(op); });
        s.value = val == null ? '' : String(val);
        if (s.selectedIndex < 0) s.selectedIndex = 0;
        return s;
      }
      function fld(label, ctl, full) {
        var f = el('label', '', undefined, 'ch-rec-f' + (full ? ' full' : ''));
        f.appendChild(el('span', '', label));
        f.appendChild(ctl);
        return f;
      }
      function growArea(t) { t.style.height = 'auto'; var h = t.scrollHeight; if (h > 0) t.style.height = Math.max(h + 2, 34) + 'px'; }
      function recSec(title) { return el('div', '', title, 'ch-rec-sec'); }
      function tr(v) { return String(v == null ? '' : v).trim(); }

      /* 머리말 */
      var hd = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:4px;');
      var hdT = el('div', 'flex:1;min-width:0;');
      hdT.appendChild(el('b', 'font-size:15.5px;display:block;', '📄 생활기록부'));
      hdT.appendChild(el('div', 'font-size:12px;color:#64748b;', autoName + (stuCls(id) ? ' · ' + stuCls(id) : '') + (st.birth ? ' · ' + st.birth : '')));
      hd.appendChild(hdT);
      var xb = el('button', '', '닫기', 'ch-btn sm'); xb.type = 'button'; xb.onclick = function () { o.close(); };
      hd.appendChild(xb); bx.appendChild(hd);

      /* ▣ 인적사항 */
      bx.appendChild(recSec('▣ 인적사항'));
      var g1 = el('div', '', undefined, 'ch-rec-grid'); bx.appendChild(g1);
      var nameBox = el('div', '', autoName, 'ch-rec-name');
      g1.appendChild(fld('성명 (학생 정보 자동)', nameBox));
      var fGender = selectEl([['', '선택'], ['남', '남'], ['여', '여']], doc.gender);
      g1.appendChild(fld('남 / 여', fGender));
      var fBirth = inputEl(autoBirth, 'date');
      g1.appendChild(fld('생년월일', fBirth));
      var fSchool = inputEl(doc.school, 'text', '학교명');
      g1.appendChild(fld('학교', fSchool));
      var fSaved = selectEl([['', '미정'], ['O', 'O'], ['X', 'X'], ['미정', '미정']], doc.saved || '');
      g1.appendChild(fld('구원여부', fSaved));
      var fSavedDate = inputEl(doc.savedDate, 'text', 'YYYY-MM-DD (예: 2025-08-10)');
      g1.appendChild(fld('구원일', fSavedDate));
      var fAddress = inputEl(doc.address, 'text', '주소');
      g1.appendChild(fld('주소', fAddress, true));
      var fHome = inputEl(doc.homePhone, 'tel', '집 전화');
      g1.appendChild(fld('집 전화', fHome));
      var fMobile = inputEl(autoMobile, 'tel', '휴대폰');
      g1.appendChild(fld('휴대폰' + (!doc.mobile && autoMobile ? ' (학생 정보에서 자동)' : ''), fMobile));

      /* ▣ 가족사항 또는 연락 가능한 친척(지인) */
      bx.appendChild(recSec('▣ 가족사항 또는 연락 가능한 친척(지인)'));
      var famBox = el('div'); bx.appendChild(famBox);
      function famRow(row) {
        var card = el('div', '', undefined, 'ch-rec-fam');
        var top = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;');
        top.appendChild(el('span', 'font-size:11.5px;font-weight:700;color:#64748b;', '가족 · 친척'));
        var del = el('button', '', '✕ 삭제', 'ch-btn sm danger ch-rec-fam-del'); del.type = 'button';
        del.onclick = function () { var ix = doc.family.indexOf(row); if (ix >= 0) doc.family.splice(ix, 1); renderFam(); };
        top.appendChild(del); card.appendChild(top);
        var gr = el('div', '', undefined, 'ch-rec-grid'); card.appendChild(gr);
        var iRel = inputEl(row.rel, 'text', '예: 부'); iRel.oninput = function () { row.rel = iRel.value; };
        var iName = inputEl(row.name, 'text', '성명'); iName.oninput = function () { row.name = iName.value; };
        var iB = inputEl(row.birth, 'date'); iB.oninput = function () { row.birth = iB.value; };
        var iS = selectEl([['', '미정'], ['o', 'O'], ['x', 'X']], row.saved); iS.onchange = function () { row.saved = iS.value; };
        /* 1226-15: 생기부 연락처가 비어 있으면 학생현황의 부·모·보호자 번호를 빌려 보여 준다.
           화면에만 보여 줄 뿐, 그대로 저장하면 생기부 연락처는 빈 값 그대로 남는다(원본 덮어쓰기 없음). */
        var fbPh = '';
        if (!tr(row.phone)) fbPh = stuBorrowPhone(recRelRole(row.rel));
        var iPhone = inputEl(tr(row.phone) || fbPh, 'tel', fbPh ? '' : '연락처');
        if (fbPh) {
          iPhone.classList.add('ch-ph-borrowed');
          iPhone.setAttribute('data-ph-src', 'stu');
          iPhone.title = '학생현황에 있는 번호를 불러와 보여 줍니다. 그대로 두고 저장하면 생기부 연락처에는 새로 쓰지 않습니다.';
        }
        iPhone.oninput = function () { row.phone = iPhone.value; iPhone.removeAttribute('data-ph-src'); iPhone.classList.remove('ch-ph-borrowed'); iPhone.title = ''; };
        var iNote = inputEl(row.note, 'text', '비고'); iNote.oninput = function () { row.note = iNote.value; };
        var phFld = fld('연락처', iPhone);
        if (fbPh) { var phLb = phFld.querySelector('span'); if (phLb) phLb.appendChild(stuBorrowBadge()); }
        gr.appendChild(fld('관계', iRel)); gr.appendChild(fld('성명', iName)); gr.appendChild(fld('생년월일', iB)); gr.appendChild(fld('구원여부', iS)); gr.appendChild(phFld); gr.appendChild(fld('비고', iNote));
        return card;
      }
      /* 학생현황에 번호가 있는데 생기부 가족사항에 그 관계(부·모·보호자) 줄이 없을 때: 가족사항 맨 위에 빌려온 번호를 안내한다 */
      function famBorrowList() {
        var roles = {};
        doc.family.forEach(function (row) {
          var r = recRelRole(row.rel);
          if (!r) return;
          if (r === 'p') { roles.f = 1; roles.m = 1; } else roles[r] = 1;
        });
        var out = [];
        if (!roles.f && phOk(stuPh.fphone)) out.push({ label: '부', v: stuPh.fphone });
        if (!roles.m && phOk(stuPh.mphone)) out.push({ label: '모', v: stuPh.mphone });
        if (!roles.g && phOk(stuPh.gphone)) out.push({ label: '보호자', v: stuPh.gphone });
        return out;
      }
      function renderFam() {
        famBox.textContent = '';
        var bl = famBorrowList();
        if (bl.length) {
          var bb = el('div', '', undefined, 'ch-rec-borrow');
          bb.appendChild(el('span', 'font-weight:700;color:#475569;', '학생현황 연락처'));
          bl.forEach(function (x) {
            var sp = el('span', 'white-space:nowrap;margin-left:6px;');
            sp.appendChild(document.createTextNode('👪 ' + x.label + ' '));
            var a = el('a', '', x.v); a.href = 'tel:' + x.v.replace(/[^0-9+]/g, ''); sp.appendChild(a);
            sp.appendChild(stuBorrowBadge());
            bb.appendChild(sp);
          });
          famBox.appendChild(bb);
        }
        if (!doc.family.length) famBox.appendChild(el('div', 'font-size:12px;color:#94a3b8;margin-bottom:4px;', '등록된 가족·친척이 없습니다. 「+ 추가」로 넣으세요.'));
        doc.family.forEach(function (row) { famBox.appendChild(famRow(row)); });
        var add = el('button', '', '+ 추가', 'ch-btn sm'); add.type = 'button'; add.id = 'chRecFamAdd';
        add.onclick = function () { doc.family.push({ rel: '', name: '', birth: '', saved: '', phone: '', note: '' }); renderFam(); };
        famBox.appendChild(add);
      }
      renderFam();

      /* ▣ 출결사항 및 특기사항 · 교회학교 생활 및 종합의견 (3세~6학년) */
      bx.appendChild(recSec('▣ 출결사항 및 특기사항 · 교회학교 생활 및 종합의견' + (isYouth ? ' (중1~고3)' : ' (3세~6학년)')));
      var gTabs = el('div', '', undefined, 'ch-rec-gtabs'); bx.appendChild(gTabs);
      var gBox = el('div', '', undefined, 'ch-rec-box'); bx.appendChild(gBox);
      var gEls = null;
      function readGrade() {
        if (!gEls) return;
        var g = doc.grades[curG] || (doc.grades[curG] = recEmptyGrade());
        REC_FIELDS.forEach(function (k) { g[k] = tr(gEls[k].value); });
      }
      function buildGTabs() {
        gTabs.textContent = '';
        GRADES.forEach(function (gName) {
          var b = el('button', '', undefined, 'ch-rec-gtab' + (gName === curG ? ' on' : '')); b.type = 'button'; b.setAttribute('data-g', gName);
          b.appendChild(document.createTextNode(gName));
          if (recHasGrade(doc.grades[gName])) b.appendChild(el('span', '', '●', 'dot'));
          b.onclick = function () { if (gName === curG) return; readGrade(); gEls = null; curG = gName; renderGrade(); };
          gTabs.appendChild(b);
        });
      }
      /* 출석 자동 연동: 학년 탭마다 그 학년에 해당하는 해의 출석 기록에서 출석·지각·결석·출석일수를 센다.
         현재 학년 = 올해, 한 학년 아래 = 작년 … (학년이 오를 때마다 해가 바뀌는 구조)
         · 출석: att true/'p'  · 지각: att 'l' 또는 사유에 '지각'  · 결석: 기록 있는 주일의 나머지
         · 제외일·장기결석·아직 안 온 주일은 빼고, 출석일수 = 출석+지각 */
      function recAutoAtt(gName) {
        var curIdx = GRADES.indexOf(recGuessGrade(st, id)), gIdx = GRADES.indexOf(gName);
        var yr = new Date().getFullYear() - (curIdx - gIdx);
        var cap = lastSunday(), p = 0, l = 0, a = 0, tot = 0;
        Object.keys(att).forEach(function (d) {
          if (d.slice(0, 4) !== String(yr) || d > cap || off[d] || away(id, d)) return;
          if (!att[d] || !Object.keys(att[d]).length) return;
          tot++;
          var v = att[d][id], why = String(((rsn[d] || {})[id]) || '');
          if (v === 'l' || (v && why.indexOf('지각') >= 0)) l++;
          else if (v) p++;
          else a++;
        });
        return { yr: yr, p: p, l: l, a: a, days: p + l, tot: tot };
      }
      function renderGrade() {
        buildGTabs();
        gBox.textContent = '';
        var g = doc.grades[curG] || (doc.grades[curG] = recEmptyGrade());
        gBox.appendChild(el('div', 'font-weight:800;font-size:13px;color:#334155;margin-bottom:5px;', '📌 ' + curG + ' · 출결사항 및 특기사항'));
        var gr = el('div', '', undefined, 'ch-rec-grid'); gBox.appendChild(gr);
        var els = {};
        function txt(k, label, ph, full) { var i = inputEl(g[k], 'text', ph); els[k] = i; gr.appendChild(fld(label, i, full)); return i; }
        function ta(k, label, ph, full, extraCls) {
          var t = el('textarea', '', undefined, extraCls || ''); t.value = g[k] || ''; t.placeholder = ph || ''; t.rows = 2;
          t.oninput = function () { growArea(t); };
          els[k] = t; gr.appendChild(fld(label, t, full !== false));
          return t;
        }
        txt('area', '구역', '예: 1구역');
        var auto = recAutoAtt(curG);
        var hasAuto = auto.tot > 0;
        var manAbs = (parseInt(g.absSick, 10) || 0) + (parseInt(g.absUnexcused, 10) || 0) + (parseInt(g.absOther, 10) || 0);
        function autoFld(k, label, val) {
          var i = inputEl(val, 'text'); i.readOnly = true; i.className = 'ch-rec-auto';
          i.title = hasAuto ? (auto.yr + '년 출석 기록에서 자동 계산') : '그 해 출석 기록이 없어 예전 수동 기록을 보여줍니다';
          els[k] = i; gr.appendChild(fld(label, i)); return i;
        }
        autoFld('attDays', '출석일수 (자동)', hasAuto ? auto.days : (g.attDays || ''));
        autoFld('attP', '출석 (자동)', hasAuto ? auto.p : (g.attP || ''));
        autoFld('attL', '지각 (자동)', hasAuto ? auto.l : (g.attL || ''));
        autoFld('attA', '결석 (자동)', hasAuto ? auto.a : (g.attA || (manAbs ? manAbs : '')));
        ['absSick', 'absUnexcused', 'absOther'].forEach(function (k) { var h = inputEl(g[k], 'hidden'); els[k] = h; });
        ta('attNote', '출결특기사항', '출결 관련 특기사항');
        txt('hobby', '특기 / 취미', '특기·취미');
        txt('dream', '장래희망', '장래희망');
        gBox.appendChild(el('div', 'font-weight:800;font-size:13px;color:#334155;margin:10px 0 5px;', '📌 ' + curG + ' · 교회학교 생활 및 종합의견'));
        var gr2 = el('div', '', undefined, 'ch-rec-grid'); gBox.appendChild(gr2);
        var tDefault = curG === recGuessGrade(st, id) ? stuTeachers(id).join(', ') : '';
        var iT = inputEl(g.teacher, 'text', tDefault ? tDefault + ' (담당 교사 자동)' : '분반교사'); els.teacher = iT;
        gr2.appendChild(fld('분반교사', iT));
        var opT = el('textarea', '', undefined, 'ch-rec-op'); opT.value = g.opinion || ''; opT.placeholder = '기록된 내용이 없습니다.'; opT.rows = 5;
        opT.oninput = function () { growArea(opT); };
        els.opinion = opT; gr2.appendChild(fld('종합의견 (1. 머릿돌 및 암송  2. 헌금 생활  3. 종합 의견)', opT, true));
        gEls = els;
        growArea(opT);
        setTimeout(function () { if (C.alive(gBox)) growArea(opT); }, 0);
      }
      renderGrade();

      /* 지금 화면 값을 저장 모양으로 모은다.
         withBorrowed=true(인쇄)일 때만 학생현황에서 빌려온 연락처를 함께 담고, 저장(collect())에는 빌려온 값을 넣지 않는다. */
      function collect(withBorrowed) {
        readGrade();
        var fam = [];
        var famCards = famBox.querySelectorAll('.ch-rec-fam');
        doc.family.forEach(function (row, ri) {
          var phInp = famCards[ri] ? famCards[ri].querySelector('.ch-rec-f input[type="tel"]') : null;
          var borrowed = withBorrowed && phInp && phInp.getAttribute('data-ph-src') === 'stu';
          var o2 = { rel: tr(row.rel), name: tr(row.name), birth: tr(row.birth), saved: tr(row.saved), phone: borrowed ? tr(phInp.value) : tr(row.phone), note: tr(row.note) };
          if (o2.rel || o2.name || o2.birth || o2.saved || o2.phone || o2.note) fam.push(o2);
        });
        var grades = {};
        GRADES.forEach(function (gName) {
          var g = doc.grades[gName];
          if (!g) return;
          var o3 = recEmptyGrade(); REC_FIELDS.forEach(function (k) { o3[k] = tr(g[k]); });
          if (recHasGrade(o3)) grades[gName] = o3;
        });
        return {
          gender: tr(fGender.value), birth: tr(fBirth.value), school: tr(fSchool.value),
          saved: tr(fSaved.value), savedDate: tr(fSavedDate.value), address: tr(fAddress.value),
          homePhone: tr(fHome.value), mobile: tr(fMobile.value),
          family: fam, grades: grades, updatedAt: Date.now(), updatedBy: user ? user.name : ''
        };
      }

      /* 인쇄 / PDF : A4 세로 표 양식 (사진 칸 제외) */
      function buildPrint() {
        cleanPrint();
        var out = collect(true);   /* 인쇄에는 학생현황에서 빌려온 번호도 함께 보여 준다 */
        var sheet = el('div'); sheet.id = 'chRecPrint'; sheet.className = 'ch-rec-print';
        function pc(tag, text, span, spanR, cls) {
          var c = el(tag); if (span && span > 1) c.colSpan = span; if (spanR && spanR > 1) c.rowSpan = spanR; if (cls) c.className = cls;
          c.textContent = text == null ? '' : String(text); return c;
        }
        function prow(tb, cells) { var r = el('tr'); cells.forEach(function (c) { r.appendChild(c); }); tb.appendChild(r); return r; }
        function ptable(widths) {
          var tb = el('table', '', undefined, 'ch-rec-pt');
          var cg = el('colgroup'); widths.forEach(function (w) { var c = el('col'); c.style.width = w + '%'; cg.appendChild(c); });
          tb.appendChild(cg); sheet.appendChild(tb); return tb;
        }
        function sect(tb, title, n) { prow(tb, [pc('td', title, n, 0, 'hd')]); }
        sheet.appendChild(el('h1', '', '생 활 기 록 부'));
        sheet.appendChild(el('div', 'text-align:center;font-size:9pt;color:#333;margin-bottom:5px;', '광양교회 교회학교 · ' + NAMES[div] + (stuCls(id) ? ' · ' + stuCls(id) : '') + ' · ' + autoName));
        var t1 = ptable([13, 20, 13, 17, 13, 24]);
        sect(t1, '▣ 인 적 사 항', 6);
        prow(t1, [pc('td', '성 명', 0, 0, 'lb'), pc('td', autoName), pc('td', '남 / 여', 0, 0, 'lb'), pc('td', out.gender, 0, 0, 'ct'), pc('td', '생년월일', 0, 0, 'lb'), pc('td', out.birth, 0, 0, 'ct')]);
        prow(t1, [pc('td', '학 교', 0, 0, 'lb'), pc('td', out.school), pc('td', '구원여부', 0, 0, 'lb'), pc('td', recSavedLabel(out.saved), 0, 0, 'ct'), pc('td', '구원일', 0, 0, 'lb'), pc('td', out.savedDate, 0, 0, 'ct')]);
        prow(t1, [pc('td', '주 소', 0, 0, 'lb'), pc('td', out.address, 3), pc('td', '집 전화', 0, 0, 'lb'), pc('td', out.homePhone)]);
        prow(t1, [pc('td', '휴대폰', 0, 0, 'lb'), pc('td', out.mobile, 5)]);

        var t2 = ptable([10, 17, 16, 11, 25, 21]);
        sect(t2, '가 족 사 항 또는 연락 가능한 친척 ( 지인 )', 6);
        prow(t2, [pc('th', '관 계'), pc('th', '성 명'), pc('th', '생년월일'), pc('th', '구원여부'), pc('th', '연락처'), pc('th', '비고')]);
        if (out.family.length) out.family.forEach(function (f2) { prow(t2, [pc('td', f2.rel, 0, 0, 'ct'), pc('td', f2.name, 0, 0, 'ct'), pc('td', f2.birth, 0, 0, 'ct'), pc('td', recSavedLabel(f2.saved), 0, 0, 'ct'), pc('td', f2.phone), pc('td', f2.note)]); });
        else prow(t2, [pc('td', '-', 6, 0, 'ct')]);

        var t3 = ptable([8, 7, 8, 7, 7, 7, 24, 16, 16]);
        sect(t3, '▣ 출 결 사 항 및 특 기 사 항', 9);
        prow(t3, [pc('th', '구역', 0, 2), pc('th', '학년', 0, 2), pc('th', '출석일수', 0, 2), pc('th', '출석 · 지각 · 결석', 3), pc('th', '출결특기사항', 0, 2), pc('th', '특기/취미', 0, 2), pc('th', '장래희망', 0, 2)]);
        prow(t3, [pc('th', '출석'), pc('th', '지각'), pc('th', '결석')]);
        GRADES.forEach(function (gName) {
          var g = out.grades[gName] || recEmptyGrade();
          var manA = (parseInt(g.absSick, 10) || 0) + (parseInt(g.absUnexcused, 10) || 0) + (parseInt(g.absOther, 10) || 0);
          prow(t3, [pc('td', g.area, 0, 0, 'ct'), pc('td', gName, 0, 0, 'ct'), pc('td', g.attDays, 0, 0, 'ct'), pc('td', g.attP, 0, 0, 'ct'), pc('td', g.attL, 0, 0, 'ct'), pc('td', g.attA || (manA ? manA : ''), 0, 0, 'ct'), pc('td', g.attNote), pc('td', g.hobby), pc('td', g.dream)]);
        });

        var t4 = ptable([8, 14, 78]);
        sect(t4, '▣ 교 회 학 교 생 활 및 종 합 의 견', 3);
        prow(t4, [pc('th', '학 년'), pc('th', '분반교사'), pc('th', '교 회 학 교 생 활 및 종 합 의 견 (1. 머릿돌 및 암송  2. 헌금 생활  3. 종합 의견)')]);
        GRADES.forEach(function (gName) {
          var g = out.grades[gName] || recEmptyGrade();
          prow(t4, [pc('td', gName, 0, 0, 'ct'), pc('td', g.teacher, 0, 0, 'ct'), pc('td', g.opinion, 0, 0, 'op')]);
        });
        sheet.appendChild(el('div', 'text-align:right;font-size:8pt;color:#555;margin-top:4px;', '출력일 ' + fmt(new Date()) + (out.updatedBy ? ' · 최근 기록 ' + out.updatedBy : '')));
        document.body.appendChild(sheet);
        return sheet;
      }
      function doPrint() {
        buildPrint();
        document.body.classList.add('ch-printing-record');
        if (window.addEventListener) window.addEventListener('afterprint', cleanPrint, { once: true });
        try { window.print(); } catch (e) { cleanPrint(); }
      }

      /* 아래 버튼 막대 (저장 · 인쇄/PDF · 닫기) */
      var act = el('div', 'position:sticky;bottom:-14px;margin:10px -14px -14px;padding:10px 14px;background:#fff;border-top:1px solid #e2e8f0;border-radius:0 0 14px 14px;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;', undefined, 'ch-actions ch-rec-acts');
      var sv = el('button', '', '💾 저장', 'ch-btn primary'); sv.type = 'button'; sv.id = 'chRecSave';
      var pb = el('button', '', '🖨️ 인쇄 / PDF', 'ch-btn'); pb.type = 'button'; pb.id = 'chRecPrintBtn';
      var cb = el('button', '', '닫기', 'ch-btn'); cb.type = 'button';
      sv.onclick = function () {
        if (!recordPerm(id)) { recToast(recordDenyMsg()); return; }
        var out = collect();
        sv.disabled = true;
        req(RECP + '/' + id, 'PUT', out).then(function () {
          sv.disabled = false;
          recs[id] = out;
          doc = recNorm(out);
          buildGTabs();
          /* 저장한 내용이 그대로이므로 닫을 때 「작성 중인 내용이 사라져요」 확인창을 띄우지 않는다 */
          if (o.reset) setTimeout(o.reset, 0);
        }).catch(function (e) { sv.disabled = false; C.alert('저장 실패: ' + e.message); });
      };
      pb.onclick = doPrint;
      cb.onclick = function () { o.close(); };
      act.appendChild(sv); act.appendChild(pb); act.appendChild(cb);
      bx.appendChild(act);
    }

    /* ---- 학생 명단 ---- */
    function drawRoster() {
      var ids = visible();
      var fb = el('div'); main.appendChild(fb);
      if (canManage && bulkOpen) bulk();
      function bulk() {
        fb.textContent = '';
        var box = el('div', '', undefined, 'ch-form');
        var hd = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:4px;');
        hd.appendChild(el('b', 'flex:1;min-width:0;', '📋 학생 명단 표 (일괄 등록 · 수정)'));
        var xb = el('button', '', '닫기', 'ch-btn sm'); xb.type = 'button';
        xb.onclick = function () { bulkOpen = false; fb.textContent = ''; };
        hd.appendChild(xb); box.appendChild(hd);
        box.appendChild(el('div', 'font-size:12px;color:#64748b;line-height:1.45;margin-bottom:6px;white-space:pre-line;',
          '아래 명단의 학생이 모두 표에 들어 있습니다. 표에서 고치고 「저장」을 누르면 같은 학생이 그대로 수정되고 아래 명단에도 바로 반영됩니다.\n' +
          '새 학생은 맨 아래 노란 빈 줄에 입력하거나, 엑셀에서 복사해 붙여넣으세요. 기존 학생의 이름을 지우고 저장하면 확인 후 삭제됩니다.\n' +
          '보호자 번호는 「부 연락처」·「모 연락처」 두 칸으로 나뉘었습니다. 생년월일은 모르면 비워 두세요.\n' +
          '예전 「보호자 연락처」 하나로만 적어 둔 학생은 그 번호를 그대로 두고 카드에 「보호자」로 보입니다(부/모 칸에 넣으면 그때부터 부/모로 표시).'));
        var cols = ['학년/반', '이름', '담당 교사', '생년월일', '본인 연락처', '부 연락처', '모 연락처', '장기결석 시작일', '특이사항'];
        var ids0 = visible();
        /* 1226-15: 내 쪽 번호가 비어 있으면 생기부 번호를 빌려 칸에 보여 준다(저장은 빌려온 값을 새로 쓰지 않는다) */
        var init = ids0.map(function (id) {
          var s = stu[id];
          var pv = stuPhoneView(id);
          return { id: id, pvSrc: { phone: pv.phone.src, fphone: pv.fphone.src, mphone: pv.mphone.src }, values: [s.grade || '', s.name || '', s.teacher || '', s.birth || '', pv.phone.v, pv.fphone.v, pv.mphone.v, s.lta || '', String(s.note || '').replace(/\r?\n/g, ' ')] };
        });
        var g = C.makeGrid(cols, init.length + 5, init, { freeze: 2 });
        g.el.firstChild.classList.add('stu', 'stu-bulk');
        var blanks = g.trs().filter(function (tr) { return !tr.getAttribute('data-sid'); });
        if (blanks.length) {
          var ph = [isYouth ? '예: 중1' : '예: 1학년', '예: 홍길동', '예: 담당 교사', '2018-05-03', '010-0000-0000', '010-0000-0000 (부)', '010-0000-0000 (모)', 'YYYY-MM-DD', '특이사항'];
          [].forEach.call(blanks[0].cells, function (td, i) { if (ph[i]) td.firstChild.placeholder = ph[i]; });
        }
        var anyBorrowed = false;
        g.trs().forEach(function (tr, ri) {
          var sid0 = tr.getAttribute('data-sid'); if (!sid0 || !init[ri] || !init[ri].pvSrc) return;
          [['phone', 4], ['fphone', 5], ['mphone', 6]].forEach(function (x) {
            if (init[ri].pvSrc[x[0]] !== 'rec') return;
            anyBorrowed = true;
            var ci = tr.cells[x[1]] && tr.cells[x[1]].firstChild; if (!ci) return;
            ci.setAttribute('data-ph-src', 'rec'); ci.classList.add('ch-ph-borrowed');
            ci.title = '생활기록부에서 불러온 번호입니다. 그대로 두고 저장하면 학생현황에는 새로 쓰지 않습니다.';
            ci.addEventListener('input', function () { ci.removeAttribute('data-ph-src'); ci.classList.remove('ch-ph-borrowed'); ci.title = ''; });
          });
        });
        if (anyBorrowed) box.appendChild(el('div', 'font-size:12px;color:#1d4ed8;margin:0 0 5px;', '연한 파란 칸은 생활기록부에서 불러온 번호입니다. 그대로 두고 저장하면 학생현황에는 새로 쓰지 않습니다.'));
        box.appendChild(g.el);
        box.appendChild(el('div', 'font-size:12px;color:#64748b;margin-top:6px;',
          '기존 학생 ' + init.length + '명 · 노란 줄은 새 학생 칸입니다. 엑셀에서 복사한 표는 칸을 고르고 붙여넣기(Ctrl+V)하면 여러 줄이 한 번에 들어갑니다.'));
        var act = el('div', 'margin-top:10px;', undefined, 'ch-actions');
        var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
        act.appendChild(C.adminMark(g.add)); act.appendChild(C.adminMark(sv)); box.appendChild(act);
        xb.onclick = C.guardClose(box, function () { bulkOpen = false; fb.textContent = ''; }).close;
        fb.appendChild(box);
        function normDate(v) {
          v = String(v == null ? '' : v).trim();
          if (!v) return '';
          var m = /^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\.?$/.exec(v) || /^(\d{4})(\d{2})(\d{2})$/.exec(v);
          if (!m) return v;
          var y = +m[1], mo = +m[2], d = +m[3], dt = new Date(y, mo - 1, d);
          if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return v;
          return y + '-' + pad(mo) + '-' + pad(d);
        }
        function dateOk(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(parse(v).getTime()); }
        sv.onclick = async function () {
          var patch = {}, adds = [], mods = [], dels = [], skipped = 0, noname = 0, bad = [], now = Date.now(), nn = 0;
          var dup = {};
          allIds().forEach(function (id) { dup[(stu[id].grade || '') + '|' + stu[id].name] = 1; });
          g.trs().forEach(function (tr, ri) {
            var v = [].map.call(tr.cells, function (td) { return td.firstChild.value.trim(); });
            var id = tr.getAttribute('data-sid') || '';
            if (id) {
              var s = stu[id]; if (!s) return;
              var oldKey = (s.grade || '') + '|' + s.name;
              if (!v[1]) { if (dup[oldKey]) delete dup[oldKey]; dels.push({ id: id, name: s.name }); return; }
              var nb = normDate(v[3]), nl = normDate(v[7]);
              if (nb !== String(s.birth || '') && nb && !dateOk(nb)) bad.push((ri + 1) + '행 ' + v[1] + ' 생년월일');
              if (nl !== String(s.lta || '') && nl && !dateOk(nl)) bad.push((ri + 1) + '행 ' + v[1] + ' 장기결석 시작일');
              /* 생기부에서 빌려온 칸(data-ph-src="rec")을 그대로 둔 경우는 학생현황에 새로 쓰지 않는다 */
              var effPh = function (ci, key) { var inp2 = tr.cells[ci] && tr.cells[ci].firstChild; if (!inp2 || inp2.getAttribute('data-ph-src') !== 'rec') return v[ci]; return String(s[key] == null ? '' : s[key]).replace(/\r?\n/g, ' ').trim(); };
              var vPhone = effPh(4, 'phone'), vF = effPh(5, 'fphone'), vM = effPh(6, 'mphone');
              var nv = { grade: v[0], name: v[1], teacher: v[2], birth: nb, phone: vPhone, fphone: vF, mphone: vM, lta: nl, note: v[8] };
              var upd = {};
              ['grade', 'name', 'teacher', 'birth', 'phone', 'fphone', 'mphone', 'lta', 'note'].forEach(function (k) {
                var old = String(s[k] == null ? '' : s[k]).replace(/\r?\n/g, ' ');
                if (nv[k] !== old) upd[k] = nv[k];
              });
              if (vPhone !== String(s.phone || '')) upd.hasPhone = !!vPhone;
              if (Object.keys(upd).length) {
                Object.keys(upd).forEach(function (k) { patch[id + '/' + k] = upd[k] === '' ? null : upd[k]; });
                patch[id + '/updatedBy'] = user.name; patch[id + '/updatedAt'] = now;
                mods.push({ id: id, upd: upd });
              }
              if (dup[oldKey]) delete dup[oldKey];
              dup[v[0] + '|' + v[1]] = 1;
              return;
            }
            if (!v.some(Boolean)) return;
            if (!v[1]) { noname++; return; }
            var key = v[0] + '|' + v[1];
            if (dup[key]) { skipped++; return; }
            var nb2 = normDate(v[3]), nl2 = normDate(v[7]);
            if (nb2 && !dateOk(nb2)) bad.push((ri + 1) + '행 ' + v[1] + ' 생년월일');
            if (nl2 && !dateOk(nl2)) bad.push((ri + 1) + '행 ' + v[1] + ' 장기결석 시작일');
            dup[key] = 1;
            var nid = now.toString(36) + (nn++).toString(36) + Math.random().toString(36).slice(2, 6);
            var rec = { name: v[1], grade: v[0], teacher: v[2], birth: nb2, phone: v[4], fphone: v[5], mphone: v[6], note: v[8], hasPhone: !!v[4], updatedBy: user.name, updatedAt: now };
            if (nl2) rec.lta = nl2;
            patch[nid] = rec; adds.push({ id: nid, rec: rec });
          });
          if (bad.length) { C.alert('날짜 형식이 올바르지 않습니다 (YYYY-MM-DD로 적어 주세요).\n- ' + bad.join('\n- ')); return; }
          if (!adds.length && !mods.length && !dels.length) {
            C.alert('바꾼 내용이 없습니다.' + (skipped ? '\n(이미 같은 학년·이름이 있어 건너뛴 새 줄 ' + skipped + '개)' : '') + (noname ? '\n(이름이 비어 건너뛴 새 줄 ' + noname + '개)' : ''));
            return;
          }
          if (dels.length && !(await C.confirm('이름을 비운 기존 학생 ' + dels.length + '명을 삭제할까요?\n- ' + dels.map(function (d) { return d.name; }).join('\n- ') + '\n\n취소하면 아무것도 저장하지 않습니다.'))) return;
          /* 삭제는 관리자만 + 본인 비밀번호 확인 (수정·추가만 할 때는 묻지 않는다) */
          if (dels.length && C.pwConfirm) {
            C.pwConfirm(user, {
              title: '학생 삭제',
              text: '이름을 비운 학생 ' + dels.length + '명을 명단에서 삭제합니다.\n- ' + dels.map(function (d) { return d.name; }).join('\n- ') + '\n\n계속하려면 지금 로그인한 본인 비밀번호를 입력하세요.',
              okLabel: '확인하고 삭제'
            }).then(function (ok2) { if (ok2) commit(); });
            return;
          }
          commit();
          function commit() {
          sv.disabled = true;
          var first = Object.keys(patch).length ? req(SP, 'PATCH', patch) : Promise.resolve();
          first.then(function () {
            return Promise.all(dels.map(function (d) { return req(SP + '/' + d.id, 'PATCH', { deletedAt: fmt(new Date()), deletedBy: user.name }); }));
          }).then(function () {
            adds.forEach(function (a) { stu[a.id] = a.rec; });
            mods.forEach(function (m) {
              var s = stu[m.id];
              Object.keys(m.upd).forEach(function (k) {
                var val = m.upd[k];
                if (val === '' || val === null) delete s[k]; else s[k] = val;
              });
              s.updatedBy = user.name; s.updatedAt = now;
            });
            dels.forEach(function (d) { if (stu[d.id]) stu[d.id].deletedAt = fmt(new Date()); });
            draw();
            C.alert('저장했습니다.' + (mods.length ? ' 수정 ' + mods.length + '명' : '') + (adds.length ? ' · 새로 등록 ' + adds.length + '명' : '') + (dels.length ? ' · 삭제 ' + dels.length + '명' : '') +
              (skipped ? '\n(이미 같은 학년·이름이 있어 건너뛴 새 줄 ' + skipped + '개)' : '') + (noname ? '\n(이름이 비어 건너뛴 새 줄 ' + noname + '개)' : ''));
          }).catch(function (e) { sv.disabled = false; C.alert('저장 실패: ' + e.message).then(function () { load(); }); });
          }
        };
      }
      /* 승급: 유치부 학생을 초등부로 옮기며 출석·달란트·불참·사용 이력을 같은 id로 복사한다.
         유치부 쪽은 오늘부터 안 보이게 deletedAt을 찍어 과거 기록은 회색으로 남긴다. */
      async function promoteStudent(id, s) {
        if (!(await C.confirm(s.name + ' 학생을 초등부로 승급할까요?\n출석·달란트 이력이 초등부로 이어지고, 유치부에서는 오늘부터 안 보입니다.'))) return;
        var pairs = [['church_att_kinder', 'church_att_elem'], ['church_tal_kinder', 'church_tal_elem'], ['church_absn_kinder', 'church_absn_elem']];
        req('church_stu_elem/' + id, 'GET').then(function (ex) {
          if (ex && ex.name && !ex.deletedAt) throw new Error('초등부에 같은 학생이 이미 있습니다.');
          var rec = Object.assign({}, s); delete rec.cid; delete rec.deletedAt; delete rec.deletedBy;
          rec.grade = ''; rec.promotedFrom = 'kinder'; rec.promotedAt = fmt(new Date());
          return req('church_stu_elem/' + id, 'PUT', rec);
        }).then(function () {
          return Promise.all(pairs.map(function (pr2) {
            return req(pr2[0], 'GET').then(function (all) {
              var patch = {};
              Object.keys(all || {}).forEach(function (d) { if (all[d] && all[d][id] !== undefined) { patch[d] = {}; patch[d][id] = all[d][id]; } });
              /* 날짜별 하위 키만 병합되도록 날짜마다 PATCH */
              return Promise.all(Object.keys(patch).map(function (d) { return req(pr2[1] + '/' + d, 'PATCH', patch[d]); }));
            });
          }));
        }).then(function () {
          return req('church_taluse_kinder/' + id, 'GET').then(function (u2) {
            return u2 ? req('church_taluse_elem/' + id, 'PUT', u2) : null;
          }).catch(function () { return null; });
        }).then(function () {
          return req(SP + '/' + id, 'PATCH', { deletedAt: fmt(new Date()), deletedBy: user.name, promotedTo: 'elem' });
        }).then(function () { stu[id].deletedAt = fmt(new Date()); draw(); C.alert(s.name + ' 학생을 초등부로 승급했습니다.'); })
          .catch(function (e) { C.alert('승급 실패: ' + e.message); });
      }
      /* 학생 삭제 — 관리자(오너·부관리자)만, 본인 비밀번호를 확인한 뒤에만 지운다 */
      async function deleteStudent(id, s) {
        if (!canManage) { C.alert('학생 삭제는 관리자만 할 수 있습니다.'); return; }
        function go() {
          req(SP + '/' + id, 'PATCH', { deletedAt: fmt(new Date()), deletedBy: user.name }).then(function () { stu[id].deletedAt = fmt(new Date()); draw(); })
            .catch(function (er) { C.alert('삭제 실패: ' + er.message); });
        }
        var nm2 = (s && s.name) ? s.name + ' 학생을' : '이 학생을';
        if (!C.pwConfirm) { if (await C.confirm(nm2 + ' 삭제할까요? (오늘부터 안 보이고, 과거 기록은 회색으로 남습니다)')) go(); return; }
        C.pwConfirm(user, {
          title: '학생 삭제',
          text: nm2 + ' 명단에서 삭제합니다.\n오늘부터 안 보이고, 과거 출석·달란트 기록은 회색으로 남습니다.\n계속하려면 지금 로그인한 본인 비밀번호를 입력하세요.',
          okLabel: '확인하고 삭제'
        }).then(function (ok2) { if (ok2) go(); });
      }
      main.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin-bottom:6px;', '총 ' + ids.length + '명'));
      if (!ids.length) main.appendChild(el('div', 'color:#94a3b8;padding:10px;', isYouth ? '등록된 학생이 없습니다. 위의 「+ 학생 추가」 또는 「📋 일괄」로 학생을 등록하세요.' : '등록된 학생이 없습니다.'));
      groups(ids).forEach(function (grp) { main.appendChild(gHead(grp.g, grp.ids.length, null, grp.ids)); var rg = el('div', '', undefined, 'ch-stu-grid'); main.appendChild(rg); grp.ids.forEach(function (id) {
        var s = stu[id], item = el('div', '', undefined, 'ch-item ch-stu-card');
        /* 이름과 액션을 같은 줄에 (액션은 오른쪽 끝). 카드가 좁으면 액션이 아랫줄로 내려가고
           이름은 최소 폭을 지켜 세로로 쪼개지지 않는다 */
        var head = el('div', 'display:flex;align-items:center;gap:6px 8px;flex-wrap:wrap;');
        var nmEl = el('div', 'flex:1 1 auto;min-width:6.5em;', s.name, 'ch-stu-nm');
        var bdR = bdBadge(id); if (bdR) nmEl.appendChild(bdR);
        var abR = absBadge(id); if (abR) nmEl.appendChild(abR);
        head.appendChild(nmEl);
        item.appendChild(head);
        if (s.birth) item.appendChild(el('div', '', '생일 ' + s.birth, 'ch-stu-meta'));
        var pvC = stuPhoneView(id);   /* 1226-15: 비어 있으면 생기부 부·모·보호자 번호를 빌려 표시(생기부 열람 권한 있을 때만) */
        if (pvC.phone.v || s.hasPhone) {
          var pl = el('div', '', '📞 ', 'ch-stu-meta');
          if (pvC.phone.v) pl.appendChild(telLinks(pvC.phone.v, pvC.phone.src)); else pl.appendChild(document.createTextNode('본인 연락처 있음'));
          item.appendChild(pl);
        }
        if (pvC.fphone.v) item.appendChild(parLine('부', pvC.fphone.v, pvC.fphone.src));
        if (pvC.mphone.v) item.appendChild(parLine('모', pvC.mphone.v, pvC.mphone.src));
        if (pvC.guardian.v) { var gl = el('div', '', '👪 보호자 ', 'ch-stu-meta'); gl.appendChild(telLinks(pvC.guardian.v, pvC.guardian.src)); item.appendChild(gl); }
        if (s.note) item.appendChild(el('div', '', s.note, 'ch-stu-note'));
        if (s.lta) item.appendChild(el('div', '', '💤 장기 결석 (' + s.lta + '부터 출석·인원 제외)', 'ch-stu-lta'));
        var actsBox = null;
        /* 수정·장기결석: 관리자 전체, 일반 교사·보기 회원은 자기 담당 반 학생만. 삭제는 관리자만 */
        var canRow = canManage || editPerm(id);
        if (canRow) {
          var act = el('div', '', undefined, 'ch-actions ch-stu-acts'); actsBox = act;
          var e = el('button', '', '✏️', 'ch-btn sm icon'); e.type = 'button'; e.title = '수정'; e.setAttribute('aria-label', s.name + ' 수정'); e.onclick = function () { stuForm(id, s); };
          act.appendChild(e);
          if (canManage) {
            var d = el('button', '', '🗑', 'ch-btn sm icon danger'); d.type = 'button'; d.title = '삭제'; d.setAttribute('aria-label', s.name + ' 삭제');
            d.onclick = function () { deleteStudent(id, s); };
            act.appendChild(C.adminMark(d));
          }
          var lt = el('button', '', s.lta ? '장기결석 해제' : '장기결석', 'ch-btn sm'); lt.type = 'button'; lt.title = s.lta ? '장기결석 해제' : '장기결석 지정';
          lt.onclick = async function () {
            var v = null;
            if (!s.lta) { v = await C.prompt('장기 결석 시작일 (YYYY-MM-DD)', fmt(new Date())); if (!v) return; if (!/^\d{4}-\d{2}-\d{2}$/.test(v.trim())) { await C.alert('날짜 형식이 올바르지 않습니다.'); return; } v = v.trim(); }
            req(SP + '/' + id, 'PATCH', { lta: v }).then(function () { if (v) s.lta = v; else delete s.lta; draw(); }).catch(function (er) { C.alert('저장 실패: ' + er.message); });
          };
          act.appendChild(lt); head.appendChild(act);
        }
        { var cv = el('button', '', '📅 달력', 'ch-btn sm'); cv.type = 'button'; cv.title = '출석 달력'; cv.onclick = function () { showStu(id); };
          if (actsBox) actsBox.appendChild(cv); else { cv.style.marginTop = '6px'; item.appendChild(cv); }
        }
        { var canRec = recordPerm(id);
          var rb = el('button', '', (canRec ? '📄 생활기록부' : '🔒 생활기록부'), 'ch-btn sm ch-rec-open'); rb.type = 'button';
          rb.title = canRec ? '생활기록부' : recordDenyMsg();
          rb.setAttribute('aria-label', s.name + ' 생활기록부');
          rb.onclick = function () { showRecord(id); };
          if (actsBox) actsBox.appendChild(rb); else { rb.style.marginTop = '6px'; item.appendChild(rb); }
        }
        rg.appendChild(item);
      }); });

    }

    load();
    // 다른 기기에서 입력한 출석·달란트를 자동 반영 (입력 중이 아닐 때만 · 받아 둔 값과 달라졌을 때만 다시 그린다)
    var poll = setInterval(function () {
      if (!document.body.contains(main)) { clearInterval(poll); return; }
      if (document.hidden || showSet || (tab === 'roster' && main.querySelector('input,textarea,select')) || document.querySelector('div[style*="100001"]')) return;
      var a = document.activeElement;
      if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && main.contains(a)) return;
      C.loadPaths(PATHS, function (vals, fromCache) {
        if (fromCache) return;                 /* 폴링은 서버 응답만 본다 */
        if (!C.alive(main)) return;
        var a2 = document.activeElement;
        if (a2 && /^(INPUT|SELECT|TEXTAREA)$/.test(a2.tagName) && main.contains(a2)) return;
        applyAll(vals);
      }, function () {}, [TP, TS, RP, OP, PP, UP, 'church_teachers', 'church_classes', RECP]);
    }, 8000);
  };
})();
