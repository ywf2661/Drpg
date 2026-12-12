// 3막 레이드 보스 대장장이(blacksmith.ts, 설계: docs/superpowers/specs/2026-12-12-smith-rework-design.md)
// 달아오른 몸은 달군 칼에만 베어진다: 화덕 불덩이 곁에 2초 서 있으면 8초 달궈진다
import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { CX, EMBERS, generateCapital } from './capitalmap';
import { spawnNear, touchChest } from './gimmicks';
import { hurt } from './core';
import { SMITH, smithState } from './blacksmith';
import { probeSmith } from './bot';
import { SKINS, type Entity } from './rules';

// 불덩이 (CX + 29, 19) 곁에 주인공, 대장장이는 남쪽 멀리(쫓아와도 2초 안엔 못 닿는다)
const arena = () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  const hero = w.entities[0];
  Object.assign(hero, { x: CX + 29.5, z: 20.7, maxHp: 1e9, hp: 1e9 });
  const boss = spawnNear(w, 'boss', CX + 33.5, 38.5, 0.01, -1, 'raid_smith')!;
  step(w, []);
  const s = smithState(w)!;
  return { w, hero, boss, s };
};
const run = (w: ReturnType<typeof arena>['w'], sec: number) => { for (let i = 0; i < sec * 60; i++) step(w, []); };
const embers = (w: ReturnType<typeof arena>['w']) => w.chests.filter((c) => c.kind === 'ember');

test('달구지 않은 칼은 달아오른 몸에 튕긴다(피해 0, ward)', () => {
  const { w, hero, boss } = arena();
  const hp = boss.hp;
  hurt(w, boss, 1000, hero);
  expect(boss.hp).toBe(hp);
  expect(w.combos.some((c) => c.kind === 'ward')).toBe(true);
});

test('불덩이 곁에서 2초 서 있으면 8초 달궈지고, 그동안 제 피해가 들어간다', () => {
  const { w, hero, boss, s } = arena();
  run(w, SMITH.heat.stand + 0.05);
  expect(s.heatT).toBeGreaterThan(SMITH.heat.time - 0.2);
  expect(s.events).toContain('heated');
  const hp = boss.hp;
  hurt(w, boss, 1000, hero);
  expect(hp - boss.hp).toBe(1000);
  Object.assign(hero, { x: CX + 26.5, z: 26.5 }); // 불덩이에서 떨어져(곁에 그대로 서 있으면 다시 달군다)
  run(w, SMITH.heat.time);
  expect(s.heatT).toBe(0);
});

test('움직이거나 맞으면 달구기가 처음부터', () => {
  const { w, s } = arena();
  run(w, 1);
  expect(s.heating).not.toBeNull();
  step(w, [{ type: 'move', x: CX + 26.5, z: 22.5 }]);
  run(w, 0.2);
  expect(s.heating).toBeNull();
  expect(s.heatT).toBe(0);
});

test('소환수의 피해도 달궈진 동안만 들어간다', () => {
  const { w, boss, s } = arena();
  const ally = { ...w.entities[0], id: -5, kind: 'minion' } as Entity;
  const hp = boss.hp;
  hurt(w, boss, 500, ally);
  expect(boss.hp).toBe(hp);
  s.heatT = 3;
  hurt(w, boss, 500, ally);
  expect(hp - boss.hp).toBe(500);
});

test('웨이브 2 첫 틱에 불덩이 셋이 박히고(그 칸은 막힘), 상태를 다시 만들어도 늘지 않는다', () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  const [ex, ez] = EMBERS[1];
  const m = spawnNear(w, 'minion', ex + 0.5, ez + 0.5, 0.01)!; // 박힐 칸에 서 있던 감염자
  spawnNear(w, 'boss', CX + 33.5, 38.5, 0.01, -1, 'raid_smith');
  step(w, []);
  expect(embers(w)).toHaveLength(3);
  for (const c of embers(w)) expect(w.grid.blocked[c.z * w.grid.w + c.x]).toBe(1);
  expect(Math.floor(m.x) === ex && Math.floor(m.z) === ez).toBe(false); // 비켜 섰다
  step(w, []);
  expect(embers(w)).toHaveLength(3);
});

