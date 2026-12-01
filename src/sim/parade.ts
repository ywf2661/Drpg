// 3막 왕도 퍼레이드·수여식(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 1·2절). three.js·Math.random 금지.
// 큰길 양옆과 광장 가장자리에 시민이 늘어서 손을 내민다. 눌러서 손을 잡아 주면 금화를 받지만(chest.wave = 잡은 순서),
// 웨이브 1이 시작될 때 잡은 시민이 그 자리에서 잡은 순서대로 감염자로 일어난다(친절이 재앙이 된다 — siege.ts startWave의 spots).
// 성당 앞에 국왕·근위대장이 서 있고, 가마에서 내린 주인공이 국왕에게 말을 걸면 수여식(main).
import { dropGold } from './core';
import { spawnNear } from './gimmicks';
import type { Cell } from './path';
import { DT, type Chest, type World } from './rules';

export const PARADE = { gold: [8, 14], king: [33, 16] as Cell, guard: [35, 16] as Cell };
// 가마: 성문 다리에서 큰길을 따라 국왕 앞 광장까지 곧장(꺾지 않고) 정해진 속도로 간다. 타는 동안 주인공은 가마 자리에 묶이고,
// 누르면 손이 닿는(reach m 안, 아직 지나치지 않은) 앞줄 시민의 손만 잡는다 — 지나간 사람은 다시 못 잡는다.
// 서면 주인공이 국왕 쪽(alight)으로 내린다. 수여식은 국왕에게 말을 걸어야 시작된다
export const PALANQUIN = { path: [[7.5, 21.5], [33.5, 21.5]] as [number, number][], speed: 1.1, reach: 3.2, behind: 1, alight: [33.5, 19.6] as [number, number] };
export type Ride = { d: number; x: number; z: number; dx: number; dz: number; done: boolean; wait: boolean }; // wait = 다리 건너편에서 주인공이 오르기를 기다린다 // d = 출발점에서 온 거리(m), (dx, dz) = 가는 방향

// 왕도에 오면: 주인공은 성문 밖(해자 건너편)에서 걸어 들어오고, 가마는 다리 건너편에 내려앉아 기다린다(가마를 누르면 board)
export const GATE: [number, number] = [2.5, 21.5];
export const LITTER_CELL: [number, number] = [8, 22]; // 기다리는 가마를 누르는 칸(가마 그림 곁)
export function startRide(w: World) {
  const [[x, z]] = PALANQUIN.path;
  w.palanquin = { d: 0, x, z, dx: 1, dz: 0, done: false, wait: true };
  Object.assign(w.entities[0], { x: GATE[0], z: GATE[1], path: [], state: 'idle', target: null, facing: Math.PI / 2 });
  const [cx, cz] = LITTER_CELL;
  w.chests.push({ id: w.chests.length, x: cx, z: cz, open: false, kind: 'litter' });
  w.grid.blocked[cz * w.grid.w + cx] = 1;
}
// 가마에 오른다: 행진이 시작된다
export function board(w: World) {
  const r = w.palanquin;
  if (!r?.wait) return;
  r.wait = false;
  const ch = w.chests.find((c) => c.kind === 'litter');
  if (ch) (ch.open = true), (w.grid.blocked[ch.z * w.grid.w + ch.x] = 0);
  Object.assign(w.entities[0], { x: r.x, z: r.z, path: [], state: 'idle' });
}

export function tickRide(w: World) {
  const r = w.palanquin;
  if (!r || r.done || r.wait) return;
  r.d += PALANQUIN.speed * DT;
  let left = r.d;
  const p = PALANQUIN.path;
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1];
    const [bx, bz] = p[i];
    const len = Math.hypot(bx - ax, bz - az);
    [r.dx, r.dz] = [(bx - ax) / len, (bz - az) / len];
    if (left <= len || i === p.length - 1) {
      const k = Math.min(1, left / len);
      [r.x, r.z] = [ax + (bx - ax) * k, az + (bz - az) * k];
      r.done = k >= 1;
      break;
    }
    left -= len;
  }
  if (r.done) return void Object.assign(w.entities[0], { x: PALANQUIN.alight[0], z: PALANQUIN.alight[1], path: [], state: 'idle', facing: Math.PI }); // 내린다(국왕 쪽을 본다)
  Object.assign(w.entities[0], { x: r.x, z: r.z, path: [], state: 'idle', facing: Math.atan2(r.dx, r.dz) });
}

