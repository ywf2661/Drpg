// 2회차 국왕의 새 패턴 그림(sim/kingraid2.ts, 설계 §5-1·§7-1):
//   검은 해일 — 출발 줄에 붉은 예고선(틈 자리는 비운다) → 틈 양쪽에서 부피 있는 검은 물결이 밀려오며 물마루에서 검붉은 물보라
//   쓰러진 행렬 사람(야영지 사람 그림을 눕힌다) — 역병 엔딩에서 일어나 달아난다
// 단색 도형은 예고에만 쓴다(규칙 1). 팔은 검은 관(TubeGeometry) + 붉은 핏줄 결.
import * as THREE from 'three';
import { kingState } from '../sim/kingraid';
import { royal2, ROYAL2, type Folk } from '../sim/kingraid2';
import type { World } from '../sim/rules';
import { burst, glowAt, rnd, shockwave } from './fxkit';
import { impact, pause, rumble } from './feel';
import { scenePerson, type Person, type PersonLook } from './props';
import { KLIGHT, lightKing } from '../sim/kinglight';
import { KING_POSES, makeKingRig, mix, poseKing, REST, type KingRig } from './kingmodel';
import { streakTexture } from './fxkit';
import { dirIndex } from './sprites';
import { plaguePhase } from './kingfx3';

export const king2Group = new THREE.Group();
export const canvasTex = (w: number, h: number, paint: (x: CanvasRenderingContext2D) => void) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
let texs: { wave: THREE.Texture; vein: THREE.Texture } | null = null;
export function textures() {
  if (texs) return texs;
  // 검은 물결의 결: 물마루에서 등을 타고 흘러내리는 밝고 어두운 물줄기(세로 = 단면을 따라, 가로 = 물결 줄을 따라)
  const wave = canvasTex(128, 128, (x) => {
    x.fillStyle = 'rgb(210,210,210)';
    x.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 12; k++) {
      const px = (k * 53) % 128, light = k % 3 === 0;
      x.strokeStyle = light ? 'rgba(255,255,255,0.7)' : 'rgba(120,120,120,0.5)';
      x.lineWidth = light ? 1.5 : 2 + (k % 4);
      x.beginPath();
      for (let py = 0; py <= 128; py += 8) x[py ? 'lineTo' : 'moveTo'](px + Math.sin(py * 0.08 + k) * 4, py);
      x.stroke();
    }
  });
  wave.wrapS = wave.wrapT = THREE.RepeatWrapping;
  // 팔의 결: 검은 바탕에 팔을 따라 흐르는 붉은 핏줄(가로 = 팔 길이, 세로 = 둘레)
  const vein = canvasTex(256, 64, (x) => {
    x.fillStyle = '#0a0508';
    x.fillRect(0, 0, 256, 64);
    x.strokeStyle = 'rgba(190,24,40,0.85)';
    x.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) {
      x.beginPath();
      let py = 10 + k * 20;
      x.moveTo(0, py);
      for (let px = 0; px <= 256; px += 16) x.lineTo(px, (py += Math.sin(px * 0.09 + k * 2) * 3));
      x.stroke();
    }
  });
  vein.wrapS = vein.wrapT = THREE.RepeatWrapping;
  return (texs = { wave, vein });
}

const warnMat = () => new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const warnLines: THREE.Mesh[] = [];

