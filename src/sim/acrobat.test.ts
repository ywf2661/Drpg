// 궁수 곡예 탭: 갈고리 화살·공중제비 사격·기세·숨 멈춤. 설계: docs/superpowers/specs/2026-11-27-acrobat-tab-design.md
import { expect, test } from 'vitest';
import { createWorld, DT, GRAPPLE, MOMENTUM, setLevel, step, useClass, type Command, type SkillId, type World } from './world';
import { walkable } from './path';
import { roll } from './core';
import { grappleStat, shaft } from './ranger';

function ranger(map: string[], ranks: Partial<Record<SkillId, number>> = {}): World {
  const w = createWorld(1, map);
  useClass(w, 'ranger');
  setLevel(w, 1, 0);
  w.ranks = { ...w.ranks, grapple: 1, ...ranks };
  w.keys = { ...w.keys, dash: 'grapple' };
  w.res = 1e6;
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e5, maxHp: 1e5 });
  return w;
}
const run = (w: World, ticks: number, first: Command[] = []) => {
  for (let i = 0; i < ticks; i++) step(w, i ? [] : first);
};
const hero = (w: World) => w.entities[0];
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const still = (w: World) => w.entities.slice(1).forEach((e) => (e.stunT = 99)); // 적이 움직이지 않게

test('갈고리: 벽에 쏘면 벽 앞 걸을 수 있는 칸까지 끌려가고, 가는 동안 맞지 않는다', () => {
  const w = ranger(['H.......#']);
  run(w, 1, [{ type: 'dash', x: 8.5, z: 0.5 }]);
  let rolled = false;
  for (let i = 0; i < 70; i++) step(w, []), (rolled ||= hero(w).phase === 'roll'); // 끌려가는 중은 구르기(무적)
  expect(rolled).toBe(true);
  expect(hero(w).phase).toBe('none');
  expect(Math.floor(hero(w).x)).toBe(7);
  expect(walkable(w.grid, Math.floor(hero(w).x), Math.floor(hero(w).z))).toBe(true);
});

test('갈고리: 맵 가장자리로 쏴도 맵 밖·벽 안에 끼이지 않는다', () => {
  const w = ranger(['....', '.H..', '....']);
  run(w, 1, [{ type: 'dash', x: -5, z: -5 }]);
  run(w, 90);
  const h = hero(w);
  expect(h.x).toBeGreaterThanOrEqual(0);
  expect(h.z).toBeGreaterThanOrEqual(0);
  expect(walkable(w.grid, Math.floor(h.x), Math.floor(h.z))).toBe(true);
});

test('갈고리: 물 위로는 날아가지만 물 칸에서 멈추지 않는다', () => {
  const w = ranger(['H..uuu..#']);
  run(w, 1, [{ type: 'dash', x: 8.5, z: 0.5 }]);
  run(w, 90);
  expect(walkable(w.grid, Math.floor(hero(w).x), 0)).toBe(true);
  expect(hero(w).x).toBeLessThan(3); // 물 앞에서 멈춘다
});

test('갈고리: 작은 적은 내 앞(1m)으로 끌려온다', () => {
  const w = ranger(['H......m..']);
  still(w);
  run(w, 1, [{ type: 'dash', x: 7.5, z: 0.5 }]);
  run(w, 60);
  expect(hero(w).x).toBeCloseTo(0.5, 1);
  expect(dist(hero(w), w.entities[1])).toBeCloseTo(GRAPPLE.hold, 0);
});

test('갈고리: 보스는 내가 날아가 걷어차고, 보스는 기절하며 나는 1.5m 튕겨 나온다', () => {
  const w = ranger(['H......M...']);
  const boss = w.entities[1];
  still(w);
  run(w, 1, [{ type: 'dash', x: 7.5, z: 0.5 }]);
  boss.stunT = 0;
  for (let i = 0; i < 90 && boss.hp === boss.maxHp; i++) (boss.stunT = Math.max(boss.stunT, 0)), step(w, []);
  expect(boss.hp).toBeLessThan(boss.maxHp);
  expect(boss.stunT).toBeGreaterThan(0.5);
  run(w, 30);
  expect(dist(hero(w), boss)).toBeGreaterThan(GRAPPLE.hold + GRAPPLE.bounce - 0.5);
  expect(dist(hero(w), boss)).toBeLessThan(GRAPPLE.hold + GRAPPLE.bounce + 0.5);
});

test('갈고리: 아무것도 안 맞으면 재사용 대기가 절반만 든다', () => {
  const w = ranger(['H...................']);
  run(w, 1, [{ type: 'dash', x: 19.5, z: 0.5 }]);
  run(w, 40);
  expect(w.grapple).toBeNull();
  expect(w.dashCd).toBeLessThan(grappleStat(w).cd / 2);
  expect(w.dashCd).toBeGreaterThan(grappleStat(w).cd / 2 - 1);
});

test('갈고리 5단계: 연달아 두 번 쓸 수 있고, 여분은 재사용 시간 뒤 다시 찬다', () => {
  const w = ranger(['H......#'], { grapple: 5 });
  run(w, 1);
  expect(w.grappleSpare).toBe(true);
  run(w, 1, [{ type: 'dash', x: 7.5, z: 0.5 }]);
  expect(w.dashCd).toBe(0);
  run(w, 60);
  run(w, 1, [{ type: 'dash', x: 0.5, z: 0.5 }]);
  expect(w.dashCd).toBeGreaterThan(0);
  run(w, Math.ceil(grappleStat(w).cd / DT) + 2);
  expect(w.grappleSpare).toBe(true);
});

