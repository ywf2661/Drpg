// 역병 루트(sim/blight.ts) 그림:
// 처치 흡수(쓰러진 자리에서 오므라드는 붉은 고리). 역병의 왕: 주인공 그림을 검은 기사 시트(tools/guard_knight.py)로 바꾸고 크게,
// 변신(검은 불티 기둥·그림자 고리)·역병의 군주(검은 웅덩이). 검은 실은 world.threads(legends3fx)
import * as THREE from 'three';
import bkUrl from '../assets/sprites/black_knight.png';
import { BLIGHT, BLIGHT_FX_AGE, KING_FX_AGE } from '../sim/blight';
import type { World } from '../sim/rules';
import { rumble } from './feel';
import { loadSheet, type Sprite } from './sprites';

export const blightGroup = new THREE.Group();
const mat = (color: number, opacity: number, additive = false) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
const DISC = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
const RING = new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2);

function pool(make: () => THREE.Mesh) {
  const list: THREE.Mesh[] = [];
  let used = 0;
  return {
    begin: () => void (used = 0),
    next: () => {
      if (used === list.length) blightGroup.add(list[list.length] = make());
      const o = list[used++];
      o.visible = true;
      return o;
    },
    end: () => list.slice(used).forEach((o) => (o.visible = false)),
  };
}
const mists = pool(() => Object.assign(new THREE.Mesh(DISC, mat(0x120608, 0.5)), { renderOrder: 2 }));
const rings = pool(() => Object.assign(new THREE.Mesh(RING, mat(0xd0203a, 0.8, true)), { renderOrder: 2 }));
const edges = pool(() => Object.assign(new THREE.Mesh(RING, mat(0xa01830, 0.5, true)), { renderOrder: 3 })); // 안개 가장자리의 붉은 빛(어두운 바닥에서도 보이게)
const pillars = pool(() => Object.assign(new THREE.Mesh(TUBE, mat(0x0c0406, 0.6)), { renderOrder: 3 }));
const opacity = (o: THREE.Mesh, v: number) => ((o.material as THREE.MeshBasicMaterial).opacity = v);
const ALL = [mists, rings, edges, pillars];
let riseSeen = -1;

export function blightFx(world: World, _time: number) {
  const B = world.blight;
  for (const p of ALL) p.begin();
  if (B && world.route === 'plague') {
    for (const f of B.fx) {
      const k = f.age / (f.kind === 'rise' || f.kind === 'pool' ? KING_FX_AGE : BLIGHT_FX_AGE);
      if (f.kind === 'rise' || f.kind === 'pool') {
        // 변신: 그림자가 크게 솟았다가 내려앉고 검은 불티 고리가 퍼진다 / 군주: 검은 웅덩이가 크게 터진다
        if (f.kind === 'rise' && f.id > riseSeen) (riseSeen = f.id), rumble(0.5);
        const r = f.kind === 'pool' ? f.n : 2.6;
        const d = mists.next();
        d.position.set(f.x, 0.05, f.z);
        d.scale.setScalar(r * Math.min(1, 0.3 + 1.5 * k));
        opacity(d, 0.75 * (1 - k * k));
        const e = edges.next();
        e.position.set(f.x, 0.07, f.z);
        e.scale.setScalar(r * (0.4 + 0.8 * Math.sqrt(k)));
        opacity(e, 0.9 * (1 - k));
        if (f.kind === 'pool') continue;
        const c = pillars.next(); // 변신: 그림자 기둥이 솟았다 내려앉는다
        const h = 5 * Math.sin(Math.PI * Math.min(1, k * 1.2));
        c.position.set(f.x, h / 2, f.z);
        c.scale.set(0.9 * (1 - 0.5 * k), Math.max(0.01, h), 0.9 * (1 - 0.5 * k));
        opacity(c, 0.55 * (1 - k));
        continue;
      }
      // 처치 흡수: 쓰러진 자리의 붉은 고리가 오므라든다
      const o = rings.next();
      o.position.set(f.x, 0.06, f.z);
      o.scale.setScalar(Math.max(0.05, 0.9 * (1 - k)));
      opacity(o, 0.9 * (1 - k));
    }
  }
  for (const p of ALL) p.end();
}

// 역병의 왕: 주인공 그림을 검은 기사 시트로(같은 칸 배치), 1.3배. render.ts가 주인공 updateSprite 뒤에 부른다
let bkTex: THREE.Texture | null = null;
let bkLoading = false;
let plain: THREE.Texture | null = null; // 변신 전 주인공 그림
export function kingLook(world: World, s: Sprite) {
  const on = !!world.blight?.king?.on && world.entities[0].state !== 'dead';
  if (on && !bkTex && !bkLoading) (bkLoading = true), void loadSheet(bkUrl).then((t) => (bkTex = t));
  const map = s.mat.map!;
  if (on && bkTex && map.source !== bkTex.source) {
    plain = map;
    const m = bkTex.clone();
    m.repeat.copy(map.repeat);
    m.offset.copy(map.offset);
    s.mat.map = m;
    s.mat.needsUpdate = true;
  } else if (!on && plain && map !== plain) {
    if (map.source === bkTex?.source) {
      plain.offset.copy(map.offset);
      map.dispose();
      s.mat.map = plain;
      s.mat.needsUpdate = true;
    }
    plain = null;
  }
  if (on) s.mesh.scale.setScalar(BLIGHT.king.look);
  else if (s.mesh.scale.x === BLIGHT.king.look) s.mesh.scale.setScalar(1);
}
