// 3막 레이드 보스 「근위대장」 시트판(설계: docs/superpowers/specs/2026-12-01-act3-flight-design.md 3절, 무대 기믹 ① 운하로 돌진).
// 사람 크기(키 약 2.1m) 판금 기사: 왕실 푸른 겉옷에 금빛 테, 연 모양 방패, 장검. 감염: 겉옷·목덜미에 번진 검은 딱지, 투구 눈구멍의 붉은 빛.
// 시트 둘: raid_guard(stance·move·attack=칼 휘두르기·hit=휘청·die=무릎 꿇고 칼에 기댐), raid_guard_skill(charge=방패 돌진, crawl=물가로 기어 나옴, prone=엎드려 헐떡임, rise=일어남)
// 엎드린 동작은 몸 전체(body)를 앞(+Z)으로 눕힌다 — 광산 감독관처럼 서 있는 그림을 땅에 묻지 않는다(사용자 2026-12-02)
import { THREE, root, start } from './kit.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const lerp = (a, b, k) => a + (b - a) * k;
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const tex = (n, paint) => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  paint(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
// 왕실 겉옷: 짙은 파랑, 금빛 테, 검은 딱지 얼룩
const tabardT = tex(128, (x, n) => {
  x.fillStyle = '#1f2f78'; x.fillRect(0, 0, n, n);
  x.fillStyle = '#d8b040'; x.fillRect(0, 0, 8, n); x.fillRect(n - 8, 0, 8, n); x.fillRect(0, n - 10, n, 10);
  x.fillStyle = '#e8c860'; x.beginPath(); x.moveTo(n / 2, 30); x.lineTo(n / 2 + 16, 52); x.lineTo(n / 2, 74); x.lineTo(n / 2 - 16, 52); x.fill(); // 왕실 문장
  for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(8,6,10,${0.6 + rnd() * 0.35})`; x.beginPath(); x.arc(rnd() * n, 60 + rnd() * 68, 3 + rnd() * 9, 0, 7); x.fill(); }
});
const steelT = tex(64, (x, n) => {
  x.fillStyle = '#a8b0bc'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 50; i++) { x.strokeStyle = rnd() < 0.5 ? 'rgba(60,64,74,0.5)' : 'rgba(230,236,245,0.5)'; x.beginPath(); const [a, b] = [rnd() * n, rnd() * n]; x.moveTo(a, b); x.lineTo(a + (rnd() - 0.5) * 14, b + (rnd() - 0.5) * 4); x.stroke(); }
  for (let i = 0; i < 10; i++) { x.fillStyle = `rgba(10,8,12,${0.4 + rnd() * 0.4})`; x.fillRect(rnd() * n, rnd() * n, 3 + rnd() * 6, 2 + rnd() * 5); }
});
const shieldT = tex(128, (x, n) => {
  x.fillStyle = '#1f2f78'; x.fillRect(0, 0, n, n);
  x.fillStyle = '#d8b040'; x.fillRect(n / 2 - 7, 10, 14, n - 20); x.fillRect(16, n / 2 - 22, n - 32, 14); // 금빛 십자
  x.strokeStyle = '#c8ccd4'; x.lineWidth = 10; x.strokeRect(5, 5, n - 10, n - 10);
  for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(8,6,10,${0.5 + rnd() * 0.4})`; x.beginPath(); x.arc(rnd() * n, n * 0.5 + rnd() * n * 0.5, 4 + rnd() * 10, 0, 7); x.fill(); }
});
const S = (map, color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ map, color, roughness: rough, metalness: metal });
const mSteel = S(steelT, 0xffffff, 0.4, 0.3), mDark = S(null, 0x3a3e4a, 0.5, 0.3), mTabard = S(tabardT, 0xffffff, 0.85), mGold = S(null, 0xd8b040, 0.35, 0.8);
const mLeather = S(null, 0x3a2618, 0.9), mShield = S(shieldT, 0xffffff, 0.6, 0.2), mBlade = S(null, 0xe8eef6, 0.25, 0.4), mPlume = S(null, 0x9a1820, 0.9);
const mScab = new THREE.MeshStandardMaterial({ color: 0x0e0c12, emissive: 0xc0302a, emissiveIntensity: 0.2, flatShading: true });
const mEye = new THREE.MeshBasicMaterial({ color: 0xff3a2a });

