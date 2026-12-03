// 시간 전설 8종(2회차부터 보스 전설 굴림에 섞인다). 설계: docs/superpowers/specs/2026-12-03-loop2-routes-design.md §5
// 찰나의 검(기사): 스킬을 쓴 자리에 1초 뒤 푸른 잔상이 서서 같은 스킬을 절반 위력으로 — 잔상 몸은 afterimage.ts의 Ghost('moment')
// 태엽이 풀린 지팡이(마법사): 잔상 탭에 「폭주하는 시간」(GEAR_SKILLS) — 4초 동안 재사용 대기·마력 무시, 끝나면 2초 반동
// three.js·Math.random 금지.
import { CLASSES, ARCHER, DT, MAGE, PIERCE, RANGER, TELL, HIT_AT, SKILLS, UNIQUE_LIST, UNIQUES, type Ally, type HeroClass, type Entity, type Item, type Shot, type SkillId, type World } from './rules';
import { attackInterval, dist, hasUnique, hurt, makeUnique, rand, rank, roll } from './core';
import { cleave, dashStep, thrustStep } from './abilities';
import { grazeStep, markSlash } from './iaido';
import { walkable } from './path';

export const TIME = {
  mix: 0.3, // 2회차 이상: 보스 전설 굴림이 시간 전설로 바뀔 확률
  moment: { wait: 1, mult: 0.5, stay: 0.5 }, // 찰나의 검: 잔상이 서기까지(초), 위력, 쓰고 남아 있는 초
  run: { time: 4, cd: 60, recoil: 2 }, // 폭주하는 시간: 지속, 재사용 대기, 시간의 반동(모든 스킬 잠김)
  still: { out: 0.8, groups: 3, max: 6 }, // 멈춘 순간: 날아가다 멈추는 거리(m), 몇 번째 묶음에서 풀리나, 가장 오래 멈춰 있는 초
  scythe: { every: 10, last: 20, hp: 1.4, mult: 1.4, r: 3, boom: 3 },
  stall: { warn: 0.3, time: 2, scale: 0.4 }, // 멈칫하는 시계: 맞기 몇 초 전까지, 느려지는 초, 세상 빠르기
  sand: { time: 2, rewind: 0.25 },
  glass: { time: 8, dmg: 0.4, hurt: 0.2 }, // 떨어지는 모래시계: 모래 초, 떨어지는 동안 주는 피해, 다 떨어진 뒤 받는 피해
  echo: { p: 0.15, mult: 0.7, side: 1, stay: 0.6 }, // 다른 시간의 메아리: 확률, 위력, 옆 거리(m), 보이는 초 // 거꾸로 흐르는 모래: 흘러내리는 초, 때린 틱마다 되감기는 몫 // 시간을 먹는 낫: 단계 간격(초), 고대 해골로 버티는 초, 단계마다 체력·피해 배율, 무너질 때 반경·피해 배율
};
export type Clock = { run: number; recoil: number };
export type Sandfall = { chunks: { left: number; per: number }[]; hit: boolean; acc: number }; // acc: 아직 1이 안 된 흘러내린 몫

export const TIME_LIST = UNIQUE_LIST.filter((id) => UNIQUES[id].time);

// 보스 전설 굴림: 2회차 이상이면 TIME.mix 확률로 시간 전설(지금 직업 것 + 공용). 아니면 null(평소 굴림)
export function timePick(w: World, x: number, z: number, tier = w.maxTier): Item | null {
  if ((w.loop ?? 1) < 2) return null;
  const pool = TIME_LIST.filter((id) => !UNIQUES[id].cls || UNIQUES[id].cls === w.cls);
  if (!pool.length || rand(w) >= TIME.mix) return null;
  return makeUnique(w, pool[Math.floor(rand(w) * pool.length)], x, z, tier);
}

