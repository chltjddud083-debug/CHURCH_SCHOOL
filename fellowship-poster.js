/* 교제록 포스터 (1226-8)
   참고 페이지(youth-fellowship-poster)의 입력 항목·실시간 포스터 미리보기·디자인 4종·색상 6종+직접 선택·
   단체사진(최대 4장)·기도 부탁 행 추가/삭제·PNG 이미지 저장/공유를 CHURCH_SCHOOL 교제록에 그대로 옮긴다.
   · 겉모습은 CHURCH_SCHOOL 기존 교제록·모달 스타일(흰 카드, #e2e8f0 테두리, 왼쪽 4px 로즈 #db2777 띠,
     기존 .ch-btn/.ch-input 버튼·세그먼트·입력, window.MH 뒤로가기)을 따른다.
   · 단체사진(base64)은 Firebase에 저장하지 않는다 — 기기 메모리에서만 쓰고 포스터 PNG에만 들어간다.
   · html2canvas@1.4.1 은 '포스터 이미지로 저장'을 누를 때만 CDN에서 동적으로 불러온다(첫 로딩 영향 0).
   사용:
     window.CHPoster.open({ el, NAMES, DOW, teachers, entry, id, canSave, save })
       entry  : 교제록 필드(기존 기록 또는 새 초안)
       id     : 기존 기록 id(없으면 새 초안)
       canSave: DB 저장 허용 여부(fellowCanEditEntry / fellowCanWrite)
       save   : function(fields) -> Promise — 교제록 DB 저장은 teachers.js 가 한다 */
