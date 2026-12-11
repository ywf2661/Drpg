// 3막 마지막 레이드 보스 국왕의 3D 모형(사용자 2026-12-02). three.js 도형 조립, 1 = 1m, 앞 = +z.
// 무덤 왕(legendfx.ts)처럼 상반신만으로 움직이고 붉은 망토를 땅에 끌고 다닌다. 해골이 아니라 검은 살갗에 붉은 눈의 생물 — 살갗 틈으로 핏빛 핏줄이 비친다.
// 머리엔 기울어진 금관, 턱에는 국왕이던 때의 흰 수염이 몇 가닥 남았다. 어깨엔 담비털 깃.
// 팔은 무덤 왕보다 훨씬 길고 굵다(어깨에서 손톱 끝까지 7m 남짓): 어깨 → 팔꿈치 → 손목 → 손가락 세 마디. 휘두를 땐 마디마다 조금씩 늦게 따라와 끝이 채찍처럼 튄다.
// 불꽃놀이 마법(잔치의 불꽃 지팡이처럼): 손바닥에서 불꽃이 솟아 바닥의 예고 원 위에서 터진다.
// 실전 sim이 생기기 전이라 previewPose(t)가 시안 동작(휘두르기 · 내려치기 · 엇갈려 치기 · 불꽃놀이 · 기어가기)을 시간표로 되풀이한다.
import * as THREE from 'three';
import { impact, pause, rumble } from './feel';
import { burst, shockwave } from './fxkit';
import { kingState, ROYAL, type Mark } from '../sim/kingraid';
import { kingSpared } from '../sim/kinglight';
import { kingGrown, kingKneeling, kingShelled, KPLAGUE } from '../sim/kingplague';
import type { World } from '../sim/world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => ((x = clamp(x)), x * x * (3 - 2 * x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));
// 채찍 끝: 살짝 넘쳤다가 돌아온다
const snap = (x: number) => { x = clamp(x); const c = 2.2; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---- 질감(캔버스, 고정 난수) ----
function tex(n: number, paint: (x: CanvasRenderingContext2D, n: number) => void, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  paint(c.getContext('2d')!, n);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const crack = (x: CanvasRenderingContext2D, n: number, k: number, w: number, step: number) => {
  for (let i = 0; i < k; i++) {
    x.lineWidth = w * (0.5 + rnd());
    x.beginPath();
    let [px, py] = [rnd() * n, rnd() * n];
    x.moveTo(px, py);
    for (let j = 0; j < 7; j++) x.lineTo((px += (rnd() - 0.5) * step), (py += (rnd() - 0.5) * step));
    x.stroke();
  }
};
let mats: ReturnType<typeof makeMats> | null = null;
// 맞은 순간 몸 전체가 달아오른다(국왕은 3D 모형이라 다른 적처럼 그림을 하얗게 칠할 수 없다): 몸 재질 모두에 uHit을 더한다
const hitU = { uHit: { value: new THREE.Color(0, 0, 0) } };
function withHit(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, hitU);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uHit;');
  };
  return m;
}
// 맞았을 때: 약점(가슴팍·무릎 꿇은 동안)은 붉게 달아올라 크게 젖히고 핏빛이 튄다, 팔·등은 잿빛으로 살짝 움찔하고 불똥만
const HIT = {
  weak: { glow: [1.0, 0.14, 0.07], life: 0.12, lean: 0.16, twist: 0.1, stop: 0.04, stopGap: 0.18, shake: 0.12 },
  limb: { glow: [0.45, 0.43, 0.45], life: 0.07, lean: 0.04, twist: 0.08 },
};
function makeMats() {
  // 살갗: 검은 바탕에 잿빛 얼룩·주름
  const skin = tex(256, (x, n) => {
    x.fillStyle = '#1b161e'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 500; i++) { x.fillStyle = rnd() < 0.5 ? `rgba(60,50,66,${rnd() * 0.25})` : `rgba(0,0,0,${rnd() * 0.35})`; const r = 2 + rnd() * 9; x.beginPath(); x.arc(rnd() * n, rnd() * n, r, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(0,0,0,0.5)'; crack(x, n, 40, 1.2, 16); // 주름
  }, 2, 2);
  // 핏줄(빛): 검은 바탕에 붉은 갈래 — 살갗 틈으로 비친다
  const vein = tex(256, (x, n) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
    x.strokeStyle = 'rgba(255,40,20,0.85)'; crack(x, n, 7, 1.3, 30);
    x.strokeStyle = 'rgba(255,120,60,0.7)'; crack(x, n, 6, 0.6, 18);
    for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(255,${40 + rnd() * 60},20,${0.3 + rnd() * 0.4})`; x.beginPath(); x.arc(rnd() * n, rnd() * n, 1 + rnd() * 3, 0, 7); x.fill(); } // 딱지 틈
  }, 2, 2);
  // 망토: 짙은 붉은 비단 결, 가장자리 금실 수, 밑단은 해지고 그을렸다
  const cape = tex(256, (x, n) => {
    x.fillStyle = '#7a0a10'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i += 3) { x.fillStyle = `rgba(${i % 2 ? 40 : 160},0,10,0.12)`; x.fillRect(i, 0, 2, n); } // 결
    for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(20,0,4,${rnd() * 0.25})`; x.fillRect(rnd() * n, rnd() * n, 3 + rnd() * 10, 1 + rnd() * 3); }
    x.fillStyle = '#c89a38'; x.fillRect(0, 0, 10, n); x.fillRect(n - 10, 0, 10, n); // 양옆 금실 띠
    x.fillStyle = '#5a0408'; x.fillRect(3, 0, 2, n); x.fillRect(n - 5, 0, 2, n);
    for (let y = 8; y < n; y += 22) for (const cx of [5, n - 5]) { x.fillStyle = '#f0d070'; x.beginPath(); x.arc(cx, y, 3, 0, 7); x.fill(); }
    const g = x.createLinearGradient(0, n * 0.6, 0, n); g.addColorStop(0, 'rgba(10,0,0,0)'); g.addColorStop(1, 'rgba(10,0,0,0.75)'); x.fillStyle = g; x.fillRect(0, 0, n, n); // 끌려 그을린 밑단
  });
  const S = (o: THREE.MeshStandardMaterialParameters) => withHit(new THREE.MeshStandardMaterial({ roughness: 0.6, ...o }));
  return {
    skin: S({ map: skin, emissiveMap: vein, emissive: 0xff2a14, emissiveIntensity: 0.55, roughness: 0.45, metalness: 0.15 }),
    joint: S({ color: 0x0e0b10, roughness: 0.3, metalness: 0.3 }), // 관절: 반들반들한 검은 마디
    claw: S({ color: 0x050405, roughness: 0.2, metalness: 0.5 }),
    gold: S({ color: 0xd8a838, roughness: 0.28, metalness: 0.9, emissive: 0x3a2400, emissiveIntensity: 0.35 }),
    cape: S({ map: cape, side: THREE.DoubleSide, roughness: 0.85 }),
    capeIn: S({ color: 0x2a0408, roughness: 0.9 }),
    fur: S({ map: tex(128, (x, n) => { x.fillStyle = '#e8e0cc'; x.fillRect(0, 0, n, n); for (let i = 0; i < 900; i++) { x.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,250,0.7)' : 'rgba(150,140,120,0.45)'; x.lineWidth = 1; x.beginPath(); const [a, b] = [rnd() * n, rnd() * n]; x.moveTo(a, b); x.lineTo(a + (rnd() - 0.5) * 3, b + 3 + rnd() * 4); x.stroke(); } }, 4, 2), roughness: 1, side: THREE.DoubleSide }), // 털 결
    furDot: S({ color: 0x141014, roughness: 0.9 }),
    beard: S({ color: 0xd6d0c2, roughness: 0.9 }),
    teeth: S({ color: 0xd8ccb0, roughness: 0.5 }),
    eye: new THREE.MeshBasicMaterial({ color: 0xff2410, toneMapped: false }),
    halo: new THREE.MeshBasicMaterial({ color: 0xff2a10, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }),
    gem: (c: number) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7, roughness: 0.15, metalness: 0.2 }),
  };
}

const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
const grp = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
const ball = (r: number, m: THREE.Material, p: THREE.Object3D, x = 0, y = 0, z = 0) => mesh(new THREE.SphereGeometry(r, 16, 12), m, p, x, y, z);
// 원기둥(위 r0 · 아래 r1)을 마디 아래로(-y) 늘어뜨린다
const limb = (r0: number, r1: number, len: number, m: THREE.Material, p: THREE.Object3D) => mesh(new THREE.CylinderGeometry(r0, r1, len, 14), m, p, 0, -len / 2, 0);

// ---- 팔: 어깨(YXZ: 들기 x · 휘두르기 y · 벌리기 z) → 팔꿈치 → 손목 → 손가락 마디 ----
type Finger = THREE.Group[];
export type Arm = { side: 1 | -1; sh: THREE.Group; el: THREE.Group; wr: THREE.Group; fingers: Finger[]; thumb: Finger; tip: THREE.Object3D; palm: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> };
const UPPER = 2.45, FORE = 2.75;
function makeArm(m: NonNullable<typeof mats>, chest: THREE.Group, side: 1 | -1): Arm {
  const sh = grp(chest, side * 1.25, 2.02, 0.05);
  sh.rotation.order = 'YXZ';
  ball(0.48, m.joint, sh); // 어깨 관절
  ball(0.52, m.skin, sh, side * 0.14, -0.28, 0).scale.set(1, 1.3, 1.05); // 어깨 살
  limb(0.42, 0.32, UPPER, m.skin, sh);
  ball(0.38, m.skin, sh, 0, -0.95, 0.16).scale.set(1, 2.3, 1); // 이두
  ball(0.33, m.skin, sh, 0, -1.2, -0.17).scale.set(1, 2.2, 1); // 삼두
  mesh(new THREE.TorusGeometry(0.4, 0.07, 6, 16), m.gold, sh, 0, -0.55, 0).rotation.x = Math.PI / 2; // 금 팔찌(위팔)
  const el = grp(sh, 0, -UPPER, 0);
  ball(0.36, m.joint, el);
  const spur = mesh(new THREE.ConeGeometry(0.13, 0.5, 6), m.claw, el, 0, 0.05, -0.32); // 팔꿈치 가시
  spur.rotation.x = -Math.PI / 2 - 0.4;
  limb(0.34, 0.21, FORE, m.skin, el);
  ball(0.3, m.skin, el, 0, -0.55, 0.05).scale.set(1, 2.4, 1); // 아래팔 근육
  for (const k of [-1, 1]) { const t = limb(0.055, 0.035, FORE * 0.8, m.joint, grp(el, k * 0.22, -0.2, 0.15)); t.rotation.z = k * 0.03; } // 힘줄
  const wr = grp(el, 0, -FORE, 0);
  ball(0.23, m.joint, wr);
  mesh(new THREE.TorusGeometry(0.26, 0.06, 6, 16), m.gold, wr, 0, 0.14, 0).rotation.x = Math.PI / 2; // 손목 금 고리
  const hand = grp(wr, 0, -0.1, 0);
  hand.scale.setScalar(1.45); // 큰 손
  const palmBox = mesh(new THREE.BoxGeometry(0.56, 0.62, 0.2), m.skin, hand, 0, -0.3, 0);
  palmBox.scale.z = 0.9;
  const palm = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  palm.position.set(0, -0.32, 0.12);
  hand.add(palm);
  const digit = (x: number, y: number, lens: number[], r: number, rz = 0): Finger => {
    let p: THREE.Object3D = hand;
    const segs: THREE.Group[] = [];
    lens.forEach((len, i) => {
      const s = grp(p, i ? 0 : x, i ? -lens[i - 1] : y, 0);
      if (!i) s.rotation.z = rz;
      ball(r * 1.25, m.joint, s); // 마디
      limb(r, r * 0.85, len, m.skin, s);
      segs.push(s);
      p = s;
    });
    const claw = mesh(new THREE.ConeGeometry(r * 0.9, 0.3, 6), m.claw, grp(p, 0, -lens[lens.length - 1], 0), 0, -0.13, 0.02);
    claw.rotation.x = Math.PI + 0.25;
    return segs;
  };
  const fingers = [-0.2, -0.07, 0.07, 0.2].map((x, i) => digit(x, -0.6, [0.55 - Math.abs(i - 1.5) * 0.06, 0.45, 0.36], 0.068, (i - 1.5) * -0.06));
  const thumb = digit(side * -0.3, -0.18, [0.4, 0.34], 0.075, side * -0.7);
  const tip = grp(fingers[2][2], 0, -0.6, 0);
  return { side, sh, el, wr, fingers, thumb, tip, palm };
}

// 팔 자세: lift(앞으로 들기, 음수가 위) · out(바깥으로 휘두르기) · splay(벌리기) · el/wr(앞뒤 굽힘) · elz/wrz(옆 굽힘, 안쪽이 +) · curl(손가락 움켜쥐기)
export type ArmPose = { lift: number; out: number; splay: number; el: number; elz: number; wr: number; wrz: number; curl: number };
// 가만히 있을 땐 두 팔을 앞으로 길게 내밀어 땅에 붙인다(사용자 2026-12-02): 위팔은 앞아래로, 아래팔·손은 땅을 따라 앞으로, 조금 바깥으로 벌려서.
// 몸통이 앞으로 0.32 숙여 있어 어깨 기준 각도엔 그만큼이 더해진다(들기 −1.22 ≈ 수직에서 앞으로 0.9)
export const REST: ArmPose = { lift: -1.22, out: 0.42, splay: 0.12, el: -0.32, elz: 0.12, wr: -0.38, wrz: 0, curl: 0.22 };
function setArm(a: Arm, p: ArmPose) {
  const s = a.side;
  a.sh.rotation.set(p.lift, s * p.out, s * p.splay);
  a.el.rotation.set(p.el, 0, -s * p.elz);
  a.wr.rotation.set(p.wr, 0, -s * p.wrz);
  a.fingers.forEach((f, i) => f.forEach((g, j) => (g.rotation.x = p.curl * (0.5 + j * 0.35) + Math.sin(i * 1.7 + j) * 0.04)));
  a.thumb.forEach((g) => (g.rotation.x = p.curl * 0.6));
}
export const mix = (a: ArmPose, b: ArmPose, k: number): ArmPose => Object.fromEntries(Object.keys(a).map((n) => [n, lerp(a[n as keyof ArmPose], b[n as keyof ArmPose], k)])) as ArmPose;
// 채찍: 어깨가 먼저, 팔꿈치·손목·손가락이 lag씩 늦게 따라오며 끝이 넘쳤다 돌아온다
function whip(a: ArmPose, b: ArmPose, k: number, lag = 0.16): ArmPose {
  const [k0, k1, k2] = [snap(k / (1 - 2 * lag)), snap((k - lag) / (1 - 2 * lag)), snap((k - 2 * lag) / (1 - 2 * lag))];
  return { lift: lerp(a.lift, b.lift, k0), out: lerp(a.out, b.out, k0), splay: lerp(a.splay, b.splay, k0), el: lerp(a.el, b.el, k1), elz: lerp(a.elz, b.elz, k1), wr: lerp(a.wr, b.wr, k2), wrz: lerp(a.wrz, b.wrz, k2), curl: lerp(a.curl, b.curl, k2) };
}

// ---- 망토: 어깨 뒤에서 땅으로 흘러내려 뒤로 길게 끌린다(꼭짓점을 매 틀마다 다시 놓는다) ----
const CC = 14, CR = 22, DROP = 0.28;
type Cape = { mesh: THREE.Mesh; pos: THREE.BufferAttribute; len: number; sway: number };
function makeCape(m: NonNullable<typeof mats>, g: THREE.Group): Cape {
  const geo = new THREE.PlaneGeometry(1, 1, CC, CR);
  const cape = new THREE.Mesh(geo, m.cape);
  cape.frustumCulled = false;
  g.add(cape);
  return { mesh: cape, pos: geo.getAttribute('position') as THREE.BufferAttribute, len: 6.5, sway: 0 };
}
const tmp = V();
function placeCape(c: Cape, g: THREE.Group, chest: THREE.Group, time: number) {
  g.updateMatrixWorld(true);
  for (let i = 0; i <= CC; i++) {
    const a = lerp(-1.3, 1.3, i / CC);
    chest.localToWorld(tmp.set(Math.sin(a) * 1.3, 2.2, -Math.cos(a) * 0.9 + 0.1));
    g.worldToLocal(tmp);
    const [ax, ay, az] = [tmp.x, tmp.y, tmp.z];
    const [px, pz] = [ax * 1.5, Math.min(az, -0.6) - 1.3]; // 땅에 닿는 자리
    for (let r = 0; r <= CR; r++) {
      const s = r / CR;
      let x: number, y: number, z: number;
      if (s < DROP) {
        const u = s / DROP;
        const fold = Math.sin(i * 2.2) * 0.14 * u; // 세로 주름
        x = lerp(ax, px, u) + ax * 0.22 * Math.sin(Math.PI * u) + fold * Math.sign(ax);
        y = ay * (1 - u) ** 1.4 + 0.04;
        z = lerp(az, pz, u) - 0.45 * Math.sin(Math.PI * u) - Math.abs(fold);
      } else {
        const v = (s - DROP) / (1 - DROP);
        const ripple = Math.max(0, Math.sin(v * 9 - time * 2.4 + i * 0.5));
        x = px * (1 + 0.45 * v) + c.sway * v * v * 3 + Math.sin(v * 5 + time * 1.3 + i) * 0.07;
        y = 0.04 + ripple * 0.12 * (1 - v * 0.6) + Math.max(0, Math.sin(i * 2.2)) * 0.16 * (1 - v * 0.5) + (i === 0 || i === CC ? 0.05 : 0); // 끌리며 접힌 주름
        z = pz - v * c.len;
      }
      c.pos.setXYZ(r * (CC + 1) + i, x, y, z);
    }
  }
  c.pos.needsUpdate = true;
  c.mesh.geometry.computeVertexNormals();
  c.mesh.geometry.computeBoundingSphere();
}

// ---- 불꽃놀이·불티(월드 좌표) ----
export const kingFx = new THREE.Group();
type Spark = { m: THREE.Mesh; v: THREE.Vector3; life: number; age: number; grav: number; drag: number; grow?: number }; // grow = 바닥 고리가 퍼지는 반지름(m)
type Rocket = { m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; color: number; ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> };
let sparks: Spark[] = [];
let rockets: Rocket[] = [];
const SPARK_GEO = new THREE.OctahedronGeometry(0.07, 0);
const addMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
function spark(p: THREE.Vector3, v: THREE.Vector3, color: number, life: number, grav = 3, drag = 1.2, size = 1) {
  const m = new THREE.Mesh(SPARK_GEO, addMat(color));
  m.position.copy(p);
  m.scale.setScalar(size);
  kingFx.add(m);
  sparks.push({ m, v, life, age: 0, grav, drag });
}
export const FESTIVE = [0xffd050, 0xff4030, 0x60ff90, 0x70b0ff, 0xff70d0];
// 손바닥(from)에서 불꽃을 쏘아 올려 바닥의 to 위에서 터뜨린다. 바닥엔 그동안 예고 원
export function launch(from: THREE.Vector3, to: THREE.Vector3, color: number, dur = 1.1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), addMat(color));
  m.position.copy(from);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(to.x, 0.06, to.z);
  kingFx.add(m, ring);
  rockets.push({ m, from: from.clone(), to: to.clone(), t: 0, dur, color, ring });
}
function boom(p: THREE.Vector3, color: number) {
  const other = FESTIVE[(FESTIVE.indexOf(color) + 2) % FESTIVE.length];
  for (let i = 0; i < 46; i++) { // 공 모양으로 퍼진다
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = 5 + rnd() * 2;
    spark(p, V(Math.cos(a) * r * sp, u * sp, Math.sin(a) * r * sp), i % 3 ? color : other, 0.9 + rnd() * 0.5, 4, 2.2, 1.2);
  }
  for (let i = 0; i < 14; i++) spark(V(p.x + (rnd() - 0.5) * 3, p.y, p.z + (rnd() - 0.5) * 3), V((rnd() - 0.5) * 2, -6 - rnd() * 3, (rnd() - 0.5) * 2), 0xffe0a0, 0.8, 6, 0, 0.8); // 바닥으로 쏟아지는 불티
  const flash = new THREE.PointLight(color, 40, 9, 1.5);
  flash.position.copy(p);
  kingFx.add(flash);
  sparks.push({ m: flash as unknown as THREE.Mesh, v: V(), life: 0.35, age: 0, grav: 0, drag: 0 });
  rumble(0.06);
}
// 휘두른 손끝의 잔상(손끝과 손목 사이를 잇는 띠)
const TRAIL_N = 16;
type Trail = { mesh: THREE.Mesh; pos: THREE.BufferAttribute; col: THREE.BufferAttribute; pts: [THREE.Vector3, THREE.Vector3][]; on: boolean };
function makeTrail(): Trail {
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3);
  const col = new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', col);
  const idx: number[] = [];
  for (let i = 0; i < TRAIL_N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  kingFx.add(mesh);
  return { mesh, pos, col, pts: [], on: false };
}
function tickTrail(tr: Trail, a: Arm) {
  if (tr.on) tr.pts.unshift([a.tip.getWorldPosition(V()), a.wr.getWorldPosition(V()).lerp(a.tip.getWorldPosition(V()), 0.45)]);
  else tr.pts.shift();
  tr.pts.length = Math.min(tr.pts.length, TRAIL_N);
  tr.mesh.visible = tr.pts.length > 1;
  for (let i = 0; i < TRAIL_N; i++) {
    const p = tr.pts[Math.min(i, tr.pts.length - 1)];
    if (!p) continue;
    const k = (1 - i / TRAIL_N) ** 1.5;
    tr.pos.setXYZ(i * 2, p[0].x, p[0].y, p[0].z);
    tr.pos.setXYZ(i * 2 + 1, p[1].x, p[1].y, p[1].z);
    tr.col.setXYZ(i * 2, 1 * k, 0.25 * k, 0.12 * k);
    tr.col.setXYZ(i * 2 + 1, 0.3 * k, 0.03 * k, 0.03 * k);
  }
  tr.pos.needsUpdate = tr.col.needsUpdate = true;
}
export function tickKingFx(dt: number) {
  for (const s of sparks) {
    s.age += dt;
    s.v.y -= s.grav * dt;
    s.v.multiplyScalar(Math.max(0, 1 - s.drag * dt));
    s.m.position.addScaledVector(s.v, dt);
    if (s.m.position.y < 0.05) (s.m.position.y = 0.05), s.v.set(0, 0, 0);
    const k = 1 - s.age / s.life;
    if (s.grow) s.m.scale.setScalar(0.3 + (1 - k) * s.grow);
    if (s.m instanceof THREE.PointLight) s.m.intensity = 40 * k;
    else (s.m.material as THREE.MeshBasicMaterial).opacity = k;
  }
  for (const s of sparks.filter((s) => s.age >= s.life)) kingFx.remove(s.m), s.m instanceof THREE.Mesh && (s.m.material as THREE.Material).dispose();
  sparks = sparks.filter((s) => s.age < s.life);
  for (const r of rockets) {
    r.t += dt;
    const k = clamp(r.t / r.dur);
    const top = Math.max(r.from.y, 4) + 5;
    r.m.position.set(lerp(r.from.x, r.to.x, k), lerp(r.from.y, 4, k) + Math.sin(Math.PI * k) * (top - 4), lerp(r.from.z, r.to.z, k)); // 높이 솟았다가 표적 위 4m에서 터진다
    r.ring.material.opacity = 0.35 + 0.3 * Math.abs(Math.sin(r.t * 10));
    r.ring.scale.setScalar(1.2 - 0.4 * k);
    spark(r.m.position, V((rnd() - 0.5) * 0.6, -0.5, (rnd() - 0.5) * 0.6), rnd() < 0.5 ? r.color : 0xfff0c0, 0.35, 0, 1, 0.7); // 꼬리 불티
    if (k >= 1) boom(r.m.position.clone(), r.color);
  }
  for (const r of rockets.filter((r) => r.t >= r.dur)) kingFx.remove(r.m, r.ring), r.ring.geometry.dispose();
  rockets = rockets.filter((r) => r.t < r.dur);
}

