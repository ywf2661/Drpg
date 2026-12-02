// 3막 레이드 보스 「근위대장」(설계: docs/superpowers/specs/2026-12-01-act3-flight-design.md 3절, 무대 기믹 ① 운하로 돌진 — https://claude.ai/artifact/7jskiJwNMtpajcfcGQtbLN). three.js·Math.random 금지.
// 운하 다리 앞에서 웨이브 3을 함께 막던 근위대장이 그 자리에서 변한다(flight.ts). 사람 크기 판금 기사, 그림은 render/raidfx.ts guardLive(시트 raid_guard — 주인공 기사 레이어를 검게 썩힌 판금·핏빛 이음매·도끼, 사람일 땐 npc_guard 남색 겉옷. tools/guard_knight.py).
// 단순한 보스 + 무대 기믹: 기술은 둘(칼 휘두르기 — 부채꼴, 방패 돌진 — 긴 화살 예고 뒤 일직선). 방패에 막혀 피해는 늘 절반(GUARD.shield).
// 돌진하다 운하(막힘 2 = 물)에 들어가면 물에 빠진다 → splash초 물보라 → 들어간 바로 앞 물가(땅)에 기어 나와 엎어진다 → prone초 동안 두 배로 맞는다 → 일어난다.
// 광산 감독관처럼 허공 쪽에 매달리지 않는다(사용자 2026-12-02: 매달린 모습이 어색하고 팔 짧은 직업은 닿기 애매했다) — 엎어지는 자리는 땅 위, 방금 주인공이 비켜선 곳 곁이다.
import { face, hitOf, hurt } from './core';
import { DT, type Entity, type World } from './rules';

export const GUARD = {
  hp: 5, // 기존 보스 체력의 배수(SKINS raid_guard)
  body: 0.4, // 몸 반지름(m): 이만큼 더 멀리서도 칼이 닿는다(core canHit)
  shield: 0.5, // 방패에 막혀 들어가는 피해 몫
  wet: 2, // 엎어진 동안 피해 배율
  rest: 1.4, // 기술 사이 쉬는 초
  sweep: { wind: 0.9, swing: 0.4, rec: 0.7, r0: 0.3, r1: 2.0, half: 1.2, hit: 0.42, reach: 1.7 }, // 칼: 앞쪽 부채꼴
  charge: { cd: 5, aim: 1.4, lock: 0.45, speed: 10, len: 10, w: 0.75, hit: 0.5, from: 2.6, to: 10, tired: 0.9 }, // 돌진: aim초 겨누고(마지막 lock초는 방향을 굳힌다) speed m/s로 len m. 비켜서면 tired초 숨을 고른다
  splash: 0.7, // 물에 빠져 물보라 속에 있는 초(맞지 않는다)
  prone: 4.5, // 물가에 엎어져 있는 초
  rise: 0.8,
};

export type GuardPhase = 'idle' | 'sweepWind' | 'sweepSwing' | 'sweepRec' | 'aim' | 'charge' | 'tired' | 'splash' | 'prone' | 'rise';
export type GuardState = {
  phase: GuardPhase;
  t: number;
  rest: number;
  cd: number; // 다음 돌진까지(초)
  dir: [number, number]; // 돌진 방향
  ran: number; // 이번 돌진에서 달린 거리(m)
  hit: boolean; // 이번 돌진에서 주인공을 쳤다
  bank: [number, number]; // 마지막으로 밟은 땅(물에 빠지면 여기로 기어 나온다)
  events: ('swing' | 'charge' | 'splash' | 'crawl' | 'rise')[];
};
const states = new WeakMap<World, GuardState>();
export const guardState = (w: World) => states.get(w) ?? null;
export const resetGuard = (w: World) => states.delete(w); // 다리 앞에서 다시(flight.ts breach)

function stateOf(w: World, e: Entity): GuardState {
  let s = states.get(w);
  if (!s) states.set(w, (s = { phase: 'idle', t: 0, rest: GUARD.rest, cd: 2, dir: [1, 0], ran: 0, hit: false, bank: [e.x, e.z], events: [] }));
  return s;
}
const to = (s: GuardState, phase: GuardPhase) => Object.assign(s, { phase, t: 0 });
const cell = (w: World, x: number, z: number) => w.grid.blocked[Math.floor(z) * w.grid.w + Math.floor(x)] ?? 1;
export const guardDown = (w: World) => states.get(w)?.phase === 'prone';

