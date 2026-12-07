// 빛 루트(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §3). 2회차 성소 5층에서 기도하는 자의 손을 잡으면:
// 내 스킬·장비는 그대로, 그 위에 빛이 얹힌다. 2막 보스를 쓰러뜨릴 때마다 하나씩 열린다(w.gifts, sim/loop2.ts GIFT)
// - 성수: 물약이 성수가 된다(최대 LIGHT.water.max)
// - 성역(뱃사공): 성수를 마시면 나를 따라다니는 빛의 원 — 안에 있는 동안 스킬 재사용 대기가 두 배 빨리, 원에 든 적은 빛에 타며 느려진다
// - 빛의 사슬(약탈자 우두머리): 스킬에 맞은 적끼리 이어지고, 하나가 맞으면 나머지가 그 피해를 나눠 받는다
// - 빛벼림(광산 감독관): 스킬이 맞을 때마다 빛 속성 추가타(무기 피해의 일부, 한 적에 초당 몇 번까지, 되풀이 없음)
// - 강화(문지기 사제): 원이 넓고 오래, 사슬이 더 많이 더 많이 나눈다
// - 기도의 응답(2막 엔딩): 스킬을 맞힐수록 빛 게이지가 찬다. 가득하면 성수 칸이 기도의 응답 — 기도하는 자가 내려와 함께 싸운다
// "스킬이 맞았다" = 주인공이 준 피해 중 평타(휘두름·평타 화살·마력탄)가 아닌 것(core.ts hurt → lightHit, world.ts가 평타 동안 w.basic을 켠다).
// three.js·Math.random 금지.
import { dist, hurt, roll } from './core';
import { GIFT, GIFT_END, hasGift } from './loop2';
import { walkable } from './path';
import { DT, type Entity, type World } from './rules';
import { stun } from './wizard';

export const LIGHT = {
  water: { max: 4 },
  // 성역: 반지름 m·초(강화), 원 안에서 재사용 대기가 도는 배수, 적이 타는 피해(초당 무기 피해 ×, tick초마다)·느려짐 배율
  sanctum: { r: 3, t: 8, rUp: 4, tUp: 12, cd: 2, burn: 0.3, tick: 0.5, slow: 0.6 },
  // 빛의 사슬: 이어져 있는 초, 한 번에 이어지는 수·나눠 받는 몫(강화)
  chain: { t: 4, n: 3, share: 0.4, nUp: 5, shareUp: 0.6 },
  // 빛벼림: 무기 피해 × mult, 한 적에 초당 per번까지
  forge: { mult: 0.25, per: 5 },
  // 빛 게이지: 가득(max), 스킬이 맞을 때 hit, 사슬로 나눠 줄 때 share만큼
  gauge: { max: 120, hit: 1, share: 0.5 },
  // 기도의 응답: 머무는 초, 곁(m), 빛줄(ray — cd초마다 사거리 range 안 적 하나, 무기 피해 × mult), 빛기둥(pillar — 예고 tell초 뒤 반지름 r, × mult, 기절 stun초)
  answer: { t: 15, side: 1.6, ray: { cd: 0.9, range: 8, mult: 1.2 }, pillar: { cd: 4, tell: 0.6, r: 2.5, mult: 3, stun: 1 } },
};

