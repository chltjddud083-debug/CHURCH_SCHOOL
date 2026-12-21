/* 주일 담당자 알림 (앱 안 알림)
   - 담당자는 미리 정해져 있으므로 저장 시점이 아니라, 다가오는 주일 직전 월요일부터
     그 주일 당일까지 앱에 들어올 때 본인 담당 여부를 확인해 팝업으로 보여준다.
   - 읽음 기록: church_notify/<회원key>/staff_<월요일>_<부서>_<역할> = { ..., read:true }
     역할이 바뀌면 키가 달라져 다시 알린다.
   - 푸시(FCM)는 서버가 필요해 범위 밖이다. */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var PATH = 'church_notify';

  function req(path, method, body) {
    var url = C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : '');
    return fetch(url, {
      method: method, cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('서버 오류 (' + r.status + ')');
      return r.json().catch(function () { return null; });
    });
  }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, '').replace(/선생님$/, ''); }
  function namesOf(s) { return String(s == null ? '' : s).split(/[,·\/&、]+|\s+및\s+/).map(norm).filter(Boolean); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  /* 다가오는 주일이 속한 주의 월요일. 오늘이 일요일이면 6일 전 월요일, 월요일이면 오늘. */
  function mondayKey(today) {
    var x = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return fmt(x);
  }
  function addDays(key, n) { var d = parse(key); d.setDate(d.getDate() + n); return fmt(d); }
  C.notifyDates = { mondayKey: mondayKey, addDays: addDays };

  var DIVS = { kinder: '유치부', elem: '초등부' };
  function divsFor(u) {
    if (u.dept === '유치부') return ['kinder'];
    if (u.dept === '초등부') return ['elem'];
    return ['kinder', 'elem']; /* 유초등부·중고등부·미지정: 양쪽 모두 확인 */
  }
  /* 월요일에 한 번, 수요일에 한 번 더 알린다. 월·화는 'mon', 수~일은 'wed' 기록을 쓴다. */
  function checkpoint(today) {
    return ((today.getDay() + 6) % 7) >= 2 ? 'wed' : 'mon';
  }
  function readId(monday, div, role, cp) {
    return 'staff_' + monday + '_' + cp + '_' + div + '_' + encodeURIComponent(norm(role)).replace(/%/g, '_');
  }

  /* ---------- 팝업 ---------- */
  var showing = false, checking = false;
  function fmtDate(s) {
    var p = String(s || '').split('-');
    if (p.length !== 3) return s || '';
    var d = parse(s);
    var dow = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return (+p[1]) + '월 ' + (+p[2]) + '일(' + dow + ')';
  }
  function showOne(u, item, rest) {
    try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
    var ov = el('div', '', undefined, 'ch-modal-ov');
    ov.id = 'chNotifyOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    var card = el('div', '', undefined, 'ch-notice-card');
    var hd = el('div', '', undefined, 'ch-notice-hd');
    var tag = el('div', '', undefined, 'ch-notice-tag');
    tag.appendChild(el('span', '', '🔔 담당자 알림'));
    hd.appendChild(tag);
    card.appendChild(hd);
    var bw = el('div', '', undefined, 'ch-notice-bodywrap');
    bw.appendChild(el('h2', '', '이번 주일 ' + item.dept + ' ' + item.role + ' 담당입니다', 'ch-notice-title'));
    bw.appendChild(el('div', '', '이번 주일(' + fmtDate(item.date) + ') ' + item.dept + ' ' + item.role + ' 담당입니다. 확인 부탁드려요.', 'ch-notice-content'));
    card.appendChild(bw);
    var ft = el('div', '', undefined, 'ch-notice-foot');
    var acts = el('div', 'display:flex;gap:6px;align-items:stretch;');
    var ok = el('button', '', '✅ 확인했어요', 'ch-notice-ok');
    ok.type = 'button'; ok.style.flex = '1 1 auto';
    ok.onclick = function () {
      if (ok.disabled) return;
      ok.disabled = true;
      req(PATH + '/' + encodeURIComponent(u.key) + '/' + encodeURIComponent(item.id), 'PUT', {
        type: 'staff-week', monday: item.monday, date: item.date, role: item.role,
        dept: item.dept, name: item.name, read: true, readAt: Date.now()
      }).catch(function () { return null; }).then(function () {
        if (window.MH) window.MH.close(ov);
        if (ov.parentNode) ov.parentNode.removeChild(ov);
        if (rest.length) showOne(u, rest[0], rest.slice(1));
        else showing = false;
      });
    };
    var later = el('button', '', '나중에', 'ch-btn sm');
    later.type = 'button'; later.style.flex = '0 0 auto';
    later.onclick = function () {
      if (window.MH) window.MH.close(ov);
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      showing = false;
    };
    acts.appendChild(ok); acts.appendChild(later);
    ft.appendChild(acts);
    card.appendChild(ft);
    ov.appendChild(card);
    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, function () { showing = false; });
  }

  C.notifyCheck = function (u, tries) {
    if (!u || !u.key || showing || checking) return;
    /* 공지 팝업이 떠 있으면 겹치지 않게 잠시 뒤 다시 시도한다 */
    if (document.getElementById('chNoticeOverlay')) {
      if ((tries || 0) < 10) setTimeout(function () { C.notifyCheck(u, (tries || 0) + 1); }, 1500);
      return;
    }
    var monday = mondayKey(new Date());
    var sunday = addDays(monday, 6);
    var divs = divsFor(u);
    checking = true;
    var jobs = divs.map(function (div) {
      return req('church_week_' + div + '/' + monday + '/staff', 'GET')
        .then(function (staff) { return { div: div, staff: Array.isArray(staff) ? staff : [] }; })
        .catch(function () { return { div: div, staff: [] }; });
    });
    jobs.push(req('church_teachers', 'GET').catch(function () { return null; }));
    jobs.push(req(PATH + '/' + encodeURIComponent(u.key), 'GET').catch(function () { return null; }));
    Promise.all(jobs).then(function (res) {
      checking = false;
      var teachers = res[divs.length] || {};
      var reads = res[divs.length + 1] || {};
      var myTeacher = u.tid ? teachers[u.tid] : null;
      var myNames = {};
      if (u.name) myNames[norm(u.name)] = 1;
      if (myTeacher && myTeacher.name) myNames[norm(myTeacher.name)] = 1;
      var items = [];
      divs.forEach(function (div, i) {
        (res[i].staff || []).forEach(function (s) {
          if (!s || !s.name || !s.role || !namesOf(s.name).some(function (n) { return myNames[n]; })) return;
          /* 교사 레코드가 연결돼 있으면 그 교사의 부서와 맞는 담당만 본인 것으로 본다(동명이인 방지).
             부서를 특정할 수 없는 사용자는 양쪽을 모두 확인하므로, 교사 부서가 있으면 그쪽으로 좁힌다. */
          if (myTeacher && myTeacher.dept && myTeacher.dept !== div) return;
          var id = readId(monday, div, s.role, checkpoint(new Date()));
          if (reads[id] && reads[id].read) return;
          items.push({ id: id, monday: monday, date: sunday, div: div, dept: DIVS[div], role: s.role, name: s.name });
        });
      });
      if (!items.length || showing) return;
      if (document.getElementById('chNoticeOverlay')) {
        if ((tries || 0) < 10) setTimeout(function () { C.notifyCheck(u, (tries || 0) + 1); }, 1500);
        return;
      }
      showing = true;
      showOne(u, items[0], items.slice(1));
    }).catch(function () { checking = false; });
  };
})();
