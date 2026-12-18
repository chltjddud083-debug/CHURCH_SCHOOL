/* 첫 화면: 부서 선택 → 유초등부는 메뉴(주일 교회학교 / 행사관리 / 학생관리 / 교사 출석체크 / 교회학교 회계) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el, getUser = C.getUser;
  var TABS = [['sunday', '⛪', '주일 교회학교'], ['event', '🎉', '행사관리'], ['student', '🧑‍🎓', '학생관리'], ['teacher', '👩‍🏫', '교사 출석체크'], ['manual', '📘', '교사 매뉴얼'], ['acct', '💰', '교회학교 회계']];

  function hubView() {
    var root = document.getElementById('deptLauncher');
    if (!root) return;
    /* 화면을 갈아 끼우기 전에: 남아 있는 팝업·자동완성 목록을 걷어내고 맨 위에서 시작한다 (이전 탭 잔상 방지) */
    if (C.clearFloats) C.clearFloats();
    try { window.scrollTo(0, 0); } catch (e) {}
    root.style.display = 'block';
    root.className = '';
    var u = getUser();
    var isAdminUser = !!(u && C.cls && C.cls.canAdmin(u));
    var tab = sessionStorage.getItem(C.HUB_TAB_KEY) || 'home';
    if (tab === 'members' && !isAdminUser) tab = 'home';
    /* 교사 매뉴얼 탭 권한이 '없음'으로 바뀐 회원은 매뉴얼 화면 대신 부서 선택으로 돌려보낸다 */
    if (tab === 'manual' && C.featView && !C.featView(u, 'manual')) tab = 'home';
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

    var top = el('div', '', undefined, 'ch-top');
    top.appendChild(el('h1', '', '광양교회 교회학교'));
    var who = el('div', '', undefined, 'ch-who');
    if (u) {
      var wnm = el('span', '', (isAdminUser ? '👑 ' : '') + u.name); wnm.title = u.name + (/선생(님)?$/.test(u.name) ? '' : ' 선생님') + (isAdminUser ? ' (관리자)' : '');
      who.appendChild(wnm);
      if (isAdminUser) {
        var mb = el('button', '', '관리자', 'ch-btn sm'); mb.type = 'button'; mb.title = '관리자 (반 · 회원 · 가입 승인 · 권한)';
        mb.onclick = function () { go('members'); };
        who.appendChild(mb);
      }
      if (C.accountView) {
        var pb = el('button', '', '🔑', 'ch-btn sm'); pb.type = 'button'; pb.title = '내 정보 변경 (소속·아이디·비밀번호)';
        pb.setAttribute('aria-label', '내 정보 변경');
        pb.onclick = function () { C.accountView(getUser()); };
        who.appendChild(pb);
      }
      var lo = el('button', '', '로그아웃', 'ch-btn sm'); lo.type = 'button';
      lo.onclick = function () { window.logoutUser(); };
      who.appendChild(lo);
    } else {
      who.appendChild(el('span', '', '비로그인 (보기 전용)', 'ch-guest'));
      var li = el('button', '', '🔑 로그인', 'ch-btn sm primary'); li.type = 'button';
      li.onclick = function () { C.authView('login'); };
      who.appendChild(li);
    }
    if (!window.matchMedia('(display-mode: standalone)').matches) {
      var ib = el('button', '', '📲', 'ch-btn sm ch-install'); ib.type = 'button'; ib.title = '앱 설치';
      ib.onclick = function () {
        if (window.__installEv) { window.__installEv.prompt(); window.__installEv = null; }
        else alert('휴대폰 브라우저 메뉴에서 "홈 화면에 추가"(iPhone: 공유 버튼 → 홈 화면에 추가, Android: ⋮ → 앱 설치)를 선택하세요.');
      };
      top.appendChild(ib);
    }
    wrap.appendChild(top);
    /* 이름·회원·🔑·로그아웃을 맨 위 첫 줄 오른쪽에 컴팩트하게 */
    who.style.marginLeft = 'auto';
    top.appendChild(who);

    function go(t) {
      if (t === 'acct' && u && C.perm(u, '유초등부') !== 'none') { root.innerHTML = ''; root.style.display = 'none'; window.chooseProgramDept('유초등부'); return; }
      sessionStorage.setItem(C.HUB_TAB_KEY, t);
      if (window.NAV) window.NAV.push(t);
      hubView();
    }
    function goBack() {
      if (history.state && history.state.ch === 1 && history.state.tab !== 'home') history.back(); else go('home');
    }

    if (tab === 'home') {
      /* 부서 선택 화면에서만: 화면 높이를 flex 로 나눠 카드 아래 남는 높이를 교육목표 포스터가 채운다(hub.css) */
      wrap.className += ' ch-home';
      root.className += ' is-home';
      var card = el('div', '', undefined, 'ch-card');
      card.appendChild(el('div', '', '부서를 선택하세요', 'ch-h2'));
      var row = el('div', '', undefined, 'ch-depts');
      C.DEPTS.forEach(function (d, i) {
        var pm = C.perm(u, d);
        var b = el('button', '', undefined, 'ch-dept ' + (i === 0 ? 'blue' : 'green')); b.type = 'button';
        b.appendChild(el('span', '', d));
        b.appendChild(el('small', '', d === '유초등부' ? '주일 교회학교 · 행사 · 학생 · 교사 · 교회학교 회계' : '교회학교 회계'));
        b.appendChild(el('small', '', u ? (pm === 'edit' ? '' : C.PLABEL[pm]) : '로그인하면 권한에 따라 이용'));
        b.onclick = function () {
          if (d === '유초등부') { go('portal'); return; }
          if (pm === 'none') { if (!u) C.authView('login'); else alert('교회학교 회계 접근 권한이 없습니다. 관리자에게 요청하세요.'); return; }
          window.chooseProgramDept(d);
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
      var back = el('button', '', '← 돌아가기', 'ch-btn sm'); back.type = 'button';
      back.onclick = goBack;
      wrap.appendChild(back);
      /* 관리자 탭: 권한 · 반 관리 · 기본 목록 · 백업 (가입 승인은 권한 화면 안) */
      var atab = sessionStorage.getItem('church_admin_tab') || 'perm';
      var seg = el('div', '', undefined, 'ch-admintabs');
      [['perm', '👑 권한'], ['cls', '🏫 반 관리'], ['mst', '📚 기본 목록 관리'], ['bak', '💾 백업']].forEach(function (t) {
        var b = el('button', '', t[1], 'ch-btn sm' + (atab === t[0] ? ' primary' : '')); b.type = 'button';
        b.onclick = function () { sessionStorage.setItem('church_admin_tab', t[0]); hubView(); };
        seg.appendChild(b);
      });
      wrap.appendChild(seg);
      var mc = el('div', 'margin-top:10px;', undefined, 'ch-card');
      wrap.appendChild(mc);
      if (atab === 'cls' && C.classesView) C.classesView(mc, u);
      else if (atab === 'mst' && C.mastersAdminView) C.mastersAdminView(mc, u);
      else if (atab === 'bak' && C.backupSection) C.backupSection(mc);
      else C.membersView(mc, u);
    } else {
      var cur = null;
      TABS.forEach(function (t) { if (t[0] === tab) cur = t; });
      var nav = el('div', '', undefined, 'ch-nav');
      var bk = el('button', '', cur ? '← 유초등부 메뉴' : '← 부서 선택', 'ch-btn sm'); bk.type = 'button';
      bk.onclick = goBack;
      nav.appendChild(bk);
      nav.appendChild(el('strong', '', cur ? cur[1] + ' ' + cur[2] : '유초등부'));
      if (tab === 'sunday') {
        var sh = el('button', '', '🔗 공유', 'ch-btn sm ch-share-btn');
        sh.type = 'button'; sh.title = '이번 주 주일 교회학교 안내 공유'; sh.setAttribute('aria-label', '주일 교회학교 공유');
        sh.onclick = function () { if (C.weeklyShare) C.weeklyShare(); };
        nav.appendChild(sh);
      }
      wrap.appendChild(nav);
    }
    if (tab === 'portal') {
      /* 5개 메뉴를 1열 세로(1×5)로 크게 나열 — 부서 선택 후 첫 화면 */
      wrap.className += ' ch-portal'; /* 화면 높이에 맞춰 메뉴가 남은 높이를 채우게(hub.css) */
      var SUB = { sunday: '이번 주 공과 · 찬율 · 암송 · 담당자', event: '행사 일정 · 준비물 체크', student: '출석 · 달란트 · 생일 · 결석', teacher: '주일·수요 출석 · 교사 현황', manual: '운영 기준 · 교사 안내', acct: '지출 · 수입 · 영수증' };
      var bar = el('div', '', undefined, 'ch-menu');
      TABS.forEach(function (t) {
        /* 교사 매뉴얼도 탭별 권한(featView 'manual')을 따른다 — 권한을 따로 정하지 않은 회원은 열람 가능 */
        var locked = t[0] === 'acct' ? (C.perm(u, '유초등부') === 'none') : !!(C.featView && !C.featView(u, t[0]));
        var b = el('button', '', undefined, 'ch-menu-item ' + t[0] + (locked ? ' locked' : '')); b.type = 'button';
        b.appendChild(el('span', '', t[1], 'ic'));
        var tx = el('span', '', undefined, 'tx');
        tx.appendChild(el('span', '', (locked ? '🔒 ' : '') + t[2], 'nm'));
        tx.appendChild(el('span', '', SUB[t[0]] || '', 'sub'));
        b.appendChild(tx);
        b.appendChild(el('span', '', '›', 'go'));
        b.onclick = function () {
          if (t[0] === 'acct' && !u) { sessionStorage.setItem(C.HUB_TAB_KEY, 'acct'); C.authView('login'); return; }
          if (locked) { if (t[0] === 'acct') go('acct'); else alert('이 메뉴는 접근 권한이 없습니다. 관리자에게 요청하세요.'); return; }
          go(t[0]);
        };
        bar.appendChild(b);
      });
      if (C.noticeAdminBar) C.noticeAdminBar(wrap, u);
      /* 📢 전체공지 바로 옆에 💡 개선 건의 — 관리자가 아니어도 누구나 보낼 수 있다 */
      if (C.feedbackBar) C.feedbackBar(wrap, u);
      wrap.appendChild(bar);
    } else if (tab !== 'home' && tab !== 'members') {
      var body = el('div', '', undefined, 'ch-card');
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
    if (u && tab !== 'home' && tab !== 'members' && C.noticeCheck) C.noticeCheck(u);
  }
  C.hubView = hubView;

  /* 로그인 뒤 메인 화면(부서 선택·유초등부 메뉴)이 열리면 사용자가 탭을 누르기 전에 주요 데이터를
     조용히 미리 받아 캐시에 채워 둔다. 화면 전환과 충돌하지 않게 잠시 뒤 작은 묶음으로 나눠 받는다. */
  var prefetched = false;
  function prefetchMain(u) {
    if (prefetched || !u || !C.loadPaths) return;
    var tab = sessionStorage.getItem(C.HUB_TAB_KEY) || 'home';
    if (tab !== 'home' && tab !== 'portal') return;
    prefetched = true;
    var paths = ['church_teachers', 'church_classes', 'church_curriculum', 'church_sharefmt', 'church_teacher_att', 'church_teacher_absn', 'church_teacher_off', 'church_events', 'church_evatt', 'church_manual', 'church_manual_cats'];
    ['elem', 'kinder'].forEach(function (d) {
      paths.push('church_week_' + d, 'church_stu_' + d, 'church_att_' + d, 'church_tal_' + d, 'church_talset_' + d, 'church_absn_' + d, 'church_off_' + d, 'church_talper_' + d, 'church_taluse_' + d);
    });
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
  if (sessionStorage.getItem('church_denied')) {
    sessionStorage.removeItem('church_denied');
    alert('교회학교 회계 접근 권한이 없습니다. 관리자에게 요청하세요.');
  }
  var u0 = getUser();
  if (!u0) return;
  prefetchMain(u0);
  C.api('/' + u0.key, 'GET').then(function (rec) {
    if (!rec) { window.logoutUser(); return; }
    var before = JSON.stringify([u0.role, u0.perms, u0.dept]);
    C.setSession(u0.key, rec);
    if (JSON.stringify([rec.role || 'user', rec.perms || {}, rec.dept || '']) !== before) hubView();
  }).catch(function () {});
})();
