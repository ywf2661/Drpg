// 2회차 국왕 역병 2단계(설계: docs/superpowers/specs/2026-12-09-king-lake-heart-design.md — 2026-12-07 설계 §5-3을 대신한다).
// 체력 at 아래에서 "…너도 왕이구나." 들판이 검은 호수로 물들고, 국왕이 들판의 검은 것으로 grow배 커진다(그림만).
// 호수의 심장 — 국왕이 제 몸을 끌어안으며 검은 물로 몸을 감싼다(막: 받는 피해 0, 막힘). 호수 위 dist m 옆쪽에 심장이 솟는다.
//   깨면: 국왕이 최대 체력 burst를 한 번에 잃고 kneel초 무릎 꿇는다(어디를 쳐도 ×take, 치지 않는다).
//   못 깨면(up초): 심장이 가라앉아 그 자리에서 검은 해일 하나. 국왕은 회복하지 않는다.
// 그림: render/kingfx3.ts(plaguePhase)·render/heartfx.ts. three.js·Math.random 금지.
import { hurt, rand } from './core';
import { walkable } from './path';
import { DT, type Entity, type World } from './rules';
import { spawnNear } from './gimmicks';
import { royal2, tideAt, type Royal2 } from './kingraid2';
import type { KingState } from './kingraid';

export const KPLAGUE = {
  at: 0.5,
  grow: 1.4, growT: 1.6, // 커지는 데 growT초(그림)
  heart: {
    first: 3, every: 18, // 2단계 들어서고 처음까지, 끝난 뒤 다시까지(초)
    cast: 0.8, // 제 몸을 끌어안는 동작(이 동안 막이 덮인다)
    rise: 0.6, up: 5, sink: 0.6, // 솟는 시간, 떠 있는 시간(고리가 도는 시간), 가라앉는 시간
    dist: [11, 13] as const, away: 6, // 국왕에게서 떨어진 거리(팔이 7m라 손끝 너머), 주인공에게서 최소 거리
    hp: 0.012, // 심장 체력 = 국왕 최대 체력 × hp(봇 측정: 0.015면 기사·강령술사가 절반쯤 못 깼다)
    burst: 0.03, // 깨질 때 국왕이 잃는 몫(최대 체력)
    kneel: 4, take: 1.5, // 무릎 꿇는 시간, 그동안 받는 배율(어디를 쳐도)
  },
};

export type Heart = { stage: 'cast' | 'rise' | 'up' | 'kneel' | 'sink'; t: number; x: number; z: number; id: number | null };
export type PlagueKingdom = {
  t: number; // 호수가 번진 뒤(초)
  cd: number; // 다음 심장까지(초)
  heart: Heart | null;
  blocked: number; // 이번 막에서 주인공이 막힌 횟수
};
const kingdomOf = (two: Royal2 | null) => (two as (Royal2 & { kingdom?: PlagueKingdom }) | null)?.kingdom ?? null;
// 그림·main이 읽는다
export const plagueKingdom = (w: World) => kingdomOf(royal2(w));
export const kingGrown = (w: World) => Math.min(1, (plagueKingdom(w)?.t ?? 0) / KPLAGUE.growT);
export const heartOf = (w: World) => plagueKingdom(w)?.heart ?? null;
const stageOf = (w: World) => heartOf(w)?.stage;
export const kingShelled = (w: World) => { const g = stageOf(w); return g === 'cast' || g === 'rise' || g === 'up'; };
export const kingKneeling = (w: World) => stageOf(w) === 'kneel';

const H = KPLAGUE.heart;
const vanish = (w: World, h: Heart) => { const c = h.id !== null ? w.entities[h.id] : null; if (c && c.state !== 'dead') Object.assign(c, { hp: 0, state: 'dead' }); };

// tickRoyal2(국왕 틱)에서
export function tickPlague(w: World, e: Entity, s: KingState, two: Royal2) {
  const T = two as Royal2 & { kingdom?: PlagueKingdom };
  if (!T.kingdom) {
    if (w.route !== 'plague' || e.hp > e.maxHp * KPLAGUE.at) return;
    T.kingdom = { t: 0, cd: H.first, heart: null, blocked: 0 };
    s.events.push('lake');
    return;
  }
  const K = T.kingdom;
  K.t += DT;
  const h = K.heart;
  if (!h) return void (K.cd = Math.max(0, K.cd - DT));
  const done = () => Object.assign(K, { heart: null, cd: H.every });
  if (w.entities[0].state === 'dead' || e.state === 'dead') return vanish(w, h), done(); // 조용히 사라진다
  h.t += DT;
  const heart = h.id !== null ? w.entities[h.id] : null;
  if ((h.stage === 'rise' || h.stage === 'up') && heart && heart.state === 'dead') {
    // 깼다: 막이 깨지고 국왕이 무릎 꿇는다(심장에서 온 피해라 kingTake가 그대로 넣는다)
    Object.assign(h, { stage: 'kneel', t: 0 });
    s.events.push('heartBreak', 'kneel');
    hurt(w, e, Math.round(e.maxHp * H.burst), heart);
    return;
  }
  if (h.stage === 'cast' && h.t >= H.cast) {
    const c = spawnNear(w, 'minion', h.x, h.z, 0.01, -1, 'lake_heart');
    if (!c) return done();
    const hp = Math.max(1, Math.round(e.maxHp * H.hp));
    Object.assign(c, { hp, maxHp: hp, target: null });
    Object.assign(h, { stage: 'rise', t: 0, id: c.id });
    s.events.push('heart');
  } else if (h.stage === 'rise' && h.t >= H.rise) Object.assign(h, { stage: 'up', t: 0 });
  else if (h.stage === 'up' && h.t >= H.up) vanish(w, h), Object.assign(h, { stage: 'sink', t: 0 });
  else if (h.stage === 'sink' && h.t >= H.sink) tideAt(w, two, h.x, h.z), s.events.push('heartSink'), done();
  else if (h.stage === 'kneel' && h.t >= H.kneel) s.events.push('stand'), done();
}

// 국왕→주인공 방향을 0으로 옆쪽 ±(90°±40°)에서, dist[1]부터 줄여 가며 걸을 수 있고 주인공에게서 away m 넘게 떨어진 자리
function heartSpot(w: World, e: Entity): [number, number] | null {
  const hero = w.entities[0];
  const toward = Math.atan2(hero.x - e.x, hero.z - e.z);
  for (let r = H.dist[1]; r >= H.dist[0] - 3; r -= 0.5)
    for (let k = 0; k < 8; k++) {
      const a = toward + (k % 2 ? 1 : -1) * (Math.PI / 2 + (rand(w) - 0.5) * 2 * 0.7);
      const [x, z] = [e.x + Math.sin(a) * r, e.z + Math.cos(a) * r];
      if (walkable(w.grid, Math.floor(x), Math.floor(z)) && Math.hypot(x - hero.x, z - hero.z) > H.away) return [x, z];
    }
  return null;
}

// kingraid.ts royal: 쓸 수 있으면 막을 두른다(그 단계로 들어가 cast초 제 몸을 끌어안는다)
export function pickPlague(w: World, e: Entity, two: Royal2): 'shell' | null {
  const K = kingdomOf(two);
  if (!K || K.cd || K.heart) return null;
  const at = heartSpot(w, e);
  if (!at) return (K.cd = 1), null; // 자리가 없다: 조금 뒤에 다시
  Object.assign(K, { heart: { stage: 'cast', t: 0, x: at[0], z: at[1], id: null }, blocked: 0 });
  return 'shell';
}
export const plagueDone = (t: number) => t >= H.cast;
