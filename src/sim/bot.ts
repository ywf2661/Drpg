// 테스트용 봇: sim만으로 1~5층을 끝까지 플레이한다(밸런스 회귀 테스트·조정용).
import { bossScale, cyclePower, FLOORS, floorPower, hitScale, loopBossBars, loopCycle, loopPower } from './dungeon';
import { kingOn, kingSlot } from './blight';
import { answerReady, potionMax } from './light';
import { PLAGUE_MAX, type Route } from './loop2';
import { makeMap, opposite, type Side } from './wilds';
import { buy, deathGold, sell } from '../shop';
import { act2Land, depthOf, LAND_LIST, MAX_LEVEL, tierOf, isPassive, MARK_LETTER, markBit, openLands, STORY } from './rules';
import { GRAPPLE, learn, toughenBoss, uniqueOf, BASIC, canAfford, copyMods, createWorld, exitAt, sideOf, KEY_CD, KEYS, LANDS, learnBlock, newSkills, type Land, DT, isBetter, outcome, RANGE, ROLL, setLevel, step, TELL, TREES, winding, type BagItem, type Command, type Gear, type HeroClass, type SkillId, type SkillName, type World } from './world';
import { aground, cfgOf, gap, isRiver, wheelHits } from './ferryman';
import { kingState, ROYAL } from './kingraid';
import { ROYAL2, royal2 } from './kingraid2';
import { KLIGHT, kingSpared, lightKing } from './kinglight';
import { kingShelled, plagueKingdom } from './kingplague';
import { startField, turnKing } from './flight';
import { walkable } from './path';
import { CX, generateCapital } from './capitalmap';
import { SMITH, smithState } from './blacksmith';
import { spawnNear } from './gimmicks';

type Carry = { pity: number; cls: HeroClass; potions: number; gear: Gear; mods: World['mods']; level: number; xp: number; gold: number; ranks: World['ranks']; keys: World['keys']; points: number; bag: BagItem[] };
const START = (cls: HeroClass): Carry => ({ pity: 0, cls, potions: 2, gear: { weapon: 2, armor: 2, helm: 2, boots: 2 }, mods: { weapon: [], armor: [], helm: [], boots: [] }, level: 1, xp: 0, gold: 0, ...newSkills(cls), points: 0, bag: [] });
// 봇이 포인트를 넣는 스킬: 예전 스킬 넷(BASIC)과, 그중 궁극기에 이르는 같은 탭의 아래 단계들. 칸은 BASIC 순서 그대로
// 칸 이름은 옛 이름 그대로다: dash=스쳐 베기, shout=일섬, throw=가르기(칼의 여운이 실린다)
const IAIDO: SkillId[] = ['mark', 'graze', 'flash', 'cleave']; // 발도 빌드의 칸 순서(Q W E R)
const IAIDO_LEARN: SkillId[] = [...IAIDO, 'echo'];
// 검술 연계 빌드(dash=찌르기, throw=결단의 일격)와, 결단의 일격 대신 불 벼림을 넣은 벼림 빌드. 연계·벼림 밸런스 측정용
const SWORD: SkillId[] = ['cleave', 'thrust', 'shout', 'resolve'];
const TEMPER: SkillId[] = ['cleave', 'thrust', 'shout', 'flameEdge'];
// 잔상 빌드: 마법사 기본 빌드의 서리 고리(dash 칸)를 잔상 남기기로. 잔상 밸런스 측정용
const AFTER: SkillId[] = ['fireball', 'afterimage', 'lightning', 'ward'];
// 매 빌드: 궁수 기본 빌드의 집중(throw 칸)을 덮쳐라로(봇은 throw 칸을 적이 보이면 쓴다 → 가까운 적). 매 밸런스 측정용
const HAWK_BUILD: SkillId[] = ['pierce', 'grapple', 'rain', 'swoop'];
// 곡예 빌드: 궁수 기본 빌드의 화살비(shout 칸)를 공중제비 사격으로, 집중(throw 칸)을 숨 멈춤으로. 곡예 밸런스 측정용
const ACROBAT: SkillId[] = ['pierce', 'grapple', 'flip', 'breath'];
export type Build = 'basic' | 'iaido' | 'sword' | 'temper' | 'afterimage' | 'hawk' | 'acrobat';
const SLOTS: Record<Build, SkillId[] | null> = { basic: null, iaido: IAIDO, sword: SWORD, temper: TEMPER, afterimage: AFTER, hawk: HAWK_BUILD, acrobat: ACROBAT };
const LEARN = (cls: HeroClass, build: Build = 'basic'): SkillId[] => (build === 'iaido' ? IAIDO_LEARN : SLOTS[build] ?? BASIC[cls]).flatMap((id) => { const t = TREES[cls].find((t) => t.skills.includes(id))!; return t.skills.slice(0, t.skills.indexOf(id) + 1); });
// 빌드 스킬을 다 찍은 뒤 남는 포인트: 그 스킬들이 있는 탭의 패시브까지(칸이 필요 없고, 같은 탭 포인트는 시너지로 피해도 올린다)
const MORE = (cls: HeroClass, build: Build = 'basic'): SkillId[] => {
  const tabs = new Set(LEARN(cls, build).map((id) => TREES[cls].findIndex((t) => t.skills.includes(id))));
  return TREES[cls].filter((_, i) => tabs.has(i)).flatMap((t) => t.skills.slice(0, t.skills.findIndex(isPassive) + 1));
};
const THINK = Math.round(0.25 / DT); // 봇은 0.25초마다 판단

function makeFloor(seed: number, n: number, c: Carry, land: Land, from: Side): World {
  return loadCarry(createWorld(seed, makeMap(seed, n, land, from), floorPower(n), 1, LANDS[land].skins), c, land, tierOf(depthOf(land, n)));
}
function loadCarry(w: World, c: Carry, land: Land, maxTier: number): World {
  w.cls = c.cls;
  w.land = land;
  w.potions = c.potions;
  w.gear = { ...c.gear };
  w.mods = copyMods(c.mods);
  w.gold = c.gold;
  w.ranks = { ...c.ranks };
  w.keys = { ...c.keys };
  w.points = c.points;
  w.bag = [...c.bag];
  w.pity = c.pity;
  w.maxTier = maxTier;
  setLevel(w, c.level, c.xp);
  return w;
}

