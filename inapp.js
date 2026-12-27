/* 인앱 브라우저(카카오톡·네이버·인스타그램 등)에서 열렸을 때 외부 브라우저(크롬)·설치된 앱으로 바로 넘긴다.
   - 카톡 인앱은 화면이 좁고 공유·로그인이 막혀서, 앱이 깔린 사람은 앱으로 바로 들어가게 한다.
   - 일반 브라우저(크롬·사파리)와 홈 화면에 추가한 앱(standalone)에서는 아무 동작도 하지 않는다.
   - 주소의 쿼리(?tab=weekly&div=elem&date=2026-12-20)는 intent:// 로 옮길 때도 그대로 보존한다.
   - 자동 이동이 막히면 화면 맨 위에 '📲 앱에서 바로 열기' 배너를 띄운다(1탭 이동 / 닫기).
   - 1226-16: 배너 버튼은 location.replace 를 부르는 <button> 이 아니라 진짜 <a href="intent://..."> 앵커다.
     카톡·인스타 등 인앱 웹뷰는 스크립트가 부르는 intent:// 를 막지만, 사용자가 누른 앵커 이동은 통과시키는 경우가 많다.
     2단계 폴백(카톡 밖으로 열기 → kakaotalk://web/openExternal?url=...)도 같은 앵커의 href 만 바꿔 실행한다.
   - ?nointent=1 로 들어오면 자동 이동과 배너를 모두 끈다(문제 생겼을 때의 탈출구). */
