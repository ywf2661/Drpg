// 3막 전설 연출(설계: docs/superpowers/specs/2026-12-01-act3-legends-design.md 2·3절). sim은 읽기만 한다.
// - 대장간 진열대: 바뀔 때 불꽃, 룰렛 동안 머리 위에서 작은 무기 넷이 빠르게 돌다 멈춘다(손에 든 무기는 주인공 그림 레이어 — sprites.ts RACK_LAYERS)
// - 쇳물 갑옷: 열만큼 몸이 주황으로 달아오르고, 터지기 직전 깜박인다
// - 성벽 사수의 석궁: 자리 잡은 동안 발밑에 작은 돌 성벽 고리
// - 베지 못한 칼집: 허리에서 새는 빛(쌓인 만큼)
// - 잔치의 불꽃 지팡이: 솟는 불씨 → 터지면 잔치 꽃잎 색 불꽃
// - 검은 실타래: 옮을 때 검은 실 한 가닥
// - 무너진 왕의 예복: 버티는 동안 몸에 감기는 검은 실
// (피난민의 등불 시민은 props.ts, 근위병 유령은 render.ts의 소환수 판자)
import * as THREE from 'three';
import { hasUnique, type RackWeapon, type World } from '../sim/world';
import { LEGEND3 } from '../sim/rules';
import { planted } from '../sim/legends3';
import { rackArea } from '../sim/rack';

export const legends3Group = new THREE.Group();

const mats = new Map<string, THREE.MeshLambertMaterial>();
const mat = (c: number, glow = 0.25) => {
  const k = `${c}:${glow}`;
  return mats.get(k) ?? mats.set(k, new THREE.MeshLambertMaterial({ color: new THREE.Color(c).multiplyScalar(0.8), emissive: c, emissiveIntensity: glow, flatShading: true })).get(k)!;
};
function box0(w: number, h: number, d: number, c: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, glow?: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, glow));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}
const C = { steel: 0xc8ccd4, dark: 0x4a4e58, wood: 0x6a4a2a, hot: 0xff7a1a, gold: 0xd8b040 };

// ---- 작은 입자 ----
type Bit = { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; v: THREE.Vector3; t: number; life: number; fall: number };
let bits: Bit[] = [];
const BIT_GEO = new THREE.BoxGeometry(1, 1, 1);
function spark(p: THREE.Vector3, v: THREE.Vector3, color: number, size: number, life: number, fall = 4) {
  const m = new THREE.Mesh(BIT_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
  m.position.copy(p);
  m.scale.setScalar(size);
  m.renderOrder = 4;
  legends3Group.add(m);
  bits.push({ m, v, t: 0, life, fall });
}
function tickBits(dt: number) {
  bits = bits.filter((b) => {
    b.t += dt;
    b.v.y -= b.fall * dt;
    b.m.position.addScaledVector(b.v, dt);
    b.m.material.opacity = Math.max(0, 1 - b.t / b.life);
    if (b.t < b.life) return true;
    b.m.removeFromParent();
    b.m.material.dispose();
    return false;
  });
}
const burst = (x: number, y: number, z: number, colors: number[], n: number, speed: number, size: number, life: number, fall = 4) => {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 2 - 1;
    const s = speed * (0.5 + Math.random() * 0.5);
    spark(new THREE.Vector3(x, y, z), new THREE.Vector3(Math.cos(a) * s * Math.sqrt(1 - up * up), up * s, Math.sin(a) * s * Math.sqrt(1 - up * up)), colors[i % colors.length], size, life, fall);
  }
};