// world.ts act에서 부른다. true = 이번 틱은 이것으로 끝. 걷기(쫓기)는 false로 평소대로
export function guardCaptain(w: World, e: Entity, t: Entity | null): boolean {
  if (w.flight?.phase === 'breach') return true; // 다리를 넘어 행렬로 뛰어드는 중: flight.ts가 몬다
  const s = stateOf(w, e);
  const hero = w.entities[0];
  if (!t && hero.state !== 'dead') [e.target, t] = [0, hero];
  s.t += DT;
  s.cd = Math.max(0, s.cd - DT);
  const stand = () => Object.assign(e, { path: [], state: 'idle' });
  switch (s.phase) {
    case 'sweepWind':
      if (s.t >= GUARD.sweep.wind) to(s, 'sweepSwing'), s.events.push('swing');
      return true;
    case 'sweepSwing':
      if (s.t >= GUARD.sweep.swing) {
        const [dx, dz] = [hero.x - e.x, hero.z - e.z];
        const d = Math.hypot(dx, dz);
        const off = Math.abs(Math.atan2(dx * Math.cos(e.facing) - dz * Math.sin(e.facing), dx * Math.sin(e.facing) + dz * Math.cos(e.facing)));
        if (hero.state !== 'dead' && d >= GUARD.sweep.r0 && d <= GUARD.sweep.r1 + GUARD.body && off <= GUARD.sweep.half) hurt(w, hero, hitOf(w, e, 1.6, GUARD.sweep.hit), e); // 구르는 중이면 hurt가 막는다
        to(s, 'sweepRec');
      }
      return true;
    case 'sweepRec':
      if (s.t >= GUARD.sweep.rec) to(s, 'idle'), (s.rest = GUARD.rest);
      return true;
    case 'aim':
      if (s.t < GUARD.charge.aim - GUARD.charge.lock && hero.state !== 'dead') {
        face(e, hero);
        const d = Math.hypot(hero.x - e.x, hero.z - e.z) || 1;
        s.dir = [(hero.x - e.x) / d, (hero.z - e.z) / d];
      }
      if (s.t >= GUARD.charge.aim) Object.assign(s, { ran: 0, hit: false, bank: [e.x, e.z] }), to(s, 'charge'), s.events.push('charge');
      return true;
    case 'charge': {
      const step = GUARD.charge.speed * DT;
      const [nx, nz] = [e.x + s.dir[0] * step, e.z + s.dir[1] * step];
      const c = cell(w, nx, nz);
      if (c === 2) {
        // 물(운하)에 빠졌다: 물보라 뒤 마지막으로 밟은 땅으로 기어 나온다
        Object.assign(e, { x: nx, z: nz });
        return to(s, 'splash'), s.events.push('splash'), true;
      }
      if (c === 1 || (s.ran += step) >= GUARD.charge.len) return to(s, 'tired'), true; // 벽·건물에 막히거나 다 달렸다
      Object.assign(e, { x: nx, z: nz });
      s.bank = [nx, nz];
      if (!s.hit && hero.state !== 'dead' && Math.hypot(hero.x - e.x, hero.z - e.z) <= GUARD.charge.w + 0.3) (s.hit = true), hurt(w, hero, hitOf(w, e, 2, GUARD.charge.hit), e);
      return true;
    }
    case 'tired':
      if (s.t >= GUARD.charge.tired) to(s, 'idle'), (s.rest = GUARD.rest * 0.5), (s.cd = GUARD.charge.cd);
      return true;
    case 'splash':
      if (s.t >= GUARD.splash) {
        Object.assign(e, { x: s.bank[0], z: s.bank[1], facing: Math.atan2(-s.dir[0], -s.dir[1]) }); // 물가에 머리를 뭍 쪽으로 두고 엎어진다
        to(s, 'prone'), s.events.push('crawl');
      }
      return true;
    case 'prone':
      if (s.t >= GUARD.prone) to(s, 'rise'), s.events.push('rise');
      return stand(), true;
    case 'rise':
      if (s.t >= GUARD.rise) to(s, 'idle'), (s.rest = GUARD.rest), (s.cd = GUARD.charge.cd);
      return true;
  }
  if (!t || t.state === 'dead') return false;
  const d = Math.hypot(t.x - e.x, t.z - e.z);
  if ((s.rest -= DT) > 0) return d <= GUARD.sweep.reach ? (face(e, t), stand(), true) : false;
  if (d <= GUARD.sweep.reach) return face(e, t), stand(), to(s, 'sweepWind'), true;
  if (d >= GUARD.charge.from && d <= GUARD.charge.to && !s.cd) return face(e, t), stand(), to(s, 'aim'), true;
  return false;
}

// core.ts hurt에서 부른다: 물보라 속에선 안 맞고, 엎어진 동안 두 배, 그 밖엔 방패에 막혀 절반
export function guardTake(w: World, e: Entity, raw: number, hero: boolean): number {
  const s = stateOf(w, e);
  if (s.phase === 'splash') return 0;
  if (s.phase === 'prone') {
    if (hero && !w.combos.some((c) => c.kind === 'stunned' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'stunned', age: 0 }); // "약점!"
    return Math.round(raw * GUARD.wet);
  }
  if (hero && !w.combos.some((c) => c.kind === 'ward' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'ward', age: 0 }); // 방패에 막힌다
  return Math.max(1, Math.round(raw * GUARD.shield));
}
