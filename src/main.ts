// 게임 흐름: 층 만들기·이동, 저장·이어하기, 입력 연결, 60Hz 고정 틱 루프. 화면 위 HTML은 hud.ts.
import { readyFerryman } from './sim/ferryman';
import { snapshot, soundEvents } from './audio/events';
import * as sound from './audio/sound';
import { bossCue } from './audio/bossmusic';
import { gearGain } from './sim/core';
import { $, hint, initHud, monoLines, showChoice, setHeroName, say, sayLocked, sayShort, showBag, showPick, showTalk, showTalks, showTitle, showTree, showFloor, showLoadError, showShop, showSound, talking, updateHud, showForge } from './hud';
import { awaken, temper } from './sim/forge';
import { aim, aiming, amoving, cancelAim, commands, dragAim, fireAim, setSkillGate, hovered, initInput, pollInput, startAim, startAmove, type AimCmd } from './input';
import { drawAutomap, initAutomap, resetAutomap, toggleAutomap } from './render/automap';
import { hitstop } from './render/feel';
import { drawLabels, initLabels, type Sign } from './render/labels';
import { drawEcho, initEcho } from './render/echo';
import { setRiftWind, setStitchDemo, STITCH_DEMO } from './render/stitchfx';
import { rumble } from './render/feel';
import { setIntroGhost, setWardenHold } from './render/wardenfx';
import { setWarpFrozen } from './render/warp';
import { CUT, FORGE_FIRE, landAt, setForgeCut } from './render/raidfx';
import { camera, draw, headOf, initRender, renderer, setAim, setGaze, setOverview, setPatrol, setVoid, setWorld, veiled } from './render/render';
import { dirIndex, setHeroDark, setHeroPose } from './render/sprites';
import { dismissPatrol, patrolGone, setPatrolLook, setVoidClock, startlePatrol, tickBack, vanishPatrol } from './render/patrol';
import { OUTRO, setOutro, setShrineLight } from './render/ending';
import { wardenState } from './sim/warden';
import { endKing, fifthSkill, kingKeys, kingOn, kingRising, kingRoar, kingScene, kingSlot } from './sim/blight';
import { lit, potionMax } from './sim/light';
import { act3Land, POTION, SKINS, type Entity, type Skin } from './sim/rules';
import { closeRift, mergeEcho, startHoles, startStitch, stitchState, STITCH } from './sim/stitch';
import { RIFT_AUTO, riftRadius, riftSpots, type RiftKind } from './sim/riftclose';
import { clearRiftFx, fadeRiftFx, startRiftFx, tickRiftFx } from './render/riftfx';
import { scenePerson, setDreadGold, setHideBeams, setHideFolk, setHoldHalo, type Person } from './render/props';
import { burst, glowAt, holdGlow, shockwave } from './render/fxkit';
import { setIris } from './render/iris';
import { smokePuff } from './render/legendfx';
import { setKingShrink } from './render/kingmodel';
import { lightKing } from './sim/kinglight';
import { ACT3_END, LIGHT_FREED, LIGHT_LEAVE, LIGHT_PATROL, LIGHT_PRAYER, LIGHT_SHRINE, LIGHT_TITLE, PLAGUE_PATROL, PLAGUE_PATROL_ASK, PLAGUE_PATROL_PICK, PLAGUE_PATROL_REPLY, PLAGUE_SWALLOW, PLAGUE_TITLE, routed } from './sim/routeend';
import { royal2 } from './sim/kingraid2';
import { walkable } from './sim/path';
import { loadSlots, saveRun, useSlot, type Keys, type Mods, type Ranks, type Stats } from './save';
import { buy, deathGold, sell } from './shop';
import { bossScale, FLOORS, floorPower, hitScale, loopBossBars, loopCycle, loopPower } from './sim/dungeon';
import { arriveAt, makeMap, opposite, themeOf, type Side } from './sim/wilds';
import { isHub, UNIQUES, UNIQUE_LIST, type UniqueId, uniqueOf, wear as wearGear, makeUnique, hurt, bagSpot, type Slot, FREE_AGAIN, FREE_GOAL, runeRow, socketRune, unsocketRune, afterClear, bossHpScale, bossName, MARK_LETTER, markBit, markCount, markGold, captainNews, PROLOGUE, questOn, depthOf, tierOf, openLands, STORY, canAfford, LANDS, LAND_LIST, type Land, BLINK, ROLL, SKILL, CURSE, curseStat, AXE, BOLT, boltStat, PIERCE, RAIN, rainStat, bind, chainStat, COMET, cometStat, copyMods, CORPSE, createWorld, exitAt, sideOf, DASH, GRAZE, dashStat, discardFromBag, DT, equipFromBag, moveGear, BAG, STASH, FIREBALL, FIREFIELD, firefieldStat, EARTH, rockSpikeStat, spikeLineStat, fireRainStat, gainXp, KEY_CD, RESOLVE, resolveStat, learn as learnNow, newSkills, PLAGUE, plagueStat, PRISON, prisonStat, respec, xpToNext, moveInBag, outcome, setLevel, step, type BagItem, type Gear, type GearItem, type HeroClass, type SkillId, type SkillName, type World } from './sim/world';
import { canSummonKnight, spawnNear, summonKnight } from './sim/gimmicks';
import { toughenBoss, gearDiff } from './sim/world';
import { ACT2_OPEN, ACT2_TITLE, act2Step, CHIEF_HINT, CLEANSED, KEG_HINT, LAKE_DONE, RAID_DONE, PRIEST, PRIEST_AGAIN, SICK, WELL, CRYSTAL_HINT, FOREMAN_HINT, PATROL1, PATROL1_LATE, MINE_DONE, HANDLE_HINT, KEEPER_HINT, templeDone, PATROL2, ECHO_HINT, WARDEN_HINT, RIFT_STARTLE, riftOpen, STITCH_GUIDE, STITCH_DRAWN, STITCH_NOPOTION, STITCH_ERASED, STITCH_SUN, STITCH_DONE, STITCH_SNAP, STITCH_HINT, STITCH_PULLED, STITCH_CRUMBLE, riftClosed, EPILOGUE2, WARP_DONE, wardenMeet } from './sim/act2';
import { heartOf, KPLAGUE, kingShelled, plagueKingdom } from './sim/kingplague';
import { ACT3_MAX, ACT3_WAVE0, act3Step, ALIGHT, ARRIVE, BOARD_GOAL, GATE_ARRIVE, BELL_FEAST, BELL_STOP, CEREMONY, CHEERS, FEAST_ARRIVE, FEAST_GOAL, GUARD_FEAST, GUARD_LINE, HERB_FEAST, INFECTED_HELD, INFECTED_NONE, MIDNIGHT, SMITH_FEAST, HAND_HINT, INVITE, KING_AGAIN, PARADE_ARRIVE, PARADE_GOAL, PYRE_FESTIVE, PYRE_LIT, FLIGHT_OUT, FLIGHT_GOAL, FLIGHT_AMBUSH, BRIDGE_START, BRIDGE_ARRIVE, BRIDGE_AGAIN, GUARD_TURN, GUARD_WARD, GUARD_BRIDGE, GUARD_BREACH, GUARD_RETRY, GUARD_PRONE, GUARD_GOAL, GUARD_FELL, GUARD_MONO, SMITH_MONO, CUT_GO, CUT_WINGS, CUT_ROPE, CHASE, FIELD_ARRIVE, PREP_HINT, REJOIN, KING_TALK, KING_TURN, KING_GOAL, KING_WARD, KING_ROAR, KING_FRENZY, KING_FELL, KING_SPLIT, KING_LAKE, KING_HEART, WAVE_START, WAVE2_START, SMITH_FELL, SMITH_HEATED, SMITH_POUR, SMITH_SLAG, SMITH_WARD } from './sim/act3';
import { smithState } from './sim/blacksmith';
import { guardState } from './sim/guardcap';
import { addCrowd, addHosts, board, FEAST_TALK, handsOf, infectionEnd, inReach, PALANQUIN, startInfection, startRide, talkedCount } from './sim/parade';
import { SIEGE, siegeLeft, startWave } from './sim/siege';
import { CANAL, CX } from './sim/capitalmap';
import { kingState } from './sim/kingraid';
import { PRAYER_FIRST, PRAYER_IDLE, withPrayer, LIGHT_EPILOGUE, LOOP2_ASK, LOOP2_NO, LOOP2_PICK, LOOP2_YES, MEET_HUSH, meetLines, prayerAsks, prayerGone, prayerInTent, SANCTUM_EMPTY, SANCTUM_LIGHT, PLAGUE_MAX, type Route, corners, putAt, loopFloor, LOOP2_QUESTS, BOSS_OF, BOSS_LIGHT, BOSS_PLAGUE, BOSS_MEMORY, BOSS_NAME, GIFT, GIFT_END, giftNotice, hasGift, type BossKey } from './sim/loop2';
import { clearRedeemed, dropOrb, endRedeem, endSoak, lightOrb, moveOrb, REDEEM, redeemOrb, redeemT, startRedeem, startSoak, tickRedeem, tickSoak } from './render/redeem';
import { BEAR, BEAR_TITLE, CHOOSE, finResume, GIVE, GIVE_EPILOGUE, GIVE_TITLE, LOOP_WAKE, nextLoop, PATROL_A, PATROL_B, PATROL_END, PATROL_PICK, PATROL_REPLY, PATROL_SHAKE, REALIZE, startWreck, stepWreck, WRECK, WRECK_ARRIVE, wreckCine } from './sim/act3end';
import { flightCine, flightSpots, restoreChase, restoreFlight, startField, startFlight, turnKing, type FlightPhase } from './sim/flight';
import { ALL_RELICS, ARENA, HEART, HORSE, hasAllRelics, hasHorse, missAfter, nameSalt, prayerDone, PRAYER_FALL, PRAYER_MEET, PRAYER_RISE, relicCount, relicDue, RELICS, RELICS_READY, RELICS_AGAIN, RELICS_GOAL, SANCTUM, SANCTUM_DONE, TRACES, WITCH_AGAIN, WITCH_LINES, EPILOGUE } from './sim/sanctum';

const credits = document.querySelector<HTMLDialogElement>('#credits')!;
const help = document.querySelector<HTMLDialogElement>('#help')!;
const bag = document.querySelector<HTMLDialogElement>('#bag')!;
bag.addEventListener('close', () => {
  stashOpen = false;
  if (world) world.stashLegends = stash.map(uniqueOf).filter((u) => u !== undefined); // 수집가의 왕관
});
const tree = document.querySelector<HTMLDialogElement>('#tree')!;
// 새 판의 시작 상태: 2단계 장비(기사 = 숏소드 + 가죽 갑옷·두건·장화, 마법사 = 마법 막대 + 견습 로브·두건·장화)
const startOf = (cls: HeroClass): Carry => ({ light: 0, pity: 0, cls, potions: 2, gear: { weapon: 2, armor: 2, helm: 2, boots: 2 }, mods: { weapon: [], armor: [], helm: [], boots: [] }, level: 1, xp: 0, gold: 0, ore: 0, hearts: 0, ...newSkills(cls), points: 0, bag: [], runes: {}, autoEquip: true });
type Carry = { route?: Route; light?: number; pity: number; cls: HeroClass; potions: number; gear: Gear; mods: Mods; level: number; xp: number; gold: number; ore: number; hearts: number; ranks: Ranks; points: number; keys: Keys; bag: BagItem[]; runes: World['runes']; autoEquip: boolean };
// 다음 층(또는 상점·회차)으로 가져갈 것만 복사. World·저장(Run)도 이 필드를 다 갖고 있다
const carryOf = (c: Carry): Carry => ({ route: c.route ?? null, light: c.light ?? 0, pity: c.pity, cls: c.cls, potions: c.potions, gear: { ...c.gear }, mods: copyMods(c.mods), level: c.level, xp: c.xp, gold: c.gold, ore: c.ore, hearts: c.hearts, ranks: { ...c.ranks }, points: c.points, keys: { ...kingKeys(c) }, bag: [...c.bag], runes: { ...c.runes }, autoEquip: c.autoEquip }); // keys: 검은 기사인 채로 옮기면 원래 칸으로
const newStats = (): Stats => ({ time: 0, kills: 0, deaths: 0 });
const slots = loadSlots(); // 저장 슬롯 셋(있으면 시작 화면에 이어하기)
let name = ''; // 아이디(새 게임에서 입력)
let choosing = true; // 시작 화면(이어하기·직업 선택)을 보는 중. 뒤에는 기사 1층이 미리 그려져 있다
let stats = newStats(); // 이번 판 기록(이어하기면 저장된 것부터)
let floor = 0;
let land: Land = 'camp'; // 지역. 한 판은 야영지에서 시작하고, 야영지 출구는 초원 1구역(갈림길에서 열린 지역을 고른다)
let from: Side = 'w'; // 바깥 지역에서 들어온 가장자리(나간 출구의 맞은편)
let next: { land: Land; from: Side; floor: number } = { land, from, floor: 1 }; // 상점을 떠나면 갈 곳(출구를 지날 때 정한다)
let cycle = 0; // 1 = 1막 이야기를 다 깼다(지역 자유). 회차가 아니다
let route: Route = null; // 2회차 루트: 성소 5층에서 기도하는 자의 손을 잡았나(light)·뿌리쳤나(plague). 회차마다 다시 고른다(sim/loop2.ts)
let prayerTalks = 0; // 천막의 기도하는 자에게 그냥 말을 건 횟수(한 줄씩 돌아가며)
let prayerMet = false; // 빛 루트: 천막의 기도하는 자에게 처음 말을 걸어 이 길 이야기를 들었다(그 전엔 이름표에 느낌표). 회차마다 다시
let glow = 0; // 빛 게이지(빛 루트, sim/light.ts) — 층을 옮겨도·죽어도 이어진다
let gifts = 0; // 2회차 루트에서 열린 것(비트, sim/loop2.ts GIFT): 2막 보스 넷·2막 엔딩·3막 이야기
let plague = 0; // 역병 게이지 0~100(역병 루트, 맵을 옮겨도 이어진다)
let stalled = false; // 멈칫하는 시계: 지난 프레임에 시간이 느려져 있었다
let loop = 1; // 회차: 3막 엔딩을 보고 1막부터 다시 하는 판(화면에 표시하지 않음). 몬스터 세기는 이것으로만
let stage = 0; // 이야기 단계(STORY). 지금 단계 지역의 보스를 잡으면 다음 단계
let marks = 0; // 지금 단계 지역 의뢰의 진행(비트: 2·3·4구역). 죽어도 남고, 단계가 넘어가면 0
let news = false; // 순찰대장에게 아직 안 들은 이야기(야영지에 오자마자 말을 걸지 않고 머리 위 !)
let took = false; // 지금 단계 의뢰의 부탁을 주민에게 받았다(부탁이 있는 의뢰만 의미). 단계가 넘어가면 false
// 2회차부터(순서 자유): beat = 이번 회차에 깬 지역 보스(비트, 이야기 순서), marksBy = 지역마다 의뢰 진행(stage는 마지막으로 고른 지역)
let beat = 0;
let marksBy = [0, 0, 0, 0];
// 무너진 성소: relics = 모은 성물(비트, STORY 순서, 회차가 넘어가도 남는다), relicMiss = 지역마다 성물을 놓친 횟수(두 번이면 다음은 확정)
let relics = 0;
let relicMiss = [0, 0, 0, 0];
// 야영지 창고(캐릭터마다). 창고를 눌러 연 보관함 창에서만 넣고 뺀다(stashOpen)
let stash: BagItem[] = [];
let stashOpen = false;
let act2 = 0; // 2막 진행(0 = 아직 안 열림, sim/act2.ts). 기도하는 자를 처음 쓰러뜨리고 야영지에 오면 1
let card = 0; // 검은 화면에 띄운 막 제목 중 마지막(2 = 2막). 저장한다
let act3 = 0; // 3막 진행(0 = 아직 안 열림, sim/act3.ts). 틈을 꿰매고 천막에 오면 1
let hands: number[] = []; // 왕도 퍼레이드에서 손잡은 시민(CROWD 번호, 잡은 순서) — 웨이브 1에서 그 순서대로 감염자가 된다
let ceremony = false; // 수여식 대화 중(끝나면 act3 = 2)
let handHint = false; // 손잡기 안내를 보였다(판마다)
let alighted = false; // 가마에서 내렸다는 안내를 보였다(판마다)
let marchBeat = -1; // 군악대가 마지막으로 친 박
let midnight = -1; // 잔치: 넷과 다 이야기한 뒤 흐른 초(-1 = 아직) — 자정 종 세 번 뒤 감염
let infectSaid = false; // 감염 연출이 끝나고 한 줄을 했다
let smithSeen = 0;
let kingHeard = 0; // 국왕 사건 중 소리를 낸 수
let flightSeen: FlightPhase | null = null; // 도망 행렬 단계가 바뀌면 한 줄씩
let ambushSeen = 0; // 대장장이 사건을 읽은 데까지
const smithSaid = new Set<string>(); // 대장장이 실마리 한 줄씩(판마다)
let pendingDrop: GearItem[] = []; // 2회차로 넘어올 때 야영지 바닥에 떨군 장비 — 주울 때까지 저장에 남긴다
let finale = false; // 3막 엔딩(깨달음 → 엔딩 → 패트롤) 진행 중: 저장하지 않는다(새로고침하면 act3 9 — 깨달음부터)
let finWalk: { x: number; z: number } | null = null; // 엔딩 연출: 주인공을 여기까지 천천히 걷게 한다
let kingTalked = false; // 들판의 국왕과 이야기했다 — 창이 닫히면 변한다
let kingReady = false; // 들판의 국왕이 멈춰 섰다(이름표를 다시 단다)
let mono: { t: number; text: string } | null = null; // 보스 쓰러짐 한 줄 뒤 주인공 속마음(t초 뒤 대화창)
const MIDNIGHT_BELLS = [0.6, 1.9, 3.2]; // 자정 종(초)
const BELL_CUT = 4; // 넷째 종이 울릴 자리에서 끊긴다
const SHARPEN_TIME = 600; // 대장장이가 갈아 준 칼(분노 버프)이 가는 초
const MARCH_BEAT = 0.45; // 행진 한 박(초)
let signal1 = false; // 타임패트롤 신호 1(광산 4구역 출구 섬)을 들었다
let smithMet = false; // 대장장이와 처음 이야기를 나눴다(그 전엔 이름표에 느낌표)
let fieldSeed = 0; // 초원 1구역 맵의 시드(0 = 아직 안 만듦). 처음 들어갈 때 정하고 저장해서 그 뒤로는 늘 같은 맵
let came: Land = 'camp'; // 이 구역에 오기 전의 땅(고정된 초원 1구역에서 주인공을 그 땅 출구 앞에 세운다)
let signal2 = false; // 타임패트롤 신호 2(사암 신전 문지기 사제를 쓰러뜨린 뒤)를 들었다
let demoT = -1; // 첫 무늬 시범 경과(초), -1 = 아님
let riftEnd: { phase: 'walk' | 'talk' | 'bye' | 'muse' | 'pan'; t: number } | null = null; // 2막 엔딩 뒤풀이(틈이 닫힌 뒤)
const RIFT_SPOT: [number, number] = [STITCH.center + 0.5, STITCH.center + 1.2]; // 틈이 있던 자리(가운데에서 카메라 쪽으로 조금)
const RIFT_END = { walk: 8, dot: 0.9, muse: 3.4, pan: 7.5, zoom: 0.45 }; // 걷기 상한·말없음표 한 마디·말없음표 전체·전경(초), 전경 줌
// 2회차 2막 엔딩(sim/riftclose.ts): 루트의 힘으로 틈을 닫는 이벤트. spots = 둘이 설 자리, gauge = 끝나면 되돌릴 역병 게이지
let riftAuto: { kind: RiftKind; phase: 'walk' | 'play' | 'done'; t: number; spots: ReturnType<typeof riftSpots>; gauge: number } | null = null;
let riftCall = false; // 결과 버튼(야영지로)을 눌렀다: 돌아가려는 순간 틈이 벌어진다(2회차 — 전리품을 주울 시간)
let skipStitch = false; // 테스트 「2막 엔딩」: 꿰매기가 시작되면 다 꿰맨 순간으로 건너뛴다
let [stitchGuide, riftDone, riftTalk] = [false, false, false]; // riftTalk = 틈이 벌어지고 신호를 띄울 차례 // 꿰매기 안내를 띄울 차례, 닫혀서 마지막 신호를 닫으면 후일담
let patrolOn = false; // 신호 형상이 서 있다(대화창이 닫히면 끊긴다)
let patrolLate = false; // 2회차 광산: 주인공이 내려간 빈 계단 앞에 패트롤이 늦게 나타나는 연출 중
// 죽거나 보스를 깨면 돌아오는 거점: 2막 땅(지금은 천막뿐)에서는 원정대 천막, 그 밖은 야영지
// ponytail: 2막 땅이 생기면 여기에 더한다(지금은 호숫가)
const hubOf = (l: Land): Land => (l === 'capital' || l === 'outskirts' ? l : l === 'tent' || l === 'lake' || l === 'raid' || l === 'mine' || l === 'temple' || l === 'warp' ? 'tent' : 'camp');
// ponytail: 성소가 열렸을 때·성기사를 쓰러뜨렸을 때의 순찰대장 말은 저장하지 않는다(새로고침하면 늘 하던 말). 남겨야 하면 Run에 한 줄
let captainLine: string[] | null = null;
// 성소 5층: risen = 체력 절반 한 줄을 했다, fell = 쓰러진 뒤 대화를 했다(층마다 처음부터)
let [risen, fell] = [false, false];
// 5층 첫 만남 연출: wait = 통로를 빠져나오길 기다림 → walk = 레터박스, 남쪽 두 성소 사이까지 저절로 걷기 → look = 기도하는 자를 바라봄 → talk = 대화. 대화가 끝나면 기도하는 자가 주인공을 노린다
let intro: 'wait' | 'walk' | 'look' | 'ask' | 'talk' | null = null; // ask = 2회차: 조우 대사·선택지(askPrayer)
// 뒤틀린 차원 결전장 첫 연출(경과 초, null = 아님): ① 멈춘 결전장 → ② 째깍 → ③ 잔상이 떨어져 나온다 → ④ 패트롤 → ⑤ 이름 카드. short = ⑤만(다시 도전·2막을 깬 뒤)
let wIntro: { t: number; short: boolean; talked: boolean } | null = null;
let wardenMet = false; // 이번 실행에서 첫 연출을 봤다(저장하지 않는다 — 새로고침하면 다시)
const WI = { tick: 2.5, ghost: 3.5, talk: 5.5, title: 1.6 };
// 2막 결전장(호숫가·약탈자 진지·광산·신전)에 들어서면: 레터박스 → 카메라가 보스 쪽으로(pan초) → 가운데에 이름 카드(title초) → 돌아온다. 연출 중엔 sim이 서 있고, 누르면 이름 카드로 건너뛴다
let bIntro: { t: number; boss: Entity } | null = null;
let bossTune: Entity | null = null; // 결전 곡을 튼 보스(층이 바뀌면 새 엔티티라 다시)
let soaking = false; // 2회차 성소 5층(역병): 야영지로 가려는 순간 사방의 역병 기운이 주인공에게 스며드는 동안
let forgeCut: { t: number; boss: Entity } | null = null; // 대장장이 등장: 남쪽 골목 화덕이 터지고 불덩이 셋이 광장에 박힌다(render/raidfx CUT) → 이름 카드(bIntro)
const BI = { pan: 1.8, title: 2 };
const BOSS_CARD: Partial<Record<Skin, string>> = { plague_ferryman: '검은 물을 건너는 자', raider_chief: '화약 진지의 주인', mine_foreman: '결정을 두른 자', temple_keeper: '해를 섬기는 자', time_warden: '틈을 지키는 자', raid_smith: '꺼지지 않는 화덕', raid_guard: '다리를 지키던 자' };
const bossCard = (skin: Skin) => $('#boss-title').replaceChildren(Object.assign(document.createElement('b'), { textContent: SKINS[skin].name }), Object.assign(document.createElement('span'), { textContent: BOSS_CARD[skin] ?? '' }));
let introT = 0;
let stillSanctum = false; // 성소 5층이 엔딩 1이 끝난 모습(이번 회차엔 이미 쓰러뜨렸다)
// 성소 5층을 1막 엔딩이 끝난 모습으로: 빛기둥 아래 기도하는 자가 쓰러져 있고 싸움·몬스터·조우 연출이 없다(3막 엔딩 설계 §8). 짊어진다 엔딩도 이 모습을 쓴다
function fallenSanctum() {
  const boss = world.entities.find((e) => e.kind === 'boss');
  clearFoes(boss);
  for (const c of world.chests) if (c.kind === 'altar') c.open = true;
  Object.assign(world, { horseDrop: false, haloDrop: 0, sureLegend: false, calm: '빛기둥 아래, 기도하는 자가 잠들어 있다' });
  if (boss) Object.assign(boss, { state: 'dead', target: null, path: [] }); // 체력은 그대로(줄이면 피해 숫자가 뜬다)
  [stillSanctum, fell, outro] = [true, true, OUTRO.end];
}
// 빛 루트로 성소 5층에 다시 왔다: 기도하는 자는 천막으로 갔다. 성소 넷은 꺼져 있고 빛기둥만 맑게 선다
function emptySanctum() {
  clearFoes();
  for (const c of world.chests) if (c.kind === 'altar') c.open = true;
  Object.assign(world, { horseDrop: false, haloDrop: 0, sureLegend: false, calm: SANCTUM_EMPTY });
  [stillSanctum, fell, outro] = [true, true, OUTRO.end];
  setShrineLight({ ...PILLAR, k: 0 });
}
const PILLAR = { x: ARENA.center[0] + 0.5, z: ARENA.center[1] + 0.5 }; // 성소 5층 빛기둥 자리
// 연출용으로 몬스터를 치운다: 번호(상자 guards 등)가 어긋나지 않게 배열에서 빼지 않고, 죽은 채로 화면 밖에 둔다
function clearFoes(keep?: unknown) {
  for (const e of world.entities) if (e.kind !== 'hero' && e !== keep) Object.assign(e, { state: 'dead', hp: 0, x: -60, z: -60, target: null, path: [] });
}
const INTRO_LOOK = 1.5; // 바라보는 시간(초)
// 엔딩 1(처음 쓰러뜨릴 때): 쓰러진 뒤 대사를 닫으면 흐르는 연출 시간(render/ending.ts OUTRO). 대화창이 열린 동안은 멈춘다. null = 없음
let outro: number | null = null;
const outroOn = () => outro !== null && outro < OUTRO.end;
let ending = false; // 엔딩 2(검은 화면·후일담·크레딧)를 보는 중
const letterbox = (on: boolean) => ($('#letterbox').classList.toggle('on', on), document.body.classList.toggle('cine', on)); // 연출: 띠 + UI 숨김
// 2회차 보스를 쓰러뜨린 뒤 레터박스 이벤트(render/redeem.ts): wait = 쓰러지는 그림을 보는 시간, say = 빛 대사가 떠 있다
let redeem: { key: BossKey; id: number; wait: number; say: boolean } | null = null;
let riftCine = false; // 틈이 벌어질 때(꿰매기 안내 전까지)·다 꿰맨 뒤 닫히는 연출
// 지금 연출 중인가: 매 프레임 이것으로 띠를 켜고 끈다(여러 연출이 겹쳐도 하나가 끝났다고 띠가 걷히지 않게). 연출 동안 적은 제자리에 선다(world.hold)
const cineOn = () => redeem !== null || (intro !== null && intro !== 'wait') || wIntro !== null || bIntro !== null || forgeCut !== null || soaking || outroOn() || riftCine || ceremony || (!!world.infection && world.infection.risen <= world.infection.spots.length) || (world.siege?.flee ?? 0) > 0 || flightCine(world.flight ?? null) || wreckCine(world.wreck) || finale || patrolLate; // 웨이브 시작: 주민들이 성당으로 피신하는 장면
let entry: Carry = startOf('knight'); // 이 층에 들어올 때의 물약·장비·레벨(사망 후 다시 시작하면 이것으로)
// 지역 의뢰: 지금 이야기 단계의 지역에서만. 이 구역에 놓을 대상 글자(2·3·4구역, 아직 안 끝낸 구역)
const questHere = () => STORY[stage].land === land;
// 성소 1~4층: 층마다 흔적 하나(TRACES, 글자는 단서와 같은 L)
const markLetter = () => (land === 'sanctum' ? (floor < FLOORS ? 'L' : undefined) : questHere() && questOn(stage, took) && markBit(floor) && !(marks & markBit(floor)) ? MARK_LETTER[STORY[stage].quest.kind] : undefined);
// 성물이 다 모였고 아직 기도하는 자를 쓰러뜨리지 않았다: 성소로 안내한다
// 이번 회차엔 기도하는 자와 끝났다: 쓰러뜨렸거나(목마) 손을 잡았다(빛 루트 — 그는 천막으로 갔다)
const prayerOver = () => prayerDone(relics) || prayerGone(route);
const sanctumNext = () => cycle > 0 && hasAllRelics(relics) && !prayerOver();
const goalLine = () => act3Land(land) ? (act3 === 1 ? (world.palanquin?.wait ? BOARD_GOAL : PARADE_GOAL) + (hands.length ? ` · 잡은 손 ${hands.length}` : '') : act3 === 2 ? `${FEAST_GOAL} ${talkedCount(world)}/${FEAST_TALK.length}` : world.flight?.phase === 'out' || world.flight?.phase === 'run' ? FLIGHT_GOAL : world.flight?.phase === 'duel' || world.flight?.phase === 'turn' ? GUARD_GOAL : world.flight?.phase === 'crown' || world.flight?.phase === 'king' ? KING_GOAL : act3Step(act3).goal) : hubOf(land) === 'tent' ? (act3 ? act3Step(act3).goal : act2Step(act2).goal) : sanctumNext() ? RELICS_GOAL : (cycle ? FREE_GOAL : STORY[stage].goal) + (!questOn(stage, took) ? '' : loop >= 2 ? ` · ${LOOP2_QUESTS[stage].name} ${marks === 7 ? 1 : 0}/1` : ` · ${STORY[stage].quest.name} ${markCount(marks)}/3`);
let world = makeFloor(floor, entry);
let lostGold: number | null = null; // 이번 죽음에서 잃은 금화(null = 아직 안 죽음)
let clearT = 0; // 보스를 쓰러뜨린 뒤 흐른 초. LOOT_TIME 전에는 결과 버튼이 없다(공격하던 연타가 버튼을 누르지 않게)
const LOOT_TIME = 2.5;
let shopping: Carry | null = null; // 계단을 내려가 상점을 보는 중(다음 층으로 가져갈 상태)
let stayed = false; // 상점에서 '이 층에 남기'를 골랐다: 계단에서 벗어났다가 다시 와야 상점이 열린다
const STAIRS_AWAY = 1.5; // 이만큼 멀어지면 벗어난 것(m). 계단 그림(3×3칸)의 바깥
let signs: Sign[] & { chests?: number } = []; // 이 구역의 출구 이름표
// 출구마다(같은 지역 칸끼리 묶어 가운데) "▶ 설원 3구역", 바깥 지역의 계단은 동굴 입구 "▼ 지하 3층"
// 출구 너머의 구역 번호: 같은 지역이면 다음 구역, 갈림길(초원 1구역)에서 새 지역으로 가면 그 지역의 1구역
const nextFloor = (to: Land) => loopFloor(loop, land, floor, to, isHub(to) ? 0 : to === land ? (land === 'warp' && floor >= 3 ? FLOORS : floor + 1) : 1); // 뒤틀린 차원은 3층 다음이 결전장. 2회차는 지름길(sim/loop2.ts)
const middle = (cells: { x: number; z: number }[]) => ({ x: cells.reduce((a, e) => a + e.x, 0) / cells.length + 0.5, z: cells.reduce((a, e) => a + e.z, 0) / cells.length + 0.5 });
// 대장장이를 처음 만났을 때(담금질이 무엇인지)
const SMITH_INTRO = [
  '원정대 대장장이일세. 이 땅 몬스터들 몸에서 보랏빛 광석이 나오는데, 그걸 가져오면 자네 장비를 두들겨서 더 단단하게 만들어 주지.',
  '한 번 두들길 때마다 별이 하나씩 붙네. 별이 셋, 다섯이 되면 장비가 깨어나 새 힘이 깃드는데, 셋 중에 마음에 드는 걸 고르면 되네.',
  '다섯째 별은 광석만으론 안 되고, 우두머리 놈들한테서 나오는 심장 조각이 하나 있어야 하네.',
  '그래, 이름이 뭐라고? …{name:이라고/라고}. 기억해 두지. 다음에 오면 바로 모루를 데워 두겠네.',
];
const CHEST_SIGN: Partial<Record<string, string>> = { elder: '순찰대장', merchant: '상인', asker: '주민', stash: '창고', smith: '대장장이', priest: '사제', sick: '앓는 주민', keg: '화약통', crystal: '보랏빛 결정', handle: '자칼 손잡이', wheel: '수문 핸들', pyre: '봉화', king: '국왕', guard: '근위대장', litter: '가마', blacksmith: '대장장이', bellringer: '종지기', herbalist: '약초방 주인', prayer: '기도하는 자', lamp: '꺼진 제단' };
// 머리 위 !: 순찰대장은 새 이야기가 있을 때, 의뢰인은 아직 안 맡긴 부탁이 있을 때
const alertOf = (kind?: string) => (kind === 'litter' ? !!world.palanquin?.wait : kind === 'king' ? act3 === 1 || (land === 'outskirts' && world.chests.some((c) => c.kind === 'king' && !c.open)) : (FEAST_TALK as readonly string[]).includes(kind ?? '') && act3 === 2 ? !world.chests.find((c) => c.kind === kind)?.wave : kind === 'elder' ? news : kind === 'priest' ? act2 < 2 : kind === 'prayer' ? !prayerMet : kind === 'smith' ? !smithMet && land === 'tent' : kind === 'asker' && !questOn(stage, took) && !(loop >= 2 && marks === 7));
const QUEST_CHESTS = ['clue', 'beacon', 'keeper', 'seal'];
const GONE = ['citizen', 'king', 'guard', 'blacksmith', 'bellringer', 'herbalist']; // 열림 = 흩어졌다(이름표를 뗀다)
function signsOf(w: World): Sign[] & { chests?: number } {
  const out: Sign[] & { chests?: number } = Object.assign([], { chests: w.chests.length });
  for (const to of ['field', 'snow', 'ruins', 'sanctum', 'tent', 'camp', 'lake', 'raid', 'mine', 'temple', 'warp', 'capital', 'outskirts'] as const) {
    const cells = w.exits.filter((e) => e.to === to);
    const mark = to === 'sanctum' || (to === 'temple' && land === 'temple') ? '▼' : '▶'; // 신전 봉인은 가운데에서 아래로
    if (cells.length) out.push({ ...middle(cells), text: isHub(to) || !LANDS[to].unit ? `${mark} ${LANDS[to].name}` : `${mark} ${LANDS[to].name} ${nextFloor(to)}${LANDS[to].unit}` });
    const shut = w.locked.filter((e) => e.to === to);
    if (shut.length && to !== 'sanctum') out.push({ ...middle(shut), text: `▶ ${LANDS[to].name} (길이 막혔다)` }); // 성소 입구 자리는 이름표 없이 땅만 갈라진다
  }
  for (const c of w.chests) {
    if (c.open && GONE.includes(c.kind ?? '')) continue; // 흩어진 왕도 사람들
    if (c.open && c.kind === 'lamp') continue; // 밝힌 제단은 이름표를 뗀다
    const text = QUEST_CHESTS.includes(c.kind ?? '') ? (c.open ? '' : land === 'sanctum' ? TRACES[floor - 1]?.name : loop >= 2 ? LOOP2_QUESTS[stage].sign : STORY[stage].quest.sign) : c.kind === 'keg' && c.open ? '' : land === 'capital' && c.kind === 'smith' ? (act3 >= 3 ? '부서진 대장간' : '성문 대장간') : CHEST_SIGN[c.kind ?? '']; // 터진 화약통은 이름표를 뗀다
    if (text) out.push({ x: c.x + 0.5, z: c.z + 0.5, text, alert: alertOf(c.kind) });
  }
  if (land !== 'dungeon' && land !== 'sanctum' && w.stairs) out.push({ x: w.stairs[0] + 0.5, z: w.stairs[1] + 0.5, text: `▼ ${LANDS.dungeon.name} ${nextFloor('dungeon')}${LANDS.dungeon.unit}` });
  return out;
}
// 수여식: 레터박스 + 국왕·근위대장 대사(어깨에 손 — 국왕의 손끝이 멈칫한다). 끝나는 것은 frame이 talking()으로 본다
function startCeremony() {
  ceremony = true;
  Object.assign(world.entities[0], { path: [], state: 'idle' });
  showTalks(CEREMONY);
}
const progress = () => ({ name, floor, ...entry, cycle, loop, stats, land, from, stage, marks, news, took, beat, marksBy: [...marksBy], relics, relicMiss: [...relicMiss], stash, act2, act3, hands: [...hands], heard: signal1, heard2: signal2, smith: smithMet, prayed: prayerMet, fieldSeed, card, route, plague, gifts, glow, ...(dropLeft().length > 0 && { drop: [...pendingDrop] }) }); // 저장할 진행

