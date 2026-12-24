/* 네트워크 우선: 항상 최신 화면, 오프라인일 때만 저장본. Firebase 요청은 건드리지 않음
   설치할 때 아래 파일 목록을 미리 받아 두어, 한 번도 안 연 화면(교사 매뉴얼 등)도 오프라인에서 열리게 한다. */
var CACHE = "church-app-v4";
var VERSION = "1225-192";
var ASSETS = [
  "index.html", "manifest.webmanifest", "app.css", "hub.css",
  "inapp.js", "fbauth.js", "session.js", "modal-history.js", "dialog.js", "nav.js",
  "hub-core.js", "classes.js", "auth.js", "members.js", "modules.js", "grid.js",
  "scores-data.js", "masters-data.js", "masters-admin.js", "scores.js", "autocomplete.js", "weekly.js",
  "events.js", "students.js", "teachers.js", "notice.js", "notify.js", "push.js", "feedback.js", "manual.js", "hub.js",
  "accounting.js", "page-fit.js", "accounting-extras.js", "portal-bar.js", "scrolltop.js",
  "icon-192.png", "icon-512.png", "badge.svg", "og-card.png",
  "assets/fonts/NanumSquareRound.woff", "assets/fonts/NanumSquareRoundB.woff", "assets/fonts/NanumSquareRoundEB.woff"
];
self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (ch) {
    return Promise.all(ASSETS.map(function (f) {
      var url = f + (/\.(css|js)$/.test(f) ? "?v=" + VERSION : "");
      return fetch(new Request(url)).then(function (res) {
        if (res && res.ok) return ch.put(url, res);
      }).catch(function () {});
    }));
  }).catch(function () {}));
});
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(function (res) {
    var c = res.clone(); caches.open(CACHE).then(function (ch) { ch.put(r, c); }).catch(function () {});
    return res;
  }).catch(function () { return caches.match(r).then(function (m) { return m || caches.match("index.html"); }); }));
});

/* 폰 푸시 수신: 발송 쪽에서 data(title/body/url)로 보낸다.
   badge는 상태바용 투명 배경 단색 십자가 실루엣(badge.svg)이어야 한다. 불투명 컬러 아이콘을 넣으면
   안드로이드가 알파만 읽어 빈 흰 네모로 보인다. */
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) {}
  var data = d.data || d.notification || d || {};
  var title = data.title || "교회학교 알림";
  var body = data.body || "";
  var url = data.url || "./index.html";
  var kind = data.kind || "";
  e.waitUntil(self.registration.showNotification(title, {
    body: body, icon: "icon-192.png", badge: "badge.svg",
    vibrate: [120, 60, 120], data: { url: url, kind: kind }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  /* 알림을 누르면 무조건 앱으로 연다.
     이미 열려 있는 창을 focus/navigate로 끌어오면 그 창이 크롬·삼성 인터넷·사파리
     탭일 때 인터넷 창으로 열리므로, 기존 창은 건드리지 않는다.
     앱 스코프 안 절대 주소로 openWindow 해야 설치된 홈 화면 앱(PWA)이 그 주소를
     받아 앱으로 열린다. 공지 팝업/주일 교회학교 딥링크 쿼리는 그대로 유지한다. */
  var scope = self.registration.scope;
  var raw = (e.notification.data && e.notification.data.url) || "index.html";
  var target;
  try { target = new URL(raw, scope).href; } catch (err) { target = new URL("index.html", scope).href; }
  if (target.indexOf(scope) !== 0) target = new URL("index.html", scope).href;
  e.waitUntil(Promise.resolve()
    .then(function () { return clients.openWindow ? clients.openWindow(target) : null; })
    .catch(function () { return null; })
    .then(function (win) {
      if (win) return win;
      /* openWindow가 막힌 브라우저에서만, 열려 있는 앱 창을 앞으로 가져온다 */
      return clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
        var inScope = list.filter(function (c) { return c.url && c.url.indexOf(scope) === 0; });
        if (inScope.length && "focus" in inScope[0]) return inScope[0].focus();
      });
    }));
});
