import { expect, test } from 'vitest';
import { bind, createWorld, DT, heroMax, hurt, learn, learnBlock, respec, step, type World } from './world';
import { BLIGHT, bloodDmg, kingSweep } from './blight';
import { dist, knock } from './core';
import { PLAGUE_MAX } from './loop2';

const run = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) step(w, []);
};
// 역병 루트, 레벨 50, 포인트 넉넉한 판. 적은 기절시켜 둔다(tough면 체력도 크게)
function plagueWorld(map: string[], tough = true) {
  const w = createWorld(1, map);
  Object.assign(w, { route: 'plague', plague: 0, level: 50, points: 20, shrines: 15 });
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

test('역병 탭: 역병 루트에서만 배우고, 다섯째 칸(1)에 끼워 쓴다. 다른 루트는 다섯째 칸이 없다', () => {
  const w = plagueWorld(['H.m']);
  const other = createWorld(1, ['H']);
  Object.assign(other, { level: 50, points: 5 });
  expect(learnBlock(other, 'blackClaw')).toBe('역병 루트에서만');
  w.shrines = 0;
  expect(learnBlock(w, 'blackClaw')).toBe('검은 심장 1개를 삼켜야 함'); // 2회차 1막 보스 맵 구석의 검게 물든 정예
  w.shrines = 0b0100;
  expect(learnBlock(w, 'blackClaw')).toBeNull();
  expect(learnBlock(w, 'shadowStep')).toBe('검은 심장 2개를 삼켜야 함');
  w.shrines = 0b0101;
  expect(learnBlock(w, 'shadowStep')).toContain('아래 단계');
  w.keys = { cleave: 'cleave', dash: 'dash', shout: 'shout', throw: 'throw', fifth: null };
  w.ranks = { ...w.ranks, dash: 1, shout: 1, throw: 1 };
  learn(w, 'blackClaw');
  expect(w.keys.fifth).toBe('blackClaw'); // Q W E R이 차 있으면 다섯째 칸에
  bind(w, 'cleave', 'blackClaw'); // Q 칸과 맞바꾼다
  expect([w.keys.cleave, w.keys.fifth]).toEqual(['blackClaw', 'cleave']);
  bind(other, 'fifth', 'cleave');
  expect(other.keys.fifth ?? null).toBeNull();
  Object.assign(w, { gold: 1000 }); // 되돌리면 역병 탭도, 다섯째 칸도 비운다
  respec(w);
  expect(w.ranks.blackClaw).toBeUndefined();
  expect(w.keys.fifth ?? null).toBeNull();
});

test('검은 손톱: 앞쪽을 세 번 할퀴고 준 피해만큼 조금 회복. 다섯째 칸으로 쓴다', () => {
  const w = plagueWorld(['.m.', 'mH.', '...']);
  Object.assign(w, { ranks: { ...w.ranks, blackClaw: 1 }, keys: { ...w.keys, fifth: 'blackClaw' }, res: 999 });
  const hero = w.entities[0];
  hero.hp = 10;
  const front = w.entities.find((e) => e.z < hero.z)!; // 북쪽
  const side = w.entities.find((e) => e.x < hero.x)!; // 서쪽(부채꼴 밖)
  step(w, [{ type: 'fifth', x: front.x, z: front.z }]);
  expect(w.fifthCd).toBeGreaterThan(0);
  run(w, 0.6);
  expect(1e6 - front.hp).toBeGreaterThan(0);
  expect(1e6 - side.hp).toBe(0);
  expect(hero.hp).toBeGreaterThan(10);
  run(w, w.fifthCd + 0.1); // 다섯째 칸의 재사용 대기도 돈다
  expect(w.fifthCd).toBe(0);
});

test('그림자 걸음: 앞으로 미끄러지며(무적) 지나친 적마다 한 번 피해', () => {
  const w = plagueWorld(['H.m.m....']);
  Object.assign(w, { ranks: { ...w.ranks, blackClaw: 1, shadowStep: 1 }, keys: { ...w.keys, dash: 'shadowStep' }, res: 999, level: 50 });
  const hero = w.entities[0];
  const x0 = hero.x;
  step(w, [{ type: 'dash', x: 8.5, z: 0.5 }]);
  expect(hero.phase).toBe('roll');
  run(w, 0.8);
  expect(hero.x - x0).toBeGreaterThan(4);
  const hits = w.entities.slice(1).map((e) => 1e6 - e.hp);
  expect(hits.every((d) => d > 0)).toBe(true);
  expect(w.blight!.step).toBeNull();
});

test('검은 피: 게이지가 찰수록 피해 ↑ 체력 상한 ↓(가득이면 +30%·−30%), 처치하면 조금 회복', () => {
  const w = plagueWorld(['H.m.m'], false);
  Object.assign(w, { ranks: { ...w.ranks, blackClaw: 1, shadowStep: 1, blackBlood: 1 } });
  const base = heroMax({ ...w, plague: 0 });
  w.plague = PLAGUE_MAX;
  expect(heroMax(w)).toBe(Math.round(base * (1 - BLIGHT.blood.hp)));
  expect(bloodDmg(w)).toBeCloseTo(1 + BLIGHT.blood.dmg);
  step(w, []);
  const hero = w.entities[0];
  expect(hero.maxHp).toBe(heroMax(w));
  hero.hp = 10;
  kill(w, 1);
  expect(hero.hp).toBeGreaterThan(10);
});

test('검은 피: 때릴 때 준 피해의 일부를 빨아들인다(단계마다 더), 빛 루트·안 배웠으면 없다', () => {
  const w = plagueWorld(['H.m'], true);
  const hero = w.entities[0];
  const hit = () => {
    hero.hp = 10;
    const dealt = hurt(w, w.entities[1], 200, hero);
    return [dealt, hero.hp - 10];
  };
  expect(hit()[1]).toBe(0); // 안 배움
  Object.assign(w, { ranks: { ...w.ranks, blackClaw: 1, shadowStep: 1, blackBlood: 1 } });
  const [d1, h1] = hit();
  expect(h1).toBe(Math.round(d1 * BLIGHT.blood.leech));
  w.ranks.blackBlood = 3;
  const [d3, h3] = hit();
  expect(h3).toBe(Math.round(d3 * (BLIGHT.blood.leech + 2 * BLIGHT.blood.leechPer)));
  w.route = 'light';
  expect(hit()[1]).toBe(0);
});

// 역병의 왕을 배우고 게이지를 채운 판(다섯째 칸에 끼움)
function kingWorld(map: string[]) {
  const w = plagueWorld(map);
  Object.assign(w, { ranks: { ...w.ranks, blackClaw: 1, shadowStep: 1, blackBlood: 1, plagueKing: 1 }, keys: { cleave: 'cleave', dash: null, shout: null, throw: null, fifth: 'plagueKing' }, plague: PLAGUE_MAX, res: 999 });
  return w;
}

test('역병의 왕: 게이지가 가득일 때만. 12초 동안 Q W E R이 검은 기사의 것으로, 게이지가 줄고, 끝나면 원래 칸·게이지 0', () => {
  const w = kingWorld(['H......m']);
  w.plague = PLAGUE_MAX - 1;
  step(w, [{ type: 'fifth' }]);
  expect(w.blight?.king ?? null).toBeNull();
  w.plague = PLAGUE_MAX;
  w.skillCd = 3; // 원래 Q 칸의 재사용 대기는 그동안 흘러간다
  step(w, [{ type: 'fifth' }]);
  step(w, []);
  expect(w.blight!.king!.on).toBe(true);
  expect([w.keys.cleave, w.keys.dash, w.keys.shout, w.keys.throw]).toEqual(['kingSlash', 'kingCharge', 'kingThread', 'kingEnd']);
  expect(w.skillCd).toBe(0);
  step(w, [{ type: 'fifth' }]); // 다섯째 칸은 잠긴다
  run(w, BLIGHT.king.time / 2);
  expect(w.plague).toBeLessThan(PLAGUE_MAX * 0.6);
  run(w, BLIGHT.king.time / 2 + 0.1);
  expect(w.blight!.king ?? null).toBeNull();
  expect([w.keys.cleave, w.keys.fifth, w.plague, w.skillCd]).toEqual(['cleave', 'plagueKing', 0, 0]);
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
  hero.hp = 100;
  hero.facing = Math.PI; // 북쪽(위 줄)을 본다
  kingSweep(w, hero);
  const lost = w.entities.slice(1).map((e) => 1e6 - e.hp);
  expect(lost.filter((d) => d > 0).length).toBe(3); // 앞 + 비스듬한 양옆까지 넓게
  expect(hero.hp).toBeGreaterThan(100);
});

test('검은 기사의 Q W E R: 베기는 1초 뒤 한 번 더, 실은 끌어와 묶고, 군주는 변신을 끝내며 남은 시간만큼 세다', () => {
  const w = kingWorld(['H.......', '........', '.....m..', '........']);
  step(w, [{ type: 'fifth' }]);
  step(w, []);
  const hero = w.entities[0];
  const foe = w.entities[1];
  foe.stunT = 0;
  step(w, [{ type: 'shout' }]); // E 검은 실
  expect(dist(foe, hero)).toBeLessThan(BLIGHT.king.thread.front + 0.6);
  expect(foe.stunT).toBeGreaterThan(1);
  step(w, [{ type: 'skill', x: foe.x, z: foe.z }]); // Q 검붉은 베기
  const afterSlash = foe.hp;
  run(w, BLIGHT.king.slash.scar + 0.1);
  expect(foe.hp).toBeLessThan(afterSlash); // 남은 줄이 터졌다
  const before = foe.hp;
  step(w, [{ type: 'throw' }]); // R 역병의 군주
  expect(foe.hp).toBeLessThan(before);
  expect(w.blight!.king ?? null).toBeNull();
  expect(w.keys.cleave).toBe('cleave');
});
