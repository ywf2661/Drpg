// 진행 저장: 층에 들어갈 때의 상태(층·물약·장비·레벨). localStorage는 손상·조작될 수 있어 읽을 때 검증한다.
import { FLOORS } from './sim/dungeon';
import { sellPrice } from './shop';
import type { Side } from './sim/wilds';
import { PLAGUE_MAX, type Route } from './sim/loop2';
import { LIGHT } from './sim/light';
import { ACT2_MAX } from './sim/act2';
import { ACT3_MAX } from './sim/act3';
import { CROWD } from './sim/parade';
import { awakeOf } from './sim/forge';
import { FORGE, isHub, GEAR_SKILLS, runeAffix, type Rune, LAND_LIST, STORY, TREES, type Land, UNIQUES, LANTERN_SKINS, type UniqueId, AFFIXES, BAG, STASH, bagFits, bagSpot, isPassive, KEYS, newSkills, POTION, RANK_MAX, SKILLS, SLOTS, type Affix, type AffixKind, type BagItem, type Gear, type GearItem, type HeroClass, type SkillId, type Slot, type World } from './sim/world';

export type Stats = { time: number; kills: number; deaths: number }; // 이번 판 기록(초, 처치, 사망)
export type Mods = Record<Slot, Affix[]>;
export type Ranks = World['ranks'];
export type Keys = World['keys'];
export type Run = { name: string; pity: number; cls: HeroClass; floor: number; potions: number; gear: Gear; mods: Mods; ranks: Ranks; points: number; keys: Keys; bag: BagItem[]; autoEquip: boolean; level: number; xp: number; gold: number; ore: number; hearts: number; cycle: number; loop?: number; drop?: GearItem[]; stats: Stats; land: Land; from: Side; stage: number; marks: number; news: boolean; took: boolean; runes: World['runes']; beat: number; marksBy: number[]; relics: number; relicMiss: number[]; stash: BagItem[]; act2: number; act3?: number; hands?: number[]; heard?: boolean; heard2?: boolean; smith?: boolean; prayed?: boolean; fieldSeed?: number; card?: number; route?: Route; plague?: number; gifts?: number; glow?: number }; // glow: 빛 게이지(빛 루트 2막 엔딩부터, sim/light.ts LIGHT.gauge) // gifts: 2회차 루트에서 열린 것(비트 — 2막 보스 넷·2막 엔딩·3막 이야기, sim/loop2.ts GIFT) // route·plague: 2회차 루트(성소 5층에서 고른 것, sim/loop2.ts)·역병 게이지 0~100 // card: 검은 화면에 띄운 막 제목 중 마지막(2 = 「2막 짊어지는 자」) // fieldSeed: 초원 1구역 맵의 시드(한 번 정하면 고정) // prayed: 빛 루트 천막의 기도하는 자와 처음 이야기를 나눴다 // smith: 대장장이와 처음 이야기를 나눴다 // heard2: 타임패트롤 신호 2(신전 문지기 사제)를 들었다 // heard: 타임패트롤 신호 1(광산 4구역)을 들었다 // act2: 2막 진행(0 = 아직, sim/act2.ts) // stash: 야영지 창고(STASH 격자) // relics·relicMiss: 무너진 성소의 성물(비트 0~3, 4 = 작은 목마 → 0~31)·지역마다 놓친 횟수(0~2) // runes: 룬 주머니, beat·marksBy: 2회차부터 깬 지역 보스(비트 0~15)·지역마다 의뢰 진행 // news: 순찰대장에게 아직 안 들은 이야기가 있다, took: 지금 단계 의뢰의 부탁을 받았다. land·from: 이 구역의 지역과 들어온 가장자리(야영지면 floor 0), stage: 이야기 단계(0~3), marks: 지역 의뢰 진행(비트 0~7)
const VERSION = 2; // 1 = 야영지 이전(읽으면 야영지·이야기 1단계로)
const KEY = 'drpg-save'; // 슬롯 이전의 한 칸 저장. 지금은 KEY-0 ~ KEY-2
export const SLOT_COUNT = 3;
export const NAME_MAX = 12;
let slot = 0; // 지금 판이 저장되는 슬롯

