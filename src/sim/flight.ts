// 3막 도망(설계: docs/superpowers/specs/2026-12-01-act3-flight-design.md 3절). three.js·Math.random 금지.
// 대장장이를 쓰러뜨리면 성당 문이 열리고 국왕·근위대장·시민들이 쏟아져 나와 퍼레이드 길을 거꾸로 달린다(out → run).
// 행렬은 주인공을 기다리지 않지만, 주인공이 꼬리에서 lag m 넘게 처지면 멈춰 선다. 길에서 골목 무리가 두 번 튀어나온다(주인공만 노린다).
// 운하 다리 머리에 닿으면 연출(bridge): 행렬은 다리를 건너 성문 앞 광장으로 가고, 근위대장만 주인공 곁에 남는다 → 웨이브 3(hold).
// 다시 온 판(act3 = 5)은 행렬이 이미 건너간 자리에서 시작한다(across): 주인공이 다리 앞 광장에 들어서면 웨이브 3.
// 웨이브 3을 막으면 레터박스(turn): 곁에 남았던 근위대장이 검게 꺾여 두 번째 레이드 보스가 된다(duel, guardcap.ts) → 쓰러뜨리면 fallen.
// 변한 근위대장이 다리를 넘어 건너편 땅(행렬 쪽)에 닿으면 실패(breach): 레터박스로 행렬에 뛰어드는 장면 → 다리 앞에서 처음부터 다시(사용자 2026-12-02 — 야영지로 보내지 않고 금화도 잃지 않는다).
// 쓰러뜨린 뒤(fallen) 주인공이 다리에 오르면 다리 끊기(cut, 레터박스): 날개(flowWings)가 있으면 다리 한가운데서 내리치고 무너지는 다리에서 활강해 건너고,
// 없으면 건너편 끝까지 건너가 돌아서서 밧줄·기둥을 끊는다. 다리 칸은 물(막힘 2)이 되고, 뒤따라오던 감염자 떼는 끊긴 다리 앞에서 멈춘다 → 쫓아가기(chase).
// 행렬은 다리를 건너 성문 앞 광장에서 근위대장 싸움을 지켜본다. 근위대장이 쓰러지면 곧 성문 밖으로 떠나, 다리를 끊을 땐 이미 없다 — 길가엔 검은 자국과 버려진 짐만(사용자 2026-12-02).
// 성문 밖 들판에서 따라잡으면 국왕과 몇 사람만 남았다(설계서 4절 — 줄어든 까닭은 보여 주지 않고, 실력으로 늘거나 줄지 않는다).
// 남은 행렬은 성문 밖으로 빠져나가고(쫓아가기가 시작되면 성문 앞 광장에서 걸어 나간다), 주인공은 성문 밖 들판(outskirts)에서 따라잡는다(사용자 2026-12-02).
// 들판에선 행렬이 길을 따라 지친 걸음으로 서쪽으로 가다 멈춰 선다. 국왕에게 다가가면 따라잡았다(rejoin).
// 따라잡은 뒤 멈춰 선 국왕에게 말을 걸면(몇 마디 — main) turnKing → 레터박스(crown): 국왕이 검은 것을 토하고 검게 물들며 거인이 된다 — 남은 셋은 물러선다(사용자 2026-12-03).
// → 레이드 보스 국왕(king, kingraid.ts). 셋은 들판 서쪽으로 달아나 사라진다. 쓰러뜨리면 end(아무도 남지 않았다).
import { BRIDGE_SQUARE, CANAL, CX, OUTSKIRTS, roadAt } from './capitalmap';
import { spawnNear } from './gimmicks';
import { hasUnique, hurt } from './core';
import { walkable } from './path';
import { startWave } from './siege';
import { DT, GLIDE, type World } from './rules';
import { rollStart } from './abilities';
import { resetGuard } from './guardcap';
import { calmKing, ROYAL } from './kingraid';
import { loop2King, ROYAL2 } from './kingraid2';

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
  // 다리 끊기: 날개면 다리 한가운데(wings)에서, 아니면 건너편 끝(rope)에서. walk m/s로 걸어가 pause초 서 있다가 끊고, after초 뒤 연출이 끝난다
  cut: { wings: [CANAL.x + CANAL.w / 2, 21.5] as [number, number], rope: [CANAL.x - 1.2, 21.5] as [number, number], walk: 4, pause: 0.5, after: 2.5 },
  pack: 6, // 다리를 끊으러 갈 때 다리 앞 광장 동쪽에서 밀려오는 감염자: 연출 동안 다리 머리까지 달려와(rush m/s) 끊긴 다리 앞에서 멈춘다
  packRun: 3.5,
  survivors: [0, 3, 6, 8], // 성문 밖 들판에 남은 사람(0 = 국왕 — 사용자 2026-12-02: 들판에선 서너 명)
  marks: [[21, 20.6], [19.2, 22.3], [17.4, 21], [15.1, 22.6], [13.6, 20.4], [12.2, 21.9]] as [number, number][], // 사라진 사람 자리: 검은 자국과 버려진 짐
  meet: 5, // 국왕에게 이만큼 다가가면 따라잡았다(m)
  field: { from: OUTSKIRTS.w - 30, to: 18, speed: 1.1 },
  crown: 4.5, // 국왕이 변하는 연출(초) // 성문 밖 들판: 국왕이 길 위 x = from에서 to까지 지친 걸음(m/s)으로 간다
  people: 13, // 국왕·근위대장 + 시민 열하나(사용자 2026-12-02: 근위대장과 싸울 때까진 열 명 넘게 있어야 한다)
  path: [[CX + 33.5, 15.6], [CX + 33.5, 21.5], [HEAD, 21.5], [9.5, 21.5]] as [number, number][], // 성당 문 → 큰길 → 다리 머리 → 성문 앞 광장
  guard: [HEAD - 0.3, 19.6] as [number, number], // 근위대장이 남는 자리(다리 머리 북쪽)
  ambush: [{ d: 20, n: 4 }, { d: 35, n: 5 }], // 행렬 머리가 이만큼 왔을 때 꼬리 뒤 골목에서 무리가 튀어나온다
  // 다리 머리에 남은 근위대장도 웨이브 3 동안 싸운다(사용자 2026-12-02): 자리에서 leash m 안의 감염자에게 다가가 every초마다 벤다(그 적 최대 체력의 hit 몫 — 졸개는 세 번)
  ally: { leash: 8, speed: 3.2, reach: 1.4, every: 0.9, hit: 0.34 },
};
const LEN = FLIGHT.path.slice(1).map((p, i) => Math.hypot(p[0] - FLIGHT.path[i][0], p[1] - FLIGHT.path[i][1]));
const AT_HEAD = LEN[0] + LEN[1]; // 다리 머리까지 거리
const END = LEN.reduce((a, b) => a + b, 0);

