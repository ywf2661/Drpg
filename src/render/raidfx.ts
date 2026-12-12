// 3막 레이드 보스 그림(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 5·6절, 시안 https://claude.ai/artifact/5trxuGPFxbPp7ctxufnPHB).
// 무덤 왕처럼 three.js 도형으로 조립한 모형을 실시간으로 그린다(1 = 1m). 대장장이 9m·종지기 12m·근위대장 7.3m·국왕 15m.
// 아직 3막 sim이 없어서 pose(t)는 시안의 공략 순서를 시간으로 되풀이한다(테스트 버튼 「레이드 보스」로 주인공 뒤에 세운다).
// ponytail: 동작이 시간표(t)에 묶여 있다. sim이 생기면 단계(phase)·단계 안 시간을 넘겨 같은 pose를 부르게 바꾼다.
import * as THREE from 'three';
import { rumble } from './feel';
import { burst, glowAt, holdGlow, shockwave } from './fxkit';
import { SMITH, smithState } from '../sim/blacksmith';
import { cardGeometry, dirIndex, loadSheet, type SheetInfo, type Sprite } from './sprites';
import smithInfo from '../assets/sprites/raid_smith.json';
import smithUrl from '../assets/sprites/raid_smith.png';
import smithSkillInfo from '../assets/sprites/raid_smith_skill.json';
import smithSkillUrl from '../assets/sprites/raid_smith_skill.png';
import { GUARD, guardState } from '../sim/guardcap';
import { CANAL, EMBERS, FORGE_MOUTH } from '../sim/capitalmap';
import { FLIGHT } from '../sim/flight';
import guardInfo from '../assets/sprites/raid_guard.json';
import guardUrl from '../assets/sprites/raid_guard.png';
import type { World } from '../sim/world';
import { KING_LOOP, kingFx, makeKingRig, previewCrawl, previewPose, tickKingFx } from './kingmodel';

export const raidGroup = new THREE.Group();
export const RAID_KINDS = ['smith', 'bell', 'guard', 'king'] as const;
export type RaidKind = (typeof RAID_KINDS)[number];
export const RAID_NAME: Record<RaidKind, string> = { smith: '대장장이', bell: '종지기', guard: '근위대장', king: '국왕' };
// 모형 배율: 시안 크기(9·12·7.3·15m)가 게임에서 너무 커서 줄인다(사용자 2026-12-01). 카메라 줌·거리도 같이 따라간다
export const RAID_SCALE = 0.7;

type V3 = THREE.Vector3;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => ((x = clamp(x)), x * x * (3 - 2 * x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));
const steps = (a: number, b: number, d: number) => { const r: number[] = []; for (let x = a; x <= b + 1e-6; x += d) r.push(+x.toFixed(2)); return r; };
// 구간 이어 붙이기: [[t, v], ...] 사이를 부드럽게
const keys = (K: number[][], t: number) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return lerp(K[i - 1][1], K[i][1], ease((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][1]; };
const once = (t: number, at: number) => t - at >= 0 && t - at < 0.05;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const mats = new Map<string, THREE.MeshLambertMaterial>();
const M = (c: number, e = 0, ei = 0) => { const k = `${c}:${e}:${ei}`; return mats.get(k) ?? mats.set(k, new THREE.MeshLambertMaterial({ color: c, emissive: e, emissiveIntensity: ei, flatShading: true })).get(k)!; };
type Mat = number | THREE.Material;
const asMat = (c: Mat) => (typeof c === 'number' ? M(c) : c);
function box(w: number, h: number, d: number, c: Mat, x: number, y: number, z: number, p: THREE.Object3D) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), asMat(c)); m.position.set(x, y, z); p.add(m); return m; }
function mesh(geo: THREE.BufferGeometry, c: Mat, x: number, y: number, z: number, p: THREE.Object3D) { const m = new THREE.Mesh(geo, asMat(c)); m.position.set(x, y, z); p.add(m); return m; }
const grp = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
const glowMat = (c: number, o = 0.6) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
function flat(w: number, d: number, mat: THREE.Material, x: number, z: number, p: THREE.Object3D) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); p.add(m); return m as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; }
// 몸에 번진 검은딱지 얼룩
function spots(p: THREE.Object3D, n: number, r: number, ymin: number, ymax: number) {
  for (let i = 0; i < n; i++) { const a = rnd() * 6.28, y = ymin + rnd() * (ymax - ymin); const s = mesh(new THREE.IcosahedronGeometry(0.22 + rnd() * 0.3, 0), M(0x141016, 0xe0402a, 0.12), Math.sin(a) * r, y, Math.cos(a) * r, p); s.scale.z = 0.4; s.lookAt(0, y, 0); }
}

// ---- 검은딱지 판: 몸에 붙은 조각. 맞을 때 번쩍이고, 깨지면 떨어져 바닥에 구른다 ----
type Plate = { g: THREE.Group; mat: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial; home: THREE.Object3D; hp: V3; hr: THREE.Euler; off: boolean; v: V3; spin: V3 };
function plate(parent: THREE.Object3D, x: number, y: number, z: number, s = 1): Plate {
  const g = grp(parent, x, y, z);
  const mat = new THREE.MeshLambertMaterial({ color: 0x141016, emissive: 0xe0402a, emissiveIntensity: 0.15, flatShading: true });
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62 * s, 0), mat);
  m.scale.set(1, 1.25, 0.38);
  g.add(m);
  const glow = new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.4 });
  for (let i = 0; i < 3; i++) box(0.06, 0.7 * s, 0.05, glow, (i - 1) * 0.22 * s, 0, 0.24 * s, g).rotation.z = (i - 1) * 0.5;
  return { g, mat, glow, home: parent, hp: g.position.clone(), hr: g.rotation.clone(), off: false, v: V(0, 0, 0), spin: V(0, 0, 0) };
}
type PlateUse = { p: Plate; at?: number; hits?: number[] };

// zoom: 카메라 줌(게임 화면 짧은 변 약 12m → 보스 전신이 들어오게)
type Boss = { g: THREE.Group; LOOP: number; plates: PlateUse[]; zoom: number; size?: number; pose: (t: number) => void; preview?: THREE.Object3D[]; root?: THREE.Group; furnace?: THREE.MeshStandardMaterial; anvil?: THREE.Object3D; hammer?: THREE.Object3D };

