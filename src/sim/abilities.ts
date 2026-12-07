// 특수 행동: 주인공 스킬(가르기·돌진 베기), 보스 돌진, 해골 왕 소환, 마법사 물러나기, 화살·화염구.
import { findPath, seeThrough, walkable, type Cell } from './path';
import { PUDDLE, THRUST, RESOLVE, REEL, RADIUS, FINALE, ARCHER, AXE, BOUNCE, CHAIN_AXE, CHARGE, DASH, DT, GREATSWORD, FIREBALL, KEY_CD, KING, KNOCK, MAGE, METEOR, PIERCE, RANGER, REPATH, ROLL, GLIDE, SHOUT, SKILL, SLAM, STATS, TRAIL, TREASURE, WIZ, type Entity, type Shot, type World, HIT } from './rules';
import { fireBurst, magicHit, stun } from './wizard';
import { arrowHit, landed } from './ranger';
import { landSword } from './paladin';
import { temper } from './temper';
import { echoCut, halfSegs, ringSegs, snapAll } from './iaido';
import { holdArrow } from './timelegends';
import { thrustStat, resolveStat, syn, attackInterval, reel, finaleStat, emberLine, hasUnique, axeStat, bounceStat, heavy, canHit, cellOf, cleaveStat, clearLine, cutCd, dashStat, dist, greatswordStat, face, friends, heroMax, hurt, keyOf, knock, unbowedStat, makeEntity, mastered, rank, roll, shoutStat, skillHit, walk, waypoints, hitOf } from './core';
import { hammerKeg } from './powder';
import { rackCleave, wearsRack } from './rack';
import { decoy } from './necro'; // 함수만 쓰니 서로 부르는 import라도 괜찮다
import { darkOn } from './blight';
import { darkAxe, darkCleave, darkDashEnd, darkDrag, darkDragStep, DARKV } from './dark';

// 기사 스킬은 쓰이면 재사용 대기(초)를, 쓰지 못했으면 0을 돌려준다. 칸의 재사용 대기는 world의 cast가 적는다

// 가르기 시작: 조준점(없으면 가까운 적, 그것도 없으면 지금 방향)을 보고 휘두르기. 가던 길은 휘두른 뒤에 이어 간다
export function cleaveStart(w: World, hero: Entity, x?: number, z?: number): number {
  const stuck = hookStuck(w);
  if (stuck) hookPull(hero, stuck);
  else if (rank(w, 'chainAxe')) hookStart(w, hero, x, z);
  else swingCleave(w, hero, x, z);
  return cleaveStat(w).cd;
}
export function swingCleave(w: World, hero: Entity, x?: number, z?: number) {
  if (x !== undefined && z !== undefined) hero.facing = Math.atan2(x - hero.x, z - hero.z);
  else {
    const near = w.entities
      .filter((e) => e !== hero && e.state !== 'dead' && dist(e, hero) <= SKILL.aim)
      .sort((a, b) => dist(a, hero) - dist(b, hero))[0];
    if (near) face(hero, near);
  }
  w.slash = 'cleave';
  Object.assign(hero, { state: 'attack', attackT: 0, repathT: 0, skill: true }); // 공격 대상은 유지: 끝나면 이어서 친다
}

// 사슬 가르기(사슬 도끼를 배우면 가르기가 이것으로): 조준점(없으면 사거리 안의 가까운 적, 그것도 없으면 바라보는 방향)으로
// 사슬 도끼를 던진다. 처음 맞은 적을 끌고 와 앞에 놓고 가르기. 빗나가면 가르지 않고, 거대적(무거운 적)에는 박혔다가 1.5초 뒤 빠지며 가르기 피해 — 그 사이 가르기를 다시 누르면 당겨 날아가 벤다(hookPull). 날기·끌기는 hookFly
const hookRange = (w: World) => CHAIN_AXE.range + CHAIN_AXE.grow * Math.max(0, rank(w, 'chainAxe') - 1);
function hookStart(w: World, hero: Entity, x?: number, z?: number) {
  const range = hookRange(w);
  const near = w.entities.filter((e) => e !== hero && e.state !== 'dead' && dist(e, hero) <= range && clearLine(w, hero, e)).sort((a, b) => dist(a, hero) - dist(b, hero))[0];
  const [tx, tz] = x !== undefined && z !== undefined ? [x, z] : near ? [near.x, near.z] : [hero.x + Math.sin(hero.facing), hero.z + Math.cos(hero.facing)];
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  if (d > 1e-6) hero.facing = Math.atan2(tx - hero.x, tz - hero.z);
  w.shots.push({ id: w.nextItem++, x: hero.x, z: hero.z, dx: Math.sin(hero.facing), dz: Math.cos(hero.facing), dmg: 0, left: range, kind: 'hook' });
}
// 거대적에 박혀 있는 사슬(당기는 중이 아닌 것): 있으면 가르기 칸이 빛나고, 재사용 대기·기력과 상관없이 당겨 날아갈 수 있다
export const hookStuck = (w: World) => w.shots.find((s) => s.kind === 'hook' && s.stuck !== undefined && !s.pull);
function hookPull(hero: Entity, s: Shot) {
  s.pull = true;
  Object.assign(hero, { phase: 'pull', phaseT: CHAIN_AXE.pullMax, dx: 0, dz: 0, state: 'move', path: [], attackT: 0, skill: false, repathT: 0 });
}
// 당겨 날아가기 한 틱: 박힌 적 쪽으로 곧장. 앞 CHAIN_AXE.hold에 닿거나 막히거나 시간이 다 되면 그 적 쪽으로 가르기
function pullStep(w: World, hero: Entity, t: Entity): boolean {
  const d = dist(hero, t);
  const step = CHAIN_AXE.pull * DT;
  const [ux, uz] = [(t.x - hero.x) / (d || 1), (t.z - hero.z) / (d || 1)];
  hero.facing = Math.atan2(ux, uz);
  const [nx, nz] = [hero.x + ux * step, hero.z + uz * step];
  const done = d - step <= CHAIN_AXE.hold || (hero.phaseT -= DT) <= 0 || !walkable(w.grid, Math.floor(nx), Math.floor(nz));
  if (!done) {
    [hero.x, hero.z] = [nx, nz];
    return true;
  }
  if (d - step <= CHAIN_AXE.hold) [hero.x, hero.z] = [t.x - ux * CHAIN_AXE.hold, t.z - uz * CHAIN_AXE.hold];
  Object.assign(hero, { phase: 'none', state: 'idle' });
  swingCleave(w, hero, t.x, t.z);
  return false;
}
function hookFly(w: World, hero: Entity, s: Shot): boolean {
  const t = s.drag !== undefined ? w.entities[s.drag] : undefined;
  if (s.stuck !== undefined) {
    // 거대적에 박혀 있다: 적을 따라다니다 빠지면서 가르기 피해
    if (!t || t.state === 'dead') {
      if (s.pull) Object.assign(hero, { phase: 'none', state: 'idle' });
      return false;
    }
    [s.x, s.z] = [t.x, t.z];
    if (s.pull) return pullStep(w, hero, t);
    if ((s.stuck -= DT) > 0) return true;
    skillHit(w, t, Math.round(roll(w, hero) * cleaveStat(w).mult));
    return false;
  }
  if (s.back) {
    // 되감기: 끌고 오는 적을 도끼에 붙여 주인공 앞까지
    const d = Math.hypot(hero.x - s.x, hero.z - s.z);
    const step = CHAIN_AXE.back * DT;
    const [nx, nz] = [s.x + ((hero.x - s.x) / (d || 1)) * step, s.z + ((hero.z - s.z) / (d || 1)) * step];
    if (!t || t.state === 'dead' || d - step <= CHAIN_AXE.hold || !walkable(w.grid, Math.floor(nx), Math.floor(nz))) return hookEnd(w, hero, t);
    [s.x, s.z, t.x, t.z] = [nx, nz, nx, nz];
    Object.assign(t, { state: 'idle', attackT: 0, path: [], repathT: 0, phase: 'none', stunT: Math.max(t.stunT, 2 * DT) }); // 끌려오는 동안은 아무것도 못 한다
    return true;
  }
  const step = CHAIN_AXE.speed * DT;
  const [nx, nz] = [s.x + s.dx * step, s.z + s.dz * step];
  s.left -= step;
  if (!seeThrough(w.grid, Math.floor(nx), Math.floor(nz)) || s.left <= 0) {
    openGate(w, Math.floor(nx), Math.floor(nz));
    return hookEnd(w, hero);
  }
  [s.x, s.z] = [nx, nz];
  const hit = w.entities.find((e) => e !== hero && e.state !== 'dead' && Math.hypot(e.x - s.x, e.z - s.z) <= AXE.hit);
  if (!hit) return true;
  Object.assign(s, heavy(hit) ? { stuck: CHAIN_AXE.stuck } : { back: true }, { drag: hit.id, x: hit.x, z: hit.z }); // 거대적은 끌려오지 않고 도끼가 박힌다
  return true;
}
// 사슬이 끝났다: 끌려온 적이 살아 있으면(5단계면 기절) 그쪽으로 가르기. 빗나감·끌려오다 죽은 적이면 가르지 않는다
function hookEnd(w: World, hero: Entity, t?: Entity): false {
  if (!t || t.state === 'dead') return false;
  if (mastered(w, 'chainAxe')) stun(t, CHAIN_AXE.stun);
  swingCleave(w, hero, t.x, t.z);
  return false;
}