// ── 검은 해일의 몸통 ──
// 판자 대신 부피 있는 물결 한 덩어리(틈 양쪽에 하나씩): 단면을 물결 줄을 따라 늘어뜨린 면.
// 단면(u = 밀려가는 쪽 m, 앞머리 = 0 / y = 높이): 뒤로 길게 깔린 얕은 물 → 솟은 등 → 물마루의 검붉은 거품 줄 → 앞으로 말린 입술 → 시커먼 앞면 → 발치 물보라.
// 어느 쪽에서 와도 위에서 내려다보는 카메라엔 등(면)이 보이고, 틈 쪽 끝은 단면으로 막아 물결 모양이 드러난다.
// 맞는 자리(앞머리 ±band)는 그대로, 등은 지나간 자리에 깔리고 꼬리로 갈수록 옅어진다(플레이를 가리지 않게)
const PROFILE: [u: number, y: number, rgb: number, a: number][] = [
  [-4.6, 0.02, 0x06040a, 0],
  [-3.7, 0.12, 0x0a0610, 0.25],
  [-2.8, 0.3, 0x0e0814, 0.45],
  [-1.9, 0.6, 0x140a1a, 0.65],
  [-1.1, 0.98, 0x1a0c20, 0.82],
  [-0.45, 1.35, 0x221024, 0.9],
  [0.05, 1.6, 0x3a1020, 0.95], // 물마루
  [0.38, 1.6, 0xc82c3c, 0.95], // 검붉은 거품 줄(가늘게)
  [0.62, 1.48, 0x5a1020, 0.95],
  [0.74, 1.3, 0x200810, 0.95], // 말린 입술 끝
  [0.52, 1.08, 0x040204, 0.95],
  [0.36, 0.72, 0x07030a, 0.95], // 앞면
  [0.42, 0.32, 0x0c0610, 0.92],
  [0.6, 0.02, 0x3a0c18, 0.85], // 발치
];
const K = PROFILE.length, COLS = 36;
const PROF_COL = PROFILE.map(([, , c]) => new THREE.Color(c));
const CAP = THREE.ShapeUtils.triangulateShape(PROFILE.map(([u, y]) => new THREE.Vector2(u, y)), []);
const WAVE_MAT = new THREE.MeshBasicMaterial({ map: null, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const bodies: THREE.Mesh[] = [];
function waveBody(i: number) {
  return (bodies[i] ??= (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COLS * K * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(COLS * K * 4), 4));
    const uv = new Float32Array(COLS * K * 2);
    const idx: number[] = [];
    for (let c = 0; c < COLS; c++)
      for (let k = 0; k < K; k++) {
        uv[(c * K + k) * 2 + 1] = k / (K - 1);
        if (c < COLS - 1 && k < K - 1) { const a = c * K + k; idx.push(a, a + K, a + 1, a + 1, a + K, a + K + 1); }
      }
    for (const [a, b, d] of CAP) idx.push(a, b, d, (COLS - 1) * K + a, (COLS - 1) * K + d, (COLS - 1) * K + b); // 양 끝 단면
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    WAVE_MAT.map = textures().wave;
    const m = new THREE.Mesh(g, WAVE_MAT);
    m.frustumCulled = false;
    m.renderOrder = 3;
    king2Group.add(m);
    return m;
  })());
}
// 물결 한 덩어리: 출발 줄 가운데 (t.x, t.z)에서 front만큼 밀려온 앞머리, 옆으로 s0~s1 m. outer0/outer1: 그 끝이 들판 바깥 끝(틈 쪽이 아님)이면 낮춘다
function drawBody(m: THREE.Mesh, t: { x: number; z: number; dx: number; dz: number }, front: number, s0: number, s1: number, outer0: boolean, outer1: boolean, fade: number, time: number) {
  const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute, col = m.geometry.getAttribute('color') as THREE.BufferAttribute, uv = m.geometry.getAttribute('uv') as THREE.BufferAttribute;
  const [px, pz] = [-t.dz, t.dx];
  const grow = Math.min(1, (front + 0.4) / 2.5); // 출발 줄에서 솟아오른다
  const tail = Math.min(1, (front + 0.6) / 4.6); // 꼬리는 출발 줄 뒤로 넘어가지 않게
  for (let c = 0; c < COLS; c++) {
    const s = s0 + ((s1 - s0) * c) / (COLS - 1);
    const fromEnd = Math.min(outer0 ? s - s0 : 9, outer1 ? s1 - s : 9);
    const h = grow * (0.4 + 0.6 * Math.min(1, fromEnd / 1.6)) * (1 + 0.1 * Math.sin(s * 0.7 + time * 3)); // 바깥 끝만 낮게, 물마루는 줄 따라 출렁
    const lean = 0.12 * Math.sin(s * 0.45 - time * 2.2); // 물마루가 앞뒤로 조금씩 엇갈린다
    for (let k = 0; k < K; k++) {
      const [u0, y0, , a] = PROFILE[k];
      const u = (u0 < 0 ? u0 * tail : u0) + lean * (y0 / 1.6);
      const y = y0 * h + (u0 < -0.3 ? 0.05 * Math.sin(u0 * 2.4 + s * 1.1 - time * 5) * Math.min(1, -u0) : 0); // 등에 잔물결
      const i = c * K + k;
      pos.setXYZ(i, t.x + t.dx * (front + u) + px * s, Math.max(0.01, y), t.z + t.dz * (front + u) + pz * s);
      const cl = PROF_COL[k], hl = u0 < 0 ? 0.05 * Math.max(0, Math.sin(s * 0.9 - time * 4 + u0 * 1.7)) ** 6 : 0; // 등을 스치는 젖은 윤기
      col.setXYZW(i, cl.r + hl * 0.8, cl.g + hl * 0.7, cl.b + hl, a * fade);
      uv.setX(i, s / 3);
    }
  }
  pos.needsUpdate = col.needsUpdate = uv.needsUpdate = true;
  WAVE_MAT.map!.offset.y = -time * 0.6; // 등을 타고 흘러내린다
  m.visible = true;
}
const arms = new Map<string, THREE.Mesh>();
const folk = new Map<number, { p: Person; f: Folk; last: Folk['state']; fade: number }>();
let seen = 0;
let lastWorld: World | null = null;

