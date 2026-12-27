/* 허브(부서 선택) 화면에서도 index.html 은 이 스크립트를 불러온다. 그때는 아래 가드에서 곧바로 멈추지만,
   accounting-extras.js 가 이 파일의 상태 변수를 그대로 읽으므로 값은 가드보다 먼저 초기화해 둔다.
   (예전에는 부서가 없을 때 let 선언 전에 멈춰 'Cannot access saveFailed/remoteLoaded before initialization' 오류가 났다) */
let state = null, backupSnapshots = [], changeLog = [], lastRemoteUpdatedAt = 0;
let canEdit = false, isAdmin = false, remoteLoaded = false, saveFailed = false;
if (DEPT !== '유초등부' && DEPT !== '중고등부') throw new Error('부서 선택 대기');
const now = new Date();
const initYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

const defaultState = {
  activeView: 'manage',
  selectedDept: DEPT,
  selectedYearMonth: initYM,
  openCategoryIds: [],
  currentSubCategoryId: null,
  editingCategoryId: null,
  editingExpenseId: null,
  voucher: {
    bank: '',
    holder: '',
    account: '',
    claimant: ''
  },
  categories: [],
  expenses: []
};

state = JSON.parse(JSON.stringify(defaultState));

/* ================= 1225-211: 회계 화면 히스토리 (다른 세부 탭과 같은 역순 뒤로가기) =================
   히스토리 칸: [base(home)] → [portal] → [회계 첫 화면 depth 1 (#acct)] → [회계 내부 전환 depth 2,3… (#acct?view=…&ym=…&cat=…&open=…)]
   · 화면이 바뀌는 모든 전환(탭·월·아코디언·세부 지출·목록 복귀)은 클릭(제스처) 안에서
     history.pushState 로 한 칸씩 쌓는다. 같은 상태면 쌓지 않는다.
   · popstate 복원 중(acctHistRestoring)에는 절대 pushState 하지 않는다.
   · 뒤로가기는 nav.js popstate → __acctApplyHistState 로 정확한 역순 복원.
   · 회계 첫 칸에서 한 번 더 뒤로가면 아래 허브 칸(portal · 중고등부는 home)으로 나간다(nav.js). */
let acctHistRestoring = false;
let acctHistBoot = null;
let acctHistBootShown = false;
let acctHistLastDepth = 1;
let acctHistLastState = null;
let acctHistLastUrl = '';
function acctHistSnapOf(st) {
  st = st || {};
  return {
    view: st.view || 'manage',
    ym: st.ym || initYM,
    cat: st.cat == null ? null : st.cat,
    open: Array.isArray(st.open) ? st.open.slice() : []
  };
}
function acctHistKey(s) {
  return [s.view, s.ym, s.cat == null ? '' : String(s.cat), (s.open || []).join(',')].join('|');
}
function acctHistUrl(s, withQuery) {
  var base = location.pathname;
  if (!withQuery) return base + '#acct';
  var q = 'view=' + encodeURIComponent(s.view) + '&ym=' + encodeURIComponent(s.ym || '');
  if (s.cat != null) q += '&cat=' + encodeURIComponent(s.cat);
  if (s.open && s.open.length) q += '&open=' + encodeURIComponent(s.open.join(','));
  return base + '#acct?' + q;
}
function acctHistSnapFromHash() {
  try {
    var h = String(location.hash || '');
    if (h.indexOf('#acct?') !== 0) return null;
    var q = {}, parts = h.slice(6).split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var kv = parts[i].split('=');
      q[decodeURIComponent(kv[0] || '')] = decodeURIComponent(kv[1] || '');
    }
    if (!q.view && !q.ym && q.cat == null) return null;
    var o = { view: q.view || 'manage', ym: q.ym || initYM, cat: (q.cat != null && q.cat !== '') ? q.cat : null, open: [] };
    if (q.open) o.open = q.open.split(',').map(function (x) { return x === '' ? '' : (isNaN(Number(x)) ? x : Number(x)); });
    return o;
  } catch (e) { return null; }
}
(function () {
  try {
    var hs = history.state;
    if (hs && hs.ch === 'acct') {
      if (typeof hs.depth === 'number' && hs.depth > 0) acctHistLastDepth = hs.depth;
      acctHistLastState = Object.assign({}, hs);
      acctHistLastUrl = location.pathname + (location.hash.indexOf('#acct') === 0 ? location.hash : '#acct');
      if (hs.view || hs.ym || hs.cat != null || hs.open) acctHistBoot = hs;
    }
    if (!acctHistBoot) {
      var hsn = acctHistSnapFromHash();
      if (hsn) acctHistBoot = { ch: 'acct', depth: acctHistLastDepth, view: hsn.view, ym: hsn.ym, cat: hsn.cat, open: hsn.open };
    }
  } catch (e) {}
})();

/* 회계 화면에 들어올 때는 언제나 '이번 달'의 '지출 관리'부터 보여준다.
   (지난번에 보던 달·화면이 서버·브라우저에 저장되어 있어도 무시한다. 월 이동 ‹ › 는 그대로 동작)
   단, 뒤로가기/앞으로가기·새로고침으로 돌아온 칸(해시에 view·ym·cat 이 있는 칸)은 그 화면 상태를 복원한다. */
function applyEntryDefaults() {
  state.selectedYearMonth = initYM;
  state.activeView = 'manage';
  state.currentSubCategoryId = null;
  state.editingCategoryId = null;
  state.editingExpenseId = null;
  state.openCategoryIds = [];
  if (acctHistBoot) {
    var bs = acctHistSnapOf(acctHistBoot);
    state.activeView = bs.view;
    state.selectedYearMonth = bs.ym;
    state.currentSubCategoryId = bs.cat;
    state.openCategoryIds = bs.open;
  }
}
let firstRemoteLoad = true;

/* 지금 화면의 회계 상태 스냅샷(히스토리 칸에 기록할 값) */
function acctHistSnapCur() {
  var detailEl = document.getElementById('viewDetailInputArea');
  var detailVisible = !!detailEl && detailEl.style.display !== 'none';
  var view = state.activeView || 'manage';
  var cat = (detailVisible && state.currentSubCategoryId != null) ? state.currentSubCategoryId : null;
  var open = (view === 'manage' && cat == null) ? (state.openCategoryIds || []).slice() : [];
  return { view: view, ym: state.selectedYearMonth || initYM, cat: cat, open: open };
}
function acctHistRemember(st) {
  if (!st) return;
  acctHistLastState = Object.assign({}, st);
  if (typeof st.depth === 'number' && st.depth > 0) acctHistLastDepth = st.depth;
}
/* 화면 전환이 끝난 뒤(클릭 제스처 안) 불러 한 칸 쌓는다 — 현재 히스토리 칸과 같은 상태면 쌓지 않는다 */
function acctHistPush() {
  if (acctHistRestoring) return false;
  var hs = history.state;
  if (!(hs && hs.ch === 'acct')) return false;   /* 허브 칸 위에 회계 칸을 얹지 않는다 */
  var snap = acctHistSnapCur();
  if (acctHistKey(snap) === acctHistKey(acctHistSnapOf(hs))) return false;
  var d0 = (typeof hs.depth === 'number' && hs.depth > 0) ? hs.depth : acctHistLastDepth;
  var depth = d0 + 1;
  var ns = { ch: 'acct', depth: depth, view: snap.view, ym: snap.ym, cat: snap.cat };
  if (snap.open.length) ns.open = snap.open;
  if (hs.bottom) ns.bottom = 1;
  if (hs.fromHub) ns.fromHub = 1;
  var url = acctHistUrl(snap, true);
  acctHistRemember(ns);
  acctHistLastUrl = url;
  try { history.pushState(ns, '', url); } catch (e) {}
  return true;
}
window.__acctHistPush = acctHistPush;
/* 미저장(작성 중 폼) 확인에서 취소했을 때 방금 보던 칸을 다시 놓는다 — 현재 화면 그대로 유지 */
window.__acctHistResume = function () {
  var snap = acctHistSnapCur();
  var hs = history.state || {};
  if (hs.ch === 'acct' && acctHistKey(acctHistSnapOf(hs)) === acctHistKey(snap)) return false;
  var base = (acctHistLastState && acctHistLastState.ch === 'acct') ? acctHistLastState : null;
  var depth = acctHistLastDepth || 1;
  var ns = { ch: 'acct', depth: depth, view: snap.view, ym: snap.ym, cat: snap.cat };
  if (snap.open.length) ns.open = snap.open;
  if (base && base.bottom) ns.bottom = 1;
  if (base && base.fromHub) ns.fromHub = 1;
  var url = acctHistLastUrl || acctHistUrl(snap, depth > 1 || (base && base.view !== undefined));
  acctHistRemember(ns);
  /* 확인 팝업(MH)이 얹은 {mh:1} 칸 위라면 그 칸을 그대로 회계 칸으로 바꾼다(replaceState) —
     mh 칸이 히스토리에 남아 다음 뒤로가기를 먹지 않게 하고, 원래 칸 자리도 그대로 지킨다 */
  try { if (hs.mh) history.replaceState(ns, '', url); else history.pushState(ns, '', url); } catch (e) {}
  return true;
};
window.__acctHistKeyCur = function () { return acctHistKey(acctHistSnapCur()); };
window.__acctHistKeyOf = function (st) { return acctHistKey(acctHistSnapOf(st)); };
/* 지금 화면에 보이는 입력 폼에 작성 중인 내용이 있을 때만 뒤로가기 전에 앱 팝업으로 확인한다.
   (숨은 화면의 폼은 달 이동 같은 자동 갱신으로 값이 바뀌어도 작성 중으로 보지 않는다) */
window.__acctHistGuard = function () {
  if (!(typeof isAdmin !== 'undefined' && isAdmin)) return false;
  var detailEl = document.getElementById('viewDetailInputArea');
  var manageEl = document.getElementById('viewManageArea');
  var detailVisible = !!detailEl && detailEl.style.display !== 'none' && state.currentSubCategoryId !== null;
  if (detailVisible) return hasUnsavedExpenseForm();
  var manageVisible = !!manageEl && manageEl.style.display !== 'none' && (state.activeView || 'manage') === 'manage';
  if (manageVisible) return hasUnsavedCatForm();
  return false;
};
/* 히스토리 칸의 화면 상태(view·ym·cat·open)를 화면에 그대로 되살린다 (popstate 복원 — pushState 금지) */
function acctShowHistSnapshot(snap) {
  var manageArea = document.getElementById('viewManageArea');
  var detailArea = document.getElementById('viewDetailInputArea');
  var previewArea = document.getElementById('viewReportPreview');
  var voucherArea = document.getElementById('viewVoucherPreview');
  var receiptsArea = document.getElementById('viewReceiptsArea');
  var tabs = { manage: document.getElementById('tabBtnManage'), preview: document.getElementById('tabBtnPreview'), voucher: document.getElementById('tabBtnVoucher'), receipts: document.getElementById('tabBtnReceipts') };
  [manageArea, previewArea, voucherArea, receiptsArea, detailArea].forEach(function (el) { if (el) el.style.display = 'none'; });
  Object.keys(tabs).forEach(function (k) { if (tabs[k]) tabs[k].classList.remove('active'); });
  var mi = document.getElementById('selectedMonthInput');
  if (mi) mi.value = state.selectedYearMonth;
  if (snap.cat != null) {
    var cat = state.categories.find(function (c) { return c.id === snap.cat; });
    if (cat) {
      if (tabs.manage) tabs.manage.classList.add('active');
      if (detailArea) detailArea.style.display = 'block';
      var dt = document.getElementById('detailViewNavTitle');
      if (dt) dt.innerText = `[${cat.name}] ${formatYearMonthText(state.selectedYearMonth)} 세부 내역 기입`;
      var sd = document.getElementById('subExpDate');
      if (sd) sd.value = defaultExpenseDate();
      renderSubExpenseList();
      return;
    }
    state.currentSubCategoryId = null;   /* 항목이 사라졌으면 항목 목록으로 */
  }
  if (snap.view === 'voucher') {
    if (voucherArea) voucherArea.style.display = 'block';
    if (tabs.voucher) tabs.voucher.classList.add('active');
    renderVoucherPreview();
  } else if (snap.view === 'preview') {
    if (previewArea) previewArea.style.display = 'block';
    if (tabs.preview) tabs.preview.classList.add('active');
    renderReportPreviewTable();
  } else if (snap.view === 'receipts') {
    if (receiptsArea) receiptsArea.style.display = 'block';
    if (tabs.receipts) tabs.receipts.classList.add('active');
    renderReceiptsView();
  } else {
    if (manageArea) manageArea.style.display = 'block';
    if (tabs.manage) tabs.manage.classList.add('active');
    renderCategoryListView();
  }
}
window.__acctApplyHistState = function (st) {
  if (!state) return;
  var snap = acctHistSnapOf(st);
  acctHistRestoring = true;
  try {
    if (st && st.ch === 'acct') acctHistRemember(st);
    acctHistLastUrl = location.pathname + location.hash;
    state.activeView = snap.view;
    state.selectedYearMonth = snap.ym;
    state.editingCategoryId = null;
    state.editingExpenseId = null;
    if (snap.cat !== state.currentSubCategoryId) { try { cancelSubExpenseEdit(); } catch (e) {} }
    state.currentSubCategoryId = snap.cat;
    if (snap.view === 'manage' && snap.cat == null) state.openCategoryIds = (snap.open || []).slice();
    try { resetSubExpenseMoveMode(); } catch (e) {}
    acctShowHistSnapshot(snap);
    try { resetAcctFormBaseline(); } catch (e) {}
  } finally { acctHistRestoring = false; }
};
/* extras 의 처음 그리기에서 호출: 새로고침으로 돌아온 칸이면 그 화면을, 아니면 지금 activeView 화면을 보여 준다 */
window.__acctShowBootOrView = function () {
  if (acctHistBoot && !acctHistBootShown) {
    acctHistBootShown = true;
    window.__acctApplyHistState(acctHistBoot);
    return;
  }
  var snap = acctHistSnapCur();
  acctHistRestoring = true;
  try {
    acctShowHistSnapshot(snap);
  } catch (e) {
    acctHistRestoring = false;
    try { switchView(state.activeView || 'manage'); } catch (err) {}
    return;
  }
  acctHistRestoring = false;
};

const STORAGE_KEY = 'church_budget_system_data_v1' + DB_SUFFIX;
const SNAPSHOTS_KEY = 'church_budget_snapshots_v1' + DB_SUFFIX;

function migrateExpenses(expenses) {
  if (!Array.isArray(expenses)) return [];
  return expenses.map(exp => {
    let imgs = [];
    if (Array.isArray(exp.receiptImgs)) {
      imgs = exp.receiptImgs;
    } else if (exp.receiptImg && typeof exp.receiptImg === 'string') {
      imgs = [exp.receiptImg];
    }
    return {
      ...exp,
      receiptImgs: imgs,
      receiptImg: imgs.length > 0 ? imgs[0] : ""
    };
  });
}

function sanitizeState(parsed) {
  if (!parsed) return defaultState;
  const s = { ...defaultState, ...parsed };
  if (!Array.isArray(s.categories)) s.categories = [];
  s.expenses = migrateExpenses(s.expenses);
  if (!s.voucher) s.voucher = { bank: '', holder: '', account: '', claimant: '' };
  return s;
}

const FIREBASE_DB_URL = 'https://churchschool-7aad6-default-rtdb.firebaseio.com';

function applyLoadedDataToUI() {
  if (!state.selectedYearMonth) {
    state.selectedYearMonth = initYM;
  }
  const monthInput = document.getElementById('selectedMonthInput');
  if (monthInput) monthInput.value = state.selectedYearMonth;
  if (document.getElementById('deptSelect')) {
    document.getElementById('deptSelect').value = state.selectedDept || '유초등부';
  }
  if (document.getElementById('voucherDeptSelect')) {
    document.getElementById('voucherDeptSelect').value = state.selectedDept || '유초등부';
  }
  if (document.getElementById('receiptDeptSelect')) {
    document.getElementById('receiptDeptSelect').value = state.selectedDept || '유초등부';
  }
  if (state.voucher) {
    if (document.getElementById('vBankName')) document.getElementById('vBankName').value = state.voucher.bank || '';
    if (document.getElementById('vAccountHolder')) document.getElementById('vAccountHolder').value = state.voucher.holder || '';
    if (document.getElementById('vAccountNum')) document.getElementById('vAccountNum').value = state.voucher.account || '';
    if (document.getElementById('vClaimantInput')) document.getElementById('vClaimantInput').value = state.voucher.claimant || '';
  }
  updateBackupCountBadge();
  renderCategoryListView();
  if (state.currentSubCategoryId !== null) renderSubExpenseList();
  if (state.activeView === 'preview') renderReportPreviewTable();
  if (state.activeView === 'voucher') renderVoucherPreview();
  if (state.activeView === 'receipts') renderReceiptsView();
  /* 1225-211: 새로고침·뒤로가기로 돌아온 칸이면 그 화면(세부 지출 포함)을 그대로 보여 준다 */
  if (acctHistBoot && !acctHistBootShown) {
    acctHistBootShown = true;
    try { window.__acctApplyHistState(acctHistBoot); } catch (e) {}
  }
}


const CHANGELOG_KEY = 'church_budget_changelog_v1' + DB_SUFFIX;
try { const cl = JSON.parse(localStorage.getItem(CHANGELOG_KEY)); if (Array.isArray(cl)) changeLog = cl; } catch (e) {}

/* ================= 영수증 사진 저장소 (사진별 개별 업로드) =================
   예전에는 저장할 때마다 imageTable(사진 전부, 4MB 이상)을 통째로 다시 올렸다.
   지금은 사진마다 고유 키를 붙여 /imageTable/<key>.json 에 '새 사진만' 하나씩 올리고,
   회계 데이터(state)에는 '@img:<key>' 참조만 남긴다.
   기존 서버 데이터(imageTable 이 배열, '@img:0'~'@img:28' 참조)도 그대로 읽고 그대로 쓴다. */
const imageStore = new Map();         // key -> dataURL (이 브라우저가 아는 모든 사진)
const uploadedImageKeys = new Set();  // 서버에 올라가 있는 것이 확인된 키
const imageKeyByUrl = new Map();      // dataURL -> key (같은 사진은 한 번만 저장·업로드)

// 사진 내용에서 만드는 고유 키. 같은 사진이면 언제나 같은 키가 나온다.
function contentKey(url) {
  let digest = '';
  try { digest = sha256(url); } catch (e) { digest = ''; }
  if (!digest) digest = simpleHash(url); // TextEncoder 가 없는 환경 대비
  return 'h' + String(digest).slice(0, 24);
}

function imageKeyFor(url) {
  const known = imageKeyByUrl.get(url);
  if (known && imageStore.get(known) === url) return known;
  const key = contentKey(url);
  imageKeyByUrl.set(url, key);
  imageStore.set(key, url);
  return key;
}

// 안전한 대체 해시 (32비트 2회 교차) — 키가 겹칠 때는 뒤에 길이를 붙여 구분한다
function simpleHash(str) {
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = ((h1 ^ c) * 16777619) >>> 0;
    h2 = ((h2 + c * (i + 1)) * 2654435761) >>> 0;
  }
  return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8) + str.length.toString(16);
}

// 서버의 imageTable 은 예전엔 배열, 지금은 키-사진 객체다. 둘 다 같은 모양(객체)으로 읽는다.
// (서버 사진표 전체는 이제 받지 않는다 — 사진은 ensureImage 로 한 장씩 받는다)
function normalizeImageTable(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(raw).forEach(k => {
    if (typeof raw[k] === 'string' && raw[k]) out[String(k)] = raw[k];
  });
  return out;
}

// 백업 파일(.json)에서 불러온 사진표 등록.
// 파일은 서버에 없는 사진일 수 있으므로 업로드 대상에서 빼지 않는다.
// 서버 사진표를 통째로 읽지 않으므로(사진은 볼 때만 받음) 번호 키를 그대로 쓰면 서버의 다른 사진을
// 덮어쓸 수 있다. 그래서 불러온 사진은 언제나 '내용 기반 키'로 등록한다.
// (파일 안의 예전 참조 '@img:0' 도 계속 풀리도록 예전 키 → 사진 주소도 함께 돌려준다)
function adoptImportedImageTable(raw) {
  const table = normalizeImageTable(raw);
  const out = {};
  Object.keys(table).forEach(key => {
    const url = table[key];
    const nk = contentKey(url);
    imageStore.set(nk, url);
    imageKeyByUrl.set(url, nk);
    out[key] = url;
    out[nk] = url;
  });
  return out;
}

/* ================= 영수증 사진은 '볼 때만' 불러온다 =================
   회계 데이터(state)는 사진을 담지 않고 '@img:<key>' 참조만 갖는다.
   사진이 실제로 필요해질 때(썸네일이 화면에 보일 때 · 사진을 눌렀을 때 · 증빙서/엑셀/백업을 만들 때)만
   /imageTable/<key>.json 한 장을 받아 메모리에 둔다.
   (localStorage 5MB 한도를 건드리지 않도록 사진은 localStorage 에 넣지 않는다 — 메모리에만 둔다) */
const PHOTO_PLACEHOLDER_SRC = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="8" fill="#f1f5f9"/>' +
  '<text x="48" y="58" font-size="46" text-anchor="middle">🧾</text></svg>'
);
const photoMissingKeys = new Set();  // 서버에 없다고 확인된 키(404) — 같은 요청을 되풀이하지 않는다
const photoFetching = new Map();     // key -> 진행 중인 요청 (같은 사진을 두 번 받지 않는다)
let photoFetchCount = 0;             // 이번 화면에서 실제로 받은 사진 장수 (진단·검증용)

function photoBaseUrl() { return `${FIREBASE_DB_URL}/church_budget_system${DB_SUFFIX}`; }

// '@img:<key>' 이면 key, 사진 데이터나 빈 값이면 null
function imageRefKey(u) {
  return (typeof u === 'string' && u.indexOf('@img:') === 0) ? u.slice(5) : null;
}

// 지금 바로 쓸 수 있는 사진 주소 (아직 안 받았으면 '')
function cachedPhoto(u) {
  if (typeof u !== 'string' || !u) return '';
  if (u.indexOf('@img:') !== 0) return u;   // 새로 첨부한 사진(data:)은 그대로 쓴다
  const v = imageStore.get(u.slice(5));
  return (typeof v === 'string' && v) ? v : '';
}

function photoIsMissing(u) {
  const key = imageRefKey(u);
  return key !== null && photoMissingKeys.has(key);
}

// 사진 한 장을 필요할 때 받아온다. 실패해도 화면·동기화를 막지 않고 '' 를 돌려준다.
async function ensureImage(ref) {
  const key = imageRefKey(ref);
  if (key === null) return (typeof ref === 'string') ? ref : '';
  const have = imageStore.get(key);
  if (typeof have === 'string' && have) return have;
  if (photoMissingKeys.has(key)) return '';
  if (photoFetching.has(key)) return photoFetching.get(key);
  const job = (async () => {
    photoFetchCount++;
    try {
      const res = await fetch(`${photoBaseUrl()}/imageTable/${encodeURIComponent(key)}.json?_=${Date.now()}`, { cache: 'no-store' });
      if (res && res.status === 404) { photoMissingKeys.add(key); return ''; }
      if (!res || !res.ok) return '';
      const val = await res.json();
      if (typeof val !== 'string' || !val) { photoMissingKeys.add(key); return ''; }  // 서버에 사진이 없음
      imageStore.set(key, val);
      uploadedImageKeys.add(key);                     // 서버에 이미 있는 사진이므로 다시 올리지 않는다
      if (!imageKeyByUrl.has(val)) imageKeyByUrl.set(val, key);
      return val;
    } catch (e) {
      return '';                                      // 연결 문제는 '없음'으로 굳히지 않는다
    } finally {
      photoFetching.delete(key);
    }
  })();
  photoFetching.set(key, job);
  return job;
}

// 사진 여러 장을 한 장씩(요청 몰림 없이) 받는다. onProgress(done, total, bytes) 로 진행을 알린다.
async function ensureImages(refs, onProgress) {
  const list = [];
  const seen = new Set();
  (refs || []).forEach(u => {
    const key = imageRefKey(u);
    if (key === null || seen.has(key) || cachedPhoto(u) || photoMissingKeys.has(key)) return;
    seen.add(key); list.push(u);
  });
  let done = 0, bytes = 0;
  for (let i = 0; i < list.length; i++) {
    const url = await ensureImage(list[i]);
    if (url) bytes += dataUrlBytes(url);
    done++;
    if (onProgress) { try { onProgress(done, list.length, bytes); } catch (e) {} }
  }
  return { done: done, total: list.length, bytes: bytes };
}