// 그림(render/lightfx.ts): wave 성수, forge 금빛 칼빛(X), share 사슬을 타고 달리는 빛 알갱이(x,z → tx,tz), ray 기도하는 자의 빛줄, mark 빛기둥 예고, pillar 빛기둥, descend 내려옴, ascend 흩어짐
export type LightFx = { id: number; kind: 'wave' | 'forge' | 'share' | 'ray' | 'mark' | 'pillar' | 'descend' | 'ascend'; x: number; z: number; tx?: number; tz?: number; dmg?: number; ent?: number; age: number };
export type Prayer = { x: number; z: number; t: number; rayCd: number; pillarCd: number; mark: { x: number; z: number; t: number } | null; facing: number };
export type Lit = {
  fx: LightFx[];
  sanctum?: { t: number; r: number; burn: number }; // 성역(주인공을 따라다닌다)
  links: { id: number; t: number }[]; // 빛의 사슬로 이어진 적
  forged: Record<number, { n: number; t: number }>; // 빛벼림: 적마다 1초 창 안에 들어간 수
  queue: number[]; // 빛벼림을 기다리는 적 id(hurt 도중에 같은 적을 다시 치지 않게 다음 틱에)
  gauge: number; // 빛 게이지(저장 — main.ts)
  prayer: Prayer | null; // 기도의 응답으로 내려온 기도하는 자
};
export const FX_AGE = 0.6;
const FX_LONG: Partial<Record<LightFx['kind'], number>> = { pillar: 0.9, ray: 0.35, descend: 1.2, ascend: 1.2, mark: LIGHT.answer.pillar.tell };

export const lit = (w: World): Lit => (w.lit ??= { fx: [], links: [], forged: {}, queue: [], gauge: 0, prayer: null });
export const potionMax = (w: Pick<World, 'route'>, base: number) => (w.route === 'light' ? LIGHT.water.max : w.route === 'plague' ? 0 : base); // 역병 루트: 물약 칸은 역병의 왕 칸
const has = (w: World, bit: number) => w.route === 'light' && hasGift(w.gifts, bit);
const upgraded = (w: World) => has(w, GIFT.priest);
const fx = (w: World, f: Omit<LightFx, 'id' | 'age'>) => lit(w).fx.push({ id: w.nextItem++, age: 0, ...f });
const foes = (w: World) => w.entities.filter((e) => e.kind !== 'hero' && e.state !== 'dead');

// 성역 안에 있나(원의 가운데 = 주인공)
export const inSanctum = (w: World, e: Entity) => {
  const s = w.lit?.sanctum;
  if (!s) return false;
  const h = w.entities[0];
  return Math.hypot(e.x - h.x, e.z - h.z) <= s.r;
};
// 스킬 재사용 대기가 도는 배수(world.ts step)
export const cdRate = (w: World) => (w.lit?.sanctum ? LIGHT.sanctum.cd : 1);
// 적 걸음 배율(core.ts moveSpeed)
export const lightSlow = (w: World, e: Entity) => (e.kind !== 'hero' && w.lit?.sanctum && inSanctum(w, e) ? LIGHT.sanctum.slow : 1);
// 빛 게이지 가득 → 성수 칸이 기도의 응답
export const answerReady = (w: World) => has(w, GIFT_END) && (w.lit?.gauge ?? 0) >= LIGHT.gauge.max && !w.lit?.prayer;

// 성수를 마셨다
export function holyDrink(w: World, hero: Entity) {
  fx(w, { kind: 'wave', x: hero.x, z: hero.z });
  if (!has(w, GIFT.ferryman)) return;
  const S = LIGHT.sanctum;
  lit(w).sanctum = { t: upgraded(w) ? S.tUp : S.t, r: upgraded(w) ? S.rUp : S.r, burn: 0 };
}

// 기도의 응답: 성수 칸을 누르면(가득일 때) 기도하는 자가 빛기둥을 타고 주인공 곁에 내려온다. 게이지는 비고 성수 개수는 그대로
export function answer(w: World, hero: Entity) {
  if (!answerReady(w)) return false;
  const L = lit(w);
  L.gauge = 0;
  const [x, z] = besideHero(w, hero);
  L.prayer = { x, z, t: LIGHT.answer.t, rayCd: 0.6, pillarCd: 1.2, mark: null, facing: hero.facing };
  fx(w, { kind: 'descend', x, z });
  return true;
}
function besideHero(w: World, hero: Entity): [number, number] {
  const s = LIGHT.answer.side;
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
    const [x, z] = [hero.x + Math.sin(hero.facing + a) * s, hero.z + Math.cos(hero.facing + a) * s];
    if (walkable(w.grid, Math.floor(x), Math.floor(z))) return [x, z];
  }
  return [hero.x, hero.z];
}

