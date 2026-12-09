// 호수의 심장 그림(sim/kingplague.ts, 설계 2026-12-09-king-lake-heart-design.md §4 '심장 모양').
// 둥근 살덩이가 아니라 해부학 심장: 끝이 비스듬히 뾰족한 원뿔꼴 몸통(왼쪽이 더 크다) + 위로 솟은 대동맥 아치·가지 셋·폐동맥·대정맥 둘,
// 적갈색 근육 결·관상동맥·검은 역병 얼룩, 쿵-쿵 두 박자(위가 먼저, 아래가 이어서). 체력 2/3·1/3에서 붉게 빛나는 금.
// 반쯤 잠겨 뜬다. 대동맥 끝에서 국왕 가슴까지 수면 위로 처진 붉은 핏줄 — 고동이 국왕 쪽으로 흐른다.
// 박자: 막을 두르는 동안 그 자리 수면이 부푼다(예고) → 물기둥과 함께 솟음 → 떠 있음(남은 시간 흰 호) → 깨짐(살점·충격파, 핏줄이 국왕 쪽으로 감겨 사라진다) / 가라앉음(거품, 고동이 느려진다).
// 화면 밖이면 가장자리에 붉은 쐐기, 화면 안이면 위에 고동치는 붉은 표식. 세 번째 막힘(heartCue)에 둘 다 크게 고동친다.
import * as THREE from 'three';
import { kingState } from '../sim/kingraid';
import { heartOf, KPLAGUE, type Heart } from '../sim/kingplague';
import type { World } from '../sim/rules';
import { burst, glowAt, holdGlow, shockwave } from './fxkit';
import { impact, rumble } from './feel';
import { canvasTex } from './kingfx2';
import { kingChestAt } from './kingmodel';