// 국왕 손(어깨 위 높이)에서 to까지 위로 휘는 검은 팔
export function arm(key: string, from: THREE.Vector3, to: THREE.Vector3, thick: number) {
  let m = arms.get(key);
  if (!m) {
    const mat = new THREE.MeshBasicMaterial({ map: textures().vein, toneMapped: false });
    arms.set(key, (m = new THREE.Mesh(new THREE.BufferGeometry(), mat)));
    king2Group.add(m);
  }
  m.visible = true;
  const mid = from.clone().lerp(to, 0.5);
  mid.y += 1.2 + from.distanceTo(to) * 0.12;
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  m.geometry.dispose();
  m.geometry = new THREE.TubeGeometry(curve, 24, thick, 7, false);
  (m.material as THREE.MeshBasicMaterial).map!.repeat.set(from.distanceTo(to) / 2, 1);
  return m;
}

const LOOKS: PersonLook[] = ['ferryman', 'chief', 'foreman', 'priest', 'smith'];
// 사람 하나: 쓰러져 누움(down) → 일어나 달아남(free, 역병 엔딩) → 사라짐(gone)
function syncFolk(list: Folk[], dt: number) {
  list.forEach((f, i) => {
    let o = folk.get(i);
    if (!o || o.f !== f) {
      o?.p.remove();
      if (f.state === 'gone') return;
      o = { p: scenePerson(LOOKS[i % LOOKS.length], f.x, f.z), f, last: 'down', fade: 1 };
      folk.set(i, o);
    }
    if (f.state === 'gone') {
      if ((o.fade -= dt * 2) <= 0) return o.p.remove(), folk.delete(i);
      o.p.set({ alpha: o.fade });
      return;
    }
    o.p.set({ x: f.x, z: f.z, lie: f.state === 'free' ? 0 : 1, anim: f.state === 'free' ? 'walk' : 'stance' });
    if (o.last !== 'free' && f.state === 'free') burst(f.x, 0.6, f.z, 14, 2.5, [0xfff0c0, 0xffd070], 5, 0.6); // 풀려났다
    o.last = f.state;
  });
}

