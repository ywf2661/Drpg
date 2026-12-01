// 3막 왕도의 맵(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 3절). 늘 같은 모양. three.js·Math.random 금지.
// 서쪽 성문 다리(해자) → 큰길 → 성당 광장(지킬 곳). 감염자는 골목 셋(북·동·남)의 'Σ'에서 몰려와 성당 문 'Π'로 간다.
// 'Φ' 봉화(누르면 다음 웨이브), 'x' 원정대 천막으로 돌아가는 출구.
// ponytail: 대장간 거리·병영 마당·성(왕좌의 방)은 그 웨이브를 만들 때 늘린다
import { walkDistances, OPEN } from './dungeon';

export const CAPITAL = { w: 56, h: 44 };
// 건물 그림(tools/capital.py, 칸 수 n×n — 그 SIZE와 같아야 한다). 맵에서는 그 칸들이 'n'(막고 그림 없음), 렌더가 가운데에 카드를 세운다
export const BUILDING_SIZE = { church: 11, smith: 6, barracks: 7, house1: 5, house2: 5, house3: 5, tall: 5, manor: 6, shed: 3 } as const;
export type Building = { kind: keyof typeof BUILDING_SIZE; x: number; z: number; dir: number }; // x·z = 왼쪽 위 칸, dir = 그림 방향 0~3
export const BUILDINGS: Building[] = [
  { kind: 'church', x: 28, z: 3, dir: 0 },
  { kind: 'house1', x: 9, z: 4, dir: 0 }, { kind: 'tall', x: 16, z: 4, dir: 1 }, { kind: 'manor', x: 9, z: 11, dir: 2 }, { kind: 'house2', x: 17, z: 12, dir: 3 },
  { kind: 'house3', x: 9, z: 25, dir: 1 }, { kind: 'shed', x: 16, z: 25, dir: 0 }, { kind: 'house1', x: 19, z: 25, dir: 2 }, { kind: 'smith', x: 9, z: 33, dir: 0 }, { kind: 'tall', x: 17, z: 33, dir: 3 },
  { kind: 'barracks', x: 46, z: 4, dir: 0 }, { kind: 'house2', x: 47, z: 12, dir: 1 }, { kind: 'manor', x: 46, z: 25, dir: 0 }, { kind: 'house3', x: 47, z: 33, dir: 3 },
  { kind: 'tall', x: 25, z: 34, dir: 2 }, { kind: 'house1', x: 37, z: 34, dir: 1 },
];

export const TUBS = [[26, 24], [33, 24], [40, 24], [27, 28], [33, 28], [39, 28]];

export function generateCapital(): string[] {
  const { w: W, h: H } = CAPITAL;
  const cells: string[][] = Array.from({ length: H }, (_, z) => Array.from({ length: W }, (_, x) => (x < 2 || z < 2 || x >= W - 2 || z >= H - 2 ? '#' : '.')));
  const fill = (x0: number, z0: number, w: number, h: number, ch: string) => {
    for (let z = z0; z < z0 + h; z++) for (let x = x0; x < x0 + w; x++) cells[z][x] = ch;
  };
  fill(5, 2, 2, H - 4, 'u'); // 해자
  fill(0, 20, 5, 3, '='); // 성문 밖 길
  fill(0, 20, 1, 3, 'x');
  fill(5, 20, 2, 3, '_'); // 다리
  fill(7, 20, 18, 3, '='); // 큰길
  fill(24, 14, 19, 18, '='); // 성당 광장
  for (const b of BUILDINGS) fill(b.x, b.z, BUILDING_SIZE[b.kind], BUILDING_SIZE[b.kind], 'n');
  fill(32, 14, 3, 1, 'Π'); // 성당 문(성당 그림 바로 앞)
  fill(41, 2, 3, 12, '='); // 북쪽 골목
  fill(43, 20, 11, 3, '='); // 동쪽 골목
  fill(32, 32, 3, 10, '='); // 남쪽 골목
  for (const [x, z] of [[42, 3], [52, 21], [33, 40]]) cells[z][x] = 'Σ';
  for (const [x, z] of [[25, 16], [41, 16], [25, 30], [41, 30]]) cells[z][x] = 'B';
  cells[25][29] = 'Φ';
  for (const [x, z] of TUBS) cells[z][x] = 'Θ'; // 대장장이 담금질 물통(blacksmith.ts)
  cells[21][9] = 'H';
  const d = walkDistances(cells, 9, 21);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (d[z * W + x] < 0 && OPEN(cells[z][x])) cells[z][x] = '#'; // 닿지 않는 빈터는 막는다
  return cells.map((r) => r.join(''));
}
