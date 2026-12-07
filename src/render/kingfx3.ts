// 2회차 국왕 역병 2단계 그림(sim/kingplague.ts, 설계 §5-3·§7-1):
//   검은 호수 — 국왕 둘레 들판이 검은 물로 번진다(가장자리 붉은 물결, 이따금 거품)
//   역병 끌어당기기 — 주인공 가슴에서 국왕 가슴으로 검은 실(붉은 맥박), 실을 따라 붉은 알갱이가 국왕 쪽으로 흐른다
//   검은 비 — 작은 붉은 원(예고) 위로 검은 가시가 떨어져 꽂힌다(가시 판자·불티)
//   거미줄 — 예고는 붉은 점선, 걸리면 허리 높이의 검은 실이 출렁인다. 끊을 자리는 붉은 불티. 묶이면 검은 실이 주인공을 감는다
//   왕관 낙하 — 하늘에서 검은 왕관이 떨어져 꽂히고, 가시 고리 셋이 차례로 퍼진다(틈은 비운다)
// 단색 도형은 예고(원·점선)에만 쓴다(규칙 1).
import * as THREE from 'three';
import { kingState } from '../sim/kingraid';
import { kingDraining, KPLAGUE, plagueKingdom, type RainDrop, type Ring } from '../sim/kingplague';
import type { World } from '../sim/rules';
import { burst, crackTexture, glowAt, rnd, shockwave, spikeTexture } from './fxkit';
import { impact, rumble } from './feel';
import { arm, canvasTex, king2Group, textures } from './kingfx2';

const basic = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o });
// 검은 호수: 가운데는 짙고 가장자리는 들쭉날쭉, 붉은 물결 고리
const lakeTex = () =>
  canvasTex(256, 256, (g) => {
    let s = 5;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(6,1,4,0.92)');
    gr.addColorStop(0.75, 'rgba(10,2,6,0.85)');
    gr.addColorStop(1, 'rgba(10,2,6,0)');
    g.fillStyle = gr;
    g.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2, rr = 104 + r() * 22;
      g[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr);
    }
    g.fill();
    g.strokeStyle = 'rgba(170,20,36,0.22)'; // 물결은 옅게(왕관 고리 예고와 헷갈리지 않게)
    for (let k = 0; k < 7; k++) {
      g.lineWidth = 1 + r() * 1.5;
      g.beginPath();
      const rr = 20 + k * 13 + r() * 6, a0 = r() * 6;
      g.arc(128, 128, rr, a0, a0 + 1.5 + r() * 3);
      g.stroke();
    }
  });
// 가시 고리 결(가로 = 둘레): 검은 가시가 줄지어 서고 아래는 붉은 테
const thornTex = () => {
  const t = canvasTex(256, 64, (g) => {
    g.fillStyle = 'rgba(200,24,40,0.85)';
    g.fillRect(0, 50, 256, 6);
    for (let i = 0; i < 16; i++) {
      const x = i * 16 + 8, h = 30 + ((i * 7) % 5) * 5;
      g.beginPath();
      g.moveTo(x - 7, 56);
      g.lineTo(x + ((i % 3) - 1) * 2, 56 - h);
      g.lineTo(x + 7, 56);
      g.closePath();
      g.fillStyle = '#0c0306';
      g.fill();
      g.strokeStyle = '#e02838';
      g.lineWidth = 1.5;
      g.stroke();
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
};

let lake: THREE.Mesh | null = null;
let lakeAt: [number, number] | null = null;
const marks: THREE.Mesh[] = []; // 검은 비 예고 원
const spikes: THREE.Mesh[] = []; // 떨어지는 가시
const dashes: THREE.Mesh[] = []; // 거미줄 예고 점선
const ringMeshes: THREE.Mesh[] = []; // 퍼지는 가시 고리(눕힌 띠 + 세운 가시 벽)
let crown: THREE.Group | null = null;
const binds: THREE.Mesh[] = [];
const threads: THREE.Mesh[] = []; // 거미줄 실
const dropsSeen = new Map<RainDrop, [number, number]>();
const ringsStarted = new WeakSet<Ring>();
let thorns: THREE.Texture | null = null;
let lastWorld: World | null = null;

const pool = <T extends THREE.Object3D>(list: T[], i: number, make: () => T) => {
  const m = (list[i] ??= (() => { const o = make(); king2Group.add(o); return o; })());
  m.visible = true;
  return m;
};

function makeCrown() {
  const g = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({ color: 0x5a3a10, toneMapped: false });
  const black = new THREE.MeshBasicMaterial({ color: 0x0c0306, toneMapped: false });
  const red = new THREE.MeshBasicMaterial({ color: 0xe02838, toneMapped: false });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.5, 0.7, 24, 1, true), black));
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.09, 6, 32).rotateX(Math.PI / 2), gold);
  band.position.y = -0.3;
  g.add(band);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.22, i % 2 ? 0.9 : 1.4, 6), black);
    sp.position.set(Math.cos(a) * 1.55, 0.35 + (i % 2 ? 0.45 : 0.7), Math.sin(a) * 1.55);
    g.add(sp);
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), red);
    gem.position.set(Math.cos(a) * 1.62, 0, Math.sin(a) * 1.62);
    g.add(gem);
  }
  king2Group.add(g);
  return g;
}

