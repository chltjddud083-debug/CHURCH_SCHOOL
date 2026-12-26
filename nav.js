/* 뒤로가기 처리: 화면 단계 이동 + 첫 화면에서 두 번 눌러 종료
   1225-210: 세부 화면 안 서브탭 역순 + 메인 탭(portal) 뒤로가기 → 부서 선택(home)
   1225-211: 회계도 다른 세부 탭과 같은 역순 히스토리 — 진입 #acct 한 칸, 내부 전환(탭·월·아코디언·세부 지출) 역순 복원,
             회계 첫 화면에서 뒤로가기 1회 = portal(중고등부는 home). home 에서 1회차 종료 안내 토스트 → 2회차 종료는 그대로
   1225-218: 초기 화면(home 부서 선택·portal 메인)에서는 뒤로가기 1회차에 나가지 않고 종료 안내만 띄우며,
             3초 안에 2회차면 나간다. 처음 열었을 때도 받을 수 있게 초기 화면 위에 guard 칸을 두고,
             첫 사용자 제스처 뒤에는 건너뛰지 않는 guard 칸을 한 번 더 쌓는다.
             「← 부서」·홈 버튼으로 portal 에서 home 으로 가는 길은 기존대로 한 번에 간다.
   1225-224: 메인 탭(portal)에서 뒤로가기하면 종료 안내 없이 첫 화면(home 부서 선택)으로 가고,
             home 에서 뒤로가기 두 번(1회차 안내, 3초 안 2회차) 해야 나간다.
   1225-226: 첫 화면에서 세 번 눌러야 꺼지던 문제 — guard 칸이 base 위에 두 개 겹쳐 쌓여
             2회차 뒤로가기가 프로그램 이동으로 base 칸까지만 가고, 실제 종료는 3회차 물리
             뒤로가기에서 일어났다. guard 는 base 위 정확히 한 칸만 둔다(로드 guard 제거,
             첫 터치 때 제스처 guard 한 칸). 1회차는 base 에 닿아 안내만, 2회차 물리 뒤로가기로 종료.
   1225-225: 켜자마자 뒤로가기하면 바로 꺼지던 문제 — 로드 직후 guard 칸은 Android Chrome 이
             제스처 없는 칸으로 보고 건너뛸 수 있어, 첫 터치 시작(pointerdown·touchstart) 시점에
             그 자리에서 바로 제스처 guard 칸을 쌓는다. 화면을 한 번이라도 만진 뒤에는
             뒤로가기 1회차에 안내만 뜨고 머문다. 아무것도 만지지 않은 채 뒤로가기를 누르면
             브라우저 정책상 막을 수 없다(제스처 없는 칸은 건너뛰고, beforeunload 확인창도
             사용자 활성화가 있어야 뜬다).
   - Android Chrome 은 사용자 제스처(클릭·터치) 없이 로드/ popstate 안에서 쌓은 pushState 칸을
     '건너뛸 수 있는 칸'으로 표시하고, 뒤로가기 때 한 번에 건너뛰어 앱 밖으로 내보낸다.
   - 그래서 로드 시 히스토리를 다시 깔지 않는다. 탭 이동·서브탭 전환은 실제 클릭(제스처) 안에서만
     실제 주소 해시(#home, #portal, #student?church_div=elem&church_stu_tab=att …)와 state.sub 로 pushState 한다.
   - 히스토리 구조: [base(home)] → [portal(depth 0)] → [세부 탭(depth 1)] → [서브탭·부서 전환(depth 2, 3 …)]
     · 세부 화면(주일·학생·교사·행사·매뉴얼·회원) 뒤로가기 = 그 안에서 누른 서브탭·부서 전환의 역순.
       맨 처음 서브탭에서 한 번 더 누르면 portal(유초등부 메뉴).
     · portal(메인 탭)에서 뒤로가기 = 종료 안내 없이 home(부서 선택)으로 간다.
     · home(부서 선택)에서 뒤로가기 1회차 = 종료 안내 토스트, 3초 안 2회차 = 종료. */
