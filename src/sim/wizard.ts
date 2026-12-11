// 마법사 스킬: 마력탄(평타), 화염(화염구·불벽·번지는 불길·운석), 냉기(서리 고리·얼음 껍질·서리 갑옷·눈보라), 번개(낙뢰·연쇄 번개·전하·뇌운), 순간이동(스페이스).
// 설계: docs/superpowers/specs/2026-12-04-wizard-skill-rework-design.md (id는 옛 이름 그대로: ward = 얼음 껍질, firefield = 불벽, embers = 번지는 불길, static = 전하, tempest = 뇌운)
// 스킬은 쓰이면 재사용 대기(초)를, 쓰지 못했으면 0을 돌려준다(칸에 적는 것은 world의 cast). 조준·지점 도구(aimDir·spot·stun)는 다른 직업도 쓴다
import { walkable } from './path';
import { steady, LEGEND_FX, BLINK, BLIZZARD, BOLT, CHAIN, COMET, EARTH, DT, EMBERS, FIREBALL, FIREFIELD, FROST, FROST_ARMOR, KEY_CD, KNOCK, ROLL, STATIC, TEMPEST, WARD, WIZ, type Blast, type Entity, type Fire, type Shot, type World } from './rules';
import { darkOn } from './blight';
import { heatRocks, rod, shatterRocks } from './earth';
import { segDist } from './iaido';
import { darkBolt, darkFire, darkFrost, DARKV } from './dark';
import { emberLine, hasUnique, clearLine, dist, cdExt, ext, heroMax, hurt, keyOf, knock, mastered, rank, roll, skillHit, syn } from './core';

// 스킬 단계별 수치(1단계 = 기본값). 5단계가 바꾸는 수치도 여기서. 피해 배율에는 시너지가 붙는다
export const fireStat = (w: World) => ({ cd: FIREBALL.cd - 0.3 * cdExt(w, 'fireball'), radius: FIREBALL.radius + 0.15 * ext(w, 'fireball'), mult: (FIREBALL.mult + 0.25 * ext(w, 'fireball')) * syn(w, 'fireball') });
export const firefieldStat = (w: World) => ({ cd: FIREFIELD.cd - 0.4 * cdExt(w, 'firefield'), len: FIREFIELD.len + 0.5 * ext(w, 'firefield'), mult: (FIREFIELD.mult + 0.07 * ext(w, 'firefield')) * syn(w, 'firefield') });
export const embersStat = (w: World) => ({ time: EMBERS.time + 0.5 * ext(w, 'embers'), mult: EMBERS.mult * (1 + 0.2 * ext(w, 'embers')) });
export const cometStat = (w: World) => ({ cd: COMET.cd - 0.5 * cdExt(w, 'comet'), radius: COMET.radius, mult: (COMET.mult + 0.5 * ext(w, 'comet')) * syn(w, 'comet') });
export const frostStat = (w: World) => ({
  cd: FROST.cd - 0.5 * cdExt(w, 'frost'),
  radius: FROST.radius + 0.25 * ext(w, 'frost'),
  freeze: FROST.freeze + 0.25 * ext(w, 'frost'),
  mult: (FROST.mult + 0.15 * ext(w, 'frost')) * syn(w, 'frost'),
});
export const wardStat = (w: World) => ({ cd: WARD.cd - 0.5 * cdExt(w, 'ward'), absorb: WARD.absorb + 0.05 * ext(w, 'ward'), r: mastered(w, 'ward') ? WARD.rBig : WARD.r });
export const frostArmorStat = (w: World) => ({ freeze: FROST_ARMOR.freeze + FROST_ARMOR.per * ext(w, 'frostArmor') });
export const blizzardStat = (w: World) => ({ cd: BLIZZARD.cd - 0.5 * cdExt(w, 'blizzard'), time: BLIZZARD.time, radius: BLIZZARD.radius, mult: (BLIZZARD.mult + 0.08 * ext(w, 'blizzard')) * syn(w, 'blizzard') });
export function boltStat(w: World) {
  const big = mastered(w, 'lightning'); // 5단계: 범위 ×1.3, 기절 ×2
  return {
    cd: BOLT.cd - 0.4 * cdExt(w, 'lightning'),
    radius: (BOLT.radius + 0.1 * ext(w, 'lightning')) * (big ? 1.3 : 1),
    mult: (BOLT.mult + 0.3 * ext(w, 'lightning')) * syn(w, 'lightning'),
    stun: (BOLT.stun + 0.1 * ext(w, 'lightning')) * (big ? 2 : 1),
  };
}
export const chainStat = (w: World) => ({ cd: CHAIN.cd - 0.4 * cdExt(w, 'chain'), count: CHAIN.count + Math.floor(ext(w, 'chain') / 2), radius: BOLT.radius, stun: BOLT.stun, mult: (CHAIN.mult + 0.3 * ext(w, 'chain')) * syn(w, 'chain') });
export const staticStat = (w: World) => ({ mult: STATIC.mult + 0.1 * ext(w, 'static') });
export const tempestStat = (w: World) => ({ cd: TEMPEST.cd - 0.5 * cdExt(w, 'tempest'), time: TEMPEST.time + 0.5 * ext(w, 'tempest'), mult: (TEMPEST.mult + 0.15 * ext(w, 'tempest')) * syn(w, 'tempest') });

