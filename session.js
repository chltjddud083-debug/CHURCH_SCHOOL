try {
  if (!sessionStorage.getItem('church_user')) {
    var _k = JSON.parse(localStorage.getItem('church_user_keep'));
    if (_k && _k.user && _k.exp > Date.now()) sessionStorage.setItem('church_user', JSON.stringify(_k.user));
    else if (_k) localStorage.removeItem('church_user_keep');
  }
} catch (e) {}
const DEPT_SESSION_KEY = 'church_program_dept';
const USER_KEY = 'church_user';
window.chooseProgramDept = function(d) { sessionStorage.setItem(DEPT_SESSION_KEY, d); try { history.pushState({ ch: 'acct' }, ''); } catch (e) {} location.reload(); };
window.changeProgramDept = function() { sessionStorage.setItem('church_hub_tab', 'home'); sessionStorage.removeItem(DEPT_SESSION_KEY); location.reload(); };
window.goHubTab = function(t) { sessionStorage.setItem('church_hub_tab', t); sessionStorage.removeItem(DEPT_SESSION_KEY); location.reload(); };
window.logoutUser = function() { try { if (window.FBA && FBA.clear) FBA.clear(); } catch (e) {} try { localStorage.removeItem('church_user_keep'); } catch (e) {} sessionStorage.removeItem(USER_KEY); sessionStorage.removeItem(DEPT_SESSION_KEY); sessionStorage.removeItem('church_admin_off'); location.reload(); };
window.goLogin = function() { sessionStorage.setItem('church_want_login', '1'); sessionStorage.removeItem(DEPT_SESSION_KEY); location.reload(); };
window.authBtnClick = function() { if (sessionStorage.getItem(USER_KEY)) window.logoutUser(); else window.goLogin(); };
const DEPT = sessionStorage.getItem(DEPT_SESSION_KEY);
// 예전 '보기 전용으로 전환' 버튼 시절에 남은 플래그는 권한자도 보기 전용으로 묶어 두었으므로 항상 지운다.
try { sessionStorage.removeItem('church_admin_off'); sessionStorage.removeItem('church_admin_on'); } catch (e) {}
let CUR_USER = null;
try { CUR_USER = JSON.parse(sessionStorage.getItem(USER_KEY)); } catch (e) {}
if (!CUR_USER || !CUR_USER.key) CUR_USER = null;
function permOf(u, d) {
  if (!u) return 'none';
  if (u.role === 'admin') return 'edit';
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
const DB_SUFFIX = DEPT === '중고등부' ? '_mid' : '';
document.title = DEPT + ' - 월별 결산 및 지출결의서 관리 시스템';
document.getElementById('deptBadge').innerText = '[' + DEPT + ']';
