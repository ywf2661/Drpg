import { expect, test } from 'vitest';
import { createWorld, hurt, makeUnique, rollUnique, uniqueOf, type World } from './world';
import { UNIQUES, UNIQUE_LIST, type HeroClass } from './rules';
import { decodeSave, encodeSave } from '../save';
import { smithState } from './blacksmith';

const uOf = (it: { affixes?: Parameters<typeof uniqueOf>[0]['affixes'] }) => uniqueOf({ affixes: it.affixes ?? [] });
const legendsOf = (w: World) => [...w.items, ...w.bag].map((it) => uOf(it)).filter(Boolean);
const CLASSES: HeroClass[] = ['knight', 'wizard', 'ranger', 'necromancer'];

test('3막 땅은 3막 전설만', () => {
  for (let s = 1; s <= 200; s++) {
    const w = createWorld(s, ['H']);
    w.land = 'capital';
    w.cls = CLASSES[s % 4];
    const u = uOf(rollUnique(w, 0, 0, 4))!;
    expect(UNIQUES[u].act3).toBe(true);
    expect([undefined, w.cls]).toContain(UNIQUES[u].cls);
  }
});

test('1·2막 땅에는 3막 전설이 안 나온다', () => {
  for (let s = 1; s <= 200; s++)
    for (const land of ['ruins', 'lake'] as const) {
      const w = createWorld(s, ['H']);
      w.land = land;
      expect(UNIQUES[uOf(rollUnique(w, 0, 0, 4))!].act3).toBeUndefined();
    }
});

const smithKill = (seed: number, cls: HeroClass) => {
  const w = createWorld(seed, ['H.M']);
  w.land = 'capital';
  w.cls = cls;
  const b = w.entities.find((e) => e.kind === 'boss')!;
  Object.assign(b, { skin: 'raid_smith', hp: 1 });
  hurt(w, b, 999, w.entities[0]); // 달구지 않은 칼은 튕긴다(대장장이 상태가 이때 생긴다)
  smithState(w)!.heatT = 8; // 칼을 달궜다
  hurt(w, b, 999, w.entities[0]);
  return legendsOf(w);
};

test('대장장이를 쓰러뜨리면 3막 전설이 반드시 하나', () => {
  for (let s = 1; s <= 40; s++) {
    const got = smithKill(s, CLASSES[s % 4]).filter((u) => UNIQUES[u!].act3);
    expect(got.length).toBe(1);
  }
});

test('대장장이 몫이 절반쯤', () => {
  const pool = UNIQUE_LIST.filter((u) => UNIQUES[u].act3 && (!UNIQUES[u].cls || UNIQUES[u].cls === 'knight'));
  const own = pool.filter((u) => UNIQUES[u].boss === 'smith');
  const expectShare = 0.5 + 0.5 * (own.length / pool.length);
  let n = 0;
  for (let s = 1; s <= 400; s++) if (smithKill(s, 'knight').some((u) => UNIQUES[u!].boss === 'smith')) n++;
  expect(Math.abs(n / 400 - expectShare)).toBeLessThan(0.08);
});

test('직업 무기는 그 직업에게만', () => {
  for (let s = 1; s <= 400; s++) {
    const got = smithKill(s, 'wizard');
    for (const u of ['rack', 'wallBow', 'blackThread'] as const) expect(got).not.toContain(u);
  }
});

