// 시간 전설 그림(sim/timelegends.ts). 폭주하는 시간: 발밑에 시계 문자판(테·눈금 열둘)이 깔리고 바늘 둘이 미친 듯이 돈다.
// 끝나기 직전엔 깜빡이고, 시간의 반동 동안엔 문자판이 잿빛으로 식으며 바늘이 멈춘다. sim은 바꾸지 않는다
import * as THREE from 'three';
import { TIME } from '../sim/timelegends';
import type { World } from '../sim/rules';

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

export function timeFx(world: World, time: number, dt: number) {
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