// king2Fx(arm을 숨긴 뒤)에서 부른다
export function plaguePhase(world: World, time: number, dt: number) {
  for (const m of [...marks, ...spikes, ...dashes, ...ringMeshes, ...binds, ...threads]) m.visible = false;
  if (crown) crown.visible = false;
  if (world !== lastWorld) (lastWorld = world), (lakeAt = null), dropsSeen.clear();
  const K = plagueKingdom(world);
  const e = world.entities.find((x) => x.skin === 'raid_king');
  const s = kingState(world);
  if (!K || !e || !s) {
    if (lake) lake.visible = false;
    return;
  }
  const hero = world.entities[0];
  // 검은 호수: 번진 자리에 머문다(국왕이 걸어 다녀도)
  lakeAt ??= [e.x, e.z];
  lake ??= (() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), basic({ map: lakeTex() })); m.renderOrder = 1; king2Group.add(m); return m; })();
  const spread = Math.min(1, K.t / 2.5);
  lake.visible = true;
  lake.position.set(lakeAt[0], 0.035, lakeAt[1]);
  lake.scale.setScalar(30 * (0.15 + 0.85 * (1 - (1 - spread) ** 3)));
  lake.rotation.y = time * 0.03;
  (lake.material as THREE.MeshBasicMaterial).opacity = e.state === 'dead' ? Math.max(0, 1 - s.t * 0.3) : 1;
  if (rnd() < 0.25) {
    const a = rnd() * Math.PI * 2, r = rnd() * 12 * spread;
    burst(lakeAt[0] + Math.cos(a) * r, 0.1, lakeAt[1] + Math.sin(a) * r, 2, 0.4, [0x0a0204, 0x401018], -0.6, 0.8, true, 1.2); // 거품
  }
  if (e.state === 'dead') return;
  // 역병 끌어당기기: 가슴에서 국왕 가슴으로
  if (kingDraining(world)) {
    const pulse = Math.abs(Math.sin(time * 6));
    const from = new THREE.Vector3(hero.x, 1.2, hero.z), to = new THREE.Vector3(e.x, 3.4, e.z);
    const m = arm('drain', from, to, 0.07 + 0.04 * pulse);
    const mat = m.material as THREE.MeshBasicMaterial;
    Object.assign(mat, { depthTest: false, transparent: true }), (m.renderOrder = 20);
    mat.color.setRGB(1 + pulse * 2.5, 1, 1);
    for (let i = 0; i < 2; i++) {
      const k = rnd(), p = from.clone().lerp(to, k);
      p.y += Math.sin(k * Math.PI) * (1.2 + from.distanceTo(to) * 0.12) * 0.9;
      burst(p.x, p.y, p.z, 1, 0.3, [0xff3040, 0x200408], 0, 0.4, true, 1);
    }
  }
  // 검은 비
  const R = KPLAGUE.rain;
  K.drops.forEach((d, i) => {
    dropsSeen.set(d, [d.x, d.z]);
    const k = 1 - d.t / R.warn;
    const m = pool(marks, i, () => Object.assign(new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2), basic({ color: 0xff2030, side: THREE.DoubleSide })), { renderOrder: 2 }));
    m.position.set(d.x, 0.06, d.z);
    m.scale.setScalar(R.r * (1.25 - 0.25 * k));
    (m.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.45 * k;
    const sp = pool(spikes, i, () => Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.6).translate(0, 0.8, 0), basic({ map: spikeTexture(), side: THREE.DoubleSide })), { renderOrder: 4 }));
    const fall = Math.max(0, (d.t - 0.05) / 0.4); // 마지막 0.4초에 떨어진다
    sp.visible = d.t < 0.45;
    sp.position.set(d.x, 9 * fall * fall, d.z);
    sp.rotation.set(Math.PI, time * 0.5 + i, 0); // 뒤집힌 가시(끝이 아래)
  });
  for (const [d, [x, z]] of dropsSeen) if (!K.drops.includes(d)) {
    dropsSeen.delete(d);
    burst(x, 0.3, z, 8, 2.4, [0x0c0306, 0xe02838, 0x401018], 9, 0.5, true, 1.2);
    if (rnd() < 0.35) shockwave(x, z, R.r * 1.2, 0xc01830, 0.3);
  }
  // 거미줄
  const W = KPLAGUE.web;
  let di = 0;
  K.webs.forEach((wb, i) => {
    const len = Math.hypot(wb.x1 - wb.x0, wb.z1 - wb.z0);
    const yaw = Math.atan2(wb.x1 - wb.x0, wb.z1 - wb.z0);
    if (wb.t < W.warn) {
      for (let k = 0; k < len; k += 1.2) {
        const m = pool(dashes, di++, () => Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.7).rotateX(-Math.PI / 2), basic({ color: 0xff2030, side: THREE.DoubleSide })), { renderOrder: 2 }));
        const f = k / len;
        m.position.set(wb.x0 + (wb.x1 - wb.x0) * f, 0.06, wb.z0 + (wb.z1 - wb.z0) * f);
        m.rotation.y = yaw;
        (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, wb.t + W.cast) / (W.warn + W.cast) * (0.4 + 0.3 * Math.abs(Math.sin(time * 10)));
      }
      return;
    }
    // 허리 높이 검은 실(출렁인다) — arm은 가운데를 높이 올리므로 양 끝을 땅에 박고 가운데를 낮춘다
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const f = k / 12;
      pts.push(new THREE.Vector3(wb.x0 + (wb.x1 - wb.x0) * f, 0.15 + 0.6 * Math.sin(f * Math.PI) ** 0.3 + 0.12 * Math.sin(time * 3 + i * 2 + f * 9) * Math.sin(f * Math.PI), wb.z0 + (wb.z1 - wb.z0) * f));
    }
    const m = pool(threads, i, () => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: Object.assign(textures().vein.clone(), { needsUpdate: true }), toneMapped: false })), { renderOrder: 3 }));
    m.geometry.dispose();
    m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.1, 5, false);
    const vm = (m.material as THREE.MeshBasicMaterial).map!;
    vm.wrapS = vm.wrapT = THREE.RepeatWrapping;
    vm.repeat.set(len / 2, 1);
    const c = wb.cut !== null ? world.entities[wb.cut] : null;
    if (c && c.state !== 'dead' && rnd() < 0.6) burst(c.x, 0.9, c.z, 2, 0.8, [0xff3040, 0x601020], 1.5, 0.5); // 끊을 자리
  });
  // 묶임: 검은 실이 주인공을 감는다
  if (K.bound > 0) {
    for (let i = 0; i < 3; i++) {
      const m = pool(binds, i, () => new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: textures().vein, toneMapped: false })));
      m.position.set(hero.x, 0.35 + i * 0.45, hero.z);
      m.rotation.set(Math.sin(time * 5 + i) * 0.35, time * (i % 2 ? 3 : -3), 0);
      m.scale.setScalar(1 - 0.12 * (i - 1) * (i - 1) + 0.05 * Math.sin(time * 12));
    }
  }
  // 왕관 낙하: 국왕 손짓 동안 하늘에서 떨어진다 → 고리 셋
  const C = KPLAGUE.crown;
  if (s.phase === 'crown') {
    crown ??= makeCrown();
    crown.visible = true;
    const k = Math.min(1, s.t / C.cast);
    crown.position.set(e.x, 11 * (1 - k * k) + 0.2, e.z);
    crown.rotation.y = time * 2;
  }
  thorns ??= thornTex();
  let ri = 0;
  for (const g of K.rings) {
    if (g.t < 0) continue;
    if (!ringsStarted.has(g)) {
      ringsStarted.add(g);
      shockwave(g.x, g.z, 2.5, 0xc01830, 0.5);
      burst(g.x, 0.3, g.z, 24, 5, [0x0c0306, 0xe02838], 8, 0.6, true, 1.4);
      if (g === K.rings[0]) impact(3), glowAt(g.x, g.z, 0xff2030, 5, 0.5);
      else rumble(0.15);
    }
    const rad = g.t * C.speed;
    if (rad < 0.3) continue;
    const start = g.hole - Math.PI / 2 + C.hole, span = Math.PI * 2 - C.hole * 2; // 틈은 비운다(RingGeometry 각 ↔ sim 방향: θ = 방향 − π/2)
    const band = pool(ringMeshes, ri++, () => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), basic({ map: crackTexture(), color: 0xffb0b0, side: THREE.DoubleSide })), { renderOrder: 2 }));
    band.geometry.dispose();
    band.geometry = new THREE.RingGeometry(Math.max(0.05, rad - C.band), rad + C.band, 64, 1, start, span).rotateX(-Math.PI / 2);
    band.position.set(g.x, 0.07, g.z);
    // 세운 가시 벽: 열린 원통 띠에 가시 결
    const wall = pool(ringMeshes, ri++, () => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), basic({ map: thorns!, side: THREE.DoubleSide })), { renderOrder: 3 }));
    wall.geometry.dispose();
    wall.geometry = new THREE.CylinderGeometry(rad, rad, 0.9, 64, 1, true, g.hole + C.hole, span); // Cylinder 각: x = sin θ, z = cos θ — sim 방향과 같다
    (wall.material as THREE.MeshBasicMaterial).map!.repeat.set(Math.max(1, (rad * span) / 2.2), 1);
    wall.position.set(g.x, 0.45, g.z);
    const fade = 1 - (rad / C.max) ** 2;
    (wall.material as THREE.MeshBasicMaterial).opacity = (band.material as THREE.MeshBasicMaterial).opacity = fade;
    if (rnd() < 0.5) {
      const a = start + rnd() * span;
      burst(g.x + Math.cos(a) * rad, 0.3, g.z - Math.sin(a) * rad, 1, 1.5, [0x0c0306, 0xe02838], 8, 0.5, true, 1.2);
    }
  }
  void dt;
}