// 가마에서 이 시민의 손이 닿는가: 가까이 있고, 이미 지나치지 않았다(가는 방향으로 behind m보다 뒤면 지나쳤다)
export function inReach(w: World, ch: Chest): boolean {
  const r = w.palanquin;
  if (!r || r.done || r.wait || ch.kind !== 'citizen' || ch.open) return false;
  const [ox, oz] = [ch.x + 0.5 - r.x, ch.z + 0.5 - r.z];
  return Math.hypot(ox, oz) <= PALANQUIN.reach && ox * r.dx + oz * r.dz >= -PALANQUIN.behind;
}

// 가마 위에서 누른 상자: 손이 닿는 시민이면 잡는다(걸어가지 않는다)
export function reachHand(w: World, id: number) {
  const ch = w.chests[id];
  if (ch && inReach(w, ch)) (holdHand(w, ch), (w.talk = 'citizen'));
}

// 손잡는 앞줄 시민 자리(번호 = 저장의 hands 값): 큰길 북쪽·남쪽 줄(칸마다), 광장 성당 쪽 양옆. 그 뒤 구경꾼 줄은 렌더만(props.ts)
const ROW = Array.from({ length: 15 }, (_, i) => 9 + i);
export const CROWD: Cell[] = [
  ...ROW.map((x): Cell => [x, 19]),
  ...ROW.map((x): Cell => [x, 23]),
  ...[26, 28, 30, 36, 38, 40].map((x): Cell => [x, 17]),
];

// 시민·국왕·근위대장을 세운다(맵 글자가 아니라 진행에 따라 main이 부른다). held = 저장된 잡은 순서(CROWD 번호)
export function addCrowd(w: World, held: number[], royals: boolean) {
  const put = (x: number, z: number, kind: Chest['kind'], wave?: number) => {
    w.chests.push({ id: w.chests.length, x, z, open: false, kind, ...(wave && { wave }) });
    w.grid.blocked[z * w.grid.w + x] = 1;
  };
  CROWD.forEach(([x, z], i) => put(x, z, 'citizen', held.indexOf(i) + 1 || undefined));
  if (royals) put(...PARADE.king, 'king'), put(...PARADE.guard, 'guard');
}

// 손을 잡는다: 처음이면 순서를 매기고 금화를 흘린다. 이미 잡았으면 false
export function holdHand(w: World, ch: Chest): boolean {
  if (ch.wave || ch.open) return false;
  ch.wave = w.chests.filter((c) => c.kind === 'citizen' && c.wave).length + 1;
  dropGold(w, ch.x + 0.5, ch.z + 1.2, PARADE.gold[0], PARADE.gold[1], w.power);
  return true;
}

// 잡은 시민의 CROWD 번호(잡은 순서대로)
export const handsOf = (w: World) =>
  w.chests
    .filter((c) => c.kind === 'citizen' && c.wave)
    .sort((a, b) => a.wave! - b.wave!)
    .map((c) => CROWD.findIndex(([x, z]) => x === c.x && z === c.z));

// 웨이브가 시작되면 시민은 흩어진다(성당으로 피하거나 — 잡은 시민은 그 자리에서 감염자로). 잡은 시민 자리를 잡은 순서대로 돌려준다
export function disperse(w: World): Cell[] {
  const spots: [number, Cell][] = [];
  for (const c of w.chests)
    if ((c.kind === 'citizen' || c.kind === 'king' || c.kind === 'guard') && !c.open) {
      c.open = true;
      w.grid.blocked[c.z * w.grid.w + c.x] = 0;
      if (c.kind === 'citizen' && c.wave) spots.push([c.wave, [c.x, c.z]]);
    }
  return spots.sort((a, b) => a[0] - b[0]).map(([, s]) => s);
}

