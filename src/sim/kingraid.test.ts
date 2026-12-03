// 3막 국왕(kingraid.ts): 채찍 둘은 몸 가까이를 못 치고, 가슴팍만 제 피해, 가까이서 맞으면 울부짖어 밀쳐내고 느리게 하고 소환물을 죽인다, 광폭화 주먹, 불꽃놀이.
// 들판 흐름(flight.ts): 따라잡고 잠시 뒤 국왕이 변하고(레터박스) 레이드 보스가 되며, 쓰러뜨리면 end
import { expect, test } from 'vitest';
import { createWorld, hurt, moveSpeed, step, type Ally, type World } from './world';
import { generateOutskirts } from './capitalmap';
import { kingState, ROYAL } from './kingraid';
import { spawnNear } from './gimmicks';
import { FLIGHT, flightCine, flightSpots, startField, turnKing } from './flight';

const field = () => {
  const w = createWorld(7, generateOutskirts());
  w.land = 'outskirts';
  const hero = w.entities[0];
  Object.assign(hero, { x: 30, z: 26, maxHp: 1e9, hp: 1e9 });
  const king = spawnNear(w, 'boss', 30, 18.5, 0.01, -1, 'raid_king')!;
  king.facing = 0; // 앞 = +z(주인공 쪽)
  step(w, []);
  return { w, hero, king, s: kingState(w)! };
};
// 주인공을 국왕 앞 d m, 옆 side m에 세운다
const put = (w: World, d: number, side = 0) => { const [k, h] = [w.entities.find((e) => e.skin === 'raid_king')!, w.entities[0]]; Object.assign(h, { x: k.x + side, z: k.z + d, path: [], state: 'idle' }); };
const until = (w: World, ok: () => boolean, sec = 5) => { for (let i = 0; i < sec * 60 && !ok(); i++) step(w, []); };

test('가로 채찍: 앞쪽 큰 부채꼴을 치지만 몸 가까이(r0 안)는 닿지 않는다', () => {
  for (const [d, hit] of [[6, true], [1.6, false]] as const) {
    const { w, hero, king, s } = field();
    put(w, d);
    Object.assign(s, { phase: 'sweepWind', t: 0 });
    king.facing = 0;
    until(w, () => s.phase !== 'sweepWind');
    expect(hero.hp < hero.maxHp).toBe(hit);
  }
});

test('세로 채찍: 겨눈 쪽 긴 띠만 친다(옆으로 비켜서면 안 맞는다), 예고는 아주 짧다', () => {
  expect(ROYAL.slam.wind).toBeLessThan(0.7);
  expect(ROYAL.sweep.wind).toBeLessThan(0.6);
  for (const [side, hit] of [[0, true], [3.5, false]] as const) {
    const { w, hero, s } = field();
    put(w, 7, side);
    Object.assign(s, { phase: 'slamWind', t: 0, dir: [0, 1] });
    until(w, () => s.phase !== 'slamWind');
    expect(hero.hp < hero.maxHp).toBe(hit);
  }
});

test('약점은 가슴팍: 앞에서 가까이 친 것만 제 피해, 등·멀리서는 덜 들어간다', () => {
  const { w, hero, king } = field();
  put(w, 2);
  const hp0 = king.hp;
  hurt(w, king, 1000, hero);
  const front = hp0 - king.hp;
  put(w, -2);
  const hp1 = king.hp;
  hurt(w, king, 1000, hero);
  const back = hp1 - king.hp;
  expect(front).toBe(1000);
  expect(back).toBe(Math.round(1000 * ROYAL.limb));
});

