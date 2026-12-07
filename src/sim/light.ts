// 빛 루트(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §3). 2회차 성소 5층에서 기도하는 자의 손을 잡으면:
// 내 스킬·장비는 그대로, 그 위에 빛이 얹힌다. 2막 보스를 쓰러뜨릴 때마다 하나씩 열린다(w.gifts, sim/loop2.ts GIFT)
// - 성수: 물약이 성수가 된다(최대 LIGHT.water.max)
// three.js·Math.random 금지.
import { DT, type Entity, type World } from './rules';

export const LIGHT = {
  water: { max: 4 },
};

export type LightFx = { id: number; kind: 'wave'; x: number; z: number; age: number };
export type Lit = { fx: LightFx[] };
export const FX_AGE = 0.6;

const lit = (w: World): Lit => (w.lit ??= { fx: [] });
export const potionMax = (w: Pick<World, 'route'>, base: number) => (w.route === 'light' ? LIGHT.water.max : w.route === 'plague' ? 0 : base); // 역병 루트: 물약 칸은 역병의 왕 칸

// 성수를 마셨다
export function holyDrink(w: World, hero: Entity) {
  lit(w).fx.push({ id: w.nextItem++, kind: 'wave', x: hero.x, z: hero.z, age: 0 });
}

// 한 틱(world.ts step, 세상 차례)
export function tickLight(w: World, _hero: Entity) {
  const L = w.lit;
  if (!L) return;
  L.fx = L.fx.filter((f) => (f.age += DT) <= FX_AGE);
}