// 층마다 새 시드(sim 밖이라 Math.random 사용). 몬스터 세기·떨어지는 장비 상한은 이야기 깊이(5k + n)로 — 지역을 넘어 이어진다
function makeFloor(n: number, carry: Carry): World {
  const seed = Math.floor(Math.random() * 2 ** 31);
  const depth = depthOf(land, n);
  const fixed = land === 'field' && n === 1; // 초원 1구역: 맵은 늘 같은 시드·야영지 쪽(서)에서 들어온 모양
  if (fixed && !fieldSeed) fieldSeed = seed || 1;
  let map = makeMap(fixed ? fieldSeed : seed, n, land, fixed ? 'w' : from, [...openLands(stage, cycle), ...(hasAllRelics(relics) ? (['sanctum'] as const) : []), ...(act2 ? (['tent'] as const) : []), ...(act2 >= 3 ? (['raid'] as const) : []), ...(act2 >= 4 ? (['mine'] as const) : []), ...(act2 >= 5 ? (['temple'] as const) : []), ...(act2 >= 6 ? (['warp'] as const) : []), ...(act3 ? (['capital'] as const) : [])], markLetter());
  // 2회차 1막 보스 층의 구석: 뒤틀린 의뢰 물건
  const spots = loop >= 2 && n === FLOORS && runeRow(land) >= 0 ? corners(map) : [];
  if (spots[1] && questHere() && questOn(stage, took) && marks !== 7) map = putAt(map, spots[1], 'L');
  const w = createWorld(seed, land === 'tent' && prayerInTent(route, act3) ? withPrayer(map) : fixed && (came === 'snow' || came === 'ruins') ? arriveAt(map, came === 'snow' ? 'S' : 'R') : land === 'outskirts' && came === 'tent' ? arriveAt(map, 'x') : map, floorPower(depth) * loopPower(depth, loop), loopPower(depth, loop), LANDS[land].skins, depth > FLOORS);
  w.cls = carry.cls;
  w.stashLegends = stash.map(uniqueOf).filter((u) => u !== undefined); // 수집가의 왕관
  w.hitScale = hitScale(depth, loopCycle(depth, loop)); // 2막·2회차 이상: 몬스터 한 방을 기준 체력의 %로
  w.rest = land === 'field' || land === 'lake' || land === 'raid' || land === 'capital' || isHub(land); // 초원·호숫가·거점 모닥불에서 쉴 수 있다
  w.land = land;
  Object.assign(w, { route, gifts, plague, loop });
  if (route === 'light' && glow > 0) lit(w).gauge = glow; // loop: 시간 전설은 2회차부터
  w.potions = Math.min(carry.potions, potionMax(w, POTION.max)); // 빛 루트: 성수는 여덟까지
  w.gear = { ...carry.gear };
  w.mods = copyMods(carry.mods);
  w.gold = carry.gold;
  [w.ore, w.hearts] = [carry.ore, carry.hearts];
  w.ranks = { ...carry.ranks };
  w.points = carry.points;
  w.keys = { ...carry.keys };
  w.bag = [...carry.bag];
  w.runes = { ...carry.runes };
  w.autoEquip = carry.autoEquip;
  w.pity = carry.pity;
  w.maxTier = tierOf(depth);
  setLevel(w, carry.level, carry.xp);
  toughenBoss(w, bossScale(depth)); // 깊은 지역 보스는 그 구역 몬스터만큼 세다
  if (land === 'capital' && act3 <= 2) {
    addCrowd(w, hands, true); // 감염 전: 시민(손잡은 순서 그대로)·국왕·근위대장
    if (act3 === 1) startRide(w); // 퍼레이드: 가마를 타고 성문에서 국왕 앞까지
    if (act3 === 2) addHosts(w), Object.assign(w.entities[0], { x: PALANQUIN.alight[0], z: PALANQUIN.alight[1] }); // 잔치(밤): 대장장이·종지기·약초방 주인, 주인공은 광장(가마에서 내린 자리)에서
    Object.assign(w.siege!, { festive: true, night: act3 === 2 });
  }
  if (land === 'capital' && act3 >= ACT3_WAVE0 + 1) {
    w.siege!.night = true; // 감염 뒤: 그날 밤 그대로(웨이브가 이어지는 동안)
    for (const ch of w.chests) if (ch.kind === 'pyre') ch.open = true; // 봉화는 그 밤 내내 탄다
    if (act3 === ACT3_WAVE0 + 3) restoreFlight(w); // 도망 중에 다시 온 판: 행렬은 이미 다리를 건넜다(웨이브 3부터)
    if (act3 >= ACT3_WAVE0 + 4) restoreChase(w, act3 >= ACT3_WAVE0 + 5); // 다리는 끊겼고 남은 행렬은 성문 밖
  }
  if (land === 'outskirts' && act3 >= ACT3_WAVE0 + 4 && act3 < ACT3_WAVE0 + 6) startField(w, act3 >= ACT3_WAVE0 + 5); // 국왕을 쓰러뜨린 뒤엔 아무도 없다
  if (land === 'wreck' && act3 === ACT3_WAVE0 + 6) startWreck(w); // 무너진 천막: 좀비가 된 천막 사람들
  if (land === 'wreck' && act3 > ACT3_WAVE0 + 6) w.wreck = { phase: 'won', t: 0 }; // 이미 이겼다: 깨달음부터 // 성문 밖 들판: 남은 행렬
  // 보스 약화 의뢰: 끝낸 만큼 이 지역 보스가 약하다. 셋 다 끝냈으면 전설 확정
  if (questHere() && n === FLOORS && STORY[stage].quest.reward === 'weaken') {
    const k = markCount(marks);
    for (const e of w.entities) if (e.kind === 'boss') e.hp = e.maxHp = Math.round(e.maxHp * bossHpScale(k));
    w.sureLegend = k === 3;
  }
  w.relics = relics;
  if (loopBossBars(loop) > 1) for (const e of w.entities) if (e.kind === 'boss' && !e.skin?.startsWith('raid_')) [e.hp, e.maxHp, e.bars] = [e.hp * 3, e.maxHp * 3, 3]; // 2회차부터 던전·지역 보스 체력 세 줄
  // 성물: 그 회차에 그 지역 보스를 처음 깨는 판이면 굴린다(회차·지역·이름으로 정해져 다시 들어가도 같다)
  const k = runeRow(land);
  if (n === FLOORS && k >= 0 && afterClear(stage, cycle, land, beat).advanced && relicDue(relics, relicMiss, k, cycle, nameSalt(name))) w.relicDrop = k;
  // 기도하는 자: 고리가 깨진 창에만 맞으니 체력을 낮추고, 쓰러뜨리면 전설 확정. 처음(목마가 없다)이면 「금 간 빛 고리」·작은 목마 확정, 그 뒤엔 빛 고리가 낮은 확률로
  if (land === 'sanctum' && n === FLOORS) {
    for (const e of w.entities) if (e.kind === 'boss') e.hp = e.maxHp = Math.round(e.maxHp * SANCTUM.bossHp);
    w.sureLegend = true;
    w.horseDrop = !hasHorse(relics);
    w.haloDrop = w.horseDrop ? 1 : SANCTUM.haloAgain;
  }
  return w;
}

function enterFloor(n: number, carry: Carry) {
  const end = finResume(act3, land, routed(loop, route));
  if (!finale && ((end === 'wreck' && isHub(land)) || (end === 'realize' && land !== 'wreck'))) [land, n] = ['wreck', 1]; // 국왕 뒤 천막·야영지로 온 판·엔딩 도중 새로고침: 무너진 천막으로
  floor = n;
  lostGold = null;
  clearT = 0;
  stayed = false;
  entry = carryOf(carry);
  if (world?.route === 'plague') plague = world.blight?.king ? 0 : (world.plague ?? 0);
  if (!finale) saveRun(progress()); // 층에 들어갈 때마다 자동 저장(3막 엔딩 도중은 빼고)
  world = makeFloor(n, entry);
  spawnDrop();
  signs = signsOf(world);
  kegsBlown = 0;
  setWorld(world, themeOf(n, land));
  resetAutomap(world);
  commands.length = 0; // 이전 층에서 쌓인 명령을 새 층에 적용하지 않는다
  showFloor(n, land, goalLine());
  [risen, fell, stitchGuide, riftDone, riftTalk, demoT] = [false, false, false, false, false, -1];
  $('#stitch-rule').hidden = true;
  setStitchDemo(null);
  sound.setWind(0);
  intro = land === 'sanctum' && n === FLOORS && !prayerOver() ? 'wait' : null;
  stillSanctum = false;
  wIntro = land === 'warp' && n === FLOORS ? { t: 0, short: wardenMet || act2 >= 7, talked: false } : null;
  if (wIntro) wardenMet = true, bossCard('time_warden');
  const act2Boss = (land === 'lake' || land === 'raid' || land === 'mine' || land === 'temple') && n === FLOORS ? world.entities.find((e) => e.kind === 'boss' && e.skin) : undefined;
  bIntro = act2Boss ? { t: 0, boss: act2Boss } : null;
  (forgeCut = null), setForgeCut(null);
  if (act2Boss?.skin === 'plague_ferryman') readyFerryman(world, act2Boss); // 나루 끝('M')에서 생겨 첫 틱에 배로 옮겨지는데, 연출 동안은 sim이 서 있으니 배·바퀴를 미리 띄운다(배 없이 물 위에 서 있지 않게)
  if (act2Boss) bossCard(act2Boss.skin!);
  setWarpFrozen(false), setWardenHold(false), setIntroGhost(null), $('#boss-title').classList.remove('on');
  outro = null;
  setOutro(null);
  setShrineLight(null);
  setHoldHalo(world.horseDrop); // 처음 쓰러뜨리는 판: 빛 고리는 마녀 앞에서 떨어질 때 나타난다
  if (land === 'sanctum' && n === FLOORS && prayerGone(route) && !finale) emptySanctum(); // 3막 엔딩(짊어진다)은 아직 쓰러진 모습으로 — 루트 엔딩은 다음 설계
  else if (land === 'sanctum' && n === FLOORS && prayerDone(relics)) fallenSanctum();
  riftCine = riftCall = false;
  riftAuto = null;
  clearRiftFx();
  setRiftWind(1);
  clearRedeemed();
  redeem = null;
  letterbox(false);
  setGaze(null);
  setOverview(null);
  if (riftEnd || renderer.domElement.style.filter.startsWith('brightness(1.45')) Object.assign(renderer.domElement.style, { transition: '', filter: '' }); // 2막 엔딩 뒤풀이의 밝기를 걷는다
  riftEnd = null;
  sound.playMusic(bossCue(world, true) ? '' : sound.musicFor(n)); // 결전 보스가 있으면 레터박스 연출이 끝날 때까지 고요하게(곡은 bossMusic)
  bossTune = null;
  questText = '';
  if (land === 'capital' && (act3 <= ACT3_WAVE0 + 1 || act3 === ACT3_WAVE0 + 3)) say(act3 === 1 ? GATE_ARRIVE : act3 === 2 ? FEAST_ARRIVE : act3 === ACT3_WAVE0 + 3 ? BRIDGE_ARRIVE : ARRIVE);
  if (land === 'outskirts' && act3 === ACT3_WAVE0 + 4) hint(FIELD_ARRIVE);
  if (land === 'capital' && act3 >= ACT3_WAVE0 + 4 && act3 <= ACT3_WAVE0 + 5) say(PREP_HINT); // 국왕에게 가기 전 채비 // 성문 앞에서 띄운 한 줄이 아직 떠 있어도 덮는다
  [flightSeen, ambushSeen, kingHeard] = [null, 0, 0];
  if (land === 'wreck' && act3 === ACT3_WAVE0 + 6) hint(WRECK_ARRIVE);
  handHint = ceremony = alighted = infectSaid = false;
  smithSeen = 0;
  smithSaid.clear();
  kingTalked = kingReady = false;
  mono = null;
  midnight = -1;
}

// 거점으로(죽었을 때·보스를 깼을 때): 그 땅의 거점(hubOf). fresh = 순찰대장에게 새 이야기가 생겼다(바로 말을 걸지 않고 머리 위 !, 누르면 한다)
function toCamp(carry: Carry, fresh = false) {
  [land, from] = [hubOf(land), 'w'];
  if (fresh) news = true;
  enterFloor(isHub(land) ? 0 : 1, carry); // 왕도는 거점이 아니라 1(저장 검사: 거점 밖은 1층부터)
}

// 출구·계단에 들어서면: 야영지 출구는 바로 초원 1구역, 그 밖은 떠돌이 상인을 거쳐 다음 구역
function leave() {
  const ex = exitAt(world);
  const to: Land = ex ? ex.to : land === 'sanctum' ? 'sanctum' : 'dungeon'; // 계단: 성소에선 다음 층
  next = { land: to, from: ex ? opposite[sideOf(world, ex)] : 'w', floor: nextFloor(to) };
  came = land;
  // 2회차부터: 다른 지역으로 가면 그 지역이 지금 의뢰 지역(하던 지역의 진행은 따로 둔다)
  const k = runeRow(to);
  if (cycle && k >= 0 && k !== stage) {
    marksBy[stage] = marks;
    [stage, marks, took] = [k, marksBy[k], true];
  }
  if (loop >= 2 && land === 'mine' && to === 'mine' && next.floor === FLOORS && !signal1) return void lateSignal(); // 신호 1은 2회차엔 한발 늦는다
  if (!isHub(land) && !isHub(to) && !(act3Land(land) && act3Land(to))) return openShop(false); // 왕도 ↔ 성문 밖 들판은 쫓아가는 길이라 상인 없이 // 거점에서 나갈 때·거점으로 걸어 돌아갈 때(초원 1구역 → 야영지)는 상점 없이 바로
  if (to === 'tent' && captainLine?.includes(ACT2_OPEN)) [news, captainLine] = [false, null]; // 원정길 이야기를 안 듣고 왔어도 길은 찾았다(천막에서 "북쪽 길로" 소리를 하지 않게)
  const go = () => {
    ({ land, from } = next);
    enterFloor(next.floor, carryOf(world));
  };
  if (to === 'tent' && act3 === ACT3_WAVE0 + 6 && !routed(loop, route)) return void epilogue(go, [], false); // 국왕 뒤 천막으로: 어두워졌다 밝아지며 무너진 천막
  if (to === 'tent' && act2 === 1 && card < 2) return void ((card = 2), epilogue(go, [ACT2_TITLE], false)); // 원정길 첫 천막: 검은 화면에 「2막 짊어지는 자」
  go();
}

