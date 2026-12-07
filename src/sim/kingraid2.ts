// 2회차 국왕(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §5). three.js·Math.random 금지.
// 1회차 패턴(kingraid.ts)은 그대로 쓰고, 2회차엔 체력 9배와 두 루트 공통의 새 패턴 셋이 붙는다:
//   손아귀 — 긴 팔 그림자가 주인공을 쫓아오다(chase초) 움켜쥔다. 잡히면 들어 올렸다(hold초) 땅에 내리친다(큰 피해). 구르기로 빠진다.
//   검은 해일 — 들판 한쪽에서 반대쪽으로 검은 물결이 밀려온다. 한 군데 틈으로 들어가거나 구르기로 넘는다.
//   행렬 삼키기 — 들판에 쓰러진 행렬 사람을 긴 팔로 끌어와(time초) 삼킨다(국왕 회복).
//     팔(king_arm, 숨은 적)을 쓰러뜨리면 사람을 놓친다 → 사람이 일어나 달아난다. 역병 루트는 곁에 가면 내가 먼저 그 사람의 역병을 빨아들인다(게이지 +gauge).
// 그림: render/kingfx2.ts
import { friends, hitOf, hurt } from './core';
import { walkable } from './path';
import { DT, type Entity, type World } from './rules';
import { spawnNear } from './gimmicks';
import { PLAGUE_MAX } from './loop2';
import type { KingState } from './kingraid';
import { tickLight } from './kinglight';
import { tickPlague } from './kingplague';

export const ROYAL2 = {
  hp: 9, // 2회차 체력(기존 보스의 배수. 1회차는 ROYAL.hp)
  first: { grab: 4, tide: 9, devour: 13 }, // 싸움을 연 뒤 처음 쓰기까지(초)
  every: { grab: 10, tide: 15, devour: 17 }, // 다시 쓰기까지(초)
  grab: { cast: 0.35, chase: 1.2, speed: 3.4, from: 3, r: 1.2, hold: 0.8, hit: 0.6, rec: 0.6 }, // 손이 주인공 from m 앞(국왕 쪽)에서 나와 speed m/s로 쫓는다(주인공 4)
  tide: { cast: 0.8, warn: 1.1, speed: 8, back: 14, half: 18, band: 0.7, gap: 1.6, hit: 0.35, swing: 3.5 }, // 주인공 뒤 back m에서 출발해 반대쪽 back m까지. 틈은 주인공 옆 ±swing m 안
  devour: { cast: 0.5, time: 3, heal: 0.05, arm: 0.012, near: 1.6, gauge: 10 }, // 팔 체력 = 국왕 최대 체력 × arm
  folk: { n: 5, r0: 6, r1: 9, run: 3, flee: 3 }, // 들판에 쓰러진 행렬 사람(국왕 둘레 r0~r1 m), 풀려나면 run m/s로 flee초 달아난다
};

export type Folk = { x: number; z: number; state: 'down' | 'drag' | 'free' | 'gone'; t: number; fx: number; fz: number }; // fx·fz: 끌려가기 시작한 자리
export type Grab = { x: number; z: number; t: number; held: number; c: number }; // c = 손을 뻗은 뒤(초)
export type Tide = { id: number; x: number; z: number; dx: number; dz: number; gap: number; t: number; hit: number[] }; // hit: 이미 맞은 것(id) // (x, z) = 출발 줄의 가운데, (dx, dz) = 밀려가는 쪽, gap = 틈 가운데(옆으로 m)
export type Devour = { folk: number; arm: number; t: number };
export type Royal2 = { cd: { grab: number; tide: number; devour: number }; grab: Grab | null; tides: Tide[]; folk: Folk[]; devour: Devour | null };

export const loop2King = (w: World) => (w.loop ?? 1) >= 2;
const twos = new WeakMap<World, Royal2>();
export const royal2 = (w: World) => twos.get(w) ?? null;
function twoOf(w: World, e: Entity): Royal2 {
  let s = twos.get(w);
  if (s) return s;
  const F = ROYAL2.folk;
  const folk: Folk[] = [];
  for (let i = 0; i < F.n * 3 && folk.length < F.n; i++) {
    const a = (i / F.n) * Math.PI * 2 + 0.4, r = F.r0 + ((i * 7) % 5) / 4 * (F.r1 - F.r0);
    const [x, z] = [e.x + Math.sin(a) * r, e.z + Math.cos(a) * r];
    if (walkable(w.grid, Math.floor(x), Math.floor(z))) folk.push({ x, z, state: 'down', t: 0, fx: x, fz: z });
  }
  twos.set(w, (s = { cd: { ...ROYAL2.first }, grab: null, tides: [], folk, devour: null }));
  return s;
}
// 손아귀에 잡혀 들린 동안: 명령을 받지 않는다(world.ts)
export const royalHeld = (w: World) => (twos.get(w)?.grab?.held ?? 0) > 0;

