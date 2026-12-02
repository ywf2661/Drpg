// 3막 도망(설계: docs/superpowers/specs/2026-12-01-act3-flight-design.md 3절). three.js·Math.random 금지.
// 대장장이를 쓰러뜨리면 성당 문이 열리고 국왕·근위대장·시민들이 쏟아져 나와 퍼레이드 길을 거꾸로 달린다(out → run).
// 행렬은 주인공을 기다리지 않지만, 주인공이 꼬리에서 lag m 넘게 처지면 멈춰 선다. 길에서 골목 무리가 두 번 튀어나온다(주인공만 노린다).
// 운하 다리 머리에 닿으면 연출(bridge): 행렬은 다리를 건너 성문 앞 광장으로 가고, 근위대장만 주인공 곁에 남는다 → 웨이브 3(hold).
// 다시 온 판(act3 = 5)은 행렬이 이미 건너간 자리에서 시작한다(across): 주인공이 다리 앞 광장에 들어서면 웨이브 3.
// 웨이브 3을 막으면 레터박스(turn): 곁에 남았던 근위대장이 검게 꺾여 두 번째 레이드 보스가 된다(duel, guardcap.ts) → 쓰러뜨리면 fallen.
// ponytail: 다리 끊기·날개로 쫓아가기·행렬이 줄어드는 것은 다음 조각
import { BRIDGE_SQUARE, CANAL, CX } from './capitalmap';
import { spawnNear } from './gimmicks';
import { startWave } from './siege';
import { DT, type World } from './rules';

const HEAD = CANAL.x + CANAL.w + 1.5; // 다리 머리(동쪽 끝) x
export const FLIGHT = {
  speed: 3, // 행렬이 달리는 빠르기(m/s, 주인공은 4)
  gap: 1.1, // 앞사람과의 거리(m)
  lag: 9, // 주인공이 꼬리보다 이만큼 넘게 뒤(동쪽)에 있으면 멈춰 선다(m)
  out: 3.5, // 성당에서 쏟아져 나오는 연출(초)
  bridge: 3.5, // 다리 앞 연출(초)
  turn: 3.5, // 근위대장이 변하는 연출(초)
  people: 10, // 국왕·근위대장 + 시민 여덟
  path: [[CX + 33.5, 15.6], [CX + 33.5, 21.5], [HEAD, 21.5], [9.5, 21.5]] as [number, number][], // 성당 문 → 큰길 → 다리 머리 → 성문 앞 광장
  guard: [HEAD - 0.3, 19.6] as [number, number], // 근위대장이 남는 자리(다리 머리 북쪽)
  ambush: [{ d: 16, n: 4 }, { d: 31, n: 5 }], // 행렬 머리가 이만큼 왔을 때 꼬리 뒤 골목에서 무리가 튀어나온다
};
const LEN = FLIGHT.path.slice(1).map((p, i) => Math.hypot(p[0] - FLIGHT.path[i][0], p[1] - FLIGHT.path[i][1]));
const AT_HEAD = LEN[0] + LEN[1]; // 다리 머리까지 거리
const END = LEN.reduce((a, b) => a + b, 0);

export type FlightPhase = 'out' | 'run' | 'bridge' | 'hold' | 'across' | 'turn' | 'duel' | 'fallen';
export type Flight = { phase: FlightPhase; t: number; d: number; wait: boolean; ambushed: number };

export function startFlight(w: World) {
  w.flight = { phase: 'out', t: 0, d: 0, wait: false, ambushed: 0 };
}
// 다시 온 판: 행렬은 이미 다리를 건넜고 근위대장은 다리 머리에서 기다린다
export function restoreFlight(w: World) {
  w.flight = { phase: 'across', t: 0, d: END + FLIGHT.gap * FLIGHT.people, wait: false, ambushed: FLIGHT.ambush.length };
}
export const flightCine = (f: Flight | null) => !!f && (f.phase === 'out' || f.phase === 'bridge' || f.phase === 'turn');

// 길 위 d m 자리와 가는 방향
function at(d: number): { x: number; z: number; dx: number; dz: number } {
  const p = FLIGHT.path;
  let left = Math.max(0, d);
  for (let i = 0; i < LEN.length; i++) {
    const [dx, dz] = [(p[i + 1][0] - p[i][0]) / LEN[i], (p[i + 1][1] - p[i][1]) / LEN[i]];
    if (left <= LEN[i] || i === LEN.length - 1) {
      const k = Math.min(left, LEN[i]);
      return { x: p[i][0] + dx * k, z: p[i][1] + dz * k, dx, dz };
    }
    left -= LEN[i];
  }
  return { x: p[0][0], z: p[0][1], dx: 0, dz: 1 };
}

