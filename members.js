(function () {
  if (!window.__gateMode) return;
  var C = window.CH, CLS = C.cls;
  var FB = C.FB, PK = C.PK, PLABEL = C.PLABEL;
  var ukey = C.ukey, newSalt = C.newSalt, api = C.api, el = C.el, setSession = C.setSession;
  function hubView() { C.hubView(); }
  var DEPT_LABEL = CLS.LABEL;

  /* 최근 접속일 표시: 오늘이면 "오늘 15:30", 같은 해에는 "12/20", 다른 해에는 "2026.12.20". 기록이 없으면 "접속 기록 없음" */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function lastSeenInfo(ts) {
    var t = (ts == null || ts === '') ? 0 : +ts;
    var d = t > 0 ? new Date(t) : null;
    if (!d || isNaN(d.getTime())) return { short: '접속 기록 없음', full: '최근 접속 기록이 없습니다', none: true };
    var now = new Date(), hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    var sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    var short = sameDay ? ('오늘 ' + hm) : (d.getFullYear() === now.getFullYear() ? ((d.getMonth() + 1) + '/' + d.getDate()) : (d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate()));
    var full = '최근 접속: ' + d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate() + ' ' + hm;
    return { short: short, full: full, none: false };
  }
  C.lastSeenInfo = lastSeenInfo;

  /* 루트 경로 읽기/쓰기 (church_classes · church_stu_* · church_teachers 등) */
  function req(path, method, body) {
    return fetch(FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
  }
  function okSet(uid, val) {
    return fetch(FB + '/church_ok/' + uid + '.json', { method: val === null ? 'DELETE' : 'PUT', body: val === null ? undefined : JSON.stringify(val) })
      .then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); });
  }
  /* 저장 결과 알림 (한 번만, 화면을 가리지 않게) */
  function toast(msg, bad) {
    var t = document.getElementById('chToast');
    if (!t) { t = el('div', '', undefined, 'ch-toast'); t.id = 'chToast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.className = 'ch-toast' + (bad ? ' bad' : '');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.className = 'ch-toast hide'; }, 2400);
  }

  /* 가입 승인 대기 인원 수 — hub 메인 화면의 회원 관리(관리자) 버튼 배지에 쓴다 */
  C.pendingCount = function (p) {
    if (!p || typeof p !== 'object') return 0;
    return Object.keys(p).filter(function (k) { var r = p[k]; return !!r && typeof r === 'object'; }).length;
  };

  /* ================= 가입 승인 ================= */
  /* 기존 회원 기록이 있어도 신청자 uid와 다르면(또는 기존 uid가 없으면) 역할·권한을 상속하지 않는다.
     같은 uid의 본인 재승인일 때만 기존 권한을 유지한다. */
  var PRIV_FIELDS = ['role', 'perms', 'permAdmin', 'scope', 'talentGrades', 'cids', 'myFirst'];
  function approveUserRec(r, ex, uid, tid) {
    var same = !!(ex && ex.uid && ex.uid === uid);
    var urec = Object.assign({ name: r.name, dept: r.dept, role: 'teacher', perms: { elem: 'none', mid: 'none' }, createdAt: r.createdAt || Date.now() }, ex || {});
    if (ex && !same) {
      PRIV_FIELDS.forEach(function (k) { delete urec[k]; });
      urec.role = 'teacher'; urec.perms = { elem: 'none', mid: 'none' }; urec.cids = [];
    }
    delete urec.deletedAt; delete urec.deletedBy;
    urec.name = r.name; urec.dept = r.dept;
    urec.uid = uid; urec.salt = null; urec.hash = null; urec.tid = tid;
    return { urec: urec, same: same, reset: !!(ex && !same) };
  }
  C._approveUserRec = approveUserRec;
  var ROLE_LABEL = { owner: '오너', admin: '관리자', subadmin: '부관리자', teacher: '교사', viewer: '보기 전용' };
  function approveResetWarning(r, ex) {
    var role = ROLE_LABEL[ex.role] || ex.role || '교사';
    var perms = ex.perms ? JSON.stringify(ex.perms) : '없음';
    return '⚠️ 같은 이름의 기존 회원 기록이 있습니다.\n\n'
      + '신청자: ' + (r.name || '') + '\n'
      + '기존 기록 역할: ' + role + '\n'
      + '기존 권한(perms): ' + perms + '\n\n'
      + '기존 기록의 계정(uid)이 신청자와 다르거나 확인할 수 없어, 기존 역할·권한은 물려주지 않고 일반 교사·최소 권한으로 초기화해 승인합니다.\n'
      + '계속 승인할까요?';
  }
  function pendingSection(box, me, classes, teachers) {
    var wrap = el('div', 'margin-bottom:12px;display:none;');
    box.appendChild(wrap);
    var pend = {};
    fetch(FB + '/church_pending.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (p) {
      pend = p || {};
      var ids = Object.keys(pend).filter(function (uid) { return (pend[uid] || {}).status !== 'rejected'; });
      if (!ids.length) return;
      wrap.style.display = 'block';
      wrap.appendChild(el('div', 'font-weight:700;color:#b45309;margin-bottom:6px;', '⏳ 가입 승인 대기 (' + ids.length + '명)'));
      ids.forEach(function (uid) {
        var r = pend[uid] || {};
        var row = el('div', 'padding:8px;border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;margin-bottom:6px;');
        var l1 = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;');
        l1.appendChild(el('span', 'font-weight:700;', r.name || '-'));
        l1.appendChild(el('span', 'font-size:12.5px;color:#64748b;', (r.dept || '미지정')));
        row.appendChild(l1);
        /* 담당 반: 신청한 반을 그대로 두거나, 승인 전에 바꾼다 */
        var sel = el('select', 'margin:6px 0 4px;padding:6px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;max-width:100%;');
        var o0 = document.createElement('option'); o0.value = ''; o0.textContent = '담당 반 — 나중에 지정'; sel.appendChild(o0);
        var pendDept = CLS.deptOf(r.dept);
        CLS.list(classes, pendDept).forEach(function (c) { var o = document.createElement('option'); o.value = c.cid; o.textContent = pendDept ? CLS.shortName(c) : c.name; sel.appendChild(o); });
        var want = (r.cids && r.cids[0]) || CLS.matchGrade(classes, CLS.deptOf(r.dept), r.classLabel || '') || '';
        sel.value = want && sel.querySelector('option[value="' + want + '"]') ? want : '';
        row.appendChild(sel);
        /* 교사 연결: 같은 이름의 '미가입' 교사가 있으면 먼저 후보로 (동명이인은 직접 고른다) */
        var linkedTids = {};
        var linkSel = el('select', 'margin:0 0 4px;padding:6px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;max-width:100%;');
        var oNew = document.createElement('option'); oNew.value = ''; oNew.textContent = '새 교사로 만들기'; linkSel.appendChild(oNew);
        var cand = [];
        Object.keys(teachers || {}).forEach(function (k) {
          var t = teachers[k];
          if (k === '_init' || !t || !t.name) return;
          if (CLS.deptOf(t.dept) !== CLS.deptOf(r.dept)) return;
          if (CLS.normName(t.name) !== CLS.normName(r.name)) return;
          cand.push(k);
        });
        var others = Object.keys(teachers || {}).filter(function (k) {
          var t = teachers[k];
          return k !== '_init' && t && t.name && cand.indexOf(k) < 0 && CLS.deptOf(t.dept) === CLS.deptOf(r.dept);
        });
        cand.forEach(function (k) {
          var o = document.createElement('option'); o.value = k;
          o.textContent = '후보: ' + teachers[k].name + (teachers[k].grade ? ' · ' + teachers[k].grade : '');
          linkSel.appendChild(o);
        });
        others.forEach(function (k) {
          var o = document.createElement('option'); o.value = k; o.textContent = teachers[k].name; linkSel.appendChild(o);
        });
        if (cand.length === 1) linkSel.value = cand[0];
        row.appendChild(linkSel);
        if (cand.length) row.appendChild(el('div', 'font-size:11.5px;color:#92400e;margin:-2px 0 4px;', '미가입 교사 명단에서 먼저 찾았습니다(' + cand.length + '명). 다른 사람이면 위에서 고르세요.'));
        var acts = el('div', 'display:flex;gap:6px;');
        var ok = el('button', '', '승인', 'ch-btn sm primary'); ok.type = 'button';
        var no = el('button', '', '거절', 'ch-btn sm'); no.type = 'button';
        ok.onclick = function () {
          if (!CLS.canAdmin(me)) { toast('권한이 없습니다.', 1); return; }
          ok.disabled = true;
          /* 기존 기록을 먼저 확인해, 권한 초기화 경고에서 취소하면 아무것도 쓰지 않는다 */
          api('/' + r.key, 'GET').then(async function (ex) {
          if (approveUserRec(r, ex, uid, '').reset && !(await C.confirm(approveResetWarning(r, ex)))) { ok.disabled = false; return; }
          var cid = sel.value || '';
          var tid = '', grade = '';
          if (cid && classes[cid]) { grade = CLS.stripDept(classes[cid].name); }
          /* 관리자가 고른 교사(후보 우선). 비어 있으면 새 교사 레코드를 만든다 */
          var rec = linkSel.value && teachers[linkSel.value] ? { tid: linkSel.value, t: teachers[linkSel.value] } : null;
          var job = Promise.resolve();
          if (rec) {
            tid = rec.tid;
            if (cid) job = job.then(function () {
              /* 이미 담당하던 다른 반을 지우지 않고 고른 반을 더한다 */
              var cur = CLS.teacherCids(classes, rec.t).slice();
              if (cur.indexOf(cid) < 0) cur.push(cid);
              return req('church_teachers/' + tid, 'PATCH', { cids: cur, cidsSet: true });
            });
          } else {
            tid = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
            job = job.then(function () {
              return req('church_teachers/' + tid, 'PUT', { tid: tid, dept: CLS.deptOf(r.dept) || 'kinder', name: r.name, grade: grade, phone: '', note: '', cids: cid ? [cid] : [], cidsSet: true });
            });
          }
          if (cid && classes[cid]) {
            job = job.then(function () {
              var tids = (classes[cid].teacherTids || []).slice();
              if (tids.indexOf(tid) < 0) tids.push(tid);
              return req('church_classes/' + cid, 'PATCH', { teacherTids: tids });
            });
          }
          job.then(function () {
            var urec = approveUserRec(r, ex, uid, tid).urec;
            var oldUid = ex && ex.uid && ex.uid !== uid ? ex.uid : '';
            return (oldUid ? okSet(oldUid, null).catch(function () {}) : Promise.resolve())
              .then(function () { return okSet(uid, CLS.okValue(urec, r.key)); })
              .then(function () { return api('/' + r.key, 'PUT', urec); });
          }).then(function () { return fetch(FB + '/church_pending/' + uid + '.json', { method: 'DELETE' }); })
            .then(function () { toast('승인했습니다.'); hubView(); })
            .catch(function (e) { ok.disabled = false; C.alert('실패: ' + e.message); });
          }).catch(function (e) { ok.disabled = false; C.alert('실패: ' + e.message); });
        };
        no.onclick = async function () {
          var reason = await C.prompt((r.name || '') + ' 가입 신청 거절 사유를 적어 주세요.\n신청자가 로그인할 때 이 사유를 보고 재신청할 수 있습니다.');
          if (reason === null) return;
          reason = reason.trim();
          if (!reason) { C.alert('거절 사유를 적어 주세요.'); return; }
          fetch(FB + '/church_pending/' + uid + '.json', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'rejected', reason: reason, rejectedAt: Date.now(), rejectedBy: (me && me.name) || '' }) })
            .then(function (res) { if (!res.ok) throw new Error('서버 오류 (' + res.status + ')'); toast('거절했습니다. 신청자가 사유를 확인할 수 있습니다.'); hubView(); })
            .catch(function (e) { C.alert('실패: ' + e.message); });
        };
        acts.appendChild(C.adminMark(ok)); acts.appendChild(C.adminMark(no)); row.appendChild(acts);
        wrap.appendChild(row);
      });
    }).catch(function () {});
  }

  /* ================= 관리자: 회원 · 권한 ================= */
  var TABS = [['sunday', '주일'], ['event', '행사'], ['student', '학생'], ['teacher', '교사모임'], ['manual', '교사 매뉴얼'], ['elem', '회계(유초)'], ['mid', '중고등부']];
  /* 탭마다 3단: 접근불가 · 보기 · 수정 (저장 값은 예전 그대로 — 회계는 none/view/edit, 나머지는 hide/view/edit) */
  var TAB_LEVELS = [['none', '접근불가'], ['view', '보기'], ['edit', '수정']];
  function isAcctTab(k) { return k === 'elem' || k === 'mid'; }
  function hideVal(k) { return isAcctTab(k) ? 'none' : 'hide'; }
  /* 소속(dept): 회원가입·🔑 내 정보 수정과 같은 값. 이미 쓰던 다른 값이 있으면 목록에 남긴다 */
  var DEPTS = ['유치부', '초등부', '중고등부'];
  function permOf(rec, k) {
    if (k === 'elem' || k === 'mid') { var v = (rec.perms || {})[k]; return v === 'edit' ? 'edit' : v === 'view' ? 'view' : 'none'; }
    var p = (rec.perms || {})[k];
    if (k === 'manual') {
      /* 교사 매뉴얼: 값이 비어 있는 기존 회원은 열람(view) 기본, 관리자는 수정(edit) 기본.
         관리자가 「없음」으로 정하면(hide 또는 none) 막는다 */
      if (p === 'edit' || p === 'view') return p;
      if (p === 'hide' || p === 'none') return 'none';
      return CLS.canAdmin(rec) ? 'edit' : 'view';
    }
    if (p === 'edit' || p === 'view' || p === 'hide') return p;
    if (CLS.canAdmin(rec)) return 'edit';   /* 관리자는 모든 탭이 기본 수정 */
    return (rec.perms || {}).elem === 'edit' ? 'edit' : 'none';
  }
  /* 3단 버튼이 보여 줄 단계: none · view · edit */
  function tabLevel(rec, k) {
    var v = permOf(rec, k);
    return v === 'edit' ? 'edit' : v === 'view' ? 'view' : 'none';
  }

  function membersView(body, me) {
    if (!CLS.canAdmin(me)) { body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 관리자만 볼 수 있습니다.')); return; }
    var all = {}, classes = {}, teachers = {}, dirty = {}, openCards = {}, showDeleted = false;
    function todayStr(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
    var listBox = el('div', '', '불러오는 중...');
    var bar = el('div', '', undefined, 'ch-savebar');
    body.appendChild(listBox); body.appendChild(bar);
    var meRole = CLS.roleOf(me);

    function dirtyCount() {
      /* 바뀐 항목 수: 탭 권한은 탭마다 하나씩 센다(perms 는 한 덩어리로 저장하지만 화면에는 바뀐 탭 수로 보인다) */
      var n = 0;
      Object.keys(dirty).forEach(function (k) {
        var u = dirty[k].u || {}, rec = all[k] || {};
        Object.keys(u).forEach(function (f) {
          if (f !== 'perms') { n++; return; }
          var a = u.perms || {}, b = rec.perms || {};
          Object.keys(a).forEach(function (t) {
            if (t === 'scope') return;
            if (a[t] !== b[t]) n++;
          });
        });
        if (dirty[k].cids) n++;
      });
      return n;
    }
    function paintBar() {
      bar.textContent = '';
      var n = dirtyCount();
      bar.className = 'ch-savebar' + (n ? ' on' : '');
      if (!n) return;
      bar.appendChild(el('span', 'flex:1;font-weight:700;', '변경 사항 ' + n + '건'));
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button'; sv.onclick = save;
      var rv = el('button', '', '되돌리기', 'ch-btn'); rv.type = 'button'; rv.onclick = function () { dirty = {}; draw(); };
      bar.appendChild(C.adminMark(sv)); bar.appendChild(rv);
    }
    function setPending(key, patch) {
      var d = dirty[key] = dirty[key] || {};
      d.u = d.u || {};
      Object.keys(patch).forEach(function (k) { d.u[k] = patch[k]; });
      paintBar(); draw();
    }
    function pend(key, k, cur) {
      var d = dirty[key];
      return (d && d.u && Object.prototype.hasOwnProperty.call(d.u, k)) ? d.u[k] : cur;
    }

    function save() {
      var jobs = [], changedTids = [], selfPatch = null;
      Object.keys(dirty).forEach(function (key) {
        var d = dirty[key];
        if (d.u && Object.keys(d.u).length) {
          var patch = d.u;
          var rec = all[key] || {};
          /* 관리자(오너·부관리자)의 탭 권한을 직접 정했으면 표시해 둔다(permAdmin) — 그때부터는 그 설정을 따른다.
             정하기 전에는 관리자가 모든 탭을 수정할 수 있다. 손대지 않은 탭은 기본값(수정)으로 채워,
             한 탭만 바꿔도 다른 탭(회계 등)이 잠기지 않게 한다 */
          if (patch.perms !== undefined && CLS.canAdmin({ role: patch.role !== undefined ? patch.role : rec.role, name: rec.name })) {
            patch.permAdmin = true;
            var pp = Object.assign({}, patch.perms);
            TABS.forEach(function (t) { if (!(t[0] in pp)) pp[t[0]] = 'edit'; });
            patch.perms = pp;
          }
          if (key === me.key) selfPatch = Object.assign({}, patch);
          jobs.push(function () {
            return api('/' + key, 'PATCH', patch).then(function () {
              if (C.secure && rec.uid && patch.role !== undefined) return okSet(rec.uid, CLS.okValue(Object.assign({}, rec, patch)));
              return null;
            });
          });
        }
        if (d.cids) {
          var cids = d.cids;
          changedTids.push(key);
          jobs.push(function () {
            return req('church_teachers/' + key, 'PATCH', {
              cids: cids.length ? cids : null, cidsSet: true,
              classRoles: CLS.pruneClassRoles(teachers[key], cids)
            });
          });
        }
      });
      if (!jobs.length) return;
      bar.textContent = '저장 중…';
      jobs.reduce(function (p, f) { return p.then(f); }, Promise.resolve()).then(function () {
        return syncClasses(changedTids);
      }).then(function () {
        /* 내 계정을 고쳤으면 세션도 바로 맞춘다 — 다른 탭으로 옮기면 새 권한이 바로 적용된다 */
        if (selfPatch) {
          var merged = Object.assign({}, all[me.key] || {}, selfPatch);
          Object.keys(merged).forEach(function (f) { me[f] = merged[f]; });
          if (C.setSession) C.setSession(me.key, merged);
        }
        dirty = {}; toast('저장되었습니다.'); load();
      }).catch(function (e) {
        paintBar();
        toast('저장 실패: ' + e.message, 1);
      });
    }
    /* 교사의 cids 가 바뀌면 반의 teacherTids 도 맞춘다 (둘이 어긋나지 않게) — 바뀐 교사만 다시 맞춘다 */
    function syncClasses(tids) {
      if (C.syncClassTeachers) return C.syncClassTeachers(tids);
      return Promise.resolve([]);
    }
    function load() {
      /* 받아 둔 값이 있으면 먼저 그리고, 서버 응답이 오면 달라졌을 때만 다시 그린다 */
      C.loadPaths(['church_users', 'church_classes', 'church_teachers'], function (vals) {
        if (!C.alive(listBox)) return;
        all = vals[0] || {}; classes = CLS.norm(vals[1]); teachers = C.normTeachers(vals[2]);
        draw();
      }, function (e) {
        if (!C.alive(listBox)) return;
        if (C.cacheGet('church_users') === undefined) C.retryBox(listBox, e, function () { listBox.textContent = '불러오는 중...'; load(); });
      }, ['church_classes', 'church_teachers']);
    }

    function chip(label, on, disabled, onclick, title) {
      var b = el('button', '', label, 'ch-pchip' + (on ? ' on' : '') + (disabled ? ' off' : ''));
      b.type = 'button'; if (title) b.title = title;
      if (disabled) b.disabled = true; else b.onclick = onclick;
      return b;
    }

    function draw() {
      listBox.textContent = '';
      pendingSection(listBox, me, classes, teachers);
      var keys = Object.keys(all || {}).filter(function(k){return !(all[k]&&all[k].deletedAt);}).sort(function (a, b) { return (all[a].createdAt || 0) - (all[b].createdAt || 0); });
      if (!keys.length) { listBox.appendChild(el('div', 'color:#94a3b8;', '회원이 없습니다.')); paintBar(); return; }
      keys.forEach(function (k) {
        var r = all[k] || {};
        var role = CLS.roleOf(Object.assign({}, r, { role: pend(k, 'role', r.role) }));
        var isOwnerRow = CLS.isOwnerRec(r);
        var isSelf = k === me.key;
        /* 권한·담당 반 설정: 본인 줄은 스스로 정할 수 있다(오너·부관리자).
           역할 변경·계정 관리(비번·삭제)는 예전 위계 그대로 — 오너 계정은 오너만, 부관리자는 일반 교사만, 본인 계정 삭제 불가 */
        var locked = isOwnerRow ? meRole !== 'owner' : (!CLS.canManageUser(me, r) && !isSelf);
        var mgLocked = isSelf || (isOwnerRow ? meRole !== 'owner' : !CLS.canManageUser(me, r));
        var card = el('div', '', undefined, 'ch-mcard');
        var isOpen = !!openCards[k];
        var top = el('div', 'display:flex;align-items:center;gap:5px;flex-wrap:nowrap;cursor:pointer;min-width:0;');
        top.setAttribute('role', 'button');
        top.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        top.title = isOpen ? '권한 설정 접기' : '권한 설정 펼치기';
        top.appendChild(el('span', 'font-weight:800;flex:none;white-space:nowrap;', r.name || '-'));
        if (k === me.key) top.appendChild(el('span', '', '나', 'ch-mdept'));
        var roleLabel = { owner: '👑 오너', subadmin: '부관리자', teacher: '교사', viewer: '보기' }[role] || role;
        var roleEl = el('span', 'font-size:12px;color:#475569;font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', roleLabel + (pend(k, 'dept', r.dept || '') ? ' · ' + pend(k, 'dept', r.dept || '') : ''));
        roleEl.title = roleEl.textContent;
        top.appendChild(roleEl);
        if (dirty[k] || (r.tid && dirty[r.tid])) top.appendChild(el('span', 'flex:none;font-size:11.5px;color:#b45309;font-weight:700;', '변경됨'));
        /* 최근 접속일 — 접혀 있어도 보이는 머리줄에 짧게 표시 (누르면 펼쳐지는 것은 아래 접기/펼치기) */
        var seenInfo = lastSeenInfo(r.lastSeenAt);
        var seenEl = el('span', '', seenInfo.short, 'ch-mseen' + (seenInfo.none ? ' none' : ''));
        seenEl.title = seenInfo.full;
        seenEl.setAttribute('aria-label', seenInfo.full);
        top.appendChild(seenEl);
        top.appendChild(el('span', 'flex:none;font-size:13px;color:#64748b;white-space:nowrap;', isOpen ? '▲ 접기' : '▼ 펼치기'));
        top.onclick = function () { openCards[k] = !openCards[k]; draw(); };
        card.appendChild(top);

        /* 소속(dept) 변경 — 🔑 내 정보 수정·회원가입과 같은 값. 바꾸면 저장 버튼으로 함께 저장된다 */
        var dRow = el('div', 'display:flex;align-items:center;gap:6px;margin-top:5px;');
        dRow.appendChild(el('span', 'font-size:12.5px;color:#334155;font-weight:700;white-space:nowrap;', '소속'));
        var dsel = el('select', 'flex:1 1 auto;min-width:0;height:30px;margin:0;padding:0 6px;font-size:12.5px;', undefined, 'ch-input ch-mdept-sel');
        var curDept = pend(k, 'dept', r.dept || '');
        var dOpts = DEPTS.slice();
        if (curDept && dOpts.indexOf(curDept) < 0) dOpts.push(curDept);
        if (!curDept) dOpts.unshift('');
        dOpts.forEach(function (d) {
          var o = document.createElement('option'); o.value = d; o.textContent = d || '미지정'; dsel.appendChild(o);
        });
        dsel.value = curDept;
        dsel.disabled = locked;
        dsel.onchange = function () { setPending(k, { dept: dsel.value }); };
        dRow.appendChild(dsel);
        card.appendChild(dRow);

        /* 관리자(오너·부관리자)는 권한 요약 한 줄 + 탭 권한 — 관리자도 스스로 탭 권한을 정할 수 있다 */
        var adminRow = role === 'owner' || role === 'subadmin';
        if (adminRow) {
          var sum = role === 'owner'
            ? '👑 오너 · 모든 화면 수정 (계정 보호: 다른 사람은 수정 불가)'
            : '🔧 부관리자 · 모든 화면 수정 + 공지 편집 (오너 계정은 수정 불가)' + (meRole === 'owner' ? ' · 아래에서 교사·보기로 되돌릴 수 있습니다' : '');
          card.appendChild(el('div', 'font-size:12.5px;color:#334155;margin-top:4px;', sum));
        }
        /* 역할 칩: 오너 줄은 표시만 — 부관리자 줄은 오너가 교사·보기 등으로 되돌릴 수 있다 */
        var rr = el('div', 'display:flex;gap:4px;flex-wrap:wrap;margin-top:6px;');
        if (isOwnerRow) rr.style.display = 'none';
        rr.appendChild(chip('👑 오너', role === 'owner', role !== 'owner' || isOwnerRow,
          function () { }, '오너는 최성영 계정 한 명뿐입니다'));
        [['subadmin', '부관리자'], ['teacher', '교사'], ['viewer', '보기']].forEach(function (x) {
          var allowed = !locked && CLS.canSetRole(Object.assign({}, me, { role: pend(me.key, 'role', me.role) }), r, x[0]);
          var why = '';
          if (x[0] === 'subadmin') why = meRole !== 'owner' ? '부관리자 임명은 오너만' : '';
          else if (!allowed && isSelf) why = '본인 역할은 스스로 바꿀 수 없습니다';
          else if (!allowed && meRole === 'subadmin') why = '부관리자는 다른 부관리자를 바꿀 수 없습니다';
          rr.appendChild(chip(x[1], role === x[0], !allowed, function () { setPending(k, { role: x[0] }); }, why));
        });
        card.appendChild(rr);

        /* 탭 권한 줄 — 관리자 줄도 열어 둔다(관리자도 스스로 탭 권한을 정할 수 있다) */
        var tb = el('div', '', undefined, 'ch-permrows');
        TABS.forEach(function (t) {
          var cur = tabLevel(Object.assign({}, r, { perms: pend(k, 'perms', r.perms) }), t[0]);
          var row = el('div', '', undefined, 'ch-permrow');
          row.appendChild(el('span', '', t[1], 'ch-permtab'));
          var seg = el('div', '', undefined, 'ch-permseg');
          TAB_LEVELS.forEach(function (lv) {
            var on = cur === lv[0];
            var b = el('button', '', lv[1], 'ch-pchip ch-permbtn' + (on ? ' on' : '') + (locked ? ' off' : ''));
            b.type = 'button'; b.disabled = !!locked;
            b.title = t[1] + ' 탭 — ' + lv[1];
            b.setAttribute('data-tab', t[0]); b.setAttribute('data-level', lv[0]);
            if (on) b.setAttribute('aria-pressed', 'true');
            b.onclick = function () {
              var p = Object.assign({}, pend(k, 'perms', r.perms || {}));
              p[t[0]] = lv[0] === 'edit' ? 'edit' : lv[0] === 'view' ? 'view' : hideVal(t[0]);
              setPending(k, { perms: p });
            };
            seg.appendChild(b);
          });
          row.appendChild(seg);
          tb.appendChild(row);
        });
        card.appendChild(tb);
        if (isSelf && adminRow) card.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin-top:2px;line-height:1.4;', '관리자는 모든 탭이 기본 「수정」입니다. 본인 탭을 「보기·접근불가」로 바꾸면 그 화면은 수정할 수 없지만, 여기서 언제든 되돌릴 수 있습니다.'));

        /* 담당 반 칩 (교사 연결이 있는 회원) */
        var tid = r.tid && teachers[r.tid] ? r.tid : '';
        if (tid) {
          var t = teachers[tid];
          var curCids = (dirty[tid] && dirty[tid].cids) ? dirty[tid].cids : CLS.teacherCids(classes, t);
          var lab2 = el('div', 'margin-top:6px;font-size:12.5px;color:#334155;display:flex;gap:4px;flex-wrap:wrap;align-items:center;');
          lab2.appendChild(el('span', 'font-weight:700;', '담당 반'));
          var chipDept = CLS.deptOf(r.dept) || CLS.deptOf(t.dept);   /* 유초등부 회원은 두 부서 반 모두 고를 수 있다 */
          CLS.list(classes, chipDept).forEach(function (c) {
            var on = curCids.indexOf(c.cid) >= 0;
            lab2.appendChild(chip(chipDept ? CLS.shortName(c) : c.name, on, locked, function () {
              var d = dirty[tid] = dirty[tid] || {};
              var next = (d.cids || CLS.teacherCids(classes, t)).slice();
              var i = next.indexOf(c.cid);
              if (i >= 0) next.splice(i, 1); else next.push(c.cid);
              d.cids = next;
              dirty[tid].u = dirty[tid].u || {};
              paintBar(); draw();
            }));
          });
          card.appendChild(lab2);
        } else {
          /* 교사 명단과 연결되지 않은 회원 — 교사를 골라 연결하면 담당 반·출석 범위를 줄 수 있다 */
          var tLink = pend(k, 'tid', '');
          var linkRow = el('div', 'margin-top:6px;font-size:12.5px;color:#334155;display:flex;gap:6px;flex-wrap:wrap;align-items:center;');
          linkRow.appendChild(el('span', 'font-weight:700;white-space:nowrap;', '교사 연결'));
          var lsel = el('select', 'flex:1 1 auto;min-width:0;height:30px;margin:0;padding:0 6px;font-size:12.5px;', undefined, 'ch-input ch-mtid-sel');
          var l0 = document.createElement('option'); l0.value = ''; l0.textContent = '연결 안 함'; lsel.appendChild(l0);
          var ldept = CLS.deptOf(r.dept);
          Object.keys(teachers || {}).sort(function (a, b) { return String(teachers[a].name).localeCompare(String(teachers[b].name), 'ko'); }).forEach(function (tt) {
            var t2 = teachers[tt];
            if (tt === '_init' || !t2 || !t2.name || !t2.dept || t2.deletedAt) return;
            if (ldept && t2.dept !== ldept) return;
            var o2 = document.createElement('option'); o2.value = tt;
            o2.textContent = t2.name + (t2.grade ? ' · ' + t2.grade : '');
            lsel.appendChild(o2);
          });
          lsel.value = teachers[tLink] ? tLink : '';
          lsel.disabled = locked;
          lsel.onchange = function () { setPending(k, { tid: lsel.value }); };
          linkRow.appendChild(lsel);
          card.appendChild(linkRow);
          card.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin-top:2px;', '교사를 연결하면 담당 반을 정할 수 있고, 그 반 학생의 달란트를 지급할 수 있습니다.'));
        }

        /* 달란트 지급 권한은 따로 주지 않는다 — 담당 반을 정하면 그 반 학생의 달란트를 지급할 수 있다 */
        if (tid) card.appendChild(el('div', 'font-size:11.5px;color:#64748b;margin-top:3px;', '담당 반 학생의 달란트 지급·수정은 담당 반으로 정해집니다. 정교사/부교사는 반 관리나 교사 현황 수정에서 고릅니다.'));
        /* 관리 버튼 */
        var acts = el('div', 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;');
        var rp = el('button', '', '비번 재설정', 'ch-btn sm'); rp.type = 'button'; rp.disabled = mgLocked;
        rp.onclick = function () { resetPw(k, r); };
        var dl = el('button', '', '삭제', 'ch-btn sm danger'); dl.type = 'button'; dl.disabled = mgLocked || isOwnerRow;
        if (isOwnerRow) dl.title = '오너 계정은 삭제할 수 없습니다';
        else if (isSelf) dl.title = '본인 계정은 이 화면에서 삭제할 수 없습니다';
        dl.onclick = function () {
          if (!C.pwConfirm) { C.confirm((r.name || '') + ' 회원을 삭제할까요?').then(function (ok2) { if (ok2) doDel(); }); return; }
          C.pwConfirm(me, { title: '회원 삭제', text: (r.name || '') + ' 회원을 삭제합니다.\n출석·달란트 기록은 남지만 로그인과 표시가 사라집니다.\n계속하려면 본인 비밀번호를 입력하세요.', okLabel: '확인하고 삭제' })
            .then(function (ok2) { if (ok2) doDel(); });
        };
        function doDel() {
          var td = todayStr();
          /* 계정은 지우지 않고 삭제 날짜를 찍는다 — 관리자 명단의 삭제 계정 보기에서만 보인다.
             연결된 교사(또는 같은 이름 교사)도 함께 삭제 처리해 명단·출석·달란트에서 사라지게 한다 */
          var tids = [];
          if (r.tid && teachers[r.tid]) tids.push(r.tid);
          Object.keys(teachers||{}).forEach(function(tt){ var t2=teachers[tt]; if(t2&&t2.name&&CLS.normName&&CLS.normName(t2.name)===CLS.normName(r.name||'')&&tids.indexOf(tt)<0) tids.push(tt); });
          var jobs = tids.map(function(tt){ return req('church_teachers/'+tt,'PATCH',{deletedAt:td,deletedBy:(me&&me.name)||''}).catch(function(){}); });
          api('/' + k, 'PATCH', { deletedAt: td, deletedBy: (me && me.name) || '' })
            .then(function () { return Promise.all(jobs); })
            .then(function () { return (C.secure && r.uid) ? okSet(r.uid, null).catch(function () {}) : null; })
            .then(function () { dirty = {}; toast('삭제했습니다.'); load(); })
            .catch(function (e) { toast('실패: ' + e.message, 1); });
        }
        acts.appendChild(C.adminMark(rp)); acts.appendChild(C.adminMark(dl));
        card.appendChild(acts);
        /* 계정별 접기: 머리줄 아래 설정 전체를 한 덩어리로 접는다(기본 접힘, 펼친 상태는 재렌더·저장 후에도 유지) */
        var detail = el('div');
        while (card.children.length > 1) detail.appendChild(card.children[1]);
        detail.style.display = isOpen ? '' : 'none';
        card.appendChild(detail);
        listBox.appendChild(card);
      });

      /* 교사 명단: 계정이 연결되지 않은 교사는 '미가입' — 담당 반·출석은 그대로 동작하고, 관리자가 대신 입력한다 */
      var linked = {};
      Object.keys(all || {}).forEach(function (k) { var u2 = all[k]; if (u2 && u2.tid) linked[u2.tid] = u2; });
      var tids = Object.keys(teachers || {}).filter(function (k) { return k !== '_init' && teachers[k] && teachers[k].name && !teachers[k].deletedAt; });
      if (tids.length) {
        var sec = el('div', 'margin-top:12px;border-top:1px solid #e2e8f0;padding-top:8px;');
        sec.appendChild(el('div', 'font-weight:700;font-size:13px;margin-bottom:4px;', '👩‍🏫 교사 명단 (' + tids.length + '명)'));
        tids.forEach(function (tid) {
          var t = teachers[tid], u2 = linked[tid];
          var row = el('div', 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:3px 0;font-size:12.5px;');
          row.appendChild(el('span', 'font-weight:700;', t.name));
          row.appendChild(el('span', '', DEPT_LABEL[CLS.deptOf(t.dept)] || '', 'ch-mdept'));
          var cn = CLS.teacherClassIds(classes, t, tid).map(function (cid) {
            var r = CLS.classRoleOf(classes, t, cid);
            return CLS.nameOf(classes, cid) + (r ? '(' + r + ')' : '');
          }).filter(Boolean);
          if (cn.length) row.appendChild(el('span', 'color:#475569;', cn.join(', ')));
          row.appendChild(u2 ? el('span', '', '가입', 'ch-badge ok') : el('span', '', '미가입', 'ch-badge warn'));
          sec.appendChild(row);
        });
        listBox.appendChild(sec);
      }
      /* 삭제된 계정: 관리자 명단에서만 따로 본다 */
      var delUsers = Object.keys(all||{}).filter(function(k){return all[k]&&all[k].deletedAt;});
      var delTeachers = Object.keys(teachers||{}).filter(function(k){return k!=='_init'&&teachers[k]&&teachers[k].name&&teachers[k].deletedAt;});
      if (delUsers.length || delTeachers.length) {
        var dsec = el('div', 'margin-top:12px;border-top:1px solid #e2e8f0;padding-top:8px;');
        var dtog = el('button', '', (showDeleted?'▲':'▼')+' 🗑 삭제된 계정 ('+(delUsers.length+delTeachers.length)+'건)', 'ch-btn sm'); dtog.type='button';
        dtog.onclick=function(){showDeleted=!showDeleted;draw();};
        dsec.appendChild(dtog);
        if (showDeleted) {
          delUsers.forEach(function(k){ var r2=all[k];
            dsec.appendChild(el('div','padding:3px 0;font-size:12.5px;color:#94a3b8;', (r2.name||'-')+' · 회원 · 삭제 '+(r2.deletedAt||'')+(r2.deletedBy?' · '+r2.deletedBy:''))); });
          delTeachers.forEach(function(k){ var t3=teachers[k];
            dsec.appendChild(el('div','padding:3px 0;font-size:12.5px;color:#94a3b8;', t3.name+' · 교사 · 삭제 '+(t3.deletedAt||'')+(t3.deletedBy?' · '+t3.deletedBy:''))); });
        }
        listBox.appendChild(dsec);
      }
      paintBar();
    }

    async function resetPw(k, r) {
      var np = await C.prompt(r.name + ' 님의 새 비밀번호 (4자 이상)');
      if (!np) return;
      if (np.length < 4) { C.alert('4자 이상이어야 합니다.'); return; }
      if (C.secure) {
        var ver = (r.ver || 0) + 1;
        if (ver > 7) { C.alert('초기화 가능 횟수를 넘었습니다.'); return; }
        FBA.signUp(k, ver, np).then(function (t2) {
          return okSet(t2.uid, CLS.okValue(r, k))
            .then(function () { return r.uid ? okSet(r.uid, null).catch(function () {}) : null; })
            .then(function () { return api('/' + k, 'PATCH', { uid: t2.uid, ver: ver, salt: null, hash: null }); })
            .then(function () { r.uid = t2.uid; r.ver = ver; });
        }).then(function () { C.alert('변경되었습니다. ' + r.name + ' 님은 이 임시 비밀번호로 로그인한 뒤 🔑 버튼으로 바꾸게 하세요.'); })
          .catch(function (e) { C.alert('실패: ' + (e.code || e.message)); });
        return;
      }
      var salt = newSalt();
      api('/' + k, 'PATCH', { salt: salt, hash: sha256(salt + np) }).then(function () { toast('비밀번호를 바꿨습니다.'); })
        .catch(function (e) { toast('실패: ' + e.message, 1); });
    }

    load();
  }

  /* ================= 관리자: 반 관리 ================= */
  function classesView(body, me) {
    if (!CLS.canAdmin(me)) { body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 관리자만 볼 수 있습니다.')); return; }
    var classes = {}, teachers = {}, stu = { kinder: {}, elem: {} };
    var main = el('div', '', '불러오는 중...');
    body.appendChild(main);
    var panel = el('div');

    function load() {
      C.loadPaths(['church_classes', 'church_teachers', 'church_stu_kinder', 'church_stu_elem', 'church_users'], function (vals) {
        if (!C.alive(main)) return;
        classes = CLS.norm(vals[0]); teachers = C.normTeachers(vals[1]);
        stu.kinder = vals[2] || {}; stu.elem = vals[3] || {};
        draw();
      }, function (e) {
        if (!C.alive(main)) return;
        if (C.cacheGet('church_classes') === undefined) C.retryBox(main, e, function () { main.textContent = '불러오는 중...'; load(); });
      });
    }

    function studentsIn(div, cid) {
      return Object.keys(stu[div] || {}).filter(function (id) { var s = stu[div][id]; return s && s.name && !s.deletedAt && CLS.ofStudent(classes, s, div) === cid; });
    }
    function writeClass(cid, patch) {
      var cur = classes[cid] || {};
      var next = Object.assign({}, cur, patch);
      if (!next.name || !next.dept) return Promise.resolve();
      return req('church_classes/' + cid, 'PUT', {
        cid: cid, dept: next.dept, name: next.name, order: next.order == null ? CLS.orderOf(next.name) : next.order,
        teacherTids: next.teacherTids || [], aliases: next.aliases || []
      });
    }

    function draw() {
      main.textContent = '';
      /* ＋ 반 개설 */
      var add = el('div', 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px;');
      var dsel = el('select', 'padding:7px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;');
      [['kinder', '유치부'], ['elem', '초등부']].forEach(function (d) { var o = document.createElement('option'); o.value = d[0]; o.textContent = d[1]; dsel.appendChild(o); });
      var nm = el('input', 'flex:1 1 140px;min-width:0;padding:7px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;');
      nm.placeholder = '반 이름 (예: 3학년, 5세반)';
      var ab = el('button', '', '＋ 반 개설', 'ch-btn sm primary'); ab.type = 'button';
      ab.onclick = function () {
        var name = nm.value.trim(); if (!name) { nm.focus(); return; }
        var div = dsel.value;
        var full = /^(유치부|초등부)/.test(name) ? name : DEPT_LABEL[div] + ' ' + name;
        var exists = Object.keys(classes).some(function (cid) { var c = classes[cid]; return c && c.name === full; });
        if (exists) { toast('같은 이름의 반이 있습니다.', 1); return; }
        var cid = CLS.cidOf(div, full);
        ab.disabled = true;
        writeClass(cid, { dept: div, name: full, order: CLS.orderOf(full), teacherTids: [], aliases: [name] })
          .then(function () { toast('반을 만들었습니다.'); nm.value = ''; return load(); })
          .catch(function (e) { ab.disabled = false; toast('실패: ' + e.message, 1); });
      };
      add.appendChild(dsel); add.appendChild(nm); add.appendChild(C.adminMark(ab));
      main.appendChild(add);
      main.appendChild(panel);

      ['kinder', 'elem'].forEach(function (div) {
        var cs = CLS.list(classes, div);
        main.appendChild(el('div', '', DEPT_LABEL[div] + ' (' + cs.length + '반)', 'ch-dep-head ' + div));
        if (!cs.length) { main.appendChild(el('div', 'color:#94a3b8;font-size:12.5px;padding:2px 4px 8px;', '반이 없습니다.')); return; }
        cs.forEach(function (c) {
          var ids = studentsIn(div, c.cid);
          var tnames = CLS.teachersOf(classes, teachers, c.cid).map(function (x) {
            var r = CLS.classRoleOf(classes, x.t, c.cid);
            return x.t.name + (r ? '(' + r + ')' : '');
          });
          var card = el('div', '', undefined, 'ch-cls-card');
          var head = el('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;');
          head.appendChild(el('div', 'font-weight:800;flex:1;min-width:0;', c.name));
          head.appendChild(el('span', '', '학생 ' + ids.length + '명', 'ch-mdept'));
          card.appendChild(head);
          card.appendChild(el('div', 'font-size:12.5px;color:#475569;margin-top:3px;', '담당 ' + (tnames.length ? tnames.join(', ') : '없음')));
          var acts = el('div', 'display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;');
          var b1 = el('button', '', '학생 배정', 'ch-btn sm'); b1.type = 'button';
          b1.onclick = function () { assignPanel(c, div); };
          var b2 = el('button', '', '담당 교사', 'ch-btn sm'); b2.type = 'button';
          b2.onclick = function () { teacherPanel(c); };
          var b3 = el('button', '', '이름', 'ch-btn sm'); b3.type = 'button';
          b3.onclick = async function () {
            var v = await C.prompt('반 이름', c.name);
            if (!v || !v.trim() || v.trim() === c.name) return;
            var full = /^(유치부|초등부)/.test(v.trim()) ? v.trim() : DEPT_LABEL[c.dept] + ' ' + v.trim();
            writeClass(c.cid, { name: full, order: CLS.orderOf(full) })
              .then(function () { toast('이름을 바꿨습니다.'); return load(); })
              .catch(function (e) { toast('실패: ' + e.message, 1); });
          };
          var b4 = el('button', '', '삭제', 'ch-btn sm danger'); b4.type = 'button';
          b4.onclick = async function () {
            if (!(await C.confirm(c.name + ' 반을 삭제할까요?\n학생은 지워지지 않고 "반 없음"이 됩니다.'))) return;
            var jobs = [req('church_classes/' + c.cid, 'DELETE')];
            ids.forEach(function (id) { jobs.push(req('church_stu_' + div + '/' + id + '/cid', 'PUT', null)); });
            Object.keys(teachers).forEach(function (tid) {
              var t = teachers[tid]; if (!t) return;
              var hasCid = t.cids && t.cids.indexOf(c.cid) >= 0;
              var hasRole = t.classRoles && Object.prototype.hasOwnProperty.call(t.classRoles, c.cid);
              if (!hasCid && !hasRole) return;
              var rest = (t.cids || []).filter(function (x) { return x !== c.cid; });
              jobs.push(req('church_teachers/' + tid, 'PATCH', { cids: rest.length ? rest : null, classRoles: CLS.pruneClassRoles(t, rest) }));
            });
            Promise.all(jobs).then(function () { toast('삭제했습니다.'); panel.textContent = ''; return load(); })
              .catch(function (e) { toast('실패: ' + e.message, 1); });
          };
          acts.appendChild(C.adminMark(b1)); acts.appendChild(C.adminMark(b2)); acts.appendChild(C.adminMark(b3)); acts.appendChild(C.adminMark(b4));
          card.appendChild(acts);
          main.appendChild(card);
        });
      });

      /* 마이그레이션 미리보기 */
      var mig = el('div', 'margin-top:14px;');
      var mb = el('button', '', '🔄 기존 데이터 → 반 만들기 (미리보기)', 'ch-btn sm'); mb.type = 'button';
      mb.onclick = function () { migPanel(); };
      mig.appendChild(C.adminMark(mb));
      main.appendChild(mig);
    }

    /* 학생 배정: 체크한 학생이 이 반으로 (체크 해제 = 반 없음) */
    function assignPanel(c, div) {
      panel.textContent = '';
      var box = el('div', 'border:1px solid #cbd5e1;border-radius:10px;padding:8px;margin:8px 0;background:#f8fafc;');
      box.appendChild(el('div', 'font-weight:700;margin-bottom:6px;', c.name + ' · 학생 배정'));
      var ids = Object.keys(stu[div] || {}).filter(function (id) { return stu[div][id] && stu[div][id].name && !stu[div][id].deletedAt; });
      var checks = [];
      ids.forEach(function (id) {
        var s = stu[div][id], curCid = CLS.ofStudent(classes, s, div);
        var lab = el('label', 'display:flex;align-items:center;gap:6px;padding:3px 0;font-size:13px;');
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = curCid === c.cid;
        cb.style.cssText = 'width:16px;height:16px;margin:0;';
        lab.appendChild(cb);
        lab.appendChild(el('span', 'flex:1;', s.name));
        if (curCid && curCid !== c.cid) lab.appendChild(el('span', '', CLS.nameOf(classes, curCid), 'ch-mdept'));
        box.appendChild(lab);
        checks.push({ id: id, cb: cb, before: curCid });
      });
      var acts = el('div', 'display:flex;gap:6px;margin-top:8px;');
      var sv = el('button', '', '저장', 'ch-btn sm primary'); sv.type = 'button';
      var cn = el('button', '', '닫기', 'ch-btn sm'); cn.type = 'button'; cn.onclick = function () { panel.textContent = ''; };
      sv.onclick = function () {
        var jobs = [];
        checks.forEach(function (x) {
          var want = x.cb.checked ? c.cid : (x.before === c.cid ? null : x.before || null);
          if (x.cb.checked === (x.before === c.cid)) return;
          jobs.push(req('church_stu_' + div + '/' + x.id + '/cid', 'PUT', want));
          if (want) stu[div][x.id].cid = want; else delete stu[div][x.id].cid;
        });
        if (!jobs.length) { panel.textContent = ''; return; }
        sv.disabled = true;
        Promise.all(jobs).then(function () { toast('배정했습니다.'); panel.textContent = ''; return load(); })
          .catch(function (e) { sv.disabled = false; toast('실패: ' + e.message, 1); });
      };
      acts.appendChild(C.adminMark(sv)); acts.appendChild(cn); box.appendChild(acts);
      panel.appendChild(box);
      box.scrollIntoView({ block: 'nearest' });
    }

    /* 담당 교사: 체크한 교사를 이 반 담당으로. 교사마다 이 반의 정교사/부교사/보조교사를 고를 수 있다.
       선택값은 교사 레코드 classRoles[cid] 에 저장되고, 옛 grade 글자('5세반(정)' 등)가 초기값이 된다 */
    function teacherPanel(c) {
      panel.textContent = '';
      var box = el('div', 'border:1px solid #cbd5e1;border-radius:10px;padding:8px;margin:8px 0;background:#f8fafc;');
      box.appendChild(el('div', 'font-weight:700;margin-bottom:6px;', c.name + ' · 담당 교사'));
      var tids = Object.keys(teachers).filter(function (tid) { return tid !== '_init' && teachers[tid] && teachers[tid].name && !teachers[tid].deletedAt && CLS.deptOf(teachers[tid].dept) === c.dept; });
      if (!tids.length) box.appendChild(el('div', 'color:#94a3b8;font-size:12.5px;', '이 부서에 등록된 교사가 없습니다.'));
      var checks = [];
      tids.forEach(function (tid) {
        var t = teachers[tid], cs = CLS.teacherCids(classes, t);
        /* 반의 teacherTids 로만 묶인 옛 교사도 «체크된» 상태로 보여 주고, 체크를 빼면 그 반에서 빠진다 */
        var inTids = (c.teacherTids || []).indexOf(tid) >= 0, inCids = cs.indexOf(c.cid) >= 0, on = inCids || inTids;
        var row = el('div', 'display:flex;align-items:center;gap:6px;padding:5px 0;font-size:13px;border-bottom:1px solid #e2e8f0;');
        var lab = el('label', 'display:flex;align-items:center;gap:6px;flex:1;min-width:0;cursor:pointer;');
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = on;
        cb.style.cssText = 'width:16px;height:16px;margin:0;flex:0 0 auto;';
        lab.appendChild(cb); lab.appendChild(el('span', '', t.name + (t.grade ? ' · ' + t.grade : '')));
        var rsel = el('select', 'width:92px;height:32px;margin:0;padding:0 4px;font-size:12.5px;flex:0 0 auto;', undefined, 'ch-input ch-cls-role-sel');
        [['', '미지정'], ['정', '정교사'], ['부', '부교사'], ['보조', '보조교사']].forEach(function (o) {
          var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; rsel.appendChild(op);
        });
        rsel.value = CLS.classRoleOf(classes, t, c.cid);
        rsel.disabled = !on;
        rsel.title = c.name + '에서 ' + t.name + ' 선생님의 역할';
        cb.onchange = function () { rsel.disabled = !cb.checked; };
        row.appendChild(lab); row.appendChild(rsel);
        box.appendChild(row);
        checks.push({ tid: tid, cb: cb, rsel: rsel, on: on, role: rsel.value, cids: (on && !inCids) ? cs.concat([c.cid]) : cs.slice() });
      });
      var acts = el('div', 'display:flex;gap:6px;margin-top:8px;');
      var sv = el('button', '', '저장', 'ch-btn sm primary'); sv.type = 'button';
      var cn = el('button', '', '닫기', 'ch-btn sm'); cn.type = 'button'; cn.onclick = function () { panel.textContent = ''; };
      sv.onclick = function () {
        var jobs = [];
        checks.forEach(function (x) {
          var roleChanged = x.cb.checked && x.rsel.value !== x.role;
          if (x.cb.checked === x.on && !roleChanged) return;
          var next = x.cids.slice(), i = next.indexOf(c.cid);
          if (x.cb.checked && i < 0) next.push(c.cid);
          if (!x.cb.checked && i >= 0) next.splice(i, 1);
          /* 정/부 선택값: 체크를 빼면 이 반 선택값을 지우고, 체크하면 고른 값을 저장한다('' = 미지정으로 정함) */
          var roles = CLS.pruneClassRoles(teachers[x.tid], next) || {};
          if (x.cb.checked) roles[c.cid] = x.rsel.value;
          jobs.push(req('church_teachers/' + x.tid, 'PATCH', {
            cids: next.length ? next : null, cidsSet: true,
            classRoles: Object.keys(roles).length ? roles : null
          }));
        });
        if (!jobs.length) { panel.textContent = ''; return; }
        /* 반의 담당 교사 목록도 같이 맞춘다 — 체크를 뺀 교사가 이 반에 남지 않게 (목록에 없는 다른 부서 교사는 그대로 둔다) */
        var listed = {};
        checks.forEach(function (x) { listed[x.tid] = 1; });
        var tidsNow = (c.teacherTids || []).filter(function (tid) { return !listed[tid]; })
          .concat(checks.filter(function (x) { return x.cb.checked; }).map(function (x) { return x.tid; }));
        sv.disabled = true;
        Promise.all(jobs).then(function () {
          return req('church_classes/' + c.cid, 'PATCH', { teacherTids: tidsNow.length ? tidsNow : null });
        }).then(function () { toast('저장했습니다.'); panel.textContent = ''; return load(); })
          .catch(function (e) { sv.disabled = false; toast('실패: ' + e.message, 1); });
      };
      acts.appendChild(C.adminMark(sv)); acts.appendChild(cn); box.appendChild(acts);
      panel.appendChild(box);
      box.scrollIntoView({ block: 'nearest' });
    }

    /* 드라이런: 어떤 반이 만들어지고 무엇이 맞지 않는지 보여만 준다 */
    function migPanel() {
      panel.textContent = '';
      var box = el('div', 'border:1px solid #cbd5e1;border-radius:10px;padding:8px;margin:8px 0;background:#f8fafc;');
      box.appendChild(el('div', 'font-weight:700;margin-bottom:6px;', '🔄 마이그레이션 미리보기'));
      api('', 'GET').then(function (users) {
        var plan = C.planMigration({ teachers: teachers, users: users, students: stu }, { ownerName: C.OWNER_NAME });
        box.appendChild(el('div', 'font-size:13px;', '반 ' + plan.stats.classes + '개 (유치부 ' + plan.stats.kinder + ' · 초등부 ' + plan.stats.elem + ') · 학생 ' + plan.stats.students + '명에 반 지정 · 교사 ' + plan.stats.teachers + '명 연결 · 회원 ' + plan.stats.users + '명 교사 연결'));
        plan.classList.forEach(function (c) {
          box.appendChild(el('div', 'font-size:12.5px;color:#334155;margin-top:2px;', '· ' + c.name + ' — 담당 ' + (c.teacherTids.length ? c.teacherTids.length + '명' : '없음')));
        });
        if (plan.mismatches.length) {
          box.appendChild(el('div', 'font-weight:700;margin-top:8px;color:#b45309;', '⚠ 확인 필요 (' + plan.mismatches.length + '건) — 자동으로 합치지 않았습니다'));
          plan.mismatches.forEach(function (m) {
            var s = m.name || m.user || '';
            var d = m.detail || '';
            if (m.grade) d += ' · ' + m.grade;
            if (m.teacher) d += ' · 담당교사 "' + m.teacher + '"';
            box.appendChild(el('div', 'font-size:12.5px;color:#7c2d12;margin-top:2px;', '· ' + s + ' — ' + d));
          });
        }
        if (CLS.roleOf(me) === 'owner') {
          var ap = el('button', '', '이 내용으로 실제 적용', 'ch-btn sm danger'); ap.type = 'button';
          ap.onclick = async function () {
            if (!(await C.confirm('반 ' + plan.stats.classes + '개를 만들고 학생 ' + plan.stats.students + '명 · 교사/회원 연결을 저장할까요?\n(운영 데이터에 실제로 기록됩니다)'))) return;
            ap.disabled = true;
            applyPlan(plan).then(function () { toast('적용했습니다.'); panel.textContent = ''; return load(); })
              .catch(function (e) { ap.disabled = false; toast('실패: ' + e.message, 1); });
          };
          box.appendChild(C.adminMark(ap));
        }
      }).catch(function (e) { box.appendChild(el('div', 'color:#b91c1c;', '실패: ' + e.message)); });
      var cn = el('button', '', '닫기', 'ch-btn sm'); cn.type = 'button'; cn.onclick = function () { panel.textContent = ''; };
      box.appendChild(cn);
      panel.appendChild(box);
      box.scrollIntoView({ block: 'nearest' });
    }
    function applyPlan(plan) {
      var jobs = [];
      Object.keys(plan.classes).forEach(function (cid) { var c = plan.classes[cid]; jobs.push(req('church_classes/' + cid, 'PUT', c)); });
      Object.keys(plan.teacherPatch).forEach(function (tid) { var p = plan.teacherPatch[tid]; jobs.push(req('church_teachers/' + tid + '/cids', 'PUT', p.cids.length ? p.cids : null)); });
      Object.keys(plan.studentPatch).forEach(function (path) { jobs.push(req(path + '/cid', 'PUT', plan.studentPatch[path].cid)); });
      Object.keys(plan.userPatch).forEach(function (uk) { jobs.push(api('/' + uk + '/tid', 'PUT', plan.userPatch[uk].tid)); });
      Object.keys(plan.rolePlan).forEach(function (uk) {
        var p = plan.rolePlan[uk];
        if (p.to !== p.from) jobs.push(api('/' + uk + '/role', 'PUT', p.to));
      });
      return Promise.all(jobs);
    }

    load();
  }

  /* ================= 💾 자동 백업 · 30일 자동 정리 · 복원 (1226-31) =================
     · 관리자가 앱을 열면 오늘(KST YYYY-MM-DD) 백업이 없을 때만 하루 1번 조용히 저장한다.
     · 경로 church_backups/<YYYY-MM-DD> — 2026-12-31 Firebase 콘솔 규칙 확인:
       $other.matches(/^church_/) && auth != null && church_ok/<uid> 존재 → 읽기·쓰기 가능.
       (기존 church_backup/<YYYYMMDD> 구형 백업은 지우지 않고 그대로 둔다)
     · 목록용 메타(용량·생성 시각)는 church_backups/_meta/<YYYY-MM-DD> 에 가볍게 따로 둔다.
     · church_manual_files_data(첨부 본문)·회계 영수증 사진 원본(imageTable)·data:image base64 는 저장하지 않는다.
     · 30일보다 오래된 날짜 키(date < 오늘-30일)만 자동 삭제한다. */
  var BK_ROOT = 'church_backups';
  var BK_KEEP_DAYS = 30;
  var BK_VER = '1226-31';
  var BK_EXCLUDED = [
    'church_manual_files_data',
    'church_budget_system/imageTable',
    'church_budget_system_mid/imageTable',
    'data:image (영수증·첨부 사진 base64)',
    'church_ok', 'church_pending', 'church_log', 'church_feedback', 'church_push_queue',
    'church_notice_read', 'church_sharefmt', 'church_backup', 'church_backups'
  ];
  /* 복원할 때 덮어쓰지 않는 키 — 회원/권한·시스템 기록·대용량 첨부 원본 */
  var BK_SKIP_RESTORE = ['church_users', 'church_ok', 'church_pending', 'church_log', 'church_feedback', 'church_push_queue',
    'church_notice_read', 'church_sharefmt', 'church_backup', 'church_backups', 'church_manual_files_data'];
  var BK_PATHS = (function () {
    var P = [];
    ['kinder', 'elem'].forEach(function (d) {
      ['church_stu_', 'church_att_', 'church_absn_', 'church_off_', 'church_tal_', 'church_taluse_', 'church_talset_', 'church_talper_', 'church_week_'].forEach(function (p) { P.push(p + d); });
    });
    /* 1226-10: 중고등부 학생관리 데이터(church_*_youth)도 백업에 포함 */
    ['church_stu_', 'church_att_', 'church_absn_', 'church_off_', 'church_tal_', 'church_taluse_', 'church_talset_', 'church_record_'].forEach(function (p) { P.push(p + 'youth'); });
    ['church_record_kinder', 'church_record_elem',
      'church_users', 'church_events', 'church_evatt', 'church_teachers', 'church_classes',
      'church_teacher_att', 'church_teacher_absn', 'church_teacher_off', 'church_teacher_fellowship',
      'church_curriculum', 'church_elem_week', 'church_notice',
      'church_manual', 'church_manual_cats', 'church_manual_files_meta', 'church_masters',
      'church_budget_system/state', 'church_budget_system/snapshots',
      'church_budget_system_mid/state', 'church_budget_system_mid/snapshots'
    ].forEach(function (p) { P.push(p); });
    return P;
  })();

  /* KST(UTC+9) 기준 날짜 YYYY-MM-DD — 기기 시간대와 상관없이 같은 날짜가 된다 */
  function bkKstDate(ms) { return new Date((ms == null ? Date.now() : ms) + 9 * 3600000).toISOString().slice(0, 10); }
  function bkCutoff() { return bkKstDate(Date.now() - BK_KEEP_DAYS * 86400000); }
  function bkTime(ts) { try { return new Date((+ts || 0) + 9 * 3600000).toISOString().slice(11, 16); } catch (e) { return ''; } }
  function bkBytes(s) {
    try { if (typeof Blob !== 'undefined') return new Blob([s]).size; } catch (e) {}
    try { if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length; } catch (e) {}
    return String(s).length;
  }
  function bkKb(n) {
    var kb = (+n || 0) / 1024;
    return (kb >= 100 ? Math.round(kb) : Math.round(kb * 10) / 10) + ' KB';
  }
  function bkAppVersion() {
    try {
      var ss = document.querySelectorAll('script[src]');
      for (var i = 0; i < ss.length; i++) {
        var src = ss[i].getAttribute('src') || '';
        if (src.indexOf('members.js') >= 0) { var m = /[?&]v=([^&#]+)/.exec(src); if (m) return decodeURIComponent(m[1]); }
      }
    } catch (e) {}
    return BK_VER;
  }
  /* base64 사진·첨부 원본은 백업에서 걷어낸다 (기록 구조는 유지, 용량만 수십~수백 KB 로) */
  function bkCleanVal(v) {
    if (v == null) return v;
    if (typeof v === 'string') {
      if (v.length > 256 && v.indexOf('data:') === 0) return '';
      if (v.length > 20000 && /^[A-Za-z0-9+/=\r\n]+$/.test(v)) return '';
      return v;
    }
    if (Array.isArray(v)) { var a = []; for (var i = 0; i < v.length; i++) a.push(bkCleanVal(v[i])); return a; }
    if (typeof v === 'object') {
      var o = {};
      Object.keys(v).forEach(function (k) {
        if (k === 'receiptImgs') { o[k] = []; return; }
        if (k === 'receiptImg' && typeof v[k] === 'string' && v[k].length > 256) { o[k] = ''; return; }
        o[k] = bkCleanVal(v[k]);
      });
      return o;
    }
    return v;
  }

  /* 텍스트 JSON 데이터만 모은다 (무거운 첨부·영수증 원본 제외) */
  C.collectBackup = function () {
    var out = {}, base = C.FB;
    return Promise.all(BK_PATHS.map(function (p) {
      return fetch(base + '/' + p + '.json?_=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); })
        .then(function (v) { out[p] = bkCleanVal(v); });
    })).then(function () {
      Object.keys(out.church_users || {}).forEach(function (k) { var u = out.church_users[k]; if (u) { delete u.salt; delete u.hash; } });
      return out;
    });
  };
  function bkBuild(data, user) {
    var date = bkKstDate(), createdAt = Date.now();
    return {
      date: date, createdAt: createdAt, by: (user && user.name) || '',
      appVersion: bkAppVersion(), sizeBytes: bkBytes(JSON.stringify(data || {})),
      includedKeys: BK_PATHS.slice(), excludedKeys: BK_EXCLUDED.slice(), data: data || {}
    };
  }
  function bkFetchList() {
    return fetch(C.FB + '/' + BK_ROOT + '.json?shallow=true&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (ks) { return Object.keys(ks || {}).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k); }).sort().reverse(); });
  }
  function bkFetchMeta() {
    return fetch(C.FB + '/' + BK_ROOT + '/_meta.json?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function bkPut(date, snap) {
    var meta = { date: snap.date, createdAt: snap.createdAt, by: snap.by, appVersion: snap.appVersion, sizeBytes: snap.sizeBytes };
    return fetch(C.FB + '/' + BK_ROOT + '/' + date + '.json', { method: 'PUT', body: JSON.stringify(snap) })
      .then(function (r) { if (!r.ok) throw new Error('백업 저장 실패 (' + r.status + ')'); })
      .then(function () {
        /* 메타는 목록 표시용 — 실패해도 백업 본문은 이미 저장됐으므로 전체를 실패로 보지 않는다 */
        return fetch(C.FB + '/' + BK_ROOT + '/_meta/' + date + '.json', { method: 'PUT', body: JSON.stringify(meta) }).catch(function () {});
      }).then(function () { return snap; });
  }
  /* 30일보다 오래된 날짜 키(date < 오늘-30일)만 삭제 */
  function bkCleanup(keys) {
    var cut = bkCutoff(), olds = (keys || []).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && k < cut; });
    return Promise.all(olds.map(function (k) {
      var a = fetch(C.FB + '/' + BK_ROOT + '/' + k + '.json', { method: 'DELETE' }).catch(function () {});
      var b = fetch(C.FB + '/' + BK_ROOT + '/_meta/' + k + '.json', { method: 'DELETE' }).catch(function () {});
      return Promise.all([a, b]);
    })).then(function () { return olds; });
  }
  var bkBusy = false;
  /* 하루 1회 자동 백업 — 오늘 날짜 백업이 이미 있으면 새로 만들지 않는다 (실패해도 앱 사용을 막지 않음) */
  function bkAuto() {
    var u = C.getUser && C.getUser();
    if (!u || !CLS.canAdmin(u)) return Promise.resolve(null);
    if (bkBusy) return Promise.resolve(null);
    bkBusy = true;
    var today = bkKstDate();
    return bkFetchList().then(function (keys) {
      if (keys.indexOf(today) >= 0) return bkCleanup(keys).then(function () { return null; });
      return C.collectBackup().then(function (data) {
        var snap = bkBuild(data, u);
        return bkPut(today, snap).then(function () { return bkCleanup(keys); }).then(function () { return snap; });
      });
    }).catch(function () { return null; }).then(function (r) {
      bkBusy = false;
      if (typeof C._bkRefresh === 'function') { try { C._bkRefresh(); } catch (e) {} }
      return r;
    });
  }
  C.autoBackup = bkAuto;
  /* 관리자가 앱을 연 뒤 6초에 한 번 조용히 실행 (예전 14일 자동 백업 자리를 대신한다) */
  setTimeout(function () { bkAuto(); }, 6000);

  function bkCanAdmin() { var me = C.getUser && C.getUser(); return !me || CLS.canAdmin(me); }
  function bkRestore(data) {
    var keys = Object.keys(data || {}).filter(function (k) { return /^church_/.test(k) && BK_SKIP_RESTORE.indexOf(k) < 0; });
    if (!keys.length) return Promise.reject(new Error('복원할 데이터가 없습니다.'));
    return Promise.all(keys.map(function (k) {
      return fetch(C.FB + '/' + k + '.json', { method: 'PUT', body: JSON.stringify(data[k] === undefined ? null : data[k]) })
        .then(function (r) { if (!r.ok) throw new Error(k + ' ' + r.status); });
    }));
  }

  /* 관리자 탭 [💾 백업] — 자동 백업 카드 (목록 · 지금 백업 · JSON 다운로드 · 복원) */
  function backupSection(body) {
    var cu = C.getUser && C.getUser();
    if (cu && !CLS.canAdmin(cu)) { body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 관리자만 볼 수 있습니다.')); return; }
    var box = el('div', '', undefined, 'ch-bk');
    body.appendChild(box);
    box.appendChild(el('div', '', '💾 자동 백업', 'ch-bk-title'));
    box.appendChild(el('div', '', '첨부파일 원본(PDF·사진)은 용량 절약을 위해 제외됩니다 · 최근 30일 자동 유지', 'ch-bk-note'));
    box.appendChild(el('div', '', '관리자가 앱을 열면 하루 1번 자동 저장되고, 30일이 지난 백업은 자동으로 지워집니다.', 'ch-bk-desc'));

    var acts = el('div', '', undefined, 'ch-bk-actions');
    var bNow = el('button', '', '지금 백업', 'ch-btn'); bNow.type = 'button'; bNow.id = 'bkNow';
    var bDl = el('button', '', 'JSON 다운로드', 'ch-btn'); bDl.type = 'button'; bDl.id = 'bkDl';
    var bRs = el('button', '', '복원', 'ch-btn danger'); bRs.type = 'button'; bRs.id = 'bkRestore';
    acts.appendChild(bNow); acts.appendChild(bDl); acts.appendChild(bRs);
    box.appendChild(acts);

    var listBox = el('div', '', undefined, 'ch-bk-list');
    box.appendChild(listBox);
    var selInfo = el('div', '', '', 'ch-bk-selinfo');
    box.appendChild(selInfo);

    var state = { keys: [], meta: {}, sel: null };

    function drawList() {
      try { if (!box.isConnected) return; } catch (e) { return; }
      listBox.textContent = '';
      if (!state.keys.length) {
        listBox.appendChild(el('div', '', '아직 저장된 자동 백업이 없습니다. 잠시 뒤 자동 저장되거나 「지금 백업」으로 바로 만들 수 있어요.', 'ch-bk-empty'));
        selInfo.textContent = '';
        return;
      }
      if (!state.sel || state.keys.indexOf(state.sel) < 0) state.sel = state.keys[0];
      state.keys.forEach(function (k) {
        var m = state.meta[k] || {};
        var row = el('button', '', undefined, 'ch-bk-row' + (k === state.sel ? ' sel' : ''));
        row.type = 'button'; row.setAttribute('data-date', k); row.setAttribute('aria-pressed', k === state.sel ? 'true' : 'false');
        row.appendChild(el('span', '', k, 'ch-bk-date'));
        var info = (m.sizeBytes ? bkKb(m.sizeBytes) : '용량 정보 없음') + (m.createdAt ? ' · ' + bkTime(m.createdAt) + ' 생성' : '');
        row.appendChild(el('span', '', info, 'ch-bk-meta'));
        row.onclick = function () { state.sel = k; drawList(); };
        listBox.appendChild(row);
      });
      var sm = state.meta[state.sel] || {};
      selInfo.textContent = '선택한 백업: ' + state.sel + (sm.createdAt ? ' · ' + bkTime(sm.createdAt) + ' 생성' : '') + (sm.by ? ' · ' + sm.by : '') + ' — 「JSON 다운로드」·「복원」에 사용됩니다.';
    }
    function reload() {
      return bkFetchList().then(function (keys) {
        return bkFetchMeta().then(function (meta) {
          state.keys = keys; state.meta = meta || {};
          try { if (!box.isConnected) return keys; } catch (e) { return keys; }
          drawList();
          return keys;
        });
      }).catch(function () {
        state.keys = []; state.meta = {}; drawList();
        return [];
      });
    }
    C._bkRefresh = function () { if (box.isConnected !== false) reload(); };

    function download(obj, date) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
      a.download = '교회학교_백업_' + date + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (e) {} }, 1000);
    }

    bNow.onclick = function () {
      if (bNow.disabled) return;
      if (!bkCanAdmin()) { toast('관리자만 백업할 수 있습니다.', 1); return; }
      bNow.disabled = true; bDl.disabled = true; bRs.disabled = true;
      var label = bNow.textContent; bNow.textContent = '저장 중...';
      C.collectBackup().then(function (data) {
        var snap = bkBuild(data, cu);
        return bkPut(snap.date, snap).then(function () {
          return bkFetchList().then(function (keys) { return bkCleanup(keys); }).catch(function () {}).then(function () { return snap; });
        });
      }).then(function (snap) {
        state.sel = snap.date;
        return reload().then(function () { toast('오늘 자동 백업을 저장했습니다. (' + bkKb(snap.sizeBytes) + ')'); });
      }).catch(function (e) { toast('백업 실패: ' + (e && e.message ? e.message : '네트워크 오류'), 1); })
        .then(function () { bNow.textContent = label; bNow.disabled = false; bDl.disabled = false; bRs.disabled = false; });
    };

    bDl.onclick = function () {
      if (bDl.disabled) return;
      bDl.disabled = true;
      var date = state.sel || bkKstDate(), sel = state.sel;
      var job;
      if (sel) {
        job = fetch(C.FB + '/' + BK_ROOT + '/' + sel + '.json?_=' + Date.now(), { cache: 'no-store' })
          .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
          .then(function (b) { if (!b || !b.data) throw new Error('empty'); return b; })
          .catch(function () { return C.collectBackup().then(function (d) { return bkBuild(d, cu); }); });
      } else {
        job = C.collectBackup().then(function (d) { return bkBuild(d, cu); });
      }
      job.then(function (b) {
        var out = {}; Object.keys(b).forEach(function (k) { out[k] = b[k]; });
        out.backupAt = new Date(b.createdAt || Date.now()).toISOString();
        download(out, b.date || date);
        toast('백업 파일을 내려받았습니다.');
      }).catch(function (e) { toast('다운로드 실패: ' + (e && e.message ? e.message : '네트워크 오류'), 1); })
        .then(function () { bDl.disabled = false; });
    };

    bRs.onclick = function () {
      if (bRs.disabled) return;
      if (!bkCanAdmin()) { C.alert('관리자만 복원할 수 있습니다.'); return; }
      if (!state.sel) { C.alert('복원할 자동 백업이 없습니다. 먼저 「지금 백업」을 눌러 주세요.'); return; }
      var date = state.sel;
      bRs.disabled = true;
      fetch(C.FB + '/' + BK_ROOT + '/' + date + '.json?_=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('백업을 불러오지 못했습니다. (' + r.status + ')'); return r.json(); })
        .then(async function (b) {
          if (!b || !b.data) throw new Error('백업 내용이 비어 있습니다.');
          var keysN = Object.keys(b.data).filter(function (k) { return /^church_/.test(k) && BK_SKIP_RESTORE.indexOf(k) < 0; }).length;
          var when = b.createdAt ? (date + ' ' + bkTime(b.createdAt)) : date;
          var msg = '⚠️ ' + when + ' 자동 백업으로 복원할까요?\n\n' +
            '지금 데이터(' + keysN + '개 항목 · 학생·출석·달란트·행사·회계 등)가 이 백업 내용으로 덮어써집니다.\n' +
            '회원·권한은 유지되고, 첨부파일 원본(PDF·사진)은 복원되지 않습니다.\n' +
            '복원 후에는 되돌릴 수 없습니다.';
          if (!(await C.confirm(msg))) return;
          await bkRestore(b.data);
          if (C.cacheClear) C.cacheClear();
          toast('복원 완료. 새로고침하면 반영됩니다.');
        }).catch(function (e) { toast('복원 실패: ' + (e && e.message ? e.message : '네트워크 오류'), 1); })
        .then(function () { bRs.disabled = false; });
    };

    reload();
  }

  /* ================= 🔑 내 정보 변경 ================= */
  function acctSetMsg(box, text, ok) {
    box.textContent = text || '';
    box.style.color = ok ? '#15803d' : '#b91c1c';
  }
  function accountView(u) {
    if (!u || !u.key) return;
    var ov = el('div', '', undefined, 'ch-modal-ov');
    ov.id = 'chAcctOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    var card = el('div', '', undefined, 'ch-acct-card');
    ov.appendChild(card);
    var hd = el('div', '', undefined, 'ch-acct-hd');
    hd.appendChild(el('span', '', '🔑 내 정보 변경'));
    var x = el('button', '', '✕', 'ch-notice-x'); x.type = 'button'; x.title = '닫기';
    hd.appendChild(x);
    card.appendChild(hd);
    var body = el('div', '', undefined, 'ch-acct-body');
    card.appendChild(body);
    function close() { if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.parentNode.removeChild(ov); }
    x.onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, close);

    var s1 = el('div', '', undefined, 'ch-acct-step');
    s1.appendChild(el('div', '', u.name + (u.dept ? ' · ' + u.dept : ''), 'ch-acct-who'));
    /* 개인 설정: 내 반 먼저 보기 — 개인 화면 설정이라 비밀번호 없이 바로 저장한다 (church_users/<key>/myFirst) */
    var pref = el('div', 'border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:2px 0 10px;background:#f8fafc;');
    var pl = el('label', 'display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#334155;cursor:pointer;');
    var pcb = document.createElement('input');
    pcb.type = 'checkbox'; pcb.id = 'chMyFirst';
    pcb.style.cssText = 'width:18px;height:18px;margin:0;flex:none;';
    pcb.checked = u.myFirst === true;
    pl.appendChild(pcb);
    pl.appendChild(el('span', 'flex:1;min-width:0;', '내 반 먼저 보기'));
    pref.appendChild(pl);
    var phint = el('div', 'font-size:11.5px;color:#64748b;margin-top:3px;line-height:1.4;',
      '켜 두면 학생관리(출석·달란트·명단)에 들어올 때 내 담당 반이 먼저 골라져 있습니다. 「전체 반」으로 언제든 바꿀 수 있어요.');
    pref.appendChild(phint);
    s1.appendChild(pref);
    if (C.pushButton) s1.appendChild(C.pushButton(u));
    pcb.onchange = function () {
      var want = !!pcb.checked;
      pcb.disabled = true;
      C.api('/' + u.key, 'PATCH', { myFirst: want }).then(function () {
        pcb.disabled = false;
        u.myFirst = want;
        try {
          var cu = JSON.parse(sessionStorage.getItem('church_user') || '{}');
          cu.myFirst = want; sessionStorage.setItem('church_user', JSON.stringify(cu));
        } catch (e) {}
        phint.style.color = '#15803d';
        phint.textContent = want ? '켜짐 — 다음에 학생관리에 들어오면 내 반이 먼저 보입니다.' : '꺼짐 — 학생관리는 「전체 반」으로 열립니다.';
      }).catch(function (e) {
        pcb.disabled = false; pcb.checked = !want;
        phint.style.color = '#b91c1c';
        phint.textContent = '저장 실패: ' + (e && e.message ? e.message : '다시 시도해 주세요.');
      });
    };
    s1.appendChild(el('label', '', '현재 비밀번호', 'ch-notice-lb'));
    var pwIn = el('input', '', undefined, 'ch-input');
    pwIn.type = 'password'; pwIn.autocomplete = 'current-password'; pwIn.placeholder = '현재 비밀번호';
    s1.appendChild(pwIn);
    var m1 = el('div', '', '', 'ch-acct-msg');
    s1.appendChild(m1);
    var go = el('button', '', '확인', 'ch-btn primary'); go.type = 'button';
    s1.appendChild(go);
    body.appendChild(s1);
    setTimeout(function () { try { pwIn.focus(); } catch (e) {} }, 60);

    function verify() {
      var pw = pwIn.value;
      if (!pw) { acctSetMsg(m1, '현재 비밀번호를 입력하세요.'); try { pwIn.focus(); } catch (e) {} return; }
      go.disabled = true; acctSetMsg(m1, '확인 중...', true);
      C.api('/' + u.key, 'GET').then(function (rec) {
        if (!rec) throw new Error('회원 정보를 불러오지 못했습니다. 다시 로그인해 주세요.');
        return C.verifyPw(u.key, rec, pw).then(function (tok) { return { rec: rec, tok: tok }; });
      }).then(function (r) {
        go.disabled = false;
        pwIn.value = '';
        showStep2(r.rec, r.tok, pw);
      }).catch(function (e) {
        go.disabled = false;
        acctSetMsg(m1, e.message || String(e));
        try { pwIn.select(); } catch (err) {}
      });
    }
    go.onclick = verify;
    pwIn.onkeydown = function (e) { if (e.key === 'Enter') verify(); };

    function showStep2(rec, tok, curPw) {
      s1.style.display = 'none';
      var s2 = el('div', '', undefined, 'ch-acct-step');
      s2.appendChild(el('div', '', '확인되었습니다.', 'ch-acct-lead'));
      s2.appendChild(el('label', '', '소속 부서', 'ch-notice-lb'));
      var dept = el('select', '', undefined, 'ch-input ch-acct-select');
      var opts = C.ACCT_DEPTS.slice();
      if (rec.dept && opts.indexOf(rec.dept) < 0) opts.push(rec.dept);
      if (!rec.dept) { var o0 = document.createElement('option'); o0.value = ''; o0.textContent = '미지정'; dept.appendChild(o0); }
      opts.forEach(function (d) { var o = document.createElement('option'); o.value = d; o.textContent = d; dept.appendChild(o); });
      dept.value = rec.dept || '';
      s2.appendChild(dept);
      s2.appendChild(el('label', '', '아이디', 'ch-notice-lb'));
      var idIn = el('input', '', undefined, 'ch-input');
      idIn.type = 'text'; idIn.maxLength = 20; idIn.value = rec.name || u.name || ''; idIn.autocomplete = 'username';
      s2.appendChild(idIn);
      s2.appendChild(el('label', '', '새 비밀번호', 'ch-notice-lb'));
      var np1 = el('input', '', undefined, 'ch-input');
      np1.type = 'password'; np1.autocomplete = 'new-password'; np1.placeholder = '바꾸지 않으려면 비워 두세요 (4자 이상)';
      s2.appendChild(np1);
      s2.appendChild(el('label', '', '새 비밀번호 확인', 'ch-notice-lb'));
      var np2 = el('input', '', undefined, 'ch-input');
      np2.type = 'password'; np2.autocomplete = 'new-password'; np2.placeholder = '한 번 더 입력';
      s2.appendChild(np2);
      var m2 = el('div', '', '', 'ch-acct-msg');
      s2.appendChild(m2);
      var acts = el('div', '', undefined, 'ch-acct-acts');
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
      var cl = el('button', '', '닫기', 'ch-btn'); cl.type = 'button';
      acts.appendChild(sv); acts.appendChild(cl);
      s2.appendChild(acts);
      body.appendChild(s2);
      try { idIn.focus(); } catch (e) {}
      cl.onclick = close;
      sv.onclick = async function () {
        var name = idIn.value.trim(), d = dept.value, p1 = np1.value, p2 = np2.value;
        if (!name) { acctSetMsg(m2, '아이디를 입력하세요.'); try { idIn.focus(); } catch (e) {} return; }
        if (p1 && p1.length < 4) { acctSetMsg(m2, '새 비밀번호는 4자 이상이어야 합니다.'); try { np1.focus(); } catch (e) {} return; }
        if (p1 !== p2) { acctSetMsg(m2, '새 비밀번호 확인이 일치하지 않습니다.'); try { np2.focus(); } catch (e) {} return; }
        if (name === (rec.name || '') && d === (rec.dept || '') && !p1) { acctSetMsg(m2, '바뀐 내용이 없습니다.'); return; }
        if (name !== (rec.name || '') && !(await C.confirm('아이디를 「' + name + '」 로 바꿀까요?\n다음부터는 새 아이디로 로그인해야 합니다.'))) return;
        sv.disabled = true; cl.disabled = true; acctSetMsg(m2, '저장 중...', true);
        C.saveMyAccount({ user: u, rec: rec, newName: name, newDept: d, newPw: p1, newPw2: p2, curPw: curPw, token: tok, keep: !!localStorage.getItem('church_user_keep') })
          .then(async function (res) {
            close();
            await C.alert(res.renamed
              ? '저장되었습니다.\n아이디가 「' + res.name + '」(으)로 바뀌었습니다. 다음부터는 새 아이디와 비밀번호로 로그인하세요.'
              : '저장되었습니다.');
            hubView();
          })
          .catch(function (e) { sv.disabled = false; cl.disabled = false; acctSetMsg(m2, e.message || String(e)); });
      };
    }
  }
  C.accountView = accountView;

  C.membersView = membersView;
  C.classesView = classesView;
  C.backupSection = backupSection;

  /* 관리자 탭 전체 수정 이력 — hub-core가 church_log에 쌓은 기록을 최근 순으로 */
  C.auditView = function (body, user) {
    if (!user || !CLS.canAdmin(user)) { body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 관리자만 볼 수 있습니다.')); return; }
    body.appendChild(el('div', 'font-weight:700;margin-bottom:6px;', '🧾 수정 이력 (최근 순)'));
    var filt = el('div', 'display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;');
    body.appendChild(filt);
    var box = el('div', '', '불러오는 중...');
    body.appendChild(box);
    /* orderBy="at"는 DB에 인덱스(.indexOn)가 없으면 거부되고, limitToLast만 써도
       "orderBy must be defined" 400으로 거부된다. push 키가 시간 순이라
       orderBy="$key"로 최근 것만 받고 at으로 정렬한다. */
    fetch(FB + '/church_log.json?orderBy=%22%24key%22&limitToLast=1000&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 120)); }); return r.json(); })
      .then(function (m) {
        var all = Object.keys(m || {}).map(function (k) { return m[k]; }).filter(function (r) { return r && !/\/lastSeenAt$/.test(r.target || ''); }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
        var ACT = { POST: '추가', PUT: '수정', PATCH: '수정', DELETE: '삭제' };
        var cats = ['전체']; all.forEach(function (r) { if (r.cat && cats.indexOf(r.cat) < 0) cats.push(r.cat); });
        var draw = function (cat) {
          filt.textContent = '';
          cats.forEach(function (c) {
            var b = el('button', '', c, 'ch-btn sm' + (c === cat ? ' primary' : '')); b.type = 'button';
            b.onclick = function () { draw(c); };
            filt.appendChild(b);
          });
          var rows = (cat === '전체' ? all : all.filter(function (r) { return r.cat === cat; })).slice(0, 300);
          box.textContent = '';
          if (!rows.length) { box.appendChild(el('div', 'color:#94a3b8;padding:10px;', '아직 이력이 없습니다. 앞으로의 추가·수정·삭제부터 쌓입니다.')); return; }
          rows.forEach(function (r) {
          var d = new Date(r.at || 0), p = function (n) { return (n < 10 ? '0' : '') + n; };
          var when = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
          var line = el('div', 'padding:6px 2px;border-bottom:1px solid #e2e8f0;font-size:13px;');
          line.appendChild(el('b', '', (r.by || '') + ' '));
          line.appendChild(document.createTextNode((ACT[r.m] || r.m || '') + ' · ' + (r.div ? r.div + ' ' : '') + (r.cat || '') + (r.target ? ' (' + r.target + ')' : '') + (r.sum ? ' — ' + r.sum : '')));
          if (r.chg) line.appendChild(el('div', 'font-size:12px;color:#475569;white-space:pre-wrap;word-break:break-all;margin-top:2px;', String(r.chg).replace(/ → /g, ' >>> ')));
          line.appendChild(el('div', 'font-size:11.5px;color:#94a3b8;', when));
            box.appendChild(line);
          });
        };
        draw('전체');
      }).catch(function (e) { box.textContent = '이력을 불러오지 못했습니다. (' + (e && e.message ? e.message : '네트워크 오류') + ')'; });
  };
  /* 변경 이력은 최근 2주치만 남기고 오래된 것은 지운다 (관리자 접속 시 정리) */
  setTimeout(function () {
    var u = C.getUser && C.getUser(); if (!u || !CLS.canAdmin(u)) return;
    var base = C.FB + '/church_log', cut = Date.now() - 14 * 86400000;
    fetch(base + '.json?orderBy=%22%24key%22&limitToFirst=1000&_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (m) {
        var b = {}, n = 0;
        Object.keys(m || {}).forEach(function (k) { if (m[k] && (m[k].at || 0) < cut) { b[k] = null; n++; } });
        if (!n) return;
        return fetch(base + '.json', { method: 'PATCH', body: JSON.stringify(b) });
      }).catch(function () {});
  }, 12000);
})();
