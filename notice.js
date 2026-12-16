/* 유초등부 전체공지: 관리자 작성·수정·내리기 + 사용자별 '확인' 팝업
   저장 경로는 Firebase 보안 규칙(church_*)에 맞춰 church_notice / church_notice_read 를 쓴다. */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var NOTICE = 'church_notice';
  var READ = 'church_notice_read';
  var SEEN_PREFIX = 'church_notice_seen_';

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
  function isAdmin(u) { return !!u && u.role === 'admin'; }
  function noticeId(n) { return n && (n.id || (n.updatedAt ? 't' + n.updatedAt : '')) || ''; }
  function pad(x) { return (x < 10 ? '0' : '') + x; }
  function fmtDate(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function getSeen(u) { try { return localStorage.getItem(SEEN_PREFIX + u.key) || ''; } catch (e) { return ''; } }
  function setSeen(u, id) { try { localStorage.setItem(SEEN_PREFIX + u.key, id); } catch (e) {} }

  var ov = null, ovKey = '';
  function closeOv() {
    if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    ov = null; ovKey = '';
  }
  function showOverlay(key, role, card) {
    if (ov && ovKey === key) return ov;
    closeOv();
    ovKey = key;
    ov = el('div', '', undefined, 'ch-modal-ov');
    ov.id = 'chNoticeOverlay';
    ov.setAttribute('data-role', role);
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.appendChild(card);
    document.body.appendChild(ov);
    return ov;
  }
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('chNoticeToast');
    if (!t) { t = el('div', '', undefined, 'ch-notice-toast'); t.id = 'chNoticeToast'; document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2400);
  }

  /* ---------- 사용자에게 전체공지 팝업 ---------- */
  function showNotice(n, u, id) {
    var card = el('div', '', undefined, 'ch-notice-card');
    var hd = el('div', '', undefined, 'ch-notice-hd');
    var tag = el('div', '', undefined, 'ch-notice-tag');
    tag.appendChild(el('span', '', '📢 전체공지'));
    tag.appendChild(el('span', '', fmtDate(n.updatedAt), 'ch-notice-date'));
    hd.appendChild(tag);
    card.appendChild(hd);

    var bw = el('div', '', undefined, 'ch-notice-bodywrap');
    bw.appendChild(el('h2', '', n.title || '', 'ch-notice-title'));
    bw.appendChild(el('div', '', n.body || '', 'ch-notice-content'));
    card.appendChild(bw);

    var ft = el('div', '', undefined, 'ch-notice-foot');
    ft.appendChild(el('div', '', '확인을 누르면 이 공지는 다시 자동으로 뜨지 않아요.', 'ch-notice-hint'));
    var ok = el('button', '', '확인', 'ch-notice-ok');
    ok.id = 'chNoticeConfirm'; ok.type = 'button';
    ok.onclick = function () {
      if (ok.disabled) return;
      ok.disabled = true;
      setSeen(u, id);
      closeOv();
      /* 다른 기기에서 로그인해도 다시 뜨지 않도록 계정별 확인 기록을 Firebase에 남긴다 */
      req(READ + '/' + encodeURIComponent(u.key), 'PUT', { id: id, at: Date.now(), name: u.name || '' }).catch(function () {});
    };
    ft.appendChild(ok);
    card.appendChild(ft);
    showOverlay('n:' + id, 'notice-popup', card);
  }

  C.noticeCheck = function (u) {
    if (!u || !u.key) return;
    req(NOTICE, 'GET').then(function (n) {
      if (!n || typeof n !== 'object' || !n.title || !n.body) return;
      var id = noticeId(n);
      if (!id) return;
      if (getSeen(u) === id) return;
      return req(READ + '/' + encodeURIComponent(u.key), 'GET').then(function (rec) {
        var rid = rec && typeof rec === 'object' ? rec.id : rec;
        if (rid === id) { setSeen(u, id); return; }
        showNotice(n, u, id);
      });
    }).catch(function () {});
  };

  /* ---------- 관리자 전용: 메뉴 상단 「📢 전체공지」 버튼 ---------- */
  C.noticeAdminBar = function (wrap, u) {
    if (!isAdmin(u)) return;
    var bar = el('div', '', undefined, 'ch-notice-admbar');
    var b = el('button', '', undefined, 'ch-notice-admbtn');
    b.id = 'chNoticeAdminBtn'; b.type = 'button';
    b.appendChild(el('span', '', '📢 전체공지'));
    b.appendChild(el('span', '', '관리자 전용 · 작성/수정/내리기', 's'));
    b.onclick = function () { openAdmin(u); };
    bar.appendChild(b);
    wrap.appendChild(bar);
  };

  function openAdmin(u) {
    if (!isAdmin(u)) return;
    req(NOTICE, 'GET').then(function (n) {
      renderAdmin(u, n && typeof n === 'object' && n.title ? n : null, '');
    }).catch(function (e) {
      renderAdmin(u, null, '공지를 불러오지 못했습니다: ' + e.message);
    });
  }

  function renderAdmin(u, n, loadErr) {
    var card = el('div', '', undefined, 'ch-notice-card ch-notice-admin-card');
    var hd = el('div', '', undefined, 'ch-notice-hd');
    var tag = el('div', '', undefined, 'ch-notice-tag');
    tag.appendChild(el('span', '', '📢 전체공지 관리'));
    var x = el('button', '', '✕', 'ch-notice-x'); x.id = 'chNoticeAdminClose'; x.type = 'button'; x.title = '닫기';
    x.onclick = closeOv;
    tag.appendChild(x);
    hd.appendChild(tag);
    hd.appendChild(el('div', '', '관리자만 작성·수정·내리기 할 수 있습니다', 'ch-notice-sub'));
    card.appendChild(hd);

    var bw = el('div', '', undefined, 'ch-notice-bodywrap');
    bw.appendChild(el('div', '', n ? '✅ 지금 게시 중 · ' + fmtDate(n.updatedAt) : '게시된 공지가 없습니다.', 'ch-notice-status'));
    bw.appendChild(el('label', '', '제목', 'ch-notice-lb'));
    var ti = el('input', '', undefined, 'ch-input');
    ti.id = 'chNoticeTitle'; ti.type = 'text'; ti.maxLength = 80; ti.placeholder = '예: 12월 20일 주일 예배 시간 안내';
    ti.value = n ? (n.title || '') : '';
    bw.appendChild(ti);
    bw.appendChild(el('label', '', '내용', 'ch-notice-lb'));
    var bo = el('textarea', '', undefined, 'ch-input');
    bo.id = 'chNoticeBody'; bo.rows = 6; bo.placeholder = '유초등부 전체에게 전할 내용을 적어 주세요.';
    bo.value = n ? (n.body || '') : '';
    bw.appendChild(bo);
    bw.appendChild(el('div', '', '새로 게시하거나 수정하면 새 공지가 되어, 확인했던 사람에게도 다시 팝업으로 보여요.', 'ch-notice-note'));
    var msg = el('div', '', loadErr || '', 'ch-notice-msg'); msg.id = 'chNoticeMsg';
    if (loadErr) msg.style.color = '#b91c1c';
    bw.appendChild(msg);
    card.appendChild(bw);

    var ft = el('div', '', undefined, 'ch-notice-foot');
    var acts = el('div', '', undefined, 'ch-notice-adm-acts');
    var save = el('button', '', n ? '수정해서 다시 게시' : '📢 전체공지 게시', 'ch-btn primary');
    save.id = 'chNoticeSave'; save.type = 'button';
    var del = null;
    if (n) { del = el('button', '', '내리기', 'ch-btn danger'); del.id = 'chNoticeDelete'; del.type = 'button'; }
    var cancel = el('button', '', '닫기', 'ch-btn'); cancel.id = 'chNoticeCancel'; cancel.type = 'button'; cancel.onclick = closeOv;
    acts.appendChild(save); if (del) acts.appendChild(del); acts.appendChild(cancel);
    if (del) acts.className += ' has-del';
    ft.appendChild(acts);
    card.appendChild(ft);

    save.onclick = function () {
      var title = ti.value.trim(), body = bo.value.trim();
      if (!title) { msg.style.color = '#b91c1c'; msg.textContent = '제목을 입력하세요.'; ti.focus(); return; }
      if (!body) { msg.style.color = '#b91c1c'; msg.textContent = '내용을 입력하세요.'; bo.focus(); return; }
      msg.style.color = '#64748b'; msg.textContent = '저장 중...';
      save.disabled = true; if (del) del.disabled = true; cancel.disabled = true;
      var rec = {
        id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        title: title, body: body, updatedAt: Date.now(), updatedBy: u.name || ''
      };
      req(NOTICE, 'PUT', rec).then(function () {
        closeOv();
        toast('📢 전체공지가 게시되었습니다.');
      }).catch(function (e) {
        save.disabled = false; if (del) del.disabled = false; cancel.disabled = false;
        msg.style.color = '#b91c1c'; msg.textContent = '저장 실패: ' + e.message;
      });
    };
    if (del) del.onclick = function () {
      if (!confirm('전체공지를 내릴까요?\n내리면 유초등부 화면에 더 이상 공지가 뜨지 않습니다.')) return;
      del.disabled = true; save.disabled = true; cancel.disabled = true;
      msg.style.color = '#64748b'; msg.textContent = '내리는 중...';
      req(NOTICE, 'DELETE').then(function () {
        closeOv();
        toast('전체공지를 내렸습니다.');
      }).catch(function (e) {
        del.disabled = false; save.disabled = false; cancel.disabled = false;
        msg.style.color = '#b91c1c'; msg.textContent = '내리기 실패: ' + e.message;
      });
    };

    showOverlay('admin', 'notice-admin', card);
    if (!n) setTimeout(function () { try { ti.focus(); } catch (e) {} }, 30);
  }
})();
