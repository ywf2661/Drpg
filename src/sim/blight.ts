// 역병 루트(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §4). 2회차 성소 5층에서 기도하는 자의 손을 뿌리치고 그를 쓰러뜨리면:
// - 물약 칸 하나로 둘: 평소엔 「역병의 왕」(게이지가 가득하면 변신), 변신 중엔 「역병의 군주」(2막 엔딩부터). 물약은 마실 수도, 주울 수도 없고 바닥에 생기지도 않는다
// - 역병 게이지(w.plague, 0~PLAGUE_MAX): 평타가 적을 맞힐 때마다, 스킬을 쓸 때마다 찬다. 저장되고 죽어도 이어진다(줄어드는 건 변신뿐)
// - 검은 피(루트 기본 규칙): 적을 쓰러뜨리면 체력을 조금, 때리면 준 피해의 일부를 빨아들인다(물약 없는 루트의 회복)
// - 역병의 왕: KING.time초 동안 검은 기사. 밀려나지 않고 받는 피해 −guard, 평타는 긴 검 베기(앞쪽 넓게), 준 피해의 leech만큼 빨아들인다
// three.js·Math.random 금지.
import { clearLine, dist, ext, heavy, hurt, roll, skillHit } from './core';
import { walkable } from './path';
import { giftCount, hasGift, GIFT_END, PLAGUE_MAX } from './loop2';
import { DARK, DT, KEYS, RADIUS, type Entity, type SkillId, type SkillName, type World } from './rules';
import { stun } from './wizard';
import { temper } from './temper';

// gain: 평타(휘두름·평타 화살·마력탄, w.basic)가 적 하나를 맞힐 때마다 basic, 스킬은 맞힌 수와 상관없이 쓸 때마다 skill
// blood: 처치할 때 체력 상한의 kill만큼 회복, 준 피해의 leech만큼 흡수(봇 측정: 원거리 직업은 흡수 없이 못 버틴다)
export const BLIGHT = {
  gain: { basic: 1, skill: 3 }, // 봇: 변신이 끝나고 다시 차기까지 싸움 기사 65초·마법사 48초·강령술사 33초·궁수 19초
  blood: { kill: 0.03, leech: 0.06 },
  // 역병의 왕. per: 역병의 왕 단계마다(룬·장비 +N) 검은 기사의 피해 +
  // sweep: 평타(앞쪽 arc, 사거리 reach). lord(역병의 군주): 둘레 pull m 적을 끌어당겨 front m에 모으고 r m 검은 웅덩이 — 무기 피해 × mult, stun초 묶음(무거운 적은 끌려오지 않는다)
  king: {
    time: 30, guard: 0.3, leech: 0.12, reach: 2.4, per: 0.1, look: 1.5, // look: 그림만 1.5배(충돌 반지름은 그대로)
    lift: 2, // 변신 중 Q W E R에 끼운 스킬(검은 판도): +lift단계(역병의 왕 단계마다 +1 더). 검은 판을 얻을수록 손해가 나지 않게 검은 판에도
    // rise: 변신 장면(sim 초, 무적·제자리). 화면은 그동안 0.3배로 흘러 약 1.5초(main.ts KING_SLOW). roar: 끝나는 순간 포효 — r m 안 적 stun초 넘어짐, 일반 적은 fear초 겁먹고 물러선다
    rise: 0.45, roar: { r: 5, stun: 1, fear: 1.2 },
    fear: { every: 3, r: 3, t: 0.6 }, // 변신 중: every초마다 r m 안의 일반 적이 t초 겁먹어 물러선다(정예·보스는 그대로)
    sweep: { arc: (Math.PI * 8) / 9, mult: 1.1 },
    lord: { cd: 12, pull: 7, front: 1.2, r: 4.5, mult: 4, stun: 1.5 },
  },
};

// fx: 그림용 한 번짜리(할퀴기 자국·안개 터짐·흡수). age는 tickBlight가 올린다
// kinds: leech 처치 흡수, rise 변신(검은 불티), roar 변신 끝의 포효(n = 반지름), pool 역병의 군주(n = 반지름)
export type BlightFx = { id: number; kind: 'leech' | 'rise' | 'roar' | 'pool'; x: number; z: number; facing: number; n: number; age: number };
// king: 변신. on = 변신이 시작됐다(시전한 다음 틱에), rise = 남은 변신 장면(초), fearT = 다음 겁주기까지
// hush: 변신이 끝나도 포효하지 않는다(2막 엔딩 — 포효는 main이 kingRoar로)
export type King = { on: boolean; t: number; rise: number; fearT: number; hush?: boolean };
export type Blight = { fx: BlightFx[]; king?: King | null; lordCd: number };
export const BLIGHT_FX_AGE = 0.4;
export const KING_FX_AGE = 0.7; // rise·pool은 길게
const state = (w: World): Blight => (w.blight ??= { fx: [], lordCd: 0 });
export const kingOn = (w: World) => !!w.blight?.king?.on;
// 변신 장면 중(무적·제자리, 명령을 받지 않는다). 0~1 진행도는 kingRise
export const kingRising = (w: World) => (w.blight?.king?.rise ?? 0) > 0;
export const kingRise = (w: World) => (w.blight?.king ? 1 - (w.blight.king.on ? w.blight.king.rise : BLIGHT.king.rise) / BLIGHT.king.rise : 0);
// 검은 판(§4-3): 2막 보스를 하나 쓰러뜨릴 때마다 DARK 순서로 하나씩 기억한다. 칸은 바꾸지 않는다 — 변신 중 칸에 끼운 스킬이 기억한 것이면 검은 판으로 나간다
export const darkList = (w: Pick<World, 'route' | 'cls' | 'gifts'>): SkillId[] => (w.route === 'plague' ? DARK[w.cls].slice(0, giftCount(w.gifts)) : []);
export const darkOn = (w: World, id: SkillId) => kingOn(w) && darkList(w).includes(id);
export const kingSlot = (w: World, key: SkillName): SkillId | null => w.keys[key] ?? null;
// 변신 중 칸 스킬이 더 받는 단계(core.ts rank). 내 빌드도 변신하면 세진다
export const kingLift = (w: World, id: SkillId): number => (kingOn(w) && KEYS.some((k) => w.keys[k] === id) ? BLIGHT.king.lift + ext(w, 'plagueKing') : 0);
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

