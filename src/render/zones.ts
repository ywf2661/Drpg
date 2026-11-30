// 바닥의 위험 구역(예고 공격): 붉은 테두리 + 안에서 차오르는 원(다 차면 터진다). world.zones와 평타 준비 중인 적을 읽기만 한다.
import * as THREE from 'three';
import { RESOLVE, TELL, type World } from '../sim/world';
import { PALADIN } from '../sim/sanctum';
import { litBeams, paladinOf } from '../sim/paladin';

const flat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });
const RING = new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2);
const DISC = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const RING_MAT = flat(0xff3a22, 0.95);
const AREA_MAT = flat(0xff3a22, 0.14); // 구역 전체를 옅게
const FILL_MAT = flat(0xff5a30, 0.38); // 차오르는 부분
const shown = new Map<number, { g: THREE.Group; fill: THREE.Mesh }>();
export const zoneGroup = new THREE.Group();
// 반각 arc의 부채꼴 판·테두리(가운데 방향 +z). 반각마다 한 번
const fans = new Map<number, [THREE.BufferGeometry, THREE.BufferGeometry]>();
function fan(arc: number): [THREE.BufferGeometry, THREE.BufferGeometry] {
  if (!fans.has(arc)) {
    // CircleGeometry는 +x에서 반시계(위에서 보면 -z 쪽으로) — 눕히면 각 θ가 (cos θ, -sin θ)로 간다. +z = -π/2
    const start = -Math.PI / 2 - arc;
    fans.set(arc, [new THREE.CircleGeometry(1, 24, start, arc * 2).rotateX(-Math.PI / 2), new THREE.RingGeometry(0.92, 1, 24, 1, start, arc * 2).rotateX(-Math.PI / 2)]);
  }
  return fans.get(arc)!;
}

export function syncZones(world: World) {
  // 근접 평타를 준비 중인 적의 발밑에도 같은 원(다 차면 맞는다). id는 음수로 구역과 겹치지 않게
  const tells = world.entities
    .filter((e) => e.state === 'attack' && e.attackT < (TELL[e.kind] ?? 0))
    .map((e) => ({ id: -1 - e.id, x: e.x, z: e.z, r: 0.6, t: TELL[e.kind]! - e.attackT, total: TELL[e.kind]! }));
  const zones = [...world.zones, ...tells];
  for (const z of zones) {
    let s = shown.get(z.id);
    if (!s) {
      const g = new THREE.Group();
      const arc = (z as { arc?: number }).arc;
      const [disc, ring] = arc ? fan(arc) : [DISC, RING]; // 부채꼴(파수꾼 시계바늘 베기): 가운데가 +z, a만큼 돌린다
      const fill = new THREE.Mesh(disc, FILL_MAT);
      g.add(new THREE.Mesh(disc, AREA_MAT), fill, new THREE.Mesh(ring, RING_MAT));
      g.traverse((o) => (o.renderOrder = 1)); // 바닥 다음, 캐릭터 전에
      zoneGroup.add(g);
      shown.set(z.id, (s = { g, fill }));
    }
    s.g.position.set(z.x, 0.03, z.z);
    s.g.rotation.y = (z as { a?: number }).a ?? 0; // 부채꼴은 매 프레임(보스 돌진 쐐기는 대상을 따라 돈다)
    s.g.scale.setScalar(z.r);
    s.fill.scale.setScalar(Math.max(0.001, 1 - z.t / z.total));
  }
  for (const [id, s] of shown) {
    if (zones.some((z) => z.id === id)) continue;
    s.g.removeFromParent();
    shown.delete(id);
  }
}

// 불길·불바다·잔불이 남긴 불타는 자리의 바닥 불빛: 눕힌 주황 띠(점이면 지름 2r의 네모)(일렁이고, 꺼질 때 옅어진다). 불꽃 그림은 props.ts
const STRIP = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const fires = new Map<number, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>();

export function syncFires(world: World, time: number) {
  for (const f of world.fires) {
    let m = fires.get(f.id);
    if (!m) {
      m = new THREE.Mesh(STRIP, flat(0xff7a1a, 0.5));
      m.renderOrder = 1;
      zoneGroup.add(m);
      fires.set(f.id, m);
    }
    const [dx, dz] = [f.x1 - f.x0, f.z1 - f.z0];
    m.position.set((f.x0 + f.x1) / 2, 0.035, (f.z0 + f.z1) / 2);
    m.rotation.y = Math.atan2(dx, dz);
    m.scale.set(2 * f.r, 1, Math.hypot(dx, dz) + 2 * f.r);
    m.material.opacity = Math.min(1, f.t) * (0.28 + 0.1 * Math.sin(time * 18 + f.id)); // 불꽃(props.ts) 아래에 깔리는 불빛
  }
  for (const [id, m] of fires) {
    if (world.fires.some((f) => f.id === id)) continue;
    m.removeFromParent();
    m.material.dispose();
    fires.delete(id);
  }
}

