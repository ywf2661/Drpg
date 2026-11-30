import { expect, test } from 'vitest';
import { createWorld, LANDS } from './world';
import { landSword } from './paladin';
import { generateArena, PALADIN } from './sanctum';

test('성검: 누가 서 있는 칸에는 벽을 세우지 않는다(갇히지 않게)', () => {
  const w = createWorld(7, generateArena(), 1, 1, LANDS.sanctum.skins);
  w.land = 'sanctum';
  Object.assign(w.entities[0], { x: 24.5, z: 26.5 });
  landSword(w, { id: w.nextItem++, x: 24.5, z: 26.5, r: PALADIN.swordR, t: 0, total: PALADIN.rainDelay, dmg: 50, owner: -1, kind: 'sword' });
  expect(w.grid.blocked[26 * w.grid.w + 24]).toBe(0);
  expect(w.swords.length).toBe(0);
});
