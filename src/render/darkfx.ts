// 검은 판(sim/dark.ts) 그림(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §7-3). 원래 스킬 효과는 props.ts가 검붉게 1.4배로 그리고,
// 여기서는 검은 판이 덧붙인 것: 솟는 가시(fxkit spikeTexture)·땅 갈라짐(crackTexture)·검붉은 칼빛(streakTexture)·검은 안개·장판.
// 한 번짜리 fx는 처음 본 순간 불티·충격파·히트스톱(규칙 3: 예고 → 터짐 두 박자는 sim의 늦은 타격이 맡는다)
import * as THREE from 'three';
import { darkFxAge, type DarkFx } from '../sim/dark';
import type { World } from '../sim/rules';
import { impact, rumble } from './feel';
import { burst, crackTexture, glowAt, rnd, shockwave, spikeTexture, streakTexture } from './fxkit';

export const darkGroup = new THREE.Group();
const mat = (color: number, opacity: number, map: THREE.Texture | null, additive = false) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
const FLAT = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const DISC = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
const STAND = new THREE.PlaneGeometry(0.7, 1.05).translate(0, 0.52, 0); // 세운 가시(아래가 바닥)
const SLASH = new THREE.PlaneGeometry(1.8, 0.45);
const ARC = new THREE.PlaneGeometry(1, 0.5).rotateX(-Math.PI / 2); // 눕힌 칼빛 조각(한 바퀴 베기)

function pool(make: () => THREE.Mesh) {
  const list: THREE.Mesh[] = [];
  let used = 0;
  return {
    begin: () => void (used = 0),
    next: () => {
      if (used === list.length) darkGroup.add(list[list.length] = make());
      const o = list[used++];
      o.visible = true;
      return o;
    },
    end: () => list.slice(used).forEach((o) => (o.visible = false)),
  };
}
const spikes = pool(() => Object.assign(new THREE.Mesh(STAND, mat(0xffffff, 1, spikeTexture())), { renderOrder: 3 }));
const cracks = pool(() => Object.assign(new THREE.Mesh(FLAT, mat(0xffffff, 1, crackTexture())), { renderOrder: 2 }));
const mists = pool(() => Object.assign(new THREE.Mesh(DISC, mat(0x12040a, 0.5, null)), { renderOrder: 2 }));
const reds = pool(() => Object.assign(new THREE.Mesh(SLASH, mat(0xff2a3a, 1, streakTexture(), true)), { renderOrder: 4 }));
const blacks = pool(() => Object.assign(new THREE.Mesh(SLASH, mat(0x08020a, 0.9, streakTexture())), { renderOrder: 4 }));
const arcs = pool(() => Object.assign(new THREE.Mesh(ARC, mat(0xff2a3a, 1, streakTexture(), true)), { renderOrder: 4 }));
const arcsDark = pool(() => Object.assign(new THREE.Mesh(ARC, mat(0x08020a, 0.85, streakTexture())), { renderOrder: 3 }));
const ALL = [spikes, cracks, mists, reds, blacks, arcs, arcsDark];
const op = (o: THREE.Mesh, v: number) => ((o.material as THREE.MeshBasicMaterial).opacity = Math.max(0, v));
const seen = new Set<number>();
const rise = (k: number) => Math.max(0.01, Math.sin(Math.PI * Math.min(1, k * 1.5))); // 솟았다 가라앉는다

// 가시 n개가 (x, z) 둘레 r에 원을 그리며 솟는다(r = 0이면 한 덩이로)
function spikeRing(x: number, z: number, r: number, n: number, k: number, size = 1, seed = 0) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed;
    const rr = r ? r * (0.85 + 0.15 * Math.sin(i * 2.7 + seed)) : 0.25 * ((i * 37) % 5) / 4;
    const s = spikes.next();
    s.position.set(x + Math.sin(a) * rr, 0, z + Math.cos(a) * rr);
    s.rotation.y = Math.PI / 4;
    const h = size * (0.8 + 0.4 * (((i * 13 + seed * 7) % 5) / 4));
    s.scale.set(size, h * rise(k), size);
    op(s, 1 - k * k);
  }
}
function crackAt(x: number, z: number, r: number, k: number) {
  const c = cracks.next();
  c.position.set(x, 0.06, z);
  c.scale.setScalar(r * Math.min(1, 0.3 + 2.5 * k));
  op(c, 1 - k * k);
}
// 검붉은 칼빛 X자(붉은 빛 + 검은 획)
function slashX(x: number, z: number, k: number, size = 1) {
  for (const [i, tilt] of [[0, 0.7], [1, -0.7]] as const) {
    const show = Math.min(1, Math.max(0, k * 4 - i * 0.5));
    for (const [p, y, o] of [[blacks, 0.9, 0.85], [reds, 0.92, 1]] as const) {
      const m = p.next();
      m.position.set(x, y, z);
      m.rotation.set(0, Math.PI / 4, tilt);
      m.scale.set(size * show, size * (p === blacks ? 1.3 : 0.8), 1);
      op(m, o * (1 - k * k));
    }
  }
}