export type FlightPhase = 'out' | 'run' | 'bridge' | 'hold' | 'across' | 'turn' | 'duel' | 'breach' | 'fallen' | 'cut' | 'chase' | 'rejoin' | 'crown' | 'king' | 'end'; // crown·king·end = 성문 밖 들판의 국왕
export type Ally = { x: number; z: number; face: number; cd: number; swings: number; moving: boolean }; // swings = 지금까지 휘두른 수(그림이 휘두르기를 처음부터 튼다)
export type Flight = { phase: FlightPhase; t: number; d: number; wait: boolean; ambushed: number; ally?: Ally; wings?: boolean; stood?: number; snap?: number; pack?: number[]; field?: boolean }; // field = 성문 밖 들판의 행렬 // pack = 뒤따라오는 떼 번호 // 다리 끊기: 날개로, 끊을 자리에 선 때, 끊은 때(초)

export function startFlight(w: World) {
  w.flight = { phase: 'out', t: 0, d: 0, wait: false, ambushed: 0 };
}
// 다시 온 판: 행렬은 이미 다리를 건넜고 근위대장은 다리 머리에서 기다린다
export function restoreFlight(w: World) {
  w.flight = { phase: 'across', t: 0, d: END + FLIGHT.gap * FLIGHT.people, wait: false, ambushed: FLIGHT.ambush.length };
}
// 다리를 끊은 뒤 다시 온 판: 다리는 끊겨 있고 행렬(남은 사람)은 이미 성문 밖. met = 이미 따라잡았다
export function restoreChase(w: World, met: boolean) {
  w.flight = { phase: met ? 'rejoin' : 'chase', t: GONE, d: END + FLIGHT.gap * FLIGHT.people, wait: false, ambushed: FLIGHT.ambush.length };
  breakBridge(w);
}
const GONE = 60; // 쫓아가기가 이만큼(초) 지났으면 행렬은 성문을 다 빠져나갔다
// 성문 밖 들판: 남은 행렬이 길 위를 간다(met = 이미 따라잡았다 — 멈춰 선 자리에서)
export function startField(w: World, met: boolean) {
  const F = FLIGHT.field;
  w.flight = { phase: met ? 'rejoin' : 'chase', t: 0, d: met ? F.from - F.to : 0, wait: false, ambushed: FLIGHT.ambush.length, field: true };
  // 국왕에게 말을 거는 자리: 행렬이 멈춰 서는 곳(그림은 행렬 카드가 그린다). 열림 = 아직(걸어가는 중)·이미 말을 걸었다
  w.chests.push({ id: w.chests.length, x: Math.floor(F.to), z: Math.floor(roadAt(F.to) + 0.5), open: true, kind: 'king' });
}
// 멈춰 선 국왕과 이야기를 마쳤다: 변하기 시작한다(crown)
export function turnKing(w: World) {
  const f = w.flight;
  if (!f?.field || f.phase !== 'rejoin') return;
  Object.assign(f, { phase: 'crown', t: 0 });
  const ch = w.chests.find((c) => c.kind === 'king');
  if (ch) ch.open = true;
}
export const flightCine = (f: Flight | null) => !!f && (f.phase === 'out' || f.phase === 'bridge' || f.phase === 'turn' || f.phase === 'breach' || f.phase === 'cut' || f.phase === 'crown');
export const bridgeCells = (w: World) => Array.from({ length: CANAL.w * (CANAL.bridge[1] - CANAL.bridge[0]) }, (_, i) => (CANAL.bridge[0] + Math.floor(i / CANAL.w)) * w.grid.w + CANAL.x + (i % CANAL.w));
// 다리 칸은 물이 되고, 성문 밖 길 끝 출구는 원정대 천막 대신 행렬이 간 성문 밖 들판으로
const breakBridge = (w: World) => (bridgeCells(w).forEach((i) => (w.grid.blocked[i] = 2)), w.exits.forEach((e) => e.to === 'tent' && (e.to = 'outskirts')));
const onBridge = (x: number, z: number) => x >= CANAL.x && x < CANAL.x + CANAL.w && z >= CANAL.bridge[0] && z < CANAL.bridge[1];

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
export type Runner = { x: number; z: number; face: number; moving: boolean; shown: boolean; dark?: number; swings?: number; vomit?: number }; // dark = 검게 물드는 정도(근위대장이 변할 때), vomit = 국왕이 검은 것을 토하기 시작한 뒤 초
export function flightSpots(w: World): Runner[] {
  const f = w.flight;
  if (!f) return [];
  if (f.field) return fieldSpots(f);
  const g = f.phase === 'breach' ? w.entities.find((e) => e.skin === 'raid_guard' && e.state !== 'dead') : undefined;
  const moving = (f.phase === 'out' || f.phase === 'run' || f.phase === 'bridge' || f.phase === 'hold') && !f.wait;
  return Array.from({ length: FLIGHT.people }, (_, i) => {
    const a = f.ally;
    if (i === 1 && f.phase !== 'out' && f.phase !== 'run') return { x: a?.x ?? FLIGHT.guard[0], z: a?.z ?? FLIGHT.guard[1], face: a?.face ?? Math.PI / 2, moving: !!a?.moving, swings: a?.swings ?? 0, shown: f.phase === 'bridge' || f.phase === 'hold' || f.phase === 'across' || f.phase === 'turn', dark: f.phase === 'turn' ? Math.min(1, f.t / FLIGHT.turn) : 0 }; // 동쪽(밀려오는 쪽)을 본다. 변하면 보스가 그 자리를 잇는다
    if (f.phase === 'cut' || f.phase === 'chase' || f.phase === 'rejoin') return { x: 0, z: 0, face: 0, moving: false, shown: false }; // 이미 성문 밖으로 떠났다
    const k = i < 1 ? i : i - 1; // 근위대장이 빠진 자리를 당긴다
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
    if (f.phase === 'fallen') {
      // 근위대장이 쓰러지자 성문 앞 광장에서 성문 밖으로 걸어 나간다(성문 다리를 건너 맨 서쪽 끝에서 사라진다)
      const gx = x - f.t * FLIGHT.speed;
      return { x: gx, z, face: -Math.PI / 2, moving: true, shown: d > 0 && gx > 1 };
    }
    return { x, z, face: Math.atan2(p.dx, p.dz), moving: moving && !arrived && d > 0, shown: d > 0 };
  });
}
// 성문 밖 들판의 남은 행렬: 국왕이 앞, 셋이 뒤(동쪽)에서 길을 따라 서쪽으로
function fieldSpots(f: Flight): Runner[] {
  const F = FLIGHT.field;
  return Array.from({ length: FLIGHT.people }, (_, i) => {
    const k = FLIGHT.survivors.indexOf(i);
    if (k < 0) return { x: 0, z: 0, face: 0, moving: false, shown: false };
    const x = F.from - f.d + k * FLIGHT.gap * 1.2;
    const side = k ? (k % 2 ? 0.6 : -0.6) : 0;
    const [kx, kz] = [F.from - f.d, roadAt(F.from - f.d) + 0.5];
    if (!k) return { x: kx, z: kz, face: f.phase === 'crown' ? Math.PI / 4 : -Math.PI / 2, /* 토할 땐 화면 쪽으로 몸을 돌린다 */ moving: f.d < F.from - F.to, shown: f.phase !== 'king' && f.phase !== 'end', dark: f.phase === 'crown' ? Math.min(1, f.t / FLIGHT.crown) : 0, ...(f.phase === 'crown' && { vomit: f.t }) }; // 변하면 보스가 그 자리를 잇는다
    const z = roadAt(x) + 0.5 + side;
    if (f.phase === 'crown') { const back = Math.min(f.t, 1.6) * 0.9, n = Math.hypot(x - kx, z - kz) || 1; return { x: x + ((x - kx) / n) * back, z: z + ((z - kz) / n) * back, face: Math.atan2(kx - x, kz - z), moving: f.t < 1.6, shown: true }; } // 놀라 물러선다
    if (f.phase === 'king' || f.phase === 'end') { const gx = x - f.t * 4; return { x: gx, z: roadAt(gx) + 0.5 + side, face: -Math.PI / 2, moving: true, shown: f.phase === 'king' && gx > 3 }; } // 들판 서쪽으로 달아난다
    return { x, z, face: -Math.PI / 2, moving: f.d < F.from - F.to, shown: true };
  });
}