// 간단한 플레이어: 체력이 낮으면 물약, 가까운 적부터 공격, 스킬은 뻔한 상황에만(무리면 가르기, 둘러싸이거나 보스 예고면 함성,
// 멀리서 쏘는 적에겐 도끼·돌진), 좋은 아이템 줍기, 다 잡으면 계단(바깥 지역은 같은 지역 출구). dodge면 바닥의 예고 구역은 걸어 나가고 평타·화살·화염구는 굴러서 피한다
export function think(w: World, skills: boolean, dodge: boolean, land: Land = 'dungeon', build: Build = 'basic'): Command[] {
  const hero = w.entities[0];
  const cmds: Command[] = [];
  if (hero.hp < hero.maxHp * 0.6 && w.potions > 0) cmds.push({ type: 'drink' }); // 서서히 차므로 미리 마신다
  if (answerReady(w) && w.entities.some((e) => e.kind !== 'hero' && e.state !== 'dead' && Math.hypot(e.x - hero.x, e.z - hero.z) < 7)) cmds.push({ type: 'drink' }); // 빛 게이지 가득: 기도의 응답(적이 곁에 있을 때)
  const d = (x: number, z: number) => Math.hypot(x - hero.x, z - hero.z);
  // 닫힌 사슬 문이 있으면 걸어서 갈 수 있는 곳만 상대한다(문 뒤의 적·아이템은 문을 연 뒤에)
  const closed = w.gates.filter((g) => !g.open);
  const seen = closed.length || act2Land(w.land) ? reachable(w, hero.x, hero.z) : null; // 2막 땅: 물·허공·퍼즐 너머의 적은 빼고
  const ok = (x: number, z: number) => !seen || seen[Math.floor(z) * w.grid.w + Math.floor(x)] === 1;
  const spared = kingSpared(w); // 빛 2단계: 무릎 꿇은 국왕은 때려도 소용없다
  const shell = kingShelled(w); // 역병 2단계: 검은 막을 두른 국왕도 때려도 소용없다 — 호수의 심장부터
  const prio = (e: { skin?: string; x: number; z: number }) => d(e.x, e.z) - (e.skin === 'king_arm' && d(e.x, e.z) < 8 ? 20 : 0) - (e.skin === 'lake_heart' ? 30 : 0); // 2회차 국왕: 스며드는 줄의 끊을 자리·호수의 심장부터
  const foes = w.entities.filter((e) => e.kind !== 'hero' && e.state !== 'dead' && ok(e.x, e.z) && !((spared || shell) && e.skin === 'raid_king')).sort((a, b) => prio(a) - prio(b));
  const near = (r: number) => foes.filter((e) => d(e.x, e.z) < r).length;
  const ready = (k: SkillName) => { const id = kingSlot(w, k); return !!id && id !== 'plagueKing' && w[KEY_CD[k]] <= 0 && canAfford(w, id); }; // 칸에 스킬이 있고(검은 기사면 검은 판) 재사용 대기가 끝났고 기력·마나가 된다(역병의 왕은 따로)
  const plague = w.route === 'plague';
  const king = plague && kingOn(w); // 검은 기사: Q W E R가 검은 기사 스킬이다
  // 검은 기사 동안 평타는 긴 검 베기(근접)라 원거리 직업도 붙어 싸운다(거리 벌리기 없이)
  const wiz = w.cls === 'wizard' && !king;
  const rng = w.cls === 'ranger' && !king;
  const nec = w.cls === 'necromancer' && !king;
  if (skills && w.points > 0) {
    // 포인트는 배울 수 있는 것 중 가장 낮은 단계부터(같으면 LEARN 순서)
    const free = (ids: SkillId[]) => ids.filter((id) => !learnBlock(w, id) && !(id === 'flameEdge' && w.ranks.flameEdge)); // 불 벼림은 1점만
    const first = free(LEARN(w.cls, build));
    const can = first.length ? first : free(MORE(w.cls, build));
    if (can.length) cmds.push({ type: 'learn', skill: can.reduce((a, b) => ((w.ranks[b] ?? 0) < (w.ranks[a] ?? 0) ? b : a)) });
  }
  // 예전 스킬 넷은 예전 칸에(봇의 판단이 칸 이름을 스킬로 본다)
  // 역병 루트: 물약 칸이 역병의 왕(변신 중엔 역병의 군주)
  const slots = SLOTS[build] ?? BASIC[w.cls];
  if (skills) KEYS.forEach((k, i) => w.ranks[slots[i]] && w.keys[k] !== slots[i] && cmds.push({ type: 'bind', key: k, skill: slots[i] }));
  // 예고된 위험 구역 안이면 다른 일은 접고 바깥으로 걸어 나간다
  const zone = dodge && w.zones.find((z) => d(z.x, z.z) < z.r + 0.3);
  if (zone) {
    const k = d(zone.x, zone.z) || 1;
    return [...cmds, { type: 'move', x: zone.x + ((hero.x - zone.x) / k) * (zone.r + 1.2), z: zone.z + ((hero.z - zone.z) / k) * (zone.r + 1.2) }];
  }
  // 2회차 국왕: 검은 해일·왕의 역병 할퀴기를 피한다
  const royal = dodge ? kingDodge(w, hero) : null;
  if (royal) return [...cmds, royal];
  // 기도의 응답: 내려온 기도하는 자는 제자리에 선다 — 멀어졌으면 그 곁으로 돌아가 함께 싸운다
  const P = w.lit?.prayer;
  if (P?.landed && d(P.x, P.z) > 5) return [...cmds, { type: 'move', x: P.x, z: P.z }];
  // 평타를 준비 중인 적이 닿을 거리거나 화살·화염구가 코앞이면 구른다(적 반대쪽, 구르는 동안 무적)
  const swings = foes.filter((e) => e.state === 'attack' && winding(e) && d(e.x, e.z) < RANGE + 0.3);
  if (dodge && swings.length && hero.phase === 'none') {
    // 받아치기가 되면 가르기(마법사는 서리 고리, 궁수는 관통 사격)로 끊고, 아니면 맞기 직전에 구른다(순간이동)
    if (skills && !wiz && !nec && ready('cleave')) return [...cmds, { type: 'skill', x: swings[0].x, z: swings[0].z }];
    if (skills && wiz && ready('dash')) return [...cmds, { type: 'dash' }];
    if (ROLL.on && w.rollCd <= 0 && swings.some((e) => e.attackT >= TELL[e.kind]! - 0.3)) return [...cmds, { type: 'roll' }];
  }
  if (dodge && ROLL.on && w.rollCd <= 0 && hero.phase === 'none' && w.shots.some((s) => (s.kind === 'arrow' || s.kind === 'fire') && d(s.x, s.z) < 2.5)) return [...cmds, { type: 'roll' }];
  if (skills && plague && !king) {
    // 역병 루트: 게이지가 가득하면 보스·해골 왕 앞이나 셋 넘게 모였을 때 검은 기사로
    const big = foes.some((e) => (e.kind === 'boss' || e.kind === 'king') && d(e.x, e.z) < 7);
    if ((w.plague ?? 0) >= PLAGUE_MAX && (big || near(5) >= 3)) cmds.push({ type: 'fifth' });
  }
  if (skills && king && near(5) >= 2) cmds.push({ type: 'fifth' }); // 검은 기사: 둘 넘게 붙으면 역병의 군주(2막 엔딩 전이면 잠겨 있다)
  if (skills && king && w.cls !== 'knight') {
    // 검은 기사(원거리 직업): 6m 안에 적이 있으면 Q W E R의 검은 판을 가까운 적에게 차례로
    const t = foes.find((e) => d(e.x, e.z) < 6);
    if (t) for (const [k, type] of [['cleave', 'skill'], ['dash', 'dash'], ['shout', 'shout'], ['throw', 'throw']] as const) if (ready(k)) cmds.push({ type, x: t.x, z: t.z });
  }
  if (wiz) {
    // 마법사: 화염구는 가까운 적에게, 낙뢰는 보스·해골 왕 또는 가까운 적에게, 붙으면 서리 고리, 맞고 있으면 방패
    const t = foes.find((e) => d(e.x, e.z) < 8);
    const big = foes.find((e) => (e.kind === 'boss' || e.kind === 'king') && d(e.x, e.z) < 8);
    if (skills && t && ready('cleave')) cmds.push({ type: 'skill', x: t.x, z: t.z });
    if (skills && (big ?? t) && ready('shout')) cmds.push({ type: 'shout', x: (big ?? t)!.x, z: (big ?? t)!.z });
    if (build === 'afterimage') {
      // 잔상: 적이 4m 안에 둘 이상이면 그 자리에 남기고 물러선다(조준 없는 순간이동 = 가까운 적의 반대쪽)
      if (skills && ready('dash') && near(4) >= 2) cmds.push({ type: 'dash' }, ...(ROLL.on && w.rollCd <= 0 ? [{ type: 'roll' } as Command] : []));
    } else if (skills && ready('dash') && (near(2.5) >= 2 || (big?.phase === 'windup' && d(big.x, big.z) < 3))) cmds.push({ type: 'dash' });
    if (skills && ready('throw') && (hero.hp < hero.maxHp * 0.7 || near(2) >= 2)) cmds.push({ type: 'throw' });
  } else if (rng) {
    // 궁수: 관통 사격은 가까운 적에게, 보스에겐 갈고리로 날아가 걷어차고 적이 붙으면 반대쪽으로 갈고리, 화살비는 보스·해골 왕 또는 가까운 적에게, 적이 보이면 집중.
    // 붙으면 굴러서 거리를 벌린다(조준 없는 구르기 = 가까운 적의 반대쪽)
    const t = foes.find((e) => d(e.x, e.z) < 8);
    const big = foes.find((e) => (e.kind === 'boss' || e.kind === 'king') && d(e.x, e.z) < 8);
    const close = foes.find((e) => d(e.x, e.z) < 4);
    if (skills && t && ready('cleave')) cmds.push({ type: 'skill', x: t.x, z: t.z });
    const hook = skills && ready('dash');
    if (hook && !w.fm && big && d(big.x, big.z) > 3) cmds.push({ type: 'dash', x: big.x, z: big.z }); // 갈고리 화살: 보스에겐 날아가 걷어차 기절(물 위 결전에선 안 한다 — 배로 날아가 물가에 막힌다)
    else if (hook && close) {
      // 갈고리 화살: 붙은 적의 반대쪽으로 쏴 벽·기둥까지 날아가 거리를 벌린다
      const dd = d(close.x, close.z) || 1;
      cmds.push({ type: 'dash', x: hero.x + ((hero.x - close.x) / dd) * GRAPPLE.range, z: hero.z + ((hero.z - close.z) / dd) * GRAPPLE.range });
    }
    if (build === 'acrobat') {
      // 곡예: 붙으면 공중제비, 보스·해골 왕이 보이면 숨 멈춤
      if (skills && near(2) >= 1 && ready('shout') && close) cmds.push({ type: 'shout', x: close.x, z: close.z });
      if (skills && big && ready('throw') && w.slowT <= 0) cmds.push({ type: 'throw' });
    } else {
      if (skills && (big ?? t) && ready('shout')) cmds.push({ type: 'shout', x: (big ?? t)!.x, z: (big ?? t)!.z });
      if (skills && t && ready('throw')) cmds.push({ type: 'throw' });
    }
    if (dodge && ROLL.on && w.rollCd <= 0 && hero.phase === 'none' && near(2) >= 1) return [...cmds, { type: 'roll' }];
  } else if (nec) {
    // 강령술사: 적이 보이면 해골·시체 거인, 표식은 보스·해골 왕 또는 가까운 적에게, 보스거나 여럿이면 해골 왕
    const t = foes.find((e) => d(e.x, e.z) < 8);
    const big = foes.find((e) => (e.kind === 'boss' || e.kind === 'king') && d(e.x, e.z) < 8);
    if (skills && t && ready('cleave')) cmds.push({ type: 'skill' });
    if (skills && (big ?? t) && ready('shout')) cmds.push({ type: 'shout', x: (big ?? t)!.x, z: (big ?? t)!.z });
    if (skills && t && ready('dash')) cmds.push({ type: 'dash' });
    if (skills && ready('throw') && (big || near(6) >= 3)) cmds.push({ type: 'throw' });
  } else if (build !== 'iaido' && near(2) >= 2) cmds.push({ type: 'skill' });
  if (skills && w.cls === 'knight' && build === 'iaido') {
    // 발도: 무리면 일섬, 가까운 적은 스쳐 베기로 지나가고, 붙은 적엔 그어두기, 둘 넘게 붙으면 가르기(칼의 여운이 실린다)
    const f = foes[0];
    if (near(6) >= 3 && ready('shout')) cmds.push({ type: 'shout' });
    else if (f && d(f.x, f.z) < 5 && ready('dash')) cmds.push({ type: 'dash', x: f.x, z: f.z });
    else if (f && d(f.x, f.z) < 2 && ready('cleave')) cmds.push({ type: 'skill', x: f.x, z: f.z });
    if (ready('throw') && near(2) >= 2) cmds.push({ type: 'throw' });
  } else if (skills && w.cls === 'knight' && (build === 'sword' || build === 'temper')) {
    // 검술 연계: 붙은 적에게 가르기 → 2초 안에 찌르기(가르기 후딜을 끊는다) → 단이 둘 넘게 쌓였으면 결단의 일격.
    // 벼림 빌드는 칼이 비었으면 가르기 직전에 불 벼림
    const big = foes.find((e) => (e.kind === 'boss' || e.kind === 'king') && d(e.x, e.z) < 7);
    if (ready('shout') && (near(3) >= 2 || big?.phase === 'windup')) cmds.push({ type: 'shout' });
    const f = big ?? foes[0];
    if (f && d(f.x, f.z) < 3) {
      if (build === 'sword' && w.form.n >= 2 && ready('throw')) cmds.push({ type: 'throw', x: f.x, z: f.z });
      else if (w.form.last === 'cleave' && w.form.t > 0 && ready('dash')) cmds.push({ type: 'dash', x: f.x, z: f.z });
      else if (ready('cleave')) {
        if (build === 'temper' && !w.edge.kind && ready('throw')) cmds.push({ type: 'throw' });
        cmds.push({ type: 'skill', x: f.x, z: f.z });
      } else if (ready('dash')) cmds.push({ type: 'dash', x: f.x, z: f.z });
    }
  } else if (skills && w.cls === 'knight') {
    const big = foes.find((e) => (e.kind === 'boss' || e.kind === 'king') && d(e.x, e.z) < 7);
    if (ready('shout') && (near(3) >= 2 || big?.phase === 'windup')) cmds.push({ type: 'shout' });
    const shooter = foes.find((e) => (e.kind === 'archer' || e.kind === 'mage') && d(e.x, e.z) > 2.5 && d(e.x, e.z) < 8);
    if (shooter && ready('throw')) cmds.push({ type: 'throw', x: shooter.x, z: shooter.z });
    else if (shooter && ready('dash') && d(shooter.x, shooter.z) > 3.5) cmds.push({ type: 'dash', x: shooter.x, z: shooter.z });
  }
  // 뱃사공 결전(4구역 웅덩이 사공도): 물이 찼으면 배가 다가올 바퀴 곁에서 기다렸다가 배가 그 쪽에 오면 돌리고, 배가 바닥에 걸렸으면 친다
  const fm = w.fm;
  const ferry = fm && w.entities.find((e) => isRiver(e) && e.state !== 'dead');
  const fc = fm && cfgOf(fm);
  if (fm && fc && ferry && Math.hypot(hero.x - fm.cx, hero.z - fm.cz) <= fc.reach + 2) {
    if (aground(fm) && fm.phase === 'drain') {
      // 물이 빠지는 동안 물가를 따라 배 쪽으로 들어간다
      const [dx, dz] = [hero.x - fm.cx, hero.z - fm.cz];
      const k = (fm.r + 1.2) / (Math.hypot(dx, dz) || 1);
      if (k < 1) return [...cmds, { type: 'move', x: fm.cx + dx * k, z: fm.cz + dz * k }];
    }
    if (fm.phase === 'dry') return hero.target === ferry.id ? cmds : [...cmds, { type: 'attack', targetId: ferry.id }]; // 딜 타이밍엔 마을 사람을 두고 뱃사공부터
    if (fm.phase === 'full' && !foes.some((e) => e !== ferry && d(e.x, e.z) < 3)) {
      // 배가 가장 먼저 닿을 멀쩡한 바퀴(걸어가는 시간보다 늦게 닿는 것 중)
      const speed = (Math.PI * 2) / (ferry.hp <= ferry.maxHp / 2 && ferry.kind === 'boss' ? fc.lapHalf : fc.lap);
      const ahead = (k: number) => {
        const a = (((fm.docks[k] - fm.ang) * fm.spin) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); // 도는 쪽으로 남은 각
        return a <= fc.window ? 0 : (a - fc.window * 0.6) / speed;
      };
      const best = fm.ids
        .map((id, k) => ({ k, ch: w.chests[id], walk: d(w.chests[id].x + 0.5, w.chests[id].z + 0.5) / 4 }))
        .filter((o) => !fm.wheels[o.k])
        .sort((a, b) => Math.max(ahead(a.k), a.walk) - Math.max(ahead(b.k), b.walk))[0];
      if (best) {
        const { ch } = best;
        const [ox, oz] = [ch.x + 0.5 - fm.cx, ch.z + 0.5 - fm.cz];
        const o = Math.hypot(ox, oz) || 1;
        const [sx, sz] = [ch.x + 0.5 + (ox / o) * 1.1, ch.z + 0.5 + (oz / o) * 1.1]; // 바퀴 바깥쪽 곁
        if (wheelHits(fm, best.k) && gap(fm.ang, fm.docks[best.k]) < fc.window * 0.75 && d(ch.x + 0.5, ch.z + 0.5) < 2.2) return w.opening === ch.id ? cmds : [...cmds, { type: 'open', chestId: ch.id }];
        if (d(sx, sz) > 0.6) return [...cmds, { type: 'move', x: sx, z: sz }];
        return cmds; // 바퀴 곁에서 배를 기다린다
      }
    }
  }
  const wanted = w.items.find((i) => ok(i.x, i.z) && (i.kind === 'gold' ? true : i.kind === 'potion' ? w.potions < potionMax(w, 8) : isBetter(w, i)));
  if (foes.length && (d(foes[0].x, foes[0].z) < 9 || !wanted)) {
    if (hero.target !== foes[0].id) cmds.push({ type: 'attack', targetId: foes[0].id });
  } else if (wanted) cmds.push(wanted.kind === 'gold' || wanted.kind === 'potion' ? { type: 'move', x: wanted.x, z: wanted.z } : { type: 'take', itemId: wanted.id });
  else if (closed.length && !ok(w.stairs ? w.stairs[0] : -1, w.stairs ? w.stairs[1] : -1)) {
    // 갈 곳이 문으로 막혔다(계단, 또는 문 뒤의 보스·적): 닿을 수 있는 가장 가까운 문 앞으로 가서 도끼로 연다
    const doors = closed
      .map((g) => ({ g, side: ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]) => [g.x + dx, g.z + dz] as const).find(([x, z]) => ok(x, z)) }))
      .filter((o) => o.side)
      .sort((a, b) => d(a.g.x + 0.5, a.g.z + 0.5) - d(b.g.x + 0.5, b.g.z + 0.5));
    const door = doors[0];
    const opener = nec ? 'shout' : wiz || rng ? 'skill' : 'throw'; // 마법사는 화염구, 궁수는 관통 사격, 강령술사는 저주로 연다
    if (door && d(door.g.x + 0.5, door.g.z + 0.5) < 2 && ready(opener === 'skill' ? 'cleave' : opener)) cmds.push({ type: opener, x: door.g.x + 0.5, z: door.g.z + 0.5 });
    else if (door) cmds.push({ type: 'move', x: door.side![0] + 0.5, z: door.side![1] + 0.5 });
  } else {
    const exit = w.exits.find((e) => e.to === land);
    if (exit) cmds.push({ type: 'move', x: exit.x + 0.5, z: exit.z + 0.5 });
    else if (w.stairs) cmds.push({ type: 'move', x: w.stairs[0] + 0.5, z: w.stairs[1] + 0.5 });
  }
  return cmds;
}

