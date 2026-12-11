// 2회차 2막 엔딩: 루트의 힘으로 틈을 닫는 이벤트 그림(설계: docs/superpowers/specs/2026-12-11-loop2-rift-close-design.md, 시간표는 sim/riftclose.ts).
// main이 이벤트 시간 t를 넘기고 이 모듈은 그리기만 한다. 대화창이 떠 t가 멈춰도 몸의 기운·빛기둥은 계속 일렁인다.
// 빛: 발밑 문양·몸의 금빛 기운 → 틈 위 빛기둥 → 빛의 사슬이 틈 좌우를 번갈아 꿰며 올라간다 → 팽팽해지며 오므린다 → 꿰맨 자국이 빛 알갱이로
// 역병: 몸에서 검붉은 실(redeem.ts 보스 흡수와 같은 것)이 틈으로 → 틈을 휘감아 조인다 → 검게 깜빡 → 보랏빛을 머금고 몸으로 되돌아온다
import * as THREE from 'three';
import { RIFT_AUTO, type RiftKind } from '../sim/riftclose';
import { STITCH } from '../sim/stitch';
import { burst, chainTexture, dotTexture, glowAt, holdGlow, kitGroup, rnd, shockwave, sigilTexture } from './fxkit';
import { flashDiv, flowThreads, plagueThreads } from './redeem';
import { COS30 } from './sprites';

const C = STITCH.center;
const ramp = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const glowMat = (map: THREE.Texture, color: number) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });

// 몸 뒤에서 번지는 빛: 몸(불투명 판자)에 가려지게 깊이를 잰다. 바닥(가운데 높이 cy 아래)에 닿기 전에 흐려지고(잘린 선이 없다) 그 아래는 바닥에 깔린 빛(spill)이 이어받는다
function behind(w: number, h: number, cy: number, color: number) {
  const g = new THREE.PlaneGeometry(w, h, 1, 16);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.fill(THREE.MathUtils.smoothstep(p.getY(i) + cy, 0.15, 1.5), i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(g, Object.assign(glowMat(dotTexture(), color), { depthTest: true, vertexColors: true }));
}

// 틈 판(stitchfx tear)의 높이 y01(0~1)에서 월드 높이와 반폭: wardenfx 셰이더의 모양(아래가 뾰족, 위가 넓다)과 stitchfx의 크기
const H = 4.4;
function edge(y01: number, r: number): [number, number] {
  const k = r / STITCH.r0;
  const s = Math.min(1, Math.max(0, (1 - y01) / 0.22));
  return [Math.max(0.05, (y01 * H - 0.15) * (0.9 + k * 0.55)), 0.22 * y01 ** 0.85 * s * s * (3 - 2 * s) * Math.min(1, r / 0.8) * (H / 2) * (1.2 + k * 1.3)];
}

// 빛기둥: 가운데가 밝고 양옆이 부드럽다. 밑동은 바닥에 스미듯 흐려진다(가로선이 보이지 않게)
let beam: THREE.CanvasTexture | null = null;
function beamTexture() {
  if (beam) return beam;
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 256 });
  const g = c.getContext('2d')!;
  const d = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const u = Math.abs(x - 31.5) / 32;
    const a = (0.35 * Math.max(0, 1 - u) ** 2 + 0.65 * Math.exp(-u * u * 18)) * THREE.MathUtils.smoothstep(255 - y, 0, 60);
    d.data.set([255, 255, 255, Math.round(255 * a)], (y * 64 + x) * 4);
  }
  g.putImageData(d, 0, 0);
  return (beam = new THREE.CanvasTexture(c));
}

type Fx = {
  kind: RiftKind; hero: () => { x: number; z: number }; was: number; age: number; out: number; spark: number;
  sigil?: THREE.Mesh; aura?: THREE.Mesh; spill?: THREE.Mesh; coat?: THREE.Mesh; pillar?: THREE.Group; pool?: THREE.Mesh; plane?: THREE.Group; links: THREE.Mesh[]; needle?: THREE.Sprite;
  threads: THREE.Points[]; coil?: THREE.Points; flash?: HTMLDivElement;
};
let fx: Fx | null = null;

