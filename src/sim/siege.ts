// 3막 왕도 웨이브 디펜스(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 4절). three.js·Math.random 금지.
// 봉화를 누르면 웨이브: 감염된 시민이 골목('Σ')에서 무리 지어 나와 성당 문('Π')으로 걸어가 문을 갉는다.
// 주인공이 가까이 오면(AGGRO) 주인공에게 달려든다 — 몸으로 막고 끌어내는 싸움. 문이 무너지면 실패(그 웨이브 처음부터), 다 쓰러뜨리면 끝.
// ponytail: 피난 시민(물리면 감염)·쉬는 시간의 성당 피난처·보스 웨이브는 다음 조각
import { pathTo } from './core';
import { spawnNear } from './gimmicks';
import { walkable, type Cell } from './path';
import { DT, type Kind, type Skin, type World } from './rules';

type Group = { at: number; mouth: number; n: number; kind?: Kind; skin?: Skin; spot?: Cell }; // at = 웨이브 시작 뒤 초, mouth = 골목 번호(북·동·남 순 — 맵 글자 순서), spot = 골목 대신 이 칸에서(손잡은 시민)
export type Siege = { door: { cells: Cell[]; front: Cell; hp: number; max: number }; mouths: Cell[]; on: number; t: number; queue: Group[]; ids: number[]; cleared: number; result: 'won' | 'lost' | null; festive?: boolean; night?: boolean; flee: number }; // flee = 웨이브 시작 피신 장면의 남은 초 // festive = 감염 전(퍼레이드·잔치 — 바리케이드를 그리지 않는다), night = 잔치 밤(어둡게·꽃잎 없음), cleared = 이 판에서 막아 낸 마지막 웨이브, on = 진행 중인 웨이브 번호(0 = 쉬는 시간)

export const SIEGE = {
  door: 200, // 성당 문 체력(아무도 안 막으면 웨이브 1은 44초쯤에 무너진다)
  chew: 1, // 문 앞 감염자 하나가 초당 깎는 양
  reach: 1.6, // 문 칸 가운데에서 이만큼 안이면 문을 갉는다(m)
  spread: 1.5, // 골목 입구 둘레 이만큼에 나온다(m)
  flee: 3.5, // 봉화를 올리면 먼저 아직 멀쩡한 주민들이 성당으로 뛰어든다(초) — 그동안 습격 시계는 멈춘다(그림 props.ts, 연출 main)
  turn: 0.8, // 손잡은 시민이 감염자로 일어나는 간격(초, 잡은 순서대로)
  repath: 1, // 문으로 가는 길을 다시 찾는 간격(초)
  stall: 1.2, // 이만큼 문 쪽으로 stallM m도 못 다가가면 다투던 걸음 지점을 건너뛴다(둘이 같은 칸 가운데로 가며 서로 밀어내면 끝없이 버틴다)
  stallM: 0.3,
  waves: [
    // 1: 큰길·광장, 보스 없음(규칙 익히기). 골목 0 북 · 1 동 · 2 남
    [{ at: 0, mouth: 1, n: 4 }, { at: 8, mouth: 2, n: 4 }, { at: 18, mouth: 0, n: 5 }, { at: 30, mouth: 1, n: 5 }, { at: 30, mouth: 2, n: 5 }, { at: 46, mouth: 0, n: 6 }, { at: 46, mouth: 1, n: 4, kind: 'warrior' }],
    // 2: 대장장이(레이드 보스, 남쪽 골목 — 대장간 쪽에서) + 문을 갉는 무리
    [{ at: 0, mouth: 0, n: 4 }, { at: 4, mouth: 2, n: 1, kind: 'boss', skin: 'raid_smith' }, { at: 12, mouth: 1, n: 5 }, { at: 26, mouth: 0, n: 5 }, { at: 40, mouth: 1, n: 5 }, { at: 55, mouth: 0, n: 4, kind: 'warrior' }],
  ] as Group[][],
};

export function makeSiege(map: string[]): Siege | null {
  const cells: Cell[] = [];
  const mouths: Cell[] = [];
  map.forEach((row, z) => [...row].forEach((c, x) => (c === 'Π' ? cells.push([x, z]) : c === 'Σ' && mouths.push([x, z]))));
  if (!cells.length) return null;
  const [mx, mz] = cells[Math.floor(cells.length / 2)];
  const front = ([[0, 1], [0, -1], [1, 0], [-1, 0]] as Cell[]).map(([dx, dz]): Cell => [mx + dx, mz + dz]).find(([x, z]) => map[z]?.[x] && !'#Π'.includes(map[z][x])) ?? [mx, mz + 1];
  return { door: { cells, front, hp: SIEGE.door, max: SIEGE.door }, mouths, on: 0, t: 0, queue: [], ids: [], cleared: 0, result: null, flee: 0 };
}