// 결이 같은 조준: 조준점(없으면 SKILL.aim 안의 가까운 적, 그것도 없으면 바라보는 쪽)을 바라본다
function aimAt(w: World, hero: Entity, x?: number, z?: number) {
  if (x !== undefined && z !== undefined) hero.facing = Math.atan2(x - hero.x, z - hero.z);
  else {
    const near = w.entities.filter((e) => e !== hero && e.state !== 'dead' && dist(e, hero) <= SKILL.aim).sort((a, b) => dist(a, hero) - dist(b, hero))[0];
    if (near) face(hero, near);
  }
}
// 폭 width·길이 len의 직선(hero에서 바라보는 쪽) 안, 벽에 막히지 않은 산 적
function lineFoes(w: World, hero: Entity, len: number, width: number): Entity[] {
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  return w.entities.filter((e) => {
    if (e === hero || e.state === 'dead') return false;
    const [dx, dz] = [e.x - hero.x, e.z - hero.z];
    const along = dx * fx + dz * fz;
    return along >= -RADIUS && along <= len + RADIUS && Math.abs(dx * fz - dz * fx) <= width / 2 + RADIUS && clearLine(w, hero, e);
  });
}
// 휘청: 무거운 적은 휘청임(reel), 나머지는 잠깐 멈칫
function stagger(w: World, e: Entity) {
  if (heavy(e)) reel(w, e);
  else stun(e, REEL.stun);
}

// 찌르기: 한 걸음 내디디며 일직선으로 찌른다. 가르기 뒤 FORM.window초 안이면 가르기 후딜을 끊고 THRUST.far만큼 파고들고, 맞은 적이 휘청인다.
// 칼끝은 내디딘 끝에서 THRUST.reach 더 닿는다. 내디디는 길은 thrustStep이 미끄러진다(벽 앞에서 멈춘다)
export function thrust(w: World, hero: Entity, x?: number, z?: number): number {
  aimAt(w, hero, x, z);
  const after = w.form.last === 'cleave' && w.form.t > 0;
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  const go = after ? THRUST.far : THRUST.step;
  let d = 0;
  while (d < go && walkable(w.grid, Math.floor(hero.x + fx * (d + 0.25)), Math.floor(hero.z + fz * (d + 0.25)))) d += 0.25;
  const len = d + THRUST.reach;
  const st = thrustStat(w);
  const hit = lineFoes(w, hero, len, THRUST.width);
  for (const e of hit) {
    skillHit(w, e, Math.round(roll(w, hero) * st.mult));
    if (w.bigT > 0) bigKnock(w, hero, e, fx, fz);
    else knock(w, e, fx, fz, KNOCK.dash);
    if (after) stagger(w, e);
  }
  temper(w, hero, hit);
  const seg: [number, number, number, number] = [hero.x, hero.z, hero.x + fx * len, hero.z + fz * len];
  echoCut(w, 'thrust', () => [seg], hit); // 칼의 여운: 찌른 직선 그대로
  w.cutFx = { n: w.cutFx.n + 1, seg, full: after };
  w.cleaves++;
  // 칼을 뻗은 채(휘두르기 마지막 칸) 앞으로 미끄러진다
  Object.assign(hero, { phase: 'thrust', phaseT: d, dx: fx, dz: fz, state: 'attack', attackT: attackInterval(w, hero) * 0.95, skill: false, path: [] });
  return st.cd;
}
export function thrustStep(hero: Entity) {
  const step = Math.min(hero.phaseT, THRUST.speed * DT);
  [hero.x, hero.z] = [hero.x + hero.dx * step, hero.z + hero.dz * step];
  if ((hero.phaseT -= step) > 1e-9) return;
  Object.assign(hero, { phase: 'none', state: 'idle', attackT: 0 });
}