const mesh = (geo, m, x, y, z, p) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
const box = (w, h, d, m, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
const cyl = (r0, r1, h, m, x, y, z, p, seg = 12) => mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m, x, y, z, p);
const ball = (r, m, x, y, z, p) => mesh(new THREE.SphereGeometry(r, 14, 10), m, x, y, z, p);
const grp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

const body = grp(root);
const hip = grp(body, 0, 1.0, 0);
// 다리: 넓적다리 → 무릎 → 정강이(판금) → 장화
const legs = [-1, 1].map((s) => {
  const th = grp(hip, s * 0.17, 0, 0);
  cyl(0.12, 0.1, 0.48, mSteel, 0, -0.24, 0, th);
  const kn = grp(th, 0, -0.48, 0);
  ball(0.1, mSteel, 0, 0, 0.04, kn);
  cyl(0.1, 0.08, 0.44, mSteel, 0, -0.22, 0, kn);
  box(0.16, 0.1, 0.3, mDark, 0, -0.47, 0.06, kn);
  return { th, kn };
});
// 몸통: 흉갑 + 겉옷(앞·뒤 자락) + 허리띠
const torso = grp(hip, 0, 0.02, 0);
const prof = [[0.2, 0], [0.26, 0.12], [0.3, 0.35], [0.33, 0.55], [0.3, 0.68], [0.14, 0.74]].map(([r, y]) => new THREE.Vector2(r, y));
mesh(new THREE.LatheGeometry(prof, 16), mSteel, 0, 0, 0, torso).scale.set(1, 1, 0.8);
box(0.5, 0.7, 0.04, mTabard, 0, 0.12, 0.25, torso); // 앞자락(허벅지까지)
box(0.5, 0.7, 0.04, mTabard, 0, 0.12, -0.25, torso).rotation.y = Math.PI;
const flapF = box(0.42, 0.42, 0.03, mTabard, 0, -0.32, 0.24, torso); // 아래 자락
const flapB = box(0.42, 0.42, 0.03, mTabard, 0, -0.32, -0.24, torso);
mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 20), mLeather, 0, 0.0, 0, torso).rotation.x = Math.PI / 2;
box(0.08, 0.06, 0.03, mGold, 0, 0.0, 0.27, torso);
// 목가리개·감염(목덜미로 번진 딱지)
cyl(0.13, 0.16, 0.1, mDark, 0, 0.76, 0, torso);
for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, y = 0.4 + rnd() * 0.38; const s = mesh(new THREE.IcosahedronGeometry(0.035 + rnd() * 0.04, 0), mScab, Math.sin(a) * 0.27, y, Math.cos(a) * 0.22, torso); s.scale.z = 0.5; s.lookAt(0, y, 0); }
// 머리: 큰 투구(눈 틈의 붉은 빛) + 붉은 깃털 장식
const head = grp(torso, 0, 0.82, 0.02);
mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.3, 14), mSteel, 0, 0.14, 0, head);
mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mSteel, 0, 0.29, 0, head);
box(0.24, 0.03, 0.02, mEye, 0, 0.17, 0.155, head); // 눈 틈
box(0.03, 0.12, 0.02, mDark, 0, 0.06, 0.16, head);
const plume = grp(head, 0, 0.42, -0.02);
for (let i = 0; i < 5; i++) mesh(new THREE.SphereGeometry(0.06 - i * 0.005, 8, 6), mPlume, 0, 0.02 - i * 0.015, -i * 0.07, plume).scale.set(0.7, 1, 1.4);
// 팔: 어깨받이 → 위팔 → 팔꿈치 → 아래팔·장갑
const arm = (s) => {
  const sh = grp(torso, s * 0.36, 0.62, 0);
  mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mSteel, 0, 0.02, 0, sh).scale.set(1.2, 0.9, 1.1);
  mesh(new THREE.TorusGeometry(0.14, 0.02, 6, 16, Math.PI), mGold, 0, 0.03, 0, sh).rotation.y = Math.PI / 2;
  cyl(0.08, 0.07, 0.32, mSteel, 0, -0.17, 0, sh);
  const el = grp(sh, 0, -0.34, 0);
  ball(0.075, mDark, 0, 0, 0, el);
  cyl(0.07, 0.065, 0.3, mSteel, 0, -0.15, 0, el);
  const hand = grp(el, 0, -0.32, 0);
  ball(0.07, mDark, 0, 0, 0, hand);
  return { sh, el, hand };
};
const L = arm(-1), R = arm(1);
// 방패(왼팔): 연 모양 — 위는 넓고 아래로 뾰족
const shield = grp(L.el, -0.06, -0.18, 0.13);
const kite = new THREE.Shape();
kite.moveTo(-0.27, 0.32); kite.lineTo(0.27, 0.32); kite.quadraticCurveTo(0.3, -0.05, 0, -0.5); kite.quadraticCurveTo(-0.3, -0.05, -0.27, 0.32);
const sg = new THREE.ExtrudeGeometry(kite, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
sg.computeBoundingBox();
const uv = sg.attributes.uv; const pos = sg.attributes.position;
for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 0.3) / 0.6, (pos.getY(i) + 0.5) / 0.82);
mesh(sg, mShield, 0, 0, 0, shield);
shield.rotation.y = -0.1;
// 장검(오른손): 손잡이·가로막이·칼날
const sword = grp(R.hand, 0, 0, 0);
cyl(0.025, 0.025, 0.2, mLeather, 0, 0, 0, sword, 6).rotation.x = Math.PI / 2;
ball(0.04, mGold, 0, 0, -0.11, sword);
box(0.26, 0.04, 0.04, mGold, 0, 0, 0.1, sword);
box(0.08, 0.02, 0.95, mBlade, 0, 0, 0.58, sword);

