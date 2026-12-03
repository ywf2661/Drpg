// 시간 전설 8종(2회차부터 보스 전설 굴림에 섞인다). 설계: docs/superpowers/specs/2026-12-03-loop2-routes-design.md §5
// 찰나의 검(기사): 스킬을 쓴 자리에 1초 뒤 푸른 잔상이 서서 같은 스킬을 절반 위력으로 — 잔상 몸은 afterimage.ts의 Ghost('moment')
// 태엽이 풀린 지팡이(마법사): 잔상 탭에 「폭주하는 시간」(GEAR_SKILLS) — 4초 동안 재사용 대기·마력 무시, 끝나면 2초 반동
// three.js·Math.random 금지.
import { DT, SKILLS, UNIQUE_LIST, UNIQUES, type Entity, type Item, type SkillId, type World } from './rules';
import { hasUnique, makeUnique, rand, rank } from './core';
import { cleave, dashStep, thrustStep } from './abilities';
import { grazeStep, markSlash } from './iaido';

export const TIME = {
  mix: 0.3, // 2회차 이상: 보스 전설 굴림이 시간 전설로 바뀔 확률
  moment: { wait: 1, mult: 0.5, stay: 0.5 }, // 찰나의 검: 잔상이 서기까지(초), 위력, 쓰고 남아 있는 초
  run: { time: 4, cd: 60, recoil: 2 }, // 폭주하는 시간: 지속, 재사용 대기, 시간의 반동(모든 스킬 잠김)
};
export type Clock = { run: number; recoil: number };

export const TIME_LIST = UNIQUE_LIST.filter((id) => UNIQUES[id].time);

// 보스 전설 굴림: 2회차 이상이면 TIME.mix 확률로 시간 전설(지금 직업 것 + 공용). 아니면 null(평소 굴림)
export function timePick(w: World, x: number, z: number, tier = w.maxTier): Item | null {
  if ((w.loop ?? 1) < 2) return null;
  const pool = TIME_LIST.filter((id) => !UNIQUES[id].cls || UNIQUES[id].cls === w.cls);
  if (!pool.length || rand(w) >= TIME.mix) return null;
  return makeUnique(w, pool[Math.floor(rand(w) * pool.length)], x, z, tier);
}

// ── 찰나의 검 ──
// 따라 쓰지 않는 것: 몸에 거는 것(칼 강화·불굴·거인의 칼)·하나뿐인 것(하늘의 대검·깃발·일섬)·역병 탭
const NO_MOMENT: SkillId[] = ['focus', 'flameEdge', 'frostEdge', 'greatsword', 'unbowed', 'unleash', 'resolve', 'banner', 'flash', 'runaway'];
export function momentEcho(w: World, hero: Entity, id: SkillId, x0: number, z0: number, x?: number, z?: number) {
  if (!hasUnique(w, 'momentBlade') || NO_MOMENT.includes(id) || SKILLS[id].cls === 'plague') return;
  if (id === 'cleave' && rank(w, 'chainAxe')) return; // 사슬 가르기: 박힌 사슬은 하나뿐
  const M = TIME.moment;
  w.ghosts.push({ id: w.nextItem++, x: x0, z: z0, facing: hero.facing, kind: 'moment', t: M.stay, full: M.stay, aura: 0, auraAcc: 0, flash: 0, wait: M.wait, queue: [{ id, x: x0, z: z0, ax: x, az: z, age: 0 }], mult: M.mult });
}
// 잔상 사본 p가 시작한 휘두르기·돌진·스쳐 베기를 그 자리에서 끝까지 해낸다(주인공 것은 틱마다 world가 한다).
// 주인공이 쓰던 같은 기록(돌진·스쳐 베기에 맞은 적, 베기 종류)은 건드리지 않게 되돌린다
export function settle(w: World, p: Entity, mult: number) {
  const keep = { dashHit: w.dashHit, grazeHit: w.grazeHit, grazeFrom: w.grazeFrom, slash: w.slash, echoOn: w.echoOn };
  const cuts = w.cuts.length;
  w.echoOn = null; // 칼의 여운은 주인공 몫
  for (let n = 0; n < 200 && p.phase !== 'none'; n++) {
    if (p.phase === 'charge') dashStep(w, p);
    else if (p.phase === 'graze') grazeStep(w, p);
    else if (p.phase === 'thrust') thrustStep(p);
    else break;
  }
  if (p.state === 'attack' && p.skill) (w.slash === 'mark' ? markSlash : cleave)(w, p);
  for (const c of w.cuts.slice(cuts)) c.mult *= mult; // 나중에 베이는 칼선도 잔상 몫
  Object.assign(w, keep);
}

// ── 태엽이 풀린 지팡이 ──
export const running = (w: World) => (w.clock?.run ?? 0) > 0;
export const recoiling = (w: World) => (w.clock?.recoil ?? 0) > 0;
// 폭주하는 시간: 쓰면 TIME.run.time초. 폭주·반동 중에는 다시 못 쓴다
export function runaway(w: World): number {
  if (running(w) || recoiling(w)) return 0;
  w.clock = { run: TIME.run.time, recoil: 0 };
  return TIME.run.cd;
}
// 한 틱: 폭주가 끝나면(지팡이를 벗어도) 반동, 반동이 풀린다
export function tickClock(w: World) {
  const c = w.clock;
  if (!c) return;
  if (c.run > 0 && !hasUnique(w, 'windStaff')) c.run = DT;
  if (c.run > 0 && (c.run -= DT) <= 1e-9) [c.run, c.recoil] = [0, TIME.run.recoil];
  else if (c.recoil > 0) c.recoil = Math.max(0, c.recoil - DT);
  if (c.run <= 0 && c.recoil <= 0) w.clock = undefined;
}
