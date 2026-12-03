// 3막 전설(진열대 빼고)의 sim. 설계: docs/superpowers/specs/2026-12-01-act3-legends-design.md 2절. 수치는 LEGEND3
// tickLegends3는 world.step이 틱마다 부르고, core.hurt가 heroHurt3·robeSave를 부른다
import { potionMax } from './light';
import { BONE_KINDS, BONES, DT, LEGEND3, POTION, type Entity, type World } from './rules';
import { hasUnique, heroMax, hurt, knock, makeEntity, roll } from './core';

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

// 「성벽 사수의 석궁」: plant초 넘게 같은 자리에 섰다
export const planted = (w: World) => w.plant.t >= LEGEND3.wallBow.plant - 1e-9;

// 「충성의 깃발」: 주인공 편이 잡을 때마다 센다. per마리마다 근위병 유령(정예 사냥꾼 분열 해골과 같은 장치). 가득이면 가장 오래된 것의 수명을 새로
export function flagKill(w: World, t: Entity) {
  if (!hasUnique(w, 'loyalFlag') || ++w.flagKills % LEGEND3.flag.per) return;
  const ghosts = w.allies.filter((a) => a.flag && a.state !== 'dead' && a.life > 0);
  if (ghosts.length >= LEGEND3.flag.max) return void (ghosts[0].life = ghosts[0].lifeMax);
  const b = BONE_KINDS.minion;
  const hp = Math.round(heroMax(w) * BONES.hp);
  w.allies.push({ ...makeEntity(-(w.nextItem++) - 1, 'minion', t.x, t.z, 1), life: LEGEND3.flag.life, lifeMax: LEGEND3.flag.life, mult: BONES.mult * b.mult, reach: b.reach, interval: b.interval, hp, maxHp: hp, flag: true });
}

// 「베지 못한 칼집」: 주인공이 준 피해에 곱할 배율(쌓아 둔 한 번). 쓰면 used — 다음 틱에 비운다(한 번의 휘두름이 여러 적을 맞혀도 그 틱 안은 모두)
export function sheathMult(w: World): number {
  if (w.sheath.boost <= 0) return 1;
  w.sheath.used = true;
  return 1 + w.sheath.boost;
}
// 공격·스킬 중인가(걷기·구르기는 아니다)
const acting = (w: World, hero: Entity) => hero.state === 'attack' || w.castT > 0 || (hero.phase !== 'none' && hero.phase !== 'roll');

// 「검은 실타래」: 저주 구역(c) 안의 시체 e가 처음 보이면, r m 안 가까운 적 n마리 발밑에 작은 구역(c의 남은 시간·amp). 발밑에 이미 옮은 구역이 있는 적은 건너뛴다
export function spreadThread(w: World, c: World['curses'][number], e: Entity) {
  if (w.threaded.includes(e.id)) return;
  w.threaded.push(e.id);
  const { r, n, zoneR } = LEGEND3.thread;
  const under = (x: Entity) => w.curses.some((k) => k.thread && Math.hypot(k.x - x.x, k.z - x.z) <= zoneR);
  const next = w.entities
    .filter((x) => x.kind !== 'hero' && x.state !== 'dead' && Math.hypot(x.x - e.x, x.z - e.z) < r && !under(x))
    .sort((p, q) => Math.hypot(p.x - e.x, p.z - e.z) - Math.hypot(q.x - e.x, q.z - e.z))
    .slice(0, n);
  for (const x of next) {
    w.curses.push({ id: w.nextItem++, x: x.x, z: x.z, r: zoneR, t: c.t, acc: 0, amp: c.amp, plague: 0, thread: true });
    w.threads.push({ x0: e.x, z0: e.z, x1: x.x, z1: x.z, age: 0 });
  }
}

