/* 관리자 기본 목록(마스터) 관리 — 찬율(찬양하세·전도집회찬율) · 노래로 외우는 성경 · 공과(초등 1·2과정 / 유치부) · 초등 월암송(1·2과정)
   - 코드 내장 기본값(masters-data.js, weekly.js) 위에 Firebase church_masters 의 수정분/추가분을 덮어쓴다.
   - 저장 경로: church_masters/hymns/<장번호> {title,url}, .../evangelism/<번호> {title,url},
     .../songs/<버전-번호> {title,url}, .../lessons/<kinder|N · elem|2027|N · elem|2028|N> {title,verse,teach},
     .../monthVerses/<1|2>-<1..12> {verse}
   - 「기본값 복원」 = church_masters 에서 그 항목을 지운다(DELETE) → 코드 기본값으로 돌아간다.
   - 수정이 들어오면 C.masters.version 이 올라가고 onChange 리스너(자동완성 캐시·주일 화면)가 다시 그린다. */
(function () {
  var C = window.CH = window.CH || {};
  var MD = window.CH_MASTER_DATA || (window.CH_MASTER_DATA = { hymns: [], evangelism: [], songs: [] });
  var PATH = 'church_masters';
  var GROUPS = ['hymns', 'evangelism', 'songs', 'lessons', 'monthVerses'];

  /* 코드 내장 기본값 스냅샷 (수정분 병합 전 원본) */
  var DEFAULTS = {
    hymns: (MD.hymns || []).map(function (h) { return [h[0], h[1], h[2] || '']; }),
    evangelism: (MD.evangelism || []).map(function (e) { return [e[0], e[1], e[2] || '']; }),
    songs: (MD.songs || []).map(function (s) { return [s[0], s[1], s[2] || '']; })
  };
  var DEFAULT_MAP = { hymns: {}, evangelism: {}, songs: {} };
  ['hymns', 'evangelism', 'songs'].forEach(function (g) {
    DEFAULTS[g].forEach(function (x) { DEFAULT_MAP[g][String(x[0])] = x; });
  });

  var overrides = { hymns: {}, evangelism: {}, songs: {}, lessons: {}, monthVerses: {} };
  var ver = 0, listeners = [], loaded = false, readyPromise = null;

  function setInPlace(arr, next) { arr.length = 0; next.forEach(function (x) { arr.push(x); }); }

  function mergeSimple(defaults, ovMap, numeric) {
    var byKey = {}, keys = [];
    defaults.forEach(function (d) {
      var k = String(d[0]);
      byKey[k] = [d[0], String(d[1] == null ? '' : d[1]), String(d[2] == null ? '' : d[2])];
      keys.push(k);
    });
    Object.keys(ovMap || {}).forEach(function (k) {
      var o = ovMap[k]; if (!o || typeof o !== 'object') return;
      if (!byKey[k]) { byKey[k] = [numeric ? (/^\d+$/.test(k) ? +k : k) : k, '', '']; keys.push(k); }
      if (o.title != null && String(o.title).trim() !== '') byKey[k][1] = String(o.title).trim();
      if (o.url != null) byKey[k][2] = String(o.url).trim();
    });
    keys.sort(function (a, b) {
      var an = parseFloat(a), bn = parseFloat(b), aok = !isNaN(an), bok = !isNaN(bn);
      if (aok && bok && an !== bn) return an - bn;
      if (aok !== bok) return aok ? -1 : 1;
      return a.localeCompare(b);
    });
    return keys.map(function (k) { return byKey[k]; });
  }

  function apply() {
    setInPlace(MD.hymns, mergeSimple(DEFAULTS.hymns, overrides.hymns, true));
    setInPlace(MD.evangelism, mergeSimple(DEFAULTS.evangelism, overrides.evangelism, true));
    setInPlace(MD.songs, mergeSimple(DEFAULTS.songs, overrides.songs, false));
    ver++;
    listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} });
  }

  function fb(path, method, body) {
    var url = C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : '');
    return fetch(url, {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('서버 오류 (' + r.status + ')');
      return r.json().catch(function () { return null; });
    });
  }

  function reload() {
    readyPromise = fb(PATH, 'GET').then(function (d) {
      var next = { hymns: {}, evangelism: {}, songs: {}, lessons: {}, monthVerses: {} };
      if (d && typeof d === 'object') {
        GROUPS.forEach(function (g) { if (d[g] && typeof d[g] === 'object') next[g] = d[g]; });
      }
      overrides = next; loaded = true; apply();
      return overrides;
    }).catch(function () { loaded = true; apply(); return overrides; });
    return readyPromise;
  }

  function lessonKey(div, year, no) { return div === 'kinder' ? ('kinder|' + no) : ('elem|' + year + '|' + no); }
  function lessonOverride(div, year, no) {
    if (no == null || no === '') return null;
    var o = overrides.lessons[lessonKey(div, year, no)];
    return (o && typeof o === 'object') ? o : null;
  }
  /* 초등 과정별 월암송: course 1 = 홀수 해(2027·2029~) 1과정, course 2 = 짝수 해(2026·2028~) 2과정. month 1~12 */
  function monthVerseKey(course, month) { return (String(+course) === '2' ? '2' : '1') + '-' + (+month); }
  function monthVerseDefault(course, month) {
    var arr = C.monthVerseDefaults ? C.monthVerseDefaults(+course === 2 ? 2 : 1) : null;
    return arr ? String(arr[+month - 1] || '') : '';
  }
  function monthVerseOverride(course, month) {
    var o = (overrides.monthVerses || {})[monthVerseKey(course, month)];
    var s = (o && typeof o === 'object') ? o.verse : o;
    if (s == null) return null;
    s = String(s).trim();
    return s !== '' ? s : null;
  }
  function hymnOverrideTitle(no) {
    var o = overrides.hymns[String(no)];
    return (o && o.title != null && String(o.title).trim() !== '') ? String(o.title).trim() : null;
  }
  function songOverrideTitle(code) {
    var o = overrides.songs[String(code)];
    return (o && o.title != null && String(o.title).trim() !== '') ? String(o.title).trim() : null;
  }

  function setOverride(path, obj) { return fb(PATH + '/' + path, 'PATCH', obj).then(function () { return reload(); }); }
  function clearOverride(path) { return fb(PATH + '/' + path, 'DELETE').then(function () { return reload(); }); }

  C.masters = {
    path: PATH,
    version: function () { return ver; },
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
    whenReady: function () { return readyPromise || reload(); },
    loaded: function () { return loaded; },
    reload: reload,
    overrides: function () { return overrides; },
    hymns: function () { return MD.hymns; },
    evangelism: function () { return MD.evangelism; },
    songs: function () { return MD.songs; },
    defaultOf: function (group, key) { return DEFAULT_MAP[group] ? (DEFAULT_MAP[group][String(key)] || null) : null; },
    defaults: DEFAULTS,
    hymnOverrideTitle: hymnOverrideTitle,
    songOverrideTitle: songOverrideTitle,
    lessonOverride: lessonOverride,
    lessonKey: lessonKey,
    monthVerseOverride: monthVerseOverride,
    monthVerseKey: monthVerseKey,
    monthVerseDefault: monthVerseDefault,
    setOverride: setOverride,
    clearOverride: clearOverride
  };
  readyPromise = reload();

  /* ================= 관리자 탭 > 기본 목록 관리 화면 ================= */
  C.mastersAdminView = function (body, user) {
    var el = C.el;
    if (!user || !C.cls || !C.cls.canAdmin(user)) {
      body.appendChild(el('div', 'padding:16px;color:#b91c1c;font-weight:700;', '🔒 관리자만 볼 수 있습니다.'));
      return;
    }
    var cat = 'hymns';   /* hymns | songs | lessons | monthVerses */
    var sub = 'all';     /* lessons: all | kinder | elem2027 | elem2028 */
    var mcourse = 1;     /* monthVerses: 1 | 2 */
    var query = '', msg = '', adding = false;

    var root = el('div', '', undefined, 'ch-mst');
    body.appendChild(root);
    root.appendChild(el('div', '', '주일 화면·자동완성에 쓰이는 찬율·노래로 외우는 성경·공과·초등 월암송 기본 목록을 고칩니다. 저장하면 주일 화면과 자동완성에 바로 반영되고, 「기본값 복원」으로 코드에 들어 있는 원래 값으로 되돌릴 수 있습니다.', 'ch-mst-intro'));

    var bar = el('div', '', undefined, 'ch-mst-bar');
    var search = el('input', '', undefined, 'ch-input ch-mst-search');
    search.type = 'search';
    search.placeholder = '🔍 초성·번호·제목 검색 (예: 130, ㅇㄹㄷ, 무지개)';
    search.setAttribute('aria-label', '기본 목록 검색');
    search.oninput = function () { query = search.value; paint(); };
    bar.appendChild(search);
    root.appendChild(bar);

    var tabs = el('div', '', undefined, 'ch-mst-tabs');
    [['hymns', '🎵 찬율'], ['songs', '🎶 노래로 외우는 성경'], ['lessons', '📖 공과'], ['monthVerses', '🗓 월암송']].forEach(function (t) {
      var b = el('button', '', t[1], 'ch-btn sm ch-mst-tab' + (cat === t[0] ? ' primary' : ''));
      b.type = 'button'; b.setAttribute('data-cat', t[0]);
      b.onclick = function () { cat = t[0]; adding = false; paint(); };
      tabs.appendChild(b);
    });
    root.appendChild(tabs);

    var subRow = el('div', '', undefined, 'ch-mst-subs');
    root.appendChild(subRow);
    var addBox = el('div', '', undefined, 'ch-mst-addbox');
    root.appendChild(addBox);
    var msgBox = el('div', '', '', 'ch-mst-msg');
    root.appendChild(msgBox);
    var listBox = el('div', '', undefined, 'ch-mst-list');
    root.appendChild(listBox);

    function setMsg(t, err) { msg = t || ''; msgBox.textContent = msg; msgBox.style.color = err ? '#b91c1c' : '#0f766e'; }
    function normQ(s) { return C.ac && C.ac.norm ? C.ac.norm(s) : String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ''); }
    function choQ(s) { return C.ac && C.ac.choseong ? C.ac.choseong(String(s || '')) : ''; }
    function hit(text) {
      var q = String(query || '').trim(); if (!q) return true;
      var qn = normQ(q);
      if (normQ(text).indexOf(qn) >= 0) return true;
      if (C.ac && C.ac.isChoseong && C.ac.isChoseong(qn) && choQ(text).indexOf(qn) >= 0) return true;
      return false;
    }

    function rowSimple(group, item) {
      var key = String(item[0]);
      var def = C.masters.defaultOf(group, key);
      var ov = (overrides[group] || {})[key] || null;
      var modified = !!ov, added = !def;
      var card = el('div', '', undefined, 'ch-mst-item' + (modified ? ' mod' : '') + (added ? ' added' : ''));
      card.setAttribute('data-kind', group); card.setAttribute('data-key', key);
      var hd = el('div', '', undefined, 'ch-mst-hd');
      var lab = group === 'songs' ? key : (group === 'evangelism' ? ('전도 ' + key + '일차') : (key + '장'));
      hd.appendChild(el('span', '', lab, 'ch-mst-no'));
      hd.appendChild(el('span', '', added ? '추가됨' : (modified ? '수정됨' : '기본'), 'ch-mst-flag' + (modified || added ? ' on' : '')));
      card.appendChild(hd);

      var titleInp = el('input', 'margin:0;', undefined, 'ch-input ch-mst-title'); titleInp.type = 'text';
      titleInp.value = item[1] || ''; titleInp.placeholder = '제목'; titleInp.setAttribute('aria-label', lab + ' 제목');
      var urlInp = el('input', 'margin:4px 0 0;', undefined, 'ch-input ch-mst-url'); urlInp.type = 'url';
      urlInp.value = item[2] || ''; urlInp.placeholder = '유튜브 링크 (https://youtu.be/...)'; urlInp.setAttribute('aria-label', lab + ' 유튜브 링크');
      card.appendChild(titleInp); card.appendChild(urlInp);

      var acts = el('div', '', undefined, 'ch-mst-acts');
      var sv = el('button', '', '저장', 'ch-btn sm primary ch-mst-save'); sv.type = 'button';
      var rs = el('button', '', '기본값 복원', 'ch-btn sm ch-mst-restore'); rs.type = 'button';
      rs.disabled = !modified;
      sv.onclick = function () {
        var title = titleInp.value.trim(), url = urlInp.value.trim();
        if (!title) { setMsg('제목을 입력하세요.', true); return; }
        if (url && !/^https?:\/\//i.test(url)) { setMsg('유튜브 링크는 https:// 로 시작해야 합니다.', true); return; }
        var sameAsDef = !!(def && title === def[1] && url === (def[2] || ''));
        setMsg('저장 중...');
        (sameAsDef ? C.masters.clearOverride(group + '/' + key) : C.masters.setOverride(group + '/' + key, { title: title, url: url }))
          .then(function () { paint(); setMsg(sameAsDef ? '기본값으로 되돌렸습니다.' : '저장했습니다.'); })
          .catch(function (e) { setMsg('저장 실패: ' + e.message, true); });
      };
      rs.onclick = function () {
        setMsg('되돌리는 중...');
        C.masters.clearOverride(group + '/' + key)
          .then(function () { paint(); setMsg('기본값으로 되돌렸습니다.'); })
          .catch(function (e) { setMsg('되돌리기 실패: ' + e.message, true); });
      };
      acts.appendChild(C.adminMark(sv)); acts.appendChild(C.adminMark(rs));
      card.appendChild(acts);
      return card;
    }

    function rowLesson(e) {
      var key = C.masters.lessonKey(e.div, e.year, e.no);
      var modified = !!e.modified;
      var card = el('div', '', undefined, 'ch-mst-item ch-mst-lesson' + (modified ? ' mod' : ''));
      card.setAttribute('data-kind', 'lessons'); card.setAttribute('data-key', key);
      card.setAttribute('data-div', e.div); card.setAttribute('data-no', e.no);
      var hd = el('div', '', undefined, 'ch-mst-hd');
      hd.appendChild(el('span', '', e.no + '과', 'ch-mst-no'));
      hd.appendChild(el('span', '', e.course, 'ch-mst-course'));
      hd.appendChild(el('span', '', modified ? '수정됨' : '기본', 'ch-mst-flag' + (modified ? ' on' : '')));
      card.appendChild(hd);

      var lb1 = el('label', '', '공과 제목', 'ch-mst-lab'); card.appendChild(lb1);
      var ti = el('input', 'margin:0;', undefined, 'ch-input ch-mst-title'); ti.type = 'text';
      ti.value = e.bare || ''; ti.placeholder = '공과 제목 (과 번호 제외)';
      card.appendChild(ti);
      var lb2 = el('label', '', '주암송 말씀', 'ch-mst-lab'); card.appendChild(lb2);
      var vi = el('textarea', 'margin:0;', undefined, 'ch-input ch-mst-verse'); vi.rows = 2;
      vi.value = e.verse || ''; vi.placeholder = '주암송 말씀 (예: 친구는 사랑이 끊이지 아니하고 (잠 17:17))';
      card.appendChild(vi);
      var lb3 = el('label', '', '교사공과 유튜브 링크', 'ch-mst-lab'); card.appendChild(lb3);
      var tu = el('input', 'margin:0;', undefined, 'ch-input ch-mst-teach'); tu.type = 'url';
      tu.value = e.teach || ''; tu.placeholder = '교사공과 유튜브 링크 (https://www.youtube.com/watch?v=...)';
      card.appendChild(tu);

      var acts = el('div', '', undefined, 'ch-mst-acts');
      var sv = el('button', '', '저장', 'ch-btn sm primary ch-mst-save'); sv.type = 'button';
      var rs = el('button', '', '기본값 복원', 'ch-btn sm ch-mst-restore'); rs.type = 'button';
      rs.disabled = !modified;
      sv.onclick = function () {
        var title = ti.value.trim(), verse = vi.value.trim(), teach = tu.value.trim();
        if (!title) { setMsg('공과 제목을 입력하세요.', true); return; }
        if (teach && !/^https?:\/\//i.test(teach)) { setMsg('유튜브 링크는 https:// 로 시작해야 합니다.', true); return; }
        var rec = {};
        if (title !== (e.baseBare || '')) rec.title = title;
        if (verse !== (e.baseVerse || '')) rec.verse = verse;
        if (teach !== (e.baseTeach || '')) rec.teach = teach;
        setMsg('저장 중...');
        var job = Object.keys(rec).length ? C.masters.setOverride('lessons/' + key, rec) : C.masters.clearOverride('lessons/' + key);
        job.then(function () { paint(); setMsg('저장했습니다.'); })
          .catch(function (er) { setMsg('저장 실패: ' + er.message, true); });
      };
      rs.onclick = function () {
        setMsg('되돌리는 중...');
        C.masters.clearOverride('lessons/' + key)
          .then(function () { paint(); setMsg('기본값으로 되돌렸습니다.'); })
          .catch(function (er) { setMsg('되돌리기 실패: ' + er.message, true); });
      };
      acts.appendChild(C.adminMark(sv)); acts.appendChild(C.adminMark(rs));
      card.appendChild(acts);
      return card;
    }

    function rowMonthVerse(course, month) {
      var key = C.masters.monthVerseKey(course, month);
      var def = C.masters.monthVerseDefault(course, month);
      var ov = (overrides.monthVerses || {})[key];
      var modified = !!C.masters.monthVerseOverride(course, month);
      var cur = modified ? C.masters.monthVerseOverride(course, month) : def;
      var card = el('div', '', undefined, 'ch-mst-item ch-mst-mverse' + (modified ? ' mod' : ''));
      card.setAttribute('data-kind', 'monthVerses'); card.setAttribute('data-key', key);
      card.setAttribute('data-course', course); card.setAttribute('data-month', month);
      var hd = el('div', '', undefined, 'ch-mst-hd');
      hd.appendChild(el('span', '', month + '월', 'ch-mst-no'));
      hd.appendChild(el('span', '', course === 2 ? '2과정' : '1과정', 'ch-mst-course'));
      hd.appendChild(el('span', '', modified ? '수정됨' : '기본', 'ch-mst-flag' + (modified ? ' on' : '')));
      card.appendChild(hd);
      var ta = el('textarea', 'margin:0;', undefined, 'ch-input ch-mst-verse ch-mst-mverse-inp');
      ta.rows = 3;
      ta.value = cur || '';
      ta.placeholder = month + '월 월암송 본문';
      ta.setAttribute('aria-label', course + '과정 ' + month + '월 월암송');
      card.appendChild(ta);
      var acts = el('div', '', undefined, 'ch-mst-acts');
      var sv = el('button', '', '저장', 'ch-btn sm primary ch-mst-save'); sv.type = 'button';
      var rs = el('button', '', '기본값 복원', 'ch-btn sm ch-mst-restore'); rs.type = 'button';
      rs.disabled = !modified;
      sv.onclick = function () {
        var verse = ta.value.trim();
        if (!verse) { setMsg('월암송 본문을 입력하세요.', true); return; }
        var sameAsDef = verse === String(def || '').trim();
        setMsg('저장 중...');
        (sameAsDef ? C.masters.clearOverride('monthVerses/' + key) : C.masters.setOverride('monthVerses/' + key, { verse: verse }))
          .then(function () { paint(); setMsg(sameAsDef ? '기본값으로 되돌렸습니다.' : '저장했습니다.'); })
          .catch(function (e) { setMsg('저장 실패: ' + e.message, true); });
      };
      rs.onclick = function () {
        setMsg('되돌리는 중...');
        C.masters.clearOverride('monthVerses/' + key)
          .then(function () { paint(); setMsg('기본값으로 되돌렸습니다.'); })
          .catch(function (e) { setMsg('되돌리기 실패: ' + e.message, true); });
      };
      acts.appendChild(C.adminMark(sv)); acts.appendChild(C.adminMark(rs));
      card.appendChild(acts);
      return card;
    }

    function paintAdd() {
      addBox.textContent = '';
      if (cat === 'lessons' || cat === 'monthVerses') { addBox.style.display = 'none'; return; }
      addBox.style.display = '';
      var b = el('button', '', adding ? '✕ 추가 닫기' : (cat === 'hymns' ? '＋ 찬율 추가' : '＋ 성경노래 추가'), 'ch-btn sm ch-mst-addbtn');
      b.type = 'button';
      b.onclick = function () { adding = !adding; paint(); };
      addBox.appendChild(C.adminMark(b));
      if (!adding) return;
      var form = el('div', '', undefined, 'ch-mst-addform');
      var no = el('input', '', undefined, 'ch-input ch-mst-addno'); no.type = 'text';
      no.placeholder = cat === 'hymns' ? '장 번호 (예: 208)' : '버전-번호 (예: 4-1)';
      var ti = el('input', '', undefined, 'ch-input ch-mst-addtitle'); ti.type = 'text'; ti.placeholder = '제목';
      var ur = el('input', '', undefined, 'ch-input ch-mst-addurl'); ur.type = 'url'; ur.placeholder = '유튜브 링크 (https://...)';
      var sv = el('button', '', '추가 저장', 'ch-btn sm primary ch-mst-addsave'); sv.type = 'button';
      sv.onclick = function () {
        var k = no.value.trim().replace(/\s+/g, ''), t = ti.value.trim(), u = ur.value.trim();
        if (cat === 'hymns') {
          if (!/^\d{1,3}$/.test(k)) { setMsg('장 번호는 숫자로 입력하세요.', true); return; }
          if (C.masters.defaultOf('hymns', k) || (overrides.hymns || {})[k]) { setMsg('이미 있는 장 번호입니다. 아래 목록에서 고치세요.', true); return; }
        } else {
          if (!/^\d+-\d+$/.test(k)) { setMsg('성경노래 번호는 4-1 형식으로 입력하세요.', true); return; }
          if (C.masters.defaultOf('songs', k) || (overrides.songs || {})[k]) { setMsg('이미 있는 번호입니다. 아래 목록에서 고치세요.', true); return; }
        }
        if (!t) { setMsg('제목을 입력하세요.', true); return; }
        if (u && !/^https?:\/\//i.test(u)) { setMsg('유튜브 링크는 https:// 로 시작해야 합니다.', true); return; }
        setMsg('저장 중...');
        C.masters.setOverride(cat + '/' + k, { title: t, url: u })
          .then(function () { adding = false; paint(); setMsg('추가했습니다.'); })
          .catch(function (e) { setMsg('저장 실패: ' + e.message, true); });
      };
      form.appendChild(no); form.appendChild(ti); form.appendChild(ur); form.appendChild(C.adminMark(sv));
      addBox.appendChild(form);
    }

    function paint() {
      [].forEach.call(tabs.children, function (b) { b.className = 'ch-btn sm ch-mst-tab' + (b.getAttribute('data-cat') === cat ? ' primary' : ''); });
      subRow.textContent = '';
      subRow.style.display = (cat === 'lessons' || cat === 'monthVerses') ? '' : 'none';
      if (cat === 'lessons') {
        [['all', '전체'], ['kinder', '유치부'], ['elem2027', '초등 1과정'], ['elem2028', '초등 2과정']].forEach(function (s) {
          var b = el('button', '', s[1], 'ch-btn sm ch-mst-sub' + (sub === s[0] ? ' primary' : ''));
          b.type = 'button'; b.setAttribute('data-sub', s[0]);
          b.onclick = function () { sub = s[0]; paint(); };
          subRow.appendChild(b);
        });
      } else if (cat === 'monthVerses') {
        [['1', '1과정 (홀수 해 · 2027~)'], ['2', '2과정 (짝수 해 · 2026·2028~)']].forEach(function (s) {
          var b = el('button', '', s[1], 'ch-btn sm ch-mst-msub' + (String(mcourse) === s[0] ? ' primary' : ''));
          b.type = 'button'; b.setAttribute('data-mcourse', s[0]);
          b.onclick = function () { mcourse = +s[0]; paint(); };
          subRow.appendChild(b);
        });
      }
      paintAdd();
      listBox.textContent = '';
      var count = 0;
      if (cat === 'hymns') {
        [[C.masters.hymns(), 'hymns'], [C.masters.evangelism(), 'evangelism']].forEach(function (pair) {
          pair[0].forEach(function (item) {
            if (!hit(String(item[0]) + ' ' + item[1] + ' ' + item[2])) return;
            listBox.appendChild(rowSimple(pair[1], item)); count++;
          });
        });
      } else if (cat === 'songs') {
        C.masters.songs().forEach(function (item) {
          if (!hit(String(item[0]) + ' ' + item[1] + ' ' + item[2])) return;
          listBox.appendChild(rowSimple('songs', item)); count++;
        });
      } else if (cat === 'monthVerses') {
        for (var mm = 1; mm <= 12; mm++) {
          var mv = C.masters.monthVerseOverride(mcourse, mm) || C.masters.monthVerseDefault(mcourse, mm);
          if (!hit(mm + '월 ' + mv)) continue;
          listBox.appendChild(rowMonthVerse(mcourse, mm)); count++;
        }
      } else {
        (C.lessonMaster ? C.lessonMaster() : []).forEach(function (e) {
          if (sub === 'kinder' && e.div !== 'kinder') return;
          if (sub === 'elem2027' && !(e.div === 'elem' && e.year === 2027)) return;
          if (sub === 'elem2028' && !(e.div === 'elem' && e.year === 2028)) return;
          if (!hit([e.no + '과', e.title, e.bare, e.verse, e.teach].join(' '))) return;
          listBox.appendChild(rowLesson(e)); count++;
        });
      }
      if (!count) listBox.appendChild(el('div', '', '맞는 항목이 없습니다.', 'ch-empty'));
      msgBox.textContent = msg;
      msgBox.style.color = '#0f766e';
    }

    paint();
    if (!C.masters.loaded()) C.masters.whenReady().then(function () { paint(); });
    return root;
  };
})();
