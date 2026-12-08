// 빛 루트(sim/light.ts) 그림. world를 읽기만 한다. 재료는 fxkit(불티·고리·옮겨 쓰는 빛·금빛 질감) — 설계 2026-12-07 §7-2
// 성역: 발밑에 금빛 문양이 천천히 돌며 따라오고, 원 안에서 금빛 불티가 피어오르고, 든 적 몸에서 금빛 불씨
// 빛의 사슬: 사슬 고리 띠가 이어진 적 사이 공중 1m에 살짝 늘어져 흔들린다. 나눌 때 빛 알갱이가 사슬을 타고 달려 금빛으로 튄다
// 빛벼림: 맞은 적 위에 금빛 칼빛 X + 불티(숫자는 render.ts가 금빛으로)
// 기도의 응답(강림): 하늘에서 빛기둥 → 1막 보스 크기의 기도하는 자가 내려꽂힌다(멈칫·흔들림) → 그 자리에서 빛의 사슬(곁 적들에게 빛줄)·
//   성검의 비(표식 → 하늘에서 성검이 꽂힘) → 끝에 기도하면 바닥이 금빛으로 차오르고 심판(넓은 금빛 폭발) → 빛 알갱이로 흩어진다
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

// 성검: 하늘에서 내리꽂히는 금빛 대검(0.15초 만에 꽂혀 잠시 박혀 있다). 벽이 된 칼은 zones.ts syncSwords가 세운다
const HOLY_BLADE = new THREE.BoxGeometry(0.16, 2.2, 0.38);
const HOLY_GUARD = new THREE.BoxGeometry(0.9, 0.1, 0.16);
function fallingSword(x: number, z: number) {
  const g = new THREE.Group();
  const mats = [basic(dotTexture(), 0xfff4d0), basic(dotTexture(), 0xffc860)].map((m) => ((m.map = null), (m.side = THREE.FrontSide), m));
  const blade = new THREE.Mesh(HOLY_BLADE, mats[0]);
  blade.position.y = 1.1;
  const guard = new THREE.Mesh(HOLY_GUARD, mats[1]);
  guard.position.y = 1.9;
  g.add(blade, guard);
  g.rotation.y = Math.PI / 4;
  add(g);
  const life = 2.2;
  flashes.push({ obj: g, mats, age: 0, life, tick: (k) => {
    const s = k * life;
    const fall = Math.min(1, s / 0.15); // 0.15초 만에 떨어져 꽂히고, 박힌 채 빛나다가 마지막 0.5초에 흐려진다
    g.position.set(x, 6 * (1 - fall * fall) - 0.35 * fall, z);
    for (const m of mats) (m as THREE.MeshBasicMaterial).opacity = Math.min(1, (life - s) / 0.5) * (fall < 1 ? 1 : 0.8 + 0.2 * Math.sin(s * 9));
  } });
}

