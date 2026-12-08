import { expect, test } from 'vitest';
import { createWorld, DT, hurt, step, type World } from './world';
import { GIFT, GIFT_END } from './loop2';
import { answerReady, cdRate, inSanctum, LIGHT, lightSlow, potionMax } from './light';

test('성수: 빛 루트는 물약이 성수(최대 여덟), 역병 루트는 0, 루트 없으면 그대로', () => {
  const w = createWorld(1, ['H']);
  expect(potionMax(w, 8)).toBe(8);
  w.route = 'light';
  expect(potionMax(w, 8)).toBe(LIGHT.water.max);
  w.route = 'plague';
  expect(potionMax(w, 8)).toBe(0);
});

test('성수를 마시면 그림 한 번(금빛 파동)', () => {
  const w = createWorld(1, ['H']);
  Object.assign(w, { route: 'light', potions: 2 });
  w.entities[0].hp = 10;
  step(w, [{ type: 'drink' }]);
  expect(w.potions).toBe(1);
  expect(w.lit!.fx.some((f) => f.kind === 'wave')).toBe(true);
});


const run = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) step(w, []);
};
// 빛 루트, gifts 비트만 열린 판. 적은 단단하고 기절(제자리)
function lightWorld(map: string[], ...bits: number[]) {
  const w = createWorld(1, map);
  Object.assign(w, { route: 'light', level: 50, gifts: bits.reduce((a, b) => a | (1 << b), 0), potions: 3 });
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e6, maxHp: 1e6, stunT: 60 });
  return w;
}
const lost = (w: World, i: number) => 1e6 - w.entities[i].hp;
const skillHit = (w: World, e: World['entities'][number], n: number) => hurt(w, e, n, w.entities[0]); // 평타가 아닌 주인공 피해 = 스킬

test('성역(뱃사공): 성수를 마시면 나를 따라다니는 빛의 원 — 재사용 대기 두 배, 원에 든 적은 타고 느려진다. 강화(사제)는 넓고 오래', () => {
  const w = lightWorld(['H.m......m'], GIFT.ferryman);
  w.entities[0].hp = 10;
  step(w, [{ type: 'drink' }]);
  const s = w.lit!.sanctum!;
  expect([s.r, Math.round(s.t)]).toEqual([LIGHT.sanctum.r, LIGHT.sanctum.t]);
  expect(cdRate(w)).toBe(2);
  w.skillCd = 1;
  run(w, 0.25);
  expect(w.skillCd).toBeCloseTo(0.5, 1);
  const [near, far] = [w.entities[1], w.entities[2]];
  expect(inSanctum(w, near) && !inSanctum(w, far)).toBe(true);
  expect(lightSlow(w, near)).toBe(LIGHT.sanctum.slow);
  run(w, 2);
  expect(lost(w, 1)).toBeGreaterThan(0);
  expect(lost(w, 2)).toBe(0);
  run(w, LIGHT.sanctum.t);
  expect(w.lit!.sanctum).toBeUndefined();
  expect(cdRate(w)).toBe(1);
  const up = lightWorld(['H'], GIFT.ferryman, GIFT.priest);
  up.entities[0].hp = 10;
  step(up, [{ type: 'drink' }]);
  expect(up.lit!.sanctum!.r).toBe(LIGHT.sanctum.rUp);
  const none = lightWorld(['H']); // 뱃사공 전: 성수만
  none.entities[0].hp = 10;
  step(none, [{ type: 'drink' }]);
  expect(none.lit!.sanctum).toBeUndefined();
});

