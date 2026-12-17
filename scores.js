/* 찬율곡 악보 보기 — 「찬양하세」 악보(assets/scores/pNNN.jpg)를 큰 팝업으로 띄운다.
   - 손잡이: 창 제목 옆 작은 악보 아이콘 (유튜브 아이콘과 같은 크기)
   - 팝업: 폰에서는 화면 폭·높이를 거의 다 쓰고, PC·태블릿에서는 1000px 까지 크게 (반주자가 보고 칠 수 있게)
   - 곡 찾기: 「134장 아름다운 사랑을 나눠요」처럼 장 번호가 있으면 번호로, 없으면 제목으로 (띄어쓰기·괄호·문장부호 무시)
   - 쪽 넘기기: 두 쪽짜리 곡은 이전/다음 쪽 버튼 (←/→ 키도 됨) */
(function () {
  var C = window.CH;
  if (!C || !C.el) return;
  var el = C.el;
  var DATA = window.CH_SCORES || { pages: [10, 237], list: [] };
  var BASE = 'assets/scores/p';
  /* 악보 모양: 흰 종이에 오선 4줄 + 음표 두 개 (유튜브 아이콘과 같은 22px 칸) */
  var ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
    '<rect x="3.6" y="2.6" width="16.8" height="18.8" rx="2.6" fill="#fff" stroke="#1d4ed8" stroke-width="1.7"/>' +
    '<g stroke="#1d4ed8" stroke-width="1" stroke-linecap="round"><path d="M6.6 8.4h10.8"/><path d="M6.6 11.6h10.8"/><path d="M6.6 14.8h10.8"/><path d="M6.6 18h10.8"/></g>' +
    '<g fill="#1d4ed8"><ellipse cx="10.1" cy="14.8" rx="1.75" ry="1.45"/><ellipse cx="15.2" cy="12.6" rx="1.75" ry="1.45"/></g>' +
    '<g stroke="#1d4ed8" stroke-width="1.15" stroke-linecap="round"><path d="M11.7 14.6V8.9"/><path d="M16.8 12.4V6.7"/></g>' +
    '</svg>';

  /* 제목·장 번호 비교용: 공백·문장부호·괄호 설명을 지운다 */
  function tidy(s) {
    return String(s == null ? '' : s)
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/[^0-9A-Za-z가-힣]/g, '')
      .toLowerCase();
  }
  function byNo(n) {
    for (var i = 0; i < DATA.list.length; i++) if (DATA.list[i][0] === n) return DATA.list[i];
    return null;
  }
  /* 「134장 아름다운 사랑을 나눠요」·「134장」·「찬양하세 134장 …」·「134」 → 134 */
  function noOf(txt) {
    var s = String(txt || '');
    var m = /(?:^|[^0-9])(\d{1,3})\s*(?:장|번|페이지)/.exec(s);
    if (m) return +m[1];
    var m2 = /^\s*(\d{1,3})\s+\S/.exec(s);
    if (m2) return +m2[1];
    /* 번호만 단독으로 적은 경우(134, 「 134 」)도 그 장으로 본다 */
    var m3 = /^\s*(\d{1,3})\s*$/.exec(s);
    if (m3) return +m3[1];
    return 0;
  }
  /* 곡 찾기: 장 번호 → 제목 정확 → 제목 포함 순. 못 찾으면 null */
  function find(txt) {
    var raw = String(txt == null ? '' : txt).trim();
    if (!raw) return null;
    var n = noOf(raw);
    if (n && byNo(n)) return byNo(n);
    var t = tidy(raw);
    if (!t) return null;
    var i, e, best = null;
    for (i = 0; i < DATA.list.length; i++) {
      e = DATA.list[i];
      if (tidy(e[3]) === t) return e;
    }
    for (i = 0; i < DATA.list.length; i++) {
      e = DATA.list[i];
      var k = tidy(e[3]);
      if (!k) continue;
      if (k.indexOf(t) >= 0 || t.indexOf(k) >= 0) {
        if (!best || k.length > tidy(best[3]).length) best = e;
      }
    }
    if (best) return best;
    /* 관리자 기본 목록(church_masters)에서 제목을 고친 곡: 바뀐 제목으로도 악보를 찾는다 */
    if (C.masters && C.masters.hymns) {
      var mh = C.masters.hymns();
      for (i = 0; i < mh.length; i++) {
        var mt = tidy(mh[i][1]);
        if (mt && (mt === t || mt.indexOf(t) >= 0 || t.indexOf(mt) >= 0)) {
          var me = byNo(parseFloat(mh[i][0]));
          if (me) return me;
        }
      }
    }
    return null;
  }
  C.scores = { data: DATA, find: find, noOf: noOf, tidy: tidy };

  function src(page) { return BASE + ('00' + page).slice(-3) + '.jpg'; }

  /* ---------- 큰 팝업 ---------- */
  var openOv = null;
  function open(entry) {
    if (openOv) { openOv.close(); openOv = null; }
    var ov = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(15,23,42,.72);z-index:100001;display:flex;align-items:center;justify-content:center;padding:0;');
    var bx = el('div', '', undefined, 'ch-score-ov');
    ov.appendChild(bx);
    var api = {
      ov: ov, bx: bx, close: function () {
        if (window.MH) window.MH.close(ov);
        if (ov.parentNode) ov.remove();
        openOv = null;
        document.removeEventListener('keydown', keys);
      }
    };
    ov.onclick = function (e) { if (e.target === ov) api.close(); };
    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, api.close);
    openOv = api;

    var cur = entry || null, page = cur ? cur[1] : 0, zoom = false, listOpen = !cur;

    /* 머리줄: 곡 이름 + 쪽 넘기기 + 크게 보기 + 닫기 */
    var head = el('div', '', undefined, 'ch-score-hd');
    var ttl = el('div', '', undefined, 'ch-score-ttl');
    var nav = el('div', '', undefined, 'ch-score-nav');
    var prevB = el('button', '', '◀', 'ch-btn sm'); prevB.type = 'button'; prevB.title = '이전 쪽';
    var pgTxt = el('span', '', '', 'ch-score-pg');
    var nextB = el('button', '', '▶', 'ch-btn sm'); nextB.type = 'button'; nextB.title = '다음 쪽';
    var zoomB = el('button', '', '크게', 'ch-btn sm'); zoomB.type = 'button'; zoomB.title = '악보를 원본 크기로 (좌우로 밀어서 보기)';
    var listB = el('button', '', '곡 찾기', 'ch-btn sm'); listB.type = 'button'; listB.title = '다른 곡 악보 찾기';
    var closeB = el('button', '', '✕', 'ch-btn sm'); closeB.type = 'button'; closeB.title = '닫기 (Esc)'; closeB.setAttribute('aria-label', '악보 닫기');
    nav.appendChild(prevB); nav.appendChild(pgTxt); nav.appendChild(nextB);
    nav.appendChild(zoomB); nav.appendChild(listB); nav.appendChild(closeB);
    head.appendChild(ttl); head.appendChild(nav);
    bx.appendChild(head);

    /* 악보 그림 */
    var bodyEl = el('div', '', undefined, 'ch-score-body');
    var img = el('img', '', undefined, 'ch-score-img');
    img.alt = '찬양하세 악보'; img.decoding = 'async';
    var msg = el('div', '', '', 'ch-score-msg');
    bodyEl.appendChild(img); bodyEl.appendChild(msg);
    bx.appendChild(bodyEl);

    /* 곡 찾기 목록 */
    var listWrap = el('div', '', undefined, 'ch-score-list');
    var q = el('input', '', undefined, 'ch-input');
    q.type = 'search'; q.placeholder = '곡 이름이나 장 번호 (예: 134, 사랑을 나눠요)';
    var items = el('div', '', undefined, 'ch-score-items');
    listWrap.appendChild(q); listWrap.appendChild(items);
    bx.appendChild(listWrap);

    function pagesOf(e) { return e ? e[2] : 0; }
    function paint() {
      ttl.textContent = cur ? (cur[0] + '장 · ' + cur[3]) : '찬양하세 악보';
      var n = pagesOf(cur);
      prevB.disabled = !(cur && page > cur[1]);
      nextB.disabled = !(cur && page < cur[1] + n - 1);
      pgTxt.textContent = cur ? (n > 1 ? ((page - cur[1] + 1) + '/' + n + '쪽') : '') : '';
      zoomB.textContent = zoom ? '맞춤' : '크게';
      zoomB.title = zoom ? '화면 폭에 맞추기' : '악보를 원본 크기로 (좌우로 밀어서 보기)';
      listB.textContent = listOpen ? '악보 보기' : '곡 찾기';
      bodyEl.className = 'ch-score-body' + (zoom ? ' zoom' : '') + (cur ? '' : ' off');
      listWrap.style.display = listOpen ? 'flex' : 'none';
      bodyEl.style.display = listOpen ? 'none' : 'flex';
      if (cur) {
        msg.textContent = '';
        img.style.visibility = '';
        img.src = src(page);
        img.alt = '찬양하세 ' + cur[0] + '장 ' + cur[3] + ' 악보 ' + page + '쪽';
      }
      buildList();
    }
    img.onerror = function () {
      img.style.visibility = 'hidden';
      msg.textContent = '악보 그림을 불러오지 못했습니다 (' + src(page) + ')';
    };
    img.onload = function () { img.style.visibility = ''; msg.textContent = ''; };

    var shown = [];
    function buildList() {
      while (items.firstChild) items.removeChild(items.firstChild);
      var k = tidy(q.value), kn = noOf(q.value);
      shown = DATA.list.filter(function (e) {
        if (!k && !kn) return true;
        if (kn && (e[0] === kn || String(e[0]).indexOf(String(kn)) === 0)) return true;
        return !!k && tidy(e[3]).indexOf(k) >= 0;
      });
      shown.slice(0, 300).forEach(function (e) {
        var b = el('button', '', undefined, 'ch-score-li' + (cur && cur[0] === e[0] ? ' on' : ''));
        b.type = 'button';
        b.appendChild(el('span', '', e[0] + '장', 'n'));
        b.appendChild(el('span', '', e[3], 't'));
        if (e[2] > 1) b.appendChild(el('span', '', e[2] + '쪽', 'c'));
        b.onclick = function () { cur = e; page = e[1]; listOpen = false; paint(); };
        items.appendChild(b);
      });
      if (!shown.length) items.appendChild(el('div', 'font-size:13px;color:#94a3b8;padding:8px;', '찾는 곡이 없습니다.'));
    }

    prevB.onclick = function () { if (cur && page > cur[1]) { page--; paint(); } };
    nextB.onclick = function () { if (cur && page < cur[1] + pagesOf(cur) - 1) { page++; paint(); } };
    zoomB.onclick = function () { zoom = !zoom; paint(); };
    listB.onclick = function () { listOpen = !listOpen; if (!listOpen && !cur) listOpen = true; paint(); };
    closeB.onclick = function () { api.close(); };
    q.oninput = buildList;

    function keys(e) {
      if (e.key === 'Escape') { api.close(); return; }
      if (listOpen) return;
      if (e.key === 'ArrowLeft' && prevB.disabled === false) { page--; paint(); }
      else if (e.key === 'ArrowRight' && nextB.disabled === false) { page++; paint(); }
    }
    document.addEventListener('keydown', keys);
    paint();
    return api;
  }
  C.openScore = function (txt) { return open(find(txt)); };
  C.scoreOpen = open;

  /* 창 제목 옆에 붙는 작은 악보 버튼 (유튜브 아이콘과 같은 22px) */
  C.scoreBtn = function (getText) {
    var b = el('button', '', undefined, 'ch-yt ch-score');
    b.type = 'button';
    b.title = '찬양하세 악보 보기';
    b.setAttribute('aria-label', '찬양하세 악보 보기');
    b.innerHTML = ICON;
    b.onclick = function (ev) {
      ev.preventDefault();
      var t = typeof getText === 'function' ? getText() : getText;
      return open(find(t));
    };
    return b;
  };
})();
