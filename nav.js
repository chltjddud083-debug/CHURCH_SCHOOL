/* 뒤로가기 처리 (1224-168 TOGETHER 스타일)
   · 팝업/모달이 떠 있으면 modal-history.js 가 먼저 가로채 팝업만 닫는다.
   · 다른 탭·하위 화면에서 뒤로가기 → 메인 홈(요약 대시보드 = portal)으로 이동
   · 메인 홈에서 뒤로가기 → 1회 토스트 「한 번 더 누르면 종료됩니다」(2초), 2초 안에 한 번 더 누르면 정상 종료/이탈
   히스토리 스택은 항상 [base, portal, (현재 탭)] 한 모양으로 유지한다.
   - 메인 홈(portal/home)에 있거나 이미 탭 화면 위에 있을 때의 이동은 replaceState
   - 메인 홈에서 다른 탭으로 처음 들어갈 때만 pushState → 뒤로가기 한 번이면 메인 홈 */
(function () {
  var hubMode = !!window.__gateMode;
  var TAB_KEY = 'church_hub_tab';
  var EXIT_TIP_MS = 2000;
  var exitTip = null, exitTipTimer = null, armTimer = null;

  function tabNow() { return sessionStorage.getItem(TAB_KEY) || 'home'; }
  function isHomeTab(t) { return !t || t === 'portal' || t === 'home'; }
  function clearExitTip() {
    if (exitTipTimer) { clearTimeout(exitTipTimer); exitTipTimer = null; }
    if (exitTip && exitTip.parentNode) exitTip.parentNode.removeChild(exitTip);
    exitTip = null;
  }
  function cancelArm() {
    if (armTimer) { clearTimeout(armTimer); armTimer = null; }
  }
  function showExitTip() {
    if (exitTip) return;
    var tip = document.createElement('div');
    tip.id = 'chExitTip';
    tip.setAttribute('role', 'status');
    tip.textContent = '한 번 더 누르면 종료됩니다';
    tip.style.cssText = 'position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom, 0px));transform:translateX(-50%);z-index:99999;background:rgba(15,23,42,.9);color:#fff;padding:11px 18px;border-radius:999px;font-size:14px;font-weight:700;white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none';
    document.body.appendChild(tip);
    exitTip = tip;
  }

  window.NAV = {
    /* 탭 이동을 히스토리에 기록한다 (hub.js 의 go() 가 부른다) */
    record: function (tab, sub, mode) {
      cancelArm(); clearExitTip();
      var cur = history.state || {};
      var atHome = cur.ch === 1 && isHomeTab(cur.tab);
      var st = { ch: 1, tab: tab || 'portal', sub: sub || '' };
      if (mode === 'replace' || isHomeTab(tab) || !atHome) {
        if (cur.ch === 1 || cur.ch === 'base') history.replaceState(st, '');
      } else {
        history.pushState(st, '');
      }
    },
    push: function (tab, sub) { window.NAV.record(tab, sub, 'auto'); },
    replace: function (tab, sub) { window.NAV.record(tab, sub, 'replace'); }
  };

  if (hubMode) {
    var st = history.state || {};
    var t0 = tabNow();
    if (st.ch === 1) {
      if (st.tab !== t0 && !(isHomeTab(st.tab) && isHomeTab(t0))) {
        if (isHomeTab(st.tab) && !isHomeTab(t0)) history.pushState({ ch: 1, tab: t0, sub: st.sub || '' }, '');
        else history.replaceState({ ch: 1, tab: isHomeTab(t0) ? 'portal' : t0, sub: '' }, '');
      } else {
        history.replaceState({ ch: 1, tab: st.tab || 'portal', sub: st.sub || '' }, '');
      }
    } else {
      history.replaceState({ ch: 'base' }, '');
      if (t0 === 'home') {
        history.pushState({ ch: 1, tab: 'home', sub: '' }, '');
      } else {
        history.pushState({ ch: 1, tab: 'portal', sub: '' }, '');
        if (t0 !== 'portal') history.pushState({ ch: 1, tab: t0, sub: '' }, '');
      }
    }
    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state;
      if (s && s.ch === 1) {
        cancelArm(); clearExitTip();
        var g = document.getElementById('authGate');
        if (g) g.style.display = 'none';
        if (s.tab === 'home') {
          sessionStorage.setItem(TAB_KEY, 'home');
        } else if (!s.tab || s.tab === 'portal') {
          sessionStorage.setItem(TAB_KEY, 'portal');
        } else {
          /* 탭 상태로 돌아오면 뒤로가기는 메인 홈으로 — 스택을 메인 홈 상태로 맞춘다 */
          sessionStorage.setItem(TAB_KEY, 'portal');
          history.replaceState({ ch: 1, tab: 'portal', sub: '' }, '');
        }
        if (window.CH) window.CH.hubView();
        return;
      }
      /* base: 메인 홈(또는 부서 선택)에서 뒤로가기 — 한 번 더 누르면 종료 */
      if (armTimer) return;
      clearExitTip();
      showExitTip();
      exitTipTimer = setTimeout(function () {
        exitTipTimer = null;
        if (exitTip && exitTip.parentNode) exitTip.parentNode.removeChild(exitTip);
        exitTip = null;
      }, EXIT_TIP_MS);
      armTimer = setTimeout(function () {
        armTimer = null;
        if (document.hidden) return;
        if (!(history.state && history.state.ch === 'base')) return;
        /* 2초 안에 뒤로가기를 또 누르지 않았으면 다시 안전장치를 쌓는다 */
        history.pushState({ ch: 1, tab: tabNow() === 'home' ? 'home' : 'portal', sub: '' }, '');
      }, EXIT_TIP_MS);
    });
  } else {
    var st2 = history.state;
    if (!(st2 && st2.ch === 'acct')) {
      history.replaceState({ ch: 'base' }, '');
      history.pushState({ ch: 1, tab: 'home' }, '');
      if (sessionStorage.getItem('church_program_dept') === '유초등부') history.pushState({ ch: 1, tab: 'portal' }, '');
      history.pushState({ ch: 'acct' }, '');
      history.pushState({ ch: 'acct' }, '');
    }
    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state;
      if (s && s.ch === 'acct') return;
      var t = s && s.ch === 1 && s.tab ? s.tab : 'home';
      if (t === 'acct') t = 'portal';
      sessionStorage.setItem(TAB_KEY, t);
      sessionStorage.removeItem('church_program_dept');
      location.reload();
    });
  }
})();