test('빛의 사슬(약탈자 우두머리): 스킬에 맞은 적 셋이 이어지고, 하나가 맞으면 나머지가 40%를 나눠 받는다. 평타는 잇지도 나누지도 않는다', () => {
  const w = lightWorld(['H.mmmm'], GIFT.chief);
  for (const i of [1, 2, 3]) skillHit(w, w.entities[i], 10);
  expect(w.lit!.links.map((l) => l.id)).toEqual([1, 2, 3]);
  const before = [2, 3].map((i) => lost(w, i));
  skillHit(w, w.entities[1], 100);
  expect([2, 3].map((i, k) => lost(w, i) - before[k])).toEqual([40, 40]);
  skillHit(w, w.entities[4], 10); // 넷째: 가장 오래된 것이 풀린다
  expect(w.lit!.links.map((l) => l.id)).toEqual([2, 3, 4]);
  const was = lost(w, 3);
  w.basic = true;
  hurt(w, w.entities[2], 100, w.entities[0]);
  w.basic = false;
  expect(lost(w, 3)).toBe(was);
  run(w, LIGHT.chain.t + 0.1);
  expect(w.lit!.links).toEqual([]);
  const up = lightWorld(['H.mmmmmm'], GIFT.chief, GIFT.priest);
  for (const i of [1, 2, 3, 4, 5, 6]) skillHit(up, up.entities[i], 10);
  expect(up.lit!.links.length).toBe(LIGHT.chain.nUp);
});

test('빛벼림(광산 감독관): 스킬이 맞을 때마다 빛 추가타(무기 피해 25%), 한 적에 초당 다섯 번까지, 평타·추가타는 부르지 않는다', () => {
  const w = lightWorld(['H.m'], GIFT.foreman);
  skillHit(w, w.entities[1], 100);
  step(w, []);
  const f = w.lit!.fx.filter((x) => x.kind === 'forge');
  expect(f.length).toBe(1);
  expect(lost(w, 1)).toBeGreaterThan(100);
  expect(f[0].dmg).toBe(lost(w, 1) - 100);
  for (let i = 0; i < 9; i++) skillHit(w, w.entities[1], 1);
  step(w, []);
  expect(w.lit!.fx.filter((x) => x.kind === 'forge').length).toBe(LIGHT.forge.per);
  const b = lightWorld(['H.m'], GIFT.foreman);
  b.basic = true;
  hurt(b, b.entities[1], 100, b.entities[0]);
  b.basic = false;
  step(b, []);
  expect(lost(b, 1)).toBe(100);
});

test('기도의 응답(2막 엔딩): 스킬이 맞을수록 빛 게이지, 가득하면 성수 칸이 부른다 — 기도하는 자가 강림해 싸우고 성수는 그대로', () => {
  const w = lightWorld(['H.mm.......m'], GIFT_END);
  skillHit(w, w.entities[1], 10);
  expect(w.lit!.gauge).toBe(LIGHT.gauge.hit);
  w.lit!.gauge = LIGHT.gauge.max;
  expect(answerReady(w)).toBe(true);
  step(w, [{ type: 'drink' }]); // 체력이 가득해도 부른다
  expect(w.potions).toBe(3);
  expect(w.lit!.gauge).toBe(0);
  expect(w.lit!.prayer).not.toBeNull();
  const P = w.lit!.prayer!;
  const [px, pz] = [P.x, P.z];
  run(w, LIGHT.answer.land.at + 0.1);
  expect(P.landed).toBe(true);
  const landed = lost(w, 1);
  expect(landed).toBeGreaterThan(0); // 내려꽂힘(곁)
  expect(lost(w, 3)).toBe(0); // 먼 적(10m)은 아직
  run(w, 1);
  expect(P.links).toContain(1); // 빛의 사슬
  expect(lost(w, 1)).toBeGreaterThan(landed);
  run(w, LIGHT.answer.rain.at[0] + LIGHT.answer.rain.raise + LIGHT.answer.rain.delay - 1.5);
  expect(w.lit!.fx.some((f) => f.kind === 'sword')).toBe(true); // 성검의 비
  expect(w.lit!.gauge).toBe(0); // 기도하는 자의 빛은 게이지를 채우지 않는다
  w.entities[0].x += 3; // 주인공이 떠나도 그 자리에 선다
  run(w, 1);
  expect([P.x, P.z]).toEqual([px, pz]);
  const far = lost(w, 3);
  run(w, LIGHT.answer.t);
  expect(w.lit!.prayer).toBeNull();
  expect(lost(w, 3)).toBeGreaterThan(far); // 떠나며 심판: 넓게
  const early = lightWorld(['H'], GIFT.ferryman);
  early.lit = { fx: [], links: [], forged: {}, queue: [], gauge: LIGHT.gauge.max, prayer: null };
  expect(answerReady(early)).toBe(false); // 2막 엔딩 전
});
