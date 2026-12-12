// 3막 레이드 보스 「대장장이」(웨이브 2, 설계: docs/superpowers/specs/2026-12-12-smith-rework-design.md — 예전 ① 담금질은 2026-12-01-act3-flight-design.md 2절). three.js·Math.random 금지.
// 잔치에서 칼을 갈아 준 그 대장장이가 굴뚝·화덕·모루와 엉겨 붙은 덩치(키 약 2.6m)가 됐다. 그림은 render/raidfx.ts raidLive(스프라이트 시트, 이 상태를 읽는다).
// 기술: 망치 휘두르기(부채꼴), 모루 내려치기(앞쪽 띠).
// 달아오른 몸은 달군 칼에만 베어진다. 웨이브 2가 열리며 화덕이 터져 광장에 불덩이 셋(chest 'ember', capitalmap EMBERS)이 박힌다.
// 불덩이 곁에서 heat.stand초 가만히 서 있으면(성소 바치기처럼 움직이거나 맞으면 끊긴다) heat.time초 동안 칼이 달궈진다 — 그동안만 피해가 들어간다.
// 대장장이가 쓰러지면 불덩이가 꺼진다.
import { face, hitOf, hurt, rand } from './core';
import { EMBERS } from './capitalmap';
import { CHEST, DT, type Entity, type World } from './rules';

export const SMITH = {
  hp: 4, // 기존 보스 체력의 배수(SKINS raid_smith와 같게 — 보스 체력 줄 수). 예전 공략(늘 절반 + 식으면 두 배, 5.5배)과 싸움 길이가 비슷하게: 이제 달군 동안(한 바퀴의 약 60%)만 제 피해
  body: 0.6, // 몸 반지름(m): 이만큼 더 멀리서도 칼이 닿는다(core canHit)
  rest: 0.9, // 기술 사이 쉬는 초
  slam: { cd: 5, wind: 1.1, stuck: 1.2, pull: 0.6, side: 0, from: 1.2, to: 6.2, half: 1, hit: 0.55, reach: 5.5 }, // 모루: 몸 앞쪽 띠(폭 half × 2, from~to m). 내려친 뒤 stuck초 박혀 있다
  sweep: { wind: 0.6, swing: 0.3, rec: 0.5, r0: 0.4, r1: 3.2, half: 1.6, hit: 0.42, reach: 2.8 }, // 망치: 앞쪽 부채꼴(거의 반원)
  crack: { time: 2, dps: 0.06, every: 0.25 }, // 모루가 남기는 불붙은 금: 남는 초, 위에 서 있으면 초당 최대 체력 몫(every초마다 나눠서)
  heat: { stand: 2, time: 8 }, // 불덩이 곁에 서 있는 초, 칼이 달궈져 있는 초
  pour: { first: 10, cd: 20, wind: 3, stay: 1.5, r: 10, hurt: 0.5 }, // 쇳물 붓기: 첫 회·다음까지(초), 예고, 쇳물이 남는 초, 반지름(m), 젖지 않은 주인공이 잃는 최대 체력 몫
  wet: 6, // 물통에서 물을 뒤집어쓰고 젖어 있는 초
  slag: { n: 2, time: 10, near: 2, far: 5, gap: 2 }, // 쇳물이 빠진 뒤 남는 웅덩이(곁에서 칼을 달군다): 수, 초, 대장장이에게서 거리, 서로 거리
};

export type SmithPhase = 'idle' | 'slamWind' | 'slamStuck' | 'slamPull' | 'sweepWind' | 'sweepSwing' | 'sweepRec' | 'pourWind' | 'pour';
export type SmithState = {
  phase: SmithPhase;
  t: number; // 이 단계에서 흐른 초
  rest: number;
  slamCd: number; // 다음 모루 내려치기까지(초)
  heatT: number; // 칼이 달궈져 남은 초(0 = 달궈지지 않았다)
  heating: { id: number; t: number } | null; // 달구는 중(불덩이 chest id, 쇳물 웅덩이는 -1 - 번호. 흐른 초)
  embers: number[]; // 불덩이 chest id
  pourCd: number; // 다음 쇳물 붓기까지(초)
  pourAt: [number, number]; // 이번 쇳물의 가운데(대장장이 자리)
  burned: boolean; // 이번 쇳물이 주인공에게 닿았다(한 번만)
  wetT: number; // 물을 뒤집어쓰고 젖어 남은 초
  slag: { x: number; z: number; t: number }[]; // 쇳물 웅덩이(t = 남은 초, 0 이하면 식었다)
  cracks: { x: number; z: number; f: number; t: number }[]; // 모루가 남긴 불붙은 금(띠 가운데, 방향, 남은 초)
  crackT: number; // 금 위에서 탄 다음 몫까지(초)
  events: ('slam' | 'swing' | 'heat' | 'heated' | 'cool' | 'pour' | 'douse' | 'steam' | 'slag')[];
};
const states = new WeakMap<World, SmithState>();
export const smithState = (w: World) => states.get(w) ?? null;