export const heartGroup = new THREE.Group();
const SIZE = 1.7; // 모형 지름 약 1.2m × SIZE — 7m 거인 옆에서도 한눈에(주인공 키 1.8m보다 크게)
const H = KPLAGUE.heart;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (x: number) => ((x = Math.min(1, Math.max(0, x))), x * x * (3 - 2 * x));
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ── 겉 텍스처: 근육 결·관상동맥·얼룩 / 금 2단계(빛) ──
function muscle(x: CanvasRenderingContext2D, n: number) {
  x.fillStyle = '#5a1418'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 140; i++) { // 비튼 세로 근육 결
    const x0 = rnd() * n;
    x.strokeStyle = rnd() < 0.5 ? `rgba(120,30,34,${0.25 + rnd() * 0.3})` : `rgba(30,4,8,${0.2 + rnd() * 0.3})`;
    x.lineWidth = 1 + rnd() * 2.5;
    x.beginPath(); x.moveTo(x0, 0); x.bezierCurveTo(x0 + 18, n * 0.33, x0 - 10, n * 0.66, x0 + 26, n); x.stroke();
  }
  for (let i = 0; i < 9; i++) { // 검은 역병 얼룩
    const g = x.createRadialGradient(0, 0, 1, 0, 0, 10 + rnd() * 22);
    g.addColorStop(0, 'rgba(8,2,4,0.85)'); g.addColorStop(1, 'rgba(8,2,4,0)');
    x.save(); x.translate(rnd() * n, rnd() * n); x.fillStyle = g; x.fillRect(-40, -40, 80, 80); x.restore();
  }
  // 관상동맥: 앞면(u≈0.25)을 비스듬히 갈라져 내려간다
  const vessel = (pts: [number, number][], w: number) => { x.strokeStyle = '#c02030'; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * n, b * n)); x.stroke(); x.strokeStyle = 'rgba(255,120,110,0.5)'; x.lineWidth = w * 0.35; x.stroke(); };
  vessel([[0.3, 0.05], [0.27, 0.3], [0.22, 0.55], [0.2, 0.85]], 7);
  vessel([[0.27, 0.3], [0.36, 0.5], [0.4, 0.75]], 4.5);
  vessel([[0.22, 0.55], [0.12, 0.7], [0.08, 0.9]], 3.5);
  vessel([[0.62, 0.08], [0.7, 0.4], [0.75, 0.7]], 4);
}
function cracks(x: CanvasRenderingContext2D, n: number, stage: number) {
  x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
  // 근육 결 사이로 새는 빛(고동 때 세진다)
  for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(255,40,30,${0.08 + rnd() * 0.12})`; x.lineWidth = 1; const x0 = rnd() * n; x.beginPath(); x.moveTo(x0, 0); x.lineTo(x0 + 20, n); x.stroke(); }
  let s = 3 + stage;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < stage * 4; k++) { // 금: 빛나는 붉은 갈래
    let [px, py] = [r() * n, r() * n];
    x.strokeStyle = 'rgba(255,90,40,1)'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(px, py);
    for (let j = 0; j < 7; j++) { px += (r() - 0.5) * 40; py += (r() - 0.3) * 30; x.lineTo(px, py); }
    x.stroke();
  }
}
let mats: { body: THREE.MeshStandardMaterial; maps: THREE.Texture[]; inner: THREE.MeshBasicMaterial; vein: THREE.MeshBasicMaterial; veinTex: THREE.Texture } | null = null;
const beatU = { uB1: { value: 0 }, uB2: { value: 0 } };
function makeMats() {
  const skin = canvasTex(256, 256, (x) => muscle(x, 256));
  skin.wrapS = THREE.RepeatWrapping;
  const maps = [0, 1, 2].map((st) => { const t = canvasTex(256, 256, (x) => cracks(x, 256, st)); t.wrapS = THREE.RepeatWrapping; return t; });
  const body = new THREE.MeshStandardMaterial({ map: skin, bumpMap: skin, bumpScale: 2.2, roughness: 0.28, metalness: 0.05, emissive: 0xff2a1a, emissiveMap: maps[0], emissiveIntensity: 0.4 });
  // 두 박자: 위(심방·혈관 뿌리)가 먼저(uB1), 아래(심실)가 이어서(uB2) 오므라든다
  body.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, beatU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uB1, uB2;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float top = smoothstep(-0.2, 0.45, position.y);
      float sq = mix(uB2, uB1, top) * 0.12;
      transformed.xz *= 1.0 - sq; transformed.y *= 1.0 - sq * 0.4;`);
  };
  const veinTex = canvasTex(256, 16, (x) => { // 핏줄 결: 짙은 붉은 바탕에 밝은 고동 한 덩이(offset으로 흐른다)
    const g = x.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, '#3a0408'); g.addColorStop(0.42, '#5a0810'); g.addColorStop(0.5, '#ff5040'); g.addColorStop(0.58, '#5a0810'); g.addColorStop(1, '#3a0408');
    x.fillStyle = g; x.fillRect(0, 0, 256, 16);
  });
  veinTex.wrapS = THREE.RepeatWrapping;
  return { body, maps, inner: new THREE.MeshBasicMaterial({ color: 0x050102, side: THREE.BackSide }), vein: new THREE.MeshBasicMaterial({ map: veinTex, toneMapped: false }), veinTex };
}

