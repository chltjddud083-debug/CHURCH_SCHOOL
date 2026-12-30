/* 교사모임 - 교사 현황(church_teachers) · 주일/수요(교사모임) 출석(church_teacher_att) · 불참 사유(church_teacher_absn)
   · 교사모임 미진행(휴) 날(church_teacher_off) — 미진행 날은 출석·출석률 집계에서 통째로 빠진다
   · 교제록(church_teacher_fellowship) — 유치부/초등부 교제 기록(기본 접힘 카드) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var NAMES = { kinder: '유치부', elem: '초등부' };
  var TP = 'church_teachers', AP = 'church_teacher_att', RP = 'church_teacher_absn', OP = 'church_teacher_off', FP = 'church_teacher_fellowship';
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return fmt(d); }
  function sundayOf(s) { var d = parse(s), dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow + 6); return fmt(d); }
  function nice(s) { var d = parse(s); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DOW[d.getDay()] + ')'; }
  function short(s) { var d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  /* 1226-13: 교사 출석 3세션 — 수요교제(wed) · 주일교제(sun_pm, 주일 오후 교사모임) · 주일학교(sun, 주일 오전 교회학교)
     기존 기록 키('YYYY-MM-DD')는 수요교제·주일학교가 그대로 쓰고, 주일교제만 같은 주일 날짜에 '_pm'을 붙여 분리한다 */
  var SLOT_NAMES = { wed: '수요교제', sun_pm: '주일교제', sun: '주일학교' };
  var SLOT_TITLE = { wed: '수요교제 출석', sun_pm: '주일교제 (오후 교사모임) 출석', sun: '주일학교 (오전) 출석' };
  var SLOT_BANNER = { wed: '수요교제', sun_pm: '주일교제 (오후 교사모임)', sun: '주일학교 (오전)' };
  function slotDate(k) { return String(k || '').replace(/_pm$/, ''); }
  function slotType(k) {
    k = String(k || '');
    var pm = /_pm$/.test(k), d = slotDate(k);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
    var w = parse(d).getDay();
    if (pm) return w === 0 ? 'sun_pm' : '';
    return w === 0 ? 'sun' : w === 3 ? 'wed' : '';
  }
  function slotName(k) { return SLOT_NAMES[slotType(k)] || ''; }
  function slotDow(k) { return parse(slotDate(k)).getDay(); }
  function attKey(day2, wk2) { return day2 === 'wed' ? addDays(wk2, -4) : day2 === 'sun_pm' ? wk2 + '_pm' : wk2; }
  function req(path, method, body) {
    return fetch(C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); })
      .then(function (v) { if (method !== 'GET' && C.saveToast) C.saveToast(true); return v; },
            function (e) { if (method !== 'GET' && C.saveToast) C.saveToast(false); throw e; });
  }
  function bars(items, max, color, onclick, h) {
    var wrap = el('div', 'display:flex;align-items:flex-end;gap:4px;height:' + (h || 110) + 'px;padding:6px 0;overflow-x:auto;');
    items.forEach(function (it) {
      var col = el('div', 'flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;cursor:' + (onclick ? 'pointer' : 'default') + ';');
      col.appendChild(el('div', 'font-size:11px;font-weight:700;color:#334155;', String(it.tx != null ? it.tx : it.v)));
      col.appendChild(el('div', 'width:70%;border-radius:4px 4px 0 0;background:' + (it.cur ? 'var(--d-bar-now,#1d4ed8)' : color) + ';height:' + (max ? Math.max(2, it.v / max * 100 * ((h || 110) - 36) / 100) : 2) + 'px;'));
      col.appendChild(el('div', 'font-size:9px;color:#64748b;margin-top:2px;white-space:nowrap;', it.l));
      if (onclick) col.onclick = function () { onclick(it); };
      wrap.appendChild(col);
    });
    return wrap;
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
  function telLinks(p) {
    var wrap = el('span'), num = String(p || '').replace(/[^0-9+]/g, '');
    wrap.appendChild(document.createTextNode(p + ' '));
    if (num) {
      var a = el('a', 'margin-right:6px;white-space:nowrap;', '📞 전화'); a.href = 'tel:' + num;
      var m = el('a', 'white-space:nowrap;', '💬 문자'); m.href = 'sms:' + num;
      wrap.appendChild(a); wrap.appendChild(m);
    }
    return wrap;
  }

  C.teachersView = function (body, user, initDiv) {
    var canEdit = C.featEdit(user, 'teacher');
    /* 교사 명단(추가·수정·삭제)은 관리자 전용. 교사 출석체크는 지금처럼 권한대로 */
    var canManage = !!(C.cls && C.cls.canAdmin(user));
    if (C.featView && !C.featView(user, 'teacher')) {
      body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 이 메뉴는 접근 권한이 없습니다. 관리자에게 요청하세요.'));
      return;
    }
    var teachers = C.normTeachers(null), att = {}, absn = {}, off = {}, classes = {}, fellow = {};
    /* off = { 'YYYY-MM-DD': true | '사유' } — 교사모임이 없는 날. 출석현황·개인 달력·출석률에서 그 날을 뺀다
       1226-13: 주일교제(오후 교사모임)는 출석과 같은 키('YYYY-MM-DD_pm')로 따로 표시한다 */
    /* 교사 출석체크는 부서와 상관없이 항상 '전체'로 시작한다 (학생·주일·행사 화면만 가입 부서를 따른다) */
    /* 처음 들어올 때의 탭: 수요일(교사모임)이 아직 지나지 않았으면(월·화·수) 수요일, 지났으면(목~일) 주일.
       수요 교사모임 날짜는 그 주일의 4일 전 수요일이라 dateKey()와 같은 기준으로 센다 */
    function defaultDay(t) {
      var s = t || fmt(new Date());
      return s <= addDays(sundayOf(s), -4) ? 'wed' : 'sun';
    }
    var tab = 'fellow', day = defaultDay(), fDept = (initDiv === 'kinder' || initDiv === 'elem') ? initDiv : '', wk = sundayOf(fmt(new Date()));
    /* 부서·화면을 오가도 보던 세부탭(출석체크/출석현황/교사 현황)을 그대로 연다 */
    var TCH_TAB_KEY = 'church_tchr_tab_v2';
    try { var st0 = sessionStorage.getItem(TCH_TAB_KEY); if (st0 === 'att' || st0 === 'stat' || st0 === 'roster' || st0 === 'fellow') tab = st0; } catch (e) {}
    /* 교제록: 부서 서브탭(kinder/elem)과 검색어를 기억한다 */
    var FELL_DIV_KEY = 'church_tchr_fell_div';
    var fDiv = 'kinder', fMeet = '', fellowOpen = {}, fq = { kinder: '', elem: '' };
    try { var fd0 = sessionStorage.getItem(FELL_DIV_KEY); if (fd0 === 'kinder' || fd0 === 'elem') fDiv = fd0; } catch (e) {}
    /* 1225-210: 첫 진입에도 기본 서브탭·부서를 기록해 히스토리 state.sub 가 되돌릴 값을 갖게 한다 */
    try { if (!sessionStorage.getItem(TCH_TAB_KEY)) sessionStorage.setItem(TCH_TAB_KEY, tab); if (!sessionStorage.getItem(FELL_DIV_KEY)) sessionStorage.setItem(FELL_DIV_KEY, fDiv); } catch (e) {}
    /* 1225-210: 교사모임 안 서브탭·교제록 부서 전환도 뒤로가기 역순에 쌓는다 */
    function pushHist() { try { if (window.NAV && window.NAV.pushSub) window.NAV.pushSub('teacher'); } catch (e) {} }
    /* 내 반 먼저 보기: 교사의 담당 반 부서가 하나면 그 부서로 시작 (한 번만) */
    var myFirstDone = false;
    /* 출석현황 보기: '' 전체 · 'wed' 수요교제 · 'sun_pm' 주일교제(오후) · 'sun' 주일학교(오전) */
    var mf = '';
    /* 그래프 보기: 같은 4가지(전체/수요교제/주일교제/주일학교) / 지표: 'n' 인원(명) · 'r' 출석률(%) */
    var gv = '', gmet = 'n';
    /* 출석현황 사유 목록·개인 달력에서 날짜를 누르면 그 날 출석체크로 넘어온다
       jump = { k: 기록키(예: 2026-12-27_pm), s: 날짜, id: 교사id } 안내 줄 · hitTid = 그 교사 카드를 잠깐 노랗게 강조 */
    var jump = null, hitTid = '';
    function clearJump() { jump = null; hitTid = ''; }
    var nowD = new Date(), cMode = 'q', cYear = nowD.getFullYear(), cQ = Math.floor(nowD.getMonth() / 3) + 1;

    /* 1224-170: 상단 바에 이미 화면 제목이 있어 카드 안 중복 제목은 두지 않는다 */
    var tabs = el('div', '', undefined, 'ch-tchr-tabs');
    var filt = el('div');
    var main = el('div', '', '불러오는 중...');
    body.appendChild(tabs); body.appendChild(filt); body.appendChild(main);

    function fail() { load(); }   /* 실패 표시는 queuedReq 의 저장 실패 토스트가 맡는다 */
    /* 세션별 출석 키(att·absn·off 공통): 수요교제 = 그 주일 4일 전 수요일 'YYYY-MM-DD' ·
       주일학교 = 주일 'YYYY-MM-DD'(오전 교회학교) · 주일교제 = 주일 'YYYY-MM-DD_pm'(오후 교사모임) */
    function dateKey() { return attKey(day, wk); }
    /* 담당 반 있는 일반 교사는 모든 반 교사를 볼 수 있지만, 교사 출석 체크는 자기 담당 반 교사(와 본인)만.
       담당 반이 없는 교사는 소속 부서 교사 전체가 보이지만 보기만(canEdit 차단, 본인 인적사항 수정은 허용).
       소속 부서를 알 수 없으면 본인 카드만 보인다. 오너·부관리자·보기 전용은 기존대로 전체 */
    function myDeptOf() {
      if (!user || !C.cls) return '';
      return C.cls.deptOf(user.tid && teachers[user.tid] ? teachers[user.tid].dept : '') || C.cls.deptOf(user.dept);
    }
    function noClassTeacher() {
      return !!(user && C.cls && C.cls.roleOf(user) === 'teacher' && !C.cls.myCids(classes, teachers, user).length);
    }
    function refreshEditGate() { canEdit = C.featEdit(user, 'teacher') && !noClassTeacher(); }
    function myTids() {
      if (!user || !C.cls || C.cls.roleOf(user) !== 'teacher') return null;
      var mine = C.cls.myCids(classes, teachers, user);
      if (!mine.length) {
        var dept = myDeptOf(), out2 = {};
        Object.keys(teachers).forEach(function (k) {
          var t = teachers[k]; if (!t || !t.name) return;
          if (k === user.tid || (dept && C.cls.deptOf(t.dept) === dept)) out2[k] = 1;
        });
        return out2;
      }
      return null;   /* 담당 반 교사: 보기는 전체 교사, 체크는 attPermTid로 담당 반만 */
    }
    /* 교사 출석 체크 가능: 관리자 전체, 일반 교사는 본인과 자기 담당 반 교사만 */
    function attPermTid(tid) {
      if (!canEdit) return false;
      if (canManage) return true;
      if (!user || C.cls.roleOf(user) !== 'teacher') return false;
      if (tid === user.tid) return true;
      var mine = C.cls.myCids(classes, teachers, user);
      var cs = teachers[tid] ? C.cls.teacherCids(classes, teachers[tid]) : [];
      return cs.some(function (cid) { return mine.indexOf(cid) >= 0; });
    }
    /* 담당 반 표시값: 실제 담당 반(church_classes)이 있으면 그 반 이름으로 보여준다.
       교사 cids 와 반의 teacherTids 어느 쪽으로 묶여 있어도 담당으로 인정한다(classes.js teachersOf 와 같은 기준).
       반마다 정교사/부교사/보조교사를 골랐으면 '5세반(정)'처럼 반 이름 뒤 괄호로 붙인다
       (저장값이 없으면 옛 grade 글자의 (정)/(부)/보조 표기를 초기값으로 이어받는다).
       직책(주임·교무 등)은 담당 반 뒤에 병기하고, 담당 반 연결이 없을 때만 옛 grade 글자를 그대로 쓴다. */
    function classNamesOf(t, tid) {
      if (!t || !C.cls) return [];
      return C.cls.teacherClassLabels(classes, t, tid);
    }
    function roleLabelOf(t) {
      /* 직책 글자만 — 정/부/보조는 반 이름에 이미 붙어 있다 */
      return (t && C.cls) ? C.cls.titleOf(t) : '';
    }
    function labelOf(t, tid) {
      var names = classNamesOf(t, tid);
      if (!names.length) return String((t && t.grade) || '');
      var role = roleLabelOf(t);
      return names.join('·') + (role ? '(' + role + ')' : '');
    }
    function ctxDate() { return tab === 'att' ? slotDate(dateKey()) : fmt(new Date()); }
    function sortedIds() {
      var mine = myTids(), cd = ctxDate();
      return Object.keys(teachers).filter(function (k) { return teachers[k] && teachers[k].name && !C.deletedOn(teachers[k], cd) && (!mine || mine[k]) && (!fDept || teachers[k].dept === fDept); })
        .sort(function (a, b) {
          var x = teachers[a], y = teachers[b];
          if (x.dept !== y.dept) return x.dept === 'kinder' ? -1 : 1;
          var g = labelOf(x, a).localeCompare(labelOf(y, b), 'ko', { numeric: true });
          return g || String(x.name).localeCompare(String(y.name), 'ko');
        });
    }
    function statAt(date, tid) {
      var a = (att[date] || {})[tid];
      if (a === 'p' || a === true) return 'p';
      if (a === 'l') return 'l';
      if (has(absn[date], tid)) return 'a';
      return '';
    }
    function reasonAt(date, tid) { var r = (absn[date] || {})[tid]; return typeof r === 'string' ? r : ''; }
    function isOff(d) { return has(off, d); }
    function offWhy(d) { var v = off[d]; return v === true || v == null ? '' : String(v); }
    function meetDow(d) { return parse(d).getDay(); }
    /* 그 날의 모임 종류(날짜 문자열 'YYYY-MM-DD'용): 'sun' 주일 · 'wed' 수요 교사모임 · '' 그 밖 */
    function typeOf(d) { var w = meetDow(d); return w === 0 ? 'sun' : w === 3 ? 'wed' : ''; }
    /* 보고 있는 보기(전체/수요교제/주일교제/주일학교)에 그 기록 키가 들어가는지 */
    function inView(k, v) { return !v || slotType(k) === v; }
    /* 그 날짜의 출석체크로 이동: 탭·주·요일을 그 날짜에 맞추고 그 교사 카드를 잠깐 강조한다
       (달란트 상세 「수정」과 같은 방식 — 창을 닫고 MH 히스토리를 정리한 뒤 이동) */
    function jumpDay(key, tid) {
      if (!attPermTid(tid)) return;            /* 보기만 가능한 교사는 이동하지 않는다 */
      var ty = slotType(key);
      if (!ty) return;                         /* 수요교제·주일교제·주일학교 날짜만 출석체크 대상 */
      var sd = slotDate(key);
      day = ty;
      wk = sundayOf(sd);
      tab = 'att';
      if (fDept && teachers[tid] && teachers[tid].dept !== fDept) fDept = '';   /* 그 교사 카드가 보이도록 부서 필터를 푼다 */
      jump = { k: key, s: sd, id: tid || '' };
      hitTid = tid || '';
      draw();
    }
    function cellJump(s, tid) { return function () { jumpDay(s, tid); }; }
    function recDates() {
      var m = {};
      Object.keys(att).forEach(function (d) { if (att[d] && Object.keys(att[d]).length) m[d] = 1; });
      Object.keys(absn).forEach(function (d) { if (absn[d] && Object.keys(absn[d]).length) m[d] = 1; });
      return Object.keys(m).sort();
    }
    function yearDates(ys) { return recDates().filter(function (d) { return d.slice(0, 4) === ys; }); }

    function load() {
      /* 받아 둔 값이 있으면 「불러오는 중...」 없이 바로 그리고, 서버 응답이 오면 달라졌을 때만 다시 그린다 */
      C.loadPaths([TP, AP, RP, OP, 'church_classes', FP], function (vals, fromCache) {
        if (!C.alive(main)) return;
        teachers = C.normTeachers(vals[0]); att = vals[1] || {}; absn = vals[2] || {}; off = vals[3] || {}; fellow = vals[5] || {};
        if (C.replayPending) { var roots = {}; roots[AP] = att; roots[RP] = absn; roots[OP] = off; roots[FP] = fellow; C.replayPending(roots); }
        classes = C.cls ? C.cls.norm(vals[4]) : {};
        refreshEditGate();
        if (!fDept && !myFirstDone && user && C.cls && (user.myFirst || C.cls.roleOf(user) === 'teacher')) {
          myFirstDone = true;   /* 담당 반 교사는 자기 부서가 기본, 전체/다른 부서로 바꿀 수 있다 */
          var ds = {};
          C.cls.myCids(classes, teachers, user).forEach(function (cid) { var c = classes[cid]; if (c) ds[c.dept] = 1; });
          var dk = Object.keys(ds);
          if (dk.length === 1) fDept = dk[0];   /* 「전체」 버튼으로 언제든 바꿀 수 있다 */
        }
        draw();
      }, function (e) {
        if (!C.alive(main)) return;
        if (C.cacheGet(TP) === undefined) C.retryBox(main, e, function () { main.textContent = '불러오는 중...'; load(); });
      }, [OP, 'church_classes']);
    }

    function persist(next, ok, bad) {
      var out = { _init: 1 };
      Object.keys(next).forEach(function (k) { out[k] = next[k]; });
      return req(TP, 'PUT', out).then(function () {
        teachers = C.normTeachers(out);
        C.cacheSet(TP, out);   /* 저장한 값을 캐시에도 바로 반영 (다시 열 때 옛 값이 잠깐 보이지 않게) */
        if (ok) ok();
      })
        .catch(function (e) { C.alert('저장 실패: ' + e.message).then(function () { if (bad) bad(); }); });
    }
    /* 교사 삭제 — 관리자(오너·부관리자)만, 본인 비밀번호를 확인한 뒤에만 지운다 */
    function deleteTeacher(id, t) {
      if (!canManage) { C.alert('교사 삭제는 관리자만 할 수 있습니다.'); return; }
      if (!t) return;
      function go() {
        var next = {}; Object.keys(teachers).forEach(function (k) { next[k] = teachers[k]; });
        next[id] = Object.assign({}, t, { deletedAt: fmt(new Date()), deletedBy: (user && user.name) || '' });
        var cs = C.cls ? C.cls.teacherCids(classes, t) : [];
        var jobs = cs.map(function (cid) {
          var tids = ((classes[cid] || {}).teacherTids || []).filter(function (x) { return x !== id; });
          return req('church_classes/' + cid, 'PATCH', { teacherTids: tids.length ? tids : null }).catch(function () {});
        });
        persist(next, function () { Promise.all(jobs).then(function () { draw(); }); });
      }
      if (!C.pwConfirm) { C.confirm(t.name + ' 교사를 삭제할까요? (출석 기록은 남지만 표시되지 않습니다)').then(function (ok2) { if (ok2) go(); }); return; }
      C.pwConfirm(user, {
        title: '교사 삭제',
        text: (t.name || '') + ' 교사를 교사 명단에서 삭제합니다.\n출석 기록은 남지만 화면에 표시되지 않습니다.\n계속하려면 지금 로그인한 본인 비밀번호를 입력하세요.',
        okLabel: '확인하고 삭제'
      }).then(function (ok2) { if (ok2) go(); });
    }

    function drawTabs() {
      tabs.textContent = '';
      [['fellow', '📖', '교제록'], ['att', '✅', '출석체크'], ['stat', '📊', '출석현황'], ['roster', '👩‍🏫', '교사 현황']].forEach(function (t) {
        var b = el('button', '', undefined, 'ch-btn' + (tab === t[0] ? ' primary' : '')); b.type = 'button';
        b.appendChild(el('span', '', t[1], 'ic')); b.appendChild(el('span', '', t[2], 'tx'));
        b.onclick = function () { tab = t[0]; clearJump(); try { sessionStorage.setItem(TCH_TAB_KEY, tab); } catch (e) {} pushHist(); draw(); };
        tabs.appendChild(b);
      });
    }
    function seg(cls, items, cur, set) {
      var box = el('div', '', undefined, cls);
      items.forEach(function (it) {
        var b = el('button', '', it[1], 'ch-btn' + (it[2] ? ' db-' + it[2] : '') + (cur === it[0] ? ' primary' : '')); b.type = 'button';
        if (it[3]) { b.title = it[3]; b.setAttribute('aria-label', it[3]); }
        b.onclick = function () { set(it[0]); draw(); };
        box.appendChild(b);
      });
      return box;
    }
    function drawFilter() {
      filt.textContent = '';
      if (tab === 'fellow') {
        /* 교제록: 부서 서브탭(유치부/초등부) + 한 줄 도구(검색창 · + 새 기록) — 날짜 범위 필터 없음 */
        filt.appendChild(seg('ch-tchr-dept ch-tf-div', [['kinder', '🐥 유치부 교제록', 'kinder'], ['elem', '🎒 초등부 교제록', 'elem']], fDiv, function (v) {
          fDiv = v === 'elem' ? 'elem' : 'kinder'; fellowOpen = {};
          try { sessionStorage.setItem(FELL_DIV_KEY, fDiv); } catch (e) {}
          pushHist();
        }));
        filt.appendChild(seg('ch-tf-meetfilter', [['', '전체'], ['wed', '수요 교사모임'], ['sun', '주일 교사모임']], fMeet, function (v) {
          fMeet = (v === 'wed' || v === 'sun') ? v : ''; fellowOpen = {};
        }));
        var trow = el('div', '', undefined, 'ch-tf-tools');
        var si = el('input', '', undefined, 'ch-input ch-tf-search'); si.type = 'search';
        si.placeholder = '🔍 제목·내용·참석자·모임 검색'; si.value = fq[fDiv] || ''; si.setAttribute('aria-label', '교제록 검색');
        var applyQ = function () { fq[fDiv] = si.value; if (renderFellowList) renderFellowList(); };
        si.oninput = applyQ; si.onchange = applyQ;
        trow.appendChild(si);
        if (fellowCanWrite()) {
          var nbtn = el('button', '', '+ 새 기록', 'ch-btn primary ch-tf-new'); nbtn.type = 'button'; nbtn.id = 'chTfNew';
          nbtn.onclick = function () { openFellowForm(null); };
          trow.appendChild(nbtn);
        }
        filt.appendChild(trow);
        return;
      }
      if (tab === 'att') {
        /* 날짜 줄: 전 탭 공통 모양 — 왼쪽 「이번 주」 / 가운데 ◀ 12월 16일(수) ▶ / 오른쪽 비어 있음(대전) */
        var tb = el('button', '', '이번 주', 'ch-btn sm'); tb.type = 'button';
        tb.onclick = function () { wk = sundayOf(fmt(new Date())); clearJump(); draw(); };
        filt.appendChild(C.dateRow({
          value: slotDate(dateKey()), left: tb,
          prevTitle: '이전 주', nextTitle: '다음 주', pickTitle: '날짜를 골라 그 주로 이동',
          onPrev: function () { wk = addDays(wk, -7); clearJump(); draw(); },
          onNext: function () { wk = addDays(wk, 7); clearJump(); draw(); },
          onPick: function (v) { wk = sundayOf(addDays(v, day === 'wed' ? 4 : 0)); clearJump(); draw(); }
        }));
        /* 세션 선택: 수요교제 | 주일교제 | 주일학교 — 주일학교=오전 교회학교, 주일교제=오후 교사모임(같은 주일을 가리킨다) */
        var frow = el('div', '', undefined, 'ch-tchr-filtrow');
        frow.appendChild(seg('ch-tchr-day', [
          ['wed', '수요교제', '', '수요 교사모임 (교제)'],
          ['sun_pm', '주일교제', '', '주일 교사모임 (오후)'],
          ['sun', '주일학교', '', '주일 교회학교 (오전)']
        ], day, function (v) { day = v; clearJump(); }));
        frow.appendChild(seg('ch-tchr-dept', [['', '전체'], ['kinder', '유치부', 'kinder'], ['elem', '초등부', 'elem']], fDept, function (v) { fDept = v; clearJump(); }));
        filt.appendChild(frow);
      } else if (tab === 'stat') {
        /* 출석현황: 전체 / 수요교제 / 주일교제 / 주일학교 — 고르면 아래 수치·출석률·표가 바로 다시 계산된다 */
        filt.appendChild(seg('ch-tchr-mf', [['', '전체'], ['wed', '수요교제'], ['sun_pm', '주일교제'], ['sun', '주일학교']], mf, function (v) {
          mf = v; gv = v;   /* 그래프도 같은 보기로 맞춘다 */
          if (v === 'wed' || v === 'sun_pm' || v === 'sun') day = v;
        }));
      }
      if (tab === 'stat' || tab === 'roster') filt.appendChild(seg('ch-tchr-dept', [['', '전체'], ['kinder', '🐣 유치부', 'kinder'], ['elem', '🎒 초등부', 'elem']], fDept, function (v) { fDept = v; clearJump(); }));
    }

    function setStat(tid, st) {
      if (!attPermTid(tid)) return;   /* 다른 반 교사는 보기만 */
      if (isOff(dateKey())) return;   /* 미진행 날에는 출석을 찍지 않는다 */
      var d = dateKey(), cur = statAt(d, tid);
      att[d] = att[d] || {}; absn[d] = absn[d] || {};
      if (cur === st) { // 같은 버튼을 다시 누르면 해제
        delete att[d][tid]; delete absn[d][tid];
        draw();
        C.queuedReq(AP + '/' + d + '/' + tid, 'DELETE').catch(fail);
        C.queuedReq(RP + '/' + d + '/' + tid, 'DELETE').catch(fail);
        return;
      }
      if (st === 'l') {
        /* 지각도 사유를 남긴다 — 사유는 결석과 같은 자리(church_teacher_absn)에 저장하고, 상태는 att 의 'l' 로 구분 */
        if (!has(absn[d], tid)) absn[d][tid] = '';
        var keepWhy = String(absn[d][tid] || '');
        att[d][tid] = 'l';
        draw();
        C.queuedReq(AP + '/' + d + '/' + tid, 'PUT', 'l').catch(fail);
        C.queuedReq(RP + '/' + d + '/' + tid, 'PUT', keepWhy).catch(function () {});
        return;
      }
      if (st === 'a') {
        if (!has(absn[d], tid)) absn[d][tid] = '';
        delete att[d][tid];
        draw();
        C.queuedReq(RP + '/' + d + '/' + tid, 'PUT', String(absn[d][tid] || '')).catch(fail);
        if (cur === 'p' || cur === 'l') C.queuedReq(AP + '/' + d + '/' + tid, 'DELETE').catch(function () {});
      } else {
        var hadA = has(absn[d], tid);
        delete absn[d][tid]; att[d][tid] = st;
        draw();
        C.queuedReq(AP + '/' + d + '/' + tid, 'PUT', st).catch(fail);
        if (hadA) C.queuedReq(RP + '/' + d + '/' + tid, 'DELETE').catch(function () {});
      }
    }

    function drawAtt() {
      var d = dateKey(), sd = slotDate(d), ids = sortedIds(), cur = statAt, skip = isOff(d);
      /* 출석현황 사유 목록·개인 달력에서 날짜를 눌러 넘어온 경우: 무엇을 고치는지 맨 위에 알린다 */
      if (jump) {
        var jb = el('div', '', undefined, 'ch-tchr-jump');
        jb.appendChild(el('span', 'flex:1;min-width:0;', '📅 ' + nice(jump.s) + ' ' + (SLOT_BANNER[slotType(jump.k)] || '교사') + ' 출석체크를 수정합니다' +
          (jump.id && teachers[jump.id] ? ' · ' + teachers[jump.id].name : '') +
          (isOff(jump.k) ? ' — 교사모임 미진행으로 표시된 날' : '')));
        var jx = el('button', '', '✕', 'ch-btn sm'); jx.type = 'button'; jx.title = '안내 닫기';
        jx.onclick = function () { clearJump(); draw(); };
        jb.appendChild(jx);
        main.appendChild(jb);
      }
      var p = 0, l = 0, a = 0;
      ids.forEach(function (id) { var s = cur(d, id); if (s === 'p') p++; else if (s === 'l') l++; else if (s === 'a') a++; });
      var none = ids.length - p - l - a, rec = p + l + a, rate = rec ? Math.round((p + l) / rec * 100) : 0;
      var sum = section('📅 ' + nice(sd) + ' ' + (SLOT_TITLE[slotType(d)] || '교사 출석'));
      if (skip) {
        /* 교사모임 미진행 날: 출석을 찍게 두지 않고, 이미 찍힌 기록도 집계하지 않는다 */
        sum.appendChild(el('div', 'font-size:20px;font-weight:800;color:#b45309;', '🚫 교사모임 미진행'));
        sum.appendChild(el('div', 'font-size:13px;color:#475569;margin-top:2px;', '이 날은 교사모임 미진행으로 표시됨 — 출석현황·개인 달력·출석률 집계에서 빠집니다' + (offWhy(d) ? ' · ' + offWhy(d) : '')));
        if (rec) sum.appendChild(el('div', 'font-size:12.5px;color:#94a3b8;margin-top:3px;', '이 날 찍혀 있던 ' + p + '참석 · ' + l + '지각 · ' + a + '결석 은 집계에 넣지 않습니다'));
      } else {
        sum.appendChild(el('div', 'font-size:22px;font-weight:800;color:var(--d-ink2,#1d4ed8);', '참석 ' + p + ' · 지각 ' + l + ' · 결석 ' + a + ' / ' + ids.length + '명'));
        sum.appendChild(el('div', 'font-size:13px;color:#64748b;margin-top:2px;', '미체크 ' + none + '명' + (rec ? ' · 출석률 ' + rate + '% (참석+지각 기준)' : '')));
      }
      var editIds = ids.filter(attPermTid);
      if (editIds.length) {
        var bt = el('div', 'margin-top:8px;display:flex;gap:6px;', undefined, 'ch-att-acts');
        var all = el('button', '', '전원 참석', 'ch-btn sm'); all.type = 'button';
        all.onclick = function () {
          var b = {}, nb = {};
          att[d] = att[d] || {};
          editIds.forEach(function (id) {
            att[d][id] = 'p'; b[id] = 'p';
            if (has(absn[d], id)) { delete absn[d][id]; nb[id] = null; }
          });
          draw();
          C.queuedReq(AP + '/' + d, 'PATCH', b).catch(fail);
          if (Object.keys(nb).length) C.queuedReq(RP + '/' + d, 'PATCH', nb).catch(function () {});
        };
        var clr = el('button', '', '출석 초기화', 'ch-btn sm danger'); clr.type = 'button';
        clr.onclick = async function () {
          if (!(await C.confirm('이 날짜의 (현재 보이는) 교사 출석을 모두 해제할까요?'))) return;
          var b = {};
          editIds.forEach(function (id) {
            if (has(att[d], id)) { delete att[d][id]; b[id] = null; }
            if (has(absn[d], id)) { delete absn[d][id]; b[id] = null; }
          });
          draw();
          C.queuedReq(AP + '/' + d, 'PATCH', b).catch(fail);
          C.queuedReq(RP + '/' + d, 'PATCH', b).catch(function () {});
        };
        bt.appendChild(all); bt.appendChild(clr); sum.appendChild(bt);
        /* 교사모임 미진행 체크/해제 (방학·행사로 교사모임이 없는 날) */
        all.disabled = skip;
        var offBtn = el('button', '', skip ? '☑ 교사모임 미진행 (누르면 해제)' : '☐ 교사모임 미진행으로 표시', 'ch-btn sm' + (skip ? '' : ' danger'));
        offBtn.type = 'button';
        offBtn.style.cssText = 'width:100%;margin-top:6px;' + (skip ? 'background:#f1f5f9;border-color:#94a3b8;color:#334155;' : '');
        offBtn.title = '교사모임이 없는 날(방학·행사 등)로 표시하면 그 날은 출석·출석률 집계에서 통째로 빠집니다';
        offBtn.onclick = async function () {
          if (skip) {
            if (!(await C.confirm(nice(sd) + ' 교사모임 미진행 표시를 해제할까요?\n(해제하면 이 날 출석이 다시 출석률에 들어갑니다)'))) return;
            delete off[d]; draw();
            C.queuedReq(OP + '/' + d, 'DELETE').catch(function () { load(); });
          } else {
            if (!(await C.confirm(nice(sd) + '을(를) 교사모임 미진행으로 표시할까요?\n이 날은 출석현황·개인 달력·출석률 집계에서 빠집니다.'))) return;
            off[d] = true; draw();
            C.queuedReq(OP + '/' + d, 'PUT', true).catch(function () { load(); });
          }
        };
        if (canManage) sum.appendChild(offBtn);   /* 미진행 표시는 전체에 걸리므로 관리자만 */
      }
      main.appendChild(sum);

      var depts = fDept ? [fDept] : ['kinder', 'elem'];
      depts.forEach(function (dk) {
        var gids = ids.filter(function (id) { return teachers[id].dept === dk; });
        if (!gids.length) return;
        if (!fDept) main.appendChild(el('div', '', '🏫 ' + NAMES[dk] + ' 교사 (' + gids.length + '명)', 'ch-dep-head ' + dk));
        var grid = el('div', '', undefined, 'ch-tchr-grid ch-tchr-grid-att');
        gids.forEach(function (id) {
          var t = teachers[id], st = statAt(d, id);
          var card = el('div', C.deletedPast(t, d) ? 'opacity:.55;filter:grayscale(1);' : '', undefined, 'ch-tchr-card' + (st ? ' ' + st : '') + (skip ? ' off' : ''));
          card.setAttribute('data-tid', id);
          var top = el('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;');
          top.appendChild(C.nameEl(t.name, 'nm'));
          top.appendChild(el('span', '', NAMES[t.dept] || '미지정', 'ch-dep-badge ' + (t.dept === 'elem' ? 'elem' : 'kinder')));
          var attLab = labelOf(t, id);
          if (attLab) top.appendChild(el('span', '', attLab, 'gr'));
          card.appendChild(top);
          var stBox = el('div', '', undefined, 'ch-tchr-st');
          [['p', '✅ 참석'], ['l', '⏰ 지각'], ['a', '❌ 결석']].forEach(function (x) {
            var b = el('button', '', x[1], 'ch-btn' + (st === x[0] ? ' on-' + x[0] : '')); b.type = 'button';
            b.disabled = !attPermTid(id) || skip;
            b.onclick = function () { setStat(id, x[0]); };
            stBox.appendChild(b);
          });
          card.appendChild(stBox);
          if (st === 'a' || st === 'l') {
            var why = reasonAt(d, id), late = st === 'l';
            if (attPermTid(id) && !skip) {
              var ri = el('input', '', undefined, 'ch-input ch-tchr-why' + (late ? ' l' : ''));
              ri.placeholder = late ? '지각 사유 (예: 교통, 늦잠)' : '불참 사유 (예: 병원, 출장)';
              ri.value = why;
              ri.onchange = function () {
                absn[d] = absn[d] || {}; absn[d][id] = ri.value.trim();
                C.queuedReq(RP + '/' + d + '/' + id, 'PUT', ri.value.trim()).catch(fail);
              };
              card.appendChild(ri);
            } else card.appendChild(el('div', 'font-size:12.5px;color:' + (late ? '#b45309' : '#b91c1c') + ';margin-top:4px;', (late ? '지각 사유: ' : '불참 사유: ') + (why || '(미입력)')));
          }
          grid.appendChild(card);
        });
        main.appendChild(grid);
      });
      /* 넘어온 교사 카드까지 스크롤하고 잠깐 노랗게 강조 */
      if (hitTid) {
        var hcard = null;
        [].forEach.call(main.querySelectorAll('.ch-tchr-card[data-tid]'), function (x) { if (x.getAttribute('data-tid') === hitTid) hcard = x; });
        if (hcard) {
          hcard.classList.add('hit');
          try { hcard.scrollIntoView({ block: 'center' }); } catch (e) {}
          (function (c) { setTimeout(function () { if (c.parentNode) c.classList.remove('hit'); }, 2600); })(hcard);
        }
        hitTid = '';
      }
      if (!ids.length) main.appendChild(el('div', 'color:#94a3b8;padding:10px;', '표시할 교사가 없습니다. "교사 현황" 탭에서 교사를 추가하세요.'));
    }

    function drawStat() {
      var ys = String(cYear), ids = sortedIds();
      /* 미진행 날은 빼고, 보기(전체/수요교제/주일교제/주일학교)에 맞는 기록 키만 센다 */
      var dates = yearDates(ys).filter(function (d) { return !isOff(d) && inView(d, mf); });
      var offDates = Object.keys(off).filter(function (d) { return slotDate(d).slice(0, 4) === ys && inView(d, mf); }).sort();
      var wedN = dates.filter(function (d) { return slotType(d) === 'wed'; }).length;
      var sunPmN = dates.filter(function (d) { return slotType(d) === 'sun_pm'; }).length;
      var sunN = dates.filter(function (d) { return slotType(d) === 'sun'; }).length;
      var totP = 0, totL = 0, totA = 0;
      ids.forEach(function (id) { dates.forEach(function (d) { var s = statAt(d, id); if (s === 'p') totP++; else if (s === 'l') totL++; else if (s === 'a') totA++; }); });
      var totR = totP + totL + totA;
      var viewLab = mf === 'wed' ? ' · 수요교제' : mf === 'sun_pm' ? ' · 주일교제' : mf === 'sun' ? ' · 주일학교' : '';
      var sum = section('📊 ' + cYear + '년 교사 출석 현황' + (fDept ? ' · ' + NAMES[fDept] : '') + viewLab);
      sum.appendChild(el('div', 'font-size:20px;font-weight:800;color:var(--d-ink2,#1d4ed8);', '출석률 ' + (totR ? Math.round((totP + totL) / totR * 100) : 0) + '%'));
      sum.appendChild(el('div', 'font-size:13px;color:#64748b;margin-top:2px;', '기록된 모임 ' + dates.length + '회 (수요교제 ' + wedN + ' · 주일교제 ' + sunPmN + ' · 주일학교 ' + sunN + ') · 참석 ' + totP + ' · 지각 ' + totL + ' · 결석 ' + totA));
      if (offDates.length) sum.appendChild(el('div', 'font-size:12.5px;color:#b45309;margin-top:3px;', '🚫 교사모임 미진행 ' + offDates.length + '회 제외: ' + offDates.map(function (d) { return short(slotDate(d)) + '(' + DOW[slotDow(d)] + ')' + (slotType(d) === 'sun_pm' ? ' 주일교제' : ''); }).join(', ')));
      main.appendChild(sum);

      /* 그래프: 보기(전체·수요교제·주일교제·주일학교) + 지표(인원·출석률) + 분기별·연별 — 좁은 화면에서도 한 줄 */
      var gsel = el('div', '', undefined, 'ch-tchr-gsel');
      [['', '전체'], ['wed', '수요교제'], ['sun_pm', '주일교제'], ['sun', '주일학교']].forEach(function (m) {
        var b = el('button', '', m[1], 'ch-btn sm' + (gv === m[0] ? ' primary' : '')); b.type = 'button';
        b.title = m[0] === '' ? '수요교제·주일교제·주일학교를 합쳐서 본다' : m[1] + '만 본다';
        b.onclick = function () { gv = m[0]; draw(); };
        gsel.appendChild(b);
      });
      var gmetBox = el('div', '', undefined, 'ch-tchr-gmet');
      [['n', '출석 인원'], ['r', '출석률(%)']].forEach(function (m) {
        var b = el('button', '', m[1], 'ch-btn sm' + (gmet === m[0] ? ' primary' : '')); b.type = 'button';
        b.title = m[0] === 'n' ? '출석 인원(참석+지각)으로 보기' : '출석률(참석+지각 ÷ 기록된 모임)로 보기';
        b.onclick = function () { gmet = m[0]; draw(); };
        gmetBox.appendChild(b);
      });
      var gviewName = gv === 'wed' ? '수요교제' : gv === 'sun_pm' ? '주일교제' : gv === 'sun' ? '주일학교' : '전체';
      var g1 = section('📈 ' + (gmet === 'r' ? '출석률' : '출석 인원') + ' · ' + gviewName, gmetBox);
      g1.appendChild(gsel);
      var ctl = el('div', '', undefined, 'ch-tchr-ctl');
      var segm = el('div', '', undefined, 'ch-tchr-seg'), pg = el('div', '', undefined, 'ch-tchr-pg');
      [['q', '분기별'], ['y', '연별']].forEach(function (m) {
        var b = el('button', '', m[1], 'ch-btn sm' + (cMode === m[0] ? ' primary' : '')); b.type = 'button';
        b.onclick = function () { cMode = m[0]; draw(); }; segm.appendChild(b);
      });
      var pv = el('button', '', '◀', 'ch-btn sm'); pv.type = 'button';
      var nx = el('button', '', '▶', 'ch-btn sm'); nx.type = 'button';
      pv.onclick = function () { if (cMode === 'y') cYear--; else if (--cQ < 1) { cQ = 4; cYear--; } draw(); };
      nx.onclick = function () { if (cMode === 'y') cYear++; else if (++cQ > 4) { cQ = 1; cYear++; } draw(); };
      ctl.appendChild(segm); ctl.appendChild(pg);
      pg.appendChild(pv);
      /* 분기 라벨은 짧게(2026년 4분기) — 월 범위는 title 로 */
      var lab = el('b', '', cMode === 'y' ? cYear + '년' : cYear + '년 ' + cQ + '분기', 'ch-tchr-lab');
      if (cMode !== 'y') lab.title = ((cQ - 1) * 3 + 1) + '~' + (cQ * 3) + '월';
      pg.appendChild(lab);
      pg.appendChild(nx);
      g1.appendChild(ctl);
      /* 한 날짜의 참석·지각·결석 인원 (인원·출석률 계산 공통) */
      function tally(s) {
        var p = 0, l = 0, a = 0;
        ids.forEach(function (id) { var st = statAt(s, id); if (st === 'p') p++; else if (st === 'l') l++; else if (st === 'a') a++; });
        return { p: p, l: l, a: a, att: p + l, rec: p + l + a };
      }
      /* 연별은 1~12월, 분기별은 그 분기의 3개월 막대로 합산·평균한다.
         전체(수요+주일)는 두 모임을 한 달에 합쳐야 막대가 읽히므로 달 단위로 묶는다
         (한 가지만 보는 분기별은 예전처럼 모임일마다 막대를 둔다) */
      var monthly = cMode === 'y' || gv === '';
      var items = [], mx = 1, d0, d1, m0 = cMode === 'y' ? 0 : (cQ - 1) * 3, mn = cMode === 'y' ? 12 : 3;
      if (cMode === 'y') { d0 = new Date(cYear, 0, 1); d1 = new Date(cYear, 11, 31); }
      else { d0 = new Date(cYear, (cQ - 1) * 3, 1); d1 = new Date(cYear, cQ * 3, 0); }
      if (monthly) { for (var mi = 0; mi < mn; mi++) items.push({ l: (m0 + mi + 1) + '월', v: 0, _a: 0, _r: 0 }); }
      /* 수요일은 수요교제 키(날짜), 주일은 주일학교(날짜)·주일교제(날짜_pm) 두 키를 따로 센다 */
      for (var dd = new Date(d0); dd <= d1; dd.setDate(dd.getDate() + 1)) {
        var dw0 = dd.getDay();
        if (dw0 !== 0 && dw0 !== 3) continue;
        var ss = fmt(dd), ks = dw0 === 0 ? [ss, ss + '_pm'] : [ss];
        for (var ki = 0; ki < ks.length; ki++) {
          var kk = ks[ki];
          if (gv && slotType(kk) !== gv) continue;
          if (isOff(kk)) continue;   /* 교사모임 미진행 날은 그래프에서도 뺩니다 */
          var tl = tally(kk);
          if (monthly) {
            var bk = items[dd.getMonth() - m0];
            if (bk) { bk._a += tl.att; bk._r += tl.rec; }
          } else items.push({ l: short(ss), v: 0, _a: tl.att, _r: tl.rec, cur: kk === dateKey() });
        }
      }
      items.forEach(function (it) {
        if (gmet === 'r') { it.v = it._r ? Math.round(it._a / it._r * 100) : 0; it.tx = it._r ? it.v + '%' : '–'; }
        else { it.v = it._a; it.tx = String(it._a); }
      });
      if (gmet === 'r') mx = 100; else items.forEach(function (it) { mx = Math.max(mx, it.v); });
      g1.appendChild(bars(items, mx, monthly ? 'var(--d-bar-year,#86efac)' : 'var(--d-bar,#93c5fd)', null));
      g1.appendChild(el('div', 'font-size:11px;color:#64748b;',
        (monthly ? '월별 ' : (gv === 'sun' ? '주일학교별 ' : gv === 'sun_pm' ? '주일교제별 ' : '수요교제별 ')) +
        (gmet === 'r' ? '평균 출석률 (참석+지각 ÷ 기록된 모임)' : '출석 인원 합계 (참석+지각)') +
        (gv === '' ? ' · 수요교제+주일교제+주일학교 합계' : '')));

      function rowsFor(id) {
        var p2 = 0, l2 = 0, a2 = 0;
        dates.forEach(function (d) { var s = statAt(d, id); if (s === 'p') p2++; else if (s === 'l') l2++; else if (s === 'a') a2++; });
        return { p: p2, l: l2, a: a2, rec: p2 + l2 + a2, rate: (p2 + l2 + a2) ? Math.round((p2 + l2) / (p2 + l2 + a2) * 100) : '' };
      }
      var vlab = mf === 'wed' ? '_수요교제' : mf === 'sun_pm' ? '_주일교제' : mf === 'sun' ? '_주일학교' : '';
      var csvRep = csvBtn('⬇ ' + cYear + '년 통계 CSV', function () {
        dl('교사출석_통계_' + cYear + vlab + '.csv', [['이름', '부서', '담당', '참석', '지각', '결석', '출석률(%)']].concat(ids.map(function (id) {
          var r = rowsFor(id), t = teachers[id];
          return [t.name, NAMES[t.dept] || '', labelOf(t, id), r.p, r.l, r.a, r.rate];
        })));
      });
      g1.appendChild(csvRep);
      var csvRec = csvBtn('⬇ ' + cYear + '년 출석 기록 CSV', function () {
        var rows = [['날짜', '요일', '모임', '이름', '부서', '담당', '상태', '지각·결석 사유']];
        dates.forEach(function (d) {
          var sd2 = slotDate(d), dow = parse(sd2).getDay(), mt = slotName(d) || '기타';
          ids.forEach(function (id) {
            var s = statAt(d, id); if (!s) return;
            var t = teachers[id];
            rows.push([sd2, DOW[dow], mt, t.name, NAMES[t.dept] || '', labelOf(t, id), s === 'p' ? '참석' : s === 'l' ? '지각' : '결석', (s === 'a' || s === 'l') ? reasonAt(d, id) : '']);
          });
        });
        dl('교사출석_기록_' + cYear + '.csv', rows);
      });
      csvRec.style.marginLeft = '6px'; g1.appendChild(csvRec);
      main.appendChild(g1);

      var tsec = section('👩‍🏫 교사별 연간 출석 (' + cYear + '년' + viewLab + ')', el('span', 'font-size:11.5px;color:#64748b;font-weight:600;', '이름을 누르면 개인 달력'));
      var tw = el('div', 'overflow-x:auto;');
      var tb = el('table', '', undefined, 'ch-tchr-tb');
      var hr = el('tr'); ['이름', '부서', '담당', '참석', '지각', '결석', '출석률'].forEach(function (h) { hr.appendChild(el('th', '', h)); }); tb.appendChild(hr);
      ids.forEach(function (id) {
        var t = teachers[id], r = rowsFor(id), tr = el('tr', '', undefined, 'row-link');
        tr.title = t.name + ' 개인 출석 달력 보기';
        tr.onclick = function () { showTeacher(id); };
        var ntd = C.nameEl(t.name, 'nm', '', 'td');
        ntd.appendChild(el('span', 'margin-left:4px;font-size:11px;opacity:.6;', '📅', 'cal-ic'));
        ntd.style.color = '#1d4ed8';
        tr.appendChild(ntd);
        tr.appendChild(el('td', '', NAMES[t.dept] || ''));
        tr.appendChild(el('td', '', labelOf(t, id)));
        tr.appendChild(el('td', 'color:#15803d;font-weight:700;', String(r.p)));
        tr.appendChild(el('td', 'color:#b45309;font-weight:700;', String(r.l)));
        tr.appendChild(el('td', 'color:#b91c1c;font-weight:700;', String(r.a)));
        tr.appendChild(el('td', 'font-weight:700;', r.rate === '' ? '-' : r.rate + '%'));
        tb.appendChild(tr);
      });
      tw.appendChild(tb); tsec.appendChild(tw);
      main.appendChild(tsec);

      var asec = section('📝 지각·결석 사유 모아보기 (' + cYear + '년)');
      var absRows = [];
      dates.slice().reverse().forEach(function (d) {
        ids.forEach(function (id) { var s0 = statAt(d, id); if (s0 === 'a' || s0 === 'l') absRows.push({ d: d, id: id, s: s0, r: reasonAt(d, id) }); });
      });
      if (!absRows.length) asec.appendChild(el('div', 'color:#94a3b8;padding:6px;font-size:13px;', '기록된 지각·결석이 없습니다.'));
      else if (canEdit) asec.appendChild(el('div', 'font-size:11.5px;color:#64748b;font-weight:600;margin:-2px 0 3px;', '📅 날짜를 누르면 그 날 교사 출석체크로 바로 가서 고칠 수 있습니다'));
      absRows.forEach(function (x) {
        var late = x.s === 'l', sd2 = slotDate(x.d), sn = slotName(x.d);
        var row = el('div', 'display:flex;flex-wrap:wrap;gap:2px 8px;align-items:baseline;padding:5px 0;border-bottom:1px solid #e2e8f0;font-size:13.5px;');
        var canJ = attPermTid(x.id) && !!slotType(x.d);
        var dsp = el('span', 'flex:0 0 auto;font-size:12.5px;white-space:nowrap;', short(sd2) + '(' + DOW[parse(sd2).getDay()] + ')');
        if (canJ) {
          dsp.className = 'ch-tchr-dlink';
          dsp.title = '누르면 ' + nice(sd2) + (sn ? ' ' + sn : '') + ' 교사 출석체크로 이동';
          dsp.onclick = cellJump(x.d, x.id);
        } else dsp.style.color = '#64748b';
        row.appendChild(dsp);
        if (sn) row.appendChild(el('span', 'flex:0 0 auto;font-size:11.5px;font-weight:700;white-space:nowrap;padding:1px 6px;border-radius:999px;background:#eef2ff;color:#3730a3;', sn));
        row.appendChild(el('span', 'flex:0 0 auto;font-size:12px;font-weight:700;white-space:nowrap;color:' + (late ? '#b45309' : '#b91c1c') + ';', late ? '⏰ 지각' : '❌ 결석'));
        row.appendChild(C.nameEl(teachers[x.id].name, '', 'flex:0 0 auto;', 'b'));
        row.appendChild(el('span', 'flex:1 1 120px;min-width:0;color:' + (late ? '#92400e' : '#b91c1c') + ';', x.r || '(사유 미입력)'));
        asec.appendChild(row);
      });
      main.appendChild(asec);
    }

    /* ---- 교사 한 명의 개인 출석 달력 (학생 출석 달력과 같은 방식 · window.MH로 뒤로가기 할 때 이 창만 닫힘) ---- */
    function overlay(w) {
      var ov = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);z-index:100001;display:flex;align-items:center;justify-content:center;padding:10px;');
      var bx = el('div', 'background:#fff;border-radius:14px;max-width:' + w + 'px;width:100%;max-height:92vh;overflow:auto;padding:14px;box-sizing:border-box;');
      ov.appendChild(bx);
      var api = { ov: ov, bx: bx };
      api.close = C.guardClose(ov, function () { if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.remove(); }).close;
      ov.onclick = function (e) { if (e.target === ov) api.close(); };
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, api.close);   /* 뒤로가기 → 이 창만 닫힘 */
      return api;
    }
    function showTeacher(id) {
      var t = teachers[id];
      if (!t) return;
      var o = overlay(600), bx = o.bx, cy = new Date().getFullYear(), pview = '';
      function inPv(k, v) { return !v || slotType(k) === v; }
      /* 날짜를 누르면 이 창을 닫고(뒤로가기 히스토리 정리) 그 날 출석체크로 */
      function pjump(s) { return function () { o.close(); jumpDay(s, id); }; }
      function paint() {
        bx.textContent = '';
        /* 머리: 이름 · 부서 · 담당 · 연락처 */
        var hd = el('div', 'display:flex;align-items:center;gap:8px;');
        hd.appendChild(C.nameEl(t.name, '', 'flex:1;min-width:0;font-size:18px;font-weight:800;color:#1e293b;', 'b'));
        var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { o.close(); };
        hd.appendChild(cl); bx.appendChild(hd);
        var sub = el('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;color:#64748b;margin:3px 0 8px;');
        sub.appendChild(el('span', '', NAMES[t.dept] || '미지정', 'ch-dep-badge ' + (t.dept === 'elem' ? 'elem' : 'kinder')));
        var subLab = labelOf(t, id);
        if (subLab) sub.appendChild(el('span', '', subLab, 'ch-tchr-gr'));
        if (t.phone) sub.appendChild(telLinks(t.phone));
        bx.appendChild(sub);
        /* 보기 전환: 전체 / 수요교제 / 주일교제(오후) / 주일학교(오전) */
        var vbox = el('div', '', undefined, 'ch-tchr-pvseg');
        [['', '전체'], ['wed', '수요교제'], ['sun_pm', '주일교제'], ['sun', '주일학교']].forEach(function (v) {
          var b = el('button', '', v[1], 'ch-btn sm' + (pview === v[0] ? ' primary' : '')); b.type = 'button';
          b.onclick = function () { pview = v[0]; paint(); }; vbox.appendChild(b);
        });
        bx.appendChild(vbox);
        /* 연간 요약: 지금 보고 있는 해 · 선택한 보기 기준 (미진행 날 제외) */
        var ys = String(cy);
        var offs = Object.keys(off).filter(function (d) { return slotDate(d).slice(0, 4) === ys && inPv(d, pview); }).sort();
        var recs = recDates().filter(function (d) { return slotDate(d).slice(0, 4) === ys && !isOff(d) && inPv(d, pview); });
        var p = 0, l = 0, a = 0, notes = [];
        recs.forEach(function (d) {
          var s = statAt(d, id);
          if (s === 'p') p++;
          else if (s === 'l') { l++; notes.push({ d: d, t: '⏰ 지각' + (reasonAt(d, id) ? ' · ' + reasonAt(d, id) : '') }); }
          else if (s === 'a') { a++; notes.push({ d: d, t: '❌ 결석' + (reasonAt(d, id) ? ' · ' + reasonAt(d, id) : '') }); }
        });
        offs.forEach(function (d) { notes.push({ d: d, t: '🚫 미진행' + (offWhy(d) ? ' · ' + offWhy(d) : '') }); });
        var att = p + l, target = recs.length;
        var sum = el('div', 'background:var(--d-tint,#f8fbff);border:1px solid var(--d-edge,#bfdbfe);border-left:4px solid var(--d-line,#3b82f6);border-radius:10px;padding:8px 10px;margin-bottom:8px;');
        sum.appendChild(el('div', 'font-size:19px;font-weight:800;color:var(--d-ink2,#1d4ed8);', cy + '년 출석 ' + att + '/' + target + '회' + (target ? ' (' + Math.round(att / target * 100) + '%)' : '') + (pview === 'wed' ? ' (수요교제만)' : pview === 'sun_pm' ? ' (주일교제만)' : pview === 'sun' ? ' (주일학교만)' : '')));
        sum.appendChild(el('div', 'font-size:12.5px;color:#475569;margin-top:2px;', '참석 ' + p + ' · 지각 ' + l + ' · 결석 ' + a + (offs.length ? ' · 미진행 ' + offs.length + '회 제외' : '')));
        bx.appendChild(sum);
        /* 연도 선택: ◀ 2026년 ▶ 아래 1~12월 카드 그리드 */
        var nav = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin:2px 0 7px;');
        var pv = el('button', '', '◀', 'ch-btn sm'), nx = el('button', '', '▶', 'ch-btn sm');
        pv.type = nx.type = 'button';
        pv.title = '이전 해'; nx.title = '다음 해';
        pv.onclick = function () { cy--; paint(); };
        nx.onclick = function () { cy++; paint(); };
        nav.appendChild(pv);
        nav.appendChild(el('b', 'font-size:15px;', cy + '년'));
        nav.appendChild(nx);
        bx.appendChild(nav);
        /* 1~12월 연간 요약 그리드 (2열) — 각 월 카드에는 그 달의 모임 키(수요교제·주일학교 오전·주일교제 오후)만 */
        var yg = el('div', '', undefined, 'ch-tchr-ycal');
        var today = fmt(new Date());
        for (var mo = 0; mo < 12; mo++) {
          var mc = el('div', '', undefined, 'ch-tchr-mo');
          var mh = el('div', '', undefined, 'ch-tchr-mo-h');
          mh.appendChild(el('span', '', (mo + 1) + '월'));
          mc.appendChild(mh);
          var row = el('div', '', undefined, 'ch-tchr-days');
          var lastD = new Date(cy, mo + 1, 0).getDate();
          for (var d = 1; d <= lastD; d++) {
            var dt = new Date(cy, mo, d), dow = dt.getDay();
            var k0 = fmt(dt), keys0 = [];
            if (dow === 3) { if (!pview || pview === 'wed') keys0 = [k0]; }
            else if (dow === 0) {
              if (!pview || pview === 'sun') keys0.push(k0);             /* 주일학교 (오전) */
              if (!pview || pview === 'sun_pm') keys0.push(k0 + '_pm'); /* 주일교제 (오후) */
            }
            keys0.forEach(function (k) {
              var ty = slotType(k), isToday = slotDate(k) === today;
              var offD = isOff(k), st2 = offD ? '' : statAt(k, id);
              var cls = 'ch-tchr-dcell', mark = '', tip = slotDate(k) + ' (' + DOW[dow] + ') ' + slotName(k);
              if (offD) { cls += ' off'; mark = '🚫'; tip += ' 교사모임 미진행' + (offWhy(k) ? ' · ' + offWhy(k) : '') + ' (집계 제외)'; }
              else if (st2 === 'p') { cls += ' p'; mark = '✅'; tip += ' 참석'; }
              else if (st2 === 'l') { cls += ' l'; mark = '⏰'; tip += ' 지각' + (reasonAt(k, id) ? ' · ' + reasonAt(k, id) : ''); }
              else if (st2 === 'a') { cls += ' a'; mark = '❌'; tip += ' 결석' + (reasonAt(k, id) ? ' · ' + reasonAt(k, id) : ''); }
              else { tip += ' 미체크'; }
              if (isToday) cls += ' today';
              /* 수정 권한이 있으면 날짜 칸을 누름→그 날 출석체크 (hover·title 로 알린다) */
              var canJ = attPermTid(id) && !!typeOf(slotDate(k));
              if (canJ) { cls += ' jump'; tip += ' — 누르면 이 날 ' + slotName(k) + ' 출석체크로 이동'; }
              var cell = el('div', '', undefined, cls);
              cell.setAttribute('data-key', k);
              cell.title = tip;
              if (canJ) cell.onclick = pjump(k);
              var dd = el('div', '', undefined, 'dc-date');
              dd.appendChild(document.createTextNode(String(d)));
              if (!pview) dd.appendChild(el('span', '', DOW[dow], 'dc-dow ' + (dow === 0 ? 'sun' : 'wed')));
              cell.appendChild(dd);
              if (ty === 'sun' || ty === 'sun_pm') cell.appendChild(el('div', '', ty === 'sun' ? '오전' : '오후', 'dc-sub ' + (ty === 'sun' ? 'am' : 'pm')));
              cell.appendChild(el('div', '', mark, 'dc-mark'));
              row.appendChild(cell);
            });
          }
          mc.appendChild(row);
          yg.appendChild(mc);
        }
        bx.appendChild(yg);
        bx.appendChild(el('div', 'font-size:11px;color:#94a3b8;margin-top:6px;line-height:1.5;', '✅ 참석 · ⏰ 지각 · ❌ 결석 · 🚫 미진행(집계 제외) · 빈칸 미체크 · 파란 테두리 오늘 · 오전=주일학교 · 오후=주일교제' + (pview === 'wed' ? ' — 수요교제(수요일)만' : pview === 'sun_pm' ? ' — 주일교제(주일 오후)만' : pview === 'sun' ? ' — 주일학교(주일 오전)만' : ' — 수요교제·주일학교·주일교제') + (canEdit ? ' · 날짜를 누르면 그 날 출석체크로 이동' : '')));
        if (notes.length) {
          notes.sort(function (x, y) { return x.d < y.d ? 1 : -1; });
          var nb = el('div', 'margin-top:8px;font-size:12.5px;line-height:1.6;color:#334155;');
          nb.appendChild(el('div', 'font-weight:700;color:#475569;font-size:12px;margin-bottom:2px;', '지각 · 결석 · 미진행 (' + cy + '년)'));
          notes.forEach(function (n) {
            var canJ2 = attPermTid(id) && !!slotType(n.d);
            var line = el('div', 'display:flex;flex-wrap:wrap;gap:2px 6px;align-items:baseline;');
            var sn2 = slotName(n.d), sd3 = slotDate(n.d);
            var nd = el('span', 'flex:0 0 auto;font-weight:700;', short(sd3) + '(' + DOW[parse(sd3).getDay()] + ')' + (sn2 ? ' ' + sn2 : ''));
            if (canJ2) { nd.className = 'ch-tchr-dlink'; nd.title = '누르면 ' + nice(sd3) + (sn2 ? ' ' + sn2 : '') + ' 교사 출석체크로 이동'; nd.onclick = pjump(n.d); }
            line.appendChild(nd);
            line.appendChild(el('span', 'flex:1 1 auto;min-width:0;', n.t));
            nb.appendChild(line);
          });
          bx.appendChild(nb);
        } else {
          bx.appendChild(el('div', 'margin-top:8px;font-size:12.5px;color:#94a3b8;', '지각 · 결석 · 미진행 (' + cy + '년): 기록된 사유가 없습니다.'));
        }
        bx.appendChild(el('div', 'margin-top:10px;font-size:11.5px;color:#94a3b8;', '출석률 = (참석+지각) ÷ 대상 모임 · 미진행 날은 분모에서도 빠집니다'));
      }
      paint();
    }

    /* 이 교사 카드가 지금 로그인한 본인인지 (교사 id 연결 또는 이름이 같을 때) */
    function isMe(id, t) {
      if (!user || !t) return false;
      if (user.tid && String(user.tid) === String(id)) return true;
      return !!(C.normName && user.name && t.name && C.normName(user.name) === C.normName(t.name));
    }

    function drawRoster() {
      var ids = sortedIds();
      var allIds = Object.keys(teachers).filter(function (k) { return teachers[k] && teachers[k].name && !C.deletedOn(teachers[k], fmt(new Date())); });
      var kc = allIds.filter(function (k) { return teachers[k].dept === 'kinder'; }).length, ec = allIds.length - kc;
      if (canManage) {
        var ab = el('button', '', '+ 교사 추가', 'ch-btn primary'); ab.type = 'button'; ab.style.marginBottom = '8px';
        ab.onclick = function () { form(null, { dept: fDept || 'kinder' }); };
        main.appendChild(C.adminMark(ab));
      }
      main.appendChild(el('div', 'font-size:13px;color:#475569;font-weight:700;margin-bottom:6px;', '교사 현황 · 전체 ' + allIds.length + '명 (유치부 ' + kc + ' · 초등부 ' + ec + ')' + (fDept ? ' · ' + NAMES[fDept] + '만 보기' : '')));
      var fb = el('div'); main.appendChild(fb);
      if (!ids.length) main.appendChild(el('div', 'color:#94a3b8;padding:10px;', '등록된 교사가 없습니다.'));
      var depts = fDept ? [fDept] : ['kinder', 'elem'];
      depts.forEach(function (dk) {
        var gids = ids.filter(function (id) { return teachers[id].dept === dk; });
        if (!gids.length) return;
        main.appendChild(el('div', '', '🏫 ' + NAMES[dk] + ' (' + gids.length + '명)', 'ch-dep-head ' + dk));
        var grid = el('div', '', undefined, 'ch-tchr-grid');
        gids.forEach(function (id) {
          var t = teachers[id], card = el('div', C.deletedPast(t, ctxDate()) ? 'opacity:.55;filter:grayscale(1);' : '', undefined, 'ch-item ch-tchr-item');
          /* 첫 줄: 이름 + 작은 '선생님' + 부서 배지 + 담당(반/직책) … 오른쪽 끝에 수정·삭제 */
          var head = el('div', '', undefined, 'ch-tchr-head');
          var meta = el('div', '', undefined, 'ch-tchr-meta');
          meta.appendChild(C.nameEl(t.name, 'ch-tchr-nm'));
          meta.appendChild(el('span', '', NAMES[t.dept] || '미지정', 'ch-dep-badge ' + (t.dept === 'elem' ? 'elem' : 'kinder')));
          /* 담당 반: 부서 배지(유치부/초등부)가 바로 앞에 있으니 반 이름은 학년만 ('유치부 3세반' → '3세반') */
          var clsNames = classNamesOf(t, id);
          if (clsNames.length) {
            var roleLab = roleLabelOf(t);
            var grTxt = clsNames.join('·') + (roleLab && clsNames.indexOf(roleLab) < 0 ? '(' + roleLab + ')' : '');
            meta.appendChild(el('span', '', grTxt, 'ch-tchr-gr'));
          }
          else if (t.grade) meta.appendChild(el('span', '', t.grade, 'ch-tchr-gr'));
          /* 고유번호(tk1·te3)는 화면에 쓰지 않는다 — 내부 데이터 키·연결 관리용 */
          head.appendChild(meta);
          if (canManage) {
            var act = el('div', '', undefined, 'ch-tchr-acts');
            var eb = el('button', '', '수정', 'ch-btn sm'); eb.type = 'button'; eb.onclick = function () { form(id, t); };
            var db = el('button', '', '삭제', 'ch-btn sm danger'); db.type = 'button';
            db.onclick = function () { deleteTeacher(id, t); };
            act.appendChild(C.adminMark(eb)); act.appendChild(C.adminMark(db)); head.appendChild(act);
          } else if (user && isMe(id, t)) {
            /* 일반 교사: 자기 카드에만 인적사항 수정 버튼 (다른 교사·추가·삭제는 관리자만) */
            var actS = el('div', '', undefined, 'ch-tchr-acts ch-tchr-self');
            var ebS = el('button', '', '✏️ 수정', 'ch-btn sm'); ebS.type = 'button'; ebS.id = 'chTchrSelfEdit';
            ebS.title = '내 인적사항 수정 (연락처·특이사항) — 이름·부서·담당 반은 관리자만';
            ebS.onclick = function () { selfForm(id, t); };
            actS.appendChild(ebS); head.appendChild(actS);
          }
          card.appendChild(head);
          /* 둘째 줄: 연락처·메모가 있을 때만 */
          if (t.phone || t.note) {
            var sub = el('div', '', undefined, 'ch-tchr-sub');
            if (t.phone) { var pl = el('span', '', undefined, 'ph'); pl.appendChild(document.createTextNode('📞 ')); pl.appendChild(telLinks(t.phone)); sub.appendChild(pl); }
            if (t.note) sub.appendChild(el('div', '', t.note, 'nt'));
            card.appendChild(sub);
          }
          grid.appendChild(card);
        });
        main.appendChild(grid);
      });

      /* 일반 교사 본인 카드: 인적사항(연락처·특이사항)만 고친다 — 이름·부서·담당 반은 잠금 */
      function selfForm(id, rec) {
        fb.textContent = '';
        var box = el('div', '', undefined, 'ch-form ch-self-form');
        box.appendChild(el('div', 'font-weight:700;margin-bottom:4px;', '✏️ 내 인적사항 수정'));
        box.appendChild(el('div', 'font-size:12px;color:#64748b;line-height:1.45;margin-bottom:6px;', '이름·부서·직책·담당 반은 관리자만 바꿀 수 있습니다. 연락처와 특이사항을 고쳐 주세요.'));
        var info = el('div', 'font-size:13.5px;color:#334155;margin-bottom:6px;');
        info.appendChild(C.nameEl(rec.name, 'ch-tchr-nm'));
        var infoLab = labelOf(rec, id);
        info.appendChild(document.createTextNode(' · ' + (NAMES[rec.dept] || '미지정') + (infoLab ? ' · ' + infoLab : '')));
        box.appendChild(info);
        box.appendChild(el('label', '', '연락처', 'ch-flabel'));
        var ph = el('input', '', undefined, 'ch-input'); ph.type = 'tel'; ph.value = rec.phone || ''; ph.placeholder = '예: 010-1234-5678';
        box.appendChild(ph);
        box.appendChild(el('label', '', '특이사항 (선택)', 'ch-flabel'));
        var nt = el('input', '', undefined, 'ch-input'); nt.value = rec.note || ''; nt.placeholder = '예: 주일 오후에는 참석이 어렵습니다';
        box.appendChild(nt);
        var act = el('div', 'margin-top:10px;', undefined, 'ch-actions');
        var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button'; sv.id = 'chTchrSelfSave';
        var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button'; cn.onclick = C.guardClose(box, function () { fb.textContent = ''; }).close;
        sv.onclick = function () {
          if (!isMe(id, rec)) { C.alert('내 인적사항만 수정할 수 있습니다.'); return; }
          var next = {}; Object.keys(teachers).forEach(function (k) { next[k] = teachers[k]; });
          next[id] = Object.assign({}, rec, { phone: ph.value.trim(), note: nt.value.trim(), updatedBy: (user && user.name) || '', updatedAt: Date.now() });
          sv.disabled = true;
          persist(next, function () { fb.textContent = ''; load(); }, function () { sv.disabled = false; });
        };
        act.appendChild(sv); act.appendChild(cn); box.appendChild(act); fb.appendChild(box);
        try { box.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }

      function form(id, rec) {
        fb.textContent = '';
        var box = el('div', '', undefined, 'ch-form'), fv = {};
        box.appendChild(el('div', 'font-weight:700;margin-bottom:6px;', id ? '교사 수정' : '교사 추가'));
        box.appendChild(el('label', '', '부서', 'ch-flabel'));
        var sel = el('select', '', undefined, 'ch-input');
        [['kinder', '유치부'], ['elem', '초등부']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; sel.appendChild(op); });
        sel.value = rec.dept === 'elem' ? 'elem' : 'kinder'; fv.dept = sel; box.appendChild(sel);
        /* 담당 반(복수) — 반을 고르면 권한(달란트 지급 포함)이 그 반 학생에게 자동으로 붙는다.
           반마다 정교사/부교사/보조교사를 고를 수 있고, 옛 grade 글자의 (정)/(부) 표기가 초기값이 된다 */
        var cList = C.cls ? C.cls.list(classes, rec.dept === 'elem' ? 'elem' : 'kinder') : [];
        var cChecks = [];
        if (cList.length) {
          box.appendChild(el('label', '', '담당 반 (여러 개 선택 가능) · 반마다 정/부 선택', 'ch-flabel'));
          var cw = el('div', 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;');
          var curCids = id ? C.cls.teacherClassIds(classes, rec, id) : [];
          cList.forEach(function (c) {
            var wrap = el('div', 'display:flex;align-items:center;gap:4px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px;padding:4px 6px;');
            var lab = el('label', 'display:flex;align-items:center;gap:4px;cursor:pointer;');
            var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = curCids.indexOf(c.cid) >= 0;
            cb.style.cssText = 'width:15px;height:15px;margin:0;';
            lab.appendChild(cb); lab.appendChild(el('span', '', C.cls.shortName(c)));
            var rsel = el('select', 'width:92px;height:30px;margin:0;padding:0 2px;font-size:12px;flex:0 0 auto;', undefined, 'ch-input ch-cls-role-sel');
            [['', '미지정'], ['정', '정교사'], ['부', '부교사'], ['보조', '보조교사']].forEach(function (o) {
              var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; rsel.appendChild(op);
            });
            rsel.value = C.cls.classRoleOf(classes, rec, c.cid);
            rsel.disabled = !cb.checked;
            rsel.title = C.cls.shortName(c) + '에서 이 교사의 역할';
            cb.onchange = function () { rsel.disabled = !cb.checked; };
            wrap.appendChild(lab); wrap.appendChild(rsel);
            cw.appendChild(wrap); cChecks.push({ cid: c.cid, cb: cb, rsel: rsel });
          });
          box.appendChild(cw);
        }
        [['grade', '직책·기타 (예: 주임, 교무)'], ['name', '이름'], ['phone', '연락처'], ['note', '메모 (선택)']].forEach(function (c) {
          box.appendChild(el('label', '', c[1], 'ch-flabel'));
          var i = el('input', '', undefined, 'ch-input'); i.type = c[0] === 'phone' ? 'tel' : 'text'; i.value = rec[c[0]] || '';
          fv[c[0]] = i; box.appendChild(i);
        });
        var act = el('div', 'margin-top:10px;', undefined, 'ch-actions');
        var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
        var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button'; cn.onclick = C.guardClose(box, function () { fb.textContent = ''; }).close;
        sv.onclick = function () {
          if (!canManage) { C.alert('교사 명단은 관리자만 수정할 수 있습니다.'); return; }
          var out = { dept: fv.dept.value === 'elem' ? 'elem' : 'kinder', grade: fv.grade.value.trim(), name: fv.name.value.trim(), phone: fv.phone.value.trim(), note: fv.note.value.trim(), updatedBy: user.name, updatedAt: Date.now() };
          if (!out.name) { C.alert('이름을 입력하세요.'); return; }
          if (cChecks.length) {
            out.cids = cChecks.filter(function (x) { return x.cb.checked; }).map(function (x) { return x.cid; });
            out.cidsSet = true;   /* 담당 반을 직접 골랐으니 예전 grade 글자로 반이 되살아나지 않는다 */
            /* 반별 정/부 선택값 — 체크한 반만 저장한다('' = 미지정으로 정함, 옛 표기가 되살아나지 않게) */
            out.classRoles = {};
            cChecks.forEach(function (x) { if (x.cb.checked) out.classRoles[x.cid] = x.rsel.value; });
          } else if (id) {
            /* 반 목록을 못 불러온 경우: 기존 담당 반과 정/부 선택값을 그대로 둔다 */
            out.cids = Array.isArray(rec.cids) ? rec.cids.slice() : null;
            out.cidsSet = rec.cidsSet === true || Array.isArray(rec.cids);
            out.classRoles = C.cls ? C.cls.normClassRoles(rec.classRoles) : (rec.classRoles || {});
          }
          var next = {}; Object.keys(teachers).forEach(function (k) { next[k] = teachers[k]; });
          var nid = id || ('t' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
          next[nid] = out;
          sv.disabled = true;
          persist(next, function () {
            /* 반의 담당 교사 목록(teacherTids)도 같이 맞춘다 — 체크를 뺀 교사가 반에 남지 않게 */
            (C.syncClassTeachers ? C.syncClassTeachers([nid]) : Promise.resolve([])).then(function () { draw(); }, function () { draw(); });
          }, function () { sv.disabled = false; });
        };
        act.appendChild(C.adminMark(sv)); act.appendChild(cn); box.appendChild(act); fb.appendChild(box);
        box.scrollIntoView({ block: 'nearest' });
      }
    }

    /* ======================= 교제록 (church_teacher_fellowship) =======================
       유치부/초등부 교제 기록. 목록 카드는 기본 접힘 → 누르면 펼침(참석 교사·본문·수정/삭제).
       작성·수정은 teacher 수정 권한, 수정·삭제는 관리자 또는 본인 작성 글만. */
    function fellowCanWrite() { return !!(user && C.featEdit && C.featEdit(user, 'teacher')); }
    function fellowIsAdmin() { return !!(user && C.cls && C.cls.canAdmin(user)); }
    function fellowCanEditEntry(e) {
      if (!e || !fellowCanWrite()) return false;
      if (fellowIsAdmin()) return true;
      return !!(e.authorKey && user && user.key && String(e.authorKey) === String(user.key));
    }
    function fellowDay(s) {
      var v = String(s || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
      return v + '(' + DOW[parse(v).getDay()] + ')';
    }
    function fellowTs(ms) {
      if (!ms) return '';
      var d = new Date(ms); if (isNaN(d.getTime())) return '';
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    function fellowMeetType(e) {
      if (e && (e.meetingType === 'wed' || e.meetingType === 'sun')) return e.meetingType;
      return e && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? typeOf(e.date) : '';
    }
    function fellowMeetLabel(e) {
      var mt = fellowMeetType(e);
      return mt === 'wed' ? '수요 교사모임' : mt === 'sun' ? '주일 교사모임' : '';
    }
    /* 제목은 선택 입력 — 비어 있으면 모임 종류로 대신 표시한다 */
    function fellowTitle(e) {
      var t = String((e && e.title) || '').trim();
      if (t) return t;
      var ml = fellowMeetLabel(e);
      return ml ? ml + ' 교제록' : '교제록';
    }
    /* 1226-22: 교제록 체크리스트 — TOGETHER(동행부) 일정카드처럼 카드 안에서 바로 체크·추가·수정한다.
       이미 등록된 데이터 호환: 배열([{t,d}] / {text,done}) · 문자열 배열 · 줄바꿈 문자열을 모두 [{ t, d }]로 읽는다.
       저장은 교제록의 checklist 필드만 최소 쓰기(PUT)로 바꾸고 다른 필드는 건드리지 않는다. */
    function fellowChkList(e) {
      var raw = e && e.checklist, out = [];
      function push(t, d) {
        t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
        if (t) out.push({ t: t, d: !!d });
      }
      if (typeof raw === 'string') {
        raw.split(/\r?\n/).forEach(function (line) {
          var s = String(line).trim(); if (!s) return;
          var on = /^(?:☑|✅|✔|\[x\]|\[X\])\s*/.exec(s);
          if (on) { push(s.slice(on[0].length), true); return; }
          push(s.replace(/^(?:☐|□|\[\s?\])\s*/, ''), false);
        });
      } else if (Array.isArray(raw)) {
        raw.forEach(function (x) {
          if (x == null) return;
          if (typeof x === 'string') { push(x, false); return; }
          if (typeof x === 'object') push(x.t != null ? x.t : x.text, x.d != null ? x.d : x.done);
        });
      } else if (raw && typeof raw === 'object') {
        Object.keys(raw).forEach(function (k) {
          var x = raw[k];
          if (x && typeof x === 'object') push(x.t != null ? x.t : x.text, x.d != null ? x.d : x.done);
          else if (typeof x === 'string') push(x, false);
        });
      }
      return out;
    }
    function fellowSaveChk(id, arr) {
      return req(FP + '/' + id + '/checklist', 'PUT', arr).then(function () {
        if (fellow[id]) fellow[id].checklist = arr;
        C.cacheSet(FP, fellow);
      });
    }
    /* 오늘 기준 D-day 배지: 앞이면 D-n(초록) · 오늘이면 D-day(파랑) · 지났으면 D+n(회색으로 차분하게) */
    function fellowDday(date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
      var dd = Math.round((parse(date) - parse(fmt(new Date()))) / 86400000);
      if (dd === 0) return { text: 'D-day', cls: 'today' };
      if (dd > 0) return { text: 'D-' + dd, cls: 'up' };
      return { text: 'D+' + (-dd), cls: 'past' };
    }
    function fellowPool(dept) {
      return Object.keys(teachers).filter(function (id) {
        var t = teachers[id]; return t && t.name && t.dept === dept && !C.deletedOn(t, fmt(new Date()));
      }).sort(function (a, b) {
        var x = teachers[a], y = teachers[b];
        return labelOf(x, a).localeCompare(labelOf(y, b), 'ko', { numeric: true }) || String(x.name).localeCompare(String(y.name), 'ko');
      });
    }
    function fellowFiltered(dept) {
      var q = String(fq[dept] || '').trim().toLowerCase();
      return Object.keys(fellow).filter(function (id) { var e = fellow[id]; return e && (e.dept === 'elem' ? 'elem' : 'kinder') === dept && (!fMeet || fellowMeetType(e) === fMeet); })
        .map(function (id) { var o = { id: id }; Object.keys(fellow[id] || {}).forEach(function (k) { o[k] = fellow[id][k]; }); return o; })
        .filter(function (e) {
          if (!q) return true;
          var names = (Array.isArray(e.attendees) ? e.attendees : []).map(function (tid) { return teachers[tid] && teachers[tid].name ? teachers[tid].name : ''; });
          var hay = [e.title, e.content, names.join(' '), e.author, fellowMeetLabel(e), fellowChkList(e).map(function (x) { return x.t; }).join(' ')].join(' ').toLowerCase();
          return hay.indexOf(q) >= 0;
        })
        .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || ((b.createdAt || 0) - (a.createdAt || 0)); });
    }
    var fellowListBox = null;
    function toggleFellowCard(card, id, sum) {
      var open = !card.classList.contains('open');
      if (open) fellowOpen[id] = true; else delete fellowOpen[id];
      var det = card.querySelector('.ch-tf-detail');
      if (det) det.hidden = !open;
      card.classList.toggle('open', open); card.classList.toggle('collapsed', !open);
      if (sum) sum.setAttribute('aria-expanded', open ? 'true' : 'false');
      var ch = card.querySelector('.ch-tf-chev'); if (ch) ch.textContent = open ? '▴' : '▾';
    }
    /* 1226-22: 카드 안 체크리스트 박스 — 접힌 상태에서도 바로 체크(체크박스)·추가(＋)·수정(✎/길게 누르기)·삭제(✕).
       권한이 없으면 읽기 전용(체크박스 잠김)이고, 항목도 없고 권한도 없으면 박스를 그리지 않는다. */
    function fellowChkBox(e, canChk) {
      var box = el('div', '', undefined, 'ch-tf-chk');
      /* 체크리스트 영역 안의 입력·버튼·체크박스는 카드 접힘/펼침으로 번지지 않게 이벤트 전파를 막는다 */
      ['click', 'pointerdown', 'mousedown', 'touchstart', 'keydown', 'keypress', 'keyup'].forEach(function (evn) {
        box.addEventListener(evn, function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); });
      });
      function curList() { return fellowChkList(fellow[e.id] || e); }
      function saveFail(er) { C.alert('저장 실패: ' + er.message).then(function () { paint(); }); }

      function editRow(i) {
        if (!canChk) return;
        var row = box.querySelector('.ch-tf-chk-row[data-idx="' + i + '"]');
        if (!row || row.querySelector('.ch-tf-chk-inp')) return;   /* 이미 수정 중이면 그대로 둔다 */
        var cur = curList(); if (!cur[i]) return;
        row.textContent = '';
        row.classList.add('editing');
        var inp = el('input', '', undefined, 'ch-tf-chk-inp'); inp.type = 'text';
        inp.value = cur[i].t; inp.setAttribute('aria-label', '체크 항목 수정');
        var okB = el('button', '', '✓', 'ch-tf-chk-edit'); okB.type = 'button'; okB.title = '저장'; okB.setAttribute('aria-label', '체크 항목 저장');
        var noB = el('button', '', '✕', 'ch-tf-chk-del'); noB.type = 'button'; noB.title = '취소'; noB.setAttribute('aria-label', '체크 항목 수정 취소');
        var done = false;
        function commit() {
          if (done) return; done = true;
          var v = String(inp.value || '').replace(/\s+/g, ' ').trim();
          var arr = curList();
          if (!arr[i] || !v || v === arr[i].t) { paint(); return; }
          arr[i].t = v;
          fellowSaveChk(e.id, arr).then(function () { paint(); }, saveFail);
        }
        inp.onkeydown = function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); done = true; paint(); }
        };
        inp.onblur = function () { commit(); };
        okB.onclick = function (ev) { ev.stopPropagation(); commit(); };
        noB.onclick = function (ev) { ev.stopPropagation(); done = true; paint(); };
        row.appendChild(inp); row.appendChild(okB); row.appendChild(noB);
        try { inp.focus(); } catch (er) {}
      }

      function paint(focusAdd) {
        var arr = curList();
        var done = arr.filter(function (x) { return x.d; }).length;
        box.textContent = '';
        var head = el('div', '', undefined, 'ch-tf-chk-head');
        head.appendChild(el('span', '', '✅ 준비 체크리스트'));
        if (arr.length) head.appendChild(el('span', '', done + '/' + arr.length, 'ch-tf-chk-count'));
        box.appendChild(head);
        if (arr.length) {
          var bar = el('div', '', undefined, 'ch-tf-chk-bar');
          bar.appendChild(el('div', '', undefined, 'ch-tf-chk-fill')).style.width = Math.round(done / arr.length * 100) + '%';
          box.appendChild(bar);
        }
        arr.forEach(function (x, i) {
          var row = el('div', '', undefined, 'ch-tf-chk-row' + (x.d ? ' done' : ''));
          row.setAttribute('data-idx', i);
          var lab = el('label', '', undefined, 'ch-tf-chk-lab');
          var cb = el('input', '', undefined, 'ch-tf-chk-box'); cb.type = 'checkbox'; cb.checked = !!x.d; cb.disabled = !canChk;
          cb.setAttribute('data-idx', i);
          cb.onchange = function (ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            if (!canChk) return;
            var cur = curList(); if (!cur[i]) return;
            cur[i].d = !!cb.checked;
            fellowSaveChk(e.id, cur).then(function () { paint(); }, saveFail);
          };
          lab.appendChild(cb);
          lab.appendChild(el('span', '', x.t, 'ch-tf-chk-text'));
          row.appendChild(lab);
          if (canChk) {
            var eb = el('button', '', '✎', 'ch-tf-chk-edit'); eb.type = 'button'; eb.title = '항목 수정'; eb.setAttribute('aria-label', '체크 항목 수정');
            eb.onclick = function (ev) { ev.stopPropagation(); editRow(i); };
            var db = el('button', '', '✕', 'ch-tf-chk-del'); db.type = 'button'; db.title = '항목 삭제'; db.setAttribute('aria-label', '체크 항목 삭제');
            db.onclick = function (ev) {
              ev.stopPropagation();
              var cur = curList(); cur.splice(i, 1);
              fellowSaveChk(e.id, cur).then(function () { paint(); }, saveFail);
            };
            row.appendChild(eb); row.appendChild(db);
            /* 길게 누르면(약 0.5초) 그 항목을 인라인으로 수정 — 짧은 탭은 체크 토글로 남는다 */
            var lpTimer = null, lpFired = false;
            row.addEventListener('pointerdown', function (ev) {
              if (ev && ev.pointerType === 'mouse' && ev.button !== 0) return;
              lpFired = false;
              lpTimer = setTimeout(function () { lpTimer = null; lpFired = true; editRow(i); }, 520);
            });
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (evn) {
              row.addEventListener(evn, function () { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } });
            });
            row.addEventListener('click', function (ev) {
              if (lpFired) { lpFired = false; if (ev.preventDefault) ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); }
            }, true);
          }
          box.appendChild(row);
        });
        if (!arr.length && !canChk) return;
        if (canChk) {
          var add = el('div', '', undefined, 'ch-tf-chk-add');
          var ai = el('input', '', undefined, 'ch-tf-chk-addinp'); ai.type = 'text';
          ai.placeholder = '+ 항목 추가 (Enter)'; ai.setAttribute('aria-label', '체크 항목 추가');
          function addNow() {
            var texts = String(ai.value || '').split(',').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
            if (!texts.length) return;
            var cur = curList();
            texts.forEach(function (t) { cur.push({ t: t, d: false }); });
            ai.value = '';
            fellowSaveChk(e.id, cur).then(function () { paint(true); }, saveFail);
          }
          ai.onkeydown = function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); addNow(); } };
          var ab = el('button', '', '＋', 'ch-tf-chk-addbtn'); ab.type = 'button'; ab.title = '항목 추가'; ab.setAttribute('aria-label', '체크 항목 추가');
          ab.onclick = function (ev) { ev.stopPropagation(); addNow(); };
          add.appendChild(ai); add.appendChild(ab); box.appendChild(add);
        }
        if (focusAdd) { var fi = box.querySelector('.ch-tf-chk-addinp'); if (fi) { try { fi.focus(); } catch (er) {} } }
      }
      paint();
      return box;
    }
    function fellowCard(e) {
      var open = !!fellowOpen[e.id];
      var dk = e.dept === 'elem' ? 'elem' : 'kinder';
      var card = el('div', '', undefined, 'ch-tf-card dept-' + dk + ' ' + (open ? 'open' : 'collapsed'));
      card.setAttribute('data-fid', e.id);
      var atts = []; (Array.isArray(e.attendees) ? e.attendees : []).forEach(function (tid) { if (tid && atts.indexOf(tid) < 0) atts.push(tid); }); /* 참석자 중복 표시 방지 */
      var canChk = fellowCanEditEntry(e);
      /* 요약(카드 머리) — 여기를 누르면 접힘/펼침. 안의 체크리스트는 버블링을 막아 따로 동작한다 */
      var sum = el('div', '', undefined, 'ch-tf-sum');
      sum.setAttribute('role', 'button'); sum.setAttribute('tabindex', '0');
      sum.setAttribute('aria-expanded', open ? 'true' : 'false');
      sum.onclick = function () { toggleFellowCard(card, e.id, sum); };
      sum.onkeydown = function (ev) {
        if (ev.target !== sum) return;
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggleFellowCard(card, e.id, sum); }
      };
      var sm = el('span', '', undefined, 'ch-tf-sum-main');
      /* 1줄 메타: ● 부서 배지 + 모임 배지 + D-day + 📅 날짜(요일) */
      var top = el('span', '', undefined, 'ch-tf-sum-top');
      top.appendChild(el('span', '', '● ' + NAMES[dk], 'ch-dep-badge ch-tf-dept-badge ' + dk));
      var mt = fellowMeetType(e);
      if (mt) top.appendChild(el('span', '', fellowMeetLabel(e), 'ch-tf-meet-badge ' + mt));
      var dd = fellowDday(e.date);
      if (dd) top.appendChild(el('span', '', dd.text, 'ch-tf-dday ' + dd.cls));
      top.appendChild(el('span', '', '📅 ' + fellowDay(e.date), 'ch-tf-date'));
      sm.appendChild(top);
      /* 2줄: 굵은 제목, 3줄: 참석 인원 · 작성자 */
      sm.appendChild(el('span', '', fellowTitle(e), 'ch-tf-title'));
      var line = el('span', '', undefined, 'ch-tf-subline');
      line.appendChild(el('span', '', '👤 ' + atts.length + '명', 'ch-tf-cnt'));
      if (e.author) line.appendChild(el('span', '', '· ' + e.author, 'ch-tf-author'));
      sm.appendChild(line);
      /* 접혀 있을 때도 바로 보이는 체크리스트 박스 — 카드 안에서 바로 체크·추가·수정 */
      if (canChk || fellowChkList(e).length) sm.appendChild(fellowChkBox(e, canChk));
      sum.appendChild(sm);
      sum.appendChild(el('span', '', open ? '▴' : '▾', 'ch-tf-chev'));
      card.appendChild(sum);

      /* 펼쳤을 때만 보이는 상세: 참석 교사 · 본문 · 수정/삭제 */
      var det = el('div', '', undefined, 'ch-tf-detail'); det.hidden = !open;
      var ab = el('div', '', undefined, 'ch-tf-atts');
      if (atts.length) {
        ab.appendChild(el('span', 'font-size:12px;color:#64748b;font-weight:700;flex:0 0 auto;', '참석 ' + atts.length + '명'));
        atts.forEach(function (tid) {
          var t = teachers[tid];
          ab.appendChild(el('span', '', '👤 ' + (t && t.name ? t.name : tid), 'ch-tf-atchip'));
        });
      } else ab.appendChild(el('span', 'font-size:12.5px;color:#94a3b8;', '참석 교사 기록 없음'));
      det.appendChild(ab);
      if (e.content) det.appendChild(el('div', '', e.content, 'ch-tf-body'));
      var foot = el('div', '', undefined, 'ch-tf-foot');
      var meta = []; /* 작성자는 위 요약줄에만 — 아래에서 또 나오지 않게 */
      if (e.updatedAt) meta.push('수정 ' + fellowTs(e.updatedAt));
      else if (e.createdAt) meta.push(fellowTs(e.createdAt));
      foot.appendChild(el('span', '', meta.join(' · '), 'ch-tf-meta'));
      if (canChk) {
        var acts = el('span', '', undefined, 'ch-tf-acts');
        var eb = el('button', '', '✏️ 수정', 'ch-btn sm'); eb.type = 'button';
        eb.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); openFellowForm(e.id); };
        var db = el('button', '', '🗑 삭제', 'ch-btn sm danger'); db.type = 'button';
        db.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); deleteFellow(e.id); };
        acts.appendChild(eb); acts.appendChild(db); foot.appendChild(acts);
      }
      det.appendChild(foot);
      card.appendChild(det);
      return card;
    }
    function renderFellowList() {
      if (!fellowListBox || !C.alive(main)) return;
      fellowListBox.textContent = '';
      var list = fellowFiltered(fDiv), q = String(fq[fDiv] || '').trim() || fMeet;
      if (!list.length) {
        fellowListBox.appendChild(el('div', 'padding:16px 8px;text-align:center;color:#94a3b8;font-size:13.5px;line-height:1.5;',
          q ? '검색 조건에 맞는 교제록이 없습니다.' : '아직 ' + NAMES[fDiv] + ' 교제록이 없습니다.' + (fellowCanWrite() ? ' 「+ 새 기록」으로 첫 교제를 남겨 보세요.' : '')));
        return;
      }
      list.forEach(function (e) { fellowListBox.appendChild(fellowCard(e)); });
    }
    function drawFellow() {
      fellowListBox = el('div', '', undefined, 'ch-tf-list');
      main.appendChild(fellowListBox);
      renderFellowList();
    }
    async function deleteFellow(id) {
      var e = fellow[id];
      if (!fellowCanEditEntry(e)) { C.alert('본인이 작성한 교제록만 삭제할 수 있습니다.'); return; }
      if (!(await C.confirm('교제록 「' + fellowTitle(e) + '」을(를) 삭제할까요?\n삭제하면 되돌릴 수 없습니다.'))) return;
      req(FP + '/' + id, 'DELETE').then(function () {
        delete fellow[id]; delete fellowOpen[id];
        C.cacheSet(FP, fellow);
        if (tab === 'fellow') draw();
      }).catch(function (err) { C.alert('삭제 실패: ' + err.message); });
    }
    /* 교제록 추가/수정 폼 모달 — window.MH 등록: 뒤로가기(popstate)면 이 팝업만 닫힌다 */
    function openFellowForm(id) {
      if (!fellowCanWrite()) { C.alert('교제록 작성·수정은 수정 권한이 있는 교사만 할 수 있습니다.'); return; }
      var orig = id && fellow[id] ? fellow[id] : null;
      if (id && !orig) return;
      if (orig && !fellowCanEditEntry(orig)) { C.alert('본인이 작성한 교제록만 수정할 수 있습니다.'); return; }
      var fd = orig ? (orig.dept === 'elem' ? 'elem' : 'kinder') : fDiv;
      var fm = orig ? (fellowMeetType(orig) || defaultDay(orig.date || fmt(new Date()))) : (fMeet || defaultDay());
      var meetTouched = !!(orig && (orig.meetingType === 'wed' || orig.meetingType === 'sun'));
      var sel = []; (orig && Array.isArray(orig.attendees) ? orig.attendees : []).forEach(function (tid) { if (tid && sel.indexOf(tid) < 0) sel.push(tid); });
      var ov = el('div', '', undefined, 'ch-modal-ov ch-tf-ov');
      var bx = el('div', '', undefined, 'ch-tf-form dept-' + fd); ov.appendChild(bx);
      function closeNow() { if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.remove(); }
      var guard = C.guardClose(bx, closeNow);
      ov.onclick = function (ev) { if (ev.target === ov) guard.close(); };
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, guard.close);

      var hd = el('div', '', undefined, 'ch-tf-form-hd');
      hd.appendChild(el('div', 'flex:1;min-width:0;font-weight:800;font-size:16px;color:#1e293b;', orig ? '✏️ 교제록 수정' : '➕ 새 교제록'));
      bx.appendChild(hd);

      var row1 = el('div', '', undefined, 'ch-tf-frow');
      var c1 = el('label', '', undefined, 'ch-tf-fl');
      c1.appendChild(el('span', '', '날짜', 'ch-flabel'));
      var dateInp = el('input', '', undefined, 'ch-input'); dateInp.type = 'date'; dateInp.id = 'chTfDate';
      dateInp.value = (orig && /^\d{4}-\d{2}-\d{2}$/.test(orig.date || '')) ? orig.date : fmt(new Date());
      c1.appendChild(dateInp);
      var c2 = el('label', '', undefined, 'ch-tf-fl');
      c2.appendChild(el('span', '', '부서', 'ch-flabel'));
      var deptSel = el('select', '', undefined, 'ch-input'); deptSel.id = 'chTfDept';
      [['kinder', '🐥 유치부'], ['elem', '🎒 초등부']].forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; deptSel.appendChild(op); });
      deptSel.value = fd;
      c2.appendChild(deptSel);
      row1.appendChild(c1); row1.appendChild(c2); bx.appendChild(row1);

      var meetWrap = el('label', '', undefined, 'ch-tf-fl');
      meetWrap.appendChild(el('span', '', '모임', 'ch-flabel'));
      var meetSel = el('select', '', undefined, 'ch-input'); meetSel.id = 'chTfMeet';
      [['wed', '수요 교사모임'], ['sun', '주일 교사모임']].forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; meetSel.appendChild(op); });
      meetSel.value = fm;
      meetSel.onchange = function () { fm = meetSel.value === 'sun' ? 'sun' : 'wed'; meetTouched = true; };
      dateInp.onchange = function () {
        if (meetTouched) return;
        var mt2 = typeOf(dateInp.value);
        if (mt2) { fm = mt2; meetSel.value = fm; }
      };
      meetWrap.appendChild(meetSel); bx.appendChild(meetWrap);

      bx.appendChild(el('label', '', '제목 (선택)', 'ch-flabel'));
      var titleInp = el('input', '', undefined, 'ch-input'); titleInp.type = 'text'; titleInp.id = 'chTfTitle';
      titleInp.placeholder = '비워 두면 모임 이름으로 표시됩니다'; titleInp.value = orig ? (orig.title || '') : '';
      bx.appendChild(titleInp);

      var attHead = el('div', '', undefined, 'ch-tf-atthead');
      attHead.appendChild(el('span', 'font-size:12.5px;font-weight:700;color:#475569;flex:1;min-width:0;', '참석 교사'));
      var cnt = el('span', 'font-size:12px;color:#64748b;font-weight:600;', (sel.length) + '명 선택');
      attHead.appendChild(cnt);
      bx.appendChild(attHead);
      var atools = el('div', '', undefined, 'ch-tf-attools');
      var allBtn = el('button', '', '✓ 전체 선택', 'ch-btn sm'); allBtn.type = 'button';
      var noneBtn = el('button', '', '전체 해제', 'ch-btn sm'); noneBtn.type = 'button';
      atools.appendChild(allBtn); atools.appendChild(noneBtn); bx.appendChild(atools);
      var chipsBox = el('div', '', undefined, 'ch-tf-chips'); chipsBox.id = 'chTfChips';
      bx.appendChild(chipsBox);
      function chipIds() {
        var p = fellowPool(fd).slice();
        sel.forEach(function (tid) { if (p.indexOf(tid) < 0) p.push(tid); });
        return p;
      }
      function renderChips() {
        chipsBox.textContent = '';
        var ids = chipIds();
        ids.forEach(function (tid) {
          var t = teachers[tid], on = sel.indexOf(tid) >= 0;
          var b = el('button', '', (on ? '✓ ' : '') + (t && t.name ? t.name : tid), 'ch-tf-chip' + (on ? ' on' : '')); b.type = 'button';
          b.setAttribute('data-tid', tid); b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.onclick = function () { var i = sel.indexOf(tid); if (i >= 0) sel.splice(i, 1); else sel.push(tid); renderChips(); };
          chipsBox.appendChild(b);
        });
        if (!ids.length) chipsBox.appendChild(el('div', 'font-size:12.5px;color:#94a3b8;padding:4px;', NAMES[fd] + '에 등록된 교사가 없습니다.'));
        cnt.textContent = sel.length + '명 선택';
      }
      allBtn.onclick = function () { sel = chipIds(); renderChips(); };
      noneBtn.onclick = function () { sel = []; renderChips(); };
      deptSel.onchange = function () {
        fd = deptSel.value === 'elem' ? 'elem' : 'kinder'; bx.className = 'ch-tf-form dept-' + fd;
        sel = sel.filter(function (tid) { return teachers[tid] && teachers[tid].dept === fd; });
        renderChips();
      };
      renderChips();

      bx.appendChild(el('label', '', '본문 (나눔 · 기도제목)', 'ch-flabel'));
      var bodyInp = el('textarea', '', undefined, 'ch-input ch-tf-textarea'); bodyInp.id = 'chTfContent'; bodyInp.rows = 5;
      bodyInp.placeholder = '나눈 이야기, 은혜, 기도제목을 적어 주세요'; bodyInp.value = orig ? (orig.content || '') : '';
      bx.appendChild(bodyInp);

      /* 1226-22: 준비 체크리스트 — 한 줄에 하나씩 적으면 카드에서 바로 체크·추가·수정할 수 있다 */
      bx.appendChild(el('label', '', '✅ 준비 체크리스트 (한 줄에 하나씩 · 비워 두면 없음)', 'ch-flabel'));
      var chkInp = el('textarea', '', undefined, 'ch-input ch-tf-textarea'); chkInp.id = 'chTfChk'; chkInp.rows = 3;
      chkInp.placeholder = '예: 연간 예산 세우기\n예: 심방 진행방식 교제';
      chkInp.value = orig ? fellowChkList(orig).map(function (x) { return x.t; }).join('\n') : '';
      bx.appendChild(chkInp);

      var act = el('div', '', undefined, 'ch-tf-acts2');
      var cancelB = el('button', '', '취소', 'ch-btn'); cancelB.type = 'button'; cancelB.onclick = function () { guard.close(); };
      var saveB = el('button', '', orig ? '수정 저장' : '저장', 'ch-btn primary'); saveB.type = 'button'; saveB.id = 'chTfSave';
      act.appendChild(cancelB); act.appendChild(saveB); bx.appendChild(act);

      saveB.onclick = function () {
        var dv = String(dateInp.value || '').trim(), tv = String(titleInp.value || '').trim(), cv = String(bodyInp.value || '').trim();
        var dm = dv.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!dm || fmt(new Date(+dm[1], +dm[2] - 1, +dm[3])) !== dv) { C.alert('날짜를 선택하세요.'); return; }
        /* 제목은 선택 — 비워도 저장된다 */
        var rid = orig ? id : ('tf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
        var rec = {
          dept: fd, meetingType: fm, date: dv, title: tv, attendees: sel.filter(function (tid, i) { return sel.indexOf(tid) === i; }), content: cv,
          author: orig ? (orig.author || '') : ((user && user.name) || ''),
          authorKey: orig ? (orig.authorKey || '') : ((user && user.key) || ''),
          createdAt: orig ? (orig.createdAt || Date.now()) : Date.now()
        };
        if (orig) { rec.updatedAt = Date.now(); rec.updatedBy = (user && user.name) || ''; }
        /* 체크리스트: 입력값이 있으면 [{ t, d }] 로 저장(기존 항목의 체크 상태는 같은 문구면 유지). 비우면 필드 없음 */
        var chkLines = String(chkInp.value || '').split(/\r?\n/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
        if (chkLines.length) {
          var prevChk = orig ? fellowChkList(orig) : [];
          rec.checklist = chkLines.map(function (t) {
            for (var i = 0; i < prevChk.length; i++) if (prevChk[i].t === t) return { t: t, d: !!prevChk[i].d };
            return { t: t, d: false };
          });
        }
        saveB.disabled = true;
        req(FP + '/' + rid, 'PUT', rec).then(function () {
          fellow[rid] = rec;
          C.cacheSet(FP, fellow);
          fDiv = fd; if (fMeet && fMeet !== fm) fMeet = fm;
          try { sessionStorage.setItem(FELL_DIV_KEY, fDiv); } catch (e) {}
          pushHist();
          closeNow();
          if (tab === 'fellow') draw();
        }).catch(function (err) { C.alert('저장 실패: ' + err.message).then(function () { saveB.disabled = false; }); });
      };
      try { bx.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }

    /* 1224-178: tab-teacher — 메인 메뉴 「교사모임」 카드(#db2777) 띠 색을 화면 위·안 패널에도 적용.
       (이 줄이 body.className 을 통째로 바꾸므로 tab-teacher·ch-tchr-scope 를 여기서 함께 단다) */
    function draw() { if (!C.alive(main)) return; body.className = 'ch-card tab-teacher ch-deptscope ch-tchr-scope ' + (fDept === 'kinder' ? 'dept-kinder' : 'dept-elem'); drawTabs(); drawFilter(); main.textContent = ''; if (tab === 'att') drawAtt(); else if (tab === 'stat') drawStat(); else if (tab === 'roster') drawRoster(); else drawFellow(); }

    load();
    C.watch(main, ['church_teachers', 'church_teacher_att', 'church_teacher_absn', 'church_teacher_off', 'church_classes', 'church_teacher_fellowship'], load, function () { return !!main.querySelector('.ch-form, .ch-tf-form'); });

  };
})();