// ── 잔치(밤, act3 = 2): 광장에서 레이드 보스가 될 사람들과 이야기한다. 넷 다 나누면 자정 종 → 감염(startInfection)
export const FEAST_HOSTS: { kind: 'blacksmith' | 'bellringer' | 'herbalist'; at: Cell }[] = [
  { kind: 'blacksmith', at: [26, 26] },
  { kind: 'herbalist', at: [39, 26] },
  { kind: 'bellringer', at: [30, 15] },
];
export const addHosts = (w: World) => FEAST_HOSTS.forEach(({ kind, at: [x, z] }) => {
  w.chests.push({ id: w.chests.length, x, z, open: false, kind });
  w.grid.blocked[z * w.grid.w + x] = 1;
});
// 이야기를 나눈 사람(chest.wave = 1): 잔치의 셋 + 근위대장
export const FEAST_TALK = ['blacksmith', 'herbalist', 'bellringer', 'guard'] as const;
export const talkedCount = (w: World) => w.chests.filter((c) => (FEAST_TALK as readonly string[]).includes(c.kind ?? '') && c.wave).length;

// ── 감염: 사람들이 흩어지고(flee초), 손잡은 시민이 잡은 순서대로(아무도 안 잡았으면 성당 문에 가까운 셋) 쓰러졌다가 감염자로 다시 일어난다
export const INFECT = { flee: 1.2, first: 1.8, gap: 0.9, tail: 1.2, fallback: 3 };
export type Infection = { t: number; spots: Cell[]; risen: number };
export function startInfection(w: World) {
  const held = w.chests.filter((c) => c.kind === 'citizen' && c.wave && !c.open).sort((a, b) => a.wave! - b.wave!);
  const [dx, dz] = [33.5, 15];
  const pick = held.length ? held : w.chests.filter((c) => c.kind === 'citizen' && !c.open).sort((a, b) => Math.hypot(a.x - dx, a.z - dz) - Math.hypot(b.x - dx, b.z - dz)).slice(0, INFECT.fallback);
  w.infection = { t: 0, spots: pick.map((c): Cell => [c.x, c.z]), risen: 0 };
}
export const infectionEnd = (inf: Infection) => INFECT.first + (inf.spots.length - 1) * INFECT.gap + INFECT.tail;
export function tickInfection(w: World) {
  const inf = w.infection;
  if (!inf || inf.risen > inf.spots.length) return;
  const before = inf.t;
  inf.t += DT;
  const isSpot = (c: Chest) => inf.spots.some(([x, z]) => x === c.x && z === c.z);
  if (before < INFECT.flee && inf.t >= INFECT.flee)
    for (const c of w.chests)
      if (['citizen', 'king', 'guard', 'blacksmith', 'herbalist', 'bellringer'].includes(c.kind ?? '') && !c.open && !(c.kind === 'citizen' && isSpot(c))) {
        c.open = true; // 비명에 흩어진다(성당으로)
        w.grid.blocked[c.z * w.grid.w + c.x] = 0;
      }
  while (inf.risen < inf.spots.length && inf.t >= INFECT.first + inf.risen * INFECT.gap) {
    const [x, z] = inf.spots[inf.risen++];
    const c = w.chests.find((c) => c.kind === 'citizen' && c.x === x && c.z === z);
    if (c) (c.open = true), (w.grid.blocked[z * w.grid.w + x] = 0);
    spawnNear(w, 'minion', x + 0.5, z + 0.5, 0.4); // 쓰러진 자리에서 검은 딱지가 번진 채 다시 일어난다(검은 연기 — spawnNear의 blast)
  }
  if (inf.risen === inf.spots.length && inf.t >= infectionEnd(inf)) inf.risen++; // 끝(연출을 걷는다)
}
