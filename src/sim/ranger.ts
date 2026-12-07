// 궁수 스킬: 화살(평타), 사격(관통 사격·세 갈래·치명·집중), 곡예(갈고리 화살·공중제비 사격·기세·숨 멈춤), 하늘(화살비·불화살·폭우·화살 폭풍). 스페이스는 기사 구르기.
// 스킬은 쓰이면 재사용 대기(초)를, 쓰지 못했으면 0을 돌려준다. 명사수는 core의 hurt. 떨어지는 화살비·운석(tickVolleys)은 직업과 무관하게 돈다
import { seeThrough, walkable } from './path';
import { AXE, BREATH, FLIP, GRAPPLE, MOMENTUM, KEY_CD, LEGEND2, STORM_BOW, ARROW_STORM, CRIT, DOWNPOUR, DT, FIRE_RAIN, FOCUS, KNOCK, LEGEND3, PIERCE, RAIN, RANGER, SPREAD, TRAIL, type Entity, type Shot, type SkillName, type World } from './rules';
import { attackInterval, hasUnique, cdExt, ext, heavy, hurt, keyOf, knock, mastered, rand, rank, roll, skillHit, syn } from './core';
import { aimDir, blast, foes, light, spot, stun } from './wizard';
import { openGate } from './abilities'; // 함수만 쓰니 서로 부르는 import라도 괜찮다
import { assist } from './hawk';
import { planted } from './legends3';
import { darkOn } from './blight';
import { DARKV, darkRain, darkSpike } from './dark';

// 스킬 단계별 수치(1단계 = 기본값). 피해 배율에는 시너지가 붙는다
export const pierceStat = (w: World) => ({ cd: PIERCE.cd - 0.3 * cdExt(w, 'pierce'), mult: (PIERCE.mult + 0.25 * ext(w, 'pierce')) * syn(w, 'pierce') });
export const spreadStat = (w: World) => ({ cd: SPREAD.cd - 0.3 * cdExt(w, 'spread'), count: darkOn(w, 'spread') ? DARKV.spread.n : mastered(w, 'spread') ? SPREAD.max : 3, mult: (SPREAD.mult + 0.2 * ext(w, 'spread')) * syn(w, 'spread') });
export const critStat = (w: World) => ({ chance: CRIT.chance * rank(w, 'crit') });
export const focusStat = (w: World) => ({ cd: FOCUS.cd - cdExt(w, 'focus'), time: FOCUS.time + 0.5 * ext(w, 'focus') });
export const grappleStat = (w: World) => ({ cd: GRAPPLE.cd - 0.3 * cdExt(w, 'grapple'), mult: (GRAPPLE.mult + 0.2 * ext(w, 'grapple')) * syn(w, 'grapple') });
export const flipStat = (w: World) => ({ cd: FLIP.cd - 0.3 * cdExt(w, 'flip'), mult: (FLIP.mult + 0.2 * ext(w, 'flip')) * syn(w, 'flip') });
export const momentumStat = (w: World) => ({ time: MOMENTUM.time + MOMENTUM.step * ext(w, 'momentum') });
export const breathStat = (w: World) => ({ cd: BREATH.cd - cdExt(w, 'breath'), time: BREATH.time + (mastered(w, 'breath') ? BREATH.master : 0) });
export const rainStat = (w: World) => ({
  cd: RAIN.cd - 0.5 * cdExt(w, 'rain'),
  radius: (RAIN.radius + 0.15 * ext(w, 'rain')) * (mastered(w, 'rain') ? RAIN.big : 1),
  mult: (RAIN.mult + 0.2 * ext(w, 'rain')) * syn(w, 'rain'),
});
export const fireRainStat = (w: World) => ({ cd: FIRE_RAIN.cd - 0.5 * cdExt(w, 'fireRain'), radius: RAIN.radius + 0.15 * ext(w, 'fireRain'), mult: (FIRE_RAIN.mult + 0.2 * ext(w, 'fireRain')) * syn(w, 'fireRain') });
export const downpourStat = (w: World) => ({ waves: Math.ceil(rank(w, 'downpour') / 2) }); // 화살비·불화살이 더 내리는 횟수
export const arrowStormStat = (w: World) => ({ cd: ARROW_STORM.cd - 0.5 * cdExt(w, 'arrowStorm'), count: ARROW_STORM.count + ext(w, 'arrowStorm'), mult: (ARROW_STORM.mult + 0.2 * ext(w, 'arrowStorm')) * syn(w, 'arrowStorm') });

