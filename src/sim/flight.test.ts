// 3막 도망(flight.ts): 성당에서 쏟아져 나와 큰길을 거꾸로 달린다 → 처지면 기다림 → 골목 습격 → 운하 다리 앞에서 웨이브 3
import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { BRIDGE_SQUARE, CANAL, CX, generateCapital, generateOutskirts, OUTSKIRTS } from './capitalmap';
import { bridgeCells, FLIGHT, flightCine, flightSpots, restoreChase, restoreFlight, startField, startFlight } from './flight';
import { makeUnique } from './core';
import { SIEGE } from './siege';
import { spawnNear } from './gimmicks';
import { findPath, walkable } from './path';

const capital = () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  const hero = w.entities[0];
  Object.assign(hero, { x: CX + 33.5, z: 19.5, maxHp: 1e9, hp: 1e9 });
  startFlight(w);
  return { w, hero, f: w.flight! };
};
const run = (w: ReturnType<typeof capital>['w'], sec: number, each = () => {}) => { for (let i = 0; i < sec * 60; i++) step(w, []), each(); };
const tail = (w: ReturnType<typeof capital>['w']) => flightSpots(w).filter((p) => p.shown).reduce((a, p) => (p.x > a.x ? p : a));

test('성당 문에서 쏟아져 나오는 연출(레터박스) 뒤 큰길을 거꾸로 달리고, 주인공이 처지면 멈춰 선다', () => {
  const { w, f } = capital();
  expect(flightCine(f)).toBe(true);
  expect(flightSpots(w).some((p) => p.shown)).toBe(false); // 아직 문 안
  run(w, FLIGHT.out + 0.1);
  expect(f.phase).toBe('run');
  expect(flightCine(f)).toBe(false);
  run(w, 8); // 주인공은 성당 앞에 그대로
  expect(f.wait).toBe(true);
  const d = f.d;
  run(w, 1);
  expect(f.d).toBe(d); // 기다린다
  expect(flightSpots(w).every((p) => !p.moving)).toBe(true);
});

test('따라가면 골목 습격 두 번(주인공을 노린다)을 지나 다리 머리에 닿고, 행렬은 건너가고 근위대장만 남아 웨이브 3', () => {
  const { w, hero, f } = capital();
  const before = w.entities.length;
  let t = 0;
  while (f.phase !== 'bridge' && t++ < 60 * 60) {
    step(w, []);
    const p = tail(w);
    if (f.phase === 'run') Object.assign(hero, { x: p.x + 2, z: 21.5 }); // 꼬리 바로 뒤를 따라간다
    for (const e of w.entities.slice(1)) if (e.state !== 'dead') Object.assign(e, { state: 'dead', hp: 0 }); // 습격은 바로 쓰러뜨린다
  }
  expect(f.phase).toBe('bridge');
  expect(f.ambushed).toBe(FLIGHT.ambush.length);
  expect(w.entities.length - before).toBe(FLIGHT.ambush.reduce((a, g) => a + g.n, 0));
  expect(flightCine(f)).toBe(true);
  run(w, FLIGHT.bridge + 0.1);
  expect(f.phase).toBe('hold');
  expect(w.siege!.on).toBe(3);
  run(w, 12);
  const spots = flightSpots(w);
  expect(Math.hypot(spots[1].x - FLIGHT.guard[0], spots[1].z - FLIGHT.guard[1])).toBeLessThan(0.01); // 근위대장은 다리 머리
  for (const p of spots.filter((_, i) => i !== 1)) expect(p.x).toBeLessThan(CANAL.x); // 나머지는 운하를 건넜다
});

test('웨이브 3: 무리가 모두 나오고(빈자리 없이), 다 쓰러뜨리면 막아 낸다', () => {
  const { w, f } = capital();
  Object.assign(f, { phase: 'bridge', t: FLIGHT.bridge, d: 1e3 });
  step(w, []);
  const before = w.entities.length;
  for (let i = 0; i < 60 * 60 && w.siege!.on; i++) {
    step(w, []);
    for (const e of w.entities.slice(1)) if (e.state !== 'dead') Object.assign(e, { state: 'dead', hp: 0 });
  }
  expect(w.entities.length - before).toBe(SIEGE.waves[2].reduce((a, g) => a + g.n, 0));
  expect(w.siege!.cleared).toBe(3);
});

