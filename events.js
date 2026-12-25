/* 교회학교 행사관리 - 유치부/초등부 공용 저장소(church_events), 여러 날 행사, 체크리스트, 복사 */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el, P = 'church_events';
  var NAMES = { kinder: '유치부', elem: '초등부' };
  /* 행사를 구분하는 색: 유치부=노랑 / 초등부=파랑 / 공통=보라 (동행부 일정 종류 색처럼 점·배지·막대에 함께 쓴다) */
  var EVCLR = {
    common: { label: '공통', line: '#7c3aed', edge: '#ddd6fe', chip: '#ede9fe', chipInk: '#4c1d95' },
    elem: { label: '초등부', line: '#2563eb', edge: '#bfdbfe', chip: '#dbeafe', chipInk: '#1e3a8a' },
    kinder: { label: '유치부', line: '#eab308', edge: '#fde68a', chip: '#fde68a', chipInk: '#422006' }
  };
  var EV_PALETTE = [
    { id:'blue', label:'파랑', line:'#2563eb', edge:'#bfdbfe', chip:'#dbeafe', chipInk:'#1e3a8a' },
    { id:'green', label:'초록', line:'#16a34a', edge:'#bbf7d0', chip:'#dcfce7', chipInk:'#14532d' },
    { id:'yellow', label:'노랑', line:'#eab308', edge:'#fde68a', chip:'#fef9c3', chipInk:'#713f12' },
    { id:'orange', label:'주황', line:'#ea580c', edge:'#fed7aa', chip:'#ffedd5', chipInk:'#7c2d12' },
    { id:'pink', label:'분홍', line:'#db2777', edge:'#fbcfe8', chip:'#fce7f3', chipInk:'#831843' },
    { id:'purple', label:'보라', line:'#7c3aed', edge:'#ddd6fe', chip:'#ede9fe', chipInk:'#4c1d95' },
    { id:'teal', label:'청록', line:'#0d9488', edge:'#99f6e4', chip:'#ccfbf1', chipInk:'#134e4a' },
    { id:'red', label:'빨강', line:'#dc2626', edge:'#fecaca', chip:'#fee2e2', chipInk:'#7f1d1d' }
  ];
  function evColor(e) {
    var c = EV_PALETTE.filter(function (x) { return e && x.id === e.color; })[0];
    if (c) return { label: EVCLR[evKind(e)].label, line: c.line, edge: c.edge, chip: c.chip, chipInk: c.chipInk };
    return EVCLR[evKind(e)];
  }
  function evKind(e) {
    if (e && e.divs && e.divs.kinder && e.divs.elem) return 'common';
    return (e && e.divs && e.divs.kinder) ? 'kinder' : 'elem';
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function nice(s) { var d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate() + '(' + DOW[d.getDay()] + ')'; }
  function endOf(e) { return e.end || e.start || ''; }

  /* 대한민국 공휴일 · 대체공휴일 (2026~2027, 우주항공청 2026-06-29 월력요항 기준 — 노동절 5/1 · 제헌절 7/17 포함) */
  var HOLIDAYS = {
    '2026-01-01': '신정',
    '2026-02-16': '설연휴', '2026-02-17': '설날', '2026-02-18': '설연휴',
    '2026-03-01': '3·1절', '2026-03-02': '대체(3·1)',
    '2026-05-01': '노동절', '2026-05-05': '어린이날',
    '2026-05-24': '부처님오신날', '2026-05-25': '대체(부처님)',
    '2026-06-06': '현충일', '2026-07-17': '제헌절',
    '2026-08-15': '광복절', '2026-08-17': '대체(광복절)',
    '2026-09-24': '추석연휴', '2026-09-25': '추석', '2026-09-26': '추석연휴',
    '2026-10-03': '개천절', '2026-10-05': '대체(개천절)', '2026-10-09': '한글날', '2026-12-25': '성탄절',
    '2027-01-01': '신정',
    '2027-02-06': '설연휴', '2027-02-07': '설날', '2027-02-08': '설연휴', '2027-02-09': '대체(설)',
    '2027-03-01': '3·1절',
    '2027-05-01': '노동절', '2027-05-03': '대체(노동절)', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날',
    '2027-06-06': '현충일',
    '2027-07-17': '제헌절', '2027-07-19': '대체(제헌절)',
    '2027-08-15': '광복절', '2027-08-16': '대체(광복절)',
    '2027-09-14': '추석연휴', '2027-09-15': '추석', '2027-09-16': '추석연휴',
    '2027-10-03': '개천절', '2027-10-04': '대체(개천절)', '2027-10-09': '한글날', '2027-10-11': '대체(한글날)',
    '2027-12-25': '성탄절', '2027-12-27': '대체(성탄절)'
  };
  function holidayOf(k) { return (k && HOLIDAYS[k]) ? HOLIDAYS[k] : ''; }
  C.EV_HOLIDAYS = HOLIDAYS;
  C.evHoliday = holidayOf;
  /* 한 달 날짜 칸(앞뒤 빈칸 null 포함, 7일 단위로 딱 맞춤) */
  function calDays(y, m) {
    var firstDow = new Date(y, m - 1, 1).getDay(), lastDay = new Date(y, m, 0).getDate(), cells = [], d;
    for (d = 0; d < firstDow; d++) cells.push(null);
    for (d = 1; d <= lastDay; d++) cells.push(y + '-' + pad(m) + '-' + pad(d));
    while (cells.length % 7) cells.push(null);
    return cells;
  }
  /* 한 주(7칸)에 걸치는 일정을 가로 막대로: colStart(1~7)·colSpan·lane(겹침 회피)·좌우 이어짐(contL/contR) */
  function calWeekBars(weekDays, ids, evData) {
    var bars = [];
    (ids || []).forEach(function (id, idx) {
      var e = evData[id]; if (!e) return;
      var st = e.start || '', en = endOf(e); if (!st) return;
      var cols = [];
      weekDays.forEach(function (k, i) { if (k && st <= k && k <= en) cols.push(i); });
      if (!cols.length) return;
      var c0 = cols[0], c1 = cols[cols.length - 1];
      var segFirst = weekDays[c0], segLast = weekDays[c1];
      bars.push({ id: id, ev: e, idx: idx, colStart: c0 + 1, colSpan: c1 - c0 + 1, startK: segFirst, endK: segLast, contL: st < segFirst, contR: en > segLast });
    });
    bars.sort(function (a, b) { return (a.colStart - b.colStart) || (b.colSpan - a.colSpan) || (a.idx - b.idx); });
    var lanes = [];
    bars.forEach(function (b) {
      var lane = 0, c;
      while (true) {
        if (!lanes[lane]) lanes[lane] = [];
        var occ = lanes[lane], clash = false;
        for (c = b.colStart; c < b.colStart + b.colSpan; c++) if (occ[c]) clash = true;
        if (!clash) { for (c = b.colStart; c < b.colStart + b.colSpan; c++) occ[c] = true; b.lane = lane; break; }
        lane++;
      }
    });
    return { bars: bars, laneCount: lanes.length };
  }
  function req(path, method, body) {
    return fetch(C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
  }

  C.eventsView = function (body, user, div) {
    var canEdit = C.featEdit(user, 'event');
    var data = {}, evatt = {};
    /* 1225-199: 동행부 일정 탭 형식 — 제목·건수 머리 + 검색/도구 줄 + 부서 칩(전체·유치부·초등부·공통).
       처음 열 때는 들어온 부서(유치부/초등부, 공통 포함)만 보여 기존 범위를 유지하고, 칩으로 나눠 볼 수 있다. */
    var divFilter = (div === 'kinder' || div === 'elem') ? div : 'all';
    function matchDiv(e) {
      if (!e || !e.divs || (!e.divs.kinder && !e.divs.elem)) return false;
      if (divFilter === 'all') return true;
      if (divFilter === 'common') return evKind(e) === 'common';
      return !!e.divs[divFilter];
    }
    function addDivs() {
      var o = {};
      if (divFilter === 'common') { o.kinder = 1; o.elem = 1; }
      else o[(divFilter === 'kinder' || divFilter === 'elem') ? divFilter : div] = 1;
      return o;
    }
    var hd2 = el('div', '', undefined, 'ch-ev-head2');
    var hdTx = el('div', '', undefined, 'ch-ev-headtx');
    hdTx.appendChild(el('div', '', '📅 행사 일정', 'ch-ev-title2'));
    var sub2 = el('div', '', '유치부·초등부 행사', 'ch-ev-sub2'); sub2.id = 'chEvSub';
    hdTx.appendChild(sub2); hd2.appendChild(hdTx);
    if (!canEdit) hd2.appendChild(el('span', '', '🔒 열람 전용', 'ch-ev-readonly'));
    body.appendChild(hd2);
    var bar = el('div', '', undefined, 'ch-ev-toolbar');
    var search = el('input', '', undefined, 'ch-input ch-ev-search'); search.placeholder = '🔍 제목·장소·내용 검색';
    bar.appendChild(search);
    var tools = el('div', '', undefined, 'ch-ev-tools');
    bar.appendChild(tools);
    body.appendChild(bar);
    var chipsBox = el('div', '', undefined, 'ch-ev-chips'); chipsBox.id = 'chEvChips';
    body.appendChild(chipsBox);
    function renderChips() {
      chipsBox.textContent = '';
      var cnt = { all: 0, kinder: 0, elem: 0, common: 0 };
      Object.keys(data).forEach(function (id) {
        var e = data[id]; if (!e || !e.divs) return;
        if (e.divs.kinder) cnt.kinder++;
        if (e.divs.elem) cnt.elem++;
        if (e.divs.kinder && e.divs.elem) cnt.common++;
        if (e.divs.kinder || e.divs.elem) cnt.all++;
      });
      [['all', '전체', ''], ['kinder', '🐣 유치부', EVCLR.kinder.line], ['elem', '🎒 초등부', EVCLR.elem.line], ['common', '공통', EVCLR.common.line]].forEach(function (x) {
        var on = divFilter === x[0];
        var b = el('button', '', undefined, 'ch-ev-chip' + (on ? ' active' : '') + ' chip-' + x[0]);
        b.type = 'button'; b.dataset.div = x[0]; b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (x[2]) { var dot = el('i', '', undefined, 'ch-ev-chipdot'); dot.style.background = x[2]; b.appendChild(dot); }
        b.appendChild(document.createTextNode(x[1] + ' ' + cnt[x[0]]));
        b.onclick = function () { divFilter = x[0]; render(); };
        chipsBox.appendChild(b);
      });
    }
    var formBox = el('div'), list = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:10px;align-items:start;', '불러오는 중...', 'ch-list');
    /* 1224-170: 행사관리 진입 시 달력을 기본으로 펼쳐 둔다 (사용자 요청 "달력은 펴져있는게 디폴트") */
    var calBox = el('div'), showCal = true, cm = new Date(); cm.setDate(1);
    var selDay = fmt(new Date());
    /* 1223-158: 달력 좌우 스와이프 달 이동 — 왼쪽으로 밀기 = 다음 달, 오른쪽으로 밀기 = 이전 달 (TOGETHER와 같은 UX) */
    var calAnim = '', tchX = 0, tchY = 0, tchAt = 0, tchOn = false;
    function moveCal(d) {
      calAnim = d > 0 ? 'next' : 'prev';
      cm.setMonth(cm.getMonth() + d);
      render();
      if (C.haptic) { try { C.haptic('tap'); } catch (e) {} }
    }
    var cb0 = el('button', '', '📆 달력', 'ch-btn sm primary'); cb0.type = 'button'; cb0.id = 'chEvCal';
    cb0.title = '달력 접고 목록만 보기'; cb0.setAttribute('aria-pressed', 'true');
    cb0.onclick = function () {
      showCal = !showCal;
      cb0.title = showCal ? '달력 접고 목록만 보기' : '달력 펼치기';
      cb0.className = 'ch-btn sm' + (showCal ? ' primary' : '');
      cb0.setAttribute('aria-pressed', showCal ? 'true' : 'false');
      render();
    };
    tools.appendChild(cb0);
    if (canEdit) {
      var ab = el('button', '', '➕ 추가', 'ch-btn sm'); ab.type = 'button'; ab.id = 'chEvAdd';
      ab.title = '행사 추가';
      ab.onclick = function () { form(null, { divs: addDivs(), checklist: [] }, false); };
      tools.appendChild(ab);
    } else {
      var lb = el('button', '', user ? '🔒 수정' : '✏️ 로그인', 'ch-btn sm'); lb.type = 'button'; lb.id = 'chEvLock';
      lb.title = user ? '행사 수정 권한이 없습니다' : '수정하려면 로그인';
      lb.onclick = function () { if (!user) C.authView('login'); else C.alert('수정 권한이 없습니다. 관리자에게 유초등부 수정 권한을 요청하세요.'); };
      tools.appendChild(lb);
    }
    body.appendChild(formBox); body.appendChild(calBox); body.appendChild(list);
    var calIds = [];
    /* 홈 '다가오는 일정'에서 항목을 눌러 들어온 경우: 그 행사 카드로 이동·강조 */
    var pendingFocus = '';
    try { pendingFocus = sessionStorage.getItem('church_ev_focus') || ''; } catch (e) {}
    /* 부서 배지: 색 점 + 유치부/초등부/공통 (동행부 종류 배지 형식) */
    function kindBadge(e) {
      var kd = evKind(e), kc = evColor(e);
      var b = el('span', '', undefined, 'ch-dep-badge ch-ev-badge ev-' + kd);
      var dot = el('i', '', undefined, 'ch-ev-chipdot'); dot.style.background = kc.line;
      b.appendChild(dot);
      b.appendChild(document.createTextNode(kd === 'common' ? '공통' : (kd === 'kinder' ? '🐣 유치부' : '🎒 초등부')));
      return b;
    }
    /* 달력에서 날짜 칸·잘린 행사 칩을 누르면 그 날 행사 전체 내용을 팝업으로 보여 준다 (이동하기 → 아래 카드로 스크롤) */
    function openDay(k, focusId) {
      var dayIds = calIds.filter(function (id) {
        var e = data[id]; if (!e) return false;
        var st = e.start || '', en = endOf(e);
        return st && st <= k && k <= en;
      });
      if (focusId && dayIds.indexOf(focusId) >= 0) dayIds = [focusId].concat(dayIds.filter(function (x) { return x !== focusId; }));
      if (!dayIds.length) return;
      var ov = el('div', '', undefined, 'ch-ev-sheet');
      var bx = el('div', '', undefined, 'ch-ev-sheet-bx');
      ov.appendChild(bx); document.body.appendChild(ov);
      /* 닫는 길이 여러 개(배경·닫기·이동하기)라 한 곳으로 모으고, 뒤로가기도 이 팝업만 닫게 등록한다 */
      function closeDaySheet() { if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.remove(); }
      ov.onclick = function (ev) { if (ev.target === ov) closeDaySheet(); };
      if (window.MH) window.MH.open(ov, closeDaySheet);
      var hd = el('div', 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;');
      hd.appendChild(el('b', 'flex:1 1 auto;font-size:16px;', '📅 ' + nice(k) + ' 행사' + (dayIds.length > 1 ? ' ' + dayIds.length + '건' : '')));
      var hol = holidayOf(k);
      if (hol) hd.appendChild(el('span', '', hol, 'ch-ev-holi-badge'));
      var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { closeDaySheet(); };
      hd.appendChild(cl); bx.appendChild(hd);
      dayIds.forEach(function (id) {
        var e = data[id], kd = evKind(e), kc = evColor(e), en = endOf(e);
        var box = el('div', 'border-left-color:' + (en && en < fmt(new Date()) ? '#94a3b8' : kc.line) + ';', undefined, 'ch-ev-sheet-ev');
        var tr = el('div', '', undefined, 'ch-ev-sumline');
        tr.appendChild(kindBadge(e));
        if (en && en < fmt(new Date())) tr.appendChild(el('span', '', '지난 행사', 'ch-ev-status past'));
        box.appendChild(tr);
        box.appendChild(el('div', '', e.title || '(제목 없음)', 'ch-ev-sheet-t'));
        if (e.start) box.appendChild(el('div', '', '📅 ' + nice(e.start) + (e.end && e.end !== e.start ? ' ~ ' + nice(e.end) + ' (' + (Math.round((parse(e.end) - parse(e.start)) / 86400000) + 1) + '일간)' : ''), 'ch-ev-sheet-line'));
        if (e.place) box.appendChild(el('div', '', '📍 ' + e.place, 'ch-ev-sheet-line'));
        if (e.owner) {
          var ow = el('div', '', undefined, 'ch-ev-sheet-line');
          ow.appendChild(document.createTextNode('👤 ')); ow.appendChild(C.nameEl(e.owner)); box.appendChild(ow);
        }
        if (e.note) box.appendChild(el('div', '', e.note, 'ch-ev-sheet-note'));
        var acts = el('div', '', undefined, 'ch-ev-sheet-acts');
        var go = el('button', '', '이동하기 ↓', 'ch-btn sm primary'); go.type = 'button';
        go.onclick = function () { closeDaySheet(); goToCard(id); };
        acts.appendChild(go); box.appendChild(acts);
        bx.appendChild(box);
      });
      if (canEdit) {
        var addDay = el('button', '', '＋ 이 날 행사 추가', 'ch-btn primary ch-ev-dayadd');
        addDay.type = 'button'; addDay.id = 'chEvDayAdd';
        addDay.onclick = function () {
          closeDaySheet();
          form(null, { start: k, end: k, divs: addDivs(), checklist: [] }, false);
        };
        bx.appendChild(addDay);
      }
    }
    /* 아래 등록된 행사 카드로 부드럽게 이동 + 잠깐 강조. 검색어 때문에 안 보이면 검색을 풀어서 찾는다 */
    function goToCard(id) {
      var card = document.getElementById('ev-card-' + id);
      if (!card && (search.value.trim() || (data[id] && !matchDiv(data[id])))) { search.value = ''; divFilter = 'all'; render(); card = document.getElementById('ev-card-' + id); }
      if (!card) return;
      if (card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.remove('ch-ev-flash');
      void card.offsetWidth;
      card.classList.add('ch-ev-flash');
      setTimeout(function () { card.classList.remove('ch-ev-flash'); }, 1900);
    }
    function drawCal(ids) {
      calIds = ids || [];
      calBox.textContent = '';
      if (!showCal) { calAnim = ''; return; }
      var animNow = calAnim; calAnim = '';
      var box = el('div', '', undefined, 'ch-ev-calwrap');
      var hd = el('div', '', undefined, 'ch-ev-calhead');
      var pv = el('button', '', '◀', 'ch-btn sm ch-ev-calnav'), nx = el('button', '', '▶', 'ch-btn sm ch-ev-calnav'); pv.type = nx.type = 'button';
      pv.id = 'chEvCalPrev'; nx.id = 'chEvCalNext';
      pv.setAttribute('aria-label', '이전 달'); nx.setAttribute('aria-label', '다음 달');
      pv.onclick = function () { moveCal(-1); };
      nx.onclick = function () { moveCal(1); };
      var mid = el('div', '', undefined, 'ch-ev-calmid');
      mid.appendChild(el('b', '', cm.getFullYear() + '년 ' + (cm.getMonth() + 1) + '월', 'ch-ev-callabel'));
      var tdBtn = el('button', '', '오늘', 'ch-btn sm ch-ev-todaybtn'); tdBtn.type = 'button'; tdBtn.id = 'chEvCalToday';
      tdBtn.onclick = function () { var t = new Date(); cm = new Date(t.getFullYear(), t.getMonth(), 1); selDay = fmt(t); render(); };
      mid.appendChild(tdBtn);
      hd.appendChild(pv); hd.appendChild(mid); hd.appendChild(nx);
      box.appendChild(hd);
      var dows = el('div', '', undefined, 'ch-ev-dows');
      DOW.forEach(function (n, i) { dows.appendChild(el('div', '', n, 'ch-ev-dow2' + (i === 0 ? ' sun' : i === 6 ? ' sat' : ''))); });
      box.appendChild(dows);
      var weeks = el('div', '', undefined, 'ch-ev-weeks' + (animNow === 'next' ? ' ch-ev-slide-next' : animNow === 'prev' ? ' ch-ev-slide-prev' : ''));
      var y = cm.getFullYear(), m = cm.getMonth() + 1, today = fmt(new Date());
      var days = calDays(y, m);
      for (var wi = 0; wi < days.length; wi += 7) {
        var wk = days.slice(wi, wi + 7);
        var weekEl = el('div', '', undefined, 'ch-ev-week');
        var daysEl = el('div', '', undefined, 'ch-ev-days');
        wk.forEach(function (k) {
          if (!k) { daysEl.appendChild(el('div', '', undefined, 'ch-ev-cell ch-ev-cell-empty')); return; }
          var dw = parse(k).getDay(), hol = holidayOf(k);
          var has = ids.some(function (id) { var e = data[id]; if (!e) return false; var st = e.start || ''; return !!st && st <= k && k <= endOf(e); });
          var cls = 'ch-ev-cell' + (k === today ? ' today' : '') + (k === selDay ? ' selected' : '') + (dw === 0 ? ' sun' : dw === 6 ? ' sat' : '') + (hol ? ' holiday' : '') + (has ? ' has-ev' : '');
          var cell = el('div', '', undefined, cls);
          cell.dataset.date = k;
          cell.setAttribute('aria-label', nice(k) + (k === selDay ? ' 선택됨' : ''));
          cell.appendChild(el('div', '', String(+k.slice(8, 10)), 'ch-ev-num'));
          if (hol) { var h = el('div', '', hol, 'ch-ev-holi'); h.title = hol; cell.appendChild(h); }
          var dayEvs = ids.filter(function (id) { var e = data[id]; if (!e) return false; var st = e.start || ''; return !!st && st <= k && k <= endOf(e); });
          if (dayEvs.length) {
            var dots = el('div', '', undefined, 'ch-ev-dots');
            dayEvs.slice(0, 3).forEach(function (id) { var dot = el('i', '', undefined, 'ch-ev-dot'); dot.style.background = evColor(data[id]).line; dots.appendChild(dot); });
            cell.appendChild(dots);
          }
          cell.onclick = (function (dayKey) { return function () { selDay = dayKey; render(); }; })(k);
          daysEl.appendChild(cell);
        });
        weekEl.appendChild(daysEl);
        var wb = calWeekBars(wk, ids, data);
        if (wb.bars.length) {
          var lanes = el('div', 'grid-template-rows:repeat(' + wb.laneCount + ',auto)', undefined, 'ch-ev-lanes');
          wb.bars.forEach(function (b) {
            var e = b.ev, kd = evKind(e), kc = evColor(e), en = endOf(e), past = en < today;
            var bcls = 'ch-ev-bar ev-' + kd + (b.contL ? ' cont-l' : '') + (b.contR ? ' cont-r' : '') + (past ? ' past' : '');
            var css = 'grid-column:' + b.colStart + ' / span ' + b.colSpan + ';grid-row:' + (b.lane + 1) + ';background:' + (past ? '#e2e8f0' : kc.chip) + ';border-left-color:' + (past ? '#94a3b8' : kc.line) + ';color:' + (past ? '#475569' : kc.chipInk) + ';';
            var bar = el('button', css, e.title || '(제목 없음)', bcls);
            bar.type = 'button'; bar.dataset.date = b.startK; bar.dataset.eid = b.id;
            bar.title = kc.label + ' · ' + (e.title || '') + ' · ' + b.startK + (en !== b.startK ? ' ~ ' + en : '');
            bar.onclick = (function (dayKey, eid) { return function (ev) { ev.stopPropagation(); openDay(dayKey, eid); }; })(b.startK, b.id);
            lanes.appendChild(bar);
          });
          weekEl.appendChild(lanes);
        }
        weeks.appendChild(weekEl);
      }
      box.appendChild(weeks);
      if (canEdit) {
        var plus = el('button', '', '＋ ' + nice(selDay) + ' 일정 추가', 'ch-btn primary ch-ev-plus');
        plus.type = 'button'; plus.id = 'chEvPlus';
        plus.onclick = function () { form(null, { start: selDay, end: selDay, divs: addDivs(), checklist: [] }, false); };
        box.appendChild(plus);
      }
      box.appendChild(el('div', '', canEdit ? '칸 탭: 날짜 선택 · ＋ 버튼: 일정 추가 · 막대 탭: 상세 · 밀기: 달 이동' : '칸 탭: 날짜 선택 · 막대 탭: 상세 · 밀기: 달 이동', 'ch-ev-calfoot'));
      /* 달력 영역 좌우 스와이프: 가로 이동이 분명하고 빠른 터치만 달을 넘긴다(세로 스크롤은 그대로) */
      box.addEventListener('touchstart', function (ev) {
        var t = ev.touches && ev.touches[0]; if (!t) { tchOn = false; return; }
        tchX = t.clientX; tchY = t.clientY; tchAt = Date.now(); tchOn = true;
      }, { passive: true });
      box.addEventListener('touchcancel', function () { tchOn = false; }, { passive: true });
      box.addEventListener('touchend', function (ev) {
        if (!tchOn) return; tchOn = false;
        var t = (ev.changedTouches && ev.changedTouches[0]) || (ev.touches && ev.touches[0]); if (!t) return;
        var dx = t.clientX - tchX, dy = t.clientY - tchY, dt = Date.now() - tchAt;
        if (dt > 600) return;
        if (Math.abs(dx) < 48) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.3) return;
        moveCal(dx < 0 ? 1 : -1);
      }, { passive: true });
      calBox.appendChild(box);
    }

    function load() {
      /* 받아 둔 값이 있으면 바로 그리고, 서버 응답이 오면 달라졌을 때만 다시 그린다 */
      C.loadPaths([P, 'church_evatt'], function (vals, fromCache) {
        if (!C.alive(list)) return;
        data = vals[0] || {}; evatt = vals[1] || {};
        render();
      }, function (e) {
        if (!C.alive(list)) return;
        if (C.cacheGet(P) === undefined) C.retryBox(list, e, function () { list.textContent = '불러오는 중...'; load(); });
      }, ['church_evatt']);
    }

    function card(id, e, past) {
      var kind = evKind(e), K = evColor(e), both = kind === 'common';
      var css = 'background:' + (past ? '#f1f5f9' : '#ffffff') + ';border-color:' + (past ? '#cbd5e1' : K.edge) + ';border-left-color:' + K.line + ';' + (past ? 'opacity:.88;' : '');
      var item = el('div', css, undefined, 'ch-item ch-ev-item ch-ev-card2 ev-' + kind + (past ? ' is-past' : ''));
      item.id = 'ev-card-' + id; item.dataset.eventId = id; item.dataset.div = kind;
      /* 동행부 카드 형식: 첫 줄 부서 배지·상태·날짜, 그 아래 제목 */
      var head = el('div', '', undefined, 'ch-ev-sumline');
      head.appendChild(kindBadge(e));
      if (past) head.appendChild(el('span', '', '지난 행사', 'ch-ev-status past'));
      else if (e.start) {
        var today = fmt(new Date()), dd = Math.round((parse(e.start) - parse(today)) / 86400000);
        var stTxt = dd > 0 ? 'D-' + dd : (endOf(e) >= today && dd <= 0 ? '진행 중' : 'D-day');
        head.appendChild(el('span', '', stTxt, 'ch-ev-status ' + (stTxt === '진행 중' ? 'ongoing' : stTxt === 'D-day' ? 'today' : 'upcoming')));
      }
      if (e.start) head.appendChild(el('span', '', '📅 ' + nice(e.start) + (e.end && e.end !== e.start ? ' ~ ' + nice(e.end) + ' (' + (Math.round((parse(e.end) - parse(e.start)) / 86400000) + 1) + '일간)' : ''), 'ch-ev-carddate'));
      item.appendChild(head);
      item.appendChild(el('div', '', e.title || '(제목 없음)', 'ch-ev-cardtitle'));
      if (e.place) item.appendChild(el('div', 'margin-top:2px;', '📍 ' + e.place));
      if (e.owner) { var ow = el('div', 'margin-top:2px;'); ow.appendChild(document.createTextNode('👤 ')); ow.appendChild(C.nameEl(e.owner)); item.appendChild(ow); }
      if (e.note) item.appendChild(el('div', 'margin-top:4px;white-space:pre-wrap;color:#475569;', e.note));
      var cl = (e.checklist || []).filter(Boolean);
      if (cl.length) {
        var done = cl.filter(function (x) { return x.d; }).length;
        var cb = el('div', 'margin-top:8px;padding:8px 10px;background:#f8fafc;border-radius:8px;');
        cb.appendChild(el('div', 'font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;', '✅ 준비 체크리스트 ' + done + '/' + cl.length));
        var barOut = el('div', 'height:6px;background:#e2e8f0;border-radius:3px;margin-bottom:6px;overflow:hidden;');
        barOut.appendChild(el('div', 'height:100%;background:#16a34a;width:' + Math.round(done / cl.length * 100) + '%;'));
        cb.appendChild(barOut);
        cl.forEach(function (x, i) {
          var row = el('label', 'display:flex;gap:8px;align-items:center;padding:3px 0;cursor:' + (canEdit ? 'pointer' : 'default') + ';' + (x.d ? 'color:#94a3b8;text-decoration:line-through;' : ''));
          var c = el('input'); c.type = 'checkbox'; c.checked = !!x.d; c.disabled = !canEdit;
          c.onchange = function () {
            var arr = (e.checklist || []).slice(); arr[i] = { t: x.t, d: c.checked };
            req(P + '/' + id + '/checklist', 'PUT', arr).then(function () { e.checklist = arr; render(); })
              .catch(function (er) { c.checked = !c.checked; C.alert('저장 실패: ' + er.message); });
          };
          row.appendChild(c); row.appendChild(el('span', '', x.t));
          cb.appendChild(row);
        });
        item.appendChild(cb);
      }
      var pc = Object.keys(evatt[id] || {}).length;
      var pb = el('button', '', '👥 참가자 체크' + (pc ? ' (' + pc + '명)' : ''), 'ch-btn sm'); pb.type = 'button';
      pb.onclick = function () { partic(id, e); };
      if (canEdit) {
        var act = el('div', '', undefined, 'ch-ev-acts');
        var eb = el('button', '', '수정', 'ch-btn sm'); eb.type = 'button'; eb.onclick = function () { form(id, e, false); };
        var cp = el('button', '', '복사', 'ch-btn sm'); cp.type = 'button'; cp.onclick = function () { form(null, e, true); };
        var db = el('button', '', '삭제', 'ch-btn sm danger'); db.type = 'button';
        db.onclick = async function () { if (await C.confirm('이 행사를 삭제할까요? (' + (both ? '유치부·초등부 양쪽에서 삭제됩니다' : '') + ')')) req(P + '/' + id, 'DELETE').then(function () { return req('church_evatt/' + id, 'DELETE'); }).then(load).catch(function (er) { C.alert('삭제 실패: ' + er.message); }); };
        act.appendChild(pb); act.appendChild(eb); act.appendChild(cp); act.appendChild(db);
        item.appendChild(act);
      } else { pb.style.marginTop = '8px'; item.appendChild(pb); }
      return item;
    }

    function render() {
      if (!C.alive(list)) return;
      list.textContent = '';
      var q = search.value.trim().toLowerCase(), today = fmt(new Date());
      var ids = Object.keys(data).filter(function (id) {
        var e = data[id]; if (!matchDiv(e)) return false;
        return !q || [e.title, e.place, e.owner, e.note].join(' ').toLowerCase().indexOf(q) >= 0;
      });
      sub2.textContent = '유치부·초등부 행사 · ' + ids.length + '건';
      renderChips();
      drawCal(ids);
      var up = ids.filter(function (id) { return !endOf(data[id]) || endOf(data[id]) >= today; });
      var past = ids.filter(function (id) { return endOf(data[id]) && endOf(data[id]) < today; });
      up.sort(function (a, b) { return (data[a].start || '9999') < (data[b].start || '9999') ? -1 : 1; });
      past.sort(function (a, b) { return (data[a].start || '') < (data[b].start || '') ? 1 : -1; });
      if (!ids.length) { list.appendChild(el('div', 'grid-column:1/-1;', q ? '검색 결과가 없습니다.' : '이 구분에 등록된 행사가 없습니다.', 'ch-empty')); return; }
      up.forEach(function (id) { list.appendChild(card(id, data[id], false)); });
      if (past.length) {
        list.appendChild(el('div', 'grid-column:1/-1;margin:14px 0 4px;font-weight:700;color:#475569;border-top:3px dashed #94a3b8;padding-top:10px;', '🗂 지난 행사 (' + past.length + ')'));
        past.forEach(function (id) { list.appendChild(card(id, data[id], true)); });
      }
      /* 홈 '다가오는 일정'에서 넘어온 행사: 카드로 스크롤 + 잠깐 강조 */
      if (pendingFocus && data[pendingFocus]) {
        var pf = pendingFocus; pendingFocus = '';
        try { sessionStorage.removeItem('church_ev_focus'); } catch (e) {}
        setTimeout(function () { goToCard(pf); }, 80);
      }
    }

    function partic(eid, e) {
      var ov = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);z-index:100001;display:flex;align-items:center;justify-content:center;padding:10px;');
      var bx = el('div', 'background:#fff;border-radius:14px;max-width:640px;width:100%;max-height:92vh;overflow:auto;padding:14px;box-sizing:border-box;');
      ov.appendChild(bx); document.body.appendChild(ov);
      function closePartic() { if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.remove(); render(); }
      ov.onclick = function (ev) { if (ev.target === ov) { closePartic(); } };
      if (window.MH) window.MH.open(ov, closePartic);   /* 뒤로가기 → 참가자 창만 닫힘 */
      bx.textContent = '불러오는 중...';
      var ds = ['kinder', 'elem'].filter(function (d) { return e.divs && e.divs[d]; });
      var jobs = ds.map(function (d) { return req('church_stu_' + d, 'GET'); });
      jobs.push(req('church_teachers', 'GET'));
      Promise.all(jobs).then(function (res) {
        var tRes = res.pop();
        var teachersAll = C.normTeachers ? C.normTeachers(tRes) : (tRes || {});
        var list = [];
        ds.forEach(function (d, i) {
          var m = res[i] || {};
          Object.keys(m).forEach(function (k) { var s = m[k]; if (s && s.name && !(C.deletedOn && C.deletedOn(s, e.start || new Date().toISOString().slice(0,10))) && !(s.lta && e.start && s.lta <= e.start)) list.push({ id: k, d: d, s: s }); });
        });
        /* 부서별 교사: 공통이면 전체(유치부+초등부), 유치부만이면 유치부 교사만, 초등부만이면 초등부 교사만 */
        var tlist = [];
        ds.forEach(function (d) {
          Object.keys(teachersAll).forEach(function (k) {
            var t = teachersAll[k];
            if (t && t.name && t.dept === d && !(C.deletedOn && C.deletedOn(t, e.start || new Date().toISOString().slice(0,10)))) tlist.push({ key: 't:' + k, d: d, t: t });
          });
        });
        evatt[eid] = evatt[eid] || {};
        var cur = evatt[eid];
        function save(id, on) {
          if (!canEdit) return;
          if (on) cur[id] = true; else delete cur[id];
          (on ? req('church_evatt/' + eid + '/' + id, 'PUT', true) : req('church_evatt/' + eid + '/' + id, 'DELETE')).catch(function (er) { C.alert('저장 실패: ' + er.message); });
        }
        function paint() {
          bx.textContent = '';
          var total = list.length + tlist.length;
          var hd = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:6px;');
          var n = list.filter(function (x) { return cur[x.id]; }).length + tlist.filter(function (x) { return cur[x.key]; }).length;
          hd.appendChild(el('b', 'flex:1;font-size:17px;', '👥 ' + (e.title || '행사') + ' 참가자 ' + n + ' / ' + total + '명'));
          var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { closePartic(); }; hd.appendChild(cl); bx.appendChild(hd);
          if (canEdit) {
            var bt = el('div', 'display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;');
            function bulkBtn(label, items, keyOf, on) {
              var b = el('button', '', label, 'ch-btn sm' + (on ? '' : ' danger')); b.type = 'button';
              b.onclick = async function () {
                if (!on && !(await C.confirm(label + '할까요?'))) return;
                var p = {};
                items.forEach(function (x) { var k = keyOf(x); if (on) { cur[k] = true; p[k] = true; } else { delete cur[k]; p[k] = null; } });
                req('church_evatt/' + eid, 'PATCH', p).catch(function (er) { C.alert('저장 실패: ' + er.message); });
                paint();
              };
              return b;
            }
            bt.appendChild(bulkBtn('학생 전원 체크', list, function (x) { return x.id; }, true));
            bt.appendChild(bulkBtn('학생 전원 해제', list, function (x) { return x.id; }, false));
            bt.appendChild(bulkBtn('교사 전원 체크', tlist, function (x) { return x.key; }, true));
            bt.appendChild(bulkBtn('교사 전원 해제', tlist, function (x) { return x.key; }, false));
            bx.appendChild(bt);
          } else bx.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin-bottom:6px;', '보기 전용입니다.'));
          /* ---- 교사 섹션 ---- */
          bx.appendChild(el('div', 'margin:8px 0 4px;padding:4px 10px;background:#fce7f3;color:#9d174d;font-weight:800;border-radius:8px;font-size:14px;', '👩‍🏫 교사 (' + tlist.length + '명)'));
          if (!tlist.length) bx.appendChild(el('div', 'color:#94a3b8;padding:6px;font-size:13px;', '이 부서에 등록된 교사가 없습니다. 교사 출석체크 > 교사 현황에서 추가하세요.'));
          ds.forEach(function (d) {
            var sub = tlist.filter(function (x) { return x.d === d; });
            if (!sub.length) return;
            if (ds.length > 1) bx.appendChild(el('div', 'margin:6px 0 3px;font-size:13px;font-weight:700;color:#9d174d;', '· ' + NAMES[d] + ' 교사 (' + sub.length + '명)'));
            var tg = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px;');
            sub.sort(function (a, b) { return String(a.t.grade || '').localeCompare(String(b.t.grade || ''), 'ko', { numeric: true }) || String(a.t.name).localeCompare(String(b.t.name), 'ko'); }).forEach(function (x) {
              var on = !!cur[x.key];
              var c = el('div', 'padding:7px 6px;border-radius:8px;border:2px solid ' + (on ? '#16a34a' : '#e2e8f0') + ';background:' + (on ? '#f0fdf4' : '#fff') + ';font-weight:700;font-size:14px;cursor:' + (canEdit ? 'pointer' : 'default') + ';');
              var nc = el('div', 'display:flex;align-items:center;gap:4px;flex-wrap:wrap;');
              nc.appendChild(document.createTextNode(on ? '✅ ' : '⬜ '));
              nc.appendChild(C.nameEl(x.t.name));
              nc.appendChild(el('span', '', NAMES[x.d] || '', 'ch-dep-badge ' + (x.d === 'elem' ? 'elem' : 'kinder')));
              c.appendChild(nc);
              if (x.t.grade) c.appendChild(el('div', 'font-size:11.5px;color:#64748b;font-weight:500;', x.t.grade));
              c.onclick = function () { save(x.key, !on); paint(); };
              tg.appendChild(c);
            });
            bx.appendChild(tg);
          });
          /* ---- 학생 섹션 ---- */
          bx.appendChild(el('div', 'margin:10px 0 4px;padding:4px 10px;background:#e0e7ff;color:#3730a3;font-weight:800;border-radius:8px;font-size:14px;', '🧑‍🎓 학생 (' + list.length + '명)'));
          if (!list.length) bx.appendChild(el('div', 'color:#94a3b8;padding:10px;', '등록된 학생이 없습니다. 학생관리에서 먼저 학생을 등록하세요.'));
          var groups = {};
          list.forEach(function (x) { var g = (ds.length > 1 ? NAMES[x.d] + ' ' : '') + (x.s.grade || '학년 미지정'); (groups[g] = groups[g] || []).push(x); });
          Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); }).forEach(function (g) {
            var tn = {}; groups[g].forEach(function (x) { if (x.s.teacher && !C.blankName(x.s.teacher)) tn[x.s.teacher] = 1; });
            var tk = Object.keys(tn);
            var gh = el('div', 'margin:8px 0 4px;padding:3px 10px;background:#e0e7ff;color:#3730a3;font-weight:700;border-radius:8px;font-size:13px;');
            gh.appendChild(document.createTextNode('🏫 ' + g));
            if (tk.length) { gh.appendChild(document.createTextNode(' · ')); tk.forEach(function (nm, i) { if (i) gh.appendChild(document.createTextNode(', ')); gh.appendChild(C.nameEl(nm)); }); }
            gh.appendChild(document.createTextNode(' (' + groups[g].length + '명)'));
            bx.appendChild(gh);
            var gr = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px;');
            groups[g].sort(function (a, b) { return String(a.s.name).localeCompare(String(b.s.name), 'ko'); }).forEach(function (x) {
              var on = !!cur[x.id];
              var nc = el('div', 'display:flex;align-items:center;gap:4px;flex-wrap:wrap;', (on ? '✅ ' : '⬜ ') + x.s.name);
              if (ds.length > 1) nc.appendChild(el('span', '', NAMES[x.d] || '', 'ch-dep-badge ' + (x.d === 'elem' ? 'elem' : 'kinder')));
              var c = el('div', 'padding:8px;border-radius:8px;border:2px solid ' + (on ? '#16a34a' : '#e2e8f0') + ';background:' + (on ? '#f0fdf4' : '#fff') + ';font-weight:600;font-size:14px;cursor:' + (canEdit ? 'pointer' : 'default') + ';');
              c.appendChild(nc);
              c.onclick = function () { save(x.id, !on); paint(); };
              gr.appendChild(c);
            });
            bx.appendChild(gr);
          });
        }
        paint();
      }).catch(function (er) { bx.textContent = '불러오기 실패: ' + er.message; });
    }

    function form(id, rec, isCopy) {
      formBox.textContent = '';
      /* 행사 추가·수정은 페이지 안 인라인 폼 대신 팝업(모달)으로 띄운다. 뒤로가기(popstate)로도 닫힌다(MH) */
      var ov = el('div', '', undefined, 'ch-ev-formov');
      var box = el('div', '', undefined, 'ch-ev-formbx ch-form');
      function closeForm() {
        if (window.MH) { try { window.MH.close(ov); } catch (e) {} }
        if (ov.parentNode) ov.parentNode.removeChild(ov);
      }
      ov.onclick = function (ev) { if (ev.target === ov) closeForm(); };
      var fhd = el('div', '', undefined, 'ch-ev-form-hd');
      fhd.appendChild(el('div', '', isCopy ? '📄 행사 복사 (날짜 등을 고쳐서 저장하세요)' : id ? '행사 수정' : '행사 추가'));
      var fxb = el('button', '', '✕ 닫기', 'ch-btn sm'); fxb.type = 'button'; fxb.id = 'chEvFormClose'; fxb.setAttribute('aria-label', '닫기');
      fxb.onclick = closeForm; fhd.appendChild(fxb);
      box.appendChild(fhd);
      var f = {};
      function addIn(k, label, ty) {
        box.appendChild(el('label', '', label, 'ch-flabel'));
        var i = ty === 'ta' ? el('textarea', '', undefined, 'ch-input') : el('input', '', undefined, 'ch-input');
        if (ty === 'ta') i.rows = 3; else i.type = ty || 'text';
        i.value = (rec[k] || '') + (isCopy && k === 'title' ? ' (복사)' : '');
        f[k] = i; box.appendChild(i);
      }
      addIn('title', '행사명');
      /* ---- 한 달력에서 첫 클릭(시작일) → 두 번째 클릭(종료일)로 기간 선택 ---- */
      var selStart = rec.start || '', selEnd = rec.end || rec.start || '', picking = false, todayS = fmt(new Date());
      var sd0 = parse(selStart || todayS), cm = new Date(sd0.getFullYear(), sd0.getMonth(), 1);
      box.appendChild(el('label', '', '📅 행사 날짜 (달력에서 시작일 → 종료일 순서로 클릭 · 같은 날이면 한 번 더 클릭)', 'ch-flabel'));
      var rgTxt = el('div', '', undefined, 'ch-ev-range');
      var calBox = el('div', '', undefined, 'ch-ev-cal');
      box.appendChild(rgTxt); box.appendChild(calBox);
      function rangeInfo() {
        if (!selStart) return '달력에서 날짜를 클릭하세요';
        var st = nice(selStart), en = selEnd && selEnd !== selStart ? nice(selEnd) : '';
        if (!en) return st + ' · 당일 (1일)';
        var nights = Math.round((parse(selEnd) - parse(selStart)) / 86400000);
        return st + ' ~ ' + en + ' · ' + nights + '박 ' + (nights + 1) + '일';
      }
      function pick(k) {
        if (!selStart || !picking) { selStart = k; selEnd = k; picking = true; }
        else if (k < selStart) { selEnd = selStart; selStart = k; picking = false; }
        else { selEnd = k; picking = false; }
        paintRange();
      }
      function paintRange() {
        rgTxt.textContent = '📅 ' + rangeInfo();
        calBox.textContent = '';
        var hd = el('div', '', undefined, 'ch-ev-cal-hd');
        var pv = el('button', '', '◀', 'ch-btn sm'), nx = el('button', '', '▶', 'ch-btn sm'); pv.type = nx.type = 'button';
        pv.onclick = function () { cm.setMonth(cm.getMonth() - 1); paintRange(); };
        nx.onclick = function () { cm.setMonth(cm.getMonth() + 1); paintRange(); };
        hd.appendChild(pv); hd.appendChild(el('b', '', cm.getFullYear() + '년 ' + (cm.getMonth() + 1) + '월')); hd.appendChild(nx);
        calBox.appendChild(hd);
        var g = el('div', '', undefined, 'ch-ev-grid');
        DOW.forEach(function (n, i) { var w = el('div', '', n, 'ch-ev-dow'); w.style.color = i === 0 ? '#dc2626' : i === 6 ? '#2563eb' : '#475569'; g.appendChild(w); });
        var first = new Date(cm.getFullYear(), cm.getMonth(), 1), last = new Date(cm.getFullYear(), cm.getMonth() + 1, 0);
        for (var i = 0; i < first.getDay(); i++) g.appendChild(el('div'));
        for (var day = 1; day <= last.getDate(); day++) {
          var k = fmt(new Date(cm.getFullYear(), cm.getMonth(), day));
          var inR = !!(selStart && selEnd && selStart <= k && k <= selEnd);
          var isEdge = k === selStart || !!(selEnd && selEnd !== selStart && k === selEnd);
          var b = el('button', '', String(day), 'ch-ev-day' + (inR ? (isEdge ? ' edge' : ' in') : '') + (k === todayS ? ' today' : ''));
          b.type = 'button'; b.dataset.date = k;
          b.onclick = function () { pick(this.dataset.date); };
          g.appendChild(b);
        }
        calBox.appendChild(g);
        calBox.appendChild(el('div', 'font-size:12px;color:#64748b;margin-top:6px;', picking ? '시작일을 골랐어요. 종료일을 클릭하세요 (같은 날이면 그대로 저장해도 됩니다).' : '날짜를 클릭하면 기간을 새로 정할 수 있어요.'));
      }
      paintRange();
      addIn('place', '장소');
      addIn('owner', '담당');
      addIn('note', '내용/메모', 'ta');
      box.appendChild(el('label', '', '일정 색상', 'ch-flabel'));
      var selColor = rec.color || '';
      var pal = el('div', '', undefined, 'ch-ev-palette');
      function paintPal() {
        pal.textContent = '';
        var none = el('button', '', '기본', 'ch-ev-swatch none' + (!selColor ? ' on' : ''));
        none.type = 'button'; none.title = '부서 기본 색';
        none.onclick = function () { selColor = ''; paintPal(); };
        pal.appendChild(none);
        EV_PALETTE.forEach(function (c) {
          var b = el('button', 'background:' + c.chip + ';border-color:' + c.line + ';', '', 'ch-ev-swatch' + (selColor === c.id ? ' on' : ''));
          b.type = 'button'; b.title = c.label; b.setAttribute('aria-label', c.label);
          b.onclick = function () { selColor = c.id; paintPal(); };
          pal.appendChild(b);
        });
      }
      paintPal(); box.appendChild(pal);
      box.appendChild(el('label', '', '보이는 곳 (둘 다 체크하면 공통)', 'ch-flabel'));
      var dv = el('div', 'display:flex;gap:14px;margin-bottom:6px;'), dc = {};
      ['kinder', 'elem'].forEach(function (d) {
        var l = el('label', 'display:flex;gap:6px;align-items:center;'); var c = el('input'); c.type = 'checkbox';
        c.checked = !!(rec.divs && rec.divs[d]); dc[d] = c; l.appendChild(c); l.appendChild(el('span', '', NAMES[d])); dv.appendChild(l);
      });
      box.appendChild(dv);
      box.appendChild(el('label', '', '✅ 준비 체크리스트', 'ch-flabel'));
      var clBox = el('div'), rows = [];
      function addRow(t, d) {
        var r = el('div', '', undefined, 'ch-actions'); r.style.marginBottom = '4px';
        var i = el('input', 'flex:1;', undefined, 'ch-input'); i.placeholder = '준비 항목'; i.value = t || '';
        var x = el('button', '', '✕', 'ch-btn sm danger'); x.type = 'button';
        var o = { i: i, d: !!d, r: r };
        x.onclick = function () { clBox.removeChild(r); rows.splice(rows.indexOf(o), 1); };
        r.appendChild(i); r.appendChild(x); clBox.appendChild(r); rows.push(o); return i;
      }
      (rec.checklist || []).filter(Boolean).forEach(function (x) { addRow(x.t, isCopy ? false : x.d); });
      box.appendChild(clBox);
      var add = el('button', '', '+ 항목 추가', 'ch-btn sm'); add.type = 'button'; add.onclick = function () { addRow('').focus(); };
      box.appendChild(add);
      var act = el('div', 'margin-top:10px;', undefined, 'ch-actions');
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
      var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button'; cn.onclick = closeForm;
      sv.onclick = function () {
        var out = { title: f.title.value.trim(), color: selColor, start: selStart, end: (selEnd && selEnd !== selStart) ? selEnd : '', place: f.place.value.trim(), owner: f.owner.value.trim(), note: f.note.value.trim(), updatedBy: user.name, updatedAt: Date.now() };
        if (!out.title) { C.alert('행사명을 입력하세요.'); return; }
        if (!out.start) { C.alert('달력에서 날짜를 선택하세요.'); return; }
        out.divs = {}; ['kinder', 'elem'].forEach(function (d) { if (dc[d].checked) out.divs[d] = 1; });
        if (!out.divs.kinder && !out.divs.elem) { C.alert('유치부 또는 초등부를 하나 이상 선택하세요.'); return; }
        out.checklist = rows.filter(function (o) { return o.i.value.trim(); }).map(function (o) { return { t: o.i.value.trim(), d: o.d }; });
        var nid = id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
        sv.disabled = true;
        req(P + '/' + nid, 'PUT', out).then(function () { closeForm(); load(); })
          .catch(function (e) { sv.disabled = false; C.alert('저장 실패: ' + e.message); });
      };
      act.appendChild(sv); act.appendChild(cn); box.appendChild(act);
      ov.appendChild(box);
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, closeForm);   /* 뒤로가기 → 이 팝업만 닫힘 */
    }

    search.oninput = render;
    load();
    C.watch(list, ['church_events', 'church_evatt'], load, function () { return !!formBox.firstChild; });
  };

  /* ---------- 홈(유초등부 메뉴) '📅 다가오는 일정 (2주)' 기본 접힘 카드 ---------- */
  var upOpen = false;
  function ymdAdd(k, n) { var d = parse(k); d.setDate(d.getDate() + n); return fmt(d); }
  function shortDate(k) { var d = parse(k); return (d.getMonth() + 1) + '/' + d.getDate() + '(' + DOW[d.getDay()] + ')'; }
  function upBadge(e, today) {
    var st = e.start || '', en = endOf(e);
    if (!st) return { text: '', cls: '' };
    if (st <= today && today <= en) return st === today ? { text: 'D-day', cls: 'today' } : { text: '진행 중', cls: 'ongoing' };
    var dd = Math.round((parse(st) - parse(today)) / 86400000);
    return { text: 'D-' + dd, cls: 'upcoming' };
  }
  C.EV_UPCOMING_DAYS = 14;
  /* 오늘 ~ 오늘+14일과 겹치는 일정(종료일 >= 오늘, 시작일 <= 오늘+14).
     부서가 정해진 회원(유치부/초등부)은 그 부서 + 공통만, 부서가 없는 관리자(유초등부)는 전체 부서. */
  C.eventsUpcomingList = function (events, user, today) {
    var t = today || fmt(new Date()), until = ymdAdd(t, C.EV_UPCOMING_DAYS);
    var d = C.divOf ? C.divOf(user || {}) : '';
    var ids = Object.keys(events || {}).filter(function (id) {
      var e = events[id]; if (!e || !e.start) return false;
      var en = endOf(e);
      if (!(e.start <= until && en >= t)) return false;
      if (d) return !!(e.divs && e.divs[d]);
      return true;
    });
    ids.sort(function (a, b) {
      var A = events[a], B = events[b];
      var ao = (A.start < t && endOf(A) >= t) ? 0 : 1, bo = (B.start < t && endOf(B) >= t) ? 0 : 1;
      if (ao !== bo) return ao - bo;
      return String(A.start).localeCompare(String(B.start)) || String(A.title || '').localeCompare(String(B.title || ''), 'ko');
    });
    return ids;
  };
  /* 유초등부 메뉴(portal) 상단에 다가오는 일정 접힘 카드를 붙인다. go 는 hub.js 의 탭 이동 콜백 */
  C.eventsUpcomingBar = function (wrap, user, go) {
    if (!C.featView || !C.featView(user, 'event')) return;
    var host = el('div');
    wrap.appendChild(host);
    var UP_MAX = 3, events = {};
    function draw() {
      if (!C.alive(host)) return;
      host.textContent = '';
      var today = fmt(new Date());
      var ids = C.eventsUpcomingList(events, user, today);
      var card = el('div', '', undefined, 'ch-upcard');
      card.id = 'chUpcomingEvents';
      card.setAttribute('data-open', upOpen ? '1' : '0');
      if (!ids.length) {
        var emptySum = el('div', '', undefined, 'ch-up-sum ch-up-static');
        emptySum.appendChild(el('span', '', '📅 다가오는 일정 (2주) · 없음', 'ch-up-title'));
        card.appendChild(emptySum);
        host.appendChild(card);
        return;
      }
      var near = events[ids[0]], nb = upBadge(near, today);
      var sum = el('button', '', undefined, 'ch-up-sum');
      sum.type = 'button'; sum.id = 'chUpSum';
      sum.setAttribute('aria-expanded', upOpen ? 'true' : 'false');
      sum.setAttribute('aria-controls', 'chUpBody');
      var main = el('span', '', undefined, 'ch-up-main');
      main.appendChild(el('span', '', '📅 다가오는 일정 (2주) · ' + ids.length + '건', 'ch-up-title'));
      main.appendChild(el('span', '', '· ' + (near.title || '(제목 없음)') + ' ' + shortDate(near.start) + (nb.text ? ' ' + nb.text : ''), 'ch-up-preview'));
      sum.appendChild(main);
      sum.appendChild(el('span', '', upOpen ? '▴' : '▾', 'ch-up-chev'));
      sum.onclick = function () {
        upOpen = !upOpen;
        card.setAttribute('data-open', upOpen ? '1' : '0');
        var bodyEl = document.getElementById('chUpBody');
        if (bodyEl) bodyEl.hidden = !upOpen;
        sum.setAttribute('aria-expanded', upOpen ? 'true' : 'false');
        var cv = sum.querySelector('.ch-up-chev'); if (cv) cv.textContent = upOpen ? '▴' : '▾';
      };
      card.appendChild(sum);
      var body = el('div', '', undefined, 'ch-up-body');
      body.id = 'chUpBody'; body.hidden = !upOpen;
      var listEl = el('div', '', undefined, 'ch-up-list');
      ids.slice(0, UP_MAX).forEach(function (id) {
        var e = events[id], kd = evKind(e), kc = evColor(e), en = endOf(e), sb = upBadge(e, today);
        var row = el('button', '', undefined, 'ch-up-row');
        row.type = 'button'; row.id = 'chUpEv_' + id; row.dataset.eid = id;
        var dot = el('i', '', undefined, 'ch-up-dot'); dot.style.background = kc.line; dot.title = kc.label; row.appendChild(dot);
        row.appendChild(el('span', '', shortDate(e.start) + (en && en !== e.start ? '~' + shortDate(en) : ''), 'ch-up-date'));
        row.appendChild(el('span', '', e.title || '(제목 없음)', 'ch-up-name'));
        if (sb.text) row.appendChild(el('span', '', sb.text, 'ch-up-dd ' + sb.cls));
        row.onclick = function () {
          try {
            sessionStorage.setItem('church_ev_focus', id);
            /* 한쪽 부서 일정이면 행사관리 탭이 그 부서로 열리게 맞춰 둔다 */
            if (e.divs && e.divs.elem && !e.divs.kinder) sessionStorage.setItem('church_div', 'elem');
            else if (e.divs && e.divs.kinder && !e.divs.elem) sessionStorage.setItem('church_div', 'kinder');
          } catch (er) {}
          if (go) go('event');
        };
        listEl.appendChild(row);
      });
      body.appendChild(listEl);
      if (ids.length > UP_MAX) {
        var more = el('button', '', '+' + (ids.length - UP_MAX) + '건 더 보기 →', 'ch-up-more');
        more.type = 'button'; more.id = 'chUpMore';
        more.onclick = function () { if (go) go('event'); };
        body.appendChild(more);
      }
      card.appendChild(body);
      host.appendChild(card);
    }
    var cached = C.cacheGet('church_events');
    if (cached !== undefined) { events = cached || {}; draw(); }
    C.loadPaths(['church_events'], function (vals) {
      if (!C.alive(host)) return;
      events = vals[0] || {}; draw();
    }, function () {
      if (C.cacheGet('church_events') !== undefined) return;
      if (!C.alive(host)) return;
      host.textContent = '';
      var card = el('div', '', undefined, 'ch-upcard');
      card.id = 'chUpcomingEvents';
      var sum = el('div', '', undefined, 'ch-up-sum ch-up-static');
      sum.appendChild(el('span', '', '📅 다가오는 일정 (2주) · 불러오지 못함', 'ch-up-title'));
      card.appendChild(sum); host.appendChild(card);
    }, ['church_events']);
  };
})();