// 2회차 국왕의 큰 패턴을 피하는 한 수(없으면 null). 구르기는 무적이라 넘어서 빠진다(마법사는 순간이동)
function kingDodge(w: World, hero: World['entities'][number]): Command | null {
  const kg = w.entities.find((e) => e.skin === 'raid_king' && e.state !== 'dead');
  const s = kg ? kingState(w) : null;
  if (!kg || !s || hero.state === 'dead' || hero.phase !== 'none') return null;
  const canRoll = ROLL.on && w.rollCd <= 0;
  const roll: Command | null = canRoll ? { type: 'roll' } : null;
  const rollTo = (dx: number, dz: number): Command | null => (canRoll ? { type: 'roll', x: hero.x + dx * 3, z: hero.z + dz * 3 } : null);
  // 1회차부터의 패턴: 가로 채찍(앞 부채꼴 r0~r1) — 몸에 바짝 붙거나 끝에 구른다, 세로 채찍(겨눈 줄) — 옆으로, 불꽃·주먹 자리 — 밖으로
  const R = ROYAL;
  const [kx, kz] = [hero.x - kg.x, hero.z - kg.z], kd = Math.hypot(kx, kz) || 1;
  if (s.phase === 'sweepWind') {
    const off = Math.abs(Math.atan2(kx * Math.cos(kg.facing) - kz * Math.sin(kg.facing), kx * Math.sin(kg.facing) + kz * Math.cos(kg.facing)));
    if (kd >= R.sweep.r0 - 0.6 && kd <= R.sweep.r1 + 0.6 && off <= R.sweep.half + 0.25) {
      if (s.t >= R.sweep.wind - 0.25 && canRoll) return rollTo(kx / kd, kz / kd); // 구르는 동안은 무적
      if (kd < R.sweep.r0 + 2.3) return { type: 'move', x: kg.x + (kx / kd) * (R.sweep.r0 - 1), z: kg.z + (kz / kd) * (R.sweep.r0 - 1) }; // 몸에 바짝 붙으면 안 닿는다
    }
  }
  if (s.phase === 'slamWind') {
    const along = kx * s.dir[0] + kz * s.dir[1], side = kx * s.dir[1] - kz * s.dir[0];
    if (along >= R.slam.from - 0.6 && along <= R.slam.to + 0.6 && Math.abs(side) <= R.slam.w + 0.8) {
      const sg = side >= 0 ? 1 : -1;
      if (s.t >= R.slam.wind - 0.25 && canRoll) return rollTo(s.dir[1] * sg, -s.dir[0] * sg);
      return { type: 'move', x: hero.x + s.dir[1] * sg * 3, z: hero.z - s.dir[0] * sg * 3 };
    }
  }
  // 떨어질 자리(불꽃·주먹): 안에 서 있으면 어느 자리에도 들지 않는 가까운 곳으로(곧 떨어지면 구른다)
  const marks = [...s.shells.map((m) => ({ x: m.x, z: m.z, t: m.t, r: R.fire.r })), ...s.pounds.map((m) => ({ x: m.x, z: m.z, t: m.t, r: R.frenzy.r }))];
  const inside = (x: number, z: number, pad: number) => marks.filter((m) => Math.hypot(x - m.x, z - m.z) <= m.r + pad);
  const under = inside(hero.x, hero.z, 0.35).filter((m) => m.t < 1.3);
  if (under.length) {
    const soon = Math.min(...under.map((m) => m.t));
    let best: [number, number] | null = null;
    for (const r of [2.2, 3.2, 4.5]) for (let i = 0; i < 16 && !best; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2, [x, z] = [hero.x + Math.sin(a) * r, hero.z + Math.cos(a) * r];
      if (walkable(w.grid, Math.floor(x), Math.floor(z)) && !inside(x, z, 0.4).length) best = [x, z];
    }
    if (best) {
      const bd = Math.hypot(best[0] - hero.x, best[1] - hero.z);
      if ((soon < 0.3 || bd / 4 > soon) && canRoll) return rollTo((best[0] - hero.x) / bd, (best[1] - hero.z) / bd);
      return { type: 'move', x: best[0], z: best[1] };
    }
    if (soon < 0.3 && roll) return roll;
  }
  // 광폭화: 주먹이 r1 + 1 안의 주인공을 노린다 — 그 밖으로 물러나 있다가 끝나면 돌아간다
  if ((s.phase === 'frenzy' || (s.frenzied && s.frenzyCd < 1.2 && s.phase === 'idle')) && kd < R.frenzy.r1 + 2) {
    // 국왕 반대쪽부터 둘레를 돌며 걸어 갈 수 있는 자리
    const base = Math.atan2(kx, kz);
    const spot = [0, 0.5, -0.5, 1, -1, 1.6, -1.6].map((da) => [kg.x + Math.sin(base + da) * (R.frenzy.r1 + 3), kg.z + Math.cos(base + da) * (R.frenzy.r1 + 3)]).find(([x, z]) => walkable(w.grid, Math.floor(x), Math.floor(z)));
    if (s.phase === 'frenzy' && canRoll && kd < R.frenzy.r1) return rollTo(kx / kd, kz / kd);
    if (spot) return { type: 'move', x: spot[0], z: spot[1] };
  }
  // 기사(근접): 공격 거리 끝(≈ 가로 채찍 r0 밖)에 서지 말고 몸에 바짝 붙어 친다
  if (w.cls === 'knight' && !kingSpared(w) && !kingShelled(w) && (s.phase === 'idle' || s.phase.endsWith('Rec')) && kd > R.sweep.r0 - 0.3 && kd < R.sweep.r0 + 1.5)
    return { type: 'move', x: kg.x + (kx / kd) * (R.sweep.r0 - 1), z: kg.z + (kz / kd) * (R.sweep.r0 - 1) };
  const two = royal2(w);
  if (!two) return null;
  const T = ROYAL2.tide;
  for (const t of two.tides) {
    const front = (t.t - T.warn) * T.speed;
    if (t.hit.includes(hero.id)) continue;
    const [rx, rz] = [hero.x - t.x, hero.z - t.z];
    const along = rx * t.dx + rz * t.dz, side = rx * -t.dz + rz * t.dx;
    if (Math.abs(side) > T.half || Math.abs(side - t.gap) <= T.gap - 0.3) continue;
    if (along - front >= -0.2 && along - front <= 2.2 && roll) return roll;
    if (along - front > -0.2) return { type: 'move', x: t.x + t.dx * along - t.dz * t.gap, z: t.z + t.dz * along + t.dx * t.gap }; // 아직 오는 중: 틈으로 걸어 든다
  }
  const L = lightKing(w);
  const sh = L && !L.free ? w.entities[L.shade] : null;
  if (L && sh && sh.state !== 'dead' && L.swipeT > 0 && L.swipeT < 0.25 && Math.hypot(hero.x - sh.x, hero.z - sh.z) <= KLIGHT.swipe.r + 0.6) return roll;
  return null;
}

