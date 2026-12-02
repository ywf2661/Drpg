// 3막 왕도 웨이브(설계: docs/superpowers/specs/2026-12-01-act3-flight-design.md). three.js·Math.random 금지.
// 한자리 디펜스(성당 문 체력·봉화·쉬는 시간)는 걷어 냈다. 웨이브는 셋(광장의 감염자 → 대장장이 → 다리)이고 감염자는 주인공을 노린다.
// 웨이브가 열리면 골목('Σ')에서 무리가 정해진 때에 나온다. 다 쓰러뜨리면 끝. 주인공이 쓰러지면 평소처럼 야영지로(다시 오면 그 웨이브 처음부터).
import { spawnNear } from './gimmicks';
import { type Cell } from './path';
import { CX } from './capitalmap';
import { DT, type Kind, type Skin, type World } from './rules';

type Group = { at: number; mouth: number; n: number; kind?: Kind; skin?: Skin; cell?: Cell }; // at = 웨이브 시작 뒤 초, mouth = 골목 번호(북·동·남 순 — 맵 글자 순서), cell = 골목 대신 이 칸 둘레에서
// door = 성당 문 칸(그림: 바리케이드), festive = 감염 전(퍼레이드·잔치), night = 잔치 밤부터(어둡게·꽃잎 없음), cleared = 이 판에서 막아 낸 마지막 웨이브, on = 진행 중인 웨이브 번호(0 = 없음)
// flee = 웨이브 시작 피신 장면의 남은 초(render/props.ts — 그동안 습격 시계는 멈춘다)
export type Siege = { door: { cells: Cell[] }; mouths: Cell[]; on: number; t: number; queue: Group[]; ids: number[]; cleared: number; result: 'won' | null; festive?: boolean; night?: boolean; flee: number };

export const SIEGE = {
  spread: 1.5, // 골목 입구 둘레 이만큼에 나온다(m)
  flee: 3.5, // 웨이브 1 피신 장면(초): 멀쩡한 사람들이 성당으로 뛰어든다
  waves: [
    // 1: 일어선 감염자들이 골목에서 몰려온다. 골목 0 북 · 1 동 · 2 남
    [{ at: 0, mouth: 1, n: 4 }, { at: 8, mouth: 2, n: 4 }, { at: 18, mouth: 0, n: 5 }, { at: 30, mouth: 1, n: 5 }, { at: 30, mouth: 2, n: 5 }, { at: 46, mouth: 0, n: 6 }, { at: 46, mouth: 1, n: 4, kind: 'warrior' }],
    // 2: 대장간이 터진다 — 대장장이(남쪽 골목에서) + 감염자 무리
    [{ at: 0, mouth: 2, n: 1, kind: 'boss', skin: 'raid_smith' }, { at: 8, mouth: 1, n: 4 }, { at: 24, mouth: 0, n: 4 }, { at: 40, mouth: 1, n: 4 }, { at: 56, mouth: 0, n: 3, kind: 'warrior' }],
    // 3: 운하 다리 앞(flight.ts) — 큰길 뒤쪽과 다리 앞 광장 북·남 빈터에서 밀려온다. 짧고 몰아친다
    [{ at: 0, mouth: 0, n: 5, cell: [CX + 12, 21] }, { at: 5, mouth: 0, n: 4, cell: [34, 9] }, { at: 10, mouth: 0, n: 4, cell: [34, 33] }, { at: 16, mouth: 0, n: 6, cell: [CX + 12, 21] }, { at: 24, mouth: 0, n: 3, kind: 'warrior', cell: [CX + 10, 21] }, { at: 24, mouth: 0, n: 3, cell: [34, 9] }],
  ] as Group[][],
};

export function makeSiege(map: string[]): Siege | null {
  const cells: Cell[] = [];
  const mouths: Cell[] = [];
  map.forEach((row, z) => [...row].forEach((c, x) => (c === 'Π' ? cells.push([x, z]) : c === 'Σ' && mouths.push([x, z]))));
  if (!cells.length) return null;
  return { door: { cells }, mouths, on: 0, t: 0, queue: [], ids: [], cleared: 0, result: null, flee: 0 };
}

// 웨이브 n(1부터)을 연다. 이미 살아 있는 감염자(자정에 일어선 사람들)도 이 웨이브 몫으로 센다. 없는 웨이브거나 이미 진행 중이면 false
export function startWave(w: World, n: number, flee = 0): boolean {
  const s = w.siege;
  const groups = SIEGE.waves[n - 1];
  if (!s || s.on || !groups) return false;
  const ids = w.entities.filter((e) => e.kind !== 'hero' && e.state !== 'dead').map((e) => e.id);
  Object.assign(s, { on: n, t: 0, flee, queue: groups.map((g) => ({ ...g })), ids, result: null });
  for (const ch of w.chests) if (ch.kind === 'pyre') ch.open = true; // 봉화가 타오른다(그 밤 내내)
  return true;
}

// 남은 감염자(아직 안 나온 수 + 살아 있는 수)
export const siegeLeft = (w: World) => (w.siege ? w.siege.queue.reduce((a, g) => a + g.n, 0) + w.siege.ids.filter((id) => w.entities[id].state !== 'dead').length : 0);

export function tickSiege(w: World) {
  const s = w.siege;
  if (!s?.on) return;
  if (s.flee > 0) return void (s.flee = Math.max(0, s.flee - DT)); // 피신 장면 동안은 아무도 나오지 않는다
  s.t += DT;
  for (const g of s.queue.filter((g) => g.at <= s.t)) {
    const [mx, mz] = g.cell ?? s.mouths[g.mouth % s.mouths.length];
    for (let i = 0; i < g.n; i++) {
      const e = spawnNear(w, g.kind ?? 'minion', mx + 0.5, mz + 0.5, SIEGE.spread, -1, g.skin); // 주인공을 노린다
      if (e) s.ids.push(e.id);
    }
  }
  s.queue = s.queue.filter((g) => g.at > s.t);
  if (!s.queue.length && s.ids.every((id) => w.entities[id].state === 'dead')) Object.assign(s, { on: 0, ids: [], cleared: s.on, result: 'won' });
}
