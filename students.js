/* 학생관리 - 출석현황/출석체크, 달란트 지급, 달란트 현황, 학생 명단 (유치부·초등부 각각 따로 저장) */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var NAMES = { kinder: '유치부', elem: '초등부' };
  var CATS = {
    kinder: [['att', '출석'], ['stone', '머릿돌'], ['verse', '암송'], ['offer', '헌금'], ['morning', '아침미션'], ['song', '체조'], ['etc', '기타']],
    elem: [['att', '출석'], ['stone', '머릿돌'], ['verse', '암송'], ['offer', '헌금'], ['morning', '아침미션'], ['song', '노래로외우는성경'], ['etc', '기타']]
  };
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return fmt(d); }
  function sundayOf(s) { var d = parse(s), dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow + 6); return fmt(d); }
  function nice(s) { var d = parse(s); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DOW[d.getDay()] + ')'; }
  function short(s) { var d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function req(path, method, body) {
    return fetch(C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : ''), {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
  }
  function ageOf(b) { if (!b) return ''; var d = parse(b), n = new Date(), a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return isNaN(a) ? '' : a; }

  C.studentsView = function (body, user, div) {
    var canEdit = C.featEdit(user, 'student');
    var SP = 'church_stu_' + div, AP = 'church_att_' + div, RP = 'church_absn_' + div, OP = 'church_off_' + div, TP = 'church_tal_' + div;
    var TS = 'church_talset_' + div, cats = CATS[div].map(function (x) { return { k: x[0], n: x[1], v: 1 }; });
    var stu = {}, att = {}, tal = {}, rsn = {}, off = {};
    var wk = sundayOf(fmt(new Date())), tab = 'att', fGrade = '', fTeacher = '', cMode = 'q', cYear = new Date().getFullYear(), cQ = Math.floor(new Date().getMonth() / 3) + 1, showSet = false, selId = '', bulkOpen = false;

    body.appendChild(el('div', '', '학생관리 · ' + NAMES[div], 'ch-h2'));
    var tabs = el('div', '', undefined, 'ch-stu-tabs');
    var brief = el('div', '', undefined, 'ch-stu-brief');
    var filt = el('div', 'display:flex;flex-direction:column;gap:6px;margin-bottom:8px;');
    var main = el('div', '', '불러오는 중...');
    body.appendChild(tabs); body.appendChild(brief); body.appendChild(filt); body.appendChild(main);

    function load() {
      Promise.all([req(SP, 'GET'), req(AP, 'GET'), req(TP, 'GET'), req(TS, 'GET'), req(RP, 'GET'), req(OP, 'GET')]).then(function (r) {
        stu = r[0] || {}; att = r[1] || {}; tal = r[2] || {}; rsn = r[4] || {}; off = r[5] || {}; snapSet = JSON.stringify([r[3] || null, r[4] || null, r[5] || null]);
        cats = parseCats(r[3]);
        draw();
      }).catch(function (e) { main.textContent = '불러오기 실패: ' + e.message; });
    }
    function allIds() { return Object.keys(stu).filter(function (id) { return stu[id] && stu[id].name; }); }
    // 달란트 항목 설정: v 가 빈칸(또는 숫자 아님)이면 지급할 때 직접 입력하는 '임의' 항목으로 본다.
    function parseCats(list) {
      if (!list || !list.length) return cats;
      return list.filter(function (c) { return c && c.k && c.n; }).map(function (c) {
        var v = c.v;
        if (v === '' || v == null) v = null;
        else { v = Number(v); v = isFinite(v) ? Math.trunc(v) : null; }
        return { k: c.k, n: c.n, v: v };
      });
    }
    function sortAge(a, b) {
      var x = stu[a], y = stu[b];
      if (x.birth && y.birth) { if (x.birth !== y.birth) return x.birth < y.birth ? -1 : 1; }
      else if (x.birth || y.birth) return x.birth ? -1 : 1;
      return String(x.name).localeCompare(String(y.name), 'ko');
    }
    function visible() {
      return allIds().filter(function (id) {
        return (!fGrade || stu[id].grade === fGrade) && (!fTeacher || stu[id].teacher === fTeacher);
      }).sort(function (a, b) {
        var ga = stu[a].grade || '', gb = stu[b].grade || '';
        if (ga !== gb) { if (!ga) return 1; if (!gb) return -1; return ga.localeCompare(gb, 'ko', { numeric: true }); }
        return String(stu[a].name).localeCompare(String(stu[b].name), 'ko');
      });
    }
    function away(id, w) { var l = stu[id] && stu[id].lta; return !!l && w >= l; }
    function groups(ids) {
      var out = [], idx = {};
      ids.forEach(function (id) { var g = stu[id].grade || '학년 미지정'; if (!(g in idx)) { idx[g] = out.length; out.push({ g: g, ids: [] }); } out[idx[g]].ids.push(id); });
      return out;
    }
    function tHead(ids) {
      var o = {}; (ids || []).forEach(function (id) { if (stu[id].teacher) o[stu[id].teacher] = 1; });
      return Object.keys(o);
    }
    /* 반(학년) 머리: 🏫 반 · 담임 이름(작은 선생님) (n명) */
    function gHead(g, n, onAdd, ids) {
      var h = el('div', 'margin:10px 0 6px;padding:4px 10px;background:var(--d-head,#e0e7ff);color:var(--d-head-ink,#3730a3);font-weight:700;border-radius:8px;font-size:13px;display:flex;align-items:center;gap:8px;');
      var lb = el('span', 'flex:1;');
      lb.appendChild(document.createTextNode('🏫 ' + g));
      var tn = tHead(ids);
      if (tn.length) {
        lb.appendChild(document.createTextNode(' · '));
        tn.forEach(function (nm, i) { if (i) lb.appendChild(document.createTextNode(', ')); lb.appendChild(C.nameEl(nm)); });
      }
      lb.appendChild(document.createTextNode(' (' + n + '명)'));
      h.appendChild(lb);
      if (onAdd) { var b = el('button', 'white-space:nowrap;', '+ 학생 추가', 'ch-btn sm'); b.type = 'button'; b.onclick = onAdd; h.appendChild(b); }
      return h;
    }
    function uniq(k) { var o = {}; allIds().forEach(function (id) { if (stu[id][k]) o[stu[id][k]] = 1; }); return Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'ko', { numeric: true }); }); }

    function drawTabs() {
      tabs.textContent = '';
      [['att', '✅', '출석체크'], ['tal', '🪙', '달란트 지급'], ['rank', '🏆', '달란트 현황'], ['roster', '👥', '학생 명단']].forEach(function (t) {
        var b = el('button', '', undefined, 'ch-btn' + (tab === t[0] ? ' primary' : '')); b.type = 'button'; b.title = t[2];
        b.appendChild(el('span', '', t[1], 'ic'));
        b.appendChild(el('span', '', t[2], 'tx'));
        b.onclick = function () { tab = t[0]; if (tab !== 'roster') bulkOpen = false; draw(); };
        tabs.appendChild(b);
      });
    }
    /* 이번 주 생일 · 3주 이상 결석 — 요약 바 (첫 화면에서 뜯어온 내용) */
    function weekBirthdays() {
      var d = new Date(), mk = fmt(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))), out = [];
      allIds().forEach(function (id) {
        var s = stu[id].birth; if (!s) return;
        var p = String(s).split('-'); if (p.length < 3) return;
        for (var i = 0; i < 7; i++) {
          var k = addDays(mk, i), dd = parse(k);
          if (dd.getMonth() + 1 === +p[1] && dd.getDate() === +p[2]) { out.push({ id: id, d: k, md: (+p[1]) + '/' + (+p[2]) }); break; }
        }
      });
      return out.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    }
    function absentNow() {
      var s0 = sundayOf(fmt(new Date()));
      return allIds().filter(function (id) { return !away(id, s0); })
        .map(function (id) { return { id: id, n: absentWeeks(id, s0) }; })
        .filter(function (x) { return x.n >= 3; }).sort(function (a, b) { return b.n - a.n; });
    }
    function briefChip(cls, label, items) {
      var c = el('div', '', undefined, 'ch-brief ' + cls);
      c.appendChild(el('span', '', label, 'lb'));
      if (!items.length) c.appendChild(el('span', '', '없음', 'none'));
      items.forEach(function (it) {
        var b = el('button', '', it.text, 'who'); b.type = 'button'; b.title = '학생 정보 보기';
        b.onclick = function () { showStu(it.id); };
        c.appendChild(b);
      });
      return c;
    }
    function drawBrief() {
      brief.textContent = '';
      if (!allIds().length) return;
      brief.appendChild(briefChip('bd', '🎂 이번 주 생일', weekBirthdays().map(function (x) { return { id: x.id, text: stu[x.id].name + ' ' + x.md }; })));
      brief.appendChild(briefChip('ab', '❗ 3주 이상 결석', absentNow().map(function (x) { return { id: x.id, text: stu[x.id].name + ' ' + x.n + '주' }; })));
    }
    function sel(label, vals, cur, set) {
      var s = el('select', 'flex:1 1 0;min-width:0;height:32px;margin:0;padding:0 6px;font-size:13px;', undefined, 'ch-input');
      var o = el('option', '', label); o.value = ''; s.appendChild(o);
      vals.forEach(function (v) { var x = el('option', '', v); x.value = v; s.appendChild(x); });
      s.value = cur; s.onchange = function () { set(s.value); draw(); };
      return s;
    }
    function drawFilter() {
      filt.textContent = '';
      var fa = el('div', 'display:grid;grid-template-columns:1fr 1fr;gap:6px;min-width:0;'); filt.appendChild(fa);
      var fnav = el('div', '', undefined, 'ch-stu-nav'); fnav.style.display = ((tab === 'att' || tab === 'tal') ? 'flex' : 'none'); filt.appendChild(fnav);
      var fadd = filt.appendChild.bind(fa);
      fadd(sel('전체 반(학년)', uniq('grade'), fGrade, function (v) { fGrade = v; }));
      fadd(sel('전체 교사', uniq('teacher'), fTeacher, function (v) { fTeacher = v; }));
      if (tab === 'att' || tab === 'tal') {
        var p = el('button', '', '◀', 'ch-btn sm'); p.type = 'button'; p.title = '이전 주'; p.onclick = function () { wk = addDays(wk, -7); draw(); };
        var d = el('input', 'height:32px;margin:0;padding:0 6px;font-size:13px;', undefined, 'ch-input'); d.type = 'date'; d.value = wk; d.style.minWidth = '0';
        d.onchange = function () { if (d.value) { wk = sundayOf(d.value); draw(); } };
        var n = el('button', '', '▶', 'ch-btn sm'); n.type = 'button'; n.title = '다음 주'; n.onclick = function () { wk = addDays(wk, 7); draw(); };
        var t = el('button', '', '이번 주', 'ch-btn sm'); t.type = 'button'; t.onclick = function () { wk = sundayOf(fmt(new Date())); draw(); };
        [p, d, n, t].forEach(function (x) { x.style.height = '32px'; x.style.margin = '0'; x.style.minHeight = '0'; x.style.flex = x === d ? '1 1 auto' : '0 0 auto'; x.style.minWidth = x === d ? '0' : ''; fnav.appendChild(x); });
      }
    }
    function draw() { drawTabs(); drawBrief(); drawFilter(); main.textContent = ''; ({ att: drawAtt, tal: drawTal, rank: drawRank, roster: drawRoster })[tab](); }

    function bars(items, max, color, onclick, h) {
      var wrap = el('div', 'display:flex;align-items:flex-end;gap:4px;height:' + (h || 110) + 'px;padding:6px 0;overflow-x:auto;');
      items.forEach(function (it) {
        var col = el('div', 'flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;cursor:' + (onclick ? 'pointer' : 'default') + ';');
        col.appendChild(el('div', 'font-size:11px;font-weight:700;color:#334155;', String(it.v)));
        col.appendChild(el('div', 'width:70%;border-radius:4px 4px 0 0;background:' + (it.cur ? 'var(--d-bar-now,#1d4ed8)' : color) + ';height:' + (max ? Math.max(2, it.v / max * 100 * ((h || 110) - 36) / 100) : 2) + 'px;'));
        col.appendChild(el('div', 'font-size:9px;color:#64748b;margin-top:2px;white-space:nowrap;', it.l));
        if (onclick) col.onclick = function () { onclick(it); };
        wrap.appendChild(col);
      });
      return wrap;
    }
    function hbar(label, v, max, text, color) {
      var r = el('div', 'display:flex;align-items:center;gap:8px;margin:3px 0;font-size:13px;');
      r.appendChild(el('span', 'width:90px;flex-shrink:0;', label));
      var o = el('div', 'flex:1;height:14px;background:var(--d-track,#e2e8f0);border-radius:7px;overflow:hidden;');
      o.appendChild(el('div', 'height:100%;background:' + (color || 'var(--d-fill,#16a34a)') + ';width:' + (max > 0 ? Math.max(0, Math.min(100, Math.round(v / max * 100))) : 0) + '%;'));
      r.appendChild(o); r.appendChild(el('span', 'width:80px;text-align:right;font-weight:700;', text));
      return r;
    }
    function section(title, right) {
      var b = el('div', 'background:var(--d-tint,#f8fbff);border:1px solid var(--d-edge,#bfdbfe);border-left:4px solid var(--d-line,#3b82f6);border-radius:10px;padding:10px 8px;margin-bottom:10px;');
      var h = el('div', 'display:flex;align-items:center;gap:6px;margin-bottom:6px;');
      h.appendChild(el('div', 'font-weight:700;color:var(--d-ink,#1e3a8a);flex:1;min-width:0;', title));
      if (right) h.appendChild(right);
      b.appendChild(h); return b;
    }

    function dl(name, rows) {
      var t = '\ufeff' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' }));
      a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    function csvBtn(label, fn) { var b = el('button', '', label, 'ch-btn sm'); b.type = 'button'; b.onclick = fn; return b; }
    function absentWeeks(id, w) {
      w = w || wk;
      var ws = Object.keys(att).filter(function (s) { return s <= w && !off[s] && att[s] && Object.keys(att[s]).length; }).sort().reverse(), n = 0;
      for (var i = 0; i < ws.length; i++) { if (att[ws[i]][id]) break; n++; }
      return n;
    }
    function telLinks(p) {
      var wrap = el('span'), num = String(p || '').replace(/[^0-9+]/g, '');
      wrap.appendChild(document.createTextNode(p + ' '));
      if (num) {
        var a = el('a', 'margin-right:6px;white-space:nowrap;', '📞 전화'); a.href = 'tel:' + num;
        var m = el('a', 'white-space:nowrap;', '💬 문자'); m.href = 'sms:' + num;
        wrap.appendChild(a); wrap.appendChild(m);
      }
      return wrap;
    }

    /* ---- 학생 개인 출석 달력 / 연간 통계 ---- */
    function overlay(w) {
      var ov = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);z-index:100001;display:flex;align-items:center;justify-content:center;padding:10px;');
      var bx = el('div', 'background:#fff;border-radius:14px;max-width:' + w + 'px;width:100%;max-height:92vh;overflow:auto;padding:14px;box-sizing:border-box;');
      ov.appendChild(bx);
      var api = { ov: ov, bx: bx, close: function () { if (window.MH) window.MH.close(ov); if (ov.parentNode) ov.remove(); } };
      ov.onclick = function (e) { if (e.target === ov) api.close(); };
      document.body.appendChild(ov);
      if (window.MH) window.MH.open(ov, api.close);   /* 뒤로가기 → 이 창만 닫힘 */
      return api;
    }
    function recWeeks() { return Object.keys(att).filter(function (s) { return !off[s] && att[s] && Object.keys(att[s]).length; }).sort(); }
    // 올해 출석 기록이 있는 (제외일 아닌) 주를 한 번도 빠지지 않았으면 개근 중인 주 수, 아니면 0
    function streak(id) {
      var ys = wk.slice(0, 4), ws = recWeeks().filter(function (k) { return k <= wk && k.slice(0, 4) === ys && !away(id, k); });
      if (ws.length < 2) return 0;
      for (var i = 0; i < ws.length; i++) if (!att[ws[i]][id]) return 0;
      return ws.length;
    }
    function showStu(id) {
      var s = stu[id], o = overlay(560), bx = o.bx, cm = new Date(); cm.setDate(1);
      function paint() {
        bx.textContent = '';
        var hd = el('div', 'display:flex;align-items:center;gap:8px;');
        hd.appendChild(el('b', 'flex:1;font-size:18px;', s.name + (ageOf(s.birth) !== '' ? ' (만 ' + ageOf(s.birth) + '세)' : '')));
        var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { o.close(); }; hd.appendChild(cl);
        bx.appendChild(hd);
        var sub = el('div', 'font-size:13px;color:#64748b;margin:2px 0 6px;');
        if (s.grade) sub.appendChild(document.createTextNode(s.grade));
        if (s.grade && s.teacher && !C.blankName(s.teacher)) sub.appendChild(document.createTextNode(' · '));
        if (s.teacher && !C.blankName(s.teacher)) sub.appendChild(C.nameEl(s.teacher));
        bx.appendChild(sub);
        var ph = s.gphone || s.phone; if (ph) { var pr = el('div', 'margin-bottom:6px;'); pr.appendChild(telLinks(ph)); bx.appendChild(pr); }
        var rw = recWeeks().filter(function (k) { return !away(id, k); }), yr = cm.getFullYear();
        var py = rw.filter(function (k) { return k.slice(0, 4) === String(yr); }), pp = py.filter(function (k) { return att[k][id]; }).length;
        var ab = absentWeeks(id);
        bx.appendChild(el('div', 'font-size:13px;margin-bottom:6px;', yr + '년 출석 ' + pp + '/' + py.length + '회' + (py.length ? ' (' + Math.round(pp / py.length * 100) + '%)' : '') + (ab >= 3 ? '  ❗ ' + ab + '주 연속 결석' : '')));
        if (s.lta) bx.appendChild(el('div', 'font-size:12px;color:#b45309;', '💤 장기 결석 ' + s.lta + '부터'));
        var nv = el('div', 'display:flex;align-items:center;justify-content:space-between;margin:6px 0;');
        var pv = el('button', '', '◀', 'ch-btn sm'), nx = el('button', '', '▶', 'ch-btn sm'); pv.type = nx.type = 'button';
        pv.onclick = function () { cm.setFullYear(cm.getFullYear() - 1); paint(); }; nx.onclick = function () { cm.setFullYear(cm.getFullYear() + 1); paint(); };
        nv.appendChild(pv); nv.appendChild(el('b', '', cm.getFullYear() + '년 (일요일만)')); nv.appendChild(nx); bx.appendChild(nv);
        var notes = [], yg = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;');
        for (var mo = 0; mo < 12; mo++) {
          var mc = el('div', 'border:1px solid #e2e8f0;border-radius:8px;padding:4px 6px;');
          mc.appendChild(el('div', 'font-size:12px;font-weight:700;color:#475569;margin-bottom:3px;', (mo + 1) + '월'));
          var mr = el('div', 'display:flex;gap:3px;flex-wrap:wrap;');
          var lastD = new Date(cm.getFullYear(), mo + 1, 0).getDate();
          for (var d = 1; d <= lastD; d++) {
            var dt = new Date(cm.getFullYear(), mo, d); if (dt.getDay() !== 0) continue;
            var k = fmt(dt), mark = '', bg = '#fff', bd = '#e2e8f0', rec = att[k] && Object.keys(att[k]).length;
            if (off[k]) { mark = '🚫'; bg = '#f1f5f9'; if (off[k] !== true) notes.push(short(k) + ' 제외: ' + off[k]); }
            else if (away(id, k)) { mark = '💤'; bg = '#f1f5f9'; }
            else if (att[k] && att[k][id]) { mark = '✅'; bg = '#f0fdf4'; bd = '#16a34a'; }
            else if (rec) { mark = '❌'; bg = '#fef2f2'; bd = '#fca5a5'; var r = (rsn[k] || {})[id]; if (r) notes.push(short(k) + ' ' + r); }
            var c = el('div', 'width:26px;height:36px;border:1px solid ' + bd + ';background:' + bg + ';border-radius:5px;font-size:10px;color:#64748b;text-align:center;box-sizing:border-box;padding-top:1px;');
            c.appendChild(el('div', '', String(d))); c.appendChild(el('div', 'font-size:13px;line-height:1.1;', mark));
            mr.appendChild(c);
          }
          mc.appendChild(mr); yg.appendChild(mc);
        }
        bx.appendChild(yg);
        bx.appendChild(el('div', 'font-size:11px;color:#94a3b8;margin-top:6px;', '✅ 출석 · ❌ 불참 · 💤 장기결석 · 🚫 제외'));
        if (notes.length) bx.appendChild(el('div', 'margin-top:6px;font-size:12px;color:#b45309;white-space:pre-wrap;', '불참/제외 사유\n' + notes.join('\n')));
      }
      paint();
    }
    function showReport(year) {
      var o = overlay(720), bx = o.bx, ys = String(year);
      var wks = recWeeks().filter(function (k) { return k.slice(0, 4) === ys; });
      var ids = allIds().sort(function (a, b) { return (stu[a].grade || '').localeCompare(stu[b].grade || '', 'ko', { numeric: true }) || sortAge(a, b); });
      var rows = ids.map(function (id) {
        var el2 = wks.filter(function (k) { return !away(id, k); }), p = el2.filter(function (k) { return att[k][id]; }).length, t = 0;
        Object.keys(tal).forEach(function (k) { if (k.slice(0, 4) === ys) cats.forEach(function (c) { t += tv(k, id, c.k); }); });
        return { id: id, n: el2.length, p: p, rate: el2.length ? p / el2.length : 0, t: t };
      });
      var hd = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:8px;');
      hd.appendChild(el('b', 'flex:1;font-size:18px;', '📊 ' + year + '년 ' + NAMES[div] + ' 통계 리포트'));
      var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { o.close(); }; hd.appendChild(cl); bx.appendChild(hd);
      if (!wks.length) { bx.appendChild(el('div', 'color:#94a3b8;padding:10px;', '이 해의 출석 기록이 없습니다.')); return; }
      var sums = wks.map(function (k) { return ids.filter(function (id) { return att[k][id] && !away(id, k); }).length; });
      var tot = sums.reduce(function (a, b) { return a + b; }, 0), mxI = sums.indexOf(Math.max.apply(null, sums)), mnI = sums.indexOf(Math.min.apply(null, sums));
      var sec = section('요약');
      sec.appendChild(el('div', 'font-size:13px;line-height:1.7;white-space:pre-wrap;', '출석 체크한 주일 ' + wks.length + '회 · 주일 평균 ' + (tot / wks.length).toFixed(1) + '명\n최다 ' + sums[mxI] + '명 (' + short(wks[mxI]) + ') · 최소 ' + sums[mnI] + '명 (' + short(wks[mnI]) + ')\n달란트 총 지급 ' + rows.reduce(function (a, r) { return a + r.t; }, 0) + '개'));
      bx.appendChild(sec);
      var full = rows.filter(function (r) { return r.n >= 1 && r.p === r.n; });
      var s2 = section('🏅 개근 (' + full.length + '명)');
      s2.appendChild(el('div', 'font-size:13px;', full.length ? full.map(function (r) { return stu[r.id].name; }).join(', ') : '없음')); bx.appendChild(s2);
      var tp = rows.slice().sort(function (a, b) { return b.p - a.p || b.t - a.t; }).slice(0, 5), tt = rows.slice().sort(function (a, b) { return b.t - a.t; }).slice(0, 5);
      var s3 = section('🏆 출석 TOP5 / 달란트 TOP5');
      s3.appendChild(el('div', 'font-size:13px;line-height:1.7;white-space:pre-wrap;', '출석: ' + tp.map(function (r, i) { return (i + 1) + '. ' + stu[r.id].name + ' ' + r.p + '회'; }).join(' · ') + '\n달란트: ' + tt.map(function (r, i) { return (i + 1) + '. ' + stu[r.id].name + ' ' + r.t + '개'; }).join(' · '))); bx.appendChild(s3);
      var tb = el('table', 'width:100%;border-collapse:collapse;font-size:13px;'), th = 'border:1px solid #cbd5e1;padding:4px 6px;background:var(--d-head,#e0e7ff);', td = 'border:1px solid #e2e8f0;padding:4px 6px;';
      var hr = el('tr'); ['이름', '학년/반', '출석', '출석률', '달란트'].forEach(function (h) { hr.appendChild(el('th', th, h)); }); tb.appendChild(hr);
      rows.forEach(function (r) {
        var tr = el('tr'); [stu[r.id].name, stu[r.id].grade || '', r.p + '/' + r.n, Math.round(r.rate * 100) + '%', r.t].forEach(function (v) { tr.appendChild(el('td', td, String(v))); }); tb.appendChild(tr);
      });
      var tw = el('div', 'overflow:auto;margin-top:8px;'); tw.appendChild(tb); bx.appendChild(tw);
      var dlb = csvBtn('⬇ 통계 CSV', function () {
        dl(NAMES[div] + '_통계_' + year + '.csv', [['이름', '학년/반', '담당 교사', '출석 횟수', '대상 주일', '출석률(%)', '개근', '달란트']].concat(rows.map(function (r) { return [stu[r.id].name, stu[r.id].grade || '', stu[r.id].teacher || '', r.p, r.n, Math.round(r.rate * 100), r.n >= 1 && r.p === r.n ? 'O' : '', r.t]; })));
      });
      dlb.style.marginTop = '10px'; bx.appendChild(dlb);
    }
    /* ---- 출석 ---- */
    function setAtt(id, on) {
      if (!canEdit) return;
      var p = AP + '/' + wk + '/' + id;
      (att[wk] = att[wk] || {});
      if (on) { att[wk][id] = true; if ((rsn[wk] || {})[id]) { delete rsn[wk][id]; req(RP + '/' + wk + '/' + id, 'DELETE').catch(function () {}); } } else delete att[wk][id];
      draw();
      (on ? req(p, 'PUT', true) : req(p, 'DELETE')).catch(function (e) { alert('저장 실패: ' + e.message); load(); });
    }
    function drawAtt() {
      var allV = visible(), ids = allV.filter(function (id) { return !away(id, wk); }), cur = att[wk] || {};
      var pres = ids.filter(function (id) { return cur[id]; }).length;
      var top = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px;align-items:stretch;margin-bottom:12px;'); main.appendChild(top);
      var topL = el('div', 'display:flex;flex-direction:column;gap:12px;'); top.appendChild(topL);
      var sum = section('📅 ' + nice(wk) + ' 출석'); sum.style.marginBottom = '0';
      sum.appendChild(el('div', 'font-size:22px;font-weight:800;color:var(--d-ink2,#1d4ed8);', pres + ' / ' + ids.length + '명 (' + (ids.length ? Math.round(pres / ids.length * 100) : 0) + '%)'));
      if (canEdit && ids.length) {
        var bt = el('div', 'margin-top:8px;display:flex;gap:6px;', undefined, 'ch-att-acts');
        var all = el('button', '', '전원 출석', 'ch-btn sm'); all.type = 'button';
        all.onclick = function () {
          var body2 = {}; (att[wk] = att[wk] || {});
          ids.forEach(function (id) { att[wk][id] = true; body2[id] = true; });
          draw(); req(AP + '/' + wk, 'PATCH', body2).catch(function (e) { alert('저장 실패: ' + e.message); load(); });
        };
        var none = el('button', '', '출석 초기화', 'ch-btn sm danger'); none.type = 'button';
        none.onclick = function () {
          if (!confirm('이 주의 (현재 보이는) 출석을 모두 해제할까요?')) return;
          var b2 = {}; ids.forEach(function (id) { if (cur[id]) { delete cur[id]; b2[id] = null; } });
          draw(); req(AP + '/' + wk, 'PATCH', b2).catch(function (e) { alert('저장 실패: ' + e.message); load(); });
        };
        var ob2 = el('button', '', off[wk] ? '🚫 제외일 해제' : '🚫 출석 제외일', 'ch-btn sm'); ob2.type = 'button';
        ob2.title = '명절·행사 등으로 출석을 안 하는 주일 (개근·결석 계산에서 제외)';
        ob2.onclick = function () {
          if (off[wk]) {
            if (!confirm('이 주일의 출석 제외 지정을 해제할까요?')) return;
            delete off[wk]; draw(); req(OP + '/' + wk, 'DELETE').catch(function (e) { alert('저장 실패: ' + e.message); load(); });
          } else {
            var why = prompt('출석을 안 하는 이유 (예: 설날, 추석, 수련회)', ''); if (why === null) return;
            off[wk] = why.trim() || true; draw(); req(OP + '/' + wk, 'PUT', off[wk]).catch(function (e) { alert('저장 실패: ' + e.message); load(); });
          }
        };
        bt.appendChild(all); bt.appendChild(none); bt.appendChild(ob2); sum.appendChild(bt);
      }
      if (off[wk]) sum.appendChild(el('div', 'margin-top:6px;padding:6px 10px;background:#f1f5f9;border-radius:8px;font-size:13px;color:#475569;', '🚫 출석 제외일' + (off[wk] !== true ? ' · ' + off[wk] : '') + ' (개근·결석 계산에서 제외됩니다)'));
      topL.appendChild(sum);

      var g1 = section('📈 출석 인원 그래프'); g1.style.marginBottom = '0';
      var ctl = el('div', 'display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:space-between;margin-bottom:6px;');
      var seg = el('div', 'display:flex;gap:6px;white-space:nowrap;'), pg = el('div', 'display:flex;gap:6px;align-items:center;justify-content:flex-end;');
      [['q', '분기별'], ['y', '연별']].forEach(function (m) {
        var b = el('button', '', m[1], 'ch-btn sm' + (cMode === m[0] ? ' primary' : '')); b.type = 'button';
        b.onclick = function () { cMode = m[0]; draw(); }; seg.appendChild(b);
      });
      var pv = el('button', '', '◀', 'ch-btn sm'); pv.type = 'button';
      var nx = el('button', '', '▶', 'ch-btn sm'); nx.type = 'button';
      pv.onclick = function () { if (cMode === 'y') cYear--; else if (--cQ < 1) { cQ = 4; cYear--; } draw(); };
      nx.onclick = function () { if (cMode === 'y') cYear++; else if (++cQ > 4) { cQ = 1; cYear++; } draw(); };
      ctl.appendChild(seg); ctl.appendChild(pg);
      pg.appendChild(pv);
      pg.appendChild(el('b', 'min-width:120px;text-align:center;font-size:13px;white-space:nowrap;', cMode === 'y' ? cYear + '년' : cYear + '년 ' + cQ + '분기 (' + ((cQ - 1) * 3 + 1) + '~' + (cQ * 3) + '월)'));
      pg.appendChild(nx);
      g1.appendChild(ctl);
      function cntOn(s) { return ids.filter(function (id) { return (att[s] || {})[id] && !away(id, s); }).length; }
      var items = [], mx = 1, d0, d1;
      if (cMode === 'y') {
        for (var m = 0; m < 12; m++) items.push({ l: (m + 1) + '월', v: 0 });
        d0 = new Date(cYear, 0, 1); d1 = new Date(cYear, 11, 31);
      } else { d0 = new Date(cYear, (cQ - 1) * 3, 1); d1 = new Date(cYear, cQ * 3, 0); }
      for (var d = new Date(d0); d <= d1; d.setDate(d.getDate() + 1)) {
        if (d.getDay() !== 0) continue;
        var ss = fmt(d), cn = cntOn(ss);
        if (cMode === 'y') items[d.getMonth()].v += cn; else items.push({ l: short(ss), v: cn, cur: ss === wk });
      }
      items.forEach(function (it) { mx = Math.max(mx, it.v); });
      g1.appendChild(bars(items, mx, cMode === 'y' ? 'var(--d-bar-year,#86efac)' : 'var(--d-bar,#93c5fd)', null));
      g1.appendChild(el('div', 'font-size:11px;color:#64748b;', cMode === 'y' ? '월별 합계' : '주일별 출석 인원'));
      g1.appendChild(csvBtn('⬇ ' + cYear + '년 출석 엑셀(CSV)', function () {
        var sun = [], d = new Date(cYear, 0, 1); while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
        for (; d.getFullYear() === cYear; d.setDate(d.getDate() + 7)) sun.push(fmt(d));
        var rows = [['이름', '학년/반', '담당 교사'].concat(sun.map(short), ['출석 합계'])];
        allIds().sort(function (a, b) { return (stu[a].grade || '').localeCompare(stu[b].grade || '', 'ko', { numeric: true }) || sortAge(a, b); }).forEach(function (id) {
          var n = 0, r = [stu[id].name, stu[id].grade || '', stu[id].teacher || ''];
          sun.forEach(function (s) { var on = att[s] && att[s][id]; if (on) n++; r.push(on ? 'O' : ''); });
          rows.push(r.concat(n));
        });
        dl(NAMES[div] + '_출석_' + cYear + '.csv', rows);
      }));
      var rb = csvBtn('📊 ' + cYear + '년 통계 리포트', function () { showReport(cYear); }); rb.style.marginLeft = '6px'; g1.appendChild(rb);
      top.appendChild(g1);
      var gk = ids.map(function (id) { return { id: id, n: streak(id) }; }).filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; });
      if (gk.length) {
        var gb = section('🏅 개근 중 (' + wk.slice(0, 4) + '년 · ' + gk.length + '명)');
        var gc = el('div', 'display:flex;flex-wrap:wrap;gap:6px;'); gb.appendChild(gc);
        gk.forEach(function (x) { gc.appendChild(el('span', 'padding:4px 10px;background:#fef9c3;border:1px solid #fde047;border-radius:999px;font-size:13px;', '🏅 ' + stu[x.id].name + ' ' + x.n + '주')); });
        main.appendChild(gb);
      }
      var ab = ids.map(function (id) { return { id: id, n: absentWeeks(id) }; }).filter(function (x) { return x.n >= 3; }).sort(function (a, b) { return b.n - a.n; });
      if (ab.length) {
        var ob = section('⚠ 장기 결석 (3주 이상 연속 · ' + ab.length + '명)');
        var og = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:8px;'); ob.appendChild(og);
        ab.forEach(function (x) {
          var s = stu[x.id], c = el('div', 'padding:8px 10px;background:#fff7ed;border:1px solid #fdba74;border-radius:8px;font-size:13px;');
          c.appendChild(el('b', '', s.name)); c.appendChild(el('span', 'color:#c2410c;margin-left:6px;', x.n + '주 연속 결석'));
          var sub = el('div', 'color:#64748b;');
          if (s.grade) sub.appendChild(document.createTextNode(s.grade));
          if (s.grade && s.teacher && !C.blankName(s.teacher)) sub.appendChild(document.createTextNode(' · '));
          if (s.teacher && !C.blankName(s.teacher)) sub.appendChild(C.nameEl(s.teacher));
          c.appendChild(sub);
          var ph = s.gphone || s.phone;
          if (ph) { var pr = el('div'); pr.appendChild(telLinks(ph)); c.appendChild(pr); }
          og.appendChild(c);
        });
        main.appendChild(ob);
      }

      var grades = uniq('grade');
      if (grades.length) {
        var g2 = section('🏫 반(학년)별 출석률 · ' + short(wk)); g2.style.marginBottom = '0'; g2.style.flex = '1';
        grades.forEach(function (g) {
          var m = allIds().filter(function (id) { return stu[id].grade === g && !away(id, wk); }), p = m.filter(function (id) { return cur[id]; }).length;
          g2.appendChild(hbar(g, p, m.length, p + '/' + m.length + ' (' + (m.length ? Math.round(p / m.length * 100) : 0) + '%)'));
        });
        topL.appendChild(g2);
      }

      var lst = section('📝 출석체크');
      if (!ids.length) lst.appendChild(el('div', 'color:#94a3b8;padding:10px;', allIds().length ? '조건에 맞는 학생이 없습니다.' : '등록된 학생이 없습니다. "학생 명단" 탭에서 학생을 추가하세요.'));
      var total = Object.keys(att).filter(function (s) { return s <= wk; });
      groups(ids).forEach(function (grp) { lst.appendChild(gHead(grp.g, grp.ids.length, null, grp.ids)); var gg = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:6px;'); lst.appendChild(gg); grp.ids.forEach(function (id) {
        var s = stu[id], stk = streak(id), on = !!cur[id], cnt = total.filter(function (d) { return att[d] && att[d][id]; }).length, abw = on ? 0 : absentWeeks(id);
        var row = el('div', 'display:flex;align-items:center;gap:6px;padding:6px 8px;margin-bottom:6px;border-radius:10px;border:2px solid ' + (on ? '#16a34a' : abw >= 3 ? '#f97316' : '#e2e8f0') + ';background:' + (on ? '#f0fdf4' : '#fff') + ';cursor:' + (canEdit ? 'pointer' : 'default') + ';');
        row.appendChild(el('div', 'font-size:18px;width:22px;text-align:center;', on ? '✅' : '⬜'));
        var info = el('div', 'flex:1;min-width:0;');
        info.appendChild(el('div', 'font-weight:700;font-size:14px;', (abw >= 3 ? '❗' : '') + (stk ? '🏅' : '') + s.name + (ageOf(s.birth) !== '' ? ' (만 ' + ageOf(s.birth) + '세)' : '')));
        info.appendChild(el('div', 'font-size:12.5px;color:#64748b;', '누적 ' + cnt + '회' + (abw >= 3 ? ' · ' + abw + '주 결석' : '') + (stk ? ' · 개근중 ' + stk + '주' : '')));
        row.appendChild(info);
        var cbt = el('button', 'flex:0 0 auto;border:0;background:transparent;font-size:16px;padding:0 2px;cursor:pointer;', '📅'); cbt.type = 'button'; cbt.title = '개인 출석 달력';
        cbt.onclick = function (ev) { ev.stopPropagation(); showStu(id); }; row.appendChild(cbt);
        row.onclick = function () { setAtt(id, !on); };
        row.style.marginBottom = '0';
        var cell = el('div'); cell.appendChild(row);
        if (!on) {
          var rs = ((rsn[wk] || {})[id]) || '';
          if (canEdit) {
            var ri = el('input', 'width:100%;margin:2px 0 0;box-sizing:border-box;height:24px;min-height:0;padding:0 6px;font-size:12px;border-radius:6px;', undefined, 'ch-input'); ri.placeholder = '비고(사유)'; ri.value = rs;
            ri.onclick = function (e) { e.stopPropagation(); };
            ri.onchange = function () {
              var v = ri.value.trim(); rsn[wk] = rsn[wk] || {};
              if (v) rsn[wk][id] = v; else delete rsn[wk][id];
              (v ? req(RP + '/' + wk + '/' + id, 'PUT', v) : req(RP + '/' + wk + '/' + id, 'DELETE')).catch(function (e) { alert('저장 실패: ' + e.message); load(); });
            };
            cell.appendChild(ri);
          } else if (rs) cell.appendChild(el('div', 'font-size:11px;color:#b45309;margin:1px 4px;', '비고: ' + rs));
        }
        gg.appendChild(cell);
      }); });
      var awayList = allV.filter(function (id) { return away(id, wk); });
      if (awayList.length) lst.appendChild(el('div', 'margin-top:10px;font-size:12px;color:#b45309;', '💤 장기 결석 제외 ' + awayList.length + '명: ' + awayList.map(function (id) { return stu[id].name + '(' + stu[id].lta + '~)'; }).join(', ')));
      main.appendChild(lst);
    }

    /* ---- 달란트 지급 ---- */
    // 항목 설정값: ''(빈칸) 또는 숫자가 아닌 값은 '임의 지급'(null)으로 본다.
    function catNum(v) { if (v === '' || v == null) return null; var n = Number(v); return isFinite(n) ? Math.trunc(n) : null; }
    function intOr(v) { var t = String(v == null ? '' : v).trim(); if (!t) return ''; var n = Number(t); return isFinite(n) ? Math.trunc(n) : ''; }
    function tv(s, id, k) { return Number(((tal[s] || {})[id] || {})[k]) || 0; }
    function setTal(id, k, v) {
      var p = TP + '/' + wk + '/' + id + '/' + k;
      tal[wk] = tal[wk] || {}; tal[wk][id] = tal[wk][id] || {};
      if (v === '' || v === 0 || v == null) delete tal[wk][id][k]; else tal[wk][id][k] = v;
      (v === '' || v === 0 || v == null ? req(p, 'DELETE') : req(p, 'PUT', v)).catch(function (e) { alert('저장 실패: ' + e.message); load(); });
    }
    function saveCats(list) {
      cats = list;
      // 서버에는 빈칸을 ''로 보낸다 (빈칸 = 임의 지급 항목)
      return req(TS, 'PUT', list.map(function (c) { return { k: c.k, n: c.n, v: c.v == null ? '' : c.v }; }));
    }
    function drawSettings(box) {
      var wrap = el('div', 'background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px;margin-bottom:8px;');
      wrap.appendChild(el('div', 'font-weight:700;margin-bottom:6px;font-size:13px;', '⚙ 달란트 항목 설정'));
      var rows = cats.map(function (c) { return { k: c.k, n: c.n, v: c.v }; }), list = el('div');
      function paint() {
        list.textContent = '';
        rows.forEach(function (r, i) {
          var row = el('div', 'display:flex;gap:6px;align-items:center;margin-bottom:4px;');
          var n = el('input', 'flex:1;min-width:0;max-width:180px;height:32px;margin:0;padding:0 8px;font-size:13px;', undefined, 'ch-input'); n.value = r.n; n.placeholder = '항목 이름'; n.oninput = function () { r.n = n.value; };
          var v = el('input', 'width:62px;height:32px;margin:0;padding:0 4px;font-size:13px;text-align:center;', undefined, 'ch-input');
          v.type = 'number'; v.step = '1'; v.inputMode = 'numeric'; v.value = r.v == null ? '' : r.v; v.placeholder = '빈칸';
          v.title = '빈칸이면 지급할 때 직접 입력 (마이너스 가능)';
          v.oninput = function () { r.v = catNum(v.value); };
          var x = el('button', '', '✕', 'ch-btn sm danger'); x.type = 'button'; x.style.minHeight = '32px'; x.onclick = function () { rows.splice(i, 1); paint(); };
          row.appendChild(n); row.appendChild(v); row.appendChild(el('span', 'font-size:11px;color:#92400e;white-space:nowrap;', '개')); row.appendChild(x); list.appendChild(row);
        });
      }
      paint(); wrap.appendChild(list);
      var act = el('div', 'display:flex;gap:6px;margin-top:6px;');
      var add = el('button', '', '+ 항목 추가', 'ch-btn sm'); add.type = 'button';
      add.onclick = function () { rows.push({ k: 'c' + Date.now().toString(36), n: '', v: 1 }); paint(); };
      var ok = el('button', '', '저장', 'ch-btn sm primary'); ok.type = 'button';
      ok.onclick = function () {
        var clean = rows.filter(function (r) { return String(r.n).trim(); }).map(function (r) { return { k: r.k, n: String(r.n).trim(), v: r.v == null ? null : r.v }; });
        if (!clean.length) { alert('항목이 최소 하나는 있어야 합니다.'); return; }
        saveCats(clean).then(function () { showSet = false, selId = ''; draw(); }).catch(function (e) { alert('저장 실패: ' + e.message); });
      };
      var cl = el('button', '', '닫기', 'ch-btn sm'); cl.type = 'button'; cl.onclick = function () { showSet = false, selId = ''; draw(); };
      act.appendChild(add); act.appendChild(ok); act.appendChild(cl); wrap.appendChild(act);
      box.appendChild(wrap);
    }
    function drawTal() {
      var ids = visible();
      var st = null;
      if (canEdit) {
        st = el('button', '', '⚙ 항목 설정', 'ch-btn sm'); st.type = 'button'; st.title = '달란트 기준·항목 설정';
        st.onclick = function () { showSet = !showSet; draw(); };
      }
      var box = section('🪙 달란트 지급' + (canEdit ? '' : ' (보기 전용)'), st);
      if (showSet && canEdit) drawSettings(box);
      if (!ids.length) box.appendChild(el('div', 'color:#94a3b8;padding:10px;', '표시할 학생이 없습니다.'));
      else {
        var wrap = el('div', 'overflow-x:auto;');
        var t = el('table', '', undefined, 'ch-tal');
        /* 모바일(≤480px)에서는 머리글을 짧은 이름으로 줄여 390px 폭에 표 전체가 한눈에 들어오게 한다 */
        var SHORTN = { att: '출석', stone: '머릿돌', verse: '암송', offer: '헌금', morning: '아침', song: '노래', etc: '기타' };
        function catHead(c) {
          var full = c.k === 'etc' || c.v == null ? c.n + (c.k === 'etc' ? '' : ' (±)') : c.n + ' (' + c.v + ')';
          var sh = SHORTN[c.k] || String(c.n).slice(0, 4);
          if (c.k !== 'etc' && c.v == null) sh += '±';
          var th = el('th', '', undefined, 'cath');
          th.title = full;
          th.appendChild(el('span', '', full, 'h-full'));
          th.appendChild(el('span', '', sh, 'h-short'));
          return th;
        }
        var hr = el('tr'); hr.appendChild(el('th', '', '이름', 'nmh'));
        cats.forEach(function (c) { hr.appendChild(catHead(c)); });
        hr.appendChild(el('th', '', '합계', 'svh')); hr.appendChild(el('th', '', '비고', 'nth'));
        t.appendChild(hr);
        var colSum = {}, grand = 0, ncol = cats.length + 3;
        groups(ids).forEach(function (grp) {
          var gr = el('tr', '', undefined, 'grp'), gtd = el('td');
          gtd.appendChild(document.createTextNode(grp.g));
          var gtn = tHead(grp.ids);
          if (gtn.length) {
            gtd.appendChild(document.createTextNode(' · '));
            gtn.forEach(function (nm, i) { if (i) gtd.appendChild(document.createTextNode(', ')); gtd.appendChild(C.nameEl(nm)); });
          }
          gtd.appendChild(document.createTextNode(' (' + grp.ids.length + '명)'));
          gtd.colSpan = ncol; gr.appendChild(gtd); t.appendChild(gr);
          grp.ids.forEach(function (id) {
            var r = el('tr'), sum = 0;
            var nm = el('td', '', stu[id].name, 'nm'); nm.title = stu[id].name; r.appendChild(nm);
            cats.forEach(function (c) {
              var td = el('td', '', undefined, 'c'), v = tv(wk, id, c.k);
              sum += v; colSum[c.k] = (colSum[c.k] || 0) + v;
              if (c.k === 'etc' || c.v == null) {
                var ei = el('input', '', undefined, 'ch-input num'); ei.type = 'number'; ei.step = '1'; ei.inputMode = 'numeric';
                ei.value = v ? String(v) : ''; ei.disabled = !canEdit; ei.placeholder = '±';
                ei.title = '직접 입력 (마이너스 가능)';
                ei.onchange = function () { setTal(id, c.k, intOr(ei.value)); draw(); };
                td.appendChild(ei); r.appendChild(td); return;
              }
              var bt = el('button', '', v ? String(v) : '·', 'aw' + (v ? ' on' : ''));
              bt.type = 'button'; bt.disabled = !canEdit;
              bt.title = c.n + ' ' + (v ? '취소' : c.v + '개 지급');
              bt.onclick = function () { setTal(id, c.k, v ? 0 : c.v); draw(); };
              td.appendChild(bt); r.appendChild(td);
            });
            grand += sum;
            r.appendChild(el('td', '', String(sum), 'sv'));
            var nt = el('td', '', undefined, 'ntc');
            var ni = el('input', '', undefined, 'ch-input nt'); ni.value = ((tal[wk] || {})[id] || {}).note || ''; ni.placeholder = '비고'; ni.disabled = !canEdit;
            ni.onchange = function () { setTal(id, 'note', ni.value.trim()); };
            nt.appendChild(ni); r.appendChild(nt);
            t.appendChild(r);
          });
        });
        var fr = el('tr'); fr.appendChild(el('td', '', '합계', 'sf stick'));
        cats.forEach(function (c) { fr.appendChild(el('td', '', String(colSum[c.k] || 0), 'sf')); });
        fr.appendChild(el('td', '', String(grand), 'sf total'));
        fr.appendChild(el('td', '', undefined, 'sf'));
        t.appendChild(fr); wrap.appendChild(t); box.appendChild(wrap);
      }
      main.appendChild(box);
    }
    /* ---- 달란트 현황 ---- */
    function drawRank() {
      main.appendChild(csvBtn('⬇ 달란트 현황 엑셀(CSV)', function () {
        var rows = [['이름', '학년/반', '담당 교사'].concat(cats.map(function (c) { return c.n; }), ['합계'])];
        allIds().sort(function (a, b) { return (stu[a].grade || '').localeCompare(stu[b].grade || '', 'ko', { numeric: true }) || sortAge(a, b); }).forEach(function (id) {
          var tot = 0, r = [stu[id].name, stu[id].grade || '', stu[id].teacher || ''];
          cats.forEach(function (c) { var v = 0; Object.keys(tal).forEach(function (s) { v += tv(s, id, c.k); }); tot += v; r.push(v); });
          rows.push(r.concat(tot));
        });
        dl(NAMES[div] + '_달란트현황.csv', rows);
      }));
      var ids = visible();
      var rows = ids.map(function (id) {
        var by = {}, tot = 0;
        cats.forEach(function (c) { by[c.k] = 0; });
        Object.keys(tal).forEach(function (s) { cats.forEach(function (c) { var v = tv(s, id, c.k); by[c.k] += v; tot += v; }); });
        return { id: id, by: by, tot: tot };
      }).sort(function (a, b) { return b.tot - a.tot || sortAge(a.id, b.id); });
      var rk = 0, prev = null;
      rows.forEach(function (r, i) { if (r.tot !== prev) { rk = i + 1; prev = r.tot; } r.rank = rk; });
      var total = rows.reduce(function (s, r) { return s + r.tot; }, 0), mx = rows.length ? rows[0].tot : 0;
      var thisWeek = ids.reduce(function (s, id) { return s + cats.reduce(function (a, c) { return a + tv(wk, id, c.k); }, 0); }, 0);

      var sum = section('🪙 달란트 총 현황 (' + (fGrade || fTeacher ? '선택한 조건' : NAMES[div] + ' 전체') + ')');
      sum.appendChild(el('div', 'font-size:22px;font-weight:800;color:#b45309;', '총 ' + total + '개'));
      sum.appendChild(el('div', 'font-size:13px;color:#64748b;', '학생 ' + rows.length + '명 · 1인 평균 ' + (rows.length ? (total / rows.length).toFixed(1) : 0) + '개 · ' + nice(wk) + ' 지급 ' + thisWeek + '개'));
      main.appendChild(sum);

      var selRow = rows.filter(function (r) { return r.id === selId; })[0]; if (!selRow) selId = '';
      var g = section(selRow ? '📊 ' + stu[selId].name + ' 개인 누적 지급량 (총 ' + selRow.tot + '개)' : '📊 항목별 누적 지급량 (전체)');
      if (selRow) { var xb = el('button', 'margin-bottom:8px;', '✕ 선택 해제 (전체 보기)', 'ch-btn sm'); xb.type = 'button'; xb.onclick = function () { selId = ''; draw(); }; g.appendChild(xb); }
      var cmax = 0, cs = cats.map(function (c) { var v = (selRow ? [selRow] : rows).reduce(function (s, r) { return s + r.by[c.k]; }, 0); cmax = Math.max(cmax, v); return { l: c.n, v: v }; });
      cs.forEach(function (c) { g.appendChild(hbar(c.l, c.v, cmax, c.v + '개', '#f59e0b')); });
      main.appendChild(g);

      var rkBox = section('🏆 순위 (많이 받은 순)');
      if (!rows.length) rkBox.appendChild(el('div', 'color:#94a3b8;padding:10px;', '표시할 학생이 없습니다.'));
      rows.forEach(function (r) {
        var row = el('div', 'padding:8px 6px;border-bottom:1px solid #e2e8f0;cursor:pointer;border-radius:8px;' + (r.id === selId ? 'background:#fef3c7;' : ''));
        row.onclick = function () { selId = selId === r.id ? '' : r.id; draw(); window.scrollTo(0, 0); };
        var top = el('div', 'display:flex;align-items:center;gap:8px;');
        top.appendChild(el('span', 'width:34px;font-weight:800;font-size:15px;color:' + (r.rank <= 3 ? '#b45309' : '#64748b') + ';', r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank + '위'));
        top.appendChild(el('b', 'flex:1;', stu[r.id].name + (stu[r.id].grade ? ' · ' + stu[r.id].grade : '')));
        top.appendChild(el('span', 'font-weight:800;color:#b45309;', r.tot + '개'));
        row.appendChild(top);
        var o = el('div', 'height:8px;background:#e2e8f0;border-radius:4px;margin:4px 0;overflow:hidden;');
        o.appendChild(el('div', 'height:100%;background:#f59e0b;width:' + (mx > 0 ? Math.max(0, Math.min(100, Math.round(r.tot / mx * 100))) : 0) + '%;')); row.appendChild(o);
        row.appendChild(el('div', 'font-size:11px;color:#64748b;', cats.map(function (c) { return c.n + ' ' + r.by[c.k]; }).join(' · ')));
        rkBox.appendChild(row);
      });
      main.appendChild(rkBox);
    }

    /* ---- 학생 명단 ---- */
    function drawRoster() {
      var ids = visible();
      if (canEdit) {
        var ab = el('button', '', '+ 학생 추가', 'ch-btn primary'); ab.type = 'button'; ab.style.marginBottom = '10px';
        ab.onclick = function () { form(null, { grade: fGrade, teacher: fTeacher }); };
        var tbar = el('div', '', undefined, 'ch-roster-bar');
        ab.style.marginBottom = '0'; ab.style.gridColumn = '1';
        tbar.appendChild(ab);
        var pr2 = csvBtn('🎓 학년 올리기', function () { promote(); }); pr2.style.gridColumn = '2'; tbar.appendChild(pr2);
        var bk2 = csvBtn('📋 엑셀 일괄 등록', function () { bulkOpen = true; draw(); }); bk2.className += ' wide'; bk2.title = '아래 학생 명단 전체가 표에 들어가고, 표에서 고친 내용이 명단과 바로 연동됩니다'; tbar.appendChild(bk2);
        main.appendChild(tbar);
      }
      var formBox = el('div'); main.appendChild(formBox);
      var fb = el('div'); main.appendChild(fb);
      if (canEdit && bulkOpen) bulk();
      function bulk() {
        fb.textContent = '';
        var box = el('div', '', undefined, 'ch-form');
        var hd = el('div', 'display:flex;align-items:center;gap:8px;margin-bottom:4px;');
        hd.appendChild(el('b', 'flex:1;min-width:0;', '📋 학생 명단 표 (일괄 등록 · 수정)'));
        var xb = el('button', '', '닫기', 'ch-btn sm'); xb.type = 'button';
        xb.onclick = function () { bulkOpen = false; fb.textContent = ''; };
        hd.appendChild(xb); box.appendChild(hd);
        box.appendChild(el('div', 'font-size:12px;color:#64748b;line-height:1.45;margin-bottom:6px;white-space:pre-line;',
          '아래 명단의 학생이 모두 표에 들어 있습니다. 표에서 고치고 「저장」을 누르면 같은 학생이 그대로 수정되고 아래 명단에도 바로 반영됩니다.\n' +
          '새 학생은 맨 아래 노란 빈 줄에 입력하거나, 엑셀에서 복사해 붙여넣으세요. 기존 학생의 이름을 지우고 저장하면 확인 후 삭제됩니다.'));
        var cols = ['학년/반', '이름', '담당 교사', '생년월일', '본인 연락처', '보호자 연락처', '장기결석 시작일', '특이사항'];
        var ids0 = visible();
        var init = ids0.map(function (id) {
          var s = stu[id];
          return { id: id, values: [s.grade || '', s.name || '', s.teacher || '', s.birth || '', s.phone || '', s.gphone || '', s.lta || '', String(s.note || '').replace(/\r?\n/g, ' ')] };
        });
        var g = C.makeGrid(cols, init.length + 5, init, { freeze: 2 });
        g.el.firstChild.classList.add('stu', 'stu-bulk');
        var blanks = g.trs().filter(function (tr) { return !tr.getAttribute('data-sid'); });
        if (blanks.length) {
          var ph = ['예: 1학년', '예: 홍길동', '예: 담당 교사', '2018-05-03', '010-0000-0000', '010-0000-0000', 'YYYY-MM-DD', '특이사항'];
          [].forEach.call(blanks[0].cells, function (td, i) { if (ph[i]) td.firstChild.placeholder = ph[i]; });
        }
        box.appendChild(g.el);
        box.appendChild(el('div', 'font-size:12px;color:#64748b;margin-top:6px;',
          '기존 학생 ' + init.length + '명 · 노란 줄은 새 학생 칸입니다. 엑셀에서 복사한 표는 칸을 고르고 붙여넣기(Ctrl+V)하면 여러 줄이 한 번에 들어갑니다.'));
        var act = el('div', 'margin-top:10px;', undefined, 'ch-actions');
        var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
        act.appendChild(g.add); act.appendChild(sv); box.appendChild(act);
        fb.appendChild(box);
        function normDate(v) {
          v = String(v == null ? '' : v).trim();
          if (!v) return '';
          var m = /^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\.?$/.exec(v) || /^(\d{4})(\d{2})(\d{2})$/.exec(v);
          if (!m) return v;
          var y = +m[1], mo = +m[2], d = +m[3], dt = new Date(y, mo - 1, d);
          if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return v;
          return y + '-' + pad(mo) + '-' + pad(d);
        }
        function dateOk(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(parse(v).getTime()); }
        sv.onclick = function () {
          var patch = {}, adds = [], mods = [], dels = [], skipped = 0, noname = 0, bad = [], now = Date.now(), nn = 0;
          var dup = {};
          allIds().forEach(function (id) { dup[(stu[id].grade || '') + '|' + stu[id].name] = 1; });
          g.trs().forEach(function (tr, ri) {
            var v = [].map.call(tr.cells, function (td) { return td.firstChild.value.trim(); });
            var id = tr.getAttribute('data-sid') || '';
            if (id) {
              var s = stu[id]; if (!s) return;
              var oldKey = (s.grade || '') + '|' + s.name;
              if (!v[1]) { if (dup[oldKey]) delete dup[oldKey]; dels.push({ id: id, name: s.name }); return; }
              var nb = normDate(v[3]), nl = normDate(v[6]);
              if (nb !== String(s.birth || '') && nb && !dateOk(nb)) bad.push((ri + 1) + '행 ' + v[1] + ' 생년월일');
              if (nl !== String(s.lta || '') && nl && !dateOk(nl)) bad.push((ri + 1) + '행 ' + v[1] + ' 장기결석 시작일');
              var nv = { grade: v[0], name: v[1], teacher: v[2], birth: nb, phone: v[4], gphone: v[5], lta: nl, note: v[7] };
              var upd = {};
              ['grade', 'name', 'teacher', 'birth', 'phone', 'gphone', 'lta', 'note'].forEach(function (k) {
                var old = String(s[k] == null ? '' : s[k]).replace(/\r?\n/g, ' ');
                if (nv[k] !== old) upd[k] = nv[k];
              });
              if (v[4] !== String(s.phone || '')) upd.hasPhone = !!v[4];
              if (Object.keys(upd).length) {
                Object.keys(upd).forEach(function (k) { patch[id + '/' + k] = upd[k] === '' ? null : upd[k]; });
                patch[id + '/updatedBy'] = user.name; patch[id + '/updatedAt'] = now;
                mods.push({ id: id, upd: upd });
              }
              if (dup[oldKey]) delete dup[oldKey];
              dup[v[0] + '|' + v[1]] = 1;
              return;
            }
            if (!v.some(Boolean)) return;
            if (!v[1]) { noname++; return; }
            var key = v[0] + '|' + v[1];
            if (dup[key]) { skipped++; return; }
            var nb2 = normDate(v[3]), nl2 = normDate(v[6]);
            if (nb2 && !dateOk(nb2)) bad.push((ri + 1) + '행 ' + v[1] + ' 생년월일');
            if (nl2 && !dateOk(nl2)) bad.push((ri + 1) + '행 ' + v[1] + ' 장기결석 시작일');
            dup[key] = 1;
            var nid = now.toString(36) + (nn++).toString(36) + Math.random().toString(36).slice(2, 6);
            var rec = { name: v[1], grade: v[0], teacher: v[2], birth: nb2, phone: v[4], gphone: v[5], note: v[7], hasPhone: !!v[4], updatedBy: user.name, updatedAt: now };
            if (nl2) rec.lta = nl2;
            patch[nid] = rec; adds.push({ id: nid, rec: rec });
          });
          if (bad.length) { alert('날짜 형식이 올바르지 않습니다 (YYYY-MM-DD로 적어 주세요).\n- ' + bad.join('\n- ')); return; }
          if (!adds.length && !mods.length && !dels.length) {
            alert('바꾼 내용이 없습니다.' + (skipped ? '\n(이미 같은 학년·이름이 있어 건너뛴 새 줄 ' + skipped + '개)' : '') + (noname ? '\n(이름이 비어 건너뛴 새 줄 ' + noname + '개)' : ''));
            return;
          }
          if (dels.length && !confirm('이름을 비운 기존 학생 ' + dels.length + '명을 삭제할까요?\n- ' + dels.map(function (d) { return d.name; }).join('\n- ') + '\n\n취소하면 아무것도 저장하지 않습니다.')) return;
          sv.disabled = true;
          var first = Object.keys(patch).length ? req(SP, 'PATCH', patch) : Promise.resolve();
          first.then(function () {
            return Promise.all(dels.map(function (d) { return req(SP + '/' + d.id, 'DELETE'); }));
          }).then(function () {
            adds.forEach(function (a) { stu[a.id] = a.rec; });
            mods.forEach(function (m) {
              var s = stu[m.id];
              Object.keys(m.upd).forEach(function (k) {
                var val = m.upd[k];
                if (val === '' || val === null) delete s[k]; else s[k] = val;
              });
              s.updatedBy = user.name; s.updatedAt = now;
            });
            dels.forEach(function (d) { delete stu[d.id]; });
            draw();
            alert('저장했습니다.' + (mods.length ? ' 수정 ' + mods.length + '명' : '') + (adds.length ? ' · 새로 등록 ' + adds.length + '명' : '') + (dels.length ? ' · 삭제 ' + dels.length + '명' : '') +
              (skipped ? '\n(이미 같은 학년·이름이 있어 건너뛴 새 줄 ' + skipped + '개)' : '') + (noname ? '\n(이름이 비어 건너뛴 새 줄 ' + noname + '개)' : ''));
          }).catch(function (e) { sv.disabled = false; alert('저장 실패: ' + e.message); load(); });
        };
      }
      function promote() {
        var patch = {}, up = 0, grad = 0;
        allIds().forEach(function (id) {
          var m = /^(\d+)학년$/.exec(stu[id].grade || '');
          if (!m) return;
          var n = +m[1];
          if (div === 'elem' && n >= 6) { patch[id + '/grade'] = '졸업'; grad++; } else { patch[id + '/grade'] = (n + 1) + '학년'; up++; }
        });
        if (!up && !grad) { alert('"1학년", "2학년" 형식의 학년을 가진 학생이 없습니다.'); return; }
        if (!confirm('"N학년" 형식의 학생 ' + (up + grad) + '명의 학년을 한 단계 올립니다.' + (grad ? '\n초등부 6학년 ' + grad + '명은 "졸업"으로 바뀝니다.' : '') + '\n(반 이름 등 다른 형식은 그대로 둡니다) 진행할까요?')) return;
        req(SP, 'PATCH', patch).then(function () {
          Object.keys(patch).forEach(function (k) { stu[k.split('/')[0]].grade = patch[k]; }); draw();
        }).catch(function (e) { alert('학년 올리기 실패: ' + e.message); });
      }
      main.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin-bottom:6px;', '총 ' + ids.length + '명'));
      if (!ids.length) main.appendChild(el('div', 'color:#94a3b8;padding:10px;', '등록된 학생이 없습니다.'));
      groups(ids).forEach(function (grp) { main.appendChild(gHead(grp.g, grp.ids.length, canEdit ? function () { form(null, { grade: grp.g === '학년 미지정' ? '' : grp.g }); } : null, grp.ids)); var rg = el('div', '', undefined, 'ch-stu-grid'); main.appendChild(rg); grp.ids.forEach(function (id) {
        var s = stu[id], item = el('div', '', undefined, 'ch-item ch-stu-card');
        item.appendChild(el('div', '', s.name + (ageOf(s.birth) !== '' ? ' (만 ' + ageOf(s.birth) + '세)' : ''), 'ch-stu-nm'));
        if (s.birth) item.appendChild(el('div', '', '생일 ' + s.birth, 'ch-stu-meta'));
        if (s.phone || s.hasPhone) {
          var pl = el('div', '', '📞 ', 'ch-stu-meta');
          if (s.phone) pl.appendChild(telLinks(s.phone)); else pl.appendChild(document.createTextNode('본인 연락처 있음'));
          item.appendChild(pl);
        }
        if (s.gphone) { var gl = el('div', '', '👪 보호자 ', 'ch-stu-meta'); gl.appendChild(telLinks(s.gphone)); item.appendChild(gl); }
        if (s.note) item.appendChild(el('div', '', s.note, 'ch-stu-note'));
        if (s.lta) item.appendChild(el('div', '', '💤 장기 결석 (' + s.lta + '부터 출석·인원 제외)', 'ch-stu-lta'));
        var actsBox = null;
        if (canEdit) {
          var act = el('div', '', undefined, 'ch-actions ch-stu-acts'); actsBox = act;
          var e = el('button', '', '수정', 'ch-btn sm'); e.type = 'button'; e.onclick = function () { form(id, s); };
          var d = el('button', '', '삭제', 'ch-btn sm danger'); d.type = 'button';
          d.onclick = function () { if (confirm(s.name + ' 학생을 삭제할까요? (출석·달란트 기록은 남지만 표시되지 않습니다)')) req(SP + '/' + id, 'DELETE').then(function () { delete stu[id]; draw(); }).catch(function (er) { alert('삭제 실패: ' + er.message); }); };
          var lt = el('button', '', s.lta ? '장기결석 해제' : '장기결석', 'ch-btn sm'); lt.type = 'button'; lt.title = s.lta ? '장기결석 해제' : '장기결석 지정';
          lt.onclick = function () {
            var v = null;
            if (!s.lta) { v = prompt('장기 결석 시작일 (YYYY-MM-DD)', fmt(new Date())); if (!v) return; if (!/^\d{4}-\d{2}-\d{2}$/.test(v.trim())) { alert('날짜 형식이 올바르지 않습니다.'); return; } v = v.trim(); }
            req(SP + '/' + id, 'PATCH', { lta: v }).then(function () { if (v) s.lta = v; else delete s.lta; draw(); }).catch(function (er) { alert('저장 실패: ' + er.message); });
          };
          act.appendChild(e); act.appendChild(d); act.appendChild(lt); item.appendChild(act);
        }
        { var cv = el('button', '', '📅 달력', 'ch-btn sm'); cv.type = 'button'; cv.title = '출석 달력'; cv.onclick = function () { showStu(id); };
          if (actsBox) actsBox.appendChild(cv); else { cv.style.marginTop = '6px'; item.appendChild(cv); }
        }
        rg.appendChild(item);
      }); });

      function form(id, rec) {
        formBox.textContent = '';
        var box = el('div', '', undefined, 'ch-form'), f = {};
        box.appendChild(el('div', 'font-weight:700;margin-bottom:6px;', id ? '학생 수정' : '학생 추가'));
        [['name', '이름'], ['grade', '학년/반 (예: 1학년, 햇살반)'], ['teacher', '담당 교사'], ['birth', '생년월일 (만 나이 표시에 사용)', 'date'], ['phone', '본인 연락처 (있으면)'], ['gphone', '보호자 번호'], ['lta', '장기 결석 시작일 (비우면 정상 출석 대상)', 'date'], ['note', '특이사항', 'ta']].forEach(function (c) {
          box.appendChild(el('label', '', c[1], 'ch-flabel'));
          var i = c[2] === 'ta' ? el('textarea', '', undefined, 'ch-input') : el('input', '', undefined, 'ch-input');
          if (c[2] === 'ta') i.rows = 2; else i.type = c[2] || 'text';
          i.value = rec[c[0]] || ''; f[c[0]] = i; box.appendChild(i);
        });
        var hl = el('label', 'display:flex;gap:6px;align-items:center;margin-top:8px;'); var hc = el('input'); hc.type = 'checkbox'; hc.checked = !!rec.hasPhone;
        hl.appendChild(hc); hl.appendChild(el('span', '', '본인 연락처 있음')); box.appendChild(hl);
        f.phone.oninput = function () { if (f.phone.value.trim()) hc.checked = true; };
        var act = el('div', 'margin-top:10px;', undefined, 'ch-actions');
        var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
        var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button'; cn.onclick = function () { formBox.textContent = ''; };
        sv.onclick = function () {
          var out = { updatedBy: user.name, updatedAt: Date.now(), hasPhone: hc.checked || !!f.phone.value.trim() };
          ['name', 'grade', 'teacher', 'birth', 'phone', 'gphone', 'note', 'lta'].forEach(function (k) { out[k] = f[k].value.trim(); });
          if (!out.lta) delete out.lta;
          if (!out.name) { alert('이름을 입력하세요.'); return; }
          var nid = id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
          sv.disabled = true;
          req(SP + '/' + nid, 'PUT', out).then(function () { stu[nid] = out; draw(); })
            .catch(function (e) { sv.disabled = false; alert('저장 실패: ' + e.message); });
        };
        act.appendChild(sv); act.appendChild(cn); box.appendChild(act); formBox.appendChild(box);
        box.scrollIntoView({ block: 'nearest' });
      }
    }

    load();
    // 다른 기기에서 입력한 출석·달란트를 자동 반영 (입력 중이 아닐 때만)
    var snapSet = 'null';
    var poll = setInterval(function () {
      if (!document.body.contains(main)) { clearInterval(poll); return; }
      if (document.hidden || showSet || (tab === 'roster' && main.querySelector('input,textarea,select')) || document.querySelector('div[style*="100001"]')) return;
      var a = document.activeElement;
      if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && main.contains(a)) return;
      Promise.all([req(SP, 'GET'), req(AP, 'GET'), req(TP, 'GET'), req(TS, 'GET'), req(RP, 'GET'), req(OP, 'GET')]).then(function (r) {
        var a2 = document.activeElement;
        if (a2 && /^(INPUT|SELECT|TEXTAREA)$/.test(a2.tagName) && main.contains(a2)) return;
        var ns = r[0] || {}, na = r[1] || {}, nt = r[2] || {};
        if (JSON.stringify([ns, na, nt]) === JSON.stringify([stu, att, tal]) && JSON.stringify([r[3] || null, r[4] || null, r[5] || null]) === snapSet) return;
        snapSet = JSON.stringify([r[3] || null, r[4] || null, r[5] || null]);
        stu = ns; att = na; tal = nt; rsn = r[4] || {}; off = r[5] || {};
        cats = parseCats(r[3]);
        draw();
      }).catch(function () {});
    }, 8000);
  };
})();
