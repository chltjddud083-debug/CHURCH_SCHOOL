(function () {
  if (!window.__gateMode) return;
  var C = window.CH;
  var FB = C.FB, RESET_CODE = C.RESET_CODE, DEPTS = C.DEPTS, PK = C.PK, PLABEL = C.PLABEL;
  var ukey = C.ukey, newSalt = C.newSalt, api = C.api, el = C.el, setSession = C.setSession, getUser = C.getUser, INPUT = C.INPUT, BTN = C.BTN;
  function hubView() { C.hubView(); }
  /* ---------- 회원관리 (관리자 전용) ---------- */
  var FEATS_ALL = ['sunday', 'event', 'student', 'teacher'];
  function membersView(body, me) {
    body.appendChild(el('div', 'font-weight:700;color:#334155;margin-bottom:6px;', '회원 목록 및 권한 부여'));
    body.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin-bottom:10px;', '수정 권한을 주일 교회학교 / 행사관리 / 학생관리 / 교사 출석체크 / 교회학교 회계(부서별) 5가지로 나눠 지정합니다. 기능 권한이 "보기만"이면 열람만 가능합니다. 회계는 "접근 불가"면 들어갈 수 없고, "보기"는 열람만, "수정 가능"은 수정까지 가능합니다. 변경은 즉시 저장됩니다.'));
    body.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin-bottom:10px;', '부서(유치부·초등부)를 바꾸면 그 회원의 다음 화면부터 바뀐 부서 기준으로 열리고, 부서별 공지는 바뀐 부서 것만 보입니다.'));
    body.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin-bottom:10px;', '달란트 학년: 학생관리 「달란트 지급」을 그 학년 학생까지 수정할 수 있게 합니다. (담당 교사로 이름이 적힌 학생은 학년과 상관없이 수정 가능 · 비우면 권한 없음 · 관리자도 학년을 지정해야 수정할 수 있음)'));
    var bk = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px;');
    var bb = el('button', '', '💾 전체 데이터 백업 다운로드', 'ch-btn primary'); bb.type = 'button';
    var bs = el('span', 'font-size:12.5px;color:#64748b;', '모든 데이터를 JSON 파일 하나로 저장합니다 (비밀번호 정보 제외, 회계 사진 제외).');
    bb.onclick = function () {
      bb.disabled = true; bs.textContent = '백업 중...';
      C.collectBackup().then(function (out) {
        var txt = JSON.stringify({ backupAt: new Date().toISOString(), data: out });
        var d = new Date(), ds = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = '교회학교_백업_' + ds + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        bs.textContent = '완료: ' + (txt.length / 1024).toFixed(0) + 'KB';
      }).catch(function (e) { bs.textContent = '백업 실패: ' + e.message; }).then(function () { bb.disabled = false; });
    };
    bk.appendChild(bb); bk.appendChild(bs); body.appendChild(bk);
    var rs0 = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px;');
    var fl = document.createElement('input'); fl.type = 'file'; fl.accept = '.json,application/json'; fl.style.display = 'none';
    var rb = el('button', '', '📂 백업 파일 불러와 복원', 'ch-btn'); rb.type = 'button';
    var rst = el('span', 'font-size:12.5px;color:#64748b;', '다운로드한 백업(.json)을 첨부하면 그 시점으로 되돌립니다. 회원 정보는 복원되지 않습니다.');
    rb.onclick = function () { fl.click(); };
    function restoreData(data, label) {
      var keys = Object.keys(data || {}).filter(function (k) { return k !== 'church_users' && /^church_/.test(k); });
      if (!keys.length) { alert('복원할 데이터가 없는 파일입니다.'); return; }
      if (!confirm(label + ' 시점으로 복원할까요?\n현재 데이터가 백업 내용으로 덮어써집니다. (' + keys.length + '개 항목)\n복원 전 현재 데이터를 먼저 백업해 두는 것을 권장합니다.')) return;
      rst.textContent = '복원 중...';
      Promise.all(keys.map(function (k) { return fetch(C.FB + '/' + k + '.json', { method: 'PUT', body: JSON.stringify(data[k] === undefined ? null : data[k]) }).then(function (r) { if (!r.ok) throw new Error(k + ' ' + r.status); }); }))
        .then(function () { rst.textContent = '복원 완료. 새로고침하면 반영됩니다.'; }).catch(function (e) { rst.textContent = '복원 실패: ' + e.message; });
    }
    fl.onchange = function () {
      var f = fl.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () { try { var j = JSON.parse(rd.result); restoreData(j.data || j, f.name); } catch (e) { alert('올바른 백업 파일이 아닙니다.'); } fl.value = ''; };
      rd.readAsText(f);
    };
    rs0.appendChild(rb); rs0.appendChild(rst); rs0.appendChild(fl); body.appendChild(rs0);
    var ab = el('div', 'margin-bottom:12px;');
    ab.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin-bottom:4px;', '자동 백업 (관리자가 접속한 날 하루 한 번, 14일 보관)'));
    var abl = el('div', 'display:flex;gap:6px;flex-wrap:wrap;', '불러오는 중...'); ab.appendChild(abl); body.appendChild(ab);
    fetch(C.FB + '/church_backup.json?shallow=true&_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (ks) {
      abl.textContent = ''; ks = Object.keys(ks || {}).sort().reverse();
      if (!ks.length) { abl.textContent = '아직 자동 백업이 없습니다.'; return; }
      ks.forEach(function (k) {
        var b = el('button', '', k.slice(0, 4) + '-' + k.slice(4, 6) + '-' + k.slice(6) + ' 복원', 'ch-btn sm'); b.type = 'button';
        b.onclick = function () { fetch(C.FB + '/church_backup/' + k + '/data.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) { restoreData(d, k); }); };
        abl.appendChild(b);
      });
    }).catch(function () { abl.textContent = '불러오기 실패'; });
    function okSet(uid, val) { return fetch(C.FB + '/church_ok/' + uid + '.json', { method: val === null ? 'DELETE' : 'PUT', body: val === null ? undefined : JSON.stringify(val) }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); }); }
    if (C.secure) {
      var pend = el('div', 'margin-bottom:14px;padding:10px;border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;display:none;');
      body.appendChild(pend);
      fetch(C.FB + '/church_pending.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (p) {
        var ids = Object.keys(p || {});
        if (!ids.length) return;
        pend.style.display = 'block';
        pend.appendChild(el('div', 'font-weight:700;color:#b45309;margin-bottom:6px;', '⏳ 가입 승인 대기 (' + ids.length + '명)'));
        ids.forEach(function (uid) {
          var r = p[uid] || {};
          var row = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:4px 0;');
          row.appendChild(el('span', 'font-weight:700;', r.name || '-'));
          row.appendChild(el('span', 'font-size:12.5px;color:#64748b;', (r.dept || '') + ' · ' + (r.createdAt ? new Date(r.createdAt).toLocaleDateString('ko-KR') : '')));
          var ok = el('button', '', '승인', 'ch-btn sm primary'); ok.type = 'button';
          var no = el('button', '', '거절', 'ch-btn sm'); no.type = 'button';
          ok.onclick = function () {
            ok.disabled = true;
            api('/' + r.key, 'GET').then(function (ex) {
              var rec = Object.assign({ name: r.name, dept: r.dept, role: 'user', perms: { elem: 'none', mid: 'none' }, createdAt: r.createdAt || Date.now() }, ex || {});
              rec.uid = uid; rec.salt = null; rec.hash = null;
              return okSet(uid, rec.role === 'admin' ? 'admin' : 'member').then(function () { return api('/' + r.key, 'PUT', rec); });
            }).then(function () { return fetch(C.FB + '/church_pending/' + uid + '.json', { method: 'DELETE' }); })
              .then(function () { hubView(); }).catch(function (e) { ok.disabled = false; alert('실패: ' + e.message); });
          };
          no.onclick = function () {
            if (!confirm((r.name || '') + ' 가입 신청을 거절할까요?')) return;
            fetch(C.FB + '/church_pending/' + uid + '.json', { method: 'DELETE' }).then(function () { hubView(); });
          };
          row.appendChild(ok); row.appendChild(no); pend.appendChild(row);
        });
      }).catch(function () {});
    }
    /* ---------- 달란트 관리 학년 (관리자가 교사별로 허용 학년을 지정) ---------- */
    var GRADES_CACHE = null;
    function loadGrades() {
      if (GRADES_CACHE) return Promise.resolve(GRADES_CACHE);
      return Promise.all(['church_stu_elem', 'church_stu_kinder'].map(function (p) {
        return fetch(C.FB + '/' + p + '.json?_=' + Date.now(), { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
      })).then(function (rs) {
        var o = {};
        rs.forEach(function (d) { Object.keys(d || {}).forEach(function (k) { var g = String((d[k] || {}).grade || '').trim(); if (g) o[g] = 1; }); });
        var out = Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); });
        if (!out.length) out = ['1학년', '2학년', '3학년', '4학년', '5학년', '6학년'];
        GRADES_CACHE = out; return out;
      });
    }
    /* 체크 상자 팝업 — 전체 학년 / 학년별 다중 선택 */
    function openTalentPicker(name, grades, cur, done) {
      var ov = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);z-index:100050;display:flex;align-items:center;justify-content:center;padding:12px;');
      var bx = el('div', 'background:#fff;border-radius:14px;max-width:430px;width:100%;max-height:88vh;overflow:auto;padding:14px;box-sizing:border-box;');
      ov.appendChild(bx);
      bx.appendChild(el('div', 'font-weight:800;font-size:16px;color:#1e293b;margin-bottom:2px;', name + ' · 달란트 관리 학년'));
      bx.appendChild(el('div', 'font-size:12px;color:#64748b;line-height:1.45;margin-bottom:8px;white-space:pre-line;',
        '체크한 학년 학생은 이 교사가 달란트를 지급·수정할 수 있습니다.\n담당 교사로 이름이 적힌 학생은 학년과 상관없이 항상 수정할 수 있습니다.\n관리자도 여기서 학년을 지정해야 달란트를 수정할 수 있습니다.'));
      var boxes = [], one = [];
      function row(label, key) {
        var lab = el('label', 'display:flex;align-items:center;gap:8px;padding:7px 8px;border:1px solid #e2e8f0;border-radius:9px;margin-bottom:5px;cursor:pointer;font-size:14px;color:#1e293b;');
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:18px;height:18px;margin:0;flex:0 0 auto;';
        cb.checked = cur.indexOf(key) >= 0;
        cb.onchange = function () { sync(); };
        lab.appendChild(cb); lab.appendChild(el('span', 'flex:1;', label));
        bx.appendChild(lab); cb._k = key; return cb;
      }
      var allCb = row('전체 학년 (모든 학년)', '*');
      grades.forEach(function (g) { one.push({ cb: row(g, g), g: g }); });
      boxes = one;
      function sync() {
        if (allCb.checked) { one.forEach(function (x) { x.cb.checked = true; x.cb.disabled = true; }); }
        else { one.forEach(function (x) { x.cb.disabled = false; }); }
      }
      sync();
      var act = el('div', 'display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;');
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button'; sv.style.flex = '1 1 auto';
      sv.onclick = function () {
        var next = allCb.checked ? ['*'] : one.filter(function (x) { return x.cb.checked; }).map(function (x) { return x.g; });
        ov.remove(); done(next);
      };
      var no = el('button', '', '권한 없음', 'ch-btn'); no.type = 'button';
      no.onclick = function () { ov.remove(); done([]); };
      var cl = el('button', '', '취소', 'ch-btn'); cl.type = 'button'; cl.onclick = function () { ov.remove(); };
      act.appendChild(sv); act.appendChild(no); act.appendChild(cl); bx.appendChild(act);
      ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
      document.body.appendChild(ov);
    }
    /* 표의 「달란트 학년」 칸 */
    function talentCell(k, r) {
      var arr = (r.talentGrades || []).slice();
      var b = el('button', '', undefined, 'ch-btn sm'); b.type = 'button'; b.style.whiteSpace = 'nowrap';
      function label() {
        if (!arr.length) return '권한 없음';
        if (arr.indexOf('*') >= 0) return '전체 학년';
        return arr.join(', ');
      }
      function paint() { b.textContent = label() + ' ▾'; b.style.background = arr.length ? '#dcfce7' : '#fff'; }
      paint();
      b.title = '이 교사가 달란트를 지급·수정할 수 있는 학년';
      b.onclick = function () {
        loadGrades().then(function (gs) {
          openTalentPicker(r.name || k, gs, arr, function (next) {
            api('/' + k + '/talentGrades', 'PUT', next.length ? next : null).then(function () {
              arr = next; r.talentGrades = next; paint();
              if (k === me.key) setSession(k, { name: r.name, role: r.role, perms: r.perms, dept: r.dept, talentGrades: next });
            }).catch(function (e) { alert('저장 실패: ' + e.message); });
          });
        });
      };
      return b;
    }
    var list = el('div', '', '불러오는 중...');
    body.appendChild(list);
    /* 회원 부서 변경 — 유치부 / 초등부 / 중고등부. 저장하면 그 회원의 다음 화면부터 바뀐 부서 기준으로 동작한다. */
    var DEPT_OPTS = ['유치부', '초등부', '중고등부'];
    function memberDeptSel(k, r, me) {
      var s = el('select', 'padding:4px;');
      var opts = DEPT_OPTS.slice();
      if (r.dept && opts.indexOf(r.dept) < 0) opts.push(r.dept);
      if (!r.dept) { var o0 = document.createElement('option'); o0.value = ''; o0.textContent = '미지정'; s.appendChild(o0); }
      opts.forEach(function (d) { var o = document.createElement('option'); o.value = d; o.textContent = d; s.appendChild(o); });
      s.value = r.dept || '';
      s.onchange = function () {
        var v = s.value;
        if (!v || v === r.dept) return;
        s.disabled = true;
        api('/' + k, 'PATCH', { dept: v }).then(function () {
          r.dept = v; s.disabled = false; s.style.background = '#dcfce7';
          if (k === me.key) setSession(k, { name: r.name, role: r.role, perms: r.perms, dept: v });
        }).catch(function (e) {
          s.disabled = false; s.value = r.dept || '';
          alert('부서 저장 실패: ' + e.message);
        });
      };
      return s;
    }
    api('', 'GET').then(function (all) {
      list.textContent = '';
      var keys = Object.keys(all || {}).sort(function (a, b) { return (all[a].createdAt || 0) - (all[b].createdAt || 0); });
      if (!keys.length) { list.textContent = '회원이 없습니다.'; return; }
      var table = el('div', 'overflow-x:auto;');
      var t = document.createElement('table');
      t.className = 'ch-mtbl';
      t.style.cssText = 'width:100%;border-collapse:collapse;font-size:12.5px;';
      var hr = document.createElement('tr');
      ['이름', '부서', '가입일', '주일 교회학교', '행사관리', '학생관리', '교사 출석체크', '회계 유초등부', '회계 중고등부', '달란트 학년', '구분', '관리'].forEach(function (h) { hr.appendChild(el('th', 'border-bottom:2px solid #e2e8f0;padding:5px;text-align:left;white-space:nowrap;', h)); });
      t.appendChild(hr);
      keys.forEach(function (k) {
        var r = all[k]; if (!r) return;
        var self = k === me.key;
        var tr = document.createElement('tr');
        function td(node) { var c = el('td', 'border-bottom:1px solid #f1f5f9;padding:5px;white-space:nowrap;'); if (typeof node === 'string') c.textContent = node; else c.appendChild(node); tr.appendChild(c); return c; }
        td(r.name || '-'); td(memberDeptSel(k, r, me));
        td(r.createdAt ? new Date(r.createdAt).toLocaleDateString('ko-KR') : '-');
        function featSel(f) {
          var s = el('select', 'padding:4px;');
          [['none', '보기만'], ['edit', '수정 가능'], ['hide', '접근 불가']].forEach(function (v) { var o = document.createElement('option'); o.value = v[0]; o.textContent = v[1]; s.appendChild(o); });
          var cur = (r.perms || {})[f];
          s.value = r.role === 'admin' || cur === 'edit' || (cur === undefined && (r.perms || {}).elem === 'edit') ? 'edit' : cur === 'hide' ? 'hide' : 'none';
          s.disabled = r.role === 'admin';
          s.onchange = function () {
            var p = Object.assign({}, r.perms || {}); p.elem = p.elem || 'none'; p.mid = p.mid || 'none';
            FEATS_ALL.forEach(function (x) { if (p[x] === undefined) p[x] = (p.elem === 'edit') ? 'edit' : 'none'; });
            p[f] = s.value; r.perms = p;
            api('/' + k + '/perms', 'PUT', p).then(function () { s.style.background = '#dcfce7'; }).catch(function (e) { alert('저장 실패: ' + e.message); });
          };
          return s;
        }
        function permSel(d) {
          var s = el('select', 'padding:4px;');
          ['none', 'view', 'edit'].forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = PLABEL[v]; s.appendChild(o); });
          var cur = (r.perms || {})[PK[d]];
          s.value = cur === 'edit' ? 'edit' : cur === 'view' ? 'view' : 'none';
          s.disabled = r.role === 'admin';
          s.onchange = function () {
            var p = Object.assign({}, r.perms || {}); p.elem = p.elem || 'none'; p.mid = p.mid || 'none';
            p[PK[d]] = s.value; r.perms = p;
            api('/' + k + '/perms', 'PUT', p).then(function () { s.style.background = '#dcfce7'; }).catch(function (e) { alert('저장 실패: ' + e.message); });
          };
          return s;
        }
        C.FEATS.forEach(function (ft) { td(featSel(ft[0])); });
        td(permSel('유초등부')); td(permSel('중고등부'));
        td(talentCell(k, r));
        var rs = el('select', 'padding:4px;');
        [['user', '일반'], ['admin', '관리자']].forEach(function (v) { var o = document.createElement('option'); o.value = v[0]; o.textContent = v[1]; rs.appendChild(o); });
        rs.value = r.role === 'admin' ? 'admin' : 'user';
        rs.disabled = self;
        rs.onchange = function () {
          r.role = rs.value;
          api('/' + k + '/role', 'PUT', rs.value).then(function () { return (C.secure && r.uid) ? okSet(r.uid, rs.value === 'admin' ? 'admin' : 'member') : null; }).then(function () { rs.style.background = '#dcfce7'; hubView(); }).catch(function (e) { alert('저장 실패: ' + e.message); });
        };
        td(rs);
        var act = td('');
        var rp = el('button', 'padding:4px 8px;margin-right:4px;cursor:pointer;', '비번 재설정'); rp.type = 'button';
        rp.onclick = function () {
          var np = prompt(r.name + ' 님의 새 비밀번호 (4자 이상)');
          if (!np) return;
          if (np.length < 4) { alert('4자 이상이어야 합니다.'); return; }
          if (C.secure) {
            var ver = (r.ver || 0) + 1;
            if (ver > 7) { alert('초기화 가능 횟수를 넘었습니다.'); return; }
            FBA.signUp(k, ver, np).then(function (t2) {
              return okSet(t2.uid, r.role === 'admin' ? 'admin' : 'member')
                .then(function () { return r.uid ? okSet(r.uid, null).catch(function () {}) : null; })
                .then(function () { return api('/' + k, 'PATCH', { uid: t2.uid, ver: ver, salt: null, hash: null }); })
                .then(function () { r.uid = t2.uid; r.ver = ver; });
            }).then(function () { alert('변경되었습니다. ' + r.name + ' 님은 이 임시 비밀번호로 로그인한 뒤 🔑 버튼으로 바꾸게 하세요.'); }).catch(function (e) { alert('실패: ' + (e.code || e.message)); });
            return;
          }
          var salt = newSalt();
          api('/' + k, 'PATCH', { salt: salt, hash: sha256(salt + np) }).then(function () { alert('변경되었습니다.'); }).catch(function (e) { alert('실패: ' + e.message); });
        };
        var dl = el('button', 'padding:4px 8px;cursor:pointer;color:#b91c1c;', '삭제'); dl.type = 'button';
        dl.disabled = self;
        dl.onclick = function () {
          if (!confirm(r.name + ' 회원을 삭제할까요?')) return;
          api('/' + k, 'DELETE').then(function () { return (C.secure && r.uid) ? okSet(r.uid, null).catch(function () {}) : null; }).then(function () { hubView(); }).catch(function (e) { alert('실패: ' + e.message); });
        };
        act.appendChild(rp); act.appendChild(dl);
        t.appendChild(tr);
      });
      table.appendChild(t);
      list.appendChild(el('div', '', '표를 옆으로 밀면 오른쪽 항목(달란트 학년 · 구분 · 관리)까지 볼 수 있습니다.', 'ch-mtbl-hint'));
      list.appendChild(table);
    }).catch(function (e) { list.textContent = '불러오기 실패: ' + e.message; });

    var lh = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:18px 0 6px;');
    lh.appendChild(el('div', 'font-weight:700;color:#334155;', '📜 변경 이력 (최근 200건)'));
    var lf = el('select', 'padding:4px;'); var lr = el('button', '', '새로고침', 'ch-btn sm'); lr.type = 'button';
    lh.appendChild(lf); lh.appendChild(lr); body.appendChild(lh);
    var lbox = el('div', 'overflow-x:auto;', '불러오는 중...'); body.appendChild(lbox);
    var logs = [];
    function drawLog() {
      lbox.textContent = '';
      var rows = logs.filter(function (r) { return !lf.value || r.by === lf.value; });
      if (!rows.length) { lbox.textContent = '이력이 없습니다. (이 기능을 올린 이후의 변경부터 기록됩니다)'; return; }
      var t = document.createElement('table'); t.className = 'ch-ltbl'; t.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;';
      var h = document.createElement('tr');
      ['일시', '수정자', '구분', '작업', '대상', '내용'].forEach(function (x) { h.appendChild(el('th', 'border-bottom:2px solid #e2e8f0;padding:5px;text-align:left;white-space:nowrap;', x)); });
      t.appendChild(h);
      var MN = { PUT: '저장', PATCH: '수정', POST: '추가', DELETE: '삭제' };
      rows.forEach(function (r) {
        var tr = document.createElement('tr'), d = new Date(r.at);
        var cells = [d.toLocaleDateString('ko-KR') + ' ' + d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }), r.by, r.cat + (r.div ? ' · ' + r.div : ''), MN[r.m] || r.m, r.target || '-', r.sum || ''];
        cells.forEach(function (c, i) { tr.appendChild(el('td', 'border-bottom:1px solid #f1f5f9;padding:5px;' + (i === 5 || i === 4 ? 'word-break:break-all;' : 'white-space:nowrap;') + (r.m === 'DELETE' ? 'color:#b91c1c;' : ''), String(c))); });
        t.appendChild(tr);
      });
      lbox.appendChild(t);
    }
    function loadLog() {
      lbox.textContent = '불러오는 중...';
      fetch(C.FB + '/church_log.json?orderBy=%22$key%22&limitToLast=200&_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (o) {
        logs = Object.keys(o || {}).sort().reverse().map(function (k) { return o[k]; }).filter(Boolean);
        var cur = lf.value; lf.textContent = '';
        var all = el('option', '', '전체 수정자'); all.value = ''; lf.appendChild(all);
        var seen = {}; logs.forEach(function (r) { if (!seen[r.by]) { seen[r.by] = 1; var op = el('option', '', r.by); op.value = r.by; lf.appendChild(op); } });
        lf.value = cur; drawLog();
      }).catch(function (e) { lbox.textContent = '불러오기 실패: ' + e.message; });
    }
    lf.onchange = drawLog; lr.onclick = loadLog; loadLog();
  }
  /* ---------- 🔑 내 정보 변경: 현재 비밀번호 확인 → 소속 · 아이디 · 비밀번호 ---------- */
  function acctSetMsg(box, text, ok) {
    box.textContent = text || '';
    box.style.color = ok ? '#15803d' : '#b91c1c';
  }
  function accountView(u) {
    if (!u || !u.key) return;

    var ov = el('div', '', undefined, 'ch-modal-ov');
    ov.id = 'chAcctOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    var card = el('div', '', undefined, 'ch-acct-card');
    ov.appendChild(card);

    var hd = el('div', '', undefined, 'ch-acct-hd');
    hd.appendChild(el('span', '', '🔑 내 정보 변경'));
    var x = el('button', '', '✕', 'ch-notice-x'); x.type = 'button'; x.title = '닫기';
    hd.appendChild(x);
    card.appendChild(hd);

    var body = el('div', '', undefined, 'ch-acct-body');
    card.appendChild(body);

    function close() {
      if (window.MH) window.MH.close(ov);
      if (ov.parentNode) ov.parentNode.removeChild(ov);
    }
    x.onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, close); /* 뒤로가기 → 이 창만 닫힘 */

    /* --- 1단계: 현재 비밀번호 확인 --- */
    var s1 = el('div', '', undefined, 'ch-acct-step');
    s1.appendChild(el('div', '', u.name + (u.dept ? ' · ' + u.dept : ''), 'ch-acct-who'));
    s1.appendChild(el('div', '', '지금 쓰는 비밀번호를 한 번 확인한 뒤 바꿀 수 있습니다.', 'ch-acct-lead'));
    s1.appendChild(el('label', '', '현재 비밀번호', 'ch-notice-lb'));
    var pwIn = el('input', '', undefined, 'ch-input');
    pwIn.type = 'password'; pwIn.autocomplete = 'current-password'; pwIn.placeholder = '현재 비밀번호';
    s1.appendChild(pwIn);
    var m1 = el('div', '', '', 'ch-acct-msg');
    s1.appendChild(m1);
    var go = el('button', '', '확인', 'ch-btn primary'); go.type = 'button';
    s1.appendChild(go);
    body.appendChild(s1);
    setTimeout(function () { try { pwIn.focus(); } catch (e) {} }, 60);

    function verify() {
      var pw = pwIn.value;
      if (!pw) { acctSetMsg(m1, '현재 비밀번호를 입력하세요.'); try { pwIn.focus(); } catch (e) {} return; }
      go.disabled = true; acctSetMsg(m1, '확인 중...', true);
      C.api('/' + u.key, 'GET').then(function (rec) {
        if (!rec) throw new Error('회원 정보를 불러오지 못했습니다. 다시 로그인해 주세요.');
        return C.verifyPw(u.key, rec, pw).then(function (tok) { return { rec: rec, tok: tok }; });
      }).then(function (r) {
        go.disabled = false;
        pwIn.value = ''; /* 비밀번호는 화면에 남겨 두지 않는다 */
        showStep2(r.rec, r.tok, pw);
      }).catch(function (e) {
        go.disabled = false;
        acctSetMsg(m1, e.message || String(e));
        try { pwIn.select(); } catch (err) {}
      });
    }
    go.onclick = verify;
    pwIn.onkeydown = function (e) { if (e.key === 'Enter') verify(); };

    /* --- 2단계: 소속 · 아이디 · 새 비밀번호 --- */
    function showStep2(rec, tok, curPw) {
      s1.style.display = 'none';
      var s2 = el('div', '', undefined, 'ch-acct-step');
      s2.appendChild(el('div', '', '확인되었습니다. 바꿀 내용만 고쳐 주세요.', 'ch-acct-lead'));

      s2.appendChild(el('label', '', '소속 부서', 'ch-notice-lb'));
      var dept = el('select', '', undefined, 'ch-input ch-acct-select');
      var opts = C.ACCT_DEPTS.slice();
      if (rec.dept && opts.indexOf(rec.dept) < 0) opts.push(rec.dept);
      if (!rec.dept) { var o0 = document.createElement('option'); o0.value = ''; o0.textContent = '미지정'; dept.appendChild(o0); }
      opts.forEach(function (d) { var o = document.createElement('option'); o.value = d; o.textContent = d; dept.appendChild(o); });
      dept.value = rec.dept || '';
      s2.appendChild(dept);
      s2.appendChild(el('div', '', '부서를 바꾸면 다음 화면부터 그 부서 기준으로 열립니다.', 'ch-acct-hint'));

      s2.appendChild(el('label', '', '아이디', 'ch-notice-lb'));
      var idIn = el('input', '', undefined, 'ch-input');
      idIn.type = 'text'; idIn.maxLength = 20; idIn.value = rec.name || u.name || ''; idIn.autocomplete = 'username';
      s2.appendChild(idIn);
      s2.appendChild(el('div', '', '아이디는 로그인 이름이며 위쪽에 보이는 이름도 같습니다. 아이디를 바꾸면 다음부터 새 아이디로 로그인합니다. 권한은 그대로 유지됩니다.', 'ch-acct-hint'));

      s2.appendChild(el('label', '', '새 비밀번호', 'ch-notice-lb'));
      var np1 = el('input', '', undefined, 'ch-input');
      np1.type = 'password'; np1.autocomplete = 'new-password'; np1.placeholder = '바꾸지 않으려면 비워 두세요 (4자 이상)';
      s2.appendChild(np1);
      s2.appendChild(el('label', '', '새 비밀번호 확인', 'ch-notice-lb'));
      var np2 = el('input', '', undefined, 'ch-input');
      np2.type = 'password'; np2.autocomplete = 'new-password'; np2.placeholder = '한 번 더 입력';
      s2.appendChild(np2);

      var m2 = el('div', '', '', 'ch-acct-msg');
      s2.appendChild(m2);
      var acts = el('div', '', undefined, 'ch-acct-acts');
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
      var cl = el('button', '', '닫기', 'ch-btn'); cl.type = 'button';
      acts.appendChild(sv); acts.appendChild(cl);
      s2.appendChild(acts);
      body.appendChild(s2);
      try { idIn.focus(); } catch (e) {}

      cl.onclick = close;
      sv.onclick = function () {
        var name = idIn.value.trim(), d = dept.value, p1 = np1.value, p2 = np2.value;
        if (!name) { acctSetMsg(m2, '아이디를 입력하세요.'); try { idIn.focus(); } catch (e) {} return; }
        if (p1 && p1.length < 4) { acctSetMsg(m2, '새 비밀번호는 4자 이상이어야 합니다.'); try { np1.focus(); } catch (e) {} return; }
        if (p1 !== p2) { acctSetMsg(m2, '새 비밀번호 확인이 일치하지 않습니다.'); try { np2.focus(); } catch (e) {} return; }
        if (name === (rec.name || '') && d === (rec.dept || '') && !p1) { acctSetMsg(m2, '바뀐 내용이 없습니다.'); return; }
        if (name !== (rec.name || '') && !confirm('아이디를 「' + name + '」 로 바꿀까요?\n다음부터는 새 아이디로 로그인해야 합니다.')) return;
        sv.disabled = true; cl.disabled = true; acctSetMsg(m2, '저장 중...', true);
        C.saveMyAccount({ user: u, rec: rec, newName: name, newDept: d, newPw: p1, newPw2: p2, curPw: curPw, token: tok, keep: !!localStorage.getItem('church_user_keep') })
          .then(function (res) {
            close();
            alert(res.renamed
              ? '저장되었습니다.\n아이디가 「' + res.name + '」(으)로 바뀌었습니다. 다음부터는 새 아이디와 비밀번호로 로그인하세요.'
              : '저장되었습니다.');
            hubView();
          })
          .catch(function (e) {
            sv.disabled = false; cl.disabled = false;
            acctSetMsg(m2, e.message || String(e));
          });
      };
    }
  }
  C.accountView = accountView;

  C.membersView = membersView;
  C.collectBackup = function () {
    var P = [], out = {}, base = C.FB;
    ['kinder', 'elem'].forEach(function (d) { ['church_stu_', 'church_att_', 'church_absn_', 'church_off_', 'church_tal_', 'church_talset_', 'church_week_'].forEach(function (p) { P.push(p + d); }); });
    P.push('church_users', 'church_events', 'church_evatt', 'church_teachers', 'church_teacher_att', 'church_teacher_absn', 'church_teacher_off', 'church_curriculum', 'church_elem_week', 'church_notice', 'church_budget_system/state', 'church_budget_system/snapshots', 'church_budget_system_mid/state', 'church_budget_system_mid/snapshots');
    return Promise.all(P.map(function (p) {
      return fetch(base + '/' + p + '.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); }).then(function (v) { out[p] = v; });
    })).then(function () {
      Object.keys(out.church_users || {}).forEach(function (k) { var u = out.church_users[k]; if (u) { delete u.salt; delete u.hash; } });
      return out;
    });
  };
  // 관리자가 접속했을 때 오늘자 자동 백업이 없으면 DB의 church_backup/<날짜>에 저장하고 14일 지난 것은 삭제
  setTimeout(function () {
    var u = C.getUser && C.getUser(); if (!u || u.role !== 'admin') return;
    var d = new Date(), ds = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2), base = C.FB + '/church_backup';
    fetch(base + '.json?shallow=true&_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (keys) {
      keys = Object.keys(keys || {});
      if (keys.indexOf(ds) >= 0) return;
      return C.collectBackup().then(function (out) {
        return fetch(base + '/' + ds + '.json', { method: 'PUT', body: JSON.stringify({ at: Date.now(), data: out }) });
      }).then(function () {
        var old = new Date(d.getTime() - 14 * 86400000), os = old.getFullYear() + ('0' + (old.getMonth() + 1)).slice(-2) + ('0' + old.getDate()).slice(-2);
        keys.filter(function (k) { return k < os; }).forEach(function (k) { fetch(base + '/' + k + '.json', { method: 'DELETE' }); });
      });
    }).catch(function () {});
  }, 6000);
  // 변경 이력이 1500건을 넘으면 오래된 것부터 지워 1000건만 유지
  setTimeout(function () {
    var u = C.getUser && C.getUser(); if (!u || u.role !== 'admin') return;
    var base = C.FB + '/church_log';
    fetch(base + '.json?shallow=true&_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (m) {
      var ks = Object.keys(m || {}).sort();
      if (ks.length <= 1500) return;
      var b = {}; ks.slice(0, ks.length - 1000).forEach(function (k) { b[k] = null; });
      return fetch(base + '.json', { method: 'PATCH', body: JSON.stringify(b) });
    }).catch(function () {});
  }, 12000);
})();