// 주인공이 걸어서 갈 수 있는 칸(1). 길찾기는 벽 모서리를 대각선으로 못 지나므로 4방향으로 이어진 칸과 같다
function reachable(w: World, x: number, z: number): Uint8Array {
  const { w: gw, h, blocked } = w.grid;
  const seen = new Uint8Array(gw * h);
  const q = [Math.floor(z) * gw + Math.floor(x)];
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const [cx, cz] = [q[i] % gw, Math.floor(q[i] / gw)];
    for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
      const n = nz * gw + nx;
      if (nx < 0 || nz < 0 || nx >= gw || nz >= h || blocked[n] || seen[n]) continue;
      seen[n] = 1;
      q.push(n);
    }
  }
  return seen;
}

// 상점: 보관함을 다 팔고(봇은 자동 장착만 쓴다), 물약을 8개까지 채운다
function shopping(c: Carry): Carry {
  while (c.bag.length) c = sell(c, 0);
  return potionsOnly(c);
}
// 떠돌이 상인(구역 사이): 물약만
function potionsOnly(c: Carry): Carry {
  while (buy(c, 'potion') !== c) c = buy(c, 'potion');
  return c;
}

// 한 판: 층마다 최대 3번 다시 시도(사망 시 그 층 진입 상태로). 결과: 깼는지, 총 사망 수, 최종 레벨, 주운 고유 장비 수(봇은 입지 않고 판다)
export function playthrough(seed: number, skills = true, dodge = true, cls: HeroClass = 'knight', land: Land = 'dungeon', build: Build = 'basic') {
  let carry = START(cls);
  let deaths = 0;
  let uniques = 0;
  let time = 0; // 깬 구역에 쓴 sim 시간(초)
  let from: Side = 'w'; // 들어온 가장자리(바깥 지역): 나간 출구의 맞은편
  for (let n = 1; n <= FLOORS; n++) {
    let done = false;
    for (let attempt = 0; attempt < 4 && !done; attempt++) {
      const w = makeFloor(seed * 100 + n * 10 + attempt, n, carry, land, from);
      for (let t = 0; t < 600 / DT; t++) {
        step(w, t % THINK === 0 ? think(w, skills, dodge, land, build) : []);
        const o = outcome(w);
        if (o === 'dead') break;
        if (o === 'descend' || o === 'clear') {
          time += t * DT;
          const ex = exitAt(w);
          if (ex) from = opposite[sideOf(w, ex)];
          uniques += w.bag.filter((it) => uniqueOf(it)).length;
          carry = shopping({ pity: w.pity, cls: w.cls, potions: w.potions, gear: { ...w.gear }, mods: w.mods, level: w.level, xp: w.xp, gold: w.gold, ranks: { ...w.ranks }, keys: { ...w.keys }, points: w.points, bag: w.bag });
          done = true;
          break;
        }
      }
      if (!done) {
        deaths++;
        carry = { ...carry, gold: deathGold(carry.gold) };
      }
    }
    if (!done) return { cleared: false, deaths, level: carry.level, floor: n, uniques, time };
  }
  return { cleared: true, deaths, level: carry.level, floor: FLOORS, uniques, time };
}

