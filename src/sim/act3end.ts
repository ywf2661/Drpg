// 3막 엔딩(설계: docs/superpowers/specs/2026-12-02-act3-ending-design.md). 글은 설계서 그대로 — 번역투 금지.
// 국왕 뒤(act3 8): 들판을 걸어 무너진 천막(땅 wreck)으로 → 좀비가 된 천막 사람들과 짧은 전투 → act3 9(깨달음·선택은 main)
import { bagSpot, dress, makeEntity } from './core';
import type { Run } from '../save';
import { SIZE } from './dungeon';
import { SLOTS, STASH, type GearItem, type Land, type World } from './rules';
import { generateTent } from './wilds';

const C = SIZE / 2;
// spot: 걸어 들어와 멈추는 자리(동북쪽 길 끝, 마당 앞), look·turn: 둘러보기·돌아서기(초), soldiers: 병사 좀비 수, ring: 병사들이 모닥불을 두른 반지름
// captain·smith: 좀비가 된 순찰대장·대장장이 자리(천막에서 서 있던 곳 근처)
export const WRECK = { spot: [C + 7.5, C - 2.5] as [number, number], look: 3.2, turn: 1, soldiers: 5, ring: 2.6, captain: [C + 5.5, C + 0.5], smith: [C - 3.5, C - 2.5] };
export type Wreck = { phase: 'enter' | 'look' | 'turn' | 'fight' | 'won'; t: number };

// 거점 천막 지도에서 출구·사람(순찰대장 E·상인 V·창고 h·대장장이 })을 비우고, 주인공은 동북쪽 길(왕도 쪽) 끝에서 들어온다
export function generateWreck(): string[] {
  const g = generateTent(true, true, true, true, true).map((r) => [...r]);
  for (const row of g) for (let x = 0; x < row.length; x++) row[x] = 'ylz&"ΩΨ'.includes(row[x]) ? '#' : 'EVh}H'.includes(row[x]) ? '.' : row[x];
  g[C - 3][SIZE - 3] = 'H';
  return g.map((r) => r.join(''));
}

// 좀비를 세운다: 순찰대장·대장장이는 정예, 병사들은 모닥불 둘레. 모두 주인공이 오는 쪽에 등을 돌리고 있다
export function startWreck(w: World) {
  const away = (x: number, z: number) => Math.atan2(x - WRECK.spot[0], z - WRECK.spot[1]);
  const put = (kind: 'warrior' | 'minion', [x, z]: number[], skin: 'zombie_dark' | 'plague_villager', title: string, elite: boolean) => {
    const e = Object.assign(dress(makeEntity(w.entities.length, kind, x, z, w.power, elite), { [kind]: skin }), { title, target: null, facing: away(x, z) });
    w.entities.push(e);
  };
  put('warrior', WRECK.captain, 'zombie_dark', '순찰대장', true);
  put('warrior', WRECK.smith, 'zombie_dark', '대장장이', true);
  for (let i = 0; i < WRECK.soldiers; i++) {
    const a = (i / WRECK.soldiers) * Math.PI * 2;
    put('minion', [C + 0.5 + Math.sin(a) * WRECK.ring, C + 0.5 + Math.cos(a) * WRECK.ring], 'plague_villager', '원정대 병사', false);
  }
  w.wreck = { phase: 'enter', t: 0 };
}

// enter(main이 주인공을 spot까지 걷게 한다) → look(카메라가 순찰대장 → 대장장이) → turn(좀비들이 고개를 돌린다) → fight → 다 쓰러지면 won
export function stepWreck(w: World, dt: number) {
  const k = w.wreck;
  if (!k) return;
  k.t += dt;
  const hero = w.entities[0];
  const foes = w.entities.filter((e) => e.kind !== 'hero');
  const go = (phase: Wreck['phase']) => Object.assign(k, { phase, t: 0 });
  if (k.phase === 'enter' && Math.hypot(hero.x - WRECK.spot[0], hero.z - WRECK.spot[1]) < 1) go('look');
  else if (k.phase === 'look' && k.t >= WRECK.look) {
    go('turn');
    for (const e of foes) e.facing = Math.atan2(hero.x - e.x, hero.z - e.z);
  } else if (k.phase === 'turn' && k.t >= WRECK.turn) {
    go('fight');
    for (const e of foes) Object.assign(e, { target: 0, repathT: 0 });
  } else if (k.phase === 'fight' && foes.every((e) => e.state === 'dead')) go('won');
}
export const wreckCine = (k: Wreck | undefined) => !!k && k.phase !== 'fight';

// 이어할 때 어디서: 국왕 뒤(8) 들판이면 그대로(플레이어가 서쪽 출구로 걸어간다), 천막·야영지면 무너진 천막, 9(천막 전투를 이김)면 깨달음부터
// routed = 2회차 빛·역병 루트: 국왕 뒤엔 무너진 천막·깨달음 대신 루트 엔딩(main routeEnding — sim/routeend.ts)
export const finResume = (act3: number, land: Land, routed = false): 'wreck' | 'realize' | null => (routed ? null : act3 === 9 ? 'realize' : act3 === 8 && land !== 'outskirts' ? 'wreck' : null);