// 성기사 빛의 사슬: 성기사 → 켜진 성소 바닥에 데는 폭(2 × beamR)만큼 금빛 띠(일렁인다). 공중의 가는 줄은 props.ts
const beamStrips = new Map<number, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>();
export function syncBeams(world: World, time: number) {
  const b = paladinOf(world);
  const lit = b ? litBeams(world) : [];
  for (const c of lit) {
    let m = beamStrips.get(c.id);
    if (!m) {
      m = new THREE.Mesh(STRIP, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      m.renderOrder = 1;
      zoneGroup.add(m);
      beamStrips.set(c.id, m);
    }
    const [x1, z1] = [c.x + 0.5, c.z + 0.5];
    const [dx, dz] = [x1 - b!.x, z1 - b!.z];
    m.position.set((b!.x + x1) / 2, 0.04, (b!.z + z1) / 2);
    m.rotation.y = Math.atan2(dx, dz);
    m.scale.set(2 * PALADIN.beamR, 1, Math.hypot(dx, dz));
    const warn = world.pal.link[c.id] ?? 0; // 잇는 중: 붉게 빠르게 깜빡(가시 바닥 예고처럼), 이어지면 금빛
    m.material.color.setHex(warn > 0 ? 0xff3a1a : 0xffd27a);
    m.material.opacity = warn > 0 ? 0.25 + 0.25 * (Math.sin(time * 24) > 0 ? 1 : 0) : 0.3 + 0.12 * Math.sin(time * 9 + c.id);
  }
  for (const [id, m] of beamStrips) {
    if (lit.some((c) => c.id === id)) continue;
    m.removeFromParent();
    m.material.dispose();
    beamStrips.delete(id);
  }
}

// 꽂힌 성검: 바닥에 선 대검(날 + 금빛 가로대, 칸 하나). 사라지기 전 0.5초 동안 흐려진다
const BLADE = new THREE.BoxGeometry(0.1, 1.3, 0.24);
const GUARD = new THREE.BoxGeometry(0.56, 0.07, 0.12);
const swordMeshes = new Map<number, { g: THREE.Group; mats: THREE.MeshBasicMaterial[] }>();
export function syncSwords(world: World) {
  for (const s of world.swords) {
    let v = swordMeshes.get(s.id);
    if (!v) {
      const mats = [new THREE.MeshBasicMaterial({ color: 0xcfd3da, transparent: true }), new THREE.MeshBasicMaterial({ color: 0xd9b45a, transparent: true })];
      const g = new THREE.Group();
      const blade = new THREE.Mesh(BLADE, mats[0]);
      blade.position.y = 0.55;
      const guard = new THREE.Mesh(GUARD, mats[1]);
      guard.position.y = 1.0;
      g.add(blade, guard);
      g.position.set(s.x + 0.5, 0, s.z + 0.5);
      g.rotation.y = Math.PI / 4; // 카메라(+x+z) 쪽으로 가로대가 보이게
      zoneGroup.add(g);
      swordMeshes.set(s.id, (v = { g, mats }));
    }
    for (const m of v.mats) m.opacity = Math.min(1, s.t / 0.5);
  }
  for (const [id, v] of swordMeshes) {
    if (world.swords.some((s) => s.id === id)) continue;
    v.g.removeFromParent();
    for (const m of v.mats) m.dispose();
    swordMeshes.delete(id);
  }
  syncSky(world); // 기사의 하늘의 대검도 꽂힌 칼이라 여기서 함께
}

// 하늘의 대검(기사 검술 궁극): 떨어지는 동안 바닥에 금빛 예고 원이 차오르고, 하늘에서 거대한 빛의 칼이 내리꽂힌다.
// 꽂힌 칼은 은은히 빛나다가 둘레를 내리칠 때마다(pulses) 번쩍이고, 끝나기 전 0.5초 동안 흐려진다. 단이 높을수록 크다
const SKY_DROP = 12; // 떨어지기 시작하는 높이(m)
const skyMats = [flat(0xfff4c8, 1), flat(0xe8b44a, 1), flat(0xffd27a, 0.35), flat(0xffd27a, 0.6), flat(0xffd27a, 0.12), flat(0xc9b07a, 1), flat(0x5a3a1c, 1)]; // 날·금장·빛무리·예고 테·예고 판·날 가운데 홈·손잡이
for (const m of skyMats.slice(2, 5)) m.blending = THREE.AdditiveBlending;
// 칼 한 자루(칼끝이 y = 0, 땅에 묻히는 쪽): 날 + 가운데 홈 + 가로대 + 손잡이 + 칼자루 끝, 날을 감싼 빛무리 셋(바깥일수록 넓고 옅다)
const skyBlade = new THREE.Group();
const skyGlow: THREE.Mesh[] = [];
for (const [w, h, d, mat, y] of [
  [0.2, 1.5, 0.04, 0, 0.75], [0.05, 1.3, 0.05, 5, 0.8], [0.76, 0.08, 0.1, 1, 1.54], [0.08, 0.34, 0.08, 6, 1.75], [0.15, 0.12, 0.12, 1, 1.97],
  [0.34, 1.6, 0.02, 2, 0.8], [0.56, 1.75, 0.02, 2, 0.85], [0.9, 1.95, 0.02, 2, 0.9],
] as const) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat === 2 ? skyMats[2].clone() : skyMats[mat]);
  m.position.y = y;
  if (mat === 2) skyGlow.push(m);
  skyBlade.add(m);
}
skyBlade.rotation.y = Math.PI / 4;
const skyRing = new THREE.Mesh(RING, skyMats[3]);
const skyDisc = new THREE.Mesh(DISC, skyMats[4]);
const skyGroup = new THREE.Group().add(skyBlade, skyRing, skyDisc);
skyGroup.visible = false;
zoneGroup.add(skyGroup);
let skyFlash = 0;
let skyPulses = 0;
let skyLast = performance.now();
function syncSky(world: World) {
  const now = performance.now();
  const dt = Math.min(0.1, (now - skyLast) / 1000);
  skyLast = now;
  const s = world.sky;
  skyGroup.visible = !!s;
  if (!s) return void (skyPulses = 0);
  if (s.pulses > skyPulses) skyFlash = 1; // 둘레를 내리쳤다
  skyPulses = s.pulses;
  skyFlash = Math.max(0, skyFlash - dt * 4);
  const size = 1.6 + 0.35 * s.n; // 2m짜리 칼 그림을 이만큼 키운다
  skyGroup.position.set(s.x, 0.02, s.z);
  skyRing.scale.setScalar(s.r);
  skyDisc.scale.setScalar(s.r);
  skyBlade.scale.setScalar(size);
  const p = 1 - s.fall / RESOLVE.fall; // 떨어진 비율(꽂히면 1)
  skyBlade.position.y = s.fall > 0 ? SKY_DROP * (1 - p * p) : -0.3 * size; // 갈수록 빨리 떨어지고, 꽂히면 날 끝이 땅에 묻힌다
  const fade = s.fall > 0 ? 1 : Math.min(1, s.left / 0.5);
  const glow = 0.5 + 0.15 * Math.sin(now / 120) + skyFlash;
  skyMats[0].opacity = skyMats[1].opacity = skyMats[5].opacity = skyMats[6].opacity = fade;
  skyGlow.forEach((m, i) => ((m.material as THREE.MeshBasicMaterial).opacity = [0.4, 0.2, 0.09][i] * glow * fade));
  skyMats[3].opacity = (s.fall > 0 ? 0.4 + 0.5 * p : 0.25 + 0.6 * skyFlash) * fade;
  skyMats[4].opacity = (s.fall > 0 ? 0.25 * p : 0.08 + 0.25 * skyFlash) * fade;
}

