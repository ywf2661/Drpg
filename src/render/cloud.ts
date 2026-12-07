// 뇌운(마법사 번개 궁극) 그림. sim은 wizard.ts의 tempest·tickStorm(w.storm)
// - 먹구름: 납작한 구름 덩이 여럿이 천천히 끓어오르며 돈다. 밑은 어둡고 위 가장자리는 은빛, 가장자리는 옅게 풀린다
// - 벼락: sim이 벼락을 내릴 때마다(n이 늘면) 구름 밑에서 그 적까지 꺾인 줄기 + 곁가지, 구름 속이 하얗게 번쩍인다
// - 그 사이에도 구름 속에서 가끔 푸르게 우르릉거린다
// - 빗줄기가 구름 밑으로 떨어지고, 바닥에 둥근 그림자. 나타날 때 부풀고 끝날 때 옅어진다. 주인공을 살짝 늦게 따라온다
import * as THREE from 'three';
import type { World } from '../sim/world';
import { line } from './iaido';

export const cloudGroup = new THREE.Group();

const C = { y: 3, puffs: 13, spread: 1.0, rain: 28, rainLen: 0.25, rainSpeed: 9, fadeIn: 0.35, fadeOut: 0.6, follow: 5, bolt: 0.2, segs: 7, jag: 0.45, shadow: 1.7 };
const BOLT = { core: 0xf2fbff, glow: 0x7cc4ff, cw: 0.09, gw: 0.3 };
const STRIP = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0); // 끝이 뾰족하지 않은 띠: 마디마다 이어져 한 줄기로 보이게

