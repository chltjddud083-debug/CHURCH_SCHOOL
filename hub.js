/* 첫 화면: 부서 선택(home) → 유초등부 메인 홈(요약 대시보드 = portal) → 하단 5탭(주일·학생·교사·회계·설정)
   1224-168 TOGETHER 스타일 대개편:
   · 메인 홈 = 전체 현황 요약 카드(다가오는 일정 · 주일 · 학생 출석 · 교사모임/교제록 · 회계 잔액)
   · 하단 고정 5탭 바: 주일 ⛪ · 학생 🧑‍🎓 · 교사 👩‍🏫 · 회계 💰 · 설정 ⚙️
   · 교사 탭 안 4개 서브탭: 일정 | 교사모임 | 교사 교제록 | 임원 교제록(관리자 전용 🔒)
   · 설정 탭 안 3개 서브탭: 내 정보 | 매뉴얼 | 관리자(관리자 전용 🔒) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el, getUser = C.getUser;
  /* 화면 이름 — 탭별 권한(featView)의 key 와 같다 */
  var TABS = [['sunday', '⛪', '주일 교회학교'], ['student', '🧑‍🎓', '학생관리'], ['teacher', '👩‍🏫', '교사모임'], ['acct', '💰', '교회학교 회계'], ['settings', '⚙️', '설정']];
  /* 하단 고정 5탭 바: 주일 · 학생 · 교사 · 회계 · 설정 */
  var BTMS = [['sunday', '⛪', '주일'], ['student', '🧑‍🎓', '학생'], ['teacher', '👩‍🏫', '교사'], ['acct', '💰', '회계'], ['settings', '⚙️', '설정']];
  /* 교사 탭 안 4개 서브탭: 일정 | 교사모임 | 교사 교제록 | 임원 교제록(관리자 전용 🔒) */
  var TSUB = [['sched', '📅', '일정'], ['meet', '👩‍🏫', '교사모임'], ['fell', '📖', '교사 교제록'], ['exec', '🗂', '임원 교제록']];
  /* 설정 탭 안 3개 서브탭: 내 정보 | 매뉴얼 | 관리자(관리자 전용 🔒) */
  var SSET = [['me', '👤', '내 정보'], ['manual', '📘', '매뉴얼'], ['admin', '👑', '관리자']];
  var TITLE = { sunday: '주일 교회학교', student: '학생관리', teacher: '교사', acct: '교회학교 회계', settings: '설정', portal: '유초등부', home: '부서 선택' };
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var btmToastTimer = null;

  function isAdmin(u) { return !!(u && C.cls && C.cls.canAdmin(u)); }
  function btmToast(msg) {
    var t = document.getElementById('chBtmToast');
    if (!t) {
      t = document.createElement('div'); t.id = 'chBtmToast'; t.className = 'ch-btm-toast';
      t.setAttribute('role', 'status');
      var host = document.getElementById('deptLauncher') || document.body;
      host.appendChild(t);
    }
    t.textContent = msg; t.classList.remove('hide');
    clearTimeout(btmToastTimer);
    btmToastTimer = setTimeout(function () { t.classList.add('hide'); }, 1600);
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtD(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseD(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDaysS(s, n) { var d = parseD(s); d.setDate(d.getDate() + n); return fmtD(d); }
  function dowOf(s) { return parseD(s).getDay(); }
  function shortMd(s) { var d = parseD(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function won(n) { try { return Number(n || 0).toLocaleString('ko-KR') + '원'; } catch (e) { return String(n) + '원'; } }

  /* 탭·서브탭 권한: 권한 없는 탭/서브탭은 숨기지 않고 잠금(🔒) 상태로 둔다 */
  function tabView(u, t) {
    if (!u) return false;
    if (t === 'portal' || t === 'settings' || t === 'home') return true;
    if (t === 'acct') return C.perm(u, '유초등부') !== 'none';
    if (t === 'teacher') return !!(C.featView(u, 'teacher') || C.featView(u, 'event'));
    return C.featView ? !!C.featView(u, t) : true;
  }
  function tSubLock(u, s) {
    if (s === 'sched') return !(C.featView && C.featView(u, 'event'));
    if (s === 'meet' || s === 'fell') return !(C.featView && C.featView(u, 'teacher'));
    if (s === 'exec') return !isAdmin(u);
    return false;
  }
  function sSubLock(u, s) {
    if (s === 'admin') return !isAdmin(u);
    if (s === 'manual') return !(C.featView && C.featView(u, 'manual'));
    return false;
  }
  function setSub(tab, sub) {
    if (tab === 'teacher') { try { sessionStorage.setItem(C.TCH_SUB_KEY, sub); } catch (e) {} }
    else if (tab === 'settings') { try { sessionStorage.setItem(C.SET_SUB_KEY, sub); } catch (e) {} }
  }
  function teacherSubOf(u) {
    var s = '';
    try { s = sessionStorage.getItem(C.TCH_SUB_KEY) || ''; } catch (e) {}
    if (['sched', 'meet', 'fell', 'exec'].indexOf(s) < 0) s = '';
    if (!s) s = (C.featView && C.featView(u, 'teacher')) ? 'meet' : 'sched';
    if (tSubLock(u, s)) {
      var alts = ['meet', 'sched', 'fell'].filter(function (x) { return !tSubLock(u, x); });
      s = alts[0] || 'sched';
    }
    setSub('teacher', s);
    return s;
  }
  function settingsSubOf(u) {
    var s = '';
    try { s = sessionStorage.getItem(C.SET_SUB_KEY) || ''; } catch (e) {}
    if (['me', 'manual', 'admin'].indexOf(s) < 0 || sSubLock(u, s)) s = 'me';
    setSub('settings', s);
    return s;
  }
  function roleLabel(u) {
    var r = (C.cls && C.cls.roleOf) ? C.cls.roleOf(u) : '';
    return r === 'owner' ? '👑 관리자' : r === 'subadmin' ? '👑 부관리자' : r === 'viewer' ? '보기 전용' : '교사';
  }
  function installPrompt() {
    if (window.__installEv) { window.__installEv.prompt(); window.__installEv = null; }
    else alert('휴대폰 브라우저 메뉴에서 "홈 화면에 추가"(iPhone: 공유 버튼 → 홈 화면에 추가, Android: ⋮ → 앱 설치)를 선택하세요.');
  }

  var bootKey = (getUser() || {}).key || '';
  var softNext = false, meBusy = false, meRetry = null;

  /* 입력 중이거나 팝업·자동완성 창이 열려 있으면 화면을 갈아 끼우지 않고 잠시 뒤로 미룬다 */
  function uxBusy() {
    try {
      if (document.querySelector('.ch-modal-ov, .ch-ev-sheet, #chPwOverlay, .ch-ac-list')) return true;
      var a = document.activeElement;
      if (a && (/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) || a.contentEditable === 'true')) return true;
    } catch (e) {}
    return false;
  }
  /* 최신 권한을 백그라운드로 확인해 세션을 갱신하고, 바뀌었으면 지금 화면·메뉴를 부드럽게 다시 그린다 */
  function queueMeRefresh() {
    var u = getUser();
    if (!u || !u.key || !C.refreshMe || meBusy) return;
    meBusy = true;
    C.refreshMe(u.key).then(function (ch) {
      meBusy = false;
      if (ch === 'gone') {
        var cur = getUser();
        if (bootKey && cur && cur.key === bootKey) { try { window.logoutUser(); } catch (e) {} }
        return;
      }
      if (ch !== 'me') return;
      scheduleSoftRerender();
    });
  }
  function scheduleSoftRerender() {
    if (uxBusy()) { clearTimeout(meRetry); meRetry = setTimeout(scheduleSoftRerender, 1200); return; }
    softNext = true;
    hubView();
  }
  /* 가입 승인 대기 인원을 설정 → 관리자 서브탭 버튼 배지에 표시 */
  function paintPendingBadge() {
    if (!C.loadPaths) return;
    C.loadPaths(['church_pending'], function (vals) {
      var bb = document.getElementById('chAdminBadge'); if (!bb) return;
      var n = C.pendingCount ? C.pendingCount(vals[0]) : 0;
      if (n > 0) { bb.textContent = n > 99 ? '99+' : String(n); bb.style.display = ''; bb.title = '가입 승인 대기 ' + n + '명'; }
      else { bb.textContent = ''; bb.style.display = 'none'; bb.title = ''; }
    }, function () {});
  }

  /* ================= 요약 대시보드 (메인 홈 = portal) ================= */
  function drawDash(host, u, go) {
    var canAcct = C.perm(u, '유초등부') !== 'none';
    var PATHS = ['church_events', 'church_week_elem', 'church_week_kinder', 'church_stu_elem', 'church_stu_kinder', 'church_att_elem', 'church_att_kinder', 'church_teacher_att', 'church_teacher_fellowship'];
    if (canAcct) PATHS.push('church_budget_system/state');
    var D = {}, upOpen = false;
    var dash = el('div', '', undefined, 'ch-dash');
    host.appendChild(dash);
    dash.appendChild(el('div', 'padding:16px 8px;text-align:center;color:#64748b;font-size:13px;', '현황을 불러오는 중...'));

    function lockedCard(ico, title, msg, key) {
      var b = el('button', '', undefined, 'ch-dcard locked');
      b.type = 'button'; b.setAttribute('data-card', key);
      b.appendChild(el('span', '', ico, 'ch-dcard-ico'));
      var bd = el('span', '', undefined, 'ch-dcard-body');
      bd.appendChild(el('span', '', title, 'ch-dcard-title'));
      bd.appendChild(el('span', '', '🔒 ' + msg, 'ch-dcard-sub'));
      b.appendChild(bd);
      b.appendChild(el('span', '', '🔒', 'ch-dcard-lock'));
      b.onclick = function () { btmToast('접근 권한이 없습니다'); };
      return b;
    }
    function mainCard(key, ico, title, mainTxt, subLines, onclick) {
      var b = el('button', '', undefined, 'ch-dcard');
      b.type = 'button'; b.setAttribute('data-card', key);
      b.appendChild(el('span', '', ico, 'ch-dcard-ico'));
      var bd = el('span', '', undefined, 'ch-dcard-body');
      bd.appendChild(el('span', '', title, 'ch-dcard-title'));
      if (mainTxt) bd.appendChild(el('span', '', mainTxt, 'ch-dcard-main'));
      (subLines || []).forEach(function (ln) { bd.appendChild(ln); });
      b.appendChild(bd);
      b.appendChild(el('span', '', '›', 'ch-dcard-chev'));
      b.onclick = onclick;
      return b;
    }
    function lineEl(badge, badgeCls, text) {
      var ln = el('span', '', undefined, 'ch-dcard-line');
      if (badge) ln.appendChild(el('span', '', badge, badgeCls || 'ch-dep-badge'));
      ln.appendChild(el('span', '', text, 'ch-dcard-txt'));
      return ln;
    }

    function upcomingEl() {
      if (!(C.featView && C.featView(u, 'event'))) return lockedCard('📅', '다가오는 일정 (2주)', '일정 권한이 없습니다', 'event');
      var today = fmtD(new Date());
      var events = D.church_events || {};
      var ids = C.eventsUpcomingList ? C.eventsUpcomingList(events, u, today) : [];
      var card = el('div', '', undefined, 'ch-upcard ch-dash-up');
      card.id = 'chUpcomingEvents';
      card.setAttribute('data-open', upOpen ? '1' : '0');
      if (!ids.length) {
        var empty = el('div', '', undefined, 'ch-up-sum ch-up-static');
        empty.appendChild(el('span', '', '📅 다가오는 일정 (2주) · 없음', 'ch-up-title'));
        card.appendChild(empty);
        return card;
      }
      var sum = el('button', '', undefined, 'ch-up-sum'); sum.type = 'button'; sum.id = 'chUpSum';
      sum.setAttribute('aria-expanded', upOpen ? 'true' : 'false'); sum.setAttribute('aria-controls', 'chUpBody');
      var main = el('span', '', undefined, 'ch-up-main');
      main.appendChild(el('span', '', '📅 다가오는 일정 (2주) · ' + ids.length + '건', 'ch-up-title'));
      sum.appendChild(main);
      sum.appendChild(el('span', '', upOpen ? '▴' : '▾', 'ch-up-chev'));
      sum.onclick = function () { upOpen = !upOpen; render(); };
      card.appendChild(sum);
      var body = el('div', '', undefined, 'ch-up-body'); body.id = 'chUpBody'; body.hidden = !upOpen;
      ids.slice(0, 3).forEach(function (id) {
        var e = events[id] || {}, en = e.end || e.start || '';
        var row = el('button', '', undefined, 'ch-up-row'); row.type = 'button';
        row.appendChild(el('span', '', shortMd(e.start) + (en && en !== e.start ? '~' + shortMd(en) : '') + '(' + DOW[dowOf(e.start)] + ')', 'ch-up-date'));
        row.appendChild(el('span', '', e.title || '(제목 없음)', 'ch-up-name'));
        var dd = '';
        if (e.start <= today && today <= en) dd = e.start === today ? 'D-day' : '진행 중';
        else dd = 'D-' + Math.round((parseD(e.start) - parseD(today)) / 86400000);
        row.appendChild(el('span', '', dd, 'ch-up-dd ' + (e.start === today ? 'today' : (e.start <= today ? 'ongoing' : 'upcoming'))));
        row.onclick = function () {
          try {
            sessionStorage.setItem('church_ev_focus', id);
            if (e.divs && e.divs.elem && !e.divs.kinder) sessionStorage.setItem('church_div', 'elem');
            else if (e.divs && e.divs.kinder && !e.divs.elem) sessionStorage.setItem('church_div', 'kinder');
          } catch (er) {}
          go('teacher', 'sched');
        };
        body.appendChild(row);
      });
      if (ids.length > 3) {
        var more = el('button', '', '+' + (ids.length - 3) + '건 더 보기 →', 'ch-up-more');
        more.type = 'button'; more.id = 'chUpMore';
        more.onclick = function () { go('teacher', 'sched'); };
        body.appendChild(more);
      }
      card.appendChild(body);
      return card;
    }

    function sundayEl() {
      if (!(C.featView && C.featView(u, 'sunday'))) return lockedCard('⛪', '이번 주 주일 교회학교', '주일 권한이 없습니다', 'sunday');
      var today = fmtD(new Date());
      var monday = addDaysS(today, -((dowOf(today) + 6) % 7));
      var sun = addDaysS(monday, 6);
      var lines = [['elem', '초등부'], ['kinder', '유치부']].map(function (x) {
        var w = (D['church_week_' + x[0]] || {})[monday] || {};
        var topic = String(w.topic || '').trim();
        var staff = (w.staff || []).map(function (s) { return s && s.name ? s.name : ''; }).filter(Boolean);
        return lineEl(x[1], 'ch-dep-badge ' + x[0], (topic || '공과 미입력') + (staff.length ? ' · ' + staff.slice(0, 3).join('·') : ''));
      });
      return mainCard('sunday', '⛪', '이번 주 주일 교회학교 · ' + shortMd(sun) + '(' + DOW[dowOf(sun)] + ')', '', lines, function () { go('sunday'); });
    }

    function studentEl() {
      if (!(C.featView && C.featView(u, 'student'))) return lockedCard('👧', '학생 출석 요약', '학생 권한이 없습니다', 'student');
      var today = fmtD(new Date());
      var totP = 0, totS = 0, any = false;
      var lines = [['kinder', '유치부'], ['elem', '초등부']].map(function (x) {
        var d = x[0];
        var stu = D['church_stu_' + d] || {};
        var total = Object.keys(stu).filter(function (id) { return stu[id] && !stu[id].deletedAt; }).length;
        var att = D['church_att_' + d] || {};
        var dates = Object.keys(att).filter(function (k) { return k <= today && att[k] && Object.keys(att[k]).length; }).sort();
        var last = dates.length ? dates[dates.length - 1] : '';
        var present = last ? Object.keys(att[last]).filter(function (id) { return att[last][id] === true; }).length : 0;
        if (last && total) { any = true; totP += present; totS += total; }
        return lineEl(x[1], 'ch-dep-badge ' + d, last ? (shortMd(last) + '(' + DOW[dowOf(last)] + ') ' + present + '/' + total + '명') : '기록 없음');
      });
      var pct = (any && totS) ? Math.round(totP / totS * 100) + '%' : '—';
      return mainCard('student', '👧', '학생 출석 요약', pct, lines, function () { go('student'); });
    }

    function teacherEl() {
      if (!(C.featView && C.featView(u, 'teacher'))) return lockedCard('👩‍🏫', '교사모임 · 교제록', '교사 권한이 없습니다', 'teacher');
      var today = fmtD(new Date());
      var fell = D.church_teacher_fellowship || {};
      var fids = Object.keys(fell).filter(function (id) { return fell[id] && fell[id].date; })
        .sort(function (a, b) { return String(fell[b].date).localeCompare(String(fell[a].date)) || ((fell[b].createdAt || 0) - (fell[a].createdAt || 0)); });
      var fTxt = '교제록 기록 없음';
      if (fids.length) {
        var fe = fell[fids[0]];
        var ft = fe.meetingType === 'wed' ? '수요 교사모임' : fe.meetingType === 'sun' ? '주일 교사모임' : (fe.title || '교제록');
        fTxt = shortMd(fe.date) + '(' + DOW[dowOf(fe.date)] + ') ' + ft;
      }
      var att = D.church_teacher_att || {};
      var adates = Object.keys(att).filter(function (k) { return k <= today && att[k] && Object.keys(att[k]).length; }).sort();
      var aTxt = '교사 출석 없음';
      if (adates.length) {
        var ad = adates[adates.length - 1];
        var p = Object.keys(att[ad]).filter(function (t) { var v = att[ad][t]; return v === 'p' || v === true; }).length;
        aTxt = shortMd(ad) + '(' + DOW[dowOf(ad)] + ') ' + p + '명 참석';
      }
      return mainCard('teacher', '👩‍🏫', '교사모임 · 교제록', fTxt, [el('span', '', '최근 교사 출석 · ' + aTxt, 'ch-dcard-sub')], function () { go('teacher', 'meet'); });
    }

    function acctEl() {
      if (!canAcct) return lockedCard('💰', '회계 현재 잔액', '회계 권한이 없습니다', 'acct');
      var today = fmtD(new Date());
      var st = D['church_budget_system/state'] || {};
      var ym = today.slice(0, 7), mon = parseD(today).getMonth() + 1;
      var cats = Array.isArray(st.categories) ? st.categories.filter(function (c) { return c && c.yearMonth === ym; }) : [];
      var mainTxt = '—', subTxt = mon + '월 · 기록 없음';
      if (cats.length) {
        var ids = {}; cats.forEach(function (c) { ids[c.id] = 1; });
        var src = 0; cats.forEach(function (c) { src += (+c.budget || 0) + (+c.support || 0) + (+c.reserve || 0); });
        var spent = 0;
        (Array.isArray(st.expenses) ? st.expenses : []).forEach(function (e) { if (e && ids[e.categoryId]) spent += (+e.amount || 0); });
        var bal = src - spent;
        mainTxt = (bal < 0 ? '-' : '') + won(Math.abs(bal));
        subTxt = mon + '월 지출 ' + won(spent) + (bal < 0 ? ' · 초과' : '');
      }
      return mainCard('acct', '💰', '회계 현재 잔액', mainTxt, [el('span', '', subTxt, 'ch-dcard-sub')], function () { go('acct'); });
    }

    function render() {
      if (!C.alive(dash)) return;
      dash.textContent = '';
      dash.appendChild(upcomingEl());
      var grid = el('div', '', undefined, 'ch-dash-grid');
      grid.appendChild(sundayEl()); grid.appendChild(studentEl()); grid.appendChild(teacherEl()); grid.appendChild(acctEl());
      dash.appendChild(grid);
    }
    var cached = PATHS.map(function (p) { return C.cacheGet(p); });
    if (cached.every(function (v) { return v !== undefined; })) {
      PATHS.forEach(function (p, i) { D[p] = cached[i]; });
      render();
    }
    C.loadPaths(PATHS, function (vals) {
      if (!C.alive(dash)) return;
      PATHS.forEach(function (p, i) { D[p] = vals[i]; });
      render();
    }, function () { render(); }, canAcct ? ['church_budget_system/state'] : []);
  }

  /* ================= 설정 탭: 내 정보 | 매뉴얼 | 관리자 ================= */
  function drawSettingsMe(pane, u) {
    pane.appendChild(el('div', '', '내 정보', 'ch-h2'));
    var prof = el('div', '', undefined, 'ch-set-prof');
    prof.appendChild(el('div', '', '👤', 'ch-set-ava'));
    var tx = el('div', '', undefined, 'ch-set-tx');
    tx.appendChild(el('div', '', (u.name || ''), 'ch-set-name'));
    tx.appendChild(el('div', '', roleLabel(u) + (u.dept ? ' · ' + u.dept : ''), 'ch-set-meta'));
    prof.appendChild(tx);
    pane.appendChild(prof);
    var acts = el('div', '', undefined, 'ch-set-acts');
    if (C.accountView) {
      var pb = el('button', '', '🔑 내 정보 변경 (소속·아이디·비밀번호)', 'ch-btn'); pb.type = 'button'; pb.id = 'chAcctBtn';
      pb.onclick = function () { C.accountView(getUser()); };
      acts.appendChild(pb);
    }
    var lo = el('button', '', '🚪 로그아웃', 'ch-btn danger'); lo.type = 'button'; lo.id = 'chLogoutBtn';
    lo.onclick = function () { window.logoutUser(); };
    acts.appendChild(lo);
    pane.appendChild(acts);
    if (C.pushButton) pane.appendChild(C.pushButton(u));
    var ib = el('button', '', '📲 홈 화면에 앱으로 설치', 'ch-btn sm ch-set-install'); ib.type = 'button';
    ib.onclick = installPrompt;
    pane.appendChild(ib);
  }
  function drawAdminPane(pane, u) {
    var atab = sessionStorage.getItem('church_admin_tab') || 'perm';
    var seg = el('div', '', undefined, 'ch-admintabs');
    [['perm', '👑 권한'], ['cls', '🏫 반 관리'], ['mst', '📚 기본 목록 관리'], ['log', '🧾 수정 이력'], ['bak', '💾 백업']].forEach(function (t) {
      var b = el('button', '', t[1], 'ch-btn sm' + (atab === t[0] ? ' primary' : '')); b.type = 'button';
      b.onclick = function () { sessionStorage.setItem('church_admin_tab', t[0]); hubView(); };
      seg.appendChild(b);
    });
    pane.appendChild(seg);
    var mc = el('div', 'margin-top:10px;');
    pane.appendChild(mc);
    if (atab === 'cls' && C.classesView) C.classesView(mc, u);
    else if (atab === 'mst' && C.mastersAdminView) C.mastersAdminView(mc, u);
    else if (atab === 'log' && C.auditView) C.auditView(mc, u);
    else if (atab === 'bak' && C.backupSection) C.backupSection(mc);
    else if (C.membersView) C.membersView(mc, u);
  }

  function hubView() {
    var root = document.getElementById('deptLauncher');
    if (!root) return;
    var soft = softNext; softNext = false;
    if (!soft) clearTimeout(meRetry);
    if (C.clearFloats) C.clearFloats();
    if (!soft) { try { window.scrollTo(0, 0); } catch (e) {} }
    root.style.display = 'block';
    root.className = '';
    var u = getUser();
    if (!u) { /* 비로그인은 아무것도 못 본다 — 로그인 화면만 표시 */
      root.innerHTML = ''; root.style.display = 'none';
      try { document.body.classList.remove('ch-has-btmbar'); } catch (e) {}
      if (C.authView) C.authView('login');
      if (window.CHFab && window.CHFab.sync) window.CHFab.sync();
      return;
    }
    var isAdminUser = isAdmin(u);
    /* 저장된 탭을 새 구조(5탭)로 맞춘다 — 예전 값(event/manual/members)도 그대로 열린다 */
    var raw = sessionStorage.getItem(C.HUB_TAB_KEY) || 'home';
    var tab = raw, legacySub = '';
    if (raw === 'event') { tab = 'teacher'; legacySub = 'sched'; }
    else if (raw === 'teacher') tab = 'teacher';
    else if (raw === 'manual') { tab = 'settings'; legacySub = 'manual'; }
    else if (raw === 'members') { tab = 'settings'; legacySub = 'admin'; }
    else if (['sunday', 'student', 'acct', 'settings', 'portal', 'home'].indexOf(raw) < 0) tab = 'portal';
    if (tab === 'members' && !isAdminUser) tab = 'home';
    if (raw === 'members' && !isAdminUser) tab = 'home';
    if (raw === 'manual' && C.featView && !C.featView(u, 'manual')) tab = 'home';
    if (tab === 'settings' && legacySub) setSub('settings', legacySub);
    if (tab === 'teacher' && legacySub) setSub('teacher', legacySub);
    try { sessionStorage.setItem(C.HUB_TAB_KEY, tab); } catch (e) {}
    /* 딥링크로 들어온 화면을 벗어나면(다른 탭·메뉴로 이동) 부서 고정을 풀어 준다 */
    var dap = C.deeplinkApplied ? C.deeplinkApplied() : null;
    var dapOk = !!(dap && (dap.tab === tab || (dap.tab === 'event' && tab === 'teacher') || (dap.tab === 'portal' && tab === 'portal')));
    if (dap && !dapOk && C.clearDeeplinkApplied) C.clearDeeplinkApplied();
    if (tab === 'acct' && C.perm(u, '유초등부') !== 'none') {
      if (C.clearDeeplinkApplied) C.clearDeeplinkApplied();
      root.innerHTML = ''; root.style.display = 'none';
      window.chooseProgramDept('유초등부'); return;
    }
    var tabSub = '';
    if (tab === 'teacher') tabSub = teacherSubOf(u);
    else if (tab === 'settings') tabSub = settingsSubOf(u);
    root.innerHTML = '';
    var wrap = el('div', '', undefined, 'ch-wrap');
    root.appendChild(wrap);

    function go(t, sub, mode) {
      var cu = getUser();
      if (t === 'acct') {
        if (!cu) { sessionStorage.setItem(C.HUB_TAB_KEY, 'acct'); if (C.authView) C.authView('login'); return; }
        if (C.perm(cu, '유초등부') !== 'none') {
          root.innerHTML = ''; root.style.display = 'none';
          window.chooseProgramDept('유초등부'); return;
        }
      }
      if (sub) setSub(t, sub);
      try { sessionStorage.setItem(C.HUB_TAB_KEY, t); } catch (e) {}
      if (window.NAV && window.NAV.record) window.NAV.record(t, sub || '', mode || 'auto');
      hubView();
    }
    function goBack() {
      var cur = sessionStorage.getItem(C.HUB_TAB_KEY) || 'portal';
      if (cur === 'portal' || cur === 'home') return;
      var hs = history.state || {};
      if (hs.ch === 1 && hs.tab && hs.tab !== 'portal' && hs.tab !== 'home') { history.back(); return; }
      go('portal', '', 'replace');
    }
    C.goTab = go;
    C.goPortal = function () { go('portal', '', 'replace'); };

    /* ---- 상단 헤더 (TOGETHER처럼 슬림) ---- */
    var top = el('div', '', undefined, 'ch-top');
    if (tab === 'home') {
      top.className += ' ch-top-plain';
      top.appendChild(el('h1', '', '광양교회 교회학교'));
    } else if (tab === 'portal') {
      top.className += ' ch-top-home';
      var brand = el('div', '', undefined, 'ch-brand');
      brand.appendChild(el('span', '', '⛪', 'ch-brand-ico'));
      var btx = el('div', '', undefined, 'ch-brand-tx');
      btx.appendChild(el('strong', '', '광양교회 교회학교', 'ch-brand-name'));
      btx.appendChild(el('span', '', '유초등부', 'ch-brand-sub'));
      brand.appendChild(btx);
      top.appendChild(brand);
    } else {
      top.className += ' ch-merged';
      var bk = el('button', '', '←', 'ch-btn sm ch-back'); bk.type = 'button';
      bk.title = '메인 홈으로'; bk.setAttribute('aria-label', '메인 홈으로');
      bk.onclick = goBack;
      top.appendChild(bk);
      top.appendChild(el('strong', '', TITLE[tab] || '유초등부', 'ch-screen'));
      if (tab === 'sunday') {
        var sh = el('button', '', '🔗', 'ch-btn sm ch-share-btn');
        sh.type = 'button'; sh.title = '이번 주 주일 교회학교 안내 공유'; sh.setAttribute('aria-label', '주일 교회학교 공유');
        sh.onclick = function () { if (C.weeklyShare) C.weeklyShare(); };
        top.appendChild(sh);
      }
    }
    var who = el('div', '', undefined, 'ch-who');
    who.style.marginLeft = 'auto';
    var wb = el('button', '', undefined, 'ch-who-badge'); wb.type = 'button'; wb.id = 'chWhoBtn';
    wb.title = '설정 · 내 정보';
    wb.appendChild(el('span', '', (isAdminUser ? '👑 ' : '') + u.name));
    wb.onclick = function () { go('settings', 'me'); };
    who.appendChild(wb);
    if (!window.matchMedia('(display-mode: standalone)').matches) {
      var ib = el('button', '', '📲', 'ch-btn sm ch-install'); ib.type = 'button'; ib.title = '앱 설치';
      ib.onclick = installPrompt;
      who.appendChild(ib);
    }
    top.appendChild(who);
    wrap.appendChild(top);

    if (tab === 'home') {
      /* 부서 선택 화면: 화면 높이를 flex 로 나눠 카드 아래 남는 높이를 교육목표 포스터가 채운다(hub.css) */
      wrap.className += ' ch-home';
      root.className += ' is-home';
      var card = el('div', '', undefined, 'ch-card');
      card.appendChild(el('div', '', '부서를 선택하세요', 'ch-h2'));
      var row = el('div', '', undefined, 'ch-depts');
      C.DEPTS.forEach(function (d, i) {
        var pm = C.perm(u, d);
        var b = el('button', '', undefined, 'ch-dept ' + (i === 0 ? 'blue' : 'green')); b.type = 'button';
        b.appendChild(el('span', '', d));
        b.appendChild(el('small', '', d === '유초등부' ? '주일 교회학교 · 일정 · 학생 · 교사 · 설정' : '교회학교 회계'));
        b.onclick = function () {
          if (d === '유초등부') { go('portal', '', 'replace'); return; }
          if (pm === 'none') { if (!u) C.authView('login'); else alert('교회학교 회계 접근 권한이 없습니다. 관리자에게 요청하세요.'); return; }
          window.chooseProgramDept(d);
        };
        row.appendChild(b);
      });
      card.appendChild(row);
      wrap.appendChild(card);
      var poster = el('div', '', undefined, 'ch-poster');
      var pimg = document.createElement('img');
      pimg.src = 'assets/edu-goal.jpg?v=1217-40';
      pimg.alt = '교회학교 교육목표 — 하나님을 경외하고 그 명령을 지킬지어다 (전도서 12:13) · 생명의 원천 · 진리를 깨달아 구원 · 온전하게 · 선한일에 봉사';
      pimg.decoding = 'async'; pimg.draggable = false;
      poster.appendChild(pimg);
      wrap.appendChild(poster);
    } else if (tab === 'portal') {
      /* 메인 홈: 전체 현황 요약 대시보드 (TOGETHER 스타일) */
      wrap.className += ' ch-dashwrap';
      drawDash(wrap, u, go);
    } else if (tab === 'teacher') {
      /* 교사 탭: 일정 | 교사모임 | 교사 교제록 | 임원 교제록(관리자 전용 🔒) */
      var tbar = el('div', '', undefined, 'ch-subtabs ch-sub4');
      TSUB.forEach(function (it) {
        var locked = tSubLock(u, it[0]);
        var on = tabSub === it[0];
        var b = el('button', '', undefined, 'ch-subtab' + (on ? ' active' : '') + (locked ? ' locked' : ''));
        b.type = 'button'; b.setAttribute('data-sub', it[0]);
        if (on) b.setAttribute('aria-current', 'page');
        if (locked) {
          b.setAttribute('aria-label', it[2] + ' (잠김)');
          b.title = it[0] === 'exec' ? '관리자만 접근할 수 있습니다' : '접근 권한이 없습니다';
        }
        b.appendChild(el('span', '', it[1], 'ch-subtab-ico'));
        b.appendChild(el('span', '', it[2], 'ch-subtab-lb'));
        if (locked) b.appendChild(el('span', '', '🔒', 'ch-subtab-lock'));
        b.onclick = function () {
          if (locked) { btmToast(it[0] === 'exec' ? '관리자만 접근할 수 있습니다' : '접근 권한이 없습니다'); return; }
          if (on) return;
          setSub('teacher', it[0]);
          if (window.NAV && window.NAV.replace) window.NAV.replace('teacher', it[0]);
          hubView();
        };
        tbar.appendChild(b);
      });
      wrap.appendChild(tbar);
      var tpane = el('div', '', undefined, 'ch-card ch-pane');
      wrap.appendChild(tpane);
      if (tabSub === 'sched') {
        if (tSubLock(u, 'sched') || !C.moduleView) tpane.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 일정 열람 권한이 없습니다. 관리자에게 요청하세요.'));
        else C.moduleView(tpane, 'event', u);
      } else if (tabSub === 'meet') {
        if (C.teachersView) {
          var tdl = C.deeplinkApplied ? C.deeplinkApplied('teacher') : null;
          C.teachersView(tpane, u, tdl && tdl.div ? tdl.div : '');
        } else tpane.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 교사모임을 불러오지 못했습니다.'));
      } else if (tabSub === 'fell') {
        if (C.teacherFellowshipView) C.teacherFellowshipView(tpane, u);
        else tpane.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 교사 교제록을 불러오지 못했습니다.'));
      } else if (tabSub === 'exec') {
        if (!isAdminUser) tpane.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 관리자만 접근할 수 있습니다.'));
        else if (C.execFellowshipView) C.execFellowshipView(tpane, u);
        else tpane.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 임원 교제록을 불러오지 못했습니다.'));
      }
    } else if (tab === 'settings') {
      /* 설정 탭: 전체공지·개선 건의 도구 줄 + 내 정보 | 매뉴얼 | 관리자(🔒) */
      wrap.className += ' ch-settings';
      var tools = el('div', '', undefined, 'ch-nav ch-nav-tools');
      wrap.appendChild(tools);
      if (C.noticeAdminBar) C.noticeAdminBar(wrap, u);
      if (C.feedbackBar) C.feedbackBar(wrap, u);
      var sbar = el('div', '', undefined, 'ch-subtabs ch-sub3');
      SSET.forEach(function (it) {
        var locked = sSubLock(u, it[0]);
        var on = tabSub === it[0];
        var b = el('button', '', undefined, 'ch-subtab' + (on ? ' active' : '') + (locked ? ' locked' : ''));
        b.type = 'button'; b.setAttribute('data-sub', it[0]);
        if (on) b.setAttribute('aria-current', 'page');
        if (it[0] === 'admin' && !locked) b.id = 'chAdminBtn';
        if (locked) {
          b.setAttribute('aria-label', it[2] + ' (잠김)');
          b.title = it[0] === 'admin' ? '관리자만 접근할 수 있습니다' : '접근 권한이 없습니다';
        }
        b.appendChild(el('span', '', it[1], 'ch-subtab-ico'));
        b.appendChild(el('span', '', it[2], 'ch-subtab-lb'));
        if (it[0] === 'admin' && !locked) {
          var bd = el('span', '', '', 'ch-cnt-badge'); bd.id = 'chAdminBadge'; bd.style.display = 'none';
          b.appendChild(bd);
        }
        if (locked) b.appendChild(el('span', '', '🔒', 'ch-subtab-lock'));
        b.onclick = function () {
          if (locked) { btmToast(it[0] === 'admin' ? '관리자만 접근할 수 있습니다' : '접근 권한이 없습니다'); return; }
          if (on) return;
          setSub('settings', it[0]);
          if (window.NAV && window.NAV.replace) window.NAV.replace('settings', it[0]);
          hubView();
        };
        sbar.appendChild(b);
      });
      wrap.appendChild(sbar);
      var spane = el('div', '', undefined, 'ch-card ch-pane ch-setpane');
      wrap.appendChild(spane);
      if (tabSub === 'me') drawSettingsMe(spane, u);
      else if (tabSub === 'manual') {
        if (sSubLock(u, 'manual')) spane.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 교사 매뉴얼 열람 권한이 없습니다. 관리자에게 요청하세요.'));
        else if (C.manualView) C.manualView(spane, u);
      } else if (tabSub === 'admin') {
        if (!isAdminUser) spane.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 관리자만 접근할 수 있습니다.'));
        else drawAdminPane(spane, u);
      }
    } else if (tab === 'acct') {
      var bodyA = el('div', '', undefined, 'ch-card');
      wrap.appendChild(bodyA);
      bodyA.appendChild(el('div', '', '🔒 교회학교 회계 접근 권한이 없습니다. 관리자에게 권한을 요청하세요.', 'ch-h2'));
    } else {
      var body = el('div', '', undefined, 'ch-card');
      wrap.appendChild(body);
      C.moduleView(body, tab, u);
    }

    /* ---- 하단 고정 5탭 바: 주일 · 학생 · 교사 · 회계 · 설정 -------------------- */
    if (tab !== 'home') {
      var bnav = el('nav', '', undefined, 'ch-btmbar'); bnav.id = 'chBtmBar'; bnav.setAttribute('aria-label', '유초등부 주요 메뉴');
      BTMS.forEach(function (t) {
        var on = tab === t[0];
        var locked = !tabView(u, t[0]);
        var b = el('button', '', undefined, 'ch-btm-item' + (on ? ' active' : '') + (locked ? ' locked' : ''));
        b.type = 'button'; b.setAttribute('data-tab', t[0]);
        if (on) b.setAttribute('aria-current', 'page');
        if (locked) { b.setAttribute('aria-label', t[2] + ' (잠김)'); b.title = '접근 권한이 없습니다'; }
        var ico = el('span', '', t[1], 'ch-btm-ico');
        if (locked) ico.appendChild(el('span', '', '🔒', 'ch-btm-lock'));
        b.appendChild(ico);
        b.appendChild(el('span', '', t[2], 'ch-btm-lb'));
        b.onclick = function () {
          if (locked) { btmToast('접근 권한이 없습니다'); return; }
          if (t[0] === tab) { try { root.scrollTop = 0; window.scrollTo(0, 0); } catch (e) {} return; }
          go(t[0]);
        };
        bnav.appendChild(b);
      });
      root.appendChild(bnav);
      wrap.className += ' has-btmbar';
      try { document.body.classList.add('ch-has-btmbar'); } catch (e) {}
    } else {
      try { document.body.classList.remove('ch-has-btmbar'); } catch (e) {}
    }
    /* 유초등부 화면에 들어오면 아직 확인하지 않은 전체공지를 팝업으로 보여준다 */
    var pushNotice = !!(dap && dap.push === 'notice');
    if (u && tab !== 'home' && C.noticeCheck) C.noticeCheck(u, pushNotice);
    if (pushNotice && C.clearDeeplinkApplied) C.clearDeeplinkApplied();
    if (u && tab !== 'home' && C.notifyCheck) C.notifyCheck(u);
    if (u && C.pushSync) C.pushSync(u);
    if (u && C.pushIntro) setTimeout(function () { C.pushIntro(u); }, 600);
    if (isAdminUser) paintPendingBadge();
    if (window.CHFab && window.CHFab.sync) window.CHFab.sync();
    if (!soft) queueMeRefresh();
  }
  C.hubView = hubView;

  /* 로그인 뒤 메인 화면(부서 선택·요약 대시보드)이 열리면 주요 데이터를 조용히 미리 받아 둔다. */
  var prefetched = false;
  function prefetchMain(u) {
    if (prefetched || !u || !C.loadPaths) return;
    var tab = sessionStorage.getItem(C.HUB_TAB_KEY) || 'home';
    if (tab !== 'home' && tab !== 'portal') return;
    prefetched = true;
    var paths = ['church_teachers', 'church_classes', 'church_curriculum', 'church_sharefmt', 'church_teacher_att', 'church_teacher_absn', 'church_teacher_off', 'church_teacher_fellowship', 'church_events', 'church_evatt', 'church_manual', 'church_manual_cats'];
    if (C.perm(u, '유초등부') !== 'none') paths.push('church_budget_system/state');
    ['elem', 'kinder'].forEach(function (d) {
      paths.push('church_week_' + d, 'church_stu_' + d, 'church_att_' + d, 'church_tal_' + d, 'church_talset_' + d, 'church_absn_' + d, 'church_off_' + d, 'church_talper_' + d, 'church_taluse_' + d);
    });
    var queue = paths.filter(function (p) { try { return C.cacheGet(p) === undefined; } catch (e) { return true; } });
    function next() {
      if (!queue.length) return;
      var chunk = queue.splice(0, 4);
      C.loadPaths(chunk, function () {}, function () {});
      setTimeout(next, 150);
    }
    setTimeout(next, 350);
  }

  hubView();
  if ((C.secure || sessionStorage.getItem('church_want_login')) && !getUser()) C.authView('login');
  sessionStorage.removeItem('church_want_login');
  if (sessionStorage.getItem('church_denied')) {
    sessionStorage.removeItem('church_denied');
    alert('교회학교 회계 접근 권한이 없습니다. 관리자에게 요청하세요.');
  }
  var u0 = getUser();
  if (!u0) return;
  prefetchMain(u0);
})();