test('다시 온 판: 행렬은 이미 건넜고, 주인공이 다리 앞 광장에 들어서면 웨이브 3', () => {
  const w = createWorld(7, generateCapital());
  w.land = 'capital';
  restoreFlight(w);
  const hero = w.entities[0];
  Object.assign(hero, { x: 9.5, z: 21.5 });
  run(w, 1);
  expect(w.siege!.on).toBe(0);
  Object.assign(hero, { x: BRIDGE_SQUARE.x + 2.5, z: 21.5 });
  step(w, []);
  expect(w.flight!.phase).toBe('hold');
  expect(w.siege!.on).toBe(3);
});

test('웨이브 3 동안 다리 머리의 근위대장도 둘레의 감염자를 베어 쓰러뜨리고(졸개는 세 번), 끝나면 자리로 돌아간다', () => {
  const { w, f } = capital();
  Object.assign(f, { phase: 'hold', t: 0 });
  Object.assign(w.entities[0], { x: FLIGHT.guard[0] - 1.5, z: FLIGHT.guard[1] + 2 }); // 주인공은 다리 머리(맞지 않게 체력은 넉넉히)
  const foe = spawnNear(w, 'minion', FLIGHT.guard[0] + 3, FLIGHT.guard[1], 0.01)!;
  const far = spawnNear(w, 'minion', FLIGHT.guard[0] + FLIGHT.ally.leash + 4, FLIGHT.guard[1], 0.01)!;
  Object.assign(far, { target: null, path: [] });
  Object.assign(w.siege!, { on: 3, ids: [foe.id, far.id], queue: [] }); // 웨이브 중
  let t = 0;
  while (foe.state !== 'dead' && t++ < 60 * 6) step(w, []), Object.assign(far, { x: FLIGHT.guard[0] + FLIGHT.ally.leash + 4, z: FLIGHT.guard[1], path: [] });
  expect(foe.state).toBe('dead');
  expect(f.ally!.swings).toBe(3);
  expect(far.hp).toBe(far.maxHp); // 자리에서 멀리 있는 적은 쫓지 않는다
  far.state = 'dead';
  run(w, 3);
  expect(Math.hypot(f.ally!.x - FLIGHT.guard[0], f.ally!.z - FLIGHT.guard[1])).toBeLessThan(0.1);
  expect(flightSpots(w)[1].swings).toBe(3);
});

test('변한 근위대장이 다리를 넘어 행렬 쪽 땅에 닿으면 실패: 행렬로 뛰어드는 연출 뒤 다리 앞에서 처음부터(체력 가득)', () => {
  const { w, hero, f } = capital();
  Object.assign(f, { phase: 'turn', t: FLIGHT.turn });
  step(w, []);
  expect(f.phase).toBe('duel');
  const boss = w.entities.find((e) => e.skin === 'raid_guard')!;
  Object.assign(boss, { hp: Math.round(boss.maxHp / 3) });
  Object.assign(hero, { hp: 5, maxHp: 100 });
  Object.assign(boss, { x: CANAL.x - 0.5, z: 21.5 }); // 다리를 건넜다
  step(w, []);
  expect(f.phase).toBe('breach');
  expect(flightCine(f)).toBe(true);
  const x0 = boss.x;
  run(w, 1);
  expect(boss.x).toBeLessThan(x0 - 3); // 행렬 쪽으로 달려든다
  for (let i = 0; i < 60 * FLIGHT.breach && f.phase === 'breach'; i++) step(w, []);
  expect(f.phase).toBe('duel');
  expect(boss.hp).toBe(boss.maxHp);
  expect(Math.hypot(boss.x - FLIGHT.guard[0], boss.z - FLIGHT.guard[1])).toBeLessThan(0.5);
  expect(hero.hp).toBe(hero.maxHp);
  expect(hero.x).toBeGreaterThan(CANAL.x + CANAL.w);
});