// 서버에 어떤 사진 키가 있는지만 가볍게 확인한다 (사진 내용은 받지 않는다 — 사진 정리용)
async function fetchServerImageKeys() {
  try {
    const res = await fetch(`${photoBaseUrl()}/imageTable.json?shallow=true&_=${Date.now()}`, { cache: 'no-store' });
    if (!res || !res.ok) return null;
    const obj = await res.json();
    if (obj === null) return [];
    if (typeof obj !== 'object') return null;
    return Object.keys(obj);
  } catch (e) { return null; }
}

/* 화면의 사진 자리(placeholder) 채우기 — 목록·표는 사진을 기다리지 않는다 */
function applyPhotoToSlot(el, url) {
  if (!el || el.getAttribute('data-photo-done') === '1') return;
  el.setAttribute('data-photo-done', '1');
  if (url) {
    el.setAttribute('src', url);
    el.removeAttribute('data-photo-missing');
    try { el.classList.remove('photo-pending'); } catch (e) {}
  } else {
    el.setAttribute('data-photo-missing', '1');
    try { el.classList.add('photo-missing'); } catch (e) {}
    el.setAttribute('title', '사진을 불러오지 못했습니다 (서버에 없거나 연결 문제)');
  }
}

// 사진 자리는 한 장씩 순서대로 받는다 (한 번에 수십 장을 요청하지 않도록)
const photoSlotQueue = [];
let photoSlotRunning = false;
function queuePhotoSlot(el) { photoSlotQueue.push(el); runPhotoSlotQueue(); }
async function runPhotoSlotQueue() {
  if (photoSlotRunning) return;
  photoSlotRunning = true;
  try {
    while (photoSlotQueue.length) {
      const el = photoSlotQueue.shift();
      if (!el || el.isConnected === false) continue;
      const url = await ensureImage(el.getAttribute('data-photo-ref') || '');
      applyPhotoToSlot(el, url);
    }
  } finally { photoSlotRunning = false; }
}

// 화면을 그린 뒤에 호출한다. eager=true 면 보이지 않아도 받는다(증빙서 화면).
function hydratePhotoSlots(root, opts) {
  const scope = root || document;
  if (!scope || !scope.querySelectorAll) return;
  const slots = Array.prototype.slice.call(scope.querySelectorAll('[data-photo-ref]'));
  if (!slots.length) return;
  const eager = !!(opts && opts.eager);
  const IO = (typeof window !== 'undefined' && window.IntersectionObserver) ? window.IntersectionObserver : null;
  const waiting = [];
  slots.forEach(el => {
    const ref = el.getAttribute('data-photo-ref') || '';
    const have = cachedPhoto(ref);
    if (have) { applyPhotoToSlot(el, have); return; }
    if (imageRefKey(ref) === null) { applyPhotoToSlot(el, ''); return; }
    if (photoIsMissing(ref)) { applyPhotoToSlot(el, ''); return; }
    if (eager) { queuePhotoSlot(el); return; }
    if (IO) waiting.push(el);
    // IntersectionObserver 가 없으면(구형 브라우저·테스트) 누를 때만 불러온다
  });
  if (!IO || !waiting.length) return;
  const io = new IO(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      queuePhotoSlot(en.target);
    });
  }, { rootMargin: '250px' });
  waiting.forEach(el => io.observe(el));
}

// 사진을 눌렀을 때: 아직 안 받은 사진이면 한 장만 받아서 보여 준다
async function openPhotoRef(ref, title) {
  const have = cachedPhoto(ref);
  if (have) { openModal(have, title); return; }
  if (imageRefKey(ref) === null) return;
  if (photoIsMissing(ref)) { showToast('이 영수증 사진은 서버에 없습니다.'); return; }
  showToast('영수증 사진을 불러오는 중입니다...');
  const url = await ensureImage(ref);
  if (url) openModal(url, title);
  else showToast('영수증 사진을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
}

// 저장이 끝난 뒤, 이 브라우저의 state 안 사진 원본을 '@img:<key>' 참조로 바꾼다.
// (메모리·localStorage 를 가볍게 유지하고, 4MB 짜리 옛 데이터가 되살아나지 않게 한다)
function compactLocalImageRefs() {
  const toRef = u => {
    if (typeof u !== 'string' || u.indexOf('data:image') !== 0) return u;
    const key = imageKeyFor(u);
    return uploadedImageKeys.has(key) ? '@img:' + key : u;   // 서버에 올라간 사진만 참조로 바꾼다
  };
  const pack = st => {
    if (!st || !Array.isArray(st.expenses)) return;
    st.expenses.forEach(e => {
      if (Array.isArray(e.receiptImgs)) e.receiptImgs = e.receiptImgs.map(toRef);
      if (e.receiptImg) e.receiptImg = toRef(e.receiptImg);
    });
  };
  pack(state);
  backupSnapshots.forEach(s => pack(s && s.data));
  // 브라우저에 저장해 둔 사본도 가볍게 다시 쓴다 (사진 원본이 localStorage 에 남아 5MB 를 채우지 않도록)
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  saveSnapshotsToLocalStorage();
}

// state 안의 '@img:<key>' 참조가 가리키는 사진 키 모으기 (쓰이지 않는 사진 정리용)
function collectUsedImageKeys(packed) {
  const used = new Set();
  const refKey = u => (typeof u === 'string' && u.startsWith('@img:')) ? u.slice(5) : null;
  const scanExpense = e => {
    if (!e || typeof e !== 'object') return;
    if (Array.isArray(e.receiptImgs)) e.receiptImgs.forEach(u => { const k = refKey(u); if (k !== null) used.add(k); });
    const k = refKey(e.receiptImg);
    if (k !== null) used.add(k);
  };
  const scanState = st => {
    if (!st || !Array.isArray(st.expenses)) return;
    st.expenses.forEach(scanExpense);
  };
  if (packed && packed.state) scanState(packed.state);
  if (packed && Array.isArray(packed.snaps)) packed.snaps.forEach(s => scanState(s && s.data));
  return used;
}

// 서버 저장용으로 state 를 줄인다. 같은 사진은 한 번만(키 하나) 참조한다.
function packForServer() {
  const toRef = u => (typeof u === 'string' && u.startsWith('data:image')) ? '@img:' + imageKeyFor(u) : u;
  const pack = st => {
    if (!st || !Array.isArray(st.expenses)) return st;
    return { ...st, expenses: st.expenses.map(e => {
      const o = { ...e };
      if (Array.isArray(e.receiptImgs)) o.receiptImgs = e.receiptImgs.map(toRef);
      if (e.receiptImg) o.receiptImg = toRef(e.receiptImg);
      return o;
    }) };
  };
  const packedState = pack(state);
  const packedSnaps = backupSnapshots.map(s => ({ ...s, data: pack(s.data) }));
  const packed = { state: packedState, snaps: packedSnaps };
  packed.usedKeys = collectUsedImageKeys(packed);
  return packed;
}

const PW_KEY = 'church_budget_restore_pw_v1' + DB_SUFFIX;
let restorePw = null;
try { restorePw = JSON.parse(localStorage.getItem(PW_KEY)) || null; } catch (e) {}

function sha256(str) {
  const bytes = Array.from(new TextEncoder().encode(str));
  const K = [];
  const isPrime = n => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
  const frac = x => (x - Math.floor(x)) * 4294967296 | 0;
  const H = [];
  for (let n = 2, c = 0; c < 64; n++) {
    if (!isPrime(n)) continue;
    if (c < 8) H[c] = frac(Math.pow(n, 1 / 2));
    K[c++] = frac(Math.pow(n, 1 / 3));
  }
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 255);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    const w = [];
    for (let i = 0; i < 16; i++) w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

function pwDialog(title, labels) {
  return new Promise(resolve => {
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:99999;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-radius:10px;padding:18px;width:300px;max-width:90vw;box-shadow:0 8px 30px rgba(0,0,0,.3);';
    const h = document.createElement('div');
    h.textContent = title;
    h.style.cssText = 'font-weight:700;margin-bottom:10px;font-size:14px;';
    box.appendChild(h);
    const inputs = labels.map(l => {
      const lb = document.createElement('div');
      lb.textContent = l;
      lb.style.cssText = 'font-size:12px;margin:6px 0 2px;color:#555;';
      const inp = document.createElement('input');
      inp.type = 'password';
      inp.style.cssText = 'width:100%;box-sizing:border-box;padding:7px;border:1px solid #ccc;border-radius:6px;';
      box.appendChild(lb); box.appendChild(inp);
      return inp;
    });
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;justify-content:flex-end;margin-top:12px;';
    const done = v => { if (window.MH) window.MH.close(ov); ov.remove(); resolve(v); };
    const cancel = document.createElement('button');
    cancel.type = 'button'; cancel.className = 'btn-backup'; cancel.textContent = '취소';
    cancel.onclick = () => done(null);
    const ok = document.createElement('button');
    ok.type = 'button'; ok.className = 'btn-backup primary'; ok.textContent = '확인';
    ok.onclick = () => done(inputs.map(i => i.value));
    row.appendChild(cancel); row.appendChild(ok); box.appendChild(row);
    ov.appendChild(box);
    ov.addEventListener('keydown', e => {
      if (e.key === 'Enter') ok.click();
      if (e.key === 'Escape') cancel.click();
    });
    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, function () { cancel.click(); });  /* 뒤로가기 → 취소와 같다 */
    inputs[0].focus();
  });
}

// 회계 모드는 따로 켜고 끄지 않는다. 수정 권한(관리자 또는 부서 perms.elem/mid='edit')이 있으면
// 들어올 때부터 항상 수정 모드, 보기(view) 권한만 있으면 보기 전용으로 자동 결정한다.
function hasEditPerm(u) { return permOf(u, DEPT) === 'edit'; }
canEdit = hasEditPerm(CUR_USER);
isAdmin = canEdit;
// 예전 토글 시절의 남은 플래그가 있어도 무시한다(권한자 복귀 불가 버그 재발 방지).
try { sessionStorage.removeItem('church_admin_off'); sessionStorage.removeItem('church_admin_on'); } catch (e) {}
function setEditPermission(allow) {
  canEdit = !!allow;
  isAdmin = canEdit;
  applyAdminMode();
}

window.guardRestore = async function() {
  if (isAdmin) return true;
  showToast('보기 전용 상태입니다. 수정 권한이 있는 계정만 변경할 수 있습니다.');
  return false;
};

let importUnlocked = false;
window.guardImportClick = function(ev) {
  if (isAdmin) return true;
  ev.preventDefault();
  showToast('보기 전용 상태입니다. 수정 권한이 있는 계정만 변경할 수 있습니다.');
  return false;
};

function applyAdminMode() {
  document.body.classList.toggle('viewer-mode', !isAdmin);
  ['vBankName', 'vAccountHolder', 'vAccountNum', 'vClaimantInput'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = !isAdmin;
  });
  const badge = document.getElementById('modeBadge');
  if (badge) { badge.textContent = (isAdmin ? '[수정 모드]' : '[보기 전용]') + ' · ' + (CUR_USER ? CUR_USER.name : '비로그인'); var vs = document.createElement('span'); vs.className = 'mode-ver'; vs.textContent = ' · v1217-30'; badge.appendChild(vs); }
}


/* ================= 저장 상태(dirty) 추적 ================= */
// 사용자가 데이터를 바꿀 때마다 dirtyVersion 을 올리고, 서버 저장이 성공하면 savedVersion 을 맞춘다.
// 두 값이 다르면 "아직 서버에 올리지 않은 변경"이 남아 있다는 뜻이다.
let dirtyVersion = 0;
let savedVersion = 0;
function markDirty() { dirtyVersion++; }
function hasUnsavedChanges() { return dirtyVersion > savedVersion; }

/* 입력 중인 폼(항목·지출 등록/수정)은 아직 데이터에 들어가지 않았으므로
   폼 값 스냅샷과 비교해 '작성 중'인지 판정한다. 저장·취소·수정 불러오기 때 기준을 다시 잡는다. */
const ACCT_FORM_FIELDS = ['catName', 'catBudget', 'catSupport', 'catReserve',
  'subExpDesc', 'subExpAmount', 'subExpDate', 'subExpBuyer', 'subExpStatus'];
let acctFormBaseline = null;
function acctFormValues() {
  const vals = ACCT_FORM_FIELDS.map(id => {
    const e = document.getElementById(id);
    return e ? e.value : '';
  });
  let receipts = 0;
  try { receipts = currentSubReceiptDataUrls.length; } catch (e) {}
  return vals.join('\u0001') + '|' + receipts;
}
function resetAcctFormBaseline() { acctFormBaseline = acctFormValues(); }
function hasUnsavedFormInput() {
  if (acctFormBaseline === null) return false;
  return acctFormValues() !== acctFormBaseline;
}
/* 폼별 판정: 항목 폼은 앞 4칸, 지출 폼은 뒤 5칸+영수증 장수 */
function hasUnsavedCatForm() {
  if (acctFormBaseline === null) return false;
  return acctFormValues().split('|')[0].split('\u0001').slice(0, 4).join('\u0001')
    !== acctFormBaseline.split('|')[0].split('\u0001').slice(0, 4).join('\u0001');
}
function hasUnsavedExpenseForm() {
  if (acctFormBaseline === null) return false;
  const cur = acctFormValues(), base = acctFormBaseline;
  return cur.split('|')[0].split('\u0001').slice(4).join('\u0001')
      !== base.split('|')[0].split('\u0001').slice(4).join('\u0001')
    || cur.split('|')[1] !== base.split('|')[1];
}
/* 앱 안에서 이동할 때 이미 확인을 받았으면 새로고침·이동이 브라우저 창에 다시 막히지 않게 한다 */
let acctUnloadApproved = false;
function acctUnsaved() { return isAdmin && (hasUnsavedChanges() || hasUnsavedFormInput()); }
window.__acctUnsaved = acctUnsaved;
window.__acctApproveUnload = function () {
  acctUnloadApproved = true;
  /* 이동이 실제로 일어나지 않고 화면에 남아 있으면 승인 표시를 거둬 다시 경고하게 한다 */
  setTimeout(function () { acctUnloadApproved = false; }, 4000);
};
window.__acctConfirmLeave = async function () {
  if (!acctUnsaved()) return true;
  const ok = await CHDialog.confirm('아직 저장되지 않은 회계 내용이 있어요.\n이동하면 작성 중인 내용이 사라질 수 있어요. 이동할까요?');
  if (ok) window.__acctApproveUnload();
  return ok;
};

/* ================= XSS 방지용 HTML 이스케이프 ================= */
// 사용자가 입력한 값(항목명·지출내역·결제자 등)은 innerHTML 에 넣기 전에 반드시 이 함수를 통과시킨다.
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ================= 저장 상태 변수 ================= */
let pendingSaves = 0;
let lastOwnSaveTs = 0;
let conflictChecking = false;
let conflictRetry = false;
let pendingConflict = null;

/* ================= 저장 실패·오프라인 안내 배너 ================= */
const saveBanner = document.createElement('div');
saveBanner.className = 'no-print';
saveBanner.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;z-index:99998;background:#b91c1c;color:#fff;text-align:center;padding:8px 10px;font-size:13px;font-weight:700;';
document.body.appendChild(saveBanner);

function updBanner() {
  let msg = '';
  if (!navigator.onLine) msg = isAdmin ? '⚠ 인터넷 연결이 끊겼습니다. 연결될 때까지 수정 내용이 저장되지 않습니다.' : '⚠ 인터넷 연결이 끊겼습니다. 최신 데이터가 아닐 수 있습니다.';
  else if (saveFailed && isAdmin) msg = '⚠ 서버 저장에 실패했습니다. 자동으로 다시 시도합니다. (다른 PC에 아직 반영되지 않음)';
  saveBanner.textContent = msg;
  saveBanner.style.display = msg ? 'block' : 'none';
}

/* ================= 다른 PC의 최신 내용 알림 ================= */
// 입력 중이거나 저장하지 않은 수정이 있으면 화면을 덮어쓰지 않고, 사용자가 직접 누를 때만 반영한다.
const syncNoticeBar = document.createElement('div');
syncNoticeBar.id = 'syncNotice';
syncNoticeBar.className = 'no-print';
syncNoticeBar.style.cssText = 'display:none;position:fixed;left:12px;right:12px;bottom:64px;z-index:99997;background:#1f2937;color:#fff;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.5;box-shadow:0 6px 20px rgba(0,0,0,.35);align-items:center;gap:8px;flex-wrap:wrap;';
const syncNoticeMsg = document.createElement('span');
syncNoticeMsg.style.cssText = 'flex:1 1 220px;';
const syncApplyBtn = document.createElement('button');
syncApplyBtn.type = 'button';
syncApplyBtn.className = 'btn-backup primary';
syncApplyBtn.textContent = '지금 불러오기';
syncApplyBtn.onclick = () => applyPendingRemote();
const syncLaterBtn = document.createElement('button');
syncLaterBtn.type = 'button';
syncLaterBtn.className = 'btn-backup';
syncLaterBtn.textContent = '나중에';
syncLaterBtn.onclick = () => { syncNoticeBar.style.display = 'none'; };
syncNoticeBar.appendChild(syncNoticeMsg);
syncNoticeBar.appendChild(syncApplyBtn);
syncNoticeBar.appendChild(syncLaterBtn);
document.body.appendChild(syncNoticeBar);

function showSyncNotice(msg) {
  syncNoticeMsg.textContent = msg;
  syncNoticeBar.style.display = 'flex';
}
function hideSyncNotice() {
  syncNoticeBar.style.display = 'none';
}

async function applyPendingRemote() {
  hideSyncNotice();
  pendingConflict = null;
  await loadFromFirebase(false);
}

/* ================= 입력 중 여부 (원격 동기화가 입력을 지우지 않도록) ================= */
function isUserEditing() {
  try {
    const active = document.activeElement;
    if (active && active !== document.body) {
      const tag = (active.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (active.isContentEditable) return true;
    }
    // 포커스가 잠시 벗어나도, 입력 폼에 내용이 남아 있으면 편집 중으로 본다
    const detailArea = document.getElementById('viewDetailInputArea');
    if (detailArea && detailArea.style.display !== 'none') {
      const filled = ['subExpDesc', 'subExpAmount', 'subExpBuyer'].some(id => {
        const el = document.getElementById(id);
        return el && String(el.value || '').trim() !== '';
      });
      if (filled) return true;
      const strip = document.getElementById('subFormMultiPreviewStrip');
      if (strip && strip.querySelector('img')) return true;
    }
    const receiptModal = document.getElementById('receiptModal');
    if (receiptModal && receiptModal.classList.contains('active')) return true;
    const datePickerModal = document.getElementById('datePickerModal');
    if (datePickerModal && datePickerModal.classList.contains('active')) return true;
  } catch (e) {}
  return false;
}

/* ================= 서버 저장 =================
   저장 요청은 세 갈래로 나뉜다.
   1) 새 사진 → PUT /imageTable/<key>.json  (사진 한 장씩, 이미 올린 사진은 다시 보내지 않음)
   2) state·snapshots → PUT /state.json, /snapshots.json  (배열이 줄어들 때 서버에 옛 항목이 남지 않도록 통째 교체)
      ※ PATCH 는 깊은 병합이라 expenses 같은 배열이 짧아지면 뒤쪽 항목이 서버에 그대로 남는다(유령 지출·유령 영수증).
        그래서 배열을 담은 두 값만 PUT 으로 교체하고, imageTable 은 어느 경우에도 다시 보내지 않는다.
   3) 그 밖의 작은 값 → PATCH /church_budget_system<부서>.json  { changeLog, restorePw, clientId, updatedAt }
   updatedAt 을 마지막에 올려 다른 PC의 실시간 동기화(EventSource)를 깨운다. */
function putJson(url, value) {
  return fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value)
  }).then(res => res.ok).catch(() => false);
}

function patchJson(url, value) {
  return fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value)
  }).then(res => res.ok).catch(() => false);
}

// 사진 한 장만 서버에 저장 (같은 키면 덮어쓰기 — 내용이 같으니 결과도 같다)
async function uploadImageToServer(base, key) {
  const url = imageStore.get(key);
  if (typeof url !== 'string' || !url.startsWith('data:image')) return true;
  const ok = await putJson(`${base}/imageTable/${encodeURIComponent(key)}.json`, url);
  if (ok) uploadedImageKeys.add(key);
  return ok;
}

// 서버에서 더 이상 쓰지 않는 사진 지우기 (지출·백업 어디에서도 참조하지 않는 사진만)
// serverKeys: 서버에 실제로 있는 사진 키 목록. 읽지 못했으면(null) 아무것도 지우지 않는다.
async function removeUnusedImages(base, usedKeys, serverKeys) {
  if (!remoteLoaded) return;                              // 서버 내용을 한 번도 못 받았다면 지우지 않는다(사진을 통째로 날리는 사고 방지)
  if (!Array.isArray(serverKeys)) return;                 // 서버 사진 목록을 확인하지 못했을 때도 지우지 않는다
  const doomed = serverKeys.filter(key => !usedKeys.has(String(key)));
  for (let i = 0; i < doomed.length; i++) {
    const key = String(doomed[i]);
    let ok = false;
    try {
      const res = await fetch(`${base}/imageTable/${encodeURIComponent(key)}.json`, { method: 'DELETE' });
      ok = res.ok;
    } catch (e) { ok = false; }
    if (!ok) continue;
    const url = imageStore.get(key);
    imageStore.delete(key);
    uploadedImageKeys.delete(key);
    photoMissingKeys.delete(key);
    if (url && imageKeyByUrl.get(url) === key) imageKeyByUrl.delete(url);
  }
}

