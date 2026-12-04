// 역병 루트(설계: docs/superpowers/specs/2026-12-03-loop2-routes-design.md §4). 2회차 성소 5층에서 기도하는 자의 손을 뿌리치면:
// - 물약 칸이 다섯째 스킬 칸(ALL_KEYS의 'fifth', 단축키 1)이 된다. 물약은 마실 수도, 주울 수도 없고 바닥에 생기지도 않는다
// - 역병 게이지(w.plague, 0~PLAGUE_MAX): 무엇으로 쓰러뜨리든 적이 쓰러지면 찬다. 저장되고 죽어도 이어진다(줄어드는 건 변신뿐)
// - 역병 탭(PLAGUE_TAB): 검은 손톱·그림자 걸음(액티브), 검은 피(패시브), 역병의 왕(궁극기)
// - 역병의 왕(§4-4): 게이지가 가득할 때 KING.time초 동안 검은 기사. 게이지가 시간만큼 줄고, Q W E R이 KING_SKILLS로 바뀐다(끝나면 되돌린다).
//   밀려나지 않고 받는 피해 −guard, 평타는 긴 검 베기(앞쪽 넓게), 준 피해의 leech만큼 빨아들인다. 다섯째 칸은 잠긴다
// three.js·Math.random 금지.
import { clearLine, dist, ext, cdExt, heavy, heroMax, hurt, knock, rank, roll, skillHit, syn } from './core';
import { walkable } from './path';
import { PLAGUE_MAX } from './loop2';
import { DT, KEY_CD, KEYS, KING_SKILLS, RADIUS, type Entity, type World } from './rules';
import { aimDir, stun } from './wizard';

// gain: 쓰러뜨린 적의 게이지(일반·정예·보스)
// blood: 게이지가 가득일 때 주는 피해 +dmg·체력 상한 −hp, 처치할 때 체력 상한의 kill(+단계마다 killPer)만큼 회복
// claw: 앞쪽 reach m·arc 라디안 부채꼴을 gap초 간격으로 swipes번, 한 번에 무기 피해 × mult(+단계마다 per), 준 피해의 leech(+단계마다 leechPer)만큼 회복
// step: 검은 안개로 dist m를 speed m/s로 미끄러진다(구르기처럼 무적), 지나치며 r m 안의 적에게 무기 피해 × mult(+단계마다 per) 한 번씩
export const BLIGHT = {
  gain: { mob: 2, elite: 10, boss: 25 },
  blood: { dmg: 0.3, hp: 0.3, kill: 0.02, killPer: 0.004, leech: 0.03, leechPer: 0.01 }, // leech: 준 피해 흡수(물약 없는 루트의 회복 — 봇 측정: 원거리 직업은 손톱만으로 못 버틴다)
  claw: { cd: 4, cdPer: 0.2, reach: 2.6, arc: (2 * Math.PI) / 3, swipes: 3, gap: 0.16, mult: 0.6, per: 0.08, leech: 0.25, leechPer: 0.03 },
  step: { cd: 7, cdPer: 0.4, dist: 6, speed: 16, r: 1.1, mult: 1.3, per: 0.18 },
  // 역병의 왕. per: 역병의 왕 단계마다 검은 기사의 피해 +
  // sweep: 평타(앞쪽 arc, 사거리 reach). slash(Q): 앞쪽 r·arc를 베고 scar초 뒤 같은 자리가 한 번 더(scarMult). charge(W): dist m를 speed로 들이받으며 길 위의 적을 옆으로 push m
  // thread(E): 둘레 r m 적 max까지 앞 front m로 끌어와 stun초 묶는다(무거운 적은 끌려오지 않는다). end(R): 반지름 r, 무기 피해 × (base + per × 남은 시간 비율), 변신이 끝난다
  king: {
    time: 120, guard: 0.3, leech: 0.12, reach: 2.4, per: 0.1, look: 1.3, // look: 그림만 1.3배(충돌 반지름은 그대로)
    sweep: { arc: (Math.PI * 8) / 9, mult: 1.1 },
    slash: { cd: 2.5, r: 3.4, arc: (Math.PI * 10) / 9, mult: 2.2, scar: 1, scarMult: 1.2 },
    charge: { cd: 5, dist: 7, speed: 20, r: 1.3, mult: 1.6, push: 2.5 },
    thread: { cd: 8, r: 6, max: 8, front: 1.4, stun: 2, mult: 0.6 },
    end: { r: 4.5, base: 2, per: 4 },
  },
};

