import { describe, expect, it } from 'vitest';
import { tintPixels } from './fxkit';

// 5×5 그림: 가운데 3×3이 회색(밝기 50%), 둘레는 투명
function img() {
  const px = new Uint8ClampedArray(5 * 5 * 4);
  for (let y = 1; y < 4; y++) for (let x = 1; x < 4; x++) px.set([128, 128, 128, 255], (y * 5 + x) * 4);
  return px;
}
const at = (px: Uint8ClampedArray, x: number, y: number) => [...px.slice((y * 5 + x) * 4, (y * 5 + x) * 4 + 4)];

describe('이펙트 시트 물들이기', () => {
  it('금빛: 빨강 ≥ 초록 > 파랑, 투명한 칸은 그대로', () => {
    const px = img();
    tintPixels(px, 5, 5, 'gold');
    const [r, g, b, a] = at(px, 2, 2);
    expect(r).toBeGreaterThanOrEqual(g);
    expect(g).toBeGreaterThan(b);
    expect(a).toBe(255);
    expect(at(px, 0, 0)[3]).toBe(0);
  });
  it('검붉은: 투명과 맞닿은 테는 밝은 빨강, 안쪽 몸은 검다', () => {
    const px = img();
    tintPixels(px, 5, 5, 'plague');
    const rim = at(px, 1, 2);
    expect(rim[0]).toBeGreaterThan(200);
    expect(rim[1]).toBeLessThan(80);
    const body = at(px, 2, 2); // 3×3 가운데는 투명에서 2칸 → 테 안쪽(짙은 빨강)
    expect(body[0]).toBeLessThan(200);
    expect(body[1]).toBeLessThan(40);
  });
});