// kingraid.ts royal이 틱마다 부른다(2회차만): 손·해일·팔·달아나는 사람
export function tickRoyal2(w: World, e: Entity, s: KingState) {
  const two = twoOf(w, e);
  const hero = w.entities[0];
  for (const k of ['grab', 'tide', 'devour'] as const) two.cd[k] = Math.max(0, two.cd[k] - DT);
  tickLight(w, e, s, two); // 빛 2단계(kinglight.ts)
  tickPlague(w, e, s, two); // 역병 2단계(kingplague.ts)
  const G = ROYAL2.grab, T = ROYAL2.tide, D = ROYAL2.devour;
  // 손아귀
  const g = two.grab;
  if (g && g.held > 0) {
    Object.assign(hero, { x: g.x, z: g.z, path: [], state: 'idle', attackT: 0 });
    if ((g.held -= DT) <= 0) {
      s.events.push('smash');
      hurt(w, hero, hitOf(w, e, 3, G.hit), e);
      two.grab = null;
    }
  } else if (g && (g.c += DT) >= G.cast) { // 제 시계로(무릎 꿇은 국왕의 단계 시계는 멈춰 있다)
    const d = Math.hypot(hero.x - g.x, hero.z - g.z);
    const step = G.speed * DT;
    if (d > 1e-6) [g.x, g.z] = d <= step ? [hero.x, hero.z] : [g.x + ((hero.x - g.x) / d) * step, g.z + ((hero.z - g.z) / d) * step];
    if ((g.t += DT) >= G.chase) {
      const dodge = hero.phase === 'roll' || hero.phase === 'flash' || hero.phase === 'graze' || hero.phase === 'ride' || hero.state === 'dead';
      if (!dodge && Math.hypot(hero.x - g.x, hero.z - g.z) <= G.r) {
        s.events.push('grabbed');
        Object.assign(g, { x: hero.x, z: hero.z, held: G.hold });
        Object.assign(hero, { phase: 'none', dx: 0, dz: 0 });
      } else s.events.push('grabMiss'), (two.grab = null);
    }
  }
  // 검은 해일
  for (const t of two.tides) {
    t.t += DT;
    const front = (t.t - T.warn) * T.speed;
    if (front < 0) continue;
    for (const f of friends(w)) {
      if (t.hit.includes(f.id)) continue;
      const [rx, rz] = [f.x - t.x, f.z - t.z];
      const along = rx * t.dx + rz * t.dz, side = rx * -t.dz + rz * t.dx;
      if (Math.abs(along - front) > T.band || Math.abs(side) > T.half || Math.abs(side - t.gap) <= T.gap) continue;
      t.hit.push(f.id);
      hurt(w, f, hitOf(w, e, 2, T.hit), e); // 구르는 중이면 hurt가 막는다
    }
  }
  two.tides = two.tides.filter((t) => (t.t - T.warn) * T.speed <= T.back * 2 + 1);
  // 행렬 삼키기
  const dv = two.devour;
  if (dv) {
    const f = two.folk[dv.folk];
    const arm = w.entities[dv.arm];
    const drop = () => { if (arm && arm.state !== 'dead') Object.assign(arm, { hp: 0, state: 'dead' }); two.devour = null; };
    if (!arm || arm.state === 'dead') {
      s.events.push('freed');
      Object.assign(f, { state: 'free', t: 0 });
      drop();
    } else if (w.route === 'plague' && hero.state !== 'dead' && Math.hypot(hero.x - f.x, hero.z - f.z) <= D.near) {
      s.events.push('absorb'); // 내가 먼저 그 사람의 역병을 빨아들인다
      w.plague = Math.min(PLAGUE_MAX, (w.plague ?? 0) + D.gauge);
      Object.assign(f, { state: 'free', t: 0 });
      drop();
    } else if ((dv.t += DT) >= D.time) {
      s.events.push('swallow');
      f.state = 'gone';
      e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * D.heal));
      drop();
    } else {
      const k = Math.min(1, Math.max(0, dv.t) / D.time) ** 1.5; // 처음엔 버티다 점점 빨리 끌려간다
      const [kx, kz] = [e.x + Math.sin(e.facing) * 1.6, e.z + Math.cos(e.facing) * 1.6]; // 국왕 입 앞
      [f.x, f.z] = [f.fx + (kx - f.fx) * k, f.fz + (kz - f.fz) * k];
      Object.assign(arm, { x: f.x, z: f.z, state: 'idle', path: [] });
    }
  }
  // 풀려난 사람: 국왕에게서 멀어지는 쪽으로 달아나 사라진다
  for (const f of two.folk) {
    if (f.state !== 'free') continue;
    const d = Math.hypot(f.x - e.x, f.z - e.z) || 1;
    const [nx, nz] = [f.x + ((f.x - e.x) / d) * ROYAL2.folk.run * DT, f.z + ((f.z - e.z) / d) * ROYAL2.folk.run * DT];
    if (walkable(w.grid, Math.floor(nx), Math.floor(nz))) [f.x, f.z] = [nx, nz];
    if ((f.t += DT) >= ROYAL2.folk.flee) f.state = 'gone';
  }
}