// 치명(사격 패시브): 화살 피해 2배 확률. 배우지 않았으면 난수를 쓰지 않는다. 기세(곡예 패시브) 중이면 난수 없이 반드시 2배(겹쳐 곱하지 않는다)
const crit = (w: World) => (w.momentumT > 0 ? 2 : rank(w, 'crit') && rand(w) < critStat(w).chance ? 2 : 1);
const fast = (w: World): Partial<Shot> => (w.momentumT > 0 ? { fast: MOMENTUM.speed } : {}); // 기세: 화살이 빠르다

// 화살: 평타가 맞는 순간(swing) 대상 쪽으로 쏜다. 집중 중에는 조금 벌어진 두 발
export function shaft(w: World, hero: Entity, t: Entity) {
  const d = Math.hypot(t.x - hero.x, t.z - hero.z) || 1;
  const [dx, dz] = [(t.x - hero.x) / d, (t.z - hero.z) / d];
  for (const a of w.focusT > 0 ? [-FOCUS.spread / 2, FOCUS.spread / 2] : [0]) {
    const [c, sn] = [Math.cos(a), Math.sin(a)];
    const wall = hasUnique(w, 'wallBow') && planted(w); // 「성벽 사수의 석궁」: 자리 잡은 동안 꿰뚫고 더 아프다
    w.shots.push({ id: w.nextItem++, x: hero.x, z: hero.z, dx: dx * c + dz * sn, dz: dz * c - dx * sn, dmg: Math.round(roll(w, hero) * crit(w) * (wall ? 1 + LEGEND3.wallBow.dmg : 1)), left: RANGER.flight, kind: 'shaft', ...fast(w), ...(wall && { thru: true as const }) });
  }
}

// 「회오리 깃 활」: 화살비가 떨어진 자리에 회오리(같은 자리면 시간만 새로). 반지름 안의 몬스터(보스 빼고)를 가운데로 끈다(벽은 넘지 않는다)
function gale(w: World, x: number, z: number) {
  const g = w.gales.find((g) => Math.hypot(g.x - x, g.z - z) < 0.5);
  if (g) g.t = LEGEND2.galeT;
  else w.gales.push({ x, z, t: LEGEND2.galeT });
}
export function tickGales(w: World, hero: Entity) {
  for (const g of w.gales) {
    for (const e of foes(w, hero)) {
      const d = Math.hypot(g.x - e.x, g.z - e.z);
      if (e.kind === 'boss' || d > LEGEND2.galeR || d < 0.3) continue;
      const s = Math.min(d - 0.3, LEGEND2.galePull * DT);
      const [nx, nz] = [e.x + ((g.x - e.x) / d) * s, e.z + ((g.z - e.z) / d) * s];
      if (walkable(w.grid, Math.floor(nx), Math.floor(nz))) [e.x, e.z] = [nx, nz];
    }
    g.t -= DT;
  }
  w.gales = w.gales.filter((g) => g.t > 0);
}

// 「사냥꾼의 쌍궁」: 걷는 동안 무기 간격마다 사거리 안 가장 가까운 적에게 저절로 화살(피해 × twinMult). 멈춰 있으면 평타가 맡는다
export function tickTwin(w: World, hero: Entity) {
  if (hero.state !== 'move' || (w.twinT -= DT) > 0) return;
  const t = w.entities.filter((e) => e !== hero && e.state !== 'dead' && Math.hypot(e.x - hero.x, e.z - hero.z) <= RANGER.range).sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z))[0];
  if (!t) return;
  w.twinT = attackInterval(w, hero);
  const d = Math.hypot(t.x - hero.x, t.z - hero.z) || 1;
  w.shots.push({ id: w.nextItem++, x: hero.x, z: hero.z, dx: (t.x - hero.x) / d, dz: (t.z - hero.z) / d, dmg: Math.round(roll(w, hero) * LEGEND2.twinMult), left: RANGER.flight, kind: 'shaft' });
}

