import { expect, test } from 'vitest';
import { roll } from './core';
import { attackInterval, createWorld, DT, hurt, makeUnique, rollUnique, step, uniqueOf, useClass, worldTurn, type World } from './world';
import { HIT_AT, TELL, UNIQUES, type HeroClass, type UniqueId } from './rules';
import { TIME, TIME_LIST } from './timelegends';

const run = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) step(w, []);
};
const uOf = (it: { affixes?: Parameters<typeof uniqueOf>[0]['affixes'] }) => uniqueOf({ affixes: it.affixes ?? [] });
const CLASSES: HeroClass[] = ['knight', 'wizard', 'ranger', 'necromancer'];
const wield = (w: World, u: UniqueId) => (w.mods[UNIQUES[u].slot] = makeUnique(w, u, 0, 0, 4).affixes!);

// 지역 보스를 쓰러뜨려 나온 전설(전설 확정 판)
function bossLegend(seed: number, cls: HeroClass, loop: number) {
  const w = createWorld(seed, ['H.M']);
  Object.assign(w, { land: 'field', cls, loop, sureLegend: true });
  const b = w.entities.find((e) => e.kind === 'boss')!;
  b.hp = 1;
  hurt(w, b, 999, w.entities[0]);
  return [...w.items, ...w.bag].map(uOf).filter((u) => u && UNIQUES[u].time);
}

test('시간 전설: 1회차 보스·2회차라도 정예·상자 굴림엔 없다. 2회차 보스는 가끔, 지금 직업 것만', () => {
  let seen = 0;
  for (let s = 1; s <= 300; s++) {
    const cls = CLASSES[s % 4];
    expect(bossLegend(s, cls, 1)).toEqual([]);
    const got = bossLegend(s, cls, 2);
    seen += got.length;
    for (const u of got) expect([undefined, cls]).toContain(UNIQUES[u!].cls);
    const w = createWorld(s, ['H']);
    Object.assign(w, { land: 'field', cls, loop: 2 });
    expect(UNIQUES[uOf(rollUnique(w, 0, 0, 4))!].time).toBeUndefined();
  }
  // 직업 무기만 있는 지금은 기사·마법사 판의 TIME.mix 정도
  expect(seen).toBeGreaterThan(300 * 0.5 * TIME.mix * 0.5);
  expect(TIME_LIST).toContain('momentBlade');
});

// 기사, 찰나의 검. 적은 체력을 크게·기절
function knight(map: string[]) {
  const w = createWorld(1, map);
  useClass(w, 'knight');
  Object.assign(w, { res: 999, level: 30 });
  wield(w, 'momentBlade');
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e6, maxHp: 1e6, stunT: 30 });
  return w;
}
const lost = (w: World) => w.entities.slice(1).map((e) => 1e6 - e.hp);

test('찰나의 검: 1초 뒤 쓴 자리에서 잔상이 같은 스킬을 절반 위력으로', () => {
  const w = knight(['.m.', '.H.', '...']);
  const foe = w.entities[1];
  step(w, [{ type: 'skill', x: foe.x, z: foe.z }]);
  run(w, 0.5);
  const first = lost(w)[0];
  expect(first).toBeGreaterThan(0);
  expect(w.ghosts.some((g) => g.kind === 'moment')).toBe(true);
  run(w, 0.8);
  const echo = lost(w)[0] - first;
  expect(echo).toBeGreaterThan(first * 0.2);
  expect(echo).toBeLessThan(first * 0.9);
  run(w, 1);
  expect(w.ghosts.length).toBe(0);
});

test('찰나의 검: 그사이 자리를 옮겨도 잔상은 옛 자리에서 휘두른다', () => {
  const w = knight(['.m.......', '.H.......', '.........']);
  const [hero, foe] = [w.entities[0], w.entities[1]];
  step(w, [{ type: 'skill', x: foe.x, z: foe.z }]);
  run(w, 0.4);
  const first = lost(w)[0];
  Object.assign(hero, { x: 7.5, z: 2.5 }); // 멀리 옮긴다
  run(w, 0.9);
  expect(lost(w)[0]).toBeGreaterThan(first);
});

