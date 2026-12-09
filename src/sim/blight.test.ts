import { expect, test } from 'vitest';
import { bind, createWorld, DT, hurt, learnBlock, step, type World } from './world';
import { BLIGHT, darkList, darkOn, kingRising, kingSlot, kingSweep } from './blight';
import { dist, knock, rank } from './core';
import { GIFT_END, PLAGUE_MAX } from './loop2';

const run = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) step(w, []);
};
// 역병 루트, 레벨 50, 포인트 넉넉한 판. 적은 기절시켜 둔다(tough면 체력도 크게)
function plagueWorld(map: string[], tough = true) {
  const w = createWorld(1, map);
  Object.assign(w, { route: 'plague', plague: 0, level: 50, points: 20, gifts: 0 });
  if (tough) for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e6, maxHp: 1e6, stunT: 30 });
  return w;
}
const kill = (w: World, i: number) => hurt(w, w.entities[i], 1e9, w.entities[0]);

test('게이지: 평타가 맞을 때마다 +1, 스킬을 쓸 때마다 +3(스킬 피해·처치·공격자 없는 피해는 안 친다), 상한 100. 역병 루트 밖은 안 찬다', () => {
  const w = plagueWorld(['H.m.m'], false);
  const basic = (x: World, i: number) => ((x.basic = true), hurt(x, x.entities[i], 1, x.entities[0]), (x.basic = false));
  basic(w, 1);
  basic(w, 1);
  expect(w.plague).toBe(2 * BLIGHT.gain.basic);
  hurt(w, w.entities[1], 1, w.entities[0]); // 스킬 피해
  hurt(w, w.entities[2], 1); // 공격자 없음
  kill(w, 2);
  expect(w.plague).toBe(2 * BLIGHT.gain.basic);
  Object.assign(w, { keys: { cleave: 'cleave', dash: null, shout: null, throw: null }, res: 999 });
  step(w, [{ type: 'skill' }]);
  expect(w.plague).toBe(2 * BLIGHT.gain.basic + BLIGHT.gain.skill);
  w.plague = 99.5;
  basic(w, 1);
  expect(w.plague).toBe(PLAGUE_MAX);
  const more = createWorld(1, ['H.m']);
  basic(more, 1);
  expect(more.plague ?? 0).toBe(0);
});

test('물약: 역병 루트는 마실 수도 주울 수도 없고 바닥에서도 사라진다', () => {
  const w = plagueWorld(['H.m']);
  w.potions = 3;
  w.items.push({ id: w.nextItem++, x: 0.5, z: 0.5, kind: 'potion', tier: 0 });
  w.entities[0].hp = 10;
  step(w, [{ type: 'drink' }]);
  expect(w.healing).toBeNull();
  expect(w.potions).toBe(0);
  expect(w.items.some((i) => i.kind === 'potion')).toBe(false);
});

test('물약 칸: 역병의 왕·역병의 군주는 배우지도 끼우지도 않는다. 다른 루트엔 물약 칸 스킬이 없다', () => {
  const w = plagueWorld(['H.m']);
  const other = createWorld(1, ['H']);
  Object.assign(other, { level: 50, points: 5 });
  expect(learnBlock(other, 'plagueKing')).toBe('역병 루트에서만');
  expect(learnBlock(w, 'plagueKing')).toBe('역병 게이지로 쓴다');
  bind(w, 'fifth', 'cleave');
  expect(w.keys.fifth ?? null).toBeNull();
  other.plague = PLAGUE_MAX;
  step(other, [{ type: 'fifth' }]);
  expect(other.blight?.king ?? null).toBeNull();
});

test('검은 피(루트 기본): 처치하면 조금 회복, 때릴 때 준 피해의 일부를 빨아들인다. 빛 루트엔 없다', () => {
  const w = plagueWorld(['H.m.m'], true);
  const hero = w.entities[0];
  hero.hp = 10;
  const dealt = hurt(w, w.entities[1], 200, hero);
  expect(hero.hp - 10).toBe(Math.round(dealt * BLIGHT.blood.leech));
  hero.hp = 10;
  kill(w, 2);
  expect(hero.hp).toBeGreaterThan(10);
  w.route = 'light';
  hero.hp = 10;
  hurt(w, w.entities[1], 200, hero);
  expect(hero.hp).toBe(10);
});

// 게이지를 채운 판
function kingWorld(map: string[]) {
  const w = plagueWorld(map);
  Object.assign(w, { keys: { cleave: 'cleave', dash: null, shout: null, throw: null }, plague: PLAGUE_MAX, res: 999 });
  return w;
}

