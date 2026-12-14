// 대지(마법사 다섯째 탭): 땅속을 기어다니는 땅굴벌레를 부린다. 벌레는 보이지 않고, 지나간 자리의 땅 자국(trails)과 솟는 바위 가시(rocks)로만 보인다.
// 바위 가시(벌레가 지정한 곳에서 뚫고 나온다) · 가시 길(내 앞으로 내달린다) · 무른 땅(패시브: 지나간 자국이 무른 흙으로 남아 적이 느려진다) · 땅굴벌레(궁극: 적 하나를 쫓는다).
// 솟는 가시는 적을 넘어뜨리고(무거운 적은 휘청), 남은 가시는 적의 길과 화살을 막는다.
// 다른 원소와 만나면: 번개는 가시로 끌려가 퍼지고(피뢰침), 불은 가시를 달군다(달군 가시), 냉기는 가시를 터뜨린다(얼어 터짐) — wizard.ts가 부른다.
import { seeThrough, walkable } from './path';
import { steady, DT, EARTH, RADIUS, type Dart, type Entity, type Rock, type World } from './rules';
import { cdExt, dist, ext, hasUnique, heavy, knock, mastered, rand, rank, roll, skillHit, syn } from './core';
import { aimDir, blast, foes, spot } from './wizard';
import { segDist } from './iaido';
import { darkOn } from './blight';
import { DARKV } from './dark';

const E = EARTH;
export const rockSpikeStat = (w: World) => ({ cd: E.spike.cd - 0.3 * cdExt(w, 'rockSpike'), mult: (E.spike.mult + 0.3 * ext(w, 'rockSpike')) * syn(w, 'rockSpike'), r: E.hitR * (mastered(w, 'rockSpike') ? 1.5 : 1), down: E.spike.down * (mastered(w, 'rockSpike') ? 1.5 : 1) });
export const spikeLineStat = (w: World) => ({ cd: E.line.cd - 0.4 * cdExt(w, 'spikeLine'), mult: (E.line.mult + 0.2 * ext(w, 'spikeLine')) * syn(w, 'spikeLine'), len: E.line.len * (mastered(w, 'spikeLine') ? 1.5 : 1) });
export const softStat = (w: World) => ({ t: E.soft.t + 0.5 * ext(w, 'softGround'), slow: mastered(w, 'softGround') ? 0.4 : E.soft.slow });
export const wormStat = (w: World) => ({ cd: E.worm.cd - 1 * cdExt(w, 'worm'), time: E.worm.time + 0.5 * ext(w, 'worm'), mult: (E.worm.mult + 0.15 * ext(w, 'worm')) * syn(w, 'worm'), bite: mastered(w, 'worm') ? 1.8 : E.worm.bite });

// 넘어뜨린다: t초 기절 + 넘어진 그림(fallT). 무거운 적은 휘청이기만, 꿈쩍 않는 정예는 그대로
export function topple(w: World, e: Entity, t: number, fx: number, fz: number) {
  if (e.state === 'dead' || steady(e)) return;
  const fall = !heavy(e);
  Object.assign(e, { state: 'idle', attackT: 0, path: [], phase: 'none', stunT: Math.max(e.stunT, fall ? t : E.stagger) });
  if (!fall) return;
  e.fallT = e.stunT;
  const d = Math.hypot(e.x - fx, e.z - fz);
  knock(w, e, d > 1e-6 ? (e.x - fx) / d : Math.sin(e.facing), d > 1e-6 ? (e.z - fz) / d : Math.cos(e.facing), E.rockR + RADIUS + 0.1 - Math.min(d, E.rockR)); // 가시 밖으로 튕겨 난다
}

// 땅속 벌레가 (x0, z0) → (x1, z1)로 지나간 자국. 무른 땅을 배웠으면 남아서 느려지게 한다
function trail(w: World, x0: number, z0: number, x1: number, z1: number) {
  const soft = !!rank(w, 'softGround');
  const t = soft ? softStat(w).t : E.trail;
  w.trails.push({ id: w.nextItem++, x0, z0, x1, z1, t, full: t, soft });
}

