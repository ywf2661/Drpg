// 3막 왕도 퍼레이드(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 1·2절): 손잡기 → 금화, 잡은 순서대로 웨이브 1 첫 감염자
import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { generateCapital } from './capitalmap';
import { addCrowd, addHosts, board, CROWD, GATE, disperse, handsOf, INFECT, infectionEnd, inReach, PALANQUIN, startInfection, startRide } from './parade';
import { startWave } from './siege';
import { walkable } from './path';

const capital = (held: number[] = []) => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  w.entities[0].maxHp = w.entities[0].hp = 1e9;
  addCrowd(w, held, true);
  return w;
};
const hold = (w: ReturnType<typeof capital>, i: number) => {
  const ch = w.chests.find((c) => c.kind === 'citizen' && c.x === CROWD[i][0] && c.z === CROWD[i][1])!;
  for (let k = 0; k < 60 * 20 && w.opening !== null || k === 0; k++) step(w, k === 0 ? [{ type: 'open', chestId: ch.id }] : []);
  w.talk = null;
};

test('시민 자리는 모두 막히고 길(큰길·광장)은 그대로 이어진다', () => {
  const w = capital();
  for (const [x, z] of CROWD) expect(walkable(w.grid, x, z)).toBe(false);
  expect(w.chests.filter((c) => c.kind === 'citizen')).toHaveLength(CROWD.length);
  expect(w.chests.some((c) => c.kind === 'king') && w.chests.some((c) => c.kind === 'guard')).toBe(true);
  for (let x = 1; x < 42; x++) expect(walkable(w.grid, x, 21)).toBe(true); // 성문 → 광장
});

test('손을 잡으면 금화가 떨어지고 순서가 남는다. 두 번 잡아도 한 번', () => {
  const w = capital();
  hold(w, 3);
  hold(w, 0);
  hold(w, 3);
  expect(handsOf(w)).toEqual([3, 0]);
  expect(w.items.filter((it) => it.kind === 'gold')).toHaveLength(2);
  expect(handsOf(capital([5, 2]))).toEqual([5, 2]); // 저장에서 되살린 순서
});

test('웨이브 1: 시민은 흩어지고, 손잡은 시민 자리에서 잡은 순서대로 감염자가 먼저 일어난다', () => {
  const w = capital([32, 4]); // 광장 시민 하나, 큰길 시민 하나
  const spots = disperse(w);
  expect(spots).toEqual([CROWD[32], CROWD[4]]);
  expect(w.chests.filter((c) => c.kind === 'citizen' || c.kind === 'king').every((c) => c.open)).toBe(true);
  for (const [x, z] of CROWD) expect(walkable(w.grid, x, z)).toBe(true);
  const before = w.entities.length;
  startWave(w, 1, spots);
  w.siege!.flee = 0; // 피신 장면은 건너뛴다
  step(w, []);
  const first = w.entities[before];
  expect(Math.hypot(first.x - CROWD[32][0] - 0.5, first.z - CROWD[32][1] - 0.5)).toBeLessThan(1.5);
  for (let i = 0; i < 60; i++) step(w, []);
  const second = w.entities.slice(before).find((e) => Math.hypot(e.x - CROWD[4][0] - 0.5, e.z - CROWD[4][1] - 0.5) < 2);
  expect(second).toBeDefined();
});

test('가마: 성문에서 국왕 앞까지 저절로 가고, 손이 닿는 앞줄 시민만 잡힌다(지나친 사람은 못 잡는다)', () => {
  const w = capital();
  startRide(w);
  const hero = w.entities[0];
  expect(Math.hypot(hero.x - GATE[0], hero.z - GATE[1])).toBeLessThan(0.1); // 성문 밖에서 걸어 들어온다
  for (let i = 0; i < 120; i++) step(w, []);
  expect(w.palanquin!.d).toBe(0); // 오르기 전엔 기다린다
  const litter = w.chests.find((c) => c.kind === 'litter')!;
  let k = 0;
  step(w, [{ type: 'open', chestId: litter.id }]); // 걸어가서 누른다
  while (w.talk !== 'litter' && k++ < 60 * 10) step(w, []);
  expect(w.talk).toBe('litter');
  board(w);
  w.talk = null;
  const north = (x: number) => w.chests.find((c) => c.kind === 'citizen' && c.x === x && c.z === 19)!;
  step(w, [{ type: 'move', x: 2, z: 2 }]); // 가마 위에선 걷지 못한다
  expect(hero.z).toBeCloseTo(21.5);
  expect(inReach(w, north(20))).toBe(false); // 아직 멀다
  while (w.palanquin!.x < 15) step(w, []);
  step(w, [{ type: 'open', chestId: north(15).id }]); // 바로 곁
  step(w, [{ type: 'open', chestId: north(20).id }]); // 앞쪽이지만 손이 안 닿는다
  expect(handsOf(w)).toEqual([CROWD.findIndex(([x, z]) => x === 15 && z === 19)]);
  expect(inReach(w, north(12))).toBe(false); // 지나쳤다
  let t = 0;
  while (!w.palanquin!.done && t++ < 60 * 60) step(w, []);
  expect(w.palanquin!.done).toBe(true);
  expect(w.palanquin!.z).toBeCloseTo(21.5); // 꺾지 않고 곧장
  expect(Math.hypot(hero.x - PALANQUIN.alight[0], hero.z - PALANQUIN.alight[1])).toBeLessThan(0.1); // 국왕 쪽으로 내렸다
  step(w, [{ type: 'move', x: 30.5, z: 19.5 }]); // 내린 뒤엔 걷는다
  for (let i = 0; i < 30; i++) step(w, []);
  expect(hero.x).toBeLessThan(PALANQUIN.alight[0] - 0.3);
  expect(t / 60).toBeLessThan(30); // 30초 안에 닿는다
});

test('잔치 끝 감염: 사람들은 흩어지고, 손잡은 시민이 잡은 순서대로 그 자리에서 감염자로 일어난다', () => {
  const w = capital([20, 3]);
  addHosts(w);
  const before = w.entities.length;
  startInfection(w);
  const inf = w.infection!;
  expect(inf.spots).toEqual([CROWD[20], CROWD[3]]);
  for (let t = 0; t < 60 * (INFECT.flee + 0.1); t++) step(w, []);
  expect(w.chests.filter((c) => ['king', 'guard', 'blacksmith', 'herbalist', 'bellringer'].includes(c.kind!)).every((c) => c.open)).toBe(true); // 흩어졌다
  expect(w.chests.find((c) => c.x === CROWD[20][0] && c.z === CROWD[20][1])!.open).toBe(false); // 손잡은 사람은 아직 서 있다
  expect(w.entities.length).toBe(before);
  while (w.entities.length === before) step(w, []);
  expect(Math.hypot(w.entities[before].x - CROWD[20][0] - 0.5, w.entities[before].z - CROWD[20][1] - 0.5)).toBeLessThan(1); // 먼저 잡은 사람이 그 자리에서 먼저
  for (let t = 0; t < 60 * (infectionEnd(inf) + 0.2); t++) step(w, []);
  expect(w.entities.slice(before)).toHaveLength(2);
  expect(inf.risen).toBe(3); // 연출 끝
  const none = capital();
  startInfection(none);
  expect(none.infection!.spots).toHaveLength(INFECT.fallback); // 아무도 안 잡았으면 성당 문에 가까운 셋
});
