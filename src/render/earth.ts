// 대지(마법사 다섯째 탭) 그림. sim은 earth.ts(world.rocks·trails·worm)
// - 바위 가시: FLARE rupture를 잿빛으로 구운 시트(tools/sprites.py rock). 솟을 때 0→5 프레임, 솟아 있는 동안 5에 멈추고, 끝나면 거꾸로 무너진다. 솟는 순간 흙먼지
//   달군 가시는 붉게 달아올라 맥박친다. 얼어 터진 가시(blast 'shard')는 푸른 파편과 돌 조각이 튄다
// - 땅 자국: 벌레가 지나간 땅속 줄 = 불룩한 흙 둔덕 띠 + 갈라진 금. 무른 땅이면 젖은 진흙빛으로 남았다가 옅어진다
// - 벌레 자리(궁극): 흙이 들썩이며 흙먼지가 피고, 쫓는 적 발밑에 붉은 표적 고리
import * as THREE from 'three';
import rockInfo from '../assets/sprites/rock.json';
import rockUrl from '../assets/sprites/rock.png';
import type { World } from '../sim/world';
import { rumble } from './feel';
import { burst, shockwave } from './fxkit';
import { cardGeometry, loadSheet, type SheetInfo } from './sprites';

export const earthGroup = new THREE.Group();
const info = rockInfo as SheetInfo;
const R = { up: 0.1, down: 0.08, small: 0.72, ridgeW: 1.3, lift: 0.6 }; // 프레임 간격(초), 작은 가시 크기, 흙 둔덕 폭(m), 날아가는 가시 끝의 높이(m)
const ROCK_TINT = new THREE.Color(0.85, 0.82, 0.78);
const HOT = new THREE.Color(2.2, 0.9, 0.45);
const BLACK = new THREE.Color(0.16, 0.05, 0.06); // 검은 가시 우리(역병): 검붉은 숯빛
let tex: THREE.Texture | null = null;
let geo: THREE.BufferGeometry | null = null;
export async function loadEarth() {
  tex = await loadSheet(rockUrl);
  geo = cardGeometry(info);
}

// 흙 둔덕 띠(가운데가 밝게 솟고 가장자리로 풀리며, 가운데를 따라 갈라진 금)
let ridgeTex: THREE.CanvasTexture | null = null;
function ridgeTexture() {
  if (ridgeTex) return ridgeTex;
  const c = document.createElement('canvas');
  [c.width, c.height] = [128, 64];
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(70,52,36,0)');
  grad.addColorStop(0.3, 'rgba(120,94,66,0.85)');
  grad.addColorStop(0.5, 'rgba(158,128,92,1)');
  grad.addColorStop(0.7, 'rgba(96,74,52,0.85)');
  grad.addColorStop(1, 'rgba(60,44,30,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = 'rgba(30,20,12,0.95)';
  g.lineWidth = 3;
  g.beginPath();
  for (let x = 0; x <= 128; x += 8) g.lineTo(x, 32 + ((x * 37) % 9) - 4);
  g.stroke();
  for (let i = 0; i < 40; i++) {
    g.fillStyle = i % 2 ? 'rgba(50,36,24,0.8)' : 'rgba(176,146,108,0.8)';
    g.fillRect((i * 53) % 128, 18 + ((i * 29) % 28), 3, 2); // 흙 알갱이
  }
  ridgeTex = new THREE.CanvasTexture(c);
  ridgeTex.wrapS = THREE.RepeatWrapping;
  ridgeTex.colorSpace = THREE.SRGBColorSpace;
  return ridgeTex;
}
const FLAT = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0); // x로 0→1 뻗는 바닥 띠
const DISC = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
const MUD = new THREE.Color(0.45, 0.36, 0.3);
const WHITE = new THREE.Color(1, 1, 1);

