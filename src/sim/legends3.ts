// 3막 전설(진열대 빼고)의 sim. 설계: docs/superpowers/specs/2026-12-01-act3-legends-design.md 2절. 수치는 LEGEND3
// tickLegends3는 world.step이 틱마다 부르고, core.hurt가 heroHurt3·robeSave를 부른다
import { DT, LEGEND3, type Entity, type World } from './rules';
import { hasUnique, heroMax, hurt, knock, roll } from './core';

// 「달아오르는 쇳물 갑옷」: 맞은 피해만큼 달아오른다(최대 체력의 heatFull만큼 맞으면 가득) → fuse초 뒤 터진다
export function heroHurt3(w: World, _hero: Entity, dealt: number) {
  if (!hasUnique(w, 'moltenMail') || w.molten.fuse > 0 || dealt <= 0) return;
  w.molten.heat += dealt / heroMax(w) / LEGEND3.molten.heatFull;
  if (w.molten.heat >= 1 - 1e-9) Object.assign(w.molten, { heat: 1, fuse: LEGEND3.molten.fuse });
}

// 「무너진 왕의 예복」: 쓰러질 피해를 받았다 → 체력 1로 hold초 버틴다(cd초에 한 번). 버티면 true
export function robeSave(w: World, hero: Entity): boolean {
  if (!hasUnique(w, 'kingRobe') || w.robe.cd > 0) return false;
  hero.hp = 1;
  Object.assign(w.robe, { t: LEGEND3.robe.hold, cd: LEGEND3.robe.cd });
  return true;
}

export function tickLegends3(w: World, hero: Entity) {
  const m = w.molten;
  if (m.fuse > 0) {
    if ((m.fuse -= DT) <= 1e-9) {
      m.fuse = 0;
      m.heat = 0;
      const { boomR, boomMult } = LEGEND3.molten;
      for (const e of w.entities) {
        if (e === hero || e.state === 'dead') continue;
        const d = Math.hypot(e.x - hero.x, e.z - hero.z);
        if (d > boomR) continue;
        hurt(w, e, Math.round(roll(w, hero) * boomMult), hero);
        knock(w, e, d > 1e-6 ? (e.x - hero.x) / d : 0, d > 1e-6 ? (e.z - hero.z) / d : 1, 1);
      }
      w.blasts.push({ id: w.nextItem++, x: hero.x, z: hero.z, age: 0, kind: 'fire' });
    }
  } else if (m.heat > 0) m.heat = Math.max(0, m.heat - LEGEND3.molten.cool * DT);
  if (w.robe.t > 0) w.robe.t = Math.max(0, w.robe.t - DT);
  if (w.robe.cd > 0) w.robe.cd = Math.max(0, w.robe.cd - DT);
}
