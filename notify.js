/* 주일 담당자 선정 알림 (앱 안 알림)
   - 저장 경로: church_notify/<수신자키>/<알림id> = { type:'staff', date, role, dept, name, createdAt, read, by }
   - 수신자키: 연결된 회원이 있으면 회원 key, 없으면 't_' + 교사 tid
   - 푸시(FCM)는 서버가 필요해 범위 밖이다. 수신자가 앱에 들어올 때 팝업으로 보여준다. */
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
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
  function deptCode(name) { return name === '유치부' ? 'kinder' : name === '초등부' ? 'elem' : ''; }

  /* 새로 선정된 담당자에게만 알림 생성. 이름으로 교사를 특정할 수 없으면 만들지 않는다. */
  C.notifyStaff = function (deptName, sunday, newStaff, oldStaff) {
    var old = {};
    (oldStaff || []).forEach(function (s) { if (s) old[norm(s.role) + '|' + norm(s.name)] = 1; });
    var added = (newStaff || []).filter(function (s) {
      return s && s.name && !old[norm(s.role) + '|' + norm(s.name)];
    });
    if (!added.length) return Promise.resolve(0);
    return Promise.all([
      req('church_teachers', 'GET').catch(function () { return null; }),
      req('church_users', 'GET').catch(function () { return null; })
    ]).then(function (vals) {
      var teachers = vals[0] || {}, users = vals[1] || {};
      var div = deptCode(deptName);
      var jobs = [];
      added.forEach(function (s) {
        var matches = Object.keys(teachers).filter(function (tid) {
          var t = teachers[tid];
          return t && norm(t.name) === norm(s.name);
        });
        /* 같은 부서 교사가 있으면 그쪽으로 좁힌다 */
        var inDept = matches.filter(function (tid) { return teachers[tid].dept === div; });
        if (inDept.length) matches = inDept;
        if (matches.length !== 1) return; /* 없거나 동명이인으로 특정 불가 → 알림 없음 */
        var tid = matches[0];
        var memberKeys = Object.keys(users).filter(function (k) { return users[k] && users[k].tid === tid; });
        var rkey = memberKeys.length === 1 ? memberKeys[0] : 't_' + tid;
        var id = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        var me = C.getUser ? C.getUser() : null;
        jobs.push(req(PATH + '/' + encodeURIComponent(rkey) + '/' + id, 'PUT', {
          type: 'staff', date: sunday, role: s.role, dept: deptName, name: s.name,
          createdAt: Date.now(), read: false, by: me ? (me.name || '') : ''
        }).catch(function () { return null; }));
      });
      return Promise.all(jobs).then(function (r) { return r.filter(Boolean).length; });
    }).catch(function () { return 0; });
  };

  /* ---------- 수신자 팝업 ---------- */
  var showing = false;
  function fmtDate(s) {
    var p = String(s || '').split('-');
    if (p.length !== 3) return s || '';
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    var dow = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return (+p[1]) + '월 ' + (+p[2]) + '일(' + dow + ')';
  }
  function showOne(item, rest) {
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
    bw.appendChild(el('h2', '', item.n.dept + ' ' + item.n.role + ' 담당으로 선정되셨어요', 'ch-notice-title'));
    bw.appendChild(el('div', '', fmtDate(item.n.date) + ' 주일 ' + item.n.dept + ' ' + item.n.role + ' 담당입니다. 확인 부탁드려요.', 'ch-notice-content'));
    card.appendChild(bw);
    var ft = el('div', '', undefined, 'ch-notice-foot');
    var acts = el('div', 'display:flex;gap:6px;align-items:stretch;');
    var ok = el('button', '', '✅ 확인했어요', 'ch-notice-ok');
    ok.type = 'button'; ok.style.flex = '1 1 auto';
    ok.onclick = function () {
      if (ok.disabled) return;
      ok.disabled = true;
      req(PATH + '/' + encodeURIComponent(item.rkey) + '/' + encodeURIComponent(item.id), 'PATCH',
        { read: true, readAt: Date.now() })
        .catch(function () { return null; })
        .then(function () {
          if (window.MH) window.MH.close(ov);
          if (ov.parentNode) ov.parentNode.removeChild(ov);
          if (rest.length) showOne(rest[0], rest.slice(1));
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
    if (!u || !u.key || showing) return;
    /* 공지 팝업이 떠 있으면 겹치지 않게 잠시 뒤 다시 시도한다 */
    if (document.getElementById('chNoticeOverlay')) {
      if ((tries || 0) < 10) setTimeout(function () { C.notifyCheck(u, (tries || 0) + 1); }, 1500);
      return;
    }
    var keys = [u.key];
    if (u.tid) keys.push('t_' + u.tid);
    Promise.all(keys.map(function (k) {
      return req(PATH + '/' + encodeURIComponent(k), 'GET')
        .then(function (data) { return { rkey: k, data: data || {} }; })
        .catch(function () { return { rkey: k, data: {} }; });
    })).then(function (res) {
      var items = [];
      res.forEach(function (r) {
        Object.keys(r.data).forEach(function (id) {
          var n = r.data[id];
          if (n && !n.read) items.push({ rkey: r.rkey, id: id, n: n });
        });
      });
      if (!items.length || showing) return;
      items.sort(function (a, b) { return (a.n.createdAt || 0) - (b.n.createdAt || 0); });
      showing = true;
      showOne(items[0], items.slice(1));
    }).catch(function () {});
  };
})();
