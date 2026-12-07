// 빛 루트(sim/light.ts) 그림. world를 읽기만 한다. 재료는 fxkit(불티·고리·옮겨 쓰는 빛·금빛 질감) — 설계 2026-12-07 §7-2
// 성역: 발밑에 금빛 문양이 천천히 돌며 따라오고, 원 안에서 금빛 불티가 피어오르고, 든 적 몸에서 금빛 불씨
// 빛의 사슬: 사슬 고리 띠가 이어진 적 사이 공중 1m에 살짝 늘어져 흔들린다. 나눌 때 빛 알갱이가 사슬을 타고 달려 금빛으로 튄다
// 빛벼림: 맞은 적 위에 금빛 칼빛 X + 불티(숫자는 render.ts가 금빛으로)
// 기도의 응답: 하늘에서 빛기둥 → 고리 둘 + 불티 + 멈칫 → 후광 두른 기도하는 자. 빛줄·빛기둥으로 싸우고 15초 뒤 빛 알갱이로 흩어진다
import * as THREE from 'three';
import type { Entity, World } from '../sim/rules';
import { LIGHT, type LightFx } from '../sim/light';
import { burst, chainTexture, dotTexture, glowAt, holdGlow, pillarTexture, rnd, shockwave, sigilTexture, streakTexture } from './fxkit';
import { impact } from './feel';
import { scenePerson, type Person } from './props';
import { COS30, dirIndex } from './sprites';

export const lightGroup = new THREE.Group();
let seen = -1;
const add = (m: THREE.Object3D) => (lightGroup.add(m), m);
const basic = (map: THREE.Texture, color = 0xffffff) => new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });

// ── 성역: 바닥 문양(돈다) ──
const sigil = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), basic(sigilTexture(), 0xffe0a0))) as THREE.Mesh;
sigil.rotation.x = -Math.PI / 2;
sigil.visible = false;
let sparkT = 0;

// ── 빛의 사슬: 띠(이어진 적 둘 사이마다 하나) ──
const SEG = 14;
type Ribbon = { mesh: THREE.Mesh; pos: THREE.BufferAttribute; uv: THREE.BufferAttribute };
function ribbon(map: THREE.Texture, color = 0xffffff): Ribbon {
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3);
  const uv = new THREE.BufferAttribute(new Float32Array((SEG + 1) * 2 * 2), 2);
  const idx: number[] = [];
  for (let i = 0; i < SEG; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  g.setAttribute('position', pos).setAttribute('uv', uv).setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return { mesh, pos, uv };
}
// a → b, 높이 h에서 sag만큼 늘어지고 흔들린다. 폭 = 세로(화면에서 띠로 보인다), 무늬는 길이에 맞춰 되풀이
const curve = (ax: number, az: number, bx: number, bz: number, h: number, sag: number, sway: number, u: number): [number, number, number] => {
  const s = Math.sin(Math.PI * u);
  const [dx, dz] = [bx - ax, bz - az];
  const len = Math.hypot(dx, dz) || 1;
  return [ax + dx * u + (-dz / len) * sway * s, h - sag * s, az + dz * u + (dx / len) * sway * s];
};
function layRibbon(r: Ribbon, ax: number, az: number, bx: number, bz: number, h: number, sag: number, sway: number, width: number, rep: number) {
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    const [x, y, z] = curve(ax, az, bx, bz, h, sag, sway, u);
    r.pos.setXYZ(2 * i, x, y + width / 2, z);
    r.pos.setXYZ(2 * i + 1, x, y - width / 2, z);
    r.uv.setXY(2 * i, u * rep, 1);
    r.uv.setXY(2 * i + 1, u * rep, 0);
  }
  r.pos.needsUpdate = r.uv.needsUpdate = true;
}
const chains: Ribbon[] = [];
const runners: { s: THREE.Sprite; f: LightFx }[] = [];

