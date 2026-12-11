// 2회차 2막 엔딩: 루트의 힘으로 틈을 닫는 이벤트(시간표·자리·미뤄 둔 포효)
import { expect, test } from 'vitest';
import { createWorld, DT, step, type World } from './world';
import { generateWarpArena } from './warpmap';
import { walkable } from './path';
import { closeRift, mergeEcho, startStitch, STITCH, stitchState } from './stitch';
import { RIFT_AUTO, riftRadius, riftSpots, type RiftKind } from './riftclose';
import { endKing, kingOn, kingRising, kingRoar, kingScene } from './blight';

const arena = (): World => {
  const w = createWorld(1, generateWarpArena(), 1, 1, { boss: 'time_warden' });
  for (const e of w.entities.slice(1)) Object.assign(e, { state: 'dead', hp: 0 });
  return w;
};

test('틈은 붙들릴 때까지 커지다가 닫히는 시각에 사라지고, 붙든 뒤로는 다시 커지지 않는다', () => {
  for (const kind of ['light', 'plague'] as RiftKind[]) {
    const M = RIFT_AUTO[kind];
    expect(riftRadius(kind, 0)).toBeCloseTo(STITCH.r0);
    expect(riftRadius(kind, M.sealed)).toBeCloseTo(0);
    expect(riftRadius(kind, M.end)).toBeCloseTo(0);
    let last = Infinity;
    for (let t = kind === 'light' ? RIFT_AUTO.light.pillar : RIFT_AUTO.plague.roar; t <= M.end; t += 0.05) {
      const r = riftRadius(kind, t);
      expect(r).toBeLessThanOrEqual(last + 1e-9);
      expect(r).toBeGreaterThanOrEqual(0);
      last = r;
    }
  }
});

test('설 자리: 어디서 쓰러뜨렸든 주인공은 가까운 쪽 옆, 패트롤은 맞은편. 걸을 수 있고 틈에 닿지 않으며, 가는 길도 틈을 지나지 않는다', () => {
  const w = arena();
  const c = STITCH.center;
  for (let i = 0; i < 24; i++) for (const d of [5, 9, 14]) {
    const a = (i / 24) * Math.PI * 2;
    const from = [c + Math.sin(a) * d, c + Math.cos(a) * d];
    const { hero, patrol } = riftSpots(from[0], from[1]);
    for (const [x, z] of [hero, patrol]) expect([walkable(w.grid, Math.floor(x), Math.floor(z)), x + z > c * 2]).toEqual([true, true]); // 화면 아래쪽 = 카메라(+x +z) 쪽
    expect(Math.hypot(from[0] - hero[0], from[1] - hero[1])).toBeLessThanOrEqual(Math.hypot(from[0] - patrol[0], from[1] - patrol[1]) + 1e-9);
    for (let k = 0; k <= 1; k += 0.05) expect(Math.hypot(from[0] + (hero[0] - from[0]) * k - c, from[1] + (hero[1] - from[1]) * k - c)).toBeGreaterThan(2.4);
  }
});

test('틈이 서 있는 동안 주인공을 끌지 않고, 메아리는 주인공에게 겹쳐 사라진다. 닫으면 closed를 한 번 알린다', () => {
  const w = arena();
  const hero = w.entities[0];
  const s = startStitch(w, true);
  expect([s.phase, s.r, s.events.length]).toEqual(['auto', 0, 0]);
  Object.assign(hero, { x: STITCH.center + 5, z: STITCH.center + 5, path: [] });
  s.r = 3;
  for (let i = 0; i < 1 / DT; i++) step(w, []);
  expect([hero.x, hero.z, s.r]).toEqual([STITCH.center + 5, STITCH.center + 5, 3]);
  mergeEcho(s, w);
  for (let i = 0; i < 1.2 / DT; i++) step(w, []);
  expect(w.warp!.echo).toBeNull();
  closeRift(s);
  expect([stitchState(w)!.phase, s.events]).toEqual(['closed', ['closed']]);
});

test('역병: 게이지가 없어도 변신하고, 포효는 따로 부를 때만 나온다', () => {
  const w = arena();
  Object.assign(w, { route: 'plague', plague: 0 });
  startStitch(w, true);
  kingScene(w);
  const roars = () => w.blight!.fx.filter((f) => f.kind === 'roar').length;
  for (let i = 0; i < 1 / DT; i++) step(w, []), expect(roars()).toBe(0);
  expect([kingOn(w), kingRising(w)]).toEqual([true, false]);
  kingRoar(w);
  expect(roars()).toBe(1);
  endKing(w);
  expect(kingOn(w)).toBe(false);
});
