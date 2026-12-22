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
