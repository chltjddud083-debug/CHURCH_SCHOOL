/* 우측 아래 동그라미 빠른 이동 버튼 (맨 위 · 맨 아래 · 홈)
   - 허브 화면은 고정 컨테이너(#deptLauncher)가 스크롤되고,
     회계 화면은 창(문서)이 스크롤된다. 지금 보이는 쪽을 움직인다.
   - 홈 버튼은 nav.js 의 NAV.goHome 으로 홈 탭(유초등부 메뉴)으로 바로 간다.
   - 부서 선택(home)·유초등부 메인 메뉴(portal)에서는 숨기고,
     세부 탭(주일·행사·학생·교사·매뉴얼·회원관리)과 회계 화면에서만 보인다.
   - 로그인 화면(authGate)이 떠 있거나 팝업이 열려 있으면 숨겨서 겹치지 않는다.
   - 1226-16: ↻ 새로고침 버튼(36px)을 같은 스택(↓ 와 ⌂ 사이)에 두었다. 누르면 회전 피드백을 보여 주고
     서비스워커 registration.update() 로 새 버전을 확인한 뒤 페이지를 새로고침한다(SW 미지원이면 바로 reload). */
(function () {
  var stack = document.getElementById('chFabStack');
  var topBtn = document.getElementById('toTopBtn');
  var bottomBtn = document.getElementById('toBottomBtn');
  var homeBtn = document.getElementById('homeBtn');
  var refreshBtn = document.getElementById('refreshBtn');
  if (!stack || !topBtn) return;

  function launcher() {
    var l = document.getElementById('deptLauncher');
    return (l && l.style.display !== 'none') ? l : null;
  }
  function modalOpen() {
    try {
      /* 1226-16: 클래스 없는 인라인 팝업(학생 상세 달력·교사·행사·점수 오버레이 — style="...z-index:100001...")과
         공유·행사신청·수동미리보기 팝업까지 함께 본다 */
      var ovs = document.querySelectorAll('.ch-modal-ov, .ch-ev-sheet, .ch-share-ov, .ch-ev-formov, .ch-studay-bg, .ch-manual-preview-ov, div[style*="100001"]');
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

  /* 1226-16: ↻ 새로고침 — 새로고침 전에 열려 있던 화면(세션 저장)은 그대로 복원되고,
     서비스워커가 새 버전을 받아 controllerchange 로 먼저 새로고침할 수도 있다. */
  var refreshing = false;
  function reloadOnce() {
    if (refreshing === 'reloaded') return;
    refreshing = 'reloaded';
    try { location.reload(); } catch (e) {}
  }
  function refreshNow() {
    if (refreshBtn && refreshBtn.classList) refreshBtn.classList.add('spinning');
    if (refreshing) return;
    refreshing = true;
    var guard = null;
    try { guard = setTimeout(reloadOnce, 1400); } catch (e) {}
    function finish() {
      if (guard) { try { clearTimeout(guard); } catch (e) {} }
      /* 회전 피드백을 잠깐 보여 주고 새로고침 */
      try { setTimeout(reloadOnce, 240); } catch (e) { reloadOnce(); }
    }
    function checkUpdate(reg) {
      try {
        if (reg && reg.update) {
          var p = null;
          try { p = reg.update(); } catch (e) { p = null; }
          if (p && p.then) { p.then(finish, finish); return; }
        }
      } catch (e) {}
      finish();
    }
    try {
      var sw = navigator.serviceWorker;
      if (sw) {
        if (sw.getRegistration) {
          var gp = sw.getRegistration();
          if (gp && gp.then) { gp.then(checkUpdate, finish); return; }
        } else if (sw.ready && sw.ready.then) { sw.ready.then(checkUpdate, finish); return; }
      }
    } catch (e) {}
    finish(); /* SW 미지원 환경에서도 안전하게 새로고침 */
  }
  if (refreshBtn) refreshBtn.addEventListener('click', refreshNow);
  /* 뒤로가기로 bfcache 에서 되살아난 경우에도 ↻ 가 다시 동작하도록 */
  window.addEventListener('pageshow', function () {
    refreshing = false;
    if (refreshBtn && refreshBtn.classList) refreshBtn.classList.remove('spinning');
  });
})();
