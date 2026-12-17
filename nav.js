/* 뒤로가기 처리: 화면 단계 이동 + 첫 화면에서 종료 확인 */
(function () {
  var hubMode = !!window.__gateMode;
  var TAB_KEY = 'church_hub_tab';
  function tabNow() { return sessionStorage.getItem(TAB_KEY) || 'home'; }
  var st = history.state;

  window.NAV = {
    push: function (tab) { history.pushState({ ch: 1, tab: tab }, ''); },
    replace: function (tab) { history.replaceState({ ch: 1, tab: tab }, ''); }
  };

  if (hubMode) {
    if (st && st.ch === 1) {
      history.replaceState({ ch: 1, tab: tabNow() }, '');
    } else {
      history.replaceState({ ch: 'base' }, '');
      history.pushState({ ch: 1, tab: 'home' }, '');
      if (tabNow() !== 'home') history.pushState({ ch: 1, tab: 'portal' }, '');
      if (tabNow() !== 'home' && tabNow() !== 'portal') history.pushState({ ch: 1, tab: tabNow() }, '');
    }
    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state;
      if (s && s.ch === 'base') {
        if (confirm('앱을 종료하시겠습니까?')) { history.back(); return; }
        history.pushState({ ch: 1, tab: 'home' }, '');
        sessionStorage.setItem(TAB_KEY, 'home');
        if (window.CH) window.CH.hubView();
        return;
      }
      if (s && s.ch === 1) {
        var g = document.getElementById('authGate');
        if (g) g.style.display = 'none';
        sessionStorage.setItem(TAB_KEY, s.tab || 'home');
        if (window.CH) window.CH.hubView();
      }
    });
  } else {
    if (!(st && st.ch === 'acct')) {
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
