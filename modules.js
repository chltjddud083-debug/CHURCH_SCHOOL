/* 유초등부 주일 교회학교 / 행사관리 / 학생관리 - 목록형 기록 모듈 (보기: 누구나, 수정: 유초등부 수정 권한) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var DEFS = {
    sunday: {
      title: '주일 교회학교', path: 'church_elem_sunday', sort: 'date', desc: true, add: '+ 주일 기록 추가', empty: '등록된 주일 교회학교 기록이 없습니다.',
      cols: [{ k: 'date', l: '날짜', t: 'date' }, { k: 'title', l: '말씀/주제' }, { k: 'teacher', l: '담당 교사' }, { k: 'attend', l: '출석 인원' }, { k: 'note', l: '내용/메모', t: 'textarea' }]
    },
    event: {
      title: '교회학교 행사관리', path: 'church_elem_event', sort: 'date', desc: true, add: '+ 행사 추가', empty: '등록된 행사가 없습니다.',
      cols: [{ k: 'date', l: '날짜', t: 'date' }, { k: 'title', l: '행사명' }, { k: 'place', l: '장소' }, { k: 'owner', l: '담당' }, { k: 'note', l: '내용/메모', t: 'textarea' }]
    },
    student: {
      title: '학생관리', path: 'church_elem_student', sort: 'name', desc: false, add: '+ 학생 추가', empty: '등록된 학생이 없습니다.',
      cols: [{ k: 'name', l: '이름' }, { k: 'grade', l: '학년/반' }, { k: 'phone', l: '연락처' }, { k: 'guardian', l: '보호자' }, { k: 'note', l: '특이사항', t: 'textarea' }]
    }
  };
  C.MODULES = DEFS;

  function url(def, id) { return C.FB + '/' + def.path + (id ? '/' + id : '') + '.json'; }
  function req(u, method, body) {
    return fetch(u + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
  }

  function inner(body, key, user, div) {
    var def = {};
    Object.keys(DEFS[key]).forEach(function (k) { def[k] = DEFS[key][k]; });
    def.path = DEFS[key].path + '_' + div;
    if (key === 'sunday' && C.weeklyView) { C.weeklyView(body, user, div); return; }
    if (key === 'event' && C.eventsView) { C.eventsView(body, user, div); return; }
    if (key === 'student' && C.studentsView) { C.studentsView(body, user, div); return; }
    var canEdit = C.perm(user, '유초등부') === 'edit';
    var data = {};

    var bar = el('div', '', undefined, 'ch-toolbar');
    var search = el('input', '', undefined, 'ch-input');
    search.placeholder = '🔍 검색';
    bar.appendChild(search);
    if (canEdit) {
      var addBtn = el('button', '', def.add, 'ch-btn primary'); addBtn.type = 'button';
      addBtn.onclick = function () { form(null, {}); };
      bar.appendChild(addBtn);
    } else {
      var lb = el('button', '', user ? '🔒 수정' : '✏️ 로그인', 'ch-btn'); lb.type = 'button';
      lb.title = user ? '수정 권한이 없습니다' : '수정하려면 로그인';
      lb.onclick = function () {
        if (!user) C.authView('login');
        else C.alert('수정 권한이 없습니다. 관리자에게 유초등부 수정 권한을 요청하세요.');
      };
      bar.appendChild(lb);
    }
    body.appendChild(bar);
    var formBox = el('div');
    var list = el('div', '', '불러오는 중...', 'ch-list');
    body.appendChild(formBox);
    body.appendChild(list);

    function load() {
      /* 받아 둔 값이 있으면 먼저 그리고, 서버 응답이 오면 달라졌을 때만 다시 그린다 */
      C.loadPaths([def.path], function (vals) {
        if (!C.alive(list)) return;
        data = vals[0] || {};
        render();
      }, function (e) {
        if (!C.alive(list)) return;
        if (C.cacheGet(def.path) === undefined) C.retryBox(list, e, function () { list.textContent = '불러오는 중...'; load(); });
      });
    }

    function render() {
      if (!C.alive(body)) return;
      list.textContent = '';
      var q = search.value.trim().toLowerCase();
      var ids = Object.keys(data).filter(function (id) {
        if (!data[id]) return false;
        return !q || def.cols.some(function (c) { return String(data[id][c.k] || '').toLowerCase().indexOf(q) >= 0; });
      });
      ids.sort(function (a, b) {
        var x = String(data[a][def.sort] || ''), y = String(data[b][def.sort] || '');
        var r = x < y ? -1 : x > y ? 1 : 0;
        return def.desc ? -r : r;
      });
      if (!ids.length) { list.appendChild(el('div', '', q ? '검색 결과가 없습니다.' : def.empty, 'ch-empty')); return; }
      ids.forEach(function (id) {
        var r = data[id];
        var item = el('div', '', undefined, 'ch-item');
        def.cols.forEach(function (c, i) {
          if (!r[c.k]) return;
          var line = el('div', '', undefined, i === 0 ? 'ch-line first' : 'ch-line');
          line.appendChild(el('span', '', c.l, 'ch-lbl'));
          line.appendChild(el('span', 'white-space:pre-wrap;', r[c.k], 'ch-val'));
          item.appendChild(line);
        });
        if (canEdit) {
          var act = el('div', '', undefined, 'ch-actions');
          var eb = el('button', '', '수정', 'ch-btn sm'); eb.type = 'button';
          eb.onclick = function () { form(id, r); };
          var db = el('button', '', '삭제', 'ch-btn sm danger'); db.type = 'button';
          db.onclick = async function () {
            if (!(await C.confirm('삭제할까요?'))) return;
            req(url(def, id), 'DELETE').then(load).catch(function (e) { C.alert('삭제 실패: ' + e.message); });
          };
          act.appendChild(eb); act.appendChild(db);
          item.appendChild(act);
        }
        list.appendChild(item);
      });
    }

    function form(id, rec) {
      formBox.textContent = '';
      var box = el('div', '', undefined, 'ch-form');
      var inputs = {};
      def.cols.forEach(function (c) {
        box.appendChild(el('label', '', c.l, 'ch-flabel'));
        var i = c.t === 'textarea' ? el('textarea', '', undefined, 'ch-input') : el('input', '', undefined, 'ch-input');
        if (c.t === 'textarea') i.rows = 3; else i.type = c.t || 'text';
        i.value = rec[c.k] || '';
        inputs[c.k] = i;
        box.appendChild(i);
      });
      var row = el('div', '', undefined, 'ch-actions');
      var save = el('button', '', '저장', 'ch-btn primary'); save.type = 'button';
      var cancel = el('button', '', '취소', 'ch-btn'); cancel.type = 'button';
      cancel.onclick = function () { formBox.textContent = ''; };
      save.onclick = function () {
        var out = { updatedBy: user.name, updatedAt: Date.now() };
        def.cols.forEach(function (c) { out[c.k] = inputs[c.k].value.trim(); });
        if (!out[def.cols[0].k] && !out[def.cols[1].k]) { C.alert('내용을 입력하세요.'); return; }
        var nid = id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
        save.disabled = true;
        req(url(def, nid), 'PUT', out).then(function () { formBox.textContent = ''; load(); })
          .catch(function (e) { save.disabled = false; C.alert('저장 실패: ' + e.message); });
      };
      row.appendChild(save); row.appendChild(cancel);
      box.appendChild(row);
      formBox.appendChild(box);
      box.scrollIntoView({ block: 'nearest' });
    }

    search.oninput = render;
    load();
  }

  /* 유치부 / 초등부 선택 (선택값은 세 탭이 공유) */
  C.moduleView = function (body, key, user) {
    if (C.featView && !C.featView(user, key)) { body.appendChild(C.el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 이 메뉴는 접근 권한이 없습니다. 관리자에게 요청하세요.')); return; }
    /* 화면에 들어올 때는 가입(회원정보) 때 고른 부서를 초기 탭으로 연다. 화면 안에서 직접 고른 값은 그대로 쓴다.
       다만 딥링크(?tab=weekly&div=kinder 등)로 들어온 화면은 가입 부서와 달라도 링크의 부서로 연다. */
    var dl = C.deeplinkApplied ? C.deeplinkApplied(key) : null;
    var myDiv = (dl && (dl.div === 'kinder' || dl.div === 'elem')) ? dl.div : (C.divOf ? C.divOf(user) : '');
    /* 1225-210: 뒤로가기로 서브(부서) 상태를 되돌릴 때는 되돌린 부서값을 그대로 쓴다 */
    if (myDiv && !window.__chRestoreSub) sessionStorage.setItem('church_div', myDiv);
    var wrap = el('div', 'border-radius:12px;padding:6px;', undefined, 'ch-deptscope');
    var box = el('div');
    var sw = el('div', '', undefined, 'ch-div');
    function draw() {
      var cur = sessionStorage.getItem('church_div') === 'kinder' ? 'kinder' : 'elem';
      if (!sessionStorage.getItem('church_div')) cur = 'kinder';
      /* 1225-210: 처음 열어 기본 부서로 보여 줄 때도 그 값을 기록해 히스토리 state.sub 가 되돌릴 값을 갖게 한다 */
      if (!window.__chRestoreSub) { try { if (sessionStorage.getItem('church_div') !== cur) sessionStorage.setItem('church_div', cur); } catch (e) {} }
      /* 1224-175: 유치부·초등부 바탕을 같은 화이트/슬레이트(#f8fafc)로 통일. 부서 구별은 박스 왼쪽 띠 색으로만 */
      wrap.style.background = cur === 'kinder' ? '#fffdf5' : '#f8fbff'; /* 유치=연한 노랑 · 초등=연한 파랑 바탕 */
      /* 부서 색 구별: 왼쪽 포인트 띠만 유치부=앰버 · 초등부=블루 (hub.css 의 .ch-deptscope 변수) */
      wrap.className = 'ch-deptscope dept-' + cur;
      sw.textContent = '';
      [['kinder', '🐣 유치부'], ['elem', '🎒 초등부']].forEach(function (d) {
        var b = el('button', '', d[1], 'ch-btn db-' + d[0] + (d[0] === cur ? ' primary' : '')); b.type = 'button';
        b.onclick = function () {
          sessionStorage.setItem('church_div', d[0]);
          var ap = C.deeplinkApplied ? C.deeplinkApplied(key) : null;
          if (ap) { ap.div = d[0]; try { sessionStorage.setItem('church_deeplink_applied', JSON.stringify(ap)); } catch (e) {} }
          /* 1225-210: 부서 전환도 뒤로가기 역순에 쌓는다(실제 클릭 제스처 안) */
          if (window.NAV && window.NAV.pushSub) window.NAV.pushSub(key);
          draw();
          /* 부서를 바꾸면 맨 위(부서 버튼이 있는 자리)에서부터 보여 준다 */
          try { window.scrollTo(0, 0); } catch (e) {}
        };
        sw.appendChild(b);
      });
      box.textContent = '';
      inner(box, key, user, cur);
    }
    wrap.appendChild(sw);
    wrap.appendChild(box);
    body.appendChild(wrap);
    draw();
  };

  /* 1226-10: 중고등부 학생관리 — 유초등부 학생관리(students.js)와 같은 양식·값을 쓰되
     부서 탭은 「🎓 중고등부」 하나만 두고, 데이터는 church_*_youth 경로로 완전히 분리한다.
     달란트 탭은 students.js 가 div==='youth' 일 때 숨긴다. 권한은 중고등부(mid) 권한을 따른다. */
  C.youthStudentsView = function (body, user) {
    if (C.perm(user, '중고등부') === 'none') {
      body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 중고등부 메뉴 접근 권한이 없습니다. 관리자에게 요청하세요.'));
      return;
    }
    var wrap = el('div', 'border-radius:12px;padding:6px;background:#f8fbff;', undefined, 'ch-deptscope dept-youth');
    var sw = el('div', '', undefined, 'ch-div ch-youth-div');
    var b = el('button', '', '🎓 중고등부', 'ch-btn db-youth primary'); b.type = 'button';
    b.title = '중고등부 학생 관리';
    b.onclick = function () {};
    sw.appendChild(b);
    var box = el('div');
    wrap.appendChild(sw);
    wrap.appendChild(box);
    body.appendChild(wrap);
    if (C.studentsView) C.studentsView(box, user, 'youth');
  };
})();
