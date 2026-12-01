// 3막 왕도 웨이브 디펜스(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 4절): 맵, 봉화, 문 갉기, 이기고 지기
import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { generateCapital } from './capitalmap';
import { generateTent } from './wilds';
import { siegeLeft, startWave, SIEGE } from './siege';
import { walkDistances } from './dungeon';

const capital = () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  w.entities[0].maxHp = w.entities[0].hp = 1e9;
  return w;
};

test('왕도: 성문 앞에서 성당 문 앞·골목 셋·봉화·천막 출구에 다 걸어서 닿는다', () => {
  const map = generateCapital();
  const cells = map.map((r) => r.split(''));
  const hz = map.findIndex((r) => r.includes('H'));
  const d = walkDistances(cells, map[hz].indexOf('H'), hz);
  const w = capital();
  const s = w.siege!;
  expect(s.mouths).toHaveLength(3);
  for (const [x, z] of [s.door.front, ...s.mouths]) expect(d[z * map[0].length + x]).toBeGreaterThan(0);
  expect(w.exits.some((e) => e.to === 'tent')).toBe(true);
  expect(w.chests.some((c) => c.kind === 'pyre')).toBe(true);
  expect(generateTent(false, false, false, false, true).some((r) => r.includes('Ψ'))).toBe(true);
  expect(generateTent().some((r) => r.includes('Ψ'))).toBe(false);
});

test('웨이브 1: 아무도 막지 않으면 감염자가 성당 문을 갉아 무너뜨리고, 판을 거둔다', () => {
  const w = capital();
  expect(startWave(w, 1)).toBe(true);
  expect(startWave(w, 1)).toBe(false); // 이미 진행 중
  expect(w.chests.find((c) => c.kind === 'pyre')!.open).toBe(true);
  const total = SIEGE.waves[0].reduce((a, g) => a + g.n, 0);
  expect(siegeLeft(w)).toBe(total);
  for (let i = 0; i < 60 * 400 && w.siege!.on; i++) step(w, []);
  expect(w.siege!.result).toBe('lost');
  expect(w.siege!.door.hp).toBe(0);
  expect(w.entities.slice(1).every((e) => e.state === 'dead')).toBe(true);
  expect(w.chests.find((c) => c.kind === 'pyre')!.open).toBe(false);
  expect(startWave(w, 1)).toBe(true); // 봉화로 처음부터
  expect(w.siege!.door.hp).toBe(SIEGE.door);
});

test('웨이브 1: 나오는 대로 다 쓰러뜨리면 막아 낸다. 웨이브 3은 아직 없다', () => {
  const w = capital();
  startWave(w, 1);
  for (let i = 0; i < 60 * 120 && w.siege!.on; i++) {
    step(w, []);
    for (const e of w.entities.slice(1)) if (e.state !== 'dead') Object.assign(e, { state: 'dead', hp: 0 });
  }
  expect(w.siege!.result).toBe('won');
  expect(w.siege!.cleared).toBe(1);
  expect(w.siege!.door.hp).toBe(SIEGE.door);
  expect(startWave(w, 3)).toBe(false); // 웨이브 2(대장장이)까지 있다
});

test('골목 입구에서 서로 밀어내며 버티지 않는다: 웨이브 1의 앞 무리는 다음 무리가 나오기 전에 모두 입구를 떠난다', () => {
  const w = capital();
  Object.assign(w.entities[0], { x: 3, z: 21.5 }); // 멀리(아무도 주인공을 노리지 않는다)
  startWave(w, 1);
  const s = w.siege!;
  while (s.t < 29.5) step(w, []); // 18초 무리까지 나왔고, 30초 무리는 아직
  const nearMouth = s.ids.map((id) => w.entities[id]).filter((e) => e.state !== 'dead' && s.mouths.some(([x, z]) => Math.hypot(e.x - x - 0.5, e.z - z - 0.5) < 3));
  expect(nearMouth).toHaveLength(0);
});

test('봉화를 올리면 먼저 주민들이 성당으로 피신하고(그동안 아무도 나오지 않는다), 그다음 습격이 시작된다', () => {
  const w = capital();
  const before = w.entities.length;
  startWave(w, 1);
  for (let i = 0; i < 60 * (SIEGE.flee - 0.1); i++) step(w, []);
  expect(w.siege!.flee).toBeGreaterThan(0);
  expect(w.entities.length).toBe(before);
  for (let i = 0; i < 60 * 0.3; i++) step(w, []);
  expect(w.siege!.flee).toBe(0);
  expect(w.entities.length).toBeGreaterThan(before); // 첫 무리(t = 0)
});