test('대장장이가 쓰러지면 불덩이가 꺼져 더는 달궈지지 않는다', () => {
  const { w, boss, s } = arena();
  Object.assign(boss, { hp: 0, state: 'dead' });
  run(w, SMITH.heat.stand + 0.5);
  expect(embers(w).every((c) => c.open)).toBe(true);
  expect(s.heatT).toBe(0);
});

test('물통은 모루에 깨지지 않는다', () => {
  const { w, boss, s } = arena();
  const tub = w.chests.find((c) => c.kind === 'tub')!;
  Object.assign(boss, { x: tub.x + 0.5, z: tub.z + 3.5, facing: Math.PI });
  s.phase = 'slamWind';
  s.t = SMITH.slam.wind;
  step(w, []);
  expect(tub.open).toBe(false);
  expect(touchChest(w, tub)).toBe(true);
});

// 쇳물 붓기: 주인공을 대장장이 곁(원 안)에 두고 바로 붓게 한다
const pouring = () => {
  const a = arena();
  Object.assign(a.boss, { x: CX + 33.5, z: 27.5 });
  Object.assign(a.hero, { x: CX + 33.5, z: 22.5 }); // 5m 북쪽(원 안)
  a.s.pourCd = 0;
  step(a.w, []);
  return a;
};
const lost = (h: Entity) => (h.maxHp - h.hp) / h.maxHp;

test('처음 쇳물은 10초 뒤, 그 뒤 20초마다', () => {
  const { s } = arena();
  expect(s.pourCd).toBeGreaterThan(SMITH.pour.first - 0.1);
  expect(SMITH.pour).toMatchObject({ first: 10, cd: 20, wind: 3, stay: 1.5, r: 10, hurt: 0.5 });
});

test('예고 3초 뒤 원 안의 젖지 않은 주인공은 최대 체력 50%를 한 번 잃는다', () => {
  const { w, hero, s } = pouring();
  expect(s.phase).toBe('pourWind');
  run(w, SMITH.pour.wind + SMITH.pour.stay + 0.1);
  expect(lost(hero)).toBeCloseTo(SMITH.pour.hurt, 2);
  expect(s.events).toContain('pour');
  expect(s.pourCd).toBeGreaterThan(SMITH.pour.cd - 1);
});

test('구르는 중이어도 젖지 않았으면 쇳물에 맞는다', () => {
  const { w, hero } = pouring();
  run(w, SMITH.pour.wind - 0.02);
  Object.assign(hero, { phase: 'roll', phaseT: 1 });
  run(w, 0.1);
  expect(lost(hero)).toBeCloseTo(SMITH.pour.hurt, 2);
});

test('물통을 누르면 6초 젖고, 젖은 채면 쇳물을 버틴다(김이 치솟는다)', () => {
  const { w, hero, s } = pouring();
  const tub = w.chests.find((c) => c.kind === 'tub')!;
  touchChest(w, tub);
  expect(s.wetT).toBeGreaterThan(SMITH.wet - 0.1);
  expect(s.events).toContain('douse');
  run(w, SMITH.pour.wind + SMITH.pour.stay + 0.1);
  expect(lost(hero)).toBeLessThan(0.01);
  expect(s.events).toContain('steam');
});

test('젖어도 달군 칼은 그대로', () => {
  const { w, s } = pouring();
  s.heatT = 5;
  touchChest(w, w.chests.find((c) => c.kind === 'tub')!);
  expect(s.heatT).toBe(5);
});

test('원 안의 감염자는 쇳물에 타 죽는다', () => {
  const { w, boss } = pouring();
  const m = spawnNear(w, 'minion', boss.x + 4, boss.z, 0.01)!;
  m.maxHp = m.hp = 1e6;
  run(w, SMITH.pour.wind + 0.1);
  expect(m.state).toBe('dead');
});