// 기본 자세: 방패를 앞에, 칼은 낮게
function base(walk = -1, w = 0) {
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  hip.position.set(0, 1.0, 0);
  hip.rotation.set(0, 0, 0);
  torso.rotation.set(0.08, 0, 0);
  head.rotation.set(0, 0, 0);
  const ph = walk >= 0 ? Math.sin(walk * Math.PI * 2) : 0;
  legs.forEach((l, i) => { const s = i ? -1 : 1; l.th.rotation.set(s * ph * w, 0, 0); l.kn.rotation.set(Math.max(0, -s * ph) * w * 1.2, 0, 0); });
  hip.position.y += walk >= 0 ? Math.abs(Math.cos(walk * Math.PI * 2)) * 0.04 * w : 0;
  L.sh.rotation.set(-0.5, 0, 0.15); L.el.rotation.set(-0.9, 0, 0);
  R.sh.rotation.set(0.2 - ph * 0.3 * w, 0, -0.2); R.el.rotation.set(-0.5, 0, 0); R.hand.rotation.set(0.9, 0, 0);
  flapF.rotation.x = flapB.rotation.x = 0;
}
// 엎드림: 몸 전체를 앞으로 눕힌다(머리가 +Z, 배가 땅). k = 0 선 자세 → 1 납작
function lie(k) {
  const a = ease(k) * Math.PI / 2;
  body.rotation.x = a;
  body.position.y = Math.sin(a) * 0.3;
  body.position.z = -Math.sin(a) * 1.0; // 몸 가운데(엉덩이 언저리)를 발밑 원점에 둔다
}