(function () {
  'use strict';

  /* 부서를 고르지 않은 허브 화면에서는 회계 스크립트가 아래에서 일부러 '부서 선택 대기' 로 멈춘다(정상 흐름).
     이 안내용 오류만 콘솔의 'Uncaught' 오류로 남기지 않는다 — 진짜 오류는 그대로 보인다. */
  try {
    window.addEventListener('error', function (e) {
      var m = e && e.message;
      if (m === '부서 선택 대기' || m === '교회학교 회계 접근 권한 없음') { if (e.preventDefault) e.preventDefault(); }
    });
  } catch (e) {}

  var TRY_KEY = 'church_inapp_try';
  var TRY_GAP = 5 * 60 * 1000; /* 5분 안에 이미 자동 이동을 시도했으면 다시 하지 않는다(뒤로가기 무한 루프 방지) */
  var BAR_ID = 'churchInappBar';

  function ua() { return String((typeof navigator !== 'undefined' && navigator.userAgent) || ''); }

  function isStandaloneNow() {
    try {
      var mm = window.matchMedia;
      if (typeof mm === 'function') {
        if (mm('(display-mode: standalone)').matches) return true;
        if (mm('(display-mode: fullscreen)').matches) return true;
        if (mm('(display-mode: minimal-ui)').matches) return true;
      }
    } catch (e) {}
    return navigator.standalone === true; /* iOS 홈 화면 앱 */
  }

  /* 어떤 앱의 인앱 브라우저인지. 모르는 앱의 안드로이드 웹뷰('; wv')도 포함한다. */
  function appKind(s) {
    if (/KAKAOTALK/i.test(s)) return 'kakao';
    if (/NAVER\s*\(inapp/i.test(s)) return 'naver';
    if (/DaumApps|\bDaum\b/i.test(s)) return 'daum';
    if (/Instagram/i.test(s)) return 'instagram';
    if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(s)) return 'facebook';
    if (/\bBAND\//i.test(s)) return 'band';
    if (/\bLine\//i.test(s)) return 'line';
    if (/Telegram/i.test(s)) return 'telegram';
    if (/;\s*wv\)/i.test(s)) return 'webview';
    return '';
  }

  function absUrl() {
    try { return new URL(location.href).href; } catch (e) { return String(location.href); }
  }

  /* https://host/path?query -> intent://host/path?query#Intent;scheme=https;action=android.intent.action.VIEW;
       category=android.intent.category.BROWSABLE;S.browser_fallback_url=...;end
     package 를 지정하지 않는다. package=com.android.chrome 을 넣으면 안드로이드가 "크롬 브라우저"를 바로 열어 버려서,
     홈 화면에 추가해 둔 앱(WebAPK)이 주소를 가로채지 못한다. package 를 빼면 설치된 앱이 먼저 매칭되고,
     받아 줄 앱이 없으면 S.browser_fallback_url 로 열린다.
     해시(#...)는 intent 규격에서 '#Intent' 자리에 쓰이므로 경로에서 뺀다(이 앱은 해시 라우팅을 쓰지 않는다). */
  function buildIntent(href) {
    var u;
    try { u = new URL(href); } catch (e) { return ''; }
    var scheme = String(u.protocol || 'https:').replace(':', '') || 'https';
    return 'intent://' + u.host + u.pathname + u.search +
      '#Intent;scheme=' + scheme +
      ';action=android.intent.action.VIEW' +
      ';category=android.intent.category.BROWSABLE' +
      ';S.browser_fallback_url=' + encodeURIComponent(u.href) +
      ';end';
  }

  /* 카카오톡이 intent:// 를 막았을 때 쓰는 카톡 자체 스킴(외부 브라우저로 열기) */
  function kakaoExternal(href) {
    return 'kakaotalk://web/openExternal?url=' + encodeURIComponent(href);
  }

  function readTry() {
    try {
      var raw = sessionStorage.getItem(TRY_KEY);
      if (!raw) return null;
      var v = JSON.parse(raw);
      if (!v || !v.kind) return null;
      return v;
    } catch (e) { return null; }
  }
  function recentTry(kind) {
    var v = readTry();
    return !!(v && v.kind === kind && (Date.now() - (+v.ts || 0)) < TRY_GAP);
  }
  function markTry(kind) {
    try { sessionStorage.setItem(TRY_KEY, JSON.stringify({ kind: kind, ts: Date.now() })); } catch (e) {}
  }

  function detect() {
    var s = ua();
    var kind = appKind(s);
    var android = /Android/i.test(s);
    var ios = /iPhone|iPad|iPod/i.test(s);
    var standalone = isStandaloneNow();
    var off = /(^|[?&])(?:nointent=1|inapp=off)(&|$)/.test(String(location.search || ''));
    var embedded = false;
    try { embedded = window.top !== window.self; } catch (e) { embedded = true; }
    var href = absUrl();
    return {
      kind: kind,
      android: android,
      ios: ios,
      standalone: standalone,
      off: off,
      embedded: embedded,
      skip: !kind || standalone || off || embedded,
      recent: recentTry(kind),
      href: href,
      intentUrl: android ? buildIntent(href) : '',
      externalUrl: kind === 'kakao' ? kakaoExternal(href) : ''
    };
  }

  function navigate(url) {
    var st = window.__INAPP || (window.__INAPP = {});
    st.navigatedTo = url;
    st.autoTried = true;
    try { location.replace(url); return; } catch (e) {}
    try { location.href = url; } catch (e2) {}
  }

  function barText(info) {
    if (info.android) return '안 열리면 ⋯ → 다른 브라우저로 열기';
    if (info.ios) return '오른쪽 위 ⋯ → 기본 브라우저로 열기';
    return '바깥 브라우저로 열어 주세요';
  }

  function makeBar(info) {
    var bar = document.createElement('div');
    bar.id = BAR_ID;
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', '앱에서 열기 안내');
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483000;box-sizing:border-box;' +
      'display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;' +
      'background:#fff;border-bottom:1px solid #dbeafe;box-shadow:0 2px 10px rgba(15,23,42,.16);' +
      'font-family:inherit;color:#0f172a;-webkit-text-size-adjust:100%';

    var txt = document.createElement('div');
    txt.style.cssText = 'flex:1 1 auto;min-width:0;line-height:1.25';
    var t1 = document.createElement('div');
    t1.style.cssText = 'font-size:14px;font-weight:800;color:#1d4ed8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    t1.textContent = '📲 앱에서 바로 열기';
    var t2 = document.createElement('div');
    t2.style.cssText = 'font-size:11.5px;color:#475569;margin-top:1px';
    t2.textContent = barText(info);
    txt.appendChild(t1);
    txt.appendChild(t2);
    bar.appendChild(txt);

    var btn = null;
    if (info.android || (info.ios && info.kind === 'kakao')) {
      /* 진짜 앵커로 만든다. onclick 에서 preventDefault 하지 않아야 브라우저가 '사용자 제스처로 누른 링크'로
         인식해 intent:// · kakaotalk:// 스킴을 인앱 웹뷰에서도 실행해 준다. */
      btn = document.createElement('a');
      btn.setAttribute('role', 'button');
      btn.setAttribute('data-step', '1');
      btn.href = info.android ? (info.intentUrl || buildIntent(info.href)) : (info.externalUrl || kakaoExternal(info.href));
      btn.textContent = info.android ? '앱에서 열기' : '카톡 밖에서 열기';
      btn.style.cssText = 'flex:0 0 auto;display:inline-block;box-sizing:border-box;text-decoration:none;text-align:center;' +
        'border:0;border-radius:8px;background:#1d4ed8;color:#fff;font:inherit;' +
        'font-size:13px;font-weight:700;padding:8px 11px;cursor:pointer;white-space:nowrap;line-height:1.2';
      btn.addEventListener('click', function () {
        /* 앱이 주소를 정리(history.replaceState)해도 카톡에서 누른 원래 링크(딥링크)로 보낸다 */
        var href = info.href || absUrl();
        var cur = btn.getAttribute('href') || '';
        var st = window.__INAPP || (window.__INAPP = {});
        st.navigatedTo = cur;
        st.autoTried = true;
        /* 1단계(intent://)를 눌렀는데 카톡 화면이 그대로 보이면, 잠시 뒤 같은 앵커를 카톡 자체 스킴으로 바꿔 둔다 */
        if (info.android && info.kind === 'kakao' && btn.getAttribute('data-step') === '1') {
          setTimeout(function () {
            if (document.visibilityState === 'hidden') return;
            btn.textContent = '카톡 밖으로 열기';
            btn.setAttribute('data-step', '2');
            btn.setAttribute('href', info.externalUrl || kakaoExternal(href));
            t2.textContent = '안 열리면 한 번 더 눌러 주세요';
          }, 1800);
        }
      });
      bar.appendChild(btn);
    }

    var x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', '앱에서 열기 안내 닫기');
    x.textContent = '✕';
    x.style.cssText = 'flex:0 0 auto;border:0;background:transparent;color:#94a3b8;font-size:18px;line-height:1;' +
      'padding:4px 2px 4px 6px;cursor:pointer';
    x.onclick = function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (bar.parentNode) bar.parentNode.removeChild(bar);
    };
    bar.appendChild(x);
    bar.__btn = btn;
    bar.__sub = t2;

    return bar;
  }

  function scheduleBar(info) {
    function add() {
      if (document.getElementById(BAR_ID)) return;
      if (!document.body) return;
      document.body.appendChild(makeBar(info));
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { setTimeout(add, 0); });
    } else {
      setTimeout(add, 0);
    }
  }

  /* 화면이 다 만들어진 뒤(DOMContentLoaded)에 배너를 먼저 띄우고, 한 프레임 그린 다음에 intent:// 로 넘긴다.
     파싱 도중에 넘기면 카톡이 스킴을 막았을 때 문서가 잘려 빈 화면이 남기 때문이다. */
  function start() {
    var auto = info.android && !info.recent;
    if (!auto) { scheduleBar(info); return; }
    markTry(info.kind);
    scheduleBar(info);
    var raf = window.requestAnimationFrame;
    var go = function () {
      if (raf) raf(function () { raf(function () { navigate(info.intentUrl || buildIntent(info.href)); }); });
      else setTimeout(function () { navigate(info.intentUrl || buildIntent(info.href)); }, 30);
    };
    go();
  }

  var info = detect();
  info.autoTried = false;
  info.navigatedTo = '';
  window.__INAPP = info;
  if (info.skip) return;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
