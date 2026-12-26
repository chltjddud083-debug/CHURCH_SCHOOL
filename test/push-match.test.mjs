import { test } from 'node:test';
import assert from 'node:assert';
import { staffNames, mondayKeyKst, pickTargets } from '../tools/send-push.mjs';

test('staffNames: 선생님·두 명 표기', () => {
  assert.deepEqual(staffNames('홍길동 선생님'), ['홍길동']);
  assert.deepEqual(staffNames('홍길동·김철수'), ['홍길동', '김철수']);
});
test('mondayKeyKst: 수요일이면 그 주 월요일', () => {
  // 2026-12-23(수) 09:00 KST = 2026-12-23T00:00Z
  assert.equal(mondayKeyKst(new Date('2026-12-23T00:00:00Z')), '2026-12-21');
});
test('pickTargets: 토큰 있는 담당자만, 부서 일치', () => {
  const users = {
    a: { name: '홍길동', dept: '초등부', fcmTokens: { t1: { token: 'TOK1' } } },
    b: { name: '김철수', dept: '유치부', fcmTokens: { t2: { token: 'TOK2' } } },
    c: { name: '이영희', dept: '초등부' },
  };
  const out = pickTargets(users, {
    elem: [{ role: '공과', name: '홍길동 선생님' }, { role: '찬양', name: '김철수' }, { role: '기도', name: '이영희' }],
    kinder: [{ role: '공과', name: '김철수' }],
  });
  assert.equal(out.length, 2);
  assert.equal(out[0].tokens[0], 'TOK1');
  assert.equal(out[1].dept, '유치부');
});

import { pickNoticeTargets } from '../tools/send-push.mjs';
test('pickTargets: 담당자 알림 끈 회원 제외', () => {
  const users = { a: { name: '홍길동', dept: '초등부', pushPrefs: { duty: false }, fcmTokens: { t1: { token: 'TOK1' } } } };
  assert.equal(pickTargets(users, { elem: [{ role: '공과', name: '홍길동' }] }).length, 0);
});
test('pickNoticeTargets: 공지 끈 회원·다른 부서 제외', () => {
  const users = {
    a: { name: '홍길동', dept: '초등부', fcmTokens: { t1: { token: 'TOK1' } } },
    b: { name: '김철수', dept: '유치부', fcmTokens: { t2: { token: 'TOK2' } } },
    c: { name: '이영희', dept: '초등부', pushPrefs: { notice: false }, fcmTokens: { t3: { token: 'TOK3' } } },
  };
  assert.deepEqual(pickNoticeTargets(users, 'elem').map((x) => x.name), ['홍길동']);
  assert.equal(pickNoticeTargets(users, 'all').length, 2);
});

import { pushLink } from '../tools/send-push.mjs';
test('pushLink: 공지/담당자 딥링크', () => {
  assert.equal(pushLink('notice'), './index.html?push=notice');
  assert.equal(pushLink('duty', 'elem', '2026-12-27'), './index.html?tab=weekly&div=elem&date=2026-12-27');
  assert.equal(pushLink('duty', 'kinder', '2026-12-27'), './index.html?tab=weekly&div=kinder&date=2026-12-27');
  assert.equal(pushLink(''), './index.html');
});
test('pickTargets: div 포함', () => {
  const users = { a: { name: '홍길동', dept: '초등부', fcmTokens: { t1: { token: 'TOK1' } } } };
  assert.equal(pickTargets(users, { elem: [{ role: '공과', name: '홍길동' }] })[0].div, 'elem');
});

