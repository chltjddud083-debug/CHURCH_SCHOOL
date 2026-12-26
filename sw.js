/* 첫 화면만 네트워크 우선(새 버전 즉시 반영), ?v= 붙은 JS/CSS·아이콘·폰트는 저장본 즉시 사용. Firebase 요청은 건드리지 않음
   설치할 때 아래 파일 목록을 미리 받아 두어, 한 번도 안 연 화면(교사 매뉴얼 등)도 오프라인에서 열리게 한다. */
var CACHE = "church-app-v4";
var VERSION = "1226-8";
var ASSETS = [
  "index.html", "manifest.webmanifest", "app.css", "hub.css",
  "inapp.js", "fbauth.js", "session.js", "modal-history.js", "dialog.js", "nav.js",
  "hub-core.js", "classes.js", "auth.js", "members.js", "modules.js", "grid.js",
  "scores-data.js", "masters-data.js", "masters-admin.js", "scores.js", "autocomplete.js", "weekly.js",
  "events.js", "students.js", "fellowship-poster.js", "teachers.js", "notice.js", "notify.js", "push.js", "feedback.js", "manual.js", "hub.js",
  "accounting.js", "page-fit.js", "accounting-extras.js", "portal-bar.js", "scrolltop.js",
  "icon-192.png", "badge.svg",
  "assets/fonts/NanumSquareRound.woff", "assets/fonts/NanumSquareRoundB.woff", "assets/fonts/NanumSquareRoundEB.woff"
];
self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (ch) {
    return Promise.all(ASSETS.map(function (f) {
      var url = f + (/\.(css|js)$/.test(f) ? "?v=" + VERSION : "");
      return ch.match(url).then(function (hit) {
        if (hit) return null; /* 이미 받아 둔 파일은 다시 받지 않는다 */
        /* ?v= JS/CSS 는 HTTP 캐시(max-age=600)를 건너뛰고 최신본을 받는다 */
        var req = /\.(css|js)$/.test(f) ? new Request(url, { cache: "no-store" }) : new Request(url);
        return fetch(req).then(function (res) {
          if (res && res.ok) return ch.put(url, res);
        });
      }).catch(function () {});
    }));
  }).catch(function () {}));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (ch) {
    return ch.keys().then(function (reqs) {
      /* 옛 버전(?v=) 파일이 쌓이지 않게 지운다 */
      return Promise.all(reqs.map(function (r) {
        var u = new URL(r.url), v = u.searchParams.get("v");
        return (v && v !== VERSION) ? ch.delete(r) : null;
      }));
    });
  }).catch(function () {}).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  var url = new URL(r.url);
  var isPage = r.mode === "navigate" || /\/(index\.html)?$/.test(url.pathname);
  if (isPage) {
    /* 첫 화면(index)은 네트워크 우선이라 새 버전이 바로 닿고, 오프라인이면 저장본.
       no-store 로 브라우저 HTTP 캐시(10분)를 건너뛰고 서버 최신 index.html 을 받는다 */
    e.respondWith(fetch(r, { cache: "no-store" }).then(function (res) {
      var c = res.clone(); caches.open(CACHE).then(function (ch) { ch.put("index.html", c); }).catch(function () {});
      return res;
    }).catch(function () { return caches.match("index.html"); }));
    return;
  }
  /* ?v= 버전이 붙은 JS/CSS와 아이콘·폰트는 내용이 바뀌면 주소가 바뀌므로
     저장본을 즉시 쓰고 네트워크를 기다리지 않는다 (버퍼링 제거의 핵심) */
  e.respondWith(caches.open(CACHE).then(function (ch) {
    return ch.match(r).then(function (hit) {
      if (hit) {
        if (!url.searchParams.get("v")) {
          /* 버전 없는 파일(아이콘 등)은 뒤에서 조용히 최신으로 바꿔 둔다 */
          e.waitUntil(fetch(r).then(function (res) { if (res && res.ok) return ch.put(r, res); }).catch(function () {}));
        }
        return hit;
      }
      return fetch(r).then(function (res) {
        if (res && res.ok) { var c = res.clone(); ch.put(r, c).catch(function () {}); }
        return res;
      });
    });
  }));
});

self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) {}
  var data = d.data || d.notification || d || {};
  var kind = data.kind || "";
  var title = data.title || "교회학교 알림";
  /* 공지 알림은 상태바에 앱 이름과 공지 제목이 먼저 보이게 한다(옛 발송분도 포함).
     본문은 공지 내용 그대로, 담당자 알림 제목은 건드리지 않는다. */
  if (kind === "notice") {
    var nt = String(title).replace(/^📢\s*/, "").trim();
    if (!nt || nt === "교회학교 알림") nt = "공지사항";
    title = (nt === "광양교회 교회학교" || nt.indexOf("광양교회 교회학교 ·") === 0)
      ? nt : "광양교회 교회학교 · " + nt;
  }
  var body = data.body || "";
  var url = data.url || "./index.html";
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