const puffMat = () =>
  new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, alpha: { value: 0 }, flash: { value: 0 }, glow: { value: 0 }, base: { value: C.y } },
    vertexShader: /* glsl */ `
      uniform float time;
      varying vec3 vN;
      varying float vUp;
      varying float vH;
      void main() {
        vec3 p = position + normal * 0.09 * sin(time * 1.6 + position.x * 3.1 + position.z * 2.3 + position.y * 4.0); // 끓어오르는 겉면
        vN = normalize(normalMatrix * normal);
        vUp = normal.y * 0.5 + 0.5;
        vH = (modelMatrix * vec4(p, 1.0)).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    // 직교 카메라라 시선은 늘 (0, 0, 1): 가장자리(시선과 직각)일수록 rim이 크다
    fragmentShader: /* glsl */ `
      uniform float alpha;
      uniform float flash;
      uniform float glow;
      uniform float base;
      varying vec3 vN;
      varying float vUp;
      varying float vH;
      void main() {
        float rim = pow(1.0 - abs(vN.z), 2.0);
        float h = clamp((vH - base + 0.35) / 1.0, 0.0, 1.0); // 구름 전체에서의 높이: 한 덩어리로 밑은 어둡고 위는 밝다
        vec3 col = mix(vec3(0.035, 0.04, 0.07), vec3(0.2, 0.22, 0.3), h * h) * (0.75 + 0.25 * vUp);
        col += vec3(0.16, 0.18, 0.26) * rim * h * h * vUp; // 꼭대기 가장자리만 은빛
        col += vec3(0.55, 0.72, 1.0) * flash * (1.2 - h); // 벼락: 밑에서부터 하얗게
        col += vec3(0.2, 0.3, 0.8) * glow * (1.0 - h); // 속에서 우르릉
        gl_FragColor = vec4(col, alpha * (1.0 - rim * rim * 0.9));
      }`,
    transparent: true,
    depthWrite: false,
  });
const puffGeo = new THREE.SphereGeometry(1, 16, 12);
const rainMat = new THREE.LineBasicMaterial({ color: 0x9fb6dc, transparent: true, depthWrite: false });
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, map: radial() });
const shadowGeo = new THREE.PlaneGeometry(C.shadow * 2, C.shadow * 2).rotateX(-Math.PI / 2);

function radial() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type Cloud = { root: THREE.Group; body: THREE.Group; puffs: THREE.Mesh[]; mat: THREE.ShaderMaterial; rain: THREE.LineSegments; drops: Float32Array; shadow: THREE.Mesh; age: number; n: number; flash: number; rumble: number; glow: number };
const clouds = new Map<number, Cloud>();

function makeCloud(x: number, z: number): Cloud {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const mat = puffMat();
  const puffs: THREE.Mesh[] = [];
  for (let i = 0; i < C.puffs; i++) {
    const top = i >= C.puffs - 4; // 마지막 넷은 위에 얹힌 덩이
    const a = i * 2.39996, d = (top ? 0.45 : C.spread) * Math.sqrt((i % 8 + 0.5) / 8);
    const r = (top ? 0.42 : 0.45) + hash(i) * 0.3;
    const m = new THREE.Mesh(puffGeo, mat);
    m.position.set(Math.sin(a) * d, top ? 0.22 + hash(i + 9) * 0.12 : hash(i + 3) * 0.1, Math.cos(a) * d);
    m.scale.set(r, r * 0.55, r);
    m.userData = { base: m.position.clone(), r, k: hash(i + 5) * 6.28 };
    m.renderOrder = 5;
    body.add(m);
    puffs.push(m);
  }
  const drops = new Float32Array(C.rain * 6);
  const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(drops, 3)), rainMat);
  for (let i = 0; i < C.rain; i++) drop(drops, i, hash(i + 20) * C.y);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat.clone());
  shadow.position.y = 0.03 - C.y;
  root.add(body, rain, shadow);
  root.position.set(x, C.y, z);
  cloudGroup.add(root);
  return { root, body, puffs, mat, rain, drops, shadow, age: 0, n: 0, flash: 0, rumble: 0.5, glow: 0 };
}

// 빗방울 하나를 구름 밑 아무 데나 둔다. fall: 구름에서 떨어진 거리
function drop(d: Float32Array, i: number, fall: number) {
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * C.spread;
  const [x, z, y] = [Math.sin(a) * r, Math.cos(a) * r, -0.15 - fall];
  d.set([x, y, z, x - 0.04, y + C.rainLen, z - 0.04], i * 6);
}

// 구름 밑에서 (tx, tz)의 적까지 꺾인 벼락 줄기. 굵은 푸른 빛 + 가는 흰 심, 곁가지 하나둘
function bolt(from: THREE.Vector3, tx: number, tz: number) {
  const to = new THREE.Vector3(tx, 0.15, tz);
  let prev = from;
  for (let i = 1; i <= C.segs; i++) {
    const t = i / C.segs;
    const q = i === C.segs ? to : from.clone().lerp(to, t).add(new THREE.Vector3((Math.random() - 0.5) * C.jag, (Math.random() - 0.5) * C.jag * 0.4, (Math.random() - 0.5) * C.jag));
    line(prev, q, { geo: STRIP, color: BOLT.glow, width: BOLT.gw, life: C.bolt });
    line(prev, q, { geo: STRIP, color: BOLT.core, width: BOLT.cw, life: C.bolt, over: true });
    if (i > 1 && i < C.segs - 1 && Math.random() < 0.35) {
      const b = q.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, -0.5 - Math.random() * 0.4, (Math.random() - 0.5) * 1.2));
      line(q, b, { geo: STRIP, color: BOLT.glow, width: BOLT.cw * 1.2, life: C.bolt * 0.8 });
    }
    prev = q;
  }
}

export function cloudFx(world: World, time: number, dt: number) {
  for (const s of world.storm) {
    let c = clouds.get(s.id);
    if (!c) clouds.set(s.id, (c = makeCloud(s.x, s.z)));
    c.age += dt;
    const k = Math.min(1, c.age / C.fadeIn) * Math.min(1, s.t / C.fadeOut);
    const p = c.root.position;
    p.x += (s.x - p.x) * (1 - Math.exp(-C.follow * dt)); // 살짝 늦게 따라온다
    p.z += (s.z - p.z) * (1 - Math.exp(-C.follow * dt));
    if (s.n !== c.n) {
      if (s.n > c.n) bolt(new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.8, C.y - 0.25, p.z + (Math.random() - 0.5) * 0.8), s.tx, s.tz);
      c.n = s.n;
      c.flash = 1;
    }
    if ((c.rumble -= dt) <= 0) ((c.rumble = 0.6 + Math.random() * 1.2), (c.glow = 0.5 + Math.random() * 0.5)); // 속에서 우르릉
    c.flash = Math.max(0, c.flash - dt * 5);
    c.glow = Math.max(0, c.glow - dt * 3);
    const u = c.mat.uniforms;
    u.time.value = time;
    u.alpha.value = 0.92 * k;
    u.flash.value = c.flash;
    u.glow.value = c.glow * (0.6 + 0.4 * Math.sin(time * 40)); // 깜빡깜빡
    c.body.scale.setScalar(0.6 + 0.4 * k);
    c.body.rotation.y += dt * 0.25;
    for (const m of c.puffs) {
      const { base, r, k: ph } = m.userData as { base: THREE.Vector3; r: number; k: number };
      m.position.set(base.x, base.y + Math.sin(time * 1.3 + ph) * 0.06, base.z);
      const b = 1 + Math.sin(time * 0.9 + ph * 2) * 0.06; // 부풀었다 가라앉는다
      m.scale.set(r * b, r * 0.55 * b, r * b);
    }
    const d = c.drops;
    for (let i = 0; i < C.rain; i++) {
      const y = d[i * 6 + 1] - C.rainSpeed * dt;
      if (y < -C.y) drop(d, i, 0);
      else (d[i * 6 + 1] = y), (d[i * 6 + 4] = y + C.rainLen);
    }
    c.rain.geometry.getAttribute('position').needsUpdate = true;
    rainMat.opacity = 0.35 * k;
    (c.shadow.material as THREE.MeshBasicMaterial).opacity = 0.35 * k;
  }
  const live = new Set(world.storm.map((s) => s.id));
  for (const [id, c] of clouds) {
    if (live.has(id)) continue;
    c.root.removeFromParent();
    c.mat.dispose();
    c.rain.geometry.dispose();
    (c.shadow.material as THREE.Material).dispose();
    clouds.delete(id);
  }
}