// 처음 본 순간(한 번): 불티·충격파·멈춤
function pop(f: DarkFx) {
  switch (f.kind) {
    case 'again':
      shockwave(f.x, f.z, f.r * 1.1, 0xd0203a, 0.5);
      burst(f.x, 0.5, f.z, 18, 3, [0xff3040, 0x801018, 0x0a0204], 7, 0.6);
      impact(2);
      break;
    case 'crack':
      shockwave(f.x, f.z, f.r * 1.4, 0xd0203a, 0.5);
      burst(f.x, 0.3, f.z, 16, 3.5, [0xff3040, 0x601018], 8, 0.7);
      burst(f.x, 0.2, f.z, 8, 1, [0x0a0204], -1.5, 0.5, true, 3);
      glowAt(f.x, f.z, 0xff2030, 4, 0.5);
      impact(3);
      rumble(0.35);
      break;
    case 'shade':
      burst(f.x, 0.9, f.z, 10, 2.5, [0xff3040, 0x0a0204], 6, 0.4);
      impact(1);
      break;
    case 'shard':
      burst(f.x, 0.6, f.z, 18, 4.5, [0x0a0204, 0xff3040, 0x300810], 8, 0.3, true, 1.6); // 검은 얼음 파편이 사방으로
      burst(f.x, 0.6, f.z, 8, 3, [0xff3040, 0xffa0a0], 8, 0.4);
      impact(1);
      break;
    case 'bolt':
      glowAt(f.x, f.z, 0xff2030, 5, 0.4, 8);
      burst(f.x, 0.2, f.z, 12, 3, [0xff3040, 0x601018], 8, 0.8);
      impact(2);
      rumble(0.2);
      break;
    case 'spike':
      burst(f.x, 0.5, f.z, 10, 3, [0xff3040, 0x0a0204, 0x601018], 7, 0.4, true, 1.4);
      impact(1);
      break;
    case 'hold':
      shockwave(f.x, f.z, f.r * 1.2, 0xd0203a, 0.45);
      burst(f.x, 0.4, f.z, 16, 3.5, [0xff3040, 0x0a0204, 0x601018], 8, 0.5, true, 1.5);
      impact(2);
      break;
    case 'pull':
      burst(f.x, 0.8, f.z, 8, 1.8, [0xff3040, 0x400810], 5, 0.4);
      break;
    case 'drag':
      burst(f.x + (rnd() - 0.5) * 0.4, 0.3, f.z + (rnd() - 0.5) * 0.4, 2, 0.6, [0x0a0204, 0x1a0608], -1.8, 0.8, true, 3); // 검은 안개 꼬리
      break;
  }
}

