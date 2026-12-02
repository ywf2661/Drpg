// 3막 왕도 웨이브(설계: docs/superpowers/specs/2026-12-01-act3-flight-design.md): 맵, 웨이브 1(감염자)·2(대장장이), 이기기
import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { BRIDGE_SQUARE, CANAL, CX, GATE_SQUARE, generateCapital } from './capitalmap';
import { walkable } from './path';
import { generateTent } from './wilds';
import { siegeLeft, startWave, SIEGE } from './siege';
import { spawnNear } from './gimmicks';
import { walkDistances } from './dungeon';

const capital = () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  w.entities[0].maxHp = w.entities[0].hp = 1e9;
  return w;
};

test('왕도: 성문 앞에서 골목 셋·물통 곁·천막 출구에 다 걸어서 닿는다', () => {
  const map = generateCapital();
  const cells = map.map((r) => r.split(''));
  const hz = map.findIndex((r) => r.includes('H'));
  const d = walkDistances(cells, map[hz].indexOf('H'), hz);
  const w = capital();
  const s = w.siege!;
  expect(s.mouths).toHaveLength(3);
  for (const [x, z] of s.mouths) expect(d[z * map[0].length + x]).toBeGreaterThan(0);
  const tubs = w.chests.filter((c) => c.kind === 'tub');
  expect(tubs.length).toBeGreaterThanOrEqual(4);
  for (const c of tubs) expect(d[(c.z + 1) * map[0].length + c.x]).toBeGreaterThan(0); // 물통 남쪽 칸
  expect(w.exits.some((e) => e.to === 'tent')).toBe(true);
  expect(w.chests.some((c) => c.kind === 'pyre')).toBe(true);
  expect(generateTent(false, false, false, false, true).some((r) => r.includes('Ψ'))).toBe(true);
  expect(generateTent().some((r) => r.includes('Ψ'))).toBe(false);
});

test('웨이브 1: 자정에 일어선 감염자도 이 웨이브 몫이고, 골목에서 나온 무리는 문이 아니라 주인공을 노린다', () => {
  const w = capital();
  const risen = spawnNear(w, 'minion', CX + 30.5, 23.5, 0.3)!; // 자정에 일어선 감염자
  expect(startWave(w, 1)).toBe(true);
  expect(startWave(w, 1)).toBe(false); // 이미 진행 중
  expect(w.siege!.ids).toContain(risen.id);
  expect(w.chests.find((c) => c.kind === 'pyre')!.open).toBe(true);
  expect(siegeLeft(w)).toBe(SIEGE.waves[0].reduce((a, g) => a + g.n, 0) + 1);
  step(w, []);
  const first = w.entities.filter((e) => e.id !== risen.id && e.kind !== 'hero');
  expect(first.length).toBeGreaterThan(0);
  expect(first.every((e) => e.target === 0)).toBe(true);
});

test('웨이브 2: 대장장이가 남쪽 골목에서 나와 주인공을 노린다', () => {
  const w = capital();
  expect(startWave(w, 2)).toBe(true);
  step(w, []);
  const boss = w.entities.find((e) => e.skin === 'raid_smith')!;
  const [mx, mz] = w.siege!.mouths[2];
  expect(Math.hypot(boss.x - mx - 0.5, boss.z - mz - 0.5)).toBeLessThan(SIEGE.spread + 0.1);
  expect(boss.target).toBe(0);
  expect(boss.maxHp).toBeGreaterThan(spawnNear(w, 'minion', CX + 30.5, 23.5, 0.3)!.maxHp * 20);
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
  expect(startWave(w, 3)).toBe(false);
});

test('피신 장면 동안은 아무도 나오지 않는다', () => {
  const w = capital();
  const before = w.entities.length;
  startWave(w, 1, 1);
  for (let i = 0; i < 50; i++) step(w, []);
  expect(w.entities.length).toBe(before);
  for (let i = 0; i < 20; i++) step(w, []);
  expect(w.entities.length).toBeGreaterThan(before);
});

test('도망 길: 성당 광장에서 큰길을 거꾸로 가면 다리 앞 광장 → 운하 다리(운하를 건너는 유일한 곳) → 성문 앞 광장 → 성문 다리', () => {
  const w = capital();
  const map = generateCapital();
  const { x: cx, w: cw, bridge } = CANAL;
  for (let z = 2; z < map.length - 2; z++) for (let x = cx; x < cx + cw; x++) expect(walkable(w.grid, x, z)).toBe(z >= bridge[0] && z < bridge[1]);
  const open = (sq: { x: number; z: number; w: number; h: number }) => {
    for (let z = sq.z; z < sq.z + sq.h; z++) for (let x = sq.x; x < sq.x + sq.w; x++) if (map[z][x] !== 'B') expect(walkable(w.grid, x, z)).toBe(true);
  };
  open(GATE_SQUARE); // 국왕(거인)이 설 넓이
  open(BRIDGE_SQUARE);
  expect(GATE_SQUARE.w * GATE_SQUARE.h).toBeGreaterThanOrEqual(15 * 15);
  expect(BRIDGE_SQUARE.w * BRIDGE_SQUARE.h).toBeGreaterThanOrEqual(12 * 12);
});