test('쇳물이 빠지면 웅덩이 둘이 10초 남고, 그 곁에 2초 서 있으면 칼이 달궈진다', () => {
  const { w, hero, boss, s } = pouring();
  run(w, SMITH.pour.wind + SMITH.pour.stay + 0.05);
  expect(s.events).toContain('slag');
  expect(s.slag).toHaveLength(SMITH.slag.n);
  for (const p of s.slag) {
    const d = Math.hypot(p.x - s.pourAt[0], p.z - s.pourAt[1]);
    expect(d).toBeGreaterThanOrEqual(SMITH.slag.near - 0.8);
    expect(d).toBeLessThanOrEqual(SMITH.slag.far + 0.8);
    expect(w.grid.blocked[Math.floor(p.z) * w.grid.w + Math.floor(p.x)]).toBe(0);
  }
  expect(Math.hypot(s.slag[0].x - s.slag[1].x, s.slag[0].z - s.slag[1].z)).toBeGreaterThan(SMITH.slag.gap);
  Object.assign(boss, { x: CX + 26.5, z: 16.5, state: 'idle', path: [] }); // 대장장이를 멀리(때리지 않게)
  s.rest = 99;
  Object.assign(hero, { x: s.slag[0].x, z: s.slag[0].z, path: [], state: 'idle' });
  w.calmT = 99;
  run(w, SMITH.heat.stand + 0.1);
  expect(s.heatT).toBeGreaterThan(0);
  run(w, SMITH.slag.time);
  expect(s.slag.every((p) => p.t <= 0)).toBe(true);
});

test('대장장이가 쓰러지면 예고 중인 쇳물은 사라진다', () => {
  const { w, hero, boss, s } = pouring();
  Object.assign(boss, { hp: 0, state: 'dead' });
  run(w, SMITH.pour.wind + SMITH.pour.stay + 0.1);
  expect(s.phase).toBe('idle');
  expect(lost(hero)).toBeLessThan(0.01);
});

// 망치·모루: 북쪽(-z)을 보는 대장장이 앞 n m에 주인공
const facing = (ahead: number) => {
  const a = arena();
  Object.assign(a.boss, { x: CX + 33.5, z: 27.5, facing: Math.PI });
  Object.assign(a.hero, { x: CX + 33.5, z: 27.5 - ahead });
  return a;
};

test('모루 띠는 앞으로 6m까지(7m는 안 닿는다), 망치 부채꼴은 3m까지 닿는다', () => {
  for (const [ahead, hit] of [[6, true], [7, false]] as const) {
    const { w, hero, s } = facing(ahead);
    Object.assign(s, { phase: 'slamWind', t: SMITH.slam.wind });
    step(w, []);
    expect(hero.hp < hero.maxHp).toBe(hit);
  }
  const { w, hero, s } = facing(3);
  Object.assign(s, { phase: 'sweepSwing', t: SMITH.sweep.swing });
  step(w, []);
  expect(hero.hp).toBeLessThan(hero.maxHp);
});

test('모루 자리에 불붙은 금이 2초 남고, 그 위에 서 있으면 초당 최대 체력 6%씩 탄다', () => {
  const { w, hero, s } = facing(3.5);
  Object.assign(s, { phase: 'slamWind', t: SMITH.slam.wind });
  step(w, []);
  expect(s.cracks).toHaveLength(1);
  expect(s.cracks[0].t).toBeCloseTo(SMITH.crack.time, 1);
  hero.hp = hero.maxHp;
  run(w, 1);
  const lost1 = (hero.maxHp - hero.hp) / hero.maxHp;
  expect(lost1).toBeGreaterThan(0.04);
  expect(lost1).toBeLessThan(0.08);
  run(w, SMITH.crack.time);
  expect(s.cracks.every((c) => c.t <= 0)).toBe(true);
});

test('더 빠르게: 기술 사이 쉼 0.9초, 걷기 1.0, 예고는 망치 0.6초·모루 1.1초', () => {
  expect(SMITH.rest).toBe(0.9);
  expect(SKINS.raid_smith.speed).toBe(1);
  expect(SMITH.sweep).toMatchObject({ wind: 0.6, swing: 0.3, rec: 0.5, r1: 3.2, half: 1.6, reach: 2.8 });
  expect(SMITH.slam).toMatchObject({ cd: 5, wind: 1.1, from: 1.2, to: 6.2, half: 1 });
});

test('봇이 싸워 보면: 달군 칼로만 깎이고, 체력 배율은 체력 줄 수와 같다', () => {
  expect(probeSmith(1, true)).toBeGreaterThan(0);
  expect(probeSmith(1, false)).toBe(0);
  expect(SMITH.hp).toBe(4);
  expect(SKINS.raid_smith.hp).toBe(SMITH.hp);
});
