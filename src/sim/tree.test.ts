// 스킬 트리: 배우기 규칙(레벨·아래 단계·포인트), 칸 끼우기, 되돌리기, 시너지, 그리고 트리의 새 스킬·패시브
import { expect, test } from 'vitest';
import { shaft } from './ranger';
import { hookStuck } from './abilities';
import { hurt, skillHit } from './core';
import { CHAIN_AXE, type Fire } from './rules';
import { light, tickStorm } from './wizard';
import { axeStat, BASIC, BOUNCE, bind, bonesStat, cleaveStat, createWorld, critStat, DT, isPassive, KEY_CD, KEYS, PLATE, UNBOWED, heroMax, learn, learnBlock, newSkills, RESPEC, respec, setLevel, SPREAD, step, TIER_LEVEL, TREES, useClass, type Command, type HeroClass, type SkillId, type World } from './world';

const run = (w: World, sec: number, cmds: Command[] = []) => {
  step(w, cmds);
  for (let i = Math.round(sec / DT) - 1; i > 0; i--) step(w, []);
};
// 직업의 예전 스킬 넷 + 더 배운 스킬(단계), q면 그 스킬을 Q에. 적은 모두 체력이 크고 기절해 제자리에 서 있다
const make = (map: string[], cls: HeroClass, ranks: Partial<Record<SkillId, number>> = {}, q?: SkillId) => {
  const w = createWorld(1, map);
  useClass(w, cls);
  Object.assign(w.ranks, ranks);
  if (q) w.keys.cleave = q;
  w.gear.weapon = 1;
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e5, maxHp: 1e5, stunT: 1e9 });
  return w;
};
const lost = (w: World, i = 1) => 1e5 - w.entities[i].hp;

test('배우기: 레벨·아래 단계·포인트가 모자라면 못 배우고, 처음 배운 액티브는 빈 칸에, 패시브는 칸에 넣지 않는다', () => {
  const w = createWorld(1, ['H....']);
  Object.assign(w, newSkills('knight'), { points: 10 });
  expect(w.keys).toEqual({ cleave: 'cleave', dash: null, shout: null, throw: null });
  expect(learnBlock(w, 'fireball')).toBe('다른 직업의 스킬');
  expect(learnBlock(w, 'thrust')).toBe(`레벨 ${TIER_LEVEL[1]}부터 배울 수 있음`);
  setLevel(w, TIER_LEVEL[1], 0);
  expect(learnBlock(w, 'shout')).toBe('바로 아래 단계 스킬을 먼저 배워야 함'); // 돌진 베기를 안 배웠다
  learn(w, 'thrust');
  learn(w, 'throw');
  expect(w.keys).toEqual({ cleave: 'cleave', dash: 'thrust', shout: 'throw', throw: null });
  setLevel(w, TIER_LEVEL[2], 0);
  learn(w, 'form');
  expect(w.ranks.form).toBe(1);
  expect(Object.values(w.keys)).not.toContain('form');
  for (let i = 0; i < 6; i++) learn(w, 'form');
  expect(w.ranks.form).toBe(5);
  expect(w.points).toBe(10 - 7); // 최고 단계에서는 포인트를 쓰지 않는다
  w.points = 0;
  expect(learnBlock(w, 'dash')).toBe('스킬 포인트 없음');
  // 명령으로도 같다
  w.points = 1;
  step(w, [{ type: 'learn', skill: 'dash' }]);
  expect(w.keys.throw).toBe('dash');
  // 궁극기도 레벨과 패시브를 거쳐야
  expect(learnBlock(w, 'resolve')).toBe(`레벨 ${TIER_LEVEL[3]}부터 배울 수 있음`);
});

test('끼우기: 배운 액티브만, 다른 칸에 있던 스킬은 맞바꾸고 두 칸의 재사용 대기는 긴 쪽으로', () => {
  const w = createWorld(1, ['H....']);
  w.ranks.thrust = 1;
  w.ranks.form = 1;
  w.skillCd = 3;
  w.throwCd = 0.5;
  bind(w, 'throw', 'form'); // 패시브
  bind(w, 'throw', 'unbowed'); // 안 배움
  bind(w, 'throw', 'fireball'); // 다른 직업
  expect(w.keys.throw).toBe('throw');
  bind(w, 'throw', 'cleave');
  expect(w.keys).toEqual({ cleave: 'throw', dash: 'dash', shout: 'shout', throw: 'cleave' });
  expect([w.skillCd, w.throwCd]).toEqual([3, 3]);
  bind(w, 'dash', 'thrust');
  expect(w.keys.dash).toBe('thrust');
  expect(Object.values(w.keys).filter((k) => k === 'dash')).toHaveLength(0); // 빈 데서 끼우면 원래 것은 빠진다
});