// ── 찰나의 검 ──
// 따라 쓰지 않는 것: 몸에 거는 것(칼 강화·불굴·거인의 칼)·하나뿐인 것(하늘의 대검·깃발·일섬)·역병 탭
const NO_MOMENT: SkillId[] = ['focus', 'flameEdge', 'frostEdge', 'greatsword', 'unbowed', 'unleash', 'resolve', 'banner', 'flash', 'runaway'];
export function momentEcho(w: World, hero: Entity, id: SkillId, x0: number, z0: number, x?: number, z?: number) {
  if (!hasUnique(w, 'momentBlade') || NO_MOMENT.includes(id) || SKILLS[id].cls === 'plague') return;
  if (id === 'cleave' && rank(w, 'chainAxe')) return; // 사슬 가르기: 박힌 사슬은 하나뿐
  const M = TIME.moment;
  w.ghosts.push({ id: w.nextItem++, x: x0, z: z0, facing: hero.facing, kind: 'moment', t: M.stay, full: M.stay, aura: 0, auraAcc: 0, flash: 0, wait: M.wait, queue: [{ id, x: x0, z: z0, ax: x, az: z, age: 0 }], mult: M.mult });
}
// 잔상 사본 p가 시작한 휘두르기·돌진·스쳐 베기를 그 자리에서 끝까지 해낸다(주인공 것은 틱마다 world가 한다).
// 주인공이 쓰던 같은 기록(돌진·스쳐 베기에 맞은 적, 베기 종류)은 건드리지 않게 되돌린다
export function settle(w: World, p: Entity, mult: number) { // 다른 시간의 메아리도
  const keep = { dashHit: w.dashHit, grazeHit: w.grazeHit, grazeFrom: w.grazeFrom, slash: w.slash, echoOn: w.echoOn };
  const cuts = w.cuts.length;
  w.echoOn = null; // 칼의 여운은 주인공 몫
  for (let n = 0; n < 200 && p.phase !== 'none'; n++) {
    if (p.phase === 'charge') dashStep(w, p);
    else if (p.phase === 'graze') grazeStep(w, p);
    else if (p.phase === 'thrust') thrustStep(p);
    else break;
  }
  if (p.state === 'attack' && p.skill) (w.slash === 'mark' ? markSlash : cleave)(w, p);
  for (const c of w.cuts.slice(cuts)) c.mult *= mult; // 나중에 베이는 칼선도 잔상 몫
  Object.assign(w, keep);
}

// ── 태엽이 풀린 지팡이 ──
export const running = (w: World) => (w.clock?.run ?? 0) > 0;
export const recoiling = (w: World) => (w.clock?.recoil ?? 0) > 0;
// 폭주하는 시간: 쓰면 TIME.run.time초. 폭주·반동 중에는 다시 못 쓴다
export function runaway(w: World): number {
  if (running(w) || recoiling(w)) return 0;
  w.clock = { run: TIME.run.time, recoil: 0 };
  return TIME.run.cd;
}
// 한 틱: 폭주가 끝나면(지팡이를 벗어도) 반동, 반동이 풀린다
export function tickClock(w: World) {
  const c = w.clock;
  if (!c) return;
  if (c.run > 0 && !hasUnique(w, 'windStaff')) c.run = DT;
  if (c.run > 0 && (c.run -= DT) <= 1e-9) [c.run, c.recoil] = [0, TIME.run.recoil];
  else if (c.recoil > 0) c.recoil = Math.max(0, c.recoil - DT);
  if (c.run <= 0 && c.recoil <= 0) w.clock = undefined;
}

// ── 멈춘 순간 ──
// 궁수 화살(shaft·pierce) 한 틱(fly가 움직이기 전에 부른다): 멈춰 있으면 true(이번 틱은 움직이지 않는다).
// TIME.still.out만큼 날아가면 그 자리에 멈춘다. 한 틱에 멈춘 화살은 한 묶음(퍼뜨려 쏘기 한 번 = 한 묶음)
export function holdArrow(w: World, s: Shot): boolean {
  if (s.free || !hasUnique(w, 'stillBow')) return false;
  if (s.held !== undefined) return (s.holdT = (s.holdT ?? 0) + DT), true;
  s.flown = (s.flown ?? 0) + (s.kind === 'pierce' ? PIERCE.speed : RANGER.speed) * (s.fast ?? 1) * DT;
  if (s.flown < TIME.still.out) return false;
  const st = (w.still ??= { n: 0, fresh: true });
  if (st.fresh) [st.n, st.fresh] = [st.n + 1, false];
  s.held = st.n;
  return true;
}
// 멈춘 화살이 한꺼번에 날아간다
export function releaseArrows(w: World) {
  for (const s of w.shots) if (s.held !== undefined) (s.held = undefined), (s.free = true);
}
// 한 틱 시작: 묶음이 TIME.still.groups개 쌓였거나 너무 오래 멈춰 있으면 푼다
export function tickStill(w: World) {
  if (!w.still) return;
  w.still.fresh = true;
  const held = w.shots.filter((s) => s.held !== undefined);
  if (new Set(held.map((s) => s.held)).size >= TIME.still.groups || held.some((s) => (s.holdT ?? 0) >= TIME.still.max)) releaseArrows(w);
}

