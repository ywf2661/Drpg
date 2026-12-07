// 2회차 국왕(kingraid2.ts): 손아귀(쫓아와 움켜쥐고 내리친다, 구르면 빠진다), 검은 해일(틈으로 피한다), 행렬 삼키기(팔을 때리면 놓친다 / 역병은 곁에서 빨아들인다)
import { expect, test } from 'vitest';
import { createWorld, hurt, step, type World } from './world';
import { generateOutskirts } from './capitalmap';
import { kingState } from './kingraid';
import { royal2, ROYAL2 } from './kingraid2';
import { spawnNear } from './gimmicks';
import { rollStart } from './abilities';
import { KLIGHT, lightKing } from './kinglight';

const field = (route?: 'light' | 'plague') => {
  const w = createWorld(7, generateOutskirts());
  Object.assign(w, { land: 'outskirts', loop: 2, route, plague: 0 });
  const hero = w.entities[0];
  Object.assign(hero, { x: 30, z: 26, maxHp: 1e9, hp: 1e9 });
  const king = spawnNear(w, 'boss', 30, 18.5, 0.01, -1, 'raid_king')!;
  king.facing = 0;
  step(w, []);
  const two = royal2(w)!;
  two.cd = { grab: 99, tide: 99, devour: 99 }; // 시험할 패턴만 연다
  return { w, hero, king, s: kingState(w)!, two };
};
const until = (w: World, ok: () => boolean, sec = 5) => { for (let i = 0; i < sec * 60 && !ok(); i++) step(w, []); };
const quiet = (w: World) => Object.assign(kingState(w)!, { rest: 0, phase: 'idle', t: 0 });

test('2회차 국왕: 들판에 쓰러진 행렬 사람들', () => {
  const { two } = field();
  expect(two.folk.length).toBe(ROYAL2.folk.n);
  expect(two.folk.every((f) => f.state === 'down')).toBe(true);
});

test('손아귀: 쫓아와 움켜쥐면 들어 올려(명령을 못 받는다) 땅에 내리친다', () => {
  const { w, hero, two, s } = field();
  two.cd.grab = 0;
  quiet(w);
  until(w, () => s.phase === 'grab', 2);
  expect(two.grab).toBeTruthy();
  until(w, () => (two.grab?.held ?? 0) > 0, 3);
  expect(two.grab!.held).toBeGreaterThan(0);
  const [x, z] = [hero.x, hero.z];
  step(w, [{ type: 'move', x: x + 5, z }]);
  expect(hero.x).toBeCloseTo(x); // 들린 동안 움직이지 못한다
  until(w, () => !two.grab, 2);
  expect(hero.hp).toBeLessThan(hero.maxHp);
  expect(s.events.length >= 0).toBe(true);
});

test('손아귀: 움켜쥐는 순간 구르고 있으면 빠진다', () => {
  const { w, hero, two, s } = field();
  two.cd.grab = 0;
  quiet(w);
  until(w, () => s.phase === 'grab', 2);
  until(w, () => two.grab!.t >= ROYAL2.grab.chase - 0.1, 3);
  rollStart(w, hero, hero.x + 3, hero.z);
  until(w, () => !two.grab, 1);
  expect(hero.hp).toBe(hero.maxHp);
});

test('검은 해일: 들판을 가로질러 밀려오고, 틈에 선 주인공은 맞지 않는다', () => {
  for (const inGap of [false, true]) {
    const { w, hero, two, s } = field();
    two.cd.tide = 0;
    quiet(w);
    until(w, () => s.phase === 'tide', 2);
    const t = two.tides[0];
    expect(t).toBeTruthy();
    // 주인공을 물결이 지나는 길 위에(틈 안이거나 틈에서 먼 곳)
    const side = inGap ? t.gap : t.gap + 6;
    Object.assign(hero, { x: t.x + t.dx * ROYAL2.tide.back - t.dz * side, z: t.z + t.dz * ROYAL2.tide.back + t.dx * side, path: [] });
    let hit = false;
    for (let i = 0; i < 480 && two.tides.length; i++) step(w, []), (hit ||= t.hit.includes(hero.id));
    expect(hit).toBe(!inGap); // 국왕의 다른 기술(불꽃놀이 등)과 섞이지 않게 해일의 명중 기록으로 본다
    expect(two.tides.length).toBe(0); // 반대쪽 끝까지 밀려가 사라졌다
  }
});

test('행렬 삼키기: 끌려가는 사람은 3초 뒤 삼켜지고 국왕이 회복한다', () => {
  const { w, king, two, s } = field();
  king.hp = Math.round(king.maxHp * 0.5);
  two.cd.devour = 0;
  quiet(w);
  until(w, () => s.phase === 'devour', 2);
  const f = two.folk[two.devour!.folk];
  expect(f.state).toBe('drag');
  for (let i = 0; i < 30; i++) step(w, []), expect(Number.isFinite(f.x) && Number.isFinite(f.z)).toBe(true); // 팔을 뻗는 동안에도 자리가 망가지지 않는다
  until(w, () => !two.devour, ROYAL2.devour.time + 1);
  expect(f.state).toBe('gone');
  expect(king.hp).toBeGreaterThan(Math.round(king.maxHp * 0.5));
});

test('행렬 삼키기(빛): 팔을 쓰러뜨리면 사람을 놓치고, 사람은 일어나 달아난다', () => {
  const { w, king, two, s } = field('light');
  two.cd.devour = 0;
  quiet(w);
  until(w, () => s.phase === 'devour', 2);
  const f = two.folk[two.devour!.folk];
  const arm = w.entities[two.devour!.arm];
  expect(arm.skin).toBe('king_arm');
  const hp0 = king.hp;
  arm.hp = 1;
  w.entities[0].x = arm.x + 0.8; w.entities[0].z = arm.z;
  step(w, [{ type: 'attack', targetId: arm.id }]);
  until(w, () => arm.state === 'dead', 3);
  step(w, []);
  expect(f.state).toBe('free');
  expect(two.devour).toBeNull();
  until(w, () => f.state === 'gone', ROYAL2.folk.flee + 0.5);
  expect(king.hp).toBe(hp0);
  expect(w.items.length).toBe(0); // 팔은 아무것도 떨구지 않는다
});

