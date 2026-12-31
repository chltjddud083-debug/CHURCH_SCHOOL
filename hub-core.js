/* 메뉴/로그인 화면 공통 도우미 (window.CH) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH = {};
  C.FB = 'https://churchschool-7aad6-default-rtdb.firebaseio.com';
  C.RESET_CODE = '0833';
  C.secure = !!(window.FBA && window.FBA.on);
  C.DEPTS = ['유초등부', '중고등부'];
  C.PK = { '유초등부': 'elem', '중고등부': 'mid' };
  C.PLABEL = { none: '회계 접근 불가', view: '회계 보기', edit: '수정 가능' };
  C.HUB_TAB_KEY = 'church_hub_tab';
  C.APP_URL = 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/';
  C.INPUT = 'width:100%;box-sizing:border-box;padding:11px;font-size:15px;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:10px;';
  C.BTN = 'width:100%;padding:12px;font-size:16px;font-weight:700;border:0;border-radius:8px;background:#1d4ed8;color:#fff;cursor:pointer;';

  C.ukey = function (n) { return 'u_' + sha256('user:' + String(n).trim().toLowerCase()).slice(0, 20); };
  C.newSalt = function () { return Math.random().toString(36).slice(2) + Date.now().toString(36); };
  /* body 가 undefined 면 본문 없이 보낸다. null 은 '값을 지운다'는 뜻이므로 반드시 JSON 'null' 로 보내야 한다
     (본문 없이 보내면 파이어베이스가 400 "No data supplied." 로 거절한다) */
  C.api = function (path, method, body) {
    var hasBody = body !== undefined;
    return fetch(C.FB + '/church_users' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) {
          var msg = '';
          try { var j = JSON.parse(t); msg = (j && j.error) || ''; } catch (e) {}
          throw new Error('서버 오류 (' + r.status + ')' + (msg ? ' — ' + msg : ''));
        }, function () { throw new Error('서버 오류 (' + r.status + ')'); });
      }
      return r.json();
    });
  };
  /* ================= 탭 캐시 (메모리 + localStorage) =================
     탭을 오갈 때 같은 경로를 다시 받지 않고, 받아 둔 값으로 먼저 화면을 그린 뒤 백그라운드에서 최신값을 확인한다.
     · 메모리(MEM)와 기기 저장소(localStorage, ch_cache_<회원key>_<경로>)에 함께 둔다.
       새로고침(F5)하거나 앱을 다시 열어도 마지막으로 받아 둔 값이 있으면 곧바로(0.1초 안에) 먼저 그린다.
     · 회원 key 별로 네임스페이스를 나눠 다른 계정의 데이터가 섞이지 않게 한다. 로그아웃하면 캐시를 모두 비운다.
     · 기기 저장소가 꽉 찼거나(QuotaExceededError) 저장된 값이 깨졌으면 조용히 넘어가고 서버에서 다시 받는다.
     · 화면은 받아 둔 값을 그대로 들고 고치므로(예: 출석 체크 후 저장) 저장이 끝난 값이 캐시에도 그대로 남는다.
     · 저장이 실패하면 화면이 load() 로 서버 값을 다시 받아 캐시도 서버 값으로 되돌아간다. */
  var MEM = {}, MEM_NS = null, CH_PREFIX = 'ch_cache_';
  var ETAG = {}, FETCHED_AT = {}, INFLIGHT = {}; /* 경로별 ETag·마지막 서버 확인 시각·진행 중 요청 (중복 다운로드 방지) */
  function store() { try { return window.localStorage || null; } catch (e) { return null; } }
  function cacheNs() {
    try { var u = C.getUser ? C.getUser() : null; if (u && u.key) return String(u.key); } catch (e) {}
    return 'guest';
  }
  function syncNs() {
    var n = cacheNs();
    if (n !== MEM_NS) { MEM = {}; MEM_NS = n; ETAG = {}; FETCHED_AT = {}; INFLIGHT = {}; }
    return n;
  }
  function lsKey(ns, p) { return CH_PREFIX + ns + '_' + encodeURIComponent(p); }
  function lsPurge(filter) {
    var s = store(); if (!s) return;
    try {
      var dead = [];
      for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k && k.indexOf(CH_PREFIX) === 0 && filter(k)) dead.push(k); }
      dead.forEach(function (k) { try { s.removeItem(k); } catch (e) {} });
    } catch (e) {}
  }
  C.cacheGet = function (p) {
    var ns = syncNs();
    if (Object.prototype.hasOwnProperty.call(MEM, p)) return MEM[p];
    var s = store(); if (!s) return undefined;
    var key = lsKey(ns, p), raw = null;
    try { raw = s.getItem(key); } catch (e) { return undefined; }
    if (raw == null) return undefined;
    try { var v = JSON.parse(raw); MEM[p] = v; return v; }
    catch (e) { try { s.removeItem(key); } catch (e2) {} return undefined; }
  };
  C.cacheSet = function (p, v) {
    var ns = syncNs();
    if (v === undefined) { C.cacheDrop(p); return v; }
    MEM[p] = v;
    var s = store(); if (!s) return v;
    var key = lsKey(ns, p), raw;
    try { raw = JSON.stringify(v); } catch (e) { return v; }
    /* 아주 큰 값은 기기 저장소에 넣지 않는다 (메모리 캐시만). 넣으려다 다른 경로 캐시까지
       밀어내면 다음에 열 때 전부 다시 받아야 해서 「불러오는 중...」이 길어진다 */
    if (raw.length > 2500000) return v;
    try { s.setItem(key, raw); }
    catch (e) {
      /* 기기 저장소가 꽉 찼을 때: 전부 지우지 말고 큰 캐시부터 하나씩 비우며 다시 저장해 본다.
         전부 지우면 학생 명단 같은 핵심 캐시까지 사라져 다음 진입이 처음부터 느려진다 */
      try {
        var others = [];
        for (var i = 0; i < s.length; i++) {
          var k = s.key(i);
          if (k && k !== key && k.indexOf(CH_PREFIX + ns + '_') === 0) {
            var old = ''; try { old = s.getItem(k) || ''; } catch (e3) {}
            others.push({ k: k, n: old.length });
          }
        }
        others.sort(function (a, b) { return b.n - a.n; });
        for (var j = 0; j < others.length; j++) {
          try { s.removeItem(others[j].k); } catch (e4) {}
          try { s.setItem(key, raw); break; } catch (e5) {}
        }
      } catch (e2) {}
    }
    return v;
  };
  C.cacheDrop = function (p) {
    var ns = syncNs();
    delete MEM[p]; delete ETAG[p]; delete FETCHED_AT[p];
    var s = store(); if (!s) return;
    try { s.removeItem(lsKey(ns, p)); } catch (e) {}
  };
  /* 캐시를 모두 비운다 (로그아웃·계정 전환 시). 다른 회원 네임스페이스에 남은 값까지 지운다 */
  C.cacheClear = function () {
    MEM = {}; MEM_NS = null; ETAG = {}; FETCHED_AT = {}; INFLIGHT = {};
    lsPurge(function () { return true; });
  };
  C.cacheKeys = function () { return Object.keys(MEM); };
  /* 응답이 오지 않을 때 무한정 「불러오는 중...」에 갇히지 않도록 8초 타임아웃을 건다 */
  C.TIMEOUT_MS = 8000;
  C.fetchTimeout = function (url, opt, ms) {
    ms = ms || C.TIMEOUT_MS || 8000;
    opt = opt || {};
    var ctrl = null;
    try { if (typeof AbortController !== 'undefined') ctrl = new AbortController(); } catch (e) {}
    var o = {};
    Object.keys(opt).forEach(function (k) { o[k] = opt[k]; });
    if (ctrl) o.signal = ctrl.signal;
    var timer = null;
    var timeout = new Promise(function (_, reject) {
      timer = setTimeout(function () {
        var err = new Error('응답 시간 초과 (' + (ms >= 1000 ? Math.round(ms / 1000) + '초' : ms + 'ms') + ')');
        err.code = 'TIMEOUT';
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        reject(err);
      }, ms);
    });
    return Promise.race([fetch(url, o), timeout]).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  };
  /* 불러오기 실패 안내 + 「🔄 다시 시도」 버튼 */
  C.retryBox = function (node, err, retryFn) {
    if (!node) return;
    node.textContent = '';
    var box = C.el('div', 'padding:16px 10px;text-align:center;color:#b91c1c;font-weight:700;line-height:1.5;', undefined, 'ch-load-err');
    box.appendChild(C.el('div', 'margin-bottom:10px;word-break:keep-all;', '불러오기 실패: ' + (err && err.message ? err.message : String(err == null ? '' : err)), 'ch-load-err-msg'));
    var b = C.el('button', 'min-height:42px;padding:9px 18px;font-size:15px;', '🔄 다시 시도', 'ch-btn primary ch-retry-btn');
    b.type = 'button';
    b.onclick = function () {
      if (b.disabled) return;
      b.disabled = true; b.textContent = '불러오는 중...';
      try { if (retryFn) retryFn(); } catch (e) { C.retryBox(node, e, retryFn); }
    };
    box.appendChild(b);
    node.appendChild(box);
    return box;
  };
  /* 경로 하나를 서버에서 읽는다. 같은 경로를 동시에 여러 화면이 요청하면 한 번만 받고,
     방금(2.5초 안) 확인한 경로는 다시 받지 않으며, ETag로 안 바뀐 데이터는 본문 없이
     304만 받아 캐시 값을 그대로 쓴다. 반환 {v: 값, same: 안 바뀜} */
  C.fetchPath = function (p, force) {
    var cached = C.cacheGet(p);
    if (!force && cached !== undefined && FETCHED_AT[p] && Date.now() - FETCHED_AT[p] < 2500) {
      return Promise.resolve({ v: cached, same: true });
    }
    if (INFLIGHT[p]) return INFLIGHT[p];
    var headers = { 'X-Firebase-ETag': 'true' };
    if (ETAG[p] && cached !== undefined) headers['If-None-Match'] = ETAG[p];
    var job = C.fetchTimeout(C.FB + '/' + p + '.json', { cache: 'no-store', headers: headers }).then(function (r) {
      if (r.status === 304 && cached !== undefined) { FETCHED_AT[p] = Date.now(); return { v: cached, same: true }; }
      if (!r.ok) throw new Error('서버 오류 (' + r.status + ')');
      var et = null;
      try { et = r.headers && r.headers.get ? r.headers.get('ETag') : null; } catch (e) {}
      return r.json().then(function (v) {
        if (et) ETAG[p] = et;
        FETCHED_AT[p] = Date.now();
        return { v: v == null ? null : v, same: false };
      });
    });
    INFLIGHT[p] = job;
    function done() { if (INFLIGHT[p] === job) delete INFLIGHT[p]; }
    job.then(done, done);
    return job;
  };
  /* 여러 경로를 한 번에 읽는다.
     캐시가 모두 있으면 onData(vals, true) 로 곧바로 한 번, 서버 응답이 오면 값이 달라졌을 때만 onData(vals, false) 로 한 번 더.
     각 요청에 타임아웃을 걸고, onData(렌더링)가 던진 오류도 onError 로 넘겨 화면이 멈추지 않게 한다. */
  C.loadPaths = function (paths, onData, onError, soft) {
    var got = [], allHit = paths.length > 0, coreHit = paths.length > 0, i, softMap = {};
    (soft || []).forEach(function (p) { softMap[p] = 1; });
    function fail(e) { try { if (onError) onError(e); } catch (e2) {} }
    for (i = 0; i < paths.length; i++) {
      var v = C.cacheGet(paths[i]);
      if (v === undefined) {
        allHit = false;
        /* 핵심(soft 아님) 경로가 하나라도 없으면 먼저 그리지 않는다.
           soft 경로만 없으면 그 값은 null 로 두고 핵심 데이터로 곧바로 그린다.
           예전에는 11개 중 1개(생활기록부 등)만 없어도 전부 받을 때까지
           「불러오는 중...」만 보여 학생관리 진입이 느렸다 */
        if (!softMap[paths[i]]) coreHit = false;
        got.push(null);
      } else got.push(v);
    }
    if (coreHit) {
      try { onData(got, true); }
      catch (e) {
        if (allHit) {
          /* 캐시 값이 깨져 그리지 못했으면 그 캐시를 버리고 서버 값으로 다시 그린다 */
          allHit = false; coreHit = false;
          paths.forEach(function (p) { C.cacheDrop(p); });
          fail(e);
        }
        /* soft 값이 비어 그리지 못한 경우: 캐시는 버리지 않고 서버 응답으로 다시 그린다 */
        else coreHit = false;
      }
    }
    return Promise.all(paths.map(function (p) {
      return C.fetchPath(p)
        .catch(function (e) { if (softMap[p]) return { v: null, same: false }; throw e; });
    })).then(function (xs) {
      var out = xs.map(function (x) { return x.v == null ? null : x.v; });
      /* 안 바뀐(304·방금 확인) 경로는 다시 저장하지 않는다. 큰 JSON 을 매번
         문자열로 만들어 기기 저장소에 쓰는 일이 진입·폴링마다 반복돼 느렸다 */
      var changed = !coreHit;
      xs.forEach(function (x, k) {
        if (!x.same) { changed = true; C.cacheSet(paths[k], out[k]); }
      });
      if (changed) {
        try { onData(out, false); }
        catch (e) { fail(e); }
      }
      return out;
    }).catch(function (e) { fail(e); });
  };
  /* 저장 성공/실패 작은 표시 — 출석·달란트·학생·교사 정보 저장처럼 표시가 없던 저장에 쓴다 (회계 저장은 기존 표시 유지) */
  var saveToastTimer = null;
  C.saveToast = function (ok) {
    if (ok) C._lastSaveAt = Date.now();
    var t = document.getElementById('chSaveToast');
    if (!t) { t = document.createElement('div'); t.id = 'chSaveToast'; document.body.appendChild(t); }
    t.className = 'ch-toast' + (ok ? '' : ' bad');
    t.textContent = ok ? '저장됐어요' : '저장 실패, 다시 눌러주세요';
    clearTimeout(saveToastTimer);
    saveToastTimer = setTimeout(function () { t.className = 'ch-toast hide'; }, ok ? 1600 : 3200);
  };
  /* 앱 디자인 확인·알림·입력 팝업 (dialog.js) — 브라우저 기본 창을 대신한다 */
  C.confirm = function (message) { return window.CHDialog.confirm(message); };
  C.alert = function (message) { return window.CHDialog.alert(message); };
  C.prompt = function (message, def) { return window.CHDialog.prompt(message, def); };
  C.choice = function (message, options) { return window.CHDialog.choice(message, options); };
  /* 입력 폼 닫기 경고: 처음 값과 달라졌는데 저장 없이 닫으려 하면 확인창을 띄운다.
     방금 저장에 성공한 직후의 닫힘(저장 후 자동으로 닫히는 경우)은 묻지 않는다.
     확인창은 브라우저 기본 창(주소·도메인이 찍혀 나옴)이 아니라 앱 디자인 팝업으로 띄운다. */
  C.guardClose = function (root, closeFn) {
    var snap = null, asking = null;
    function values() {
      if (!root || !root.querySelectorAll) return '';
      /* 1226-27: contenteditable 리치 편집기(교제록 본문)도 작성 중 값으로 본다 */
      return [].filter.call(root.querySelectorAll('input, select, textarea, [contenteditable="true"]'), function (i) {
        if (i.getAttribute && i.getAttribute('contenteditable') === 'true') return true;
        return i.type !== 'hidden' && !i.readOnly;
      }).map(function (i) {
        if (i.getAttribute && i.getAttribute('contenteditable') === 'true') return String(i.innerHTML || '');
        return (i.type === 'checkbox' || i.type === 'radio') ? (i.checked ? '1' : '0') : String(i.value == null ? '' : i.value);
      }).join('\u0001');
    }
    function reset() { snap = values(); }
    setTimeout(reset, 0);   /* 폼이 다 그려진 뒤 처음 값을 찍는다 */
    function ask() {
      var ov = C.el('div', '', undefined, 'ch-modal-ov ch-guard-ov');
      ov.setAttribute('role', 'alertdialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', '작성 중인 내용이 사라져요. 닫을까요?');
      var card = C.el('div', 'background:#fff;border-radius:14px;max-width:340px;width:100%;padding:18px 16px 14px;box-sizing:border-box;box-shadow:0 18px 40px rgba(15,23,42,.28);text-align:center;');
      ov.appendChild(card);
      card.appendChild(C.el('div', 'font-size:28px;line-height:1;margin-bottom:8px;', '⚠️'));
      card.appendChild(C.el('div', 'font-weight:800;font-size:16px;color:#1e293b;line-height:1.45;word-break:keep-all;', '작성 중인 내용이 사라져요. 닫을까요?'));
      var acts = C.el('div', 'display:flex;gap:8px;margin-top:16px;');
      var cn = C.el('button', 'flex:1;min-height:44px;font-size:15px;', '취소', 'ch-btn'); cn.type = 'button';
      var ok = C.el('button', 'flex:1;min-height:44px;font-size:15px;', '확인', 'ch-btn danger'); ok.type = 'button';
      acts.appendChild(cn); acts.appendChild(ok); card.appendChild(acts);
      asking = ov;
      function done(yes) {
        if (asking !== ov) return;
        asking = null;
        if (window.MH) { try { window.MH.close(ov); } catch (e) {} }
        if (ov.parentNode) ov.parentNode.removeChild(ov);
        if (yes) { closeFn(); return; }
        /* 취소: 폼은 그대로 둔다. 뒤로가기로 닫으려다 온 경우엔 폼이 MH 스택에서 빠져 있으므로 다시 얹어
           다음 뒤로가기도 이 경고를 거치게 한다 (이미 얹혀 있으면 MH.open 이 중복으로 쌓지 않는다) */
        if (window.MH && root && root.parentNode && !(window.MH.has && window.MH.has(root))) { try { window.MH.open(root, g.close); } catch (e) {} }
      }
      cn.onclick = function () { done(false); };
      ok.onclick = function () { done(true); };
      ov.onclick = function (e) { if (e.target === ov) done(false); };
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, function () { done(false); });   /* 뒤로가기 → 확인창만 닫히고 폼으로 돌아감 */
      setTimeout(function () { try { cn.focus(); } catch (e) {} }, 30);
    }
    var g = {
      reset: reset,
      close: function () {
        if (asking && asking.isConnected === false) asking = null;   /* 화면 전환으로 걷어내진 확인창은 없는 것으로 본다 */
        if (asking) return false;   /* 확인창이 이미 떠 있으면 겹쳐 띄우지 않는다 */
        var dirty = snap !== null && values() !== snap;
        var justSaved = C._lastSaveAt && Date.now() - C._lastSaveAt < 3000;
        if (dirty && !justSaved) { ask(); return false; }
        closeFn();
        return true;
      }
    };
    return g;
  };
  /* 항목 단위 저장 보호: 같은 경로는 순서대로 보내(빠른 연속 터치 순서 역전 방지),
     저장 중이거나 방금 저장한 값은 폴링/새로고침의 옛 서버 값이 덮지 않게 다시 얹는다 */
  var writeChains = {}, pendingWrites = {}, queuedInFlight = 0;
  C.queuedReq = function (path, method, body) {
    queuedInFlight++;
    var entry = { method: method, body: body, at: Date.now(), done: false };
    pendingWrites[path] = entry;
    var qk = path.split('/').slice(0, 2).join('/');   /* 같은 주 단위로 순서 보장 (일괄 PATCH와 항목 PUT 역전 방지) */
    var prev = writeChains[qk] || Promise.resolve();
    var run = prev.then(function () {
      return C.fetchTimeout(C.FB + '/' + path + '.json', {
        method: method, cache: 'no-store',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined
      }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
    });
    writeChains[qk] = run.then(function () {}, function () {});
    run.then(function () { entry.done = true; entry.at = Date.now(); if (--queuedInFlight <= 0) { queuedInFlight = 0; C.saveToast(true); } },
             function () { if (pendingWrites[path] === entry) delete pendingWrites[path]; queuedInFlight = Math.max(0, queuedInFlight - 1); C.saveToast(false); });
    return run;
  };
  function mergeInto(dst, src) {
    Object.keys(src).forEach(function (k) {
      var v = src[k];
      if (v === null) delete dst[k];
      else if (v && typeof v === 'object' && !Array.isArray(v)) {
        if (!dst[k] || typeof dst[k] !== 'object') dst[k] = {};
        mergeInto(dst[k], v);
      } else dst[k] = v;
    });
  }
  /* roots: { 경로접두사: 로컬객체 } — 서버 값으로 갈아 끼운 뒤 방금 누른 값을 다시 얹는다 */
  C.replayPending = function (roots) {
    var now = Date.now();
    Object.keys(pendingWrites).forEach(function (path) {
      var e = pendingWrites[path];
      if (e.done && now - e.at > 15000) { delete pendingWrites[path]; return; }
      Object.keys(roots).forEach(function (pre) {
        if (path !== pre && path.indexOf(pre + '/') !== 0) return;
        var segs = path.slice(pre.length).split('/').filter(Boolean);
        var node = roots[pre];
        if (!node || typeof node !== 'object') return;
        for (var i = 0; i < segs.length - 1; i++) {
          if (!node[segs[i]] || typeof node[segs[i]] !== 'object') node[segs[i]] = {};
          node = node[segs[i]];
        }
        var last = segs[segs.length - 1];
        if (!last) { if (e.method === 'PATCH' && e.body) mergeInto(node, e.body); return; }
        if (e.method === 'DELETE') delete node[last];
        else if (e.method === 'PATCH' && e.body) {
          if (!node[last] || typeof node[last] !== 'object') node[last] = {};
          mergeInto(node[last], e.body);
        } else node[last] = e.body;
      });
    });
  };
  /* 화면이 아직 문서에 붙어 있는지 — 떨어져 나간 예전 탭·부서의 늦은 응답이 새 화면을 덮지 않게 한다 */
  C.alive = function (node) { return !!node && node.isConnected !== false; };
  /* 화면을 갈아 끼울 때 body 에 남은 팝업·자동완성 목록을 걷어낸다 (이전 탭 잔상 방지) */
  C.clearFloats = function () {
    ['.ch-ac-list', '.ch-modal-ov', '#chPwOverlay', '.ch-toast'].forEach(function (sel) {
      [].forEach.call(document.querySelectorAll(sel), function (n) {
        if (window.MH) { try { window.MH.close(n); } catch (e) {} }
        if (n.parentNode) n.parentNode.removeChild(n);
      });
    });
  };
  C.el = function (tag, css, text, cls) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  C.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  /* ---------------- 1226-27: 교제록 본문 리치 텍스트(삼성 노트 스타일) ----------------
     · 저장은 기존 content 문자열 필드 그대로 — 서식이 하나도 없으면 평문 그대로 저장(태그 0, 기존 데이터 100% 호환),
       서식이 있으면 화이트리스트 HTML 만 저장한다.
     · sanitize: 허용 태그(<b><i><u><s><mark><span style><div><p><br><ul><ol><li><hr>)과 허용 style
       (color/background-color/font-size/font-weight/font-style/text-decoration)만 남기고
       script·iframe·img·svg·on* 속성·href 등 위험 요소는 버린다.
     · toText: 저장된 HTML → 공유·검색용 깔끔한 평문(☐/☑ 유지 · '• ' · '1. ' · ────────). */
  C.rich = (function () {
    var R = {};
    var COLORS = [['#1e293b', '검정'], ['#dc2626', '빨강'], ['#2563eb', '파랑'], ['#16a34a', '초록'], ['#7c3aed', '보라'], ['#ea580c', '주황']];
    var HILITES = [['#fef08a', '노랑'], ['#bbf7d0', '연두'], ['#bae6fd', '하늘'], ['#fbcfe8', '분홍'], ['#fed7aa', '주황']];
    var SIZES = [['small', '작게'], ['normal', '보통'], ['large', '크게']];
    var EMOJIS = ['🙏', '📖', '❤️', '😊', '👏', '✨', '📌', '📅', '🔥', '🎵', '🎉', '☕', '🌿', '⛪', '👍'];
    R.COLORS = COLORS; R.HILITES = HILITES; R.SIZES = SIZES; R.EMOJIS = EMOJIS;
    R.CHECK_OFF = '☐'; R.CHECK_ON = '☑'; R.HR_TEXT = '────────';

    var ALLOW_TAG = { b: 1, i: 1, u: 1, s: 1, mark: 1, span: 1, div: 1, p: 1, br: 1, ul: 1, ol: 1, li: 1, hr: 1 };
    var RENAME = { strong: 'b', em: 'i', strike: 's', del: 's' };
    var DROP_TAG = { script: 1, style: 1, iframe: 1, frame: 1, frameset: 1, object: 1, embed: 1, applet: 1, noscript: 1, template: 1, svg: 1, math: 1, link: 1, meta: 1, base: 1, title: 1, head: 1, audio: 1, video: 1, canvas: 1, form: 1, input: 1, button: 1, select: 1, option: 1, textarea: 1, img: 1, picture: 1, source: 1, track: 1 };
    var FONT_SIZE = { '1': '10px', '2': '13px', '3': '16px', '4': '18px', '5': '24px', '6': '32px', '7': '48px' };
    var COLOR_RE = /^#[0-9a-f]{3}$|^#[0-9a-f]{6}$|^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(?:0|1|0?\.\d+))?\s*\)$|^(?:black|white|red|green|blue|yellow|orange|purple|pink|brown|gray|grey|navy|teal|maroon|indigo|violet|darkred|darkblue|darkgreen|darkorange)$/;
    function isColor(v) { return COLOR_RE.test(String(v == null ? '' : v).trim().toLowerCase()); }
    function okFontSize(v) {
      var m = /^(\d{1,2}(?:\.\d+)?)(px|em|rem)$/.exec(v);
      if (m) { var n = parseFloat(m[1]); return m[2] === 'px' ? (n >= 8 && n <= 48) : (n >= 0.5 && n <= 3); }
      return /^(?:xx-small|x-small|small|medium|large|x-large|xx-large|smaller|larger)$/.test(v);
    }
    function cleanStyle(css) {
      var out = [];
      String(css == null ? '' : css).split(';').forEach(function (part) {
        var i = part.indexOf(':'); if (i < 0) return;
        var k = part.slice(0, i).trim().toLowerCase(), v = part.slice(i + 1).trim().replace(/\s+/g, ' ');
        var lv = v.toLowerCase(), ok = false;
        if (k === 'color' || k === 'background-color') ok = isColor(lv);
        else if (k === 'font-size') ok = okFontSize(lv);
        else if (k === 'font-weight') ok = /^(?:normal|bold|[1-9]00)$/.test(lv);
        else if (k === 'font-style') ok = /^(?:normal|italic)$/.test(lv);
        else if (k === 'text-decoration' || k === 'text-decoration-line') { k = 'text-decoration'; ok = /^(?:none|underline|line-through)$/.test(lv); }
        if (ok) out.push(k + ': ' + lv);
      });
      return out.join('; ');
    }
    function inertDoc() {
      try { if (document.implementation && document.implementation.createHTMLDocument) return document.implementation.createHTMLDocument('rt'); } catch (e) {}
      return document;
    }
    function parseHtml(html) {
      var d = inertDoc(); var box = d.createElement('div');
      box.innerHTML = String(html == null ? '' : html);
      return box;
    }
    function build(src, out, doc) {
      for (var i = 0; i < src.childNodes.length; i++) {
        var ch = src.childNodes[i];
        if (ch.nodeType === 3) { out.appendChild(doc.createTextNode(ch.nodeValue)); continue; }
        if (ch.nodeType !== 1) continue;
        var tag = String(ch.nodeName || '').toLowerCase();
        if (DROP_TAG[tag]) continue;   /* 위험·허용 밖 컨테이너는 안의 내용까지 버린다 */
        var frag = doc.createDocumentFragment();
        build(ch, frag, doc);
        if (tag === 'font') {
          var st = [];
          var col = String(ch.getAttribute('color') || '').trim();
          if (col && isColor(col)) st.push('color: ' + col.toLowerCase());
          var sz = String(ch.getAttribute('size') || '').trim();
          if (FONT_SIZE[sz]) st.push('font-size: ' + FONT_SIZE[sz]);
          var fs = cleanStyle(ch.getAttribute('style') || '');
          if (fs) st.push(fs);
          if (st.length) { var fe = doc.createElement('span'); fe.setAttribute('style', st.join('; ')); fe.appendChild(frag); out.appendChild(fe); }
          else out.appendChild(frag);
          continue;
        }
        var nt = RENAME[tag] || tag;
        if (ALLOW_TAG[nt]) {
          if (nt === 'span') {
            var sstyle = cleanStyle(ch.getAttribute('style') || '');
            if (sstyle) { var se = doc.createElement('span'); se.setAttribute('style', sstyle); se.appendChild(frag); out.appendChild(se); }
            else out.appendChild(frag);
          } else { var e = doc.createElement(nt); e.appendChild(frag); out.appendChild(e); }
          continue;
        }
        out.appendChild(frag);   /* 허용하지 않은 태그(a·img 등)는 안쪽 글자만 남긴다 */
      }
    }
    function sanitizeParsed(html) {
      var src = parseHtml(html);
      var doc = src.ownerDocument || document;
      var out = doc.createElement('div');
      build(src, out, doc);
      return out;
    }
    R.sanitize = function (html) {
      var s = String(html == null ? '' : html);
      if (!s) return '';
      if (s.indexOf('<') < 0) return C.esc(s);
      return sanitizeParsed(s).innerHTML;
    };
    var RICH_RE = /<\s*\/?\s*(?:b|strong|i|em|u|s|strike|del|mark|span|font|ul|ol|li|hr|div|p|br)\b[^>]*>/i;
    R.isRich = function (s) { var str = String(s == null ? '' : s); return str.indexOf('<') >= 0 && RICH_RE.test(str); };
    function hasFormat(clean) { return /<\s*(?:b|i|u|s|mark|span|ul|ol|li|hr)\b/i.test(clean); }
    function textOf(node) {
      var s = '', ch = node.childNodes;
      for (var i = 0; i < ch.length; i++) {
        var c = ch[i];
        if (c.nodeType === 3) { s += c.nodeValue; continue; }
        if (c.nodeType !== 1) continue;
        var tg = c.nodeName.toLowerCase();
        if (tg === 'br') { s += '\n'; continue; }
        if (tg === 'hr') { if (s && s.charAt(s.length - 1) !== '\n') s += '\n'; s += R.HR_TEXT + '\n'; continue; }
        if (tg === 'div' || tg === 'p') {
          var onlyBr = c.childNodes.length === 1 && c.childNodes[0].nodeType === 1 && c.childNodes[0].nodeName.toLowerCase() === 'br';
          var inner = onlyBr ? '' : textOf(c).replace(/\n$/, '');
          if (s && s.charAt(s.length - 1) !== '\n') s += '\n';
          s += inner + '\n';
          continue;
        }
        if (tg === 'ul' || tg === 'ol') {
          if (s && s.charAt(s.length - 1) !== '\n') s += '\n';
          var k = 0;
          for (var j = 0; j < c.childNodes.length; j++) {
            var li = c.childNodes[j];
            if (li.nodeType !== 1 || li.nodeName.toLowerCase() !== 'li') continue;
            k++;
            s += (tg === 'ol' ? (k + '. ') : '• ') + textOf(li).replace(/\n$/, '') + '\n';
          }
          continue;
        }
        s += textOf(c);
      }
      return s;
    }
    /* HTML(또는 평문) → 깔끔한 평문: 체크박스 ☐/☑ 유지 · 글머리 '• ' · 번호 '1. ' · 구분선 ──────── */
    R.toText = function (v) {
      var s = String(v == null ? '' : v);
      if (!R.isRich(s)) return s.replace(/\r\n?/g, '\n');
      return textOf(sanitizeParsed(s)).replace(/\n+$/, '');
    };
    /* 화면 표시용 안전 HTML: 평문은 이스케이프해 그대로(줄바꿈은 CSS pre-wrap), 리치 HTML 은 sanitize */
    R.html = function (v) {
      var s = String(v == null ? '' : v);
      if (!R.isRich(s)) return C.esc(s.replace(/\r\n?/g, '\n'));
      return R.sanitize(s);
    };
    /* 편집기(contenteditable) 초기 HTML — 평문은 이스케이프 후 줄바꿈을 <br> 로 */
    R.editorHtml = function (v) {
      var s = String(v == null ? '' : v);
      if (R.isRich(s)) return R.sanitize(s);
      return C.esc(s.replace(/\r\n?/g, '\n')).replace(/\n/g, '<br>');
    };
    /* 편집기 → 저장 문자열: 서식이 하나도 없으면 평문(기존과 100% 같은 형식), 있으면 sanitize 된 HTML */
    R.fromEditor = function (el) {
      if (!el) return '';
      var raw = String(el.innerHTML == null ? '' : el.innerHTML);
      if (!raw) return '';
      var out = sanitizeParsed(raw);
      var clean = out.innerHTML;
      if (!clean) return '';
      var plain = textOf(out).replace(/\n+$/, '');
      if (plain.trim() === '') return '';
      if (!hasFormat(clean)) return plain.replace(/^\s+|\s+$/g, '');
      return clean.replace(/^\s+|\s+$/g, '');
    };
    R.setValue = function (el, v) { if (el) el.innerHTML = R.editorHtml(v); return el; };

    /* ---------- 툴바(삼성 노트 스타일): 글자 꾸미기 · 목록/체크 · 구분선 · 실행 취소/다시 실행 · 이모티콘 ---------- */
    R.toolbarHtml = function (id) {
      var h = '<div class="rt-toolbar"' + (id ? ' id="' + C.esc(id) + '"' : '') + ' role="toolbar" aria-label="본문 꾸미기">';
      h += '<div class="rt-row">';
      h += '<button type="button" class="rt-btn" data-rt="bold" title="굵게 (B)" aria-label="굵게"><b>B</b></button>';
      h += '<button type="button" class="rt-btn" data-rt="italic" title="기울임 (I)" aria-label="기울임"><i>I</i></button>';
      h += '<button type="button" class="rt-btn" data-rt="underline" title="밑줄 (U)" aria-label="밑줄"><u>U</u></button>';
      h += '<span class="rt-sep" aria-hidden="true"></span><span class="rt-lab">글자</span>';
      COLORS.forEach(function (c) {
        h += '<button type="button" class="rt-swatch" data-rt="color" data-val="' + c[0] + '" style="--sw:' + c[0] + '" title="글자색 ' + c[1] + '" aria-label="글자색 ' + c[1] + '"></button>';
      });
      h += '<span class="rt-sep" aria-hidden="true"></span><span class="rt-lab">형광</span>';
      HILITES.forEach(function (c) {
        h += '<button type="button" class="rt-swatch rt-hl" data-rt="hilite" data-val="' + c[0] + '" style="--sw:' + c[0] + '" title="형광펜 ' + c[1] + '" aria-label="형광펜 ' + c[1] + '"></button>';
      });
      h += '<span class="rt-sep" aria-hidden="true"></span>';
      SIZES.forEach(function (s) {
        h += '<button type="button" class="rt-btn rt-txt" data-rt="size" data-val="' + s[0] + '" title="글자 크기 ' + s[1] + '" aria-label="글자 크기 ' + s[1] + '">' + s[1] + '</button>';
      });
      h += '<span class="rt-sep" aria-hidden="true"></span>';
      h += '<button type="button" class="rt-btn" data-rt="undo" title="실행 취소" aria-label="실행 취소">↩</button>';
      h += '<button type="button" class="rt-btn" data-rt="redo" title="다시 실행" aria-label="다시 실행">↪</button>';
      h += '</div><div class="rt-row">';
      h += '<button type="button" class="rt-btn rt-txt" data-rt="ul" title="글머리 기호" aria-label="글머리 기호">• 목록</button>';
      h += '<button type="button" class="rt-btn rt-txt" data-rt="ol" title="번호 목록" aria-label="번호 목록">1. 목록</button>';
      h += '<button type="button" class="rt-btn rt-txt" data-rt="check" title="체크박스" aria-label="체크박스">☐ 체크</button>';
      h += '<button type="button" class="rt-btn rt-txt" data-rt="hr" title="구분선" aria-label="구분선">— 구분선</button>';
      h += '<span class="rt-sep" aria-hidden="true"></span>';
      EMOJIS.forEach(function (em) {
        h += '<button type="button" class="rt-btn rt-emoji" data-rt="emoji" data-val="' + em + '" title="' + em + ' 넣기" aria-label="' + em + ' 넣기">' + em + '</button>';
      });
      h += '</div></div>';
      return h;
    };

    /* ---------- 선택 영역·실행 ---------- */
    function notify(editor) { try { editor.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} }
    function saveSel(editor) {
      try {
        var sel = window.getSelection && window.getSelection();
        if (!sel || !sel.rangeCount) return;
        var r = sel.getRangeAt(0);
        if (editor.contains(r.commonAncestorContainer)) editor._rtRange = r.cloneRange();
      } catch (e) {}
    }
    function restoreSel(editor) {
      try {
        var sel = window.getSelection && window.getSelection();
        var inEditor = false;
        if (sel && sel.rangeCount) { try { inEditor = editor.contains(sel.getRangeAt(0).commonAncestorContainer); } catch (e1) {} }
        if (inEditor) return;   /* 이미 편집기 안에 선택·캐럿이 있으면 그대로 쓴다 */
        editor.focus();
        sel = window.getSelection && window.getSelection();
        if (!sel) return;
        if (editor._rtRange && editor.contains(editor._rtRange.commonAncestorContainer)) {
          sel.removeAllRanges(); sel.addRange(editor._rtRange);
        }
      } catch (e) {}
    }
    function selRange(editor) {
      try {
        var sel = window.getSelection && window.getSelection();
        if (sel && sel.rangeCount) {
          var r = sel.getRangeAt(0);
          if (editor.contains(r.commonAncestorContainer)) return r;
        }
        if (editor._rtRange && editor.contains(editor._rtRange.commonAncestorContainer)) return editor._rtRange;
      } catch (e) {}
      return null;
    }
    function exec(editor, cmd, val) {
      if (typeof document.execCommand !== 'function') return false;
      try {
        var r = document.execCommand(cmd, false, val == null ? null : val);
        if (r) notify(editor);
        return !!r;
      } catch (e) { return false; }
    }
    function wrapSel(editor, tag, style) {
      var r = selRange(editor);
      if (!r || r.collapsed) return false;
      var el = document.createElement(tag);
      var st = cleanStyle(style || '');
      if (tag === 'span' && st) el.setAttribute('style', st);
      try { el.appendChild(r.extractContents()); r.insertNode(el); } catch (e) { return false; }
      try {
        var nr = document.createRange(); nr.selectNodeContents(el);
        var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(nr);
        saveSel(editor);
      } catch (e2) {}
      notify(editor);
      return true;
    }
    function insertText(editor, text) {
      if (exec(editor, 'insertText', text)) return true;
      var r = selRange(editor);
      if (!r) { editor.appendChild(document.createTextNode(text)); notify(editor); return true; }
      try {
        r.deleteContents();
        var tn = document.createTextNode(text);
        r.insertNode(tn);
        var nr = document.createRange(); nr.setStartAfter(tn); nr.collapse(true);
        var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(nr);
        saveSel(editor);
        notify(editor);
        return true;
      } catch (e) { return false; }
    }
    function insertHr(editor) {
      if (exec(editor, 'insertHorizontalRule')) return true;
      var r = selRange(editor);
      if (!r) { editor.appendChild(document.createElement('hr')); notify(editor); return true; }
      try {
        r.deleteContents();
        var hr = document.createElement('hr');
        r.insertNode(hr);
        var br = document.createElement('br');
        if (hr.parentNode) hr.parentNode.insertBefore(br, hr.nextSibling);
        var nr = document.createRange(); nr.setStartAfter(br); nr.collapse(true);
        var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(nr);
        saveSel(editor);
        notify(editor);
        return true;
      } catch (e) { return false; }
    }
    R.exec = function (editor, cmd, val) {
      if (!editor || editor.getAttribute('contenteditable') === 'false') return false;
      restoreSel(editor);
      if (cmd === 'bold' || cmd === 'italic' || cmd === 'underline') {
        if (exec(editor, cmd)) return true;
        return wrapSel(editor, cmd === 'bold' ? 'b' : (cmd === 'italic' ? 'i' : 'u'), '');
      }
      if (cmd === 'color') {
        if (exec(editor, 'foreColor', val)) return true;
        return wrapSel(editor, 'span', 'color: ' + val);
      }
      if (cmd === 'hilite') {
        if (exec(editor, 'hiliteColor', val)) return true;
        return wrapSel(editor, 'span', 'background-color: ' + val);
      }
      if (cmd === 'size') {
        var em = val === 'small' ? '0.85em' : (val === 'large' ? '1.25em' : '1em');
        return wrapSel(editor, 'span', 'font-size: ' + em);
      }
      if (cmd === 'ul') return exec(editor, 'insertUnorderedList');
      if (cmd === 'ol') return exec(editor, 'insertOrderedList');
      if (cmd === 'undo') return exec(editor, 'undo');
      if (cmd === 'redo') return exec(editor, 'redo');
      if (cmd === 'hr') return insertHr(editor);
      if (cmd === 'check') return insertText(editor, R.CHECK_OFF + ' ');
      if (cmd === 'emoji') return insertText(editor, val || '');
      return false;
    };

    /* 체크박스 클릭 토글: ☐ ↔ ☑ (편집기에서 글자를 클릭하면 바로 바뀐다) */
    function toggleCheckNode(editor, node, off) {
      if (!node || node.nodeType !== 3) return false;
      var s = String(node.nodeValue || ''), i = -1;
      if (s.charAt(off) === R.CHECK_OFF || s.charAt(off) === R.CHECK_ON) i = off;
      else if (off > 0 && (s.charAt(off - 1) === R.CHECK_OFF || s.charAt(off - 1) === R.CHECK_ON)) i = off - 1;
      if (i < 0) return false;
      var ch = s.charAt(i) === R.CHECK_OFF ? R.CHECK_ON : R.CHECK_OFF;
      node.nodeValue = s.slice(0, i) + ch + s.slice(i + 1);
      try {
        var r = document.createRange(); r.setStart(node, i + 1); r.collapse(true);
        var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        saveSel(editor);
      } catch (e) {}
      notify(editor);
      return true;
    }
    R._toggleCheckNode = toggleCheckNode;
    R.toggleCheckAt = function (editor, x, y) {
      var p = null;
      try {
        if (document.caretRangeFromPoint) { var cr = document.caretRangeFromPoint(x, y); if (cr) p = { node: cr.startContainer, off: cr.startOffset }; }
        else if (document.caretPositionFromPoint) { var cp = document.caretPositionFromPoint(x, y); if (cp) p = { node: cp.offsetNode, off: cp.offset }; }
      } catch (e) {}
      if (!p || !editor.contains(p.node)) return false;
      return toggleCheckNode(editor, p.node, p.off);
    };

    /* 편집기 + 툴바 연결 — 툴바 mousedown preventDefault 로 편집기 선택/캐럿 유지 */
    R.attach = function (editor, toolbar) {
      if (!editor) return;
      /* .value 편의 접근 — 평문이면 평문, 서식이 있으면 HTML (기존 textarea 코드·테스트와 호환) */
      try {
        if (editor.tagName !== 'TEXTAREA' && !('value' in editor)) {
          Object.defineProperty(editor, 'value', {
            configurable: true,
            get: function () { return R.fromEditor(editor); },
            set: function (v) { R.setValue(editor, v); notify(editor); }
          });
        }
      } catch (e) {}
      if (!editor._rtBound) {
        editor._rtBound = true;
        editor.addEventListener('keyup', function () { saveSel(editor); });
        editor.addEventListener('mouseup', function () { saveSel(editor); });
        editor.addEventListener('touchend', function () { saveSel(editor); });
        editor.addEventListener('input', function () { saveSel(editor); });
        editor.addEventListener('click', function (ev) {
          if (!ev || typeof ev.clientX !== 'number') return;
          if (editor.getAttribute('contenteditable') === 'false') return;
          var x = ev.clientX, y = ev.clientY;
          setTimeout(function () { R.toggleCheckAt(editor, x, y); }, 0);
        });
      }
      if (toolbar && !toolbar._rtBound) {
        toolbar._rtBound = true;
        toolbar.addEventListener('mousedown', function (ev) {
          var b = ev.target && ev.target.closest ? ev.target.closest('button') : null;
          if (b) ev.preventDefault();
        });
        toolbar.addEventListener('click', function (ev) {
          var b = ev.target && ev.target.closest ? ev.target.closest('button[data-rt]') : null;
          if (!b || b.disabled) return;
          if (editor.isConnected === false) return;
          ev.preventDefault();
          R.exec(editor, b.getAttribute('data-rt'), b.getAttribute('data-val'));
        });
      }
    };
    return R;
  })();
  /* 관리자(오너·부관리자)만 쓸 수 있는 버튼 표시 — 버튼 끝에 작은 👑 배지를 붙인다.
     버튼을 숨기거나 막는 게 아니라, 관리자 전용임을 작게 알려주는 표시다. */
  C.adminMark = function (btn) {
    if (!btn || btn.querySelector('.ch-admin-mark')) return btn;
    var s = document.createElement('span');
    s.className = 'ch-admin-mark';
    s.textContent = '👑';
    s.setAttribute('aria-hidden', 'true');
    btn.appendChild(s);
    if (!/관리자/.test(btn.title || '')) btn.title = (btn.title ? btn.title + ' · ' : '') + '관리자만 가능';
    return btn;
  };
  /* 이름 뒤에 붙는 호칭. 이름 데이터에 이미 들어 있으면 그 호칭을 작게 쓰고, 없으면 '선생님'을 붙인다 */
  C.HONOR_RE = /(선생님|선생|전도사님|전도사|목사님|목사|집사님|집사|권사님|권사|장로님|장로|수녀님|신부님|신부)$/;
  C.blankName = function (n) {
    n = String(n == null ? '' : n).trim();
    return !n || /^[-–—·.]+$/.test(n) || /^(미정|없음|미지정|모름|비로그인|전체|전체 교사)$/.test(n);
  };
  /* 이름(name)과 작은 '선생님'을 함께 담은 요소. tag·cls·css는 바깥 요소에 그대로 적용된다 */
  C.nameEl = function (name, cls, css, tag) {
    var raw = String(name == null ? '' : name).trim();
    var e = document.createElement(tag || 'span');
    if (css) e.style.cssText = css;
    if (cls) e.className = cls;
    if (C.blankName(raw)) { e.textContent = raw; return e; }
    var m = raw.match(C.HONOR_RE), base = m ? raw.slice(0, raw.length - m[0].length).trim() : raw, title = m ? m[0] : '선생님';
    if (!base) base = raw;
    e.appendChild(document.createTextNode(base));
    if (base !== raw || !m) {
      var h = document.createElement('span');
      h.className = 'ch-honor';
      h.textContent = title;
      e.appendChild(h);
    }
    return e;
  };
  C.setSession = function (key, rec, keep) {
    var prevS = null; try { prevS = C.getUser(); } catch (e) {}
    if (prevS && prevS.key && prevS.key !== key && C.cacheClear) C.cacheClear();   /* 계정이 바뀌면 이전 계정 캐시를 비운다 */
    var obj = { key: key, name: rec.name, role: rec.role || 'teacher', perms: rec.perms || {}, permAdmin: rec.permAdmin === true, dept: rec.dept || '', talentGrades: rec.talentGrades || [], tid: rec.tid || '', myFirst: rec.myFirst === true };
    sessionStorage.setItem('church_user', JSON.stringify(obj));
    try {
      var old = JSON.parse(localStorage.getItem('church_user_keep'));
      if (keep === true) localStorage.setItem('church_user_keep', JSON.stringify({ user: obj, exp: Date.now() + 30 * 86400000 }));
      else if (keep === undefined && old && old.user && old.user.key === key) { old.user = obj; localStorage.setItem('church_user_keep', JSON.stringify(old)); }
      else if (keep === false) localStorage.removeItem('church_user_keep');
    } catch (e) {}
  };
  C.getUser = function () { try { return JSON.parse(sessionStorage.getItem('church_user')); } catch (e) { return null; } };
  /* 내 회원 기록의 서명 — 이름·역할·탭 권한·소속·담당 반 등이 바뀌었는지 비교한다 */
  C.meSig = function (u) {
    u = u || C.getUser();
    if (!u) return '';
    return JSON.stringify([u.name || '', u.role || 'teacher', u.perms || {}, u.permAdmin === true, u.dept || '', u.talentGrades || [], u.tid || '', u.myFirst === true]);
  };
  /* 최신 church_users/<key> 를 서버에서 다시 읽어 세션(church_user)을 갱신한다 (관리자가 방금 바꾼 권한도 바로 반영).
     → 바뀐 것이 있으면 'me', 그대로면 '', 회원 기록이 없으면 'gone', 응답 실패·시간 초과는 ''.
     화면을 막지 않는 백그라운드 확인용이라 TIMEOUT_MS 로 끊는다. */
  C.refreshMe = function (key) {
    var u = C.getUser();
    if (!u || !u.key || (key && key !== u.key)) return Promise.resolve('');
    var before = C.meSig(u);
    var url = C.FB + '/church_users/' + encodeURIComponent(u.key) + '.json?_=' + Date.now();
    var get = C.fetchTimeout ? C.fetchTimeout(url, { cache: 'no-store' }) : fetch(url, { cache: 'no-store' });
    return get.then(function (r) {
      if (!r.ok) throw new Error('서버 오류 (' + r.status + ')');
      return r.json();
    }).then(function (rec) {
      var cur = C.getUser();
      if (!cur || cur.key !== u.key) return '';   /* 확인하는 사이 로그아웃·계정 전환 */
      if (!rec || rec.deletedAt) return 'gone';
      C.setSession(cur.key, rec);
      return C.meSig(C.getUser()) === before ? '' : 'me';
    }).catch(function () { return ''; });
  };

  /* ================= 날짜 줄 (전 탭 공통) =================
     · 가운데: ◀  12월 20일(일)  ▶ — 날짜 글자를 누르면 기기의 날짜 선택기가 열린다(투명 input 이 위에 덮여 있다).
     · 좌·우 칸은 1fr 씩 똑같이 나누므로 날짜가 화면 가운데(대칭)에 온다.
     · 좌·우 칸에는 탭별 버튼(이번 주로·반 선택 등)을 넣는다. */
  C.DOW = ['일', '월', '화', '수', '목', '금', '토'];
  C.dateText = function (s) {
    var p = String(s == null ? '' : s).split('-');
    if (p.length < 3) return String(s == null ? '' : s);
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    if (isNaN(d.getTime())) return String(s);
    var y = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '년 ';
    return y + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + C.DOW[d.getDay()] + ')';
  };
  /* o = { value: 'YYYY-MM-DD', label: 가운데 글자(없으면 value 를 요일까지), onPrev, onNext, onPick(날짜),
           left: 왼쪽 칸 노드, right: 오른쪽 칸 노드, prevTitle, nextTitle } */
  C.dateRow = function (o) {
    o = o || {};
    var row = document.createElement('div'); row.className = 'ch-drow';
    var L = document.createElement('div'); L.className = 'ch-drow-side ch-drow-l';
    var M = document.createElement('div'); M.className = 'ch-drow-mid';
    var R = document.createElement('div'); R.className = 'ch-drow-side ch-drow-r';
    if (o.left) L.appendChild(o.left);
    if (o.right) R.appendChild(o.right);
    var pv = document.createElement('button'); pv.type = 'button'; pv.className = 'ch-btn sm ch-drow-prev'; pv.textContent = '◀';
    pv.title = o.prevTitle || '이전';
    if (o.onPrev) pv.onclick = o.onPrev;
    var nx = document.createElement('button'); nx.type = 'button'; nx.className = 'ch-btn sm ch-drow-next'; nx.textContent = '▶';
    nx.title = o.nextTitle || '다음';
    if (o.onNext) nx.onclick = o.onNext;
    var box = document.createElement('div'); box.className = 'ch-drow-date';
    box.appendChild(C.el('span', '', o.label != null ? o.label : C.dateText(o.value), 'ch-drow-lab'));
    if (o.onPick) {
      var inp = document.createElement('input'); inp.type = 'date'; inp.className = 'ch-drow-inp';
      inp.value = o.value || ''; inp.title = o.pickTitle || '날짜를 골라 이동';
      inp.onchange = function () { if (inp.value) o.onPick(inp.value); };
      box.appendChild(inp);
    }
    if (o.onPrev) M.appendChild(pv);
    if (!o.noCenter) M.appendChild(box);
    if (o.onNext) M.appendChild(nx);
    row.appendChild(L); row.appendChild(M); row.appendChild(R);
    return row;
  };

  /* ================= 날짜 잠금 (출석·달란트 공통 · 1226-29: 당일만 열림) =================
     전부 0일(당일만 열림) 기준이다 — 교사모임 출석(teachers.js) · 학생 출석·달란트(students.js)가 같은 헬퍼를 쓴다.
     · 미래 날짜(날짜 > 오늘): 'future' — 그 날 00:00 이 지나면 자동으로 열린다.
     · 오늘(당일, diffDays === 0): '' — 잠금 없이 바로 편집.
     · 하루 지난 날(어제~, diffDays > days): 'past' — unlockedSet[날짜] 가 참이면 그 날짜만 '' (🔒 잠금 풀기).
     ymd 는 'YYYY-MM-DD' (또는 'YYYY-MM-DD_pm' — 뒤 접미사는 날짜 계산에서 무시) · today 도 'YYYY-MM-DD'(없으면 오늘).
     날짜가 없거나 형식이 틀리면 ''. */
  C.DATE_LOCK_FREE_DAYS = 0;
  C.dateDiffDays = function (ymd, today) {
    var d = String(ymd == null ? '' : ymd).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    var t = String(today == null ? '' : today).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) {
      var n = new Date();
      t = n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2);
    }
    var ms = function (s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).getTime(); };
    return Math.round((ms(t) - ms(d)) / 86400000);
  };
  C.dateLockState = function (ymd, today, unlockedSet, days) {
    var gap = C.dateDiffDays(ymd, today);
    if (gap == null) return '';
    if (gap < 0) return 'future';
    var free = (days == null) ? C.DATE_LOCK_FREE_DAYS : days;
    var key = String(ymd == null ? '' : ymd), d = key.slice(0, 10);
    var un = !!unlockedSet && !!(unlockedSet[key] || unlockedSet[d]);
    if (gap > free && !un) return 'past';
    return '';
  };

  /* ================= 내 정보(🔑): 현재 비밀번호 확인 → 소속·아이디·비밀번호 변경 =================
     · 아이디는 곧 로그인 이름(church_users 의 키 = ukey(이름))이다. 아이디를 바꾸면 members 의 기록도 새 키로 옮긴다.
     · 권한(role·perms)은 그대로 두고, 본인이 고칠 수 있는 것은 소속·아이디·비밀번호뿐이다.
     · 비밀번호는 지금 쓰는 방식 그대로: Firebase Auth(secure) 계정의 비밀번호 또는 예전 salt+hash. */
  C.ACCT_DEPTS = ['유치부', '초등부', '중고등부'];
  /* 현재 비밀번호 확인. 맞으면 secure 모드에서는 로그인 토큰({id,rt,uid,exp,ver})을, 예전 방식이면 null 을 돌려준다. */
  C.verifyPw = function (key, rec, pw) {
    pw = pw == null ? '' : String(pw);
    if (!pw) return Promise.reject(new Error('현재 비밀번호를 입력하세요.'));
    if (C.secure) {
      return FBA.login(key, pw).then(function (t) { return t; }, function (e) {
        var msg = (e && (e.code || e.message)) || '';
        if (/TOO_MANY/.test(msg)) throw new Error('로그인 시도가 너무 많습니다. 잠시 후 다시 시도하세요.');
        if (msg !== 'NOACCT') throw new Error(msg || '비밀번호 확인에 실패했습니다.');
        /* 아직 Firebase 계정으로 옮겨지지 않은 예전 회원: 예전 해시로 확인 */
        if (rec && rec.hash && sha256(rec.salt + pw) === rec.hash) return null;
        throw new Error('비밀번호가 올바르지 않습니다.');
      });
    }
    if (!rec || !rec.hash || sha256(rec.salt + pw) !== rec.hash) return Promise.reject(new Error('비밀번호가 올바르지 않습니다.'));
    return Promise.resolve(null);
  };
  /* 공지 확인 상태(church_notice_read)와 기기의 '본 공지' 표시를 새 키로 옮긴다 (아이디를 바꿔도 공지가 다시 뜨지 않게) */
  C.noticeReadMove = function (fromKey, toKey) {
    if (!fromKey || !toKey || fromKey === toKey) return Promise.resolve(null);
    try {
      var s = localStorage.getItem('church_notice_seen_' + fromKey);
      if (s) { localStorage.setItem('church_notice_seen_' + toKey, s); localStorage.removeItem('church_notice_seen_' + fromKey); }
    } catch (e) {}
    var base = C.FB + '/church_notice_read/';
    return fetch(base + encodeURIComponent(fromKey) + '.json?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) {
        if (!v) return null;
        return fetch(base + encodeURIComponent(toKey) + '.json', { method: 'PUT', body: JSON.stringify(v) })
          .then(function () { return fetch(base + encodeURIComponent(fromKey) + '.json', { method: 'DELETE' }); });
      }).catch(function () { return null; });
  };
  /* 본인 정보 저장. o = { user(세션), rec(DB 기록), newName, newDept, newPw, newPw2, curPw, token, keep }
     token 은 verifyPw 가 돌려준 지금 계정의 로그인 토큰(예전 방식이면 null).
     → { key, name, dept, renamed, changedPw } */
  C.saveMyAccount = function (o) {
    o = o || {};
    var u = o.user || {}, rec = o.rec || {};
    var oldKey = u.key || '';
    var name = String(o.newName == null ? (rec.name || u.name || '') : o.newName).trim();
    var dept = String(o.newDept == null ? (rec.dept || '') : o.newDept).trim();
    var newPw = o.newPw ? String(o.newPw) : '';
    var role = C.cls ? C.cls.okValue(rec) : (rec.role === 'admin' ? 'admin' : 'member');
    if (!oldKey) return Promise.reject(new Error('로그인 정보가 없습니다. 다시 로그인해 주세요.'));
    if (!name) return Promise.reject(new Error('아이디를 입력하세요.'));
    if (name.length > 20) return Promise.reject(new Error('아이디는 20자 이하로 입력하세요.'));
    if (newPw && newPw.length < 4) return Promise.reject(new Error('새 비밀번호는 4자 이상이어야 합니다.'));
    if (o.newPw2 != null && newPw !== String(o.newPw2)) return Promise.reject(new Error('새 비밀번호 확인이 일치하지 않습니다.'));
    if (dept && C.ACCT_DEPTS.indexOf(dept) < 0) return Promise.reject(new Error('소속 부서를 다시 선택하세요.'));
    var newKey = C.ukey(name), renamed = newKey !== oldKey, rePw = !!newPw;
    var pwUse = rePw ? newPw : (o.curPw || '');
    var keep = o.keep === true ? true : (o.keep === false ? false : undefined);
    var out = Object.assign({}, rec), tok = null, verifyTok = o.token || null, wroteNew = false;
    var job = Promise.resolve();
    if (renamed) {
      job = job.then(function () { return C.api('/' + newKey, 'GET'); }).then(function (ex) {
        if (ex) throw new Error('이미 사용 중인 아이디입니다. 다른 아이디를 입력하세요.');
        return fetch(C.FB + '/church_pending.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; });
      }).then(function (p) {
        var dup = Object.keys(p || {}).some(function (k) { return (p[k] || {}).key === newKey; });
        if (dup) throw new Error('같은 아이디로 가입 신청한 사람이 있습니다. 다른 아이디를 입력하세요.');
      });
    }
    if (C.secure) {
      if (renamed) {
        job = job.then(function () {
          return FBA.signUp(newKey, 0, pwUse).catch(function (e) {
            var m = (e && (e.code || e.message)) || '';
            if (/EMAIL_EXISTS/.test(m)) return FBA.signIn(newKey, 0, pwUse); /* 예전에 쓰던 계정 흔적이 있으면 그 계정을 그대로 쓴다 */
            throw new Error('새 아이디로 계정을 만들지 못했습니다: ' + m);
          });
        }).then(function (t) {
          tok = t; FBA.save(t, keep);
          return fetch(C.FB + '/church_ok/' + t.uid + '.json', { method: 'PUT', body: JSON.stringify(role) });
        }).then(function (r) {
          if (r && !r.ok) throw new Error('승인 정보를 저장하지 못했습니다 (' + r.status + ')');
          out.name = name; out.dept = dept; out.uid = tok.uid; out.ver = 0;
          delete out.salt; delete out.hash;
          return C.api('/' + newKey, 'PUT', out).then(function (v) { wroteNew = true; return v; });
        }).then(function () {
          return C.api('/' + oldKey, 'DELETE');
        }).then(function () {
          if (!rec.uid) return null;
          return fetch(C.FB + '/church_ok/' + rec.uid + '.json', { method: 'DELETE' }).catch(function () {});
        }).then(function () {
          if (!verifyTok) return null;
          return FBA.remove(verifyTok).catch(function () {}); /* 예전 아이디 계정은 지운다(실패해도 진행) */
        }).catch(function (e) {
          /* 새 기록을 쓰기 전에 실패했다면 세션 토큰을 예전 계정으로 되돌린다(로그인이 엉키지 않게) */
          if (!wroteNew && verifyTok) { try { FBA.save(verifyTok, keep); } catch (err) {} }
          throw e;
        });
      } else {
        job = job.then(function () {
          if (!rePw) return null;
          return FBA.changePw(oldKey, newPw);
        }).then(function () {
          var patch = {};
          if (name !== rec.name) patch.name = name;
          if (dept !== (rec.dept || '')) patch.dept = dept;
          if (rePw && (rec.salt || rec.hash)) { patch.salt = null; patch.hash = null; }
          if (!Object.keys(patch).length) return null;
          return C.api('/' + oldKey, 'PATCH', patch);
        }).then(function () {
          out.name = name; out.dept = dept;
          if (rePw) { delete out.salt; delete out.hash; }
        });
      }
    } else {
      job = job.then(function () {
        out.name = name; out.dept = dept;
        if (rePw) { out.salt = C.newSalt(); out.hash = sha256(out.salt + newPw); }
        if (renamed) {
          var rec2 = Object.assign({}, out);
          return C.api('/' + newKey, 'PUT', rec2).then(function () { return C.api('/' + oldKey, 'DELETE'); });
        }
        var patch = { name: name, dept: dept };
        if (rePw) { patch.salt = out.salt; patch.hash = out.hash; }
        return C.api('/' + oldKey, 'PATCH', patch);
      });
    }
    return job.then(function () {
      if (renamed) return C.noticeReadMove(oldKey, newKey);
      return null;
    }).then(function () {
      C.setSession(newKey, { name: name, role: out.role || role, perms: out.perms || {}, permAdmin: out.permAdmin === true, dept: dept, talentGrades: out.talentGrades || [], tid: out.tid || '', myFirst: out.myFirst === true }, keep);
      try { if (localStorage.getItem('church_saved_id') === (rec.name || u.name || '')) localStorage.setItem('church_saved_id', name); } catch (e) {}
      return { key: newKey, name: name, dept: dept, renamed: renamed, changedPw: rePw };
    });
  };
  /* ================= 지우기 전 본인 비밀번호 확인 =================
     교사·학생·회원 삭제처럼 되돌리기 어려운 일은 지금 로그인한 본인 계정의 비밀번호를 한 번 더 받는다.
     C.pwConfirm(user, { title, text }) → Promise<true|false> (맞으면 true, 취소·오류면 false) */
  C.pwConfirm = function (u, o) {
    o = o || {};
    return new Promise(function (resolve) {
      if (!u || !u.key) { resolve(false); return; }
      var ov = C.el('div', '', undefined, 'ch-modal-ov');
      ov.id = 'chPwOverlay';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      var card = C.el('div', 'background:#fff;border-radius:14px;max-width:360px;width:100%;padding:14px;box-sizing:border-box;box-shadow:0 18px 40px rgba(15,23,42,.28);');
      ov.appendChild(card);
      card.appendChild(C.el('div', 'font-weight:800;font-size:16px;color:#b91c1c;margin-bottom:4px;', o.title || '본인 확인'));
      if (o.text) card.appendChild(C.el('div', 'font-size:12.5px;color:#475569;line-height:1.45;white-space:pre-line;margin-bottom:8px;', o.text));
      card.appendChild(C.el('label', 'display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:3px;', (u.name || '') + ' 님의 비밀번호'));
      var pw = C.el('input', '', undefined, 'ch-input');
      pw.type = 'password'; pw.autocomplete = 'current-password'; pw.placeholder = '비밀번호';
      card.appendChild(pw);
      var msg = C.el('div', 'min-height:16px;font-size:12.5px;color:#b91c1c;margin:4px 0 2px;');
      card.appendChild(msg);
      var acts = C.el('div', 'display:flex;gap:6px;justify-content:flex-end;margin-top:6px;');
      var cn = C.el('button', '', '취소', 'ch-btn'); cn.type = 'button';
      var ok = C.el('button', '', o.okLabel || '확인하고 삭제', 'ch-btn danger'); ok.type = 'button';
      acts.appendChild(cn); acts.appendChild(ok); card.appendChild(acts);
      function done(v) {
        if (window.MH) window.MH.close(ov);
        if (ov.parentNode) ov.parentNode.removeChild(ov);
        resolve(v);
      }
      cn.onclick = function () { done(false); };
      ov.onclick = function (e) { if (e.target === ov) done(false); };
      function submit() {
        var v = pw.value;
        if (!v) { msg.textContent = '비밀번호를 입력하세요.'; try { pw.focus(); } catch (e) {} return; }
        ok.disabled = true; cn.disabled = true; msg.style.color = '#64748b'; msg.textContent = '확인 중...';
        C.api('/' + u.key, 'GET').then(function (rec) {
          if (!rec) throw new Error('회원 정보를 불러오지 못했습니다. 다시 로그인해 주세요.');
          return C.verifyPw(u.key, rec, v);
        }).then(function () { done(true); }).catch(function (e) {
          ok.disabled = false; cn.disabled = false;
          msg.style.color = '#b91c1c';
          msg.textContent = e && e.message ? e.message : '비밀번호 확인에 실패했습니다.';
          try { pw.select(); } catch (err) {}
        });
      }
      ok.onclick = submit;
      pw.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, function () { done(false); });
      setTimeout(function () { try { pw.focus(); } catch (e) {} }, 60);
    });
  };
  /* 교사의 담당 반(cids)이 바뀐 뒤 반의 teacherTids 를 맞춘다 (옛 교사가 반에 남지 않게).
     onlyTids 에 적은 교사만 손대고, 그 밖의 담당 교사(예전 연동)는 건드리지 않는다. */
  C.syncClassTeachers = function (onlyTids) {
    if (!C.cls) return Promise.resolve([]);
    var only = Array.isArray(onlyTids) ? onlyTids.filter(Boolean) : [];
    if (!only.length) return Promise.resolve([]);
    function get(p) { return fetch(C.FB + '/' + p + '.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }); }
    return Promise.all([get('church_teachers'), get('church_classes')]).then(function (rs) {
      var ts = C.normTeachers(rs[0]), cs = C.cls.norm(rs[1]), jobs = [];
      Object.keys(cs).forEach(function (cid) {
        var next = (cs[cid].teacherTids || []).slice(), changed = false;
        only.forEach(function (tid) {
          var t = ts[tid];
          if (!t || !t.name) return;
          var has = C.cls.teacherCids(cs, t).indexOf(cid) >= 0, i = next.indexOf(tid);
          if (has && i < 0) { next.push(tid); changed = true; }
          if (!has && i >= 0) { next.splice(i, 1); changed = true; }
        });
        if (!changed) return;
        jobs.push(fetch(C.FB + '/church_classes/' + cid + '.json', {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ teacherTids: next.length ? next : null })
        }));
      });
      return Promise.all(jobs);
    });
  };
  C.FEATS = [['sunday', '주일 교회학교'], ['event', '행사관리'], ['student', '학생관리'], ['teacher', '교사모임'], ['manual', '교사 매뉴얼']];
  C.TAB_LABELS = { sunday: '주일', event: '행사', student: '학생', teacher: '교사모임', manual: '교사 매뉴얼', elem: '회계(유초)', mid: '회계(중고)' };
  /* 교사 매뉴얼: church_manual — 탭 권한(featView·featEdit 'manual')을 따른다.
     권한을 따로 정하지 않은 기존 회원은 열람(view)이 기본이고, 관리자·부관리자는 수정(edit)이 기본이다.
     관리자가 '없음'으로 정하면 탭 진입·열람을 막고, '수정'으로 정하면 일반 교사도 추가·수정·삭제할 수 있다. */
  C.MANUAL_PATH = 'church_manual';
  C.canEditManual = function (u) { return C.featEdit(u, 'manual'); };
  // 교사 현황 기본 명단 (church_teachers 가 비어 있을 때 기본으로 보여주고, 저장하면 이 값부터 DB에 기록된다)
  C.TEACHER_DEPTS = { kinder: '유치부', elem: '초등부' };
  C.TEACHER_DEFAULTS = {
    tk1: { dept: 'kinder', grade: '5세반', name: '정행아', phone: '', note: '' },
    tk2: { dept: 'kinder', grade: '5세반 보조', name: '김로운', phone: '', note: '' },
    tk3: { dept: 'kinder', grade: '6세반', name: '한우리', phone: '', note: '' },
    tk4: { dept: 'kinder', grade: '7세반(정)', name: '손효서', phone: '', note: '' },
    tk5: { dept: 'kinder', grade: '7세반(부)', name: '박예진', phone: '', note: '' },
    te1: { dept: 'elem', grade: '1학년', name: '이세빈', phone: '', note: '' },
    te2: { dept: 'elem', grade: '2학년', name: '선주향', phone: '', note: '' },
    te3: { dept: 'elem', grade: '3학년', name: '위하영', phone: '', note: '' },
    te4: { dept: 'elem', grade: '4학년', name: '정해광', phone: '', note: '' },
    te5: { dept: 'elem', grade: '5학년(여)', name: '김소영', phone: '', note: '' },
    te6: { dept: 'elem', grade: '6학년(여)', name: '손다민', phone: '', note: '' },
    te7: { dept: 'elem', grade: '5,6학년(남)', name: '손탁안', phone: '', note: '' }
  };
  C.normTeachers = function (d) {
    var out = {};
    function add(k, t) {
      if (!t || typeof t !== 'object' || !t.name) return;
      var dk = t.dept === 'elem' || t.dept === '초등부' ? 'elem' : (t.dept === 'kinder' || t.dept === '유치부' ? 'kinder' : (/^te/i.test(k) ? 'elem' : 'kinder'));
      out[k] = {
        tid: k, dept: dk, grade: t.grade || '', name: String(t.name), phone: t.phone || '', note: t.note || '',
        cids: Array.isArray(t.cids) ? t.cids.map(String).filter(Boolean) : null,
        cidsSet: t.cidsSet === true || Array.isArray(t.cids),
        deletedAt: t.deletedAt || '', deletedBy: t.deletedBy || '',
        /* 반별 정교사/부교사/보조교사 선택값 { cid: '정'|'부'|'보조'|'' } — 전체 저장 때 사라지지 않게 그대로 실어 둔다 */
        classRoles: (C.cls && C.cls.normClassRoles) ? C.cls.normClassRoles(t.classRoles) : (t.classRoles && typeof t.classRoles === 'object' ? t.classRoles : {})
      };
    }
    if (d && typeof d === 'object') {
      if (d._init) {
        Object.keys(d).forEach(function (k) { if (k !== '_init') add(k, d[k]); });
        return out;
      }
      Object.keys(d).forEach(function (k) { add(k, d[k]); });
      if (Object.keys(out).length) return out;
    }
    Object.keys(C.TEACHER_DEFAULTS).forEach(function (k) { add(k, C.TEACHER_DEFAULTS[k]); });
    return out;
  };
  /* 삭제 계정: deletedAt(YYYY-MM-DD)부터 안 보이고, 그 전 날짜 화면에서는 회색으로 남는다 */
  C.deletedOn = function (rec, dateStr) { return !!(rec && rec.deletedAt && dateStr && dateStr >= rec.deletedAt); };
  C.deletedPast = function (rec, dateStr) { return !!(rec && rec.deletedAt && dateStr && dateStr < rec.deletedAt); };
  /* 관리자(오너·부관리자)의 탭 권한을 회원 화면에서 직접 정했는지 (permAdmin).
     정하기 전에는 관리자에게 모든 탭의 수정·보기가 열려 있다 — 예전 회원 기록에 남은
     perms(elem:'none' 등) 때문에 관리자가 갑자기 잠기는 일이 없게 한다. */
  function adminPermSet(u) { return !!(u && u.permAdmin === true); }
  // 기능별 수정 권한. 개별 설정이 없는 기존 회원은 유초등부 수정 권한을 따른다.
  // 관리자(오너·부관리자)는 예외 없이 모든 기능을 수정할 수 있다 (스스로 탭 권한을 정했으면 그 설정을 따른다).
  C.featEdit = function (u, f) {
    if (!u) return false;
    var admin = !!(C.cls && C.cls.canAdmin(u));
    if (admin && !adminPermSet(u)) return true;
    if (!admin && C.cls && C.cls.roleOf(u) === 'viewer') return false;
    var v = (u.perms || {})[f];
    if (v === 'edit') return true;
    if (v === 'view' || v === 'none' || v === 'hide') return false;
    if (f === 'manual') return admin;   /* 교사 매뉴얼은 권한을 따로 정하지 않으면 열람만 (관리자는 수정) */
    return admin ? true : C.perm(u, '유초등부') === 'edit';
  };
  C.featView = function (u, f) {
    if (!u) return false;   /* 비로그인은 아무것도 못 본다 */
    if (C.cls && C.cls.canAdmin(u) && !adminPermSet(u)) return true;
    var v = (u.perms || {})[f];
    if (v === 'edit' || v === 'view') return true;
    if (v === 'hide' || v === 'none') return false;
    if (f === 'manual') return true;   /* 교사 매뉴얼은 비어 있으면 열람 기본 (관리자 화면 표시와 동일) */
    /* 값이 비어 있으면 관리자 화면의 「접근불가」 표시와 맞게 막는다.
       단 유초등부 수정 권한이 있는 기존 회원은 수정 기본이라 열람도 된다 */
    return C.perm(u, '유초등부') === 'edit';
  };
  /* 딥링크로 적용된 화면/부서/날짜 (적용 후 그 화면에 머무는 동안 유지) */
  C.deeplinkApplied = function (tab) {
    try {
      var a = JSON.parse(sessionStorage.getItem('church_deeplink_applied'));
      if (a && (!tab || a.tab === tab)) return a;
    } catch (e) {}
    return null;
  };
  C.clearDeeplinkApplied = function () { try { sessionStorage.removeItem('church_deeplink_applied'); } catch (e) {} };
  /* 1226-17: 공유 링크 생성 규칙 한 곳 — 설치 앱 딥링크(session.js CH_DL)가 읽는 쿼리 파라미터만 쓴다.
     C.APP_URL + '?tab=<탭>[&div=<kinder|elem>][&date=<YYYY-MM-DD>][&sub=<하위탭>][&id=<항목id>][&push=notice]'
     해시(#student…)는 앱 안 이동 표시용이라 공유 주소에는 넣지 않는다(인앱→앱 intent 는 해시를 쿼리 tab= 으로 옮긴다).
     1226-26: 교제록·일정 카드 공유용 sub(교제록 등 하위 탭)·id(카드 항목 id)를 덧붙인다 — 기존 tab/div/date/push 순서·값은 그대로. */
  C.shareUrl = function (tab, opts) {
    opts = opts || {};
    var q = ['tab=' + encodeURIComponent(tab || 'home')];
    if (opts.div) q.push('div=' + (opts.div === 'kinder' ? 'kinder' : 'elem'));
    if (opts.date) q.push('date=' + encodeURIComponent(opts.date));
    if (opts.sub) q.push('sub=' + encodeURIComponent(String(opts.sub).replace(/[^a-z0-9_]/gi, '').slice(0, 20)));
    if (opts.id) q.push('id=' + encodeURIComponent(opts.id));
    if (opts.push) q.push('push=' + encodeURIComponent(opts.push));
    return C.APP_URL + '?' + q.join('&');
  };
  /* 1226-26: 공유 토스트 — 주일 공유(weekly.js #chShareToast)와 같은 요소·스타일을 쓴다 */
  C.shareToast = function (msg) {
    var t = document.getElementById('chShareToast');
    if (!t) { t = C.el('div', '', undefined, 'ch-share-toast'); t.id = 'chShareToast'; document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(C.shareToast._t);
    C.shareToast._t = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  };
  /* 1226-26: 카드 공유 모달 — 교제록·일정 카드처럼 짧은 글(문구 + 딥링크)을 공유한다.
     weekly.js 공유 모달과 같은 .ch-share-ov / .ch-share-card / .ch-share-text / .ch-share-toast 스타일을 재사용한다
     (FAB 숨김 #chFabStack·서브탭 스와이프 가드·뒤로가기(MH)가 .ch-share-ov 를 이미 인식).
     opts: { previewTitle, previewDesc, text, title, hint }
     문구 칸은 직접 고칠 수 있고, 📋 복사하기(navigator.clipboard → execCommand 폴백) · 📤 공유하기(navigator.share) · 닫기.
     DB 쓰기 0건 — 읽기 전용 사용자도 그대로 쓴다. */
  C.openShareText = function (opts) {
    opts = opts || {};
    var prevOv = document.querySelector('.ch-share-ov');
    if (prevOv && prevOv.parentNode) { if (window.MH) { try { window.MH.close(prevOv); } catch (e) {} } prevOv.parentNode.removeChild(prevOv); }
    var ov = C.el('div', '', undefined, 'ch-share-ov');
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '공유');
    var card = C.el('div', '', undefined, 'ch-share-card');
    var hd = C.el('div', '', undefined, 'ch-share-hd');
    hd.appendChild(C.el('strong', '', '🔗 공유'));
    var xb = C.el('button', '', '✕', 'ch-share-x'); xb.type = 'button'; xb.setAttribute('aria-label', '닫기');
    hd.appendChild(xb); card.appendChild(hd);
    var bd = C.el('div', '', undefined, 'ch-share-bd');
    if (!opts.noPreview) {
      var prev = C.el('div', '', undefined, 'ch-share-prev');
      var ptx = C.el('div', '', undefined, 'ch-share-ptx');
      ptx.appendChild(C.el('div', '', opts.previewTitle || '광양교회 교회학교', 'ch-share-ptitle'));
      if (opts.previewDesc) ptx.appendChild(C.el('div', '', opts.previewDesc, 'ch-share-pdesc'));
      prev.appendChild(ptx); bd.appendChild(prev);
    }
    bd.appendChild(C.el('div', '', opts.hint || '아래 문구를 확인하고 복사하거나 공유하세요. 칸에서 바로 고쳐도 됩니다.', 'ch-share-hint'));
    var ta = document.createElement('textarea');
    ta.className = 'ch-share-text'; ta.setAttribute('aria-label', '공유할 문구'); ta.spellcheck = false;
    ta.value = String(opts.text == null ? '' : opts.text);
    bd.appendChild(ta);
    card.appendChild(bd);
    var acts = C.el('div', '', undefined, 'ch-share-acts');
    function curText() { return String(ta.value == null ? '' : ta.value); }
    function legacyCopy(text) {
      try {
        var tmp = document.createElement('textarea');
        tmp.value = text; tmp.setAttribute('readonly', '');
        tmp.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(tmp); tmp.select();
        if (tmp.setSelectionRange) tmp.setSelectionRange(0, text.length);
        var ok = !!(document.execCommand && document.execCommand('copy'));
        document.body.removeChild(tmp);
        return ok;
      } catch (e) { return false; }
    }
    function closeNow() {
      document.removeEventListener('keydown', keyHandler);
      if (window.MH) { try { window.MH.close(ov); } catch (e) {} }
      if (ov.parentNode) ov.parentNode.removeChild(ov);
    }
    function keyHandler(e) { if (e && (e.key === 'Escape' || e.keyCode === 27)) closeNow(); }
    xb.onclick = closeNow;
    ov.onclick = function (e) { if (e.target === ov) closeNow(); };
    var cp = C.el('button', '', '📋 복사하기', 'ch-btn primary'); cp.type = 'button'; cp.id = 'chShareCopy';
    cp.onclick = function () {
      var t = curText();
      function ok() { C.shareToast('공유 문구를 복사했습니다. 카톡에 붙여넣어 주세요.'); }
      function manual() { try { ta.focus(); ta.select(); } catch (e) {} C.shareToast('문구를 길게 눌러 복사해 주세요.'); }
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(t).then(ok, function () { if (legacyCopy(t)) ok(); else manual(); });
          return;
        }
      } catch (e) {}
      if (legacyCopy(t)) ok(); else manual();
    };
    acts.appendChild(cp);
    if (typeof navigator.share === 'function') {
      var sb = C.el('button', '', '📤 공유하기', 'ch-btn'); sb.type = 'button'; sb.id = 'chShareSend';
      sb.onclick = function () {
        try {
          var pr = navigator.share({ title: opts.title || opts.previewTitle || '광양교회 교회학교', text: curText() });
          if (pr && pr.catch) pr.catch(function (e) { if (!e || e.name !== 'AbortError') C.shareToast('공유를 열 수 없습니다. 복사하기를 눌러 주세요.'); });
        } catch (e) { C.shareToast('공유를 열 수 없습니다. 복사하기를 눌러 주세요.'); }
      };
      acts.appendChild(sb);
    }
    var cl = C.el('button', '', '닫기', 'ch-btn'); cl.type = 'button'; cl.id = 'chShareClose'; cl.onclick = closeNow;
    acts.appendChild(cl); card.appendChild(acts);
    ov.appendChild(card);
    document.body.appendChild(ov);
    document.addEventListener('keydown', keyHandler);
    if (window.MH) window.MH.open(ov, closeNow);
    /* 줄바꿈 수에 맞춰 문구 칸 높이를 잡는다 (링크까지 한 번에 보이게 넉넉한 최대 18줄) */
    (function () {
      var lines = String(ta.value).split('\n').length;
      ta.rows = Math.max(6, Math.min(18, lines + 2));
    })();
    return ov;
  };
  C.weeklyUrl = function (div, date) {
    return C.shareUrl('weekly', { div: div === 'kinder' ? 'kinder' : 'elem', date: date });
  };
  /* 가입(회원정보) 때 고른 부서 → 화면 부서 키(kinder/elem). 유치부·초등부로 특정되지 않으면 '' */
  C.divOf = function (u) {
    var d = u && u.dept ? String(u.dept).trim() : '';
    if (d === '유치부' || d === 'kinder' || d === '유치') return 'kinder';
    if (d === '초등부' || d === 'elem' || d === '초등') return 'elem';
    return '';
  };
  C.perm = function (u, d) {
    if (!u) return 'none';
    var admin = !!(C.cls && C.cls.canAdmin(u));
    if (admin && !adminPermSet(u)) return 'edit';
    if (!admin && C.cls && C.cls.roleOf(u) === 'viewer') return 'view';
    var v = (u.perms || {})[C.PK[d]];
    return v === 'edit' ? 'edit' : v === 'view' ? 'view' : 'none';
  };
  // 실시간 동기화: 화면(owner)이 살아있는 동안 paths(배열 또는 함수)를 주기적으로 읽어, 다른 기기·탭에서 바뀌면 onChange 호출.
  // 입력 중이거나 팝업이 열려 있으면(busy) 건드리지 않고 다음 주기에 다시 확인한다.
  C.watch = function (owner, paths, onChange, busy) {
    var last = null, run = false, timer;
    function tick() {
      if (!document.body.contains(owner)) { clearInterval(timer); document.removeEventListener('visibilitychange', tick); return; }
      if (document.hidden || run) return;
      var ps = typeof paths === 'function' ? paths() : paths;
      run = true;
      Promise.all(ps.map(function (p) {
        return C.fetchPath(p, true).then(function (x) {
          if (!x.same) C.cacheSet(p, x.v);
          return x.v;
        }).catch(function () { return null; });
      })).then(function (res) {
        run = false;
        var sig = JSON.stringify([ps, res]);
        if (last === null) { last = sig; return; }
        if (sig === last) return;
        var a = document.activeElement;
        if (document.querySelector('div[style*="100001"]') || (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && owner.contains(a)) || (busy && busy())) return;
        last = sig; onChange();
      }).catch(function () { run = false; });
    }
    timer = setInterval(tick, 6000);
    document.addEventListener('visibilitychange', tick);
    tick();
    return { reset: function () { last = null; } };
  };
  /* 저장(PUT·PATCH·DELETE)이 끝나면 그 경로의 메모리 캐시를 버린다 — 저장 직후 옛 값으로 덮어쓰지 않게.
     (화면은 저장한 값을 이미 들고 그리므로 사용자는 그대로 보고, 다음에 탭을 다시 열 때 서버 값을 새로 받는다) */
  function cacheDropPath(p) {
    var ns = syncNs();
    function match(k) { return p === k || p.indexOf(k + '/') === 0 || k.indexOf(p + '/') === 0; }
    Object.keys(MEM).forEach(function (k) { if (match(k)) delete MEM[k]; });
    Object.keys(ETAG).forEach(function (k) { if (match(k)) { delete ETAG[k]; delete FETCHED_AT[k]; } });
    var s = store(); if (!s) return;
    var pr = CH_PREFIX + ns + '_', dead = [];
    try {
      for (var i = 0; i < s.length; i++) {
        var key = s.key(i);
        if (!key || key.indexOf(pr) !== 0) continue;
        var k; try { k = decodeURIComponent(key.slice(pr.length)); } catch (e) { k = key.slice(pr.length); }
        if (match(k)) dead.push(key);
      }
      dead.forEach(function (k) { try { s.removeItem(k); } catch (e) {} });
    } catch (e) {}
  }
  C.cacheDropPath = cacheDropPath;
  /* 변경 이력: church_* 데이터에 쓰는 모든 요청을 church_log에 기록한다.
     이전 값 → 새 값을 함께 남기되, 긴 글은 잘라 쓰고 사진·큰 데이터와
     비밀번호 관련 값(salt/hash 등)은 남기지 않는다. */
  (function () {
    var _f = window.fetch.bind(window);
    var LAB = [[/^church_week_|^church_elem_week|^church_sharefmt/, '주일 교회학교'], [/^church_curriculum/, '공과·담당자표'], [/^church_classes/, '반'], [/^church_teachers/, '교사 현황'], [/^church_teacher_off/, '교사모임 미진행'], [/^church_teacher_fellowship/, '교사 교제록'], [/^church_teacher_att/, '교사 출석'], [/^church_teacher_absn/, '교사 불참 사유'], [/^church_manual/, '교사 매뉴얼'], [/^church_masters/, '기본 목록'], [/^church_events/, '행사관리'], [/^church_stu_/, '학생'], [/^church_att_/, '출석'], [/^church_absn_/, '불참 사유'], [/^church_off_/, '출석 제외일'], [/^church_evatt/, '행사 참가'], [/^church_taluse_/, '달란트 사용'], [/^church_talset_/, '달란트 설정'], [/^church_tal_/, '달란트'], [/^church_budget_system/, '회계'], [/^church_notice/, '공지'], [/^church_feedback/, '개선 건의'], [/^church_users/, '회원']];
    C.logLabel = function (p) {
      var seg = p.split('/'), root = seg[0], lab = '기타';
      LAB.some(function (l) { if (l[0].test(root)) { lab = l[1]; return true; } });
      var div = /_kinder$/.test(root) ? '유치부' : /_elem$/.test(root) ? '초등부' : (/_mid$/.test(root) || /_youth$/.test(root)) ? '중고등부' : '';
      if (/^church_budget_system/.test(root)) div = /_mid$/.test(root) ? '중고등부' : '유초등부';
      return { cat: lab, div: div, target: seg.slice(1).join('/') };
    };
    /* 사람이 읽을 내용이 아닌 비밀값·자동 기록·내부 설정 항목 */
    var SENS = /salt|hash|pass|token|secret|credential|fcm|prefs|pushPrefs|permAdmin|cidsSet|device|notify|seen|unread|readAt|ackAt/i;
    var META = /^(updatedAt|updatedBy|createdAt|createdBy|lastSeenAt|lastSeen|lastSeenBy|sunday|id|ts|at|ua|userAgent|seen|read|ack|notify|notifyPrefs|prefs|pushPrefs|fcmTokens|fcmToken|token|tokens|device|permAdmin|cidsSet|deletedAt)$/i;
    /* 이력에 아예 남기지 않는 경로: 공지 확인/푸시 대기열/백업/로그/건의 같은 시스템 기록과
       회원의 푸시 토큰·알림 설정·최근 접속 시각 같은 자동/설정 경로 */
    var LOG_SKIP_ROOT = /^church_(log|backups?|ok|pending|notice_read|feedback|push_queue)(\/|$)/;
    var SYS_SEG = /^(fcmTokens|fcmToken|pushPrefs|lastSeenAt|lastSeen|seen|read|ack|notify|notifyPrefs|prefs|device|ua|userAgent|token|tokens|permAdmin|cidsSet|imageTable)$/i;
    function sysPath(p) {
      if (LOG_SKIP_ROOT.test(p) || /imageTable/.test(p)) return true;
      var segs = String(p).split('/');
      for (var i = 1; i < segs.length; i++) if (SYS_SEG.test(segs[i])) return true;
      return false;
    }
    var KLAB = { staff: '담당자', topic: '주제', verse: '말씀', verseText: '말씀 본문', hymn: '찬양', hymnUrl: '찬양 링크', song: '찬양곡', songUrl: '찬양곡 링크', teachUrl: '공과 링크', bandUrl: '밴드 링크', monthVerse: '이달의 말씀', name: '이름', role: '역할', title: '제목', body: '내용', text: '내용', target: '대상', memo: '메모', note: '비고', amount: '금액', date: '날짜', dept: '부서', classId: '반', phone: '전화번호', birth: '생일' };
    function isMeta(k) {
      var segs = String(k).split('/');
      for (var i = 0; i < segs.length; i++) {
        if (META.test(segs[i]) || SENS.test(segs[i]) || SYS_SEG.test(segs[i])) return true;
      }
      return false;
    }
    function fmtVal(v) {
      if (v === null || v === undefined) return '(없음)';
      if (typeof v === 'string') {
        if (/^data:|^https?:\/\/\S{120,}/.test(v) || v.length > 400) return '(긴 내용 ' + v.length + '자)';
        return v.length > 30 ? v.slice(0, 30) + '…' : (v === '' ? '(빈 값)' : v);
      }
      if (typeof v === 'number' || typeof v === 'boolean') return String(v);
      if (Array.isArray(v)) {
        if (!v.length) return '(없음)';
        /* 담당자 목록 [{role,name}]은 "공과 졸, 찬율 입"으로 푼다 */
        var parts = v.slice(0, 8).map(function (x) {
          if (x && typeof x === 'object' && (x.role !== undefined || x.name !== undefined)) return ((x.role || '') + ' ' + (x.name || '')).trim();
          return fmtVal(x);
        });
        return parts.join(', ') + (v.length > 8 ? ' 외 ' + (v.length - 8) + '개' : '');
      }
      var ks = Object.keys(v).filter(function (k) { return !isMeta(k); });
      if (!ks.length) return '(없음)';
      var ps = ks.slice(0, 6).map(function (k) { return (KLAB[k] || k) + ' ' + fmtVal(v[k]); });
      return ps.join(', ') + (ks.length > 6 ? ' 외 ' + (ks.length - 6) + '개' : '');
    }
    /* 담당자 배열은 역할별로 비교해 바뀐 역할만 한 줄씩 */
    function staffLines(oldV, newV, prefix) {
      var om = {}, nm = {}, roles = [];
      (Array.isArray(oldV) ? oldV : []).forEach(function (x) { if (x && x.role) { om[x.role] = x.name || ''; if (roles.indexOf(x.role) < 0) roles.push(x.role); } });
      (Array.isArray(newV) ? newV : []).forEach(function (x) { if (x && x.role) { nm[x.role] = x.name || ''; if (roles.indexOf(x.role) < 0) roles.push(x.role); } });
      var lines = [];
      roles.forEach(function (r) {
        if ((om[r] || '') === (nm[r] || '')) return;
        lines.push(prefix + ' ' + r + ': ' + (om[r] || '(없음)') + ' >>> ' + (nm[r] || '(없음)'));
      });
      return lines;
    }
    function isStaffArr(v) { return Array.isArray(v) && v.length && v.every(function (x) { return x && typeof x === 'object' && x.role !== undefined && x.name !== undefined; }); }
    function diffText(oldV, newV, isPatch) {
      var lines = [];
      if (newV !== null && typeof newV === 'object' && !Array.isArray(newV) &&
          (isPatch || oldV === null || oldV === undefined || (typeof oldV === 'object' && !Array.isArray(oldV)))) {
        var keys = Object.keys(newV).filter(function (k) { return !isMeta(k); });
        /* 여러 주를 한 번에 저장하면 날짜를 붙여 구분한다 */
        var dates = {};
        keys.forEach(function (k) { var d = k.split('/')[0]; if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dates[d] = 1; });
        var multiDate = Object.keys(dates).length > 1;
        var changed = 0;
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i], seg = k.split('/'), last = seg[seg.length - 1];
          /* PATCH 키가 "2026-12-21/staff" 같은 경로면 이전 값도 그 경로로 찾는다 */
          var ov = oldV;
          for (var j = 0; j < seg.length && ov !== null && typeof ov === 'object'; j++) ov = ov[seg[j]];
          if (JSON.stringify(ov) === JSON.stringify(newV[k])) continue;
          changed++;
          if (lines.length >= 8) continue;
          var lab = (multiDate && /^\d{4}-\d{2}-\d{2}$/.test(seg[0]) ? seg[0].slice(5).replace('-', '/') + '주 ' : '') + (KLAB[last] || last);
          if (last === 'staff' && (isStaffArr(ov) || isStaffArr(newV[k]))) lines = lines.concat(staffLines(ov, newV[k], lab));
          else lines.push(lab + ': ' + fmtVal(ov) + ' >>> ' + fmtVal(newV[k]));
        }
        if (changed > 8) lines.push('…외 ' + (changed - 8) + '개 항목');
        if (!lines.length) return '';
        return lines.join('\n').slice(0, 700);
      }
      if (JSON.stringify(oldV) === JSON.stringify(newV)) return '';
      if (isStaffArr(oldV) || isStaffArr(newV)) return staffLines(oldV, newV, '담당자').join('\n').slice(0, 700);
      return fmtVal(oldV) + ' >>> ' + fmtVal(newV);
    }
    C._diffText = diffText;
    /* 마지막으로 성공한 GET 응답 값(경로 → 값). 쓰기 이력의 '이전 값'을
       추가 GET 없이 바로 읽기 위한 메모리 스냅샷이다. */
    var SNAP = {};
    function fbPath(u) { return String(u).slice(C.FB.length + 1).split('.json')[0].split('?')[0]; }
    function snapMatch(k, p) { return k === p || p.indexOf(k + '/') === 0 || k.indexOf(p + '/') === 0; }
    function snapDrop(p) { Object.keys(SNAP).forEach(function (k) { if (snapMatch(k, p)) delete SNAP[k]; }); }
    function snapLookup(p) {
      var segs = String(p).split('/');
      for (var i = segs.length; i >= 1; i--) {
        var key = segs.slice(0, i).join('/'), v;
        if (Object.prototype.hasOwnProperty.call(SNAP, key)) v = SNAP[key];
        else { try { v = C.cacheGet ? C.cacheGet(key) : undefined; } catch (e) { v = undefined; } }
        if (v === undefined) continue;
        for (var j = i; j < segs.length; j++) {
          if (v === null || typeof v !== 'object') return null;
          v = v[segs[j]];
        }
        return v === undefined ? null : v;
      }
      return undefined;
    }
    window.fetch = function (u, o) {
      var m = String((o && o.method) || 'GET').toUpperCase();
      var isChurch = typeof u === 'string' && u.indexOf(C.FB + '/church_') === 0;
      /* GET 응답을 스냅샷에 저장 (이력 비교용 — 실패해도 원래 요청에 영향 없음) */
      if (isChurch && m === 'GET') {
        return _f(u, o).then(function (r) {
          if (r && r.ok && typeof r.clone === 'function') {
            try {
              var gp = fbPath(u);
              if (gp && !sysPath(gp)) {
                r.clone().json().then(function (j) { SNAP[gp] = j; }).catch(function () {});
              }
            } catch (e) {}
          }
          return r;
        });
      }
      var logIt = null;
      if (isChurch && m !== 'GET') {
        try {
          var p = fbPath(u);
          var doLog = !!p && !sysPath(p);
          var usr = C.getUser && C.getUser(), L = p ? C.logLabel(p) : null, b = o && o.body;
          var newV = null, parseOk = false, big = typeof b === 'string' && b.length > 60000;
          if (doLog && !big && (m === 'PATCH' || m === 'PUT' || m === 'POST')) {
            try { newV = JSON.parse(b); parseOk = true; } catch (e) { parseOk = false; }
            if (parseOk && newV && typeof newV === 'object' && !Array.isArray(newV)) {
              var realKeys = Object.keys(newV).filter(function (k) { return !isMeta(k); });
              if (!realKeys.length) doLog = false;   /* 내부·설정 항목만 바뀐 쓰기는 기록도, 이전 값 조회도 하지 않는다 */
            }
          }
          var oldSnap = doLog ? snapLookup(p) : undefined;   /* cacheDropPath 전에 캐시에서 이전 값 확보 */
          cacheDropPath(p);
          snapDrop(p);
          if (doLog) {
            logIt = { p: p, needOld: oldSnap === undefined && !big };
            logIt.send = function (oldP) {
              function emit(oldV, known) {
                var chg = '';
                if (big) {
                  /* 사진·긴 글처럼 큰 변경은 상세 비교 대신 카테고리명과 함께 한글로만 안내 */
                  chg = L.cat + ' 내용이 크게 바뀌어 상세 비교는 생략했습니다 (사진·긴 글 포함)';
                } else if (m === 'DELETE') {
                  if (!known) return;
                  chg = diffText(oldV, null, false);
                  if (!chg || chg === '(없음)' || chg === '(없음) >>> (없음)') return;
                } else if (!parseOk) {
                  return;
                } else if (known) {
                  chg = diffText(oldV, newV, m === 'PATCH');
                  if (!chg) return;
                } else {
                  /* 이전 값을 확인하지 못했을 때도 새 값만 읽기 쉬운 한글로 남긴다 */
                  chg = '새 값: ' + fmtVal(newV);
                  if (chg === '새 값: (없음)') return;
                }
                var logBody = JSON.stringify({ at: Date.now(), by: usr ? usr.name : '(비로그인)', byKey: usr ? (usr.key || '') : '', m: m, cat: L.cat, div: L.div, target: L.target.slice(0, 80), sum: '', chg: chg.slice(0, 700) });
                var postLog = function () { return _f(C.FB + '/church_log.json', { method: 'POST', body: logBody }).then(function (r) { if (!r.ok) throw new Error(r.status); }); };
                postLog().catch(function () { setTimeout(function () { postLog().catch(function () {}); }, 1500); });
              }
              if (big || oldSnap !== undefined) { emit(oldSnap, true); return; }
              /* 캐시에 이전 값이 없을 때만: 쓰기와 동시에 이전 값을 백그라운드로 읽되(최대 500ms)
                 쓰기 응답을 이 GET 이 끝날 때까지 막지 않는다 */
              var done = false;
              function once(v, known) { if (done) return; done = true; clearTimeout(timer); emit(v, known); }
              var timer = setTimeout(function () { once(null, false); }, 500);
              if (!oldP) { once(null, false); return; }
              oldP.then(function (v) { once(v, true); });
            };
          }
        } catch (e) { logIt = null; }
      }
      if (!logIt) return _f(u, o);
      /* 쓰기 요청은 곧바로 보낸다. 사전 GET 이 끝나길 기다리지 않는다 */
      var oldP = null;
      if (logIt.needOld) {
        oldP = _f(C.FB + '/' + logIt.p + '.json?_=' + Date.now(), { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : null; })
          .catch(function () { return null; });
      }
      var wp = _f(u, o);
      wp.then(function (r) { if (r && r.ok) logIt.send(oldP); }, function () {});
      return wp;
    };
  })();})();

