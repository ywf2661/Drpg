// 역병 걸린 뱃사공(호숫가 결전, 설계: docs/superpowers/specs/2026-11-26-ferryman-rework-design.md, 2026-11-30-ferryman-orbit-design.md). three.js·Math.random 금지.
// 뱃사공의 배는 호수 가운데를 빙 돈다(orbit). 물이 찼을 때 오염된 운석을 주인공에게 떨어뜨린다. 호수 둘레에 바퀴가 있고, 돌리면:
//   배가 그 바퀴 쪽(window 안)에 있었다 → 맞힘: 물이 배 한 칸만큼 남을 때까지 빠지고 배는 그 자리 바닥에 걸린다(dry, 딜 타이밍)
//   배가 먼 쪽에 있었다 → 헛돎: 물이 조금만 빠지고(배는 떠서 계속 돈다) 곧 다시 찬다. 바퀴는 부서지고 마을 사람은 그대로 기어 나온다
//   어느 쪽이든 돌린 바퀴는 부서지고, 물이 다 차면 다 부서졌을 때 가장 오래된 것이 고쳐진다(돌고 돈다)
//   fill: 물이 가운데부터 차오른다. 물 안의 주인공·소환수는 밀려나고(피해 없음), 몬스터는 빠져 죽는다. 물이 배에 닿으면 배가 다시 떠서 돈다
// 물은 반지름 하나(r)로: 호수 칸 중 가운데에서 r 안의 칸만 물(막힘 2), 나머지는 마른 바닥
// 체력 절반 아래(결전만): 운석 둘(하나는 둘레), 기어 나오는 마을 사람이 늘고, 배가 빨라지며 물이 찰 때마다 도는 쪽을 바꾼다
// 같은 장치를 작게(POND): 호숫가 4구역 섬 나루의 가운데 섬 웅덩이에 사공(plague_boatman). 쓰러뜨려야 그 섬의 나룻배가 풀린다
import { face, friends, hitOf, hurt, rand } from './core';
import { spawnNear } from './gimmicks';
import { DT, HIT, type Chest, type Entity, type World } from './rules';

export const FERRYMAN = {
  center: 24, full: 12, low: 0.75, orbit: 6, // 호수 가운데(m), 물이 찼을 때·빠졌을 때 반지름, 배가 도는 반지름(나루 끝 9m에 닿지 않게)
  lap: 20, lapHalf: 14, window: 0.9, missTo: 2.2, // 한 바퀴(초), 바퀴 쪽으로 쳐 주는 각(라디안, 양쪽), 헛돌면 배 바깥으로 남는 물(m)
  drain: 3, dry: 8, fill: 8, missFill: 3, // 물이 빠지는·바닥에 걸린·다시 차는 시간(초), 헛돈 뒤 다시 차는 시간
  comet: 3, cometHalf: 2.4, cometDelay: 1.3, cometR: 1.8, cometMult: 1.3, reach: 99, // 오염된 운석: 간격(절반 아래), 예고, 반지름, 피해 배율, 주인공이 가운데에서 이만큼 안일 때만
  crawl: 3, crawlHalf: 5, // 물이 빠질 때 기어 나오는 마을 사람
  swingEvery: 2.6, windup: 0.75, sweepMult: 1.3, thrustMult: 1.5, // 딜 타이밍의 삿대 기술
  wheelOut: 14, wheelSide: 2, // 바퀴 자리: 나루 축을 따라 가운데에서(칸), 나루 옆으로(칸)
  hp: 0.6, // 체력 배율: 딜 타이밍 5~6번에 쓰러지게(봇 probe — 기사·레벨 50·4단계 옵션 없음)
};
// 4구역 웅덩이: 같은 규칙을 작게. 바퀴 둘(대각선 맞은편), 반 바퀴씩 번갈아 노리면 된다
export const POND = { ...FERRYMAN, full: 4.5, low: 0.6, orbit: 2.4, lap: 12, lapHalf: 12, window: 1.0, missTo: 1.3, drain: 2, dry: 6, fill: 4, missFill: 2, comet: 3.6, cometHalf: 3.6, cometMult: 1.1, reach: 13, crawl: 1, crawlHalf: 1, wheelR: 6.2, hp: 0.9 };
type Cfg = typeof FERRYMAN;
export const cfgOf = (fm: FerrymanState): Cfg => (fm.mini ? POND : FERRYMAN);
// 웅덩이 바퀴 칸(가운데 (cx, cz) m): 북동·남서 대각선
export const pondWheels = (cx: number, cz: number): [number, number][] => [Math.PI * 0.75, Math.PI * 1.75].map((a) => [Math.floor(cx + Math.sin(a) * POND.wheelR), Math.floor(cz + Math.cos(a) * POND.wheelR)]);