// 주민(배경)이 하는 말: 누를 때마다 다음 줄
// 성물이 둘 이상이면 땅 밑 기도 소리 한 줄이 섞인다
const VILLAGER = ['불 곁을 떠나지 마세요. 해가 지면 초원도 위험해요.', '정찰병은 아직 소식이 없대요.', '할머니가 그러는데, 초원 밑에 옛 왕국이 잠들어 있대요. 다 옛날이야기지만요.', '순찰대장님이 요즘 잠을 못 주무세요.', '상인한테 물약은 넉넉히 사 두세요.', '{name}님 이야기가 야영지에 자자해요. 다들 든든하대요.'];
const MURMUR = '요즘 밤마다 땅 밑에서 웅얼거리는 소리가 나요. 꼭 누가 기도하는 것 같아요.';
const chat = () => { const lines = relicCount(relics) >= 2 ? [...VILLAGER, MURMUR] : VILLAGER; return lines[chatter++ % lines.length]; };
let chatter = 0;
let questText = ''; // 왕도: 임무 줄에 쓴 글(바뀔 때만 다시 쓴다)
let kegsBlown = 0; // 이 맵에서 터진 화약통 수(이름표를 다시 달 때)
let kegHint = false;
let crystalHint = false; // 광산: 결정 안내 한 줄을 보였다(판마다 한 번)
let warpVer = -1; // 뒤틀린 차원: 이름표를 단 때의 발판·문 상태
let echoHint = false; // 뒤틀린 차원: 메아리 안내 한 줄을 보였다(판마다 한 번)
let handleHint = false; // 신전: 손잡이 안내 한 줄을 보였다(판마다 한 번)
let templeTurns = -1; // 신전 고리 방향의 합(바뀌면 손잡이 이름표를 옮긴다)
let chiefHint = -Infinity; // 우두머리·감독관 안내를 마지막으로 보인 때(초) — 막힐 때마다 HINT_AGAIN초 간격으로 다시 // 화약통 안내 한 줄을 보였다(판마다 한 번)
const HINT_AGAIN = 20;

// NPC·단서를 누르면(sim이 w.talk를 남긴다)
function talkTo(t: NonNullable<World['talk']>) {
  if (t === 'merchant') return openShop(true);
  if (t === 'stash') return (stashOpen = true), renderBag();
  if (t === 'smith') {
    if (smithMet || land !== 'tent') return openForge(); // 왕도 성문 앞 부서진 대장간: 대장장이는 없고 모루만 남았다 — 바로 대장장이 창
    smithMet = true; // 처음 말을 걸면 담금질 이야기부터. 다음부터는 바로 대장장이 창
    signs = signsOf(world);
    saveRun(progress());
    return showTalks(SMITH_INTRO.map((l): [string, string] => ['대장장이', l]));
  }
  if (t === 'villager') return say(chat());
  if (t === 'citizen') {
    hands = handsOf(world); // 처음 잡았으면 금화(sim parade.ts holdHand)
    questText = '';
    saveRun(progress());
    return say(CHEERS[(hands.length + chatter++) % CHEERS.length]);
  }
  if (t === 'litter') {
    board(world); // 가마에 오른다: 행진이 시작된다
    questText = '';
    return say(PARADE_ARRIVE);
  }
  if (t === 'king' && land === 'outskirts') return void ((kingTalked = true), showTalks(KING_TALK)); // 멈춰 선 국왕: 몇 마디 뒤 변한다(frame이 turnKing)
  if (t === 'king') return act3 === 1 ? startCeremony() : showTalk('국왕', KING_AGAIN);
  if (t === 'guard' || t === 'blacksmith' || t === 'bellringer' || t === 'herbalist') {
    if (act3 !== 2) return showTalk('근위대장', GUARD_LINE);
    // 잔치: 넷과 이야기한다(대장장이는 칼을 갈아 주고, 약초방 주인은 물약을 채워 준다). 넷 다 나누면 자정 종(frame의 midnight)
    const ch = world.chests.find((c) => c.kind === t)!;
    const first = !ch.wave;
    ch.wave = 1;
    if (t === 'blacksmith') world.buff = { kind: 'sharp', t: SHARPEN_TIME }; // HUD가 '벼린 칼 — …' 한 줄을 띄운다
    if (t === 'herbalist') world.potions = Math.max(world.potions, potionMax(world, POTION.max));
    showTalks(t === 'blacksmith' ? SMITH_FEAST : t === 'herbalist' ? HERB_FEAST : t === 'bellringer' ? BELL_FEAST : GUARD_FEAST);
    [signs, questText] = [signsOf(world), ''];
    if (first && talkedCount(world) === FEAST_TALK.length) midnight = 0;
    return;
  }
  if (t === 'pyre') return say(act3 <= 2 ? PYRE_FESTIVE : PYRE_LIT);
  if (t === 'clue' && land === 'sanctum' && TRACES[floor - 1]) {
    signs = signsOf(world); // 읽은 흔적은 이름표를 뗀다
    return showTalk(TRACES[floor - 1].name, TRACES[floor - 1].text);
  }
  if (t === 'asker') return askerTalk();
  if (t === 'well') return say(world.sluice?.wells.some((w) => w.dirty) ? WELL.dirty : WELL.clean);
  if (t === 'sick') return showTalk('앓는 주민', world.sluice?.purified ? SICK.well : SICK.ill);
  if (t === 'prayer') {
    if (prayerMet) return showTalk('기도하는 자', PRAYER_IDLE[prayerTalks++ % PRAYER_IDLE.length]);
    prayerMet = true;
    showTalks(PRAYER_FIRST.map((l): [string, string] => ['기도하는 자', l]));
    return changed();
  }
  if (t === 'priest') {
    if (act2 >= 2) return showTalk('사제', PRIEST_AGAIN);
    act2 = 2;
    showTalks(PRIEST.map((t): [string, string] => ['사제', t]));
    return changed();
  }
  if (t === 'elder') {
    if (!news) return showTalk('순찰대장', land === 'tent' ? (act3 ? act3Step(act3).again : act2Step(act2).again) : sanctumNext() ? RELICS_AGAIN : cycle ? FREE_AGAIN : STORY[stage].again);
    news = false;
    const line = stage === 0 && cycle === 1 && hasAllRelics(relics) && !prayerOver() ? RELICS_READY : captainNews(stage, cycle); // 1회차를 막 끝냈다: 성소가 열렸다
    showTalks((captainLine ?? [line]).map((t): [string, string] => ['순찰대장', t]));
    captainLine = null;
    return changed();
  }
  // 흔적의 글은 의뢰 대상을 끝낼 때(markDone) 나온다
}

// 의뢰인 주민: 부탁이 있는 의뢰면 맡기고(들으면 수락), 맡긴 뒤엔 진행을, 끝났거나 부탁이 없으면 잡담
function askerTalk() {
  const q = STORY[stage].quest;
  if (!q.ask || markCount(marks) === 3) return say(chat());
  const q2 = loop >= 2 ? LOOP2_QUESTS[stage] : null; // 2회차: 시간이 돌며 뒤틀린 부탁
  if (took) return showTalk('주민', q2 ? `${q2.name} — {name}님, 잘 부탁해요.` : `${q.name} ${markCount(marks)}/3 — {name}님, 잘 부탁해요.`);
  took = true;
  showTalk('주민', q2?.ask ?? q.ask);
  changed();
}

// 야영지·의뢰 상태가 바뀌었다: 이름표(!)·임무 줄을 다시 그리고 바로 저장
function changed() {
  signs = signsOf(world);
  saveRun(progress());
  showFloor(floor, land, goalLine());
}

// 의뢰 대상 하나를 끝냈다: 진행을 켜고 이야기 조각(찾은 순서), 셋째면 스킬 포인트. 바로 저장(죽어도 남는다)
// 성물을 주웠다(바닥에서든 보스를 깨고 야영지로 가며 챙겼든)
function gotRelic(k: number) {
  world.relicGot = -1;
  if (k === HEART) return; // 옛 역병 루트의 검은 심장(2026-12-07에 뺐다 — 이제 2막 보스가 검은 스킬을 준다)
  if ((relics >> k) & 1) return;
  relics |= 1 << k;
  world.relics = relics;
  say(`${RELICS[k]}${(RELICS[k].charCodeAt(RELICS[k].length - 1) - 0xac00) % 28 ? '을' : '를'} 얻었다`); // 무엇에 쓰는지·몇 개인지는 말하지 않는다(초원 땅이 갈라지는 걸 보고 눈치채게)
  saveRun(progress());
}
function markDone() {
  if (loop >= 2) return markDone2();
  const bit = markBit(floor);
  if (!questHere() || !bit || marks & bit) return;
  const q = STORY[stage].quest;
  const piece = q.marks[markCount(marks)];
  marks |= bit;
  const n = markCount(marks);
  const boss = bossName(LANDS[land].skins);
  // 보상: 금화 의뢰는 조각마다 금화, 약화 의뢰는 보스 체력(makeFloor). 셋째면 스킬 포인트(약화 의뢰는 전설 확정까지). 죽어도 남게 entry에도
  const gold = q.reward === 'gold' ? markGold(land, floor) : 0;
  world.gold += gold;
  entry.gold += gold;
  let note = `(${q.name} ${n}/3 — ${gold ? `금화 +${gold}` : `${boss}의 힘이 줄었다`})`;
  if (n === 3) {
    world.points++;
    entry.points++;
    note = `(${q.name} 완료 — ${gold ? `금화 +${gold}, 스킬 포인트 +1` : `스킬 포인트 +1, ${boss}의 전설 장비 확정`})`;
  }
  showTalk(piece.name, `${piece.text}\n\n${note}`);
  changed(); // 끝낸 대상의 이름표를 지운다
}

// 2회차 의뢰: 보스 층 물건 하나로 끝난다(marks = 7). 보상은 1회차 셋을 다 끝낸 것과 같다: 금화 의뢰는 금화 셋 몫·스킬 포인트, 약화 의뢰는 스킬 포인트·이 보스 전설 확정
function markDone2() {
  if (!questHere() || marks === 7) return;
  const [q, q2] = [STORY[stage].quest, LOOP2_QUESTS[stage]];
  marks = 7;
  const gold = q.reward === 'gold' ? 3 * markGold(land, floor) : 0;
  world.gold += gold;
  entry.gold += gold;
  world.points++;
  entry.points++;
  if (!gold) world.sureLegend = true;
  showTalk(q2.sign, `${q2.text}

(${q2.name} 완료 — ${gold ? `금화 +${gold}, ` : ''}스킬 포인트 +1${gold ? '' : `, ${bossName(LANDS[land].skins)}의 전설 장비 확정`})`);
  changed();
}

// 상점: 구역 사이의 떠돌이 상인(떠나면 산 것을 가지고 next로) 또는 야영지 상인(camp, 닫으면 그대로 야영지)
function openShop(camp: boolean) {
  shopping = carryOf(world);
  const coin = () => sound.play([{ name: 'gold', x: world.entities[0].x, z: world.entities[0].z }], world.entities[0].x, world.entities[0].z);
  const render = () =>
    showShop(
      shopping!,
      (item) => {
        const after = buy(shopping!, item);
        if (after === shopping) return;
        shopping = after;
        coin();
        render();
      },
      (i) => {
        shopping = sell(shopping!, i);
        coin();
        render();
      },
      () => {
        const c = shopping!;
        shopping = null;
        ({ land, from } = next);
        enterFloor(next.floor, c);
      },
      () => {
        // 남기: 사고판 것은 그대로 가지고 이 층에서 계속한다
        const c = shopping!;
        shopping = null;
        stayed = true;
        Object.assign(world, { potions: c.potions, gear: { ...c.gear }, gold: c.gold, bag: [...c.bag], runes: { ...c.runes }, toStairs: false });
      },
      `${LANDS[next.land].name} ${next.floor}${LANDS[next.land].unit}`,
      camp,
      (it) => gearDiff(world, it),
    );
  render();
}

function begin(n: number, carry: Carry) {
  choosing = false;
  showTitle(false);
  enterFloor(n, carry);
}

// 죽으면 야영지로: 그 구역에 들어올 때의 물약·장비로(금화는 절반). 지역 진행은 기억하지 않는다
function restart() {
  if (outcome(world) !== 'dead') return;
  stats.deaths++;
  toCamp(entry);
}

// 보스를 잡은 뒤 야영지로: 지금 이야기 단계의 보스면 다음 단계(마지막이면 회차 + 1), 순찰대장이 다음 이야기를 한다
function backToCamp() {
  if (outcome(world) !== 'clear' || clearT < LOOT_TIME || ending || soaking || stitchState(world)) return; // 틈을 꿰매면 후일담이 천막으로 데려간다
  if (riftWaits()) return void (riftCall = true);
  if (land !== 'sanctum' || !world.horseDrop) return goCamp();
  // 처음 쓰러뜨린 판: 줍지 않은 고유 장비는 가방(자리가 없으면 창고)에 넣고, 어두워진 뒤 야영지로 → 후일담·크레딧
  for (const it of world.items) {
    if (!it.affixes || !uniqueOf({ affixes: it.affixes })) continue;
    const g = { kind: it.kind as Slot, tier: it.tier, affixes: it.affixes };
    const [box, at] = bagSpot(world.bag, g) ? [world.bag, bagSpot(world.bag, g)!] : [stash, bagSpot(stash, g, STASH)];
    if (at) box.push({ ...g, x: at[0], y: at[1] });
  }
  if (loop >= 2) return void plagueSoak(); // 2회차(손을 뿌리치고 그를 쓰러뜨렸다): 후일담·크레딧 없이
  void epilogue(goCamp);
}
// 2회차 성소 5층: 성소 사방에서 역병의 기운이 몰려와 주인공에게 스며든다 → 화면이 어두워지며 1막이 끝나고 → 곧바로 야영지(후일담·크레딧 없음, 사용자 2026-12-12)
async function plagueSoak() {
  soaking = true;
  const hero = world.entities[0];
  Object.assign(hero, { path: [], state: 'idle' });
  setGaze({ x: hero.x, z: hero.z });
  const [cx, cz] = ARENA.center;
  const from = Array.from({ length: 8 }, (_, i) => ({ x: cx + 0.5 + Math.cos((i * Math.PI) / 4) * (ARENA.r - 1.5), z: cz + 0.5 + Math.sin((i * Math.PI) / 4) * (ARENA.r - 1.5) }));
  startSoak(from, () => world.entities[0]);
  sound.synth('inhale');
  await until(() => !soaking, 10);
  endSoak();
  soaking = false;
  sound.synth('drum');
  await epilogue(() => (setGaze(null), goCamp()), [], false);
}

// 엔딩 2: 화면이 어두워지면 go(야영지로) → 후일담 한 줄씩 → 크레딧이 올라간다(아무 키나 누르면 건너뜀) → 밝아진다
// 새 게임 머리말도 이것으로(credits = false: 크레딧 없이 바로 밝아진다)
async function epilogue(go: () => void, lines: string[] = EPILOGUE, credits = true, keep = false, onLine?: (i: number) => void) {
  const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
  const [box, line, roll] = [$('#ending'), $('#ending-line'), $('#ending-roll')];
  ending = true;
  box.classList.add('on');
  await wait(1.2);
  go();
  for (const [i, text] of lines.entries()) {
    line.textContent = text;
    line.classList.add('show');
    onLine?.(i);
    await wait(Math.max(2.4, text.length * 0.08)); // 긴 장은 오래(후일담 한 줄은 2.4초 그대로)
    line.classList.remove('show');
    await wait(0.9);
  }
  if (keep) return; // 검은 화면 그대로(3막 엔딩: 막 제목·패트롤이 이어받는다)
  if (!credits) return void (box.classList.remove('on'), await wait(1), (ending = false));
  roll.innerHTML = `<h2>The Prayer</h2>${[...$('#credits').querySelectorAll('p')].map((p) => p.outerHTML).join('')}`;
  roll.classList.add('go');
  await Promise.race([
    new Promise((r) => roll.addEventListener('animationend', r, { once: true })),
    new Promise((r) => addEventListener('keydown', r, { once: true })),
    new Promise((r) => box.addEventListener('pointerdown', r, { once: true })),
  ]);
  box.classList.remove('on');
  await wait(1);
  roll.classList.remove('go');
  ending = false;
}

// 타임패트롤 신호: 주인공 곁에 형상을 세우고 대화(창이 닫히면 형상도 끊긴다)
// 닫히는 순간 화면이 하얗게 번쩍
function flashScreen() {
  const c = renderer.domElement;
  c.style.transition = 'none';
  c.style.filter = 'brightness(3)';
  requestAnimationFrame(() => ((c.style.transition = 'filter 0.5s ease-out'), (c.style.filter = '')));
}
// 연출 동안 카메라: 틈 쪽
const riftGaze = () => setGaze({ x: STITCH.center + (world.entities[0].x - STITCH.center) * 0.08, z: STITCH.center + (world.entities[0].z - STITCH.center) * 0.08 }); // 틈 가까이(틈이 화면 가운데 위로 솟는다)
function patrolTalk(lines: string[]) {
  patrolOn = true;
  setPatrol({ x: world.entities[0].x + 1.3, z: world.entities[0].z - 1.3 });
  showTalks(lines.map((l): [string, string] => ['???', l]));
}

// 2회차 광산: 주인공이 5층 계단으로 사라진 뒤 카메라는 입구에 남고, 패트롤이 1회차처럼 나타나 말을 걸다가 아무도 없는 걸 안다 → 사라진다 → 다음 층으로
async function lateSignal() {
  const h = world.entities[0];
  [signal1, patrolLate] = [true, true];
  Object.assign(h, { path: [], state: 'idle' });
  veiled.add(h.id);
  setGaze({ x: h.x, z: h.z });
  await sleep(0.8);
  setPatrol({ x: h.x + 1.3, z: h.z - 1.3 });
  await sleep(1.2);
  await talkThrough(PATROL1_LATE.map((l): [string, string] => ['???', l]));
  vanishPatrol();
  await until(patrolGone, 4);
  await sleep(0.4);
  patrolLate = false;
  veiled.delete(h.id);
  setGaze(null);
  openShop(false);
}

function goCamp() {
  for (const it of world.items) if (it.kind === 'rune') world.runes[it.rune!] = (world.runes[it.rune!] ?? 0) + 1; // 보스 자리에 남은 룬은 챙겨 간다
  for (const it of world.items) if (it.kind === 'relic') gotRelic(it.relic!); // 줍지 않은 성물도
  const k = runeRow(land);
  const was = cycle;
  const after = afterClear(stage, cycle, land, beat);
  ({ stage, cycle, beat } = after);
  if (after.advanced) relicMiss = missAfter(relicMiss, k, !!((relics >> k) & 1)); // 회차 첫 처치에 성물이 안 나왔으면 놓친 횟수 +1
  if (after.advanced) {
    [marks, took] = [0, cycle > 0];
    marksBy[stage] = 0;
  }
  if (land === 'sanctum' && !stillSanctum) [news, captainLine] = [true, [route === 'light' ? SANCTUM_LIGHT : SANCTUM_DONE, ...(world.horseDrop && !act2 ? [ACT2_OPEN] : [])]]; // 빛 루트: 싸우지 않고 손을 잡고 돌아왔다
  if (land === 'lake') [act2, news, captainLine] = [Math.max(act2, 3), true, [LAKE_DONE]];
  if (land === 'raid') [act2, news, captainLine] = [Math.max(act2, 4), true, [RAID_DONE]];
  if (land === 'temple') [act2, news, captainLine] = [Math.max(act2, 6), true, [templeDone(loop)]]; // 문지기 사제: 틈 너머 이야기
  if (land === 'warp' && act2 >= 7 && stitchState(world)) [act3, news, captainLine] = [Math.max(act3, 1), true, act3 ? [WARP_DONE] : [WARP_DONE, INVITE]]; // 틈을 꿰맸다: 처음이면 국왕의 초대장(3막)
  if (land === 'mine') [act2, news, captainLine] = [Math.max(act2, 5), true, [MINE_DONE]]; // 광산 감독관: 다음 곳(신전) 이야기 // 약탈자 우두머리: 다음 곳(광산) 이야기 // 뱃사공: 원정대 천막의 순찰대장이 다음 길 이야기
  if (land === 'sanctum' && world.horseDrop) act2 = Math.max(act2, 1); // 처음 쓰러뜨렸다: 2막이 열린다(야영지 북쪽 원정길)
  toCamp(carryOf(world), after.advanced && (!was || after.newCycle)); // 1막을 깬 뒤엔 순찰대장이 새로 말하지 않는다
}

// 보관함 창. 게임이 멈춘 동안 바로 고치고 다시 그린다
function renderBag() {
  showBag(world, {
    equip: (i) => {
      const ok = equipFromBag(world, i);
      renderBag();
      return ok;
    },
    move: (i, x, y) => {
      moveInBag(world, i, x, y);
      renderBag();
    },
    discard: (i) => {
      discardFromBag(world, i);
      renderBag();
    },
    socket: (t, r) => {
      const ok = socketRune(world, t, r);
      if (ok) renderBag();
      return ok;
    },
    unsocket: (t, k) => {
      unsocketRune(world, t, k);
      renderBag();
    },
    auto: (on) => {
      // 설정은 진행이 아니므로 바로 저장한다(사망·새로고침에도 유지)
      world.autoEquip = entry.autoEquip = on;
      saveRun(progress());
    },
  }, stashOpen ? {
    items: stash,
    // 보관함 ↔ 창고. 야영지(죽지 않는 곳)라 지금 상태를 입구 기록으로 삼아 함께 저장한다(새로고침으로 장비가 둘이 되지 않게)
    move: (a, i, b, at) => {
      const ok = moveGear(a === 'bag' ? world.bag : stash, i, b === 'bag' ? world.bag : stash, b === 'bag' ? BAG : STASH, at);
      if (ok) {
        entry = carryOf(world);
        saveRun(progress());
      }
      renderBag();
      return ok;
    },
  } : undefined);
}

// 보관함·스킬 창을 열 수 있나: 죽은 때만 빼고(보스를 깬 뒤에도 가방을 비워 전리품을 줍고, 포인트를 쓴다)
const canOpen = () => !choosing && !finale && !shopping && outcome(world) !== 'dead' && !document.querySelector('dialog[open]');

// 대장장이 창. 천막(죽지 않는 곳)이라 창고처럼 지금 상태를 입구 기록으로 삼아 바로 저장한다
function openForge() {
  const done = (ok: boolean) => {
    if (ok) {
      entry = carryOf(world);
      saveRun(progress());
      sound.play([{ name: 'anvil', x: world.entities[0].x, z: world.entities[0].z }], world.entities[0].x, world.entities[0].z);
    }
    openForge();
  };
  showForge(world, { temper: (t) => done(temper(world, t)), awaken: (t, k) => done(awaken(world, t, k)) });
}

function openBag() {
  if (canOpen()) renderBag();
}

// 스킬 트리 창. 창이 열린 동안 sim이 멈추므로 배우기·끼우기·되돌리기를 바로 하고 다시 그린다(보관함과 같다)
function renderTree() {
  showTree(world, {
    learn: (id) => (learnNow(world, id), renderTree()),
    bind: (key, id) => (bind(world, key, id), renderTree()),
    respec: () => (respec(world), renderTree()),
  });
}
function openTree() {
  if (tree.open) return tree.close();
  if (canOpen()) renderTree();
}

