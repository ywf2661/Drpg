// 빛 루트(sim/light.ts) 그림: 빛의 사슬(주인공 → 이어진 적, 공중의 금빛 띠), 빛기둥(떨어지기 전 바닥 원이 차오르고 기둥이 짙어진다),
// 후광(주인공 머리 위 고리), 빛의 낙인(적 발밑 금빛 원), 한 번짜리(성수 파동·기둥 터짐·낙인 터짐·되돌림 줄). world를 읽기만 한다
import * as THREE from 'three';
import { chainPoints, FX_AGE, LIGHT } from '../sim/light';
import type { World } from '../sim/rules';

export const lightGroup = new THREE.Group();
const GOLD = 0xffd98a;
const add = (color: number, opacity: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side });
const STRIP = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // 길이 = z
const RING = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
const DISC = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
const HALO = new THREE.TorusGeometry(0.32, 0.035, 8, 32).rotateX(Math.PI / 2);

// 프레임마다 쓰는 만큼만 보이는 묶음(모자라면 만든다)
function pool(make: () => THREE.Object3D) {
  const list: THREE.Object3D[] = [];
  let used = 0;
  return {
    begin: () => void (used = 0),
    next: () => {
      if (used === list.length) lightGroup.add(list[list.length] = make());
      const o = list[used++];
      o.visible = true;
      return o;
    },
    end: () => list.slice(used).forEach((o) => (o.visible = false)),
  };
}
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => Object.assign(new THREE.Mesh(g, m), { renderOrder: 2 });
const segs = pool(() => mesh(STRIP, add(GOLD, 0.6, THREE.DoubleSide)));
const cores = pool(() => mesh(STRIP, add(0xffffff, 0.8, THREE.DoubleSide)));
const pillars = pool(() => {
  const g = new THREE.Group();
  g.add(mesh(TUBE, add(GOLD, 0.3, THREE.DoubleSide)), mesh(DISC, add(GOLD, 0.15)), mesh(RING, add(GOLD, 0.8)));
  return g;
});
const brands = pool(() => mesh(RING, add(0xffe7a0, 0.75)));
const rings = pool(() => mesh(RING, add(GOLD, 0.8)));
const flashes = pool(() => mesh(TUBE, add(0xfff4d0, 0.6, THREE.DoubleSide)));
const halo = mesh(HALO, add(0xfff0b8, 0.9));
lightGroup.add(halo);

// 공중(y)의 띠 하나: (x0,z0) → (x1,z1), 폭 w
function strip(o: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, y: number, w: number, opacity: number) {
  o.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  o.rotation.set(0, Math.atan2(x1 - x0, z1 - z0), 0);
  o.scale.set(w, 1, Math.hypot(x1 - x0, z1 - z0));
  ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = opacity;
}

export function lightFx(world: World, time: number) {
  const L = world.lit;
  for (const p of [segs, cores, pillars, brands, rings, flashes]) p.begin();
  halo.visible = false;
  if (L && world.route === 'light') {
    // 사슬: 공중 0.9m에 넓은 금빛 띠 + 가는 흰 심. 끝나 갈수록 흐려진다
    for (const c of L.chains) {
      const pts = chainPoints(world, c);
      const fade = Math.min(1, c.t / 0.5);
      for (let k = 1; k < pts.length; k++) {
        const flick = 0.75 + 0.25 * Math.sin(time * 30 + k * 2 + c.id);
        strip(segs.next(), pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], 0.9, 0.22, 0.55 * fade * flick);
        strip(cores.next(), pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], 0.91, 0.06, 0.9 * fade);
      }
    }
    // 빛기둥: 떨어지기 전까지 바닥 원이 차오르고 기둥이 짙어진다
    for (const p of L.pillars) {
      const k = 1 - p.t / LIGHT.pillar.delay;
      const g = pillars.next() as THREE.Group;
      g.position.set(p.x, 0, p.z);
      const [tube, fill, edge] = g.children as THREE.Mesh[];
      tube.scale.set(LIGHT.pillar.r * 0.45, 7, LIGHT.pillar.r * 0.45);
      tube.position.y = 3.5;
      (tube.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.3 * k;
      fill.scale.setScalar(Math.max(0.01, LIGHT.pillar.r * k));
      fill.position.y = 0.03;
      edge.scale.setScalar(LIGHT.pillar.r);
      edge.position.y = 0.035;
    }
    // 낙인: 적 발밑의 금빛 고리(천천히 숨 쉰다)
    for (const id in L.brands) {
      const e = world.entities[+id];
      if (!e || e.state === 'dead') continue;
      const o = brands.next();
      o.position.set(e.x, 0.04, e.z);
      o.scale.setScalar(0.55 + 0.05 * Math.sin(time * 6 + +id));
    }
    // 후광: 머리 위 고리(끝나기 전 0.5초 깜빡)
    const hero = world.entities[0];
    if (L.halo > 0 && hero.state !== 'dead') {
      halo.visible = L.halo > 0.5 || Math.sin(time * 40) > 0;
      halo.position.set(hero.x, 2.05 + 0.04 * Math.sin(time * 3), hero.z);
    }
    // 한 번짜리: 파동(성수)·터짐(기둥)은 퍼지는 고리 + 짧은 빛 기둥, 낙인 터짐은 작은 고리, 되돌림은 주인공 → 공격한 쪽 띠
    for (const f of L.fx) {
      const k = f.age / FX_AGE;
      if (f.kind === 'reflect') {
        strip(segs.next(), f.x, f.z, f.x2!, f.z2!, 1.1, 0.3, 0.8 * (1 - k));
        continue;
      }
      const r = f.kind === 'wave' ? LIGHT.water.r : f.kind === 'burst' ? LIGHT.pillar.r : 0.9;
      const o = rings.next();
      o.position.set(f.x, 0.05, f.z);
      o.scale.setScalar(Math.max(0.01, r * (0.3 + 0.7 * Math.sqrt(k))));
      ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      if (f.kind === 'pop') continue;
      const c = flashes.next();
      c.position.set(f.x, f.kind === 'burst' ? 3.5 : 0.6, f.z);
      c.scale.set(r * (f.kind === 'burst' ? 0.5 : 1) * (1 - 0.5 * k), f.kind === 'burst' ? 7 : 1.2, r * (f.kind === 'burst' ? 0.5 : 1) * (1 - 0.5 * k));
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k);
    }
  }
  for (const p of [segs, cores, pillars, brands, rings, flashes]) p.end();
}
