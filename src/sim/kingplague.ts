// 2회차 국왕 역병 2단계(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §5-3) — 왕 대 왕.
// 체력 at 아래에서 "…너도 왕이구나." 들판이 검은 호수로 물들고, 국왕이 들판의 검은 것으로 grow배 커진다(그림만).
// - 역병 끌어당기기: 변신하지 않은 동안 주인공의 게이지를 초당 drain씩 빨아들인다(가슴에서 국왕으로 검은 실).
//   다 빨리면 국왕이 heal만큼 회복한다(빨릴 때마다 한 번). 변신하면 실이 끊기고 국왕이 받는 피해 ×take.
// - 새 패턴 셋(1회차·2회차 공통 패턴과 함께 고른다):
//   검은 비 — 작은 원 예고가 주인공 둘레에 많이(waves번), warn초 뒤 떨어진다.
//   거미줄 — 들판을 가로지르는 검은 실 n가닥. 닿으면 bind초 묶인다(그 실은 끊어진다). 실에서 주인공과 가장 가까운 자리에 숨은 적(king_arm)이 있어 베면 끊긴다.
//   왕관 낙하 — 국왕 자리에 왕관이 떨어져 고리 셋이 차례로 퍼진다. 고리마다 한 군데 틈(hole rad)으로 빠지거나 구르기로 넘는다.
// 그림: render/kingfx2.ts(plaguePhase). three.js·Math.random 금지.
import { friends, hitOf, hurt, rand } from './core';
import { walkable } from './path';
import { DT, type Entity, type World } from './rules';
import { spawnNear } from './gimmicks';
import { kingOn, kingRising } from './blight';
import { royal2, type Royal2 } from './kingraid2';
import type { KingState } from './kingraid';

export const KPLAGUE = {
  at: 0.5,
  grow: 1.4, growT: 1.6, // 커지는 데 growT초(그림)
  drain: 5, heal: 0.2, take: 1.5,
  first: { rain: 2.5, web: 6, crown: 10 },
  every: { rain: 9, web: 13, crown: 14 },
  rain: { cast: 0.6, waves: 3, gap: 0.5, n: 10, aim: 3, near: 7, warn: 1.1, r: 0.9, hit: 0.22 }, // aim = 웨이브마다 주인공 곁에 떨어지는 수
  web: { cast: 0.7, n: 3, half: 9, off: 3, warn: 0.8, life: 9, w: 0.45, bind: 2, hp: 0.008 }, // hp = 끊을 자리 체력(국왕 최대 체력 몫)
  crown: { cast: 0.9, rings: 3, delay: 0.75, speed: 5, band: 0.55, max: 16, hole: 0.45, hit: 0.32 },
};

export type RainDrop = { x: number; z: number; t: number };
export type Web = { x0: number; z0: number; x1: number; z1: number; t: number; cut: number | null }; // t = 걸린 뒤(초, warn까지는 예고), cut = 끊을 자리(king_arm id)
export type Ring = { x: number; z: number; t: number; hole: number; hit: number[] }; // t < 0이면 아직 안 퍼졌다
export type PlagueKingdom = {
  t: number; // 호수가 번진 뒤(초)
  cd: { rain: number; web: number; crown: number };
  waves: number; waveT: number; // 남은 검은 비 웨이브·다음 웨이브까지
  drops: RainDrop[];
  webs: Web[];
  rings: Ring[];
  drained: boolean; // 게이지가 이미 다 빨렸다(다시 찰 때까지 회복하지 않는다)
  bound: number; // 주인공이 거미줄에 묶여 남은 초(그림)
};
type P3 = 'rain' | 'web' | 'crown';
const kingdomOf = (two: Royal2 | null) => (two as (Royal2 & { kingdom?: PlagueKingdom }) | null)?.kingdom ?? null;
// 그림·main이 읽는다
export const plagueKingdom = (w: World) => kingdomOf(royal2(w));
export const kingGrown = (w: World) => Math.min(1, (plagueKingdom(w)?.t ?? 0) / KPLAGUE.growT);
// 국왕이 주인공의 게이지를 빨아들이는 중(검은 실)
export const kingDraining = (w: World) => !!plagueKingdom(w) && !kingOn(w) && !kingRising(w) && (w.plague ?? 0) > 0 && w.entities[0].state !== 'dead';
// kingTake: 변신해 맞서면 받는 피해 ×take
export const kingdomTake = (w: World, dmg: number) => (plagueKingdom(w) && kingOn(w) ? Math.round(dmg * KPLAGUE.take) : dmg);

