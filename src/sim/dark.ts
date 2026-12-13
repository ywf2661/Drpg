// 검은 판(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §4-3): 역병 루트에서 검은 기사인 동안, 기억한 주력 스킬이 강화된다.
// 검은 판은 원래 스킬로 친다 — 원래 스킬 코드가 그대로 돌고(단계·룬·전설), darkOn(w, id)일 때 여기를 불러 덧붙인다.
// - later: 늦게 터지는 타격(가르기 줄이 1초 뒤 한 번 더, 그림자 베기 잔상 0.5초 뒤, 낙뢰 두 줄기 더, 얼음 파편 …). id가 있으면 그 적 하나만
// - fields: 남는 장판(검은 불길, 가시 장판): tick초마다 r 안의 적에게
// - pulls: 끌려오는 적(검은 도끼 — 내 앞까지)
// - drag: 검은 돌진에 끌려가는 적(끝에서 내동댕이친다)
// - fx: 그림용 한 번짜리(render/darkfx.ts)
// three.js·Math.random 금지.
import { walkable } from './path';
import { clearLine, heavy, knock, roll, skillHit } from './core';
import { stun } from './wizard';
import { DT, RADIUS, type Entity, type World } from './rules';

export const DARKV = {
  cleave: { again: 1, mult: 0.7 }, // 둘레를 한 바퀴(5단계처럼) 벤다. again초 뒤 벤 줄이 한 번 더(가르기 피해 × mult)
  dash: { dist: 2, hold: 0.9, throw: 3.2, mult: 0.6, stun: 0.8 }, // 거리 dist배, 길 위의 적을 hold m 앞에 끌고 가다 끝에서 throw m 내동댕이(무기 × mult, 기절)
  throw: { front: 1.3, speed: 16, stun: 0.6 }, // 맞은 적을 검은 실로 꿰어 내 앞 front m까지 끌어온다(무거운 적은 그대로)
  graze: { t: 0.5, mult: 0.9 }, // 지나친 적마다 t초 뒤 검은 잔상이 한 번 더(무기 × mult)
  fireball: { t: 3, r: 1.5, mult: 0.3 }, // 터진 자리에 검은 불길 t초(반경 r, 불 한 번에 무기 × mult)
  frost: { r: 2.2, mult: 0.7 }, // 얼었던 적이 깨질 때(얼림이 풀리는 순간) 둘레 r m에 검은 가시 파편(무기 × mult)
  lightning: { n: 2, gap: 0.28 }, // 벼락 n줄기가 gap초 간격으로 더 떨어진다(같은 피해·기절)
  rockSpike: { n: 8, r: 2.2, at: 0.15, life: 3, mult: 0.5 }, // 솟은 자리를 작은 검은 가시 n개가 반지름 r m로 빙 둘러 at초 뒤 솟아 life초 가둔다(가시마다 바위 가시 × mult)
  pierce: { r: 1.2, mult: 0.5 }, // 꿰뚫은 적마다 그 자리 r m에 검은 가시(무기 × mult)
  spread: { n: 7 }, // 일곱 갈래
  rain: { t: 3, tick: 0.5, mult: 0.25 }, // 떨어진 자리에 가시 장판 t초(tick초마다 무기 × mult)
  swoop: { n: 4, mult: 0.8, stun: 0.4 }, // 까마귀 n마리가 둘레의 다른 적을 한 번씩 덮친다(무기 × mult, 기절)
  bones: { hp: 1.5, mult: 1.3, size: 0.7 }, // 해골 대신 작은 검은 기사(체력·공격 배율, 그림 크기)
  spear: { n: 7, gap: 1.1, every: 0.06, r: 0.8, mult: 0.35 }, // 조준 방향으로 gap m마다 검은 창 n개가 every초 간격으로 솟는다(벽에서 멈춘다)
  corpseBlast: { hold: 1.5, mult: 0.4 }, // 터진 자리마다 검은 가시가 솟아 둘레 적을 hold초 붙잡는다(무기 × mult)
};

export type DarkKind = 'again' | 'shade' | 'throw' | 'crack' | 'shard' | 'bolt' | 'spike' | 'hold';
export type DarkHit = { t: number; x: number; z: number; r: number; dmg: number; kind: DarkKind; id?: number; stun?: number };
export type DarkField = { id: number; x: number; z: number; r: number; t: number; total: number; acc: number; tick: number; dmg: number; kind: 'fire' | 'spikes' };
export type DarkFx = { id: number; kind: DarkKind | 'drag' | 'pull' | 'sweep'; x: number; z: number; x1: number; z1: number; r: number; age: number };
export type Dark = { later: DarkHit[]; fields: DarkField[]; fx: DarkFx[]; pulls: { id: number; t: number }[]; drag: number[] };
export const DARK_FX_AGE = 0.7;
export const darkFxAge = (kind: DarkFx['kind']) => (kind === 'hold' ? DARKV.corpseBlast.hold : DARK_FX_AGE); // 붙잡는 가시는 붙잡는 동안 서 있다
export const dark = (w: World): Dark => (w.dark ??= { later: [], fields: [], fx: [], pulls: [], drag: [] });
const fx = (w: World, kind: DarkFx['kind'], x: number, z: number, r = 0, x1 = x, z1 = z) => dark(w).fx.push({ id: w.nextItem++, kind, x, z, x1, z1, r, age: 0 });
const foes = (w: World, hero: Entity) => w.entities.filter((e) => e !== hero && e.state !== 'dead' && e.kind !== 'hero');