// 하늘의 대검: 조준점(RESOLVE.range 안, 없으면 가까운 적, 그것도 없으면 앞 2m)에 RESOLVE.fall초 뒤 빛의 칼이 꽂힌다(tickSky). 쌓인 기사의 검식 단을 모두 싣는다
export function resolve(w: World, hero: Entity, x?: number, z?: number): number {
  const near = w.entities.filter((e) => e !== hero && e.state !== 'dead' && dist(e, hero) <= RESOLVE.range).sort((a, b) => dist(a, hero) - dist(b, hero))[0];
  let [tx, tz] = x !== undefined && z !== undefined ? [x, z] : near ? [near.x, near.z] : [hero.x + Math.sin(hero.facing) * 2, hero.z + Math.cos(hero.facing) * 2];
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  if (d > RESOLVE.range) [tx, tz] = [hero.x + ((tx - hero.x) * RESOLVE.range) / d, hero.z + ((tz - hero.z) * RESOLVE.range) / d];
  if (d > 1e-6) hero.facing = Math.atan2(tx - hero.x, tz - hero.z);
  const n = w.form.n;
  const st = resolveStat(w, n);
  w.sky = { x: tx, z: tz, fall: RESOLVE.fall, left: st.time, r: st.r, n, cd: 0, hit: false, pulses: 0 };
  w.form.n = 0;
  w.casts++; // 칼을 하늘로 드는 동작
  return st.cd;
}

// 하늘의 대검 한 틱: 떨어지는 중이면 기다렸다가 꽂히며 둘레의 적에게 피해·기절·밀어냄(단을 실었으면 바닥 칼선도 베인다).
// 꽂혀 있는 동안 주인공이 곁(RESOLVE.near)에서 적을 베면(core의 hurt가 hit) 칼도 둘레를 내리친다
export function tickSky(w: World, hero: Entity) {
  const s = w.sky!;
  const around = () => w.entities.filter((e) => e !== hero && e.state !== 'dead' && Math.hypot(e.x - s.x, e.z - s.z) <= s.r + RADIUS);
  if (s.fall > 0) {
    if ((s.fall -= DT) > 1e-9) return;
    s.fall = 0;
    const st = resolveStat(w, s.n);
    const hit = around();
    for (const e of hit) {
      skillHit(w, e, Math.round(roll(w, hero) * st.mult));
      stun(e, RESOLVE.stun);
      const r = Math.hypot(e.x - s.x, e.z - s.z);
      knock(w, e, r > 1e-6 ? (e.x - s.x) / r : 1, r > 1e-6 ? (e.z - s.z) / r : 0, KNOCK.shout);
    }
    w.blasts.push({ id: w.nextItem++, x: s.x, z: s.z, r: s.r, age: 0, kind: 'slam' });
    if (s.n > 0) snapAll(w, hero);
    temper(w, hero, hit);
    w.shouts++; // 땅 울림 그림·소리
    s.hit = false;
    return;
  }
  s.cd = Math.max(0, s.cd - DT);
  if (s.hit && !s.cd) {
    for (const e of around()) skillHit(w, e, Math.round(roll(w, hero) * RESOLVE.pulse * syn(w, 'resolve')));
    w.blasts.push({ id: w.nextItem++, x: s.x, z: s.z, r: s.r, age: 0, kind: 'slam' });
    Object.assign(s, { cd: RESOLVE.every, pulses: s.pulses + 1 });
  }
  s.hit = false; // 칼이 내리친 피해로는 다시 켜지지 않게, 내리친 뒤에 끈다
  if ((s.left -= DT) <= 0) w.sky = null;
}

// 거인의 칼: time초 동안 칼이 커진다(평타·가르기·찌르기가 넓고 세지고 느려진다 — core의 수치·bigSweep)
export function greatsword(w: World): number {
  const st = greatswordStat(w);
  w.bigT = st.time;
  return st.cd;
}
// 거인의 칼에 맞은 적: 멀리 밀리고, 무거운 적은 휘청인다
function bigKnock(w: World, hero: Entity, e: Entity, fx: number, fz: number) {
  const [dx, dz] = [e.x - hero.x, e.z - hero.z];
  const d = Math.hypot(dx, dz);
  knock(w, e, d > 1e-6 ? dx / d : fx, d > 1e-6 ? dz / d : fz, GREATSWORD.knock);
  reel(w, e);
}
// 거인의 칼 평타: 바라보는 쪽 반원 GREATSWORD.sweep 안의 적 모두(halfOnly) 또는 한 바퀴 반경 r(5단계 끝)
function bigSwing(w: World, hero: Entity, r: number, mult: number, halfOnly: boolean) {
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  const hit: Entity[] = [];
  for (const e of w.entities) {
    if (e === hero || e.state === 'dead') continue;
    const [dx, dz] = [e.x - hero.x, e.z - hero.z];
    if (Math.hypot(dx, dz) > r + RADIUS || (halfOnly && dx * fx + dz * fz < 0) || !clearLine(w, hero, e)) continue;
    hurt(w, e, Math.round(roll(w, hero) * mult), hero);
    hit.push(e);
    bigKnock(w, hero, e, fx, fz);
  }
  temper(w, hero, hit);
  w.cleaves++;
}
export const bigSweep = (w: World, hero: Entity) => bigSwing(w, hero, GREATSWORD.sweep, GREATSWORD.dmg, true);
export const bigFinale = (w: World, hero: Entity) => bigSwing(w, hero, GREATSWORD.finaleR, GREATSWORD.finale, false);

// 종언(칼리버X): 최대 체력의 FINALE.hp를 잃고(1은 남는다) 조준 쪽(없으면 가까운 적 쪽) 넓은 부채꼴의 적 모두에게 큰 피해
export function finale(w: World, hero: Entity, x?: number, z?: number): number {
  if (x !== undefined && z !== undefined) hero.facing = Math.atan2(x - hero.x, z - hero.z);
  else {
    const near = w.entities.filter((e) => e !== hero && e.state !== 'dead' && dist(e, hero) <= FINALE.radius).sort((a, b) => dist(a, hero) - dist(b, hero))[0];
    if (near) face(hero, near);
  }
  const st = finaleStat(w);
  hero.hp = Math.max(1, hero.hp - Math.round(hero.maxHp * FINALE.hp));
  const [fx, fz, cos] = [Math.sin(hero.facing), Math.cos(hero.facing), Math.cos(((FINALE.arc / 2) * Math.PI) / 180)];
  for (const e of w.entities) {
    if (e === hero || e.state === 'dead') continue;
    const [dx, dz] = [e.x - hero.x, e.z - hero.z];
    const d = Math.hypot(dx, dz);
    if (d > FINALE.radius || (d > 1e-6 && (dx * fx + dz * fz) / d < cos) || !clearLine(w, hero, e)) continue;
    skillHit(w, e, Math.round(roll(w, hero) * st.mult));
    knock(w, e, d > 1e-6 ? dx / d : fx, d > 1e-6 ? dz / d : fz, KNOCK.cleave);
  }
  w.finales.push({ id: w.nextItem++, x: hero.x, z: hero.z, dir: hero.facing, age: 0 });
  return st.cd;
}