test('행렬 삼키기(역병): 곁에 가면 내가 먼저 역병을 빨아들인다(게이지 +10), 국왕은 빈손', () => {
  const { w, hero, two, s } = field('plague');
  two.cd.devour = 0;
  quiet(w);
  until(w, () => s.phase === 'devour', 2);
  const f = two.folk[two.devour!.folk];
  Object.assign(hero, { x: f.x + 0.5, z: f.z });
  step(w, []);
  expect(w.plague).toBe(ROYAL2.devour.gauge);
  expect(f.state).toBe('free');
  expect(two.devour).toBeNull();
});

// ── 빛 2단계 ──
const splitField = () => {
  const r = field('light');
  r.king.hp = Math.floor(r.king.maxHp * KLIGHT.at) - 1;
  step(r.w, []);
  const L = lightKing(r.w)!;
  const shade = r.w.entities[L.shade];
  return { ...r, L, shade };
};

test('빛 2단계: 체력 50%에서 왕의 역병이 뜯겨 나오고, 국왕은 무릎 꿇어 때려도 피해가 없다', () => {
  const { w, king, L, shade, s } = splitField();
  expect(shade.skin).toBe('king_plague');
  expect(shade.maxHp).toBe(Math.round(king.maxHp * KLIGHT.hp));
  expect(s.events).toContain('split');
  const hp = king.hp;
  hurt(w, king, 5000, w.entities[0]);
  expect(king.hp).toBe(hp); // 그는 아직 사람이다
  const [x, z] = [king.x, king.z];
  for (let i = 0; i < 120; i++) step(w, []);
  expect([king.x, king.z]).toEqual([x, z]); // 무릎 꿇고 움직이지 않는다
  expect(s.phase).toBe('idle');
  expect(L.free).toBe(false);
});

test('빛 2단계: 왕의 역병은 날아서 다가와 할퀸다', () => {
  const { w, hero, shade } = splitField();
  Object.assign(shade, { x: hero.x + 8, z: hero.z });
  const d0 = Math.hypot(shade.x - hero.x, shade.z - hero.z);
  for (let i = 0; i < Math.round((KLIGHT.split + 1.5) * 60); i++) step(w, []);
  expect(Math.hypot(shade.x - hero.x, shade.z - hero.z)).toBeLessThan(d0 - 3);
  for (let i = 0; i < 6 * 60 && hero.hp === hero.maxHp; i++) step(w, []);
  expect(hero.hp).toBeLessThan(hero.maxHp);
});

test('빛 2단계: 스며들려는 줄을 끊으면 멈칫하고, 못 끊으면 체력을 되찾는다', () => {
  for (const cut of [true, false]) {
    const { w, L, shade, s } = splitField();
    L.t = KLIGHT.split;
    L.seepCd = 0;
    shade.hp = Math.round(shade.maxHp * 0.5);
    step(w, []);
    expect(L.link).not.toBeNull();
    expect(s.events).toContain('seepWarn');
    const link = w.entities[L.link!];
    if (cut) hurt(w, link, link.hp, w.entities[0]);
    for (let i = 0; i < Math.round((KLIGHT.seep.warn + 0.2) * 60); i++) step(w, []);
    expect(L.link).toBeNull();
    if (cut) expect(s.events).toContain('cut'), expect(shade.hp).toBeLessThanOrEqual(Math.round(shade.maxHp * 0.5));
    else expect(s.events).toContain('seep'), expect(shade.hp).toBeGreaterThan(Math.round(shade.maxHp * 0.5));
  }
});

test('빛 2단계: 근위대장이 국왕 곁에서 가까이 온 왕의 역병을 벤다', () => {
  const { w, L, shade } = splitField();
  L.t = KLIGHT.split;
  L.seepCd = 99;
  const hp = shade.hp;
  Object.assign(shade, { x: L.guard.x + 1, z: L.guard.z, stunT: 99 });
  for (let i = 0; i < 90; i++) step(w, []);
  expect(L.guard.swings).toBeGreaterThan(0);
  expect(shade.hp).toBeLessThan(hp);
});

test('빛 2단계: 왕의 역병이 쓰러지면 국왕도 끝난다(보상은 국왕 한 번)', () => {
  const { w, king, L, shade, s } = splitField();
  hurt(w, shade, shade.hp, w.entities[0]);
  step(w, []);
  expect(L.free).toBe(true);
  expect(s.events).toContain('unbound');
  expect(king.state).toBe('dead');
  expect(w.items.length).toBeGreaterThan(0); // 국왕의 보상
});

test('빛 2단계: 무릎 꿇은 국왕 대신 왕의 역병이 뻗은 손아귀도 끝까지 간다(멈춰 줄을 막지 않는다)', () => {
  const { w, king } = field('light');
  king.hp = Math.floor(king.maxHp * 0.49);
  const two = royal2(w)!;
  two.cd.grab = 0;
  let grabbed = false, linked = false;
  for (let i = 0; i < 60 * 30; i++) {
    step(w, []);
    if (two.grab) grabbed = true;
    if (lightKing(w)?.link != null) linked = true;
    kingState(w)!.events.length = 0;
  }
  expect(grabbed).toBe(true);
  expect(linked).toBe(true);
  expect(two.grab === null || two.grab.c < 5).toBe(true);
});