test('찰나의 검: 돌진은 잔상도 옛 자리에서 같은 길로 달린다', () => {
  const w = knight(['H..m....']);
  const foe = w.entities[1];
  step(w, [{ type: 'dash', x: foe.x, z: foe.z }]);
  run(w, 0.5);
  const first = lost(w)[0];
  expect(first).toBeGreaterThan(0);
  run(w, 0.8);
  expect(lost(w)[0]).toBeGreaterThan(first);
});

test('찰나의 검: 잔상이 쓰는 스킬에 주인공은 맞지 않는다', () => {
  for (const [type, map] of [['skill', ['.m.', '.H.', '...']], ['dash', ['H..m....']], ['throw', ['H..m....']]] as const) {
    const w = knight([...map]);
    const [hero, foe] = [w.entities[0], w.entities[1]];
    Object.assign(hero, { hp: 1e6, maxHp: 1e6 });
    step(w, [{ type, x: foe.x, z: foe.z }]);
    run(w, 2);
    expect(hero.hp, type).toBe(1e6);
  }
});

// 마법사, 태엽이 풀린 지팡이
function wizard() {
  const w = createWorld(1, ['H......m']);
  useClass(w, 'wizard');
  Object.assign(w, { level: 30 });
  wield(w, 'windStaff');
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e6, maxHp: 1e6, stunT: 30 });
  step(w, []);
  return w;
}

test('태엽이 풀린 지팡이: 끼면 「폭주하는 시간」이 빈 칸에(포인트 없이), 벗으면 사라진다', () => {
  const w = createWorld(1, ['H']);
  useClass(w, 'wizard');
  w.keys.throw = null;
  wield(w, 'windStaff');
  step(w, []);
  expect(w.keys.throw).toBe('runaway');
  w.mods.weapon = [];
  step(w, []);
  expect(w.keys.throw ?? null).toBeNull();
});

test('폭주하는 시간: 4초 동안 대기·마력 없이, 다른 칸의 대기는 멈춘다. 끝나면 2초 반동', () => {
  const w = wizard();
  w.keys.throw = 'runaway';
  w.shoutCd = 3;
  step(w, [{ type: 'throw' }]);
  expect(w.clock?.run).toBeGreaterThan(0);
  expect(w.throwCd).toBe(TIME.run.cd);
  const [mana, held] = [w.res, w.shoutCd];
  const shots = () => w.shots.length;
  step(w, [{ type: 'skill' }]);
  run(w, 0.3);
  step(w, [{ type: 'skill' }]);
  expect(shots()).toBeGreaterThanOrEqual(2);
  expect(w.skillCd).toBe(0);
  expect(w.res).toBeGreaterThanOrEqual(mana);
  expect(w.shoutCd).toBe(held); // 멈춰 있다
  expect(w.throwCd).toBeLessThan(TIME.run.cd); // 폭주 칸 자신은 돈다
  run(w, TIME.run.time);
  expect(w.clock?.recoil).toBeGreaterThan(0);
  w.res = 999;
  step(w, [{ type: 'skill' }]);
  expect(w.skillCd).toBe(0); // 반동: 나가지 않는다
  run(w, TIME.run.recoil);
  expect(w.clock).toBeUndefined();
  step(w, [{ type: 'skill' }]);
  expect(w.skillCd).toBeGreaterThan(0);
  expect(w.shoutCd).toBeLessThan(held);
});

// 궁수, 멈춘 순간: 화살 한 발을 손으로 쏜다(주인공 자리에서 동쪽으로)
function ranger() {
  const w = createWorld(1, ['H..........m']);
  useClass(w, 'ranger');
  wield(w, 'stillBow');
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e6, maxHp: 1e6, stunT: 30 });
  return w;
}
const shoot = (w: World) => {
  const h = w.entities[0];
  w.shots.push({ id: w.nextItem++, x: h.x, z: h.z, dx: 1, dz: 0, dmg: 10, left: 9, kind: 'shaft' });
};
const heldN = (w: World) => w.shots.filter((s) => s.held !== undefined).length;

test('멈춘 순간: 화살이 조금 날아가다 멈추고, 세 번째로 쏘면 한꺼번에 날아간다', () => {
  const w = ranger();
  const x0 = w.entities[0].x;
  shoot(w);
  shoot(w); // 같은 틱에 쏜 둘 = 한 묶음
  run(w, 0.5);
  expect(heldN(w)).toBe(2);
  for (const s of w.shots) expect(s.x - x0).toBeLessThan(TIME.still.out + 0.3);
  run(w, 1); // 오래 멈춰 있어도 그대로
  expect(heldN(w)).toBe(2);
  shoot(w);
  run(w, 0.3);
  expect(heldN(w)).toBe(3);
  shoot(w);
  run(w, 0.3);
  expect(heldN(w)).toBe(0);
  expect(Math.max(...w.shots.map((s) => s.x - x0))).toBeGreaterThan(2);
});