export function startRiftFx(kind: RiftKind, hero: () => { x: number; z: number }) {
  clearRiftFx();
  const f: Fx = { kind, hero, was: 0, age: 0, out: -1, spark: 0, links: [], threads: [] };
  const L = RIFT_AUTO.light;
  if (kind === 'light') {
    f.sigil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowMat(sigilTexture(), 0xffe0a0));
    f.sigil.rotation.x = -Math.PI / 2;
    f.aura = behind(3.4, 4.6, 1.2, 0xffb840);
    f.coat = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3), glowMat(dotTexture(), 0xffc860)); // 몸에 배어든 금빛
    f.coat.rotation.y = Math.PI / 4;
    kitGroup.add(f.coat);
    f.aura.rotation.y = Math.PI / 4;
    const h = 18 / COS30;
    f.pillar = new THREE.Group();
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), glowMat(dotTexture(), 0xffc860)); // 바닥에 고이는 빛(기둥 밑동을 감춘다)
    f.pillar.add(new THREE.Mesh(new THREE.PlaneGeometry(12, h), glowMat(beamTexture(), 0xffc860)), new THREE.Mesh(new THREE.PlaneGeometry(6, h), glowMat(beamTexture(), 0xffe8b0)), new THREE.Mesh(new THREE.PlaneGeometry(7, h), glowMat(beamTexture(), 0xffd98a)));
    f.pool = pool;
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(C, 0.05, C);
    pool.renderOrder = 2;
    kitGroup.add(pool);
    f.pillar.rotation.y = Math.PI / 4;
    f.pillar.children.forEach((m, i) => (m.renderOrder = i < 2 ? 4 : 7)); // 둘은 틈(5·6) 뒤에서, 하나는 틈 앞까지 옅게 감싼다
    f.plane = new THREE.Group(); // 틈 판과 같은 면
    f.plane.position.set(C, 0, C);
    f.plane.rotation.y = Math.PI / 4;
    for (let i = 0; i < L.n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: chainTexture(), transparent: true, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));
      m.renderOrder = 9;
      m.visible = false;
      f.links.push(m);
      f.plane.add(m);
    }
    f.needle = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xfff6dc, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    f.needle.renderOrder = 10;
    f.needle.visible = false;
    f.plane.add(f.needle);
    kitGroup.add(f.sigil, f.aura, f.pillar, f.plane);
  } else {
    f.aura = behind(5.4, 5.6, 1.6, 0xe01c30); // 왕의 등 뒤 붉은 빛: 검은 몸이 어둠에 묻히지 않게
    f.aura.rotation.y = Math.PI / 4;
    kitGroup.add(f.aura);
    f.threads = plagueThreads(11);
    f.threads.forEach((p) => ((p.renderOrder = 8), ((p.material as THREE.PointsMaterial).depthTest = false)));
    // 틈을 휘감는 기운: 나선으로 도는 점 줄 넷(한 덩어리)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COIL * ROPES * 3), 3));
    const col = new Float32Array(COIL * ROPES * 3);
    for (let i = 0; i < COIL * ROPES; i++) new THREE.Color(Math.floor(i / COIL) % 2 ? 0x1a0508 : 0xc01c30).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    f.coil = new THREE.Points(g, new THREE.PointsMaterial({ map: dotTexture(), vertexColors: true, size: 8, sizeAttenuation: false, toneMapped: false, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
    f.coil.frustumCulled = false;
    f.coil.renderOrder = 8;
    f.flash = flashDiv();
    kitGroup.add(f.coil);
  }
  f.spill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMat(dotTexture(), kind === 'light' ? 0xffb840 : 0xe01c30));
  f.spill.scale.setScalar(kind === 'light' ? 3.6 : 6);
  (f.spill.material as THREE.Material).depthTest = true;
  kitGroup.add(f.spill);
  fx = f;
}
const COIL = 170, ROPES = 4;

// 몸의 기운을 거둔다(패트롤이 사라진 뒤). 다 흐려지면 스스로 치운다
export const fadeRiftFx = () => void (fx && fx.out < 0 && (fx.out = 0));
export function clearRiftFx() {
  if (!fx) return;
  const f = fx;
  fx = null;
  for (const o of [f.sigil, f.aura, f.spill, f.coat, f.pillar, f.pool, f.plane, f.coil, ...f.threads]) {
    if (!o) continue;
    kitGroup.remove(o);
    o.traverse((m) => {
      if (m instanceof THREE.Mesh || m instanceof THREE.Points) m.geometry.dispose();
      if (m instanceof THREE.Mesh || m instanceof THREE.Points || m instanceof THREE.Sprite) (m.material as THREE.Material).dispose(); // 질감은 fxkit이 돌려 쓴다
    });
  }
  f.flash?.remove();
}

const opacity = (m: THREE.Object3D, o: number) => ((((m as THREE.Mesh).material as THREE.Material).opacity = o), (m.visible = o > 0.01));

// 매 프레임. t = 이벤트 시간(대화 중엔 그대로), r = 틈의 반지름
export function tickRiftFx(t: number, r: number, dt: number) {
  const f = fx;
  if (!f) return;
  const cross = (at: number) => f.was < at && t >= at;
  f.age += dt;
  if (f.out >= 0 && (f.out += dt) > 0.9) return clearRiftFx();
  const left = f.out < 0 ? 1 : 1 - f.out / 0.9;
  const hero = f.hero();
  const beat = (n: number) => Math.floor((f.age - dt) * n) !== Math.floor(f.age * n); // 1초에 n번
  if (f.kind === 'light') light(f, t, r, hero, left, cross, beat);
  else plague(f, t, r, hero, cross, beat);
  f.was = t;
}

type Cross = (at: number) => boolean;
type Beat = (n: number) => boolean;
function light(f: Fx, t: number, r: number, hero: { x: number; z: number }, left: number, cross: Cross, beat: Beat) {
  const L = RIFT_AUTO.light;
  const on = ramp(t, 0, 1.6) * left;
  // 발밑 문양과 몸을 감싸는 금빛 기운
  f.sigil!.position.set(hero.x, 0.05, hero.z);
  f.sigil!.rotation.z = f.age * 0.4;
  f.sigil!.scale.setScalar(0.4 + 1.8 * (1 - (1 - on) ** 2));
  opacity(f.sigil!, 0.85 * on * (0.85 + 0.15 * Math.sin(f.age * 3)));
  f.aura!.position.set(hero.x - 0.2, 1.2, hero.z - 0.2);
  f.coat!.position.set(hero.x + 0.1, 1.1, hero.z + 0.1);
  f.spill!.position.set(hero.x, 0.04, hero.z);
  opacity(f.coat!, (0.5 + 0.1 * Math.sin(f.age * 4)) * on);
  opacity(f.spill!, 0.6 * on);
  f.aura!.scale.set(1 + 0.06 * Math.sin(f.age * 5), 1 + 0.05 * Math.sin(f.age * 3.3), 1);
  opacity(f.aura!, 0.8 * on);
  if (on > 0.2 && beat(16)) {
    const a = rnd() * Math.PI * 2, d = 0.3 + rnd() * 1.1 * on;
    burst(hero.x + Math.sin(a) * d, 0.1 + rnd() * 0.5, hero.z + Math.cos(a) * d, 1, 0.5, [0xffe7a0, 0xfff6dc, 0xffc860], -2.2, 1.8, false, 1.3);
  }
  if (cross(0.05)) shockwave(hero.x, hero.z, 2.6, 0xffd98a, 0.9);
  if (cross(1.2)) shockwave(hero.x, hero.z, 3.2, 0xfff0c0, 0.9), glowAt(hero.x, hero.z, 0xffe7a0, 16, 0.9, 8);
  // 틈 위 빛기둥: 위에서 꽂힌다
  const p = ramp(t, L.pillar, L.pillar + 0.2), pOut = 1 - ramp(t, L.sealed + 0.3, L.end);
  const h = 18 / COS30;
  f.pillar!.scale.set(0.8 + 0.2 * p + 0.04 * Math.sin(f.age * 9), Math.max(0.01, p), 1);
  f.pillar!.position.set(C - 0.05, h - (h / 2) * p - 1.2, C - 0.05);
  const hum = (0.88 + 0.12 * Math.sin(f.age * 11)) * p * pOut;
  opacity(f.pillar!.children[0], 0.7 * hum);
  opacity(f.pillar!.children[1], 0.95 * hum);
  opacity(f.pillar!.children[2], 0.3 * hum);
  opacity(f.pool!, 0.55 * hum);
  if (cross(L.pillar + 0.15)) {
    shockwave(C, C, 7, 0xfff0c0, 1.0);
    shockwave(C, C, 4, 0xffc860, 0.7);
    burst(C, 0.3, C, 60, 5.5, [0xfff6dc, 0xffd98a, 0xffb040, 0xffffff], 7, 2, false, 1.4);
    glowAt(C, C, 0xfff6dc, 46, 1.4, 18);
  }
  if (p * pOut > 0.2) {
    holdGlow(C, C, 0xffe0a0, 14 * pOut, 14);
    if (beat(12)) burst(C + (rnd() - 0.5) * 4, 0.2, C + (rnd() - 0.5) * 4, 1, 0.6, [0xffe7a0, 0xfff6dc], -2.5, 2, false, 1.2);
  } else if (on > 0) holdGlow(hero.x, hero.z, 0xffd98a, 6 * on, 7);
  // 사슬: 아래에서 위로 좌우를 번갈아 꿴다. 틈이 오므라들면 땀 자리도 함께 모인다
  const pt = (i: number): [number, number] => {
    const [y, w] = edge(0.1 + (0.76 * i) / L.n, r);
    const tight = ramp(t, L.tight, L.sealed);
    return [(i % 2 ? 1 : -1) * ((w + 0.42) * (1 - tight) + 0.16 * tight), y];
  };
  const gone = 1 - ramp(t, L.sealed + 0.5, L.end);
  f.links.forEach((m, i) => {
    const k = ramp(t, L.chain + i * L.every, L.chain + (i + 0.7) * L.every);
    m.visible = k > 0 && gone > 0.01;
    if (!m.visible) return;
    const [a, b] = [pt(i), pt(i + 1)];
    const e = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    const len = Math.hypot(e[0] - a[0], e[1] - a[1]) || 0.01;
    const hum = t > L.tight && t < L.sealed ? 0.05 * Math.sin(f.age * 60 + i * 2) : 0; // 팽팽하게 떤다
    m.position.set((a[0] + e[0]) / 2, (a[1] + e[1]) / 2 + hum, 0.03);
    m.rotation.z = Math.atan2(e[1] - a[1], e[0] - a[0]);
    m.scale.set(len, 0.52, 1);
    const uv = m.geometry.getAttribute('uv') as THREE.BufferAttribute;
    const rep = len / 0.9;
    uv.setX(1, rep), uv.setX(3, rep);
    uv.needsUpdate = true;
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.setScalar(1.35 + 0.9 * ramp(t, L.tight, L.sealed)); // 당길수록 하얗게 달아오른다
    mat.opacity = gone;
  });
  const i = Math.floor((t - L.chain) / L.every);
  f.needle!.visible = t >= L.chain - 0.5 && i < L.n;
  if (f.needle!.visible) {
    const fall = ramp(t, L.chain - 0.5, L.chain);
    const k = i < 0 ? 0 : ramp(t, L.chain + i * L.every, L.chain + (i + 0.7) * L.every);
    const [a, b] = [pt(Math.max(0, i)), pt(Math.max(0, i) + 1)];
    f.needle!.position.set(a[0] + (b[0] - a[0]) * k, i < 0 ? a[1] + (1 - fall * fall) * 8 : a[1] + (b[1] - a[1]) * k, 0.06); // 빛기둥을 타고 내려와 바늘처럼 앞장선다
    f.needle!.scale.setScalar(0.9 + 0.15 * Math.sin(f.age * 30));
  }
  for (let j = 0; j < L.n; j++) if (cross(L.chain + (j + 0.7) * L.every)) {
    const [x, y] = pt(j + 1);
    burst(C + x * Math.SQRT1_2, y, C - x * Math.SQRT1_2, 9, 2.2, [0xfff6dc, 0xffd98a, 0xffb040], 5, 0.5, false, 1.2);
  }
  if (cross(L.sealed)) {
    for (let j = 0; j < 7; j++) burst(C, 0.5 + j * 0.8, C, 10, 3, [0xfff6dc, 0xffd98a, 0xffffff], 3, 0.6, false, 1.3);
    shockwave(C, C, 9, 0xfff0c0, 1.2);
    glowAt(C, C, 0xfff6dc, 60, 1.4, 20);
  }
  if (t > L.sealed + 0.5 && t < L.end && beat(30)) burst(C + (rnd() - 0.5) * 0.4, 0.4 + rnd() * 5, C + (rnd() - 0.5) * 0.4, 3, 0.6, [0xfff6dc, 0xffd98a], -2, 1.2, false, 1.2); // 꿰맨 자국이 흩어진다
}

const VIOLET = new THREE.Color(0x9a3cff);
function plague(f: Fx, t: number, r: number, hero: { x: number; z: number }, cross: Cross, beat: Beat) {
  const P = RIFT_AUTO.plague;
  const mid = { x: C, y: 2.4, z: C };
  const chest = { x: hero.x, y: 1.3, z: hero.z };
  const king = ramp(t, 0.6, 1.8) * (1 - ramp(f.out, 0, 0.9));
  f.aura!.position.set(hero.x - 0.3, 1.6, hero.z - 0.3);
  f.spill!.position.set(hero.x, 0.04, hero.z);
  opacity(f.spill!, 0.7 * king);
  f.aura!.scale.set(1 + 0.08 * Math.sin(f.age * 4), 1 + 0.06 * Math.sin(f.age * 2.7), 1);
  opacity(f.aura!, (0.75 + 0.25 * ramp(t, P.roar, P.roar + 0.2) * (1 - ramp(t, P.calm, P.calm + 1))) * king);
  if (king > 0.3 && beat(10)) burst(hero.x + (rnd() - 0.5) * 1.4, 0.2 + rnd() * 1.5, hero.z + (rnd() - 0.5) * 1.4, 1, 0.5, [0xff3040, 0xb01828], -2, 1.4, false, 1.2);
  // 포효: 왕의 포효(blightfx)에 더해 틈까지 닿는 붉은 물결
  for (const [d, rad, c] of [[0.1, 8, 0xd0203a], [0.45, 11, 0x801018], [0.8, 14, 0x601020]]) if (cross(P.roar + d)) shockwave(hero.x, hero.z, rad, c, 1.1);
  const out = ramp(t, P.thread, P.thread + 1) * (1 - ramp(t, P.sealed - 0.2, P.sealed));
  const back = ramp(t, P.back - 0.4, P.back) * (1 - ramp(t, P.end - 0.5, P.end));
  if (cross(P.sealed)) for (const p of f.threads) if (p.userData.red ??= (p.material as THREE.PointsMaterial).color.r > 0.3) (p.material as THREE.PointsMaterial).color.copy(VIOLET); // 틈의 보랏빛을 머금었다
  if (t < P.sealed) flowThreads(f.threads, chest, mid, f.age, 0.95 * out);
  else flowThreads(f.threads, mid, chest, f.age, 0.95 * back);
  if (out > 0.1) {
    holdGlow(hero.x, hero.z, 0xb01828, 5 * out, 7);
    if (beat(14)) burst(hero.x + (rnd() - 0.5) * 0.8, 0.5 + rnd() * 1.4, hero.z + (rnd() - 0.5) * 0.8, 2, 0.9, [0x0a0204, 0x3a0a12, 0xb01828], -1.5, 0.8, true, 2);
  } else if (back > 0.1) holdGlow(C, C, 0x8a30e0, 5 * back, 8);
  else if (king > 0) holdGlow(hero.x + 0.8, hero.z + 0.8, 0xff4040, 5 * king, 6);
  // 휘감는 기운: 틈 둘레를 나선으로 돈다. 틈이 줄면 같이 조인다
  const wrap = ramp(t, P.thread + 1.4, P.wrap) * (1 - ramp(t, P.sealed, P.sealed + 0.3));
  const a = f.coil!.geometry.getAttribute('position') as THREE.BufferAttribute;
  if (wrap > 0) for (let j = 0; j < ROPES; j++) for (let i = 0; i < COIL; i++) {
    const u = (i / COIL + f.age * 0.12 + j / ROPES) % 1;
    const [y, w] = edge(0.06 + 0.9 * u, r);
    const ang = u * Math.PI * (4 + j * 0.7) + (j / ROPES) * Math.PI * 2 - f.age * 3.2; // 줄마다 감기는 촘촘함이 달라 서로 엇갈린다
    const sx = Math.cos(ang) * (w + 0.4 + 0.18 * Math.sin(f.age * 2.3 + j * 2 + u * 9));
    a.setXYZ(j * COIL + i, C + sx * Math.SQRT1_2 + Math.sin(ang) * 0.5, y + 0.35 * Math.sin(ang * 0.5 + j), C - sx * Math.SQRT1_2 + Math.sin(ang) * 0.5);
  }
  a.needsUpdate = true;
  opacity(f.coil!, 0.95 * wrap);
  for (const at of P.squeeze) if (cross(at)) {
    burst(C, 2.4, C, 26, 4, [0xff3040, 0x801018, 0x9a3cff], 5, 0.5, false, 1.4);
    shockwave(C, C, 5, 0xd0203a, 0.6);
    glowAt(C, C, 0xff2030, 14, 0.5, 10);
  }
  if (cross(P.sealed)) {
    burst(C, 2, C, 50, 4.5, [0x1a0508, 0x6a0a14, 0x9a3cff, 0xb01828], 4, 0.8, true, 1.8);
    shockwave(C, C, 7, 0x9a3cff, 0.9);
  }
  f.flash!.style.opacity = String(t < P.sealed ? 0 : Math.max(0, 1 - Math.max(0, t - P.sealed - 0.12) / 0.6)); // 검게 한 번 깜빡
  if (cross(P.end - 0.4)) burst(hero.x, 1.2, hero.z, 30, 2.2, [0x1a0508, 0x6a0a14, 0x9a3cff], -1, 1, true, 1.5), shockwave(hero.x, hero.z, 2, 0x9a3cff, 0.7);
}