import { parseFcmError, isExpiredToken, tokenDeletePath, tokenItemsOf } from '../tools/send-push.mjs';
test('pickTargets: 같은 이름이 여러 명이면 부서에 맞는 모두에게 보낸다', () => {
  const users = {
    a1: { name: '홍길동', dept: '초등부', fcmTokens: { t1: { token: 'TOK_E1', ua: 'UA-E1' } } },
    a2: { name: '홍길동', dept: '초등부', fcmTokens: { t2: { token: 'TOK_E2', ua: 'UA-E2' } } },
    a3: { name: '홍길동', dept: '유치부', fcmTokens: { t3: { token: 'TOK_K1', ua: 'UA-K1' } } },
  };
  const out = pickTargets(users, { elem: [{ role: '공과', name: '홍길동 선생님' }] });
  assert.equal(out.length, 2);
  assert.deepEqual(out.map((x) => x.tokens[0]).sort(), ['TOK_E1', 'TOK_E2']);
  assert.ok(out.every((x) => x.userKey && x.tokenItems.length === 1 && x.tokenItems[0].key));
  const kid = pickTargets(users, { kinder: [{ role: '공과', name: '홍길동' }] });
  assert.equal(kid.length, 1);
  assert.equal(kid[0].tokens[0], 'TOK_K1');
});
test('pickNoticeTargetsDetailed: 토큰키·UA 를 함께 넘긴다', () => {
  const users = { a: { name: '홍길동', dept: '초등부', fcmTokens: { tkA: { token: 'TOK1', ua: 'SamsungBrowser/1' } } } };
  const { targets } = pickNoticeTargetsDetailed(users, 'elem');
  assert.equal(targets[0].tokenItems[0].key, 'tkA');
  assert.equal(targets[0].tokenItems[0].ua, 'SamsungBrowser/1');
  assert.equal(tokenItemsOf(users.a)[0].token, 'TOK1');
});
test('parseFcmError: UNREGISTERED / 404 / NOT_FOUND 는 만료 토큰으로 판단', () => {
  const body = JSON.stringify({
    error: {
      code: 404, status: 'NOT_FOUND', message: 'Requested entity was not found.',
      details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: 'UNREGISTERED' }],
    },
  });
  const p = parseFcmError(404, body);
  assert.equal(p.code, 'UNREGISTERED');
  assert.equal(p.message, 'Requested entity was not found.');
  assert.equal(p.unregistered, true);
  assert.equal(parseFcmError(400, { error: { status: 'INVALID_ARGUMENT', details: [{ errorCode: 'INVALID_ARGUMENT' }], message: 'bad' } }).unregistered, false);
  assert.equal(parseFcmError(500, 'Internal error').unregistered, false);
  assert.equal(isExpiredToken(404, '', ''), true);
  assert.equal(isExpiredToken(400, '', 'NOT_FOUND'), true);
  assert.equal(isExpiredToken(400, 'UNREGISTERED', ''), true);
  assert.equal(isExpiredToken(401, '', 'UNAUTHENTICATED'), false);
});
test('tokenDeletePath: 회원 키와 토큰 키를 인코딩해 경로를 만든다', () => {
  assert.equal(tokenDeletePath('u_ab', 'tk1'), 'church_users/u_ab/fcmTokens/tk1');
});

import { pickNoticeTargetsDetailed, queueDecision, QUEUE_MAX_TRIES } from '../tools/send-push.mjs';
test('pickNoticeTargetsDetailed: 제외 사유별 인원', () => {
  const users = {
    a: { name: '홍길동', dept: '초등부', fcmTokens: { t1: { token: 'TOK1' } } },
    b: { name: '김철수', dept: '유치부', fcmTokens: { t2: { token: 'TOK2' } } },
    c: { name: '이영희', dept: '초등부', pushPrefs: { notice: false }, fcmTokens: { t3: { token: 'TOK3' } } },
    d: { name: '박민수', dept: '초등부' },
    e: { name: '최삭제', dept: '초등부', deletedAt: 1, fcmTokens: { t4: { token: 'TOK4' } } },
  };
  const r = pickNoticeTargetsDetailed(users, 'elem');
  assert.deepEqual(r.targets.map((x) => x.name), ['홍길동']);
  assert.deepEqual(r.excluded, { deleted: 1, off: 1, dept: 1, noToken: 1 });
});
test('queueDecision: 대상 0명/전부 실패는 유지, 한계 초과 시 삭제', () => {
  assert.equal(queueDecision({ targetCount: 0, sent: 0, failed: 0, tries: 0 }).keep, true);
  assert.equal(queueDecision({ targetCount: 3, sent: 0, failed: 3, tries: 0 }).keep, true);
  assert.equal(queueDecision({ targetCount: 0, sent: 0, failed: 0, tries: QUEUE_MAX_TRIES - 1 }).keep, false);
  assert.equal(queueDecision({ targetCount: 3, sent: 1, failed: 2, tries: 0 }).keep, false);
  assert.equal(queueDecision({ targetCount: 3, sent: 3, failed: 0, tries: 0 }).tries, 1);
});