// 이야기 순서대로 이어서(설계서 6): 한 캐릭터가 초원 → 설원 → 미궁 → 폐허를 레벨·장비·금화를 들고 간다(회차 0).
// 초원이 아닌 지역은 야영지 → 초원 1구역 → 그 지역 1구역. 죽으면 야영지로(그 구역 진입 상태, 금화 절반) → 다시 초원 1구역부터.
// 구역 사이엔 물약만 사고, 장비 팔기는 야영지에서만. 결과: 지역마다 시도 수(야영지를 떠난 횟수)·사망·sim 시간(초)·깬 뒤 레벨·죽은 구역
export function story(seed: number, cls: HeroClass = 'knight', build: Build = 'basic', maxTries = 15, extra?: number) {
  let carry = shopping(START(cls)); // 야영지 상인
  const out: { land: Land; tries: number; deaths: number; time: number; level: number; cleared: boolean; died: string[]; killed: number; taken: number }[] = []; // killed: 잡은 몬스터 최대 체력 합, taken: 받은 피해 합
  let k = 0;
  for (let stage = 0; stage < STORY.length; stage++) {
    const goal = STORY[stage].land;
    const r = { land: goal, tries: 0, deaths: 0, time: 0, level: carry.level, cleared: false, died: [] as string[], killed: 0, taken: 0 };
    out.push(r);
    while (!r.cleared && r.tries < maxTries) {
      r.tries++;
      // 야영지에서 나가 초원 1구역부터: [지역, 구역]
      let [land, n, from] = ['field' as Land, 1, 'w' as Side];
      let c = carry;
      for (;;) {
        const s = seed * 1_000_003 + k++ * 7919; // 멀리 띄운다: 지도 생성이 실패하면 시드 + 1로 다시 만들어 이웃 시드는 같은 지도가 된다
        const w = createWorld(s, makeMap(s, n, land, from, openLands(stage), goal === land && markBit(n) ? MARK_LETTER[STORY[stage].quest.kind] : undefined), floorPower(depthOf(land, n), 0, extra), 1, LANDS[land].skins, depthOf(land, n) > FLOORS);
        loadCarry(w, c, land, tierOf(depthOf(land, n)));
        toughenBoss(w, bossScale(depthOf(land, n)));
        const target = land === 'field' && goal !== 'field' ? goal : land; // 초원 1구역에선 그 지역 출구로
        let o: ReturnType<typeof outcome> = null;
        let t = 0;
        const alive = new Set(w.entities.filter((e) => e.kind !== 'hero').map((e) => e.id));
        for (; t < 600 / DT && !o; t++) {
          const hp = w.entities[0].hp;
          step(w, t % THINK === 0 ? think(w, true, true, target, build) : []);
          r.taken += Math.max(0, hp - w.entities[0].hp);
          o = outcome(w);
          if (o === 'descend' && (exitAt(w)?.to ?? 'dungeon') !== target) o = null; // 지나가다 밟은 다른 출구: 게임에선 상인 창에서 '머문다'
        }
        r.time += t * DT;
        for (const e of w.entities) if (alive.has(e.id) && e.state === 'dead') r.killed += e.maxHp;
        if (o !== 'descend' && o !== 'clear') {
          r.deaths++;
          r.died.push(`${land}${n}${o ? '' : '(시간)'}`);
          carry = shopping({ ...c, gold: deathGold(c.gold) }); // 야영지: 그 구역에 들어올 때의 상태로
          break;
        }
        c = { pity: w.pity, cls: w.cls, potions: w.potions, gear: { ...w.gear }, mods: w.mods, level: w.level, xp: w.xp, gold: w.gold, ranks: { ...w.ranks }, keys: { ...w.keys }, points: w.points, bag: w.bag };
        if (o === 'clear') {
          if (land !== goal) throw new Error(`엉뚱한 보스: ${land}`);
          carry = shopping(c);
          r.cleared = true;
          r.level = c.level;
          break;
        }
        const ex = exitAt(w);
        const to: Land = ex ? ex.to : 'dungeon';
        [n, from] = [to === land ? n + 1 : 1, ex ? opposite[sideOf(w, ex)] : 'w'];
        land = to;
        c = potionsOnly(c);
      }
    }
    if (!r.cleared) break;
  }
  return out;
}

