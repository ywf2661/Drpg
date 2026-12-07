// 역병 루트(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §4). 2회차 성소 5층에서 기도하는 자의 손을 뿌리치고 그를 쓰러뜨리면:
// - 물약 칸 하나로 둘: 평소엔 「역병의 왕」(게이지가 가득하면 변신), 변신 중엔 「역병의 군주」(2막 엔딩부터). 물약은 마실 수도, 주울 수도 없고 바닥에 생기지도 않는다
// - 역병 게이지(w.plague, 0~PLAGUE_MAX): 무엇으로 쓰러뜨리든 적이 쓰러지면 찬다. 저장되고 죽어도 이어진다(줄어드는 건 변신뿐)
// - 검은 피(루트 기본 규칙): 적을 쓰러뜨리면 체력을 조금, 때리면 준 피해의 일부를 빨아들인다(물약 없는 루트의 회복)
// - 역병의 왕: KING.time초 동안 검은 기사. 밀려나지 않고 받는 피해 −guard, 평타는 긴 검 베기(앞쪽 넓게), 준 피해의 leech만큼 빨아들인다
// three.js·Math.random 금지.
import { clearLine, dist, ext, heavy, hurt, roll, skillHit } from './core';
import { walkable } from './path';
import { hasGift, GIFT_END, PLAGUE_MAX } from './loop2';
import { DT, RADIUS, type Entity, type World } from './rules';
import { stun } from './wizard';

// gain: 쓰러뜨린 적의 게이지(일반·정예·보스)
// blood: 처치할 때 체력 상한의 kill만큼 회복, 준 피해의 leech만큼 흡수(봇 측정: 원거리 직업은 흡수 없이 못 버틴다)
export const BLIGHT = {
  gain: { mob: 2, elite: 10, boss: 25 },
  blood: { kill: 0.03, leech: 0.06 },
  // 역병의 왕. per: 역병의 왕 단계마다(룬·장비 +N) 검은 기사의 피해 +
  // sweep: 평타(앞쪽 arc, 사거리 reach). lord(역병의 군주): 둘레 pull m 적을 끌어당겨 front m에 모으고 r m 검은 웅덩이 — 무기 피해 × mult, stun초 묶음(무거운 적은 끌려오지 않는다)
  king: {
    time: 120, guard: 0.3, leech: 0.12, reach: 2.4, per: 0.1, look: 1.5, // look: 그림만 1.5배(충돌 반지름은 그대로)
    sweep: { arc: (Math.PI * 8) / 9, mult: 1.1 },
    lord: { cd: 12, pull: 7, front: 1.2, r: 4.5, mult: 4, stun: 1.5 },
  },
};

// fx: 그림용 한 번짜리(할퀴기 자국·안개 터짐·흡수). age는 tickBlight가 올린다
// kinds: leech 처치 흡수, rise 변신(검은 불티), pool 역병의 군주(n = 반지름)
export type BlightFx = { id: number; kind: 'leech' | 'rise' | 'pool'; x: number; z: number; facing: number; n: number; age: number };
// king: 변신. on = 변신이 시작됐다(시전한 다음 틱에)
export type King = { on: boolean; t: number };
export type Blight = { fx: BlightFx[]; king?: King | null; lordCd: number };
export const BLIGHT_FX_AGE = 0.4;
export const KING_FX_AGE = 0.7; // rise·pool은 길게
const state = (w: World): Blight => (w.blight ??= { fx: [], lordCd: 0 });
export const kingOn = (w: World) => !!w.blight?.king?.on;
// 층을 옮길 때 넘길 칸(변신해도 칸은 바꾸지 않는다 — 검은 판은 원래 스킬로 친다)
export const kingKeys = (w: Pick<World, 'keys'>): World['keys'] => w.keys;
// 물약 칸에 지금 걸린 것: 변신 중이면 역병의 군주(2막 엔딩부터, 아니면 잠김 null), 아니면 역병의 왕
export const fifthSkill = (w: World) => (kingOn(w) ? (hasGift(w.gifts, GIFT_END) ? ('kingEnd' as const) : null) : ('plagueKing' as const));

// 검은 피: 준 피해 중 빨아들이는 몫(역병 루트 기본 규칙)
export const bloodLeech = (w: World) => (w.route === 'plague' ? BLIGHT.blood.leech : 0);

const foes = (w: World, hero: Entity) => w.entities.filter((e) => e !== hero && e.state !== 'dead' && e.kind !== 'hero');
const heal = (hero: Entity, n: number) => {
  if (n <= 0 || hero.state === 'dead') return;
  hero.hp = Math.min(hero.maxHp, hero.hp + n);
};

// 적이 쓰러졌다(core.ts hurt, 무엇에 쓰러졌든): 게이지가 차고, 검은 피면 체력을 조금 빨아들인다
export function blightKill(w: World, t: Entity) {
  if (w.route !== 'plague') return;
  const g = BLIGHT.gain;
  if (w.blight?.king) return; // 변신 중엔 게이지가 줄기만 한다
  w.plague = Math.min(PLAGUE_MAX, (w.plague ?? 0) + (t.kind === 'boss' || t.kind === 'king' ? g.boss : t.elite ? g.elite : g.mob));
  const hero = w.entities[0];
  if (hero.state !== 'dead') {
    heal(hero, Math.round(hero.maxHp * BLIGHT.blood.kill));
    state(w).fx.push({ id: w.nextItem++, kind: 'leech', x: t.x, z: t.z, facing: 0, n: 0, age: 0 });
  }
}

