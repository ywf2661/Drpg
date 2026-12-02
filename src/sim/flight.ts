// 3막 도망(설계: docs/superpowers/specs/2026-12-01-act3-flight-design.md 3절). three.js·Math.random 금지.
// 대장장이를 쓰러뜨리면 성당 문이 열리고 국왕·근위대장·시민들이 쏟아져 나와 퍼레이드 길을 거꾸로 달린다(out → run).
// 행렬은 주인공을 기다리지 않지만, 주인공이 꼬리에서 lag m 넘게 처지면 멈춰 선다. 길에서 골목 무리가 두 번 튀어나온다(주인공만 노린다).
// 운하 다리 머리에 닿으면 연출(bridge): 행렬은 다리를 건너 성문 앞 광장으로 가고, 근위대장만 주인공 곁에 남는다 → 웨이브 3(hold).
// 다시 온 판(act3 = 5)은 행렬이 이미 건너간 자리에서 시작한다(across): 주인공이 다리 앞 광장에 들어서면 웨이브 3.
// 웨이브 3을 막으면 레터박스(turn): 곁에 남았던 근위대장이 검게 꺾여 두 번째 레이드 보스가 된다(duel, guardcap.ts) → 쓰러뜨리면 fallen.
// 변한 근위대장이 다리를 넘어 건너편 땅(행렬 쪽)에 닿으면 실패(breach): 레터박스로 행렬에 뛰어드는 장면 → 다리 앞에서 처음부터 다시(사용자 2026-12-02 — 야영지로 보내지 않고 금화도 잃지 않는다).
// ponytail: 다리 끊기·날개로 쫓아가기·행렬이 줄어드는 것은 다음 조각
import { BRIDGE_SQUARE, CANAL, CX } from './capitalmap';
import { spawnNear } from './gimmicks';
import { hurt } from './core';
import { walkable } from './path';
import { startWave } from './siege';
import { DT, type World } from './rules';
import { resetGuard } from './guardcap';

const HEAD = CANAL.x + CANAL.w + 1.5; // 다리 머리(동쪽 끝) x
export const FLIGHT = {
  speed: 3, // 행렬이 달리는 빠르기(m/s, 주인공은 4)
  gap: 1.1, // 앞사람과의 거리(m)
  lag: 9, // 주인공이 꼬리보다 이만큼 넘게 뒤(동쪽)에 있으면 멈춰 선다(m)
  out: 3.5, // 성당에서 쏟아져 나오는 연출(초)
  bridge: 3.5, // 다리 앞 연출(초)
  turn: 3.5, // 근위대장이 변하는 연출(초)
  breach: 3, // 다리를 넘은 근위대장이 행렬로 뛰어드는 연출(초) → 다시
  rush: 4.5, // 그때 달리는 빠르기(m/s)
  retry: [HEAD + 3, 21.5] as [number, number], // 다시 할 때 주인공 자리(다리 머리 동쪽)
  people: 10, // 국왕·근위대장 + 시민 여덟
  path: [[CX + 33.5, 15.6], [CX + 33.5, 21.5], [HEAD, 21.5], [9.5, 21.5]] as [number, number][], // 성당 문 → 큰길 → 다리 머리 → 성문 앞 광장
  guard: [HEAD - 0.3, 19.6] as [number, number], // 근위대장이 남는 자리(다리 머리 북쪽)
  ambush: [{ d: 16, n: 4 }, { d: 31, n: 5 }], // 행렬 머리가 이만큼 왔을 때 꼬리 뒤 골목에서 무리가 튀어나온다
  // 다리 머리에 남은 근위대장도 웨이브 3 동안 싸운다(사용자 2026-12-02): 자리에서 leash m 안의 감염자에게 다가가 every초마다 벤다(그 적 최대 체력의 hit 몫 — 졸개는 세 번)
  ally: { leash: 5, speed: 3.2, reach: 1.4, every: 0.9, hit: 0.34 },
};
const LEN = FLIGHT.path.slice(1).map((p, i) => Math.hypot(p[0] - FLIGHT.path[i][0], p[1] - FLIGHT.path[i][1]));
const AT_HEAD = LEN[0] + LEN[1]; // 다리 머리까지 거리
const END = LEN.reduce((a, b) => a + b, 0);

