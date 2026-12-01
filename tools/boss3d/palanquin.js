// 3막 왕도 퍼레이드 가마(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md 1절). 움직이지 않는 소품이라 동작은 stance 한 장, 8방향.
// 앞 = +Z(가는 방향). 사방이 트인 닫집 가마: 칠기 받침대에 금 테·덩굴무늬 앞판, 벨벳 방석과 높은 등받이, 꼬인 기둥 넷,
// 붉은 둥근 지붕에 금 갈빗대와 왕관 꼭지, 처마 둘레 물결 술 장식, 모서리 술, 기둥에 묶어 걷은 휘장, 가마채 둘(끝에 금 덮개).
// 바닥판 높이 FLOOR(m) — 게임은 가마에 탄 주인공을 이만큼 들어 올린다(render/parade.ts LITTER_SEAT).
import { THREE, root, mk, start } from './kit.js';

const FLOOR = 0.62;
const [HW, HD] = [0.58, 0.78]; // 받침대 반폭(x)·반길이(z)
const TOP = 2.3; // 기둥 위(처마)

// 천 질감: 세로 주름 그늘 + 작은 금실 마름모 무늬
function fabric(base, gold) {
  const n = 128, c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d');
  x.fillStyle = base;
  x.fillRect(0, 0, n, n);
  for (let i = 0; i < n; i++) {
    x.fillStyle = `rgba(0,0,0,${0.18 + 0.18 * Math.sin((i / n) * Math.PI * 8)})`;
    x.fillRect(i, 0, 1, n);
  }
  x.strokeStyle = gold;
  x.lineWidth = 1;
  for (let k = 0; k < 4; k++)
    for (let j = 0; j < 4; j++) {
      const [cx, cy] = [k * 32 + 16, j * 32 + 16];
      x.beginPath();
      x.moveTo(cx, cy - 6), x.lineTo(cx + 5, cy), x.lineTo(cx, cy + 6), x.lineTo(cx - 5, cy), x.closePath();
      x.stroke();
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const M = {
  lacquer: new THREE.MeshStandardMaterial({ color: 0x8c1414, roughness: 0.35, metalness: 0.1 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x3a1408, roughness: 0.6 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe0ad3c, roughness: 0.3, metalness: 0.85 }),
  velvet: new THREE.MeshStandardMaterial({ color: 0x7a1030, roughness: 0.9 }),
  roof: new THREE.MeshStandardMaterial({ color: 0xb01e1e, map: fabric('#b01e1e', 'rgba(255,210,90,0.8)'), roughness: 0.7, side: THREE.DoubleSide }),
  drape: new THREE.MeshStandardMaterial({ color: 0xf2e2c0, map: fabric('#f2e2c0', 'rgba(200,150,40,0.9)'), roughness: 0.8, side: THREE.DoubleSide }),
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const corners = [[-HW, -HD], [HW, -HD], [-HW, HD], [HW, HD]];

// 받침대: 칠기 상자 + 위아래 금 테 + 앞판 덩굴무늬(금 고리 셋)
root.add(mk(box(HW * 2, 0.22, HD * 2), M.lacquer, [0, FLOOR - 0.11, 0]));
for (const y of [FLOOR, FLOOR - 0.22]) root.add(mk(box(HW * 2 + 0.06, 0.04, HD * 2 + 0.06), M.gold, [0, y, 0]));
for (const [x, s] of [[-0.3, 0.09], [0, 0.11], [0.3, 0.09]]) root.add(mk(new THREE.TorusGeometry(s, 0.015, 6, 16), M.gold, [x, FLOOR - 0.11, HD + 0.012]));
root.add(mk(box(HW * 2, 0.05, HD * 2), M.dark, [0, FLOOR - 0.3, 0])); // 밑받침 그늘
// 가마채: 받침대 양옆, 앞뒤로 길게. 끝에 금 덮개
for (const sx of [-1, 1]) {
  root.add(mk(new THREE.CylinderGeometry(0.05, 0.05, 3.3, 8), M.dark, [sx * (HW + 0.07), FLOOR - 0.14, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
  for (const sz of [-1, 1]) root.add(mk(new THREE.SphereGeometry(0.075, 10, 8), M.gold, [sx * (HW + 0.07), FLOOR - 0.14, sz * 1.66]));
}
// 방석·등받이(뒤쪽): 벨벳 방석, 금 테 등받이, 꼭대기 장식
root.add(mk(new THREE.CylinderGeometry(0.32, 0.34, 0.12, 16), M.velvet, [0, FLOOR + 0.07, -0.2], [1.3, 1, 1]));
root.add(mk(box(0.86, 0.7, 0.08), M.velvet, [0, FLOOR + 0.45, -HD + 0.12]));
root.add(mk(box(0.92, 0.05, 0.1), M.gold, [0, FLOOR + 0.82, -HD + 0.12]));
root.add(mk(new THREE.SphereGeometry(0.07, 10, 8), M.gold, [0, FLOOR + 0.9, -HD + 0.12]));
// 기둥: 금 마디와 칠기 마디를 번갈아 쌓아 꼬인 기둥처럼
for (const [x, z] of corners) {
  const n = 9, h = (TOP - FLOOR) / n;
  for (let i = 0; i < n; i++) root.add(mk(new THREE.CylinderGeometry(0.045, 0.045, h, 6), i % 2 ? M.gold : M.lacquer, [x, FLOOR + h * (i + 0.5), z], [1, 1, 1], [0, i * 0.5, 0]));
  root.add(mk(new THREE.SphereGeometry(0.06, 8, 6), M.gold, [x, TOP, z]));
}
// 처마: 금 테 둘레 + 물결 술 장식(작은 반구가 처마를 따라 매달림)
root.add(mk(box(HW * 2 + 0.24, 0.07, HD * 2 + 0.24), M.gold, [0, TOP + 0.02, 0]));
const scallop = new THREE.SphereGeometry(0.075, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
for (const [ax, az, len, along] of [[0, HD + 0.12, HW * 2 + 0.24, 'x'], [0, -HD - 0.12, HW * 2 + 0.24, 'x'], [HW + 0.12, 0, HD * 2 + 0.24, 'z'], [-HW - 0.12, 0, HD * 2 + 0.24, 'z']]) {
  const k = Math.round(len / 0.15);
  for (let i = 0; i < k; i++) {
    const o = -len / 2 + (i + 0.5) * (len / k);
    root.add(mk(scallop, i % 2 ? M.roof : M.gold, along === 'x' ? [o, TOP - 0.01, az] : [ax, TOP - 0.01, o], [1, 1.3, 1]));
  }
}
// 지붕: 네모난 둥근 지붕(구를 납작하게) + 금 갈빗대 넷 + 왕관 꼭지
root.add(mk(new THREE.SphereGeometry(1, 4, 6, Math.PI / 4, Math.PI * 2, 0, Math.PI / 2), M.roof, [0, TOP + 0.05, 0], [(HW + 0.12) * 1.42, 0.55, (HD + 0.12) * 1.42]));
for (const [x, z] of corners) {
  const rib = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.02, 6, 16, Math.PI / 2), M.gold);
  rib.position.set(0, TOP + 0.05, 0);
  rib.rotation.set(0, Math.atan2(x, z) - Math.PI / 2, 0);
  rib.scale.set(Math.hypot(HW + 0.12, HD + 0.12) / 0.62, 0.55 / 0.62, 1);
  root.add(rib);
}
root.add(mk(new THREE.CylinderGeometry(0.1, 0.14, 0.12, 8), M.gold, [0, TOP + 0.62, 0]));
for (let i = 0; i < 5; i++) {
  const a = (i / 5) * Math.PI * 2;
  root.add(mk(new THREE.ConeGeometry(0.035, 0.12, 5), M.gold, [Math.cos(a) * 0.09, TOP + 0.74, Math.sin(a) * 0.09])); // 왕관 뿔
}
root.add(mk(new THREE.SphereGeometry(0.05, 8, 6), M.gold, [0, TOP + 0.8, 0]));
// 모서리 술: 금 매듭 + 붉은 술
for (const [x, z] of corners) {
  root.add(mk(new THREE.SphereGeometry(0.04, 8, 6), M.gold, [x * 1.2, TOP - 0.1, z * 1.15]));
  root.add(mk(new THREE.ConeGeometry(0.05, 0.22, 8), M.roof, [x * 1.2, TOP - 0.25, z * 1.15], [1, 1, 1], [Math.PI, 0, 0]));
}
// 휘장: 기둥마다 처마에서 늘어진 천을 기둥 쪽으로 묶어 걷었다(바깥으로 볼록한 원통 조각 — 아래로 갈수록 좁게)
for (const [x, z] of corners) {
  for (const side of ['x', 'z']) {
    const g = new THREE.CylinderGeometry(0.16, 0.05, TOP - FLOOR - 0.45, 10, 1, true, 0, Math.PI);
    const m = new THREE.Mesh(g, M.drape);
    const toward = side === 'x' ? [-Math.sign(x) * 0.17, 0] : [0, -Math.sign(z) * 0.17];
    m.position.set(x + toward[0], FLOOR + 0.45 + (TOP - FLOOR - 0.45) / 2, z + toward[1]);
    m.rotation.y = side === 'x' ? (x > 0 ? 0 : Math.PI) : z > 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(m);
  }
  root.add(mk(new THREE.TorusGeometry(0.06, 0.018, 6, 12), M.gold, [x, FLOOR + 0.55, z], [1, 1, 1], [Math.PI / 2, 0, 0])); // 묶은 금끈
}
root.traverse((o) => o.isMesh && (o.castShadow = true));

start(() => {});
