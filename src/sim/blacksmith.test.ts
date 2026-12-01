// 3막 레이드 보스 대장장이(blacksmith.ts): 모루 내려치기 → 박힌 팔뚝 판, 판이 남으면 몸은 조금만, 굳어 가는 쇳물 줄에 발이 붙들려 고꾸라짐 → 화덕 판
import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { generateCapital } from './capitalmap';
import { spawnNear } from './gimmicks';
import { hurt } from './core';
import { SMITH, smithState } from './blacksmith';
import { startWave } from './siege';

const arena = () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  const hero = w.entities[0];
  Object.assign(hero, { x: 33.5, z: 24.5, maxHp: 1e9, hp: 1e9 });
  const boss = spawnNear(w, 'boss', 33.5, 18.5, 0.1, -1, 'raid_smith')!;
  return { w, hero, boss };
};
const run = (w: ReturnType<typeof arena>['w'], sec: number) => { for (let i = 0; i < sec * 60; i++) step(w, []); };

test('대장장이: 다가오면 모루를 내려치고(쇳물 줄 셋), 박힌 동안만 팔뚝 판이 맞는다. 판이 깨지면 휘청', () => {
  const { w, hero, boss } = arena();
  hero.z = 26.8; // 8m 앞: 다가오다가 모루 거리(망치보다 멀다)에 들면 내려친다
  step(w, []);
  const s = smithState(w)!;
  for (let i = 0; i < 60 * 10 && s.phase === 'idle'; i++) step(w, []);
  expect(s.phase).toBe('slamWind');
  expect(Math.hypot(hero.x - boss.x, hero.z - boss.z)).toBeGreaterThan(SMITH.sweep.reach);
  run(w, SMITH.slam.wind + 0.05);
  expect(s.phase).toBe('slamStuck');
  expect(s.lines).toHaveLength(3);
  expect(s.events).toContain('slam');
  const before = boss.hp;
  hurt(w, boss, 100, hero); // 열린 판이 받아 낸다
  expect(boss.hp).toBe(before);
  expect(s.plates.arm).toBe(s.max.arm - 100);
  hurt(w, boss, s.plates.arm, hero);
  expect(s.plates.arm).toBe(0);
  expect(s.events).toContain('break_arm');
  expect(boss.stunT).toBeGreaterThan(0);
});

test('판이 남아 있으면 몸은 조금만 맞고(둘 다면 12%), 판을 깰수록 제대로 맞는다', () => {
  const { w, hero, boss } = arena();
  step(w, []);
  const s = smithState(w)!;
  let hp = boss.hp;
  hurt(w, boss, 1000, hero);
  expect(hp - boss.hp).toBe(Math.round(1000 * SMITH.armor[0]));
  s.plates.arm = 0;
  hp = boss.hp;
  hurt(w, boss, 1000, hero);
  expect(hp - boss.hp).toBe(Math.round(1000 * SMITH.armor[1]));
});

test('굳어 가는 쇳물 줄을 밟으면 발이 붙들려 고꾸라지고, 그동안 화덕 판이 열린다', () => {
  const { w, hero, boss } = arena();
  Object.assign(hero, { x: 33.5, z: 30.5 }); // 멀리(쫓아온다)
  step(w, []);
  const s = smithState(w)!;
  s.lines.push({ x: 30, z: 21, dx: 1, dz: 0, age: SMITH.lines.trip + 0.1 }); // 대장장이와 주인공 사이에 가로로
  let t = 0;
  while (s.phase !== 'down' && t++ < 60 * 20) step(w, []);
  expect(s.phase).toBe('down');
  expect(boss.stunT).toBeGreaterThan(0);
  expect(s.events).toContain('trip');
  const before = boss.hp;
  hurt(w, boss, 50, hero);
  expect(boss.hp).toBe(before);
  expect(s.plates.furnace).toBe(s.max.furnace - 50);
  run(w, SMITH.down + SMITH.rise + 0.2);
  expect(s.phase).not.toBe('down');
});

test('웨이브 2: 대장장이가 남쪽 골목에서 나와 주인공을 쫓는다', () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  w.entities[0].maxHp = w.entities[0].hp = 1e9;
  startWave(w, 2);
  w.siege!.flee = 0; // 피신 장면은 건너뛴다
  run(w, 5);
  const boss = w.entities.find((e) => e.skin === 'raid_smith')!;
  expect(boss).toBeDefined();
  expect(boss.target).toBe(0);
  expect(boss.maxHp).toBeGreaterThan(w.entities.find((e) => e.kind === 'minion')!.maxHp * 20);
});

test('공략 흐름: 모루를 내려친 뒤 쇳물 줄 너머로 물러나면, 망치만 든 대장장이가 쫓아오다 굳은 줄을 밟고 고꾸라진다', () => {
  const { w, hero, boss } = arena();
  hero.z = 26.8;
  const s = smithState(w) ?? (step(w, []), smithState(w)!);
  let t = 0;
  while (s.phase !== 'slamStuck' && t++ < 60 * 10) step(w, []);
  expect(s.phase).toBe('slamStuck');
  const [l] = s.lines;
  Object.assign(hero, { x: l.x + l.dx * 9, z: l.z + l.dz * 9 }); // 가운데 줄 끝 너머(대장장이와 사이에 쇳물)
  t = 0;
  while (s.phase !== 'down' && t++ < 60 * 20) step(w, []);
  expect(s.phase).toBe('down');
  expect(boss.stunT).toBeGreaterThan(0);
});
