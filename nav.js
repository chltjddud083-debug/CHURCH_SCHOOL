/* 뒤로가기 처리: 화면 단계 이동 + 첫 화면에서 두 번 눌러 종료 */
(function () {
  var hubMode = !!window.__gateMode;
  var TAB_KEY = 'church_hub_tab';
  function tabNow() { return sessionStorage.getItem(TAB_KEY) || 'home'; }
  var st = history.state;

  /* 실제 방문 순서 스택(유초등부 메뉴 탭) — 뒤로가기는 들어갔던 순서의 역방향으로 돌아간다.
     같은 순서를 히스토리 칸(state.tab)에도, sessionStorage 에도 남겨 새로고침·회계 왕복 뒤에도 되살린다.
     연속 중복은 쌓지 않고, 최대 VISIT_MAX 개까지만 보관한다. */
  var VISIT_KEY = 'ch_visit_stack';
  var VISIT_MAX = 40;
  function readVisits() {
    try {
      var a = JSON.parse(sessionStorage.getItem(VISIT_KEY) || '[]');
      if (!Array.isArray(a)) return [];
      return a.filter(function (x) { return typeof x === 'string' && x && x !== 'acct'; });
    } catch (e) { return []; }
  }
  function ensureHomeFirst(a) {
    var i = a.indexOf('home');
    if (i < 0) a.unshift('home');
    else if (i > 0) a = a.slice(i);
    return a;
  }
  function writeVisits(a) {
    a = ensureHomeFirst(a.slice());
    if (a.length > VISIT_MAX) {
      var keep = [a[0]];
      var rest = a.slice(a.length - (VISIT_MAX - 1));
      for (var i = 0; i < rest.length; i++) if (keep[keep.length - 1] !== rest[i]) keep.push(rest[i]);
      a = keep;
    }
    try {
      if (a.length) sessionStorage.setItem(VISIT_KEY, JSON.stringify(a));
      else sessionStorage.removeItem(VISIT_KEY);
    } catch (e) {}
  }
  function defaultVisits(cur) {
    var a = ['home'];
    if (cur && cur !== 'home' && cur !== 'acct') {
      a.push('portal');
      if (cur !== 'portal') a.push(cur);
    }
    return a;
  }
  /* 저장된 방문 순서를 현재 탭까지만 남기고(뒤로가기 위치와 맞춤), 없으면 기본 순서로 */
  function visitsInit(cur) {
    var a = readVisits();
    var i = a.lastIndexOf(cur);
    if (i >= 0) a = a.slice(0, i + 1);
    else a = defaultVisits(cur);
    writeVisits(a);
    return readVisits();
  }
  function visitPush(tab) {
    if (!tab || tab === 'acct') return;
    var a = readVisits();
    if (a.length && a[a.length - 1] === tab) return;
    a.push(tab);
    writeVisits(a);
  }
  function visitReplace(tab) {
    if (!tab) return;
    if (tab === 'home') { writeVisits(['home']); return; }
    if (tab === 'acct') return;
    var a = readVisits();
    if (a.length >= 2 && a[a.length - 2] === tab) a.pop();
    else if (a.length) a[a.length - 1] = tab;
    else a = ['home', tab];
    writeVisits(a);
  }
  function visitBackTo(tab) {
    if (!tab) return;
    if (tab === 'home') { writeVisits(['home']); return; }
    var a = readVisits();
    var i = -1;
    for (var k = a.length - 2; k >= 0; k--) { if (a[k] === tab) { i = k; break; } }
    if (i >= 0) a = a.slice(0, i + 1);
    else { if (!a.length) a = ['home']; if (a[a.length - 1] !== tab) a.push(tab); }
    writeVisits(a);
  }

  var EXIT_TIP_MS = 2500;
  var exitTip = null, exitTipTimer = null, exitArmTimer = null;

  function clearExitTip() {
    if (exitTipTimer) { clearTimeout(exitTipTimer); exitTipTimer = null; }
    if (exitTip && exitTip.parentNode) exitTip.parentNode.removeChild(exitTip);
    exitTip = null;
  }
  function cancelExitArm() {
    if (exitArmTimer) { clearTimeout(exitArmTimer); exitArmTimer = null; }
  }
  function showExitTip(text) {
    if (exitTip) return;
    var tip = document.createElement('div');
    tip.id = 'chExitTip';
    tip.setAttribute('role', 'status');
    tip.textContent = text || '뒤로가기를 한 번 더 누르면 종료됩니다';
    /* 우측 아래 빠른 이동 버튼(맨위·맨아래·홈, 3×38px+간격)과 겹치지 않게 그 위로 올린다 */
    var fab = document.getElementById('chFabStack');
    var fabOn = !!(fab && !fab.classList.contains('ch-fab-hide'));
    tip.style.cssText = 'position:fixed;left:50%;bottom:' + (fabOn ? 'calc(154px + env(safe-area-inset-bottom, 0px))' : '36px') + ';transform:translateX(-50%);z-index:99999;background:rgba(15,23,42,.88);color:#fff;padding:12px 18px;border-radius:999px;font-size:14px;font-weight:600;white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none';
    document.body.appendChild(tip);
    exitTip = tip;
  }
  /* 첫 화면(base)에서 뒤로가기 1회: 팝업 없이 토스트만 띄운다.
     이때 바로 pushState 하지 않는다 — 2.5초 안에 뒤로가기를 한 번 더 누르면
     첫 히스토리 엔트리에서 OS/브라우저가 앱을 실제로 종료한다.
     2.5초 동안 앱에 머물러 있으면(화면이 보이고, 아직 base 상태일 때만) home 항목을 다시 쌓아 안전장치를 복구한다. */
  function onBaseBack() {
    cancelExitArm();
    clearExitTip();
    showExitTip();
    exitTipTimer = setTimeout(function () {
      exitTipTimer = null;
      if (exitTip && exitTip.parentNode) exitTip.parentNode.removeChild(exitTip);
      exitTip = null;
    }, EXIT_TIP_MS);
    exitArmTimer = setTimeout(function () {
      exitArmTimer = null;
      if (document.hidden) return;
      if (!(history.state && history.state.ch === 'base')) return;   /* 다른 탭으로 이동했거나 스택이 바뀌었으면 복구하지 않는다 */
      history.pushState({ ch: 1, tab: 'home' }, '');
    }, EXIT_TIP_MS);
  }

  /* 탭을 떠날 때 그 탭의 스크롤 자리를 지금 히스토리 칸에 적어 둔다.
     뒤로가기로 돌아오면 맨 위가 아니라 보던 자리에서 이어 본다. */
  function scrollNow() {
    var l = document.getElementById('deptLauncher');
    return { y: window.pageYOffset || 0, ly: l ? (l.scrollTop || 0) : 0 };
  }
  function saveScroll() {
    try {
      var s = history.state;
      if (s && s.ch === 1) history.replaceState({ ch: 1, tab: s.tab || tabNow(), scroll: scrollNow() }, '');
    } catch (e) {}
  }
  window.NAV = {
    push: function (tab) { cancelExitArm(); clearExitTip(); saveScroll(); history.pushState({ ch: 1, tab: tab, scroll: { y: 0, ly: 0 } }, ''); if (hubMode) visitPush(tab); },
    replace: function (tab) { cancelExitArm(); clearExitTip(); history.replaceState({ ch: 1, tab: tab, scroll: scrollNow() }, ''); if (hubMode) visitReplace(tab); },
    /* 방문 스택(읽기 전용) — 검증·디버그용 */
    visits: function () { return readVisits(); },
    /* 우측 아래 동그라미 홈 버튼: 허브에서는 유초등부 메뉴(portal)로, 부서 선택에서는 그대로,
       회계에서는 메뉴 버튼과 같은 길(미저장 확인 후 한 번에)로 나간다 */
    goHome: function () {
      if (!hubMode) {
        var leave = function () { window.__acctLeaveNow = true; history.back(); };
        if (window.__acctConfirmLeave) { window.__acctConfirmLeave().then(function (ok) { if (ok) leave(); }); }
        else leave();
        return;
      }
      var cur = tabNow();
      var target = cur === 'home' ? 'home' : 'portal';
      if (cur === target) return;
      sessionStorage.setItem(TAB_KEY, target);
      window.NAV.push(target);
      if (window.CH) window.CH.hubView();
    }
  };
  if (hubMode) { try { history.scrollRestoration = 'manual'; } catch (e) {} }

  if (hubMode) {
    if (st && st.ch === 1) {
      /* 새로고침: 브라우저 히스토리 칸은 그대로 남아 있으니 방문 스택만 현재 탭에 맞춘다 */
      history.replaceState({ ch: 1, tab: tabNow() }, '');
      visitsInit(tabNow());
    } else {
      /* 처음 열기(또는 회계에서 돌아옴): 저장해 둔 실제 방문 순서대로 히스토리를 다시 깐다 */
      var vs = visitsInit(tabNow());
      history.replaceState({ ch: 'base' }, '');
      for (var vi = 0; vi < vs.length; vi++) history.pushState({ ch: 1, tab: vs[vi], scroll: { y: 0, ly: 0 } }, '');
    }
    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state;
      if (s && s.ch === 'base') {
        sessionStorage.setItem(TAB_KEY, 'home');
        writeVisits(['home']);
        if (window.CH) window.CH.hubView();
        onBaseBack();
        return;
      }
      if (s && s.ch === 1) {
        cancelExitArm();
        var g = document.getElementById('authGate');
        if (g) g.style.display = 'none';
        sessionStorage.setItem(TAB_KEY, s.tab || 'home');
        visitBackTo(s.tab || 'home');
        /* 뒤로가기로 돌아온 탭은 보던 스크롤 자리에서 이어 본다 (hub.js 가 소비) */
        window.__chBackScroll = s.scroll || { y: 0, ly: 0 };
        if (window.CH) window.CH.hubView();
      }
    });
  } else {
    /* 회계 화면: 세부에서는 뒤로가기로 항목전체로 돌아가고, 항목전체에서는 뒤로가기 두 번으로 홈(메인 메뉴)에 간다.
       1번째는 머물며 안내만 띄우고, 안내가 떠 있는 동안(2.5초) 2번째를 누르면 나간다.
       상단 「← 메뉴」 버튼은 __acctLeaveNow 표시를 달고 한 번에 나간다(portal-bar.js). */
    /* 뒤로가기 때 브라우저가 이전 히스토리 칸의 스크롤(맨 위)로 되돌리지 않게 한다 — 그 자리에서 뒤로가기 */
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    var acctArmed = false, acctArmTimer = null;
    function disarmAcct() {
      acctArmed = false;
      if (acctArmTimer) { clearTimeout(acctArmTimer); acctArmTimer = null; }
      clearExitTip();
    }
    function leaveAcct(s) {
      disarmAcct();
      var t = s && s.ch === 1 && s.tab ? s.tab : null;
      if (!t || t === 'acct') t = sessionStorage.getItem('church_program_dept') === '유초등부' ? 'portal' : 'home';
      sessionStorage.setItem(TAB_KEY, t);
      sessionStorage.removeItem('church_program_dept');
      location.reload();
    }
    if (!(st && (st.ch === 'acct' || st.ch === 'acctGuard'))) {
      history.replaceState({ ch: 'base' }, '');
      history.pushState({ ch: 1, tab: 'home' }, '');
      if (sessionStorage.getItem('church_program_dept') === '유초등부') history.pushState({ ch: 1, tab: 'portal' }, '');
      history.pushState({ ch: 'acct' }, '');
    }
    /* 뒤로가기 1번째를 가로챌 칸을 항상 맨 위에 둔다 (진입 경로와 상관없이 두 번 눌러야 나가게) */
    if (!(history.state && history.state.ch === 'acctGuard')) history.pushState({ ch: 'acctGuard' }, '');
    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state;
      if (window.__acctLeaveNow) { window.__acctLeaveNow = false; leaveAcct(s); return; }
      /* 세부 화면에서 뒤로가기: 홈으로 나가지 않고 항목전체(항목 목록)로 돌아간다.
         작성 중 지출 확인 팝업에서 취소하면 세부 화면에 그대로 머문다. */
      if (window.__acctInDetail && window.__acctInDetail()) {
        disarmAcct();
        history.pushState({ ch: 'acctGuard' }, '');
        if (window.__acctBackToList) window.__acctBackToList();
        return;
      }
      if (!acctArmed) {
        acctArmed = true;
        history.pushState({ ch: 'acctGuard' }, '');
        clearExitTip();
        showExitTip(sessionStorage.getItem('church_program_dept') === '유초등부'
          ? '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다'
          : '뒤로가기를 한 번 더 누르면 홈으로 이동합니다');
        acctArmTimer = setTimeout(disarmAcct, EXIT_TIP_MS);
        return;
      }
      /* 2번째 뒤로가기: 미저장 변경이 있으면 앱 팝업으로 확인하고, 취소하면 회계에 머문다 */
      if (window.__acctUnsaved && window.__acctUnsaved() && window.__acctConfirmLeave) {
        history.pushState({ ch: 'acctGuard' }, '');
        disarmAcct();
        window.__acctConfirmLeave().then(function (ok) {
          if (ok) { window.__acctLeaveNow = true; history.back(); }
        });
        return;
      }
      leaveAcct(s);
    });
  }
})();