// 2막 전투 측정(밸런스): 그 구역을 게임과 같은 세기(깊이·회차 배율, 한 방 %, 보스 깊이 배율)로 만들고 레벨(기본 50)·장비 4단계(옵션 없음) 봇을 time초 둔다.
// 구역을 깨는지 대신 적 하나를 잡는 데 걸린 시간(처음 맞은 때 → 쓰러진 때)과 받은 피해·사망을 잰다(2막 보스 기믹·퍼즐은 봇이 못 푼다)
export type Kill = { kind: string; elite: boolean; hp: number; ttk: number };
export function probe(seed: number, cls: HeroClass, land: Land, n: number, cycle = 1, time = 240, build: Build = 'basic', level = MAX_LEVEL) {
  const depth = depthOf(land, n);
  const w = createWorld(seed, makeMap(seed, n, land, 'w', LAND_LIST), floorPower(depth, cycle), cyclePower(cycle), LANDS[land].skins, depth > FLOORS);
  w.hitScale = hitScale(depth, cycle);
  loadCarry(w, { ...START(cls), potions: 8, gear: { weapon: 4, armor: 4, helm: 4, boots: 4 }, level, points: level - 1 }, land, tierOf(depth));
  toughenBoss(w, bossScale(depth));
  for (let c = think(w, true, true, land, build).find((c) => c.type === 'learn'); c?.type === 'learn'; c = think(w, true, true, land, build).find((c) => c.type === 'learn')) learn(w, c.skill);
  const hero = w.entities[0];
  const first = new Map<number, number>(); // 처음 맞은 때(초)
  const kills: Kill[] = [];
  let taken = 0;
  let t = 0;
  for (; t < time / DT && hero.state !== 'dead' && outcome(w) !== 'clear'; t++) {
    const hp = new Map(w.entities.map((e) => [e.id, e.hp]));
    step(w, t % THINK === 0 ? think(w, true, true, land, build) : []);
    taken += Math.max(0, hp.get(hero.id)! - hero.hp);
    for (const e of w.entities) {
      if (e === hero || e.id < 0 || !hp.has(e.id)) continue; // 소환수·허수아비는 빼고
      if (e.hp < hp.get(e.id)! && !first.has(e.id)) first.set(e.id, t * DT);
      if (e.state === 'dead' && hp.get(e.id)! > 0 && first.has(e.id)) kills.push({ kind: e.kind, elite: !!e.elite, hp: e.maxHp, ttk: t * DT - first.get(e.id)! });
    }
  }
  const boss = w.entities.find((e) => e.kind === 'boss');
  return { kills, taken, dead: hero.state === 'dead', time: t * DT, maxHp: hero.maxHp, boss: boss ? boss.hp / boss.maxHp : -1, left: w.entities.filter((e) => e !== hero && e.state !== 'dead' && e.id >= 0).length };
}

