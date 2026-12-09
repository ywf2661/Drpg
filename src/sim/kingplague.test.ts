// 2회차 국왕 역병 2단계(kingplague.ts): 검은 호수·호수의 심장
import { expect, test } from 'vitest';
import { createWorld, step, type World } from './world';
import { generateOutskirts } from './capitalmap';
import { kingState } from './kingraid';
import { royal2 } from './kingraid2';
import { spawnNear } from './gimmicks';
import { kingGrown, plagueKingdom } from './kingplague';

const field = (route: 'light' | 'plague' = 'plague', plague = 100) => {
  const w = createWorld(7, generateOutskirts());
  Object.assign(w, { land: 'outskirts', loop: 2, route, plague });
  const hero = w.entities[0];
  Object.assign(hero, { x: 30, z: 26, maxHp: 1e9, hp: 1e9 });
  const king = spawnNear(w, 'boss', 30, 18.5, 0.01, -1, 'raid_king')!;
  king.facing = 0;
  step(w, []);
  const two = royal2(w)!;
  two.cd = { tide: 99 };
  king.hp = Math.floor(king.maxHp * 0.49);
  step(w, []);
  const K = plagueKingdom(w);
  return { w, hero, king, s: kingState(w)!, two, K: K! };
};
const run = (w: World, sec: number, each?: () => void) => { for (let i = 0; i < sec * 60; i++) step(w, []), each?.(); };

test('역병 루트 50%: 검은 호수(lake)가 번지고 국왕이 커진다 — 빛 루트엔 없다', () => {
  const { w, s, K } = field();
  expect(K).toBeTruthy();
  expect(s.events).toContain('lake');
  run(w, 2);
  expect(kingGrown(w)).toBe(1);
  expect(plagueKingdom(field('light').w)).toBeNull();
});
