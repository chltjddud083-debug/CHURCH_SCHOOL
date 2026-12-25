/* 유초등부 교회학교 회계 화면 상단 뒤로가기 바 (유초등부 메뉴로 복귀) */
(function () {
  if (window.__gateMode || typeof DEPT === 'undefined' || DEPT !== '유초등부') return;
  var bar = document.createElement('div');
  bar.className = 'ch-nav ch-pbar no-print';
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'ch-btn sm';
  b.textContent = '← 메뉴';
  b.onclick = async function () {
    /* 미저장 변경이 있으면 브라우저 창이 아니라 앱 디자인 팝업으로 확인한다 */
    if (window.__acctConfirmLeave && !(await window.__acctConfirmLeave())) return;
    history.back();
  };
  var t = document.createElement('strong');
  t.textContent = '💰 교회학교 회계';
  bar.appendChild(b);
  bar.appendChild(t);
  document.body.insertBefore(bar, document.body.firstChild);
})();