function pose(anim, t) {
  if (anim === 'stance') { base(); hip.position.y -= 0.03 + Math.sin(t * Math.PI * 2) * 0.015; torso.rotation.x += Math.sin(t * Math.PI * 2) * 0.03; legs.forEach((l) => (l.kn.rotation.x = 0.15)); }
  else if (anim === 'move') base(t, 0.55);
  else if (anim === 'attack') {
    // 칼 휘두르기: 오른쪽 뒤로 감았다가(0~0.45) → 앞을 가로질러 쓸고(0.45~0.65) → 거둔다
    base();
    const wind = ease(t / 0.45), sw = ease((t - 0.45) / 0.2), back = ease((t - 0.65) / 0.35);
    torso.rotation.y = lerp(lerp(0, 0.8, wind), -0.9, sw) * (1 - back);
    R.sh.rotation.set(lerp(-0.3, -1.3, wind) * (1 - back), 0, lerp(lerp(-0.2, -1.2, wind), 0.4, sw) * (1 - back) - 0.2 * back);
    R.el.rotation.x = lerp(-0.4, -0.1, sw);
    R.hand.rotation.set(1.4, lerp(0.6, -0.4, sw), 0);
    legs[0].th.rotation.x = -0.35 * Math.max(wind - sw, 0); legs[1].th.rotation.x = 0.35 * Math.max(wind - sw, 0);
  } else if (anim === 'hit') { base(); const k = Math.sin(t * Math.PI); torso.rotation.x -= 0.35 * k; hip.position.z = -0.12 * k; head.rotation.x = -0.3 * k; L.sh.rotation.x = -0.2; }
  else if (anim === 'die') {
    // 무릎을 꿇고 칼을 땅에 꽂아 기댄다(완전히 눕지 않는다 — 다리 끊기 장면에서 그 자리에 남는다)
    base();
    const k = ease(t / 0.6), s = ease((t - 0.55) / 0.45);
    hip.position.y = lerp(1.0, 0.55, k);
    legs[0].th.rotation.x = -1.4 * k; legs[0].kn.rotation.x = 1.4 * k;
    legs[1].th.rotation.x = 0.3 * k; legs[1].kn.rotation.x = 1.9 * k;
    torso.rotation.x = 0.08 + 0.5 * k + 0.25 * s;
    head.rotation.x = 0.5 * s;
    R.sh.rotation.set(-1.0 * k, 0, 0); R.el.rotation.x = -0.2; R.hand.rotation.set(-1.4 * k + 0.9 * (1 - k), 0, 0); // 칼끝이 땅으로
    L.sh.rotation.set(-0.2, 0, 0.5 * k); L.el.rotation.x = -0.4;
  } else if (anim === 'charge') {
    // 방패를 앞세우고 몸을 숙여 달린다
    base(t, 0.9);
    torso.rotation.x = 0.45; hip.position.y -= 0.08;
    L.sh.rotation.set(-1.2, 0, 0.05); L.el.rotation.x = -0.5; shield.rotation.y = 0.2;
    R.sh.rotation.set(0.6, 0, -0.3); R.el.rotation.x = -0.3; R.hand.rotation.set(1.6, 0, 0);
  } else if (anim === 'crawl' || anim === 'prone') {
    // 물에서 기어 나옴(팔로 끌어당기며 엎드린다) → 엎드려 헐떡임
    base();
    const k = anim === 'crawl' ? t : 1;
    lie(anim === 'crawl' ? 0.55 + 0.45 * ease(t) : 1);
    torso.rotation.x = 0;
    const pull = anim === 'crawl' ? Math.sin(t * Math.PI * 2) : 0;
    L.sh.rotation.set(-2.6 - pull * 0.4, 0, 0.3); L.el.rotation.x = -0.6 + pull * 0.4; shield.rotation.y = 0.6;
    R.sh.rotation.set(-2.6 + pull * 0.4, 0, -0.3); R.el.rotation.x = -0.6 - pull * 0.4; R.hand.rotation.set(Math.PI / 2, 0, 0); // 칼은 팔을 따라 눕는다
    legs.forEach((l, i) => { l.th.rotation.x = (i ? 0.15 : -0.1) * k; l.kn.rotation.x = 0.4 * k + (anim === 'crawl' ? Math.max(0, (i ? 1 : -1) * pull) * 0.5 : 0); });
    if (anim === 'prone') { const b = Math.sin(t * Math.PI * 2); torso.rotation.x = -0.04 * b; head.rotation.x = -0.25 + 0.1 * b; body.position.y += 0.02 * Math.max(0, b); }
  } else if (anim === 'rise') {
    // 일어남: 엎드림 → 무릎 → 선다
    base();
    const up = ease(t);
    lie(1 - up);
    const kneel = Math.sin(Math.PI * clamp(t * 1.2)) * 1.0;
    legs[0].th.rotation.x = -kneel; legs[0].kn.rotation.x = kneel * 1.2;
    legs[1].th.rotation.x = 0.2 * kneel; legs[1].kn.rotation.x = kneel * 1.4;
    hip.position.y = 1.0 - 0.35 * kneel;
    L.sh.rotation.set(lerp(-2.4, -0.5, up), 0, 0.2); R.sh.rotation.set(lerp(-2.0, 0.2, up), 0, -0.2); R.hand.rotation.set(lerp(Math.PI / 2, 0.9, up), 0, 0);
  }
}
start(pose);