test('등불 시민 번호는 저장을 지나도 같다', () => {
  const w = createWorld(7, ['H']);
  const seen = new Set<number>();
  for (let i = 0; i < 60; i++) {
    const it = makeUnique(w, 'lantern', 0, 0, 3);
    expect(it.affixes![0].value).toBeGreaterThanOrEqual(0);
    expect(it.affixes![0].value).toBeLessThanOrEqual(4);
    seen.add(it.affixes![0].value);
  }
  expect(seen.size).toBeGreaterThan(1);
  const it = makeUnique(w, 'lantern', 0, 0, 3);
  const run = { name: '용사', pity: 0, cls: 'knight' as const, floor: 0, potions: 0, gear: { weapon: 1, armor: 1, helm: 3, boots: 1 }, level: 1, xp: 0, gold: 0, ore: 0, hearts: 0, cycle: 1, loop: 1, mods: { weapon: [], armor: [], helm: it.affixes!, boots: [] }, ranks: { cleave: 1 }, points: 0, keys: { cleave: 'cleave' as const, dash: null, shout: null, throw: null }, bag: [{ kind: 'helm' as const, tier: 3, affixes: it.affixes!, x: 0, y: 0 }], autoEquip: false, stats: { time: 0, kills: 0, deaths: 0 }, land: 'camp' as const, from: 'e' as const, stage: 0, marks: 0, news: false, took: false, runes: {}, beat: 0, marksBy: [0, 0, 0, 0], relics: 0, relicMiss: [0, 0, 0, 0], stash: [], act2: 0 };
  const back = decodeSave(encodeSave(run as never))!;
  expect(back).not.toBeNull();
  expect(back.mods.helm[0]).toEqual(it.affixes![0]);
  expect(back.bag[0].affixes[0]).toEqual(it.affixes![0]);
});

// ---- Task 3: 쇳물 갑옷 · 무너진 왕의 예복 ----
import { heroMax, makeEntity } from './core';
import { heroHurt3, tickLegends3 } from './legends3';
import { DT, LEGEND3, REWIND, type Entity, type UniqueId } from './rules';

const put = (w: World, u: UniqueId) => {
  const it = makeUnique(w, u, 0, 0, 4);
  w.gear[it.kind as 'armor'] = 4;
  w.mods[it.kind as 'armor'] = it.affixes!;
};
const OPEN = Array.from({ length: 13 }, (_, z) => (z === 6 ? '......H......' : '.............'));
const near = (w: World, dx: number, dz: number): Entity => {
  const h = w.entities[0];
  const e = Object.assign(makeEntity(w.entities.length, 'minion', h.x + dx, h.z + dz, 1), { hp: 1e6, maxHp: 1e6, target: null, stunT: 1e9 });
  w.entities.push(e);
  return e;
};
const tick3 = (w: World, sec: number) => { for (let i = Math.round(sec / DT); i > 0; i--) tickLegends3(w, w.entities[0]); };

test('쇳물: 최대 체력 50%만큼 맞으면 1초 뒤 3m 안 적에게 무기 피해 ×4, 주인공은 안 다침', () => {
  const w = createWorld(3, OPEN);
  put(w, 'moltenMail');
  const hero = w.entities[0];
  const [a, b] = [near(w, 0, 2.5), near(w, 0, 4.5)];
  heroHurt3(w, hero, heroMax(w) * 0.25);
  expect(w.molten.heat).toBeCloseTo(0.5, 2);
  expect(w.molten.fuse).toBe(0);
  heroHurt3(w, hero, heroMax(w) * 0.25);
  expect(w.molten.fuse).toBeCloseTo(LEGEND3.molten.fuse);
  const hp = hero.hp;
  tick3(w, LEGEND3.molten.fuse - 0.1);
  expect(a.hp).toBe(1e6);
  tick3(w, 0.2);
  expect(a.hp).toBeLessThan(1e6);
  expect(b.hp).toBe(1e6);
  expect(hero.hp).toBe(hp);
  expect(w.molten.heat).toBe(0);
});

test('쇳물: 실제로 맞은 피해(hurt)로 달아오른다, 안 입으면 그대로', () => {
  const w = createWorld(3, OPEN);
  const hero = w.entities[0];
  hurt(w, hero, 20);
  expect(w.molten.heat).toBe(0);
  put(w, 'moltenMail');
  const before = hero.hp;
  hurt(w, hero, 20);
  expect(w.molten.heat).toBeCloseTo((before - hero.hp) / heroMax(w) / LEGEND3.molten.heatFull, 5);
});

test('쇳물: 안 맞으면 초당 5%씩 식는다', () => {
  const w = createWorld(3, OPEN);
  put(w, 'moltenMail');
  w.molten.heat = 0.5;
  tick3(w, 2);
  expect(w.molten.heat).toBeCloseTo(0.4, 2);
});

