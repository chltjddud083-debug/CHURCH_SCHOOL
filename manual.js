/* 교사 매뉴얼(운영 기준) 탭
   - Firebase Realtime Database 경로: church_manual/<id> = { id, title, body, cat, div, checklist, order, updatedAt, updatedBy }
   - 첨부 링크: church_manual_links/<id> = { id, title, url, div, order, updatedAt, updatedBy } (파일은 올리지 않고 외부 링크만 저장)
   - 직접 업로드: 파일 선택 → 공유 폴더에 저장 → 파일 링크를 첨부 목록에 자동 추가.
     1순위: 소유자 계정으로 실행되는 Apps Script 웹앱 통로(church_manual_drive/uploadUrl, 기본값 DEFAULT_UPLOAD_URL).
       올리는 사람은 구글 로그인을 하지 않고, 앱 로그인 토큰(Firebase)으로만 검증한다. 파일은 2MB 조각으로 나눠 보낸다.
     통로 주소가 없을 때만 예전 방식(올리는 사람 구글 계정 OAuth)으로 동작한다.
     OAuth 클라이언트 ID는 기본값(DEFAULT_DRIVE_CLIENT_ID)을 쓰고, 관리자가 church_manual_drive/clientId 에 다른 ID를 저장하면 그 값이 우선한다(공개 식별자라 비밀 아님)
   - 분류 목록: church_manual_cats/<id> = { id, name, order, updatedAt } (없으면 기본 분류 6개)
   - 열람: 탭 권한(featView 'manual')이 '없음'이 아니면 누구나 (권한 미설정 기존 회원은 열람 기본, 비로그인도 열람)
   - 글 추가·수정·삭제: C.canEditManual(관리자·부관리자 또는 '수정' 권한을 받은 회원)
   - 분류 관리(분류 추가·이름 변경·삭제): 오너·부관리자(canAdmin)만
   - DB가 비어 있으면 실용적인 기본 예시 6개를 보여 주고, 수정 권한이 있으면 「기본 예시 채우기」로 저장하거나 바로 수정해 다듬는다
   - 검색: 초성·띄어쓰기·문장부호 무시(autocomplete.js 의 C.ac.rank)로 제목·본문을 바로 거른다 */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var PATH = C.MANUAL_PATH || 'church_manual';
  var CATS_PATH = 'church_manual_cats';
  var LINKS_PATH = 'church_manual_links';
  var FOLDER_URL = 'https://drive.google.com/drive/folders/1cGBhy7lonQEqdBohVNpChJ8GUfpf25FF'; /* 첨부 파일 공유 폴더(링크 있는 사람 누구나 올리기 가능) */
  var DRIVE_FOLDER_ID = '1cGBhy7lonQEqdBohVNpChJ8GUfpf25FF';
  var DRIVE_CFG_PATH = 'church_manual_drive';
  var DEFAULT_DRIVE_CLIENT_ID = '437775893145-o1eo77qfqjjmmga2mkvsd2a11mtjgm28.apps.googleusercontent.com'; /* 직접 업로드 기본 클라이언트 ID(공개 식별자) */
  var DEFAULT_UPLOAD_URL = 'https://script.google.com/macros/s/AKfycbzVyhHYaTZTyQw-J4jSWbkUSc7EkRwNzQubtPKQIkW-FZUPgd2pT5tW_9RdqmECh_E0wQ/exec'; /* 로그인 없는 업로드 통로(Apps Script 웹앱) 기본 주소. 관리자가 다른 주소를 저장하면 그 값이 우선한다 */
  var UPLOAD_CHUNK = 2 * 1024 * 1024; /* 조각 크기(256KB 배수). 62MB급 파일도 나눠 보낸다 */
  function normUploadUrl(v) {
    var u = normUrl(v);
    return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : '';
  }
  var DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive'; /* 공유 폴더(앱이 만들지 않음)에 넣으려면 drive.file 로는 부족하다 */
  function normClientId(v) {
    var t = String(v == null ? '' : v).trim();
    return /^[\w-]+\.apps\.googleusercontent\.com$/.test(t) ? t : '';
  }

  /* 기본 분류 (저장된 분류가 없을 때 쓰는 기본값) */
  var CATS = [
    ['all', '전체'],
    ['worship', '예배·출석'],
    ['talent', '달란트'],
    ['finance', '회계·영수증'],
    ['role', '교사 역할'],
    ['safety', '안전·행사']
  ];
  var DEFAULT_CATS = CATS.filter(function (c) { return c[0] !== 'all'; }).map(function (c, i) { return { id: c[0], name: c[1], order: i + 1 }; });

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
  function canEditUser(u) { return !!(C.canEditManual ? C.canEditManual(u) : isAdmin(u)); }
  function fb(path, method, body) {
    var url = C.FB + '/' + path + '.json' + (method === 'GET' ? '?_=' + Date.now() : '');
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
  function normCats(data) {
    var out = [];
    if (data && typeof data === 'object') {
      Object.keys(data).forEach(function (k) {
        var r = data[k]; if (!r) return;
        if (typeof r === 'string') { if (r.trim()) out.push({ id: k, name: r.trim(), order: 0 }); return; }
        if (typeof r === 'object' && r.name) out.push({ id: r.id || k, name: String(r.name).trim(), order: Number(r.order) || 0, updatedAt: Number(r.updatedAt) || 0 });
      });
    }
    out.sort(function (a, b) { return (a.order || 0) - (b.order || 0) || a.id.localeCompare(b.id); });
    if (!out.length) return DEFAULT_CATS.map(function (c) { return { id: c.id, name: c.name, order: c.order }; });
    return out;
  }
  /* church_manual 값을 목록으로. 항목마다 id·title·body 를 갖춘다 */
  function normalize(data, cats) {
    var out = [], ids = {}, list = [], i;
    for (i = 0; i < (cats || []).length; i++) { ids[cats[i].id] = 1; }
    var fallback = ids['etc'] ? 'etc' : ((cats && cats[0]) ? cats[0].id : 'worship');
    if (!data || typeof data !== 'object') return out;
    Object.keys(data).forEach(function (k) {
      var r = data[k];
      if (!r || typeof r !== 'object' || !r.title) return;
      out.push({
        id: r.id || k, title: String(r.title || ''), body: String(r.body || ''),
        cat: ids[r.cat] ? r.cat : fallback, rawCat: r.cat || '', div: normDiv(r.div), checklist: normChecklist(r.checklist), attachments: normAttachments(r.attachments),
        order: Number(r.order) || 0, updatedAt: Number(r.updatedAt) || 0, updatedBy: r.updatedBy || ''
      });
    });
    out.sort(function (a, b) { return (a.order || 0) - (b.order || 0) || (a.updatedAt || 0) - (b.updatedAt || 0) || a.title.localeCompare(b.title); });
    return out;
  }
  var DIVS = [['common','공통'],['kinder','유치부'],['elem','초등부']];
  function normDiv(v){ return v==='kinder'||v==='elem' ? v : 'common'; }
  function normChecklist(v){
    var arr = Array.isArray(v) ? v : (typeof v==='string' ? v.split(/\r?\n/) : (v&&typeof v==='object'?Object.keys(v).sort().map(function(k){return v[k];}):[]));
    return arr.map(function(x){return String(x==null?'':x).trim().replace(/^[-•☐☑]\s*/,'');}).filter(Boolean).slice(0,100);
  }
  /* 첨부 링크 주소 검사: http/https 만 허용하고, 스킴 없이 붙여넣으면 https:// 를 붙인다 */
  function normUrl(v) {
    var u = String(v == null ? '' : v).trim();
    if (!u || /\s/.test(u)) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
    try {
      var parsed = new URL(u);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      if (!parsed.hostname || parsed.hostname.indexOf('.') < 0) return '';
      return parsed.href;
    } catch (e) { return ''; }
  }
  function normAttachments(v) {
    var arr = Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).sort().map(function (k) { return v[k]; }) : []);
    var out = [];
    arr.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var url = normUrl(r.url), title = String(r.title || '').trim();
      if (url && title) out.push({ title: title, url: url });
    });
    return out.slice(0, 50);
  }
  function normLinks(data) {
    var out = [];
    if (!data || typeof data !== 'object') return out;
    Object.keys(data).forEach(function (k) {
      var r = data[k];
      if (!r || typeof r !== 'object') return;
      var url = normUrl(r.url), title = String(r.title || '').trim();
      if (!url || !title) return;
      out.push({ id: r.id || k, title: title, url: url, div: normDiv(r.div),
        order: Number(r.order) || 0, updatedAt: Number(r.updatedAt) || 0, updatedBy: r.updatedBy || '' });
    });
    out.sort(function (a, b) { return (a.order || 0) - (b.order || 0) || (a.updatedAt || 0) - (b.updatedAt || 0) || a.title.localeCompare(b.title); });
    return out;
  }
  /* ---------- 1226-10: 첨부파일 앱 안 미리보기 ----------
     Google Drive/문서 주소에서 파일 ID를 추출해 drive.google.com/file/d/<ID>/preview 를 iframe 으로 띄운다.
     파일 ID가 없는 일반 외부 링크는 기존처럼 새 탭(target=_blank)으로 연다. */
  function driveFileId(u) {
    var s = String(u == null ? '' : u).trim();
    if (!s) return '';
    var p;
    try { p = new URL(s); } catch (e) { return ''; }
    var host = p.hostname.toLowerCase();
    if (!/(^|\.)google\.com$/.test(host) && !/(^|\.)googleusercontent\.com$/.test(host)) return '';
    var m = p.pathname.match(/\/(?:file|document|spreadsheets|presentation|forms|drawings)\/d\/([A-Za-z0-9_-]+)/);
    if (m && /^[A-Za-z0-9_-]{10,}$/.test(m[1])) return m[1];
    if (/^drive\.google\.com$|^drive\.usercontent\.google\.com$|^docs\.google\.com$|^docs\.googleusercontent\.com$/.test(host)) {
      var id = p.searchParams.get('id');
      if (id && /^[A-Za-z0-9_-]{10,}$/.test(id)) return id;
    }
    return '';
  }
  function drivePreviewUrl(u) {
    var id = driveFileId(u);
    return id ? 'https://drive.google.com/file/d/' + id + '/preview' : '';
  }
  C.manualDriveFileId = driveFileId;
  C.manualDrivePreviewUrl = drivePreviewUrl;
  function openManualPreview(title, url) {
    var pv = drivePreviewUrl(url);
    if (!pv) return false;
    var old = document.getElementById('chManualPreviewOv');
    if (old && old.__chClose) { try { old.__chClose(); } catch (e) {} }
    var ov = el('div', '', undefined, 'ch-manual-preview-ov'); ov.id = 'chManualPreviewOv';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', String(title || '첨부파일 미리보기'));
    var box = el('div', '', undefined, 'ch-manual-preview');
    var hd = el('div', '', undefined, 'ch-manual-preview-hd');
    hd.appendChild(el('div', '', String(title || '첨부파일'), 'ch-manual-preview-t'));
    var nt = el('a', '', '새 탭', 'ch-btn sm ch-manual-preview-new'); nt.href = url; nt.target = '_blank'; nt.rel = 'noopener noreferrer';
    nt.title = '새 탭에서 원본 열기';
    var xb = el('button', '', '✕', 'ch-btn sm ch-manual-preview-x'); xb.type = 'button'; xb.setAttribute('aria-label', '미리보기 닫기'); xb.title = '닫기';
    hd.appendChild(nt); hd.appendChild(xb);
    box.appendChild(hd);
    var fr = document.createElement('iframe');
    fr.className = 'ch-manual-preview-frame'; fr.src = pv;
    fr.setAttribute('title', title || '첨부파일 미리보기'); fr.setAttribute('allow', 'autoplay');
    box.appendChild(fr);
    ov.appendChild(box);
    document.body.appendChild(ov);
    var closed = false;
    function onKey(e) { if (e && e.key === 'Escape') close(); }
    function close() {
      if (closed) return; closed = true;
      if (window.MH) { try { window.MH.close(ov); } catch (e) {} }
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      document.removeEventListener('keydown', onKey, true);
    }
    ov.__chClose = close;
    xb.onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    document.addEventListener('keydown', onKey, true);
    if (window.MH) { try { window.MH.open(ov, close); } catch (e) {} }
    return true;
  }
  C.manualOpenPreview = openManualPreview;
  function manualAttLink(a) {
    var link = el('a', '', '🔗 ' + a.title, 'ch-manual-link');
    link.href = a.url;
    if (drivePreviewUrl(a.url)) {
      link.className += ' ch-manual-preview-link';
      link.setAttribute('role', 'button');
      link.title = '앱에서 미리보기';
      link.onclick = function (e) {
        if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button != null && e.button !== 0))) return;
        if (e && e.preventDefault) e.preventDefault();
        openManualPreview(a.title, a.url);
      };
    } else {
      link.target = '_blank'; link.rel = 'noopener noreferrer';
    }
    return link;
  }
  function fmtDate(ms) {
    if (!ms) return '';
    var d = new Date(ms), p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function normq(s) { return C.ac && C.ac.norm ? C.ac.norm(s) : String(s || '').toLowerCase().replace(/\s+/g, ''); }

  C.manualCats = CATS;
  C.manualTemplates = TEMPLATES;
  C.manualDivs = DIVS; C.manualNormChecklist = normChecklist;
  C.manualNormLinks = normLinks; C.manualNormUrl = normUrl; C.manualNormClientId = normClientId; C.manualNormAttachments = normAttachments; C.manualNormUploadUrl = normUploadUrl;

  C.manualView = function (body, user) {
    var canEdit = canEditUser(user);
    var canView = !user || !C.featView || C.featView(user, 'manual');
    var root = el('div', '', undefined, 'ch-manual');
    body.appendChild(root);
    if (!canView) {
      root.appendChild(el('div', '', '🔒 교사 매뉴얼 열람 권한이 없습니다. 관리자에게 요청하세요.', 'ch-manual-lock'));
      return root;
    }
    var admin = canEdit;
    var adminOnly = isAdmin(user); /* 분류 관리는 오너·부관리자만 */
    var items = [], cats = normCats(null), links = [], linkFormOpen = false, loaded = false, loadErr = '', usingSamples = false;
    var driveClientId = DEFAULT_DRIVE_CLIENT_ID, uploadUrl = DEFAULT_UPLOAD_URL, driveCfgOpen = false, upload = null, popupItem = null, popupEdit = false; /* upload={name,pct,xhr,cancelled} */
    var cat = 'all', divTab = 'common', query = '', openIds = {}, editingId = null, editDraft = null, msg = '', catAdmin = false;
    /* 1225-210: 부서 탭·분류 칩을 기억하고 뒤로가기 역순(히스토리 state.sub)으로 되돌린다 */
    try { var sdv = sessionStorage.getItem('church_manual_div'); if (sdv === 'common' || sdv === 'kinder' || sdv === 'elem') divTab = sdv; } catch (e) {}
    try { var sct = sessionStorage.getItem('church_manual_cat'); if (sct) cat = sct; } catch (e) {}
    try { sessionStorage.setItem('church_manual_div', divTab); sessionStorage.setItem('church_manual_cat', String(cat)); } catch (e) {}
    function pushManualHist() {
      try { sessionStorage.setItem('church_manual_div', divTab); sessionStorage.setItem('church_manual_cat', String(cat)); } catch (e) {}
      try { if (window.NAV && window.NAV.pushSub) window.NAV.pushSub('manual'); } catch (e) {}
    }

    function catName(id) {
      for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i].name;
      return '기타';
    }
    function hasCat(id) { for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return true; return false; }

    /* 머리말 안내 문구는 두지 않는다 — 화면 위쪽을 비워 기준 목록이 바로 보이게 */

    var divTabs = el('div', '', undefined, 'ch-manual-divtabs');
    DIVS.forEach(function(d){
      var b=el('button','',d[1],'ch-btn ch-manual-divtab'+(divTab===d[0]?' primary':''));
      b.type='button'; b.setAttribute('data-div',d[0]);
      b.onclick=function(){divTab=d[0]; pushManualHist(); paintDivTabs(); paintLinks(); paintList();};
      divTabs.appendChild(b);
    });
    root.appendChild(divTabs);
    function paintDivTabs(){
      Array.prototype.forEach.call(divTabs.children,function(b){
        var on=b.getAttribute('data-div')===divTab;
        /* 1225-212: 다른 탭과 같은 세그먼트 스타일(.ch-manual-divtabs 트랙 + .ch-btn / .primary 알약) */
        b.className='ch-btn ch-manual-divtab'+(on?' primary':'');
        b.setAttribute('aria-pressed',on?'true':'false');
      });
    }
    paintDivTabs();
    /* 위쪽 한 줄: 검색 + 자주 쓰는 버튼(기준 추가·분류 관리), 그 아래 분류 칩 한 줄 */
    var bar = el('div', '', undefined, 'ch-manual-bar');
    var searchWrap = el('div', '', undefined, 'ch-manual-searchwrap');
    var search = el('input', '', undefined, 'ch-input ch-manual-search');
    search.type = 'search';
    search.placeholder = '🔍 기준 검색 (예: 달란트, 영수증)';
    search.setAttribute('aria-label', '교사 매뉴얼 검색');
    search.oninput = function () { query = search.value; paintList(); };
    searchWrap.appendChild(search);
    bar.appendChild(searchWrap);
    if (admin) {
      var addB = el('button', '', '+ 추가', 'ch-btn primary ch-manual-add');
      addB.type = 'button'; addB.id = 'chManualAdd';
      addB.title = '새 기준 추가';
      addB.setAttribute('aria-label', '새 기준 추가');
      addB.onclick = function () { startEdit('new'); };
      bar.appendChild(addB);
    }
    if (adminOnly) {
      var cmB = el('button', '', '⚙ 분류', 'ch-btn ch-manual-catadmin-btn');
      cmB.type = 'button'; cmB.id = 'chManualCatAdmin';
      cmB.title = '분류 관리';
      cmB.setAttribute('aria-label', '분류 관리');
      cmB.onclick = function () { catAdmin = !catAdmin; paintCatAdmin(); };
      if (C.adminMark) C.adminMark(cmB);
      bar.appendChild(cmB);
    }
    root.appendChild(bar);

    var catsWrap = el('div', '', undefined, 'ch-manual-catswrap');
    var catsEl = el('div', '', undefined, 'ch-manual-cats');
    catsWrap.appendChild(catsEl);
    root.appendChild(catsWrap);
    var catAdminBox = el('div', '', undefined, 'ch-manual-catadmin');
    root.appendChild(catAdminBox);

    function paintCats() {
      catsEl.textContent = '';
      var allB = el('button', '', '전체', 'ch-btn sm ch-manual-cat' + (cat === 'all' ? ' primary' : ''));
      allB.type = 'button'; allB.setAttribute('data-cat', 'all');
      allB.onclick = function () { cat = 'all'; pushManualHist(); paintCats(); paintList(); };
      catsEl.appendChild(allB);
      cats.forEach(function (c) {
        var b = el('button', '', c.name, 'ch-btn sm ch-manual-cat' + (c.id === cat ? ' primary' : ''));
        b.type = 'button'; b.setAttribute('data-cat', c.id);
        b.onclick = function () { cat = c.id; pushManualHist(); paintCats(); paintList(); };
        catsEl.appendChild(b);
      });
    }

    var noteBox = el('div', '', undefined, 'ch-manual-note');
    root.appendChild(noteBox);
    var formBox = el('div', '', undefined, 'ch-manual-formbox');
    root.appendChild(formBox);
    var msgBox = el('div', '', '', 'ch-manual-msg');
    root.appendChild(msgBox);
    var linksBox = el('div', '', undefined, 'ch-manual-links');
    root.appendChild(linksBox);
    var listBox = el('div', '', undefined, 'ch-manual-list');
    listBox.appendChild(el('div', '', '불러오는 중...', 'ch-manual-loading'));
    root.appendChild(listBox);
    var popupBox = el('div', '', undefined, 'ch-manual-popupbox');
    root.appendChild(popupBox);

    function setMsg(t, err) { msg = t || ''; msgBox.textContent = msg; msgBox.style.color = err ? '#b91c1c' : '#0f766e'; }
    /* 첨부 링크: 지금 탭(공통·유치부·초등부)에 붙은 외부 링크만 보여 준다.
       파일은 올리지 않으므로 용량 부담이 없고, 누르면 새 창으로 열린다 */
    function paintLinks() {
      /* 예전 탭 단위 링크가 남아 있을 때만 맨 아래에 보여 준다(데이터 보존). 없으면 아무것도 표시하지 않는다 */
      linksBox.textContent = '';
      var mine = links.filter(function (l) { return normDiv(l.div) === divTab; });
      if (!mine.length) { linksBox.style.display = 'none'; return; }
      linksBox.style.display = '';
      var hd = el('div', '', undefined, 'ch-manual-links-hd');
      hd.appendChild(el('span', '', '📎 기존 첨부 링크', 'ch-manual-links-t'));
      linksBox.appendChild(hd);
      mine.forEach(function (l) {
        var row = el('div', '', undefined, 'ch-manual-linkrow');
        row.appendChild(manualAttLink(l));
        if (admin) {
          var db = el('button', '', '삭제', 'ch-btn sm danger ch-manual-link-del'); db.type = 'button';
          db.onclick = function () { removeLink(l); };
          row.appendChild(db);
        }
        linksBox.appendChild(row);
      });
    }
    /* ---------- 직접 업로드: 파일 선택 → 공유 폴더 → 링크 자동 추가 ---------- */
    function paintUpload(box, draft, repaint) {
      var wrap = el('div', '', undefined, 'ch-manual-upload');
      if (upload) {
        wrap.appendChild(el('div', '', '⬆️ 올리는 중: ' + upload.name + ' (' + upload.pct + '%)', 'ch-manual-upload-t'));
        var barOut = el('div', '', undefined, 'ch-manual-upload-bar');
        var barIn = el('div', '', undefined, 'ch-manual-upload-fill');
        barIn.style.width = upload.pct + '%';
        barOut.appendChild(barIn); wrap.appendChild(barOut);
        var cb = el('button', '', '업로드 취소', 'ch-btn sm danger ch-manual-upload-cancel'); cb.type = 'button';
        cb.onclick = function () { if (upload) { upload.cancelled = true; if (upload.xhr) try { upload.xhr.abort(); } catch (e) {} } };
        wrap.appendChild(cb);
        box.appendChild(wrap);
        return;
      }
      if (uploadUrl || driveClientId) {
        var ub = el('button', '', '⬆️ 파일 올려서 바로 첨부', 'ch-btn primary ch-manual-upload-btn'); ub.type = 'button';
        ub.onclick = function () { pickAndUpload(draft, repaint); };
        wrap.appendChild(ub);
        wrap.appendChild(el('div', '', uploadUrl
          ? '파일을 고르면 바로 첨부 폴더에 올라가고 링크가 자동으로 붙습니다. 구글 로그인은 필요 없습니다.'
          : '파일을 고르면 첨부 폴더에 올라가고 링크가 이 탭에 자동으로 붙습니다. 처음 한 번은 구글 계정 허용이 필요합니다.', 'ch-manual-folder-hint'));
      }
      if (adminOnly) {
        var gb = el('button', '', driveCfgOpen ? '설정 닫기' : '⚙ 직접 업로드 설정', 'ch-btn sm ch-manual-drive-cfg-btn'); gb.type = 'button';
        gb.onclick = function () { driveCfgOpen = !driveCfgOpen; repaint(); };
        wrap.appendChild(gb);
        if (driveCfgOpen) {
          var uu = el('input', '', undefined, 'ch-input ch-manual-upload-url');
          uu.type = 'url'; uu.placeholder = '로그인 없는 업로드 주소 (script.google.com/.../exec)';
          uu.value = uploadUrl || '';
          uu.setAttribute('aria-label', '업로드 통로 주소');
          var ci = el('input', '', undefined, 'ch-input ch-manual-drive-clientid');
          ci.type = 'text'; ci.placeholder = 'OAuth 클라이언트 ID (…apps.googleusercontent.com)';
          ci.value = driveClientId || '';
          ci.setAttribute('aria-label', '구글 OAuth 클라이언트 ID');
          var sv2 = el('button', '', '저장', 'ch-btn sm primary ch-manual-drive-cfg-save'); sv2.type = 'button';
          sv2.onclick = function () { saveDriveCfg(uu.value, ci.value, sv2, repaint); };
          wrap.appendChild(uu); wrap.appendChild(ci); wrap.appendChild(sv2);
        }
      }
      box.appendChild(wrap);
    }
    function saveDriveCfg(urlV, idV, btn, repaint) {
      if (!adminOnly) return;
      var url = String(urlV || '').trim() ? normUploadUrl(urlV) : '';
      if (String(urlV || '').trim() && !url) { if (C.alert) C.alert('업로드 주소 형식이 올바르지 않습니다.\nhttps://script.google.com/macros/s/…/exec 주소를 그대로 붙여넣어 주세요.'); return; }
      var id = normClientId(idV);
      if (!id) { if (C.alert) C.alert('클라이언트 ID 형식이 올바르지 않습니다.\n…apps.googleusercontent.com 으로 끝나는 값을 그대로 붙여넣어 주세요.'); return; }
      if (btn) btn.disabled = true;
      fb(DRIVE_CFG_PATH, 'PATCH', { clientId: id, uploadUrl: url || null }).then(function () {
        driveClientId = id; uploadUrl = url; driveCfgOpen = false;
        setMsg('직접 업로드 설정을 저장했습니다.');
        if (repaint) repaint();
      }).catch(function (e) {
        if (btn) btn.disabled = false;
        setMsg('설정 저장 실패: ' + e.message, true);
      });
    }
    function pickAndUpload(draft, repaint) {
      if (!admin || upload) return;
      var inp = document.createElement('input');
      inp.type = 'file'; inp.className = 'ch-manual-upload-input'; inp.style.display = 'none';
      inp.onchange = function () {
        var f = inp.files && inp.files[0];
        if (inp.parentNode) inp.parentNode.removeChild(inp);
        if (f) startUpload(f, draft, repaint);
      };
      document.body.appendChild(inp);
      inp.click();
    }
    function loadGis() {
      return new Promise(function (resolve, reject) {
        if (window.google && window.google.accounts && window.google.accounts.oauth2) return resolve();
        var sc = document.createElement('script');
        sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
        sc.onload = function () { resolve(); };
        sc.onerror = function () { reject(new Error('구글 로그인 스크립트를 불러오지 못했습니다.')); };
        document.head.appendChild(sc);
      });
    }
    function driveToken() {
      return loadGis().then(function () {
        return new Promise(function (resolve, reject) {
          var tc = window.google.accounts.oauth2.initTokenClient({
            client_id: driveClientId, scope: DRIVE_SCOPE,
            callback: function (r) {
              if (r && r.access_token) resolve(r.access_token);
              else reject(new Error('구글 계정 허용이 완료되지 않았습니다.'));
            },
            error_callback: function (e) { reject(new Error('구글 계정 허용 창이 닫혔거나 차단됐습니다.')); }
          });
          tc.requestAccessToken();
        });
      });
    }
    /* 재개 가능 업로드 세션을 만들고, 본문을 한 번에 보내되 진행률을 표시한다(62MB급도 가능) */
    function resumableUpload(token, file, onPct, state) {
      return fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': file.type || 'application/octet-stream',
          'X-Upload-Content-Length': String(file.size)
        },
        body: JSON.stringify({ name: file.name, parents: [DRIVE_FOLDER_ID], mimeType: file.type || 'application/octet-stream' })
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('업로드 시작 실패 (' + r.status + ')'); });
        var loc = r.headers.get('Location');
        if (!loc) throw new Error('업로드 주소를 받지 못했습니다.');
        return new Promise(function (resolve, reject) {
          var xhr = new XMLHttpRequest();
          state.xhr = xhr;
          xhr.open('PUT', loc, true);
          xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
          xhr.upload.onprogress = function (e) {
            if (e.lengthComputable) onPct(Math.min(99, Math.floor(e.loaded * 100 / e.total)));
          };
          xhr.onload = function () {
            if (xhr.status >= 200 && xhr.status < 300) {
              try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(new Error('업로드 결과를 읽지 못했습니다.')); }
            } else reject(new Error('업로드 실패 (' + xhr.status + ')'));
          };
          xhr.onerror = function () { reject(new Error('네트워크 오류로 업로드가 끊겼습니다.')); };
          xhr.onabort = function () { reject(new Error('cancelled')); };
          xhr.send(file);
        });
      });
    }
    /* 로그인 없는 업로드: 앱 로그인 토큰과 함께 파일 조각을 통로(Apps Script 웹앱)로 보낸다 */
    function appToken() {
      if (window.FBA && window.FBA.fresh) return window.FBA.fresh();
      return Promise.resolve(null);
    }
    function gatewayPost(body) {
      /* text/plain 단순 요청이라야 브라우저 사전 확인 없이 통로에 닿는다 */
      return fetch(uploadUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { throw new Error('업로드 통로 응답을 읽지 못했습니다.'); }); })
        .then(function (j) {
          if (!j || !j.ok) throw new Error((j && j.error) || '업로드 통로에서 거절했습니다.');
          return j;
        });
    }
    function chunkToB64(file, start, end) {
      return file.slice(start, end).arrayBuffer().then(function (buf) {
        var bytes = new Uint8Array(buf), bin = '', STEP = 32768;
        for (var i = 0; i < bytes.length; i += STEP) {
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + STEP));
        }
        return btoa(bin);
      });
    }
    function gatewayUpload(file, onPct, state) {
      return appToken().then(function (token) {
        if (!token) throw new Error('앱 로그인 정보를 찾지 못했습니다. 로그아웃 후 다시 로그인한 뒤 시도해 주세요.');
        return gatewayPost({ action: 'init', token: token, name: file.name, mime: file.type || 'application/octet-stream', size: file.size })
          .then(function (init) {
            state.uploadId = init.uploadId;
            var start = 0;
            function next() {
              if (state.cancelled) {
                return gatewayPost({ action: 'abort', token: token, uploadId: init.uploadId }).catch(function () {})
                  .then(function () { throw new Error('cancelled'); });
              }
              var end = Math.min(file.size, start + UPLOAD_CHUNK);
              return chunkToB64(file, start, end).then(function (data) {
                return gatewayPost({ action: 'chunk', token: token, uploadId: init.uploadId, start: start, data: data });
              }).then(function (r) {
                start = r.offset;
                onPct(Math.min(99, Math.floor(start * 100 / file.size)));
                if (r.done) return r;
                return next();
              });
            }
            return next();
          });
      });
    }
    function startUpload(file, draft, repaint) {
      upload = { name: file.name, pct: 0, xhr: null, cancelled: false };
      repaint();
      var job = uploadUrl
        ? gatewayUpload(file, function (pct) { if (upload) { upload.pct = pct; repaint(); } }, upload)
            .then(function (r) { return { id: r.id, webViewLink: r.url }; })
        : driveToken().then(function (token) {
          if (upload && upload.cancelled) throw new Error('cancelled');
          return resumableUpload(token, file, function (pct) {
            if (upload) { upload.pct = pct; repaint(); }
          }, upload);
        });
      job.then(function (res) {
        upload = null;
        var url = normUrl(res && res.webViewLink) || (res && res.id ? 'https://drive.google.com/file/d/' + res.id + '/view' : '');
        if (!url) throw new Error('파일 링크를 받지 못했습니다. 첨부 폴더에서 확인해 주세요.');
        draft.attachments = normAttachments(draft.attachments);
        draft.attachments.push({ title: file.name.replace(/\.[^.]+$/, '') || file.name, url: url });
        setMsg('파일을 올렸습니다. 매뉴얼을 저장하면 첨부가 붙습니다.');
        repaint();
      }).catch(function (e) {
        var wasCancelled = (upload && upload.cancelled) || e.message === 'cancelled';
        upload = null;
        repaint();
        if (wasCancelled) { setMsg('업로드를 취소했습니다.'); return; }
        var msg = '파일 업로드 실패: ' + e.message + '\n다시 시도하거나, 📁 첨부 폴더에 직접 올려 주세요.';
        if (C.alert) C.alert(msg); else setMsg(msg, true);
      });
    }
    async function removeLink(l) {
      if (!admin) return;
      if (!(await C.confirm('「' + l.title + '」 링크를 삭제할까요?\n(원본 파일은 지워지지 않습니다)'))) return;
      fb(LINKS_PATH + '/' + l.id, 'DELETE').then(function () {
        setMsg('링크를 삭제했습니다.');
        load();
      }).catch(function (e) { setMsg('링크 삭제 실패: ' + e.message, true); });
    }
    function visibleItems() {
      var src = items.length ? items : TEMPLATES.map(function (t) { return Object.assign({ sample: true, cat: hasCat(t.cat) ? t.cat : (hasCat('etc') ? 'etc' : (cats[0] ? cats[0].id : 'worship')) }, t); });
      var filtered = src.filter(function (it) { return normDiv(it.div) === divTab && (cat === 'all' || it.cat === cat); });
      if (!String(query || '').trim()) return filtered;
      var entries = filtered.map(function (it) {
        return { value: it.title, label: it.title, sub: catName(it.cat), text: it.title + ' ' + (it.body || '') + ' ' + normChecklist(it.checklist).join(' '), item: it };
      });
      if (C.ac && C.ac.rank) return C.ac.rank(entries, query, 200).map(function (e) { return e.item; });
      var q = normq(query);
      return filtered.filter(function (it) { return normq(it.title + ' ' + it.body + ' ' + normChecklist(it.checklist).join(' ')).indexOf(q) >= 0; });
    }

    function paintList() {
      listBox.textContent = '';
      var shown = visibleItems();
      if (loadErr) {
        noteBox.style.display = '';
        var rbox = C.retryBox(noteBox, new Error('기준을 불러오지 못했습니다: ' + loadErr), function () {
          loadErr = ''; loaded = false;
          noteBox.textContent = ''; noteBox.style.display = 'none';
          listBox.textContent = '';
          listBox.appendChild(el('div', '', '불러오는 중...', 'ch-manual-loading'));
          load();
        });
        if (rbox && !admin) rbox.appendChild(el('div', 'font-size:12.5px;color:#475569;font-weight:500;margin-top:6px;', '(기본 예시를 보여 줍니다)'));
      } else if (loaded && !items.length) {
        noteBox.style.display = '';
        noteBox.textContent = '아직 등록된 운영 기준이 없어 기본 예시를 보여 주고 있어요. ' + (admin ? '관리자·부관리자·수정 권한이 있는 교사는 「기본 예시 채우기」로 저장하거나, 각 항목을 바로 수정해 다듬을 수 있습니다.' : '관리자가 기준을 등록하면 여기에 표시됩니다.');
      } else {
        noteBox.style.display = 'none';
        noteBox.textContent = '';
      }
      if (admin && loaded && !items.length && !loadErr) {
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
        var card = el('div', '', undefined, 'ch-mitem');
        card.setAttribute('data-id', it.id);
        if (it.sample) card.className += ' sample';
        var hd = el('button', '', undefined, 'ch-mitem-hd');
        hd.type = 'button';
        hd.appendChild(el('span', '', catName(it.cat), 'ch-mitem-cat'));
        hd.appendChild(el('span', '', it.title, 'ch-mitem-t'));
        if (it.sample) hd.appendChild(el('span', '', '예시', 'ch-mitem-sample'));
        if (normAttachments(it.attachments).length) hd.appendChild(el('span', '', '📎', 'ch-mitem-attmark'));
        hd.appendChild(el('span', '', '›', 'ch-mitem-xi'));
        hd.onclick = function () { openPopup(it); };
        card.appendChild(hd);
        listBox.appendChild(card);
      });
    }

    /* 매뉴얼 팝업: 내용·체크리스트·첨부파일은 팝업을 열어야 보인다 */
    function closePopup() { popupItem = null; popupEdit = false; editingId = null; editDraft = null; popupBox.textContent = ''; }
    function openPopup(it) { popupItem = it; popupEdit = false; paintPopup(); }
    function paintPopup() {
      popupBox.textContent = '';
      if (!popupItem && !popupEdit) return;
      var back = el('div', '', undefined, 'ch-manual-popup-back');
      back.onclick = function (e) { if (e.target === back) closePopup(); };
      var pop = el('div', '', undefined, 'ch-manual-popup');
      var x = el('button', '', '✕', 'ch-manual-popup-x'); x.type = 'button';
      x.setAttribute('aria-label', '닫기');
      x.onclick = closePopup;
      pop.appendChild(x);
      if (popupEdit && editDraft) {
        pop.appendChild(editForm(editDraft));
      } else {
        var it = popupItem;
        pop.appendChild(el('span', '', catName(it.cat), 'ch-mitem-cat'));
        pop.appendChild(el('div', '', it.title, 'ch-manual-popup-t'));
        pop.appendChild(el('div', '', it.body || '', 'ch-mitem-text'));
        var checks = normChecklist(it.checklist);
        if (checks.length) {
          var cbox = el('div', '', '', 'ch-manual-checklist');
          cbox.appendChild(el('div', '', '✅ 체크리스트 (준비물·챙길 것)', 'ch-manual-checklist-t'));
          checks.forEach(function (txt, ci) {
            var lab = el('label', '', '', 'ch-manual-checkitem');
            var cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'ch-manual-checkbox';
            var key = 'ch_manual_check_' + it.id + '_' + ci + '_' + txt;
            try { cb.checked = localStorage.getItem(key) === '1'; } catch (e) {}
            cb.onchange = function () { try { cb.checked ? localStorage.setItem(key, '1') : localStorage.removeItem(key); } catch (e) {} lab.classList.toggle('done', cb.checked); };
            lab.classList.toggle('done', cb.checked);
            lab.appendChild(cb); lab.appendChild(el('span', '', txt, 'ch-manual-checktext'));
            cbox.appendChild(lab);
          });
          pop.appendChild(cbox);
        }
        var atts = normAttachments(it.attachments);
        if (atts.length) {
          var abox = el('div', '', undefined, 'ch-manual-atts');
          abox.appendChild(el('div', '', '📎 첨부파일', 'ch-manual-atts-t'));
          atts.forEach(function (a) {
            abox.appendChild(manualAttLink(a));
          });
          pop.appendChild(abox);
        }
        var meta = el('div', '', undefined, 'ch-mitem-meta');
        meta.textContent = (it.updatedBy ? '✏️ ' + it.updatedBy + ' · ' : '') + (fmtDate(it.updatedAt) || (it.sample ? '기본 예시' : ''));
        pop.appendChild(meta);
        if (admin && !it.sample) {
          var acts = el('div', '', undefined, 'ch-mitem-acts');
          var eb = el('button', '', '수정', 'ch-btn sm ch-mitem-edit'); eb.type = 'button';
          eb.onclick = function () { startEdit(it.id, it); };
          var db = el('button', '', '삭제', 'ch-btn sm danger ch-mitem-del'); db.type = 'button';
          db.onclick = function () { removeItem(it); };
          acts.appendChild(eb); acts.appendChild(db);
          pop.appendChild(acts);
        }
      }
      back.appendChild(pop);
      popupBox.appendChild(back);
    }

    function startEdit(id, rec) {
      if (!admin) return;
      editingId = id;
      var src = rec || (id === 'new' ? { title: '', body: '', cat: cat === 'all' ? (cats[0] ? cats[0].id : 'worship') : cat, div: divTab, checklist: [], attachments: [] } : null);
      if (!src && id !== 'new') src = items.filter(function (it) { return it.id === id; })[0];
      var initCat = src ? src.cat : 'worship';
      if (!hasCat(initCat)) initCat = cats[0] ? cats[0].id : '';
      editDraft = { id: id, title: src ? src.title : '', body: src ? src.body : '', cat: initCat, div: normDiv(src && src.div),
        checklist: normChecklist(src && src.checklist), attachments: normAttachments(src && src.attachments) };
      popupItem = src && id !== 'new' ? src : null;
      popupEdit = true;
      paintPopup();
      var first = popupBox.querySelector('.ch-manual-title');
      if (first && id === 'new') try { first.focus(); } catch (e) {}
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
      cats.forEach(function (c) {
        var o = document.createElement('option'); o.value = c.id; o.textContent = c.name; sel.appendChild(o);
      });
      sel.value = hasCat(draft.cat) ? draft.cat : (cats[0] ? cats[0].id : '');
      box.appendChild(sel);
      box.appendChild(el('label', '', '대상', 'ch-flabel'));
      var dsel = el('select', '', undefined, 'ch-input ch-manual-divsel');
      DIVS.forEach(function(d){var o=document.createElement('option');o.value=d[0];o.textContent=d[1];dsel.appendChild(o);});
      dsel.value=normDiv(draft.div); box.appendChild(dsel);
      box.appendChild(el('label', '', '내용', 'ch-flabel'));
      var bo = el('textarea', '', undefined, 'ch-input ch-manual-body'); bo.rows = 8; bo.value = draft.body || '';
      bo.placeholder = '교사들이 따를 기준을 적어 주세요. 줄바꿈으로 항목을 나누면 보기 좋습니다.'; box.appendChild(bo);
      box.appendChild(el('label', '', '체크리스트 (준비물·챙길 것, 한 줄에 하나씩)', 'ch-flabel'));
      var co = el('textarea', '', undefined, 'ch-input ch-manual-checklist-input'); co.rows=5; co.value=normChecklist(draft.checklist).join('\n');
      co.placeholder='예: 공과책\n색연필\n출석부'; box.appendChild(co);
      box.appendChild(el('label', '', '첨부파일 (계획안·PPT)', 'ch-flabel'));
      var attBox = el('div', '', undefined, 'ch-manual-atts-edit');
      box.appendChild(attBox);
      function paintAtts() {
        attBox.textContent = '';
        draft.attachments = normAttachments(draft.attachments);
        draft.attachments.forEach(function (a, ai) {
          var row = el('div', '', undefined, 'ch-manual-linkrow');
          var link = manualAttLink(a);
          var db = el('button', '', '삭제', 'ch-btn sm danger ch-manual-att-del'); db.type = 'button';
          db.onclick = function () { draft.attachments.splice(ai, 1); paintAtts(); };
          row.appendChild(link); row.appendChild(db);
          attBox.appendChild(row);
        });
        paintUpload(attBox, draft, paintAtts);
        var folder = el('a', '', '📁 첨부 폴더 열기', 'ch-manual-folder-link');
        folder.href = FOLDER_URL; folder.target = '_blank'; folder.rel = 'noopener noreferrer';
        attBox.appendChild(folder);
      }
      paintAtts();
      var err = el('div', '', '', 'ch-manual-msg'); box.appendChild(err);
      var acts = el('div', '', undefined, 'ch-actions');
      var sv = el('button', '', '저장', 'ch-btn primary ch-manual-save'); sv.type = 'button';
      var cn = el('button', '', '취소', 'ch-btn ch-manual-cancel'); cn.type = 'button';
      cn.onclick = function () { if (popupItem) { popupEdit = false; editingId = null; editDraft = null; paintPopup(); } else closePopup(); };
      sv.onclick = function () {
        if (!admin) return;
        var title = ti.value.trim(), bd = bo.value.trim(), c = sel.value, dv = normDiv(dsel.value), checklist = normChecklist(co.value);
        if (!title) { err.style.color = '#b91c1c'; err.textContent = '제목을 입력하세요.'; try { ti.focus(); } catch (e) {} return; }
        if (!bd) { err.style.color = '#b91c1c'; err.textContent = '내용을 입력하세요.'; try { bo.focus(); } catch (e) {} return; }
        var id = isNew ? ('m' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)) : draft.id;
        var old = items.filter(function (it) { return it.id === id; })[0];
        var rec = {
          id: id, title: title, body: bd, cat: c, div: dv, checklist: checklist, attachments: normAttachments(draft.attachments),
          order: old && old.order ? old.order : Date.now(),
          updatedAt: Date.now(), updatedBy: user && user.name ? user.name : ''
        };
        sv.disabled = true; cn.disabled = true;
        err.style.color = '#64748b'; err.textContent = '저장 중...';
        fb(PATH + '/' + id, 'PUT', rec).then(function () {
          closePopup();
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

    async function removeItem(it) {
      if (!admin) return;
      if (!(await C.confirm('「' + it.title + '」 기준을 삭제할까요?'))) return;
      fb(PATH + '/' + it.id, 'DELETE').then(function () {
        closePopup();
        setMsg('기준을 삭제했습니다.');
        load();
      }).catch(function (e) { setMsg('삭제 실패: ' + e.message, true); });
    }
    function seedDefaults() {
      if (!admin) return;
      var payload = {};
      var now = Date.now();
      TEMPLATES.forEach(function (t, i) {
        var c = hasCat(t.cat) ? t.cat : (hasCat('etc') ? 'etc' : (cats[0] ? cats[0].id : t.cat));
        payload[t.id] = { id: t.id, title: t.title, body: t.body, cat: c, div: 'common', checklist: [], attachments: [], order: t.order || (i + 1), updatedAt: now, updatedBy: user && user.name ? user.name : '' };
      });
      setMsg('기본 예시를 저장하는 중...');
      fb(PATH, 'PATCH', payload).then(function () {
        setMsg('기본 예시 6개를 저장했습니다. 이제 자유롭게 고치거나 지워 주세요.');
        load();
      }).catch(function (e) { setMsg('기본 예시 저장 실패: ' + e.message, true); });
    }

    /* ---------- 분류 관리 (추가·이름 변경·삭제) ---------- */
    function paintCatAdmin() {
      catAdminBox.textContent = '';
      if (!adminOnly) { catAdmin = false; catAdminBox.style.display = 'none'; return; }
      catAdminBox.style.display = catAdmin ? '' : 'none';
      if (!catAdmin) return;
      catAdminBox.appendChild(el('div', '', '분류 관리 — 분류 추가·이름 변경·삭제 (매뉴얼 항목의 분류 칸과 위 필터에 바로 반영됩니다)', 'ch-catadmin-t'));
      cats.forEach(function (c) {
        var row = el('div', '', undefined, 'ch-cat-row');
        row.setAttribute('data-cat-id', c.id);
        var inp = el('input', 'margin:0;flex:1 1 auto;min-width:0;', undefined, 'ch-input ch-cat-name');
        inp.type = 'text'; inp.value = c.name; inp.maxLength = 30;
        inp.setAttribute('aria-label', c.name + ' 분류 이름');
        var rn = el('button', '', '이름 변경', 'ch-btn sm ch-cat-rename'); rn.type = 'button';
        rn.onclick = function () { renameCat(c.id, inp.value); };
        var dl = el('button', '', '삭제', 'ch-btn sm danger ch-cat-del'); dl.type = 'button';
        dl.onclick = function () { deleteCat(c.id); };
        if (C.adminMark) { C.adminMark(rn); C.adminMark(dl); }
        row.appendChild(inp); row.appendChild(rn); row.appendChild(dl);
        catAdminBox.appendChild(row);
      });
      var addRow = el('div', '', undefined, 'ch-cat-addrow');
      var ni = el('input', 'margin:0;flex:1 1 auto;min-width:0;', undefined, 'ch-input ch-cat-new');
      ni.type = 'text'; ni.placeholder = '새 분류 이름 (예: 찬양팀)'; ni.maxLength = 30;
      ni.setAttribute('aria-label', '새 분류 이름');
      var ab = el('button', '', '+ 분류 추가', 'ch-btn sm primary ch-cat-add'); ab.type = 'button';
      ab.onclick = function () { addCat(ni.value); };
      if (C.adminMark) C.adminMark(ab);
      addRow.appendChild(ni); addRow.appendChild(ab);
      catAdminBox.appendChild(addRow);
    }
    /* 분류 목록 전체를 church_manual_cats 에 저장한다 (처음 분류를 고칠 때 기본 분류까지 함께 저장되어 다음 로드에도 유지).
       removedIds 는 null 로 지운다 */
    function persistCats(nextList, removedIds) {
      if (!adminOnly) return Promise.reject(new Error('분류 관리는 관리자만 가능합니다.'));
      var payload = {}, now = Date.now();
      nextList.forEach(function (c, i) { payload[c.id] = { id: c.id, name: c.name, order: c.order || (i + 1), updatedAt: now }; });
      (removedIds || []).forEach(function (id) { payload[id] = null; });
      nextList.sort(function (a, b) { return (a.order || 0) - (b.order || 0) || a.id.localeCompare(b.id); });
      return fb(CATS_PATH, 'PATCH', payload);
    }
    function addCat(name) {
      if (!adminOnly) { setMsg('분류 관리는 관리자만 가능합니다.', true); return; }
      name = String(name || '').trim();
      if (!name) { setMsg('새 분류 이름을 입력하세요.', true); return; }
      if (cats.some(function (c) { return c.name === name; })) { setMsg('같은 이름의 분류가 이미 있습니다.', true); return; }
      var id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
      var maxOrder = 0; cats.forEach(function (c) { if ((c.order || 0) > maxOrder) maxOrder = c.order || 0; });
      var next = cats.map(function (c) { return { id: c.id, name: c.name, order: c.order }; });
      next.push({ id: id, name: name, order: maxOrder + 1 });
      setMsg('분류를 추가하는 중...');
      persistCats(next).then(function () {
        cats = next.sort(function (a, b) { return (a.order || 0) - (b.order || 0) || a.id.localeCompare(b.id); });
        setMsg('분류 「' + name + '」를 추가했습니다.');
        paintCats(); paintCatAdmin(); paintList();
      }).catch(function (e) { setMsg('분류 추가 실패: ' + e.message, true); });
    }
    function renameCat(id, name) {
      if (!adminOnly) { setMsg('분류 관리는 관리자만 가능합니다.', true); return; }
      name = String(name || '').trim();
      var c = cats.filter(function (x) { return x.id === id; })[0];
      if (!c) return;
      if (!name) { setMsg('분류 이름을 입력하세요.', true); return; }
      if (cats.some(function (x) { return x.id !== id && x.name === name; })) { setMsg('같은 이름의 분류가 이미 있습니다.', true); return; }
      if (name === c.name) { setMsg('분류 이름이 그대로입니다.'); return; }
      var next = cats.map(function (x) { return { id: x.id, name: x.id === id ? name : x.name, order: x.order }; });
      setMsg('분류 이름을 바꾸는 중...');
      persistCats(next).then(function () {
        cats = next;
        setMsg('분류 이름을 「' + name + '」(으)로 바꿨습니다.');
        paintCats(); paintCatAdmin(); paintList();
      }).catch(function (e) { setMsg('분류 이름 변경 실패: ' + e.message, true); });
    }
    async function deleteCat(id) {
      if (!adminOnly) { setMsg('분류 관리는 관리자만 가능합니다.', true); return; }
      var c = cats.filter(function (x) { return x.id === id; })[0];
      if (!c) return;
      if (cats.length <= 1) { setMsg('분류가 하나뿐이라 지울 수 없습니다.', true); return; }
      var used = items.filter(function (it) { return it.cat === id; });
      var next = cats.filter(function (x) { return x.id !== id; }).map(function (x) { return { id: x.id, name: x.name, order: x.order }; });
      var target = null;
      if (used.length) {
        target = next.filter(function (x) { return x.id === 'etc'; })[0];
        if (!target) {
          var maxOrder = 0; cats.forEach(function (x) { if ((x.order || 0) > maxOrder) maxOrder = x.order || 0; });
          target = { id: 'etc', name: '기타', order: maxOrder + 1 };
          next.push(target);
        }
      }
      var q = used.length
        ? ('「' + c.name + '」 분류에 기준 ' + used.length + '개가 있습니다. 「' + target.name + '」 분류로 옮기고 삭제할까요?')
        : ('「' + c.name + '」 분류를 삭제할까요?');
      if (!(await C.confirm(q))) return;
      setMsg('분류를 삭제하는 중...');
      var chain = Promise.resolve();
      used.forEach(function (it) {
        chain = chain.then(function () {
          return fb(PATH + '/' + it.id, 'PATCH', { cat: target.id }).then(function () { it.cat = target.id; });
        });
      });
      chain.then(function () { return persistCats(next, [id]); }).then(function () {
        cats = next.sort(function (a, b) { return (a.order || 0) - (b.order || 0) || a.id.localeCompare(b.id); });
        if (cat === id) cat = 'all';
        if (editingId && editDraft && editDraft.cat === id) editDraft.cat = cats[0] ? cats[0].id : '';
        setMsg('분류 「' + c.name + '」를 삭제했습니다.' + (used.length ? ' (' + used.length + '개를 「' + target.name + '」로 옮김)' : ''));
        paintCats(); paintCatAdmin(); paintList();
      }).catch(function (e) { setMsg('분류 삭제 실패: ' + e.message, true); });
    }

    function load() {
      /* 받아 둔 값이 있으면 먼저 그리고(다시 열 때 「불러오는 중」 없이), 서버 응답이 오면 달라졌을 때만 다시 그린다 */
      C.loadPaths([PATH, CATS_PATH, LINKS_PATH, DRIVE_CFG_PATH], function (vals, fromCache) {
        if (!C.alive(listBox)) return;
        cats = normCats(vals[1]);
        if (cat !== 'all' && !hasCat(cat)) cat = 'all';
        items = normalize(vals[0], cats);
        links = normLinks(vals[2]);
        driveClientId = normClientId(vals[3] && vals[3].clientId) || DEFAULT_DRIVE_CLIENT_ID; /* 관리자 설정값이 있으면 우선, 없으면 기본값 */
        uploadUrl = normUploadUrl(vals[3] && vals[3].uploadUrl) || DEFAULT_UPLOAD_URL;
        loaded = true; loadErr = '';
        paintCats(); paintCatAdmin(); paintLinks(); paintList();
      }, function (e) {
        if (!C.alive(listBox)) return;
        loaded = true; loadErr = e.message;
        if (C.cacheGet(PATH) === undefined) items = [];   /* 캐시도 없을 때만 기본 예시로 */
        paintCats(); paintCatAdmin(); paintLinks(); paintList();
      }, [CATS_PATH, LINKS_PATH, DRIVE_CFG_PATH]);
    }
    paintCats();
    paintLinks();
    paintList();
    load();
    return root;
  };
})();
