// 「대장간 진열대」(3막 전설, 기사 무기). 설계: docs/superpowers/specs/2026-12-01-act3-legends-design.md
import { expect, test } from 'vitest';
import { cleave } from './abilities';
import { makeEntity } from './core';
import { rackArea, rackCleave, rackSwing, tickRack } from './rack';
import { cleaveStat } from './core';
import { DT, LEGEND3, SKILL, type Entity, type World } from './rules';
import { createWorld, makeUnique, step, useClass } from './world';

const R = LEGEND3.rack;
const MAP = Array.from({ length: 15 }, (_, z) => (z === 7 ? '.......H.......' : '...............'));
const wear = (w: World) => {
  const it = makeUnique(w, 'rack', 0, 0, 4);
  w.gear.weapon = 4;
  w.mods.weapon = it.affixes!;
};
// 주인공은 (7.5, 7.5)에서 +z를 본다. 적은 주인공 기준 (dx, dz)에
const arena = (weapon: World['rack']['weapon']) => {
  const w = createWorld(1, MAP);
  useClass(w, 'knight');
  wear(w);
  w.rack.weapon = weapon;
  const hero = w.entities[0];
  hero.facing = 0;
  return { w, hero };
};
const foe = (w: World, hero: Entity, dx: number, dz: number) => {
  const e = Object.assign(makeEntity(w.entities.length, 'minion', hero.x + dx, hero.z + dz, 1), { hp: 1e6, maxHp: 1e6, target: null });
  w.entities.push(e);
  return e;
};
const hitOf = (e: Entity) => e.hp < 1e6;
const run = (w: World, sec: number) => { for (let i = Math.round(sec / DT); i > 0; i--) tickRack(w); };

test('5초 유지 → 0.8초 룰렛 → 다른 무기', () => {
  const { w } = arena('greatsword');
  run(w, R.swap - 0.05);
  expect(w.rack.spin).toBe(0);
  run(w, 0.1);
  expect(w.rack.spin).toBeGreaterThan(0);
  expect(w.rack.next).not.toBeNull();
  expect(w.rack.next).not.toBe('greatsword');
  const next = w.rack.next;
  run(w, R.spin);
  expect(w.rack.weapon).toBe(next);
  expect(w.rack.spin).toBe(0);
});

test('룰렛 동안은 지금 무기로 친다', () => {
  const { w, hero } = arena('hammer');
  w.rack.t = R.swap;
  tickRack(w);
  expect(w.rack.spin).toBeGreaterThan(0);
  const back = foe(w, hero, 0, -1); // 뒤: 쇠망치(둘레 원)만 맞는다
  rackSwing(w, hero, back);
  expect(hitOf(back)).toBe(true);
});

test('대검 평타: 앞 반원 2.5m 모두, 뒤는 안 맞음', () => {
  const { w, hero } = arena('greatsword');
  const [a, b, c] = [foe(w, hero, 0, 2.2), foe(w, hero, 1.6, 0.6), foe(w, hero, 0, -1.5)];
  rackSwing(w, hero, a);
  expect([hitOf(a), hitOf(b), hitOf(c)]).toEqual([true, true, false]);
});

test('창 평타: 앞 3m 일직선 관통, 옆 1m 밖은 안 맞음', () => {
  const { w, hero } = arena('spear');
  const [a, b, c, d] = [foe(w, hero, 0, 1), foe(w, hero, 0.2, 2.8), foe(w, hero, 1.2, 1.5), foe(w, hero, 0, 3.6)];
  rackSwing(w, hero, a);
  expect([hitOf(a), hitOf(b), hitOf(c), hitOf(d)]).toEqual([true, true, false, false]);
});

test('도끼 평타: 치명 +25%', () => {
  const crits = (weapon: World['rack']['weapon']) => {
    const { w, hero } = arena(weapon);
    const e = foe(w, hero, 0, 1);
    let n = 0;
    const dmgs: number[] = [];
    for (let i = 0; i < 400; i++) {
      e.hp = 1e6;
      rackSwing(w, hero, e);
      dmgs.push(1e6 - e.hp);
    }
    const lo = Math.min(...dmgs);
    for (const d of dmgs) if (d >= lo * 1.9) n++;
    return n / 400;
  };
  expect(crits('axe') - crits('spear')).toBeGreaterThan(0.15); // 진열대에 굴린 치명 옵션은 둘 다 같다
});

test('쇠망치 평타: 둘레 1.5m 원 모두 + 멈칫', () => {
  const { w, hero } = arena('hammer');
  const [a, b, c] = [foe(w, hero, 0, 1), foe(w, hero, 0, -1.2), foe(w, hero, 0, 2.5)];
  rackSwing(w, hero, a);
  expect([hitOf(a), hitOf(b), hitOf(c)]).toEqual([true, true, false]);
  expect(b.stunT).toBeGreaterThanOrEqual(R.hamStun);
});

test('가르기 대검: 반경 ×1.4, 밀쳐 내는 거리 ×2', () => {
  const { w, hero } = arena('greatsword');
  const r = SKILL.radius;
  const far = foe(w, hero, 0, r * 1.3);
  const z0 = far.z;
  rackCleave(w, hero);
  expect(hitOf(far)).toBe(true);
  expect(far.z - z0).toBeGreaterThan(1.5);
});