// 근위대장을 쓰러뜨린 뒤(fallen): 주인공이 다리 머리에서 다리에 오른다
const fallen = (wings: boolean) => {
  const c = capital();
  if (wings) c.w.mods.armor = makeUnique(c.w, 'flowWings', 0, 0, 4).affixes!;
  Object.assign(c.f, { phase: 'fallen', t: 5, d: 1e3 });
  Object.assign(c.hero, { x: CANAL.x + CANAL.w + 0.6, z: 21.5 });
  c.w.items.push({ id: 999, x: CANAL.x + CANAL.w + 3, z: 19, kind: 'weapon', tier: 4 }); // 근위대장이 떨군 전리품
  step(c.w, []);
  expect(c.f.phase).toBe('fallen');
  Object.assign(c.hero, { x: CANAL.x + CANAL.w - 0.3 }); // 다리에 오른다
  step(c.w, []);
  expect(c.f.phase).toBe('cut');
  expect(flightCine(c.f)).toBe(true);
  for (let i = 0; i < 60 * 10 && c.f.phase === 'cut'; i++) step(c.w, []);
  return c;
};
for (const wings of [false, true])
  test(`다리 끊기(${wings ? '날개: 한가운데서 끊고 활강' : '날개 없음: 건너편 끝에서 끊는다'}): 다리는 물이 되고, 주인공은 건너편, 전리품도 건너편, 뒤따라온 떼는 끊긴 다리 앞에서 멈춘다`, () => {
    const { w, hero, f } = fallen(wings);
    expect(f.phase).toBe('chase');
    expect(bridgeCells(w).every((i) => w.grid.blocked[i] === 2)).toBe(true);
    expect(hero.x).toBeLessThan(CANAL.x);
    expect(w.items.find((it) => it.id === 999)!.x).toBeLessThan(CANAL.x);
    const pack = w.entities.filter((e) => e.kind !== 'hero' && e.state !== 'dead');
    expect(pack.length).toBe(FLIGHT.pack);
    run(w, 15);
    for (const e of pack) expect(e.x).toBeGreaterThan(CANAL.x + CANAL.w - 0.5); // 건너오지 못한다
  });

test('근위대장과 싸울 때까진 열 명 넘게 성문 앞 광장에 있고, 쓰러지면 성문 밖으로 떠나 다리를 끊을 땐 아무도 없다. 성문 끝 출구는 들판으로, 다시 온 판은 다리가 끊긴 채', () => {
  const c = capital();
  Object.assign(c.f, { phase: 'duel', t: 0, d: 1e3 });
  expect(flightSpots(c.w).filter((p, i) => p.shown && i !== 1).length).toBeGreaterThanOrEqual(10);
  Object.assign(c.f, { phase: 'fallen', t: 0 });
  run(c.w, 6);
  expect(flightSpots(c.w).some((p) => p.shown)).toBe(false); // 성문을 다 빠져나갔다
  const { w } = fallen(false);
  expect(w.flight!.phase).toBe('chase'); // 왕도에선 따라잡지 못한다
  expect(flightSpots(w).some((p) => p.shown)).toBe(false);
  expect(w.exits.filter((e) => e.x === 0).every((e) => e.to === 'outskirts')).toBe(true); // 성문 끝 출구는 들판으로
  const again = createWorld(7, generateCapital());
  restoreChase(again, false);
  expect(again.flight!.phase).toBe('chase');
  expect(flightSpots(again).some((p) => p.shown)).toBe(false);
  expect(bridgeCells(again).every((i) => again.grid.blocked[i] === 2)).toBe(true);
  expect(again.exits.filter((e) => e.x === 0).every((e) => e.to === 'outskirts')).toBe(true);
  expect(createWorld(7, generateCapital()).exits.filter((e) => e.x === 0).every((e) => e.to === 'tent')).toBe(true);
});