// ---- 몸 ----
export type KingRig = { g: THREE.Group; body: THREE.Group; chest: THREE.Group; neck: THREE.Group[]; head: THREE.Group; jaw: THREE.Group; mouth: THREE.Mesh; arms: [Arm, Arm]; cape: Cape; halos: THREE.Mesh[]; trails: [Trail, Trail] };
export function makeKingRig(): KingRig {
  const m = (mats ??= makeMats());
  const g = new THREE.Group();
  // 바닥: 번지는 검은 딱지 자리, 허리를 덮고 땅에 고인 망토 자락
  const scab = mesh(new THREE.CircleGeometry(3.2, 40), new THREE.MeshLambertMaterial({ color: 0x0a070a, emissive: 0x501008, emissiveIntensity: 0.2, transparent: true, opacity: 0.8, depthWrite: false }), g, 0, 0.025, -0.4);
  scab.rotation.x = -Math.PI / 2;
  const body = grp(g);
  const skirt = mesh(new THREE.CylinderGeometry(1.0, 2.1, 1.1, 20, 3, true), m.cape, body, 0, 0.5, -0.15);
  skirt.scale.z = 0.85;
  skirt.rotation.y = Math.PI; // 금실 이음매는 등 뒤로
  mesh(new THREE.CylinderGeometry(1.95, 2.15, 0.12, 20), m.capeIn, body, 0, 0.05, -0.15).scale.z = 0.85;
  const chest = grp(body, 0, 0.75, 0);
  // 몸통: 잘록한 허리에서 넓은 갈비 · 어깨로(앞뒤로 납작)
  const prof = [[0.8, 0], [0.92, 0.5], [1.16, 1.15], [1.28, 1.6], [1.22, 2.0], [0.9, 2.32], [0.35, 2.48]].map(([r, y]) => new THREE.Vector2(r, y));
  mesh(new THREE.LatheGeometry(prof, 22), m.skin, chest).scale.z = 0.78;
  for (const s of [-1, 1]) {
    ball(0.5, m.skin, chest, s * 0.46, 1.78, 0.62).scale.set(1, 0.7, 0.55); // 가슴
    ball(0.42, m.skin, chest, s * 0.58, 1.85, -0.72).scale.set(1, 1.2, 0.4); // 어깨뼈
    const clav = mesh(new THREE.CapsuleGeometry(0.08, 1.0, 4, 8), m.joint, chest, s * 0.6, 2.22, 0.45); // 빗장뼈
    clav.rotation.z = Math.PI / 2 + s * 0.18;
    for (let k = 0; k < 4; k++) { // 살갗 밑으로 불거진 갈비
      const rib = mesh(new THREE.TorusGeometry(1.15 - k * 0.04, 0.055, 6, 18, 1.1), m.skin, chest, 0, 1.45 - k * 0.22, 0);
      rib.rotation.set(Math.PI / 2, 0, s > 0 ? -0.2 : Math.PI + 0.2 - 1.1);
      rib.scale.set(1, 0.82, 1);
    }
  }
  for (let r = 0; r < 3; r++) for (const s of [-1, 1]) ball(0.17, m.skin, chest, s * 0.2, 0.45 + r * 0.32, 0.74 - r * 0.02).scale.set(1, 0.85, 0.5); // 배
  for (let k = 0; k < 9; k++) { const c = mesh(new THREE.ConeGeometry(0.09 + (k % 2) * 0.03, 0.34, 5), m.joint, chest, 0, 0.3 + k * 0.25, -0.82 - Math.sin(k / 3) * 0.08); c.rotation.x = -Math.PI / 2 - 0.3; } // 등뼈 가시
  // 담비털 깃: 목둘레 흰 털에 검은 점
  // 담비털 어깨 망토: 목에서 어깨로 흘러내리는 짧은 털 덮개(흰 털에 검은 꼬리 점)
  const mantle = mesh(new THREE.LatheGeometry([[0.42, 0.42], [0.62, 0.38], [0.92, 0.22], [1.18, -0.08], [1.34, -0.45], [1.4, -0.7]].map(([r, y]) => new THREE.Vector2(r, y)), 28), m.fur, chest, 0, 2.1, -0.06);
  mantle.scale.z = 0.82;
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, r = k % 2 ? 1.05 : 1.3, y = k % 2 ? 2.3 : 1.98; const d = mesh(new THREE.ConeGeometry(0.035, 0.13, 4), m.furDot, chest, Math.sin(a) * r, y, Math.cos(a) * r * 0.8 - 0.06); d.rotation.set(Math.PI - Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9); }
  mesh(new THREE.OctahedronGeometry(0.15, 0), m.gem(0xff2020), chest, 0, 2.05, 0.98); // 망토 고리 보석
  for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.14, 0.045, 6, 12), m.gold, chest, s * 0.25, 2.04, 0.96);
  // 목: 세 마디, 앞으로 숙였다
  const neck: THREE.Group[] = [];
  let np: THREE.Object3D = chest;
  for (let k = 0; k < 3; k++) {
    const n = grp(np, 0, k ? 0.34 : 2.32, k ? 0 : 0.22);
    n.rotation.x = 0.1;
    ball(0.21, m.joint, n);
    mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.36, 12), m.skin, n, 0, 0.17, 0);
    mesh(new THREE.ConeGeometry(0.06, 0.2, 4), m.joint, n, 0, 0.17, -0.22).rotation.x = -Math.PI / 2;
    neck.push(n);
    np = n;
  }
  // 머리: 길쭉한 머리통, 불거진 눈두덩·광대, 앞으로 튀어나온 턱, 붉은 눈, 흰 수염 몇 가닥, 기울어진 금관
  const head = grp(np, 0, 0.36, 0);
  head.rotation.x = -0.45;
  // 해골이 아니다: 살갗을 덮은 길쭉한 머리통, 무겁게 내려앉은 눈두덩 밑의 비스듬한 붉은 눈, 납작한 콧등에 콧구멍 틈, 입술 없이 찢어진 입과 엄니
  ball(0.55, m.skin, head, 0, 0.36, -0.05).scale.set(0.9, 0.95, 1.35);
  ball(0.42, m.skin, head, 0, 0.2, 0.32).scale.set(1, 0.9, 1.05); // 얼굴 앞쪽 살
  for (const s of [-1, 1]) {
    const brow = ball(0.2, m.skin, head, s * 0.2, 0.43, 0.56); // 눈두덩
    brow.scale.set(1.3, 0.55, 0.8);
    brow.rotation.z = s * -0.35;
    ball(0.17, m.skin, head, s * 0.32, 0.15, 0.5).scale.set(1, 0.75, 1.2); // 광대
    const eye = mesh(new THREE.SphereGeometry(0.075, 12, 8), m.eye, head, s * 0.19, 0.33, 0.66);
    eye.scale.set(1.7, 0.5, 0.6);
    eye.rotation.z = s * -0.38; // 바깥쪽이 치켜 올라간 눈
    mesh(new THREE.BoxGeometry(0.04, 0.1, 0.06), m.claw, head, s * 0.05, 0.16, 0.74).rotation.z = s * 0.4; // 콧구멍 틈
  }
  const halos = [-1, 1].map((s) => { const h = mesh(new THREE.SphereGeometry(0.1, 10, 8), m.halo, head, s * 0.19, 0.33, 0.68); h.scale.set(1.8, 0.7, 0.7); h.rotation.z = s * -0.38; return h; });
  ball(0.13, m.skin, head, 0, 0.21, 0.66).scale.set(0.9, 1.3, 0.8); // 납작한 콧등
  mesh(new THREE.BoxGeometry(0.5, 0.08, 0.3), m.skin, head, 0, 0.07, 0.6); // 윗입술 자리
  for (const s of [-1, 1]) { mesh(new THREE.ConeGeometry(0.04, 0.26, 5), m.teeth, head, s * 0.15, -0.06, 0.7).rotation.x = Math.PI; for (const x of [0.04, 0.09]) mesh(new THREE.ConeGeometry(0.022, 0.08, 4), m.teeth, head, s * x, 0.0, 0.73).rotation.x = Math.PI; } // 윗엄니·잔이
  const mouth = mesh(new THREE.PlaneGeometry(0.4, 0.26), new THREE.MeshBasicMaterial({ color: 0xff3010, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }), head, 0, -0.04, 0.6);
  const jaw = grp(head, 0, 0.06, 0.08);
  mesh(new THREE.BoxGeometry(0.46, 0.16, 0.62), m.skin, jaw, 0, -0.12, 0.3).scale.x = 0.95;
  ball(0.2, m.skin, jaw, 0, -0.18, 0.5).scale.set(1.1, 0.6, 0.9); // 턱끝
  for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.035, 0.2, 5), m.teeth, jaw, s * 0.12, 0.0, 0.58); // 아랫엄니
  for (let k = 0; k < 7; k++) { const len = 0.35 + ((k * 5) % 3) * 0.14; const b = mesh(new THREE.CylinderGeometry(0.03, 0.006, len, 4), m.beard, jaw, (k - 3) * 0.05, -0.2 - len / 2, 0.55 - Math.abs(k - 3) * 0.03); b.rotation.set(0.25, 0, (k - 3) * 0.08); } // 국왕이던 때의 흰 수염, 성긴 몇 가닥
  const crown = grp(head, 0.05, 0.82, 0.02);
  crown.rotation.set(-0.1, 0, 0.16);
  mesh(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.capeIn, crown, 0, 0.05, 0); // 안쪽 붉은 천
  mesh(new THREE.CylinderGeometry(0.5, 0.47, 0.24, 20, 1, true), m.gold, crown, 0, 0, 0).material = m.gold;
  mesh(new THREE.TorusGeometry(0.49, 0.04, 6, 24), m.gold, crown, 0, -0.12, 0).rotation.x = Math.PI / 2;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const tall = k % 2 ? 0.32 : 0.48;
    mesh(new THREE.ConeGeometry(0.08, tall, 4), m.gold, crown, Math.sin(a) * 0.48, 0.12 + tall / 2, Math.cos(a) * 0.48);
    if (!(k % 2)) ball(0.05, m.gold, crown, Math.sin(a) * 0.48, 0.14 + tall, Math.cos(a) * 0.48);
  }
  mesh(new THREE.OctahedronGeometry(0.11, 0), m.gem(0xff2a20), crown, 0, 0.02, 0.5);
  for (const [a, c] of [[0.9, 0x3070ff], [-0.9, 0x30d070]] as const) mesh(new THREE.OctahedronGeometry(0.07, 0), m.gem(c), crown, Math.sin(a) * 0.5, 0.02, Math.cos(a) * 0.5);
  const arms: [Arm, Arm] = [makeArm(m, chest, 1), makeArm(m, chest, -1)];
  const cape = makeCape(m, g);
  g.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.castShadow = o.receiveShadow = true; });
  return { g, body, chest, neck, head, jaw, mouth, arms, cape, halos, trails: [makeTrail(), makeTrail()] };
}

