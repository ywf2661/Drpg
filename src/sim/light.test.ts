import { expect, test } from 'vitest';
import { createWorld, step } from './world';
import { LIGHT, potionMax } from './light';

test('성수: 빛 루트는 물약이 성수(최대 넷), 역병 루트는 0, 루트 없으면 그대로', () => {
  const w = createWorld(1, ['H']);
  expect(potionMax(w, 8)).toBe(8);
  w.route = 'light';
  expect(potionMax(w, 8)).toBe(LIGHT.water.max);
  w.route = 'plague';
  expect(potionMax(w, 8)).toBe(0);
});

test('성수를 마시면 그림 한 번(금빛 파동)', () => {
  const w = createWorld(1, ['H']);
  Object.assign(w, { route: 'light', potions: 2 });
  w.entities[0].hp = 10;
  step(w, [{ type: 'drink' }]);
  expect(w.potions).toBe(1);
  expect(w.lit!.fx.some((f) => f.kind === 'wave')).toBe(true);
});