const ORB_GAP = 0.8; // 작은 화염구가 폭발 중심에서 떨어져 나오는 거리(m): 맞은 적에게서 바로 다시 터지지 않게
// 주인공이 아닌 산 것. 종류로 거른다: 잔상 자리에 선 주인공 사본(afterimage.ts)을 넘겨도 주인공이 적으로 잡히지 않게
export const foes = (w: World, _hero: Entity) => w.entities.filter((e) => e.kind !== 'hero' && e.state !== 'dead');
// 가까운 적(r 안). 호수의 심장(국왕 역병 2단계)이 r 안이면 그것부터
export const aimKey = (e: Entity, hero: Entity) => dist(e, hero) - (e.skin === 'lake_heart' ? 1e3 : 0);
export const nearest = (w: World, hero: Entity, r: number) =>
  foes(w, hero)
    .filter((e) => dist(e, hero) <= r)
    .sort((a, b) => aimKey(a, hero) - aimKey(b, hero))[0];
export const blast = (w: World, kind: Blast['kind'], x: number, z: number, r?: number) => w.blasts.push({ id: w.nextItem++, x, z, r, age: 0, kind });
// 스킬에 맞은 적: 하던 휘두르기·이동·예고를 끊고 t초 기절(얼음·벼락)
export const stun = (e: Entity, t: number) => e.state !== 'dead' && !steady(e) && Object.assign(e, { state: 'idle', attackT: 0, path: [], phase: 'none', stunT: Math.max(e.stunT, t) });

// 조준 방향(단위 벡터): 조준점 → 가까운 적(range 안) → 바라보는 방향
export function aimDir(w: World, hero: Entity, range: number, x?: number, z?: number): [number, number] {
  const near = nearest(w, hero, range);
  const [tx, tz] = x !== undefined && z !== undefined ? [x, z] : near ? [near.x, near.z] : [hero.x + Math.sin(hero.facing), hero.z + Math.cos(hero.facing)];
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  return d > 1e-6 ? [(tx - hero.x) / d, (tz - hero.z) / d] : [Math.sin(hero.facing), Math.cos(hero.facing)];
}

// 지점에 떨어지는 스킬의 자리: 조준점(사거리까지로 당김), 없으면 사거리 안 가까운 적. 둘 다 없으면 null(쓰지 않는다). 주인공은 그쪽을 본다
export function spot(w: World, hero: Entity, range: number, x?: number, z?: number): [number, number] | null {
  let [tx, tz] = [x, z];
  if (tx === undefined || tz === undefined) {
    const t = nearest(w, hero, range);
    if (!t) return null;
    [tx, tz] = [t.x, t.z];
  }
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  if (d > range) [tx, tz] = [hero.x + ((tx - hero.x) * range) / d, hero.z + ((tz - hero.z) * range) / d];
  if (d > 1e-6) hero.facing = Math.atan2(tx - hero.x, tz - hero.z);
  return [tx, tz];
}

