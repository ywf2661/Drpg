// 빛 루트(설계: docs/superpowers/specs/2026-12-03-loop2-routes-design.md §3). 2회차 성소 5층에서 기도하는 자의 손을 잡으면:
// - 성수: 물약이 성수가 된다(최대 LIGHT.water.max). 마시면 지금처럼 차오르고, 그 순간 둘레에 빛 파동(밀치기 + 무기 피해)
// - 빛 탭: Q·W·E·R "칸" 강화 패시브 넷. 그 칸에 무엇이 끼워져 있든 그 칸의 스킬을 쓰면 효과가 붙는다(빈 칸엔 없다)
//   칸은 천막의 기도하는 자가 열어 주고(레벨 LIGHT.levels), 스킬 포인트 1로 찍는다(단계 없음)
// three.js·Math.random 금지.
import { clearLine, dist, hurt, knock, roll } from './core';
import { DT, KEYS, RADIUS, type Entity, type SkillName, type World } from './rules';

// levels: 칸(Q W E R)이 열리는 레벨. every: 칸마다 재발동 간격(초 — 연타 스킬이 끼워져도 끝없이 겹치지 않게)
// chain: 앞으로 len m·폭 width 안 적 max까지 사슬로 잇고 time초 동안 tick초마다 무기 피해 × mult, 사슬에 닿는(touch m) 다른 적도 같은 피해
// pillar: 선 자리에 delay초 뒤 반지름 r 터짐. halo: time초 동안 공격 하나를 막아 공격한 쪽에 받은 피해 × reflect
// brand: 둘레 r m 적에 time초 낙인, 다른 스킬로 맞히면 터진다(무기 피해 × mult). water: 성수 최대 개수·파동 반지름·밀치기·피해
export const LIGHT = {
  levels: [20, 30, 40, 50],
  every: [2.5, 3, 8, 5],
  chain: { len: 8, width: 1, max: 4, time: 3, tick: 0.5, mult: 0.35, touch: 0.45 },
  pillar: { delay: 1.5, r: 2.2, mult: 2.2 },
  halo: { time: 4, reflect: 1.5 },
  brand: { r: 4, time: 8, mult: 1.6 },
  water: { max: 4, r: 3, push: 1.5, mult: 1 },
};
export const LIGHT_NAMES = ['빛의 사슬', '빛기둥', '후광', '빛의 낙인'];
export const LIGHT_TEXT = [
  '앞으로 일직선에 있는 적들에게 빛의 사슬을 잇고, 3초 동안 계속 피해를 준다. 이어진 사슬에 닿는 적도 피해를 입는다',
  '내가 선 자리에 빛기둥이 내려오고, 1.5초 뒤 터진다',
  '4초 동안 머리 위에 빛 고리가 뜬다. 그동안 날아오는 공격 하나를 막아 공격한 쪽으로 되돌려 보낸다',
  '둘레 적에게 낙인을 찍는다. 낙인 찍힌 적을 다른 스킬로 때리면 낙인이 터진다',
];

export type LightChain = { id: number; ids: number[]; t: number; acc: number };
// fx: 그림용 한 번짜리(파동·기둥 터짐·낙인 터짐·되돌림). age는 tickLight가 올린다
export type LightFx = { id: number; kind: 'wave' | 'burst' | 'pop' | 'reflect'; x: number; z: number; x2?: number; z2?: number; age: number };
export type Lit = { cd: number[]; chains: LightChain[]; pillars: { id: number; x: number; z: number; t: number }[]; halo: number; brands: Record<number, number>; fx: LightFx[] };
export const FX_AGE = 0.6;

const lit = (w: World): Lit => (w.lit ??= { cd: [0, 0, 0, 0], chains: [], pillars: [], halo: 0, brands: {}, fx: [] });
const bits = (n: number) => [0, 1, 2, 3].filter((i) => (n >> i) & 1).length;
export const lightCount = (w: World) => bits(w.light ?? 0);
export const potionMax = (w: Pick<World, 'route'>, base: number) => (w.route === 'light' ? LIGHT.water.max : w.route === 'plague' ? 0 : base); // 역병 루트: 물약 칸이 다섯째 스킬 칸이 된다