// 가르기 타격: 바라보는 방향 반원(내적 ≥ 0, 5단계는 한 바퀴)·반경 안, 벽에 막히지 않은 적 모두
export function cleave(w: World, hero: Entity) {
  if (wearsRack(w)) return rackCleave(w, hero); // 「대장간 진열대」: 지금 든 무기 모양의 가르기
  const fx = Math.sin(hero.facing);
  const fz = Math.cos(hero.facing);
  const hit: Entity[] = [];
  const black = darkOn(w, 'cleave'); // 검은 가르기: 한 바퀴, 벤 줄이 1초 뒤 한 번 더
  for (const e of w.entities) {
    if (e === hero || e.state === 'dead') continue;
    const dx = e.x - hero.x;
    const dz = e.z - hero.z;
    const st = cleaveStat(w);
    if (Math.hypot(dx, dz) > st.radius || (!mastered(w, 'cleave') && !black && dx * fx + dz * fz < 0) || !clearLine(w, hero, e)) continue; // 5단계는 한 바퀴
    skillHit(w, e, Math.round(roll(w, hero) * st.mult));
    hit.push(e);
    const d = Math.hypot(dx, dz);
    if (w.bigT > 0) bigKnock(w, hero, e, fx, fz);
    else knock(w, e, d > 1e-6 ? dx / d : fx, d > 1e-6 ? dz / d : fz, KNOCK.cleave);
  }
  temper(w, hero, hit);
  if (hasUnique(w, 'powderHammer')) hammerKeg(w, hero);
  w.cleaves++;
  const r = cleaveStat(w).radius;
  if (black) darkCleave(w, hero, r, cleaveStat(w).mult);
  echoCut(w, 'cleave', () => (mastered(w, 'cleave') ? ringSegs(hero.x, hero.z, r) : halfSegs(hero, r)), hit); // 칼의 여운: 벤 모양 그대로
}

// 시체 폭발(강령술사 궁극): 죽은 적마다 그 자리에서 터져 주변 적에게 최대 체력에 비례한 피해.
// 터져서 죽은 적도 줄에 넣어 이어서 터진다
export function burst(w: World, hero: Entity, dead: Entity[], hp: number, radius: number) {
  for (let i = 0; i < dead.length; i++) {
    const c = dead[i];
    w.blasts.push({ id: w.nextItem++, x: c.x, z: c.z, age: 0, kind: 'fire' });
    for (const e of w.entities) {
      if (e === hero || e.state === 'dead' || Math.hypot(e.x - c.x, e.z - c.z) > radius) continue;
      hurt(w, e, Math.round(c.maxHp * hp), hero);
      if (e.hp <= 0) dead.push(e);
    }
  }
}

// 보스 돌진. 3~7m·시야가 트이면 예고(제자리) → 그 순간 대상 방향으로 직선 돌진 → 벽·거리·명중에서 멈춤.
// 돌진 중이면 true(평소 행동을 건너뜀)
export function charge(w: World, e: Entity, t: Entity | null): boolean {
  e.cd = Math.max(0, e.cd - DT);
  if (e.phase === 'none') {
    const d = t ? dist(e, t) : 0;
    if (!t || e.cd > 0 || e.state === 'attack' || d < CHARGE.min || d > CHARGE.max || !clearLine(w, e, t)) return false;
    Object.assign(e, { phase: 'windup', phaseT: CHARGE.windup, cd: CHARGE.cd, state: 'idle', path: [] });
    face(e, t);
    // 돌진할 길: 보스에서 대상 쪽으로 뻗는 가는 쐐기(내려찍기 같은 동그라미 예고와 모양으로 갈린다). 예고가 끊기면 tickZones가 지운다
    w.zones.push({ id: w.nextItem++, x: e.x, z: e.z, r: CHARGE.dist, t: CHARGE.windup, total: CHARGE.windup, dmg: 0, owner: e.id, kind: 'warn', a: e.facing, arc: CHARGE.laneArc });
    return true;
  }
  if (e.phase === 'windup') {
    if (t) face(e, t);
    for (const z of w.zones) if (z.owner === e.id && z.arc === CHARGE.laneArc) z.a = e.facing; // 대상을 따라 돈다
    if ((e.phaseT -= DT) > 0) return true;
    const d = t ? dist(e, t) || 1 : 1;
    if (!t) return Object.assign(e, { phase: 'none' }), true;
    Object.assign(e, { phase: 'charge', phaseT: CHARGE.dist, dx: (t.x - e.x) / d, dz: (t.z - e.z) / d, state: 'move' });
    return true;
  }
  if (!rush(w, e, CHARGE.speed)) return true;
  const hit = friends(w).find((f) => dist(e, f) <= CHARGE.hit);
  if (hit) {
    hurt(w, hit, hitOf(w, e, CHARGE.mult, HIT.big), e);
    Object.assign(e, { phase: 'none', state: 'idle' });
  }
  return true;
}

// 해골 왕 소환: 대상이 가까우면 KING.cd마다 예고(제자리) 후 주변 빈 칸에 졸개. 시전 중이면 true
export function summon(w: World, e: Entity, t: Entity | null): boolean {
  e.cd = Math.max(0, e.cd - DT);
  const alive = () => w.entities.filter((m) => m.summoner === e.id && m.state !== 'dead').length;
  if (e.phase === 'none') {
    if (!t || e.cd > 0 || e.state === 'attack' || dist(e, t) > KING.range || alive() >= KING.max) return false;
    Object.assign(e, { phase: 'windup', phaseT: KING.windup, cd: KING.cd, state: 'idle', path: [] });
    return true;
  }
  if ((e.phaseT -= DT) > 0) return true;
  e.phase = 'none';
  const [cx, cz] = cellOf(e);
  const spots: Cell[] = [];
  for (let r = 1; r <= 2; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dz)) === r && walkable(w.grid, cx + dx, cz + dz)) spots.push([cx + dx, cz + dz]);
  for (const [x, z] of spots.slice(0, Math.min(KING.count, KING.max - alive()))) {
    const m = makeEntity(w.entities.length, 'minion', x + 0.5, z + 0.5, e.power, false, e.id);
    m.target = 0; // 주인공(id 0)을 바로 노린다
    w.entities.push(m);
  }
  return true;
}