test('예복: 쓰러질 피해 → 체력 1, 5초 동안 더 맞아도 1, 끝나면 그 체력 그대로, 90초 쿨', () => {
  const w = createWorld(3, OPEN);
  put(w, 'kingRobe');
  const hero = w.entities[0];
  hurt(w, hero, 1e6);
  expect(hero.hp).toBe(1);
  expect(w.robe.t).toBeCloseTo(LEGEND3.robe.hold);
  hurt(w, hero, 1e6);
  expect(hero.hp).toBe(1);
  tick3(w, LEGEND3.robe.hold + 0.1);
  expect(w.robe.t).toBe(0);
  expect(hero.hp).toBe(1);
  hurt(w, hero, 1e6);
  expect(hero.hp).toBe(0); // 쿨 중
});

test('예복이 버티는 동안 흡혈 +20%', () => {
  const w = createWorld(3, OPEN);
  put(w, 'kingRobe');
  w.mods.weapon = [];
  const hero = w.entities[0];
  hurt(w, hero, 1e6);
  const foe = near(w, 0, 1);
  hurt(w, foe, 100, hero);
  expect(hero.hp).toBe(1 + Math.round(100 * LEGEND3.robe.leech));
});

test('빛 고리와 함께: 고리가 먼저, 고리 쿨이면 예복', () => {
  const w = createWorld(3, OPEN);
  put(w, 'kingRobe');
  put(w, 'crackedHalo');
  const hero = w.entities[0];
  w.past = [[hero.x, hero.z, 40]];
  hurt(w, hero, 1e6);
  expect(hero.hp).toBe(40);
  expect(w.robe.t).toBe(0);
  expect(w.haloCd).toBe(REWIND.cd);
  hurt(w, hero, 1e6);
  expect(hero.hp).toBe(1);
  expect(w.robe.t).toBeGreaterThan(0);
});

// ---- Task 4: 성벽 사수의 석궁 · 충성의 깃발 · 베지 못한 칼집 ----
import { planted } from './legends3';
import { shaft } from './ranger';
import { step, useClass } from './world';

test('석궁: 2초 서 있으면 평타 화살이 관통하고 피해 ×1.3, 움직이면 풀린다', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'ranger');
  put(w, 'wallBow');
  const hero = w.entities[0];
  const t = near(w, 0, 4);
  tick3(w, LEGEND3.wallBow.plant - 0.1);
  expect(planted(w)).toBe(false);
  tick3(w, 0.2);
  expect(planted(w)).toBe(true);
  shaft(w, hero, t);
  expect(w.shots.at(-1)!.thru).toBe(true);
  hero.x += 0.5;
  tick3(w, DT);
  expect(planted(w)).toBe(false);
  shaft(w, hero, t);
  expect(w.shots.at(-1)!.thru).toBeUndefined();
});

test('석궁: 관통 화살은 줄지은 적을 다 맞힌다, 피해 ×1.3', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'ranger');
  put(w, 'wallBow');
  w.mods.weapon = w.mods.weapon.filter((a) => a.kind === 'unique' || a.kind === 'tab'); // 굴린 치명 옵션 없이
  const hero = w.entities[0];
  const [a, b] = [near(w, 0, 2), near(w, 0, 4)];
  tick3(w, LEGEND3.wallBow.plant + 0.1);
  shaft(w, hero, a);
  const s = w.shots.at(-1)!;
  for (let i = 0; i < 120 && w.shots.includes(s); i++) step(w, []);
  expect([a.hp < 1e6, b.hp < 1e6]).toEqual([true, true]);
});

test('석궁: 구르기도 움직임이다', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'ranger');
  put(w, 'wallBow');
  tick3(w, LEGEND3.wallBow.plant + 0.1);
  w.entities[0].phase = 'roll';
  tick3(w, DT);
  expect(planted(w)).toBe(false);
});