function stateOf(w: World): SmithState {
  let s = states.get(w);
  if (!s) states.set(w, (s = { phase: 'idle', t: 0, rest: SMITH.rest, slamCd: 0, heatT: 0, heating: null, embers: plantEmbers(w), pourCd: SMITH.pour.first, pourAt: [0, 0], burned: false, wetT: 0, slag: [], cracks: [], crackT: 0, events: [] }));
  return s;
}

// 화덕 불덩이: 왕도 광장에 셋(이미 박혀 있으면 그대로). 그 칸에 서 있던 이는 가까운 빈 칸으로 비킨다
function plantEmbers(w: World): number[] {
  const had = w.chests.filter((c) => c.kind === 'ember');
  if (had.length || w.land !== 'capital') return had.map((c) => c.id);
  const g = w.grid;
  return EMBERS.map(([x, z]) => {
    const ch = { id: w.chests.length, x, z, open: false, kind: 'ember' as const };
    w.chests.push(ch);
    g.blocked[z * g.w + x] = 1;
    for (const e of [...w.entities, ...w.allies]) if (e.state !== 'dead' && Math.floor(e.x) === x && Math.floor(e.z) === z) [e.x, e.z] = freeNear(w, x, z), (e.path = []);
    return ch.id;
  });
}
const freeNear = (w: World, x: number, z: number): [number, number] => {
  const g = w.grid;
  for (let r = 1; r < 6; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const [cx, cz] = [x + dx, z + dz];
        if (cx >= 0 && cz >= 0 && cx < g.w && cz < g.h && !g.blocked[cz * g.w + cx]) return [cx + 0.5, cz + 0.5];
      }
  return [x + 0.5, z + 1.5];
};
const to = (s: SmithState, phase: SmithPhase) => Object.assign(s, { phase, t: 0 });
// 대장장이 몸 기준 좌표(앞 = 바라보는 쪽, 옆 = 오른쪽 +)
const local = (e: Entity, x: number, z: number) => {
  const [dx, dz] = [x - e.x, z - e.z];
  return { fwd: dx * Math.sin(e.facing) + dz * Math.cos(e.facing), side: dx * Math.cos(e.facing) - dz * Math.sin(e.facing) };
};
const inStrip = (e: Entity, x: number, z: number) => {
  const p = local(e, x, z);
  return p.fwd >= SMITH.slam.from - 1 && p.fwd <= SMITH.slam.to && Math.abs(p.side - SMITH.slam.side) <= SMITH.slam.half;
};

