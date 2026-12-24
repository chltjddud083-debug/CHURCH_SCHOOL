/* 💡 개선 건의 — 유초등부 메인 화면의 「📢 전체공지」 옆 버튼
   · 누구나(로그인한 회원) 프로그램 개선 의견을 관리자에게 보낼 수 있고, 「익명으로 보내기」를 고르면
     작성자 이름·아이디를 저장하지 않는다.
   · 관리자(오너·부관리자)는 같은 팝업의 「받은 건의」에서 접수된 의견을 보고 처리 상태(접수 → 확인 → 완료)를
     바꾸거나 지울 수 있다.
   · 저장: church_feedback/<id> = { id, title, body, name, anon, div, at, status, statusBy, statusAt }
     (익명이면 name 은 '익명', 작성자 키는 저장하지 않는다 — 변경 이력(church_log)에도 남기지 않는다) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var FB = 'church_feedback';
  var STATUS = {
    new: { t: '접수', ink: '#1d4ed8', bg: '#eff6ff', bd: '#bfdbfe' },
    check: { t: '확인', ink: '#b45309', bg: '#fffbeb', bd: '#fcd34d' },
    done: { t: '완료', ink: '#15803d', bg: '#f0fdf4', bd: '#86efac' }
  };

  function req(path, method, body) {
    return fetch(C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('서버 오류 (' + r.status + ')');
      return r.json().catch(function () { return null; });
    });
  }
  function isAdmin(u) { return !!u && !!C.cls && C.cls.canAdmin(u); }
  function pad(x) { return (x < 10 ? '0' : '') + x; }
  function fmtDate(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function statusOf(r) { return STATUS[(r && r.status) || 'new'] || STATUS.new; }
  /* 아직 확인하지 않은(접수 = status 가 없거나 'new') 건의 수 — 메인 화면 버튼 배지에 쓴다 */
  C.feedbackNewCount = function (data) {
    if (Array.isArray(data)) {
      return data.filter(function (r) { return r && typeof r === 'object' && (r.at || r.title) && (r.status || 'new') === 'new'; }).length;
    }
    var n = 0;
    Object.keys(data || {}).forEach(function (k) {
      var r = data[k];
      if (!r || typeof r !== 'object') return;
      if (!r.at && !r.title) return;
      if ((r.status || 'new') === 'new') n++;
    });
    return n;
  };
  function paintBadge(n) {
    var b = document.getElementById('chFbBadge');
    if (!b) return;
    if (n > 0) { b.textContent = n > 99 ? '99+' : String(n); b.style.display = ''; b.title = '미확인 개선 건의 ' + n + '건'; }
    else { b.textContent = ''; b.style.display = 'none'; b.title = ''; }
  }
  function refreshBadge() {
    if (!C.loadPaths) return;
    C.loadPaths([FB], function (vals) { paintBadge(C.feedbackNewCount(vals[0])); }, function () {});
  }
  function divLabel(u) {
    var d = C.divOf ? C.divOf(u) : '';
    if (!d) { try { d = sessionStorage.getItem('church_div') || ''; } catch (e) {} }
    return d === 'kinder' ? '유치부' : d === 'elem' ? '초등부' : '';
  }

  var ov = null;
  function closeOv() {
    var o = ov; ov = null;
    if (!o) return;
    if (window.MH) window.MH.close(o);
    if (o.parentNode) o.parentNode.removeChild(o);
  }
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('chFbToast');
    if (!t) { t = el('div', '', undefined, 'ch-notice-toast'); t.id = 'chFbToast'; document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2400);
  }

  /* ---------- 메인 화면 버튼 (📢 전체공지 옆) ---------- */
  C.feedbackBar = function (wrap, u) {
    var bar = el('div', '', undefined, 'ch-fb-bar');
    var b = el('button', '', undefined, 'ch-fb-btn ch-cnt-btn');
    b.id = 'chFbBtn'; b.type = 'button';
    b.appendChild(el('span', '', '💡 개선 건의'));
    var bd = el('span', '', '', 'ch-cnt-badge'); bd.id = 'chFbBadge'; bd.style.display = 'none';
    b.appendChild(bd);
    b.title = isAdmin(u) ? '개선 건의 보내기 · 받은 건의 보기' : '프로그램 개선 의견을 관리자에게 보냅니다';
    b.onclick = function () { open(u); };
    bar.appendChild(b);
    var nav = wrap.querySelector('.ch-nav');
    if (nav) nav.appendChild(bar); else wrap.appendChild(bar);
    /* 버튼을 문서에 붙인 뒤에 배지를 칠한다 (캐시로 곧바로 그릴 때도 배지 요소를 찾을 수 있게) */
    if (isAdmin(u)) refreshBadge();
  };

  function open(u) {
    if (!u) { C.alert('개선 건의는 로그인한 뒤에 보낼 수 있습니다.').then(function () { if (C.authView) C.authView('login'); }); return; }
    if (window.MH && window.MH.isOpen && window.MH.isOpen()) return;   /* 다른 팝업이 떠 있으면 겹치지 않게 */
    var o = el('div', '', undefined, 'ch-modal-ov');
    o.id = 'chFbOverlay';
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-modal', 'true');
    var card = el('div', '', undefined, 'ch-notice-card ch-fb-card');
    o.appendChild(card);
    o.onclick = function (e) { if (e.target === o) closeOv(); };
    document.body.appendChild(o);
    ov = o;
    if (window.MH) window.MH.open(o, closeOv);

    var admin = isAdmin(u);
    var tab = 'write';

    function hd() {
      var h = el('div', '', undefined, 'ch-notice-hd');
      var tag = el('div', '', undefined, 'ch-notice-tag');
      tag.appendChild(el('span', '', '💡 개선 건의'));
      var x = el('button', '', '✕', 'ch-notice-x'); x.id = 'chFbClose'; x.type = 'button'; x.title = '닫기';
      x.onclick = closeOv;
      tag.appendChild(x);
      h.appendChild(tag);
      h.appendChild(el('div', '', admin ? '프로그램 개선 의견을 보내고, 받은 건의를 확인합니다' : '프로그램에서 불편한 점·바라는 점을 관리자에게 보내 주세요', 'ch-notice-sub'));
      return h;
    }

    function render() {
      card.textContent = '';
      card.appendChild(hd());
      var bw = el('div', '', undefined, 'ch-notice-bodywrap');
      card.appendChild(bw);
      if (admin) {
        var segs = el('div', '', undefined, 'ch-fb-tabs');
        [['write', '✍️ 건의 보내기'], ['list', '📥 받은 건의']].forEach(function (t) {
          var b = el('button', '', t[1], 'ch-btn sm' + (tab === t[0] ? ' primary' : '')); b.type = 'button';
          b.id = 'chFbTab-' + t[0];
          b.onclick = function () { tab = t[0]; render(); };
          segs.appendChild(t[0] === 'list' ? C.adminMark(b) : b);
        });
        bw.appendChild(segs);
      }
      if (tab === 'write') renderWrite(bw, u, admin, render);
      else renderList(bw, u, render);
    }
    render();
  }

  /* ---------- 보내기 ---------- */
  function renderWrite(bw, u, admin, rerender) {
    bw.appendChild(el('label', '', '한 줄 요약 (제목)', 'ch-notice-lb'));
    var ti = el('input', '', undefined, 'ch-input'); ti.id = 'chFbTitle'; ti.type = 'text'; ti.maxLength = 80;
    ti.placeholder = '예: 출석체크에서 반 순서를 바꾸고 싶어요';
    bw.appendChild(ti);

    bw.appendChild(el('label', '', '내용', 'ch-notice-lb'));
    var bo = el('textarea', '', undefined, 'ch-input'); bo.id = 'chFbBody'; bo.rows = 5;
    bo.placeholder = '불편한 점이나 바라는 점을 적어 주세요. 고칠 때 참고하겠습니다.';
    bw.appendChild(bo);

    var anonRow = el('label', 'display:flex;align-items:center;gap:8px;margin:8px 0 2px;font-size:14px;font-weight:700;color:#334155;cursor:pointer;');
    var anon = el('input'); anon.type = 'checkbox'; anon.id = 'chFbAnon'; anon.className = 'ch-fb-cb';
    anonRow.appendChild(anon);
    anonRow.appendChild(el('span', '', '익명으로 보내기'));
    bw.appendChild(anonRow);
    bw.appendChild(el('div', '', '익명으로 보내면 보낸 사람 이름 대신 「익명」으로 관리자에게 보입니다.', 'ch-notice-note'));

    var msg = el('div', '', '', 'ch-notice-msg'); msg.id = 'chFbMsg';
    bw.appendChild(msg);

    var ft = el('div', '', undefined, 'ch-notice-foot');
    var send = el('button', '', '보내기', 'ch-btn primary'); send.id = 'chFbSend'; send.type = 'button';
    send.style.width = '100%';
    ft.appendChild(send);
    bw.appendChild(ft);

    send.onclick = function () {
      var title = ti.value.trim(), body = bo.value.trim();
      if (!title) { msg.textContent = '제목(한 줄 요약)을 적어 주세요.'; try { ti.focus(); } catch (e) {} return; }
      if (!body) { msg.textContent = '내용을 적어 주세요.'; try { bo.focus(); } catch (e) {} return; }
      msg.textContent = '';
      send.disabled = true;
      var id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      var rec = {
        id: id, title: title, body: body,
        anon: !!anon.checked,
        name: anon.checked ? '익명' : (u.name || ''),
        div: divLabel(u),
        at: Date.now(), status: 'new'
      };
      req(FB + '/' + id, 'PUT', rec).then(function () {
        closeOv();
        toast('💡 개선 건의를 보냈습니다. 고쳐야 할 때 참고하겠습니다.');
        if (isAdmin(u)) refreshBadge();
      }).catch(function (e) {
        send.disabled = false;
        msg.textContent = '보내지 못했습니다: ' + e.message;
      });
    };
    setTimeout(function () { try { ti.focus(); } catch (e) {} }, 30);
  }

  /* ---------- 관리자: 받은 건의 ---------- */
  function renderList(bw, u, rerender) {
    var box = el('div', '', '불러오는 중...', 'ch-fb-list');
    bw.appendChild(box);
    function loadList() {
      /* 받아 둔 값이 있으면 먼저 그리고, 서버 응답이 오면 달라졌을 때만 다시 그린다 */
      C.loadPaths([FB], function (vals) {
        if (!C.alive(box)) return;
        var rows = [];
        Object.keys(vals[0] || {}).forEach(function (k) {
          var r = vals[0][k];
          if (!r || typeof r !== 'object') return;
          r = Object.assign({}, r, { id: r.id || k });
          if (!r.at && !r.title) return;
          rows.push(r);
        });
        rows.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
        paint(rows);
      }, function (e) {
        if (!C.alive(box)) return;
        if (C.cacheGet(FB) === undefined) C.retryBox(box, e, loadList);
      });
    }
    loadList();

    function paint(rows) {
      box.textContent = '';
      paintBadge(C.feedbackNewCount(rows));
      var open_ = rows.filter(function (r) { return (r.status || 'new') !== 'done'; }).length;
      box.appendChild(el('div', '', '받은 건의 ' + rows.length + '건 · 처리 전 ' + open_ + '건', 'ch-notice-status'));
      if (!rows.length) {
        box.appendChild(el('div', '', '아직 받은 건의가 없습니다.', 'ch-notice-note'));
        return;
      }
      rows.forEach(function (r) {
        var st = statusOf(r);
        var it = el('div', '', undefined, 'ch-fb-item' + ((r.status || 'new') === 'done' ? ' done' : ''));
        it.setAttribute('data-fbid', r.id);
        var top = el('div', '', undefined, 'ch-fb-top');
        var chip = el('span', '', st.t, 'ch-fb-chip');
        chip.style.color = st.ink; chip.style.background = st.bg; chip.style.borderColor = st.bd;
        top.appendChild(chip);
        top.appendChild(el('b', '', r.title || '(제목 없음)', 'ch-fb-title'));
        it.appendChild(top);
        var sub = el('div', '', undefined, 'ch-fb-sub');
        sub.appendChild(el('span', '', (r.anon || r.name === '익명') ? '익명' : (r.name || '이름 없음')));
        if (r.div) sub.appendChild(el('span', '', ' · ' + r.div));
        sub.appendChild(el('span', '', ' · ' + fmtDate(r.at)));
        if (r.statusBy) sub.appendChild(el('span', '', ' · ' + st.t + ' ' + (r.statusBy || '')));
        it.appendChild(sub);
        it.appendChild(el('div', '', String(r.body || ''), 'ch-fb-body'));
        var acts = el('div', '', undefined, 'ch-fb-acts');
        [['check', '확인'], ['done', '완료']].forEach(function (s) {
          var b = el('button', '', s[1], 'ch-btn sm' + ((r.status || 'new') === s[0] ? ' primary' : '')); b.type = 'button';
          b.setAttribute('data-fbstatus', s[0]);
          if ((r.status || 'new') === s[0]) b.disabled = true;
          b.onclick = function () {
            b.disabled = true;
            req(FB + '/' + r.id, 'PATCH', { status: s[0], statusAt: Date.now(), statusBy: (u && u.name) || '' })
              .then(function () { r.status = s[0]; r.statusBy = (u && u.name) || ''; paint(rows); })
              .catch(function (e) { b.disabled = false; box.appendChild(el('div', '', '상태 저장 실패: ' + e.message, 'ch-notice-msg')); });
          };
          acts.appendChild(C.adminMark(b));
        });
        var del = el('button', '', '삭제', 'ch-btn sm danger'); del.type = 'button';
        del.setAttribute('data-fbdel', '1');
        del.onclick = async function () {
          if (!(await C.confirm('이 개선 건의를 지울까요?\n\n「' + (r.title || '') + '」'))) return;
          del.disabled = true;
          req(FB + '/' + r.id, 'DELETE').then(function () {
            var i = rows.indexOf(r); if (i >= 0) rows.splice(i, 1);
            paint(rows);
          }).catch(function (e) { del.disabled = false; box.appendChild(el('div', '', '삭제 실패: ' + e.message, 'ch-notice-msg')); });
        };
        acts.appendChild(C.adminMark(del));
        it.appendChild(acts);
        box.appendChild(it);
      });
    }
  }
})();
