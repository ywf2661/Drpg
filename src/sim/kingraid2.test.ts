// 2회차 국왕(kingraid2.ts): 검은 해일(틈으로 피한다), 빛 2단계(kinglight.ts)
import { expect, test } from 'vitest';
import { createWorld, hurt, step, type World } from './world';
import { generateOutskirts } from './capitalmap';
import { kingState } from './kingraid';
import { royal2, ROYAL2 } from './kingraid2';
import { spawnNear } from './gimmicks';
import { KLIGHT, lightKing } from './kinglight';
import { startField } from './flight';

const field = (route?: 'light' | 'plague') => {
  const w = createWorld(7, generateOutskirts());
  Object.assign(w, { land: 'outskirts', loop: 2, route, plague: 0 });
  const hero = w.entities[0];
  Object.assign(hero, { x: 30, z: 26, maxHp: 1e9, hp: 1e9 });
  const king = spawnNear(w, 'boss', 30, 18.5, 0.01, -1, 'raid_king')!;
  king.facing = 0;
  step(w, []);
  const two = royal2(w)!;
  two.cd = { tide: 99 }; // 시험할 패턴만 연다
  return { w, hero, king, s: kingState(w)!, two };
};
const until = (w: World, ok: () => boolean, sec = 5) => { for (let i = 0; i < sec * 60 && !ok(); i++) step(w, []); };
const quiet = (w: World) => Object.assign(kingState(w)!, { rest: 0, phase: 'idle', t: 0 });

test('2회차 국왕: 들판에 쓰러진 행렬 사람들', () => {
  const { two } = field();
  expect(two.folk.length).toBe(ROYAL2.folk.n);
  expect(two.folk.every((f) => f.state === 'down')).toBe(true);
});
test('쓰러진 행렬 사람: 막힌 자리가 있어도 둘이 같은 자리에 겹치지 않는다', () => {
  const w = createWorld(7, generateOutskirts());
  Object.assign(w, { land: 'outskirts', loop: 2, plague: 0 });
  Object.assign(w.entities[0], { x: 22, z: 20.3, maxHp: 1e9, hp: 1e9 });
  spawnNear(w, 'boss', 18, 20.3, 0.01, -1, 'raid_king');
  step(w, []);
  const { folk } = royal2(w)!;
  for (const f of folk) expect(folk.filter((g) => Math.hypot(g.x - f.x, g.z - f.z) < 1).length).toBe(1);
});
test('국왕이 쓰러지면 밀려오던 해일과 걸린 느려짐도 거둬진다', () => {
  const { w, king, s, two } = field('light');
  two.cd.tide = 0;
  quiet(w);
  until(w, () => two.tides.length > 0);
  expect(two.tides.length).toBeGreaterThan(0);
  s.slowT = 3;
  startField(w, true);
  Object.assign(w.flight!, { phase: 'king', t: 0 });
  Object.assign(king, { hp: 0, state: 'dead' });
  step(w, []);
  expect(w.flight!.phase).toBe('end');
  expect([two.tides.length, s.slowT]).toEqual([0, 0]);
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

test('빛 2단계: 왕의 역병도 검은 해일을 쓴다(손아귀는 없다)', () => {
  const { w, king } = field('light');
  king.hp = Math.floor(king.maxHp * 0.49);
  const two = royal2(w)!;
  step(w, []);
  two.cd.tide = 0;
  let tide = false;
  for (let i = 0; i < 60 * 30 && !tide; i++) step(w, []), (tide = two.tides.length > 0), (kingState(w)!.events.length = 0);
  expect(tide).toBe(true);
  expect('grab' in two).toBe(false);
});