// 직선 돌진 한 틱(보스 돌진·주인공 돌진 공용): (dx, dz)로 speed만큼. 남은 거리(phaseT)를 다 썼거나 벽이면 멈추고 false
export function rush(w: World, e: Entity, speed: number): boolean {
  const step = speed * DT;
  const [nx, nz] = [e.x + e.dx * step, e.z + e.dz * step];
  if (e.phaseT <= 0 || !walkable(w.grid, Math.floor(nx), Math.floor(nz))) {
    Object.assign(e, { phase: 'none', state: 'idle' });
    return false;
  }
  [e.x, e.z] = [nx, nz];
  e.phaseT -= step;
  return true;
}

// 돌진 베기 시작: 조준점(없으면 가까운 적, 그것도 없으면 지금 방향)으로. 하던 일은 모두 끊는다
export function dashStart(w: World, hero: Entity, x?: number, z?: number): number {
  let [dx, dz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  const near = w.entities
    .filter((e) => e !== hero && e.state !== 'dead' && dist(e, hero) <= DASH.aim)
    .sort((a, b) => dist(a, hero) - dist(b, hero))[0];
  const [tx, tz] = x !== undefined && z !== undefined ? [x, z] : near ? [near.x, near.z] : [hero.x + dx, hero.z + dz];
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  if (d > 1e-6) [dx, dz] = [(tx - hero.x) / d, (tz - hero.z) / d];
  Object.assign(hero, { phase: 'charge', phaseT: dashStat(w).dist * (darkOn(w, 'dash') ? DARKV.dash.dist : 1), dx, dz, state: 'move', path: [], target: null, attackT: 0, skill: false });
  hero.facing = Math.atan2(dx, dz);
  Object.assign(w, { dashHit: [], opening: null, toStairs: false });
  if (w.echoOn === 'dash') w.echoFrom = [hero.x, hero.z];
  w.dashes++;
  return dashStat(w).cd;
}

// 불굴(철벽 궁극): 잠시 체력이 1 밑으로 안 내려가고(core의 hurt), 끝나면 그동안 준 피해의 일부만큼 회복(tickUnbowed)
export function unbowed(w: World): number {
  const st = unbowedStat(w);
  w.unbowed = { t: st.time, dealt: 0 };
  w.shouts++; // 땅 울림 그림·소리
  return st.cd;
}

export function tickUnbowed(w: World, hero: Entity) {
  if ((w.unbowed.t = Math.max(0, w.unbowed.t - DT)) > 0 || hero.state === 'dead') return;
  hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(w.unbowed.dealt * unbowedStat(w).heal));
  w.blasts.push({ id: w.nextItem++, x: hero.x, z: hero.z, age: 0, kind: 'heal' });
}

// 구르기 시작: 조준점(없으면 가까운 적의 반대쪽, 적도 없으면 바라보는 쪽)으로. 휘두르기는 끊기고 공격 대상·가던 목적지는 유지한다
export function rollStart(w: World, hero: Entity, x?: number, z?: number) {
  if (w.rollCd > 0) return;
  let [dx, dz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  const near = w.entities
    .filter((e) => e !== hero && e.state !== 'dead' && dist(e, hero) <= ROLL.away)
    .sort((a, b) => dist(a, hero) - dist(b, hero))[0];
  const [tx, tz] = x !== undefined && z !== undefined ? [x, z] : near ? [2 * hero.x - near.x, 2 * hero.z - near.z] : [hero.x + dx, hero.z + dz];
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  if (d > 1e-6) [dx, dz] = [(tx - hero.x) / d, (tz - hero.z) / d];
  if (hasUnique(w, 'runnerBoots')) decoy(w, hero.x, hero.z); // 도망자의 장화: 구른 자리에 허수아비
  Object.assign(hero, { phase: 'roll', phaseT: hasUnique(w, 'flowWings') ? GLIDE.dist : ROLL.dist, dx, dz, state: 'move', path: [], attackT: 0, skill: false, repathT: 0, facing: Math.atan2(dx, dz) });
  w.rollCd = ROLL.cd;
  [w.rollSpeed, w.flipFrom, w.kick] = [0, null, null]; // 끊긴 갈고리·공중제비가 남긴 것을 지운다
  w.trail = emberLine(w, hero.x, hero.z); // 불꽃 걸음: 구르며 늘어나는 불길
}


// 구르기 한 틱: 벽에 막히면 제자리에서 구른다(무적 시간은 같다)
// 활강으로 지나갈 수 있는 칸: 맵 안이고, 벽·문·봉인(hard)이 아니거나 그 문이 열렸다. 고리 돌(사암 신전)은 돌고 있어 blocked로 본다
function glideOk(w: World, x: number, z: number): boolean {
  const g = w.grid;
  if (x < 0 || z < 0 || x >= g.w || z >= g.h) return false;
  const i = z * g.w + x;
  if (g.hard?.[i] && g.blocked[i]) return false;
  return !(w.temple?.rings.some((r) => r.cells.some((c, k) => c === i && r.stone[k])));
}
// 내린 자리가 막혀 있으면 가장 가까운 평지로(칸 가운데)
function land(w: World, hero: Entity) {
  const g = w.grid;
  const [cx, cz] = [Math.floor(hero.x), Math.floor(hero.z)];
  if (walkable(g, cx, cz)) return;
  for (let r = 1; r < 12; r++) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || !walkable(g, cx + dx, cz + dz)) continue;
        const d = Math.hypot(cx + dx + 0.5 - hero.x, cz + dz + 0.5 - hero.z);
        if (d < bd) [bd, best] = [d, [cx + dx + 0.5, cz + dz + 0.5]];
      }
    if (best) return void ([hero.x, hero.z] = best);
  }
}

export function rollStep(w: World, hero: Entity) {
  const glide = hasUnique(w, 'flowWings') && (hero.dx !== 0 || hero.dz !== 0); // 활강: 벽·닫힌 문만 빼고 넘어간다. 제자리 무적(자리 바꾸기)은 날지 않는다
  const step = (glide ? GLIDE.speed : w.rollSpeed || ROLL.speed) * DT;
  const [nx, nz] = [hero.x + hero.dx * step, hero.z + hero.dz * step];
  if (glide ? glideOk(w, Math.floor(nx), Math.floor(nz)) : walkable(w.grid, Math.floor(nx), Math.floor(nz))) [hero.x, hero.z] = [nx, nz];
  else if (glide) hero.phaseT = 0; // 벽에 닿았다: 거기서 내린다
  const ember = w.fires.find((f) => f.id === w.trail);
  if (ember) [ember.x1, ember.z1] = [hero.x, hero.z];
  if ((hero.phaseT -= step) > 0) return;
  if (glide) land(w, hero);
  Object.assign(hero, { phase: 'none', state: 'idle', path: [] });
  w.rollSpeed = 0;
  landed(w, hero); // 곡예: 걷어차기·기세·공중제비 화살
}

