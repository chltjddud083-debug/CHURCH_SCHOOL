/* 우측 아래 동그라미 빠른 이동 버튼 (맨 위 · 맨 아래 · 새로고침 · 홈)
   - 허브 화면은 고정 컨테이너(#deptLauncher)가 스크롤되고,
     회계 화면은 창(문서)이 스크롤된다. 지금 보이는 쪽을 움직인다.
   - 홈 버튼은 nav.js 의 NAV.goHome 으로 홈 탭(유초등부 메뉴)으로 바로 간다.
   - 부서 선택(home)·유초등부 메인 메뉴(portal)에서는 숨기고,
     세부 탭(주일·행사·학생·교사·매뉴얼·회원관리)과 회계 화면에서만 보인다.
   - 로그인 화면(authGate)이 떠 있거나 팝업이 열려 있으면 숨겨서 겹치지 않는다.
   - 1226-16: ↻ 새로고침 버튼(36px)을 같은 스택(↓ 와 ⌂ 사이)에 두었다. 누르면 회전 피드백을 보여 주고
     서비스워커 registration.update() 로 새 버전을 확인한 뒤 페이지를 새로고침한다(SW 미지원이면 바로 reload).
   - 1226-21:
     · 팝업/모달은 클래스 목록(.ch-modal-ov·.ch-manual-popup-back·.modal-overlay.active 등)에 더해
       보이는 [role="dialog"]·[aria-modal="true"] 요소와, position:fixed 전체 화면 오버레이
       (가로≥90%·세로≥80%·z-index≥100, #chFabStack·#deptLauncher·#authGate·토스트·인앱 배너 제외)까지
       일반 감지해서 어느 팝업이 떠 있어도 #chFabStack 4버튼을 전부 숨긴다.
     · 지금 스크롤 대상(#deptLauncher 또는 문서)의 scrollHeight - clientHeight <= 24 이면
       ↑·↓ 두 버튼만 숨기고 ↻·⌂ 는 그대로 둔다 (.ch-fab-noscroll / .ch-fab-hidden).
     · MutationObserver 는 body subtree 까지 보고 rAF 로 묶어(스로틀) 즉시 반영한다. */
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
  /* 요소(와 조상)가 실제로 화면에 그려질 상태인지: hidden·인라인/계산 display:none·visibility:hidden 제외 */
  function isShown(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isConnected === false) return false;
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (n.hidden) return false;
      if (n.style && (n.style.display === 'none' || n.style.visibility === 'hidden')) return false;
    }
    try {
      var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
    } catch (e) {}
    return true;
  }
  /* 일반 오버레이 감지에서 뺄 것: 빠른 이동 스택·허브 컨테이너·로그인 게이트·인앱 배너·토스트·작은 메뉴 */
  function isOverlayExcluded(el) {
    var id = el && el.id ? el.id : '';
    if (id === 'chFabStack' || id === 'deptLauncher' || id === 'authGate' || id === 'chInappBar' ||
        id === 'chManualToast' || id === 'chExitTip' || id === 'toast') return true;
    if (el && el.closest) {
      if (el.closest('#chFabStack, #authGate, #chInappBar, #chManualToast, #chExitTip, #toast, ' +
        '.ch-toast, .ch-notice-toast, .ch-share-toast, .toast-msg, .ch-bandmenu, .ch-ac-list, .ch-fab')) return true;
    }
    return false;
  }
  /* position:fixed 이면서 화면을 거의 다 덮는(가로≥90%·세로≥80%) z-index≥100 오버레이 */
  function isFullScreenOverlay(el) {
    if (!el || el.nodeType !== 1) return false;
    if (isOverlayExcluded(el)) return false;
    if (!isShown(el)) return false;
    var inline = el.style || {};
    var pos = inline.position || '';
    var cs = null;
    try { cs = window.getComputedStyle ? window.getComputedStyle(el) : null; } catch (e) {}
    if (!pos && cs) pos = cs.position || '';
    if (pos !== 'fixed') return false;
    var z = parseInt(inline.zIndex || (cs && cs.zIndex) || '0', 10);
    if (!(z >= 100)) return false;
    var vw = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0;
    var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
    if (!(vw > 0 && vh > 0)) return false;
    var r = null;
    try { r = el.getBoundingClientRect(); } catch (e) {}
    if (!r || !(r.width >= vw * 0.9 && r.height >= vh * 0.8)) return false;
    return true;
  }
  /* 팝업·모달 클래스 전수(CHURCH_SCHOOL *.js·*.css 에서 오버레이로 쓰는 클래스)
     + 인라인 z-index:100001 팝업(학생 상세·교사·행사·점수 등)
     + .modal-overlay(.open/.active/inline flex·block) */
  var MODAL_SEL = '.ch-modal-ov, .ch-ev-sheet, .ch-share-ov, .ch-ev-formov, .ch-studay-bg, ' +
    '.ch-manual-preview-ov, .ch-manual-popup-back, .ch-score-ov, ' +
    '.modal-overlay.open, .modal-overlay.active, .modal-overlay[style*="flex"], .modal-overlay[style*="block"], ' +
    'div[style*="100001"]';
  function modalOpen() {
    try {
      var ovs = document.querySelectorAll(MODAL_SEL);
      for (var i = 0; i < ovs.length; i++) {
        if (isShown(ovs[i])) return true;
      }
      var dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"]');
      for (var j = 0; j < dialogs.length; j++) {
        var d = dialogs[j];
        if (!isShown(d)) continue;
        var r = null;
        try { r = d.getBoundingClientRect(); } catch (e) {}
        if (r && r.width > 0) return true;
      }
      var fixed = document.querySelectorAll('[style*="position:fixed"], [style*="position: fixed"]');
      for (var k = 0; k < fixed.length; k++) {
        if (isFullScreenOverlay(fixed[k])) return true;
      }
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
  /* 지금 스크롤 대상이 실제로 스크롤 가능한지: scrollHeight - clientHeight > 24 */
  function isScrollable() {
    var l = launcher();
    var el = l || document.scrollingElement || document.documentElement;
    if (!el) return false;
    var sh = Number(el.scrollHeight) || 0;
    var ch = Number(el.clientHeight) || 0;
    if (!l) {
      if (!ch) ch = Number(window.innerHeight) || 0;
      var bh = document.body ? (Number(document.body.scrollHeight) || 0) : 0;
      if (bh > sh) sh = bh;
    }
    return (sh - ch) > 24;
  }
  function syncVisibility() {
    var gate = document.getElementById('authGate');
    var onLogin = !!(gate && gate.style.display !== 'none' && gate.innerHTML);
    stack.classList.toggle('ch-fab-hide', onLogin || modalOpen() || onMainScreen());
    var noScroll = !isScrollable();
    stack.classList.toggle('ch-fab-noscroll', noScroll);
    if (topBtn) topBtn.classList.toggle('ch-fab-hidden', noScroll);
    if (bottomBtn) bottomBtn.classList.toggle('ch-fab-hidden', noScroll);
  }
  syncVisibility();
  setInterval(syncVisibility, 600);
  /* rAF 로 묶어 DOM 변경이 잦아도 한 프레임에 한 번만 계산한다 */
  var rafPending = false;
  function scheduleSync() {
    if (rafPending) return;
    rafPending = true;
    var run = function () { rafPending = false; syncVisibility(); };
    try {
      if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(run);
      else setTimeout(run, 16);
    } catch (e) { setTimeout(run, 16); }
  }
  try {
    new MutationObserver(scheduleSync).observe(document.body, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ['style', 'class', 'hidden', 'open', 'aria-modal', 'role']
    });
    var root = document.getElementById('deptLauncher');
    if (root) new MutationObserver(scheduleSync).observe(root, { childList: true, subtree: true });
    var gate = document.getElementById('authGate');
    if (gate) new MutationObserver(scheduleSync).observe(gate, { childList: true, attributes: true, attributeFilter: ['style'] });
  } catch (e) {}
  window.addEventListener('popstate', scheduleSync);
  window.addEventListener('pageshow', scheduleSync);
  window.addEventListener('resize', scheduleSync);
  window.addEventListener('orientationchange', scheduleSync);
  window.addEventListener('scroll', scheduleSync, true);
  document.addEventListener('scroll', scheduleSync, true);
  document.addEventListener('load', scheduleSync, true);          /* 이미지·iframe 로드 후 높이 변화 */
  window.addEventListener('transitionend', scheduleSync, true);
  document.addEventListener('visibilitychange', scheduleSync);
  document.addEventListener('click', function () { setTimeout(syncVisibility, 0); }, true);
  try { setTimeout(syncVisibility, 120); setTimeout(syncVisibility, 600); } catch (e) {}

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
