/* 화면 맨 위·아래로 + 메인 홈 이동 — 우측 하단 플로팅 세로 스택 (↑ · ↓ · 🏠) (1224-168 TOGETHER 스타일)
   - 어느 탭 화면에서든 하단 5탭 바 위(right:12px, bottom: calc(68px + safe-area))에 세로로 놓인다.
   - ↑ 맨 위로 · ↓ 맨 아래로 · 🏠 메인 홈(요약 대시보드)으로 (이미 홈이면 숨김)
   - 로그인 전 화면·부서 선택(home)·인쇄(@media print)에서는 숨긴다.
   - 교회학교 허브·로그인 화면은 고정 컨테이너(#deptLauncher·#authGate)가 스크롤되고,
     회계 화면은 창(문서)이 스크롤된다. 둘 다 잡는다. */
(function () {
  var btn = document.getElementById('toTopBtn');
  var SHOW_AT = 240;
  var last = null;

  function scroller() { return document.scrollingElement || document.documentElement; }
  function pageTop() { return window.pageYOffset || scroller().scrollTop || 0; }
  function isWin(t) {
    return !t || t === window || t === document || t === document.body ||
      t === document.documentElement || t === document.scrollingElement;
  }
  function sync(y, t) {
    if (y > 0) last = isWin(t) ? null : t;
    var want = y > SHOW_AT;
    if (btn && want !== btn.classList.contains('on')) btn.classList.toggle('on', want);
  }
  if (btn) {
    /* 스크롤은 버블되지 않아서 캡처 단계로 모든 스크롤 영역을 받는다 */
    document.addEventListener('scroll', function (e) {
      var t = e.target;
      sync(isWin(t) ? pageTop() : (t.scrollTop || 0), t);
    }, true);
    window.addEventListener('scroll', function () { sync(pageTop(), null); }, { passive: true });
    window.addEventListener('resize', function () {
      if (!btn.classList.contains('on')) return;
      var t = last;
      sync(t ? (t.scrollTop || 0) : pageTop(), t);
    });
    btn.addEventListener('click', goTop);
  }

  function goTop() {
    var targets = [last, document.getElementById('deptLauncher'), document.getElementById('authGate')];
    targets.forEach(function (el) {
      if (!el || !el.scrollTop || typeof el.scrollTo !== 'function') return;
      el.scrollTo({ top: 0, behavior: 'smooth' });
    });
    if (pageTop() > 0) {
      if (typeof window.scrollTo === 'function') window.scrollTo({ top: 0, behavior: 'smooth' });
      else scroller().scrollTop = 0;
    }
    setTimeout(function () { if (btn) sync(last ? (last.scrollTop || 0) : pageTop(), last); }, 700);
  }
  function goBottom() {
    var targets = [last, document.getElementById('deptLauncher'), document.getElementById('authGate')];
    targets.forEach(function (el) {
      if (!el || !el.scrollHeight) return;
      if (el.scrollHeight <= (el.clientHeight || 0) + 4) return;
      if (typeof el.scrollTo === 'function') el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      else el.scrollTop = el.scrollHeight;
    });
    var h = 0;
    try {
      h = Math.max(document.documentElement ? (document.documentElement.scrollHeight || 0) : 0, document.body ? (document.body.scrollHeight || 0) : 0);
    } catch (e) { h = 0; }
    if (h > (window.innerHeight || 0) + 4) {
      try { window.scrollTo({ top: h, behavior: 'smooth' }); } catch (e) { try { window.scrollTo(0, h); } catch (e2) {} }
    }
  }

  /* ---- 플로팅 세로 스택 (↑ · ↓ · 🏠) ---- */
  var fabs = document.createElement('div');
  fabs.className = 'ch-fabs hide';
  fabs.id = 'chFabs';
  function mkFab(id, cls, label, title, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = 'ch-fab ' + cls;
    b.textContent = label; b.title = title; b.setAttribute('aria-label', title);
    b.addEventListener('click', fn);
    fabs.appendChild(b);
    return b;
  }
  mkFab('fabTop', 'ch-fab-mini', '↑', '맨 위로', goTop);
  mkFab('fabBottom', 'ch-fab-mini', '↓', '맨 아래로', goBottom);
  var fabHome = mkFab('fabHome', 'ch-fab-home', '🏠', '메인 홈으로 이동', function () {
    if (window.CH && window.CH.goPortal) { window.CH.goPortal(); return; }
    if (window.goHubTab) window.goHubTab('portal');
  });
  document.body.appendChild(fabs);
  /* 예전 단독 맨 위로 버튼은 새 스택이 대신하므로 숨긴다(요소·스크롤 동작은 그대로) */
  if (btn) btn.style.display = 'none';

  function loggedIn() {
    try { return !!JSON.parse(sessionStorage.getItem('church_user') || 'null'); } catch (e) { return false; }
  }
  function syncFabs() {
    var g = document.getElementById('authGate');
    var gateOn = !!(g && g.style && g.style.display !== 'none' && g.style.display !== '');
    if (!loggedIn() || gateOn) { fabs.className = 'ch-fabs hide'; return; }
    var hub = !!window.__gateMode;
    var tab = '';
    try { tab = sessionStorage.getItem('church_hub_tab') || 'home'; } catch (e) {}
    if (hub && tab === 'home') { fabs.className = 'ch-fabs hide'; return; }
    fabs.className = 'ch-fabs' + ((hub && tab === 'portal') ? ' at-home' : '');
  }
  window.CHFab = { sync: syncFabs, top: goTop, bottom: goBottom };
  setTimeout(syncFabs, 0);
})();