const drink = () => commands.push({ type: 'drink' });
const skill = () => commands.push({ type: 'skill' }); // 버튼: 자동 조준
const dash = (aimed: boolean) => commands.push({ type: 'dash', ...((aimed && aim()) || {}) }); // 키보드는 커서 방향, 버튼은 자동
const shout = () => commands.push({ type: 'shout' });
const throwAxe = (aimed: boolean) => commands.push({ type: 'throw', ...((aimed && aim()) || {}) });
// 구르기·순간이동: 키보드·버튼 모두 캐릭터가 바라보는 방향으로(먼 점을 주면 순간이동도 끝까지 간다)
const roll = () => {
  const h = world.entities[0];
  if (ROLL.on) commands.push({ type: 'roll', x: h.x + Math.sin(h.facing) * 50, z: h.z + Math.cos(h.facing) * 50 });
};
// 칸에 끼운 스킬의 단계를 올린다(버튼의 [+]·Shift+키)
const learn = (key: SkillName) => {
  const id = world.keys[key];
  if (id) commands.push({ type: 'learn', skill: id });
};
const CMD_SKILL: Record<Exclude<AimCmd, 'roll'>, SkillName> = { skill: 'cleave', dash: 'dash', shout: 'shout', throw: 'throw', fifth: 'fifth' };
// 칸에서 실제로 나가는 스킬: 검은 기사면 검은 판, 1(역병 루트의 물약 칸)은 역병의 왕/군주 — world.keys에는 없다
const slotId = (cmd: Exclude<AimCmd, 'roll'>) => (CMD_SKILL[cmd] === 'fifth' ? (world.route === 'plague' ? fifthSkill(world) : null) : kingSlot(world, CMD_SKILL[cmd]));
// 빈 칸을 누르면: 포인트가 있으면 스킬 창, 없으면 알림. 1 칸은 배우는 칸이 아니라 스킬 창을 열지 않는다(변신 중 2막 엔딩 전에만 빈다)
const emptyKey = (key: SkillName) => (key === 'fifth' ? say('「역병의 군주」는 2막 엔딩을 지나면 깨어난다') : world.points ? openTree() : sayLocked(key));
// 스킬 버튼: 끼운 스킬은 쓰고, 빈 칸이면 emptyKey
// 칸의 스킬을 쓸 기력·마나가 모자라면 알리고 true(조준도 시작하지 않는다)
const short = (cmd: Exclude<AimCmd, 'roll'>) => {
  const id = slotId(cmd);
  if (id === 'plagueKing' && (world.plague ?? 0) < PLAGUE_MAX) return say(`역병 게이지가 아직 덜 찼다 — ${Math.floor(world.plague ?? 0)}/${PLAGUE_MAX}`), true;
  if (!id || canAfford(world, id)) return false;
  sayShort(world, id);
  return true;
};
const tap = (cmd: Exclude<AimCmd, 'roll'>, use: () => void) => () => {
  if (!slotId(cmd)) emptyKey(CMD_SKILL[cmd]);
  else if (!short(cmd)) use();
};
// 스킬 조준(롤의 일반 시전): 날아가는 스킬은 직선, 지점에 떨어지는 스킬은 원. 표에 없는 스킬은 누르면 바로 쓴다
type AimShape = { kind: 'line'; len: number; width: number } | { kind: 'circle'; range: number; r: number };
const ARROW = (): AimShape => ({ kind: 'line', len: PIERCE.flight, width: PIERCE.hit * 2 });
const AXE_LINE = (): AimShape => ({ kind: 'line', len: AXE.flight, width: AXE.hit * 2 });
const AIM: Partial<Record<SkillId, (w: World) => AimShape>> = {
  dash: (w) => ({ kind: 'line', len: dashStat(w).dist, width: DASH.hit * 2 }),
  graze: () => ({ kind: 'line', len: GRAZE.dist, width: GRAZE.near * 2 }),
  resolve: (w) => ({ kind: 'circle', range: RESOLVE.range, r: resolveStat(w).r }),
  throw: AXE_LINE,
  bounce: AXE_LINE,
  fireball: () => ({ kind: 'line', len: FIREBALL.flight, width: FIREBALL.hit * 2 }),
  firefield: (w) => ({ kind: 'circle', range: FIREFIELD.range, r: firefieldStat(w).len / 2 }), // ponytail: 불벽은 가로 선이지만 원(지름 = 벽 길이)으로 보여 준다. 선 모양이 필요하면 AimShape에 wall을 더한다
  comet: (w) => ({ kind: 'circle', range: COMET.range, r: cometStat(w).radius }),
  lightning: (w) => ({ kind: 'circle', range: BOLT.range, r: boltStat(w).radius }),
  chain: (w) => ({ kind: 'circle', range: BOLT.range, r: chainStat(w).radius }),
  pierce: ARROW,
  spread: ARROW,
  grapple: ARROW, // 갈고리 화살: 쏘는 쪽 직선
  spear: ARROW,
  rain: (w) => ({ kind: 'circle', range: RAIN.range, r: rainStat(w).radius }),
  fireRain: (w) => ({ kind: 'circle', range: RAIN.range, r: fireRainStat(w).radius }),
  curse: (w) => ({ kind: 'circle', range: CURSE.range, r: curseStat(w).radius }),
  plague: (w) => ({ kind: 'circle', range: PLAGUE.range, r: plagueStat(w).radius }),
  corpseBlast: () => ({ kind: 'circle', range: CORPSE.range, r: CORPSE.radius }),
  prison: (w) => ({ kind: 'circle', range: PRISON.range, r: prisonStat(w).radius }),
  rockSpike: (w) => ({ kind: 'circle', range: EARTH.spike.range, r: rockSpikeStat(w).r }),
  spikeLine: (w) => ({ kind: 'line', len: spikeLineStat(w).len, width: EARTH.hitR * 2 }),
  worm: () => ({ kind: 'circle', range: EARTH.worm.range, r: 1 }), // 조준점에서 가장 가까운 적을 쫓는다
};
// 칸에 끼운 스킬의 조준 모양(표에 없으면 null = 누르면 바로 쓴다)
function aimShape(cmd: AimCmd): AimShape | null {
  const id = cmd !== 'roll' && slotId(cmd);
  return (id && AIM[id]?.(world)) || null;
}
// 터치로 버튼을 끌어 조준할 때의 궤적: 키보드 조준 스킬 + 방향이 있는 구르기·순간이동·기사 가르기(키보드로는 바로 쓴다)
function dragShape(cmd: AimCmd): AimShape | null {
  if (cmd === 'roll') return !ROLL.on ? null : world.cls === 'wizard' ? { kind: 'circle', range: BLINK.dist, r: 0.5 } : { kind: 'line', len: ROLL.dist, width: 0.8 };
  if (slotId(cmd) === 'cleave' || slotId(cmd) === 'mark') return { kind: 'line', len: SKILL.radius, width: SKILL.radius * 2 };
  return aimShape(cmd);
}
const COOLDOWN: Record<AimCmd, 'skillCd' | 'dashCd' | 'shoutCd' | 'throwCd' | 'fifthCd' | 'rollCd'> = { skill: KEY_CD.cleave, dash: KEY_CD.dash, shout: KEY_CD.shout, throw: KEY_CD.throw, fifth: KEY_CD.fifth, roll: 'rollCd' };
const canDrag = (cmd: AimCmd) => !!dragShape(cmd) && world[COOLDOWN[cmd]] <= 0 && world.entities[0].state !== 'dead' && (cmd === 'roll' || (!!slotId(cmd) && canAfford(world, slotId(cmd)!)));
// 스마트 키(설정): 켜면 조준 없이 누르는 순간 커서 쪽으로 쓴다
const SMART_KEY = 'drpg-smart';
let smartKey = (() => {
  try {
    return localStorage.getItem(SMART_KEY) === '1';
  } catch {
    return false;
  }
})();
// 스킬 키(Q W E R): 조준할 스킬이면 조준 시작 → 좌클릭(또는 같은 키 한 번 더)에 쓴다. 재사용 대기 중이면 조준하지 않는다.
// 조준 표(AIM)에 없는 스킬(가르기·함성·소환 등)은 바로 쓴다(가르기는 가까운 적 쪽 — 커서 쪽은 우클릭)
function skillKey(cmd: Exclude<AimCmd, 'roll'>) {
  if (!slotId(cmd)) return emptyKey(CMD_SKILL[cmd]);
  if (short(cmd)) return void (aiming === cmd && cancelAim()); // 모자라면 조준하지 않고 알린다
  const shape = aimShape(cmd);
  if (!shape) return commands.push({ type: cmd });
  if (smartKey) return commands.push({ type: cmd, ...(aim() ?? {}) });
  if (aiming === cmd) return fireAim();
  if (world[COOLDOWN[cmd]] <= 0 && world.entities[0].state !== 'dead') startAim(cmd);
}
// 조준 표시: 직선은 주인공에서 커서 쪽으로 사거리만큼(벽·닫힌 문에서 끊음), 원은 커서 지점(사거리까지로 당김). 커서가 없으면 null
function aimGuide() {
  const shape = aiming && dragShape(aiming);
  const hero = world.entities[0];
  const p = aim();
  const d = p ? Math.hypot(p.x - hero.x, p.z - hero.z) : 0;
  if (!shape || !p || d < 1e-6) return null;
  const [dx, dz] = [(p.x - hero.x) / d, (p.z - hero.z) / d];
  if (shape.kind === 'circle') {
    const k = Math.min(d, shape.range);
    return { kind: 'circle' as const, x: hero.x + dx * k, z: hero.z + dz * k, r: shape.r, cx: hero.x, cz: hero.z, range: shape.range };
  }
  let len = 0;
  while (len < shape.len && walkable(world.grid, Math.floor(hero.x + dx * (len + 0.1)), Math.floor(hero.z + dz * (len + 0.1)))) len += 0.1;
  return { kind: 'line' as const, x: hero.x, z: hero.z, dx, dz, len: Math.max(len, 0.7), width: shape.width };
}

