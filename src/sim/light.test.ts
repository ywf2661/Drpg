import { expect, test } from 'vitest';
import { createWorld, DT, respec, step, type World } from './world';
import { learnLight, lightBlock, lightDue, LIGHT, potionMax } from './light';

const run = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) step(w, []);
};
// 빛 루트, 레벨 50, 칸 넷이 열려 있고 bits만큼 찍은 판. 적은 잠깐 서 있게(기절)
function lightWorld(map: string[], bits: number) {
  const w = createWorld(1, map);
  Object.assign(w, { route: 'light', light: bits, lightOpen: 4, level: 50 });
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e6, maxHp: 1e6, stunT: 30 });
  return w;
}
const lost = (w: World, i: number) => 1e6 - w.entities[i].hp;

test('빛 칸 찍기: 빛 루트, 기도하는 자가 연 칸, 포인트 1 — 단계 없이 한 번', () => {
  const w = createWorld(1, ['H']);
  Object.assign(w, { level: 25, points: 2 });
  expect(lightBlock(w, 0)).toBe('빛 루트에서만');
  w.route = 'light';
  expect(lightBlock(w, 0)).toContain('기도하는 자');
  w.lightOpen = lightDue(w.level);
  expect(w.lightOpen).toBe(1); // 레벨 25: Q 칸만
  learnLight(w, 0);
  expect([w.light, w.points]).toEqual([1, 1]);
  expect(lightBlock(w, 0)).toBe('배움');
  learnLight(w, 1); // 아직 안 열렸다
  expect([w.light, w.points]).toEqual([1, 1]);
  expect(lightDue(50)).toBe(4);
  Object.assign(w, { gold: 1000, ranks: { cleave: 1 } });
  respec(w); // 빛 칸도 되돌린다
  expect([w.light, w.points]).toEqual([0, 2]);
});

test('Q 빛의 사슬: Q 칸의 스킬을 쓰면 앞 일직선의 적에게 사슬, 3초 동안 피해. 사슬에 닿는 적도. 찍지 않았거나 다른 칸이면 없다', () => {
  // 주인공(동쪽을 본다) → 사슬 끝 적 둘, 그 사이 길목에 비켜선 적(사슬에 닿는다), 뒤쪽 적(안 닿는다)
  const map = ['......', 'm.....', 'H.m.wm', '...m..'];
  const w = lightWorld(map, 1);
  const hero = w.entities[0];
  hero.facing = Math.PI / 2;
  step(w, [{ type: 'skill', x: hero.x + 5, z: hero.z }]);
  expect(w.lit!.chains.length).toBe(1);
  const side = w.entities.find((e) => Math.floor(e.x) === 3 && Math.floor(e.z) === 3)!;
  expect(w.lit!.chains[0].ids).not.toContain(side.id); // 비켜선 적은 잇지 않는다
  side.z = 2.85; // 사슬 위로 들어선다
  run(w, LIGHT.chain.time + 0.2);
  expect(w.lit!.chains.length).toBe(0);
  const byPos = (x: number, z: number) => w.entities.findIndex((e) => Math.floor(e.x) === x && Math.floor(e.z) === z);
  expect(lost(w, byPos(4, 2))).toBeGreaterThan(0); // 이어진 적
  expect(lost(w, byPos(5, 2))).toBeGreaterThan(0);
  expect(lost(w, byPos(0, 1))).toBe(0); // 곁·등 뒤
  expect(lost(w, w.entities.indexOf(side))).toBeGreaterThan(0); // 사슬에 닿았다
  // 찍지 않으면 사슬이 없다
  const off = lightWorld(map, 0b1110);
  off.entities[0].facing = Math.PI / 2;
  step(off, [{ type: 'skill', x: 5, z: 2.5 }]);
  expect(off.lit?.chains.length ?? 0).toBe(0);
});

test('W 빛기둥: 선 자리에 1.5초 뒤 터진다 / E 후광: 공격 하나를 막아 되돌린다 / R 낙인: 다른 스킬에 맞으면 터진다', () => {
  const w = lightWorld(['Hm'], 0b1111);
  const hero = w.entities[0];
  Object.assign(w.keys, { dash: 'cleave' });
  Object.assign(w, { skillCd: 0 });
  w.lit = undefined;
  // W 칸에 가르기를 끼우고 쓴다(칸 기준: 무엇이 끼워져 있든)
  w.keys.cleave = null;
  step(w, [{ type: 'dash', x: 1.5, z: 0.5 }]);
  expect(w.lit!.pillars.length).toBe(1);
  const before = lost(w, 1);
  run(w, LIGHT.pillar.delay + 0.1);
  expect(w.lit!.pillars.length).toBe(0);
  expect(lost(w, 1)).toBeGreaterThan(before);
  expect(w.lit!.fx.some((f) => f.kind === 'burst')).toBe(true);
  // E 후광: 막고 되돌린다
  w.lit!.halo = 2;
  const foe = w.entities[1];
  const [hp0, foeLost] = [hero.hp, lost(w, 1)];
  foe.stunT = 0;
  for (let i = 0; i < 600 && w.lit!.halo > 0; i++) step(w, []);
  expect(w.lit!.halo).toBe(0);
  expect(hero.hp).toBe(hp0); // 첫 공격은 막았다
  expect(lost(w, 1)).toBeGreaterThan(foeLost);
});

test('R 빛의 낙인: 둘레 적에 낙인, 다른 스킬로 맞히면 터진다(한 번만)', () => {
  const w = lightWorld(['H.m', '...', '..m'], 0b1000);
  const hero = w.entities[0];
  w.keys.throw = w.keys.cleave;
  w.keys.cleave = null;
  step(w, [{ type: 'throw', x: 9, z: 9 }]);
  const branded = Object.keys(w.lit?.brands ?? {}).length;
  expect(branded).toBe(2);
  w.keys.cleave = w.keys.throw;
  w.keys.throw = null;
  hero.facing = Math.PI / 2;
  const foe = w.entities[1];
  Object.assign(foe, { x: hero.x + 1, z: hero.z });
  w.skillCd = 0;
  step(w, [{ type: 'skill', x: foe.x, z: foe.z }]);
  run(w, 0.6);
  expect(w.lit!.brands[foe.id]).toBeUndefined();
  expect(w.lit!.fx.some((f) => f.kind === 'pop')).toBe(true);
  expect(w.lit!.brands[w.entities[2].id]).toBeGreaterThan(0); // 안 맞은 적은 그대로
});

test('성수: 빛 루트는 최대 4개, 마시면 둘레 적을 밀어내고 피해', () => {
  expect(potionMax({ route: 'light' }, 8)).toBe(4);
  expect(potionMax({ route: 'plague' }, 8)).toBe(0); // 역병 루트: 물약 칸이 다섯째 스킬 칸
  expect(potionMax({}, 8)).toBe(8);
  const w = lightWorld(['Hm....'], 0);
  const [hero, foe] = w.entities;
  Object.assign(hero, { hp: 10 });
  w.potions = 2;
  const x0 = foe.x;
  step(w, [{ type: 'drink' }]);
  expect(w.potions).toBe(1);
  expect(lost(w, 1)).toBeGreaterThan(0);
  expect(foe.x).toBeGreaterThan(x0 + 1);
  expect(w.lit!.fx[0].kind).toBe('wave');
});
