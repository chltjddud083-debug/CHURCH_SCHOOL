/* 교사 매뉴얼(운영 기준) 탭
   - Firebase Realtime Database 경로: church_manual/<id> = { id, title, body, cat, div, checklist, order, updatedAt, updatedBy }
   - 첨부 링크(기존): church_manual_links/<id> = { id, title, url, div, order, updatedAt, updatedBy } 와 항목 attachments 의 { title, url } — 그대로 열람·미리보기
   - 1226-19 파일 첨부 = 앱 내부(Firebase RTDB) 저장. 트래픽을 아끼려고 메타와 본문을 나눈다:
     · 메타 church_manual_files_meta/<fileId> = { id, name, mime, size, origSize, compressed, div, updatedAt, updatedBy }  (목록 로드 때 함께, 가벼움)
     · 본문 church_manual_files_data/<fileId> = { id, name, mime, size, data(base64) }  (미리보기·다운로드를 누를 때만 1건씩 지연 로드 · 세션 메모리 캐시)
     · 항목 attachments 에는 { kind:'file', fileId, title } 로 붙는다. 저장 버튼을 눌러야 메타·본문을 DB에 쓴다.
     · 사진(image/jpeg·png·webp·bmp)은 Canvas 로 긴 변 1600px·JPEG 0.80 부터 시작해 1MB 이하가 되도록 단계 축소, 최종 2MB 초과면 차단
     · 일반 파일(PDF·HWP·PPTX·DOCX·XLSX·TXT 등)은 개당 2MB 이하만 저장. 큰 파일은 공유 폴더에 올려 링크로 추가하라고 안내
     · GIF 애니·SVG 는 Canvas 로 압축하지 않고 원본 그대로 2MB 제한
     · 1226-20: 파일 다중 선택(순차 큐·진행 순번·부분 실패 요약) · 📷 사진 올리기(image/*) · pending/캐시 사진 썸네일
       미리보기 = 저장 전 pending 도 즉시 · PDF 는 기기와 관계없이 pdf.js 캔버스(worker 실패 시 disableWorker 재시도 · 최종 실패 시 iframe 없이 다시 시도/새 탭/다운로드 안내) · 텍스트는 UTF-8 200KB 안전 컷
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
  var META_PATH = 'church_manual_files_meta'; /* 앱 내부 저장 파일 메타데이터(가벼운 목록) */
  var DATA_PATH = 'church_manual_files_data'; /* 파일 본문(base64) — 미리보기·다운로드 때만 1건씩 지연 로드 */
  var FOLDER_URL = 'https://drive.google.com/drive/folders/1cGBhy7lonQEqdBohVNpChJ8GUfpf25FF'; /* 큰 파일은 여기(공유 폴더)에 올려 링크로 붙인다 */
  /* 1226-19: 파일 올리기 = 앱 내부(Firebase RTDB) 저장. 용량·트래픽 보호용 제한 */
  var MAX_FILE = 2 * 1024 * 1024;      /* 내부 저장 파일 1개 최대 2MB(저장 바이트 기준) */
  var IMG_TARGET = 1024 * 1024;        /* 사진 압축 목표 1MB */
  var IMG_MAX_DIM = 1600;              /* 사진 긴 변 최대 1600px */
  var IMG_STEPS = [                    /* 사진 압축 단계: 긴 변(px)·JPEG 품질. 1MB 넘으면 다음 단계로 (해상도·품질 모두 줄어든다) */
    { max: 1600, q: 0.80 },
    { max: 1600, q: 0.70 },
    { max: 1600, q: 0.60 },
    { max: 1280, q: 0.55 },
    { max: 1024, q: 0.50 },
    { max: 800, q: 0.45 }
  ];
  var IMG_RE = /^image\/(jpeg|jpg|png|webp|bmp)$/i; /* Canvas 로 압축할 수 있는 사진 형식(GIF 애니·SVG 는 원본 그대로 2MB 제한) */
  var MIME_BY_EXT = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', bmp: 'image/bmp', txt: 'text/plain', csv: 'text/csv', json: 'application/json', hwp: 'application/x-hwp', hwpx: 'application/vnd.hancom.hwpx', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ppt: 'application/vnd.ms-powerpoint', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', zip: 'application/zip' };
  var FOLDER_HINT = '사진 자동 압축 · 파일 최대 2MB (큰 파일은 링크 추가)'; /* 업로드 영역 안내(짧게) */
  var TOO_BIG_MSG = '파일이 너무 커요(최대 2MB). 큰 파일은 외부 링크로 추가해 주세요.';
  var TEXT_PREVIEW_MAX = 200 * 1024; /* 텍스트 미리보기 안전 컷(UTF-8 앞 200KB) */
  var PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  var PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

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
  function normFileId(v) {
    var s = String(v == null ? '' : v).trim();
    return /^[A-Za-z0-9_-]{4,64}$/.test(s) ? s : '';
  }
  function newFileId() {
    return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function fileExt(name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  /* 서버가 준 type 이 비었거나 octet-stream 이면 확장자로 mimetype 을 정한다 */
  function normMime(type, name) {
    var t = String(type || '').trim().toLowerCase();
    if (t && t !== 'application/octet-stream') return t;
    return MIME_BY_EXT[fileExt(name)] || t || 'application/octet-stream';
  }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return Math.round(n) + 'B';
    if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + 'KB';
    return (n / (1024 * 1024)).toFixed(1) + 'MB';
  }
  function isImageMime(mime) { return /^image\//i.test(String(mime || '')); }
  function isPdf(mime, name) { return /^application\/pdf$/i.test(String(mime || '')) || /\.pdf$/i.test(String(name || '')); }
  /* 짧은 결과 알림 토스트(앱 공통 .ch-toast 모양 사용) — 업로드 결과 요약·취소 안내 */
  function manualToast(text, bad) {
    var t = document.getElementById('chManualToast');
    if (!t) { t = document.createElement('div'); t.id = 'chManualToast'; document.body.appendChild(t); }
    t.className = 'ch-toast' + (bad ? ' bad' : '');
    t.textContent = String(text || '');
    clearTimeout(manualToast._t);
    manualToast._t = setTimeout(function () { if (t) t.className = 'ch-toast hide'; }, 3600);
  }
  /* 첨부 항목: 앱 내부 저장 파일 { kind:'file', fileId, title } 또는 외부 링크 { title, url } (기존 그대로 하위 호환) */
  function normAttachments(v) {
    var arr = Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).sort().map(function (k) { return v[k]; }) : []);
    var out = [];
    arr.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var title = String(r.title || '').trim();
      var fid = normFileId(r.fileId);
      if (fid) { out.push({ kind: 'file', fileId: fid, title: title || String(r.name || '').trim() || '파일' }); return; }
      var url = normUrl(r.url);
      if (url && title) out.push({ title: title, url: url });
    });
    return out.slice(0, 50);
  }
  /* 파일 메타(church_manual_files_meta) 맵 정리 */
  function normFileMetas(v) {
    var out = {};
    if (!v || typeof v !== 'object') return out;
    Object.keys(v).forEach(function (k) {
      var r = v[k]; if (!r || typeof r !== 'object') return;
      var id = normFileId(r.id || k); if (!id) return;
      out[id] = { id: id, name: String(r.name || ''), mime: String(r.mime || ''), size: Number(r.size) || 0,
        origSize: Number(r.origSize) || 0, compressed: !!r.compressed, div: normDiv(r.div),
        updatedAt: Number(r.updatedAt) || 0, updatedBy: r.updatedBy || '' };
    });
    return out;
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
  /* ---------- 1226-19: 앱 내부 저장 파일 — 메타/본문 분리, 지연 로드, 미리보기·다운로드 ---------- */
  var FILE_META = {};     /* 메타 세션 캐시 (load() 때 META_PATH 값으로 갱신) */
  var FILE_BODIES = {};   /* 본문(base64) 세션 메모리 캐시 — 미리보기/다운로드를 누를 때만 1건씩 받는다 */
  var PENDING_FILES = {}; /* 저장 버튼을 누르기 전 업로드 (save 때 META+DATA 로 쓴다) */
  function fileMetaOf(id) {
    if (PENDING_FILES[id]) return PENDING_FILES[id].meta;
    return FILE_META[id] || null;
  }
  function fileSizeLabel(meta) {
    if (!meta) return '';
    var s = fmtBytes(meta.size);
    if (meta.compressed && Number(meta.origSize) > Number(meta.size)) s = fmtBytes(meta.origSize) + ' → ' + s;
    return s;
  }
  function loadFileBody(id) {
    if (PENDING_FILES[id]) return Promise.resolve(PENDING_FILES[id].data);
    if (FILE_BODIES[id]) return Promise.resolve(FILE_BODIES[id]);
    return fb(DATA_PATH + '/' + encodeURIComponent(id), 'GET').then(function (r) {
      if (!r || typeof r !== 'object' || !r.data) throw new Error('파일 본문을 찾을 수 없어요.');
      FILE_BODIES[id] = r;
      return r;
    });
  }
  function b64ToBytes(b64) {
    var bin = atob(String(b64 || '')), len = bin.length, bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function b64ToBlob(b64, mime) {
    return new Blob([b64ToBytes(b64)], { type: mime || 'application/octet-stream' });
  }
  function b64ToLatin1(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return s;
  }
  /* 1226-20: 텍스트 파일 미리보기 — UTF-8, 앞 TEXT_PREVIEW_MAX(200KB) 안전 컷 */
  function isTextPreview(mime, name) {
    mime = String(mime || '').toLowerCase();
    return /^text\//.test(mime) || /^application\/(json|csv|x-ndjson)$/.test(mime) || /\.(txt|csv|json|md|markdown|log)$/i.test(String(name || ''));
  }
  function decodeTextPreview(b64, maxBytes) {
    var max = Number(maxBytes) > 0 ? Number(maxBytes) : TEXT_PREVIEW_MAX;
    var bytes = b64ToBytes(b64);
    var cut = bytes.length > max;
    var part = cut ? bytes.subarray(0, max) : bytes;
    var text = '';
    try { text = new TextDecoder('utf-8').decode(part); }
    catch (e) {
      /* TextDecoder 없는 오래된 환경: UTF-8 퍼센트 디코딩. 200KB 컷 끝의 잘린 글자(1~3바이트)는 떄고 다시 시도 */
      for (var cutN = 0; cutN <= 3; cutN++) {
        try { text = decodeURIComponent(escape(b64ToLatin1(part.subarray(0, Math.max(0, part.length - cutN))))); break; }
        catch (e2) { if (cutN === 3) text = b64ToLatin1(part); }
      }
    }
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    return { text: text, truncated: cut, totalBytes: bytes.length, shownBytes: part.length };
  }
  function isMobilePdfDevice() {
    var ua = '';
    try { ua = String((typeof navigator !== 'undefined' && navigator.userAgent) || ''); } catch (e) {}
    if (/Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini/i.test(ua)) return true;
    try { if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true; } catch (e) {}
    return false;
  }
  var pdfJsPromise = null;
  function loadPdfJs() {
    if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') {
      try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL; } catch (e) {}
      return Promise.resolve(window.pdfjsLib);
    }
    if (pdfJsPromise) return pdfJsPromise;
    pdfJsPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true; pdfJsPromise = null;
        reject(new Error('pdf.js 시간 초과'));
      }, 15000);
      function ok() {
        if (done) return; done = true; clearTimeout(timer);
        if (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== 'function') { pdfJsPromise = null; reject(new Error('pdf.js 없음')); return; }
        try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL; } catch (e) {}
        resolve(window.pdfjsLib);
      }
      function fail() {
        if (done) return; done = true; clearTimeout(timer); pdfJsPromise = null;
        reject(new Error('pdf.js 불러오기 실패'));
      }
      s.src = PDFJS_URL; s.async = true; s.onload = ok; s.onerror = fail;
      try { (document.head || document.documentElement).appendChild(s); } catch (e) { fail(); }
    });
    return pdfJsPromise;
  }
  C.manualIsMobilePdfDevice = isMobilePdfDevice;
  C.manualLoadPdfJs = loadPdfJs;
  C.manualDecodeTextPreview = decodeTextPreview;
  C.manualIsTextPreview = isTextPreview; 
  /* 미리보기 모달 공통 껍데기: 바깥(.ch-manual-preview-ov)·헤더·닫기(✕/배경/Escape/뒤로가기 MH) */
  function mountManualPreview(title, headNodes, bodyNode, onClose) {
    var old = document.getElementById('chManualPreviewOv');
    if (old && old.__chClose) { try { old.__chClose(); } catch (e) {} }
    var ov = el('div', '', undefined, 'ch-manual-preview-ov'); ov.id = 'chManualPreviewOv';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', String(title || '첨부파일 미리보기'));
    var box = el('div', '', undefined, 'ch-manual-preview');
    var hd = el('div', '', undefined, 'ch-manual-preview-hd');
    hd.appendChild(el('div', '', String(title || '첨부파일'), 'ch-manual-preview-t'));
    (headNodes || []).forEach(function (n) { if (n) hd.appendChild(n); });
    var xb = el('button', '', '✕', 'ch-btn sm ch-manual-preview-x'); xb.type = 'button'; xb.setAttribute('aria-label', '미리보기 닫기'); xb.title = '닫기';
    hd.appendChild(xb);
    box.appendChild(hd);
    box.appendChild(bodyNode);
    ov.appendChild(box);
    document.body.appendChild(ov);
    var closed = false;
    function onKey(e) { if (e && e.key === 'Escape') close(); }
    function close() {
      if (closed) return; closed = true;
      if (onClose) { try { onClose(); } catch (e) {} }
      if (window.MH) { try { window.MH.close(ov); } catch (e) {} }
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      document.removeEventListener('keydown', onKey, true);
    }
    ov.__chClose = close;
    xb.onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    document.addEventListener('keydown', onKey, true);
    if (window.MH) { try { window.MH.open(ov, close); } catch (e) {} }
    return ov;
  }
  function openManualPreview(title, url) {
    var pv = drivePreviewUrl(url);
    if (!pv) return false;
    var nt = el('a', '', '새 탭', 'ch-btn sm ch-manual-preview-new'); nt.href = url; nt.target = '_blank'; nt.rel = 'noopener noreferrer';
    nt.title = '새 탭에서 원본 열기';
    var fr = document.createElement('iframe');
    fr.className = 'ch-manual-preview-frame'; fr.src = pv;
    fr.setAttribute('title', title || '첨부파일 미리보기'); fr.setAttribute('allow', 'autoplay');
    mountManualPreview(title || '첨부파일', [nt], fr);
    return true;
  }
  C.manualOpenPreview = openManualPreview;
  function fileThumbUrl(fileId, name) {
    if (!fileId) return '';
    var meta = fileMetaOf(fileId) || {};
    var body = PENDING_FILES[fileId] ? PENDING_FILES[fileId].data : FILE_BODIES[fileId];
    if (!body || !body.data) return '';
    var mime = meta.mime || body.mime || normMime('', name || meta.name || '');
    if (!isImageMime(mime)) return '';
    return 'data:' + mime + ';base64,' + body.data;
  }
  /* 본문이 메모리에 있는 사진 링크(팝업·수정 화면)에 작은 썸네일을 바로 붙인다 (목록 로드 때 자동 GET 없음) */
  function attachThumbToLinks(fileId, thumbUrl) {
    if (!fileId || !thumbUrl) return;
    var links = document.querySelectorAll('.ch-manual-file-link[data-file-id="' + fileId + '"]');
    Array.prototype.forEach.call(links, function (l) {
      if (!l || l.querySelector('.ch-manual-file-thumb')) return;
      var im = document.createElement('img'); im.className = 'ch-manual-file-thumb'; im.src = thumbUrl; im.alt = ''; im.setAttribute('aria-hidden', 'true');
      var nm = l.querySelector('.ch-manual-file-name');
      l.insertBefore(im, nm || l.firstChild);
      if (nm && nm.textContent.indexOf('📎 ') === 0) nm.textContent = nm.textContent.slice(2);
    });
  }
  /* 1226-21: 최종 실패 시 자동 iframe(blob:) 금지 — Android Chrome·WebAPK 에서 blob iframe 이 다운로드를 띄운다.
     차분한 안내 + 사용자가 직접 누를 때만 동작하는 [다시 시도 / 새 탭 / ⬇ 다운로드] 버튼만 보여 준다. */
  function mountPdfFallback(box, dlUrl, name, retry) {
    box.textContent = '';
    box.className = 'ch-manual-preview-pdffallback';
    box.appendChild(el('div', '', '앱 안 PDF 미리보기를 열지 못했어요. 잠시 뒤 다시 시도하거나, 새 탭이나 다운로드를 눌러 주세요.', 'ch-manual-preview-pdfmsg ch-manual-preview-pdferr'));
    var acts = el('div', '', undefined, 'ch-manual-preview-pdfacts');
    if (typeof retry === 'function') {
      var rb = el('button', '', '다시 시도', 'ch-btn sm ch-manual-preview-retry'); rb.type = 'button';
      rb.onclick = function () { retry(); };
      acts.appendChild(rb);
    }
    var nt = el('a', '', '새 탭', 'ch-btn sm ch-manual-preview-fallback-new'); nt.href = dlUrl; nt.target = '_blank'; nt.rel = 'noopener noreferrer'; nt.title = '새 탭에서 PDF 열기';
    var dl = el('a', '', '⬇ 다운로드', 'ch-btn sm ch-manual-preview-fallback-dl'); dl.href = dlUrl; dl.download = name || 'PDF'; dl.title = (name || 'PDF') + ' 다운로드';
    acts.appendChild(nt); acts.appendChild(dl);
    box.appendChild(acts);
  }
  /* 1226-20: 모바일 PDF — pdf.js 를 필요할 때만 CDN 에서 불러와 페이지별 canvas 로 렌더링
     1226-21: 기기 판별 없이 항상 pdf.js canvas 를 기본으로 쓴다.
      ① lib.getDocument({data}).promise 실패(worker 교차 출처·WebView 제한 등)
         → 새 바이트 사본으로 lib.getDocument({data, disableWorker:true}).promise 한 번 자동 재시도
      ② 그래도 실패 → iframe 없이 안내 카드(다시 시도 / 새 탭 / ⬇ 다운로드)만 */
  function renderPdfCanvasPreview(box, bytes, name, dlUrl, isCancelled) {
    box.textContent = '';
    box.removeAttribute('data-pages');
    box.className = 'ch-manual-preview-pdf';
    var status = el('div', '', 'PDF 불러오는 중…', 'ch-manual-preview-pdfmsg');
    box.appendChild(status);
    function retry() {
      if (isCancelled && isCancelled()) return;
      renderPdfCanvasPreview(box, bytes, name, dlUrl, isCancelled);
    }
    function failed() { if (isCancelled && isCancelled()) return; mountPdfFallback(box, dlUrl, name, retry); }
    function loadDoc(lib) {
      var p1;
      try { p1 = lib.getDocument({ data: new Uint8Array(bytes) }).promise; } catch (e) { p1 = Promise.reject(e); }
      return Promise.resolve(p1).catch(function (e1) {
        /* worker 실패 → disableWorker:true 로 한 번 더 (data 버퍼는 넘어갔을 수 있어 새 사본으로) */
        var p2;
        try { p2 = lib.getDocument({ data: new Uint8Array(bytes), disableWorker: true }).promise; } catch (e2) { p2 = Promise.reject(e2); }
        return p2;
      });
    }
    return Promise.resolve().then(function () { return C.manualLoadPdfJs(); }).then(function (lib) {
      return loadDoc(lib);
    }).then(function (pdf) {
      var total = Math.max(0, Number(pdf && pdf.numPages) || 0);
      if (!total) throw new Error('PDF 쪽이 없습니다.');
      var chain = Promise.resolve();
      for (var i = 1; i <= total; i++) {
        (function (pno) {
          chain = chain.then(function () {
            if (isCancelled && isCancelled()) return null;
            status.textContent = 'PDF ' + total + '쪽 중 ' + pno + '쪽 불러오는 중…';
            return pdf.getPage(pno).then(function (pg) {
              if (isCancelled && isCancelled()) return null;
              var base = pg.getViewport({ scale: 1 });
              var avail = Math.max(220, (box.clientWidth || (window.innerWidth - 24) || 360) - 16);
              var cssScale = Math.max(0.2, Math.min(2.5, avail / Math.max(1, base.width)));
              var dpr = Math.min(2, window.devicePixelRatio || 1);
              var vpCss = pg.getViewport({ scale: cssScale });
              var vp = pg.getViewport({ scale: cssScale * dpr });
              var cv = document.createElement('canvas');
              cv.className = 'ch-manual-preview-pdfpage';
              cv.setAttribute('data-page', String(pno));
              cv.width = Math.max(1, Math.floor(vp.width)); cv.height = Math.max(1, Math.floor(vp.height));
              cv.style.maxWidth = Math.round(vpCss.width) + 'px';
              var cx = cv.getContext('2d');
              if (!cx) throw new Error('canvas 없음');
              return pg.render({ canvasContext: cx, viewport: vp }).promise.then(function () {
                if (isCancelled && isCancelled()) return null;
                box.appendChild(cv);
              });
            });
          });
        })(i);
      }
      return chain.then(function () {
        if (isCancelled && isCancelled()) return;
        status.textContent = 'PDF ' + total + '쪽 · 앱에서 바로 보기';
        status.className = 'ch-manual-preview-pdfmsg ch-manual-preview-pdfok';
        box.setAttribute('data-pages', String(total));
      });
    }).catch(function () { failed(); });
  }
  /* 앱에 저장된 파일 미리보기: 사진=<img>, PDF=기기와 관계없이 pdf.js canvas(실패 시 안내 카드, blob iframe 자동 마운트 없음), 텍스트=UTF-8 미리보기, 그 밖=파일 카드 */
  function openManualFilePreview(fileId, fallbackTitle) {
    return loadFileBody(fileId).then(function (body) {
      var meta = fileMetaOf(fileId) || {};
      var name = meta.name || body.name || fallbackTitle || '파일';
      var mime = meta.mime || body.mime || normMime('', name);
      var size = Number(meta.size || body.size) || 0;
      var b64 = body.data || '';
      var dataUrl = 'data:' + mime + ';base64,' + b64;
      var bytes = null;
      try { bytes = b64ToBytes(b64); } catch (e) {}
      var blobUrl = '';
      if (bytes) { try { blobUrl = URL.createObjectURL(new Blob([bytes], { type: mime })); } catch (e) {} }
      var dlUrl = blobUrl || dataUrl;
      var head = [];
      if (PENDING_FILES[fileId]) head.push(el('span', '', '저장 전', 'ch-manual-preview-pending'));
      if (size) head.push(el('span', '', fmtBytes(size), 'ch-manual-preview-size'));
      var dl = el('a', '', '⬇ 다운로드', 'ch-btn sm ch-manual-preview-dl');
      dl.href = dlUrl; dl.download = name; dl.title = name + ' 다운로드';
      head.push(dl);
      var pdf = isPdf(mime, name);
      if (pdf) {
        var nt = el('a', '', '새 탭', 'ch-btn sm ch-manual-preview-new'); nt.href = dlUrl; nt.target = '_blank'; nt.rel = 'noopener noreferrer'; nt.title = '새 탭에서 PDF 열기';
        head.push(nt);
      }
      var bodyEl, afterMount = null, cancelled = false;
      if (isImageMime(mime)) {
        var wrap = el('div', '', undefined, 'ch-manual-preview-imgwrap');
        var im = document.createElement('img'); im.className = 'ch-manual-preview-img'; im.src = dataUrl; im.alt = name;
        wrap.appendChild(im); bodyEl = wrap;
        var tu = fileThumbUrl(fileId, name);
        if (tu) attachThumbToLinks(fileId, tu);
      } else if (pdf) {
        /* 1226-21: 기기 판별 없이 항상 pdf.js canvas — blob: iframe 을 자동으로 꽂으면 Android 에서 다운로드가 뜬다 */
        bodyEl = el('div', '', undefined, 'ch-manual-preview-pdf');
        afterMount = function () {
          if (!bytes) {
            mountPdfFallback(bodyEl, dlUrl, name, function () {
              if (cancelled || !bytes) return;
              renderPdfCanvasPreview(bodyEl, bytes, name, dlUrl, function () { return cancelled; });
            });
            return;
          }
          renderPdfCanvasPreview(bodyEl, bytes, name, dlUrl, function () { return cancelled; });
        };
      } else if (isTextPreview(mime, name)) {
        var tp = { text: '', truncated: false, totalBytes: size, error: true };
        try { tp = decodeTextPreview(b64, TEXT_PREVIEW_MAX); } catch (e) {}
        var doc = el('div', '', undefined, 'ch-manual-preview-doc ch-manual-preview-textdoc');
        doc.appendChild(el('div', '', name, 'ch-manual-preview-docname'));
        doc.appendChild(el('div', '', (size ? fmtBytes(size) + ' · ' : '') + '텍스트 미리보기 (UTF-8)', 'ch-manual-preview-docsize'));
        var pre = el('pre', '', undefined, 'ch-manual-preview-text');
        pre.textContent = tp.error ? '텍스트를 읽지 못했어요.' : (tp.text || '(내용이 비어 있습니다)');
        doc.appendChild(pre);
        if (!tp.error && tp.truncated) doc.appendChild(el('div', '', '앞 ' + fmtBytes(TEXT_PREVIEW_MAX) + '만 표시했어요. 전체 내용은 ⬇ 다운로드로 확인하세요. (전체 ' + fmtBytes(tp.totalBytes) + ')', 'ch-manual-preview-textcut'));
        var bd = el('a', '', '⬇ 다운로드', 'ch-btn primary ch-manual-preview-bigdl');
        bd.href = dlUrl; bd.download = name;
        doc.appendChild(bd);
        bodyEl = doc;
      } else {
        var doc2 = el('div', '', undefined, 'ch-manual-preview-doc');
        doc2.appendChild(el('div', '', '📄', 'ch-manual-preview-docicon'));
        doc2.appendChild(el('div', '', name, 'ch-manual-preview-docname'));
        doc2.appendChild(el('div', '', (size ? fmtBytes(size) + ' · ' : '') + '앱에 저장된 파일', 'ch-manual-preview-docsize'));
        var bd2 = el('a', '', '⬇ 다운로드', 'ch-btn primary ch-manual-preview-bigdl');
        bd2.href = dlUrl; bd2.download = name;
        doc2.appendChild(bd2);
        bodyEl = doc2;
      }
      mountManualPreview(name, head, bodyEl, function () {
        cancelled = true;
        if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }
      });
      if (afterMount) afterMount();
      return true;
    }).catch(function (e) {
      var msg = '파일을 불러오지 못했어요: ' + (e && e.message ? e.message : e);
      if (C.alert) C.alert(msg);
      return false;
    });
  }
  C.manualOpenFilePreview = openManualFilePreview;
  /* ---------- 1226-19: 사진 자동 압축(Canvas) ----------
     긴 변 IMG_MAX_DIM(1600px) 이하로 줄이고 JPEG q=0.80 부터 시작,
     결과가 IMG_TARGET(1MB) 을 넘으면 IMG_STEPS 의 다음 단계(품질→해상도)로 줄여 나간다.
     PNG 투명 배경은 흰색으로 채운다. GIF 애니·SVG 는 여기 쓰지 않고 원본 그대로(2MB 제한). */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var url = null;
      try { url = URL.createObjectURL(file); } catch (e) { reject(new Error('사진을 읽지 못했어요.')); return; }
      var img = new Image();
      img.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) {} reject(new Error('사진을 읽지 못했어요.')); };
      img.onload = function () {
        try {
          var origW = img.naturalWidth || img.width || 0, origH = img.naturalHeight || img.height || 0;
          if (!origW || !origH) { try { URL.revokeObjectURL(url); } catch (e) {} reject(new Error('사진 크기를 읽지 못했어요.')); return; }
          var i = 0;
          function attempt() {
            if (i >= IMG_STEPS.length) { try { URL.revokeObjectURL(url); } catch (e) {} reject(new Error('사진을 압축하지 못했어요.')); return; }
            var st = IMG_STEPS[i];
            var scale = Math.min(1, st.max / Math.max(origW, origH));
            var w = Math.max(1, Math.round(origW * scale)), h = Math.max(1, Math.round(origH * scale));
            var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
            var cx = cv.getContext('2d');
            cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, h);
            cx.drawImage(img, 0, 0, w, h);
            cv.toBlob(function (blob) {
              if (!blob) { i++; attempt(); return; }
              if (blob.size > IMG_TARGET && i < IMG_STEPS.length - 1) { i++; attempt(); return; }
              try { URL.revokeObjectURL(url); } catch (e) {}
              resolve({ blob: blob, width: w, height: h, quality: st.q, step: i, max: st.max });
            }, 'image/jpeg', st.q);
          }
          attempt();
        } catch (e) { try { URL.revokeObjectURL(url); } catch (e2) {} reject(e); }
      };
      img.src = url;
    });
  }
  C.manualCompressImage = compressImage;
  /* Blob → base64 (dataURL 앞머리 제거). RTDB 에는 base64 문자열만 저장한다 */
  function blobToB64(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var s = String(fr.result || '');
        var k = s.indexOf(',');
        resolve(k >= 0 ? s.slice(k + 1) : s);
      };
      fr.onerror = function () { reject(new Error('파일을 읽지 못했어요.')); };
      fr.readAsDataURL(blob);
    });
  }
  C.manualBlobToB64 = blobToB64;
  function manualAttLink(a) {
    if (a && a.fileId) {
      var meta = fileMetaOf(a.fileId);
      var displayName = a.title || (meta && meta.name) || '파일';
      var thumb = fileThumbUrl(a.fileId, (meta && meta.name) || displayName);
      var fl = el('a', '', undefined, 'ch-manual-link ch-manual-file-link' + (thumb ? ' has-thumb' : ''));
      fl.href = '#';
      fl.setAttribute('role', 'button');
      fl.setAttribute('data-file-id', a.fileId);
      fl.title = '앱에 저장된 파일 — 눌러서 미리보기·다운로드';
      if (thumb) {
        var th = document.createElement('img'); th.className = 'ch-manual-file-thumb'; th.src = thumb; th.alt = ''; th.setAttribute('aria-hidden', 'true');
        fl.appendChild(th);
      }
      fl.appendChild(el('span', '', (thumb ? '' : '📎 ') + displayName, 'ch-manual-file-name'));
      var sz = fileSizeLabel(meta);
      if (sz) fl.appendChild(el('span', '', ' · ' + sz, 'ch-manual-file-size'));
      fl.appendChild(el('span', '', '미리보기', 'ch-manual-file-pv'));
      fl.onclick = function (e) {
        if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button != null && e.button !== 0))) return;
        if (e && e.preventDefault) e.preventDefault();
        openManualFilePreview(a.fileId, a.title);
        return false;
      };
      return fl;
    }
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
  C.manualNormLinks = normLinks; C.manualNormUrl = normUrl; C.manualNormAttachments = normAttachments;
  C.manualNormFileMetas = normFileMetas; C.manualFmtBytes = fmtBytes; C.manualNormMime = normMime;
  C.manualFileLimits = { MAX_FILE: MAX_FILE, IMG_TARGET: IMG_TARGET, IMG_MAX_DIM: IMG_MAX_DIM, IMG_STEPS: IMG_STEPS, TEXT_PREVIEW_MAX: TEXT_PREVIEW_MAX };
  C.manualCanCompressImage = function (type, name) { return IMG_RE.test(normMime(type, name)); };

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
    var items = [], cats = normCats(null), links = [], loaded = false, loadErr = '', usingSamples = false;
    var upload = null, popupItem = null, popupEdit = false; /* upload={name,text,cancelled} */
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
    /* ---------- 1226-19: 파일 선택 → 앱 내부(Firebase RTDB) 저장 ----------
       사진은 Canvas 로 자동 압축(긴 변 1600px·JPEG 0.80→단계 축소)하고, 모든 파일은 2MB 이하만 저장한다.
       큰 파일은 공유 폴더에 올려 링크로 붙이도록 안내한다.
       저장 버튼을 누르면 META_PATH·DATA_PATH 에 쓰고, 항목 attachments 에 { kind:'file', fileId, title } 가 붙는다. */
    function paintUpload(box, draft, repaint) {
      var wrap = el('div', '', undefined, 'ch-manual-upload');
      if (upload) {
        wrap.appendChild(el('div', '', upload.text || ('⬆️ 처리 중: ' + upload.name), 'ch-manual-upload-t'));
        var cb = el('button', '', '취소', 'ch-btn sm danger ch-manual-upload-cancel'); cb.type = 'button';
        cb.onclick = function () { if (upload) upload.cancelled = true; };
        wrap.appendChild(cb);
        box.appendChild(wrap);
        return;
      }
      if (admin) {
        var row = el('div', '', undefined, 'ch-manual-upload-row');
        var ub = el('button', '', '⬆️ 파일 올리기', 'ch-btn primary ch-manual-upload-btn'); ub.type = 'button';
        ub.onclick = function () { pickAndUpload(draft, repaint); };
        var pb = el('button', '', '📷 사진 올리기', 'ch-btn ch-manual-photo-btn'); pb.type = 'button'; pb.id = 'chManualPhotoBtn';
        pb.title = '사진 보관함에서 여러 장 고르기'; pb.setAttribute('aria-label', '사진 올리기');
        pb.onclick = function () { pickPhotoAndUpload(draft, repaint); };
        row.appendChild(ub); row.appendChild(pb);
        wrap.appendChild(row);
        wrap.appendChild(el('div', '', FOLDER_HINT, 'ch-manual-folder-hint ch-manual-upload-hint'));
      }
      box.appendChild(wrap);
    }
    /* 파일 고르기: 파일 버튼은 모든 파일(accept 없음), 사진 버튼은 image/* (모바일에서 갤러리·사진 선택기 직행) · 둘 다 multiple */
    function openFilePicker(draft, repaint, photos) {
      if (!admin || upload) return;
      var inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = true;
      inp.className = 'ch-manual-upload-input' + (photos ? ' ch-manual-photo-input' : '');
      inp.style.display = 'none';
      if (photos) inp.accept = 'image/*';
      inp.setAttribute('data-pick', photos ? 'photo' : 'file');
      inp.onchange = function () {
        var files = inp.files ? Array.prototype.slice.call(inp.files) : [];
        if (inp.parentNode) inp.parentNode.removeChild(inp);
        if (files.length) startUploadQueue(files, draft, repaint);
      };
      document.body.appendChild(inp);
      inp.click();
    }
    function pickAndUpload(draft, repaint) {
      if (!admin || upload) return;
      openFilePicker(draft, repaint, false);
    }
    function pickPhotoAndUpload(draft, repaint) {
      if (!admin || upload) return;
      openFilePicker(draft, repaint, true);
    }
    function startUpload(file, draft, repaint) {
      if (!admin || !file) return;
      return startUploadQueue([file], draft, repaint);
    }
    /* 1226-20: 선택한 N개를 1개씩 차례로 압축·검증·pending 등록. 일부 실패해도 나머지는 계속, 끝에 요약 토스트 */
    function startUploadQueue(files, draft, repaint) {
      if (!admin || !files || !files.length) return;
      var total = files.length;
      upload = { name: files[0].name || '파일', text: '⬆️ 준비 중 (1/' + total + '): ' + (files[0].name || '파일'),
        cancelled: false, index: 0, total: total, added: 0 };
      repaint();
      var results = [], idx = 0;
      function next() {
        if (!upload || upload.cancelled || idx >= total) return Promise.resolve();
        var i = ++idx, file = files[i - 1], name = file.name || '파일';
        upload.index = i; upload.name = name;
        upload.text = '⬆️ 준비 중 (' + i + '/' + total + '): ' + name; repaint();
        return processUploadFile(file, draft, repaint, i, total).then(function (res) {
          if (res && !res.cancelled) results.push(res);
          if (res && res.ok && upload) upload.added = results.filter(function (r) { return r.ok; }).length;
          return next();
        });
      }
      return next().then(function () {
        var cancelled = !!(upload && upload.cancelled);
        var added = results.filter(function (r) { return r.ok; }).length;
        var skipped = results.filter(function (r) { return !r.ok; });
        upload = null;
        if (cancelled) {
          var cm = '첨부를 취소했습니다.' + (added ? ' 추가된 ' + added + '개는 그대로 유지됩니다.' : '');
          setMsg(cm);
          if (total > 1) manualToast(cm, false);
          repaint();
          return;
        }
        if (total === 1) {
          var r0 = results[0] || { ok: false, reason: '실패', name: files[0].name || '파일' };
          if (r0.ok) {
            setMsg('「' + r0.name + '」 첨부 — ' + (r0.compressed ? fmtBytes(r0.origSize) + ' → ' + fmtBytes(r0.size) + ' (사진 자동 압축)' : fmtBytes(r0.size)) + '. 저장을 누르면 반영됩니다.');
          } else if (r0.tooBig) {
            var m0 = r0.isImage
              ? ('사진을 압축해도 ' + fmtBytes(r0.size) + '라서 최대 2MB를 넘어요. 큰 사진은 외부 링크로 추가해 주세요.')
              : TOO_BIG_MSG;
            if (C.alert) C.alert(m0); else setMsg(m0, true);
          } else {
            setMsg('파일을 첨부하지 못했어요: ' + (r0.message || r0.reason || '오류'), true);
          }
          repaint();
          return;
        }
        var groups = {}, order = [];
        skipped.forEach(function (r) {
          var k = r.tooBig ? '2MB 초과' : '실패';
          if (!groups[k]) { groups[k] = []; order.push(k); }
          groups[k].push(r.name);
        });
        var summary = added + '개 추가';
        if (skipped.length) summary += ' · ' + skipped.length + '개 제외(' + order.map(function (k) { return k + ': ' + groups[k].join(', '); }).join(', ') + ')';
        var tail = added ? '. 저장을 누르면 반영됩니다.' : '.';
        setMsg(summary + tail, !added && !!skipped.length);
        manualToast(summary, !added && !!skipped.length);
        repaint();
      });
    }
    function processUploadFile(file, draft, repaint, idx, total) {
      var fileName = file.name || '파일';
      var origSize = Number(file.size) || 0;
      var typeFromFile = normMime(file.type, file.name);
      var compressible = IMG_RE.test(typeFromFile);
      function cancelled() { return !!(upload && upload.cancelled); }
      function cancelledRes() { return { ok: false, cancelled: true, name: fileName }; }
      function label(t) { if (upload) { upload.text = t; repaint(); } }
      return Promise.resolve().then(function () {
        if (cancelled()) return cancelledRes();
        label('⬆️ 처리 중 (' + idx + '/' + total + '): ' + fileName);
        if (!compressible) return { blob: file, mime: typeFromFile, compressed: false };
        label('🖼 사진 압축 중 (' + idx + '/' + total + '): ' + fileName);
        return C.manualCompressImage(file).then(function (res) {
          if (cancelled()) throw new Error('cancelled');
          /* 원본이 이미 2MB 이하이고 압축 결과가 더 크면 원본 유지(작은 PNG·스크린샷을 오히려 키우지 않는다) */
          if (res.blob.size >= origSize && origSize <= MAX_FILE) return { blob: file, mime: typeFromFile, compressed: false };
          return { blob: res.blob, mime: 'image/jpeg', compressed: true };
        });
      }).then(function (out) {
        if (out && out.cancelled) return out;
        if (cancelled()) return cancelledRes();
        if (out.blob.size > MAX_FILE) {
          return { ok: false, name: fileName, tooBig: true, isImage: compressible, size: out.blob.size };
        }
        label('⬆️ 저장 준비 중 (' + idx + '/' + total + '): ' + fileName);
        return blobToB64(out.blob).then(function (b64) {
          if (cancelled()) return cancelledRes();
          var fid = newFileId();
          var name = fileName || ('file.' + (out.mime === 'image/jpeg' ? 'jpg' : 'bin'));
          var meta = { id: fid, name: name, mime: out.mime, size: out.blob.size, origSize: origSize,
            compressed: !!out.compressed, div: normDiv(draft.div), updatedAt: Date.now(), updatedBy: user && user.name ? user.name : '' };
          var data = { id: fid, name: name, mime: out.mime, size: out.blob.size, data: b64 };
          PENDING_FILES[fid] = { meta: meta, data: data };
          draft.attachments = normAttachments(draft.attachments);
          draft.attachments.push({ kind: 'file', fileId: fid, title: name });
          return { ok: true, name: name, fid: fid, size: out.blob.size, origSize: origSize, compressed: !!out.compressed };
        });
      }).catch(function (e) {
        if (cancelled() || (e && e.message === 'cancelled')) return cancelledRes();
        return { ok: false, name: fileName, reason: '실패', message: e && e.message ? e.message : String(e) };
      });
    }
    /* 내부 저장 파일 1건 삭제: 메타와 본문을 함께 지운다 (기존 외부 링크는 건드리지 않는다) */
    function deleteFileRecords(fid) {
      fid = normFileId(fid); if (!fid) return Promise.resolve();
      delete FILE_BODIES[fid]; delete PENDING_FILES[fid];
      return Promise.all([
        fb(META_PATH + '/' + encodeURIComponent(fid), 'DELETE').catch(function () {}),
        fb(DATA_PATH + '/' + encodeURIComponent(fid), 'DELETE').catch(function () {})
      ]).then(function () { try { if (C.cacheDrop) C.cacheDrop(META_PATH); } catch (e) {} });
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
    function clearPendingFiles() { Object.keys(PENDING_FILES).forEach(function (k) { delete PENDING_FILES[k]; }); }
    function closePopup() { clearPendingFiles(); popupItem = null; popupEdit = false; editingId = null; editDraft = null; upload = null; popupBox.textContent = ''; }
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
      clearPendingFiles(); upload = null;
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
      box.appendChild(el('label', '', '첨부파일 (사진 자동 압축 · 파일 최대 2MB)', 'ch-flabel'));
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
      cn.onclick = function () { upload = null; clearPendingFiles(); if (popupItem) { popupEdit = false; editingId = null; editDraft = null; paintPopup(); } else closePopup(); };
      sv.onclick = function () {
        if (!admin) return;
        var title = ti.value.trim(), bd = bo.value.trim(), c = sel.value, dv = normDiv(dsel.value), checklist = normChecklist(co.value);
        if (!title) { err.style.color = '#b91c1c'; err.textContent = '제목을 입력하세요.'; try { ti.focus(); } catch (e) {} return; }
        if (!bd) { err.style.color = '#b91c1c'; err.textContent = '내용을 입력하세요.'; try { bo.focus(); } catch (e) {} return; }
        var id = isNew ? ('m' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)) : draft.id;
        var old = items.filter(function (it) { return it.id === id; })[0];
        var atts = normAttachments(draft.attachments);
        var rec = {
          id: id, title: title, body: bd, cat: c, div: dv, checklist: checklist, attachments: atts,
          order: old && old.order ? old.order : Date.now(),
          updatedAt: Date.now(), updatedBy: user && user.name ? user.name : ''
        };
        /* 이 항목에서 빠진 내부 저장 파일: 저장이 끝나면 메타·본문을 함께 지운다 (외부 링크는 그대로) */
        var keep = {}; atts.forEach(function (a) { if (a.fileId) keep[a.fileId] = 1; });
        var drop = old ? normAttachments(old.attachments).filter(function (a) { return a.fileId && !keep[a.fileId]; }).map(function (a) { return a.fileId; }) : [];
        /* 새로 붙인 파일(pending)을 메타·본문 경로에 먼저 쓰고, 그 다음 항목을 쓴다 */
        var writes = [];
        atts.forEach(function (a) {
          if (a.fileId && PENDING_FILES[a.fileId]) {
            writes.push(fb(META_PATH + '/' + encodeURIComponent(a.fileId), 'PUT', PENDING_FILES[a.fileId].meta));
            writes.push(fb(DATA_PATH + '/' + encodeURIComponent(a.fileId), 'PUT', PENDING_FILES[a.fileId].data));
          }
        });
        sv.disabled = true; cn.disabled = true;
        err.style.color = '#64748b'; err.textContent = '저장 중...';
        Promise.all(writes).then(function () {
          return fb(PATH + '/' + id, 'PUT', rec);
        }).then(function () {
          atts.forEach(function (a) { if (a.fileId && PENDING_FILES[a.fileId]) delete PENDING_FILES[a.fileId]; });
          drop.forEach(function (fid) { deleteFileRecords(fid); });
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
      var fids = normAttachments(it.attachments).filter(function (a) { return a.fileId; }).map(function (a) { return a.fileId; });
      fb(PATH + '/' + it.id, 'DELETE').then(function () {
        fids.forEach(function (fid) { deleteFileRecords(fid); });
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
      /* 받아 둔 값이 있으면 먼저 그리고(다시 열 때 「불러오는 중」 없이), 서버 응답이 오면 달라졌을 때만 다시 그린다.
         파일 메타(META_PATH)는 가벼워서 함께 읽고, 본문(DATA_PATH)은 절대 함께 읽지 않는다(보기·다운로드 때 1건씩) */
      C.loadPaths([PATH, CATS_PATH, LINKS_PATH, META_PATH], function (vals, fromCache) {
        if (!C.alive(listBox)) return;
        cats = normCats(vals[1]);
        if (cat !== 'all' && !hasCat(cat)) cat = 'all';
        items = normalize(vals[0], cats);
        links = normLinks(vals[2]);
        FILE_META = normFileMetas(vals[3]);
        loaded = true; loadErr = '';
        paintCats(); paintCatAdmin(); paintLinks(); paintList();
      }, function (e) {
        if (!C.alive(listBox)) return;
        loaded = true; loadErr = e.message;
        if (C.cacheGet(PATH) === undefined) items = [];   /* 캐시도 없을 때만 기본 예시로 */
        paintCats(); paintCatAdmin(); paintLinks(); paintList();
      }, [CATS_PATH, LINKS_PATH, META_PATH]);
    }
    paintCats();
    paintLinks();
    paintList();
    load();
    return root;
  };
})();
