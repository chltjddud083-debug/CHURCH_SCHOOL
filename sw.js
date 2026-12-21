/* 네트워크 우선: 항상 최신 화면, 오프라인일 때만 저장본. Firebase 요청은 건드리지 않음
   설치할 때 아래 파일 목록을 미리 받아 두어, 한 번도 안 연 화면(교사 매뉴얼 등)도 오프라인에서 열리게 한다. */
var CACHE = "church-app-v4";
var VERSION = "1221-134";
var ASSETS = [
  "index.html", "manifest.webmanifest", "app.css", "hub.css",
  "inapp.js", "fbauth.js", "session.js", "modal-history.js", "nav.js",
  "hub-core.js", "classes.js", "auth.js", "members.js", "modules.js", "grid.js",
  "scores-data.js", "masters-data.js", "masters-admin.js", "scores.js", "autocomplete.js", "weekly.js",
  "events.js", "students.js", "teachers.js", "notice.js", "notify.js", "feedback.js", "manual.js", "hub.js",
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