type RockView = { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };
const rocks = new Map<number, RockView>();
const darts = new Map<number, RockView>(); // 날아가는 가시 끝
const TIP = (() => {
  // 다섯 모 돌 촉(+x를 가리킨다). 면마다 명암을 구워 바위 가시처럼 짙은 잿빛 돌로 보이게
  const g = new THREE.ConeGeometry(0.11, 0.95, 5).rotateZ(-Math.PI / 2).toNonIndexed();
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  const c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const k = 0.45 + 0.4 * Math.max(0, n.getY(i) * 0.8 + n.getZ(i) * 0.3);
    c.set([0.42 * k, 0.39 * k, 0.36 * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
})();
const TAIL = new THREE.PlaneGeometry(1.2, 0.12).rotateX(-Math.PI / 2).translate(-1, 0, 0); // 뒤로 끌리는 돌가루 꼬리
const ridges = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
const seen = new Set<number>();
let mound: THREE.Mesh | null = null;
let ring: THREE.Mesh | null = null;
let churn = 0;

function rockView(id: number, small: boolean): RockView {
  const map = tex!.clone();
  map.repeat.set(1 / info.cols, 1 / info.rows);
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, toneMapped: false });
  const mesh = new THREE.Mesh(geo!, mat);
  mesh.rotation.y = Math.PI / 4; // 카메라 쪽을 본다
  mesh.renderOrder = 2;
  if (small) mesh.scale.setScalar(R.small);
  mesh.userData.row = id % info.rows; // 모양 3가지
  earthGroup.add(mesh);
  return { mesh, mat };
}