// 주인공이 적에게 피해를 줬다(core.ts hurt, 준 만큼). 평타·성역 불길·기도하는 자의 빛·나눠 받은 피해면 아무 일도 없다
export function lightHit(w: World, t: Entity, dealt: number) {
  if (w.route !== 'light' || w.basic || w.lightBusy === 'share' || dealt <= 0 || t.kind === 'hero') return;
  const L = lit(w);
  const forging = w.lightBusy === 'forge'; // 빛벼림 추가타: 사슬로만 나눠진다(되풀이 없음)
  if (!forging && has(w, GIFT_END) && !L.prayer) L.gauge = Math.min(LIGHT.gauge.max, L.gauge + LIGHT.gauge.hit);
  if (has(w, GIFT.chief)) {
    if (!forging) link(w, L, t);
    share(w, L, t, dealt);
  }
  if (!forging && has(w, GIFT.foreman) && t.state !== 'dead') forge(L, t);
}

function link(w: World, L: Lit, t: Entity) {
  const C = LIGHT.chain;
  const n = upgraded(w) ? C.nUp : C.n;
  const at = L.links.find((l) => l.id === t.id);
  if (at) at.t = C.t;
  else L.links.push({ id: t.id, t: C.t });
  while (L.links.length > n) L.links.shift(); // 가장 오래된 것부터 풀린다
}

function share(w: World, L: Lit, t: Entity, dealt: number) {
  if (!L.links.some((l) => l.id === t.id)) return;
  const part = Math.round(dealt * (upgraded(w) ? LIGHT.chain.shareUp : LIGHT.chain.share));
  if (part <= 0) return;
  const hero = w.entities[0];
  const was = w.lightBusy;
  w.lightBusy = 'share'; // 나눠 받은 피해는 다시 나누지 않는다
  for (const l of [...L.links]) {
    const o = w.entities[l.id];
    if (!o || o === t || o.state === 'dead') continue;
    fx(w, { kind: 'share', x: t.x, z: t.z, tx: o.x, tz: o.z, ent: o.id });
    hurt(w, o, part, hero);
    if (has(w, GIFT_END) && !L.prayer) L.gauge = Math.min(LIGHT.gauge.max, L.gauge + LIGHT.gauge.share);
  }
  w.lightBusy = was;
}

function forge(L: Lit, t: Entity) {
  const c = (L.forged[t.id] ??= { n: 0, t: 0 });
  if (c.t <= 0) [c.n, c.t] = [0, 1];
  if (c.n >= LIGHT.forge.per) return; // 연타 스킬로 화면이 하얘지지 않게
  c.n++;
  L.queue.push(t.id);
}
function forgeNow(w: World, t: Entity) {
  if (t.state === 'dead') return;
  const hero = w.entities[0];
  const before = t.hp;
  w.lightBusy = 'forge';
  hurt(w, t, Math.max(1, Math.round(roll(w, hero) * LIGHT.forge.mult)), hero);
  w.lightBusy = undefined;
  fx(w, { kind: 'forge', x: t.x, z: t.z, ent: t.id, dmg: Math.max(0, before - t.hp) });
}

