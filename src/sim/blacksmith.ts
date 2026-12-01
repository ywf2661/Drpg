// 3막 레이드 보스 「대장장이」(웨이브 2, 설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 5·6절). three.js·Math.random 금지.
// 잔치에서 칼을 갈아 준 그 대장장이가 굴뚝·화덕·모루와 엉겨 붙은 덩치(키 약 2.6m)가 됐다. 그림은 render/raidfx.ts raidLive(스프라이트 시트, 이 상태를 읽는다).
// 공략: 모루 내려치기(앞쪽 띠 예고 → 쇳물 줄 셋, 한 번 치면 slam.cd초 동안은 망치만 — 그사이 쇳물 줄 너머로 물러나면 쫓아오다 밟는다) → 모루가 땅에 박힌 동안 팔뚝 판이 열린다 → 망치 휘두르기(부채꼴 — 구르기로 피한다)
//       → 식어 가는 쇳물 줄 너머로 꾀어내면 발이 쇳물에 굳어 고꾸라진다 → 그동안 가슴 화덕 판이 열린다.
// 판이 남아 있으면 몸은 조금만 맞는다(smithTake). 판을 다 깨면 제대로 맞는다.
import { face, hitOf, hurt } from './core';
import { DT, type Entity, type World } from './rules';

export const SMITH = {
  hp: 5.5, // 기존 보스 체력의 배수(SKINS raid_smith)
  body: 0.6, // 몸 반지름(m): 이만큼 더 멀리서도 칼이 닿는다(core canHit). 사람 크기 덩치(키 약 2.6m, 사용자 2026-12-01 — 범위는 거인 때의 약 0.42배)
  armor: [0.12, 0.4, 1], // 깬 판 수(0·1·2)마다 몸에 들어가는 피해 몫
  weak: 1.5, // 판이 이미 깨진 자리가 열렸을 때(박힌 팔·고꾸라짐) 몸에 들어가는 배율
  plate: { arm: 0.07, furnace: 0.09 }, // 판 체력(보스 최대 체력의 몫)
  stagger: 1.2, // 판이 깨지면 휘청이는 초
  rest: 1.6, // 기술 사이 쉬는 초
  slam: { cd: 14, wind: 1.6, stuck: 6, pull: 0.6, side: -0.62, from: 1.2, to: 3.6, half: 0.6, hit: 0.55, reach: 3.6 }, // 모루: 왼팔(side m 옆) 앞쪽 띠
  sweep: { wind: 1.0, swing: 0.5, rec: 0.8, r0: 0.4, r1: 2.2, half: 1.3, hit: 0.42, reach: 1.9 }, // 망치: 앞쪽 부채꼴
  lines: { from: 1.3, len: 4, angs: [-0.4, 0, 0.4], hot: 5, cool: 15, w: 0.4, burn: 0.07, every: 0.5, trip: 1.5 }, // 쇳물 줄: hot초까지 뜨겁고(주인공을 지진다), trip초부터 굳어 가며 발을 붙든다
  down: 5.5, // 고꾸라져 있는 초(화덕 판이 열린다)
  rise: 1.2,
};

export type SmithPhase = 'idle' | 'slamWind' | 'slamStuck' | 'slamPull' | 'sweepWind' | 'sweepSwing' | 'sweepRec' | 'down' | 'rise' | 'stagger';
export type MoltenLine = { x: number; z: number; dx: number; dz: number; age: number };
export type SmithState = {
  phase: SmithPhase;
  t: number; // 이 단계에서 흐른 초
  rest: number;
  slamCd: number; // 다음 모루 내려치기까지(초)
  plates: { arm: number; furnace: number }; // 남은 체력(0 = 깨졌다)
  max: { arm: number; furnace: number };
  hits: { arm: number; furnace: number }; // 맞은 횟수(그림이 번쩍인다)
  lines: MoltenLine[];
  burnT: number;
  events: ('slam' | 'swing' | 'break_arm' | 'break_furnace' | 'trip' | 'rise')[];
};
const states = new WeakMap<World, SmithState>();
export const smithState = (w: World) => states.get(w) ?? null;

