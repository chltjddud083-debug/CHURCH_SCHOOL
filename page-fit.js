(function(){
  var NATURAL = 794;
  var zoomed = false; // 폰에서 「확대해서 보기」를 켠 상태인지 (기본값: 자동 맞춤)
  function isNarrow(){
    return window.innerWidth <= 820;
  }
  function syncButtons(){
    var on = zoomed && isNarrow();
    var label = on ? '↺ 자동 맞춤으로 보기' : '🔍 확대해서 보기';
    var pressed = on ? 'true' : 'false';
    document.querySelectorAll('.sheet-zoom-toggle').forEach(function(btn){
      if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
      if (btn.textContent !== label) btn.textContent = label;
    });
  }
  function setZoom(w, value){
    if (value === '') { if (w.style.zoom !== '') w.style.zoom = ''; return; }
    var cur = parseFloat(w.style.zoom);
    if (isNaN(cur) || Math.abs(cur - value) > 0.0005) w.style.zoom = String(value);
  }
  function apply(){
    var narrow = isNarrow();
    document.querySelectorAll('.sheet-scroll-container').forEach(function(box){
      var w = box.querySelector('.report-sheet-wrapper');
      if (!w) return;
      var on = narrow && zoomed;
      if (box.classList.contains('sheet-zoomed') !== on) box.classList.toggle('sheet-zoomed', on);
      if (!narrow) { setZoom(w, ''); return; }
      if (on) { setZoom(w, 1); return; }
      var avail = box.clientWidth;
      if (avail > 0) setZoom(w, Math.min(1, avail / NATURAL));
    });
    syncButtons();
  }
  window.toggleSheetZoom = function(){
    zoomed = !zoomed;
    apply();
  };
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);
  window.addEventListener('beforeprint', function(){
    document.querySelectorAll('.report-sheet-wrapper').forEach(function(w){ w.style.zoom = ''; });
  });
  window.addEventListener('afterprint', apply);
  // 탭을 눌러 다른 서식을 열면 바로 맞춤/확대 상태를 적용한다
  var tabs = document.querySelector('.view-tabs');
  if (tabs) tabs.addEventListener('click', function(){ setTimeout(apply, 0); });
  setInterval(apply, 400);
  apply();
})();
