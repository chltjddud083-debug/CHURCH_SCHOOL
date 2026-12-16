/* 유초등부 회계시스템 화면 상단 뒤로가기 바 (유초등부 메뉴로 복귀) */
(function () {
  if (window.__gateMode || typeof DEPT === 'undefined' || DEPT !== '유초등부') return;
  var bar = document.createElement('div');
  bar.className = 'ch-nav ch-pbar no-print';
  var h = document.createElement('div');
  h.className = 'ch-pbar no-print';
  h.style.cssText = 'font-size:15px;font-weight:800;color:#1e3a8a;margin:6px auto 0;letter-spacing:-.2px;';
  h.textContent = '광양교회 교회학교';
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'ch-btn sm';
  b.textContent = '← 유초등부 메뉴';
  b.onclick = function () { history.back(); };
  var t = document.createElement('strong');
  t.textContent = '💰 회계시스템';
  bar.appendChild(b);
  bar.appendChild(t);
  document.body.insertBefore(bar, document.body.firstChild);
  document.body.insertBefore(h, document.body.firstChild);
})();