// ---- 자세 한 틀: 숨 · 숙임 · 턱 · 눈 · 망토 · 잔상 ----
export type KingPose = { lean: number; twist: number; look: number; jaw: number; arms: [ArmPose, ArmPose]; trail: [boolean, boolean]; palm: [number, number]; rage: number };
export function poseKing(k: KingRig, p: KingPose, time: number) {
  const breath = Math.sin(time * 1.6);
  k.body.position.y = 0.04 * breath;
  k.chest.rotation.set(0.32 + p.lean + 0.02 * breath, p.twist, 0);
  k.chest.scale.set(1 + 0.012 * breath, 1, 1 + 0.02 * breath);
  k.neck.forEach((n, i) => (n.rotation.y = (p.look / 3) * (i + 1) * 0.33));
  k.head.rotation.y = p.look * 0.4;
  k.jaw.rotation.x = 0.06 + p.jaw * 0.6 + 0.03 * Math.sin(time * 2.3);
  (k.mouth.material as THREE.MeshBasicMaterial).opacity = p.jaw * 0.9;
  for (const h of k.halos) h.scale.setScalar(1 + 0.2 * Math.sin(time * 9 + h.position.x * 30) + p.rage * 0.8);
  k.arms.forEach((a, i) => {
    setArm(a, p.arms[i]);
    a.palm.material.opacity = p.palm[i];
    a.palm.scale.setScalar(1 + p.palm[i] * 0.4 * (1 + Math.sin(time * 14) * 0.2));
  });
  placeCape(k.cape, k.g, k.chest, time);
  k.trails.forEach((t, i) => ((t.on = p.trail[i]), tickTrail(t, k.arms[i])));
}

