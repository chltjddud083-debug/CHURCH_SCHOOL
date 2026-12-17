#!/usr/bin/env node
/* 반(클래스) 중심 마이그레이션 드라이런 / 적용 스크립트
   · 기본은 드라이런: 아무 것도 쓰지 않고, 만들어질 반·연결·불일치 목록만 보여 준다.
   · 입력은 앱의 [관리자 → 💾 백업 → 백업 다운로드] 로 받은 JSON 파일.
   사용법
     node tools/migrate-classes.js <백업.json>              # 드라이런(기본)
     node tools/migrate-classes.js <백업.json> --json       # 계획을 JSON 으로 출력
     node tools/migrate-classes.js <백업.json> --apply      # 실제 반영(되돌릴 수 없음, 확인 입력 필요)
   --apply 는 Firebase 인증 토큰이 필요하다: 환경변수 FIREBASE_ID_TOKEN=...
   (앱에서 관리자로 로그인한 상태의 토큰). 토큰이 없으면 드라이런만 한다. */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

// classes.js 를 브라우저 없이 쓰기 위한 최소 shim
global.window = undefined;
require('../classes.js');
const CH = globalThis.CH;

const DB = 'https://churchschool-7aad6-default-rtdb.firebaseio.com';

function loadBackup(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const d = j.data || j;
  return {
    teachers: d.church_teachers || {},
    users: d.church_users || {},
    students: { kinder: d.church_stu_kinder || {}, elem: d.church_stu_elem || {} }
  };
}

function show(plan) {
  console.log('== 만들어질 반 (' + plan.stats.classes + '개: 유치부 ' + plan.stats.kinder + ' · 초등부 ' + plan.stats.elem + ')');
  plan.classList.forEach(c => {
    const t = (c.teacherNames && c.teacherNames.length) ? c.teacherNames.join(', ') : '담당 없음';
    console.log(' · ' + c.name + '  [' + c.cid + ']  담당: ' + t);
  });
  console.log('\n== 학생 ' + plan.stats.students + '명에 반 지정');
  console.log('== 교사 ' + plan.stats.teachers + '명 담당 반 연결 (반 없음 ' + plan.stats.teachersNoClass + '명)');
  console.log('== 회원 ' + plan.stats.users + '명 교사(tid) 연결');
  Object.keys(plan.rolePlan).forEach(k => {
    const r = plan.rolePlan[k];
    if (r.from !== r.to) console.log('   역할: ' + r.name + '  ' + r.from + ' → ' + r.to);
  });
  console.log('\n== 확인 필요 (' + plan.mismatches.length + '건) — 자동으로 합치지 않았습니다');
  plan.mismatches.forEach(m => {
    const who = m.name || m.user || '';
    let d = m.detail || '';
    if (m.grade) d += ' · 값: ' + m.grade;
    if (m.teacher) d += ' · 담당교사 "' + m.teacher + '"';
    if (m.unknown) d += ' · 명단에 없음: ' + m.unknown.join(', ');
    console.log(' · [' + m.kind + '] ' + who + ' — ' + d);
  });
}

async function put(pathStr, body, token) {
  const r = await fetch(DB + '/' + pathStr + '.json' + (token ? '?auth=' + encodeURIComponent(token) : ''), {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error(pathStr + ' ' + r.status);
}

async function applyPlan(plan, token) {
  const jobs = [];
  Object.keys(plan.classes).forEach(cid => jobs.push(['church_classes/' + cid, plan.classes[cid]]));
  Object.keys(plan.teacherPatch).forEach(tid => jobs.push(['church_teachers/' + tid + '/cids', plan.teacherPatch[tid].cids.length ? plan.teacherPatch[tid].cids : null]));
  Object.keys(plan.studentPatch).forEach(p => jobs.push([p + '/cid', plan.studentPatch[p].cid]));
  Object.keys(plan.userPatch).forEach(u => jobs.push(['church_users/' + u + '/tid', plan.userPatch[u].tid]));
  Object.keys(plan.rolePlan).forEach(u => { const r = plan.rolePlan[u]; if (r.from !== r.to) jobs.push(['church_users/' + u + '/role', r.to]); });
  for (const [p, v] of jobs) { await put(p, v, token); process.stdout.write('.'); }
  console.log('\n적용 완료: ' + jobs.length + '건');
}

(async () => {
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith('--'));
  if (!file) { console.error('백업 JSON 경로가 필요합니다.'); process.exit(2); }
  const data = loadBackup(path.resolve(file));
  const plan = CH.planMigration(data, { ownerName: CH.OWNER_NAME });
  if (args.includes('--json')) { console.log(JSON.stringify(plan, null, 2)); return; }
  show(plan);
  if (!args.includes('--apply')) { console.log('\n(드라이런입니다. 실제로 쓰지 않았습니다)'); return; }
  const token = process.env.FIREBASE_ID_TOKEN;
  if (!token) { console.log('\nFIREBASE_ID_TOKEN 이 없어 드라이런까지만 했습니다.'); return; }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ans = await new Promise(res => rl.question('\n운영 DB에 실제로 기록합니다. 계속하려면 APPLY 입력: ', res));
  rl.close();
  if (ans.trim() !== 'APPLY') { console.log('취소했습니다.'); return; }
  await applyPlan(plan, token);
})().catch(e => { console.error('실패: ' + e.message); process.exit(1); });