// ── 심장 모형: 몸통 + 혈관 다섯. 1 = 1m, 지름 약 1.2m, 위 = 혈관 ──
type Rig = { g: THREE.Group; body: THREE.Mesh; tip: THREE.Object3D; vessels: THREE.Group };
function makeHeart(): Rig {
  const m = (mats ??= makeMats());
  const g = new THREE.Group();
  // 윤곽: 위가 넓고 아래로 갈수록 좁아진다(끝 −0.62)
  const prof = [[0.02, -0.62], [0.16, -0.5], [0.34, -0.3], [0.5, -0.05], [0.58, 0.16], [0.56, 0.32], [0.44, 0.44], [0.22, 0.5], [0.02, 0.52]].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(prof, 32);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { // 비대칭: 왼쪽(+x)을 부풀리고 끝을 −x·뒤로 비스듬히, 앞뒤로 조금 납작
    let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    if (x > 0) x *= 1.15;
    const low = Math.max(0, -y) / 0.62;
    x -= low * low * 0.22; z -= low * 0.06;
    z *= 0.86;
    x += Math.sin(y * 9 + z * 4) * 0.012; // 울퉁불퉁
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, m.body);
  body.rotation.z = -0.32; // 끝이 왼쪽 아래로 기울어진 채 뜬다
  g.add(body);
  const vessels = new THREE.Group();
  body.add(vessels);
  const tube = (pts: [number, number, number][], r: number) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V(x, y, z)));
    const t = new THREE.Mesh(new THREE.TubeGeometry(c, 20, r, 10, false), m.body);
    vessels.add(t);
    const end = c.getPoint(1), dir = c.getTangent(1);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(r * 0.8, 10), m.inner); // 잘린 관 끝: 안은 검다
    hole.position.copy(end); hole.lookAt(end.clone().sub(dir)); vessels.add(hole);
    return c;
  };
  // 대동맥 아치: 가운데 위로 솟아 활처럼 휘어 뒤로 내려간다 + 위로 가지 셋
  const aorta = tube([[0.05, 0.35, 0.05], [0.08, 0.68, 0.06], [0.0, 0.88, -0.05], [-0.16, 0.84, -0.22], [-0.2, 0.6, -0.34]], 0.13);
  for (const [k, h] of [[0.42, 0.24], [0.5, 0.28], [0.6, 0.22]] as const) { const b = aorta.getPoint(k); tube([[b.x, b.y, b.z], [b.x + 0.03, b.y + h * 0.6, b.z - 0.02], [b.x + 0.05, b.y + h, b.z - 0.03]], 0.045); }
  tube([[0.22, 0.32, 0.12], [0.3, 0.58, 0.14], [0.42, 0.7, 0.0], [0.5, 0.64, -0.12]], 0.11); // 폐동맥 줄기
  tube([[-0.26, 0.3, -0.12], [-0.32, 0.56, -0.18], [-0.34, 0.82, -0.2]], 0.09); // 위대정맥
  tube([[-0.3, -0.05, -0.2], [-0.42, -0.2, -0.3], [-0.5, -0.36, -0.34]], 0.09); // 아래대정맥
  const tip = new THREE.Object3D();
  tip.position.copy(aorta.getPoint(0.18)); // 핏줄은 대동맥 아치 앞쪽에서 나와 국왕에게
  vessels.add(tip);
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return { g, body, tip, vessels };
}

// ── 둘레 그림 ──
const warnMat = new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const timerMat = new THREE.MeshBasicMaterial({ color: 0xfff4e8, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const swell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.1, metalness: 0.3, emissive: 0x401018, emissiveIntensity: 0.5 })); // 막을 두르는 동안 그 자리 수면이 부푼다
const warnRing = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.5, 40).rotateX(-Math.PI / 2), warnMat); // 솟을 자리(예고)
const timer = new THREE.Mesh(new THREE.BufferGeometry(), timerMat);
const marker = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.9, toneMapped: false, depthTest: false })); // 화면 안: 위에서 고동치는 표식
marker.renderOrder = 30;
const ripples: { m: THREE.Mesh; t: number }[] = [];
const vein = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
heartGroup.add(swell, warnRing, timer, marker, vein);

let rig: Rig | null = null;
let lastWorld: World | null = null, seen = 0, lastHp = 0, squash = 0, cue = 0, veinBack = -1;
let veinFrom = V(), veinTo = V();
let arrow: HTMLDivElement | null = null;

// 고동: 박자 사이 gap초, 쿵(0)-쿵(0.18)
function beats(time: number, gap: number) {
  const ph = time % gap;
  const pulse = (d: number) => Math.exp(-(((ph - d) / 0.06) ** 2));
  return [pulse(0.0), pulse(0.18)];
}
function ripple(x: number, z: number) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 4, 36).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc02838, transparent: true, depthWrite: false, toneMapped: false }));
  m.position.set(x, 0.06, z);
  heartGroup.add(m);
  ripples.push({ m, t: 0 });
}
function veinTube(from: THREE.Vector3, to: THREE.Vector3, k = 1) {
  // 대동맥 끝 → 수면 위 0.3m로 처졌다가 → 국왕 가슴. k < 1이면 국왕 쪽 끝만 남는다(깨질 때 감겨 들어간다)
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const f = 1 - k + (k * i) / 10;
    const p = from.clone().lerp(to, f);
    p.y = Math.max(0.3, p.y - Math.sin(f * Math.PI) * (from.distanceTo(to) * 0.18));
    if (i > 0 && i < 10) p.y = Math.max(0.3, Math.min(p.y, from.y + (to.y - from.y) * f ** 2.2));
    pts.push(p);
  }
  vein.geometry.dispose();
  vein.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.1, 6, false);
}