test('깃발: 적 3마리마다 근위병 유령 하나, 최대 3, 넷째는 가장 오래된 것의 수명을 새로', () => {
  const w = createWorld(3, OPEN);
  put(w, 'loyalFlag');
  const hero = w.entities[0];
  const kill = (n: number) => { for (let i = 0; i < n; i++) { const e = near(w, 0, 2); e.hp = 1; hurt(w, e, 999, hero); } };
  const ghosts = () => w.allies.filter((a) => a.flag);
  kill(2);
  expect(ghosts().length).toBe(0);
  kill(1);
  expect(ghosts().length).toBe(1);
  expect(ghosts()[0].life).toBeCloseTo(LEGEND3.flag.life);
  kill(6);
  expect(ghosts().length).toBe(3);
  ghosts()[0].life = 1;
  kill(3);
  expect(ghosts().length).toBe(3);
  expect(ghosts()[0].life).toBeCloseTo(LEGEND3.flag.life);
});

test('칼집: 공격 안 한 3초 → 다음 공격 피해 ×(1+0.4×3), 쓰면 0', () => {
  const w = createWorld(3, OPEN);
  put(w, 'sheath');
  const hero = w.entities[0];
  const e = near(w, 0, 1);
  tick3(w, 3);
  expect(w.sheath.t).toBeCloseTo(3, 1);
  hero.state = 'attack';
  tick3(w, DT);
  hurt(w, e, 100, hero);
  expect(1e6 - e.hp).toBe(Math.round(100 * (1 + LEGEND3.sheath.perSec * 3)));
  tick3(w, DT);
  e.hp = 1e6;
  hurt(w, e, 100, hero);
  expect(1e6 - e.hp).toBe(100);
});

test('칼집: 5초 넘게 쉬어도 최대 ×3', () => {
  const w = createWorld(3, OPEN);
  put(w, 'sheath');
  const hero = w.entities[0];
  const e = near(w, 0, 1);
  tick3(w, 9);
  hero.state = 'attack';
  tick3(w, DT);
  hurt(w, e, 100, hero);
  expect(1e6 - e.hp).toBe(300);
});

test('칼집: 걷기·구르기는 쌓기를 끊지 않는다', () => {
  const w = createWorld(3, OPEN);
  put(w, 'sheath');
  const hero = w.entities[0];
  hero.state = 'move';
  tick3(w, 1);
  hero.phase = 'roll';
  tick3(w, 1);
  expect(w.sheath.t).toBeCloseTo(2, 1);
});

test('칼집: 여러 적을 맞히는 한 번이면 그 틱 맞은 적 모두에 붙는다', () => {
  const w = createWorld(3, OPEN);
  put(w, 'sheath');
  const hero = w.entities[0];
  const [a, b] = [near(w, 0, 1), near(w, 1, 0)];
  tick3(w, 2);
  hero.state = 'attack';
  tick3(w, DT);
  hurt(w, a, 100, hero);
  hurt(w, b, 100, hero);
  expect([1e6 - a.hp, 1e6 - b.hp]).toEqual([180, 180]);
});

// ---- Task 5: 잔치의 불꽃 지팡이 · 검은 실타래 ----
import { skillHit } from './core';
import { tickCurses } from './necro';

test('불꽃: 스킬로 잡은 적이 0.6초 뒤 2.5m 안에 그 스킬 피해 ×0.5', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'wizard');
  put(w, 'fireworks');
  const [a, b, c] = [near(w, 0, 2), near(w, 0, 4), near(w, 0, 6)];
  a.hp = 1;
  skillHit(w, a, 200);
  expect(w.fireworks.length).toBe(1);
  tick3(w, LEGEND3.fireworks.rise - 0.1);
  expect(b.hp).toBe(1e6);
  tick3(w, 0.2);
  expect(1e6 - b.hp).toBe(Math.round(200 * LEGEND3.fireworks.mult));
  expect(c.hp).toBe(1e6);
  expect(w.fireworks.length).toBe(0);
});

