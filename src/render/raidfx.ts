// 3막 레이드 보스 그림(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 5·6절, 시안 https://claude.ai/artifact/5trxuGPFxbPp7ctxufnPHB).
// 무덤 왕처럼 three.js 도형으로 조립한 모형을 실시간으로 그린다(1 = 1m). 대장장이 9m·종지기 12m·근위대장 7.3m·국왕 15m.
// 아직 3막 sim이 없어서 pose(t)는 시안의 공략 순서를 시간으로 되풀이한다(테스트 버튼 「레이드 보스」로 주인공 뒤에 세운다).
// ponytail: 동작이 시간표(t)에 묶여 있다. sim이 생기면 단계(phase)·단계 안 시간을 넘겨 같은 pose를 부르게 바꾼다.
import * as THREE from 'three';
import { rumble } from './feel';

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
type Boss = { g: THREE.Group; LOOP: number; plates: PlateUse[]; zoom: number; size?: number; pose: (t: number) => void };

// ======================= 대장장이 (9m) =======================
function smith(): Boss {
  const g = new THREE.Group();
  const root = grp(g), hip = grp(root, 0, 2.6, 0);
  const footMat = new THREE.MeshLambertMaterial({ color: 0x2e2622, emissive: 0xff6a1a, emissiveIntensity: 0, flatShading: true });
  const legs = [-1, 1].map((s) => { const th = grp(hip, s * 1.15, 0, 0); box(1.3, 1.4, 1.3, 0x5a4030, 0, -0.7, 0, th); const kn = grp(th, 0, -1.4, 0); box(1.2, 1.3, 1.2, 0x8a6a58, 0, -0.65, 0, kn); box(1.5, 0.4, 2.0, footMat, 0, -1.1, 0.3, kn); return { th, kn }; });
  const torso = grp(hip);
  mesh(new THREE.CylinderGeometry(1.9, 1.6, 3.2, 8), 0x8a6a58, 0, 1.6, 0, torso);
  box(2.6, 2.4, 0.2, 0x4a3324, 0, 1.0, 1.72, torso); // 가죽 앞치마
  const furnace = new THREE.MeshLambertMaterial({ color: 0x3a1a0a, emissive: 0xff7a1a, emissiveIntensity: 1, flatShading: true });
  box(1.3, 1.2, 0.4, furnace, 0, 1.9, 1.85, torso); // 가슴 화덕
  for (let i = 0; i < 4; i++) box(0.08, 1.2, 0.1, 0x1a1410, -0.45 + i * 0.3, 1.9, 2.07, torso); // 화덕 창살
  mesh(new THREE.SphereGeometry(0.7, 8, 6), 0x8a6a58, 0, 3.35, 0.9, torso);
  mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.4, 8), 0x2e2622, 0, 3.85, 0.9, torso);
  spots(torso, 8, 1.75, 0.3, 3.0);
  const chim = grp(torso, 0, 2.6, -1.3); // 등뼈가 된 굴뚝
  chim.rotation.x = -0.15;
  for (let i = 0; i < 9; i++) box(1.15 - (i % 2) * 0.08, 0.55, 1.15, i % 2 ? 0x8a4a3a : 0x7a3e30, (rnd() - 0.5) * 0.15, 0.3 + i * 0.56, 0, chim);
  box(1.4, 0.3, 1.4, 0x3a2a24, 0, 5.4, 0, chim);
  const chimTop = grp(chim, 0, 5.6, 0);
  const puffs = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), new THREE.MeshLambertMaterial({ color: 0x5a5560, transparent: true, opacity: 0.5, flatShading: true })); g.add(m); return { m, o: i / 7 }; });
  const arm = (s: number) => { const sh = grp(torso, s * 2.1, 2.8, 0.2); box(1.0, 1.9, 1.0, 0x8a6a58, 0, -0.95, 0, sh); const el = grp(sh, 0, -1.9, 0); box(0.9, 1.8, 0.9, 0x8a6a58, 0, -0.9, 0, el); return { sh, el }; };
  const L = arm(-1), R = arm(1);
  box(1.1, 0.9, 2.3, 0x3a3a40, 0, -2.2, 0.2, L.el); // 왼팔은 모루째
  mesh(new THREE.ConeGeometry(0.42, 1.3, 6), 0x3a3a40, 0, -2.0, 1.9, L.el).rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.6, 6), 0x5a3a20, 0, -1.9, 1.2, R.el).rotation.x = Math.PI / 2; // 망치 자루
  box(1.2, 1.0, 1.0, 0x45454c, 0, -1.9, 2.5, R.el);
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
    g, LOOP: 24, plates, zoom: 0.46,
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
function king(): Boss {
  const g = new THREE.Group();
  const KZ = -6;
  // 번지는 딱지 바닥: 왕좌에서 원으로 넓어진다
  const scabM = new THREE.MeshLambertMaterial({ color: 0x120c10, emissive: 0xe0402a, emissiveIntensity: 0.18, flatShading: true });
  const scab = new THREE.Mesh(new THREE.CircleGeometry(1, 40), scabM);
  scab.rotation.x = -Math.PI / 2;
  scab.position.set(0, 0.03, KZ);
  scab.receiveShadow = true;
  g.add(scab);
  const root = grp(g, 0, 0, KZ);
  box(8, 6, 2.4, 0x3a3440, 0, 3, -2.8, root); box(8.2, 0.3, 2.6, 0xa8862e, 0, 6.1, -2.8, root); box(5, 9, 1.2, 0x3a3440, 0, 4.5, -3.6, root); // 왕좌
  const torso = grp(root, 0, 0.6, 0);
  mesh(new THREE.CylinderGeometry(2.6, 3.4, 7.5, 8), 0x4a1e3a, 0, 3.75, 0, torso); // 바닥에 뿌리내린 하반신·몸
  mesh(new THREE.CylinderGeometry(2.3, 2.9, 1.0, 10), 0x6a5a58, 0, 7.2, 0, torso);
  spots(torso, 14, 2.9, 0.5, 6.5);
  box(1.8, 2.0, 1.8, 0xa09080, 0, 8.4, 0.3, torso); box(1.4, 1.0, 0.5, 0xd8d0c0, 0, 7.6, 1.1, torso); // 머리·수염
  box(1.0, 0.12, 0.1, 0x200808, 0, 8.6, 1.21, torso);
  const crown = grp(torso, 0, 9.55, 0.3);
  const gold = M(0xa8862e, 0x3a2a08, 0.4);
  mesh(new THREE.TorusGeometry(0.95, 0.18, 4, 12), gold, 0, 0, 0, crown).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; mesh(new THREE.ConeGeometry(0.18, 0.7, 4), gold, Math.sin(a) * 0.95, 0.4, Math.cos(a) * 0.95, crown); }
  for (const [x, y, z, rx, rz] of [[1.8, 5.5, -1.6, -0.45, -0.35], [-1.8, 5.5, -1.6, -0.45, 0.35], [0, 4.8, -2.2, -0.65, 0]]) { // 등에 박힌 성의 첨탑
    const s = grp(torso, x, y, z);
    s.rotation.set(rx, 0, rz);
    mesh(new THREE.CylinderGeometry(0.75, 0.8, 7, 6), 0x7a7068, 0, 3.5, 0, s);
    mesh(new THREE.ConeGeometry(1.05, 3, 6), 0x33262a, 0, 8.5, 0, s);
    for (let k = 0; k < 3; k++) box(0.18, 0.6, 0.1, 0x201810, 0, 2 + k * 1.6, 0.75, s);
  }
  const arms = [-1, 1].map((s) => { const sh = grp(torso, s * 3.1, 6.6, 0.2); box(1.4, 4.4, 1.4, 0x4a1e3a, 0, -2.2, 0, sh); const el = grp(sh, 0, -4.4, 0); box(1.2, 4.2, 1.2, 0xa09080, 0, -2.1, 0, el); const hand = grp(el, 0, -4.5, 0.3); box(2.4, 0.7, 2.8, 0xa09080, 0, 0, 0.4, hand); for (let f = 0; f < 4; f++) box(0.45, 0.4, 1.4, 0x908070, -0.85 + f * 0.57, -0.1, 2.3, hand); return { sh, el, hand }; });
  const hpR = plate(arms[1].hand, 0, -0.5, 0.4, 1.0), hpL = plate(arms[0].hand, 0, -0.5, 0.4, 1.0); // 손등 판
  for (const h of [hpR, hpL]) { h.g.rotation.x = Math.PI / 2; h.hr.copy(h.g.rotation); }
  const cp = plate(crown, 0, 0.1, 1.05, 1.1);
  const HH = steps(4.9, 7.3, 0.4), CHH = steps(14.8, 18.4, 0.4);
  const plates: PlateUse[] = [{ p: hpR, at: 7.55, hits: HH }, { p: cp, at: 18.5, hits: CHH }, { p: hpL }, { p: plate(torso, 0, 5.0, 3.0, 1.2) }];
  const circ = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.1, 2.6, 32), glowMat(0xff3010, 0.4)); m.rotation.x = -Math.PI / 2; m.position.set(s * 5.3, 0.05, 1.1); g.add(m); return m; }); // 손바닥 예고
  return {
    g, LOOP: 24, plates, zoom: 0.36, size: 0.85, // 국왕만 더 줄인다(사용자 2026-12-01): 15m × 0.7 × 0.85 ≈ 8.9m, 종지기(8.4m)보다 조금 크게
    pose(t) {
      const slump = span(t, 13.4, 14.6) * (1 - span(t, 19, 21));
      const lean = keys([[0, 0.5], [2.4, 0.15]], t) + slump * 1.2;
      torso.rotation.x = lean;
      const theta = lerp(-0.72, -0.15, slump);
      const both = keys([[11.4, 0], [12.4, 1], [12.8, 2], [19.2, 2], [20.4, 0]], t);
      const one = keys([[2.6, 0], [4.0, 1], [4.4, 2], [8.0, 2], [9.0, 0]], t);
      const sx = (v: number) => (v <= 1 ? lerp(-0.3, -2.7, v) : lerp(-2.7, theta - lean, v - 1));
      arms[1].sh.rotation.x = sx(Math.max(one, both));
      arms[0].sh.rotation.x = sx(both);
      arms[1].sh.rotation.z = 0.28;
      arms[0].sh.rotation.z = -0.28;
      arms.forEach((a, i) => { a.el.rotation.x = -0.1; a.hand.rotation.x = lerp(0.2, 0.75, clamp((i ? Math.max(one, both) : both) - 1)); });
      circ[1].visible = (t > 2.6 && t < 4.4) || (t > 11.4 && t < 12.8);
      circ[0].visible = t > 11.4 && t < 12.8;
      circ.forEach((c) => c.scale.setScalar(0.6 + 0.4 * Math.abs(Math.sin(t * 6))));
      if (once(t, 4.4) || once(t, 12.8)) rumble(0.15);
      if (once(t, 14.4)) rumble(0.1);
      scab.scale.setScalar(keys([[8, 3], [11, 10], [22, 10], [24, 3]], t));
      scabM.emissiveIntensity = 0.15 + 0.1 * Math.sin(t * 3);
    },
  };
}

const MAKE: Record<RaidKind, () => Boss> = { smith, bell: bellRinger, guard: guardCaptain, king };

// ---- 미리보기: 한 번에 하나, 주인공 뒤(카메라 반대쪽 대각선)에 세우고 시안의 공략 순서를 되풀이한다 ----
let cur: { kind: RaidKind; b: Boss; t: number } | null = null;
export const raidShown = () => cur?.kind ?? null;
// 카메라: 보스가 있으면 줌, 없으면 null
export const raidView = () => (cur ? { zoom: Math.min(1, cur.b.zoom / (RAID_SCALE * (cur.b.size ?? 1))) } : null);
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
