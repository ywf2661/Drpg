// 3막 레이드 보스 대장장이(blacksmith.ts, ① 담금질): 달아오른 몸은 절반만 맞고, 모루가 물통을 깨면 식어서 두 배로 맞는다. 깨진 물통은 다시 채워진다
import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { CX, generateCapital } from './capitalmap';
import { spawnNear } from './gimmicks';
import { hurt } from './core';
import { SMITH, smithState } from './blacksmith';

// 물통(CX + 33, 28) 남쪽에 대장장이, 북쪽에 주인공: 대장장이가 주인공을 노려 모루를 내려치면 물통이 띠에 걸린다
const arena = (heroZ = 27) => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  const hero = w.entities[0];
  Object.assign(hero, { x: CX + 33.5, z: heroZ, maxHp: 1e9, hp: 1e9 });
  const boss = spawnNear(w, 'boss', CX + 33.5, 30.3, 0.01, -1, 'raid_smith')!;
  step(w, []);
  const s = smithState(w)!;
  Object.assign(boss, { x: CX + 33.5, z: 30.3 });
  s.rest = 0;
  return { w, hero, boss, s, tub: w.chests.find((c) => c.kind === 'tub' && c.x === CX + 33 && c.z === 28)! };
};
const run = (w: ReturnType<typeof arena>['w'], sec: number) => { for (let i = 0; i < sec * 60; i++) step(w, []); };

test('달아오른 몸은 절반만 맞고 튕긴다(ward)', () => {
  const { w, hero, boss } = arena(20);
  const hp = boss.hp;
  hurt(w, boss, 1000, hero);
  expect(hp - boss.hp).toBe(Math.round(1000 * SMITH.hot));
  expect(w.combos.some((c) => c.kind === 'ward')).toBe(true);
});

test('물통 뒤에 서면 모루가 물통을 깨고, 식은 동안 두 배로 맞다가 다시 달아오른다', () => {
  const { w, hero, boss, s, tub } = arena();
  expect(tub.open).toBe(false);
  for (let i = 0; i < 60 * 3 && s.phase !== 'slamWind'; i++) step(w, []);
  expect(s.phase).toBe('slamWind');
  run(w, SMITH.slam.wind + 0.05);
  expect(s.events).toContain('quench');
  expect(tub.open).toBe(true);
  expect(w.grid.blocked[tub.z * w.grid.w + tub.x]).toBe(0);
  expect(s.coolT).toBeGreaterThan(SMITH.cool - 0.2);
  expect(s.stuck).toBe(SMITH.slam.stuck);
  const hp = boss.hp;
  hurt(w, boss, 1000, hero);
  expect(hp - boss.hp).toBe(1000 * SMITH.cold);
  run(w, SMITH.cool);
  expect(s.coolT).toBe(0);
  expect(s.events).toContain('reheat');
});

test('물통 없이 헛치면 식지 않고 모루도 잠깐만 박힌다', () => {
  const { w, s, tub } = arena();
  Object.assign(tub, { open: true }); // 물통을 미리 치운다
  w.grid.blocked[tub.z * w.grid.w + tub.x] = 0;
  for (let i = 0; i < 60 * 3 && s.phase !== 'slamStuck'; i++) step(w, []);
  expect(s.phase).toBe('slamStuck');
  expect(s.coolT).toBe(0);
  expect(s.stuck).toBe(SMITH.slam.miss);
});

test('깨진 물통은 refill초 뒤 다시 채워진다(막힘도 다시)', () => {
  const { w, hero, s, tub } = arena();
  for (let i = 0; i < 60 * 5 && !tub.open; i++) step(w, []);
  expect(tub.open).toBe(true);
  Object.assign(hero, { x: 3, z: 21.5 }); // 멀리
  run(w, SMITH.tub.refill + 2);
  expect(tub.open).toBe(false);
  expect(w.grid.blocked[tub.z * w.grid.w + tub.x]).toBe(1);
  expect(s.refill.size).toBe(0);
});