// 마력탄: 평타가 맞는 순간(swing) 대상 쪽으로 쏜다
export function bolt(w: World, hero: Entity, t: Entity) {
  const d = dist(hero, t) || 1;
  w.shots.push({ id: w.nextItem++, x: hero.x, z: hero.z, dx: (t.x - hero.x) / d, dz: (t.z - hero.z) / d, dmg: roll(w, hero), left: WIZ.flight, kind: 'bolt' });
}

// 화염구: 조준 방향으로 날린다(5단계는 세 갈래). 하던 평타·이동은 계속한다
export function fireball(w: World, hero: Entity, x?: number, z?: number): number {
  const [dx, dz] = aimDir(w, hero, FIREBALL.aim, x, z);
  hero.facing = Math.atan2(dx, dz);
  const st = fireStat(w);
  for (const a of mastered(w, 'fireball') ? [-FIREBALL.spread, 0, FIREBALL.spread] : [0]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    w.shots.push({ id: w.nextItem++, x: hero.x, z: hero.z, dx: dx * c + dz * s, dz: dz * c - dx * s, dmg: Math.round(roll(w, hero) * st.mult), left: FIREBALL.flight, kind: 'fireball' });
  }
  w.casts++;
  return st.cd;
}

// 화염구 폭발: 반경 안 적 모두 피해·밀어냄. 번지는 불길(화염 패시브)이면 그 자리가 잠시 탄다.
// 쪼개지는 구슬(전설): 작은 화염구 LEGEND_FX.orbs개가 사방으로(작은 것은 다시 쪼개지지 않는다)
// scale: 잔상이 쏜 화염구(잔불·작은 화염구에도 곱한다)
export function fireBurst(w: World, hero: Entity, x: number, z: number, dmg: number, small = false, scale = 1) {
  if (!small && hasUnique(w, 'splitOrb'))
    for (let k = 0; k < LEGEND_FX.orbs; k++) {
      const a = (k / LEGEND_FX.orbs) * Math.PI * 2 + hero.facing;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      w.shots.push({ id: w.nextItem++, x: x + dx * ORB_GAP, z: z + dz * ORB_GAP, dx, dz, dmg: Math.round(dmg * LEGEND_FX.orbMult), left: FIREBALL.flight / 3, kind: 'fireball', small: true, scale });
    }
  blast(w, 'fire', x, z);
  const r = fireStat(w).radius;
  heatRocks(w, (o) => Math.hypot(o.x - x, o.z - z) <= r + EARTH.rockR); // 달군 가시
  for (const e of foes(w, hero)) {
    const d = Math.hypot(e.x - x, e.z - z);
    if (d > r) continue;
    skillHit(w, e, dmg);
    knock(w, e, d > 1e-6 ? (e.x - x) / d : 0, d > 1e-6 ? (e.z - z) / d : 0, KNOCK.axe);
  }
  if (rank(w, 'embers')) {
    const st = embersStat(w);
    light(w, { id: w.nextItem++, x0: x, z0: z, x1: x, z1: z, t: st.time, acc: 0, r: EMBERS.radius, mult: st.mult * scale, spot: true });
  }
  if (!small && darkOn(w, 'fireball')) darkFire(w, x, z); // 검은 불덩이: 검은 불길이 남는다
}

// 불타는 자리(화염구·불벽·운석)를 놓는다. 번지는 불길을 배웠으면 EMBERS.link m 안의 다른 불타는 자리와 그 사이도 탄다(먼저 꺼지는 쪽까지)
const mid = (f: Fire) => [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2];
export function light(w: World, f: Fire) {
  if (rank(w, 'embers')) {
    const [cx, cz] = mid(f);
    for (const o of w.fires.filter((o) => o.spot)) {
      const [ox, oz] = mid(o);
      if (Math.hypot(ox - cx, oz - cz) <= EMBERS.link) w.fires.push({ id: w.nextItem++, x0: cx, z0: cz, x1: ox, z1: oz, t: Math.min(f.t, o.t), acc: 0, r: EMBERS.radius * 0.7, mult: embersStat(w).mult });
    }
  }
  w.fires.push(f);
  heatRocks(w, (o) => segDist(o.x, o.z, [f.x0, f.z0, f.x1, f.z1]) <= f.r + EARTH.rockR); // 달군 가시
}

