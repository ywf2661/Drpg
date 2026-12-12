// 3막 왕도의 맵(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 3절). 늘 같은 모양. three.js·Math.random 금지.
// 서쪽 성문 다리(해자) → 성문 앞 광장(국왕전) → 운하와 다리(다리 앞 웨이브 3·근위대장) → 다리 앞 광장 → 큰길 → 성당 광장.
// 도망은 이 길을 거꾸로 간다(설계: 2026-12-01-act3-flight-design.md 1·3절). 감염자는 골목 셋(북·동·남)의 'Σ'에서 나온다. 'Π' 성당 문, 'Φ' 봉화, 'Θ' 물통, 'x' 원정대 천막으로 돌아가는 출구.
// CX = 성문 앞 광장·운하·다리 앞 광장을 끼우며 큰길부터 동쪽을 민 칸 수. 큰길·성당 광장 쪽 좌표는 모두 CX + (예전 x)로 적는다
import { mulberry, walkDistances, OPEN } from './dungeon';

export const CX = 34;
export const CAPITAL = { w: 56 + CX, h: 44 };
export const GATE_SQUARE = { x: 8, z: 12, w: 15, h: 19 }; // 성문 앞 광장(국왕이 변하는 곳)
export const CANAL = { x: 23, w: 4, bridge: [20, 23] as [number, number] }; // 운하(물)와 다리(z 범위, 끝 제외)
export const BRIDGE_SQUARE = { x: 27, z: 13, w: 14, h: 17 }; // 다리 앞 광장(웨이브 3·근위대장)
// 건물 그림(tools/capital.py, 칸 수 n×n — 그 SIZE와 같아야 한다). 맵에서는 그 칸들이 'n'(막고 그림 없음), 렌더가 가운데에 카드를 세운다
export const BUILDING_SIZE = { church: 11, smith: 6, barracks: 7, house1: 5, house2: 5, house3: 5, tall: 5, manor: 6, shed: 3 } as const;
export type Building = { kind: keyof typeof BUILDING_SIZE; x: number; z: number; dir: number; broken?: true }; // x·z = 왼쪽 위 칸, dir = 그림 방향 0~3, broken = 그을려 부서진 집(그림을 어둡게)
// 성문 앞 광장 남쪽: 부서진 대장간(강화 — 천막 대장장이 창)과 창고(보관함). 다리를 끊은 뒤에도 성문 밖 들판에서 들어와 국왕전 채비를 한다(사용자 2026-12-02)
export const PREP = {
  smithy: { kind: 'smith', x: 8, z: 33, dir: 0, broken: true } as Building,
  shed: { kind: 'shed', x: 16, z: 34, dir: 0 } as Building,
  anvil: [11, 32] as [number, number], // '}' 모루(누르면 대장장이 창)
  stash: [17, 33] as [number, number], // 'h' 창고 문
};
const OLD: Building[] = [
  { kind: 'church', x: 28, z: 3, dir: 0 },
  { kind: 'house1', x: 9, z: 4, dir: 0 }, { kind: 'tall', x: 16, z: 4, dir: 1 }, { kind: 'manor', x: 9, z: 11, dir: 2 }, { kind: 'house2', x: 17, z: 12, dir: 3 },
  { kind: 'house3', x: 9, z: 25, dir: 1 }, { kind: 'shed', x: 16, z: 25, dir: 0 }, { kind: 'house1', x: 19, z: 25, dir: 2 }, { kind: 'smith', x: 9, z: 33, dir: 0 }, { kind: 'tall', x: 17, z: 33, dir: 3 },
  { kind: 'barracks', x: 46, z: 4, dir: 0 }, { kind: 'house2', x: 47, z: 12, dir: 1 }, { kind: 'manor', x: 46, z: 25, dir: 0 }, { kind: 'house3', x: 47, z: 33, dir: 3 },
  { kind: 'tall', x: 25, z: 34, dir: 2 }, { kind: 'smith', x: 37, z: 34, dir: 3 }, // 남쪽 골목 대장간: 웨이브 2에 화덕이 터진다(대장장이 결전)
];
export const BUILDINGS: Building[] = [
  ...OLD.map((b) => ({ ...b, x: b.x + CX })),
  // 성문 앞 광장 둘레, 다리 앞 광장 둘레
  { kind: 'house2', x: 8, z: 4, dir: 1 }, { kind: 'manor', x: 15, z: 3, dir: 0 }, PREP.smithy, PREP.shed,
  { kind: 'house1', x: 28, z: 5, dir: 3 }, { kind: 'shed', x: 35, z: 7, dir: 1 }, { kind: 'tall', x: 28, z: 33, dir: 0 }, { kind: 'house2', x: 34, z: 34, dir: 2 },
];

// 대장장이 결전(설계: docs/superpowers/specs/2026-12-12-smith-rework-design.md): 물통 넷(누르면 물을 뒤집어쓴다), 화덕이 터지며 날아와 박히는 불덩이 셋(첫째가 모루, sim이 웨이브 2에 만든다)
export const TUBS = [[33, 16], [26, 22], [40, 22], [33, 29]].map(([x, z]) => [x + CX, z]);
export const EMBERS = [[33, 25], [29, 19], [37, 19]].map(([x, z]) => [x + CX, z]);
export const FORGE_MOUTH: [number, number] = [CX + 34.5, 36.5]; // 대장간 문 앞(남쪽 골목): 화덕이 터지는 자리

