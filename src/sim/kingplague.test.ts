// 2회차 국왕 역병 2단계(kingplague.ts): 검은 호수·호수의 심장
import { expect, test } from 'vitest';
import { createWorld, step, type World } from './world';
import { generateOutskirts } from './capitalmap';
import { kingState, kingTake } from './kingraid';
import { royal2 } from './kingraid2';
import { spawnNear } from './gimmicks';
import { heartOf, kingGrown, kingKneeling, kingShelled, KPLAGUE, pickPlague, plagueKingdom } from './kingplague';
import { hurt } from './core';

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
  if (K) K.cd = 99; // 시험할 때만 연다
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

// ── 호수의 심장 ──
const H = KPLAGUE.heart;
const ticks = (sec: number) => Math.round(sec * 60);
// 심장을 띄운다: 막을 두르고(cast) 솟아(rise) 떠 있는 상태까지
const hearted = (took = 0) => {
  const f = field();
  f.s.took = took;
  f.K.cd = 0;
  Object.assign(f.s, { rest: 0, phase: 'idle', t: 0 });
  for (let i = 0; i < 60 && f.s.phase !== 'shell'; i++) step(f.w, []);
  return f;
};
const heartEnt = (w: World) => w.entities[heartOf(w)!.id!];
const upNow = (w: World) => { for (let i = 0; i < ticks(H.cast + H.rise + 0.1) && heartOf(w)?.stage !== 'up'; i++) step(w, []); };

test('막을 두르면 국왕은 피해 0·막힘, 심장이 국왕에게서 dist m(옆쪽), 주인공에게서 away m 넘게 솟는다', () => {
  const { w, king, hero, s } = hearted();
  expect(s.phase).toBe('shell');
  expect(s.events).toContain('shell');
  expect(kingShelled(w)).toBe(true);
  const took = s.took;
  Object.assign(hero, { x: king.x, z: king.z + 1.5 }); // 가슴팍이어도
  expect(kingTake(w, king, 1000, hero)).toBe(0);
  expect(w.combos.at(-1)!.kind).toBe('ward');
  expect(s.took).toBe(took);
  upNow(w);
  const h = heartOf(w)!;
  expect(h.stage).toBe('up');
  expect(s.events).toContain('heart');
  const e = heartEnt(w);
  expect(e.skin).toBe('lake_heart');
  expect(e.maxHp).toBe(Math.round(king.maxHp * H.hp));
  const dk = Math.hypot(e.x - king.x, e.z - king.z);
  expect(dk).toBeGreaterThanOrEqual(H.dist[0] - 3 - 1);
  expect(dk).toBeLessThanOrEqual(H.dist[1] + 1);
  expect(Math.hypot(e.x - hero.x, e.z - hero.z)).toBeGreaterThan(H.away - 1.5); // 주인공은 그사이 조금 움직였을 수 있다
});

test('세 번째 막힘에 heartCue가 한 번 난다', () => {
  const { w, king, hero, s } = hearted();
  for (let i = 0; i < 4; i++) kingTake(w, king, 100, hero);
  expect(s.events.filter((e) => e === 'heartCue').length).toBe(1);
});

test('소환수가 막을 친 것도 0', () => {
  const { w, king, hero } = hearted();
  const pet = { ...hero, id: -5, kind: 'minion' as const };
  const n = w.combos.length;
  expect(kingTake(w, king, 1000, pet)).toBe(0);
  expect(w.combos.length).toBe(n); // 막힘 글자는 주인공 타격에만
});

test('깨면: 국왕이 burst 몫을 잃고 kneel초 무릎 — 어디를 쳐도 ×take, 치지 않는다, 지나면 일어선다', () => {
  const { w, king, hero, s, K } = hearted();
  upNow(w);
  const before = king.hp;
  const e = heartEnt(w);
  hurt(w, e, e.hp, hero);
  step(w, []);
  expect(s.events).toContain('heartBreak');
  expect(s.events).toContain('kneel');
  expect(kingKneeling(w)).toBe(true);
  expect(king.hp).toBeLessThanOrEqual(before - Math.round(king.maxHp * H.burst));
  Object.assign(hero, { x: king.x, z: king.z - 2 }); // 등 뒤
  expect(kingTake(w, king, 1000, hero)).toBe(Math.round(1000 * H.take));
  const hp = hero.hp;
  run(w, H.kneel - 0.3);
  expect(s.phase).toBe('idle');
  expect(hero.hp).toBe(hp); // 무릎 꿇은 동안 치지 않는다
  run(w, 0.5);
  expect(s.events).toContain('stand');
  expect(heartOf(w)).toBeNull();
  expect(K.cd).toBeGreaterThan(H.every - 1);
});

