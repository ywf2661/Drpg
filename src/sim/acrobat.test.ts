// 궁수 곡예 탭: 갈고리 화살·공중제비 사격·기세·숨 멈춤. 설계: docs/superpowers/specs/2026-11-27-acrobat-tab-design.md
import { expect, test } from 'vitest';
import { createWorld, DT, GRAPPLE, MOMENTUM, ROLL, setLevel, step, useClass, type Command, type SkillId, type World } from './world';
import { walkable } from './path';
import { hurt, roll } from './core';
import { grappleStat, shaft } from './ranger';
import { think } from './bot';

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

// 숨 멈춤: 칸 throw에 끼운다. 관통 사격은 cleave
const breather = (map: string[], r = 1) => {
  const w = ranger(map, { breath: r });
  w.keys = { ...w.keys, throw: 'breath' };
  return w;
};
const moved = (w: World, ticks: number, cmds: Command[] = []) => {
  const p = w.entities.map((e) => [e.x, e.z]);
  run(w, ticks, cmds);
  return w.entities.map((e, i) => Math.hypot(e.x - p[i][0], e.z - p[i][1]));
};

test('숨 멈춤: 동안 적은 거의 안 움직이고 주인공은 제 속도로 걷는다', () => {
  const plain = breather(['.....w..............', 'H...................']);
  const normal = moved(plain, 60, [{ type: 'move', x: 0.5, z: 0.5 }]);
  const w = breather(['.....w..............', 'H...................']);
  run(w, 1, [{ type: 'throw' }]);
  expect(w.slowT).toBeGreaterThan(0);
  const slow = moved(w, 60, [{ type: 'move', x: 0.5, z: 0.5 }]);
  expect(slow[1]).toBeLessThan(normal[1] * 0.1 + 0.01);
  expect(normal[1]).toBeGreaterThan(0.5);
  expect(slow[0]).toBeCloseTo(normal[0], 0);
});

test('숨 멈춤: 쏜 화살은 풀린 뒤에야 맞는다', () => {
  const w = breather(['H.....m']);
  still(w);
  const m = w.entities[1];
  run(w, 1, [{ type: 'throw' }]);
  run(w, 1, [{ type: 'skill', x: m.x, z: m.z }]);
  run(w, 185);
  expect(m.hp).toBe(m.maxHp);
  expect(w.slowT).toBe(0);
  run(w, 60);
  expect(m.hp).toBeLessThan(m.maxHp);
});

test('숨 멈춤: 화살비는 하늘에 멈춰 있다가 풀린 뒤 떨어진다', () => {
  const w = breather(['H.....m']);
  w.ranks.rain = 1;
  w.keys.shout = 'rain';
  still(w);
  const m = w.entities[1];
  run(w, 1, [{ type: 'throw' }]);
  run(w, 1, [{ type: 'shout', x: m.x, z: m.z }]);
  run(w, 150);
  expect(m.hp).toBe(m.maxHp);
  expect(w.volleys).toHaveLength(1);
  run(w, 60);
  expect(m.hp).toBeLessThan(m.maxHp);
});

test('숨 멈춤: 다시 누르면 바로 풀리고 남은 시간만큼 재사용 대기가 준다', () => {
  const w = breather(['H.....m']);
  run(w, 1, [{ type: 'throw' }]);
  const full = w.throwCd;
  run(w, 60);
  const left = w.slowT;
  run(w, 1, [{ type: 'throw' }]);
  expect(w.slowT).toBe(0);
  expect(w.throwCd).toBeCloseTo(full - 1 - left, 1);
});

test('숨 멈춤: 안 누르면 3초 뒤 저절로 풀린다(5단계 3.5초)', () => {
  const w = breather(['H.....m']);
  run(w, 1, [{ type: 'throw' }]);
  run(w, Math.round(2.9 / DT));
  expect(w.slowT).toBeGreaterThan(0);
  run(w, Math.round(0.2 / DT));
  expect(w.slowT).toBe(0);
  const v = breather(['H.....m'], 5);
  run(v, 1, [{ type: 'throw' }]);
  run(v, Math.round(3.4 / DT));
  expect(v.slowT).toBeGreaterThan(0);
});

test('숨 멈춤: 갈고리 화살은 재사용 대기 없이 쓴다', () => {
  const w = breather(['H......#']);
  run(w, 1, [{ type: 'throw' }]);
  run(w, 1, [{ type: 'dash', x: 7.5, z: 0.5 }]);
  expect(w.dashCd).toBe(0);
});

test('숨 멈춤: 주인공의 재사용 대기는 제 속도로 돈다', () => {
  const w = breather(['H.....m']);
  run(w, 1, [{ type: 'throw' }]);
  w.skillCd = 2;
  run(w, 60);
  expect(w.skillCd).toBeCloseTo(1, 1);
});

test('숨 멈춤 중 갈고리로 보스를 걷어차면 피해·기절은 바로 들어간다', () => {
  const w = breather(['H......M...']);
  const boss = w.entities[1];
  run(w, 1, [{ type: 'throw' }]);
  run(w, 1, [{ type: 'dash', x: boss.x, z: boss.z }]);
  run(w, 50);
  expect(boss.hp).toBeLessThan(boss.maxHp);
  expect(boss.stunT).toBeGreaterThan(0.5);
});

