/* 팝업·모달 뒤로가기 처리기
   - 팝업/모달이 떠 있을 때 안드로이드·브라우저 뒤로가기(popstate)를 누르면 뒤 화면으로 나가지 않고
     열린 팝업(가장 위에 있는 것)만 닫힌다.
   - X·닫기·확인·배경 클릭으로 팝업을 직접 닫았을 때도 히스토리에 남은 모달 상태를 정리해서,
     다음에 뒤로가기를 누르면 무반응이 아니라 바로 이전 화면으로 나간다.

   쓰는 법
     MH.open(팝업요소, 닫는함수)  팝업을 띄운 직후 한 번 (같은 팝업에 여러 번 불러도 히스토리는 한 칸만 쌓인다)
     MH.close(팝업요소)           팝업을 닫는 코드에서 한 번
     MH.holding()                 지금 팝업 때문에 뒤로가기를 가로채고 있는지 (nav.js 가 확인)

   히스토리 규칙: 팝업이 하나라도 떠 있는 동안 히스토리에는 모달 상태({mh:1})가 딱 한 칸 있다.
   뒤로가기로 그 한 칸이 사라지면 팝업을 닫고, 팝업이 더 남아 있으면 한 칸을 다시 얹는다. */
(function () {
  if (!window.history || !history.pushState || !window.addEventListener) return;

  var layers = [];      /* 열린 팝업, 아래 → 위 */
  var selfBack = 0;     /* 우리가 직접 부른 history.back() 이 만들 popstate 수 */
  var pendingBack = 0;  /* 정리 예약: 같은 순간에 새 팝업이 열리면 취소한다 */
  var pendingTimer = null;

  function isMhState() {
    try { return !!(history.state && history.state.mh); } catch (e) { return false; }
  }
  function prune() { /* 화면 전환으로 걷어낸 팝업은 뒤로가기를 먹지 않게 버린다 */
    for (var i = layers.length - 1; i >= 0; i--) {
      var e = layers[i].el;
      if (e && e.isConnected === false) layers.splice(i, 1);
    }
  }
  function indexOf(el) {
    for (var i = layers.length - 1; i >= 0; i--) if (layers[i].el === el) return i;
    return -1;
  }
  function pushEntry() {
    try { history.pushState({ mh: 1 }, ''); } catch (e) {}
  }
  /* 팝업을 다 닫은 뒤 남은 모달 히스토리 한 칸을 지운다.
     바로 부르지 않고 다음 tick 으로 미뤄서, 팝업을 갈아 끼우는 순간(닫고 바로 열기)에는 지우지 않고 넘겨준다 */
  function scheduleBack() {
    pendingBack = 1;
    if (pendingTimer) return;
    pendingTimer = setTimeout(function () {
      pendingTimer = null;
      if (!pendingBack) return;
      pendingBack = 0;
      if (layers.length) return;    /* 그사이 새 팝업이 열렸으면 그 팝업의 몫으로 남긴다 */
      if (!isMhState()) return;     /* 이미 정리됐다 */
      selfBack++;
      try { history.back(); } catch (e) { selfBack--; }
    }, 0);
  }

  var MH = window.MH = {
    open: function (el, close) {
      if (!el) return;
      prune();
      var i = indexOf(el);
      if (i >= 0) { if (typeof close === 'function') layers[i].close = close; return; }
      var first = layers.length === 0;
      layers.push({ el: el, close: typeof close === 'function' ? close : null });
      if (first && !isMhState()) pushEntry();
    },
    close: function (el) {
      var i = indexOf(el);
      if (i < 0) return;
      var wasTop = (i === layers.length - 1);
      layers.splice(i, 1);
      if (wasTop && layers.length === 0 && isMhState()) scheduleBack();
    },
    holding: function () { prune(); return layers.length > 0 || selfBack > 0; },
    count: function () { return layers.length; },
    /* 이 요소(또는 그 안쪽·바깥쪽 팝업)가 이미 스택에 있는지 — 닫기 경고 취소 후 중복으로 다시 얹지 않게 확인한다 */
    has: function (el) {
      prune();
      if (!el) return false;
      for (var i = 0; i < layers.length; i++) {
        var e = layers[i].el;
        if (e === el) return true;
        if (e && e.contains && el.nodeType && e.contains(el)) return true;
        if (el.contains && e && e.nodeType && el.contains(e)) return true;
      }
      return false;
    }
  };

  window.addEventListener('popstate', function (e) {
    if (selfBack > 0) {           /* 팝업을 직접 닫으면서 우리가 부른 뒤로가기 */
      selfBack--;
      e.stopImmediatePropagation();
      return;
    }
    prune(); /* 보이지 않는 팝업에 뒤로가기가 소모되지 않게 */
    var r = layers[layers.length - 1];
    if (r) {                      /* 뒤로가기 → 팝업만 닫고 뒤 화면은 그대로 둔다 */
      layers.pop();
      if (r.close) { try { r.close(); } catch (err) {} }
      else if (r.el && r.el.parentNode) r.el.parentNode.removeChild(r.el);
      if (layers.length) pushEntry();   /* 팝업이 더 남았으면 다음 뒤로가기도 팝업 닫기에 쓰이게 */
      e.stopImmediatePropagation();
      return;
    }
    if (isMhState()) e.stopImmediatePropagation();  /* 팝업 없이 남은 모달 상태로 돌아온 경우 */
  });
})();
