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


  var exitPopupEl = null;
  function showExitPopup() {
    if (exitPopupEl) return;
    var wrap = document.createElement('div');
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box';
    wrap.innerHTML = '<div style="background:#fff;border-radius:20px;padding:26px 22px 18px;max-width:340px;width:100%;box-sizing:border-box;text-align:center;box-shadow:0 18px 50px rgba(0,0,0,.25);font-family:inherit">'
      + '<div style="font-size:18px;font-weight:700;color:#1e293b;margin-bottom:22px">앱을 종료하시겠습니까?</div>'
      + '<div style="display:flex;gap:10px">'
      + '<button type="button" data-exit-cancel style="flex:1;padding:13px 0;border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:#334155;font-size:16px;font-weight:600;cursor:pointer">취소</button>'
      + '<button type="button" data-exit-ok style="flex:1;padding:13px 0;border:0;border-radius:12px;background:#2563eb;color:#fff;font-size:16px;font-weight:700;cursor:pointer">확인</button>'
      + '</div></div>';
    function close() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); exitPopupEl = null; }
    function cancel() { close(); history.pushState({ ch: 1, tab: 'home' }, ''); }
    wrap.addEventListener('click', function (ev) { if (ev.target === wrap) cancel(); });
    wrap.querySelector('[data-exit-cancel]').addEventListener('click', cancel);
    wrap.querySelector('[data-exit-ok]').addEventListener('click', function () {
      close();
      /* 팝업이 뜬 시점엔 이미 base 항목이라 한 번만 뒤로 가면 앱 밖으로 나간다.
         (예전 go(-2)는 설치 앱처럼 이전 기록이 없으면 아무 일도 안 일어났다) */
      history.back();
      setTimeout(function () { try { window.close(); } catch (e) {} }, 350);
      setTimeout(function () { if (!document.hidden) location.replace('about:blank'); }, 900);
    });
    document.body.appendChild(wrap);
    exitPopupEl = wrap;
  }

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
        /* 여기서 home을 다시 쌓으면 확인을 눌러도 나갈 기록이 없어진다.
           취소할 때만 home을 다시 쌓는다(showExitPopup의 cancel). */
        sessionStorage.setItem(TAB_KEY, 'home');
        if (window.CH) window.CH.hubView();
        showExitPopup();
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
