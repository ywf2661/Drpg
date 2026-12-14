// 대지 탭: 바위 가시·가시 길·무른 땅·땅굴벌레, 그리고 번개·불·냉기와 만나는 가시
import { expect, test } from 'vitest';
import { createWorld, DT, EARTH, step, useClass, type Command, type SkillId, type World } from './world';

const make = (map: string[], ranks: Partial<Record<SkillId, number>> = {}, q?: SkillId) => {
  const w = createWorld(1, map);
  useClass(w, 'wizard');
  Object.assign(w.ranks, ranks);
  if (q) w.keys.cleave = q;
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e5, maxHp: 1e5 });
  return w;
};
const run = (w: World, sec: number, first: Command[] = []) => {
  for (let i = 0; i < Math.round(sec / DT); i++) step(w, i ? [] : first);
};
const lost = (w: World, i = 1) => 1e5 - w.entities[i].hp;

test('바위 가시: 적 발밑에서 솟아 피해를 주고 넘어뜨린다. 가시는 남아 있다가 사라진다', () => {
  const w = make(['H....m...'], { rockSpike: 1 }, 'rockSpike');
  const m = w.entities[1];
  step(w, [{ type: 'skill', x: m.x, z: m.z }]);
  expect(lost(w)).toBeGreaterThan(0);
  expect(m.stunT).toBeGreaterThan(1);
  expect(m.fallT).toBeGreaterThan(1);
  expect(w.rocks.length).toBe(1);
  expect(w.trails.length, '벌레가 지나간 자국').toBe(1);
  run(w, EARTH.spike.down + 0.1);
  expect(m.fallT, '일어나면 넘어짐 표시를 지운다').toBeUndefined();
  run(w, EARTH.spike.life);
  expect(w.rocks.length).toBe(0);
});

test('가시는 적을 막는다: 가시 너머의 적은 가시를 지나오지 못한다', () => {
  const w = make(['H.....', '......', '......'], {});
  const hero = w.entities[0];
  w.rocks.push({ id: 99, x: 2.5, z: 0.5, t: 99, full: 99 });
  w.entities.push({ ...hero, id: 1, kind: 'minion', x: 2.5, z: 0.6, hp: 50, maxHp: 50, target: -1 } as never);
  run(w, 0.1);
  expect(Math.hypot(w.entities[1].x - 2.5, w.entities[1].z - 0.5)).toBeGreaterThanOrEqual(EARTH.rockR);
});

test('가시 길: 앞으로 가시가 차례로 솟아 줄 위의 적을 모두 넘어뜨린다', () => {
  const w = make(['H..m..m..'], { spikeLine: 1 }, 'spikeLine');
  step(w, [{ type: 'skill', x: 8.5, z: 0.5 }]);
  expect(w.rocks.length, '한꺼번에가 아니라 차례로').toBeLessThan(2);
  run(w, 1);
  expect(w.rocks.length).toBeGreaterThanOrEqual(7);
  expect([w.entities[1].fallT! > 0 || lost(w, 1) > 0, lost(w, 2) > 0]).toEqual([true, true]);
});

test('무른 땅: 배웠으면 벌레 자국이 남아 그 위를 걷는 적이 느려진다', () => {
  const walkOn = (soft: boolean) => {
    const w = make(['H.....m'], soft ? { softGround: 1 } : {});
    w.trails.push({ id: 0, x0: 0, z0: 0.5, x1: 11, z1: 0.5, t: 99, full: 99, soft });
    const m = w.entities[1];
    const x0 = m.x;
    run(w, 1);
    return x0 - m.x;
  };
  const [fast, slow] = [walkOn(false), walkOn(true)];
  expect(fast).toBeGreaterThan(0.5);
  expect(slow / fast).toBeCloseTo(EARTH.soft.slow, 1);
});

test('땅굴벌레: 적을 쫓아가 물어 넘어뜨리고, 끝에 크게 솟구친다', () => {
  const w = make(['H.......m'], { worm: 1 }, 'worm');
  const m = w.entities[1];
  step(w, [{ type: 'skill', x: m.x, z: m.z }]);
  expect(w.worm?.target).toBe(1);
  run(w, 0.4);
  expect(w.trails.length, '땅속을 기어가는 자국').toBeGreaterThan(0);
  run(w, 1.6);
  expect(lost(w)).toBeGreaterThan(0);
  run(w, EARTH.worm.time);
  expect(w.worm).toBeNull();
  expect(w.rocks.length).toBeGreaterThan(1);
});

