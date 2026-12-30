/* 엑셀처럼 쓰는 입력 표: 드래그 선택, 복사/잘라내기/붙여넣기(여러 칸), Delete, 채우기 핸들(드래그), 머리글·왼쪽 열 고정 */
(function () {
  var C = window.CH = window.CH || {};
  var el = C.el || function (t, css, txt, cls) { var e = document.createElement(t); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };

  /* wrap 안의 table(td마다 input이 하나씩)을 엑셀처럼 만든다. opts: {addRow(): tr, freeze: 고정할 왼쪽 열 수} */
  C.gridEnhance = function (wrap, opts) {
    opts = opts || {};
    var tb = wrap.querySelector('table'), tbody = tb.tBodies[0];
    var anchor = null, focus = null, dragging = false, filling = false, fillEnd = null, handle = null, origRange = null;

    function rows() { return [].slice.call(tbody.rows); }
    function pos(td) { var tr = td.parentNode; return { r: rows().indexOf(tr), c: [].indexOf.call(tr.cells, td) }; }
    function cell(r, c) { var tr = tbody.rows[r]; return tr ? tr.cells[c] : null; }
    function inp(td) { return td && td.firstChild; }
    function range() {
      if (!anchor || !focus) return null;
      return { r0: Math.min(anchor.r, focus.r), r1: Math.max(anchor.r, focus.r), c0: Math.min(anchor.c, focus.c), c1: Math.max(anchor.c, focus.c) };
    }
    function multi() { var g = range(); return g && (g.r1 > g.r0 || g.c1 > g.c0); }
    function paint() {
      [].forEach.call(tb.querySelectorAll('td.gsel'), function (t) { t.classList.remove('gsel'); });
      if (handle && handle.parentNode) handle.parentNode.removeChild(handle);
      var g = range(); if (!g) return;
      if (!multi() && !filling) return;
      for (var r = g.r0; r <= g.r1; r++) for (var c = g.c0; c <= g.c1; c++) { var td = cell(r, c); if (td) td.classList.add('gsel'); }
      var last = cell(g.r1, g.c1);
      if (last && !filling) {
        if (!handle) { handle = el('div', 'position:absolute;right:-1px;bottom:-1px;width:9px;height:9px;background:#2563eb;border:1px solid #fff;cursor:crosshair;z-index:5;'); handle.className = 'ghandle'; }
        last.appendChild(handle);
      }
    }
    function clearSel() { anchor = focus = null; paint(); }

    wrap.addEventListener('mousedown', function (e) {
      if (e.target === handle) {
        e.preventDefault(); filling = true; fillEnd = null; origRange = range(); return;
      }
      var td = e.target.closest ? e.target.closest('td') : null;
      if (!td || !tb.contains(td)) { clearSel(); return; }
      var p = pos(td);
      if (e.shiftKey && anchor) focus = p; else { anchor = focus = p; }
      dragging = true; paint();
    });
    function over(e) {
      var td = e.target && e.target.closest ? e.target.closest('td') : null;
      if (!td || !tb.contains(td)) return;
      var p = pos(td);
      if (filling) {
        var o = origRange; if (!o) return;
        fillEnd = Math.max(o.r1, p.r);
        [].forEach.call(tb.querySelectorAll('td.gsel'), function (t) { t.classList.remove('gsel'); });
        for (var r = o.r0; r <= fillEnd; r++) for (var c = o.c0; c <= o.c1; c++) { var t2 = cell(r, c); if (t2) t2.classList.add('gsel'); }
        return;
      }
      if (!dragging) return;
      if (p.r !== focus.r || p.c !== focus.c) { focus = p; paint(); var s = window.getSelection && window.getSelection(); if (s) s.removeAllRanges(); }
    }
    wrap.addEventListener('mouseover', over);

    // 터치: 칸을 길게 누른 뒤 드래그하면 범위 선택, 파란 점을 끌면 채우기. 그냥 밀면 스크롤.
    var tTimer = null, tMode = false, tx = 0, ty = 0;
    wrap.addEventListener('touchstart', function (e) {
      var t = e.touches[0]; tx = t.clientX; ty = t.clientY; clearTimeout(tTimer);
      if (e.target === handle) { tMode = true; filling = true; fillEnd = null; origRange = range(); return; }
      var td = e.target.closest ? e.target.closest('td') : null;
      if (!td || !tb.contains(td)) return;
      tTimer = setTimeout(function () {
        tMode = true; var p = pos(td); anchor = focus = p; dragging = true;
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        if (navigator.vibrate) navigator.vibrate(15);
        paint(); td.classList.add('gsel');
      }, 280);
    }, { passive: true });
    wrap.addEventListener('touchmove', function (e) {
      var t = e.touches[0];
      if (!tMode) { if (Math.abs(t.clientX - tx) > 8 || Math.abs(t.clientY - ty) > 8) clearTimeout(tTimer); return; }
      e.preventDefault();
      over({ target: document.elementFromPoint(t.clientX, t.clientY) });
    }, { passive: false });
    function tEnd() { clearTimeout(tTimer); if (tMode) { tMode = false; document.dispatchEvent(new Event('mouseup')); } }
    wrap.addEventListener('touchend', tEnd); wrap.addEventListener('touchcancel', tEnd);
    document.addEventListener('mouseup', function () {
      if (filling) {
        filling = false;
        var o = origRange;
        if (o && fillEnd != null && fillEnd > o.r1) {
          var n = o.r1 - o.r0 + 1;
          for (var r = o.r1 + 1; r <= fillEnd; r++) for (var c = o.c0; c <= o.c1; c++) {
            var from = cell(o.r0 + ((r - o.r1 - 1) % n), c), to = cell(r, c);
            if (from && to) { inp(to).value = inp(from).value; inp(to).dispatchEvent(new Event('input', { bubbles: true })); }
          }
          anchor = { r: o.r0, c: o.c0 }; focus = { r: fillEnd, c: o.c1 };
        }
        origRange = null; paint(); return;
      }      dragging = false;
    });

    function text(g) {
      var out = [];
      for (var r = g.r0; r <= g.r1; r++) { var line = []; for (var c = g.c0; c <= g.c1; c++) line.push(inp(cell(r, c)).value); out.push(line.join('\t')); }
      return out.join('\n');
    }
    function textSelected() { var i = document.activeElement; return i && i.tagName === 'INPUT' && i.selectionStart !== i.selectionEnd; }
    wrap.addEventListener('copy', function (e) {
      if (!multi() || textSelected()) return;
      e.clipboardData.setData('text/plain', text(range())); e.preventDefault();
    });
    wrap.addEventListener('cut', function (e) {
      if (!multi() || textSelected()) return;
      e.clipboardData.setData('text/plain', text(range())); e.preventDefault(); clearVals();
    });
    function clearVals() {
      var g = range(); if (!g) return;
      for (var r = g.r0; r <= g.r1; r++) for (var c = g.c0; c <= g.c1; c++) { var i = inp(cell(r, c)); if (i.value) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } }
    }
    wrap.addEventListener('keydown', function (e) {
      if (multi() && (e.key === 'Delete' || e.key === 'Backspace') && !textSelected()) { e.preventDefault(); clearVals(); return; }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D') && multi()) {
        e.preventDefault(); var g = range();
        for (var r = g.r0 + 1; r <= g.r1; r++) for (var c = g.c0; c <= g.c1; c++) { var i = inp(cell(r, c)); i.value = inp(cell(g.r0, c)).value; i.dispatchEvent(new Event('input', { bubbles: true })); }
        return;
      }
      var t = e.target;
      if (t.tagName !== 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
      /* 1226-28: 한글 IME 조합 중 Enter(조합 확정)는 칸 이동으로 처리하지 않는다 */
      if (e.isComposing || e.keyCode === 229) return;
      var td = t.parentNode, p = pos(td), nx = null;
      if (e.key === 'ArrowDown' || e.key === 'Enter') nx = cell(p.r + 1, p.c);
      else if (e.key === 'ArrowUp') nx = cell(p.r - 1, p.c);
      else if (e.key === 'ArrowRight' && t.selectionStart === t.value.length) nx = cell(p.r, p.c + 1);
      else if (e.key === 'ArrowLeft' && t.selectionStart === 0) nx = cell(p.r, p.c - 1);
      if (nx) { e.preventDefault(); inp(nx).focus(); inp(nx).select(); anchor = focus = pos(nx); paint(); }
    });
    wrap.addEventListener('paste', function (e) {
      var t = (e.clipboardData || window.clipboardData).getData('text');
      if (!t) return;
      var g = range(), start;
      if (g && multi()) start = { r: g.r0, c: g.c0 };
      else { var td0 = e.target.closest ? e.target.closest('td') : null; if (!td0) return; start = pos(td0); }
      var single = !/[\t\n]/.test(t.replace(/\r?\n$/, ''));
      if (single && !(g && multi())) return;
      e.preventDefault();
      if (single) {
        var v = t.replace(/\r?\n$/, '').trim();
        for (var r = g.r0; r <= g.r1; r++) for (var c = g.c0; c <= g.c1; c++) { var i = inp(cell(r, c)); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }
        return;
      }
      var lines = t.replace(/\r/g, '').replace(/\n+$/, '').split('\n'), maxC = 0;
      lines.forEach(function (ln, li) {
        var tr = tbody.rows[start.r + li];
        if (!tr && opts.addRow) tr = opts.addRow();
        if (!tr) return;
        var parts = ln.split('\t'); maxC = Math.max(maxC, parts.length);
        parts.forEach(function (v, k) { var td = tr.cells[start.c + k]; if (td) { inp(td).value = v.trim(); inp(td).dispatchEvent(new Event('input', { bubbles: true })); } });
      });
      anchor = { r: start.r, c: start.c }; focus = { r: start.r + lines.length - 1, c: Math.min(tbody.rows[0].cells.length - 1, start.c + maxC - 1) };
      refresh(); paint();
    });

    /* 왼쪽 열 고정 */
    function refresh() {
      var n = opts.freeze || 0; if (!n) return;
      var ths = tb.tHead.rows[0].cells, left = 0, lefts = [];
      for (var i = 0; i < n && i < ths.length; i++) { lefts.push(left); left += ths[i].offsetWidth; }
      lefts.forEach(function (l, i) {
        var h = ths[i]; h.style.position = 'sticky'; h.style.left = l + 'px'; h.style.zIndex = 4; h.style.top = '0';
        rows().forEach(function (tr) { var td = tr.cells[i]; if (!td) return; td.style.position = 'sticky'; td.style.left = l + 'px'; td.style.zIndex = 2; td.style.background = '#f8fafc'; td.style.boxShadow = i === lefts.length - 1 ? '2px 0 0 #cbd5e1' : ''; });
      });
    }
    setTimeout(refresh, 0); setTimeout(refresh, 300);
    window.addEventListener('resize', refresh);
    return { refresh: refresh };
  };

  /* 간단한 입력 표 만들기: cols=머리글, init=초기 값 */
  C.makeGrid = function (cols, nrows, init, opts) {
    opts = opts || {};
    var wrap = el('div', '', undefined, 'ch-gridwrap');
    var tb = el('table', '', undefined, 'ch-grid');
    var hr = el('tr'); cols.forEach(function (n) { hr.appendChild(el('th', '', n)); });
    var th = el('thead'); th.appendChild(hr); tb.appendChild(th);
    var tbody = el('tbody'); tb.appendChild(tbody); wrap.appendChild(tb);
    var enh;
    function addRow(vals, sid) {
      var tr = el('tr');
      if (sid) tr.setAttribute('data-sid', sid);
      cols.forEach(function (n, i) { var td = el('td'), x = el('input'); x.type = 'text'; x.value = (vals && vals[i]) || ''; td.appendChild(x); tr.appendChild(td); });
      tbody.appendChild(tr); if (enh) enh.refresh();
      return tr;
    }
    // init 항목: 값 배열([..]) 이거나 {id, values:[..]} (id 는 tr 의 data-sid 로 붙는다)
    (init || []).forEach(function (r) {
      if (Array.isArray(r)) addRow(r);
      else addRow(r && r.values, r && r.id ? String(r.id) : '');
    });
    for (var i = (init || []).length; i < nrows; i++) addRow();
    enh = C.gridEnhance(wrap, { addRow: function () { return addRow(); }, freeze: opts.freeze || 0 });
    var add = el('button', '', '+ 줄 추가', 'ch-btn sm'); add.type = 'button';
    add.onclick = function () { addRow().firstChild.firstChild.focus(); };
    return {
      el: wrap, add: add, addRow: addRow,
      trs: function () { return [].slice.call(tbody.children); },
      rows: function () {
        return [].map.call(tbody.children, function (tr) { return [].map.call(tr.children, function (td) { return td.firstChild.value.trim(); }); })
          .filter(function (r) { return r.some(Boolean); });
      }
    };
  };
})();
