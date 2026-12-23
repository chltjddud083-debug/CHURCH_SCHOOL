import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const swSrc = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const SCOPE = 'https://chltjddud083-debug.github.io/CHURCH_SCHOOL/';

function loadSw(clientsStub, onNotify) {
  const handlers = {};
  const sandbox = {
    console, URL, Promise,
    location: { origin: 'https://chltjddud083-debug.github.io' },
    caches: { open: async () => ({ put: async () => {} }), match: async () => undefined },
    fetch: async () => ({ ok: true, clone() { return this; } }),
    clients: clientsStub,
  };
  sandbox.self = sandbox;
  sandbox.self.registration = { scope: SCOPE, showNotification: async (t, o) => { if (onNotify) onNotify(t, o); } };
  sandbox.self.addEventListener = (name, fn) => { handlers[name] = fn; };
  sandbox.self.skipWaiting = () => {};
  sandbox.self.clients = clientsStub;
  vm.createContext(sandbox);
  vm.runInContext(swSrc, sandbox);
  return handlers;
}

async function click(handlers, url) {
  let waited;
  handlers.notificationclick({
    notification: { close() {}, data: { url } },
    waitUntil(p) { waited = p; },
  });
  await waited;
}

test('알림 클릭: 인터넷 탭이 열려 있어도 그 탭을 끌어오지 않고 앱 주소로 openWindow 한다', async () => {
  const calls = [];
  const tab = {
    url: SCOPE + 'index.html',
    navigate: async (u) => { calls.push(['navigate', u]); return tab; },
    focus: async () => { calls.push(['focus']); },
  };
  const handlers = loadSw({
    matchAll: async () => [tab],
    openWindow: async (u) => { calls.push(['openWindow', u]); return { url: u }; },
  });
  await click(handlers, './index.html?push=notice');
  assert.deepEqual(calls, [['openWindow', SCOPE + 'index.html?push=notice']]);
});

test('알림 클릭: 담당자 딥링크도 앱 주소 그대로 연다', async () => {
  const calls = [];
  const handlers = loadSw({
    matchAll: async () => [],
    openWindow: async (u) => { calls.push(u); return { url: u }; },
  });
  await click(handlers, './index.html?tab=weekly&div=elem&date=2026-12-27');
  assert.deepEqual(calls, [SCOPE + 'index.html?tab=weekly&div=elem&date=2026-12-27']);
});

test('알림 클릭: 스코프 밖 주소는 앱 첫 화면으로 연다', async () => {
  const calls = [];
  const handlers = loadSw({
    matchAll: async () => [],
    openWindow: async (u) => { calls.push(u); return { url: u }; },
  });
  await click(handlers, 'https://example.com/evil');
  assert.deepEqual(calls, [SCOPE + 'index.html']);
});

test('알림 클릭: openWindow가 막히면( null ) 열려 있는 앱 창을 앞으로 가져온다', async () => {
  const calls = [];
  const win = { url: SCOPE + 'index.html', focus: async () => { calls.push('focus'); } };
  const handlers = loadSw({
    matchAll: async () => [win],
    openWindow: async () => null,
  });
  await click(handlers, './index.html?push=notice');
  assert.deepEqual(calls, ['focus']);
});

test('푸시 수신: 상태바 배지는 투명 실루엣 badge-96.png, 큰 아이콘은 icon-192.png', async () => {
  const shown = [];
  const handlers = loadSw(
    { matchAll: async () => [], openWindow: async () => null },
    (title, opts) => shown.push([title, opts])
  );
  let waited;
  handlers.push({
    data: { json: () => ({ data: { title: '담당자 알림', body: '주일 담당이에요', url: './index.html?tab=weekly', kind: 'duty' } }) },
    waitUntil(p) { waited = p; },
  });
  await waited;
  assert.equal(shown.length, 1);
  assert.equal(shown[0][1].badge, 'badge-96.png');
  assert.equal(shown[0][1].icon, 'icon-192.png');
});
