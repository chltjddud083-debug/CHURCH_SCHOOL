/* 첫 화면: 부서 선택 → 유초등부는 메뉴(주일 교회학교 / 행사관리 / 학생관리 / 교사모임 / 교회학교 회계) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el, getUser = C.getUser;
  var TABS = [['sunday', '⛪', '주일 교회학교'], ['event', '🎉', '행사관리'], ['student', '🧑‍🎓', '학생관리'], ['teacher', '👩‍🏫', '교사모임'], ['manual', '📘', '교사 매뉴얼'], ['acct', '💰', '교회학교 회계']];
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
        /* 처음 들어온 계정의 기록이 사라졌으면 예전처럼 로그아웃 (화면 이동 중에는 건드리지 않는다) */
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
  /* 가입 승인 대기 인원을 회원 관리(관리자) 버튼 배지에 표시 */
  function paintPendingBadge() {
    if (!C.loadPaths) return;
    C.loadPaths(['church_pending'], function (vals) {
      var bb = document.getElementById('chAdminBadge');
      var n = C.pendingCount ? C.pendingCount(vals[0]) : 0;
      if (bb) {
        if (n > 0) { bb.textContent = n > 99 ? '99+' : String(n); bb.style.display = ''; bb.title = '가입 승인 대기 ' + n + '명'; }
        else { bb.textContent = ''; bb.style.display = 'none'; bb.title = ''; }
      }
      /* 계정 버튼에도 대기 인원이 있다는 점을 작게 알린다 */
      var dt = document.getElementById('chAccDot');
      if (dt) {
        if (n > 0) { dt.textContent = n > 9 ? '9+' : String(n); dt.style.display = ''; }
        else { dt.textContent = ''; dt.style.display = 'none'; }
      }
    }, function () {});
  }

  /* 다른 사람이 작성·수정한 메뉴는 버튼 좌측 위에 작은 빨간 점을 띄우고,
     눌러서 보면 사라진다. 판단은 기존 수정 이력(church_log) 기준이며
     내가 한 작성·수정은 점이 뜨지 않는다. 처음에는 지금을 기준으로 잡아
     예전 이력 때문에 전부 점이 뜨지 않게 한다. */
  var DOT_CATS = { '주일 교회학교': 'sunday', '공과·담당자표': 'sunday', '행사관리': 'event', '행사 참가': 'event', '학생': 'student', '출석': 'student', '불참 사유': 'student', '출석 제외일': 'student', '달란트': 'student', '달란트 설정': 'student', '달란트 사용': 'student', '반': 'student', '교사 현황': 'teacher', '교사모임 미진행': 'teacher', '교사 교제록': 'teacher', '교사 출석': 'teacher', '교사 불참 사유': 'teacher', '교사 매뉴얼': 'manual', '회계': 'acct', '공지': 'notice' };
  var DOT_TABS = ['sunday', 'event', 'student', 'teacher', 'manual', 'acct', 'notice'];
  var dotLatest = null, dotFetchedAt = 0;
  function dotSeen(u) {
    try { var s = JSON.parse(localStorage.getItem('ch_dot_seen_' + (u.key || u.name || '')) || 'null'); if (s && typeof s === 'object') return s; } catch (e) {}
    return null;
  }
  function dotSave(u, s) { try { localStorage.setItem('ch_dot_seen_' + (u.key || u.name || ''), JSON.stringify(s)); } catch (e) {} }
  function dotMarkSeen(u, tab) {
    if (!u || !tab) return;
    var s = dotSeen(u) || {};
    s[tab] = Math.max(Date.now(), (dotLatest && dotLatest[tab]) || 0);
    dotSave(u, s);
  }
  function paintDots(u) {
    if (!u || !C.FB) return;
    var seen = dotSeen(u);
    if (!seen) {
      seen = {};
      DOT_TABS.forEach(function (t) { seen[t] = Date.now(); });
      dotSave(u, seen);
      return;
    }
    function setDot(b, on, title) {
      if (!b) return;
      var d = b.querySelector('.ch-red-dot');
      if (on && !d) { d = el('span', '', '', 'ch-red-dot'); d.title = title; b.appendChild(d); }
      if (!on && d) d.remove();
    }
    function apply(latest) {
      dotLatest = latest;
      document.querySelectorAll('.ch-menu-item[data-tab]').forEach(function (b) {
        var t = b.getAttribute('data-tab');
        setDot(b, !b.classList.contains('locked') && (latest[t] || 0) > (seen[t] || 0), '새로 작성·수정된 내용이 있어요');
      });
      var nb = document.getElementById('chNoticeAdminBtn');
      if (nb) {
        setDot(nb, (latest.notice || 0) > (seen.notice || 0), '새 공지가 있어요');
        if (!nb._dotBound) {
          nb._dotBound = true;
          nb.addEventListener('click', function () { dotMarkSeen(u, 'notice'); setDot(nb, false); });
        }
      }
      var any = DOT_TABS.some(function (t) { return (latest[t] || 0) > (seen[t] || 0); });
      document.querySelectorAll('.ch-dept[data-dept="유초등부"]').forEach(function (b) {
        setDot(b, any, '새로 작성·수정된 내용이 있어요');
      });
    }
    if (dotLatest && Date.now() - dotFetchedAt < 20000) { apply(dotLatest); return; }
    fetch(C.FB + '/church_log.json?orderBy=%22%24key%22&limitToLast=1000&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (m) {
        if (!m) return;
        var latest = {};
        Object.keys(m).forEach(function (k) {
          var r = m[k]; if (!r || !r.cat) return;
          var t = DOT_CATS[r.cat]; if (!t) return;
          if (r.byKey ? r.byKey === (u.key || '') : r.by === u.name) return;
          if ((r.at || 0) > (latest[t] || 0)) latest[t] = r.at || 0;
        });
        dotFetchedAt = Date.now();
        apply(latest);
      }).catch(function () {});
  }

  /* 상단 계정/메뉴 팝오버: 바깥 클릭 · Escape · 뒤로가기(MH)로 닫힌다 */
  var acctMenuEl = null, acctBtnEl = null;
  function acctOutside(ev) {
    if (!acctMenuEl) return;
    var host = acctMenuEl.parentNode;
    if (host && host.contains && host.contains(ev.target)) return;
    closeAcctMenu();
  }
  function acctKey(ev) { if (ev && ev.key === 'Escape') closeAcctMenu(); }
  function closeAcctMenu() {
    if (!acctMenuEl) return;
    var m = acctMenuEl;
    acctMenuEl = null;
    try { m.hidden = true; m.style.display = 'none'; } catch (e) {}
    if (acctBtnEl) { try { acctBtnEl.setAttribute('aria-expanded', 'false'); } catch (e) {} acctBtnEl = null; }
    if (window.MH) { try { window.MH.close(m); } catch (e) {} }
    document.removeEventListener('click', acctOutside, true);
    document.removeEventListener('keydown', acctKey, true);
  }
  function openAcctMenu(menu, btn) {
    if (acctMenuEl && acctMenuEl !== menu) closeAcctMenu();
    menu.hidden = false; menu.style.display = 'block';
    btn.setAttribute('aria-expanded', 'true');
    acctMenuEl = menu; acctBtnEl = btn;
    if (window.MH) { try { window.MH.open(menu, closeAcctMenu); } catch (e) {} }
    document.addEventListener('click', acctOutside, true);
    document.addEventListener('keydown', acctKey, true);
  }

  function hubView() {
    var root = document.getElementById('deptLauncher');
    if (!root) return;
    if (acctMenuEl) closeAcctMenu();
    var soft = softNext; softNext = false;
    if (!soft) clearTimeout(meRetry);
    /* 화면을 갈아 끼우기 전에: 남아 있는 팝업·자동완성 목록을 걷어내고 맨 위에서 시작한다 (이전 탭 잔상 방지) */
    if (C.clearFloats) C.clearFloats();
    var backScroll = (!soft && window.__chBackScroll) ? window.__chBackScroll : null;
    if (backScroll) window.__chBackScroll = null;
    if (!soft && !backScroll) { try { window.scrollTo(0, 0); } catch (e) {} try { root.scrollTop = 0; } catch (e) {} }
    if (backScroll) {
      var restoreScroll = function () {
        try { if (root) root.scrollTop = backScroll.ly || 0; } catch (e) {}
        try { window.scrollTo(0, backScroll.y || 0); } catch (e) {}
      };
      setTimeout(restoreScroll, 0);
      setTimeout(restoreScroll, 60);
    }
    root.style.display = 'block';
    root.className = '';
    var u = getUser();
    if (!u) { /* 비로그인은 아무것도 못 본다 — 로그인 화면만 표시 */
      root.innerHTML = ''; root.style.display = 'none';
      if (C.authView) C.authView('login');
      return;
    }
    var isAdminUser = !!(u && C.cls && C.cls.canAdmin(u));
    var tab = sessionStorage.getItem(C.HUB_TAB_KEY) || 'home';
    if (tab === 'members' && !isAdminUser) tab = 'home';
    /* 교사 매뉴얼 탭 권한이 '없음'으로 바뀐 회원은 매뉴얼 화면 대신 부서 선택으로 돌려보낸다 */
    if (tab === 'manual' && C.featView && !C.featView(u, 'manual')) tab = 'home';
    /* 1226-10: 중고등부 메뉴·학생관리는 중고등부(mid) 권한이 있어야 들어간다 — 없으면 부서 선택으로 */
    if ((tab === 'youth-portal' || tab === 'youth-student') && u && C.perm(u, '중고등부') === 'none') {
      tab = 'home';
      try { sessionStorage.setItem(C.HUB_TAB_KEY, 'home'); } catch (e) {}
    }
    var youthTab = (tab === 'youth-portal' || tab === 'youth-student');
    /* 딥링크로 들어온 화면을 벗어나면(다른 탭·메뉴로 이동) 부서 고정을 풀어 준다 */
    var dap = C.deeplinkApplied ? C.deeplinkApplied() : null;
    if (dap && dap.tab !== tab && C.clearDeeplinkApplied) C.clearDeeplinkApplied();
    if (tab === 'acct' && u && C.perm(u, '유초등부') !== 'none') {
      if (C.clearDeeplinkApplied) C.clearDeeplinkApplied();
      /* 회계 화면으로 넘기는 동안 이 화면은 곧바로 비운다 (이전 탭이 비쳐 보이지 않게) */
      root.innerHTML = ''; root.style.display = 'none';
      window.chooseProgramDept('유초등부'); return;
    }
    root.innerHTML = '';
    var wrap = el('div', '', undefined, 'ch-wrap');
    /* 화면 조각을 만들기 전에 먼저 문서에 붙인다 — 캐시로 곧바로 그릴 때(0.1초 선표시)에도
       화면이 아직 붙기 전이라 그리기를 건너뛰는(C.alive) 일이 없도록. */
    root.appendChild(wrap);

    function go(t, fromAcctMenu) {
      if (t === 'acct' && u && C.perm(u, '유초등부') !== 'none') { root.innerHTML = ''; root.style.display = 'none'; window.chooseProgramDept('유초등부'); return; }
      sessionStorage.setItem(C.HUB_TAB_KEY, t);
      /* 계정 팝오버를 열면 MH 가 {mh:1} 히스토리 칸을 하나 쌓는다. 그 항목으로 화면을 옮길 때는
         새 칸을 또 쌓지 않고 그 mh 칸을 새 화면 칸으로 바꿔(뒤로가기 한 번에 이전 메뉴로 돌아가게) 둔다 */
      var mhState = false;
      try { mhState = !!(history.state && history.state.mh); } catch (e) {}
      var useReplace = !!(fromAcctMenu && mhState);
      if (window.NAV && (useReplace ? window.NAV.replace : window.NAV.push)) {
        if (useReplace) window.NAV.replace(t); else window.NAV.push(t);
      } else if (useReplace) {
        try { history.replaceState({ ch: 1, tab: t }, ''); } catch (e) {}
      }
      hubView();
      /* 1225-210: 화면을 그리면서 정해진 서브 상태(부서 기본값 등)를 지금 히스토리 칸 state.sub 에 맞춘다 */
      if (window.NAV && window.NAV.syncSub) window.NAV.syncSub(t);
    }
    function goBack() {
      /* 1225-210: 세부 화면 맨 위 「← 메뉴」 → 그 화면에 쌓인 서브탭 칸을 되돌아가 유초등부 메뉴(portal)로.
         유초등부 메뉴의 「← 부서」 → 부서 선택(home)으로(뒤로가기 1회와 같은 길). */
      if (tab === 'portal' || tab === 'youth-portal') {
        if (window.NAV && window.NAV.homeFromPortal) { window.NAV.homeFromPortal(); return; }
        go('home'); return;
      }
      if (window.NAV && window.NAV.toPortal) { window.NAV.toPortal(); return; }
      go(tab === 'home' ? 'portal' : 'portal');
    }

    /* 상단 한 줄 통합: [← 메뉴][화면 제목][계정/메뉴 ▾] — 관리자·내 정보·앱 설치·로그아웃은 계정 팝오버 하나로 묶어
       360px·390px 에서도 제목과 이름이 온전히 보이게 한다 */
    var curTab = null;
    TABS.forEach(function (t) { if (t[0] === tab) curTab = t; });
    var isYouthPortal = tab === 'youth-portal', isYouthStu = tab === 'youth-student';
    var topBackLbl = tab === 'members' ? '← 돌아가기' : ((curTab || isYouthStu) ? '← 메뉴' : '← 부서');
    var topBackTitle = tab === 'members' ? '돌아가기' : (isYouthStu ? '중고등부 메뉴로' : (curTab ? '유초등부 메뉴로' : '부서 선택으로'));
    var topTitle = tab === 'members' ? '회원 관리' : isYouthPortal ? '중고등부' : isYouthStu ? '학생 관리' : (curTab ? curTab[1] + ' ' + curTab[2] : '유초등부');
    var mergedTop = tab !== 'home';
    var top = el('div', '', undefined, 'ch-top' + (mergedTop ? ' ch-merged' : ''));
    if (!mergedTop) {
      top.appendChild(el('h1', '', '광양교회 교회학교'));
    } else {
      var bk = el('button', '', topBackLbl, 'ch-btn sm ch-back'); bk.type = 'button';
      bk.title = topBackTitle;
      bk.onclick = goBack;
      top.appendChild(bk);
      top.appendChild(el('strong', '', topTitle, 'ch-screen'));
      if (tab === 'sunday') {
        var sh = el('button', '', '🔗', 'ch-btn sm ch-share-btn');
        sh.type = 'button'; sh.title = '이번 주 주일 교회학교 안내 공유'; sh.setAttribute('aria-label', '주일 교회학교 공유');
        sh.onclick = function () { if (C.weeklyShare) C.weeklyShare(); };
        top.appendChild(sh);
      }
    }
    function installApp() {
      if (window.__installEv) { window.__installEv.prompt(); window.__installEv = null; }
      else C.alert('휴대폰 브라우저 메뉴에서 "홈 화면에 추가"(iPhone: 공유 버튼 → 홈 화면에 추가, Android: ⋮ → 앱 설치)를 선택하세요.');
    }
    var who = el('div', '', undefined, 'ch-who');
    if (u) {
      var acct = el('div', '', undefined, 'ch-acc');
      var ab = el('button', '', undefined, 'ch-btn sm ch-acc-btn'); ab.type = 'button'; ab.id = 'chAcctBtn';
      ab.setAttribute('aria-haspopup', 'menu'); ab.setAttribute('aria-expanded', 'false');
      ab.title = u.name + (/선생(님)?$/.test(u.name) ? '' : ' 선생님') + (isAdminUser ? ' (관리자)' : '') + ' · 계정 메뉴';
      ab.appendChild(el('span', '', (isAdminUser ? '👑 ' : '') + u.name, 'ch-acc-nm'));
      ab.appendChild(el('span', '', '▾', 'ch-acc-cv'));
      var adot = el('span', '', '', 'ch-acc-dot'); adot.id = 'chAccDot'; adot.style.display = 'none';
      ab.appendChild(adot);
      var menu = el('div', '', undefined, 'ch-acc-pop');
      menu.id = 'chAcctMenu'; menu.setAttribute('role', 'menu'); menu.hidden = true; menu.style.display = 'none';
      var ahd = el('div', '', undefined, 'ch-acc-hdr');
      ahd.appendChild(el('b', '', (isAdminUser ? '👑 ' : '') + u.name));
      ahd.appendChild(el('span', '', (isAdminUser ? '관리자' : '교사') + (u.dept ? ' · ' + u.dept : ''), 'ch-acc-role'));
      menu.appendChild(ahd);
      function accItem(icon, label, id, fn, cls) {
        var b = el('button', '', undefined, 'ch-acc-mi' + (cls ? ' ' + cls : ''));
        b.type = 'button'; b.setAttribute('role', 'menuitem');
        if (id) b.id = id;
        b.appendChild(el('span', '', icon, 'ch-acc-ic'));
        b.appendChild(el('span', '', label, 'ch-acc-lb'));
        if (fn) b.onclick = fn;
        return b;
      }
      if (isAdminUser) {
        var mb = accItem('👑', '회원 관리', 'chAdminBtn', function () { closeAcctMenu(); go('members', true); }, 'ch-cnt-btn');
        mb.title = '회원 관리 (반 · 회원 · 가입 승인 · 권한) · 관리자';
        var mbd = el('span', '', '', 'ch-cnt-badge'); mbd.id = 'chAdminBadge'; mbd.style.display = 'none';
        mb.appendChild(mbd);
        menu.appendChild(mb);
      }
      if (C.accountView) {
        menu.appendChild(accItem('🔑', '내 정보 변경', 'chAccInfo', function () { closeAcctMenu(); C.accountView(getUser()); }));
      }
      if (!window.matchMedia('(display-mode: standalone)').matches) {
        menu.appendChild(accItem('📲', '앱 설치', 'chAccInstall', function () { closeAcctMenu(); installApp(); }));
      }
      menu.appendChild(el('div', '', undefined, 'ch-acc-sep'));
      menu.appendChild(accItem('🚪', '로그아웃', 'chAccLogout', function () {
        closeAcctMenu();
        /* 로그아웃은 확인 팝업을 거쳐야 한다 (취소하면 그대로 머문다) */
        C.confirm('로그아웃하시겠어요?').then(function (ok) { if (ok) window.logoutUser(); });
      }));
      ab.onclick = function () { if (acctMenuEl === menu) closeAcctMenu(); else openAcctMenu(menu, ab); };
      acct.appendChild(ab); acct.appendChild(menu);
      who.appendChild(acct);
    } else {
      who.appendChild(el('span', '', '비로그인 (보기 전용)', 'ch-guest'));
      var li = el('button', '', '🔑 로그인', 'ch-btn sm primary'); li.type = 'button';
      li.onclick = function () { C.authView('login'); };
      who.appendChild(li);
    }
    wrap.appendChild(top);
    /* 계정/메뉴 버튼을 맨 위 첫 줄 오른쪽에 */
    who.style.marginLeft = 'auto';
    top.appendChild(who);

    if (tab === 'home') {
      /* 부서 선택 화면에서만: 화면 높이를 flex 로 나눠 카드 아래 남는 높이를 교육목표 포스터가 채운다(hub.css) */
      wrap.className += ' ch-home';
      root.className += ' is-home';
      var card = el('div', '', undefined, 'ch-card');
      card.appendChild(el('div', '', '부서를 선택하세요', 'ch-h2'));
      var row = el('div', '', undefined, 'ch-depts');
      C.DEPTS.forEach(function (d, i) {
        var pm = C.perm(u, d);
        var b = el('button', '', undefined, 'ch-dept ' + (i === 0 ? 'blue' : 'green')); b.type = 'button'; b.setAttribute('data-dept', d);
        b.appendChild(el('span', '', d));
        b.appendChild(el('small', '', d === '유초등부' ? '주일 교회학교 · 행사 · 학생 · 교사 · 교회학교 회계' : '학생 관리 · 교회학교 회계'));
        b.onclick = function () {
          if (d === '유초등부') { go('portal'); return; }
          if (pm === 'none') { if (!u) C.authView('login'); else C.alert(d + ' 메뉴 접근 권한이 없습니다. 관리자에게 요청하세요.'); return; }
          /* 1226-10: 중고등부도 유초등부처럼 메뉴 화면(중고등부 메뉴)을 먼저 연다 — 회계는 그 안의 카드로 */
          go('youth-portal');
        };
        row.appendChild(b);
      });
      card.appendChild(row);
      wrap.appendChild(card);
      /* 교육목표 포스터: 부서 선택 카드 아래 남은 세로 공간에 꽉 차게(스크롤 없이, 비율 유지) */
      var poster = el('div', '', undefined, 'ch-poster');
      var pimg = document.createElement('img');
      pimg.src = 'assets/edu-goal.jpg?v=1217-40';
      pimg.alt = '교회학교 교육목표 — 하나님을 경외하고 그 명령을 지킬지어다 (전도서 12:13) · 생명의 원천 · 진리를 깨달아 구원 · 온전하게 · 선한일에 봉사';
      pimg.decoding = 'async';
      pimg.draggable = false;
      poster.appendChild(pimg);
      wrap.appendChild(poster);
    } else if (tab === 'members') {
      wrap.className += ' ch-members';
      /* 관리자 탭: 권한 · 반 관리 · 기본 목록 · 백업 (가입 승인은 권한 화면 안) */
      var atab = sessionStorage.getItem('church_admin_tab') || 'perm';
      try { if (!sessionStorage.getItem('church_admin_tab')) sessionStorage.setItem('church_admin_tab', atab); } catch (e) {}
      var seg = el('div', '', undefined, 'ch-admintabs');
      [['perm', '👑 권한'], ['cls', '🏫 반 관리'], ['mst', '📚 기본 목록 관리'], ['log', '🧾 수정 이력'], ['bak', '💾 백업']].forEach(function (t) {
        var b = el('button', '', t[1], 'ch-btn sm' + (atab === t[0] ? ' primary' : '')); b.type = 'button';
        b.onclick = function () { sessionStorage.setItem('church_admin_tab', t[0]); if (window.NAV && window.NAV.pushSub) window.NAV.pushSub('members'); hubView(); };
        seg.appendChild(b);
      });
      wrap.appendChild(seg);
      var mc = el('div', 'margin-top:10px;', undefined, 'ch-card');
      wrap.appendChild(mc);
      if (atab === 'cls' && C.classesView) C.classesView(mc, u);
      else if (atab === 'mst' && C.mastersAdminView) C.mastersAdminView(mc, u);
      else if (atab === 'log' && C.auditView) C.auditView(mc, u);
      else if (atab === 'bak' && C.backupSection) C.backupSection(mc);
      else C.membersView(mc, u);
    } else if (tab === 'portal') {
      /* 포털 공지·건의 버튼은 상단바 아래 전용 줄에 좌우 균형(2열)으로 둔다 (noticeAdminBar/feedbackBar가 .ch-nav에 붙인다). */
      wrap.appendChild(el('div', '', undefined, 'ch-nav ch-nav-tools'));
    } else if (tab === 'youth-portal') {
      /* 1226-10: 중고등부는 카드 2개(학생 관리 · 회계)만 */
      wrap.className += ' ch-portal';
    }
    if (tab === 'portal') {
      /* 5개 메뉴를 1열 세로(1×5)로 크게 나열 — 부서 선택 후 첫 화면 */
      wrap.className += ' ch-portal'; /* 화면 높이에 맞춰 메뉴가 남은 높이를 채우게(hub.css) */
      var SUB = { sunday: '이번 주 공과 · 찬율 · 암송 · 담당자', event: '행사 일정 · 준비물 체크', student: '출석 · 달란트 · 생일 · 결석', teacher: '주일·수요 출석 · 교사 현황 · 교제록', manual: '운영 기준 · 교사 안내', acct: '지출 · 수입 · 영수증' };
      var bar = el('div', '', undefined, 'ch-menu');
      TABS.forEach(function (t) {
        /* 교사 매뉴얼도 탭별 권한(featView 'manual')을 따른다 — 권한을 따로 정하지 않은 회원은 열람 가능 */
        var locked = t[0] === 'acct' ? (C.perm(u, '유초등부') === 'none') : !!(C.featView && !C.featView(u, t[0]));
        var b = el('button', '', undefined, 'ch-menu-item ' + t[0] + (locked ? ' locked' : '')); b.type = 'button'; b.setAttribute('data-tab', t[0]);
        b.appendChild(el('span', '', t[1], 'ic'));
        var tx = el('span', '', undefined, 'tx');
        tx.appendChild(el('span', '', (locked ? '🔒 ' : '') + t[2], 'nm'));
        tx.appendChild(el('span', '', SUB[t[0]] || '', 'sub'));
        b.appendChild(tx);
        b.appendChild(el('span', '', '›', 'go'));
        b.onclick = function () {
          if (t[0] === 'acct' && !u) { sessionStorage.setItem(C.HUB_TAB_KEY, 'acct'); C.authView('login'); return; }
          if (locked) { if (t[0] === 'acct') go('acct'); else C.alert('이 메뉴는 접근 권한이 없습니다. 관리자에게 요청하세요.'); return; }
          dotMarkSeen(u, t[0]);
          go(t[0]);
        };
        bar.appendChild(b);
      });
      if (C.noticeAdminBar) C.noticeAdminBar(wrap, u);
      /* 📢 전체공지 바로 옆에 💡 개선 건의 — 관리자가 아니어도 누구나 보낼 수 있다 */
      if (C.feedbackBar) C.feedbackBar(wrap, u);
      /* 1223-158: 사용자 요청으로 메인 홈(portal)에는 '📅 다가오는 일정 (2주)' 카드를 띄우지 않는다 */
      wrap.appendChild(bar);
    } else if (tab === 'youth-portal') {
      /* 1226-10: 유초등부 메뉴(portal)와 같은 양식의 1열 카드 2개 — 학생 관리(중고등부 전용) · 회계(기존 중고등부 회계) */
      var ybar = el('div', '', undefined, 'ch-menu ch-youth-menu');
      var YSUB = { 'youth-student': '출석체크 · 출석현황 · 학생 명단', acct: '지출 · 수입 · 영수증' };
      [['youth-student', 'student', '👥', '학생 관리'], ['acct', 'acct', '💰', '회계']].forEach(function (m) {
        var locked = m[0] === 'acct' && C.perm(u, '중고등부') === 'none';
        var yb = el('button', '', undefined, 'ch-menu-item ' + m[1] + (locked ? ' locked' : '')); yb.type = 'button';
        yb.setAttribute('data-ytab', m[0]);
        yb.appendChild(el('span', '', m[2], 'ic'));
        var ytx = el('span', '', undefined, 'tx');
        ytx.appendChild(el('span', '', (locked ? '🔒 ' : '') + m[3], 'nm'));
        ytx.appendChild(el('span', '', YSUB[m[0]] || '', 'sub'));
        yb.appendChild(ytx);
        yb.appendChild(el('span', '', '›', 'go'));
        yb.onclick = function () {
          if (m[0] === 'acct') {
            if (!u) { C.authView('login'); return; }
            if (C.perm(u, '중고등부') === 'none') { C.alert('교회학교 회계 접근 권한이 없습니다. 관리자에게 요청하세요.'); return; }
            window.chooseProgramDept('중고등부');
            return;
          }
          go('youth-student');
        };
        ybar.appendChild(yb);
      });
      wrap.appendChild(ybar);
    } else if (tab === 'youth-student') {
      var ybody = el('div', '', undefined, 'ch-card tab-student');
      wrap.appendChild(ybody);
      if (C.youthStudentsView) C.youthStudentsView(ybody, u);
      else ybody.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 학생 관리 화면을 불러오지 못했습니다.'));
    } else if (tab !== 'home' && tab !== 'members') {
      var body = el('div', '', undefined, 'ch-card tab-' + tab); /* 메인 메뉴 라인색을 세부 화면까지 이어받는다 (hub.css .tab-*) */
      wrap.appendChild(body);
      if (tab === 'acct') {
        body.appendChild(el('div', '', u ? '🔒 교회학교 회계 접근 권한이 없습니다. 관리자에게 권한을 요청하세요.' : '🔒 교회학교 회계는 권한이 있는 회원만 이용할 수 있습니다. 로그인하세요.', 'ch-h2'));
        if (!u) {
          var lb = el('button', '', '🔑 로그인 / 회원가입', 'ch-btn primary'); lb.type = 'button';
          lb.onclick = function () { C.authView('login'); };
          body.appendChild(lb);
        }
      } else if (tab === 'teacher' && C.teachersView) {
        var tdl = C.deeplinkApplied ? C.deeplinkApplied('teacher') : null;
        C.teachersView(body, u, tdl && tdl.div ? tdl.div : '');
      } else if (tab === 'manual' && C.manualView) {
        if (C.featView && !C.featView(u, 'manual')) body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 교사 매뉴얼 열람 권한이 없습니다. 관리자에게 요청하세요.'));
        else C.manualView(body, u);
      } else {
        C.moduleView(body, tab, u);
      }
    }
    /* 유초등부 화면에 들어오면 아직 확인하지 않은 전체공지를 팝업으로 보여준다 */
    var pushNotice = !!(dap && dap.push === 'notice');
    if (u && tab !== 'home' && tab !== 'members' && !youthTab && C.noticeCheck) C.noticeCheck(u, pushNotice);
    if (pushNotice && C.clearDeeplinkApplied) C.clearDeeplinkApplied();
    if (u && tab !== 'home' && tab !== 'members' && !youthTab && C.notifyCheck) C.notifyCheck(u);
    if (u && C.pushSync) C.pushSync(u);
    if (u && C.pushIntro) setTimeout(function () { C.pushIntro(u); }, 600);
    if (isAdminUser) paintPendingBadge();
    if (u && (tab === 'home' || tab === 'portal')) paintDots(u);
    /* 화면 전환·초기 진입 때마다 최신 권한을 조용히 확인한다 (바뀌었으면 위 화면을 다시 그림) */
    if (!soft) queueMeRefresh();
  }
  C.hubView = hubView;

  /* 로그인 뒤 메인 화면(부서 선택·유초등부 메뉴)이 열리면 사용자가 탭을 누르기 전에 주요 데이터를
     조용히 미리 받아 캐시에 채워 둔다. 화면 전환과 충돌하지 않게 잠시 뒤 작은 묶음으로 나눠 받는다. */
  var prefetched = false;
  function prefetchMain(u) {
    if (prefetched || !u || !C.loadPaths) return;
    /* 처음부터 세부 탭으로 복원돼 열려도 미리 받아 둔다 (예전에는 메인에서만 받아
       바로 학생관리로 들어가면 캐시가 비어 「불러오는 중...」이 길었다) */
    prefetched = true;
    var paths = ['church_teachers', 'church_classes', 'church_curriculum', 'church_sharefmt', 'church_teacher_att', 'church_teacher_absn', 'church_teacher_off', 'church_teacher_fellowship', 'church_events', 'church_evatt', 'church_event_tags', 'church_users', 'church_manual', 'church_manual_cats'];
    ['elem', 'kinder'].forEach(function (d) {
      paths.push('church_week_' + d, 'church_stu_' + d, 'church_att_' + d, 'church_tal_' + d, 'church_talset_' + d, 'church_absn_' + d, 'church_off_' + d, 'church_talper_' + d, 'church_taluse_' + d);
    });
    /* 생활기록부는 크기가 커서 맨 뒤에 받는다 (학생관리 핵심 데이터가 먼저 채워지게) */
    paths.push('church_record_elem', 'church_record_kinder');
    /* 이미 캐시에 있는 경로는 건너뛴다 (탭을 먼저 눌러 받아 둔 값은 다시 받지 않음) */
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
  var deniedAlert = null;
  if (sessionStorage.getItem('church_denied')) {
    sessionStorage.removeItem('church_denied');
    deniedAlert = C.alert('교회학교 회계 접근 권한이 없습니다. 관리자에게 요청하세요.');
  }
  var u0 = getUser();
  if (!u0) return;
  if (deniedAlert) deniedAlert.then(function () { prefetchMain(u0); });
  else prefetchMain(u0);
})();
