/* 네트워크 우선: 항상 최신 화면, 오프라인일 때만 저장본. Firebase 요청은 건드리지 않음
   설치할 때 아래 파일 목록을 미리 받아 두어, 한 번도 안 연 화면(교사 매뉴얼 등)도 오프라인에서 열리게 한다. */
var CACHE = "church-app-v4";
var VERSION = "1222-147";
var ASSETS = [
  "index.html", "manifest.webmanifest", "app.css", "hub.css",
  "inapp.js", "fbauth.js", "session.js", "modal-history.js", "nav.js",
  "hub-core.js", "classes.js", "auth.js", "members.js", "modules.js", "grid.js",
  "scores-data.js", "masters-data.js", "masters-admin.js", "scores.js", "autocomplete.js", "weekly.js",
  "events.js", "students.js", "teachers.js", "notice.js", "notify.js", "push.js", "feedback.js", "manual.js", "hub.js",
  "accounting.js", "page-fit.js", "accounting-extras.js", "portal-bar.js", "scrolltop.js",
  "icon-192.png", "icon-512.png", "og-card.png",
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

/* 폰 푸시 수신: 발송 쪽에서 data(title/body/url)로 보낸다 */
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) {}
  var data = d.data || d.notification || d || {};
  var title = data.title || "교회학교 알림";
  var body = data.body || "";
  var url = data.url || "./index.html";
  e.waitUntil(self.registration.showNotification(title, {
    body: body, icon: "icon-192.png", badge: "icon-192.png",
    vibrate: [120, 60, 120], data: { url: url }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  /* 앱 스코프 안 절대 주소로 열어야 홈 화면 앱(PWA)으로 열린다.
     기존 크롬 탭을 navigate로 끌어오면 앱이 아닌 크롬으로 열리므로,
     이미 앱 화면을 보고 있는 창만 focus하고, 아니면 openWindow으로 앱을 연다. */
  var scope = self.registration.scope;
  var target = new URL("index.html", scope).href;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    var inScope = list.filter(function (c) { return c.url && c.url.indexOf(scope) === 0; });
    /* 앱 시작 화면과 같은 창이 하나만 있으면 그 창을 앞으로 */
    var exact = inScope.filter(function (c) { return c.url === target || c.url === scope; });
    if (exact.length === 1 && "focus" in exact[0]) return exact[0].focus();
    if (clients.openWindow) return clients.openWindow(target);
    if (inScope.length && "focus" in inScope[0]) return inScope[0].focus();
  }));
});