import { buildMessage, dutyRetryWindow, dutyDecision, kstDateKey } from '../tools/send-push.mjs';
test('buildMessage: 모든 플랫폼 최고 우선순위', () => {
  const m = buildMessage('TOK', '제목', '본문', 'duty', 'elem', '2026-12-27').message;
  assert.equal(m.android.priority, 'high');
  assert.equal(m.apns.headers['apns-priority'], '10');
  assert.equal(m.webpush.headers.Urgency, 'high');
  assert.equal(m.data.url, './index.html?tab=weekly&div=elem&date=2026-12-27');
});
test('dutyRetryWindow: 월·수 09:05~12:00 KST만', () => {
  assert.equal(dutyRetryWindow(new Date('2026-12-23T00:10:00Z')), true);  // 수 09:10 KST
  assert.equal(dutyRetryWindow(new Date('2026-12-23T03:00:00Z')), false); // 수 12:00 KST
  assert.equal(dutyRetryWindow(new Date('2026-12-24T00:10:00Z')), false); // 목
  assert.equal(kstDateKey(new Date('2026-12-23T00:10:00Z')), '2026-12-23');
});
test('dutyDecision: 성공하면 완료, 0명이면 재시도 후 포기', () => {
  assert.equal(dutyDecision({ record: null, targetCount: 1, sent: 2, failed: 0 }).done, true);
  assert.equal(dutyDecision({ record: null, targetCount: 0, sent: 0, failed: 0 }).done, false);
  assert.equal(dutyDecision({ record: { tries: 11 }, targetCount: 0, sent: 0, failed: 0 }).done, true);
});

import { pickTargetsDetailed, staffList, deptDiv } from '../tools/send-push.mjs';
test('pickTargets: 중고등부·유초등부·코드 부서도 담당이면 대상', () => {
  for (const dept of ['중고등부', '유초등부', 'elem', '초등부', '']) {
    const users = { a: { name: '홍길동', dept, fcmTokens: { t1: { token: 'TOK1' } } } };
    assert.equal(pickTargets(users, { elem: [{ role: '공과', name: '홍길동' }] }).length, 1, dept);
  }
  assert.equal(deptDiv('kinder'), 'kinder');
  assert.equal(deptDiv('유치부'), 'kinder');
  assert.equal(deptDiv('중고등부'), '');
});
test('pickTargets: 담당자가 숫자 키 객체여도 읽는다', () => {
  const users = { a: { name: '홍길동', dept: '초등부', fcmTokens: { t1: 'TOK1' } } };
  const staff = { 1: { role: '찬양', name: '김철수' }, 0: { role: '공과', name: '홍길동 선생님' } };
  assert.equal(staffList(staff).length, 2);
  const r = pickTargetsDetailed(users, { elem: staff });
  assert.equal(r.targets.length, 1);
  assert.equal(r.staffCounts.elem, 2);
  assert.equal(r.excluded.noMatch, 1);
});
test('staffNames: 공백으로 쓴 두 명', () => {
  assert.deepEqual(staffNames('홍길동 김철수'), ['홍길동', '김철수']);
});

/* --- 1226-7: 공지 게시 즉시 푸시 — 장시간 대기열 감시 워커 --- */
import { workerClaimState, runWorkerLoop, dispatchSuccessor, successorDispatchRequest, githubTokenFromGitConfig, WORKER_STALE_MS, WORKER_TICK_MS, WORKER_HEARTBEAT_MS, WORKER_MAX_MINUTES, WORKER_HB_PATH } from '../tools/send-push.mjs';