// render.ts가 프레임마다 부른다
export function heartFx(world: World, time: number, dt: number, camera: THREE.Camera) {
  const s = kingState(world);
  const h = heartOf(world);
  const king = world.entities.find((e) => e.skin === 'raid_king');
  if (world !== lastWorld) (lastWorld = world), (seen = s?.events.length ?? 0), (veinBack = -1);
  swell.visible = warnRing.visible = timer.visible = marker.visible = false;
  for (const r of ripples) {
    r.t += dt;
    r.m.scale.setScalar(0.8 + r.t * 2.2);
    (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 * (1 - r.t / 1.1));
  }
  for (const r of ripples.splice(0).filter((r) => (r.t < 1.1 ? true : (heartGroup.remove(r.m), r.m.geometry.dispose(), false)))) ripples.push(r);
  // 사건
  if (s && king) for (; seen < s.events.length; seen++) {
    const ev = s.events[seen];
    const at = h ?? lastHeart;
    if (ev === 'heart' && at) {
      burst(at.x, 0.3, at.z, 36, 6, [0x07090c, 0x401018, 0xe02838], 6, 1.8, true, 1.8); // 물기둥
      burst(at.x, 0.2, at.z, 20, 3, [0x07090c, 0x1a2430], 9, 2.6, true, 1.2);
      shockwave(at.x, at.z, 3, 0xc01830, 0.6);
      glowAt(at.x, at.z, 0xff2030, 6, 0.6, 9);
      rumble(0.3);
    }
    if (ev === 'heartCue') cue = 0.4;
    if (ev === 'heartBreak' && at) {
      burst(at.x, 0.7, at.z, 34, 7, [0x5a1418, 0xe02838, 0x200408], 9, 1.6, false, 1.8); // 살점
      burst(at.x, 0.7, at.z, 24, 8, [0xffd070, 0xff6030], 6, 1.4, false, 1); // 불티
      shockwave(at.x, at.z, 4.5, 0xe02838, 0.7);
      glowAt(at.x, at.z, 0xff4030, 10, 0.6, 12);
      impact(3);
      veinBack = 0;
    }
    if (ev === 'heartSink' && at) burst(at.x, 0.2, at.z, 30, 5, [0x07090c, 0x401018], 9, 2, true, 1.6), shockwave(at.x, at.z, 3, 0x601018, 0.5), rumble(0.2);
  }
  if (h) lastHeart = h;
  // 깨질 때: 핏줄이 국왕 쪽으로 감겨 들어간다
  if (veinBack >= 0) {
    veinBack += dt;
    const k = 1 - veinBack / 0.25;
    if (k > 0) veinTube(veinFrom, veinTo, k), (vein.visible = true);
    else (vein.visible = false), (veinBack = -1);
  } else vein.visible = false;
  const ent = h && h.id !== null ? world.entities[h.id] : null;
  const showHeart = !!h && (h.stage === 'rise' || h.stage === 'up' || h.stage === 'sink');
  if (!showHeart || !king) {
    if (rig) rig.g.visible = false;
    if (arrow) arrow.style.display = 'none';
    if (h && h.stage === 'cast') {
      // 예고: 그 자리 수면이 둥글게 부푼다
      const k = ease(h.t / H.cast);
      swell.visible = warnRing.visible = true;
      swell.position.set(h.x, 0, h.z);
      swell.scale.set(0.4 + 0.9 * k, 0.05 + 0.35 * k, 0.4 + 0.9 * k);
      warnRing.position.set(h.x, 0.06, h.z);
      warnMat.opacity = 0.25 + 0.35 * Math.abs(Math.sin(time * 10));
    }
    return;
  }
  if (!rig) (rig = makeHeart()), heartGroup.add(rig.g);
  const R = rig;
  R.g.visible = true;
  // 높이: 솟는다(−1.2 → 0) · 떠 있다 · 가라앉는다(0 → −1.4)
  const y = h.stage === 'rise' ? -1.2 + 1.2 * ease(h.t / H.rise) : h.stage === 'sink' ? -1.4 * ease(h.t / H.sink) : 0;
  // 고동: 남은 시간이 1.5초 아래면 빨라지고, 가라앉는 동안 느려진다
  const left = h.stage === 'up' ? H.up - h.t : 9;
  const gap = h.stage === 'sink' ? 1.6 : left < 1.5 ? 0.45 : 0.9;
  const [b1, b2] = beats(time, gap);
  beatU.uB1.value = b1;
  beatU.uB2.value = b2;
  if (b1 > 0.95 && (ripples.at(-1)?.t ?? 9) > 0.3) ripple(h.x, h.z);
  // 맞음: 움찔
  if (ent && ent.hp < lastHp && ent.state !== 'dead') {
    squash = 0.12;
    burst(h.x, 0.7, h.z, 6, 3, [0x5a1418, 0xa01820], 9, 0.8, false, 0.9);
  }
  lastHp = ent?.hp ?? 0;
  squash = Math.max(0, squash - dt);
  R.g.position.set(h.x, 0.15 * SIZE + y * SIZE + 0.04 * Math.sin(time * 1.7), h.z);
  R.g.rotation.y = time * 0.15;
  R.g.scale.setScalar(SIZE * (1 - squash * 0.8));
  // 금: 체력 2/3·1/3
  const hpK = ent ? ent.hp / ent.maxHp : 1;
  const m = mats!;
  m.body.emissiveMap = m.maps[hpK > 2 / 3 ? 0 : hpK > 1 / 3 ? 1 : 2];
  m.body.emissiveIntensity = 0.35 + 1.3 * Math.max(b1, b2) + (hpK < 2 / 3 ? 0.4 : 0);
  holdGlow(h.x, h.z, 0xff2030, 2 + 5 * Math.max(b1, b2), 7);
  // 핏줄: 대동맥 끝 → 국왕 가슴, 고동이 국왕 쪽으로 흐른다
  const chest = kingChestAt();
  if (chest && h.stage !== 'sink') {
    R.g.updateMatrixWorld(true);
    veinFrom = R.tip.getWorldPosition(V());
    veinTo = chest;
    veinTube(veinFrom, veinTo);
    vein.material = m.vein;
    vein.visible = true;
    m.veinTex.offset.x = -((time % gap) / gap) * 1.2 + 0.1;
  }
  // 남은 시간: 심장 위 흰 호(예고 표시)
  if (h.stage === 'up') {
    timer.visible = true;
    timer.geometry.dispose();
    timer.geometry = new THREE.RingGeometry(0.62, 0.74, 48, 1, Math.PI / 2, Math.PI * 2 * Math.max(0.001, left / H.up)).rotateX(-Math.PI / 2);
    timer.position.set(h.x, 1.4 * SIZE + 0.3, h.z);
    timer.scale.setScalar(SIZE * 0.9);
  }
  // 표식·화면 밖 화살표
  cue = Math.max(0, cue - dt);
  const big = 1 + (cue > 0 ? 0.6 * Math.sin((cue / 0.4) * Math.PI) : 0);
  const p = V(h.x, 1, h.z).project(camera);
  const off = Math.abs(p.x) > 0.9 || Math.abs(p.y) > 0.86 || p.z > 1;
  marker.visible = !off && h.stage !== 'sink';
  marker.position.set(h.x, 2.2 * SIZE + 0.15 * Math.sin(time * 6), h.z);
  marker.scale.setScalar((1 + 0.25 * Math.max(b1, b2)) * big);
  arrowAt(off && h.stage !== 'sink' ? p : null, big);
}
let lastHeart: Heart | null = null;