/* 버튼을 누르면 살짝 진동 (안드로이드 등 지원 기기만, iOS 사파리는 미지원)
   1225-212: pointerdown 은 스크롤을 시작할 때(손을 대기만 해도) 울려서, 실제로 누른 click 에서만 울린다.
   스크롤·드래그 끝에는 click 이 발생하지 않으므로 스크롤 중 오발동이 없다. */
(function () {
  var last = 0;
  document.addEventListener('click', function (e) {
    try {
      if (!navigator.vibrate) return;
      var t = e.target && e.target.closest ? e.target.closest('button, a, [role="button"], .ch-menu-item, .ch-btn') : null;
      if (!t || t.disabled) return;
      var now = Date.now();
      if (now - last < 80) return;
      last = now;
      navigator.vibrate(12);
    } catch (err) {}
  }, true);
})();

/* ================= 1226-18: 세부 화면 맨 위 1단 서브탭 좌우 스와이프 =================
   허브 세부 화면의 맨 위 1단 서브탭 줄만 화면 좌우 스와이프로 옆 탭으로 옮긴다.
   · 대상(맨 위 1단):
       학생관리 · 중고등부 학생관리  .ch-stu-tabs       (출석|달란트|학생 명단 / 중고등부 출석체크|출석현황|학생 명단)
       교사모임                     .ch-tchr-tabs      (교제록|출석체크|출석현황|교사 현황)
       교사 매뉴얼                  .ch-manual-divtabs (공통|유치부|초등부)
       회원 관리                    .ch-admintabs      (권한|반 관리|기본 목록 관리|수정 이력|백업)
     회계(.view-tabs)는 accounting.js 의 기존 스와이프(1225-212)가 맡고, 이 헬퍼는 __gateMode 허브에서만 돈다.
     주일(주 이동 스와이프)·행사관리(달력 달 이동 스와이프)는 탭 줄이 없어 이 헬퍼가 가로채지 않는다.
   · 왼쪽으로 밀기(dx<0) = 다음 탭, 오른쪽으로 밀기 = 이전 탭. 처음·마지막에서는 더 넘기지 않는다(순환 없음).
   · 감도는 회계·TOGETHER와 동일: 500ms 안 |dx| > 56 이고 |dx| > |dy| × 1.6.
   · 탭 전환은 그 탭 버튼을 누른 것과 똑같이 button.click() 을 부른다
     → 세션 저장·뒤로가기 히스토리(NAV.pushSub)·다시 그리기가 클릭과 같은 길을 탄다.
   · 2단·하위 탭과 필터 칩(.ch-stu-subtabs·.ch-stat-seg·.ch-tchr-day·.ch-tchr-dept·.ch-tchr-mf·.ch-tf-div·.ch-tf-meetfilter·
     .ch-rk-sorts·.ch-tchr-gsel·.ch-tchr-gmet·.ch-tchr-seg·.ch-tchr-pvseg·.ch-manual-cats·.ch-mst-tabs·.ch-mst-subs·
     .ch-rec-gtabs·.ch-share-tabs·.ch-fb-tabs·.ch-permseg), 부서 선택(.ch-div), 탭 줄 자신과 탭 버튼은 건드리지 않는다.
   · 제외(가드): 입력칸(input·textarea·select·contenteditable), 표·가로 스크롤(table·.table-scroll·.sheet-scroll-container·.ch-gridwrap),
     달력(.ch-ev-cal·.ch-ev-calwrap), 팝업·모달(.ch-modal-ov·.ch-ev-sheet·.ch-ev-formov·.ch-share-ov·.ch-studay-bg·
     .ch-manual-preview-ov·.ch-manual-popup-back·.modal-overlay·z-index 100001 팝업), [data-no-tab-swipe].
     → weekly.js 주 이동, events.js 달력 달 이동, grid.js 가로 스크롤·길게 눌러 선택과 겹치지 않는다. */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH;
  if (!C) return;
  var BAR_SEL = '.ch-stu-tabs, .ch-tchr-tabs, .ch-manual-divtabs, .ch-admintabs';
  var BLOCK_SEL = [
    'input', 'textarea', 'select', '[contenteditable="true"]',
    'table', '.table-scroll', '.sheet-scroll-container', '.ch-gridwrap',
    '.ch-ev-cal', '.ch-ev-calwrap',
    '.modal-overlay', '.ch-modal-ov', '.ch-ev-sheet', '.ch-ev-formov',
    '.view-tabs', '.ch-subtabs', '[data-no-tab-swipe]',
    /* 맨 위 1단이 아닌 2단·하위 탭, 필터 칩, 부서 선택 */
    '.ch-div', '.ch-stu-subtabs', '.ch-stat-seg', '.ch-tchr-day', '.ch-tchr-dept', '.ch-tchr-mf',
    '.ch-tf-div', '.ch-tf-meetfilter', '.ch-rk-sorts', '.ch-tchr-gsel', '.ch-tchr-gmet', '.ch-tchr-seg', '.ch-tchr-pvseg',
    '.ch-rec-gtabs', '.ch-share-tabs', '.ch-fb-tabs', '.ch-mst-tabs', '.ch-mst-subs', '.ch-manual-cats', '.ch-permseg',
    /* 맨 위 1단 탭 줄 자신(탭 누르기·가로 스크롤과 충돌하지 않게) */
    '.ch-stu-tabs', '.ch-tchr-tabs', '.ch-manual-divtabs', '.ch-admintabs'
  ].join(', ');
  var POPUP_SEL = '.modal-overlay.open, .modal-overlay[style*="flex"], .modal-overlay[style*="block"], ' +
    '.ch-modal-ov, .ch-ev-sheet, .ch-ev-formov, .ch-share-ov, .ch-studay-bg, .ch-manual-preview-ov, .ch-manual-popup-back, ' +
    'div[style*="100001"]';

  function shown(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (n.hidden) return false;
      if (n.style && n.style.display === 'none') return false;
    }
    return true;
  }
  function popupOpen() {
    var els = document.querySelectorAll(POPUP_SEL);
    for (var i = 0; i < els.length; i++) if (shown(els[i])) return true;
    return false;
  }
  function barButtons(bar) {
    var out = [];
    for (var i = 0; i < bar.children.length; i++) {
      var b = bar.children[i];
      if (b.tagName === 'BUTTON' || b.getAttribute('role') === 'tab') out.push(b);
    }
    return out;
  }
  /* 지금 화면에 보이는 맨 위 1단 탭 줄 하나 (없으면 null) */
  function topBar() {
    var bars = document.querySelectorAll(BAR_SEL);
    for (var i = 0; i < bars.length; i++) {
      var bar = bars[i];
      if (!shown(bar)) continue;
      var btns = barButtons(bar);
      if (btns.length > 1) return { bar: bar, btns: btns };
    }
    return null;
  }
  function activeIdx(btns) {
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.classList.contains('primary') || b.classList.contains('active') ||
          b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true') return i;
    }
    return -1;
  }
  function move(dir) {
    var t = topBar();
    if (!t) return false;
    var i = activeIdx(t.btns);
    if (i < 0) return false;
    var j = i + dir;
    if (j < 0 || j >= t.btns.length) return false;   /* 처음·마지막에서는 더 넘기지 않는다 */
    if (t.btns[j].disabled) return false;
    t.btns[j].click();
    return true;
  }
  function blocked(target) {
    var n = target && target.nodeType === 1 ? target : (target && target.parentNode);
    if (n && n.closest) {
      if (n.closest(BLOCK_SEL)) return true;
    }
    return popupOpen();
  }

  var sx = null, sy = null, sat = 0;
  document.addEventListener('touchstart', function (e) {
    var t = e.touches && e.touches[0];
    if (!t || e.touches.length > 1 || blocked(e.target)) { sx = null; sy = null; return; }
    sx = t.clientX; sy = t.clientY; sat = Date.now();
  }, { passive: true });
  document.addEventListener('touchcancel', function () { sx = null; sy = null; }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
    var x0 = sx, y0 = sy, at = sat;
    sx = null; sy = null;
    if (!t || blocked(e.target)) return;
    var dx = t.clientX - x0, dy = t.clientY - y0, dt = Date.now() - at;
    if (dt > 500) return;
    if (Math.abs(dx) <= 56) return;
    if (Math.abs(dx) <= Math.abs(dy) * 1.6) return;
    move(dx < 0 ? 1 : -1);
  }, { passive: true });

  /* 테스트·다른 모듈에서 확인할 수 있게 (탭 전환은 탭 버튼 클릭과 같은 길) */
  C.subtabSwipe = { bars: BAR_SEL, topBar: topBar, activeIdx: activeIdx, move: move, blocked: blocked, popupOpen: popupOpen };
})();
