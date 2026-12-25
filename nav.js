/* 뒤로가기 처리: 화면 단계 이동 + 첫 화면에서 두 번 눌러 종료
   1225-210: 세부 화면 안 서브탭 역순 + 메인 탭(portal) 뒤로가기 → 부서 선택(home) + 회계 진입 2칸(#acct·#acct-guard)
   - Android Chrome 은 사용자 제스처(클릭·터치) 없이 로드/ popstate 안에서 쌓은 pushState 칸을
     '건너뛸 수 있는 칸'으로 표시하고, 뒤로가기 때 한 번에 건너뛰어 앱 밖으로 내보낸다.
   - 그래서 로드 시 히스토리를 다시 깔지 않는다. 탭 이동·서브탭 전환은 실제 클릭(제스처) 안에서만
     실제 주소 해시(#home, #portal, #student?church_div=elem&church_stu_tab=att …)와 state.sub 로 pushState 한다.
   - 히스토리 구조: [base(home)] → [portal(depth 0)] → [세부 탭(depth 1)] → [서브탭·부서 전환(depth 2, 3 …)]
     · 세부 화면(주일·학생·교사·행사·매뉴얼·회원) 뒤로가기 = 그 안에서 누른 서브탭·부서 전환의 역순.
       맨 처음 서브탭에서 한 번 더 누르면 portal(유초등부 메뉴).
     · portal(메인 탭)에서 뒤로가기 = 무조건 home(부서 선택). 이전 세부 탭으로 되돌아가지 않는다.
     · home(부서 선택)에서 뒤로가기 1회차 = 종료 안내 토스트, 2.5초 안 2회차 = 종료. */