// 빛 칸 i를 찍을 수 없는 까닭(찍을 수 있으면 null)
export function lightBlock(w: World, i: number): string | null {
  if (w.route !== 'light') return '빛 루트에서만';
  if (((w.light ?? 0) >> i) & 1) return '배움';
  if (i >= (w.lightOpen ?? 0)) return w.level < LIGHT.levels[i] ? `레벨 ${LIGHT.levels[i]}부터, 천막의 기도하는 자에게서` : '천막의 기도하는 자에게 말을 걸어 열기';
  if (w.points <= 0) return '스킬 포인트 없음';
  return null;
}
export function learnLight(w: World, i: number) {
  if (lightBlock(w, i)) return;
  w.light = (w.light ?? 0) | (1 << i);
  w.points--;
}
// 천막의 기도하는 자가 열어 줄 수 있는 칸 수(지금 레벨까지)
export const lightDue = (level: number) => LIGHT.levels.filter((l) => level >= l).length;

const foes = (w: World, hero: Entity) => w.entities.filter((e) => e !== hero && e.state !== 'dead' && e.kind !== 'hero');

// 칸 key의 스킬이 나갔다(world.ts cast). 그 칸을 찍었고 재발동 간격이 끝났으면 효과
export function lightCast(w: World, hero: Entity, key: SkillName) {
  const i = KEYS.indexOf(key);
  if (w.route !== 'light' || i < 0 || !(((w.light ?? 0) >> i) & 1)) return;
  const L = lit(w);
  if (L.cd[i] > 0) return;
  const fired = [chainCast, pillarCast, haloCast, brandCast][i](w, hero, L);
  if (fired) L.cd[i] = LIGHT.every[i];
}

// Q 빛의 사슬: 바라보는 쪽 일직선의 적을 가까운 순으로 이어 간다
function chainCast(w: World, hero: Entity, L: Lit): boolean {
  const { len, width, max } = LIGHT.chain;
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  const hit = foes(w, hero)
    .filter((e) => {
      const [dx, dz] = [e.x - hero.x, e.z - hero.z];
      const along = dx * fx + dz * fz;
      return along > RADIUS && along <= len && Math.abs(dx * fz - dz * fx) <= width / 2 + RADIUS && clearLine(w, hero, e);
    })
    .sort((a, b) => dist(a, hero) - dist(b, hero))
    .slice(0, max);
  if (!hit.length) return false;
  L.chains.push({ id: w.nextItem++, ids: hit.map((e) => e.id), t: LIGHT.chain.time, acc: 0 });
  return true;
}
// 사슬의 마디: 주인공 → 이어진 적(살아 있는 것만, 이은 순서)
export const chainPoints = (w: World, c: LightChain): [number, number][] => [w.entities[0], ...c.ids.map((id) => w.entities[id]).filter((e) => e && e.state !== 'dead')].map((e) => [e.x, e.z]);
const segDist = (px: number, pz: number, [ax, az]: [number, number], [bx, bz]: [number, number]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const k = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - ax - dx * k, pz - az - dz * k);
};
function pillarCast(w: World, hero: Entity, L: Lit): boolean {
  L.pillars.push({ id: w.nextItem++, x: hero.x, z: hero.z, t: LIGHT.pillar.delay });
  return true;
}
function haloCast(_w: World, _hero: Entity, L: Lit): boolean {
  L.halo = LIGHT.halo.time;
  return true;
}
function brandCast(w: World, hero: Entity, L: Lit): boolean {
  const near = foes(w, hero).filter((e) => dist(e, hero) <= LIGHT.brand.r);
  for (const e of near) L.brands[e.id] = LIGHT.brand.time;
  return near.length > 0;
}

