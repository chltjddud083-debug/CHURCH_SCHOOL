/* 주일 교회학교: 주간(월~일) 대시보드 - 공과 주제, 암송(저번/이번/다음), 찬송, 노래 암송, 담당자 */
(function () {
  if (!window.__gateMode) return;
  var C = window.CH, el = C.el;
  var PATH = 'church_elem_week';
  /* 주일 공유 양식 템플릿 — 부서 공통 1개(church_sharefmt)에 저장하고, {토큰}만 해당 부서 데이터로 채운다 */
  var SHARE_FMT_PATH = 'church_sharefmt';
  var SHARE_FMT_DEF = {
    simple: '[광양교회 {부서}] {날짜} 이번 주 교회학교 확인 바랍니다!\n\n👇 아래 링크를 눌러 공과·찬율·담당자를 확인해 주세요\n{링크}',
    full: '{날짜} {하트}{부서} 공과{하트}\n•{공과}\n\n{하트}이번주 기능{하트}\n{기능}\n\n{하트}{곡제목}{하트}\n•{찬율곡}\n\n👇 확인하기\n{링크}'
  };
  var SHARE_FMT_TOKENS = ['날짜', '부서', '하트', '공과', '기능', '찬율곡', '곡제목', '링크'];
  var SHARE_FMT_DESC = {
    '날짜': '주일 날짜 (예: 12월 20일(일))',
    '부서': '부서 이름 (초등부/유치부)',
    '하트': '부서 색 하트 (초등부 💚 / 유치부 💛)',
    '공과': '이번 주 공과 제목',
    '기능': '이번 주 기능 담당자 (한 줄씩)',
    '찬율곡': '찬율·노래 암송·체조 곡',
    '곡제목': '곡 칸 제목 (초등부 찬율곡 / 유치부 체조)',
    '링크': '주일 화면 링크'
  };
  var SHARE_FMT_REQ = {
    simple: ['날짜', '부서', '링크'],
    full: ['날짜', '부서', '하트', '공과', '기능', '찬율곡', '링크']
  };
  function shareTmplRender(tmpl, vals) {
    return String(tmpl == null ? '' : tmpl).replace(/\{([^{}]+)\}/g, function (m, k) {
      return vals && Object.prototype.hasOwnProperty.call(vals, k) ? String(vals[k] == null ? '' : vals[k]) : m;
    });
  }
  function shareTmplMissing(tmpl, mode) {
    var t = String(tmpl == null ? '' : tmpl), req = SHARE_FMT_REQ[mode === 'full' ? 'full' : 'simple'] || [];
    return req.filter(function (k) { return t.indexOf('{' + k + '}') < 0; });
  }
  C.shareFmt = { path: SHARE_FMT_PATH, defaults: SHARE_FMT_DEF, tokens: SHARE_FMT_TOKENS, desc: SHARE_FMT_DESC, required: SHARE_FMT_REQ, render: shareTmplRender, missing: shareTmplMissing };
  /* 상단바의 🔗 공유 버튼이 부르는 함수 (주일 화면이 그려질 때 실제 동작을 연결한다) */
  C.weeklyShare = function () { return C._weeklyShare ? C._weeklyShare() : null; };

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
    kinder: { name: '유치부', song: '체조', songCol: '체조', songUrlCol: '체조 링크', noMonth: true, roles: ['공과', '찬율', '손유희', '암송', '분반활동', '사진담당'] },
    elem: { name: '초등부', song: '노래로 외우는 암송', songCol: '노래로 외우는 성경 제목', songUrlCol: '노래로 외우는 성경 링크', roles: ['공과', '찬율', '찬양', '반주', '손유희', '암송'] }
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

  /* 2027년 공과표: 첫 일요일(1/3)=1과, 이후 주 순서대로 (유치부=kinder, 초등부=elem) */
  var LESSONS = (function () {
    var L = '1과 친구야 안녕|1과 학년을 시작하며\n2과 나는 교회학교가 좋아요|2과 하나님의 말씀 성경\n3과 보이지 않는 하나님|3과 천지창조\n4과 나를 사랑하시는 하나님|4과 사람의 창조\n5과 성경은 하나님이 보내신 편지|5과 죄를 지은 아담과 하와\n6과 빛을 만드신 하나님|6과 가죽옷을 입혀 주셨어요\n7과 하늘을 만드신 하나님|7과 가인과 아벨의 제사\n8과 땅에는 나무와 꽃들이 있어요|8과 노아의 방주\n9과 해와 달과 별을 만드신 하나님|9과 무지개와 하나님의 약속\n10과 새를 만드신 하나님|10과 바벨탑\n11과 물고기를 만드신 하나님|11과 하나님을 경외한 욥\n12과 땅에는 동물들이 살아요|12과 아브라함을 부르신 하나님\n13과 하나님은 흙으로 사람을 만드셨어요|13과 아브라함의 조카 롯\n14과 에덴동산|14과 이삭을 바친 아브라함\n15과 방주에 타세요|15과 오래 참은 이삭\n16과 바벨탑을 쌓았어요|16과 하나님의 축복을 버린 에서\n17과 하나님 말씀을 따른 아브람|17과 하나님과 씨름한 야곱\n18과 이삭을 바친 아브라함|18과 총리가 된 요셉\n19과 쌍둥이 형제 에서와 야곱|19과 형들을 용서한 요셉\n20과 총리가 된 요셉|20과 보호를 받은 아기 모세\n21과 물에서 건진 모세|21과 애굽에 재앙을 내리신 하나님\n22과 열가지 재앙|22과 하나님의 유월절\n23과 홍해를 건넜어요|23과 홍해를 가르신 하나님\n24과 광야에서 지켜주신 하나님|24과 하늘에서 내려 온 만나\n25과 하나님을 의지한 여호수아와 갈렙|25과 하나님께서 주신 율법\n26과 무너진 여리고성|26과 금송아지를 숭배한 이스라엘 백성\n27과 믿음의 승리자 기드온|27과 성막을 지은 이스라엘 백성\n28과 힘을 잃은 삼손|28과 죄를 용서받는 제사\n29과 말씀을 따르지 않은 사울 왕|29과 정탐꾼들의 보고\n30과 용감한 다윗|30과 놋뱀을 바라봄\n31과 다윗과 요나단|31과 새 지도자 여호수아\n32과 지혜의 왕 솔로몬|32과 요단강을 건너감\n33과 선지자 엘리야|33과 무너진 여리고 성벽\n34과 기도하는 다니엘|34과 아간의 범죄\n35과 물고기 뱃속에 갇힌 요나|35과 가나안을 정복한 이스라엘\n36과 말씀대로 예수님께서 태어나셨어요|36과 도피성\n37과 지혜로우신 예수님|37과 섬길 자를 택하라\n38과 시험을 이기신 예수님|38과 이스라엘을 구한 사사\n39과 예수님께서는 어린이를 사랑하세요|39과 기드온과 삼백용사\n40과 물로 포도주를 만드셨어요|40과 사사 삼손\n41과 예수님께서 아픈 사람을 고쳐 주셨어요|41과 룻의 믿음\n42과 많은 사람을 먹이셨어요|42과 사무엘을 부르신 하나님\n43과 거친 바다를 잔잔하게 하셨어요|43과 사울의 불순종\n44과 죽은 나사로를 살리셨어요|44과 골리앗을 죽인 다윗\n45과 다시 찾은 아들|45과 다윗과 요나단의 우정\n46과 삭개오는 예수님을 만났어요|46과 사울의 목숨을 살려준 다윗\n47과 예수님께서 제자의 발을 씻기셨어요|47과 왕이 된 다윗\n48과 고난 받으신 예수님|48과 다윗과 절뚝발이 왕자\n49과 예수님께서 다시 살아나셨어요|49과 지혜를 구한 솔로몬\n50과 다시 오실 예수님|50과 성전을 지은 솔로몬\n51과 천국|51과 나누어진 나라\n52과 하나님 감사해요|52과 학년을 마치며'.split('\n');
    return L.map(function (s) { var p = s.split('|'); return { kinder: p[0], elem: p[1] }; });
  })();
  /* 2026·2028년 초등부(6학년 과정) 공과표: 그 해 첫 일요일(1/4·1/2)=1과, 이후 주 순서대로. 유치부는 해당 없음(빈칸) */
  var LESSONS_6TH = '1과 학년을 시작하며|2과 엘리야를 돌보신 하나님|3과 갈멜산의 대결|4과 엘리야를 따른 엘리사|5과 엘리사를 대접한 수넴여인|6과 깨끗해진 나아만|7과 게하시의 탐심|8과 눈에 보이지 않는 하나님의 군대|9과 기쁜 소식을 전한 문둥병자|10과 물고기 뱃속의 요나|11과 이스라엘의 멸망|12과 히스기야왕의 기도|13과 예수님을 예언한 이사야|14과 성경책을 발견한 요시아|15과 눈물의 선지자 예레미야|16과 포로로 잡혀간 유다|17과 뜻을 정한 다니엘|18과 다니엘의 세친구|19과 벽에 쓰인 글씨|20과 사자굴에서 살아나온 다니엘|21과 기쁘게 돌아온 하나님의 백성|22과 율법을 가르친 에스라|23과 성전을 재건한 느헤미아|24과 자기 백성을 구한 에스더|25과 베들레헴에서 태어나신 예수님|26과 성전의 예수님|27과 침례 요한의 외침|28과 침례를 받으신 예수님|29과 광야에서의 세가지 시험|30과 기도하신 예수님|31과 제자를 부르신 예수님|32과 전도하신 예수님|33과 나사로를 살리신 예수님|34과 오천명을 먹이신 예수님|35과 과부의 두렙돈(헌금)|36과 발을 씻기신 예수님|37과 부자와 나사로(천국과 지옥)|38과 선한 사마리아인|39과 겟세마네의 기도|40과 구원을 이루신 예수님|41과 살아나신 예수님|42과 다시 오실 예수님|43과 포도나무의 비유|44과 예수님을 증거한 베드로|45과 빌립의 전도|46과 변화된 바울|47과 고넬료 가족에게 전해진 복음|48과 이방인에게 복음을 전한 바울|49과 하나님의 사람 디모데|50과 성령의 열매|51과 새 하늘과 새 땅|52과 학년을 마치며'.split('|');
  /* 찬율(곡명1) 제목 (찬율계획표 K열): 2027년=5학년 과정(R5~R56), 2026·2028년=6학년 과정(R60~R111) */
  var HYMNS_5TH = '5장 싱글 벙글|11장 말씀은 편지|119장 맨 처음에 하나님은|50장 옛날 옛적 하나님|96장 선악과|141장 예수님의 보혈로|12장 어리석은 자|20장 뚝딱 뚝딱|101장 하나님의 약속은|92장 바벨탑|94장 욥 이야기|42장 주님만 따라갈래|63장 어떤 길로 갈까|166장 나 주의 믿음 갖고|147장 나의 입술의 모든 말과|12장 어리석은 자|134장 하나님 우리와|88장 우리에게 향하신|113장 용서하는 아이|89장 날 도우시네|24장 열 재앙 이야기|144장 오 우리 영혼이|25장 열려라 바다야|89장 날 도우시네|57장 아름다운 마음들이 모여서|38장 악마사탄|192장 호산나|61장 그 나라 갈 때에|180장 주님과 담대히 나아가|138장 눈 깜짝할 사이에|186장 손을 높이 들고|166장 나 주의 믿음 갖고|27장 무너진 여리고 성|38장 악마사탄|55장 내 하나님은|87장 오직 한길|42장 주님만 생각할래|89장 날 도우시네|192장 호산나|17장 노아 할아버지(2절만)|42장 주님만 생각할래|70장 정말 즐거워|41장 마귀는 도망갔네|16장 꼬마 다윗|56장 문을 열어요|34장 내 마음 내 믿음|40장 왕왕왕|111장 예수님처럼|80장 나의 한가지 소원|57장 아름다운 마음들이|81장 늘 조심해|9장 내 마음에 사랑이'.split('|');
  var HYMNS_6TH = '57장 아름다운 마음들이 모여서|90장 내가 산을 향하여|180장 주님과 담대히|130장 아름다운 사랑을 나눠요|155장 사랑은 참으로 버리는 것|141장 예수님의 보혈|38장 악마사탄|166장 나 주의 믿음 갖고|179장 복음 들고 산을 넘는 자|174장 가라 가라 세상을 향해|12장 어리석은 자|149장 들어주소서|85장 알고 싶어요|79장 성경 말씀 너무 사랑해|88장 우리에게 향하신|63장 어떤 길로 갈까|42장 주님만 생각할래|166장 나 주의 믿음 갖고|44장 와와 찬양|26장 다니엘|55장 내 하나님은|75장 들어봐요 예수님의 음성|184장 난 여호와로 즐거워하리|34장 내 마음 내 믿음|86장 예수님 날 사랑하사|80장 나의 한 가지 소원|179장 복음 들고 산을 넘는 자|107장 나는 하나님의 것|41장 마귀는 도망갔네|149,150장 들어주소서,기도|14장 예수님께서 부르셨어요|174장 가라 가라 세상을 향해|19장 살아난 나사로|18장 다섯개 밖에 없어요|111장 예수님처럼|57장 아름다운 마음들이|63장 어떤 길로 갈까|44장 와와송|145장 기도할 수 있는데|141장 예수님의 보혈|104장 예수님 맞을 준비됐나|127장 이 세상의 예수님|130장 아름다운 사랑을 나눠요|85장 알고 싶어요|103장 스톱 들어보세요|107장 나는 하나님의 것|105장 사랑의 띠|106장 하나님 말씀으로|111장 예수님처럼|34장 내 마음 내 믿음|61장 그 나라 갈 때에|136장 나는야 친구되신'.split('|');
  /* 찬율 52곡 유튜브 링크 (찬양하세_유튜브링크_1~207장.xlsx, 찬율계획표 '장' 번호 기준): 2027년=5학년 K열 R5~R56, 2026·2028년=6학년 K열 R60~R111 */
  var HYMN_URLS_5TH = 'https://youtu.be/b6bbFSPLQKM|https://youtu.be/nMh4XcGo5i8|https://youtu.be/OsjH-EnBQQs|https://youtu.be/-1JXJj-XZwY|https://youtu.be/fgyC6QO7FzY|https://youtu.be/wswZjmj52Y0|https://youtu.be/bMpsK4513TI|https://youtu.be/Gm5Hrtgi9E4|https://youtu.be/gsFVlI_5k3o|https://youtu.be/pmVrojCnh8E|https://youtu.be/AsuEyHM5dLA|https://youtu.be/2T_ZWQ0Zjdk|https://youtu.be/f4K1BQEGpVw|https://youtu.be/YNLqqG-bfYE|https://youtu.be/6Ydw_1VBL_k|https://youtu.be/bMpsK4513TI|https://youtu.be/uPhwJB5znqE|https://youtu.be/Ea_2l_EsI9k|https://youtu.be/KgeNYQO-o-M|https://youtu.be/oT6GLabtVlo|https://youtu.be/wueksbg0yWc|https://youtu.be/JCPoNe5z85w|https://youtu.be/034sM1wsHIk|https://youtu.be/oT6GLabtVlo|https://youtu.be/fQupmq6uO10|https://youtu.be/3tdXV1G0Yw0|https://youtu.be/5FNXGYnmUJ0|https://youtu.be/F2Zc16Xb3nM|https://youtu.be/FxUaMQ3zSCA|https://youtu.be/pDEiwUsO1uQ|https://youtu.be/sfscbtNGQrg|https://youtu.be/YNLqqG-bfYE|https://youtu.be/UnL-DxMuXsQ|https://youtu.be/3tdXV1G0Yw0|https://youtu.be/L6ZP-TDeXBk|https://youtu.be/ITWidEsCCrw|https://youtu.be/2T_ZWQ0Zjdk|https://youtu.be/oT6GLabtVlo|https://youtu.be/5FNXGYnmUJ0|https://youtu.be/DhAKKHEMZHk|https://youtu.be/2T_ZWQ0Zjdk|https://youtu.be/8JcacKdmcbM|https://youtu.be/jpsPs-4_WFA|https://youtu.be/ejwRxCOJffc|https://youtu.be/OYgmT9lVZUQ|https://youtu.be/PbWhsMnoJDg|https://youtu.be/5cQi6ek8Xo0|https://youtu.be/O3PRAP0KX6E|https://youtu.be/Ornss2zsF0k|https://youtu.be/fQupmq6uO10|https://youtu.be/MtINCbxUp-U|https://youtu.be/9ypLflX-PIU'.split('|');
  var HYMN_URLS_6TH = 'https://youtu.be/fQupmq6uO10|https://youtu.be/R_8gQY1I3-E|https://youtu.be/FxUaMQ3zSCA|https://youtu.be/zd7vNcDksl0|https://youtu.be/S3g2WupR2Tg|https://youtu.be/wswZjmj52Y0|https://youtu.be/3tdXV1G0Yw0|https://youtu.be/YNLqqG-bfYE|https://youtu.be/q0Dw0gsUjRg|https://youtu.be/0MEzyN9kIRA|https://youtu.be/bMpsK4513TI|https://youtu.be/m1EbDIc4tKY|https://youtu.be/iBllj0SMlck|https://youtu.be/0Vj-nK7JRXM|https://youtu.be/Ea_2l_EsI9k|https://youtu.be/f4K1BQEGpVw|https://youtu.be/2T_ZWQ0Zjdk|https://youtu.be/YNLqqG-bfYE|https://youtu.be/BfswmI450pk|https://youtu.be/y53J2Dq9te8|https://youtu.be/L6ZP-TDeXBk|https://youtu.be/4sIJSFCCgAY|https://youtu.be/sWJEuzf3V1c|https://youtu.be/PbWhsMnoJDg|https://youtu.be/zmqPw0L4DOI|https://youtu.be/Ornss2zsF0k|https://youtu.be/q0Dw0gsUjRg|https://youtu.be/6AvP_aNlkxY|https://youtu.be/jpsPs-4_WFA|https://youtu.be/m1EbDIc4tKY|https://youtu.be/3hSb-_Wv52A|https://youtu.be/0MEzyN9kIRA|https://youtu.be/VD4xV7HnUbA|https://youtu.be/rlR8Rj_kjhA|https://youtu.be/O3PRAP0KX6E|https://youtu.be/fQupmq6uO10|https://youtu.be/f4K1BQEGpVw|https://youtu.be/BfswmI450pk|https://youtu.be/GUfJ3jERbhI|https://youtu.be/wswZjmj52Y0|https://youtu.be/U4eQD4k4GhI|https://youtu.be/LFE7nobPqaM|https://youtu.be/zd7vNcDksl0|https://youtu.be/iBllj0SMlck|https://youtu.be/HfNYmLm5pLI|https://youtu.be/6AvP_aNlkxY|https://youtu.be/aSBIDqgfomU|https://youtu.be/5lN31H8hqlg|https://youtu.be/O3PRAP0KX6E|https://youtu.be/PbWhsMnoJDg|https://youtu.be/F2Zc16Xb3nM|https://youtu.be/Lx7M8lAFmso'.split('|');
  /* 교사공과 영상: 유튜브 재생목록 '초등부 교사 공과말씀' 1년차·2년차에서 뽑은 [영상 제목@@링크]
     1년차 PLR08kG_Q4Ji7Uv_nFYKILYaDxP6m260GQ → 2027년(하나님의 말씀 성경 ~ 나누어진 나라)
     2년차 PLR08kG_Q4Ji6AlSSO52GNZp0H_TBJpGm6 → 2028년(엘리야를 돌보신 하나님 ~ 새 하늘과 새 땅)
     공과 이름과 영상 제목이 같을 때만 붙인다 (띄어쓰기·문장부호·앞의 과 번호·괄호 설명은 무시). 2027년부터 초등부에만 씀
     철자만 달라 이름 대조로 빠지는 과는 아래 TEACH_VID_BY_NO(과 번호)로 붙인다 */
  var TEACH_VID_1ST = '학년을 시작하며@@https://www.youtube.com/watch?v=uAZRDWjiEyg|하나님의 말씀 성경@@https://www.youtube.com/watch?v=Xw2hjeWOzlU|천지창조@@https://www.youtube.com/watch?v=0YuKI2SrPG4|사람의 창조@@https://www.youtube.com/watch?v=_hHL21w6wWc|죄를 지은 아담과 하와@@https://www.youtube.com/watch?v=6x0KwE6skjM|가죽 옷을 입혀 주신 하나님@@https://www.youtube.com/watch?v=CAmbJs1cruI|가인과 아벨의 제사@@https://www.youtube.com/watch?v=zdnVKy6wiyY|노아의 방주@@https://www.youtube.com/watch?v=tqFhxQx8MA4|무지개와 하나님약속@@https://www.youtube.com/watch?v=f8863Hws_3U|바벨탑@@https://www.youtube.com/watch?v=tb8TvPlemHs|하나님을 경외한 욥@@https://www.youtube.com/watch?v=h0-frZCWjGs|아브라함을 부르신 하나님@@https://www.youtube.com/watch?v=Nl0yVv8K2-0|아브람의 조카 롯@@https://www.youtube.com/watch?v=vJdGbpD8O3Q|이삭을 바친 아브라함@@https://www.youtube.com/watch?v=1U3gp88-azA|오래 참은 이삭@@https://www.youtube.com/watch?v=NoNJ-YGOhP4|하나님의 축복을 버린 에서@@https://www.youtube.com/watch?v=42Y2htdrpm8|하나님과 씨름한 야곱@@https://www.youtube.com/watch?v=yVVX1Z4asRk|총리가 된 요셉@@https://www.youtube.com/watch?v=KQ4NR2xE1i8|형들을 용서한 요셉@@https://www.youtube.com/watch?v=Jnk2KnK19QU|보호받은 아기 모세@@https://www.youtube.com/watch?v=tIsoECMOQOs|애굽에 재앙을 내리신 하나님@@https://www.youtube.com/watch?v=xZA5redCT10|하나님의 유월절@@https://www.youtube.com/watch?v=zwmBXsmfmXc|홍해를 가르신 하나님@@https://www.youtube.com/watch?v=XafxfW4i7XA|하늘에서 내려 온 만나@@https://www.youtube.com/watch?v=o9NJgykrsKc|하나님께서 주신 율법@@https://www.youtube.com/watch?v=KZJLqI6jMZw|금송아지를 숭배한 이스라엘 백성@@https://www.youtube.com/watch?v=bSHOwKAkHyA|성막을 지은 이스라엘백성@@https://www.youtube.com/watch?v=henEdryCeuc|죄를 용서 받는 제사@@https://www.youtube.com/watch?v=gbZH-o4VgZw|정탐꾼들의 보고@@https://www.youtube.com/watch?v=TZnWzdBWcW4|놋뱀을 바라 봄@@https://www.youtube.com/watch?v=nk1dijg4jns|새 지도자 여호수아@@https://www.youtube.com/watch?v=WUUFcxqnomA|요단강을 건너감@@https://www.youtube.com/watch?v=grwyva1YIdo|무너진 여리고 성벽@@https://www.youtube.com/watch?v=9b1FHZHDaFY|아간의 범죄@@https://www.youtube.com/watch?v=PnhHvgqMHfM|가나안을 정복한 이스라엘@@https://www.youtube.com/watch?v=fJV-Ewpub7U|도피성@@https://www.youtube.com/watch?v=ge_8oF39g_M|섬길자를 택하라@@https://www.youtube.com/watch?v=J4cyZ7SGuIE|이스라엘을 구한 사사@@https://www.youtube.com/watch?v=qHG6kZ5Mkfw|기드온과 삼백용사@@https://www.youtube.com/watch?v=OSvIm-jeX7M|사사 삼손@@https://www.youtube.com/watch?v=gHkh3Ius1pY|룻의 믿음@@https://www.youtube.com/watch?v=qqrNxEW2rxE|사무엘을 부르신 하나님@@https://www.youtube.com/watch?v=CMbjEa5L4aE|사울의 불순종@@https://www.youtube.com/watch?v=xaDpYCSfDSo|골리앗을 죽인 다윗@@https://www.youtube.com/watch?v=VZ2H4zZ82Ps|다윗과 요나단의 우정@@https://www.youtube.com/watch?v=RTJ5EE-31UQ|사울의 목숨을 살려준 다윗@@https://www.youtube.com/watch?v=ZCHOAd24n_o|왕이 된 다윗@@https://www.youtube.com/watch?v=b0BrvuU4nC0|다윗과 절뚝발이 왕자@@https://www.youtube.com/watch?v=m413g-H4q-c|지혜를 구한 솔로몬@@https://www.youtube.com/watch?v=OV8x5Ym-oIc|성전을 지은 솔로몬@@https://www.youtube.com/watch?v=lLg1dnDq_Zs|나누어진 나라@@https://www.youtube.com/watch?v=Ri52kmAc2oY'.split('|');
  var TEACH_VID_2ND = '엘리야를 돌보신 하나님@@https://www.youtube.com/watch?v=2z56LnrPzQg|갈멜산의 대결@@https://www.youtube.com/watch?v=BChv1I3wmhg|엘리야를 따른 엘리사@@https://www.youtube.com/watch?v=BDF7QuFikOI|엘리사를 대접한 수넴여인@@https://www.youtube.com/watch?v=Qv-C2IXyylc|깨끗해진 나아만@@https://www.youtube.com/watch?v=IVKXrVlxABM|게하시의 탐심@@https://www.youtube.com/watch?v=YNkSqniXTIQ|눈에 보이지 않는 하나님의 군대@@https://www.youtube.com/watch?v=sXk49y2T9Xw|기쁜 소식을 전한 문둥병자@@https://www.youtube.com/watch?v=9rt2svPvLVU|물고기 뱃속의 요나@@https://www.youtube.com/watch?v=KyNBblwtY2U|이스라엘의 멸망@@https://www.youtube.com/watch?v=9VYCIEAiyv0|히스기야왕의 기도@@https://www.youtube.com/watch?v=5uayVz_jiKs|예수님을 예언한 이사야@@https://www.youtube.com/watch?v=N2ZKf5m5-94|성경책을 발견한 요시야@@https://www.youtube.com/watch?v=P2G9y2E3xpo|눈물의 선지자 예레미야@@https://www.youtube.com/watch?v=5sICR9yDZOA|포로로 잡혀간 유다@@https://www.youtube.com/watch?v=nopCz7u9RNM|뜻을 정한 다니엘@@https://www.youtube.com/watch?v=zqOl1UIjkLY|다니엘의 세 친구@@https://www.youtube.com/watch?v=Q074-WbDHlE|벽에 쓰인 글씨@@https://www.youtube.com/watch?v=vZRLcxOcha0|사자굴에서 살아나온 다니엘@@https://www.youtube.com/watch?v=IBsCDvxNsq0|기쁘게 돌아온 하나님의 백성@@https://www.youtube.com/watch?v=wZXusg6gC7U|율법을 가르친 에스라@@https://www.youtube.com/watch?v=ZUERSnOUDLM|성벽을 재건한 느헤미야@@https://www.youtube.com/watch?v=CifB703chxI|자기 백성을 구한 에스더@@https://www.youtube.com/watch?v=CRDinkvbDqg|베들레헴에서 태어난 예수님@@https://www.youtube.com/watch?v=1tXsS6UOQzQ|성전의 예수님@@https://www.youtube.com/watch?v=EhinnxCUM2c|세례 요한의 외침@@https://www.youtube.com/watch?v=WPLZG-P1LAY|침례를 받으신 예수님@@https://www.youtube.com/watch?v=HzxCnyaHUtw|광야에서의 세가지 시험@@https://www.youtube.com/watch?v=a_uss54gAkI|기도하신 예수님@@https://www.youtube.com/watch?v=VKjQXNcLdWk|제자를 부르신 예수님@@https://www.youtube.com/watch?v=gCQrpTAadZ4|전도하신 예수님@@https://www.youtube.com/watch?v=hywBCzP7ndo|나사로를 살리신 예수님@@https://www.youtube.com/watch?v=07OQa8GDA7g|오천 명을 먹이신 예수님@@https://www.youtube.com/watch?v=WFAvTBD8HcE|과부의 두 렙돈@@https://www.youtube.com/watch?v=6SfE1wEcN84|발을 씻기신 예수님@@https://www.youtube.com/watch?v=2bgRZWZ37mc|부자와 나사로@@https://www.youtube.com/watch?v=i7IOR9czVRM|선한 사마리아인@@https://www.youtube.com/watch?v=uQMlL-7_SXs|겟세마네의 기도@@https://www.youtube.com/watch?v=c3pugqYqwRI|구원을 이루신 예수님@@https://www.youtube.com/watch?v=XgyHg4-ERUk|살아나신 예수님@@https://www.youtube.com/watch?v=z0FbHIjShb0|다시 오실 예수님@@https://www.youtube.com/watch?v=L2vAvnyZhug|포도나무의 비유@@https://www.youtube.com/watch?v=zDNMEpVjHjM|예수님을 증거한 베드로@@https://www.youtube.com/watch?v=O5bxljlr_5k|빌립의 전도@@https://www.youtube.com/watch?v=unSF-9LnrT8|변화된 바울@@https://www.youtube.com/watch?v=UpO6ibITpzU|고넬료 가족에게 전해진 복음@@https://www.youtube.com/watch?v=TyxK9KoQ_pI|이방인에게 복음을 전한 바울@@https://www.youtube.com/watch?v=lyuvSzWG_R0|하나님의 사람 디모데@@https://www.youtube.com/watch?v=iipuBeqP3xI|성령의 열매@@https://www.youtube.com/watch?v=m6Cn-uxh3kw|새하늘과 새땅@@https://www.youtube.com/watch?v=bArfm4vp7mU|학년을 마치며@@https://www.youtube.com/watch?v=xe1pjVIv9dI'.split('|');
  /* 공과 이름과 영상 제목의 철자만 달라 이름 대조로 빠진 과: 과 번호 → 링크 (초등부, 2027년부터). 공과 제목은 그대로 둔다
     2027년 9과 '무지개와 하나님의 약속' ↔ 영상 '무지개와 하나님약속', 20과 '보호를 받은 아기 모세' ↔ 영상 '보호받은 아기 모세'
     2028년 14과 '요시아' ↔ 영상 '요시야', 23과 '성전을 재건한 느헤미아' ↔ 영상 '성벽을 재건한 느헤미야',
            25과 '태어나신' ↔ 영상 '태어난', 27과 '침례' ↔ 영상 '세례' */
  var TEACH_VID_BY_NO = {
    2027: { '9': 'https://www.youtube.com/watch?v=f8863Hws_3U', '20': 'https://www.youtube.com/watch?v=tIsoECMOQOs' },
    2028: { '14': 'https://www.youtube.com/watch?v=P2G9y2E3xpo', '23': 'https://www.youtube.com/watch?v=CifB703chxI', '25': 'https://www.youtube.com/watch?v=1tXsS6UOQzQ', '27': 'https://www.youtube.com/watch?v=WPLZG-P1LAY' }
  };
  /* 유치부 교사공과 영상: m.jbch.org/ko/school/true/list.php?cId=753 (유치부 연간공과 일정) 각 과 '설교' 칸의 유튜브
     (www.jbch.org 같은 페이지의 설교 칸, 영상 제목이 '유치부 머릿돌 교사공과 N과 …'. 3,4세·5세 칸은 가정학습 영상)
     2024~2027년 모두 같은 52과 제목·같은 영상이라 제목이 같으면 해와 상관없이 붙인다.
     2027년 표에는 4과·21과 줄이 빠져 있어 2026년 표의 같은 과 영상을 쓴다. 2028년 목록은 사이트에 아직 없다
     공과 이름과 표 제목이 같을 때만 붙이고, 철자만 달라 이름 대조로 빠지는 과는 TEACH_VID_KINDER_BY_NO(과 번호)로 붙인다 */
  var TEACH_VID_KINDER = '친구야 안녕@@https://www.youtube.com/watch?v=ZNTtW3CCioo|나는 교회학교가 좋아요@@https://www.youtube.com/watch?v=fYdrfdFF4NA|보이지 않는 하나님@@https://www.youtube.com/watch?v=MfQQnR8vres|나를 사랑하시는 하나님@@https://www.youtube.com/watch?v=5FS83gAMBaQ|성경은 하나님이 보내신 편지@@https://www.youtube.com/watch?v=DmvOyL9y1Xg|빛을 만드신 하나님@@https://www.youtube.com/watch?v=auVPMGbZMPw|하늘을 만드신 하나님@@https://www.youtube.com/watch?v=EfYpsAzAjSQ|땅에는 나무와 꽃들이 있어요@@https://www.youtube.com/watch?v=QZT2E5irKYE|해와 달과 별을 만드신 하나님@@https://www.youtube.com/watch?v=H5ntYHeIUdc|새를 만드신 하나님@@https://www.youtube.com/watch?v=OhqPEXECArc|물고기를 만드신 하나님@@https://www.youtube.com/watch?v=pHbmXeU7LRs|땅에는 동물들이 살아요@@https://www.youtube.com/watch?v=SmtOIAUw398|하나님은 흙으로 사람을 만드셨어요@@https://www.youtube.com/watch?v=rL8i-1LIx7w|에덴동산@@https://www.youtube.com/watch?v=UfmseLAF2Ag|방주에 타세요@@https://www.youtube.com/watch?v=etojFkHlvPc|바벨탑을 쌓았어요@@https://www.youtube.com/watch?v=J46h3c-hgyE|하나님의 말씀을 따른 아브람@@https://www.youtube.com/watch?v=nLEjC27Dt3s|이삭을 바친 아브라함@@https://www.youtube.com/watch?v=qilhWA78NQs|쌍둥이 형제 에서와 야곱@@https://www.youtube.com/watch?v=HE0Kz_Fc5CI|총리가 된 요셉@@https://www.youtube.com/watch?v=lboCIejOLz0|물에서 건진 모세@@https://www.youtube.com/watch?v=hUQiNTIBSmk|열가지 재앙@@https://www.youtube.com/watch?v=qZ0JXzuOyIw|홍해를 건넜어요@@https://www.youtube.com/watch?v=DNobgocypGg|광야에서 지켜주신 하나님@@https://www.youtube.com/watch?v=6EFpcXMnBqQ|하나님을 의지한 여호수아와 갈렙@@https://www.youtube.com/watch?v=TMQ23YblBTw|무너진 여리고성@@https://www.youtube.com/watch?v=vN_Y_xgnGN8|믿음의 승리자 기드온@@https://www.youtube.com/watch?v=_qmoGeNKFtg|힘을 잃은 삼손@@https://www.youtube.com/watch?v=u-YsVamweh0|말씀을 따르지 않은 사울 왕@@https://www.youtube.com/watch?v=CCPJSFKgC3k|용감한 다윗@@https://www.youtube.com/watch?v=NnHXuqyJiUA|다윗과 요나단@@https://www.youtube.com/watch?v=fPP-3A-3xTA|지혜의 왕 솔로몬@@https://www.youtube.com/watch?v=l4Mm0LQN3Nw|선지자 엘리야@@https://www.youtube.com/watch?v=oLqwEaLNCG0|기도하는 다니엘@@https://www.youtube.com/watch?v=s69HbRa8WGA|물고기 뱃속에 갇힌 요나@@https://www.youtube.com/watch?v=IfeSAbyPR3k|말씀대로 예수님께서 태어나셨어요@@https://www.youtube.com/watch?v=ELSVsZeLy0k|지혜로우신 예수님@@https://www.youtube.com/watch?v=2nxxoH992D0|시험을 이기신 예수님@@https://www.youtube.com/watch?v=3ZJkCd33YeU|예수님께서는 어린이를 사랑하세요@@https://www.youtube.com/watch?v=pRm1frMVzKM|물로 포도주를 만드셨어요@@https://www.youtube.com/watch?v=08wt-_64FhA|예수님은 아픈 사람을 고쳐 주셨어요@@https://www.youtube.com/watch?v=Eq3AcUM8d6I|많은 사람을 먹이셨어요@@https://www.youtube.com/watch?v=4b_elKqe2Ek|거친 바다를 잔잔하게 하셨어요@@https://www.youtube.com/watch?v=BzeUs26z_bs|죽은 나사로를 살리셨어요@@https://www.youtube.com/watch?v=69_lEATZ_ZE|다시 찾은 아들@@https://www.youtube.com/watch?v=LNNibqH4X6c|삭개오는 예수님을 만났어요@@https://www.youtube.com/watch?v=azx-TFn75as|예수님께서 제자의 발을 씻기셨어요@@https://www.youtube.com/watch?v=uKld2pVCfY0|고난 받으신 예수님@@https://www.youtube.com/watch?v=4pv1gxg2HKQ|예수님은 다시 살아나셨어요@@https://www.youtube.com/watch?v=JEpZ1VwKLOU|다시 오실 예수님@@https://www.youtube.com/watch?v=XzHJNokflEA|천국@@https://www.youtube.com/watch?v=rOsDiEm9JhQ|하나님 감사해요@@https://www.youtube.com/watch?v=ENitiFDF8gs'.split('|');
  /* 유치부 공과 이름과 표 제목의 철자만 달라 이름 대조로 빠진 과: 과 번호 → 링크. 공과 제목은 그대로 둔다
     17과 '하나님 말씀을 따른 아브람' ↔ 표 '하나님의 말씀을 따른 아브람',
     41과 '예수님께서 아픈 사람을 고쳐 주셨어요' ↔ 표 '예수님은 아픈 사람을 고쳐 주셨어요',
     49과 '예수님께서 다시 살아나셨어요' ↔ 표 '예수님은 다시 살아나셨어요' */
  var TEACH_VID_KINDER_BY_NO = {
    '17': 'https://www.youtube.com/watch?v=nLEjC27Dt3s',
    '41': 'https://www.youtube.com/watch?v=Eq3AcUM8d6I',
    '49': 'https://www.youtube.com/watch?v=JEpZ1VwKLOU'
  };
  /* 제목 맞춰보기용: '[초등부 교사공과]', '1-9과', '(김현동 목사)', 띄어쓰기·문장부호·괄호 설명을 뗀 글자 */
  function teachKey(s) {
    s = String(s || '').trim();
    s = s.replace(/^\s*\[\s*초등부\s*교사\s*공과\s*\]?\s*/, '').replace(/^\.?mp4$/i, '');
    s = s.replace(/^\(?\d+\)?\s*-\s*\d+\s*과?\s*/, '').replace(/^\d+\s*과\s*/, '');
    return s.replace(/\([^)]*\)/g, '').replace(/[^0-9A-Za-z가-힣]/g, '');
  }
  /* 그 해·그 부서 공과 이름(기본값과 저장된 이름) 중 영상 제목과 똑같은 것이 있으면 그 링크.
     철자만 달라 이름 대조로 빠진 과는 과 번호(TEACH_VID_BY_NO / TEACH_VID_KINDER_BY_NO)로 그 링크
     유치부는 공과 제목이 있는 주만(기본값 2027년·저장된 2026년), 제목이 없으면 빈칸 */
  function teachUrlFor(year, div, names, no) {
    var keys = (names || []).map(teachKey).filter(Boolean), found = '', i, p, list;
    if (no == null) { var nm = String((names || [])[0] || '').match(/^\s*(\d+)\s*과/); no = nm ? nm[1] : ''; }
    if (div === 'kinder') {
      if (!keys.length) return '';
      for (i = 0; i < TEACH_VID_KINDER.length; i++) {
        p = TEACH_VID_KINDER[i].split('@@');
        if (keys.indexOf(teachKey(p[0])) < 0) continue;
        if (found && found !== p[1]) return '';   /* 같은 제목 영상이 둘이면 붙이지 않음 */
        found = p[1];
      }
      if (!found) found = TEACH_VID_KINDER_BY_NO[String(no)] || '';
      return found;
    }
    if (div !== 'elem') return '';
    /* 초등부는 2년 주기: 홀수 해(2025·2027·2029…) = 1과정, 짝수 해(2026·2028·2030…) = 2과정 */
    var odd = (+year) % 2 === 1;
    list = odd ? TEACH_VID_1ST : TEACH_VID_2ND;
    for (i = 0; keys.length && i < list.length; i++) {
      p = list[i].split('@@');
      if (keys.indexOf(teachKey(p[0])) < 0) continue;
      if (found && found !== p[1]) return '';   /* 같은 제목 영상이 둘이면 붙이지 않음 */
      found = p[1];
    }
    if (!found) found = (TEACH_VID_BY_NO[odd ? 2027 : 2028] || {})[String(no)] || '';
    return found;
  }
  C.teachUrlFor = teachUrlFor;
  /* 분반계획안: 네이버 밴드 '광양교회 유초등부 분반자료'의 공과 게시글 (band.us/band/86268403/post/N)
     과마다 그 공과로 올라온 글 전부(2022~2026년)를 모아 두고, 밴드 아이콘을 누르면 최신·과거 글을 골라 들어간다.
     - BAND_POSTS: 글번호@@날짜@@제목 (글번호 오름차순)
     - BAND_ELEM: 공과 이름 키(teachKey)@@글번호,글번호... (최신 글 번호가 앞). 철자만 다른 제목은 같은 목록을 가리킨다
     - BAND_KINDER: 1~52과 순서대로 글번호,글번호... (유치부는 해마다 같은 52과) · BAND_KINDER_ALIAS: 다른 제목 → 과 번호
     제목이 같은 글만 연결하고, 억지로 다른 과를 붙이지 않는다 (2027년 40과 사사 삼손, 유치부 52과는 밴드 글 없음) */
  var BAND_BASE = 'https://band.us/band/86268403/post/';
  var BAND_POSTS = '1@@2022-01-09@@나는 교회학교가 좋아요|10@@2022-01-16@@보이지 않는 하나님|11@@2022-01-23@@나를 사랑하시는 하나님|12@@2022-01-30@@성경은 하나님이 보내신 편지|13@@2022-02-06@@빛을 만드신 하나님|14@@2022-02-13@@하늘을 만드신 하나님|15@@2022-02-20@@땅에는 나무와 꽃들이 있어요|17@@2022-02-20@@땅에는 나무와 꽃들이 있어요|18@@2022-02-27@@해와 달과 별을 만드신 하나님|20@@2022-02-27@@해와 달과 별을 만드신 하나님|22@@2022-03-06@@새를 만드신 하나님|23@@2022-03-13@@이스라엘의 멸망|24@@2022-03-13@@물고기를 만드신 하나님|25@@2022-03-20@@히스기야왕의 기도|26@@2022-03-20@@땅에는 동물들이 살아요|28@@2022-03-27@@예수님을 예언한 이사야|30@@2022-04-03@@에덴동산|32@@2022-04-03@@성경책을 발견한 요시아|33@@2022-04-10@@방주에 타세요|34@@2022-04-10@@눈물의 선지자 예레미야|35@@2022-04-17@@포로로 잡혀간 유다|36@@2022-04-17@@바벨탑을 쌓았어요|37@@2022-04-24@@하나님 말씀을 따른 아브람|38@@2022-04-24@@뜻을 정한 다니엘|39@@2022-05-01@@다니엘의 세 친구|40@@2022-05-01@@이삭을 바친 아브라함|41@@2022-05-08@@쌍둥이 형제 에서와 야곱|42@@2022-05-01@@벽에 쓰인 글씨|43@@2022-05-15@@총리 대신이 된 요셉|45@@2022-05-22@@기쁘게 돌아온 하나님의 백성|46@@2022-05-21@@물에서 건진 모세|47@@2022-05-29@@율법을 가르친 에스라|48@@2022-05-29@@열가지 재앙|50@@2022-06-05@@성벽을 재건한 느헤미야|51@@2022-06-05@@홍해를 건넜어요|52@@2022-06-12@@광야에서 지켜주신 하나님|53@@2022-06-12@@자기 백성을 구한 에스더|54@@2022-06-19@@하나님을 의지한 여호수아와 갈렙|55@@2022-06-19@@베들레헴에서 태어난 예수님|56@@2022-06-26@@무너진 여리고성|57@@2022-06-26@@성전의 예수님|58@@2022-07-03@@믿음의 승리자 기드온|59@@2022-07-03@@세례요한의 외침|61@@2022-07-10@@침례를 받으신 예수님|62@@2022-07-10@@힘을 잃은 삼손|64@@2022-07-24@@용감한 다윗|65@@2022-07-24@@기도하신 예수님|66@@2022-07-31@@제자를 부르신 예수님|67@@2022-07-31@@다윗과 요나단|68@@2022-08-07@@지혜의 왕 솔로몬|69@@2022-08-07@@전도하신 예수님|70@@2022-08-14@@나사로를 살리신 예수님|71@@2022-08-14@@선지자 엘리야|72@@2022-08-21@@기도하는 다니엘|73@@2022-08-21@@오천명을 먹이신 예수님|74@@2022-08-28@@물고기 뱃속에 갇힌 요나|75@@2022-08-28@@과부의 두 렙돈|76@@2022-09-04@@말씀대로 예수님이 태어나셨어요|77@@2022-09-04@@발을 씻기신 예수님|78@@2022-09-18@@시험을 이기신 예수님|79@@2022-09-18@@선한 사마리아인|80@@2022-09-25@@겟세마네의 기도|81@@2022-09-25@@예수님은 어린이를 사랑하세요|82@@2022-10-02@@물로 포도주를 만드셨어요|83@@2022-10-02@@구원을 이루신 예수님|84@@2022-10-09@@예수님은 아픈 사람을 고쳐주셨어요|85@@2022-10-09@@살아나신 예수님|86@@2022-10-16@@다시 오실 예수님|87@@2022-10-16@@많은 사람을 먹이셨어요|88@@2022-10-23@@거친 바다를 잔잔케 하셨어요|89@@2022-10-23@@포도나무의 비유|92@@2022-10-30@@죽은 나사로를 살리셨어요|93@@2022-10-30@@예수님을 증거한 베드로|94@@2022-11-06@@빌립의 전도|95@@2022-11-06@@다시 찾은 아들|96@@2022-11-13@@삭개오는 예수님을 만났어요|97@@2022-11-13@@변화된 바울|98@@2022-11-20@@예수님은 제자의 발을 씻기셨어요|99@@2022-11-20@@고넬료 가족에게 전해진 복음|100@@2022-11-27@@고난받으신 예수님|101@@2022-11-27@@이방인에게 복음을 전한 바울|102@@2022-12-04@@예수님은 다시 살아나셨어요|103@@2022-12-04@@하나님의 사람 디모데|104@@2022-12-11@@다시오실 예수님|105@@2022-12-11@@성령의 열매|106@@2022-12-18@@천국|107@@2022-12-18@@새 하늘과 새 땅|113@@2023-01-01@@친구야 안녕|114@@2023-01-08@@하나님의 말씀  성경|115@@2023-01-08@@나는 교회 학교가 좋아요|116@@2023-01-15@@보이지 않는 하나님|117@@2023-01-15@@천지창조|118@@2023-01-29@@성경은 하나님이 보내신 편지|119@@2023-01-29@@죄를 지은 아담과 하와|120@@2023-02-05@@빛을 만드신 하나님|121@@2023-02-05@@가죽옷을 입혀 주신 하나님|127@@2023-02-12@@하늘을 만드신 하나님|128@@2023-02-12@@가인과 아벨의 제사|129@@2023-02-19@@노아의 방주|130@@2023-02-19@@땅에는 나무와 꽃들이있어요|131@@2023-02-26@@무지개와 하나님의 약속|132@@2023-02-26@@해와 달과 별을 만드신 하나님|133@@2023-03-05@@새를 만드신 하나님|134@@2023-03-05@@바벨탑|135@@2023-03-12@@물고기를 만드신 하나님|136@@2023-03-12@@하나님을 경외한 욥|137@@2023-03-19@@땅에는 동물들이 살아요|138@@2023-03-19@@아브람을 부르신 하나님|139@@2023-03-26@@아브람의 조카 롯|140@@2023-03-26@@하나님은 흙으로 사람을 만드셨어요|141@@2023-04-02@@에덴동산|142@@2023-04-02@@이삭을 바친 아브라함|143@@2023-04-02@@오래 참은 이삭|144@@2023-04-09@@방주에 타세요|145@@2023-04-16@@바벨탑을 쌓았어요|146@@2023-04-23@@하나님 말씀을 따른 아브람|147@@2023-04-23@@하나님과 씨름한 야곱|148@@2023-04-30@@이삭을 바친 아브라함|149@@2023-04-30@@총리가 된 요셉|151@@2023-05-07@@쌍둥이형제 에서와야곱|152@@2023-05-07@@형들을 용서한 요셉|153@@2023-05-14@@총리가 된 요셉|154@@2023-05-14@@보호를 받은 아기 모세|155@@2023-05-21@@물에서 건진 모세|156@@2023-05-21@@애굽에 재앙을 내리신 하나님|157@@2023-05-28@@열가지 재앙|158@@2023-05-28@@하나님의 유월절|159@@2023-06-04@@홍해를 건넜어요|160@@2023-06-04@@홍해를 가르신 하나님|161@@2023-06-11@@하늘에서 내려온 만나|162@@2023-06-11@@광야에서 지켜주신 하나님|163@@2023-06-18@@하나님을 의지한 여호수아와 갈렙|164@@2023-06-18@@하나님께서 주신 율법|165@@2023-06-25@@금송아지를 숭배한 이스라엘 백성|166@@2023-06-25@@무너진 여리고성|167@@2023-07-02@@성막을 지은 이스라엘 백성|168@@2023-07-02@@믿음의 승리자 기드온|169@@2023-07-09@@힘 잃은 삼손|170@@2023-07-09@@죄를 용서 받는 제사|173@@2023-07-16@@말씀을 따르지 않은 사울 왕|174@@2023-07-16@@정탐꾼들의 보고|176@@2023-07-30@@새 지도자 여호수아|177@@2023-07-30@@다니엘과 요나단|178@@2023-08-06@@지혜의 왕 솔로몬|179@@2023-08-06@@요단강을 건너감|180@@2023-08-13@@선지자 엘리야|181@@2023-08-13@@무너진 여리고 성벽|182@@2023-08-20@@아간의 범죄|183@@2023-08-20@@기도하는 다니엘|184@@2023-08-27@@물고기 뱃속에 갇힌 요나|185@@2023-08-27@@가나안을 정복한 이스라엘|187@@2023-09-03@@도피성|188@@2023-09-03@@말씀대로 예수님께서 태어났어요|189@@2023-09-10@@지혜로우신 예수님|190@@2023-09-10@@섬길자를 택하라|191@@2023-09-17@@시험을 이기신 예수님|192@@2023-09-17@@이스라엘을 구한 사사|193@@2023-09-24@@기드온과 삼백용사|194@@2023-09-24@@예수님께서는 어린이를 사랑하세요|195@@2023-10-08@@룻의 믿음|196@@2023-10-08@@예수님은 아픈사람을 고쳐주셔요|198@@2023-10-15@@사무엘을 부르신 하나님|199@@2023-10-15@@많은 사람을 먹이셨어요|200@@2023-10-22@@거친 바다를 잔잔하게 하셨어요|201@@2023-10-22@@사울의 불순종|202@@2023-10-29@@죽은 나사로를 살리셨어요|203@@2023-10-29@@골리앗을 죽인 다윗|204@@2023-11-05@@다윗과 요나단의 우정|205@@2023-11-12@@삭개오는 예수님을 만났어요|206@@2023-11-12@@사울의 목숨을 살려준 다윗|207@@2023-11-19@@예수님께서 제자의 발을 씻기셨어요|208@@2023-11-19@@왕이 된 다윗|209@@2023-11-26@@다윗과 절뚝발이 왕자|210@@2023-12-03@@지혜를 구한 솔로몬|211@@2023-12-03@@예수님께서 다시 살아났어요|212@@2023-12-10@@다시 오실 예수님|213@@2023-12-10@@성전을 지은 솔로몬|214@@2023-12-07@@천국|215@@2023-12-17@@나누어진 나라|219@@2024-01-07@@학년을 시작하며|220@@2024-01-07@@친구야 안녕|221@@2024-01-14@@나는 교회학교가 좋아요|222@@2024-01-14@@엘리야를 돌보신 하나님|223@@2024-01-21@@갈멜산의 대결|224@@2024-01-21@@보이지 않는 하나님|225@@2024-01-28@@엘리야를 따른 엘리사|226@@2024-01-28@@나를 사랑하시는 하나님|227@@2024-02-04@@엘리사를 대접한 수넴여인|228@@2024-02-04@@성경은 하나님이 보내신 편지|230@@2024-02-18@@게하시의 탐심|231@@2024-02-18@@하늘을 만드신 하나님|232@@2024-02-25@@땅에는 나무와 꽃들이 있어요|233@@2024-02-25@@눈에 보이지 않는 하나님의 군대|234@@2024-03-03@@해와 달과 별을 만드신 하나님|235@@2024-03-03@@기쁜 소식을 전한 문둥병자|236@@2024-03-10@@물고기 뱃속의 요나|237@@2024-03-10@@새를 만드신 하나님|238@@2024-03-17@@이스라엘의 멸망|239@@2024-03-17@@물고기를 만드신 하나님|240@@2024-03-17@@땅에는 동물들이 살아요|241@@2024-03-24@@히스기야왕의 기도|242@@2024-03-31@@예수님을 예언한 이사야|243@@2024-04-07@@성경책을 발견한 요시야|245@@2024-04-14@@눈물의 선지자 예레미야|246@@2024-04-14@@방주에 타세요|247@@2024-04-21@@포로로 잡혀간 유다|248@@2024-04-21@@바벨탑|249@@2024-04-28@@하나님 말씀을 따른 아브라함|250@@2024-04-28@@뜻을 정한 다니엘|251@@2024-05-05@@이삭을 바친 아브라함|252@@2024-05-05@@다니엘의 세 친구|253@@2024-05-12@@벽에 쓰인 글씨|254@@2024-05-12@@쌍둥이 형제 에서와 야곱|255@@2024-05-19@@총리가 된 요셉|256@@2024-05-19@@사자굴에서 살아나온 다니엘|257@@2024-05-26@@물에서 건진 모세|258@@2024-05-26@@기쁘게 돌아온 하나님의 백성|259@@2024-06-02@@율법을 가르친 에스라|260@@2024-06-09@@성벽을 재건한 느헤미야|261@@2024-06-16@@자기 백성을 구한 에스더|262@@2024-06-16@@광야에서 지켜주신 하나님|263@@2024-06-23@@베들레헴에서 태어난 예수님|264@@2024-06-23@@하나님을 의지한 여호수아와 갈렙|265@@2024-06-30@@성전의 예수님|266@@2024-07-07@@세례 요한의 외침|267@@2024-07-14@@침례를 받으신 예수님|268@@2024-07-21@@광야에서의 세 가지 시험|269@@2024-07-28@@기도하신 예수님|270@@2024-08-04@@제자를 부르신 예수님|271@@2024-08-04@@다윗과 요나단|272@@2024-08-11@@전도하신 예수님|273@@2024-08-11@@지혜의 왕 솔로몬|274@@2024-08-25@@오천명을 먹이신 예수님|275@@2024-08-25@@기도하는 다니엘|276@@2024-09-01@@물고기 뱃속에 갇힌 요나|277@@2024-09-01@@과부의 두 렙돈|278@@2024-09-22@@선한 사마리아인|279@@2024-09-22@@시험을 이기신 예수님|280@@2024-09-29@@겟세마네의 기도|281@@2024-09-29@@예수님은 어린이를 사랑하세요|282@@2024-10-06@@구원을 이루신 예수님|283@@2024-10-06@@물로 포도주를 만드셨어요|284@@2024-10-13@@살아나신 예수님|285@@2024-10-13@@예수님께서 아픈 사람을 고쳐주셨어요|286@@2024-10-20@@다시오실 예수님|287@@2024-10-27@@거친 바다를 잔잔케 하셨어요|288@@2024-10-27@@포도나무의 비유|289@@2024-11-03@@예수님을 증거한 베드로|290@@2024-11-03@@죽은 나사로를 살리셨어요|291@@2024-11-10@@빌립의 전도|292@@2024-11-10@@다시 찾은 아들|293@@2024-11-17@@변화된 바울|294@@2024-11-17@@삭개오는 예수님을 만났어요|295@@2024-11-24@@고넬료 가족에게 전해진 복음|296@@2024-12-01@@이방인에게 복음을 전한 바울|297@@2024-12-01@@고난 받으신 예수님|298@@2024-12-08@@하나님의 사람 디모데|299@@2024-12-08@@예수님께서 다시 살아나셨어요|300@@2024-12-15@@성령의 열매|301@@2024-12-15@@다시 오실 예수님|302@@2024-12-22@@천국|303@@2024-12-22@@새 하늘과 새 땅|305@@2025-01-05@@학년을 시작하며|306@@2025-01-05@@친구야 안녕|307@@2025-01-12@@하나님의 말씀  성경|308@@2025-01-12@@나는 교회학교가 좋아요|309@@2025-01-19@@천지창조|310@@2025-01-19@@보이지 않는 하나님|311@@2025-01-26@@나를 사랑하시는 하나님|312@@2025-01-26@@사람의 창조|313@@2025-02-02@@죄를 지은 아담과 하와|314@@2025-02-02@@성경은 하나님이 보내신 편지|315@@2025-02-09@@빛을 만드신 하나님|316@@2025-02-09@@가죽옷을 입혀 주신 하나님|317@@2025-02-16@@가인과 아벨의 제사|318@@2025-02-16@@하늘을 만드신 하나님|319@@2025-02-23@@노아의 방주|320@@2025-02-23@@땅에는 나무와 꽃들이 있어요|321@@2025-03-02@@해와 달과 별을 만드신 하나님|322@@2025-03-02@@무지개와 하나님의 약속|324@@2025-03-09@@바벨탑|325@@2025-03-09@@새를 만드신 하나님|326@@2025-03-16@@물고기를 만드신 하나님|327@@2025-03-16@@하나님을 경외한 욥|329@@2025-03-23@@땅에는 동물들이 살아요|330@@2025-03-23@@아브람을 부르신 하나님|331@@2025-03-30@@아브람의 조카 롯|332@@2025-03-30@@하나님은 흙으로 사람을 지으셨어요|333@@2025-04-06@@이삭을 바친 아브라함|334@@2025-04-06@@에덴동산|335@@2025-04-13@@오래 참은 이삭|336@@2025-04-13@@방주에 타세요|337@@2025-04-20@@바벨탑을 쌓았어요|338@@2025-04-20@@하나님의 축복을 버린 에서|339@@2025-04-27@@하나님과 씨름한 야곱|340@@2025-04-27@@하나님의 말씀을 따른 아브람|341@@2025-05-04@@이삭을 바친 아브라함|343@@2025-05-04@@총리가 된 요셉|345@@2025-05-18@@보호를 받은 아기 모세|346@@2025-05-18@@총리 대신이 된 요셉|347@@2025-05-25@@애굽에 재앙을 내리신 하나님|348@@2025-05-25@@물에서 건진 모세|349@@2025-06-01@@열가지 재앙|350@@2025-06-01@@하나님의 유월절|351@@2025-06-08@@홍해를 가르신 하나님|352@@2025-06-08@@홍해를 건넜어요|353@@2025-06-15@@하늘에서 내려 온 만나|354@@2025-06-15@@광야에서 지켜주신 하나님|355@@2025-06-22@@하나님께서 주신 율법|356@@2025-06-22@@하나님을 의지한 여호수아와 갈렙|357@@2025-06-29@@금송아지를 숭배한 이스라엘 백성|358@@2025-06-29@@무너진 여리고성|359@@2025-07-06@@성막을 지은 이스라엘 백성|360@@2025-07-06@@믿음의 승리자 기드온|361@@2025-07-13@@죄를 용서 받는 제사|362@@2025-07-13@@힘을 잃은 삼손|363@@2025-07-20@@정탐꾼들의 보고|364@@2025-07-20@@말씀을 따르지 않은 사울 왕|365@@2025-07-27@@놋뱀을 바라 봄|366@@2025-07-27@@용감한 다윗|367@@2025-08-03@@새 지도자 여호수아|368@@2025-08-03@@다윗과 요나단|369@@2025-08-17@@선지자 엘리야|370@@2025-08-17@@무너진 여리고 성벽|371@@2025-08-24@@아간의 범죄|372@@2025-08-25@@기도하는 다니엘|373@@2025-08-31@@가나안을 정복한 이스라엘|374@@2025-08-31@@물고기 뱃속에 갇힌 요나|375@@2025-09-06@@말씀대로 예수님이 태어나셨어요|376@@2025-09-07@@도피성|377@@2025-09-14@@섬길자를 택하라|379@@2025-09-14@@지혜로우신 예수님|380@@2025-09-21@@이스라엘을 구한 사사|381@@2025-09-21@@시험을 이기신 예수님|382@@2025-09-28@@기드온과 삼백용사|383@@2025-09-28@@예수님은 어린이를 사랑하세요|384@@2025-10-12@@예수님은 아픈 사람을 고쳐주셨어요|385@@2025-10-12@@룻의 믿음|386@@2025-10-19@@사무엘을 부르신 하나님|387@@2025-10-26@@사울의 불순종|388@@2025-10-19@@많은 사람을 먹이셨어요|389@@2025-10-26@@거친 바다를 잔잔게 하셨어요|390@@2025-11-02@@죽은 나사로를 살리셨어요|391@@2025-11-02@@골리앗을 죽인 다윗|392@@2025-11-09@@다윗과 요나단의 우정|393@@2025-11-09@@다시 찾은 아들|394@@2025-11-16@@사울의 목숨을 살려준 다윗|395@@2025-11-16@@삭개오는 예수님을 만났어요|396@@2025-11-23@@왕이 된 다윗|397@@2025-11-23@@예수님은 제자의 발을 씻기셨어요|398@@2025-11-30@@다윗과 절뚝발이 왕자|399@@2025-11-30@@고난 받으신 예수님|400@@2025-12-07@@지혜를 구한 솔로몬|401@@2025-12-07@@예수님은 다시 살아나셨어요|402@@2025-12-14@@성전을 지은 솔로몬|403@@2025-12-14@@다시 오실 예수님|405@@2026-01-04@@학년을 시작하며|406@@2026-01-04@@친구야 안녕|407@@2026-01-11@@엘리야를 돌보신 하나님|408@@2026-01-11@@나는 교회학교가 좋아요|409@@2026-01-18@@갈멜산의 대결|410@@2026-01-18@@보이지 않는 하나님|411@@2026-01-25@@나를 사랑하시는 하나님|412@@2026-01-25@@엘리야를 따른 엘리사|413@@2026-02-01@@엘리사를 대접한 수넴여인|414@@2026-02-01@@성경은 하나님이 보내신 편지|415@@2026-02-08@@빛을 만드신 하나님|416@@2026-02-22@@눈에 보이지 않는 하나님의 군대|417@@2026-02-22@@땅에는 나무와 꽃들이 있어요|418@@2026-03-01@@기쁜 소식을 전한 문둥병자|419@@2026-03-01@@해와 달과 별을 만드신 하나님|420@@2026-03-08@@새를 만드신 하나님|421@@2026-03-08@@물고기 뱃속의 요나|423@@2026-03-15@@물고기를 만드신 하나님|424@@2026-03-15@@이스라엘의 멸망|425@@2026-03-22@@땅에는 동물들이 살아요|426@@2026-03-22@@히스기야왕의 기도|427@@2026-03-29@@예수님을 예언한 이사야|428@@2026-03-29@@하나님은 흙으로 사람을 만드셨어요|429@@2026-04-05@@성경책을 발견한 요시야|430@@2026-04-05@@에덴동산|431@@2026-04-12@@방주에 타세요|432@@2026-04-12@@눈물의 선지자 예레미야|434@@2026-04-19@@포로로 잡혀간 유다|435@@2026-04-19@@바벨탑을 쌓았어요|436@@2026-04-26@@뜻을 정한 다니엘|437@@2026-04-26@@하나님 말씀을 따른 아브람|438@@2026-05-03@@다니엘의 세 친구|439@@2026-05-03@@이삭을 바친 아브라함|440@@2026-05-10@@쌍둥이 형제 에서와 야곱|441@@2026-05-10@@벽에 쓰인 글씨|442@@2026-05-17@@총리 대신이 된 요셉|443@@2026-05-17@@사자굴에서 살아나온 다니엘|444@@2026-05-24@@기쁘게 돌아온 하나님의 백성|445@@2026-05-24@@물에서 건진 모세|446@@2026-05-31@@율법을 가르친 에스라|447@@2026-05-31@@열가지 재앙|448@@2026-06-07@@홍해를 건넜어요|449@@2026-06-07@@성벽을 재건한 느헤미야|450@@2026-06-14@@자기 백성을 구한 에스더|451@@2026-06-14@@광야에서 지켜주신 하나님|452@@2026-06-21@@하나님을 의지한 여호수아와 갈렙|453@@2026-06-21@@베들레헴에서 태어난 예수님|454@@2026-06-28@@무너진 여리고성|455@@2026-06-28@@베들레헴에서 태어난 예수님|456@@2026-07-05@@세례 요한의 외침|457@@2026-07-05@@믿음의 승리자 기드온|458@@2026-07-12@@세례를 받으신 예수님|459@@2026-07-12@@힘을 잃은 삼손|460@@2026-07-19@@광야에서의 세 가지 시험|461@@2026-07-19@@말씀을 따르지 않은 사울왕|462@@2026-07-26@@기도하신 예수님|463@@2026-07-26@@용감한 다윗|464@@2026-08-09@@지혜의 왕 솔로몬|465@@2026-08-09@@전도하신 예수님|466@@2026-08-16@@나사로를 살리신 예수님|467@@2026-08-16@@선지자 엘리야|468@@2026-08-23@@기도하는 다니엘|469@@2026-08-23@@오천명을 먹이신 예수님|470@@2026-08-30@@과부의 두 렙돈|471@@2026-08-30@@물고기 뱃속에 갇힌 요나|472@@2026-09-06@@발을 씻기신 예수님|473@@2026-09-06@@말씀대로 예수님이 태어나셨어요|474@@2026-09-13@@부자와 나사로|475@@2026-09-20@@선한 사마리아인|476@@2026-09-20@@시험을 이기신 예수님|477@@2026-09-13@@지혜로우신 예수님|478@@2026-10-04@@구원을 이루신 예수님|479@@2026-10-04@@물로 포도주를 만드셨어요|480@@2026-10-11@@예수님께서 아픈 사람을 고쳐주셨어요|481@@2026-10-11@@살아나신 예수님|482@@2026-10-18@@다시 오실 예수님|483@@2026-10-18@@많은 사람을 먹이셨어요|484@@2026-10-25@@포도나무의 비유|485@@2026-10-25@@거친 바다를 잔잔케 하셨어요|486@@2026-11-01@@죽은 나사로를 살리셨어요|487@@2026-11-01@@예수님을 증거한 베드로|489@@2026-11-08@@다시 찾은 아들|490@@2026-11-08@@빌립의 전도|491@@2026-11-15@@변화된 바울|492@@2026-11-15@@삭개오는 예수님을 만났어요|493@@2026-11-22@@고넬료 가족에게 전해진 복음|494@@2026-11-22@@예수님은 제자의 발을 씻기셨어요|495@@2026-11-29@@이방인에게 복음을 전한 바울|496@@2026-11-29@@고난 받으신 예수님|497@@2026-12-06@@예수님은 다시 살아나셨어요|498@@2026-12-06@@하나님의 사람 디모데|499@@2026-12-13@@다시 오실 예수님|500@@2026-12-13@@성령의 열매|501@@2026-12-20@@천국|502@@2026-12-20@@새하늘과 새땅';
  var BAND_ELEM = '학년을시작하며@@405,305,219|하나님의말씀성경@@307,114|천지창조@@309,117|사람의창조@@312|죄를지은아담과하와@@313,119|가죽옷을입혀주셨어요@@316,121|가인과아벨의제사@@317,128|노아의방주@@319,129|무지개와하나님의약속@@322,131|바벨탑@@324,134|하나님을경외한욥@@327,136|아브라함을부르신하나님@@330,138|아브라함의조카롯@@331,139|이삭을바친아브라함@@333,142|오래참은이삭@@335,143|하나님의축복을버린에서@@338|하나님과씨름한야곱@@339,147|총리가된요셉@@343,149|형들을용서한요셉@@152|보호를받은아기모세@@345,154|애굽에재앙을내리신하나님@@347,156|하나님의유월절@@350,158|홍해를가르신하나님@@351,160|하늘에서내려온만나@@353,161|하나님께서주신율법@@355,164|금송아지를숭배한이스라엘백성@@357,165|성막을지은이스라엘백성@@359,167|죄를용서받는제사@@361,170|정탐꾼들의보고@@363,174|놋뱀을바라봄@@365|새지도자여호수아@@367,176|요단강을건너감@@179|무너진여리고성벽@@370,181|아간의범죄@@371,182|가나안을정복한이스라엘@@373,185|도피성@@376,187|섬길자를택하라@@377,190|이스라엘을구한사사@@380,192|기드온과삼백용사@@382,193|룻의믿음@@385,195|사무엘을부르신하나님@@386,198|사울의불순종@@387,201|골리앗을죽인다윗@@391,203|다윗과요나단의우정@@392,204|사울의목숨을살려준다윗@@394,206|왕이된다윗@@396,208|다윗과절뚝발이왕자@@398,209|지혜를구한솔로몬@@400,210|성전을지은솔로몬@@402,213|나누어진나라@@215|엘리야를돌보신하나님@@407,222,1|갈멜산의대결@@409,223,10|엘리야를따른엘리사@@412,225,11|엘리사를대접한수넴여인@@413,227,12|깨끗해진나아만@@13|게하시의탐심@@230,14|눈에보이지않는하나님의군대@@416,233,15|기쁜소식을전한문둥병자@@418,235,18|물고기뱃속의요나@@421,236|이스라엘의멸망@@424,238,23|히스기야왕의기도@@426,241,25|예수님을예언한이사야@@427,242,28|성경책을발견한요시아@@429,243,32|눈물의선지자예레미야@@432,245,34|포로로잡혀간유다@@434,247,35|뜻을정한다니엘@@436,250,38|다니엘의세친구@@438,252,39|벽에쓰인글씨@@441,253,42|사자굴에서살아나온다니엘@@443,256|기쁘게돌아온하나님의백성@@444,258,45|율법을가르친에스라@@446,259,47|성전을재건한느헤미아@@449,260,50|자기백성을구한에스더@@450,261,53|베들레헴에서태어나신예수님@@455,453,263,55|성전의예수님@@265,57|침례요한의외침@@456,266,59|침례를받으신예수님@@458,267,61|광야에서의세가지시험@@460,268|기도하신예수님@@462,269,65|제자를부르신예수님@@270,66|전도하신예수님@@465,272,69|나사로를살리신예수님@@466,70|오천명을먹이신예수님@@469,274,73|과부의두렙돈@@470,277,75|발을씻기신예수님@@472,77|부자와나사로@@474|선한사마리아인@@475,278,79|겟세마네의기도@@280,80|구원을이루신예수님@@478,282,83|살아나신예수님@@481,284,85|다시오실예수님@@482,286,86|포도나무의비유@@484,288,89|예수님을증거한베드로@@487,289,93|빌립의전도@@490,291,94|변화된바울@@491,293,97|고넬료가족에게전해진복음@@493,295,99|이방인에게복음을전한바울@@495,296,101|하나님의사람디모데@@498,298,103|성령의열매@@500,300,105|새하늘과새땅@@502,303,107|가죽옷을입혀주신하나님@@316,121|아브람을부르신하나님@@330,138|아브람의조카롯@@331,139|성벽을재건한느헤미야@@449,260,50|베들레헴에서태어난예수님@@455,453,263,55|세례요한의외침@@456,266,59|성경책을발견한요시야@@429,243,32|세례를받으신예수님@@458,267,61';
  var BAND_KINDER = '406,306,220,113|408,308,221,115,1|410,310,224,116,10|411,311,226,11|414,314,228,118,12|415,315,120,13|318,231,127,14|417,320,232,130,17,15|419,321,234,132,20,18|420,325,237,133,22|423,326,239,135,24|425,329,240,137,26|428,332,140|430,334,141,30|431,336,246,144,33|435,337,248,145,36|437,340,249,146,37|439,341,251,148,40|440,254,151,41|442,346,255,153,43|445,348,257,155,46|447,349,157,48|448,352,159,51|451,354,262,162,52|452,356,264,163,54|454,358,166,56|457,360,168,58|459,362,169,62|461,364,173|463,366,64|368,271,177,67|464,273,178,68|467,369,180,71|468,372,275,183,72|471,374,276,184,74|473,375,188,76|477,379,189|476,381,279,191,78|383,281,194,81|479,283,82|480,384,285,196,84|483,388,199,87|485,389,287,200,88|486,390,290,202,92|489,393,292,95|492,395,294,205,96|494,397,207,98|496,399,297,100|497,401,299,211,102|499,403,301,212,104|501,302,214,106|';
  var BAND_KINDER_ALIAS = '말씀대로예수님이태어나셨어요@@36|말씀대로예수님께서태어났어요@@36|거친바다를잔잔케하셨어요@@43|거친바다를잔잔게하셨어요@@43|예수님은제자의발을씻기셨어요@@47|예수님은다시살아나셨어요@@49|예수님께서다시살아났어요@@49|예수님은어린이를사랑하세요@@39|총리대신이된요셉@@20|하나님의말씀을따른아브람@@17|하나님말씀을따른아브라함@@17|하나님은흙으로사람을지으셨어요@@13|예수님은아픈사람을고쳐주셨어요@@41|예수님은아픈사람을고쳐주셔요@@41|다니엘과요나단@@31|바벨탑@@16|파일20220220유치부8과땅에는나무와꽃들이있어요@@8';
  var BAND_POST = {}, BAND_ELEM_MAP = {}, BAND_KINDER_MAP = [], BAND_KINDER_KEY = null;
  BAND_POSTS.split('|').forEach(function (s) { var p = s.split('@@'); if (p.length >= 3) BAND_POST[p[0]] = { date: p[1], title: p[2] }; });
  BAND_ELEM.split('|').forEach(function (s) { var p = s.split('@@'); if (p[1]) BAND_ELEM_MAP[p[0]] = p[1].split(','); });
  BAND_KINDER_MAP = BAND_KINDER.split('|').map(function (s) { return s ? s.split(',') : []; });
  function bandItems(ids) {
    var out = [];
    (ids || []).forEach(function (id) { var p = BAND_POST[id]; if (p) out.push({ url: BAND_BASE + id, date: p.date, title: p.title, no: id }); });
    return out;
  }
  /* 유치부 제목 → 과 번호 (2025년처럼 과 번호 없이 저장된 제목도 찾도록) */
  function kinderNoByKey(k) {
    if (!k) return 0;
    if (!BAND_KINDER_KEY) {
      BAND_KINDER_KEY = {};
      LESSONS.forEach(function (l, i) { var t = teachKey(l.kinder); if (t && !BAND_KINDER_KEY[t]) BAND_KINDER_KEY[t] = i + 1; });
      BAND_KINDER_ALIAS.split('|').forEach(function (s) { var p = s.split('@@'); if (p[0] && p[1]) BAND_KINDER_KEY[p[0]] = +p[1]; });
    }
    return BAND_KINDER_KEY[k] || 0;
  }
  /* 그 주 공과로 올라온 밴드 글 목록 (최신순). 연결된 글이 없으면 빈 배열 */
  function bandLinksFor(year, div, names, no) {
    var i, keys = (names || []).map(teachKey).filter(Boolean), ids = null, n = 0;
    if (div === 'kinder') {
      n = parseInt(no == null || no === '' ? ((names || [])[0] || '').match(/^\s*(\d+)/) : no, 10) || 0;
      if (!(n >= 1 && n <= BAND_KINDER_MAP.length)) { for (i = 0; i < keys.length && !n; i++) n = kinderNoByKey(keys[i]); }
      if (n >= 1 && n <= BAND_KINDER_MAP.length) ids = BAND_KINDER_MAP[n - 1];
    }
    if (!ids) for (i = 0; i < keys.length && !ids; i++) if (BAND_ELEM_MAP[keys[i]]) ids = BAND_ELEM_MAP[keys[i]];
    return bandItems(ids);
  }
  C.bandLinksFor = bandLinksFor;
  /* 그 주 공과의 대표(최신) 밴드 글 주소. 연결된 글이 없으면 빈칸 */
  function bandUrlFor(year, div, names, no) {
    var l = bandLinksFor(year, div, names, no);
    return l.length ? l[0].url : '';
  }
  C.bandUrlFor = bandUrlFor;
  /* ================= 공과 마스터 목록 (초등부 1·2과정 104과 + 유치부 52과) =================
     표·자동완성·링크 자동 연동이 모두 이 목록 하나를 본다.
     - LESSONS: 2027년 1과정(초등부)과 유치부 52과, LESSONS_6TH: 2026·2028년 2과정(초등부) 52과
     - 교사공과 유튜브(TEACH_VID_*)·분반계획안 밴드 글(BAND_*)을 과 이름·번호로 미리 붙여 둔다 */
  var MASTER_LESSONS = null, LESSON_SEARCH = {};
  /* church_masters(관리자 기본 목록) 수정분이 바뀌면 공과 마스터 캐시를 다시 만든다 */
  function resetLessonMaster() { MASTER_LESSONS = null; LESSON_SEARCH = {}; }
  C.resetLessonMaster = resetLessonMaster;
  if (C.masters && C.masters.onChange) C.masters.onChange(resetLessonMaster);
  function lessonMaster() {
    if (MASTER_LESSONS) return MASTER_LESSONS;
    var out = [], seen = {};
    function add(div, rawTitle, courseYear, verse) {
      var baseTitle = String(rawTitle || '').trim().replace(/\s+/g, ' ');
      if (!baseTitle) return;
      var m = /^(\d+)\s*과\s*/.exec(baseTitle);
      var no = m ? m[1] : '';
      var bare = m ? baseTitle.slice(m[0].length).trim() : baseTitle;
      var val = no ? (no + '과 ' + bare) : baseTitle;
      var key = div + '|' + courseYear + '|' + no + '|' + teachKey(baseTitle);
      if (seen[key]) return;
      seen[key] = 1;
      /* 분반계획안·교사공과 기본 링크는 코드 기본 제목으로 찾고, 화면에 보여 줄 제목·암송·링크는 church_masters 수정분을 덮어쓴다 */
      var bands = bandLinksFor(courseYear, div, [baseTitle, bare, val], no);
      var baseTeach = teachUrlFor(courseYear, div, [baseTitle, bare, val], no);
      var teach = baseTeach;
      var ov = (C.masters && C.masters.lessonOverride) ? C.masters.lessonOverride(div, courseYear, no) : null;
      var showBare = (ov && ov.title) ? String(ov.title).trim() : bare;
      var showVal = no ? (no + '과 ' + showBare) : showBare;
      var showVerse = (ov && typeof ov.verse === 'string' && ov.verse) ? String(ov.verse).trim() : String(verse || '');
      if (ov && Object.prototype.hasOwnProperty.call(ov, 'teach')) teach = String(ov.teach == null ? '' : ov.teach).trim();
      out.push({
        div: div, no: no, year: courseYear, course: div === 'kinder' ? '유치부' : (courseYear === 2027 ? '초등 1과정' : '초등 2과정'),
        title: (no ? showVal : baseTitle), bare: showBare, value: showVal, verse: showVerse,
        baseTitle: baseTitle, baseBare: bare, baseVerse: String(verse || ''), baseTeach: baseTeach,
        teach: teach, bands: bands, modified: !!ov
      });
    }
    LESSONS.forEach(function (l, i) {
      if (l.kinder) add('kinder', l.kinder, 2027, VERSES_KINDER[i]);
      if (l.elem) add('elem', l.elem, 2027, VERSES_5TH[i]);
    });
    LESSONS_6TH.forEach(function (t, i) { add('elem', t, 2028, VERSES_6TH[i]); });
    MASTER_LESSONS = out;
    return out;
  }
  function lessonSearchItems(div) {
    if (LESSON_SEARCH[div]) return LESSON_SEARCH[div];
    LESSON_SEARCH[div] = lessonMaster().filter(function (e) { return e.div === div; }).map(function (e) {
      return { value: e.value, label: e.value, sub: e.course, kind: 'lesson', no: e.no, title: e.title, div: div };
    });
    return LESSON_SEARCH[div];
  }
  /* 입력한 공과 제목이 마스터 목록의 어느 과인지 찾는다 (제목 비교는 띄어쓰기·문자부호·괄호·과 번호 무시) */
  function lessonEntryFor(div, txt, no, year) {
    var raw = String(txt == null ? '' : txt).trim();
    if (!raw) return null;
    var list = lessonMaster(), k = teachKey(raw), n = Number(String(raw).match(/^\s*(\d+)\s*과/) ? String(raw).match(/^\s*(\d+)\s*과/)[1] : (no || 0)) || 0;
    var wantYear = div === 'kinder' ? 0 : (year ? ((+year) % 2 === 1 ? 2027 : 2028) : 0);
    var i, e, best = null, bestScore = 99;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.div !== div) continue;
      var ek = teachKey(e.title), eb = teachKey(e.bare), vk = teachKey(e.value);
      var sc = 99;
      if (k && (k === ek || k === eb || k === vk)) sc = 0;
      else if (k && (ek.indexOf(k) >= 0 || k.indexOf(ek) >= 0) && Math.min(ek.length, k.length) >= 3) sc = 1;
      else if (n && e.no === String(n)) sc = 2;
      if (sc < 99 && wantYear && e.year !== wantYear) sc += 0.25;   /* 같은 제목이 두 과정에 있으면 그 해 과정을 먼저 */
      if (sc < bestScore) { best = e; bestScore = sc; }
    }
    return bestScore < 99 ? best : null;
  }
  /* 제목·번호로 교사공과 유튜브 링크를 찾는다. 직접 입력한 링크(w.teachUrl)가 있으면 그쪽이 우선 */
  function teachUrlForTitle(div, title, no, year) {
    var e = lessonEntryFor(div, title, no, year);
    if (e) return e.teach || '';
    return teachUrlFor(year || 2027, div, [title], no || '');
  }
  /* 공과 제목·번호에 미리 붙여 둔 주암송 말씀 (초등부 1·2과정 각각 그 해 과정 기준, 유치부는 1년 주기)
     church_masters 에서 제목·암송을 고쳤으면 그 수정분을 돌려준다 */
  function verseForTopic(div, title, year) {
    var e = lessonEntryFor(div, title, '', year);
    return e ? (e.verse || '') : '';
  }
  /* 제목·번호로 분반계획안 밴드 글 목록을 찾는다 */
  function bandLinksForTitle(div, title, no, year) {
    var e = lessonEntryFor(div, title, no, year);
    if (e) return (e.bands || []).slice();
    return bandLinksFor(year || 2027, div, [title], no || '');
  }
  C.lessonMaster = lessonMaster;
  C.lessonSearchItems = lessonSearchItems;
  C.teachUrlForTitle = teachUrlForTitle;
  C.verseForTopic = verseForTopic;
  C.bandLinksForTitle = bandLinksForTitle;
  /* 빨간 유튜브 재생 아이콘·초록 밴드 아이콘 (글자 없이 모양만) */
  var YT_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><rect x="1" y="3" width="22" height="18" rx="5" fill="#ff0000"/><path d="M10 8.2v7.6l6.4-3.8z" fill="#fff"/></svg>';
  var BAND_ICON = '<svg viewBox="0 0 79.375 79.374" width="22" height="22" aria-hidden="true" focusable="false"><path fill="#06c755" d="M147.5 684.67c-20.294 0-36.747-16.452-36.747-36.746v-104c0-20.295 16.453-36.747 36.747-36.747h104c20.295 0 36.747 16.452 36.747 36.747v104c0 20.294-16.452 36.746-36.747 36.746z" transform="matrix(.4472 0 0 -.4472 -49.529 306.18)"/><g transform="matrix(.4472 0 0 -.4472 -49.529 306.18)"><path fill="#fff" d="M186.89 582.48c0 6.966 5.647 12.614 12.614 12.614 6.966 0 12.614-5.648 12.614-12.614s-5.648-12.613-12.614-12.613c-6.967 0-12.614 5.647-12.614 12.613m12.614-43.152c-23.832 0-43.152 19.32-43.152 43.152v58.587c0 6.325 5.127 11.452 11.452 11.452 6.324 0 11.452-5.127 11.452-11.452V582.48c0-11.183 9.065-20.248 20.248-20.248 11.182 0 20.248 9.065 20.248 20.248s-9.066 20.249-20.248 20.249c-4.77 0-9.154-1.651-12.614-4.41v9.031a27.748 27.748 0 0 0 12.614 3.013c15.399 0 27.883-12.484 27.883-27.883s-12.484-27.883-27.883-27.883c-15.4 0-27.883 12.484-27.883 27.883v58.587a3.817 3.817 0 0 1-7.635 0V582.48c0-19.616 15.902-35.517 35.518-35.517 19.615 0 35.517 15.901 35.517 35.517s-15.902 35.518-35.517 35.518c-4.443 0-8.694-.817-12.614-2.308v8.066a43.104 43.104 0 0 0 12.614 1.876c23.832 0 43.152-19.319 43.152-43.152 0-23.832-19.32-43.152-43.152-43.152m0 93.939a50.87 50.87 0 0 1-12.614-1.581v9.381c0 10.541-8.545 19.087-19.086 19.087s-19.087-8.546-19.087-19.087V582.48c0-28.048 22.738-50.786 50.787-50.786s50.786 22.738 50.786 50.786c0 28.049-22.737 50.787-50.786 50.787"/></g></svg>';
  /* 밴드 글 선택 팝오버: 최신·과거 글을 날짜·제목과 함께 보여 주고, 누르면 그 글이 열린다(폰에서는 밴드 앱) */
  var bandMenuEl = null, bandMenuBtn = null;
  function fmtBandDate(d) {
    var m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    var wd = '일월화수목금토'.charAt(new Date(+m[1], +m[2] - 1, +m[3]).getDay());
    return m[1] + '.' + m[2] + '.' + m[3] + ' (' + wd + ')';
  }
  function onBandMenuDocClick(e) {
    if (!bandMenuEl) return;
    if (bandMenuEl.contains(e.target)) return;
    if (bandMenuBtn && bandMenuBtn.contains(e.target)) return;
    closeBandMenu();
  }
  function onBandMenuKey(e) { if (e.key === 'Escape' || e.keyCode === 27) closeBandMenu(); }
  function closeBandMenu() {
    if (!bandMenuEl) return;
    var gone = bandMenuEl;
    if (window.MH) window.MH.close(gone);   /* 뒤로가기 몫으로 쌓아 둔 모달 히스토리를 정리 */
    if (gone.parentNode) gone.parentNode.removeChild(gone);
    if (bandMenuBtn) bandMenuBtn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', onBandMenuDocClick, true);
    document.removeEventListener('keydown', onBandMenuKey, false);
    window.removeEventListener('resize', closeBandMenu);
    window.removeEventListener('scroll', closeBandMenu, true);
    bandMenuEl = null; bandMenuBtn = null;
  }
  function placeBandMenu() {
    if (!bandMenuEl || !bandMenuBtn) return;
    var r = bandMenuBtn.getBoundingClientRect();
    var mw = bandMenuEl.offsetWidth, mh = bandMenuEl.offsetHeight;
    var vw = document.documentElement.clientWidth || window.innerWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    var pad = 8, gap = 6;
    var left = r.left;
    if (left + mw > vw - pad) left = r.right - mw;
    left = Math.max(pad, Math.min(left, Math.max(pad, vw - mw - pad)));
    var top = r.bottom + gap;
    if (top + mh > vh - pad) {
      var up = r.top - gap - mh;
      top = up >= pad ? up : Math.max(pad, Math.min(top, vh - mh - pad));
    }
    bandMenuEl.style.left = Math.round(left) + 'px';
    bandMenuEl.style.top = Math.round(top) + 'px';
    bandMenuEl.style.visibility = 'visible';
  }
  function openBandMenu(btn, items) {
    if (bandMenuEl && bandMenuBtn === btn) { closeBandMenu(); return; }
    closeBandMenu();
    items = (items || []).filter(function (it) { return it && /^https?:\/\//i.test(String(it.url || '')); });
    if (!items.length) return;
    var m = el('div', '', undefined, 'ch-bandmenu');
    m.setAttribute('role', 'menu');
    m.setAttribute('aria-label', '밴드 분반계획안 글 목록');
    m.appendChild(el('div', '', '밴드 분반계획안 · ' + items.length + '개', 'ch-bandmenu-h'));
    items.forEach(function (it, i) {
      var a = el('a', '', undefined, 'ch-bandmenu-i');
      a.href = it.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.setAttribute('role', 'menuitem');
      var top = el('span', '', undefined, 'ch-bandmenu-top');
      if (i === 0) top.appendChild(el('span', '', '최신', 'ch-bandmenu-new'));
      top.appendChild(el('span', '', fmtBandDate(it.date) || '지정한 링크', 'ch-bandmenu-d'));
      a.appendChild(top);
      a.appendChild(el('span', '', it.title || '분반계획안', 'ch-bandmenu-t'));
      a.onclick = function () { setTimeout(closeBandMenu, 0); };
      m.appendChild(a);
    });
    m.style.visibility = 'hidden';
    m.style.left = '0px'; m.style.top = '0px';
    document.body.appendChild(m);
    bandMenuEl = m; bandMenuBtn = btn;
    if (window.MH) window.MH.open(m, closeBandMenu);   /* 뒤로가기 → 이 메뉴만 닫힘 */
    btn.setAttribute('aria-expanded', 'true');
    placeBandMenu();
    document.addEventListener('click', onBandMenuDocClick, true);
    document.addEventListener('keydown', onBandMenuKey, false);
    window.addEventListener('resize', closeBandMenu);
    window.addEventListener('scroll', closeBandMenu, true);
  }
  C.openBandMenu = openBandMenu;
  C.closeBandMenu = closeBandMenu;
  /* 밴드 아이콘 버튼: 누르면 그 공과의 최신·과거 밴드 글을 골라 여는 메뉴가 열린다.
     items 는 [{url,date,title}] 배열이거나, 누를 때 목록을 돌려주는 함수 (공과표의 입력 칸과 연동) */
  function bandLink(items, tip) {
    var dyn = (typeof items === 'function') ? items : null;
    var arr = dyn ? null : (typeof items === 'string' ? [{ url: items }] : (items || [])).filter(function (it) { return it && /^https?:\/\//i.test(String(it.url || '')); });
    if (!dyn && !(arr && arr.length)) return null;
    var b = el('button', '', undefined, 'ch-band');
    b.type = 'button';
    b.setAttribute('aria-haspopup', 'menu');
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', tip || '분반계획안 밴드 글 선택');
    b.title = tip || '분반계획안 밴드 글 선택';
    b.innerHTML = BAND_ICON;
    b.onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      var cur = dyn ? (dyn() || []).filter(function (it) { return it && /^https?:\/\//i.test(String(it.url || '')); }) : arr;
      if (cur.length) openBandMenu(b, cur);
    };
    return b;
  }
  C.bandLink = bandLink;
  /* 주암송 (엑셀 '주암송' 시트): 2023년 열(1~4권 = 5학년 과정) → 2027년, 2024년 열(5~8권 = 6학년 과정) → 2026·2028년. 초등부 전용 */
  var VERSES_5TH = '오직 심령으로 새롭게 되어 하나님을 따라 의와 진리의 거룩함으로 지으심을 받은 새 사람을 입으라 (엡 4:23~24)|성경은 능히 너로 하여금 그리스도 예수 안에 있는 믿음으로 말미암아 구원에 이르는 지혜가 있게 하느니라 (딤후 3:15)|태초에 하나님이 천지를 창조하시니라 (창 1:1)|하나님이 자기 형상 곧 하나님의 형상대로 사람을 창조하시되 남자와 여자를 창조하시고 (창 1:27)|한 사람의 순종치 아니함으로 많은 사람이 죄인된것 같이 한 사람의 순종하심으로 많은 사람이 의인이 되리라 (롬 5:19)|내 영혼이 나의 하나님으로 인하여 즐거워하리니 이는 그가 구원의 옷으로 내게 입히시며 (사 61:10)|우리가 그리스도 안에서 그의 은혜의 풍성함을 따라 그의 피로 말미암아 구속 곧 죄사함을 받았으니 (엡 1:7)|이로 말미암아 그 때 세상은 물의 넘침으로 멸망하였으되 (벧후 3:6)|나의 인자는 네게서 떠나지 아니하며 화평케 하는 나의 언약은 옮기지 아니하리라 (사 54:10)|교만은 패망의 선봉이요 거만한 마음은 넘어짐의 앞잡이니라 (잠 16:18)|너희가 욥의 인내를 들었고 주께서 주신 결말을 보았거니와 주는 가장 자비하시고 긍휼히 여기는 자시니라 (약 5:11)|믿음으로 아브라함은 부르심을 받았을 때에 순종하여 장래 기업으로 받을 땅에 나갈쌔 갈 바를 알지 못하고 나갔으며 (히 11:8)|지혜로운 자와 동행하면 지혜를 얻고 미련한 자와 사귀면 해를 받느니라 (잠 13:20)|영혼 없는 몸이 죽은것 같이 행함이 없는 믿음은 죽은 것이니라 (약 2:26)|할 수 있거든 너희로서는 모든 사람으로 더불어 평화하라 (롬 12:18)|한 그릇 식물을 위하여 장자의 명분을 판 에서와 같이 망령된 자가 있을까 두려워하라 (히 12:16)|기도를 항상 힘쓰고 기도에 감사함으로 깨어 있으라 (골 4:2)|애매히 고난을 받아도 하나님을 생각함으로 슬픔을 참으면 이는 아름다우나 (벧전 2:19)|서로 용납하여 피차 용서하되 주께서 너희를 용서하신 것과 같이 너희도 그리하고 (골 3:13)|네가 어디로 가든지 네 하나님 여호와가 너와 함께 하느니라 하시니라 (수 1:9)|주의 손에 권세와 능력이 있사오니 능히 막을 사람이 없나이다 (대하 20:6)|내가 피를 볼 때에 너희를 넘어가리니 재앙이 너희에게 내려 멸하지 아니하리라 (출 12:13)|너희는 두려워 말고 가만히 서서 여호와께서 오늘날 너희를 위하여 행하시는 구원을 보라 (출 14:13)|사람이 떡으로만 살 것이 아니요 하나님의 입으로 나오는 모든 말씀으로 살 것이라 하였느니라 하시니 (마 4:4)|그러므로 율법의 행위로 그의 앞에 의롭다 하심을 얻을 육체가 없나니 율법으로는 죄를 깨달음이니라 (롬 3:20)|이는 저희가 하나님의 진리를 거짓 것으로 바꾸어 피조물을 조물주보다 더 경배하고 섬김이라 (롬 1:25)|하나님은 즐겨 내는 자를 사랑하시느니라 (고후 9:7)|오직 그리스도는 죄를 위하여 한 영원한 제사를 드리시고 하나님 우편에 앉으사 (히 10:12)|오직 나의 의인은 믿음으로 말미암아 살리라 또한 뒤로 물러가면 내 마음이 저를 기뻐하지 아니하리라 하셨느니라 (히 10:38)|모세가 광야에서 뱀을 든 것같이 인자도 들려야 하리니 이는 저를 믿는 자마다 영생을 얻게 하려 하심이니라 (요 3:14~15)|내가 네게 명한 것이 아니냐 마음을 강하게 하고 담대히 하라 두려워 말며 놀라지 말라 (수 1:9)|네가 보거니와 믿음이 그의 행함과 함께 일하고 행함으로 믿음이 온전케 되었느니라 (약 2:22)|믿음으로 칠 일 동안 여리고를 두루 다니매 성이 무너졌으며 (히 11:30)|자기의 죄를 숨기는 자는 형통치 못하나 죄를 자복하고 버리는 자는 불쌍히 여김을 받으리라 (잠 28:13)|그러나 이 모든 일에 우리를 사랑하시는 이로 말미암아 우리가 넉넉히 이기느니라 (롬 8:37)|내가 곧 길이요 진리요 생명이니 나로 말미암지 않고는 아버지께로 올 자가 없느니라 (요 14:6)|너희 섬길 자를 오늘날 택하라 오직 나와 내 집은 여호와를 섬기겠노라 (수 24:15)|여호와께서 사사를 세우사 노략하는 자의 손에서 그들을 건져내게 하셨으나 (삿 2:16)|너희도 그들 중에 있어 예수 그리스도의 것으로 부르심을 입은 자니라 (롬 1:6)|오직 여호와를 앙망하는 자는 새 힘을 얻으리니 독수리의 날개치며 올라감 같을 것이요 달음박질하여도 곤비치 아니하겠고 걸어가도 피곤치 아니하리로다 (사 40:31)|어머니의 백성이 나의 백성이 되고 어머니의 하나님이 나의 하나님이 되시리니 (룻 1:16)|사무엘이 가로되 말씀하옵소서 주의 종이 듣겠나이다 (삼상 3:10)|순종이 제사보다 낫고 듣는것이 수양의 기름보다 나으니 (삼상 15:22)|우리의 도움은 천지를 지으신 여호와의 이름에 있도다 (시 124:8)|요나단은 다윗을 자기 생명같이 사랑하여 (삼상 18:3)|아무에게도 악으로 악을 갚지 말고 모든 사람 앞에서 선한 일을 도모하라 (롬 12:17)|내가 이새의 아들 다윗을 만나니 내 마음에 합한 사람이라 내 뜻을 다 이루게 하리라 하시더니 (행 13:22)|보라 아버지께서 어떠한 사랑을 우리에게 주사 하나님의 자녀라 일컬음을 얻게 하셨는고 (요일 3:1)|여호와를 경외하는 것이 지혜의 근본이요 거룩하신 자를 아는 것이 명철이니라 (잠 9:10)|너희도 성령 안에서 하나님의 거하실 처소가 되기 위하여 예수 안에서 함께 지어져 가느니라 (엡 2:22)|왕이 만일 오늘날 이 백성의 종이 되어 저희를 섬기고 좋은 말로 대답하여 이르시면 저희가 영영히 왕의 종이 되리이다 (왕상 12:7)|새 계명을 너희에게 주노니 서로 사랑하라 내가 너희를 사랑한 것 같이 너희도 서로 사랑하라 (요 13:34)'.split('|');
  var VERSES_6TH = '오직 심령으로 새롭게 되어 하나님을 따라 의와 진리의 거룩함으로 지으심을 받은 새 사람을 입으라 (엡 4:23~24)|내가 과연 너희를 버리지 아니하고 과연 너희를 떠나지 아니하리라 하셨느니라 (히 13:5)|오직 여호와는 참 하나님이시요 사시는 하나님이시요 영원한 왕이시라 (렘 10:10)|여호와와 그 능력을 구할지어다 그 얼굴을 항상 구할지어다 (시 105:4)|선지자의 이름으로 선지자를 영접하는 자는 선지자의 상을 받을 것이요 (마 10:41)|성경에 이르되 누구든지 저를 믿는 자는 부끄러움을 당하지 아니하리라 하니 (롬 10:11)|삼가 모든 탐심을 물리치라 사람의 생명이 그 소유의 넉넉한 데 있지 아니하니라 (눅 12:15)|하나님께로서 나신 자가 저를 지키시매 악한 자가 저를 만지지도 못하느니라 (요일 5:18)|아름답도다 좋은 소식을 전하는 자들의 발이여 (롬 10:15)|너는 말씀을 전파하라 때를 얻든지 못 얻든지 항상 힘쓰라 (딤후 4:2)|만일 우리가 우리 죄를 자백하면 저는 미쁘시고 의로우사 우리 죄를 사하시며 (요일 1:9)|히스기야가 그 조상 다윗의 모든 행위와 같이 여호와 보시기에 정직히 행하여 (왕하 18:3)|이 성경이 곧 내게 대하여 증거하는 것이로다 (요 5:39)|내가 주께 범죄치 아니하려 하여 주의 말씀을 내 마음에 두었나이다 (시 119:11)|내가 너를 누구에게 보내든지 너는 가며 내가 네게 무엇을 명하든지 너는 말할지니라 (렘 1:7)|오직 너희를 대하여 오래 참으사 아무도 멸망치 않고 다 회개하기에 이르기를 원하시느니라 (벧후 3:9)|하나님이여 내 마음이 확정되었고 내 마음이 확정 되었사오니 (시 57:7)|그리 아니하실지라도 왕이여 우리가 왕의 신들을 섬기지도 아니하고 왕의 세우신 금 신상에게 절하지도 아니할 줄을 아옵소서 (단 3:18)|여호와는 지식의 하나님이시라 행동을 달아보시느니라 (삼상 2:3)|주는 미쁘사 너희를 굳게 하시고 악한 자에게서 지키시리라 (살후 3:3)|여호와께서 우리를 위하여 대사를 행하셨으니 우리는 기쁘도다 (시 126:3)|금 곧 많은 정금보다 더 사모할 것이며 꿀과 송이 꿀보다 더 달도다 (시 19:10)|마음을 같이하여 같은 사랑을 가지고 뜻을 합하며 한 마음을 품어 (빌 2:2)|그러므로 너희 담대함을 버리지 말라 이것이 큰 상을 얻느니라 (히 10:35)|아들을 낳으리니 이름을 예수라 하라 이는 그가 자기 백성을 저희 죄에서 구원할 자이심이라 하니라 (마 1:21)|예수는 그 지혜와 그 키가 자라가며 하나님과 사람에게 더 사랑스러워 가시더라 (눅 2:52)|이같이 너희 빛을 사람 앞에 비취게 하여 저희로 너희 착한 행실을 보고 하늘에 계신 너희 아버지께 영광을 돌리게 하라 (마 5:16)|이튿날 요한이 예수께서 자기에게 나아오심을 보고 가로되 보라 세상 죄를 지고 가는 하나님의 어린 양이로다 (요 1:29)|구원의 투구와 성령의 검 곧 하나님의 말씀을 가지라 (엡 6:17)|새벽 오히려 미명에 예수께서 일어나 나가 한적한 곳으로 가사 거기서 기도하시더니 (막 1:35)|사람이 나를 섬기려면 나를 따르라 나 있는 곳에 나를 섬기는 자도 거기 있으리니 사람이 나를 섬기면 내 아버지께서 저를 귀히 여기시리라 (요 12:26)|예수께서 이르시되 나의 양식은 나를 보내신 이의 뜻을 행하며 그의 일을 온전히 이루는 이것이니라 (요 4:34)|예수께서 가라사대 내 말이 네가 믿으면 하나님의 영광을 보리라 하지 아니하였느냐 하신대 (요 11:40)|예수께서 가라사대 내가 곧 생명의 떡이니 내게 오는 자는 결코 주리지 아니할 터이요 (요 6:35)|나의 구하는 것은 너희 재물이 아니요 오직 너희니라 (고후 12:14)|무엇보다도 열심으로 서로 사랑할찌니 사랑은 허다한 죄를 덮느니라 (벧전 4:8)|모든 눈물을 그 눈에서 씻기시매 다시 사망이 없고 애통하는 것이나 곡하는 것이나 아픈 것이 다시 있지 아니하리니 (계 21:4)|온 율범은 네 이웃 사랑하기를 네 몸 같이 하라하신 한 말씀에 이루었나니 (갈 5:14)|이 잔을 내게서 옮기시옵소서 그러나 나의 원대로 마옵시고 아버지의 원대로 하옵소서 하시고 (막 14:36)|다 이루었다 하시고 머리를 숙이시고 영혼이 돌아가시니라 (요 19:30)|하나님이 주를 다시 살리셨고 또한 그의 권능으로 우리를 다시 살리시리라 (고전 6:14)|그 때에 사람들이 인자가 구름을 타고 능력과 큰 영광으로 오는 것을 보리라 (눅 21:27)|나는 포도나무요 너희는 가지니 저가 내 안에, 내가 저 안에 있으면 이 사람은 과실을 많이 맺나니 나를 떠나서는 너희가 아무것도 할 수 없음이라 (요 15:5)|하나님이 전도할 문을 우리에게 열어 주사 그리스도의 비밀을 말하게 하시기를 구하라 (골 4:3)|너희 마음에 그리스도를 주로 삼아 거룩하게 하고 너희 속에 있는 소망에 관한 이유를 묻는 자에게는 대답할 것을 항상 예비하되 온유와 두려움으로 하고 (벧전 3:15)|나의 나 된 것은 하나님의 은혜로 된 것이니 (고전 15:10)|저는 자기를 경외하는 자의 소원을 이루시며 또 저희 부르짖음을 들으사 구원하시리로다 (시 145:19)|생명의 말씀을 밝혀 나의 달음질도 헛되지 아니하고 수고도 헛되지 아니함으로 그리스도의 날에 나로 자랑할 것이 있게 하려 함이라 (빌 2:16)|또 네가 어려서부터 성경을 알았나니 성경은 능히 너로 하여금 그리스도 예수 안에 있는 믿음으로 말미암아 구원에 이르는 지혜가 있게 하느니라 (딤후 3:15)|만일 우리가 성령으로 살면 또한 성령으로 행할지니 (갈 5:25)|다시 밤이 없겠고 등불과 햇빛이 쓸데 없으니 이는 주 하나님이 저희에게 비취심이라 저희가 세세토록 왕 노릇하리로다 (계 22:5)|새 계명을 너희에게 주노니 서로 사랑하라 내가 너희를 사랑한 것 같이 너희도 서로 사랑하라 (요 13:34)'.split('|');
  /* 유치부 주암송 52과 (2026ver. 유치부 암송카드 001~052과, 2024~2027 공통 1년 주기)
     카드의 "말씀 (책 장 절)"을 초등부 VERSES_5TH와 같은 축약형 "(잠 17:17)" 표기로 옮겼다.
     카드 055.jpg=52과 까지 004.jpg(1과)~055.jpg(52과)를 모두 확인해 옮김 */
  var VERSES_KINDER = '친구는 사랑이 끊이지 아니하고 (잠 17:17)|나는 주의 말씀을 지키리라 (시 119:57)|아무 사람도 보지 못하였고 또 볼 수 없는 자시니 (딤전 6:16)|우리가 사랑함은 그가 먼저 우리를 사랑하셨음이라 (요일 4:19)|평생에 자기 옆에 두고 읽어서 (신 17:19)|빛이 있으라 하시매 빛이 있었고 (창 1:3)|여호와의 말씀으로 하늘이 지음이 되었으며 (시 33:6)|하나님이 모든 것을 지으시되 때를 따라 아름답게 하셨고 (전 3:11)|하늘의 궁창에 광명이 있어 주야를 나뉘게 하라 (창 1:14)|땅 위 하늘의 궁창에는 새가 날으라 (창 1:20)|바다와 그 가운데 모든 것을 지으시고 (느 9:6)|하나님이 가라사대 땅은 생물을 그 종류대로 내되 (창 1:24)|여호와 하나님이 흙으로 사람을 지으시고 (창 2:7)|여호와 하나님이 동방의 에덴에 동산을 창설하시고 (창 2:8)|너와 네 온 집은 방주로 들어가라 (창 7:1)|마음의 생각이 교만한 자들을 흩으셨고 (눅 1:51)|아브람이 여호와의 말씀을 좇아 갔고 (창 12:4)|아브라함은 시험을 받을 때에 믿음으로 이삭을 드렸으니 (히 11:17)|네가 어디로 가든지 너를 지키며 (창 28:15)|애굽 왕 바로 앞에서 은총과 지혜를 주시매 (행 7:10)|그 이름을 모세라 하여 가로되 이는 내가 그를 물에서 건져 내었음이라 (출 2:10)|내 손을 애굽에 더하여 여러 큰 재앙을 내리고 (출 7:4)|바다 가운데 육지로 행하고 물은 그들의 좌우에 벽이 되니 (출 14:22)|너와 함께 하였으므로 네게 부족함이 없었느니라 (신 2:7)|오직 나와 내 집은 여호와를 섬기겠노라 (수 24:15)|믿음으로 칠 일 동안 여리고를 두루 다니매 성이 무너졌으며 (히 11:30)|큰 용사여 여호와께서 너와 함께 계시도다 (삿 6:12)|하나님이여 구하옵나니 이번만 나로 강하게 하사 (삿 16:28)|순종이 제사보다 낫고 (삼상 15:22)|여호와의 구원하심이 칼과 창에 있지 아니함을 이 무리로 알게 하리라 (삼상 17:47)|요나단이 그를 자기 생명같이 사랑하니라 (삼상 18:1)|솔로몬이 이것을 구하매 그 말씀이 주의 마음에 맞은지라 (왕상 3:10)|나는 여호와의 이름을 부르리니 (왕상 18:24)|하루에 세 번씩 무릎을 꿇고 기도하며 (단 6:10)|환난 날에 나를 부르라 내가 너를 건지리니 (시 50:15)|아들을 낳으리니 이름을 예수라 하라 (마 1:21)|예수는 그 지혜와 그 키가 자라가며 하나님과 사람에게 더 사랑스러워 가시더라 (눅 2:52)|이는 내 사랑하는 아들이요 내 기뻐하는 자라 (마 3:17)|어린 아이들을 안고 저희 위에 안수하시고 축복하시니라 (막 10:16)|그 영광을 나타내시매 제자들이 그를 믿으니라 (요 2:11)|백성 중에 모든 병과 모든 약한 것을 고치시니 (마 4:23)|이에 거두니 보리떡 다섯 개로 먹고 남은 조각이 열 두 바구니에 찼더라 (요 6:13)|저가 뉘기에 바람과 바다라도 순종하는고 (막 4:41)|큰 소리로 나사로야 나오라 부르시니 (요 11:43)|내가 잃었다가 다시 얻었노라 하니 저희가 즐거워하더라 (눅 15:24)|급히 내려와 즐거워하며 영접하거늘 (눅 19:6)|내가 너희를 사랑한것 같이 너희도 서로 사랑하라 (요 13:34)|많은 고난을 받고 멸시를 당하리라 (막 9:12)|너희에게 평강이 있을지어다 (요 20:19)|내가 진실로 속히 오리라 (계 22:20)|다시 밤이 없겠고 등불과 햇빛이 쓸데없으니 (계 22:5)|너희는 감사하는 자가 되라 (골 3:15)'.split('|');
  C.VERSES_KINDER = VERSES_KINDER;
  /* 월암송 (엑셀 '월암송' 시트): 1월~12월. 2023년 열 → 2027년, 2024년 열 → 2026·2028년. 초등부 전용 */
  var MONTH_5TH = '태초에 말씀이 계시니라 이 말씀이 하나님과 함께 계셨으니 이 말씀은 곧 하나님이시니라 그가 태초에 하나님과 함께 계셨고 만물이 그로 말미암아 지은 바 되었으니 지은 것이 하나도 그가 없이는 된 것이 없느니라 그 안에 생명이 있었으니 이 생명은 사람들의 빛이라 (요 1:1-4)|내가 이르기를 내 허물을 여호와께 자복하리라 하고 주께 내 죄를 아뢰고 내 죄악을 숨기지 아니하였더니 곧 주께서 내 죄의 악을 사하셨나이다(셀라) 이로 인하여 무릇 경건한 자는 주를 만날 기회를 타서 주께 기도할지라 진실로 홍수가 범람할지라도 저에게 미치지 못하리이다 주는 나의 은신처이오니 환난에서 나를 보호하시고 구원의 노래로 나를 에우시리이다(셀라) (시 32:5-7)|복 있는 사람은 악인의 꾀를 좇지 아니하며 죄인의 길에 서지 아니하며 오만한 자의 자리에 앉지 아니하고 오직 여호와의 율법을 즐거워하여 그 율법을 주야로 묵상하는 자로다 저는 시냇가에 심은 나무가 시절을 좇아 과실을 맺으며 그 잎사귀가 마르지 아니함 같으니 그 행사가 다 형통하리로다 (시 1:1-3)|내 형제들아 너희가 여러 가지 시험을 만나거든 온전히 기쁘게 여기라 이는 너희 믿음의 시련이 인내를 만들어 내는 줄 너희가 앎이라 인내를 온전히 이루라 이는 너희로 온전하고 구비하여 조금도 부족함이 없게 하려 함이라 너희 중에 누구든지 지혜가 부족하거든 모든 사람에게 후히 주시고 꾸짖지 아니하시는 하나님께 구하라 그리하면 주시리라 (약 1:2-5)|여호와 앞에 잠잠하고 참아 기다리라 자기 길이 형통하며 악한 꾀를 이루는 자를 인하여 불평하여 말지어다 분을 그치고 노를 버리라 불평하여 말라 행악에 치우칠 뿐이라 대저 행악하는 자는 끊어질 것이나 여호와를 기대하는 자는 땅을 차지하리로다 (시 37:7-9)|애매히 고난을 받아도 하나님을 생각함으로 슬픔을 참으면 이는 아름다우나 죄가 있어 매를 맞고 참으면 무슨 칭찬이 있으리요 오직 선을 행함으로 고난을 받고 참으면 이는 하나님 앞에 아름다우니라 이를 위하여 너희가 부르심을 입었으니 그리스도도 너희를 위하여 고난을 받으사 너희에게 본을 끼쳐 그 자취를 따라오게 하려 하셨느니라 (벧전 2:19-21)|너희는 다 빛의 아들이요 낮의 아들이라 우리가 밤이나 어두움에 속하지 아니하나니 그러므로 우리는 다른 이들과 같이 자지 말고 오직 깨어 근신할지라 자는 자들은 밤에 자고 취하는 자들은 밤에 취하되 우리는 낮에 속하였으니 근신하여 믿음과 사랑의 흉배를 붙이고 구원의 소망의 투구를 쓰자 (살전 5:5-8)|인자와 진리로 네게서 떠나지 않게 하고 그것을 네 목에 매며 네 마음판에 새기라 그리하면 네가 하나님과 사람 앞에서 은총과 귀중히 여김을 받으리라 너는 마음을 다하여 여호와를 의뢰하고 네 명철을 의지하지 말라 너는 범사에 그를 인정하라 그리하면 네 길을 지도하시리라 (잠 3:3-6)|하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 이는 저를 믿는 자마다 멸망치 않고 영생을 얻게 하려 하심이니라 하나님이 그 아들을 세상에 보내신 것은 세상을 심판하려 하심이 아니요 저로 말미암아 세상이 구원을 받게 하려 하심이라 저를 믿는 자는 심판을 받지 아니하는 것이요 믿지 아니하는 자는 하나님의 독생자의 이름을 믿지 아니하므로 벌써 심판을 받은 것이니라 (요 3:16-18)|주 안에서 항상 기뻐하라 내가 다시 말하노니 기뻐하라 너희 관용을 모든 사람에게 알게 하라 주께서 가까우시니라 아무 것도 염려하지 말고 오직 모든 일에 기도와 간구로, 너희구할 것을 감사함으로 하나님께 아뢰라 그리하면 모든 지각에 뛰어난 하나님의 평강이 그리스도 예수 안에서 너희 마음과 생각을 지키시리라 (빌 4:4-7)|다윗이 블레셋 사람에게 이르되 너는 칼과 창과 단창으로 내게 오거니와 나는 만군의 여호와의 이름 곧 네가 모욕하는 이스라엘 군대의 하나님의 이름으로 네게 가노라 또 여호와의 구원하심이 칼과 창에 있지 아니함을 이 무리로 알게 하리라 전쟁은 여호와께 속한 것인즉 그가 너희를 우리 손에 붙이시리라 (삼상 17:45,47)|오직 저만 나의 반석이시요 나의 구원이시요 나의 산성이시니 내가 요동치 아니하리로다 나의 구원과 영광이 하나님께 있음이여 내 힘의 반석과 피난처도 하나님께 있도다 백성들아 시시로 저를 의지하고 그 앞에 마음을 토하라 하나님은 우리의 피난처시로다(셀라) (시 62:6-8)'.split('|');
  var MONTH_6TH = '또 네가 어려서부터 성경을 알았나니 성경은 능히 너로 하여금 그리스도 예수 안에 있는 믿음으로 말미암아 구원에 이르는 지혜가 있게 하느니라 모든 성경은 하나님의 감동으로 된 것으로 교훈과 책망과 바르게 함과 의로 교육하기에 유익하니 이는 하나님의 사람으로 온전케 하며 모든 선한 일을 행하기에 온전케 하려 함이니라 (딤후 3:15-17)|그는 보이지 아니하시는 하나님의 형상이요 모든 창조물보다 먼저 나신 자니 만물이 그에게 창조되되 하늘과 땅에서 보이는 것들과 보이지 않는 것들과 혹은 보좌들이나 주관들이나 정사들이나 권세들이나 만물이 다 그로 말미암고 그를 위하여 창조되었고 또한 그가 만물보다 먼저 계시고 만물이 그 안에 함께 섰느니라 (골 1:15-17)|이와 같이 성령도 우리 연약함을 도우시나니 우리가 마땅히 빌 바를 알지 못하나 오직 성령이 말할 수 없는 탄식으로 우리를 위하여 친히 간구하시느니라 마음을 감찰하시는 이가 성령의 생각을 아시나니 이는 성령이 하나님의 뜻대로 성도를 위하여 간구하심이니라 우리가 알거니와 하나님을 사랑하는 자 곧 그 뜻대로 부르심을 입은 자들에게는 모든 것이 합력하여 선을 이루느니라 (롬 8:26-28)|우리로 하여금 빛 가운데서 성도의 기업의 부분을 얻기에 합당하게 하신 아버지께 감사하게 하시기를 원하노라 그가 우리를 흑암의 권세에서 건져내사 그의 사랑의 아들의 나라로 옮기셨으니 그 아들 안에서 우리가 구속 곧 죄 사함을 얻었도다 (골 1:12-14)|하나님이 그들로 하여금 이 비밀의 영광이 이방인 가운데 어떻게 풍성한 것을 알게 하려 하심이라 이 비밀은 너희 안에 계신 그리스도시니 곧 영광의 소망이니라 우리가 그를 전파하여 각 사람을 권하고 모든 지혜로 각 사람을 가르침은 각 사람을 그리스도 안에서 완전한 자로 세우려 함이니 (골 1:27-28)|아내들아 남편에게 복종하라 이는 주 안에서 마땅하니라 남편들아 아내를 사랑하며 괴롭게 하지 말라 자녀들아 모든 일에 부모에게 순종하라 이는 주 안에서 기쁘게 하는 것이니라 아비들아 너희 자녀를 격노케 말찌니 낙심할까 함이라 (골 3:18-21)|주 안에서 항상 기뻐하라 내가 다시 말하노니 기뻐하라 너희 관용을 모든 사람에게 알게 하라 주께서 가까우시니라 아무 것도 염려하지 말고 오직 모든 일에 기도와 간구로, 너희 구할 것을 감사함으로 하나님께 아뢰라 그리하면 모든 지각에 뛰어난 하나님의 평강이 그리스도 예수 안에서 너희 마음과 생각을 지키시리라 (빌 4:4-7)|우리 중에 누구든지 자기를 위하여 사는 자가 없고 자기를 위하여 죽는 자도 없도다 우리가 살아도 주를 위하여 살고 죽어도 주를 위하여 죽나니 그러므로 사나 죽으나 우리가 주의 것이로라 이를 위하여 그리스도께서 죽었다가 다시 살으셨으니 곧 죽은 자와 산 자의 주가 되려 하심이니라 (롬 14:7-9)|만물의 마지막이 가까웠으니 그러므로 너희는 정신을 차리고 근신하여 기도하라 무엇보다도 열심으로 서로 사랑할지니 사랑은 허다한 죄를 덮느니라 서로 대접하기를 원망 없이 하고 각각 은사를 받은 대로 하나님의 각양 은혜를 맡은 선한 청지기 같이 서로 봉사하라 (베드로전서 4:7-10)|오직 성령의 열매는 사랑과 희락과 화평과 오래 참음과 자비와 양선과 충성과 온유와 절제니 이같은 것을 금지할 법이 없느니라 그리스도 예수의 사람들은 육체와 함께 그 정과 욕심을 십자가에 못 박았느니라 만일 우리가 성령으로 살면 또한 성령으로 행할지니 헛된 영광을 구하여 서로 격동하고 서로 투기하지 말지니라 (갈 5:22-26)|하나님의 날이 임하기를 바라보고 간절히 사모하라 그 날에 하늘이 불에 타서 풀어지고 체질이 뜨거운 불에 녹아지려니와 우리는 그의 약속대로 의의 거하는 바 새 하늘과 새 땅을 바라보도다 그러므로 사랑하는 자들아 너희가 이것을 바라보나니 주 앞에서 점도 없고 흠도 없이 평강 가운데서 나타나기를 힘쓰라 (베드로후서 3:12-14)|그리스도의 평강이 너희 마음을 주장하게 하라 평강을 위하여 너희가 한 몸으로 부르심을 받았나니 또한 너희는 감사하는 자가 되라 그리스도의 말씀이 너희 속에 풍성히 거하여 모든 지혜로 피차 가르치며 권면하고 시와 찬미와 신령한 노래를 부르며 마음에 감사함으로 하나님을 찬양하고 또 무엇을 하든지 말에나 일에나 다 주 예수의 이름으로 하고 그를 힘입어 하나님 아버지께 감사하라 (골 3:15-17)'.split('|');
  /* 2027년 초등부 「노래로 외우는 성경」 3주 순환 곡 순서: 버전2 11~20번(10곡=30주) → 버전3 1~7번(7곡=21주) → 버전3 8번(1주) = 52주 */
  var SONGS_2027 = [
    ['2-11 내가 증거하노니', 'https://youtu.be/XBL15m0JiQ4'],
    ['2-12 너희는 여호와의 책을', 'https://youtu.be/thIm9Kvk6fo'],
    ['2-13 이같이 너희 빛을', 'https://youtu.be/NeX2B0OpbCk'],
    ['2-14 산을 넘는 발', 'https://youtu.be/qzQuQ2eWtJQ'],
    ['2-15 태초에 말씀이 계시니라', 'https://youtu.be/Zazjof9FxN0'],
    ['2-16 너희중에 누구든지', 'https://youtu.be/3vJavhOn1gw'],
    ['2-17 고운 것도 거짓되고', 'https://youtu.be/0-s2Hjuh3pg'],
    ['2-18 네가 의로운 들', 'https://youtu.be/dYTEfOyL92Y'],
    ['2-19 너희는 귀를 기울이고', 'https://youtu.be/-B6RukdCymQ'],
    ['2-20 그러므로 믿음은', 'https://youtu.be/Qye6wntscrc'],
    ['3-1 아무것도 염려하지 말고', 'https://youtu.be/Odbq3E-PDHs'],
    ['3-2 두려워 말라 너희가 과연', 'https://youtu.be/TeP6Hv8KEHc'],
    ['3-3 이 모든 일에 전심전력하여', 'https://youtu.be/_YTFyHbXr_0'],
    ['3-4 너희가 믿음에 있는가', 'https://youtu.be/95tquP8MHmY'],
    ['3-5 우리가 그리스도 안에서', 'https://youtu.be/8CljbfW0vJE'],
    ['3-6 네가 좀더 자자', 'https://youtu.be/uQ4MI75GwGo'],
    ['3-7 네가 혹시 심중에 이르기를', 'https://youtu.be/8BPdEdEIBvI'],
    ['3-8 그 날에 많은 사람이', 'https://youtu.be/Ov9-w4GsVks']
  ];
  /* 주차(0부터) → 곡 제목+링크. 한 곡당 3주: ' 1' → ' 2' → ' 발표' */
  function songFor(i) {
    var s = SONGS_2027[Math.floor(i / 3)];
    if (!s) return null;
    var k = i % 3;
    return { code: String(s[0]).split(' ')[0], base: s[0], title: s[0] + (k === 0 ? ' 1' : k === 1 ? ' 2' : ' 발표'), url: s[1], k: k };
  }
  /* church_masters 에서 관리자가 고친 찬율·성경노래 제목이 있으면 그 제목으로 바꿔 준다 (없으면 코드 기본값 그대로) */
  function masterHymnTitle(s) {
    var str = String(s || ''), m = /^(\d+)장\s+(.+)$/.exec(str);
    if (!m || !C.masters || !C.masters.hymnOverrideTitle) return str;
    var t = C.masters.hymnOverrideTitle(+m[1]);
    return t == null ? str : (m[1] + '장 ' + t);
  }
  function masterSongTitle(sg) {
    if (!sg) return '';
    var base = sg.base || '';
    if (C.masters && C.masters.songOverrideTitle) {
      var t = C.masters.songOverrideTitle(sg.code);
      if (t != null) base = sg.code + ' ' + t;
    }
    var k = sg.k == null ? 0 : sg.k;
    return base + (k === 0 ? ' 1' : k === 1 ? ' 2' : ' 발표');
  }
  /* 그 주일이 속한 달(1월~12월)의 월암송. 과가 없는 53번째 주일에도 달 기준으로 나옴 (초등부 전용)
     초등부는 2년 주기: 홀수 해 = 1과정(5학년) 월암송, 짝수 해 = 2과정(6학년) 월암송 */
  function monthVerseFor(sundayKey) {
    var y = +sundayKey.slice(0, 4);
    if (!(y > 0)) return '';
    var arr = (y % 2 === 1) ? MONTH_5TH : MONTH_6TH;
    return arr[+sundayKey.slice(5, 7) - 1] || '';
  }
  C.monthVerseFor = monthVerseFor;
  /* 그 해 첫 일요일이 1과, 이후 매 주일이 2~52과 (53번째 주일은 해당 과 없음)
     유치부는 1년 주기(매년 같은 52과), 초등부는 2년 주기(홀수 해=1과정, 짝수 해=2과정)로 모든 해에 순환 적용.
     divv='kinder' 이면 유치부 기본값(1년 주기 주암송 VERSES_KINDER)을 verse 로 돌려준다 (생략·기본은 초등부).
     관리자 기본 목록(church_masters)의 공과·암송·찬율 제목 수정분(C.masters)은 코드 기본값 위에 덮어쓴다. */
  function lessonFor(sundayKey, divv) {
    var y = +sundayKey.slice(0, 4), f = new Date(y, 0, 1);
    if (!(y > 0)) return null;
    f.setDate(1 + (7 - f.getDay()) % 7);
    var i = Math.round((parse(sundayKey) - f) / 604800000);
    if (i < 0 || i >= LESSONS.length) return null;
    var odd = y % 2 === 1, sg = songFor(i), isKinder = divv === 'kinder';
    var no = String(i + 1), courseYear = odd ? 2027 : 2028;
    var humn = (odd ? HYMNS_5TH[i] : HYMNS_6TH[i]) || '';
    var verse = isKinder ? (VERSES_KINDER[i] || '') : ((odd ? VERSES_5TH[i] : VERSES_6TH[i]) || '');
    var elemVerse = (odd ? VERSES_5TH[i] : VERSES_6TH[i]) || '';
    var kinder = LESSONS[i].kinder || '', elem = odd ? LESSONS[i].elem : LESSONS_6TH[i];
    if (C.masters && C.masters.lessonOverride) {
      var kov = C.masters.lessonOverride('kinder', 2027, no);
      if (kov) {
        if (kov.title) kinder = no + '과 ' + String(kov.title).trim();
        if (isKinder && kov.verse) verse = String(kov.verse).trim();
      }
      var eov = C.masters.lessonOverride('elem', courseYear, no);
      if (eov) {
        if (eov.title) elem = no + '과 ' + String(eov.title).trim();
        if (!isKinder && eov.verse) verse = String(eov.verse).trim();
        if (eov.verse) elemVerse = String(eov.verse).trim();
      }
    }
    return {
      no: no,
      kinder: kinder,
      elem: elem,
      hymn: masterHymnTitle(humn),
      hymnUrl: (odd ? HYMN_URLS_5TH[i] : HYMN_URLS_6TH[i]) || '',
      verse: verse,
      elemVerse: elemVerse,
      kinderVerse: VERSES_KINDER[i] || '',
      monthVerse: monthVerseFor(sundayKey),
      song: odd && sg ? masterSongTitle(sg) : '',
      songUrl: odd && sg ? sg.url : ''
    };
  }
  /* 저장된 유튜브 링크를 새 탭에서 여는 표시: 글자 없이 빨간 유튜브 재생 아이콘만 */
  function ytLink(url, tip) {
    url = String(url || '').trim();
    if (!/^https?:\/\//i.test(url)) return null;
    var a = el('a', '', undefined, 'ch-yt');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.title = tip || '유튜브에서 열기 (새 탭)';
    a.setAttribute('aria-label', tip || '유튜브에서 열기 (새 탭)');
    a.innerHTML = YT_ICON;
    return a;
  }
  C.ytLink = ytLink;
  C.lessonFor = lessonFor;
  /* 그 주일의 과 번호: lessonFor가 아는 해(2026~2028)는 그 번호, 그 밖의 해도 '첫 일요일=1과' 규칙으로 센다 */
  function lessonNoFor(sundayKey) {
    var ls = lessonFor(sundayKey);
    if (ls && ls.no) return ls.no;
    var y = +sundayKey.slice(0, 4), f = new Date(y, 0, 1);
    f.setDate(1 + (7 - f.getDay()) % 7);
    var i = Math.round((parse(sundayKey) - f) / 604800000);
    return (i >= 0 && i < 52) ? String(i + 1) : '';
  }
  C.lessonNoFor = lessonNoFor;
  /* 공과 제목 앞에 'N과'가 없으면 과 번호를 붙인다 (저장값·직접 쓴 제목에 과 번호가 빠졌을 때) */
  function withLessonNo(title, no) {
    title = String(title || '').trim();
    if (!title) return '';
    var n = String(no == null ? '' : no).replace(/\D/g, '');
    if (!n) return title;
    if (/^\s*\d+\s*과/.test(title)) return title;
    return n + '과 ' + title;
  }
  C.withLessonNo = withLessonNo;
  /* 제목 앞의 번호(1과·134장·2-11)를 뗀 나머지 — 번호가 붙기 전에 저장된 값과 비교할 때 쓴다 */
  function bareTitle(s) {
    var m = String(s || '').match(/^(\d+-\d+|\d[\d,]*(?:과|장))\s+([\s\S]+)$/);
    return m ? m[2] : String(s || '');
  }
  /* 저장된 값이 번호 없는 예전 기본 제목이면 지금 기본 제목을 쓴다 (직접 고친 값은 그대로 둔다) */
  function keepDef(saved, def) {
    var s = String(saved || ''), d = String(def || '');
    if (!s) return d;
    if (!d) return s;
    /* 띄어쓰기 칸 수만 다른 저장값(예: '물고기 뱃속의     요나')도 같은 제목으로 보고 번호 붙은 기본 제목을 쓴다 */
    var sq = s.replace(/\s+/g, ''), nq = d.replace(/\s+/g, ''), bq = bareTitle(d).replace(/\s+/g, '');
    return (sq === nq || sq === bq) ? d : s;
  }
  C.keepDef = keepDef;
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
    var DIVKEY = DIVS[div] ? div : 'elem';
    var D = DIVS[div] || DIVS.elem, PATH = 'church_week_' + DIVKEY;
    var STU_PATH = 'church_stu_' + DIVKEY;
    var canEdit = C.featEdit(user, 'sunday');
    var data = {}, curr = {}, shareFmt = {}, evData = {}, stuData = {};
    var todayKey = fmt(monday(new Date()));
    var viewKey = todayKey;
    /* 딥링크로 들어온 주일이면 그 주(일요일 날짜 기준)를 바로 연다 */
    var dlap = C.deeplinkApplied ? C.deeplinkApplied('sunday') : null;
    if (dlap && dlap.date) {
      var dld = parse(dlap.date);
      if (!isNaN(dld.getTime())) viewKey = fmt(monday(dld));
    }
    function req(id, method, b) {
      var u = C.FB + '/' + PATH + (id ? '/' + id : '') + '.json' + (method === 'GET' ? '?_=' + Date.now() : '');
      return fetch(u, {
        method: method, cache: 'no-store',
        headers: b ? { 'Content-Type': 'application/json' } : undefined,
        body: b ? JSON.stringify(b) : undefined
      }).then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); return r.json(); });
    }
    /* 올해 주일은 연도를 빼고 짧게 (모바일에서 주 이동 줄이 한 줄에 들어가도록) */
    function sun(key) { var d = parse(addDays(key, 6)), y = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '년 '; return y + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(일)'; }
    function sunShort(key) { var d = parse(addDays(key, 6)); return (d.getMonth() + 1) + '/' + d.getDate() + '(일)'; }

    body.appendChild(el('div', '', D.name + ' 주일 교회학교', 'ch-h2'));

    /* 주 이동: 좌우 버튼 + 화면 좌우 스와이프. 가운데 한 곳에 날짜(요일)를 두고, 그 글자를 누르면 날짜 선택기가 열린다.
       아래 줄(이번 주로·주차·수정하기)과 같은 3칸(1fr·auto·1fr) 격자라 좌우 버튼 폭과 가운데 위치가 두 줄에서 맞는다.
       날짜를 보여 주는 곳은 이 한 곳뿐이다(예전에는 위·아래 두 줄에 같은 날짜가 중복으로 나왔다) */
    var nav = el('div', '', undefined, 'ch-wknav');
    var prev = el('button', '', '◀ 이전 주', 'ch-btn sm'); prev.type = 'button';
    var next = el('button', '', '다음 주 ▶', 'ch-btn sm'); next.type = 'button';
    var mid = el('div', '', undefined, 'ch-wkmid');
    var jumpBox = el('div', '', undefined, 'ch-drow-date ch-wkdate-in');
    var jumpLab = el('span', '', undefined, 'ch-drow-lab ch-wkdate');
    jumpBox.appendChild(jumpLab);
    var jump = el('input', 'max-width:150px;', undefined, 'ch-input tb-date'); jump.type = 'date'; jump.title = '날짜를 선택해 해당 주로 이동';
    jump.className += ' ch-drow-inp';
    jump.onchange = function () { if (jump.value) { viewKey = fmt(monday(parse(jump.value))); render(); } };
    jumpBox.appendChild(jump);
    mid.appendChild(jumpBox);
    nav.appendChild(prev); nav.appendChild(mid); nav.appendChild(next);
    body.appendChild(nav);
    prev.onclick = function () { move(-7); };
    next.onclick = function () { move(7); };
    function move(n) { viewKey = addDays(viewKey, n); render(); }

    var bar = el('div', '', undefined, 'ch-toolbar ch-wkbar');
    var todayB = el('button', '', '이번 주로', 'ch-btn sm'); todayB.type = 'button';
    todayB.onclick = function () { viewKey = todayKey; render(); };
    bar.appendChild(todayB);
    /* 가운데: 이번 주에서 몇 주 떨어졌는지 (날짜는 위 줄 한 곳에만) */
    var wkSub = el('div', '', undefined, 'ch-wksub');
    wkSub.style.textAlign = 'center';
    bar.appendChild(wkSub);
    var ebSlot = null, ebBtn = null;
    if (canEdit) {
      var eb = el('button', '', '✏️ 수정하기', 'ch-btn primary'); eb.type = 'button';
      ebBtn = eb; eb.onclick = startEdit;
      ebSlot = el('span', '', undefined, 'eb-slot'); ebSlot.appendChild(eb);
      bar.appendChild(ebSlot);






    } else {
      var lb = el('button', '', user ? '🔒 수정' : '✏️ 로그인', 'ch-btn sm'); lb.type = 'button';
      lb.title = user ? '수정 권한이 없습니다' : '수정하려면 로그인';
      lb.onclick = function () { if (!user) C.authView('login'); else alert('수정 권한이 없습니다. 관리자에게 유초등부 수정 권한을 요청하세요.'); };
      bar.appendChild(lb);
    }
    body.appendChild(bar);
    var view = el('div', '', '불러오는 중...');
    body.appendChild(view);

    var sx = null, sy = null;
    /* 좌우 스와이프로 주를 넘기지 않는 곳:
       ① 수정 중(공과표·회의록)에는 넘기지 않는다 — 표를 옆으로 밀어 보려는 손짓에 수정 모드가 취소되던 문제
       ② 가로로 스크롤하는 표·칸(input·textarea·select) 위에서 시작한 터치도 넘기지 않는다 (표를 미는 손짓은 표에 맡긴다) */
    function noSwipe(t) {
      if (editing || meetEd) return true;
      var n = t && t.nodeType === 1 ? t : (t && t.parentNode);
      if (!n || !n.closest) return false;
      return !!n.closest('.ch-cur, .ch-curform, .ch-gridwrap, table, input, textarea, select, [contenteditable="true"]');
    }
    view.addEventListener('touchstart', function (e) {
      if (noSwipe(e.target)) { sx = null; sy = null; return; }
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    }, { passive: true });
    view.addEventListener('touchend', function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      sx = null;
      if (noSwipe(e.target)) return;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 7 : -7);
    }, { passive: true });

    function normDate(s, year) {
      var m = String(s || '').trim().match(/^(?:(\d{4})[\/.\-]\s*)?(\d{1,2})[\/.\-]\s*(\d{1,2})/);
      if (!m) return '';
      return (m[1] || year) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    }
    /* 공과표 + 기능 담당자표 + 암송을 한 표로: 엑셀에서 복사해 붙여넣거나 칸을 직접 고침
       링크 열(찬율·성경노래·교사공과·분반계획안)은 표에서 뺐다 — 제목·번호만 적으면 마스터 목록에서 링크가 자동으로 따라온다.
       직접 바꾼 링크는 주일 수정 화면의 「직접 링크 변경(선택)」에서 다룬다. */
    function tableForm(year) {
      var f = el('div', '', undefined, 'ch-form ch-curform');
      f.appendChild(el('label', '', '📋 ' + D.name + ' 공과·담당자표', 'ch-flabel'));
      var nr = D.roles.length;
      var cols = ['날짜', '과', '공과 주제'].concat(D.roles.map(function (r) { return r + ' 담당'; }), ['찬율', D.songCol, '암송 말씀'], D.noMonth ? [] : ['월암송']);
      var iHymn = 3 + nr, iSong = 4 + nr, iVerse = 5 + nr, iMonth = 6 + nr;
      var isElem = div === 'elem';
      var init = sundaysOf(year).map(function (sd) {
        var mk = fmt(monday(parse(sd))), w = data[mk] || {}, c = curr[sd] || {}, ls = lessonFor(sd, div) || {}, st = w.staff || [];
        var vs = w.verse ? (w.verseText ? w.verse + ' ' + w.verseText : w.verse) : (w.verseText || defaultVerseOf(mk));
        var hy = keepDef(w.hymn, isElem ? ls.hymn : '');
        var so = keepDef(w.song, isElem ? ls.song : '');
        var noRow = c.no || ls.no || lessonNoFor(sd);
        return [sd, noRow, withLessonNo(w.topic || keepDef(c[div], ls[div]), noRow)].concat(D.roles.map(function (role) {
          var s = st.filter(function (x) { return x.role === role; })[0]; return s ? s.name : '';
        }), [hy, so, vs].concat(D.noMonth ? [] : [w.monthVerse || (isElem ? monthVerseFor(sd) : '')]));
      });
      var g = C.makeGrid(cols, 10, init, { freeze: 3 });
      f.appendChild(g.el);
      var tblEl = g.el.querySelector('table'); if (tblEl) tblEl.className += ' ch-grid-band';
      /* 수정할 때만: 공과 주제·찬율·노래로 외우는 성경 칸에 초성·번호 자동완성
         공과 주제를 바꾸면 그 과의 주암송 칸도 따라 바뀐다 (암송 칸을 직접 고친 줄은 건드리지 않는다) */
      if (C.ac) {
        [].forEach.call(g.el.querySelectorAll('tbody tr'), function (tr) {
          [['lesson', 2], ['hymn', iHymn], ['song', iSong]].forEach(function (a) {
            var td = tr.children[a[1]]; if (!td || !td.firstChild) return;
            var entries = a[0] === 'lesson' ? C.lessonSearchItems(div) : (a[0] === 'hymn' ? C.hymnMaster.items() : C.songMaster.items());
            C.ac.attach(td.firstChild, entries, null, 10);
          });
          /* 담당 교사 열: 그 부서 교사 명단을 초성·이름으로 자동완성 */
          D.roles.forEach(function (role, ri) {
            var tdN = tr.children[3 + ri]; if (!tdN || !tdN.firstChild) return;
            C.ac.attach(tdN.firstChild, teacherItems, null, 10);
          });
          if (tr.children[2] && tr.children[2].firstChild && tr.children[iVerse] && tr.children[iVerse].firstChild) {
            var tInp = tr.children[2].firstChild, vInp = tr.children[iVerse].firstChild, st = { prog: false, touched: false };
            var sd0 = normDate(tr.children[0].firstChild.value, String(year));
            var dv0 = sd0 ? defaultVerseOf(fmt(monday(parse(sd0)))) : '';
            st.touched = !!(String(vInp.value || '').trim() && String(vInp.value || '').trim() !== String(dv0).trim());
            vInp.addEventListener('input', function () { if (!st.prog) st.touched = true; });
            tInp.addEventListener('input', function () {
              if (st.touched) return;
              var sd = normDate(tr.children[0].firstChild.value, String(year)); if (!sd) return;
              var v = verseForTopic(div, tInp.value, +sd.slice(0, 4));
              if (!v || vInp.value === v) return;
              st.prog = true; vInp.value = v; vInp.dispatchEvent(new Event('input', { bubbles: true })); st.prog = false;
            });
          }
        });
      }
      var yr = el('input', 'max-width:110px;', undefined, 'ch-input'); yr.type = 'number'; yr.value = year;
      yr.onchange = function () { var y = parseInt(yr.value, 10); if (y > 2000 && y < 2200 && confirm('연도를 바꾸면 입력 중인 표가 ' + y + '년 표로 바뀝니다. 계속할까요?')) { curForm = null; curGrid = null; curYear = y; render(); } else yr.value = year; };
      var act = el('div', 'margin-top:8px;', undefined, 'ch-actions');
      act.appendChild(g.add);
      act.appendChild(el('span', 'align-self:center;font-size:13px;', '연도'));
      act.appendChild(yr);
      var sv = el('button', '', '저장', 'ch-btn primary'); sv.type = 'button';
      var cn = el('button', '', '취소', 'ch-btn'); cn.type = 'button';
      cn.onclick = function () { editing = null; setEditBar(false); render(); };
      sv.onclick = function () { saveEdit(sv, true); };
      /* 표에서 읽은 값을 모아 두었다가 saveEdit 이 본문 수정분과 함께 한 번에 저장한다.
         링크(hymnUrl·songUrl·teachUrl·bandUrl)는 표에서 건드리지 않는다 — 제목에서 자동으로 따라오고, 직접 넣은 값은 그대로 남는다. */
      function collectTable() {
        var cp = {}, wp = {}, n = 0, nowT = Date.now();
        function put(map, path, v, had) { if (v) map[path] = v; else if (had) map[path] = null; }
        g.rows().forEach(function (r) {
          var sd = normDate(r[0], String(year)); if (!sd) return;
          var mk = fmt(monday(parse(sd))), sk = addDays(mk, 6), w = data[mk] || {}, c = curr[sk] || {}, ls = lessonFor(sk, div) || {};
          var noBase = c.no || ls.no || lessonNoFor(sk);
          put(cp, sk + '/no', r[1], c.no);
          /* 화면에 보이는 기본 제목(과 번호 포함)과 같으면 DB에 남기지 않음 (예전에 복사 저장된 기본값도 이때 지워짐) */
          var defOnly = withLessonNo(ls[div] || '', noBase);
          var defShow = withLessonNo(keepDef(c[div], ls[div]), noBase);
          if (r[2] === defOnly) put(cp, sk + '/' + div, '', c[div]);
          else if (r[2] !== defShow) put(cp, sk + '/' + div, r[2], c[div]);
          if (w.topic) wp[mk + '/topic'] = null;
          var staff = [];
          D.roles.forEach(function (role, i) { if (r[3 + i]) staff.push({ role: role, name: r[3 + i] }); });
          put(wp, mk + '/staff', staff.length ? staff : null, w.staff && w.staff.length);
          var dHy = isElem ? (ls.hymn || '') : '';
          var dSo = isElem ? (ls.song || '') : '';
          put(wp, mk + '/hymn', r[iHymn] === dHy ? '' : r[iHymn], w.hymn);
          put(wp, mk + '/song', r[iSong] === dSo ? '' : r[iSong], w.song);
          var v = splitVerse(r[iVerse]), dvs = ls.verse || '', dms = isElem ? monthVerseFor(sk) : '';
          put(wp, mk + '/verse', v.verse === dvs && !w.verse ? '' : v.verse, w.verse);
          put(wp, mk + '/verseText', v.verseText, w.verseText);
          if (!D.noMonth) put(wp, mk + '/monthVerse', r[iMonth] === dms && !w.monthVerse ? '' : r[iMonth], w.monthVerse);
          if (r.slice(3).some(Boolean) || w.updatedAt) { wp[mk + '/sunday'] = sk; wp[mk + '/updatedAt'] = nowT; wp[mk + '/updatedBy'] = user.name; }
          n++;
        });
        return { cp: cp, wp: wp, n: n };
      }
      act.appendChild(sv); act.appendChild(cn);
      f.appendChild(act);
      /* 표를 실제로 고쳤을 때만 저장에 싣는다 (본문만 고쳐도 해마다 표를 통째로 다시 쓰지 않게) */
      f.addEventListener('input', function () { curTouched = true; });
      f.addEventListener('change', function () { curTouched = true; });
      curForm = f; curFormYear = year; curGrid = g; curCollect = collectTable;
      return f;
    }
    function applyWeek(vals) {
      curr = vals[0] || {};
      shareFmt = (vals[1] && typeof vals[1] === 'object') ? vals[1] : {};
      tAtt = (vals[2] && typeof vals[2] === 'object') ? vals[2] : {};
      tNames = (vals[3] && typeof vals[3] === 'object') ? vals[3] : {};
      data = vals[4] || {};
      evData = (vals[5] && typeof vals[5] === 'object') ? vals[5] : {};
      stuData = (vals[6] && typeof vals[6] === 'object') ? vals[6] : {};
    }
    function load() {
      /* 받아 둔 값이 있으면 「불러오는 중...」 없이 바로 그리고, 서버 응답이 오면 달라졌을 때만 다시 그린다.
         church_events·church_stu_<부서> 는 soft 경로 — 못 읽어도 주일 화면은 그대로 그린다. */
      C.loadPaths(['church_curriculum', SHARE_FMT_PATH, 'church_teacher_att', 'church_teachers', PATH, 'church_events', STU_PATH], function (vals, fromCache) {
        if (!C.alive(view)) return;
        applyWeek(vals);
        render();
      }, function (e) {
        if (!C.alive(view)) return;
        if (C.cacheGet(PATH) === undefined) C.retryBox(view, e, function () { view.textContent = '불러오는 중...'; load(); });
      }, [SHARE_FMT_PATH, 'church_teacher_att', 'church_teachers', 'church_events', STU_PATH]);
    }
    /* 주일 화면 상단 알림 칩: 보고 있는 주일 기준 이번 주·다음 주(14일) 안에 다가오는 행사와 그 주간(월~일) 생일 */
    function gotoEventsTab(evId) {
      try {
        sessionStorage.setItem(C.HUB_TAB_KEY, 'event');
        sessionStorage.setItem('church_div', DIVKEY);
        if (evId) sessionStorage.setItem('church_ev_focus', evId);
      } catch (e) {}
      if (window.NAV) window.NAV.push('event');
      if (C.hubView) C.hubView();
    }
    function gotoStudentsTab() {
      try {
        sessionStorage.setItem(C.HUB_TAB_KEY, 'student');
        sessionStorage.setItem('church_div', DIVKEY);
        sessionStorage.setItem('church_stu_tab', 'roster');
      } catch (e) {}
      if (window.NAV) window.NAV.push('student');
      if (C.hubView) C.hubView();
    }
    function alertsRow() {
      var row = el('div', '', undefined, 'ch-wk-alerts');
      var todayS = fmt(new Date());
      var winEnd = addDays(viewKey, 13);   /* 이번 주 월요일 ~ 다음 주 일요일 */
      var evs = [];
      Object.keys(evData || {}).forEach(function (id) {
        var e = evData[id];
        if (!e || typeof e !== 'object' || !e.start) return;
        if (!e.divs || !e.divs[DIVKEY]) return;
        var st = String(e.start), en = String(e.end || e.start);
        if (st > winEnd || en < viewKey) return;   /* 이번 주·다음 주 밖 */
        if (en < todayS) return;                    /* 이미 지난 행사는 다가오는 행사가 아니다 */
        evs.push({ id: id, e: e, st: st, en: en });
      });
      evs.sort(function (a, b) { return a.st < b.st ? -1 : a.st > b.st ? 1 : 0; });
      evs.forEach(function (x) {
        var e = x.e;
        var kind = (e.divs && e.divs.kinder && e.divs.elem) ? 'common' : (e.divs && e.divs.kinder ? 'kinder' : 'elem');
        var d1 = parse(x.st), d2 = parse(x.en);
        var day = (d1.getMonth() + 1) + '/' + d1.getDate();
        if (x.en !== x.st && !isNaN(d2.getTime())) day += '~' + (d2.getMonth() + 1) + '/' + d2.getDate();
        var b = el('button', '', '🎉 ' + day + ' ' + (e.title || '행사'), 'ch-wk-alert ev-' + kind);
        b.type = 'button';
        b.title = '행사관리로 이동' + (e.place ? ' · ' + e.place : '');
        b.setAttribute('data-ev-id', x.id);
        b.onclick = function () { gotoEventsTab(x.id); };
        row.appendChild(b);
      });
      var bds = [];
      Object.keys(stuData || {}).forEach(function (id) {
        var s = stuData[id];
        if (!s || typeof s !== 'object' || !s.name) return;
        var p = String(s.birth || '').split('-');
        if (p.length < 3) return;
        var mo = +p[1], da = +p[2]; if (!mo || !da) return;
        for (var i = 0; i < 7; i++) {
          var dk = addDays(viewKey, i), dd = parse(dk);
          if (dd.getMonth() + 1 === mo && dd.getDate() === da) { bds.push({ id: id, name: s.name, k: dk, mo: mo, da: da }); break; }
        }
      });
      bds.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; });
      bds.forEach(function (x) {
        var b = el('button', '', '🎂 ' + x.mo + '/' + x.da + ' ' + x.name, 'ch-wk-alert bday');
        b.type = 'button';
        b.title = '이번 주 생일 · 학생 명단으로 이동';
        b.setAttribute('data-bday-id', x.id);
        b.onclick = function () { gotoStudentsTab(); };
        row.appendChild(b);
      });
      return row.childNodes.length ? row : null;
    }
    /* 박스 헤더 줄: 제목 + (있으면) 바로가기 배지 */
    function box(title, cls, badge) {
      var b = el('div', '', undefined, 'ch-wk ' + (cls || ''));
      var h = el('div', '', undefined, 'ch-wk-h');
      h.appendChild(el('div', '', title, 'ch-wk-t'));
      if (badge) h.appendChild(badge);
      b.appendChild(h);
      return b;
    }
    /* 배지 여러 개(분반계획안·유튜브)를 한 덩어리로 — 좁은 화면에서는 줄바꿈되어 겹치지 않음 */
    function badges() {
      var s = el('span', '', undefined, 'ch-wk-badges'), any = false;
      for (var i = 0; i < arguments.length; i++) if (arguments[i]) { s.appendChild(arguments[i]); any = true; }
      return any ? s : null;
    }
    function val(b, text, big) {
      b.appendChild(el('div', 'white-space:pre-wrap;', text || '미정', 'ch-wk-v' + (big ? ' big' : '') + (text ? '' : ' empty')));
    }
    /* 수정 중 링크 칸: 입력 + 미리보기 배지 */
    function urlInput(b, v, set) {
      var i = inp(v, set); i.placeholder = '유튜브 링크 (https://youtu.be/...)'; i.style.marginTop = '6px';
      b.appendChild(i);
      var a = ytLink(v); if (a) { a.style.marginTop = '6px'; b.appendChild(a); }
    }

    var editing = null, meetEd = null;
    /* 공과표 편집기는 편집 중에만 화면에 붙는다 — 다른 칸을 고쳐 다시 그려도 적어 둔 표가 날아가지 않게 노드를 그대로 들고 있는다 */
    var curForm = null, curFormYear = 0, curGrid = null, curCollect = null, curYear = 0, curTouched = false;
    /* 주일 수정 화면의 되돌리기(초기값 복귀) 아이콘 버튼: 그리는 render 가 연결하는 전체 되돌리기 함수 */
    var resetAllFn = null;
    /* 아이콘 모양만 있는 되돌리기(↺) 버튼 — 글자 없이 title·aria-label 로만 설명한다 */
    var RESET_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-4.9 6H5.1A7 7 0 1 0 12 5z" fill="currentColor"/></svg>';
    function resetBtn(extraCls) {
      var b = el('button', '', undefined, 'ch-reset-btn' + (extraCls ? ' ' + extraCls : ''));
      b.type = 'button';
      b.title = '기본값으로 되돌리기';
      b.setAttribute('aria-label', '기본값으로 되돌리기');
      b.innerHTML = RESET_SVG;
      return b;
    }
    /* ---------- 교사모임 참석자: 그 날 교사 출석체크(church_teacher_att)에서 읽는다 ---------- */
    var tAtt = {}, tNames = {};
    /* 담당자 이름 자동완성 후보: 지금 보는 부서(div)의 교사만 (초성·띄어쓰기 무시)
       교사 부서는 C.normTeachers 규약(dept 'kinder'|'elem' — 값이 없으면 기존 규약대로 이름 키로 판단)을 따른다.
       부서가 없는 레코드는 어느 부서에서나 보이도록 남긴다 */
    function teacherItems() {
      var map = C.normTeachers ? C.normTeachers(tNames) : tNames;
      var out = [], seen = {};
      if (map && typeof map === 'object') {
        Object.keys(map).forEach(function (k) {
          if (k === '_init') return;
          var t = map[k]; if (!t || !t.name) return;
          var td = (t.dept === 'elem' || t.dept === '초등부') ? 'elem' : ((t.dept === 'kinder' || t.dept === '유치부') ? 'kinder' : '');
          if (td && td !== div) return;
          var nm = String(t.name).trim();
          if (!nm || seen[nm]) return;
          seen[nm] = 1;
          out.push({
            value: nm, label: nm,
            sub: (div === 'kinder' ? '유치부' : '초등부') + (t.grade ? ' · ' + t.grade : ''),
            kind: 'teacher', text: nm + ' ' + (t.grade || '')
          });
        });
      }
      return out;
    }
    function attendees(d) {
      var row = tAtt[d] || {}, a = [], l = [];
      Object.keys(row || {}).forEach(function (tid) {
        var v = row[tid], nm = (tNames[tid] && tNames[tid].name) ? String(tNames[tid].name) : '';
        if (!nm) return;
        if (v === 'p' || v === true) a.push(nm);
        else if (v === 'l') l.push(nm);
      });
      a.sort(); l.sort();
      /* 지각(l)도 출석한 것으로 보고 이름만 적는다 (예전에는 '(지각)'을 붙였다) */
      return a.concat(l);
    }
    /* 회의록 미리보기: 적은 그대로. 줄 앞의 불릿 점만 떼고 보여 준다 */
    function previewText(raw, rich) {
      var t = plain(raw);
      if (!String(t).trim() && rich) { var tmp = document.createElement('div'); tmp.innerHTML = sanitize(rich); t = tmp.textContent || ''; }
      return String(t).replace(/^[\s•·▪◦*\-–—]+/gm, '').trim();
    }
    function toggleMeet(hd, pv, body, xi) {
      var open = body.style.display !== 'none';
      body.style.display = open ? 'none' : 'block';
      pv.style.display = open ? '' : 'none';
      xi.textContent = open ? '▾' : '▴';
      hd.setAttribute('aria-expanded', open ? 'false' : 'true');
    }
    function verseOf(r) { r = r || {}; return r.verse ? (r.verseText ? r.verse + ' ' + r.verseText : r.verse) : (r.verseText || ''); }
    /* 그 주에 화면에 보여 줄 공과 제목(기본값·저장값 반영)과, 그 공과에 붙은 주암송 말씀 */
    function defaultTopicOf(k) {
      var sk = addDays(k, 6), lsn = lessonFor(sk, div) || {}, c = (curr[sk] || {})[div];
      var no = (curr[sk] || {}).no || lsn.no || lessonNoFor(sk);
      return withLessonNo((data[k] && data[k].topic) || keepDef(c, lsn[div]), no);
    }
    function defaultVerseOf(k) {
      var sk = addDays(k, 6), lsn = lessonFor(sk, div) || {};
      var v = verseForTopic(div, defaultTopicOf(k), +sk.slice(0, 4));
      return v || lsn.verse || '';
    }
    function monthVerseOf(k) {
      var sd = parse(addDays(k, 6));
      var cand = Object.keys(data).filter(function (x) {
        var s = parse(addDays(x, 6)); return s.getFullYear() === sd.getFullYear() && s.getMonth() === sd.getMonth() && data[x] && data[x].monthVerse;
      }).sort();
      return (data[k] && data[k].monthVerse) || (cand.length ? data[cand[cand.length - 1]].monthVerse : '') || (div === 'elem' ? monthVerseFor(addDays(k, 6)) : '');
    }
    /* 제목·번호에 맞는 링크: 직접 입력한 링크(custom)가 있으면 그것을 먼저 쓰고, 없으면 마스터 목록에서 찾는다 */
    function resolveHymnUrl(custom, title, ls, isElem) {
      var cu = String(custom == null ? '' : custom).trim();
      if (cu) return cu;
      var u = C.hymnUrlFor ? C.hymnUrlFor(title) : '';
      if (u) return u;
      if (isElem && ls && ls.hymn && String(title || '').replace(/\s+/g, '') === String(ls.hymn).replace(/\s+/g, '')) return ls.hymnUrl || '';
      return '';
    }
    function resolveSongUrl(custom, title, ls, isElem) {
      var cu = String(custom == null ? '' : custom).trim();
      if (cu) return cu;
      var u = C.songUrlFor ? C.songUrlFor(title) : '';
      if (u) return u;
      if (isElem && ls && ls.song && String(title || '').replace(/\s+/g, '') === String(ls.song).replace(/\s+/g, '')) return ls.songUrl || '';
      return '';
    }
    function resolveTeachUrl(custom, title, no, year) {
      var cu = String(custom == null ? '' : custom).trim();
      if (cu) return cu;
      return teachUrlForTitle(div, title, no, year) || '';
    }
    function resolveBandList(custom, title, no, year) {
      var list = bandLinksForTitle(div, title, no, year);
      var cu = String(custom == null ? '' : custom).trim();
      if (/^https?:\/\//i.test(cu) && !list.some(function (it) { return it.url === cu; })) {
        list.unshift({ url: cu, date: '', title: '직접 지정한 밴드 링크' });
      }
      return list;
    }
    function startEdit() {
      var w = data[viewKey] || {}, sk = addDays(viewKey, 6), cr = curr[sk] || {}, ls = lessonFor(sk, div) || {};
      var saved = (w.staff || []).filter(function (s) { return s && (s.role || s.name); });
      var staff = D.roles.map(function (r) {
        var m = saved.filter(function (s) { return s.role === r; })[0];
        return { role: r, name: m ? m.name : '' };
      });
      saved.forEach(function (s) { if (D.roles.indexOf(s.role) < 0) staff.push({ role: s.role, name: s.name }); });
      var vs = {};
      [-7, 0, 7].forEach(function (d) {
        var wk = addDays(viewKey, d);
        vs[d] = verseOf(data[wk]) || defaultVerseOf(wk);
      });
      var isElem = div === 'elem';
      var defV0 = defaultVerseOf(viewKey);
      var savedV0 = verseOf(data[viewKey]);
      /* 링크 칸은 '직접 입력한 링크'만 들고 있는다 — 비어 있으면 제목·번호에서 자동으로 따라온다 */
      editing = {
        key: viewKey, topic: withLessonNo(w.topic || keepDef(cr[div], ls[div]), cr.no || ls.no || lessonNoFor(sk)),
        hymn: keepDef(w.hymn, isElem ? ls.hymn : ''), hymnUrl: w.hymnUrl || '',
        song: keepDef(w.song, isElem ? ls.song : ''), songUrl: w.songUrl || '',
        teachUrl: w.teachUrl || '', bandUrl: w.bandUrl || '',
        monthVerse: monthVerseOf(viewKey), staff: staff, verses: vs, origVerses: JSON.parse(JSON.stringify(vs)),
        /* 주암송을 이미 저장한 뒤라 기본값과 다르면(직접 쓴 말씀) 공과를 바꿔도 덮어쓰지 않는다 */
        verseTouched0: !!(savedV0 && String(savedV0).trim() !== String(defV0).trim())
      };
      /* 고치지 않은 칸은 저장하지 않는다(공과표에서 받은 값을 덮지 않게) — 처음 값을 따로 들고 있는다 */
      editing.orig = {
        topic: editing.topic, hymn: editing.hymn, hymnUrl: editing.hymnUrl, song: editing.song, songUrl: editing.songUrl,
        teachUrl: editing.teachUrl, bandUrl: editing.bandUrl,
        monthVerse: editing.monthVerse, staff: JSON.parse(JSON.stringify(staff))
      };
      setEditBar(true); render();
    }
    function setEditBar(on) {
      if (!ebSlot || !ebBtn) return;
      if (bar) bar.classList.toggle('editing', !!on);
      ebSlot.textContent = '';
      if (!on) { curForm = null; curGrid = null; curYear = 0; curTouched = false; ebSlot.appendChild(ebBtn); return; }
      var ok = el('button', '', '수정완료', 'ch-btn primary'); ok.type = 'button';
      var no = el('button', '', '취소', 'ch-btn'); no.type = 'button';
      no.onclick = function () { editing = null; resetAllFn = null; setEditBar(false); render(); };
      ok.onclick = function () { saveEdit(ok); };
      var all = resetBtn('ch-reset-all');
      all.onclick = function (ev) { ev.preventDefault(); if (resetAllFn) resetAllFn(); };
      ebSlot.appendChild(all); ebSlot.appendChild(ok); ebSlot.appendChild(no);
    }
    function saveEdit(ok, forceAll) {
      var e = editing; if (!e) return;
      var k = e.key, w = data[k] || {}, sk = addDays(k, 6), nowT = Date.now(), body = {};
      var cr = curr[sk] || {}, ls = lessonFor(sk, div) || {}, def = withLessonNo(keepDef(cr[div], ls[div]), cr.no || ls.no || lessonNoFor(sk));
      var og = e.orig || {};
      function put(path, v, had) { if (v) body[path] = v; else if (had) body[path] = null; }
      var defHymn = div === 'elem' ? (ls.hymn || '') : '';
      var defSong = div === 'elem' ? (ls.song || '') : '';
      /* 기본값과 같으면 저장하지 않고, 예전에 남은 값은 지움 (고치지 않은 칸은 공과표 값을 덮지 않도록 건드리지 않는다) */
      if (e.topic !== og.topic) put(k + '/topic', e.topic.trim() === def ? '' : e.topic.trim(), w.topic);
      if (e.hymn !== og.hymn) put(k + '/hymn', e.hymn.trim() === defHymn ? '' : e.hymn.trim(), w.hymn);
      if (e.hymnUrl !== og.hymnUrl) put(k + '/hymnUrl', e.hymnUrl.trim(), w.hymnUrl);
      if (e.song !== og.song) put(k + '/song', e.song.trim() === defSong ? '' : e.song.trim(), w.song);
      if (e.songUrl !== og.songUrl) put(k + '/songUrl', e.songUrl.trim(), w.songUrl);
      if (e.teachUrl !== og.teachUrl) put(k + '/teachUrl', e.teachUrl.trim(), w.teachUrl);
      if (e.bandUrl !== og.bandUrl) put(k + '/bandUrl', e.bandUrl.trim(), w.bandUrl);
      if (!D.noMonth && e.monthVerse !== og.monthVerse) put(k + '/monthVerse', e.monthVerse.trim() === String(monthVerseFor(sk) || '').trim() ? '' : e.monthVerse.trim(), w.monthVerse);
      var staff = e.staff.filter(function (r) { return r.role.trim() && r.name.trim(); }).map(function (r) { return { role: r.role.trim(), name: r.name.trim() }; });
      if (JSON.stringify(staff) !== JSON.stringify(og.staff || [])) put(k + '/staff', staff.length ? staff : null, w.staff && w.staff.length);
      body[k + '/sunday'] = sk; body[k + '/updatedAt'] = nowT; body[k + '/updatedBy'] = user.name;
      [-7, 0, 7].forEach(function (d) {
        var wk = addDays(k, d), t = e.verses[d].trim();
        if (t === e.origVerses[d].trim()) return;
        var o = data[wk] || {};
        var v = '';
        var dv = (d === 0 && e.topic !== og.topic ? (verseForTopic(div, e.topic, +addDays(wk, 6).slice(0, 4)) || defaultVerseOf(wk)) : defaultVerseOf(wk));
        if (t === String(dv == null ? '' : dv).trim()) {
          /* 기본값과 같은 내용은 DB에 쓰지 않고, 예전에 남은 저장값도 지운다 */
          if (o.verse || o.verseText) {
            body[wk + '/verse'] = null; body[wk + '/verseText'] = null;
            body[wk + '/sunday'] = addDays(wk, 6); body[wk + '/updatedAt'] = nowT; body[wk + '/updatedBy'] = user.name;
          }
          return;
        }
        body[wk + '/verse'] = null; body[wk + '/verseText'] = t || null;
        body[wk + '/sunday'] = addDays(wk, 6); body[wk + '/updatedAt'] = nowT; body[wk + '/updatedBy'] = user.name;
      });
      /* 편집 중에 펼쳐 둔 공과표도 같이 저장한다 (표를 고치고 위에「수정완료」를 눌러도 빠지지 않게) */
      var tb = (forceAll || curTouched) && curCollect ? curCollect() : null;
      if (tb && !tb.n) { alert('인식된 줄이 없습니다. 날짜 칸에 1/5 또는 2027-01-03 형식으로 입력해 주세요.'); return; }
      if (tb && !confirm(tb.n + '주 분량의 공과표를 함께 저장할까요?')) return;
      var bodyAll = Object.assign({}, tb ? tb.wp : {}, body);
      function patch(url, b) {
        return Object.keys(b).length ? fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
          .then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); }) : Promise.resolve();
      }
      ok.disabled = true;
      Promise.all([patch(C.FB + '/' + PATH + '.json', bodyAll), patch(C.FB + '/church_curriculum.json', tb ? tb.cp : {})])
        .then(function () { editing = null; curCollect = null; setEditBar(false); load(); if (tb) alert(tb.n + '주 저장 완료'); })
        .catch(function (er) { ok.disabled = false; alert('저장 실패: ' + er.message); });
    }
    function inp(v, set, multi, big) {
      var i = multi ? el('textarea', 'width:100%;', undefined, 'ch-input') : el('input', 'width:100%;', undefined, 'ch-input');
      if (multi) i.rows = multi;
      i.value = v || ''; i.oninput = function () { set(i.value); };
      return i;
    }
    /* 수정 중에만: 초성·번호 자동완성 입력칸 */
    function acInp(v, set, entries, ph) {
      var i = inp(v, set);
      if (ph) i.placeholder = ph;
      if (C.ac) C.ac.attach(i, entries, null, 10);
      return i;
    }

    function render() {
      if (!C.alive(view)) return;
      if (editing && editing.key !== viewKey) { editing = null; setEditBar(false); }
      var ed = editing;
      var diff = Math.round((parse(viewKey) - parse(todayKey)) / 604800000);
      mid.textContent = '';
      jump.value = addDays(viewKey, 6);
      jumpLab.textContent = '📅 ' + sun(viewKey);
      mid.appendChild(jumpBox);
      wkSub.textContent = diff === 0 ? '이번 주' : diff > 0 ? diff + '주 후' : (-diff) + '주 전';
      view.textContent = '';
      if (!ed) { var alRow = alertsRow(); if (alRow) view.appendChild(alRow); }
      var w = data[viewKey] || {};
      var grid = el('div', '', undefined, 'ch-wk-grid');
      var skNow = addDays(viewKey, 6);
      var cr = curr[skNow] || {}, ls = lessonFor(skNow, div) || {}, ct = keepDef(cr[div], ls[div]);
      var noNow = cr.no || ls.no || lessonNoFor(skNow);
      var topicNow = withLessonNo(w.topic || ct, noNow);
      var isElem = div === 'elem';
      var yearNow = +skNow.slice(0, 4);
      /* 제목·번호만 입력해도 링크가 자동으로 따라온다. 직접 입력한 링크(w.*Url)는 그대로 우선한다. */
      var hymnTitleNow = keepDef(w.hymn, isElem ? ls.hymn : '');
      var songTitleNow = keepDef(w.song, isElem ? ls.song : '');
      var teachUrl = resolveTeachUrl(w.teachUrl, topicNow, noNow, yearNow);
      var bandList = resolveBandList(w.bandUrl, topicNow, noNow, yearNow);
      var hymnUrl = resolveHymnUrl(w.hymnUrl, hymnTitleNow, ls, isElem);
      var songUrl = resolveSongUrl(w.songUrl, songTitleNow, ls, isElem);
      function fillBadges(bx, nodes) {
        if (!bx) return;
        while (bx.firstChild) bx.removeChild(bx.firstChild);
        var any = false;
        nodes.forEach(function (n) { if (n) { bx.appendChild(n); any = true; } });
        bx.style.display = any ? '' : 'none';
      }
      function makeBadge() { return el('span', '', undefined, 'ch-wk-badges'); }
      var b1Badge = makeBadge();
      var b1 = box('📖 공과 주제', 'wide', b1Badge);
      var b2Badge = makeBadge();
      var b2 = box('🎵 찬율', '', b2Badge);
      var b3Badge = makeBadge();
      var b3 = box('🎶 ' + D.song, '', b3Badge);
      var refreshEd = null, directInputs = [], syncVerseFromTopic = null;
      var topicInp = null, hymnInp = null, songInp = null, verseNowInp = null, monthNowInp = null;
      /* 되돌리기(초기값 복귀) 아이콘 버튼: 글자 없이 모양만, 현재 입력값이 기본값과 다를 때만 활성화.
         누르면 그 주 날짜의 순환 기본값(공과·찬율·성경노래·암송·월암송)으로 즉시 돌아가고 링크·아이콘도 다시 그린다 */
      var resetBtns = [];
      function updateResets() {
        resetBtns.forEach(function (b) {
          var dis = !b.__changed();
          b.disabled = dis;
          if (dis) b.classList.add('off'); else b.classList.remove('off');
        });
      }
      function addReset(btn, changed, apply) {
        btn.__changed = changed; btn.__apply = apply;
        btn.disabled = !changed();
        btn.onclick = function (ev) { ev.preventDefault(); if (btn.disabled) return; btn.__apply(); };
        resetBtns.push(btn);
        return btn;
      }
      var defTopicNow = withLessonNo(ct, noNow);
      var defHymnNow = isElem ? (ls.hymn || '') : '';
      var defSongNow = isElem ? (ls.song || '') : '';
      var defMonthNow = D.noMonth ? '' : monthVerseFor(skNow);
      function verseDefFor(d) {
        var k = addDays(viewKey, d), sk2 = addDays(k, 6);
        var topicFor = (d === 0) ? String(ed && ed.topic || '').trim() : defaultTopicOf(k);
        var v = verseForTopic(div, topicFor, +sk2.slice(0, 4));
        return v || defaultVerseOf(k);
      }
      function directSet(i, v) {
        if (!directInputs[i]) return;
        directInputs[i].el.value = v;
        directInputs[i].def.set(v);
      }
      if (ed) {
        /* 수정할 때만: 초성·번호·띄어쓰기 무시 자동완성 드롭다운 + 칸 옆 되돌리기 아이콘 버튼 */
        var lessonItems = C.lessonSearchItems ? C.lessonSearchItems(div) : [];
        var hymnItems = C.hymnMaster ? C.hymnMaster.items() : [];
        var songItems = C.songMaster ? C.songMaster.items() : [];
        topicInp = acInp(ed.topic, function (v) { ed.topic = v; }, lessonItems, '공과 제목·번호 (예: 9과, 무지개, ㅁㅈㄱ)');
        hymnInp = acInp(ed.hymn, function (v) { ed.hymn = v; }, hymnItems, '찬율 번호·제목 (예: 130, ㅇㄹㄷ)');
        songInp = acInp(ed.song, function (v) { ed.song = v; }, songItems, '성경노래 번호·제목 (예: 2-11, ㄴㄱㅈㄱ)');
        var rowT = el('div', '', undefined, 'ch-reset-row'); rowT.appendChild(topicInp);
        var rowH = el('div', '', undefined, 'ch-reset-row'); rowH.appendChild(hymnInp);
        var rowS = el('div', '', undefined, 'ch-reset-row'); rowS.appendChild(songInp);
        var rTopic = addReset(resetBtn('ch-reset-topic'),
          function () { return String(ed.topic || '').trim() !== defTopicNow; },
          function () {
            ed.topic = defTopicNow; topicInp.value = defTopicNow; ed.verseTouched0 = false;
            var tv = verseForTopic(div, defTopicNow, yearNow) || defaultVerseOf(viewKey);
            ed.verses[0] = tv; if (verseNowInp) verseNowInp.value = tv;
            if (refreshEd) refreshEd(); updateResets();
          });
        rowT.appendChild(rTopic);
        var rHymn = addReset(resetBtn('ch-reset-hymn'),
          function () { return String(ed.hymn || '').trim() !== defHymnNow || !!String(ed.hymnUrl || '').trim(); },
          function () { ed.hymn = defHymnNow; hymnInp.value = defHymnNow; ed.hymnUrl = ''; directSet(0, ''); if (refreshEd) refreshEd(); updateResets(); });
        rowH.appendChild(rHymn);
        var rSong = addReset(resetBtn('ch-reset-song'),
          function () { return String(ed.song || '').trim() !== defSongNow || !!String(ed.songUrl || '').trim(); },
          function () { ed.song = defSongNow; songInp.value = defSongNow; ed.songUrl = ''; directSet(1, ''); if (refreshEd) refreshEd(); updateResets(); });
        rowS.appendChild(rSong);
        b1.appendChild(rowT);
        b2.appendChild(rowH);
        b3.appendChild(rowS);
      } else {
        fillBadges(b1Badge, [ytLink(teachUrl, '교사공과 영상 열기 (새 탭)'), bandLink(bandList, '분반계획안 밴드 글 선택 (' + bandList.length + '개)')]);
        fillBadges(b2Badge, [ytLink(hymnUrl), C.scoreBtn ? C.scoreBtn(function () { return hymnTitleNow; }) : null]);
        fillBadges(b3Badge, [ytLink(songUrl)]);
        val(b1, topicNow, true);
        val(b2, hymnTitleNow, true);
        val(b3, songTitleNow, true);
      }
      grid.appendChild(b1);
      grid.appendChild(b2);
      grid.appendChild(b3);

      var b4 = box('👥 기능 담당자', 'wide');
      if (ed) {
        ed.staff.forEach(function (s, idx) {
          var r = el('div', 'margin-bottom:6px;', undefined, 'ch-actions');
          var a = inp(s.role, function (v) { s.role = v; }); a.placeholder = '역할'; a.style.flex = '1';
          var n = inp(s.name, function (v) { s.name = v; }); n.placeholder = '담당자 이름'; n.style.flex = '1';
          if (C.ac) C.ac.attach(n, teacherItems, null, 10);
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
          if (s.name) c.appendChild(C.nameEl(s.name, 'n'));
          else c.appendChild(el('span', 'color:#94a3b8;font-weight:400;', '미정', 'n'));
          sg.appendChild(c);
        });
        b4.appendChild(sg);
      }
      grid.appendChild(b4);
      if (ed) {
        /* 직접 입력한 링크(찬율·성경노래·교사공과·분반계획안)는 접어 둔 「직접 링크 변경(선택)」에서 확인·수정·삭제 */
        var directDefs = [
          { label: '찬율 유튜브 링크', get: function () { return ed.hymnUrl; }, set: function (v) { ed.hymnUrl = v; }, auto: function () { return C.hymnUrlFor ? (C.hymnUrlFor(ed.hymn) || '') : ''; } },
          { label: '노래로 외우는 성경 유튜브 링크', get: function () { return ed.songUrl; }, set: function (v) { ed.songUrl = v; }, auto: function () { return C.songUrlFor ? (C.songUrlFor(ed.song) || '') : ''; } },
          { label: '교사공과 유튜브 링크', get: function () { return ed.teachUrl; }, set: function (v) { ed.teachUrl = v; }, auto: function () { return teachUrlForTitle(div, ed.topic, noNow, yearNow) || ''; } },
          { label: '분반계획안(밴드) 링크', get: function () { return ed.bandUrl; }, set: function (v) { ed.bandUrl = v; }, auto: function () { var l = bandLinksForTitle(div, ed.topic, noNow, yearNow); return l.length ? l[0].url : ''; } }
        ];
        var dlBox = el('details', '', undefined, 'ch-directlinks');
        dlBox.style.gridColumn = '1/-1';
        dlBox.appendChild(el('summary', '', '🔗 직접 링크 변경(선택)'));
        dlBox.appendChild(el('div', 'font-size:12.5px;color:#64748b;margin:6px 0 4px;line-height:1.45;', '제목·번호만 적으면 유튜브·악보·밴드 링크가 자동으로 붙습니다. 다른 주소로 바꿀 때만 여기에 넣으세요. 비우면 자동 링크로 돌아갑니다.'));
        directDefs.forEach(function (dd) {
          var wb = el('div', 'margin-bottom:8px;');
          wb.appendChild(el('label', 'display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:3px;', dd.label));
          var di = el('input', 'width:100%;', undefined, 'ch-input');
          di.type = 'url'; di.value = dd.get() || '';
          di.oninput = function () { dd.set(di.value); if (refreshEd) refreshEd(); updateResets(); };
          wb.appendChild(di); dlBox.appendChild(wb);
          directInputs.push({ el: di, def: dd });
        });
        grid.appendChild(dlBox);
        refreshEd = function () {
          var tt = String(ed.topic || '').trim();
          var tu = resolveTeachUrl(ed.teachUrl, tt, noNow, yearNow);
          var bl = resolveBandList(ed.bandUrl, tt, noNow, yearNow);
          fillBadges(b1Badge, [ytLink(tu, '교사공과 영상 열기 (새 탭)'), bandLink(bl, '분반계획안 밴드 글 선택 (' + bl.length + '개)')]);
          var hu = resolveHymnUrl(ed.hymnUrl, ed.hymn, ls, isElem);
          fillBadges(b2Badge, [ytLink(hu), C.scoreBtn ? C.scoreBtn(function () { return ed.hymn; }) : null]);
          var su = resolveSongUrl(ed.songUrl, ed.song, ls, isElem);
          fillBadges(b3Badge, [ytLink(su)]);
          directInputs.forEach(function (it) {
            var au = it.def.auto() || '';
            it.el.placeholder = au ? ('자동: ' + au) : '자동 링크 없음 — 직접 입력(https://...)';
          });
        };
        refreshEd();
        /* 공과 주제를 바꾸면(자동완성 선택·직접 수정) 그 과의 이번 주 암송 말씀도 따라 바뀐다.
           암송 칸을 직접 고친 경우(verseTouched0)에는 그 값을 덮어쓰지 않는다. */
        syncVerseFromTopic = function () {
          if (!ed || ed.verseTouched0) return;
          var tv = verseForTopic(div, ed.topic, yearNow);
          if (!tv || String(ed.verses[0] || '') === tv) return;
          ed.verses[0] = tv;
          if (verseNowInp) verseNowInp.value = tv;
        };
        if (topicInp) topicInp.addEventListener('input', function () { if (refreshEd) refreshEd(); if (syncVerseFromTopic) syncVerseFromTopic(); updateResets(); });
        [hymnInp, songInp].forEach(function (ii) { if (ii) ii.addEventListener('input', function () { if (refreshEd) refreshEd(); updateResets(); }); });
      }
      view.appendChild(grid);

      view.appendChild(el('div', 'margin:14px 0 6px;', '📜 암송', 'ch-h2'));
      var vg = el('div', '', undefined, 'ch-wk-verses');
      [['지난 주', -7], ['이번 주', 0], ['다음 주', 7]].forEach(function (p) {
        var k = addDays(viewKey, p[1]);
        var vb = box(p[0] + ' · ' + sunShort(k), p[1] === 0 ? 'now' : '');
        if (ed) {
          var vi = inp(ed.verses[p[1]], function (v) { ed.verses[p[1]] = v; if (p[1] === 0) ed.verseTouched0 = true; }, 4);
          if (p[1] === 0) verseNowInp = vi;
          var vrow = el('div', '', undefined, 'ch-reset-row'); vrow.appendChild(vi);
          var rv = addReset(resetBtn(p[1] === 0 ? 'ch-reset-verse ch-reset-verse-now' : 'ch-reset-verse'),
            (function (d) { return function () { return String(ed.verses[d] || '').trim() !== String(verseDefFor(d) || '').trim(); }; })(p[1]),
            (function (d, inpEl) { return function () { var dv = verseDefFor(d); ed.verses[d] = dv; if (inpEl) inpEl.value = dv; if (d === 0) ed.verseTouched0 = false; updateResets(); }; })(p[1], vi));
          vrow.appendChild(rv);
          vi.addEventListener('input', updateResets);
          vb.appendChild(vrow);
        } else { var vt = verseOf(data[k]) || defaultVerseOf(k); vb.appendChild(el('div', 'white-space:pre-wrap;', vt || '미정', 'ch-wk-v' + (vt ? '' : ' empty'))); }
        vg.appendChild(vb);
      });
      view.appendChild(vg);

      var sd = parse(addDays(viewKey, 6));
      if (!D.noMonth) { var mb = box('🗓 ' + (sd.getMonth() + 1) + '월 암송', 'wide'); mb.style.marginTop = '14px';
      if (parse(addDays(viewKey, 13)).getMonth() !== sd.getMonth()) { var bd = el('span', 'margin-left:8px;padding:2px 10px;border-radius:999px;background:#f59e0b;color:#fff;font-size:12px;font-weight:700;', '🎤 월암송 발표날'); mb.firstChild.appendChild(bd); }
      if (ed) {
        var mi = inp(ed.monthVerse, function (v) { ed.monthVerse = v; }, 4);
        monthNowInp = mi;
        var mrow = el('div', '', undefined, 'ch-reset-row'); mrow.appendChild(mi);
        var rm = addReset(resetBtn('ch-reset-month'),
          function () { return String(ed.monthVerse || '').trim() !== String(defMonthNow || '').trim(); },
          function () { ed.monthVerse = defMonthNow; mi.value = defMonthNow; updateResets(); });
        mrow.appendChild(rm);
        mi.addEventListener('input', updateResets);
        mb.appendChild(mrow);
      } else val(mb, monthVerseOf(viewKey));
      view.appendChild(mb); }
      if (ed) {
        /* 전체 되돌리기 아이콘(수정완료 옆): 이번 주 기본 항목을 한 번에 순환 기본값으로 */
        resetAllFn = function () {
          if (!ed) return;
          ed.topic = defTopicNow; if (topicInp) topicInp.value = defTopicNow;
          ed.hymn = defHymnNow; if (hymnInp) hymnInp.value = defHymnNow;
          ed.song = defSongNow; if (songInp) songInp.value = defSongNow;
          ed.hymnUrl = ''; ed.songUrl = ''; directSet(0, ''); directSet(1, '');
          ed.verseTouched0 = false;
          ed.verses[0] = verseForTopic(div, defTopicNow, yearNow) || defaultVerseOf(viewKey);
          if (verseNowInp) verseNowInp.value = ed.verses[0];
          ed.monthVerse = defMonthNow;
          if (monthNowInp) monthNowInp.value = defMonthNow;
          if (refreshEd) refreshEd(); updateResets();
        };
        updateResets();
      } else resetAllFn = null;
      /* 📋 공과·담당자표 — 기본 화면에는 두지 않는다. 「수정하기」를 눌러 편집할 때만 표가 펼쳐지고, 저장·취소하면 다시 사라진다 */
      if (ed) view.appendChild(curricEditBlock());
      view.appendChild(el('div', 'margin:12px 0 4px;', '👩‍🏫 교사모임', 'ch-h2'));
      var mg = el('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:10px;');
      if (meetEd && meetEd.key !== viewKey) meetEd = null;
      /* 교사모임: 수요 교사모임은 그 주일의 전주 수요일(일요일 4일 전), 주일 교사모임은 그 주일 — 수요가 위, 주일이 아래
         서기가 쓴 회의록은 접힌 카드로 보이고, 누르면 펼쳐 읽는다. 수정은 서기·관리자만 */
      [['meetWed', 2, '수', '수요 교사모임'], ['meetSun', 6, '일', '주일 교사모임']].forEach(function (m) {
        var md = parse(addDays(viewKey, m[1])), fld = m[0], dk = fmt(md);
        var mbx = box(m[3] + ' ' + (md.getMonth() + 1) + '/' + md.getDate() + '(' + m[2] + ')');
        var raw = String(w[fld] || ''), rich = String(w[fld + 'Html'] || ''), clerk = String(w[fld + 'By'] || '');
        var on = meetEd && meetEd.f === fld;
        /* 그 날 교사 출석체크(church_teacher_att)에서 실제로 참석한 교사를 읽어 표시만 한다 — 회의록 본문은 건드리지 않는다 */
        var who = attendees(dk);
        if (who.length) mbx.appendChild(el('div', '', '👥 참석 ' + who.length + '명: ' + who.join(', '), 'ch-meet-who'));
        if (on) {
          mbx.appendChild(meetEditor(fld, w, raw, rich));
        } else if (raw || rich) {
          /* 적은 내용 그대로 보여 주되 길면 접어 두고, 누르면 전체가 펼쳐진다 (날짜·서기 이름은 쓰지 않는다) */
          var hd = el('div', '', undefined, 'ch-meet-hd');
          var pv = el('div', '', undefined, 'ch-meet-pv');
          pv.textContent = previewText(raw, rich);
          var body = el('div', 'display:none;margin-top:6px;font-size:13.5px;line-height:1.55;color:#1e293b;', undefined, 'ch-meet-body');
          richBody(body, rich, raw);
          var xi = el('span', '', '▾', 'ch-meet-xi');
          hd.appendChild(pv); hd.appendChild(xi);
          hd.onclick = function () { toggleMeet(hd, pv, body, xi); };
          mbx.appendChild(hd); mbx.appendChild(body);
        } else {
          mbx.appendChild(el('div', 'font-size:12.5px;color:#94a3b8;', '아직 없음'));
        }
        var ar = el('div', 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;', undefined, 'ch-actions');
        /* 교사모임 기록(수요·주일)은 로그인한 사람이면 누구나 수정한다 — 주일 수정 권한이나 먼저 쓴 서기인지 따지지 않는다 */
        if (!user) { mg.appendChild(mbx); return; }
        if (on) {
          /* 저장·취소는 편집기 안에 있다 */
        } else {
          var eb = el('button', '', '수정하기', 'ch-btn sm'); eb.type = 'button';
          eb.onclick = function () { meetEd = { key: viewKey, f: fld, t: raw }; render(); };
          ar.appendChild(eb);
        }
        mbx.appendChild(ar); mg.appendChild(mbx);
      });
      view.appendChild(mg);
    }
    /* ---------- 공과표(읽기) ---------- */
    /* ---------- 공과표 수정: 편집 중에만 펼친다 (기본 화면에는 표가 없다) ---------- */
    function curricEditBlock() {
      var y = curYear || parse(addDays(viewKey, 6)).getFullYear();
      var bx = el('div', '', undefined, 'ch-wk ch-cur');
      if (!curForm || curFormYear !== y) { curForm = null; curCollect = null; tableForm(y); }
      bx.appendChild(curForm);
      return bx;
    }
    /* ---------- 교사모임 서기: 자유 서술 그대로 + 항목 추가 · 교재 참조 · 지난주 불러오기 · 자동 임시 저장 ---------- */
    var MEET_HEAD = ['일시', '참석', '기도·찬양', '교재 본문', '나눈 내용', '결정·공지사항', '기도제목', '다음 주 준비'];
    function plain(s) { return String(s == null ? '' : s).replace(/\r/g, ''); }
    function draftKey(fld) { return 'church_meet_draft_' + div + '_' + viewKey + '_' + fld; }
    function sanitize(h) {
      var ok = { B: 1, STRONG: 1, I: 1, EM: 1, BR: 1, DIV: 1, P: 1, UL: 1, OL: 1, LI: 1 };
      var box = document.createElement('div');
      function copy(src, dst) {
        [].forEach.call(src.childNodes, function (n) {
          if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); return; }
          if (n.nodeType !== 1) return;
          var tag = String(n.tagName || '').toUpperCase();
          if (tag === 'SCRIPT' || tag === 'STYLE') return;
          if (!ok[tag]) { copy(n, dst); return; }
          var e2 = document.createElement(tag.toLowerCase());
          copy(n, e2); dst.appendChild(e2);
        });
      }
      box.innerHTML = String(h || '');
      var out = document.createElement('div'); copy(box, out);
      return out.innerHTML;
    }
    function richBody(box, html, plainText) {
      if (html && sanitize(html)) { box.innerHTML = sanitize(html); return; }
      box.style.whiteSpace = 'pre-wrap';
      box.textContent = plain(plainText) || '미정';
    }
    function meetEditor(fld, w, raw, rich) {
      var boxEl = el('div');
      /* ① 그 주 교재 참조 (접었다 펼 수 있게) */
      var sd = addDays(viewKey, 6), c = curr[sd] || {}, ls = lessonFor(sd, div) || {}, mk = addDays(sd, -6), ww = data[mk] || {};
      var no = c.no || ls.no || lessonNoFor(sd);
      var ref = el('details', 'margin-bottom:6px;font-size:12.5px;');
      var rs = el('summary', 'cursor:pointer;color:#1d4ed8;font-weight:700;', '📖 이번 주 공과 보기');
      ref.appendChild(rs);
      var rlist = [
        ['과', withLessonNo(keepDef(c[div], ls[div]), no) || '–'],
        ['암송', ww.verse || ls.verse || '–'],
        ['담당', (ww.staff || []).filter(function (x) { return x && x.name; }).map(function (x) { return x.role + ' ' + x.name; }).join(' · ') || '–']
      ];
      rlist.forEach(function (x) { ref.appendChild(el('div', 'margin-top:2px;', '· ' + x[0] + ': ' + x[1])); });
      boxEl.appendChild(ref);

      /* ② 서식 막대 — 굵게 · 목록 · 항목 추가 */
      var bar = el('div', 'display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin-bottom:4px;');
      var ed = el('div', 'min-height:170px;max-height:52vh;overflow:auto;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font-size:14px;line-height:1.55;background:#fff;');
      ed.contentEditable = 'true';
      ed.setAttribute('role', 'textbox');
      ed.setAttribute('aria-multiline', 'true');
      richBody(ed, rich, raw === '미정' ? '' : raw);
      try {
        var bb = el('button', '', 'B', 'ch-btn sm'); bb.type = 'button'; bb.title = '굵게';
        bb.onclick = function () { ed.focus(); try { document.execCommand('bold'); } catch (e) {} };
        var lu = el('button', '', '• 목록', 'ch-btn sm'); lu.type = 'button';
        lu.onclick = function () { ed.focus(); try { document.execCommand('insertUnorderedList'); } catch (e) {} };
        var ad = el('button', '', '＋ 항목', 'ch-btn sm'); ad.type = 'button'; ad.title = '제목 줄 끼워 넣기';
        ad.onclick = function () {
          var cur = ed.innerHTML;
          var pick = prompt('끼워 넣을 항목: ' + MEET_HEAD.join(' / '), MEET_HEAD[4]);
          if (pick == null) return;
          var label = String(pick).trim(); if (!label) return;
          var frag = '<div><b>[' + label.replace(/[<>&]/g, '') + ']</b>&nbsp;</div>';
          ed.focus();
          var okIns = false;
          try { okIns = document.execCommand && document.execCommand('insertHTML', false, frag); } catch (e) {}
          if (!okIns) {
            /* execCommand 를 지원하지 않는 환경(테스트·일부 브라우저): 커서 끝에 붙인다 */
            try { ed.innerHTML = sanitize(cur + frag); } catch (e2) { ed.innerHTML = cur + frag; }
          }
        };
        bar.appendChild(bb); bar.appendChild(lu); bar.appendChild(ad);
      } catch (e) {}
      var pv = el('button', '', '지난주 불러오기', 'ch-btn sm'); pv.type = 'button';
      pv.onclick = function () {
        var prevKey = addDays(viewKey, -7), pw = data[prevKey] || {}, src = String(pw[fld] || pw[fld + 'Html'] || '');
        if (!src) { alert('지난주 회의록이 없습니다.'); return; }
        if (ed.innerText.trim() && !confirm('지금 쓰던 내용 위에 지난주 회의록을 붙여 넣을까요?')) return;
        try { document.execCommand('insertHTML', false, '<div>' + sanitize(String(pw[fld + 'Html'] || '')).replace(/\n/g, '<br>') + '</div>'); }
        catch (e) { ed.innerText = ed.innerText + '\n' + src; }
      };
      bar.appendChild(pv);
      boxEl.appendChild(bar);
      ed.style.marginBottom = '0';
      boxEl.appendChild(ed);

      /* ③ 임시 저장 (로컬) — 4초마다, 앱을 닫아도 살아남는다 */
      var notice = el('div', 'font-size:11.5px;color:#64748b;margin-top:3px;', '');
      boxEl.appendChild(notice);
      var key = draftKey(fld), restored = false;
      try {
        var d0 = JSON.parse(localStorage.getItem(key) || 'null');
        if (d0 && d0.html && d0.html !== sanitize(ed.innerHTML)) {
          ed.innerHTML = sanitize(d0.html); restored = true;
          notice.textContent = '작성 중이던 회의록을 불러왔습니다.';
        }
      } catch (e) {}
      var timer = setInterval(function () {
        if (!document.body.contains(ed)) { clearInterval(timer); return; }
        try { localStorage.setItem(key, JSON.stringify({ html: ed.innerHTML, at: Date.now() })); } catch (e) {}
      }, 4000);
      ed.addEventListener('input', function () {
        try { localStorage.setItem(key, JSON.stringify({ html: ed.innerHTML, at: Date.now() })); } catch (e) {}
      });

      /* ④ 저장 / 취소 */
      var ar = el('div', 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;', undefined, 'ch-actions');
      var ok = el('button', '', '저장', 'ch-btn primary'), no2 = el('button', '', '취소', 'ch-btn');
      ok.type = no2.type = 'button';
      no2.onclick = function () { clearInterval(timer); meetEd = null; render(); };
      ok.onclick = function () {
        if (!user) { alert('교사모임 기록은 로그인한 사람만 저장할 수 있습니다.'); return; }
        ok.disabled = true;
        var text = ed.innerText.replace(/\n{3,}/g, '\n\n').trim();
        var html = sanitize(ed.innerHTML);
        var b = {}, nowT = Date.now();
        b[viewKey + '/' + fld] = text || null;
        b[viewKey + '/' + fld + 'Html'] = html && text ? html : null;
        b[viewKey + '/' + fld + 'By'] = text ? user.name : null;
        b[viewKey + '/sunday'] = addDays(viewKey, 6); b[viewKey + '/updatedAt'] = nowT; b[viewKey + '/updatedBy'] = user.name;
        fetch(C.FB + '/' + PATH + '.json', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
          .then(function (r) { if (!r.ok) throw new Error('서버 오류 (' + r.status + ')'); })
          .then(function () {
            try { localStorage.removeItem(key); } catch (e) {}
            clearInterval(timer); meetEd = null; load();
          })
          .catch(function (er) { ok.disabled = false; alert('저장 실패: ' + er.message); });
      };
      ar.appendChild(ok); ar.appendChild(no2);
      boxEl.appendChild(ar);
      return boxEl;
    }
    /* ---------- 공유: 실제로 카톡에 쓰는 양식 그대로 (제목 · 이번주 기능 · 찬율곡 · 탭 링크) ----------
       예)
         12월 20일(일) 💚초등부 공과💚
         •51과 새 하늘과 새 땅

         💚이번주 기능💚
         • 공과: 김지훈t
         • 찬율: 이수민 선생님

         💚찬율곡💚
         •10.벧엘의 축복 2 / 13.신구약성경목록가(74)

         👇 확인하기
         https://chltjddud083-debug.github.io/CHURCH_SCHOOL/?tab=weekly&div=elem&date=2026-12-20 */
    function shareDateLabel(sk) {
      var d = parse(sk);
      var dow = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
      var y = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '년 ';
      return y + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + dow + ')';
    }
    /* 공유 문구에는 주소를 넣지 않는다 (곡 칸에 붙여 둔 유튜브 링크 등은 떼고, 줄바꿈·겹친 띄어쓰기는 한 칸으로) */
    function shareClean(s) {
      return String(s == null ? '' : s)
        .replace(/https?:\/\/[^\s]+/gi, ' ')
        .replace(/[ \t\u00a0]+/g, ' ')
        .replace(/\s*\n\s*/g, ' ')
        .trim();
    }
    /* 담당자 이름 뒤에 '선생님'을 붙인다 — 이미 '선생님'·'t'가 붙어 있으면 그대로 둔다 */
    function shareTeacher(name) {
      var n = shareClean(name);
      if (!n) return '';
      return /(선생님|선생|쌤|t)$/i.test(n) ? n : n + ' 선생님';
    }
    function shareTemplate(mode) {
      var m = mode === 'full' ? 'full' : 'simple';
      return (shareFmt && typeof shareFmt[m] === 'string') ? shareFmt[m] : SHARE_FMT_DEF[m];
    }
    function buildShareInfo() {
      var w = data[viewKey] || {};
      var sk = addDays(viewKey, 6);
      var cr = curr[sk] || {}, ls = lessonFor(sk, div) || {}, isElem = div === 'elem';
      var noNow = cr.no || ls.no || lessonNoFor(sk);
      var topic = withLessonNo(shareClean(w.topic || keepDef(cr[div], ls[div])), noNow);
      var hymn = shareClean(keepDef(w.hymn, isElem ? ls.hymn : ''));
      var song = shareClean(keepDef(w.song, isElem ? ls.song : ''));
      var dateText = shareDateLabel(sk);
      /* 부서 색 하트: 초등부 초록(💚) · 유치부 노랑(💛) */
      var heart = isElem ? '💚' : '💛';
      /* 이번주 기능: 기본 역할 순서대로, 이름이 등록된 담당자만 한 줄씩 */
      var saved = (w.staff || []).filter(function (s) { return s && String(s.role || '').trim() && shareClean(s.name); });
      var ordered = [], used = [];
      D.roles.forEach(function (r) {
        var f = saved.filter(function (s) { return String(s.role).trim() === r; })[0];
        if (f) { ordered.push(f); used.push(f); }
      });
      saved.forEach(function (s) { if (used.indexOf(s) < 0) ordered.push(s); });
      var staffLines = ordered.map(function (s) { return '• ' + String(s.role).trim() + ': ' + shareTeacher(s.name); }).join('\n');
      /* 곡 블록: 찬율 + 노래로 외우는 암송(유치부는 체조)을 한 줄로, 링크는 넣지 않는다 */
      var songs = [];
      if (hymn) songs.push(hymn);
      if (song) songs.push(song);
      var url = C.weeklyUrl ? C.weeklyUrl(div, sk) : (C.APP_URL || 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/') + '?tab=weekly&div=' + div + '&date=' + sk;
      var vals = {
        '날짜': dateText,
        '부서': D.name,
        '하트': heart,
        '공과': topic,
        '기능': staffLines,
        '찬율곡': songs.join(' / '),
        '곡제목': (isElem || hymn ? '찬율곡' : D.songCol),
        '링크': url
      };
      var templates = { simple: shareTemplate('simple'), full: shareTemplate('full') };
      var text = shareTmplRender(templates.full, vals);
      var textSimple = shareTmplRender(templates.simple, vals);
      return {
        div: div, divName: D.name, date: sk, dateText: dateText, url: url,
        title: '광양교회 ' + D.name + ' ' + dateText + ' 주일 안내',
        text: text, textFull: text, textSimple: textSimple,
        values: vals, templates: templates
      };
    }
    function showShareToast(msg) {
      var t = document.getElementById('chShareToast');
      if (!t) { t = el('div', '', undefined, 'ch-share-toast'); t.id = 'chShareToast'; document.body.appendChild(t); }
      t.textContent = msg;
      clearTimeout(showShareToast._t);
      showShareToast._t = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
    }
    function legacyCopy(text) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta); ta.select();
        if (ta.setSelectionRange) ta.setSelectionRange(0, text.length);
        var ok = !!(document.execCommand && document.execCommand('copy'));
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
    var shareOv = null, shareMode = 'simple';
    function shareKeyHandler(e) { if (e.key === 'Escape' || e.keyCode === 27) closeShareModal(); }
    function closeShareModal() {
      var o = shareOv; shareOv = null;
      if (!o) return;
      if (window.MH) window.MH.close(o);
      if (o.parentNode) o.parentNode.removeChild(o);
      document.removeEventListener('keydown', shareKeyHandler);
    }
    /* 공유 모달: [간단 링크](기본·앱 유도) / [전체 양식](보조) 탭으로 미리 보고, 문구를 직접 고치거나 양식 자체를 편집·저장한다 */
    function openShareModal(info) {
      closeShareModal();
      shareMode = 'simple';   /* 기본은 앱으로 들어오게 하는 간단 링크 */
      var dps = info.values || {};
      var draft = { simple: info.textSimple, full: info.textFull };
      var saved = {
        simple: (info.templates && info.templates.simple) || SHARE_FMT_DEF.simple,
        full: (info.templates && info.templates.full) || SHARE_FMT_DEF.full
      };
      var editing = { simple: false, full: false };
      var editBuf = { simple: '', full: '' };
      var ov = el('div', '', undefined, 'ch-share-ov');
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '공유');
      var card = el('div', '', undefined, 'ch-share-card');
      var hd = el('div', '', undefined, 'ch-share-hd');
      hd.appendChild(el('strong', '', '🔗 공유'));
      var xb = el('button', '', '✕', 'ch-share-x'); xb.type = 'button'; xb.setAttribute('aria-label', '닫기');
      xb.onclick = function () { closeShareModal(); };
      hd.appendChild(xb); card.appendChild(hd);
      var bd = el('div', '', undefined, 'ch-share-bd');
      /* 카톡에 링크를 붙였을 때 보이는 미리보기 카드 (간단 링크 모드에서 이 카드가 깔끔하게 뜬다) */
      var prev = el('div', '', undefined, 'ch-share-prev');
      var im = document.createElement('img'); im.className = 'ch-share-thumb'; im.src = 'og-card.png'; im.alt = ''; prev.appendChild(im);
      var ptx = el('div', '', undefined, 'ch-share-ptx');
      ptx.appendChild(el('div', '', '광양교회 교회학교', 'ch-share-ptitle'));
      ptx.appendChild(el('div', '', '이번 주 주일 교회학교 공과·찬율·담당자 및 일정 확인', 'ch-share-pdesc'));
      prev.appendChild(ptx); bd.appendChild(prev);
      /* 탭: 간단 링크(기본·앱 유도) / 전체 양식(필요할 때 보조) */
      var tabs = el('div', '', undefined, 'ch-share-tabs');
      tabs.setAttribute('role', 'tablist');
      var tSimple = el('button', '', '간단 링크', 'ch-share-tab'); tSimple.type = 'button'; tSimple.setAttribute('role', 'tab');
      var tFull = el('button', '', '전체 양식', 'ch-share-tab'); tFull.type = 'button'; tFull.setAttribute('role', 'tab');
      tabs.appendChild(tSimple); tabs.appendChild(tFull); bd.appendChild(tabs);
      var hint = el('div', '', '', 'ch-share-hint'); bd.appendChild(hint);

      /* 양식 편집: 부서 공통 템플릿(문구·이모지·줄바꿈·띄어쓰기)을 고치고 {치환자}는 고정값으로 지킨다 */
      var fmtBar = el('div', '', undefined, 'ch-share-fmtbar');
      var editBtn = el('button', '', '⚙ 양식 편집', 'ch-btn sm ch-share-fmtbtn'); editBtn.type = 'button'; editBtn.id = 'chShareFmtEdit';
      var fmtState = el('span', '', '', 'ch-share-fmtstate');
      fmtBar.appendChild(editBtn); fmtBar.appendChild(fmtState); bd.appendChild(fmtBar);
      var tokWrap = el('div', '', undefined, 'ch-share-tokens');
      tokWrap.appendChild(el('div', '', '고정 치환자 · 누르면 커서 자리에 들어가요', 'ch-share-tokens-label'));
      var tokenBtns = {};
      SHARE_FMT_TOKENS.forEach(function (k) {
        var b = el('button', '', '{' + k + '}', 'ch-share-token'); b.type = 'button';
        b.title = SHARE_FMT_DESC[k] || '';
        b.setAttribute('aria-label', k + ' 치환자 넣기');
        b.onmousedown = function (e) { if (e && e.preventDefault) e.preventDefault(); };
        b.onclick = function () { insertToken(k); };
        tokenBtns[k] = b; tokWrap.appendChild(b);
      });
      bd.appendChild(tokWrap);
      var fmtNote = el('div', '', '위의 파란 {치환자} 칩은 앱이 채우는 고정 부분이라 지워지면 저장되지 않아요. 문구·이모지·줄바꿈·띄어쓰기는 자유롭게 고치세요.', 'ch-share-fmtnote');
      bd.appendChild(fmtNote);
      var fmtErr = el('div', '', '', 'ch-share-fmterr'); fmtErr.style.display = 'none'; bd.appendChild(fmtErr);

      var ta = document.createElement('textarea');
      ta.className = 'ch-share-text';
      ta.setAttribute('aria-label', '공유할 문구');
      ta.spellcheck = false;
      bd.appendChild(ta);
      var live = el('div', '', undefined, 'ch-share-live');
      live.appendChild(el('div', '', '👀 미리보기', 'ch-share-live-t'));
      var liveTxt = el('div', '', '', 'ch-share-live-p');
      live.appendChild(liveTxt); bd.appendChild(live);
      var fmtActs = el('div', '', undefined, 'ch-share-fmtacts');
      var saveBtn = el('button', '', '💾 양식 저장', 'ch-btn primary'); saveBtn.type = 'button';
      var resetBtn = el('button', '', '↺ 기본값으로 되돌리기', 'ch-btn'); resetBtn.type = 'button';
      var cancelBtn = el('button', '', '취소', 'ch-btn'); cancelBtn.type = 'button';
      fmtActs.appendChild(saveBtn); fmtActs.appendChild(resetBtn); fmtActs.appendChild(cancelBtn);
      card.appendChild(bd); card.appendChild(fmtActs);

      function curText() {
        if (editing[shareMode]) return shareTmplRender(editBuf[shareMode], dps);
        return draft[shareMode];
      }
      function updateTokenChips() {
        var ed = !!editing[shareMode];
        var cur = ed ? String(editBuf[shareMode] || '') : '';
        var req = SHARE_FMT_REQ[shareMode] || [];
        SHARE_FMT_TOKENS.forEach(function (k) {
          var b = tokenBtns[k], has = cur.indexOf('{' + k + '}') >= 0;
          b.className = 'ch-share-token' + (ed && !has && req.indexOf(k) >= 0 ? ' miss' : '');
          b.title = (SHARE_FMT_DESC[k] || '') + (ed ? (has ? ' · 사용 중' : ' · 누르면 넣기') : '');
        });
      }
      function fitRows() {
        if (editing[shareMode]) {
          var lines = String(ta.value || '').split('\n').length;
          ta.rows = Math.max(10, Math.min(14, lines + 2));
        } else {
          /* 줄바꿈으로 늘어난 만큼 칸을 키워 '👇 확인하기'+링크까지 한 번에 보이게 (카드가 길면 본문만 스크롤) */
          ta.rows = shareMode === 'simple' ? 5 : 12;
          for (var i = 0; i < 10 && ta.scrollHeight > ta.clientHeight + 22; i++) ta.rows += 1;
        }
      }
      function paint() {
        var simple = shareMode === 'simple';
        var ed = !!editing[shareMode];
        tFull.className = 'ch-share-tab' + (simple ? '' : ' on');
        tSimple.className = 'ch-share-tab' + (simple ? ' on' : '');
        tFull.setAttribute('aria-selected', simple ? 'false' : 'true');
        tSimple.setAttribute('aria-selected', simple ? 'true' : 'false');
        ta.value = ed ? editBuf[shareMode] : draft[shareMode];
        ta.className = 'ch-share-text' + (simple ? ' short' : '') + (ed ? ' editing' : '');
        ta.setAttribute('aria-label', ed ? '공유 양식 편집' : '공유할 문구');
        hint.textContent = ed
          ? (simple ? '간단 링크 양식의 문구·줄바꿈·띄어쓰기를 고칩니다. 저장하면 초등부·유치부에 함께 적용됩니다.' : '전체 양식의 문구·줄바꿈·띄어쓰기를 고칩니다. 저장하면 초등부·유치부에 함께 적용됩니다.')
          : (simple ? '이 짧은 안내 + 링크만 보내고, 자세한 건 앱에서 보게 합니다. 칸에서 바로 고쳐도 됩니다.' : '공과·이번주 기능·찬율곡까지 전부 적어서 보내는 양식입니다. 칸에서 바로 고쳐도 됩니다.');
        editBtn.style.display = ed ? 'none' : '';
        fmtState.textContent = ed ? '편집 중 · 두 부서 공통' : (saved[shareMode] !== SHARE_FMT_DEF[shareMode] ? '저장된 양식 사용 중 · 두 부서 공통' : '기본 양식 · 두 부서 공통');
        tokWrap.style.display = ed ? '' : 'none';
        fmtNote.style.display = ed ? '' : 'none';
        fmtActs.style.display = ed ? 'flex' : 'none';
        acts.style.display = ed ? 'none' : '';
        prev.style.display = ed ? 'none' : '';
        live.style.display = ed ? '' : 'none';
        if (ed) liveTxt.textContent = shareTmplRender(editBuf[shareMode], dps);
        updateTokenChips();
        fitRows();
      }
      function showFmtError(msg) { fmtErr.textContent = msg; fmtErr.style.display = msg ? '' : 'none'; }
      function enterEdit() {
        editing[shareMode] = true;
        editBuf[shareMode] = saved[shareMode] || SHARE_FMT_DEF[shareMode];
        showFmtError('');
        paint();
        try { ta.focus(); var p = ta.value.length; ta.setSelectionRange(p, p); } catch (e) {}
      }
      function cancelEdit() {
        editing[shareMode] = false;
        editBuf[shareMode] = '';
        showFmtError('');
        paint();
      }
      function resetEdit() {
        editBuf[shareMode] = SHARE_FMT_DEF[shareMode];
        showFmtError('');
        paint();
        showShareToast('기본 양식을 불러왔습니다. 💾 양식 저장을 눌러 주세요.');
        try { ta.focus(); } catch (e) {}
      }
      function insertToken(k) {
        if (!editing[shareMode]) return;
        var t = '{' + k + '}', v = ta.value;
        var s = typeof ta.selectionStart === 'number' ? ta.selectionStart : v.length;
        var e = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : s;
        ta.value = v.slice(0, s) + t + v.slice(e);
        editBuf[shareMode] = ta.value;
        var pos = s + t.length;
        try { ta.focus(); ta.setSelectionRange(pos, pos); } catch (er) {}
        showFmtError('');
        liveTxt.textContent = shareTmplRender(editBuf[shareMode], dps);
        updateTokenChips();
      }
      function saveTemplate() {
        var mode = shareMode;
        var tmpl = String(editBuf[mode] == null ? '' : editBuf[mode]).replace(/\r\n?/g, '\n');
        var miss = shareTmplMissing(tmpl, mode);
        if (miss.length) {
          showFmtError('고정 치환자가 빠졌습니다: ' + miss.map(function (k) { return '{' + k + '}'; }).join(', '));
          updateTokenChips();
          showShareToast('고정 치환자는 지울 수 없습니다.');
          return;
        }
        saveBtn.disabled = true; resetBtn.disabled = true; cancelBtn.disabled = true;
        var payload = { updatedAt: Date.now() };
        payload[mode] = tmpl;
        if (user && user.name) payload.updatedBy = user.name;
        fetch(C.FB + '/' + SHARE_FMT_PATH + '.json', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
          .then(function (r) {
            if (!r.ok) {
              return r.text().then(function (t) {
                var msg = ''; try { var j = JSON.parse(t); msg = (j && j.error) || ''; } catch (e) {}
                throw new Error('서버 오류 (' + r.status + ')' + (msg ? ' — ' + msg : ''));
              }, function () { throw new Error('서버 오류 (' + r.status + ')'); });
            }
            return r.json();
          })
          .then(function () {
            if (!shareFmt || typeof shareFmt !== 'object') shareFmt = {};
            shareFmt[mode] = tmpl; shareFmt.updatedAt = payload.updatedAt; if (payload.updatedBy) shareFmt.updatedBy = payload.updatedBy;
            saved[mode] = tmpl;
            if (!info.templates) info.templates = {};
            info.templates[mode] = tmpl;
            var out = shareTmplRender(tmpl, dps);
            draft[mode] = out;
            if (mode === 'simple') info.textSimple = out; else { info.text = out; info.textFull = out; }
            editing[mode] = false; editBuf[mode] = '';
            saveBtn.disabled = false; resetBtn.disabled = false; cancelBtn.disabled = false;
            showFmtError(''); paint();
            showShareToast('양식을 저장했습니다. 초등부·유치부에 함께 적용됩니다.');
          })
          .catch(function (e) {
            saveBtn.disabled = false; resetBtn.disabled = false; cancelBtn.disabled = false;
            showFmtError('저장 실패: ' + e.message);
            showShareToast('양식을 저장하지 못했습니다.');
          });
      }
      ta.oninput = function () {
        if (editing[shareMode]) {
          editBuf[shareMode] = ta.value;
          showFmtError('');
          liveTxt.textContent = shareTmplRender(ta.value, dps);
          updateTokenChips();
        } else {
          draft[shareMode] = ta.value;
        }
        fitRows();
      };
      editBtn.onclick = enterEdit;
      saveBtn.onclick = saveTemplate;
      resetBtn.onclick = resetEdit;
      cancelBtn.onclick = cancelEdit;
      tFull.onclick = function () { shareMode = 'full'; showFmtError(''); paint(); };
      tSimple.onclick = function () { shareMode = 'simple'; showFmtError(''); paint(); };
      var acts = el('div', '', undefined, 'ch-share-acts');
      var cp = el('button', '', '📋 복사하기', 'ch-btn primary'); cp.type = 'button';
      cp.onclick = function () {
        var t = curText(), simple = shareMode === 'simple';
        function ok() { showShareToast(simple ? '링크를 복사했습니다. 카톡에 붙여넣어 주세요.' : '공유 문구를 복사했습니다. 카톡에 붙여넣어 주세요.'); }
        function manual() { ta.focus(); ta.select(); showShareToast('문구를 길게 눌러 복사해 주세요.'); }
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(t).then(ok, function () { if (legacyCopy(t)) ok(); else manual(); });
            return;
          }
        } catch (e) {}
        if (legacyCopy(t)) ok(); else manual();
      };
      acts.appendChild(cp);
      if (typeof navigator.share === 'function') {
        var sb = el('button', '', '📤 공유하기', 'ch-btn'); sb.type = 'button';
        sb.onclick = function () {
          try {
            var pr = navigator.share({ title: info.title, text: curText() });
            if (pr && pr.catch) pr.catch(function (e) { if (!e || e.name !== 'AbortError') showShareToast('공유를 열 수 없습니다. 복사하기를 눌러 주세요.'); });
          } catch (e) { showShareToast('공유를 열 수 없습니다. 복사하기를 눌러 주세요.'); }
        };
        acts.appendChild(sb);
      }
      var cl = el('button', '', '닫기', 'ch-btn'); cl.type = 'button'; cl.onclick = function () { closeShareModal(); };
      acts.appendChild(cl); card.appendChild(acts);
      paint();
      ov.appendChild(card);
      ov.onclick = function (e) { if (e.target === ov) closeShareModal(); };
      document.body.appendChild(ov);
      shareOv = ov;
      paint();   /* 문서에 붙기 전에는 높이를 몰라서, 붙인 뒤 다시 한 번 칸 높이를 맞춘다 */
      document.addEventListener('keydown', shareKeyHandler);
      if (window.MH) window.MH.open(ov, closeShareModal);
    }
    /* 🔗 공유: 먼저 미리보기 모달을 열고, 거기서 공유하기/복사하기를 고르게 한다 (데스크톱·모바일 동일) */
    function doShare() {
      var info = buildShareInfo();
      C.lastShareInfo = info;
      openShareModal(info);
      return info;
    }
    C._weeklyShare = doShare;
    C.weeklyShareInfo = buildShareInfo;
    load();
    C.watch(view, [PATH, 'church_curriculum', SHARE_FMT_PATH, 'church_teacher_att', 'church_teachers'], load, function () { return !!(editing || meetEd || shareOv); });
  };
})();
