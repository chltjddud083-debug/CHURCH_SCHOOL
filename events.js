/* 교회학교 행사관리 - 유치부/초등부 공용 저장소(church_events), 여러 날 행사, 체크리스트, 복사 */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el, P = 'church_events';
  var NAMES = { kinder: '유치부', elem: '초등부' };
  /* 행사를 구분하는 색: 공통=파랑 / 초등부=초록 / 유치부=노랑 */
  var EVCLR = {
    common: { label: '공통', line: '#2563eb', edge: '#bfdbfe', chip: '#dbeafe', chipInk: '#1e3a8a' },
    elem: { label: '초등부', line: '#16a34a', edge: '#bbf7d0', chip: '#dcfce7', chipInk: '#14532d' },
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
  /* 분류 태그가 곧 색이다: 유치부=노랑 / 초등부=초록 / 공통=파랑.
     저장된 color 가 태그 색과 달라도 화면 표시는 분류 태그 색을 따른다. */
  var EV_TAG_COLOR = { kinder: 'yellow', elem: 'green', common: 'blue' };
  /* 분류태그 설정(church_event_tags, 관리자 설정·전체 공통). 설정이 없으면 기본 3개.
     일정은 tagId 로 태그를 가리키고, 옛 일정(tagId 없음)은 divs 로 기본 태그에 연결된다.
     색은 태그로만 정해진다(일정별 임의 색 선택 없음). */
  var EV_DEFAULT_TAGS = [
    { id: 'kinder', label: '유치부', color: '#eab308', divs: { kinder: 1 } },
    { id: 'elem', label: '초등부', color: '#16a34a', divs: { elem: 1 } },
    { id: 'common', label: '공통', color: '#2563eb', divs: { kinder: 1, elem: 1 } }
  ];
  var evTagCfg = null;
  function evTagDivs(d) {
    var o = {};
    if (d && d.kinder) o.kinder = 1;
    if (d && d.elem) o.elem = 1;
    return (o.kinder || o.elem) ? o : { kinder: 1, elem: 1 };
  }
  function evTagsList() {
    var raw = evTagCfg, arr = [];
    if (Array.isArray(raw)) arr = raw.slice();
    else if (raw && typeof raw === 'object') {
      arr = Object.keys(raw).map(function (k) { var t = raw[k] || {}; return { id: k, label: t.label, color: t.color, divs: t.divs, order: t.order }; });
      arr.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    }
    arr = arr.filter(function (t) { return t && t.id && String(t.label || '').trim(); }).map(function (t) {
      return { id: String(t.id), label: String(t.label).trim(), color: /^#[0-9a-fA-F]{6}$/.test(t.color || '') ? t.color : '#2563eb', divs: evTagDivs(t.divs) };
    });
    return arr.length ? arr : EV_DEFAULT_TAGS.map(function (t) { return { id: t.id, label: t.label, color: t.color, divs: evTagDivs(t.divs) }; });
  }
  function evTagById(id) {
    var list = evTagsList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function evSetTags(cfg) { evTagCfg = cfg || null; }
  function evMix(hex, ratio) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function m(v) { return Math.round(v + (255 - v) * ratio); }
    return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
  }
  function evTagColorObj(t) {
    var base = EVCLR[t.id];
    if (base && base.line.toLowerCase() === String(t.color).toLowerCase()) {
      return { label: t.label, line: base.line, edge: base.edge, chip: base.chip, chipInk: base.chipInk };
    }
    return { label: t.label, line: t.color, edge: evMix(t.color, .65), chip: evMix(t.color, .82), chipInk: '#1e293b' };
  }
  function evKind(e) {
    if (e && e.tagId && evTagById(e.tagId)) return e.tagId;
    if (e && e.divs && e.divs.kinder && e.divs.elem) return 'common';
    return (e && e.divs && e.divs.kinder) ? 'kinder' : 'elem';
  }
  function evTagOf(e) {
    return evTagById(evKind(e)) || evTagsList()[0];
  }
  function evColor(e) {
    return evTagColorObj(evTagOf(e));
  }
  C.eventsTagsSet = evSetTags;
  C.eventsTagsList = evTagsList;
  /* 반복 일정: 원본 1건에 repeatFreq(daily|weekly|monthly|yearly)·repeatUntil(마지막 회차 시작일)·
     repeatCount(전체 횟수)를 저장하고, 화면에서는 회차별로 펼쳐 보여 준다.
     특정 회차만 삭제하면 exdates[회차 시작일]=1, 특정 회차만 수정하면 overrides[회차 시작일]에
     바꾼 내용을 저장한다. 참가자 체크(church_evatt)는 회차 id(원본id@회차시작일)로 따로 저장된다. */
  var EV_REPEAT_LABEL = { daily: '매일', weekly: '매주', monthly: '매월', yearly: '매년' };
  function evRepeatFreq(e) { return (e && EV_REPEAT_LABEL[e.repeatFreq]) ? e.repeatFreq : ''; }
  function addDaysStr(k, n) { var d = parse(k); d.setDate(d.getDate() + n); return fmt(d); }
  function occStartAt(start, freq, n) {
    var d = parse(start);
    if (freq === 'daily') return addDaysStr(start, n);
    if (freq === 'weekly') return addDaysStr(start, n * 7);
    if (freq === 'monthly') {
      var lastM = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
      return fmt(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), lastM)));
    }
    var lastY = new Date(d.getFullYear() + n, d.getMonth() + 1, 0).getDate();
    return fmt(new Date(d.getFullYear() + n, d.getMonth(), Math.min(d.getDate(), lastY)));
  }
  function expandEvents(raw) {
    var out = {};
    Object.keys(raw || {}).forEach(function (id) {
      var e = raw[id];
      if (!e || !e.start || !evRepeatFreq(e)) { out[id] = e; return; }
      var freq = evRepeatFreq(e);
      var dur = e.end ? Math.round((parse(e.end) - parse(e.start)) / 86400000) : 0;
      if (!(dur > 0)) dur = 0;
      var until = e.repeatUntil || '', count = parseInt(e.repeatCount, 10) || 0;
      var limit = addDaysStr(fmt(new Date()), 732);
      for (var n = 0; n < 2000; n++) {
        if (count && n >= count) break;
        var s = occStartAt(e.start, freq, n);
        if (until && s > until) break;
        if (!until && !count && s > limit) break;
        if (e.exdates && e.exdates[s]) continue;
        var ov = (e.overrides && e.overrides[s]) || null;
        if (ov && ov.deleted) continue;
        var c = {};
        Object.keys(e).forEach(function (k) { c[k] = e[k]; });
        if (ov) Object.keys(ov).forEach(function (k) { c[k] = ov[k]; });
        if (!ov || !ov.start) c.start = s;
        if (!ov || ov.end === undefined) c.end = dur ? addDaysStr(s, dur) : '';
        c._base = id; c._occ = s; c._repeat = true;
        out[id + '@' + s] = c;
      }
    });
    return out;
  }
  C.eventsExpand = expandEvents;
  function repeatText(e) {
    var f = evRepeatFreq(e); if (!f) return '';
    return '🔁 ' + EV_REPEAT_LABEL[f] + ' 반복' + (e.repeatUntil ? ' · ' + nice(e.repeatUntil) + '까지' : (e.repeatCount ? ' · ' + e.repeatCount + '회' : ''));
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

  /* ===== 1226-23: 행사관리 일정카드 — 체크리스트 도우미 =====
     읽기는 기존 데이터 100% 호환: [{t,d}] · {text,done} · 문자열 배열 · 줄바꿈 문자열(□/☑, [ ]/[x]) · checklist 없음 → [{t,d}].
     쓰기는 checklist 필드만 최소 쓰기 — 단일 일정은 church_events/<id>/checklist PUT, 반복 회차는 그 회차의 overrides 에만 PATCH. */
  function evChkList(e) {
    var raw = e && e.checklist, out = [];
    function push(t, d) {
      t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
      if (t) out.push({ t: t, d: !!d });
    }
    if (typeof raw === 'string') {
      raw.split(/\r?\n/).forEach(function (line) {
        var s = String(line).trim(); if (!s) return;
        var on = /^(?:☑|✅|✔|\[x\]|\[X\])\s*/.exec(s);
        if (on) { push(s.slice(on[0].length), true); return; }
        push(s.replace(/^(?:☐|□|\[\s?\])\s*/, ''), false);
      });
    } else if (Array.isArray(raw)) {
      raw.forEach(function (x) {
        if (x == null) return;
        if (typeof x === 'string') { push(x, false); return; }
        if (typeof x === 'object') push(x.t != null ? x.t : x.text, x.d != null ? x.d : x.done);
      });
    } else if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach(function (k) {
        var x = raw[k];
        if (x && typeof x === 'object') push(x.t != null ? x.t : x.text, x.d != null ? x.d : x.done);
        else if (typeof x === 'string') push(x, false);
      });
    }
    return out;
  }
  function evSaveChk(id, e, arr) {
    var saveReq = e._repeat
      ? req(P + '/' + e._base + '/overrides/' + e._occ, 'PATCH', { checklist: arr })
      : req(P + '/' + id + '/checklist', 'PUT', arr);
    return saveReq.then(function () { e.checklist = arr; });
  }
  /* D-day 배지: 남음 D-n(초록) · 오늘/진행 중 D-day(파랑) · 지난 일정 D+n(회색) */
  function evDdayInfo(e, today) {
    var st = e && e.start ? String(e.start) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(st)) return null;
    var en = endOf(e);
    if (en && en < today) return { text: 'D+' + Math.round((parse(today) - parse(st)) / 86400000), cls: 'past' };
    if (st <= today) return { text: 'D-day', cls: 'today' };
    return { text: 'D-' + Math.round((parse(st) - parse(today)) / 86400000), cls: 'up' };
  }

  C.eventsView = function (body, user, div) {
    var canEdit = C.featEdit(user, 'event');
    var rawData = {}, data = {}, evatt = {};
    var bar = el('div', '', undefined, 'ch-toolbar ch-evbar');
    var search = el('input', '', undefined, 'ch-input'); search.placeholder = '🔍 검색';
    bar.appendChild(search);
    if (canEdit) {
      var ab = el('button', '', '+ 추가', 'ch-btn primary'); ab.type = 'button'; ab.id = 'chEvAdd';
      ab.title = '행사 추가';
      ab.onclick = function () { form(null, { divs: (function () { var o = {}; o[div] = 1; return o; })(), checklist: [] }, false); };
      bar.appendChild(ab);
    } else {
      var lb = el('button', '', user ? '🔒 수정' : '✏️ 로그인', 'ch-btn'); lb.type = 'button'; lb.id = 'chEvLock';
      lb.title = user ? '행사 수정 권한이 없습니다' : '수정하려면 로그인';
      lb.onclick = function () { if (!user) C.authView('login'); else C.alert('수정 권한이 없습니다. 관리자에게 유초등부 수정 권한을 요청하세요.'); };
      bar.appendChild(lb);
    }
    /* 1226-25: 분류태그 설정도 행사관리 수정 권한(featEdit 'event')이 있으면 부관리자와 같게 연다 */
    if (canEdit) {
      var tb = el('button', '', '🏷️ 태그 설정', 'ch-btn sm'); tb.type = 'button'; tb.id = 'chEvTagSettings';
      tb.title = '분류태그 추가·삭제·이름·색상 설정';
      tb.onclick = function () { tagSettings(); };
      bar.appendChild(tb);
    }
    body.appendChild(bar);
    body.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin-bottom:4px;', 'ⓘ 공동 행사는 유치부·초등부 함께 표시'));
    /* 색별 표시(분류 범례) 토글: 하나 누르면 그것만, 더 누르면 추가(중복 선택), 다시 누르면 해제, 다 풀면 전체 */
    var tagSel = {};
    function tagSelCount() { return Object.keys(tagSel).length; }
    var lg = el('div', '', undefined, 'ch-ev-legend');
    function drawLegend() {
      lg.textContent = '';
      var tags = evTagsList();
      Object.keys(tagSel).forEach(function (id) { if (!tags.some(function (t) { return t.id === id; })) delete tagSel[id]; });
      var allBtn = el('button', '', '전체', 'ch-ev-legend-btn' + (tagSelCount() ? ' dim' : ' on'));
      allBtn.type = 'button'; allBtn.dataset.tag = 'all';
      allBtn.setAttribute('aria-pressed', tagSelCount() ? 'false' : 'true');
      allBtn.onclick = function () { tagSel = {}; drawLegend(); render(); };
      lg.appendChild(allBtn);
      tags.forEach(function (t) {
        var kc = evTagColorObj(t);
        var on = !!tagSel[t.id];
        var b = el('button', '', undefined, 'ch-ev-legend-btn' + (on ? ' on' : (tagSelCount() ? ' dim' : '')));
        b.type = 'button'; b.dataset.tag = t.id; b.title = t.label;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.appendChild(el('span', 'display:inline-block;width:12px;height:12px;flex:0 0 auto;border-radius:3px;background:' + kc.chip + ';border-left:4px solid ' + kc.line + ';box-sizing:border-box;'));
        b.appendChild(el('span', '', t.label, 'ch-ev-legend-name'));
        b.onclick = function () {
          if (tagSel[t.id]) delete tagSel[t.id]; else tagSel[t.id] = 1;
          drawLegend(); render();
        };
        lg.appendChild(b);
      });
    }
    drawLegend();
    body.appendChild(lg);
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
    var cb0 = el('button', '', '📋 목록', 'ch-btn sm primary'); cb0.type = 'button'; cb0.id = 'chEvCal';
    cb0.title = '달력 접고 목록만 보기';
    cb0.onclick = function () {
      showCal = !showCal;
      cb0.textContent = showCal ? '📋 목록' : '📆 달력';
      cb0.title = showCal ? '달력 접고 목록만 보기' : '달력 펼치기';
      cb0.className = 'ch-btn sm' + (showCal ? ' primary' : '');
      render();
    };
    bar.appendChild(cb0);
    body.appendChild(formBox); body.appendChild(calBox); body.appendChild(list);
    var calIds = [];
    /* 홈 '다가오는 일정'에서 항목을 눌러 들어온 경우: 그 행사 카드로 이동·강조 */
    var pendingFocus = '';
    try { pendingFocus = sessionStorage.getItem('church_ev_focus') || ''; } catch (e) {}
    /* 1226-26: 일정 카드 공유 딥링크(?tab=events&div=…&date=…&id=…) — 해당 월·날짜 선택 + 그 카드 자동 펼침·스크롤.
       한 번 적용하면 church_ev_dl_done 에 기록해 같은 화면에서 다시 스크롤하지 않는다. */
    var evDlId = '';
    (function () {
      var dl = C.deeplinkApplied ? C.deeplinkApplied('event') : null;
      if (!dl || !dl.id) return;
      var id = String(dl.id), done = '';
      try { done = sessionStorage.getItem('church_ev_dl_done') || ''; } catch (e) {}
      if (done === id) return;
      evDlId = id;
      if (dl.date && /^\d{4}-\d{2}-\d{2}$/.test(dl.date)) {
        var dd = parse(dl.date);
        if (!isNaN(dd.getTime())) { cm = new Date(dd.getFullYear(), dd.getMonth(), 1); selDay = dl.date; }
      }
      pendingFocus = id;
    })();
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
        var box = el('div', 'border-left-color:' + kc.line + ';background:' + kc.chip + ';', undefined, 'ch-ev-sheet-ev');
        var tr = el('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;');
        tr.appendChild(el('span', '', e.title || '(제목 없음)', 'ch-ev-sheet-t'));
        tr.appendChild(el('span', '', kc.label, 'ch-dep-badge ch-ev-badge ev-' + kd));
        if (en && en < fmt(new Date())) tr.appendChild(el('span', 'font-size:11px;padding:1px 7px;border-radius:10px;background:#e2e8f0;color:#475569;', '지난 행사'));
        box.appendChild(tr);
        if (e.start) box.appendChild(el('div', '', '📅 ' + nice(e.start) + (e.end && e.end !== e.start ? ' ~ ' + nice(e.end) + ' (' + (Math.round((parse(e.end) - parse(e.start)) / 86400000) + 1) + '일간)' : ''), 'ch-ev-sheet-line'));
        if (e._repeat) box.appendChild(el('div', '', repeatText(e), 'ch-ev-sheet-line'));
        if (e.place) box.appendChild(el('div', '', '📍 ' + e.place, 'ch-ev-sheet-line'));
        if (e.owner) {
          var ow = el('div', '', undefined, 'ch-ev-sheet-line');
          ow.appendChild(document.createTextNode('👤 ')); ow.appendChild(C.nameEl(e.owner)); box.appendChild(ow);
        }
        if (e.note) box.appendChild(el('div', '', e.note, 'ch-ev-sheet-note'));
        var acts = el('div', '', undefined, 'ch-ev-sheet-acts');
        var go = el('button', '', '이동하기 ↓', 'ch-btn sm primary'); go.type = 'button';
        go.onclick = function () { closeDaySheet(); goToCard(id); };
        acts.appendChild(go);
        if (canEdit) {
          var seb = el('button', '', '수정', 'ch-btn sm'); seb.type = 'button';
          seb.onclick = (function (eid, ev2) { return function () { closeDaySheet(); editEvent(eid, ev2); }; })(id, e);
          var sdb = el('button', '', '삭제', 'ch-btn sm danger'); sdb.type = 'button';
          sdb.onclick = (function (eid, ev2) { return function () { closeDaySheet(); deleteEvent(eid, ev2); }; })(id, e);
          acts.appendChild(seb); acts.appendChild(sdb);
        }
        box.appendChild(acts);
        bx.appendChild(box);
      });
      if (canEdit) {
        var addDay = el('button', '', '＋ 이 날 행사 추가', 'ch-btn primary ch-ev-dayadd');
        addDay.type = 'button'; addDay.id = 'chEvDayAdd';
        addDay.onclick = function () {
          closeDaySheet();
          var dv = {}; dv[div] = 1;
          form(null, { start: k, end: k, divs: dv, checklist: [] }, false);
        };
        bx.appendChild(addDay);
      }
    }
    /* 아래 등록된 행사 카드로 부드럽게 이동 + 잠깐 강조. 검색어 때문에 안 보이면 검색을 풀어서 찾는다 */
    function goToCard(id) {
      var card = document.getElementById('ev-card-' + id);
      if (!card && (search.value.trim() || tagSelCount())) { search.value = ''; tagSel = {}; drawLegend(); render(); card = document.getElementById('ev-card-' + id); }
      if (!card) return;
      if (!evOpen[id]) { evOpen[id] = true; applyEvOpen(card, true); }   /* 이동한 카드는 펼쳐서 상세를 보여 준다 */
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
      var box = el('div', 'background:var(--d-tint,#f8fbff);border:1px solid var(--d-edge,#bfdbfe);border-radius:12px;padding:8px;margin-bottom:12px;', undefined, 'ch-ev-calwrap');
      var hd = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;');
      var pv = el('button', '', '◀', 'ch-btn sm'), nx = el('button', '', '▶', 'ch-btn sm'); pv.type = nx.type = 'button';
      pv.setAttribute('aria-label', '이전 달'); nx.setAttribute('aria-label', '다음 달');
      pv.onclick = function () { moveCal(-1); };
      nx.onclick = function () { moveCal(1); };
      hd.appendChild(pv); hd.appendChild(el('b', 'font-size:15px;', cm.getFullYear() + '년 ' + (cm.getMonth() + 1) + '월')); hd.appendChild(nx);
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
        plus.onclick = function () { var dv = {}; dv[div] = 1; form(null, { start: selDay, end: selDay, divs: dv, checklist: [] }, false); };
        box.appendChild(plus);
      }
      box.appendChild(el('div', 'font-size:11px;color:#94a3b8;margin-top:5px;', canEdit ? '칸 탭: 날짜 선택 · ＋ 버튼: 일정 추가 · 막대 탭: 상세 · 밀기: 달 이동' : '칸 탭: 날짜 선택 · 막대 탭: 상세 · 밀기: 달 이동'));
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
      C.loadPaths([P, 'church_evatt', 'church_event_tags'], function (vals, fromCache) {
        if (!C.alive(list)) return;
        rawData = vals[0] || {}; data = expandEvents(rawData); evatt = vals[1] || {};
        evSetTags(vals[2] || null); drawLegend();
        render();
      }, function (e) {
        if (!C.alive(list)) return;
        if (C.cacheGet(P) === undefined) C.retryBox(list, e, function () { list.textContent = '불러오는 중...'; load(); });
      }, ['church_evatt', 'church_event_tags']);
    }

    async function editEvent(id, e) {
      if (!e._repeat) { form(id, e, false); return; }
      var how = await C.choice('반복 일정이에요. 어떻게 수정할까요?\n' + nice(e._occ) + ' · ' + (e.title || ''), [
        { label: '이 일정만 수정', value: 'one' },
        { label: '전체 반복 수정', value: 'all' }
      ]);
      if (how === 'one') form(id, e, false, 'one');
      else if (how === 'all') form(e._base, rawData[e._base] || e, false, 'all');
    }
    async function deleteEvent(id, e) {
      var both = evKind(e) === 'common' || (e.divs && e.divs.kinder && e.divs.elem);
      try {
        if (!e._repeat) {
          if (await C.confirm('이 행사를 삭제할까요? (' + (both ? '유치부·초등부 양쪽에서 삭제됩니다' : '') + ')')) {
            await req(P + '/' + id, 'DELETE');
            await req('church_evatt/' + id, 'DELETE');
            load();
          }
          return;
        }
        var how = await C.choice('반복 일정이에요. 어떻게 삭제할까요?\n' + nice(e._occ) + ' · ' + (e.title || ''), [
          { label: '이 일정만 삭제', value: 'one' },
          { label: '전체 반복 삭제', value: 'all', danger: true }
        ]);
        if (how === 'one') {
          await req(P + '/' + e._base + '/exdates/' + e._occ, 'PUT', true);
          await req(P + '/' + e._base + '/overrides/' + e._occ, 'DELETE').catch(function () {});
          await req('church_evatt/' + id, 'DELETE').catch(function () {});
          load();
        } else if (how === 'all') {
          await req(P + '/' + e._base, 'DELETE');
          var attKeys = Object.keys(evatt).filter(function (k) { return k === e._base || k.indexOf(e._base + '@') === 0; });
          await Promise.all(attKeys.map(function (k) { return req('church_evatt/' + k, 'DELETE').catch(function () {}); }));
          load();
        }
      } catch (er) { C.alert('삭제 실패: ' + er.message); }
    }

    /* 1226-23: 카드 펼침 상태 기억(다시 그려도 유지) · 접힘/펼침 적용 */
    var evOpen = {};
    function applyEvOpen(cardEl, open, sumEl) {
      if (!cardEl) return;
      cardEl.classList.toggle('open', !!open);
      cardEl.classList.toggle('collapsed', !open);
      var det = cardEl.querySelector('.ch-ev-detail'); if (det) det.hidden = !open;
      var ch = cardEl.querySelector('.ch-ev-chev'); if (ch) ch.textContent = open ? '▴' : '▾';
      var su = sumEl || cardEl.querySelector('.ch-ev-sum'); if (su) su.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    function toggleEvCard(cardEl, id, sumEl) {
      var open = !evOpen[id];
      if (open) evOpen[id] = true; else delete evOpen[id];
      applyEvOpen(cardEl, open, sumEl);
    }

    /* 1226-27: 접힌 카드 요약 — TOGETHER(동행부)와 같은 패턴.
       체크리스트 항목이 있을 때만 ✅ 제목·완료수 + ☐/☑ 항목 글자만 깔끔하게 보여 준다.
       입력칸·진행 막대·✎·✕ 버튼은 없다(항목이 없으면 영역 자체를 그리지 않는다).
       펼치면(.ch-ev-card.open) CSS 로 숨고, 상세의 체크리스트(chkBox)만 보인다. */
    function chkSummary(e) {
      var chk = evChkList(e);
      if (!chk.length) return null;
      var done = chk.filter(function (x) { return x.d; }).length;
      var box = el('span', '', undefined, 'ch-ev-chk-sum');
      box.appendChild(el('span', '', '✅ 준비 체크리스트 ' + done + '/' + chk.length, 'ch-ev-chk-sum-head'));
      chk.forEach(function (x) {
        box.appendChild(el('span', '', (x.d ? '☑' : '☐') + ' ' + x.t, 'ch-ev-chk-sum-item' + (x.d ? ' done' : '')));
      });
      return box;
    }

    /* 1226-23/1226-27: 카드 상세(펼쳤을 때) 안 체크리스트 — ✅ 제목·완료수 + 진행 막대 + 체크박스 목록 + 항목 추가(＋)·삭제(✕)·인라인 수정.
       · 체크박스 클릭 = 완료 토글 · 항목 글자 클릭 = 인라인 수정 입력칸(Enter/blur/✓ 저장 · Esc 취소) · ✕ = 삭제.
       권한이 없으면 읽기 전용(체크박스 잠김 · 추가/삭제/수정 불가)이고, 항목도 없고 권한도 없으면 박스를 그리지 않는다.
       다른 탭과 연동하지 않는다 — 오직 이 행사(checklist)만 다룬다. */
    function chkBox(id, e, canChk) {
      var box = el('div', '', undefined, 'ch-ev-chk');
      /* 체크리스트 영역 안의 입력·버튼·체크박스는 카드 접힘/펼침으로 번지지 않게 이벤트 전파를 막는다 */
      ['click', 'pointerdown', 'mousedown', 'touchstart', 'keydown', 'keypress', 'keyup'].forEach(function (evn) {
        box.addEventListener(evn, function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); });
      });
      function curList() { return evChkList(e); }
      function saveFail(er) { C.alert('저장 실패: ' + er.message); render(); }
      function commit(arr, focusAdd) {
        evSaveChk(id, e, arr).then(function () {
          render();
          if (focusAdd) {
            var cEl = document.getElementById('ev-card-' + id);
            var fi = cEl ? cEl.querySelector('.ch-ev-chk-addinp') : null;
            if (fi) { try { fi.focus(); } catch (er) {} }
          }
        }, saveFail);
      }
      function editRow(i) {
        if (!canChk) return;
        var row = box.querySelector('.ch-ev-chk-row[data-idx="' + i + '"]');
        if (!row || row.querySelector('.ch-ev-chk-inp')) return;   /* 이미 수정 중이면 그대로 둔다 */
        var cur = curList(); if (!cur[i]) return;
        row.textContent = '';
        row.classList.add('editing');
        var inp = el('input', '', undefined, 'ch-ev-chk-inp'); inp.type = 'text';
        inp.value = cur[i].t; inp.setAttribute('aria-label', '체크 항목 수정');
        var okB = el('button', '', '✓', 'ch-ev-chk-edit'); okB.type = 'button'; okB.title = '저장'; okB.setAttribute('aria-label', '체크 항목 저장');
        var noB = el('button', '', '✕', 'ch-ev-chk-del'); noB.type = 'button'; noB.title = '취소'; noB.setAttribute('aria-label', '체크 항목 수정 취소');
        var done = false;
        function commitEdit() {
          if (done) return; done = true;
          var v = String(inp.value || '').replace(/\s+/g, ' ').trim();
          var arr = curList();
          if (!arr[i] || !v || v === arr[i].t) { render(); return; }
          arr[i].t = v;
          commit(arr);
        }
        inp.onkeydown = function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); commitEdit(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); done = true; render(); }
        };
        inp.onblur = function () { commitEdit(); };
        okB.onclick = function (ev) { ev.stopPropagation(); commitEdit(); };
        noB.onclick = function (ev) { ev.stopPropagation(); done = true; render(); };
        row.appendChild(inp); row.appendChild(okB); row.appendChild(noB);
        try { inp.focus(); } catch (er) {}
      }

      function paint() {
        var arr = curList();
        var done = arr.filter(function (x) { return x.d; }).length;
        box.textContent = '';
        var head = el('div', '', undefined, 'ch-ev-chk-head');
        head.appendChild(el('span', '', '✅ 준비 체크리스트'));
        if (arr.length) head.appendChild(el('span', '', done + '/' + arr.length, 'ch-ev-chk-count'));
        box.appendChild(head);
        if (arr.length) {
          var bar = el('div', '', undefined, 'ch-ev-chk-bar');
          bar.appendChild(el('div', '', undefined, 'ch-ev-chk-fill')).style.width = Math.round(done / arr.length * 100) + '%';
          box.appendChild(bar);
        }
        arr.forEach(function (x, i) {
          var row = el('div', '', undefined, 'ch-ev-chk-row' + (x.d ? ' done' : ''));
          row.setAttribute('data-idx', i);
          var lab = el('span', '', undefined, 'ch-ev-chk-lab');
          var cb = el('input', '', undefined, 'ch-ev-chk-box'); cb.type = 'checkbox'; cb.checked = !!x.d; cb.disabled = !canChk;
          cb.setAttribute('data-idx', i); cb.setAttribute('aria-label', '체크: ' + x.t);
          cb.onchange = function (ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            if (!canChk) return;
            var cur = curList(); if (!cur[i]) return;
            cur[i].d = !!cb.checked;
            commit(cur);
          };
          lab.appendChild(cb);
          var tx = el('span', '', x.t, 'ch-ev-chk-text');
          if (canChk) {
            /* 1226-27: 항목 글자를 누르면 바로 인라인 수정 입력칸이 열린다(체크박스 클릭 = 완료 토글) */
            tx.classList.add('editable'); tx.title = '눌러서 수정';
            tx.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); if (ev && ev.preventDefault) ev.preventDefault(); editRow(i); };
          }
          lab.appendChild(tx);
          row.appendChild(lab);
          if (canChk) {
            var eb = el('button', '', '✎', 'ch-ev-chk-edit'); eb.type = 'button'; eb.title = '항목 수정'; eb.setAttribute('aria-label', '체크 항목 수정');
            eb.onclick = function (ev) { ev.stopPropagation(); editRow(i); };
            var db = el('button', '', '✕', 'ch-ev-chk-del'); db.type = 'button'; db.title = '항목 삭제'; db.setAttribute('aria-label', '체크 항목 삭제');
            db.onclick = function (ev) {
              ev.stopPropagation();
              var cur = curList(); cur.splice(i, 1);
              commit(cur);
            };
            row.appendChild(eb); row.appendChild(db);
            /* 길게 누르면(약 0.5초) 그 항목을 인라인으로 수정 — 짧은 탭은 체크 토글로 남는다 */
            var lpTimer = null, lpFired = false;
            row.addEventListener('pointerdown', function (ev) {
              if (ev && ev.pointerType === 'mouse' && ev.button !== 0) return;
              lpFired = false;
              lpTimer = setTimeout(function () { lpTimer = null; lpFired = true; editRow(i); }, 520);
            });
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (evn) {
              row.addEventListener(evn, function () { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } });
            });
            row.addEventListener('click', function (ev) {
              if (lpFired) { lpFired = false; if (ev.preventDefault) ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); }
            }, true);
          }
          box.appendChild(row);
        });
        if (!arr.length && !canChk) return;
        if (canChk) {
          var add = el('div', '', undefined, 'ch-ev-chk-add');
          var ai = el('input', '', undefined, 'ch-ev-chk-addinp'); ai.type = 'text';
          ai.placeholder = '준비 항목 추가 (Enter)'; ai.setAttribute('aria-label', '체크 항목 추가');
          function addNow() {
            var texts = String(ai.value || '').split(',').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
            if (!texts.length) return;
            var cur = curList();
            texts.forEach(function (t) { cur.push({ t: t, d: false }); });
            ai.value = '';
            commit(cur, true);
          }
          ai.onkeydown = function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); addNow(); } };
          var ab = el('button', '', '＋', 'ch-ev-chk-addbtn'); ab.type = 'button'; ab.title = '항목 추가'; ab.setAttribute('aria-label', '체크 항목 추가');
          ab.onclick = function (ev) { ev.stopPropagation(); addNow(); };
          add.appendChild(ai); add.appendChild(ab); box.appendChild(add);
        }
      }
      paint();
      return box;
    }

    /* 1226-26: 일정 카드 공유 — 분류/태그 · 날짜(반복은 그 회차 날짜) · D-day · 제목 · 장소/담당/메모 · 준비 체크리스트 + 딥링크.
       딥링크: ?tab=events&div=…&date=<회차 날짜>&id=<카드 id> → 열면 행사관리 · 그 달·날짜 선택 · 그 카드 자동 펼침 */
    function eventShareInfo(id, e) {
      var kc = evColor(e);
      var ld = (e.divs && e.divs[div]) ? div : (e.divs && e.divs.kinder ? 'kinder' : 'elem');
      var occDate = e._occ || e.start || '';
      var url = C.shareUrl ? C.shareUrl('events', { div: ld, date: occDate, id: id }) : '';
      var lines = [];
      lines.push('📅 [' + kc.label + '] ' + (e.title || '(제목 없음)'));
      var dd = evDdayInfo(e, fmt(new Date()));
      var dline = '🗓 ';
      if (e.start) dline += nice(e.start) + (e.end && e.end !== e.start ? ' ~ ' + nice(e.end) + ' (' + (Math.round((parse(e.end) - parse(e.start)) / 86400000) + 1) + '일간)' : '');
      if (dd && dd.text) dline += (e.start ? ' · ' : '') + dd.text;
      lines.push(dline);
      var freq = evRepeatFreq(e);
      if (freq) lines.push(repeatText(e));
      if (e.place) lines.push('📍 장소: ' + e.place);
      if (e.owner) lines.push('👤 담당: ' + e.owner);
      if (e.note) lines.push('📝 ' + String(e.note).trim());
      var chk = evChkList(e);
      if (chk.length) {
        var doneN = chk.filter(function (x) { return x.d; }).length;
        lines.push('✅ 준비 체크리스트 (' + doneN + '/' + chk.length + ')');
        chk.forEach(function (x) { lines.push((x.d ? '[x] ' : '[ ] ') + x.t); });
      }
      lines.push('', '🔗 앱에서 보기', url);
      return {
        url: url,
        text: lines.join('\n'),
        title: '광양교회 교회학교 일정 · ' + (e.title || ''),
        previewTitle: kc.label + ' · ' + (e.title || '(제목 없음)'),
        previewDesc: [e.start ? nice(e.start) + (e.end && e.end !== e.start ? ' ~ ' + nice(e.end) : '') : '', dd && dd.text ? dd.text : ''].filter(Boolean).join(' · ')
      };
    }
    function openEventShare(id, e) {
      var info = eventShareInfo(id, e);
      C.lastShareInfo = info;
      if (C.openShareText) C.openShareText(info);
      return info;
    }
    C._eventShareInfo = eventShareInfo;

    function card(id, e, past) {
      var kind = evKind(e), K = evColor(e);
      var today = fmt(new Date());
      var open = !!evOpen[id];
      /* 1226-23: TOGETHER(동행부) 일정카드 스타일 — 흰 카드 · 왼쪽 4px 색 띠(분류 태그 색) · 기본 접힘.
         색은 인라인(background·border-left-color)으로 두어 부서 스코프·격자 nth-child 규칙보다 우선한다. */
      var css = 'background:' + (past ? '#f8fafc' : '#ffffff') + ';border-color:#e2e8f0;border-left-color:' + (past ? '#94a3b8' : K.line) + ';';
      var item = el('div', css, undefined, 'ch-item ch-ev-item ch-ev-card ev-' + kind + (past ? ' is-past' : '') + ' ' + (open ? 'open' : 'collapsed'));
      item.id = 'ev-card-' + id; item.dataset.eventId = id;

      /* 요약(카드 머리) — 여기를 누르면 접힘/펼침. 안의 체크리스트 박스는 버블링을 막아 따로 동작한다 */
      var sum = el('div', '', undefined, 'ch-ev-sum');
      sum.setAttribute('role', 'button'); sum.setAttribute('tabindex', '0');
      sum.setAttribute('aria-expanded', open ? 'true' : 'false');
      sum.onclick = function () { toggleEvCard(item, id, sum); };
      sum.onkeydown = function (ev) {
        if (ev.target !== sum) return;
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggleEvCard(item, id, sum); }
      };
      var sm = el('span', '', undefined, 'ch-ev-sum-main');
      /* 1226-24: 접힘 화살표를 오른쪽 세로 컬럼에서 상단 메타 줄 오른쪽 끝으로 옮겼다.
         (오른쪽 컬럼이 없어져 체크리스트 박스가 카드 가로를 꽉 채운다) */
      var topRow = el('span', '', undefined, 'ch-ev-sum-top');
      /* 1줄 메타: ● 분류 배지 + (반복) + D-day + 📅 날짜 */
      var top = el('span', '', undefined, 'ch-ev-sum-meta');
      var badge = el('span', '', '● ' + K.label, 'ch-ev-card-badge');
      badge.style.background = K.chip; badge.style.color = K.chipInk;
      top.appendChild(badge);
      var freq = evRepeatFreq(e);
      if (freq) top.appendChild(el('span', '', '🔁 ' + EV_REPEAT_LABEL[freq], 'ch-ev-rep'));
      var dd = evDdayInfo(e, today);
      if (dd) top.appendChild(el('span', '', dd.text, 'ch-ev-dday ' + dd.cls));
      if (e.start) top.appendChild(el('span', '', '📅 ' + nice(e.start) + (e.end && e.end !== e.start ? ' ~ ' + nice(e.end) + ' (' + (Math.round((parse(e.end) - parse(e.start)) / 86400000) + 1) + '일간)' : ''), 'ch-ev-card-date'));
      topRow.appendChild(top);
      var chev = el('span', '', open ? '▴' : '▾', 'ch-ev-chev');
      chev.setAttribute('aria-hidden', 'true');
      topRow.appendChild(chev);
      sm.appendChild(topRow);
      sm.appendChild(el('span', '', e.title || '(제목 없음)', 'ch-ev-title'));
      /* 1226-27: 접힌 카드에는 깔끔한 요약 체크리스트만(항목이 있을 때만). 입력칸·진행 막대·✎·✕ 없음 */
      var sumChk = chkSummary(e);
      if (sumChk) sm.appendChild(sumChk);
      sum.appendChild(sm);
      item.appendChild(sum);

      /* 펼쳤을 때만 보이는 상세: 반복 설명 · 장소 · 담당 · 내용/메모 · 참가자 체크 · 수정/복사/삭제 */
      var det = el('div', '', undefined, 'ch-ev-detail'); det.hidden = !open;
      if (freq) det.appendChild(el('div', '', repeatText(e), 'ch-ev-detail-line ch-ev-rep-line'));
      if (e.place) det.appendChild(el('div', '', '📍 ' + e.place, 'ch-ev-detail-line'));
      if (e.owner) { var ow = el('div', '', undefined, 'ch-ev-detail-line'); ow.appendChild(document.createTextNode('👤 ')); ow.appendChild(C.nameEl(e.owner)); det.appendChild(ow); }
      if (e.note) det.appendChild(el('div', '', e.note, 'ch-ev-note'));
      /* 1226-27: 체크리스트 작성·추가·수정·삭제는 카드를 펼쳤을 때(상세 안)만 — TOGETHER(동행부)와 같은 패턴 */
      if (canEdit || evChkList(e).length) det.appendChild(chkBox(id, e, canEdit));
      var pc = Object.keys(evatt[id] || {}).length;
      var pb = el('button', '', '👥 참가자 체크' + (pc ? ' (' + pc + '명)' : ''), 'ch-btn sm'); pb.type = 'button';
      pb.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); partic(id, e); };
      /* 1226-26: 🔗 공유 — 수정 권한이 없는 열람자에게도 표시 (DB 쓰기 없음) */
      var shb = el('button', '', '🔗 공유', 'ch-btn sm ch-ev-share'); shb.type = 'button';
      shb.setAttribute('aria-label', '일정 공유');
      shb.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); openEventShare(id, e); };
      if (canEdit) {
        var act = el('div', '', undefined, 'ch-ev-acts');
        var eb = el('button', '', '수정', 'ch-btn sm'); eb.type = 'button';
        eb.onclick = function () { editEvent(id, e); };
        var cp = el('button', '', '복사', 'ch-btn sm'); cp.type = 'button'; cp.onclick = function () { form(null, e, true); };
        var db = el('button', '', '삭제', 'ch-btn sm danger'); db.type = 'button';
        db.onclick = function () { deleteEvent(id, e); };
        act.appendChild(pb); act.appendChild(shb); act.appendChild(eb); act.appendChild(cp); act.appendChild(db);
        det.appendChild(act);
      } else {
        var act0 = el('div', '', undefined, 'ch-ev-acts');
        act0.appendChild(pb); act0.appendChild(shb);
        det.appendChild(act0);
      }
      item.appendChild(det);
      return item;
    }

    function render() {
      if (!C.alive(list)) return;
      list.textContent = '';
      var q = search.value.trim().toLowerCase(), today = fmt(new Date());
      var ids = Object.keys(data).filter(function (id) {
        var e = data[id]; if (!e || !e.divs || !e.divs[div]) return false;
        if (tagSelCount() && !tagSel[evKind(e)]) return false;
        return !q || [e.title, e.place, e.owner, e.note].join(' ').toLowerCase().indexOf(q) >= 0;
      });
      drawCal(ids);
      var up = ids.filter(function (id) { return !endOf(data[id]) || endOf(data[id]) >= today; });
      var past = ids.filter(function (id) { return endOf(data[id]) && endOf(data[id]) < today; });
      up.sort(function (a, b) { return (data[a].start || '9999') < (data[b].start || '9999') ? -1 : 1; });
      past.sort(function (a, b) { return (data[a].start || '') < (data[b].start || '') ? 1 : -1; });
      if (!ids.length) { list.appendChild(el('div', 'grid-column:1/-1;', (q || tagSelCount()) ? '조건에 맞는 행사가 없습니다.' : '등록된 행사가 없습니다.', 'ch-empty')); return; }
      up.forEach(function (id) { list.appendChild(card(id, data[id], false)); });
      if (past.length) {
        list.appendChild(el('div', 'grid-column:1/-1;margin:14px 0 4px;font-weight:700;color:#475569;border-top:3px dashed #94a3b8;padding-top:10px;', '🗂 지난 행사 (' + past.length + ')'));
        past.forEach(function (id) { list.appendChild(card(id, data[id], true)); });
      }
      /* 홈 '다가오는 일정'에서 넘어온 행사: 카드로 스크롤 + 잠깐 강조 */
      if (pendingFocus && (data[pendingFocus] || Object.keys(data).some(function (k) { return data[k] && data[k]._base === pendingFocus; }))) {
        var pf = data[pendingFocus] ? pendingFocus
          : Object.keys(data).filter(function (k) { return data[k] && data[k]._base === pendingFocus; }).sort()[0];
        pendingFocus = '';
        try { sessionStorage.removeItem('church_ev_focus'); } catch (e) {}
        if (evDlId) { try { sessionStorage.setItem('church_ev_dl_done', evDlId); } catch (e) {} evDlId = ''; }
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
          hd.appendChild(el('b', 'flex:1;font-size:17px;', '👥 ' + (e.title || '행사') + (e._repeat && e.start ? ' · ' + nice(e.start) : '') + ' 참가자 ' + n + ' / ' + total + '명'));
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

    function tagUsage(tagId) {
      var n = 0;
      Object.keys(rawData || {}).forEach(function (id) {
        var e = rawData[id]; if (!e) return;
        if (evKind(e) === tagId) { n++; return; }
        if (e.overrides) Object.keys(e.overrides).forEach(function (k) {
          var ov = e.overrides[k];
          if (ov && ov.tagId === tagId) n++;
        });
      });
      return n;
    }
    function tagSettings() {
      if (!canEdit) { C.alert('태그 설정은 행사관리 수정 권한이 있는 교사만 할 수 있어요.'); return; }
      var ov = el('div', '', undefined, 'ch-ev-formov');
      var box = el('div', '', undefined, 'ch-ev-formbx ch-form');
      function closeSet() {
        if (window.MH) { try { window.MH.close(ov); } catch (e) {} }
        if (ov.parentNode) ov.parentNode.removeChild(ov);
      }
      ov.onclick = function (ev) { if (ev.target === ov) closeSet(); };
      var fhd = el('div', '', undefined, 'ch-ev-form-hd');
      fhd.appendChild(el('div', '', '🏷️ 분류태그 설정'));
      var fxb = el('button', '', '✕ 닫기', 'ch-btn sm'); fxb.type = 'button'; fxb.onclick = closeSet; fhd.appendChild(fxb);
      box.appendChild(fhd);
      box.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin-bottom:10px;', '태그 이름·색상·보이는 곳을 정하면 모든 사용자에게 함께 적용돼요. 일정 색은 태그로만 정해져요.'));
      var rowsBox = el('div'), rows = [];
      function scopeOf(d) { return d.kinder && d.elem ? 'common' : d.kinder ? 'kinder' : 'elem'; }
      function addTagRow(t) {
        var r = el('div', '', undefined, 'ch-ev-tagset-row');
        var ci = el('input', '', undefined, 'ch-ev-tagset-color'); ci.type = 'color'; ci.value = t.color; ci.title = '태그 색상';
        var ni = el('input', 'flex:1;min-width:0;', undefined, 'ch-input'); ni.value = t.label; ni.placeholder = '태그 이름'; ni.maxLength = 20;
        var si = el('select', '', undefined, 'ch-input ch-ev-tagset-scope');
        [['kinder', '유치부만'], ['elem', '초등부만'], ['common', '공통(양쪽)']].forEach(function (x) {
          var o = el('option', '', x[1]); o.value = x[0]; si.appendChild(o);
        });
        si.value = scopeOf(t.divs);
        var del = el('button', '', '삭제', 'ch-btn sm danger'); del.type = 'button';
        var o2 = { id: t.id, ci: ci, ni: ni, si: si, r: r };
        del.onclick = function () {
          if (rows.length <= 1) { C.alert('태그는 최소 1개가 있어야 해요.'); return; }
          var used = tagUsage(o2.id);
          if (used) { C.alert('이 태그를 쓰는 일정이 ' + used + '건 있어 삭제할 수 없어요. 먼저 그 일정들의 태그를 바꿔 주세요.'); return; }
          rowsBox.removeChild(r); rows.splice(rows.indexOf(o2), 1);
        };
        r.appendChild(ci); r.appendChild(ni); r.appendChild(si); r.appendChild(del);
        rowsBox.appendChild(r); rows.push(o2);
        return o2;
      }
      evTagsList().forEach(addTagRow);
      box.appendChild(rowsBox);
      var add = el('button', '', '+ 태그 추가', 'ch-btn sm'); add.type = 'button';
      add.onclick = function () {
        var nid = 'tag' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        addTagRow({ id: nid, label: '', color: '#7c3aed', divs: { kinder: 1, elem: 1 } }).ni.focus();
      };
      box.appendChild(add);
      var act = el('div', 'margin-top:12px;', undefined, 'ch-actions');
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
      var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button'; cn.onclick = closeSet;
      sv.onclick = function () {
        var out = {}, seen = {}, bad = '';
        rows.forEach(function (o2, i) {
          var label = o2.ni.value.trim();
          if (!label) bad = '태그 이름을 입력해 주세요.';
          else if (seen[label]) bad = '같은 이름의 태그가 있어요: ' + label;
          seen[label] = 1;
          out[o2.id] = {
            label: label, color: o2.ci.value, order: i,
            divs: o2.si.value === 'common' ? { kinder: 1, elem: 1 } : (function () { var d = {}; d[o2.si.value] = 1; return d; })()
          };
        });
        if (bad) { C.alert(bad); return; }
        if (!rows.length) { C.alert('태그는 최소 1개가 있어야 해요.'); return; }
        sv.disabled = true;
        req('church_event_tags', 'PUT', out).then(function () {
          evSetTags(out); drawLegend(); closeSet(); render();
        }).catch(function (e) { sv.disabled = false; C.alert('저장 실패: ' + e.message); });
      };
      act.appendChild(sv); act.appendChild(cn); box.appendChild(act);
      ov.appendChild(box);
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, closeSet);
    }

    function form(id, rec, isCopy, mode) {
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
      fhd.appendChild(el('div', '', isCopy ? '📄 행사 복사 (날짜 등을 고쳐서 저장하세요)' : mode === 'one' ? '이 일정만 수정' : mode === 'all' ? '전체 반복 수정' : id ? '행사 수정' : '행사 추가'));
      var fxb = el('button', '', '✕ 닫기', 'ch-btn sm'); fxb.type = 'button'; fxb.id = 'chEvFormClose'; fxb.setAttribute('aria-label', '닫기');
      fxb.onclick = closeForm; fhd.appendChild(fxb);
      box.appendChild(fhd);
      var f = {};
      function addIn(k, label, ty) {
        box.appendChild(el('label', '', label, 'ch-flabel'));
        var i = ty === 'ta' ? el('textarea', '', undefined, 'ch-input' + (k === 'note' ? ' ch-ev-note-ta' : '')) : el('input', '', undefined, 'ch-input');
        if (ty === 'ta') i.rows = k === 'note' ? 5 : 3; else i.type = ty || 'text';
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
      /* 분류 태그: 누르면 분류(보이는 곳)와 색이 함께 정해진다. 색만 따로 고를 수 없다. */
      box.appendChild(el('label', '', '분류 태그 (누르면 색도 함께 정해져요)', 'ch-flabel'));
      var selTag = evKind(rec);
      if (!evTagById(selTag)) {
        var pref = evTagsList().filter(function (t) { return t.divs[div]; })[0] || evTagsList()[0];
        selTag = pref.id;
      }
      var tagRow = el('div', '', undefined, 'ch-ev-tags');
      function paintTags() {
        tagRow.textContent = '';
        evTagsList().forEach(function (t) {
          var k = t.id, kc = evTagColorObj(t);
          var label = (k === 'kinder' ? '🐣 ' : k === 'elem' ? '🎒 ' : '') + t.label;
          var b = el('button', 'background:' + kc.chip + ';border-color:' + kc.line + ';color:' + kc.chipInk + ';', label, 'ch-ev-tag' + (selTag === k ? ' on' : ''));
          b.type = 'button'; b.dataset.tag = k; b.setAttribute('aria-pressed', selTag === k ? 'true' : 'false');
          b.onclick = function () { selTag = k; paintTags(); };
          tagRow.appendChild(b);
        });
      }
      paintTags(); box.appendChild(tagRow);
      /* 반복 설정: 이 일정만 수정할 때는 반복 자체를 바꾸지 않는다 */
      var repFreq = null, repUntil = null, repCount = null;
      if (mode === 'one') {
        box.appendChild(el('div', 'font-size:12.5px;color:#5b21b6;background:#ede9fe;border-radius:8px;padding:8px 10px;margin:2px 0 10px;', '🔁 이 날짜 일정만 수정해요. 다른 반복 일정은 그대로예요.'));
      } else {
        box.appendChild(el('label', '', '🔁 반복', 'ch-flabel'));
        var repRow = el('div', '', undefined, 'ch-ev-repeat');
        repFreq = el('select', '', undefined, 'ch-input'); repFreq.id = 'chEvRepeatFreq';
        [['', '반복 없음'], ['daily', '매일'], ['weekly', '매주'], ['monthly', '매월'], ['yearly', '매년']].forEach(function (x) {
          var o = el('option', '', x[1]); o.value = x[0]; repFreq.appendChild(o);
        });
        repFreq.value = isCopy || id ? evRepeatFreq(rec) : '';
        repUntil = el('input', '', undefined, 'ch-input'); repUntil.type = 'date'; repUntil.id = 'chEvRepeatUntil';
        repUntil.value = (isCopy || id) && rec.repeatUntil ? rec.repeatUntil : '';
        repUntil.title = '반복 종료일 (마지막 회차 날짜)';
        repCount = el('input', '', undefined, 'ch-input'); repCount.type = 'number'; repCount.min = '1'; repCount.max = '1000';
        repCount.id = 'chEvRepeatCount'; repCount.placeholder = '횟수';
        repCount.value = (isCopy || id) && rec.repeatCount ? rec.repeatCount : '';
        repCount.title = '반복 횟수 (첫 일정 포함)';
        repRow.appendChild(repFreq); repRow.appendChild(repUntil); repRow.appendChild(repCount);
        box.appendChild(repRow);
        var repHint = el('div', 'font-size:12px;color:#64748b;margin:2px 0 10px;', '');
        box.appendChild(repHint);
        function paintRepeat() {
          var on = !!repFreq.value;
          repUntil.disabled = !on; repCount.disabled = !on;
          repHint.textContent = on
            ? EV_REPEAT_LABEL[repFreq.value] + ' 반복해요. 종료일(마지막 회차 날짜)이나 횟수 중 먼저 닿는 쪽에서 끝나요. 비워 두면 시작일부터 1년으로 잡아요.'
            : '반복하려면 매일·매주·매월·매년 중 하나를 고르세요.';
        }
        repFreq.onchange = function () {
          if (repFreq.value && !repUntil.value && !repCount.value) {
            repUntil.value = occStartAt(selStart || todayS, 'yearly', 1);
          }
          paintRepeat();
        };
        paintRepeat();
      }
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
        var selTagObj = evTagById(selTag) || evTagsList()[0];
        var out = { title: f.title.value.trim(), tagId: selTagObj.id, color: EV_TAG_COLOR[selTagObj.id] || selTagObj.color, start: selStart, end: (selEnd && selEnd !== selStart) ? selEnd : '', place: f.place.value.trim(), owner: f.owner.value.trim(), note: f.note.value.trim(), updatedBy: user.name, updatedAt: Date.now() };
        if (!out.title) { C.alert('행사명을 입력하세요.'); return; }
        if (!out.start) { C.alert('달력에서 날짜를 선택하세요.'); return; }
        out.divs = evTagDivs(selTagObj.divs);
        out.checklist = rows.filter(function (o) { return o.i.value.trim(); }).map(function (o) { return { t: o.i.value.trim(), d: o.d }; });
        sv.disabled = true;
        function saveFail(e) { sv.disabled = false; C.alert('저장 실패: ' + e.message); }
        if (mode === 'one') {
          /* 이 회차만: 원본은 그대로 두고 overrides[회차 날짜]에 바꾼 내용만 저장 */
          req(P + '/' + rec._base + '/overrides/' + rec._occ, 'PUT', out)
            .then(function () { closeForm(); load(); }).catch(saveFail);
          return;
        }
        var freq = repFreq ? repFreq.value : '';
        if (freq) {
          var until = repUntil.value || '', cnt = parseInt(repCount.value, 10) || 0;
          if (!until && !cnt) until = occStartAt(out.start, 'yearly', 1);
          if (until && until < out.start) { sv.disabled = false; C.alert('반복 종료일은 시작일보다 빠를 수 없어요.'); return; }
          if (cnt && (cnt < 1 || cnt > 1000)) { sv.disabled = false; C.alert('반복 횟수는 1~1000회로 넣어 주세요.'); return; }
          out.repeatFreq = freq;
          if (until) out.repeatUntil = until;
          if (cnt) out.repeatCount = cnt;
          if (Object.keys(expandEvents({ x: out })).length > 1000) {
            sv.disabled = false; C.alert('반복 회차가 너무 많아요(1000회 초과). 종료일이나 횟수를 줄여 주세요.'); return;
          }
          /* 전체 수정이어도 일부 삭제·일부 수정 기록은 그대로 지킨다 */
          if (id && !isCopy && rec.exdates) out.exdates = rec.exdates;
          if (id && !isCopy && rec.overrides) out.overrides = rec.overrides;
        }
        var nid = id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
        req(P + '/' + nid, 'PUT', out).then(function () { closeForm(); load(); }).catch(saveFail);
      };
      act.appendChild(sv); act.appendChild(cn); box.appendChild(act);
      ov.appendChild(box);
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, closeForm);   /* 뒤로가기 → 이 팝업만 닫힘 */
    }

    search.oninput = render;
    load();
    C.watch(list, ['church_events', 'church_evatt', 'church_event_tags'], load, function () { return !!formBox.firstChild; });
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
    var expanded = expandEvents(events || {});
    var ids = Object.keys(expanded).filter(function (id) {
      var e = expanded[id]; if (!e || !e.start) return false;
      var en = endOf(e);
      if (!(e.start <= until && en >= t)) return false;
      if (d) return !!(e.divs && e.divs[d]);
      return true;
    });
    ids.sort(function (a, b) {
      var A = expanded[a], B = expanded[b];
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
      var expanded = expandEvents(events);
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
      var near = expanded[ids[0]], nb = upBadge(near, today);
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
        var e = expanded[id], kd = evKind(e), kc = evColor(e), en = endOf(e), sb = upBadge(e, today);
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
    var cachedTags = C.cacheGet('church_event_tags');
    if (cachedTags !== undefined) evSetTags(cachedTags || null);
    if (cached !== undefined) { events = cached || {}; draw(); }
    C.loadPaths(['church_events', 'church_event_tags'], function (vals) {
      if (!C.alive(host)) return;
      events = vals[0] || {}; evSetTags(vals[1] || null); draw();
    }, function () {
      if (C.cacheGet('church_events') !== undefined) return;
      if (!C.alive(host)) return;
      host.textContent = '';
      var card = el('div', '', undefined, 'ch-upcard');
      card.id = 'chUpcomingEvents';
      var sum = el('div', '', undefined, 'ch-up-sum ch-up-static');
      sum.appendChild(el('span', '', '📅 다가오는 일정 (2주) · 불러오지 못함', 'ch-up-title'));
      card.appendChild(sum); host.appendChild(card);
    }, ['church_events', 'church_event_tags']);
  };
})();