// ── 빛벼림 X·빛줄·빛기둥: 잠깐 떠 있다 사라지는 것들 ──
type Flash = { obj: THREE.Object3D; mats: THREE.Material[]; age: number; life: number; tick?: (k: number) => void };
const flashes: Flash[] = [];
function slashX(x: number, z: number) {
  const g = new THREE.Group();
  const mats: THREE.Material[] = [];
  for (const a of [0.75, -0.75]) {
    const m = basic(streakTexture(), 0xfff0c0);
    mats.push(m);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.28), m);
    p.rotation.z = a;
    g.add(p);
  }
  g.rotation.y = Math.PI / 4; // 카메라 쪽을 본다
  g.position.set(x, 1.05, z);
  add(g);
  flashes.push({ obj: g, mats, age: 0, life: 0.32, tick: (k) => g.scale.setScalar(0.6 + 0.6 * Math.min(1, k * 4)) });
}
function beam(ax: number, az: number, ay: number, bx: number, bz: number, by: number, life: number, width: number) {
  const r = ribbon(streakTexture(), 0xfff2c8);
  (r.mesh.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    const [x, y, z] = [ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u];
    r.pos.setXYZ(2 * i, x, y + width / 2, z);
    r.pos.setXYZ(2 * i + 1, x, y - width / 2, z);
    r.uv.setXY(2 * i, u, 1);
    r.uv.setXY(2 * i + 1, u, 0);
  }
  add(r.mesh);
  flashes.push({ obj: r.mesh, mats: [r.mesh.material as THREE.Material], age: 0, life });
}
function pillar(x: number, z: number, w: number, life: number, grow = true) {
  const g = new THREE.Group();
  const mats = [basic(pillarTexture(), 0xfff4d0), basic(pillarTexture(), 0xffc860)];
  const h = 16 / COS30;
  const core = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats[0]);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.2, h), mats[1]);
  g.add(halo, core);
  g.rotation.y = Math.PI / 4;
  g.position.set(x, h / 2, z);
  add(g);
  flashes.push({ obj: g, mats, age: 0, life, tick: (k) => {
    const drop = grow ? Math.min(1, k * 5) : 1; // 위에서 꽂힌다
    g.scale.set(1 + 0.25 * k, drop, 1);
    g.position.y = h - (h / 2) * drop;
    mats[1].opacity = 0.45 * (1 - k);
  } });
}
// 빛기둥 예고: 바닥에 부드러운 금빛 원이 차오른다(예고 표시만 도형)
function mark(x: number, z: number, r: number, life: number) {
  const m = new THREE.MeshBasicMaterial({ map: dotTexture(), color: 0xffd98a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), m);
  p.rotation.x = -Math.PI / 2;
  p.position.set(x, 0.05, z);
  add(p);
  flashes.push({ obj: p, mats: [m], age: 0, life, tick: (k) => (m.opacity = 0.25 + 0.5 * k) });
}

// ── 기도하는 자 ──
let prayer: Person | null = null;
let castT = 0;

// 새 층(setWorld): 번호가 처음부터 다시 센다
export function resetLightFx() {
  seen = -1;
  clearLightFx();
}
export function clearLightFx() {
  for (const f of flashes.splice(0)) lightGroup.remove(f.obj), f.mats.forEach((m) => m.dispose());
  for (const r of runners.splice(0)) lightGroup.remove(r.s), r.s.material.dispose();
  prayer?.remove();
  prayer = null;
}

