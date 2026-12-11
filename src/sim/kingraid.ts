// 3막 마지막 레이드 보스 「국왕」(사용자 2026-12-02). three.js·Math.random 금지. 그림은 render/kingmodel.ts(3D) · raidfx.ts kingLive.
// 성문 밖 들판에서 따라잡은 행렬 한가운데서 국왕이 변한다(flight.ts crown). 상반신으로 기며 망토를 끄는 거인, 팔이 길어 채찍처럼 휘두른다.
// 공격은 모두 바닥 예고가 있지만 아주 짧고 빠르다(설계: 사용자 — 넓고 재빠르다):
//   가로 채찍 — 앞쪽 큰 부채꼴, 세로 채찍 — 머리 위에서 앞으로 길게 내리꽂는 띠, 불꽃놀이 — 주인공 둘레 다섯 군데 원,
//   광폭화 — 체력이 frenzy.at 아래면 몇 초 동안 주먹으로 앞 땅을 마구잡이로 내리친다(작은 원이 빠르게 잇따른다).
// 팔이 길어 채찍은 몸 가까이(r0 안)를 치지 못한다 — 몸에 붙으면 약하다. 약점은 가슴팍: 앞쪽 chest 안에서 친 것만 제 피해, 팔·등은 limb만큼.
// 몸 가까이에서 roar.take(최대 체력 몫)만큼 맞으면 울부짖는 충격파: 피해는 없지만 둘레의 주인공을 밀쳐내고 느리게 만들고, 소환물은 모두 죽는다.
import { face, friends, hitOf, hurt, rand } from './core';
import { walkable } from './path';
import { DT, type Entity, type World } from './rules';
import { loop2King, pickRoyal2, royal2, royal2Done, tickRoyal2 } from './kingraid2';
import { kingSpared } from './kinglight';
import { heartOf, KPLAGUE, kingKneeling, kingShelled, pickPlague, plagueDone, plagueKingdom } from './kingplague';

export const ROYAL = {
  hp: 7, // 기존 보스 체력의 배수(SKINS raid_king)
  body: 1.4, // 몸 반지름(m): 이만큼 더 멀리서도 닿는다(core canHit)
  turn: 2.4, // 돌아서는 빠르기(rad/s) — 겨누는 동안은 돌지 않는다
  speed: 1.6, // 기어가는 빠르기(m/s)
  keep: 6.5, // 주인공이 이보다 멀면 기어 다가간다
  chest: { r: 3.6, half: 0.95 }, // 가슴팍: 앞 ±half(rad), 몸 가운데서 r m 안에서 친 것
  limb: 0.35, // 팔·등에 맞으면 들어가는 몫
  rest: 0.75, // 기술 사이 쉬는 초
  sweep: { wind: 0.45, rec: 0.75, r0: 2.6, r1: 8.6, half: 1.25, hit: 0.32 }, // 가로 채찍: 앞쪽 부채꼴(몸 가까이 r0 안은 안 닿는다)
  slam: { wind: 0.55, rec: 0.9, from: 2.6, to: 10, w: 1.2, hit: 0.4 }, // 세로 채찍: 겨눈 쪽으로 from~to m, 너비 2w
  fire: { cast: 0.6, n: 5, gap: 0.22, fly: 1.0, r: 1.8, spread: 3.2, hit: 0.2, rec: 0.7, far: 7 }, // 불꽃놀이: 하나는 주인공 자리, 넷은 둘레 spread m. 멀리(far 넘게) 있으면 더 자주
  frenzy: { at: 0.35, every: 13, len: 4, beat: 0.26, warn: 0.32, r: 1.7, r0: 2.2, r1: 7.5, aim: 0.5, hit: 0.2 }, // 광폭화: beat초마다 주먹 하나(warn초 뒤 떨어진다), aim 확률로 주인공 자리
  // 울부짖음: 가까이서 최대 체력의 take만큼 맞으면 → wind초 동안 숨을 들이켜고(바닥에 r m 고리) → r m 안을 push m까지 slide초에 걸쳐 날려 보내고 slow초 동안 speed배
  // (사용자 2026-12-02: 갑자기 밀려난 느낌이었다 — 들이켜는 몸짓을 길게, 밀려나는 것은 순간이동이 아니라 미끄러지듯)
  roar: { take: 0.06, near: 4.5, wind: 0.75, r: 6, push: 7.5, slide: 0.4, slow: 3, speed: 0.55 },
};