const dodging = (h: Entity) => h.phase === 'roll' || h.phase === 'flash' || h.phase === 'graze' || h.phase === 'ride' || h.state === 'dead';
function segNear(wb: Web, x: number, z: number) {
  const [dx, dz] = [wb.x1 - wb.x0, wb.z1 - wb.z0];
  const k = Math.max(0, Math.min(1, ((x - wb.x0) * dx + (z - wb.z0) * dz) / (dx * dx + dz * dz || 1)));
  const [px, pz] = [wb.x0 + dx * k, wb.z0 + dz * k];
  return { x: px, z: pz, d: Math.hypot(x - px, z - pz) };
}

// tickRoyal2(국왕 틱)에서
export function tickPlague(w: World, e: Entity, s: KingState, two: Royal2) {
  const T = two as Royal2 & { kingdom?: PlagueKingdom };
  if (!T.kingdom) {
    if (w.route !== 'plague' || e.hp > e.maxHp * KPLAGUE.at) return;
    T.kingdom = { t: 0, cd: { ...KPLAGUE.first }, waves: 0, waveT: 0, drops: [], webs: [], rings: [], drained: false, bound: 0 };
    s.events.push('lake');
    return;
  }
  const K = T.kingdom;
  const hero = w.entities[0];
  K.t += DT;
  for (const k of ['rain', 'web', 'crown'] as const) K.cd[k] = Math.max(0, K.cd[k] - DT);
  K.bound = Math.max(0, K.bound - DT);
  // 역병 끌어당기기
  if (kingDraining(w)) {
    w.plague = Math.max(0, (w.plague ?? 0) - KPLAGUE.drain * DT);
    if (w.plague <= 0 && !K.drained) {
      K.drained = true;
      e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * KPLAGUE.heal));
      s.events.push('drained');
    }
  }
  if ((w.plague ?? 0) > 0) K.drained = false;
  // 검은 비
  const R = KPLAGUE.rain;
  if (K.waves > 0 && (K.waveT -= DT) <= 0) {
    K.waves--, (K.waveT = R.gap);
    for (let i = 0; i < R.n; i++) {
      const aim = i < R.aim;
      for (let tries = 0; tries < 6; tries++) {
        const a = rand(w) * Math.PI * 2, r = aim ? rand(w) * 1.4 : 1.5 + rand(w) * (R.near - 1.5);
        const [x, z] = [hero.x + Math.sin(a) * r, hero.z + Math.cos(a) * r];
        if (!walkable(w.grid, Math.floor(x), Math.floor(z))) continue;
        K.drops.push({ x, z, t: R.warn });
        break;
      }
    }
  }
  let fell = false;
  for (const d of K.drops) if ((d.t -= DT) <= 0) {
    fell = true;
    for (const f of friends(w)) if (Math.hypot(f.x - d.x, f.z - d.z) <= R.r) hurt(w, f, hitOf(w, e, 2, R.hit), e); // 구르는 중이면 hurt가 막는다
  }
  if (fell) s.events.push('rainHit');
  K.drops = K.drops.filter((d) => d.t > 0);
  // 거미줄
  const W = KPLAGUE.web;
  for (const wb of K.webs) {
    wb.t += DT;
    if (wb.t < W.warn) continue;
    const cut = wb.cut !== null ? w.entities[wb.cut] : null;
    if (wb.cut === null) {
      const p = segNear(wb, hero.x, hero.z);
      const c = spawnNear(w, 'minion', p.x, p.z, 0.01, -1, 'king_arm') ?? spawnNear(w, 'minion', p.x, p.z, 0.8, -1, 'king_arm');
      if (c) {
        const hp = Math.max(1, Math.round(e.maxHp * W.hp));
        Object.assign(c, { hp, maxHp: hp, target: null });
        wb.cut = c.id;
      }
      continue;
    }
    if (!cut || cut.state === 'dead') {
      s.events.push('webCut');
      wb.t = W.warn + W.life; // 끊겼다
      continue;
    }
    const p = segNear(wb, hero.x, hero.z);
    if (walkable(w.grid, Math.floor(p.x), Math.floor(p.z))) Object.assign(cut, { x: p.x, z: p.z, state: 'idle', path: [] }); // 끊을 자리는 늘 주인공 가까이
    if (p.d <= W.w && !dodging(hero) && !hero.stunT && !kingRising(w)) {
      Object.assign(hero, { stunT: W.bind, path: [], state: 'idle', attackT: 0, phase: 'none', dx: 0, dz: 0 });
      K.bound = W.bind;
      s.events.push('webbed');
      wb.t = W.warn + W.life; // 묶고 나면 끊어진다
    }
  }
  for (const wb of K.webs) if (wb.t >= W.warn + W.life && wb.cut !== null) {
    const c = w.entities[wb.cut];
    if (c && c.state !== 'dead') Object.assign(c, { hp: 0, state: 'dead' });
    wb.cut = null;
  }
  K.webs = K.webs.filter((wb) => wb.t < W.warn + W.life);
  // 왕관 낙하
  const C = KPLAGUE.crown;
  for (const g of K.rings) {
    g.t += DT;
    if (g.t < 0) continue;
    const rad = g.t * C.speed;
    for (const f of friends(w)) {
      if (g.hit.includes(f.id)) continue;
      const d = Math.hypot(f.x - g.x, f.z - g.z);
      if (Math.abs(d - rad) > C.band) continue;
      let off = Math.atan2(f.x - g.x, f.z - g.z) - g.hole;
      off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      if (off <= C.hole) continue; // 틈으로
      g.hit.push(f.id);
      hurt(w, f, hitOf(w, e, 3, C.hit), e);
    }
  }
  K.rings = K.rings.filter((g) => g.t * C.speed < C.max);
}