// 깨달음(§2): 독백 다섯 줄(사이마다 창이 닫혔다 열린다) → 선택지
export const REALIZE = ['(…그 누구보다 역병의 근원에 가까웠던 사람…)', '(…차원의 틈에, 누구보다 가까이 갔던 사람…)', '(…………)', '(…………)', '(…나였구나.)'];
export const CHOOSE = '어떻게 할 것인가?';
export const BEAR = '짊어진다';
export const GIVE = '포기한다';
export const WRECK_ARRIVE = '천막이 쓰러져 있다. 모닥불이 꺼져 간다. 낯익은 등들이 불가에 서 있다.';

// 2회차(설계 §6): 패트롤 장면이 끝나 타이틀로 가기 직전의 저장. 남기는 것은 아이템(가방·창고)과 이름·직업·기록·초원 시드뿐.
// 끼던 장비 넷은 벗겨 가방 → 자리가 없으면 창고 → 둘 다 없으면 야영지 바닥(drop — 야영지가 열릴 때 떨군다), 착용 칸은 새 게임 시작 장비로
export function nextLoop(r: Run, start: Pick<Run, 'potions' | 'gear' | 'mods' | 'ranks' | 'points' | 'keys'>): Run {
  const [bag, stash, drop] = [[...r.bag], [...r.stash], [...(r.drop ?? [])]];
  for (const kind of SLOTS) {
    const g: GearItem = { kind, tier: r.gear[kind], affixes: r.mods[kind] };
    const inBag = bagSpot(bag, g);
    const inStash = inBag ? null : bagSpot(stash, g, STASH);
    if (inBag) bag.push({ ...g, x: inBag[0], y: inBag[1] });
    else if (inStash) stash.push({ ...g, x: inStash[0], y: inStash[1] });
    else drop.push(g);
  }
  return {
    name: r.name, pity: r.pity, cls: r.cls, autoEquip: r.autoEquip, stats: r.stats, fieldSeed: r.fieldSeed, bag, stash, ...(drop.length > 0 && { drop }),
    potions: start.potions, gear: { ...start.gear }, mods: { weapon: [], armor: [], helm: [], boots: [] }, ranks: { ...start.ranks }, points: start.points, keys: { ...start.keys },
    level: 1, xp: 0, gold: 0, ore: 0, hearts: 0, runes: { ...r.runes }, // 룬 주머니도 아이템처럼 이어진다
    cycle: 0, loop: (r.loop ?? 1) + 1, floor: 0, land: 'camp', from: 'w', stage: 0, marks: 0, news: true, took: false, beat: 0, marksBy: [0, 0, 0, 0], relics: 0, relicMiss: [0, 0, 0, 0], act2: 0, // card 없음(0) = 2회차 첫 독백(LOOP_WAKE)을 아직 안 했다
  };
}

// 2회차를 처음 이어할 때 야영지에서 주인공 독백(영겁의 기도·괴물로 보낸 세월 끝에 시간이 돌았다)
export const LOOP_WAKE = ['…여긴.', '처음 그 자리다. 전부 여기서 시작됐지.', '…한 번 더 하라는 거군.']; // 주인공은 무뚝뚝하다(사용자 2026-12-12)
// 짊어진다 → 3막 「기도하는 자」 / 포기한다 → 후일담 → 3막 「슬피 우는 자」(§3·§4)
export const BEAR_TITLE: [string, string] = ['3막', '기도하는 자'];
export const GIVE_TITLE: [string, string] = ['3막', '슬피 우는 자'];
export const GIVE_EPILOGUE = ['역병은 들판을 넘어 번져 갔다.', '얼마 지나지 않아, 사람의 모습은 어디에서도 찾아볼 수 없게 되었다.', '밤마다, 괴물 하나가 슬피 우는 소리만이 텅 빈 들판을 건너왔다.'];
// 패트롤(§5): 검은 화면, 화면 밖의 플레이어에게 말을 건다. 말하는 이는 「???」
export const PATROL_A = ['…잠깐 한눈판 사이에 아주 난장판이 났군.', '이걸 어쩐담….'];
export const PATROL_B = ['어이, 거기 너! 보고만 있지 말고 어떻게 할 건지 말해 봐!', '여기까지 끌고 온 건 너잖아!'];
export const PATROL_PICK = ['한 번만 더 기회를 달라고 한다', '너도 책임이 있지 않느냐고 한다'];
export const PATROL_REPLY = ['한 번만 더 기회…? 너, 내가 뭐 하는 놈인지 알고나 하는 소리—', '이 녀석 봐라…? 야, 난 도와주려고 그런 거거든?!'];
export const PATROL_SHAKE = ['뭐야… 이거?!', '또 어떤 녀석이…'];
export const PATROL_END = '…시간을 건드려?!';