export type KingPhase = 'idle' | 'sweepWind' | 'sweepRec' | 'slamWind' | 'slamRec' | 'fire' | 'fireRec' | 'frenzy' | 'roar' | 'tide' | 'shell'; // tide = 2회차 공통 패턴(kingraid2.ts) // shell = 역병 2단계 호수의 심장: 제 몸을 끌어안으며 막을 두른다(kingplague.ts)
export type Mark = { x: number; z: number; t: number; side?: 0 | 1 }; // 떨어지기까지 남은 초(주먹은 어느 손인지)
export type KingState = {
  phase: KingPhase;
  t: number;
  rest: number;
  dir: [number, number]; // 세로 채찍 방향(겨눌 때 굳힌다)
  took: number; // 지난 울부짖음 뒤 몸 가까이에서 받은 피해
  frenzied: boolean; // 광폭화 문턱을 넘었다
  frenzyCd: number;
  beat: number; // 광폭화 다음 주먹까지(초)
  beats: number;
  shells: Mark[]; // 날아가는 불꽃
  pounds: Mark[]; // 떨어질 주먹
  slowT: number; // 주인공 느려짐 남은 초
  hits: number; // 맞은 횟수(그림: 번쩍임·움찔 — render/kingmodel.ts)
  weak: number; // 그중 제 피해로 들어간 것(가슴팍·무릎 꿇은 동안)
  push: { dx: number; dz: number; v: number; v0: number } | null; // 울부짖음에 날려 가는 주인공(방향, 지금 빠르기 m/s — 줄어들다 멈춘다)
  events: ('sweep' | 'slam' | 'launch' | 'boom' | 'pound' | 'inhale' | 'roar' | 'frenzy' | 'tide' | 'split' | 'unbound' | 'cut' | 'seep' | 'seepWarn' | 'shadeSwipe' | 'lake' | 'shell' | 'heart' | 'blocked' | 'heartCue' | 'heartBreak' | 'kneel' | 'stand' | 'heartSink')[]; // lake~heartSink = 역병 2단계(kingplague.ts) // split~shadeSwipe = 빛 2단계(kinglight.ts) // inhale = 울부짖기 전 숨을 들이켠다
};
const states = new WeakMap<World, KingState>();
export const kingState = (w: World) => states.get(w) ?? null;
function stateOf(w: World): KingState {
  let s = states.get(w);
  if (!s) states.set(w, (s = { phase: 'idle', t: 0, rest: 1.2, dir: [0, 1], took: 0, frenzied: false, frenzyCd: 0, beat: 0, beats: 0, shells: [], pounds: [], slowT: 0, hits: 0, weak: 0, push: null, events: [] }));
  return s;
}
// 국왕이 쓰러졌다: 틱이 멈추니 쓰던 기술(날아가던 불꽃·주먹·해일)과 주인공에게 건 것(느려짐·날림)을 모두 거둔다 — 안 그러면 엔딩 내내 얼어붙은 채 남는다
export function calmKing(w: World) {
  const [s, two] = [states.get(w), royal2(w)];
  if (s) Object.assign(s, { shells: [], pounds: [], slowT: 0, push: null });
  if (two) two.tides = [];
}
const to = (s: KingState, phase: KingPhase) => Object.assign(s, { phase, t: 0 });
// 주인공이 울부짖음에 맞아 느려진 배율(core moveSpeed)
export const royalSlow = (w: World) => ((states.get(w)?.slowT ?? 0) > 0 ? ROYAL.roar.speed : 1);
// e에서 본 (x, z)의 거리와 앞에서 벗어난 각(rad)
function rel(e: Entity, x: number, z: number) {
  const [dx, dz] = [x - e.x, z - e.z];
  return { d: Math.hypot(dx, dz), off: Math.abs(Math.atan2(dx * Math.cos(e.facing) - dz * Math.sin(e.facing), dx * Math.sin(e.facing) + dz * Math.cos(e.facing))) };
}
const smite = (w: World, e: Entity, hit: number, inside: (f: Entity) => boolean) => {
  for (const f of friends(w)) if (inside(f)) hurt(w, f, hitOf(w, e, 2, hit), e); // 구르는 중이면 hurt가 막는다
};
function turnTo(e: Entity, x: number, z: number) {
  let d = Math.atan2(x - e.x, z - e.z) - e.facing;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  e.facing += Math.max(-ROYAL.turn * DT, Math.min(ROYAL.turn * DT, d));
}

