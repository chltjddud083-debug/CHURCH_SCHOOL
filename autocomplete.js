/* 초성·띄어쓰기·문장부호 무시 검색 + 수정 모드 전용 자동완성 드롭다운 (window.CH.ac)
   - C.ac.rank(entries, query): 항목을 점수순으로 돌려준다 (entry.value / entry.text / entry.num).
   - C.ac.attach(input, entriesOrFn, onPick): 입력칸 아래에 목록을 띄운다. 항목을 누르면 value 를 채우고 input 이벤트를 보낸다.
   - 찬양하세·전도집회찬율·노래로 외우는 성경 마스터 목록과 링크 찾기도 여기에 둔다 (masters-data.js 사용). */
(function () {
  var C = window.CH = window.CH || {};

  /* 한글 초성 19자 */
  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  /* 검색용: 소문자로, 띄어쓰기·문장부호·괄호를 모두 지운다 (초성 글자는 남긴다) */
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎ]/g, '');
  }
  /* 글자의 첫소리(초성)를 뽑는다. 한글 음절은 초성, 숫자·영문은 그대로 */
  function choseong(s) {
    s = String(s == null ? '' : s);
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i), ch = s.charAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO[Math.floor((c - 0xAC00) / 588)];
      else if (/[0-9a-zA-Z]/.test(ch)) out += ch.toLowerCase();
      else if (c >= 0x3131 && c <= 0x314E) out += ch;   /* 이미 초성(자음) 글자면 그대로 */
    }
    return out;
  }
  function isChoseong(qn) { return /[ㄱ-ㅎ]/.test(qn) && !/[가-힣]/.test(qn); }

  /* 항목마다 검색 색인을 한 번만 만들어 둔다 */
  function indexEntry(e) {
    if (e._idx) return e;
    var val = String(e.value == null ? '' : e.value);
    var search = String(e.text == null ? val + ' ' + (e.sub || '') : e.text);
    e._n = norm(search);
    e._c = choseong(search);
    var m = /^\s*(\d+(?:\s*[-–]\s*\d+)?)\s*(?:장|과|번)?(?:\s|$)/.exec(val);
    e.num = e.num != null ? String(e.num) : (m ? m[1].replace(/\s*[-–]\s*/, '-') : '');
    e._vn = norm(val);
    return e;
  }

  /* 질의에서 번호 부분과 나머지 글자 분리: 130 / 130장 / 2-11 / 5과 / 130 아름다운 */
  function splitQuery(raw) {
    var s = String(raw == null ? '' : raw).trim();
    var m = /^(\d+)\s*[-–]\s*(\d+)\s*(.*)$/.exec(s);
    if (m) return { num: m[1] + '-' + m[2] + (/\s*(?:번|장|과)/.test(m[3]) ? '' : ''), rest: m[3].replace(/^\s*(?:번|장|과)\s*/, '') };
    m = /^(\d+)\s*(?:장|과|번)?\s*(.*)$/.exec(s);
    if (m) return { num: m[1], rest: m[2] };
    return { num: '', rest: s };
  }

  /* 검색 글에서 찾기. '1'·'2'·'발표'로 끝나는 질의는 그 꼬리를 떼고도 한 번 더 찾는다
     (노래로 외우는 성경을 '2-11 내가 증거하노니 1'처럼 저장해 두었을 때) */
  function findPos(hay, needle) {
    var p = hay.indexOf(needle);
    if (p >= 0) return p;
    var t = needle.replace(/(?:1|2|발표)$/, '');
    if (t && t !== needle) return hay.indexOf(t);
    return -1;
  }
  function score(e, raw, qn, chosen, numq, rest, restQn, restCho) {
    if (numq) {
      var s = -1, ek = e.num || '';
      if (ek && ek === numq) s = 0;
      else if (ek && ek.indexOf(numq + '-') === 0) s = 14;
      else if (ek && numq.indexOf('-') < 0 && ek.indexOf(numq) === 0) s = 15;
      else if (ek && numq.indexOf('-') < 0 && ek.split('-')[1] === numq) s = 16;
      else if (findPos(e._n, norm(numq)) >= 0) s = 40;
      if (s < 0) return -1;
      if (rest) {
        if (restCho) { var p0 = findPos(e._c, restQn); if (p0 < 0) return -1; return s + 2 + p0 * 0.001; }
        var p = findPos(e._n, restQn);
        if (p < 0) return -1;
        return s + 1 + p * 0.001;
      }
      return s + Math.min(String(e.value || '').length, 200) * 0.00001;
    }
    if (chosen) {
      var pc = findPos(e._c, qn);
      if (pc < 0) return -1;
      return 30 + pc * 0.01 + Math.min(String(e.value || '').length, 200) * 0.001;
    }
    if (!qn) return -1;
    if (e._n === qn) return 5;
    if (e._n.indexOf(qn) === 0) return 6 + e._n.length * 0.001;
    var pos = findPos(e._n, qn);
    if (pos >= 0) return 10 + pos * 0.01 + e._n.length * 0.001;
    /* "사랑 130"처럼 띄어 쓴 낱말이 모두 들어 있는 경우 (순서 무관) */
    var toks = String(raw).trim().split(/\s+/).map(norm).filter(Boolean);
    if (toks.length > 1 && toks.every(function (t) { return findPos(e._n, t) >= 0; })) return 20;
    return -1;
  }

  /* 항목 목록을 질의에 맞는 순서로 (최대 max 개). 빈 질의면 [] */
  function rank(entries, query, max) {
    var raw = String(query == null ? '' : query).trim();
    if (!raw) return [];
    var qn = norm(raw);
    var sq = splitQuery(raw);
    var numq = sq.num, rest = String(sq.rest || '').trim();
    var restQn = norm(rest), restCho = isChoseong(restQn);
    if (!qn && !numq) return [];
    var out = [];
    for (var i = 0; i < entries.length; i++) {
      var e = indexEntry(entries[i]);
      var sc = score(e, raw, qn, isChoseong(qn), numq, rest, restQn, restCho);
      if (sc >= 0) out.push({ e: e, s: sc, i: i });
    }
    out.sort(function (a, b) { return a.s - b.s || a.i - b.i; });
    var lim = max || 12;
    return out.slice(0, lim).map(function (x) { return x.e; });
  }

  /* ---------- 자동완성 드롭다운 ---------- */
  var cur = null;   /* { input, list, items, active, pick } */
  function closeList() {
    if (!cur) return;
    if (cur.list && cur.list.parentNode) cur.list.parentNode.removeChild(cur.list);
    if (cur.input) cur.input.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', onDocDown, true);
    document.removeEventListener('keydown', onDocKey, true);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    cur = null;
  }
  function place() {
    if (!cur || !cur.list) return;
    var r = cur.input.getBoundingClientRect();
    var vw = document.documentElement.clientWidth || window.innerWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    var w = Math.max(r.width, Math.min(320, vw - 12));
    w = Math.min(w, vw - 12);
    var left = Math.max(6, Math.min(r.left, vw - w - 6));
    var top = r.bottom + 4;
    cur.list.style.width = w + 'px';
    cur.list.style.left = Math.round(left) + 'px';
    /* 아래에 자리가 모자라면 입력칸 위로 띄운다 */
    var lh = Math.min(cur.list.scrollHeight || 240, 260);
    if (top + lh > vh - 6 && r.top - lh - 4 > 4) top = r.top - lh - 4;
    cur.list.style.top = Math.round(Math.max(6, top)) + 'px';
  }
  function onDocDown(e) {
    if (!cur) return;
    if (cur.input === e.target || (cur.list && cur.list.contains(e.target))) return;
    closeList();
  }
  function onDocKey(e) {
    if (!cur) return;
    if (e.key === 'Escape' || e.keyCode === 27) { e.preventDefault(); e.stopPropagation(); closeList(); cur && cur.input.focus(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      if (!cur.items.length) return;
      cur.active = (cur.active + (e.key === 'ArrowDown' ? 1 : -1) + cur.items.length) % cur.items.length;
      cur.nav = true;
      paintActive();
      return;
    }
    if (e.key === 'Enter') {
      /* 1226-28: 공과·담당자표처럼 Enter 로 아래 칸 이동을 쓰는 입력칸(enterDown)은
         목록을 위·아래로 골라 고른 경우(nav)에만 선택하고, 그 밖의 Enter 는 그대로 통과시킨다 */
      if (cur.input && cur.input.__chAc && cur.input.__chAc.enterDown && !cur.nav) return;
      if (!cur.items.length) return;
      e.preventDefault(); e.stopPropagation();
      pick(cur.items[Math.max(0, cur.active)]);
    }
  }
  function paintActive() {
    if (!cur || !cur.list) return;
    [].forEach.call(cur.list.children, function (el, i) {
      el.className = 'ch-ac-item' + (i === cur.active ? ' on' : '');
      if (i === cur.active) { try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    });
  }
  function pick(e) {
    if (!cur || !e) return;
    var inp = cur.input;
    inp.value = String(e.value == null ? '' : e.value);
    closeList();
    try { inp.dispatchEvent(new Event('input', { bubbles: true })); } catch (err) { if (inp.oninput) inp.oninput(); }
  }
  /* 1226-28: 입력값이 후보와 완전히 일치(trim 기준)하면 추천 목록을 닫는다 — 이름을 다 치면 아래 탭이 안 뜨게.
     일부만 치거나 지우면 다시 정상적으로 뜬다. 전 화면 공용(C.ac.attach 를 쓰는 모든 입력칸). */
  function exactHit(items, input) {
    var q = String(input.value == null ? '' : input.value).trim();
    if (!q) return false;
    for (var i = 0; i < items.length; i++) {
      var e = items[i]; if (!e) continue;
      var v = String(e.value == null ? '' : e.value).trim();
      var lb = String(e.label == null ? '' : e.label).trim();
      if (v === q || (lb && lb === q)) return true;
    }
    return false;
  }
  function showList(input) {
    var cfg = input.__chAc;
    if (!cfg) return;
    var listIn = typeof cfg.entries === 'function' ? cfg.entries(input.value) : cfg.entries;
    var items = rank(listIn || [], input.value, cfg.max || 12);
    if (!items.length || exactHit(items, input)) { closeList(); return; }
    if (!cur || cur.input !== input) {
      closeList();
      var box = C.el('div', '', undefined, 'ch-ac-list');
      box.setAttribute('role', 'listbox');
      box.id = 'chAcList';
      document.body.appendChild(box);
      cur = { input: input, list: box, items: [], active: 0, nav: false, pick: pick };
      input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-controls', 'chAcList');
      input.setAttribute('autocomplete', 'off');
      document.addEventListener('mousedown', onDocDown, true);
      document.addEventListener('keydown', onDocKey, true);
      window.addEventListener('resize', place);
      window.addEventListener('scroll', place, true);
    }
    var list = cur.list;
    while (list.firstChild) list.removeChild(list.firstChild);
    cur.items = items; cur.active = 0; cur.nav = false;
    items.forEach(function (e, i) {
      var b = C.el('button', '', undefined, 'ch-ac-item' + (i === 0 ? ' on' : ''));
      b.type = 'button'; b.setAttribute('role', 'option');
      b.appendChild(C.el('span', '', String(e.label == null ? e.value : e.label), 'ch-ac-v'));
      if (e.sub) b.appendChild(C.el('span', '', String(e.sub), 'ch-ac-s'));
      b.onmousedown = function (ev) { ev.preventDefault(); };
      b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); pick(e); };
      list.appendChild(b);
    });
    place();
  }

  /* 입력칸에 자동완성 붙이기: entries = 배열 또는 (value)=>배열. onPick(entry) 은 선택 시 추가 콜백 */
  function attach(input, entries, onPick, max) {
    if (!input) return;
    input.__chAc = { entries: entries, max: max || 12 };
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.addEventListener('input', function () {
      if (!String(input.value || '').trim()) { closeList(); return; }
      showList(input);
    });
    input.addEventListener('focus', function () {
      if (String(input.value || '').trim()) showList(input);
    });
    input.addEventListener('blur', function () { setTimeout(function () { if (cur && cur.input === input) closeList(); }, 140); });
    input.addEventListener('keydown', function (ev) {
      if (!cur || cur.input !== input) return;
      if (ev.key === 'Escape') { closeList(); }
    });
    if (onPick) input.addEventListener('chacpick', function (ev) { onPick(ev.detail); });
  }

  C.ac = { norm: norm, choseong: choseong, isChoseong: isChoseong, rank: rank, attach: attach, close: closeList, splitQuery: splitQuery };

  /* ================= 찬율·성경노래 마스터 목록과 링크 =================
     마스터 목록은 C.masters(관리자 기본 목록, church_masters 수정분 병합)가 있으면 그것을 읽고,
     수정분이 바뀌면(version) 항목 캐시를 다시 만든다. */
  var MD = window.CH_MASTER_DATA || { hymns: [], evangelism: [], songs: [] };
  function masterVer() { return (C.masters && C.masters.version) ? C.masters.version() : 0; }
  function curLists() {
    if (C.masters) return { hymns: C.masters.hymns(), evangelism: C.masters.evangelism(), songs: C.masters.songs() };
    return { hymns: MD.hymns || [], evangelism: MD.evangelism || [], songs: MD.songs || [] };
  }
  var hymnUrlByNo = {}, builtVer = -1;
  var hymnItems = null, evItems = null, songItems = null;
  function ensureBuilt() {
    var v = masterVer();
    if (v === builtVer) return;
    builtVer = v;
    hymnItems = null; evItems = null; songItems = null;
    hymnUrlByNo = {};
    curLists().hymns.forEach(function (h) { hymnUrlByNo[h[0]] = h[2] || ''; });
  }
  function getHymnItems() {
    ensureBuilt();
    if (hymnItems) return hymnItems;
    var L = curLists(), HYMNS = L.hymns, EV = L.evangelism;
    hymnItems = HYMNS.map(function (h) {
      var val = h[0] + '장 ' + h[1];
      return { value: val, label: val, sub: h[2] ? '찬양하세' : '찬양하세 · 영상 없음', kind: 'hymn', no: String(h[0]), title: h[1], url: h[2] || '', num: String(h[0]) };
    });
    EV.forEach(function (e) {
      var val = String(e[1]);
      hymnItems.push({ value: val, label: val, sub: '전도집회찬율', kind: 'evangelism', no: String(e[0]), title: val, url: e[2] || '', num: '' });
    });
    return hymnItems;
  }
  function getEvItems() {
    ensureBuilt();
    if (evItems) return evItems;
    var EV = curLists().evangelism;
    evItems = EV.map(function (e) {
      var val = String(e[1]);
      return { value: val, label: val, sub: '전도집회찬율', kind: 'evangelism', no: String(e[0]), title: val, url: e[2] || '', num: '' };
    });
    return evItems;
  }
  function getSongItems() {
    ensureBuilt();
    if (songItems) return songItems;
    var SONGS = curLists().songs;
    songItems = SONGS.map(function (s) {
      var val = s[0] + ' ' + s[1];
      /* 뒤에 ' 1'·' 2'·' 발표'를 붙여 저장한 제목도 검색되게 검색 글자에 세 꼴을 함께 넣는다 */
      return { value: val, label: val, sub: '노래로 외우는 성경', kind: 'song', code: s[0], title: s[1], url: s[2] || '', num: s[0], text: val + ' 1 2 발표' };
    });
    return songItems;
  }
  function stripSongSuffix(s) { return String(s || '').trim().replace(/\s*(?:1|2|발표)$/, '').trim(); }
  function songEntry(txt) {
    var s = String(txt == null ? '' : txt).trim();
    if (!s) return null;
    var items = getSongItems();
    var m = /(\d)\s*[-–]\s*(\d{1,2})/.exec(s);
    if (m) {
      var code = m[1] + '-' + (+m[2]), sl = curLists().songs;
      for (var i = 0; i < sl.length; i++) if (sl[i][0] === code) return items[i];
    }
    var t = norm(stripSongSuffix(s));
    if (!t) return null;
    var best = null;
    for (var j = 0; j < items.length; j++) {
      if (items[j]._n == null) indexEntry(items[j]);
      if (items[j]._n === t) return items[j];
      var tn = norm(items[j].title);
      if (!best && (items[j]._n.indexOf(t) >= 0 || tn.indexOf(t) >= 0)) best = items[j];
    }
    return best;
  }
  /* 노래로 외우는 성경: 제목·번호('2-11 내가 증거하노니 1' 등) → 유튜브 링크 */
  function songUrlFor(txt) { var e = songEntry(txt); return e ? (e.url || '') : ''; }
  function hymnEntry(txt) {
    ensureBuilt();
    var s = String(txt == null ? '' : txt).trim();
    if (!s) return null;
    /* 전도집회찬율: '전도집회찬율1일차'·'전도 1일차'·'전도1' */
    if (/전도/.test(s)) {
      var dm = /(\d)\s*(?:일차)?/.exec(s.replace(/[^0-9]/g, ' ') === '' ? '' : s.replace(/^.*?(\d)/, '$1'));
      var dno = (/전도[^0-9]*(\d)/.exec(s) || [])[1];
      if (dno) {
        var evs = getEvItems();
        for (var i = 0; i < evs.length; i++) if (evs[i].no === dno) return evs[i];
      }
      var en = norm(s);
      var evs2 = getEvItems();
      for (var j = 0; j < evs2.length; j++) if (norm(evs2[j].title) === en || norm(evs2[j].title).indexOf(en) >= 0) return evs2[j];
      return null;
    }
    /* 찬양하세: 악보 목차(C.scores.find)와 같은 규칙(장 번호 → 제목)으로 찾는다 */
    var no = 0;
    if (C.scores && C.scores.find) { var f = C.scores.find(s); if (f) no = f[0]; }
    if (!no) {
      var nm = /^\s*(\d{1,3})\s*(?:장|번)?(?:\s|$)/.exec(s);
      if (nm && hymnUrlByNo[nm[1]] != null) no = +nm[1];
    }
    if (!no) return null;
    var items = getHymnItems();
    for (var k = 0; k < items.length; k++) if (items[k].kind === 'hymn' && items[k].no === String(no)) return items[k];
    return null;
  }
  /* 찬율: 제목·번호('130장 아름다운 사랑을 나눠요', '134', '아름다운사랑', 'ㅇㄹㄷ', '전도집회찬율1일차') → 유튜브 링크 */
  function hymnUrlFor(txt) {
    var e = hymnEntry(txt);
    if (e) return e.url || '';
    /* 아직 초성만 입력한 경우(예: 'ㅇㄹㄷ')는 제목과 맞춰 볼 수 있게 첫 검색 결과의 링크 */
    var r = rank(getHymnItems(), txt, 1);
    return r.length ? (r[0].url || '') : '';
  }
  function songUrlForQuery(txt) {
    var u = songUrlFor(txt);
    if (u) return u;
    var m = /(\d)\s*[-–]\s*(\d{1,2})/.exec(String(txt || ''));
    if (m) return songUrlFor(m[1] + '-' + (+m[2]));
    var r = rank(getSongItems(), txt, 1);
    return r.length ? (r[0].url || '') : '';
  }
  C.hymnMaster = { items: getHymnItems, evangelism: getEvItems, link: hymnUrlFor, entry: hymnEntry, get count() { var L = curLists(); return L.hymns.length + L.evangelism.length; } };
  C.songMaster = { items: getSongItems, link: songUrlForQuery, entry: songEntry, get count() { return curLists().songs.length; } };
  /* 점 없이 쓰는 별칭 (다른 화면에서도 부를 수 있게) */
  C.hymnUrlFor = hymnUrlFor;
  C.songUrlFor = songUrlForQuery;
})();