export function encodeSave(r: Run): string {
  return JSON.stringify({ v: VERSION, name: r.name, pity: r.pity, cls: r.cls, floor: r.floor, potions: r.potions, gear: r.gear, level: r.level, xp: r.xp, gold: r.gold, ore: r.ore, hearts: r.hearts, cycle: r.cycle, loop: r.loop, mods: r.mods, ranks: r.ranks, points: r.points, keys: r.keys, bag: r.bag, autoEquip: r.autoEquip, stats: r.stats, land: r.land, from: r.from, stage: r.stage, marks: r.marks, news: r.news, took: r.took, runes: r.runes, beat: r.beat, marksBy: r.marksBy, relics: r.relics, relicMiss: r.relicMiss, stash: r.stash, act2: r.act2, act3: r.act3, hands: r.hands, heard: r.heard, heard2: r.heard2, smith: r.smith, prayed: r.prayed, fieldSeed: r.fieldSeed, card: r.card, drop: r.drop, route: r.route ?? undefined, plague: r.plague || undefined, gifts: r.gifts || undefined, glow: r.glow || undefined });
}

const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

// 한 부위의 옵션 목록: 최대 2개, 서로 다른 종류, 그 부위의 옵션, 값은 범위 안. 스킬 옵션은 그 직업의 스킬·탭 0~2.
// 고유 장비는 맨 앞의 표식(표에 있고, 부위·직업이 맞음) + 최대 3개(고정 1 + 무작위 2). 아니면 null
// 소켓(하나, 1~3)과 꽂힌 룬(아는 룬, 이 직업 스킬, 소켓 수 이하)은 따로 확인하고 맨 뒤에 붙인다(룬 값은 표에서 다시 만든다)
// 담금질 줄(★·깨어남)도 따로 확인하고 맨 뒤에
function affixes(raw: unknown, slot: Slot, cls: HeroClass): Affix[] | null {
  if (!Array.isArray(raw)) return null;
  const forged = raw.filter((a) => a?.star !== undefined || a?.awake !== undefined || a?.kind === 'awake');
  const lines = forgeLines(forged, slot, cls);
  if (!lines) return null;
  const all = raw.filter((a) => !forged.includes(a));
  const sock = all.filter((a) => a?.kind === 'socket');
  const runes = all.filter((a) => a?.r !== undefined).map((a) => (typeof a.r === 'string' ? runeAffix(a.r) : null));
  if (sock.length > 1 || (sock[0] && !int(sock[0].value, 1, 3)) || runes.length > (sock[0]?.value ?? 0)) return null;
  if (runes.some((a) => !a || (a.skill && SKILLS[a.skill].cls !== cls))) return null;
  const v = all.filter((a) => a?.kind !== 'socket' && a?.r === undefined);
  const tail: Affix[] = [...(sock[0] ? [{ kind: 'socket' as const, value: sock[0].value as number }] : []), ...(runes as Affix[])];
  const out = plain(v, slot, cls);
  return out && [...out, ...tail, ...lines];
}
// 담금질 줄: ★ 하나(1~FORGE.max, 값은 표에서 다시 만든다), 깨어남은 다다른 ★만큼(고른 것은 그 부위·직업 풀에 있고 서로 다름, 기다리는 것은 하나까지)
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- 검증 전의 저장 데이터
function forgeLines(v: any[], slot: Slot, cls: HeroClass): Affix[] | null {
  const stars = v.filter((a) => a.star !== undefined);
  const star = stars[0]?.star ?? 0;
  if (stars.length > 1 || (stars.length && !int(star, 1, FORGE.max))) return null;
  const [kind, up] = FORGE.up[slot];
  const out: Affix[] = stars.length ? [{ kind, value: up * star, star }] : [];
  const rest = v.filter((a) => a.star === undefined);
  if (rest.length !== FORGE.awakeAt.filter((n) => star >= n).length) return null;
  for (const a of rest) {
    if (a.awake === undefined && a.kind === 'awake' && a.u === undefined && int(a.value, 0, 0x7fffffff) && !out.some((o) => o.kind === 'awake' && !o.awake)) {
      out.push({ kind: 'awake', value: a.value });
      continue;
    }
    const o = a.awake === true ? awakeOf(a, slot) : undefined;
    if (!o || (o.cls && o.cls !== cls) || out.some((b) => b.awake && awakeOf(b, slot) === o)) return null;
    out.push(o.u ? { kind: 'awake', value: 0, u: o.u, awake: true } : { kind: o.kind!, value: o.value!, awake: true });
  }
  return out;
}
// 소켓·룬을 뺀 원래 옵션
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- 검증 전의 저장 데이터
function plain(v: any[], slot: Slot, cls: HeroClass): Affix[] | null {
  const def0 = v[0]?.kind === 'unique' ? UNIQUES[v[0].u as UniqueId] : undefined;
  if (v[0]?.kind === 'unique' && (!def0 || !Object.hasOwn(UNIQUES, v[0].u) || def0.slot !== slot || (def0.cls && def0.cls !== cls) || (v[0].u === 'lantern' ? !int(v[0].value, 0, LANTERN_SKINS - 1) : v[0].value !== 0))) return null; // 등불은 시민 그림 번호
  if (v.length > (def0 ? 1 + def0.fixed.length + 2 : 2)) return null; // 고유 표식 + 고정 옵션 + 굴린 옵션 둘까지
  const fixedOk = (a: Affix) => !!def0?.fixed.some((f) => typeof f === 'object' && f.kind === a.kind && f.value === a.value); // 고정 옵션은 평소 부위·범위를 벗어나도 된다(흐르는 깃의 갑옷의 '날랜')
  const out: Affix[] = def0 ? [{ kind: 'unique', value: v[0].value, u: v[0].u }] : [];
  for (const a of def0 ? v.slice(1) : v) {
    const def = a && AFFIXES[a.kind as AffixKind];
    if (!def || ((!def.slots.includes(slot) || !int(a.value, def.lo, def.hi)) && !fixedOk(a)) || out.some((o) => o.kind === a.kind)) return null;
    if (a.kind === 'skill' && SKILLS[a.skill as SkillId]?.cls !== cls) return null;
    if (a.kind === 'tab' && !int(a.tab, 0, TREES[cls].length - 1)) return null;
    if (a.kind === 'unique' || a.kind === 'socket' || a.kind === 'keyCd') return null;
    out.push({ kind: a.kind, value: a.value, ...(a.kind === 'skill' && { skill: a.skill }), ...(a.kind === 'tab' && { tab: a.tab }) });
  }
  return out;
}