test('workerClaimState: 하트비트 없음/내 것/살아 있는 남/죽은 남', () => {
  const now = 1000000;
  assert.equal(workerClaimState(null, 'w1', now), 'take');
  assert.equal(workerClaimState({ id: '', at: 0 }, 'w1', now), 'take');
  assert.equal(workerClaimState({ id: 'w1', at: now - 999999 }, 'w1', now), 'own');
  assert.equal(workerClaimState({ id: 'w2', at: now - 1000 }, 'w1', now), 'wait');
  assert.equal(workerClaimState({ id: 'w2', at: now - WORKER_STALE_MS - 1 }, 'w1', now), 'take');
  assert.equal(workerClaimState({ id: 'w2', at: now - WORKER_STALE_MS + 1000 }, 'w1', now, 60000), 'wait');
  assert.equal(workerClaimState({ id: 'w2', at: 0 }, 'w1', now), 'take');
});
test('워커 상수: 5초 확인 · 15초 하트비트 · 45초 만료 · 348분(작업 360분 안)', () => {
  assert.equal(WORKER_TICK_MS, 5000);
  assert.equal(WORKER_HEARTBEAT_MS, 15000);
  assert.equal(WORKER_STALE_MS, 45000);
  assert.ok(WORKER_MAX_MINUTES >= 340 && WORKER_MAX_MINUTES <= 355);
  assert.equal(WORKER_HB_PATH, 'church_push_worker');
});
test('다음 워커 예약: GITHUB_TOKEN이 없으면 요청 없음 · 있으면 workflow_dispatch mode=queue', () => {
  assert.equal(successorDispatchRequest(null), null);
  assert.equal(successorDispatchRequest({ GITHUB_REPOSITORY: 'o/r' }), null);
  const r = successorDispatchRequest({ GITHUB_TOKEN: 'T', GITHUB_REPOSITORY: 'chltjddud083-debug/CHURCH_SCHOOL' });
  assert.equal(r.url, 'https://api.github.com/repos/chltjddud083-debug/CHURCH_SCHOOL/actions/workflows/push-notify.yml/dispatches');
  assert.deepEqual(r.body, { ref: 'main', inputs: { mode: 'queue' } });
});
test('checkout 자격증명 헤더에서 GITHUB_TOKEN을 꺼낸다 (없거나 이상하면 빈 값)', () => {
  const basic = Buffer.from('x-access-token:ghs_ABC123').toString('base64');
  const line = 'AUTHORIZATION: basic ' + basic;
  assert.equal(githubTokenFromGitConfig(() => line), 'ghs_ABC123');
  assert.equal(githubTokenFromGitConfig(() => ''), '');
  assert.equal(githubTokenFromGitConfig(() => 'AUTHORIZATION: basic 어쩌구'), '');
  assert.equal(githubTokenFromGitConfig(() => { throw new Error('no config'); }), '');
});
test('다음 워커 예약: 성공(204)은 ok · 403은 이유를 남기고 실패', async () => {
  const env = { GITHUB_TOKEN: 'T', GITHUB_REPOSITORY: 'o/r' };
  const calls = [];
  const okFetch = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: 204 }); };
  assert.equal((await dispatchSuccessor(env, okFetch)).ok, true);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer T');
  assert.equal(calls[0].init.method, 'POST');
  const bad = await dispatchSuccessor(env, async () => new Response('{"message":"Resource not accessible"}', { status: 403 }));
  assert.equal(bad.ok, false);
  assert.ok(/403/.test(bad.reason));
});