// wheels: 바퀴(상자 id 차례)마다 0 = 멀쩡, n = n번째로 부서짐. broke = 지금까지 부순 수. docks: 바퀴마다 가운데에서 본 각
// ang: 배의 각(sin = x, cos = z), spin: 도는 쪽(±1). hit: 이번 물 빼기가 배를 바닥에 걸었나. to: 이번에 물이 빠질 반지름, total: 이번 단계 길이
export type FerrymanState = { mini: boolean; cx: number; cz: number; phase: 'full' | 'drain' | 'dry' | 'fill'; t: number; total: number; r: number; to: number; hit: boolean; ang: number; spin: 1 | -1; comet: number; swing: number; move: 0 | 1; wheels: number[]; ids: number[]; docks: number[]; broke: number; lake: number[]; crawl: number };
const DOCKS: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 북·동·남·서
const half = (e: Entity) => e.kind === 'boss' && e.hp <= e.maxHp / 2;
const fromC = (fm: FerrymanState, x: number, z: number) => Math.hypot(x - fm.cx, z - fm.cz);
export const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const isRiver = (e: Entity) => e.skin === 'plague_ferryman' || e.skin === 'plague_boatman';
// 배가 바닥에 걸려 있나(맞힌 물 빼기부터 물이 다시 배에 닿을 때까지)
export const aground = (fm: FerrymanState) => fm.hit && (fm.phase === 'drain' || fm.phase === 'dry' || (fm.phase === 'fill' && fm.r < cfgOf(fm).orbit + 0.4));
// 바퀴 k를 지금 돌리면 배를 바닥에 거나
export const wheelHits = (fm: FerrymanState, k: number) => gap(fm.ang, fm.docks[k]) <= cfgOf(fm).window;

// 결전 준비(처음 움직일 때 한 번): 호수 칸 목록, 바퀴 상자. 결전장은 나루마다, 웅덩이는 대각선 둘
function setup(w: World, e: Entity): FerrymanState {
  const g = w.grid;
  const mini = e.skin === 'plague_boatman';
  const c = mini ? POND : FERRYMAN;
  const [cx, cz] = mini ? [e.x, e.z] : [FERRYMAN.center, FERRYMAN.center];
  const lake: number[] = [];
  const home = Math.floor(cz) * g.w + Math.floor(cx);
  for (let i = 0; i < g.w * g.h; i++) if ((g.blocked[i] === 2 || i === home) && Math.hypot((i % g.w) + 0.5 - cx, Math.floor(i / g.w) + 0.5 - cz) <= c.full + 0.6) lake.push(i);
  const spots: [number, number][] = mini ? pondWheels(cx, cz) : DOCKS.map(([dx, dz]) => [Math.floor(cx + dx * c.wheelOut - dz * c.wheelSide), Math.floor(cz + dz * c.wheelOut + dx * c.wheelSide)]);
  const ids: number[] = [];
  for (const [x, z] of spots) {
    const ch: Chest = { id: w.chests.length, x, z, open: false, kind: 'wheel' };
    w.chests.push(ch);
    g.blocked[z * g.w + x] = 1;
    ids.push(ch.id);
  }
  const docks = spots.map(([x, z]) => Math.atan2(x + 0.5 - cx, z + 0.5 - cz));
  const fm: FerrymanState = { mini, cx, cz, phase: 'full', t: 0, total: 1, r: c.full, to: c.low, hit: false, ang: Math.PI, spin: 1, comet: c.comet, swing: c.swingEvery * 0.6, move: 0, wheels: spots.map(() => 0), ids, docks, broke: 0, lake, crawl: 0 };
  flood(w, fm);
  return fm;
}

// 물 반지름을 칸에 적는다. 딜 타이밍엔 배 둘레 물웅덩이까지 걷는다(배가 바닥에 얹혔다 — 남은 물은 그림으로만)
function flood(w: World, fm: FerrymanState) {
  const g = w.grid;
  for (const i of fm.lake) g.blocked[i] = fm.phase !== 'dry' && fromC(fm, (i % g.w) + 0.5, Math.floor(i / g.w) + 0.5) < fm.r ? 2 : 0;
}