// 심판: 기도하는 동안 성기사 곁(judgeSafe) 밖 바닥이 붉게 차오르고, 곁에 금빛 고리. 터지면 바깥이 잠깐 번쩍인다
const JUDGE_OUT = new THREE.RingGeometry(PALADIN.judgeSafe, 30, 64).rotateX(-Math.PI / 2);
const JUDGE_EDGE = new THREE.RingGeometry(PALADIN.judgeSafe - 0.08, PALADIN.judgeSafe, 64).rotateX(-Math.PI / 2);
const judgeOut = new THREE.Mesh(JUDGE_OUT, flat(0xff3a22, 0));
const judgeEdge = new THREE.Mesh(JUDGE_EDGE, flat(0xffd27a, 0.9));
judgeOut.renderOrder = judgeEdge.renderOrder = 1;
judgeOut.visible = judgeEdge.visible = false;
zoneGroup.add(judgeOut, judgeEdge);
let judgeWas = false;
let judgeFlash = 0;
let judgeLast = 0;
export function syncJudge(world: World, time: number) {
  const dt = Math.min(0.1, Math.max(0, time - judgeLast));
  judgeLast = time;
  const b = paladinOf(world);
  const praying = b?.phase === 'pray';
  if (judgeWas && !praying && b && b.stunT <= 0) judgeFlash = 0.35; // 기도가 끝까지 갔다(끊긴 게 아니다)
  judgeWas = praying;
  judgeFlash = Math.max(0, judgeFlash - dt);
  judgeOut.visible = praying || judgeFlash > 0;
  judgeEdge.visible = praying;
  if (!judgeOut.visible || !b) return;
  judgeOut.position.set(b.x, 0.045, b.z);
  judgeEdge.position.set(b.x, 0.05, b.z);
  const k = praying ? 1 - b.phaseT / PALADIN.judgeWindup : 0;
  judgeOut.material.color.setHex(praying ? 0xff3a22 : 0xffc070);
  judgeOut.material.opacity = praying ? 0.1 + 0.35 * k : (judgeFlash / 0.35) * 0.8;
}