test('불꽃: 평타로 잡은 적은 안 솟는다, 불꽃으로 죽은 적도 안 솟는다', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'wizard');
  put(w, 'fireworks');
  const hero = w.entities[0];
  const a = near(w, 0, 2);
  a.hp = 1;
  hurt(w, a, 50, hero);
  expect(w.fireworks.length).toBe(0);
  const [b, c] = [near(w, 0, 3), near(w, 0, 4)];
  b.hp = 1;
  c.hp = 1;
  skillHit(w, b, 200);
  tick3(w, LEGEND3.fireworks.rise + 0.1);
  expect(c.hp).toBe(0);
  expect(w.fireworks.length).toBe(0);
});

const curseAt = (w: World, x: number, z: number, r: number, t = 10) => w.curses.push({ id: w.nextItem++, x, z, r, t, acc: 0, amp: 0.2, plague: 0 });

test('실타래: 저주 구역에서 죽으면 4m 안 가까운 적 둘 발밑에 반경 1.5m 구역(남은 시간·amp 그대로)', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'necromancer');
  put(w, 'blackThread');
  const hero = w.entities[0];
  const d = near(w, 0, 2);
  const [a, b, c, far] = [near(w, 1, 2), near(w, -1.5, 2), near(w, 0, 5.5), near(w, 0, 7)];
  curseAt(w, d.x, d.z, 0.5, 7);
  d.hp = 1;
  hurt(w, d, 99, hero);
  tickCurses(w, hero);
  const made = w.curses.filter((k) => k.thread);
  expect(made.length).toBe(2);
  for (const e of [a, b]) expect(made.some((k) => Math.hypot(k.x - e.x, k.z - e.z) < 0.01)).toBe(true);
  expect(made.every((k) => k.r === LEGEND3.thread.zoneR && k.amp === 0.2 && Math.abs(k.t - 7) < 0.1)).toBe(true);
  expect(made.some((k) => Math.hypot(k.x - c.x, k.z - c.z) < 0.01 || Math.hypot(k.x - far.x, k.z - far.z) < 0.01)).toBe(false);
  expect(w.threads.length).toBe(2);
});

test('실타래: 옮은 구역에서 죽어도 또 번진다, 한 시체는 한 번만', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'necromancer');
  put(w, 'blackThread');
  const hero = w.entities[0];
  const d = near(w, 0, 2);
  const a = near(w, 0, 4);
  const b = near(w, 0, 6);
  curseAt(w, d.x, d.z, 0.5);
  d.hp = 1;
  hurt(w, d, 99, hero);
  tickCurses(w, hero);
  tickCurses(w, hero);
  expect(w.curses.filter((k) => k.thread).length).toBe(1); // a에게만(b는 4m 밖), 같은 시체로 두 번 안 번진다
  a.hp = 1;
  hurt(w, a, 99, hero);
  tickCurses(w, hero);
  expect(w.curses.some((k) => k.thread && Math.hypot(k.x - b.x, k.z - b.z) < 0.01)).toBe(true);
});

test('실타래: 발밑에 이미 옮은 구역이 있는 적에게는 새로 안 만든다', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'necromancer');
  put(w, 'blackThread');
  const hero = w.entities[0];
  const [d1, d2] = [near(w, 0, 2), near(w, 0.3, 2)];
  const a = near(w, 0, 4);
  curseAt(w, d1.x, d1.z, 1);
  d1.hp = 1;
  d2.hp = 1;
  hurt(w, d1, 99, hero);
  hurt(w, d2, 99, hero);
  tickCurses(w, hero);
  expect(w.curses.filter((k) => k.thread && Math.hypot(k.x - a.x, k.z - a.z) < 0.01).length).toBe(1);
});

test('실타래 없이는 번지지 않는다', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'necromancer');
  const hero = w.entities[0];
  const d = near(w, 0, 2);
  near(w, 0, 4);
  curseAt(w, d.x, d.z, 0.5);
  d.hp = 1;
  hurt(w, d, 99, hero);
  tickCurses(w, hero);
  expect(w.curses.length).toBe(1);
});

// ---- Task 6: 피난민의 등불 ----
import { friends } from './core';
import { POTION } from './rules';