// 바퀴를 눌렀다(touchChest): 물이 다 찼고 멀쩡한 바퀴면 물을 뺀다. 배가 그 쪽에 있으면 바닥에 걸리고, 아니면 조금만 빠진다
export function turnLakeWheel(w: World, ch: Chest) {
  const fm = w.fm;
  const k = fm ? fm.ids.indexOf(ch.id) : -1;
  if (!fm || k < 0 || fm.phase !== 'full' || fm.wheels[k]) return;
  const c = cfgOf(fm);
  fm.wheels[k] = ++fm.broke;
  const b = w.entities.find((e) => isRiver(e) && e.state !== 'dead');
  const hit = wheelHits(fm, k);
  Object.assign(fm, { phase: 'drain', t: c.drain, total: c.drain, hit, to: hit ? c.low : c.orbit + c.missTo, crawl: b && half(b) ? c.crawlHalf : c.crawl });
  if (!hit && b) w.combos.push({ id: w.nextItem++, x: b.x, z: b.z, kind: 'ward', age: 0 }); // 배가 먼 쪽 깊은 물에 떠 있다 — 헛돌았다
}

// 결전 준비: 체력 배율, 호수·바퀴, 배 위 자리(북쪽에서 시작). 처음 움직일 때 — 결전장 첫 연출(sim이 서 있다)은 들어설 때 미리 불러 배를 띄워 둔다
export function readyFerryman(w: World, e: Entity): FerrymanState {
  if (w.fm) return w.fm;
  e.hp = e.maxHp = Math.round(e.maxHp * (e.skin === 'plague_boatman' ? POND.hp : FERRYMAN.hp));
  const fm = (w.fm = setup(w, e));
  const c = cfgOf(fm);
  [e.x, e.z] = [fm.cx + Math.sin(fm.ang) * c.orbit, fm.cz + Math.cos(fm.ang) * c.orbit];
  e.facing = Math.atan2(Math.cos(fm.ang) * fm.spin, -Math.sin(fm.ang) * fm.spin);
  return fm;
}

export function ferryman(w: World, e: Entity, t: Entity | null): boolean {
  const fm = readyFerryman(w, e);
  const c = cfgOf(fm);
  const hero = w.entities[0];
  if (e.state === 'dead') return true;
  if (!aground(fm)) fm.ang += (fm.spin * Math.PI * 2 * DT) / (half(e) ? c.lapHalf : c.lap); // 떠 있는 동안 빙 돈다
  [e.x, e.z] = [fm.cx + Math.sin(fm.ang) * c.orbit, fm.cz + Math.cos(fm.ang) * c.orbit];
  Object.assign(e, { path: [], state: 'idle', attackT: 0 });
  const near = hero.state !== 'dead' && fromC(fm, hero.x, hero.z) <= c.reach;
  if (!t && near) [e.target, t] = [0, hero]; // 결전장(웅덩이 둘레) 어디서든 주인공을 노린다
  if (!aground(fm) && e.phase !== 'windup') e.facing = Math.atan2(Math.cos(fm.ang) * fm.spin, -Math.sin(fm.ang) * fm.spin); // 뱃머리는 가는 쪽
  tide(w, fm, e);
  if (!t) return true;
  if (fm.phase === 'dry') {
    if (e.phase === 'windup') {
      if ((e.phaseT -= DT) <= 0) strike(w, e, fm.move);
    } else if ((fm.swing -= DT) <= 0 && Math.hypot(t.x - e.x, t.z - e.z) <= 5) {
      fm.swing = c.swingEvery;
      fm.move = fm.move ? 0 : 1;
      skill(w, e, t, fm.move);
    }
    return true;
  }
  e.phase = 'none';
  if (near && (fm.comet -= DT) <= 0) {
    fm.comet = half(e) ? c.cometHalf : c.comet;
    const spots: [number, number][] = [[t.x, t.z]];
    if (half(e)) spots.push([t.x + (rand(w) - 0.5) * 6, t.z + (rand(w) - 0.5) * 6]);
    for (const [x, z] of spots) w.zones.push({ id: w.nextItem++, x, z, r: c.cometR, t: c.cometDelay, total: c.cometDelay, dmg: hitOf(w, e, c.cometMult, HIT.tell), owner: -1, kind: 'plague' });
  }
  return true;
}

