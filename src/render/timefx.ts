// 시간 전설 그림(sim/timelegends.ts). 폭주하는 시간: 발밑에 시계 문자판(테·눈금 열둘)이 깔리고 바늘 둘이 미친 듯이 돈다.
// 끝나기 직전엔 깜빡이고, 시간의 반동 동안엔 문자판이 잿빛으로 식으며 바늘이 멈춘다.
// 멈춘 순간: 멈춰 선 화살 밑에 맥박치는 푸른 고리와, 날아갈 쪽으로 옅은 줄. sim은 바꾸지 않는다
import * as THREE from 'three';
import { crumbleIn, TIME } from '../sim/timelegends';
import type { Ally, World } from '../sim/rules';
import type { Sprite } from './sprites';

export const timeGroup = new THREE.Group();
const BLUE = 0x8fd3ff;
const GOLD = 0xffd36a;
const R = 1.6; // 문자판 반지름(m)
const mat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });

const dial = new THREE.Group();
const face = new THREE.Mesh(new THREE.CircleGeometry(R, 48).rotateX(-Math.PI / 2), Object.assign(mat(0x0a1a2a, 0.5), { blending: THREE.NormalBlending })); // 어두운 판: 풀밭 위에서도 바늘이 보이게
const rim = new THREE.Mesh(new THREE.RingGeometry(R * 0.93, R, 64).rotateX(-Math.PI / 2), mat(BLUE, 0.9));
const inner = new THREE.Mesh(new THREE.RingGeometry(R * 0.62, R * 0.65, 48).rotateX(-Math.PI / 2), mat(BLUE, 0.45));
const ticks = Array.from({ length: 12 }, (_, i) => {
  const big = i % 3 === 0;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(big ? 0.09 : 0.05, big ? 0.3 : 0.18).rotateX(-Math.PI / 2), mat(GOLD, 0.9));
  const a = (i / 12) * Math.PI * 2;
  m.position.set(Math.sin(a) * R * 0.8, 0, Math.cos(a) * R * 0.8);
  m.rotation.y = a;
  return m;
});
// 바늘: 중심에서 +z로 뻗은 판(pivot.rotation.y로 돈다)
const hand = (len: number, w: number, color: number) => {
  const pivot = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2).translate(0, 0, len / 2), mat(color, 0.95));
  pivot.add(m);
  return pivot;
};
const minute = hand(R * 0.85, 0.08, GOLD);
const hour = hand(R * 0.55, 0.13, BLUE);
const hub = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16).rotateX(-Math.PI / 2), mat(GOLD, 1));
dial.add(face, rim, inner, ...ticks, minute, hour, hub);
for (const [i, o] of [face, rim, inner, ...ticks, hub].entries()) o.position.y += 0.002 * i;
minute.position.y = hour.position.y = 0.04;
dial.visible = false;
dial.renderOrder = 2;
timeGroup.add(dial);

const meshes = [face, rim, inner, ...ticks, hub, ...minute.children, ...hour.children] as THREE.Mesh[];
const base = meshes.map((m) => (m.material as THREE.MeshBasicMaterial).opacity);
const tint = meshes.map((m) => (m.material as THREE.MeshBasicMaterial).color.clone());
const ASH = new THREE.Color(0x5a6470);
let spin = 0;

