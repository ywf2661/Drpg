// 왕도 지도: 대장장이 결전의 물통 넷·화덕 불덩이 셋(설계: docs/superpowers/specs/2026-12-12-smith-rework-design.md)
import { expect, test } from 'vitest';
import { CX, EMBERS, FORGE_MOUTH, generateCapital, TUBS } from './capitalmap';
import { BLOCKS } from './dungeon';

test('물통 넷·불덩이 셋: 걸을 수 있고, 서로 3m 넘게, 성당 광장 어디서든 불덩이 11m 안', () => {
  const map = generateCapital();
  expect(TUBS).toHaveLength(4);
  expect(EMBERS).toHaveLength(3);
  for (const [x, z] of TUBS) expect(map[z][x]).toBe('Θ');
  for (const [x, z] of EMBERS) expect(map[z][x]).toBe('=');
  for (const [tx, tz] of TUBS) for (const [ex, ez] of EMBERS) expect(Math.hypot(tx - ex, tz - ez)).toBeGreaterThan(3);
  for (let z = 14; z < 32; z++)
    for (let x = CX + 24; x < CX + 43; x++) {
      if (BLOCKS.includes(map[z][x])) continue;
      expect(Math.min(...EMBERS.map(([ex, ez]) => Math.hypot(x - ex, z - ez)))).toBeLessThanOrEqual(11);
    }
  const [fx, fz] = FORGE_MOUTH;
  expect(BLOCKS.includes(map[Math.floor(fz)][Math.floor(fx)])).toBe(false); // 대장간 문 앞은 길
});