// ── 빛 2단계 ──
// 왕의 역병: 국왕 모형을 하나 더 만들어 검은 반투명으로 칠하고(눈·입의 붉은 빛은 그대로) 떠 있게 한다
const SHADE_MAT = new THREE.MeshBasicMaterial({ color: 0x0a040c, transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false });
const GOLD_MAT = () => new THREE.MeshBasicMaterial({ color: 0xffd070, map: streakTexture(), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
let shade: { id: number; rig: KingRig; yaw: number; fade: number; seen: number } | null = null;
const threads: THREE.Mesh[] = [];
let guardP: Person | null = null;
let guardSwings = 0;
function shadeRig(): KingRig {
  const rig = makeKingRig();
  const keep = new Set<THREE.Object3D>([...rig.halos, rig.mouth, ...rig.arms.map((a) => a.palm)]);
  rig.g.traverse((o) => { if (o instanceof THREE.Mesh && !keep.has(o)) o.material = SHADE_MAT; });
  rig.g.scale.setScalar(0.8);
  king2Group.add(rig.g);
  return rig;
}
function lightPhase(world: World, time: number, dt: number) {
  const L = lightKing(world);
  const king = world.entities.find((x) => x.skin === 'raid_king');
  for (const m of threads) m.visible = false;
  if (!L || !king) {
    if (shade) king2Group.remove(shade.rig.g), shade.rig.trails.forEach((t) => king2Group.remove(t.mesh)), (shade = null);
    guardP?.remove(), (guardP = null);
    return;
  }
  // 하늘에서 국왕을 꿰뚫은 금빛 실(풀려날 때까지): 비스듬히 내려꽂힌 가는 빛 다섯 가닥이 숨 쉬듯
  if (!L.free) {
    const on = Math.min(1, L.t / 0.6);
    for (let i = 0; i < 5; i++) {
      const m = (threads[i] ??= (() => { const g = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1).translate(0, 0.5, 0), GOLD_MAT()); g.renderOrder = 5; king2Group.add(g); return g; })());
      m.visible = true;
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const top = new THREE.Vector3(king.x + Math.sin(a) * 3, 14, king.z + Math.cos(a) * 3);
      const hit = new THREE.Vector3(king.x + Math.sin(a) * 0.4, 1.4 + (i % 3) * 0.4, king.z + Math.cos(a) * 0.4);
      const len = top.distanceTo(hit);
      m.position.copy(hit);
      m.lookAt(top);
      m.rotateX(Math.PI / 2);
      m.scale.set(1 + 0.3 * Math.sin(time * 5 + i), len * on, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.3 * Math.sin(time * 3 + i * 1.3);
    }
  }
  // 왕의 역병
  const sh = world.entities[L.shade];
  if (sh && (!shade || shade.id !== sh.id)) {
    if (shade) king2Group.remove(shade.rig.g);
    shade = { id: sh.id, rig: shadeRig(), yaw: sh.facing, fade: 1, seen: 0 };
    shockwave(king.x, king.z, 4, 0xffd070, 0.7); // 뜯겨 나온다
    burst(king.x, 2.2, king.z, 40, 4, [0x0a0204, 0x300810, 0xffd070], 2, 0.8, true, 1.8);
    glowAt(king.x, king.z, 0xffe0a0, 6, 0.8, 12);
    impact(4);
    pause(0.1);
  }
  if (shade && sh) {
    const R = shade.rig;
    const tear = Math.min(1, L.t / KLIGHT.split); // 국왕 등에서 떠올라 제자리로
    const from = new THREE.Vector3(king.x, 0.4, king.z);
    const to = new THREE.Vector3(sh.x, KLIGHT.fly + 0.15 * Math.sin(time * 2.2), sh.z);
    R.g.position.copy(from.lerp(to, tear * tear * (3 - 2 * tear)));
    let d = sh.facing - shade.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    shade.yaw += d * Math.min(1, dt * 8);
    R.g.rotation.y = shade.yaw;
    if (L.free) shade.fade = Math.max(0, shade.fade - dt / 1.5);
    SHADE_MAT.opacity = 0.78 * shade.fade;
    R.g.visible = shade.fade > 0;
    const idle = (i: number) => ({ ...REST, lift: REST.lift + Math.sin(time * 2 + i * 2) * 0.12, curl: REST.curl + Math.sin(time * 4 + i) * 0.15 });
    const swipe = L.swipeT > 0 ? 1 - L.swipeT / KLIGHT.swipe.wind : 0;
    const arms: [typeof REST, typeof REST] = [swipe ? mix(idle(0), KING_POSES.WIND_H, swipe) : idle(0), L.link !== null ? mix(idle(1), KING_POSES.PULL, 0.8) : idle(1)];
    poseKing(R, { lean: L.link !== null ? 0.4 : 0.1, twist: 0.3 * swipe, look: 0, jaw: 0.4 + 0.6 * swipe, arms, trail: [swipe > 0.9, false], palm: [0, 0], rage: 0.6 + swipe }, time);
    if (!L.free && rnd() < 0.5) burst(sh.x + (rnd() - 0.5) * 1.6, KLIGHT.fly + rnd() * 1.5, sh.z + (rnd() - 0.5) * 1.6, 1, 0.6, [0x0a0204, 0x200610], -0.8, 1, true, 2); // 몸에서 피어오르는 검은 안개
    if (L.free && shade.fade > 0 && rnd() < 0.7) burst(sh.x + (rnd() - 0.5) * 2, 1 + rnd() * 2.5, sh.z + (rnd() - 0.5) * 2, 2, 1, [0xffe0a0, 0xffd070], -2, 1); // 빛 속에 흩어진다
    // 스며드는 줄: 검은 실 + 붉은 맥박(끊으라는 예고)
    if (L.link !== null && !L.free) {
      const pulse = Math.abs(Math.sin(time * 9));
      const m = arm('link', new THREE.Vector3(sh.x, KLIGHT.fly + 1.2, sh.z), new THREE.Vector3(king.x, 1.8, king.z), 0.18 + 0.07 * pulse);
      const mat = m.material as THREE.MeshBasicMaterial;
      Object.assign(mat, { depthTest: false, transparent: true }), (m.renderOrder = 20); // 두 몸에 가려지지 않게 위에 그린다
      mat.color.setRGB(1 + pulse * 2, 1, 1);
      const lk = world.entities[L.link];
      if (lk && rnd() < 0.5) burst(lk.x, 1.4 + rnd() * 1.4, lk.z, 2, 0.8, [0xff3040, 0x601020], 1.5, 1); // 끊을 자리에 붉은 불티
    }
  }
  // 근위대장: 국왕 곁에 서서 다가온 왕의 역병을 벤다
  if (!guardP) guardP = scenePerson('guard', L.guard.x, L.guard.z), (guardSwings = L.guard.swings);
  if (L.free) return void guardP.set({ x: L.guard.x, z: L.guard.z, dir: dirIndex(L.guard.face), anim: L.guard.walk ? 'move' : 'stance' }); // 풀려난 뒤: 국왕 곁으로 비켜선다(main freeKing)
  guardP.set({ x: L.guard.x, z: L.guard.z, anim: L.guard.swings > guardSwings || (L.guard.cd > KLIGHT.guard.every - 0.4) ? 'attack' : 'stance' });
  if (L.guard.swings > guardSwings && sh) burst(sh.x, 1.2, sh.z, 8, 2, [0xfff0d0, 0xa0b0c0], 6, 0.4);
  guardSwings = L.guard.swings;
}

export function king2Fx(world: World, time: number, dt: number) {
  const two = royal2(world);
  const s = kingState(world);
  const e = world.entities.find((x) => x.skin === 'raid_king');
  if (world !== lastWorld) {
    for (const o of folk.values()) o.p.remove();
    folk.clear();
    lastWorld = world;
    seen = s?.events.length ?? 0;
  }
  for (const m of [...warnLines, ...bodies, ...arms.values()]) m.visible = false;
  lightPhase(world, time, dt); // 숨긴 뒤에 그린다(스며드는 줄도 arm이다)
  plaguePhase(world, time); // 역병 2단계(kingfx3.ts)
  if (!two || !s || !e) return;
  syncFolk(two.folk, dt);
  // 검은 해일: 예고선(틈은 비운다) → 틈 양쪽에서 밀려오는 물결 두 덩어리
  const T = ROYAL2.tide;
  let wi = 0, li = 0;
  for (const t of two.tides) {
    const perp = [-t.dz, t.dx];
    const front = (t.t - T.warn) * T.speed;
    if (front < 0) {
      for (let side = -T.half; side <= T.half; side += 1.2) {
        if (Math.abs(side - t.gap) <= T.gap) continue;
        const m = (warnLines[li++] ??= (() => { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.35).rotateX(-Math.PI / 2), warnMat()); king2Group.add(w); return w; })());
        m.visible = true;
        m.position.set(t.x + perp[0] * side, 0.07, t.z + perp[1] * side);
        m.rotation.y = Math.atan2(perp[0], perp[1]) - Math.PI / 2;
        (m.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.35 * Math.abs(Math.sin(time * 10));
      }
      continue;
    }
    const fade = Math.min(1, (T.back * 2 + 1 - front) / 3); // 반대쪽 끝에서 스러진다
    const [g0, g1] = [t.gap - T.gap, t.gap + T.gap];
    if (g0 > -T.half) drawBody(waveBody(wi++), t, front, -T.half, g0, true, false, fade, time);
    if (g1 < T.half) drawBody(waveBody(wi++), t, front, g1, T.half, false, true, fade, time);
    for (let n = 0; n < 2; n++) { // 물마루 물보라
      const side = -T.half + rnd() * T.half * 2;
      if (Math.abs(side - t.gap) <= T.gap || rnd() > fade) continue;
      burst(t.x + t.dx * (front + 0.4) + perp[0] * side, 1.5, t.z + t.dz * (front + 0.4) + perp[1] * side, 2, 1.6, [0x0a0204, 0xc01830], 6, 0.8, true, 1.5);
    }
    for (const g of [g0, g1]) if (rnd() < 0.3) burst(t.x + t.dx * (front + 0.3) + perp[0] * g, 0.3 + rnd() * 1.2, t.z + t.dz * (front + 0.3) + perp[1] * g, 1, 1.2, [0x0a0204, 0xc01830], 6, 0.5, true, 1.2); // 틈 가장자리에서 부서지는 물
  }
  // 사건
  for (; seen < s.events.length; seen++) {
    const ev = s.events[seen];
    if (ev === 'tide') rumble(0.3);
    if (ev === 'cut') burst(e.x, 1.6, e.z, 16, 3, [0xffd070, 0x0a0204], 6, 0.6), impact(2);
    if (ev === 'seep') glowAt(e.x, e.z, 0x601018, 4, 0.6), rumble(0.3);
    if (ev === 'lake') rumble(0.5), glowAt(e.x, e.z, 0x601018, 6, 1.2, 14), burst(e.x, 1, e.z, 40, 6, [0x0a0204, 0x401018, 0xe02838], 3, 1, true, 1.8);
    if (ev === 'unbound') glowAt(e.x, e.z, 0xffe0a0, 8, 1.2, 14), shockwave(e.x, e.z, 7, 0xffe0a0, 1), impact(5), pause(0.15);
  }
}
