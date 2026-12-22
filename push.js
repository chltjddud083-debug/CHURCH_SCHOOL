/* 폰 푸시 알림 (FCM 웹 푸시)
   - 내 정보 화면의 「폰 알림 받기」 버튼으로 허용하면 FCM 토큰을 받아
     church_users/<key>/fcmTokens/<토큰해시> 에 저장한다. 월·수 발송은 GitHub Actions가 한다.
   - messagingSenderId/appId는 Firebase 콘솔 프로젝트 설정의 웹 앱 구성 값이다(공개 값).
     비어 있으면 버튼이 설정 필요 안내만 보여준다. */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var CFG = {
    apiKey: 'AIzaSyDTjsV1y_fkb5Hisvv5wv1NqAWp5876uqI',
    projectId: 'churchschool-7aad6',
    messagingSenderId: '437775893145',
    appId: '1:437775893145:web:83f42ad17d3295532f6e08'
  };
  var VAPID = 'BHfgPaOhLlQQkZx87_8TJ24wEXi3_hsK_fdNQj_VITno5nov_16bQVu7PkZV-jf9g-4kfZxtSzLMabcAQHQGV6Q';
  var SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';

  function configured() { return !!(CFG.apiKey && CFG.messagingSenderId && CFG.appId); }
  function supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  var sdkReady = null;
  function loadSdk() {
    if (!sdkReady) {
      sdkReady = loadScript(SDK + 'firebase-app-compat.js')
        .then(function () { return loadScript(SDK + 'firebase-messaging-compat.js'); })
        .then(function () {
          if (!window.firebase.apps.length) window.firebase.initializeApp(CFG);
          return window.firebase.messaging();
        });
    }
    return sdkReady;
  }
  function tokenKey(tok) {
    var h = 0;
    for (var i = 0; i < tok.length; i++) { h = ((h << 5) - h + tok.charCodeAt(i)) | 0; }
    return 't' + (h >>> 0).toString(36) + '_' + tok.length;
  }
  function saveToken(u, tok) {
    var body = {};
    body[tokenKey(tok)] = { token: tok, at: Date.now(), ua: String(navigator.userAgent || '').slice(0, 120) };
    return C.api('/' + u.key + '/fcmTokens', 'PATCH', body);
  }
  function register(u) {
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') throw new Error('알림이 허용되지 않았어요. 폰 설정에서 이 사이트 알림을 허용해 주세요.');
      return Promise.all([loadSdk(), navigator.serviceWorker.ready]);
    }).then(function (r) {
      return r[0].getToken({ vapidKey: VAPID, serviceWorkerRegistration: r[1] });
    }).then(function (tok) {
      if (!tok) throw new Error('알림 토큰을 받지 못했어요. 다시 시도해 주세요.');
      return saveToken(u, tok);
    });
  }

  /* 이미 허용한 기기는 로그인 후 조용히 토큰을 갱신한다 */
  var synced = false;
  C.pushSync = function (u) {
    if (synced || !u || !u.key || !configured() || !supported()) return;
    if (Notification.permission !== 'granted') return;
    synced = true;
    register(u).catch(function () { synced = false; });
  };

  /* 내 정보 화면에 붙는 알림 허용 버튼 */
  C.pushButton = function (u) {
    var wrap = el('div', 'border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:2px 0 10px;background:#f8fafc;');
    var btn = el('button', '', '🔔 폰 알림 받기', 'ch-btn sm');
    btn.type = 'button';
    var hint = el('div', 'font-size:11.5px;color:#64748b;margin-top:3px;line-height:1.4;',
      '켜 두면 공지사항과 주일 담당자 알림이 폰 상태창으로 와요. 아래에서 각각 켜고 끌 수 있어요.');
    wrap.appendChild(btn);
    wrap.appendChild(hint);
    /* 개인 푸시 설정: 공지사항 / 담당자 각각 온·오프 (church_users/<key>/pushPrefs) */
    var prefs = { notice: true, duty: true };
    function prefRow(label, field) {
      var row = el('label', 'display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#334155;cursor:pointer;margin-top:8px;');
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = true;
      cb.style.cssText = 'width:18px;height:18px;margin:0;flex:none;';
      row.appendChild(cb);
      row.appendChild(el('span', 'flex:1;min-width:0;', label));
      cb.onchange = function () {
        var want = !!cb.checked;
        cb.disabled = true;
        var body = {}; body[field] = want;
        C.api('/' + u.key + '/pushPrefs', 'PATCH', body).then(function () {
          cb.disabled = false; prefs[field] = want;
          hint.style.color = '#15803d';
          hint.textContent = label + (want ? ' 켜졌어요.' : ' 꺼졌어요.');
        }).catch(function (e) {
          cb.disabled = false; cb.checked = !want;
          hint.style.color = '#b91c1c';
          hint.textContent = '저장 실패: ' + (e && e.message ? e.message : '다시 시도해 주세요.');
        });
      };
      row._cb = cb; row._field = field;
      return row;
    }
    var rowNotice = prefRow('📢 공지사항 알림', 'notice');
    var rowDuty = prefRow('🔔 담당자 알림 (월·수)', 'duty');
    wrap.appendChild(rowNotice);
    wrap.appendChild(rowDuty);
    C.api('/' + u.key + '/pushPrefs', 'GET').then(function (p) {
      if (p) { prefs.notice = p.notice !== false; prefs.duty = p.duty !== false; }
      rowNotice._cb.checked = prefs.notice;
      rowDuty._cb.checked = prefs.duty;
    }).catch(function () {});

    if (!supported()) {
      btn.disabled = true;
      hint.textContent = '이 기기·브라우저에서는 폰 알림을 쓸 수 없어요. 아이폰은 홈 화면에 앱을 추가한 뒤 열어 주세요.';
      return wrap;
    }
    if (Notification.permission === 'granted') btn.textContent = '🔔 폰 알림 켜짐 (다시 등록)';
    btn.onclick = function () {
      if (!configured()) {
        hint.style.color = '#b91c1c';
        hint.textContent = '푸시 설정이 아직 끝나지 않았어요. 관리자에게 알려 주세요.';
        return;
      }
      btn.disabled = true;
      hint.style.color = '#64748b';
      hint.textContent = '알림 허용 창에서 「허용」을 눌러 주세요...';
      register(u).then(function () {
        btn.disabled = false;
        btn.textContent = '🔔 폰 알림 켜짐 (다시 등록)';
        hint.style.color = '#15803d';
        hint.textContent = '켜졌어요. 월요일·수요일에 담당자 알림이 폰으로 와요.';
      }).catch(function (e) {
        btn.disabled = false;
        hint.style.color = '#b91c1c';
        hint.textContent = e && e.message ? e.message : '알림 등록에 실패했어요. 다시 시도해 주세요.';
      });
    };
    return wrap;
  };
})();
