import { expect, test } from 'vitest';
import { createWorld, hurt, makeUnique, rollUnique, uniqueOf, type World } from './world';
import { UNIQUES, UNIQUE_LIST, type HeroClass } from './rules';
import { decodeSave, encodeSave } from '../save';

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
  const run = { name: '용사', pity: 0, cls: 'knight' as const, floor: 0, potions: 0, gear: { weapon: 1, armor: 1, helm: 3, boots: 1 }, level: 1, xp: 0, gold: 0, ore: 0, hearts: 0, cycle: 1, mods: { weapon: [], armor: [], helm: it.affixes!, boots: [] }, ranks: { cleave: 1 }, points: 0, keys: { cleave: 'cleave' as const, dash: null, shout: null, throw: null }, bag: [{ kind: 'helm' as const, tier: 3, affixes: it.affixes!, x: 0, y: 0 }], autoEquip: false, stats: { time: 0, kills: 0, deaths: 0 }, land: 'camp' as const, from: 'e' as const, stage: 0, marks: 0, news: false, took: false, runes: {}, beat: 0, marksBy: [0, 0, 0, 0], relics: 0, relicMiss: [0, 0, 0, 0], stash: [], act2: 0 };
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