// 돌진 한 틱: 지나가는 길 DASH.hit 안의, 이번 돌진에서 아직 안 맞은 적에게 피해
export function dashStep(w: World, hero: Entity) {
  // 칼의 여운: 멈춘 자리까지 직선
  const black = darkOn(w, 'dash'); // 검은 돌진: 길 위의 적을 끌고 가다 끝에서 내동댕이친다
  if (!rush(w, hero, DASH.speed)) {
    if (black || w.dark?.drag.length) darkDashEnd(w, hero);
    return echoCut(w, 'dash', () => [[w.echoFrom[0], w.echoFrom[1], hero.x, hero.z]], w.entities.filter((e) => w.dashHit.includes(e.id)));
  }
  if (black) darkDragStep(w, hero);
  const first = !w.dashHit.length; // 돌진 하나 = 휘두름 하나: 처음 맞힌 틱에만 충전을 쓴다
  const hit: Entity[] = [];
  for (const e of w.entities) {
    if (e === hero || e.state === 'dead' || w.dashHit.includes(e.id) || dist(e, hero) > DASH.hit) continue;
    const q = keyOf(w, 'cleave');
    if (!w.dashHit.length && q && w[KEY_CD[q]] > 0) {
      // 연속: 돌진이 적을 맞히면 가르기가 바로 준비된다(돌진당 한 번)
      cutCd(w, 'cleave', Infinity);
      w.combos.push({ id: w.nextItem++, x: hero.x, z: hero.z, kind: 'reset', age: 0 });
    }
    w.dashHit.push(e.id);
    hit.push(e);
    skillHit(w, e, Math.round(roll(w, hero) * dashStat(w).mult));
    if (e.hp <= 0 && mastered(w, 'dash')) cutCd(w, 'dash', Infinity); // 5단계: 처치하면 다시 돌진
    const side = (e.x - hero.x) * -hero.dz + (e.z - hero.z) * hero.dx < 0 ? -1 : 1; // 돌진 길의 어느 쪽에 있는가
    if (black) darkDrag(w, hero, e);
    else knock(w, e, -hero.dz * side, hero.dx * side, KNOCK.dash);
  }
  if (hit.length) temper(w, hero, hit, first);
}

// 마법사: 대상이 MAGE.flee 안이면 반대쪽으로 물러난다. 물러날 곳이 없으면(구석) false → 평소처럼 시전
export function flee(w: World, e: Entity, t: Entity): boolean {
  const d = dist(e, t);
  if (d >= MAGE.flee) return false;
  if ((e.repathT -= DT) <= 0 || !e.path.length) {
    e.repathT = REPATH;
    const [ux, uz] = d < 1e-6 ? [1, 0] : [(e.x - t.x) / d, (e.z - t.z) / d];
    const [gx, gz] = [Math.floor(e.x + ux * MAGE.flee), Math.floor(e.z + uz * MAGE.flee)];
    let best: Cell | null = null;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c: Cell = [gx + dx, gz + dz];
        const far = Math.hypot(c[0] + 0.5 - t.x, c[1] + 0.5 - t.z);
        if (walkable(w.grid, c[0], c[1]) && far > d + 1 && (!best || far > Math.hypot(best[0] + 0.5 - t.x, best[1] + 0.5 - t.z))) best = c;
      }
    }
    const p = best && findPath(w.grid, cellOf(e), best);
    e.path = p && p.length > 1 ? waypoints(p, best![0] + 0.5, best![1] + 0.5) : [];
  }
  if (!e.path.length) return false;
  walk(w, e);
  return true;
}

// 대상 t 쪽으로 화살·화염구를 쏜다(그 순간 위치를 향해 직선). 데미지는 지금 굴린다
export function shoot(w: World, a: Entity, t: Entity, kind: Shot['kind']) {
  const d = dist(a, t) || 1;
  const left = kind === 'fire' ? MAGE.flight : ARCHER.flight;
  w.shots.push({ id: w.nextItem++, x: a.x, z: a.z, dx: (t.x - a.x) / d, dz: (t.z - a.z) / d, dmg: roll(w, a), left, kind });
}

// 전투의 함성: 반경 안 살아 있는 적을 기절(하던 휘두르기·예고·돌진도 끊김)·밀어냄, 주인공은 잠시 받는 피해 감소
export function shout(w: World, hero: Entity): number {
  const st = shoutStat(w);
  for (const e of w.entities) {
    if (e === hero || e.state === 'dead' || dist(e, hero) > st.radius) continue;
    stun(e, st.stun);
    const d = dist(e, hero);
    knock(w, e, d > 1e-6 ? (e.x - hero.x) / d : 1, d > 1e-6 ? (e.z - hero.z) / d : 0, KNOCK.shout);
  }
  w.shoutT = SHOUT.time;
  if (mastered(w, 'shout')) hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(heroMax(w) * SHOUT.heal)); // 5단계: 회복
  w.shouts++;
  return st.cd;
}

// 공포에 질린 적의 한 틱: 주인공 반대쪽으로 걷는다. 막히면 옆으로, 그것도 막히면(구석) 서서 떤다
export function scare(w: World, e: Entity, hero: Entity) {
  const d = dist(e, hero) || 1;
  const [ux, uz] = [(e.x - hero.x) / d, (e.z - hero.z) / d];
  const s = (e.skin === 'treasure' ? TREASURE.speed : STATS[e.kind].speed) * DT; // 보물 고블린은 빨리 도망친다
  e.state = 'idle';
  for (const [dx, dz] of [[ux, uz], [-uz, ux], [uz, -ux]]) {
    if (!walkable(w.grid, Math.floor(e.x + dx * 0.5), Math.floor(e.z + dz * 0.5))) continue;
    Object.assign(e, { x: e.x + dx * s, z: e.z + dz * s, facing: Math.atan2(dx, dz), state: 'move' });
    return;
  }
}

