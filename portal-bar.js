/* 유초등부 교회학교 회계 화면 상단 뒤로가기 바 (유초등부 메뉴로 복귀)
   · 하단 고정 5탭 바 — 허브(hub.js)의 .ch-btmbar 와 같은 모양·같은 동작. 회계 화면에서도 탭을 옮긴다.
   · 1224-168: 5탭 = 주일 · 학생 · 교사 · 회계 · 설정 */
(function () {
  if (window.__gateMode || typeof DEPT === 'undefined' || DEPT !== '유초등부') return;
  var bar = document.createElement('div');
  bar.className = 'ch-nav ch-pbar no-print';
  var h = document.createElement('div');
  h.className = 'ch-pbar no-print';
  h.style.cssText = 'font-size:15px;font-weight:800;color:#1e3a8a;margin:6px auto 0;letter-spacing:-.2px;';
  h.textContent = '광양교회 교회학교';
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'ch-btn sm';
  b.textContent = '← 유초등부 홈';
  b.onclick = function () { history.back(); };
  var t = document.createElement('strong');
  t.textContent = '💰 교회학교 회계';
  bar.appendChild(b);
  bar.appendChild(t);
  document.body.insertBefore(bar, document.body.firstChild);
  document.body.insertBefore(h, document.body.firstChild);

  /* ---- 하단 고정 5탭 바 (회계 화면) ---- */
  var user = null;
  try { user = JSON.parse(sessionStorage.getItem('church_user')); } catch (e) {}
  if (!user || !user.key) return;
  /* hub-core.js 의 C.perm(…,'유초등부')·C.featView 와 같은 규칙 — 회계 화면에서는 허브 스크립트가 꺼져 있어
     (__gateMode 없음) 여기에 둔다. 관리자가 탭 권한을 직접 정하지 않았으면 모두 열람, manual 은 비어 있으면 열람 기본 */
  function adminPermSet(u) { return !!(u && u.permAdmin === true); }
  function canAdmin(u) { return !!(window.CH && window.CH.cls && window.CH.cls.canAdmin(u)); }
  function roleOf(u) { return (window.CH && window.CH.cls && window.CH.cls.roleOf) ? window.CH.cls.roleOf(u) : ''; }
  function permElem(u) {
    if (!u) return 'none';
    var admin = canAdmin(u);
    if (admin && !adminPermSet(u)) return 'edit';
    if (!admin && roleOf(u) === 'viewer') return 'view';
    var v = (u.perms || {}).elem;
    return v === 'edit' ? 'edit' : v === 'view' ? 'view' : 'none';
  }
  function featView(u, f) {
    if (!u) return false;
    var admin = canAdmin(u);
    if (admin && !adminPermSet(u)) return true;
    var v = (u.perms || {})[f];
    if (v === 'edit' || v === 'view') return true;
    if (v === 'hide' || v === 'none') return false;
    if (f === 'manual') return true;
    return permElem(u) === 'edit';
  }
  var BTMS = [['sunday', '⛪', '주일'], ['student', '🧑‍🎓', '학생'], ['teacher', '👩‍🏫', '교사'], ['acct', '💰', '회계'], ['settings', '⚙️', '설정']];
  function tabLocked(it) {
    if (it[0] === 'acct') return permElem(user) === 'none';
    if (it[0] === 'teacher') return !(featView(user, 'teacher') || featView(user, 'event'));
    if (it[0] === 'settings') return false;
    return !featView(user, it[0]);
  }
  var toastTimer = null;
  function btmToast(msg) {
    var el = document.getElementById('chBtmToast');
    if (!el) {
      el = document.createElement('div'); el.id = 'chBtmToast'; el.className = 'ch-btm-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg; el.classList.remove('hide');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hide'); }, 1600);
  }
  var nav = document.createElement('nav');
  nav.id = 'chBtmBar'; nav.className = 'ch-btmbar'; nav.setAttribute('aria-label', '유초등부 주요 메뉴');
  BTMS.forEach(function (it) {
    var on = it[0] === 'acct';
    var locked = tabLocked(it);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ch-btm-item' + (on ? ' active' : '') + (locked ? ' locked' : '');
    btn.setAttribute('data-tab', it[0]);
    if (on) btn.setAttribute('aria-current', 'page');
    if (locked) { btn.setAttribute('aria-label', it[2] + ' (잠김)'); btn.title = '접근 권한이 없습니다'; }
    var ico = document.createElement('span'); ico.className = 'ch-btm-ico'; ico.textContent = it[1];
    if (locked) { var lk = document.createElement('span'); lk.className = 'ch-btm-lock'; lk.textContent = '🔒'; ico.appendChild(lk); }
    var lb = document.createElement('span'); lb.className = 'ch-btm-lb'; lb.textContent = it[2];
    btn.appendChild(ico); btn.appendChild(lb);
    btn.onclick = function () {
      if (locked) { btmToast('접근 권한이 없습니다'); return; }
      if (it[0] === 'acct') { try { window.scrollTo(0, 0); } catch (e) {} return; }
      window.goHubTab(it[0]);
    };
    nav.appendChild(btn);
  });
  document.body.appendChild(nav);
  try { document.body.classList.add('ch-has-btmbar'); document.documentElement.classList.add('ch-btm-acct'); } catch (e) {}
})();