// 천둥새의 장궁: 화살이 맞힌 적 둘레의 다른 모든 적에게 번개(다시 튀지 않는다)
function storm(w: World, hero: Entity, t: Entity, dmg: number) {
  if (!hasUnique(w, 'stormBow')) return;
  for (const e of foes(w, hero)) {
    if (e === t || Math.hypot(e.x - t.x, e.z - t.z) > STORM_BOW.radius) continue;
    hurt(w, e, Math.max(1, Math.round(dmg * STORM_BOW.mult)), hero);
    w.blasts.push({ id: w.nextItem++, x: e.x, z: e.z, age: 0, kind: 'spark', fx: t.x, fz: t.z });
  }
}

// 비행 중인 화살(fly가 부른다): 처음 닿는 몬스터에게 피해. 계속 날아가면 true
// 관통 사격·뼈 창은 맞은 적마다 한 번씩 피해·밀어냄을 주며 꿰뚫고 지나간다
export function arrowHit(w: World, hero: Entity, s: Shot): boolean {
  const hit = (s.hit ??= []);
  const t = foes(w, hero).find((e) => !hit.includes(e.id) && Math.hypot(e.x - s.x, e.z - s.z) <= (s.kind === 'pierce' ? PIERCE.hit : RANGER.hit));
  if (!t) return true;
  if (s.kind === 'shaft' && s.thru) { // 석궁의 관통 평타: 맞은 적마다 한 번씩, 계속 날아간다
    hit.push(t.id);
    hurt(w, t, s.dmg, hero);
    storm(w, hero, t, s.dmg);
    return true;
  }
  if (s.kind === 'shaft') {
    hurt(w, t, s.dmg, hero);
    storm(w, hero, t, s.dmg);
    return false;
  }
  hit.push(t.id);
  skillHit(w, t, s.dmg);
  if (s.black) darkSpike(w, hero, t); // 검은 창 화살: 꿰뚫은 자리마다 가시
  storm(w, hero, t, s.dmg);
  assist(w, t); // 협공(매)
  knock(w, t, s.dx, s.dz, KNOCK.axe);
  return true;
}

// 꿰뚫는 화살들을 조준 방향 둘레 angles(라디안)로. waits: 같은 화살이 이만큼 뒤에 또(관통 사격 5단계)
function volley(w: World, hero: Entity, mult: number, angles: number[], more: Partial<Shot>, x?: number, z?: number, waits = [0]) {
  const [dx, dz] = aimDir(w, hero, PIERCE.aim, x, z);
  hero.facing = Math.atan2(dx, dz);
  for (const wait of waits)
    for (const a of angles) {
      const [c, sn] = [Math.cos(a), Math.sin(a)];
      w.shots.push({ id: w.nextItem++, x: hero.x, z: hero.z, dx: dx * c + dz * sn, dz: dz * c - dx * sn, dmg: Math.round(roll(w, hero) * mult) * crit(w), left: PIERCE.flight, kind: 'pierce', ...fast(w), ...more, ...(wait ? { wait } : {}) });
    }
  w.casts++;
}

// 관통 사격: 조준 방향으로 꿰뚫는 화살. 5단계는 같은 화살이 PIERCE.wait초 뒤 한 번 더
export function pierce(w: World, hero: Entity, x?: number, z?: number): number {
  const st = pierceStat(w);
  volley(w, hero, st.mult, [0], darkOn(w, 'pierce') ? { black: true } : {}, x, z, mastered(w, 'pierce') ? [0, PIERCE.wait] : [0]);
  return st.cd;
}