// ---- 진열대 무기 모형(손잡이 아래 끝이 원점, +y가 날 쪽) ----
function weaponModel(k: RackWeapon, bright = false): THREE.Group {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, c: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, glow?: number) => box0(w, h, d, c, x, y, z, rx, ry, rz, bright ? 0.9 : glow); // 룰렛 아이콘은 밝게
  switch (k) {
    case 'greatsword':
      g.add(box(0.05, 0.3, 0.05, C.wood, 0, 0.15), box(0.34, 0.05, 0.07, C.dark, 0, 0.32), box(0.13, 0.95, 0.03, C.steel, 0, 0.82, 0, 0, 0, 0, 0.35));
      break;
    case 'spear':
      g.add(box(0.04, 1.4, 0.04, C.wood, 0, 0.7), box(0.09, 0.26, 0.03, C.steel, 0, 1.52, 0, 0, 0, 0, 0.35));
      break;
    case 'axe':
      g.add(box(0.05, 0.8, 0.05, C.wood, 0, 0.4), box(0.3, 0.24, 0.04, C.steel, 0.14, 0.7, 0, 0, 0, 0, 0.35));
      break;
    case 'hammer':
      g.add(box(0.06, 0.75, 0.06, C.wood, 0, 0.37), box(0.34, 0.2, 0.2, C.dark, 0, 0.8, 0, 0, 0, 0, 0.15), box(0.04, 0.2, 0.2, C.hot, 0.17, 0.8, 0, 0, 0, 0, 0.9));
      break;
  }
  return g;
}
const KINDS: RackWeapon[] = ['greatsword', 'spear', 'axe', 'hammer'];
type RackFx = { wheel: THREE.Group; icons: Record<RackWeapon, THREE.Group>; shown: RackWeapon; land: number };
let rack: RackFx | null = null;
function makeRack(): RackFx {
  const icons = {} as RackFx['icons'];
  const wheel = new THREE.Group();
  for (const k of KINDS) {
    icons[k] = weaponModel(k, true);
    icons[k].scale.setScalar(0.32);
    wheel.add(icons[k]);
  }
  legends3Group.add(wheel);
  return { wheel, icons, shown: 'greatsword', land: 0 };
}
function syncRack(world: World, dt: number, time: number) {
  const hero = world.entities[0];
  const on = world.cls === 'knight' && hasUnique(world, 'rack') && hero.state !== 'dead';
  if (!on) {
    rack?.wheel.removeFromParent();
    return void (rack = null);
  }
  rack ??= makeRack();
  const k = world.rack;
  if (k.weapon !== rack.shown) {
    burst(hero.x, 1.1, hero.z, [C.hot, 0xffd27a], 14, 3, 0.05, 0.4); // 바뀌는 순간 불꽃
    Object.assign(rack, { shown: k.weapon, land: 0.5 });
  }
  // 룰렛: 머리 위에서 돌다가(spin) 바뀐 무기를 잠깐 보여 준다(land)
  rack.land = Math.max(0, rack.land - dt);
  const spinning = k.spin > 0;
  rack.wheel.visible = spinning || rack.land > 0;
  rack.wheel.position.set(hero.x, 2.75, hero.z);
  KINDS.forEach((w, i) => {
    const icon = rack!.icons[w];
    if (spinning) {
      const a = time * 18 + (i * Math.PI) / 2;
      icon.visible = true;
      icon.position.set(Math.sin(a) * 0.45, -0.3, Math.cos(a) * 0.45);
      icon.rotation.set(0, a, 0.5);
      icon.scale.setScalar(0.5);
    } else {
      icon.visible = w === k.weapon;
      icon.position.set(0, -0.35 + 0.05 * Math.sin(time * 12), 0);
      icon.rotation.set(0, time * 2, 0.5);
      icon.scale.setScalar(0.7);
    }
  });
}

// ---- 몸에 붙는 빛: 쇳물·칼집·예복 ----
const glowMat = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
const molten = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), glowMat(0xff5a10));
molten.scale.set(1, 1.6, 1);
const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.08), glowMat(0x9fd8ff));
const robe = new THREE.Group();
const ROBE_MAT = new THREE.MeshBasicMaterial({ color: 0x0a0608, transparent: true, opacity: 0.85, depthWrite: false });
for (let i = 0; i < 3; i++) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42 - i * 0.05, 0.018, 4, 20), ROBE_MAT);
  ring.position.y = 0.4 + i * 0.45;
  robe.add(ring);
}
legends3Group.add(molten, sheath, robe);
function syncBody(world: World, time: number) {
  const hero = world.entities[0];
  const alive = hero.state !== 'dead';
  // 쇳물 갑옷
  const m = world.molten;
  const heat = alive && hasUnique(world, 'moltenMail') ? (m.fuse > 0 ? 0.55 + 0.45 * Math.sin(time * 40) : m.heat * 0.45) : 0;
  molten.visible = heat > 0.01;
  molten.position.set(hero.x, 0.9, hero.z);
  molten.material.opacity = heat;
  if (m.fuse > 0 && Math.random() < 0.5) burst(hero.x, 0.5 + Math.random(), hero.z, [C.hot], 1, 1.5, 0.05, 0.4, -1);
  // 칼집: 허리(왼쪽)
  const sh = alive && hasUnique(world, 'sheath') ? Math.min(1, world.sheath.t / LEGEND3.sheath.hold) : 0;
  sheath.visible = sh > 0.05;
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  sheath.position.set(hero.x - fz * 0.28, 0.7, hero.z + fx * 0.28);
  sheath.rotation.set(0.6, hero.facing, 0);
  sheath.material.opacity = 0.25 + 0.75 * sh;
  sheath.scale.setScalar(1 + 0.6 * sh + (sh >= 1 ? 0.15 * Math.sin(time * 14) : 0));
  // 예복: 검은 실이 몸에 감긴다
  robe.visible = alive && world.robe.t > 0;
  robe.position.set(hero.x, 0, hero.z);
  robe.children.forEach((r, i) => r.rotation.set(Math.PI / 2 + Math.sin(time * 3 + i) * 0.4, 0, time * (2 + i)));
}