// ======================= 대장장이 (9m) =======================
function smith(): Boss {
  const g = new THREE.Group();
  // 질감(캔버스, 고정 난수 — 다시 그려도 같다): 굴뚝 벽돌, 그을린 살갗(검은딱지 핏줄), 가죽, 쇠
  const tex = (n: number, paint: (x: CanvasRenderingContext2D, n: number) => void, rx = 1, ry = 1) => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    paint(c.getContext('2d')!, n);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const brick = tex(128, (x, n) => {
    x.fillStyle = '#3a2420'; x.fillRect(0, 0, n, n); // 줄눈
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) { const v = 0.75 + rnd() * 0.35; x.fillStyle = `rgb(${150 * v | 0},${70 * v | 0},${52 * v | 0})`; x.fillRect(c * 32 + (r % 2) * 16 + 2, r * 16 + 2, 28, 12); }
    const gr = x.createLinearGradient(0, 0, 0, n); gr.addColorStop(0, 'rgba(10,8,8,0.75)'); gr.addColorStop(0.5, 'rgba(10,8,8,0.15)'); gr.addColorStop(1, 'rgba(10,8,8,0)'); x.fillStyle = gr; x.fillRect(0, 0, n, n); // 그을음
  }, 1, 1);
  const skin = tex(128, (x, n) => {
    x.fillStyle = '#8a5e48'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${40 + rnd() * 40},${25 + rnd() * 20},${20},${0.15 + rnd() * 0.25})`; x.fillRect(rnd() * n, rnd() * n, 2 + rnd() * 6, 2 + rnd() * 6); } // 그을음 얼룩
    x.strokeStyle = 'rgba(30,8,10,0.9)'; x.lineWidth = 2;
    for (let i = 0; i < 7; i++) { x.beginPath(); let [px, py] = [rnd() * n, rnd() * n]; x.moveTo(px, py); for (let k = 0; k < 6; k++) x.lineTo((px += (rnd() - 0.5) * 30), (py += (rnd() - 0.5) * 30)); x.stroke(); } // 검은딱지 핏줄
    x.strokeStyle = 'rgba(230,70,40,0.55)'; x.lineWidth = 1;
    for (let i = 0; i < 4; i++) { x.beginPath(); let [px, py] = [rnd() * n, rnd() * n]; x.moveTo(px, py); for (let k = 0; k < 5; k++) x.lineTo((px += (rnd() - 0.5) * 24), (py += (rnd() - 0.5) * 24)); x.stroke(); }
  }, 2, 2);
  const leather = tex(64, (x, n) => {
    x.fillStyle = '#4a3020'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(0,0,0,${rnd() * 0.25})`; x.fillRect(rnd() * n, rnd() * n, 3, 1); }
    x.strokeStyle = '#a08050'; x.setLineDash([3, 3]); x.strokeRect(4, 4, n - 8, n - 8); // 바늘땀
  });
  const iron = tex(64, (x, n) => {
    x.fillStyle = '#3c3c44'; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 40; i++) { x.strokeStyle = rnd() < 0.5 ? 'rgba(20,20,24,0.8)' : 'rgba(140,140,150,0.6)'; x.beginPath(); const [a, b] = [rnd() * n, rnd() * n]; x.moveTo(a, b); x.lineTo(a + (rnd() - 0.5) * 18, b + (rnd() - 0.5) * 6); x.stroke(); }
    for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(120,50,20,${rnd() * 0.4})`; x.fillRect(rnd() * n, rnd() * n, 4, 4); } // 녹
  });
  const S = (map: THREE.Texture | null, color: number, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ map, color, roughness: rough, metalness: metal, flatShading: false });
  const mSkin = S(skin, 0xffffff), mLeather = S(leather, 0xffffff), mIron = S(iron, 0xffffff, 0.55, 0.6), mBrick = S(brick, 0xffffff, 0.95), mWood = S(null, 0x5a3a20);
  const mHot = new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff6a18, emissiveIntensity: 1.4 });
  const cyl = (r0: number, r1: number, h: number, m: Mat, x: number, y: number, z: number, p: THREE.Object3D, seg = 12) => mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m, x, y, z, p);
  const ball = (r: number, m: Mat, x: number, y: number, z: number, p: THREE.Object3D) => mesh(new THREE.SphereGeometry(r, 14, 10), m, x, y, z, p);
  const root = grp(g), hip = grp(root, 0, 2.6, 0);
  const footMat = new THREE.MeshStandardMaterial({ color: 0x2a2220, emissive: 0xff6a1a, emissiveIntensity: 0, roughness: 0.9 });
  // 다리: 굵은 허벅지·쇠 무릎받이·가죽 감은 정강이·징 박은 장화(장화가 쇳물에 굳으면 달아오른다)
  const legs = [-1, 1].map((s) => {
    const th = grp(hip, s * 1.15, 0, 0);
    cyl(0.78, 0.62, 1.45, mSkin, 0, -0.7, 0, th);
    const kn = grp(th, 0, -1.4, 0);
    ball(0.62, mIron, 0, 0, 0.12, kn).scale.set(1, 0.8, 1.1);
    cyl(0.62, 0.52, 1.25, mLeather, 0, -0.65, 0, kn);
    for (const y of [-0.35, -0.75]) mesh(new THREE.TorusGeometry(0.6, 0.06, 6, 16), mIron, 0, y, 0, kn).rotation.x = Math.PI / 2;
    const boot = mesh(new THREE.CapsuleGeometry(0.55, 0.9, 4, 10), footMat, 0, -1.15, 0.35, kn);
    boot.rotation.x = Math.PI / 2;
    boot.scale.set(1.2, 1, 0.75);
    return { th, kn };
  });
  // 몸통: 통처럼 불룩한 가슴(살갗), 가죽 앞치마·허리띠, 가슴에 박힌 화덕(쇠 아치 + 창살 + 안의 불)
  const torso = grp(hip);
  const prof = [[1.45, 0], [1.75, 0.5], [1.95, 1.4], [1.9, 2.3], [1.6, 3.0], [0.9, 3.35], [0.5, 3.4]].map(([r, y]) => new THREE.Vector2(r, y));
  mesh(new THREE.LatheGeometry(prof, 18), mSkin, 0, 0, 0, torso);
  const apron = mesh(new THREE.CylinderGeometry(1.98, 1.85, 2.2, 18, 1, true, -0.9, 1.8), new THREE.MeshStandardMaterial({ map: leather, side: THREE.DoubleSide, roughness: 0.9 }), 0, 0.9, 0, torso); // 앞만 두른 앞치마
  apron.rotation.y = 0;
  mesh(new THREE.TorusGeometry(1.8, 0.14, 8, 24), mLeather, 0, 0.35, 0, torso).rotation.x = Math.PI / 2; // 허리띠
  box(0.5, 0.42, 0.14, S(null, 0xc09040, 0.4, 0.8), 0, 0.35, 1.84, torso); // 버클
  const furnace = new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff7a1a, emissiveIntensity: 1 });
  box(1.25, 1.15, 0.3, furnace, 0, 1.9, 1.75, torso); // 화덕 안 불
  const arch = mesh(new THREE.TorusGeometry(0.72, 0.12, 8, 16, Math.PI), mIron, 0, 2.15, 1.92, torso); // 아치
  arch.scale.set(1, 0.9, 1);
  box(1.6, 0.18, 0.3, mIron, 0, 1.25, 1.92, torso); // 문턱
  for (let i = 0; i < 4; i++) cyl(0.05, 0.05, 1.05, mIron, -0.45 + i * 0.3, 1.85, 2.02, torso, 6); // 창살
  for (const s of [-1, 1]) box(0.25, 2.6, 0.12, mLeather, s * 0.95, 2.0, 1.55, torso).rotation.z = s * 0.25; // 멜빵
  // 머리: 그을린 얼굴, 짙은 눈썹뼈, 빛나는 눈, 덥수룩한 수염, 가죽 두건
  ball(0.72, mSkin, 0, 3.4, 0.85, torso).scale.set(1, 0.92, 0.95);
  box(1.0, 0.18, 0.3, mSkin, 0, 3.6, 1.48, torso);
  for (const s of [-1, 1]) ball(0.08, new THREE.MeshBasicMaterial({ color: 0xffa040 }), s * 0.25, 3.45, 1.52, torso);
  const beard = mesh(new THREE.ConeGeometry(0.62, 1.1, 10), S(null, 0x2a2420, 1), 0, 2.85, 1.25, torso);
  beard.rotation.x = Math.PI + 0.35;
  cyl(0.66, 0.74, 0.42, mLeather, 0, 3.92, 0.85, torso);
  spots(torso, 8, 1.75, 0.3, 3.0);
  // 등뼈가 된 굴뚝: 벽돌 마디 + 쇠테, 꼭대기 쇠 갓(연기·불티)
  const chim = grp(torso, 0, 2.6, -1.3);
  chim.rotation.x = -0.15;
  for (let i = 0; i < 9; i++) { const b = box(1.15, 0.55, 1.15, mBrick, (rnd() - 0.5) * 0.15, 0.3 + i * 0.56, 0, chim); b.rotation.y = (rnd() - 0.5) * 0.12; }
  for (const y of [1.4, 3.6]) box(1.25, 0.12, 1.25, mIron, 0, y, 0, chim);
  box(1.4, 0.3, 1.4, mIron, 0, 5.4, 0, chim);
  mesh(new THREE.ConeGeometry(1.0, 0.5, 4), mIron, 0, 5.85, 0, chim).rotation.y = Math.PI / 4;
  const chimTop = grp(chim, 0, 5.6, 0);
  const puffs = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), new THREE.MeshLambertMaterial({ color: 0x4a4550, transparent: true, opacity: 0.5 })); g.add(m); return { m, o: i / 7 }; });
  // 팔: 근육 위팔·쇠 어깨받이(리벳)·가죽 팔목받이
  const arm = (s: number) => {
    const sh = grp(torso, s * 2.1, 2.8, 0.2);
    const pad = mesh(new THREE.SphereGeometry(0.85, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mIron, 0, 0.05, 0, sh);
    pad.scale.set(1.1, 0.8, 1.1);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; ball(0.07, mIron, Math.sin(a) * 0.8, 0.05, Math.cos(a) * 0.8, sh); }
    cyl(0.55, 0.45, 1.9, mSkin, 0, -0.95, 0, sh);
    const el = grp(sh, 0, -1.9, 0);
    ball(0.46, mSkin, 0, 0, 0, el);
    cyl(0.48, 0.42, 1.8, mSkin, 0, -0.9, 0, el);
    cyl(0.52, 0.5, 0.8, mLeather, 0, -1.25, 0, el);
    return { sh, el };
  };
  const L = arm(-1), R = arm(1);
  // 왼팔은 모루째: 받침·허리·윗면·뿔, 팔뚝을 감은 사슬
  box(0.9, 0.5, 1.2, mIron, 0, -1.85, 0.2, L.el);
  box(0.6, 0.45, 0.9, mIron, 0, -2.25, 0.2, L.el);
  box(1.15, 0.45, 2.1, mIron, 0, -2.6, 0.35, L.el);
  mesh(new THREE.ConeGeometry(0.36, 1.3, 10), mIron, 0, -2.6, 2.05, L.el).rotation.x = Math.PI / 2;
  for (let k = 0; k < 4; k++) mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 10), mIron, (k % 2 ? 0.1 : -0.1), -0.6 - k * 0.28, 0.48, L.el).rotation.y = k % 2 ? Math.PI / 2 : 0;
  // 오른손 망치: 주먹, 나무 자루, 쇠테 두른 원통 머리(내리치는 면이 달아올랐다)
  ball(0.45, mSkin, 0, -1.9, 0.2, R.el);
  cyl(0.12, 0.12, 2.6, mWood, 0, -1.9, 1.2, R.el, 8).rotation.x = Math.PI / 2;
  const head = grp(R.el, 0, -1.9, 2.5);
  cyl(0.55, 0.55, 1.2, mIron, 0, 0, 0, head, 14).rotation.z = Math.PI / 2;
  for (const x of [-0.45, 0.45]) mesh(new THREE.TorusGeometry(0.56, 0.06, 6, 16), mIron, x, 0, 0, head).rotation.y = Math.PI / 2;
  mesh(new THREE.CircleGeometry(0.5, 14), mHot, 0.61, 0, 0, head).rotation.y = Math.PI / 2;
  // 화덕 불빛: 둘레 바닥을 비춘다(일렁임은 pose)
  const glow = new THREE.PointLight(0xff7a2a, 22, 9, 1.4);
  glow.position.set(0, 1.9, 2.6);
  torso.add(glow);
  const plates: PlateUse[] = [{ p: plate(L.el, 0, -1.0, 0.5), at: 8.45, hits: steps(5.6, 8.4, 0.4) }, { p: plate(torso, 0, 1.9, 2.05, 1.15), at: 19.85, hits: steps(17.0, 19.8, 0.4) }, { p: plate(torso, 1.5, 2.3, -1.2) }, { p: plate(torso, -1.9, 3.3, 0.4, 0.8) }];
  // 예고선: 모루 내려치기(앞으로 긴 띠), 망치 휘두르기(부채꼴)
  const warn1 = flat(2.4, 8, glowMat(0xff3010, 0.5), -2.1, 8.2, g);
  const sweep = new THREE.Mesh(new THREE.RingGeometry(1.5, 7.2, 40, 1, -0.3, 2.6), glowMat(0xff3010, 0.4));
  sweep.rotation.x = -Math.PI / 2;
  sweep.position.y = 0.04;
  g.add(sweep);
  // 쇳물 줄: 바닥을 따라 뻗고, 식으며 붉은 → 검은빛
  const lineSet = (ox: number, oz: number, angs: number[]) => { const mat = new THREE.MeshBasicMaterial({ color: 0xff8a2a }); const strips = angs.map((a) => { const s = grp(g, ox, 0.05, oz); s.rotation.y = a; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1), mat); m.rotation.x = -Math.PI / 2; m.position.z = 0.5; s.add(m); return s; }); return { mat, strips }; };
  const set1 = lineSet(-2.1, 4.4, [-0.4, 0, 0.4]), set2 = lineSet(2.1, 4.4, [-1.25, -0.75, -0.25]);
  const moltenAt = (set: ReturnType<typeof lineSet>, t0: number, t: number) => { const a = t - t0; set.strips.forEach((s) => { s.visible = a > 0; s.scale.z = 9 * clamp(a / 0.6) + 0.001; }); const c = clamp(a / 6); set.mat.color.setRGB(lerp(1, 0.25, c), lerp(0.55, 0.06, c), lerp(0.16, 0.04, c)); };
  const w = new THREE.Vector3();
  return {
    g, LOOP: 24, plates, zoom: 0.46, preview: [warn1, sweep, ...set1.strips, ...set2.strips], root, furnace, anvil: L.el, hammer: R.el,
    pose(t) {
      const slump = span(t, 15.6, 16.6) * (1 - span(t, 20.4, 21.4));
      root.position.z = keys([[0, 0], [13.8, 0], [15.4, 5.2], [21.6, 5.2], [24, 0]], t);
      const walking = (t > 13.8 && t < 15.4) || t > 21.6, ph = Math.sin(t * Math.PI * 2);
      hip.position.y = lerp(2.6, 1.9, slump) + (walking ? Math.abs(ph) * 0.15 : 0);
      legs.forEach((l, i) => { const s = i ? -1 : 1; l.th.rotation.x = (walking ? s * ph * 0.35 : 0) - slump * 0.6; l.kn.rotation.x = slump * 0.9; });
      const jerk = t > 15.6 && t < 20.4 ? Math.sin(t * 9) * 0.05 : 0;
      torso.rotation.x = lerp(0.15, 0.95, slump) + keys([[4.2, 0], [4.6, 0.3], [8.8, 0.3], [9.4, 0]], t) + jerk;
      torso.rotation.y = keys([[9.4, 0], [10.1, 0.7], [10.6, -1.0], [11.4, 0]], t);
      L.sh.rotation.x = keys([[2.6, -0.2], [4.2, -2.7], [4.6, -1.0], [8.8, -1.0], [9.4, -0.2]], t) - slump * 0.6;
      L.sh.rotation.z = -0.15;
      R.sh.rotation.x = keys([[11.8, -0.2], [12.7, -2.6], [13.0, -1.0], [13.8, -0.2]], t) - slump * 0.6;
      R.sh.rotation.z = keys([[9.4, 0.15], [10.1, 1.3], [10.9, 1.3], [11.4, 0.15]], t);
      L.el.rotation.x = -0.25;
      R.el.rotation.x = -0.25;
      furnace.emissiveIntensity = 0.7 + Math.sin(t * 2.2) * 0.3 + (t >= 19.85 ? 0.8 : 0);
      glow.intensity = 18 + Math.sin(t * 7.3) * 4 + Math.sin(t * 13.1) * 3; // 화덕 불빛 일렁임
      warn1.visible = t > 2.8 && t < 4.6;
      warn1.material.opacity = 0.25 + 0.25 * Math.abs(Math.sin(t * 8));
      sweep.visible = t > 9.3 && t < 10.3;
      sweep.material.opacity = 0.2 + 0.25 * Math.abs(Math.sin(t * 8));
      moltenAt(set1, 4.6, t);
      moltenAt(set2, 13.0, t);
      footMat.emissiveIntensity = t > 15.3 && t < 20.4 ? lerp(1, 0.15, span(t, 15.4, 18)) : 0;
      if (once(t, 4.6) || once(t, 13.0)) rumble(0.12);
      if (walking && Math.abs(ph) < 0.08) rumble(0.05);
      if (once(t, 20.4)) rumble(0.08);
      g.worldToLocal(chimTop.getWorldPosition(w));
      puffs.forEach((p) => { const a = (t * 0.25 + p.o) % 1; p.m.position.set(w.x + a * 2, w.y + a * 4, w.z - a * 1.5); p.m.scale.setScalar(0.5 + a * 1.6); p.m.material.opacity = 0.5 * (1 - a); });
    },
  };
}

// ======================= 종지기 (12m) =======================
function bellRinger(): Boss {
  const g = new THREE.Group();
  const RINGS = [{ t: 4.6, big: 0 }, { t: 6.4, big: 0 }, { t: 8.8, big: 1 }];
  const SHIN = steps(12.4, 14.65, 0.45), BELLH = steps(18.2, 20.6, 0.4);
  const root = grp(g), hip = grp(root, 0, 5.2, 0);
  const legs = [-1, 1].map((s) => { const th = grp(hip, s * 1.3, 0, 0); box(1.15, 2.6, 1.15, 0x4a3b33, 0, -1.3, 0, th); const kn = grp(th, 0, -2.6, 0); box(1.0, 2.4, 1.0, 0x6b5a4c, 0, -1.2, 0, kn); box(1.3, 0.5, 2.0, 0x2e2622, 0, -2.4, 0.35, kn); return { th, kn }; });
  const torso = grp(hip);
  mesh(new THREE.CylinderGeometry(1.35, 1.8, 3.4, 7), 0x4a3b33, 0, 1.7, 0, torso);
  spots(torso, 9, 1.55, 0.4, 3.2);
  for (let i = 0; i < 6; i++) { const b = box(1.9 - i * 0.12, 1.1, 1.5, i % 2 ? 0x8a8070 : 0x978c7a, (rnd() - 0.5) * 0.3, 1.4 + i * 1.08, -1.25, torso); b.rotation.set((rnd() - 0.5) * 0.15, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.15); } // 짊어진 종탑 돌
  for (const s of [-1, 1]) box(0.25, 2.2, 0.25, 0x3a2a1c, s * 0.75, 8.6, -1.25, torso);
  mesh(new THREE.ConeGeometry(1.3, 1.8, 4), 0x33262a, 0, 10.4, -1.25, torso).rotation.y = Math.PI / 4;
  for (const s of [-1, 1]) box(0.3, 2.6, 0.3, 0x3a2a1c, s * 1.45, 4.5, 0.2, torso); // 종 틀
  box(3.3, 0.35, 0.4, 0x3a2a1c, 0, 5.75, 0.2, torso);
  const bellPivot = grp(torso, 0, 5.6, 0.2); // 머리 자리의 종
  const prof = [[0.25, 0], [0.55, -0.05], [0.8, -0.3], [0.85, -0.9], [1.0, -1.5], [1.3, -2.05], [1.38, -2.2], [1.15, -2.18], [0.9, -1.6], [0.7, -0.4]].map(([r, y]) => new THREE.Vector2(r, y));
  const bellMat = new THREE.MeshLambertMaterial({ color: 0xa8803a, emissive: 0x3a2a10, emissiveIntensity: 0.4, flatShading: true, side: THREE.DoubleSide });
  const bell = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), bellMat);
  bellPivot.add(bell);
  mesh(new THREE.TorusGeometry(1.08, 0.1, 4, 14), M(0x141016, 0xe0402a, 0.25), 0, -1.6, 0, bellPivot).rotation.x = Math.PI / 2;
  const arms = [-1, 1].map((s) => { const sh = grp(torso, s * 1.95, 3.0, 0.2); box(0.85, 2.3, 0.85, 0x4a3b33, 0, -1.15, 0, sh); const el = grp(sh, 0, -2.3, 0); box(0.7, 2.2, 0.7, 0x6b5a4c, 0, -1.1, 0, el); box(1.2, 0.5, 1.4, 0x5a4a3e, 0, -2.4, 0.2, el); return { sh, el, s }; });
  const bp = plate(bellPivot, 0, -1.25, 1.12, 1.2);
  bp.g.rotation.x = -0.3;
  bp.hr.copy(bp.g.rotation);
  const plates: PlateUse[] = [{ p: plate(legs[0].kn, 0, -1.1, 0.55), at: 15.0, hits: SHIN }, { p: bp, at: 21.0, hits: BELLH }, { p: plate(legs[1].kn, 0, -1.2, 0.55) }, { p: plate(torso, 1.55, 3.4, 0.6, 0.9) }];
  // 울림 고리: 땅을 타고 퍼지는 빛 벽. 셋째는 붉고 높다(성당 문까지 닿는다)
  const rings = RINGS.map((r) => { const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, r.big ? 1.6 : 0.7, 96, 1, true), new THREE.MeshBasicMaterial({ color: r.big ? 0xff4a24 : 0xe8c070, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); wall.position.y = r.big ? 0.8 : 0.35; const rg = grp(g); rg.add(wall); return { ...r, rg, wall }; });
  const kneel = (t: number) => (t < 21.6 ? span(t, 15.2, 16.6) : 1 - span(t, 21.8, 23.6));
  return {
    g, LOOP: 25, plates, zoom: 0.43,
    pose(t) {
      const k = kneel(t);
      root.position.z = lerp(-3.5, 0, ease(t / 4));
      const step = t < 4 ? Math.sin(t * Math.PI) : 0;
      let jerk = 0, swing = 0;
      for (const r of RINGS) { const a = t - r.t; if (a > -0.4 && a < 0) jerk += (a + 0.4) * 0.4; if (a >= 0 && a < 3) { jerk += 0.16 * Math.exp(-a * 4); swing += (r.big ? 0.55 : 0.35) * Math.exp(-a * 1.4) * Math.sin(a * 7); } }
      for (const h of BELLH) { const a = t - h; if (a >= 0 && a < 1.2) swing += 0.06 * Math.exp(-a * 3) * Math.sin(a * 20); }
      const hipH = lerp(5.2, 2.2, k), a = Math.acos(clamp((hipH - 0.3) / 2.6, -1, 1));
      hip.position.y = hipH + (t < 4 ? Math.abs(step) * 0.25 : 0);
      legs.forEach((l, i) => { const s = i ? -1 : 1; l.th.rotation.x = -a + s * step * 0.3; l.kn.rotation.x = (k * Math.PI) / 2 + a + Math.max(0, s * step) * 0.4; });
      const lean = lerp(0.3, 1.3, k) + jerk;
      torso.rotation.x = lean;
      bellPivot.rotation.set(-lean, 0, swing);
      arms.forEach((m) => { m.sh.rotation.x = -lean + 0.15 - k * 0.6 - jerk * 1.5; m.sh.rotation.z = m.s * 0.12; m.el.rotation.x = -0.3 - k * 0.5; });
      if (t < 4 && Math.abs(Math.sin(t * Math.PI)) < 0.05) rumble(0.07);
      for (const r of RINGS) if (once(t, r.t)) rumble(r.big ? 0.12 : 0.06);
      if (once(t, 16.4)) rumble(0.1);
      for (const r of rings) { const age = t - r.t; r.rg.visible = age > 0 && age < 4.2; if (!r.rg.visible) continue; const rad = 1 + age * 6; r.rg.position.set(0, 0, root.position.z); r.rg.scale.set(rad, 1, rad); r.wall.material.opacity = 0.75 * (1 - age / 4.2); }
      bellMat.emissiveIntensity = 0.4 + (BELLH.some((h) => t - h >= 0 && t - h < 0.12) ? 0.8 : 0);
    },
  };
}

// ======================= 근위대장 (7.3m) =======================
function guardCaptain(): Boss {
  const g = new THREE.Group();
  const Yc = Math.atan2(0.6, -3.2), E = [Math.sin(Yc) * 9, Math.cos(Yc) * 9];
  const root = grp(g), body = grp(root), hip = grp(body, 0, 3.0, 0);
  const steel = 0x7a8090;
  const legs = [-1, 1].map((s) => { const th = grp(hip, s * 0.75, 0, 0); box(1.0, 1.6, 1.0, steel, 0, -0.8, 0, th); const kn = grp(th, 0, -1.6, 0); box(0.95, 1.4, 0.95, steel, 0, -0.7, 0, kn); box(1.1, 0.3, 1.6, 0x4a4e58, 0, -1.3, 0.25, kn); return { th, kn }; });
  const torso = grp(hip);
  box(2.4, 2.6, 1.5, steel, 0, 1.3, 0, torso);
  box(1.6, 1.8, 0.1, 0x5a1e1e, 0, 0.3, 0.78, torso); // 근위대 겉옷
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.8, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), steel, s * 1.5, 2.45, 0, torso).scale.set(1.1, 0.8, 1.1);
  box(0.9, 1.0, 0.95, 0x6a707e, 0, 3.15, 0.05, torso); // 투구
  box(0.7, 0.1, 0.1, 0x101014, 0, 3.25, 0.53, torso);
  box(0.15, 0.7, 1.0, 0x8a2020, 0, 3.95, -0.1, torso); // 투구 깃
  spots(torso, 6, 1.1, 0.2, 2.4);
  const shG = grp(torso, -0.6, 0.6, 1.3); // 성벽 조각 방패
  box(3.6, 4.4, 0.6, 0x7d7466, 0, 0, 0.3, shG);
  for (let i = 0; i < 3; i++) box(0.8, 0.6, 0.6, 0x7d7466, -1.2 + i * 1.2, 2.5, 0.3, shG);
  for (let i = 0; i < 5; i++) mesh(new THREE.IcosahedronGeometry(0.3 + rnd() * 0.3, 0), M(0x141016, 0xe0402a, 0.12), (rnd() - 0.5) * 3, (rnd() - 0.5) * 3.6, 0.62, shG).scale.z = 0.4;
  const spear = grp(torso, 1.7, 1.2, 0.4);
  mesh(new THREE.CylinderGeometry(0.12, 0.12, 8, 6), 0x5a3a20, 0, 2, 0, spear);
  mesh(new THREE.ConeGeometry(0.3, 1.2, 4), 0xb8bcc8, 0, 6.6, 0, spear);
  box(0.05, 1.6, 1.2, 0x6a1a1a, 0, 4.8, 0.6, spear);
  const kneeL = plate(legs[0].kn, 0, -0.45, -0.55), kneeR = plate(legs[1].kn, 0, -0.45, -0.55); // 오금 판(뒤쪽)
  for (const k of [kneeL, kneeR]) { k.g.rotation.y = Math.PI; k.hr.copy(k.g.rotation); }
  const KL = steps(7.6, 10.4, 0.4), KR = steps(16.2, 19.0, 0.4);
  const plates: PlateUse[] = [{ p: kneeL, at: 10.6, hits: KL }, { p: kneeR, at: 19.2, hits: KR }, { p: plate(torso, 0, 3.2, 0.6, 0.7) }, { p: plate(shG, 1.0, 0.6, 0.7) }];
  // 근위병 여섯: 오금 판에서 나온 검은 실로 대장의 허리에 묶여 있다
  const threadMat = new THREE.LineBasicMaterial({ color: 0xe0402a, transparent: true, opacity: 0.7 });
  const guards = Array.from({ length: 6 }, (_, i) => {
    const gg = grp(g, -3.75 + i * 1.5, 0, 3.2), inner = grp(gg);
    box(0.22, 0.9, 0.25, 0x3a3e48, -0.15, 0.45, 0, inner); box(0.22, 0.9, 0.25, 0x3a3e48, 0.15, 0.45, 0, inner);
    box(0.7, 0.9, 0.5, 0x555a66, 0, 1.35, 0, inner); box(0.42, 0.42, 0.42, 0x4a4e58, 0, 2.02, 0, inner);
    box(0.95, 1.5, 0.12, 0x6a5a48, 0, 1.15, 0.38, inner);
    mesh(new THREE.IcosahedronGeometry(0.18, 0), M(0x141016, 0xe0402a, 0.2), 0.2, 1.4, 0.26, inner);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), threadMat);
    g.add(line);
    return { inner, line };
  });
  const lane = grp(g);
  lane.rotation.y = Yc;
  const laneM = flat(3.6, 10, glowMat(0xff3010, 0.45), 0, 5, lane); // 돌진 예고 길
  const w = new THREE.Vector3(), hw = new THREE.Vector3();
  const pos = (l: THREE.Line, a: V3, b: V3) => { const p = l.geometry.attributes.position as THREE.BufferAttribute; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true; };
  return {
    g, LOOP: 24, plates, zoom: 0.44,
    pose(t) {
      root.position.set(keys([[13.4, 0], [14.2, E[0]], [20.6, E[0]], [23.6, 0]], t), 0, keys([[13.4, 0], [14.2, E[1]], [20.6, E[1]], [23.6, 0]], t));
      root.rotation.y = keys([[3.2, 0], [10.6, 0.8], [12.0, Yc], [20.6, Yc], [23.6, 0]], t);
      const charging = t > 13.4 && t < 14.2, turning = (t > 3.2 && t < 12) || (t > 20.6 && t < 23.6);
      body.rotation.x = charging ? 0.3 : t > 14.2 && t < 20.4 ? 0.15 + Math.sin(t * 3) * 0.03 : 0;
      const ph = Math.sin(t * Math.PI * (charging ? 5 : 1.5));
      legs.forEach((l, i) => { const s = i ? -1 : 1; l.th.rotation.x = charging || turning ? s * ph * (charging ? 0.5 : 0.15) : 0; });
      if (once(t, 14.2)) rumble(0.15);
      if (once(t, 11.0)) rumble(0.08);
      const fall = span(t, 10.7, 11.6) * (1 - span(t, 22.6, 23.8));
      guards.forEach((gd, i) => {
        gd.inner.rotation.x = fall * (i % 2 ? 1.4 : 1.5);
        gd.inner.position.y = -fall * 0.25;
        gd.line.visible = fall < 0.05;
        if (gd.line.visible) pos(gd.line, g.worldToLocal(gd.inner.localToWorld(hw.set(0, 1.4, 0))), g.worldToLocal(hip.getWorldPosition(w)));
      });
      lane.visible = t > 12.4 && t < 13.4;
      laneM.material.opacity = 0.25 + 0.25 * Math.abs(Math.sin(t * 8));
    },
  };
}

// ======================= 국왕 (15m) =======================
// 국왕(kingmodel.ts): 상반신으로 기며 붉은 망토를 끄는 검은 생물, 채찍 같은 긴 팔, 불꽃놀이 마법(사용자 2026-12-02). 모형은 실제 크기(1 = 1m)
function king(): Boss {
  const g = new THREE.Group();
  const k = makeKingRig();
  g.add(k.g);
  let last = 0;
  return {
    g, LOOP: KING_LOOP, plates: [], zoom: 0.75, size: 1 / RAID_SCALE,
    pose(t) {
      const dt = t >= last ? t - last : t;
      last = t;
      const z = previewCrawl(t);
      k.cape.sway = Math.sin(t * 0.9) * 0.25;
      k.cape.len = 6.5 + Math.max(0, z - k.g.position.z) / Math.max(dt, 1e-3) * 0.15; // 앞으로 끌려가면 자락이 길어진다
      k.g.position.z = z;
      previewPose(k, t, t, {
        slam: (x, z) => { shockwave(x, z, 6, 0xff5030); burst(x, 0.3, z, 40, 6, [0xff3018, 0x401010, 0xffa040]); rumble(0.2); },
        targets: () => [[-3.5, 7], [3, 8.5], [0, 10], [-2, 12.5], [3.5, 12]].map(([x, z]) => k.g.localToWorld(new THREE.Vector3(x, 0, z))),
      });
    },
  };
}

const MAKE: Record<RaidKind, () => Boss> = { smith, bell: bellRinger, guard: guardCaptain, king };

// ---- 미리보기: 한 번에 하나, 주인공 뒤(카메라 반대쪽 대각선)에 세우고 시안의 공략 순서를 되풀이한다 ----
let cur: { kind: RaidKind; b: Boss; t: number } | null = null;
export const raidShown = () => cur?.kind ?? null;
// 카메라: 보스가 있으면 줌, 없으면 null
export const raidView = () => (cur ? { zoom: Math.min(1, cur.b.zoom / (RAID_SCALE * (cur.b.size ?? 1))) } : forgeZoom() !== null ? { zoom: forgeZoom()!, cut: true } : null); // 미리보기만 멀리 뺀다(실전 대장장이는 사람 크기라 평소 카메라)
export function showRaid(kind: RaidKind | null, x = 0, z = 0) {
  if (cur) raidGroup.remove(cur.b.g);
  cur = null;
  if (!kind) return;
  const b = MAKE[kind]();
  b.g.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.castShadow = o.receiveShadow = true; });
  const yaw = Math.PI / 4; // 앞(+z)이 카메라 쪽(render.ts CAM_OFFSET 방위 45°)
  b.g.rotation.y = yaw;
  const k = RAID_SCALE * (b.size ?? 1);
  b.g.scale.setScalar(k);
  b.g.position.set(x - Math.sin(yaw) * 7 * k, 0, z - Math.cos(yaw) * 7 * k);
  raidGroup.add(b.g);
  cur = { kind, b, t: 0 };
}

export function raidFx(dt: number) {
  if (!cur) return;
  const { b } = cur;
  if ((cur.t += dt) >= b.LOOP) {
    cur.t = 0;
    for (const e of b.plates) if (e.p.off) { e.p.home.add(e.p.g); e.p.g.position.copy(e.p.hp); e.p.g.rotation.copy(e.p.hr); e.p.off = false; }
  }
  const t = cur.t;
  b.pose(t);
  // 판: 맞을수록 붉게 달아오르고, 깨지는 순간 몸에서 떨어져 구른다
  for (const e of b.plates) {
    const p = e.p, hits = e.hits ?? [];
    const n = hits.filter((h) => t >= h).length, flash = hits.some((h) => t - h >= 0 && t - h < 0.12);
    p.mat.emissiveIntensity = 0.15 + n * 0.1 + (flash ? 0.8 : 0);
    p.glow.opacity = Math.min(1, 0.4 + n * 0.08);
    if (e.at === undefined || t < e.at) continue;
    if (!p.off) { b.g.attach(p.g); p.off = true; p.v.set((rnd() - 0.5) * 3, 4, 3); p.spin.set(rnd() * 6, rnd() * 6, rnd() * 6); rumble(0.08); }
    if (t - e.at > 1.5 || p.g.position.y <= 0.25) p.g.position.y = 0.25;
    else { p.v.y -= 14 * dt; p.g.position.addScaledVector(p.v, dt); p.g.rotation.x += p.spin.x * dt; p.g.rotation.y += p.spin.y * dt; }
  }
}

// ======================= 실전: sim의 레이드 보스를 따라 그린다 =======================
// 대장장이(sim/blacksmith.ts)는 사람 크기 덩치 스프라이트다(사용자 2026-12-01: 거인은 칠 곳이 안 보이고 타격감이 없다 — 국왕만 거인으로).
// 판자는 sprites.ts가 만들고(맞으면 하얗게 번쩍·밀림), 여기서는 단계마다 시트·동작·프레임을 고르고(기술 시트 raid_smith_skill), 예고·불티·담금질 김을 그린다.
// 몸은 늘 달아올라 주황으로 일렁인다(달구지 않은 칼은 튕긴다). 불덩이·쇳물·젖음·달군 칼은 아래 forgeLive가 그린다.
type Live = { id: number; phase: string; pt: number; clock: number; seen: number };
let live: Live | null = null;
type Sheet = { info: SheetInfo; tex: THREE.Texture; geo: THREE.BufferGeometry };
let sheets: { main: Sheet; skill: Sheet } | null = null;
void Promise.all([loadSheet(smithUrl), loadSheet(smithSkillUrl)]).then(([a, b]) => {
  sheets = { main: { info: smithInfo as SheetInfo, tex: a, geo: cardGeometry(smithInfo as SheetInfo) }, skill: { info: smithSkillInfo as SheetInfo, tex: b, geo: cardGeometry(smithSkillInfo as SheetInfo) } };
});
// 판자에 시트 한 칸을 건다(필요하면 시트를 바꿔 끼운다). k = 동작 진행도(0~1)
function show(s: Sprite, sh: Sheet, clip: string, k: number, facing: number) {
  if (s.mesh.geometry !== sh.geo) s.mesh.geometry = sh.geo;
  if (s.mat.map?.source !== sh.tex.source) {
    s.mat.map = sh.tex.clone();
    s.mat.map.repeat.set(1 / sh.info.cols, 1 / sh.info.rows);
    s.mat.needsUpdate = true;
  }
  const c = sh.info.anims[clip];
  const f = Math.min(c.frames - 1, Math.floor(clamp(k, 0, 0.999) * c.frames));
  s.mat.map!.offset.set(f / sh.info.cols, 1 - (c.row + dirIndex(facing) + 1) / sh.info.rows);
}
const fx = new THREE.Group(); // 예고·쇳물 줄·불티·충격파(월드 좌표)
raidGroup.add(fx, kingFx);
// 예고: 모루 띠(왼팔 앞쪽), 망치 부채꼴
const warnStrip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat(0xff3010, 0.45));
warnStrip.rotation.x = -Math.PI / 2;
const warnFan = new THREE.Mesh(new THREE.RingGeometry(1, 2, 40, 1, 0, 1), glowMat(0xff3010, 0.4));
warnFan.rotation.x = -Math.PI / 2;
fx.add(warnStrip, warnFan);
const OPEN = new THREE.Color(1.8, 0.7, 0.25), COLD = new THREE.Color(0.5, 0.62, 0.85); // 달아오른 몸, 식은 몸(푸른 쇳빛)
let embersT = 0; // 화덕 불씨

// 바닥의 부채꼴: 눕힌(x −90°) 원판의 각 θ는 바닥 방향 (cos θ, −sin θ). 앞(sin f, cos f)은 θ = f − 90° → 그 둘레 ±half
function setFan(x: number, z: number, facing: number, r0: number, r1: number, half: number) {
  warnFan.geometry.dispose();
  warnFan.geometry = new THREE.RingGeometry(r0, r1, 40, 1, facing - Math.PI / 2 - half, half * 2);
  warnFan.position.set(x, 0.05, z);
}
const at = (x: number, z: number, f: number, fwd: number, side: number): [number, number] => [x + Math.sin(f) * fwd + Math.cos(f) * side, z + Math.cos(f) * fwd - Math.sin(f) * side];

export function raidLive(world: World, dt: number, sp: Sprite | null) {
  const e = world.entities.find((x) => x.skin === 'raid_smith');
  const s = smithState(world);
  forgeLive(world, dt);
  if (e && sp && cutT !== null && cutT < CUT.out) sp.mesh.visible = false; // 화덕이 터지는 동안 대장장이는 아직 불길 속
  if (!e || !s || !sp) {
    live = null;
    warnStrip.visible = warnFan.visible = false;
    return;
  }
  if (!live || live.id !== e.id) live = { id: e.id, phase: '', pt: 0, clock: 0, seen: 0 };
  const L = live;
  L.clock += dt;
  const dead = e.state === 'dead';
  const phase = dead ? 'dead' : e.stunT > 0 ? 'stagger' : s.phase === 'idle' && e.state === 'move' ? 'walk' : s.phase;
  if (phase !== L.phase) [L.phase, L.pt] = [phase, 0];
  L.pt += dt;
  // 그림: 단계 → (시트, 동작, 진행도)
  if (sheets) {
    const { main, skill } = sheets;
    const k = (dur: number) => L.pt / dur;
    const loop = (clip: string) => (L.clock / (main.info.anims[clip].ms / 1000)) % 1;
    const stuck = SMITH.slam.stuck + SMITH.slam.pull;
    if (phase === 'slamWind') show(sp, skill, 'slam', k(SMITH.slam.wind), e.facing);
    else if (phase === 'slamStuck') show(sp, skill, 'stuck', (L.pt / stuck) * 0.999, e.facing);
    else if (phase === 'slamPull') show(sp, skill, 'stuck', (SMITH.slam.stuck + L.pt) / stuck, e.facing);
    else if (phase === 'sweepWind') show(sp, main, 'attack', k(SMITH.sweep.wind) * 0.35, e.facing);
    else if (phase === 'sweepSwing') show(sp, main, 'attack', 0.35 + k(SMITH.sweep.swing) * 0.25, e.facing);
    else if (phase === 'sweepRec') show(sp, main, 'attack', 0.6 + k(SMITH.sweep.rec) * 0.4, e.facing);
    else if (phase === 'pourWind') show(sp, skill, 'slam', k(SMITH.pour.wind) * 0.45, e.facing); // 도가니를 머리 위로 치켜든다
    else if (phase === 'pour') show(sp, skill, 'slam', 0.45 + k(0.35) * 0.55, e.facing); // 쏟아붓는다
    else if (phase === 'stagger') show(sp, main, 'hit', Math.min(0.999, k(1.2)), e.facing);
    else if (phase === 'dead') show(sp, main, 'die', k(1.6), e.facing);
    else if (phase === 'walk') show(sp, main, 'move', loop('move'), e.facing);
    else show(sp, main, 'stance', loop('stance'), e.facing);
  }
  // 몸빛: 늘 달아올라 주황으로 일렁인다
  if (!dead) sp.mat.color.lerp(OPEN, 0.55 + 0.15 * Math.sin(L.clock * 5));
  // sim 사건: 내려치기 충격파·불티, 휘두르기 불티, 고꾸라짐 쇳물 튐
  for (; L.seen < s.events.length; L.seen++) {
    const ev = s.events[L.seen];
    if (ev === 'slam') {
      const [x, z] = at(e.x, e.z, e.facing, SMITH.slam.from, SMITH.slam.side);
      shockwave(x, z, 3);
      shockwave(x, z, 1.8, 0xffe0a0);
      burst(x, 0.2, z, 30, 4, [0xffa030, 0xffd070, 0xff5020]);
      rumble(0.18);
    } else if (ev === 'swing') {
      const [x, z] = at(e.x, e.z, e.facing, 1.3, 0.2);
      burst(x, 0.6, z, 20, 4, [0xffd070, 0xffffff], 6, 0.2);
      rumble(0.06);
    } else if (ev === 'pour') {
      const [x, z] = s.pourAt;
      shockwave(x, z, SMITH.pour.r, 0xff6020, 0.8);
      shockwave(x, z, SMITH.pour.r * 0.6, 0xffc060, 0.6);
      burst(x, 2.4, z, 60, 6, [0xff6a10, 0xffa030, 0xffe080], 9, 0.8);
      glowAt(x, z, 0xff6020, 9, 1.2, 14);
      rumble(0.4);
    }
  }
  // 예고
  warnStrip.visible = phase === 'slamWind';
  if (warnStrip.visible) {
    const [x, z] = at(e.x, e.z, e.facing, (SMITH.slam.from + SMITH.slam.to) / 2, SMITH.slam.side);
    warnStrip.scale.set(SMITH.slam.half * 2, SMITH.slam.to - SMITH.slam.from, 1);
    warnStrip.position.set(x, 0.05, z);
    warnStrip.rotation.z = e.facing; // 눕힌 판의 z 회전 = 바닥에서의 방향
    warnStrip.material.opacity = 0.2 + 0.35 * clamp(L.pt / SMITH.slam.wind) + 0.1 * Math.sin(L.clock * 16);
  }
  warnFan.visible = phase === 'sweepWind';
  if (warnFan.visible) {
    setFan(e.x, e.z, e.facing, SMITH.sweep.r0, SMITH.sweep.r1, SMITH.sweep.half);
    warnFan.material.opacity = 0.2 + 0.35 * clamp(L.pt / SMITH.sweep.wind) + 0.1 * Math.sin(L.clock * 16);
  }
  // 화덕 불씨(달아올라 있는 동안 가슴에서 피어오른다)
  if (!dead && (embersT -= dt) <= 0) {
    embersT = 0.15;
    const [x, z] = at(e.x, e.z, e.facing, 0.55, 0);
    burst(x, 1.3, z, 1, 0.6, [0xff8a2a, 0xffc060], -1.2, 1.5);
  }
}

// ======================= 대장장이: 화덕 불덩이·폭발 연출·쇳물·젖음·달군 칼(sim/blacksmith.ts, 설계 2026-12-12-smith-rework 1~4절) =======================
// 웨이브 2가 열리면 남쪽 골목 화덕이 터지고(main.ts가 cutT를 넘긴다), 덩이 셋(모루·화덕 벽돌·석탄)이 포물선으로 날아와 광장의 불덩이 칸(EMBERS)에 비스듬히 박힌다.
// 박힌 덩이는 계속 타며 둘레를 비춘다. 그 곁에 서 있으면 칼이 달궈진다(고리가 차오른다) — 글로 설명하지 않고 모습으로 보여 준다(사용자 2026-12-12)
export const CUT = { glow: 0.8, fly: 1.0, gap: 0.15, dur: 1.3, out: 3.0, end: 3.4, peak: [7, 6.2, 7.8] }; // 화덕이 달아오름 → 터짐 → 날기 시작(덩이마다 gap씩 늦게) → 대장장이가 걸어 나옴 → 이름 카드로
let cutT: number | null = null;
export const FORGE_FIRE: [number, number] = [FORGE_MOUTH[0] + 5, FORGE_MOUTH[1]]; // 터지는 화덕: 대장간 건물 한가운데(지붕을 뚫고 덩이가 솟는다). FORGE_MOUTH는 문 앞 땅
const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glowMat(0xff7a20, 0.9)); // 터질 때 부풀어 오르는 불덩이
ball.material.blending = THREE.AdditiveBlending;
ball.visible = false;
export const setForgeCut = (t: number | null) => (cutT = t);
export const landAt = (i: number) => CUT.fly + CUT.gap * i + CUT.dur; // 덩이 i가 땅에 닿는 연출 시각
let cutZoom = 1;
export const forgeZoom = () => (cutZoom < 0.999 ? cutZoom : null); // 덩이가 나는 동안 카메라를 조금 뺀다(대장간과 광장을 함께)

type Chunk = { g: THREE.Group; mats: THREE.MeshLambertMaterial[]; light: THREE.PointLight; pool: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>; tilt: THREE.Euler; spin: THREE.Vector3; fireT: number };
const hot = (c: number, e = 0x6a1606) => new THREE.MeshLambertMaterial({ color: c, emissive: e, emissiveIntensity: 0.8, flatShading: true }); // 검붉은 속불(덩이 모양이 보이게 — 밝은 주황은 달아오른 면만)
function chunk(kind: 'anvil' | 'brick' | 'coal'): Chunk {
  const g = new THREE.Group();
  const mats: THREE.MeshLambertMaterial[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.MeshLambertMaterial, x: number, y: number, z: number, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    g.add(m);
    if (!mats.includes(mat)) mats.push(mat);
  };
  if (kind === 'anvil') {
    // 모루: 넓은 발 → 잘록한 허리 → 넓은 머리 + 뿔. 검은 쇠가 달아올라 모서리부터 붉다
    const iron = hot(0x5a565e);
    add(new THREE.BoxGeometry(0.95, 0.22, 0.62), iron, 0, 0.11, 0);
    add(new THREE.BoxGeometry(0.5, 0.36, 0.36), iron, 0, 0.4, 0);
    add(new THREE.BoxGeometry(1.0, 0.26, 0.46), iron, -0.05, 0.71, 0);
    add(new THREE.ConeGeometry(0.2, 0.55, 8), iron, 0.7, 0.72, 0, -Math.PI / 2);
    add(new THREE.BoxGeometry(0.5, 0.04, 0.4), hot(0xff9a40, 0xff6a20), -0.15, 0.85, 0); // 달아오른 윗면
  } else if (kind === 'brick') {
    // 화덕 벽돌 덩이: 벽돌 넷이 회반죽째 뭉쳐 떨어져 나왔다
    const brick = hot(0x7a3524);
    for (const [x, y, z, r] of [[0, 0.15, 0, 0], [0.42, 0.15, 0.05, 0.1], [0.2, 0.43, 0, -0.08], [-0.25, 0.4, 0.08, 0.2]]) add(new THREE.BoxGeometry(0.42, 0.26, 0.3), brick, x, y, z, r);
  } else {
    // 석탄 덩이: 울퉁불퉁 검은 덩이 속이 시뻘겋다
    const coal = hot(0x1c1612);
    add(new THREE.DodecahedronGeometry(0.42), coal, 0, 0.36, 0);
    add(new THREE.DodecahedronGeometry(0.26), coal, 0.35, 0.22, 0.15);
    add(new THREE.DodecahedronGeometry(0.22), coal, -0.3, 0.2, -0.12);
  }
  g.scale.setScalar(1.9);
  const light = new THREE.PointLight(0xff7a30, 0, 6, 1.6);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.3, 28), glowMat(0xff5a18, 0.3));
  pool.rotation.x = -Math.PI / 2;
  pool.material.blending = THREE.AdditiveBlending;
  return { g, mats, light, pool, tilt: new THREE.Euler(0.25 - rnd() * 0.5, rnd() * Math.PI * 2, 0.2 + rnd() * 0.15), spin: V(5 + rnd() * 3, 2 + rnd() * 2, 4 + rnd() * 3), fireT: 0 };
}
const chunks = (['anvil', 'brick', 'coal'] as const).map(chunk); // EMBERS[0]이 모루
for (const c of chunks) fx.add(c.g, c.light, c.pool);
fx.add(ball);
// 달구는 고리(불덩이 둘레에서 차오른다)·달군 칼이 식기까지 남은 고리(주인공 발밑에서 줄어든다)·쇳물 예고 원·쇳물·웅덩이·불 금
const floor = (geo: THREE.BufferGeometry, c: number, o: number, add = false) => {
  const m = new THREE.Mesh(geo, glowMat(c, o));
  m.rotation.x = -Math.PI / 2;
  if (add) m.material.blending = THREE.AdditiveBlending;
  m.visible = false;
  fx.add(m);
  return m;
};
const heatRing = floor(new THREE.RingGeometry(1, 1.2, 40), 0xffb040, 0.85, true);
const heatBack = floor(new THREE.RingGeometry(1, 1.2, 40), 0x3a1a08, 0.45);
const heldRing = floor(new THREE.RingGeometry(0.62, 0.78, 40), 0xff7a20, 0.85, true);
const pourEdge = floor(new THREE.RingGeometry(SMITH.pour.r - 0.25, SMITH.pour.r, 64), 0xff3010, 0.7);
const pourFill = floor(new THREE.CircleGeometry(1, 64), 0xff3010, 0.25);
const lava = floor(new THREE.CircleGeometry(SMITH.pour.r, 64), 0xff6010, 0.75, true);
const slags = [0, 1, 2].map(() => floor(new THREE.CircleGeometry(1.2, 24), 0xff6a18, 0.8, true));
const cracks = [0, 1, 2, 3].map(() => floor(new THREE.PlaneGeometry(1, 1), 0xff4010, 0.7, true));
const ring = (m: THREE.Mesh, r0: number, r1: number, k: number) => {
  m.geometry.dispose();
  m.geometry = new THREE.RingGeometry(r0, r1, 40, 1, Math.PI / 2, Math.max(0.001, k) * Math.PI * 2);
};
let forgeFireT = 0, dripT = 0, sparkT = 0, cutWas = -1, lastNow = 0;
let fSeen = 0, fState: object | null = null;

function forgeLive(world: World, dt: number) {
  const s = smithState(world);
  const e = world.entities.find((x) => x.skin === 'raid_smith');
  const hero = world.entities[0];
  const on = world.land === 'capital' && !!e && (cutT !== null || !!s);
  const clock = performance.now() / 1000;
  const real = Math.min(0.1, Math.max(0, clock - lastNow)); // 연출 동안은 sim이 서서 dt가 0으로 온다 — 카메라 빼기는 실제 시간으로
  lastNow = clock;
  if (cutT !== null) dt = real;
  cutZoom += ((cutT !== null && cutT > CUT.fly - 0.3 && cutT < CUT.out ? 0.6 : 1) - cutZoom) * (1 - Math.exp(-3 * real));
  for (const m of [heatRing, heatBack, heldRing, pourEdge, pourFill, lava, ...slags, ...cracks]) m.visible = false;
  if (!on) {
    for (const c of chunks) (c.g.visible = c.pool.visible = false), (c.light.intensity = 0);
    cutWas = -1;
    return;
  }
  const dead = e!.state === 'dead';
  const [fx0, fz0] = FORGE_FIRE;
  ball.visible = false;
  // ── 화덕 폭발 연출 ──
  if (cutT !== null) {
    const t = cutT;
    if (t < CUT.glow) {
      // ① 화덕이 붉게 달아오르며 떨리고 연기가 샌다
      const k = t / CUT.glow;
      holdGlow(fx0, fz0 - 0.5, 0xff4a18, 1 + k * 5, 7);
      if (Math.floor(t * 12) !== Math.floor(cutWas * 12)) {
        burst(fx0 + (rnd() - 0.5) * 2.5, 3 + rnd(), fz0 + (rnd() - 0.5) * 2.5, 2, 0.8, [0x2a2220, 0x3a302a], -1.5, 1.2, true, 2.6); // 지붕 틈으로 검은 연기
        burst(FORGE_MOUTH[0] + 0.5, 0.8, FORGE_MOUTH[1], 3, 1.5 + k * 2.5, [0xff6a20, 0xffa040], 6, 0.6); // 문으로 불똥이 튄다
        rumble(0.04 + k * 0.08);
      }
    }
    if (cutWas < CUT.glow && t >= CUT.glow) {
      // ② 터진다
      shockwave(fx0, fz0, 8, 0xff5020, 0.9);
      shockwave(fx0, fz0, 5, 0xffe0a0, 0.6);
      for (const y of [1, 2.5, 4]) burst(fx0, y, fz0, 50, 7 + y, [0xff4a10, 0xff9a30, 0xffe080, 0xffffff], 9, 0.9);
      burst(fx0, 3.5, fz0, 40, 3.5, [0x1e1816, 0x2e2420, 0x403530], -2, 1.4, true, 3.4); // 검은 연기 기둥
      burst(fx0, 3, fz0, 24, 6, [0x5a3020, 0x3a2a22, 0x7a3524], 12, 1.2, true, 1.8); // 지붕 기와·벽돌 조각
      glowAt(fx0, fz0, 0xff6020, 10, 1, 16);
      rumble(0.6);
    }
    if (t >= CUT.glow && t < CUT.glow + 0.6) {
      // 부풀어 오르는 불덩이(0.6초)
      const k = (t - CUT.glow) / 0.6;
      ball.visible = true;
      ball.position.set(fx0, 2.2, fz0);
      ball.scale.setScalar(1 + 3.2 * Math.sqrt(k));
      ball.material.opacity = 0.9 * (1 - k);
    }
    // ③ 덩이 셋이 불꼬리를 끌며 포물선으로 날아간다. ④ 0.15초씩 엇갈려 박힌다
    chunks.forEach((c, i) => {
      const [tx, tz] = [EMBERS[i][0] + 0.5, EMBERS[i][1] + 0.5];
      const t0 = CUT.fly + CUT.gap * i;
      const k = (t - t0) / CUT.dur;
      c.g.visible = k > 0;
      c.pool.visible = k >= 1;
      if (k <= 0) return void (c.light.intensity = 0);
      if (k < 1) {
        const x = lerp(fx0, tx, k), z = lerp(fz0, tz, k), y = lerp(3, 0.1, k) + 4 * CUT.peak[i] * k * (1 - k);
        c.g.position.set(x, y, z);
        c.g.rotation.set(c.spin.x * t, c.spin.y * t, c.spin.z * t);
        c.light.position.set(x, y, z);
        c.light.intensity = 4;
        c.light.distance = 8;
        const [bx, bz] = [x + (fx0 - tx) * 0.04, z + (fz0 - tz) * 0.04]; // 꼬리는 덩이 조금 뒤에서
        burst(bx, y + 0.3, bz, 2, 0.5, [0xff6a10, 0xffb040, 0xffe080], -0.5, 0.2, false, 1.1); // 불꼬리
        if (Math.floor(t * 20) !== Math.floor(cutWas * 20)) burst(bx, y + 0.5, bz, 1, 0.3, [0x2a2220, 0x3a302a], -1, 0.3, true, 2.6); // 연기 꼬리
        for (const m of c.mats) m.emissiveIntensity = 0.55; // 날 때는 검은 쇳덩이 모양이 보이게(모서리만 붉게)
      }
      if (cutWas < landAt(i) && t >= landAt(i)) {
        shockwave(tx, tz, 2.6, 0xc8a070, 0.6); // 흙먼지 고리
        shockwave(tx, tz, 1.6, 0xffb050, 0.4);
        burst(tx, 0.3, tz, 26, 4.5, [0xff7a20, 0xffc060, 0xffffff], 9, 0.8);
        burst(tx, 0.3, tz, 14, 2.5, [0x5a4a3a, 0x7a6a58], 6, 0.5, true, 2);
        glowAt(tx, tz, 0xff6020, 6, 0.5, 9);
        rumble(i === 0 ? 0.3 : 0.18);
      }
    });
    if (cutWas < CUT.out && t >= CUT.out && e) {
      // ⑤ 불길 속에서 대장장이가 걸어 나온다
      burst(e.x, 1, e.z, 40, 4, [0xff5a10, 0xffa030, 0xffe080], 4, 0.9);
      shockwave(e.x, e.z, 3, 0xff6020, 0.6);
    }
    cutWas = t;
  } else cutWas = -1;
  // ── 박힌 불덩이: 비스듬히 박혀 계속 탄다(대장장이가 쓰러지면 꺼져 검게 식는다) ──
  chunks.forEach((c, i) => {
    if (cutT !== null && cutT < landAt(i)) return;
    const ch = s ? world.chests[s.embers[i]] : null;
    const lit = !dead && !(ch?.open ?? false);
    const [tx, tz] = [EMBERS[i][0] + 0.5, EMBERS[i][1] + 0.5];
    c.g.visible = c.pool.visible = true;
    c.g.position.set(tx, -0.08, tz);
    c.g.rotation.copy(c.tilt);
    c.pool.position.set(tx, 0.04, tz);
    const f = 0.8 + 0.2 * Math.sin(clock * 9 + i * 2) + 0.1 * Math.sin(clock * 23 + i);
    for (const m of c.mats) m.emissiveIntensity = lit ? 0.3 + 0.35 * f : Math.max(0, m.emissiveIntensity - dt * 0.3); // 검은 쇠·벽돌 모양이 보이게, 속불만 일렁인다
    c.pool.material.opacity = lit ? 0.3 * f : Math.max(0, c.pool.material.opacity - dt * 0.4);
    c.light.position.set(tx, 1.3, tz);
    c.light.distance = 6;
    c.light.intensity = lit ? 2.2 * f : Math.max(0, c.light.intensity - dt * 3);
    if (lit && (c.fireT -= dt) <= 0) {
      c.fireT = 0.07 + rnd() * 0.05;
      burst(tx + (rnd() - 0.5) * 0.6, 0.9, tz + (rnd() - 0.5) * 0.6, 2, 0.7, [0xff6a10, 0xffa030, 0xffd070], -2.2, 1.3, false, 1.4);
      if (rnd() < 0.2) burst(tx, 1.4, tz, 1, 0.4, [0x2a2220, 0x3a302a], -1.2, 1.2, true, 2.2);
    } else if (!lit && (c.fireT -= dt) <= 0) (c.fireT = 0.4 + rnd() * 0.3), burst(tx, 0.8, tz, 1, 0.3, [0x6a6460, 0x4a4440], -1, 1, true, 2); // 꺼진 덩이: 가는 연기만
  });
  // 터진 화덕은 대장장이가 살아 있는 동안 타오른다
  if (!dead && (forgeFireT -= dt) <= 0) (forgeFireT = 0.12), burst(fx0 + (rnd() - 0.5) * 2.4, 2.6, fz0 + (rnd() - 0.5) * 2.4, 2, 0.8, [0xff5a10, 0xffa030], -2, 1.3, false, 1.5);
  if (!s) return;
  // ── 달구는 중: 그 자리 둘레에 고리가 차오른다 ──
  if (s.heating) {
    const id = s.heating.id;
    const p = id < 0 ? s.slag[-1 - id] : null;
    const ch = id >= 0 ? world.chests[id] : null;
    const [x, z] = p ? [p.x, p.z] : [ch!.x + 0.5, ch!.z + 0.5];
    const k = clamp(s.heating.t / SMITH.heat.stand);
    ring(heatRing, 1.05, 1.3, k);
    heatBack.visible = heatRing.visible = true;
    heatBack.position.set(x, 0.05, z);
    heatRing.position.set(x, 0.06, z);
    if ((sparkT -= dt) <= 0) (sparkT = 0.06), burst(hero.x, 1.0, hero.z, 1, 1.2 * k + 0.3, [0xff8a2a, 0xffc060], 4, 0.5); // 칼끝이 점점 붉어진다
  }
  // ── 달군 칼: 주인공 발밑 고리가 식을 때까지 줄어들고, 칼에서 불티가 흩날린다 ──
  if (s.heatT > 0 && hero.state !== 'dead') {
    ring(heldRing, 0.62, 0.8, s.heatT / SMITH.heat.time);
    heldRing.visible = true;
    heldRing.position.set(hero.x, 0.06, hero.z);
    heldRing.material.opacity = s.heatT < 2 ? 0.45 + 0.4 * Math.sin(clock * 18) : 0.85; // 식기 직전 깜빡
    holdGlow(hero.x, hero.z, 0xff7a30, 1.4, 4);
    if ((sparkT -= dt) <= 0) (sparkT = 0.05), burst(hero.x + Math.sin(hero.facing) * 0.4, 1.0, hero.z + Math.cos(hero.facing) * 0.4, 2, 0.9, [0xff8a2a, 0xffd070, 0xffffff], -1, 0.8, false, 1.1);
  }
  // ── 젖음: 머리에서 물이 뚝뚝 ──
  if (s.wetT > 0 && hero.state !== 'dead' && (dripT -= dt) <= 0) (dripT = 0.1), burst(hero.x + (rnd() - 0.5) * 0.5, 1.7, hero.z + (rnd() - 0.5) * 0.5, 2, 0.4, [0x7ac4ff, 0xc8e8ff, 0xffffff], 10, 0.05);
  // ── 쇳물 예고: 붉은 원 테두리 + 안이 차오른다(3초) → 쇳물이 1.5초 덮는다 ──
  const [px, pz] = s.pourAt;
  if (!dead && s.phase === 'pourWind') {
    const k = clamp(s.t / SMITH.pour.wind);
    pourEdge.visible = pourFill.visible = true;
    pourEdge.position.set(px, 0.07, pz);
    pourEdge.material.opacity = 0.55 + 0.3 * Math.sin(clock * (8 + k * 14));
    pourFill.position.set(px, 0.06, pz);
    pourFill.scale.setScalar(Math.max(0.01, SMITH.pour.r * k));
    pourFill.material.opacity = 0.18 + 0.2 * k;
    if (Math.floor(s.t * 6) !== Math.floor((s.t - dt) * 6)) e && burst(e.x, 2.6, e.z, 6, 1.5, [0xff6a10, 0xffa030], 9, 0.6); // 치켜든 도가니에서 쇳물이 넘친다
  }
  if (!dead && s.phase === 'pour') {
    lava.visible = true;
    lava.position.set(px, 0.065, pz);
    lava.material.opacity = 0.7 * (1 - clamp(s.t / SMITH.pour.stay) * 0.5) + 0.1 * Math.sin(clock * 20);
    for (let n = 0; n < 3; n++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * SMITH.pour.r;
      burst(px + Math.cos(a) * r, 0.15, pz + Math.sin(a) * r, 2, 1.6, [0xff6a10, 0xffb040, 0xffe080], 9, 0.7);
    }
  }
  // ── 쇳물 웅덩이(식기 전엔 그 위에서도 달군다)·모루가 남긴 불 금 ──
  s.slag.forEach((p, i) => {
    const m = slags[i];
    if (!m || p.t <= 0) return;
    m.visible = true;
    m.position.set(p.x, 0.055, p.z);
    m.material.opacity = (0.35 + 0.5 * clamp(p.t / 3)) * (0.85 + 0.15 * Math.sin(clock * 6 + i));
    if (rnd() < dt * 6) burst(p.x + (rnd() - 0.5) * 1.6, 0.1, p.z + (rnd() - 0.5) * 1.6, 1, 0.8, [0xff7a20, 0xffc060], 6, 0.8); // 부글부글
  });
  s.cracks.filter((c) => c.t > 0).slice(-cracks.length).forEach((c, i) => {
    const m = cracks[i];
    m.visible = true;
    m.position.set(c.x, 0.058, c.z);
    m.rotation.z = c.f;
    m.scale.set(SMITH.slam.half * 2, SMITH.slam.to - SMITH.slam.from, 1);
    m.material.opacity = (0.35 + 0.35 * clamp(c.t / SMITH.crack.time)) * (0.8 + 0.2 * Math.sin(clock * 14 + i));
    if (rnd() < dt * 10) {
      const [x, z] = at(c.x, c.z, c.f, (rnd() - 0.5) * (SMITH.slam.to - SMITH.slam.from), (rnd() - 0.5) * SMITH.slam.half * 2);
      burst(x, 0.1, z, 2, 1, [0xff6a10, 0xffb040], -1.5, 1.2);
    }
  });
  // ── sim 사건: 물을 뒤집어씀(물보라)·쇳물을 물로 막음(김) ──
  if (fState !== s) (fState = s), (fSeen = s.events.length);
  for (; fSeen < s.events.length; fSeen++) {
    const ev = s.events[fSeen];
    if (ev === 'douse') {
      burst(hero.x, 2.6, hero.z, 40, 2.2, [0x5ab0ff, 0x9ad4ff, 0xd8f0ff, 0xffffff], 12, 0.1);
      shockwave(hero.x, hero.z, 1.8, 0x9ad4ff, 0.5);
    } else if (ev === 'steam') {
      burst(hero.x, 0.8, hero.z, 50, 2.6, [0xffffff, 0xe6ecf2, 0xc8d0d8], -2.5, 1.1, false, 2.2);
      shockwave(hero.x, hero.z, 2.4, 0xffffff, 0.6);
    } else if (ev === 'heated') {
      burst(hero.x, 1.0, hero.z, 30, 3, [0xff7a20, 0xffc060, 0xffffff], 6, 0.6);
      shockwave(hero.x, hero.z, 1.6, 0xffa040, 0.5);
      glowAt(hero.x, hero.z, 0xff7a30, 5, 0.5, 6);
    } else if (ev === 'cool') burst(hero.x, 1.0, hero.z, 10, 1, [0x8a8f9a, 0xc8ccd4], -1, 1, true, 1.6);
  }
}

// 불티·조각·충격파는 보스와 따로 늙는다
export function raidBits(dt: number) {
  tickKingFx(dt);
}

// ======================= 근위대장(sim/guardcap.ts) =======================
// 단계마다 동작을 고르고, 돌진 화살 예고·칼 부채꼴 예고, 물보라, 기어 나올 물가의 금빛 고리를 그린다.
// 물보라 속(splash)에선 판자를 감춘다 — 서 있는 그림을 물에 묻지 않는다(사용자 2026-12-02)
// 그림은 주인공 기사 레이어를 겹친 시트(tools/guard_knight.py — 사용자 2026-12-02: 도형 3D 근위대장은 움직임이 어색했다). 기사 동작만 있으니
// 돌진 = 빠른 걷기, 물가에 엎어짐 = 쓰러짐(마지막 칸에 멈춤), 일어남 = 쓰러짐을 거꾸로, 칼 휘두르기 = 베기(겨누는 동안 첫 칸)
let gSheet: Sheet | null = null;
void loadSheet(guardUrl).then((t) => (gSheet = { info: guardInfo as SheetInfo, tex: t, geo: cardGeometry(guardInfo as SheetInfo) }));
const gArrow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat(0xff3010, 0.45));
gArrow.rotation.x = -Math.PI / 2;
const gHead = new THREE.Mesh(new THREE.CircleGeometry(0.6, 3), glowMat(0xff3010, 0.7));
gHead.rotation.x = -Math.PI / 2;
const gMark = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 32), glowMat(0xffd25a, 0.8));
gMark.rotation.x = -Math.PI / 2;
// 넘으면 안 되는 줄: 다리 서쪽 끝(건너편 = 행렬). 결투 내내 은은히, 근위대장이 다리에 오르면 짙게 맥박친다
const gLine = new THREE.Mesh(new THREE.PlaneGeometry(0.35, CANAL.bridge[1] - CANAL.bridge[0]), glowMat(0xff2010, 0.3));
gLine.rotation.x = -Math.PI / 2;
gLine.position.set(CANAL.x, 0.07, (CANAL.bridge[0] + CANAL.bridge[1]) / 2);
fx.add(gArrow, gHead, gMark, gLine);
let gLive: { id: number; phase: string; pt: number; clock: number; seen: number } | null = null;
export function guardLive(world: World, dt: number, sp: Sprite | null) {
  const e = world.entities.find((x) => x.skin === 'raid_guard');
  const s = guardState(world);
  gArrow.visible = gHead.visible = gMark.visible = false;
  const duel = world.flight?.phase === 'duel';
  gLine.visible = !!e && e.state !== 'dead' && duel;
  if (gLine.visible) gLine.material.opacity = e!.x < CANAL.x + CANAL.w && e!.z >= CANAL.bridge[0] && e!.z < CANAL.bridge[1] ? 0.55 + 0.35 * Math.sin(performance.now() / 70) : 0.25;
  if (!e || !s || !sp) return void (gLive = null);
  if (!gLive || gLive.id !== e.id) gLive = { id: e.id, phase: '', pt: 0, clock: 0, seen: 0 };
  const L = gLive;
  L.clock += dt;
  const dead = e.state === 'dead';
  const phase = dead ? 'dead' : world.flight?.phase === 'breach' ? 'rush' : s.phase === 'idle' && e.stunT > 0 ? 'stagger' : s.phase === 'idle' && e.state === 'move' ? 'walk' : s.phase;
  if (phase !== L.phase) [L.phase, L.pt] = [phase, 0];
  L.pt += dt;
  sp.mesh.visible = phase !== 'splash';
  if (gSheet) {
    const main = gSheet;
    const k = (dur: number) => L.pt / dur;
    const loop = (clip: string, fast = 1) => ((L.clock * fast) / (main.info.anims[clip].ms / 1000)) % 1;
    if (phase === 'aim') show(sp, main, 'stance', 0, e.facing);
    else if (phase === 'charge') show(sp, main, 'move', loop('move', 2), e.facing);
    else if (phase === 'tired') show(sp, main, 'hit', k(GUARD.charge.tired), e.facing);
    else if (phase === 'prone') show(sp, main, 'die', 0.5 + Math.min(0.499, k(0.7) * 0.5), e.facing); // 물가에 털썩 엎어져 그대로
    else if (phase === 'rise') show(sp, main, 'die', 0.999 - k(GUARD.rise), e.facing);
    else if (phase === 'sweepWind') show(sp, main, 'attack', 0, e.facing);
    else if (phase === 'sweepSwing') show(sp, main, 'attack', 0.25 + k(GUARD.sweep.swing) * 0.75, e.facing);
    else if (phase === 'stagger') show(sp, main, 'hit', k(1), e.facing);
    else if (phase === 'dead') show(sp, main, 'die', k(0.8), e.facing);
    else if (phase === 'walk') show(sp, main, 'move', loop('move'), e.facing);
    else if (phase === 'rush') show(sp, main, 'move', loop('move', 1.6), e.facing); // 다리를 넘어 행렬로 달려든다
    else show(sp, main, 'stance', loop('stance'), e.facing);
  }
  if (!dead && phase !== 'splash' && phase !== 'prone' && Math.floor((L.clock - dt) * 8) !== Math.floor(L.clock * 8)) burst(e.x, 1.1, e.z, 2, 0.6, [0xff3018, 0xb01818, 0xff7a30], -1.5, 0.4); // 역병: 갑옷 틈에서 핏빛 불티가 피어오른다
  if (phase === 'prone') sp.mat.color.lerp(COLD, 0.35 + 0.15 * Math.sin(L.clock * 6)); // 젖은 갑옷: 푸르스름하게 숨을 몰아쉰다
  if (phase === 'prone' && Math.floor((L.clock - dt) * 6) !== Math.floor(L.clock * 6)) burst(e.x, 0.5, e.z, 2, 0.6, [0xbfe2ff, 0xe8f4ff], 6, 0.4); // 갑옷에서 물이 떨어진다
  for (; L.seen < s.events.length; L.seen++) {
    const ev = s.events[L.seen];
    if (ev === 'splash') {
      for (let i = 0; i < 3; i++) burst(e.x, 0.3 + i * 0.4, e.z, 26, 3.5 - i * 0.6, [0x9ad4ff, 0xd8f0ff, 0xffffff], 8, 1.1);
      shockwave(e.x, e.z, 2.6, 0xcfe8ff);
      rumble(0.2);
    } else if (ev === 'crawl') burst(e.x, 0.3, e.z, 18, 2, [0x9ad4ff, 0xd8f0ff], 8, 0.6);
    else if (ev === 'charge') burst(e.x, 0.2, e.z, 10, 2, [0xc8ccd4, 0x8a8f9a], 8, 0.3);
    else if (ev === 'swing') {
      const [x, z] = at(e.x, e.z, e.facing, 1.1, 0.2);
      burst(x, 0.9, z, 12, 3, [0xe8f0ff, 0xffffff], 6, 0.2);
    }
  }
  // 예고: 돌진 화살(겨누는 동안 차오르고, 방향이 굳으면 붉게 짙어진다), 칼 부채꼴(warnFan을 같이 쓴다 — 대장장이와 같은 판에 나오지 않는다)
  if (phase === 'aim') {
    const len = GUARD.charge.len, f = Math.atan2(s.dir[0], s.dir[1]);
    const [x, z] = [e.x + s.dir[0] * (len / 2 + 0.4), e.z + s.dir[1] * (len / 2 + 0.4)];
    gArrow.visible = gHead.visible = true;
    gArrow.scale.set(GUARD.charge.w * 2, len, 1);
    gArrow.position.set(x, 0.05, z);
    gArrow.rotation.z = f;
    const locked = L.pt >= GUARD.charge.aim - GUARD.charge.lock;
    gArrow.material.opacity = (locked ? 0.55 : 0.2 + 0.25 * clamp(L.pt / GUARD.charge.aim)) + 0.1 * Math.sin(L.clock * 16);
    gHead.position.set(e.x + s.dir[0] * (len + 0.9), 0.05, e.z + s.dir[1] * (len + 0.9));
    gHead.rotation.z = f - Math.PI / 2;
  }
  warnFan.visible = warnFan.visible || phase === 'sweepWind';
  if (phase === 'sweepWind') {
    setFan(e.x, e.z, e.facing, GUARD.sweep.r0, GUARD.sweep.r1, GUARD.sweep.half);
    warnFan.material.opacity = 0.2 + 0.35 * clamp(L.pt / GUARD.sweep.wind) + 0.1 * Math.sin(L.clock * 16);
  }
  // 기어 나올 자리: 물에 빠진 순간부터 엎어진 처음 1초까지 금빛 고리
  if (phase === 'splash' || (phase === 'prone' && L.pt < 1)) {
    gMark.visible = true;
    gMark.position.set(s.bank[0], 0.06, s.bank[1]);
    gMark.material.opacity = 0.5 + 0.35 * Math.sin(L.clock * 14);
  }
}

// ======================= 운하 다리 끊기·남은 행렬(sim/flight.ts) =======================
// 다리 칸이 물이 되는 순간(그 판에서 처음 본 뒤에만 — 다시 온 판은 이미 끊겨 있다) 판자 조각이 빙글 돌며 운하로 떨어지고 물보라가 인다.
// 판자 바닥은 render.ts가 감춘다. 행렬이 줄어든 뒤(fallen부터)엔 사라진 사람 자리마다 검은 자국과 버려진 짐(자루·궤짝)
const PLANK_MAT = new THREE.MeshLambertMaterial({ color: 0x6a4a30, emissive: 0x2e2014 }); // 밤 조명에 묻히지 않게 스스로 조금 밝다
const PLANK_GEO = new THREE.BoxGeometry(0.9, 0.08, 0.3);
let falling: { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; wet: boolean }[] = [];
let bridgeSeen: { world: World; broken: boolean } | null = null;
const aftermath = new THREE.Group();
{
  const blot = new THREE.MeshBasicMaterial({ color: 0x050307, transparent: true, opacity: 0.72, depthWrite: false });
  const sack = new THREE.MeshLambertMaterial({ color: 0x8a6a48 }), crate = new THREE.MeshLambertMaterial({ color: 0x5c4028 });
  FLIGHT.marks.forEach(([x, z], i) => {
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.42, 9), blot);
    b.rotation.set(-Math.PI / 2, 0, i * 1.7);
    b.scale.set(1 + (i % 3) * 0.25, 0.7 + (i % 2) * 0.3, 1);
    b.position.set(x, 0.03, z);
    const bag = new THREE.Mesh(i % 2 ? new THREE.BoxGeometry(0.34, 0.26, 0.28) : new THREE.SphereGeometry(0.2, 8, 6), i % 2 ? crate : sack);
    bag.position.set(x + 0.45, i % 2 ? 0.13 : 0.12, z - 0.25);
    bag.rotation.y = i * 0.9;
    if (!(i % 2)) bag.scale.y = 0.7;
    aftermath.add(b, bag);
  });
  aftermath.visible = false;
  fx.add(aftermath);
}
export function bridgeLive(world: World, dt: number) {
  const ph = world.flight?.phase;
  aftermath.visible = world.land === 'capital' && (ph === 'fallen' || ph === 'cut' || ph === 'chase' || ph === 'rejoin');
  const g = world.grid;
  const broken = world.land === 'capital' && g.blocked[CANAL.bridge[0] * g.w + CANAL.x] === 2;
  if (bridgeSeen?.world === world && broken && !bridgeSeen.broken) {
    for (let z = CANAL.bridge[0]; z < CANAL.bridge[1]; z++)
      for (let x = CANAL.x; x < CANAL.x + CANAL.w; x++)
        for (let k = 0; k < 2; k++) {
          const m = new THREE.Mesh(PLANK_GEO, PLANK_MAT);
          m.position.set(x + 0.5, 0.05, z + 0.25 + k * 0.5);
          m.rotation.y = (rnd() - 0.5) * 0.5;
          fx.add(m);
          falling.push({ m, v: V((rnd() - 0.5) * 1.6, 2.2 + rnd() * 1.8, (rnd() - 0.5) * 1.6), spin: V((rnd() - 0.5) * 6, (rnd() - 0.5) * 3, (rnd() - 0.5) * 6), wet: false });
        }
    shockwave(CANAL.x + CANAL.w / 2, (CANAL.bridge[0] + CANAL.bridge[1]) / 2, 3, 0xcfe8ff);
    burst(CANAL.x + CANAL.w / 2, 0.4, (CANAL.bridge[0] + CANAL.bridge[1]) / 2, 30, 3, [0x9a8068, 0x6a5444, 0xc8b8a0], 8, 0.8); // 나뭇조각·먼지
    rumble(0.35);
  }
  bridgeSeen = { world, broken };
  for (const p of falling) {
    p.v.y -= 7 * dt;
    p.m.position.addScaledVector(p.v, dt);
    p.m.rotation.x += p.spin.x * dt;
    p.m.rotation.y += p.spin.y * dt;
    p.m.rotation.z += p.spin.z * dt;
    if (!p.wet && p.m.position.y < 0) (p.wet = true), burst(p.m.position.x, 0.1, p.m.position.z, 8, 2.2, [0x9ad4ff, 0xd8f0ff, 0xffffff], 8, 0.9);
  }
  for (const p of falling.filter((p) => p.m.position.y < -1.5)) fx.remove(p.m);
  falling = falling.filter((p) => p.m.position.y >= -1.5);
}