test('깨는 순간 국왕 체력이 모자라면 그 자리에서 쓰러진다', () => {
  const { w, king, hero } = hearted();
  upNow(w);
  king.hp = 10;
  const e = heartEnt(w);
  hurt(w, e, e.hp, hero);
  step(w, []);
  expect(king.state).toBe('dead');
});

test('못 깨면: up초 뒤 가라앉고 그 자리에서 해일 하나, 국왕 회복 없음', () => {
  const { w, king, s, two } = hearted();
  upNow(w);
  const e = heartEnt(w);
  const hp = king.hp;
  run(w, H.up + H.sink + 0.1);
  expect(s.events).toContain('heartSink');
  expect(e.state).toBe('dead');
  expect(two.tides.length).toBe(1);
  expect(king.hp).toBeLessThanOrEqual(hp);
  expect(kingShelled(w)).toBe(false);
  expect(heartOf(w)).toBeNull();
});

test('주인공이 죽으면 심장이 조용히 사라진다(해일 없음)', () => {
  const { w, hero, two } = hearted();
  upNow(w);
  const e = heartEnt(w);
  Object.assign(hero, { hp: 0, state: 'dead' });
  run(w, 0.2);
  expect(heartOf(w)).toBeNull();
  expect(e.state).toBe('dead');
  expect(two.tides.length).toBe(0);
});

test('심장이 있는 동안 새 해일·새 심장은 없다', () => {
  const { w, s, two } = hearted();
  upNow(w);
  two.cd.tide = 0;
  let tide = false;
  run(w, H.up - 0.5, () => (tide ||= s.phase === 'tide'));
  expect(tide).toBe(false);
  expect(s.events.filter((e) => e === 'shell').length).toBe(1);
});

test('심장 자리가 없으면 막도 두르지 않는다', () => {
  const { w, king, K } = field();
  const g = w.grid;
  for (let z = 0; z < g.h; z++) for (let x = 0; x < g.w; x++) if (Math.hypot(x + 0.5 - king.x, z + 0.5 - king.z) > 2.5) g.blocked[z * g.w + x] = 1;
  K.cd = 0;
  expect(pickPlague(w, king, royal2(w)!)).toBeNull();
  expect(heartOf(w)).toBeNull();
});

test('무릎·막 동안 울부짖음이 쌓이지 않는다', () => {
  const { w, king, hero, s } = hearted(999);
  Object.assign(hero, { x: king.x, z: king.z + 1.5 });
  upNow(w);
  expect(s.took).toBe(0); // 막을 두를 때 비운다
  kingTake(w, king, 1000, hero);
  const e = heartEnt(w);
  hurt(w, e, e.hp, hero);
  step(w, []);
  kingTake(w, king, 1000, hero);
  expect(s.took).toBe(0);
});

// ── 조준: 사거리 안의 심장이 먼저(국왕 탭은 그대로) ──
const between = (w: World, king: { x: number; z: number }, fromKing: number) => {
  const e = heartEnt(w);
  const d = Math.hypot(e.x - king.x, e.z - king.z);
  return { x: king.x + ((e.x - king.x) / d) * fromKing, z: king.z + ((e.z - king.z) / d) * fromKing, d };
};
test('조준: 사거리 안의 심장이 국왕보다 먼저, 멀면 가까운 국왕', async () => {
  const { nearest } = await import('./wizard');
  const { w, king, hero } = hearted();
  upNow(w);
  Object.assign(hero, between(w, king, 2));
  expect(nearest(w, hero, 12)?.skin).toBe('lake_heart');
  expect(nearest(w, hero, 5)?.skin).toBe('raid_king');
});
test('조준: 국왕을 탭(attack)하면 국왕을 친다 — 심장으로 바꾸지 않는다', () => {
  const { w, king, hero } = hearted();
  upNow(w);
  Object.assign(hero, between(w, king, 2));
  step(w, [{ type: 'attack', targetId: king.id }]);
  expect(hero.target).toBe(king.id);
});
test('공격 이동: 대상이 없으면 AMOVE 안의 심장부터', () => {
  const { w, king, hero } = hearted();
  upNow(w);
  const p = between(w, king, 0);
  Object.assign(hero, between(w, king, p.d - 5)); // 심장 5m, 국왕 4~5m
  step(w, [{ type: 'amove', x: king.x, z: king.z }]);
  step(w, []);
  expect(w.entities[hero.target!]?.skin).toBe('lake_heart');
});