// fx: 그림용 한 번짜리(할퀴기 자국·안개 터짐·흡수). age는 tickBlight가 올린다
// kinds: claw 할퀸 자국, mist 안개 터짐, leech 처치 흡수, rise 변신(검은 불티), slash 검붉은 베기, scar 남은 줄이 터짐, pool 역병의 군주(n = 반지름)
export type BlightFx = { id: number; kind: 'claw' | 'mist' | 'leech' | 'rise' | 'slash' | 'scar' | 'pool'; x: number; z: number; facing: number; n: number; age: number };
// king: 변신. on = Q W E R을 바꿔 끼웠다(시전한 다음 틱에 — 시전한 칸의 재사용 대기가 먼저 걸리게). keys·cds·full = 원래 칸·재사용 대기
export type King = { on: boolean; t: number; keys: World['keys']; cds: number[]; full: number[]; scars: { x: number; z: number; facing: number; t: number }[]; charge: { hit: number[] } | null };
export type Blight = { claw: { left: number; t: number } | null; step: { hit: number[] } | null; fx: BlightFx[]; king?: King | null };
export const BLIGHT_FX_AGE = 0.4;
export const KING_FX_AGE = 0.7; // rise·pool은 길게
const state = (w: World): Blight => (w.blight ??= { claw: null, step: null, fx: [] });
export const kingOn = (w: World) => !!w.blight?.king?.on;
// 층을 옮길 때 넘길 칸: 변신 중이면 원래 칸
export const kingKeys = (w: Pick<World, 'keys'> & { blight?: World['blight'] }): World['keys'] => (w.blight?.king?.on ? w.blight.king.keys : w.keys);

export const clawStat = (w: World) => ({ cd: BLIGHT.claw.cd - BLIGHT.claw.cdPer * cdExt(w, 'blackClaw'), mult: (BLIGHT.claw.mult + BLIGHT.claw.per * ext(w, 'blackClaw')) * syn(w, 'blackClaw'), leech: BLIGHT.claw.leech + BLIGHT.claw.leechPer * ext(w, 'blackClaw') });
export const stepStat = (w: World) => ({ cd: BLIGHT.step.cd - BLIGHT.step.cdPer * cdExt(w, 'shadowStep'), mult: (BLIGHT.step.mult + BLIGHT.step.per * ext(w, 'shadowStep')) * syn(w, 'shadowStep') });
export const bloodStat = (w: World) => ({ kill: BLIGHT.blood.kill + BLIGHT.blood.killPer * ext(w, 'blackBlood'), leech: BLIGHT.blood.leech + BLIGHT.blood.leechPer * ext(w, 'blackBlood') });
// 검은 피: 준 피해 중 빨아들이는 몫(역병 루트에서 배웠을 때만)
export const bloodLeech = (w: World) => (w.route === 'plague' && rank(w, 'blackBlood') ? bloodStat(w).leech : 0);

