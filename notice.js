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

  /* ---------- 공지 캐시(localStorage): 서버 응답을 기다리지 않고 바로 보여 주기 위한 것 ----------
     · 공지 내용은 church_notice_cache_v1, 서버 읽음 기록은 회원별로 따로 저장한다.
     · 캐시가 낡았을 수 있으므로 서버 응답이 오면 항상 다시 확인하고,
       캐시로 띄운 팝업이 서버 읽음 기록에 이미 읽은 것으로 나오면 바로 닫는다. */
  var NOTICE_CACHE = 'church_notice_cache_v1';
  var READ_CACHE_PREFIX = 'church_notice_read_cache_';
  function cacheNoticeGet() {
    try {
      var raw = localStorage.getItem(NOTICE_CACHE);
      if (!raw) return null;
      var o = JSON.parse(raw);
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  function cacheNoticeSet(data) {
    try { if (data && typeof data === 'object') localStorage.setItem(NOTICE_CACHE, JSON.stringify(data)); } catch (e) {}
  }
  function noticeCachePut(target, rec) {
    var m = parseNotices(cacheNoticeGet());
    m[target] = rec;
    cacheNoticeSet(m);
  }
  function noticeCacheDel(target) {
    var m = parseNotices(cacheNoticeGet());
    delete m[target];
    cacheNoticeSet(m);
  }
  function readCacheGet(u) {
    try {
      var raw = localStorage.getItem(READ_CACHE_PREFIX + u.key);
      if (!raw) return null;
      var o = JSON.parse(raw);
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  function readCacheSet(u, ids) {
    try { if (ids && typeof ids === 'object') localStorage.setItem(READ_CACHE_PREFIX + u.key, JSON.stringify(ids)); } catch (e) {}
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
  function toast(msg, ms) {
    var t = document.getElementById('chNoticeToast');
    if (!t) { t = el('div', '', undefined, 'ch-notice-toast'); t.id = 'chNoticeToast'; document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, ms || 2400);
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
    /* 읽음 확인: 「✅ 확인했어요」를 누르면 확인한 교사로 기록되고(church_notice_read) 이 기기에서는 다시 뜨지 않는다.
       서버 저장이 실패해도 기기에는 남기고 팝업은 닫는다(안전 처리). */
    ft.appendChild(el('div', '', '「✅ 확인했어요」를 누르면 읽음으로 기록되고 다시 뜨지 않아요.', 'ch-notice-hint'));
    var acts = el('div', 'display:flex;gap:6px;align-items:stretch;');
    var ok = el('button', '', '✅ 확인했어요', 'ch-notice-ok');
    ok.id = 'chNoticeConfirm'; ok.type = 'button';
    ok.style.flex = '1 1 auto';
    ok.onclick = function () {
      if (ok.disabled) return;
      ok.disabled = true;
      markRead(u, id, function () { closeOv(); setTimeout(function () { nextNotice(u); }, 0); });
    };
    var later = el('button', '', '나중에', 'ch-btn sm'); later.type = 'button';
    later.title = '읽음 확인을 남기지 않고 닫기 (다음에 다시 보여요)';
    later.style.flex = '0 0 auto';
    later.onclick = function () { closeOv(); setTimeout(function () { nextNotice(u); }, 0); };
    acts.appendChild(ok); acts.appendChild(later);
    ft.appendChild(acts);
    card.appendChild(ft);
    showOverlay('n:' + id, 'notice-popup', card);
  }
  /* 읽음 확인 기록: church_notice_read/<ukey> = { id, ids: {공지id: 시각}, at, name } */
  function markRead(u, id, cb) {
    var ids = {};
    Object.keys(remoteSeen || {}).forEach(function (k) { ids[k] = remoteSeen[k]; });
    ids[id] = Date.now();
    remoteSeen = ids;
    setSeen(u, id);
    readCacheSet(u, ids);
    req(READ + '/' + encodeURIComponent(u.key), 'PUT', { id: id, ids: ids, at: Date.now(), name: u.name || '' })
      .then(function () { if (cb) cb(); })
      .catch(function () { toast('확인을 서버에 저장하지 못했습니다(이 기기에는 저장됨)'); if (cb) cb(); });
  }
  /* 어떤 공지를 누가 확인했는지 — reads(church_notice_read 전체)에서 names 를 모은다 */
  function readNames(reads, nid) {
    var out = [];
    Object.keys(reads || {}).forEach(function (k) {
      var r = reads[k];
      if (!r) return;
      var m = seenIds(r);
      if (!m[nid]) return;
      out.push({ name: r.name || k, at: Number(m[nid]) || 0 });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return out;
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

  function mergeSeen(a, b) {
    var out = {};
    Object.keys(b || {}).forEach(function (k) { out[k] = b[k]; });
    Object.keys(a || {}).forEach(function (k) { out[k] = a[k]; });
    return out;
  }
  C.noticeCheck = function (u, force) {
    if (!u || !u.key) return;
    if (ov) return; /* 팝업·관리자 모달이 떠 있으면 건드리지 않는다 */
    if (force) presented = {};
    var cachedN = cacheNoticeGet(), cachedR = readCacheGet(u);
    function consider(list, remote) {
      if (!list.length) return;
      var local = getSeenMap(u), pend = [];
      list.forEach(function (it) {
        var id = noticeId(it.n);
        if (!id || presented[id]) return;
        /* 공지 알림을 눌러 들어온 경우(force)에는 이미 확인했어도 팝업을 다시 띄운다 */
        if (!force && (local[id] || (remote && remote[id]))) return;
        pend.push(it);
      });
      if (!pend.length) return;
      if (remote) remoteSeen = mergeSeen(remote, remoteSeen);
      if (ov) {
        pend.forEach(function (it) {
          var id = noticeId(it.n);
          if (!queue.some(function (q) { return noticeId(q.n) === id; })) queue.push(it);
        });
        return;
      }
      queue = pend;
      nextNotice(u);
    }
    /* 캐시 우선: 이전에 받아 둔 공지와 읽음 스냅샷이 있으면 서버 응답을 기다리지 않고 바로 띄운다 */
    if (cachedN && cachedR) consider(visibleNotices(parseNotices(cachedN), u), cachedR);
    /* 공지 내용과 내 읽음 기록을 병렬로 요청한다 */
    var pNotice = req(NOTICE, 'GET').then(function (data) { cacheNoticeSet(data); return data; });
    var pRead = req(READ + '/' + encodeURIComponent(u.key), 'GET')
      .then(function (rec) { var s = seenIds(rec); readCacheSet(u, s); return { ok: true, seen: s }; },
            function () { return { ok: false, seen: cachedR || null }; });
    Promise.all([pNotice, pRead]).then(function (res) {
      var list = visibleNotices(parseNotices(res[0]), u);
      var r = res[1], remote = r.seen;
      if (!r.ok && !remote) return;   /* 읽음 기록을 확인할 수 없으면 이미 읽은 공지가 다시 뜨지 않게 띄우지 않는다 */
      /* 캐시로 띄운 팝업이 서버 기준으로 이미 읽은 공지면 바로 닫는다 (다시 뜨는 회귀 방지) */
      if (!force && remote && ov && ovKey.indexOf('n:') === 0) {
        var curId = ovKey.slice(2), local = getSeenMap(u);
        if (local[curId] || remote[curId]) {
          presented[curId] = 1;
          closeOv();
          setTimeout(function () { nextNotice(u); }, 0);
        }
      }
      consider(list, remote);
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
    bar.appendChild(window.CH.adminMark(b));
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
      var map = parseNotices(data);
      /* 확인 명단(church_notice_read)은 규칙에 따라 못 읽을 수 있으니 실패는 null 로 넘긴다 */
      return req(READ, 'GET').catch(function () { return null; }).then(function (reads) {
        renderAdmin(u, map, '', reads);
      });
    }).catch(function (e) {
      renderAdmin(u, {}, '공지를 불러오지 못했습니다: ' + e.message, {});
    });
  }

  function renderAdmin(u, map, loadErr, reads) {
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
    /* 확인한 교사 수·명단 — 공지를 고를 때마다 그 공지 기준으로 새로 그린다 */
    var readBox = el('div', 'font-size:12.5px;color:#0f766e;font-weight:700;margin:2px 0 6px;line-height:1.45;');
    bw.appendChild(readBox);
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
    acts.appendChild(window.CH.adminMark(save)); acts.appendChild(window.CH.adminMark(del)); acts.appendChild(cancel);
    ft.appendChild(acts);
    card.appendChild(ft);

    var cur = 'all', formGuard = null;
    function applyTarget(t) {
      cur = t;
      var n = map[t] || null;
      status.textContent = n ? '✅ ' + TLABEL[t] + ' 공지 게시 중 · ' + fmtDate(n.updatedAt) : TLABEL[t] + ' · 게시된 공지가 없습니다.';
      readBox.textContent = '';
      readBox.style.color = '#0f766e';
      if (n) {
        var nid = noticeId(n), list = readNames(reads, nid);
        if (reads === null) { readBox.style.color = '#b45309'; readBox.textContent = '✅ 확인 명단을 불러오지 못했습니다 (규칙에서 목록 읽기가 막혀 있을 수 있습니다).'; }
        else readBox.textContent = '✅ 확인한 교사 ' + list.length + '명' + (list.length ? ' — ' + list.map(function (x) { return x.name; }).join(', ') : ' (아직 없음)');
      }
      ti.value = n ? (n.title || '') : '';
      bo.value = n ? (n.body || '') : '';
      save.textContent = n ? '수정해서 다시 게시' : '📢 ' + TLABEL[t] + ' 공지 게시'; window.CH.adminMark(save);
      del.style.display = n ? '' : 'none';
      acts.className = 'ch-notice-adm-acts' + (n ? ' has-del' : '');
    }
    applyTarget('all');
    sel.onchange = function () {
      msg.textContent = '';
      applyTarget(sel.value);
      if (formGuard) formGuard.reset();   /* 대상을 바꾸면 그 공지 내용이 처음 값이 된다 */
      if (window.innerWidth > 420) { try { ti.focus(); } catch (e) {} }
    };

    function busy(on) {
      save.disabled = on; del.disabled = on; cancel.disabled = on;
    }

    /* 공지 게시 시 푸시 발송 대기 기록을 남긴다. 실제 발송은 GitHub Actions가
       church_push_queue를 주기적으로 확인해 공지 알림 켠 회원에게 보낸다. */
    function queuePush(rec) {
      return req('church_push_queue', 'POST', {
        type: 'notice', title: rec.title, body: String(rec.body || '').slice(0, 500),
        target: rec.target, at: Date.now(), by: rec.updatedBy || '', tries: 0
      });
    }
    /* 공지 저장이 끝나면 곧바로 모달을 닫고 완료 토스트를 띄운다.
       푸시 대기열 등록은 백그라운드로 보내고, 실패하면 한 번 더 시도한 뒤 경고 토스트만 띄운다 */
    function finishSave(rec, target) {
      closeOv();
      toast('📢 ' + TLABEL[target] + ' 공지가 게시되었습니다.');
      busy(false);
      queuePush(rec).catch(function () {
        return new Promise(function (res) { setTimeout(res, 600); }).then(function () { return queuePush(rec); });
      }).catch(function () {
        toast('⚠️ 공지는 게시됐지만 푸시 알림 등록에 실패했어요.', 4200);
      });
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
        noticeCachePut(target, rec);
        finishSave(rec, target);
      }).catch(function (e) {
        /* 예전 규칙·자료 구조만 허용되는 경우: 한 건짜리 공지로 저장한다 */
        return req(NOTICE, 'PUT', rec).then(function () {
          cacheNoticeSet(rec);
          finishSave(rec, target);
        }).catch(function () {
          busy(false);
          msg.style.color = '#b91c1c'; msg.textContent = '저장 실패: ' + e.message;
        });
      });
    };
    del.onclick = async function () {
      var target = cur, n = map[target];
      if (!n) return;
      if (!(await C.confirm(TLABEL[target] + ' 공지를 내릴까요?\n내리면 ' + (target === 'all' ? '유초등부 화면' : TLABEL[target] + ' 회원 화면') + '에 더 이상 공지가 뜨지 않습니다.'))) return;
      busy(true);
      msg.style.color = '#64748b'; msg.textContent = '내리는 중...';
      req(NOTICE + '/' + target, 'DELETE').then(function () {
        noticeCacheDel(target);
        closeOv();
        toast('📢 ' + TLABEL[target] + ' 공지를 내렸습니다.');
      }).catch(function (e) {
        return req(NOTICE, 'DELETE').then(function () {
          noticeCacheDel(target);
          closeOv();
          toast('📢 ' + TLABEL[target] + ' 공지를 내렸습니다.');
        }).catch(function () {
          busy(false);
          msg.style.color = '#b91c1c'; msg.textContent = '내리기 실패: ' + e.message;
        });
      });
    };

    showOverlay('admin', 'notice-admin', card);
    formGuard = window.CH.guardClose(card, closeOv);
    cancel.onclick = formGuard.close;
    if (window.MH) window.MH.open(ov, formGuard.close);   /* 뒤로가기로 닫을 때도 같은 경고 */
    if (!map.all) setTimeout(function () { try { ti.focus(); } catch (e) {} }, 30);
  }
})();