// ---- 진열대 가르기 범위: 가르기(도끼는 베기마다)가 나가면 그 무기의 범위를 바닥에 쇳물 빛으로 잠깐 ----
const AREA = { life: 0.45, y: 0.04, fill: 0.35 };
type AreaFx = { m: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>; edge: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>; t: number };
let areas: AreaFx[] = [];
let cleavesSeen = 0;
function areaShape(world: World): THREE.Vector2[] {
  const hero = world.entities[0];
  const a = rackArea(world);
  const [fx, fz] = [Math.sin(hero.facing), Math.cos(hero.facing)];
  if (a.kind === 'line') {
    const h = LEGEND3.rack.spearW / 2;
    return [[-a.back, -h], [a.r, -h], [a.r, h], [-a.back, h]].map(([u, s]) => new THREE.Vector2(fx * u + fz * s, fz * u - fx * s));
  }
  const [from, span] = a.kind === 'ring' ? [0, Math.PI * 2] : [hero.facing - Math.PI / 2, Math.PI];
  const pts = Array.from({ length: 33 }, (_, i) => from + (span * i) / 32).map((t) => new THREE.Vector2(Math.sin(t) * a.r, Math.cos(t) * a.r));
  return a.kind === 'half' ? [new THREE.Vector2(0, 0), ...pts] : pts.slice(0, -1);
}
function syncArea(world: World, dt: number) {
  const hero = world.entities[0];
  if (world.cleaves < cleavesSeen) cleavesSeen = world.cleaves; // 새 판
  if (world.cleaves > cleavesSeen && world.cls === 'knight' && hasUnique(world, 'rack')) {
    const pts = areaShape(world);
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pts)).rotateX(Math.PI / 2); // 모양의 (x, y) → 바닥 (x, z)
    const m = new THREE.Mesh(geo, glowMat(C.hot));
    m.material.side = THREE.DoubleSide;
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, 0, p.y))), new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, depthWrite: false, toneMapped: false }));
    for (const o of [m, edge]) (o.position.set(hero.x, AREA.y, hero.z), (o.renderOrder = 3), legends3Group.add(o));
    areas.push({ m, edge, t: 0 });
  }
  cleavesSeen = world.cleaves;
  areas = areas.filter((a) => {
    a.t += dt;
    const k = Math.max(0, 1 - a.t / AREA.life);
    a.m.material.opacity = AREA.fill * k;
    a.edge.material.opacity = k;
    if (a.t < AREA.life) return true;
    for (const o of [a.m, a.edge]) (o.removeFromParent(), o.geometry.dispose(), o.material.dispose());
    return false;
  });
}

// ---- 등불 시민 손의 등불 ----
const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false }));
const lampHalo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), glowMat(0xffb040));
legends3Group.add(lamp, lampHalo);
function syncLamp(world: World, time: number) {
  const p = world.lantern;
  lamp.visible = lampHalo.visible = !!p;
  if (!p) return;
  const y = (p.crouch ? 0.6 : 0.85) + 0.03 * Math.sin(time * 5);
  lamp.position.set(p.x + 0.22, y, p.z + 0.22);
  lampHalo.position.copy(lamp.position);
  lampHalo.material.opacity = 0.35 + 0.08 * Math.sin(time * 9);
}

