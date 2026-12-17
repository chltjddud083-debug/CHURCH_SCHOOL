/* 화면 맨 위로 버튼
   - 어느 화면이든 스크롤을 내리면 오른쪽 아래에 나타난다.
     · 교회학교 허브·로그인 화면은 고정 컨테이너(#deptLauncher·#authGate)가 스크롤되고,
     · 회계 화면은 창(문서)이 스크롤된다. 둘 다 잡는다.
   - 누르면 그 화면을 부드럽게 맨 위로 올린다.
   - 팝업·토스트보다 낮은 z-index(100000)라 열린 팝업을 가리지 않고, 팝업이 뜨면 자동으로 가려진다. */
(function () {
  var btn = document.getElementById('toTopBtn');
  if (!btn) return;
  var SHOW_AT = 240;   /* 이만큼(px) 내리면 보인다 */
  var last = null;     /* 마지막으로 스크롤된 영역 — null 이면 창(문서) */

  function scroller() { return document.scrollingElement || document.documentElement; }
  function pageTop() { return window.pageYOffset || scroller().scrollTop || 0; }
  function isWin(t) {
    return !t || t === window || t === document || t === document.body ||
      t === document.documentElement || t === document.scrollingElement;
  }
  function sync(y, t) {
    if (y > 0) last = isWin(t) ? null : t;
    var want = y > SHOW_AT;
    if (want !== btn.classList.contains('on')) btn.classList.toggle('on', want);
  }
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
    /* 부드러운 이동이 막힌 환경에서도 상태가 어긋나지 않게 한 번 더 맞춘다 */
    setTimeout(function () { sync(last ? (last.scrollTop || 0) : pageTop(), last); }, 700);
  }
  btn.addEventListener('click', goTop);
})();