export function generateCapital(): string[] {
  const { w: W, h: H } = CAPITAL;
  const cells: string[][] = Array.from({ length: H }, (_, z) => Array.from({ length: W }, (_, x) => (x < 2 || z < 2 || x >= W - 2 || z >= H - 2 ? '#' : '.')));
  const fill = (x0: number, z0: number, w: number, h: number, ch: string) => {
    for (let z = z0; z < z0 + h; z++) for (let x = x0; x < x0 + w; x++) cells[z][x] = ch;
  };
  fill(5, 2, 2, H - 4, 'u'); // 해자
  fill(0, 20, 5, 3, '='); // 성문 밖 길
  fill(0, 20, 1, 3, 'x'); // 다리를 끊으면 성문 밖 들판으로 바뀐다(flight.ts breakBridge)
  fill(5, 20, 2, 3, '_'); // 성문 다리
  fill(7, 20, W - 9, 3, '='); // 큰길(성문에서 동쪽 골목 끝까지)
  fill(GATE_SQUARE.x, GATE_SQUARE.z, GATE_SQUARE.w, GATE_SQUARE.h, '='); // 성문 앞 광장
  fill(BRIDGE_SQUARE.x, BRIDGE_SQUARE.z, BRIDGE_SQUARE.w, BRIDGE_SQUARE.h, '='); // 다리 앞 광장
  fill(CANAL.x, 2, CANAL.w, H - 4, 'u'); // 운하
  fill(CANAL.x, CANAL.bridge[0], CANAL.w, CANAL.bridge[1] - CANAL.bridge[0], '_'); // 운하 다리(유일하게 건너는 곳)
  fill(CX + 24, 14, 19, 18, '='); // 성당 광장
  for (const b of BUILDINGS) fill(b.x, b.z, BUILDING_SIZE[b.kind], BUILDING_SIZE[b.kind], 'n');
  fill(CX + 32, 14, 3, 1, 'Π'); // 성당 문(성당 그림 바로 앞)
  fill(CX + 41, 2, 3, 12, '='); // 북쪽 골목
  fill(CX + 32, 32, 3, 10, '='); // 남쪽 골목
  for (const [x, z] of [[42, 3], [52, 21], [33, 40]]) cells[z][x + CX] = 'Σ';
  for (const [x, z] of [[25, 16], [41, 16], [25, 30], [41, 30], [-26, 13], [-12, 13], [-26, 29], [-12, 29]]) cells[z][x + CX] = 'B'; // 성당 광장·성문 앞 광장 네 귀퉁이 화로
  cells[25][CX + 29] = 'Φ';
  for (const [x, z] of TUBS) cells[z][x] = 'Θ'; // 대장장이 담금질 물통(blacksmith.ts)
  cells[PREP.anvil[1]][PREP.anvil[0]] = '}';
  cells[PREP.stash[1]][PREP.stash[0]] = 'h';
  for (const [x, z] of [[8, 31], [13, 32], [14, 31], [19, 32]]) cells[z][x] = ','; // 무너진 대장간 둘레 잔해
  cells[21][9] = 'H';
  const d = walkDistances(cells, 9, 21);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (d[z * W + x] < 0 && OPEN(cells[z][x])) cells[z][x] = '#'; // 닿지 않는 빈터는 막는다
  return cells.map((r) => r.join(''));
}

// 성문 밖 들판(설계: 2026-12-01-act3-flight-design.md 구현 ⑥): 다리를 끊고 쫓아온 행렬을 따라잡는 곳. 늘 같은 모양.
// 동쪽 끝 'Ψ'는 왕도 성문으로, 서쪽 끝 'x'는 원정대 천막으로. 그 사이를 구불구불한 흙길이 잇고, 가장자리는 숲 띠, 들판엔 바위·덤불 무더기. 몬스터는 없다
export const OUTSKIRTS = { w: 64, h: 38, road: 18 };
export const roadAt = (x: number) => OUTSKIRTS.road + Math.sin(x / 9) * 2; // 길 가운데 줄(z)
const OUT_SEED = 31;
export function generateOutskirts(): string[] {
  const { w: W, h: H } = OUTSKIRTS;
  const rand = mulberry(OUT_SEED);
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const cells: string[][] = Array.from({ length: H }, (_, z) => Array.from({ length: W }, (_, x) => (x < 1 || z < 1 || x >= W - 1 || z >= H - 1 ? '#' : '.')));
  const road = (x: number) => Math.round(roadAt(x));
  for (const top of [true, false]) for (let x = 0, th = 3; x < W; x++, th = Math.min(5, Math.max(2, th + int(-1, 1)))) for (let k = 0; k < th; k++) cells[top ? k : H - 1 - k][x] = '#'; // 북·남 숲 띠
  for (let z = 0; z < H; z++) for (let k = 0; k < 3; k++) [cells[z][k], cells[z][W - 1 - k]] = ['#', '#']; // 서·동 끝
  for (let k = int(14, 18); k > 0; k--) {
    const [cx, cz, r] = [int(6, W - 7), int(5, H - 6), 0.8 + rand() * 1.4];
    if (Math.abs(cz - roadAt(cx)) < 5) continue; // 길가는 트여 있게
    for (let z = Math.floor(cz - r); z <= cz + r; z++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x - cx, z - cz) <= r) cells[z][x] = '#';
  }
  for (let x = 0; x < W; x++) for (let z = road(x) - 1; z <= road(x) + 1; z++) cells[z][x] = x === 0 ? 'x' : x === W - 1 ? 'Ψ' : '=';
  cells[road(W - 5)][W - 5] = 'H';
  const d = walkDistances(cells, W - 5, road(W - 5));
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (d[z * W + x] < 0 && OPEN(cells[z][x])) cells[z][x] = '#';
  return cells.map((r) => r.join(''));
}