// 공중제비 사격: 칸 shout에 끼운다
const flipper = (map: string[], r = 1) => {
  const w = ranger(map, { flip: r });
  w.keys = { ...w.keys, shout: 'flip' };
  return w;
};

test('공중제비: 바라보는 반대쪽으로 3m 물러나고, 떠난 자리 1.8m 안의 적이 맞는다', () => {
  const w = flipper(['.........', '....Hm...', '.........']);
  still(w);
  const [x0, m] = [hero(w).x, w.entities[1]];
  run(w, 60, [{ type: 'shout', x: m.x, z: m.z }]);
  expect(x0 - hero(w).x).toBeCloseTo(3, 0);
  expect(m.hp).toBeLessThan(m.maxHp);
});

test('공중제비: 떠난 자리에서 먼 적은 맞지 않는다', () => {
  const w = flipper(['............', 'H.........m.']);
  still(w);
  const m = w.entities[1];
  run(w, 60, [{ type: 'shout', x: m.x, z: m.z }]);
  expect(m.hp).toBe(m.maxHp);
});

test('공중제비: 도는 동안 맞지 않는다(구르기)', () => {
  const w = flipper(['.........', '....Hm...']);
  still(w);
  run(w, 3, [{ type: 'shout', x: 5.5, z: 1.5 }]);
  expect(hero(w).phase).toBe('roll');
});

test('공중제비: 벽에 등을 대고 쓰면 제자리에서 돌고 화살은 떠난 자리에 떨어진다', () => {
  const w = flipper(['#Hm....']);
  still(w);
  const m = w.entities[1];
  run(w, 60, [{ type: 'shout', x: m.x, z: m.z }]);
  expect(walkable(w.grid, Math.floor(hero(w).x), 0)).toBe(true);
  expect(hero(w).x).toBeCloseTo(1.5, 0);
  expect(m.hp).toBeLessThan(m.maxHp);
});

test('공중제비 5단계: 착지하며 떠난 자리 쪽으로 관통 화살을 한 발 더 쏜다', () => {
  const w = flipper(['............', '........H...'], 5);
  run(w, 1, [{ type: 'shout', x: 11, z: 1.5 }]);
  let shot: { dx: number } | undefined;
  for (let i = 0; i < 60 && !shot; i++) step(w, []), (shot = w.shots.find((s) => s.kind === 'pierce'));
  expect(shot).toBeDefined();
  expect(shot!.dx).toBeGreaterThan(0.9); // 떠난 자리(오른쪽) 쪽
});

// 기세: 착지 직후 화살. 화살 피해(roll)의 범위를 재 둔다
const span = (w: World) => {
  const xs = Array.from({ length: 300 }, () => roll(w, hero(w)));
  return [Math.min(...xs), Math.max(...xs)];
};
const landRoll = (w: World) => {
  run(w, 1, [{ type: 'roll', x: hero(w).x + 3, z: hero(w).z }]);
  for (let i = 0; i < 60 && hero(w).phase !== 'none'; i++) step(w, []);
};

test('기세: 구르기로 착지한 직후 화살은 반드시 치명타이고 1.3배 빠르다', () => {
  const w = ranger(['H.........m'], { momentum: 1 });
  still(w);
  landRoll(w);
  expect(w.momentumT).toBeGreaterThan(0);
  const [lo] = span(w);
  for (let i = 0; i < 20; i++) shaft(w, hero(w), w.entities[1]);
  expect(w.shots.every((s) => s.dmg >= 2 * lo)).toBe(true);
  expect(w.shots.every((s) => s.fast === MOMENTUM.speed)).toBe(true);
});

test('기세: 시간이 지나면 보통 화살이다', () => {
  const w = ranger(['H.........m'], { momentum: 1 });
  still(w);
  landRoll(w);
  run(w, Math.ceil(0.9 / DT));
  const [, hi] = span(w);
  for (let i = 0; i < 20; i++) shaft(w, hero(w), w.entities[1]);
  expect(w.shots.every((s) => s.dmg <= hi && !s.fast)).toBe(true);
});

test('기세: 배우지 않으면 착지해도 아무것도 없다', () => {
  const w = ranger(['H.........m']);
  landRoll(w);
  expect(w.momentumT).toBe(0);
});

test('기세와 치명 패시브가 겹쳐도 2배를 두 번 곱하지 않는다', () => {
  const w = ranger(['H.........m'], { momentum: 1, crit: 5 });
  still(w);
  landRoll(w);
  const [, hi] = span(w);
  for (let i = 0; i < 100; i++) shaft(w, hero(w), w.entities[1]);
  expect(Math.max(...w.shots.map((s) => s.dmg))).toBeLessThanOrEqual(2 * hi);
});

test('기세: 갈고리·공중제비 착지도 기세를 준다', () => {
  const g = ranger(['H.......#'], { momentum: 1 });
  run(g, 1, [{ type: 'dash', x: 8.5, z: 0.5 }]);
  let got = false;
  for (let i = 0; i < 80; i++) step(g, []), (got ||= g.momentumT > 0);
  expect(got).toBe(true);
  const f = flipper(['.........', '....Hm...']);
  f.ranks.momentum = 1;
  still(f);
  run(f, 1, [{ type: 'shout', x: 5.5, z: 1.5 }]);
  got = false;
  for (let i = 0; i < 60; i++) step(f, []), (got ||= f.momentumT > 0);
  expect(got).toBe(true);
});