// 불벽: 찍은 곳에, 주인공 쪽에서 볼 때 가로로 길게 FIREFIELD.time초 동안 불탄다
export function firefield(w: World, hero: Entity, x?: number, z?: number): number {
  const at = spot(w, hero, FIREFIELD.range, x, z);
  if (!at) return 0;
  const st = firefieldStat(w);
  const [hx, hz] = [(Math.cos(hero.facing) * st.len) / 2, (-Math.sin(hero.facing) * st.len) / 2]; // 바라보는 쪽에 수직인 반 길이
  light(w, { id: w.nextItem++, x0: at[0] - hx, z0: at[1] - hz, x1: at[0] + hx, z1: at[1] + hz, t: FIREFIELD.time, acc: 0, r: FIREFIELD.radius, mult: st.mult, spot: true });
  blast(w, 'fire', at[0], at[1]);
  w.casts++;
  return st.cd;
}

// 운석: COMET.delay초 뒤 지점에 떨어져 반경 안 적에게 큰 피해, 그 자리가 잠시 탄다(떨어지는 것은 ranger의 tickVolleys)
export function comet(w: World, hero: Entity, x?: number, z?: number): number {
  const at = spot(w, hero, COMET.range, x, z);
  if (!at) return 0;
  const st = cometStat(w);
  w.volleys.push({ x: at[0], z: at[1], r: st.radius, t: COMET.delay, left: 1, mult: st.mult, later: st.mult, blast: 'fire', burn: st.radius * 0.8 });
  w.casts++;
  return st.cd;
}

// 비행 중인 마력탄·화염구(fly가 부른다): 처음 닿는 몬스터에게 마력탄은 피해, 화염구는 폭발. 계속 날아가면 true
export function magicHit(w: World, hero: Entity, s: Shot): boolean {
  const r = s.kind === 'bolt' ? WIZ.hit : FIREBALL.hit;
  const t = foes(w, hero).find((e) => Math.hypot(e.x - s.x, e.z - s.z) <= r);
  if (!t) return true;
  if (s.kind === 'fireball') fireBurst(w, hero, s.x, s.z, s.dmg, s.small, s.scale);
  else hurt(w, t, s.dmg, hero);
  return false;
}

// 적 투사체를 얼려 없앤다(서리 고리 5단계·눈보라). 화살·불덩이만 적 것이다(rules의 Shot)
const melt = (w: World, at: Entity, r: number) => (w.shots = w.shots.filter((s) => (s.kind !== 'arrow' && s.kind !== 'fire') || Math.hypot(s.x - at.x, s.z - at.z) > r));

// 서리 갑옷(냉기 패시브, core의 hurt가 부른다): 나를 때린 적은 그 자리에서 언다. 같은 적은 FROST_ARMOR.gap초에 한 번
export function chill(w: World, e: Entity) {
  if (w.chilled[e.id] > 0) return;
  w.chilled[e.id] = FROST_ARMOR.gap;
  if (stun(e, frostArmorStat(w).freeze)) blast(w, 'ice', e.x, e.z);
}

