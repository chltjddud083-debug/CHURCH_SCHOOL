/* 유초등부 공지: 관리자 작성·수정·내리기(공통/유치부/초등부) + 회원 팝업
   - 저장 경로는 Firebase 보안 규칙(church_*)에 맞춰 church_notice / church_notice_read 를 쓴다.
   - church_notice/<대상> = { id, title, body, target, updatedAt, updatedBy } (대상: all / kinder / elem)
   - 예전에 하나만 저장하던 { id, title, body } 는 '공통' 공지로 읽는다. */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var NOTICE = 'church_notice';
  var READ = 'church_notice_read';
  var SEEN_PREFIX = 'church_notice_seen_';
  var TARGETS = [['all', '공통'], ['kinder', '유치부'], ['elem', '초등부']];
  var TLABEL = { all: '공통', kinder: '유치부', elem: '초등부' };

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
  function isAdmin(u) { return !!u && ((window.CH && window.CH.cls) ? window.CH.cls.canAdmin(u) : u.role === 'admin'); }
  function noticeId(n) { return n && (n.id || (n.updatedAt ? 't' + n.updatedAt : '')) || ''; }
  function pad(x) { return (x < 10 ? '0' : '') + x; }
  function fmtDate(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* ---------- 공지 대상 ---------- */
  function normTarget(t) {
    var s = String(t == null ? '' : t).trim();
    if (s === 'kinder' || s === '유치부' || s === '유치') return 'kinder';
    if (s === 'elem' || s === '초등부' || s === '초등') return 'elem';
    return 'all';
  }
  /* church_notice 값을 대상별 공지 { all / kinder / elem } 로 읽는다 */
  function parseNotices(data) {
    var out = {};
    if (!data || typeof data !== 'object') return out;
    if (data.title && data.body) {
      var t0 = normTarget(data.target);
      out[t0] = { id: data.id, title: data.title, body: data.body, target: t0, updatedAt: data.updatedAt, updatedBy: data.updatedBy };
    }
    Object.keys(data).forEach(function (k) {
      var n = data[k];
      if (n && typeof n === 'object' && n.title && n.body) out[normTarget(n.target || k)] = n;
    });
    return out;
  }
  /* 회원이 볼 수 있는 공지: 공통 + 자기 부서(유치부/초등부) */
  function myTargets(u) {
    var d = C.divOf ? C.divOf(u) : '';
    return d ? ['all', d] : ['all'];
  }
  function visibleNotices(map, u) {
    var list = [];
    myTargets(u).forEach(function (t) { if (map[t]) list.push({ t: t, n: map[t] }); });
    list.sort(function (a, b) { return (b.n.updatedAt || 0) - (a.n.updatedAt || 0); });
    return list;
  }

  /* ---------- 확인한 공지 기록 ---------- */
  function getSeenMap(u) {
    try {
      var raw = localStorage.getItem(SEEN_PREFIX + u.key) || '';
      if (!raw) return {};
      if (raw.charAt(0) === '{') {
        var o = JSON.parse(raw);
        return o && typeof o === 'object' ? o : {};
      }
      var m = {}; m[raw] = 1; return m; /* 예전에는 공지 id 하나만 저장했다 */
    } catch (e) { return {}; }
  }
  function setSeen(u, id) {
    try {
      var m = getSeenMap(u); m[id] = Date.now();
      localStorage.setItem(SEEN_PREFIX + u.key, JSON.stringify(m));
    } catch (e) {}
  }
  function seenIds(rec) {
    var m = {};
    if (!rec) return m;
    if (typeof rec === 'string') { m[rec] = 1; return m; }
    if (rec.ids && typeof rec.ids === 'object') Object.keys(rec.ids).forEach(function (k) { m[k] = 1; });
    if (rec.id) m[rec.id] = 1;
    return m;
  }

  var ov = null, ovKey = '', queue = [], presented = {}, remoteSeen = {};
  function closeOv() {
    var o = ov;
    ov = null; ovKey = '';
    if (!o) return;
    if (window.MH) window.MH.close(o);   /* 뒤로가기 몫으로 쌓아 둔 모달 히스토리를 정리 */
    if (o.parentNode) o.parentNode.removeChild(o);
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
    if (window.MH) window.MH.open(ov, closeOv);   /* 팝업이 떠 있을 때 뒤로가기 → 이 팝업만 닫힘 */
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

  /* ---------- 회원에게 보여줄 공지 팝업 ---------- */
  function showNotice(n, u, id, target) {
    var card = el('div', '', undefined, 'ch-notice-card');
    var hd = el('div', '', undefined, 'ch-notice-hd');
    var tag = el('div', '', undefined, 'ch-notice-tag');
    tag.appendChild(el('span', '', target === 'all' ? '📢 전체공지' : '📢 ' + TLABEL[target] + ' 공지'));
    tag.appendChild(el('span', '', fmtDate(n.updatedAt), 'ch-notice-date'));
    hd.appendChild(tag);
    card.appendChild(hd);

    var bw = el('div', '', undefined, 'ch-notice-bodywrap');
    bw.appendChild(el('h2', '', n.title || '', 'ch-notice-title'));
    bw.appendChild(el('div', '', n.body || '', 'ch-notice-content'));
    card.appendChild(bw);

    var ft = el('div', '', undefined, 'ch-notice-foot');
    /* 앞으로 이 공지는 보지 않기 — 체크하고 확인을 눌렀을 때만 확인 기록을 남긴다 */
    var lab = el('label', '', undefined, 'ch-notice-dont');
    var cb = document.createElement('input');
    cb.type = 'checkbox'; cb.id = 'chNoticeDontAgain'; cb.className = 'ch-notice-dont-cb';
    lab.appendChild(cb);
    lab.appendChild(el('span', '', '앞으로 이 공지는 보지 않기'));
    ft.appendChild(lab);
    ft.appendChild(el('div', '', '체크하고 확인을 누르면 이 공지가 다시 뜨지 않아요.', 'ch-notice-hint'));
    var ok = el('button', '', '확인', 'ch-notice-ok');
    ok.id = 'chNoticeConfirm'; ok.type = 'button';
    ok.onclick = function () {
      if (ok.disabled) return;
      ok.disabled = true;
      if (cb.checked) {
        setSeen(u, id);
        remoteSeen[id] = Date.now();
        /* 다른 기기에서 로그인해도 다시 뜨지 않도록 계정별 확인 기록을 Firebase에 남긴다 */
        req(READ + '/' + encodeURIComponent(u.key), 'PUT', { id: id, ids: remoteSeen, at: Date.now(), name: u.name || '' }).catch(function () {});
      }
      closeOv();
      setTimeout(function () { nextNotice(u); }, 0);
    };
    ft.appendChild(ok);
    card.appendChild(ft);
    showOverlay('n:' + id, 'notice-popup', card);
  }

  function nextNotice(u) {
    if (ov) return;
    while (queue.length) {
      var it = queue.shift();
      var id = noticeId(it.n);
      if (!id || presented[id]) continue;
      presented[id] = 1;
      showNotice(it.n, u, id, it.t);
      return;
    }
  }

  C.noticeCheck = function (u) {
    if (!u || !u.key) return;
    if (ov) return; /* 팝업·관리자 모달이 떠 있으면 건드리지 않는다 */
    req(NOTICE, 'GET').then(function (data) {
      var list = visibleNotices(parseNotices(data), u);
      if (!list.length) return;
      return req(READ + '/' + encodeURIComponent(u.key), 'GET').then(function (rec) {
        var remote = seenIds(rec), local = getSeenMap(u), pend = [];
        list.forEach(function (it) {
          var id = noticeId(it.n);
          if (!id) return;
          if (local[id] || remote[id]) return;
          pend.push(it);
        });
        if (!pend.length) return;
        remoteSeen = remote;
        queue = pend;
        nextNotice(u);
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
    b.onclick = function () { openAdmin(u); };
    bar.appendChild(b);
    /* 부서줄(← 부서 선택 | 유초등부) 오른쪽 끝에 넣는다.
       버튼 높이를 부서줄 높이(26/24px)에 딱 맞춰(hub.css) 부서줄이 늘지 않게 하므로,
       아래 메뉴·아이콘 위치는 그대로이고 위 「로그아웃」과는 머리줄 여백만큼만 떨어진다. */
    var nav = wrap.querySelector('.ch-nav');
    if (nav) { nav.appendChild(bar); wrap.className += ' has-admbar'; }
    else wrap.appendChild(bar);
  };

  function openAdmin(u) {
    if (!isAdmin(u)) return;
    req(NOTICE, 'GET').then(function (data) {
      renderAdmin(u, parseNotices(data), '');
    }).catch(function (e) {
      renderAdmin(u, {}, '공지를 불러오지 못했습니다: ' + e.message);
    });
  }

  function renderAdmin(u, map, loadErr) {
    var card = el('div', '', undefined, 'ch-notice-card ch-notice-admin-card');
    var hd = el('div', '', undefined, 'ch-notice-hd');
    var tag = el('div', '', undefined, 'ch-notice-tag');
    tag.appendChild(el('span', '', '📢 공지 관리'));
    var x = el('button', '', '✕', 'ch-notice-x'); x.id = 'chNoticeAdminClose'; x.type = 'button'; x.title = '닫기';
    x.onclick = closeOv;
    tag.appendChild(x);
    hd.appendChild(tag);
    hd.appendChild(el('div', '', '관리자만 작성·수정·내리기 할 수 있습니다', 'ch-notice-sub'));
    card.appendChild(hd);

    var bw = el('div', '', undefined, 'ch-notice-bodywrap');
    /* 대상별 게시 상태 */
    var sum = el('div', '', undefined, 'ch-notice-sum');
    TARGETS.forEach(function (t) {
      var chip = el('span', '', TLABEL[t[0]] + ' · ' + (map[t[0]] ? '게시 중' : '없음'), 'ch-notice-chip t-' + t[0] + (map[t[0]] ? ' on' : ''));
      sum.appendChild(chip);
    });
    bw.appendChild(sum);

    bw.appendChild(el('label', '', '공지 대상', 'ch-notice-lb'));
    var sel = el('select', '', undefined, 'ch-input ch-notice-target');
    sel.id = 'chNoticeTarget';
    TARGETS.forEach(function (t) {
      var o = document.createElement('option');
      o.value = t[0]; o.textContent = t[1] + (map[t[0]] ? ' (게시 중)' : '');
      sel.appendChild(o);
    });
    bw.appendChild(sel);
    var status = el('div', '', '', 'ch-notice-status'); status.id = 'chNoticeStatus';
    bw.appendChild(status);
    bw.appendChild(el('label', '', '제목', 'ch-notice-lb'));
    var ti = el('input', '', undefined, 'ch-input');
    ti.id = 'chNoticeTitle'; ti.type = 'text'; ti.maxLength = 80; ti.placeholder = '예: 12월 20일 주일 예배 시간 안내';
    bw.appendChild(ti);
    bw.appendChild(el('label', '', '내용', 'ch-notice-lb'));
    var bo = el('textarea', '', undefined, 'ch-input');
    bo.id = 'chNoticeBody'; bo.rows = 6; bo.placeholder = '해당 부서 회원에게 전할 내용을 적어 주세요.';
    bw.appendChild(bo);
    bw.appendChild(el('div', '', '공통은 전체 회원에게, 유치부·초등부는 그 부서 회원에게만 보여요. 새로 게시하면 확인했던 사람에게도 다시 팝업으로 보여요.', 'ch-notice-note'));
    var msg = el('div', '', loadErr || '', 'ch-notice-msg'); msg.id = 'chNoticeMsg';
    if (loadErr) msg.style.color = '#b91c1c';
    bw.appendChild(msg);
    card.appendChild(bw);

    var ft = el('div', '', undefined, 'ch-notice-foot');
    var acts = el('div', '', undefined, 'ch-notice-adm-acts');
    var save = el('button', '', '', 'ch-btn primary');
    save.id = 'chNoticeSave'; save.type = 'button';
    var del = el('button', '', '내리기', 'ch-btn danger'); del.id = 'chNoticeDelete'; del.type = 'button';
    var cancel = el('button', '', '닫기', 'ch-btn'); cancel.id = 'chNoticeCancel'; cancel.type = 'button'; cancel.onclick = closeOv;
    acts.appendChild(save); acts.appendChild(del); acts.appendChild(cancel);
    ft.appendChild(acts);
    card.appendChild(ft);

    var cur = 'all';
    function applyTarget(t) {
      cur = t;
      var n = map[t] || null;
      status.textContent = n ? '✅ ' + TLABEL[t] + ' 공지 게시 중 · ' + fmtDate(n.updatedAt) : TLABEL[t] + ' · 게시된 공지가 없습니다.';
      ti.value = n ? (n.title || '') : '';
      bo.value = n ? (n.body || '') : '';
      save.textContent = n ? '수정해서 다시 게시' : '📢 ' + TLABEL[t] + ' 공지 게시';
      del.style.display = n ? '' : 'none';
      acts.className = 'ch-notice-adm-acts' + (n ? ' has-del' : '');
    }
    applyTarget('all');
    sel.onchange = function () {
      msg.textContent = '';
      applyTarget(sel.value);
      if (window.innerWidth > 420) { try { ti.focus(); } catch (e) {} }
    };

    function busy(on) {
      save.disabled = on; del.disabled = on; cancel.disabled = on;
    }
    save.onclick = function () {
      var title = ti.value.trim(), body = bo.value.trim(), target = cur;
      if (!title) { msg.style.color = '#b91c1c'; msg.textContent = '제목을 입력하세요.'; ti.focus(); return; }
      if (!body) { msg.style.color = '#b91c1c'; msg.textContent = '내용을 입력하세요.'; bo.focus(); return; }
      msg.style.color = '#64748b'; msg.textContent = '저장 중...';
      busy(true);
      var rec = {
        id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        title: title, body: body, target: target, updatedAt: Date.now(), updatedBy: u.name || ''
      };
      req(NOTICE + '/' + target, 'PUT', rec).then(function () {
        closeOv();
        toast('📢 ' + TLABEL[target] + ' 공지가 게시되었습니다.');
      }).catch(function (e) {
        /* 예전 규칙·자료 구조만 허용되는 경우: 한 건짜리 공지로 저장한다 */
        return req(NOTICE, 'PUT', rec).then(function () {
          closeOv();
          toast('📢 ' + TLABEL[target] + ' 공지가 게시되었습니다.');
        }).catch(function () {
          busy(false);
          msg.style.color = '#b91c1c'; msg.textContent = '저장 실패: ' + e.message;
        });
      });
    };
    del.onclick = function () {
      var target = cur, n = map[target];
      if (!n) return;
      if (!confirm(TLABEL[target] + ' 공지를 내릴까요?\n내리면 ' + (target === 'all' ? '유초등부 화면' : TLABEL[target] + ' 회원 화면') + '에 더 이상 공지가 뜨지 않습니다.')) return;
      busy(true);
      msg.style.color = '#64748b'; msg.textContent = '내리는 중...';
      req(NOTICE + '/' + target, 'DELETE').then(function () {
        closeOv();
        toast('📢 ' + TLABEL[target] + ' 공지를 내렸습니다.');
      }).catch(function (e) {
        return req(NOTICE, 'DELETE').then(function () {
          closeOv();
          toast('📢 ' + TLABEL[target] + ' 공지를 내렸습니다.');
        }).catch(function () {
          busy(false);
          msg.style.color = '#b91c1c'; msg.textContent = '내리기 실패: ' + e.message;
        });
      });
    };

    showOverlay('admin', 'notice-admin', card);
    if (!map.all) setTimeout(function () { try { ti.focus(); } catch (e) {} }, 30);
  }
})();