// ---- 시안 동작(미리보기): 시간표로 되풀이 ----
export const KING_LOOP = 19;
const WIND_H: ArmPose = { lift: -1.45, out: 1.5, splay: 0.15, el: -0.2, elz: -1.5, wr: 0, wrz: -0.9, curl: 0.15 }; // 옆으로 크게 젖힌다(팔꿈치·손목이 뒤로 접힌다)
const HIT_H: ArmPose = { lift: -1.35, out: -1.15, splay: 0.05, el: 0, elz: 0.35, wr: 0, wrz: 0.6, curl: 0.25 }; // 앞을 가로질러 반대편까지
const WIND_V: ArmPose = { lift: -3.05, out: 0.2, splay: 0.1, el: 1.4, elz: 0, wr: 0.9, wrz: 0, curl: 0.2 }; // 머리 위로 들어 뒤로 꺾는다
const HIT_V: ArmPose = { lift: -1.05, out: 0.05, splay: 0.05, el: -0.15, elz: 0, wr: -0.35, wrz: 0, curl: 0.6 }; // 앞 땅으로 내리꽂는다
const SKY: ArmPose = { lift: -2.85, out: 0.35, splay: 0.25, el: -0.15, elz: 0, wr: -0.9, wrz: 0, curl: -0.35 }; // 하늘로 손바닥을 편다
const PULL: ArmPose = { lift: -1.45, out: 0.3, splay: 0.1, el: -0.12, elz: 0.08, wr: -0.3, wrz: 0, curl: 0.6 }; // 더 멀리 짚어 끌어당기기
export const KING_POSES = { WIND_H, HIT_H, WIND_V, HIT_V, SKY, PULL, get HUG() { return HUG; } }; // 2회차 그림(kingfx2.ts 왕의 역병)이 같은 자세를 쓴다
export type PreviewHooks = { slam: (x: number, z: number) => void; targets: () => THREE.Vector3[] };
export function previewPose(k: KingRig, t: number, time: number, hooks: PreviewHooks) {
  const idle = (i: number): ArmPose => ({ ...REST, lift: REST.lift + Math.sin(time * 1.3 + i * 2) * 0.05, curl: REST.curl + Math.sin(time * 3 + i) * 0.08 });
  const arms: [ArmPose, ArmPose] = [idle(0), idle(1)];
  const trail: [boolean, boolean] = [false, false];
  const palm: [number, number] = [0, 0];
  let [lean, twist, look, jaw, rage] = [0, 0, 0, 0, 0];
  // ① 오른팔 가로 채찍(1.5~4.2): 젖히고(1.1초) 0.45초에 휘두르고 돌아온다
  if (t >= 1.5 && t < 4.4) {
    const w = span(t, 1.5, 2.6), s = clamp((t - 2.6) / 0.45), back = span(t, 3.3, 4.4);
    arms[0] = t < 2.6 ? mix(idle(0), WIND_H, w) : mix(whip(WIND_H, HIT_H, s), idle(0), back);
    trail[0] = t > 2.6 && t < 3.15;
    twist = t < 2.6 ? 0.35 * w : lerp(lerp(0.35, -0.3, ease(s * 1.3)), 0, back);
    jaw = t > 2.5 && t < 3.3 ? 1 : 0;
  }
  // ② 왼팔 내리치기(4.6~7.4): 머리 위로 들어 앞 땅에 꽂는다 — 충격파
  if (t >= 4.6 && t < 7.4) {
    const w = span(t, 4.6, 5.8), s = clamp((t - 5.8) / 0.42), back = span(t, 6.5, 7.4);
    arms[1] = t < 5.8 ? mix(idle(1), WIND_V, w) : mix(whip(WIND_V, HIT_V, s), idle(1), back);
    trail[1] = t > 5.8 && t < 6.25;
    lean = t < 5.8 ? -0.25 * w : lerp(lerp(-0.25, 0.3, ease(s)), 0, back);
    jaw = t > 5.6 && t < 6.4 ? 1 : 0;
    if (t - 6.12 >= 0 && t - 6.12 < 0.05) { const p = k.arms[1].tip.getWorldPosition(V()); hooks.slam(p.x, p.z); }
  }
  // ③ 두 팔 엇갈려 치기(7.6~10.2)
  if (t >= 7.6 && t < 10.2) {
    const w = span(t, 7.6, 8.7), s = clamp((t - 8.7) / 0.5), back = span(t, 9.3, 10.2);
    for (const i of [0, 1]) arms[i] = t < 8.7 ? mix(idle(i), WIND_H, w) : mix(whip(WIND_H, { ...HIT_H, out: -0.6, lift: i ? -1.2 : -1.5 }, clamp(s - i * 0.12)), idle(i), back);
    trail[0] = trail[1] = t > 8.7 && t < 9.3;
    lean = t < 8.7 ? -0.15 * w : lerp(0.15, 0, back);
    jaw = t > 8.6 && t < 9.4 ? 1 : 0;
  }
  // ④ 불꽃놀이(10.5~14.2): 오른 손바닥을 하늘로 펴고 빛을 모아 다섯 발
  if (t >= 10.5 && t < 14.2) {
    const up = span(t, 10.5, 11.5) * (1 - span(t, 13.4, 14.2));
    arms[0] = mix(idle(0), SKY, up);
    palm[0] = clamp((t - 11) / 0.6) * (1 - span(t, 13.2, 13.6));
    rage = palm[0];
    lean = -0.3 * up;
    look = 0;
    jaw = up;
    for (let n = 0; n < 5; n++) {
      const at = 11.7 + n * 0.28;
      if (t - at >= 0 && t - at < 0.05) {
        const from = k.arms[0].palm.getWorldPosition(V());
        launch(from, hooks.targets()[n], FESTIVE[n % FESTIVE.length]);
      }
    }
  }
  // ⑤ 기어가기(14.5~19): 두 손을 번갈아 멀리 짚고 몸을 끌어당긴다 — 망토가 땅을 쓸며 따라온다
  if (t >= 14.5) {
    const c = (t - 14.5) / 2.2;
    for (const i of [0, 1]) {
      const ph = (c * 2 + i * 0.5) % 1;
      arms[i] = mix(idle(i), PULL, ph < 0.5 ? ease(ph * 2) : 1 - ease((ph - 0.5) * 2));
    }
    lean = 0.12;
    look = Math.sin(t * 1.5) * 0.3;
  }
  poseKing(k, { lean, twist, look, jaw, arms, trail, palm, rage }, time);
}
// 기어가기 동안 앞(+z)으로 움직인 거리(앞으로 4m 갔다가 뒤로 돌아온다)
export const previewCrawl = (t: number) => (t < 14.5 ? 0 : 4 * span(t, 14.5, 16.7) * (1 - span(t, 17.2, 19)));