// 가시 하나가 솟는다: 반지름 r 안의 적에게 피해 + 넘어뜨림. 가시는 life초 남는다
export function rise(w: World, hero: Entity, x: number, z: number, mult: number, down: number, life: number, small = false, r = small ? E.smallR : E.hitR, black = false) {
  if (!walkable(w.grid, Math.floor(x), Math.floor(z))) return;
  const m = !black && hasUnique(w, 'thornStaff') ? { m: mult } : {}; // 뽑혀 나는 가시: 검은 가시 우리는 가두는 게 일이라 남는다
  w.rocks.push({ id: w.nextItem++, x, z, t: life, full: life, ...(small ? { small: true as const } : {}), ...(black ? { black: true as const } : {}), ...m });
  for (const e of foes(w, hero)) {
    if (Math.hypot(e.x - x, e.z - z) > r) continue;
    skillHit(w, e, Math.round(roll(w, hero) * mult));
    topple(w, e, down, x, z);
  }
}

// 바위 가시: 지정한 곳(없으면 가까운 적)에서 벌레가 뚫고 나온다
export function rockSpike(w: World, hero: Entity, x?: number, z?: number): number {
  const at = spot(w, hero, E.spike.range, x, z);
  if (!at) return 0;
  const st = rockSpikeStat(w);
  trail(w, hero.x, hero.z, at[0], at[1]);
  const black = darkOn(w, 'rockSpike');
  rise(w, hero, at[0], at[1], st.mult, st.down, E.spike.life, false, st.r, black);
  if (black) {
    // 검은 가시 우리: 둘레를 작은 검은 가시가 빙 둘러 솟아 가운데 적을 가둔다(가시 사이가 적 몸보다 좁다)
    const v = DARKV.rockSpike;
    for (let i = 0; i < v.n; i++) {
      const a = (i / v.n) * Math.PI * 2;
      w.rises.push({ x: at[0] + Math.sin(a) * v.r, z: at[1] + Math.cos(a) * v.r, at: v.at, mult: st.mult * v.mult, down: 0, life: v.life, small: true, black: true });
    }
  }
  w.casts++;
  return st.cd;
}

// 가시 길: 벌레가 내 앞으로 내달리고, 지나간 자리 위로 가시가 줄지어 차례로 솟는다(벽 앞에서 멈춘다)
export function spikeLine(w: World, hero: Entity, x?: number, z?: number): number {
  const st = spikeLineStat(w);
  const [dx, dz] = aimDir(w, hero, st.len, x, z);
  hero.facing = Math.atan2(dx, dz);
  let k = 1;
  for (; k * E.line.gap <= st.len; k++) {
    const [px, pz] = [hero.x + dx * k * E.line.gap, hero.z + dz * k * E.line.gap];
    if (!walkable(w.grid, Math.floor(px), Math.floor(pz))) break;
    w.rises.push({ x: px, z: pz, at: k * E.line.step, mult: st.mult, down: E.line.down, life: E.line.life });
  }
  trail(w, hero.x, hero.z, hero.x + dx * (k - 1) * E.line.gap, hero.z + dz * (k - 1) * E.line.gap);
  w.casts++;
  return st.cd;
}

// 땅굴벌레: 조준한 적(없으면 가까운 적)을 쫓는다. 벌레는 하나라 이미 쫓고 있으면 새 적으로 바꾼다
export function worm(w: World, hero: Entity, x?: number, z?: number): number {
  const at = spot(w, hero, E.worm.range, x, z);
  if (!at) return 0;
  const t = foes(w, hero).sort((a, b) => Math.hypot(a.x - at[0], a.z - at[1]) - Math.hypot(b.x - at[0], b.z - at[1]))[0];
  if (!t || dist(t, hero) > E.worm.range + 3) return 0;
  const st = wormStat(w);
  w.worm = { id: w.nextItem++, x: hero.x, z: hero.z, target: t.id, t: st.time, acc: 0, mult: st.mult, walked: 0, bite: st.bite };
  w.casts++;
  return st.cd;
}

const nearestTo = (w: World, hero: Entity, x: number, z: number, r: number) =>
  foes(w, hero)
    .filter((e) => Math.hypot(e.x - x, e.z - z) <= r)
    .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];