// 불 한 틱(불길·불바다·잔불·운석·불화살): TRAIL.tick마다 선분(점)에서 r 안의 적에게 굴림 × mult. 시간이 다 되면 꺼진다
export function tickFires(w: World, hero: Entity) {
  w.fires = w.fires.filter((f) => {
    if ((f.acc += DT) >= TRAIL.tick - 1e-9) {
      f.acc = 0;
      const [sx, sz] = [f.x1 - f.x0, f.z1 - f.z0];
      const len2 = sx * sx + sz * sz;
      for (const e of w.entities) {
        if (e === hero || e.state === 'dead') continue;
        const k = len2 > 1e-9 ? Math.min(1, Math.max(0, ((e.x - f.x0) * sx + (e.z - f.z0) * sz) / len2)) : 0; // 선분 위 가장 가까운 점
        if (Math.hypot(e.x - f.x0 - sx * k, e.z - f.z0 - sz * k) <= f.r) hurt(w, e, Math.round(roll(w, hero) * f.mult), hero);
      }
    }
    return (f.t -= DT) > 0;
  });
}

// 도끼 던지기(5단계는 관통)·튕기는 도끼: 조준점(없으면 가까운 적·닫힌 문, 그것도 없으면 바라보는 방향)으로. 주인공은 하던 일을 계속한다
export function throwAxe(w: World, hero: Entity, x?: number, z?: number): number {
  const st = axeStat(w);
  hurl(w, hero, Math.round(roll(w, hero) * st.mult), { through: mastered(w, 'throw') }, x, z);
  return st.cd;
}
export function bounceAxe(w: World, hero: Entity, x?: number, z?: number): number {
  const st = bounceStat(w);
  hurl(w, hero, Math.round(roll(w, hero) * st.mult), { bounce: st.count }, x, z);
  return st.cd;
}

function hurl(w: World, hero: Entity, dmg: number, more: Partial<Shot>, x?: number, z?: number) {
  // 자동 조준: 가까운 적, 또는 바로 앞의 닫힌 문 중 더 가까운 쪽
  const doors = w.gates.filter((g) => !g.open).map((g) => ({ x: g.x + 0.5, z: g.z + 0.5 }));
  const near = [...w.entities.filter((e) => e !== hero && e.state !== 'dead' && dist(e, hero) <= AXE.aim), ...doors.filter((g) => Math.hypot(g.x - hero.x, g.z - hero.z) <= AXE.gate)]
    .sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z))[0];
  let [dx, dz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  const [tx, tz] = x !== undefined && z !== undefined ? [x, z] : near ? [near.x, near.z] : [hero.x + dx, hero.z + dz];
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  if (d > 1e-6) [dx, dz] = [(tx - hero.x) / d, (tz - hero.z) / d];
  hero.facing = Math.atan2(dx, dz);
  w.shots.push({ id: w.nextItem++, x: hero.x, z: hero.z, dx, dz, dmg, left: AXE.flight, kind: 'axe', ...more });
}

// 그 칸의 닫힌 문과, 거기에 붙어 있는(4방향) 닫힌 문들을 연다: 칸이 뚫리고 먼지가 인다
export function openGate(w: World, x: number, z: number) {
  const first = w.gates.find((g) => !g.open && g.x === x && g.z === z);
  const queue = first ? [first] : [];
  for (const g of queue) {
    if (g.open) continue;
    g.open = true;
    w.grid.blocked[g.z * w.grid.w + g.x] = 0;
    w.blasts.push({ id: w.nextItem++, x: g.x + 0.5, z: g.z + 0.5, age: 0, kind: 'slam' });
    queue.push(...w.gates.filter((o) => !o.open && Math.abs(o.x - g.x) + Math.abs(o.z - g.z) === 1));
  }
}

// 비행: 화살은 벽·비행 끝에서 사라지고 주인공에 닿으면 피해. 화염구(몬스터)는 그 모든 경우에 그 자리에서 폭발.
// 마법사의 마력탄·화염구는 wizard.ts(화염구는 벽·비행 끝에서도 폭발), 궁수의 화살은 ranger.ts.
// 도끼(주인공)는 처음 닿는 살아 있는 몬스터에게 피해(through면 관통, bounce면 튕김)
export function fly(w: World, hero: Entity) {
  w.shots = w.shots.filter((s) => {
    if (s.wait) {
      // 뒤따르는 화살(관통 사격 5단계): 기다리는 동안 주인공 자리에 있다
      s.wait = Math.max(0, s.wait - DT);
      [s.x, s.z] = [hero.x, hero.z];
      return true;
    }
    if (s.kind === 'hook') return hookFly(w, hero, s);
    if ((s.kind === 'shaft' || s.kind === 'pierce') && holdArrow(w, s)) return true; // 멈춘 순간: 공중에 멈춰 있다
    const fire = s.kind === 'fire';
    const speed = { fire: MAGE.speed, axe: AXE.speed, arrow: ARCHER.speed, bolt: WIZ.speed, fireball: FIREBALL.speed, shaft: RANGER.speed, pierce: PIERCE.speed }[s.kind];
    const step = speed * (s.fast ?? 1) * DT;
    const [nx, nz] = [s.x + s.dx * step, s.z + s.dz * step];
    s.left -= step;
    const wall = !seeThrough(w.grid, Math.floor(nx), Math.floor(nz)); // 물 위는 날아간다
    if (wall || s.left <= 0) {
      if (fire) explode(w, s.x, s.z, s.dmg); // 벽 앞(마지막으로 있던 자리)에서
      if (s.kind === 'axe' || s.kind === 'fireball' || s.kind === 'bolt' || s.kind === 'shaft' || s.kind === 'pierce') openGate(w, Math.floor(nx), Math.floor(nz)); // 도끼·마법이 사슬 문에 맞으면 열린다
      if (s.kind === 'fireball') fireBurst(w, hero, s.x, s.z, s.dmg, s.small, s.scale);
      if (s.kind === 'axe' && !s.back && boomerang(w, s)) {
        // 돌아오는 도끼날: 주인공에게 되돌아온다(맞힌 적도 다시 맞는다)
        const d = Math.hypot(hero.x - s.x, hero.z - s.z) || 1;
        return !!Object.assign(s, { back: true, dx: (hero.x - s.x) / d, dz: (hero.z - s.z) / d, left: d, hit: [] });
      }
      if (s.kind === 'pierce' && wall && !s.ricochet && hasUnique(w, 'hawkHood')) {
        // 매의 눈 두건: 막힌 축의 방향을 뒤집어 한 번 튕긴다(모서리면 둘 다)
        const bx = !seeThrough(w.grid, Math.floor(nx), Math.floor(s.z));
        const bz = !seeThrough(w.grid, Math.floor(s.x), Math.floor(nz));
        return !!Object.assign(s, { ricochet: true, hit: [], dx: bx || !bz ? -s.dx : s.dx, dz: bz || !bx ? -s.dz : s.dz, left: Math.max(s.left, PIERCE.flight / 2) });
      }
      return false;
    }
    [s.x, s.z] = [nx, nz];
    if (s.kind === 'bolt' || s.kind === 'shaft') return basicShot(w, () => (s.kind === 'bolt' ? magicHit(w, hero, s) : arrowHit(w, hero, s))); // 평타 탄(빛 루트: 스킬이 아니다)
    if (s.kind === 'fireball') return magicHit(w, hero, s); // 마법사
    if (s.kind === 'pierce') return arrowHit(w, hero, s); // 궁수
    if (s.kind === 'axe') {
      const hit = (s.hit ??= []);
      const t = w.entities.find((e) => e !== hero && e.state !== 'dead' && !hit.includes(e.id) && Math.hypot(e.x - s.x, e.z - s.z) <= AXE.hit);
      if (t) {
        hit.push(t.id);
        skillHit(w, t, s.dmg);
        if (darkOn(w, 'throw') && !s.back) darkAxe(w, hero, t); // 검은 도끼: 검은 실로 꿰어 내 앞까지
        else knock(w, t, s.dx, s.dz, KNOCK.axe);
        if (s.bounce !== undefined) {
          // 튕김: 아직 안 맞은 가까운 적(시야가 트인)에게로 방향을 바꾼다. 없거나 횟수를 다 쓰면 사라진다
          const next = w.entities
            .filter((e) => e !== hero && e.state !== 'dead' && !hit.includes(e.id) && dist(e, t) <= BOUNCE.range && clearLine(w, t, e))
            .sort((a, b) => dist(a, t) - dist(b, t))[0];
          if (!s.bounce || !next) return false;
          const d = dist(next, t) || 1;
          Object.assign(s, { bounce: s.bounce - 1, x: t.x, z: t.z, dx: (next.x - t.x) / d, dz: (next.z - t.z) / d, left: AXE.flight });
          return true;
        }
      }
      return !t || !!s.through || boomerang(w, s); // 관통(맞힌 적은 다시 안 맞는다). 돌아오는 도끼날도 꿰뚫는다
    }
    const v = friends(w).find((e) => Math.hypot(s.x - e.x, s.z - e.z) <= (fire ? MAGE.hitRadius : ARCHER.hitRadius)); // 해골 병사도 맞는다
    if (!v) return true;
    if (fire) explode(w, s.x, s.z, s.dmg);
    else hurt(w, v, s.dmg);
    return false;
  });
}

