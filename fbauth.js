/* Firebase 보안 로그인 (이메일/비밀번호 REST). KEY가 비어 있으면 아무것도 하지 않아 기존 방식 그대로 동작한다. */
(function () {
  var KEY = 'AIzaSyDTjsV1y_fkb5Hisvv5wv1NqAWp5876uqI';
  var DB = 'firebaseio.com', SK = 'church_fb', LK = 'church_fb_keep';
  var A = window.FBA = { on: !!KEY };
  if (!KEY) return;

  function rd() {
    try {
      var s = sessionStorage.getItem(SK);
      if (!s) { s = localStorage.getItem(LK); if (s) sessionStorage.setItem(SK, s); }
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }
  function wr(t, keep) {
    var s = JSON.stringify(t);
    sessionStorage.setItem(SK, s);
    try {
      if (keep === true) localStorage.setItem(LK, s);
      else if (keep === false) localStorage.removeItem(LK);
      else if (localStorage.getItem(LK)) localStorage.setItem(LK, s);
    } catch (e) {}
  }
  /* 로그아웃·계정 초기화 때 기기에 남은 데이터 캐시(ch_cache_*)도 함께 비운다 */
  function purgeCache() {
    try { if (window.CH && window.CH.cacheClear) { window.CH.cacheClear(); return; } } catch (e) {}
    try {
      var s = window.localStorage, dead = [];
      for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k && k.indexOf('ch_cache_') === 0) dead.push(k); }
      dead.forEach(function (k) { s.removeItem(k); });
    } catch (e) {}
  }
  A.clear = function () { sessionStorage.removeItem(SK); try { localStorage.removeItem(LK); } catch (e) {} purgeCache(); };
  A.save = function (t, keep) { wr(t, keep); };
  A.me = rd;
  // 토큰이 없으면 이전 방식으로 저장된 로그인 정보도 무효로 한다
  if (!rd()) { try { sessionStorage.removeItem('church_user'); localStorage.removeItem('church_user_keep'); } catch (e) {} purgeCache(); }

  var raw = window.fetch.bind(window), refreshing = null;
  A.TIMEOUT_MS = 8000;   /* 토큰 갱신 응답을 기다리는 최대 시간 (무한 대기 방지) */
  function timedRaw(url, opt, ms) {
    ms = ms || A.TIMEOUT_MS || 8000;
    var ctrl = null;
    try { if (typeof AbortController !== 'undefined') ctrl = new AbortController(); } catch (e) {}
    var o = {}; if (opt) Object.keys(opt).forEach(function (k) { o[k] = opt[k]; });
    if (ctrl) o.signal = ctrl.signal;
    var timer = null;
    var timeout = new Promise(function (_, reject) {
      timer = setTimeout(function () {
        var err = new Error('토큰 갱신 시간 초과 (' + (ms >= 1000 ? Math.round(ms / 1000) + '초' : ms + 'ms') + ')');
        err.code = 'TIMEOUT';
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        reject(err);
      }, ms);
    });
    return Promise.race([raw(url, o), timeout]).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  }
  function dead() {
    A.clear();
    try { localStorage.removeItem('church_user_keep'); sessionStorage.removeItem('church_user'); } catch (e) {}
    location.reload();
  }
  function fresh(margin) {
    var t = rd();
    if (!t) return Promise.resolve(null);
    if (t.exp - Date.now() > (margin || 60000)) return Promise.resolve(t.id);
    if (refreshing) return refreshing;
    refreshing = timedRaw('https://securetoken.googleapis.com/v1/token?key=' + KEY, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(t.rt)
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (x) {
      if (!x.ok) {
        if (/TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN/.test((x.j && x.j.error && x.j.error.message) || '')) dead();
        return t.exp > Date.now() ? t.id : null;
      }
      var n = { id: x.j.id_token, rt: x.j.refresh_token, uid: x.j.user_id, exp: Date.now() + (+x.j.expires_in) * 1000 };
      wr(n); return n.id;
    }).catch(function () { return t.exp > Date.now() ? t.id : null; }).then(function (v) { refreshing = null; return v; });
    return refreshing;
  }
  A.fresh = fresh;
  setInterval(function () { fresh(600000); }, 5 * 60000);

  // 모든 DB 요청에 로그인 토큰을 붙인다
  window.fetch = function (u, o) {
    if (typeof u === 'string' && u.indexOf(DB) > 0 && u.indexOf('auth=') < 0) {
      return fresh().then(function (id) {
        if (id) u += (u.indexOf('?') < 0 ? '?' : '&') + 'auth=' + id;
        return raw(u, o);
      });
    }
    return raw(u, o);
  };
  var ES = window.EventSource;
  if (ES) {
    window.EventSource = function (url, cfg) {
      var t = rd();
      if (t && url.indexOf(DB) > 0 && url.indexOf('auth=') < 0) url += (url.indexOf('?') < 0 ? '?' : '&') + 'auth=' + t.id;
      return new ES(url, cfg);
    };
    window.EventSource.prototype = ES.prototype;
  }

  function idt(ep, body) {
    return raw('https://identitytoolkit.googleapis.com/v1/accounts:' + ep + '?key=' + KEY, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) { var e = new Error((j.error && j.error.message) || 'ERR'); e.code = e.message; throw e; }
        return j;
      });
    });
  }
  function tokOf(j) { return { id: j.idToken, rt: j.refreshToken, uid: j.localId, exp: Date.now() + (+j.expiresIn) * 1000 }; }
  A.email = function (key, ver) { return key + (ver ? '.' + ver : '') + '@church.local'; };
  A.pw = function (key, pw) { return sha256('fb:' + key + ':' + pw).slice(0, 40); };
  A.signIn = function (key, ver, pw) { return idt('signInWithPassword', { email: A.email(key, ver), password: A.pw(key, pw), returnSecureToken: true }).then(tokOf); };
  A.signUp = function (key, ver, pw) { return idt('signUp', { email: A.email(key, ver), password: A.pw(key, pw), returnSecureToken: true }).then(tokOf); };
  A.changePw = function (key, pw) {
    return fresh().then(function (id) {
      return idt('update', { idToken: id, password: A.pw(key, pw), returnSecureToken: true });
    }).then(function (j) { var n = tokOf(j); wr(n); return n; });
  };
  /* 계정 지우기 (아이디를 바꿀 때 예전 아이디 계정을 정리한다). t 는 그 계정으로 로그인한 토큰 */
  A.remove = function (t) {
    if (!t || !t.id) return Promise.reject(new Error('INVALID_ID_TOKEN'));
    return idt('delete', { idToken: t.id });
  };
  // 비밀번호가 맞는 계정을 찾는다. 관리자가 초기화하면 버전(ver)이 올라간 새 계정이 만들어진다.
  A.login = function (key, pw) {
    var v = 0;
    function next() {
      if (v > 7) return Promise.reject(new Error('NOACCT'));
      var cur = v++;
      return A.signIn(key, cur, pw).then(function (t) { t.ver = cur; return t; }, function (e) {
        if (/TOO_MANY_ATTEMPTS/.test(e.code || '')) throw new Error('로그인 시도가 너무 많습니다. 잠시 후 다시 시도하세요.');
        return next();
      });
    }
    return next();
  };
})();
