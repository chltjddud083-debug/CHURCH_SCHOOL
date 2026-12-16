(function(){
  var yen = function(n){ return '₩ ' + Number(n || 0).toLocaleString('ko-KR'); };
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var pad = function(n){ return String(n).padStart(2, '0'); };
  var stamp = function(ts){ var d = new Date(ts); return d.getFullYear() + '.' + pad(d.getMonth()+1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  /* ---------- 공용 팝업 ---------- */
  function closePanel(){ var o = document.getElementById('featPanel'); if (o) o.remove(); }
  function openPanel(title, bodyHtml){
    closePanel();
    var ov = document.createElement('div');
    ov.id = 'featPanel';
    ov.className = 'no-print';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9998;display:flex;align-items:center;justify-content:center;padding:8px;';
    ov.innerHTML = '<div style="background:#fff;border-radius:12px;width:760px;max-width:100%;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 8px 30px rgba(0,0,0,.3);">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #e2e8f0;"><strong style="font-size:15px;">' + esc(title) + '</strong><button type="button" id="featClose" class="btn-backup">닫기</button></div>' +
      '<div id="featBody" style="padding:14px 16px;overflow:auto;font-size:13px;">' + bodyHtml + '</div></div>';
    ov.addEventListener('click', function(e){ if (e.target === ov) closePanel(); });
    document.body.appendChild(ov);
    document.getElementById('featClose').onclick = closePanel;
    return document.getElementById('featBody');
  }
  var TH = 'style="border:1px solid #cbd5e1;background:#f1f5f9;padding:5px 6px;text-align:center;white-space:nowrap;"';
  var TD = 'style="border:1px solid #e2e8f0;padding:5px 6px;"';
  var TDR = 'style="border:1px solid #e2e8f0;padding:5px 6px;text-align:right;white-space:nowrap;"';

  /* ---------- 변경 이력 ---------- */
  var prevSig = null;
  function sigs(){
    var m = {}, catName = {};
    state.categories.forEach(function(c){
      catName[c.id] = c.name;
      m['c' + c.id] = { k: '항목', s: [c.name, c.budget, c.yearMonth].join('|'), x: c.name + ' (' + c.yearMonth + ') 예산 ' + yen(c.budget) };
    });
    state.expenses.forEach(function(e){
      var n = (e.receiptImgs || []).length;
      m['e' + e.id] = { k: '지출', s: [e.date, e.desc, e.amount, e.buyer, e.status, e.categoryId, n].join('|'), x: '[' + (catName[e.categoryId] || '?') + '] ' + e.date + ' ' + e.desc + ' ' + yen(e.amount) };
    });
    return m;
  }
  function diffLog(){
    var cur = sigs();
    if (prevSig === null) { prevSig = cur; return; }
    var now = Date.now(), items = [];
    Object.keys(cur).forEach(function(id){
      if (!prevSig[id]) items.push({ t: now, a: '추가', k: cur[id].k, x: cur[id].x });
      else if (prevSig[id].s !== cur[id].s) items.push({ t: now, a: '수정', k: cur[id].k, x: cur[id].x });
    });
    Object.keys(prevSig).forEach(function(id){
      if (!cur[id]) items.push({ t: now, a: '삭제', k: prevSig[id].k, x: prevSig[id].x });
    });
    prevSig = cur;
    if (!items.length) return;
    if (items.length > 20) items = [{ t: now, a: '대량변경', k: '', x: items.length + '건 (백업 복원 또는 파일 불러오기)' }];
    changeLog = items.concat(changeLog).slice(0, 500);
    try { localStorage.setItem(CHANGELOG_KEY, JSON.stringify(changeLog)); } catch (e) {}
  }
  var origApply = applyLoadedDataToUI;
  var collapsedDone = false;
  var restoredOnce = false;
  var VIEW_KEY = 'church_view_state_' + DEPT, savedView = null;
  try { sessionStorage.removeItem(VIEW_KEY); } catch (e) {}
  function saveView(){
    if (!collapsedDone) return;
    try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ v: state.activeView, ym: state.selectedYearMonth, sub: state.currentSubCategoryId, open: state.openCategoryIds, y: window.pageYOffset })); } catch (e) {}
  }
  setInterval(saveView, 700);
  document.addEventListener('visibilitychange', saveView);
  window.addEventListener('pagehide', saveView);
  function restoreSavedView(){
    state.openCategoryIds = [];
    if (savedView) {
      if (savedView.v) state.activeView = savedView.v;
      if (savedView.ym) state.selectedYearMonth = savedView.ym;
      if (savedView.sub) state.currentSubCategoryId = savedView.sub;
      if (Array.isArray(savedView.open)) state.openCategoryIds = savedView.open;
    }
  }
  applyLoadedDataToUI = function(){
    if (!collapsedDone) restoreSavedView();
    origApply.apply(this, arguments);
    if (!collapsedDone && savedView) { try { switchView(state.activeView || 'manage'); } catch (e) {} }
    try { prevSig = sigs(); } catch (e) {} };
  var waitTicks = 0;
  if (savedView) { try { restoreSavedView(); origApply(); switchView(state.activeView || 'manage'); } catch (e) {} }
  var finalTimer = setInterval(function(){
    if (collapsedDone) { clearInterval(finalTimer); return; }
    if (!remoteLoaded) return;
    if (!(lastRemoteUpdatedAt > 0) && ++waitTicks < 15) return;
    clearInterval(finalTimer);
    collapsedDone = true;
    restoreSavedView();
    origApply();
    try { switchView(state.activeView || 'manage'); } catch (e) {}
    if (savedView && savedView.y) setTimeout(function(){ window.scrollTo(0, savedView.y); }, 300);
  }, 200);

  window.openChangeLog = function(){
    var colors = { '추가': '#15803d', '수정': '#b45309', '삭제': '#b91c1c', '대량변경': '#6d28d9' };
    var html = changeLog.length ? '<table style="width:100%;border-collapse:collapse;"><tr><th ' + TH + '>일시</th><th ' + TH + '>구분</th><th ' + TH + '>대상</th><th ' + TH + '>내용</th></tr>' +
      changeLog.map(function(l){
        return '<tr><td ' + TD + '>' + stamp(l.t) + '</td><td ' + TD + '><b style="color:' + (colors[l.a] || '#000') + '">' + esc(l.a) + '</b></td><td ' + TD + '>' + esc(l.k) + '</td><td ' + TD + '>' + esc(l.x) + '</td></tr>';
      }).join('') + '</table><div style="margin-top:8px;color:#64748b;">최근 500건까지 보관됩니다. (' + esc(DEPT) + ')</div>'
      : '<div style="padding:30px;text-align:center;color:#64748b;">아직 기록된 변경 이력이 없습니다.<br>관리자 모드에서 수정하면 여기에 기록됩니다.</div>';
    openPanel('📜 변경 이력 - ' + DEPT, html);
  };

  /* ---------- 서버 저장 충돌 보호는 상단 스크립트의 saveToFirebase() 로 통합 ---------- */
  // 예전에는 이곳에서 saveToFirebase 를 다시 감싸고 window.fetch 까지 바꿔치기해서
  // 저장이 두 겹으로 돌았다. 이제는 저장 직전 후처리(변경 이력 기록)만 등록한다.
  window.onBeforeFirebaseSave = function(){ diffLog(); };
  window.addEventListener('online', function(){ updBanner(); if (isAdmin && (saveFailed || hasUnsavedChanges())) saveToFirebase(); });
  window.addEventListener('offline', updBanner);
  setInterval(function(){ updBanner(); if (saveFailed && isAdmin && navigator.onLine && !conflictChecking) saveToFirebase(); }, 10000);

  /* ---------- 자동 백업 (관리자 접속 시 하루 1회, 최근 14개 보관) ---------- */
  function autoBackup(){
    if (!isAdmin || !remoteLoaded || !state.categories.length) return;
    var d = new Date();
    var day = d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
    if (backupSnapshots.some(function(s){ return s.auto && s.day === day; })) return;
    backupSnapshots.unshift({
      id: Date.now(), auto: true, day: day,
      title: '광양교회 회계 자동 백업 [' + DEPT + ']',
      createdAt: d.getFullYear() + '.' + pad(d.getMonth()+1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()),
      data: JSON.parse(JSON.stringify(state))
    });
    var n = 0;
    backupSnapshots = backupSnapshots.filter(function(s){ if (!s.auto) return true; n++; return n <= 14; });
    saveToLocalStorage();
    updateBackupCountBadge();
    showToast('오늘의 자동 백업이 저장되었습니다.');
  }
  setInterval(autoBackup, 5000);

  /* ---------- 통계 ---------- */
  function statsHtml(year){
    var catById = {};
    state.categories.forEach(function(c){ catById[c.id] = c; });
    var rows = '', tb = 0, ts = 0;
    for (var m = 1; m <= 12; m++) {
      var ym = year + '-' + pad(m);
      var b = state.categories.filter(function(c){ return c.yearMonth === ym; }).reduce(function(s, c){ return s + (+c.budget || 0); }, 0);
      var sp = state.expenses.filter(function(e){ var c = catById[e.categoryId]; return !!c && c.yearMonth === ym; }).reduce(function(s, e){ return s + (+e.amount || 0); }, 0);
      tb += b; ts += sp;
      var rate = b > 0 ? Math.round(sp / b * 1000) / 10 : (sp > 0 ? 100 : 0);
      var col = rate > 100 ? '#dc2626' : '#2563eb';
      rows += '<tr><td ' + TD + '>' + m + '월</td><td ' + TDR + '>' + yen(b) + '</td><td ' + TDR + '>' + yen(sp) + '</td><td ' + TDR + '>' + yen(b - sp) + '</td>' +
        '<td ' + TD + ' style="min-width:110px"><div style="background:#e2e8f0;border-radius:4px;height:12px;"><div style="width:' + Math.min(100, rate) + '%;background:' + col + ';height:12px;border-radius:4px;"></div></div><div style="font-size:11px;text-align:right;">' + rate + '%</div></td></tr>';
    }
    var totRate = tb > 0 ? Math.round(ts / tb * 1000) / 10 : 0;
    var html = '<table style="width:100%;border-collapse:collapse;"><tr><th ' + TH + '>월</th><th ' + TH + '>예산(수입)</th><th ' + TH + '>지출</th><th ' + TH + '>잔액</th><th ' + TH + '>집행률</th></tr>' + rows +
      '<tr style="background:#eff6ff;font-weight:800;"><td ' + TD + '>합계</td><td ' + TDR + '>' + yen(tb) + '</td><td ' + TDR + '>' + yen(ts) + '</td><td ' + TDR + '>' + yen(tb - ts) + '</td><td ' + TD + ' style="text-align:center;">' + totRate + '%</td></tr></table>';

    var byName = {};
    state.categories.filter(function(c){ return (c.yearMonth || '').indexOf(year + '-') === 0; }).forEach(function(c){
      var o = byName[c.name] || (byName[c.name] = { b: 0, s: 0 });
      o.b += (+c.budget || 0);
    });
    state.expenses.forEach(function(e){
      var c = catById[e.categoryId];
      if (c && (c.yearMonth || '').indexOf(year + '-') === 0) byName[c.name].s += (+e.amount || 0);
    });
    var names = Object.keys(byName);
    html += '<h4 style="margin:16px 0 6px;">항목별 연간 합계 (' + year + '년)</h4>';
    html += names.length ? '<table style="width:100%;border-collapse:collapse;"><tr><th ' + TH + '>항목</th><th ' + TH + '>예산</th><th ' + TH + '>지출</th><th ' + TH + '>잔액</th></tr>' +
      names.map(function(n){ var o = byName[n]; return '<tr><td ' + TD + '>' + esc(n) + '</td><td ' + TDR + '>' + yen(o.b) + '</td><td ' + TDR + '>' + yen(o.s) + '</td><td ' + TDR + '>' + yen(o.b - o.s) + '</td></tr>'; }).join('') + '</table>'
      : '<div style="color:#64748b;">이 해에 등록된 항목이 없습니다.</div>';
    return html;
  }
  window.openStats = function(){
    var years = {};
    var cy = (state.selectedYearMonth || '').slice(0, 4) || String(new Date().getFullYear());
    years[cy] = 1;
    state.categories.forEach(function(c){ if (c.yearMonth) years[c.yearMonth.slice(0, 4)] = 1; });
    state.expenses.forEach(function(e){ if (e.date) years[e.date.slice(0, 4)] = 1; });
    var list = Object.keys(years).sort();
    var body = openPanel('📊 월별 · 연간 통계 - ' + DEPT, '<div style="margin-bottom:10px;">연도: <select id="statsYear" style="padding:5px;font-size:14px;">' +
      list.map(function(y){ return '<option value="' + y + '"' + (y === cy ? ' selected' : '') + '>' + y + '년</option>'; }).join('') + '</select></div><div id="statsOut"></div>');
    var out = document.getElementById('statsOut'), sel = document.getElementById('statsYear');
    var draw = function(){ out.innerHTML = statsHtml(sel.value); };
    sel.onchange = draw;
    draw();
  };

  /* ---------- 검색 / 필터 ---------- */
  window.openSearch = function(){
    var catNames = {};
    state.categories.forEach(function(c){ catNames[c.name] = 1; });
    var form = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px;">' +
      '<input id="sKey" placeholder="내용 키워드" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
      '<input id="sBuyer" placeholder="결제자" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
      '<select id="sCat" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;"><option value="">항목 전체</option>' + Object.keys(catNames).map(function(n){ return '<option>' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<input id="sFrom" type="date" title="시작일" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
      '<input id="sTo" type="date" title="종료일" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
      '<input id="sMin" type="number" placeholder="최소 금액" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
      '<input id="sMax" type="number" placeholder="최대 금액" style="padding:7px;border:1px solid #cbd5e1;border-radius:6px;">' +
      '</div><div id="sOut"></div>';
    openPanel('🔍 지출 검색 - ' + DEPT, form);
    var g = function(id){ return document.getElementById(id); };
    var catById = {};
    state.categories.forEach(function(c){ catById[c.id] = c; });
    var run = function(){
      var key = g('sKey').value.trim().toLowerCase(), buyer = g('sBuyer').value.trim().toLowerCase(), cat = g('sCat').value;
      var from = g('sFrom').value, to = g('sTo').value, min = g('sMin').value, max = g('sMax').value;
      var res = state.expenses.filter(function(e){
        var c = catById[e.categoryId];
        if (key && String(e.desc || '').toLowerCase().indexOf(key) < 0) return false;
        if (buyer && String(e.buyer || '').toLowerCase().indexOf(buyer) < 0) return false;
        if (cat && (!c || c.name !== cat)) return false;
        if (from && e.date < from) return false;
        if (to && e.date > to) return false;
        if (min !== '' && e.amount < +min) return false;
        if (max !== '' && e.amount > +max) return false;
        return true;
      }).sort(function(a, b){ return a.date < b.date ? 1 : -1; });
      var total = res.reduce(function(s, e){ return s + (+e.amount || 0); }, 0);
      var shown = res.slice(0, 300);
      g('sOut').innerHTML = '<div style="margin-bottom:6px;"><b>' + res.length + '건</b> / 합계 <b>' + yen(total) + '</b>' + (res.length > 300 ? ' (상위 300건만 표시)' : '') + '</div>' +
        '<table style="width:100%;border-collapse:collapse;"><tr><th ' + TH + '>일자</th><th ' + TH + '>항목</th><th ' + TH + '>내용</th><th ' + TH + '>결제자</th><th ' + TH + '>금액</th><th ' + TH + '>영수증</th></tr>' +
        shown.map(function(e){
          var c = catById[e.categoryId], n = (e.receiptImgs || []).length;
          return '<tr><td ' + TD + '>' + esc(e.date) + '</td><td ' + TD + '>' + esc(c ? c.name : '-') + '</td><td ' + TD + '>' + esc(e.desc) + '</td><td ' + TD + '>' + esc(e.buyer) + '</td><td ' + TDR + '>' + yen(e.amount) + '</td><td ' + TD + ' style="text-align:center;">' + (n ? n + '장' : '<span style="color:#dc2626">미첨부</span>') + '</td></tr>';
        }).join('') + '</table>';
    };
    ['sKey', 'sBuyer', 'sCat', 'sFrom', 'sTo', 'sMin', 'sMax'].forEach(function(id){ g(id).addEventListener('input', run); });
    run();
  };

  /* ---------- 버튼 추가 ---------- */
  var grp = document.querySelector('.backup-btn-group');
  if (grp) {
    [['🔍', '검색', 'openSearch()'], ['📊', '통계', 'openStats()'], ['📜', '변경이력', 'openChangeLog()']].forEach(function(b){
      var el = document.createElement('button');
      el.type = 'button'; el.className = 'btn-backup icon'; el.title = b[1]; el.setAttribute('aria-label', b[1]);
      var ic = document.createElement('span'); ic.className = 'ic'; ic.textContent = b[0];
      var lb = document.createElement('span'); lb.className = 'lbl'; lb.textContent = b[1];
      el.appendChild(ic); el.appendChild(lb);
      el.setAttribute('onclick', b[2]);
      grp.insertBefore(el, grp.firstChild);
    });
  }
  if (grp) {
    grp.classList.add('collapsed');
    Array.prototype.forEach.call(grp.querySelectorAll('#adminModeBtn'), function(el){ el.classList.add('keep'); });
    var tg = document.createElement('button');
    tg.type = 'button'; tg.id = 'btnMoreToggle'; tg.className = 'btn-backup icon keep';
    tg.title = '더보기';
    var tic = document.createElement('span'); tic.className = 'ic more-ic'; tic.textContent = '▾';
    var tlb = document.createElement('span'); tlb.className = 'lbl'; tlb.textContent = '더보기';
    tg.appendChild(tic); tg.appendChild(tlb);
    tg.onclick = function(){ var c = grp.classList.toggle('collapsed'); tic.textContent = c ? '▾' : '▴'; tlb.textContent = c ? '더보기' : '접기'; tg.title = tlb.textContent; };
    grp.appendChild(tg);
  }
  try { prevSig = sigs(); } catch (e) {}
  updBanner();

  /* ---------- 계정 권한 실시간 확인 ---------- */
  function checkPerm(){
    if (!CUR_USER) return;
    fetch(FIREBASE_DB_URL + '/church_users/' + CUR_USER.key + '.json?_=' + Date.now(), { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(rec){
      if (!rec) { window.logoutUser(); return; }
      var np = permOf({ role: rec.role || 'user', perms: rec.perms || {} }, DEPT);
      if (np === 'none') { window.changeProgramDept(); return; }
      var ne = np === 'edit';
      if (ne !== canEdit) {
        canEdit = ne;
        if (!ne) isAdmin = false;
        applyAdminMode();
        showToast(ne ? '수정 권한이 부여되었습니다. "수정 모드 켜기"를 누르세요.' : '수정 권한이 해제되어 보기 전용으로 전환되었습니다.');
      }
      CUR_USER.role = rec.role || 'user'; CUR_USER.perms = rec.perms || {};
      try { sessionStorage.setItem('church_user', JSON.stringify(CUR_USER)); } catch (e) {}
    }).catch(function(){});
  }
  checkPerm();
  setInterval(checkPerm, 30000);
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) checkPerm(); });
})();