// 돌아오는 도끼날을 쥐었고, 튕기는 도끼가 아니다
const boomerang = (w: World, s: Shot) => s.bounce === undefined && hasUnique(w, 'boomerang');

// 화염구 폭발: 반경 안의 살아 있는 주인공·해골 병사에게 피해(직격과 겹쳐도 한 번), 기록을 남긴다
export function explode(w: World, x: number, z: number, dmg: number, kind: 'fire' | 'ice' = 'fire') {
  w.blasts.push({ id: w.nextItem++, x, z, age: 0, kind });
  for (const e of friends(w)) if (Math.hypot(e.x - x, e.z - z) <= MAGE.blast) hurt(w, e, dmg);
}

// 전사 내려찍기: 대상이 사거리 안이고 대기가 끝났으면 제자리 예고 + 앞쪽 바닥에 위험 구역. 피해·종료는 tickZones가.
// 예고 중이면 true(평소 행동을 건너뜀). 대기는 대상이 있을 때만 흐른다(처음 만났을 때 한꺼번에 내려찍지 않게)
export function slam(w: World, e: Entity, t: Entity | null): boolean {
  if (e.phase === 'windup') return true;
  if (!t) return false;
  e.cd = Math.max(0, e.cd - DT);
  if (e.cd > 0 || !canHit(w, e, t)) return false;
  face(e, t);
  Object.assign(e, { phase: 'windup', cd: SLAM.cd, state: 'idle', attackT: 0, path: [] });
  const [x, z] = [e.x + Math.sin(e.facing) * SLAM.reach, e.z + Math.cos(e.facing) * SLAM.reach];
  w.zones.push({ id: w.nextItem++, x, z, r: SLAM.radius, t: SLAM.windup, total: SLAM.windup, dmg: hitOf(w, e, SLAM.mult, HIT.tell), owner: e.id });
  return true;
}

// 마법사 불기둥: 대상이 보이는 사거리 안이고 대기가 끝났으면 대상 발밑에 위험 구역(하던 일은 계속한다)
export function meteor(w: World, e: Entity, t: Entity) {
  e.cd = Math.max(0, e.cd - DT);
  if (e.cd > 0 || dist(e, t) > MAGE.range || !clearLine(w, e, t)) return;
  e.cd = METEOR.cd;
  w.zones.push({ id: w.nextItem++, x: t.x, z: t.z, r: MAGE.blast, t: METEOR.delay, total: METEOR.delay, dmg: hitOf(w, e, METEOR.mult, HIT.tell), owner: -1 });
}

// 위험 구역 한 틱: 주인이 죽었거나 예고가 끊겼으면 사라지고, 시간이 다 되면 반경 안의 주인공에게 피해
export function tickZones(w: World) {
  w.zones = w.zones.filter((z) => {
    const owner = z.owner < 0 ? null : w.entities[z.owner];
    if (owner && (owner.state === 'dead' || owner.phase !== 'windup')) return false;
    if ((z.t -= DT) > 0) return true;
    if (z.kind === 'warn') return false;
    if (z.kind === 'plague') {
      w.blasts.push({ id: w.nextItem++, x: z.x, z: z.z, age: 0, r: z.r, kind: 'curse' }); // 뱃사공의 오염된 운석: 반경 안 피해 + 검은 웅덩이
      for (const e of friends(w)) if (Math.hypot(e.x - z.x, e.z - z.z) <= z.r) hurt(w, e, z.dmg);
      w.puddles.push({ x: z.x, z: z.z, t: PUDDLE.t });
      return false;
    }
    if (!owner) z.kind === 'sword' ? landSword(w, z) : explode(w, z.x, z.z, z.dmg, z.kind);
    else {
      owner.phase = 'none';
      w.blasts.push({ id: w.nextItem++, x: z.x, z: z.z, age: 0, kind: 'slam' });
      for (const e of friends(w)) if (Math.hypot(e.x - z.x, e.z - z.z) <= z.r) hurt(w, e, z.dmg, owner);
    }
    return false;
  });
}

// 평타 탄이 맞는 동안 w.basic(빛 루트는 스킬만 센다)
function basicShot<T>(w: World, f: () => T): T {
  w.basic = true;
  try {
    return f();
  } finally {
    w.basic = false;
  }
}
