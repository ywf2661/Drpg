// 2회차 국왕 역병 2단계(kingplague.ts): 검은 호수·역병 끌어당기기·검은 비·거미줄·왕관 낙하
import { expect, test } from 'vitest';
import { createWorld, step, type World } from './world';
import { generateOutskirts } from './capitalmap';
import { kingState, kingTake } from './kingraid';
import { royal2 } from './kingraid2';
import { spawnNear } from './gimmicks';
import { KPLAGUE, kingDraining, kingGrown, pickPlague, plagueKingdom } from './kingplague';

const field = (route: 'light' | 'plague' = 'plague', plague = 100) => {
  const w = createWorld(7, generateOutskirts());
  Object.assign(w, { land: 'outskirts', loop: 2, route, plague });
  const hero = w.entities[0];
  Object.assign(hero, { x: 30, z: 26, maxHp: 1e9, hp: 1e9 });
  const king = spawnNear(w, 'boss', 30, 18.5, 0.01, -1, 'raid_king')!;
  king.facing = 0;
  step(w, []);
  const two = royal2(w)!;
  two.cd = { grab: 99, tide: 99, devour: 99 };
  king.hp = Math.floor(king.maxHp * 0.49);
  step(w, []);
  const K = plagueKingdom(w);
  if (K) K.cd = { rain: 99, web: 99, crown: 99 }; // 시험할 패턴만 연다
  return { w, hero, king, s: kingState(w)!, two, K: K! };
};
const run = (w: World, sec: number, each?: () => void) => { for (let i = 0; i < sec * 60; i++) step(w, []), each?.(); };
const transform = (w: World) => (w.blight = { fx: [], lordCd: 0, king: { on: true, t: 100, rise: 0, fearT: 3 } });

test('역병 루트 50%: 검은 호수(lake)가 번지고 국왕이 커진다 — 빛 루트엔 없다', () => {
  const { w, s, K } = field();
  expect(K).toBeTruthy();
  expect(s.events).toContain('lake');
  run(w, 2);
  expect(kingGrown(w)).toBe(1);
  expect(plagueKingdom(field('light').w)).toBeNull();
});

test('역병 끌어당기기: 초당 drain씩 빨리고, 다 빨리면 국왕이 한 번 크게 회복한다', () => {
  const { w, king, s } = field('plague', 20);
  expect(kingDraining(w)).toBe(true);
  run(w, 1);
  expect(w.plague!).toBeCloseTo(20 - KPLAGUE.drain, 0);
  const hp = king.hp;
  run(w, 4);
  expect(w.plague).toBe(0);
  expect(s.events).toContain('drained');
  expect(king.hp).toBeGreaterThanOrEqual(hp + Math.round(king.maxHp * KPLAGUE.heal) - king.maxHp * 0.02);
  const after = king.hp;
  run(w, 2);
  expect(king.hp).toBeLessThanOrEqual(after); // 빈 게이지로는 더 회복하지 않는다
});

test('변신하면 실이 끊기고(게이지를 빨리지 않는다) 국왕이 받는 피해 ×take', () => {
  const { w, king, hero } = field('plague', 80);
  Object.assign(hero, { x: king.x, z: king.z + 1.5 }); // 가슴팍
  const plain = kingTake(w, king, 1000, hero);
  transform(w);
  expect(kingDraining(w)).toBe(false);
  expect(kingTake(w, king, 1000, hero)).toBe(Math.round(plain * KPLAGUE.take));
});

test('검은 비: 주인공 둘레에 많이 떨어진다(곁에 서 있으면 맞는다)', () => {
  const { w, hero, K, s, two } = field();
  K.cd.rain = 0;
  Object.assign(s, { rest: 0, phase: 'idle', t: 0 });
  expect(pickPlague(w, w.entities.find((e) => e.skin === 'raid_king')!, two)).toBe('rain');
  let most = 0;
  run(w, 1.4, () => (most = Math.max(most, K.drops.length)));
  expect(most).toBeGreaterThanOrEqual(KPLAGUE.rain.n - 2);
  const hp = hero.hp;
  run(w, 3);
  expect(hero.hp).toBeLessThan(hp);
});

test('거미줄: 닿으면 묶이고, 끊을 자리를 베면 끊긴다', () => {
  const { w, hero, K, s } = field();
  K.webs.push({ x0: hero.x - 6, z0: hero.z, x1: hero.x + 6, z1: hero.z, t: 0, cut: null });
  run(w, 1.2);
  expect(s.events).toContain('webbed');
  expect(K.bound).toBeGreaterThan(0);
  // 다른 줄: 끊을 자리를 쓰러뜨리면 끊긴다
  Object.assign(hero, { stunT: 0, x: hero.x, z: hero.z + 3 });
  K.webs.push({ x0: hero.x - 6, z0: hero.z - 2, x1: hero.x + 6, z1: hero.z - 2, t: 0, cut: null });
  run(w, 1);
  const web = K.webs[0];
  expect(web.cut).not.toBeNull();
  Object.assign(w.entities[web.cut!], { hp: 0, state: 'dead' });
  run(w, 0.2);
  expect(s.events).toContain('webCut');
  expect(K.webs.length).toBe(0);
});

test('왕관 낙하: 고리 셋이 퍼진다 — 틈에 서면 무사, 아니면 맞는다', () => {
  const a = field();
  const ka = a.w.entities.find((e) => e.skin === 'raid_king')!;
  a.K.rings.push({ x: ka.x, z: ka.z, t: 0, hole: Math.atan2(a.hero.x - ka.x, a.hero.z - ka.z), hit: [] });
  run(a.w, 2.5);
  expect(a.K.rings[0]?.hit ?? []).not.toContain(0);
  const b = field();
  const kb = b.w.entities.find((e) => e.skin === 'raid_king')!;
  const ring = { x: kb.x, z: kb.z, t: 0, hole: Math.atan2(b.hero.x - kb.x, b.hero.z - kb.z) + Math.PI, hit: [] as number[] };
  b.K.rings.push(ring);
  run(b.w, 2.5);
  expect(ring.hit).toContain(0);
});

test('역병 2단계엔 게이지가 덜 찼어도 변신한다(남은 만큼 짧게) — 평소엔 가득해야', async () => {
  const { plagueKing } = await import('./blight');
  const { w } = field('plague', 40);
  expect(plagueKing(w)).toBe(1);
  expect(w.blight!.king!.t).toBeCloseTo(120 * 0.4, 5);
  const plain = createWorld(7, generateOutskirts());
  Object.assign(plain, { route: 'plague', plague: 40 });
  expect(plagueKing(plain)).toBe(0);
});