// 보관함: 부위, 단계, 옵션, 자리(격자 안·겹치지 않음)를 확인. 아니면 null.
// 격자가 생기기 전 저장(자리 없음)은 빈 자리에 차례로 놓고, 안 들어가는 장비는 판 값(refund)으로 돌려준다
function bagItems(v: unknown, cls: HeroClass, grid = BAG): { bag: BagItem[]; refund: number } | null {
  if (!Array.isArray(v) || v.length > 100) return null;
  const bag: BagItem[] = [];
  let refund = 0;
  for (const it of v) {
    if (!it || !SLOTS.includes(it.kind) || !int(it.tier, 1, 4)) return null;
    const list = affixes(it.affixes, it.kind, cls);
    if (!list) return null;
    const g = { kind: it.kind as Slot, tier: it.tier as number, affixes: list };
    const old = it.x === undefined && it.y === undefined;
    const at = old ? bagSpot(bag, g, grid) : bagFits(bag, g, it.x, it.y, -1, grid) ? [it.x as number, it.y as number] : null;
    if (at) bag.push({ ...g, x: at[0], y: at[1] });
    else if (old) refund += sellPrice(g);
    else return null;
  }
  return { bag, refund };
}

// 스킬 트리: 단계(그 직업의 스킬, 1~RANK_MAX)·포인트·칸(배운 액티브, 겹치지 않게). 아니면 null.
// 트리 이전 저장(칸이 없음)은 새 판의 스킬로 돌리고 레벨만큼의 포인트(레벨 − 1)를 돌려준다
function skillTree(d: Record<string, unknown>, cls: HeroClass): Pick<Run, 'ranks' | 'points' | 'keys'> | null {
  const OLD_PLAGUE = ['blackClaw', 'shadowStep', 'blackBlood', 'plagueKing']; // 옛 역병 탭(2026-12-07에 뺐다): 찍은 포인트는 돌려주고 칸은 비운다
  if (d.keys === undefined) return { ...newSkills(cls), points: (d.level as number) - 1 };
  const r = d.ranks as Record<string, unknown>;
  const k = d.keys as Record<string, unknown>;
  if (!r || typeof r !== 'object' || !k || typeof k !== 'object' || !int(d.points, 0, 1000)) return null;
  // 도끼 폭풍(2026-11-24에 사슬 도끼로 바뀜): 단계는 옮기고, 끼워 둔 칸은 비운다(사슬 도끼는 패시브)
  if ('axeStorm' in r) {
    r.chainAxe = r.axeStorm;
    delete r.axeStorm;
  }
  for (const key of KEYS) if (k[key] === 'axeStorm') k[key] = null;
  const ranks: Ranks = {};
  let refund = 0;
  for (const [id, n] of Object.entries(r)) {
    if (OLD_PLAGUE.includes(id) && int(n, 1, RANK_MAX)) {
      refund += n as number;
      continue;
    }
    const c = SKILLS[id as SkillId]?.cls;
    if (c !== cls || !int(n, 1, RANK_MAX)) return null;
    ranks[id as SkillId] = n as number;
  }
  const keys = Object.fromEntries(KEYS.map((key) => [key, GEAR_SKILLS[k[key] as SkillId] || OLD_PLAGUE.includes(k[key] as string) || ['kingSlash', 'kingCharge', 'kingThread', 'kingEnd'].includes(k[key] as string) ? null : (k[key] ?? null)])) as Keys; // 전설 스킬 칸은 비운다(입고 있으면 gearKeys가 다시 끼운다)
  const used = KEYS.map((key) => keys[key]).filter((id): id is SkillId => !!id);
  if (used.some((id) => !ranks[id] || isPassive(id)) || new Set(used).size !== used.length) return null;
  return { ranks, points: (d.points as number) + refund, keys };
}

