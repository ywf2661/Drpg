// 2회차 보스를 쓰러뜨린 뒤 레터박스 이벤트 그림(설계 2026-12-07 §2). main이 시간을 흘리고 이 모듈은 그리기만 한다.
// 빛: 하늘에서 금빛 빛줄이 내려와 보스를 감싸고 검은 딱지가 빛 속에 타 없어진다 → 사람으로 돌아와 무릎 꿇고 기도 → 손에서 빛이 떠올라 주인공 가슴으로
// 역병: 보스의 검은 것이 실처럼 풀려 주인공 가슴으로 빨려 든다 → 사람으로 돌아와 쓰러지고 화면이 한 번 검게 깜빡 → 쓰러진 채 한마디
import * as THREE from 'three';
import { burst, dotTexture, glowAt, holdGlow, kitGroup, pillarTexture, rnd, shockwave } from './fxkit';
import { scenePerson, type Person, type PersonLook } from './props';
import { veiled } from './render';
import { COS30 } from './sprites';

// 타임라인(초). 빛: say에서 대사를 띄우고 닫히면 orb부터 다시 흐른다(main이 hold로 멈춘다)
export const REDEEM = {
  light: { pillar: 0.8, burn: 1.6, human: 2.6, say: 3.4, orb: 1.0, end: 1.8 },
  plague: { thread: 0.8, human: 2.2, flash: 3.0, say: 4.5, end: 5.3 },
};
export type RedeemKind = 'light' | 'plague';
type Pos = { x: number; z: number };

let scene: { kind: RedeemKind; look: PersonLook; at: Pos; hero: () => Pos; id: number; t: number; person?: Person; pillar: THREE.Mesh; threads: THREE.Points[]; orb?: THREE.Sprite; flash: HTMLDivElement; orbT: number; wide: number } | null = null;

export const flashDiv = () => {
  const d = document.createElement('div');
  d.className = 'redeem-fx'; // 레터박스 중에도 보인다(index.html body.cine)
  Object.assign(d.style, { position: 'fixed', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none', zIndex: '40' });
  document.body.append(d);
  return d;
};

const ramp = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));

// 보스 id·자리, 사람 그림으로 시작. wide = 처음 빛기둥 굵기 배율(사람으로 돌아올 때까지 1로 — 국왕 거인)
export function startRedeem(kind: RedeemKind, boss: { id: number; x: number; z: number }, look: PersonLook, hero: () => Pos, wide = 1) {
  endRedeem();
  const pillar = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 14 / COS30), new THREE.MeshBasicMaterial({ map: pillarTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
  pillar.rotation.y = Math.PI / 4;
  pillar.position.set(boss.x - 0.3, 7, boss.z - 0.3); // 사람 판 바로 뒤(카메라는 +x+z): 같은 면에 겹치면 둘이 번갈아 그려져 깜빡인다
  pillar.visible = kind === 'light';
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(7, 14 / COS30), new THREE.MeshBasicMaterial({ map: pillarTexture(), color: 0xffc860, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
  pillar.add(halo); // 바깥으로 번지는 옅은 금빛
  kitGroup.add(pillar);
  // 역병의 실: 보스에서 주인공 가슴까지 휘어 흐르는 검붉은 점 줄 일곱
  const threads = kind === 'plague' ? plagueThreads() : [];
  scene = { kind, look, at: { x: boss.x, z: boss.z }, hero, id: boss.id, t: 0, pillar, threads, flash: flashDiv(), orbT: -1, wide };
}
export function plagueThreads(count = 7): THREE.Points[] {
  return Array.from({ length: count }, (_, i) => {
    const n = 70;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ map: dotTexture(), color: i % 3 === 0 ? 0xb01828 : 0x1a0508, size: i % 3 === 0 ? 6 : 9, sizeAttenuation: false, toneMapped: false, transparent: true, opacity: 0, depthWrite: false, blending: i % 3 === 0 ? THREE.AdditiveBlending : THREE.NormalBlending }));
    p.frustumCulled = false; // 자리를 매 프레임 바꾼다(처음 0에서 잰 경계로 잘리지 않게)
    p.userData = { phase: rnd() * Math.PI * 2, bend: (rnd() - 0.5) * 2.4, lift: 0.6 + rnd() * 1.4 };
    kitGroup.add(p);
    return p;
  });
}
// 실이 a → b로 휘어 흐른다
type Pos3 = Pos & { y: number };
export function flowThreads(threads: THREE.Points[], from: Pos3, to: Pos3, t: number, opacity: number) {
  for (const p of threads) {
    const u = p.userData as { phase: number; bend: number; lift: number };
    const a = p.geometry.getAttribute('position') as THREE.BufferAttribute;
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const len = Math.hypot(dx, dz) || 1;
    const [nx, nz] = [-dz / len, dx / len];
    for (let i = 0; i < a.count; i++) {
      const f = (i / a.count + t * 0.7) % 1;
      const side = Math.sin(f * Math.PI) * (u.bend + 0.35 * Math.sin(t * 3 + u.phase + f * 9));
      a.setXYZ(i, from.x + dx * f + nx * side, from.y + (to.y - from.y) * f + Math.sin(f * Math.PI) * u.lift, from.z + dz * f + nz * side);
    }
    a.needsUpdate = true;
    (p.material as THREE.PointsMaterial).opacity = opacity;
  }
}