// ── 시간을 먹는 낫 ──
// 나이를 먹는 소환수: 원정대 병사·깃발 유령·허수아비·무덤 왕은 빼고
const ages = (a: Ally) => !a.flag && !a.decoy && !a.escort && a.from !== 'banner';
export function tickScythe(w: World, hero: Entity) {
  if (!hasUnique(w, 'timeScythe')) return;
  const S = TIME.scythe;
  for (const a of w.allies) {
    if (!ages(a) || a.state === 'dead') continue;
    a.age = (a.age ?? 0) + DT;
    const stage = Math.min(2, Math.floor(a.age / S.every));
    for (; (a.stage ?? 0) < stage; a.stage = (a.stage ?? 0) + 1) {
      [a.maxHp, a.hp, a.mult] = [Math.round(a.maxHp * S.hp), Math.round(a.hp * S.hp), a.mult * S.mult];
      w.blasts.push({ id: w.nextItem++, x: a.x, z: a.z, age: 0, kind: 'blink' });
    }
    if (a.age < 2 * S.every + S.last) continue;
    // 먼지로 무너진다
    w.blasts.push({ id: w.nextItem++, x: a.x, z: a.z, age: 0, kind: 'slam' });
    for (const e of w.entities) if (e !== hero && e.kind !== 'hero' && e.state !== 'dead' && dist(e, a) <= S.r) hurt(w, e, Math.round(roll(w, hero) * a.mult * S.boom), hero);
    a.life = 0;
  }
}
// 고대 해골이 무너지기까지 남은 초(그림이 깜빡일 때 쓴다). 아니면 Infinity
export const crumbleIn = (a: Ally) => (a.stage === 2 ? 2 * TIME.scythe.every + TIME.scythe.last - (a.age ?? 0) : Infinity);

// ── 멈칫하는 시계 ──
// 지금 구르면 「맞기 직전」인가: 주인공을 노린 근접 휘두르기가 TIME.stall.warn초 안에 닿는다 / 주인공이 선 예고 구역이 곧 터진다 / 날아오는 화살·불덩이가 곧 닿는다
export function aboutToHit(w: World, hero: Entity): boolean {
  const warn = TIME.stall.warn;
  for (const e of w.entities) {
    if (e === hero || e.state !== 'attack' || e.target !== hero.id || e.kind === 'archer' || e.kind === 'mage') continue;
    const at = TELL[e.kind] ?? attackInterval(w, e) * HIT_AT;
    if (at - e.attackT >= 0 && at - e.attackT <= warn && dist(e, hero) <= 2.5) return true;
  }
  if (w.zones.some((z) => z.owner !== hero.id && z.t <= warn && Math.hypot(z.x - hero.x, z.z - hero.z) <= z.r)) return true;
  return w.shots.some((s) => {
    if (s.kind !== 'arrow' && s.kind !== 'fire') return false;
    const [rx, rz] = [hero.x - s.x, hero.z - s.z];
    const along = rx * s.dx + rz * s.dz; // 화살 길 위로 주인공까지
    const side = Math.abs(rx * s.dz - rz * s.dx);
    const speed = s.kind === 'arrow' ? ARCHER.speed : MAGE.speed;
    return along > 0 && along / speed <= warn && side <= (s.kind === 'arrow' ? ARCHER.hitRadius : MAGE.hitRadius) + 0.3;
  });
}
// 구르기·순간이동을 시작했다(world): 맞기 직전이었으면 시간이 멈칫한다
export function hitch(w: World, threatened: boolean) {
  if (threatened && hasUnique(w, 'hitchClock')) w.stall = TIME.stall.time;
}
export const worldScale = (w: World) => ((w.stall ?? 0) > 0 ? TIME.stall.scale : 1);