// (x, z)에서 facing 쪽 반지름 r·각 arc 부채꼴 안의, 주인공과 사이가 트인 적
function inArc(w: World, hero: Entity, x: number, z: number, facing: number, r: number, arc: number) {
  const [fx, fz] = [Math.sin(facing), Math.cos(facing)];
  return foes(w, hero).filter((e) => {
    const [ex, ez] = [e.x - x, e.z - z];
    const d = Math.hypot(ex, ez);
    return d <= r + RADIUS && (d <= RADIUS || (ex * fx + ez * fz) / d >= Math.cos(arc / 2)) && clearLine(w, hero, e);
  });
}

// 한 틱(world.ts step, 세상 차례): 바닥 물약 치우기·변신·역병의 군주 재사용·그림 나이
export function tickBlight(w: World, hero: Entity) {
  if (w.route !== 'plague') return;
  if (w.items.some((i) => i.kind === 'potion')) w.items = w.items.filter((i) => i.kind !== 'potion');
  w.potions = 0;
  const B = w.blight;
  if (!B) return;
  B.fx = B.fx.filter((f) => (f.age += DT) <= (f.kind === 'rise' || f.kind === 'pool' ? KING_FX_AGE : BLIGHT_FX_AGE));
  B.lordCd = Math.max(0, B.lordCd - DT);
  if (B.king) tickKing(w, hero, B, B.king);
}

// ── 역병의 왕: 검은 기사 ──
const kingMult = (w: World) => 1 + BLIGHT.king.per * ext(w, 'plagueKing');

// 역병의 왕(물약 칸): 게이지가 가득일 때만. 변신은 다음 틱(tickKing)
export function plagueKing(w: World): number {
  const B = state(w);
  if ((w.plague ?? 0) < PLAGUE_MAX || B.king) return 0;
  B.king = { on: false, t: BLIGHT.king.time };
  return 1;
}

function tickKing(w: World, hero: Entity, B: Blight, K: King) {
  if (hero.state === 'dead') return endKing(w);
  if (!K.on) {
    K.on = true;
    Object.assign(hero, { phase: 'none', state: 'idle', attackT: 0, skill: false });
    B.fx.push({ id: w.nextItem++, kind: 'rise', x: hero.x, z: hero.z, facing: hero.facing, n: 0, age: 0 });
  }
  K.t -= DT;
  w.plague = Math.max(0, (PLAGUE_MAX * K.t) / BLIGHT.king.time); // 게이지가 남은 시간만큼
  if (K.t <= 0) endKing(w);
}

// 변신이 끝났다: 게이지 0
export function endKing(w: World) {
  if (!w.blight?.king) return;
  w.blight.king = null;
  w.plague = 0;
}

// 평타: 긴 검으로 앞쪽을 넓게(world.ts swing)
export function kingSweep(w: World, hero: Entity) {
  const k = BLIGHT.king;
  for (const e of inArc(w, hero, hero.x, hero.z, hero.facing, k.reach, k.sweep.arc)) hurt(w, e, Math.round(roll(w, hero) * k.sweep.mult * kingMult(w)), hero);
}

// 역병의 군주(변신 중 물약 칸, 2막 엔딩부터): 긴 검을 땅에 꽂는다 → 둘레 적을 모두 끌어당기고 검은 웅덩이가 크게 터진다. 변신은 끝나지 않는다
export function kingEnd(w: World, hero: Entity): number {
  const B = state(w);
  if (!kingOn(w) || !hasGift(w.gifts, GIFT_END) || B.lordCd > 0) return 0;
  const k = BLIGHT.king.lord;
  const near = foes(w, hero).filter((e) => dist(e, hero) <= k.pull && clearLine(w, hero, e));
  near.forEach((e, i) => {
    w.threads.push({ x0: e.x, z0: e.z, x1: hero.x, z1: hero.z, age: 0 });
    if (heavy(e)) return;
    const a = (i / Math.max(1, near.length)) * Math.PI * 2;
    const [tx, tz] = [hero.x + Math.sin(a) * k.front, hero.z + Math.cos(a) * k.front];
    if (walkable(w.grid, Math.floor(tx), Math.floor(tz))) [e.x, e.z] = [tx, tz];
    stun(e, k.stun);
  });
  for (const e of foes(w, hero)) if (dist(e, hero) <= k.r + RADIUS) skillHit(w, e, Math.round(roll(w, hero) * k.mult * kingMult(w)));
  B.fx.push({ id: w.nextItem++, kind: 'pool', x: hero.x, z: hero.z, facing: hero.facing, n: k.r, age: 0 });
  B.lordCd = k.cd;
  return k.cd;
}