// 낙인 찍힌 적이 스킬에 맞았다(core.ts skillHit): 터진다
export function popBrand(w: World, e: Entity) {
  const L = w.lit;
  if (!L || !(L.brands[e.id] > 0)) return;
  delete L.brands[e.id];
  const hero = w.entities[0];
  L.fx.push({ id: w.nextItem++, kind: 'pop', x: e.x, z: e.z, age: 0 });
  hurt(w, e, Math.round(roll(w, hero) * LIGHT.brand.mult), hero);
}

// 후광: 막을 공격이면 true(core.ts hurt가 피해를 0으로). 공격한 쪽에 되돌린다
export function haloBlock(w: World, raw: number, from?: Entity): boolean {
  const L = w.lit;
  if (!L || L.halo <= 0 || !from || from.kind === 'hero' || from.state === 'dead') return false;
  L.halo = 0;
  const hero = w.entities[0];
  L.fx.push({ id: w.nextItem++, kind: 'reflect', x: hero.x, z: hero.z, x2: from.x, z2: from.z, age: 0 });
  hurt(w, from, Math.round(raw * LIGHT.halo.reflect), hero);
  return true;
}

// 성수를 마셨다: 둘레 적을 밀어내고 무기 피해
export function holyWave(w: World, hero: Entity) {
  const L = lit(w);
  L.fx.push({ id: w.nextItem++, kind: 'wave', x: hero.x, z: hero.z, age: 0 });
  for (const e of foes(w, hero)) {
    const d = dist(e, hero);
    if (d > LIGHT.water.r) continue;
    hurt(w, e, Math.round(roll(w, hero) * LIGHT.water.mult), hero);
    knock(w, e, d > 1e-6 ? (e.x - hero.x) / d : 0, d > 1e-6 ? (e.z - hero.z) / d : 1, LIGHT.water.push);
  }
}

// 한 틱(world.ts step, 세상 차례): 재발동 간격·사슬 피해·기둥 터짐·후광·낙인·그림 나이
export function tickLight(w: World, hero: Entity) {
  const L = w.lit;
  if (!L) return;
  for (let i = 0; i < 4; i++) L.cd[i] = Math.max(0, L.cd[i] - DT);
  L.halo = hero.state === 'dead' ? 0 : Math.max(0, L.halo - DT);
  for (const id in L.brands) if ((L.brands[id] -= DT) <= 0 || w.entities[id]?.state === 'dead') delete L.brands[id];
  L.fx = L.fx.filter((f) => (f.age += DT) <= FX_AGE);
  for (const c of L.chains) {
    c.t -= DT;
    if ((c.acc += DT) < LIGHT.chain.tick || hero.state === 'dead') continue;
    c.acc -= LIGHT.chain.tick;
    const pts = chainPoints(w, c);
    const dmg = () => Math.round(roll(w, hero) * LIGHT.chain.mult);
    for (const e of foes(w, hero)) {
      const linked = c.ids.includes(e.id);
      const touch = !linked && pts.slice(1).some((p, k) => segDist(e.x, e.z, pts[k], p) <= LIGHT.chain.touch + RADIUS);
      if (linked || touch) hurt(w, e, dmg(), hero);
    }
  }
  L.chains = L.chains.filter((c) => c.t > 0 && c.ids.some((id) => w.entities[id]?.state !== 'dead'));
  for (const p of L.pillars) {
    if ((p.t -= DT) > 0) continue;
    L.fx.push({ id: w.nextItem++, kind: 'burst', x: p.x, z: p.z, age: 0 });
    for (const e of foes(w, hero)) if (Math.hypot(e.x - p.x, e.z - p.z) <= LIGHT.pillar.r + RADIUS) hurt(w, e, Math.round(roll(w, hero) * LIGHT.pillar.mult), hero);
  }
  L.pillars = L.pillars.filter((p) => p.t > 0);
}
