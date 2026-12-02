// 「대장간 진열대」(3막 전설, 기사 무기 — 대장장이 몫). 설계: docs/superpowers/specs/2026-12-01-act3-legends-design.md 2절
// 평타와 가르기가 손에 든 무기(대검·창·도끼·쇠망치)를 따른다. 한 무기는 LEGEND3.rack.swap초 유지, 그 뒤 spin초 동안
// 머리 위에 무기 룰렛이 돌고(그동안은 지금 무기로 친다) 다른 무기로 바뀐다. 도끼 가르기의 둘째·셋째 베기는 queued로 예약해 tickRack이 쏜다
import { walkable } from './path';
import { DT, KNOCK, LEGEND3, RADIUS, type Entity, type RackWeapon, type World } from './rules';
import { clearLine, cleaveStat, hasUnique, hurt, knock, mastered, rand, roll, skillHit } from './core';
import { temper } from './temper';
import { echoCut, halfSegs, polySegs, ringSegs, type Seg } from './iaido';

const R = LEGEND3.rack;
export const RACK_WEAPONS: RackWeapon[] = ['greatsword', 'spear', 'axe', 'hammer'];
const DEG = Math.PI / 180;

export const wearsRack = (w: World) => w.cls === 'knight' && hasUnique(w, 'rack');

// 공격 간격 배율(대검·쇠망치는 느리다)
export const rackSlow = (w: World) => (!wearsRack(w) ? 1 : w.rack.weapon === 'greatsword' ? 1 / R.gsSpeed : w.rack.weapon === 'hammer' ? 1 / R.hamSpeed : 1);
// 치명 확률 더하기(%): 도끼
export const rackCrit = (w: World) => (wearsRack(w) && w.rack.weapon === 'axe' ? R.axeCrit : 0);

export function tickRack(w: World) {
  const k = w.rack;
  const hero = w.entities[0];
  for (const q of k.queued) q.t -= DT;
  const due = k.queued.filter((q) => q.t <= 1e-9);
  k.queued = k.queued.filter((q) => q.t > 1e-9);
  for (const _ of due) if (hero.state !== 'dead') axeCut(w, hero);
  if (k.spin > 0) {
    if ((k.spin -= DT) <= 1e-9) Object.assign(k, { spin: 0, weapon: k.next ?? k.weapon, next: null, t: 0 });
    return;
  }
  if ((k.t += DT) >= R.swap - 1e-9) {
    const others = RACK_WEAPONS.filter((x) => x !== k.weapon);
    Object.assign(k, { spin: R.spin, next: others[Math.floor(rand(w) * others.length)] });
  }
}

// 주인공 기준 적의 앞쪽 거리(along)·옆 거리(side)·거리(d)
function rel(hero: Entity, e: Entity) {
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  const [dx, dz] = [e.x - hero.x, e.z - hero.z];
  return { along: dx * fx + dz * fz, side: Math.abs(dx * fz - dz * fx), d: Math.hypot(dx, dz), dx, dz, fx, fz };
}
const foes = (w: World, hero: Entity) => w.entities.filter((e) => e !== hero && e.state !== 'dead' && clearLine(w, hero, e));
// 반원(half) 또는 원 안
const inArc = (hero: Entity, e: Entity, r: number, halfOnly: boolean) => { const p = rel(hero, e); return p.d <= r + RADIUS && (!halfOnly || p.along >= 0); };
// 부채꼴(전체 각 arc°)
const inCone = (hero: Entity, e: Entity, r: number, arc: number) => { const p = rel(hero, e); return p.d <= r + RADIUS && (p.d < 1e-6 || p.along / p.d >= Math.cos((arc / 2) * DEG)); };
// 일직선(앞으로 len, 폭 width). both = 뒤로도
const inLine = (hero: Entity, e: Entity, len: number, width: number, both: boolean) => { const p = rel(hero, e); return p.side <= width / 2 + RADIUS && p.along <= len + RADIUS && (both ? p.along >= -len - RADIUS : p.along > 0); };
const lineSegs = (hero: Entity, len: number, back: number): Seg[] => polySegs([[hero.x - Math.sin(hero.facing) * back, hero.z - Math.cos(hero.facing) * back], [hero.x + Math.sin(hero.facing) * len, hero.z + Math.cos(hero.facing) * len]]);
const push = (w: World, hero: Entity, e: Entity, d: number) => { const p = rel(hero, e); knock(w, e, p.d > 1e-6 ? p.dx / p.d : p.fx, p.d > 1e-6 ? p.dz / p.d : p.fz, d); };

