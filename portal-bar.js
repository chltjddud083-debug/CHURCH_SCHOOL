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
    /* 메뉴 버튼은 뒤로가기 두 번 규칙을 거치지 않고 한 번에 나간다 (1225-209: __acctLeave 로 바로) */
    if (window.__acctLeave) { window.__acctLeave(); return; }
    window.__acctLeaveNow = true;
    history.back();
  };
  var t = document.createElement('strong');
  t.textContent = '💰 교회학교 회계';
  bar.appendChild(b);
  bar.appendChild(t);
  document.body.insertBefore(bar, document.body.firstChild);
})();