test('역병의 왕: 게이지가 가득일 때만. 30초 동안 검은 기사, 게이지가 줄고, 끝나면 게이지 0. 칸은 그대로', () => {
  const w = kingWorld(['H......m']);
  w.plague = PLAGUE_MAX - 1;
  step(w, [{ type: 'fifth' }]);
  expect(w.blight?.king ?? null).toBeNull();
  w.plague = PLAGUE_MAX;
  step(w, [{ type: 'fifth' }]);
  step(w, []);
  expect(w.blight!.king!.on).toBe(true);
  expect(w.keys.cleave).toBe('cleave');
  run(w, BLIGHT.king.time / 2);
  expect(w.plague).toBeLessThan(PLAGUE_MAX * 0.6);
  run(w, BLIGHT.king.time / 2 + BLIGHT.king.rise + 0.1); // 변신 장면 동안은 시간이 줄지 않는다
  expect(w.blight!.king ?? null).toBeNull();
  expect(w.plague).toBe(0);
});
test('검은 기사: 받는 피해 −30%, 밀려나지 않는다, 준 피해만큼 빨아들인다, 평타가 앞쪽을 넓게 벤다', () => {
  const plain = plagueWorld(['mmm', '.H.', '...']);
  const w = kingWorld(['mmm', '.H.', '...']);
  step(w, [{ type: 'fifth' }]);
  run(w, BLIGHT.king.rise + 2 * DT); // 변신 장면이 끝난 뒤
  const [hero, ph] = [w.entities[0], plain.entities[0]];
  hero.hp = ph.hp = 500;
  const foe = w.entities[1];
  hurt(w, hero, 100, foe);
  hurt(plain, ph, 100, plain.entities[1]);
  expect(500 - hero.hp).toBeLessThan(500 - ph.hp);
  const [x, z] = [hero.x, hero.z];
  knock(w, hero, 1, 0, 2);
  expect([hero.x, hero.z]).toEqual([x, z]);
  const half = (hero.hp = Math.round(hero.maxHp / 2));
  hero.facing = Math.PI; // 북쪽(위 줄)을 본다
  kingSweep(w, hero);
  const lost = w.entities.slice(1).map((e) => 1e6 - e.hp);
  expect(lost.filter((d) => d > 0).length).toBe(3); // 앞 + 비스듬한 양옆까지 넓게
  expect(hero.hp).toBeGreaterThan(half);
});

test('역병의 군주(변신 중 물약 칸): 2막 엔딩 전엔 잠김. 둘레 적을 끌어와 묶고 크게 터진다, 변신은 이어진다', () => {
  const w = kingWorld(['H.......', '........', '.....m..', '........']);
  step(w, [{ type: 'fifth' }]);
  step(w, []);
  const hero = w.entities[0];
  const foe = w.entities[1];
  foe.stunT = 99;
  run(w, 1.1); // 변신한 뒤 칸 대기(1초)
  foe.stunT = 0;
  step(w, [{ type: 'fifth' }]);
  expect(foe.hp).toBe(1e6); // 아직 2막 엔딩 전
  w.gifts = 1 << GIFT_END;
  step(w, [{ type: 'fifth' }]);
  expect(dist(foe, hero)).toBeLessThan(BLIGHT.king.lord.front + 0.6);
  expect(foe.stunT).toBeGreaterThan(1);
  expect(foe.hp).toBeLessThan(1e6);
  expect(w.blight!.king!.on).toBe(true);
  const hp = foe.hp;
  step(w, [{ type: 'fifth' }]); // 재사용 대기
  expect(foe.hp).toBe(hp);
  run(w, BLIGHT.king.lord.cd + 0.1);
  step(w, [{ type: 'fifth' }]);
  expect(foe.hp).toBeLessThan(hp);
});

test('변신 장면: 제자리에서 무적·명령을 받지 않고, 끝나면 포효 — 둘레 적이 넘어지고 일반 적은 겁먹는다(정예는 넘어지기만)', () => {
  const w = kingWorld(['H.m.N', '.....', '.....', '.....', '.....', '.....', '.....', '.....', '......m']);
  for (const e of w.entities.slice(1)) e.stunT = 0;
  step(w, [{ type: 'fifth' }]);
  step(w, []);
  const hero = w.entities[0];
  expect(kingRising(w)).toBe(true);
  hurt(w, hero, 500, w.entities[1]);
  expect(hero.hp).toBe(hero.maxHp);
  const [x, z] = [hero.x, hero.z];
  step(w, [{ type: 'move', x: 5, z: 5 }]);
  run(w, BLIGHT.king.rise / 2);
  expect([hero.x, hero.z]).toEqual([x, z]);
  run(w, BLIGHT.king.rise / 2 + DT);
  expect(kingRising(w)).toBe(false);
  const [mob, elite, far] = [w.entities[1], w.entities[2], w.entities[3]];
  expect(mob.stunT).toBeGreaterThan(0.5);
  expect(mob.fearT).toBeGreaterThan(mob.stunT);
  expect(elite.stunT).toBeGreaterThan(0.5);
  expect(elite.fearT).toBe(0);
  expect(far.stunT).toBe(0);
  expect(w.blight!.fx.some((f) => f.kind === 'roar')).toBe(true);
});

test('검은 판: 변신해도 칸은 그대로. 칸 스킬은 단계가 오르고 기억한 것이면 검은 판. 안 배운 검은 판은 없다', () => {
  const w = kingWorld(['H......m']);
  w.keys = { cleave: 'cleave', dash: null, shout: 'shout', throw: null };
  w.gifts = 0b11; // 뱃사공·약탈자 우두머리를 삼켰다
  w.ranks = { ...w.ranks, dash: 0 };
  expect(darkList(w)).toEqual(['cleave', 'dash']);
  const [cleave0, shout0] = [rank(w, 'cleave'), rank(w, 'shout')];
  step(w, [{ type: 'fifth' }]);
  step(w, []);
  expect(kingSlot(w, 'dash')).toBe(null); // 칸은 그대로
  expect(kingSlot(w, 'shout')).toBe('shout');
  expect(rank(w, 'dash')).toBe(0); // 안 배운 검은 판은 1단계로 치지 않는다
  expect(darkOn(w, 'cleave')).toBe(true);
  expect(rank(w, 'cleave')).toBe(cleave0 + BLIGHT.king.lift); // 칸 스킬은 검은 판도
  expect(rank(w, 'shout')).toBe(shout0 + BLIGHT.king.lift);
  run(w, BLIGHT.king.rise + 1.2);
  step(w, [{ type: 'dash', x: 7.5, z: 0.5 }]);
  expect(w.entities[0].phase).not.toBe('charge'); // 빈 칸은 빈 칸
});