// 세 갈래: 꿰뚫는 화살이 부채꼴로(5단계 다섯 발)
export function spreadShot(w: World, hero: Entity, x?: number, z?: number): number {
  const st = spreadStat(w);
  volley(w, hero, st.mult, Array.from({ length: st.count }, (_, k) => (k - (st.count - 1) / 2) * SPREAD.angle), {}, x, z);
  return st.cd;
}

// 갈고리 화살(곡예 1): 조준점(없으면 가까운 적, 그것도 없으면 바라보는 쪽)으로 갈고리를 쏜다. 날기·끌기는 tickGrapple
export function grapple(w: World, hero: Entity, x?: number, z?: number): number {
  if (w.grapple) return 0;
  const [dx, dz] = aimDir(w, hero, GRAPPLE.range, x, z);
  hero.facing = Math.atan2(dx, dz);
  w.grapple = { x: hero.x, z: hero.z, dx, dz, left: GRAPPLE.range };
  w.casts++;
  return grappleStat(w).cd;
}
// 큰 적(걷어찬다): 무거운 적·전사·정예. 나머지는 끌려온다
const big = (e: Entity) => heavy(e) || e.kind === 'warrior' || e.elite;
// 주인공을 (tx, tz)까지 구르기로 끌고 간다(무적, 구르기의 벽 처리 그대로)
function haul(w: World, hero: Entity, tx: number, tz: number, speed = GRAPPLE.speed) {
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  if (d < 0.05) return landed(w, hero);
  w.flipFrom = null;
  Object.assign(hero, { phase: 'roll', phaseT: d, dx: (tx - hero.x) / d, dz: (tz - hero.z) / d, state: 'move', path: [], attackT: 0, skill: false, repathT: 0 });
  w.rollSpeed = speed;
}
// 갈고리 한 틱(숨 멈춤과 무관하게 매 틱): 벽 → 그 앞 걸을 수 있는 곳까지 끌려감, 작은 적 → 끌어옴, 큰 적 → 날아가 걷어참, 빗나감 → 대기 절반
export function tickGrapple(w: World, hero: Entity) {
  const g = w.grapple;
  if (!g) return;
  if (hero.state === 'dead') return void (w.grapple = null);
  if (g.back) {
    const t = g.drag !== undefined ? w.entities[g.drag] : undefined;
    const d = Math.hypot(hero.x - g.x, hero.z - g.z);
    const step = GRAPPLE.back * DT;
    const [nx, nz] = [g.x + ((hero.x - g.x) / (d || 1)) * step, g.z + ((hero.z - g.z) / (d || 1)) * step];
    if (!t || t.state === 'dead' || d - step <= GRAPPLE.hold || !walkable(w.grid, Math.floor(nx), Math.floor(nz))) return void (w.grapple = null);
    [g.x, g.z, t.x, t.z] = [nx, nz, nx, nz];
    Object.assign(t, { state: 'idle', attackT: 0, path: [], repathT: 0, phase: 'none', stunT: Math.max(t.stunT, 2 * DT) }); // 끌려오는 동안은 아무것도 못 한다
    return;
  }
  const step = GRAPPLE.hook * DT;
  const [nx, nz] = [g.x + g.dx * step, g.z + g.dz * step];
  g.left -= step;
  if (!seeThrough(w.grid, Math.floor(nx), Math.floor(nz))) {
    // 벽·기둥: 걸린 자리에서 주인공 쪽으로 당겨 처음 걸을 수 있는 곳까지
    openGate(w, Math.floor(nx), Math.floor(nz));
    w.grapple = null;
    const d = Math.hypot(g.x - hero.x, g.z - hero.z);
    for (let k = 0; k <= d; k += 0.25) {
      const [px, pz] = [g.x - g.dx * k, g.z - g.dz * k];
      if (walkable(w.grid, Math.floor(px), Math.floor(pz))) return (w.kick = null), haul(w, hero, px, pz);
    }
    return;
  }
  if (g.left <= 0) {
    w.grapple = null; // 빗나감: 재사용 대기 절반
    const key = keyOf(w, 'grapple');
    if (key) w[KEY_CD[key]] = Math.min(w[KEY_CD[key]], grappleStat(w).cd / 2);
    return;
  }
  [g.x, g.z] = [nx, nz];
  const t = w.entities.find((e) => e !== hero && e.state !== 'dead' && Math.hypot(e.x - g.x, e.z - g.z) <= AXE.hit);
  if (!t) return;
  if (!big(t)) return void Object.assign(g, { back: true, drag: t.id, x: t.x, z: t.z });
  w.grapple = null;
  w.kick = t.id;
  const d = Math.hypot(t.x - hero.x, t.z - hero.z) || 1;
  haul(w, hero, t.x - ((t.x - hero.x) / d) * GRAPPLE.hold, t.z - ((t.z - hero.z) / d) * GRAPPLE.hold);
}
// 공중제비 사격(곡예 2): 앞쪽(조준점 → 가까운 적 → 바라보는 쪽)을 본 채 반대쪽으로 FLIP.dist 구르고(무적, 벽이면 제자리),
// 떠난 자리에 화살이 쏟아진다. 5단계는 착지하며 떠난 자리로 관통 화살 한 발(landed). 구르기 대기는 쓰지 않는다
export function flip(w: World, hero: Entity, x?: number, z?: number): number {
  const st = flipStat(w);
  const [dx, dz] = aimDir(w, hero, PIERCE.aim, x, z);
  [w.rollSpeed, w.kick] = [0, null];
  Object.assign(hero, { phase: 'roll', phaseT: FLIP.dist, dx: -dx, dz: -dz, state: 'move', path: [], attackT: 0, skill: false, repathT: 0, facing: Math.atan2(dx, dz) });
  w.volleys.push({ x: hero.x, z: hero.z, r: FLIP.radius, t: FLIP.delay, left: 1, mult: st.mult, later: st.mult, blast: 'rain' });
  w.flipFrom = mastered(w, 'flip') ? [hero.x, hero.z] : null;
  w.casts++;
  return st.cd;
}

