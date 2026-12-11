// 2회차 2막 엔딩: 루트의 힘으로 틈을 닫는 레터박스 이벤트의 시간표(설계: docs/superpowers/specs/2026-12-11-loop2-rift-close-design.md).
// main.ts riftAutoStep이 시간을 흘리고 render/riftfx.ts가 그린다. three.js·Math.random 금지.
import { STITCH } from './stitch';
import { hourDir } from './warpmap';

export type RiftKind = 'light' | 'plague';
// 초. open: 틈이 벌어지는 데, walkMax: 자리로 가는 상한, up·zoom: 카메라를 올리고 조금 물린다(틈 꼭대기까지 보이게)
export const RIFT_AUTO = {
  open: 2, walkMax: 6, spot: 5.6, up: 2.6, zoom: 0.8, drag: 0.9, dragT: 1.4,
  light: { startle: 2.5, pillar: 4, chain: 5.5, n: 8, every: 0.5, tight: 9.5, sealed: 11, end: 13 },
  plague: { startle: 2, roar: 3.5, calm: 5.5, thread: 5.5, wrap: 8, squeeze: [8.6, 9.5, 10.4], crush: 11, sealed: 11.3, back: 12, end: 14 },
};
const ramp = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));

// 이벤트 t초에 틈의 반지름(sim/stitch.ts s.r): 붙들릴 때까지 조금씩 커지다가 루트마다 다르게 닫힌다
export function riftRadius(kind: RiftKind, t: number): number {
  const max = STITCH.r0 + 0.6;
  if (kind === 'light') {
    const L = RIFT_AUTO.light;
    return (STITCH.r0 + 0.6 * ramp(t, 0, L.pillar)) * (1 - ramp(t, L.tight, L.sealed) ** 2); // 사슬이 팽팽해지며 점점 빠르게
  }
  const P = RIFT_AUTO.plague;
  if (t < P.squeeze[0]) return STITCH.r0 + 0.6 * ramp(t, 0, P.roar);
  const held = P.squeeze.reduce((r, at) => r - 0.8 * ramp(t, at, at + 0.15), max); // 덜컥덜컥 세 번
  return held * (1 - ramp(t, P.crush, P.sealed) ** 2);
}

// 주인공과 패트롤이 설 자리: 틈의 양옆(8시·4시 — 대화창이 가운데 아래를 가려도 둘이 보인다). 주인공은 지금 서 있는 쪽
export function riftSpots(x: number, z: number): { hero: [number, number]; patrol: [number, number] } {
  const c = STITCH.center;
  const at = (h: number): [number, number] => [c + hourDir(h)[0] * RIFT_AUTO.spot, c + hourDir(h)[1] * RIFT_AUTO.spot];
  const [rx, rz] = hourDir(3);
  const right = (x - c) * rx + (z - c) * rz > 0;
  return right ? { hero: at(4), patrol: at(8) } : { hero: at(8), patrol: at(4) };
}
