// 3막 왕도 퍼레이드 그림(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 1절): 군악대 악기, 꽃잎, 가마에 탄 주인공 들어 올리기.
// 가마(tools/boss3d/palanquin.js로 구운 시트)·가마꾼·군악대·구경꾼은 props.ts가 카드로 세우고, 자리는 여기 bandSpots·bearerSpots·litterSpot을 같이 쓴다.
// 꽃잎은 잔치 동안(siege.festive) 흩날리고, 비명이 터지면 잿빛으로 바래 땅에 떨어진 뒤 사라진다.
import * as THREE from 'three';
import { PALANQUIN, type Ride } from '../sim/parade';
import { CX } from '../sim/capitalmap';
import { setHeroLift } from './sprites';
import type { World } from '../sim/world';

export const paradeGroup = new THREE.Group();
const BAND_ROWS = 4; // 둘씩 넷 줄(앞에서부터 북·나팔·북·나팔)
const BAND_AHEAD = 3; // 가마 앞 첫 줄까지(m)
const PETALS = 420;
const PETAL_BOX = { x: [CX + 6, CX + 44], z: [12, 29], y: 7 };
const PETAL_COLORS = [0xffb7d0, 0xffffff, 0xffe27a, 0xff8fb1, 0xf6d0ff].map((c) => new THREE.Color(c));
const ASH = new THREE.Color(0x6a6a6a);

type Spot = { x: number; z: number; face: number }; // face = 바라보는 방향(atan2(dx, dz))
// 가마가 멈춘 뒤 군악대가 서는 자리: 광장 국왕 양옆
const BAND_REST: Spot[] = [27, 28, 29, 30, 36.5, 37.5, 38.5, 39.5].map((x) => ({ x: CX + x, z: 19.6, face: 0 }));

// 군악대 여덟(i = 줄 × 2 + 왼오른): 가마 앞에서 두 줄로 걷다가, 가마가 서면 광장 양옆으로
export function bandSpots(r: Ride | null): Spot[] {
  if (!r || r.done) return BAND_REST;
  const face = Math.atan2(r.dx, r.dz);
  return Array.from({ length: BAND_ROWS * 2 }, (_, i) => {
    const [ahead, side] = [BAND_AHEAD + Math.floor(i / 2), i % 2 ? 0.7 : -0.7];
    return { x: r.x + r.dx * ahead - r.dz * side, z: r.z + r.dz * ahead + r.dx * side, face };
  });
}
export const LITTER_SEAT = 0.62; // 가마 바닥판 높이(m, palanquin.js FLOOR) — 탄 주인공을 이만큼 들어 올린다
// 가마: 타고 가는 동안은 주인공 자리, 서면 그 자리(국왕 앞 광장)에 내려놓는다
export function litterSpot(r: Ride | null): Spot {
  const [[, z], end] = [PALANQUIN.path[0], PALANQUIN.path[PALANQUIN.path.length - 1]];
  return r ? { x: r.x, z: r.z, face: Math.atan2(r.dx, r.dz) } : { x: end[0], z, face: Math.PI / 2 };
}
// 가마꾼 넷: 가마채 앞뒤 끝
export function bearerSpots(r: Ride): Spot[] {
  const { x, z, face } = litterSpot(r);
  const [dx, dz] = [Math.sin(face), Math.cos(face)];
  return [[1.45, -0.65], [1.45, 0.65], [-1.45, -0.65], [-1.45, 0.65]].map(([a, s]) => ({ x: x + dx * a - dz * s, z: z + dz * a + dx * s, face }));
}

let instruments: THREE.Mesh[] = [];
let petals: THREE.Points | null = null;
let petalVel: Float32Array = new Float32Array(0);
let ashT = 0; // 비명 뒤 흐른 초(꽃잎이 바래는 시간)
let time = 0;

function makeInstrument(drum: boolean): THREE.Mesh {
  const m = drum
    ? new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.5 }))
    : new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 8).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe0b040, metalness: 0.7, roughness: 0.3 }));
  return m;
}

function makePetals(): THREE.Points {
  const pos = new Float32Array(PETALS * 3);
  const col = new Float32Array(PETALS * 3);
  petalVel = new Float32Array(PETALS);
  for (let i = 0; i < PETALS; i++) {
    const h = (k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1; // 그림만의 고정 난수
    pos.set([PETAL_BOX.x[0] + h(1) * (PETAL_BOX.x[1] - PETAL_BOX.x[0]), h(2) * PETAL_BOX.y, PETAL_BOX.z[0] + h(3) * (PETAL_BOX.z[1] - PETAL_BOX.z[0])], i * 3);
    PETAL_COLORS[Math.floor(h(4) * PETAL_COLORS.length)].toArray(col, i * 3);
    petalVel[i] = 0.35 + h(5) * 0.5;
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('color', new THREE.BufferAttribute(col, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
  p.renderOrder = 3;
  return p;
}

// 맵을 새로 그릴 때(render.ts setWorld): 왕도의 잔치 동안만
export function buildParade(world: World) {
  paradeGroup.clear();
  [petals, instruments, ashT] = [null, [], 0];
  setHeroLift(0);
  if (world.land !== 'capital' || !world.siege?.festive || world.siege.night) return; // 꽃잎·악기는 낮 퍼레이드만
  petals = makePetals();
  instruments = Array.from({ length: BAND_ROWS * 2 }, (_, i) => makeInstrument(Math.floor(i / 2) % 2 === 0));
  paradeGroup.add(petals, ...instruments);
}

export function updateParade(world: World, dt: number) {
  if (!petals) return;
  time += dt;
  const festive = !!world.siege?.festive;
  const r = world.palanquin;
  const moving = !!r && !r.done && !r.wait;
  setHeroLift(moving && festive ? LITTER_SEAT : 0);
  bandSpots(r).forEach((s, i) => {
    const m = instruments[i];
    m.visible = festive;
    m.position.set(s.x + Math.sin(s.face) * 0.25, 0.95 + (moving ? Math.abs(Math.sin(time * 5 + i)) * 0.06 : 0), s.z + Math.cos(s.face) * 0.25);
    m.rotation.y = s.face - Math.PI / 2;
  });
  // 꽃잎: 흔들리며 떨어지고 위로 되돌아간다. 잔치가 끝나면 잿빛으로 바래 땅에 닿은 채 사라진다
  if (!festive) ashT += dt;
  const pos = petals.geometry.getAttribute('position') as THREE.BufferAttribute;
  const col = petals.geometry.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < PETALS; i++) {
    let y = pos.getY(i) - petalVel[i] * dt * (festive ? 1 : 2.5);
    if (y < 0) y = festive ? PETAL_BOX.y : 0;
    pos.setXYZ(i, pos.getX(i) + Math.sin(time * 1.3 + i) * dt * 0.3, y, pos.getZ(i) + Math.cos(time * 0.9 + i * 0.7) * dt * 0.2);
    if (!festive) col.setXYZ(i, ...(new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)).lerp(ASH, Math.min(1, dt * 1.5)).toArray() as [number, number, number]));
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  (petals.material as THREE.PointsMaterial).opacity = festive ? 0.95 : Math.max(0, 0.95 - ashT / 4);
}