function tickWorm(w: World, hero: Entity) {
  const m = w.worm!;
  let t = w.entities[m.target];
  if (!t || t.state === 'dead') {
    t = nearestTo(w, hero, m.x, m.z, E.worm.range); // 쫓던 적이 쓰러지면 가까운 적으로
    if (!t) return void (w.worm = null);
    m.target = t.id;
  }
  if ((m.t -= DT) <= 0) {
    // 끝: 그 적의 발밑에서 통째로 솟구친다
    rise(w, hero, t.x, t.z, m.mult * E.worm.last, E.worm.down * 1.5, E.spike.life, false, E.hitR * 1.3);
    return void (w.worm = null);
  }
  const d = Math.hypot(t.x - m.x, t.z - m.z);
  const step = Math.min(d, E.worm.speed * DT);
  if (step > 1e-6) {
    const [nx, nz] = [m.x + ((t.x - m.x) / d) * step, m.z + ((t.z - m.z) / d) * step];
    const last = w.trails.at(-1);
    if (last && last.id > m.id && Math.hypot(last.x1 - last.x0, last.z1 - last.z0) < E.worm.step) [last.x1, last.z1] = [nx, nz]; // 자국은 step m씩 끊어 남긴다
    else trail(w, m.x, m.z, nx, nz);
    [m.x, m.z] = [nx, nz];
    if ((m.walked += step) >= E.worm.every && d > 1.2) {
      m.walked = 0;
      rise(w, hero, m.x, m.z, E.worm.small, E.worm.smallDown, E.spike.life, true); // 지나간 길에 작은 가시
    }
  }
  if ((m.acc -= DT) <= 0 && d <= 0.4) {
    m.acc = m.bite;
    rise(w, hero, t.x, t.z, m.mult, E.worm.down, E.spike.life);
  }
}

// 대지 매 틱: 곧 솟을 가시, 벌레, 가시·자국의 남은 시간. 가시는 적 화살·불덩이를 막는다
export function tickEarth(w: World, hero: Entity) {
  if (w.rises.length) {
    const due = w.rises.filter((r) => (r.at -= DT) <= 0);
    w.rises = w.rises.filter((r) => r.at > 0);
    for (const r of due) rise(w, hero, r.x, r.z, r.mult, r.down, r.life, r.small, undefined, r.black);
  }
  if (w.worm) hero.state === 'dead' ? (w.worm = null) : tickWorm(w, hero);
  if (w.rocks.length) {
    w.rocks = w.rocks.filter((r) => ((r.t -= DT) > 0 && r.m !== undefined && r.full - r.t >= E.dart.at && pluck(w, hero, r), r.t > 0));
    w.shots = w.shots.filter((s) => (s.kind !== 'arrow' && s.kind !== 'fire') || !w.rocks.some((r) => Math.hypot(s.x - r.x, s.z - r.z) <= E.rockR));
  }
  if (w.trails.length) w.trails = w.trails.filter((t) => (t.t -= DT) > 0);
  if (w.darts.length) w.darts = w.darts.filter((d) => flyDart(w, hero, d));
}

// 뽑혀 나는 가시(전설): 솟은 가시 끝이 무작위 방향으로 쏘아지고, 남은 바위는 그 자리에서 무너진다. 달군 가시면 둘레를 태우던 불도 함께 가져간다
function pluck(w: World, hero: Entity, r: Rock) {
  const a = rand(w) * Math.PI * 2;
  if (r.hot) w.fires = w.fires.filter((f) => !(f.x0 === r.x && f.z0 === r.z && f.x1 === r.x && f.z1 === r.z && f.r === E.hot.r));
  w.darts.push({ id: w.nextItem++, x: r.x, z: r.z, dx: Math.sin(a), dz: Math.cos(a), left: E.dart.len, dmg: Math.round(roll(w, hero) * r.m! * E.dart.mult), hit: [], ...(r.small ? { small: true as const } : {}), ...(r.hot ? { hot: true as const } : {}) });
  Object.assign(r, { t: Math.min(r.t, E.dart.sink), m: undefined, hot: undefined });
}

