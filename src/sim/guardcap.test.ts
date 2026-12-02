// 3막 레이드 보스 근위대장(guardcap.ts, ① 운하로 돌진): 방패에 막혀 절반, 물가에서 비켜서면 운하에 빠졌다가 땅 위 물가에 엎어져 두 배
import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { BRIDGE_SQUARE, CANAL, generateCapital } from './capitalmap';
import { spawnNear } from './gimmicks';
import { hurt } from './core';
import { GUARD, guardState } from './guardcap';
import { FLIGHT, flightSpots, startFlight } from './flight';
import { walkable } from './path';

const arena = (heroX: number) => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  const hero = w.entities[0];
  Object.assign(hero, { x: heroX, z: 16.5, maxHp: 1e9, hp: 1e9 });
  const boss = spawnNear(w, 'boss', 35.5, 16.5, 0.01, -1, 'raid_guard')!;
  Object.assign(boss, { x: 35.5, z: 16.5 });
  step(w, []);
  const s = guardState(w)!;
  Object.assign(s, { rest: 0, cd: 0 });
  return { w, hero, boss, s };
};
const until = (w: ReturnType<typeof arena>['w'], ok: () => boolean, sec = 10, each = () => {}) => { for (let i = 0; i < sec * 60 && !ok(); i++) step(w, []), each(); };

test('평소엔 방패에 막혀 절반(막힘 표시)', () => {
  const { w, hero, boss } = arena(30);
  const hp = boss.hp;
  hurt(w, boss, 1000, hero);
  expect(hp - boss.hp).toBe(1000 * GUARD.shield);
  expect(w.combos.some((c) => c.kind === 'ward')).toBe(true);
});

test('운하를 등지고 섰다가 비켜서면 돌진하다 물에 빠지고, 물보라 뒤 땅 위 물가에 엎어져 두 배로 맞는다', () => {
  const edge = BRIDGE_SQUARE.x + 0.6; // 운하 바로 옆 땅
  const { w, hero, boss, s } = arena(edge);
  until(w, () => s.phase === 'aim');
  expect(s.phase).toBe('aim');
  until(w, () => s.t >= GUARD.charge.aim - GUARD.charge.lock + 0.05); // 방향이 굳었다
  Object.assign(hero, { z: hero.z + 3 }); // 옆으로 비켜선다
  until(w, () => s.phase === 'splash', 3);
  expect(s.phase).toBe('splash');
  const hp = boss.hp;
  hurt(w, boss, 1000, hero);
  expect(boss.hp).toBe(hp); // 물보라 속에선 안 맞는다
  until(w, () => s.phase === 'prone', 2);
  expect(s.phase).toBe('prone');
  expect(walkable(w.grid, Math.floor(boss.x), Math.floor(boss.z))).toBe(true); // 땅 위
  expect(boss.x).toBeGreaterThanOrEqual(CANAL.x + CANAL.w);
  expect(Math.hypot(boss.x - edge, boss.z - 16.5)).toBeLessThan(1.5); // 방금 서 있던 자리 곁
  hurt(w, boss, 1000, hero);
  expect(hp - boss.hp).toBe(1000 * GUARD.wet);
  const [x, z] = [boss.x, boss.z];
  until(w, () => s.phase !== 'prone', GUARD.prone + 1);
  expect(Math.hypot(boss.x - x, boss.z - z)).toBeLessThan(0.3); // 엎어진 자리에서 미끄러지지 않는다
  expect(s.phase).toBe('rise');
});

test('광장 한가운데서 비켜서면 그냥 지나가 숨을 고른다(물에 안 빠진다)', () => {
  const { w, hero, s } = arena(35.5);
  Object.assign(hero, { z: 22 }); // 남쪽(운하와 나란히 — 물에서 먼 쪽)
  until(w, () => s.t >= GUARD.charge.aim - GUARD.charge.lock + 0.05 && s.phase === 'aim');
  Object.assign(hero, { x: hero.x + 3 });
  until(w, () => s.phase === 'tired' || s.phase === 'splash', 3);
  expect(s.phase).toBe('tired');
});

test('웨이브 3을 막으면 근위대장이 변하고(레터박스), 쓰러뜨리면 fallen', () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  w.entities[0].maxHp = w.entities[0].hp = 1e9;
  startFlight(w);
  const f = w.flight!;
  Object.assign(f, { phase: 'hold' });
  w.siege!.cleared = 3;
  step(w, []);
  expect(f.phase).toBe('turn');
  expect(flightSpots(w)[1].shown).toBe(true);
  until(w, () => f.phase === 'duel', FLIGHT.turn + 1);
  const boss = w.entities.find((e) => e.skin === 'raid_guard')!;
  expect(boss).toBeDefined();
  expect(flightSpots(w)[1].shown).toBe(false); // 보스가 그 자리를 잇는다
  Object.assign(boss, { hp: 0, state: 'dead' });
  step(w, []);
  expect(f.phase).toBe('fallen');
});
