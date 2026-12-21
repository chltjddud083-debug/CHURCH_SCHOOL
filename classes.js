/* 반(클래스) 중심 데이터 모델 — 반 · 교사(tid) · 학생(cid) · 회원(tid)의 연결과 권한 계산
   · 화면(브라우저)과 마이그레이션 스크립트(Node)가 같은 함수를 쓰도록 DOM 없이 순수 계산만 담는다.
   · 반        church_classes/<cid> = { cid, dept, name, order, teacherTids: [], aliases: [] }
   · 교사      church_teachers/<tid> = { tid, dept, name, grade, phone, note, cids: [], classRoles: { cid: '정'|'부'|'보조'|'' } }   (tid = 기존 키)
   · 학생      church_stu_<dept>/<id> = { …, cid }                                        (담당 교사 이름은 저장하지 않는다)
   · 회원      church_users/<ukey> = { …, tid, role: owner|subadmin|teacher }
   역할 위계: owner(최성영 한 명) > subadmin(부관리자) > teacher(일반 교사) */
(function (root) {
  var C = root.CH || (root.CH = {});
  var LABEL = { kinder: '유치부', elem: '초등부' };
  var HONOR = /(선생님|선생|전도사님|전도사|목사님|목사|집사님|집사|권사님|권사|장로님|장로|수녀님|신부님|신부)$/;
  /* 반 이름이 아니라 직책으로 보이는 값 (반으로 만들지 않는다) */
  var ROLE_WORDS = /^(주임|부장|교무|보조|보조교사|전도사|목사|교사|담당|없음|미정|미지정|-|–|—)$/;
  var OWNER_NAME = '최성영';

  function str(v) { return String(v == null ? '' : v).trim(); }
  function deptOf(v) {
    var d = str(v);
    if (d === 'elem' || d === '초등부' || d === '초등') return 'elem';
    if (d === 'kinder' || d === '유치부' || d === '유치') return 'kinder';
    return '';
  }
  /* 이름 비교용: 공백 제거 + 뒤에 붙은 호칭(선생님·전도사 등) 제거 */
  function normName(n) { return str(n).replace(/\s+/g, '').replace(HONOR, ''); }
  function hash(s) {
    var h = 2166136261, t = String(s);
    for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24); }
    return (h >>> 0).toString(36);
  }
  function cidOf(dept, name) { return 'c' + (dept === 'elem' ? 'e' : 'k') + '_' + hash(dept + '|' + str(name)).slice(0, 7); }
  function stripDept(name) { return str(name).replace(/^(유치부|초등부|유치|초등)\s*/, ''); }
  /* 화면에 보이는 반 이름 — 부서 탭(초등부/유치부)이 이미 있으므로 부서 이름은 빼고 학년만 ('초등부 3학년' → '3학년') */
  function shortLabel(name) { return stripDept(name) || str(name); }
  function shortName(c) { return c ? shortLabel(c.name) : ''; }
  function shortNameOf(map, cid) { return shortLabel(nameOf(map, cid)); }
  /* '7세반(정)' · '5학년(여)' 의 괄호 표기만 뗀 값 */
  function baseGrade(g) { return str(g).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ''); }
  function classLike(g) {
    var s = str(g);
    if (!s || ROLE_WORDS.test(s)) return false;
    return /(학년|세반|반)/.test(s);
  }
  function orderOf(name) {
    var s = stripDept(name), m = /(\d+)/.exec(s);
    if (!m) return 900;
    var o = +m[1];
    if (/남/.test(s)) o += 0.2; else if (/여/.test(s)) o += 0.1;
    return o;
  }
  function sortClasses(a, b) {
    if (a.dept !== b.dept) return a.dept === 'kinder' ? -1 : 1;
    if (a.order !== b.order) return a.order - b.order;
    return str(a.name).localeCompare(str(b.name), 'ko', { numeric: true });
  }

  /* ---------- 반 ---------- */
  function norm(d) {
    var out = {};
    if (!d || typeof d !== 'object') return out;
    Object.keys(d).forEach(function (k) {
      if (k === '_init') return;
      var v = d[k];
      if (!v || typeof v !== 'object') return;
      var name = str(v.name) || str(v.label);
      var dept = deptOf(v.dept);
      if (!name || !dept) return;
      var cid = str(v.cid) || k;
      out[cid] = {
        cid: cid, dept: dept, name: name,
        order: (typeof v.order === 'number' && isFinite(v.order)) ? v.order : orderOf(name),
        teacherTids: Array.isArray(v.teacherTids) ? v.teacherTids.map(str).filter(Boolean) : [],
        aliases: Array.isArray(v.aliases) ? v.aliases.map(str).filter(Boolean) : []
      };
    });
    return out;
  }
  function list(map, dept) {
    return Object.keys(map || {}).map(function (k) { return map[k]; })
      .filter(function (c) { return c && (!dept || c.dept === dept); }).sort(sortClasses);
  }
  function nameOf(map, cid) { var c = (map || {})[cid]; return c ? c.name : ''; }
  /* 학년/반 글자 → 반(cid). ① 이름·별칭 정확 일치 ② 부서 이름만 뗀 값 ③ 괄호 표기만 뗀 값 */
  function matchGrade(map, dept, g) {
    var s = str(g);
    if (!s) return '';
    var cand = [];
    Object.keys(map || {}).forEach(function (cid) {
      var c = map[cid];
      if (!c || (dept && c.dept !== dept)) return;
      if (c.name === s || c.aliases.indexOf(s) >= 0) cand.push({ cid: cid, score: 0 });
      else if (stripDept(c.name) === s) cand.push({ cid: cid, score: 1 });
      else if (baseGrade(stripDept(c.name)) === baseGrade(s) && baseGrade(s)) cand.push({ cid: cid, score: 2 });
    });
    cand.sort(function (a, b) { return a.score - b.score; });
    return cand.length ? cand[0].cid : '';
  }
  /* 학생의 반: cid 가 살아 있으면 그것, 아니면 학년 글자로 찾는다(마이그레이션 전 데이터) */
  function ofStudent(map, s, dept) {
    if (!s) return '';
    if (s.cid && (map || {})[s.cid]) return s.cid;
    var d = dept || deptOf(s.dept);
    return matchGrade(map, d, s.grade);
  }
  /* 교사의 담당 반들: cids → (없으면) 담당 글자.
     담당 반을 명시적으로 관리한 교사(cids 배열이 있거나 cidsSet)는 cids 가 비면 그대로 '담당 반 없음'이다.
     예전 데이터(grade 글자만 있는 교사)만 grade 글자로 반을 찾는다 — 담당을 바꿔도 옛 반이 되살아나지 않게. */
  function teacherCids(map, t) {
    if (!t) return [];
    var out = [], explicit = Array.isArray(t.cids) || t.cidsSet === true;
    (Array.isArray(t.cids) ? t.cids : []).forEach(function (cid) { if ((map || {})[cid] && out.indexOf(cid) < 0) out.push(cid); });
    if (out.length) return out;
    if (explicit) return [];
    var cid = matchGrade(map, deptOf(t.dept), t.grade);
    return cid ? [cid] : [];
  }
  /* 반의 담당 교사 tid 목록 (교사의 담당 반을 기준으로 다시 계산) — 반의 teacherTids 를 맞출 때 쓴다 */
  function classTids(map, teachers, cid) {
    var out = [];
    Object.keys(teachers || {}).forEach(function (tid) {
      if (tid === '_init') return;
      var t = teachers[tid];
      if (!t || !t.name) return;
      if (teacherCids(map, t).indexOf(cid) >= 0 && out.indexOf(tid) < 0) out.push(tid);
    });
    return out;
  }
  /* 반의 담당 교사들 (반의 teacherTids 와 교사의 cids 어느 쪽으로 묶여 있어도 인정) */
  function teachersOf(map, teachers, cid) {
    var out = [], seen = {};
    var cls = (map || {})[cid];
    (cls && cls.teacherTids || []).forEach(function (tid) { if (teachers[tid] && !teachers[tid].deletedAt && !seen[tid]) { seen[tid] = 1; out.push({ tid: tid, t: teachers[tid] }); } });
    Object.keys(teachers || {}).forEach(function (tid) {
      if (tid === '_init' || seen[tid]) return;
      var t = teachers[tid]; if (!t || !t.name || t.deletedAt) return;
      if (teacherCids(map, t).indexOf(cid) >= 0) { seen[tid] = 1; out.push({ tid: tid, t: t }); }
    });
    return out;
  }
  function teacherNames(map, teachers, cid) {
    return teachersOf(map, teachers, cid).map(function (x) { return str(x.t.name); }).filter(Boolean);
  }
  /* ---------- 반별 정교사/부교사/보조교사 ----------
     저장값은 교사 레코드의 classRoles { cid: '정'|'부'|'보조' } 이고, '' 는 「미지정으로 정함」
     (옛 grade 글자의 (정)/(부) 표기가 되살아나지 않게 막는 표시)이다.
     저장값이 없으면 옛 grade 글자('5세반(정)'·'5세반 보조'·'보조교사' 등)에서 초기값을 이어받는다. */
  var CLASS_ROLES = ['정', '부', '보조'];
  function normClassRoles(v) {
    var out = {};
    if (!v || typeof v !== 'object') return out;
    Object.keys(v).forEach(function (cid) {
      var r = str(v[cid]);
      if (r === '' || CLASS_ROLES.indexOf(r) >= 0) out[cid] = r;
    });
    return out;
  }
  /* 옛 grade 글자에서 정/부/보조만 뽑는다 (직책 글자 주임·교무 등은 '' ) */
  function legacyRoleOf(t) {
    var g = str(t && t.grade);
    if (!g) return '';
    var m = /\((정|부|보조)(?:교사)?\)/.exec(g);
    if (m) return m[1];
    if (/보조/.test(g)) return '보조';                 /* '5세반 보조' · '보조교사' */
    m = /(?:^|\s)(정|부)(?:교사)?$/.exec(g);           /* '5세반 정' · '정교사' */
    return m ? m[1] : '';
  }
  /* 직책 글자(주임·교무 등) — 반 이름도 정/부/보조 표기도 아닌 grade 값만 */
  function titleOf(t) {
    var g = str(t && t.grade);
    if (!g || classLike(g)) return '';
    if (/^(정|부|보조)(교사)?$/.test(g)) return '';
    return g;
  }
  /* 이 교사가 이 반에서 정/부/보조 중 무엇인지 ('' = 미지정) */
  function classRoleOf(map, t, cid) {
    if (!t || !cid) return '';
    var roles = normClassRoles(t.classRoles);
    if (Object.prototype.hasOwnProperty.call(roles, cid)) return roles[cid];
    var legacy = legacyRoleOf(t);
    if (!legacy) return '';
    /* 옛 표기는 그 글자가 가리키는 반에만 붙인다. '보조교사'처럼 반 이름이 없는 표기는 담당 반 전체 */
    if (!classLike(t.grade)) return legacy;
    var matched = matchGrade(map, deptOf(t.dept), t.grade);
    return (!matched || matched === cid) ? legacy : '';
  }
  /* 반 표시값 — '5세반(정)' 처럼 반 이름 뒤 괄호로 정/부/보조를 붙인다 */
  function classLabelOf(map, t, cid) {
    var n = shortNameOf(map, cid);
    if (!n) return '';
    var r = classRoleOf(map, t, cid);
    return r ? n + '(' + r + ')' : n;
  }
  /* 교사의 담당 반 cid 목록 — 교사 cids 와 반의 teacherTids 어느 쪽으로 묶여 있어도 인정 (teachersOf 와 같은 기준) */
  function teacherClassIds(map, t, tid) {
    var out = teacherCids(map, t).slice();
    if (tid) Object.keys(map || {}).forEach(function (cid) {
      var c = map[cid];
      if (c && (c.teacherTids || []).indexOf(String(tid)) >= 0 && out.indexOf(cid) < 0) out.push(cid);
    });
    out.sort(function (a, b) { return sortClasses(map[a], map[b]); });
    return out;
  }
  function teacherClassLabels(map, t, tid) {
    var out = [];
    teacherClassIds(map, t, tid).forEach(function (cid) {
      var n = classLabelOf(map, t, cid);
      if (n && out.indexOf(n) < 0) out.push(n);
    });
    return out;
  }
  /* 담당 반이 바뀔 때 classRoles 에서 빠진 반의 선택값을 지운다 (남은 게 없으면 null — PATCH 로 삭제) */
  function pruneClassRoles(t, cids) {
    var roles = normClassRoles(t && t.classRoles), out = {};
    (cids || []).forEach(function (cid) {
      if (Object.prototype.hasOwnProperty.call(roles, cid)) out[cid] = roles[cid];
    });
    return Object.keys(out).length ? out : null;
  }
  /* 회원(tid)이 담당하는 반들. tid 가 없으면 빈 배열.
     교사 cids 와 반의 teacherTids 어느 쪽으로 묶여 있어도 담당으로 인정한다 (이름 기반 판정은 쓰지 않는다) */
  function myCids(map, teachers, u) {
    if (!u || !u.tid || !teachers || !teachers[u.tid]) return [];
    return teacherClassIds(map, teachers[u.tid], u.tid);
  }
  function teaches(map, teachers, u, s, dept) {
    var mine = myCids(map, teachers, u);
    if (!mine.length) return false;
    var cid = ofStudent(map, s, dept);
    return !!cid && mine.indexOf(cid) >= 0;
  }

  /* ---------- 역할 위계 ---------- */
  C.OWNER_NAME = C.OWNER_NAME || OWNER_NAME;
  C.normName = normName;
  function isOwnerRec(rec) {
    if (!rec) return false;
    var r = str(rec.role);
    if (r === 'owner') return true;
    return r === 'admin' && normName(rec.name) === normName(C.OWNER_NAME);
  }
  function roleOf(u) {
    if (!u) return '';
    if (isOwnerRec(u)) return 'owner';
    var r = str(u.role);
    if (r === 'admin' || r === 'subadmin') return 'subadmin';
    if (r === 'viewer') return 'viewer';
    return 'teacher';
  }
  function canAdmin(u) { var r = roleOf(u); return r === 'owner' || r === 'subadmin'; }
  /* 역할 변경 허용? (owner 계정 보호 · 부관리자 임명은 owner 만 · 부관리자는 일반 교사만) */
  function canSetRole(actor, target, next) {
    var a = roleOf(actor);
    if (a !== 'owner' && a !== 'subadmin') return false;
    if (next !== 'owner' && next !== 'subadmin' && next !== 'teacher' && next !== 'viewer') return false;
    if (isOwnerRec(target)) return false;      /* owner 계정의 역할은 아무도 못 바꾼다 */
    if (next === 'owner') return false;        /* owner 는 한 명뿐 */
    if (next === 'subadmin') return a === 'owner';
    if (a === 'owner') return true;
    return roleOf(target) === 'teacher';
  }
  /* 계정 관리(삭제·비번 재설정·부서·담당 반) 허용? */
  function canManageUser(actor, target) {
    var a = roleOf(actor);
    if (a !== 'owner' && a !== 'subadmin') return false;
    if (isOwnerRec(target)) return a === 'owner';
    if (a === 'owner') return true;
    return roleOf(target) === 'teacher';
  }
  /* 저장할 role 문자열 (기존 admin 값은 owner/subadmin 으로만 정리한다) */
  function roleValue(next) {
    return next === 'owner' ? 'owner' : next === 'subadmin' ? 'subadmin' : next === 'viewer' ? 'viewer' : 'teacher';
  }
  /* church_ok (Firebase 접근 허용 목록) 값 — 기존 문자열 방식 */
  function okValue(u) { return canAdmin(u) ? 'admin' : 'member'; }

  C.cls = {
    LABEL: LABEL, deptOf: deptOf, cidOf: cidOf, baseGrade: baseGrade, classLike: classLike, normName: normName,
    orderOf: orderOf, stripDept: stripDept, shortLabel: shortLabel, shortName: shortName, shortNameOf: shortNameOf, sortClasses: sortClasses,
    norm: norm, list: list, nameOf: nameOf, matchGrade: matchGrade,
    ofStudent: ofStudent, teacherCids: teacherCids, classTids: classTids, teachersOf: teachersOf, teacherNames: teacherNames,
    CLASS_ROLES: CLASS_ROLES, normClassRoles: normClassRoles, legacyRoleOf: legacyRoleOf, titleOf: titleOf,
    classRoleOf: classRoleOf, classLabelOf: classLabelOf, teacherClassIds: teacherClassIds,
    teacherClassLabels: teacherClassLabels, pruneClassRoles: pruneClassRoles,
    myCids: myCids, teaches: teaches,
    roleOf: roleOf, isOwnerRec: isOwnerRec, canAdmin: canAdmin, canSetRole: canSetRole,
    canManageUser: canManageUser, roleValue: roleValue, okValue: okValue
  };

  /* ---------- 기존 데이터 1회 마이그레이션 계획(드라이런) ----------
     data = { teachers, users, students: { kinder: {...}, elem: {...} } }
     → { classes, classList, teacherPatch, studentPatch, userPatch, rolePlan, mismatches, stats }
     이름이 정확히 맞지 않는 항목은 합치지 않고 mismatches 에 남긴다. */
  function planMigration(data, opts) {
    opts = opts || {};
    data = data || {};
    var teachers = data.teachers || {}, users = data.users || {}, students = data.students || {};
    var ownerName = opts.ownerName || C.OWNER_NAME;
    var mismatches = [], classes = {}, nameToCid = {};

    /* 1) 학생의 학년/반 글자 → 반 (학생이 실제로 있는 반이 기준) */
    ['kinder', 'elem'].forEach(function (div) {
      var map = students[div] || {};
      Object.keys(map).forEach(function (sid) {
        var s = map[sid] || {};
        if (!s.name) return;
        var g = str(s.grade);
        if (!g) { mismatches.push({ kind: 'student-no-grade', div: div, id: sid, name: s.name, detail: '학년/반 값이 없음' }); return; }
        if (!classLike(g)) { mismatches.push({ kind: 'student-bad-grade', div: div, id: sid, name: s.name, grade: g, detail: '반으로 만들 수 없는 학년 값' }); return; }
        var key = div + '|' + g;
        if (!nameToCid[key]) {
          var cid = cidOf(div, g);
          classes[cid] = { cid: cid, dept: div, name: LABEL[div] + ' ' + g, order: orderOf(g), teacherTids: [], aliases: [g] };
          nameToCid[key] = cid;
        }
      });
    });

    var allNames = {};
    Object.keys(teachers).forEach(function (tid) {
      if (tid === '_init') return;
      var t = teachers[tid];
      if (!t || !t.name) return;
      var n = normName(t.name);
      (allNames[n] = allNames[n] || []).push(tid);
    });

    /* 2) 교사 → 담당 반 */
    var teacherPatch = {};
    Object.keys(teachers).forEach(function (tid) {
      if (tid === '_init') return;
      var t = teachers[tid];
      if (!t || !t.name) return;
      var dept = deptOf(t.dept) || (/^te/i.test(tid) ? 'elem' : 'kinder');
      var cids = (Array.isArray(t.cids) ? t.cids : []).filter(function (cid) { return !!classes[cid]; });
      if (!cids.length) {
        var g = str(t.grade);
        if (classLike(g)) {
          var cid = nameToCid[dept + '|' + g] || '';
          if (!cid) {
            Object.keys(classes).forEach(function (k) {
              var c = classes[k];
              if (c.dept === dept && baseGrade(stripDept(c.name)) === baseGrade(g)) cid = cid || k;
            });
          }
          if (cid) cids = [cid];
          else mismatches.push({ kind: 'teacher-no-class', tid: tid, name: t.name, dept: dept, grade: g, detail: '같은 이름의 반이 없음' });
        } else {
          mismatches.push({ kind: 'teacher-role-label', tid: tid, name: t.name, dept: dept, grade: g, detail: '직책으로 보이는 값 — 담당 반 없음' });
        }
      }
      teacherPatch[tid] = { tid: tid, cids: cids };
      cids.forEach(function (cid) { if (classes[cid].teacherTids.indexOf(tid) < 0) classes[cid].teacherTids.push(tid); });
    });

    /* 3) 학생 → 반 + 담당 교사 이름 확인(정확히 맞지 않으면 보고만) */
    var studentPatch = {};
    ['kinder', 'elem'].forEach(function (div) {
      var map = students[div] || {};
      Object.keys(map).forEach(function (sid) {
        var s = map[sid] || {};
        if (!s.name) return;
        var g = str(s.grade);
        if (classLike(g)) {
          var cid = nameToCid[div + '|' + g] || '';
          if (cid) studentPatch['church_stu_' + div + '/' + sid] = { cid: cid };
        }
        var tn = str(s.teacher);
        if (!tn) return;
        /* '김로운(보조)' 처럼 괄호 표기가 붙은 이름은 괄호를 떼고 비교한다(합치지는 않는다) */
        var loose = function (x) { return normName(x).replace(/\([^)]*\)/g, ''); };
        var parts = tn.split(/[,·\/&、]+/).map(loose).filter(Boolean);
        var unknown = parts.filter(function (p) { return !allNames[p]; });
        if (unknown.length) mismatches.push({ kind: 'student-teacher-name', div: div, id: sid, name: s.name, teacher: tn, unknown: unknown, detail: '교사 명단에 없는 담당 교사 이름' });
        else if (!(parts.length === 1 && allNames[parts[0]])) mismatches.push({ kind: 'student-teacher-multi', div: div, id: sid, name: s.name, teacher: tn, detail: '담당 교사가 여러 명이거나 괄호 표기 — 반 기준으로 대체' });
      });
    });

    /* 4) 회원 → 교사(tid) 연결 + 역할 정리 */
    var userPatch = {}, rolePlan = {};
    Object.keys(users).forEach(function (uid) {
      var u = users[uid] || {};
      var n = normName(u.name);
      var hits = allNames[n] || [];
      if (u.tid && teachers[u.tid]) userPatch[uid] = { tid: u.tid };
      else if (hits.length === 1) userPatch[uid] = { tid: hits[0] };
      else if (hits.length > 1) mismatches.push({ kind: 'user-teacher-multi', user: uid, name: u.name, tids: hits, detail: '동명이인 교사 — 직접 지정 필요' });
      else mismatches.push({ kind: 'user-no-teacher', user: uid, name: u.name, detail: '교사 명단에 같은 이름이 없음' });
      var cur = str(u.role);
      var next = cur === 'owner' ? 'owner'
        : cur === 'admin' ? (normName(u.name) === normName(ownerName) ? 'owner' : 'subadmin')
          : cur === 'subadmin' ? 'subadmin' : 'teacher';
      rolePlan[uid] = { name: u.name, from: cur || '(없음)', to: next };
    });

    var classList = Object.keys(classes).map(function (k) { return classes[k]; }).sort(sortClasses);
    /* 보기 좋게: 반마다 담당 교사 이름도 붙여 준다 (고유번호(tid)는 화면에 쓰지 않으므로 이름이 없으면 빈 값) */
    classList.forEach(function (c) {
      c.teacherNames = c.teacherTids.map(function (tid) { var t = teachers[tid]; return t && t.name ? String(t.name) : ''; }).filter(Boolean);
    });
    return {
      classes: classes, classList: classList,
      teacherPatch: teacherPatch, studentPatch: studentPatch, userPatch: userPatch, rolePlan: rolePlan,
      mismatches: mismatches,
      stats: {
        classes: classList.length,
        kinder: classList.filter(function (c) { return c.dept === 'kinder'; }).length,
        elem: classList.filter(function (c) { return c.dept === 'elem'; }).length,
        students: Object.keys(studentPatch).length,
        teachers: Object.keys(teacherPatch).filter(function (tid) { return teacherPatch[tid].cids.length; }).length,
        teachersNoClass: Object.keys(teacherPatch).filter(function (tid) { return !teacherPatch[tid].cids.length; }).length,
        users: Object.keys(userPatch).length
      }
    };
  }
  C.planMigration = planMigration;
  C.cls.planMigration = planMigration;
})(typeof window !== 'undefined' ? window : globalThis);