// 전하(번개 패시브): 번개에 맞은 적에게 STATIC.time초
const charge = (w: World, e: Entity) => rank(w, 'static') && e.state !== 'dead' && (w.charge[e.id] = STATIC.time);
const charged = (w: World, e: Entity) => w.charge[e.id] > 0;
// 전하가 걸린 적이 주문에 맞았다(core의 skillHit이 부른다): 터져 둘레 적을 감전시키고 전하를 옮긴다. 이번 틱에 옮겨 붙은 전하는 터지지 않는다(무한 연쇄 없음)
export function popCharge(w: World, e: Entity) {
  if (!charged(w, e) || w.zapped.includes(e.id)) return;
  delete w.charge[e.id];
  const hero = w.entities[0];
  const mult = staticStat(w).mult;
  for (const o of foes(w, hero)) {
    if (o === e || dist(o, e) > STATIC.range || !clearLine(w, e, o)) continue;
    w.blasts.push({ id: w.nextItem++, x: o.x, z: o.z, fx: e.x, fz: e.z, age: 0, kind: 'spark' });
    hurt(w, o, Math.round(roll(w, hero) * mult), hero);
    if (o.state !== 'dead') (w.charge[o.id] = STATIC.time), w.zapped.push(o.id);
  }
}
// 마법사 매 틱: 전하·서리 갑옷 시간이 흐른다. 전하가 걸린 적은 0.5초마다 지직(spark)
export function tickWizard(w: World) {
  w.zapped = [];
  for (const id in w.charge) {
    const [e, t] = [w.entities[+id], w.charge[id]];
    if (!e || e.state === 'dead' || (w.charge[id] = t - DT) <= 0) delete w.charge[id];
    else if (Math.ceil((t - DT) / 0.5) < Math.ceil(t / 0.5)) blast(w, 'spark', e.x, e.z);
  }
  for (const id in w.chilled) if ((w.chilled[id] -= DT) <= 0) delete w.chilled[id];
}

// 서리 고리: 반경 안 적에게 피해 후 얼린다(기절 → 약점 연계). 5단계는 반경 안의 적 투사체도 지운다
export function frost(w: World, hero: Entity): number {
  const st = frostStat(w);
  blast(w, 'frost', hero.x, hero.z, st.radius); // 반경만큼 얼음 장판(렌더)
  for (const e of foes(w, hero)) {
    if (dist(e, hero) > st.radius) continue;
    skillHit(w, e, Math.round(roll(w, hero) * st.mult));
    if (stun(e, st.freeze)) {
      blast(w, 'ice', e.x, e.z);
      if (darkOn(w, 'frost')) darkFrost(w, hero, e, st.freeze); // 검은 서리: 깨질 때 가시 파편
    }
  }
  if (mastered(w, 'frost')) melt(w, hero, st.radius);
  shatterRocks(w, hero, hero.x, hero.z, st.radius); // 얼어 터짐
  w.casts++;
  return st.cd;
}

// 눈보라: BLIZZARD.time초 동안 주인공 둘레에 냉기장(tickAura가 때리고 얼리고 적 투사체를 없앤다. 그동안 받는 피해 감소는 core의 hurt)
export function blizzard(w: World): number {
  const st = blizzardStat(w);
  Object.assign(w, { auraT: st.time, auraAcc: BLIZZARD.tick });
  w.casts++;
  return st.cd;
}

export function tickAura(w: World, hero: Entity) {
  w.auraT = Math.max(0, w.auraT - DT);
  if (hero.state === 'dead') return void (w.auraT = 0);
  melt(w, hero, blizzardStat(w).radius);
  if ((w.auraAcc += DT) < BLIZZARD.tick - 1e-9) return;
  w.auraAcc = 0;
  auraHit(w, hero);
}

// 눈보라 한 번: at 둘레 적에게 피해 + 잠깐 얼림(잔상 몫 눈보라도 쓴다)
export function auraHit(w: World, at: Entity) {
  const st = blizzardStat(w);
  blast(w, 'frost', at.x, at.z, st.radius);
  for (const e of foes(w, at)) {
    if (dist(e, at) > st.radius) continue;
    skillHit(w, e, Math.round(roll(w, at) * st.mult));
    stun(e, BLIZZARD.freeze);
  }
  shatterRocks(w, at, at.x, at.z, st.radius);
}

// 벼락 한 번: (x, z) 반경 r 안 적에게 피해 + 기절(stunT가 0이면 하던 공격도 끊지 않는다) + 전하. 맞은 적들. 바위 가시가 가까우면 가시로 끌려가 퍼진다(피뢰침)
function strike(w: World, hero: Entity, x: number, z: number, r: number, mult: number, stunT: number): Entity[] {
  [x, z, r] = rod(w, x, z, r);
  blast(w, 'thunder', x, z, r);
  const struck = foes(w, hero).filter((e) => Math.hypot(e.x - x, e.z - z) <= r);
  for (const e of struck) {
    skillHit(w, e, Math.round(roll(w, hero) * mult));
    if (stunT) stun(e, stunT);
    charge(w, e);
  }
  return struck;
}