/* 가짜 하트비트 DB: ETag는 값의 JSON 문자열, 조건부 쓰기는 etag가 맞을 때만 성공 */
function beatStore(initial) {
  let rev = 0;
  let val = initial === undefined ? null : initial;
  let etag = 'e' + rev;
  return {
    get value() { return val; },
    get etag() { return etag; },
    set raw(v) { val = v; rev++; etag = 'e' + rev; },
    get: async () => ({ value: val === null ? null : JSON.parse(JSON.stringify(val)), etag }),
    put: async (body, ifMatch) => {
      if (ifMatch && ifMatch !== etag) return { ok: false, conflict: true };
      val = JSON.parse(JSON.stringify(body)); rev++; etag = 'e' + rev;
      return { ok: true, value: val };
    },
  };
}
function makeDeps(store, over) {
  const st = { T: 0, sends: 0, dispatches: 0, logs: [] };
  const deps = {
    id: 'w1', deadline: 3000, tickMs: 1000, beatMs: 5000, staleMs: 45000,
    token: async () => 'tok',
    beatGet: async () => store.get(),
    beatPut: async (p, t, body, etag) => store.put(body, etag),
    sendQueue: async () => { st.sends++; },
    sendDuty: async () => { st.duties = (st.duties || 0) + 1; },
    dispatchSuccessor: async () => { st.dispatches++; return { ok: true }; },
    dutyWindow: () => false,
    sleep: async (ms) => { st.T += ms; },
    now: () => st.T,
    log: (...a) => st.logs.push(a.join(' ')),
  };
  return { st, deps: Object.assign(deps, over || {}) };
}

test('워커 루프: 빈 하트비트면 감시를 맡아 매 틱 대기열 확인 · 다음 워커 1회 예약 · 종료 시 하트비트 비움', async () => {
  const store = beatStore(null);
  const { st, deps } = makeDeps(store);
  const res = await runWorkerLoop(deps);
  assert.equal(res.owner, true);
  assert.equal(res.everOwned, true);
  assert.equal(res.successor, true);
  assert.equal(res.ticks, 3);
  assert.equal(st.sends, 3);              /* 맡은 첫 틱부터 바로 확인 */
  assert.equal(st.dispatches, 1);         /* 다음 워커는 한 번만 예약 */
  assert.equal(store.value.id, '');       /* 종료 시 다음 워커를 위해 비움 */
  assert.equal(store.value.at, 0);
  assert.ok(st.logs.some((l) => /대기열 감시를 맡았습니다/.test(l)));
});
test('워커 루프: 다른 워커가 살아 있으면 보내지 않고 기다리다, 하트비트가 끊기면 이어받는다', async () => {
  const store = beatStore({ id: 'w0', at: 0, until: 999999 });
  const { st, deps } = makeDeps(store, { deadline: 50000, tickMs: 1000, beatMs: 1000 });
  const res = await runWorkerLoop(deps);
  assert.equal(res.owner, true);
  assert.equal(st.sends, 4);              /* 이어받은 46초 틱부터 50초까지 4틱만 */
  assert.equal(st.dispatches, 1);
  assert.ok(st.logs.some((l) => /이전 워커 w0/.test(l)));
});
test('워커 루프: 조건부 쓰기가 충돌하면(다른 워커가 먼저 맡음) 감시하지 않는다', async () => {
  const store = beatStore(null);
  const { st, deps } = makeDeps(store, { beatPut: async () => ({ ok: false, conflict: true }) });
  const res = await runWorkerLoop(deps);
  assert.equal(res.owner, false);
  assert.equal(res.everOwned, false);
  assert.equal(st.sends, 0);
  assert.equal(st.dispatches, 0);         /* 맡지 못한 워커는 다음 워커를 예약하지 않는다 */
  assert.equal(res.ticks, 3);
});
test('워커 루프: 주인인데 하트비트가 다른 워커로 바뀌면 대기로 전환해 중복 발송을 막는다', async () => {
  const store = beatStore(null);
  const { st, deps } = makeDeps(store, { deadline: 2000, tickMs: 500, beatMs: 500, staleMs: 60000 });
  const origGet = deps.beatGet;
  /* T=0에 맡은 뒤, 틱2(500ms) 하트비트 확인 차례엔 w2가 가져간 상태 */
  deps.beatGet = async () => (st.T >= 500 ? { value: { id: 'w2', at: st.T }, etag: 'x' } : origGet());
  const res = await runWorkerLoop(deps);
  assert.equal(st.sends, 1);              /* 맡은 첫 틱 한 번만 보내고, 빼앗긴 뒤엔 보내지 않는다 */
  assert.equal(res.owner, false);
  assert.equal(res.everOwned, true);
  assert.equal(res.ticks, 4);
});
