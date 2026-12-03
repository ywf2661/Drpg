// 역병 루트(sim/blight.ts) 그림: 검은 손톱(앞쪽 검붉은 할퀸 자국 셋), 그림자 걸음(주인공 뒤로 끌리는 검은 안개),
// 처치 흡수(쓰러진 자리에서 오므라드는 붉은 고리). 역병의 왕: 주인공 그림을 검은 기사 시트(tools/guard_knight.py)로 바꾸고 1.3배,
// 변신(검은 불티 기둥·그림자 고리)·검붉은 베기(큰 호)·남은 붉은 줄(터지기 전 맥박)·돌진 안개·역병의 군주(검은 웅덩이). 검은 실은 world.threads(legends3fx)
import * as THREE from 'three';
import bkUrl from '../assets/sprites/black_knight.png';
import { BLIGHT, BLIGHT_FX_AGE, KING_FX_AGE } from '../sim/blight';
import type { World } from '../sim/rules';
import { rumble } from './feel';
import { loadSheet, type Sprite } from './sprites';

export const blightGroup = new THREE.Group();
const mat = (color: number, opacity: number, additive = false) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
// 할퀸 자국: +z(앞)를 가운데로 한 얇은 호(rotation.y = 바라보는 쪽)
const ARC = BLIGHT.claw.arc * 0.8;
const CLAW = new THREE.RingGeometry(0.92, 1, 24, 1, -Math.PI / 2 - ARC / 2, ARC).rotateX(-Math.PI / 2);
const DISC = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
const SLASH_ARC = BLIGHT.king.slash.arc;
const SLASH = new THREE.RingGeometry(0.8, 1, 40, 1, -Math.PI / 2 - SLASH_ARC / 2, SLASH_ARC).rotateX(-Math.PI / 2);
const SCAR = new THREE.RingGeometry(0.955, 1, 40, 1, -Math.PI / 2 - SLASH_ARC / 2, SLASH_ARC).rotateX(-Math.PI / 2);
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
const claws = pool(() => Object.assign(new THREE.Mesh(CLAW, mat(0xb01428, 0.9)), { renderOrder: 3 }));
const glows = pool(() => Object.assign(new THREE.Mesh(CLAW, mat(0xff5a6a, 0.6, true)), { renderOrder: 3 }));
const mists = pool(() => Object.assign(new THREE.Mesh(DISC, mat(0x120608, 0.5)), { renderOrder: 2 }));
const rings = pool(() => Object.assign(new THREE.Mesh(RING, mat(0xd0203a, 0.8, true)), { renderOrder: 2 }));
const edges = pool(() => Object.assign(new THREE.Mesh(RING, mat(0xa01830, 0.5, true)), { renderOrder: 3 })); // 안개 가장자리의 붉은 빛(어두운 바닥에서도 보이게)
const slashes = pool(() => Object.assign(new THREE.Mesh(SLASH, mat(0x7a0a18, 0.9)), { renderOrder: 3 }));
const slashGlows = pool(() => Object.assign(new THREE.Mesh(SLASH, mat(0xff4050, 0.5, true)), { renderOrder: 3 }));
const scars = pool(() => Object.assign(new THREE.Mesh(SCAR, mat(0xff3040, 0.8, true)), { renderOrder: 3 }));
const pillars = pool(() => Object.assign(new THREE.Mesh(TUBE, mat(0x0c0406, 0.6)), { renderOrder: 3 }));
const opacity = (o: THREE.Mesh, v: number) => ((o.material as THREE.MeshBasicMaterial).opacity = v);
const ALL = [claws, glows, mists, rings, edges, slashes, slashGlows, scars, pillars];
let riseSeen = -1;

export function blightFx(world: World, time: number) {
  const B = world.blight;
  for (const p of ALL) p.begin();
  if (B && world.route === 'plague') {
    const hero = world.entities[0];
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
      if (f.kind === 'slash' || f.kind === 'scar') {
        const r = BLIGHT.king.slash.r * (f.kind === 'scar' ? 1 : 0.85 + 0.15 * Math.sqrt(k));
        for (const [o, y, a] of [[slashes.next(), 1, f.kind === 'scar' ? 0.5 : 0.9], [slashGlows.next(), 1.02, 0.7]] as const) {
          o.position.set(f.x, f.kind === 'scar' ? 0.08 : y, f.z);
          o.rotation.set(0, f.facing, 0);
          o.scale.setScalar(r);
          opacity(o, a * (1 - k));
        }
        continue;
      }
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
    // 남은 붉은 줄: 터지기 전까지 바닥에서 맥박친다
    for (const s of B.king?.scars ?? []) {
      const o = scars.next();
      o.position.set(s.x, 0.06, s.z);
      o.rotation.set(0, s.facing, 0);
      o.scale.setScalar(BLIGHT.king.slash.r);
      opacity(o, 0.45 + 0.45 * Math.abs(Math.sin(time * (8 + 10 * (1 - s.t)))));
    }
    // 그림자 걸음·검은 돌진: 미끄러지는 동안 주인공 뒤로 검은 안개가 끌린다
    if ((B.step || B.king?.charge) && hero.phase === 'roll') {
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