// 2회차 루트 측정(밸런스): 그 구역을 게임과 같은 세기(main.ts makeFloor: 회차 배율·한 방 %·보스 깊이 배율·2회차 보스 체력 세 줄)로 만들고
// 레벨 50·장비 4단계(옵션 없음) 봇을 time초 둔다. route: 빛(성수 여덟, 2막 엔딩까지 열린 것), 역병(물약 없음, 검은 피 흡수, 게이지 가득), null(루트 없이)
// 결과: probe와 같은 처치·받은 피해에 더해, 채운 체력(물약·성수·흡수·재생 모두)과 검은 기사로 변신한 횟수
export function probeLoop(seed: number, cls: HeroClass, land: Land, n: number, loop: number, route: Route, time = 180, level = MAX_LEVEL) {
  const depth = depthOf(land, n);
  const w = createWorld(seed, makeMap(seed, n, land, 'w', LAND_LIST), floorPower(depth) * loopPower(depth, loop), loopPower(depth, loop), LANDS[land].skins, depth > FLOORS);
  w.hitScale = hitScale(depth, loopCycle(depth, loop));
  loadCarry(w, { ...START(cls), gear: { weapon: 4, armor: 4, helm: 4, boots: 4 }, level, points: level - 1 }, land, tierOf(depth));
  Object.assign(w, { route, loop, gifts: 0b11111, plague: route === 'plague' ? PLAGUE_MAX : 0 }); // 2막 엔딩 뒤처럼 다 열림. 역병: 게이지를 채워 온 채로(한 층에 한 번 변신하는 셈)
  w.potions = potionMax(w, 8);
  toughenBoss(w, bossScale(depth));
  if (loopBossBars(loop) > 1) for (const e of w.entities) if (e.kind === 'boss' && !e.skin?.startsWith('raid_')) [e.hp, e.maxHp, e.bars] = [e.hp * 3, e.maxHp * 3, 3];
  for (let c = think(w, true, true, land).find((c) => c.type === 'learn'); c?.type === 'learn'; c = think(w, true, true, land).find((c) => c.type === 'learn')) learn(w, c.skill);
  const hero = w.entities[0];
  const first = new Map<number, number>();
  const kills: Kill[] = [];
  let [taken, healed, kings, t] = [0, 0, 0, 0];
  for (; t < time / DT && hero.state !== 'dead' && outcome(w) !== 'clear'; t++) {
    const hp = new Map(w.entities.map((e) => [e.id, e.hp]));
    const wasKing = kingOn(w);
    step(w, t % THINK === 0 ? think(w, true, true, land) : []);
    const dh = hero.hp - hp.get(hero.id)!;
    [taken, healed] = [taken + Math.max(0, -dh), healed + Math.max(0, dh)];
    if (!wasKing && kingOn(w)) kings++;
    for (const e of w.entities) {
      if (e === hero || e.id < 0 || !hp.has(e.id)) continue;
      if (e.hp < hp.get(e.id)! && !first.has(e.id)) first.set(e.id, t * DT);
      if (e.state === 'dead' && hp.get(e.id)! > 0 && first.has(e.id)) kills.push({ kind: e.kind, elite: !!e.elite, hp: e.maxHp, ttk: t * DT - first.get(e.id)! });
    }
  }
  const boss = w.entities.find((e) => e.kind === 'boss');
  return { kills, taken, healed, kings, dead: hero.state === 'dead', time: t * DT, maxHp: hero.maxHp, boss: boss ? boss.hp / boss.maxHp : -1, left: w.entities.filter((e) => e !== hero && e.state !== 'dead' && e.id >= 0).length, ranks: w.ranks };
}