try {
  await initRender(world, themeOf(floor, land));
} catch (err) {
  showLoadError(err);
  throw err;
}
// 시작 화면: 이어하기 또는 직업을 골라 새 게임. 처음 하는 사람에게는 고른 뒤 조작법
const pickClass = (cls: HeroClass, id: string, n: number) => {
  useSlot(n);
  name = id;
  setHeroName(name);
  stats = newStats();
  pendingDrop = [];
  wardenMet = false;
  [route, plague, gifts, glow] = [null, 0, 0, 0];
  [cycle, loop, stage, land, from, marks, news, took, beat, marksBy, relics, relicMiss, stash, act2, signal1, fieldSeed] = [0, 1, 0, 'camp', 'w', 0, true, false, 0, [0, 0, 0, 0], 0, [0, 0, 0, 0], [], 0, false, 0];
  // 검은 화면에 1막 머리말 → 그 아래에서 야영지를 열고 밝아진다(건너뛸 수 없다). 처음 하는 사람에게는 그 뒤 조작법
  card = 1;
  (document.activeElement as HTMLElement | null)?.blur(); // 이름 칸에 남은 Enter로 한 번 더 시작되지 않게
  let first = false;
  void epilogue(() => {
    begin(0, startOf(cls));
    first = !slots.some(Boolean);
  }, PROLOGUE, false).then(() => first && help.showModal());
};
showTitle(true, slots);
$('#help-btn').addEventListener('click', () => help.showModal());
initHud({
  drink,
  skill: tap('skill', skill),
  dash: tap('dash', () => dash(false)),
  shout: tap('shout', shout),
  throwAxe: tap('throw', () => throwAxe(false)),
  fifth: tap('fifth', () => commands.push({ type: 'fifth' })),
  roll,
  learn,
  bag: openBag,
  tree: openTree,
  restart,
  nextCycle: backToCamp,
  toggleMap: toggleAutomap,
  sound: (patch) => {
    sound.setSound(patch);
    showSound(sound.settings);
  },
  resume: (n) => {
    const saved = slots[n];
    if (!saved) return;
    wardenMet = false; // 다른 판: 결전장 첫 연출을 다시
    useSlot(n);
    name = saved.name;
    setHeroName(name);
    stats = { ...saved.stats };
    ({ cycle, stage, land, from, marks, news, took, beat, relics, act2 } = saved);
    act3 = saved.act3 ?? 0;
    loop = saved.loop ?? 1;
    [route, plague, gifts, glow] = [saved.route ?? null, saved.plague ?? 0, saved.gifts ?? 0, saved.glow ?? 0];
    hands = [...(saved.hands ?? [])];
    signal1 = !!saved.heard;
    signal2 = !!saved.heard2;
    smithMet = !!saved.smith;
    prayerMet = !!saved.prayed;
    fieldSeed = saved.fieldSeed ?? 0;
    card = saved.card ?? 0;
    if (hasHorse(relics) && !act2) [act2, news, captainLine] = [1, true, [ACT2_OPEN]]; // 2막이 생기기 전에 기도하는 자를 쓰러뜨린 판
    if (act2 >= 7 && !act3) [act3, news, captainLine] = [1, true, [INVITE]]; // 3막이 생기기 전에 틈을 꿰맨 판
    marksBy = [...saved.marksBy];
    relicMiss = [...saved.relicMiss];
    stash = [...saved.stash];
    pendingDrop = [...(saved.drop ?? [])];
    begin(saved.floor, saved);
    if (loop >= 2 && card === 0) void loopWake();
    if (routed(loop, route) && act3 === ACT3_WAVE0 + 6) void routeEnding(); // 루트 엔딩 도중 새로고침: 처음부터 다시
  },
  pick: pickClass,
  smart: (on) => {
    smartKey = on;
    cancelAim();
    try {
      localStorage.setItem(SMART_KEY, on ? '1' : '0');
    } catch {
      // 저장 못 해도 이번에는 적용된다
    }
  },
  smartOn: () => smartKey,
});
initInput();
setSkillGate((cmd) => cmd === 'roll' || !short(cmd)); // 우클릭·조준 발사도 기력·마나가 모자라면 알린다
for (const [sel, cmd] of [['#skill', 'skill'], ['#dash', 'dash'], ['#shout', 'shout'], ['#throw', 'throw'], ['#fifth', 'fifth'], ['#roll', 'roll']] as const) dragAim($(sel), cmd, () => canDrag(cmd));
initAutomap(document.querySelector<HTMLCanvasElement>('#automap')!);
initLabels($('#labels'));
initEcho($('#labels'));
sound.initSound();
sound.playMusic(sound.musicFor(floor)); // 곡만 정해 두고, 첫 입력 때 재생
showSound(sound.settings);
resetAutomap(world);
showFloor(floor, land, goalLine());
// 스킬 Q W E R(하단 버튼 순서), 물약 1. R은 사망 화면에서는 다시 시작(클리어 화면은 버튼으로만).
// e.code: 한글 입력 상태에서도 물리 키
const ended = () => outcome(world) === 'dead'; // 클리어 뒤 R(도끼 키 연타)로 '처음부터'가 눌리지 않게 — 클리어는 버튼으로만
const SKILL_KEYS: Record<string, SkillName> = { KeyQ: 'cleave', KeyW: 'dash', KeyE: 'shout', KeyR: 'throw', Digit1: 'fifth' };
addEventListener('keydown', (e) => {
  if ((e.target as Element).matches?.('input[type=text], input:not([type])')) return; // 아이디를 치는 동안은 게임 키가 아니다
  if (e.code === 'KeyI') {
    if (!e.repeat && !e.ctrlKey && !e.metaKey) (bag.open ? bag.close() : openBag()); // 누르고 있을 때·개발자 도구 단축키는 무시
    return;
  }
  if (e.code === 'KeyT') {
    if (!e.repeat && !e.ctrlKey && !e.metaKey) openTree(); // 스킬 트리(열려 있으면 닫기)
    return;
  }
  if (document.querySelector('dialog[open]')) return; // 창을 보는 동안은 게임 키를 쌓지 않는다
  if (e.shiftKey && SKILL_KEYS[e.code] && e.code !== 'Digit1') return learn(SKILL_KEYS[e.code]); // Shift + 스킬 키 = 포인트로 단계 올리기
  if (e.code === 'KeyQ') skillKey('skill');
  else if (e.code === 'KeyW') skillKey('dash');
  else if (e.code === 'KeyE') skillKey('shout');
  else if (e.code === 'KeyR') (ended() ? restart() : skillKey('throw'));
  else if (e.code === 'Escape') cancelAim();
  else if (e.code === 'KeyA' && !e.ctrlKey && !e.metaKey && world.entities[0].state !== 'dead') startAmove(); // 공격 이동: 다음 좌클릭 지점으로
  else if (e.code === 'Space') (e.preventDefault(), roll());
  else if (e.code === 'Digit1') (world.route === 'plague' ? skillKey('fifth') : drink()); // 역병 루트: 물약 칸이 다섯째 스킬 칸
  else if (e.code === 'KeyM') toggleAutomap();
});
// 테스터 모드: 주소 끝에 ?test를 붙이면 왼쪽 위에 레벨 +5·다음 층 버튼(배포판에서도 폰으로 시험할 수 있게)
// ponytail: 진행 저장에도 그대로 남는다(테스트로 올린 레벨·층). 섞이는 게 싫으면 테스터 모드에서는 saveRun을 건너뛸 것
if (new URLSearchParams(location.search).has('test')) {
  $('#tester').hidden = false;
  document.body.append($('#test-legends'), $('#test-endings')); // 목록을 버튼 줄(가로 스크롤) 밖으로: iOS 사파리는 스크롤 상자 안의 position: fixed를 상자 크기로 잘라 안 보이게 한다
  // 버튼 줄을 마우스로 끌어 좌우로 넘긴다(터치는 브라우저가 알아서). 5px 넘게 끌었으면 그 클릭은 버튼에 안 보낸다
  {
    const bar = $('#tester');
    let x0 = 0, s0 = 0, down = false, dragged = false;
    bar.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') [down, dragged, x0, s0] = [true, false, e.clientX, bar.scrollLeft]; });
    addEventListener('pointermove', (e) => {
      if (!down) return;
      if (Math.abs(e.clientX - x0) > 5) dragged = true;
      if (dragged) bar.scrollLeft = s0 - (e.clientX - x0);
    });
    addEventListener('pointerup', () => { down = false; });
    bar.addEventListener('click', (e) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
  }
  const playing = () => !choosing && !shopping && !outcome(world);
  $('#test-level').addEventListener('click', () => {
    if (playing()) for (let i = 0; i < 5; i++) gainXp(world, xpToNext(world.level) - world.xp); // 5레벨씩
  });
  // 재화 가득: 금화 9999, 담금질 재료(보랏빛 광석·심장 조각) 100개씩
  $('#test-rich').addEventListener('click', () => void Object.assign(world, { gold: 9999, ore: 100, hearts: 100 }));
  $('#test-floor').addEventListener('click', () => playing() && floor < FLOORS && enterFloor(floor + 1, carryOf(world)));
  $('#test-land').addEventListener('click', () => {
    if (!playing()) return;
    land = LAND_LIST[(LAND_LIST.indexOf(land) + 1) % LAND_LIST.length];
    if (land === 'tent' && !act2) land = LAND_LIST[(LAND_LIST.indexOf(land) + 1) % LAND_LIST.length]; // 2막 전엔 천막을 건너뛴다(저장 검사가 그 판을 버린다)
    enterFloor(isHub(land) ? 0 : Math.max(1, floor), carryOf(world)); // 거점(층 0)에서 바깥 땅으로 넘어가면 1구역부터
  });
  // 최종 보스: 주인공 근처에 기도하는 자(그 회차 성소 5층과 같은 수치, 야영지 제외)
  $('#test-knight').addEventListener('click', () => {
    if (playing() && canSummonKnight(world)) summonKnight(world, loopPower(depthOf('sanctum', FLOORS), loop)); // 그 회차의 성소 5층 기도하는 자와 같은 수치
  });
  // 파수꾼 결전: 레벨 50 + 틈에서 나온 자 세트 4부위(4단계, 입던 것은 사라진다) → 뒤틀린 차원 결전장
  $('#test-warden').addEventListener('click', () => goWarden(true));
  // wear = 틈에서 나온 자 세트를 입힌다(엔딩 보기 버튼은 입던 장비 그대로 — 사용자 2026-12-12)
  function goWarden(wear: boolean) {
    if (!playing()) return;
    for (let i = 0; i < 50 && world.level < 50; i++) gainXp(world, xpToNext(world.level) - world.xp);
    const hero = world.entities[0];
    if (wear)
      for (const u of ['riftWeapon', 'riftArmor', 'riftHelm', 'riftBoots'] as const) {
        const it = makeUnique(world, u, hero.x, hero.z, 4);
        wearGear(world, { kind: it.kind as Slot, tier: it.tier, affixes: it.affixes! });
      }
    act2 = 6; // 처음 쓰러뜨리는 판으로(2막을 이미 마친 저장이어도 쓰러뜨리면 틈이 벌어진다 — 2회차면 빛·역병 2막 엔딩)
    land = 'warp';
    enterFloor(FLOORS, carryOf(world));
  }
  // 틈 꿰매기: 파수꾼 결전 → 파수꾼을 바로 쓰러뜨린다(2막 엔딩, act2 6으로 되돌려 처음 쓰러뜨리는 판으로)
  $('#test-rift').addEventListener('click', () => goRift(true));
  function goRift(wear: boolean) {
    if (!playing()) return;
    goWarden(wear);
    act2 = 6;
    wIntro = null; // 결전장 첫 연출은 건너뛴다(바로 엔딩)
    const boss = world.entities.find((e) => e.skin === 'time_warden');
    if (boss) Object.assign(boss, { hp: 0, state: 'dead' });
  }
  // 왕도: 2막을 마친 것으로 치고 3막 왕도 성문 앞(웨이브 1 전)
  $('#test-capital').addEventListener('click', () => {
    if (!playing()) return;
    for (let i = 0; i < 40 && world.level < 40; i++) gainXp(world, xpToNext(world.level) - world.xp);
    [act2, act3, land, hands] = [7, 1, 'capital', []];
    enterFloor(1, carryOf(world));
  });
  // 숨기기: 테스트 버튼을 모두 접고 접기 버튼만 남긴다
  $('#test-hide').addEventListener('click', (e) => {
    const folded = $('#tester').classList.toggle('folded');
    if (folded) $('#test-legends').hidden = $('#test-endings').hidden = true; // 접으면 펼친 목록도 닫는다(이제 버튼 줄 밖에 있다)
    (e.currentTarget as HTMLElement).textContent = folded ? '▶ 테스트' : '◀ 숨기기';
  });
  // 전설: 누르면 지금 직업이 쓸 수 있는 전설 목록(모든 부위)이 펼쳐지고, 고른 것을 4단계로 만들어 가방에 넣고 바로 입는다(입던 것은 가방으로). 가방이 꽉 차면 그냥 입는다(입던 것은 사라진다)
  const legends = $('#test-legends');
  $('#test-legend').addEventListener('click', () => {
    if (!(legends.hidden = !legends.hidden)) legends.replaceChildren(...UNIQUE_LIST
      .filter((u) => u !== 'flowWings' && !UNIQUES[u].set && (!UNIQUES[u].cls || UNIQUES[u].cls === world.cls)) // 세트·날개 갑옷은 아래 버튼으로
      .sort((a, b) => +!!UNIQUES[b].time - +!!UNIQUES[a].time || +!!UNIQUES[b].act3 - +!!UNIQUES[a].act3) // 시간 전설, 3막 전설을 맨 위로
      .map((u) => {
        const b = document.createElement('button');
        b.textContent = UNIQUES[u].name;
        b.title = UNIQUES[u].desc;
        b.onclick = () => { legends.hidden = true; wearLegend(u); };
        return b;
      }), setButton('hunter', '정예 사냥꾼'), setButton('rift', '틈에서 나온 자'), wingsButton());
  });
  // 흐르는 깃의 갑옷(2막 엔딩 보상): 4단계로 가방에 넣고 바로 입는다(엔딩에서만 얻는 것이라 목록에 따로)
  function wingsButton() {
    const b = document.createElement('button');
    b.textContent = UNIQUES.flowWings.name;
    b.title = UNIQUES.flowWings.desc;
    b.onclick = () => { legends.hidden = true; wearLegend('flowWings'); };
    return b;
  }
  // 세트 4부위를 4단계로 한꺼번에 입는다(입던 장비는 사라진다)
  function setButton(set: 'hunter' | 'rift', name: string) {
    const b = document.createElement('button');
    b.textContent = `${name} 세트(4부위)`;
    b.title = '세트 4부위를 4단계로 입는다. 입던 무기·갑옷·투구·장화는 사라진다';
    b.onclick = () => {
      legends.hidden = true;
      if (!playing()) return;
      const hero = world.entities[0];
      for (const u of UNIQUE_LIST.filter((u) => UNIQUES[u].set === set)) {
        const it = makeUnique(world, u, hero.x, hero.z, 4);
        wearGear(world, { kind: it.kind as Slot, tier: it.tier, affixes: it.affixes! });
      }
    };
    return b;
  }
  function wearLegend(u: UniqueId) {
    if (!playing()) return;
    const hero = world.entities[0];
    const it = makeUnique(world, u, hero.x, hero.z, 4);
    const gear = { kind: it.kind as Slot, tier: it.tier, affixes: it.affixes! };
    const at = bagSpot(world.bag, gear);
    if (!at) return void wearGear(world, gear);
    world.bag.push({ ...gear, x: at[0], y: at[1] });
    equipFromBag(world, world.bag.length - 1);
  }
  // 결전 준비: 레벨 40(스킬 포인트 포함) + 정예 사냥꾼 세트 4부위(4단계, 입던 것은 사라진다) → 성소 5층
  $('#test-prayer').addEventListener('click', () => playing() && readyPrayer());
  // 2회차 성소: 결전 준비 + 2회차(루트를 아직 안 고름) → 성소 5층, 기도하는 자가 손을 내민다
  $('#test-loop2').addEventListener('click', () => {
    if (!playing()) return;
    [loop, route, plague, gifts] = [Math.max(loop, 2), null, 0, 0];
    readyPrayer();
  });
  // 2회차 루트 바로 가기: 레벨 50(스킬 포인트도), 2회차, 그 루트로 호숫가 1구역. 빛은 빛 탭 넷을 열어 두고 성수 여덟, 역병은 게이지를 가득 채워서
  for (const r of ['light', 'plague'] as const)
    $(`#test-${r}`).addEventListener('click', () => {
      if (!playing()) return;
      for (let i = 0; i < 60 && world.level < 50; i++) gainXp(world, xpToNext(world.level) - world.xp);
      [loop, route, plague, gifts, act2, act3, land] = [Math.max(loop, 2), r, r === 'plague' ? PLAGUE_MAX : 0, 0b11111, 1, 0, 'lake']; // 2회차는 2막·3막을 처음부터(실제 회차 넘김처럼 — act3end.ts)
      world.potions = r === 'light' ? 8 : 0;
      enterFloor(1, carryOf(world));
      say(r === 'light' ? '빛 루트 — 스킬 창(T) 마지막 탭에서 빛 칸 넷을 찍을 수 있다' : '역병 루트 — 게이지 가득. 스킬 창(T) 역병 탭에서 배우고, 다섯째 칸(1)');
    });
  // 대장장이 결전: 웨이브 1까지 마친 것으로 치고 왕도 광장에 선다(웨이브 2가 저절로 열린다)
  $('#test-smith').addEventListener('click', () => {
    if (!playing()) return;
    for (let i = 0; i < 50 && world.level < 50; i++) gainXp(world, xpToNext(world.level) - world.xp);
    [act2, act3, land, hands] = [7, ACT3_WAVE0 + 2, 'capital', []];
    enterFloor(1, carryOf(world));
    Object.assign(world.entities[0], { x: CX + 33.5, z: 22.5 });
  });
  // 도망: 대장장이까지 쓰러뜨린 것으로 치고 성당 앞에서 행렬이 쏟아져 나온다(운하 다리 앞 웨이브 3까지)
  $('#test-flight').addEventListener('click', () => {
    if (!playing()) return;
    for (let i = 0; i < 50 && world.level < 50; i++) gainXp(world, xpToNext(world.level) - world.xp);
    [act2, act3, land, hands] = [7, ACT3_WAVE0 + 3, 'capital', []];
    enterFloor(1, carryOf(world));
    Object.assign(world.entities[0], { x: CX + 33.5, z: 19.5 });
    world.siege!.cleared = 2;
    startFlight(world);
    hint(FLIGHT_OUT);
  });
  // 근위대장 결전: 웨이브 3까지 마친 것으로 치고 운하 다리 머리에서 근위대장이 변한다
  $('#test-guard').addEventListener('click', () => {
    if (!playing()) return;
    for (let i = 0; i < 50 && world.level < 50; i++) gainXp(world, xpToNext(world.level) - world.xp);
    [act2, act3, land, hands] = [7, ACT3_WAVE0 + 3, 'capital', []];
    enterFloor(1, carryOf(world));
    Object.assign(world.entities[0], { x: CANAL.x + CANAL.w + 1.5, z: 22.5 });
    world.siege!.cleared = 3;
    Object.assign(world.flight!, { phase: 'hold', t: 0 });
  });
  // 국왕 결전: 성문 밖 들판에서 남은 행렬을 따라잡은 것으로 치고, 곧 국왕이 변한다
  $('#test-king').addEventListener('click', () => {
    if (!playing()) return;
    for (let i = 0; i < 50 && world.level < 50; i++) gainXp(world, xpToNext(world.level) - world.xp);
    [act2, act3, land, hands, came] = [7, ACT3_WAVE0 + 5, 'outskirts', [], 'capital'];
    enterFloor(1, carryOf(world));
    const k = flightSpots(world)[0];
    Object.assign(world.entities[0], { x: k.x + 4, z: k.z });
  });
  // 이 구역의 적을 모두 쓰러뜨린다(보스 포함). 평소처럼 맞혀서 쓰러뜨리고(전리품·진행이 그대로), 무적 상태라 안 죽으면 그냥 쓰러뜨린다
  $('#test-kill').addEventListener('click', () => {
    if (!playing()) return;
    const hero = world.entities[0];
    for (const e of world.entities) {
      if (e.kind === 'hero' || e.state === 'dead') continue;
      hurt(world, e, e.maxHp * 100 + 1e6, hero);
      if ((e.state as string) !== 'dead') Object.assign(e, { hp: 0, state: 'dead' });
    }
  });
  // 3막 엔딩: 국왕을 쓰러뜨린 직후(act3 8)의 들판 — 잠시 뒤 천막 쪽으로 걷기부터
  $('#test-ending3').addEventListener('click', () => {
    endings.hidden = true;
    if (!playing()) return;
    for (let i = 0; i < 50 && world.level < 50; i++) gainXp(world, xpToNext(world.level) - world.xp);
    [act2, act3, land, hands, came] = [7, ACT3_WAVE0 + 6, 'outskirts', [], 'capital'];
    enterFloor(1, carryOf(world));
  });
  // 빛·역병 엔딩: 2회차 그 루트로 치고, 국왕이 선 들판에서 잠시 뒤 쓰러뜨린다(그다음은 실제 길 그대로 — frame이 routeEnding을 부른다)
  for (const r of ['light', 'plague'] as const) $(`#test-ending-${r}`).addEventListener('click', () => {
    endings.hidden = true;
    if (!playing()) return;
    [loop, route, relics] = [Math.max(2, loop), r, ALL_RELICS];
    for (let i = 0; i < 50 && world.level < 50; i++) gainXp(world, xpToNext(world.level) - world.xp);
    [act2, act3, land, hands, came] = [7, ACT3_WAVE0 + 5, 'outskirts', [], 'capital'];
    enterFloor(1, carryOf(world));
    const w = world;
    const k = flightSpots(w)[0];
    Object.assign(w.entities[0], { x: k.x + 4, z: k.z });
    const king = spawnNear(w, 'boss', k.x, k.z, 0.01, -1, 'raid_king');
    Object.assign(w.flight!, { phase: 'king', t: 0 });
    setTimeout(() => king && Object.assign(king, { hp: 0, state: 'dead' }), 1800); // 거인으로 다 자란 뒤
  });
  // 엔딩 보기: 결전 준비 → 첫 만남 연출을 건너뛰고 성소를 끈 채 기도하는 자를 한 번에 쓰러뜨린다. 목마가 있어도 "처음 쓰러뜨리는 판"으로
  // 엔딩 보기: 1막·2막 엔딩 목록
  const endings = $('#test-endings');
  $('#test-ending').addEventListener('click', () => void (endings.hidden = !endings.hidden));
  // 2막 엔딩: 틈 꿰매기 결전으로 간 뒤(파수꾼을 바로 쓰러뜨린다), 꿰매기가 시작되면 넷째 무늬까지 다 꿰맨 순간으로 건너뛴다(frame의 skipStitch)
  $('#test-ending2').addEventListener('click', () => {
    endings.hidden = true;
    if (!playing()) return;
    goRift(false); // 입던 장비 그대로
    skipStitch = true;
  });
  $('#test-ending1').addEventListener('click', () => {
    endings.hidden = true;
    if (!playing()) return;
    readyPrayer(false); // 입던 장비 그대로
    Object.assign(world, { horseDrop: true, haloDrop: 1 });
    setHoldHalo(true);
    intro = null;
    const hero = world.entities[0];
    Object.assign(hero, { x: ARENA.center[0] + 0.5, z: ARENA.altars[2][1] + 1.5, path: [], target: null });
    for (const c of world.chests) if (c.kind === 'altar') c.open = true;
    const boss = world.entities.find((e) => e.kind === 'boss')!;
    hurt(world, boss, boss.hp, hero);
  });
  function readyPrayer(wear = true) {
    for (let i = 0; i < 40 && world.level < 40; i++) gainXp(world, xpToNext(world.level) - world.xp);
    const hero = world.entities[0];
    if (wear) for (const u of ['hunterWeapon', 'hunterArmor', 'hunterHelm', 'hunterBoots'] as const) {
      const it = makeUnique(world, u, hero.x, hero.z, 4);
      wearGear(world, { kind: it.kind as Slot, tier: it.tier, affixes: it.affixes! });
    }
    relics = ALL_RELICS; // 성물 넷, 목마는 뺀다(기도하는 자는 회차에 한 번 — 목마가 있으면 쓰러져 있으니까)
    land = 'sanctum';
    enterFloor(FLOORS, carryOf(world));
  }
}
// 헤드리스 확인용: 현재 world, 명령 큐, 층 바로 가기
if (import.meta.env.DEV) Object.assign(window, { __game: { get world() { return world; }, get guard() { return guardState(world); }, commands, goto: (n: number, l: Land = land) => ((land = l), enterFloor(n, world)), get played() { return sound.played; }, get music() { return sound.nowPlaying(); }, get relics() { return relics; }, set relics(v: number) { relics = v; }, get act3() { return act3; }, set act3(v: number) { act3 = v; }, get loop() { return loop; }, set loop(v: number) { loop = v; }, set route(v: Route) { route = v; }, get gifts() { return gifts; }, set slow(v: number) { devSlow = v; }, set gifts(v: number) { gifts = world.gifts = v; }, choice: showChoice, dark: (k: number) => setHeroDark(k), pose: (p: "kneel" | "fall" | null) => setHeroPose(p), mono: (t: string) => showTalks(monoLines([t])), get outro() { return outro; }, get warden() { return wardenState(world); }, get stitch() { return stitchState(world); }, get riftT() { return riftAuto && [riftAuto.phase, +riftAuto.t.toFixed(2)]; }, get smith() { return smithState(world); }, get king() { return kingState(world); }, get kingdom() { return plagueKingdom(world); }, get finale() { return finale; }, end: () => routeEnding(), bear: () => bear(), get land() { return land; }, wearWings: () => { const it = makeUnique(world, 'flowWings', 0, 0, 4); wearGear(world, { kind: 'armor', tier: it.tier, affixes: it.affixes! }); } } });

// 뒤틀린 차원 결전장 첫 연출 한 프레임(wIntro 참고). 연출 중엔 sim이 서 있고 명령을 버린다. 클릭하면 이름 카드로 건너뛴다
function wardenIntroStep(dt: number) {
  const w = wIntro!;
  const hero = world.entities[0];
  const boss = world.entities.find((e) => e.skin === 'time_warden');
  const C = STITCH.center;
  if (w.t === 0) {
    step(world, []); // 파수꾼 상태(문자판·잔상 그림)가 생기게 한 틱
    if (!w.short) setWarpFrozen(true), setWardenHold(true);
  }
  const was = w.t;
  if (!talking()) w.t += dt;
  const at = (m: number) => was < m && w.t >= m;
  const end = (w.short ? 0 : WI.talk) + WI.title;
  if (!w.short) {
    setGaze({ x: hero.x + (C - hero.x) * Math.min(1, w.t / WI.tick) * 0.97, z: hero.z + (C - hero.z) * Math.min(1, w.t / WI.tick) * 0.97 }); // ① 카메라가 천천히 가운데(파수꾼)로
    if (at(WI.tick)) (sound.synth('tick'), setWarpFrozen(false), setWardenHold(false)); // ② 째깍: 시간이 풀린다
    if (boss && w.t >= WI.ghost) boss.facing = Math.atan2(hero.x - boss.x, hero.z - boss.z); // ③ 고개를 들어 주인공을 본다
    setIntroGhost(w.t >= WI.ghost ? Math.min(1, (w.t - WI.ghost) / 1.2) : null); // ③ 잔상이 떨어져 나온다
    if (at(WI.talk) && !w.talked) (w.talked = true), patrolTalk(wardenMeet(loop)); // ④ 패트롤(창이 열린 동안 시간은 멈춘다)
  }
  const tStart = w.short ? 0 : WI.talk;
  if (at(tStart + 0.01) || (w.short && was === 0)) ($('#boss-title').classList.add('on'), sound.synth('sealed')); // ⑤ 이름 카드
  if (w.t >= tStart + WI.title * 0.7) $('#boss-title').classList.remove('on');
  if (w.t >= end) {
    wIntro = null;
    setGaze(null), setIntroGhost(null), setWarpFrozen(false), setWardenHold(false);
    if (boss) Object.assign(boss, { target: hero.id, repathT: 0 });
  }
}
// 2막 결전장 첫 연출 한 프레임(bIntro 참고)
function bossIntroStep(dt: number) {
  const b = bIntro!;
  const was = b.t;
  b.t += dt;
  setGaze({ x: b.boss.x, z: b.boss.z }); // 카메라는 render가 부드럽게 따라간다
  if (was < BI.pan && b.t >= BI.pan) ($('#boss-title').classList.add('on'), sound.synth('sealed'));
  if (b.t >= BI.pan + BI.title * 0.7) $('#boss-title').classList.remove('on');
  if (b.t >= BI.pan + BI.title) (bIntro = null), setGaze(null);
}
// 대장장이 등장: 화덕이 달아오름 → 터짐(폭음) → 덩이 셋이 포물선으로 날아 엇갈려 박힘(쿵·쨍) → 카메라가 대장간으로 → 이름 카드(bIntro 남은 몫)
function forgeStep(dt: number) {
  const f = forgeCut!;
  const was = f.t;
  f.t += dt;
  setForgeCut(f.t);
  const hero = world.entities[0];
  const [fx, fz] = FORGE_FIRE;
  const k = Math.min(1, Math.max(0, (f.t - CUT.fly) / (CUT.dur + 0.4)));
  setGaze(f.t < CUT.out ? { x: fx + (CX + 33.5 - fx) * k * 0.75, z: fz - 2 + (22 - fz + 2) * k * 0.75 } : { x: f.boss.x, z: f.boss.z }); // 대장간 → 대장간과 광장 사이(덩이가 박히는 곳까지 함께) → 다시 대장간
  const boom = (name: 'blast' | 'anvil' | 'boss_attack') => sound.play([{ name, x: hero.x, z: hero.z }], hero.x, hero.z);
  if (was < CUT.glow && f.t >= CUT.glow) boom('blast'), sound.synth('drum');
  (['anvil', 'boss_attack', 'blast'] as const).forEach((n, i) => was < landAt(i) && f.t >= landAt(i) && boom(n));
  if (f.t >= CUT.end) (forgeCut = null), setForgeCut(null), (bIntro = { t: BI.pan - 1, boss: f.boss });
}
addEventListener('pointerdown', () => {
  if (forgeCut && forgeCut.t > 0) (bIntro = { t: BI.pan - 1e-3, boss: forgeCut.boss }), (forgeCut = null), setForgeCut(null); // 건너뛰기: 덩이는 이미 박힌 채로, 이름 카드로
  if (bIntro && bIntro.t > 0 && bIntro.t < BI.pan) bIntro.t = BI.pan - 1e-3; // 건너뛰기: 이름 카드로
  if (wIntro && !talking() && !wIntro.short && wIntro.t < WI.talk && wIntro.t > 0) [wIntro.t, wIntro.talked] = [WI.talk, true]; // 건너뛰기: 이름 카드로(패트롤 대사도 건너뛴다)
});

// 3막 엔딩: 국왕 뒤 들판 걷기 → 무너진 천막(걸어 들어옴 → 둘러봄 → 돌아섬 → 싸움 → 이기면 act3 9 저장)
function finStep(dt: number, paused: boolean) {
  const hero = world.entities[0];
  world.stroll = finWalk ? 0.4 : world.wreck?.phase === 'enter' ? 0.5 : 1; // 엔딩: 고요하게 뚜벅뚜벅(걸음 그림도 같은 배율로 느리게 — render)
  if (finWalk && !hero.path.length && Math.hypot(hero.x - finWalk.x, hero.z - finWalk.z) > 0.4) commands.push({ type: 'move', x: finWalk.x, z: finWalk.z });
  const k = world.wreck;
  if (!k) return;
  if (k.phase === 'enter' && !hero.path.length) commands.push({ type: 'move', x: WRECK.spot[0], z: WRECK.spot[1] });
  if (k.phase === 'look') setGaze(k.t < WRECK.look / 2 ? { x: WRECK.captain[0], z: WRECK.captain[1] } : { x: WRECK.smith[0], z: WRECK.smith[1] });
  if (k.phase === 'turn' && k.t === 0) setGaze(null);
  const was = k.phase;
  if (!paused) stepWreck(world, dt);
  if (was === 'turn' && k.phase === 'fight') setGaze(null);
  if (was === 'fight' && k.phase === 'won') {
    act3 = Math.max(act3, ACT3_WAVE0 + 7); // 천막 사람들을 쓰러뜨렸다 → 깨달음·선택(새로고침해도 여기부터)
    entry = carryOf(world);
    saveRun(progress());
  }
  if (k.phase === 'won' && !finale) (finale = true), void finaleRun();
}

// 2회차로 넘어올 때 가방·창고에 자리가 없던 장비: 야영지에 들어설 때마다 주인공 둘레 바닥에(주운 것은 저장에서 빠진다 — dropLeft)
function spawnDrop() {
  if (world.land !== 'camp' || !pendingDrop.length) return;
  dropWorld = world;
  const hero = world.entities[0];
  pendingDrop.forEach((g, i) => world.items.push({ ...g, id: world.nextItem++, x: hero.x + Math.sin(i * 1.6) * 1.2, z: hero.z + Math.cos(i * 1.6) * 1.2 }));
}
// 아직 안 주운 것: 야영지에선 바닥에 남은 것만(같은 affixes 배열), 다른 곳에선 그대로
let dropWorld: World | null = null; // 떨군 장비를 깐 야영지 world(그 world에서만 '바닥에 없음 = 주웠음')
const dropLeft = () => (world === dropWorld && pendingDrop.length ? (pendingDrop = pendingDrop.filter((g) => world.items.some((it) => it.affixes === g.affixes))) : pendingDrop);

// 3막 엔딩(설계 §2 깨달음 ~ §6 2회차). 연출은 타이머로 엮고, 도중엔 저장하지 않는다
const sleep = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000));
const until = (f: () => boolean, limit = 30) => new Promise<void>((r) => { const t0 = performance.now(); const k = () => (f() || performance.now() - t0 > limit * 1000 ? r() : requestAnimationFrame(k)); k(); });
const near = (x: number, z: number, d: number) => Math.hypot(world.entities[0].x - x, world.entities[0].z - z) <= d;
async function walkTo(x: number, z: number, limit = 30) {
  finWalk = { x, z };
  await until(() => near(x, z, 0.5), limit);
  finWalk = null;
  Object.assign(world.entities[0], { path: [], state: 'idle' });
}
async function blackOut(go?: () => void) {
  ending = true;
  $('#ending').classList.add('on');
  await sleep(1.2);
  go?.();
}
async function blackIn() {
  $('#ending').classList.remove('on');
  await sleep(1);
  ending = false;
}
// 막 제목 두 박자: 「3막」 → (쉬고) 아래 줄 「○○하는 자」. 검은 화면 그대로 끝난다
async function actCard([top, bottom]: [string, string]) {
  const line = $('#ending-line');
  line.textContent = top;
  const sub = Object.assign(document.createElement('span'), { className: 'sub', textContent: bottom });
  line.append(sub); // 둘째 줄 자리를 처음부터 잡아 둔다(나중에 붙이면 「3막」이 위로 밀린다)
  line.classList.add('show');
  await sleep(1.5);
  sub.classList.add('on');
  await sleep(3.2);
  line.classList.remove('show');
  await sleep(1);
  line.textContent = '';
}
// 2회차 첫 이어하기: 야영지에 서자마자 독백 한 줄씩(한 번만 — card 1로 저장)
async function loopWake() {
  card = 1;
  saveRun(progress());
  await sleep(1);
  for (const t of LOOP_WAKE) {
    showTalks(monoLines([t]));
    await until(() => !talking(), 600);
    await sleep(0.8);
  }
}
// 2회차 보스가 쓰러지면: 빛은 빛줄 속에서 사람으로 돌아와 기도하고 빛을 건넨다, 역병은 검은 것을 빨아들이고 제정신이 든 사람이 한마디(설계 2026-12-07 §2)
function redeemStep(dt: number) {
  if (!redeem && loop >= 2 && (route === 'light' || route === 'plague')) {
    const keyOf = (e: Entity) => (e.kind === 'boss' && e.state === 'dead' && e.skin ? BOSS_OF[e.skin] : undefined);
    const b = world.entities.find((e) => { const k = keyOf(e); return k && !hasGift(gifts, GIFT[k]); });
    if (b) redeem = { key: keyOf(b)!, id: b.id, wait: 1.2, say: false };
  }
  const r = redeem;
  if (!r || talking()) return;
  const boss = world.entities[r.id];
  if (r.wait > 0) {
    setGaze({ x: boss.x, z: boss.z });
    if ((r.wait -= dt) <= 0) {
      // 물 위(뱃사공)처럼 설 수 없는 자리에서 쓰러졌으면 주인공 쪽 가장 가까운 땅에 사람을 눕힌다
      const hero = world.entities[0];
      const d = Math.hypot(boss.x - hero.x, boss.z - hero.z) || 1;
      let at = { id: boss.id, x: boss.x, z: boss.z };
      for (let k = 0; k <= d && !walkable(world.grid, Math.floor(at.x), Math.floor(at.z)); k += 0.5) at = { id: boss.id, x: boss.x + ((hero.x - boss.x) * k) / d, z: boss.z + ((hero.z - boss.z) * k) / d };
      startRedeem(route === 'light' ? 'light' : 'plague', at, r.key, () => world.entities[0]);
      setGaze({ x: at.x, z: at.z });
    }
    return;
  }
  if (r.say) (r.say = false), redeemOrb(), setGaze({ x: (boss.x + world.entities[0].x) / 2, z: (boss.z + world.entities[0].z) / 2 });
  const ev = tickRedeem(dt);
  const memory = route === 'plague' ? BOSS_MEMORY[r.key] : undefined; // 역병 2막 보스: 빨아들인 기억을 주인공이 곱씹는다
  if (ev === 'say') (r.say = true), showTalks(memory ? monoLines(memory) : [[BOSS_NAME[r.key], (route === 'light' ? BOSS_LIGHT : BOSS_PLAGUE)[r.key]!]]);
  if (ev === 'orbHit' || ev === 'flash') {
    gifts = world.gifts = gifts | (1 << GIFT[r.key]);
    entry = carryOf(world);
    saveRun(progress());
  }
  if (ev === 'end') {
    endRedeem();
    setGaze(null);
    redeem = null;
    const n = giftNotice(route, GIFT[r.key], world.cls);
    if (n) say(n);
  }
}
// ── 2회차 2막 엔딩: 루트의 힘으로 틈을 닫는다(설계: docs/superpowers/specs/2026-12-11-loop2-rift-close-design.md) ──
// 파수꾼을 처음 쓰러뜨린 루트 판에서 틈이 벌어지기를 기다리는 중인가(결과 버튼이 연다)
const riftWaits = () => land === 'warp' && floor === FLOORS && act2 < 7 && routed(loop, route) && outcome(world) === 'clear' && !stitchState(world);
function startRiftAuto() {
  const hero = world.entities[0];
  riftCall = skipStitch = false;
  startStitch(world, true);
  riftCine = true;
  const gauge = world.blight?.king ? 0 : (world.plague ?? 0);
  endKing(world); // 변신한 채 쓰러뜨렸으면 여기서 풀린다(이벤트에서 다시 변신한다)
  riftAuto = { kind: route as RiftKind, phase: 'walk', t: 0, spots: riftSpots(hero.x, hero.z), gauge };
  setGaze({ x: STITCH.center - RIFT_AUTO.up, z: STITCH.center - RIFT_AUTO.up }); // 틈 꼭대기부터 양옆의 둘까지
  setOverview(RIFT_AUTO.zoom);
  sound.synth('untick');
  rumble(0.6);
  flashScreen();
}
// 한 프레임. 대화창이 떠 있는 동안 시간은 멈춘다(그림의 일렁임만 흐른다)
function riftAutoStep(dt: number) {
  const a = riftAuto!;
  const sw = stitchState(world)!;
  const hero = world.entities[0];
  const C = STITCH.center;
  const toRift = () => Math.atan2(C - hero.x, C - hero.z);
  if (a.phase === 'done' || talking()) return tickRiftFx(a.t, sw.r, dt);
  const was = a.t;
  a.t += dt;
  const at = (m: number) => was < m && a.t >= m;
  if (a.phase === 'walk') {
    sw.r = STITCH.r0 * Math.min(1, a.t / RIFT_AUTO.open) ** 0.5;
    sound.setWind(0.4 * Math.min(1, a.t / RIFT_AUTO.open));
    const [x, z] = a.spots.hero;
    if (a.t > RIFT_AUTO.walkMax) Object.assign(hero, { x, z }); // 못 닿았으면 그 자리로
    else if (Math.hypot(hero.x - x, hero.z - z) >= 0.3) return void (hero.path.length || commands.push({ type: 'move', x, z }));
    Object.assign(hero, { path: [], state: 'idle', facing: toRift() });
    if (a.t < RIFT_AUTO.open + 0.4) return;
    setPatrol({ x: a.spots.patrol[0], z: a.spots.patrol[1] });
    sound.synth('static');
    showTalks(riftOpen(loop).map((l): [string, string] => ['???', l]));
    return void Object.assign(a, { phase: 'play', t: 0 });
  }
  const M = RIFT_AUTO[a.kind];
  sw.r = riftRadius(a.kind, a.t);
  if (was === 0) {
    mergeEcho(sw, world);
    startRiftFx(a.kind, () => world.entities[0]);
    if (a.kind === 'plague') kingScene(world);
    else sound.synth('swell');
  }
  // 바람에 조금 끌린다(끝에서 발을 버틴다)
  if (a.t < RIFT_AUTO.dragT) {
    const v = ((2 * RIFT_AUTO.drag) / RIFT_AUTO.dragT) * (1 - a.t / RIFT_AUTO.dragT) * dt;
    Object.assign(hero, { x: hero.x + Math.sin(toRift()) * v, z: hero.z + Math.cos(toRift()) * v });
  }
  if (!kingRising(world)) Object.assign(hero, { state: 'idle', path: [], facing: toRift() }); // 끝까지 틈을 본다
  if (at(M.startle)) startlePatrol(), sound.synth('static'), showTalks([['???', RIFT_STARTLE]]);
  if (a.kind === 'light') {
    const L = RIFT_AUTO.light;
    if (at(L.pillar)) sound.synth('bell');
    if (at(L.pillar + 0.15)) rumble(0.9), setRiftWind(0.35);
    for (let i = 0; i < L.n; i++) if (at(L.chain + (i + 0.7) * L.every)) sound.synth('clang'), sound.synth('thread'), rumble(0.1);
    if (at(L.tight)) sound.synth('swell');
    if (a.t > L.tight && a.t < L.sealed) rumble(0.12);
    sound.setWind(a.t < L.pillar ? 0.7 : 0.45 * Math.max(0, 1 - (a.t - L.pillar) / (L.sealed - L.pillar)));
  } else {
    const P = RIFT_AUTO.plague;
    if (at(P.roar)) kingRoar(world), sound.synth('roar');
    if (a.t > P.roar && a.t < P.roar + 1.5) rumble(0.45 * (1 - (a.t - P.roar) / 1.5)); // 포효가 길게 흔든다
    if (at(P.roar + 0.4)) setRiftWind(0);
    if (at(P.thread)) sound.synth('shell'), setRiftWind(-0.6); // 바람이 거꾸로
    for (const q of P.squeeze) if (at(q)) sound.synth('beat'), sound.synth('drum'), rumble(0.5);
    if (at(P.back)) sound.synth('inhale');
    sound.setWind(a.t < P.roar + 0.4 ? 0.7 : a.t < P.thread ? 0 : a.t < P.sealed ? 0.4 : 0);
  }
  if (at(M.sealed)) sound.synth(a.kind === 'light' ? 'sealed' : 'heartBreak'), rumble(0.8), a.kind === 'light' && flashScreen();
  tickRiftFx(a.t, sw.r, dt);
  if (a.t >= M.end) (a.phase = 'done'), closeRift(sw);
}
// 패트롤이 사라졌다: 빛은 잦아들고 변신은 풀린다
function endRiftAuto() {
  fadeRiftFx();
  if (riftAuto!.kind === 'plague') endKing(world), (world.plague = riftAuto!.gauge);
}
async function finaleRun() {
  await sleep(1.5);
  for (const t of REALIZE) {
    showTalks(monoLines([t]));
    await until(() => !talking(), 600);
    await sleep(1.2);
  }
  const pick = await showChoice(['', CHOOSE], [BEAR, GIVE]);
  try {
    await (pick === 0 ? bear() : giveUp());
    await patrolScene();
  } finally {
    finale = false; // 도중에 오류가 나도 조작이 막힌 채 남지 않게(새로고침하면 깨달음부터)
  }
}
// 몬스터 없이 고요한 초원 1구역(무너진 성소 입구가 있는 곳). need = 켜 둘 귀중품 비트
function emptyField(need: number) {
  relics |= need;
  [land, came] = ['field', 'wreck'];
  enterFloor(1, carryOf(world));
  clearFoes();
  sound.playMusic('');
}
// 성소로 걸어간다(짊어진다 — 빛 엔딩은 followLight): 초원 1구역 성소 입구 → 어둠 → 성소 5층 남쪽 복도 끝. need = 켜 둘 귀중품 비트
async function toSanctum(need: number) {
  await blackOut(() => {
    emptyField(need);
    const ex = world.exits.find((e) => e.to === 'sanctum');
    const hero = world.entities[0];
    if (ex) {
      const spot = [[0, 10], [10, 0], [7, 7], [-7, 7], [0, -10], [-10, 0], [0, 6], [6, 0], [0, -6], [-6, 0], [4, 4], [-4, 4]].find(([dx, dz]) => walkable(world.grid, ex.x + dx, ex.z + dz)) ?? [0, 0];
      Object.assign(hero, { x: ex.x + spot[0] + 0.5, z: ex.z + spot[1] + 0.5, path: [] });
    }
  });
  await blackIn();
  const ex = world.exits.find((e) => e.to === 'sanctum');
  if (ex) {
    const hero = world.entities[0];
    const d = Math.hypot(hero.x - ex.x - 0.5, hero.z - ex.z - 0.5) || 1;
    await walkTo(ex.x + 0.5 + ((hero.x - ex.x - 0.5) / d) * 1.4, ex.z + 0.5 + ((hero.z - ex.z - 0.5) / d) * 1.4); // 입구 바로 앞까지(밟으면 성소 1층으로 내려간다)
  }
  await blackOut(() => {
    land = 'sanctum';
    enterFloor(FLOORS, carryOf(world));
    sound.playMusic('');
    Object.assign(world.entities[0], { x: ARENA.hero[0] + 0.5, z: ARENA.hero[1] + 0.5, path: [] }); // 남쪽 복도 끝에서 빛기둥까지 천천히 걸어 들어간다
  });
  await blackIn();
}
// 짊어진다: 성소 5층, 쓰러진 기도하는 자 곁에 무릎 꿇고 기도 → 「3막 / 기도하는 자」
async function bear() {
  await toSanctum(ALL_RELICS | (1 << HORSE)); // 성물 넷·목마: 입구가 열려 있고 5층엔 이미 쓰러진 모습(fallenSanctum)
  const body = world.entities.find((e) => e.kind === 'boss');
  if (body) {
    await walkTo(body.x - 0.3, body.z + 0.8); // 쓰러진 몸 곁(몸은 발에서 화면 오른쪽으로 누워 있다)
    world.entities[0].facing = Math.atan2(body.x - world.entities[0].x, body.z - world.entities[0].z);
  }
  await sleep(1.6); // 곁에 서서 잠시 내려다본다
  setHeroPose('kneel'); // 천천히 무릎을 꿇는다(sprites KNEEL_STEP)
  await sleep(5);
  await blackOut();
  setHeroPose(null);
  await actCard(BEAR_TITLE);
}
// 포기한다: 천막에 등을 돌려 몇 걸음 → 손끝부터 검게 물들어 쓰러진다 → 후일담 → 「3막 / 슬피 우는 자」
async function giveUp() {
  const hero = world.entities[0];
  const to = [hero.x + 2.5, hero.z + 1.5];
  if (walkable(world.grid, Math.floor(to[0]), Math.floor(to[1]))) await walkTo(to[0], to[1], 5);
  await sleep(1.2); // 멈춰서 손을 내려다본다
  for (let k = 0; k <= 1; k += 0.05) {
    setHeroDark(k);
    if (Math.round(k * 20) % 4 === 0) world.blasts.push({ id: world.nextItem++, x: hero.x, z: hero.z, age: 0, kind: 'curse' }); // 검은 불티
    await sleep(0.12);
  }
  setHeroPose('fall');
  await sleep(1.6);
  await epilogue(() => {}, GIVE_EPILOGUE, false, true, (i) => i === 2 && sound.synth('wail'));
  setHeroDark(0);
  setHeroPose(null);
  await actCard(GIVE_TITLE);
}
// ── 2회차 루트 엔딩(설계 §6, sim/routeend.ts). 도중엔 저장하지 않는다(finale) — 새로고침하면 처음부터 ──
const scene: Person[] = [];
const clearScene = () => (scene.splice(0).forEach((p) => p.remove()), setHideFolk(false));
const person = (look: Parameters<typeof scenePerson>[0], x: number, z: number) => (scene.push(scenePerson(look, x, z)), scene.at(-1)!);
const talkThrough = async (lines: Parameters<typeof showTalks>[0]) => (showTalks(lines), await until(() => !talking(), 600));
async function routeEnding() {
  if (finale) return;
  finale = true;
  try {
    await (route === 'light' ? lightEnding() : plagueEnding()); // 둘 다 패트롤·크레딧 뒤 스스로 저장하고 타이틀로(voidPatrol)
  } finally {
    finale = false;
    veiled.delete(0);
    setGaze(null);
    setOverview(null);
    sound.setWind(0);
    setShrineLight(null);
    setKingShrink(null);
    setIris(camera, renderer.domElement, null); // 역병 엔딩의 닫히는 어둠·색 빠짐
    renderer.domElement.style.filter = '';
    finWalk = null;
    $('#ending').classList.remove('white', 'slow', 'flash');
    setHeroPose(null);
    setHeroDark(0);
    clearScene();
  }
}
// 빛기둥을 sec초에 걸쳐 from → to로 키운다(대화창이 떠 있어도 흐른다)
async function shine(from: number, to: number, sec: number) {
  const t0 = performance.now();
  await until(() => {
    const k = Math.min(1, (performance.now() - t0) / 1000 / sec);
    setShrineLight({ ...PILLAR, k: from + (to - from) * k * k * (3 - 2 * k) });
    return k >= 1;
  }, sec + 5);
}
// 빛 — 놓아주는 자(설계: docs/superpowers/specs/2026-12-11-light-ending-design.md)
// 국왕이 사람으로 돌아온다(freeKing) → 빛을 따라 성소로 걷는다(followLight) → 먼저 와 있던 기도하는 자의 짧은 속죄의 기도 → 그는 검을 차고 걸어 나간다 → 주인공이 그 자리에 꿇어 기도한다 → 하얀 화면 「4막」 → 패트롤
const MONK = { x: PILLAR.x + 0.7, z: PILLAR.z + 1.6, walk: 6, speed: 0.8 }; // 선 자리, 걸어 나가는 칸 수·속도(칸/초 — 걷기 한 바퀴 2.3초에 발이 미끄러지지 않는 빠르기)
// sec초 동안 매 프레임 f(0→1, 지난 초, 프레임 초). 대화창이 떠 있어도 흐른다
async function tween(sec: number, f: (k: number, t: number, dt: number) => void) {
  const t0 = performance.now();
  let was = t0;
  await until(() => {
    const now = performance.now();
    const t = (now - t0) / 1000;
    f(Math.min(1, t / sec), t, Math.min(0.1, (now - was) / 1000));
    was = now;
    return t >= sec;
  }, sec + 5);
}
const smooth = (k: number) => k * k * (3 - 2 * k);
const KING_PACE = 0.6; // 국왕이 사람으로 돌아오는 장면은 다른 보스보다 천천히(redeem 시간에 곱하는 배율)
// 빛기둥 속에서 거인이 사람 크기로 줄어 국왕이 선다. 주인공과 근위대장은 화면 가로로 국왕 양옆에. 반환: 국왕 자리
async function freeKing(): Promise<Pt> {
  const hero = world.entities[0];
  const king = world.entities.find((e) => e.skin === 'raid_king'); // 없다 = 엔딩 도중 새로고침(빛기둥에서 국왕만 나타난다)
  const open = (p: Pt) => walkable(world.grid, Math.floor(p.x), Math.floor(p.z));
  const beside = (p: Pt, s: number): Pt => ({ x: p.x - s, z: p.z + s });
  const at = king ? { x: king.x, z: king.z } : [beside(hero, 1.8), beside(hero, -1.8)].find(open) ?? { x: hero.x, z: hero.z };
  const far = (p: Pt) => Math.hypot(p.x - hero.x, p.z - hero.z);
  const stand = [beside(at, 1.8), beside(at, -1.8)].filter(open).sort((a, b) => far(a) - far(b))[0] ?? { x: hero.x, z: hero.z };
  const folk = royal2(world)?.folk ?? [];
  const guard = lightKing(world)?.guard;
  const from = guard && { x: guard.x, z: guard.z };
  const side = { x: at.x - (stand.x - at.x) * 0.65, z: at.z - (stand.z - at.z) * 0.65 };
  const L = REDEEM.light;
  const human = L.human / KING_PACE; // 사람으로 서는 때(초)
  sound.playMusic(''); // 싸움이 끝났다
  sound.synth('bell');
  setKingShrink(0);
  startRedeem('light', { id: king?.id ?? -1, ...at }, 'king', () => hero, 1.9);
  setGaze({ x: (at.x + stand.x) / 2, z: (at.z + stand.z) / 2 });
  finWalk = stand;
  let stood = false;
  await tween(L.say / KING_PACE + 1.2, (_, t, dt) => {
    tickRedeem(dt * KING_PACE);
    setKingShrink(Math.min(1, Math.max(0, (redeemT() - L.pillar) / (L.human - L.pillar))));
    if (!stood && redeemT() >= L.human) (stood = true), sound.synth('swell');
    folk.forEach((f, i) => f.state === 'down' && t >= human + 0.5 + i * 0.35 && Object.assign(f, { state: 'free', t: 0 })); // 쓰러진 사람들이 차례로 일어선다
    if (guard && from) {
      const k = Math.min(1, t / human);
      Object.assign(guard, { x: from.x + (side.x - from.x) * smooth(k), z: from.z + (side.z - from.z) * smooth(k), walk: k < 1, face: k < 1 ? Math.atan2(side.x - from.x, side.z - from.z) : Math.atan2(at.x - side.x, at.z - side.z) });
    }
    if (finWalk && near(stand.x, stand.z, 0.4)) finWalk = null;
    if (!finWalk) Object.assign(hero, { path: [], state: 'idle', facing: Math.atan2(at.x - hero.x, at.z - hero.z) });
  });
  finWalk = null;
  Object.assign(hero, { path: [], state: 'idle', facing: Math.atan2(at.x - hero.x, at.z - hero.z) });
  await talkThrough(LIGHT_FREED);
  return at;
}
// 마지막 빛은 가슴에 들지 않고 성소로 날아간다. 따라 걷는 도중에 어두워지고, 밝아질 때 이미 걷고 있다(ending을 켜지 않아 sim이 흐른다). 검은 화면 속 5층에서 끝난다
const FOLLOW = {
  hush: 1.4, orbit: 1.4, away: 3.6, watch: 4.8, fly: 8.4, // 들판(초): 대사 뒤 정적 / 빛이 주인공에게 닿는 때·떠나는 때·떠나는 빛을 바라보다 따라 걷기 시작하는 때·어두워진 때
  black: 0.6, // 장면 사이 검은 화면에 머무는 초
  gate: 7, alone: 1, fall: 2.6, gold: 2.2, rim: 3, look: 1.6, pit: 1.9, // 초원: 입구에서 떨어져 걷기 시작하는 칸 / 혼자 걷는 초·빛이 내려앉는 초·금빛이 번지는 초 / 입구 앞에 멈춰 서는 m·바라보는 초·걸어 들어가는 m
  inside: 12.5, // 5층 빛기둥에서 떨어져 시작하는 m
};
async function followLight(king: Pt) {
  const dark = $('#ending').classList;
  const fade = () => (dark.add('on'), sleep(1.2));
  let hero = world.entities[0];
  await sleep(FOLLOW.hush);
  // 들판: 국왕 → 주인공을 한 바퀴 → 서쪽(성소 쪽)
  redeemOrb(false);
  let orb = lightOrb();
  const start = { x: hero.x, z: hero.z };
  const a0 = Math.atan2(king.x - start.x, king.z - start.z);
  const ring = (a: number): Pt => ({ x: start.x + Math.sin(a) * 0.9, z: start.z + Math.cos(a) * 0.9 });
  const leaveA = a0 + Math.PI * 2;
  let faded: Promise<void> | null = null;
  burst(king.x, 1, king.z, 14, 1.4, [0xfff6dc, 0xffd98a], -1, 1);
  sound.synth('thread');
  await tween(FOLLOW.fly, (_, t, dt) => {
    if (tickRedeem(dt) === 'end') endRedeem();
    let [p, y] = [ring(a0), 1.2];
    if (t < FOLLOW.orbit) {
      const k = smooth(t / FOLLOW.orbit);
      [p, y] = [{ x: king.x + (p.x - king.x) * k, z: king.z + (p.z - king.z) * k }, 1.2 + Math.sin(Math.PI * k) * 0.8];
    } else if (t < FOLLOW.away) p = ring(a0 + (Math.PI * 2 * (t - FOLLOW.orbit)) / (FOLLOW.away - FOLLOW.orbit));
    else {
      const k = t - FOLLOW.away;
      [p, y] = [ring(leaveA), 1.2 + k * 0.5];
      p.x -= 1.2 * k + 1.1 * k * k; // 서쪽으로 점점 빠르게
      if (!finWalk && t >= FOLLOW.watch) {
        const d = [8, 7, 6, 5, 4, 3, 2].find((n) => hero.x - n > 3 && walkable(world.grid, Math.floor(hero.x - n), Math.floor(hero.z)));
        const z = hero.x > king.x && walkable(world.grid, Math.floor(hero.x - (d ?? 0)), Math.floor(hero.z - 4)) ? hero.z - 4 : hero.z; // 국왕 동쪽에 섰으면 뒤로 돌아간다(그림이 겹치지 않게)
        finWalk = { x: hero.x - (d ?? 0), z };
        setGaze(null);
      }
    }
    moveOrb(orb, p.x, y, p.z, Math.floor((t - dt) * 30) !== Math.floor(t * 30));
    if (t < FOLLOW.watch) hero.facing = Math.atan2(p.x - hero.x, p.z - hero.z); // 빛을 눈으로 좇는다
    if (!faded && t >= FOLLOW.fly - 1.2) faded = fade();
  });
  await faded;
  dropOrb(orb);
  await sleep(FOLLOW.black);
  // 초원: 무너진 성소 입구. 핏빛 구덩이에 빛이 내려앉는다
  endRedeem();
  finWalk = null;
  emptyField(ALL_RELICS);
  hero = world.entities[0];
  const ex = world.exits.filter((e) => e.to === 'sanctum');
  const gate: Pt = ex.length ? { x: Math.min(...ex.map((e) => e.x)) + 1, z: Math.min(...ex.map((e) => e.z)) + 1 } : { x: hero.x, z: hero.z };
  const at = approach(world, gate, FOLLOW.gate);
  const d = Math.hypot(at.x - gate.x, at.z - gate.z) || 1;
  Object.assign(hero, { ...at, path: [] });
  setGaze({ x: at.x * 0.35 + gate.x * 0.65, z: at.z * 0.35 + gate.z * 0.65 }, true);
  const before = (m: number): Pt => ({ x: gate.x + ((at.x - gate.x) / d) * m, z: gate.z + ((at.z - gate.z) / d) * m }); // 입구 m 앞
  finWalk = before(FOLLOW.rim);
  dark.remove('on');
  await sleep(FOLLOW.alone);
  orb = lightOrb();
  await tween(FOLLOW.fall, (k, t, dt) => moveOrb(orb, at.x + (gate.x - at.x) * smooth(k), 2.4 + Math.sin(Math.PI * k) * 0.8 - 2.2 * k * k, at.z + (gate.z - at.z) * smooth(k), Math.floor((t - dt) * 30) !== Math.floor(t * 30)));
  dropOrb(orb);
  burst(gate.x, 0.4, gate.z, 30, 2.6, [0xfff6dc, 0xffd98a, 0xffc860], -1.5, 1.2);
  shockwave(gate.x, gate.z, 3.2, 0xffe0a0, 0.9);
  sound.synth('bell');
  await tween(FOLLOW.gold, (k) => (setShrineLight({ ...gate, k: 0.2 * smooth(k), on: smooth(k) }), setDreadGold(smooth(k))));
  // 입구 앞에 멈춰 서서 금빛을 바라보다 걸어 들어간다
  const rim = before(FOLLOW.rim);
  await until(() => near(rim.x, rim.z, 0.5), 5);
  finWalk = null;
  Object.assign(hero, { path: [], state: 'idle', facing: Math.atan2(gate.x - hero.x, gate.z - hero.z) });
  await sleep(FOLLOW.look);
  finWalk = before(FOLLOW.pit);
  await fade();
  await sleep(FOLLOW.black);
  // 성소 5층: 빛기둥이 보이는 곳에서
  finWalk = null;
  land = 'sanctum';
  enterFloor(FLOORS, carryOf(world));
  emptySanctum();
  sound.playMusic('');
  Object.assign(world.entities[0], { x: PILLAR.x, z: PILLAR.z + FOLLOW.inside, path: [] });
  setGaze({ x: PILLAR.x, z: PILLAR.z + 1.6 }, true);
}
async function lightEnding() {
  await followLight(await freeKing());
  const monk = person('prayer_calm', MONK.x, MONK.z);
  monk.set({ dir: dirIndex(Math.PI) }); // 빛기둥을 본다
  const hero = world.entities[0];
  $('#ending').classList.remove('on'); // 밝아질 때 이미 걷고 있다
  await walkTo(PILLAR.x - 2, PILLAR.z + 2.4); // 조금 떨어져 선다(그가 걸어 나갈 때 화면에서 겹치지 않는 자리)
  hero.facing = Math.PI;
  await sleep(2);
  await talkThrough(LIGHT_SHRINE);
  // 속죄의 기도: 성소가 천천히 밝아진다
  sound.playMusic('town1');
  await sleep(0.8);
  await Promise.all([talkThrough(LIGHT_PRAYER), shine(0, 0.7, 7)]);
  await sleep(1);
  // 한 번 환해졌다 잦아들면 검이 허리에 차여 있다
  const veil = $('#ending').classList;
  veil.add('white', 'flash', 'on');
  await sleep(1);
  monk.set({ anim: 'belt', dir: dirIndex(0) }); // 돌아서 있다
  await sleep(0.3);
  veil.remove('on');
  await sleep(1.2);
  veil.remove('white', 'flash');
  await talkThrough(LIGHT_LEAVE);
  await sleep(0.5);
  for (const t0 = performance.now(), T = MONK.walk / MONK.speed; ; await sleep(1 / 60)) {
    const k = Math.min(1, (performance.now() - t0) / 1000 / T);
    monk.set({ x: MONK.x, z: MONK.z + MONK.walk * k, anim: 'move', alpha: Math.min(1, (1 - k) / 0.3) });
    hero.facing = Math.atan2(MONK.x - hero.x, MONK.z + MONK.walk * k - hero.z); // 나가는 그를 눈으로 좇는다
    if (k >= 1) break;
  }
  clearScene();
  await sleep(1);
  // 남은 기도: 그가 섰던 자리에 천천히 무릎 꿇는다
  await walkTo(MONK.x, MONK.z);
  hero.facing = Math.PI;
  await sleep(1);
  setHeroPose('kneel');
  await shine(0.7, 1, 4.5);
  veil.add('white', 'slow', 'on'); // 빛이 화면을 덮는다
  ending = true;
  await Promise.all([shine(1, 1.5, 4), sleep(4.3)]);
  await actCard(LIGHT_TITLE);
  setHeroPose(null);
  setShrineLight(null);
  sound.playMusic('');
  veil.remove('white', 'slow'); // 하양이 검정으로 가라앉는다
  await sleep(1.8);
  setGaze(null);
  await voidPatrol(LIGHT_PATROL);
}
// 역병 — 기도하지 않는 자(설계: docs/superpowers/specs/2026-12-11-plague-ending-void-design.md, 처음: 2026-12-09-plague-ending-walk-design.md)
// 국왕까지 삼킨다 → 살아난 사람들이 달아나고 홀로 남는다 → 돌아서서 짐을 진 걸음으로 카메라에서 멀어진다(한 장면, 멈추지 않는다):
// 색이 빠지고, 그를 가운데 둔 어둠이 화면 가장자리부터 닫혀 와 그만 남았다가 묻힌다 → 1초 검은 화면 → 「4막 / 기도하지 않는 자」 → 칠흑 속 패트롤 → 크레딧 → 타이틀.
// 장면 사이에 글은 없다(사용자). 예전의 호숫가·설원·성소 입구 몽타주는 검은 화면이 길어 뺐다(사용자 2026-12-11)
const VOID = {
  speed: 1.03, // 걸음 속도(칸/초): 보폭 62%·한 바퀴 1500ms(tools/weary_walk.py)에 발이 미끄러지지 않게
  walk: 26, // 걷는 초
  drain: [2, 15], close: [5, 21], gone: [21, 26], // 색이 빠지는·어둠이 닫히는·묻히는 때(걷기 시작부터 초)
  zoom: [0.55, 0.45], // 카메라가 더 물러난다
  iris: [60, 2.4], // 칠흑이 되는 반지름(m): 처음(화면 밖 — 0.45배 줌의 화면 대각선보다 크다) → 끝(그 둘레만). 비율로 줄어 고르게 좁혀 온다
  smoke: 0.08, // 등 뒤로 검은 연기(떠오르는 검은 불티)를 뿌리는 틈(초)
  black: 1, // 제목 앞 검은 화면(초)
} as const;
const walkLook = () => `walk_${world.cls}` as const;
type Pt = { x: number; z: number };
// 걸어갈 쪽(단위 벡터): 카메라에서 멀어지는 세 방향 — 화면 위 (-1,-1)·왼쪽 위 (-1,0)·오른쪽 위 (0,-1) — 가운데 곧게 가장 멀리 트인 쪽(같으면 화면 위)
function awayDir(w: World): Pt {
  const h = w.entities[0];
  const [cx, cz] = [Math.floor(h.x), Math.floor(h.z)];
  const reach = ([dx, dz]: readonly [number, number]) => { let i = 0; while (i < 40 && walkable(w.grid, cx + dx * (i + 1), cz + dz * (i + 1))) i++; return i * Math.hypot(dx, dz); };
  const [dx, dz] = ([[-1, -1], [-1, 0], [0, -1]] as const).reduce((a, b) => (reach(b) > reach(a) ? b : a));
  const n = Math.hypot(dx, dz);
  return { x: dx / n, z: dz / n };
}
async function plagueEnding() {
  const hero = world.entities[0];
  setHeroDark(1);
  await sleep(1.5);
  // 왕도의 검은 것이 모두 빨려 든다 + 행렬 사람들이 살아서 일어난다
  const two = royal2(world);
  for (const f of two?.folk ?? []) if (f.state !== 'gone') Object.assign(f, { state: 'free', t: 0 });
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4, r = 9 - i * 0.28;
    burst(hero.x + Math.cos(a) * r, 0.6, hero.z + Math.sin(a) * r, 6, 1.5, [0x0a0204, 0x601018, 0xe02838], -2, 0.6, true, 1.6);
    if (i % 6 === 0) glowAt(hero.x, hero.z, 0x801020, 3 + i * 0.1, 0.4);
    await sleep(0.08);
  }
  rumble(0.8);
  await talkThrough(PLAGUE_SWALLOW);
  // 홀로 남는다: 살아난 사람들이 그를 피해 달아나고(국왕 쪽 sim이 멈췄어도 여기서 민다), 붉은 빛 속에 역병의 왕의 모습이 선다 — 카메라가 천천히 물러난다
  glowAt(hero.x, hero.z, 0x801020, 5, 0.8);
  burst(hero.x, 1, hero.z, 40, 3, [0x0a0204, 0x601018, 0xe02838], -1, 0.9, true, 1.4);
  veiled.add(0);
  const me = person(walkLook(), hero.x, hero.z);
  me.set({ dir: dirIndex(Math.PI / 4) }); // 화면 쪽을 보고 선다
  setGaze({ x: hero.x, z: hero.z });
  setOverview(0.55);
  sound.playMusic('');
  for (let t = 0; t < 3.5; t += 1 / 30) {
    for (const f of two?.folk ?? []) {
      if (f.state !== 'free') continue;
      const d = Math.hypot(f.x - hero.x, f.z - hero.z) || 1;
      const [nx, nz] = [f.x + ((f.x - hero.x) / d) * 2.6 / 30, f.z + ((f.z - hero.z) / d) * 2.6 / 30];
      if (walkable(world.grid, Math.floor(nx), Math.floor(nz))) [f.x, f.z] = [nx, nz];
      if ((f.t += 1 / 30) >= 2.6) f.state = 'gone';
    }
    await sleep(1 / 30);
  }
  await sleep(2.5); // 텅 빈 들판에 혼자
  // 돌아선다: 옆을 거쳐 등을 보인다
  const way = awayDir(world);
  const face = Math.atan2(way.x, way.z);
  me.set({ dir: dirIndex(face + Math.PI / 2) });
  await sleep(0.35);
  me.set({ dir: dirIndex(face) });
  await sleep(0.45);
  // 걸어간다: 등 뒤로 검은 연기, 발밑에 붉은 기운. 색이 빠지고 어둠이 닫혀 와 그만 남았다가 묻힌다
  const start = { x: hero.x, z: hero.z };
  const cv = renderer.domElement;
  const ramp = (t: number, [a, b]: readonly [number, number]) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));
  let [safe, puff, calm] = [start, 0, false];
  sound.setWind(0.35);
  await tween(VOID.walk, (_, t, dt) => {
    const d = t * VOID.speed;
    const at = { x: start.x + way.x * d, z: start.z + way.z * d };
    const [drain, close, gone] = [ramp(t, VOID.drain), ramp(t, VOID.close), ramp(t, VOID.gone)];
    me.set({ ...at, dir: dirIndex(face), anim: 'move', alpha: 1 - gone });
    const [cx, cz] = [Math.floor(at.x), Math.floor(at.z)];
    if (walkable(world.grid, cx, cz) && !world.exits.some((e) => e.x === cx && e.z === cz) && !(world.stairs?.[0] === cx && world.stairs?.[1] === cz)) safe = at; // 주인공 자리(횃불·패트롤)는 땅 위에만 — 출구·계단은 밟지 않는다
    Object.assign(hero, { x: safe.x, z: safe.z, path: [], state: 'idle' });
    setGaze({ x: start.x + (at.x - start.x) * 0.55, z: start.z + (at.z - start.z) * 0.55 }); // 그는 화면 위쪽으로 조금씩 멀어진다
    setOverview(VOID.zoom[0] + (VOID.zoom[1] - VOID.zoom[0]) * ramp(t, [0, VOID.walk]));
    cv.style.filter = `saturate(${1 - 0.95 * drain}) brightness(${1 - 0.4 * drain})`;
    const r1 = VOID.iris[0] * (VOID.iris[1] / VOID.iris[0]) ** close * (1 - gone);
    setIris(camera, cv, at, r1 * (0.5 - 0.3 * close), r1);
    holdGlow(at.x, at.z, 0xa01828, 6 * (1 - gone), 6);
    if ((puff += dt) >= VOID.smoke && gone < 0.9) {
      puff = 0;
      const j = () => (Math.random() - 0.5) * 0.5;
      smokePuff(at.x - way.x * 0.3 + j(), 1.1 + Math.random() * 0.7, at.z - way.z * 0.3 + j(), -way.x * 0.35, 0.45, -way.z * 0.35, 0.16 + Math.random() * 0.12, 2.6, 0.6 * (1 - gone)); // 등에서 피어올라 뒤로 처진다
      if (Math.random() < 0.4) burst(at.x, 1.2, at.z, 1, 0.4, [0x601018, 0xe02838], -0.6, 0.5, true, 1.4); // 붉은 불티 한 점
    }
    if (!calm && t >= VOID.close[1] - 4) (calm = true), sound.setWind(0); // 바람이 잦아든다
  });
  // 이미 칠흑(덮개)이다: 검은 화면을 올린 뒤 덮개를 걷는다 → 「4막」
  ending = true;
  $('#ending').classList.add('on');
  await sleep(VOID.black);
  setIris(camera, cv, null);
  cv.style.filter = '';
  clearScene();
  setGaze(null);
  setOverview(null);
  await actCard(PLAGUE_TITLE);
  await voidPatrol(PLAGUE_PATROL);
}
// 성소 입구까지 걸어올 곳: 입구에서 dist칸 떨어지고 입구까지 곧게 트인 칸(화면 가로 쪽을 먼저)
function approach(w: World, gate: Pt, dist: number): Pt {
  const ways: [number, number][] = [[1, -1], [-1, 1], [1, 0], [0, -1], [-1, 0], [0, 1], [1, 1], [-1, -1]];
  for (let r = dist; r >= 2; r--) {
    for (const [dx, dz] of ways) {
      let ok = true;
      for (let i = 1; i <= r && ok; i++) ok = walkable(w.grid, Math.floor(gate.x) + dx * i, Math.floor(gate.z) + dz * i);
      if (ok) return { x: gate.x + dx * r, z: gate.z + dz * r };
    }
  }
  return { x: gate.x + 2, z: gate.z };
}
// 4막 뒤 칠흑 속 패트롤(두 루트 엔딩, lines = 마녀를 쫓는 이야기): 처음부터 화면 밖의 플레이어를 본다 → 만족했어? → 마녀를 쫓는 이야기 → 경례하고 스스로 사라진다(지직거리지 않는다) → 「끝」·크레딧 → 타이틀
async function voidPatrol(lines: string[]) {
  const hero = world.entities[0];
  const at = { x: hero.x, z: hero.z };
  setVoid(true);
  setPatrolLook({ x: at.x + 6, z: at.z + 6 });
  setPatrol(at);
  sound.synth('static');
  $('#ending').classList.remove('on');
  await sleep(2.2);
  const talk = async (lines: string[]) => (showTalks(lines.map((l): [string, string] => ['???', l])), await until(() => !talking(), 600));
  const pick = await showChoice(['???', PLAGUE_PATROL_ASK], PLAGUE_PATROL_PICK);
  await talk([PLAGUE_PATROL_REPLY[pick]]);
  await talk(lines);
  dismissPatrol();
  await until(patrolGone, 5);
  setPatrol(null);
  setPatrolLook(null);
  await sleep(1.5);
  // 끝: 2회차를 마친 저장(이어하기 = 천막에서 자유롭게) → 「끝」·크레딧 → 타이틀
  act3 = ACT3_END;
  land = 'tent';
  floor = 0;
  entry = carryOf(world);
  saveRun(progress());
  slots.splice(0, slots.length, ...loadSlots());
  await epilogue(() => setVoid(false), ['끝'], true);
  choosing = true; // 타이틀 뒤에서 옛 판이 돌거나 저장하지 않게(이어하기·새 게임이 푼다)
  showTitle(true, slots);
}
// 패트롤(§5): 칠흑 속에 패트롤만. 화면 밖의 플레이어에게 말을 건다 → 흔들림 → 시간이 뒤틀려 2회차 저장 → 타이틀
async function patrolScene() {
  const hero = world.entities[0];
  const at = { x: hero.x, z: hero.z };
  setVoid(true);
  setPatrolLook({ x: at.x - 6, z: at.z - 6 }); // 등을 보인다(카메라 반대쪽을 본다)
  setPatrol(at);
  sound.synth('static');
  $('#ending').classList.remove('on');
  await sleep(2.2);
  const talk = async (lines: string[]) => (showTalks(lines.map((l): [string, string] => ['???', l])), await until(() => !talking(), 600));
  await talk(PATROL_A);
  setPatrolLook({ x: at.x + 6, z: at.z + 6 }); // 화면 쪽으로 돌아선다 — 플레이어를 본다
  await sleep(1.2);
  await talk(PATROL_B);
  const pick = await showChoice(['???', PATROL_B.at(-1)!], PATROL_PICK);
  await talk([PATROL_REPLY[pick]]);
  rumble(1.2);
  sound.synth('static');
  await sleep(0.4);
  setVoidClock(at); // 칠흑 속에 시계가 갑자기 떠오르고
  await sleep(0.45);
  tickBack(); // 초침이 띡 하고 거꾸로 한 칸 — 누군가 시간을 건드렸다
  sound.synth('untick');
  await sleep(0.7);
  await talk(PATROL_SHAKE.slice(0, 1));
  rumble(1.2);
  sound.synth('static');
  await talk(PATROL_SHAKE.slice(1));
  setPatrol(null);
  setPatrolLook(null);
  setVoidClock(null);
  ending = true;
  $('#ending').classList.add('on');
  await sleep(0.8);
  showTalks([['???', PATROL_END, 'shout']]); // 마지막 한마디는 소리 지르듯 크게
  await until(() => !talking(), 600);
  await sleep(3);
  // 시간이 뒤틀린다: 저장 칸을 2회차로 되감고 타이틀로(이어하기 = 1막 야영지)
  const next = nextLoop({ ...progress(), ...carryOf(world), floor: 0 }, startOf(world.cls));
  saveRun(next);
  slots.splice(0, slots.length, ...loadSlots());
  setVoid(false);
  [act3, world.wreck] = [0, undefined]; // 타이틀 뒤에서 깨달음이 다시 시작되지 않게(이어하기가 저장에서 다시 읽는다)
  finale = false;
  choosing = true; // 타이틀 뒤에서 옛 판이 돌거나 저장하지 않게(이어하기·새 게임이 푼다)
  showTitle(true, slots);
  $('#ending').classList.remove('on');
  ending = false;
}