test('멈춘 순간: 구르는 순간 날아가고, 너무 오래 멈춰 있으면 저절로 날아간다', () => {
  const w = ranger();
  shoot(w);
  run(w, 0.3);
  expect(heldN(w)).toBe(1);
  step(w, [{ type: 'roll', x: 0.5, z: 3 }]);
  expect(heldN(w)).toBe(0);
  const v = ranger();
  shoot(v);
  run(v, TIME.still.max + 0.2);
  expect(heldN(v)).toBe(0);
});

test('시간을 먹는 낫: 소환수가 10초마다 커지고 세진다. 고대 해골은 20초 뒤 무너지며 둘레를 친다', () => {
  const w = createWorld(1, ['H....', '.....', '.....', '.....', '....m']);
  useClass(w, 'necromancer');
  Object.assign(w, { res: 999, level: 30 });
  wield(w, 'timeScythe');
  const foe = w.entities[1];
  Object.assign(foe, { hp: 1e6, maxHp: 1e6, stunT: 999 });
  step(w, [{ type: 'skill' }]);
  const a = w.allies[0];
  const [hp0, mult0] = [a.maxHp, a.mult];
  run(w, TIME.scythe.every + 0.1);
  expect(a.stage).toBe(1);
  expect(a.maxHp).toBeGreaterThan(hp0);
  expect(a.mult).toBeCloseTo(mult0 * TIME.scythe.mult);
  run(w, TIME.scythe.every);
  expect(a.stage).toBe(2);
  run(w, TIME.scythe.last - 0.3);
  expect(w.allies).toContain(a);
  const before = foe.hp;
  const near = Math.hypot(a.x - foe.x, a.z - foe.z) <= TIME.scythe.r;
  run(w, 0.5);
  expect(w.allies).not.toContain(a);
  expect(near).toBe(true); // 해골은 적 곁에서 싸우다 무너진다
  expect(before - foe.hp).toBeGreaterThan(a.mult * 10);
});

// 멈칫하는 시계: 고블린(m)이 주인공을 노려 휘두르는 중
function hitchWorld(left: number) {
  const w = createWorld(1, ['H.m......']);
  wield(w, 'hitchClock');
  const [hero, foe] = [w.entities[0], w.entities[1]];
  Object.assign(foe, { x: hero.x + 1, state: 'attack', target: 0, attackT: (TELL[foe.kind] ?? attackInterval(w, foe) * HIT_AT) - left });
  return w;
}

test('멈칫하는 시계: 맞기 직전(0.3초 안)에 구르면 둘레 시간이 2초 동안 느려진다. 일찍 구르면 아무 일 없다', () => {
  const w = hitchWorld(0.15);
  step(w, [{ type: 'roll', x: 0.5, z: 5 }]);
  expect(w.stall).toBeGreaterThan(TIME.stall.time - 0.1);
  const early = hitchWorld(0.8);
  step(early, [{ type: 'roll', x: 0.5, z: 5 }]);
  expect(early.stall ?? 0).toBe(0);
  const plain = createWorld(1, ['H.m......']); // 시계가 없으면
  Object.assign(plain.entities[1], { x: plain.entities[0].x + 1, state: 'attack', target: 0, attackT: 0 });
  step(plain, [{ type: 'roll', x: 0.5, z: 5 }]);
  expect(plain.stall ?? 0).toBe(0);
  // 느려진 동안 세상 틱은 0.4배쯤만 돈다(주인공은 제 속도)
  let turns = 0;
  for (let i = 0; i < 60; i++) if (worldTurn(w)) turns++;
  expect(turns).toBeGreaterThan(60 * TIME.stall.scale - 3);
  expect(turns).toBeLessThan(60 * TIME.stall.scale + 3);
  run(w, TIME.stall.time);
  expect(w.stall).toBe(0);
});