// world.ts act에서 부른다. 늘 true(평소 쫓기·근접 공격은 쓰지 않는다 — 기어가기도 여기서)
export function royal(w: World, e: Entity): boolean {
  const s = stateOf(w);
  const hero = w.entities[0];
  s.t += DT;
  s.slowT = Math.max(0, s.slowT - DT);
  s.frenzyCd = Math.max(0, s.frenzyCd - DT);
  Object.assign(e, { path: [], state: 'idle' });
  if (s.push) {
    // 날려 가는 주인공: 처음 빠르기에서 slide초 동안 고르게 줄어 멈춘다(벽 앞에선 멈춘다)
    const p = s.push;
    const [nx, nz] = [hero.x + p.dx * p.v * DT, hero.z + p.dz * p.v * DT];
    if (walkable(w.grid, Math.floor(nx), Math.floor(nz))) Object.assign(hero, { x: nx, z: nz, path: [] });
    p.v -= (DT / ROYAL.roar.slide) * p.v0;
    if (p.v <= 0) s.push = null;
  }
  // 날아가는 불꽃·떨어지는 주먹
  for (const m of s.shells) if ((m.t -= DT) <= 0) s.events.push('boom'), smite(w, e, ROYAL.fire.hit, (f) => Math.hypot(f.x - m.x, f.z - m.z) <= ROYAL.fire.r);
  for (const m of s.pounds) if ((m.t -= DT) <= 0) s.events.push('pound'), smite(w, e, ROYAL.frenzy.hit, (f) => Math.hypot(f.x - m.x, f.z - m.z) <= ROYAL.frenzy.r);
  s.shells = s.shells.filter((m) => m.t > 0);
  s.pounds = s.pounds.filter((m) => m.t > 0);
  if (loop2King(w)) tickRoyal2(w, e, s); // 2회차: 검은 해일·2단계
  if (e.state === 'dead') return true; // 빛 2단계: 왕의 역병이 쓰러져 방금 무너졌다
  if (kingSpared(w) || kingKneeling(w)) return to(s, 'idle'), (e.state = 'idle'), true; // 빛 2단계: 무릎 꿇고 몸부림친다 / 역병 2단계: 심장이 깨져 무릎 꿇었다(움직이지도 치지도 않는다)
  const alive = hero.state !== 'dead';
  const R = ROYAL;
  switch (s.phase) {
    case 'sweepWind':
      if (s.t >= R.sweep.wind) {
        s.events.push('sweep');
        smite(w, e, R.sweep.hit, (f) => { const r = rel(e, f.x, f.z); return r.d >= R.sweep.r0 && r.d <= R.sweep.r1 && r.off <= R.sweep.half; });
        to(s, 'sweepRec');
      }
      return true;
    case 'slamWind':
      if (s.t >= R.slam.wind) {
        s.events.push('slam');
        smite(w, e, R.slam.hit, (f) => { const [dx, dz] = [f.x - e.x, f.z - e.z], along = dx * s.dir[0] + dz * s.dir[1]; return along >= R.slam.from && along <= R.slam.to && Math.abs(dx * s.dir[1] - dz * s.dir[0]) <= R.slam.w + 0.3; });
        to(s, 'slamRec');
      }
      return true;
    case 'fire':
      if (alive) turnTo(e, hero.x, hero.z);
      if (s.t >= R.fire.cast) {
        s.events.push('launch');
        for (let i = 0; i < R.fire.n; i++) {
          const a = rand(w) * Math.PI * 2, r = i ? R.fire.spread * (0.6 + rand(w) * 0.5) : 0;
          s.shells.push({ x: hero.x + Math.cos(a) * r, z: hero.z + Math.sin(a) * r, t: R.fire.fly + i * R.fire.gap });
        }
        to(s, 'fireRec');
      }
      return true;
    case 'frenzy':
      if ((s.beat -= DT) <= 0 && s.t < R.frenzy.len) {
        s.beat = R.frenzy.beat;
        const side = (s.beats++ % 2) as 0 | 1;
        const aim = alive && rand(w) < R.frenzy.aim && rel(e, hero.x, hero.z).d <= R.frenzy.r1 + 1;
        const a = e.facing + (side ? -1 : 1) * (0.15 + rand(w) * 1.2), r = R.frenzy.r0 + rand(w) * (R.frenzy.r1 - R.frenzy.r0);
        s.pounds.push(aim ? { x: hero.x, z: hero.z, t: R.frenzy.warn, side } : { x: e.x + Math.sin(a) * r, z: e.z + Math.cos(a) * r, t: R.frenzy.warn, side });
      }
      if (s.t >= R.frenzy.len + R.frenzy.warn) to(s, 'idle'), (s.rest = R.rest * 1.6), (s.frenzyCd = R.frenzy.every);
      return true;
    case 'roar':
      if (s.t >= R.roar.wind) {
        s.events.push('roar');
        s.took = 0;
        for (const f of friends(w)) {
          const r = rel(e, f.x, f.z);
          if (r.d > R.roar.r) continue;
          if (f === hero) {
            const v0 = (2 * Math.max(0, R.roar.push - r.d)) / R.roar.slide; // 고르게 줄면 slide초에 push − d m
            [s.push, s.slowT] = [{ dx: (hero.x - e.x) / (r.d || 1), dz: (hero.z - e.z) / (r.d || 1), v: v0, v0 }, R.roar.slow];
            Object.assign(hero, { path: [], state: 'idle', attackT: 0, phase: 'none' }); // 하던 휘두르기가 끊긴다
          }
          else Object.assign(f, { life: 0, hp: 0, state: 'dead' }); // 소환물은 모두 죽는다
        }
        to(s, 'idle'), (s.rest = R.rest);
      }
      return true;
    case 'tide':
      if (alive) turnTo(e, hero.x, hero.z);
      if (royal2Done(s.t)) to(s, 'idle'), (s.rest = R.rest);
      return true;
    case 'shell':
      if (alive) turnTo(e, hero.x, hero.z);
      if (plagueDone(s.t)) to(s, 'idle'), (s.rest = R.rest);
      return true;
    case 'sweepRec':
    case 'slamRec':
    case 'fireRec':
      if (s.t >= (s.phase === 'sweepRec' ? R.sweep.rec : s.phase === 'slamRec' ? R.slam.rec : R.fire.rec)) to(s, 'idle'), (s.rest = R.rest);
      return true;
  }
  if (!alive) return true;
  if (s.took >= R.roar.take * e.maxHp) return to(s, 'roar'), s.events.push('inhale'), true; // 몸에 붙어 때리던 것들을 떨쳐낸다
  if (!s.frenzied && e.hp <= e.maxHp * R.frenzy.at) s.frenzied = true;
  const r = rel(e, hero.x, hero.z);
  turnTo(e, hero.x, hero.z);
  if (r.d > R.keep) step(w, e, hero);
  if ((s.rest -= DT) > 0) return true;
  if (s.frenzied && !s.frenzyCd) return Object.assign(s, { beat: 0, beats: 0 }), to(s, 'frenzy'), s.events.push('frenzy'), true;
  const shell = loop2King(w) ? pickPlague(w, e, royal2(w)!) : null; // 역병 2단계: 호수의 심장
  if (shell) return to(s, shell), (s.took = 0), s.events.push(shell), true;
  const two = loop2King(w) && !heartOf(w) ? pickRoyal2(w, e) : null; // 심장이 있는 동안엔 새 해일도 없다
  if (two) return to(s, two), s.events.push(two), true;
  const k = rand(w);
  if (r.d > R.fire.far ? k < 0.55 : k < 0.2) return to(s, 'fire'), true;
  if (r.d > R.slam.to) return true; // 너무 멀다: 기어 다가간다
  if (r.off > 0.6) return true; // 아직 돌아서는 중
  if (k < 0.6) return face(e, hero), to(s, 'sweepWind'), true;
  s.dir = [(hero.x - e.x) / (r.d || 1), (hero.z - e.z) / (r.d || 1)];
  return face(e, hero), to(s, 'slamWind'), true;
}
function step(w: World, e: Entity, t: Entity) {
  const d = Math.hypot(t.x - e.x, t.z - e.z) || 1;
  const [nx, nz] = [e.x + ((t.x - e.x) / d) * ROYAL.speed * DT, e.z + ((t.z - e.z) / d) * ROYAL.speed * DT];
  if (walkable(w.grid, Math.floor(nx), Math.floor(nz))) Object.assign(e, { x: nx, z: nz, state: 'move' });
}