// 평타: 지금 무기로 한 번
export function rackSwing(w: World, hero: Entity, t: Entity) {
  const all = foes(w, hero);
  const hit: Entity[] = [];
  const strike = (e: Entity, mult: number) => { hurt(w, e, Math.round(roll(w, hero) * mult), hero); hit.push(e); };
  switch (w.rack.weapon) {
    case 'greatsword':
      for (const e of all) if (inArc(hero, e, R.gsSweep, true)) { strike(e, R.gsMult); push(w, hero, e, KNOCK.cleave); }
      break;
    case 'spear':
      for (const e of all) if (inLine(hero, e, R.spearLen, R.spearW, false)) strike(e, R.spearMult);
      break;
    case 'axe':
      for (const e of all) if (e === t || inCone(hero, e, R.axeR, R.axeArc)) strike(e, 1);
      break;
    case 'hammer':
      for (const e of all) if (inArc(hero, e, R.hamR, false)) { strike(e, R.hamMult); e.stunT = Math.max(e.stunT, R.hamStun); }
      break;
  }
  temper(w, hero, hit);
}

// 도끼 가르기 한 번(반원, 5단계도 반원)
function axeCut(w: World, hero: Entity) {
  const st = cleaveStat(w);
  const hit = foes(w, hero).filter((e) => inArc(hero, e, st.radius, true));
  for (const e of hit) skillHit(w, e, Math.round(roll(w, hero) * st.mult * R.cleaveAxeMult));
  temper(w, hero, hit);
  w.cleaves++;
  return hit;
}

// 지금 무기의 가르기 범위(그림도 이것을 그린다 — render/legends3fx.ts): half = 앞 반원, ring = 둘레 원, line = 앞 일직선 r(back = 뒤로도), 폭 spearW
export type RackArea = { kind: 'half' | 'ring' | 'line'; r: number; back: number };
export function rackArea(w: World): RackArea {
  const st = cleaveStat(w);
  const m = mastered(w, 'cleave');
  switch (w.rack.weapon) {
    case 'greatsword': return { kind: m ? 'ring' : 'half', r: st.radius * R.cleaveGsR, back: 0 };
    case 'spear': return { kind: 'line', r: st.radius * 2, back: m ? st.radius * 2 : 0 };
    case 'axe': return { kind: 'half', r: st.radius, back: 0 };
    case 'hammer': return { kind: 'ring', r: st.radius * (m ? R.cleaveHamMaster : 1), back: 0 };
  }
}

// 가르기: 가르기 단계의 반경·배율(cleaveStat)로 지금 무기 모양
export function rackCleave(w: World, hero: Entity) {
  const st = cleaveStat(w);
  const m = mastered(w, 'cleave');
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  let hit: Entity[] = [];
  let segs: () => Seg[];
  switch (w.rack.weapon) {
    case 'greatsword': {
      const r = rackArea(w).r;
      hit = foes(w, hero).filter((e) => inArc(hero, e, r, !m));
      for (const e of hit) { skillHit(w, e, Math.round(roll(w, hero) * st.mult)); push(w, hero, e, KNOCK.cleave * R.cleaveGsKnock); }
      segs = () => (m ? ringSegs(hero.x, hero.z, r) : halfSegs(hero, r));
      break;
    }
    case 'spear': {
      for (let i = Math.round(R.cleaveSpearStep / 0.1); i > 0 && walkable(w.grid, Math.floor(hero.x + fx * 0.1), Math.floor(hero.z + fz * 0.1)); i--) { hero.x += fx * 0.1; hero.z += fz * 0.1; }
      const len = rackArea(w).r;
      hit = foes(w, hero).filter((e) => inLine(hero, e, len, R.spearW, m));
      for (const e of hit) skillHit(w, e, Math.round(roll(w, hero) * st.mult));
      segs = () => lineSegs(hero, len, m ? len : 0);
      break;
    }
    case 'axe': {
      hit = axeCut(w, hero);
      w.cleaves--; // axeCut이 센 것은 아래에서 한 번만
      for (let i = 1; i <= (m ? 2 : 1); i++) w.rack.queued.push({ t: R.cleaveAxeGap * i });
      segs = () => halfSegs(hero, st.radius);
      break;
    }
    case 'hammer': {
      const r = rackArea(w).r;
      hit = foes(w, hero).filter((e) => inArc(hero, e, r, false));
      for (const e of hit) { skillHit(w, e, Math.round(roll(w, hero) * st.mult * R.cleaveHamMult)); e.stunT = Math.max(e.stunT, R.cleaveHamStun); }
      segs = () => ringSegs(hero.x, hero.z, r);
      break;
    }
  }
  if (w.rack.weapon !== 'axe') temper(w, hero, hit);
  w.cleaves++;
  echoCut(w, 'cleave', segs, hit);
}