// 호숫가 4구역 웅덩이 섬: 웅덩이 둘레에 세운 봇이 사공과 싸운다(궁수·레벨 50·4단계, 4구역 세기). true = 사공을 쓰러뜨렸다
export function probeBoatman(seed: number, cls: HeroClass = 'ranger', time = 120): boolean {
  const depth = depthOf('lake', ISLE_FLOOR);
  const w = createWorld(seed, makeMap(seed, ISLE_FLOOR, 'lake', 'w'), floorPower(depth, 1), cyclePower(1), LANDS.lake.skins, depth > FLOORS);
  w.hitScale = hitScale(depth, 1);
  loadCarry(w, { ...START(cls), potions: 8, gear: { weapon: 4, armor: 4, helm: 4, boots: 4 }, level: MAX_LEVEL, points: MAX_LEVEL - 1 }, 'lake', tierOf(depth));
  for (let c = think(w, true, true, 'lake').find((c) => c.type === 'learn'); c?.type === 'learn'; c = think(w, true, true, 'lake').find((c) => c.type === 'learn')) learn(w, c.skill);
  step(w, []);
  const fm = w.fm!;
  const hero = w.entities[0];
  Object.assign(hero, { x: fm.cx + 0.5, z: fm.cz + fm.r + 1.8, path: [] });
  const b = w.entities.find((e) => e.skin === 'plague_boatman')!;
  for (let t = 0; t < time / DT && hero.state !== 'dead' && b.state !== 'dead'; t++) step(w, t % THINK === 0 ? think(w, true, true, 'lake') : []);
  return b.state === 'dead';
}
const ISLE_FLOOR = FLOORS - 1;

// 2회차 국왕(설계 §8-7): 성문 밖 들판에서 행렬을 따라잡아 국왕에게 말을 건 뒤(flight.ts turnKing) 끝까지 싸운다 — 2단계·루트 패턴까지.
// 레벨 50·장비 tier단계(옵션 없음) 봇. route: 빛(성수, 2막 엔딩까지 열림) / 역병(게이지를 채워 온 채로, 검은 피). 게임과 같은 세기(main.ts makeFloor)
export function probeKing(seed: number, cls: HeroClass, route: Route, time = 480, hpScale = 1, trace?: (w: World, t: number) => void, tier = 4, level = MAX_LEVEL) {
  const depth = depthOf('outskirts', 1);
  const w = createWorld(seed, makeMap(seed, 1, 'outskirts', 'w', LAND_LIST), floorPower(depth) * loopPower(depth, 2), loopPower(depth, 2), LANDS.outskirts.skins, false);
  w.hitScale = hitScale(depth, loopCycle(depth, 2));
  w.land = 'outskirts';
  loadCarry(w, { ...START(cls), gear: { weapon: tier, armor: tier, helm: tier, boots: tier }, level, points: level - 1 }, 'outskirts', tierOf(depth));
  Object.assign(w, { route, loop: 2, gifts: 0b1111111, plague: route === 'plague' ? PLAGUE_MAX : 0 });
  w.potions = potionMax(w, 8);
  for (let c = think(w, true, true, 'outskirts').find((c) => c.type === 'learn'); c?.type === 'learn'; c = think(w, true, true, 'outskirts').find((c) => c.type === 'learn')) learn(w, c.skill);
  startField(w, true);
  turnKing(w);
  const hero = w.entities[0];
  let t = 0;
  for (; t < 10 / DT && !w.entities.some((e) => e.skin === 'raid_king'); t++) step(w, []);
  const king = w.entities.find((e) => e.skin === 'raid_king')!;
  king.hp = king.maxHp = Math.round(king.maxHp * hpScale);
  let [taken, healed, kings, second] = [0, 0, 0, -1];
  for (t = 0; t < time / DT && hero.state !== 'dead' && king.state !== 'dead'; t++) {
    const hp = hero.hp;
    const wasKing = kingOn(w);
    step(w, t % THINK === 0 ? think(w, true, true, 'outskirts') : []);
    trace?.(w, t);
    [taken, healed] = [taken + Math.max(0, hp - hero.hp), healed + Math.max(0, hero.hp - hp)];
    if (!wasKing && kingOn(w)) kings++;
    if (second < 0 && (lightKing(w) || plagueKingdom(w))) second = t * DT;
  }
  const ev = kingState(w)?.events ?? [];
  const count = (k: string) => ev.filter((e) => e === k).length;
  return { won: king.state === 'dead', dead: hero.state === 'dead', time: t * DT, second, kingHp: king.hp / king.maxHp, taken, healed, kings, maxHp: hero.maxHp, cut: count('cut'), seep: count('seep'), hearts: count('heartBreak'), sunk: count('heartSink') };
}

// 대장장이 체력 재기(설계: 2026-12-12-smith-rework-design.md 8절): 게임과 같은 세기의 왕도에서 레벨 50·장비 4단계(옵션 없음) 봇이
// heat.time초 동안 대장장이 곁에서 싸운다(heated: 칼을 달군 채). 돌려주는 값 = 깎은 체력 몫(1 / 이 값 = 쓰러뜨리는 데 드는 달굼 수)
// 옵션·전설·룬이 없는 봇이라 실제 플레이보다 훨씬 약하다(2026-12-12: 달굼 약 120번) — 체력은 예전 공략과 싸움 길이가 비슷하게 잡았다(SMITH.hp)
export function probeSmith(seed: number, heated = true, cls: HeroClass = 'knight') {
  const depth = depthOf('capital', 1);
  const w = createWorld(seed, generateCapital(), floorPower(depth) * loopPower(depth, 1), loopPower(depth, 1), LANDS.capital.skins, depth > FLOORS);
  w.hitScale = hitScale(depth, loopCycle(depth, 1));
  loadCarry(w, { ...START(cls), potions: 8, gear: { weapon: 4, armor: 4, helm: 4, boots: 4 }, level: MAX_LEVEL, points: MAX_LEVEL - 1 }, 'capital', tierOf(depth));
  for (let c = think(w, true, true, 'capital').find((c) => c.type === 'learn'); c?.type === 'learn'; c = think(w, true, true, 'capital').find((c) => c.type === 'learn')) learn(w, c.skill);
  const hero = w.entities[0];
  Object.assign(hero, { x: CX + 33.5, z: 24.5 });
  hero.maxHp = hero.hp = 1e9; // 재는 동안 쓰러지지 않게
  const boss = spawnNear(w, 'boss', CX + 33.5, 26.5, 0.01, -1, 'raid_smith')!;
  step(w, []);
  const s = smithState(w)!;
  Object.assign(s, { pourCd: 1e9, heatT: heated ? SMITH.heat.time : 0 });
  if (!heated) w.chests.forEach((c) => c.kind === 'ember' && (c.open = true)); // 불덩이를 꺼 둔다(곁에 서서 달구지 않게)
  const hp = boss.hp;
  for (let t = 0; t < SMITH.heat.time / DT; t++) step(w, t % THINK === 0 ? think(w, true, true, 'capital') : []);
  return (hp - boss.hp) / boss.maxHp;
}