export function tickFlight(w: World) {
  const f = w.flight;
  if (!f) return;
  f.t += DT;
  const hero = w.entities[0];
  if (f.field) {
    const F = FLIGHT.field;
    f.d = Math.min(F.from - F.to, f.d + F.speed * DT);
    const king = flightSpots(w)[0];
    if (f.phase === 'chase' && Math.hypot(king.x - hero.x, king.z - hero.z) <= FLIGHT.meet) Object.assign(f, { phase: 'rejoin', t: 0 }); // 따라잡았다
    const talk = w.chests.find((c) => c.kind === 'king');
    if (talk && f.phase === 'rejoin' && f.d >= F.from - F.to) talk.open = false; // 멈춰 섰다: 말을 걸 수 있다
    if (f.phase === 'crown' && f.t >= FLIGHT.crown) {
      const e = spawnNear(w, 'boss', king.x, king.z, 0.01, -1, 'raid_king');
      if (e) e.facing = Math.atan2(hero.x - e.x, hero.z - e.z);
      if (e && loop2King(w)) Object.assign(e, { hp: Math.round((e.maxHp * ROYAL2.hp) / ROYAL.hp), maxHp: Math.round((e.maxHp * ROYAL2.hp) / ROYAL.hp), bars: ROYAL2.hp }); // 2회차: 9배
      Object.assign(f, { phase: 'king', t: 0 });
    }
    if (f.phase === 'king' && w.entities.some((e) => e.skin === 'raid_king' && e.state === 'dead')) calmKing(w), Object.assign(f, { phase: 'end', t: 0 }); // 아무도 남지 않았다
    return;
  }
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
  if (f.phase === 'fallen' && onBridge(hero.x, hero.z) && hero.state !== 'dead') {
    Object.assign(f, { phase: 'cut', t: 0, wings: hasUnique(w, 'flowWings') });
    f.pack = Array.from({ length: FLIGHT.pack }, (_, i) => spawnNear(w, 'minion', BRIDGE_SQUARE.x + 8, 18 + i * 1.3, 0.8)?.id ?? -1).filter((id) => id >= 0); // 뒤따라오던 떼
  }
  if (f.phase === 'cut') cut(w, f);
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

// 다리 끊기 한 틱(레터박스): 끊을 자리로 걸어가 서고 → 끊는다(다리 칸이 물이 되고 감염자 떼가 밀려온다, 날개면 무너지는 다리에서 활강) → after초 뒤 쫓아가기
function cut(w: World, f: Flight) {
  const hero = w.entities[0];
  const C = FLIGHT.cut;
  // 떼는 연출 동안(다른 것은 멈춰 있다) 다리 머리까지 달려와 물가에 늘어선다
  (f.pack ?? []).forEach((id, i) => {
    const e = w.entities[id];
    const [tx, tz] = [HEAD - 0.6 + (i % 2) * 0.9, 19.6 + i * 0.7];
    const d = Math.hypot(tx - e.x, tz - e.z);
    if (e.state === 'dead') return;
    if (d < 0.05) return void Object.assign(e, { state: 'idle', path: [], facing: -Math.PI / 2 }); // 끊긴 다리 너머를 본다
    const k = Math.min(1, (FLIGHT.packRun * DT) / d);
    Object.assign(e, { x: e.x + (tx - e.x) * k, z: e.z + (tz - e.z) * k, facing: Math.atan2(tx - e.x, tz - e.z), state: 'move', path: [] });
  });
  const [tx, tz] = f.wings ? C.wings : C.rope;
  if (f.snap === undefined) {
    const d = Math.hypot(tx - hero.x, tz - hero.z);
    hero.path = [];
    if (d > 0.05) {
      const k = Math.min(1, (C.walk * DT) / d);
      return void Object.assign(hero, { x: hero.x + (tx - hero.x) * k, z: hero.z + (tz - hero.z) * k, facing: Math.atan2(tx - hero.x, tz - hero.z), state: 'move', phase: 'none' });
    }
    Object.assign(hero, { state: 'idle', facing: f.wings ? -Math.PI / 2 : Math.PI / 2 }); // 날개: 건너편(서쪽)을, 밧줄: 끊을 다리(동쪽)를 본다
    f.stood ??= f.t;
    if (f.t - f.stood < C.pause) return;
    f.snap = f.t;
    breakBridge(w);
    // 다리 앞에 떨어진 전리품(근위대장의 전설 등)은 건너편 물가로 — 끊긴 다리 너머에 두고 가지 않게
    w.items.filter((it) => it.x >= CANAL.x && it.x < BRIDGE_SQUARE.x + BRIDGE_SQUARE.w).forEach((it, k) => Object.assign(it, { x: CANAL.x - 2.5 - (k % 3) * 0.7, z: 20.3 + Math.floor(k / 3) * 0.6 }));
    if (f.wings) (w.rollCd = 0), rollStart(w, hero, hero.x - GLIDE.dist, hero.z); // 무너지는 다리를 박차고 건너편으로
    return;
  }
  if (f.t - f.snap >= C.after) Object.assign(f, { phase: 'chase', t: 0 });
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
