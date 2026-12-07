// 2회차 국왕 빛 2단계(설계 §5-2): 체력 50%에서 하늘의 금빛 실이 국왕을 꿰뚫고, 등에서 검은 거인 그림자 「왕의 역병」(king_plague)이 뜯겨 나온다.
// - 국왕은 무릎 꿇고 몸부림친다(움직이지도 치지도 않는다). 때려도 피해가 없다("그는 아직 사람이다").
// - 왕의 역병: 빠르고 날아다닌다(벽을 무시). 손아귀·검은 해일을 맡고(kingraid2.ts — 그 자리에서), 가까우면 할퀸다.
// - seep.every초마다 국왕에게 다시 스며들려 한다: 둘 사이에 검은 줄(link, king_arm 숨은 적)이 warn초 걸린다.
//   그 줄을 때려 끊으면 왕의 역병이 stun초 멈추고, 못 끊으면 스며들어 체력을 heal만큼 되찾는다.
// - 근위대장(사람으로 돌아온 — 빛 루트)이 국왕 곁을 지킨다: 왕의 역병이 가까이 오면 벤다.
// - 왕의 역병이 쓰러지면 국왕도 끝난다(그 자리에서 쓰러지는 것으로 친다 — 보상은 국왕이 준다). 엔딩 그림은 6단계.
// three.js·Math.random 금지.
import { dist, hitOf, hurt } from './core';
import { DT, type Entity, type World } from './rules';
import { spawnNear } from './gimmicks';
import { pickRoyal2, royal2, type Royal2 } from './kingraid2';
import { kingState, type KingState } from './kingraid';

export const KLIGHT = {
  at: 0.5, // 국왕 체력이 이만큼 아래로 내려가면
  split: 1.8, // 뜯겨 나오는 장면(초): 이 동안 왕의 역병은 움직이지 않는다
  hp: 0.5, // 왕의 역병 체력 = 국왕 최대 체력 × hp
  speed: 4.2, // 나는 빠르기(m/s, 주인공 4)
  keep: 3.2, // 주인공과 이만큼 떨어져 맴돈다
  fly: 1.3, // 떠 있는 높이(그림)
  rest: 1.2, // 기술 사이
  swipe: { r: 2.6, wind: 0.45, hit: 0.22, cd: 2.4 }, // 할퀴기: 앞 r m 안
  seep: { first: 8, every: 10, warn: 2.6, heal: 0.15, link: 0.025, stun: 2.5, gap: 4 }, // link = 줄 체력(왕의 역병 최대 체력 몫)
  guard: { side: 1.8, reach: 2.4, every: 1.1, hit: 0.012 }, // 근위대장: 국왕 곁(주인공 쪽) side m, 왕의 역병이 reach 안이면 every초마다 그 최대 체력 × hit
};

export type LightKing = {
  t: number; // 뜯겨 나온 뒤(초)
  shade: number; // 왕의 역병 id
  seepCd: number;
  link: number | null; // 스며드는 줄(숨은 적) id
  linkT: number;
  swipeT: number; // 할퀴기 겨누는 중(남은 초, 0 = 아님)
  swipeCd: number;
  rest: number;
  guard: { x: number; z: number; face: number; cd: number; swings: number };
  free: boolean; // 왕의 역병이 쓰러졌다
};
const lightOf = (two: Royal2 | null) => (two as (Royal2 & { light?: LightKing }) | null)?.light ?? null;
export const lightKing = (w: World) => lightOf(royal2(w));
// 국왕이 무릎 꿇은 동안(뜯겨 나온 뒤 ~ 왕의 역병이 쓰러질 때까지): 때려도 피해가 없다
export const kingSpared = (w: World) => { const l = lightKing(w); return !!l && !l.free; };

// tickRoyal2(국왕 틱)에서: 문턱을 넘으면 뜯겨 나오고, 그 뒤엔 근위대장·줄·끝을 돌본다
export function tickLight(w: World, e: Entity, s: KingState, two: Royal2) {
  const T = two as Royal2 & { light?: LightKing };
  if (!T.light) {
    if (w.route !== 'light' || e.hp > e.maxHp * KLIGHT.at) return;
    const back = [e.x - Math.sin(e.facing) * 2.5, e.z - Math.cos(e.facing) * 2.5];
    const sh = spawnNear(w, 'boss', back[0], back[1], 0.01, -1, 'king_plague') ?? spawnNear(w, 'boss', e.x, e.z, 1.5, -1, 'king_plague');
    if (!sh) return;
    const hp = Math.round(e.maxHp * KLIGHT.hp);
    Object.assign(sh, { hp, maxHp: hp, target: 0, facing: e.facing, bars: 4 });
    const hero = w.entities[0];
    const d = Math.hypot(hero.x - e.x, hero.z - e.z) || 1;
    T.light = { t: 0, shade: sh.id, seepCd: KLIGHT.seep.first, link: null, linkT: 0, swipeT: 0, swipeCd: KLIGHT.swipe.cd, rest: KLIGHT.split, guard: { x: e.x + ((hero.x - e.x) / d) * KLIGHT.guard.side + 1, z: e.z + ((hero.z - e.z) / d) * KLIGHT.guard.side, face: 0, cd: 0, swings: 0 }, free: false };
    s.events.push('split');
    // 하던 것은 거둔다: 끌려가던 사람은 풀려난다
    if (two.devour) {
      const f = two.folk[two.devour.folk];
      Object.assign(f, { state: 'free', t: 0 });
      Object.assign(w.entities[two.devour.arm], { hp: 0, state: 'dead' });
      two.devour = null;
    }
    return;
  }
  const L = T.light;
  L.t += DT;
  if (L.free) return;
  const sh = w.entities[L.shade];
  if (!sh || sh.state === 'dead') {
    // 왕의 역병이 쓰러졌다: 국왕도 그 자리에서 무너진다(보상은 국왕이)
    L.free = true;
    s.events.push('unbound');
    if (L.link !== null) Object.assign(w.entities[L.link], { hp: 0, state: 'dead' }), (L.link = null);
    two.grab = null;
    e.hp = 1;
    hurt(w, e, 1, w.entities[0]);
    return;
  }
  // 근위대장: 국왕 곁에서, 왕의 역병이 가까우면 벤다
  const g = L.guard;
  g.face = Math.atan2(sh.x - g.x, sh.z - g.z);
  g.cd = Math.max(0, g.cd - DT);
  if (!g.cd && Math.hypot(sh.x - g.x, sh.z - g.z) <= KLIGHT.guard.reach) {
    g.cd = KLIGHT.guard.every;
    g.swings++;
    hurt(w, sh, Math.max(1, Math.round(sh.maxHp * KLIGHT.guard.hit)));
  }
}