export function darkFx(world: World) {
  for (const p of ALL) p.begin();
  const D = world.dark;
  if (D) {
    for (const f of D.fx) {
      if (!seen.has(f.id)) seen.add(f.id), pop(f);
      const k = Math.min(1, f.age / darkFxAge(f.kind));
      if (f.kind === 'sweep') {
        // 검은 가르기: 바라보는 쪽에서 시작해 둘레를 거의 한 바퀴 도는 검붉은 칼빛(검은 획 위에 붉은 빛)
        const a0 = Math.atan2(f.x1 - f.x, f.z1 - f.z) - Math.PI / 2;
        const n = 16, sweep = Math.min(1, k * 4) * Math.PI * 1.9;
        for (let i = 0; i < n; i++) {
          const a = a0 + (i / n) * Math.PI * 1.9;
          if (a - a0 > sweep) break;
          const fade = 1 - Math.max(0, (k - 0.25) / 0.75);
          for (const [p, rr, w, o] of [[arcsDark, 0.82, 1.6, 0.85], [arcs, 0.8, 1, 1]] as const) {
            const m = p.next();
            m.position.set(f.x + Math.sin(a) * f.r * rr, 0.7, f.z + Math.cos(a) * f.r * rr);
            m.rotation.y = a;
            m.scale.set(f.r * 0.5, 1, w * (0.6 + 0.4 * Math.sin((Math.PI * i) / n)));
            op(m, o * fade);
          }
        }
      } else if (f.kind === 'again') {
        // 벤 줄에서 가시가 원을 그리며 솟는다
        spikeRing(f.x, f.z, f.r * 0.9, 14, k, 1.1, f.id);
        crackAt(f.x, f.z, f.r * 0.8, k);
      } else if (f.kind === 'crack') {
        spikeRing(f.x, f.z, f.r * 0.6, 7, k, 1.2, f.id);
        crackAt(f.x, f.z, f.r, k);
      } else if (f.kind === 'shade') slashX(f.x, f.z, k, 1.7);
      else if (f.kind === 'shard') spikeRing(f.x, f.z, f.r * (0.25 + 0.6 * Math.min(1, k * 2)), 10, k, 0.7, f.id); // 깨진 자리에서 가시가 바깥으로 퍼지며 솟는다
      else if (f.kind === 'bolt') crackAt(f.x, f.z, f.r * 0.7, k);
      else if (f.kind === 'hold') {
        // 붙잡는 가시: 쑥 솟아 붙잡는 동안 서 있다가 끝에 가라앉는다(바깥 고리는 안쪽으로 기운 우리처럼 크게)
        const h = Math.min(1, k * 8) * Math.min(1, (1 - k) * 5);
        spikeRing(f.x, f.z, f.r * 0.75, 12, 0.33, 1.2 * h, f.id);
        spikeRing(f.x, f.z, f.r * 0.35, 6, 0.33, 0.8 * h, f.id + 1);
        crackAt(f.x, f.z, f.r * 0.9, Math.min(0.5, k));
      } else if (f.kind === 'spike') {
        // 꿰뚫은 자리: 가운데 한 덩이 + 둘레로 가시
        spikeRing(f.x, f.z, 0, 3, k, 1.1, f.id);
        spikeRing(f.x, f.z, f.r * 0.55, 6, k, 0.8, f.id);
        crackAt(f.x, f.z, f.r * 0.6, k);
      }
    }
    for (const f of D.fields) {
      // 장판: 검은 웅덩이 + (가시 장판이면) 낮은 가시
      const k = Math.min(1, (f.total - f.t) / 0.3);
      const end = Math.min(1, f.t / 0.4);
      const m = mists.next();
      m.position.set(f.x, 0.05, f.z);
      m.scale.setScalar(f.r * k);
      op(m, 0.55 * end);
      if (f.kind === 'spikes') {
        // 가시 장판: 두 겹 가시가 찌를 때(tick)마다 쑥 솟았다 가라앉는다
        const jab = Math.pow(1 - f.acc / f.tick, 3);
        const size = 0.85 * end * k * (0.75 + 0.45 * jab);
        spikeRing(f.x, f.z, f.r * 0.35, 5, 0.3, size, f.id);
        spikeRing(f.x, f.z, f.r * 0.75, 10, 0.3, size, f.id + 1);
      }
    }
  }
  for (const p of ALL) p.end();
}
// 검은 불길 장판에서 피어오르는 검붉은 불씨(프레임마다 조금씩)
export function darkEmbers(world: World, dt: number) {
  for (const f of world.dark?.fields ?? []) {
    if (rnd() > dt * 14) continue;
    const a = rnd() * Math.PI * 2, r = rnd() * f.r;
    burst(f.x + Math.sin(a) * r, 0.1, f.z + Math.cos(a) * r, 1, 0.8, f.kind === 'fire' ? [0xff3040, 0xff7040, 0x0a0204] : [0x601018, 0x0a0204], -1.2, 1, f.kind !== 'fire', 2);
  }
}
