// 1222-154 검증: 자동완성 드롭다운은 맞는 항목이 없으면 만들지 않고, 열려 있던 목록도 즉시 닫는다
// usage: node test/unit_1222_154.js
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('/workspace/jstest/node_modules/jsdom');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const results = [];
function ok(name, pass, detail) {
  results.push({ name, pass: !!pass });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 400)));
}

function makeDom() {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="app"></div></body></html>',
    { url: 'https://church.example/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.CH = {
    el: function (tag, css, text, cls) {
      const e = w.document.createElement(tag);
      if (css) e.style.cssText = css;
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    }
  };
  w.eval(read('autocomplete.js'));
  return w;
}

(function autocompleteEmptyTests() {
  const src = read('autocomplete.js');
  ok('소스: 빈 목록 안내 분기와 문구가 제거됐다', src.indexOf('맞는 항목이 없습니다.') < 0 && src.indexOf('ch-ac-empty') < 0, null);
  ok('소스: rank 직후 0건이면 closeList 후 반환한다', /var items = rank\([^;]+;\s*if \(!items\.length\) \{ closeList\(\); return; \}/.test(src), null);

  const w = makeDom();
  const doc = w.document;
  const entries = [
    { value: '사과', label: '사과' },
    { value: '사랑', label: '사랑' },
    { value: '포도', label: '포도' }
  ];
  const input = doc.createElement('input');
  doc.body.appendChild(input);
  w.CH.ac.attach(input, entries);
  let inputEvents = 0;
  input.addEventListener('input', (e) => { if (e.isTrusted === false) inputEvents++; });

  const list = () => doc.querySelector('.ch-ac-list');
  const itemTexts = () => Array.from(doc.querySelectorAll('.ch-ac-item')).map((b) => b.textContent);
  const fire = (v) => { input.value = v; input.dispatchEvent(new w.Event('input', { bubbles: true })); };

  /* 1) 맞는 항목이 있으면 기존처럼 목록을 만들고 표시한다 */
  fire('사');
  ok('항목 있음: .ch-ac-list 표시', !!list(), null);
  ok('항목 있음: 맞는 항목만 표시(사과·사랑)', itemTexts().length === 2 && itemTexts().some((t) => t.indexOf('사과') >= 0) && itemTexts().some((t) => t.indexOf('사랑') >= 0), itemTexts());
  ok('항목 있음: role=listbox·aria-expanded=true·aria-controls 연결', !!list() && list().getAttribute('role') === 'listbox' && input.getAttribute('aria-expanded') === 'true' && input.getAttribute('aria-controls') === 'chAcList' && list().id === 'chAcList', { expanded: input.getAttribute('aria-expanded'), controls: input.getAttribute('aria-controls') });

  /* 2) 항목을 클릭하면 값이 채워지고 input 이벤트가 발생한다 */
  const beforeEvents = inputEvents;
  const clickTarget = Array.from(doc.querySelectorAll('.ch-ac-item')).find((b) => b.textContent.indexOf('사랑') >= 0);
  if (clickTarget) clickTarget.click();
  ok('항목 선택: 클릭한 값으로 채워진다', input.value === '사랑', input.value);
  ok('항목 선택: input 이벤트가 발생한다', inputEvents > beforeEvents, { beforeEvents, after: inputEvents });
  w.CH.ac.close();

  /* 3) 처음부터 맞는 항목이 없으면 목록을 만들지 않는다 */
  fire('없는검색');
  ok('항목 없음(처음부터): .ch-ac-list DOM 없음', !list(), null);
  ok('항목 없음(처음부터): aria-expanded=false', input.getAttribute('aria-expanded') === 'false', input.getAttribute('aria-expanded'));
  ok('항목 없음(처음부터): 빈 목록·안내 문구 없음', doc.querySelectorAll('.ch-ac-empty').length === 0 && doc.body.textContent.indexOf('맞는 항목이 없습니다.') < 0, null);

  /* 4) 열려 있던 목록에서 입력을 바꿔 0건이 되면 즉시 닫힌다 */
  fire('사');
  const wasOpen = !!list();
  fire('zzz-no-match');
  ok('열린 뒤 0건: 목록이 즉시 닫힌다', wasOpen && !list(), { wasOpen, after: !!list() });
  ok('열린 뒤 0건: aria-expanded=false', input.getAttribute('aria-expanded') === 'false', input.getAttribute('aria-expanded'));

  /* 5) 다른 입력칸으로 옮겼을 때 0건이어도 기존 목록은 닫힌다 */
  const input2 = doc.createElement('input');
  doc.body.appendChild(input2);
  w.CH.ac.attach(input2, entries);
  fire('사');
  input2.value = 'zzz-no-match';
  input2.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok('다른 입력칸 0건: 열려 있던 기존 목록도 닫힌다', !list(), null);

  /* 6) 키보드 이동·Enter 선택은 그대로 유지된다 */
  fire('사');
  const second = itemTexts()[1];
  input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  const active = doc.querySelector('.ch-ac-item.on');
  ok('키보드: ArrowDown 으로 다음 항목 활성화', !!active && active.textContent === second, active && active.textContent);
  input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  ok('키보드: Enter 로 활성 항목 선택', input.value === second, input.value);
  w.CH.ac.close();

  /* 7) 캐시 버전 */
  const html = read('index.html'), sw = read('sw.js');
  ok('index.html 캐시 버전 1222-154, 1222-153 없음', /autocomplete\.js\?v=1222-154/.test(html) && html.indexOf('1222-153') < 0, (html.match(/autocomplete\.js\?v=[^"']+/) || [''])[0]);
  ok('sw.js 캐시 버전 1222-154, 1222-153 없음', /var VERSION = "1222-154";/.test(sw) && sw.indexOf('1222-153') < 0, (sw.match(/var VERSION = "[^"]+";/) || [''])[0]);
})();

const pass = results.filter((r) => r.pass).length;
console.log('\n' + pass + '/' + results.length + ' 통과');
process.exit(pass === results.length ? 0 : 1);