// 「피난민의 등불」: 시민 하나가 주인공 뒤를 따라다니며 reach m 안의 물약·금화·룬을 하나씩 들고 와 발밑에 놓는다(줍는 건 pickup).
// 길찾기·충돌 없이 곧장 걷는다(길을 막지 않는다). warp m 넘게 떨어지면 곁에 다시 선다
function tickLantern(w: World, hero: Entity) {
  const head = w.mods.helm[0];
  if (head?.kind !== 'unique' || head.u !== 'lantern' || hero.state === 'dead') return void (w.lantern = null);
  const L = LEGEND3.lantern;
  const crouch = w.entities.some((e) => e !== hero && e.state !== 'dead' && Math.hypot(e.x - hero.x, e.z - hero.z) <= 4);
  const back = L.follow * (crouch ? 1.6 : 1); // 적이 곁에 있으면 조금 더 떨어져 웅크린다
  const home: [number, number] = [hero.x - Math.sin(hero.facing) * back, hero.z - Math.cos(hero.facing) * back];
  const p = (w.lantern ??= { x: home[0], z: home[1], skin: head.value, carry: null, crouch: false });
  Object.assign(p, { skin: head.value, crouch });
  if (Math.hypot(p.x - hero.x, p.z - hero.z) > L.warp) Object.assign(p, { x: home[0], z: home[1], carry: null });
  const walkTo = (x: number, z: number) => {
    const d = Math.hypot(x - p.x, z - p.z);
    const s = Math.min(d, L.speed * DT);
    if (d > 1e-6) { p.x += ((x - p.x) / d) * s; p.z += ((z - p.z) / d) * s; }
    return d - s;
  };
  const held = p.carry === null ? undefined : w.items.find((it) => it.id === p.carry);
  if (held) {
    const left = walkTo(hero.x, hero.z);
    if (left <= POTION.pickup * 0.8) Object.assign(held, { x: hero.x, z: hero.z }), (p.carry = null);
    else Object.assign(held, { x: p.x, z: p.z });
    return;
  }
  p.carry = null;
  const wanted = w.items
    .filter((it) => (it.kind === 'gold' || it.kind === 'rune' || (it.kind === 'potion' && w.potions < potionMax(w, POTION.max))) && Math.hypot(it.x - hero.x, it.z - hero.z) <= L.reach && Math.hypot(it.x - hero.x, it.z - hero.z) > POTION.pickup)
    .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  if (!wanted) return void walkTo(home[0], home[1]);
  if (walkTo(wanted.x, wanted.z) <= 0.3) p.carry = wanted.id;
}

export function tickLegends3(w: World, hero: Entity) {
  tickLantern(w, hero);
  // 불꽃 지팡이: 솟은 불꽃이 터진다(피해는 hurt라 다시 솟지 않는다)
  for (const f of w.fireworks) {
    if ((f.t -= DT) > 1e-9) continue;
    for (const e of w.entities) if (e !== hero && e.state !== 'dead' && Math.hypot(e.x - f.x, e.z - f.z) <= LEGEND3.fireworks.r) hurt(w, e, f.dmg, hero);
    w.blasts.push({ id: w.nextItem++, x: f.x, z: f.z, age: 0, kind: 'fire' });
  }
  w.fireworks = w.fireworks.filter((f) => f.t > 1e-9);
  for (const t of w.threads) t.age += DT;
  w.threads = w.threads.filter((t) => t.age < 0.4);
  // 석궁: 자리
  if (hero.phase === 'roll' || Math.hypot(hero.x - w.plant.x, hero.z - w.plant.z) > 0.05) Object.assign(w.plant, { x: hero.x, z: hero.z, t: 0 });
  else w.plant.t += DT;
  // 칼집: 쉬면 쌓이고, 공격을 시작하면 쌓인 만큼을 한 번에 건다
  const sh = w.sheath;
  if (sh.used) Object.assign(sh, { boost: 0, used: false });
  if (!hasUnique(w, 'sheath')) Object.assign(sh, { t: 0, boost: 0 });
  else if (acting(w, hero)) {
    if (sh.t > 0) sh.boost = Math.min(sh.t, LEGEND3.sheath.hold) * LEGEND3.sheath.perSec;
    sh.t = 0;
  } else sh.t += DT;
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