export const redeemOn = () => scene !== null;
export const redeemT = () => scene?.t ?? 0;

// 빛 구슬 하나(빛 엔딩에서는 main이 직접 움직인다)
export function lightOrb() {
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffe7a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  orb.scale.setScalar(0.7);
  kitGroup.add(orb);
  return orb;
}
// 구슬을 (x, y, z)로 옮긴다. spark = 이번 프레임에 꼬리 불티를 흘린다
export function moveOrb(orb: THREE.Sprite, x: number, y: number, z: number, spark: boolean) {
  orb.position.set(x, y, z);
  if (spark) burst(x, y, z, 1, 0.3, [0xffe7a0], -0.5, 0.2);
  holdGlow(x, z, 0xffd98a, 5, 5);
}
export function dropOrb(orb: THREE.Sprite) {
  kitGroup.remove(orb);
  orb.material.dispose();
}
// 빛: 대사가 닫힌 뒤 빛 구슬이 주인공 가슴으로 날아가고 빛기둥이 걷힌다. fly = false면 빛기둥만 걷는다(빛 엔딩: 구슬은 성소로)
export function redeemOrb(fly = true) {
  if (!scene || scene.kind !== 'light' || scene.orbT >= 0) return;
  scene.orbT = 0;
  if (fly) scene.orb = lightOrb();
  burst(scene.at.x, 1.0, scene.at.z, 14, 1.4, [0xfff6dc, 0xffd98a], -1, 1);
}

export function endRedeem() {
  if (!scene) return;
  const s = scene;
  scene = null;
  kitGroup.remove(s.pillar); // 보스 판자는 층을 떠날 때까지 숨긴 채(사람 그림이 그 자리에)
  for (const m of [s.pillar, s.pillar.children[0] as THREE.Mesh]) m.geometry.dispose(), (m.material as THREE.Material).dispose();
  for (const p of s.threads) kitGroup.remove(p), p.geometry.dispose(), (p.material as THREE.Material).dispose();
  if (s.orb) dropOrb(s.orb);
  s.flash.remove();
  // 사람 그림은 층을 떠날 때까지 남는다(빛은 선 채로, 역병은 쓰러진 채 숨 쉰다)
  if (s.person) kept.push(s.person);
}
const kept: Person[] = [];
export function clearRedeemed() {
  endRedeem();
  kept.splice(0).forEach((p) => p.remove());
  veiled.clear();
}

