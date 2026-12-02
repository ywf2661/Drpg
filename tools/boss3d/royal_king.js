// 3막 국왕(사람 크기, 퍼레이드·잔치·도망 행렬의 NPC) 시트판. 레이드 보스(거인)는 render/raidfx.ts king()의 실시간 3D다.
// 붉은 왕의 망토(땅까지), 흰 담비털 깃·단(검은 점), 보석 박힌 금관, 흰 수염, 금빛 홀, 목에 금사슬. 복선: 왼손 손끝이 검다(잔치에서 근위대장이 "폐하께서 손을 자꾸 문지르신다").
// 시트 하나: npc_king(stance·move)
import { THREE, root, start } from './kit.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const tex = (n, paint) => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  paint(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const velvetT = tex(128, (x, n) => {
  x.fillStyle = '#8a1420'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '40,0,8' : '200,60,70'},${rnd() * 0.18})`; x.fillRect(rnd() * n, rnd() * n, 2, 6); }
  x.fillStyle = '#e0b84a'; x.fillRect(0, n - 8, n, 8); // 금실 단
  for (let i = 0; i < 6; i++) { x.fillStyle = '#e8c860'; x.beginPath(); x.arc(10 + i * 22, 40 + (i % 2) * 40, 3, 0, 7); x.fill(); }
});
const ermineT = tex(64, (x, n) => {
  x.fillStyle = '#f2efe6'; x.fillRect(0, 0, n, n);
  x.fillStyle = '#111';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const [px, py] = [c * 16 + (r % 2) * 8 + 4, r * 16 + 5]; x.fillRect(px, py, 3, 6); x.fillRect(px - 2, py, 7, 2); }
});
const S = (map, color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ map, color, roughness: rough, metalness: metal, side: THREE.DoubleSide });
const mVelvet = S(velvetT, 0xffffff, 0.9), mErmine = S(ermineT, 0xffffff, 0.95), mGold = S(null, 0xe8c050, 0.3, 0.6), mSkin = S(null, 0xd8a888, 0.8);
const mBeard = S(null, 0xeeeae4, 1), mTunic = S(null, 0xd8c8a0, 0.8), mShoe = S(null, 0x3a2418, 0.7), mDark = new THREE.MeshStandardMaterial({ color: 0x141016, emissive: 0x501010, emissiveIntensity: 0.4 });
const gem = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, roughness: 0.2 });

const mesh = (geo, m, x, y, z, p) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
const cyl = (r0, r1, h, m, x, y, z, p, seg = 14) => mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m, x, y, z, p);
const ball = (r, m, x, y, z, p) => mesh(new THREE.SphereGeometry(r, 14, 10), m, x, y, z, p);
const grp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

const body = grp(root);
const hip = grp(body, 0, 0.92, 0);
// 다리(망토 밑으로 신발만 보인다)
const legs = [-1, 1].map((s) => {
  const th = grp(hip, s * 0.11, 0, 0);
  cyl(0.08, 0.07, 0.46, mTunic, 0, -0.23, 0, th);
  const kn = grp(th, 0, -0.46, 0);
  cyl(0.07, 0.06, 0.42, mTunic, 0, -0.21, 0, kn);
  mesh(new THREE.CapsuleGeometry(0.06, 0.12, 4, 8), mShoe, 0, -0.44, 0.05, kn).rotation.x = Math.PI / 2;
  return { th, kn };
});
const torso = grp(hip, 0, 0, 0);
// 겉옷(배가 조금 나온 노왕)
mesh(new THREE.LatheGeometry([[0.2, -0.05], [0.28, 0.15], [0.3, 0.35], [0.26, 0.55], [0.14, 0.66]].map(([r, y]) => new THREE.Vector2(r, y)), 16), mTunic, 0, 0, 0, torso);
mesh(new THREE.TorusGeometry(0.28, 0.03, 6, 20), mGold, 0, 0.12, 0, torso).rotation.x = Math.PI / 2;
// 망토: 어깨에서 땅까지 퍼지는 원뿔(앞이 갈라져 겉옷이 보인다)
const cape = grp(torso, 0, 0.62, -0.02);
const capeMesh = grp(cape, 0, 0, -0.02);
mesh(new THREE.CylinderGeometry(0.3, 0.52, 1.5, 24, 1, true), mVelvet, 0, -0.76, 0, capeMesh); // 앞까지 닫힌 망토
mesh(new THREE.CylinderGeometry(0.525, 0.535, 0.1, 24, 1, true), mErmine, 0, -1.47, 0, capeMesh); // 단의 담비털
for (const s of [-1, 1]) { const b = mesh(new THREE.BoxGeometry(0.07, 1.45, 0.03), mErmine, s * 0.05, -0.74, 0.41, capeMesh); b.rotation.x = -0.15; b.rotation.z = s * 0.12; } // 앞섶의 담비털 띠
// 담비털 깃과 금사슬
mesh(new THREE.TorusGeometry(0.24, 0.08, 8, 24), mErmine, 0, 0.62, 0, torso).rotation.x = Math.PI / 2;
const chain = mesh(new THREE.TorusGeometry(0.17, 0.015, 6, 24, Math.PI), mGold, 0, 0.5, 0.17, torso);
chain.rotation.set(0.35, 0, Math.PI);
ball(0.05, gem(0x2a60ff), 0, 0.34, 0.23, torso);
// 머리: 얼굴·흰 수염·금관
const head = grp(torso, 0, 0.74, 0.02);
ball(0.13, mSkin, 0, 0.1, 0, head);
mesh(new THREE.ConeGeometry(0.11, 0.26, 10), mBeard, 0, -0.04, 0.07, head).rotation.x = Math.PI + 0.25;
ball(0.115, mBeard, 0, 0.16, -0.02, head).scale.set(1.05, 0.7, 1.05); // 흰 머리칼
for (const s of [-1, 1]) ball(0.02, S(null, 0x2a1a14), s * 0.045, 0.13, 0.115, head);
const crown = grp(head, 0, 0.23, 0);
cyl(0.12, 0.115, 0.08, mGold, 0, 0, 0, crown, 16);
for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const p = mesh(new THREE.ConeGeometry(0.03, 0.09, 4), mGold, Math.sin(a) * 0.11, 0.08, Math.cos(a) * 0.11, crown); p.rotation.y = a; ball(0.018, gem([0xff2040, 0x20a0ff, 0x30e060][i % 3]), Math.sin(a) * 0.118, 0.01, Math.cos(a) * 0.118, crown); }
ball(0.06, S(null, 0x8a1420, 0.9), 0, 0.05, 0, crown); // 관 안 붉은 벨벳
// 팔: 망토 소매(넓은 벨벳) + 손. 오른손 홀, 왼손 손끝이 검다
const arm = (s) => {
  const sh = grp(torso, s * 0.27, 0.56, 0);
  cyl(0.07, 0.11, 0.34, mVelvet, 0, -0.17, 0, sh);
  const el = grp(sh, 0, -0.33, 0);
  cyl(0.09, 0.12, 0.28, mVelvet, 0, -0.13, 0, el);
  mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 16), mErmine, 0, -0.27, 0, el).rotation.x = Math.PI / 2;
  const hand = grp(el, 0, -0.32, 0);
  ball(0.05, s < 0 ? mDark : mSkin, 0, 0, 0, hand);
  return { sh, el, hand };
};
const L = arm(-1), R = arm(1);
const scepter = grp(R.hand, 0, 0, 0);
cyl(0.018, 0.018, 0.75, mGold, 0, 0.18, 0, scepter, 8);
ball(0.05, mGold, 0, 0.57, 0, scepter);
ball(0.035, gem(0xff2040), 0, 0.63, 0, scepter);

function pose(anim, t) {
  const walk = anim === 'move';
  const ph = walk ? Math.sin(t * Math.PI * 2) : 0;
  hip.position.y = 0.92 + (walk ? Math.abs(Math.cos(t * Math.PI * 2)) * 0.03 : Math.sin(t * Math.PI * 2) * 0.008);
  legs.forEach((l, i) => { const s = i ? -1 : 1; l.th.rotation.x = s * ph * 0.45; l.kn.rotation.x = Math.max(0, -s * ph) * 0.6; });
  torso.rotation.set(walk ? 0.12 : 0.02, walk ? ph * 0.06 : 0, 0);
  head.rotation.x = walk ? -0.05 : Math.sin(t * Math.PI * 2) * 0.02;
  capeMesh.rotation.x = walk ? -0.12 - Math.abs(ph) * 0.05 : 0; // 걸으면 망토 자락이 뒤로 날린다
  R.sh.rotation.set(walk ? -0.3 + ph * 0.25 : -0.25, 0, 0.12); R.el.rotation.x = walk ? -0.9 : -1.0; R.hand.rotation.x = 1.0; // 홀을 세워 든다
  // 왼손은 오른손 손목께로 모아 문지른다(서 있을 때) / 걸을 땐 흔든다
  if (walk) { L.sh.rotation.set(-ph * 0.3, 0, -0.1); L.el.rotation.x = -0.4; }
  else { const rub = Math.sin(t * Math.PI * 6) * 0.08; L.sh.rotation.set(-0.5, 0.4 + rub, -0.35); L.el.rotation.set(-1.3, 0, 0); }
}
start(pose);
