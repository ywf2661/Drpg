// 빛 루트(sim/light.ts) 그림. world를 읽기만 한다. 재료는 fxkit(불티·고리·옮겨 쓰는 빛·금빛 질감)
import * as THREE from 'three';
import type { World } from '../sim/rules';
import { burst, glowAt, shockwave } from './fxkit';

export const lightGroup = new THREE.Group();
let seen = -1;

export function lightFx(world: World, _time: number) {
  const L = world.lit;
  if (!L || world.route !== 'light') return;
  for (const f of L.fx) {
    if (f.id <= seen) continue;
    seen = f.id;
    if (f.kind === 'wave') {
      // 성수: 금빛 치유 빛 + 퍼지는 고리 + 잠깐 밝아짐
      shockwave(f.x, f.z, 3, 0xffd98a, 0.7);
      burst(f.x, 0.4, f.z, 26, 2.2, [0xffe7a0, 0xfff6dc, 0xffc860], -2, 1.2);
      glowAt(f.x, f.z, 0xffd98a, 14, 0.7);
    }
  }
}
