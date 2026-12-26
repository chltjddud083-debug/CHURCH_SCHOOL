/* 우측 아래 동그라미 빠른 이동 버튼 (맨 위 · 맨 아래 · 홈)
   - 허브 화면은 고정 컨테이너(#deptLauncher)가 스크롤되고,
     회계 화면은 창(문서)이 스크롤된다. 지금 보이는 쪽을 움직인다.
   - 홈 버튼은 nav.js 의 NAV.goHome 으로 홈 탭(유초등부 메뉴)으로 바로 간다.
   - 부서 선택(home)·유초등부 메인 메뉴(portal)에서는 숨기고,
     세부 탭(주일·행사·학생·교사·매뉴얼·회원관리)과 회계 화면에서만 보인다.
   - 로그인 화면(authGate)이 떠 있거나 팝업이 열려 있으면 숨겨서 겹치지 않는다. */
(function () {
  var stack = document.getElementById('chFabStack');
  var topBtn = document.getElementById('toTopBtn');
  var bottomBtn = document.getElementById('toBottomBtn');
  var homeBtn = document.getElementById('homeBtn');
  if (!stack || !topBtn) return;

  function launcher() {
    var l = document.getElementById('deptLauncher');
    return (l && l.style.display !== 'none') ? l : null;
  }
  function modalOpen() {
    try {
      var ovs = document.querySelectorAll('.ch-modal-ov, .ch-ev-sheet');
      for (var i = 0; i < ovs.length; i++) {
        if (ovs[i].style.display !== 'none') return true;
      }
      var mo = document.querySelectorAll('.modal-overlay.open, .modal-overlay[style*="flex"], .modal-overlay[style*="block"]');
      if (mo.length) return true;
    } catch (e) {}
    return false;
  }
  function currentTab() {
    try { return sessionStorage.getItem('church_hub_tab') || 'home'; } catch (e) { return 'home'; }
  }
  /* 허브의 메인 화면(부서 선택·유초등부 메뉴·중고등부 메뉴)에서만 숨긴다. 회계 화면(__gateMode 없음)은 항상 표시 */
  function onMainScreen() {
    if (!window.__gateMode) return false;
    var t = currentTab();
    return t === 'home' || t === 'portal' || t === 'youth-portal';
  }
  function syncVisibility() {
    var gate = document.getElementById('authGate');
    var onLogin = !!(gate && gate.style.display !== 'none' && gate.innerHTML);
    stack.classList.toggle('ch-fab-hide', onLogin || modalOpen() || onMainScreen());
  }
  syncVisibility();
  setInterval(syncVisibility, 600);
  try {
    new MutationObserver(syncVisibility).observe(document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['style', 'class'] });
    var root = document.getElementById('deptLauncher');
    if (root) new MutationObserver(syncVisibility).observe(root, { childList: true });
    var gate = document.getElementById('authGate');
    if (gate) new MutationObserver(syncVisibility).observe(gate, { childList: true, attributes: true, attributeFilter: ['style'] });
  } catch (e) {}
  window.addEventListener('popstate', syncVisibility);
  window.addEventListener('pageshow', syncVisibility);
  document.addEventListener('visibilitychange', syncVisibility);
  document.addEventListener('click', function () { setTimeout(syncVisibility, 0); }, true);

  function goEdge(toBottom) {
    var l = launcher();
    if (l && typeof l.scrollTo === 'function') {
      l.scrollTo({ top: toBottom ? l.scrollHeight : 0, behavior: 'smooth' });
      return;
    }
    var doc = document.scrollingElement || document.documentElement;
    var y = toBottom ? Math.max(doc.scrollHeight, document.body ? document.body.scrollHeight : 0) : 0;
    if (typeof window.scrollTo === 'function') window.scrollTo({ top: y, behavior: 'smooth' });
    else doc.scrollTop = y;
  }
  topBtn.addEventListener('click', function () { goEdge(false); });
  if (bottomBtn) bottomBtn.addEventListener('click', function () { goEdge(true); });
  if (homeBtn) homeBtn.addEventListener('click', function () {
    if (window.NAV && window.NAV.goHome) window.NAV.goHome();
  });
})();
