// 3막 레이드 보스 「대장장이」 시트판(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 6절).
// 모형은 src/render/raidfx.ts smith()의 것을 옮겼다(9m 거인 → 키 약 2.6m 덩치, 시트 세로 한계로 굴뚝은 짧게). 검은딱지 판은 그리지 않는다(판은 게임이 빛·조각으로 보인다).
// 시트 둘: raid_smith(stance·move·attack=망치 휘두르기·hit=휘청·die), raid_smith_skill(slam=모루 내려치기, stuck=박힘→뽑기, down=고꾸라짐 — 일어서기는 거꾸로 튼다)
import { THREE, root, start } from './kit.js';

const SCALE = 0.27; // 모형 단위(raidfx 9m 기준) → m. 시트 세로 한계로 조금 작게 뽑고 게임에서 키운다(sprites.ts SKIN_SIZE)
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const lerp = (a, b, k) => a + (b - a) * k;
const span = (t, a, b) => ease((t - a) / (b - a));
const keys = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return lerp(K[i - 1][1], K[i][1], ease((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][1]; };

const tex = (n, paint, rx = 1, ry = 1) => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  paint(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const brick = tex(128, (x, n) => {
  x.fillStyle = '#3a2420'; x.fillRect(0, 0, n, n);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) { const v = 0.75 + rnd() * 0.35; x.fillStyle = `rgb(${150 * v | 0},${70 * v | 0},${52 * v | 0})`; x.fillRect(c * 32 + (r % 2) * 16 + 2, r * 16 + 2, 28, 12); }
  const gr = x.createLinearGradient(0, 0, 0, n); gr.addColorStop(0, 'rgba(10,8,8,0.75)'); gr.addColorStop(0.5, 'rgba(10,8,8,0.15)'); gr.addColorStop(1, 'rgba(10,8,8,0)'); x.fillStyle = gr; x.fillRect(0, 0, n, n);
});
const skinT = tex(128, (x, n) => {
  x.fillStyle = '#8a5e48'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${40 + rnd() * 40},${25 + rnd() * 20},20,${0.15 + rnd() * 0.25})`; x.fillRect(rnd() * n, rnd() * n, 2 + rnd() * 6, 2 + rnd() * 6); }
  x.strokeStyle = 'rgba(30,8,10,0.9)'; x.lineWidth = 2;
  for (let i = 0; i < 7; i++) { x.beginPath(); let [px, py] = [rnd() * n, rnd() * n]; x.moveTo(px, py); for (let k = 0; k < 6; k++) x.lineTo((px += (rnd() - 0.5) * 30), (py += (rnd() - 0.5) * 30)); x.stroke(); }
  x.strokeStyle = 'rgba(230,70,40,0.55)'; x.lineWidth = 1;
  for (let i = 0; i < 4; i++) { x.beginPath(); let [px, py] = [rnd() * n, rnd() * n]; x.moveTo(px, py); for (let k = 0; k < 5; k++) x.lineTo((px += (rnd() - 0.5) * 24), (py += (rnd() - 0.5) * 24)); x.stroke(); }
}, 2, 2);
const leatherT = tex(64, (x, n) => {
  x.fillStyle = '#4a3020'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(0,0,0,${rnd() * 0.25})`; x.fillRect(rnd() * n, rnd() * n, 3, 1); }
  x.strokeStyle = '#a08050'; x.setLineDash([3, 3]); x.strokeRect(4, 4, n - 8, n - 8);
});
const ironT = tex(64, (x, n) => {
  x.fillStyle = '#3c3c44'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 40; i++) { x.strokeStyle = rnd() < 0.5 ? 'rgba(20,20,24,0.8)' : 'rgba(140,140,150,0.6)'; x.beginPath(); const [a, b] = [rnd() * n, rnd() * n]; x.moveTo(a, b); x.lineTo(a + (rnd() - 0.5) * 18, b + (rnd() - 0.5) * 6); x.stroke(); }
  for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(120,50,20,${rnd() * 0.4})`; x.fillRect(rnd() * n, rnd() * n, 4, 4); }
});
const S = (map, color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ map, color, roughness: rough, metalness: metal });
const mSkin = S(skinT, 0xffffff), mLeather = S(leatherT, 0xffffff), mIron = S(ironT, 0xffffff, 0.55, 0.6), mBrick = S(brick, 0xffffff, 0.95), mWood = S(null, 0x5a3a20);
const mHot = new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff6a18, emissiveIntensity: 1.4 });
const mScab = new THREE.MeshStandardMaterial({ color: 0x141016, emissive: 0xe0402a, emissiveIntensity: 0.25, flatShading: true });
const footMat = new THREE.MeshStandardMaterial({ color: 0x2a2220, emissive: 0xff6a1a, emissiveIntensity: 0, roughness: 0.9 });
const furnace = new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff7a1a, emissiveIntensity: 1.2 });

const mesh = (geo, m, x, y, z, p) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
const box = (w, h, d, m, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
const cyl = (r0, r1, h, m, x, y, z, p, seg = 12) => mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m, x, y, z, p);
const ball = (r, m, x, y, z, p) => mesh(new THREE.SphereGeometry(r, 14, 10), m, x, y, z, p);
const grp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

const body = grp(root);
body.scale.setScalar(SCALE);
const hip = grp(body, 0, 2.6, 0);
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
const torso = grp(hip);
const prof = [[1.45, 0], [1.75, 0.5], [1.95, 1.4], [1.9, 2.3], [1.6, 3.0], [0.9, 3.35], [0.5, 3.4]].map(([r, y]) => new THREE.Vector2(r, y));
mesh(new THREE.LatheGeometry(prof, 18), mSkin, 0, 0, 0, torso);
mesh(new THREE.CylinderGeometry(1.98, 1.85, 2.2, 18, 1, true, -0.9, 1.8), new THREE.MeshStandardMaterial({ map: leatherT, side: THREE.DoubleSide, roughness: 0.9 }), 0, 0.9, 0, torso);
mesh(new THREE.TorusGeometry(1.8, 0.14, 8, 24), mLeather, 0, 0.35, 0, torso).rotation.x = Math.PI / 2;
box(0.5, 0.42, 0.14, S(null, 0xc09040, 0.4, 0.8), 0, 0.35, 1.84, torso);
box(1.25, 1.15, 0.3, furnace, 0, 1.9, 1.75, torso);
mesh(new THREE.TorusGeometry(0.72, 0.12, 8, 16, Math.PI), mIron, 0, 2.15, 1.92, torso).scale.set(1, 0.9, 1);
box(1.6, 0.18, 0.3, mIron, 0, 1.25, 1.92, torso);
for (let i = 0; i < 4; i++) cyl(0.05, 0.05, 1.05, mIron, -0.45 + i * 0.3, 1.85, 2.02, torso, 6);
for (const s of [-1, 1]) box(0.25, 2.6, 0.12, mLeather, s * 0.95, 2.0, 1.55, torso).rotation.z = s * 0.25;
ball(0.72, mSkin, 0, 3.4, 0.85, torso).scale.set(1, 0.92, 0.95);
box(1.0, 0.18, 0.3, mSkin, 0, 3.6, 1.48, torso);
for (const s of [-1, 1]) ball(0.1, new THREE.MeshBasicMaterial({ color: 0xffa040 }), s * 0.25, 3.45, 1.52, torso);
mesh(new THREE.ConeGeometry(0.62, 1.1, 10), S(null, 0x2a2420, 1), 0, 2.85, 1.25, torso).rotation.x = Math.PI + 0.35;
cyl(0.66, 0.74, 0.42, mLeather, 0, 3.92, 0.85, torso);
for (let i = 0; i < 8; i++) { const a = rnd() * 6.28, y = 0.3 + rnd() * 2.7; const s = mesh(new THREE.IcosahedronGeometry(0.22 + rnd() * 0.3, 0), mScab, Math.sin(a) * 1.75, y, Math.cos(a) * 1.75, torso); s.scale.z = 0.4; s.lookAt(0, y, 0); }
// 등뼈가 된 굴뚝(실물보다 짧게: 벽돌 다섯 마디)
const chim = grp(torso, 0, 2.6, -1.3);
chim.rotation.x = -0.15;
for (let i = 0; i < 5; i++) box(1.15, 0.55, 1.15, mBrick, (rnd() - 0.5) * 0.15, 0.3 + i * 0.56, 0, chim).rotation.y = (rnd() - 0.5) * 0.12;
box(1.25, 0.12, 1.25, mIron, 0, 1.4, 0, chim);
box(1.4, 0.3, 1.4, mIron, 0, 3.0, 0, chim);
mesh(new THREE.ConeGeometry(1.0, 0.5, 4), mIron, 0, 3.45, 0, chim).rotation.y = Math.PI / 4;
const arm = (s) => {
  const sh = grp(torso, s * 2.1, 2.8, 0.2);
  mesh(new THREE.SphereGeometry(0.85, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mIron, 0, 0.05, 0, sh).scale.set(1.1, 0.8, 1.1);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; ball(0.07, mIron, Math.sin(a) * 0.8, 0.05, Math.cos(a) * 0.8, sh); }
  cyl(0.55, 0.45, 1.9, mSkin, 0, -0.95, 0, sh);
  const el = grp(sh, 0, -1.9, 0);
  ball(0.46, mSkin, 0, 0, 0, el);
  cyl(0.48, 0.42, 1.8, mSkin, 0, -0.9, 0, el);
  cyl(0.52, 0.5, 0.8, mLeather, 0, -1.25, 0, el);
  return { sh, el };
};
const L = arm(-1), R = arm(1);
box(0.9, 0.5, 1.2, mIron, 0, -1.85, 0.2, L.el);
box(0.6, 0.45, 0.9, mIron, 0, -2.25, 0.2, L.el);
box(1.15, 0.45, 2.1, mIron, 0, -2.6, 0.35, L.el);
mesh(new THREE.ConeGeometry(0.36, 1.3, 10), mIron, 0, -2.6, 2.05, L.el).rotation.x = Math.PI / 2;
for (let k = 0; k < 4; k++) mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 10), mIron, k % 2 ? 0.1 : -0.1, -0.6 - k * 0.28, 0.48, L.el).rotation.y = k % 2 ? Math.PI / 2 : 0;
ball(0.45, mSkin, 0, -1.9, 0.2, R.el);
cyl(0.12, 0.12, 2.6, mWood, 0, -1.9, 1.2, R.el, 8).rotation.x = Math.PI / 2;
const head = grp(R.el, 0, -1.9, 2.5);
cyl(0.55, 0.55, 1.2, mIron, 0, 0, 0, head, 14).rotation.z = Math.PI / 2;
for (const x of [-0.45, 0.45]) mesh(new THREE.TorusGeometry(0.56, 0.06, 6, 16), mIron, x, 0, 0, head).rotation.y = Math.PI / 2;
mesh(new THREE.CircleGeometry(0.5, 14), mHot, 0.61, 0, 0, head).rotation.y = Math.PI / 2;

// raidfx.ts smith().pose(t)의 시간표 그대로(내려치기 2.6~4.6, 박힘 ~8.8, 뽑기 ~9.4, 휘두르기 9.4~11.4, 고꾸라짐 15.6~16.6 → 버팀 ~20.3). 앞뒤로 옮기는 것만 뺐다
function at(t, walk = -1) {
  const slump = span(t, 15.6, 16.6) * (1 - span(t, 20.4, 21.4));
  const ph = walk >= 0 ? Math.sin(walk * Math.PI * 2) : 0;
  hip.position.y = lerp(2.6, 1.9, slump) + Math.abs(ph) * 0.15;
  legs.forEach((l, i) => { const s = i ? -1 : 1; l.th.rotation.x = s * ph * 0.35 - slump * 0.6; l.kn.rotation.x = slump * 0.9; });
  const jerk = t > 15.6 && t < 20.4 ? Math.sin(t * 9) * 0.05 : 0;
  torso.rotation.x = lerp(0.15, 0.95, slump) + keys([[4.2, 0], [4.6, 0.3], [8.8, 0.3], [9.4, 0]], t) + jerk;
  torso.rotation.y = keys([[9.4, 0], [10.1, 0.7], [10.6, -1.0], [11.4, 0]], t);
  L.sh.rotation.x = keys([[2.6, -0.2], [4.2, -2.7], [4.6, -1.0], [8.8, -1.0], [9.4, -0.2]], t) - slump * 0.6 + (walk >= 0 ? ph * 0.25 : 0);
  L.sh.rotation.z = -0.15;
  R.sh.rotation.x = keys([[11.8, -0.2], [12.7, -2.6], [13.0, -1.0], [13.8, -0.2]], t) - slump * 0.6 - (walk >= 0 ? ph * 0.25 : 0);
  R.sh.rotation.z = keys([[9.4, 0.15], [10.1, 1.3], [10.9, 1.3], [11.4, 0.15]], t);
  L.el.rotation.x = R.el.rotation.x = -0.25;
  footMat.emissiveIntensity = 0;
  hip.position.x = 0;
}

function pose(anim, t) {
  torso.rotation.z = 0;
  if (anim === 'stance') { at(1.0); hip.position.y += Math.sin(t * Math.PI * 2) * 0.06; torso.rotation.x += Math.sin(t * Math.PI * 2) * 0.03; }
  else if (anim === 'move') at(1.0, t);
  else if (anim === 'attack') at(9.4 + t * 2.0);
  else if (anim === 'hit') at(15.6 + 0.45 * Math.sin(t * Math.PI));
  else if (anim === 'slam') at(2.6 + t * 2.0);
  else if (anim === 'stuck') { at(4.6 + t * 4.8); if (t < 0.85) torso.rotation.z = Math.sin(t * 40) * 0.03; } // 박힌 모루를 버둥대며 당긴다
  else if (anim === 'down') at(15.6 + t * 1.0), (footMat.emissiveIntensity = 1); // 쇳물에 굳은 장화가 달아오른다
  else if (anim === 'die') {
    const k = ease((t - 0.45) / 0.55);
    at(15.6 + Math.min(1, t * 2.2) * 0.5); // 반쯤 무너진다(다 고꾸라지면 기본 시트 칸이 세로 한계를 넘는다)
    hip.position.y -= k * 0.35; // 더 내려앉으면 모루가 땅 밑으로 꺼져 칸이 길어진다
    torso.rotation.x += k * 0.3;
    furnace.emissiveIntensity = lerp(1.2, 0.1, k); // 화덕 불이 꺼진다
    return;
  }
  furnace.emissiveIntensity = 1.2;
}
start(pose);
