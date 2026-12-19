try {
  if (!sessionStorage.getItem('church_user')) {
    var _k = JSON.parse(localStorage.getItem('church_user_keep'));
    if (_k && _k.user && _k.exp > Date.now()) sessionStorage.setItem('church_user', JSON.stringify(_k.user));
    else if (_k) localStorage.removeItem('church_user_keep');
  }
} catch (e) {}
/* ---- 화면 딥링크 (?tab=weekly&div=elem&date=2026-12-20) ----
   URL 쿼리로 들어온 화면 요청을 해석해 sessionStorage 에 보관한다.
   로그인된 상태면 바로 적용하고, 로그인 전이면 로그인 성공(새로고침) 뒤에 적용한다. */
var CH_DL = (function () {
  var PEND_KEY = 'church_deeplink';
  var APPLIED_KEY = 'church_deeplink_applied';
  function normTab(v) {
    v = String(v == null ? '' : v).trim().toLowerCase();
    if (v === 'weekly' || v === 'sunday' || v === '주일' || v === '주일교회학교') return 'sunday';
    if (v === 'events' || v === 'event' || v === '행사' || v === '행사관리') return 'event';
    if (v === 'students' || v === 'student' || v === '학생' || v === '학생관리') return 'student';
    if (v === 'teachers' || v === 'teacher' || v === '교사' || v === '교사출석체크' || v === '교사출석') return 'teacher';
    if (v === 'portal' || v === 'menu' || v === '메뉴' || v === '유초등부') return 'portal';
    if (v === 'acct' || v === 'accounting' || v === '회계' || v === '교회학교회계') return 'acct';
    if (v === 'home' || v === 'dept' || v === '부서' || v === '부서선택') return 'home';
    if (v === 'members' || v === '회원' || v === '회원관리') return 'members';
    return '';
  }
  function normDiv(v) {
    v = String(v == null ? '' : v).trim().toLowerCase();
    if (v === 'kinder' || v === '유치부' || v === '유치') return 'kinder';
    if (v === 'elem' || v === '초등부' || v === '초등') return 'elem';
    return '';
  }
  function normDate(v) {
    v = String(v == null ? '' : v).trim();
    var m = v.match(/^(\d{4})[-.\/]?(\d{1,2})[-.\/]?(\d{1,2})$/);
    if (!m) return '';
    var y = +m[1], mo = +m[2], da = +m[3];
    var d = new Date(y, mo - 1, da);
    if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== da) return '';
    return y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + da).slice(-2);
  }
  function parseQuery() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return null; }
    var rawTab = q.get('tab'), rawDiv = q.get('div'), rawDate = q.get('date');
    if (rawTab == null && rawDiv == null && rawDate == null) return null;
    var tab = normTab(rawTab);
    if (!tab) { if (rawDiv || rawDate) tab = 'sunday'; else return null; }
    return { tab: tab, div: normDiv(rawDiv), date: normDate(rawDate) };
  }
  function savePending(dl) {
    try { sessionStorage.setItem(PEND_KEY, JSON.stringify({ tab: dl.tab, div: dl.div || '', date: dl.date || '', ts: Date.now() })); } catch (e) {}
  }
  function readPending() {
    try { var x = JSON.parse(sessionStorage.getItem(PEND_KEY)); if (x && x.tab) return x; } catch (e) {}
    return null;
  }
  function clearPending() { try { sessionStorage.removeItem(PEND_KEY); } catch (e) {} }
  function cleanUrl() { try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {} }
  function apply(user) {
    if (!user || !user.key) return false;
    var dl = readPending();
    if (!dl) return false;
    sessionStorage.setItem('church_hub_tab', dl.tab || 'home');
    var div = (dl.div === 'kinder' || dl.div === 'elem') ? dl.div : '';
    if (div) sessionStorage.setItem('church_div', div);
    try { sessionStorage.setItem(APPLIED_KEY, JSON.stringify({ tab: dl.tab || 'home', div: div, date: dl.date || '' })); } catch (e) {}
    clearPending();
    cleanUrl();
    return true;
  }
  return { parseQuery: parseQuery, savePending: savePending, clearPending: clearPending, apply: apply, PEND_KEY: PEND_KEY, APPLIED_KEY: APPLIED_KEY };
})();
window.CH_DL = CH_DL;
(function () {
  var dl = CH_DL.parseQuery();
  if (!dl) return;
  /* 딥링크로 들어오면 회계 화면에 머물러 있지 않게 부서 선택 상태를 풀고 허브(교회학교 메뉴)로 연다 */
  try { sessionStorage.removeItem('church_program_dept'); } catch (e) {}
  CH_DL.savePending(dl);
})();
const DEPT_SESSION_KEY = 'church_program_dept';
const USER_KEY = 'church_user';
window.chooseProgramDept = function(d) { sessionStorage.setItem(DEPT_SESSION_KEY, d); try { history.pushState({ ch: 'acct' }, ''); } catch (e) {} location.reload(); };
window.changeProgramDept = function() { sessionStorage.setItem('church_hub_tab', 'home'); sessionStorage.removeItem(DEPT_SESSION_KEY); location.reload(); };
window.goHubTab = function(t) { sessionStorage.setItem('church_hub_tab', t); sessionStorage.removeItem(DEPT_SESSION_KEY); location.reload(); };
window.logoutUser = function() { try { if (window.FBA && FBA.clear) FBA.clear(); } catch (e) {} try { if (window.CH && CH.cacheClear) CH.cacheClear(); } catch (e) {} try { localStorage.removeItem('church_user_keep'); } catch (e) {} sessionStorage.removeItem(USER_KEY); sessionStorage.removeItem(DEPT_SESSION_KEY); sessionStorage.removeItem('church_admin_off'); location.reload(); };
window.goLogin = function() { sessionStorage.setItem('church_want_login', '1'); sessionStorage.removeItem(DEPT_SESSION_KEY); location.reload(); };
window.authBtnClick = function() { if (sessionStorage.getItem(USER_KEY)) window.logoutUser(); else window.goLogin(); };
const DEPT = sessionStorage.getItem(DEPT_SESSION_KEY);
// 예전 '보기 전용으로 전환' 버튼 시절에 남은 플래그는 권한자도 보기 전용으로 묶어 두었으므로 항상 지운다.
try { sessionStorage.removeItem('church_admin_off'); sessionStorage.removeItem('church_admin_on'); } catch (e) {}
let CUR_USER = null;
try { CUR_USER = JSON.parse(sessionStorage.getItem(USER_KEY)); } catch (e) {}
if (!CUR_USER || !CUR_USER.key) CUR_USER = null;
/* 로그인된 상태면 URL(또는 로그인 전 보관)의 딥링크를 바로 적용한다. 로그인 전이면 보관만 해 두었다가 로그인 뒤 적용 */
CH_DL.apply(CUR_USER);
function permOf(u, d) {
  if (!u) return 'none';
  /* 관리자(오너·부관리자)도 본인이 탭 권한(permAdmin)을 정했으면 그 설정을 따른다 — hub-core 의 C.perm 과 같은 규칙 */
  var admin = u.role === 'admin' || u.role === 'owner' || u.role === 'subadmin';
  if (admin && u.permAdmin !== true) return 'edit';
  if (!admin && u.role === 'viewer') return 'view'; /* 보기 전용은 회계 권한이 설정돼 있어도 최대 보기까지 (hub-core C.perm 과 동일) */
  var v = (u.perms || {})[d === '중고등부' ? 'mid' : 'elem'];
  return v === 'edit' ? 'edit' : v === 'view' ? 'view' : 'none';
}
if ((DEPT === '유초등부' || DEPT === '중고등부') && permOf(CUR_USER, DEPT) === 'none') {
  sessionStorage.removeItem(DEPT_SESSION_KEY);
  sessionStorage.setItem('church_hub_tab', DEPT === '유초등부' ? 'acct' : 'home');
  if (!CUR_USER) sessionStorage.setItem('church_want_login', '1');
  else sessionStorage.setItem('church_denied', DEPT);
  window.__gateMode = 'hub';
  throw new Error('교회학교 회계 접근 권한 없음');
}
if (DEPT !== '유초등부' && DEPT !== '중고등부') {
  window.__gateMode = 'hub';
  throw new Error('부서 선택 대기');
}
/* 회계 화면일 때만 회계 스크립트·부가 기능(accounting.js · accounting-extras.js)이 켜진다 */
window.__acctOn = true;
const DB_SUFFIX = DEPT === '중고등부' ? '_mid' : '';
document.title = DEPT + ' - 월별 결산 및 지출결의서 관리 시스템';
document.getElementById('deptBadge').innerText = '[' + DEPT + ']';