export type FlightPhase = 'out' | 'run' | 'bridge' | 'hold' | 'across' | 'turn' | 'duel' | 'breach' | 'fallen';
export type Ally = { x: number; z: number; face: number; cd: number; swings: number; moving: boolean }; // swings = 지금까지 휘두른 수(그림이 휘두르기를 처음부터 튼다)
export type Flight = { phase: FlightPhase; t: number; d: number; wait: boolean; ambushed: number; ally?: Ally };

export function startFlight(w: World) {
  w.flight = { phase: 'out', t: 0, d: 0, wait: false, ambushed: 0 };
}
// 다시 온 판: 행렬은 이미 다리를 건넜고 근위대장은 다리 머리에서 기다린다
export function restoreFlight(w: World) {
  w.flight = { phase: 'across', t: 0, d: END + FLIGHT.gap * FLIGHT.people, wait: false, ambushed: FLIGHT.ambush.length };
}
export const flightCine = (f: Flight | null) => !!f && (f.phase === 'out' || f.phase === 'bridge' || f.phase === 'turn' || f.phase === 'breach');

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
export type Runner = { x: number; z: number; face: number; moving: boolean; shown: boolean; dark?: number; swings?: number }; // dark = 검게 물드는 정도(근위대장이 변할 때)
export function flightSpots(w: World): Runner[] {
  const f = w.flight;
  if (!f) return [];
  const g = f.phase === 'breach' ? w.entities.find((e) => e.skin === 'raid_guard' && e.state !== 'dead') : undefined;
  const moving = (f.phase === 'out' || f.phase === 'run' || f.phase === 'bridge' || f.phase === 'hold') && !f.wait;
  return Array.from({ length: FLIGHT.people }, (_, i) => {
    const a = f.ally;
    if (i === 1 && f.phase !== 'out' && f.phase !== 'run') return { x: a?.x ?? FLIGHT.guard[0], z: a?.z ?? FLIGHT.guard[1], face: a?.face ?? Math.PI / 2, moving: !!a?.moving, swings: a?.swings ?? 0, shown: f.phase !== 'duel' && f.phase !== 'breach' && f.phase !== 'fallen', dark: f.phase === 'turn' ? Math.min(1, f.t / FLIGHT.turn) : 0 }; // 동쪽(밀려오는 쪽)을 본다. 변하면 보스가 그 자리를 잇는다
    const k = i < 1 ? i : i - 1; // 근위대장이 빠지면 그 자리를 당긴다
    const d = f.d - (f.phase === 'out' || f.phase === 'run' ? i : k) * FLIGHT.gap;
    const p = at(Math.min(d, END - k * 0.6));
    const side = ((i % 3) - 1) * 0.7; // 세 줄로
    const arrived = d >= END - k * 0.6;
    const [x, z] = [p.x - p.dz * side, p.z + p.dx * side];
    if (f.phase === 'breach' && g) {
      // 뛰어드는 근위대장에게서 비명을 지르며 흩어진다
      const [ax, az] = [x - g.x, z - g.z], n = Math.hypot(ax, az) || 1, run = Math.min(f.t, FLIGHT.breach) * 1.6;
      return { x: x + (ax / n) * run, z: z + (az / n) * run, face: Math.atan2(ax, az), moving: true, shown: d > 0 };
    }
    return { x, z, face: Math.atan2(p.dx, p.dz), moving: moving && !arrived && d > 0, shown: d > 0 };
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
  if (f.phase === 'bridge' || f.phase === 'hold' || f.phase === 'across' || f.phase === 'turn') fight(w, f);
  if (f.phase === 'hold' && w.siege && !w.siege.on && w.siege.cleared >= 3) Object.assign(f, { phase: 'turn', t: 0 }); // 웨이브 3을 막았다
  if (f.phase === 'turn' && f.t >= FLIGHT.turn) {
    spawnNear(w, 'boss', f.ally?.x ?? FLIGHT.guard[0], f.ally?.z ?? FLIGHT.guard[1], 0.01, -1, 'raid_guard'); // 싸우던 그 자리에서
    Object.assign(f, { phase: 'duel', t: 0 });
  }
  if (f.phase === 'duel' && w.entities.some((e) => e.skin === 'raid_guard' && e.state === 'dead')) Object.assign(f, { phase: 'fallen', t: 0 });
  const boss = w.entities.find((e) => e.skin === 'raid_guard' && e.state !== 'dead');
  if (f.phase === 'duel' && boss && boss.x < CANAL.x) Object.assign(f, { phase: 'breach', t: 0 }); // 다리를 넘어 행렬 쪽 땅에 닿았다
  if (f.phase === 'breach' && boss) {
    const [tx, tz] = FLIGHT.path[3];
    const d = Math.hypot(tx - boss.x, tz - boss.z) || 1;
    const k = Math.min(1, (FLIGHT.rush * DT) / d);
    Object.assign(boss, { x: boss.x + (tx - boss.x) * k, z: boss.z + (tz - boss.z) * k, facing: Math.atan2(tx - boss.x, tz - boss.z) });
    if (f.t >= FLIGHT.breach) {
      // 다리 앞에서 처음부터: 근위대장은 체력 가득·제자리, 주인공은 다리 머리 동쪽에 체력 가득
      Object.assign(boss, { x: FLIGHT.guard[0], z: FLIGHT.guard[1], hp: boss.maxHp, path: [], state: 'idle', stunT: 0, facing: Math.PI / 2 });
      resetGuard(w);
      Object.assign(hero, { x: FLIGHT.retry[0], z: FLIGHT.retry[1], hp: hero.maxHp, path: [], state: 'idle', target: null });
      Object.assign(f, { phase: 'duel', t: 0 });
    }
  }
  if (f.phase !== 'across') f.d = Math.min(END + FLIGHT.gap * FLIGHT.people, f.d + FLIGHT.speed * DT); // 행렬은 다리를 건너 성문 앞 광장으로
  if (f.phase === 'bridge' && f.t >= FLIGHT.bridge && startWave(w, 3)) Object.assign(f, { phase: 'hold', t: 0 });
  if (f.phase === 'across' && hero.x >= BRIDGE_SQUARE.x && hero.x < BRIDGE_SQUARE.x + BRIDGE_SQUARE.w && startWave(w, 3)) Object.assign(f, { phase: 'hold', t: 0 });
}

// 다리 머리의 근위대장: 웨이브 3 동안 자리 둘레의 감염자를 벤다. 그 밖엔(연출·대기) 자리로 돌아가 동쪽을 본다
function fight(w: World, f: Flight) {
  const A = FLIGHT.ally;
  const [hx, hz] = FLIGHT.guard;
  const a = (f.ally ??= { x: hx, z: hz, face: Math.PI / 2, cd: 0, swings: 0, moving: false });
  a.cd = Math.max(0, a.cd - DT);
  const foe = f.phase !== 'hold' ? null : w.entities.filter((e) => e.kind !== 'hero' && e.state !== 'dead' && Math.hypot(e.x - hx, e.z - hz) <= A.leash).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
  const [tx, tz] = foe ? [foe.x, foe.z] : [hx, hz];
  const d = Math.hypot(tx - a.x, tz - a.z);
  a.moving = false;
  if (d > 0.05) a.face = Math.atan2(tx - a.x, tz - a.z);
  if (!foe) {
    if (d > 0.05) step(w, a, tx, tz, d);
    else a.face = Math.PI / 2;
    return;
  }
  if (d > A.reach) return step(w, a, tx, tz, d);
  if (a.cd > 0) return;
  a.cd = A.every;
  a.swings++;
  hurt(w, foe, Math.max(1, Math.ceil(foe.maxHp * A.hit)));
}
function step(w: World, a: Ally, tx: number, tz: number, d: number) {
  const k = Math.min(d, FLIGHT.ally.speed * DT) / d;
  const [nx, nz] = [a.x + (tx - a.x) * k, a.z + (tz - a.z) * k];
  if (!walkable(w.grid, Math.floor(nx), Math.floor(nz))) return;
  Object.assign(a, { x: nx, z: nz, moving: true });
}
