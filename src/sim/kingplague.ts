// 2회차 국왕 역병 2단계(설계: docs/superpowers/specs/2026-12-09-king-lake-heart-design.md — 2026-12-07 설계 §5-3을 대신한다).
// 체력 at 아래에서 "…너도 왕이구나." 들판이 검은 호수로 물들고, 국왕이 들판의 검은 것으로 grow배 커진다(그림만).
// 그림: render/kingfx3.ts(plaguePhase). three.js·Math.random 금지.
import { DT, type Entity, type World } from './rules';
import { royal2, type Royal2 } from './kingraid2';
import type { KingState } from './kingraid';

export const KPLAGUE = {
  at: 0.5,
  grow: 1.4, growT: 1.6, // 커지는 데 growT초(그림)
};

export type PlagueKingdom = {
  t: number; // 호수가 번진 뒤(초)
};
const kingdomOf = (two: Royal2 | null) => (two as (Royal2 & { kingdom?: PlagueKingdom }) | null)?.kingdom ?? null;
// 그림·main이 읽는다
export const plagueKingdom = (w: World) => kingdomOf(royal2(w));
export const kingGrown = (w: World) => Math.min(1, (plagueKingdom(w)?.t ?? 0) / KPLAGUE.growT);

// tickRoyal2(국왕 틱)에서
export function tickPlague(w: World, e: Entity, s: KingState, two: Royal2) {
  const T = two as Royal2 & { kingdom?: PlagueKingdom };
  if (!T.kingdom) {
    if (w.route !== 'plague' || e.hp > e.maxHp * KPLAGUE.at) return;
    T.kingdom = { t: 0 };
    s.events.push('lake');
    return;
  }
  T.kingdom.t += DT;
}
