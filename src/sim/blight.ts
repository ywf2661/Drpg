// 역병 루트(설계: docs/superpowers/specs/2026-12-03-loop2-routes-design.md §4). 2회차 성소 5층에서 기도하는 자의 손을 뿌리치면:
// - 물약 칸이 다섯째 스킬 칸(ALL_KEYS의 'fifth', 단축키 1)이 된다. 물약은 마실 수도, 주울 수도 없고 바닥에 생기지도 않는다
// - 역병 게이지(w.plague, 0~PLAGUE_MAX): 무엇으로 쓰러뜨리든 적이 쓰러지면 찬다. 저장되고 죽어도 이어진다(줄어드는 건 변신뿐)
// - 역병 탭(PLAGUE_TAB): 검은 손톱·그림자 걸음(액티브), 검은 피(패시브), 역병의 왕(궁극기, 검은 기사 — 다음 조각)
// three.js·Math.random 금지.
import { clearLine, dist, ext, cdExt, heroMax, rank, roll, skillHit, syn } from './core';
import { PLAGUE_MAX } from './loop2';
import { DT, RADIUS, type Entity, type World } from './rules';
import { aimDir } from './wizard';

// gain: 쓰러뜨린 적의 게이지(일반·정예·보스)
// blood: 게이지가 가득일 때 주는 피해 +dmg·체력 상한 −hp, 처치할 때 체력 상한의 kill(+단계마다 killPer)만큼 회복
// claw: 앞쪽 reach m·arc 라디안 부채꼴을 gap초 간격으로 swipes번, 한 번에 무기 피해 × mult(+단계마다 per), 준 피해의 leech(+단계마다 leechPer)만큼 회복
// step: 검은 안개로 dist m를 speed m/s로 미끄러진다(구르기처럼 무적), 지나치며 r m 안의 적에게 무기 피해 × mult(+단계마다 per) 한 번씩
export const BLIGHT = {
  gain: { mob: 2, elite: 10, boss: 25 },
  blood: { dmg: 0.3, hp: 0.3, kill: 0.02, killPer: 0.004 },
  claw: { cd: 4, cdPer: 0.2, reach: 2.6, arc: (2 * Math.PI) / 3, swipes: 3, gap: 0.16, mult: 0.6, per: 0.08, leech: 0.25, leechPer: 0.03 },
  step: { cd: 7, cdPer: 0.4, dist: 6, speed: 16, r: 1.1, mult: 1.3, per: 0.18 },
};

// fx: 그림용 한 번짜리(할퀴기 자국·안개 터짐·흡수). age는 tickBlight가 올린다
export type BlightFx = { id: number; kind: 'claw' | 'mist' | 'leech'; x: number; z: number; facing: number; n: number; age: number };
export type Blight = { claw: { left: number; t: number } | null; step: { hit: number[] } | null; fx: BlightFx[] };
export const BLIGHT_FX_AGE = 0.4;
const state = (w: World): Blight => (w.blight ??= { claw: null, step: null, fx: [] });

export const clawStat = (w: World) => ({ cd: BLIGHT.claw.cd - BLIGHT.claw.cdPer * cdExt(w, 'blackClaw'), mult: (BLIGHT.claw.mult + BLIGHT.claw.per * ext(w, 'blackClaw')) * syn(w, 'blackClaw'), leech: BLIGHT.claw.leech + BLIGHT.claw.leechPer * ext(w, 'blackClaw') });
export const stepStat = (w: World) => ({ cd: BLIGHT.step.cd - BLIGHT.step.cdPer * cdExt(w, 'shadowStep'), mult: (BLIGHT.step.mult + BLIGHT.step.per * ext(w, 'shadowStep')) * syn(w, 'shadowStep') });
export const bloodStat = (w: World) => ({ kill: BLIGHT.blood.kill + BLIGHT.blood.killPer * ext(w, 'blackBlood') });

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
  w.plague = Math.min(PLAGUE_MAX, (w.plague ?? 0) + (t.kind === 'boss' || t.kind === 'king' ? g.boss : t.elite ? g.elite : g.mob));
  const hero = w.entities[0];
  if (rank(w, 'blackBlood') && hero.state !== 'dead') {
    heal(hero, Math.round(hero.maxHp * bloodStat(w).kill));
    state(w).fx.push({ id: w.nextItem++, kind: 'leech', x: t.x, z: t.z, facing: 0, n: 0, age: 0 });
  }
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
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  let dealt = 0;
  for (const e of foes(w, hero)) {
    const [ex, ez] = [e.x - hero.x, e.z - hero.z];
    const d = Math.hypot(ex, ez);
    if (d > BLIGHT.claw.reach + RADIUS || (d > RADIUS && (ex * fx + ez * fz) / d < Math.cos(BLIGHT.claw.arc / 2)) || !clearLine(w, hero, e)) continue;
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
  B.fx = B.fx.filter((f) => (f.age += DT) <= BLIGHT_FX_AGE);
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
