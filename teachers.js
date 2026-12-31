/* 교사모임 - 교사 현황(church_teachers) · 주일/수요(교사모임) 출석(church_teacher_att) · 불참 사유(church_teacher_absn)
   · 교사모임 미진행(휴) 날(church_teacher_off) — 미진행 날은 출석·출석률 집계에서 통째로 빠진다
   · 교제록(church_teacher_fellowship) — 유치부/초등부 교제 기록(기본 접힘 카드) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var NAMES = { kinder: '유치부', elem: '초등부' };
  var TP = 'church_teachers', AP = 'church_teacher_att', RP = 'church_teacher_absn', OP = 'church_teacher_off', FP = 'church_teacher_fellowship';
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return fmt(d); }
  function sundayOf(s) { var d = parse(s), dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow + 6); return fmt(d); }
  function nice(s) { var d = parse(s); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DOW[d.getDay()] + ')'; }
  function short(s) { var d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  /* 1226-13: 교사 출석 3세션 — 수요교제(wed) · 주일교제(sun_pm, 주일 오후 교사모임) · 주일학교(sun, 주일 오전 교회학교)
     기존 기록 키('YYYY-MM-DD')는 수요교제·주일학교가 그대로 쓰고, 주일교제만 같은 주일 날짜에 '_pm'을 붙여 분리한다 */
  var SLOT_NAMES = { wed: '수요교제', sun_pm: '주일교제', sun: '주일학교' };
  var SLOT_TITLE = { wed: '수요교제 출석', sun_pm: '주일교제 (오후 교사모임) 출석', sun: '주일학교 (오전) 출석' };
  var SLOT_BANNER = { wed: '수요교제', sun_pm: '주일교제 (오후 교사모임)', sun: '주일학교 (오전)' };
  function slotDate(k) { return String(k || '').replace(/_pm$/, ''); }
  function slotType(k) {
    k = String(k || '');
    var pm = /_pm$/.test(k), d = slotDate(k);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
    var w = parse(d).getDay();
    if (pm) return w === 0 ? 'sun_pm' : '';
    return w === 0 ? 'sun' : w === 3 ? 'wed' : '';
  }
  function slotName(k) { return SLOT_NAMES[slotType(k)] || ''; }
  function slotDow(k) { return parse(slotDate(k)).getDay(); }
  function attKey(day2, wk2) { return day2 === 'wed' ? addDays(wk2, -4) : day2 === 'sun_pm' ? wk2 + '_pm' : wk2; }
  function req(path, method, body) {
    return fetch(C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); })
      .then(function (v) { if (method !== 'GET' && C.saveToast) C.saveToast(true); return v; },
            function (e) { if (method !== 'GET' && C.saveToast) C.saveToast(false); throw e; });
  }
  function bars(items, max, color, onclick, h) {
    var wrap = el('div', 'display:flex;align-items:flex-end;gap:4px;height:' + (h || 110) + 'px;padding:6px 0;overflow-x:auto;');
    items.forEach(function (it) {
      var col = el('div', 'flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;cursor:' + (onclick ? 'pointer' : 'default') + ';');
      col.appendChild(el('div', 'font-size:11px;font-weight:700;color:#334155;', String(it.tx != null ? it.tx : it.v)));
      col.appendChild(el('div', 'width:70%;border-radius:4px 4px 0 0;background:' + (it.cur ? 'var(--d-bar-now,#1d4ed8)' : color) + ';height:' + (max ? Math.max(2, it.v / max * 100 * ((h || 110) - 36) / 100) : 2) + 'px;'));
      col.appendChild(el('div', 'font-size:9px;color:#64748b;margin-top:2px;white-space:nowrap;', it.l));
      if (onclick) col.onclick = function () { onclick(it); };
      wrap.appendChild(col);
    });
    return wrap;
  }
  function section(title, right) {
    var b = el('div', 'background:var(--d-tint,#f8fbff);border:1px solid var(--d-edge,#bfdbfe);border-left:4px solid var(--d-line,#3b82f6);border-radius:10px;padding:10px 8px;margin-bottom:10px;');
    var h = el('div', 'display:flex;align-items:center;gap:6px;margin-bottom:6px;');
    h.appendChild(el('div', 'font-weight:700;color:var(--d-ink,#1e3a8a);flex:1;min-width:0;', title));
    if (right) h.appendChild(right);
    b.appendChild(h); return b;
  }
  function dl(name, rows) {
    var t = '\ufeff' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csvBtn(label, fn) { var b = el('button', '', label, 'ch-btn sm'); b.type = 'button'; b.onclick = fn; return b; }
  function telLinks(p) {
    var wrap = el('span'), num = String(p || '').replace(/[^0-9+]/g, '');
    wrap.appendChild(document.createTextNode(p + ' '));
    if (num) {
      var a = el('a', 'margin-right:6px;white-space:nowrap;', '📞 전화'); a.href = 'tel:' + num;
      var m = el('a', 'white-space:nowrap;', '💬 문자'); m.href = 'sms:' + num;
      wrap.appendChild(a); wrap.appendChild(m);
    }
    return wrap;
  }

  /* ======================= 1226-26/1226-27/1226-28: 기능 모아보기(주일 담당자표) =======================
     주일학교 기능담당자 박스의 📋 팝업(C.openDutyPopup)이 이 렌더 함수를 쓴다.
     내 기능: 로그인한 사용자의 이름이 배정된 담당 기능만 날짜순 카드로.
     전체 기능: 등록된 주일 담당을 표로 한 번에 — 날짜 · 부서 · 공과 이름 · 강사(공과 담당) · 담당 항목 · 찬양 제목.
     읽기 전용 · DB 쓰기 없음. */
  var DUTY_ROLE_COLS = ['찬율', '찬양', '반주', '손유희', '암송', '분반활동', '사진담당'];
  /* 1226-28: 이름 매칭을 넓힌다 — 괄호(반·직책) 무시 · '선생님' 접미사 무시 · 쉼표/가운뎃점/빗금/&/공백으로
     여러 명을 적은 경우 각각과 비교 · 전각 쉼표(，)·가나다순 나열(、)·'및' 포함 */
  function dutyNameMatch(stored, mine) {
    if (!stored || !mine) return false;
    function clean(s) {
      return String(s == null ? '' : s)
        .replace(/\([^)]*\)|（[^）]*）|\[[^\]]*\]/g, '')
        .replace(/\s+/g, '').replace(/(선생님|선생|교사|목사|집사|전도사|권사|형제|자매)$/, '');
    }
    var m = clean(mine);
    if (!m) return false;
    var s = String(stored);
    if (clean(s) === m) return true;
    return s.split(/[,，、/·&+＋]|및/).some(function (x) {
      if (clean(x) === m) return true;
      return x.trim().split(/\s+/).some(function (y) { return clean(y) === m; });
    });
  }
  function dutyDayLabel(sk) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sk)) return sk;
    var d = parse(sk);
    return sk + '(' + DOW[d.getDay()] + ')';
  }
  function dutyLessonDefault(sk, d) {
    try { return (typeof C.lessonFor === 'function') ? (C.lessonFor(sk, d) || {}) : {}; } catch (e) { return {}; }
  }
  /* 1226-30: 역할 이름 정리 — 공과·담당자표의 머리글이 「찬율 담당」이어도 실제 저장 역할은 「찬율」이고,
     혹시 「찬율 담당」·「공과담당」처럼 ' 담당' 접미사가 붙어 저장돼 있어도 같은 역할 칸으로 읽는다.
     '사진담당'·'분반활동'은 기본 역할 이름 그대로 둔다. */
  function dutyRoleNorm(role) {
    var r = String(role == null ? '' : role).replace(/\s+/g, '');
    if (!r) return '';
    if (/^사진/.test(r)) return '사진담당';
    if (/^분반/.test(r)) return '분반활동';
    if (/^(찬송|찬송가)/.test(r)) return '찬율';
    r = r.replace(/담당자?$/, '');
    if (!r) return '';
    if (/^사진/.test(r)) return '사진담당';
    if (/^분반/.test(r)) return '분반활동';
    return r;
  }
  function dutyRows(weekData, currData) {
    var rows = [];
    /* 1226-29: 주일 키는 언제나 월요일이 기준이다. 혹시 일요일 날짜로 저장돼 있으면 그 주 월요일로 되돌린다 */
    function normMk(k) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return '';
      try { if (parse(k).getDay() === 0) return addDays(k, -6); } catch (e) { return ''; }
      return k;
    }
    /* 1226-29: 담당자 저장 모양을 모두 읽는다 — 배열 · RTDB 숫자키 객체({"0":{role,name}}) ·
       한 줄 객체({role,name}) · 역할→이름 맵({공과:"위하영"}) · 문자열 배열 */
    function dutyStaff(st) {
      var out = {};
      function add(role, name) {
        role = dutyRoleNorm(role); name = String(name == null ? '' : name).trim();
        if (!role || !name) return;
        if (out[role]) { if (out[role].split(/\s*,\s*/).indexOf(name) < 0) out[role] += ', ' + name; }
        else out[role] = name;
      }
      if (!st) return out;
      if (Array.isArray(st)) {
        st.forEach(function (s) {
          if (!s) return;
          if (typeof s === 'object') add(s.role, s.name);
          else if (typeof s === 'string' && s.trim()) add('공과', s);
        });
        return out;
      }
      if (typeof st === 'object') {
        if (st.role != null || st.name != null) { add(st.role, st.name); return out; }
        Object.keys(st).forEach(function (k) {
          var v = st[k];
          if (v && typeof v === 'object') add(v.role != null ? v.role : (isNaN(Number(k)) ? k : ''), v.name);
          else if (typeof v === 'string' && v.trim() && isNaN(Number(k))) add(k, v);
        });
      }
      return out;
    }
    ['elem', 'kinder'].forEach(function (d) {
      var wd = weekData[d] || {};
      /* 1226-29: 주간 데이터(church_week_*)와 공과·담당자표(church_curriculum)를 합쳐서 만든다 —
         공과 이름만 저장된 주일(또는 담당자표에만 있는 주일)도 빠짐없이 행으로 보여 준다.
         같은 주는 월요일 키 하나로 합친다 */
      var map = {};
      /* 1226-29: 같은 주(월요일 키)가 주간 데이터와 공과표 양쪽에 있거나 월요일·일요일 키로 중복 저장됐으면
         담당자(역할→이름)를 합치고, 비어 있는 제목·찬양은 다른 쪽 것으로 채운다 */
      function putMk(mk, w) {
        w = (w && typeof w === 'object') ? w : {};
        var st = dutyStaff(w.staff);
        var cur = map[mk];
        if (!cur) { map[mk] = { w: w, staff: st }; return; }
        Object.keys(st).forEach(function (k) { if (!cur.staff[k]) cur.staff[k] = st[k]; });
        ['topic', 'hymn', 'song'].forEach(function (f) {
          if ((cur.w[f] == null || cur.w[f] === '') && w[f] != null && w[f] !== '') cur.w[f] = w[f];
        });
      }
      Object.keys(wd).forEach(function (k) {
        var w = wd[k]; if (!w || typeof w !== 'object') return;
        var mk = normMk(k); if (!mk) return;
        putMk(mk, w);
      });
      Object.keys(currData || {}).forEach(function (sk) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(sk)) return;
        var cr0 = (currData && currData[sk]) || {};
        if (typeof cr0 !== 'object' || cr0[d] == null || !String(cr0[d]).trim()) return;
        var mk = normMk(sk); if (!mk) return;
        if (!map[mk]) map[mk] = { w: {}, staff: {} };   /* 주간 데이터 없이 공과표에만 있는 주일 */
      });
      Object.keys(map).forEach(function (mk) {
        var w = map[mk].w || {};
        var sunKey = addDays(mk, 6);
        var ls = dutyLessonDefault(sunKey, d), cr = (currData && currData[sunKey]) || {};
        var wTopic = (w.topic != null && String(w.topic).trim()) ? String(w.topic).trim() : '';
        var cTopic = (cr[d] != null && String(cr[d]).trim()) ? String(cr[d]).trim() : '';
        var saved = wTopic || cTopic || String((d === 'kinder' ? ls.kinder : ls.elem) || '').trim();
        var no = cr.no || ls.no || '';
        var topic = saved ? (C.withLessonNo ? C.withLessonNo(saved, no) : saved) : '';
        var staff = map[mk].staff;
        var hymn = String(w.hymn || (d === 'elem' ? (ls.hymn || '') : '')).trim();
        var song = String(w.song || (d === 'elem' ? (ls.song || '') : '')).trim();
        /* 1226-30: 주간 노드에 sunday·updatedAt 만 생기고 내용은 비어 있는 주(예: 2025·2026 빈 줄)는
           공과표 기본값만으로 채우지 않고 「실제로 입력된 주」로 표시한다. 이 값이 없는 행은 표에서 뺀다.
           주암송(verse·verseText)은 공과표 저장 때 기본 말씀이 함께 기록될 수 있어 입력 판단에서 뺀다 */
        var hasData = Object.keys(staff).length > 0 || !!(wTopic || cTopic || String(w.hymn || '').trim() || String(w.song || '').trim());
        rows.push({ d: d, mk: mk, sun: sunKey, topic: topic, staff: staff, hymn: hymn, song: song, songTitle: [hymn, song].filter(Boolean).join(' / '), hasData: hasData });
      });
    });
    rows.sort(function (a, b) { return a.sun < b.sun ? -1 : a.sun > b.sun ? 1 : (a.d === b.d ? 0 : (a.d === 'kinder' ? -1 : 1)); });
    return rows;
  }
  function dutyRoleCols(rows) {
    var cols = DUTY_ROLE_COLS.slice();
    rows.forEach(function (r) { Object.keys(r.staff).forEach(function (role) { if (role !== '공과' && role !== '강사' && cols.indexOf(role) < 0) cols.push(role); }); });
    return cols;
  }
  function goSunday(d, sunKey) {
    try {
      sessionStorage.setItem('church_deeplink_applied', JSON.stringify({ tab: 'sunday', div: d, date: sunKey, push: '', sub: '', id: '' }));
      sessionStorage.setItem('church_div', d);
      sessionStorage.setItem('church_hub_tab', 'sunday');
      /* 주소 해시도 주일로 바꿔야 새로고침 뒤 nav.js 가 옛 해시(#teacher)로 되돌리지 않는다 (그 주일 딥링크는 applied 로 적용) */
      if (window.history && history.replaceState) history.replaceState({ ch: 1, tab: 'sunday', depth: 1 }, '', location.pathname + '#sunday');
    } catch (e) {}
    if (typeof window.goHubTab === 'function') window.goHubTab('sunday');
  }
  function dutyMineItems(rows, mine) {
    var items = [];
    rows.forEach(function (r) {
      Object.keys(r.staff).forEach(function (role) {
        if (dutyNameMatch(r.staff[role], mine)) items.push({ r: r, role: role, name: r.staff[role] });
      });
    });
    return items;
  }
  /* 기능 모아보기 본문 렌더 — st = { mode, dept, q, mineOnly, paint } · onPick(부서, 주일날짜) */
  function dutyRenderBody(host, rows, mine, st, onPick) {
    var todayS = fmt(new Date());
    if (st.mode === 'mine') {
      st.paint = null;
      /* 1226-30: 내 기능도 지금 고른 부서(유치부/초등부)만 */
      var items = dutyMineItems(rows, mine).filter(function (x) { return !st.dept || x.r.d === st.dept; });
      if (!items.length) {
        host.appendChild(el('div', 'padding:18px 8px;text-align:center;color:#94a3b8;font-size:13.5px;line-height:1.6;white-space:pre-line;',
          (mine ? '「' + mine + '」 이름으로 등록된 담당 기능이 아직 없습니다.' : '로그인 정보에 이름이 없어 내 기능을 찾을 수 없습니다.') + '\n주일 담당자표에 이름이 등록되면 여기에 날짜순으로 모입니다.'));
        return;
      }
      function dutyCard(x, isPast) {
        var b = el('button', '', undefined, 'ch-duty-card dept-' + (x.r.d === 'elem' ? 'elem' : 'kinder') + (isPast ? ' past' : ''));
        b.type = 'button';
        b.setAttribute('data-sun', x.r.sun); b.setAttribute('data-dept', x.r.d); b.setAttribute('data-role', x.role);
        var top = el('span', '', undefined, 'ch-duty-top');
        top.appendChild(el('span', '', dutyDayLabel(x.r.sun), 'ch-duty-date'));
        top.appendChild(el('span', '', NAMES[x.r.d], 'ch-dep-badge ' + x.r.d));
        if (!isPast) { var gap = Math.round((parse(x.r.sun) - parse(todayS)) / 86400000); top.appendChild(el('span', '', gap === 0 ? '오늘' : (gap === 1 ? '내일' : 'D-' + gap), 'ch-duty-dday')); }
        b.appendChild(top);
        b.appendChild(el('span', '', x.role, 'ch-duty-role'));
        var sub = [];
        if (x.r.topic) sub.push((x.role === '공과' ? '' : '이 주 공과: ') + x.r.topic);
        if (x.r.songTitle) sub.push('찬양: ' + x.r.songTitle);
        if (sub.length) b.appendChild(el('span', '', sub.join(' · '), 'ch-duty-sub'));
        b.onclick = function () { onPick(x.r.d, x.r.sun); };
        return b;
      }
      var up = items.filter(function (x) { return x.r.sun >= todayS; });
      var past = items.filter(function (x) { return x.r.sun < todayS; });
      if (up.length) {
        host.appendChild(el('div', '', '📅 앞으로 등록된 내 기능 (' + up.length + ')', 'ch-duty-head'));
        var ul = el('div', '', undefined, 'ch-duty-list'); up.forEach(function (x) { ul.appendChild(dutyCard(x, false)); });
        host.appendChild(ul);
      } else host.appendChild(el('div', 'padding:10px 4px;color:#94a3b8;font-size:13px;', '앞으로 등록된 내 기능이 없습니다.'));
      if (past.length) {
        host.appendChild(el('div', '', '🗂 지난 내 기능 (' + past.length + ')', 'ch-duty-head past'));
        var pl = el('div', '', undefined, 'ch-duty-list');
        past.slice().sort(function (a, b) { return a.r.sun < b.r.sun ? 1 : a.r.sun > b.r.sun ? -1 : 0; }).forEach(function (x) { pl.appendChild(dutyCard(x, true)); });
        host.appendChild(pl);
      }
      return;
    }
    /* ---- 전체 기능 모아보기: 표 ---- */
    var box = el('div'); host.appendChild(box);
    function paint() {
      box.textContent = '';
      var q = String(st.q || '').trim().toLowerCase();
      /* 1226-30: 내용이 실제로 입력된 주(hasData)만 · 고른 부서 하나만 */
      var list = rows.filter(function (r) {
        if (r.hasData === false) return false;
        if (st.dept && r.d !== st.dept) return false;
        if (st.mineOnly && !Object.keys(r.staff).some(function (role) { return dutyNameMatch(r.staff[role], mine); })) return false;
        if (q) {
          var hay = [r.topic, r.songTitle, NAMES[r.d], dutyDayLabel(r.sun)].concat(Object.keys(r.staff).map(function (k) { return r.staff[k]; })).join(' ').toLowerCase();
          if (hay.indexOf(q) < 0) return false;
        }
        return true;
      });
      if (!list.length) {
        var emptyMsg = (q || st.mineOnly) ? '조건에 맞는 담당 기능이 없습니다.' : (st.dept ? NAMES[st.dept] + '에 등록된 주일 담당 기능이 없습니다.' : '등록된 주일 담당 기능이 없습니다.');
        box.appendChild(el('div', 'padding:18px 8px;text-align:center;color:#94a3b8;font-size:13.5px;', emptyMsg)); return;
      }
      /* 1226-30: 이번 주 주일부터(다가오는 주일·오늘) 오름차순으로 먼저, 지난 주일은 그 아래 최신순으로.
         지금 시각이 2026-12-31 이면 이번 주 주일은 2027-01-03 이라 2027-01-03 행이 맨 위에 온다 */
      var curSun = sundayOf(fmt(new Date()));
      list.sort(function (a, b) {
        var af = a.sun >= curSun, bf = b.sun >= curSun;
        if (af !== bf) return af ? -1 : 1;
        if (af) return a.sun < b.sun ? -1 : a.sun > b.sun ? 1 : 0;
        return a.sun > b.sun ? -1 : a.sun < b.sun ? 1 : 0;
      });
      var cols = dutyRoleCols(list);
      var showDept = !st.dept;   /* 1226-30: 부서를 하나만 고르면 「부서」 열은 숨겨 가로 공간을 아낀다 */
      box.appendChild(el('div', 'font-size:12px;color:#64748b;margin-bottom:5px;', '📋 등록된 주일 담당 ' + list.length + '건 · 이번 주부터 먼저 · 표를 옆으로 밀면 모든 열이 보입니다'));
      var wrapT = el('div', '', undefined, 'table-scroll ch-duty-tblwrap');
      var tbl = el('table', '', undefined, 'ch-duty-tbl');
      var thead = el('thead'), hr = el('tr');
      ['날짜'].concat(showDept ? ['부서'] : [], ['공과 이름', '강사'], cols, ['찬양 제목']).forEach(function (h) { hr.appendChild(el('th', '', h)); });
      thead.appendChild(hr); tbl.appendChild(thead);
      var tb = el('tbody');
      list.forEach(function (r) {
        var isMine = Object.keys(r.staff).some(function (role) { return dutyNameMatch(r.staff[role], mine); });
        var tr = el('tr', '', undefined, isMine ? 'mine' : '');
        tr.setAttribute('data-sun', r.sun); tr.setAttribute('data-dept', r.d);
        tr.appendChild(el('td', '', dutyDayLabel(r.sun), 'date'));
        if (showDept) tr.appendChild(el('td', '', NAMES[r.d], 'dept'));
        tr.appendChild(el('td', '', r.topic || '—', 'topic'));
        var leadRole = r.staff['공과'] ? '공과' : (r.staff['강사'] ? '강사' : '');
        tr.appendChild(el('td', '', leadRole ? r.staff[leadRole] : '', 'who'));
        cols.forEach(function (c) { tr.appendChild(el('td', '', r.staff[c] || '', 'who')); });
        tr.appendChild(el('td', '', r.songTitle || '', 'song'));
        tb.appendChild(tr);
      });
      tbl.appendChild(tb); wrapT.appendChild(tbl); box.appendChild(wrapT);
    }
    st.paint = paint;
    paint();
  }

  /* 1226-27/1226-28: 주일학교 기능담당자 박스 우측 상단 📋 아이콘 → 그 자리에서 여는 기능 모아보기 팝업.
     내 기능 / 전체 기능 · 필터 · 내 기능만 보기 를 .ch-modal-ov 모달로 띄운다
     (FAB 숨김 · 서브탭 스와이프 가드 · 뒤로가기(MH)가 .ch-modal-ov 를 자동 인식). 읽기 전용 · DB 쓰기 0.
     항목을 누르면 그 주일 날짜로 이동하며 팝업은 닫힌다.
     1226-28: 부서 필터는 유치부/초등부만(기본 = 지금 보고 있는 부서) · 열 때마다 서버에서 새로 읽는다(방금 기입한 담당자표 반영). */
  C.openDutyPopup = function (u, initDept) {
    var prev = document.querySelector('.ch-duty-ov'); if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    var ov = el('div', '', undefined, 'ch-modal-ov ch-duty-ov');
    var bx = el('div', '', undefined, 'ch-duty-pop ch-wrap');
    ov.appendChild(bx);
    var keyH = function (ev) { if (ev && (ev.key === 'Escape' || ev.keyCode === 27)) closeNow(); };
    function closeNow() {
      document.removeEventListener('keydown', keyH);
      if (window.MH) { try { window.MH.close(ov); } catch (e) {} }
      if (ov.parentNode) ov.parentNode.removeChild(ov);
    }
    ov.onclick = function (ev) { if (ev.target === ov) closeNow(); };
    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, closeNow);
    document.addEventListener('keydown', keyH);

    var hd = el('div', '', undefined, 'ch-duty-pop-hd');
    hd.appendChild(el('strong', '', '📋 기능 모아보기', 'ch-duty-pop-t'));
    var xb = el('button', '', '✕', 'ch-btn sm ch-duty-pop-x'); xb.type = 'button';
    xb.title = '닫기'; xb.setAttribute('aria-label', '기능 모아보기 닫기');
    xb.onclick = function () { closeNow(); };
    hd.appendChild(xb);
    bx.appendChild(hd);
    var body = el('div', '', '불러오는 중...', 'ch-duty-pop-body');
    bx.appendChild(body);

    /* 1226-30: 부서는 하나만 고른다(유치부·초등부 합치기 없음). 기본은 로그인한 사용자의 소속 부서
       (u.dept → C.divOf) → 지금 보고 있는 화면 부서(initDept) → sessionStorage church_div → elem 순 */
    function dutyDefaultDept() {
      var d = (C.divOf && C.divOf(u)) || '';
      if (!d && (initDept === 'kinder' || initDept === 'elem')) d = initDept;
      if (!d) { try { var sd = sessionStorage.getItem('church_div'); if (sd === 'kinder' || sd === 'elem') d = sd; } catch (e) {} }
      return d || 'elem';
    }
    var st = { mode: 'mine', dept: dutyDefaultDept(), q: '', mineOnly: false, paint: null };
    var mine = (u && u.name) ? String(u.name) : '';
    var popWeek = { elem: {}, kinder: {} }, popCurr = {};

    function paint() {
      body.textContent = '';
      var top = el('div', '', undefined, 'ch-tchr-dutymode');
      [['mine', '👤 내 기능 모아보기'], ['all', '📋 전체 기능 모아보기']].forEach(function (it) {
        var b = el('button', '', it[1], 'ch-btn' + (st.mode === it[0] ? ' primary' : '')); b.type = 'button';
        b.setAttribute('aria-pressed', st.mode === it[0] ? 'true' : 'false');
        b.onclick = function () { st.mode = it[0]; paint(); };
        top.appendChild(b);
      });
      body.appendChild(top);
      /* 1226-30: 부서 선택 줄은 내 기능·전체 기능 모두에 늘 보이고, 항상 둘 중 하나만 선택된다 */
      var db = el('div', '', undefined, 'ch-duty-dept');
      [['kinder', '🐥 유치부'], ['elem', '🎒 초등부']].forEach(function (it) {
        var b = el('button', '', it[1], 'ch-btn' + (st.dept === it[0] ? ' primary' : '')); b.type = 'button';
        b.setAttribute('aria-pressed', st.dept === it[0] ? 'true' : 'false');
        b.title = it[1] + ' 보기';
        b.onclick = function () { if (st.dept === it[0]) return; st.dept = it[0]; paint(); };
        db.appendChild(b);
      });
      body.appendChild(db);
      if (st.mode === 'all') {
        var df = el('div', '', undefined, 'ch-duty-filters');
        var drow = el('div', '', undefined, 'ch-duty-frow');
        var qi = el('input', '', undefined, 'ch-input ch-duty-q'); qi.type = 'search';
        qi.placeholder = '🔍 이름·공과·찬양 검색'; qi.value = st.q; qi.setAttribute('aria-label', '담당 기능 검색');
        qi.oninput = function () { st.q = qi.value; if (st.paint) st.paint(); };
        drow.appendChild(qi);
        var mb = el('button', '', st.mineOnly ? '✓ 내 기능만 보기' : '👤 내 기능만 보기', 'ch-btn sm ch-duty-minebtn' + (st.mineOnly ? ' primary' : '')); mb.type = 'button';
        mb.setAttribute('aria-pressed', st.mineOnly ? 'true' : 'false');
        mb.onclick = function () { st.mineOnly = !st.mineOnly; paint(); };
        drow.appendChild(mb);
        df.appendChild(drow); body.appendChild(df);
      }
      var host = el('div'); body.appendChild(host);
      dutyRenderBody(host, dutyRows(popWeek, popCurr), mine, st, function (d, sun) { closeNow(); goSunday(d, sun); });
    }

    var POP_PATHS = ['church_week_elem', 'church_week_kinder', 'church_curriculum'];
    var popSig = '';
    function applyPop(vals) {
      var sig = JSON.stringify(vals);
      if (sig === popSig) return;
      popSig = sig;
      popWeek = { elem: vals[0] || {}, kinder: vals[1] || {} }; popCurr = vals[2] || {};
      paint();
    }
    /* 받아 둔 값이 있으면 곧바로 먼저 그리고(0.1초), 서버에서 강제로 새로 읽어 바뀐 게 있으면 다시 그린다.
       1226-28: 2.5초 캐시 단축(FETCHED_AT)에 걸려 방금 저장한 담당자표가 안 보이는 일이 없게 force 로 읽는다 */
    var cachedPop = POP_PATHS.map(function (p) { return C.cacheGet(p); });
    if (cachedPop.every(function (v) { return v !== undefined; })) applyPop(cachedPop);
    Promise.all(POP_PATHS.map(function (p) {
      return C.fetchPath(p, true).then(function (x) { if (!x.same) C.cacheSet(p, x.v); return x.v; });
    })).then(function (vals) {
      if (!C.alive(ov)) return;
      applyPop(vals);
    }).catch(function () {
      if (!C.alive(ov) || popSig) return;
      body.textContent = '';
      body.appendChild(el('div', 'padding:16px 8px;text-align:center;color:#b91c1c;font-size:13px;', '기능 모아보기를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'));
    });
  };

  C.teachersView = function (body, user, initDiv) {
    /* 1226-25: 교사모임 수정 권한(featEdit 'teacher')이 있으면 이 메뉴 안에서는 부관리자와 같은 권한 —
       교사 명단 추가·수정·삭제(삭제는 본인 비밀번호 확인 유지), 모든 교사 출석 체크·수정, 남이 쓴 교제록 수정·삭제.
       수정 권한이 없는 회원(보기 전용 등)은 읽기 전용. */
    var canEdit = C.featEdit(user, 'teacher');
    if (C.featView && !C.featView(user, 'teacher')) {
      body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 이 메뉴는 접근 권한이 없습니다. 관리자에게 요청하세요.'));
      return;
    }
    var teachers = C.normTeachers(null), att = {}, absn = {}, off = {}, classes = {}, fellow = {};
    /* off = { 'YYYY-MM-DD': true | '사유' } — 교사모임이 없는 날. 출석현황·개인 달력·출석률에서 그 날을 뺀다
       1226-13: 주일교제(오후 교사모임)는 출석과 같은 키('YYYY-MM-DD_pm')로 따로 표시한다 */
    /* 교사 출석체크는 부서와 상관없이 항상 '전체'로 시작한다 (학생·주일·행사 화면만 가입 부서를 따른다) */
    /* 처음 들어올 때의 탭: 수요일(교사모임)이 아직 지나지 않았으면(월·화·수) 수요일, 지났으면(목~일) 주일.
       수요 교사모임 날짜는 그 주일의 4일 전 수요일이라 dateKey()와 같은 기준으로 센다 */
    function defaultDay(t) {
      var s = t || fmt(new Date());
      return s <= addDays(sundayOf(s), -4) ? 'wed' : 'sun';
    }
    var tab = 'fellow', day = defaultDay(), fDept = (initDiv === 'kinder' || initDiv === 'elem') ? initDiv : '', wk = sundayOf(fmt(new Date()));
    /* 부서·화면을 오가도 보던 세부탭(출석체크/출석현황/교사 현황)을 그대로 연다 */
    var TCH_TAB_KEY = 'church_tchr_tab_v2';
    try { var st0 = sessionStorage.getItem(TCH_TAB_KEY); if (st0 === 'att' || st0 === 'stat' || st0 === 'roster' || st0 === 'fellow') tab = st0; } catch (e) {}
    /* 교제록: 부서 서브탭(kinder/elem)과 검색어를 기억한다 */
    var FELL_DIV_KEY = 'church_tchr_fell_div';
    var fDiv = 'kinder', fMeet = '', fellowOpen = {}, fq = { kinder: '', elem: '' };
    /* 1226-26: 기능 모아보기(내 기능 / 전체 기능) — 주일 담당자표(church_week_*, church_curriculum) 기반
       1226-27: 탭과 주일학교 팝업이 같은 렌더 함수(dutyRenderBody)를 쓰도록 상태를 dutySt 하나로 묶었다
       1226-28: 교사모임 탭의 모아보기 탭은 제거 — 기능 모아보기는 주일학교 기능담당자 박스의 📋 팝업(C.openDutyPopup)만 쓴다 */
    var dutySt = { mode: 'mine', dept: '', q: '', mineOnly: false, paint: null };
    var weekData = { elem: {}, kinder: {} }, currData = {};
    try { var fd0 = sessionStorage.getItem(FELL_DIV_KEY); if (fd0 === 'kinder' || fd0 === 'elem') fDiv = fd0; } catch (e) {}
    /* 1225-210: 첫 진입에도 기본 서브탭·부서를 기록해 히스토리 state.sub 가 되돌릴 값을 갖게 한다 */
    try { if (!sessionStorage.getItem(TCH_TAB_KEY)) sessionStorage.setItem(TCH_TAB_KEY, tab); if (!sessionStorage.getItem(FELL_DIV_KEY)) sessionStorage.setItem(FELL_DIV_KEY, fDiv); } catch (e) {}
    /* 1226-26: 교제록 공유 딥링크(?tab=teachers&div=…&sub=fellow&id=…) — 교제록 탭 · 해당 부서 · 카드 펼침 + 스크롤.
       한 번 적용하면 church_tf_dl_done 에 기록해, 같은 화면에 머무는 동안 탭을 오가도 다시 스크롤하지 않는다. */
    var dlT = C.deeplinkApplied ? C.deeplinkApplied('teacher') : null;
    var fellowFocusId = '';
    if (dlT && dlT.sub === 'fellow' && dlT.id) {
      var dlDone = ''; try { dlDone = sessionStorage.getItem('church_tf_dl_done') || ''; } catch (e) {}
      if (dlDone !== String(dlT.id)) fellowFocusId = String(dlT.id);
    }
    if (fellowFocusId) {
      tab = 'fellow'; fMeet = '';
      if (dlT.div === 'kinder' || dlT.div === 'elem') fDiv = dlT.div;
      fellowOpen[fellowFocusId] = true;
      try { sessionStorage.setItem(TCH_TAB_KEY, 'fellow'); sessionStorage.setItem(FELL_DIV_KEY, fDiv); } catch (e) {}
    }
    /* 1225-210: 교사모임 안 서브탭·교제록 부서 전환도 뒤로가기 역순에 쌓는다 */
    function pushHist() { try { if (window.NAV && window.NAV.pushSub) window.NAV.pushSub('teacher'); } catch (e) {} }
    /* 내 반 먼저 보기: 교사의 담당 반 부서가 하나면 그 부서로 시작 (한 번만) */
    var myFirstDone = false;
    /* 출석현황 보기: '' 전체 · 'wed' 수요교제 · 'sun_pm' 주일교제(오후) · 'sun' 주일학교(오전) */
    var mf = '';
    /* 그래프 보기: 같은 4가지(전체/수요교제/주일교제/주일학교) / 지표: 'n' 인원(명) · 'r' 출석률(%) */
    var gv = '', gmet = 'n';
    /* 출석현황 사유 목록·개인 달력에서 날짜를 누르면 그 날 출석체크로 넘어온다
       jump = { k: 기록키(예: 2026-12-27_pm), s: 날짜, id: 교사id } 안내 줄 · hitTid = 그 교사 카드를 잠깐 노랗게 강조 */
    var jump = null, hitTid = '';
    function clearJump() { jump = null; hitTid = ''; }
    /* 1226-26/1226-29: 교사모임 출석체크 날짜 잠금 — 공통 C.dateLockState 를 쓴다.
       · 아직 오지 않은 날(날짜 > 오늘): 잠김 — 그 날 00:00 이 지나면 자동으로 열린다.
       · 오늘(당일)만 잠금 없이 바로 체크(1226-29: 7일 → 0일 = 당일만 열림).
       · 하루 지난 날(어제~): 🔒 잠김 — 그 날짜의 🔒 잠금 풀기 버튼을 누르면 열린다(화면을 나가면 다시 잠김 — 메모리에만 기억). */
    var ATT_FREE_DAYS = 0;
    var attUnlocked = {};
    function attLockState(key) {
      var sd2 = slotDate(key);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sd2)) return '';
      return C.dateLockState(key, fmt(new Date()), attUnlocked, ATT_FREE_DAYS);
    }
    var nowD = new Date(), cMode = 'q', cYear = nowD.getFullYear(), cQ = Math.floor(nowD.getMonth() / 3) + 1;

    /* 1224-170: 상단 바에 이미 화면 제목이 있어 카드 안 중복 제목은 두지 않는다 */
    var tabs = el('div', '', undefined, 'ch-tchr-tabs');
    var filt = el('div');
    var main = el('div', '', '불러오는 중...');
    body.appendChild(tabs); body.appendChild(filt); body.appendChild(main);

    function fail() { load(); }   /* 실패 표시는 queuedReq 의 저장 실패 토스트가 맡는다 */
    /* 세션별 출석 키(att·absn·off 공통): 수요교제 = 그 주일 4일 전 수요일 'YYYY-MM-DD' ·
       주일학교 = 주일 'YYYY-MM-DD'(오전 교회학교) · 주일교제 = 주일 'YYYY-MM-DD_pm'(오후 교사모임) */
    function dateKey() { return attKey(day, wk); }
    /* 수정 권한이 없는 일반 교사(보기 전용): 담당 반이 있으면 모든 교사를 보되 체크는 못 하고,
       담당 반이 없으면 소속 부서 교사만 본다(본인 인적사항 수정은 허용). 소속 부서를 모르면 본인 카드만.
       1226-25: 수정 권한(featEdit 'teacher')이 있으면 담당 반 유무·부서와 관계없이 모든 교사를 본다 */
    function myDeptOf() {
      if (!user || !C.cls) return '';
      return C.cls.deptOf(user.tid && teachers[user.tid] ? teachers[user.tid].dept : '') || C.cls.deptOf(user.dept);
    }
    function refreshEditGate() { canEdit = C.featEdit(user, 'teacher'); }
    function myTids() {
      if (!user || !C.cls || C.cls.roleOf(user) !== 'teacher') return null;
      if (canEdit) return null;   /* 1226-25: 수정 권한이 있으면 모든 교사(다른 반·다른 부서 포함) */
      var mine = C.cls.myCids(classes, teachers, user);
      if (!mine.length) {
        var dept = myDeptOf(), out2 = {};
        Object.keys(teachers).forEach(function (k) {
          var t = teachers[k]; if (!t || !t.name) return;
          if (k === user.tid || (dept && C.cls.deptOf(t.dept) === dept)) out2[k] = 1;
        });
        return out2;
      }
      return null;   /* 담당 반 교사: 보기는 전체 교사 */
    }
    /* 1226-25: 교사모임 수정 권한(featEdit 'teacher')이 있으면 모든 교사 출석 체크·수정 가능 */
    function attPermTid(tid) {
      return !!canEdit;
    }
    /* 담당 반 표시값: 실제 담당 반(church_classes)이 있으면 그 반 이름으로 보여준다.
       교사 cids 와 반의 teacherTids 어느 쪽으로 묶여 있어도 담당으로 인정한다(classes.js teachersOf 와 같은 기준).
       반마다 정교사/부교사/보조교사를 골랐으면 '5세반(정)'처럼 반 이름 뒤 괄호로 붙인다
       (저장값이 없으면 옛 grade 글자의 (정)/(부)/보조 표기를 초기값으로 이어받는다).
       직책(주임·교무 등)은 담당 반 뒤에 병기하고, 담당 반 연결이 없을 때만 옛 grade 글자를 그대로 쓴다. */
    function classNamesOf(t, tid) {
      if (!t || !C.cls) return [];
      return C.cls.teacherClassLabels(classes, t, tid);
    }
    function roleLabelOf(t) {
      /* 직책 글자만 — 정/부/보조는 반 이름에 이미 붙어 있다 */
      return (t && C.cls) ? C.cls.titleOf(t) : '';
    }
    function labelOf(t, tid) {
      var names = classNamesOf(t, tid);
      if (!names.length) return String((t && t.grade) || '');
      var role = roleLabelOf(t);
      return names.join('·') + (role ? '(' + role + ')' : '');
    }
    function ctxDate() { return tab === 'att' ? slotDate(dateKey()) : fmt(new Date()); }
    function sortedIds() {
      var mine = myTids(), cd = ctxDate();
      return Object.keys(teachers).filter(function (k) { return teachers[k] && teachers[k].name && !C.deletedOn(teachers[k], cd) && (!mine || mine[k]) && (!fDept || teachers[k].dept === fDept); })
        .sort(function (a, b) {
          var x = teachers[a], y = teachers[b];
          if (x.dept !== y.dept) return x.dept === 'kinder' ? -1 : 1;
          var g = labelOf(x, a).localeCompare(labelOf(y, b), 'ko', { numeric: true });
          return g || String(x.name).localeCompare(String(y.name), 'ko');
        });
    }
    function statAt(date, tid) {
      var a = (att[date] || {})[tid];
      if (a === 'p' || a === true) return 'p';
      if (a === 'l') return 'l';
      if (has(absn[date], tid)) return 'a';
      return '';
    }
    function reasonAt(date, tid) { var r = (absn[date] || {})[tid]; return typeof r === 'string' ? r : ''; }
    function isOff(d) { return has(off, d); }
    function offWhy(d) { var v = off[d]; return v === true || v == null ? '' : String(v); }
    function meetDow(d) { return parse(d).getDay(); }
    /* 그 날의 모임 종류(날짜 문자열 'YYYY-MM-DD'용): 'sun' 주일 · 'wed' 수요 교사모임 · '' 그 밖 */
    function typeOf(d) { var w = meetDow(d); return w === 0 ? 'sun' : w === 3 ? 'wed' : ''; }
    /* 보고 있는 보기(전체/수요교제/주일교제/주일학교)에 그 기록 키가 들어가는지 */
    function inView(k, v) { return !v || slotType(k) === v; }
    /* 그 날짜의 출석체크로 이동: 탭·주·요일을 그 날짜에 맞추고 그 교사 카드를 잠깐 강조한다
       (달란트 상세 「수정」과 같은 방식 — 창을 닫고 MH 히스토리를 정리한 뒤 이동) */
    function jumpDay(key, tid) {
      if (!attPermTid(tid)) return;            /* 보기만 가능한 교사는 이동하지 않는다 */
      var ty = slotType(key);
      if (!ty) return;                         /* 수요교제·주일교제·주일학교 날짜만 출석체크 대상 */
      var sd = slotDate(key);
      day = ty;
      wk = sundayOf(sd);
      tab = 'att';
      if (fDept && teachers[tid] && teachers[tid].dept !== fDept) fDept = '';   /* 그 교사 카드가 보이도록 부서 필터를 푼다 */
      jump = { k: key, s: sd, id: tid || '' };
      hitTid = tid || '';
      draw();
    }
    function cellJump(s, tid) { return function () { jumpDay(s, tid); }; }
    function recDates() {
      var m = {};
      Object.keys(att).forEach(function (d) { if (att[d] && Object.keys(att[d]).length) m[d] = 1; });
      Object.keys(absn).forEach(function (d) { if (absn[d] && Object.keys(absn[d]).length) m[d] = 1; });
      return Object.keys(m).sort();
    }
    function yearDates(ys) { return recDates().filter(function (d) { return d.slice(0, 4) === ys; }); }

    function load() {
      /* 받아 둔 값이 있으면 「불러오는 중...」 없이 바로 그리고, 서버 응답이 오면 달라졌을 때만 다시 그린다 */
      C.loadPaths([TP, AP, RP, OP, 'church_classes', FP, 'church_week_elem', 'church_week_kinder', 'church_curriculum'], function (vals, fromCache) {
        if (!C.alive(main)) return;
        teachers = C.normTeachers(vals[0]); att = vals[1] || {}; absn = vals[2] || {}; off = vals[3] || {}; fellow = vals[5] || {};
        weekData = { elem: vals[6] || {}, kinder: vals[7] || {} }; currData = vals[8] || {};
        if (C.replayPending) { var roots = {}; roots[AP] = att; roots[RP] = absn; roots[OP] = off; roots[FP] = fellow; C.replayPending(roots); }
        classes = C.cls ? C.cls.norm(vals[4]) : {};
        refreshEditGate();
        if (!fDept && !myFirstDone && user && C.cls && (user.myFirst || C.cls.roleOf(user) === 'teacher')) {
          myFirstDone = true;   /* 담당 반 교사는 자기 부서가 기본, 전체/다른 부서로 바꿀 수 있다 */
          var ds = {};
          C.cls.myCids(classes, teachers, user).forEach(function (cid) { var c = classes[cid]; if (c) ds[c.dept] = 1; });
          var dk = Object.keys(ds);
          if (dk.length === 1) fDept = dk[0];   /* 「전체」 버튼으로 언제든 바꿀 수 있다 */
        }
        draw();
      }, function (e) {
        if (!C.alive(main)) return;
        if (C.cacheGet(TP) === undefined) C.retryBox(main, e, function () { main.textContent = '불러오는 중...'; load(); });
      }, [OP, 'church_classes', 'church_week_elem', 'church_week_kinder', 'church_curriculum']);
    }

    function persist(next, ok, bad) {
      var out = { _init: 1 };
      Object.keys(next).forEach(function (k) { out[k] = next[k]; });
      return req(TP, 'PUT', out).then(function () {
        teachers = C.normTeachers(out);
        C.cacheSet(TP, out);   /* 저장한 값을 캐시에도 바로 반영 (다시 열 때 옛 값이 잠깐 보이지 않게) */
        if (ok) ok();
      })
        .catch(function (e) { C.alert('저장 실패: ' + e.message).then(function () { if (bad) bad(); }); });
    }
    /* 교사 삭제 — 교사모임 수정 권한이 있으면 가능하되, 본인 비밀번호를 확인한 뒤에만 지운다 */
    function deleteTeacher(id, t) {
      if (!canEdit) { C.alert('교사 삭제는 교사모임 수정 권한이 있는 교사만 할 수 있습니다.'); return; }
      if (!t) return;
      function go() {
        var next = {}; Object.keys(teachers).forEach(function (k) { next[k] = teachers[k]; });
        next[id] = Object.assign({}, t, { deletedAt: fmt(new Date()), deletedBy: (user && user.name) || '' });
        var cs = C.cls ? C.cls.teacherCids(classes, t) : [];
        var jobs = cs.map(function (cid) {
          var tids = ((classes[cid] || {}).teacherTids || []).filter(function (x) { return x !== id; });
          return req('church_classes/' + cid, 'PATCH', { teacherTids: tids.length ? tids : null }).catch(function () {});
        });
        persist(next, function () { Promise.all(jobs).then(function () { draw(); }); });
      }
      if (!C.pwConfirm) { C.confirm(t.name + ' 교사를 삭제할까요? (출석 기록은 남지만 표시되지 않습니다)').then(function (ok2) { if (ok2) go(); }); return; }
      C.pwConfirm(user, {
        title: '교사 삭제',
        text: (t.name || '') + ' 교사를 교사 명단에서 삭제합니다.\n출석 기록은 남지만 화면에 표시되지 않습니다.\n계속하려면 지금 로그인한 본인 비밀번호를 입력하세요.',
        okLabel: '확인하고 삭제'
      }).then(function (ok2) { if (ok2) go(); });
    }

    function drawTabs() {
      tabs.textContent = '';
      [['fellow', '📖', '교제록'], ['att', '✅', '출석체크'], ['stat', '📊', '출석현황'], ['roster', '👩‍🏫', '교사 현황']].forEach(function (t) {
        var b = el('button', '', undefined, 'ch-btn' + (tab === t[0] ? ' primary' : '')); b.type = 'button';
        b.appendChild(el('span', '', t[1], 'ic')); b.appendChild(el('span', '', t[2], 'tx'));
        b.onclick = function () { tab = t[0]; clearJump(); try { sessionStorage.setItem(TCH_TAB_KEY, tab); } catch (e) {} pushHist(); draw(); };
        tabs.appendChild(b);
      });
    }
    function seg(cls, items, cur, set) {
      var box = el('div', '', undefined, cls);
      items.forEach(function (it) {
        var b = el('button', '', it[1], 'ch-btn' + (it[2] ? ' db-' + it[2] : '') + (cur === it[0] ? ' primary' : '')); b.type = 'button';
        if (it[3]) { b.title = it[3]; b.setAttribute('aria-label', it[3]); }
        b.onclick = function () { set(it[0]); draw(); };
        box.appendChild(b);
      });
      return box;
    }
    function drawFilter() {
      filt.textContent = '';
      if (tab === 'fellow') {
        /* 교제록: 부서 서브탭(유치부/초등부) + 한 줄 도구(검색창 · + 새 기록) — 날짜 범위 필터 없음 */
        filt.appendChild(seg('ch-tchr-dept ch-tf-div', [['kinder', '🐥 유치부 교제록', 'kinder'], ['elem', '🎒 초등부 교제록', 'elem']], fDiv, function (v) {
          fDiv = v === 'elem' ? 'elem' : 'kinder'; fellowOpen = {};
          try { sessionStorage.setItem(FELL_DIV_KEY, fDiv); } catch (e) {}
          pushHist();
        }));
        filt.appendChild(seg('ch-tf-meetfilter', [['', '전체'], ['wed', '수요 교사모임'], ['sun', '주일 교사모임']], fMeet, function (v) {
          fMeet = (v === 'wed' || v === 'sun') ? v : ''; fellowOpen = {};
        }));
        var trow = el('div', '', undefined, 'ch-tf-tools');
        var si = el('input', '', undefined, 'ch-input ch-tf-search'); si.type = 'search';
        si.placeholder = '🔍 제목·내용·참석자·모임 검색'; si.value = fq[fDiv] || ''; si.setAttribute('aria-label', '교제록 검색');
        var applyQ = function () { fq[fDiv] = si.value; if (renderFellowList) renderFellowList(); };
        si.oninput = applyQ; si.onchange = applyQ;
        trow.appendChild(si);
        if (fellowCanWrite()) {
          var nbtn = el('button', '', '+ 새 기록', 'ch-btn primary ch-tf-new'); nbtn.type = 'button'; nbtn.id = 'chTfNew';
          nbtn.onclick = function () { openFellowForm(null); };
          trow.appendChild(nbtn);
        }
        filt.appendChild(trow);
        return;
      }
      if (tab === 'att') {
        /* 날짜 줄: 전 탭 공통 모양 — 왼쪽 「이번 주」 / 가운데 ◀ 12월 16일(수) ▶ / 오른쪽 비어 있음(대전) */
        var tb = el('button', '', '이번 주', 'ch-btn sm'); tb.type = 'button';
        tb.onclick = function () { wk = sundayOf(fmt(new Date())); clearJump(); draw(); };
        filt.appendChild(C.dateRow({
          value: slotDate(dateKey()), left: tb,
          prevTitle: '이전 주', nextTitle: '다음 주', pickTitle: '날짜를 골라 그 주로 이동',
          onPrev: function () { wk = addDays(wk, -7); clearJump(); draw(); },
          onNext: function () { wk = addDays(wk, 7); clearJump(); draw(); },
          onPick: function (v) { wk = sundayOf(addDays(v, day === 'wed' ? 4 : 0)); clearJump(); draw(); }
        }));
        /* 세션 선택: 수요교제 | 주일교제 | 주일학교 — 주일학교=오전 교회학교, 주일교제=오후 교사모임(같은 주일을 가리킨다) */
        var frow = el('div', '', undefined, 'ch-tchr-filtrow');
        frow.appendChild(seg('ch-tchr-day', [
          ['wed', '수요교제', '', '수요 교사모임 (교제)'],
          ['sun_pm', '주일교제', '', '주일 교사모임 (오후)'],
          ['sun', '주일학교', '', '주일 교회학교 (오전)']
        ], day, function (v) { day = v; clearJump(); }));
        frow.appendChild(seg('ch-tchr-dept', [['', '전체'], ['kinder', '유치부', 'kinder'], ['elem', '초등부', 'elem']], fDept, function (v) { fDept = v; clearJump(); }));
        filt.appendChild(frow);
      } else if (tab === 'stat') {
        /* 출석현황: 전체 / 수요교제 / 주일교제 / 주일학교 — 고르면 아래 수치·출석률·표가 바로 다시 계산된다 */
        filt.appendChild(seg('ch-tchr-mf', [['', '전체'], ['wed', '수요교제'], ['sun_pm', '주일교제'], ['sun', '주일학교']], mf, function (v) {
          mf = v; gv = v;   /* 그래프도 같은 보기로 맞춘다 */
          if (v === 'wed' || v === 'sun_pm' || v === 'sun') day = v;
        }));
      }
      if (tab === 'stat' || tab === 'roster') filt.appendChild(seg('ch-tchr-dept', [['', '전체'], ['kinder', '🐣 유치부', 'kinder'], ['elem', '🎒 초등부', 'elem']], fDept, function (v) { fDept = v; clearJump(); }));
    }

    function setStat(tid, st) {
      if (!attPermTid(tid)) return;   /* 다른 반 교사는 보기만 */
      if (isOff(dateKey())) return;   /* 미진행 날에는 출석을 찍지 않는다 */
      if (attLockState(dateKey())) return;   /* 1226-26: 미래 날·잠긴 지난 날은 찍지 않는다 */
      var d = dateKey(), cur = statAt(d, tid);
      att[d] = att[d] || {}; absn[d] = absn[d] || {};
      if (cur === st) { // 같은 버튼을 다시 누르면 해제
        delete att[d][tid]; delete absn[d][tid];
        draw();
        C.queuedReq(AP + '/' + d + '/' + tid, 'DELETE').catch(fail);
        C.queuedReq(RP + '/' + d + '/' + tid, 'DELETE').catch(fail);
        return;
      }
      if (st === 'l') {
        /* 지각도 사유를 남긴다 — 사유는 결석과 같은 자리(church_teacher_absn)에 저장하고, 상태는 att 의 'l' 로 구분 */
        if (!has(absn[d], tid)) absn[d][tid] = '';
        var keepWhy = String(absn[d][tid] || '');
        att[d][tid] = 'l';
        draw();
        C.queuedReq(AP + '/' + d + '/' + tid, 'PUT', 'l').catch(fail);
        C.queuedReq(RP + '/' + d + '/' + tid, 'PUT', keepWhy).catch(function () {});
        return;
      }
      if (st === 'a') {
        if (!has(absn[d], tid)) absn[d][tid] = '';
        delete att[d][tid];
        draw();
        C.queuedReq(RP + '/' + d + '/' + tid, 'PUT', String(absn[d][tid] || '')).catch(fail);
        if (cur === 'p' || cur === 'l') C.queuedReq(AP + '/' + d + '/' + tid, 'DELETE').catch(function () {});
      } else {
        var hadA = has(absn[d], tid);
        delete absn[d][tid]; att[d][tid] = st;
        draw();
        C.queuedReq(AP + '/' + d + '/' + tid, 'PUT', st).catch(fail);
        if (hadA) C.queuedReq(RP + '/' + d + '/' + tid, 'DELETE').catch(function () {});
      }
    }

    function drawAtt() {
      var d = dateKey(), sd = slotDate(d), ids = sortedIds(), cur = statAt, skip = isOff(d);
      var lkState = attLockState(d), locked = !!lkState;
      var dayGap = /^\d{4}-\d{2}-\d{2}$/.test(sd) ? Math.round((parse(fmt(new Date())) - parse(sd)) / 86400000) : 0;
      /* 출석현황 사유 목록·개인 달력에서 날짜를 눌러 넘어온 경우: 무엇을 고치는지 맨 위에 알린다 */
      if (jump) {
        var jb = el('div', '', undefined, 'ch-tchr-jump');
        jb.appendChild(el('span', 'flex:1;min-width:0;', '📅 ' + nice(jump.s) + ' ' + (SLOT_BANNER[slotType(jump.k)] || '교사') + ' 출석체크를 수정합니다' +
          (jump.id && teachers[jump.id] ? ' · ' + teachers[jump.id].name : '') +
          (isOff(jump.k) ? ' — 교사모임 미진행으로 표시된 날' : '')));
        var jx = el('button', '', '✕', 'ch-btn sm'); jx.type = 'button'; jx.title = '안내 닫기';
        jx.onclick = function () { clearJump(); draw(); };
        jb.appendChild(jx);
        main.appendChild(jb);
      }
      var p = 0, l = 0, a = 0;
      ids.forEach(function (id) { var s = cur(d, id); if (s === 'p') p++; else if (s === 'l') l++; else if (s === 'a') a++; });
      var none = ids.length - p - l - a, rec = p + l + a, rate = rec ? Math.round((p + l) / rec * 100) : 0;
      var sum = section('📅 ' + nice(sd) + ' ' + (SLOT_TITLE[slotType(d)] || '교사 출석'));
      if (skip) {
        /* 교사모임 미진행 날: 출석을 찍게 두지 않고, 이미 찍힌 기록도 집계하지 않는다 */
        sum.appendChild(el('div', 'font-size:20px;font-weight:800;color:#b45309;', '🚫 교사모임 미진행'));
        sum.appendChild(el('div', 'font-size:13px;color:#475569;margin-top:2px;', '이 날은 교사모임 미진행으로 표시됨 — 출석현황·개인 달력·출석률 집계에서 빠집니다' + (offWhy(d) ? ' · ' + offWhy(d) : '')));
        if (rec) sum.appendChild(el('div', 'font-size:12.5px;color:#94a3b8;margin-top:3px;', '이 날 찍혀 있던 ' + p + '참석 · ' + l + '지각 · ' + a + '결석 은 집계에 넣지 않습니다'));
      } else {
        sum.appendChild(el('div', 'font-size:22px;font-weight:800;color:var(--d-ink2,#1d4ed8);', '참석 ' + p + ' · 지각 ' + l + ' · 결석 ' + a + ' / ' + ids.length + '명'));
        sum.appendChild(el('div', 'font-size:13px;color:#64748b;margin-top:2px;', '미체크 ' + none + '명' + (rec ? ' · 출석률 ' + rate + '% (참석+지각 기준)' : '')));
      }
      var editIds = ids.filter(attPermTid);
      /* 1226-26: 날짜 잠금 안내 — 미래 날은 자동으로 열리며, 지난 날은 🔒 잠금 풀기 버튼으로 연다 */
      if (locked) {
        var lb = el('div', 'margin-top:8px;padding:8px 10px;border-radius:10px;background:#fef3c7;border:1px solid #fcd34d;font-size:12.5px;color:#92400e;font-weight:700;line-height:1.45;', undefined, 'ch-att-lock ' + lkState);
        lb.appendChild(el('div', '', lkState === 'future' ? '🔒 아직 오지 않은 날짜라 교사모임 출석을 체크할 수 없습니다' : '🔒 하루 지난 날짜라 잠겨 있습니다'));
        lb.appendChild(el('div', 'font-weight:600;margin-top:2px;', lkState === 'future' ? nice(sd) + '이(가) 되면 자정이 지나 자동으로 열립니다' : '당일(오늘)만 바로 체크 · 수정하려면 🔒 잠금 풀기'));
        if (lkState === 'past' && editIds.length) {
          var ul = el('button', '', '🔒 잠금 풀기', 'ch-btn sm ch-att-unlock'); ul.type = 'button'; ul.id = 'chAttUnlock';
          ul.style.cssText = 'margin-top:6px;';
          ul.onclick = function () { attUnlocked[d] = true; draw(); };
          lb.appendChild(ul);
        }
        sum.appendChild(lb);
      } else if (dayGap > ATT_FREE_DAYS && editIds.length) {
        var lr = el('div', 'margin-top:8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;', undefined, 'ch-att-lock open');
        lr.appendChild(el('span', 'flex:1;min-width:0;font-size:12.5px;color:#166534;font-weight:700;', '🔓 잠금을 풀었습니다 — 이 날짜를 수정할 수 있습니다'));
        var rl = el('button', '', '🔒 다시 잠그기', 'ch-btn sm ch-att-relock'); rl.type = 'button';
        rl.onclick = function () { delete attUnlocked[d]; draw(); };
        lr.appendChild(rl); sum.appendChild(lr);
      }
      if (editIds.length) {
        var bt = el('div', 'margin-top:8px;display:flex;gap:6px;', undefined, 'ch-att-acts');
        var all = el('button', '', '전원 참석', 'ch-btn sm'); all.type = 'button';
        all.onclick = function () {
          if (locked) return;
          var b = {}, nb = {};
          att[d] = att[d] || {};
          editIds.forEach(function (id) {
            att[d][id] = 'p'; b[id] = 'p';
            if (has(absn[d], id)) { delete absn[d][id]; nb[id] = null; }
          });
          draw();
          C.queuedReq(AP + '/' + d, 'PATCH', b).catch(fail);
          if (Object.keys(nb).length) C.queuedReq(RP + '/' + d, 'PATCH', nb).catch(function () {});
        };
        var clr = el('button', '', '출석 초기화', 'ch-btn sm danger'); clr.type = 'button';
        clr.onclick = async function () {
          if (locked) return;
          if (!(await C.confirm('이 날짜의 (현재 보이는) 교사 출석을 모두 해제할까요?'))) return;
          var b = {};
          editIds.forEach(function (id) {
            if (has(att[d], id)) { delete att[d][id]; b[id] = null; }
            if (has(absn[d], id)) { delete absn[d][id]; b[id] = null; }
          });
          draw();
          C.queuedReq(AP + '/' + d, 'PATCH', b).catch(fail);
          C.queuedReq(RP + '/' + d, 'PATCH', b).catch(function () {});
        };
        bt.appendChild(all); bt.appendChild(clr); sum.appendChild(bt);
        /* 교사모임 미진행 체크/해제 (방학·행사로 교사모임이 없는 날) */
        all.disabled = skip || locked;
        clr.disabled = locked;
        var offBtn = el('button', '', skip ? '☑ 교사모임 미진행 (누르면 해제)' : '☐ 교사모임 미진행으로 표시', 'ch-btn sm' + (skip ? '' : ' danger'));
        offBtn.type = 'button';
        offBtn.style.cssText = 'width:100%;margin-top:6px;' + (skip ? 'background:#f1f5f9;border-color:#94a3b8;color:#334155;' : '');
        offBtn.title = '교사모임이 없는 날(방학·행사 등)로 표시하면 그 날은 출석·출석률 집계에서 통째로 빠집니다';
        offBtn.disabled = locked;
        offBtn.onclick = async function () {
          if (locked) return;
          if (skip) {
            if (!(await C.confirm(nice(sd) + ' 교사모임 미진행 표시를 해제할까요?\n(해제하면 이 날 출석이 다시 출석률에 들어갑니다)'))) return;
            delete off[d]; draw();
            C.queuedReq(OP + '/' + d, 'DELETE').catch(function () { load(); });
          } else {
            if (!(await C.confirm(nice(sd) + '을(를) 교사모임 미진행으로 표시할까요?\n이 날은 출석현황·개인 달력·출석률 집계에서 빠집니다.'))) return;
            off[d] = true; draw();
            C.queuedReq(OP + '/' + d, 'PUT', true).catch(function () { load(); });
          }
        };
        if (canEdit) sum.appendChild(offBtn);   /* 1226-25: 미진행 표시도 교사모임 수정 권한자(부관리자 포함) */
      }
      main.appendChild(sum);

      var depts = fDept ? [fDept] : ['kinder', 'elem'];
      depts.forEach(function (dk) {
        var gids = ids.filter(function (id) { return teachers[id].dept === dk; });
        if (!gids.length) return;
        if (!fDept) main.appendChild(el('div', '', '🏫 ' + NAMES[dk] + ' 교사 (' + gids.length + '명)', 'ch-dep-head ' + dk));
        var grid = el('div', '', undefined, 'ch-tchr-grid ch-tchr-grid-att');
        gids.forEach(function (id) {
          var t = teachers[id], st = statAt(d, id);
          var card = el('div', C.deletedPast(t, d) ? 'opacity:.55;filter:grayscale(1);' : '', undefined, 'ch-tchr-card' + (st ? ' ' + st : '') + (skip ? ' off' : ''));
          card.setAttribute('data-tid', id);
          var top = el('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;');
          top.appendChild(C.nameEl(t.name, 'nm'));
          top.appendChild(el('span', '', NAMES[t.dept] || '미지정', 'ch-dep-badge ' + (t.dept === 'elem' ? 'elem' : 'kinder')));
          var attLab = labelOf(t, id);
          if (attLab) top.appendChild(el('span', '', attLab, 'gr'));
          card.appendChild(top);
          var stBox = el('div', '', undefined, 'ch-tchr-st');
          [['p', '✅ 참석'], ['l', '⏰ 지각'], ['a', '❌ 결석']].forEach(function (x) {
            var b = el('button', '', x[1], 'ch-btn' + (st === x[0] ? ' on-' + x[0] : '')); b.type = 'button';
            b.disabled = !attPermTid(id) || skip || locked;
            b.onclick = function () { setStat(id, x[0]); };
            stBox.appendChild(b);
          });
          card.appendChild(stBox);
          if (st === 'a' || st === 'l') {
            var why = reasonAt(d, id), late = st === 'l';
            if (attPermTid(id) && !skip && !locked) {
              var ri = el('input', '', undefined, 'ch-input ch-tchr-why' + (late ? ' l' : ''));
              ri.placeholder = late ? '지각 사유 (예: 교통, 늦잠)' : '불참 사유 (예: 병원, 출장)';
              ri.value = why;
              ri.onchange = function () {
                absn[d] = absn[d] || {}; absn[d][id] = ri.value.trim();
                C.queuedReq(RP + '/' + d + '/' + id, 'PUT', ri.value.trim()).catch(fail);
              };
              card.appendChild(ri);
            } else card.appendChild(el('div', 'font-size:12.5px;color:' + (late ? '#b45309' : '#b91c1c') + ';margin-top:4px;', (late ? '지각 사유: ' : '불참 사유: ') + (why || '(미입력)')));
          }
          grid.appendChild(card);
        });
        main.appendChild(grid);
      });
      /* 넘어온 교사 카드까지 스크롤하고 잠깐 노랗게 강조 */
      if (hitTid) {
        var hcard = null;
        [].forEach.call(main.querySelectorAll('.ch-tchr-card[data-tid]'), function (x) { if (x.getAttribute('data-tid') === hitTid) hcard = x; });
        if (hcard) {
          hcard.classList.add('hit');
          try { hcard.scrollIntoView({ block: 'center' }); } catch (e) {}
          (function (c) { setTimeout(function () { if (c.parentNode) c.classList.remove('hit'); }, 2600); })(hcard);
        }
        hitTid = '';
      }
      if (!ids.length) main.appendChild(el('div', 'color:#94a3b8;padding:10px;', '표시할 교사가 없습니다. "교사 현황" 탭에서 교사를 추가하세요.'));
    }

    function drawStat() {
      var ys = String(cYear), ids = sortedIds();
      /* 미진행 날은 빼고, 보기(전체/수요교제/주일교제/주일학교)에 맞는 기록 키만 센다 */
      var dates = yearDates(ys).filter(function (d) { return !isOff(d) && inView(d, mf); });
      var offDates = Object.keys(off).filter(function (d) { return slotDate(d).slice(0, 4) === ys && inView(d, mf); }).sort();
      var wedN = dates.filter(function (d) { return slotType(d) === 'wed'; }).length;
      var sunPmN = dates.filter(function (d) { return slotType(d) === 'sun_pm'; }).length;
      var sunN = dates.filter(function (d) { return slotType(d) === 'sun'; }).length;
      var totP = 0, totL = 0, totA = 0;
      ids.forEach(function (id) { dates.forEach(function (d) { var s = statAt(d, id); if (s === 'p') totP++; else if (s === 'l') totL++; else if (s === 'a') totA++; }); });
      var totR = totP + totL + totA;
      var viewLab = mf === 'wed' ? ' · 수요교제' : mf === 'sun_pm' ? ' · 주일교제' : mf === 'sun' ? ' · 주일학교' : '';
      var sum = section('📊 ' + cYear + '년 교사 출석 현황' + (fDept ? ' · ' + NAMES[fDept] : '') + viewLab);
      sum.appendChild(el('div', 'font-size:20px;font-weight:800;color:var(--d-ink2,#1d4ed8);', '출석률 ' + (totR ? Math.round((totP + totL) / totR * 100) : 0) + '%'));
      sum.appendChild(el('div', 'font-size:13px;color:#64748b;margin-top:2px;', '기록된 모임 ' + dates.length + '회 (수요교제 ' + wedN + ' · 주일교제 ' + sunPmN + ' · 주일학교 ' + sunN + ') · 참석 ' + totP + ' · 지각 ' + totL + ' · 결석 ' + totA));
      if (offDates.length) sum.appendChild(el('div', 'font-size:12.5px;color:#b45309;margin-top:3px;', '🚫 교사모임 미진행 ' + offDates.length + '회 제외: ' + offDates.map(function (d) { return short(slotDate(d)) + '(' + DOW[slotDow(d)] + ')' + (slotType(d) === 'sun_pm' ? ' 주일교제' : ''); }).join(', ')));
      main.appendChild(sum);

      /* 그래프: 보기(전체·수요교제·주일교제·주일학교) + 지표(인원·출석률) + 분기별·연별 — 좁은 화면에서도 한 줄 */
      var gsel = el('div', '', undefined, 'ch-tchr-gsel');
      [['', '전체'], ['wed', '수요교제'], ['sun_pm', '주일교제'], ['sun', '주일학교']].forEach(function (m) {
        var b = el('button', '', m[1], 'ch-btn sm' + (gv === m[0] ? ' primary' : '')); b.type = 'button';
        b.title = m[0] === '' ? '수요교제·주일교제·주일학교를 합쳐서 본다' : m[1] + '만 본다';
        b.onclick = function () { gv = m[0]; draw(); };
        gsel.appendChild(b);
      });
      var gmetBox = el('div', '', undefined, 'ch-tchr-gmet');
      [['n', '출석 인원'], ['r', '출석률(%)']].forEach(function (m) {
        var b = el('button', '', m[1], 'ch-btn sm' + (gmet === m[0] ? ' primary' : '')); b.type = 'button';
        b.title = m[0] === 'n' ? '출석 인원(참석+지각)으로 보기' : '출석률(참석+지각 ÷ 기록된 모임)로 보기';
        b.onclick = function () { gmet = m[0]; draw(); };
        gmetBox.appendChild(b);
      });
      var gviewName = gv === 'wed' ? '수요교제' : gv === 'sun_pm' ? '주일교제' : gv === 'sun' ? '주일학교' : '전체';
      var g1 = section('📈 ' + (gmet === 'r' ? '출석률' : '출석 인원') + ' · ' + gviewName, gmetBox);
      g1.appendChild(gsel);
      var ctl = el('div', '', undefined, 'ch-tchr-ctl');
      var segm = el('div', '', undefined, 'ch-tchr-seg'), pg = el('div', '', undefined, 'ch-tchr-pg');
      [['q', '분기별'], ['y', '연별']].forEach(function (m) {
        var b = el('button', '', m[1], 'ch-btn sm' + (cMode === m[0] ? ' primary' : '')); b.type = 'button';
        b.onclick = function () { cMode = m[0]; draw(); }; segm.appendChild(b);
      });
      var pv = el('button', '', '◀', 'ch-btn sm'); pv.type = 'button';
      var nx = el('button', '', '▶', 'ch-btn sm'); nx.type = 'button';
      pv.onclick = function () { if (cMode === 'y') cYear--; else if (--cQ < 1) { cQ = 4; cYear--; } draw(); };
      nx.onclick = function () { if (cMode === 'y') cYear++; else if (++cQ > 4) { cQ = 1; cYear++; } draw(); };
      ctl.appendChild(segm); ctl.appendChild(pg);
      pg.appendChild(pv);
      /* 분기 라벨은 짧게(2026년 4분기) — 월 범위는 title 로 */
      var lab = el('b', '', cMode === 'y' ? cYear + '년' : cYear + '년 ' + cQ + '분기', 'ch-tchr-lab');
      if (cMode !== 'y') lab.title = ((cQ - 1) * 3 + 1) + '~' + (cQ * 3) + '월';
      pg.appendChild(lab);
      pg.appendChild(nx);
      g1.appendChild(ctl);
      /* 한 날짜의 참석·지각·결석 인원 (인원·출석률 계산 공통) */
      function tally(s) {
        var p = 0, l = 0, a = 0;
        ids.forEach(function (id) { var st = statAt(s, id); if (st === 'p') p++; else if (st === 'l') l++; else if (st === 'a') a++; });
        return { p: p, l: l, a: a, att: p + l, rec: p + l + a };
      }
      /* 연별은 1~12월, 분기별은 그 분기의 3개월 막대로 합산·평균한다.
         전체(수요+주일)는 두 모임을 한 달에 합쳐야 막대가 읽히므로 달 단위로 묶는다
         (한 가지만 보는 분기별은 예전처럼 모임일마다 막대를 둔다) */
      var monthly = cMode === 'y' || gv === '';
      var items = [], mx = 1, d0, d1, m0 = cMode === 'y' ? 0 : (cQ - 1) * 3, mn = cMode === 'y' ? 12 : 3;
      if (cMode === 'y') { d0 = new Date(cYear, 0, 1); d1 = new Date(cYear, 11, 31); }
      else { d0 = new Date(cYear, (cQ - 1) * 3, 1); d1 = new Date(cYear, cQ * 3, 0); }
      if (monthly) { for (var mi = 0; mi < mn; mi++) items.push({ l: (m0 + mi + 1) + '월', v: 0, _a: 0, _r: 0 }); }
      /* 수요일은 수요교제 키(날짜), 주일은 주일학교(날짜)·주일교제(날짜_pm) 두 키를 따로 센다 */
      for (var dd = new Date(d0); dd <= d1; dd.setDate(dd.getDate() + 1)) {
        var dw0 = dd.getDay();
        if (dw0 !== 0 && dw0 !== 3) continue;
        var ss = fmt(dd), ks = dw0 === 0 ? [ss, ss + '_pm'] : [ss];
        for (var ki = 0; ki < ks.length; ki++) {
          var kk = ks[ki];
          if (gv && slotType(kk) !== gv) continue;
          if (isOff(kk)) continue;   /* 교사모임 미진행 날은 그래프에서도 뺩니다 */
          var tl = tally(kk);
          if (monthly) {
            var bk = items[dd.getMonth() - m0];
            if (bk) { bk._a += tl.att; bk._r += tl.rec; }
          } else items.push({ l: short(ss), v: 0, _a: tl.att, _r: tl.rec, cur: kk === dateKey() });
        }
      }
      items.forEach(function (it) {
        if (gmet === 'r') { it.v = it._r ? Math.round(it._a / it._r * 100) : 0; it.tx = it._r ? it.v + '%' : '–'; }
        else { it.v = it._a; it.tx = String(it._a); }
      });
      if (gmet === 'r') mx = 100; else items.forEach(function (it) { mx = Math.max(mx, it.v); });
      g1.appendChild(bars(items, mx, monthly ? 'var(--d-bar-year,#86efac)' : 'var(--d-bar,#93c5fd)', null));
      g1.appendChild(el('div', 'font-size:11px;color:#64748b;',
        (monthly ? '월별 ' : (gv === 'sun' ? '주일학교별 ' : gv === 'sun_pm' ? '주일교제별 ' : '수요교제별 ')) +
        (gmet === 'r' ? '평균 출석률 (참석+지각 ÷ 기록된 모임)' : '출석 인원 합계 (참석+지각)') +
        (gv === '' ? ' · 수요교제+주일교제+주일학교 합계' : '')));

      function rowsFor(id) {
        var p2 = 0, l2 = 0, a2 = 0;
        dates.forEach(function (d) { var s = statAt(d, id); if (s === 'p') p2++; else if (s === 'l') l2++; else if (s === 'a') a2++; });
        return { p: p2, l: l2, a: a2, rec: p2 + l2 + a2, rate: (p2 + l2 + a2) ? Math.round((p2 + l2) / (p2 + l2 + a2) * 100) : '' };
      }
      var vlab = mf === 'wed' ? '_수요교제' : mf === 'sun_pm' ? '_주일교제' : mf === 'sun' ? '_주일학교' : '';
      var csvRep = csvBtn('⬇ ' + cYear + '년 통계 CSV', function () {
        dl('교사출석_통계_' + cYear + vlab + '.csv', [['이름', '부서', '담당', '참석', '지각', '결석', '출석률(%)']].concat(ids.map(function (id) {
          var r = rowsFor(id), t = teachers[id];
          return [t.name, NAMES[t.dept] || '', labelOf(t, id), r.p, r.l, r.a, r.rate];
        })));
      });
      g1.appendChild(csvRep);
      var csvRec = csvBtn('⬇ ' + cYear + '년 출석 기록 CSV', function () {
        var rows = [['날짜', '요일', '모임', '이름', '부서', '담당', '상태', '지각·결석 사유']];
        dates.forEach(function (d) {
          var sd2 = slotDate(d), dow = parse(sd2).getDay(), mt = slotName(d) || '기타';
          ids.forEach(function (id) {
            var s = statAt(d, id); if (!s) return;
            var t = teachers[id];
            rows.push([sd2, DOW[dow], mt, t.name, NAMES[t.dept] || '', labelOf(t, id), s === 'p' ? '참석' : s === 'l' ? '지각' : '결석', (s === 'a' || s === 'l') ? reasonAt(d, id) : '']);
          });
        });
        dl('교사출석_기록_' + cYear + '.csv', rows);
      });
      csvRec.style.marginLeft = '6px'; g1.appendChild(csvRec);
      main.appendChild(g1);

      var tsec = section('👩‍🏫 교사별 연간 출석 (' + cYear + '년' + viewLab + ')', el('span', 'font-size:11.5px;color:#64748b;font-weight:600;', '이름을 누르면 개인 달력'));
      var tw = el('div', 'overflow-x:auto;');
      var tb = el('table', '', undefined, 'ch-tchr-tb');
      var hr = el('tr'); ['이름', '부서', '담당', '참석', '지각', '결석', '출석률'].forEach(function (h) { hr.appendChild(el('th', '', h)); }); tb.appendChild(hr);
      ids.forEach(function (id) {
        var t = teachers[id], r = rowsFor(id), tr = el('tr', '', undefined, 'row-link');
        tr.title = t.name + ' 개인 출석 달력 보기';
        tr.onclick = function () { showTeacher(id); };
        var ntd = C.nameEl(t.name, 'nm', '', 'td');
        ntd.appendChild(el('span', 'margin-left:4px;font-size:11px;opacity:.6;', '📅', 'cal-ic'));
        ntd.style.color = '#1d4ed8';
        tr.appendChild(ntd);
        tr.appendChild(el('td', '', NAMES[t.dept] || ''));
        tr.appendChild(el('td', '', labelOf(t, id)));
        tr.appendChild(el('td', 'color:#15803d;font-weight:700;', String(r.p)));
        tr.appendChild(el('td', 'color:#b45309;font-weight:700;', String(r.l)));
        tr.appendChild(el('td', 'color:#b91c1c;font-weight:700;', String(r.a)));
        tr.appendChild(el('td', 'font-weight:700;', r.rate === '' ? '-' : r.rate + '%'));
        tb.appendChild(tr);
      });
      tw.appendChild(tb); tsec.appendChild(tw);
      main.appendChild(tsec);

      var asec = section('📝 지각·결석 사유 모아보기 (' + cYear + '년)');
      var absRows = [];
      dates.slice().reverse().forEach(function (d) {
        ids.forEach(function (id) { var s0 = statAt(d, id); if (s0 === 'a' || s0 === 'l') absRows.push({ d: d, id: id, s: s0, r: reasonAt(d, id) }); });
      });
      if (!absRows.length) asec.appendChild(el('div', 'color:#94a3b8;padding:6px;font-size:13px;', '기록된 지각·결석이 없습니다.'));
      else if (canEdit) asec.appendChild(el('div', 'font-size:11.5px;color:#64748b;font-weight:600;margin:-2px 0 3px;', '📅 날짜를 누르면 그 날 교사 출석체크로 바로 가서 고칠 수 있습니다'));
      absRows.forEach(function (x) {
        var late = x.s === 'l', sd2 = slotDate(x.d), sn = slotName(x.d);
        var row = el('div', 'display:flex;flex-wrap:wrap;gap:2px 8px;align-items:baseline;padding:5px 0;border-bottom:1px solid #e2e8f0;font-size:13.5px;');
        var canJ = attPermTid(x.id) && !!slotType(x.d);
        var dsp = el('span', 'flex:0 0 auto;font-size:12.5px;white-space:nowrap;', short(sd2) + '(' + DOW[parse(sd2).getDay()] + ')');
        if (canJ) {
          dsp.className = 'ch-tchr-dlink';
          dsp.title = '누르면 ' + nice(sd2) + (sn ? ' ' + sn : '') + ' 교사 출석체크로 이동';
          dsp.onclick = cellJump(x.d, x.id);
        } else dsp.style.color = '#64748b';
        row.appendChild(dsp);
        if (sn) row.appendChild(el('span', 'flex:0 0 auto;font-size:11.5px;font-weight:700;white-space:nowrap;padding:1px 6px;border-radius:999px;background:#eef2ff;color:#3730a3;', sn));
        row.appendChild(el('span', 'flex:0 0 auto;font-size:12px;font-weight:700;white-space:nowrap;color:' + (late ? '#b45309' : '#b91c1c') + ';', late ? '⏰ 지각' : '❌ 결석'));
        row.appendChild(C.nameEl(teachers[x.id].name, '', 'flex:0 0 auto;', 'b'));
        row.appendChild(el('span', 'flex:1 1 120px;min-width:0;color:' + (late ? '#92400e' : '#b91c1c') + ';', x.r || '(사유 미입력)'));
        asec.appendChild(row);
      });
      main.appendChild(asec);
    }

    /* ---- 교사 한 명의 개인 출석 달력 (학생 출석 달력과 같은 방식 · window.MH로 뒤로가기 할 때 이 창만 닫힘) ---- */
    function overlay(w) {
      var ov = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);z-index:100001;display:flex;align-items:center;justify-content:center;padding:10px;');
      var bx = el('div', 'background:#fff;border-radius:14px;max-width:' + w + 'px;width:100%;max-height:92vh;overflow:auto;padding:14px;box-sizing:border-box;');
      ov.appendChild(bx);
      var api = { ov: ov, bx: bx };
      api.close = C.guardClose(ov, function () { if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.remove(); }).close;
      ov.onclick = function (e) { if (e.target === ov) api.close(); };
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, api.close);   /* 뒤로가기 → 이 창만 닫힘 */
      return api;
    }
    function showTeacher(id) {
      var t = teachers[id];
      if (!t) return;
      var o = overlay(600), bx = o.bx, cy = new Date().getFullYear(), pview = '';
      function inPv(k, v) { return !v || slotType(k) === v; }
      /* 날짜를 누르면 이 창을 닫고(뒤로가기 히스토리 정리) 그 날 출석체크로 */
      function pjump(s) { return function () { o.close(); jumpDay(s, id); }; }
      function paint() {
        bx.textContent = '';
        /* 머리: 이름 · 부서 · 담당 · 연락처 */
        var hd = el('div', 'display:flex;align-items:center;gap:8px;');
        hd.appendChild(C.nameEl(t.name, '', 'flex:1;min-width:0;font-size:18px;font-weight:800;color:#1e293b;', 'b'));
        var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { o.close(); };
        hd.appendChild(cl); bx.appendChild(hd);
        var sub = el('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;color:#64748b;margin:3px 0 8px;');
        sub.appendChild(el('span', '', NAMES[t.dept] || '미지정', 'ch-dep-badge ' + (t.dept === 'elem' ? 'elem' : 'kinder')));
        var subLab = labelOf(t, id);
        if (subLab) sub.appendChild(el('span', '', subLab, 'ch-tchr-gr'));
        if (t.phone) sub.appendChild(telLinks(t.phone));
        bx.appendChild(sub);
        /* 보기 전환: 전체 / 수요교제 / 주일교제(오후) / 주일학교(오전) */
        var vbox = el('div', '', undefined, 'ch-tchr-pvseg');
        [['', '전체'], ['wed', '수요교제'], ['sun_pm', '주일교제'], ['sun', '주일학교']].forEach(function (v) {
          var b = el('button', '', v[1], 'ch-btn sm' + (pview === v[0] ? ' primary' : '')); b.type = 'button';
          b.onclick = function () { pview = v[0]; paint(); }; vbox.appendChild(b);
        });
        bx.appendChild(vbox);
        /* 연간 요약: 지금 보고 있는 해 · 선택한 보기 기준 (미진행 날 제외) */
        var ys = String(cy);
        var offs = Object.keys(off).filter(function (d) { return slotDate(d).slice(0, 4) === ys && inPv(d, pview); }).sort();
        var recs = recDates().filter(function (d) { return slotDate(d).slice(0, 4) === ys && !isOff(d) && inPv(d, pview); });
        var p = 0, l = 0, a = 0, notes = [];
        recs.forEach(function (d) {
          var s = statAt(d, id);
          if (s === 'p') p++;
          else if (s === 'l') { l++; notes.push({ d: d, t: '⏰ 지각' + (reasonAt(d, id) ? ' · ' + reasonAt(d, id) : '') }); }
          else if (s === 'a') { a++; notes.push({ d: d, t: '❌ 결석' + (reasonAt(d, id) ? ' · ' + reasonAt(d, id) : '') }); }
        });
        offs.forEach(function (d) { notes.push({ d: d, t: '🚫 미진행' + (offWhy(d) ? ' · ' + offWhy(d) : '') }); });
        var att = p + l, target = recs.length;
        var sum = el('div', 'background:var(--d-tint,#f8fbff);border:1px solid var(--d-edge,#bfdbfe);border-left:4px solid var(--d-line,#3b82f6);border-radius:10px;padding:8px 10px;margin-bottom:8px;');
        sum.appendChild(el('div', 'font-size:19px;font-weight:800;color:var(--d-ink2,#1d4ed8);', cy + '년 출석 ' + att + '/' + target + '회' + (target ? ' (' + Math.round(att / target * 100) + '%)' : '') + (pview === 'wed' ? ' (수요교제만)' : pview === 'sun_pm' ? ' (주일교제만)' : pview === 'sun' ? ' (주일학교만)' : '')));
        sum.appendChild(el('div', 'font-size:12.5px;color:#475569;margin-top:2px;', '참석 ' + p + ' · 지각 ' + l + ' · 결석 ' + a + (offs.length ? ' · 미진행 ' + offs.length + '회 제외' : '')));
        bx.appendChild(sum);
        /* 연도 선택: ◀ 2026년 ▶ 아래 1~12월 카드 그리드 */
        var nav = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin:2px 0 7px;');
        var pv = el('button', '', '◀', 'ch-btn sm'), nx = el('button', '', '▶', 'ch-btn sm');
        pv.type = nx.type = 'button';
        pv.title = '이전 해'; nx.title = '다음 해';
        pv.onclick = function () { cy--; paint(); };
        nx.onclick = function () { cy++; paint(); };
        nav.appendChild(pv);
        nav.appendChild(el('b', 'font-size:15px;', cy + '년'));
        nav.appendChild(nx);
        bx.appendChild(nav);
        /* 1~12월 연간 요약 그리드 (2열) — 각 월 카드에는 그 달의 모임 키(수요교제·주일학교 오전·주일교제 오후)만 */
        var yg = el('div', '', undefined, 'ch-tchr-ycal');
        var today = fmt(new Date());
        for (var mo = 0; mo < 12; mo++) {
          var mc = el('div', '', undefined, 'ch-tchr-mo');
          var mh = el('div', '', undefined, 'ch-tchr-mo-h');
          mh.appendChild(el('span', '', (mo + 1) + '월'));
          mc.appendChild(mh);
          var row = el('div', '', undefined, 'ch-tchr-days');
          var lastD = new Date(cy, mo + 1, 0).getDate();
          for (var d = 1; d <= lastD; d++) {
            var dt = new Date(cy, mo, d), dow = dt.getDay();
            var k0 = fmt(dt), keys0 = [];
            if (dow === 3) { if (!pview || pview === 'wed') keys0 = [k0]; }
            else if (dow === 0) {
              if (!pview || pview === 'sun') keys0.push(k0);             /* 주일학교 (오전) */
              if (!pview || pview === 'sun_pm') keys0.push(k0 + '_pm'); /* 주일교제 (오후) */
            }
            keys0.forEach(function (k) {
              var ty = slotType(k), isToday = slotDate(k) === today;
              var offD = isOff(k), st2 = offD ? '' : statAt(k, id);
              var cls = 'ch-tchr-dcell', mark = '', tip = slotDate(k) + ' (' + DOW[dow] + ') ' + slotName(k);
              if (offD) { cls += ' off'; mark = '🚫'; tip += ' 교사모임 미진행' + (offWhy(k) ? ' · ' + offWhy(k) : '') + ' (집계 제외)'; }
              else if (st2 === 'p') { cls += ' p'; mark = '✅'; tip += ' 참석'; }
              else if (st2 === 'l') { cls += ' l'; mark = '⏰'; tip += ' 지각' + (reasonAt(k, id) ? ' · ' + reasonAt(k, id) : ''); }
              else if (st2 === 'a') { cls += ' a'; mark = '❌'; tip += ' 결석' + (reasonAt(k, id) ? ' · ' + reasonAt(k, id) : ''); }
              else { tip += ' 미체크'; }
              if (isToday) cls += ' today';
              /* 수정 권한이 있으면 날짜 칸을 누름→그 날 출석체크 (hover·title 로 알린다) */
              var canJ = attPermTid(id) && !!typeOf(slotDate(k));
              if (canJ) { cls += ' jump'; tip += ' — 누르면 이 날 ' + slotName(k) + ' 출석체크로 이동'; }
              var cell = el('div', '', undefined, cls);
              cell.setAttribute('data-key', k);
              cell.title = tip;
              if (canJ) cell.onclick = pjump(k);
              var dd = el('div', '', undefined, 'dc-date');
              dd.appendChild(document.createTextNode(String(d)));
              if (!pview) dd.appendChild(el('span', '', DOW[dow], 'dc-dow ' + (dow === 0 ? 'sun' : 'wed')));
              cell.appendChild(dd);
              if (ty === 'sun' || ty === 'sun_pm') cell.appendChild(el('div', '', ty === 'sun' ? '오전' : '오후', 'dc-sub ' + (ty === 'sun' ? 'am' : 'pm')));
              cell.appendChild(el('div', '', mark, 'dc-mark'));
              row.appendChild(cell);
            });
          }
          mc.appendChild(row);
          yg.appendChild(mc);
        }
        bx.appendChild(yg);
        bx.appendChild(el('div', 'font-size:11px;color:#94a3b8;margin-top:6px;line-height:1.5;', '✅ 참석 · ⏰ 지각 · ❌ 결석 · 🚫 미진행(집계 제외) · 빈칸 미체크 · 파란 테두리 오늘 · 오전=주일학교 · 오후=주일교제' + (pview === 'wed' ? ' — 수요교제(수요일)만' : pview === 'sun_pm' ? ' — 주일교제(주일 오후)만' : pview === 'sun' ? ' — 주일학교(주일 오전)만' : ' — 수요교제·주일학교·주일교제') + (canEdit ? ' · 날짜를 누르면 그 날 출석체크로 이동' : '')));
        if (notes.length) {
          notes.sort(function (x, y) { return x.d < y.d ? 1 : -1; });
          var nb = el('div', 'margin-top:8px;font-size:12.5px;line-height:1.6;color:#334155;');
          nb.appendChild(el('div', 'font-weight:700;color:#475569;font-size:12px;margin-bottom:2px;', '지각 · 결석 · 미진행 (' + cy + '년)'));
          notes.forEach(function (n) {
            var canJ2 = attPermTid(id) && !!slotType(n.d);
            var line = el('div', 'display:flex;flex-wrap:wrap;gap:2px 6px;align-items:baseline;');
            var sn2 = slotName(n.d), sd3 = slotDate(n.d);
            var nd = el('span', 'flex:0 0 auto;font-weight:700;', short(sd3) + '(' + DOW[parse(sd3).getDay()] + ')' + (sn2 ? ' ' + sn2 : ''));
            if (canJ2) { nd.className = 'ch-tchr-dlink'; nd.title = '누르면 ' + nice(sd3) + (sn2 ? ' ' + sn2 : '') + ' 교사 출석체크로 이동'; nd.onclick = pjump(n.d); }
            line.appendChild(nd);
            line.appendChild(el('span', 'flex:1 1 auto;min-width:0;', n.t));
            nb.appendChild(line);
          });
          bx.appendChild(nb);
        } else {
          bx.appendChild(el('div', 'margin-top:8px;font-size:12.5px;color:#94a3b8;', '지각 · 결석 · 미진행 (' + cy + '년): 기록된 사유가 없습니다.'));
        }
        bx.appendChild(el('div', 'margin-top:10px;font-size:11.5px;color:#94a3b8;', '출석률 = (참석+지각) ÷ 대상 모임 · 미진행 날은 분모에서도 빠집니다'));
      }
      paint();
    }

    /* 이 교사 카드가 지금 로그인한 본인인지 (교사 id 연결 또는 이름이 같을 때) */
    function isMe(id, t) {
      if (!user || !t) return false;
      if (user.tid && String(user.tid) === String(id)) return true;
      return !!(C.normName && user.name && t.name && C.normName(user.name) === C.normName(t.name));
    }

    function drawRoster() {
      var ids = sortedIds();
      var allIds = Object.keys(teachers).filter(function (k) { return teachers[k] && teachers[k].name && !C.deletedOn(teachers[k], fmt(new Date())); });
      var kc = allIds.filter(function (k) { return teachers[k].dept === 'kinder'; }).length, ec = allIds.length - kc;
      if (canEdit) {
        var ab = el('button', '', '+ 교사 추가', 'ch-btn primary'); ab.type = 'button'; ab.style.marginBottom = '8px';
        ab.onclick = function () { form(null, { dept: fDept || 'kinder' }); };
        main.appendChild(ab);
      }
      main.appendChild(el('div', 'font-size:13px;color:#475569;font-weight:700;margin-bottom:6px;', '교사 현황 · 전체 ' + allIds.length + '명 (유치부 ' + kc + ' · 초등부 ' + ec + ')' + (fDept ? ' · ' + NAMES[fDept] + '만 보기' : '')));
      var fb = el('div'); main.appendChild(fb);
      if (!ids.length) main.appendChild(el('div', 'color:#94a3b8;padding:10px;', '등록된 교사가 없습니다.'));
      var depts = fDept ? [fDept] : ['kinder', 'elem'];
      depts.forEach(function (dk) {
        var gids = ids.filter(function (id) { return teachers[id].dept === dk; });
        if (!gids.length) return;
        main.appendChild(el('div', '', '🏫 ' + NAMES[dk] + ' (' + gids.length + '명)', 'ch-dep-head ' + dk));
        var grid = el('div', '', undefined, 'ch-tchr-grid');
        gids.forEach(function (id) {
          var t = teachers[id], card = el('div', C.deletedPast(t, ctxDate()) ? 'opacity:.55;filter:grayscale(1);' : '', undefined, 'ch-item ch-tchr-item');
          /* 첫 줄: 이름 + 작은 '선생님' + 부서 배지 + 담당(반/직책) … 오른쪽 끝에 수정·삭제 */
          var head = el('div', '', undefined, 'ch-tchr-head');
          var meta = el('div', '', undefined, 'ch-tchr-meta');
          meta.appendChild(C.nameEl(t.name, 'ch-tchr-nm'));
          meta.appendChild(el('span', '', NAMES[t.dept] || '미지정', 'ch-dep-badge ' + (t.dept === 'elem' ? 'elem' : 'kinder')));
          /* 담당 반: 부서 배지(유치부/초등부)가 바로 앞에 있으니 반 이름은 학년만 ('유치부 3세반' → '3세반') */
          var clsNames = classNamesOf(t, id);
          if (clsNames.length) {
            var roleLab = roleLabelOf(t);
            var grTxt = clsNames.join('·') + (roleLab && clsNames.indexOf(roleLab) < 0 ? '(' + roleLab + ')' : '');
            meta.appendChild(el('span', '', grTxt, 'ch-tchr-gr'));
          }
          else if (t.grade) meta.appendChild(el('span', '', t.grade, 'ch-tchr-gr'));
          /* 고유번호(tk1·te3)는 화면에 쓰지 않는다 — 내부 데이터 키·연결 관리용 */
          head.appendChild(meta);
          if (canEdit) {
            /* 1226-25: 교사모임 수정 권한이 있으면 모든 교사 카드의 인적사항·담당 반을 수정·삭제(비밀번호 확인) */
            var act = el('div', '', undefined, 'ch-tchr-acts');
            var eb = el('button', '', '수정', 'ch-btn sm'); eb.type = 'button'; eb.onclick = function () { form(id, t); };
            var db = el('button', '', '삭제', 'ch-btn sm danger'); db.type = 'button';
            db.onclick = function () { deleteTeacher(id, t); };
            act.appendChild(eb); act.appendChild(db); head.appendChild(act);
          } else if (user && isMe(id, t)) {
            /* 수정 권한이 없는 교사(보기 전용): 자기 카드에만 인적사항 수정 버튼 */
            var actS = el('div', '', undefined, 'ch-tchr-acts ch-tchr-self');
            var ebS = el('button', '', '✏️ 수정', 'ch-btn sm'); ebS.type = 'button'; ebS.id = 'chTchrSelfEdit';
            ebS.title = '내 인적사항 수정 (연락처·특이사항) — 이름·부서·담당 반은 교사모임 수정 권한이 있는 교사만';
            ebS.onclick = function () { selfForm(id, t); };
            actS.appendChild(ebS); head.appendChild(actS);
          }
          card.appendChild(head);
          /* 둘째 줄: 연락처·메모가 있을 때만 */
          if (t.phone || t.note) {
            var sub = el('div', '', undefined, 'ch-tchr-sub');
            if (t.phone) { var pl = el('span', '', undefined, 'ph'); pl.appendChild(document.createTextNode('📞 ')); pl.appendChild(telLinks(t.phone)); sub.appendChild(pl); }
            if (t.note) sub.appendChild(el('div', '', t.note, 'nt'));
            card.appendChild(sub);
          }
          grid.appendChild(card);
        });
        main.appendChild(grid);
      });

      /* 일반 교사 본인 카드: 인적사항(연락처·특이사항)만 고친다 — 이름·부서·담당 반은 잠금 */
      function selfForm(id, rec) {
        fb.textContent = '';
        var box = el('div', '', undefined, 'ch-form ch-self-form');
        box.appendChild(el('div', 'font-weight:700;margin-bottom:4px;', '✏️ 내 인적사항 수정'));
        box.appendChild(el('div', 'font-size:12px;color:#64748b;line-height:1.45;margin-bottom:6px;', '이름·부서·직책·담당 반은 교사모임 수정 권한이 있는 교사만 바꿀 수 있습니다. 연락처와 특이사항을 고쳐 주세요.'));
        var info = el('div', 'font-size:13.5px;color:#334155;margin-bottom:6px;');
        info.appendChild(C.nameEl(rec.name, 'ch-tchr-nm'));
        var infoLab = labelOf(rec, id);
        info.appendChild(document.createTextNode(' · ' + (NAMES[rec.dept] || '미지정') + (infoLab ? ' · ' + infoLab : '')));
        box.appendChild(info);
        box.appendChild(el('label', '', '연락처', 'ch-flabel'));
        var ph = el('input', '', undefined, 'ch-input'); ph.type = 'tel'; ph.value = rec.phone || ''; ph.placeholder = '예: 010-1234-5678';
        box.appendChild(ph);
        box.appendChild(el('label', '', '특이사항 (선택)', 'ch-flabel'));
        var nt = el('input', '', undefined, 'ch-input'); nt.value = rec.note || ''; nt.placeholder = '예: 주일 오후에는 참석이 어렵습니다';
        box.appendChild(nt);
        var act = el('div', 'margin-top:10px;', undefined, 'ch-actions');
        var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button'; sv.id = 'chTchrSelfSave';
        var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button'; cn.onclick = C.guardClose(box, function () { fb.textContent = ''; }).close;
        sv.onclick = function () {
          if (!isMe(id, rec)) { C.alert('내 인적사항만 수정할 수 있습니다.'); return; }
          var next = {}; Object.keys(teachers).forEach(function (k) { next[k] = teachers[k]; });
          next[id] = Object.assign({}, rec, { phone: ph.value.trim(), note: nt.value.trim(), updatedBy: (user && user.name) || '', updatedAt: Date.now() });
          sv.disabled = true;
          persist(next, function () { fb.textContent = ''; load(); }, function () { sv.disabled = false; });
        };
        act.appendChild(sv); act.appendChild(cn); box.appendChild(act); fb.appendChild(box);
        try { box.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }

      function form(id, rec) {
        fb.textContent = '';
        var box = el('div', '', undefined, 'ch-form'), fv = {};
        box.appendChild(el('div', 'font-weight:700;margin-bottom:6px;', id ? '교사 수정' : '교사 추가'));
        box.appendChild(el('label', '', '부서', 'ch-flabel'));
        var sel = el('select', '', undefined, 'ch-input');
        [['kinder', '유치부'], ['elem', '초등부']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; sel.appendChild(op); });
        sel.value = rec.dept === 'elem' ? 'elem' : 'kinder'; fv.dept = sel; box.appendChild(sel);
        /* 담당 반(복수) — 반을 고르면 권한(달란트 지급 포함)이 그 반 학생에게 자동으로 붙는다.
           반마다 정교사/부교사/보조교사를 고를 수 있고, 옛 grade 글자의 (정)/(부) 표기가 초기값이 된다 */
        var cList = C.cls ? C.cls.list(classes, rec.dept === 'elem' ? 'elem' : 'kinder') : [];
        var cChecks = [];
        if (cList.length) {
          box.appendChild(el('label', '', '담당 반 (여러 개 선택 가능) · 반마다 정/부 선택', 'ch-flabel'));
          var cw = el('div', 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;');
          var curCids = id ? C.cls.teacherClassIds(classes, rec, id) : [];
          cList.forEach(function (c) {
            var wrap = el('div', 'display:flex;align-items:center;gap:4px;font-size:13px;border:1px solid #e2e8f0;border-radius:8px;padding:4px 6px;');
            var lab = el('label', 'display:flex;align-items:center;gap:4px;cursor:pointer;');
            var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = curCids.indexOf(c.cid) >= 0;
            cb.style.cssText = 'width:15px;height:15px;margin:0;';
            lab.appendChild(cb); lab.appendChild(el('span', '', C.cls.shortName(c)));
            var rsel = el('select', 'width:92px;height:30px;margin:0;padding:0 2px;font-size:12px;flex:0 0 auto;', undefined, 'ch-input ch-cls-role-sel');
            [['', '미지정'], ['정', '정교사'], ['부', '부교사'], ['보조', '보조교사']].forEach(function (o) {
              var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; rsel.appendChild(op);
            });
            rsel.value = C.cls.classRoleOf(classes, rec, c.cid);
            rsel.disabled = !cb.checked;
            rsel.title = C.cls.shortName(c) + '에서 이 교사의 역할';
            cb.onchange = function () { rsel.disabled = !cb.checked; };
            wrap.appendChild(lab); wrap.appendChild(rsel);
            cw.appendChild(wrap); cChecks.push({ cid: c.cid, cb: cb, rsel: rsel });
          });
          box.appendChild(cw);
        }
        [['grade', '직책·기타 (예: 주임, 교무)'], ['name', '이름'], ['phone', '연락처'], ['note', '메모 (선택)']].forEach(function (c) {
          box.appendChild(el('label', '', c[1], 'ch-flabel'));
          var i = el('input', '', undefined, 'ch-input'); i.type = c[0] === 'phone' ? 'tel' : 'text'; i.value = rec[c[0]] || '';
          fv[c[0]] = i; box.appendChild(i);
        });
        var act = el('div', 'margin-top:10px;', undefined, 'ch-actions');
        var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
        var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button'; cn.onclick = C.guardClose(box, function () { fb.textContent = ''; }).close;
        sv.onclick = function () {
          if (!canEdit) { C.alert('교사 명단은 교사모임 수정 권한이 있는 교사만 수정할 수 있습니다.'); return; }
          var out = { dept: fv.dept.value === 'elem' ? 'elem' : 'kinder', grade: fv.grade.value.trim(), name: fv.name.value.trim(), phone: fv.phone.value.trim(), note: fv.note.value.trim(), updatedBy: user.name, updatedAt: Date.now() };
          if (!out.name) { C.alert('이름을 입력하세요.'); return; }
          if (cChecks.length) {
            out.cids = cChecks.filter(function (x) { return x.cb.checked; }).map(function (x) { return x.cid; });
            out.cidsSet = true;   /* 담당 반을 직접 골랐으니 예전 grade 글자로 반이 되살아나지 않는다 */
            /* 반별 정/부 선택값 — 체크한 반만 저장한다('' = 미지정으로 정함, 옛 표기가 되살아나지 않게) */
            out.classRoles = {};
            cChecks.forEach(function (x) { if (x.cb.checked) out.classRoles[x.cid] = x.rsel.value; });
          } else if (id) {
            /* 반 목록을 못 불러온 경우: 기존 담당 반과 정/부 선택값을 그대로 둔다 */
            out.cids = Array.isArray(rec.cids) ? rec.cids.slice() : null;
            out.cidsSet = rec.cidsSet === true || Array.isArray(rec.cids);
            out.classRoles = C.cls ? C.cls.normClassRoles(rec.classRoles) : (rec.classRoles || {});
          }
          var next = {}; Object.keys(teachers).forEach(function (k) { next[k] = teachers[k]; });
          var nid = id || ('t' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
          next[nid] = out;
          sv.disabled = true;
          persist(next, function () {
            /* 반의 담당 교사 목록(teacherTids)도 같이 맞춘다 — 체크를 뺀 교사가 반에 남지 않게 */
            (C.syncClassTeachers ? C.syncClassTeachers([nid]) : Promise.resolve([])).then(function () { draw(); }, function () { draw(); });
          }, function () { sv.disabled = false; });
        };
        act.appendChild(sv); act.appendChild(cn); box.appendChild(act); fb.appendChild(box);
        box.scrollIntoView({ block: 'nearest' });
      }
    }

    /* ======================= 교제록 (church_teacher_fellowship) =======================
       유치부/초등부 교제 기록. 목록 카드는 기본 접힘 → 누르면 펼침(참석 교사·본문·수정/삭제).
       1226-25: 작성·수정·삭제는 교사모임 수정 권한(featEdit 'teacher')이 있으면 남이 쓴 글까지 가능.
       수정 저장 시 원작성자(author·authorKey·createdAt)는 그대로 보존한다. */
    function fellowCanWrite() { return !!(user && C.featEdit && C.featEdit(user, 'teacher')); }
    function fellowCanEditEntry(e) {
      return !!(e && fellowCanWrite());
    }
    function fellowDay(s) {
      var v = String(s || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
      return v + '(' + DOW[parse(v).getDay()] + ')';
    }
    function fellowTs(ms) {
      if (!ms) return '';
      var d = new Date(ms); if (isNaN(d.getTime())) return '';
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    function fellowMeetType(e) {
      if (e && (e.meetingType === 'wed' || e.meetingType === 'sun')) return e.meetingType;
      return e && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? typeOf(e.date) : '';
    }
    function fellowMeetLabel(e) {
      var mt = fellowMeetType(e);
      return mt === 'wed' ? '수요 교사모임' : mt === 'sun' ? '주일 교사모임' : '';
    }
    /* 제목은 선택 입력 — 비어 있으면 모임 종류로 대신 표시한다 */
    function fellowTitle(e) {
      var t = String((e && e.title) || '').trim();
      if (t) return t;
      var ml = fellowMeetLabel(e);
      return ml ? ml + ' 교제록' : '교제록';
    }
    function fellowPool(dept) {
      return Object.keys(teachers).filter(function (id) {
        var t = teachers[id]; return t && t.name && t.dept === dept && !C.deletedOn(t, fmt(new Date()));
      }).sort(function (a, b) {
        var x = teachers[a], y = teachers[b];
        return labelOf(x, a).localeCompare(labelOf(y, b), 'ko', { numeric: true }) || String(x.name).localeCompare(String(y.name), 'ko');
      });
    }
    function fellowFiltered(dept) {
      var q = String(fq[dept] || '').trim().toLowerCase();
      return Object.keys(fellow).filter(function (id) { var e = fellow[id]; return e && (e.dept === 'elem' ? 'elem' : 'kinder') === dept && (!fMeet || fellowMeetType(e) === fMeet); })
        .map(function (id) { var o = { id: id }; Object.keys(fellow[id] || {}).forEach(function (k) { o[k] = fellow[id][k]; }); return o; })
        .filter(function (e) {
          if (!q) return true;
          var names = (Array.isArray(e.attendees) ? e.attendees : []).map(function (tid) { return teachers[tid] && teachers[tid].name ? teachers[tid].name : ''; });
          /* 1226-27: 리치 HTML 로 저장된 본문도 태그가 아니라 본문 글자로 검색되게 C.rich.toText 로 평문 변환 */
          var bodyTxt = C.rich ? C.rich.toText(e.content || '') : e.content;
          var hay = [e.title, bodyTxt, names.join(' '), e.author, fellowMeetLabel(e)].join(' ').toLowerCase();
          return hay.indexOf(q) >= 0;
        })
        .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || ((b.createdAt || 0) - (a.createdAt || 0)); });
    }
    var fellowListBox = null;
    function toggleFellowCard(card, id, sum) {
      var open = !card.classList.contains('open');
      if (open) fellowOpen[id] = true; else delete fellowOpen[id];
      var det = card.querySelector('.ch-tf-detail');
      if (det) det.hidden = !open;
      card.classList.toggle('open', open); card.classList.toggle('collapsed', !open);
      if (sum) sum.setAttribute('aria-expanded', open ? 'true' : 'false');
      var ch = card.querySelector('.ch-tf-chev'); if (ch) ch.textContent = open ? '▴' : '▾';
    }
    function fellowCard(e) {
      var open = !!fellowOpen[e.id];
      var card = el('div', '', undefined, 'ch-tf-card dept-' + (e.dept === 'elem' ? 'elem' : 'kinder') + ' ' + (open ? 'open' : 'collapsed'));
      card.setAttribute('data-fid', e.id);
      var atts = []; (Array.isArray(e.attendees) ? e.attendees : []).forEach(function (tid) { if (tid && atts.indexOf(tid) < 0) atts.push(tid); }); /* 참석자 중복 표시 방지 */
      var sum = el('button', '', undefined, 'ch-tf-sum'); sum.type = 'button';
      sum.setAttribute('aria-expanded', open ? 'true' : 'false');
      var sm = el('span', '', undefined, 'ch-tf-sum-main');
      var top = el('span', '', undefined, 'ch-tf-sum-top');
      top.appendChild(el('span', '', fellowTitle(e), 'ch-tf-title'));
      var dk = e.dept === 'elem' ? 'elem' : 'kinder';
      top.appendChild(el('span', '', NAMES[dk], 'ch-dep-badge ' + dk));
      var mt = fellowMeetType(e);
      if (mt) top.appendChild(el('span', '', fellowMeetLabel(e), 'ch-tf-meet-badge ' + mt));
      sm.appendChild(top);
      var line = el('span', '', undefined, 'ch-tf-sumline');
      line.appendChild(el('span', '', fellowDay(e.date), 'ch-tf-date'));
      line.appendChild(el('span', '', '👤 ' + atts.length + '명', 'ch-tf-cnt'));
      if (e.author) line.appendChild(el('span', '', '· ' + e.author, 'ch-tf-author'));
      sm.appendChild(line);
      sum.appendChild(sm);
      sum.appendChild(el('span', '', open ? '▴' : '▾', 'ch-tf-chev'));
      sum.onclick = function () { toggleFellowCard(card, e.id, sum); };
      card.appendChild(sum);

      var det = el('div', '', undefined, 'ch-tf-detail'); det.hidden = !open;
      var ab = el('div', '', undefined, 'ch-tf-atts');
      if (atts.length) {
        ab.appendChild(el('span', 'font-size:12px;color:#64748b;font-weight:700;flex:0 0 auto;', '참석 ' + atts.length + '명'));
        atts.forEach(function (tid) {
          var t = teachers[tid];
          ab.appendChild(el('span', '', '👤 ' + (t && t.name ? t.name : tid), 'ch-tf-atchip'));
        });
      } else ab.appendChild(el('span', 'font-size:12.5px;color:#94a3b8;', '참석 교사 기록 없음'));
      det.appendChild(ab);
      /* 1226-27: 리치 본문(굵게·형광펜·글자색·크기·구분선·체크박스)은 sanitize 한 HTML 로 표시.
         기존 평문은 그대로 이스케이프해 pre-wrap 으로 보여 준다(호환 100%). */
      if (e.content) {
        var rawBody = String(e.content);
        var richBody = !!(C.rich && C.rich.isRich(rawBody));
        var bodyEl = el('div', '', undefined, 'ch-tf-body' + (richBody ? ' rt-rich' : ''));
        bodyEl.innerHTML = C.rich ? C.rich.html(rawBody) : C.esc(rawBody);
        det.appendChild(bodyEl);
      }
      var foot = el('div', '', undefined, 'ch-tf-foot');
      var meta = []; /* 작성자는 위 요약줄에만 — 아래에서 또 나오지 않게 */
      if (e.updatedAt) meta.push('수정 ' + fellowTs(e.updatedAt));
      else if (e.createdAt) meta.push(fellowTs(e.createdAt));
      foot.appendChild(el('span', '', meta.join(' · '), 'ch-tf-meta'));
      /* 1226-26: 🔗 공유 — 읽기 권한만 있는 사용자도 모든 열람자에게 표시 (DB 쓰기 없음) */
      var acts = el('span', '', undefined, 'ch-tf-acts');
      var shb = el('button', '', '🔗 공유', 'ch-btn sm ch-tf-share'); shb.type = 'button';
      shb.setAttribute('aria-label', '교제록 공유');
      shb.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); openFellowShare(e); };
      acts.appendChild(shb);
      if (fellowCanEditEntry(e)) {
        var eb = el('button', '', '✏️ 수정', 'ch-btn sm'); eb.type = 'button';
        eb.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); openFellowForm(e.id); };
        var db = el('button', '', '🗑 삭제', 'ch-btn sm danger'); db.type = 'button';
        db.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); deleteFellow(e.id); };
        acts.appendChild(eb); acts.appendChild(db);
      }
      foot.appendChild(acts);
      det.appendChild(foot);
      card.appendChild(det);
      return card;
    }
    /* 1226-26: 교제록 카드 공유 — 부서 · 모임 유형 · 날짜 · 제목 · 참석 교사(이름/명수) · 본문 · 작성자 + 딥링크.
       딥링크: ?tab=teachers&div=<kinder|elem>&sub=fellow&id=<교제록 id> → 열면 교제록 탭 · 그 부서 · 그 카드 자동 펼침 */
    function fellowShareInfo(e) {
      var fd = e.dept === 'elem' ? 'elem' : 'kinder';
      var url = C.shareUrl ? C.shareUrl('teachers', { div: fd, sub: 'fellow', id: e.id }) : '';
      var atts = [];
      (Array.isArray(e.attendees) ? e.attendees : []).forEach(function (tid) { if (tid && atts.indexOf(tid) < 0) atts.push(tid); });
      var names = atts.map(function (tid) { return (teachers[tid] && teachers[tid].name) ? teachers[tid].name : tid; });
      var mt = fellowMeetLabel(e);
      /* 1226-28: 맨 위 「📖 부서 교제록 · 모임유형」 줄은 공유 미리보기·카드와 중복되어 뺀다 — 📅 날짜 줄부터만 */
      var lines = [];
      lines.push('📅 ' + (e.date ? nice(e.date) : ''));
      lines.push('📌 ' + fellowTitle(e));
      lines.push('👥 ' + (atts.length ? '참석 ' + atts.length + '명 — ' + names.join(', ') : '참석 교사 기록 없음'));
      /* 1226-27: 공유 문구는 항상 깔끔한 평문 — 리치 HTML 은 C.rich.toText(☐/☑ · • · 1. · ────────)로 벗긴다 */
      var content = String(C.rich ? C.rich.toText(e.content == null ? '' : e.content) : (e.content == null ? '' : e.content)).trim();
      if (content) { lines.push(''); lines.push('💬 ' + content); }
      if (e.author) { lines.push(''); lines.push('✍️ 작성자 ' + e.author); }
      lines.push('', '🔗 앱에서 보기', url);
      return {
        url: url,
        text: lines.join('\n'),
        title: '광양교회 ' + NAMES[fd] + ' 교제록 · ' + fellowTitle(e),
        noPreview: true   /* 1226-28: 모달 상단 요약 상자도 본문(날짜·제목·참석)과 중복이라 숨긴다 */
      };
    }
    function openFellowShare(e) {
      var info = fellowShareInfo(e);
      C.lastShareInfo = info;
      if (C.openShareText) C.openShareText(info);
      return info;
    }
    C._fellowShareInfo = fellowShareInfo;
    function renderFellowList() {
      if (!fellowListBox || !C.alive(main)) return;
      fellowListBox.textContent = '';
      var list = fellowFiltered(fDiv), q = String(fq[fDiv] || '').trim() || fMeet;
      if (!list.length) {
        fellowListBox.appendChild(el('div', 'padding:16px 8px;text-align:center;color:#94a3b8;font-size:13.5px;line-height:1.5;',
          q ? '검색 조건에 맞는 교제록이 없습니다.' : '아직 ' + NAMES[fDiv] + ' 교제록이 없습니다.' + (fellowCanWrite() ? ' 「+ 새 기록」으로 첫 교제를 남겨 보세요.' : '')));
        return;
      }
      list.forEach(function (e) { fellowListBox.appendChild(fellowCard(e)); });
      /* 1226-26: 공유 딥링크로 들어온 카드로 스크롤 + 잠깐 강조 */
      if (fellowFocusId) {
        var fc = null;
        [].forEach.call(fellowListBox.querySelectorAll('.ch-tf-card[data-fid]'), function (x) { if (x.getAttribute('data-fid') === fellowFocusId) fc = x; });
        if (fc) {
          fc.classList.add('ch-ev-flash');
          try { fc.scrollIntoView({ block: 'center' }); } catch (er) {}
          (function (c) { setTimeout(function () { if (c.parentNode) c.classList.remove('ch-ev-flash'); }, 2000); })(fc);
          try { sessionStorage.setItem('church_tf_dl_done', fellowFocusId); } catch (er) {}
          fellowFocusId = '';
        }
      }
    }
    function drawFellow() {
      fellowListBox = el('div', '', undefined, 'ch-tf-list');
      main.appendChild(fellowListBox);
      renderFellowList();
    }
    async function deleteFellow(id) {
      var e = fellow[id];
      if (!fellowCanEditEntry(e)) { C.alert('교제록 삭제는 교사모임 수정 권한이 있는 교사만 할 수 있습니다.'); return; }
      if (!(await C.confirm('교제록 「' + fellowTitle(e) + '」을(를) 삭제할까요?\n삭제하면 되돌릴 수 없습니다.'))) return;
      req(FP + '/' + id, 'DELETE').then(function () {
        delete fellow[id]; delete fellowOpen[id];
        C.cacheSet(FP, fellow);
        if (tab === 'fellow') draw();
      }).catch(function (err) { C.alert('삭제 실패: ' + err.message); });
    }
    /* 교제록 추가/수정 폼 모달 — window.MH 등록: 뒤로가기(popstate)면 이 팝업만 닫힌다 */
    function openFellowForm(id) {
      if (!fellowCanWrite()) { C.alert('교제록 작성·수정은 수정 권한이 있는 교사만 할 수 있습니다.'); return; }
      var orig = id && fellow[id] ? fellow[id] : null;
      if (id && !orig) return;
      if (orig && !fellowCanEditEntry(orig)) { C.alert('교제록 수정은 교사모임 수정 권한이 있는 교사만 할 수 있습니다.'); return; }
      var fd = orig ? (orig.dept === 'elem' ? 'elem' : 'kinder') : fDiv;
      var fm = orig ? (fellowMeetType(orig) || defaultDay(orig.date || fmt(new Date()))) : (fMeet || defaultDay());
      var meetTouched = !!(orig && (orig.meetingType === 'wed' || orig.meetingType === 'sun'));
      var sel = []; (orig && Array.isArray(orig.attendees) ? orig.attendees : []).forEach(function (tid) { if (tid && sel.indexOf(tid) < 0) sel.push(tid); });
      var ov = el('div', '', undefined, 'ch-modal-ov ch-tf-ov');
      var bx = el('div', '', undefined, 'ch-tf-form dept-' + fd); ov.appendChild(bx);
      function closeNow() { if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.remove(); }
      var guard = C.guardClose(bx, closeNow);
      ov.onclick = function (ev) { if (ev.target === ov) guard.close(); };
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, guard.close);

      var hd = el('div', '', undefined, 'ch-tf-form-hd');
      hd.appendChild(el('div', 'flex:1;min-width:0;font-weight:800;font-size:16px;color:#1e293b;', orig ? '✏️ 교제록 수정' : '➕ 새 교제록'));
      bx.appendChild(hd);

      var row1 = el('div', '', undefined, 'ch-tf-frow');
      var c1 = el('label', '', undefined, 'ch-tf-fl');
      c1.appendChild(el('span', '', '날짜', 'ch-flabel'));
      var dateInp = el('input', '', undefined, 'ch-input'); dateInp.type = 'date'; dateInp.id = 'chTfDate';
      dateInp.value = (orig && /^\d{4}-\d{2}-\d{2}$/.test(orig.date || '')) ? orig.date : fmt(new Date());
      c1.appendChild(dateInp);
      var c2 = el('label', '', undefined, 'ch-tf-fl');
      c2.appendChild(el('span', '', '부서', 'ch-flabel'));
      var deptSel = el('select', '', undefined, 'ch-input'); deptSel.id = 'chTfDept';
      [['kinder', '🐥 유치부'], ['elem', '🎒 초등부']].forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; deptSel.appendChild(op); });
      deptSel.value = fd;
      c2.appendChild(deptSel);
      row1.appendChild(c1); row1.appendChild(c2); bx.appendChild(row1);

      var meetWrap = el('label', '', undefined, 'ch-tf-fl');
      meetWrap.appendChild(el('span', '', '모임', 'ch-flabel'));
      var meetSel = el('select', '', undefined, 'ch-input'); meetSel.id = 'chTfMeet';
      [['wed', '수요 교사모임'], ['sun', '주일 교사모임']].forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; meetSel.appendChild(op); });
      meetSel.value = fm;
      meetSel.onchange = function () { fm = meetSel.value === 'sun' ? 'sun' : 'wed'; meetTouched = true; };
      dateInp.onchange = function () {
        if (meetTouched) return;
        var mt2 = typeOf(dateInp.value);
        if (mt2) { fm = mt2; meetSel.value = fm; }
      };
      meetWrap.appendChild(meetSel); bx.appendChild(meetWrap);

      bx.appendChild(el('label', '', '제목 (선택)', 'ch-flabel'));
      var titleInp = el('input', '', undefined, 'ch-input'); titleInp.type = 'text'; titleInp.id = 'chTfTitle';
      titleInp.placeholder = '비워 두면 모임 이름으로 표시됩니다'; titleInp.value = orig ? (orig.title || '') : '';
      bx.appendChild(titleInp);

      var attHead = el('div', '', undefined, 'ch-tf-atthead');
      attHead.appendChild(el('span', 'font-size:12.5px;font-weight:700;color:#475569;flex:1;min-width:0;', '참석 교사'));
      var cnt = el('span', 'font-size:12px;color:#64748b;font-weight:600;', (sel.length) + '명 선택');
      attHead.appendChild(cnt);
      bx.appendChild(attHead);
      var atools = el('div', '', undefined, 'ch-tf-attools');
      var allBtn = el('button', '', '✓ 전체 선택', 'ch-btn sm'); allBtn.type = 'button';
      var noneBtn = el('button', '', '전체 해제', 'ch-btn sm'); noneBtn.type = 'button';
      atools.appendChild(allBtn); atools.appendChild(noneBtn); bx.appendChild(atools);
      var chipsBox = el('div', '', undefined, 'ch-tf-chips'); chipsBox.id = 'chTfChips';
      bx.appendChild(chipsBox);
      function chipIds() {
        var p = fellowPool(fd).slice();
        sel.forEach(function (tid) { if (p.indexOf(tid) < 0) p.push(tid); });
        return p;
      }
      function renderChips() {
        chipsBox.textContent = '';
        var ids = chipIds();
        ids.forEach(function (tid) {
          var t = teachers[tid], on = sel.indexOf(tid) >= 0;
          var b = el('button', '', (on ? '✓ ' : '') + (t && t.name ? t.name : tid), 'ch-tf-chip' + (on ? ' on' : '')); b.type = 'button';
          b.setAttribute('data-tid', tid); b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.onclick = function () { var i = sel.indexOf(tid); if (i >= 0) sel.splice(i, 1); else sel.push(tid); renderChips(); };
          chipsBox.appendChild(b);
        });
        if (!ids.length) chipsBox.appendChild(el('div', 'font-size:12.5px;color:#94a3b8;padding:4px;', NAMES[fd] + '에 등록된 교사가 없습니다.'));
        cnt.textContent = sel.length + '명 선택';
      }
      allBtn.onclick = function () { sel = chipIds(); renderChips(); };
      noneBtn.onclick = function () { sel = []; renderChips(); };
      deptSel.onchange = function () {
        fd = deptSel.value === 'elem' ? 'elem' : 'kinder'; bx.className = 'ch-tf-form dept-' + fd;
        sel = sel.filter(function (tid) { return teachers[tid] && teachers[tid].dept === fd; });
        renderChips();
      };
      renderChips();

      bx.appendChild(el('label', '', '본문 (나눔 · 기도제목)', 'ch-flabel'));
      /* 1226-26: 본문 입력칸을 크게(폰 12줄 이상, PC는 CSS 로 더 넓고 높게) — 입력하는 대로 높이가 자동으로 늘어긴다 */
      /* 1226-27: 삼성 노트(갤럭시 노트) 스타일 편집 툴바 + 리치 텍스트 편집기(contenteditable).
         저장 필드는 기존 church_teacher_fellowship/<id>.content 그대로 — 서식이 없으면 평문(태그 0), 있으면 sanitize 된 HTML. */
      if (C.rich && C.rich.toolbarHtml) bx.insertAdjacentHTML('beforeend', C.rich.toolbarHtml('chTfToolbar'));
      var bodyInp = el('div', '', undefined, 'ch-input ch-tf-textarea rt-editor'); bodyInp.id = 'chTfContent';
      bodyInp.setAttribute('contenteditable', 'true'); bodyInp.setAttribute('role', 'textbox'); bodyInp.setAttribute('aria-multiline', 'true');
      bodyInp.setAttribute('aria-label', '본문 (나눔 · 기도제목)'); bodyInp.setAttribute('data-placeholder', '나눈 이야기, 은혜, 기도제목을 적어 주세요');
      bodyInp.innerHTML = C.rich ? C.rich.editorHtml(orig ? (orig.content || '') : '') : C.esc(orig ? (orig.content || '') : '');
      bx.appendChild(bodyInp);
      if (C.rich && C.rich.attach) C.rich.attach(bodyInp, document.getElementById('chTfToolbar'));
      function autosizeBody() {
        try {
          bodyInp.style.height = 'auto';
          var maxH = Math.max(300, Math.round((window.innerHeight || 800) * 0.62));
          bodyInp.style.height = Math.max(260, Math.min(bodyInp.scrollHeight + 4, maxH)) + 'px';
        } catch (er) {}
      }
      bodyInp.oninput = autosizeBody;
      setTimeout(autosizeBody, 0);

      var act = el('div', '', undefined, 'ch-tf-acts2');
      var cancelB = el('button', '', '취소', 'ch-btn'); cancelB.type = 'button'; cancelB.onclick = function () { guard.close(); };
      var saveB = el('button', '', orig ? '수정 저장' : '저장', 'ch-btn primary'); saveB.type = 'button'; saveB.id = 'chTfSave';
      act.appendChild(cancelB); act.appendChild(saveB); bx.appendChild(act);

      saveB.onclick = function () {
        if (!fellowCanWrite()) { C.alert('교제록 작성·수정은 교사모임 수정 권한이 있는 교사만 할 수 있습니다.'); return; }
        var dv = String(dateInp.value || '').trim(), tv = String(titleInp.value || '').trim(), cv = String(bodyInp.value || '').trim();
        var dm = dv.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!dm || fmt(new Date(+dm[1], +dm[2] - 1, +dm[3])) !== dv) { C.alert('날짜를 선택하세요.'); return; }
        /* 제목은 선택 — 비워도 저장된다 */
        var rid = orig ? id : ('tf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5));
        var rec = {
          dept: fd, meetingType: fm, date: dv, title: tv, attendees: sel.filter(function (tid, i) { return sel.indexOf(tid) === i; }), content: cv,
          author: orig ? (orig.author || '') : ((user && user.name) || ''),
          authorKey: orig ? (orig.authorKey || '') : ((user && user.key) || ''),
          createdAt: orig ? (orig.createdAt || Date.now()) : Date.now()
        };
        if (orig) { rec.updatedAt = Date.now(); rec.updatedBy = (user && user.name) || ''; }
        saveB.disabled = true;
        req(FP + '/' + rid, 'PUT', rec).then(function () {
          fellow[rid] = rec;
          C.cacheSet(FP, fellow);
          fDiv = fd; if (fMeet && fMeet !== fm) fMeet = fm;
          try { sessionStorage.setItem(FELL_DIV_KEY, fDiv); } catch (e) {}
          pushHist();
          closeNow();
          if (tab === 'fellow') draw();
        }).catch(function (err) { C.alert('저장 실패: ' + err.message).then(function () { saveB.disabled = false; }); });
      };
      try { bx.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }

    /* 1224-178: tab-teacher — 메인 메뉴 「교사모임」 카드(#db2777) 띠 색을 화면 위·안 패널에도 적용.
       (이 줄이 body.className 을 통째로 바꾸므로 tab-teacher·ch-tchr-scope 를 여기서 함께 단다) */
    /* 1226-28: 교사모임 탭의 모아보기 탭은 제거 — 기능 모아보기는 주일학교 기능담당자 박스의 📋 팝업(C.openDutyPopup)만 쓴다 */
    function draw() { if (!C.alive(main)) return; body.className = 'ch-card tab-teacher ch-deptscope ch-tchr-scope ' + (fDept === 'kinder' ? 'dept-kinder' : 'dept-elem'); drawTabs(); drawFilter(); main.textContent = ''; if (tab === 'att') drawAtt(); else if (tab === 'stat') drawStat(); else if (tab === 'roster') drawRoster(); else drawFellow(); }

    load();
    /* 1226-28: 주일 담당자표(week·curriculum)도 감시 목록에 넣는다 — 주일 화면에서 담당자를 바꿔도 이 화면이 새로 받는다 */
    C.watch(main, ['church_teachers', 'church_teacher_att', 'church_teacher_absn', 'church_teacher_off', 'church_classes', 'church_teacher_fellowship', 'church_week_elem', 'church_week_kinder', 'church_curriculum'], load, function () { return !!main.querySelector('.ch-form, .ch-tf-form'); });

  };
})();