// 검은 피: 게이지 비율(배웠을 때만)
const bloodFill = (w: World) => (w.route === 'plague' && rank(w, 'blackBlood') ? Math.min(1, (w.plague ?? 0) / PLAGUE_MAX) : 0);
export const bloodDmg = (w: World) => 1 + BLIGHT.blood.dmg * bloodFill(w);
export const bloodHp = (w: World) => 1 - BLIGHT.blood.hp * bloodFill(w);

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
  if (rank(w, 'blackBlood') && hero.state !== 'dead') {
    heal(hero, Math.round(hero.maxHp * bloodStat(w).kill));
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

// 검은 손톱: 조준한 쪽(없으면 가까운 적, 그것도 없으면 바라보는 쪽)을 세 번 할퀸다. 첫 번은 바로, 나머지는 tickBlight가
export function blackClaw(w: World, hero: Entity, x?: number, z?: number): number {
  const [dx, dz] = aimDir(w, hero, BLIGHT.claw.reach + 2, x, z);
  hero.facing = Math.atan2(dx, dz);
  state(w).claw = { left: BLIGHT.claw.swipes, t: 0 };
  swipe(w, hero);
  return clawStat(w).cd;
}
function swipe(w: World, hero: Entity) {
  const B = state(w);
  if (!B.claw) return;
  const n = BLIGHT.claw.swipes - B.claw.left;
  B.claw.left--;
  B.claw.t = BLIGHT.claw.gap;
  if (B.claw.left <= 0) B.claw = null;
  B.fx.push({ id: w.nextItem++, kind: 'claw', x: hero.x, z: hero.z, facing: hero.facing, n, age: 0 });
  const st = clawStat(w);
  let dealt = 0;
  for (const e of inArc(w, hero, hero.x, hero.z, hero.facing, BLIGHT.claw.reach, BLIGHT.claw.arc)) {
    const before = e.hp;
    skillHit(w, e, Math.round(roll(w, hero) * st.mult));
    dealt += Math.max(0, before - e.hp);
  }
  heal(hero, Math.round(dealt * st.leech));
}

// 그림자 걸음: 조준한 쪽으로 검은 안개가 되어 미끄러진다(구르기 단계를 빌린다 — 무적, 벽에서 멈춘다)
export function shadowStep(w: World, hero: Entity, x?: number, z?: number): number {
  const [dx, dz] = aimDir(w, hero, BLIGHT.step.dist, x, z);
  Object.assign(hero, { phase: 'roll', phaseT: BLIGHT.step.dist, dx, dz, state: 'move', path: [], attackT: 0, skill: false, repathT: 0, facing: Math.atan2(dx, dz) });
  w.rollSpeed = BLIGHT.step.speed;
  const B = state(w);
  B.step = { hit: [] };
  B.fx.push({ id: w.nextItem++, kind: 'mist', x: hero.x, z: hero.z, facing: hero.facing, n: 0, age: 0 });
  return stepStat(w).cd;
}

// 한 틱(world.ts step, 세상 차례): 바닥 물약 치우기·체력 상한(검은 피)·할퀴기·그림자 걸음·그림 나이
export function tickBlight(w: World, hero: Entity) {
  if (w.route !== 'plague') return;
  if (w.items.some((i) => i.kind === 'potion')) w.items = w.items.filter((i) => i.kind !== 'potion');
  w.potions = 0;
  if (w.cls !== 'necromancer') {
    // 강령술사는 생명 묶음(bindLife)이 heroMax로 매 틱 맞춘다
    hero.maxHp = heroMax(w);
    hero.hp = Math.min(hero.hp, hero.maxHp);
  }
  const B = w.blight;
  if (!B) return;
  B.fx = B.fx.filter((f) => (f.age += DT) <= (f.kind === 'rise' || f.kind === 'pool' ? KING_FX_AGE : BLIGHT_FX_AGE));
  if (B.king) tickKing(w, hero, B, B.king);
  if (B.claw && hero.state !== 'dead' && (B.claw.t -= DT) <= 0) swipe(w, hero);
  if (B.step) {
    if (hero.phase !== 'roll' || hero.state === 'dead') B.step = null;
    else {
      const st = stepStat(w);
      for (const e of foes(w, hero)) {
        if (B.step.hit.includes(e.id) || dist(e, hero) > BLIGHT.step.r + RADIUS) continue;
        B.step.hit.push(e.id);
        skillHit(w, e, Math.round(roll(w, hero) * st.mult));
      }
    }
  }
}

// ── 역병의 왕: 검은 기사 ──
const kingMult = (w: World) => 1 + BLIGHT.king.per * ext(w, 'plagueKing');
const kingHit = (w: World, hero: Entity, e: Entity, mult: number) => skillHit(w, e, Math.round(roll(w, hero) * mult * kingMult(w)));

// 역병의 왕(칸): 게이지가 가득일 때만. 칸 바꾸기는 다음 틱(tickKing)
export function plagueKing(w: World): number {
  const B = state(w);
  if ((w.plague ?? 0) < PLAGUE_MAX || B.king) return 0;
  B.king = { on: false, t: BLIGHT.king.time, keys: { ...w.keys }, cds: [], full: [], scars: [], charge: null };
  return 1;
}

function tickKing(w: World, hero: Entity, B: Blight, K: King) {
  if (hero.state === 'dead') return endKing(w, hero);
  if (!K.on) {
    // 변신: 원래 칸·재사용 대기를 맡겨 두고 검은 기사의 Q W E R로
    Object.assign(K, { on: true, keys: { ...w.keys }, cds: KEYS.map((k) => w[KEY_CD[k]]), full: KEYS.map((k) => w.cdFull[k]) });
    w.keys = { cleave: KING_SKILLS[0], dash: KING_SKILLS[1], shout: KING_SKILLS[2], throw: KING_SKILLS[3], fifth: K.keys.fifth };
    for (const k of KEYS) [w[KEY_CD[k]], w.cdFull[k]] = [0, 1];
    Object.assign(hero, { phase: 'none', state: 'idle', attackT: 0, skill: false });
    B.fx.push({ id: w.nextItem++, kind: 'rise', x: hero.x, z: hero.z, facing: hero.facing, n: 0, age: 0 });
  }
  K.t -= DT;
  w.plague = Math.max(0, (PLAGUE_MAX * K.t) / BLIGHT.king.time); // 게이지가 남은 시간만큼
  for (const s of K.scars) {
    if ((s.t -= DT) > 0) continue;
    B.fx.push({ id: w.nextItem++, kind: 'scar', x: s.x, z: s.z, facing: s.facing, n: 0, age: 0 });
    for (const e of inArc(w, hero, s.x, s.z, s.facing, BLIGHT.king.slash.r, BLIGHT.king.slash.arc)) kingHit(w, hero, e, BLIGHT.king.slash.scarMult);
  }
  K.scars = K.scars.filter((s) => s.t > 0);
  if (K.charge) {
    if (hero.phase !== 'roll') K.charge = null;
    else
      for (const e of foes(w, hero)) {
        if (K.charge.hit.includes(e.id) || dist(e, hero) > BLIGHT.king.charge.r + RADIUS) continue;
        K.charge.hit.push(e.id);
        kingHit(w, hero, e, BLIGHT.king.charge.mult);
        // 길 옆으로 날려 보낸다(앞으로 조금 더)
        const side = (e.x - hero.x) * hero.dz - (e.z - hero.z) * hero.dx >= 0 ? 1 : -1;
        const [kx, kz] = [hero.dz * side + hero.dx * 0.5, -hero.dx * side + hero.dz * 0.5];
        const n = Math.hypot(kx, kz) || 1;
        if (e.state !== 'dead') knock(w, e, kx / n, kz / n, BLIGHT.king.charge.push);
      }
  }
  if (K.t <= 0) endKing(w, hero);
}

// 변신이 끝났다: 원래 칸으로(재사용 대기는 그동안 흐른 만큼 줄어 있다), 게이지 0
export function endKing(w: World, hero: Entity) {
  const K = w.blight?.king;
  if (!K) return;
  if (K.on) {
    const gone = BLIGHT.king.time - Math.max(0, K.t);
    w.keys = { ...K.keys };
    KEYS.forEach((k, i) => ([w[KEY_CD[k]], w.cdFull[k]] = [Math.max(0, K.cds[i] - gone), K.full[i]]));
  }
  w.blight!.king = null;
  w.plague = 0;
  if (hero.phase === 'roll' && K.charge) Object.assign(hero, { phase: 'none', state: 'idle', path: [] });
}

// 평타: 긴 검으로 앞쪽을 넓게(world.ts swing)
export function kingSweep(w: World, hero: Entity) {
  const k = BLIGHT.king;
  for (const e of inArc(w, hero, hero.x, hero.z, hero.facing, k.reach, k.sweep.arc)) hurt(w, e, Math.round(roll(w, hero) * k.sweep.mult * kingMult(w)), hero);
}

const faceAim = (w: World, hero: Entity, range: number, x?: number, z?: number) => {
  const [dx, dz] = aimDir(w, hero, range, x, z);
  hero.facing = Math.atan2(dx, dz);
  return [dx, dz] as const;
};
// Q 검붉은 베기: 앞쪽을 넓게 베고, 벤 자리에 붉은 줄이 남아 scar초 뒤 한 번 더 터진다
export function kingSlash(w: World, hero: Entity, x?: number, z?: number): number {
  const k = BLIGHT.king.slash;
  faceAim(w, hero, k.r + 2, x, z);
  for (const e of inArc(w, hero, hero.x, hero.z, hero.facing, k.r, k.arc)) kingHit(w, hero, e, k.mult);
  state(w).fx.push({ id: w.nextItem++, kind: 'slash', x: hero.x, z: hero.z, facing: hero.facing, n: 0, age: 0 });
  w.blight!.king?.scars.push({ x: hero.x, z: hero.z, facing: hero.facing, t: k.scar });
  return k.cd;
}
// W 검은 돌진: 앞으로 길게 들이받는다(구르기 단계를 빌린다), 길 위의 적을 옆으로 날려 보낸다
export function kingCharge(w: World, hero: Entity, x?: number, z?: number): number {
  const k = BLIGHT.king.charge;
  const [dx, dz] = faceAim(w, hero, k.dist, x, z);
  Object.assign(hero, { phase: 'roll', phaseT: k.dist, dx, dz, state: 'move', path: [], attackT: 0, skill: false, repathT: 0 });
  w.rollSpeed = k.speed;
  w.blight!.king!.charge = { hit: [] };
  return k.cd;
}
// E 검은 실: 둘레 적을 검은 실로 꿰어 내 앞으로 끌어오고 묶는다
export function kingThread(w: World, hero: Entity): number {
  const k = BLIGHT.king.thread;
  const near = foes(w, hero).filter((e) => dist(e, hero) <= k.r && clearLine(w, hero, e)).sort((a, b) => dist(a, hero) - dist(b, hero)).slice(0, k.max);
  if (!near.length) return 0;
  near.forEach((e, i) => {
    w.threads.push({ x0: e.x, z0: e.z, x1: hero.x, z1: hero.z, age: 0 });
    if (!heavy(e)) {
      // 앞 front m에 부채꼴로 늘어세운다(벽이면 그 자리)
      const a = hero.facing + (i - (near.length - 1) / 2) * 0.35;
      const [tx, tz] = [hero.x + Math.sin(a) * k.front, hero.z + Math.cos(a) * k.front];
      if (walkable(w.grid, Math.floor(tx), Math.floor(tz))) [e.x, e.z] = [tx, tz];
      stun(e, k.stun);
    }
    kingHit(w, hero, e, k.mult);
  });
  return k.cd;
}
// R 역병의 군주: 긴 검을 땅에 꽂아 검은 웅덩이를 터뜨리고 변신이 끝난다. 남은 시간이 많을수록 세다
export function kingEnd(w: World, hero: Entity): number {
  const K = w.blight?.king;
  if (!K?.on) return 0;
  const k = BLIGHT.king.end;
  const left = Math.max(0, K.t) / BLIGHT.king.time;
  for (const e of foes(w, hero)) if (dist(e, hero) <= k.r + RADIUS) kingHit(w, hero, e, k.base + k.per * left);
  state(w).fx.push({ id: w.nextItem++, kind: 'pool', x: hero.x, z: hero.z, facing: hero.facing, n: k.r, age: 0 });
  endKing(w, hero);
  return 0.5;
}