// 화면 가장자리의 붉은 쐐기: 심장 쪽을 가리킨다(모바일은 아래 HUD·스킬 버튼 위로 비킨다)
function arrowAt(p: THREE.Vector3 | null, big: number) {
  if (!p) return void (arrow && (arrow.style.display = 'none'));
  if (!arrow) {
    arrow = Object.assign(document.createElement('div'), { id: 'heartArrow' });
    arrow.style.cssText = 'position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;background:#ff2a2a;clip-path:polygon(100% 50%,0 0,22% 50%,0 100%);filter:drop-shadow(0 0 6px #ff2020);pointer-events:none;z-index:40';
    document.body.appendChild(arrow);
  }
  let [x, y] = [p.x, p.y];
  if (p.z > 1) [x, y] = [-x, -y]; // 카메라 뒤
  const k = 0.9 / Math.max(Math.abs(x), Math.abs(y) / 0.86, 1e-3);
  [x, y] = [x * k, y * k];
  const hud = document.getElementById('hud')?.getBoundingClientRect();
  const bottom = hud && hud.height ? hud.top - 30 : innerHeight - 30;
  const sx = (x * 0.5 + 0.5) * innerWidth, sy = Math.min(bottom, (-y * 0.5 + 0.5) * innerHeight);
  arrow.style.display = 'block';
  arrow.style.left = `${sx}px`;
  arrow.style.top = `${sy}px`;
  arrow.style.transform = `rotate(${Math.atan2(-y, x)}rad) scale(${big})`;
}