test('멈칫하는 시계: 발밑 예고 구역이 곧 터질 때도', () => {
  const w = createWorld(1, ['H......']);
  wield(w, 'hitchClock');
  const h = w.entities[0];
  w.zones.push({ id: 99, x: h.x, z: h.z, r: 1.5, t: 0.2, total: 1, dmg: 10, owner: 5 });
  step(w, [{ type: 'roll', x: 6, z: 0.5 }]);
  expect(w.stall).toBeGreaterThan(0);
});

test('거꾸로 흐르는 모래: 받은 피해가 2초에 걸쳐 깎인다. 그사이 때리면 되감긴다', () => {
  const sand = () => {
    const w = createWorld(1, ['H.m']);
    wield(w, 'sandHelm');
    const h = w.entities[0];
    Object.assign(w.entities[1], { hp: 1e6, maxHp: 1e6, stunT: 30 });
    h.hp = h.maxHp = 1000;
    return w;
  };
  const w = sand();
  const h = w.entities[0];
  hurt(w, h, 300, w.entities[1]);
  const took = 1000 - h.hp;
  expect(took).toBe(0);
  run(w, TIME.sand.time / 2);
  const half = 1000 - h.hp;
  expect(half).toBeGreaterThan(0);
  run(w, TIME.sand.time / 2 + 0.1);
  const all = 1000 - h.hp;
  expect(all).toBeGreaterThan(half * 1.6);
  expect(w.sandfall).toBeUndefined();
  // 흘러내리는 동안 세 번 때린다
  const v = sand();
  const vh = v.entities[0];
  hurt(v, vh, 300, v.entities[1]);
  for (let i = 0; i < 3; i++) {
    run(v, 0.2);
    hurt(v, v.entities[1], 10, vh);
  }
  run(v, TIME.sand.time + 0.2);
  expect(1000 - vh.hp).toBeLessThan(all * 0.6);
});

test('떨어지는 모래시계: 8초 동안 주는 피해 +40%, 다 떨어지면 받는 피해 +20%, 쓰러뜨리면 다시 뒤집힌다', () => {
  const make = (worn: boolean) => {
    const w = createWorld(1, ['H.m', '...', 'm..']);
    if (worn) wield(w, 'fallingGlass');
    w.entities[0].hp = w.entities[0].maxHp = 10000;
    step(w, []);
    return w;
  };
  const [w, plain] = [make(true), make(false)];
  expect(w.glass!.t).toBeGreaterThan(TIME.glass.time - 0.1);
  const avg = (v: World) => {
    let n = 0;
    for (let i = 0; i < 400; i++) n += roll(v, v.entities[0]);
    return n / 400;
  };
  expect(avg(w) / avg(plain)).toBeCloseTo(1 + TIME.glass.dmg, 1);
  run(w, TIME.glass.time);
  expect(w.glass!.t).toBe(0);
  const [h, ph] = [w.entities[0], plain.entities[0]];
  hurt(w, h, 500, w.entities[1]);
  hurt(plain, ph, 500, plain.entities[1]);
  expect(10000 - h.hp).toBeGreaterThan((10000 - ph.hp) * 1.1);
  hurt(w, w.entities[2], 1e9, h); // 쓰러뜨리면 다시 가득
  expect(w.glass!.t).toBe(TIME.glass.time);
  expect(w.glass!.flips).toBe(1);
});

test('다른 시간의 메아리: 스킬을 쓰면 가끔 다른 직업 잔상이 그 직업 스킬을 함께 쓴다', () => {
  let seen = 0;
  const kinds = new Set<string>();
  for (let s = 1; s <= 120; s++) {
    const w = createWorld(s, ['.....m', 'H.....', '.....m']);
    useClass(w, 'knight');
    Object.assign(w, { res: 999 });
    wield(w, 'otherEcho');
    for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e6, maxHp: 1e6, stunT: 30 });
    step(w, [{ type: 'shout' }]);
    const g = w.ghosts.find((g) => g.kind === 'echo');
    if (!g) continue;
    seen++;
    expect(g.cls).not.toBe('knight');
    kinds.add(g.cls!);
    run(w, 0.1);
    expect(g.queue.length).toBe(0); // 바로 썼다
  }
  expect(seen).toBeGreaterThan(120 * TIME.echo.p * 0.5);
  expect(seen).toBeLessThan(120 * TIME.echo.p * 1.8);
  expect(kinds.size).toBe(3);
});