// 매 프레임. 반환: 이번 프레임에 넘은 순간('say' 대사 차례, 'orbHit' 빛이 가슴에 닿음, 'flash' 검게 깜빡, 'end' 끝). 대사 중엔 main이 멈춘다
export function tickRedeem(dt: number): 'say' | 'orbHit' | 'flash' | 'end' | null {
  const s = scene;
  if (!s) return null;
  const was = s.t;
  s.t += dt;
  const t = s.t;
  const cross = (at: number) => was < at && t >= at;
  const look = s.look;
  const hero = s.hero();
  if (s.kind === 'light') {
    const L = REDEEM.light;
    // 빛줄: 위에서 내려와 보스를 감싼다(아래쪽이 늦게 찬다)
    const m = s.pillar.material as THREE.MeshBasicMaterial;
    const fade = s.orbT >= 0 ? 1 - ramp(s.orbT, 0.2, L.end) : 1;
    m.opacity = Math.min(1, 1.3 * ramp(t, 0, L.pillar) * fade * (0.85 + 0.15 * Math.sin(t * 7)));
    ((s.pillar.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.45 * m.opacity;
    s.pillar.scale.y = 0.3 + 0.7 * ramp(t, 0, L.pillar);
    s.pillar.scale.x = s.wide + (1 - s.wide) * ramp(t, L.pillar, L.human);
    s.pillar.position.y = (14 / COS30) * (1 - s.pillar.scale.y / 2);
    if (m.opacity > 0.05) holdGlow(s.at.x, s.at.z, 0xffd98a, 6 * m.opacity, 7);
    if (cross(L.pillar)) shockwave(s.at.x, s.at.z, 2.4, 0xffe0a0, 0.8), glowAt(s.at.x, s.at.z, 0xfff0c0, 16, 0.8);
    // 검은 딱지·보랏빛 핏줄이 빛 속에 타 없어진다: 검은 조각이 금빛 불티를 흘리며 위로
    if (t > L.pillar && t < L.human && Math.floor(was * 8) !== Math.floor(t * 8)) {
      burst(s.at.x + (rnd() - 0.5) * 0.8, 0.6 + rnd() * 1.2, s.at.z + (rnd() - 0.5) * 0.8, 5, 1.2, [0x120a14, 0x2a1030, 0x50206a], -3, 1.6, true, 1.4);
      burst(s.at.x, 0.8 + rnd(), s.at.z, 4, 1.0, [0xffd98a, 0xffb050], -2, 1.2);
    }
    if (cross(L.human)) {
      veiled.add(s.id);
      s.person = scenePerson(look, s.at.x, s.at.z);
      s.person.set({ alpha: 0, glow: 1.4 });
      burst(s.at.x, 1.0, s.at.z, 22, 2.4, [0xfff6dc, 0xffd98a, 0xffffff], -1, 1);
    }
    if (s.person && s.orbT < 0) s.person.set({ alpha: ramp(t, L.human, L.human + 0.6), glow: 1.4 - 0.4 * ramp(t, L.human, L.say) }); // 선 채로(무릎 그림이 없어 세로로 누르면 키가 줄어 보인다)
    if (cross(L.say)) return 'say';
    if (s.orbT >= 0) s.orbT += dt;
    if (s.orb && s.orbT >= 0) {
      const k = ramp(s.orbT, 0, L.orb);
      const e = k * k * (3 - 2 * k);
      moveOrb(s.orb, s.at.x + (hero.x - s.at.x) * e, 1.0 + Math.sin(Math.PI * k) * 1.6 + 0.2 * (1 - k), s.at.z + (hero.z - s.at.z) * e, k < 1 && Math.floor((s.orbT - dt) * 30) !== Math.floor(s.orbT * 30));
      s.orb.visible = k < 1;
      const hit = s.orbT - dt < L.orb && s.orbT >= L.orb;
      if (hit) {
        burst(hero.x, 1.0, hero.z, 30, 2.6, [0xfff6dc, 0xffd98a, 0xffc860], -1.5, 1.2);
        shockwave(hero.x, hero.z, 1.8, 0xffd98a, 0.6);
        glowAt(hero.x, hero.z, 0xffe7a0, 18, 0.9);
        return 'orbHit';
      }
    }
    if (s.orbT >= L.end) return 'end';
    return null;
  }
  // 역병
  const P = REDEEM.plague;
  const pull = ramp(t, 0, P.thread) * (1 - ramp(t, P.flash + 0.4, P.flash + 1.4));
  flowThreads(s.threads, { ...s.at, y: 0.6 }, { x: hero.x, y: 1, z: hero.z }, t, pull * 0.95); // 보스 → 주인공
  if (pull > 0.05) holdGlow(hero.x, hero.z, 0x8a1020, 3 * pull, 5);
  if (t < P.human && Math.floor(was * 6) !== Math.floor(t * 6)) burst(s.at.x, 0.8 + rnd(), s.at.z, 4, 0.8, [0x120a10, 0x3a0a12], -1, 0.8, true, 1.2);
  if (cross(P.human)) {
    veiled.add(s.id);
    s.person = scenePerson(look, s.at.x, s.at.z);
    s.person.set({ alpha: 0, lie: 1, glow: 0.7 });
    burst(s.at.x, 0.6, s.at.z, 18, 1.6, [0x120a10, 0x2a0a10], 2, 0.4, true, 1.4);
  }
  if (s.person) s.person.set({ alpha: ramp(t, P.human, P.human + 0.8) });
  // 검게 한 번 깜빡: 검은 것이 다 넘어왔다
  s.flash.style.opacity = String(t < P.flash ? 0 : t < P.flash + 0.12 ? 1 : Math.max(0, 1 - (t - P.flash - 0.12) / 0.7) * 0.9);
  if (cross(P.flash)) {
    burst(hero.x, 1.0, hero.z, 24, 2.0, [0x1a0508, 0x6a0a14, 0xb01828], -1, 1, true, 1.2);
    shockwave(hero.x, hero.z, 1.6, 0x8a1020, 0.6);
    return 'flash';
  }
  if (cross(P.say)) return 'say';
  if (cross(P.end)) return 'end';
  return null;
}

// 2회차 성소 5층(역병): 야영지로 가려는 순간 성소 사방에서 역병의 기운(2막 보스에게서 빨아들이던 그 실)이 주인공에게 몰려와 스며든다(사용자 2026-12-12)
export const SOAK = { pull: 1.2, flash: 3.2, end: 4.2 };
let soak: { t: number; from: Pos[]; threads: THREE.Points[][]; hero: () => Pos; flash: HTMLDivElement } | null = null;
export function startSoak(from: Pos[], hero: () => Pos) {
  endSoak();
  soak = { t: 0, from, threads: from.map(() => plagueThreads(3)), hero, flash: flashDiv() };
}
export function endSoak() {
  if (!soak) return;
  for (const p of soak.threads.flat()) kitGroup.remove(p), p.geometry.dispose(), (p.material as THREE.Material).dispose();
  soak.flash.remove();
  soak = null;
}
// 매 프레임. 'flash' = 다 스며들어 검게 깜빡, 'end' = 끝
export function tickSoak(dt: number): 'flash' | 'end' | null {
  const s = soak;
  if (!s) return null;
  const was = s.t;
  s.t += dt;
  const t = s.t;
  const hero = s.hero();
  const pull = ramp(t, 0, SOAK.pull) * (1 - ramp(t, SOAK.flash, SOAK.flash + 0.5));
  const near = ramp(t, 0.6, SOAK.flash); // 실이 나오는 자리가 점점 주인공 쪽으로 좁혀 온다
  s.from.forEach((p, i) => {
    const at = { x: p.x + (hero.x - p.x) * near * 0.55, z: p.z + (hero.z - p.z) * near * 0.55 };
    flowThreads(s.threads[i], { ...at, y: 0.4 }, { x: hero.x, y: 1, z: hero.z }, t + i * 0.37, pull * 0.95);
    if (Math.floor(was * 5) !== Math.floor(t * 5) && t < SOAK.flash) burst(at.x, 0.4 + rnd(), at.z, 3, 0.6, [0x120a10, 0x3a0a12], -1, 0.8, true, 1.3); // 바닥에서 검은 것이 피어오른다
  });
  if (pull > 0.05) holdGlow(hero.x, hero.z, 0x8a1020, 4 * pull, 6);
  s.flash.style.opacity = String(t < SOAK.flash ? 0 : t < SOAK.flash + 0.12 ? 1 : Math.max(0, 1 - (t - SOAK.flash - 0.12) / 0.7) * 0.9);
  if (was < SOAK.flash && t >= SOAK.flash) {
    burst(hero.x, 1.0, hero.z, 40, 2.4, [0x1a0508, 0x6a0a14, 0xb01828], -1, 1, true, 1.4);
    shockwave(hero.x, hero.z, 2.4, 0x8a1020, 0.7);
    return 'flash';
  }
  if (was < SOAK.end && t >= SOAK.end) return endSoak(), 'end';
  return null;
}