function stateOf(w: World, e: Entity): SmithState {
  let s = states.get(w);
  if (!s) {
    const max = { arm: Math.round(e.maxHp * SMITH.plate.arm), furnace: Math.round(e.maxHp * SMITH.plate.furnace) };
    s = { phase: 'idle', t: 0, rest: SMITH.rest, slamCd: 0, plates: { ...max }, max, hits: { arm: 0, furnace: 0 }, lines: [], burnT: 0, events: [] };
    states.set(w, s);
  }
  return s;
}
const to = (s: SmithState, phase: SmithPhase) => Object.assign(s, { phase, t: 0 });
const ahead = (e: Entity, fwd: number, side = 0): [number, number] => [e.x + Math.sin(e.facing) * fwd + Math.cos(e.facing) * side, e.z + Math.cos(e.facing) * fwd - Math.sin(e.facing) * side];
// 대장장이 몸 기준 좌표(앞 = 바라보는 쪽, 옆 = 오른쪽 +)
const local = (e: Entity, x: number, z: number) => {
  const [dx, dz] = [x - e.x, z - e.z];
  return { fwd: dx * Math.sin(e.facing) + dz * Math.cos(e.facing), side: dx * Math.cos(e.facing) - dz * Math.sin(e.facing) };
};
// 점에서 쇳물 줄까지의 거리
const lineDist = (l: MoltenLine, x: number, z: number) => {
  const k = Math.max(0, Math.min(SMITH.lines.len, (x - l.x) * l.dx + (z - l.z) * l.dz));
  return Math.hypot(x - l.x - l.dx * k, z - l.z - l.dz * k);
};

// world.ts act에서 부른다. true = 이번 틱은 이것으로 끝(평소 걷기·휘두르기를 건너뛴다). 걷기(쫓기)는 false로 평소대로
export function blacksmith(w: World, e: Entity, t: Entity | null): boolean {
  const s = stateOf(w, e);
  const hero = w.entities[0];
  if (!t && hero.state !== 'dead') [e.target, t] = [0, hero];
  s.t += DT;
  s.slamCd = Math.max(0, s.slamCd - DT);
  if (s.phase === 'down' || s.phase === 'stagger') to(s, s.phase === 'down' ? 'rise' : 'idle'); // 기절(stunT)이 풀렸다 — 그동안 act가 불리지 않았다
  if (s.phase === 'rise') {
    if (s.t >= SMITH.rise) to(s, 'idle'), s.events.push('rise');
    return true;
  }
  if (s.phase === 'slamWind') {
    if (s.t < SMITH.slam.wind) return true;
    s.events.push('slam');
    if (hero.state !== 'dead') {
      const p = local(e, hero.x, hero.z);
      if (p.fwd >= SMITH.slam.from - 1 && p.fwd <= SMITH.slam.to && Math.abs(p.side - SMITH.slam.side) <= SMITH.slam.half) hurt(w, hero, hitOf(w, e, 2.2, SMITH.slam.hit), e);
    }
    const [ox, oz] = ahead(e, SMITH.lines.from, SMITH.slam.side);
    for (const a of SMITH.lines.angs) s.lines.push({ x: ox, z: oz, dx: Math.sin(e.facing + a), dz: Math.cos(e.facing + a), age: 0 });
    to(s, 'slamStuck');
    s.slamCd = SMITH.slam.cd;
    return true;
  }
  if (s.phase === 'slamStuck') {
    if (s.t >= SMITH.slam.stuck) to(s, 'slamPull');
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
      if (hero.state !== 'dead' && d >= SMITH.sweep.r0 && d <= SMITH.sweep.r1 + SMITH.body * 0.3 && Math.abs(Math.atan2(p.side, p.fwd)) <= SMITH.sweep.half) hurt(w, hero, hitOf(w, e, 1.8, SMITH.sweep.hit), e); // 구르는 중이면 hurt가 막는다
      to(s, 'sweepRec');
    }
    return true;
  }
  if (s.phase === 'sweepRec') {
    if (s.t >= SMITH.sweep.rec) to(s, 'idle'), (s.rest = SMITH.rest);
    return true;
  }
  // 쫓는 중: 굳어 가는 쇳물 줄을 밟으면 발이 붙들려 고꾸라진다(꾀어내기)
  if (s.lines.some((l) => l.age >= SMITH.lines.trip && l.age < SMITH.lines.cool && lineDist(l, e.x, e.z) <= SMITH.lines.w + 0.3)) {
    s.lines = s.lines.filter((l) => lineDist(l, e.x, e.z) > SMITH.lines.w + 0.3); // 밟은 줄은 굳어 발과 함께 깨진다
    Object.assign(e, { stunT: SMITH.down, path: [], state: 'idle' });
    to(s, 'down');
    s.events.push('trip');
    w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'stunned', age: 0 }); // "약점!"
    return true;
  }
  if (!t || t.state === 'dead') return false;
  const d = Math.hypot(t.x - e.x, t.z - e.z);
  if ((s.rest -= DT) > 0) return d <= SMITH.sweep.reach ? (face(e, t), Object.assign(e, { path: [], state: 'idle' }), true) : false; // 쉬는 동안: 가까우면 노려보며 선다(평범한 근접 공격은 하지 않는다)
  if (d <= SMITH.sweep.reach) return face(e, t), Object.assign(e, { path: [], state: 'idle' }), to(s, 'sweepWind'), true;
  if (d <= SMITH.slam.reach && !s.slamCd) return face(e, t), Object.assign(e, { path: [], state: 'idle' }), to(s, 'slamWind'), true;
  return false;
}