// 낙뢰: 조준점(사거리 BOLT.range까지로 당김), 없으면 가까운 적에게 벼락. 반경 안 적 피해 + 기절
export function lightning(w: World, hero: Entity, x?: number, z?: number): number {
  const at = spot(w, hero, BOLT.range, x, z);
  if (!at) return 0;
  const st = boltStat(w);
  strike(w, hero, at[0], at[1], st.radius, st.mult, st.stun);
  if (darkOn(w, 'lightning')) darkBolt(w, hero, at[0], at[1], st.radius, st.mult, st.stun); // 검붉은 낙뢰: 세 줄기
  w.casts++;
  return st.cd;
}

// 연쇄 번개: 낙뢰처럼 떨어진 뒤 맞은 적에서 가까운 적으로 count번 튄다(위력이 줄지 않는다). 쓰기 전부터 전하가 걸려 있던 적에서는 두 갈래로
export function chainLightning(w: World, hero: Entity, x?: number, z?: number): number {
  const at = spot(w, hero, BOLT.range, x, z);
  if (!at) return 0;
  const st = chainStat(w);
  const before = new Set(foes(w, hero).filter((e) => charged(w, e)).map((e) => e.id));
  const struck = strike(w, hero, at[0], at[1], st.radius, st.mult, st.stun);
  let heads = struck.slice(0, 1);
  const black = darkOn(w, 'chain'); // 역병 번개: 튈 때마다 피해가 늘어난다
  for (let k = 0; heads.length && k < st.count; k++) {
    const next: Entity[] = [];
    for (const from of heads)
      for (const e of foes(w, hero)
        .filter((e) => !struck.includes(e) && dist(e, from) <= CHAIN.range && clearLine(w, from, e))
        .sort((a, b) => dist(a, from) - dist(b, from))
        .slice(0, before.has(from.id) ? 2 : 1)) {
        w.blasts.push({ id: w.nextItem++, x: e.x, z: e.z, fx: from.x, fz: from.z, age: 0, kind: 'spark', ...(black ? { n: k + 1 } : {}) });
        skillHit(w, e, Math.round(roll(w, hero) * st.mult * (black ? DARKV.chain.grow ** (k + 1) : CHAIN.hop)));
        charge(w, e);
        struck.push(e);
        next.push(e);
      }
    heads = next;
  }
  w.casts++;
  return st.cd;
}

// 뇌운: 먹구름이 주인공을 따라다니며(잔상 몫은 잔상 자리에) TEMPEST.range m 안의 전하가 걸린 적 중 가장 가까운 적에게 벼락(TEMPEST.every초에 한 번). 전하가 없으면 기다린다.
// 전하는 낙뢰·연쇄 번개로 건다: 뇌운의 벼락은 맞은 적의 전하를 써 버리고, 새로 걸거나 옮기지 않는다. 둘레에 적이 없으면 쓰지 않는다
export function tempest(w: World, hero: Entity): number {
  if (!nearest(w, hero, TEMPEST.range)) return 0;
  const st = tempestStat(w);
  w.storm.push({ id: w.nextItem++, x: hero.x, z: hero.z, t: st.time, acc: TEMPEST.every, mult: st.mult, follow: hero === w.entities[0], n: 0, tx: 0, tz: 0 });
  w.casts++;
  return st.cd;
}

export function tickStorm(w: World, hero: Entity) {
  for (const s of w.storm) {
    s.t -= DT;
    if (s.follow) [s.x, s.z] = [hero.x, hero.z];
    if ((s.acc += DT) < TEMPEST.every - 1e-9 || hero.state === 'dead') continue;
    const d = (e: Entity) => Math.hypot(e.x - s.x, e.z - s.z);
    const t = foes(w, hero)
      .filter((e) => charged(w, e) && d(e) <= TEMPEST.range)
      .sort((a, b) => d(a) - d(b))[0];
    if (!t) continue; // 전하가 걸리면 바로 친다
    Object.assign(s, { acc: 0, n: s.n + 1, tx: t.x, tz: t.z });
    const kept = { ...w.charge };
    const struck = strike(w, hero, t.x, t.z, TEMPEST.hit, s.mult, 0);
    for (const e of [t, ...struck]) delete kept[e.id]; // t도: 피뢰침에 끌려가 빗나가도 전하는 쓴다
    w.charge = kept;
  }
  w.storm = w.storm.filter((s) => s.t > 0);
}