// 날아가는 가시: 지나는 적을 한 번씩 꿰뚫는다(달군 가시는 맞힌 자리를 태운다). 벽이나 끝에 닿으면 사라진다
function flyDart(w: World, hero: Entity, d: Dart): boolean {
  const step = E.dart.speed * DT;
  const [nx, nz] = [d.x + d.dx * step, d.z + d.dz * step];
  if ((d.left -= step) <= 0 || !seeThrough(w.grid, Math.floor(nx), Math.floor(nz))) return false;
  [d.x, d.z] = [nx, nz];
  for (const e of foes(w, hero)) {
    if (d.hit.includes(e.id) || Math.hypot(e.x - d.x, e.z - d.z) > E.dart.hitR * (d.small ? 0.7 : 1)) continue;
    d.hit.push(e.id);
    skillHit(w, e, d.dmg);
    if (d.hot) w.fires.push({ id: w.nextItem++, x0: e.x, z0: e.z, x1: e.x, z1: e.z, t: E.dart.burn, acc: 0, r: E.hot.r, mult: E.hot.mult * syn(w, 'rockSpike') });
  }
  return true;
}

// 가시는 적을 막는다(separate 뒤). 보스·국왕은 뚫고 지나간다
export function wallRocks(w: World) {
  const near = E.rockR + RADIUS;
  for (const e of w.entities) {
    if (e.id === 0 || e.state === 'dead' || e.kind === 'boss' || e.kind === 'king') continue;
    for (const r of w.rocks) {
      const d = Math.hypot(e.x - r.x, e.z - r.z);
      if (d >= near) continue;
      const [ux, uz] = d > 1e-6 ? [(e.x - r.x) / d, (e.z - r.z) / d] : [1, 0];
      const [nx, nz] = [r.x + ux * near, r.z + uz * near];
      if (walkable(w.grid, Math.floor(nx), Math.floor(nz))) [e.x, e.z] = [nx, nz];
    }
  }
}

// 무른 땅: 자국 위를 걷는 적의 걸음 배율(core의 walk가 부른다)
export const softSlow = (w: World, e: Entity) => (e.id !== 0 && w.trails.some((t) => t.soft && segDist(e.x, e.z, [t.x0, t.z0, t.x1, t.z1]) <= E.soft.w) ? softStat(w).slow : 1);

// ── 다른 원소와 만나면 ──
// 피뢰침: (x, z)에서 rod.r m 안에 가시가 있으면 번개가 가장 가까운 가시로 끌려가 둘레 rod.spread m에 퍼진다
export function rod(w: World, x: number, z: number, r: number): [number, number, number] {
  const k = w.rocks.filter((o) => Math.hypot(o.x - x, o.z - z) <= E.rod.r).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  return k ? [k.x, k.z, Math.max(r, E.rod.spread)] : [x, z, r];
}

// 달군 가시: 불이 닿은 가시는 남은 시간 동안 둘레가 탄다(불타는 자리 하나를 가시에 놓는다)
export function heatRocks(w: World, near: (r: Rock) => boolean) {
  for (const r of w.rocks) {
    if (r.hot || !near(r)) continue;
    r.hot = true;
    w.fires.push({ id: w.nextItem++, x0: r.x, z0: r.z, x1: r.x, z1: r.z, t: r.t, acc: 0, r: E.hot.r, mult: E.hot.mult * syn(w, 'rockSpike') });
  }
}

// 얼어 터짐: (x, z) r m 안의 가시가 얼어 부서지며 파편이 둘레 shard.r m의 적에게 큰 피해
export function shatterRocks(w: World, hero: Entity, x: number, z: number, r: number) {
  const hit = w.rocks.filter((o) => Math.hypot(o.x - x, o.z - z) <= r + E.rockR);
  if (!hit.length) return;
  w.rocks = w.rocks.filter((o) => !hit.includes(o));
  for (const o of hit) {
    blast(w, 'shard', o.x, o.z, E.shard.r);
    for (const e of foes(w, hero)) if (Math.hypot(e.x - o.x, e.z - o.z) <= E.shard.r) skillHit(w, e, Math.round(roll(w, hero) * E.shard.mult * (o.small ? 0.5 : 1) * syn(w, 'rockSpike')));
  }
}