test('되돌리기: 금화를 내고 포인트를 모두 돌려받아 새 판의 스킬로', () => {
  const w = createWorld(1, ['H....']);
  w.ranks = { cleave: 3, thrust: 2, throw: 1 };
  w.points = 1;
  respec(w);
  expect(w.ranks.cleave).toBe(3); // 금화가 없다
  w.gold = RESPEC + 7;
  respec(w);
  expect(w.gold).toBe(7);
  expect(w.points).toBe(1 + 5);
  expect(w.ranks).toEqual({ cleave: 1 });
  expect(w.keys).toEqual({ cleave: 'cleave', dash: null, shout: null, throw: null });
});

test('시너지: 같은 탭의 다른 스킬에 찍은 포인트마다 피해 +8%, 다른 탭은 상관없다', () => {
  const w = createWorld(1, ['H....']);
  w.ranks = { cleave: 1 };
  const base = cleaveStat(w).mult;
  w.ranks = { cleave: 1, thrust: 3, form: 2, dash: 5 };
  expect(cleaveStat(w).mult).toBeCloseTo(base * 1.4);
});

test('모든 직업의 모든 액티브 스킬이 칸에서 나가고 재사용 대기가 걸린다(적이 있으면)', () => {
  for (const cls of ['knight', 'wizard', 'ranger', 'necromancer'] as const)
    for (const id of TREES[cls].flatMap((t) => t.skills).filter((id) => !isPassive(id))) {
      const w = make(['.....', '.H.m.', '.....'], cls, { [id]: 1 }, id);
      if (id === 'corpseBlast') Object.assign(w.entities[1], { state: 'dead' }); // 시체가 있어야
      if (id === 'swap') w.ghosts.push({ id: -1, x: 0.5, z: 1.5, facing: 0, kind: 'leave', t: 5, full: 5, aura: 0, auraAcc: 0, flash: 0, wait: 0, queue: [] }); // 잔상이 있어야
      if (id === 'retrace') w.memos.push({ id: 'fireball', x: 1.5, z: 1.5, age: 0 }); // 기억이 있어야
      if (id === 'ride' || id === 'flock') w.ranks.swoop = 1; // 매가 있어야(덮쳐라를 배워야 배울 수 있다)
      step(w, [{ type: 'skill', x: 3.5, z: 1.5 }]);
      expect(w[KEY_CD.cleave], `${cls} ${id}`).toBeGreaterThan(0);
      expect(w.cdFull.cleave).toBe(w.skillCd);
    }
});

test('철갑(패시브): 붙은 적을 벨 때마다 보호막이 쌓이고(최대치까지), 4초 동안 안 베면 사라진다', () => {
  const plain = make(['Hm...'], 'knight');
  run(plain, 2, [{ type: 'attack', targetId: 1 }]);
  expect(plain.wardHp).toBe(0);
  const w = make(['Hm...'], 'knight', { plate: 1 });
  run(w, 0.8, [{ type: 'attack', targetId: 1 }]);
  const one = Math.round(heroMax(w) * PLATE.gain);
  expect(w.wardHp).toBeGreaterThanOrEqual(one);
  run(w, 20, [{ type: 'attack', targetId: 1 }]);
  expect(w.wardHp).toBe(Math.round(heroMax(w) * PLATE.max)); // 최대치에서 멈춘다
  const far = make(['H....m'], 'knight', { plate: 1, throw: 1 });
  run(far, 1, [{ type: 'throw', x: 5.5, z: 0.5 }]); // 멀리서 던진 도끼는 안 쌓인다
  expect(lost(far)).toBeGreaterThan(0);
  expect(far.wardHp).toBe(0);
  w.entities[1].state = 'dead';
  run(w, PLATE.keep + 0.1);
  expect(w.wardHp).toBe(0);
});