// 한 틱(world.ts step, 세상 차례): 늦은 타격·장판·끌려오는 적·그림 나이
export function tickDark(w: World, hero: Entity) {
  const D = w.dark;
  if (!D) return;
  D.fx = D.fx.filter((f) => (f.age += DT) <= darkFxAge(f.kind));
  D.later = D.later.filter((h) => {
    if ((h.t -= DT) > 1e-9) return true;
    const list = h.id !== undefined ? [w.entities[h.id]].filter((e) => e && e.state !== 'dead') : foes(w, hero).filter((e) => Math.hypot(e.x - h.x, e.z - h.z) <= h.r + RADIUS && clearLine(w, hero, e));
    for (const e of list) {
      skillHit(w, e, h.dmg);
      if (h.stun) stun(e, h.stun);
    }
    fx(w, h.kind, h.id !== undefined && list[0] ? list[0].x : h.x, h.id !== undefined && list[0] ? list[0].z : h.z, h.r);
    if (h.kind === 'bolt') w.blasts.push({ id: w.nextItem++, x: h.x, z: h.z, age: 0, kind: 'thunder', r: h.r }); // 벼락 그림(검붉게)
    return false;
  });
  D.fields = D.fields.filter((f) => {
    if ((f.acc += DT) >= f.tick - 1e-9) {
      f.acc -= f.tick;
      for (const e of foes(w, hero)) if (Math.hypot(e.x - f.x, e.z - f.z) <= f.r + RADIUS) skillHit(w, e, f.dmg);
    }
    return (f.t -= DT) > 0;
  });
  D.pulls = D.pulls.filter((p) => {
    const e = w.entities[p.id];
    if (!e || e.state === 'dead' || (p.t -= DT) <= 0) return false;
    const [tx, tz] = [hero.x + Math.sin(hero.facing) * DARKV.throw.front, hero.z + Math.cos(hero.facing) * DARKV.throw.front];
    const d = Math.hypot(tx - e.x, tz - e.z);
    const step = DARKV.throw.speed * DT;
    if (d <= step) {
      if (walkable(w.grid, Math.floor(tx), Math.floor(tz))) [e.x, e.z] = [tx, tz];
      return false;
    }
    const [nx, nz] = [e.x + ((tx - e.x) / d) * step, e.z + ((tz - e.z) / d) * step];
    if (!walkable(w.grid, Math.floor(nx), Math.floor(nz))) return false;
    Object.assign(e, { x: nx, z: nz, state: 'idle', path: [], attackT: 0, stunT: Math.max(e.stunT, 2 * DT) });
    return true;
  });
}

// ── 기사 ──
// 검은 가르기: 가르기 타격 뒤(abilities.ts cleave — 한 바퀴로 벤다) 벤 줄이 again초 뒤 한 번 더 터진다
export function darkCleave(w: World, hero: Entity, r: number, mult: number) {
  fx(w, 'sweep', hero.x, hero.z, r, hero.x + Math.sin(hero.facing), hero.z + Math.cos(hero.facing));
  dark(w).later.push({ t: DARKV.cleave.again, x: hero.x, z: hero.z, r, dmg: Math.round(roll(w, hero) * mult * DARKV.cleave.mult), kind: 'again' });
}
// 검은 돌진: 맞은 적(무겁지 않은)을 내 앞에 붙여 끌고 간다(abilities.ts dashStep)
export function darkDrag(w: World, _hero: Entity, e: Entity) {
  const D = dark(w);
  if (!heavy(e) && !D.drag.includes(e.id)) D.drag.push(e.id);
}
// 돌진 한 틱(끌려가는 적을 앞에 붙인다)
export function darkDragStep(w: World, hero: Entity) {
  const D = w.dark;
  if (!D?.drag.length) return;
  const h = DARKV.dash.hold;
  D.drag.forEach((id, i) => {
    const e = w.entities[id];
    if (!e || e.state === 'dead') return;
    const side = (i % 2 ? 1 : -1) * 0.35 * Math.ceil(i / 2);
    const [x, z] = [hero.x + hero.dx * h - hero.dz * side, hero.z + hero.dz * h + hero.dx * side];
    if (walkable(w.grid, Math.floor(x), Math.floor(z))) Object.assign(e, { x, z, state: 'idle', path: [], attackT: 0, stunT: Math.max(e.stunT, 2 * DT) });
  });
  if (w.entities[0] === hero) fx(w, 'drag', hero.x, hero.z);
}
// 돌진이 끝났다: 끌고 온 적을 앞으로 내동댕이치고 땅이 갈라진다
export function darkDashEnd(w: World, hero: Entity) {
  const D = w.dark;
  if (!D) return;
  const k = DARKV.dash;
  for (const id of D.drag) {
    const e = w.entities[id];
    if (!e || e.state === 'dead') continue;
    skillHit(w, e, Math.round(roll(w, hero) * k.mult));
    knock(w, e, hero.dx, hero.dz, k.throw);
    stun(e, k.stun);
  }
  D.drag = [];
  fx(w, 'crack', hero.x + hero.dx * k.hold, hero.z + hero.dz * k.hold, 1.6);
}
// 검은 도끼: 맞은 적을 검은 실로 꿰어 내 앞까지 끌어온다(무거운 적은 실만)
export function darkAxe(w: World, hero: Entity, e: Entity) {
  w.threads.push({ x0: e.x, z0: e.z, x1: hero.x, z1: hero.z, age: 0 });
  fx(w, 'pull', e.x, e.z, 0, hero.x, hero.z);
  if (heavy(e)) return;
  stun(e, DARKV.throw.stun);
  dark(w).pulls.push({ id: e.id, t: 0.6 });
}
// 그림자 베기: 지나친 적마다 t초 뒤 검은 잔상이 한 번 더(iaido.ts grazeStep 끝)
export function darkGraze(w: World, hero: Entity, hit: Entity[]) {
  const dmg = Math.round(roll(w, hero) * DARKV.graze.mult);
  hit.forEach((e, i) => dark(w).later.push({ t: DARKV.graze.t + i * 0.06, x: e.x, z: e.z, r: 0, dmg, kind: 'shade', id: e.id }));
}