// kingraid.ts royal: 고를 수 있으면 하나(그 단계로 들어가 cast초 손짓한다)
export function pickPlague(w: World, e: Entity, two: Royal2): P3 | null {
  const K = kingdomOf(two);
  if (!K) return null;
  const hero = w.entities[0];
  if (!K.cd.crown && !K.rings.length) {
    K.cd.crown = KPLAGUE.every.crown;
    const C = KPLAGUE.crown;
    const toward = Math.atan2(hero.x - e.x, hero.z - e.z);
    for (let i = 0; i < C.rings; i++) K.rings.push({ x: e.x, z: e.z, t: -C.cast - i * C.delay, hole: toward + (rand(w) - 0.5) * 2.4, hit: [] });
    return 'crown';
  }
  if (!K.cd.web && !K.webs.length) {
    K.cd.web = KPLAGUE.every.web;
    const W = KPLAGUE.web;
    for (let i = 0; i < W.n; i++) {
      const a = (i / W.n) * Math.PI + rand(w) * 0.8; // 서로 다른 방향으로 엇갈린다
      const [cx, cz] = [hero.x + (rand(w) - 0.5) * 2 * W.off, hero.z + (rand(w) - 0.5) * 2 * W.off];
      const [dx, dz] = [Math.sin(a) * W.half, Math.cos(a) * W.half];
      K.webs.push({ x0: cx - dx, z0: cz - dz, x1: cx + dx, z1: cz + dz, t: -W.cast, cut: null });
    }
    return 'web';
  }
  if (!K.cd.rain && !K.waves) {
    K.cd.rain = KPLAGUE.every.rain;
    Object.assign(K, { waves: KPLAGUE.rain.waves, waveT: KPLAGUE.rain.cast });
    return 'rain';
  }
  return null;
}
export const plagueDone = (phase: P3, t: number) => t >= KPLAGUE[phase].cast;
