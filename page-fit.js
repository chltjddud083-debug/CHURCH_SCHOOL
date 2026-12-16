(function(){
  var NATURAL = 794;
  function fit(){
    var narrow = window.innerWidth <= 820;
    document.querySelectorAll('.sheet-scroll-container').forEach(function(box){
      var w = box.querySelector('.report-sheet-wrapper');
      if (!w) return;
      if (!narrow) { w.style.zoom = ''; return; }
      var avail = box.clientWidth;
      if (avail > 0) w.style.zoom = Math.min(1, avail / NATURAL);
    });
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  window.addEventListener('beforeprint', function(){
    document.querySelectorAll('.report-sheet-wrapper').forEach(function(w){ w.style.zoom = ''; });
  });
  window.addEventListener('afterprint', fit);
  setInterval(fit, 400);
  fit();
})();