// 국왕이 쉬고 난 뒤 고르는 차례(kingraid.ts royal, 2회차만): 새 패턴 하나를 시작했으면 그 단계 이름
export function pickRoyal2(w: World, e: Entity, only: ('grab' | 'tide' | 'devour')[] = ['grab', 'tide', 'devour']): 'grab' | 'tide' | 'devour' | null {
  const two = twoOf(w, e);
  const hero = w.entities[0];
  const d = Math.hypot(hero.x - e.x, hero.z - e.z);
  const down = two.folk.map((f, i) => [f, i] as const).filter(([f]) => f.state === 'down').sort(([a], [b]) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0];
  if (only.includes('devour') && !two.cd.devour && down && !two.devour) {
    const arm = spawnNear(w, 'minion', down[0].x, down[0].z, 0.01, -1, 'king_arm');
    if (arm) {
      const hp = Math.max(1, Math.round(e.maxHp * ROYAL2.devour.arm));
      Object.assign(arm, { hp, maxHp: hp, target: null, facing: Math.atan2(e.x - arm.x, e.z - arm.z) });
      Object.assign(down[0], { state: 'drag', fx: down[0].x, fz: down[0].z });
      two.devour = { folk: down[1], arm: arm.id, t: -ROYAL2.devour.cast };
      two.cd.devour = ROYAL2.every.devour;
      return 'devour';
    }
  }
  if (only.includes('grab') && !two.cd.grab && !two.grab && d > 2.5) {
    const k = Math.min(ROYAL2.grab.from, d * 0.5);
    two.grab = { x: hero.x + ((e.x - hero.x) / d) * k, z: hero.z + ((e.z - hero.z) / d) * k, t: 0, held: 0, c: 0 };
    two.cd.grab = ROYAL2.every.grab;
    return 'grab';
  }
  if (only.includes('tide') && !two.cd.tide) {
    // 주인공을 지나 가는 물결: 국왕 쪽에서 주인공 쪽으로(국왕 등 뒤에서 몰아친다)
    const [dx, dz] = d > 1e-6 ? [(hero.x - e.x) / d, (hero.z - e.z) / d] : [0, 1];
    const swing = (((w.nextItem * 37) % 100) / 100 - 0.5) * 2 * ROYAL2.tide.swing; // 틈: 주인공 옆으로 조금 비킨 자리(난수 대신 번호로 흩뜨린다)
    two.tides.push({ id: w.nextItem++, x: hero.x - dx * ROYAL2.tide.back, z: hero.z - dz * ROYAL2.tide.back, dx, dz, gap: swing, t: -ROYAL2.tide.cast, hit: [] });
    two.cd.tide = ROYAL2.every.tide;
    return 'tide';
  }
  return null;
}

// 국왕이 그 패턴을 하는 동안 다른 기술을 쓰지 않는다: 끝났으면 true
export function royal2Done(w: World, phase: 'grab' | 'tide' | 'devour', t: number): boolean {
  const two = twos.get(w);
  if (!two) return true;
  if (phase === 'grab') return !two.grab && t >= ROYAL2.grab.cast;
  if (phase === 'tide') return t >= ROYAL2.tide.cast;
  return !two.devour;
}