test('성문 밖 들판: 남은 넷이 길을 따라 서쪽으로 걷다 멈춰 서고, 국왕에게 다가가면 따라잡았다. 동쪽 끝은 왕도, 서쪽 끝은 천막', () => {
  const w = createWorld(7, generateOutskirts());
  w.land = 'outskirts';
  const hero = w.entities[0];
  expect(hero.x).toBeGreaterThan(OUTSKIRTS.w - 8);
  expect(new Set(w.exits.filter((e) => e.x === OUTSKIRTS.w - 1).map((e) => e.to))).toEqual(new Set(['capital']));
  expect(new Set(w.exits.filter((e) => e.x === 0).map((e) => e.to))).toEqual(new Set(['tent']));
  expect(w.entities.length).toBe(1); // 몬스터 없음
  startField(w, false);
  const f = w.flight!;
  const at0 = flightSpots(w)[0].x;
  expect(flightSpots(w).filter((p) => p.shown).length).toBe(FLIGHT.survivors.length);
  run(w, 2);
  expect(f.phase).toBe('chase');
  expect(flightSpots(w)[0].x).toBeLessThan(at0); // 서쪽으로 걷는다
  for (const p of flightSpots(w).filter((p) => p.shown)) expect(w.grid.blocked[Math.floor(p.z) * w.grid.w + Math.floor(p.x)]).toBe(0); // 길 위
  const king = flightSpots(w)[0];
  Object.assign(hero, { x: king.x + FLIGHT.meet - 0.5, z: king.z });
  step(w, []);
  expect(f.phase).toBe('rejoin');
  const met = createWorld(7, generateOutskirts());
  startField(met, true);
  expect(met.flight!.phase).toBe('rejoin');
  expect(flightSpots(met)[0].moving).toBe(false); // 멈춰 선 자리에서
  const talk = met.chests.find((c) => c.kind === 'king')!;
  expect(talk).toBeTruthy();
  expect([talk.x, talk.z]).toEqual([Math.floor(flightSpots(met)[0].x), Math.floor(flightSpots(met)[0].z)]); // 멈춘 국왕 자리
  expect(w.chests.find((c) => c.kind === 'king')!.open).toBe(true); // 걸어가는 동안은 말을 걸 수 없다
});

test('성문 앞 광장 남쪽의 부서진 대장간(모루)과 창고는 다리를 끊은 뒤에도 성문에서 걸어서 닿는다(국왕전 채비)', () => {
  const w = createWorld(7, generateCapital());
  restoreChase(w, true);
  const hero = w.entities[0];
  for (const kind of ['smith', 'stash'] as const) {
    const c = w.chests.find((ch) => ch.kind === kind)!;
    expect(c.x).toBeLessThan(CANAL.x); // 운하 서쪽
    const next = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dz]) => [c.x + dx, c.z + dz] as [number, number]).find(([x, z]) => walkable(w.grid, x, z))!;
    expect(findPath(w.grid, [Math.floor(hero.x), Math.floor(hero.z)], next)).not.toBeNull();
  }
});

test('다리 머리의 근위대장은 자리에서 7.5m 떨어진 감염자에게도 달려가 벤다(사용자 2026-12-12: 감지 범위가 좁다)', () => {
  const { w, f } = capital();
  Object.assign(f, { phase: 'hold', t: 0 });
  Object.assign(w.entities[0], { x: FLIGHT.guard[0] - 1.5, z: FLIGHT.guard[1] + 2 });
  const [fx, fz] = [FLIGHT.guard[0] + 7.5, FLIGHT.guard[1]];
  const foe = spawnNear(w, 'minion', fx, fz, 0.01)!;
  Object.assign(w.siege!, { on: 3, ids: [foe.id], queue: [] });
  for (let t = 0; t < 60 * 4 && foe.state !== 'dead'; t++) step(w, []), Object.assign(foe, { x: fx, z: fz, path: [], target: null });
  expect(f.ally!.swings).toBeGreaterThan(0);
  expect(FLIGHT.ally.leash).toBe(8);
});
