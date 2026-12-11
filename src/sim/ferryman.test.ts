// 뱃사공 결전(설계: docs/superpowers/specs/2026-11-26-ferryman-rework-design.md): 바퀴로 호수를 비워 딜 타이밍을 만든다
import { expect, test } from 'vitest';
import { createWorld, step, type World } from './world';
import { generateLakeArena } from './wilds';
import { FERRYMAN, readyFerryman } from './ferryman';
import { touchChest } from './gimmicks';
import { probe } from './bot';

const arena = () => {
  const w = createWorld(1, generateLakeArena(), 1, 1, { boss: 'plague_ferryman', minion: 'plague_villager' });
  w.land = 'lake';
  const hero = w.entities[0];
  hero.maxHp = hero.hp = 1e9;
  step(w, []);
  return w;
};
const boss = (w: World) => w.entities.find((e) => e.kind === 'boss')!;
const run = (w: World, sec: number) => {
  for (let i = 0; i < sec * 60; i++) step(w, []);
};
const wheels = (w: World) => w.chests.filter((c) => c.kind === 'wheel');
const cell = (w: World, x: number, z: number) => w.grid.blocked[Math.floor(z) * w.grid.w + Math.floor(x)];

const aim = (w: World, k: number) => (w.fm!.ang = w.fm!.docks[k]); // 배를 바퀴 k 쪽으로
const C = FERRYMAN.center;
const fromC = (e: { x: number; z: number }) => Math.hypot(e.x - C, e.z - C);

test('뱃사공의 배는 호수 가운데를 빙 돈다, 나루마다 바퀴(넷), 물이 찼을 때 운석을 주인공에게 떨어뜨린다', () => {
  const w = arena();
  const b = boss(w);
  expect(fromC(b)).toBeCloseTo(FERRYMAN.orbit);
  const a0 = Math.atan2(b.x - C, b.z - C);
  expect(wheels(w)).toHaveLength(4);
  for (const c of wheels(w)) expect(cell(w, c.x + 0.5, c.z + 0.5)).toBe(1); // 바퀴는 막는다
  expect(w.fm!.phase).toBe('full');
  let fell = false;
  for (let i = 0; i < 60 * 6; i++) {
    step(w, []);
    if (w.zones.some((z) => z.kind === 'plague')) fell = true;
  }
  expect(fell).toBe(true);
  expect(fromC(b)).toBeCloseTo(FERRYMAN.orbit);
  expect(Math.abs(Math.atan2(b.x - C, b.z - C) - a0)).toBeGreaterThan(1); // 돌았다
});

test('배가 먼 쪽에 있을 때 돌리면 헛돈다: 물이 조금만 빠지고(배는 떠서 계속 돈다) 곧 다시 찬다, 바퀴는 부서진다', () => {
  const w = arena();
  const b = boss(w);
  w.fm!.ang = w.fm!.docks[0] + Math.PI; // 맞은편
  touchChest(w, wheels(w)[0]);
  expect(w.fm!.phase).toBe('drain');
  expect(w.fm!.hit).toBe(false);
  run(w, FERRYMAN.drain + 0.2);
  expect(w.fm!.phase).toBe('fill'); // 딜 타이밍 없이 바로 찬다
  expect(w.fm!.r).toBeGreaterThan(FERRYMAN.orbit + 1);
  expect(cell(w, b.x, b.z)).toBe(2); // 배는 물 위
  run(w, FERRYMAN.missFill + 0.2);
  expect(w.fm!.phase).toBe('full');
  expect(w.fm!.wheels[0]).toBeGreaterThan(0);
});

test('바퀴를 돌리면 물이 배 한 칸만큼 남을 때까지 빠지고(바닥을 걷는다), 마을 사람이 기어 나오고, 돌린 바퀴는 부서진다', () => {
  const w = arena();
  expect(cell(w, C + 5.5, C + 0.5)).toBe(2); // 물
  const n0 = w.entities.length;
  aim(w, 0);
  touchChest(w, wheels(w)[0]);
  expect(w.fm!.hit).toBe(true);
  step(w, []);
  const [bx, bz] = [boss(w).x, boss(w).z];
  expect(w.fm!.phase).toBe('drain');
  touchChest(w, wheels(w)[1]); // 빠지는 동안 다른 바퀴는 안 돈다
  run(w, FERRYMAN.drain + 0.2);
  expect(w.fm!.phase).toBe('dry');
  expect(w.fm!.r).toBeCloseTo(FERRYMAN.low);
  expect(cell(w, C + 5.5, C + 0.5)).toBe(0); // 마른 바닥
  expect(cell(w, C - 0.5, C - 0.5)).toBe(0); // 배가 바닥에 얹혀 곁까지 걸어간다(남은 물은 그림으로만)
  expect(w.entities.slice(n0).filter((e) => e.skin === 'plague_villager').length).toBeGreaterThanOrEqual(FERRYMAN.crawl);
  expect(w.fm!.wheels.filter((k) => k > 0)).toHaveLength(1);
  expect(Math.hypot(boss(w).x - bx, boss(w).z - bz)).toBeLessThan(0.3); // 배는 그 자리 바닥에 걸렸다
  expect(Math.hypot(boss(w).x - (wheels(w)[0].x + 0.5), boss(w).z - (wheels(w)[0].z + 0.5))).toBeLessThan(10); // 돌린 바퀴 쪽
});