// ---- 석궁 자리: 서 있는 동안 발밑 돌 성벽이 하나씩 솟고(plant초에 다 선다), 다 서면 빛 고리가 퍼지며 돌가루가 튄다.
// 자리 잡은 동안 돌이 차가운 빛을 띠고 바닥 고리가 맥박친다. 움직이면 한꺼번에 사라진다
const WALL = { n: 14, r: 0.95, w: 0.26, h: 0.3, show: 0.15, lock: 0.35, glow: 0x9fd8ff };
const wall = new THREE.Group();
const stoneMat = new THREE.MeshLambertMaterial({ color: 0x9a9284, emissive: WALL.glow, emissiveIntensity: 0, flatShading: true });
const stoneGeo = new THREE.BoxGeometry(WALL.w, WALL.h, 0.16).translate(0, WALL.h / 2, 0); // 밑이 바닥(높이를 scale.y로 키운다)
const stones = Array.from({ length: WALL.n }, (_, i) => {
  const a = (i / WALL.n) * Math.PI * 2;
  const s = new THREE.Mesh(stoneGeo, stoneMat);
  s.position.set(Math.sin(a) * WALL.r, 0, Math.cos(a) * WALL.r);
  s.rotation.y = a;
  wall.add(s);
  return s;
});
const wallRing = new THREE.Mesh(new THREE.RingGeometry(WALL.r - 0.18, WALL.r + 0.2, 48).rotateX(-Math.PI / 2), glowMat(WALL.glow));
const wallFlash = new THREE.Mesh(new THREE.RingGeometry(WALL.r - 0.08, WALL.r + 0.08, 48).rotateX(-Math.PI / 2), glowMat(0xe8f6ff));
for (const m of [wallRing, wallFlash]) (m.position.y = 0.03, (m.renderOrder = 3), wall.add(m));
legends3Group.add(wall);
let wallLock = 0; // 자리 잡은 순간부터 줄어드는 빛 고리 시간
let wasPlanted = false;
function syncWall(world: World, dt: number, time: number) {
  const hero = world.entities[0];
  const on = hero.state !== 'dead' && hasUnique(world, 'wallBow');
  const p = on ? Math.min(1, world.plant.t / LEGEND3.wallBow.plant) : 0;
  const locked = on && planted(world);
  wall.visible = on && world.plant.t > WALL.show;
  wall.position.set(hero.x, 0, hero.z);
  if (locked && !wasPlanted) {
    wallLock = WALL.lock;
    for (const s of stones) burst(hero.x + s.position.x, 0.25, hero.z + s.position.z, [0xd8d0c0, WALL.glow], 3, 1.6, 0.05, 0.4);
  }
  wasPlanted = locked;
  stones.forEach((s, i) => {
    s.scale.y = Math.min(1, p * WALL.n - i); // 한 바퀴 돌며 하나씩 솟는다
    s.visible = s.scale.y > 0.05;
  });
  stoneMat.emissiveIntensity = locked ? 0.22 + 0.1 * Math.sin(time * 6) : 0;
  wallRing.material.opacity = locked ? 0.5 + 0.2 * Math.sin(time * 6) : 0.18 * p;
  wallLock = Math.max(0, wallLock - dt);
  const f = wallLock / WALL.lock;
  wallFlash.visible = f > 0;
  wallFlash.scale.setScalar(1 + (1 - f) * 1.2);
  wallFlash.material.opacity = f;
}

// ---- 불꽃놀이 ----
const PETALS = [0xff7aa8, 0xffd84a, 0x7ad8ff, 0xb48aff, 0xff9a3a];
const rockets = new Map<number, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>();
function syncFireworks(world: World, dt: number) {
  const live = new Set(world.fireworks.map((f) => f.id));
  for (const [id, m] of rockets) {
    if (live.has(id)) continue;
    burst(m.position.x, m.position.y, m.position.z, PETALS, 40, 5, 0.07, 0.9, 3); // 터졌다
    m.removeFromParent();
    m.material.dispose();
    rockets.delete(id);
  }
  for (const f of world.fireworks) {
    let m = rockets.get(f.id);
    if (!m) {
      m = new THREE.Mesh(BIT_GEO, new THREE.MeshBasicMaterial({ color: 0xffe08a, toneMapped: false }));
      m.scale.setScalar(0.1);
      legends3Group.add(m);
      rockets.set(f.id, m);
    }
    const k = 1 - f.t / LEGEND3.fireworks.rise;
    m.position.set(f.x, 0.5 + k * 3.5, f.z);
    if (dt > 0) spark(m.position.clone(), new THREE.Vector3(0, -1, 0), 0xffb040, 0.05, 0.3, 0);
  }
}

// ---- 검은 실 ----
const THREAD_MAT = new THREE.LineBasicMaterial({ color: 0x120810, transparent: true });
let threadLines: THREE.Line[] = [];
function syncThreads(world: World) {
  for (const l of threadLines) (l.removeFromParent(), l.geometry.dispose());
  threadLines = world.threads.map((t) => {
    const k = Math.min(1, t.age / 0.15); // 날아가 닿는다
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(t.x0, 0.6, t.z0), new THREE.Vector3(t.x0 + (t.x1 - t.x0) * k, 0.6 + Math.sin(k * Math.PI) * 0.6, t.z0 + (t.z1 - t.z0) * k)]);
    const l = new THREE.Line(g, THREAD_MAT);
    legends3Group.add(l);
    return l;
  });
}

// 렌더 프레임마다. dt = 0이면 멈춤(자리만 맞춘다)
export function legends3Fx(world: World, dt: number, time: number) {
  syncRack(world, dt, time);
  syncArea(world, dt);
  syncBody(world, time);
  syncWall(world, dt, time);
  syncLamp(world, time);
  syncFireworks(world, dt);
  syncThreads(world);
  tickBits(dt);
}

export function resetLegends3Fx() {
  rack?.wheel.removeFromParent();
  rack = null;
  for (const a of areas) for (const o of [a.m, a.edge]) (o.removeFromParent(), o.geometry.dispose(), o.material.dispose());
  areas = [];
  for (const m of rockets.values()) (m.removeFromParent(), m.material.dispose());
  rockets.clear();
  for (const b of bits) (b.m.removeFromParent(), b.m.material.dispose());
  bits = [];
}