// core.ts hurt에서 부른다: 가슴팍(앞쪽 가까이)에서 친 것만 제 피해, 팔·등은 limb만큼. 몸 가까이에서 받은 피해는 울부짖음으로 쌓인다
export function kingTake(w: World, e: Entity, raw: number, from: Entity | undefined): number {
  const s = stateOf(w);
  const src = from ?? w.entities[0];
  if (src.skin === 'lake_heart') return raw; // 호수의 심장이 깨진 몫: 그대로
  const shelled = kingShelled(w);
  if (kingSpared(w) || shelled) {
    if (src.kind === 'hero' && !w.combos.some((c) => c.kind === 'ward' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'ward', age: 0 }); // 그는 아직 사람이다 / 검은 막
    const K = shelled && src.kind === 'hero' ? plagueKingdom(w) : null;
    if (K) s.events.push('blocked'), ++K.blocked === 3 && s.events.push('heartCue'); // 세 번째 막힘: 심장 쪽 표식이 크게 고동친다
    return 0;
  }
  if (kingKneeling(w)) {
    if (src.kind === 'hero' && !w.combos.some((c) => c.kind === 'stunned' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'stunned', age: 0 });
    s.hits++, s.weak++;
    return Math.round(raw * KPLAGUE.heart.take); // 무릎 꿇은 거인은 앞뒤가 없다(울부짖음도 쌓이지 않는다)
  }
  const r = rel(e, src.x, src.z);
  const chest = r.d <= ROYAL.chest.r && r.off <= ROYAL.chest.half;
  const hero = src.kind === 'hero';
  if (hero && !w.combos.some((c) => c.kind === (chest ? 'stunned' : 'ward') && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: chest ? 'stunned' : 'ward', age: 0 }); // "약점!" / 막힘
  const dmg = chest ? raw : Math.max(1, Math.round(raw * ROYAL.limb));
  s.hits++, chest && s.weak++;
  if (r.d <= ROYAL.roar.near && s.phase !== 'roar') s.took += dmg;
  return dmg;
}