test('딜 타이밍엔 배 곁에서 근접으로 친다, 물은 가운데부터 차올라 주인공을 밀어내고(피해 없음) 잡몹은 빠져 죽는다', () => {
  const w = arena();
  const [hero, b] = [w.entities[0], boss(w)];
  aim(w, 0);
  touchChest(w, wheels(w)[0]);
  run(w, FERRYMAN.drain + 0.2);
  Object.assign(hero, { x: b.x + 1.1, z: b.z + 0.2, path: [] });
  step(w, [{ type: 'attack', targetId: b.id }]);
  const hp = b.hp;
  run(w, 2);
  expect(b.hp).toBeLessThan(hp);
  run(w, FERRYMAN.dry);
  expect(w.fm!.phase).toBe('fill');
  const villagers = w.entities.filter((e) => e.skin === 'plague_villager' && e.state !== 'dead');
  Object.assign(hero, { x: C + 1.6, z: C + 0.5, path: [], target: null });
  run(w, FERRYMAN.fill + 0.5);
  expect(w.fm!.phase).toBe('full');
  expect(Math.hypot(hero.x - C, hero.z - C)).toBeGreaterThan(FERRYMAN.full - 0.5); // 밀려났다
  expect(cell(w, hero.x, hero.z)).not.toBe(2);
  for (const v of villagers) if (Math.hypot(v.x - C, v.z - C) < FERRYMAN.full - 1) expect(v.state).toBe('dead');
});

test('바퀴는 돌고 돈다: 넷을 다 쓰고 물이 다 차면 가장 오래된 바퀴가 고쳐진다(막히지 않는다)', () => {
  const w = arena();
  const cycle = (k: number) => {
    aim(w, k);
    touchChest(w, wheels(w)[k]);
    run(w, FERRYMAN.drain + FERRYMAN.dry + FERRYMAN.fill + 1);
  };
  for (let k = 0; k < 4; k++) cycle(k);
  expect(w.fm!.wheels[0]).toBe(0); // 처음 돌린 바퀴가 고쳐졌다
  expect(w.fm!.wheels.slice(1).every((k) => k > 0)).toBe(true);
  touchChest(w, wheels(w)[2]); // 부서진 바퀴는 안 돈다
  expect(w.fm!.phase).toBe('full');
  touchChest(w, wheels(w)[0]);
  expect(w.fm!.phase).toBe('drain');
});

test('봇(궁수·레벨 50·4단계 옵션 없음)이 바퀴를 돌려 딜 타이밍에 뱃사공을 잡는다: 3판 중 하나 이상, 나머지도 크게 깎는다', { timeout: 300_000 }, () => {
  const rs = [0, 1, 2].map((i) => probe(2000 + i * 31, 'ranger', 'lake', 5, 1, 300));
  expect(rs.some((r) => r.boss <= 0)).toBe(true); // 지금 2판(79초·71초)
  expect(rs.every((r) => r.boss < 0.7)).toBe(true);
});

test('결전장에 들어서자마자(첫 연출 동안 sim이 서 있어도) 뱃사공은 배 위에 있다 — 배·바퀴가 먼저 준비된다', () => {
  const w = createWorld(1, generateLakeArena(), 1, 1, { boss: 'plague_ferryman', minion: 'plague_villager' });
  w.land = 'lake';
  const b = boss(w);
  const hp = b.maxHp;
  readyFerryman(w, b);
  expect(w.fm).toBeTruthy();
  expect(wheels(w)).toHaveLength(4);
  expect(fromC(b)).toBeCloseTo(FERRYMAN.orbit);
  expect(b.maxHp).toBe(Math.round(hp * FERRYMAN.hp));
  readyFerryman(w, b); // 두 번 불러도 그대로
  step(w, []); // 첫 틱에 체력을 다시 줄이지 않는다
  expect(b.maxHp).toBe(Math.round(hp * FERRYMAN.hp));
  expect(wheels(w)).toHaveLength(4);
});