test('불굴: 그동안은 체력이 1 밑으로 안 내려가고, 끝나면 입힌 피해의 일부만큼 회복', () => {
  const w = make(['Hm...'], 'knight', { unbowed: 1 }, 'unbowed');
  const hero = w.entities[0];
  step(w, [{ type: 'skill' }]);
  expect(w.unbowed.t).toBeGreaterThan(0);
  hurt(w, hero, 1e6);
  expect(hero.hp).toBe(1);
  expect(hero.state).not.toBe('dead');
  hurt(w, w.entities[1], 200, hero);
  run(w, UNBOWED.time + DT);
  expect(w.unbowed.t).toBe(0);
  expect(hero.hp).toBeGreaterThanOrEqual(1 + Math.round(200 * UNBOWED.heal)); // (저절로 차는 체력도 조금)
  hurt(w, hero, 1e6); // 끝나면 다시 쓰러진다
  expect(hero.state).toBe('dead');
});

test('튕기는 도끼는 세 번(5단계 여섯 번) 튀고, 도끼 숙련은 도끼를 더 자주·세게', () => {
  const hit = (ranks: Partial<Record<SkillId, number>>, q: SkillId) => {
    const w = make(['H.a.a.a.a.a.a.a.a.a'], 'knight', ranks, q);
    run(w, 4, [{ type: 'skill', x: 9, z: 0.5 }]);
    expect(w.shots).toEqual([]);
    return w.entities.slice(1).filter((e) => e.hp < 1e5).length;
  };
  expect(hit({}, 'throw')).toBe(1);
  expect(hit({ bounce: 3 }, 'bounce')).toBe(1 + BOUNCE.count);
  expect(hit({ bounce: 5 }, 'bounce')).toBe(1 + BOUNCE.count * 2);
  const w = make(['H'], 'knight');
  const plain = axeStat(w);
  w.ranks.axes = 2;
  expect(axeStat(w).cd).toBeLessThan(plain.cd);
  expect(axeStat(w).mult).toBeGreaterThan(plain.mult);
});

test('사슬 도끼(패시브): 가르기가 처음 맞은 적을 끌어와 벤다. 거대적엔 박혔다 빠지며 피해, 빗나가면 가르지 않는다, 5단계는 기절', () => {
  expect(isPassive('chainAxe')).toBe(true);
  const w = make(['H....m.m'], 'knight', { chainAxe: 1 });
  run(w, 1, [{ type: 'skill', x: 7.5, z: 0.5 }]);
  expect(w.entities[1].x, '끌려와 베이고 조금 밀려난 자리').toBeLessThan(3);
  expect(lost(w, 1)).toBeGreaterThan(0);
  expect([w.entities[2].x, lost(w, 2)], '뒤의 적은 그대로').toEqual([7.5, 0]);
  expect(w.shots).toEqual([]);

  const boss = make(['H...M'], 'knight', { chainAxe: 1 });
  run(boss, 0.5, [{ type: 'skill' }]);
  expect([boss.entities[0].x, boss.entities[1].x], '보스도 주인공도 끌려가지 않는다').toEqual([0.5, 4.5]);
  expect([lost(boss), boss.shots.length], '도끼가 박혀 있다').toEqual([0, 1]);
  run(boss, 1.2);
  expect([lost(boss) > 0, boss.shots.length, boss.cleaves], '1.5초 뒤 빠지며 피해, 가르기는 안 한다').toEqual([true, 0, 0]);

  const miss = make(['H......'], 'knight', { chainAxe: 1 });
  run(miss, 1, [{ type: 'skill' }]);
  expect([miss.cleaves, miss.shots.length], '빗나가면 가르지 않는다').toEqual([0, 0]);

  const stunned = (r: number) => {
    const s = make(['H...m'], 'knight', { chainAxe: r });
    s.entities[1].stunT = 0;
    run(s, 0.6, [{ type: 'skill' }]);
    return s.entities[1].stunT;
  };
  expect(stunned(1)).toBe(0);
  expect(stunned(5)).toBeGreaterThan(0.5);
});

test('사슬 가르기: 거대적에 박혀 있을 때 가르기를 다시 누르면 재사용 대기·기력과 상관없이 날아가 베고(무적), 대기가 새로 돈다', () => {
  const w = make(['H....M'], 'knight', { chainAxe: 1 });
  const [hero, boss] = w.entities;
  run(w, 0.5, [{ type: 'skill' }]);
  expect([hookStuck(w) !== undefined, w.skillCd > 0]).toEqual([true, true]);
  w.res = 0;
  step(w, [{ type: 'skill' }]);
  expect(hero.phase).toBe('pull');
  expect(w.res, '기력이 안 든다(틱마다 차는 것만)').toBeLessThan(1);
  const hp = hero.hp;
  hurt(w, hero, 50);
  expect(hero.hp, '날아가는 동안 무적').toBe(hp);
  let t = 0;
  while (hero.phase === 'pull' && t++ < 200) step(w, []);
  expect(hero.phase).toBe('none');
  expect(boss.x - hero.x, '보스 앞에 내렸다').toBeLessThan(CHAIN_AXE.hold + 0.6);
  expect(hero.state, '내리자마자 가른다').toBe('attack');
  run(w, 0.6);
  expect([w.cleaves, w.shots.length, hookStuck(w), lost(w) > 0]).toEqual([1, 0, undefined, true]);
  expect(w.skillCd, '대기가 새로').toBeGreaterThan(cleaveStat(w).cd - 1);
});