test('몸 가까이서 많이 맞으면 울부짖는다: 피해 없이 주인공을 밀쳐내고 느리게 만들고, 소환물은 모두 죽는다', () => {
  const { w, hero, king, s } = field();
  put(w, 2);
  const ally = Object.assign({ ...w.entities[1] }, { id: -7, kind: 'warrior', skin: undefined, target: null, x: king.x + 1.5, z: king.z + 1, hp: 50, maxHp: 50, state: 'idle', life: 30, lifeMax: 30, mult: 1, reach: 1, interval: 1 }) as unknown as Ally;
  w.allies.push(ally);
  const speed0 = moveSpeed(w, hero);
  for (let i = 0; i < 20 && s.phase !== 'roar'; i++) hurt(w, king, Math.ceil(king.maxHp * 0.01), hero), step(w, []);
  expect(s.phase).toBe('roar');
  const hp = hero.hp;
  until(w, () => s.phase !== 'roar');
  expect(s.events).toContain('roar');
  expect(Math.hypot(hero.x - king.x, hero.z - king.z)).toBeLessThan(ROYAL.roar.push - 2); // 순간이동이 아니라
  until(w, () => !s.push, 1); // 미끄러지듯 날려 간다
  expect(hero.hp).toBe(hp); // 피해는 없다
  expect(Math.hypot(hero.x - king.x, hero.z - king.z)).toBeGreaterThan(ROYAL.roar.push - 0.5);
  expect(moveSpeed(w, hero)).toBeCloseTo(speed0 * ROYAL.roar.speed);
  expect(ally.life).toBeLessThanOrEqual(0);
  until(w, () => false, ROYAL.roar.slow + 0.2);
  expect(moveSpeed(w, hero)).toBeCloseTo(speed0);
});

test('불꽃놀이: 하나는 주인공 자리, 넷은 둘레에 떨어진다', () => {
  const { w, hero, s } = field();
  put(w, 9);
  Object.assign(s, { phase: 'fire', t: 0 });
  until(w, () => s.phase !== 'fire');
  expect(s.shells.length).toBe(ROYAL.fire.n);
  expect(Math.hypot(s.shells[0].x - hero.x, s.shells[0].z - hero.z)).toBeLessThan(0.01);
  until(w, () => !s.shells.length, 3);
  expect(hero.hp).toBeLessThan(hero.maxHp);
});

test('체력이 문턱 아래면 광폭화: 몇 초 동안 주먹이 잇따라 떨어지고(작은 원), 끝나면 쉰다', () => {
  const { w, king, s } = field();
  put(w, 4);
  king.hp = Math.floor(king.maxHp * ROYAL.frenzy.at) - 1;
  until(w, () => s.phase === 'frenzy');
  expect(s.events).toContain('frenzy');
  let most = 0;
  until(w, () => ((most = Math.max(most, s.beats)), s.phase !== 'frenzy'), ROYAL.frenzy.len + 1);
  expect(most).toBeGreaterThanOrEqual(Math.floor(ROYAL.frenzy.len / ROYAL.frenzy.beat) - 1);
  expect(s.phase).toBe('idle');
});

test('들판: 따라잡아도 저절로 변하지 않는다 — 멈춰 선 국왕에게 말을 걸어야(turnKing) 변하고(레터박스·토하기), 레이드 보스가 되며 남은 셋은 달아난다. 쓰러뜨리면 end', () => {
  const w = createWorld(7, generateOutskirts());
  w.land = 'outskirts';
  Object.assign(w.entities[0], { maxHp: 1e9, hp: 1e9 });
  startField(w, true);
  const f = w.flight!;
  const talk = w.chests.find((c) => c.kind === 'king')!;
  until(w, () => false, 6);
  expect(f.phase).toBe('rejoin'); // 기다려도 그대로
  expect(talk.open).toBe(false); // 멈춰 섰다: 말을 걸 수 있다
  turnKing(w);
  expect(f.phase).toBe('crown');
  expect(talk.open).toBe(true); // 변하는 동안·뒤엔 말을 걸 수 없다
  expect(flightSpots(w)[0].vomit).toBe(0); // 검은 것을 토한다(렌더)
  expect(flightCine(f)).toBe(true);
  until(w, () => f.phase !== 'crown', FLIGHT.crown + 0.5);
  expect(f.phase).toBe('king');
  const king = w.entities.find((e) => e.skin === 'raid_king')!;
  expect(king).toBeTruthy();
  expect(flightSpots(w)[0].shown).toBe(false);
  until(w, () => false, 5);
  expect(flightSpots(w).some((p) => p.shown)).toBe(false); // 셋은 들판 서쪽으로 달아났다
  Object.assign(king, { hp: 0, state: 'dead' });
  step(w, []);
  expect(f.phase).toBe('end');
});
