// 궁수 곡예 탭의 그림: sim의 world를 읽기만 한다.
// ① 갈고리 화살: 주인공 손에서 갈고리까지(끌어오는 중이면 끌려오는 적까지) 줄
// ② 기세: 남은 동안 발밑 금색 고리(착지 글자 "기세"는 render의 COMBO_TEXT)
// ③ 숨 멈춤: 주인공 화살이 갈 길을 점선으로, 화면엔 푸른 막·가장자리 그늘·위쪽 가운데 남은 시간 막대, 풀릴 때 하얀 번쩍임
//    (주인공 초록 잔상은 roll.ts ghostTick, 적 그림이 느려지는 것은 render의 timeScale)
import { worldScale } from '../sim/timelegends';
import * as THREE from 'three';
import { BREATH, type World } from '../sim/world';
import { breathStat, momentumStat } from '../sim/ranger';

export const acroGroup = new THREE.Group();
const HAND = 0.8; // 줄·화살 점선 높이(m)

const ropeGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0xd9c9a3, transparent: true, opacity: 0.9, depthWrite: false }));
rope.frustumCulled = false;
rope.renderOrder = 3;
acroGroup.add(rope);

const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffcf4a, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
ring.renderOrder = 1;
acroGroup.add(ring);

const MAX_PATHS = 24;
const pathPos = new Float32Array(MAX_PATHS * 6);
const pathGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pathPos, 3));
const paths = new THREE.LineSegments(pathGeo, new THREE.LineDashedMaterial({ color: 0xbff7c8, dashSize: 0.25, gapSize: 0.2, transparent: true, opacity: 0.8, depthWrite: false }));
paths.frustumCulled = false;
paths.renderOrder = 3;
acroGroup.add(paths);

// 숨 멈춤 막(DOM): 처음 쓸 때 만든다
let veil: HTMLDivElement | null = null;
let bar: HTMLDivElement | null = null;
let flash: HTMLDivElement | null = null;
function overlay() {
  if (veil || typeof document === 'undefined') return;
  veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;transition:opacity .15s;background:radial-gradient(ellipse at center, rgba(70,150,235,.22) 35%, rgba(8,22,60,.7) 100%);';
  const track = document.createElement('div');
  track.style.cssText = 'position:absolute;top:14px;left:50%;transform:translateX(-50%);width:min(220px,50vw);height:6px;border-radius:3px;background:rgba(10,20,40,.6);box-shadow:0 0 0 1px rgba(160,220,255,.5);overflow:hidden;';
  bar = document.createElement('div');
  bar.style.cssText = 'height:100%;width:100%;background:linear-gradient(90deg,#8fe3ff,#d8fbff);';
  track.append(bar);
  veil.append(track);
  flash = document.createElement('div');
  flash.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6;background:#fff;opacity:0;';
  document.body.append(veil, flash);
}

// 매 프레임: hand = 주인공 그림 위치
export function acroFx(world: World, hand: THREE.Vector3) {
  const g = world.grapple;
  rope.visible = !!g;
  if (g) {
    const p = ropeGeo.attributes.position as THREE.BufferAttribute;
    p.setXYZ(0, hand.x, HAND, hand.z);
    p.setXYZ(1, g.x, HAND, g.z);
    p.needsUpdate = true;
  }
  const m = world.momentumT;
  ring.visible = m > 0;
  if (m > 0) {
    ring.position.set(hand.x, 0.04, hand.z);
    ring.material.opacity = Math.min(1, m / momentumStat(world).time + 0.2);
  }
  const slow = world.slowT > 0;
  let n = 0;
  if (slow)
    for (const s of world.shots) {
      if (n >= MAX_PATHS || (s.kind !== 'shaft' && s.kind !== 'pierce')) continue;
      pathPos.set([s.x, HAND, s.z, s.x + s.dx * s.left, HAND, s.z + s.dz * s.left], n * 6);
      n++;
    }
  paths.visible = n > 0;
  if (n) {
    pathGeo.setDrawRange(0, n * 2);
    pathGeo.attributes.position.needsUpdate = true;
    paths.computeLineDistances();
  }
  if (slow || world.breathFlash > 0) overlay();
  if (veil && bar && flash) {
    veil.style.opacity = slow ? '1' : '0';
    if (slow) bar.style.width = `${Math.max(0, Math.min(1, world.slowT / breathStat(world).time)) * 100}%`;
    flash.style.opacity = String(Math.max(0, world.breathFlash / 0.3) * 0.7);
  }
}

// 적·투사체 그림이 흐르는 배율(숨 멈춤이면 거의 멈춘다)
export const timeScale = (world: World) => (world.slowT > 0 ? BREATH.scale : worldScale(world)); // 멈칫하는 시계도