// 멈춘 화살: 고리·방향 줄 한 벌씩(쓰는 만큼 만든다)
const HOLD_RING = new THREE.RingGeometry(0.22, 0.3, 24).rotateX(-Math.PI / 2);
const HOLD_LINE = new THREE.PlaneGeometry(0.05, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
const holds: { ring: THREE.Mesh; line: THREE.Mesh }[] = [];
function stillFx(world: World, time: number) {
  let n = 0;
  for (const s of world.shots) {
    if (s.held === undefined) continue;
    const h = holds[n] ?? (holds[n] = { ring: new THREE.Mesh(HOLD_RING, mat(BLUE, 0.8)), line: new THREE.Mesh(HOLD_LINE, mat(BLUE, 0.3)) });
    if (!h.ring.parent) timeGroup.add(h.ring, h.line);
    const k = 1 + 0.25 * Math.sin(time * 6 + s.id);
    h.ring.position.set(s.x, 0.05, s.z);
    h.ring.scale.setScalar(k);
    h.line.position.set(s.x, 0.05, s.z);
    h.line.rotation.y = Math.atan2(s.dx, s.dz);
    h.line.scale.set(1, 1, 1.6);
    h.ring.visible = h.line.visible = true;
    n++;
  }
  for (const h of holds.slice(n)) h.ring.visible = h.line.visible = false;
}

// 고대 해골이 무너진 자리: 잿빛 먼지판이 반경만큼 퍼지고 테가 바깥으로 번진다(0.7초)
const DUST_LIFE = 0.7;
const DUST_DISC = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
const DUST_RING = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
const aged = new Map<number, { x: number; z: number; left: number }>();
const dusts: { disc: THREE.Mesh; ring: THREE.Mesh; age: number }[] = [];
function dustFx(world: World, dt: number) {
  const live = new Set(world.allies.map((a) => a.id));
  for (const [id, a] of aged) {
    if (live.has(id)) continue;
    aged.delete(id);
    if (a.left > 0.3) continue; // 무너진 게 아니라 다른 까닭으로 사라졌다
    let d = dusts.find((d) => d.age >= DUST_LIFE);
    if (!d) {
      d = { disc: new THREE.Mesh(DUST_DISC, Object.assign(mat(0xb8b0a0, 0.6), { blending: THREE.NormalBlending })), ring: new THREE.Mesh(DUST_RING, mat(BLUE, 0.8)), age: 0 };
      timeGroup.add(d.disc, d.ring);
      dusts.push(d);
    }
    d.age = 0;
    d.disc.position.set(a.x, 0.06, a.z);
    d.ring.position.set(a.x, 0.07, a.z);
  }
  for (const a of world.allies) if (a.stage === 2) aged.set(a.id, { x: a.x, z: a.z, left: crumbleIn(a) });
  for (const d of dusts) {
    d.age += dt;
    const k = Math.min(1, d.age / DUST_LIFE);
    d.disc.visible = d.ring.visible = k < 1;
    d.disc.scale.setScalar(TIME.scythe.r * (0.3 + 0.7 * Math.sqrt(k)));
    d.ring.scale.setScalar(TIME.scythe.r * (0.4 + 0.75 * k));
    (d.disc.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
    (d.ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
  }
}

// 멈칫하는 시계: 화면 가장자리에 푸른 테(빨리 차오르고, 끝날 때 잦아든다)
let veil: HTMLDivElement | null = null;
function stallFx(world: World) {
  if (typeof document === 'undefined') return;
  const left = world.stall ?? 0;
  if (!veil) {
    if (left <= 0) return;
    veil = document.createElement('div');
    veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;transition:opacity .12s;box-shadow:inset 0 0 60px 18px rgba(120,200,255,.55), inset 0 0 0 3px rgba(170,225,255,.8);background:radial-gradient(ellipse at center, transparent 55%, rgba(20,60,110,.35) 100%);';
    document.body.append(veil);
  }
  veil.style.opacity = String(left <= 0 ? 0 : Math.min(1, left / 0.4));
}

export function timeFx(world: World, time: number, dt: number) {
  stallFx(world);
  stillFx(world, time);
  dustFx(world, dt);
  const c = world.clock;
  const hero = world.entities[0];
  dial.visible = !!c && hero.state !== 'dead';
  if (!dial.visible || !c) return;
  dial.position.set(hero.x, 0.04, hero.z);
  const recoil = c.run <= 0;
  if (!recoil) spin += dt * (14 + 10 * Math.sin(time * 3)); // 미친 듯이(빨라졌다 느려졌다)
  minute.rotation.y = -spin;
  hour.rotation.y = -spin / 6;
  // 처음 0.3초에 펼쳐진다. 끝나기 1초 전부터 깜빡인다. 반동: 잿빛으로 식어 가며 사라진다
  const open = recoil ? 1 : Math.min(1, (TIME.run.time - c.run) / 0.3);
  dial.scale.setScalar(0.4 + 0.6 * open);
  const blink = !recoil && c.run < 1 && Math.sin(time * 40) < 0 ? 0.35 : 1;
  const fade = recoil ? c.recoil / TIME.run.recoil : 1;
  meshes.forEach((m, i) => {
    const mt = m.material as THREE.MeshBasicMaterial;
    mt.opacity = base[i] * blink * (recoil ? 0.6 * fade : 1);
    mt.color.copy(tint[i]).lerp(ASH, recoil ? 0.85 : 0);
  });
}

// 시간을 먹는 낫: 뼈 → 큰 뼈(1.25배) → 고대 해골(1.5배, 푸르스름). 무너지기 3초 전부터 점점 빠르게 깜빡인다
const AGED = new THREE.Color(0x9fdcff);
export function ageLook(s: Sprite, a: Ally, time: number) {
  const st = a.stage ?? 0;
  s.mesh.scale.setScalar(1 + 0.25 * st);
  if (st === 2) s.mat.color.lerp(AGED, 0.45);
  const left = crumbleIn(a);
  if (left < 3 && Math.sin(time * (10 + 12 * (3 - left))) < 0) s.mat.color.multiplyScalar(0.35);
}