test('피뢰침: 가시 곁에 떨어진 번개는 가시로 끌려가 둘레에 넓게 퍼진다', () => {
  const w = make(['H.........', '..........', '.....m....'], { lightning: 1 }, 'lightning');
  w.rocks.push({ id: 99, x: 5.5, z: 1.5, t: 99, full: 99 });
  step(w, [{ type: 'skill', x: 7.5, z: 0.5 }]); // 조준점에서는 적이 2m 넘게 떨어져 있다
  const bolt = w.blasts.find((b) => b.kind === 'thunder')!;
  expect([bolt.x, bolt.z]).toEqual([5.5, 1.5]);
  expect(lost(w)).toBeGreaterThan(0);
});

test('달군 가시: 화염구가 터진 곁의 가시는 달아올라 둘레를 태운다', () => {
  const w = make(['H....m....'], {});
  w.rocks.push({ id: 99, x: 5.5, z: 0.5, t: 5, full: 5 });
  w.shots.push({ id: 98, x: 4.4, z: 0.5, dx: 1, dz: 0, dmg: 10, left: 3, kind: 'fireball' });
  run(w, 0.3);
  expect(w.rocks[0].hot).toBe(true);
  expect(w.fires.some((f) => f.x0 === 5.5 && f.z0 === 0.5)).toBe(true);
});

test('얼어 터짐: 서리 고리에 닿은 가시는 부서지며 둘레 적에게 큰 피해', () => {
  const w = make(['H.m.......'], { frost: 1 }, 'frost');
  w.keys.dash = 'frost';
  w.rocks.push({ id: 99, x: 3.5, z: 0.5, t: 5, full: 5 });
  const before = lost(w);
  step(w, [{ type: 'dash' }]);
  expect(w.rocks.length).toBe(0);
  expect(w.blasts.some((b) => b.kind === 'shard')).toBe(true);
  expect(lost(w)).toBeGreaterThan(before);
});

test('뽑혀 나는 가시(전설): 솟은 가시 1.5초 뒤 가시 끝이 날아가며 지나는 적을 모두 꿰뚫고, 뽑힌 자리는 무너진다. 전설 없이 솟은 가시는 남는다', () => {
  const w = make(['H........', '.........', '.....m...', '.........', '.m..m....'], { rockSpike: 1 }, 'rockSpike'); // 가운데 적: 어느 쪽으로 날아도 벽까지 2m 넘게
  w.mods.weapon = [{ kind: 'unique', value: 0, u: 'thornStaff' }];
  step(w, [{ type: 'skill', x: w.entities[1].x, z: w.entities[1].z }]);
  w.rocks.push({ id: 98, x: 8.5, z: 0.5, t: 99, full: 99 }); // 전설 없이 놓인 가시
  run(w, EARTH.dart.at - 0.1);
  expect(w.darts.length).toBe(0);
  run(w, 0.11);
  expect(w.darts.length).toBe(1);
  // 아래 줄의 두 적을 지나가게 쏜다
  const [a, b] = [w.entities[2], w.entities[3]];
  Object.assign(a, { x: 1.5, z: 4.5, stunT: 9 });
  Object.assign(b, { x: 4.5, z: 4.5, stunT: 9 });
  Object.assign(w.darts[0], { x: 0.5, z: 4.5, dx: 1, dz: 0, left: EARTH.dart.len });
  const hp = [a.hp, b.hp];
  run(w, EARTH.dart.len / EARTH.dart.speed + 0.05);
  expect(a.hp).toBeLessThan(hp[0]);
  expect(b.hp, '꿰뚫고 다음 적도').toBeLessThan(hp[1]);
  expect(w.darts.length, '끝까지 날면 사라진다').toBe(0);
  run(w, EARTH.dart.sink);
  expect(w.rocks.map((r) => r.id), '뽑힌 자리는 무너져 사라진다').toEqual([98]);
});