// light(x, z): 그 자리의 횃불·화로 밝기(세로 판자는 불빛을 못 받아 render가 거리로 정한다)
export function earthFx(world: World, time: number, dt: number, light: (x: number, z: number) => number) {
  if (!tex) return;
  // 바위 가시
  const live = new Set<number>();
  for (const r of world.rocks) {
    live.add(r.id);
    let v = rocks.get(r.id);
    if (!v) {
      rocks.set(r.id, (v = rockView(r.id, !!r.small)));
      v.mesh.position.set(r.x, 0, r.z);
      burst(r.x, 0.15, r.z, r.small ? 6 : 14, r.small ? 2 : 3.2, [0x6a5642, 0x8a7458, 0x4a3c2e], 12, 0.5, true, 1.6); // 흙먼지·돌 조각
      if (!r.small) rumble(0.1);
    }
    const age = r.full - r.t;
    const f = r.t < info.cols * R.down ? Math.floor(r.t / R.down) : Math.min(info.cols - 1, Math.floor(age / R.up));
    v.mat.map!.offset.set(f / info.cols, 1 - (v.mesh.userData.row + 1) / info.rows);
    v.mat.color.copy(ROCK_TINT).multiplyScalar(light(r.x, r.z));
    if (r.black) v.mat.color.copy(BLACK);
    if (r.hot) v.mat.color.lerp(HOT, 0.55 + 0.2 * Math.sin(time * 7 + r.id)); // 달아오른 가시는 제 빛으로
  }
  // 뽑혀 날아가는 가시 끝(전설): 뾰족한 돌 촉이 화살처럼 날아가고 뒤로 짧은 돌가루 꼬리. 뽑힌 자리(바위)는 그 자리에서 무너진다
  const flying = new Set<number>();
  for (const d of world.darts) {
    flying.add(d.id);
    let v = darts.get(d.id);
    if (!v) {
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      const mesh = new THREE.Mesh(TIP, mat);
      const tail = new THREE.Mesh(TAIL, new THREE.MeshBasicMaterial({ color: 0x8a7a64, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
      mesh.add(tail);
      mesh.scale.setScalar(d.small ? R.small : 1);
      earthGroup.add(mesh);
      darts.set(d.id, (v = { mesh, mat }));
      burst(d.x, 0.5, d.z, 5, 2.2, [0x6a5642, 0x8a7458], 10, 0.4, true, 1); // 뽑히는 순간 돌 부스러기
    }
    v.mesh.position.set(d.x, R.lift, d.z);
    v.mesh.rotation.y = -Math.atan2(d.dz, d.dx);
    if (d.hot) v.mat.color.copy(HOT).multiplyScalar(1.6); // 달군 촉은 제 빛으로
    else v.mat.color.setScalar(0.45 * light(d.x, d.z)); // 출력이 sRGB라 낮게 줘야 바위 가시만큼 짙다
  }
  for (const [id, v] of darts)
    if (!flying.has(id)) {
      v.mesh.removeFromParent();
      v.mat.dispose();
      darts.delete(id);
    }
  for (const [id, v] of rocks)
    if (!live.has(id)) {
      v.mesh.removeFromParent();
      v.mat.map!.dispose();
      v.mat.dispose();
      rocks.delete(id);
    }
  // 얼어 터진 가시
  for (const b of world.blasts) {
    if (b.kind !== 'shard' || seen.has(b.id)) continue;
    seen.add(b.id);
    burst(b.x, 0.6, b.z, 18, 5, [0xdff4ff, 0x9fd0ff, 0x7a7068], 14, 0.5, false, 1.4);
    shockwave(b.x, b.z, b.r ?? 2.5, 0x9fd0ff, 0.45);
    rumble(0.14);
  }
  // 땅 자국
  const trails = new Set<number>();
  for (const t of world.trails) {
    trails.add(t.id);
    let v = ridges.get(t.id);
    if (!v) {
      const mat = new THREE.MeshBasicMaterial({ map: ridgeTexture().clone(), transparent: true, depthWrite: false, toneMapped: false });
      mat.map!.wrapS = THREE.RepeatWrapping;
      const mesh = new THREE.Mesh(FLAT, mat);
      mesh.renderOrder = 1;
      earthGroup.add(mesh);
      ridges.set(t.id, (v = { mesh, mat }));
    }
    const len = Math.hypot(t.x1 - t.x0, t.z1 - t.z0);
    // 벌레가 지나가는 모습: 처음 0.25초 동안 앞으로 뻗어 나간다(궁극의 짧은 마디는 바로)
    const grow = len > 1.5 ? Math.min(1, (t.full - t.t) / 0.25) : 1;
    v.mesh.position.set(t.x0, 0.03, t.z0);
    v.mesh.rotation.y = -Math.atan2(t.z1 - t.z0, t.x1 - t.x0);
    v.mesh.scale.set(Math.max(0.01, len * grow + 0.4), 1, R.ridgeW);
    v.mesh.position.x -= Math.cos(Math.atan2(t.z1 - t.z0, t.x1 - t.x0)) * 0.2;
    v.mesh.position.z -= Math.sin(Math.atan2(t.z1 - t.z0, t.x1 - t.x0)) * 0.2;
    v.mat.map!.repeat.set(Math.max(1, len / 1.5), 1);
    const k = t.t / t.full;
    v.mat.opacity = t.soft ? Math.min(1, k * 3) : Math.min(1, k * 1.6);
    if (t.soft) v.mat.color.copy(MUD).lerp(WHITE, Math.max(0, 1 - (t.full - t.t) / 0.4)); // 막 지나간 흙은 밝다가 젖은 진흙빛으로
    else v.mat.color.copy(WHITE);
    v.mat.color.multiplyScalar(light((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2));
  }
  for (const [id, v] of ridges)
    if (!trails.has(id)) {
      v.mesh.removeFromParent();
      v.mat.map!.dispose();
      v.mat.dispose();
      ridges.delete(id);
    }
  // 벌레 자리와 표적
  const wm = world.worm;
  mound ??= Object.assign(new THREE.Mesh(DISC, new THREE.MeshBasicMaterial({ color: 0x7a6248, transparent: true, opacity: 0.85, depthWrite: false })), { renderOrder: 1 });
  ring ??= Object.assign(new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })), { renderOrder: 1 });
  if (!mound.parent) earthGroup.add(mound, ring);
  const tgt = wm ? world.entities[wm.target] : null;
  mound.visible = !!wm;
  ring.visible = !!tgt && tgt.state !== 'dead';
  if (wm) {
    const s = 0.55 + 0.12 * Math.sin(time * 18);
    mound.position.set(wm.x, 0.04, wm.z);
    mound.scale.set(s, 1, s);
    if ((churn -= dt) <= 0) {
      churn = 0.07;
      burst(wm.x, 0.1, wm.z, 3, 1.6, [0x6a5642, 0x8a7458], 12, 0.6, true, 1.2); // 들썩이는 흙
    }
  }
  if (tgt && ring.visible) {
    ring.position.set(tgt.x, 0.05, tgt.z);
    (ring.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.3 * Math.sin(time * 9);
  }
  for (const id of seen) if (!world.blasts.some((b) => b.id === id)) seen.delete(id);
}