// 구르기(구르기·갈고리·공중제비)가 끝난 순간(rollStep이 부른다): 걷어차기
export function landed(w: World, hero: Entity) {
  if (rank(w, 'momentum')) {
    w.momentumT = momentumStat(w).time; // 기세: 발밑 금색 고리 + 글자
    w.combos.push({ id: w.nextItem++, x: hero.x, z: hero.z, kind: 'momentum', age: 0 });
  }
  const t = w.kick !== null ? w.entities[w.kick] : undefined;
  w.kick = null;
  if (t && t.state !== 'dead' && Math.hypot(t.x - hero.x, t.z - hero.z) <= GRAPPLE.hold + 0.6) { // 물·벽에 막혀 못 닿았으면 차지 못한다
    skillHit(w, t, Math.round(roll(w, hero) * grappleStat(w).mult));
    stun(t, GRAPPLE.stun);
    const d = Math.hypot(hero.x - t.x, hero.z - t.z) || 1;
    Object.assign(hero, { phase: 'roll', phaseT: GRAPPLE.bounce, dx: (hero.x - t.x) / d, dz: (hero.z - t.z) / d, state: 'move', path: [] }); // 반대쪽으로 튕겨 나온다
  }
  if (w.flipFrom) {
    const [fx, fz] = w.flipFrom;
    w.flipFrom = null;
    if (Math.hypot(fx - hero.x, fz - hero.z) > 0.3) volley(w, hero, pierceStat(w).mult, [0], {}, fx, fz); // 벽에 막혀 제자리였으면 쏠 쪽이 없다
  }
}

// 숨 멈춤(곡예 궁극): 세상이 거의 멈추고 주인공만 제 속도(world의 step이 세상 차례를 건너뛴다). 다시 누르면 releaseBreath
export function breath(w: World, hero: Entity): number {
  const st = breathStat(w);
  [w.slowT, w.slowAcc] = [st.time, 0];
  blast(w, 'frost', hero.x, hero.z);
  w.casts++;
  return st.cd;
}
// 숨 멈춤을 일찍 푼다: 남은 시간만큼 그 칸의 재사용 대기가 준다
export function releaseBreath(w: World, key: SkillName) {
  w[KEY_CD[key]] = Math.max(0, w[KEY_CD[key]] - w.slowT);
  [w.slowT, w.breathFlash] = [0, 0.3];
}