// ── 기도하는 자(강림) ──
const PRAYER_SIZE = 1.5; // 1막 성소 5층의 위엄: 주인공보다 한참 크다
let prayer: Person | null = null;
const rays: Ribbon[] = []; // 빛의 사슬(기도하는 자 → 잇고 있는 적)
// 심판 기도: 바닥이 금빛으로 차오른다(넓은 원) + 곁의 밝은 테
const judgeFill = add(new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))) as THREE.Mesh;
const judgeEdge = add(new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))) as THREE.Mesh;
judgeFill.visible = judgeEdge.visible = false;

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
  rays.forEach((r) => (r.mesh.visible = false));
  judgeFill.visible = judgeEdge.visible = false;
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
    rays.forEach((r) => (r.mesh.visible = false));
    judgeFill.visible = judgeEdge.visible = false;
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
    } else if (f.kind === 'descend') {
      // 하늘이 열린다: 굵은 빛기둥이 위에서 꽂혀 내려온다(기도하는 자는 land에서 보인다)
      pillar(f.x, f.z, 3.6, 1.2);
      glowAt(f.x, f.z, 0xfff6dc, 30, 1.2, 12);
      burst(f.x, 2.5, f.z, 30, 2, [0xfff6dc, 0xffffff], -2, 1.2);
    } else if (f.kind === 'land') {
      // 내려꽂힘: 멈칫 + 흔들림, 금빛 충격파 둘, 흙먼지처럼 튀는 불티
      const r = LIGHT.answer.land.r;
      shockwave(f.x, f.z, r + 0.6, 0xfff0c0, 0.9);
      shockwave(f.x, f.z, r * 0.55, 0xffc860, 0.6);
      burst(f.x, 0.3, f.z, 60, 5, [0xfff6dc, 0xffd98a, 0xffb040, 0xffffff], 7, 2);
      glowAt(f.x, f.z, 0xfff0c0, 34, 1.0, 12);
      impact(6);
    } else if (f.kind === 'mark') mark(f.x, f.z, LIGHT.answer.rain.r, LIGHT.answer.rain.delay);
    else if (f.kind === 'sword') {
      fallingSword(f.x, f.z);
      shockwave(f.x, f.z, LIGHT.answer.rain.r + 0.5, 0xfff0c0, 0.5);
      burst(f.x, 0.3, f.z, 16, 3, [0xfff6dc, 0xffd98a, 0xffb040], 6, 1);
      glowAt(f.x, f.z, 0xfff0c0, 10, 0.5, 5);
      impact(1);
    } else if (f.kind === 'judge') {
      // 심판: 차오른 금빛이 한꺼번에 터진다 — 넓은 충격파, 화면 가득 번쩍임, 맞은 적마다 빛기둥
      const R = LIGHT.answer.judge.range;
      shockwave(f.x, f.z, R, 0xfff0c0, 1.1);
      shockwave(f.x, f.z, R * 0.55, 0xffd98a, 0.9);
      shockwave(f.x, f.z, R * 0.25, 0xffffff, 0.6);
      pillar(f.x, f.z, 5, 1.2);
      glowAt(f.x, f.z, 0xfff6dc, 60, 1.2, R + 6);
      let n = 0;
      for (const e of world.entities) {
        if (e.kind === 'hero' || e.state === 'dead' || Math.hypot(e.x - f.x, e.z - f.z) > R || n++ >= 16) continue;
        pillar(e.x, e.z, 1.4, 0.8);
        burst(e.x, 1, e.z, 10, 3, [0xfff6dc, 0xffd98a], 5, 1);
      }
      impact(8);
    } else if (f.kind === 'ascend') {
      pillar(f.x, f.z, 2.4, 1.2, false);
      burst(f.x, 1.2, f.z, 70, 1.8, [0xfff6dc, 0xffd98a], -3, 2.2); // 빛 알갱이로 흩어져 하늘로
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
  // 기도하는 자(내려꽂히는 순간부터 보인다). 그 자리에 서서 싸운다
  const P = L.prayer;
  const A = LIGHT.answer;
  if (P && P.landed) {
    prayer ??= scenePerson('prayer', P.x, P.z, PRAYER_SIZE);
    const k = P.pray ? 1 - P.t / A.judge.windup : 0; // 심판 기도가 얼마나 찼나
    prayer.set({ x: P.x, z: P.z, dir: dirIndex(P.facing), anim: P.raise > 0 ? 'attack' : 'stance', glow: 1.3 + 1.2 * k, alpha: Math.min(1, (A.t - P.t - A.land.at) / 0.15) });
    holdGlow(P.x, P.z, 0xffe7a0, 4 + 10 * k, 6 + 8 * k);
    if (P.raise > 0 && Math.floor((time - dt) * 20) !== Math.floor(time * 20)) burst(P.x, 3.2, P.z, 2, 0.8, [0xfff6dc, 0xffd98a], -1, 0.5); // 치켜든 성검 끝에 빛
    // 심판 기도: 바닥이 금빛으로 차오르고 위로 불티가 피어오른다
    judgeFill.visible = judgeEdge.visible = P.pray;
    if (P.pray) {
      judgeFill.position.set(P.x, 0.05, P.z);
      judgeEdge.position.set(P.x, 0.06, P.z);
      judgeFill.scale.setScalar(A.judge.range * (0.3 + 0.7 * k));
      judgeEdge.scale.setScalar(A.judge.range * (0.3 + 0.7 * k));
      (judgeFill.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.22 * k + 0.05 * Math.sin(time * 14);
      (judgeEdge.material as THREE.MeshBasicMaterial).opacity = 0.9;
      if (Math.floor((time - dt) * 30) !== Math.floor(time * 30)) {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * A.judge.range * (0.3 + 0.7 * k);
        burst(P.x + Math.sin(a) * r, 0.1, P.z + Math.cos(a) * r, 2, 0.5, [0xffe7a0, 0xfff6dc], -2, 2);
      }
    }
  } else {
    if (prayer && !P) prayer.remove(), (prayer = null);
    judgeFill.visible = judgeEdge.visible = false;
  }
  // 빛의 사슬: 기도하는 자의 가슴에서 잇고 있는 적마다 흔들리는 빛줄
  const tied = P?.landed ? P.links.map((id) => world.entities[id]).filter((e): e is Entity => !!e && e.state !== 'dead') : [];
  while (rays.length < tied.length) {
    const r = ribbon(streakTexture(), 0xfff2c8);
    (r.mesh.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
    add(r.mesh);
    rays.push(r);
  }
  rays.forEach((r, i) => {
    const e = tied[i];
    r.mesh.visible = !!e;
    if (!e || !P) return;
    layRibbon(r, P.x, P.z, e.x, e.z, 1.6, -0.2, 0.15 * Math.sin(time * 7 + i * 2), 0.22 + 0.06 * Math.sin(time * 23 + i), 1);
    (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.75 + 0.25 * Math.sin(time * 17 + i);
    if (Math.floor((time - dt) * 8) !== Math.floor(time * 8)) burst(e.x, 1, e.z, 2, 1.2, [0xffd98a, 0xfff6dc], 2, 0.6); // 빛줄이 닿은 적이 탄다
  });
}
