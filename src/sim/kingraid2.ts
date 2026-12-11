// 2회차 국왕(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §5, 패턴 정리 2026-12-09-king-lake-heart-design.md). three.js·Math.random 금지.
// 1회차 패턴(kingraid.ts)은 그대로 쓰고, 2회차엔 체력 9배와 두 루트 공통 패턴 하나가 붙는다:
//   검은 해일 — 들판 한쪽에서 반대쪽으로 검은 물결이 밀려온다. 한 군데 틈으로 들어가거나 구르기로 넘는다.
// 들판엔 쓰러진 행렬 사람이 풍경으로 누워 있다(역병 엔딩에서 일어나 달아난다 — main.ts).
// 그림: render/kingfx2.ts
import { friends, hitOf, hurt } from './core';
import { walkable } from './path';
import { DT, type Entity, type World } from './rules';
import type { KingState } from './kingraid';
import { tickLight } from './kinglight';
import { tickPlague } from './kingplague';

export const ROYAL2 = {
  hp: 9, // 2회차 체력(기존 보스의 배수. 1회차는 ROYAL.hp)
  first: { tide: 9 }, // 싸움을 연 뒤 처음 쓰기까지(초)
  every: { tide: 15 }, // 다시 쓰기까지(초)
  tide: { cast: 0.8, warn: 1.1, speed: 8, back: 14, half: 18, band: 0.7, gap: 1.6, hit: 0.35, swing: 3.5 }, // 주인공 뒤 back m에서 출발해 반대쪽 back m까지. 틈은 주인공 옆 ±swing m 안
  folk: { n: 5, r0: 6, r1: 9, run: 3, flee: 3 }, // 들판에 쓰러진 행렬 사람(국왕 둘레 r0~r1 m), 풀려나면 run m/s로 flee초 달아난다
};

export type Folk = { x: number; z: number; state: 'down' | 'free' | 'gone'; t: number };
export type Tide = { id: number; x: number; z: number; dx: number; dz: number; gap: number; t: number; hit: number[] }; // hit: 이미 맞은 것(id) // (x, z) = 출발 줄의 가운데, (dx, dz) = 밀려가는 쪽, gap = 틈 가운데(옆으로 m)
export type Royal2 = { cd: { tide: number }; tides: Tide[]; folk: Folk[] };

export const loop2King = (w: World) => (w.loop ?? 1) >= 2;
const twos = new WeakMap<World, Royal2>();
export const royal2 = (w: World) => twos.get(w) ?? null;
function twoOf(w: World, e: Entity): Royal2 {
  let s = twos.get(w);
  if (s) return s;
  const F = ROYAL2.folk;
  const folk: Folk[] = [];
  for (let i = 0; i < F.n * 3 && folk.length < F.n; i++) {
    const a = ((i + Math.floor(i / F.n) / 3) / F.n) * Math.PI * 2 + 0.4, // 막힌 자리 대신 다시 돌 때는 조금 비켜서(같은 자리에 둘이 겹치지 않게)
      r = F.r0 + ((i * 7) % 5) / 4 * (F.r1 - F.r0);
    const [x, z] = [e.x + Math.sin(a) * r, e.z + Math.cos(a) * r];
    if (walkable(w.grid, Math.floor(x), Math.floor(z))) folk.push({ x, z, state: 'down', t: 0 });
  }
  twos.set(w, (s = { cd: { ...ROYAL2.first }, tides: [], folk }));
  return s;
}

// kingraid.ts royal이 틱마다 부른다(2회차만): 해일·달아나는 사람
export function tickRoyal2(w: World, e: Entity, s: KingState) {
  const two = twoOf(w, e);
  two.cd.tide = Math.max(0, two.cd.tide - DT);
  tickLight(w, e, s, two); // 빛 2단계(kinglight.ts)
  tickPlague(w, e, s, two); // 역병 2단계(kingplague.ts)
  const T = ROYAL2.tide;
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
export function pickRoyal2(w: World, e: Entity): 'tide' | null {
  const two = twoOf(w, e);
  if (two.cd.tide) return null;
  tideAt(w, two, e.x, e.z);
  two.cd.tide = ROYAL2.every.tide;
  return 'tide';
}
// (ox, oz) 쪽에서 주인공을 지나 가는 물결 하나(국왕 등 뒤에서 / 가라앉은 호수의 심장 자리에서 몰아친다)
export function tideAt(w: World, two: Royal2, ox: number, oz: number) {
  const hero = w.entities[0];
  const d = Math.hypot(hero.x - ox, hero.z - oz);
  const [dx, dz] = d > 1e-6 ? [(hero.x - ox) / d, (hero.z - oz) / d] : [0, 1];
  const swing = (((w.nextItem * 37) % 100) / 100 - 0.5) * 2 * ROYAL2.tide.swing; // 틈: 주인공 옆으로 조금 비킨 자리(난수 대신 번호로 흩뜨린다)
  two.tides.push({ id: w.nextItem++, x: hero.x - dx * ROYAL2.tide.back, z: hero.z - dz * ROYAL2.tide.back, dx, dz, gap: swing, t: -ROYAL2.tide.cast, hit: [] });
}

// 국왕이 그 패턴을 하는 동안 다른 기술을 쓰지 않는다: 끝났으면 true
export const royal2Done = (t: number) => t >= ROYAL2.tide.cast;