export function lightFx(world: World, time: number, dt = 1 / 60) {
  const L = world.lit;
  const hero = world.entities[0];
  // 잠깐 것들
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i];
    f.age += dt;
    const k = Math.min(1, f.age / f.life);
    for (const m of f.mats) (m as THREE.MeshBasicMaterial).opacity = 1 - k * k;
    f.tick?.(k); // 자기 방식으로 덮어쓸 수 있다(빛기둥 바깥 빛·예고 원)
    if (f.age >= f.life) lightGroup.remove(f.obj), f.mats.forEach((m) => m.dispose()), flashes.splice(i, 1);
  }
  if (!L || world.route !== 'light') {
    sigil.visible = false;
    chains.forEach((c) => (c.mesh.visible = false));
    if (prayer) prayer.remove(), (prayer = null);
    return;
  }
  // 성역
  const S = L.sanctum;
  sigil.visible = !!S;
  if (S) {
    const fade = Math.min(1, S.t / 0.6);
    sigil.position.set(hero.x, 0.04, hero.z);
    sigil.scale.setScalar(S.r);
    sigil.rotation.z = time * 0.35;
    (sigil.material as THREE.MeshBasicMaterial).opacity = 0.8 * fade * (0.85 + 0.15 * Math.sin(time * 3));
    holdGlow(hero.x, hero.z, 0xffd98a, 3.5 * fade, S.r + 3);
    if ((sparkT -= dt) <= 0) {
      sparkT = 0.09;
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * S.r;
      burst(hero.x + Math.sin(a) * r, 0.1, hero.z + Math.cos(a) * r, 1, 0.4, [0xffe7a0, 0xfff6dc], -1.4, 1.4); // 위로 피어오르는 불티
      for (const e of world.entities) if (e !== hero && e.state !== 'dead' && Math.hypot(e.x - hero.x, e.z - hero.z) <= S.r && rnd() < 0.35) burst(e.x, 0.6 + rnd() * 0.8, e.z, 1, 0.5, [0xffc860, 0xffe7a0], -0.8, 0.6); // 든 적이 탄다
    }
  }
  // 빛의 사슬: 이어진 순서대로 둘씩
  const linked = L.links.map((l) => world.entities[l.id]).filter((e): e is Entity => !!e && e.state !== 'dead');
  while (chains.length < linked.length - 1) {
    const r = ribbon(chainTexture(), 0xfff0c8);
    (r.mesh.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending; // 어두운 바닥 위에서 빛난다
    add(r.mesh);
    chains.push(r);
  }
  chains.forEach((c, i) => {
    const [a, b] = [linked[i], linked[i + 1]];
    c.mesh.visible = !!a && !!b;
    if (!a || !b) return;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    layRibbon(c, a.x, a.z, b.x, b.z, 1.0, 0.18 + 0.04 * len, 0.12 * Math.sin(time * 2.6 + i), 0.32, Math.max(1, len / 0.5));
  });
  for (const f of L.fx) {
    if (f.id <= seen) continue;
    seen = f.id;
    if (f.kind === 'wave') {
      // 성수: 금빛 치유 빛 + 퍼지는 고리 + 잠깐 밝아짐
      shockwave(f.x, f.z, S ? S.r : 3, 0xffd98a, 0.7);
      burst(f.x, 0.4, f.z, 26, 2.2, [0xffe7a0, 0xfff6dc, 0xffc860], -2, 1.2);
      glowAt(f.x, f.z, 0xffd98a, 14, 0.7);
    } else if (f.kind === 'forge') {
      slashX(f.x, f.z);
      burst(f.x, 1.0, f.z, 7, 1.8, [0xfff6dc, 0xffd98a, 0xffb040], 6, 0.5);
    } else if (f.kind === 'share') {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xfff1c4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      s.scale.setScalar(0.45);
      add(s);
      runners.push({ s, f: { ...f, age: 0 } });
    } else if (f.kind === 'ray') {
      beam(f.x, f.z, 1.5, f.tx!, f.tz!, 0.9, 0.3, 0.3);
      burst(f.tx!, 0.9, f.tz!, 8, 2, [0xfff6dc, 0xffd98a], 4, 0.6);
      castT = 0.6;
    } else if (f.kind === 'mark') mark(f.x, f.z, LIGHT.answer.pillar.r, LIGHT.answer.pillar.tell);
    else if (f.kind === 'pillar') {
      pillar(f.x, f.z, 2.2, 0.9);
      shockwave(f.x, f.z, LIGHT.answer.pillar.r + 0.4, 0xfff0c0, 0.6);
      shockwave(f.x, f.z, LIGHT.answer.pillar.r * 0.6, 0xffc860, 0.45);
      burst(f.x, 0.3, f.z, 34, 3.4, [0xfff6dc, 0xffd98a, 0xffb040], 5, 1.3);
      glowAt(f.x, f.z, 0xfff0c0, 22, 0.8, 9);
      impact(2);
    } else if (f.kind === 'descend') {
      pillar(f.x, f.z, 2.6, 1.4);
      shockwave(f.x, f.z, 2.4, 0xfff0c0, 0.8);
      shockwave(f.x, f.z, 1.4, 0xffd98a, 0.6);
      burst(f.x, 0.4, f.z, 40, 3, [0xfff6dc, 0xffd98a, 0xffffff], 3, 1.4);
      glowAt(f.x, f.z, 0xfff6dc, 26, 1.2, 10);
      impact(2);
    } else if (f.kind === 'ascend') {
      pillar(f.x, f.z, 1.8, 1.2, false);
      burst(f.x, 0.8, f.z, 46, 1.6, [0xfff6dc, 0xffd98a], -3, 1.8); // 빛 알갱이로 흩어져 하늘로
    }
  }
  // 사슬을 타고 달리는 빛 알갱이(0.3초)
  for (let i = runners.length - 1; i >= 0; i--) {
    const r = runners[i];
    r.f.age += dt;
    const u = Math.min(1, r.f.age / 0.3);
    const [x, y, z] = curve(r.f.x, r.f.z, r.f.tx!, r.f.tz!, 1.0, 0.25, 0, u);
    r.s.position.set(x, y, z);
    if (u >= 1) {
      burst(r.f.tx!, 1.0, r.f.tz!, 6, 1.6, [0xfff1c4, 0xffd98a], 5, 0.5);
      lightGroup.remove(r.s);
      r.s.material.dispose();
      runners.splice(i, 1);
    }
  }
  // 기도하는 자(내려온 뒤 0.5초부터 보인다)
  const P = L.prayer;
  if (P && P.t < LIGHT.answer.t - 0.5) {
    prayer ??= scenePerson('prayer', P.x, P.z);
    const moving = Math.hypot(P.x - hero.x, P.z - hero.z) > LIGHT.answer.side + 0.5;
    castT -= dt;
    prayer.set({ x: P.x, z: P.z, dir: dirIndex(P.facing), anim: castT > 0 ? 'attack' : moving ? 'move' : 'stance', glow: 1.2, alpha: Math.min(1, (LIGHT.answer.t - 0.5 - P.t) / 0.5, P.t / 0.6) });
    holdGlow(P.x, P.z, 0xffe7a0, 2.5, 4);
  } else if (prayer && !P) prayer.remove(), (prayer = null);
}