test('가르기 창: 1m 뛰어들며 반경 ×2 일직선', () => {
  const { w, hero } = arena('spear');
  const z0 = hero.z;
  const r = SKILL.radius;
  const [a, b] = [foe(w, hero, 0, r * 1.8 + R.cleaveSpearStep), foe(w, hero, 1.5, 1)];
  rackCleave(w, hero);
  expect(hero.z - z0).toBeCloseTo(R.cleaveSpearStep, 1);
  expect([hitOf(a), hitOf(b)]).toEqual([true, false]);
});

test('가르기 도끼: 두 번, 0.15초 사이, 한 번에 ×0.6', () => {
  const { w, hero } = arena('axe');
  const e = foe(w, hero, 0, 1);
  rackCleave(w, hero);
  const one = 1e6 - e.hp;
  expect(one).toBeGreaterThan(0);
  run(w, R.cleaveAxeGap + DT);
  expect(1e6 - e.hp).toBeGreaterThan(one);
  const two = 1e6 - e.hp;
  run(w, 1);
  expect(1e6 - e.hp).toBe(two);
});

test('가르기 쇠망치: 둘레 원, 1초 기절, 밀쳐 냄 없음', () => {
  const { w, hero } = arena('hammer');
  const e = foe(w, hero, 0, -1);
  const z0 = e.z;
  rackCleave(w, hero);
  expect(hitOf(e)).toBe(true);
  expect(e.stunT).toBeGreaterThanOrEqual(R.cleaveHamStun);
  expect(e.z).toBe(z0);
});

test('가르기 5단계: 대검 한 바퀴 / 창 앞뒤 / 도끼 세 번 / 쇠망치 반경 ×1.3', () => {
  const r = SKILL.radius;
  {
    const { w, hero } = arena('greatsword');
    w.ranks.cleave = 5;
    const e = foe(w, hero, 0, -1);
    rackCleave(w, hero);
    expect(hitOf(e)).toBe(true);
  }
  {
    const { w, hero } = arena('spear');
    w.ranks.cleave = 5;
    const e = foe(w, hero, 0, -1);
    rackCleave(w, hero);
    expect(hitOf(e)).toBe(true);
  }
  {
    const { w, hero } = arena('axe');
    w.ranks.cleave = 5;
    const e = foe(w, hero, 0, 1);
    const hits: number[] = [];
    rackCleave(w, hero);
    hits.push(1e6 - e.hp);
    for (let i = 0; i < 40; i++) { tickRack(w); if (1e6 - e.hp !== hits[hits.length - 1]) hits.push(1e6 - e.hp); }
    expect(hits.length).toBe(3);
  }
  {
    const { w, hero } = arena('hammer');
    w.ranks.cleave = 5;
    const e = foe(w, hero, 0, -(r + 0.2 * 4) * 1.2);
    rackCleave(w, hero);
    expect(hitOf(e)).toBe(true);
  }
});

test('진열대 가르기에도 벼림이 붙는다', () => {
  for (const weapon of ['greatsword', 'spear', 'axe', 'hammer'] as const) {
    const { w, hero } = arena(weapon);
    w.edge = { kind: 'flame', left: 6, t: 0 };
    foe(w, hero, 0, 1);
    rackCleave(w, hero);
    expect(w.edgeHits.length).toBeGreaterThan(0);
  }
});

test('cleave()가 진열대를 입으면 진열대 가르기로, 벗으면 원래대로', () => {
  const { w, hero } = arena('hammer');
  const back = foe(w, hero, 0, -1);
  cleave(w, hero);
  expect(hitOf(back)).toBe(true); // 쇠망치 = 둘레 원
  w.mods.weapon = [];
  const back2 = foe(w, hero, 0, -1);
  cleave(w, hero);
  expect(hitOf(back2)).toBe(false); // 원래 가르기는 앞 반원
});

test('진열대를 입은 기사의 평타는 진열대 휘두름(step으로)', () => {
  const { w, hero } = arena('hammer');
  const front = foe(w, hero, 0, 1);
  const back = foe(w, hero, 0, -1);
  Object.assign(front, { stunT: 1e9 });
  hero.target = front.id;
  hero.state = 'attack';
  for (let i = 0; i < 60; i++) step(w, []);
  expect(hitOf(back)).toBe(true);
});

test('가르기 범위(바닥 표시가 그리는 것): 대검 반원 ×1.4, 창 일직선 반경×2, 도끼 반원 그대로, 쇠망치 둘레 원', () => {
  const { w } = arena('greatsword');
  const r = cleaveStat(w).radius;
  const area = (k: World['rack']['weapon']) => { w.rack.weapon = k; return rackArea(w); };
  expect(area('greatsword')).toEqual({ kind: 'half', r: r * R.cleaveGsR, back: 0 });
  expect(area('spear')).toEqual({ kind: 'line', r: r * 2, back: 0 });
  expect(area('axe')).toEqual({ kind: 'half', r, back: 0 });
  expect(area('hammer')).toEqual({ kind: 'ring', r, back: 0 });
});