// 2회차 성소 5층(설계 §2): 시간을 건너온 걸 알아챈 기도하는 자가 손을 내민다. 선택지 창이 떠 있는 동안은 저장하지 않는다(층에 들어설 때만 저장)
// 뿌리치면 한 줄 뒤 지금의 결전(intro 'talk'가 이어받는다), 잡으면 그가 의식을 거두고 검은 화면 → 야영지(「금 간 빛 고리」를 받고 2막이 열린다)
async function askPrayer() {
  showTalks(meetLines(false)); // 목마는 2회차로 넘어오며 귀중품과 함께 비워져 남지 않는다(계획서 — 내가 정한 것 1)
  await until(() => !talking(), 600);
  await sleep(MEET_HUSH);
  const pick = await showChoice(LOOP2_ASK, LOOP2_PICK);
  if (pick === 1) {
    route = 'refused'; // 역병 루트는 그를 쓰러뜨린 뒤에 열린다(층 결전 처치 — frame의 성소 5층)
    world.route = route;
    showTalks([LOOP2_NO]);
    intro = 'talk';
    return;
  }
  showTalks([LOOP2_YES]);
  await until(() => !talking(), 600);
  for (const c of world.chests) if (c.kind === 'altar') c.open = true; // 그가 의식을 스스로 거둔다: 성소 넷이 꺼진다
  await sleep(1.5);
  route = 'light';
  const it = makeUnique(world, 'crackedHalo', world.entities[0].x, world.entities[0].z, world.maxTier);
  const g = { kind: it.kind as Slot, tier: it.tier, affixes: it.affixes! };
  const inBag = bagSpot(world.bag, g);
  const inStash = inBag ? null : bagSpot(stash, g, STASH);
  await epilogue(() => {
    [intro, stillSanctum] = [null, false];
    setGaze(null);
    goCamp();
    if (inBag) world.bag.push({ ...g, x: inBag[0], y: inBag[1] });
    else if (inStash) stash.push({ ...g, x: inStash[0], y: inStash[1] });
    entry = carryOf(world);
    saveRun(progress());
  }, LIGHT_EPILOGUE, false);
  const hero = world.entities[0];
  if (!inBag && !inStash) world.items.push({ ...it, id: world.nextItem++, x: hero.x, z: hero.z });
  say(`${UNIQUES.crackedHalo.name}를 받았다 — ${inBag ? '가방에 넣었다' : inStash ? '창고에 넣었다' : '가방·창고가 가득 차 발밑에 내려놓았다'}`);
}