// ======================= 실전: sim(kingraid.ts)을 따라 그린다 =======================
// 모형이 엔티티 자리·방향을 따르고, 단계마다 자세(채찍은 예고 동안 젖히고 → 맞는 순간 채찍처럼 휘두른다), 바닥 예고(부채꼴·띠·원), 터짐·충격파.
// 처음 나타나면 작은 몸에서 거인으로 부풀어 오르고, 쓰러지면 앞으로 엎어져 땅에 가라앉는다
const RAISE: ArmPose = { lift: -2.5, out: 0.2, splay: 0.15, el: 0.9, elz: 0, wr: 0.3, wrz: 0, curl: 1.2 }; // 주먹을 치켜든다
const FIST: ArmPose = { lift: -1.1, out: 0.3, splay: 0.1, el: -0.25, elz: 0, wr: -0.2, wrz: 0, curl: 1.2 }; // 주먹으로 땅을 친다
const ROAR: ArmPose = { lift: -2.0, out: 1.1, splay: 0.4, el: -0.3, elz: 0, wr: -0.4, wrz: 0, curl: -0.3 }; // 팔을 활짝 벌리고 울부짖는다
const HUG: ArmPose = { lift: -1.5, out: -1.2, splay: 0.1, el: 2.0, elz: 0.6, wr: 0.5, wrz: 0.5, curl: 1.3 }; // 호수의 심장: 두 팔을 가슴 앞에서 엇갈려 제 몸을 끌어안는다
// 검은 막(호수의 심장): 국왕 몸 마디마다 한 겹 더 씌운 검은 물. level(세계 y) 위는 버린다 — 발→머리로 차오르고, 가라앉을 땐 위에서부터 흘러내린다
const shellU = { uLevel: { value: -1 }, uTime: { value: 0 }, uRipple: { value: new THREE.Vector4(0, -99, 0, 9) }, uAlpha: { value: 1 } };
const shellMat = (() => {
  const m = new THREE.MeshStandardMaterial({ color: 0x020304, roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.93, depthWrite: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shellU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform float uLevel, uTime, uAlpha;\nuniform vec4 uRipple;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vWP.y > uLevel) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);
        float band = pow(0.5 + 0.5 * sin(vWP.y * 2.6 + uTime * 2.2 + sin(vWP.x * 1.3 + vWP.z) * 1.2), 10.0); // 흘러내리는 반사광 띠
        float edge = 1.0 - smoothstep(0.0, 0.35, uLevel - vWP.y); // 차오르는 물 끝
        float rd = distance(vWP, uRipple.xyz), rr = uRipple.w * 7.0;
        float rip = (1.0 - smoothstep(0.0, 0.25, abs(rd - rr))) * (1.0 - clamp(uRipple.w / 0.45, 0.0, 1.0)); // 막힘 물결
        totalEmissiveRadiance += vec3(0.22, 0.32, 0.42) * (fres * 0.3 + band * 0.22 + edge * 0.7 + rip * 1.8);`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= uAlpha;');
  };
  return m;
})();
function addShell(k: KingRig) {
  const skip = new Set<THREE.Object3D>([...k.halos, k.mouth, ...k.arms.map((a) => a.palm)]);
  const list: THREE.Mesh[] = [];
  k.body.traverse((o) => { if (o instanceof THREE.Mesh && !skip.has(o) && !(o.material as THREE.Material).transparent) list.push(o); });
  for (const o of list) { const c = new THREE.Mesh(o.geometry, shellMat); c.scale.setScalar(1.06); c.name = 'shell'; c.visible = false; o.add(c); }
  k.arms.forEach((a) => a.sh.traverse((o) => { if (o instanceof THREE.Mesh && o.name !== 'shell' && !skip.has(o) && !(o.material as THREE.Material).transparent && !o.children.some((c) => c.name === 'shell')) { const c = new THREE.Mesh(o.geometry, shellMat); c.scale.setScalar(1.06); c.name = 'shell'; c.visible = false; o.add(c); } }));
}
const setShell = (k: KingRig, on: boolean) => k.g.traverse((o) => { if (o.name === 'shell') o.visible = on; });
const kneelGlow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); // 무릎 꿇은 국왕의 열린 가슴
const kneelRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); // 누구나 쳐도 된다(예고 표시)
kneelRing.rotation.x = -Math.PI / 2;
const warnMat = (o = 0.4) => new THREE.MeshBasicMaterial({ color: 0xff2810, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const fan = new THREE.Mesh(new THREE.RingGeometry(1, 2, 48), warnMat());
fan.rotation.x = -Math.PI / 2;
const strip = new THREE.Group();
const stripPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), warnMat());
stripPlane.rotation.x = -Math.PI / 2;
strip.add(stripPlane);
const marks: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = [];
kingFx.add(fan, strip);
const roarRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), warnMat(0.5)); // 울부짖음이 닿는 둘레
roarRing.rotation.x = -Math.PI / 2;
kingFx.add(roarRing);
const slowRing = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.6, 32), new THREE.MeshBasicMaterial({ color: 0x8a1020, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false })); // 느려진 주인공 발밑
slowRing.rotation.x = -Math.PI / 2;
kingFx.add(slowRing);
const DOME = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
type Live = { id: number; rig: KingRig; age: number; yaw: number; px: number; pz: number; seen: number; pounds: Mark[]; gone: number; roared: number; lvl: number; hits: number; weak: number; glow: number; glowMax: number; rec: number; recLean: number; recTwist: number; stopT: number; glowWeak: boolean }; // roared = 울부짖은 뒤 지난 초 // lvl = 검은 막이 덮은 몫(0~1)
let live: Live | null = null;
export const kingZoom = () => (live ? lerp(0.72, 1, shrink ?? 0) : null);
// 빛 엔딩: 빛기둥 속에서 변할 때(0.35배에서 자람)를 거꾸로 — 0 = 거인 그대로, 1 = 사람 크기로 줄어 사라졌다. null = 없음(main freeKing)
let shrink: number | null = null;
export const setKingShrink = (k: typeof shrink) => (shrink = k);
// 국왕 가슴(세계 좌표) — 호수의 심장 핏줄이 여기로 이어진다(heartfx.ts)
export const kingChestAt = () => (live ? live.rig.chest.localToWorld(V(0, 1.78, 0.55)) : null);
function ring(x: number, z: number, r: number, color: number, life = 0.5) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), addMat(color));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.07, z);
  kingFx.add(m);
  sparks.push({ m, v: V(), life, age: 0, grav: 0, drag: 0, grow: r });
}
function dust(x: number, z: number, n: number, color = 0x6a5a40) {
  for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, sp = 2 + rnd() * 3; spark(V(x, 0.2, z), V(Math.cos(a) * sp, 1.5 + rnd() * 2.5, Math.sin(a) * sp), i % 3 ? color : 0xff4020, 0.6 + rnd() * 0.4, 9, 0.5, 1.4); }
}
export function kingLive(world: World, dt: number, time: number) {
  const e = world.entities.find((x) => x.skin === 'raid_king');
  const s = kingState(world);
  fan.visible = strip.visible = roarRing.visible = slowRing.visible = kneelGlow.visible = kneelRing.visible = false;
  for (const m of marks) m.visible = false;
  if (!e || !s || (e.state === 'dead' && live && live.gone > 6)) {
    if (live && (!e || live.id !== e.id || live.gone > 6)) kingFx.remove(live.rig.g), live.rig.trails.forEach((t) => kingFx.remove(t.mesh));
    if (!e || !s || live?.id !== e.id) live = null;
    return;
  }
  if (!live || live.id !== e.id) {
    const rig = makeKingRig();
    kingFx.add(rig.g);
    live = { id: e.id, rig, age: 0, yaw: e.facing, px: e.x, pz: e.z, seen: s.events.length, pounds: [], gone: 0, roared: 9, lvl: 0, hits: s.hits, weak: s.weak, glow: 0, glowMax: 1, rec: 0, recLean: 0, recTwist: 0, stopT: 9, glowWeak: false };
    addShell(rig);
    if (!kneelGlow.parent) rig.chest.add(kneelGlow), kingFx.add(kneelRing);
    else rig.chest.add(kneelGlow);
    dust(e.x, e.z, 40, 0x201018);
    rumble(0.3);
  }
  const L = live, k = L.rig;
  L.age += dt;
  L.roared += dt;
  const moving = Math.hypot(e.x - L.px, e.z - L.pz) > 1e-3;
  [L.px, L.pz] = [e.x, e.z];
  let d = e.facing - L.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  L.yaw += d * Math.min(1, dt * 10);
  k.g.position.set(e.x, 0, e.z);
  k.g.rotation.y = L.yaw;
  k.g.scale.setScalar(lerp(0.35, 1, ease(L.age / 1.4)) * (1 + (KPLAGUE.grow - 1) * ease(kingGrown(world)))); // 무릎 꿇은 사람에서 거인으로, 역병 2단계엔 검은 호수를 머금고 더
  k.cape.sway = -d * 1.5;
  // 자세
  const idle = (i: number): ArmPose => ({ ...REST, lift: REST.lift + Math.sin(time * 1.3 + i * 2) * 0.05, curl: REST.curl + Math.sin(time * 3 + i) * 0.08 });
  const arms: [ArmPose, ArmPose] = [idle(0), idle(1)];
  const trail: [boolean, boolean] = [false, false];
  const palm: [number, number] = [0, 0];
  let [lean, twist, jaw, rage] = [0, 0, 0, 0];
  const t = s.t;
  const spared = kingSpared(world), kneel = kingKneeling(world);
  if (shrink !== null && e.state === 'dead') {
    // 무릎 꿇은 자세 그대로 금빛으로 타오르며 줄어든다
    L.gone += dt;
    const f = ease(shrink);
    k.g.scale.multiplyScalar(lerp(1, 0.35, f));
    k.g.position.y = lerp(-0.7, 0, f);
    k.g.visible = shrink < 1;
    arms[0] = mix(FIST, idle(0), 0.3);
    arms[1] = mix(FIST, idle(1), 0.3);
    [lean, jaw] = [lerp(0.55, 0.2, f), 0.5 * (1 - f)];
    k.halos.forEach((h) => (h.visible = false));
  } else if (spared || kneel) {
    // 빛 2단계: 무릎 꿇고 몸부림친다 — 몸을 낮추고 앞으로 숙여, 두 손으로 땅을 짚고 떨며, 이따금 고개를 쳐든다
    const writhe = Math.sin(time * 7) * 0.08 + Math.sin(time * 2.3) * 0.12;
    k.g.position.y = -0.7;
    arms[0] = mix(FIST, idle(0), 0.3 + writhe);
    arms[1] = mix(FIST, idle(1), 0.3 - writhe);
    [lean, jaw, rage] = [0.55 + writhe, 0.5 + 0.5 * Math.max(0, Math.sin(time * 1.7)), 0.2];
    if (kneel) {
      // 역병 2단계: 심장이 깨져 무릎 꿇었다 — 열린 가슴이 금빛으로 맥박치고, 몸 둘레에 옅은 금빛 고리
      const beat = 0.5 + 0.5 * Math.sin(time * 6);
      kneelGlow.visible = kneelRing.visible = true;
      kneelGlow.position.set(0, 1.78, 0.75);
      kneelGlow.scale.setScalar(0.8 + 0.5 * beat);
      kneelGlow.material.opacity = 0.35 + 0.4 * beat;
      kneelRing.position.set(e.x, 0.07, e.z);
      kneelRing.scale.setScalar(ROYAL.chest.r * 1.4 * k.g.scale.x);
      kneelRing.material.opacity = 0.25 + 0.15 * beat;
    }
  } else if (e.state === 'dead') {
    L.gone += dt;
    lean = 0.9 * ease(L.gone / 1.2);
    jaw = 0.6;
    k.g.position.y = -3.5 * ease((L.gone - 2.5) / 3);
    k.halos.forEach((h) => (h.visible = L.gone < 2));
  } else if (s.phase === 'sweepWind') {
    arms[0] = mix(idle(0), WIND_H, ease(t / ROYAL.sweep.wind));
    twist = 0.35 * ease(t / ROYAL.sweep.wind);
    fan.visible = true;
    fan.geometry.dispose();
    fan.geometry = new THREE.RingGeometry(ROYAL.sweep.r0, ROYAL.sweep.r1, 48, 1, e.facing - Math.PI / 2 - ROYAL.sweep.half, ROYAL.sweep.half * 2);
    fan.position.set(e.x, 0.06, e.z);
    fan.material.opacity = 0.25 + 0.35 * (t / ROYAL.sweep.wind);
  } else if (s.phase === 'sweepRec') {
    arms[0] = mix(whip(WIND_H, HIT_H, t / 0.32), idle(0), ease((t - 0.4) / (ROYAL.sweep.rec - 0.4)));
    trail[0] = t < 0.36;
    twist = lerp(lerp(0.35, -0.3, ease(t / 0.3)), 0, ease((t - 0.4) / 0.35));
    jaw = t < 0.4 ? 1 : 0;
  } else if (s.phase === 'slamWind') {
    arms[1] = mix(idle(1), WIND_V, ease(t / ROYAL.slam.wind));
    lean = -0.25 * ease(t / ROYAL.slam.wind);
    strip.visible = true;
    const [from, to] = [ROYAL.slam.from, ROYAL.slam.to];
    strip.position.set(e.x + s.dir[0] * (from + to) / 2, 0.06, e.z + s.dir[1] * (from + to) / 2);
    strip.rotation.y = Math.atan2(s.dir[0], s.dir[1]);
    stripPlane.scale.set(ROYAL.slam.w * 2, to - from, 1);
    stripPlane.material.opacity = 0.25 + 0.35 * (t / ROYAL.slam.wind);
  } else if (s.phase === 'slamRec') {
    arms[1] = mix(whip(WIND_V, HIT_V, t / 0.3), idle(1), ease((t - 0.5) / (ROYAL.slam.rec - 0.5)));
    trail[1] = t < 0.34;
    lean = lerp(lerp(-0.25, 0.3, ease(t / 0.3)), 0, ease((t - 0.5) / 0.4));
    jaw = t < 0.5 ? 1 : 0;
  } else if (s.phase === 'fire' || s.phase === 'fireRec') {
    const up = s.phase === 'fire' ? ease(t / ROYAL.fire.cast) : 1 - ease(t / ROYAL.fire.rec);
    arms[0] = mix(idle(0), SKY, up);
    palm[0] = s.phase === 'fire' ? clamp(t / ROYAL.fire.cast) : 1 - clamp(t / 0.3);
    [lean, jaw, rage] = [-0.3 * up, up, palm[0]];
  } else if (s.phase === 'frenzy') {
    for (const i of [0, 1] as const) {
      const m = s.pounds.filter((p) => p.side === i).sort((a, b) => a.t - b.t)[0];
      if (!m) { arms[i] = mix(FIST, idle(i), 0.4); continue; }
      const p = 1 - m.t / ROYAL.frenzy.warn;
      arms[i] = p < 0.65 ? mix(FIST, RAISE, ease(p / 0.65)) : whip(RAISE, FIST, (p - 0.65) / 0.35);
    }
    [lean, jaw, rage] = [0.15, 1, 0.8];
  } else if (s.phase === 'roar') {
    // 숨을 들이켠다: 몸을 뒤로 젖히고 팔을 벌리고, 바닥 고리 둘레의 흙먼지가 입으로 빨려 든다, 땅이 점점 떨린다
    const k2 = ease(t / ROYAL.roar.wind);
    arms[0] = mix(idle(0), ROAR, k2);
    arms[1] = mix(idle(1), ROAR, k2);
    [lean, jaw, rage] = [-0.55 * k2, k2, 0.5 + k2];
    roarRing.visible = true;
    roarRing.position.set(e.x, 0.07, e.z);
    roarRing.scale.setScalar(ROYAL.roar.r * (1.15 - 0.15 * k2));
    roarRing.material.opacity = 0.35 + 0.4 * Math.abs(Math.sin(t * 14));
    const head = k.head.getWorldPosition(V());
    for (let i = 0; i < 3; i++) {
      const a = rnd() * Math.PI * 2, p = V(e.x + Math.cos(a) * ROYAL.roar.r, 0.2, e.z + Math.sin(a) * ROYAL.roar.r);
      spark(p, head.clone().sub(p).multiplyScalar(1.3), i ? 0x6a5040 : 0xff3018, 0.75, 0, 0, 1.2);
    }
    rumble(0.06 + 0.12 * k2);
  } else if (L.roared < 0.8) {
    // 터진 뒤: 고개를 앞으로 내밀고 입을 찢어지게 벌린 채 팔을 활짝 벌린 자세로 잠깐 버틴다
    const h = 1 - ease((L.roared - 0.45) / 0.35);
    arms[0] = mix(idle(0), { ...ROAR, lift: -1.7, out: 1.3 }, h);
    arms[1] = mix(idle(1), { ...ROAR, lift: -1.7, out: 1.3 }, h);
    [lean, jaw, rage] = [0.35 * h, h, 1.4 * h];
  } else if (s.phase === 'shell') {
    // 호수의 심장: 어깨를 움츠리며 두 팔로 제 몸을 끌어안는다(고개를 숙인다)
    const h = ease(t / KPLAGUE.heart.cast);
    arms[0] = mix(idle(0), HUG, h);
    arms[1] = mix(idle(1), HUG, h);
    [lean, jaw, rage] = [0.3 * h, 0, 0.3];
  } else if (moving) {
    const c = time / 2.2;
    for (const i of [0, 1] as const) { const ph = (c * 2 + i * 0.5) % 1; arms[i] = mix(idle(i), PULL, ph < 0.5 ? ease(ph * 2) : 1 - ease((ph - 0.5) * 2)); }
    lean = 0.12;
  }
  // 막을 두른 동안: 다른 기술을 쓰지 않을 땐 반쯤 끌어안은 채 웅크려 있다
  const shelled = kingShelled(world);
  const hugK = s.phase === 'shell' ? ease(t / KPLAGUE.heart.cast) : shelled && (s.phase === 'idle' || moving) ? 0.6 : 0;
  if (shelled && s.phase === 'idle') (arms[0] = mix(arms[0], HUG, 0.6)), (arms[1] = mix(arms[1], HUG, 0.6)), (lean += 0.18);
  // 맞았다: 번쩍임·움찔(맞은 쪽 반대로 젖힌다)·튀는 것
  L.stopT += dt;
  if (s.hits > L.hits) {
    const weak = s.weak > L.weak, h = weak ? HIT.weak : HIT.limb;
    [L.hits, L.weak] = [s.hits, s.weak];
    const hero = world.entities[0], dd = Math.hypot(hero.x - e.x, hero.z - e.z) || 1;
    const side = Math.sign((hero.x - e.x) * Math.cos(e.facing) - (hero.z - e.z) * Math.sin(e.facing)) || 1; // 주인공이 국왕 오른쪽(+)인지
    [L.glow, L.glowMax, L.rec, L.recLean, L.recTwist] = [h.life, h.life, 1, -h.lean, -side * h.twist];
    L.glowWeak = weak;
    const c = k.chest.getWorldPosition(V()), r = 1.1 * k.g.scale.x;
    const p = V(e.x + ((hero.x - e.x) / dd) * r, c.y + (weak ? 0.2 : 0.8), e.z + ((hero.z - e.z) / dd) * r);
    if (weak) {
      burst(p.x, p.y, p.z, 14, 4.5, [0x6a0610, 0xc81822, 0x1a0204], 9, 0.8, true, 1.2); // 검붉은 핏줄기
      burst(p.x, p.y, p.z, 6, 6, [0xffd0a0, 0xff6030], 6, 0.5);
      if (HIT.weak.stopGap <= L.stopT) (L.stopT = 0), pause(HIT.weak.stop), rumble(HIT.weak.shake);
    } else burst(p.x, p.y, p.z, 5, 3.5, [0x8a8680, 0xc8c0b0], 9, 0.5); // 잿빛 불똥
  }
  L.glow = Math.max(0, L.glow - dt);
  const g = (L.glowWeak ? HIT.weak : HIT.limb).glow, f = L.glow / L.glowMax; // 사그라든다
  hitU.uHit.value.setRGB(g[0] * f, g[1] * f, g[2] * f);
  if (shrink !== null) hitU.uHit.value.setRGB(1.3 * shrink, shrink, 0.55 * shrink); // 빛에 하얗게 잠긴다
  L.rec = Math.max(0, L.rec - dt / 0.22);
  const kick = L.rec * L.rec * (3 - 2 * L.rec); // 한순간 젖혔다가 돌아온다
  [lean, twist] = [lean + L.recLean * kick, twist + L.recTwist * kick];
  poseKing(k, { lean, twist, look: 0, jaw, arms, trail, palm, rage }, time);
  k.head.rotation.x = -0.45 + 0.4 * hugK; // 고개를 숙인다
  // 검은 막: 차오르고(cast) · 덮여 있고 · 깨지면 한순간 · 가라앉으면 위에서부터 흘러내린다
  const target = shelled ? (s.phase === 'shell' ? ease(t / KPLAGUE.heart.cast) : 1) : 0;
  L.lvl = target >= L.lvl ? target : Math.max(target, L.lvl - dt / KPLAGUE.heart.sink);
  if (kneel) L.lvl = 0; // 깨졌다: 한순간에(조각은 사건에서)
  const top = k.head.getWorldPosition(V()).y + 1.4 * k.g.scale.x;
  shellU.uLevel.value = L.lvl > 0.001 ? lerp(k.g.position.y - 0.2, top, L.lvl) : -99;
  shellU.uTime.value = time;
  shellU.uRipple.value.w += dt;
  setShell(k, L.lvl > 0.001);
  // 날려 가는 주인공 발밑 흙먼지, 느려진 동안 발밑에 검붉은 고리
  const hero = world.entities[0];
  if (s.push && rnd() < 0.8) spark(V(hero.x, 0.1, hero.z), V(-s.push.dx * 2 + (rnd() - 0.5), 1 + rnd(), -s.push.dz * 2 + (rnd() - 0.5)), 0x7a6448, 0.5, 4, 1, 1.2);
  if (s.slowT > 0) {
    slowRing.visible = true;
    slowRing.position.set(hero.x, 0.05, hero.z);
    slowRing.rotation.z = time * 3;
    slowRing.material.opacity = Math.min(1, s.slowT) * (0.45 + 0.2 * Math.sin(time * 8));
  }
  // 바닥 예고: 떨어질 주먹(원이 점점 차오른다)
  s.pounds.forEach((p, i) => {
    const m = (marks[i] ??= (() => { const c = new THREE.Mesh(new THREE.CircleGeometry(ROYAL.frenzy.r, 32), warnMat()); c.rotation.x = -Math.PI / 2; kingFx.add(c); return c; })());
    m.visible = true;
    m.position.set(p.x, 0.065, p.z);
    m.material.opacity = 0.2 + 0.45 * (1 - p.t / ROYAL.frenzy.warn);
  });
  // 주먹이 떨어진 자리: 흙먼지·충격파
  for (const p of L.pounds) if (!s.pounds.includes(p)) dust(p.x, p.z, 14), ring(p.x, p.z, ROYAL.frenzy.r, 0xff6030, 0.35), rumble(0.08);
  L.pounds = [...s.pounds];
  // 새 사건
  for (; L.seen < s.events.length; L.seen++) {
    const ev = s.events[L.seen];
    if (ev === 'sweep') rumble(0.12);
    if (ev === 'shell') rumble(0.2), burst(e.x, 0.2, e.z, 30, 3, [0x05070b, 0x1a2430, 0x3a5068], -1.5, 1.2, true, 1.6); // 발밑 호수에서 검은 물이 휘감아 오른다
    if (ev === 'blocked') {
      // 막힘: 주인공 쪽 막 표면에서 물결이 퍼지고 검은 물방울이 튄다
      const hero = world.entities[0], c = k.chest.getWorldPosition(V());
      const dd = Math.hypot(hero.x - e.x, hero.z - e.z) || 1;
      const p = V(e.x + ((hero.x - e.x) / dd) * 1.3 * k.g.scale.x, c.y + 0.6, e.z + ((hero.z - e.z) / dd) * 1.3 * k.g.scale.x);
      shellU.uRipple.value.set(p.x, p.y, p.z, 0);
      burst(p.x, p.y, p.z, 8, 2.5, [0x05070b, 0x3a5068], 6, 0.6, true, 1.1);
    }
    if (ev === 'heartBreak') {
      // 막이 유리처럼 깨져 검은 조각으로 쏟아진다 → 비명 → 무릎
      const c = k.chest.getWorldPosition(V());
      burst(c.x, c.y, c.z, 50, 8, [0x05070a, 0x8fb0d0, 0x0e141c, 0xc8e0ff], 9, 1.2, false, 2.6);
      burst(c.x, c.y + 1.5, c.z, 26, 6, [0x05070a, 0x8fb0d0], 9, 1.5, false, 2);
      shockwave(e.x, e.z, 6, 0x5a7896, 0.7);
      impact(3);
      rumble(0.5);
      pause(0.1);
    }
    if (ev === 'heartSink') rumble(0.25);
    if (ev === 'slam') { const [x, z] = [e.x + s.dir[0] * 7, e.z + s.dir[1] * 7]; dust(x, z, 30); ring(x, z, 4, 0xff5030); rumble(0.25); }
    if (ev === 'launch') s.shells.forEach((m, i) => launch(k.arms[0].palm.getWorldPosition(V()), V(m.x, 0, m.z), FESTIVE[i % FESTIVE.length], m.t));
    if (ev === 'roar') {
      L.roared = 0;
      // 충격파: 번지는 반구 막 · 고리 셋 · 바깥으로 쓸려 가는 흙먼지 · 번쩍임 · 큰 흔들림과 짧은 멈춤
      const dome = new THREE.Mesh(DOME, addMat(0xff7a50));
      dome.position.set(e.x, 0, e.z);
      kingFx.add(dome);
      sparks.push({ m: dome, v: V(), life: 0.55, age: 0, grav: 0, drag: 0, grow: ROYAL.roar.r + 2 });
      ring(e.x, e.z, ROYAL.roar.r + 3, 0xfff0e0, 0.5);
      ring(e.x, e.z, ROYAL.roar.r + 1, 0xff3018, 0.65);
      ring(e.x, e.z, ROYAL.roar.r - 1.5, 0x804020, 0.8);
      for (let i = 0; i < 80; i++) { const a = (i / 80) * Math.PI * 2 + rnd() * 0.1, sp = 9 + rnd() * 6; spark(V(e.x + Math.cos(a) * 1.5, 0.15 + rnd() * 0.4, e.z + Math.sin(a) * 1.5), V(Math.cos(a) * sp, 0.5 + rnd() * 2, Math.sin(a) * sp), i % 4 ? 0x7a6448 : 0xff4020, 0.7 + rnd() * 0.3, 3, 2.5, 1.5); }
      const flash = new THREE.PointLight(0xff5030, 80, 16, 1.2);
      flash.position.copy(k.head.getWorldPosition(V()));
      kingFx.add(flash);
      sparks.push({ m: flash as unknown as THREE.Mesh, v: V(), life: 0.45, age: 0, grav: 0, drag: 0 });
      rumble(0.7);
      pause(0.09);
    }
  }
}
