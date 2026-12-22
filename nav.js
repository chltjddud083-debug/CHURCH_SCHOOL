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
         빈 화면으로 보내는 fallback은 쓰지 않는다 — 창만 남고 안 꺼진다.
         window.close()는 클릭 제스처 안에서 바로 불러야 먹히는 브라우저가 있어 지연 없이 부른다. */
      history.back();
      try { window.close(); } catch (e) {}
      setTimeout(function () {
        if (document.hidden) return;
        /* 그래도 남아 있으면 base 항목에 그대로 있는 상태라, 뒤로가기를 한 번 더 누르면 꺼진다 */
        var tip = document.createElement('div');
        tip.textContent = '종료하려면 뒤로가기를 한 번 더 눌러주세요';
        tip.style.cssText = 'position:fixed;left:50%;bottom:36px;transform:translateX(-50%);z-index:99999;background:rgba(15,23,42,.88);color:#fff;padding:12px 18px;border-radius:999px;font-size:14px;font-weight:600;white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.25)';
        document.body.appendChild(tip);
        setTimeout(function () { if (tip.parentNode) tip.parentNode.removeChild(tip); }, 2600);
      }, 700);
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
