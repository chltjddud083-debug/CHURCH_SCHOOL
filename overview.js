/* 유초등부 메뉴 화면: 이번 주 한눈에 보기 (공과·암송·찬율·담당자·출석·결석자·행사·생일) */
(function () {
  var C = window.CH, el = C.el;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(k, n) { var d = parse(k); d.setDate(d.getDate() + n); return fmt(d); }
  function mondayOf(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return fmt(x); }
  var NAMES = { kinder: '유치부', elem: '초등부' };
  function get(p) {
    return fetch(C.FB + '/' + p + '.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  C.overviewView = function (body, user) {
    var card = el('div', 'margin-top:12px;', undefined, 'ch-card');
    var sw = el('div', 'display:flex;gap:6px;margin-bottom:8px;');
    var out = el('div', '', '불러오는 중...');
    var head = el('div', 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;');
    head.appendChild(el('div', 'flex:1;font-weight:800;font-size:17px;', '📌 이번 주 한눈에 보기'));
    head.appendChild(sw);
    card.appendChild(head); card.appendChild(out); body.appendChild(card);
    var cur = sessionStorage.getItem('church_div') === 'elem' ? 'elem' : 'kinder';

    function box(t, bg) {
      var b = el('div', 'background:' + (bg || '#f8fbff') + ';border:1px solid #dbeafe;border-radius:10px;padding:10px;');
      b.appendChild(el('div', 'font-size:12px;font-weight:700;color:#475569;margin-bottom:4px;', t));
      return b;
    }
    function txt(b, v, big) { b.appendChild(el('div', 'white-space:pre-wrap;' + (big ? 'font-size:15px;font-weight:700;' : 'font-size:13px;') + (v ? '' : 'color:#94a3b8;'), v || '미정')); }
    /* 유튜브 바로가기 배지 (새 탭) */
    function yt(b, url) {
      url = String(url || '').trim();
      if (!/^https?:\/\//i.test(url)) return;
      var a = el('a', 'display:inline-flex;align-items:center;gap:5px;margin-top:6px;padding:4px 9px;border-radius:999px;background:#ff0000;color:#fff;font-size:12px;font-weight:800;text-decoration:none;line-height:1;', undefined, 'ch-yt');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = '유튜브에서 열기 (새 탭)';
      a.appendChild(el('span', 'width:0;height:0;border-left:6px solid #fff;border-top:4px solid transparent;border-bottom:4px solid transparent;'));
      a.appendChild(el('span', '', '유튜브'));
      b.appendChild(a);
    }

    function paint() {
      card.style.background = cur === 'kinder' ? '#fffbe0' : '#e6f4ff';
      sw.textContent = '';
      [['kinder', '🐣 유치부'], ['elem', '🎒 초등부']].forEach(function (d) {
        var b = el('button', '', d[1], 'ch-btn sm' + (d[0] === cur ? ' primary' : '')); b.type = 'button';
        b.onclick = function () { cur = d[0]; sessionStorage.setItem('church_div', cur); paint(); };
        sw.appendChild(b);
      });
      out.textContent = '불러오는 중...';
      var div = cur, mk = mondayOf(new Date()), sk = addDays(mk, 6), today = fmt(new Date());
      Promise.all([get('church_week_' + div), get('church_curriculum'), get('church_att_' + div), get('church_stu_' + div), get('church_events'), get('church_off_' + div)]).then(function (r) {
        if (div !== cur) return;
        var wk = (r[0] || {})[mk] || {}, cr = (r[1] || {})[sk] || {}, att = r[2] || {}, stu = r[3] || {}, evs = r[4] || {}, off = r[5] || {};
        var ls = (C.lessonFor && C.lessonFor(sk)) || {};
        out.textContent = '';
        var g = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:8px;');
        var b = box('📖 공과 주제 · ' + NAMES[div]); txt(b, wk.topic || cr[div] || ls[div], true); g.appendChild(b);
        b = box('🎵 찬율'); txt(b, wk.hymn || (div === 'elem' ? ls.hymn : ''), true); yt(b, wk.hymnUrl || (div === 'elem' ? ls.hymnUrl : '')); g.appendChild(b);
        var sTitle = wk.song || (div === 'elem' ? ls.song : ''), sUrl = wk.songUrl || (div === 'elem' ? ls.songUrl : '');
        if (sTitle || sUrl) { b = box('🎶 노래로 외우는 암송'); txt(b, sTitle, true); yt(b, sUrl); g.appendChild(b); }
        b = box('📜 이번 주 암송'); txt(b, wk.verse ? (wk.verseText ? wk.verse + ' ' + wk.verseText : wk.verse) : (wk.verseText || (div === 'elem' ? ls.verse || '' : ''))); g.appendChild(b);
        var staff = (wk.staff || []).filter(function (s) { return s && s.role && s.name; });
        b = box('👥 담당자'); txt(b, staff.map(function (s) { return s.role + ' ' + s.name; }).join(' · ')); g.appendChild(b);

        var ids = Object.keys(stu).filter(function (id) { return stu[id] && stu[id].name; });
        var act = ids.filter(function (id) { return !(stu[id].lta && sk >= stu[id].lta); });
        var rec = att[sk] && Object.keys(att[sk]).length;
        var pres = act.filter(function (id) { return att[sk] && att[sk][id]; }).length;
        b = box('✅ 출석 (' + (sk.slice(5).replace('-', '/')) + ')', '#f0fdf4');
        txt(b, rec ? pres + ' / ' + act.length + '명 (' + (act.length ? Math.round(pres / act.length * 100) : 0) + '%)' : '아직 체크 전 · 대상 ' + act.length + '명', true); g.appendChild(b);

        var ws = Object.keys(att).filter(function (s) { return s <= sk && !off[s] && att[s] && Object.keys(att[s]).length; }).sort().reverse();
        var abs = act.map(function (id) { var n = 0; for (var i = 0; i < ws.length; i++) { if (att[ws[i]][id]) break; n++; } return { id: id, n: n }; }).filter(function (x) { return x.n >= 3; });
        b = box('❗ 3주 이상 결석 (' + abs.length + '명)', abs.length ? '#fff7ed' : '#f8fbff');
        txt(b, abs.map(function (x) { return stu[x.id].name + '(' + x.n + '주)'; }).join(', ') || '없음'); g.appendChild(b);

        var bd = ids.filter(function (id) {
          var s = stu[id].birth; if (!s) return false; var p = s.split('-'); if (p.length < 3) return false;
          for (var i = 0; i < 7; i++) { var d = parse(addDays(mk, i)); if (d.getMonth() + 1 === +p[1] && d.getDate() === +p[2]) return true; }
          return false;
        });
        b = box('🎂 이번 주 생일'); txt(b, bd.map(function (id) { var p = stu[id].birth.split('-'); return stu[id].name + ' (' + (+p[1]) + '/' + (+p[2]) + ')'; }).join(', ') || '없음'); g.appendChild(b);

        var up = Object.keys(evs).map(function (k) { return evs[k]; }).filter(function (e) { return e && e.divs && e.divs[div] && (e.end || e.start || '') >= today; })
          .sort(function (a, b2) { return (a.start || '9999') < (b2.start || '9999') ? -1 : 1; }).slice(0, 3);
        b = box('🎉 다가오는 행사', '#fefce8');
        txt(b, up.map(function (e) { var dd = e.start ? Math.round((parse(e.start) - parse(today)) / 86400000) : null; return (e.title || '행사') + (e.start ? ' · ' + e.start.slice(5).replace('-', '/') + (dd > 0 ? ' (D-' + dd + ')' : dd === 0 ? ' (오늘)' : ' (진행 중)') : ''); }).join('\n') || '예정된 행사 없음'); g.appendChild(b);
        out.appendChild(g);
      }).catch(function (e) { out.textContent = '불러오기 실패: ' + e.message; });
    }
    paint();
    C.watch(out, function () { return ['church_week_' + cur, 'church_curriculum', 'church_att_' + cur, 'church_stu_' + cur, 'church_events', 'church_off_' + cur]; }, paint);
  };
})();
