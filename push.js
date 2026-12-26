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
  var DENIED_MSG = '알림이 차단돼 있어요. 주소창 자물쇠(또는 ⋮ 메뉴) → 사이트 설정 → 알림을 「허용」으로 바꾸고 다시 눌러 주세요.';
  function withTimeout(p, ms, msg) {
    return new Promise(function (res, rej) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; rej(new Error(msg)); } }, ms);
      Promise.resolve(p).then(function (v) { if (!done) { done = true; clearTimeout(t); res(v); } },
        function (e) { if (!done) { done = true; clearTimeout(t); rej(e); } });
    });
  }
  /* 삼성 인터넷 등 일부 브라우저는 콜백 방식이거나 응답이 없을 수 있어 양쪽 다 처리한다 */
  function askPermission() {
    if (Notification.permission === 'denied') return Promise.reject(new Error(DENIED_MSG));
    if (Notification.permission === 'granted') return Promise.resolve('granted');
    var p = new Promise(function (res, rej) {
      var settled = false;
      function done(v) { if (!settled) { settled = true; res(v || Notification.permission); } }
      try {
        var r = Notification.requestPermission(done);
        if (r && typeof r.then === 'function') r.then(done, function (e) { if (!settled) { settled = true; rej(e); } });
      } catch (e) { if (!settled) { settled = true; rej(e); } }
    });
    return withTimeout(p, 20000,
      '알림 허용 창이 뜨지 않았어요. 주소창 자물쇠(또는 ⋮ 메뉴) → 사이트 설정 → 알림을 「허용」으로 바꾸고 다시 눌러 주세요. ');
  }

  /* 삼성 인터넷 홈 화면 앱에서는 serviceWorker.ready가 다른 등록을 기다릴 수 있어
     이 앱 sw.js 등록을 직접 확인하고 활성 상태까지 기다린다. */
  function swRegistration() {
    return navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
      if (reg.active) return reg;
      var worker = reg.installing || reg.waiting;
      if (!worker) return navigator.serviceWorker.ready;
      return new Promise(function (res) {
        worker.addEventListener('statechange', function () {
          if (worker.state === 'activated' || reg.active) res(reg);
        });
        setTimeout(function () { res(reg); }, 5000);
      });
    }).catch(function () { return navigator.serviceWorker.ready; });
  }
  /* 앱이 켜져 있을 때 온 푸시도 상태창에 보이게 한다. */
  var foregroundBound = false;
  function bindForeground(messaging) {
    if (foregroundBound || !messaging || typeof messaging.onMessage !== 'function') return;
    foregroundBound = true;
    messaging.onMessage(function (payload) {
      var data = (payload && (payload.data || payload.notification)) || {};
      /* 공지 알림은 상태바에 앱 이름과 공지 제목이 먼저 보이게 한다(담당자 알림은 그대로) */
      var ntitle = data.title || '교회학교 알림';
      if ((data.kind || '') === 'notice') {
        var nt = String(ntitle).replace(/^📢\s*/, '').trim();
        if (!nt || nt === '교회학교 알림') nt = '공지사항';
        ntitle = (nt === '광양교회 교회학교' || nt.indexOf('광양교회 교회학교 ·') === 0)
          ? nt : '광양교회 교회학교 · ' + nt;
      }
      swRegistration().then(function (reg) {
        return reg.showNotification(ntitle, {
          body: data.body || '', icon: 'icon-192.png', badge: 'badge.svg',
          vibrate: [120, 60, 120], data: { url: data.url || './index.html', kind: data.kind || '' }
        });
      }).catch(function () {});
    });
  }
  function register(u, onStage) {
    function stage(s) { if (onStage) onStage(s); }
    stage('perm');
    return askPermission().then(function (perm) {
      if (perm === 'denied') throw new Error(DENIED_MSG);
      if (perm !== 'granted') throw new Error('알림 허용이 취소됐어요. 다시 눌러 「허용」을 선택해 주세요.');
      stage('sdk');
      return Promise.all([
        withTimeout(loadSdk(), 20000, '알림 기능 불러오기가 늦어지고 있어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'),
        withTimeout(swRegistration(), 20000, '앱 준비가 늦어지고 있어요. 새로고침 후 다시 눌러 주세요.')
      ]);
    }).then(function (r) {
      bindForeground(r[0]);
      stage('token');
      return withTimeout(r[0].getToken({ vapidKey: VAPID, serviceWorkerRegistration: r[1] }), 20000,
        '알림 토큰 발급이 늦어지고 있어요. 다시 눌러 주세요.');
    }).then(function (tok) {
      if (!tok) throw new Error('알림 토큰을 받지 못했어요. 다시 시도해 주세요.');
      stage('save');
      return withTimeout(saveToken(u, tok), 20000, '알림 정보 저장이 늦어지고 있어요. 다시 눌러 주세요.');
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
    if (Notification.permission === 'denied') {
      hint.style.color = '#b91c1c';
      hint.textContent = '알림이 차단돼 있어요. 주소창 자물쇠(또는 ⋮ 메뉴) → 사이트 설정 → 알림을 「허용」으로 바꾸고 다시 눌러 주세요.';
    }
    btn.onclick = function () {
      if (!configured()) {
        hint.style.color = '#b91c1c';
        hint.textContent = '푸시 설정이 아직 끝나지 않았어요. 관리자에게 알려 주세요.';
        return;
      }
      btn.disabled = true;
      hint.style.color = '#64748b';
      hint.textContent = '알림 허용 창에서 「허용」을 눌러 주세요...';
      register(u, function (s) {
        hint.textContent = s === 'perm' ? '알림 허용 창에서 「허용」을 눌러 주세요...'
          : s === 'sdk' ? '알림 기능을 준비하고 있어요...'
          : s === 'token' ? '알림 토큰을 받고 있어요...' : '알림 정보를 저장하고 있어요...';
      }).then(function () {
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

  /* 알림 안내 팝업: 기기·계정당 1회만. 키 버전을 올려 기존 설치자에게도 한 번 더 띄운다.
     이미 허용한 사람은 띄우지 않는다. */
  function introKey(u) { return 'ch_push_intro_v3_' + u.key; }
  C.pushIntroShouldShow = function (seen, perm) { return !seen && perm !== 'granted'; };
  var introDone = false;
  C.pushIntro = function (u, tries) {
    if (introDone || !u || !u.key || !configured()) return;
    var seen = false;
    try { seen = !!localStorage.getItem(introKey(u)); } catch (e) {}
    var perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    if (!C.pushIntroShouldShow(seen, perm)) { introDone = true; return; }
    /* 공지·담당자 팝업과 겹치지 않게 잠시 뒤 다시 시도한다 */
    if (document.getElementById('chNoticeOverlay') || document.getElementById('chNotifyOverlay')) {
      if ((tries || 0) < 10) setTimeout(function () { C.pushIntro(u, (tries || 0) + 1); }, 1500);
      return;
    }
    introDone = true;
    function markSeen() { try { localStorage.setItem(introKey(u), String(Date.now())); } catch (e) {} }
    var ov = el('div', '', undefined, 'ch-modal-ov');
    ov.id = 'chPushIntroOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    var card = el('div', '', undefined, 'ch-notice-card');
    var hd = el('div', '', undefined, 'ch-notice-hd');
    var tag = el('div', '', undefined, 'ch-notice-tag');
    tag.appendChild(el('span', '', '🔔 폰 알림 안내'));
    hd.appendChild(tag);
    card.appendChild(hd);
    var bw = el('div', '', undefined, 'ch-notice-bodywrap');
    bw.appendChild(el('h2', '', '공지·담당자 알림을 폰으로 받으세요', 'ch-notice-title'));
    var lines = [
      '1. 삼성 인터넷이나 크롬으로 이 사이트를 열어 주세요.',
      '2. 브라우저 메뉴 → 「홈 화면에 추가」 또는 「앱 설치」를 눌러 앱으로 추가해 주세요.',
      '3. 홈 화면 아이콘으로 앱을 열고, 아래 「알림 켜기」를 눌러 허용해 주세요.',
      '켜 두면 공지사항과 월·수 담당자 알림이 폰 상태창으로 와요. 내 정보에서 각각 켜고 끌 수 있어요.'
    ];
    lines.forEach(function (t) {
      bw.appendChild(el('div', 'font-size:14px;line-height:1.55;color:#334155;margin-top:6px;', t));
    });
    var msg = el('div', 'font-size:13px;line-height:1.45;margin-top:10px;');
    bw.appendChild(msg);
    card.appendChild(bw);
    var ft = el('div', '', undefined, 'ch-notice-foot');
    var acts = el('div', 'display:flex;gap:6px;align-items:stretch;');
    var ok = el('button', '', '🔔 알림 켜기', 'ch-notice-ok');
    ok.type = 'button'; ok.style.flex = '1 1 auto';
    var later = el('button', '', '나중에', 'ch-btn sm');
    later.type = 'button'; later.style.flex = '0 0 auto';
    function close() {
      markSeen();
      if (window.MH) window.MH.close(ov);
      if (ov.parentNode) ov.parentNode.removeChild(ov);
    }
    later.onclick = close;
    ok.onclick = function () {
      if (!supported()) {
        msg.style.color = '#b91c1c';
        msg.textContent = '이 기기·브라우저에서는 폰 알림을 쓸 수 없어요. 브라우저로 열어 홈 화면에 앱을 추가한 뒤 다시 시도해 주세요. (아이폰은 홈 화면 추가가 필요해요)';
        return;
      }
      ok.disabled = true; later.disabled = true;
      msg.style.color = '#64748b';
      msg.textContent = '알림 허용 창에서 「허용」을 눌러 주세요...';
      register(u, function (s) {
        msg.textContent = s === 'perm' ? '알림 허용 창에서 「허용」을 눌러 주세요...'
          : s === 'sdk' ? '알림 기능을 준비하고 있어요...'
          : s === 'token' ? '알림 토큰을 받고 있어요...' : '알림 정보를 저장하고 있어요...';
      }).then(function () {
        msg.style.color = '#15803d';
        msg.textContent = '켜졌어요. 이제 공지·담당자 알림이 폰으로 와요.';
        setTimeout(close, 900);
      }).catch(function (e) {
        ok.disabled = false; later.disabled = false;
        msg.style.color = '#b91c1c';
        msg.textContent = e && e.message ? e.message : '알림 등록에 실패했어요. 다시 시도해 주세요.';
      });
    };
    acts.appendChild(ok); acts.appendChild(later);
    ft.appendChild(acts);
    card.appendChild(ft);
    ov.appendChild(card);
    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, markSeen);
  };
})();
