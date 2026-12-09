// 2회차 국왕 역병 2단계 그림(sim/kingplague.ts, 설계 2026-12-09-king-lake-heart-design.md §4):
//   검은 호수 — 국왕 둘레 들판이 검은 물로 번진다(가장자리 붉은 물결, 이따금 거품)
// 단색 도형은 예고에만 쓴다(규칙 1).
import * as THREE from 'three';
import { kingState } from '../sim/kingraid';
import { plagueKingdom } from '../sim/kingplague';
import type { World } from '../sim/rules';
import { burst, rnd } from './fxkit';
import { canvasTex, king2Group } from './kingfx2';
const basic = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o });
// 검은 호수: 가운데는 짙고 가장자리는 들쭉날쭉, 붉은 물결 고리
const lakeTex = () =>
  canvasTex(256, 256, (g) => {
    let s = 5;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(6,1,4,0.92)');
    gr.addColorStop(0.75, 'rgba(10,2,6,0.85)');
    gr.addColorStop(1, 'rgba(10,2,6,0)');
    g.fillStyle = gr;
    g.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2, rr = 104 + r() * 22;
      g[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr);
    }
    g.fill();
    g.strokeStyle = 'rgba(170,20,36,0.22)'; // 물결은 옅게(왕관 고리 예고와 헷갈리지 않게)
    for (let k = 0; k < 7; k++) {
      g.lineWidth = 1 + r() * 1.5;
      g.beginPath();
      const rr = 20 + k * 13 + r() * 6, a0 = r() * 6;
      g.arc(128, 128, rr, a0, a0 + 1.5 + r() * 3);
      g.stroke();
    }
  });
let lake: THREE.Mesh | null = null;
let lakeAt: [number, number] | null = null;
let lastWorld: World | null = null;

// king2Fx(arm을 숨긴 뒤)에서 부른다
export function plaguePhase(world: World, time: number) {
  if (world !== lastWorld) (lastWorld = world), (lakeAt = null);
  const K = plagueKingdom(world);
  const e = world.entities.find((x) => x.skin === 'raid_king');
  const s = kingState(world);
  if (!K || !e || !s) {
    if (lake) lake.visible = false;
    return;
  }
  // 검은 호수: 번진 자리에 머문다(국왕이 걸어 다녀도)
  lakeAt ??= [e.x, e.z];
  lake ??= (() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), basic({ map: lakeTex() })); m.renderOrder = 1; king2Group.add(m); return m; })();
  const spread = Math.min(1, K.t / 2.5);
  lake.visible = true;
  lake.position.set(lakeAt[0], 0.035, lakeAt[1]);
  lake.scale.setScalar(30 * (0.15 + 0.85 * (1 - (1 - spread) ** 3)));
  lake.rotation.y = time * 0.03;
  (lake.material as THREE.MeshBasicMaterial).opacity = e.state === 'dead' ? Math.max(0, 1 - s.t * 0.3) : 1;
  if (rnd() < 0.25) {
    const a = rnd() * Math.PI * 2, r = rnd() * 12 * spread;
    burst(lakeAt[0] + Math.cos(a) * r, 0.1, lakeAt[1] + Math.sin(a) * r, 2, 0.4, [0x0a0204, 0x401018], -0.6, 0.8, true, 1.2); // 거품
  }
}