(function () {
  var hubMode = !!window.__gateMode;
  var TAB_KEY = 'church_hub_tab';
  function tabNow() { return sessionStorage.getItem(TAB_KEY) || 'home'; }
  var st = history.state;

  var HUB_TABS = { home: 1, portal: 1, 'youth-portal': 1, 'youth-student': 1, sunday: 1, event: 1, student: 1, teacher: 1, manual: 1, members: 1 };
  /* 1226-10: 메인 메뉴 역할의 탭(유초등부 portal · 중고등부 youth-portal) */
  function isPortalTab(t) { return t === 'portal' || t === 'youth-portal'; }
  /* 탭마다 '화면 안 서브 상태'(부서·서브탭)로 되돌릴 sessionStorage 키 */
  var HUB_SUB_KEYS = {
    sunday: ['church_div'],
    event: ['church_div'],
    student: ['church_div', 'church_stu_tab'],
    'youth-student': ['church_stu_tab_youth'],
    teacher: ['church_tchr_tab_v2', 'church_tchr_fell_div'],
    manual: ['church_manual_div', 'church_manual_cat'],
    members: ['church_admin_tab']
  };

  /* 주소 해시: #탭 또는 #탭?키=값&키=값 (서브 상태까지 주소에 남겨 브라우저가 각각 다른 방문으로 인식하게) */
  function hashTab() {
    var h = String(location.hash || '').replace(/^#/, '');
    var qi = h.indexOf('?');
    if (qi >= 0) h = h.slice(0, qi);
    return HUB_TABS[h] ? h : '';
  }
  function hashSub(tab) {
    var h = String(location.hash || '').replace(/^#/, '');
    var qi = h.indexOf('?');
    if (qi < 0) return null;
    var ks = HUB_SUB_KEYS[tab];
    if (!ks) return null;
    var out = {}, any = false, q = h.slice(qi + 1).split('&');
    for (var i = 0; i < q.length; i++) {
      if (!q[i]) continue;
      var p = q[i].split('='), k = '', v = '';
      try { k = decodeURIComponent(p[0] || ''); v = decodeURIComponent(p[1] || ''); } catch (e) { continue; }
      if (ks.indexOf(k) >= 0) { out[k] = v; any = true; }
    }
    return any ? out : null;
  }
  /* 지금 sessionStorage 에 담긴 이 탭의 서브 상태 */
  function subNow(tab) {
    var ks = HUB_SUB_KEYS[tab];
    if (!ks) return null;
    var out = {}, any = false;
    for (var i = 0; i < ks.length; i++) {
      var v = null;
      try { v = sessionStorage.getItem(ks[i]); } catch (e) {}
      if (v != null && v !== '') { out[ks[i]] = v; any = true; }
    }
    return any ? out : null;
  }
  function subQuery(sub) {
    if (!sub) return '';
    var ks = Object.keys(sub).sort();
    if (!ks.length) return '';
    var parts = [];
    for (var i = 0; i < ks.length; i++) parts.push(encodeURIComponent(ks[i]) + '=' + encodeURIComponent(sub[ks[i]]));
    return '?' + parts.join('&');
  }
  function hashUrl(tab, sub) { return location.pathname + '#' + tab + subQuery(sub); }
  function safeReplace(state, url) { try { history.replaceState(state, '', url); } catch (e) {} }
  function applySub(tab, sub) {
    var ks = HUB_SUB_KEYS[tab];
    if (!ks || !sub || typeof sub !== 'object') return;
    for (var i = 0; i < ks.length; i++) {
      var k = ks[i];
      if (!Object.prototype.hasOwnProperty.call(sub, k)) continue;
      try {
        if (sub[k] == null || sub[k] === '') sessionStorage.removeItem(k);
        else sessionStorage.setItem(k, String(sub[k]));
      } catch (e) {}
    }
  }
  function sameSub(a, b) { return JSON.stringify(a || null) === JSON.stringify(b || null); }
  function subFor(tab, subIn) { return (isPortalTab(tab) || tab === 'home') ? null : (subIn || subNow(tab) || null); }
  function depthOf(s, tab) {
    if (s && s.ch === 1 && typeof s.depth === 'number') return s.depth;
    return (isPortalTab(tab) || tab === 'home') ? 0 : 1;
  }
  /* 서브 상태를 되돌리며 hubView 를 그릴 때는 모듈 화면이 church_div 를 가입 부서로 덮어쓰지 않게 표시 */
  function hubViewRestoringSub() {
    window.__chRestoreSub = true;
    try { if (window.CH) window.CH.hubView(); } finally { window.__chRestoreSub = false; }
  }

  /* 실제 방문 순서 스택(유초등부 메뉴 탭) — 검증·디버그와 방문 기록 유지용.
     새로고침·회계 왕복 때 이 스택으로 히스토리를 다시 깔지는 않는다(브라우저 히스토리 칸이 그대로 남는다).
     연속 중복은 쌓지 않고, 최대 VISIT_MAX 개까지만 보관한다. */
  var VISIT_KEY = 'ch_visit_stack';
  var VISIT_MAX = 40;
  function readVisits() {
    try {
      var a = JSON.parse(sessionStorage.getItem(VISIT_KEY) || '[]');
      if (!Array.isArray(a)) return [];
      return a.filter(function (x) { return typeof x === 'string' && x && x !== 'acct'; });
    } catch (e) { return []; }
  }
  function ensureHomeFirst(a) {
    var i = a.indexOf('home');
    if (i < 0) a.unshift('home');
    else if (i > 0) a = a.slice(i);
    return a;
  }
  function writeVisits(a) {
    a = ensureHomeFirst(a.slice());
    if (a.length > VISIT_MAX) {
      var keep = [a[0]];
      var rest = a.slice(a.length - (VISIT_MAX - 1));
      for (var i = 0; i < rest.length; i++) if (keep[keep.length - 1] !== rest[i]) keep.push(rest[i]);
      a = keep;
    }
    try {
      if (a.length) sessionStorage.setItem(VISIT_KEY, JSON.stringify(a));
      else sessionStorage.removeItem(VISIT_KEY);
    } catch (e) {}
  }
  function defaultVisits(cur) {
    var a = ['home'];
    if (cur && cur !== 'home' && cur !== 'acct') {
      if (cur === 'youth-portal' || cur === 'youth-student') {
        a.push('youth-portal');
        if (cur !== 'youth-portal') a.push(cur);
      } else {
        a.push('portal');
        if (cur !== 'portal') a.push(cur);
      }
    }
    return a;
  }
  /* 저장된 방문 순서를 현재 탭까지만 남기고(뒤로가기 위치와 맞춤), 없으면 기본 순서로 */
  function visitsInit(cur) {
    var a = readVisits();
    var i = a.lastIndexOf(cur);
    if (i >= 0) a = a.slice(0, i + 1);
    else a = defaultVisits(cur);
    writeVisits(a);
    return readVisits();
  }
  function visitPush(tab) {
    if (!tab || tab === 'acct') return;
    var a = readVisits();
    if (a.length && a[a.length - 1] === tab) return;
    a.push(tab);
    writeVisits(a);
  }
  function visitReplace(tab) {
    if (!tab) return;
    if (tab === 'home') { writeVisits(['home']); return; }
    if (tab === 'acct') return;
    var a = readVisits();
    if (a.length >= 2 && a[a.length - 2] === tab) a.pop();
    else if (a.length) a[a.length - 1] = tab;
    else a = ['home', tab];
    writeVisits(a);
  }
  function visitBackTo(tab) {
    if (!tab) return;
    if (tab === 'home') { writeVisits(['home']); return; }
    var a = readVisits();
    var i = -1;
    for (var k = a.length - 2; k >= 0; k--) { if (a[k] === tab) { i = k; break; } }
    if (i >= 0) a = a.slice(0, i + 1);
    else { if (!a.length) a = ['home']; if (a[a.length - 1] !== tab) a.push(tab); }
    writeVisits(a);
  }

  var EXIT_TIP_MS = 3000;
  var exitTip = null, exitTipTimer = null, exitArmTimer = null;
  var exitArmUntil = 0, exitForwarding = false, exitContinuing = false, intentionalHome = false, homeForwarding = false;

  function clearExitTip() {
    if (exitTipTimer) { clearTimeout(exitTipTimer); exitTipTimer = null; }
    if (exitTip && exitTip.parentNode) exitTip.parentNode.removeChild(exitTip);
    exitTip = null;
  }
  function cancelExitArm() {
    if (exitArmTimer) { clearTimeout(exitArmTimer); exitArmTimer = null; }
    exitArmUntil = 0;
  }
  function showExitTip(text) {
    if (exitTip) return;
    var tip = document.createElement('div');
    tip.id = 'chExitTip';
    tip.setAttribute('role', 'status');
    tip.textContent = text || '뒤로가기를 한 번 더 누르면 종료됩니다';
    /* 우측 아래 빠른 이동 버튼(맨위·맨아래·홈, 3×42px+간격 2×6px+아래 14px)과 겹치지 않게 그 위로 올린다 */
    var fab = document.getElementById('chFabStack');
    var fabOn = !!(fab && !fab.classList.contains('ch-fab-hide'));
    tip.style.cssText = 'position:fixed;left:50%;bottom:' + (fabOn ? 'calc(166px + env(safe-area-inset-bottom, 0px))' : '36px') + ';transform:translateX(-50%);z-index:99999;background:rgba(15,23,42,.88);color:#fff;padding:12px 18px;border-radius:999px;font-size:14px;font-weight:600;white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none';
    document.body.appendChild(tip);
    exitTip = tip;
  }
  /* 초기 화면 뒤로가기 1회차: 종료 안내를 띄우고 3초 동안 2회차를 기다린다.
     시간이 지나면 무장만 풀려 다음 뒤로가기가 다시 1회차가 된다. */
  function armExitTip() {
    cancelExitArm();
    clearExitTip();
    showExitTip();
    exitArmUntil = Date.now() + EXIT_TIP_MS;
    exitTipTimer = setTimeout(function () {
      exitTipTimer = null;
      clearExitTip();
    }, EXIT_TIP_MS);
  }
  /* 2회차 뒤로가기: 지금 도착한 칸 아래로 계속 되돌아가 앱 밖으로 나간다.
     guard 칸이 한두 개 겹쳐 있어도 popstate 마다 한 칸씩 이어서 나가므로,
     사용자는 뒤로가기를 두 번만 누르면 된다. */
  function continueExit() {
    exitContinuing = true;
    cancelExitArm();
    clearExitTip();
    try { history.back(); } catch (e) { exitContinuing = false; }
  }
  /* 1회차 뒤로가기로 guard/base 칸에 도착했을 때, 보던 초기 화면 칸으로 되돌아가 머문다. */
  function forwardToInitial() {
    exitForwarding = true;
    setTimeout(function () { exitForwarding = false; }, 600);
    try { history.forward(); } catch (e) { exitForwarding = false; }
  }
  /* 지금 칸을 home guard 칸으로 바꾸고 부서 선택 화면을 그린다.
     portal 에서 뒤로가기로 home 에 도착한 길이라 종료 안내는 띄우지 않는다 —
     home 에서 뒤로가기를 두 번 눌러야 나가므로, 도착 자체를 1회차로 세지 않는다. */
  function showHomeGuard() {
    cancelExitArm(); clearExitTip();
    curDepth = 0;
    safeReplace({ ch: 1, tab: 'home', depth: 0, scroll: { y: 0, ly: 0 }, initialGuard: 1, gestureGuard: 1 }, hashUrl('home'));
    sessionStorage.setItem(TAB_KEY, 'home');
    writeVisits(['home']);
    var g = document.getElementById('authGate');
    if (g) g.style.display = 'none';
    if (window.CH) window.CH.hubView();
  }
  /* base 칸까지 되돌아온 뒤로가기(portal·세부에서 home 으로): 방금 지나온 칸으로 되돌아가
     그 칸을 home guard 로 바꾼다. base 위에 guard 가 있어야 home 뒤로가기 1회차를 받을 수 있다. */
  function forwardToHomeGuard() {
    homeForwarding = true;
    setTimeout(function () { homeForwarding = false; }, 600);
    try { history.forward(); } catch (e) { homeForwarding = false; }
  }
  /* 첫 화면(base)에서 뒤로가기 1회: 팝업 없이 토스트만 띄운다.
     이때 바로 pushState 하지 않는다 — 3초 안에 뒤로가기를 한 번 더 누르면
     첫 히스토리 엔트리에서 OS/브라우저가 앱을 실제로 종료한다.
     3초 동안 앱에 머물러 있으면(화면이 보이고, 아직 base 상태일 때만) guard 칸을 다시 쌓아 안전장치를 복구한다. */
  function onBaseBack() {
    armExitTip();
    /* guard 칸을 타이머로 다시 쌓지 않는다 — base 위에 guard 가 두 개 겹치면
       2회차 뒤로가기가 base 칸까지만 가고 종료는 3회차에서 일어난다(1225-226).
       안내가 지난 뒤 화면을 만지면 armGestureGuard 가 제스처 guard 한 칸을 다시 쌓는다. */
  }

  /* 탭을 떠날 때 그 탭의 스크롤 자리를 지금 히스토리 칸에 적어 둔다.
     뒤로가기로 돌아오면 맨 위가 아니라 보던 자리에서 이어 본다. */
  function scrollNow() {
    var l = document.getElementById('deptLauncher');
    return { y: window.pageYOffset || 0, ly: l ? (l.scrollTop || 0) : 0 };
  }
  function saveScroll() {
    try {
      var s = history.state;
      if (s && s.ch === 1) {
        var t = s.tab || tabNow();
        var ns = { ch: 1, tab: t, depth: (typeof s.depth === 'number') ? s.depth : 0, scroll: scrollNow() };
        if (s.sub) ns.sub = s.sub;
        if (s.initialGuard) ns.initialGuard = 1;
        if (s.gestureGuard) ns.gestureGuard = 1;
        history.replaceState(ns, '', hashUrl(t, ns.sub));
      }
    } catch (e) {}
  }

  var curDepth = 0;

  /* 세부 화면에서 메인 탭(portal)으로: 그 화면에 쌓인 서브탭 칸(depth)만큼 실제로 되돌아간다.
     popstate 가 portal 칸에 도착해 portal 화면을 그린다 — 아래의 base(home) 칸은 그대로 남는다. */
  function toPortal() {
    cancelExitArm(); clearExitTip();
    var parent = (tabNow() === 'youth-student' || tabNow() === 'youth-portal') ? 'youth-portal' : 'portal';
    var cs = history.state || {};
    var d = (cs.ch === 1 && typeof cs.depth === 'number') ? cs.depth : 0;
    if (d > 0) { try { history.go(-d); return; } catch (e) {} }
    /* 이미 portal 칸이거나 되돌아갈 칸이 없으면 그 자리에서 portal 화면으로 */
    curDepth = 0;
    sessionStorage.setItem(TAB_KEY, parent);
    if (cs.ch === 'base') safeReplace({ ch: 'base' }, hashUrl(parent));
    else safeReplace({ ch: 1, tab: parent, depth: 0, scroll: { y: 0, ly: 0 } }, hashUrl(parent));
    if (hubMode) visitPush(parent);
    if (window.CH) window.CH.hubView();
  }
  /* 메인 탭(portal)에서 부서 선택(home)으로: 아래 칸으로 실제로 되돌아간다(popstate → home).
     도착 자체는 종료 뒤로가기 1회차로 세지 않는다 — home 에서 두 번 눌러야 나간다. */
  function homeFromPortal() {
    cancelExitArm(); clearExitTip();
    var cs = history.state || {};
    if (cs.ch === 'base') {
      /* 해시만 #portal 이고 base 칸인 경우(딥링크·새로 열기) — 클릭 제스처 안이라 guard 칸을 쌓을 수 있다 */
      curDepth = 0;
      safeReplace({ ch: 'base' }, hashUrl('home'));
      try { history.pushState({ ch: 1, tab: 'home', depth: 0, scroll: { y: 0, ly: 0 }, initialGuard: 1, gestureGuard: 1 }, '', hashUrl('home')); } catch (e) {}
      sessionStorage.setItem(TAB_KEY, 'home');
      writeVisits(['home']);
      if (window.CH) window.CH.hubView();
      return;
    }
    /* 버튼으로 가는 길은 뒤로가기 1회차로 세지 않는다 — popstate 에서 home 으로 바로 맞춘다 */
    intentionalHome = true;
    setTimeout(function () { intentionalHome = false; }, 1000);
    try { history.back(); } catch (e) { intentionalHome = false; }
  }

  window.NAV = {
    /* 탭 이동 — 반드시 사용자 클릭(제스처) 안에서 불린다. 실제 해시(#탭[?서브])로 기록해야
       Android Chrome 이 이 칸을 건너뛰지 않고 뒤로가기가 역순으로 한 칸씩 돌아간다.
       portal 은 항상 depth 0(base 바로 위 한 칸), 세부 탭은 그 위에 쌓인다. */
    push: function (tab, subIn) {
      if (!HUB_TABS[tab]) return;
      cancelExitArm(); clearExitTip(); saveScroll();
      var cs = history.state || {};
      var sub = subFor(tab, subIn);
      if (cs.ch === 1 && cs.tab === tab && sameSub(cs.sub, sub)) { if (hubMode) visitPush(tab); return; }
      var depth = isPortalTab(tab) ? 0 : Math.max(1, ((cs.ch === 1 && typeof cs.depth === 'number') ? cs.depth : 0) + 1);
      var ns = { ch: 1, tab: tab, depth: depth, scroll: { y: 0, ly: 0 } };
      if (sub) ns.sub = sub;
      curDepth = depth;
      try { sessionStorage.setItem(TAB_KEY, tab); } catch (e) {}
      try { history.pushState(ns, '', hashUrl(tab, sub)); } catch (e) {}
      if (hubMode) visitPush(tab);
    },
    /* 세부 화면 안 서브탭·부서 전환(실제 클릭 제스처 안) — 지금 sessionStorage 의 서브 상태를 한 칸 쌓는다.
       같은 탭 + 같은 서브 상태면 중복으로 쌓지 않는다. */
    pushSub: function (tab) {
      if (!HUB_TABS[tab] || isPortalTab(tab) || tab === 'home') return;
      cancelExitArm(); clearExitTip();
      var cs = history.state || {};
      if (!(cs.ch === 1 && cs.tab === tab)) return;   /* 지금 화면이 이 탭의 히스토리 칸일 때만 */
      var sub = subNow(tab);
      if (sameSub(cs.sub, sub)) return;
      saveScroll();
      var cs2 = history.state || cs;
      var depth = (typeof cs2.depth === 'number' ? cs2.depth : 0) + 1;
      var ns = { ch: 1, tab: tab, depth: depth, scroll: { y: 0, ly: 0 } };
      if (sub) ns.sub = sub;
      curDepth = depth;
      try { history.pushState(ns, '', hashUrl(tab, sub)); } catch (e) {}
    },
    /* 서브 상태 보정: 화면을 그린 뒤 실제 sessionStorage 서브 상태와 현재 칸 state.sub 가 다르면 맞춘다
       (예: 부서 기본값이 화면을 그릴 때 정해지는 경우) — pushState 는 하지 않는다 */
    syncSub: function (tab) {
      try {
        var s = history.state;
        if (!s || s.ch !== 1 || s.tab !== tab || isPortalTab(tab) || tab === 'home') return;
        var sub = subNow(tab);
        if (sameSub(s.sub, sub)) return;
        var ns = { ch: 1, tab: tab, depth: (typeof s.depth === 'number') ? s.depth : 0, scroll: s.scroll || { y: 0, ly: 0 } };
        if (sub) ns.sub = sub;
        history.replaceState(ns, '', hashUrl(tab, sub));
      } catch (e) {}
    },
    replace: function (tab, subIn) {
      if (!HUB_TABS[tab]) return;
      cancelExitArm(); clearExitTip();
      var cs = history.state || {};
      var sub = subFor(tab, subIn);
      var baseD = (cs.ch === 1 && typeof cs.depth === 'number') ? cs.depth : curDepth;
      var depth = isPortalTab(tab) ? 0 : Math.max(1, baseD + 1);
      var ns = { ch: 1, tab: tab, depth: depth, scroll: scrollNow() };
      if (sub) ns.sub = sub;
      curDepth = depth;
      try { sessionStorage.setItem(TAB_KEY, tab); } catch (e) {}
      try { history.replaceState(ns, '', hashUrl(tab, sub)); } catch (e) {}
      if (hubMode) visitReplace(tab);
    },
    /* 방문 스택(읽기 전용) — 검증·디버그용 */
    visits: function () { return readVisits(); },
    toPortal: toPortal,
    homeFromPortal: homeFromPortal,
    /* 우측 아래 동그라미 홈 버튼: 허브에서는 유초등부 메뉴(portal)로, 부서 선택에서는 그대로,
       회계에서는 메뉴 버튼과 같은 길(미저장 확인 후 쌓인 깊이만큼 되돌아가 한 번에)로 나간다 */
    goHome: function () {
      if (!hubMode) {
        var leave = function () {
          if (window.__acctLeave) window.__acctLeave();
          else history.back();
        };
        if (window.__acctConfirmLeave) { window.__acctConfirmLeave().then(function (ok) { if (ok) leave(); }); }
        else leave();
        return;
      }
      var cur = tabNow();
      if (cur === 'home') return;
      if (isPortalTab(cur)) { homeFromPortal(); return; }
      toPortal();
    }
  };

  if (hubMode) {
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    /* 시작 칸 정리 — 위에 칸을 얹지 않고 지금 칸의 상태·해시만 맞춘다.
       (새로고침이면 state 가 그대로 남아 있고, 처음 열었거나 회계에서 돌아온 것이면 state 가 없다) */
    var startTab = hashTab() || (st && st.ch === 1 && st.tab) || tabNow();
    if (!HUB_TABS[startTab]) startTab = 'home';
    sessionStorage.setItem(TAB_KEY, startTab);
    var savedSub = (st && st.sub && typeof st.sub === 'object') ? st.sub : hashSub(startTab);
    if (savedSub) applySub(startTab, savedSub);
    var fromAcctHome = !!(st && st.ch === 'base' && st.fromAcct && startTab === 'home');
    if (st && (st.ch === 1 || st.mh)) {
      curDepth = depthOf(st, startTab);
      var keep = { ch: 1, tab: startTab, depth: curDepth, scroll: st.scroll || { y: 0, ly: 0 } };
      if (st.initialGuard) keep.initialGuard = 1;
      if (st.gestureGuard) keep.gestureGuard = 1;
      if (!isPortalTab(startTab) && startTab !== 'home') {
        var ksub = subNow(startTab);
        if (ksub) keep.sub = ksub;
      }
      safeReplace(keep, hashUrl(startTab, keep.sub));
    } else {
      curDepth = 0;
      safeReplace({ ch: 'base' }, hashUrl(startTab));
    }
    visitsInit(startTab);

    /* 처음 연 화면이 초기 화면(home·portal)이면 그 위에 guard 칸을 한 개 둔다.
       이 칸이 없으면 뒤로가기 1회에 popstate 없이 바로 나가 버린다.
       로드 직후 쌓은 칸은 Android Chrome 이 건너뛸 수 있어, 첫 사용자 제스처가 끝난 뒤
       아직 같은 초기 화면 guard 칸 위에 있을 때 제스처 guard 칸을 한 개 더 쌓는다.
       제스처가 부서·메뉴 이동 클릭이면 이동이 끝난 뒤 상태가 달라져 있어 쌓지 않는다. */
    /* 1225-225: 첫 터치가 시작되는 순간(pointerdown·touchstart) 그 자리에서 바로 guard 칸을 쌓는다.
       기존에는 pointerup 뒤 setTimeout 으로 쌓아서, 화면을 살짝 만졌다 떼기 전에 뒤로가기를 누르거나
       터치가 스크롤로 이어지면 제스처 guard 가 늦게/안 쌓일 수 있었다.
       부서·메뉴 이동 클릭이어도 guard 칸(home) 위에 portal 칸이 쌓일 뿐이라 뒤로가기 동선은 같다. */
    function armGestureGuard() {
      var t = tabNow();
      if (t !== 'home' && t !== 'portal') return;
      var cs = history.state || {};
      /* guard 는 base 위 정확히 한 칸만 둔다(1225-226). 지금 칸이 base 일 때만
         제스처 guard 한 칸을 쌓는다. 이미 guard·portal·home 칸 위에 있으면 그 칸이
         1회차 뒤로가기를 받아 base 에 닿으므로 더 쌓지 않는다 — 두 개 겹치면
         2회차는 base 칸까지만 가고 종료는 3회차 물리 뒤로가기에서 일어난다. */
      if (cs.ch !== 'base') return;
      cancelExitArm(); clearExitTip();
      try { history.pushState({ ch: 1, tab: t, depth: 0, scroll: scrollNow(), initialGuard: 1, gestureGuard: 1 }, '', hashUrl(t)); } catch (e) {}
    }
    var initialGuardPending = false;
    function scheduleInitialGuard() {
      if (initialGuardPending) return;
      initialGuardPending = true;
      setTimeout(function () {
        initialGuardPending = false;
        armGestureGuard();
      }, 0);
    }
    ['pointerdown', 'touchstart'].forEach(function (ev) {
      window.addEventListener(ev, armGestureGuard, { passive: true, capture: false });
    });
    ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, scheduleInitialGuard, false);
    });

    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state;
      var cur = tabNow();   /* 뒤로가기를 누른 순간 보던 화면 */
      var g = document.getElementById('authGate');
      /* 2회차 뒤로가기로 나가는 중이면 guard/base 칸을 지나 앱 밖까지 한 칸씩 이어서 되돌아간다 */
      if (exitContinuing) {
        try { history.back(); } catch (err) { exitContinuing = false; }
        return;
      }
      /* 1회차 뒤로가기 뒤 보던 초기 화면 칸으로 되돌아온 도착 — 화면은 그대로 두고 무장만 유지한다 */
      if (exitForwarding) {
        exitForwarding = false;
        curDepth = 0;
        return;
      }
      /* base 에서 방금 지나온 칸으로 되돌아온 도착 — 그 칸을 home guard 로 바꿔 부서 선택을 그린다 */
      if (homeForwarding) {
        homeForwarding = false;
        showHomeGuard();
        return;
      }
      /* 「← 부서」·홈 버튼으로 portal 에서 home 으로 가는 길은 기존대로 한 번에 간다.
         도착은 종료 1회차로 세지 않는다 — home 에서 뒤로가기 두 번 눌러야 나간다. */
      if (intentionalHome) {
        intentionalHome = false;
        if (s && s.ch === 'base') { forwardToHomeGuard(); return; }
        showHomeGuard();
        return;
      }
      var exitArmed = Date.now() <= exitArmUntil;
      /* 1225-224: 메인 탭(portal)에서 뒤로가기하면 종료 안내 없이 첫 화면(home 부서 선택)으로 간다.
         세부 탭 칸으로의 이동(앞으로 가기 등)은 아래 역순 복원이 그대로 맡는다. */
      if (isPortalTab(cur) && !(s && s.ch === 1 && s.tab && s.tab !== 'home' && !isPortalTab(s.tab))) {
        if (s && s.ch === 'base') { forwardToHomeGuard(); return; }
        showHomeGuard();
        return;
      }
      /* 부서 선택(home)에서 guard 칸에 닿은 뒤로가기 1회차는 종료 안내만 띄우고 머물며,
         3초 안에 2회차면 나간다. guard 칸이 portal 로 남은 경우(portal 직접 진입)도 같다. */
      if (cur === 'home' && s && s.initialGuard) {
        if (exitArmed) { continueExit(); return; }
        armExitTip();
        forwardToInitial();
        return;
      }
      /* 맨 아래 base 칸에 닿으면:
         · home 에서 온 뒤로가기면 1회차로 종료 안내를 띄우고 머문다(안내가 떠 있는 2회차면 나간다).
         · portal·세부에서 온 뒤로가기면 home 도착일 뿐이라 안내 없이 guard 칸을 만들어 부서 선택을 그린다. */
      if (s && s.ch === 'base') {
        if (cur === 'home') {
          if (exitArmed) { continueExit(); return; }
          curDepth = 0;
          if (hashTab() && hashTab() !== 'home') safeReplace({ ch: 'base' }, hashUrl('home'));
          sessionStorage.setItem(TAB_KEY, 'home');
          writeVisits(['home']);
          if (g) g.style.display = 'none';
          if (window.CH) window.CH.hubView();
          onBaseBack();
          return;
        }
        forwardToHomeGuard();
        return;
      }
      /* state 가 없더라도 주소 해시(#학생?서브 …)를 읽어 그 탭·서브 상태로 정확히 간다 */
      var tab = (s && s.ch === 1 && s.tab) || hashTab() || 'home';
      if (!HUB_TABS[tab]) tab = 'home';
      cancelExitArm(); clearExitTip();
      if (g) g.style.display = 'none';
      sessionStorage.setItem(TAB_KEY, tab);
      curDepth = depthOf(s, tab);
      var sub = (s && s.sub && typeof s.sub === 'object') ? s.sub : hashSub(tab);
      visitBackTo(tab);
      /* 뒤로가기로 돌아온 탭은 보던 스크롤 자리에서 이어 본다 (hub.js 가 소비) */
      window.__chBackScroll = (s && s.scroll) || { y: 0, ly: 0 };
      if (sub) { applySub(tab, sub); hubViewRestoringSub(); }
      else if (window.CH) window.CH.hubView();
    });

    if (fromAcctHome) onBaseBack();
  } else {
    /* 회계 화면: 다른 세부 탭과 100% 같은 역순 히스토리 규칙 (1225-211)
       · 히스토리 구조: [base(home)] → [portal(depth 0)] → [회계 첫 화면 depth 1 (#acct)] → [회계 내부 전환 depth 2, 3 … (#acct?view=…&ym=…&cat=…&open=…)]
       · 회계 내부 전환(탭·월·아코디언·세부 지출·목록 복귀)은 accounting.js 가 클릭(제스처) 안에서 history.pushState 로 한 칸씩 쌓는다.
       · 뒤로가기: 쌓인 칸을 정확히 역순으로 복원(popstate → __acctApplyHistState).
       · 회계 맨 처음 칸에서 한 번 더 뒤로가기 → 아래 허브 칸(유초등부 portal · 중고등부 base/home)으로 곧바로 나간다.
         2회 뒤로가기 안내 토스트는 없다 — 앱 종료 2회 규칙은 도착한 home(부서 선택)에서 그대로 유지된다.
       · 상단 「← 메뉴」·우하단 홈 버튼은 쌓인 깊이만큼 실제로 되돌아가 history.go(-depth) 로 한 번에 나간다.
       · 팝업(MH)이 떠 있으면 modal-history.js 가 먼저 가로채 팝업만 닫는다.
       · 미저장 변경이 있으면 __acctConfirmLeave 앱 팝업으로 확인하고, 취소하면 방금 보던 칸(__acctHistResume)을 그대로 유지한다.
       로드 시·popstate 안에서는 pushState 하지 않는다(Android Chrome 이 건너뛴다). 진입은 session.js chooseProgramDept 가
       클릭(제스처) 안에서 #acct 한 칸(depth 1)을 쌓는다. */
    /* 뒤로가기 때 브라우저가 이전 히스토리 칸의 스크롤(맨 위)로 되돌리지 않게 한다 — 그 자리에서 뒤로가기 */
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    var leaveSteps = 0, acctConfirmBusy = false;
    /* 1225-217: 회계 첫 화면에서 메인으로 나갈 때는 뒤로가기 두 번 — 1회차는 안내만 띄우고
       방금 지나온 회계 칸으로 되돌아가(forward) 머물고, 3초 안에 2회차면 나간다.
       세부→항목전체 역순 복원과 「← 메뉴」·홈 버튼 한 번 이동은 그대로다. */
    var acctLeaveArmUntil = 0, acctArmForward = false;
    function acctTarget() { return sessionStorage.getItem('church_program_dept') === '유초등부' ? 'portal' : 'youth-portal'; }
    function acctHashFromState(s) {
      if (!s || !s.view) return '#acct';
      var q = 'view=' + encodeURIComponent(s.view) + '&ym=' + encodeURIComponent(s.ym || '');
      if (s.cat != null) q += '&cat=' + encodeURIComponent(s.cat);
      if (s.open && s.open.length) q += '&open=' + encodeURIComponent(s.open.join(','));
      return '#acct?' + q;
    }
    /* 확인 팝업이 얹은 mh 칸이 닫혀 원래 칸으로 돌아온 뒤(history.back 이 비동기라) 이어서 실행한다 */
    function whenDialogClosed(fn) {
      var tries = 0;
      (function wait() {
        var hs = history.state || {};
        if (!hs.mh || tries++ > 40) { fn(); return; }
        setTimeout(wait, 15);
      })();
    }
    /* 도착한 허브 칸(portal 또는 base)을 허브 화면 상태로 바꾸고 새로 연다 — 아래의 base 칸은 그대로 남는다 */
    function finishLeaveAcct() {
      var t = acctTarget();
      try { sessionStorage.setItem(TAB_KEY, t); sessionStorage.removeItem('church_program_dept'); } catch (e) {}
      if (t === 'home') safeReplace({ ch: 'base', tab: 'home', fromAcct: 1 }, hashUrl('home'));
      else if (t === 'portal') safeReplace({ ch: 1, tab: 'portal', depth: 0, fromAcct: 1 }, hashUrl('portal'));
      else safeReplace({ ch: 1, tab: 'youth-portal', depth: 0, fromAcct: 1 }, hashUrl('youth-portal'));
      location.reload();
    }
    function leaveAcct() {
      /* 확인 팝업에서 확인을 누른 직후면 아직 mh 칸 위 — 그 칸이 닫혀 본래 칸으로 돌아온 뒤에 나간다 */
      if (history.state && history.state.mh) { whenDialogClosed(leaveAcct); return; }
      var s = history.state || {};
      var depth = (s.ch === 'acct' && typeof s.depth === 'number' && s.depth > 0) ? s.depth : 0;
      var steps = s.ch === 'acct' ? depth : 0;
      /* 아래 허브 칸 없이 처음 열린 회계(bottom)는 되돌아갈 허브 칸이 없다 — 그 자리에서 바로 나간다 */
      if (s.bottom) steps = Math.max(0, depth - 1);
      if (steps > 0) {
        leaveSteps = steps;
        try { history.go(-steps); return; } catch (e) { leaveSteps = 0; }
      }
      finishLeaveAcct();
    }
    window.__acctLeave = leaveAcct;

    /* 시작 칸 정리 — 위에 칸을 얹지 않는다. state 가 없는 채로 열린 회계(처음 열기·딥링크)는 이 칸을
       회계 칸(depth 1·bottom)으로 표시만 하고 해시는 #acct… 로 맞춘다. */
    if (st && st.ch === 'acct') {
      if (typeof st.depth !== 'number' || st.depth < 1) {
        safeReplace(Object.assign({}, st, { depth: 1 }), location.pathname + (location.hash.indexOf('#acct') === 0 ? location.hash : '#acct'));
      } else if (location.hash.indexOf('#acct') !== 0) {
        safeReplace(st, location.pathname + acctHashFromState(st));
      }
    } else if (!st || st.ch !== 'mh') {
      try { history.replaceState({ ch: 'acct', depth: 1, bottom: 1 }, '', location.pathname + (location.hash.indexOf('#acct') === 0 ? location.hash : '#acct')); } catch (e) {}
    }

    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state || {};
      if (leaveSteps) { leaveSteps = 0; finishLeaveAcct(); return; }
      if (acctConfirmBusy) return;
      /* 회계 칸(내부 전환 포함)으로 돌아왔다 → 그 칸의 화면 상태(view·ym·cat·open)로 정확히 복원 */
      if (s.ch === 'acct') {
        if (acctArmForward) { acctArmForward = false; return; } /* 1회차 뒤로가기 후 되돌아온 칸 — 화면 그대로 */
        var curKey = window.__acctHistKeyCur ? window.__acctHistKeyCur() : '';
        var toKey = window.__acctHistKeyOf ? window.__acctHistKeyOf(s) : '';
        if (curKey === toKey) return;
        if (window.__acctHistGuard && window.__acctHistGuard() && window.__acctConfirmLeave) {
          /* 작성 중인 폼이 있으면 앱 팝업으로 먼저 확인 — 취소하면 방금 보던 칸을 다시 놓고 화면을 그대로 유지한다 */
          acctConfirmBusy = true;
          window.__acctConfirmLeave().then(function (ok) {
            acctConfirmBusy = false;
            if (ok) { if (window.__acctApplyHistState) window.__acctApplyHistState(s); }
            else { if (window.__acctHistResume) window.__acctHistResume(); }
          });
          return;
        }
        if (window.__acctApplyHistState) window.__acctApplyHistState(s);
        return;
      }
      /* 회계 맨 처음 칸에서 뒤로가기 → 아래 허브 칸(유초등부 portal · 중고등부 base/home)에 도착.
         1225-217: 곧바로 나가지 않고 1회차는 안내만 띄운 뒤 회계 칸으로 되돌아가 머문다.
         3초 안에 2회차면 그때 나간다(미저장 확인은 2회차에). 아래 base 칸은 그대로 남는다. */
      if (Date.now() > acctLeaveArmUntil) {
        acctLeaveArmUntil = Date.now() + 3000;
        clearExitTip();
        showExitTip('뒤로가기를 한 번 더 누르면 ' + (acctTarget() === 'portal' ? '메인으로' : acctTarget() === 'youth-portal' ? '중고등부 메뉴로' : '부서 선택으로') + ' 이동합니다');
        exitTipTimer = setTimeout(function () { exitTipTimer = null; clearExitTip(); }, 3000);
        acctArmForward = true;
        setTimeout(function () { acctArmForward = false; }, 600);
        try { history.forward(); } catch (e) { acctArmForward = false; }
        return;
      }
      acctLeaveArmUntil = 0;
      clearExitTip();
      if (window.__acctUnsaved && window.__acctUnsaved() && window.__acctConfirmLeave) {
        acctConfirmBusy = true;
        window.__acctConfirmLeave().then(function (ok) {
          acctConfirmBusy = false;
          if (!ok) { if (window.__acctHistResume) window.__acctHistResume(); return; }
          whenDialogClosed(finishLeaveAcct);
        });
        return;
      }
      finishLeaveAcct();
    });
  }
})();