test('숨 멈춤 중 주인공이 죽으면 풀린다, 새 층은 평소 속도', () => {
  const w = breather(['H.....m']);
  run(w, 1, [{ type: 'throw' }]);
  hurt(w, hero(w), 1e7);
  run(w, 1);
  expect(w.slowT).toBe(0);
  expect(createWorld(1, ['H.']).slowT).toBe(0);
});

test('숨 멈춤: 세상 차례 — 적 화살·불길·매는 느리고, 구르기·물약 회복은 1배', () => {
  const map = ['H.........', '..........'];
  const a = breather(map);
  a.ranks.swoop = 1;
  const b = breather(map);
  b.ranks.swoop = 1;
  run(b, 1, [{ type: 'throw' }]);
  for (const w of [a, b]) {
    w.shots.push({ id: 999, x: 9, z: 1, dx: -1, dz: 0, dmg: 1, left: 9, kind: 'arrow' });
    w.fires.push({ id: 998, x0: 5, z0: 0.5, x1: 5, z1: 0.5, t: 3, acc: 0, r: 0.5, mult: 0.1 });
  }
  run(a, 30);
  run(b, 30);
  expect(b.shots.find((s) => s.id === 999)!.x).toBeGreaterThan(a.shots.find((s) => s.id === 999)?.x ?? -1);
  expect(b.fires[0].t).toBeGreaterThan(a.fires[0]?.t ?? 0);
  const r1 = moved(a, 10, [{ type: 'roll', x: 5, z: 0.5 }])[0];
  const r2 = moved(b, 10, [{ type: 'roll', x: 5, z: 0.5 }])[0];
  expect(r2).toBeCloseTo(r1, 1);
});

test('봇(궁수 기본): 붙은 적이 있으면 그 반대쪽으로, 보스에겐 그쪽으로 갈고리를 쏜다', () => {
  const w = ranger(['..........', '....Hm....', '..........']);
  w.dashCd = 0;
  const flee = think(w, true, false).find((c) => c.type === 'dash');
  expect(flee && 'x' in flee && flee.x! < hero(w).x).toBe(true);
  const b = ranger(['..........', 'H......M..', '..........']);
  const go = think(b, true, false).find((c) => c.type === 'dash');
  expect(go && 'x' in go && go.x! > hero(b).x).toBe(true);
});

test('갈고리: 물 건너 큰 적에게 날아가다 물 앞에서 막히면 걷어차지 못한다', () => {
  const w = ranger(['H..uuuu.M..']);
  const boss = w.entities[1];
  still(w);
  run(w, 1, [{ type: 'dash', x: boss.x, z: boss.z }]);
  run(w, 90);
  expect(boss.hp).toBe(boss.maxHp);
});

test('구르기가 도중에 끊겨도 다음 구르기는 평소 속도이고 공중제비 화살이 남지 않는다', () => {
  const w = flipper(['............', '.....H......'], 5);
  run(w, 1, [{ type: 'shout', x: 11, z: 1.5 }]);
  Object.assign(hero(w), { phase: 'none', state: 'idle' }); // 다른 기믹이 끊었다
  w.rollSpeed = GRAPPLE.speed;
  const x0 = hero(w).x;
  run(w, 1, [{ type: 'roll', x: 0, z: 1.5 }]);
  run(w, 5);
  expect(x0 - hero(w).x).toBeLessThan(ROLL.speed * 6 * DT + 0.05);
  for (let i = 0; i < 60; i++) step(w, []);
  expect(w.shots.filter((s) => s.kind === 'pierce')).toHaveLength(0);
});

test('숨 멈춤이 저절로 풀려도 하얗게 번쩍인다', () => {
  const w = breather(['H.....m']);
  run(w, 1, [{ type: 'throw' }]);
  let flashed = false;
  for (let i = 0; i < 200; i++) step(w, []), (flashed ||= w.breathFlash > 0);
  expect(flashed).toBe(true);
});

test('숨 멈춤: 갈고리로 끌려가는 중에도 다시 누르면 풀린다', () => {
  const w = breather(['H.......#']);
  run(w, 1, [{ type: 'throw' }]);
  run(w, 1, [{ type: 'dash', x: 8.5, z: 0.5 }]);
  for (let i = 0; i < 40 && hero(w).phase !== 'roll'; i++) step(w, []);
  expect(hero(w).phase).toBe('roll');
  run(w, 1, [{ type: 'throw' }]);
  expect(w.slowT).toBe(0);
});

test('배 위에서는 갈고리·공중제비를 쓰지 않는다', () => {
  const w = ranger(['H.......#'], { flip: 1 });
  w.keys.shout = 'flip';
  w.ride = { ...(w.ride ?? {}) } as never;
  run(w, 1, [{ type: 'dash', x: 8.5, z: 0.5 }]);
  run(w, 1, [{ type: 'shout', x: 8.5, z: 0.5 }]);
  expect(w.grapple).toBeNull();
  expect(hero(w).phase).toBe('none');
});