// 게이지가 찬다(평타가 맞았다 core.ts hurt / 스킬을 썼다 world.ts). 변신 중엔 줄기만 한다
export function blightGain(w: World, n: number) {
  if (w.route !== 'plague' || w.blight?.king) return;
  w.plague = Math.min(PLAGUE_MAX, (w.plague ?? 0) + n);
}

// 적이 쓰러졌다(core.ts hurt, 무엇에 쓰러졌든): 검은 피면 체력을 조금 빨아들인다
export function blightKill(w: World, t: Entity) {
  if (w.route !== 'plague') return;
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
  B.fx = B.fx.filter((f) => (f.age += DT) <= (f.kind === 'leech' ? BLIGHT_FX_AGE : KING_FX_AGE));
  B.lordCd = Math.max(0, B.lordCd - DT);
  if (B.king) tickKing(w, hero, B, B.king);
}

// ── 역병의 왕: 검은 기사 ──
const kingMult = (w: World) => 1 + BLIGHT.king.per * ext(w, 'plagueKing');

// 역병의 왕(물약 칸): 게이지가 가득일 때만. 변신은 다음 틱(tickKing)
export function plagueKing(w: World): number {
  const B = state(w);
  if ((w.plague ?? 0) < PLAGUE_MAX || B.king) return 0;
  B.king = { on: false, t: BLIGHT.king.time, rise: BLIGHT.king.rise, fearT: BLIGHT.king.fear.every };
  return 1;
}

function tickKing(w: World, hero: Entity, B: Blight, K: King) {
  if (hero.state === 'dead') return endKing(w);
  if (!K.on) {
    K.on = true;
    Object.assign(hero, { phase: 'none', state: 'idle', attackT: 0, skill: false });
    B.fx.push({ id: w.nextItem++, kind: 'rise', x: hero.x, z: hero.z, facing: hero.facing, n: 0, age: 0 });
  }
  if (K.rise > 0) {
    // 변신 장면: 제자리에 서서(무적 — core.ts hurt) 검은 갑주가 차오른다. 끝나는 순간 포효
    Object.assign(hero, { state: 'idle', path: [], target: null, attackT: 0, skill: false });
    if ((K.rise -= DT) <= 1e-9) (K.rise = 0), !K.hush && roar(w, hero, B);
    return;
  }
  if ((K.fearT -= DT) <= 0) {
    K.fearT = BLIGHT.king.fear.every;
    const f = BLIGHT.king.fear;
    for (const e of foes(w, hero)) if (meek(e) && dist(e, hero) <= f.r) e.fearT = Math.max(e.fearT, f.t);
  }
  K.t -= DT;
  w.plague = Math.max(0, (PLAGUE_MAX * K.t) / BLIGHT.king.time); // 게이지가 남은 시간만큼
  if (K.t <= 0) endKing(w);
}

// 겁먹는 일반 적(정예·보스·무거운 적은 그대로)
const meek = (e: Entity) => !e.elite && e.kind !== 'boss' && e.kind !== 'king' && !heavy(e) && e.id >= 0;
// 포효: 둘레 적이 넘어지고(기절) 일반 적은 겁먹어 물러선다
function roar(w: World, hero: Entity, B: Blight) {
  const r = BLIGHT.king.roar;
  for (const e of foes(w, hero)) {
    if (dist(e, hero) > r.r + RADIUS) continue;
    if (!heavy(e)) stun(e, r.stun);
    if (meek(e)) e.fearT = Math.max(e.fearT, r.stun + r.fear);
  }
  B.fx.push({ id: w.nextItem++, kind: 'roar', x: hero.x, z: hero.z, facing: hero.facing, n: r.r, age: 0 });
}

// 2막 엔딩(sim/riftclose.ts): 게이지와 상관없이 변신하고, 포효는 따로
export const kingScene = (w: World) => void (state(w).king = { on: false, t: BLIGHT.king.time, rise: BLIGHT.king.rise, fearT: BLIGHT.king.fear.every, hush: true });
export const kingRoar = (w: World) => roar(w, w.entities[0], state(w));
// 변신이 끝났다: 게이지 0
export function endKing(w: World) {
  if (!w.blight?.king) return;
  w.blight.king = null;
  w.plague = 0;
}

// 평타: 긴 검으로 앞쪽을 넓게(world.ts swing)
export function kingSweep(w: World, hero: Entity) {
  const k = BLIGHT.king;
  const hit = inArc(w, hero, hero.x, hero.z, hero.facing, k.reach, k.sweep.arc);
  for (const e of hit) hurt(w, e, Math.round(roll(w, hero) * k.sweep.mult * kingMult(w)), hero);
  temper(w, hero, hit); // 벼린 칼날(기사)은 검은 평타에도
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
