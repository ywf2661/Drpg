// 궁수: 화살(원거리 평타), 명사수, 관통 사격·화살비·집중, 구르기
import { expect, test } from 'vitest';
import { gearName } from '../render/labels';
import { attackInterval, createWorld, DT, FOCUS, heroMax, RAIN, RANGER, setLevel, step, useClass, type Command, type World } from './world';
import { hurt, makeEntity } from './core';

function ranger(map: string[]): World {
  const w = createWorld(1, map);
  useClass(w, 'ranger');
  setLevel(w, 1, 0);
  return w;
}
const run = (w: World, ticks: number, first: Command[] = []) => {
  for (let i = 0; i < ticks; i++) step(w, i ? [] : first);
};

test('궁수는 체력 85, 장비 이름이 다르다', () => {
  const w = ranger(['H']);
  expect(heroMax(w)).toBe(85);
  expect(gearName('weapon', 1, [], 'ranger')).toBe('새총');
  expect(gearName('weapon', 4, [], 'ranger')).toBe('대궁');
});

test('화살: 사거리 안에서 서서 쏘고, 날아가 맞는다', () => {
  const w = ranger(['H......m']); // 7m
  const [hero, m] = w.entities;
  m.stunT = 10; // 다가오지 않게 세워 둔다
  run(w, 120, [{ type: 'attack', targetId: 1 }]);
  expect(m.x - hero.x).toBeGreaterThan(RANGER.range - 1); // 주인공도 다가가지 않았다
  expect(m.hp).toBeLessThan(m.maxHp);
});

test('명사수: 5m 넘게 떨어진 적에게는 1.25배', () => {
  const w = ranger(['H.......', '........']);
  const [hero] = w.entities;
  const near = makeEntity(1, 'minion', hero.x + 2, hero.z, 1);
  const far = makeEntity(2, 'minion', hero.x + 6, hero.z, 1);
  near.hp = far.hp = 1000;
  w.entities.push(near, far);
  hurt(w, near, 40, hero);
  hurt(w, far, 40, hero);
  expect(1000 - near.hp).toBe(40);
  expect(1000 - far.hp).toBe(50);
});

test('관통 사격: 일렬의 적 셋을 모두 맞히고 재사용 대기가 생긴다', () => {
  const w = ranger(['H..mmm..', '........']);
  const foes = w.entities.slice(1);
  for (const m of foes) m.stunT = 10;
  run(w, 50, [{ type: 'skill', x: 7.5, z: 0.5 }]);
  for (const m of foes) expect(m.hp).toBeLessThan(m.maxHp);
  expect(w.skillCd).toBeGreaterThan(0);
});

test('세 갈래', () => {
  const w = ranger(['H.......']);
  Object.assign(w, { ranks: { ...w.ranks, spread: 3 }, keys: { ...w.keys, cleave: 'spread' } });
  step(w, [{ type: 'skill', x: 7.5, z: 0.5 }]);
  expect(w.shots.filter((s) => s.kind === 'pierce').length).toBe(3);
});

test('관통 사격 5단계: 한 발이 더 뒤따른다', () => {
  const w = ranger(['H.......']);
  w.ranks.pierce = 5;
  step(w, [{ type: 'skill', x: 7.5, z: 0.5 }]);
  const shots = w.shots.filter((s) => s.kind === 'pierce');
  expect(shots.length).toBe(2);
  expect(shots.filter((s) => s.wait).length).toBe(1);
});

test('관통 사격이 사슬 문을 연다', () => {
  const w = ranger(['H..D..', '######']);
  run(w, 30, [{ type: 'skill', x: 5.5, z: 0.5 }]);
  expect(w.gates[0].open).toBe(true);
});

test('화살비: 조준한 원 안의 적만, delay 뒤에 맞는다', () => {
  const w = ranger(['H...m...m', '.........']);
  const [, a, b] = w.entities;
  a.stunT = b.stunT = 10;
  step(w, [{ type: 'shout', x: a.x, z: a.z }]);
  expect(w.shoutCd).toBeGreaterThan(0);
  run(w, Math.floor(RAIN.delay / DT) - 2);
  expect(a.hp).toBe(a.maxHp);
  run(w, 4);
  expect(a.hp).toBeLessThan(a.maxHp);
  expect(b.hp).toBe(b.maxHp);
});

test('폭우(패시브): 화살비가 여러 번 내린다', () => {
  const w = ranger(['H...m....', '.........']);
  const a = w.entities[1];
  a.stunT = 100;
  a.hp = a.maxHp = 10000;
  Object.assign(w, { ranks: { ...w.ranks, rain: 3, downpour: 5 } });
  step(w, [{ type: 'shout', x: a.x, z: a.z }]);
  let hits = 0;
  for (let i = 0, hp = a.hp; i < 5 / DT; i++, hp = a.hp) {
    step(w, []);
    if (a.hp < hp) hits++;
  }
  expect(hits).toBe(1 + 3); // 폭우 5단계: 세 번 더
});

test('불화살: 떨어진 자리에 불길이 남는다', () => {
  const w = ranger(['H...m....', '.........']);
  const a = w.entities[1];
  a.stunT = 10;
  Object.assign(w, { ranks: { ...w.ranks, fireRain: 3 }, keys: { ...w.keys, shout: 'fireRain' } });
  run(w, Math.ceil(RAIN.delay / DT) + 2, [{ type: 'shout', x: a.x, z: a.z }]);
  expect(w.fires.length).toBeGreaterThan(0);
});

test('화살비: 조준도 적도 없으면 쓰지 않는다', () => {
  const w = ranger(['H.......']);
  step(w, [{ type: 'shout' }]);
  expect(w.shoutCd).toBe(0);
  expect(w.volleys).toEqual([]);
});

test('집중: 공격 간격이 1.4배 빨라지고, 끝나면 돌아온다', () => {
  const w = ranger(['H.......']);
  const hero = w.entities[0];
  const base = attackInterval(w, hero);
  step(w, [{ type: 'throw' }]);
  expect(w.throwCd).toBeGreaterThan(0);
  expect(attackInterval(w, hero)).toBeCloseTo(base / (1 + FOCUS.speed));
  run(w, Math.ceil(FOCUS.time / DT) + 2);
  expect(attackInterval(w, hero)).toBeCloseTo(base);
});

test('집중: 집중 중 평타가 두 발', () => {
  const w = ranger(['H....m..', '........']);
  const m = w.entities[1];
  m.stunT = 100;
  step(w, [{ type: 'throw' }, { type: 'attack', targetId: 1 }]);
  for (let i = 0; i < 120 && !w.shots.length; i++) step(w, []);
  expect(w.shots.filter((s) => s.kind === 'shaft').length).toBe(2);
});

test('집중 5단계: 집중 중 처치하면 재사용 대기가 준다', () => {
  const w = ranger(['H....m..', '........']);
  const [hero, m] = w.entities;
  w.ranks.focus = 5;
  step(w, [{ type: 'throw' }]);
  const cd = w.throwCd;
  m.hp = 1;
  hurt(w, m, 5, hero);
  expect(w.throwCd).toBeCloseTo(cd - FOCUS.kill);
});

test('궁수의 스페이스는 구르기', () => {
  const w = ranger(['H.......']);
  step(w, [{ type: 'roll', x: 5, z: 0.5 }]);
  expect(w.entities[0].phase).toBe('roll');
  expect(w.rollCd).toBeGreaterThan(0);
});