export function decodeSave(text: string | null): Run | null {
  if (!text) return null;
  let d: Record<string, unknown>;
  try {
    // 고쳐 짜며 바뀐 스킬 이름(단계·칸·장비 옵션·룬 어디에 있든): 납도 → 스쳐 베기, 검의 기억 → 칼의 여운, 회오리·내리베기 → 찌르기, 시체 폭발 → 기사의 검식,
    // 처형·거인의 칼(검술 궁극) → 결단의 일격. 궁수 사냥 탭 → 곡예 탭: 덫 → 갈고리 화살, 밀쳐내기 사격 → 공중제비 사격, 덫 숙련 → 기세, 사냥터 → 숨 멈춤. 돌격 탭 → 철벽 탭: 불길 → 철갑, 대지 강타 → 불굴. 거인의 칼은 이제 전설 스킬이라 칸에 끼운 이름("shout":"greatsword")은 그대로 둔다(전설 칸은 읽을 때 비운다)
    d = JSON.parse(text.replace(/"sheathe"/g, '"graze"').replace(/"memory"/g, '"echo"').replace(/"(whirl|downcut)(?=["+])/g, '"thrust').replace(/"burst(?=["+])/g, '"form').replace(/"trap(?=["+])/g, '"grapple').replace(/"push(?=["+])/g, '"flip').replace(/"snare(?=["+])/g, '"momentum').replace(/"hunt(?=["+])/g, '"breath').replace(/"trail(?=["+])/g, '"plate').replace(/"leap(?=["+])/g, '"unbowed').replace(/"execute(?=["+])/g, '"resolve').replace(/"greatsword(?=":|\+)/g, '"resolve').replace(/"skill":"greatsword"/g, '"skill":"resolve"'));
  } catch {
    return null;
  }
  if (!d || typeof d !== 'object' || Array.isArray(d) || (d.v !== VERSION && d.v !== 1)) return null;
  const old = d.v === 1; // 야영지 이전 저장: 캐릭터·장비·금화·회차는 그대로, 하던 구역은 버리고 야영지·이야기 1단계로
  // 투구·신발은 나중에 생긴 부위라 없으면 1단계·옵션 없음
  const g0 = d.gear as Record<string, unknown> | null;
  const g = g0 && typeof g0 === 'object' ? ({ helm: 1, boots: 1, ...g0 } as Record<string, unknown>) : null;
  if (!g || !SLOTS.every((s) => int(g[s], 1, 4))) return null;
  if (!int(d.floor, isHub(d.land as Land) ? 0 : 1, FLOORS) || !int(d.potions, 0, POTION.max) || !int(d.level, 1, 99) || !int(d.xp, 0, 1e6)) return null;
  // 금화·기록은 나중에 생긴 항목이라 없으면 0. 있는데 이상하면 저장 전체를 버린다
  const gold = d.gold ?? 0;
  const cycle = d.cycle ?? 0;
  const [ore, hearts] = [d.ore ?? 0, d.hearts ?? 0]; // 담금질 재료(나중에 생긴 항목)
  const loop = d.loop ?? 1; // 회차(3막 엔딩 뒤 1막부터 — 나중에 생긴 항목: 없으면 1회차)
  if (!int(gold, 0, 1e7) || !int(cycle, 0, 1000) || !int(loop, 1, 1000) || !int(ore, 0, 1e6) || !int(hearts, 0, 1e4)) return null;
  // 직업(나중에 생긴 항목: 없으면 기사). 스킬 옵션 검증에 필요해 먼저
  const cls = d.cls ?? 'knight';
  if (cls !== 'knight' && cls !== 'wizard' && cls !== 'ranger' && cls !== 'necromancer') return null;
  const m0 = d.mods ?? { weapon: [], armor: [] };
  const m = m0 && typeof m0 === 'object' ? ({ helm: [], boots: [], ...m0 } as Record<string, unknown>) : null;
  const mods = m && Object.fromEntries(SLOTS.map((s) => [s, affixes(m[s], s, cls)]));
  if (!mods || !SLOTS.every((s) => mods[s])) return null;
  // 보관함(나중에 생긴 항목: 없으면 빈 칸·자동 장착)
  const bagged = bagItems(d.bag ?? [], cls);
  const stashed = bagItems(d.stash ?? [], cls, STASH); // 창고(나중에 생긴 항목: 없으면 빈 창고)
  if (!stashed) return null;
  const pity = d.pity ?? 0; // 나중에 생긴 항목: 없으면 0
  if (typeof pity !== 'number' || !(pity >= 0 && pity <= 1)) return null;
  const autoEquip = d.autoEquip ?? true;
  if (!bagged || typeof autoEquip !== 'boolean') return null;
  const skills = skillTree(d, cls);
  if (!skills) return null;
  // 지역·들어온 가장자리(나중에 생긴 항목: 없으면 미궁·서쪽 — 그때는 미궁만 저장됐다)
  const land = (d.land ?? 'dungeon') as Land;
  const from = (d.from ?? 'w') as Side;
  if (!LAND_LIST.includes(land) || !['n', 'e', 's', 'w'].includes(from)) return null;
  const stage = old ? 0 : d.stage;
  if (!int(stage, 0, STORY.length - 1)) return null;
  const marks = old ? 0 : (d.marks ?? 0); // 나중에 생긴 항목
  if (!int(marks, 0, 7)) return null;
  const news = old ? false : (d.news ?? false); // 나중에 생긴 항목
  const took = old ? false : (d.took ?? (marks as number) > 0); // 의뢰를 하던 저장은 부탁을 받은 것으로
  // 룬(나중에 생긴 항목): 주머니(아는 룬·이 직업 스킬 → 개수 1~999), 2회차 진행
  const r0 = d.runes ?? {};
  if (!r0 || typeof r0 !== 'object' || Array.isArray(r0)) return null;
  const runes: World['runes'] = {};
  for (const [r, n] of Object.entries(r0)) {
    const a = runeAffix(r as Rune);
    if (!a || (a.skill && SKILLS[a.skill].cls !== cls) || !int(n, 1, 999)) return null;
    runes[r] = n as number;
  }
  const beat = d.beat ?? 0;
  const marksBy = d.marksBy ?? [0, 0, 0, 0];
  if (!int(beat, 0, 15) || !Array.isArray(marksBy) || marksBy.length !== STORY.length || !marksBy.every((n) => int(n, 0, 7))) return null;
  const relics = d.relics ?? 0; // 성물 이전 저장은 0개
  const relicMiss = d.relicMiss ?? [0, 0, 0, 0];
  if (!int(relics, 0, 31) || !Array.isArray(relicMiss) || relicMiss.length !== STORY.length || !relicMiss.every((n) => int(n, 0, 2))) return null;
  if (typeof news !== 'boolean' || typeof took !== 'boolean') return null;
  const act2 = d.act2 ?? 0; // 2막 이전 저장은 0
  if (!int(act2, 0, ACT2_MAX)) return null;
  const act3 = d.act3 ?? 0; // 3막 이전 저장은 0
  if (!int(act3, 0, ACT3_MAX)) return null;
  const hands = d.hands ?? []; // 왕도 퍼레이드에서 손잡은 시민(CROWD 번호, 잡은 순서)
  if (!Array.isArray(hands) || hands.some((n, i) => !int(n, 0, CROWD.length - 1) || hands.indexOf(n) !== i)) return null;
  const camp = old || land === 'camp' || (land === 'tent' && act2 === 0) || (land === 'capital' && act3 === 0); // 2막 전에 천막에 저장된 판(테스트 모드 땅 바꾸기)은 버리지 않고 야영지로
  // 2회차로 넘어갈 때 가방·창고에 자리가 없어 야영지 바닥에 떨굴 장비(야영지가 열리면 떨구고 비운다)
  const drop = d.drop === undefined ? [] : Array.isArray(d.drop) && d.drop.length <= 4 ? d.drop.map((it): GearItem | null => { const list = it && SLOTS.includes(it.kind) && int(it.tier, 1, 4) ? affixes(it.affixes, it.kind, cls) : null; return list && { kind: it.kind, tier: it.tier, affixes: list }; }) : null;
  if (!drop || drop.includes(null)) return null;
  const route = d.route ?? null; // 2회차 루트(나중에 생긴 항목: 없으면 아직 안 고름)
  const plague = d.plague ?? 0; // 역병 게이지
  const glow = d.glow ?? 0;
  const gifts = d.gifts ?? 0; // 2회차 루트에서 열린 것(비트 0~6, sim/loop2.ts GIFT). 옛 빛 탭·제단·검은 심장(light·lightOpen·shrines)은 버린다
  if ((route !== null && route !== 'light' && route !== 'plague' && route !== 'refused') || !int(plague, 0, PLAGUE_MAX) || !int(gifts, 0, 127) || typeof glow !== 'number' || !(glow >= 0 && glow <= LIGHT.gauge.max)) return null;
  const name = d.name ?? '모험가'; // 아이디(나중에 생긴 항목)
  if (typeof name !== 'string' || !name.trim() || name.length > NAME_MAX) return null;
  const st = (d.stats ?? { time: 0, kills: 0, deaths: 0 }) as Record<string, unknown>;
  const time = st.time;
  if (typeof time !== 'number' || !(time >= 0 && time < 1e7) || !int(st.kills, 0, 1e6) || !int(st.deaths, 0, 1e6)) return null;
  return {
    name,
    pity,
    cls,
    floor: camp || isHub(land) ? 0 : (d.floor as number),
    potions: d.potions as number,
    gear: Object.fromEntries(SLOTS.map((s) => [s, g[s]])) as Gear,
    level: d.level as number,
    xp: d.xp as number,
    gold: (gold as number) + bagged.refund,
    ore: ore as number,
    hearts: hearts as number,
    cycle: Math.min(1, cycle as number), // 0/1 = 1막 이야기를 다 깼다(옛 저장의 회차 2 이상도 1)
    loop: loop as number,
    mods: mods as Mods,
    ...skills,
    bag: bagged.bag,
    autoEquip,
    stats: { time, kills: st.kills as number, deaths: st.deaths as number },
    land: camp ? 'camp' : land,
    from,
    stage: stage as number,
    marks: marks as number,
    news,
    took,
    runes,
    beat: (cycle as number) >= 2 ? (beat as number) & (relics as number) & 15 : (beat as number), // 옛 2회차 이상: 성물을 놓친 지역은 다시 굴려지게(이제 넷 다 깨도 beat가 초기화되지 않는다)
    marksBy: [...(marksBy as number[])],
    relics: relics as number,
    relicMiss: [...(relicMiss as number[])],
    stash: stashed.bag,
    act2: act2 as number,
    ...((act3 as number) > 0 && { act3: act3 as number }), // 3막 진행
    ...(hands.length > 0 && { hands: [...(hands as number[])] }),
    ...(d.heard === true && { heard: true }), // 타임패트롤 신호 1을 들었다(안 들었으면 칸이 없다)
    ...(d.heard2 === true && { heard2: true }), // 신호 2
    ...(d.smith === true && { smith: true }), // 대장장이와 이야기했다
    ...(d.prayed === true && { prayed: true }), // 빛 루트 천막의 기도하는 자와 이야기했다
    ...(drop.length > 0 && { drop: drop as GearItem[] }),
    ...(Number.isInteger(d.card) && (d.card as number) > 0 && { card: d.card as number }), // 띄운 막 제목
    ...(route !== null && { route: route as Route }),
    ...((plague as number) > 0 && { plague: plague as number }),
    ...((gifts as number) > 0 && { gifts: gifts as number }),
    ...((glow as number) > 0 && { glow: glow as number }),
    ...(Number.isInteger(d.fieldSeed) && (d.fieldSeed as number) > 0 && { fieldSeed: d.fieldSeed as number }), // 초원 1구역 시드
  };
}

// 초 → "m:ss" 또는 "h:mm:ss"
export function formatTime(sec: number): string {
  const t = Math.floor(sec);
  const [h, m, s] = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60];
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

// 저장소 접근은 사생활 보호 모드 등에서 막힐 수 있다 — 실패해도 게임은 계속
// 슬롯 셋을 읽는다. 슬롯 이전의 저장은 빈 첫 슬롯으로 옮긴다
export function loadSlots(): (Run | null)[] {
  try {
    const old = localStorage.getItem(KEY);
    if (old !== null) {
      if (localStorage.getItem(`${KEY}-0`) === null) localStorage.setItem(`${KEY}-0`, old);
      localStorage.removeItem(KEY);
    }
    return Array.from({ length: SLOT_COUNT }, (_, i) => decodeSave(localStorage.getItem(`${KEY}-${i}`)));
  } catch {
    return Array(SLOT_COUNT).fill(null);
  }
}

export function useSlot(n: number) {
  slot = n;
}

export function saveRun(r: Run) {
  try {
    localStorage.setItem(`${KEY}-${slot}`, encodeSave(r));
  } catch {
    // 저장 못 해도 이번 판은 계속된다
  }
}