// 5층 첫 만남 연출 한 프레임(intro 참고). 연출 중엔 플레이어 명령을 버린다
function introStep(dt: number, cut: boolean) {
  const hero = world.entities[0];
  const [cx, cz] = ARENA.center;
  const spot = { type: 'move', x: cx + 0.5, z: ARENA.altars[2][1] + 1.5 } as const; // 남쪽 두 성소를 잇는 줄 조금 앞(기도하는 자가 알아채는 거리 밖)
  if (cut) commands.length = 0;
  if (intro === 'wait' && hero.z < cz + ARENA.r - 0.5) {
    intro = 'walk';
    commands.length = 0;
  }
  if (intro === 'walk' && Math.hypot(hero.x - spot.x, hero.z - spot.z) > 0.3) {
    if (!hero.path.length) commands.push(spot); // 아직 안 걸었으면(이번 프레임에 sim이 안 돌았어도 다음 프레임에 다시)
  } else if (intro === 'walk') {
    [intro, introT] = ['look', 0];
    setGaze({ x: (hero.x + cx + 0.5) / 2, z: (hero.z + cz + 0.5) / 2 });
    say('성소 넷이 기도하는 자를 감싸고 있다');
  } else if (intro === 'look' && (introT += dt) >= INTRO_LOOK && prayerAsks(loop, route, relics)) {
    intro = 'ask';
    void askPrayer();
  } else if (intro === 'look' && introT >= INTRO_LOOK) {
    intro = 'talk';
    showTalks(loop >= 2 && (route === 'plague' || route === 'refused') ? [LOOP2_NO] : PRAYER_MEET); // 열려 있는 동안 싸움은 멈춘다. 2회차에 거절하고 다시 온 판은 한 줄만
  } else if (intro === 'talk' && !talking()) {
    intro = null;
    setGaze(null);
    const boss = world.entities.find((e) => e.kind === 'boss' && e.state !== 'dead');
    if (boss) Object.assign(boss, { target: hero.id, repathT: 0 }); // 멀리서 성소만 끄지 못하게 바로 노린다
  }
}