test('마법사: 불바다는 지점을 태우고, 잔불은 화염구 자리를 태우고, 운석은 잠시 뒤 떨어진다', () => {
  const f = make(['H...m'], 'wizard', { firefield: 1 }, 'firefield');
  step(f, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  expect(f.fires).toHaveLength(1);
  run(f, 2);
  expect(lost(f)).toBeGreaterThan(0);
  expect(Math.abs(f.fires[0].z1 - f.fires[0].z0), '불벽은 바라보는 쪽에 가로로').toBeCloseTo(6);
  const e = make(['H...m'], 'wizard', { embers: 1 });
  run(e, 1.5, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  expect(e.fires.length).toBeGreaterThan(0);
  const c = make(['H...m'], 'wizard', { comet: 1 }, 'comet');
  run(c, 0.5, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  expect(lost(c)).toBe(0);
  run(c, 0.7);
  expect(lost(c)).toBeGreaterThan(0);
  expect(c.fires).toHaveLength(1);
});

test('마법사: 번지는 불길은 불타는 자리 둘이 가까우면 그 사이를 잇는다', () => {
  const at = (x: number): Fire => ({ id: x, x0: x, z0: 0, x1: x, z1: 0, t: 2, acc: 0, r: 1, mult: 0.3, spot: true });
  const w = make(['H'], 'wizard', { embers: 1 });
  light(w, at(0));
  light(w, at(4));
  expect(w.fires).toHaveLength(3);
  light(w, at(20));
  expect(w.fires).toHaveLength(4);
  const plain = make(['H'], 'wizard');
  light(plain, at(0));
  light(plain, at(4));
  expect(plain.fires).toHaveLength(2);
});

test('마법사: 눈보라는 따라다니며 때리고 얼리고, 화살을 없애고, 받는 피해를 줄인다. 서리 갑옷은 때린 적을 얼린다', () => {
  const w = make(['Hm..'], 'wizard', { blizzard: 1 }, 'blizzard');
  w.entities[1].stunT = 0;
  run(w, 1.2, [{ type: 'skill' }]);
  expect(w.auraT).toBeGreaterThan(0);
  expect(lost(w)).toBeGreaterThan(0);
  expect(w.entities[1].stunT).toBeGreaterThan(0);
  w.shots.push({ id: 999, x: 1, z: 0.5, dx: -1, dz: 0, dmg: 5, left: 5, kind: 'arrow' });
  step(w, []);
  expect(w.shots.some((s) => s.id === 999)).toBe(false);
  const plain = make(['H'], 'wizard');
  const [a, b] = [w.entities[0], plain.entities[0]];
  a.hp = b.hp = 1000;
  hurt(w, a, 100);
  hurt(plain, b, 100);
  expect(1000 - a.hp).toBeLessThan(1000 - b.hp);
  const armor = make(['Hm..'], 'wizard', { frostArmor: 1 });
  const m = armor.entities[1];
  m.stunT = 0;
  hurt(armor, armor.entities[0], 5, m);
  expect(m.stunT).toBeGreaterThan(0);
  m.stunT = 0;
  hurt(armor, armor.entities[0], 5, m);
  expect(m.stunT, '같은 적은 잠시 다시 얼지 않는다').toBe(0);
  const none = make(['Hm..'], 'wizard');
  none.entities[1].stunT = 0;
  hurt(none, none.entities[0], 5, none.entities[1]);
  expect(none.entities[1].stunT).toBe(0);
});

test('마법사: 연쇄 번개는 이어서 튀고, 전하가 걸린 적에게서는 두 갈래로', () => {
  const c = make(['H...m.m.m', '.........'], 'wizard', { chain: 1 }, 'chain');
  step(c, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  expect([1, 2, 3].every((i) => lost(c, i) > 0)).toBe(true);
  // 가운데(3번) 둘레 4m에 서로 먼 적 넷: 한 줄기는 하나에만, 전하가 걸려 있으면 둘에
  const ring = ['H...m....', '.........', '.........', '.........', 'm...m...m', '.........', '.........', '.........', '....m....'];
  const hit = (pre: boolean) => {
    const w = make(ring, 'wizard', { chain: 1, static: 1 }, 'chain');
    if (pre) w.charge[3] = 3;
    step(w, [{ type: 'skill', x: 4.5, z: 4.5 }]);
    return [1, 2, 3, 4, 5].filter((i) => lost(w, i) > 0).length;
  };
  expect([hit(false), hit(true)]).toEqual([2, 3]);
});

test('마법사: 전하는 번개에 걸리고, 다른 주문에 맞으면 터져 옆 적을 감전시키며 옮겨 붙는다(같은 순간엔 다시 안 터진다)', () => {
  const s = make(['H...m.m'], 'wizard', { lightning: 1, static: 1 }, 'lightning');
  step(s, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  const [, m1, m2] = s.entities;
  expect([s.charge[1] > 0, lost(s, 2)]).toEqual([true, 0]);
  skillHit(s, m1, 1);
  expect([s.charge[1], lost(s, 2) > 0, s.charge[2] > 0]).toEqual([undefined, true, true]);
  const before = lost(s, 1);
  skillHit(s, m2, 1);
  expect([lost(s, 1), s.charge[2] > 0]).toEqual([before, true]);
  const n = make(['H...m.m'], 'wizard', { lightning: 1 }, 'lightning');
  step(n, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  expect(n.charge).toEqual({});
});

test('마법사: 뇌운은 전하가 걸린 적에게만 벼락을 내린다. 친 적의 전하는 사라지고 옆으로 옮겨 붙지 않는다', () => {
  const t = make(['H.m...m'], 'wizard', { static: 1, tempest: 1 }, 'tempest');
  step(t, [{ type: 'skill' }]);
  expect(t.storm).toHaveLength(1);
  run(t, 2);
  expect([t.storm[0].n, lost(t, 1), lost(t, 2)]).toEqual([0, 0, 0]); // 전하가 없으면 기다린다
  t.charge[2] = 3;
  step(t, []); // 걸리는 순간 바로 친다
  expect([t.storm[0].n, lost(t, 1), lost(t, 2) > 0, t.charge]).toEqual([1, 0, true, {}]);
  run(t, 2);
  expect(t.storm[0].n).toBe(1); // 전하 하나에 벼락 하나
  run(t, 10);
  expect(t.storm).toEqual([]);
  // 둘레의 적은 감전되지만 전하는 옮겨 붙지 않는다. 이미 걸려 있던 전하는 그대로
  const g = make(['H..m.m'], 'wizard', { static: 1, tempest: 1 }, 'tempest');
  step(g, [{ type: 'skill' }]);
  g.charge[1] = 3;
  step(g, []);
  expect([lost(g, 2) > 0, g.charge]).toEqual([true, {}]);
  const none = make(['H'], 'wizard', { tempest: 1 }, 'tempest');
  step(none, [{ type: 'skill' }]);
  expect([none.storm.length, none.skillCd]).toEqual([0, 0]);
});

test('마법사: 뇌운의 벼락은 적의 공격을 끊지 않는다', () => {
  const t = make(['H..m'], 'wizard', { static: 1, tempest: 1 }, 'tempest');
  step(t, [{ type: 'skill' }]);
  const m = t.entities[1];
  Object.assign(m, { hp: 1e6, maxHp: 1e6, phase: 'windup', phaseT: 0.5, stunT: 0 });
  t.charge[1] = 3;
  tickStorm(t, t.entities[0]);
  tickStorm(t, t.entities[0]);
  expect([t.storm[0].n, m.hp < 1e6, m.phase, m.stunT]).toEqual([1, true, 'windup', 0]);
});

test('궁수: 세 갈래는 셋(5단계 다섯), 치명은 화살을 2배로', () => {
  const s = make(['H....'], 'ranger', { spread: 1 }, 'spread');
  step(s, [{ type: 'skill', x: 4, z: 0.5 }]);
  expect(s.shots).toHaveLength(3);
  const s5 = make(['H....'], 'ranger', { spread: 5 }, 'spread');
  step(s5, [{ type: 'skill', x: 4, z: 0.5 }]);
  expect(s5.shots).toHaveLength(SPREAD.max);
  const c = make(['H...m'], 'ranger', { crit: 5 });
  expect(critStat(c).chance).toBeCloseTo(0.3);
  for (let i = 0; i < 100; i++) shaft(c, c.entities[0], c.entities[1]);
  expect(c.shots.some((x) => x.dmg > 7)).toBe(true); // 새총 4–7의 두 배
  const plain = make(['H...m'], 'ranger');
  const rng = plain.rng;
  shaft(plain, plain.entities[0], plain.entities[1]);
  const once = make(['H...m'], 'ranger');
  shaft(once, once.entities[0], once.entities[1]);
  expect(plain.rng).toBe(once.rng); // 배우지 않으면 난수를 더 쓰지 않는다
  expect(rng).not.toBe(plain.rng);
});

test('궁수: 불화살은 불, 폭우는 더 내리고, 화살 폭풍은 여러 곳', () => {
  const f = make(['H...m'], 'ranger', { fireRain: 1 }, 'fireRain');
  run(f, 1, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  expect(f.fires).toHaveLength(1);
  const d = make(['H...m'], 'ranger', { downpour: 3 });
  step(d, [{ type: 'shout', x: 4.5, z: 0.5 }]);
  expect(d.volleys[0].left).toBe(3);
  run(d, 2);
  expect(d.blasts.length + d.volleys.length).toBeGreaterThanOrEqual(0);
  const a = make(['H...m'], 'ranger', { arrowStorm: 1 }, 'arrowStorm');
  step(a, [{ type: 'skill' }]);
  expect(a.volleys.length).toBeGreaterThanOrEqual(10);
});

test('강령술사: 역병은 계속 다치게, 시체 폭발은 시체를 터뜨리고(없으면 안 나감), 뼈 창은 꿰뚫는다', () => {
  const p = make(['H...m'], 'necromancer', { plague: 1 }, 'plague');
  run(p, 2, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  expect(p.curses[0].amp).toBe(0);
  expect(lost(p)).toBeGreaterThan(0);
  const c = make(['H..mm'], 'necromancer', { corpseBlast: 1 }, 'corpseBlast');
  Object.assign(c.entities[1], { state: 'dead', maxHp: 100 });
  step(c, [{ type: 'skill', x: 3.5, z: 0.5 }]);
  expect(lost(c, 2)).toBe(Math.round(100 * 0.4 * 1.08)); // 시체 최대 체력 40% × 시너지(죽음의 표식 1단계)
  c.skillCd = 0;
  step(c, [{ type: 'skill', x: 3.5, z: 0.5 }]); // 같은 시체는 다시 못 쓴다
  expect(c.skillCd).toBe(0);
  const s = make(['H..m.m'], 'necromancer', { spear: 1 }, 'spear');
  run(s, 1, [{ type: 'skill', x: 5, z: 0.5 }]);
  expect(lost(s, 1) > 0 && lost(s, 2) > 0).toBe(true);
});

test('강령술사: 뼈 갑옷은 흡수, 생명 흡수는 회복, 뼈 감옥은 묶고, 해골 숙련은 해골을 늘린다', () => {
  const a = make(['H...m'], 'necromancer', { boneArmor: 1 }, 'boneArmor');
  step(a, [{ type: 'skill' }]);
  expect(a.wardHp).toBeGreaterThan(0);
  const d = make(['H...m'], 'necromancer', { drain: 5 });
  const hero = d.entities[0];
  hero.hp = 10;
  run(d, 3, [{ type: 'attack', targetId: 1 }]);
  expect(hero.hp).toBeGreaterThan(10);
  const p = make(['H...m'], 'necromancer', { prison: 1 }, 'prison');
  p.entities[1].stunT = 0;
  step(p, [{ type: 'skill', x: 4.5, z: 0.5 }]);
  expect(p.entities[1].stunT).toBeGreaterThan(2);
  const b = make(['H'], 'necromancer');
  const n = bonesStat(b).count;
  b.ranks.boneMastery = 3;
  expect(bonesStat(b).count).toBe(n + 1);
});

test('예전 스킬 넷(BASIC)은 트리의 1단계·2단계·궁극기에 있다', () => {
  for (const cls of Object.keys(BASIC) as HeroClass[]) for (const id of BASIC[cls]) expect(TREES[cls].some((t) => t.skills.includes(id))).toBe(true);
  expect(KEYS).toHaveLength(4);
});
