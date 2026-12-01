// 3막 레이드 보스 「대장장이」(웨이브 1, 설계: docs/superpowers/specs/2026-12-01-act3-flight-design.md 2절, 세 안 중 ① 담금질). three.js·Math.random 금지.
// 잔치에서 칼을 갈아 준 그 대장장이가 굴뚝·화덕·모루와 엉겨 붙은 덩치(키 약 2.6m)가 됐다. 그림은 render/raidfx.ts raidLive(스프라이트 시트, 이 상태를 읽는다).
// 단순한 보스 + 무대 기믹: 기술은 둘(망치 휘두르기 — 부채꼴, 모루 내려치기 — 앞쪽 띠). 판·약점은 없다.
// 달아오른 몸은 칼을 절반쯤 튕겨 낸다(SMITH.hot). 광장의 물통('Θ', chest 'tub') 곁으로 꾀어 모루가 물통을 깨게 하면 김이 터지며 몸이 식는다 → cool초 동안 두 배로 들어간다.
// 깨진 물통은 tub.refill초 뒤 다시 채워진다.
import { face, hitOf, hurt } from './core';
import { DT, type Entity, type World } from './rules';

export const SMITH = {
  hp: 5.5, // 기존 보스 체력의 배수(SKINS raid_smith)
  body: 0.6, // 몸 반지름(m): 이만큼 더 멀리서도 칼이 닿는다(core canHit)
  hot: 0.5, // 달아오른 몸에 들어가는 피해 몫
  cold: 2, // 식은 몸에 들어가는 피해 배율
  cool: 6, // 물통을 깨고 식어 있는 초
  rest: 1.6, // 기술 사이 쉬는 초
  slam: { cd: 8, wind: 1.6, stuck: 2.5, miss: 1.2, pull: 0.6, side: -0.62, from: 1.2, to: 3.6, half: 0.6, hit: 0.55, reach: 3.6 }, // 모루: 왼팔(side m 옆) 앞쪽 띠. 물통을 깨면 stuck초, 헛치면 miss초 박혀 있다
  sweep: { wind: 1.0, swing: 0.5, rec: 0.8, r0: 0.4, r1: 2.2, half: 1.3, hit: 0.42, reach: 1.9 }, // 망치: 앞쪽 부채꼴
  tub: { r: 0.5, refill: 30 }, // 물통 반지름(띠에 걸치면 깨진다), 다시 채워지는 초
};

export type SmithPhase = 'idle' | 'slamWind' | 'slamStuck' | 'slamPull' | 'sweepWind' | 'sweepSwing' | 'sweepRec';
export type SmithState = {
  phase: SmithPhase;
  t: number; // 이 단계에서 흐른 초
  rest: number;
  slamCd: number; // 다음 모루 내려치기까지(초)
  stuck: number; // 이번 내려치기로 모루가 박혀 있는 초
  coolT: number; // 식어 있는 남은 초(0 = 달아올랐다)
  refill: Map<number, number>; // 깨진 물통(chest id) → 다시 채워지기까지 남은 초
  events: ('slam' | 'swing' | 'quench' | 'reheat')[];
  quenched: [number, number][]; // 깨진 물통 자리(그림이 김·나무 조각을 튀긴다)
};
const states = new WeakMap<World, SmithState>();
export const smithState = (w: World) => states.get(w) ?? null;

function stateOf(w: World): SmithState {
  let s = states.get(w);
  if (!s) states.set(w, (s = { phase: 'idle', t: 0, rest: SMITH.rest, slamCd: 0, stuck: SMITH.slam.miss, coolT: 0, refill: new Map(), events: [], quenched: [] }));
  return s;
}
const to = (s: SmithState, phase: SmithPhase) => Object.assign(s, { phase, t: 0 });
// 대장장이 몸 기준 좌표(앞 = 바라보는 쪽, 옆 = 오른쪽 +)
const local = (e: Entity, x: number, z: number) => {
  const [dx, dz] = [x - e.x, z - e.z];
  return { fwd: dx * Math.sin(e.facing) + dz * Math.cos(e.facing), side: dx * Math.cos(e.facing) - dz * Math.sin(e.facing) };
};
const inStrip = (e: Entity, x: number, z: number, r: number) => {
  const p = local(e, x, z);
  return p.fwd >= SMITH.slam.from - 1 - r && p.fwd <= SMITH.slam.to + r && Math.abs(p.side - SMITH.slam.side) <= SMITH.slam.half + r;
};