// 물: 단계마다 반지름을 옮기고 칸에 적는다. 빠지는 동안 마을 사람이 기어 나오고, 차오르는 동안 밀어내고 빠뜨린다
function tide(w: World, fm: FerrymanState, boss: Entity) {
  if (fm.phase === 'full') return;
  fm.t -= DT;
  const c = cfgOf(fm);
  const { full } = c;
  const k = Math.max(0, fm.t / fm.total);
  if (fm.phase === 'drain') {
    fm.r = fm.to + (full - fm.to) * k;
    if (fm.crawl > 0 && fm.t <= (fm.total * (fm.crawl - 1)) / (fm.crawl + 1)) {
      fm.crawl--; // 빠지는 동안 고르게 하나씩
      spawnNear(w, 'minion', fm.cx, fm.cz, fm.r + 0.8 + rand(w) * Math.max(0.3, full - 1.5 - fm.r));
    }
  } else if (fm.phase === 'fill') fm.r = fm.to + (full - fm.to) * Math.min(1, 1 - k);
  flood(w, fm);
  if (fm.phase === 'fill') {
    const g = w.grid;
    const onBed = (x: number, z: number) => fm.lake.includes(Math.floor(z) * g.w + Math.floor(x));
    for (const f of friends(w)) {
      const d = fromC(fm, f.x, f.z);
      if (d >= fm.r + 0.35 || !onBed(f.x, f.z)) continue;
      const s = (fm.r + 0.4) / Math.max(0.01, d);
      [f.x, f.z] = [fm.cx + (f.x - fm.cx) * s, fm.cz + (f.z - fm.cz) * s];
      f.path = [];
    }
    for (const m of w.entities) if (m.kind !== 'hero' && m !== boss && m.id >= 0 && m.state !== 'dead' && onBed(m.x, m.z) && fromC(fm, m.x, m.z) < fm.r) Object.assign(m, { hp: 0, state: 'dead', path: [], target: null, pooled: true }); // 빠져 죽는다(경험치·드롭 없음)
  }
  if (fm.t > 0) return;
  if (fm.phase === 'drain' && fm.hit) Object.assign(fm, { phase: 'dry', t: c.dry, total: c.dry, r: fm.to, swing: c.swingEvery * 0.5 });
  else if (fm.phase === 'drain') Object.assign(fm, { phase: 'fill', t: c.missFill, total: c.missFill, r: fm.to }); // 헛돌았다: 바로 다시 찬다
  else if (fm.phase === 'dry') Object.assign(fm, { phase: 'fill', t: c.fill, total: c.fill });
  else {
    Object.assign(fm, { phase: 'full', r: full, comet: c.comet * 0.5, hit: false });
    if (half(boss)) fm.spin = fm.spin > 0 ? -1 : 1; // 절반 아래: 물이 찰 때마다 도는 쪽을 바꾼다
    if (fm.wheels.every((n) => n > 0)) {
      const oldest = fm.wheels.indexOf(Math.min(...fm.wheels));
      fm.wheels[oldest] = 0; // 다 부서졌으면 가장 오래된 것을 고친다
    }
  }
  flood(w, fm);
}

// 삿대 기술 예고(바닥에 'warn' 구역만 — 피해는 strike): 0 = 휘두르기(앞쪽 부채꼴), 1 = 찌르기(앞으로 긴 줄)
function skill(w: World, e: Entity, t: Entity, kind: 0 | 1) {
  face(e, t);
  const c = w.fm ? cfgOf(w.fm) : FERRYMAN;
  const [ux, uz] = [Math.sin(e.facing), Math.cos(e.facing)];
  Object.assign(e, { phase: 'windup', phaseT: c.windup, state: 'idle', attackT: 0, path: [] });
  const warn = (x: number, z: number, r: number) => w.zones.push({ id: w.nextItem++, x, z, r, t: c.windup, total: c.windup, dmg: 0, owner: -1, kind: 'warn' });
  if (kind === 0) for (const a of [-0.9, 0, 0.9]) warn(e.x + Math.sin(e.facing + a) * 1.9, e.z + Math.cos(e.facing + a) * 1.9, 1.1);
  else for (const d of [1.4, 2.6, 3.8]) warn(e.x + ux * d, e.z + uz * d, 0.6);
}

function strike(w: World, e: Entity, kind: 0 | 1) {
  e.phase = 'none';
  const c = w.fm ? cfgOf(w.fm) : FERRYMAN;
  const [ux, uz] = [Math.sin(e.facing), Math.cos(e.facing)];
  w.blasts.push({ id: w.nextItem++, x: e.x + ux * 1.5, z: e.z + uz * 1.5, age: 0, kind: 'slash' });
  for (const f of friends(w)) {
    const [dx, dz] = [f.x - e.x, f.z - e.z];
    const along = dx * ux + dz * uz, side = Math.abs(dx * uz - dz * ux);
    const hit = kind === 0 ? Math.hypot(dx, dz) <= 3.1 && along >= Math.hypot(dx, dz) * Math.cos(1.35) : along >= 0 && along <= 4.4 && side <= 0.8;
    if (hit) hurt(w, f, hitOf(w, e, kind === 0 ? c.sweepMult : c.thrustMult, HIT.big), e);
  }
}