(function () {
  if (!window.CH || !window.CH.el) return;
  var C = window.CH;

  var DESIGNS = [['clipboard', '클립보드'], ['minimal', '미니멀'], ['pastel', '파스텔'], ['dark', '모던다크']];
  /* 포스터 색상 프리셋 6종 — 참고 페이지와 같은 [이름, --y, --yb, --am] 세트 */
  var THEMES = [
    ['노랑', '#FBE88F', '#E4CF6E', '#E8B63A'],
    ['하늘', '#C4E2F7', '#92C6EA', '#3C94D6'],
    ['연두', '#D3EDB9', '#A9D684', '#5FAE3A'],
    ['분홍', '#FACFDD', '#EEA6BE', '#E0628C'],
    ['보라', '#DFD3F6', '#BFAAE9', '#8A62D6'],
    ['주황', '#FDDDB8', '#F2BA81', '#EE8A2A']
  ];
  var DEF_THEME = '#E8B63A';
  var H2C_URL = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  var h2cP = null;

  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function trim(v) { return String(v == null ? '' : v).trim(); }
  function hex6(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : ''; }
  function low(v) { return String(v || '').toLowerCase(); }
  function toHex(c) { var s = (+c).toString(16); return s.length < 2 ? '0' + s : s; }
  /* 직접 고른 색 c 로 --y(흰색 65% 섞기)·--yb(35%)·--am(원색) 세트를 만든다 */
  function mix(h, t) {
    var n = parseInt(String(h || DEF_THEME).replace('#', ''), 16);
    if (isNaN(n)) return h;
    return '#' + toHex(Math.round(((n >> 16) & 255) + (255 - ((n >> 16) & 255)) * t)) +
      toHex(Math.round(((n >> 8) & 255) + (255 - ((n >> 8) & 255)) * t)) +
      toHex(Math.round((n & 255) + (255 - (n & 255)) * t));
  }
  /* 이름은 쉼표·줄바꿈·띄어쓰기로 구분하고 중복은 뺀다 */
  function splitNames(v) {
    var out = [], seen = {};
    String(v == null ? '' : v).split(/[\s,，、;]+/).forEach(function (s) {
      s = s.trim(); if (!s || seen[s]) return; seen[s] = 1; out.push(s);
    });
    return out;
  }
  function validDate(s) {
    var v = String(s || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
    var y = +v.slice(0, 4), m = +v.slice(5, 7), d = +v.slice(8, 10), dt = new Date(y, m - 1, d);
    return (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) ? v : '';
  }
  function today() { var t = new Date(); return t.getFullYear() + '-' + p2(t.getMonth() + 1) + '-' + p2(t.getDate()); }

  /* html2canvas 1.4.1 — '포스터 이미지로 저장'을 처음 누를 때만 CDN에서 불러온다 */
  function loadH2C() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    if (!h2cP) {
      h2cP = new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = H2C_URL; s.async = true;
        s.onload = function () { if (window.html2canvas) res(window.html2canvas); else { h2cP = null; rej(new Error('load')); } };
        s.onerror = function () { h2cP = null; rej(new Error('load')); };
        document.head.appendChild(s);
      });
    }
    return h2cP;
  }

  function open(opt) {
    opt = opt || {};
    var el = C.el, NAMES = opt.NAMES || {}, DOW = opt.DOW || ['일', '월', '화', '수', '목', '금', '토'];
    var teachers = opt.teachers || {}, e0 = opt.entry || {};
    var dept = e0.dept === 'elem' ? 'elem' : 'kinder';
    var isNew = !opt.id;
    var photos = [];
    var state = {
      type: e0.type === '부서별교제' ? '부서별교제' : '전체교제',
      design: 'clipboard',
      theme: hex6(e0.theme) || DEF_THEME
    };
    DESIGNS.forEach(function (d) { if (d[0] === e0.design) state.design = d[0]; });

    /* 참석자 자유 기입 명단: 저장된 names/names2 가 있으면 그대로, 없으면(예전 교제록) attendees 교사 이름으로 채운다 */
    var hasSavedNames = (typeof e0.names === 'string' || typeof e0.names2 === 'string');
    function attendeeNames() {
      var out = [];
      (Array.isArray(e0.attendees) ? e0.attendees : []).forEach(function (tid) {
        var t = teachers[tid], nm = t && t.name ? String(t.name).trim() : '';
        if (nm && out.indexOf(nm) < 0) out.push(nm);
      });
      return out.join(', ');
    }
    var initNames = hasSavedNames ? (e0.names || '') : attendeeNames();
    var initNames2 = hasSavedNames ? (e0.names2 || '') : '';
    var initPray = [];
    if (Array.isArray(e0.pray)) {
      e0.pray.forEach(function (p) {
        if (Array.isArray(p) && (trim(p[0]) || trim(p[1]))) initPray.push([String(p[0] == null ? '' : p[0]), String(p[1] == null ? '' : p[1])]);
      });
    }
    if (!initPray.length) initPray.push(['', '']);

    /* ---------- 모달 뼈대 (window.MH 등록: 뒤로가기면 이 팝업만 닫힌다) ---------- */
    var ov = el('div', undefined, undefined, 'ch-modal-ov ch-tf-ov ch-tfp-ov');
    var panel = el('div', undefined, undefined, 'ch-tfp dept-' + dept + (isNew ? ' is-new' : ' is-edit'));
    ov.appendChild(panel);

    var hd = el('div', undefined, undefined, 'ch-tfp-hd');
    hd.appendChild(el('div', 'flex:1;min-width:0;font-weight:800;font-size:16px;color:#1e293b;', '🖼 교제록 포스터'));
    var closeB = el('button', '', '닫기', 'ch-btn sm ch-tfp-close'); closeB.type = 'button'; closeB.id = 'chTfpClose';
    hd.appendChild(closeB);
    panel.appendChild(hd);

    var body = el('div', undefined, undefined, 'ch-tfp-body');
    var formCol = el('div', undefined, undefined, 'ch-tfp-form');
    var pvCol = el('div', undefined, undefined, 'ch-tfp-pvcol');
    body.appendChild(formCol); body.appendChild(pvCol);
    panel.appendChild(body);

    function fs(title) {
      var box = el('div', undefined, undefined, 'ch-tfp-fs');
      var h = el('div', undefined, undefined, 'ch-tfp-fsh');
      h.appendChild(el('span', '', title, 'ch-tfp-fst'));
      box.appendChild(h);
      return { box: box, head: h };
    }
    function lab(text, input, extra) {
      var l = el('label', undefined, undefined, 'ch-tfp-l' + (extra ? ' ' + extra : ''));
      l.appendChild(el('span', '', text, 'ch-tfp-lt'));
      l.appendChild(input);
      return l;
    }
    function textInput(id, value, ph, extra) {
      var i = el('input', undefined, undefined, 'ch-input ch-tfp-inp' + (extra ? ' ' + extra : ''));
      i.type = 'text'; i.id = id; i.value = value || ''; if (ph) i.placeholder = ph;
      return i;
    }
    function area(id, value, ph, rows) {
      var t = el('textarea', undefined, undefined, 'ch-input ch-tfp-ta'); t.id = id; t.value = value || ''; if (ph) t.placeholder = ph; t.rows = rows || 2;
      return t;
    }
    function segButtons(box, items, cur) {
      items.forEach(function (it) {
        var b = el('button', '', it[1], 'ch-btn' + (it[0] === cur ? ' primary' : '')); b.type = 'button';
        b.setAttribute('data-val', it[0]); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', it[0] === cur ? 'true' : 'false');
        box.appendChild(b);
      });
      return box;
    }
    function paintSeg(box, picked) {
      Array.prototype.forEach.call(box.children, function (b) {
        var on = b === picked;
        b.className = 'ch-btn' + (on ? ' primary' : '');
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    }

    formCol.appendChild(el('p', undefined, '입력하면 포스터가 바로 만들어져요.', 'ch-tfp-lead'));

    /* ---------- 1) 모임 정보 ---------- */
    var s1 = fs('모임 정보'); formCol.appendChild(s1.box);
    var orgInp = textInput('chTfpOrg', e0.org || NAMES[dept] || '', '예: 유치부');
    s1.box.appendChild(lab('모임 이름', orgInp));
    var dateInp = el('input', undefined, undefined, 'ch-input ch-tfp-inp'); dateInp.type = 'date'; dateInp.id = 'chTfpDate';
    dateInp.value = validDate(e0.date) || today();
    s1.box.appendChild(lab('날짜', dateInp));
    var typeBox = el('div', undefined, undefined, 'ch-tfp-seg ch-tfp-type'); typeBox.setAttribute('role', 'radiogroup'); typeBox.setAttribute('aria-label', '교제 유형');
    segButtons(typeBox, [['전체교제', '전체교제'], ['부서별교제', '부서별교제']], state.type);
    s1.box.appendChild(el('div', '', '교제 유형', 'ch-tfp-lt ch-tfp-vt'));
    s1.box.appendChild(typeBox);
    var deptNameInp = textInput('chTfpDeptName', e0.deptName || '', '예: 찬양부');
    var deptW = lab('부서 이름', deptNameInp, 'ch-tfp-dw'); deptW.id = 'chTfpDeptW';
    deptW.hidden = state.type !== '부서별교제';
    s1.box.appendChild(deptW);
    var speakerInp = textInput('chTfpSpeaker', e0.speaker || '', '강사 이름');
    s1.box.appendChild(lab('강사', speakerInp));
    var topicInp = textInput('chTfpTopic', e0.topic || '', '예: 믿음으로 사는 청년');
    s1.box.appendChild(lab('말씀 주제', topicInp));

    /* ---------- 2) 디자인 타입 (4종) ---------- */
    var s2 = fs('디자인 타입'); formCol.appendChild(s2.box);
    var designBox = el('div', undefined, undefined, 'ch-tfp-seg ch-tfp-design'); designBox.setAttribute('role', 'radiogroup'); designBox.setAttribute('aria-label', '디자인 타입');
    segButtons(designBox, DESIGNS, state.design);
    s2.box.appendChild(designBox);

    /* ---------- 3) 포스터 색상 (프리셋 6종 + 직접 고르기) ---------- */
    var s3 = fs('포스터 색상'); formCol.appendChild(s3.box);
    var sw = el('div', undefined, undefined, 'ch-tfp-sw'); sw.id = 'chTfpSw'; sw.setAttribute('role', 'radiogroup'); sw.setAttribute('aria-label', '포스터 색상');
    var colorInp = el('input', undefined, undefined, 'ch-tfp-color'); colorInp.type = 'color'; colorInp.id = 'chTfpColor';
    colorInp.setAttribute('aria-label', '색상 직접 고르기'); colorInp.title = '직접 고르기';
    var swBtns = [];
    THEMES.forEach(function (t) {
      var b = el('button', undefined, undefined, 'ch-tfp-swbtn'); b.type = 'button';
      b.setAttribute('role', 'radio'); b.setAttribute('aria-label', t[0]); b.title = t[0];
      b.style.background = t[3]; b.setAttribute('data-theme', t[3]);
      b.setAttribute('aria-checked', 'false');
      sw.appendChild(b); swBtns.push(b);
    });
    sw.appendChild(colorInp);
    s3.box.appendChild(sw);
    s3.box.appendChild(el('p', undefined, '원하는 색이 없으면 오른쪽 끝의 색상 칸에서 직접 골라 보세요.', 'ch-tfp-hint'));

    /* ---------- 4) 참석자 (형제 명단 · 자매 명단) ---------- */
    var s4 = fs('참석자'); formCol.appendChild(s4.box);
    var cntEl = el('span', undefined, '', 'ch-tfp-fscnt'); cntEl.id = 'chTfpCnt';
    s4.head.appendChild(cntEl);
    s4.box.appendChild(el('p', undefined, '이름은 쉼표, 줄바꿈, 띄어쓰기로 구분해 주세요. 한쪽만 적어도 돼요.', 'ch-tfp-hint'));
    var namesInp = area('chTfpNames', initNames, '김하늘, 이서준, 박지우', 2);
    s4.box.appendChild(lab('형제 명단', namesInp));
    var names2Inp = area('chTfpNames2', initNames2, '최은서, 정하린', 2);
    s4.box.appendChild(lab('자매 명단', names2Inp));

    /* ---------- 5) 단체사진 (최대 4장) + 사진 설명 ---------- */
    var s5 = fs('단체사진'); formCol.appendChild(s5.box);
    var prow = el('div', undefined, undefined, 'ch-tfp-prow');
    var photoLab = el('label', undefined, undefined, 'ch-btn sm ch-tfp-photolab');
    var photoInp = el('input', undefined, undefined, 'ch-tfp-file'); photoInp.type = 'file'; photoInp.id = 'chTfpPhoto';
    photoInp.accept = 'image/*'; photoInp.multiple = true;
    photoLab.appendChild(photoInp);
    photoLab.appendChild(el('span', '', '사진 선택 (최대 4장)'));
    var photoName = el('span', undefined, '', 'ch-tfp-pname'); photoName.id = 'chTfpPhotoName';
    var photoClear = el('button', '', '사진 지우기', 'ch-btn sm ch-tfp-pclear'); photoClear.type = 'button'; photoClear.id = 'chTfpPhotoClear'; photoClear.hidden = true;
    prow.appendChild(photoLab); prow.appendChild(photoName); prow.appendChild(photoClear);
    s5.box.appendChild(prow);
    var capInp = textInput('chTfpCap', e0.cap || '', '예: 11월 7일 교제 후 단체사진');
    s5.box.appendChild(lab('사진 설명 (선택)', capInp));
    s5.box.appendChild(el('p', undefined, '사진은 이 기기에서만 쓰이고 서버에는 저장되지 않아요.', 'ch-tfp-hint'));

    /* ---------- 6) 교제 내용 (기존 교제록 content 와 같은 칸) ---------- */
    var s6 = fs('교제 내용'); formCol.appendChild(s6.box);
    var contentInp = area('chTfpContent', e0.content || '', '예: 말씀 후 부서별로 나눠 한 주간 은혜를 나눴어요.', 4);
    s6.box.appendChild(contentInp);

    /* ---------- 7) 기도 부탁 (행 추가/삭제, 교사 이름 자동완성) ---------- */
    var s7 = fs('기도 부탁'); formCol.appendChild(s7.box);
    s7.box.appendChild(el('p', undefined, '이름과 기도제목을 적어 주세요. 행을 추가해서 여러 명을 넣을 수 있어요.', 'ch-tfp-hint'));
    var rosterList = document.createElement('datalist'); rosterList.id = 'chTfpRoster';
    var rosterNames = [], seenR = {};
    Object.keys(teachers).forEach(function (tid) {
      var nm = teachers[tid] && teachers[tid].name ? String(teachers[tid].name).trim() : '';
      if (nm && !seenR[nm]) { seenR[nm] = 1; rosterNames.push(nm); }
    });
    rosterNames.sort(function (a, b) { return a.localeCompare(b, 'ko'); });
    rosterNames.forEach(function (nm) { var o = document.createElement('option'); o.value = nm; rosterList.appendChild(o); });
    s7.box.appendChild(rosterList);
    var prayRowsBox = el('div', undefined, undefined, 'ch-tfp-prays'); prayRowsBox.id = 'chTfpPrayRows';
    s7.box.appendChild(prayRowsBox);
    var addPrayB = el('button', '', '+ 기도 부탁 추가', 'ch-btn sm ch-tfp-addpray'); addPrayB.type = 'button'; addPrayB.id = 'chTfpAddPray';
    s7.box.appendChild(addPrayB);

    function prayRow(name, req) {
      var d = el('div', undefined, undefined, 'ch-tfp-pr');
      var n = el('input', undefined, undefined, 'ch-input ch-tfp-pn'); n.type = 'text'; n.placeholder = '이름'; n.value = name || '';
      n.setAttribute('list', 'chTfpRoster'); n.setAttribute('aria-label', '기도 부탁 이름');
      var q = el('input', undefined, undefined, 'ch-input ch-tfp-pq'); q.type = 'text'; q.placeholder = '기도제목'; q.value = req || '';
      q.setAttribute('aria-label', '기도제목');
      var x = el('button', '', '삭제', 'ch-btn sm ch-tfp-prdel'); x.type = 'button';
      x.onclick = function () { if (d.parentNode) d.parentNode.removeChild(d); render(); };
      d.appendChild(n); d.appendChild(q); d.appendChild(x);
      return d;
    }
    initPray.forEach(function (p) { prayRowsBox.appendChild(prayRow(p[0], p[1])); });
    addPrayB.onclick = function () { prayRowsBox.appendChild(prayRow('', '')); render(); };
    function getPray() {
      var out = [];
      Array.prototype.forEach.call(prayRowsBox.querySelectorAll('.ch-tfp-pr'), function (r) {
        var nm = trim(r.querySelector('.ch-tfp-pn').value), q = trim(r.querySelector('.ch-tfp-pq').value);
        if (nm || q) out.push([nm, q]);
      });
      return out;
    }

    /* ---------- 8) 교제록 서버 저장 (권한 있을 때만) ---------- */
    if (opt.canSave) {
      var s8 = el('div', undefined, undefined, 'ch-tfp-savebox');
      var dbSaveB = el('button', '', isNew ? '💾 교제록 저장' : '💾 수정 저장', 'ch-btn primary ch-tfp-dbsave'); dbSaveB.type = 'button'; dbSaveB.id = 'chTfpDbSave';
      var dbMsg = el('span', undefined, '', 'ch-tfp-dbmsg'); dbMsg.id = 'chTfpDbMsg'; dbMsg.setAttribute('role', 'status');
      s8.appendChild(dbSaveB); s8.appendChild(dbMsg);
      formCol.appendChild(s8);
      dbSaveB.onclick = function () {
        var dv = validDate(dateInp.value);
        if (!dv) { C.alert('날짜를 선택하세요.'); return; }
        dbSaveB.disabled = true; dbMsg.textContent = '저장하는 중…';
        Promise.resolve().then(function () { return opt.save(collect()); }).then(function () {
          dbMsg.textContent = '저장했어요.';
          closeNow();
        }, function (err) {
          dbSaveB.disabled = false;
          dbMsg.textContent = '저장하지 못했어요.' + (err && err.message ? ' ' + err.message : '');
        });
      };
    } else {
      formCol.appendChild(el('p', undefined, '보기 전용 — 저장은 이 교제록을 쓴 교사나 관리자만 할 수 있어요. 포스터 이미지는 자유롭게 저장할 수 있어요.', 'ch-tfp-rohint'));
    }

    /* ---------- 포스터 미리보기 (참고 페이지와 같은 구조, 값이 있는 섹션만 보인다) ---------- */
    pvCol.appendChild(el('div', undefined, '교제록 포스터 미리보기', 'ch-tfp-pvhd'));
    var pv = el('div', undefined, undefined, 'ch-tfp-pv');
    pv.id = 'chTfpPoster';
    pv.setAttribute('data-design', state.design);
    pvCol.appendChild(pv);

    function card(id) {
      var cd = el('div', undefined, undefined, 'ch-tfp-cd'); if (id) cd.id = id;
      var inn = el('div', undefined, undefined, 'ch-tfp-in');
      var pill = el('span', undefined, undefined, 'ch-tfp-pill');
      inn.appendChild(pill);
      cd.appendChild(inn);
      return { cd: cd, in: inn, pill: pill };
    }
    /* 1) 날짜·모임 이름·교제록·유형·참석자 */
    var c1 = card('');
    var pDate = el('span', undefined, '--.--.--', 'ch-tfp-pill'); pDate.id = 'chTfpPDate';
    c1.in.replaceChild(pDate, c1.pill);
    var pOrg = el('div', undefined, '', 'ch-tfp-t1'); pOrg.id = 'chTfpPOrg';
    var pT2 = el('div', undefined, '교제록', 'ch-tfp-t2');
    var pKind = el('div', undefined, '', 'ch-tfp-kind'); pKind.id = 'chTfpPKind';
    var pAtt = el('div', undefined, undefined, 'ch-tfp-att'); pAtt.id = 'chTfpPAtt'; pAtt.hidden = true;
    pAtt.appendChild(el('span', undefined, '함께해 주신 형제자매님들', 'ch-tfp-dk'));
    var pL1 = el('p', undefined, undefined, 'ch-tfp-nm'); pL1.id = 'chTfpPL1';
    var pL2 = el('p', undefined, undefined, 'ch-tfp-nm'); pL2.id = 'chTfpPL2';
    var pN = el('p', undefined, undefined, 'ch-tfp-nm ch-tfp-pn'); pN.id = 'chTfpPN';
    pAtt.appendChild(pL1); pAtt.appendChild(pL2); pAtt.appendChild(pN);
    c1.in.appendChild(pOrg); c1.in.appendChild(pT2); c1.in.appendChild(pKind); c1.in.appendChild(pAtt);
    pv.appendChild(c1.cd);

    /* 2) 오늘의 말씀 */
    var cW = card('chTfpPWord'); cW.cd.hidden = true;
    cW.pill.textContent = '오늘의 말씀';
    var pTopic = el('h4', undefined, '', 'ch-tfp-topic'); pTopic.id = 'chTfpPTopic';
    var pSpk = el('p', undefined, '', 'ch-tfp-spk'); pSpk.id = 'chTfpPSpk';
    cW.in.appendChild(pTopic); cW.in.appendChild(pSpk);
    pv.appendChild(cW.cd);

    /* 3) 단체사진 */
    var cP = card('chTfpPPhoto'); cP.cd.hidden = true;
    cP.pill.textContent = '단체사진';
    var pPics = el('div', undefined, undefined, 'ch-tfp-pics'); pPics.id = 'chTfpPPics';
    var pCap = el('p', undefined, '', 'ch-tfp-cap'); pCap.id = 'chTfpPCap'; pCap.hidden = true;
    cP.in.appendChild(pPics); cP.in.appendChild(pCap);
    pv.appendChild(cP.cd);

    /* 4) 교제 내용 */
    var cC = card('chTfpPContent'); cC.cd.hidden = true;
    cC.pill.textContent = '교제 내용';
    var pContent = el('p', undefined, '', 'ch-tfp-bd'); pContent.id = 'chTfpPContentText';
    cC.in.appendChild(pContent);
    pv.appendChild(cC.cd);

    /* 5) 기도 부탁 */
    var cR = card('chTfpPPray'); cR.cd.hidden = true;
    cR.pill.textContent = '기도 부탁';
    var pPrayList = el('ul', undefined, undefined, 'ch-tfp-pray'); pPrayList.id = 'chTfpPPrayList';
    cR.in.appendChild(pPrayList);
    pv.appendChild(cR.cd);

    /* 이미지 저장 버튼 */
    var savRow = el('div', undefined, undefined, 'ch-tfp-savrow');
    var saveImgB = el('button', '', '포스터 이미지로 저장', 'ch-btn primary ch-tfp-saveimg'); saveImgB.type = 'button'; saveImgB.id = 'chTfpSaveImg';
    var saveMsg = el('p', undefined, '', 'ch-tfp-savemsg'); saveMsg.id = 'chTfpSaveMsg'; saveMsg.setAttribute('role', 'status');
    savRow.appendChild(saveImgB);
    pvCol.appendChild(savRow);
    pvCol.appendChild(saveMsg);

    /* ---------- 동작 ---------- */
    function fit() {
      var w = pv.clientWidth;
      pv.style.fontSize = (w ? w / 28 : 12) + 'px';
    }
    function onResize() {
      if (ov.isConnected === false) { window.removeEventListener('resize', onResize); return; }
      fit();
    }

    function setTheme(y, yb, am) {
      pv.style.setProperty('--y', y);
      pv.style.setProperty('--yb', yb);
      pv.style.setProperty('--am', am);
      state.theme = am;
      pv.setAttribute('data-color', am);
    }
    function pickSwatch(on) {
      swBtns.forEach(function (b) { b.setAttribute('aria-checked', b === on ? 'true' : 'false'); });
    }
    function applyPreset(idx) {
      var t = THEMES[idx];
      setTheme(t[1], t[2], t[3]);
      pickSwatch(swBtns[idx]);
      colorInp.value = t[3];
    }
    function applyCustom(hex) {
      var c = hex6(hex) || DEF_THEME;
      setTheme(mix(c, 0.65), mix(c, 0.35), c);
      pickSwatch(null);
    }
    swBtns.forEach(function (b, i) { b.onclick = function () { applyPreset(i); }; });
    colorInp.oninput = function () { applyCustom(colorInp.value); };

    function render() {
      var org = trim(orgInp.value) || NAMES[dept] || '교제록';
      var dn = trim(deptNameInp.value);
      deptW.hidden = state.type !== '부서별교제';
      pKind.textContent = state.type === '부서별교제' ? (dn ? dn + ' 부서별교제' : '부서별교제') : '전체교제';
      pOrg.textContent = org;
      var dv = validDate(dateInp.value);
      if (dv) {
        var y = +dv.slice(0, 4), m = +dv.slice(5, 7), d = +dv.slice(8, 10);
        pDate.textContent = p2(y % 100) + '.' + p2(m) + '.' + p2(d) + ' (' + DOW[new Date(y, m - 1, d).getDay()] + ')';
      } else pDate.textContent = '--.--.--';

      var tp = trim(topicInp.value), sp = trim(speakerInp.value);
      cW.cd.hidden = !(tp || sp);
      pTopic.hidden = !tp; pTopic.textContent = tp;
      pSpk.hidden = !sp; pSpk.textContent = sp ? '강사 ' + sp : '';

      var ct = trim(contentInp.value);
      cC.cd.hidden = !ct; pContent.textContent = ct;

      cP.cd.hidden = !photos.length;
      pPics.textContent = '';
      photos.forEach(function (u) {
        var ph = el('div', undefined, undefined, 'ch-tfp-ph');
        var im = document.createElement('img'); im.src = u; im.alt = '단체사진';
        ph.appendChild(im); pPics.appendChild(ph);
      });
      var cp = trim(capInp.value);
      if (cp && photos.length) { pCap.hidden = false; pCap.textContent = cp; } else { pCap.hidden = true; pCap.textContent = ''; }

      var a = splitNames(namesInp.value), b = splitNames(names2Inp.value), n = a.length + b.length;
      cntEl.textContent = n ? n + '명' : '';
      pAtt.hidden = !n;
      pL1.hidden = !a.length; pL1.textContent = a.length ? '형제 : ' + a.join(', ') : '';
      pL2.hidden = !b.length; pL2.textContent = b.length ? '자매 : ' + b.join(', ') : '';
      pN.textContent = n ? '총 ' + n + '명' : '';

      var items = getPray();
      cR.cd.hidden = !items.length;
      pPrayList.textContent = '';
      items.forEach(function (it) {
        var li = document.createElement('li');
        if (it[0]) { var bb = document.createElement('b'); bb.textContent = it[0]; li.appendChild(bb); }
        li.appendChild(document.createTextNode((it[0] && it[1] ? ' — ' : '') + it[1]));
        pPrayList.appendChild(li);
      });

      fit();
    }

    function collect() {
      return {
        org: trim(orgInp.value),
        date: validDate(dateInp.value),
        type: state.type,
        deptName: state.type === '부서별교제' ? trim(deptNameInp.value) : '',
        speaker: trim(speakerInp.value),
        topic: trim(topicInp.value),
        design: state.design,
        theme: state.theme,
        names: trim(namesInp.value),
        names2: trim(names2Inp.value),
        cap: trim(capInp.value),
        content: trim(contentInp.value),
        pray: getPray()
      };
    }
    opt.collect = collect; /* 검증용 */

    /* 교제 유형 세그먼트 */
    typeBox.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('button[data-val]') : null;
      if (!b) return;
      state.type = b.getAttribute('data-val') === '부서별교제' ? '부서별교제' : '전체교제';
      paintSeg(typeBox, b);
      render();
      if (state.type === '부서별교제') { try { deptNameInp.focus(); } catch (x) {} }
    });
    /* 디자인 타입 세그먼트 */
    designBox.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('button[data-val]') : null;
      if (!b) return;
      state.design = b.getAttribute('data-val');
      pv.setAttribute('data-design', state.design);
      paintSeg(designBox, b);
      fit();
    });

    /* 단체사진: 긴 변 1400px 이하로 줄여 JPEG 0.85 → 미리보기 (DB에 저장하지 않음) */
    function resizePhoto(file) {
      return new Promise(function (res) {
        var u, im;
        try { u = URL.createObjectURL(file); im = new Image(); } catch (x) { res(''); return; }
        im.onload = function () {
          try {
            var r = Math.min(1, 1400 / Math.max(im.width, im.height, 1));
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.width * r)); c.height = Math.max(1, Math.round(im.height * r));
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            try { URL.revokeObjectURL(u); } catch (x) {}
            res(c.toDataURL('image/jpeg', 0.85));
          } catch (x) { res(''); }
        };
        im.onerror = function () { try { URL.revokeObjectURL(u); } catch (x) {} res(''); };
        im.src = u;
      });
    }
    function syncPhotos() {
      photoName.textContent = photos.length ? photos.length + '장 선택됨' : '';
      photoClear.hidden = !photos.length;
      render();
    }
    photoInp.onchange = function () {
      var files = Array.prototype.slice.call(photoInp.files || []).slice(0, 4);
      if (!files.length) { return; }
      Promise.all(files.map(resizePhoto)).then(function (arr) {
        photos = arr.filter(Boolean);
        syncPhotos();
      });
    };
    photoClear.onclick = function () { photos = []; try { photoInp.value = ''; } catch (x) {} syncPhotos(); };

    /* 포스터 이미지로 저장 — html2canvas 는 지금 처음 불러온다 */
    saveImgB.onclick = function () {
      saveMsg.textContent = '';
      saveImgB.disabled = true; saveMsg.textContent = '이미지를 만드는 중…';
      loadH2C().then(function (h2c) {
        var scale = Math.max(2, 1080 / (pv.clientWidth || 360));
        return h2c(pv, { scale: scale, backgroundColor: null, useCORS: true });
      }).then(function (canvas) {
        return new Promise(function (res) { canvas.toBlob(res, 'image/png'); });
      }).then(function (blob) {
        if (!blob) throw new Error('empty');
        var fname = '교제록_' + (validDate(dateInp.value) || 'poster') + '.png';
        var file = null;
        try { file = new File([blob], fname, { type: 'image/png' }); } catch (x) {}
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file] }).then(function () {
            saveMsg.textContent = '공유 창에서 ‘이미지 저장’을 누르면 사진첩에 저장돼요.';
          }, function (err) {
            if (err && err.name === 'AbortError') { saveMsg.textContent = ''; return; }
            downloadBlob(blob, fname);
            saveMsg.textContent = '저장했어요.';
          });
        }
        downloadBlob(blob, fname);
        saveMsg.textContent = '저장했어요.';
      }).catch(function () {
        saveMsg.textContent = '이미지를 만들지 못했어요. 화면을 캡처해 저장해 주세요.';
      }).then(function () { saveImgB.disabled = false; });
    };
    function downloadBlob(blob, fname) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = fname;
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (x) {} if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
    }

    formCol.addEventListener('input', render);
    formCol.addEventListener('change', render);

    /* 닫기 — window.MH 등록: 뒤로가기(popstate)면 포스터만 닫힌다 */
    function closeNow() {
      window.removeEventListener('resize', onResize);
      if (window.MH) { try { window.MH.close(ov); } catch (x) {} }
      if (ov.parentNode) ov.parentNode.removeChild(ov);
    }
    var guard = C.guardClose(panel, closeNow);
    closeB.onclick = function () { guard.close(); };
    ov.onclick = function (ev) { if (ev.target === ov) guard.close(); };

    /* 초기 색상: 저장된 theme 이 프리셋이면 그 색, 아니면 직접 고른 색으로 */
    var hitIdx = -1;
    THEMES.forEach(function (t, i) { if (low(t[3]) === low(state.theme)) hitIdx = i; });
    if (hitIdx >= 0) applyPreset(hitIdx); else applyCustom(state.theme);

    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, guard.close);
    window.addEventListener('resize', onResize);

    render();
    try { body.scrollTop = 0; } catch (x) {}
  }

  window.CHPoster = { open: open, THEMES: THEMES, DESIGNS: DESIGNS, mix: mix };
})();
