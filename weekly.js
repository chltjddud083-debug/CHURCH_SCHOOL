/* 주일 교회학교: 주간(월~일) 대시보드 - 공과 주제, 암송(저번/이번/다음), 찬송, 노래 암송, 담당자 */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var PATH = 'church_elem_week';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function monday(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }
  function addDays(key, n) { var d = parse(key); d.setDate(d.getDate() + n); return fmt(d); }
  function range(key) {
    var a = parse(key), b = parse(addDays(key, 6));
    return (a.getMonth() + 1) + '/' + a.getDate() + '(월) ~ ' + (b.getMonth() + 1) + '/' + b.getDate() + '(일)';
  }
  function req(id, method, body) {
    var u = C.FB + '/' + PATH + (id ? '/' + id : '') + '.json' + (method === 'GET' ? '?_=' + Date.now() : '');
    return fetch(u, {
      method: method, cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
  }

  /* 부서별 기능 담당자 기본 역할 (입력 시 이 목록이 미리 채워지고, 추가/삭제/이름변경 가능) */
  var DIVS = {
    kinder: { name: '유치부', song: '체조', songCol: '체조', noMonth: true, roles: ['공과', '찬율', '손유희', '암송', '분반활동', '사진담당'] },
    elem: { name: '초등부', song: '노래로 외우는 암송', songCol: '노래로 외우는 성경 제목', roles: ['공과', '찬율', '찬양', '반주', '손유희', '암송'] }
  };
  var NAME_LIKE = /^[가-힣A-Za-z]{2,5}(\s*[,/·&]\s*[가-힣A-Za-z]{2,5})*$/;
  function normRole(r) {
    r = r.replace(/\s+/g, '');
    if (/^분반/.test(r)) return '분반활동';
    if (/^사진/.test(r)) return '사진담당';
    if (/^(찬송|찬송가)/.test(r)) return '찬율';
    return r;
  }

  /* 붙여넣은 글/파일 내용을 항목별로 자동 분류 (AI 없이 "항목: 내용" 형식 인식) */
  function parseText(text) {
    var out = { topic: '', verse: '', verseText: '', hymn: '', song: '', staff: [] };
    var last = '';
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/^[\s\-•·*▶▷■□●○☞✔]+/, '').trim();
      if (!line) return;
      var m = line.match(/^([^:：]{1,14})[:：]\s*(.*)$/);
      if (!m) { if (last === 'verse') out.verseText += (out.verseText ? ' ' : '') + line; return; }
      var label = m[1].replace(/\s+/g, ''), val = m[2].trim();
      var isWho = /(담당자?|맡은이|이름)$/.test(label);
      var base = label.replace(/(담당자?|맡은이|이름)$/, '');
      if (!val) { last = ''; return; }
      if (isWho) { out.staff.push({ role: normRole(base), name: val }); last = 'staff'; return; }
      if (/^(노래암송|노래|율동암송)/.test(base)) { out.song = val; last = 'song'; }
      else if (/^(암송|말씀암송|성경암송|암송말씀)/.test(base)) {
        var v = val.match(/^(.{2,20}?\d+\s*[:：]\s*[\d\-,~]+)\s*[-–—:)\]]?\s*(.*)$/);
        if (v) { out.verse = v[1].trim(); out.verseText = v[2].trim(); } else { out.verse = val; }
        last = 'verse';
      }
      else if (/^(공과|주제|제목|본문)/.test(base)) {
        out.topic = val;
        last = 'topic';
      }
      else if (/^(찬송|찬송가|찬율)/.test(base)) { out.hymn = val; last = 'hymn'; }
      else { out.staff.push({ role: normRole(base), name: val }); last = 'staff'; }
    });
    return out;
  }

  /* 엑셀(xlsx)·파워포인트(pptx)는 zip 묶음이므로 브라우저 내장 압축해제로 직접 읽음 (외부 라이브러리 불필요) */
  function unzip(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), i, files = {};
    for (i = buf.byteLength - 22; i >= 0 && dv.getUint32(i, true) !== 0x06054b50; i--);
    if (i < 0) throw new Error('올바른 파일이 아닙니다.');
    var n = dv.getUint16(i + 10, true), p = dv.getUint32(i + 16, true), dec = new TextDecoder();
    for (var k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true);
      var nl = dv.getUint16(p + 28, true), el2 = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      files[name] = { method: method, csz: csz, lo: lo };
      p += 46 + nl + el2 + cl;
    }
    return {
      names: Object.keys(files),
      text: function (name) {
        var f = files[name];
        if (!f) return Promise.resolve('');
        var s = f.lo + 30 + dv.getUint16(f.lo + 26, true) + dv.getUint16(f.lo + 28, true);
        var data = u8.subarray(s, s + f.csz);
        if (f.method === 0) return Promise.resolve(dec.decode(data));
        if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('이 브라우저는 파일 읽기를 지원하지 않습니다. 최신 크롬/사파리를 사용하세요.'));
        return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
          .then(function (b) { return dec.decode(b); });
      }
    };
  }
  function unent(s) {
    return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, function (m, c) { return String.fromCharCode(+c); }).replace(/&amp;/g, '&');
  }
  function numSort(a, b) { return (parseInt(a.replace(/\D/g, ''), 10) || 0) - (parseInt(b.replace(/\D/g, ''), 10) || 0); }
  var HDR = /^(공과|주제|제목|본문|암송|말씀|찬송|찬양|찬율|손유희|율동|분반|사진|담당|반주)/;

  function pptxText(z) {
    var slides = z.names.filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); }).sort(numSort);
    return Promise.all(slides.map(function (n) { return z.text(n); })).then(function (xs) {
      return xs.map(function (x) {
        x = x.replace(/<a:tr[\s>][\s\S]*?<\/a:tr>/g, function (r) { return r.replace(/<\/a:p>/g, ' ').replace(/<\/a:tc>/g, '\u0001'); });
        x = x.replace(/<\/a:p>/g, '\n').replace(/<\/a:tr>/g, '\n').replace(/<a:br\s*\/?>/g, '\n');
        var t = [], re = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|(\n)|(\u0001)/g, m;
        while ((m = re.exec(x))) t.push(m[1] !== undefined ? unent(m[1]) : m[2] ? '\n' : '\u0001');
        return t.join('').split('\n').map(function (l) {
          if (l.indexOf('\u0001') < 0) return l.trim();
          var c = l.split('\u0001').map(function (s) { return s.trim(); }).filter(Boolean);
          return c.length > 1 ? c[0] + ': ' + c.slice(1).join(' ') : c.join('');
        }).filter(Boolean).join('\n');
      }).join('\n');
    });
  }

  function xlsxText(z) {
    return z.text('xl/sharedStrings.xml').then(function (ss) {
      var shared = [], re = /<si>([\s\S]*?)<\/si>/g, m;
      while ((m = re.exec(ss))) shared.push(unent((m[1].match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).map(function (t) { return t.replace(/<[^>]+>/g, ''); }).join('')));
      var sheets = z.names.filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); }).sort(numSort);
      return Promise.all(sheets.map(function (n) { return z.text(n); })).then(function (xs) {
        var lines = [];
        xs.forEach(function (x) {
          var rows = [], rr = /<row[^>]*>([\s\S]*?)<\/row>/g, rm;
          while ((rm = rr.exec(x))) {
            var cells = [], cr = /<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, cm;
            while ((cm = cr.exec(rm[1]))) {
              var at = cm[1], body = cm[2] || '', v = '';
              var col = (at.match(/r="([A-Z]+)\d+"/) || [])[1] || '';
              var ci = 0; for (var q = 0; q < col.length; q++) ci = ci * 26 + col.charCodeAt(q) - 64;
              var vm = body.match(/<v>([\s\S]*?)<\/v>/);
              if (/t="s"/.test(at) && vm) v = shared[+vm[1]] || '';
              else if (/t="inlineStr"/.test(at)) v = unent((body.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || '');
              else if (vm) v = unent(vm[1]);
              v = String(v).trim();
              if (v) cells.push({ c: ci, v: v });
            }
            if (cells.length) rows.push(cells);
          }
          for (var r = 0; r < rows.length; r++) {
            var hdr = rows[r].filter(function (c) { return HDR.test(c.v.replace(/\s+/g, '')); });
            var nxt = rows[r + 1];
            if (hdr.length >= 2 && nxt) {
              /* 가로형 표: 윗줄이 항목명, 아랫줄이 내용 */
              rows[r].forEach(function (h) {
                var d = nxt.filter(function (c) { return c.c === h.c; })[0];
                if (d) lines.push(h.v + ': ' + d.v);
              });
              r++;
            } else if (rows[r].length > 1) {
              lines.push(rows[r][0].v + ': ' + rows[r].slice(1).map(function (c) { return c.v; }).join(' '));
            } else lines.push(rows[r][0].v);
          }
        });
        return lines.join('\n');
      });
    });
  }

  function readFile(file) {
    var name = (file.name || '').toLowerCase();
    if (/\.(txt|csv|md)$/.test(name)) return new Promise(function (res, rej) {
      var fr = new FileReader(); fr.onload = function () { res(String(fr.result)); }; fr.onerror = rej; fr.readAsText(file, 'utf-8');
    });
    if (/\.(xlsx|pptx)$/.test(name)) return new Promise(function (res, rej) {
      var fr = new FileReader(); fr.onerror = rej;
      fr.onload = function () {
        try { var z = unzip(fr.result); (/\.xlsx$/.test(name) ? xlsxText(z) : pptxText(z)).then(res, rej); } catch (e) { rej(e); }
      };
      fr.readAsArrayBuffer(file);
    });
    if (/\.docx$/.test(name)) return new Promise(function (res, rej) {
      var fr = new FileReader(); fr.onerror = rej;
      fr.onload = function () {
        try {
          unzip(fr.result).text('word/document.xml').then(function (x) {
            x = x.replace(/<w:tr[\s>][\s\S]*?<\/w:tr>/g, function (r) { return r.replace(/<\/w:p>/g, ' ').replace(/<\/w:tc>/g, '\u0001') + '</w:p>'; });
            x = x.replace(/<\/w:p>/g, '\n').replace(/<w:br\s*\/?>/g, '\n').replace(/<w:tab\s*\/?>/g, ' ');
            var t = [], re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|(\n)|(\u0001)/g, m;
            while ((m = re.exec(x))) t.push(m[1] !== undefined ? unent(m[1]) : m[2] ? '\n' : '\u0001');
            res(t.join('').split('\n').map(function (l) {
              if (l.indexOf('\u0001') < 0) return l.trim();
              var c = l.split('\u0001').map(function (s) { return s.trim(); }).filter(Boolean);
              return c.length > 1 ? c[0] + ': ' + c.slice(1).join(' ') : c.join('');
            }).filter(Boolean).join('\n'));
          }, rej);
        } catch (e) { rej(e); }
      };
      fr.readAsArrayBuffer(file);
    });
    if (/\.(png|jpe?g|webp|bmp|gif)$/.test(name) || /^image\//.test(file.type || '')) {
      return loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js', 'Tesseract').then(function () {
        return window.Tesseract.recognize(file, 'kor+eng');
      }).then(function (r) { return r.data.text; });
    }
    if (/\.pdf$/.test(name)) {
      return loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'pdfjsLib').then(function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        return file.arrayBuffer();
      }).then(function (b) { return window.pdfjsLib.getDocument({ data: b }).promise; }).then(function (pdf) {
        var ps = [];
        for (var i = 1; i <= pdf.numPages; i++) ps.push(pdf.getPage(i).then(function (pg) {
          return pg.getTextContent().then(function (tc) {
            var out = '', y = null;
            tc.items.forEach(function (it) {
              var yy = it.transform[5];
              if (y !== null && Math.abs(yy - y) > 2) out += '\n'; else if (out && !/\s$/.test(out)) out += ' ';
              out += it.str; y = yy;
            });
            return out;
          });
        }));
        return Promise.all(ps).then(function (a) {
          var t = a.join('\n');
          if (!t.trim()) throw new Error('글자가 없는 스캔 PDF입니다. 사진(이미지)으로 올려 주세요.');
          return t;
        });
      });
    }
    return Promise.reject(new Error('지원 형식: xlsx, pptx, docx, pdf, 이미지(png/jpg), txt. (.xls/.ppt/.doc 는 "다른 이름으로 저장"에서 최신 형식으로 변환하세요)'));
  }
  function loadScript(src, g) {
    if (window[g]) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src;
      s.onload = res; s.onerror = function () { rej(new Error('인터넷 연결을 확인하세요. (인식 도구 불러오기 실패)')); };
      document.head.appendChild(s);
    });
  }

  /* 2027년 공과표: 첫 일요일(1/3)=1과, 이후 주 순서대로 */
  var LESSONS = (function () {
    var L = '친구야 안녕|학년을 시작하며\n나는 교회학교가 좋아요|하나님의 말씀, 성경\n보이지 않는 하나님|천지창조\n나를 사랑하시는 하나님|사람의 창조\n성경은 하나님이 보내신 편지|죄를 지은 아담과 하와\n빛을 만드신 하나님|가죽옷을 입혀 주신 하나님\n하늘을 만드신 하나님|가인과 아벨의 제사\n땅에는 나무와 꽃들이 있어요|노아의 방주\n해와 달과 별을 만드신 하나님|무지개와 하나님의 약속\n새를 만드신 하나님|바벨탑\n물고기를 만드신 하나님|하나님을 경외한 욥\n땅에는 동물들이 살아요|아브람을 부르신 하나님\n하나님은 흙으로 사람을 만드셨어요|아브람의 조카 롯\n에덴동산|이삭을 바친 아브라함\n방주에 타세요|오래 참은 이삭\n바벨탑을 쌓았어요|하나님의 축복을 버린 에서\n하나님 말씀을 따른 아브람|하나님과 씨름한 야곱\n이삭을 바친 아브라함|총리가 된 요셉\n쌍둥이 형제 에서와 야곱|형들을 용서한 요셉\n총리가 된 요셉|보호를 받은 아기 모세\n물에서 건진 모세|애굽에 재앙을 내리신 하나님\n열가지 재앙|하나님의 유월절\n홍해를 건넜어요|홍해를 가르신 하나님\n광야에서 지켜주신 하나님|하늘에서 내려 온 만나\n하나님을 의지한 여호수아와 갈렙|하나님께서 주신 율법\n무너진 여리고성|금송아지를 숭배한 이스라엘 백성\n믿음의 승리자 기드온|성막을 지은 이스라엘 백성\n힘을 잃은 삼손|죄를 용서받는 제사\n말씀을 따르지 않은 사울 왕|정탐꾼들의 보고\n용감한 다윗|놋뱀을 바라봄\n다윗과 요나단|새 지도자 여호수아\n지혜의 왕 솔로몬|요단강을 건너감\n선지자 엘리야|무너진 여리고 성벽\n기도하는 다니엘|아간의 범죄\n물고기 뱃속에 갇힌 요나|가나안을 정복한 이스라엘\n말씀대로 예수님께서 태어나셨어요|도피성\n지혜로우신 예수님|섬길 자를 택하라\n시험을 이기신 예수님|이스라엘을 구한 사사\n예수님께서는 어린이를 사랑하세요|기드온과 삼백용사\n물로 포도주를 만드셨어요|사사 삼손\n예수님께서 아픈 사람을 고쳐 주셨어요|룻의 믿음\n많은 사람을 먹이셨어요|사무엘을 부르신 하나님\n거친 바다를 잔잔하게 하셨어요|사울의 불순종\n죽은 나사로를 살리셨어요|골리앗을 죽인 다윗\n다시 찾은 아들|다윗과 요나단의 우정\n삭개오는 예수님을 만났어요|사울의 목숨을 살려준 다윗\n예수님께서 제자의 발을 씻기셨어요|왕이 된 다윗\n고난 받으신 예수님|다윗과 절뚝발이 왕자\n예수님께서 다시 살아나셨어요|지혜를 구한 솔로몬\n다시 오실 예수님|성전을 지은 솔로몬\n천국|나누어진 나라\n하나님 감사해요|학년을 마치며'.split('\n');
    return L.map(function (s) { var p = s.split('|'); return { kinder: p[0], elem: p[1] }; });
  })();
  /* 어느 해든 그 해 첫 일요일이 1과, 이후 매 주일이 2~52과 */
  function lessonFor(sundayKey) {
    var y = +sundayKey.slice(0, 4), f = new Date(y, 0, 1);
    if (y !== 2027) return null;
    f.setDate(1 + (7 - f.getDay()) % 7);
    var i = Math.round((parse(sundayKey) - f) / 604800000);
    return i >= 0 && i < LESSONS.length ? { no: String(i + 1), kinder: LESSONS[i].kinder, elem: LESSONS[i].elem } : null;
  }
  C.lessonFor = lessonFor;
  function sundaysOf(y) {
    var d = new Date(y, 0, 1), out = [];
    d.setDate(1 + (7 - d.getDay()) % 7);
    while (d.getFullYear() === y) { out.push(fmt(d)); d.setDate(d.getDate() + 7); }
    return out;
  }
  function splitVerse(s) {
    var v = String(s || '').trim().match(/^(.{2,20}?\d+\s*[:：]\s*[\d\-,~]+)\s*[-–—:)\]]?\s*(.*)$/);
    return v ? { verse: v[1].trim(), verseText: v[2].trim() } : { verse: String(s || '').trim(), verseText: '' };
  }
  C.readWeekFile = readFile;
  C.parseWeekText = parseText;
  C.weeklyView = function (body, user, div) {
    var D = DIVS[div] || DIVS.elem, PATH = 'church_week_' + (DIVS[div] ? div : 'elem');
    var canEdit = C.featEdit(user, 'sunday');
    var data = {}, curr = {};
    var todayKey = fmt(monday(new Date()));
    var viewKey = todayKey;
    function req(id, method, b) {
      var u = C.FB + '/' + PATH + (id ? '/' + id : '') + '.json' + (method === 'GET' ? '?_=' + Date.now() : '');
      return fetch(u, {
        method: method, cache: 'no-store',
        headers: b ? { 'Content-Type': 'application/json' } : undefined,
        body: b ? JSON.stringify(b) : undefined
      }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
    }
    function sun(key) { var d = parse(addDays(key, 6)); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(일)'; }
    function sunShort(key) { var d = parse(addDays(key, 6)); return (d.getMonth() + 1) + '/' + d.getDate() + '(일)'; }

    body.appendChild(el('div', '', D.name + ' 주일 교회학교', 'ch-h2'));

    /* 주 이동: 좌우 버튼 + 화면 좌우 스와이프 */
    var nav = el('div', '', undefined, 'ch-wknav');
    var prev = el('button', '', '◀ 이전 주', 'ch-btn sm'); prev.type = 'button';
    var next = el('button', '', '다음 주 ▶', 'ch-btn sm'); next.type = 'button';
    var mid = el('div', '', undefined, 'ch-wkmid');
    nav.appendChild(prev); nav.appendChild(mid); nav.appendChild(next);
    body.appendChild(nav);
    prev.onclick = function () { move(-7); };
    next.onclick = function () { move(7); };
    function move(n) { viewKey = addDays(viewKey, n); render(); }

    var bar = el('div', '', undefined, 'ch-toolbar');
    var todayB = el('button', '', '이번 주로', 'ch-btn sm'); todayB.type = 'button';
    todayB.onclick = function () { viewKey = todayKey; render(); };
    bar.appendChild(todayB);
    var jump = el('input', 'max-width:150px;', undefined, 'ch-input'); jump.type = 'date'; jump.title = '날짜를 선택해 해당 주로 이동';
    jump.onchange = function () { if (jump.value) { viewKey = fmt(monday(parse(jump.value))); render(); } };
    bar.appendChild(jump);
    bar.appendChild(el('span', 'flex:1;'));
    var ebSlot = null, ebBtn = null;
    function closeForm() { formBox.textContent = ''; }
    if (canEdit) {
      var eb = el('button', '', '✏️ 수정하기', 'ch-btn primary'); eb.type = 'button';
      ebBtn = eb; eb.onclick = startEdit;
      ebSlot = el('span', 'display:inline-flex;gap:6px;'); ebSlot.appendChild(eb);
      var tb = el('button', '', '📋 공과·담당자표', 'ch-btn'); tb.type = 'button';
      tb.onclick = function () { tableForm(parse(addDays(viewKey, 6)).getFullYear()); };
      bar.appendChild(tb);
      bar.appendChild(ebSlot);






    } else {
      var lb = el('button', '', user ? '🔒 수정 권한 없음' : '✏️ 수정하려면 로그인', 'ch-btn'); lb.type = 'button';
      lb.onclick = function () { if (!user) C.authView('login'); else alert('수정 권한이 없습니다. 관리자에게 유초등부 수정 권한을 요청하세요.'); };
      bar.appendChild(lb);
    }
    body.appendChild(bar);
    var formBox = el('div');
    var view = el('div', '', '불러오는 중...');
    body.appendChild(formBox);
    body.appendChild(view);

    var sx = null, sy = null;
    view.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    view.addEventListener('touchend', function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      sx = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 7 : -7);
    }, { passive: true });

    function normDate(s, year) {
      var m = String(s || '').trim().match(/^(?:(\d{4})[\/.\-]\s*)?(\d{1,2})[\/.\-]\s*(\d{1,2})/);
      if (!m) return '';
      return (m[1] || year) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    }
    /* 공과표 + 기능 담당자표 + 암송을 한 표로: 엑셀에서 복사해 붙여넣거나 칸을 직접 고침 */
    function tableForm(year) {
      closeForm();
      var f = el('div', '', undefined, 'ch-form');
      f.appendChild(el('label', '', '📋 ' + D.name + ' 공과·담당자표 (엑셀에서 복사 → 첫 칸 클릭 → 붙여넣기 · 칸을 드래그해 여러 칸 선택/복사/붙여넣기/Delete · 오른쪽 아래 파란 점을 끌면 아래로 채우기)', 'ch-flabel'));
      f.appendChild(el('div', 'font-size:12px;color:#64748b;margin-bottom:6px;', '연도를 고르면 그 해의 모든 주일 날짜가 채워집니다(2027년은 1과~52과 공과 제목이 기본 입력, 저장된 내용이 있으면 그 내용이 우선). 칸을 직접 고치거나 엑셀에서 같은 순서로 붙여넣고 저장하면 계속 보관됩니다. 열 순서: 날짜, 과, 공과 주제, 기능 담당자(' + D.roles.join(', ') + '), 찬율 제목, ' + D.songCol + ', 암송 말씀' + (D.noMonth ? '' : ', 월암송') + '. ' + D.name + ' 내용만 저장되며 다른 부서에는 영향이 없습니다.'));
      var cols = ['날짜', '과', '공과 주제'].concat(D.roles.map(function (r) { return r + ' 담당'; }), ['찬율 제목', D.songCol, '암송 말씀'], D.noMonth ? [] : ['월암송']);
      var init = sundaysOf(year).map(function (sd) {
        var mk = fmt(monday(parse(sd))), w = data[mk] || {}, c = curr[sd] || {}, ls = lessonFor(sd) || {}, st = w.staff || [];
        var vs = w.verse ? (w.verseText ? w.verse + ' ' + w.verseText : w.verse) : (w.verseText || '');
        return [sd, c.no || ls.no || '', w.topic || c[div] || ls[div] || ''].concat(D.roles.map(function (role) {
          var s = st.filter(function (x) { return x.role === role; })[0]; return s ? s.name : '';
        }), [w.hymn || '', w.song || '', vs].concat(D.noMonth ? [] : [w.monthVerse || '']));
      });
      var g = C.makeGrid(cols, 10, init, { freeze: 3 });
      f.appendChild(g.el);
      var yr = el('input', 'max-width:110px;', undefined, 'ch-input'); yr.type = 'number'; yr.value = year;
      yr.onchange = function () { var y = parseInt(yr.value, 10); if (y > 2000 && y < 2200 && confirm('연도를 바꾸면 입력 중인 표가 ' + y + '년 표로 바뀝니다. 계속할까요?')) tableForm(y); else yr.value = year; };
      var act = el('div', 'margin-top:8px;', undefined, 'ch-actions');
      act.appendChild(g.add);
      act.appendChild(el('span', 'align-self:center;font-size:13px;', '연도'));
      act.appendChild(yr);
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
      var cn = el('button', '', '닫기', 'ch-btn'); cn.type = 'button';
      cn.onclick = closeForm;
      sv.onclick = function () {
        var cp = {}, wp = {}, n = 0, nr = D.roles.length, nowT = Date.now();
        function put(map, path, v, had) { if (v) map[path] = v; else if (had) map[path] = null; }
        g.rows().forEach(function (r) {
          var sd = normDate(r[0], String(year)); if (!sd) return;
          var mk = fmt(monday(parse(sd))), sk = addDays(mk, 6), w = data[mk] || {}, c = curr[sk] || {};
          put(cp, sk + '/no', r[1], c.no);
          put(cp, sk + '/' + div, r[2], c[div]);
          if (w.topic) wp[mk + '/topic'] = null;
          var staff = [];
          D.roles.forEach(function (role, i) { if (r[3 + i]) staff.push({ role: role, name: r[3 + i] }); });
          put(wp, mk + '/staff', staff.length ? staff : null, w.staff && w.staff.length);
          put(wp, mk + '/hymn', r[3 + nr], w.hymn);
          put(wp, mk + '/song', r[4 + nr], w.song);
          var v = splitVerse(r[5 + nr]);
          put(wp, mk + '/verse', v.verse, w.verse);
          put(wp, mk + '/verseText', v.verseText, w.verseText);
          if (!D.noMonth) put(wp, mk + '/monthVerse', r[6 + nr], w.monthVerse);
          if (r.slice(3).some(Boolean) || w.updatedAt) { wp[mk + '/sunday'] = sk; wp[mk + '/updatedAt'] = nowT; wp[mk + '/updatedBy'] = user.name; }
          n++;
        });
        if (!n) { alert('인식된 줄이 없습니다. 날짜 칸에 1/5 또는 2027-01-03 형식으로 입력해 주세요.'); return; }
        if (!confirm(n + '주 분량을 저장할까요?')) return;
        sv.disabled = true;
        function patch(url, body) {
          return Object.keys(body).length ? fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            .then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); }) : Promise.resolve();
        }
        Promise.all([patch(C.FB + '/church_curriculum.json', cp), patch(C.FB + '/' + PATH + '.json', wp)])
          .then(function () { closeForm(); load(); alert(n + '주 저장 완료'); })
          .catch(function (e) { alert('저장 실패: ' + e.message); sv.disabled = false; });
      };
      act.appendChild(sv); act.appendChild(cn);
      f.appendChild(act);
      formBox.appendChild(f);
    }
    function load() {
      fetch(C.FB + '/church_curriculum.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) { curr = d || {}; render(); }).catch(function () {});
      req('', 'GET').then(function (d) { data = d || {}; render(); })
        .catch(function (e) { view.textContent = '불러오기 실패: ' + e.message; });
    }
    function box(title, cls) {
      var b = el('div', '', undefined, 'ch-wk ' + (cls || ''));
      b.appendChild(el('div', '', title, 'ch-wk-t'));
      return b;
    }
    function val(b, text, big) {
      b.appendChild(el('div', 'white-space:pre-wrap;', text || '미정', 'ch-wk-v' + (big ? ' big' : '') + (text ? '' : ' empty')));
    }

    var editing = null, meetEd = null;
    function verseOf(r) { r = r || {}; return r.verse ? (r.verseText ? r.verse + ' ' + r.verseText : r.verse) : (r.verseText || ''); }
    function monthVerseOf(k) {
      var sd = parse(addDays(k, 6));
      var cand = Object.keys(data).filter(function (x) {
        var s = parse(addDays(x, 6)); return s.getFullYear() === sd.getFullYear() && s.getMonth() === sd.getMonth() && data[x] && data[x].monthVerse;
      }).sort();
      return (data[k] && data[k].monthVerse) || (cand.length ? data[cand[cand.length - 1]].monthVerse : '');
    }
    function startEdit() {
      var w = data[viewKey] || {}, sk = addDays(viewKey, 6), cr = curr[sk] || {}, ls = lessonFor(sk) || {};
      var saved = (w.staff || []).filter(function (s) { return s && (s.role || s.name); });
      var staff = D.roles.map(function (r) {
        var m = saved.filter(function (s) { return s.role === r; })[0];
        return { role: r, name: m ? m.name : '' };
      });
      saved.forEach(function (s) { if (D.roles.indexOf(s.role) < 0) staff.push({ role: s.role, name: s.name }); });
      var vs = {};
      [-7, 0, 7].forEach(function (d) { vs[d] = verseOf(data[addDays(viewKey, d)]); });
      editing = { key: viewKey, topic: w.topic || cr[div] || ls[div] || '', hymn: w.hymn || '', song: w.song || '', monthVerse: monthVerseOf(viewKey), staff: staff, verses: vs, origVerses: JSON.parse(JSON.stringify(vs)) };
      setEditBar(true); render();
    }
    function setEditBar(on) {
      if (!ebSlot || !ebBtn) return;
      ebSlot.textContent = '';
      if (!on) { ebSlot.appendChild(ebBtn); return; }
      var ok = el('button', '', '수정완료', 'ch-btn primary'); ok.type = 'button';
      var no = el('button', '', '취소', 'ch-btn'); no.type = 'button';
      no.onclick = function () { editing = null; setEditBar(false); render(); };
      ok.onclick = function () { saveEdit(ok); };
      ebSlot.appendChild(ok); ebSlot.appendChild(no);
    }
    function saveEdit(ok) {
      var e = editing, k = e.key, w = data[k] || {}, sk = addDays(k, 6), nowT = Date.now(), body = {};
      var cr = curr[sk] || {}, ls = lessonFor(sk) || {}, def = cr[div] || ls[div] || '';
      function put(path, v, had) { if (v) body[path] = v; else if (had) body[path] = null; }
      put(k + '/topic', e.topic.trim() === def && !w.topic ? '' : e.topic.trim(), w.topic);
      put(k + '/hymn', e.hymn.trim(), w.hymn);
      put(k + '/song', e.song.trim(), w.song);
      if (!D.noMonth) put(k + '/monthVerse', e.monthVerse.trim() === monthVerseOf(k).trim() && !w.monthVerse ? '' : e.monthVerse.trim(), w.monthVerse);
      var staff = e.staff.filter(function (r) { return r.role.trim() && r.name.trim(); }).map(function (r) { return { role: r.role.trim(), name: r.name.trim() }; });
      put(k + '/staff', staff.length ? staff : null, w.staff && w.staff.length);
      body[k + '/sunday'] = sk; body[k + '/updatedAt'] = nowT; body[k + '/updatedBy'] = user.name;
      [-7, 0, 7].forEach(function (d) {
        var wk = addDays(k, d), t = e.verses[d].trim();
        if (t === e.origVerses[d].trim()) return;
        var o = data[wk] || {};
        body[wk + '/verse'] = null; body[wk + '/verseText'] = t || null;
        body[wk + '/sunday'] = addDays(wk, 6); body[wk + '/updatedAt'] = nowT; body[wk + '/updatedBy'] = user.name;
      });
      ok.disabled = true;
      fetch(C.FB + '/' + PATH + '.json', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); editing = null; setEditBar(false); load(); })
        .catch(function (er) { ok.disabled = false; alert('저장 실패: ' + er.message); });
    }
    function inp(v, set, multi, big) {
      var i = multi ? el('textarea', 'width:100%;', undefined, 'ch-input') : el('input', 'width:100%;', undefined, 'ch-input');
      if (multi) i.rows = multi;
      i.value = v || ''; i.oninput = function () { set(i.value); };
      return i;
    }

    function render() {
      if (editing && editing.key !== viewKey) { editing = null; setEditBar(false); }
      var ed = editing;
      var diff = Math.round((parse(viewKey) - parse(todayKey)) / 604800000);
      mid.textContent = '';
      jump.value = addDays(viewKey, 6);
      mid.appendChild(el('div', '', '📅 ' + sun(viewKey), 'ch-wkdate'));
      mid.appendChild(el('div', '', diff === 0 ? '이번 주' : diff > 0 ? diff + '주 후' : (-diff) + '주 전', 'ch-wksub'));
      view.textContent = '';
      var w = data[viewKey] || {};
      var grid = el('div', '', undefined, 'ch-wk-grid');
      var cr = curr[addDays(viewKey, 6)] || {}, ls = lessonFor(addDays(viewKey, 6)) || {}, ct = cr[div] || ls[div] || '';
      var b1 = box('📖 공과 주제', 'wide');
      if (ed) b1.appendChild(inp(ed.topic, function (v) { ed.topic = v; })); else val(b1, w.topic || ct, true);
      grid.appendChild(b1);
      var b2 = box('🎵 찬율');
      if (ed) b2.appendChild(inp(ed.hymn, function (v) { ed.hymn = v; })); else val(b2, w.hymn, true);
      grid.appendChild(b2);
      var b3 = box('🎶 ' + D.song);
      if (ed) b3.appendChild(inp(ed.song, function (v) { ed.song = v; })); else val(b3, w.song, true);
      grid.appendChild(b3);

      var b4 = box('👥 기능 담당자', 'wide');
      if (ed) {
        ed.staff.forEach(function (s, idx) {
          var r = el('div', 'margin-bottom:6px;', undefined, 'ch-actions');
          var a = inp(s.role, function (v) { s.role = v; }); a.placeholder = '역할'; a.style.flex = '1';
          var n = inp(s.name, function (v) { s.name = v; }); n.placeholder = '담당자 이름'; n.style.flex = '1';
          var x = el('button', '', '✕', 'ch-btn sm danger'); x.type = 'button';
          x.onclick = function () { ed.staff.splice(idx, 1); render(); };
          r.appendChild(a); r.appendChild(n); r.appendChild(x); b4.appendChild(r);
        });
        var ab = el('button', '', '+ 담당자 추가', 'ch-btn sm'); ab.type = 'button';
        ab.onclick = function () { ed.staff.push({ role: '', name: '' }); render(); };
        b4.appendChild(ab);
      } else {
        var saved = (w.staff || []).filter(function (s) { return s && (s.role || s.name); });
        var shown = D.roles.map(function (r) {
          var f = saved.filter(function (s) { return s.role === r; })[0];
          return { role: r, name: f ? f.name : '' };
        });
        saved.forEach(function (s) { if (D.roles.indexOf(s.role) < 0) shown.push(s); });
        var sg = el('div', '', undefined, 'ch-wk-staff');
        shown.forEach(function (s) {
          var c = el('div', '', undefined, 'ch-wk-st');
          c.appendChild(el('span', '', s.role, 'r'));
          c.appendChild(el('span', s.name ? '' : 'color:#94a3b8;font-weight:400;', s.name || '미정', 'n'));
          sg.appendChild(c);
        });
        b4.appendChild(sg);
      }
      grid.appendChild(b4);
      view.appendChild(grid);

      view.appendChild(el('div', 'margin:14px 0 6px;', '📜 암송', 'ch-h2'));
      var vg = el('div', '', undefined, 'ch-wk-verses');
      [['지난 주', -7], ['이번 주', 0], ['다음 주', 7]].forEach(function (p) {
        var k = addDays(viewKey, p[1]);
        var vb = box(p[0] + ' · ' + sunShort(k), p[1] === 0 ? 'now' : '');
        if (ed) vb.appendChild(inp(ed.verses[p[1]], function (v) { ed.verses[p[1]] = v; }, 4));
        else { var vt = verseOf(data[k]); vb.appendChild(el('div', 'white-space:pre-wrap;', vt || '미정', 'ch-wk-v' + (vt ? '' : ' empty'))); }
        vg.appendChild(vb);
      });
      view.appendChild(vg);

      var sd = parse(addDays(viewKey, 6));
      if (!D.noMonth) { var mb = box('🗓 ' + (sd.getMonth() + 1) + '월 월암송', 'wide'); mb.style.marginTop = '14px';
      if (parse(addDays(viewKey, 13)).getMonth() !== sd.getMonth()) { var bd = el('span', 'margin-left:8px;padding:2px 10px;border-radius:999px;background:#f59e0b;color:#fff;font-size:12px;font-weight:700;', '🎤 월암송 발표날'); mb.firstChild.appendChild(bd); }
      if (ed) mb.appendChild(inp(ed.monthVerse, function (v) { ed.monthVerse = v; }, 4)); else val(mb, monthVerseOf(viewKey));
      view.appendChild(mb); }
      view.appendChild(el('div', 'margin:18px 0 6px;', '👩‍🏫 교사모임', 'ch-h2'));
      var mg = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px;');
      if (meetEd && meetEd.key !== viewKey) meetEd = null;
      [['meetSun', 6, '일', '주일 교사모임'], ['meetWed', 9, '수', '수요 교사모임']].forEach(function (m) {
        var md = parse(addDays(viewKey, m[1])), fld = m[0];
        var mbx = box(m[3] + ' · ' + (md.getMonth() + 1) + '/' + md.getDate() + '(' + m[2] + ')');
        var on = meetEd && meetEd.f === fld;
        if (on) {
          var ti = inp(meetEd.t, function (v) { meetEd.t = v; }, 10); ti.style.minHeight = '220px'; ti.placeholder = '교사모임 내용'; mbx.appendChild(ti);
        } else {
          var vv = el('div', 'min-height:220px;white-space:pre-wrap;', w[fld] || '미정', 'ch-wk-v' + (w[fld] ? '' : ' empty')); mbx.appendChild(vv);
        }
        var ar = el('div', 'display:flex;gap:8px;margin-top:10px;', undefined, 'ch-actions');
        if (!canEdit) { mg.appendChild(mbx); return; }
        if (on) {
          var ok = el('button', '', '수정완료', 'ch-btn primary'), no = el('button', '', '취소', 'ch-btn');
          ok.type = no.type = 'button';
          no.onclick = function () { meetEd = null; render(); };
          ok.onclick = function () {
            ok.disabled = true;
            var b = {}, t = meetEd.t.trim(), nowT = Date.now();
            b[viewKey + '/' + fld] = t || null; b[viewKey + '/sunday'] = addDays(viewKey, 6); b[viewKey + '/updatedAt'] = nowT; b[viewKey + '/updatedBy'] = user.name;
            fetch(C.FB + '/' + PATH + '.json', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
              .then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); meetEd = null; load(); })
              .catch(function (er) { ok.disabled = false; alert('저장 실패: ' + er.message); });
          };
          ar.appendChild(ok); ar.appendChild(no);
        } else {
          var eb = el('button', '', '수정하기', 'ch-btn'); eb.type = 'button';
          eb.onclick = function () { meetEd = { key: viewKey, f: fld, t: w[fld] || '' }; render(); };
          ar.appendChild(eb);
        }
        mbx.appendChild(ar); mg.appendChild(mbx);
      });
      view.appendChild(mg);
    }
    load();
    C.watch(view, [PATH, 'church_curriculum'], load, function () { return !!(formBox.firstChild || editing || meetEd); });
  };
})();