// 얼음 껍질: 최대 체력 비율만큼 피해를 흡수(hurt가 깎는다). 시간 제한 없이 깨질 때까지. 껍질이 있으면 다시 쓰지 않는다
export function ward(w: World): number {
  if (w.wardHp > 0) return 0;
  const st = wardStat(w);
  Object.assign(w, { wardHp: Math.round(heroMax(w) * st.absorb), wardT: Infinity, wardBroke: false });
  w.casts++;
  return st.cd;
}

// 보호막(얼음 껍질·뼈 갑옷·철갑) 한 틱: 얼음 껍질이 깨졌으면 둘레를 얼린다. 껍질이 있는 동안은 그 칸 대기가 꽉 찬 채 멈춰 있다(깨진 순간부터 돈다).
// 시간이 있는 막은 다 되면 사라진다
export function tickWard(w: World, hero: Entity) {
  const ice = w.cls === 'wizard' && rank(w, 'ward');
  if (w.wardBroke) {
    w.wardBroke = false;
    if (ice) {
      w.wardT = 0;
      if (hero.state !== 'dead') shatter(w, hero);
    }
  }
  const k = ice && w.wardHp > 0 && keyOf(w, 'ward');
  if (k) w[KEY_CD[k]] = w.cdFull[k];
  if (w.wardT > 0 && (w.wardT = Math.max(0, w.wardT - DT)) === 0) w.wardHp = 0;
}

function shatter(w: World, hero: Entity) {
  const r = wardStat(w).r;
  blast(w, 'frost', hero.x, hero.z, r);
  for (const e of foes(w, hero)) if (dist(e, hero) <= r && stun(e, WARD.freeze)) blast(w, 'ice', e.x, e.z);
  shatterRocks(w, hero, hero.x, hero.z, r);
}

// 순간이동: 조준점 쪽으로 BLINK.dist까지(조준점이 더 가까우면 거기까지), 벽 앞에서 멈춘다. 조준이 없으면 가까운 적의 반대쪽.
// 도착 후 BLINK.guard초 무적(구르기와 같은 phase 'roll', 움직이지 않는다)
export function blink(w: World, hero: Entity, x?: number, z?: number) {
  if (w.rollCd > 0) return;
  const aimed = x !== undefined && z !== undefined;
  const near = nearest(w, hero, ROLL.away);
  const [tx, tz] = aimed ? [x, z] : near ? [2 * hero.x - near.x, 2 * hero.z - near.z] : [hero.x + Math.sin(hero.facing), hero.z + Math.cos(hero.facing)];
  const d = Math.hypot(tx - hero.x, tz - hero.z);
  const [dx, dz] = d > 1e-6 ? [(tx - hero.x) / d, (tz - hero.z) / d] : [Math.sin(hero.facing), Math.cos(hero.facing)];
  const max = aimed ? Math.min(BLINK.dist, d) : BLINK.dist;
  let k = 0;
  while (k + 0.1 <= max && walkable(w.grid, Math.floor(hero.x + dx * (k + 0.1)), Math.floor(hero.z + dz * (k + 0.1)))) k += 0.1;
  blast(w, 'blink', hero.x, hero.z);
  const id = emberLine(w, hero.x, hero.z); // 불꽃 걸음: 순간이동한 길
  const ember = w.fires.find((f) => f.id === id);
  if (ember) [ember.x1, ember.z1] = [hero.x + dx * k, hero.z + dz * k];
  Object.assign(hero, { x: hero.x + dx * k, z: hero.z + dz * k, phase: 'roll', phaseT: BLINK.guard * ROLL.speed, dx: 0, dz: 0, state: 'idle', path: [], attackT: 0, skill: false, repathT: 0, facing: Math.atan2(dx, dz) });
  blast(w, 'blink', hero.x, hero.z);
  w.rollCd = BLINK.cd;
}