// 웨이브 n(1부터)을 연다. spots = 그 자리에서 잡은 순서대로 감염자가 일어날 칸(퍼레이드에서 손잡은 시민). 없는 웨이브거나 이미 진행 중이면 false
export function startWave(w: World, n: number, spots: Cell[] = []): boolean {
  const s = w.siege;
  const groups = SIEGE.waves[n - 1];
  if (!s || s.on || !groups) return false;
  Object.assign(s, { on: n, t: 0, flee: SIEGE.flee, queue: [...spots.map((spot, i): Group => ({ at: i * SIEGE.turn, mouth: 0, n: 1, spot })), ...groups.map((g) => ({ ...g }))], ids: [], result: null });
  s.door.hp = s.door.max;
  lit(w, true);
  return true;
}

// 남은 감염자(아직 안 나온 수 + 살아 있는 수)
export const siegeLeft = (w: World) => (w.siege ? w.siege.queue.reduce((a, g) => a + g.n, 0) + w.siege.ids.filter((id) => w.entities[id].state !== 'dead').length : 0);

const progress = new WeakMap<object, { d: number; t: number }>(); // 감염자마다 문까지 거리의 최솟값과 그 뒤 흐른 초

export function tickSiege(w: World) {
  const s = w.siege;
  if (!s?.on) return;
  if (s.flee > 0) return void (s.flee = Math.max(0, s.flee - DT)); // 피신 장면 동안은 아무도 나오지 않는다
  s.t += DT;
  for (const g of s.queue.filter((g) => g.at <= s.t)) {
    const [mx, mz] = g.spot ?? s.mouths[g.mouth % s.mouths.length];
    for (let i = 0; i < g.n; i++) {
      const e = spawnNear(w, g.kind ?? 'minion', mx + 0.5, mz + 0.5, g.spot ? 0.6 : SIEGE.spread, -1, g.skin);
      if (e && e.kind !== 'boss') e.target = null; // 주인공이 아니라 문을 노린다(가까이 오면 think가 주인공을 잡는다). 레이드 보스는 주인공을 쫓는다
      if (e) s.ids.push(e.id);
    }
  }
  s.queue = s.queue.filter((g) => g.at > s.t);
  const [fx, fz] = s.door.front;
  for (const id of s.ids) {
    const e = w.entities[id];
    if (e.state === 'dead' || e.target !== null || e.stunT > 0) continue;
    const d = Math.hypot(e.x - fx - 0.5, e.z - fz - 0.5);
    const p = progress.get(e) ?? { d, t: 0 };
    if (d < p.d - SIEGE.stallM) Object.assign(p, { d, t: 0 });
    else if ((p.t += DT) >= SIEGE.stall && e.path.length) Object.assign(p, { d, t: 0 }), e.path.shift(); // 막혔다: 다음 지점으로(비면 아래에서 길을 다시 찾는다)
    progress.set(e, p);
    if (s.door.cells.some(([x, z]) => Math.hypot(e.x - x - 0.5, e.z - z - 0.5) <= SIEGE.reach)) {
      s.door.hp -= SIEGE.chew * DT;
      e.path = [];
      continue;
    }
    if (!e.path.length && (e.repathT -= DT) <= 0) {
      e.repathT = SIEGE.repath;
      e.path = walkable(w.grid, fx, fz) ? (pathTo(w, e, fx + 0.5, fz + 0.5) ?? []) : [];
      if (e.path.length) e.state = 'move';
    }
  }
  if (s.door.hp <= 0) {
    s.door.hp = 0;
    for (const id of s.ids) if (w.entities[id].state !== 'dead') Object.assign(w.entities[id], { state: 'dead', hp: 0, x: -50, z: -50 }); // 문이 무너지면 판을 거둔다(보상 없이)
    Object.assign(s, { on: 0, queue: [], ids: [], result: 'lost' });
    lit(w, false);
  } else if (!s.queue.length && s.ids.every((id) => w.entities[id].state === 'dead')) {
    Object.assign(s, { on: 0, ids: [], cleared: s.on, result: 'won' });
    lit(w, false);
  }
}

// 봉화 그림: 웨이브 동안만 탄다(props.ts syncChests)
function lit(w: World, on: boolean) {
  for (const ch of w.chests) if (ch.kind === 'pyre') ch.open = on;
}