(function () {
  var hubMode = !!window.__gateMode;
  var TAB_KEY = 'church_hub_tab';
  function tabNow() { return sessionStorage.getItem(TAB_KEY) || 'home'; }
  var st = history.state;

  var HUB_TABS = { home: 1, portal: 1, sunday: 1, event: 1, student: 1, teacher: 1, manual: 1, members: 1 };
  /* 탭마다 '화면 안 서브 상태'(부서·서브탭)로 되돌릴 sessionStorage 키 */
  var HUB_SUB_KEYS = {
    sunday: ['church_div'],
    event: ['church_div'],
    student: ['church_div', 'church_stu_tab'],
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
  function subFor(tab, subIn) { return (tab === 'portal' || tab === 'home') ? null : (subIn || subNow(tab) || null); }
  function depthOf(s, tab) {
    if (s && s.ch === 1 && typeof s.depth === 'number') return s.depth;
    return (tab === 'portal' || tab === 'home') ? 0 : 1;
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
      a.push('portal');
      if (cur !== 'portal') a.push(cur);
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

  var EXIT_TIP_MS = 2500;
  var exitTip = null, exitTipTimer = null, exitArmTimer = null;

  function clearExitTip() {
    if (exitTipTimer) { clearTimeout(exitTipTimer); exitTipTimer = null; }
    if (exitTip && exitTip.parentNode) exitTip.parentNode.removeChild(exitTip);
    exitTip = null;
  }
  function cancelExitArm() {
    if (exitArmTimer) { clearTimeout(exitArmTimer); exitArmTimer = null; }
  }
  function showExitTip(text) {
    if (exitTip) return;
    var tip = document.createElement('div');
    tip.id = 'chExitTip';
    tip.setAttribute('role', 'status');
    tip.textContent = text || '뒤로가기를 한 번 더 누르면 종료됩니다';
    /* 우측 아래 빠른 이동 버튼(맨위·맨아래·홈, 3×38px+간격)과 겹치지 않게 그 위로 올린다 */
    var fab = document.getElementById('chFabStack');
    var fabOn = !!(fab && !fab.classList.contains('ch-fab-hide'));
    tip.style.cssText = 'position:fixed;left:50%;bottom:' + (fabOn ? 'calc(154px + env(safe-area-inset-bottom, 0px))' : '36px') + ';transform:translateX(-50%);z-index:99999;background:rgba(15,23,42,.88);color:#fff;padding:12px 18px;border-radius:999px;font-size:14px;font-weight:600;white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none';
    document.body.appendChild(tip);
    exitTip = tip;
  }
  /* 첫 화면(base)에서 뒤로가기 1회: 팝업 없이 토스트만 띄운다.
     이때 바로 pushState 하지 않는다 — 2.5초 안에 뒤로가기를 한 번 더 누르면
     첫 히스토리 엔트리에서 OS/브라우저가 앱을 실제로 종료한다.
     2.5초 동안 앱에 머물러 있으면(화면이 보이고, 아직 base 상태일 때만) 현재 탭 칸을 다시 쌓아 안전장치를 복구한다. */
  function onBaseBack() {
    cancelExitArm();
    clearExitTip();
    showExitTip();
    exitTipTimer = setTimeout(function () {
      exitTipTimer = null;
      if (exitTip && exitTip.parentNode) exitTip.parentNode.removeChild(exitTip);
      exitTip = null;
    }, EXIT_TIP_MS);
    exitArmTimer = setTimeout(function () {
      exitArmTimer = null;
      if (document.hidden) return;
      if (!(history.state && history.state.ch === 'base')) return;   /* 다른 탭으로 이동했거나 스택이 바뀌었으면 복구하지 않는다 */
      var t = hashTab() || tabNow();
      try { history.pushState({ ch: 1, tab: t, depth: 0, scroll: { y: 0, ly: 0 } }, '', hashUrl(t)); } catch (e) {}
    }, EXIT_TIP_MS);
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
        history.replaceState(ns, '', hashUrl(t, ns.sub));
      }
    } catch (e) {}
  }

  var curDepth = 0;

  /* 세부 화면에서 메인 탭(portal)으로: 그 화면에 쌓인 서브탭 칸(depth)만큼 실제로 되돌아간다.
     popstate 가 portal 칸에 도착해 portal 화면을 그린다 — 아래의 base(home) 칸은 그대로 남는다. */
  function toPortal() {
    cancelExitArm(); clearExitTip();
    var cs = history.state || {};
    var d = (cs.ch === 1 && typeof cs.depth === 'number') ? cs.depth : 0;
    if (d > 0) { try { history.go(-d); return; } catch (e) {} }
    /* 이미 portal 칸이거나 되돌아갈 칸이 없으면 그 자리에서 portal 화면으로 */
    curDepth = 0;
    sessionStorage.setItem(TAB_KEY, 'portal');
    if (cs.ch === 'base') safeReplace({ ch: 'base' }, hashUrl('portal'));
    else safeReplace({ ch: 1, tab: 'portal', depth: 0, scroll: { y: 0, ly: 0 } }, hashUrl('portal'));
    if (hubMode) visitPush('portal');
    if (window.CH) window.CH.hubView();
  }
  /* 메인 탭(portal)에서 부서 선택(home)으로: 아래 base 칸으로 실제로 되돌아간다(popstate → home + 종료 안내). */
  function homeFromPortal() {
    cancelExitArm(); clearExitTip();
    var cs = history.state || {};
    if (cs.ch === 'base') {
      /* 해시만 #portal 이고 base 칸인 경우(딥링크·새로 열기) */
      curDepth = 0;
      safeReplace({ ch: 'base' }, hashUrl('home'));
      sessionStorage.setItem(TAB_KEY, 'home');
      writeVisits(['home']);
      if (window.CH) window.CH.hubView();
      onBaseBack();
      return;
    }
    try { history.back(); } catch (e) {}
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
      var depth = tab === 'portal' ? 0 : Math.max(1, ((cs.ch === 1 && typeof cs.depth === 'number') ? cs.depth : 0) + 1);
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
      if (!HUB_TABS[tab] || tab === 'portal' || tab === 'home') return;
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
        if (!s || s.ch !== 1 || s.tab !== tab || tab === 'portal' || tab === 'home') return;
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
      var depth = tab === 'portal' ? 0 : Math.max(1, baseD + 1);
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
       회계에서는 메뉴 버튼과 같은 길(미저장 확인 후 한 번에)로 나간다 */
    goHome: function () {
      if (!hubMode) {
        var leave = function () {
          if (window.__acctLeave) window.__acctLeave();
          else { window.__acctLeaveNow = true; history.back(); }
        };
        if (window.__acctConfirmLeave) { window.__acctConfirmLeave().then(function (ok) { if (ok) leave(); }); }
        else leave();
        return;
      }
      var cur = tabNow();
      if (cur === 'home') return;
      if (cur === 'portal') { homeFromPortal(); return; }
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
      if (startTab !== 'portal' && startTab !== 'home') {
        var ksub = subNow(startTab);
        if (ksub) keep.sub = ksub;
      }
      safeReplace(keep, hashUrl(startTab, keep.sub));
    } else {
      curDepth = 0;
      safeReplace({ ch: 'base' }, hashUrl(startTab));
    }
    visitsInit(startTab);

    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state;
      var cur = tabNow();   /* 뒤로가기를 누른 순간 보던 화면 */
      var g = document.getElementById('authGate');
      /* 1225-210: 메인 탭(portal)에서 뒤로가기 → 이전에 들렀던 세부 탭으로 절대 돌아가지 않고
         곧바로 부서 선택(home)으로 간다(1회차 종료 안내). 목적지 칸이 무엇이든 home 으로 맞춘다. */
      if (cur === 'portal' && !(s && s.ch === 'base')) {
        curDepth = 0;
        safeReplace({ ch: 'base' }, hashUrl('home'));
        sessionStorage.setItem(TAB_KEY, 'home');
        writeVisits(['home']);
        if (g) g.style.display = 'none';
        if (window.CH) window.CH.hubView();
        onBaseBack();
        return;
      }
      /* 맨 아래 base 칸에 닿으면: 주소 해시가 어느 탭이든 부서 선택(home)으로 가서 종료 안내를 띄운다 */
      if (s && s.ch === 'base') {
        curDepth = 0;
        if (hashTab() && hashTab() !== 'home') safeReplace({ ch: 'base' }, hashUrl('home'));
        sessionStorage.setItem(TAB_KEY, 'home');
        writeVisits(['home']);
        if (g) g.style.display = 'none';
        if (window.CH) window.CH.hubView();
        onBaseBack();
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
    /* 회계 화면: 세부에서는 뒤로가기로 항목전체로 돌아가고, 항목전체에서는 뒤로가기 두 번으로 유초등부 메뉴(portal)에 간다.
       1번째는 머물며 안내만 띄우고, 안내가 떠 있는 동안(2.5초) 2번째를 누르면 나간다.
       상단 「← 메뉴」 버튼·홈 버튼은 확인 후 __acctLeave 로 한 번에 나간다.
       로드 시·popstate 안에서는 pushState 하지 않는다(Android Chrome 이 건너뛴다).
       진입은 session.js chooseProgramDept 가 클릭(제스처) 안에서 #acct·#acct-guard 두 칸을 쌓는다. */
    /* 뒤로가기 때 브라우저가 이전 히스토리 칸의 스크롤(맨 위)로 되돌리지 않게 한다 — 그 자리에서 뒤로가기 */
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    var acctArmed = false, acctArmTimer = null, leaveSteps = 0;
    function disarmAcct() {
      acctArmed = false;
      if (acctArmTimer) { clearTimeout(acctArmTimer); acctArmTimer = null; }
      clearExitTip();
    }
    function acctTarget() { return sessionStorage.getItem('church_program_dept') === '유초등부' ? 'portal' : 'home'; }
    /* 도착한 허브 칸을 허브 화면 상태로 바꾸고 새로 연다 (아래의 base 칸은 그대로 둔다) */
    function finishLeaveAcct() {
      var t = sessionStorage.getItem(TAB_KEY) || acctTarget();
      if (t === 'home') safeReplace({ ch: 'base', tab: 'home', fromAcct: 1 }, hashUrl('home'));
      else safeReplace({ ch: 1, tab: 'portal', depth: 0, fromAcct: 1 }, hashUrl('portal'));
      location.reload();
    }
    function leaveAcct() {
      disarmAcct();
      var t = acctTarget();
      sessionStorage.setItem(TAB_KEY, t);
      sessionStorage.removeItem('church_program_dept');
      var s = history.state || {};
      /* 1225-210: 회계 진입 때 클릭(제스처) 안에서 #acct · #acct-guard 두 칸을 쌓았다.
         ← 메뉴·홈 버튼처럼 허브 칸을 밟지 않고 나갈 때는 그 두 칸을 실제로 되돌아간 뒤(history.go)
         도착한 유초등부 메뉴 칸을 그대로 portal 칸으로 새로 연다 — 아래 허브 칸(base)이 그대로 남아
         portal 에서 뒤로가기를 누르면 부서 선택(home)으로 가고 절대 앱이 꺼지지 않는다 */
      var steps = 0;
      if (s.fromHub) steps = s.ch === 'acctGuard' ? 2 : (s.ch === 'acct' ? 1 : 0);
      if (steps > 0) {
        leaveSteps = steps;
        try { history.go(-steps); return; } catch (e) { leaveSteps = 0; }
      }
      finishLeaveAcct();
    }
    window.__acctLeave = leaveAcct;
    /* 미저장 변경이 있으면 앱 팝업으로 확인하고, 취소하면 회계에 머문다 */
    function requestLeave() {
      disarmAcct();
      if (window.__acctUnsaved && window.__acctUnsaved() && window.__acctConfirmLeave) {
        window.__acctConfirmLeave().then(function (ok) { if (ok) leaveAcct(); });
        return;
      }
      leaveAcct();
    }

    /* 히스토리 상태가 없는 채로 열린 회계 화면(처음 열기 등): 이 칸을 회계 칸으로 표시하고
       아래에 돌아갈 칸이 없다는 표시(bottom)를 남긴다 — 바닥에서 뒤로가기를 누르면 앱을 나가지 않고 메뉴로 간다 */
    if (!(st && (st.ch === 'acct' || st.ch === 'acctGuard'))) {
      safeReplace({ ch: 'acct', bottom: 1 }, hashUrl('acct'));
    } else if (!hashTab() && location.hash !== '#acct' && location.hash !== '#acct-guard') {
      safeReplace(st.ch === 'acct' && st.bottom ? { ch: 'acct', bottom: 1 } : { ch: 'acct' }, hashUrl('acct'));
    }

    /* 실제 사용자 제스처가 들어올 때만 안전판 칸을 놓는다 (제스처 안의 pushState 는 Android Chrome 이 건너뛰지 않는다).
       터치의 pointerdown 은 아직 사용자 활성화 전이라 거르고, click·touchend·keydown·마우스 pointerdown 에서 놓는다.
       메뉴로 나가는 버튼(← 메뉴·홈)은 안전판을 얹지 않는다(그 칸을 허브 칸으로 바꿔 나간다). */
    function ensureGuard(ev) {
      if (window.MH && window.MH.holding && window.MH.holding()) return; /* 팝업은 자기 mh 칸으로 뒤로가기를 가로챈다 */
      var s = history.state;
      if (s && (s.ch === 'acctGuard' || s.mh)) return;
      try { history.pushState({ ch: 'acctGuard', fromHub: 1 }, '', hashUrl('acct-guard')); } catch (e) {}
    }
    function onGesture(ev) {
      if (ev && ev.type === 'pointerdown' && ev.pointerType && ev.pointerType !== 'mouse') return;
      var t = ev && ev.target;
      try { if (t && t.closest && t.closest('.ch-pbar, #homeBtn')) return; } catch (e) {}
      ensureGuard(ev);
    }
    window.addEventListener('click', onGesture, true);
    window.addEventListener('touchend', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('pointerdown', onGesture, true);

    window.addEventListener('popstate', function (e) {
      if (window.MH && window.MH.holding()) return; /* 팝업이 떠 있으면 뒤로가기는 팝업 닫기에 쓴다 */
      var s = e.state || {};
      if (leaveSteps) { leaveSteps = 0; finishLeaveAcct(); return; }
      if (window.__acctLeaveNow) { window.__acctLeaveNow = false; leaveAcct(); return; }
      /* 세부 화면에서 뒤로가기: 홈으로 나가지 않고 항목전체(항목 목록)로 돌아간다. */
      if (window.__acctInDetail && window.__acctInDetail()) {
        disarmAcct();
        if (window.__acctBackToList) window.__acctBackToList();
        return;
      }
      /* 아래에 돌아갈 칸이 없는 맨 아래 칸(처음 연 회계 칸, 또는 허브 칸)에 닿았으면
         여기서 한 번 더 누르면 앱이 나가버리므로 안내 없이 곧바로 메뉴로 나간다 */
      if (s.bottom || s.ch === 'base' || (s.ch === 1 && s.tab)) { requestLeave(); return; }
      if (!acctArmed) {
        acctArmed = true;
        clearExitTip();
        showExitTip(acctTarget() === 'portal'
          ? '뒤로가기를 한 번 더 누르면 유초등부 메뉴로 이동합니다'
          : '뒤로가기를 한 번 더 누르면 홈으로 이동합니다');
        acctArmTimer = setTimeout(disarmAcct, EXIT_TIP_MS);
        return;
      }
      /* 2번째 뒤로가기: 미저장 확인 후 메뉴로 */
      requestLeave();
    });
  }
})();