// ── 거꾸로 흐르는 모래 ──
// 주인공이 받을 피해(갑옷·방패 뒤)를 흘러내리게 미룬다. 쓰고 있으면 true(hurt는 지금 깎지 않는다)
export function sandHold(w: World, dmg: number): boolean {
  if (!hasUnique(w, 'sandHelm') || dmg <= 0) return false;
  (w.sandfall ??= { chunks: [], hit: false, acc: 0 }).chunks.push({ left: dmg, per: dmg / TIME.sand.time });
  return true;
}
export const sandLeft = (w: World) => (w.sandfall?.chunks ?? []).reduce((n, c) => n + c.left, 0);
// 한 틱: 이번 틱에 적을 때렸으면 되감고, 나머지를 흘려 체력에서 깎는다(쓰러질 수도 있다 — hurt의 sand 길로)
export function tickSand(w: World, hero: Entity) {
  const f = w.sandfall;
  if (!f) return;
  if (f.hit) for (const c of f.chunks) (c.left *= 1 - TIME.sand.rewind), (c.per *= 1 - TIME.sand.rewind);
  f.hit = false;
  let fall = 0;
  for (const c of f.chunks) {
    const d = Math.min(c.left, c.per * DT);
    [c.left, fall] = [c.left - d, fall + d];
  }
  f.chunks = f.chunks.filter((c) => c.left > 1e-6);
  if (hero.state === 'dead') return void (w.sandfall = undefined);
  f.acc += fall;
  const n = f.chunks.length ? Math.floor(f.acc) : Math.round(f.acc); // 체력은 정수로 깎는다(다 흘렀으면 남은 몫을 반올림)
  f.acc -= n;
  if (n > 0) hurt(w, hero, n, undefined, true);
  if (!f.chunks.length) w.sandfall = undefined;
}

// ── 떨어지는 모래시계 ──
// 입고 있으면 모래가 떨어진다(처음 입으면 가득). 벗으면 없앤다
export function tickGlass(w: World) {
  if (!hasUnique(w, 'fallingGlass')) return void (w.glass = undefined);
  if (!w.glass) w.glass = { t: TIME.glass.time, flips: 0 };
  else w.glass.t = w.glass.t - DT > 1e-9 ? w.glass.t - DT : 0;
}
// 적이 쓰러졌다(무엇에든): 다시 뒤집힌다
export function flipGlass(w: World) {
  if (w.glass && hasUnique(w, 'fallingGlass')) [w.glass.t, w.glass.flips] = [TIME.glass.time, w.glass.flips + 1];
}
export const glassDmg = (w: World) => (w.glass && w.glass.t > 0 ? 1 + TIME.glass.dmg : 1);
export const glassHurt = (w: World) => (w.glass && w.glass.t <= 0 ? 1 + TIME.glass.hurt : 1);

// ── 다른 시간의 메아리 ──
// 다른 직업마다 잔상이 쓰는 스킬(배우지 않았어도 1단계 그대로 — 혼자 끝나는 것들)
const ECHO_SKILLS: Record<HeroClass, SkillId[]> = { knight: ['cleave', 'throw', 'dash'], wizard: ['fireball', 'lightning', 'frost'], ranger: ['pierce', 'spread'], necromancer: ['spear', 'curse'] };
export function otherEcho(w: World, hero: Entity, x?: number, z?: number) {
  if (!hasUnique(w, 'otherEcho') || rand(w) >= TIME.echo.p) return;
  const others = (Object.keys(CLASSES) as HeroClass[]).filter((c) => c !== w.cls);
  const cls = others[Math.floor(rand(w) * others.length)];
  const list = ECHO_SKILLS[cls];
  const id = list[Math.floor(rand(w) * list.length)];
  // 주인공 옆(벽이면 제자리)
  const side = rand(w) < 0.5 ? -1 : 1;
  const [sx, sz] = [hero.x + Math.cos(hero.facing) * TIME.echo.side * side, hero.z - Math.sin(hero.facing) * TIME.echo.side * side];
  const [gx, gz] = walkable(w.grid, Math.floor(sx), Math.floor(sz)) ? [sx, sz] : [hero.x, hero.z];
  const E = TIME.echo;
  w.ghosts.push({ id: w.nextItem++, x: gx, z: gz, facing: hero.facing, kind: 'echo', cls, t: E.stay, full: E.stay, aura: 0, auraAcc: 0, flash: 0, wait: DT / 2, queue: [{ id, x: gx, z: gz, ax: x, az: z, age: 0 }], mult: E.mult });
}