let heard = snapshot(world); // 직전 프레임 상태(효과음 비교용)
let acc = 0;
let last = performance.now();
// 역병의 왕(설계 §7-3): 변신 장면 동안 시간이 0.3배로 흐르고(약 1.5초), 포효와 함께 곡이 검은 기사 곡(결전 곡)으로. 끝나면 원래 곡
const KING_SLOW = 0.3;
let clangAt = 0, beatAt = 0; // 호수의 심장 소리(막힘이 겹치면 한 번, 고동 간격)
let devSlow = 1; // 개발용(window.__game.slow): 스크린샷이 순간을 잡도록 시간을 느리게
// 보스 결전 곡(audio/bossmusic.ts): 연출(레터박스·첫 만남 대화)이 끝나면 그 보스 곡. 연출 동안은 고요하게. 한 번 튼 뒤엔 싸움 중 대사가 떠도 끊지 않는다
function bossMusic() {
  const c = bossCue(world, cineOn() || intro !== null || talking());
  if (!c || (c.boss && c.boss === bossTune)) return;
  if (c.wait) return void (sound.nowPlaying() && sound.playMusic(''));
  bossTune = c.boss!;
  sound.playMusic(c.track);
}
let kingCue = { world: null as World | null, on: false, rising: false, track: '' };
function kingSound() {
  const [on, rising] = [kingOn(world), kingRising(world)];
  if (kingCue.world !== world) kingCue = { world, on, rising, track: '' }; // 층이 바뀌었다(곡은 새 층이 정했다)
  if (on && !kingCue.on) (kingCue.track = sound.nowPlaying()), sound.synth('inhale');
  if (kingCue.rising && !rising && on && !world.blight?.king?.hush) sound.synth('roar'), sound.playMusic('boss_theme'); // hush = 2막 엔딩: 포효는 riftAutoStep이
  if (!on && kingCue.on && kingCue.track) sound.playMusic(kingCue.track);
  Object.assign(kingCue, { on, rising });
}
requestAnimationFrame(function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.25); // 탭 전환 후 복귀 시 수천 틱 몰아서 돌지 않게
  last = now;
  const paused = credits.open || help.open || bag.open || tree.open || talking() || choosing || shopping !== null || ending || wIntro !== null || bIntro !== null || forgeCut !== null || soaking; // 결전장 첫 연출 동안도 sim이 서 있다 // 크레딧·조작법·보관함·상점·이어하기 고르는 동안은 멈춘다
  const cut = intro === 'walk' || intro === 'look' || intro === 'ask' || outroOn() || wIntro !== null || bIntro !== null || forgeCut !== null || soaking || world.flight?.phase === 'cut' || world.wreck?.phase === 'enter' || world.wreck?.phase === 'look' || world.wreck?.phase === 'turn' || finale || patrolLate || riftAuto !== null; // 다리 끊기·3막 엔딩 걷기: 주인공은 대본대로
  pollInput(world, dt, paused || cut);
  // 대화창(타임패트롤·엔딩 대사 등)이 떠 있거나 엔딩 연출 중이면 주인공은 선다 — 멈춘 sim 속에서 달리기 그림만 돌지 않게
  const me = world.entities[0];
  if ((talking() || outroOn()) && me.state === 'move' && me.phase === 'none') Object.assign(me, { state: 'idle', path: [] });
  if (cut) commands.length = 0;
  if (intro) introStep(dt, cut);
  if (wIntro) wardenIntroStep(dt);
  if (forgeCut) forgeStep(dt);
  if (soaking && tickSoak(dt) === 'end') soaking = false;
  if (bIntro) bossIntroStep(dt);
  finStep(dt, paused);
  if (riftAuto) riftAutoStep(dt * devSlow);
  world.hold = cineOn();
  letterbox(world.hold);
  if (aiming && world.entities[0].state === 'dead') cancelAim();
  setAim(aiming ? aimGuide() : null);
  renderer.domElement.classList.toggle('aiming', !!aiming || amoving);
  if (paused || hitstop > 0) acc = 0; // 타격 멈춤 동안은 sim이 서 있다(명령은 큐에 남는다)
  else for (acc += dt * (kingRising(world) ? KING_SLOW : 1) * devSlow; acc >= DT; acc -= DT) step(world, commands.splice(0));
  kingSound();
  if (world.route === 'light' && world.lit) glow = world.lit.gauge;
  if (world.route === 'plague') plague = world.blight?.king ? 0 : (world.plague ?? 0); // 변신 중이면 0(다 쓴다). 역병 게이지는 층에 들어올 때로 되돌리지 않는다(죽어도 이어진다)
  if (world.talk) {
    const t = world.talk;
    world.talk = null;
    talkTo(t);
  }
  if (world.marked) {
    world.marked = false;
    markDone();
  }
  // 약탈자 진지: 화약통이 터지면 이름표를 다시 단다. 처음 불씨 통 곁에 오면 한 줄(무엇인지만 — 어디로 이어지는지는 말하지 않는다)
  if (signs.chests !== world.chests.length) signs = signsOf(world); // 뱃사공 결전장의 수문 핸들처럼 나중에 생긴 것에도 이름표
  if (world.kegs.length) {
    const blown = world.kegs.filter((k) => k.done).length;
    if (blown !== kegsBlown) [kegsBlown, signs] = [blown, signsOf(world)];
    const h = world.entities[0];
    if (!kegHint && world.kegs.some((k) => k.chest >= 0 && !k.done && Math.hypot(k.x + 0.5 - h.x, k.z + 0.5 - h.z) < 4)) {
      kegHint = true;
      hint(KEG_HINT);
    }
  }
  // 광산 4구역: 출구 섬에 처음 닿으면 타임패트롤 신호(저장에 한 번). 대화창이 닫히면 형상도 끊긴다
  if (land === 'mine' && floor === FLOORS - 1 && !signal1 && world.exits.some((e) => Math.hypot(e.x + 0.5 - world.entities[0].x, e.z + 0.5 - world.entities[0].z) < 9)) {
    [signal1, patrolOn] = [true, true];
    setPatrol({ x: world.entities[0].x + 1.3, z: world.entities[0].z - 1.3 });
    showTalks(PATROL1.map((l): [string, string] => ['???', l]));
  } else if (patrolOn && !talking()) {
    patrolOn = false;
    setPatrol(null);
  }
  // 광산: 처음 결정 곁에 오면 한 줄(무엇이 생기는지는 말하지 않는다)
  if (world.mine && !crystalHint && world.mine.crystals.some((c) => Math.hypot(c.x + 0.5 - world.entities[0].x, c.z + 0.5 - world.entities[0].z) < 4)) {
    crystalHint = true;
    hint(CRYSTAL_HINT);
  }
  // 뒤틀린 차원: 메아리가 처음 나타나면 한 줄(발판은 말하지 않는다). 문이 열리면 이름표를 다시 단다
  if (world.warp) {
    if (!echoHint && world.warp.echo && !stitchState(world)) (echoHint = true), hint(ECHO_HINT); // 엔딩에서는 꿰매기 안내가 대신
    if (world.warp.ver !== warpVer) [warpVer, signs] = [world.warp.ver, signsOf(world)];
  }
  // 신전: 처음 손잡이 곁에 오면 한 줄. 고리가 다 돌면 손잡이 이름표를 옮긴다
  const tp = world.temple;
  if (tp) {
    const turns = tp.rings.reduce((a, g, k) => a + g.q * 4 ** k, 0);
    if (turns !== templeTurns) [templeTurns, signs] = [turns, signsOf(world)];
    if (!handleHint && tp.handles.some((hd) => Math.hypot(world.chests[hd.chest].x + 0.5 - world.entities[0].x, world.chests[hd.chest].z + 0.5 - world.entities[0].z) < 4)) {
      handleHint = true;
      hint(HANDLE_HINT);
    }
  }
  // 약탈자 우두머리·광산 감독관·문지기 사제: 막히면 힌트(통·다리·빛을 쓰라는 것까지만). 계속 막히면 HINT_AGAIN초마다 다시
  if ((land === 'raid' || land === 'mine' || land === 'temple' || land === 'warp' || land === 'capital' || land === 'outskirts') && now / 1000 - chiefHint > HINT_AGAIN && world.combos.some((c) => c.kind === 'ward')) {
    chiefHint = now / 1000;
    hint(land === 'outskirts' ? (kingShelled(world) ? KING_HEART : KING_WARD) : land === 'capital' ? (world.entities.some((e) => e.skin === 'raid_guard' && e.state !== 'dead') ? GUARD_WARD : SMITH_WARD) : land === 'warp' ? WARDEN_HINT : land === 'temple' ? KEEPER_HINT : land === 'mine' ? FOREMAN_HINT : CHIEF_HINT);
  }
  if (world.cleansed) {
    world.cleansed = false;
    say(CLEANSED);
  }
  if (world.relicGot >= 0) gotRelic(world.relicGot);
  if (world.picked) {
    // 줍는 순간 카드. 보관함에 들어간 것은 카드를 누르면 입는다(그 사이 옮겼어도 옵션 배열로 찾는다)
    const p = world.picked;
    world.picked = null;
    showPick(p, () => {
      const i = world.bag.findIndex((b) => b.affixes === p.affixes);
      return i >= 0 && equipFromBag(world, i);
    });
  }
  const events = soundEvents(heard, world);
  sound.play(events, world.entities[0].x, world.entities[0].z);
  if ((world.stall ?? 0) > 0 && !stalled) sound.synth('tick'); // 멈칫하는 시계: 째깍 하고 시간이 늘어진다
  stalled = (world.stall ?? 0) > 0;
  sound.setStretch(stalled ? 0.6 : 1);
  stats.kills += events.filter((e) => e.name === 'skel_die' || e.name === 'boss_die').length;
  // 퍼레이드 군악대: 가마가 가는 동안 큰북·작은북 행진 장단, 여덟 박마다 나팔
  const pq = world.palanquin;
  if (pq && !pq.done && !pq.wait && !paused) {
    const beat = Math.floor(pq.d / (PALANQUIN.speed * MARCH_BEAT));
    if (beat !== marchBeat) {
      marchBeat = beat;
      sound.synth(beat % 2 ? 'snare' : 'drum');
      if (beat % 8 === 0) sound.synth('fanfare');
    }
  }
  // 왕도 퍼레이드: 가마에서 손이 처음 닿으면 손잡기 안내. 국왕에게 말을 걸면 수여식(talkTo), 그 대화가 끝나면 감염(act3 = 2)
  if (land === 'capital' && act3 === 1 && !talking()) {
    if (!handHint && world.chests.some((c) => inReach(world, c))) (handHint = true), hint(HAND_HINT);
    if (!alighted && world.palanquin?.done) (alighted = true), hint(ALIGHT); // 가마에서 내렸다: 국왕에게 말을 걸 차례
    if (ceremony) {
      [ceremony, act3] = [false, 2]; // 수여식 끝 → 그날 밤 잔치(같은 광장을 밤으로 다시 깐다)
      enterFloor(1, carryOf(world));
    }
  }
  // 잔치: 넷과 다 이야기하면 자정 종 세 번 → 넷째에서 끊기고 감염(act3 = 3). 연출 동안은 띠·멈춤(cineOn)
  if (land === 'capital' && act3 === 2 && midnight >= 0 && !talking()) {
    const before = midnight;
    midnight += dt;
    if (before === 0) say(MIDNIGHT);
    for (const b of MIDNIGHT_BELLS) if (before < b && midnight >= b) sound.synth('bell');
    if (midnight >= BELL_CUT) {
      [act3, midnight] = [ACT3_WAVE0 + 1, -1];
      startInfection(world);
      world.siege!.festive = false; // 바리케이드가 오르고 잔치가 끝난다
      entry = carryOf(world);
      saveRun(progress());
      hint(BELL_STOP);
    }
  }
  const inf = world.infection;
  if (inf && !infectSaid && inf.t >= infectionEnd(inf)) (infectSaid = true), (questText = ''), (signs = signsOf(world)), hint(hands.length ? INFECTED_HELD : INFECTED_NONE);
  // 웨이브 1·2: 감염 연출이 끝나면 웨이브 1, 그걸 막으면 쉬지 않고 웨이브 2(대장장이). 다시 온 판이면 광장에 들어서면 그 웨이브부터. 대장장이가 나오면 카메라가 그쪽으로(bIntro)
  const sg0 = world.siege;
  const wave = act3 - ACT3_WAVE0;
  if (sg0 && land === 'capital' && wave >= 1 && wave <= 2 && !sg0.on && sg0.cleared < wave && !cineOn() && !talking() && world.entities[0].x > CX + 24 && startWave(world, wave, wave === 1 ? SIEGE.flee : 0)) {
    if (wave === 2) hint(WAVE2_START);
    else if (!inf) hint(WAVE_START); // 감염 연출 바로 뒤면 그 한 줄(INFECTED_*)이 이미 떠 있다
  }
  const smith = world.entities.find((e) => e.skin === 'raid_smith' && e.state !== 'dead');
  if (smith && !smithSaid.has('intro')) smithSaid.add('intro'), (forgeCut = { t: 0, boss: smith }), bossCard('raid_smith');
  const guard = world.entities.find((e) => e.skin === 'raid_guard' && e.state !== 'dead');
  if (guard && !smithSaid.has('guard')) smithSaid.add('guard'), (bIntro = { t: 0, boss: guard }), bossCard('raid_guard');
  const gs = guardState(world);
  if (gs && !smithSaid.has('prone') && gs.events.includes('crawl')) smithSaid.add('prone'), hint(GUARD_PRONE); // 처음 엎어졌을 때 한 줄
  if (guard && world.flight?.phase === 'duel' && guard.x < CANAL.x + CANAL.w && guard.z >= CANAL.bridge[0] && guard.z < CANAL.bridge[1] && !smithSaid.has('bridge')) smithSaid.add('bridge'), hint(GUARD_BRIDGE); // 다리에 올라섰다(넘으면 실패)
  if (guard && world.flight?.phase === 'breach') setGaze({ x: guard.x, z: guard.z }); // 행렬로 뛰어드는 근위대장을 카메라가 쫓는다
  // 도망 행렬: 첫 습격, 다리 앞(웨이브 3), 다시 온 판에서 다리 앞 광장에 들어섰을 때 한 줄씩
  const fl = world.flight;
  if (fl && fl.phase !== flightSeen) {
    if (fl.phase === 'bridge') hint(BRIDGE_START);
    if (fl.phase === 'hold' && flightSeen === 'across') hint(BRIDGE_AGAIN);
    if (fl.phase === 'turn') hint(GUARD_TURN);
    if (fl.phase === 'breach') hint(GUARD_BREACH);
    if (fl.phase === 'duel' && flightSeen === 'breach') setGaze(null), smithSaid.delete('bridge'), hint(GUARD_RETRY);
    if (fl.phase === 'fallen') {
      if (act3 < ACT3_WAVE0 + 4) mono = { t: 2, text: GUARD_MONO };
      act3 = Math.max(act3, ACT3_WAVE0 + 4); // 근위대장을 쓰러뜨렸다(다리 끊기는 다음 조각)
      entry = carryOf(world);
      saveRun(progress());
      hint(GUARD_FELL);
    }
    if (fl.phase === 'chase' && flightSeen === 'cut') hint(CHASE);
    if (fl.phase === 'rejoin' && flightSeen === 'chase') {
      act3 = Math.max(act3, ACT3_WAVE0 + 5); // 남은 행렬을 따라잡았다(국왕은 다음 조각)
      entry = carryOf(world);
      saveRun(progress());
      hint(REJOIN);
    }
    if (fl.phase === 'crown') hint(KING_TURN);
    if (fl.phase === 'end') {
      act3 = Math.max(act3, ACT3_WAVE0 + 6); // 국왕을 쓰러뜨렸다 — 아무도 남지 않았다
      entry = carryOf(world);
      saveRun(progress());
      if (routed(loop, route)) void routeEnding(); // 2회차 빛·역병: 루트 엔딩(무너진 천막·깨달음 대신)
      else hint(KING_FELL);
    }
    flightSeen = fl.phase;
  }
  if (mono && !talking() && (mono.t -= dt) <= 0) showTalks(monoLines([mono.text])), (mono = null);
  const kingChest = land === 'outskirts' ? world.chests.find((c) => c.kind === 'king') : undefined;
  if (kingChest && kingReady !== !kingChest.open) (kingReady = !kingChest.open), (signs = signsOf(world)); // 멈춰 섰다·변하기 시작했다: 이름표를 달고 뗀다
  if (kingTalked && !talking()) (kingTalked = false), turnKing(world);
  if (fl?.phase === 'fallen' && fl.t > 4 && !mono && !talking() && !smithSaid.has('cutgo')) smithSaid.add('cutgo'), hint(CUT_GO);
  if (fl?.phase === 'cut' && fl.snap !== undefined && !smithSaid.has('snap')) smithSaid.add('snap'), (signs = signsOf(world)), hint(fl.wings ? CUT_WINGS : CUT_ROPE); // 성문 끝 출구가 들판으로 바뀌었다
  const ks = kingState(world);
  if (ks) for (; kingHeard < ks.events.length; kingHeard++) {
    const ev = ks.events[kingHeard];
    if (ev === 'inhale' || ev === 'roar') sound.synth(ev); // 울부짖음 소리
    // 호수의 심장: 막 두름 · 막힘(겹치면 한 번) · 솟음 · 깨짐 → 막 깨짐 → 비명 · 가라앉음
    if (ev === 'shell') sound.synth('shell');
    if (ev === 'blocked' && now - clangAt > 150) (clangAt = now), sound.synth('clang');
    if (ev === 'heart') sound.synth('heartRise');
    if (ev === 'heartBreak') sound.synth('heartBreak'), setTimeout(() => sound.synth('shellBreak'), 100), setTimeout(() => sound.synth('roar'), 250);
    if (ev === 'heartSink') sound.synth('sink');
  }
  const ht = heartOf(world); // 심장 고동: 끝이 다가오면 빨라지고, 가라앉는 동안 느려진다(heartfx.ts와 같은 박자)
  if (ht && (ht.stage === 'rise' || ht.stage === 'up' || ht.stage === 'sink')) {
    const gap = ht.stage === 'sink' ? 1.6 : ht.stage === 'up' && KPLAGUE.heart.up - ht.t < 1.5 ? 0.45 : 0.9;
    if (now - beatAt > gap * 1000) (beatAt = now), sound.synth('beat');
  }
  if (ks && !smithSaid.has('roar') && ks.events.includes('roar')) smithSaid.add('roar'), hint(KING_ROAR); // 처음 울부짖었을 때·처음 광폭화 때 한 줄
  if (ks && !smithSaid.has('frenzy') && ks.events.includes('frenzy')) smithSaid.add('frenzy'), hint(KING_FRENZY);
  for (const [ev, line] of [['split', KING_SPLIT], ['lake', KING_LAKE], ['shell', KING_HEART]] as const) if (ks && !smithSaid.has(ev) && ks.events.includes(ev)) smithSaid.add(ev), hint(line); // 2회차 국왕 2단계
  if (fl && fl.ambushed > ambushSeen) (ambushSeen = fl.ambushed) === 1 && hint(FLIGHT_AMBUSH);
  // 레이드 보스 대장장이: 공략의 실마리만(처음 칼을 달궜을 때 한 줄, 쓰러짐)
  const ss = smithState(world);
  if (ss) {
    for (; smithSeen < ss.events.length; smithSeen++) {
      const ev = ss.events[smithSeen];
      if (ev === 'heated' && !smithSaid.has('heated')) smithSaid.add('heated'), hint(SMITH_HEATED); // 처음 달궜을 때 한 줄
      if (ev === 'slag' && !smithSaid.has('slag')) smithSaid.add('slag'), hint(SMITH_SLAG); // 처음 쇳물 웅덩이가 남았을 때
    }
    if (ss.phase === 'pourWind' && !smithSaid.has('pour')) smithSaid.add('pour'), hint(SMITH_POUR); // 처음 쇳물 도가니를 치켜들 때
    if (world.entities.some((e) => e.skin === 'raid_smith' && e.state === 'dead') && !smithSaid.has('fell')) {
      smithSaid.add('fell'), hint(SMITH_FELL);
      if (act3 < ACT3_WAVE0 + 3) mono = { t: 2, text: SMITH_MONO }; // 처음 쓰러뜨린 판만(그 뒤엔 진행 번호가 넘어가 있다)
    }
  }
  if (land === 'outskirts' && questText !== goalLine()) $('#quest').textContent = `임무: ${(questText = goalLine())}`; // 성문 밖 들판(웨이브 없음): 따라잡으면 바뀐다
  // 왕도: 웨이브 진행을 임무 줄에, 끝나면 한 줄(이기면 체력·물약을 채우고 저장)
  const sg = world.siege;
  if (sg) {
    const line = sg.on ? `${act3Step(act3).goal} · 남은 감염자 ${siegeLeft(world)}` : goalLine();
    if (questText !== line) $('#quest').textContent = `임무: ${(questText = line)}`;
    if (sg.result === 'won') {
      const hero = world.entities[0];
      [hero.hp, world.potions] = [hero.maxHp, Math.max(world.potions, potionMax(world, POTION.max))];
      act3 = Math.min(ACT3_MAX, Math.max(act3, sg.cleared + ACT3_WAVE0 + 1)); // 웨이브 n을 막으면 n + 2
      entry = carryOf(world);
      saveRun(progress());
      if (sg.cleared === 2) startFlight(world), hint(FLIGHT_OUT); // 대장장이를 쓰러뜨렸다: 성당에서 사람들이 나와 달아난다(웨이브 1 뒤에는 곧바로 대장장이 — 위)
    }
    sg.result = null;
  }
  redeemStep(dt);
  const o = outcome(world);
  if (!paused && !o) stats.time += dt;
  if (o === 'dead' && lostGold === null) {
    // 죽는 순간 금화 절반을 잃고 야영지로 저장(새로고침으로 '1구역부터' 벌칙을 피할 수 없게)
    lostGold = land === 'wreck' ? 0 : entry.gold - deathGold(entry.gold); // 무너진 천막: 금화를 잃지 않고 입구에서 다시
    // 레벨·경험치는 지금 값으로 남긴다. 그 구역에서 오른 레벨만큼 스킬 포인트도(찍은 스킬은 구역에 들어설 때로 돌아가므로 이 셈이 맞다)
    entry = { ...entry, gold: land === 'wreck' ? entry.gold : deathGold(entry.gold), level: world.level, xp: world.xp, points: entry.points + world.level - entry.level };
    saveRun({ ...progress(), land: hubOf(land), floor: isHub(hubOf(land)) ? 0 : 1, from: 'w' });
  }
  // 사암 신전 결전: 문지기 사제를 처음 쓰러뜨리면 타임패트롤 신호 2(저장에 한 번, 1회차만). 대화가 끝나야 전리품 시간이 흐른다
  if (o === 'clear' && land === 'temple' && floor === FLOORS && !signal2 && loop < 2 && clearT >= 1) {
    [signal2, patrolOn] = [true, true];
    setPatrol({ x: world.entities[0].x + 1.3, z: world.entities[0].z - 1.3 });
    showTalks(PATROL2.map((l): [string, string] => ['???', l]));
  }
  // 뒤틀린 차원 결전: 파수꾼을 처음 쓰러뜨리면(act2 6) 틈이 벌어진다 → 다급한 신호 → 꿰매기(sim/stitch.ts). 닫히면 신호 → 후일담 → 천막
  if (riftWaits() && (riftCall || (skipStitch && clearT >= 0.8))) startRiftAuto();
  else if (o === 'clear' && land === 'warp' && floor === FLOORS && act2 < 7 && !stitchState(world) && !riftWaits() && clearT >= 0.8) {
    startStitch(world);
    riftCine = true; // 틈이 벌어지는 연출: 띠 + UI 숨김(퍼즐을 시작할 때 걷힌다)
    riftGaze();
    riftTalk = true;
  }
  // 2막 엔딩 뒤풀이: 틈 자리로 걷기 → 패트롤과 대화 → 패트롤이 인사하고 사라진다 → 주인공의 말없음표 → 전경으로 멀어지며 어두워진다 → 후일담
  if (riftEnd) {
    const r = riftEnd;
    r.t += dt;
    const hero = world.entities[0];
    if (r.phase === 'walk' && (Math.hypot(hero.x - RIFT_SPOT[0], hero.z - RIFT_SPOT[1]) < 1 || r.t > RIFT_END.walk)) {
      if (r.t > RIFT_END.walk) Object.assign(hero, { x: RIFT_SPOT[0], z: RIFT_SPOT[1], path: [] }); // 못 닿았으면 그 자리로
      Object.assign(hero, { path: [], state: 'idle', facing: Math.atan2(1.3, -1.3) });
      Object.assign(r, { phase: 'talk', t: 0 });
      setPatrol({ x: hero.x + 1.3, z: hero.z - 1.3 }); // patrolOn을 켜지 않는다: 대화가 끝나도 바로 끊기지 않고 작별 인사를 한다
      showTalks(riftClosed(loop).map((l): [string, string] => ['???', l]));
    } else if (r.phase === 'talk' && !talking()) {
      if (loop >= 2) vanishPatrol(), sound.synth('tick');
      else dismissPatrol();
      Object.assign(r, { phase: 'bye', t: 0 });
    } else if (r.phase === 'bye' && (patrolGone() || r.t > 4)) {
      if (riftAuto) endRiftAuto();
      Object.assign(r, { phase: 'muse', t: 0 });
      showTalk(name, '…');
    } else if (r.phase === 'muse') {
      const dots = r.t < RIFT_END.dot ? '…' : r.t < RIFT_END.dot * 2 ? '…  …' : '…  …  …';
      if ($('#talk-text').textContent !== dots) $('#talk-text').textContent = dots;
      if (r.t >= RIFT_END.muse || !talking()) {
        ($('#talk') as HTMLDialogElement).close();
        Object.assign(r, { phase: 'pan', t: 0 });
        setGaze({ x: STITCH.center, z: STITCH.center }); // 뒤틀린 차원 전경
        setOverview(RIFT_END.zoom);
      }
    } else if (r.phase === 'pan' && r.t >= RIFT_END.pan) {
      riftEnd = null;
      riftDone = true; // 아래: 엔딩 보상 → 어두워지며 후일담(epilogue)
    }
  }
  const sw = stitchState(world);
  if (sw && skipStitch) {
    // 테스트 「2막 엔딩」: 벌어지는 연출·신호·시범을 건너뛰고 다 꿰맨 순간으로(sim의 마지막 무늬 끝과 같게)
    skipStitch = false;
    [riftTalk, stitchGuide, demoT] = [false, false, -1];
    Object.assign(sw, { k: 4, phase: 'closing', closeT: 0 });
    sw.events.splice(0);
    sw.events.push('done');
    setStitchDemo(null);
  }
  if (sw) {
    if (riftTalk && sw.t >= 2) (riftTalk = false), patrolTalk(riftOpen(loop)); // 틈이 커지는 걸 잠깐 보여 준 뒤 신호
    for (const ev of sw.events.splice(0)) {
      if (ev === 'start') stitchGuide = true;
      else if (ev === 'done' && sw.k >= 4) (riftCine = true), riftGaze(); // 다 꿰맸다: 틈이 닫히는 연출
      else if (ev === 'done') hint(sw.k === 3 ? STITCH_SUN : STITCH_DONE[sw.k - 1]);
      else if (ev === 'drawn') hint(STITCH_DRAWN);
      else if (ev === 'nopotion') say(STITCH_NOPOTION);
      else if (ev === 'erased') hint(STITCH_ERASED);
      else if (ev === 'thread') sound.synth('thread');
      else if (ev === 'zip' || ev === 'tock') sound.synth('tick');
      else if (ev === 'enter') sound.synth('swell');
      else if (ev === 'sealed') sound.synth('sealed'), rumble(0.6), flashScreen();
      else if (ev === 'snap') say(STITCH_SNAP);
      else if (ev === 'hint') hint(STITCH_HINT);
      else if (ev === 'pulled') hint(STITCH_PULLED);
      else if (ev === 'crumble') hint(STITCH_CRUMBLE);
      else if (ev === 'closed') {
        // 닫혔다: 주인공이 틈이 있던 자리로 걸어가서(riftEnd) 패트롤과 이야기한다
        riftEnd = { phase: riftAuto ? 'talk' : 'walk', t: 0 };
        if (riftAuto) showTalks(riftClosed(loop).map((l): [string, string] => ['???', l])); // 2회차: 패트롤이 곁에 서 있다. 선 자리에서 그대로
        else setGaze({ x: RIFT_SPOT[0], z: RIFT_SPOT[1] }); // 카메라는 틈 자리에 둔 채, 주인공이 그 안으로 걸어 들어온다
        Object.assign(renderer.domElement.style, { transition: 'filter 2.5s ease-out', filter: 'brightness(1.45)' }); // 틈이 닫혀 시간이 다시 흐른다: 짙은 남색 허공이 서서히 밝아진다
        if (!riftAuto) commands.push({ type: 'move', x: RIFT_SPOT[0], z: RIFT_SPOT[1] });
      }
    }
    // 신호가 끝나면 띠 속에서 바늘이 첫 무늬를 한붓으로 그려 보이고(STITCH_DEMO초) → 띠가 걷히고 퍼즐
    if (stitchGuide && !riftTalk && !talking()) {
      if (demoT < 0) (demoT = 0), setGaze({ x: sw.holes.reduce((a, q) => a + q[0], 0) / sw.holes.length, z: sw.holes.reduce((a, q) => a + q[1], 0) / sw.holes.length });
      demoT += dt;
      setStitchDemo(demoT);
      if (demoT >= STITCH_DEMO) (stitchGuide = false), (demoT = -1), setStitchDemo(null), (riftCine = false), setGaze(null), hint(STITCH_GUIDE);
    }
    $('#stitch-rule').hidden = sw.phase !== 'sew' || stitchGuide || riftTalk;
    if (sw.phase === 'closing' && !renderer.domElement.style.transition) renderer.domElement.style.filter = sw.closeT < 1.2 ? 'saturate(0.45)' : sw.closeT < 1.8 ? `saturate(${0.45 + (sw.closeT - 1.2) / 0.6 * 0.55})` : ''; // ① 정적: 색이 빠졌다 돌아온다
    // 규칙 문구는 무늬에 따라: 금빛이 보이면(첫 무늬·두 번 끊어진 뒤) 금빛 → 금빛, 숨었으면 홀수 구멍, 해 무늬는 제자리로 돌아오기
    const rule = sw.phase !== 'sew' ? '' : startHoles(sw.k).length === 0 ? '점선을 <b>모두 한 번씩</b> · <b>시작한 구멍으로</b> 돌아온다 · 화살표 줄은 그 방향으로만' : sw.k === 0 || sw.snaps >= 2 ? '점선을 <b>모두 한 번씩</b> · 같은 줄 두 번 ✕ · <b class="gold">금빛</b>에서 시작 → <b class="gold">금빛</b>에서 끝' : '점선을 <b>모두 한 번씩</b> · 같은 줄 두 번 ✕ · 시작은 <b>줄이 홀수 개 모인 구멍</b>';
    if ($('#stitch-rule').innerHTML !== rule) $('#stitch-rule').innerHTML = rule;
    if (!riftAuto) sound.setWind(sw.phase !== 'sew' ? 0 : sw.k === 0 ? 0.25 : 0.45 + 0.55 * (sw.r / STITCH.rMax)); // 첫 무늬는 잔잔하게, 틈이 클수록 세게
    if (riftDone && !talking()) {
      riftDone = false;
      act2 = Math.max(act2, 7);
      const endGift = loop >= 2 && (route === 'light' || route === 'plague') && !hasGift(gifts, GIFT_END) ? giftNotice(route, GIFT_END, world.cls) : null; // 2막 엔딩: 기도의 응답 / 역병의 군주 — 이제 다 열림
      if (endGift) gifts = world.gifts = gifts | (1 << GIFT_END);
      // 엔딩 보상: 흐르는 깃의 갑옷(가방, 자리가 없으면 창고, 둘 다 차면 천막에 돌아와 주인공 곁 바닥에)
      const it = makeUnique(world, 'flowWings', world.entities[0].x, world.entities[0].z, world.maxTier);
      const g = { kind: it.kind as Slot, tier: it.tier, affixes: it.affixes! };
      const inBag = bagSpot(world.bag, g);
      const inStash = inBag ? null : bagSpot(stash, g, STASH);
      // 넣는 것은 검은 화면 뒤 천막으로 옮겨 간 뒤(엔딩 멘트 전에 '보관함으로' 알림이 뜨지 않게). 천막에 들어서며 저장했으니 넣고 다시 저장한다
      const go = () => {
        goCamp();
        if (inBag) world.bag.push({ ...g, x: inBag[0], y: inBag[1] });
        else if (inStash) stash.push({ ...g, x: inStash[0], y: inStash[1] });
        entry = carryOf(world);
        saveRun(progress());
      };
      // 크레딧이 끝나 천막으로 돌아오면 알린다(창고로 가면 모르고 지나가니까): 줍기 카드 + 어디에 넣었는지 한 줄
      void epilogue(go, EPILOGUE2).then(() => {
        const hero = world.entities[0]; // 천막의 새 world
        if (!inBag && !inStash) world.items.push({ ...it, id: world.nextItem++, x: hero.x, z: hero.z }); // 주인공이 선 칸은 늘 걸을 수 있는 바닥
        if (inBag || inStash) showPick({ ...g, up: gearGain(world, g), worn: false }, () => {
          const i = world.bag.findIndex((b) => b.affixes === g.affixes);
          return i >= 0 && equipFromBag(world, i);
        });
        say(`${UNIQUES.flowWings.name}을 얻었다 — ${inBag ? '가방에 넣었다' : inStash ? '창고에 넣었다' : '가방·창고가 가득 차 발밑에 떨어뜨렸다'}`);
        if (endGift) setTimeout(() => say(endGift), 2600);
      });
    }
  }
  if (o === 'clear' && !talking() && !outroOn() && !redeem && !(sw && sw.phase !== 'closed')) clearT += dt; // 엔딩 1이면 레터박스가 걷힌 뒤부터, 꿰매는 동안은 멈춘다
  // 성소 5층: 체력 절반에 기사가 일어날 때 한 줄, 쓰러지는 모습이 끝나면 대화(전리품 시간은 대화를 닫은 뒤부터)
  if (land === 'sanctum' && floor === FLOORS) {
    if (world.knightsUp && !risen) {
      risen = true;
      say(PRAYER_RISE);
    }
    const boss = world.entities.find((e) => e.kind === 'boss');
    if (o === 'clear' && !fell && clearT >= SANCTUM.fallTalk) {
      [fell, clearT] = [true, 0];
      if (route === 'refused') {
        route = 'plague';
        Object.assign(world, { route, plague }); // 역병 루트: 물약 칸이 다섯째 스킬 칸으로, 역병 탭이 생긴다(sim/blight.ts)
        say('물약 칸이 검게 물들었다 — 「역병의 왕」(1). 적을 쓰러뜨려 역병 게이지를 채우면 검은 기사가 된다. 스킬 창(T)에 역병 탭이 생겼다'); 
      }
      showTalks(PRAYER_FALL); // 긴 대화 → 엔딩 1(기도하는 자는 회차에 한 번만 싸운다)
      if (world.horseDrop && boss) {
        outro = 0;
        setGaze({ x: boss.x, z: boss.z });
      }
    }
    if (outroOn() && !talking()) {
      const was = outro!;
      outro = Math.min(OUTRO.end, was + dt);
      if (was < OUTRO.say && outro >= OUTRO.say) showTalks(WITCH_LINES);
      if (loop >= 2 && was < OUTRO.turn + 0.6 && outro >= OUTRO.turn + 0.6) showTalks(WITCH_AGAIN); // 2회차: 눈을 감겨 준 뒤 주인공을 돌아보며 한마디 → 사라진다
      if (outro >= OUTRO.end) setGaze(null);
    }
    if (outro !== null && boss) setOutro({ t: outro, x: boss.x, z: boss.z, face: boss.facing, hx: world.entities[0].x, hz: world.entities[0].z });
  } // 저장은 지우지 않는다(야영지로 가기 전에 탭을 닫아도 캐릭터가 남는다)
  const [hero, st] = [world.entities[0], world.stairs];
  if (stayed && (!st || Math.hypot(hero.x - st[0] - 0.5, hero.z - st[1] - 0.5) > STAIRS_AWAY) && !exitAt(world)) stayed = false; // 계단·출구에서 벗어나야 상점이 다시 열린다
  if (o === 'descend' && !shopping && !ending && !patrolLate) { // 어두워지는 동안(맵 이동 암전)엔 출구 위에 서 있어도 다시 넘어가지 않는다
    if (stayed) world.toStairs = false; // 계단 위에서 다시 눌러도 열리지 않는다
    else leave();
  }
  setHideBeams(land === 'sanctum' && floor === FLOORS && world.horseDrop && o === 'clear' && (outro ?? 0) < OUTRO.end); // 엔딩 1(쓰러진 뒤~마녀가 떠날 때까지)
  bossMusic();
  heard = snapshot(world);
  if (bag.open) return void requestAnimationFrame(frame); // 보관함: 게임이 멈춰 있으니 뒤 장면은 마지막 그림 그대로(오래된 폰에서 장비 그림 위로 매 프레임 다시 합성하지 않게)
  draw(world, dt);
  drawAutomap(world);
  drawLabels(world, camera, renderer.domElement, signs);
  drawEcho(world, camera, renderer.domElement, headOf);
  updateHud(world, hovered, choosing, stats, lostGold ?? 0, clearT >= LOOT_TIME);
  requestAnimationFrame(frame);
});