async function putToServer(claimEtag) {
  const ts = Date.now();
  const sendVersion = dirtyVersion;
  const prevRemoteTs = lastRemoteUpdatedAt;
  const prevOwnTs = lastOwnSaveTs;
  lastRemoteUpdatedAt = ts;
  lastOwnSaveTs = ts;
  pendingSaves++;
  const base = `${FIREBASE_DB_URL}/church_budget_system${DB_SUFFIX}`;
  let stage = '사진';
  try {
    // state 의 사진을 사진 저장소(imageStore)에 등록한다 (아직 키가 없는 새 사진이 키를 얻는 곳)
    packForServer();

    // 0) 사진 정리를 위해 서버에 있는 사진 키만 가볍게 확인한다 (사진 내용은 받지 않음)
    const serverImageKeys = remoteLoaded ? await fetchServerImageKeys() : null;

    // 1) 새로 추가·수정된 사진만 개별 업로드 (실패하면 state 는 올리지 않는다 — 사진 없는 참조를 남기지 않기 위해)
    const pendingKeys = [];
    imageStore.forEach((url, key) => { if (!uploadedImageKeys.has(key)) pendingKeys.push(key); });
    for (let i = 0; i < pendingKeys.length; i++) {
      const ok = await uploadImageToServer(base, pendingKeys[i]);
      if (!ok) {
        // 서버에 아무것도 쓰지 못했으므로 '저장한 시각'도 되돌린다 (다음 저장이 충돌 확인을 다시 하도록)
        lastRemoteUpdatedAt = prevRemoteTs;
        lastOwnSaveTs = prevOwnTs;
        saveFailed = true;
        updBanner();
        showToast('영수증 사진 업로드에 실패했습니다 (' + (i + 1) + '/' + pendingKeys.length + '). 잠시 후 자동으로 다시 시도합니다.');
        return;
      }
    }

    // 1-b) 사진이 모두 서버에 올라갔으니, 이 브라우저의 state 사진 원본을 '@img:<key>' 참조로 바꾼다
    //      (업로드가 끝나기 전에 바꾸면 사진을 잃을 수 있으므로 반드시 성공 뒤에 한다)
    compactLocalImageRefs();
    const packedNow = packForServer();

    // 1-c) 저장 자리 선점: 충돌 확인 시점에 읽은 saveClaim 의 ETag 와 지금 값이 같을 때만 선점이 성공한다.
    //      확인과 저장 사이에 다른 PC가 먼저 선점·저장했으면 412 가 되어, 그쪽 내용을 덮지 않고 중단한다.
    if (claimEtag) {
      stage = '저장 선점';
      const claimRes = await fetch(`${base}/saveClaim.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'if-match': claimEtag },
        body: JSON.stringify({ clientId: CLIENT_ID, ts: ts })
      });
      if (claimRes.status === 412) {
        lastRemoteUpdatedAt = prevRemoteTs;
        lastOwnSaveTs = prevOwnTs;
        pendingConflict = { updatedAt: Date.now() };
        showSyncNotice('다른 PC에서 먼저 저장한 내용이 있습니다. 이 화면의 수정 내용은 아직 서버에 저장되지 않았습니다. [지금 불러오기]를 누르면 다른 PC의 내용으로 바뀝니다.');
        return;
      }
      if (!claimRes.ok) throw new Error('saveClaim');
    }

    // 2) 회계 데이터·백업 기록 교체 (imageTable 은 보내지 않는다)
    stage = '회계 데이터';
    if (!(await putJson(`${base}/state.json`, packedNow.state))) throw new Error('state');
    if (!(await putJson(`${base}/snapshots.json`, packedNow.snaps))) throw new Error('snapshots');

    // 3) 그 밖의 값 + 갱신 시각 (다른 PC에 알리는 신호)
    stage = '동기화 정보';
    const metaOk = await patchJson(`${base}.json`, {
      changeLog: changeLog,
      restorePw: restorePw || false,
      clientId: CLIENT_ID,
      updatedAt: ts
    });
    if (!metaOk) throw new Error('meta');

    if (sendVersion > savedVersion) savedVersion = sendVersion;
    saveFailed = false;
    updBanner();

    // 4) 지출·백업에서 빠진 사진은 서버에서도 정리한다 (저장을 막지 않도록 뒤에서 조용히)
    removeUnusedImages(base, packedNow.usedKeys, serverImageKeys);
  } catch (e) {
    // 실패했으면 '저장한 시각'을 되돌린다 — 다음 저장이 다른 PC의 최신 내용과 겹치지 않게 다시 확인하도록
    lastRemoteUpdatedAt = prevRemoteTs;
    lastOwnSaveTs = prevOwnTs;
    saveFailed = true;
    updBanner();
    showToast('서버 저장 실패 (' + stage + ') - 인터넷 연결을 확인하세요. 자동으로 다시 시도합니다.');
  } finally {
    pendingSaves = Math.max(0, pendingSaves - 1);
  }
}

function jget(u) {
  return fetch(u + (u.indexOf('?') === -1 ? '?_=' + Date.now() : ''), { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : null));
}

/* ================= 다른 PC의 최신 저장과 겹치지 않는지 확인한 뒤 저장 ================= */
async function saveToFirebase(options) {
  const opts = options || {};
  if (!isAdmin) return;
  // 저장 직전 후처리(변경 이력 기록) — 하단 스크립트에서 등록한다
  if (typeof window.onBeforeFirebaseSave === 'function') {
    try { window.onBeforeFirebaseSave(); } catch (e) {}
  }
  const forced = opts.force === true || window.__forceSave === true;
  if (window.__forceSave) window.__forceSave = false;
  if (forced) {
    pendingConflict = null;
    await putToServer();
    return;
  }
  if (conflictChecking) { conflictRetry = true; return; }
  conflictChecking = true;
  pendingSaves++;
  try {
    const base = `${FIREBASE_DB_URL}/church_budget_system${DB_SUFFIX}`;
    // 충돌 확인용 조회는 실패를 null 로 뭉개지 않는다. 확인이 안 되면 저장하지 않고 재시도에 맡긴다.
    const jgetStrict = u => fetch(u + '?_=' + Date.now(), { cache: 'no-store' })
      .then(r => { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
    const claimEtagPromise = fetch(`${base}/saveClaim.json`, {
      cache: 'no-store',
      headers: { 'X-Firebase-ETag': 'true' }
    }).then(r => {
      if (!r.ok) throw new Error('서버 오류 (' + r.status + ')');
      return r.headers.get('ETag');
    });
    const [remoteTs, remoteClient, claimEtag] = await Promise.all([
      jgetStrict(`${base}/updatedAt.json`),
      jgetStrict(`${base}/clientId.json`),
      claimEtagPromise
    ]);
    const newerOnOtherPc = typeof remoteTs === 'number' && remoteTs > lastRemoteUpdatedAt && !!remoteClient && remoteClient !== CLIENT_ID;
    if (newerOnOtherPc) {
      if (document.hidden) {
        // 탭이 숨겨진 상태에서는 확인 창을 띄울 수 없으므로, 다른 PC의 최신 내용을 덮어쓰지 않고 저장을 보류한다
        pendingConflict = { updatedAt: remoteTs };
        showSyncNotice('다른 PC에서 더 최근에 저장한 내용이 있습니다. 이 화면의 수정 내용은 아직 서버에 저장되지 않았습니다. [지금 불러오기]를 누르면 다른 PC의 내용으로 바뀝니다.');
        return;
      }
      const overwrite = await CHDialog.confirm('다른 PC에서 먼저 저장한 내용이 있습니다.\n\n[확인] 내 내용으로 덮어쓰기\n[취소] 서버의 최신 내용 불러오기 (내 수정은 취소됨)');
      if (!overwrite) {
        pendingConflict = null;
        hideSyncNotice();
        await loadFromFirebase(false);
        return;
      }
      pendingConflict = null;
      hideSyncNotice();
    }
    await putToServer(claimEtag);
  } catch (e) {
    // 충돌 확인 자체가 실패하면 다른 PC의 최신 내용을 덮을 수 있으므로 저장하지 않는다.
    // saveFailed 를 켜 두면 10초 주기 자동 재시도가 확인부터 다시 한다.
    saveFailed = true;
    updBanner();
  } finally {
    pendingSaves = Math.max(0, pendingSaves - 1);
    conflictChecking = false;
    if (conflictRetry) { conflictRetry = false; saveToFirebase(); }
  }
}

window.addEventListener('beforeunload', e => {
  /* 저장 중(pendingSaves)이라는 이유만으로는 막지 않는다. 서버에 아직 못 올린 변경이나
     작성 중인 폼이 실제로 있을 때만 브라우저 경고가 뜬다.
     (이 창 자체는 브라우저가 강제하는 것이라 디자인을 바꿀 수 없다) */
  if (!acctUnloadApproved && acctUnsaved()) { e.preventDefault(); e.returnValue = ''; }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  // 탭을 떠날 때는 저장하지 않은 변경이 있을 때만 서버에 올린다 (불필요한 전체 저장 방지)
  if (isAdmin && hasUnsavedChanges()) saveToFirebase();
});

async function pollRemoteUpdate() {
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/church_budget_system${DB_SUFFIX}/updatedAt.json?_=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const ts = await res.json();
    if (typeof ts === 'number' && ts > lastRemoteUpdatedAt) {
      lastRemoteUpdatedAt = ts;
      loadFromFirebase(true);
    }
  } catch (e) {}
}

const CLIENT_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
let firebaseStream = null;
let firebaseRefetchTimer = null;
let pollFallbackTimer = null;
let streamConnected = false;
let streamEverOpened = false;

function startRealtimeSync() {
  const realtimeSupported = typeof EventSource !== 'undefined';

  const connect = () => {
    if (firebaseStream) { try { firebaseStream.close(); } catch (e) {} }
    streamConnected = false;
    firebaseStream = new EventSource(`${FIREBASE_DB_URL}/church_budget_system${DB_SUFFIX}/updatedAt.json`);
    let firstEvent = true;
    const onChange = () => {
      if (firstEvent) { firstEvent = false; return; }
      clearTimeout(firebaseRefetchTimer);
      firebaseRefetchTimer = setTimeout(() => loadFromFirebase(true), 300);
    };
    firebaseStream.addEventListener('open', () => {
      streamConnected = true;
      // 끊긴 사이 놓친 변경을 따라잡는다
      if (streamEverOpened) loadFromFirebase(true);
      streamEverOpened = true;
    });
    firebaseStream.addEventListener('put', onChange);
    firebaseStream.addEventListener('patch', onChange);
    firebaseStream.onerror = () => {
      streamConnected = false;
      try { firebaseStream.close(); } catch (e) {}
      setTimeout(connect, 3000);
    };
  };

  if (realtimeSupported) connect();

  // 5초 폴링은 실시간 연결(EventSource)이 없거나 끊긴 동안에만 도는 안전망이다.
  // 실시간 연결이 살아 있는 동안에는 폴링하지 않는다.
  if (!pollFallbackTimer) {
    pollFallbackTimer = setInterval(() => {
      if (realtimeSupported && streamConnected) return;
      pollRemoteUpdate();
    }, 5000);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadFromFirebase(true);
  });
}

async function loadFromFirebase(fromRemoteEvent) {
  try {
    // 사진(imageTable, 지금 4MB 가량)은 시작할 때 받지 않는다.
    // root 전체가 아니라 작은 값들만 따로 받는다: state · snapshots · changeLog · restorePw · updatedAt · clientId
    // (사진은 화면에 필요할 때 ensureImage 로 한 장씩 받는다)
    const base = photoBaseUrl();
    const stateRes = await fetch(`${base}/state.json?_=${Date.now()}`, { cache: 'no-store' });
    if (!stateRes.ok) return;
    remoteLoaded = true;
    const [remoteState, remoteSnaps, remoteLog, remotePw, remoteTs, remoteClient] = await Promise.all([
      stateRes.json(),
      jget(`${base}/snapshots.json`),
      jget(`${base}/changeLog.json`),
      jget(`${base}/restorePw.json`),
      jget(`${base}/updatedAt.json`),
      jget(`${base}/clientId.json`)
    ]);
    // 예전 코드와 같은 모양으로 맞춰 둔다 (state 안의 '@img:<key>' 참조는 그대로 둔다 — 사진은 볼 때만 받음)
    const remote = { state: remoteState, snapshots: remoteSnaps, changeLog: remoteLog, restorePw: remotePw, updatedAt: remoteTs, clientId: remoteClient };
    if (typeof remote.updatedAt === 'number' && remote.updatedAt > lastRemoteUpdatedAt) lastRemoteUpdatedAt = remote.updatedAt;
    // 내가 방금 저장한 내용이면 무시
    if (fromRemoteEvent === true && remote && remote.clientId === CLIENT_ID) return;
    if (fromRemoteEvent === true && isAdmin && (pendingSaves > 0 || (remote && typeof remote.updatedAt === 'number' && remote.updatedAt < lastOwnSaveTs))) return;
    // 입력 중이거나 저장하지 않은 수정이 있으면 화면을 갈아엎지 않고 알림만 띄운다
    if (fromRemoteEvent === true && remote && remote.state && (isUserEditing() || hasUnsavedChanges())) {
      showSyncNotice('다른 PC에서 새 데이터가 저장되었습니다. 입력 중이거나 저장하지 않은 수정 내용이 있어 화면은 그대로 두었습니다. 입력을 마친 뒤 [지금 불러오기]를 눌러 주세요.');
      return;
    }
    if (remote && Array.isArray(remote.changeLog)) {
      changeLog = remote.changeLog;
      try { localStorage.setItem(CHANGELOG_KEY, JSON.stringify(changeLog)); } catch (e) {}
    }
    if (remote.state && remote.restorePw !== undefined && remote.restorePw !== null) {
      restorePw = remote.restorePw || null;
      try { localStorage.setItem(PW_KEY, JSON.stringify(restorePw)); } catch (e) {}
    }
    if (remote.state && Array.isArray(remote.state.categories)) {
      const prev = state;
      state = sanitizeState(remote.state);
      if (fromRemoteEvent !== true) {
        state.selectedDept = DEPT;
        if (firstRemoteLoad) applyEntryDefaults();
      }
      if (fromRemoteEvent === true) {
        ['activeView', 'currentSubCategoryId', 'editingCategoryId', 'editingExpenseId', 'openCategoryIds', 'selectedYearMonth', 'selectedDept'].forEach(k => { state[k] = prev[k]; });
      }
      if (Array.isArray(remote.snapshots)) {
        backupSnapshots = remote.snapshots.map(snap => ({
          ...snap,
          data: sanitizeState(snap.data)
        }));
      }
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      saveSnapshotsToLocalStorage();
      // 서버 내용을 그대로 받았으므로 미저장 변경 없음으로 표시
      savedVersion = dirtyVersion;
      pendingConflict = null;
      hideSyncNotice();
      applyLoadedDataToUI();
      firstRemoteLoad = false;
    } else if (state.categories.length > 0 || backupSnapshots.length > 0) {
      saveToFirebase();
    }
  } catch (e) {}
  if (!firebaseStream && fromRemoteEvent !== true) startRealtimeSync();
}

/* ================= localStorage 저장 (용량 초과 대비) ================= */
function isQuotaExceededError(err) {
  if (!err) return false;
  return err.name === 'QuotaExceededError'
    || err.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    || err.code === 22
    || err.code === 1014
    || /quota/i.test(String(err.message || ''));
}

// 백업 스냅샷에서 사진 원본(base64)만 걷어낸 경량 사본 — 기록은 남기고 용량만 줄인다
function stripSnapshotImages(snapshot) {
  try {
    const copy = JSON.parse(JSON.stringify(snapshot));
    if (copy && copy.data && Array.isArray(copy.data.expenses)) {
      copy.data.expenses = copy.data.expenses.map(e => ({ ...e, receiptImgs: [], receiptImg: '' }));
    }
    return copy;
  } catch (e) {
    return snapshot;
  }
}

// 저장용 스냅샷 목록 만들기: 오래된 자동 백업부터 제외하고, 필요하면 자동 백업의 사진을 걷어낸다.
// (화면과 서버의 원본 backupSnapshots 는 건드리지 않고 '저장되는 사본'만 줄인다)
function buildSnapshotsForStorage(opts) {
  const dropOldestAutos = (opts && opts.dropOldestAutos) || 0;
  const stripAutoImages = !!(opts && opts.stripAutoImages);
  const autos = backupSnapshots.filter(s => s.auto);
  const dropIds = {};
  if (dropOldestAutos > 0) {
    autos.slice(Math.max(0, autos.length - dropOldestAutos)).forEach(s => { dropIds[s.id] = true; });
  }
  const out = [];
  backupSnapshots.forEach(s => {
    if (dropIds[s.id]) return;
    out.push((stripAutoImages && s.auto) ? stripSnapshotImages(s) : s);
  });
  return out;
}

function saveSnapshotsToLocalStorage() {
  const autoCount = backupSnapshots.filter(s => s.auto).length;
  const attempts = [{}];
  if (autoCount > 0) {
    attempts.push({ stripAutoImages: true });
    for (let drop = 1; drop <= autoCount && attempts.length < 12; drop++) {
      attempts.push({ dropOldestAutos: drop, stripAutoImages: true });
    }
  }
  for (let i = 0; i < attempts.length; i++) {
    try {
      localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(buildSnapshotsForStorage(attempts[i])));
      if (i > 0) showToast('저장 공간이 부족해 오래된 자동 백업의 사진·기록 일부를 줄여 저장했습니다. (서버에는 그대로 보관됩니다)');
      return true;
    } catch (e) {
      if (!isQuotaExceededError(e)) return false;
    }
  }
  showToast('로컬 저장 공간이 부족해 백업 기록은 저장하지 못했습니다. 회계 데이터는 정상 저장됩니다.');
  return false;
}

function saveToLocalStorage(opts) {
  /* 자동 백업처럼 사용자가 만든 변경이 아닌 저장은 미저장 경고 대상이 아니다.
     로컬에는 이미 기록되므로 새로고침해도 사라지지 않는다. */
  if (!opts || !opts.noDirty) markDirty();
  // 1) 회계 데이터(state)는 항상 먼저 저장한다 — 백업 저장에 실패해도 본 데이터는 남는다
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    showToast(isQuotaExceededError(e)
      ? '로컬 저장 공간이 부족합니다. 사진이 많은 백업 기록을 정리해 주세요. (서버 저장은 계속 시도합니다)'
      : '로컬 저장에 실패했습니다: ' + (e && e.message ? e.message : e));
  }
  // 2) 백업 기록은 용량이 모자라면 오래된 자동 백업부터 정리하며 저장한다
  saveSnapshotsToLocalStorage();
  saveToFirebase();
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.categories)) {
        state = sanitizeState(parsed);
      }
    }
    const snapRaw = localStorage.getItem(SNAPSHOTS_KEY);
    if (snapRaw) {
      const parsedSnaps = JSON.parse(snapRaw);
      if (Array.isArray(parsedSnaps)) {
        backupSnapshots = parsedSnaps.map(snap => ({
          ...snap,
          data: sanitizeState(snap.data)
        }));
      }
    }
  } catch (e) {}

  if (!state.selectedYearMonth) {
    state.selectedYearMonth = initYM;
  }
  state.selectedDept = DEPT;
  // 화면에 들어올 때는 이번 달 지출관리부터 (저장된 달·화면은 무시)
  applyEntryDefaults();
  loadFromFirebase();
}

let toastTimer = null;
function showToast(msg, actionLabel, actionFn) {
  const toast = document.getElementById('toast');
  toast.textContent = '';
  toast.appendChild(document.createTextNode(msg));
  if (actionLabel && actionFn) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = actionLabel;
    btn.style.cssText = 'margin-left:12px;padding:4px 12px;border:1px solid #fff;border-radius:14px;background:transparent;color:#fff;font-weight:800;cursor:pointer;';
    btn.onclick = () => { clearTimeout(toastTimer); toast.style.display = 'none'; actionFn(); };
    toast.appendChild(btn);
  }
  toast.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.style.display = 'none';
  }, actionLabel ? 8000 : 2600);
}

/* 삭제 되돌리기: 삭제 직전 categories/expenses 깊은 복사를 보관했다가 복원한다 */
function snapshotForUndo() {
  return JSON.parse(JSON.stringify({
    categories: state.categories,
    expenses: state.expenses,
    openCategoryIds: state.openCategoryIds
  }));
}
function undoDelete(snap) {
  state.categories = snap.categories;
  state.expenses = snap.expenses;
  state.openCategoryIds = snap.openCategoryIds;
  renderCategoryListView();
  if (state.currentSubCategoryId !== null) renderSubExpenseList();
  triggerAutoSave();
  showToast('삭제를 되돌렸습니다.');
}

/* 지출 입력 기본값: 이번 달을 보고 있으면 오늘 날짜, 다른 달이면 그 달 1일 */
function defaultExpenseDate() {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (state.selectedYearMonth === ym) {
    return `${ym}-${String(now.getDate()).padStart(2, '0')}`;
  }
  return `${state.selectedYearMonth}-01`;
}
const LAST_BUYER_KEY = 'church_acct_last_buyer';
function lastBuyer() {
  try { return localStorage.getItem(LAST_BUYER_KEY) || ''; } catch (e) { return ''; }
}

function triggerAutoSave() {
  saveToLocalStorage();
  const indicator = document.getElementById('autoSaveIndicator');
  const text = document.getElementById('autoSaveStatusText');
  indicator.style.backgroundColor = 'var(--warning-color)';
  text.innerText = '저장 중...';

  setTimeout(() => {
    indicator.style.backgroundColor = 'var(--success-color)';
    const t = new Date();
    const timeStr = `${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}:${String(t.getSeconds()).padStart(2,'0')}`;
    text.innerText = `실시간 자동 저장됨 (${timeStr})`;
  }, 200);
}

function renderShrinkFitText(text, normalLimit = 15) {
  if (!text) return '';
  const str = String(text);
  const len = str.length;
  let fontSize = '13.5px';
  if (len > 35) fontSize = '9px';
  else if (len > 24) fontSize = '10px';
  else if (len > normalLimit) fontSize = '11.5px';

  return `<div style="width:100%; height:100%; display:flex; align-items:center; overflow:hidden;">
    <span style="display:block; font-size:${fontSize}; line-height:1.2; word-break:break-all; width:100%;">${escapeHtml(str)}</span>
  </div>`;
}

function renderShrinkFitCenter(text, normalLimit = 10) {
  if (!text) return '';
  const str = String(text);
  const len = str.length;
  let fontSize = '13px';
  if (len > 22) fontSize = '9.5px';
  else if (len > 14) fontSize = '11px';
  else if (len > normalLimit) fontSize = '12px';

  return `<div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; overflow:hidden; text-align:center;">
    <span style="display:block; font-size:${fontSize}; line-height:1.2; word-break:break-all; width:100%;">${escapeHtml(str)}</span>
  </div>`;
}

window.onVoucherAccountInputChange = function() {
  const bank = document.getElementById('vBankName').value || '';
  const holder = document.getElementById('vAccountHolder').value || '';
  const accNum = document.getElementById('vAccountNum').value || '';
  const claimant = document.getElementById('vClaimantInput').value || '';

  if (!state.voucher) state.voucher = {};
  state.voucher.bank = bank;
  state.voucher.holder = holder;
  state.voucher.account = accNum;
  state.voucher.claimant = claimant;

  const bankEl = document.getElementById('vBankCell');
  const holderEl = document.getElementById('vHolderCell');
  const accNumEl = document.getElementById('vAccNumCell');
  const claimantEl = document.getElementById('vClaimantName');

  if (bankEl) bankEl.innerHTML = renderShrinkFitCenter(bank, 7);
  if (holderEl) holderEl.innerHTML = renderShrinkFitCenter(holder, 5);
  if (accNumEl) accNumEl.innerHTML = renderShrinkFitCenter(accNum, 14);

  const displayClaimant = claimant || holder || '';
  if (claimantEl) claimantEl.innerText = displayClaimant ? displayClaimant.split('').join(' ') : '';

  triggerAutoSave();
};

window.onDeptChange = function(newDept) {
  state.selectedDept = newDept;
  document.getElementById('voucherDeptSelect').value = newDept;
  document.getElementById('receiptDeptSelect').value = newDept;
  renderReportPreviewTable();
  renderVoucherPreview();
  renderReceiptsView();
  /* 부서 선택은 보기 상태라 저장·미저장 경고 대상이 아니다 */
  showToast(`부서가 [${newDept}]로 변경되었습니다.`);
};

window.onVoucherDeptChange = function(newDept) {
  state.selectedDept = newDept;
  document.getElementById('deptSelect').value = newDept;
  document.getElementById('receiptDeptSelect').value = newDept;
  renderReportPreviewTable();
  renderVoucherPreview();
  renderReceiptsView();
  /* 부서 선택은 보기 상태라 저장·미저장 경고 대상이 아니다 */
  showToast(`부서가 [${newDept}]로 변경되었습니다.`);
};

window.onReceiptDeptChange = function(newDept) {
  state.selectedDept = newDept;
  document.getElementById('deptSelect').value = newDept;
  document.getElementById('voucherDeptSelect').value = newDept;
  renderReportPreviewTable();
  renderVoucherPreview();
  renderReceiptsView();
  /* 부서 선택은 보기 상태라 저장·미저장 경고 대상이 아니다 */
  showToast(`부서가 [${newDept}]로 변경되었습니다.`);
};

async function downloadBlob(content, defaultFileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });

  if (window.showSaveFilePicker) {
    try {
      let ext = '.bin';
      if (defaultFileName.endsWith('.xls')) ext = '.xls';
      else if (defaultFileName.endsWith('.json')) ext = '.json';

      const handle = await window.showSaveFilePicker({
        suggestedName: defaultFileName,
        types: [{
          description: ext === '.xls' ? 'Excel 파일 (.xls)' : 'JSON 백업 파일 (.json)',
          accept: { [mimeType.split(';')[0]]: [ext] }
        }]
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      showToast(` [${handle.name}] 파일 저장이 완료되었습니다.`);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return;
      }
    }
  }

  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = defaultFileName;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  }, 250);
}

function getFormattedStamp(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}_${hh}${min}${ss}`;
}

function getFormattedDateOnly(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

window.createManualBackup = function() {
  const d = new Date();
  const dateStr = `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;

  const snapshot = {
    id: Date.now(),
    title: `광양교회 회계 백업 [${state.selectedDept}] ${formatYearMonthText(state.selectedYearMonth)}`,
    createdAt: dateStr,
    data: JSON.parse(JSON.stringify(state))
  };

  backupSnapshots.unshift(snapshot);
  saveToLocalStorage();
  updateBackupCountBadge();
  showToast(` [${dateStr}] 백업 시점이 저장되었습니다!`);
};

function updateBackupCountBadge() {
  const el = document.getElementById('backupCountBadge');
  if (!el) return;
  const n = backupSnapshots.length;
  el.innerText = n;
  el.style.display = n ? '' : 'none';
}

window.openRestoreModal = function() {
  renderSnapshotList();
  const m = document.getElementById('backupModal');
  m.classList.add('active');
  if (window.MH) window.MH.open(m, function () { window.closeRestoreModal(); });  /* 뒤로가기 → 이 창만 닫힘 */
};

window.closeRestoreModal = function(e) {
  if (e && e.target !== e.currentTarget && e.target.tagName !== 'BUTTON') return;
  const m = document.getElementById('backupModal');
  m.classList.remove('active');
  if (window.MH) window.MH.close(m);
};

function renderSnapshotList() {
  const container = document.getElementById('snapshotListContainer');
  container.innerHTML = '';

  if (backupSnapshots.length === 0) {
    container.innerHTML = '<div style="font-size: 13px; color: var(--ink-secondary); padding: 16px 0; text-align: center;">저장된 백업 기록이 없습니다.</div>';
    return;
  }

  backupSnapshots.forEach(snap => {
    const item = document.createElement('div');
    item.className = 'snapshot-item';
    const catCount = snap.data.categories ? snap.data.categories.length : 0;
    const expCount = snap.data.expenses ? snap.data.expenses.length : 0;

    item.innerHTML = `
      <div class="snapshot-info">
        <span class="snapshot-date"> ${escapeHtml(snap.createdAt)}</span>
        <span class="snapshot-meta">${escapeHtml(snap.title)} · 항목 ${catCount}개 · 지출 ${expCount}건</span>
      </div>
      <div class="snapshot-actions">
        <button type="button" class="btn-backup primary" onclick="restoreFromSnapshot(${snap.id})">복원</button>
        <button type="button" class="btn-action-icon del" onclick="deleteSnapshot(${snap.id})" title="백업 삭제">✕</button>
      </div>
    `;
    container.appendChild(item);
  });
}

window.restoreFromSnapshot = async function(snapshotId) {
  if (!(await window.guardRestore())) return;
  const target = backupSnapshots.find(s => s.id === snapshotId);
  if (!target) return;

  state = sanitizeState(JSON.parse(JSON.stringify(target.data)));
  document.getElementById('selectedMonthInput').value = state.selectedYearMonth;
  if (state.selectedDept) {
    document.getElementById('deptSelect').value = state.selectedDept;
    document.getElementById('voucherDeptSelect').value = state.selectedDept;
    document.getElementById('receiptDeptSelect').value = state.selectedDept;
  }

  closeRestoreModal();
  renderCategoryListView();
  if (state.currentSubCategoryId !== null) {
    renderSubExpenseList();
  }
  if (state.activeView === 'preview') {
    renderReportPreviewTable();
  }
  if (state.activeView === 'voucher') {
    renderVoucherPreview();
  }
  if (state.activeView === 'receipts') {
    renderReceiptsView();
  }

  triggerAutoSave();
  showToast(` [${target.createdAt}] 데이터로 복원되었습니다.`);
};

window.deleteSnapshot = function(snapshotId) {
  backupSnapshots = backupSnapshots.filter(s => s.id !== snapshotId);
  saveToLocalStorage();
  updateBackupCountBadge();
  renderSnapshotList();
  showToast('백업 기록이 삭제되었습니다.');
};

/* ================= 영수증 사진 압축 ================= */
// 영수증은 '글자가 읽히는 정도'가 중요해서 최대 1280px · JPEG 0.75 로 줄인다.
// (휴대폰 원본 3~5MB → 보통 100~250KB) 그림을 못 읽거나 canvas 가 막혀 있으면 원본을 그대로 쓴다.
const RECEIPT_MAX_DIM = 1280;
const RECEIPT_JPEG_QUALITY = 0.75;
const RECEIPT_TARGET_BYTES = 400 * 1024; // 이보다 크면 한 단계 더 줄인다

function dataUrlBytes(url) {
  if (typeof url !== 'string') return 0;
  const comma = url.indexOf(',');
  if (comma < 0) return url.length;
  const b64 = url.slice(comma + 1);
  let pad = 0;
  if (b64.endsWith('==')) pad = 2;
  else if (b64.endsWith('=')) pad = 1;
  return Math.max(0, Math.floor(b64.length * 3 / 4) - pad);
}

function compressDataUrl(url, maxDim, quality) {
  return new Promise(resolve => {
    if (typeof url !== 'string' || !url.startsWith('data:image')) { resolve(url); return; }
    let done = false;
    let timer = null;
    const finish = v => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve(typeof v === 'string' && v ? v : url);
    };
    // 그림 디코드가 끝나지 않는 경우에도 입력이 멈추지 않도록 안전장치
    timer = setTimeout(() => finish(url), 8000);
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const iw = img.naturalWidth || img.width || 0;
          const ih = img.naturalHeight || img.height || 0;
          if (!iw || !ih) { finish(url); return; }
          const scale = Math.min(1, maxDim / Math.max(iw, ih));
          const w = Math.max(1, Math.round(iw * scale));
          const h = Math.max(1, Math.round(ih * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { finish(url); return; }
          // 투명 PNG 영수증이 검게 나오지 않도록 흰색 바탕을 깔고 그린다
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const out = canvas.toDataURL('image/jpeg', quality);
          finish((typeof out === 'string' && out.startsWith('data:image') && out.length < url.length) ? out : url);
        } catch (e) { finish(url); }
      };
      img.onerror = () => finish(url);
      img.src = url;
    } catch (e) { finish(url); }
  });
}

// 영수증 한 장 압축: 1280px/0.75 로 시작해, 아직 크면 화질을 한두 단계 더 낮춘다.
async function compressReceiptImage(url) {
  let out;
  try { out = await compressDataUrl(url, RECEIPT_MAX_DIM, RECEIPT_JPEG_QUALITY); } catch (e) { out = url; }
  const steps = [[RECEIPT_MAX_DIM, 0.62], [1000, 0.6]];
  for (let i = 0; i < steps.length && dataUrlBytes(out) > RECEIPT_TARGET_BYTES; i++) {
    let smaller;
    try { smaller = await compressDataUrl(out, steps[i][0], steps[i][1]); } catch (e) { break; }
    if (dataUrlBytes(smaller) >= dataUrlBytes(out)) break;
    out = smaller;
  }
  return out;
}

function resolveImgRefs(st, table) {
  if (!st || !Array.isArray(st.expenses)) return st;
  const t = table || {};
  const f = u => {
    if (typeof u !== 'string' || !u.startsWith('@img:')) return u;
    const key = u.slice(5);
    let v = t[key];
    if (v === undefined) v = t[+key]; // 예전 사진표(배열) 호환
    return (typeof v === 'string' && v) ? v : '';
  };
  st.expenses.forEach(e => {
    if (Array.isArray(e.receiptImgs)) e.receiptImgs = e.receiptImgs.map(f);
    if (e.receiptImg) e.receiptImg = f(e.receiptImg);
  });
  return st;
}

window.exportBackupFile = async function() {
  showToast('백업 파일을 만드는 중입니다...');
  const nowD = new Date();
  const timeStamp = getFormattedStamp(nowD);
  const deptName = state.selectedDept || '유초등부';
  const ymTag = (state.selectedYearMonth || initYM).replace('-', '년_') + '월';

  // state 는 사진을 '@img:<key>' 참조로만 갖고 있으므로, 백업 파일에 담을 사진을 먼저 받아 둔다
  const needRefs = [];
  const collect = st => { if (st && Array.isArray(st.expenses)) st.expenses.forEach(e => getExpenseImages(e).forEach(u => needRefs.push(u))); };
  collect(state);
  backupSnapshots.forEach(s => collect(s && s.data));
  const pendingPhotoCount = needRefs.filter(u => imageRefKey(u) !== null && !cachedPhoto(u) && !photoMissingKeys.has(imageRefKey(u))).length;
  if (pendingPhotoCount > 0) {
    showToast(`영수증 사진 ${pendingPhotoCount}장을 불러오는 중입니다...`);
    await ensureImages(needRefs, (done, total) => {
      if (done % 5 === 0 || done === total) showToast(`영수증 사진 ${done}/${total}장 불러오는 중...`);
    });
  }
  const missingPhotoKeys = new Set();

  // 같은 사진은 한 번만 저장하고 백업 내역에서는 참조로 대체
  const table = [];
  const indexOf = new Map();
  const toRef = u => {
    const ready = cachedPhoto(u);
    if (typeof ready !== 'string' || !ready.startsWith('data:image')) {
      const key = imageRefKey(u);
      if (key !== null) missingPhotoKeys.add(key);   // 서버에서 받지 못한 사진
      return u;
    }
    if (!indexOf.has(ready)) { indexOf.set(ready, table.length); table.push(ready); }
    return '@img:' + indexOf.get(ready);
  };
  const pack = st => {
    const c = JSON.parse(JSON.stringify(st));
    if (Array.isArray(c.expenses)) {
      c.expenses.forEach(e => {
        if (Array.isArray(e.receiptImgs)) e.receiptImgs = e.receiptImgs.map(toRef);
        if (e.receiptImg) e.receiptImg = toRef(e.receiptImg);
      });
    }
    return c;
  };

  const packedState = pack(state);
  const packedSnaps = backupSnapshots.map(s => ({ ...s, data: pack(s.data) }));
  for (let i = 0; i < table.length; i++) {
    if (table[i].length > 150000) table[i] = await compressDataUrl(table[i], 1400, 0.72);
  }

  const exportData = {
    system: "광양교회 교회학교 회계관리",
    version: "v2.1",
    exportDate: nowD.toISOString(),
    imageTable: table,
    currentState: packedState,
    snapshots: packedSnaps
  };

  const jsonStr = JSON.stringify(exportData);
  const fileName = `광양교회_회계_백업_${deptName}_${ymTag}_${timeStamp}.json`;

  downloadBlob(jsonStr, fileName, 'application/json');
  if (missingPhotoKeys.size > 0) {
    showToast(`백업 파일을 만들었지만 사진 ${missingPhotoKeys.size}장은 불러오지 못해 빠졌습니다. 인터넷 연결을 확인한 뒤 다시 저장해 주세요.`);
  }
};

window.importBackupFile = function(inputEl) {
  const file = inputEl.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(evt) {
    try {
      const imported = JSON.parse(evt.target.result);
      if (imported.imageTable) {
        // 파일 사진표(배열 또는 객체)를 이 브라우저 사진 저장소에 등록한다
        const table = adoptImportedImageTable(imported.imageTable);
        resolveImgRefs(imported.currentState, table);
        resolveImgRefs(imported.state, table);
        if (Array.isArray(imported.snapshots)) imported.snapshots.forEach(s => resolveImgRefs(s && s.data, table));
      }
      const rawState = imported.currentState || imported.state || (imported.categories ? imported : null);
      if (rawState && typeof rawState === 'object') {
        state = sanitizeState(rawState);
        const importedSnaps = imported.snapshots || imported.backupSnapshots;
        if (Array.isArray(importedSnaps)) {
          backupSnapshots = importedSnaps.map(s => ({
            ...s,
            data: sanitizeState(s.data)
          }));
        }
        if (state.selectedDept) {
          document.getElementById('deptSelect').value = state.selectedDept;
          document.getElementById('voucherDeptSelect').value = state.selectedDept;
          document.getElementById('receiptDeptSelect').value = state.selectedDept;
        }
        document.getElementById('selectedMonthInput').value = state.selectedYearMonth;

        window.__forceSave = true;
        saveToLocalStorage();
        window.__forceSave = false;
        updateBackupCountBadge();
        renderSnapshotList();
        renderCategoryListView();
        renderVoucherPreview();
        renderReportPreviewTable();
        renderReceiptsView();
        closeRestoreModal();
        showToast('백업 파일을 불러왔습니다. 자동으로 서버에 저장되니 저장이 끝날 때까지 새로고침하지 마세요.');
      } else {
        CHDialog.alert('올바르지 않은 백업 파일 형식입니다.');
      }
    } catch (e) {
      CHDialog.alert('파일을 읽는 도중 오류가 발생했습니다: ' + e.message);
    }
  };
  reader.readAsText(file);
  inputEl.value = '';
};

function formatWon(num) {
  return (num || 0).toLocaleString('ko-KR') + '원';
}
function formatNum(num) {
  return (num || 0).toLocaleString('ko-KR');
}
function formatYearMonthText(ymStr) {
  const [y, m] = ymStr.split('-');
  return `${y}년 ${parseInt(m, 10)}월`;
}

function numberToKorean(number) {
  if (number === 0) return '일금영원정';
  const units = ['', '만', '억', '조'];
  const smallUnits = ['', '십', '백', '천'];
  const numDigits = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];

  let numStr = String(number);
  let result = '';
  let unitIndex = 0;

  while (numStr.length > 0) {
    const chunk = numStr.slice(-4);
    numStr = numStr.slice(0, -4);
    let chunkResult = '';

    for (let i = 0; i < chunk.length; i++) {
      const digit = parseInt(chunk[chunk.length - 1 - i], 10);
      if (digit > 0) {
        chunkResult = numDigits[digit] + smallUnits[i] + chunkResult;
      }
    }

    if (chunkResult.length > 0) {
      result = chunkResult + units[unitIndex] + result;
    }
    unitIndex++;
  }

  return '일금' + result + '원정';
}

window.switchView = function(viewName) {
  state.activeView = viewName;
  const manageArea = document.getElementById('viewManageArea');
  const previewArea = document.getElementById('viewReportPreview');
  const voucherArea = document.getElementById('viewVoucherPreview');
  const detailInputArea = document.getElementById('viewDetailInputArea');
  const receiptsArea = document.getElementById('viewReceiptsArea');

  const tabManage = document.getElementById('tabBtnManage');
  const tabPreview = document.getElementById('tabBtnPreview');
  const tabVoucher = document.getElementById('tabBtnVoucher');
  const tabReceipts = document.getElementById('tabBtnReceipts');

  manageArea.style.display = 'none';
  detailInputArea.style.display = 'none';
  previewArea.style.display = 'none';
  voucherArea.style.display = 'none';
  receiptsArea.style.display = 'none';

  tabManage.classList.remove('active');
  tabPreview.classList.remove('active');
  tabVoucher.classList.remove('active');
  tabReceipts.classList.remove('active');

  if (viewName === 'manage') {
    manageArea.style.display = 'block';
    tabManage.classList.add('active');
    renderCategoryListView();
  } else if (viewName === 'voucher') {
    voucherArea.style.display = 'block';
    tabVoucher.classList.add('active');
    renderVoucherPreview();
  } else if (viewName === 'preview') {
    previewArea.style.display = 'block';
    tabPreview.classList.add('active');
    renderReportPreviewTable();
  } else if (viewName === 'receipts') {
    receiptsArea.style.display = 'block';
    tabReceipts.classList.add('active');
    renderReceiptsView();
  }
  /* 1225-211: 탭 전환도 히스토리에 한 칸(같은 상태면 안 쌓임 · 복원 중에는 안 쌓음) */
  acctHistPush();
};

/* ================= 1225-212: 회계 상단 4개 탭 좌우 스와이프 전환 =================
   지출 관리 ↔ 지출결의서 ↔ 결산보고서 ↔ 영수증 모아보기 (index.html 탭 줄과 같은 순서).
   · 왼쪽으로 밀면(손가락이 왼쪽=dx<0) 다음 탭, 오른쪽으로 밀면 이전 탭. 처음·마지막 탭에서는 더 넘기지 않는다.
   · 감도는 동행부(TOGETHER core.js 서브탭 스와이프)와 동일: 500ms 안에 |dx| > 56 이고 |dx| > |dy| × 1.6 일 때만 전환한다.
   · input·textarea·select·contenteditable·가로 스크롤 표(table·.sheet-scroll-container·.view-tabs·.table-scroll) 위에서
     시작한 터치, 세부 지출 상세 화면(#viewDetailInputArea 표시 중), 팝업이 열린 상태, 허브 화면(__gateMode)에서는 전환하지 않는다.
   · 탭 클릭과 똑같이 switchView(view) 를 부른다 → #acct?view=… 히스토리 연동·권한 처리가 그대로 따라간다. */
const ACCT_SWIPE_TABS = ['manage', 'voucher', 'preview', 'receipts'];
let acctSwipeX = null, acctSwipeY = null, acctSwipeAt = 0;
function acctPopupOpen() {
  try {
    const ovs = document.querySelectorAll('.modal-overlay, .ch-modal-ov, .ch-ev-sheet');
    for (let i = 0; i < ovs.length; i++) {
      const el = ovs[i];
      if (el.classList.contains('modal-overlay')) {
        if (el.classList.contains('active') || el.classList.contains('open') || /flex|block/.test(el.style.display || '')) return true;
      } else if (el.style.display !== 'none') return true;
    }
  } catch (e) {}
  return false;
}
function acctSwipeBlocked(target) {
  if (window.__gateMode) return true;                        /* 허브 화면(회계 아님) */
  if (!state) return true;
  const detail = document.getElementById('viewDetailInputArea');
  if (detail && detail.style.display !== 'none') return true;   /* 세부 지출 상세 화면에서는 넘기지 않는다 */
  const n = target && target.nodeType === 1 ? target : (target && target.parentNode);
  if (n && n.closest) {
    if (n.closest('input, textarea, select, [contenteditable="true"], .table-scroll, .sheet-scroll-container, .view-tabs, table')) return true;
    if (n.closest('.modal-overlay, .ch-modal-ov, .ch-ev-sheet')) return true;
  }
  return acctPopupOpen();
}
function acctSwipeMove(dir) {
  const cur = state.activeView || 'manage';
  const i = ACCT_SWIPE_TABS.indexOf(cur);
  if (i < 0) return false;
  const j = i + dir;
  if (j < 0 || j >= ACCT_SWIPE_TABS.length) return false;
  switchView(ACCT_SWIPE_TABS[j]);
  return true;
}
document.addEventListener('touchstart', function (e) {
  const t = e.touches && e.touches[0];
  if (!t || acctSwipeBlocked(e.target)) { acctSwipeX = null; acctSwipeY = null; return; }
  acctSwipeX = t.clientX; acctSwipeY = t.clientY; acctSwipeAt = Date.now();
}, { passive: true });
document.addEventListener('touchcancel', function () { acctSwipeX = null; acctSwipeY = null; }, { passive: true });
document.addEventListener('touchend', function (e) {
  if (acctSwipeX === null) return;
  const t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
  const sx = acctSwipeX, sy = acctSwipeY;
  acctSwipeX = null; acctSwipeY = null;
  if (!t || acctSwipeBlocked(e.target)) return;
  const dx = t.clientX - sx, dy = t.clientY - sy, dt = Date.now() - acctSwipeAt;
  if (dt > 500) return;
  if (Math.abs(dx) <= 56) return;
  if (Math.abs(dx) <= Math.abs(dy) * 1.6) return;
  acctSwipeMove(dx < 0 ? 1 : -1);
}, { passive: true });

let lastShiftAt = 0;
window.shiftMonth = function(delta) {
  const nowMs = Date.now();
  if (nowMs - lastShiftAt < 400) return;
  lastShiftAt = nowMs;
  const [y, m] = state.selectedYearMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  const nextY = d.getFullYear();
  const nextM = String(d.getMonth() + 1).padStart(2, '0');
  setYearMonth(`${nextY}-${nextM}`);
};

window.onMonthInputChange = function(val) {
  if (val) setYearMonth(val);
};

async function setYearMonth(ym) {
  /* 달 이동은 보기 상태라 저장하지 않는다. 다만 작성 중인 항목 폼은 달을 바꾸면 비워지므로 먼저 확인한다 */
  if (hasUnsavedCatForm()) {
    if (!(await CHDialog.confirm('작성 중인 항목 내용이 사라져요. 달을 바꿀까요?'))) {
      document.getElementById('selectedMonthInput').value = state.selectedYearMonth;
      return;
    }
  }
  state.selectedYearMonth = ym;
  document.getElementById('selectedMonthInput').value = ym;
  cancelCategoryEdit();
  resetSubExpenseMoveMode();

  renderCategoryListView();

  if (state.currentSubCategoryId !== null) {
    document.getElementById('subExpDate').value = defaultExpenseDate();
    renderSubExpenseList();
  }

  if (state.activeView === 'preview') {
    renderReportPreviewTable();
  }
  if (state.activeView === 'voucher') {
    renderVoucherPreview();
  }
  if (state.activeView === 'receipts') {
    renderReceiptsView();
  }
  /* 1225-211: 달 이동도 히스토리에 한 칸 */
  acctHistPush();
  /* 달 이동만으로는 미저장 변경이 생기지 않는다 (새로고침 경고 방지) */
}

window.toggleAccordion = function(catId, event) {
  if (event && (event.target.closest('.category-actions') || event.target.closest('.btn-go-detail'))) return;
  const idx = state.openCategoryIds.indexOf(catId);
  if (idx > -1) {
    state.openCategoryIds.splice(idx, 1);
  } else {
    state.openCategoryIds.push(catId);
  }
  renderCategoryListView();
  acctHistPush();   /* 1225-211: 아코디언 펼침/접힘도 역순 대상 */
};

function getExpenseImages(item) {
  if (Array.isArray(item.receiptImgs) && item.receiptImgs.length > 0) {
    return item.receiptImgs;
  }
  if (item.receiptImg) {
    return [item.receiptImg];
  }
  return [];
}

// 영수증 썸네일 한 칸. 사진이 아직 없으면 🧾 자리만 보여 주고,
// 사진은 화면에 보일 때(또는 누를 때) 그 한 장만 받는다 (목록은 사진을 기다리지 않는다).
function receiptThumbHtml(item, imgs, staticOnly) {
  if (!imgs || imgs.length === 0) {
    return `<div class="receipt-thumb-btn" style="cursor: default;"><span>영수증<br>없음</span></div>`;
  }
  const ref = imgs[0];
  const src = cachedPhoto(ref);
  const inner = `
        <img data-photo-ref="${escapeHtml(ref)}" src="${escapeHtml(src || PHOTO_PLACEHOLDER_SRC)}" class="receipt-thumb-img${src ? '' : ' photo-pending'}" alt="영수증">
        ${imgs.length > 1 ? `<span class="receipt-count-badge">+${imgs.length}</span>` : ''}
      `;
  /* 항목 이동 모드에서는 카드 전체가 선택 버튼이라 영수증 확대 버튼을 두지 않는다 */
  if (staticOnly) {
    return `
    <div class="receipt-thumbs-group">
      <div class="receipt-thumb-btn" style="cursor: default;">${inner}</div>
    </div>`;
  }
  return `
    <div class="receipt-thumbs-group">
      <button type="button" class="receipt-thumb-btn" onclick="openExpenseGallery(${item.id})" title="영수증 확인 (총 ${imgs.length}장)">
        ${inner}
      </button>
    </div>`;
}

/* ================= 지출 일자 선택 달력 ================= */
// 브라우저 기본 달력은 화면 크기에 따라 '완료' 버튼이 밀려나는 경우가 있어 자체 달력을 쓴다.
// 달을 자유롭게 넘길 수 있어 전월·다른 달에 결제한 날짜도 그대로 입력할 수 있다.
let dpSelectedDate = '';
let dpViewYM = '';

function padTwo(n) { return String(n).padStart(2, '0'); }
function toDateStr(d) { return `${d.getFullYear()}-${padTwo(d.getMonth() + 1)}-${padTwo(d.getDate())}`; }
function todayDateStr() { return toDateStr(new Date()); }

function formatDateKorean(dateStr) {
  if (!dateStr) return '날짜를 선택하세요';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const wd = ['일', '월', '화', '수', '목', '금', '토'][new Date(y, m - 1, d).getDay()];
  return `${y}년 ${m}월 ${d}일 (${wd})`;
}

window.openDatePicker = function() {
  const input = document.getElementById('subExpDate');
  const current = (input && input.value) || '';
  dpSelectedDate = /^\d{4}-\d{2}-\d{2}$/.test(current) ? current : `${state.selectedYearMonth}-01`;
  dpViewYM = dpSelectedDate.slice(0, 7);
  const m = document.getElementById('datePickerModal');
  m.classList.add('active');
  if (window.MH) window.MH.open(m, function () { window.closeDatePicker(); });  /* 뒤로가기 → 달력만 닫힘 */
  renderDatePickerGrid();
};

window.closeDatePicker = function(ev) {
  if (ev && ev.target !== ev.currentTarget) return;
  const m = document.getElementById('datePickerModal');
  m.classList.remove('active');
  if (window.MH) window.MH.close(m);
};

window.dpShiftMonth = function(delta) {
  const parts = dpViewYM.split('-');
  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1 + delta, 1);
  dpViewYM = `${d.getFullYear()}-${padTwo(d.getMonth() + 1)}`;
  renderDatePickerGrid();
};

window.dpSelectToday = function() {
  dpSelectedDate = todayDateStr();
  dpViewYM = dpSelectedDate.slice(0, 7);
  renderDatePickerGrid();
};

window.applyDatePicker = function() {
  const input = document.getElementById('subExpDate');
  if (input) {
    input.value = dpSelectedDate;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  window.closeDatePicker();
};

function renderDatePickerGrid() {
  const parts = dpViewYM.split('-');
  const y = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
  document.getElementById('dpTitle').textContent = `${y}년 ${m}월`;
  const grid = document.getElementById('dpGrid');
  grid.innerHTML = '';

  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const prevMonthDays = new Date(y, m - 1, 0).getDate();
  const todayStr = todayDateStr();

  const cells = [];
  for (let i = firstWeekday - 1; i >= 0; i--) {
    const d = new Date(y, m - 1, prevMonthDays - i);
    cells.push({ date: toDateStr(d), day: d.getDate(), inMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(y, m - 1, day);
    cells.push({ date: toDateStr(d), day, inMonth: true });
  }
  const after = new Date(y, m - 1, daysInMonth + 1);
  while (cells.length % 7 !== 0) {
    cells.push({ date: toDateStr(after), day: after.getDate(), inMonth: false });
    after.setDate(after.getDate() + 1);
  }

  cells.forEach(cell => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dp-day';
    const cellDate = new Date(cell.date + 'T00:00:00');
    if (cellDate.getDay() === 0) btn.classList.add('sun');
    if (!cell.inMonth) btn.classList.add('other-month');
    if (cell.date === todayStr) btn.classList.add('today');
    if (cell.date === dpSelectedDate) btn.classList.add('selected');
    btn.textContent = String(cell.day);
    btn.onclick = () => {
      dpSelectedDate = cell.date;
      if (!cell.inMonth) dpViewYM = cell.date.slice(0, 7);
      renderDatePickerGrid();
    };
    grid.appendChild(btn);
  });

  document.getElementById('dpSelectedText').textContent = `선택: ${formatDateKorean(dpSelectedDate)}`;
}

// 항목(예산)이 속한 달과 실제 결제일의 달이 다르면 목록에서 표시해 준다 (전월 결제 등)
function expenseDateTag(item, ym) {
  const date = String((item && item.date) || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith(ym)) return '';
  return ` <span class="other-month-tag">${parseInt(date.slice(5, 7), 10)}월 결제</span>`;
}

/* 항목 세부내역 팝업에 들어갈 지출 목록 HTML (기존 펼침 본문과 같은 내용) */
function buildCatExpenseItemsHtml(catExpenses, ymText, currentYM) {
  let expenseItemsHtml = '';
  if (catExpenses.length === 0) {
    expenseItemsHtml = `<div class="empty-state">${ymText}에 등록된 세부 지출이 없습니다. 아래 [+ 세부 지출 추가/수정하기] 버튼을 눌러 추가하세요.</div>`;
  } else {
    catExpenses.forEach(item => {
      // 관리자 모드에서는 수정 화면에 들어가지 않고 배지 클릭만으로 송금완료 ↔ 미송금을 바꿀 수 있다
      let statusBadge = '';
      if (item.status === 'self') {
        statusBadge = `<span class="status-badge-btn status-self">본인지출</span>`;
      } else if (isAdmin) {
        statusBadge = item.status === 'done'
          ? `<button type="button" class="status-badge-btn status-done" style="cursor:pointer;" title="클릭하면 미송금으로 되돌립니다" onclick="toggleExpenseStatus(${item.id}, event)">송금완료 ✓</button>`
          : `<button type="button" class="status-badge-btn status-pending" style="cursor:pointer;" title="클릭하면 송금완료로 표시합니다" onclick="toggleExpenseStatus(${item.id}, event)">미송금 · 클릭→완료</button>`;
      } else {
        statusBadge = item.status === 'done'
          ? `<span class="status-badge-btn status-done">송금완료 ✓</span>`
          : `<span class="status-badge-btn status-pending">미송금</span>`;
      }

      const isMe = item.buyer === '본인';
      const imgs = getExpenseImages(item);
      const receiptHtml = receiptThumbHtml(item, imgs);

      expenseItemsHtml += `
        <div class="expense-item">
          <div class="expense-item-main">
            <div class="expense-desc-wrap">
              <div class="expense-desc">${escapeHtml(item.desc)}</div>
              <div class="expense-amount">${formatWon(item.amount)}</div>
            </div>
            ${receiptHtml}
          </div>
          <div class="expense-meta-row">
            <div>
              <span class="buyer-badge ${isMe ? 'me' : ''}">결제: ${escapeHtml(item.buyer)}</span>
              <span style="margin-left: 6px;">${escapeHtml(item.date)}${expenseDateTag(item, currentYM)}</span>
            </div>
            <div>${statusBadge}</div>
          </div>
        </div>
      `;
    });
  }
  return expenseItemsHtml;
}

let catDetailPopupCatId = null;
window.openCategoryDetailPopup = function(catId, event) {
  if (event && event.target.closest('.category-actions')) return;
  const cat = state.categories.find(c => c.id === catId);
  if (!cat) return;
  catDetailPopupCatId = catId;
  const ymText = formatYearMonthText(state.selectedYearMonth);
  document.getElementById('catDetailTitle').innerText = `[${cat.name}] ${ymText} 세부 지출 조회`;
  const bodyEl = document.getElementById('catDetailBody');
  bodyEl.innerHTML = buildCatExpenseItemsHtml(state.expenses.filter(e => e.categoryId === cat.id), ymText, state.selectedYearMonth);
  hydratePhotoSlots(bodyEl);
  const goBtn = document.getElementById('catDetailGoBtn');
  goBtn.onclick = function() { closeCategoryDetailPopup(); openDetailView(catId); };
  const m = document.getElementById('catDetailModal');
  m.classList.add('active');
  if (window.MH) window.MH.open(m, function() { window.closeCategoryDetailPopup(); }); /* 뒤로가기 → 팝업만 닫힘 */
};
window.closeCategoryDetailPopup = function(e) {
  if (e && e.target !== e.currentTarget) return;
  const m = document.getElementById('catDetailModal');
  if (!m || !m.classList.contains('active')) return;
  m.classList.remove('active');
  catDetailPopupCatId = null;
  if (window.MH) window.MH.close(m);
};

function renderCategoryListView() {
  const currentYM = state.selectedYearMonth;
  const ymText = formatYearMonthText(currentYM);

  document.getElementById('bannerMonthTitle').innerText = ymText;

  const monthCategories = state.categories.filter(c => c.yearMonth === currentYM);

  let monthTotalBudget = 0;
  let monthTotalSupport = 0;
  let monthTotalReserve = 0;
  let monthTotalSpent = 0;
  let monthDoneTransfers = 0;
  let monthPendingTransfers = 0;

  monthCategories.forEach(cat => {
    monthTotalBudget += cat.budget;
    monthTotalSupport += (cat.support || 0);
    monthTotalReserve += (cat.reserve || 0);
    const catExpenses = state.expenses.filter(e => e.categoryId === cat.id);
    catExpenses.forEach(exp => {
      monthTotalSpent += exp.amount;
      if (exp.status === 'pending') {
        monthPendingTransfers += exp.amount;
      } else {
        monthDoneTransfers += exp.amount;
      }
    });
  });

  const monthTotalSource = monthTotalBudget + monthTotalSupport + monthTotalReserve;
  const monthRemain = monthTotalSource - monthTotalSpent;

  document.getElementById('bannerTotalIncome').innerHTML = `${formatWon(monthTotalSource)} <span style="font-size:12px; opacity:0.85; font-weight:normal; white-space:nowrap;">(예산 ${formatNum(monthTotalBudget)}${monthTotalSupport > 0 ? ` + 찬조 ${formatNum(monthTotalSupport)}` : ''}${monthTotalReserve > 0 ? ` + 예비비 ${formatNum(monthTotalReserve)}` : ''})</span>`;
  document.getElementById('bannerTotalExpense').innerText = formatWon(monthTotalSpent);
  document.getElementById('bannerTotalSpent').innerText = formatWon(monthTotalSpent);
  document.getElementById('bannerDoneTransfers').innerText = formatWon(monthDoneTransfers);
  document.getElementById('bannerPendingTransfers').innerText = formatWon(monthPendingTransfers);
  document.getElementById('bannerTotalRemain').innerText = monthRemain < 0
    ? `초과 (+${formatWon(Math.abs(monthRemain))})`
    : `잔액 ${formatWon(monthRemain)}`;

  const container = document.getElementById('categoryCardsContainer');
  const summaryEl = document.getElementById('catTotalSummary');
  container.innerHTML = '';
  summaryEl.innerText = `총 ${monthCategories.length}개 항목`;

  if (monthCategories.length === 0) {
    container.innerHTML = `<div class="empty-state">${ymText}에 등록된 예산 항목이 없습니다.<br>위에서 [+ 항목 등록하기] 버튼으로 새 항목을 추가해 보세요.</div>`;
    return;
  }

  monthCategories.forEach(cat => {
    const catExpenses = state.expenses.filter(e => e.categoryId === cat.id);
    const spent = catExpenses.reduce((sum, item) => sum + item.amount, 0);
    const pendingTransfers = catExpenses.filter(e => e.status === 'pending').reduce((sum, item) => sum + item.amount, 0);
    const doneTransfers = spent - pendingTransfers;

    const catSupport = cat.support || 0;
    const catReserve = cat.reserve || 0;
    const catTotalSource = cat.budget + catSupport + catReserve;
    const catRemain = catTotalSource - spent;

    const baseBudget = catTotalSource > 0 ? catTotalSource : spent;
    let donePercent = baseBudget > 0 ? (doneTransfers / baseBudget) * 100 : 0;
    let pendingPercent = baseBudget > 0 ? (pendingTransfers / baseBudget) * 100 : 0;

    if (donePercent + pendingPercent > 100) {
      const scale = 100 / (donePercent + pendingPercent);
      donePercent *= scale;
      pendingPercent *= scale;
    }

    const card = document.createElement('div');
    card.className = 'category-card';

    card.innerHTML = `
      <div class="category-card-header" onclick="openCategoryDetailPopup(${cat.id}, event)">
        <div class="category-top">
          <div class="category-name-wrap">
            <span class="toggle-badge" title="세부내역 보기">▶</span>
            <span class="category-name">${escapeHtml(cat.name)}</span>
            <span style="font-size: 11.5px; color: var(--ink-secondary); font-weight: normal; flex-shrink: 0;">(${catExpenses.length}건)</span>
          </div>
          <div class="category-actions">
            <button type="button" class="btn-action-icon" onclick="startEditCategory(${cat.id})">수정</button>
            <button type="button" class="btn-action-icon del" onclick="deleteCategory(${cat.id})">삭제</button>
          </div>
        </div>

        <div class="category-amounts">
          <span>배정 예산: <strong>${formatWon(cat.budget)}</strong>${catSupport > 0 ? ` <span style="color:var(--support-color);">(+찬조: ${formatWon(catSupport)})</span>` : ''}${catReserve > 0 ? ` <span style="color:var(--support-color);">(+예비비: ${formatWon(catReserve)})</span>` : ''}</span>
          <span>지출 합계: <strong>${formatWon(spent)}</strong></span>
          <span style="color: ${catRemain < 0 ? 'var(--danger-color)' : 'var(--success-color)'}; font-weight: 700;">
            잔액: ${formatWon(catRemain)}
          </span>
        </div>

        <div class="stacked-progress-container">
          <div class="bar-segment-done" style="width: ${donePercent}%;"></div>
          <div class="bar-segment-pending" style="width: ${pendingPercent}%;"></div>
        </div>

        <div class="bar-legend-row">
          <div class="legend-group">
            <div class="legend-item">
              <span class="legend-dot" style="background-color: var(--bar-done);"></span>
              <span>완료: <strong>${formatWon(doneTransfers)}</strong></span>
            </div>
            <div class="legend-item">
              <span class="legend-dot" style="background-color: var(--bar-pending);"></span>
              <span>대기: <strong style="color: var(--warning-color);">${formatWon(pendingTransfers)}</strong></span>
            </div>
          </div>
          <span style="color: ${catRemain < 0 ? 'var(--danger-color)' : 'var(--accent-color)'}; font-weight: 600;">
            ${catTotalSource > 0 ? Math.round((spent / catTotalSource) * 100) : 0}% 집행
          </span>
        </div>
      </div>
    `;
    container.appendChild(card);
  });

  // 목록은 사진을 기다리지 않고 먼저 그린다. 사진은 화면에 보이는 것부터 한 장씩 채운다.
  hydratePhotoSlots(container);
}

/* 항목 목록 스크롤 위치 — 세부 지출에서 항목 목록으로 돌아올 때 그 자리로 복귀한다 */
let acctListScrollY = null;

window.openDetailView = async function(catId) {
  if (hasUnsavedExpenseForm() && !(await CHDialog.confirm('작성 중인 지출 내용이 사라져요. 이동할까요?'))) return;
  resetSubExpenseMoveMode();
  const cat = state.categories.find(c => c.id === catId);
  if (!cat) return;
  /* 항목 목록에서 들어갈 때만 보던 위치를 기억한다 (세부끼리 옮길 때는 덮지 않음) */
  if (document.getElementById('viewManageArea').style.display !== 'none') {
    acctListScrollY = window.pageYOffset || 0;
  }
  state.currentSubCategoryId = catId;

  document.getElementById('viewManageArea').style.display = 'none';
  document.getElementById('viewDetailInputArea').style.display = 'block';
  document.getElementById('detailViewNavTitle').innerText = `[${cat.name}] ${formatYearMonthText(state.selectedYearMonth)} 세부 내역 기입`;
  document.getElementById('subExpDate').value = defaultExpenseDate();

  cancelSubExpenseEdit();
  renderSubExpenseList();
  acctHistPush();   /* 1225-211: 항목 목록 → 세부 지출 화면도 히스토리에 한 칸 */
};

window.backToMainManage = async function() {
  if (hasUnsavedExpenseForm() && !(await CHDialog.confirm('작성 중인 지출 내용이 사라져요. 목록으로 돌아갈까요?'))) return false;
  resetSubExpenseMoveMode();
  cancelSubExpenseEdit();
  state.currentSubCategoryId = null;
  document.getElementById('viewDetailInputArea').style.display = 'none';
  document.getElementById('viewManageArea').style.display = 'block';
  renderCategoryListView();
  /* 맨 위로 올리지 않고, 세부로 들어가기 전 항목 목록에서 보던 그 자리로 돌아간다 */
  if (acctListScrollY !== null) {
    const y = acctListScrollY;
    window.scrollTo(0, y);
    if (window.requestAnimationFrame) window.requestAnimationFrame(function() { window.scrollTo(0, y); });
  }
  acctHistPush();   /* 1225-211: 세부 지출 → 항목 목록 복귀도 히스토리에 한 칸 */
  return true;
};

function renderSubExpenseList() {
  const catId = state.currentSubCategoryId;
  const currentYM = state.selectedYearMonth;
  const catExpenses = state.expenses.filter(e => e.categoryId === catId);
  const container = document.getElementById('subExpenseListContainer');
  const countEl = document.getElementById('subDetailExpenseCount');
  container.innerHTML = '';
  countEl.innerText = `${formatYearMonthText(currentYM)}: ${catExpenses.length}건`;

  /* 항목 이동 모드: 이 항목에 없는 선택은 버리고, 지출이 없으면 모드를 끈다 */
  if (subMoveSelected.size > 0) {
    const here = new Set(catExpenses.map(e => e.id));
    Array.from(subMoveSelected).forEach(id => { if (!here.has(id)) subMoveSelected.delete(id); });
  }
  if (catExpenses.length === 0 && subMoveMode) {
    subMoveMode = false;
    subMoveSelected = new Set();
    subMoveTargetId = '';
  }
  const moveBtn = document.getElementById('btnSubMoveMode');
  if (moveBtn) moveBtn.style.display = (isAdmin && catExpenses.length > 0 && !subMoveMode) ? 'inline-block' : 'none';

  if (catExpenses.length === 0) {
    container.innerHTML = `<div class="empty-state">${formatYearMonthText(currentYM)}에 등록된 세부 지출 내역이 없습니다.<br>위 폼에서 내역을 작성해 주세요.</div>`;
    renderSubMoveBar();
    return;
  }

  catExpenses.forEach(item => {
    /* 이동 모드: 카드 전체를 눌러 선택/해제한다. 수정·삭제·영수증 확대 버튼은 두지 않는다 */
    if (subMoveMode) {
      const isSel = subMoveSelected.has(item.id);
      const imgs = getExpenseImages(item);
      const receiptHtml = receiptThumbHtml(item, imgs, true);
      const isMe = item.buyer === '본인';
      const card = document.createElement('div');
      card.className = `expense-item move-item${isSel ? ' selected' : ''}`;
      card.setAttribute('role', 'checkbox');
      card.setAttribute('aria-checked', isSel ? 'true' : 'false');
      card.setAttribute('tabindex', '0');
      card.setAttribute('data-expense-id', String(item.id));
      card.setAttribute('onclick', `toggleSubExpenseMoveSelect(${item.id})`);
      card.setAttribute('onkeydown', `if(event.key===' '||event.key==='Enter'){event.preventDefault();toggleSubExpenseMoveSelect(${item.id});}`);
      card.innerHTML = `
        <div class="expense-item-main">
          <span class="sub-move-check${isSel ? ' on' : ''}" aria-hidden="true">✓</span>
          <div class="expense-desc-wrap">
            <div class="expense-desc">${escapeHtml(item.desc)}</div>
            <div class="expense-amount">${formatWon(item.amount)}</div>
          </div>
          ${receiptHtml}
        </div>
        <div class="expense-meta-row">
          <div>
            <span class="buyer-badge ${isMe ? 'me' : ''}">결제: ${escapeHtml(item.buyer)}</span>
            <span style="margin-left: 6px;">${escapeHtml(item.date)}${expenseDateTag(item, currentYM)}</span>
          </div>
          <div style="font-size: 11px;">${imgs.length ? `영수증 ${imgs.length}장` : '영수증 없음'}</div>
        </div>
      `;
      container.appendChild(card);
      return;
    }

    let statusBtn = '';
    if (item.status === 'done') {
      statusBtn = `<button type="button" class="status-badge-btn status-done" onclick="toggleSubExpenseStatus(${item.id})">송금완료 ✓</button>`;
    } else if (item.status === 'pending') {
      statusBtn = `<button type="button" class="status-badge-btn status-pending" onclick="toggleSubExpenseStatus(${item.id})">미송금 (클릭 완료)</button>`;
    } else {
      statusBtn = `<span class="status-badge-btn status-self">본인지출</span>`;
    }

    const isMe = item.buyer === '본인';
    const imgs = getExpenseImages(item);
    const receiptHtml = receiptThumbHtml(item, imgs);

    const card = document.createElement('div');
    card.className = 'expense-item';
    card.innerHTML = `
      <div class="expense-item-main">
        <div class="expense-desc-wrap">
          <div class="expense-desc">${escapeHtml(item.desc)}</div>
          <div class="expense-amount">${formatWon(item.amount)}</div>
        </div>
        ${receiptHtml}
      </div>
      <div class="expense-meta-row">
        <div>
          <span class="buyer-badge ${isMe ? 'me' : ''}">결제: ${escapeHtml(item.buyer)}</span>
          <span style="margin-left: 6px;">${escapeHtml(item.date)}${expenseDateTag(item, currentYM)}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 6px;">
          ${statusBtn}
          <button type="button" class="btn-action-icon" onclick="startEditSubExpense(${item.id})">수정</button>
          <button type="button" class="btn-action-icon del" onclick="deleteSubExpenseItem(${item.id})">삭제</button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });

  hydratePhotoSlots(container);
  renderSubMoveBar();
}

/* ================= 세부 지출 항목 이동 =================
   체크한 세부 지출의 categoryId 만 같은 달의 다른 큰 항목으로 바꾼다.
   영수증(receiptImgs)·송금 상태·일자·결제자는 지출 객체에 붙어 있으므로 그대로 따라가고,
   항목별 사용액·잔액, 영수증 모아보기, 지출결의서, 결산보고서, 검색도 categoryId 로 계산하므로 함께 바뀐다. */
let subMoveMode = false;
let subMoveSelected = new Set();
let subMoveTargetId = '';

function resetSubExpenseMoveMode() {
  subMoveMode = false;
  subMoveSelected = new Set();
  subMoveTargetId = '';
  const bar = document.getElementById('subMoveBar');
  if (bar) bar.style.display = 'none';
}

/* 같은 달의 현재 항목을 뺀 나머지 큰 항목들 (이동 대상 후보) */
function subMoveTargetCategories() {
  const catId = state.currentSubCategoryId;
  return state.categories.filter(c => c.yearMonth === state.selectedYearMonth && c.id !== catId);
}

/* 지금 선택된 이동 대상이 실제로 옮길 수 있는 '다른' 항목인지 */
function subMoveTargetValid() {
  if (!subMoveTargetId) return false;
  if (String(subMoveTargetId) === String(state.currentSubCategoryId)) return false;
  return subMoveTargetCategories().some(c => String(c.id) === String(subMoveTargetId));
}

function subMoveSelectedExpenses() {
  const catId = state.currentSubCategoryId;
  return state.expenses.filter(e => e.categoryId === catId && subMoveSelected.has(e.id));
}

function updateSubMoveBarState() {
  const sel = subMoveSelectedExpenses();
  const total = sel.reduce((s, e) => s + (e.amount || 0), 0);
  const summaryEl = document.getElementById('subMoveSummary');
  if (summaryEl) summaryEl.innerText = `선택 ${sel.length}건 · ${formatWon(total)}`;
  const catExpenses = state.expenses.filter(e => e.categoryId === state.currentSubCategoryId);
  const allSel = catExpenses.length > 0 && catExpenses.every(e => subMoveSelected.has(e.id));
  const selAllBtn = document.getElementById('subMoveSelectAll');
  if (selAllBtn) selAllBtn.innerText = allSel ? '전체 해제' : '전체 선택';
  const applyBtn = document.getElementById('btnApplySubMove');
  if (applyBtn) applyBtn.disabled = !(sel.length > 0 && subMoveTargetValid());
}

function renderSubMoveBar() {
  const bar = document.getElementById('subMoveBar');
  if (!bar) return;
  if (!subMoveMode) { bar.style.display = 'none'; return; }
  bar.style.display = 'flex';

  const current = state.categories.find(c => c.id === state.currentSubCategoryId);
  const targets = subMoveTargetCategories();
  const selEl = document.getElementById('subMoveTarget');
  if (selEl) {
    selEl.innerHTML = '';
    const currentId = current ? String(current.id) : '';
    /* 처음 기본값은 현재 항목이다 — 다른 항목을 직접 골랐을 때만 이동 버튼이 켜진다 */
    if (!subMoveTargetId || (subMoveTargetId !== currentId && !targets.some(c => String(c.id) === String(subMoveTargetId)))) {
      subMoveTargetId = currentId;
    }
    if (current) {
      const spentCur = state.expenses.filter(e => e.categoryId === current.id).reduce((s, e) => s + (e.amount || 0), 0);
      const remainCur = (current.budget || 0) + (current.support || 0) + (current.reserve || 0) - spentCur;
      const o = document.createElement('option');
      o.value = currentId;
      o.textContent = `${current.name} (현재 · 잔액 ${formatWon(remainCur)})`;
      selEl.appendChild(o);
    }
    targets.forEach(c => {
      const spent = state.expenses.filter(e => e.categoryId === c.id).reduce((s, e) => s + (e.amount || 0), 0);
      const remain = (c.budget || 0) + (c.support || 0) + (c.reserve || 0) - spent;
      const o = document.createElement('option');
      o.value = String(c.id);
      o.textContent = `${c.name} (잔액 ${formatWon(remain)})`;
      selEl.appendChild(o);
    });
    selEl.disabled = targets.length === 0;
    if (current || targets.length > 0) selEl.value = subMoveTargetId;
  }
  const hint = document.getElementById('subMoveHint');
  if (hint) {
    if (targets.length === 0) {
      hint.textContent = '같은 달에 옮길 수 있는 다른 큰 항목이 없습니다. 먼저 항목을 만들어 주세요.';
      hint.style.display = 'block';
    } else {
      hint.textContent = '';
      hint.style.display = 'none';
    }
  }
  updateSubMoveBarState();
}

window.onSubMoveTargetChange = function(v) {
  subMoveTargetId = v == null ? '' : String(v);
  updateSubMoveBarState();
};

window.openSubExpenseMoveMode = function() {
  if (!isAdmin) { showToast('보기 전용 상태입니다. 수정 권한이 있는 계정만 변경할 수 있습니다.'); return; }
  const catExpenses = state.expenses.filter(e => e.categoryId === state.currentSubCategoryId);
  if (catExpenses.length === 0) return;
  subMoveMode = true;
  subMoveSelected = new Set();
  subMoveTargetId = '';
  renderSubExpenseList();
};

window.cancelSubExpenseMoveMode = function() {
  resetSubExpenseMoveMode();
  renderSubExpenseList();
};

window.toggleSubExpenseMoveSelect = function(id) {
  if (!subMoveMode) return;
  const exp = state.expenses.find(e => e.id === id && e.categoryId === state.currentSubCategoryId);
  if (!exp) return;
  if (subMoveSelected.has(id)) subMoveSelected.delete(id); else subMoveSelected.add(id);
  renderSubExpenseList();
};

window.toggleSubExpenseMoveAll = function() {
  if (!subMoveMode) return;
  const ids = state.expenses.filter(e => e.categoryId === state.currentSubCategoryId).map(e => e.id);
  if (ids.length > 0 && ids.every(id => subMoveSelected.has(id))) subMoveSelected = new Set();
  else subMoveSelected = new Set(ids);
  renderSubExpenseList();
};

/* 선택된 지출의 categoryId 를 바꾸는 핵심 동작. 성공하면 결과 요약, 실패하면 null */
function moveSubExpensesToCategory(ids, targetId) {
  if (!isAdmin) return null;
  const idSet = new Set(ids);
  const target = state.categories.find(c => c.id === targetId && c.yearMonth === state.selectedYearMonth && c.id !== state.currentSubCategoryId);
  if (!target) return null;
  const moving = state.expenses.filter(e => idSet.has(e.id) && e.categoryId === state.currentSubCategoryId);
  if (moving.length === 0) return null;
  const movingIds = new Set(moving.map(e => e.id));
  let total = 0, receiptCount = 0;
  moving.forEach(e => { total += (e.amount || 0); receiptCount += getExpenseImages(e).length; });
  state.expenses = state.expenses.map(e => movingIds.has(e.id) ? { ...e, categoryId: target.id } : e);
  /* 수정 중이던 지출을 옮겼다면 수정 폼을 비워 충돌을 막는다 */
  if (state.editingExpenseId !== null && movingIds.has(state.editingExpenseId)) cancelSubExpenseEdit();
  return { moved: moving.length, total, receiptCount, target };
}

window.confirmMoveSubExpenses = async function() {
  if (!isAdmin) { showToast('보기 전용 상태입니다. 수정 권한이 있는 계정만 변경할 수 있습니다.'); return; }
  if (!subMoveMode) return;
  const sel = subMoveSelectedExpenses();
  if (sel.length === 0) { showToast('옮길 세부 지출을 먼저 선택해 주세요.'); return; }
  const target = state.categories.find(c => String(c.id) === String(subMoveTargetId) && c.yearMonth === state.selectedYearMonth && c.id !== state.currentSubCategoryId);
  const source = state.categories.find(c => c.id === state.currentSubCategoryId);
  if (!target) { showToast('옮길 큰 항목을 선택해 주세요.'); return; }
  const ids = sel.map(e => e.id);
  const total = sel.reduce((s, e) => s + (e.amount || 0), 0);
  const receiptCount = sel.reduce((s, e) => s + getExpenseImages(e).length, 0);
  const ok = await CHDialog.confirm(
    `세부 지출 ${sel.length}건 (${formatWon(total)})을\n'${source ? source.name : ''}' → '${target.name}' 항목으로 이동할까요?` +
    (receiptCount > 0 ? `\n영수증 ${receiptCount}장도 함께 이동됩니다.` : '')
  );
  if (!ok) return;
  const result = moveSubExpensesToCategory(ids, target.id);
  if (!result) { showToast('이동할 세부 지출을 찾지 못했습니다.'); renderSubExpenseList(); return; }
  resetSubExpenseMoveMode();
  renderSubExpenseList();
  renderCategoryListView();
  if (state.activeView === 'receipts') renderReceiptsView();
  if (state.activeView === 'voucher') renderVoucherPreview();
  if (state.activeView === 'preview') renderReportPreviewTable();
  triggerAutoSave();
  const receiptNote = result.receiptCount > 0 ? ` (영수증 ${result.receiptCount}장 포함)` : '';
  showToast(`${result.moved}건 (${formatWon(result.total)})을 '${result.target.name}' 항목으로 이동했습니다.${receiptNote}`);
};

document.getElementById('subExpBuyer').addEventListener('input', function(e) {
  const statusEl = document.getElementById('subExpStatus');
  if (e.target.value.trim() === '본인') {
    statusEl.value = 'self';
  } else if (statusEl.value === 'self') {
    statusEl.value = 'pending';
  }
});

let currentSubReceiptDataUrls = [];

window.handleSubReceiptMultiSelect = function(inputEl) {
  const files = Array.from(inputEl.files || []);
  if (files.length === 0) return;

  // 고른 순서대로 담는다 (압축이 늦게 끝난 사진이 순서를 바꾸지 않도록)
  const baseList = currentSubReceiptDataUrls.slice();
  const slots = new Array(files.length).fill(null);
  let loaded = 0;
  let finished = false;

  const finishAll = () => {
    if (finished) return;
    finished = true;
    currentSubReceiptDataUrls = baseList.concat(slots.filter(Boolean));
    renderSubMultiPreview();
  };
  const onOne = (idx, url) => {
    slots[idx] = url;
    loaded++;
    if (loaded === files.length) finishAll();
  };

  showToast('영수증 사진을 압축하는 중... (' + files.length + '장)');
  files.forEach((file, idx) => {
    const reader = new FileReader();
    reader.onload = async function(evt) {
      let small = evt.target.result;
      try { small = await compressReceiptImage(small); } catch (e) {}
      onOne(idx, small);
    };
    reader.onerror = function() { onOne(idx, null); };
    try { reader.readAsDataURL(file); } catch (e) { onOne(idx, null); }
  });
  inputEl.value = '';
};

function renderSubMultiPreview() {
  const strip = document.getElementById('subFormMultiPreviewStrip');
  const clearBtn = document.getElementById('subBtnClearAllReceipts');
  strip.innerHTML = '';

  if (currentSubReceiptDataUrls.length === 0) {
    clearBtn.style.display = 'none';
    return;
  }

  clearBtn.style.display = 'inline-block';
  clearBtn.innerText = `영수증 전체 삭제 (${currentSubReceiptDataUrls.length}장)`;

  currentSubReceiptDataUrls.forEach((url, idx) => {
    const box = document.createElement('div');
    box.className = 'multi-preview-thumb-box';
    const src = cachedPhoto(url) || PHOTO_PLACEHOLDER_SRC;
    box.innerHTML = `
      <img data-photo-ref="${escapeHtml(url)}" src="${escapeHtml(src)}" class="${cachedPhoto(url) ? '' : 'photo-pending'}" alt="영수증_${idx+1}" data-title="영수증 ${idx+1}" onclick="openPhotoBox(this)">
      <button type="button" class="btn-remove-single" onclick="removeSingleReceipt(${idx})" title="삭제">✕</button>
    `;
    strip.appendChild(box);
  });
}

// 수정 화면에 불러온 영수증 중 아직 서버에서 받지 않은 사진을 한 장씩 받아 보여 준다.
// (못 받은 사진은 '@img:<key>' 참조 그대로 남겨 두므로 저장해도 사진이 사라지지 않는다)
async function loadSubFormPhotos() {
  for (let i = 0; i < currentSubReceiptDataUrls.length; i++) {
    const ref = currentSubReceiptDataUrls[i];
    if (imageRefKey(ref) === null || cachedPhoto(ref)) continue;
    const url = await ensureImage(ref);
    if (!url) continue;
    if (currentSubReceiptDataUrls[i] !== ref) continue;   // 그사이 목록이 바뀌었으면 건너뜀
    currentSubReceiptDataUrls[i] = url;
    renderSubMultiPreview();
  }
}

window.removeSingleReceipt = function(idx) {
  currentSubReceiptDataUrls.splice(idx, 1);
  renderSubMultiPreview();
};

window.clearAllSubReceiptImages = function() {
  currentSubReceiptDataUrls = [];
  const inputEl = document.getElementById('subExpReceipt');
  if (inputEl) inputEl.value = '';
  renderSubMultiPreview();
};

window.handleSaveSubExpense = function() {
  const descInput = document.getElementById('subExpDesc');
  const amountInput = document.getElementById('subExpAmount');
  const dateInput = document.getElementById('subExpDate');
  const buyerInput = document.getElementById('subExpBuyer');
  const statusInput = document.getElementById('subExpStatus');
  const errorMsg = document.getElementById('subExpErrorMsg');

  const desc = descInput.value.trim();
  const amount = parseInt(amountInput.value, 10);
  const date = dateInput.value;
  const buyer = buyerInput.value.trim();
  const status = statusInput.value;

  if (!desc || isNaN(amount) || !date || !buyer) {
    errorMsg.style.display = 'block';
    return;
  }
  errorMsg.style.display = 'none';

  const finalImgs = [...currentSubReceiptDataUrls];
  const firstImg = finalImgs.length > 0 ? finalImgs[0] : "";

  if (state.editingExpenseId) {
    state.expenses = state.expenses.map(exp => {
      if (exp.id === state.editingExpenseId) {
        return {
          ...exp,
          desc,
          amount,
          date,
          buyer,
          status,
          receiptImgs: finalImgs,
          receiptImg: firstImg
        };
      }
      return exp;
    });
  } else {
    const newExpense = {
      id: Date.now(),
      categoryId: state.currentSubCategoryId,
      desc,
      amount,
      date,
      buyer,
      status,
      receiptImgs: finalImgs,
      receiptImg: firstImg
    };
    state.expenses.unshift(newExpense);
  }

  try { localStorage.setItem(LAST_BUYER_KEY, buyer); } catch (e) {}
  cancelSubExpenseEdit();
  renderSubExpenseList();
  triggerAutoSave();
};

window.startEditSubExpense = function(expId) {
  const exp = state.expenses.find(e => e.id === expId);
  if (!exp) return;

  state.editingExpenseId = expId;
  document.getElementById('subExpDesc').value = exp.desc;
  document.getElementById('subExpAmount').value = exp.amount;
  document.getElementById('subExpDate').value = exp.date;
  document.getElementById('subExpBuyer').value = exp.buyer;
  document.getElementById('subExpStatus').value = exp.status;

  currentSubReceiptDataUrls = getExpenseImages(exp).slice();
  renderSubMultiPreview();
  loadSubFormPhotos();   // '@img:<key>' 참조는 그 사진만 받아서 보여 준다

  document.getElementById('expFormTitle').innerText = '세부 지출 내역 수정';
  document.getElementById('btnSubmitSubExp').innerText = '수정 완료';
  document.getElementById('btnCancelSubExpEdit').style.display = 'inline-block';
  resetAcctFormBaseline();
  document.getElementById('expenseFormCard').scrollIntoView({ behavior: 'smooth' });
};

window.cancelSubExpenseEdit = function() {
  state.editingExpenseId = null;
  document.getElementById('subExpDesc').value = '';
  document.getElementById('subExpAmount').value = '';
  document.getElementById('subExpDate').value = defaultExpenseDate();
  document.getElementById('subExpBuyer').value = lastBuyer();
  document.getElementById('subExpStatus').value = 'pending';
  document.getElementById('subExpErrorMsg').style.display = 'none';
  document.getElementById('expFormTitle').innerText = '+ 세부 지출 내역 등록';
  document.getElementById('btnSubmitSubExp').innerText = '내역 저장';
  document.getElementById('btnCancelSubExpEdit').style.display = 'none';
  clearAllSubReceiptImages();
  resetAcctFormBaseline();
};

window.toggleSubExpenseStatus = function(id) {
  state.expenses = state.expenses.map(exp => {
    if (exp.id === id) {
      if (exp.status === 'pending') return { ...exp, status: 'done' };
      if (exp.status === 'done') return { ...exp, status: 'pending' };
    }
    return exp;
  });
  renderSubExpenseList();
  triggerAutoSave();
};

// 목록 배지를 눌러 수정 화면에 들어가지 않고 바로 송금완료 ↔ 미송금을 바꿔 저장한다
window.toggleExpenseStatus = function(expId, ev) {
  if (ev && ev.stopPropagation) ev.stopPropagation();
  if (!isAdmin) { showToast('보기 전용 상태입니다. 수정 권한이 있는 계정만 변경할 수 있습니다.'); return; }
  const item = state.expenses.find(e => e.id === expId);
  if (!item) return;
  if (item.status === 'self') {
    showToast("본인 지출은 송금 상태가 없습니다. '수정'에서 결제자를 바꿔 주세요.");
    return;
  }
  const nextStatus = item.status === 'done' ? 'pending' : 'done';
  state.expenses = state.expenses.map(e => (e.id === expId ? { ...e, status: nextStatus } : e));
  markDirty();
  if (state.activeView === 'manage') renderCategoryListView();
  if (catDetailPopupCatId !== null) { const _cid = catDetailPopupCatId; catDetailPopupCatId = null; openCategoryDetailPopup(_cid); }
  if (state.currentSubCategoryId !== null) renderSubExpenseList();
  if (state.activeView === 'receipts') renderReceiptsView();
  // 로컬 저장 + 서버 저장 + 변경 이력 기록이 한 번에 따라온다
  triggerAutoSave();
  showToast(nextStatus === 'done' ? '송금완료로 표시했습니다.' : '미송금으로 되돌렸습니다.');
};

window.deleteSubExpenseItem = async function(id) {
  const exp = state.expenses.find(e => e.id === id);
  if (!exp) return;
  if (!(await CHDialog.confirm(`지출 내역 '${exp.desc}' (${formatNum(exp.amount)}원)을 삭제할까요?`))) return;
  const snap = snapshotForUndo();
  state.expenses = state.expenses.filter(e => e.id !== id);
  renderSubExpenseList();
  triggerAutoSave();
  showToast('지출 내역을 삭제했습니다.', '되돌리기', () => undoDelete(snap));
};

/* 새 예산 항목 추가 접기/펴기 (기본 접힘) */
function setFoldOpen(barId, toggleId, badgeId, open) {
  const bar = document.getElementById(barId);
  if (!bar) return;
  bar.classList.toggle('folded', !open);
  const t = document.getElementById(toggleId);
  if (t) t.setAttribute('aria-expanded', open ? 'true' : 'false');
  const b = document.getElementById(badgeId);
  if (b) b.classList.toggle('open', !!open);
}
function isFoldOpen(barId) {
  const bar = document.getElementById(barId);
  return !!bar && !bar.classList.contains('folded');
}
window.toggleCategoryForm = function() {
  setFoldOpen('categoryFormCard', 'catFoldToggle', 'catFoldBadge', !isFoldOpen('categoryFormCard'));
};
function setCategoryFormOpen(open) {
  setFoldOpen('categoryFormCard', 'catFoldToggle', 'catFoldBadge', open);
}

window.handleSaveCategory = function() {
  const nameInput = document.getElementById('catName');
  const budgetInput = document.getElementById('catBudget');
  const supportInput = document.getElementById('catSupport');
  const reserveInput = document.getElementById('catReserve');
  const errorMsg = document.getElementById('catErrorMsg');

  const name = nameInput.value.trim();
  const budget = parseInt(budgetInput.value || '0', 10);
  const support = parseInt(supportInput.value || '0', 10);
  const reserve = parseInt(reserveInput.value || '0', 10);

  if (!name || isNaN(budget) || budget < 0 || isNaN(support) || support < 0 || isNaN(reserve) || reserve < 0) {
    errorMsg.style.display = 'block';
    return;
  }
  errorMsg.style.display = 'none';

  if (state.editingCategoryId) {
    state.categories = state.categories.map(cat => {
      if (cat.id === state.editingCategoryId) {
        return { ...cat, name, budget, support, reserve };
      }
      return cat;
    });
    cancelCategoryEdit();
  } else {
    const newCategory = {
      id: Date.now(),
      yearMonth: state.selectedYearMonth,
      name,
      budget,
      support,
      reserve
    };
    state.categories.push(newCategory);
  }

  renderCategoryListView();
  nameInput.value = '';
  budgetInput.value = '';
  supportInput.value = '';
  reserveInput.value = '';
  resetAcctFormBaseline();
  triggerAutoSave();
};

window.startEditCategory = function(id) {
  const cat = state.categories.find(c => c.id === id);
  if (!cat) return;

  state.editingCategoryId = id;
  document.getElementById('catName').value = cat.name;
  document.getElementById('catBudget').value = cat.budget;
  document.getElementById('catSupport').value = cat.support || 0;
  document.getElementById('catReserve').value = cat.reserve || 0;
  document.getElementById('catFormTitle').innerText = '예산 항목 수정';
  document.getElementById('btnSubmitCat').innerText = '수정 완료';
  document.getElementById('btnCancelCatEdit').style.display = 'inline-block';
  resetAcctFormBaseline();
  setCategoryFormOpen(true); /* 1225-214: 수정할 때는 폼을 펼쳐서 보여준다 */
  document.getElementById('categoryFormCard').scrollIntoView({ behavior: 'smooth' });
};

window.cancelCategoryEdit = function() {
  state.editingCategoryId = null;
  document.getElementById('catName').value = '';
  document.getElementById('catBudget').value = '';
  document.getElementById('catSupport').value = '';
  document.getElementById('catReserve').value = '';
  document.getElementById('catFormTitle').innerText = '새 예산 항목 추가';
  document.getElementById('btnSubmitCat').innerText = '+ 항목 등록하기';
  document.getElementById('btnCancelCatEdit').style.display = 'none';
  document.getElementById('catErrorMsg').style.display = 'none';
  setCategoryFormOpen(false); /* 1225-214: 기본 접힘으로 되돌린다 */
  resetAcctFormBaseline();
};

window.deleteCategory = async function(id) {
  const cat = state.categories.find(c => c.id === id);
  if (!cat) return;
  const linked = state.expenses.filter(e => e.categoryId === id).length;
  if (!(await CHDialog.confirm(`예산 항목 '${cat.name}'을 삭제할까요?\n연결된 지출 내역 ${linked}건도 함께 삭제됩니다.`))) return;
  const snap = snapshotForUndo();
  state.categories = state.categories.filter(c => c.id !== id);
  state.expenses = state.expenses.filter(e => e.categoryId !== id);
  state.openCategoryIds = state.openCategoryIds.filter(openId => openId !== id);
  if (state.editingCategoryId === id) cancelCategoryEdit();
  renderCategoryListView();
  triggerAutoSave();
  showToast(`예산 항목 '${cat.name}'과 지출 ${linked}건을 삭제했습니다.`, '되돌리기', () => undoDelete(snap));
};

function getReportData() {
  const currentYM = state.selectedYearMonth;
  const [yearStr, monthStr] = currentYM.split('-');
  const monthNum = parseInt(monthStr, 10);
  const monthCats = state.categories.filter(c => c.yearMonth === currentYM);

  let incomeRows = [];
  monthCats.forEach(cat => {
    incomeRows.push({
      name: cat.name,
      amount: cat.budget
    });
  });

  let expenseRows = [];
  monthCats.forEach(cat => {
    const catExpenses = state.expenses.filter(e => e.categoryId === cat.id);
    const catTotalSpent = catExpenses.reduce((sum, item) => sum + item.amount, 0);

    expenseRows.push({
      name: cat.name,
      amount: catTotalSpent
    });
  });

  return {
    yearStr,
    monthNum,
    deptName: state.selectedDept || '유초등부',
    incomeRows,
    expenseRows
  };
}

function renderReportPreviewTable() {
  const { yearStr, monthNum, deptName, incomeRows, expenseRows } = getReportData();

  document.getElementById('printReportTitle').innerText = `${deptName} ${yearStr}년 ${monthNum}월 결산보고서`;

  const FIXED_ROWS = 10;
  const tbody = document.getElementById('printReportTableBody');
  tbody.innerHTML = '';

  let totalIncome = 0;
  let totalExpense = 0;

  for (let i = 0; i < FIXED_ROWS; i++) {
    const inc = incomeRows[i];
    const exp = expenseRows[i];

    if (inc) totalIncome += inc.amount;
    if (exp) totalExpense += exp.amount;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${inc ? renderShrinkFitText(inc.name, 12) : ''}</td>
      <td class="text-right col-border-right report-num">${inc ? formatNum(inc.amount) : ''}</td>
      <td>${exp ? renderShrinkFitText(exp.name, 12) : ''}</td>
      <td class="text-right report-num">${exp ? formatNum(exp.amount) : ''}</td>
    `;
    tbody.appendChild(tr);
  }

  const remain = totalIncome - totalExpense;
  document.getElementById('printIncomeTotal').innerText = formatNum(totalIncome);
  document.getElementById('printExpenseTotal').innerText = formatNum(totalExpense);
  document.getElementById('printRemainVal').innerText = formatNum(remain);

  const today = new Date();
  const formattedDateStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
  document.getElementById('printReportDate').innerText = formattedDateStr;
}

// 지출결의서 표가 A4 1장(세로)을 넘지 않도록 항목 수에 맞춰 행 높이·여백·글자 크기를 맞춘다.
// 7개 이하일 때는 기존 서식 그대로(46px 행) 두고, 8개 이상이면 한 장에 들어가는 만큼 행 높이를 균등하게 맞춘다.
function fitVoucherTableToPage(rowCount) {
  const box = document.querySelector('#viewVoucherPreview .voucher-print-box');
  const table = document.getElementById('vMainTable') || document.querySelector('#viewVoucherPreview .v-main-table');
  if (!box || !table) return;

  if (rowCount <= 7) {
    box.style.removeProperty('--v-row-h');
    box.style.removeProperty('--v-row-pad');
    box.style.removeProperty('--v-row-font');
    box.classList.remove('v-auto-fit');
    return;
  }

  box.classList.add('v-auto-fit');

  // 인쇄 박스는 A4 한 장 안(297mm - 위아래 여백 16mm = 281mm ≈ 1062px)의 278mm(≈1050px)를 쓴다.
  // 페이지 끝에 딱 붙어 2장으로 넘어가지 않도록 여유분을 두고 1042px을 상한으로 잡는다.
  const MAX_CONTENT_H = 1042;
  const topWrap = box.firstElementChild;
  const footer = box.querySelector('.v-footer-area');
  const footerMargin = footer ? (parseFloat(getComputedStyle(footer).marginTop) || 36) : 36;

  const applyVars = (rowH) => {
    const padY = rowH >= 38 ? 4 : rowH >= 30 ? 2 : 1;
    const fontPx = rowH >= 38 ? 13.5 : rowH >= 30 ? 12.5 : rowH >= 24 ? 11 : rowH >= 20 ? 10 : 9;
    box.style.setProperty('--v-row-h', rowH + 'px');
    box.style.setProperty('--v-row-pad', padY + 'px');
    box.style.setProperty('--v-row-font', fontPx + 'px');
  };
  const contentHeight = () => {
    if (!topWrap || !footer) return 0;
    return topWrap.getBoundingClientRect().height + footerMargin + footer.getBoundingClientRect().height;
  };

  // 기본 행 높이로 먼저 그려 보고(보이지 않는 화면이면 측정 불가 → 고정 높이 기준으로 계산)
  applyVars(46);
  const base46 = contentHeight();
  if (base46 <= 0) {
    applyVars(Math.max(16, Math.floor((MAX_CONTENT_H - 660) / rowCount)));
    return;
  }

  // 행을 제외한 고정 영역 높이를 빼고 남는 높이를 행 수로 균등 배분
  const fixedH = base46 - 46 * rowCount;
  let rowH = Math.max(16, Math.min(56, Math.floor((MAX_CONTENT_H - fixedH) / rowCount)));
  applyVars(rowH);
  // 테두리·선 높이 등 미세한 차이로 넘치면 1px씩 줄여 한 장 안에 확실히 들어오게 한다.
  let guard = 0;
  while (contentHeight() > MAX_CONTENT_H && rowH > 16 && guard++ < 40) {
    rowH--;
    applyVars(rowH);
  }
}

function renderVoucherPreview() {
  const currentYM = state.selectedYearMonth;
  const [yearStr, monthStr] = currentYM.split('-');
  const monthNum = parseInt(monthStr, 10);
  const deptName = state.selectedDept || '유초등부';

  const lastDay = new Date(parseInt(yearStr, 10), monthNum, 0).getDate();
  document.getElementById('vPeriodText').innerText = `${yearStr}년 ${monthNum}월 1일부터 ${yearStr}년 ${monthNum}월 ${lastDay}일 까지`;
  document.getElementById('vDeptText').innerHTML = `교회학교<br>${escapeHtml(deptName)}`;

  const bank = (state.voucher && state.voucher.bank) || document.getElementById('vBankName').value || '';
  const holder = (state.voucher && state.voucher.holder) || document.getElementById('vAccountHolder').value || '';
  const accNum = (state.voucher && state.voucher.account) || document.getElementById('vAccountNum').value || '';
  const claimant = (state.voucher && state.voucher.claimant) || document.getElementById('vClaimantInput').value || '';

  document.getElementById('vBankName').value = bank;
  document.getElementById('vAccountHolder').value = holder;
  document.getElementById('vAccountNum').value = accNum;
  document.getElementById('vClaimantInput').value = claimant;

  const bankEl = document.getElementById('vBankCell');
  const holderEl = document.getElementById('vHolderCell');
  const accNumEl = document.getElementById('vAccNumCell');
  const claimantEl = document.getElementById('vClaimantName');

  if (bankEl) bankEl.innerHTML = renderShrinkFitCenter(bank, 7);
  if (holderEl) holderEl.innerHTML = renderShrinkFitCenter(holder, 5);
  if (accNumEl) accNumEl.innerHTML = renderShrinkFitCenter(accNum, 14);

  const displayClaimant = claimant || holder || '';
  if (claimantEl) claimantEl.innerText = displayClaimant ? displayClaimant.split('').join(' ') : '';

  const monthCats = state.categories.filter(c => c.yearMonth === currentYM);
  const tbody = document.getElementById('vTableBody');
  tbody.innerHTML = '';

  let totalBudget = 0;
  // 기본 7칸은 그대로 두고, 지출 항목이 7개를 넘으면 실제 항목 수만큼 칸을 자동으로 추가한다.
  const V_MIN_ROWS = 7;
  const V_ROW_COUNT = Math.max(V_MIN_ROWS, monthCats.length);

  for (let i = 0; i < V_ROW_COUNT; i++) {
    const cat = monthCats[i];
    const tr = document.createElement('tr');

    if (cat) {
      totalBudget += cat.budget;
      tr.innerHTML = `
        <td style="text-align: center;">${i === 0 ? '교회학교' : ''}</td>
        <td>${renderShrinkFitText(cat.name, 16)}</td>
        <td style="text-align: right; font-weight: 700;">${formatNum(cat.budget)}</td>
        <td></td>
      `;
    } else if (i === monthCats.length && monthCats.length > 0) {
      tr.innerHTML = `
        <td style="text-align: center; font-weight: 700;">이</td>
        <td style="text-align: center; font-weight: 700;">하</td>
        <td style="text-align: center; font-weight: 700;">여</td>
        <td style="text-align: center; font-weight: 700;">백</td>
      `;
    } else {
      tr.className = 'empty-row';
      tr.innerHTML = `
        <td></td>
        <td></td>
        <td></td>
        <td></td>
      `;
    }
    tbody.appendChild(tr);
  }

  // 항목이 7개를 넘어도 지출결의서는 항상 A4 1장에 가득 차게 인쇄되도록 행 높이·여백·글자를 자동 조절
  fitVoucherTableToPage(V_ROW_COUNT);

  document.getElementById('vTotalAmountText').innerText = formatNum(totalBudget);
  document.getElementById('vTotalKoreanText').innerText = `${numberToKorean(totalBudget)} (₩ ${formatNum(totalBudget)})`;

  const today = new Date();
  const formattedDateStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
  document.getElementById('vDateStr').innerText = formattedDateStr;
}

// [3열 연속 배치 + 영수증 미첨부 건도 포함 · 1226-12]
// 1. 항목(.receipt-category-group)은 제목 행으로만 구분하고, 그 안의 영수증은 사진 1장 = 1칸(1슬롯)으로
//    같은 3열 그리드 안에서 다음 사진·다음 지출건과 빈칸 없이 계속 이어 붙는다(행 전체·2열 차지 없음).
// 2. 영수증이 2장 이상인 지출건은 각 슬롯 헤더에 `영수증 i/N` 배지를 달고, 2번째 장부터는 `동일건 i/N` 과
//    `동일건 총액` 으로 같은 지출임을 표시한다. 사진 클릭 시 원본 확대(openPhotoBox)는 그대로다.
// 3. 영수증이 첨부되지 않은 세부지출건도 누락 없이 1칸 '영수증 미첨부' 카드로 나열한다.
function renderReceiptsView() {
  const currentYM = state.selectedYearMonth;
  const ymText = formatYearMonthText(currentYM);
  const deptName = state.selectedDept || '유초등부';

  document.getElementById('receiptSheetTitle').innerText = `${deptName} ${ymText} 결산 영수증 증빙서`;

  const today = new Date();
  const todayFormatted = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
  document.getElementById('receiptSheetPeriod').innerText = `시행일자: ${ymText} | 출력일시: ${todayFormatted}`;

  const container = document.getElementById('receiptGridContainer');
  container.innerHTML = '';

  const monthCats = state.categories.filter(c => c.yearMonth === currentYM);
  const monthCatIds = new Set(monthCats.map(c => c.id));
  const monthExpenses = state.expenses.filter(e => monthCatIds.has(e.categoryId));

  // 영수증 첨부 유무와 상관없이 해당 월의 모든 지출 내역을 증빙 대상에 포함
  if (monthExpenses.length === 0) {
    container.innerHTML = `<div class="empty-state">
      ${ymText}에 등록된 지출 내역이 없습니다.<br>
      [지출 관리]에서 항목을 눌러 [+ 세부 지출 추가/수정하기]로 지출 내역을 등록하시면 이곳에 지출건별 증빙 카드로 정리됩니다.
    </div>`;
    return;
  }

  monthCats.forEach(cat => {
    const catExpenses = monthExpenses.filter(e => e.categoryId === cat.id);
    if (catExpenses.length === 0) return;

    let catTotalReceiptCount = 0;
    let catSubTotal = 0;
    let catNoReceiptCount = 0;
    catExpenses.forEach(e => {
      const imgLen = getExpenseImages(e).length;
      catTotalReceiptCount += imgLen;
      if (imgLen === 0) catNoReceiptCount++;
      catSubTotal += e.amount;
    });

    const groupSection = document.createElement('div');
    groupSection.className = 'receipt-category-group';

    const groupHeader = document.createElement('div');
    groupHeader.className = 'receipt-category-title-bar';
    const noReceiptTag = catNoReceiptCount > 0 ? ` · 미첨부 ${catNoReceiptCount}건` : '';
    groupHeader.innerText = ` 항목: ${cat.name} (${catExpenses.length}개 지출건 / 영수증 첨부 ${catTotalReceiptCount}장${noReceiptTag} / 소계: ₩ ${formatNum(catSubTotal)})`;
    groupSection.appendChild(groupHeader);

    const cardsGrid = document.createElement('div');
    cardsGrid.className = 'receipt-cards-grid';

    catExpenses.forEach((item, expIdx) => {
      const imgs = getExpenseImages(item);
      const total = imgs.length;
      const isMulti = total > 1;
      // 사진이 없어도 1칸(미첨부)으로 세고, 사진이 N장이면 N칸을 같은 3열 그리드에 차례로 이어 붙인다
      const slotCount = total > 0 ? total : 1;

      for (let imgIdx = 0; imgIdx < slotCount; imgIdx++) {
        const hasPhoto = total > 0;
        const imgUrl = hasPhoto ? imgs[imgIdx] : '';
        const slotNo = imgIdx + 1;
        const isContinuation = imgIdx > 0;

        const card = document.createElement('div');
        card.className = 'expense-group-card' + (isContinuation ? ' same-expense' : '');
        card.setAttribute('data-expense-id', String(item.id));
        card.setAttribute('data-slot-index', String(imgIdx));
        card.setAttribute('data-slot-count', String(total));

        let photosHtml = '';
        if (!hasPhoto) {
          // 영수증 미첨부 지출건 처리
          photosHtml = `
            <div class="receipt-no-photo-box">
              <span class="no-photo-icon"></span>
              <span class="no-photo-text">영수증 미첨부</span>
              <span class="no-photo-sub">세부 지출 등록 시 영수증이 첨부되지 않았습니다</span>
            </div>
          `;
        } else {
          const badgeLabel = isMulti ? `영수증 (${slotNo}/${total})` : `영수증 증빙 (1장)`;
          const title_ = '[' + cat.name + '] ' + item.desc + (isMulti ? ' (' + slotNo + '/' + total + ')' : '');
          const loaded = cachedPhoto(imgUrl);
          photosHtml = `
            <div class="receipt-photo-box" data-img="${escapeHtml(imgUrl)}" data-title="${escapeHtml(title_)}" onclick="openPhotoBox(this)" title="클릭하여 원본 확대">
              <img data-photo-ref="${escapeHtml(imgUrl)}" src="${escapeHtml(loaded || PHOTO_PLACEHOLDER_SRC)}" class="${loaded ? '' : 'photo-pending'}" alt="영수증_${expIdx+1}_${slotNo}">
              <span class="receipt-photo-badge">${badgeLabel}</span>
            </div>
          `;
        }

        // 다중 영수증(2장 이상): 각 슬롯 헤더에 몇 번째 장인지 배지로 표시하고,
        // 2번째 장부터는 '동일건 i/N'·'동일건 총액'으로 같은 지출임을 분명히 한다.
        // 사진이 있는 슬롯은 장수를 사진 배지/슬롯 배지로 보여 주고, 미첨부 슬롯만 '첨부: 미첨부'를 붙인다.
        const slotBadge = isMulti
          ? `<span class="expense-slot-badge">영수증 ${slotNo}/${total}</span>`
          : '';
        const sameTag = isContinuation
          ? `<span class="expense-same-tag">동일건 ${slotNo}/${total}</span>`
          : '';
        const attachText = hasPhoto
          ? ''
          : ` | 첨부: <strong style="color: #EF4444;">미첨부</strong>`;
        const amountLabel = isContinuation ? '동일건 총액' : '지출액';

        card.innerHTML = `
          <div class="expense-group-header">
            <div class="expense-header-left">
              <div class="expense-title-row">
                <span class="expense-title-text">[${escapeHtml(cat.name)}] ${escapeHtml(item.desc)}</span>
                ${slotBadge}
              </div>
              <span class="expense-meta-info">${sameTag}일자: <strong>${escapeHtml(item.date)}</strong>${expenseDateTag(item, currentYM)} | 결제자: <strong>${escapeHtml(item.buyer || '-')}</strong>${attachText}</span>
            </div>
            <div class="expense-header-right">
              <span class="expense-amount-badge">${amountLabel}: ₩ ${formatNum(item.amount)}</span>
            </div>
          </div>
          <div class="expense-photos-grid cols-1">
            ${photosHtml}
          </div>
        `;

        cardsGrid.appendChild(card);
      }
    });

    groupSection.appendChild(cardsGrid);
    container.appendChild(groupSection);
  });

  // 증빙서는 사진을 보는 화면이므로, 화면을 먼저 그려 두고 사진은 뒤에서 한 장씩 채운다
  // (인쇄·엑셀을 바로 눌러도 증빙서 화면을 보고 있을 때는 미리 받아 둔 사진을 쓴다)
  hydratePhotoSlots(container, { eager: state.activeView === 'receipts' });
}

// 영수증 사진을 눌렀을 때 (제목에 항목명·내용이 들어가도 깨지지 않도록 data 속성으로 전달)
// 사진이 아직 안 받아졌으면 그 한 장만 받아서 보여 준다.
window.openPhotoBox = function(el) {
  if (!el) return;
  const img = el.getAttribute('data-img') || el.getAttribute('data-photo-ref') || '';
  const title = el.getAttribute('data-title') || '영수증';
  if (img) openPhotoRef(img, title);
};

window.openExpenseGallery = function(expId) {
  const item = state.expenses.find(e => e.id === expId);
  if (!item) return;
  const imgs = getExpenseImages(item);
  if (imgs.length > 0) {
    openPhotoRef(imgs[0], `${item.desc} (1/${imgs.length})`);
  }
};

// 선택한 달의 지출이 쓰는 사진 참조를 모은다 (열셀·인쇄에서 필요한 사진을 받을 때)
function currentMonthPhotoRefs() {
  const ym = state.selectedYearMonth;
  const catIds = new Set(state.categories.filter(c => c.yearMonth === ym).map(c => c.id));
  const refs = [];
  state.expenses.filter(e => catIds.has(e.categoryId)).forEach(e => getExpenseImages(e).forEach(u => refs.push(u)));
  return refs;
}

window.printCurrentView = function(viewTitle) {
  const toastEl = document.getElementById('toast');
  if (toastEl) toastEl.style.display = 'none';

  if (state.activeView === 'preview') {
    renderReportPreviewTable();
  } else if (state.activeView === 'voucher') {
    renderVoucherPreview();
  } else if (state.activeView === 'receipts') {
    // 인쇄물에 🧾 자리가 찍히지 않도록, 이 달의 사진을 먼저 받아 둔 뒤 인쇄한다
    const refs = currentMonthPhotoRefs();
    const pending = refs.filter(u => imageRefKey(u) !== null && !cachedPhoto(u) && !photoMissingKeys.has(imageRefKey(u))).length;
    if (pending > 0) {
      if (toastEl) { toastEl.innerText = `영수증 사진 ${pending}장을 불러오는 중입니다...`; toastEl.style.display = 'block'; }
      return ensureImages(refs, (done, total) => {
        if (toastEl) { toastEl.innerText = `영수증 사진 ${done}/${total}장 불러오는 중...`; toastEl.style.display = 'block'; }
      }).then(() => {
        renderReceiptsView();
        if (toastEl) toastEl.style.display = 'none';
        window.print();
      });
    }
    renderReceiptsView();
  }

  window.print();
};

window.downloadExcelXml = function() {
  renderReportPreviewTable();
  const { yearStr, monthNum, deptName, incomeRows, expenseRows } = getReportData();
  const FIXED_ROWS = 10;

  let totalIncome = 0;
  let totalExpense = 0;
  incomeRows.forEach(r => totalIncome += r.amount);
  expenseRows.forEach(r => totalExpense += r.amount);
  const remain = totalIncome - totalExpense;

  const today = new Date();
  const todayStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
  const dateTag = getFormattedDateOnly(today);

  let tableRowsXml = '';
  for (let i = 0; i < FIXED_ROWS; i++) {
    const inc = incomeRows[i];
    const exp = expenseRows[i];

    tableRowsXml += `
      <Row ss:Height="28">
        <Cell ss:MergeAcross="2" ss:StyleID="sBodyText"><Data ss:Type="String">${inc ? inc.name : ''}</Data></Cell>
        <Cell ss:MergeAcross="1" ss:StyleID="sBodyNumRight"><Data ss:Type="${inc ? 'Number' : 'String'}">${inc ? inc.amount : ''}</Data></Cell>
        <Cell ss:MergeAcross="2" ss:StyleID="sBodyText"><Data ss:Type="String">${exp ? exp.name : ''}</Data></Cell>
        <Cell ss:MergeAcross="1" ss:StyleID="sBodyNum"><Data ss:Type="${exp ? 'Number' : 'String'}">${exp ? exp.amount : ''}</Data></Cell>
      </Row>
    `;
  }

  const excelXml = `<?xml version="1.0" encoding="utf-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
xmlns:x="urn:schemas-microsoft-com:excel">
<Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center" ss:ShrinkToFit="1"/>
   <Font ss:FontName="맑은 고딕" ss:Size="10.5"/>
  </Style>
  <Style ss:ID="sTitle">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" ss:Size="20" ss:Bold="1" ss:Underline="Single"/>
  </Style>
  <Style ss:ID="sApprovalSide">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="10" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sApprovalHead">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="10" ss:Bold="1"/>
   <Interior ss:Color="#FAFAFA" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sApprovalBox">
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
  </Style>
  <Style ss:ID="sMainHeader">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11.5" ss:Bold="1"/>
   <Interior ss:Color="#FAFAFA" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sSubHeader">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="10.5" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sBodyText">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:ShrinkToFit="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Dot" ss:Weight="1" ss:Color="#666666"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="10.5"/>
  </Style>
  <Style ss:ID="sBodyNum">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Dot" ss:Weight="1" ss:Color="#666666"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="10.5"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="sBodyNumRight">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Dot" ss:Weight="1" ss:Color="#666666"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="10.5"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="sTotalTitle">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sTotalNum">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11" ss:Bold="1"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="sRemainTitle">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="10.5" ss:Bold="1"/>
   <Interior ss:Color="#FAFAFA" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sRemainNum">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11" ss:Bold="1"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="sStatement">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" ss:Size="11.5" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sDate">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" ss:Size="13" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sLogoText">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" ss:Size="18" ss:Bold="1" ss:Color="#1E3A8A"/>
  </Style>
</Styles>
<Worksheet ss:Name="결산보고서">
  <Table ss:DefaultColumnWidth="50" ss:DefaultRowHeight="20">
   <Column ss:Index="1" ss:Width="55"/>
   <Column ss:Index="2" ss:Width="55"/>
   <Column ss:Index="3" ss:Width="55"/>
   <Column ss:Index="4" ss:Width="50"/>
   <Column ss:Index="5" ss:Width="50"/>
   <Column ss:Index="6" ss:Width="25"/>
   <Column ss:Index="7" ss:Width="60"/>
   <Column ss:Index="8" ss:Width="60"/>
   <Column ss:Index="9" ss:Width="60"/>
   <Column ss:Index="10" ss:Width="60"/>
   <Row ss:Height="36">
    <Cell ss:MergeAcross="9" ss:StyleID="sTitle"><Data ss:Type="String">${deptName} ${yearStr}년 ${monthNum}월 결산보고서</Data></Cell>
   </Row>
   <Row ss:Height="10"/>
   <Row ss:Height="24">
    <Cell ss:Index="6" ss:MergeDown="1" ss:StyleID="sApprovalSide"><Data ss:Type="String">결&#10;재</Data></Cell>
    <Cell ss:StyleID="sApprovalHead"><Data ss:Type="String">부 장</Data></Cell>
    <Cell ss:StyleID="sApprovalHead"><Data ss:Type="String">봉사회장</Data></Cell>
    <Cell ss:StyleID="sApprovalHead"><Data ss:Type="String">부 목 사</Data></Cell>
    <Cell ss:StyleID="sApprovalHead"><Data ss:Type="String">담임목사</Data></Cell>
   </Row>
   <Row ss:Height="48">
    <Cell ss:Index="7" ss:StyleID="sApprovalBox"/>
    <Cell ss:StyleID="sApprovalBox"/>
    <Cell ss:StyleID="sApprovalBox"/>
    <Cell ss:StyleID="sApprovalBox"/>
   </Row>
   <Row ss:Height="10"/>
   <Row ss:Height="26">
    <Cell ss:MergeAcross="4" ss:StyleID="sMainHeader"><Data ss:Type="String">수 입 (예산)</Data></Cell>
    <Cell ss:MergeAcross="4" ss:StyleID="sMainHeader"><Data ss:Type="String">결 산</Data></Cell>
   </Row>
   <Row ss:Height="24">
    <Cell ss:MergeAcross="2" ss:StyleID="sSubHeader"><Data ss:Type="String">항 목</Data></Cell>
    <Cell ss:MergeAcross="1" ss:StyleID="sSubHeader"><Data ss:Type="String">금 액</Data></Cell>
    <Cell ss:MergeAcross="2" ss:StyleID="sSubHeader"><Data ss:Type="String">항 목</Data></Cell>
    <Cell ss:MergeAcross="1" ss:StyleID="sSubHeader"><Data ss:Type="String">금 액</Data></Cell>
   </Row>
   ${tableRowsXml}
   <Row ss:Height="28">
    <Cell ss:MergeAcross="2" ss:StyleID="sTotalTitle"><Data ss:Type="String">합 계</Data></Cell>
    <Cell ss:MergeAcross="1" ss:StyleID="sTotalNum"><Data ss:Type="Number">${totalIncome}</Data></Cell>
    <Cell ss:MergeAcross="2" ss:StyleID="sTotalTitle"><Data ss:Type="String">합 계</Data></Cell>
    <Cell ss:MergeAcross="1" ss:StyleID="sTotalNum"><Data ss:Type="Number">${totalExpense}</Data></Cell>
   </Row>
   <Row ss:Height="8"/>
   <Row ss:Height="26">
    <Cell ss:Index="8" ss:StyleID="sRemainTitle"><Data ss:Type="String">잔 액</Data></Cell>
    <Cell ss:MergeAcross="1" ss:StyleID="sRemainNum"><Data ss:Type="Number">${remain}</Data></Cell>
   </Row>
   <Row ss:Height="28"/>
   <Row ss:Height="24">
    <Cell ss:MergeAcross="9" ss:StyleID="sStatement"><Data ss:Type="String">상기와 같이 예산 안대로 수입된 금액을 집행하고 잔액을 교회에 반환 합니다.</Data></Cell>
   </Row>
   <Row ss:Height="28">
    <Cell ss:MergeAcross="9" ss:StyleID="sDate"><Data ss:Type="String">${todayStr}</Data></Cell>
   </Row>
   <Row ss:Height="30"/>
   <Row ss:Height="40">
    <Cell ss:MergeAcross="9" ss:StyleID="sLogoText"><Data ss:Type="String">광양교회 ${deptName}</Data></Cell>
   </Row>
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <PageSetup>
    <Layout x:Orientation="Portrait" x:CenterHorizontal="1"/>
    <PageMargins x:Bottom="0.4" x:Left="0.3" x:Right="0.3" x:Top="0.4"/>
   </PageSetup>
   <FitToPage/>
   <Print>
    <ValidPrinterInfo/>
    <PaperSizeIndex>9</PaperSizeIndex>
    <FitWidth>1</FitWidth>
    <FitHeight>1</FitHeight>
   </Print>
  </WorksheetOptions>
</Worksheet>
</Workbook>`;

  const fileName = `광양교회_${deptName}_결산보고서_${yearStr}년_${monthNum}월_${dateTag}.xls`;
  downloadBlob(excelXml, fileName, 'application/vnd.ms-excel;charset=utf-8;');
};

window.downloadVoucherExcelXml = function() {
  renderVoucherPreview();
  const currentYM = state.selectedYearMonth;
  const [yearStr, monthStr] = currentYM.split('-');
  const monthNum = parseInt(monthStr, 10);
  const deptName = state.selectedDept || '유초등부';

  const lastDay = new Date(parseInt(yearStr, 10), monthNum, 0).getDate();
  const periodStr = `${yearStr}년 ${monthNum}월 1일부터 ${yearStr}년 ${monthNum}월 ${lastDay}일 까지`;
  const deptStr = `교회학교 ${deptName}`;

  const bank = document.getElementById('vBankName').value || '';
  const holder = document.getElementById('vAccountHolder').value || '';
  const accNum = document.getElementById('vAccountNum').value || '';
  const claimant = document.getElementById('vClaimantInput').value || holder || '';

  const today = new Date();
  const todayStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
  const dateTag = getFormattedDateOnly(today);

  const monthCats = state.categories.filter(c => c.yearMonth === currentYM);
  let totalBudget = 0;
  // 기본 7칸 유지, 항목이 7개를 넘으면 실제 항목 수만큼 칸을 자동으로 늘린다(엑셀도 1장에 맞춤).
  const V_ROW_COUNT = Math.max(7, monthCats.length);
  const vRowHeight = monthCats.length > 7 ? Math.max(12, Math.floor(196 / monthCats.length)) : 28;
  let rowsXml = '';

  for (let i = 0; i < V_ROW_COUNT; i++) {
    const cat = monthCats[i];
    if (cat) {
      totalBudget += cat.budget;
      rowsXml += `
        <Row ss:Height="${vRowHeight}">
          <Cell ss:StyleID="sVMainCenter"><Data ss:Type="String">${i === 0 ? '교회학교' : ''}</Data></Cell>
          <Cell ss:MergeAcross="3" ss:StyleID="sVMainLeft"><Data ss:Type="String">${cat.name}</Data></Cell>
          <Cell ss:MergeAcross="2" ss:StyleID="sVMainRight"><Data ss:Type="Number">${cat.budget}</Data></Cell>
          <Cell ss:StyleID="sVMainCenter"><Data ss:Type="String"></Data></Cell>
        </Row>
      `;
    } else if (i === monthCats.length && monthCats.length > 0) {
      rowsXml += `
        <Row ss:Height="${vRowHeight}">
          <Cell ss:StyleID="sVMainCenter"><Data ss:Type="String">이</Data></Cell>
          <Cell ss:MergeAcross="3" ss:StyleID="sVMainCenter"><Data ss:Type="String">하</Data></Cell>
          <Cell ss:MergeAcross="2" ss:StyleID="sVMainCenter"><Data ss:Type="String">여</Data></Cell>
          <Cell ss:StyleID="sVMainCenter"><Data ss:Type="String">백</Data></Cell>
        </Row>
      `;
    } else {
      rowsXml += `
        <Row ss:Height="${vRowHeight}">
          <Cell ss:StyleID="sVMainCenter"><Data ss:Type="String"></Data></Cell>
          <Cell ss:MergeAcross="3" ss:StyleID="sVMainLeft"><Data ss:Type="String"></Data></Cell>
          <Cell ss:MergeAcross="2" ss:StyleID="sVMainRight"><Data ss:Type="String"></Data></Cell>
          <Cell ss:StyleID="sVMainCenter"><Data ss:Type="String"></Data></Cell>
        </Row>
      `;
    }
  }

  const voucherXml = `<?xml version="1.0" encoding="utf-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
xmlns:x="urn:schemas-microsoft-com:excel">
<Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center" ss:ShrinkToFit="1"/>
   <Font ss:FontName="맑은 고딕" ss:Size="11"/>
  </Style>
  <Style ss:ID="sVTitle">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="22" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sVApprovalSide">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sVApprovalHead">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11" ss:Bold="1"/>
   <Interior ss:Color="#FAFAFA" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sVApprovalBox">
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
  </Style>
  <Style ss:ID="sVMetaHead">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11" ss:Bold="1"/>
   <Interior ss:Color="#FAFAFA" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sVMetaCell">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:ShrinkToFit="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11"/>
  </Style>
  <Style ss:ID="sVAmountCell">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:ShrinkToFit="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="12" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sVMainHead">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11" ss:Bold="1"/>
   <Interior ss:Color="#FAFAFA" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sVMainCenter">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:ShrinkToFit="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11"/>
  </Style>
  <Style ss:ID="sVMainLeft">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:ShrinkToFit="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11"/>
  </Style>
  <Style ss:ID="sVMainRight">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="11" ss:Bold="1"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="sVTotalTitle">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="12" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sVTotalVal">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
   </Borders>
   <Font ss:FontName="맑은 고딕" ss:Size="13" ss:Bold="1"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="sVStatement">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" ss:Size="12" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sVDate">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" ss:Size="13" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sVClaimantRight">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" ss:Size="13" ss:Bold="1"/>
  </Style>
  <Style ss:ID="sLogoText">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="맑은 고딕" ss:Size="18" ss:Bold="1" ss:Color="#1E3A8A"/>
  </Style>
</Styles>
<Worksheet ss:Name="지출결의서">
  <Table ss:DefaultColumnWidth="60" ss:DefaultRowHeight="24">
   <Column ss:Index="1" ss:Width="75"/>
   <Column ss:Index="2" ss:Width="65"/>
   <Column ss:Index="3" ss:Width="65"/>
   <Column ss:Index="4" ss:Width="65"/>
   <Column ss:Index="5" ss:Width="25"/>
   <Column ss:Index="6" ss:Width="65"/>
   <Column ss:Index="7" ss:Width="65"/>
   <Column ss:Index="8" ss:Width="65"/>
   <Column ss:Index="9" ss:Width="65"/>

   <Row ss:Height="34">
    <Cell ss:MergeAcross="3" ss:MergeDown="1" ss:StyleID="sVTitle"><Data ss:Type="String">지  출  결  의  서</Data></Cell>
    <Cell ss:MergeDown="1" ss:StyleID="sVApprovalSide"><Data ss:Type="String">결&#10;재</Data></Cell>
    <Cell ss:StyleID="sVApprovalHead"><Data ss:Type="String">부 장</Data></Cell>
    <Cell ss:StyleID="sVApprovalHead"><Data ss:Type="String">봉사회장</Data></Cell>
    <Cell ss:StyleID="sVApprovalHead"><Data ss:Type="String">부목사</Data></Cell>
    <Cell ss:StyleID="sVApprovalHead"><Data ss:Type="String">담임목사</Data></Cell>
   </Row>
   <Row ss:Height="54">
    <Cell ss:Index="6" ss:StyleID="sVApprovalBox"/>
    <Cell ss:StyleID="sVApprovalBox"/>
    <Cell ss:StyleID="sVApprovalBox"/>
    <Cell ss:StyleID="sVApprovalBox"/>
   </Row>
   <Row ss:Height="14"/>

   <Row ss:Height="28">
    <Cell ss:StyleID="sVMetaHead"><Data ss:Type="String">시행기간</Data></Cell>
    <Cell ss:MergeAcross="3" ss:StyleID="sVMetaCell"><Data ss:Type="String">${periodStr}</Data></Cell>
    <Cell ss:StyleID="sVMetaHead"><Data ss:Type="String">시행부서</Data></Cell>
    <Cell ss:MergeAcross="2" ss:StyleID="sVMetaCell"><Data ss:Type="String">${deptStr}</Data></Cell>
   </Row>
   <Row ss:Height="28">
    <Cell ss:StyleID="sVMetaHead"><Data ss:Type="String">지불방법</Data></Cell>
    <Cell ss:StyleID="sVMetaCell"><Data ss:Type="String">계좌 이체</Data></Cell>
    <Cell ss:StyleID="sVMetaHead"><Data ss:Type="String">은행명</Data></Cell>
    <Cell ss:StyleID="sVMetaCell"><Data ss:Type="String">${bank}</Data></Cell>
    <Cell ss:StyleID="sVMetaHead"><Data ss:Type="String">예금주</Data></Cell>
    <Cell ss:StyleID="sVMetaCell"><Data ss:Type="String">${holder}</Data></Cell>
    <Cell ss:StyleID="sVMetaHead"><Data ss:Type="String">계좌번호</Data></Cell>
    <Cell ss:MergeAcross="1" ss:StyleID="sVMetaCell"><Data ss:Type="String">${accNum}</Data></Cell>
   </Row>
   <Row ss:Height="30">
    <Cell ss:StyleID="sVMetaHead"><Data ss:Type="String">지출금액</Data></Cell>
    <Cell ss:MergeAcross="7" ss:StyleID="sVAmountCell"><Data ss:Type="String">${numberToKorean(totalBudget)} (₩ ${formatNum(totalBudget)})</Data></Cell>
   </Row>
   <Row ss:Height="12"/>

   <Row ss:Height="28">
    <Cell ss:StyleID="sVMainHead"><Data ss:Type="String">계정과목</Data></Cell>
    <Cell ss:MergeAcross="3" ss:StyleID="sVMainHead"><Data ss:Type="String">적 요</Data></Cell>
    <Cell ss:MergeAcross="2" ss:StyleID="sVMainHead"><Data ss:Type="String">금 액</Data></Cell>
    <Cell ss:StyleID="sVMainHead"><Data ss:Type="String">비 고</Data></Cell>
   </Row>

   ${rowsXml}

   <Row ss:Height="30">
    <Cell ss:StyleID="sVTotalTitle"><Data ss:Type="String">합 계</Data></Cell>
    <Cell ss:MergeAcross="3" ss:StyleID="sVTotalTitle"><Data ss:Type="String"></Data></Cell>
    <Cell ss:MergeAcross="2" ss:StyleID="sVTotalVal"><Data ss:Type="Number">${totalBudget}</Data></Cell>
    <Cell ss:StyleID="sVTotalTitle"><Data ss:Type="String"></Data></Cell>
   </Row>
   <Row ss:Height="32"/>

   <Row ss:Height="26">
    <Cell ss:MergeAcross="8" ss:StyleID="sVStatement"><Data ss:Type="String">위 금액을 청구하오니 지급하여 주시기 바랍니다.</Data></Cell>
   </Row>
   <Row ss:Height="20"/>
   <Row ss:Height="28">
    <Cell ss:MergeAcross="8" ss:StyleID="sVDate"><Data ss:Type="String">${todayStr}</Data></Cell>
   </Row>
   <Row ss:Height="20"/>
   <Row ss:Height="30">
    <Cell ss:MergeAcross="8" ss:StyleID="sVClaimantRight"><Data ss:Type="String">청구인  ${claimant ? claimant.split('').join(' ') : ''}  (인)      </Data></Cell>
   </Row>
   <Row ss:Height="30"/>
   <Row ss:Height="40">
    <Cell ss:MergeAcross="8" ss:StyleID="sLogoText"><Data ss:Type="String">광양교회 ${deptName}</Data></Cell>
   </Row>
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <PageSetup>
    <Layout x:Orientation="Portrait" x:CenterHorizontal="1"/>
    <PageMargins x:Bottom="0.4" x:Left="0.3" x:Right="0.3" x:Top="0.4"/>
   </PageSetup>
   <FitToPage/>
   <Print>
    <ValidPrinterInfo/>
    <PaperSizeIndex>9</PaperSizeIndex>
    <FitWidth>1</FitWidth>
    <FitHeight>1</FitHeight>
   </Print>
  </WorksheetOptions>
</Worksheet>
</Workbook>`;

  const fileName = `광양교회_${deptName}_지출결의서_${yearStr}년_${monthNum}월_${dateTag}.xls`;
  downloadBlob(voucherXml, fileName, 'application/vnd.ms-excel;charset=utf-8;');
};

// [엑셀 MHTML 저장] 영수증 미첨부 지출건도 엑셀 증빙 테이블에 누락 없이 포함
// 사진은 여기서만 '필요한 만큼' 한 장씩 받아 온다 (받지 못한 사진은 안내 문구로 대신한다).
window.downloadReceiptsExcelXml = async function() {
  const currentYM = state.selectedYearMonth;
  const [yearStr, monthStr] = currentYM.split('-');
  const monthNum = parseInt(monthStr, 10);
  const deptName = state.selectedDept || '유초등부';
  const ymText = `${yearStr}년 ${monthNum}월`;

  const monthCats = state.categories.filter(c => c.yearMonth === currentYM);
  const monthCatIds = new Set(monthCats.map(c => c.id));
  const monthExpenses = state.expenses.filter(e => monthCatIds.has(e.categoryId));

  if (monthExpenses.length === 0) {
    await CHDialog.alert(`${ymText}에 등록된 지출 내역이 없습니다.`);
    return;
  }

  // 이 달에 필요한 사진만 미리 받아 둔다 (서버에 있는 사진만, 한 장씩, 진행 표시)
  const needRefs = currentMonthPhotoRefs();
  const pendingPhotoCount = needRefs.filter(u => imageRefKey(u) !== null && !cachedPhoto(u) && !photoMissingKeys.has(imageRefKey(u))).length;
  if (pendingPhotoCount > 0) {
    showToast(`영수증 사진 ${pendingPhotoCount}장을 불러오는 중입니다...`);
    let lastPct = -1;
    const loaded = await ensureImages(needRefs, (done, total, bytes) => {
      const pct = Math.round((done / total) * 100);
      if (pct >= lastPct + 20 || done === total) {
        lastPct = pct;
        showToast(`영수증 사진 ${done}/${total}장 불러오는 중... (${Math.round(bytes / 1024)}KB)`);
      }
    });
    if (loaded.bytes > 30 * 1024 * 1024) {
      if (!(await CHDialog.confirm(`영수증 사진 용량이 약 ${Math.round(loaded.bytes / 1024 / 1024)}MB 입니다.\n파일이 커서 엑셀에서 열기까지 시간이 걸릴 수 있습니다. 계속 만들까요?`))) return;
    }
  }

  const boundary = "----=_NextPart_GwangyangChurch_" + Date.now();
  let imageParts = [];
  let tableRowsHtml = '';
  let totalProofSum = 0;
  let totalProofCount = 0;
  let totalNoReceiptCount = 0;
  let imageCounter = 0;
  let missingPhotoCount = 0;

  monthCats.forEach(cat => {
    const catExpenses = monthExpenses.filter(e => e.categoryId === cat.id);
    if (catExpenses.length === 0) return;

    const catSubTotal = catExpenses.reduce((sum, it) => sum + it.amount, 0);
    let catImgsCount = 0;
    let catNoImgsCount = 0;
    catExpenses.forEach(it => {
      const cnt = getExpenseImages(it).length;
      catImgsCount += cnt;
      if (cnt === 0) catNoImgsCount++;
    });

    totalProofSum += catSubTotal;
    totalProofCount += catImgsCount;
    totalNoReceiptCount += catNoImgsCount;

    const catExtraTag = catNoImgsCount > 0 ? ` · 미첨부 ${catNoImgsCount}건` : '';

    tableRowsHtml += `
      <tr style="background-color: #EFF6FF;">
        <th colspan="12" style="border: 2px solid #0F52BA; text-align: left; padding: 10px; font-size: 13pt; color: #0F52BA;">
          항목: ${cat.name} (${catExpenses.length}개 지출건 / 영수증 첨부 ${catImgsCount}장${catExtraTag} / 소계: ₩ ${formatNum(catSubTotal)})
        </th>
      </tr>
    `;

    const HALF_W = 330;
    const addImgPart = (imgUrl) => {
      // '@img:<key>' 참조는 방금 받아 둔 사진으로 바꿔 넣는다
      const ready = cachedPhoto(imgUrl);
      if (!ready) { missingPhotoCount++; return null; }
      imageCounter++;
      const contentLocation = `receipt_img_${imageCounter}.jpg`;
      let mime = 'image/jpeg';
      let base64Pure = '';
      const match = ready.match(/^data:([^;]+);base64,(.+)$/);
      if (match) { mime = match[1]; base64Pure = match[2]; } else { base64Pure = ready; }
      imageParts.push(
        `--${boundary}\r\n` +
        `Content-Type: ${mime}\r\n` +
        `Content-Transfer-Encoding: base64\r\n` +
        `Content-Location: ${contentLocation}\r\n\r\n` +
        `${base64Pure}\r\n`
      );
      return { loc: contentLocation, n: imageCounter };
    };

    // PDF와 동일: 1~2장 지출건은 2열 카드, 3장 이상은 가로 전체 카드
    const cards = catExpenses.map((item, expIdx) => ({ item, expIdx, imgs: getExpenseImages(item) }));
    const smallCount = cards.filter(c => c.imgs.length <= 2).length;
    let smallIdx = 0;
    cards.forEach(c => {
      if (c.imgs.length >= 3) { c.full = true; }
      else {
        smallIdx++;
        c.full = (smallCount === 1 || (smallCount % 2 === 1 && smallIdx === smallCount));
      }
    });

    const cardHeadHtml = (c, span) => {
      const it = c.item;
      const tag = c.imgs.length === 0 ? '<span style="color:#EF4444;">미첨부</span>' : `${c.imgs.length}장`;
      return `<td colspan="${span}" style="border: 1.5pt solid #000; background-color: #F1F5F9; text-align: left; vertical-align: middle; padding: 4px 6px; height: 34px; font-size: 10pt;">
          <b>${c.expIdx + 1}. ${it.desc}</b> &nbsp; ${it.date} &nbsp; 결제자: ${it.buyer || '-'} &nbsp; <b style="color:#0F52BA;">₩ ${formatNum(it.amount)}</b> &nbsp; (${tag})
        </td>`;
    };

    const cardPhotoHtml = (c, span) => {
      const w = span === 12 ? 2 * HALF_W : HALF_W;
      if (c.imgs.length === 0) {
        return `<td colspan="${span}" style="border: 1.5pt solid #000; text-align: center; vertical-align: middle; height: 150px; color: #64748B; font-weight: bold; background-color: #F8FAFC;">(영수증 미첨부 내역)</td>`;
      }
      const per = c.imgs.length >= 3 ? 3 : c.imgs.length;
      let html = '';
      const rows = [];
      for (let i = 0; i < c.imgs.length; i += per) rows.push(c.imgs.slice(i, i + per));
      return rows.map(group => {
        const cellSpan = span / group.length;
        const cellW = Math.floor(w / group.length) - 10;
        const cellH = c.imgs.length >= 3 ? 170 : 230;
        const cells = group.map(url => {
          const p = addImgPart(url);
          if (!p) {
            return `<td colspan="${cellSpan}" style="border: 1.5pt solid #000; text-align: center; vertical-align: middle; height: ${cellH + 8}px; color: #64748B; background-color: #F8FAFC;">(사진을 불러오지 못했습니다)</td>`;
          }
          return `<td colspan="${cellSpan}" style="border: 1.5pt solid #000; text-align: center; vertical-align: middle; height: ${cellH + 8}px; background-color: #fff;">
            <img src="${p.loc}" width="${cellW}" height="${cellH}" style="width: ${cellW}px; height: ${cellH}px; object-fit: contain;" alt="영수증_${p.n}"></td>`;
        }).join('');
        return `<tr>${cells}</tr>`;
      }).join('');
    };

    const emitCard = (leftCard, rightCard, full) => {
      if (full) {
        tableRowsHtml += `<tr>${cardHeadHtml(leftCard, 12)}</tr>${cardPhotoHtml(leftCard, 12)}`;
        return;
      }
      const lh = cardHeadHtml(leftCard, 6);
      const rh = rightCard ? cardHeadHtml(rightCard, 6) : `<td colspan="6"></td>`;
      tableRowsHtml += `<tr>${lh}${rh}</tr>`;
      const lp = cardPhotoHtml(leftCard, 6);
      const rp = rightCard ? cardPhotoHtml(rightCard, 6) : '';
      // 2장 카드는 좌우 칸 안에서 나뉘므로 행을 합쳐 출력
      const lrows = lp.match(/<tr>[\s\S]*?<\/tr>/g) || [`<tr>${lp}</tr>`];
      const rrows = rp ? (rp.match(/<tr>[\s\S]*?<\/tr>/g) || [`<tr>${rp}</tr>`]) : [];
      const n = Math.max(lrows.length, rrows.length);
      for (let i = 0; i < n; i++) {
        const l = (lrows[i] || '<tr><td colspan="6"></td></tr>').replace(/^<tr>|<\/tr>$/g, '');
        const r = (rrows[i] || (rightCard ? '<tr><td colspan="6"></td></tr>' : '')).replace(/^<tr>|<\/tr>$/g, '');
        tableRowsHtml += `<tr>${l}${r}</tr>`;
      }
    };

    let pendingCard = null;
    cards.forEach(c => {
      if (c.full) {
        if (pendingCard) { emitCard(pendingCard, null, false); pendingCard = null; }
        emitCard(c, null, true);
      } else if (pendingCard) {
        emitCard(pendingCard, c, false);
        pendingCard = null;
      } else {
        pendingCard = c;
      }
    });
    if (pendingCard) emitCard(pendingCard, null, false);

    tableRowsHtml += `<tr><td colspan="12" style="height: 14px;"></td></tr>`;
  });

  const today = new Date();
  const todayStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
  const dateTag = getFormattedDateOnly(today);

  let logoRowHtml = '';
  const logoEl = document.querySelector('.footer-logo');
  const lm = logoEl && (logoEl.src || '').match(/^data:([^;]+);base64,(.+)$/);
  if (lm) {
    const lh = 48;
    const lw = Math.round(lh * ((logoEl.naturalWidth || 4) / (logoEl.naturalHeight || 1)));
    imageParts.push(
      `--${boundary}\r\n` +
      `Content-Type: ${lm[1]}\r\n` +
      `Content-Transfer-Encoding: base64\r\n` +
      `Content-Location: footer_logo.png\r\n\r\n` +
      `${lm[2]}\r\n`
    );
    logoRowHtml = `<tr><td colspan="12" style="text-align: center; vertical-align: middle; height: ${lh + 24}px;"><img src="footer_logo.png" width="${lw}" height="${lh}" alt="logo"></td></tr>`;
  }

  const htmlContent = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
      <!--[if gte mso 9]>
      <xml>
        <x:ExcelWorkbook>
          <x:ExcelWorksheets>
            <x:ExcelWorksheet>
              <x:Name>영수증증빙</x:Name>
              <x:WorksheetOptions>
                <x:FitToPage/>
                <x:Print><x:ValidPrinterInfo/><x:PaperSizeIndex>9</x:PaperSizeIndex><x:FitWidth>1</x:FitWidth><x:FitHeight>0</x:FitHeight></x:Print>
              </x:WorksheetOptions>
            </x:ExcelWorksheet>
          </x:ExcelWorksheets>
        </x:ExcelWorkbook>
      </xml>
      <![endif]-->
      <style>
        body { font-family: '맑은 고딕', sans-serif; }
        table { border-collapse: collapse; }
        @page { size: A4 portrait; margin: 0.3in 0.3in 0.3in 0.3in; mso-page-orientation: portrait; }
      </style>
    </head>
    <body>
      <table style="table-layout: fixed; width: 660px;">
        <colgroup><col width="55"><col width="55"><col width="55"><col width="55"><col width="55"><col width="55"><col width="55"><col width="55"><col width="55"><col width="55"><col width="55"><col width="55"></colgroup>
        <tr>
          <th colspan="12" style="font-size: 20pt; font-weight: bold; text-align: center; padding: 15px 0;">
            ${deptName} ${ymText} 결산 영수증 증빙서
          </th>
        </tr>
        <tr>
          <td colspan="12" style="text-align: center; color: #475569; font-size: 11pt; padding-bottom: 12px;">
            부서: ${deptName} | 대상연월: ${ymText} | 출력일시: ${todayStr} | 영수증 총 ${totalProofCount}장${totalNoReceiptCount > 0 ? ` (미첨부 ${totalNoReceiptCount}건)` : ''}
          </td>
        </tr>
        ${tableRowsHtml}
        <tr style="background-color: #F1F5F9; height: 35px;">
          <th colspan="7" style="border: 2px solid #000; text-align: center; font-size: 12pt;">
            결산 지출 증빙 합계 총액 (${monthExpenses.length}건, 영수증 ${totalProofCount}장)
          </th>
          <th colspan="5" style="border: 2px solid #000; text-align: right; font-size: 13pt; color: #0F52BA; padding-right: 14px;">
            ₩ ${formatNum(totalProofSum)}
          </th>
        </tr>
        ${logoRowHtml}
      </table>
    </body>
    </html>
  `;

  const mhtmlDoc =
    `MIME-Version: 1.0\r\n` +
    `X-Document-Type: Workbook\r\n` +
    `Content-Type: multipart/related; boundary="${boundary}"\r\n\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/html; charset="utf-8"\r\n` +
    `Content-Transfer-Encoding: 8bit\r\n` +
    `Content-Location: main.html\r\n\r\n` +
    `${htmlContent}\r\n\r\n` +
    imageParts.join('') +
    `--${boundary}--\r\n`;

  const fileName = `광양교회_${deptName}_영수증증빙서_${yearStr}년_${monthNum}월_${dateTag}.xls`;
  downloadBlob(mhtmlDoc, fileName, 'application/vnd.ms-excel;charset=utf-8;');
  showToast(missingPhotoCount > 0
    ? ` 영수증 증빙 엑셀이 저장되었습니다. (사진 ${missingPhotoCount}장은 불러오지 못해 빈칸으로 표시)`
    : ` 영수증 증빙 엑셀 파일이 저장되었습니다.`);
};

window.openModal = function(imgSrc, title) {
  document.getElementById('modalReceiptImg').src = imgSrc;
  document.getElementById('modalReceiptTitle').innerText = `${title} - 영수증 확인`;
  const m = document.getElementById('receiptModal');
  m.classList.add('active');
  if (window.MH) window.MH.open(m, function () { window.closeModal(); });  /* 뒤로가기 → 영수증 창만 닫힘 */
};

window.closeModal = function(e) {
  if (e && e.target !== e.currentTarget && e.target.tagName !== 'BUTTON') return;
  const m = document.getElementById('receiptModal');
  m.classList.remove('active');
  if (window.MH) window.MH.close(m);
};

loadFromLocalStorage();

document.getElementById('selectedMonthInput').value = state.selectedYearMonth;
if (document.getElementById('deptSelect')) {
  document.getElementById('deptSelect').value = state.selectedDept || '유초등부';
}
if (document.getElementById('voucherDeptSelect')) {
  document.getElementById('voucherDeptSelect').value = state.selectedDept || '유초등부';
}
if (document.getElementById('receiptDeptSelect')) {
  document.getElementById('receiptDeptSelect').value = state.selectedDept || '유초등부';
}

if (state.voucher) {
  document.getElementById('vBankName').value = state.voucher.bank || '';
  document.getElementById('vAccountHolder').value = state.voucher.holder || '';
  document.getElementById('vAccountNum').value = state.voucher.account || '';
  document.getElementById('vClaimantInput').value = state.voucher.claimant || '';
}

updateBackupCountBadge();
renderCategoryListView();

[
  'createManualBackup', 'deleteSnapshot', 'importBackupFile', 'restoreFromSnapshot',
  'handleSubReceiptMultiSelect', 'removeSingleReceipt', 'clearAllSubReceiptImages',
  'handleSaveSubExpense', 'startEditSubExpense', 'toggleSubExpenseStatus', 'deleteSubExpenseItem',
  'openSubExpenseMoveMode', 'confirmMoveSubExpenses',
  'handleSaveCategory', 'startEditCategory', 'deleteCategory', 'onVoucherAccountInputChange'
].forEach(name => {
  const original = window[name];
  if (typeof original !== 'function') return;
  window[name] = function(...args) {
    if (!isAdmin) {
      showToast('보기 전용 상태입니다. 수정 권한이 있는 계정만 변경할 수 있습니다.');
      return;
    }
    return original.apply(this, args);
  };
});
resetAcctFormBaseline();
applyAdminMode();

// 부서별 하단 로고: 중고등부는 엠블럼은 그대로, 부서명 글자만 교체
(function() {
  const imgs = () => Array.from(document.querySelectorAll('.footer-logo'));
  let base = null, current = null;
  function build(dept, img) {
    const w = img.naturalWidth, h = img.naturalHeight;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const startX = Math.round(w * 0.365);
    x.fillStyle = '#fff'; x.fillRect(startX, 0, w - startX, h);
    x.fillStyle = '#0000d8'; x.textBaseline = 'middle';
    const text = Array.from('광양교회 ' + dept);
    const fs = Math.round(h * 0.4);
    x.font = `bold ${fs}px "Malgun Gothic","맑은 고딕",sans-serif`;
    const glyphs = text.filter(ch => ch !== ' ');
    const sum = glyphs.reduce((s, ch) => s + x.measureText(ch).width, 0);
    const span = w * 0.565 - fs * 0.3;
    const gap = Math.max(0, (span - sum - fs * 0.35) / (glyphs.length));
    let cx = startX;
    for (const ch of text) {
      if (ch === ' ') { cx += fs * 0.35 + gap; continue; }
      x.fillText(ch, cx, h * 0.52);
      cx += x.measureText(ch).width + gap;
    }    return c.toDataURL('image/png');
  }
  function update() {
    const dept = (typeof state !== 'undefined' && state.selectedDept) || '유초등부';
    const list = imgs();
    if (!list.length) return;
    if (!base) base = list[0].src;
    if (current === dept) return;
    const probe = new Image();
    probe.onload = () => {
      const src = dept === '유초등부' ? base : build(dept, probe);
      imgs().forEach(i => { i.src = src; });
      current = dept;
    };
    probe.src = base;
  }
  setInterval(update, 400);
  window.addEventListener('beforeprint', update);
})();