const lit = (seed = 3) => {
  const w = createWorld(seed, OPEN);
  put(w, 'lantern');
  w.entities[0].facing = 0;
  return w;
};
const steps = (w: World, sec: number) => { for (let i = Math.round(sec / DT); i > 0; i--) step(w, []); };

test('등불: 입으면 시민이 주인공 뒤 1.2m에 선다, 벗으면 사라진다', () => {
  const w = lit();
  const hero = w.entities[0];
  steps(w, 1);
  expect(w.lantern).not.toBeNull();
  expect(w.lantern!.skin).toBe(w.mods.helm[0].value);
  expect(Math.hypot(w.lantern!.x - hero.x, w.lantern!.z - (hero.z - LEGEND3.lantern.follow))).toBeLessThan(0.15);
  w.mods.helm = [];
  steps(w, DT);
  expect(w.lantern).toBeNull();
});

test('등불: 5m 안 물약·금화·룬을 하나씩 들고 와 주인공이 줍는다', () => {
  const w = lit();
  const hero = w.entities[0];
  w.items.push({ id: w.nextItem++, x: hero.x + 3, z: hero.z, kind: 'potion', tier: 0 });
  w.items.push({ id: w.nextItem++, x: hero.x - 3, z: hero.z + 2, kind: 'gold', tier: 0, amount: 7 });
  w.items.push({ id: w.nextItem++, x: hero.x, z: hero.z + 4, kind: 'rune', tier: 0, rune: 'gale' });
  const [p, g] = [w.potions, w.gold];
  steps(w, 6);
  expect(w.potions).toBe(p + 1);
  expect(w.gold).toBe(g + 7);
  expect(w.runes.gale).toBe(1);
  expect(w.items.length).toBe(0);
});

test('등불: 장비는 안 줍는다, 물약이 가득이면 물약은 안 줍는다, 5m 밖은 안 간다', () => {
  const w = lit();
  const hero = w.entities[0];
  w.potions = POTION.max;
  const gear = { id: w.nextItem++, x: hero.x + 2, z: hero.z, kind: 'weapon' as const, tier: 1, affixes: [] };
  const pot = { id: w.nextItem++, x: hero.x - 2, z: hero.z, kind: 'potion' as const, tier: 0 };
  const far = { id: w.nextItem++, x: hero.x, z: hero.z + 5.8, kind: 'gold' as const, tier: 0, amount: 3 };
  w.items.push(gear, pot, far);
  steps(w, 4);
  expect([gear.x, pot.x, far.z]).toEqual([hero.x + 2, hero.x - 2, hero.z + 5.8]);
});

test('등불: 적의 대상이 아니고 맞지 않는다', () => {
  const w = lit();
  steps(w, 0.5);
  expect(friends(w).length).toBe(1);
  expect(w.entities.length).toBe(1);
});

test('등불: 10m 넘게 떨어지면 주인공 곁에 나타난다', () => {
  const w = lit();
  const hero = w.entities[0];
  steps(w, 0.5);
  hero.x -= 5.5;
  hero.z += 5.5; // 7.8m
  w.lantern!.x += 4;
  steps(w, DT);
  expect(Math.hypot(w.lantern!.x - hero.x, w.lantern!.z - hero.z)).toBeLessThan(LEGEND3.lantern.follow + 0.2);
});

import { raise } from './necro';
test('깃발 유령은 강령술사 해골 수에 세지 않는다(해골을 불러도 안 밀려난다)', () => {
  const w = createWorld(3, OPEN);
  useClass(w, 'necromancer');
  put(w, 'loyalFlag');
  w.ranks.bones = 1;
  const hero = w.entities[0];
  for (let i = 0; i < 9; i++) { const e = near(w, 0, 2); e.hp = 1; hurt(w, e, 999, hero); }
  expect(w.allies.filter((a) => a.flag).length).toBe(3);
  raise(w, hero.x, hero.z, 10);
  expect(w.allies.filter((a) => a.flag).length).toBe(3);
});