// world.ts act에서 부른다. true = 이번 틱은 이것으로 끝(평소 걷기·휘두르기를 건너뛴다). 걷기(쫓기)는 false로 평소대로
export function blacksmith(w: World, e: Entity, t: Entity | null): boolean {
  const s = stateOf(w);
  const hero = w.entities[0];
  if (!t && hero.state !== 'dead') [e.target, t] = [0, hero];
  s.t += DT;
  s.slamCd = Math.max(0, s.slamCd - DT);
  if (s.phase === 'slamWind') {
    if (s.t < SMITH.slam.wind) return true;
    s.events.push('slam');
    if (hero.state !== 'dead' && inStrip(e, hero.x, hero.z, 0)) hurt(w, hero, hitOf(w, e, 2.2, SMITH.slam.hit), e); // 구르는 중이면 hurt가 막는다
    const tubs = w.chests.filter((c) => c.kind === 'tub' && !c.open && inStrip(e, c.x + 0.5, c.z + 0.5, SMITH.tub.r));
    for (const c of tubs) {
      c.open = true;
      w.grid.blocked[c.z * w.grid.w + c.x] = 0;
      s.refill.set(c.id, SMITH.tub.refill);
      s.quenched.push([c.x + 0.5, c.z + 0.5]);
    }
    if (tubs.length) s.coolT = SMITH.cool, s.events.push('quench');
    s.stuck = tubs.length ? SMITH.slam.stuck : SMITH.slam.miss;
    s.slamCd = SMITH.slam.cd;
    return to(s, 'slamStuck'), true;
  }
  if (s.phase === 'slamStuck') {
    if (s.t >= s.stuck) to(s, 'slamPull');
    return true;
  }
  if (s.phase === 'slamPull') {
    if (s.t >= SMITH.slam.pull) to(s, 'idle'), (s.rest = SMITH.rest);
    return true;
  }
  if (s.phase === 'sweepWind') {
    if (s.t >= SMITH.sweep.wind) to(s, 'sweepSwing'), s.events.push('swing');
    return true;
  }
  if (s.phase === 'sweepSwing') {
    if (s.t >= SMITH.sweep.swing) {
      const p = local(e, hero.x, hero.z);
      const d = Math.hypot(p.fwd, p.side);
      if (hero.state !== 'dead' && d >= SMITH.sweep.r0 && d <= SMITH.sweep.r1 + SMITH.body * 0.3 && Math.abs(Math.atan2(p.side, p.fwd)) <= SMITH.sweep.half) hurt(w, hero, hitOf(w, e, 1.8, SMITH.sweep.hit), e);
      to(s, 'sweepRec');
    }
    return true;
  }
  if (s.phase === 'sweepRec') {
    if (s.t >= SMITH.sweep.rec) to(s, 'idle'), (s.rest = SMITH.rest);
    return true;
  }
  if (!t || t.state === 'dead') return false;
  const d = Math.hypot(t.x - e.x, t.z - e.z);
  if ((s.rest -= DT) > 0) return d <= SMITH.sweep.reach ? (face(e, t), Object.assign(e, { path: [], state: 'idle' }), true) : false; // 쉬는 동안: 가까우면 노려보며 선다
  if (d <= SMITH.sweep.reach) return face(e, t), Object.assign(e, { path: [], state: 'idle' }), to(s, 'sweepWind'), true;
  if (d <= SMITH.slam.reach && !s.slamCd) return face(e, t), Object.assign(e, { path: [], state: 'idle' }), to(s, 'slamWind'), true;
  return false;
}

// 매 틱(gimmicks.ts — 기절해 있어도): 식은 몸이 다시 달아오르고, 깨진 물통이 다시 채워진다
export function tickSmith(w: World) {
  const s = states.get(w);
  if (!s) return;
  if (s.coolT > 0 && (s.coolT -= DT) <= 0) (s.coolT = 0), s.events.push('reheat');
  for (const [id, left] of s.refill) {
    const c = w.chests[id];
    if (left - DT > 0) s.refill.set(id, left - DT);
    else if (!w.entities.some((e) => e.state !== 'dead' && Math.hypot(e.x - c.x - 0.5, e.z - c.z - 0.5) < 0.9)) {
      c.open = false; // 누가 그 칸에 서 있으면 비킬 때까지 기다린다
      w.grid.blocked[c.z * w.grid.w + c.x] = 1;
      s.refill.delete(id);
    }
  }
}

// core.ts hurt에서 부른다: 몸에 실제로 들어갈 피해
export function smithTake(w: World, e: Entity, raw: number, hero: boolean): number {
  const s = stateOf(w);
  if (s.coolT > 0) {
    if (hero && !w.combos.some((c) => c.kind === 'stunned' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'stunned', age: 0 }); // "약점!"
    return Math.round(raw * SMITH.cold);
  }
  if (hero && !w.combos.some((c) => c.kind === 'ward' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'ward', age: 0 }); // 달아오른 몸에 튕긴다
  return Math.max(1, Math.round(raw * SMITH.hot));
}