// 한 틱(world.ts step, 세상 차례)
export function tickLight(w: World, hero: Entity) {
  const L = w.lit;
  if (!L) return;
  L.fx = L.fx.filter((f) => (f.age += DT) <= (FX_LONG[f.kind] ?? FX_AGE));
  L.links = L.links.filter((l) => (l.t -= DT) > 0 && w.entities[l.id]?.state !== 'dead');
  for (const k in L.forged) if ((L.forged[k].t -= DT) <= 0) delete L.forged[k];
  for (const id of L.queue.splice(0)) if (w.entities[id]) forgeNow(w, w.entities[id]);
  const S = L.sanctum;
  if (S) {
    if ((S.t -= DT) <= 0 || hero.state === 'dead') L.sanctum = undefined;
    else if ((S.burn -= DT) <= 0) {
      // 원에 든 적이 빛에 탄다(약하게). 스킬이 아니라 빛벼림·사슬·게이지는 부르지 않는다
      S.burn = LIGHT.sanctum.tick;
      const dmg = Math.max(1, Math.round(roll(w, hero) * LIGHT.sanctum.burn * LIGHT.sanctum.tick));
      w.lightBusy = 'share';
      for (const e of foes(w)) if (inSanctum(w, e)) hurt(w, e, dmg, hero);
      w.lightBusy = undefined;
    }
  }
  tickPrayer(w, L, hero);
}

// 기도하는 자: 주인공 곁을 따라다니며 빛줄로 하나씩, 빛기둥으로 무리를 친다(1막 성기사의 빛줄·성검·후광 — 그림은 render/lightfx.ts). 맞지 않는다
function tickPrayer(w: World, L: Lit, hero: Entity) {
  const P = L.prayer;
  if (!P) return;
  const A = LIGHT.answer;
  if ((P.t -= DT) <= 0 || hero.state === 'dead') {
    fx(w, { kind: 'ascend', x: P.x, z: P.z });
    L.prayer = null;
    return;
  }
  // 곁으로(멀어지면 따라 걷는다)
  const [gx, gz] = besideHero(w, hero);
  const d = Math.hypot(gx - P.x, gz - P.z);
  if (d > 0.3) {
    const step = Math.min(d, 5 * DT);
    [P.x, P.z] = [P.x + ((gx - P.x) / d) * step, P.z + ((gz - P.z) / d) * step];
  }
  const me = { x: P.x, z: P.z } as Entity;
  const near = foes(w).filter((e) => dist(me, e) <= A.ray.range).sort((a, b) => dist(me, a) - dist(me, b));
  w.lightBusy = 'share'; // 기도하는 자의 빛은 내 스킬이 아니다(게이지·사슬·빛벼림 없음)
  if ((P.rayCd -= DT) <= 0 && near.length) {
    const t = near[0];
    P.rayCd = A.ray.cd;
    P.facing = Math.atan2(t.x - P.x, t.z - P.z);
    fx(w, { kind: 'ray', x: P.x, z: P.z, tx: t.x, tz: t.z, ent: t.id });
    hurt(w, t, Math.round(roll(w, hero) * A.ray.mult), hero);
  }
  if (P.mark && (P.mark.t -= DT) <= 0) {
    const m = P.mark;
    P.mark = null;
    fx(w, { kind: 'pillar', x: m.x, z: m.z });
    for (const e of foes(w)) {
      if (Math.hypot(e.x - m.x, e.z - m.z) > A.pillar.r) continue;
      hurt(w, e, Math.round(roll(w, hero) * A.pillar.mult), hero);
      if (e.state !== 'dead') stun(e, A.pillar.stun);
    }
  }
  if ((P.pillarCd -= DT) <= 0 && near.length && !P.mark) {
    // 가장 많이 모인 적 자리에 빛기둥(예고 → 꽂힘)
    const best = near.reduce((a, b) => (crowd(near, b) > crowd(near, a) ? b : a));
    P.pillarCd = A.pillar.cd;
    P.mark = { x: best.x, z: best.z, t: A.pillar.tell };
    fx(w, { kind: 'mark', x: best.x, z: best.z });
  }
  w.lightBusy = undefined;
}
const crowd = (es: Entity[], c: Entity) => es.filter((e) => Math.hypot(e.x - c.x, e.z - c.z) <= LIGHT.answer.pillar.r).length;
