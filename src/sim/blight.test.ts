import { expect, test } from 'vitest';
import { bind, createWorld, DT, hurt, learnBlock, step, type World } from './world';
import { BLIGHT, kingSweep } from './blight';
import { dist, knock } from './core';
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

test('게이지: 무엇에 쓰러지든 일반 +2·정예 +10·보스 +25, 상한 100. 역병 루트가 아니면 안 찬다', () => {
  const w = plagueWorld(['H.m.N.M'], false);
  kill(w, 1);
  expect(w.plague).toBe(BLIGHT.gain.mob);
  hurt(w, w.entities[2], 1e9); // 공격자 없음(화상 같은 지속 피해)
  expect(w.plague).toBe(BLIGHT.gain.mob + BLIGHT.gain.elite);
  kill(w, 3);
  expect(w.plague).toBe(BLIGHT.gain.mob + BLIGHT.gain.elite + BLIGHT.gain.boss);
  w.plague = 99;
  const more = createWorld(1, ['H.m']);
  kill(more, 1);
  expect(more.plague ?? 0).toBe(0);
  w.entities.push({ ...w.entities[1], id: w.entities.length, hp: 10, state: 'idle' });
  kill(w, w.entities.length - 1);
  expect(w.plague).toBe(PLAGUE_MAX);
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

test('역병의 왕: 게이지가 가득일 때만. 2분 동안 검은 기사, 게이지가 줄고, 끝나면 게이지 0. 칸은 그대로', () => {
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
  run(w, BLIGHT.king.time / 2 + 0.1);
  expect(w.blight!.king ?? null).toBeNull();
  expect(w.plague).toBe(0);
});
test('검은 기사: 받는 피해 −30%, 밀려나지 않는다, 준 피해만큼 빨아들인다, 평타가 앞쪽을 넓게 벤다', () => {
  const plain = plagueWorld(['mmm', '.H.', '...']);
  const w = kingWorld(['mmm', '.H.', '...']);
  step(w, [{ type: 'fifth' }]);
  step(w, []);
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