// 쇳물 줄: 식어 가고, 뜨거운 동안 밟은 주인공을 지진다(기절해 있어도 흐른다 — gimmicks.ts에서 매 틱)
export function tickSmith(w: World) {
  const s = states.get(w);
  if (!s) return;
  for (const l of s.lines) l.age += DT;
  s.lines = s.lines.filter((l) => l.age < SMITH.lines.cool);
  const hero = w.entities[0];
  const boss = w.entities.find((e) => e.skin === 'raid_smith' && e.state !== 'dead');
  if ((s.burnT -= DT) <= 0 && boss && hero.state !== 'dead' && s.lines.some((l) => l.age < SMITH.lines.hot && lineDist(l, hero.x, hero.z) <= SMITH.lines.w)) {
    s.burnT = SMITH.lines.every;
    hurt(w, hero, hitOf(w, boss, 0.4, SMITH.lines.burn), boss);
  }
}

// 판이 열렸는가: 모루가 박힌 동안 팔뚝, 고꾸라진 동안 화덕
const openPlate = (s: SmithState): 'arm' | 'furnace' | null => (s.phase === 'slamStuck' ? 'arm' : s.phase === 'down' ? 'furnace' : null);

// core.ts hurt에서 부른다: 몸에 실제로 들어갈 피해(판이 받아 낸 몫은 0)
export function smithTake(w: World, e: Entity, raw: number, hero: boolean): number {
  const s = stateOf(w, e);
  const open = openPlate(s);
  const broken = (s.plates.arm <= 0 ? 1 : 0) + (s.plates.furnace <= 0 ? 1 : 0);
  if (open && s.plates[open] > 0) {
    s.plates[open] = Math.max(0, s.plates[open] - raw);
    s.hits[open]++;
    if (hero && !w.combos.some((c) => c.kind === 'stunned' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'stunned', age: 0 }); // "약점!"
    if (s.plates[open] === 0) {
      s.events.push(open === 'arm' ? 'break_arm' : 'break_furnace');
      if (open === 'arm') Object.assign(e, { stunT: SMITH.stagger }), to(s, 'stagger'); // 팔뚝 판이 깨지면 휘청
    }
    return 0;
  }
  if (open) return Math.round(raw * SMITH.weak); // 이미 깨진 자리가 열렸다
  const k = SMITH.armor[broken];
  if (k < 1 && hero && !w.combos.some((c) => c.kind === 'ward' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'ward', age: 0 }); // 딱지 판에 튕긴다
  return Math.max(1, Math.round(raw * k));
}