// world.ts act에서 부른다. true = 이번 틱은 이것으로 끝(평소 걷기·휘두르기를 건너뛴다). 걷기(쫓기)는 false로 평소대로
export function blacksmith(w: World, e: Entity, t: Entity | null): boolean {
  const s = stateOf(w);
  const hero = w.entities[0];
  if (!t && hero.state !== 'dead') [e.target, t] = [0, hero];
  s.t += DT;
  s.slamCd = Math.max(0, s.slamCd - DT);
  s.pourCd = Math.max(0, s.pourCd - DT);
  const still = () => Object.assign(e, { path: [], state: 'idle' });
  if (s.phase === 'pourWind') {
    still();
    if (s.t >= SMITH.pour.wind) to(s, 'pour'), (s.burned = false), s.events.push('pour'), scorch(w, e, s);
    return true;
  }
  if (s.phase === 'pour') {
    still();
    burn(w, e, s);
    if (s.t >= SMITH.pour.stay) to(s, 'idle'), (s.rest = SMITH.rest), (s.pourCd = SMITH.pour.cd), leaveSlag(w, s), s.events.push('slag');
    return true;
  }
  if (s.phase === 'slamWind') {
    if (s.t < SMITH.slam.wind) return true;
    s.events.push('slam');
    if (hero.state !== 'dead' && inStrip(e, hero.x, hero.z)) hurt(w, hero, hitOf(w, e, 2.2, SMITH.slam.hit), e); // 구르는 중이면 hurt가 막는다
    s.slamCd = SMITH.slam.cd;
    const mid = (SMITH.slam.from + SMITH.slam.to) / 2;
    s.cracks = [...s.cracks.filter((c) => c.t > 0), { x: e.x + Math.sin(e.facing) * mid + Math.cos(e.facing) * SMITH.slam.side, z: e.z + Math.cos(e.facing) * mid - Math.sin(e.facing) * SMITH.slam.side, f: e.facing, t: SMITH.crack.time }];
    return to(s, 'slamStuck'), true;
  }
  if (s.phase === 'slamStuck') {
    if (s.t >= SMITH.slam.stuck) to(s, 'slamPull');
    return true;
  }
  if (s.phase === 'slamPull') {
    if (s.t >= SMITH.slam.pull) to(s, 'idle'), (s.rest = SMITH.rest);
    return true;
  }
  if (s.phase === 'sweepWind') {
    if (s.t >= SMITH.sweep.wind) to(s, 'sweepSwing'), s.events.push('swing');
    return true;
  }
  if (s.phase === 'sweepSwing') {
    if (s.t >= SMITH.sweep.swing) {
      const p = local(e, hero.x, hero.z);
      const d = Math.hypot(p.fwd, p.side);
      if (hero.state !== 'dead' && d >= SMITH.sweep.r0 && d <= SMITH.sweep.r1 + SMITH.body * 0.3 && Math.abs(Math.atan2(p.side, p.fwd)) <= SMITH.sweep.half) hurt(w, hero, hitOf(w, e, 1.8, SMITH.sweep.hit), e);
      to(s, 'sweepRec');
    }
    return true;
  }
  if (s.phase === 'sweepRec') {
    if (s.t >= SMITH.sweep.rec) to(s, 'idle'), (s.rest = SMITH.rest);
    return true;
  }
  if (s.phase === 'idle' && !s.pourCd) return still(), to(s, 'pourWind'), (s.pourAt = [e.x, e.z]), true; // 쉬는 중이어도 도가니를 치켜든다
  if (!t || t.state === 'dead') return false;
  const d = Math.hypot(t.x - e.x, t.z - e.z);
  if ((s.rest -= DT) > 0) return d <= SMITH.sweep.reach ? (face(e, t), Object.assign(e, { path: [], state: 'idle' }), true) : false; // 쉬는 동안: 가까우면 노려보며 선다
  if (d <= SMITH.sweep.reach) return face(e, t), Object.assign(e, { path: [], state: 'idle' }), to(s, 'sweepWind'), true;
  if (d <= SMITH.slam.reach && !s.slamCd) return face(e, t), Object.assign(e, { path: [], state: 'idle' }), to(s, 'slamWind'), true;
  return false;
}

// 쇳물이 쏟아지는 순간: 원 안의 감염자는 타 죽는다
function scorch(w: World, boss: Entity, s: SmithState) {
  for (const m of w.entities) if (m.kind !== 'hero' && m !== boss && m.id >= 0 && m.state !== 'dead' && Math.hypot(m.x - s.pourAt[0], m.z - s.pourAt[1]) <= SMITH.pour.r) hurt(w, m, m.hp + 1);
}
// 쇳물이 남아 있는 동안: 원 안에 든 주인공 — 젖었으면 김만, 아니면 최대 체력의 몫을 한 번(구르기·무적으로 못 막는다)
function burn(w: World, boss: Entity, s: SmithState) {
  const hero = w.entities[0];
  if (s.burned || hero.state === 'dead' || Math.hypot(hero.x - s.pourAt[0], hero.z - s.pourAt[1]) > SMITH.pour.r) return;
  s.burned = true;
  if (s.wetT > 0) return void s.events.push('steam');
  hurt(w, hero, Math.round(hero.maxHp * SMITH.pour.hurt), boss, true);
}
// 쇳물이 빠지면 대장장이 둘레에 웅덩이가 남는다(걸을 수 있는 칸, 서로 떨어져)
function leaveSlag(w: World, s: SmithState) {
  const g = w.grid;
  const { n, time, near, far, gap } = SMITH.slag;
  s.slag = [];
  for (let tries = 0; tries < 60 && s.slag.length < n; tries++) {
    const a = rand(w) * Math.PI * 2;
    const d = near + rand(w) * (far - near);
    const [cx, cz] = [Math.floor(s.pourAt[0] + Math.sin(a) * d), Math.floor(s.pourAt[1] + Math.cos(a) * d)];
    if (cx < 0 || cz < 0 || cx >= g.w || cz >= g.h || g.blocked[cz * g.w + cx]) continue;
    const [x, z] = [cx + 0.5, cz + 0.5];
    if (s.slag.some((p) => Math.hypot(p.x - x, p.z - z) <= gap)) continue;
    s.slag.push({ x, z, t: time });
  }
}
// 불붙은 금 위에 선 주인공: every초마다 최대 체력의 몫(갑옷을 거치지 않는다)
function scald(w: World, boss: Entity, s: SmithState) {
  const hero = w.entities[0];
  const len = (SMITH.slam.to - SMITH.slam.from) / 2;
  const on = hero.state !== 'dead' && s.cracks.some((c) => {
    if (c.t <= 0) return false;
    const [dx, dz] = [hero.x - c.x, hero.z - c.z];
    return Math.abs(dx * Math.sin(c.f) + dz * Math.cos(c.f)) <= len && Math.abs(dx * Math.cos(c.f) - dz * Math.sin(c.f)) <= SMITH.slam.half;
  });
  if (!on) return void (s.crackT = 0);
  if ((s.crackT -= DT) > 0) return;
  s.crackT = SMITH.crack.every;
  hurt(w, hero, Math.round(hero.maxHp * SMITH.crack.dps * SMITH.crack.every), boss, true);
}
// 물통을 눌렀다(gimmicks touchChest): 머리 위로 물을 끼얹는다. 달군 칼은 그대로
export function douse(w: World) {
  const s = states.get(w);
  if (!s) return;
  s.wetT = SMITH.wet;
  s.events.push('douse');
}

