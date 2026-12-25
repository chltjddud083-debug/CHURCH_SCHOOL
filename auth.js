(function () {
  if (!window.__gateMode) return;
  var C = window.CH;
  var FB = C.FB, RESET_CODE = C.RESET_CODE, DEPTS = C.DEPTS, PK = C.PK, PLABEL = C.PLABEL;
  var ukey = C.ukey, newSalt = C.newSalt, api = C.api, el = C.el, setSession = C.setSession, getUser = C.getUser, INPUT = C.INPUT, BTN = C.BTN;
  function hubView() { C.hubView(); }
  /* ---------- 보안 로그인 (Firebase Authentication) ---------- */
  function putRaw(path, method, val) {
    return fetch(FB + '/' + path + '.json', { method: method, headers: { 'Content-Type': 'application/json' }, body: val === undefined ? undefined : JSON.stringify(val) })
      .then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
  }
  var BAD = '이름 또는 비밀번호가 올바르지 않습니다.';
  function secureLogin(key, name, pw, keep) {
    return FBA.login(key, pw).catch(function (e) {
      if (e.message !== 'NOACCT') throw e;
      // 아직 새 방식으로 옮겨지지 않은 기존 회원: 기존 비밀번호가 맞으면 이 자리에서 옮긴다
      return api('/' + key, 'GET').then(function (rec) {
        if (!rec || !rec.hash || sha256(rec.salt + pw) !== rec.hash) throw new Error(BAD);
        return FBA.signUp(key, 0, pw).then(function (t) {
          t.ver = 0; FBA.save(t, false);
          return putRaw('church_ok/' + t.uid, 'PUT', (C.cls ? C.cls.okValue(rec, key) : (rec.role === 'admin' ? 'admin' : 'member')))
            .then(function () { return api('/' + key, 'PATCH', { uid: t.uid, salt: null, hash: null }); })
            .then(function () { return t; });
        }, function (e2) { throw new Error('계정 전환 실패: ' + (e2.code || e2.message)); });
      }, function () { throw new Error(BAD + ' (아직 전환되지 않은 계정이면 회원가입으로 다시 신청하세요)'); });
    }).then(function (t) {
      FBA.save(t, keep);
      return putRaw('church_ok/' + t.uid, 'GET').then(function (ok) {
        if (!ok) {
          return putRaw('church_pending/' + t.uid, 'GET').catch(function () { return null; }).then(function (p) {
            FBA.clear();
            if (p && p.status === 'rejected') throw new Error('가입이 거절되었습니다. 사유: ' + (p.reason || '(사유 없음)') + ' — 회원가입에서 같은 이름·비밀번호로 재신청할 수 있습니다.');
            throw new Error('승인 대기 중입니다. 관리자가 승인하면 로그인할 수 있습니다.');
          });
        }
        return api('/' + key, 'GET');
      }).then(function (rec) {
        if (!rec || rec.deletedAt) { FBA.clear(); throw new Error('삭제된 계정입니다. 관리자에게 문의하세요.'); }
        /* 회원 기록에 uid가 있으면 로그인한 계정과 같은 사람인지 확인한다.
           uid가 없는 레거시 기록은 기존 전환 흐름을 깨지 않게 그대로 둔다. */
        if (rec.uid && rec.uid !== t.uid) { FBA.clear(); throw new Error('회원 기록과 로그인 계정이 일치하지 않습니다. 관리자에게 문의하세요.'); }
        setSession(key, rec, keep);
      });
    });
  }
  function secureSignup(key, name, dept, pw, cids, classLabel) {
    return api('/' + key, 'GET').catch(function () { return null; }).then(function (ex) {
      if (ex) throw new Error('이미 사용 중인 이름입니다. 동명이인은 이름 뒤에 숫자를 붙이세요. (예: 홍길동2)');
      return FBA.signUp(key, 0, pw).catch(function (e) {
        /* 거절됐던 신청자 재신청: 같은 비밀번호로 기존 계정에 로그인해 신청을 새로 쓴다 */
        if (!/EMAIL_EXISTS/.test(e.code || '')) throw e;
        return FBA.signIn(key, 0, pw).catch(function () {
          throw new Error('이미 신청한 이름입니다. 재신청하려면 처음 신청할 때 쓴 비밀번호를 입력하세요. 비밀번호를 잊었으면 관리자에게 문의하세요.');
        });
      });
    }).then(function (t) {
      FBA.save(t, false);
      return putRaw('church_pending/' + t.uid, 'PUT', {
        key: key, name: name, dept: dept, createdAt: Date.now(),
        cids: Array.isArray(cids) ? cids : [], classLabel: classLabel || ''
      }).then(function () { FBA.clear(); });
    }, function (e) {
      if (/EMAIL_EXISTS/.test(e.code || '')) throw new Error('이미 사용 중인 이름입니다. 동명이인은 이름 뒤에 숫자를 붙이세요. (예: 홍길동2)');
      throw e;
    });
  }
  /* ---------- 로그인 / 회원가입 ---------- */
  function authView(mode) {
    var root = document.getElementById('authGate');
    /* 1225-210: 로그인 화면 칸도 지금 화면의 탭·서브·깊이를 그대로 물려받아 뒤로가기 순서가 꼬이지 않게 한다 */
    if (root.style.display !== 'block') {
      var _hs = history.state || {};
      var _at = { ch: 1, tab: _hs.tab || sessionStorage.getItem('church_hub_tab') || 'home', auth: 1 };
      if (typeof _hs.depth === 'number') _at.depth = _hs.depth;
      if (_hs.sub) _at.sub = _hs.sub;
      history.pushState(_at, '');
    }
    root.style.display = 'block';
    root.innerHTML = '';
    var box = el('div', 'max-width:380px;margin:40px auto;background:#fff;border-radius:14px;padding:24px;box-shadow:0 4px 20px rgba(0,0,0,.1);');
    box.appendChild(el('h1', 'margin:0 0 4px;font-size:21px;color:#1e293b;text-align:center;', '광양교회 교회학교 관리 시스템'));
    box.appendChild(el('div', 'color:#64748b;font-size:13px;text-align:center;margin-bottom:16px;', mode === 'login' ? '로그인하세요' : mode === 'signup' ? '회원가입' : '비밀번호 초기화'));
    var msg = el('div', 'color:#b91c1c;font-size:13px;min-height:18px;margin-bottom:8px;');
    function keepBox() {
      var lab = el('label', 'display:flex;align-items:flex-start;gap:8px;font-size:13px;color:#475569;margin:2px 0 10px;cursor:pointer;');
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = true; cb.style.cssText = 'margin-top:2px;width:18px;height:18px;flex:none;';
      lab.appendChild(cb);
      lab.appendChild(el('span', '', '이 기기에서 로그인 유지에 동의합니다 (30일). 공용 기기에서는 선택하지 마세요.'));
      box.appendChild(lab);
      return cb;
    }
    function saveIdBox() {
      var lab = el('label', 'display:flex;align-items:center;gap:8px;font-size:13px;color:#475569;margin:2px 0 6px;cursor:pointer;');
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:18px;height:18px;flex:none;';
      cb.checked = !!localStorage.getItem('church_saved_id');
      lab.appendChild(cb); lab.appendChild(el('span', '', '아이디(이름) 저장'));
      box.appendChild(lab);
      return cb;
    }
    function storeId(cb, name) { try { if (cb.checked) localStorage.setItem('church_saved_id', name); else localStorage.removeItem('church_saved_id'); } catch (e) {} }
    function field(ph, type) { var i = el('input', INPUT); i.placeholder = ph; i.type = type || 'text'; box.appendChild(i); return i; }
    var go = el('button', BTN);
    go.type = 'button';
    function run(fn) {
      msg.style.color = '#b91c1c'; msg.textContent = '';
      go.disabled = true;
      Promise.resolve().then(fn).catch(function (e) { msg.textContent = e.message || String(e); }).then(function () { go.disabled = false; });
    }
    if (mode === 'login') {
      var n = field('이름 (아이디)'), p = field('비밀번호', 'password');
      n.value = localStorage.getItem('church_saved_id') || ''; n.autocomplete = 'username'; p.autocomplete = 'current-password';
      var sid1 = saveIdBox();
      var kb1 = keepBox();
      box.appendChild(msg); go.textContent = '로그인'; box.appendChild(go);
      var doLogin = function () {
        run(function () {
          var name = n.value.trim();
          if (!name || !p.value) throw new Error('이름과 비밀번호를 입력하세요.');
          var key = ukey(name);
          if (C.secure) return secureLogin(key, name, p.value, kb1.checked).then(function () { storeId(sid1, name); location.reload(); });
          return api('/' + key, 'GET').then(function (rec) {
            if (!rec || rec.deletedAt || sha256(rec.salt + p.value) !== rec.hash) throw new Error('이름 또는 비밀번호가 올바르지 않습니다.');
            storeId(sid1, name);
            setSession(key, rec, kb1.checked);
            location.reload();
          });
        });
      };
      go.onclick = doLogin;
      p.onkeydown = function (e) { if (e.key === 'Enter') doLogin(); };
    } else if (mode === 'signup') {
      var n2 = field('이름 (로그인 아이디로 사용)');
      n2.value = localStorage.getItem('church_saved_id') || '';
      box.appendChild(el('div', 'font-size:12.5px;color:#b45309;font-weight:700;margin:-4px 0 10px;', '아이디는 꼭 이름으로 해주세요'));
      var sel = el('select', INPUT);
      var SDEPTS = ['유치부', '초등부', '중고등부'], SPK = { '유치부': 'elem', '초등부': 'elem', '중고등부': 'mid' };
      var oSel = document.createElement('option'); oSel.value = ''; oSel.textContent = '선택하세요'; sel.appendChild(oSel);
      SDEPTS.forEach(function (d) { var o = document.createElement('option'); o.value = d; o.textContent = d; sel.appendChild(o); });
      sel.value = '';
      box.appendChild(sel);
      /* 담당 반 (선택): 관리자가 반을 만들어 두었으면 골라서 신청한다. 반 목록을 읽지 못하면 직접 입력 */
      var cBox = el('div', 'margin-bottom:10px;');
      cBox.appendChild(el('div', 'font-size:13px;color:#475569;margin-bottom:4px;', '담당 반 (선택)'));
      var csel = el('select', INPUT); csel.style.marginBottom = '0';
      var ctxt = el('input', INPUT); ctxt.style.marginBottom = '0'; ctxt.placeholder = '담당 반 (예: 초등부 3반)';
      cBox.appendChild(csel); cBox.appendChild(ctxt); box.appendChild(cBox);
      var CLASSES = {};
      function fillClasses() {
        var d = C.cls ? C.cls.deptOf(sel.value) : '';
        csel.textContent = '';
        var o0 = document.createElement('option'); o0.value = ''; o0.textContent = '담당 반 — 나중에 지정'; csel.appendChild(o0);
        var list = C.cls ? C.cls.list(CLASSES, d) : [];
        list.forEach(function (c) { var o = document.createElement('option'); o.value = c.cid; o.textContent = C.cls.shortLabel(c.name); csel.appendChild(o); });
        csel.style.display = list.length ? '' : 'none';
        ctxt.style.display = list.length ? 'none' : '';
      }
      sel.onchange = fillClasses;
      fillClasses();
      fetch(FB + '/church_classes.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { CLASSES = (C.cls ? C.cls.norm(d) : {}); fillClasses(); }).catch(function () {});
      var p1 = field('비밀번호 (4자 이상)', 'password'), p2 = field('비밀번호 확인', 'password');
      var sid2 = saveIdBox(); sid2.checked = true;
      var kb2 = keepBox();
      box.appendChild(msg); go.textContent = '가입하기'; box.appendChild(go);
      go.onclick = function () {
        run(function () {
          var name = n2.value.trim();
          if (!name) throw new Error('이름을 입력하세요.');
          if (name.length > 20) throw new Error('이름은 20자 이하로 입력하세요.');
          if (SDEPTS.indexOf(sel.value) < 0) { try { sel.focus(); } catch (e) {} throw new Error('소속 부서를 선택하세요.'); }
          if (p1.value.length < 4) throw new Error('비밀번호는 4자 이상이어야 합니다.');
          if (p1.value !== p2.value) throw new Error('비밀번호 확인이 일치하지 않습니다.');
          var key = ukey(name);
          var pickCid = csel.value || '';
          var pickCids = pickCid ? [pickCid] : [];
          var pickLabel = pickCid && CLASSES[pickCid] ? C.cls.stripDept(CLASSES[pickCid].name) : ctxt.value.trim();
          if (C.secure) {
            return secureSignup(key, name, sel.value, p1.value, pickCids, pickLabel).then(function () {
              storeId(sid2, name);
              return C.alert('가입 신청되었습니다. 관리자가 승인하면 로그인할 수 있습니다.').then(function () { authView('login'); });
            });
          }
          return api('/' + key, 'GET').then(function (ex) {
            if (ex) throw new Error('이미 사용 중인 이름입니다. 동명이인은 이름 뒤에 숫자를 붙이세요. (예: 홍길동2)');
            return fetch(FB + '/church_users.json?shallow=true&_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); });
          }).then(function (all) {
            var first = !all || Object.keys(all).length === 0;
            var salt = newSalt();
            var d = sel.value;
            var perms = { elem: 'none', mid: 'none' };
            perms[SPK[d]] = first ? 'edit' : 'none';
            var rec = { name: name, dept: d, salt: salt, hash: sha256(salt + p1.value), role: first ? 'owner' : 'teacher', cids: pickCids, perms: perms, createdAt: Date.now() };
            return api('/' + key, 'PUT', rec).then(function () {
              storeId(sid2, name);
              setSession(key, rec, kb2.checked);
              return (first ? C.alert('첫 가입자이므로 관리자로 등록되었습니다.') : C.alert('가입되었습니다. 교회학교 회계 이용·수정 권한은 관리자가 부여해야 합니다.')).then(function () { location.reload(); });
            });
          });
        });
      };
    } else {
      var n3 = field('이름'), c = field('관리자 초기화 코드', 'password'), np = field('새 비밀번호 (4자 이상)', 'password');
      box.appendChild(msg); go.textContent = '비밀번호 초기화'; box.appendChild(go);
      go.onclick = function () {
        run(function () {
          if (C.secure) throw new Error('비밀번호 초기화는 관리자에게 요청하세요. (관리자가 회원관리에서 임시 비밀번호를 지정합니다)');
          if (c.value !== RESET_CODE) throw new Error('초기화 코드가 올바르지 않습니다.');
          if (np.value.length < 4) throw new Error('비밀번호는 4자 이상이어야 합니다.');
          var key = ukey(n3.value);
          return api('/' + key, 'GET').then(function (rec) {
            if (!rec) throw new Error('해당 이름의 회원이 없습니다.');
            var salt = newSalt();
            return api('/' + key, 'PATCH', { salt: salt, hash: sha256(salt + np.value) });
          }).then(function () { msg.style.color = '#15803d'; msg.textContent = '초기화되었습니다. 로그인하세요.'; });
        });
      };
    }
    var nav = el('div', 'text-align:center;margin-top:14px;font-size:13px;');
    [['login', '로그인'], ['signup', '회원가입'], ['reset', '비밀번호 분실']].forEach(function (m) {
      if (m[0] === mode) return;
      var a = el('a', 'color:#1d4ed8;cursor:pointer;margin:0 8px;', m[1]);
      a.onclick = function () { authView(m[0]); };
      nav.appendChild(a);
    });
    box.appendChild(nav);
    root.appendChild(box);
  }
  C.authView = authView;
})();