// 사람마다 자리(0 = 국왕, 1 = 근위대장, 나머지 시민). out 전엔 성당 문 안(보이지 않음), 다리 앞부터 근위대장은 다리 머리에
export type Runner = { x: number; z: number; face: number; moving: boolean; shown: boolean; dark?: number }; // dark = 검게 물드는 정도(근위대장이 변할 때)
export function flightSpots(w: World): Runner[] {
  const f = w.flight;
  if (!f) return [];
  const moving = (f.phase === 'out' || f.phase === 'run' || f.phase === 'bridge' || f.phase === 'hold') && !f.wait;
  return Array.from({ length: FLIGHT.people }, (_, i) => {
    if (i === 1 && f.phase !== 'out' && f.phase !== 'run') return { x: FLIGHT.guard[0], z: FLIGHT.guard[1], face: Math.PI / 2, moving: false, shown: f.phase !== 'duel' && f.phase !== 'fallen', dark: f.phase === 'turn' ? Math.min(1, f.t / FLIGHT.turn) : 0 }; // 동쪽(밀려오는 쪽)을 본다. 변하면 보스가 그 자리를 잇는다
    const k = i < 1 ? i : i - 1; // 근위대장이 빠지면 그 자리를 당긴다
    const d = f.d - (f.phase === 'out' || f.phase === 'run' ? i : k) * FLIGHT.gap;
    const p = at(Math.min(d, END - k * 0.6));
    const side = ((i % 3) - 1) * 0.7; // 세 줄로
    const arrived = d >= END - k * 0.6;
    return { x: p.x - p.dz * side, z: p.z + p.dx * side, face: Math.atan2(p.dx, p.dz), moving: moving && !arrived && d > 0, shown: d > 0 };
  });
}

export function tickFlight(w: World) {
  const f = w.flight;
  if (!f) return;
  f.t += DT;
  const hero = w.entities[0];
  if (f.phase === 'out' || f.phase === 'run') {
    const tail = at(f.d - (FLIGHT.people - 1) * FLIGHT.gap);
    f.wait = f.phase === 'run' && tail.dz === 0 && hero.x - tail.x > FLIGHT.lag; // 큰길에 든 뒤에만 기다린다
    if (!f.wait) f.d = Math.min(AT_HEAD, f.d + FLIGHT.speed * DT);
    if (f.phase === 'out' && f.t >= FLIGHT.out) Object.assign(f, { phase: 'run', t: 0 });
    for (const a of FLIGHT.ambush.slice(f.ambushed))
      if (f.d >= a.d) {
        f.ambushed++;
        const p = at(f.d - FLIGHT.people * FLIGHT.gap - 3); // 꼬리 뒤(주인공 곁)
        for (let i = 0; i < a.n; i++) spawnNear(w, 'minion', p.x, p.z + (i % 2 ? 2.5 : -2.5), 1.2); // 길 양옆 골목에서(주인공을 노린다)
      }
    if (f.d >= AT_HEAD && f.phase === 'run') Object.assign(f, { phase: 'bridge', t: 0 });
    return;
  }
  if (f.phase === 'hold' && w.siege && !w.siege.on && w.siege.cleared >= 3) Object.assign(f, { phase: 'turn', t: 0 }); // 웨이브 3을 막았다
  if (f.phase === 'turn' && f.t >= FLIGHT.turn) {
    spawnNear(w, 'boss', FLIGHT.guard[0], FLIGHT.guard[1], 0.01, -1, 'raid_guard');
    Object.assign(f, { phase: 'duel', t: 0 });
  }
  if (f.phase === 'duel' && w.entities.some((e) => e.skin === 'raid_guard' && e.state === 'dead')) Object.assign(f, { phase: 'fallen', t: 0 });
  if (f.phase !== 'across') f.d = Math.min(END + FLIGHT.gap * FLIGHT.people, f.d + FLIGHT.speed * DT); // 행렬은 다리를 건너 성문 앞 광장으로
  if (f.phase === 'bridge' && f.t >= FLIGHT.bridge && startWave(w, 3)) Object.assign(f, { phase: 'hold', t: 0 });
  if (f.phase === 'across' && hero.x >= BRIDGE_SQUARE.x && hero.x < BRIDGE_SQUARE.x + BRIDGE_SQUARE.w && startWave(w, 3)) Object.assign(f, { phase: 'hold', t: 0 });
}
