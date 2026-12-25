/* 뒤로가기 처리: 화면 단계 이동 + 첫 화면에서 두 번 눌러 종료
   1225-209: 실제 안드로이드 Chrome/PWA 뒤로가기 근본 수정
   - Android Chrome 은 사용자 제스처(클릭·터치) 없이 로드/ popstate 안에서 쌓은 pushState 칸을
     '건너뛸 수 있는 칸'으로 표시하고, 뒤로가기 때 한 번에 건너뛰어 앱 밖으로 내보낸다.
   - 그래서 이제 로드 시 히스토리를 다시 깔지 않는다. 탭 이동은 실제 클릭(제스처) 안에서만
     "실제 주소 해시(#home, #portal, #sunday …)" 로 pushState 하고, 뒤로가기는 그 칸을 그대로 밟는다. */
(function () {
  var hubMode = !!window.__gateMode;
  var TAB_KEY = 'church_hub_tab';
  function tabNow() { return sessionStorage.getItem(TAB_KEY) || 'home'; }
  var st = history.state;

  var HUB_TABS = { home: 1, portal: 1, sunday: 1, event: 1, student: 1, teacher: 1, manual: 1, members: 1 };
  function hashTab() {
    var h = String(location.hash || '').replace(/^#/, '');
    return HUB_TABS[h] ? h : '';
  }
  function hashUrl(tab) { return location.pathname + '#' + tab; }
  function safeReplace(state, url) { try { history.replaceState(state, '', url); } catch (e) {} }

  /* 실제 방문 순서 스택(유초등부 메뉴 탭) — 검증·디버그와 방문 기록 유지용.
     새로고침·회계 왕복 때 이 스택으로 히스토리를 다시 깔지는 않는다(브라우저 히스토리 칸이 그대로 남는다).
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
     2.5초 동안 앱에 머물러 있으면(화면이 보이고, 아직 base 상태일 때만) 현재 탭 칸을 다시 쌓아 안전장치를 복구한다. */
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
      var t = hashTab() || tabNow();
      try { history.pushState({ ch: 1, tab: t, scroll: { y: 0, ly: 0 } }, '', hashUrl(t)); } catch (e) {}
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
      if (s && s.ch === 1) {
        var t = s.tab || tabNow();
        history.replaceState({ ch: 1, tab: t, scroll: scrollNow() }, '', hashUrl(t));
      }
    } catch (e) {}
  }
  window.NAV = {
    /* 탭 이동 — 반드시 사용자 클릭(제스처) 안에서 불린다. 실제 해시(#탭)로 기록해야
       Android Chrome 이 이 칸을 건너뛰지 않고 뒤로가기가 역순으로 한 칸씩 돌아간다. */
    push: function (tab) { cancelExitArm(); clearExitTip(); saveScroll(); try { history.pushState({ ch: 1, tab: tab, scroll: { y: 0, ly: 0 } }, '', hashUrl(tab)); } catch (e) {} if (hubMode) visitPush(tab); },
    replace: function (tab) { cancelExitArm(); clearExitTip(); try { history.replaceState({ ch: 1, tab: tab, scroll: scrollNow() }, '', hashUrl(tab)); } catch (e) {} if (hubMode) visitReplace(tab); },
    /* 방문 스택(읽기 전용) — 검증·디버그용 */
    visits: function () { return readVisits(); },
    /* 우측 아래 동그라미 홈 버튼: 허브에서는 유초등부 메뉴(portal)로, 부서 선택에서는 그대로,
       회계에서는 메뉴 버튼과 같은 길(미저장 확인 후 한 번에)로 나간다 */
    goHome: function () {
      if (!hubMode) {
        var leave = function () {
          if (window.__acctLeave) window.__acctLeave();
          else { window.__acctLeaveNow = true; history.back(); }
        };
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

  if (hubMode) {
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    /* 시작 칸 정리 — 위에 칸을 얹지 않고 지금 칸의 상태·해시만 맞춘다.
       (새로고침이면 state 가 그대로 남아 있고, 처음 열었거나 회계에서 돌아온 것이면 state 가 없다) */
    var startTab = hashTab() || (st && st.ch === 1 && st.tab) || tabNow();
    if (!HUB_TABS[startTab]) startTab = 'home';
    sessionStorage.setItem(TAB_KEY, startTab);
    if (st && (st.ch === 1 || st.mh)) {
      safeReplace({ ch: 1, tab: startTab, scroll: st.scroll || { y: 0, ly: 0 } }, hashUrl(startTab));
    } else {
      /* 처음 열었거나(base)·회계에서 돌아온 경우(state 없음): 이 칸을 base 로만 바꾼다 */
      safeReplace({ ch: 'base' }, hashUrl(startTab));
    }
    visitsInit(startTab);

    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state;
      if (s && s.ch === 'base') {
        var bt = hashTab() || 'home';
        sessionStorage.setItem(TAB_KEY, bt);
        writeVisits(bt === 'home' ? ['home'] : ['home', bt]);
        if (window.CH) window.CH.hubView();
        onBaseBack();
        return;
      }
      /* state 가 없더라도 주소 해시(#sunday, #student …)를 읽어 그 탭으로 정확히 간다 */
      var tab = (s && s.ch === 1 && s.tab) || hashTab() || 'home';
      if (!HUB_TABS[tab]) tab = 'home';
      cancelExitArm();
      var g = document.getElementById('authGate');
      if (g) g.style.display = 'none';
      sessionStorage.setItem(TAB_KEY, tab);
      visitBackTo(tab);
      /* 뒤로가기로 돌아온 탭은 보던 스크롤 자리에서 이어 본다 (hub.js 가 소비) */
      window.__chBackScroll = (s && s.scroll) || { y: 0, ly: 0 };
      if (window.CH) window.CH.hubView();
    });
  } else {
    /* 회계 화면: 세부에서는 뒤로가기로 항목전체로 돌아가고, 항목전체에서는 뒤로가기 두 번으로 홈(메인 메뉴)에 간다.
       1번째는 머물며 안내만 띄우고, 안내가 떠 있는 동안(2.5초) 2번째를 누르면 나간다.
       상단 「← 메뉴」 버튼·홈 버튼은 확인 후 __acctLeave 로 한 번에 나간다.
       로드 시·popstate 안에서는 pushState 하지 않는다(Android Chrome 이 건너뛴다).
       대신 실제 터치/클릭(제스처)이 들어오면 그 안에서 안전판 칸(#acct-guard)을 한 칸 놓는다. */
    /* 뒤로가기 때 브라우저가 이전 히스토리 칸의 스크롤(맨 위)로 되돌리지 않게 한다 — 그 자리에서 뒤로가기 */
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    var acctArmed = false, acctArmTimer = null;
    function disarmAcct() {
      acctArmed = false;
      if (acctArmTimer) { clearTimeout(acctArmTimer); acctArmTimer = null; }
      clearExitTip();
    }
    function leaveAcct() {
      disarmAcct();
      var t = sessionStorage.getItem('church_program_dept') === '유초등부' ? 'portal' : 'home';
      sessionStorage.setItem(TAB_KEY, t);
      sessionStorage.removeItem('church_program_dept');
      /* #acct 칸이 히스토리에 남아 꼬이지 않게 지금 칸의 주소를 #portal(또는 #home)로 바꾼 뒤 허브로 새로 연다 */
      safeReplace(null, hashUrl(t));
      location.reload();
    }
    window.__acctLeave = leaveAcct;
    /* 미저장 변경이 있으면 앱 팝업으로 확인하고, 취소하면 회계에 머문다 */
    function requestLeave() {
      disarmAcct();
      if (window.__acctUnsaved && window.__acctUnsaved() && window.__acctConfirmLeave) {
        window.__acctConfirmLeave().then(function (ok) { if (ok) leaveAcct(); });
        return;
      }
      leaveAcct();
    }

    /* 히스토리 상태가 없는 채로 열린 회계 화면(처음 열기 등): 이 칸을 회계 칸으로 표시하고
       아래에 돌아갈 칸이 없다는 표시(bottom)를 남긴다 — 바닥에서 뒤로가기를 누르면 앱을 나가지 않고 메뉴로 간다 */
    if (!(st && (st.ch === 'acct' || st.ch === 'acctGuard'))) {
      safeReplace({ ch: 'acct', bottom: 1 }, hashUrl('acct'));
    } else if (!hashTab() && location.hash !== '#acct' && location.hash !== '#acct-guard') {
      safeReplace(st.ch === 'acct' && st.bottom ? { ch: 'acct', bottom: 1 } : { ch: 'acct' }, hashUrl('acct'));
    }

    /* 실제 사용자 제스처가 들어올 때만 안전판 칸을 놓는다 (제스처 안의 pushState 는 Android Chrome 이 건너뛰지 않는다).
       터치의 pointerdown 은 아직 사용자 활성화 전이라 거르고, click·touchend·keydown·마우스 pointerdown 에서 놓는다.
       메뉴로 나가는 버튼(← 메뉴·홈)은 안전판을 얹지 않는다(그 칸을 허브 칸으로 바꿔 나간다). */
    function ensureGuard(ev) {
      if (window.MH && window.MH.holding && window.MH.holding()) return; /* 팝업은 자기 mh 칸으로 뒤로가기를 가로챈다 */
      var s = history.state;
      if (s && (s.ch === 'acctGuard' || s.mh)) return;
      try { history.pushState({ ch: 'acctGuard' }, '', hashUrl('acct-guard')); } catch (e) {}
    }
    function onGesture(ev) {
      if (ev && ev.type === 'pointerdown' && ev.pointerType && ev.pointerType !== 'mouse') return;
      var t = ev && ev.target;
      try { if (t && t.closest && t.closest('.ch-pbar, #homeBtn')) return; } catch (e) {}
      ensureGuard(ev);
    }
    window.addEventListener('click', onGesture, true);
    window.addEventListener('touchend', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('pointerdown', onGesture, true);

    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state || {};
      if (window.__acctLeaveNow) { window.__acctLeaveNow = false; leaveAcct(); return; }
      /* 세부 화면에서 뒤로가기: 홈으로 나가지 않고 항목전체(항목 목록)로 돌아간다. */
      if (window.__acctInDetail && window.__acctInDetail()) {
        disarmAcct();
        if (window.__acctBackToList) window.__acctBackToList();
        return;
      }
      /* 아래에 돌아갈 칸이 없는 맨 아래 칸(처음 연 회계 칸, 또는 허브의 base 칸)에 닿았으면
         여기서 한 번 더 누르면 앱이 나가버리므로 안내 없이 곧바로 메뉴로 나간다 */
      if (s.bottom || s.ch === 'base') { requestLeave(); return; }
      if (!acctArmed) {
        acctArmed = true;
        clearExitTip();
        showExitTip(sessionStorage.getItem('church_program_dept') === '유초등부'
          ? '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다'
          : '뒤로가기를 한 번 더 누르면 홈으로 이동합니다');
        acctArmTimer = setTimeout(disarmAcct, EXIT_TIP_MS);
        return;
      }
      /* 2번째 뒤로가기: 미저장 확인 후 메뉴로 */
      requestLeave();
    });
  }
})();