// 매 틱(gimmicks.ts — 기절해 있어도): 칼 달구기(성소 바치기와 같은 규칙), 달군 시간, 쓰러지면 불덩이가 꺼진다
export function tickSmith(w: World) {
  const s = states.get(w);
  if (!s) return;
  const hero = w.entities[0];
  const boss = w.entities.find((e) => e.skin === 'raid_smith' && e.state !== 'dead');
  if (!boss) {
    for (const id of s.embers) w.chests[id].open = true;
    if (s.phase !== 'idle') to(s, 'idle');
    return void Object.assign(s, { heatT: 0, heating: null, slag: [], cracks: [] });
  }
  if (s.heatT > 0 && (s.heatT -= DT) <= 0) (s.heatT = 0), s.events.push('cool');
  s.wetT = Math.max(0, s.wetT - DT);
  for (const p of s.slag) p.t -= DT;
  for (const c of s.cracks) c.t -= DT;
  scald(w, boss, s);
  // 달굴 자리: 불덩이(chest id) 또는 식지 않은 쇳물 웅덩이(-1 - 번호)
  const spot = (id: number): [number, number] | null => {
    if (id < 0) {
      const p = s.slag[-1 - id];
      return p && p.t > 0 ? [p.x, p.z] : null;
    }
    const c = w.chests[id];
    return c.open ? null : [c.x + 0.5, c.z + 0.5];
  };
  const near = (id: number, r: number) => {
    const p = spot(id);
    return !!p && Math.hypot(hero.x - p[0], hero.z - p[1]) <= r;
  };
  if (!s.heating && hero.state === 'idle' && !hero.path.length) {
    const id = [...s.embers, ...s.slag.map((_, k) => -1 - k)].find((k) => near(k, CHEST.reach));
    if (id !== undefined) (s.heating = { id, t: 0 }), s.events.push('heat');
  }
  if (!s.heating) return;
  const h = s.heating;
  h.t += DT;
  if (hero.state !== 'idle' || hero.path.length > 0 || w.calmT < h.t - DT || !near(h.id, CHEST.reach + 0.5)) s.heating = null;
  else if (h.t >= SMITH.heat.stand) (s.heating = null), (s.heatT = SMITH.heat.time), s.events.push('heated');
}

// core.ts hurt에서 부른다: 몸에 실제로 들어갈 피해. 달군 칼(소환수도 그동안)만 들어가고, 아니면 튕긴다
export function smithTake(w: World, e: Entity, raw: number, hero: boolean): number {
  const s = stateOf(w);
  if (s.heatT > 0) return raw;
  if (hero && !w.combos.some((c) => c.kind === 'ward' && c.age < 0.5)) w.combos.push({ id: w.nextItem++, x: e.x, z: e.z, kind: 'ward', age: 0 }); // 달아오른 몸에 튕긴다
  return 0;
}