// 화살비·불화살: 지점(사거리로 당김), 없으면 가까운 적에게 RAIN.delay초 뒤 떨어진다. 폭우(하늘 패시브)면 몇 번 더 약하게
function shower(w: World, hero: Entity, r: number, mult: number, burn: number | undefined, x?: number, z?: number, black = false): boolean {
  const at = spot(w, hero, RAIN.range, x, z);
  if (!at) return false;
  w.volleys.push({ x: at[0], z: at[1], r, t: RAIN.delay, left: 1 + downpourStat(w).waves, mult, later: mult * DOWNPOUR.mult, blast: 'rain', burn, ...(black ? { black: true as const } : {}) });
  w.casts++;
  return true;
}
export function rain(w: World, hero: Entity, x?: number, z?: number): number {
  const st = rainStat(w);
  return shower(w, hero, st.radius, st.mult, undefined, x, z, darkOn(w, 'rain')) ? st.cd : 0;
}
export function fireRain(w: World, hero: Entity, x?: number, z?: number): number {
  const st = fireRainStat(w);
  return shower(w, hero, st.radius, st.mult, st.radius, x, z) ? st.cd : 0;
}

// 화살 폭풍: 주인공 둘레 여기저기에 화살비가 ARROW_STORM.time초에 걸쳐 잇따라 떨어진다
export function arrowStorm(w: World, hero: Entity): number {
  const st = arrowStormStat(w);
  for (let k = 0; k < st.count; k++) {
    const a = rand(w) * Math.PI * 2, r = ARROW_STORM.spread * Math.sqrt(rand(w));
    w.volleys.push({ x: hero.x + Math.sin(a) * r, z: hero.z + Math.cos(a) * r, r: ARROW_STORM.radius, t: RAIN.delay + (k / st.count) * ARROW_STORM.time, left: 1, mult: st.mult, later: st.mult, blast: 'rain' });
  }
  w.casts++;
  return st.cd;
}

// 화살비·운석 한 틱: 때가 되면 반경 안 적 모두 피해, burn이면 그 자리에 불. 남은 횟수가 있으면 DOWNPOUR.every초 뒤 다시(× later)
export function tickVolleys(w: World, hero: Entity) {
  for (const v of w.volleys) {
    if ((v.t -= DT) > 0) continue;
    blast(w, v.blast, v.x, v.z, v.r);
    const dmg = Math.round(roll(w, hero) * v.mult);
    for (const e of foes(w, hero))
      if (Math.hypot(e.x - v.x, e.z - v.z) <= v.r) {
        skillHit(w, e, dmg);
        if (v.blast === 'rain') assist(w, e); // 협공(매): 화살비만(운석은 아니다)
      }
    if (v.blast === 'rain' && hasUnique(w, 'galeBow')) gale(w, v.x, v.z);
    if (v.black) (darkRain(w, hero, v.x, v.z, v.r), delete v.black); // 검은 비: 처음 떨어진 자리에 가시 장판
    if (v.burn) light(w, { id: w.nextItem++, x0: v.x, z0: v.z, x1: v.x, z1: v.z, t: TRAIL.time, acc: 0, r: v.burn, mult: TRAIL.mult * (v.scale ?? 1), spot: true }); // 운석 자리는 번지는 불길이 잇는다
    v.left--;
    v.t = DOWNPOUR.every;
    v.mult = v.later;
  }
  w.volleys = w.volleys.filter((v) => v.left > 0);
}

// 집중: 잠시 공격 속도가 빨라지고(core의 attackInterval) 화살이 두 발씩. 5단계는 core의 hurt
export function focus(w: World, hero: Entity): number {
  const st = focusStat(w);
  w.focusT = st.time;
  blast(w, 'heal', hero.x, hero.z);
  w.casts++;
  return st.cd;
}
