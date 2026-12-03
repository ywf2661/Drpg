// 역병 루트(sim/blight.ts) 그림: 검은 손톱(앞쪽 검붉은 할퀸 자국 셋), 그림자 걸음(주인공 뒤로 끌리는 검은 안개),
// 처치 흡수(쓰러진 자리에서 오므라드는 붉은 고리). world를 읽기만 한다
import * as THREE from 'three';
import { BLIGHT, BLIGHT_FX_AGE } from '../sim/blight';
import type { World } from '../sim/rules';

export const blightGroup = new THREE.Group();
const mat = (color: number, opacity: number, additive = false) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
// 할퀸 자국: +z(앞)를 가운데로 한 얇은 호(rotation.y = 바라보는 쪽)
const ARC = BLIGHT.claw.arc * 0.8;
const CLAW = new THREE.RingGeometry(0.92, 1, 24, 1, -Math.PI / 2 - ARC / 2, ARC).rotateX(-Math.PI / 2);
const DISC = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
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
const claws = pool(() => Object.assign(new THREE.Mesh(CLAW, mat(0xb01428, 0.9)), { renderOrder: 3 }));
const glows = pool(() => Object.assign(new THREE.Mesh(CLAW, mat(0xff5a6a, 0.6, true)), { renderOrder: 3 }));
const mists = pool(() => Object.assign(new THREE.Mesh(DISC, mat(0x120608, 0.5)), { renderOrder: 2 }));
const rings = pool(() => Object.assign(new THREE.Mesh(RING, mat(0xd0203a, 0.8, true)), { renderOrder: 2 }));
const edges = pool(() => Object.assign(new THREE.Mesh(RING, mat(0xa01830, 0.5, true)), { renderOrder: 3 })); // 안개 가장자리의 붉은 빛(어두운 바닥에서도 보이게)
const opacity = (o: THREE.Mesh, v: number) => ((o.material as THREE.MeshBasicMaterial).opacity = v);

export function blightFx(world: World, time: number) {
  const B = world.blight;
  for (const p of [claws, glows, mists, rings, edges]) p.begin();
  if (B && world.route === 'plague') {
    const hero = world.entities[0];
    for (const f of B.fx) {
      const k = f.age / BLIGHT_FX_AGE;
      if (f.kind === 'claw') {
        // 세 번이 서로 엇갈린다: 기울기·반지름을 조금씩 달리해 손톱 자국처럼
        const tilt = [-0.35, 0.35, 0][f.n] ?? 0;
        const r = BLIGHT.claw.reach * (0.7 + 0.12 * f.n) * (0.8 + 0.2 * Math.sqrt(k));
        for (const [o, y, a] of [[claws.next(), 1, 0.9], [glows.next(), 1.02, 0.6]] as const) {
          o.position.set(hero.x, y, hero.z);
          o.rotation.set(tilt, f.facing, 0, 'YXZ');
          o.scale.setScalar(r);
          opacity(o, a * (1 - k));
        }
      } else if (f.kind === 'mist') {
        const o = mists.next();
        o.position.set(f.x, 0.05, f.z);
        o.scale.setScalar(0.6 + 1.2 * k);
        opacity(o, 0.7 * (1 - k));
        const e = edges.next();
        e.position.set(f.x, 0.06, f.z);
        e.scale.setScalar(0.6 + 1.2 * k);
        opacity(e, 0.7 * (1 - k));
      } else {
        // 처치 흡수: 쓰러진 자리의 붉은 고리가 오므라든다
        const o = rings.next();
        o.position.set(f.x, 0.06, f.z);
        o.scale.setScalar(Math.max(0.05, 0.9 * (1 - k)));
        opacity(o, 0.9 * (1 - k));
      }
    }
    // 그림자 걸음: 미끄러지는 동안 주인공 뒤로 검은 안개가 끌린다
    if (B.step && hero.phase === 'roll') {
      for (let i = 0; i < 6; i++) {
        const o = mists.next();
        const back = 0.35 * i;
        o.position.set(hero.x - hero.dx * back + 0.12 * Math.sin(time * 17 + i * 2), 0.06 + 0.15 * i, hero.z - hero.dz * back + 0.12 * Math.cos(time * 13 + i));
        o.scale.setScalar(0.75 - 0.08 * i);
        opacity(o, 0.8 - 0.1 * i);
        const e = edges.next();
        e.position.copy(o.position);
        e.scale.setScalar(0.75 - 0.08 * i);
        opacity(e, 0.55 - 0.08 * i);
      }
    }
  }
  for (const p of [claws, glows, mists, rings, edges]) p.end();
}
