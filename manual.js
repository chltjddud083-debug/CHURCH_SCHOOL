/* 교사 매뉴얼(운영 기준) 탭
   - Firebase Realtime Database 경로: church_manual/<id> = { id, title, body, cat, order, updatedAt, updatedBy }
   - 열람: 로그인 여부와 상관없이 누구나 (공개 읽기)
   - 추가·수정·삭제: 관리자·부관리자(C.cls.canAdmin)만. 일반 교사는 읽기 전용
   - DB가 비어 있으면 실용적인 기본 예시 6개를 보여 주고, 관리자는 「기본 예시 채우기」로 저장하거나 바로 수정해 다듬는다
   - 검색: 초성·띄어쓰기·문장부호 무시(autocomplete.js 의 C.ac.rank)로 제목·본문을 바로 거른다 */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var PATH = C.MANUAL_PATH || 'church_manual';

  var CATS = [
    ['all', '전체'],
    ['worship', '예배·출석'],
    ['talent', '달란트'],
    ['finance', '회계·영수증'],
    ['role', '교사 역할'],
    ['safety', '안전·행사']
  ];
  var CATLABEL = {};
  CATS.forEach(function (c) { CATLABEL[c[0]] = c[1]; });

  var TEMPLATES = [
    {
      id: 'tpl-worship', cat: 'worship', order: 1, title: '주일 예배와 출석체크',
      body: '• 주일 교회학교 예배는 오전 9시 20분에 시작합니다. 담당 교사는 10분 전까지 반에 들어와 학생을 맞이합니다.\n• 출석은 주일 화면의 「학생관리 → 출석체크」에서 반별로 표시합니다. 지각은 「지각」, 결석은 사유를 함께 적습니다.\n• 결석한 학생은 그 주 안에 부모님께 연락해 안부를 확인합니다.'
    },
    {
      id: 'tpl-talent', cat: 'talent', order: 2, title: '달란트 지급과 사용',
      body: '• 달란트는 출석·암송·찬율·예배 태도 등 반에서 정한 기준에 따라 수업 후 지급합니다.\n• 지급·차감 내역은 「학생관리 → 달란트 현황」에서 학생별로 확인할 수 있습니다.\n• 달란트 사용(시장)은 부서 행사 전에 금액과 기간을 공지하고, 사용 내역을 꼭 기록합니다.'
    },
    {
      id: 'tpl-finance', cat: 'finance', order: 3, title: '회계·영수증 처리',
      body: '• 지출이 생기면 영수증 사진을 촬영해 「교회학교 회계」에 바로 올리고, 지출 결의서를 작성합니다.\n• 영수증에는 일자·가맹점·금액이 보이게 찍고, 카드 영수증과 함께 현금영수증도 첨부합니다.\n• 월 말에 이번 달 수입·지출을 마감해 담당 부장에게 보고합니다.'
    },
    {
      id: 'tpl-role', cat: 'role', order: 4, title: '반 담당 교사 역할',
      body: '• 반 담당 교사는 그 반 학생의 출석·달란트·생일·결석 사유를 챙깁니다.\n• 수업 전에 공과·찬율·암송·분반 활동을 준비하고, 수업 후에는 반 아이들의 기도제목을 나눕니다.\n• 새로 온 학생은 이름과 연락처를 확인해 학생관리에 등록하고, 첫 주에는 반 아이들이 먼저 인사하도록 돕습니다.'
    },
    {
      id: 'tpl-meet', cat: 'role', order: 5, title: '교사모임(수요·주일)',
      body: '• 수요 교사모임은 주일 전주 수요일에, 주일 교사모임은 주일 예배 후에 모입니다.\n• 모임에서는 다음 주 공과와 기도제목을 나누고, 회의록은 주일 화면의 교사모임 카드에 기록합니다.\n• 참석하지 못하면 담당 교무에게 미리 알립니다.'
    },
    {
      id: 'tpl-safety', cat: 'safety', order: 6, title: '행사 안전과 인솔',
      body: '• 야외 행사 전에는 인원·이동 경로·준비물·의료 약품을 점검하고, 반별 인솔 교사를 정합니다.\n• 이동 중에는 아이들의 이름을 수시로 세고, 어디로 가는지 부모님께 안내합니다.\n• 사고나 부상이 생기면 즉시 부장·담당 교사에게 알리고 보호자에게 연락합니다.'
    }
  ];

  function isAdmin(u) { return !!(u && C.cls && C.cls.canAdmin && C.cls.canAdmin(u)); }
  function adminOnly(u) { return isAdmin(u); }

  function req(id, method, body) {
    var url = C.FB + '/' + PATH + (id ? '/' + id : '') + '.json' + (method === 'GET' ? '?_=' + Date.now() : '');
    return fetch(url, {
      method: method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) {
          var msg = ''; try { var j = JSON.parse(t); msg = (j && j.error) || ''; } catch (e) {}
          throw new Error('서버 오류 (' + r.status + ')' + (msg ? ' — ' + msg : ''));
        }, function () { throw new Error('서버 오류 (' + r.status + ')'); });
      }
      return r.json().catch(function () { return null; });
    });
  }
  /* church_manual 값을 목록으로. 항목마다 id·title·body 를 갖춘다 */
  function normalize(data) {
    var out = [];
    if (!data || typeof data !== 'object') return out;
    Object.keys(data).forEach(function (k) {
      var r = data[k];
      if (!r || typeof r !== 'object' || !r.title) return;
      out.push({
        id: r.id || k, title: String(r.title || ''), body: String(r.body || ''),
        cat: CATLABEL[r.cat] && r.cat !== 'all' ? r.cat : 'worship',
        order: Number(r.order) || 0, updatedAt: Number(r.updatedAt) || 0, updatedBy: r.updatedBy || ''
      });
    });
    out.sort(function (a, b) { return (a.order || 0) - (b.order || 0) || (a.updatedAt || 0) - (b.updatedAt || 0) || a.title.localeCompare(b.title); });
    return out;
  }
  function fmtDate(ms) {
    if (!ms) return '';
    var d = new Date(ms), p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function normq(s) { return C.ac && C.ac.norm ? C.ac.norm(s) : String(s || '').toLowerCase().replace(/\s+/g, ''); }

  C.manualCats = CATS;
  C.manualTemplates = TEMPLATES;

  C.manualView = function (body, user) {
    var admin = adminOnly(user);
    var items = [], loaded = false, loadErr = '', usingSamples = false;
    var cat = 'all', query = '', openIds = {}, editingId = null, editDraft = null, msg = '';

    var root = el('div', '', undefined, 'ch-manual');
    body.appendChild(root);

    /* 머리말 */
    root.appendChild(el('div', '', '유초등부 운영 기준을 한곳에 모아 둡니다. 교사라면 누구나 읽을 수 있고, 수정은 관리자·부관리자만 할 수 있어요.', 'ch-manual-intro'));

    /* 검색 + 카테고리 */
    var bar = el('div', '', undefined, 'ch-manual-bar');
    var searchWrap = el('div', '', undefined, 'ch-manual-searchwrap');
    var search = el('input', '', undefined, 'ch-input ch-manual-search');
    search.type = 'search';
    search.placeholder = '🔍 기준 검색 (예: 달란트, ㅎㄱㅇㅅㅈ, 영수증)';
    search.setAttribute('aria-label', '교사 매뉴얼 검색');
    search.oninput = function () { query = search.value; paintList(); };
    searchWrap.appendChild(search);
    bar.appendChild(searchWrap);
    if (admin) {
      var addB = el('button', '', '+ 기준 추가', 'ch-btn primary ch-manual-add');
      addB.type = 'button'; addB.id = 'chManualAdd';
      addB.onclick = function () { startEdit('new'); };
      bar.appendChild(addB);
    }
    root.appendChild(bar);

    var cats = el('div', '', undefined, 'ch-manual-cats');
    CATS.forEach(function (c) {
      var b = el('button', '', c[1], 'ch-btn sm ch-manual-cat' + (c[0] === cat ? ' primary' : ''));
      b.type = 'button'; b.setAttribute('data-cat', c[0]);
      b.onclick = function () { cat = c[0]; paintCats(); paintList(); };
      cats.appendChild(b);
    });
    root.appendChild(cats);
    function paintCats() {
      [].forEach.call(cats.children, function (b) { b.className = 'ch-btn sm ch-manual-cat' + (b.getAttribute('data-cat') === cat ? ' primary' : ''); });
    }

    var noteBox = el('div', '', undefined, 'ch-manual-note');
    root.appendChild(noteBox);
    var formBox = el('div', '', undefined, 'ch-manual-formbox');
    root.appendChild(formBox);
    var msgBox = el('div', '', '', 'ch-manual-msg');
    root.appendChild(msgBox);
    var listBox = el('div', '', undefined, 'ch-manual-list');
    listBox.appendChild(el('div', '', '불러오는 중...', 'ch-manual-loading'));
    root.appendChild(listBox);

    function setMsg(t, err) { msg = t || ''; msgBox.textContent = msg; msgBox.style.color = err ? '#b91c1c' : '#0f766e'; }
    function visibleItems() {
      var src = items.length ? items : TEMPLATES.map(function (t) { return Object.assign({ sample: true }, t); });
      var filtered = src.filter(function (it) { return cat === 'all' || it.cat === cat; });
      if (!String(query || '').trim()) return filtered;
      var entries = filtered.map(function (it) {
        return { value: it.title, label: it.title, sub: CATLABEL[it.cat] || '', text: it.title + ' ' + (it.body || ''), item: it };
      });
      if (C.ac && C.ac.rank) return C.ac.rank(entries, query, 200).map(function (e) { return e.item; });
      var q = normq(query);
      return filtered.filter(function (it) { return normq(it.title + ' ' + it.body).indexOf(q) >= 0; });
    }

    function paintList() {
      listBox.textContent = '';
      var shown = visibleItems();
      if (loaded && !items.length) {
        noteBox.style.display = '';
        noteBox.textContent = '아직 등록된 운영 기준이 없어 기본 예시를 보여 주고 있어요. ' + (admin ? '관리자·부관리자는 「기본 예시 채우기」로 저장하거나, 각 항목을 바로 수정해 다듬을 수 있습니다.' : '관리자가 기준을 등록하면 여기에 표시됩니다.');
      } else {
        noteBox.style.display = loadErr ? '' : 'none';
        noteBox.textContent = loadErr ? ('기준을 불러오지 못했습니다: ' + loadErr + (admin ? '' : ' (기본 예시를 보여 줍니다)')) : '';
        if (!noteBox.textContent) noteBox.style.display = 'none';
      }
      if (admin && loaded && !items.length) {
        var seed = el('button', '', '📋 기본 예시 채우기', 'ch-btn ch-manual-seed');
        seed.type = 'button'; seed.id = 'chManualSeed';
        seed.onclick = seedDefaults;
        noteBox.appendChild(document.createTextNode(' '));
        noteBox.appendChild(seed);
        noteBox.style.display = '';
      }
      if (!shown.length) {
        listBox.appendChild(el('div', '', query ? '검색 결과가 없습니다.' : '등록된 기준이 없습니다.', 'ch-empty'));
        return;
      }
      shown.forEach(function (it, idx) {
        if (!it.id) it.id = 't' + idx;
        var card = el('div', '', undefined, 'ch-mitem' + (openIds[it.id] ? ' open' : ''));
        card.setAttribute('data-id', it.id);
        if (it.sample) card.className += ' sample';

        if (editingId === it.id) {
          card.appendChild(editForm(it));
          listBox.appendChild(card);
          return;
        }

        var hd = el('button', '', undefined, 'ch-mitem-hd');
        hd.type = 'button';
        hd.setAttribute('aria-expanded', openIds[it.id] ? 'true' : 'false');
        hd.appendChild(el('span', '', CATLABEL[it.cat] || '기타', 'ch-mitem-cat'));
        hd.appendChild(el('span', '', it.title, 'ch-mitem-t'));
        if (it.sample) hd.appendChild(el('span', '', '예시', 'ch-mitem-sample'));
        hd.appendChild(el('span', '', openIds[it.id] ? '▴' : '▾', 'ch-mitem-xi'));
        hd.onclick = function () { openIds[it.id] = !openIds[it.id]; paintList(); };
        card.appendChild(hd);

        var bd = el('div', '', undefined, 'ch-mitem-body');
        bd.style.display = openIds[it.id] ? 'block' : 'none';
        bd.appendChild(el('div', '', it.body || '', 'ch-mitem-text'));
        var meta = el('div', '', undefined, 'ch-mitem-meta');
        meta.textContent = (it.updatedBy ? '✏️ ' + it.updatedBy + ' · ' : '') + (fmtDate(it.updatedAt) || (it.sample ? '기본 예시' : ''));
        bd.appendChild(meta);
        if (admin && !it.sample) {
          var acts = el('div', '', undefined, 'ch-mitem-acts');
          var eb = el('button', '', '수정', 'ch-btn sm ch-mitem-edit'); eb.type = 'button';
          eb.onclick = function () { startEdit(it.id, it); };
          var db = el('button', '', '삭제', 'ch-btn sm danger ch-mitem-del'); db.type = 'button';
          db.onclick = function () { removeItem(it); };
          acts.appendChild(eb); acts.appendChild(db);
          bd.appendChild(acts);
        }
        card.appendChild(bd);
        listBox.appendChild(card);
      });
    }

    function startEdit(id, rec) {
      if (!admin) return;
      editingId = id;
      var src = rec || (id === 'new' ? { title: '', body: '', cat: cat === 'all' ? 'worship' : cat } : null);
      if (!src && id !== 'new') src = items.filter(function (it) { return it.id === id; })[0];
      editDraft = { id: id, title: src ? src.title : '', body: src ? src.body : '', cat: src ? src.cat : 'worship' };
      if (id !== 'new') openIds[id] = true;
      formBox.textContent = '';
      if (id === 'new') {
        var box = el('div', '', undefined, 'ch-mitem editing new');
        box.appendChild(editForm(editDraft));
        formBox.appendChild(box);
        var first = box.querySelector('input');
        if (first) try { first.focus(); } catch (e) {}
      }
      paintList();
      if (id !== 'new') {
        var active = listBox.querySelector('.ch-mitem.editing');
        if (active && active.scrollIntoView) try { active.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }
    }
    function editForm(draft) {
      var isNew = draft.id === 'new' || !draft.id;
      var box = el('div', '', undefined, 'ch-manual-form');
      box.appendChild(el('div', '', isNew ? '➕ 새 기준 추가' : '✏️ 기준 수정', 'ch-manual-formt'));
      box.appendChild(el('label', '', '제목', 'ch-flabel'));
      var ti = el('input', '', undefined, 'ch-input ch-manual-title'); ti.type = 'text'; ti.maxLength = 80; ti.value = draft.title || '';
      ti.placeholder = '예: 주일 예배와 출석체크'; box.appendChild(ti);
      box.appendChild(el('label', '', '분류', 'ch-flabel'));
      var sel = el('select', '', undefined, 'ch-input ch-manual-catsel');
      CATS.forEach(function (c) {
        if (c[0] === 'all') return;
        var o = document.createElement('option'); o.value = c[0]; o.textContent = c[1]; sel.appendChild(o);
      });
      sel.value = draft.cat || 'worship'; box.appendChild(sel);
      box.appendChild(el('label', '', '내용', 'ch-flabel'));
      var bo = el('textarea', '', undefined, 'ch-input ch-manual-body'); bo.rows = 8; bo.value = draft.body || '';
      bo.placeholder = '교사들이 따를 기준을 적어 주세요. 줄바꿈으로 항목을 나누면 보기 좋습니다.'; box.appendChild(bo);
      var err = el('div', '', '', 'ch-manual-msg'); box.appendChild(err);
      var acts = el('div', '', undefined, 'ch-actions');
      var sv = el('button', '', '저장', 'ch-btn primary ch-manual-save'); sv.type = 'button';
      var cn = el('button', '', '취소', 'ch-btn ch-manual-cancel'); cn.type = 'button';
      cn.onclick = function () { editingId = null; editDraft = null; formBox.textContent = ''; paintList(); };
      sv.onclick = function () {
        if (!admin) return;
        var title = ti.value.trim(), bd = bo.value.trim(), c = sel.value;
        if (!title) { err.style.color = '#b91c1c'; err.textContent = '제목을 입력하세요.'; try { ti.focus(); } catch (e) {} return; }
        if (!bd) { err.style.color = '#b91c1c'; err.textContent = '내용을 입력하세요.'; try { bo.focus(); } catch (e) {} return; }
        var id = isNew ? ('m' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)) : draft.id;
        var old = items.filter(function (it) { return it.id === id; })[0];
        var rec = {
          id: id, title: title, body: bd, cat: c,
          order: old && old.order ? old.order : Date.now(),
          updatedAt: Date.now(), updatedBy: user && user.name ? user.name : ''
        };
        sv.disabled = true; cn.disabled = true;
        err.style.color = '#64748b'; err.textContent = '저장 중...';
        req('/' + id, 'PUT', rec).then(function () {
          editingId = null; editDraft = null; formBox.textContent = '';
          setMsg(isNew ? '기준을 추가했습니다.' : '기준을 수정했습니다.');
          load();
        }).catch(function (e) {
          sv.disabled = false; cn.disabled = false;
          err.style.color = '#b91c1c'; err.textContent = '저장 실패: ' + e.message;
        });
      };
      acts.appendChild(sv); acts.appendChild(cn);
      box.appendChild(acts);
      return box;
    }

    function removeItem(it) {
      if (!admin) return;
      if (!confirm('「' + it.title + '」 기준을 삭제할까요?')) return;
      req('/' + it.id, 'DELETE').then(function () {
        setMsg('기준을 삭제했습니다.');
        load();
      }).catch(function (e) { setMsg('삭제 실패: ' + e.message, true); });
    }
    function seedDefaults() {
      if (!admin) return;
      var payload = {};
      var now = Date.now();
      TEMPLATES.forEach(function (t, i) {
        payload[t.id] = { id: t.id, title: t.title, body: t.body, cat: t.cat, order: t.order || (i + 1), updatedAt: now, updatedBy: user && user.name ? user.name : '' };
      });
      setMsg('기본 예시를 저장하는 중...');
      req('', 'PATCH', payload).then(function () {
        setMsg('기본 예시 6개를 저장했습니다. 이제 자유롭게 고치거나 지워 주세요.');
        load();
      }).catch(function (e) { setMsg('기본 예시 저장 실패: ' + e.message, true); });
    }

    function load() {
      req('', 'GET').then(function (d) {
        items = normalize(d);
        loaded = true; loadErr = '';
        paintList();
      }).catch(function (e) {
        loaded = true; loadErr = e.message; items = [];
        paintList();
      });
    }
    paintList();
    load();
    return root;
  };
})();