// ── 마법사 ──
// 검은 불덩이: 터진 자리에 검은 불길(불타는 자리 — 불 그림은 검은 기사인 동안 검붉다)
export function darkFire(w: World, x: number, z: number) {
  const k = DARKV.fireball;
  w.fires.push({ id: w.nextItem++, x0: x, z0: z, x1: x, z1: z, t: k.t, acc: 0, r: k.r, mult: k.mult });
}
// 검은 서리: 얼린 적이 깨질 때(freeze초 뒤) 그 자리에서 검은 가시 파편이 사방으로
export function darkFrost(w: World, hero: Entity, e: Entity, freeze: number) {
  dark(w).later.push({ t: freeze, x: e.x, z: e.z, r: DARKV.frost.r, dmg: Math.round(roll(w, hero) * DARKV.frost.mult), kind: 'shard' });
}
// 검붉은 낙뢰: 같은 자리에 벼락이 n줄기 더
export function darkBolt(w: World, hero: Entity, x: number, z: number, r: number, mult: number, stunT: number) {
  for (let i = 1; i <= DARKV.lightning.n; i++) dark(w).later.push({ t: i * DARKV.lightning.gap, x, z, r, dmg: Math.round(roll(w, hero) * mult), kind: 'bolt', stun: stunT });
}

// ── 궁수 ──
// 검은 창 화살: 꿰뚫은 적 자리에 검은 가시가 터진다(그 적을 포함한 둘레)
export function darkSpike(w: World, hero: Entity, e: Entity) {
  dark(w).later.push({ t: 0, x: e.x, z: e.z, r: DARKV.pierce.r, dmg: Math.round(roll(w, hero) * DARKV.pierce.mult), kind: 'spike' });
}
// 검은 비: 화살비가 처음 떨어진 자리에 가시 장판
export function darkRain(w: World, hero: Entity, x: number, z: number, r: number) {
  const k = DARKV.rain;
  dark(w).fields.push({ id: w.nextItem++, x, z, r, t: k.t, total: k.t, acc: 0, tick: k.tick, dmg: Math.round(roll(w, hero) * k.mult), kind: 'spikes' });
}

// ── 강령술사 ──
// 검은 창: 바닥에서 검은 창이 조준 방향으로 줄지어 솟는다(뼈 창은 그대로 난다)
export function darkSpear(w: World, hero: Entity, dx: number, dz: number, mult: number) {
  const k = DARKV.spear;
  const dmg = Math.round(roll(w, hero) * mult * k.mult);
  for (let i = 1; i <= k.n; i++) {
    const [x, z] = [hero.x + dx * k.gap * i, hero.z + dz * k.gap * i];
    if (!walkable(w.grid, Math.floor(x), Math.floor(z))) break;
    dark(w).later.push({ t: i * k.every, x, z, r: k.r, dmg, kind: 'spike' });
  }
}
// 검은 폭발: 터진 시체 자리마다 검은 가시가 솟아 둘레 적을 붙잡는다
export function darkCorpse(w: World, hero: Entity, spots: Entity[], r: number) {
  const k = DARKV.corpseBlast;
  const dmg = Math.round(roll(w, hero) * k.mult);
  for (const c of spots) dark(w).later.push({ t: 0.15, x: c.x, z: c.z, r, dmg, kind: 'hold', stun: k.hold });
}