// world.ts act에서 부른다(왕의 역병): 늘 true
export function shadeAct(w: World, sh: Entity): boolean {
  const two = royal2(w);
  const L = lightOf(two);
  const king = w.entities.find((x) => x.skin === 'raid_king');
  Object.assign(sh, { path: [], state: 'idle' });
  if (!two || !L || !king || L.free) return true;
  if (L.t < KLIGHT.split) return true; // 뜯겨 나오는 중
  const hero = w.entities[0];
  const S = KLIGHT.seep;
  // 스며들려 한다: 줄을 걸고 국왕 쪽으로 천천히. 줄이 끊기면 멈칫, 못 끊으면 되찾는다
  if (L.link !== null) {
    const link = w.entities[L.link];
    if (!link || link.state === 'dead') {
      kingEvents(w)?.push('cut');
      sh.stunT = Math.max(sh.stunT, S.stun);
      Object.assign(L, { link: null, seepCd: S.every });
      return true;
    }
    Object.assign(link, { x: (sh.x + king.x) / 2, z: (sh.z + king.z) / 2, state: 'idle', path: [] });
    const kd = Math.max(1e-6, Math.hypot(sh.x - king.x, sh.z - king.z)); // 국왕에게서 S.gap m 떨어져 줄을 드러낸다(겹치면 줄이 안 보인다)
    fly(sh, king.x + ((sh.x - king.x) / kd) * S.gap, king.z + ((sh.z - king.z) / kd) * S.gap, 2.4, 0.05);
    if ((L.linkT -= DT) <= 0) {
      kingEvents(w)?.push('seep');
      sh.hp = Math.min(sh.maxHp, sh.hp + Math.round(sh.maxHp * S.heal));
      Object.assign(link, { hp: 0, state: 'dead' });
      Object.assign(L, { link: null, seepCd: S.every });
    }
    return true;
  }
  if ((L.seepCd -= DT) <= 0 && !L.swipeT && !two.grab) {
    const link = spawnNear(w, 'minion', (sh.x + king.x) / 2, (sh.z + king.z) / 2, 0.01, -1, 'king_arm') ?? spawnNear(w, 'minion', king.x, king.z, 2, -1, 'king_arm'); // 날아서 벽 너머에 있으면 국왕 곁에
    if (link) {
      const hp = Math.max(1, Math.round(sh.maxHp * S.link));
      Object.assign(link, { hp, maxHp: hp, target: null });
      Object.assign(L, { link: link.id, linkT: S.warn });
      kingEvents(w)?.push('seepWarn');
      return true;
    }
  }
  if (hero.state === 'dead') return true;
  // 할퀴기: 겨누는 동안은 멈춰 서서 → 앞 r m
  sh.facing = Math.atan2(hero.x - sh.x, hero.z - sh.z);
  L.swipeCd = Math.max(0, L.swipeCd - DT);
  if (L.swipeT > 0) {
    fly(sh, hero.x, hero.z, KLIGHT.speed * 1.6, 1.4); // 덮치듯 달려든다
    if ((L.swipeT -= DT) <= 0) {
      L.swipeT = 0;
      kingEvents(w)?.push('shadeSwipe');
      if (dist(sh, hero) <= KLIGHT.swipe.r) hurt(w, hero, hitOf(w, sh, 2, KLIGHT.swipe.hit), sh); // 구르는 중이면 hurt가 막는다
    }
    return true;
  }
  // 맴돌며 다가간다(날아서 — 벽을 무시한다)
  const d = dist(sh, hero);
  if (d > KLIGHT.keep + 0.4) fly(sh, hero.x, hero.z, KLIGHT.speed, KLIGHT.keep);
  if (two.grab || (L.rest -= DT) > 0) return true;
  if (!L.swipeCd && d <= KLIGHT.keep + 0.8) return Object.assign(L, { swipeT: KLIGHT.swipe.wind, swipeCd: KLIGHT.swipe.cd, rest: KLIGHT.rest }), true;
  const p = pickRoyal2(w, sh, ['grab', 'tide']); // 손아귀·검은 해일은 왕의 역병이 맡는다(그 자리에서)
  if (p) (L.rest = KLIGHT.rest), kingEvents(w)?.push(p);
  return true;
}
const kingEvents = (w: World) => kingState(w)?.events;

// (x, z) 쪽으로 speed m/s, stop m 앞에서 멈춘다(날아서 벽을 무시)
function fly(e: Entity, x: number, z: number, speed: number, stop: number) {
  const d = Math.hypot(x - e.x, z - e.z);
  if (d <= stop) return;
  const k = Math.min(speed * DT, d - stop) / d;
  Object.assign(e, { x: e.x + (x - e.x) * k, z: e.z + (z - e.z) * k, state: 'move' });
}
