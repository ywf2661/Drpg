// FLARE 8방향 도트 스프라이트로 캐릭터를 그린다. 캐릭터마다 카메라를 향한 세로 판자(빌보드) 1장.
import { EDGE_COLOR } from './edge';
import * as THREE from 'three';
import { ELITE_KINDS, SLOTS, STATS, UNIQUES, uniqueOf, type Entity, type Gear, type HeroClass, type Kind, type RackWeapon, type Skin, type Slot, type UniqueId, type World } from '../sim/world';
import heroInfo from '../assets/sprites/hero.json';
import bkUrl from '../assets/sprites/black_knight.png';
import { DARKV } from '../sim/dark';
import heroOrder from '../assets/sprites/hero_layers.json';
import minionInfo from '../assets/sprites/minion.json';
import minionUrl from '../assets/sprites/minion.png';
import warriorInfo from '../assets/sprites/warrior.json';
import warriorUrl from '../assets/sprites/warrior.png';
import archerInfo from '../assets/sprites/archer.json';
import archerUrl from '../assets/sprites/archer.png';
import mageInfo from '../assets/sprites/mage.json';
import mageUrl from '../assets/sprites/mage.png';
import bossInfo from '../assets/sprites/boss.json';
import bossUrl from '../assets/sprites/boss.png';
import goblinInfo from '../assets/sprites/goblin.json';
import goblinUrl from '../assets/sprites/goblin.png';
import goblinEliteInfo from '../assets/sprites/goblin_elite.json';
import goblinEliteUrl from '../assets/sprites/goblin_elite.png';
import fireAntInfo from '../assets/sprites/fire_ant.json';
import fireAntUrl from '../assets/sprites/fire_ant.png';
import iceAntInfo from '../assets/sprites/ice_ant.json';
import iceAntUrl from '../assets/sprites/ice_ant.png';
import zombieInfo from '../assets/sprites/zombie.json';
import zombieUrl from '../assets/sprites/zombie.png';
import antlionInfo from '../assets/sprites/antlion.json';
import antlionUrl from '../assets/sprites/antlion.png';
import wyvernInfo from '../assets/sprites/wyvern.json';
import wyvernUrl from '../assets/sprites/wyvern.png';
import antlionSmallInfo from '../assets/sprites/antlion_small.json';
import antlionSmallUrl from '../assets/sprites/antlion_small.png';
import graveInfo from '../assets/sprites/grave.json';
import graveUrl from '../assets/sprites/grave.png';
import zombieDarkInfo from '../assets/sprites/zombie_dark.json';
import zombieDarkUrl from '../assets/sprites/zombie_dark.png';
import plagueInfo from '../assets/sprites/plague_villager.json';
import plagueUrl from '../assets/sprites/plague_villager.png';
import hobgoblinInfo from '../assets/sprites/hobgoblin.json';
import hobgoblinUrl from '../assets/sprites/hobgoblin.png';
import hobgoblinArcherInfo from '../assets/sprites/hobgoblin_archer.json';
import hobgoblinArcherUrl from '../assets/sprites/hobgoblin_archer.png';
import boneKnightInfo from '../assets/sprites/bone_knight.json';
import boneKnightUrl from '../assets/sprites/bone_knight.png';
import demonInfo from '../assets/sprites/demon.json';
import demonUrl from '../assets/sprites/demon.png';
import fallenPaladinInfo from '../assets/sprites/fallen_paladin.json';
import fallenPaladinUrl from '../assets/sprites/fallen_paladin.png';
import fallenPaladinHeads from '../assets/sprites/fallen_paladin_heads.json';
import timeWardenInfo from '../assets/sprites/time_warden.json';
import ferrymanInfo from '../assets/sprites/plague_ferryman.json';
import chiefInfo from '../assets/sprites/raider_chief.json';
import chiefUrl from '../assets/sprites/raider_chief.png';
import raiderInfo from '../assets/sprites/raider_goblin.json';
import raiderUrl from '../assets/sprites/raider_goblin.png';
import raiderOrcInfo from '../assets/sprites/raider_orc.json';
import raiderOrcUrl from '../assets/sprites/raider_orc.png';
import treantInfo from '../assets/sprites/swamp_treant.json';
import treantUrl from '../assets/sprites/swamp_treant.png';
import keeperInfo from '../assets/sprites/temple_keeper.json';
import keeperUrl from '../assets/sprites/temple_keeper.png';
import mummyInfo from '../assets/sprites/mummy.json';
import mummyUrl from '../assets/sprites/mummy.png';
import bronzeInfo from '../assets/sprites/bronze_guard.json';
import bronzeUrl from '../assets/sprites/bronze_guard.png';
import sandArcherInfo from '../assets/sprites/sand_archer.json';
import sandArcherUrl from '../assets/sprites/sand_archer.png';
import smithInfo from '../assets/sprites/raid_smith.json';
import smithUrl from '../assets/sprites/raid_smith.png';
import guardInfo from '../assets/sprites/raid_guard.json';
import guardUrl from '../assets/sprites/raid_guard.png';
import foremanInfo from '../assets/sprites/mine_foreman.json';
import foremanUrl from '../assets/sprites/mine_foreman.png';
import golemInfo from '../assets/sprites/rock_golem.json';
import golemUrl from '../assets/sprites/rock_golem.png';
import minerInfo from '../assets/sprites/miner_goblin.json';
import minerUrl from '../assets/sprites/miner_goblin.png';
import shardArcherInfo from '../assets/sprites/crystal_archer.json';
import shardArcherUrl from '../assets/sprites/crystal_archer.png';
import ferrymanUrl from '../assets/sprites/plague_ferryman.png';
import timeWardenUrl from '../assets/sprites/time_warden.png';

export type Anim = 'stance' | 'move' | 'attack' | 'hit' | 'die' | 'pray'; // pray: 주인공만(무릎 꿇고 기도)
export type Clip = { row: number; col?: number; frames: number; ms: number; loop: 'back_forth' | 'looped' | 'play_once' }; // col: 첫 칸(주인공 pray는 hit 줄의 빈 칸에 들어 있다)
// 주인공을 바닥에서 들어 올리는 높이(m): 3막 퍼레이드에서 가마에 탔을 때(render/parade.ts)
let heroLift = 0;
export const setHeroLift = (y: number) => (heroLift = y);
export type SheetInfo = { cell: number[]; anchor: number[]; ppm: number; cols: number; rows: number; anims: Record<string, Clip> };
// tint: 불빛에 곱하는 고유 색(정예는 특성 색). ring: 정예의 발밑 고리
// halo: 기도하는 자(성기사 그림)의 후광(k = 켜짐 정도 0~1, t = 맥동 시간). hero = 주인공의 「금 간 빛 고리」(고리만, 머리 위)
export type Sprite = { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; info: SheetInfo; anim: Anim; t: number; hp: number; maxHp: number; hitT: number; castT: number; tint: THREE.Color; fall?: number; hang?: { t: number; from: [number, number]; was: boolean }; ring?: THREE.Mesh; halo?: { glow: THREE.Mesh; ring: THREE.Mesh; k: number; t: number; hero?: boolean } };
// 후광: 맥동 주기(초)·빛무리 밝기 범위, 켜지고 꺼지는 시간(초). 고리 밝기 = ring + 맥동의 0.2배(빛무리보다 또렷하게)
export const HALO = { period: 2.6, min: 0.45, max: 0.75, fade: 1.2, ring: 0.75 };
// 주인공 머리 위 고리: y = 발에서 높이(m), broken = 되감기를 막 쓴 밝기 → 다시 쓸 수 있으면 1(그 사이는 차오름)
export const HERO_RING = { y: 1.65, w: 0.7, h: 0.3, broken: 0.15, refill: 0.55 };
const PRAY_LOW = 0.9; // 무릎 꿇은 키 / 대기 키(pray 마지막 칸, 구운 그림에서 잰 값 0.88~0.93 — 대기 자세가 이미 웅크려 있다)
export const heroRingLevel = (cd: number, total: number) => (cd <= 0 ? 1 : HERO_RING.broken + HERO_RING.refill * (1 - cd / total));
export const haloLevel = (t: number) => HALO.min + (HALO.max - HALO.min) * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / HALO.period));
export const CAST_SHOW = 0.35; // 스킬 시전 동작(공격 그림 = 마법사는 cast)을 보여 주는 시간(초)
const RING = new THREE.RingGeometry(0.4, 0.52, 28).rotateX(-Math.PI / 2);
const WHITE = new THREE.Color(1, 1, 1);
const ELITE_SIZE = 1.25;
const KING_TINT = new THREE.Color(0.95, 0.6, 1.35);
const KING_SIZE = 1.5;
// 그림을 키워 그리는 모습: 원본 그림이 작거나(와이번), 시트가 세로 한계에 닿아 더 크게 못 뽑는 보스(약탈자 우두머리)
const SKIN_SIZE: Partial<Record<Skin, number>> = { wyvern: KING_SIZE, treasure: ELITE_SIZE, raider_chief: 1.3, raid_smith: 1.1, raid_guard: 1.35 }; // 대장장이: 시트 한계로 0.9배로 뽑았다 → 키 약 2.6m(굴뚝 끝 2.9m)
const GOLD_TINT = new THREE.Color(1.6, 1.25, 0.35); // 보물 고블린
export const ALLY_TINT = new THREE.Color(0.6, 1.3, 0.75); // 강령술사의 해골 병사: 초록빛

// 주인공 = 부위별 레이어 시트(기사 hero_<레이어>_<단계>.png, 마법사 wizard_…, 궁수 ranger_…, 강령술사 necromancer_…)를 방향마다 heroOrder(뒤에 깔리는 것부터) 순서로 겹친 그림.
// URL만 알고, 그림은 장착할 때 불러온다. 레이어 → 단계를 정하는 장비 부위(lower = 다리·손). 마법사·궁수는 방패(off)가 없다
const HERO_URLS = import.meta.glob(['../assets/sprites/hero_*_*.png', '../assets/sprites/wizard_*_*.png', '../assets/sprites/ranger_*_*.png', '../assets/sprites/necromancer_*_*.png'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const HERO_LAYERS: Record<string, Slot> = { main: 'weapon', head: 'helm', feet: 'boots', lower: 'armor', chest: 'armor', off: 'armor' };
export const HERO_ORDER: string[][] = heroOrder; // FLARE 방향 번호 → 레이어 순서
const PREFIX: Record<HeroClass, string> = { knight: 'hero', wizard: 'wizard', ranger: 'ranger', necromancer: 'necromancer' };
export const layerUrl = (layer: string, g: Gear, cls: HeroClass = 'knight'): string | undefined => HERO_URLS[`../assets/sprites/${PREFIX[cls]}_${layer}_${g[HERO_LAYERS[layer]]}.png`];
const layerImages = new Map<string, Promise<HTMLImageElement>>();
const SHEETS: Record<Kind | Skin, { info: SheetInfo; url: string }> = {
  hero: { info: heroInfo as SheetInfo, url: '' }, // 그림은 setHeroGear가 고른다
  minion: { info: minionInfo as SheetInfo, url: minionUrl },
  warrior: { info: warriorInfo as SheetInfo, url: warriorUrl },
  archer: { info: archerInfo as SheetInfo, url: archerUrl },
  mage: { info: mageInfo as SheetInfo, url: mageUrl },
  king: { info: warriorInfo as SheetInfo, url: warriorUrl }, // 해골 왕 = 전사 그림을 크게·보라색으로
  boss: { info: bossInfo as SheetInfo, url: bossUrl },
  raid_guard: { info: guardInfo as SheetInfo, url: guardUrl }, // 3막 레이드 보스 근위대장(역병에 꺾인 뒤): 기사 레이어를 검게 썩히고 이음매를 핏빛으로, 도끼(tools/guard_knight.py). 한 둘레 커진다. 특수 동작은 render/raidfx.ts guardLive가 기사 동작으로
  king_arm: { info: guardInfo as SheetInfo, url: guardUrl },
  lake_heart: { info: guardInfo as SheetInfo, url: guardUrl }, // 판자는 숨긴다(render.ts) — 3D 심장(heartfx.ts)
  king_plague: { info: guardInfo as SheetInfo, url: guardUrl }, // 빛 2단계 왕의 역병: 그림은 render/kingfx2.ts(검은 국왕 모형) — 판자는 감춘다 // 2회차 국왕의 팔: 그림은 render/kingfx2.ts — 판자는 감춘다
  raid_king: { info: guardInfo as SheetInfo, url: guardUrl }, // 3막 국왕: 그림은 3D 모형(render/kingmodel.ts) — 판자는 감춘다(render.ts)
  raid_smith: { info: smithInfo as SheetInfo, url: smithUrl }, // 3막 레이드 보스 대장장이(tools/boss3d/blacksmith.js). 단계마다 기술 시트로 바꿔 끼우는 것은 render/raidfx.ts
  // 초원·설원의 스킨
  goblin: { info: goblinInfo as SheetInfo, url: goblinUrl },
  goblin_elite: { info: goblinEliteInfo as SheetInfo, url: goblinEliteUrl },
  fire_ant: { info: fireAntInfo as SheetInfo, url: fireAntUrl },
  ice_ant: { info: iceAntInfo as SheetInfo, url: iceAntUrl },
  zombie: { info: zombieInfo as SheetInfo, url: zombieUrl },
  antlion: { info: antlionInfo as SheetInfo, url: antlionUrl },
  wyvern: { info: wyvernInfo as SheetInfo, url: wyvernUrl },
  treasure: { info: goblinInfo as SheetInfo, url: goblinUrl }, // 보물 고블린 = 고블린 그림을 금빛으로
  // 기믹·폐허
  antlion_small: { info: antlionSmallInfo as SheetInfo, url: antlionSmallUrl },
  grave: { info: graveInfo as SheetInfo, url: graveUrl },
  zombie_dark: { info: zombieDarkInfo as SheetInfo, url: zombieDarkUrl },
  plague_villager: { info: plagueInfo as SheetInfo, url: plagueUrl },
  hobgoblin: { info: hobgoblinInfo as SheetInfo, url: hobgoblinUrl },
  hobgoblin_archer: { info: hobgoblinArcherInfo as SheetInfo, url: hobgoblinArcherUrl },
  bone_knight: { info: boneKnightInfo as SheetInfo, url: boneKnightUrl },
  demon: { info: demonInfo as SheetInfo, url: demonUrl },
  fallen_paladin: { info: fallenPaladinInfo as SheetInfo, url: fallenPaladinUrl }, // 타락한 성기사(Hormelz 대검 기사, 배색 C)
  time_warden: { info: timeWardenInfo as SheetInfo, url: timeWardenUrl }, // 시간의 파수꾼(tools/boss3d로 렌더)
  plague_ferryman: { info: ferrymanInfo as SheetInfo, url: ferrymanUrl }, // 역병 걸린 뱃사공(tools/boss3d로 렌더)
  plague_boatman: { info: ferrymanInfo as SheetInfo, url: ferrymanUrl }, // 4구역 사공: 뱃사공 그림을 해골 왕 크기·빛깔로
  raider_chief: { info: chiefInfo as SheetInfo, url: chiefUrl }, // 약탈자 우두머리(tools/boss3d로 렌더)
  raider_goblin: { info: raiderInfo as SheetInfo, url: raiderUrl }, // 뒤틀린 고블린(tools/raider.py)
  swamp_treant: { info: treantInfo as SheetInfo, url: treantUrl }, // 늪 나무 괴물(받은 3D 모델, tools/boss3d/render.py swamp_treant)
  raider_orc: { info: raiderOrcInfo as SheetInfo, url: raiderOrcUrl }, // 약탈자 오크(받은 3D 모델, tools/boss3d/render.py raider_orc)
  rock_golem: { info: golemInfo as SheetInfo, url: golemUrl }, // 바위 괴물(tools/boss3d로 렌더)
  mine_foreman: { info: foremanInfo as SheetInfo, url: foremanUrl }, // 광산 감독관(tools/boss3d로 렌더)
  miner_goblin: { info: minerInfo as SheetInfo, url: minerUrl }, // 광부 고블린(tools/miner.py)
  crystal_archer: { info: shardArcherInfo as SheetInfo, url: shardArcherUrl }, // 결정 궁수(tools/miner.py)
  mummy: { info: mummyInfo as SheetInfo, url: mummyUrl }, // 붕대 망령(tools/temple.py)
  bronze_guard: { info: bronzeInfo as SheetInfo, url: bronzeUrl }, // 청동 해골 수호병(tools/temple.py)
  sand_archer: { info: sandArcherInfo as SheetInfo, url: sandArcherUrl }, // 모래 해골 궁수(tools/temple.py)
  temple_keeper: { info: keeperInfo as SheetInfo, url: keeperUrl }, // 문지기 사제(tools/boss3d로 렌더)
};
let heroWanted = '';
let heroReady: Promise<void> = Promise.resolve(); // 마지막으로 요청한 장비 조합이 입혀질 때
let heroSprite: Sprite | null = null;
const ELEV = THREE.MathUtils.degToRad(30); // 카메라가 내려다보는 각도 = FLARE가 그린 각도
const HIT_SHOW = 0.3; // 피격 동작을 보여줄 시간(초)
const LIFT = 0.01; // 바닥과 같은 높이에서 깜빡이지 않게 살짝 띄운다
// 화면 각도 구간(E부터 45°씩 반시계: E NE N NW W SW S SE) → FLARE 방향 번호.
// FLARE 번호는 맵 기준 나침반이라 화면 기준으로는 0=W 1=NW 2=N 3=NE 4=E 5=SE 6=S 7=SW
const BY_SECTOR = [4, 3, 2, 1, 0, 7, 6, 5];
const textures = new Map<Kind | Skin, THREE.Texture>();
const geometries = new Map<Kind | Skin, THREE.BufferGeometry>();
const PPM = SHEETS.hero.info.ppm; // 모든 시트 공통 30px/m

// 월드에서 바라보는 방향(atan2(dx, dz))을 FLARE 방향 번호로. 카메라는 +x+z 쪽에서 -x-z를 내려다본다.
export function dirIndex(facing: number): number {
  const dx = Math.sin(facing);
  const dz = Math.cos(facing);
  const sector = Math.round(Math.atan2(-(dx + dz), dx - dz) / (Math.PI / 4)); // 화면 (위쪽, 오른쪽) 성분
  return BY_SECTOR[((sector % 8) + 8) % 8];
}

// 동작 시작 후 t초의 프레임 번호. 프레임 n개를 한 번 지나가는 데 ms.
export function frameAt(c: Clip, t: number): number {
  const i = Math.floor((t * 1000 * c.frames) / c.ms);
  if (c.loop === 'play_once') return Math.min(i, c.frames - 1);
  if (c.loop === 'looped' || c.frames < 2) return i % c.frames;
  const period = 2 * (c.frames - 1); // back_forth: 0 → n-1 → 0
  const k = i % period;
  return k < c.frames ? k : period - k;
}

// 화면 범위(카메라 절반 크기, m). 렌더 픽셀 30개 = 1m로 고정해야 스프라이트 텍셀이 화면 픽셀과 1:1로 맞는다.
export function viewHalf(w: number, h: number): [number, number] {
  return [w / 2 / PPM, h / 2 / PPM];
}

// 렌더 픽셀 1개를 화면 픽셀 몇 개로 확대할지(정수배라야 도트가 고르다). short = 화면 짧은 변(CSS px)
// 휴대폰(작고 촘촘한 화면): 짧은 변이 360 렌더 픽셀(약 12m)쯤. PC·태블릿: 세로가 짧은 변이라 같은 기준이면 너무 가까워 보인다 → 560쯤까지 멀리,
// 그리고 어떤 창 크기에서도 400(약 13m)보다 가까워지지 않는다(창을 키우다 1배 → 2배로 튀어 확대돼 보이던 것 — VS Code 안 브라우저처럼 작은 창)
// wide = 휴대폰 기준보다 몇 배 넓게 보이는지(국왕·전경처럼 따로 물러나는 카메라가 두 번 물러나지 않게 render가 나눈다)
export function pixelScale(short: number, dpr: number): { pixel: number; wide: number } {
  const near = Math.max(1, Math.round((short * dpr) / 360));
  const pixel = short < 600 && dpr >= 2 ? near : Math.min(near, Math.ceil((short * dpr) / 560), Math.max(1, Math.floor((short * dpr) / 400)));
  return { pixel, wide: near / pixel };
}

// 발 기준선 위는 세로로 세우고, 아래(발끝·그림자·누운 시체)는 카메라 쪽 바닥에 눕힌 판자.
// 정사영에서 세운 부분은 cos30°, 눕힌 부분은 sin30°만큼 줄어 보이므로 그만큼 늘려 텍셀 크기를 맞춘다.
export function cardGeometry(info: SheetInfo): THREE.BufferGeometry {
  const [cw, ch] = info.cell;
  const [ax, ay] = info.anchor;
  const geo = new THREE.PlaneGeometry(cw / info.ppm, 1, 1, 2); // 정점 3줄: 위, 발 기준선, 아래
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (const i of [0, 1]) {
    pos.setY(i, ay / info.ppm / Math.cos(ELEV));
    pos.setY(2 + i, 0);
    uv.setY(2 + i, 1 - ay / ch);
    pos.setY(4 + i, 0);
    pos.setZ(4 + i, (ch - ay) / info.ppm / Math.sin(ELEV));
  }
  geo.translate((cw / 2 - ax) / info.ppm, LIFT, 0);
  return geo;
}

// 도트 그림용 질감: 가까운 텍셀 그대로, 밉맵 없음
export async function loadSheet(url: string): Promise<THREE.Texture> {
  return pixelated(await new THREE.TextureLoader().loadAsync(url));
}

function pixelated<T extends THREE.Texture>(tex: T): T {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 원색 외형: 특출난 전설(UNIQUES의 look)을 입은 부위 → 그 색. layers: 전설 무기가 바꾸는 레이어 → 시트 이름(null = 그리지 않음)
export type Looks = Partial<Record<Slot, string>> & { layers?: Record<string, string | null>; big?: true; horns?: true }; // big: 거인의 칼(무기 레이어를 키운다), horns: 정예 사냥꾼의 가면(투구 양옆에 뿔)
const ELEM_SHEET = ['fire', 'frost', 'bolt', 'void']; // 마법사 탭 0~3 → wizard_main_elem<색>(tools/sprites.py LEGEND_LAYERS)
// 전설 무기의 레이어(설계 2026-11-20): 칼리버X = 츠바이헨더·방패 없음, 엘리멘탈 스태프 = 마지막 속성 색, 두개골 = 4단계 로드 + 해골 구슬, 천둥새 = 번개 장궁
const RACK_LAYERS: Record<RackWeapon, Record<string, string | null>> = { greatsword: { main: 'hero_main_rack_sword', off: null }, spear: { main: 'hero_main_rack_spear', off: null }, axe: { main: 'hero_main_rack_axe', off: null }, hammer: { main: 'hero_main_rack_hammer', off: null } }; // 대장간 진열대: 지금 든 무기(쇳물 빛 롱소드·깃발 없는 창·양날 도끼·짧은 대장장이 망치 — tools/sprites.py), 무기가 자꾸 바뀌니 방패는 늘 뺀다
const LEGEND_LAYERS: Partial<Record<UniqueId, (elem: number, rack: RackWeapon) => Record<string, string | null>>> = {
  rack: (_e, k) => RACK_LAYERS[k],
  caliburx: () => ({ main: 'hero_main_caliburx', off: null }),
  powderHammer: () => ({ main: 'hero_main_hammer', off: null }),
  boomerang: () => ({ main: 'hero_main_axe' }), // 한손 도끼(FLARE hand_axe), 방패는 그대로
  twinBows: () => ({ off: 'ranger_off_twin' }), // 왼손에 둘째 장궁(좌우 대칭 방향을 뒤집은 그림)
  wellScepter: () => ({ main: 'wizard_main_well' }), // 물빛 보석 + 떨어지는 물방울
  plagueStaff: () => ({ off: 'necromancer_off_plague' }), // 왼손 위 독기 해골
  bannerSpear: () => ({ main: 'hero_main_spear', off: null }), // 장대 + 창날·원정대 깃발(tools/sprites.py spearhead) // 양손 망치(FLARE maul + 잉걸불 빛)
  elemStaff: (e) => ({ main: `wizard_main_elem${ELEM_SHEET[e] ?? 'base'}` }),
  graveSkull: () => ({ main: 'necromancer_main_4', off: 'necromancer_off_skull' }),
  stormBow: () => ({ main: 'ranger_main_storm' }),
  wallBow: () => ({ main: 'ranger_main_wall' }), // 강철 짧은 활 + 나무 개머리(FLARE엔 석궁이 없다)
  fireworks: () => ({ main: 'wizard_main_fireworks' }), // 리본 감긴 자루 + 폭죽 셋, 심지 불꽃
  momentBlade: () => ({ main: 'hero_main_3' }), // 찰나의 검: 4단계여도 롱소드(3단계 그림)를 푸르게 물들여 든다
  hunterWeapon: () => ({ main: '%_main_hunter' }), // 정예 사냥꾼의 무기: 직업별 검붉은 무기 + 뼈 발톱(%는 heroSheet가 직업 접두어로)
};
// 벼림으로 칼을 강화한 동안은 무기 색이 강화 색(전설 원색보다 먼저)
export function looksOf(w: Pick<World, 'mods'> & Partial<Pick<World, 'edge' | 'elem' | 'bigT' | 'rack'>>): Looks {
  const out: Looks = {};
  for (const s of SLOTS) {
    const u = uniqueOf({ affixes: w.mods[s] });
    if (u && UNIQUES[u].look && u !== 'hunterWeapon') out[s] = UNIQUES[u].look; // 사냥꾼 무기는 색까지 구운 그림(물들이면 뼈 발톱도 붉어진다)
    if (u && LEGEND_LAYERS[u]) out.layers = { ...out.layers, ...LEGEND_LAYERS[u]!(w.elem ?? -1, w.rack?.weapon ?? 'greatsword') };
    if (u === 'hunterHelm') out.horns = true;
  }
  if (w.edge?.kind) out.weapon = EDGE_COLOR[w.edge.kind];
  if (w.bigT) out.big = true;
  return out;
}
export const heroKey = (g: Gear, cls: HeroClass, looks: Looks) => JSON.stringify([g, cls, looks]);

// 레이어 그림을 원색으로: 'color' 합성(명암은 그대로, 색상·채도만 바꿈) 뒤 원래 그림의 투명도로 잘라낸다. url + 색마다 한 번
const TINT_LIFT = 0.3;
const tintedLayers = new Map<string, Promise<HTMLCanvasElement>>();
function tinted(url: string, color: string): Promise<HTMLCanvasElement> {
  const key = `${url}|${color}`;
  if (!tintedLayers.has(key))
    tintedLayers.set(
      key,
      layerImages.get(url)!.then((img) => {
        const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
        const x = c.getContext('2d')!;
        x.drawImage(img, 0, 0);
        x.globalCompositeOperation = 'color';
        x.fillStyle = color;
        x.fillRect(0, 0, c.width, c.height);
        x.globalCompositeOperation = 'screen'; // 어두운 그림(가죽 두건·활)은 'color'만으론 색이 안 묻어 그 색 쪽으로 살짝 밝힌다
        x.globalAlpha = TINT_LIFT;
        x.fillRect(0, 0, c.width, c.height);
        x.globalAlpha = 1;
        x.globalCompositeOperation = 'destination-in';
        x.drawImage(img, 0, 0);
        return c;
      }),
    );
  return tintedLayers.get(key)!;
}

// 장비 조합의 주인공 시트: 레이어 그림을 행(동작 × 방향)마다 그 방향의 순서로 겹친다. 원색 전설을 입은 부위의 레이어는 물들인다.
// ponytail: 조합은 캐시하지 않는다(256가지 × 15MB). 갈아입을 때마다 수 ms 다시 그린다
async function heroSheet(g: Gear, cls: HeroClass, looks: Looks): Promise<THREE.Texture> {
  const info = SHEETS.hero.info;
  const imgs: Record<string, CanvasImageSource> = {};
  await Promise.all(
    Object.keys(HERO_LAYERS).map(async (l) => {
      const over = looks.layers?.[l];
      const url = over === undefined ? layerUrl(l, g, cls) : over ? HERO_URLS[`../assets/sprites/${over.replace('%', PREFIX[cls])}.png`] : undefined;
      if (!url) return; // 그 직업에 없는 레이어(또는 전설 무기가 지운 방패)
      if (!layerImages.has(url)) layerImages.set(url, new THREE.ImageLoader().loadAsync(url));
      const color = over && l !== 'main' ? undefined : looks[HERO_LAYERS[l]]; // 전설이 덧댄 왼손 그림(해골·둘째 활)은 갑옷 색으로 물들이지 않는다
      imgs[l] = color ? await tinted(url, color) : await layerImages.get(url)!;
    }),
  );
  if (looks.big && imgs.main) imgs.main = enlarged(imgs.main as HTMLCanvasElement, info);
  if (looks.horns && imgs.head) imgs.head = horned(imgs.head as HTMLCanvasElement, info);
  const [w, ch] = [info.cols * info.cell[0], info.cell[1]];
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: info.rows * ch });
  const ctx = canvas.getContext('2d')!;
  for (let r = 0; r < info.rows; r++) for (const l of HERO_ORDER[r % 8]) if (imgs[l]) ctx.drawImage(imgs[l], 0, r * ch, w, ch, 0, r * ch, w, ch);
  return pixelated(new THREE.CanvasTexture(canvas));
}

// 정예 사냥꾼의 가면: 투구 레이어의 칸마다 머리 윤곽 꼭대기 양옆에 바깥으로 휘어 올라가는 뿔(물들인 뒤라 뿔은 뼈 색 그대로). 쓰러지는 줄은 누워 있어 뺀다
// HORN = 왼쪽 뿔의 픽셀([dx, dy, 끝 쪽이면 1]): 머리 꼭대기에서 HORN_DOWN줄 아래 줄의 왼쪽 끝 기준. 오른쪽은 좌우를 뒤집는다(맨 꼭대기 기준이면 떠 보였다)
const HORN: [number, number, number][] = [[0, 0, 0], [-1, 0, 0], [-1, -1, 0], [-2, -1, 0], [-2, -2, 0], [-3, -2, 1], [-3, -3, 1], [-3, -4, 1], [-2, -5, 1]];
const HORN_DOWN = 3;
const HORN_COLOR = ['#6e5a40', '#e6d8b8']; // 뿌리, 끝
const HORN_ROWS = 32; // 이 줄부터는 die(누워 있다)
const hornedLayers = new WeakMap<CanvasImageSource, HTMLCanvasElement>();
function horned(img: CanvasImageSource & { width: number; height: number }, info: SheetInfo): HTMLCanvasElement {
  const done = hornedLayers.get(img);
  if (done) return done;
  const [cw, ch] = info.cell;
  const out = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const x = out.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0);
  for (let r = 0; r * ch < img.height && r < HORN_ROWS; r++)
    for (let c = 0; c * cw < img.width; c++) {
      const e = headEdge(x.getImageData(c * cw, r * ch, cw, ch).data, cw, ch, HORN_DOWN);
      if (!e) continue;
      const [x0, y0, x1] = [c * cw + e[0], r * ch + e[1], c * cw + e[2]];
      for (const [dx, dy, tip] of HORN) {
        x.fillStyle = HORN_COLOR[tip];
        x.fillRect(x0 + dx, y0 + dy, 1, 1);
        x.fillRect(x1 - dx, y0 + dy, 1, 1);
      }
    }
  hornedLayers.set(img, out);
  return out;
}
// 칸 안 불투명 픽셀의 맨 윗줄에서 down줄 아래(그림 밑을 넘으면 맨 아랫줄)의 [왼쪽 끝, 줄, 오른쪽 끝]. 비었으면 null
export function headEdge(px: Uint8ClampedArray, w: number, h: number, down: number): [number, number, number] | null {
  const on = (x: number, y: number) => px[(y * w + x) * 4 + 3] >= 128;
  const rows = [...Array(h).keys()].filter((y) => [...Array(w).keys()].some((x) => on(x, y)));
  if (!rows.length) return null;
  const y = rows.find((r) => r >= rows[0] + down) ?? rows[rows.length - 1];
  const xs = [...Array(w).keys()].filter((x) => on(x, y));
  return [xs[0], y, xs[xs.length - 1]];
}

// 칼자루: 칸 안에서 (cx, cy)(몸 중심)에 가장 가까운 불투명 픽셀. 무기가 없으면 null
export function gripOf(px: Uint8ClampedArray, w: number, h: number, cx: number, cy: number): [number, number] | null {
  let best: [number, number] | null = null;
  let bd = Infinity;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] < 128) continue;
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < bd) [bd, best] = [d, [x, y]];
    }
  return best;
}
// 거인의 칼: 무기 레이어를 칸마다 칼자루를 중심으로 BIG_WEAPON배 키운다(칸 밖은 잘린다). 그림마다 한 번
const BIG_WEAPON = 3; // 정수배여야 도트가 토막 나지 않는다
const BODY_Y = 24; // 몸 중심 = 발 기준점에서 이만큼 위(px)
const bigLayers = new WeakMap<CanvasImageSource, HTMLCanvasElement>();
function enlarged(img: CanvasImageSource & { width: number; height: number }, info: SheetInfo): HTMLCanvasElement {
  const done = bigLayers.get(img);
  if (done) return done;
  const [cw, ch] = info.cell;
  const src = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const sx = src.getContext('2d', { willReadFrequently: true })!;
  sx.drawImage(img, 0, 0);
  const out = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const ox = out.getContext('2d')!;
  ox.imageSmoothingEnabled = false;
  for (let r = 0; r * ch < img.height; r++)
    for (let c = 0; c * cw < img.width; c++) {
      const g = gripOf(sx.getImageData(c * cw, r * ch, cw, ch).data, cw, ch, info.anchor[0], info.anchor[1] - BODY_Y);
      if (!g) continue;
      const [gx, gy] = [c * cw + g[0], r * ch + g[1]];
      ox.save();
      ox.beginPath();
      ox.rect(c * cw, r * ch, cw, ch);
      ox.clip();
      ox.translate(gx, gy);
      ox.scale(BIG_WEAPON, BIG_WEAPON);
      ox.drawImage(src, c * cw, r * ch, cw, ch, c * cw - gx, r * ch - gy, cw, ch);
      ox.restore();
    }
  bigLayers.set(img, out);
  return out;
}

export async function loadSprites() {
  await Promise.all((Object.keys(SHEETS) as (Kind | Skin)[]).filter((k) => k !== 'hero').map(async (k) => textures.set(k, await loadSheet(SHEETS[k].url))));
}

// 장비 조합의 주인공 시트로 바꾼다. 불러오는 동안은 이전 외형, 여러 번 바뀌면 마지막 요청만 적용
export function setHeroGear(g: Gear, cls: HeroClass = 'knight', looks: Looks = {}): Promise<void> {
  const key = heroKey(g, cls, looks);
  if (key !== heroWanted) {
    heroWanted = key;
    heroReady = applyHeroGear({ ...g }, cls, { ...looks }, key);
  }
  return heroReady;
}

async function applyHeroGear(g: Gear, cls: HeroClass, looks: Looks, key: string) {
  const tex = await heroSheet(g, cls, looks);
  if (heroWanted !== key) return tex.dispose();
  textures.get('hero')?.dispose();
  textures.set('hero', tex);
  if (!heroSprite) return;
  const old = heroSprite.mat.map!;
  const map = tex.clone();
  map.repeat.copy(old.repeat);
  map.offset.copy(old.offset);
  heroSprite.mat.map = map;
  old.dispose();
}

// 보관함 인형: 정면을 보고 선 주인공(지금 장비)을 PORTRAIT 영역만 scale배로. 칸 위치는 이 영역 기준(hud)
export const PORTRAIT = { dir: 6, x: 22, y: 24, w: 56, h: 60 }; // 칸 안 픽셀(머리 ≈ y 28–43, 발 ≈ 81)
// HUD 소환수 초상화: 정면으로 서 있는 첫 칸에서 머리·어깨(발 기준점 위 48px, 20px 정사각형)를 px 크기의 CSS 배경으로
export function paintPortrait(el: HTMLElement, e: Entity, px: number) {
  const { info, url } = SHEETS[e.skin ?? e.kind];
  const k = px / 20;
  const [x, y] = [info.anchor[0] - 10, PORTRAIT.dir * info.cell[1] + info.anchor[1] - 48];
  Object.assign(el.style, { backgroundImage: `url(${url})`, backgroundSize: `${info.cols * info.cell[0] * k}px ${info.rows * info.cell[1] * k}px`, backgroundPosition: `${-x * k}px ${-y * k}px` });
}
export function drawHeroPortrait(c: HTMLCanvasElement, scale: number) {
  const src = textures.get('hero')?.image as HTMLCanvasElement | undefined;
  if (!src) return;
  const { cell, anims } = SHEETS.hero.info;
  const { dir, x, y, w, h } = PORTRAIT;
  Object.assign(c, { width: w * scale, height: h * scale });
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, x, (anims.stance.row + dir) * cell[1] + y, w, h, 0, 0, w * scale, h * scale);
}
// 저장 슬롯 미리보기: 그 판의 장비로 시트를 따로 구워 보관함 인형과 같은 모습을 그린다(게임 속 주인공 시트는 건드리지 않는다)
// 인형 영역(PORTRAIT)은 긴 무기 끝을 자르므로, 정면 칸 전체에서 그림이 있는 곳만 잘라 scale배로
export async function drawSavedPortrait(c: HTMLCanvasElement, g: Gear, cls: HeroClass, looks: Looks, scale: number) {
  const tex = await heroSheet(g, cls, looks);
  const { cell, anims } = SHEETS.hero.info;
  const cut = Object.assign(document.createElement('canvas'), { width: cell[0], height: cell[1] });
  const cx = cut.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(tex.image as HTMLCanvasElement, 0, (anims.stance.row + PORTRAIT.dir) * cell[1], cell[0], cell[1], 0, 0, cell[0], cell[1]);
  tex.dispose();
  const a = cx.getImageData(0, 0, cell[0], cell[1]).data;
  let [x0, y0, x1, y1] = [cell[0], cell[1], -1, -1];
  for (let i = 3; i < a.length; i += 4) {
    if (!a[i]) continue;
    const [x, y] = [((i - 3) / 4) % cell[0], Math.floor((i - 3) / 4 / cell[0])];
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  }
  if (x1 < 0) return;
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
  Object.assign(c, { width: w * scale, height: h * scale });
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cut, x0, y0, w, h, 0, 0, w * scale, h * scale);
}

export function makeSprite(e: Entity): Sprite {
  const key = e.skin ?? e.kind;
  const info = SHEETS[key].info;
  if (!geometries.has(key)) geometries.set(key, cardGeometry(info));
  const geo = geometries.get(key)!;
  const map = textures.get(key)!.clone(); // 이미지는 공유, 프레임 위치(offset)만 캐릭터별
  map.repeat.set(1 / info.cols, 1 / info.rows);
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.y = Math.PI / 4; // 카메라(+x+z) 쪽을 향한다
  mesh.scale.setScalar((e.elite || e.kind === 'king' ? (e.kind === 'king' ? KING_SIZE : ELITE_SIZE) : 1) * (e.skin ? (SKIN_SIZE[e.skin] ?? 1) : 1));
  const s: Sprite = { mesh, mat, info, anim: 'stance', t: 0, hp: e.hp, maxHp: e.maxHp, hitT: 0, castT: 0, tint: e.kind === 'king' ? KING_TINT : e.skin === 'treasure' ? GOLD_TINT : WHITE };
  if (e.eliteKind) {
    // 정예: 특성 색으로 물들이고, 어두운 곳에서도 보이게 발밑에 빛나는 고리(불빛을 받지 않는다)
    const c = new THREE.Color(ELITE_KINDS[e.eliteKind].color);
    s.tint = e.eliteKind === 'blackened' ? new THREE.Color(0.3, 0.22, 0.38) : new THREE.Color(1, 1, 1).lerp(c, 0.65).multiplyScalar(1.5); // 검게 물든 정예는 어둡게(고리만 보랏빛)
    s.ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    s.ring.position.y = 0.03;
    s.ring.renderOrder = 1; // 바닥 다음, 캐릭터 전에
    mesh.add(s.ring);
  }
  attachHalo(s, e);
  if (e.kind === 'hero') heroSprite = s;
  return s;
}

// 원정대 병사(원정대 깃발창): 고정 장비(사슬 갑옷·숏소드)를 입힌 기사 시트의 판자. 시트는 처음 부를 때 한 번 만들고, 그동안은 지금 주인공 시트
let soldierTex: Promise<THREE.Texture> | null = null;
export function soldierSprite(a: Entity, sheet?: Promise<THREE.Texture>): Sprite {
  const info = SHEETS.hero.info;
  if (!geometries.has('hero')) geometries.set('hero', cardGeometry(info));
  const map = textures.get('hero')!.clone();
  map.repeat.set(1 / info.cols, 1 / info.rows);
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, toneMapped: false });
  const mesh = new THREE.Mesh(geometries.get('hero')!, mat);
  mesh.rotation.y = Math.PI / 4;
  const tex = sheet ?? (soldierTex ??= heroSheet({ weapon: 2, armor: 3, helm: 3, boots: 2 }, 'knight', {}));
  void tex.then((t) => {
    const old = mat.map!;
    const m = t.clone();
    m.repeat.copy(old.repeat);
    m.offset.copy(old.offset);
    mat.map = m;
    mat.needsUpdate = true;
    old.dispose();
  });
  return { mesh, mat, info, anim: 'stance', t: 0, hp: a.hp, maxHp: a.maxHp, hitT: 0, castT: 0, tint: SOLDIER_TINT };
}
const SOLDIER_TINT = new THREE.Color(0.85, 0.95, 1.2); // 원정대의 푸른빛
// 검은 기사단(역병 루트 검은 판 — 해골 소환): 검은 기사 시트를 작게(DARKV.bones.size). 시트를 받기 전엔 주인공 시트
let knightTex: Promise<THREE.Texture> | null = null;
export function blackKnightSprite(a: Entity): Sprite {
  const s = soldierSprite(a, (knightTex ??= loadSheet(bkUrl)));
  s.mesh.scale.setScalar(DARKV.bones.size);
  s.tint = new THREE.Color(1.9, 1.45, 1.45); // 어두운 시트가 불빛·체력 그늘에 묻히지 않게 밝힌다
  return s;
}

// 잔상(마법사): 지금 주인공 시트를 복제한 반투명 판자. 주인공 판자로 기억하지 않고, 후광·고리도 달지 않는다
// 다른 직업 주인공 시트(「다른 시간의 메아리」 잔상): 직업마다 3단계 장비로 한 번 굽는다. 아직이면 null(굽기 시작)
const echoSheets = new Map<HeroClass, THREE.Texture | null>();
export function echoTexture(cls: HeroClass): THREE.Texture | null {
  if (!echoSheets.has(cls)) {
    echoSheets.set(cls, null);
    void heroSheet({ weapon: 3, armor: 3, helm: 3, boots: 3 }, cls, {}).then((t) => echoSheets.set(cls, t));
  }
  return echoSheets.get(cls) ?? null;
}
export function ghostSprite(hero: Entity, sheet?: THREE.Texture): Sprite {
  const info = SHEETS.hero.info;
  if (!geometries.has('hero')) geometries.set('hero', cardGeometry(info));
  const map = (sheet ?? textures.get('hero')!).clone();
  map.repeat.set(1 / info.cols, 1 / info.rows);
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(geometries.get('hero')!, mat);
  mesh.rotation.y = Math.PI / 4;
  return { mesh, mat, info, anim: 'stance', t: 0, hp: hero.hp, maxHp: hero.maxHp, hitT: 0, castT: 0, tint: WHITE };
}

// 후광 그림 두 장(64×64, 테스트 환경엔 캔버스가 없어 픽셀을 직접 계산): 검붉은 빛무리, 금 간 금빛 고리
const haloTextures = { glow: null as THREE.DataTexture | null, ring: null as THREE.DataTexture | null };
export function haloTexture(paint: (u: number, v: number) => [number, number, number, number]): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) data.set(paint(((x + 0.5) / n) * 2 - 1, ((y + 0.5) / n) * 2 - 1), (y * n + x) * 4);
  const t = new THREE.DataTexture(data, n, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const glowPaint = (u: number, v: number): [number, number, number, number] => {
  const r = Math.hypot(u, v);
  const a = Math.max(0, 1 - r) ** 1.6; // 가운데가 밝고 가장자리 0
  const hot = Math.max(0, 1 - r * 2); // 가운데만 주황
  return [200 + 55 * hot, 40 + 80 * hot, 20 + 20 * hot, Math.round(255 * a)];
};
const ringPaint = (u: number, v: number): [number, number, number, number] => {
  const deg = ((Math.atan2(v, u) * 180) / Math.PI + 360) % 360; // DataTexture 0번 줄 = 아래 → v가 클수록 위, 화면 위 = 90°
  const broken = deg > 170 && deg < 200; // 금 간 자리 둘(170°~200°, 330°~345°)
  const broken2 = deg > 330 && deg < 345;
  const a = broken || broken2 ? 0 : Math.max(0, 1 - Math.abs(Math.hypot(u, v) - 0.78) / 0.2);
  return [255, 228, 150, Math.round(255 * a * a)]; // 붉은 바닥에 묻히지 않게 금빛 쪽으로
};
export const ringTexture = () => (haloTextures.ring ??= haloTexture(ringPaint)); // 엔딩에서 떨어지는 고리
export const COS30 = Math.cos(Math.PI / 6); // 세운 판자는 화면에서 cos30°로 줄어 보인다(cardGeometry와 같은 보정)

export function attachHalo(s: Sprite, e: Entity) {
  if (e.skin !== 'fallen_paladin' && e.kind !== 'hero') return;
  haloTextures.glow ??= haloTexture(glowPaint);
  haloTextures.ring ??= haloTexture(ringPaint);
  const plate = (map: THREE.Texture, w: number, h: number, y: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h / COS30), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    m.position.set(0, y / COS30, -0.05); // 그림 바로 뒤
    m.renderOrder = 1;
    s.mesh.add(m);
    return m;
  };
  // 크기·높이는 화면에서 본 m(키 약 1.7m): 빛무리는 몸 가운데, 고리는 머리 뒤
  if (e.kind === 'hero') s.halo = { glow: plate(haloTextures.glow, 0, 0, 0), ring: plate(haloTextures.ring, HERO_RING.w, HERO_RING.h, HERO_RING.y), k: 0, t: 0, hero: true }; // 빛무리 없이 고리만(벗고 있으면 heroRing 0이라 꺼져 있다)
  else s.halo = { glow: plate(haloTextures.glow, 2.0, 2.2, 1.1), ring: plate(haloTextures.ring, 0.8, 0.36, 1.62), k: 0, t: 0 }; // 고리 높이는 updateHalo가 장면마다 머리 자리로
}

// 머리 자리표(tools/sprites.py knight_heads): 동작 → 방향 → 프레임 → 발 기준 화면 m (x 오른쪽, y 위)
export const HEADS = fallenPaladinHeads as Record<string, number[][][]>;

// 성소 5층: 후광 밝기 = 켜진 성소 비율(고리가 깨지면 0). 그 밖에서는 1
let haloGoal = 1;
export const setHaloGoal = (k: number) => (haloGoal = k);
// 주인공 고리 밝기(heroRingLevel, 안 쓰고 있으면 0)
let heroRing = 0;
export const setHeroRing = (k: number) => (heroRing = k);
function updateHalo(h: NonNullable<Sprite['halo']>, dead: boolean, dt: number, anim: Anim, dir: number, f: number) {
  h.t += dt;
  const [hx, hy] = h.hero ? [0, HERO_RING.y * (anim === 'pray' ? 1 - (1 - PRAY_LOW) * Math.min(1, f / 4) : 1)] : (HEADS[anim]?.[dir]?.[f] ?? [0, 1.62]); // 꿇으면 고리도 내려온다
  h.ring.position.set(hx, hy / COS30, -0.05); // 고리는 머리를 따라간다(쓰러지면 꺼진다)
  const goal = dead ? 0 : h.hero ? heroRing : haloGoal;
  if (h.hero && goal < h.k - 0.5) h.k = goal; // 되감기를 쓴 순간: 고리가 단번에 깨진다
  h.k = h.k > goal ? Math.max(goal, h.k - dt / HALO.fade) : Math.min(goal, h.k + dt / HALO.fade);
  const level = haloLevel(h.t) * h.k;
  (h.glow.material as THREE.MeshBasicMaterial).opacity = level;
  (h.ring.material as THREE.MeshBasicMaterial).opacity = h.k * (HALO.ring + 0.2 * haloLevel(h.t));
  h.glow.visible = !h.hero && h.k > 0;
  h.ring.visible = h.k > 0;
}

// interval: 이 캐릭터의 휘두르기 시간(주인공은 무기마다 다름)
// 3막 엔딩 연출: 주인공 그림만 바꾼다(sim은 그대로). kneel = 쓰러짐(die) 앞 칸에 멈춰 무릎 꿇은 모습, fall = 쓰러짐을 처음부터
// 무릎 꿇고 기도: 주인공 시트의 pray(tools/weary_walk.py pray-render·pray-bake). 시트에 없으면 쓰러짐 앞 칸(KNEEL_FRAME)으로 대신한다
export const KNEEL_FRAME = 2;
const KNEEL_STEP = 0.6; // 무릎 꿇기: 쓰러짐 앞 칸을 한 칸에 이만큼(초)씩 천천히 — 급하게 꿇지 않게
let heroPose: 'kneel' | 'fall' | null = null;
export const setHeroPose = (p: 'kneel' | 'fall' | null) => (heroPose = p);
let heroDark = 0; // 0 → 1: 주인공이 검게 물든다(포기한다 엔딩)
export const setHeroDark = (k: number) => (heroDark = k);
export const heroDarkness = () => heroDark;
export function updateSprite(s: Sprite, e: Entity, dt: number, interval: number) {
  if (e.hp < s.hp && e.maxHp === s.maxHp && e.state !== 'attack') s.hitT = HIT_SHOW; // 갑옷 교체로 줄어든 것은 맞은 것이 아니다
  s.hp = e.hp;
  s.maxHp = e.maxHp;
  s.hitT -= dt;
  s.castT -= dt;
  const casting = s.castT > 0 && e.state !== 'dead';
  const pose = e.kind === 'hero' && e.id === 0 ? heroPose : null;
  const pray = pose === 'kneel' && !!s.info.anims.pray;
  const down = !pose && e.fallT && e.stunT > 0 && e.state !== 'dead' ? e.fallT : 0; // 넘어짐(대지): 쓰러지는 그림을 넘어지는 데 빌려 쓴다
  const anim = pray ? 'pray' : pose || down ? 'die' : casting ? 'attack' : animFor(e, s.hitT);
  if (anim !== s.anim) {
    s.anim = anim;
    s.t = 0;
  }
  s.t += anim === 'move' ? (dt * STATS[e.kind].speed) / STATS.hero.speed : dt; // 느린 몬스터는 걸음도 느리게
  const c = s.info.anims[anim];
  // 공격 프레임은 sim의 휘두르기 진행도에 맞춘다(스킬 시전은 시전 시간에 맞춘다)
  const f = down ? downFrame(c.frames, down - e.stunT, e.stunT) : pray ? frameAt(c, s.t) : pose === 'kneel' ? Math.min(KNEEL_FRAME, c.frames - 1, Math.floor(s.t / KNEEL_STEP)) : casting ? Math.min(c.frames - 1, Math.floor((1 - s.castT / CAST_SHOW) * c.frames)) : anim === 'attack' ? Math.min(c.frames - 1, Math.floor((e.attackT / interval) * c.frames)) : frameAt(c, s.t);
  const row = c.row + dirIndex(e.facing);
  s.mat.map!.offset.set((f + (c.col ?? 0)) / s.info.cols, 1 - (row + 1) / s.info.rows);
  // 광산: 허공에 떨어진 몬스터는 아래로 떨어지며 사라지고, 매달린 정예·보스는 hangPose
  if (e.fell) s.fall = (s.fall ?? 0) + dt;
  s.mesh.position.set(e.x, e.fell ? -Math.min(30, 4.9 * s.fall! ** 2) : e.id === 0 ? heroLift : down ? downLift(down - e.stunT) : 0, e.z);
  hangPose(s, e, dt);
  // 시체는 벽보다 뒤, 산 캐릭터보다 먼저 그리고 깊이를 남기지 않는다 → 그 뒤를 지나가는 캐릭터를 가리지 않는다
  const dead = e.state === 'dead';
  s.mesh.renderOrder = dead ? 1 : 2;
  s.mat.depthWrite = !dead;
  if (s.ring) s.ring.visible = !dead;
  if (s.halo) updateHalo(s.halo, dead, dt, anim, dirIndex(e.facing), f);
}

// 광산: 다리가 꺼져 매달린 정예·보스(sim은 이미 낭떠러지 끝에 옮겨 두었다). 그림 없이 높이만으로:
// 꺼진 자리에서 아래로 빠졌다가(drop초) → 낭떠러지 끝 아래에서 솟아 가장자리를 붙잡고(grab초) → 매달려 있다가 → 땅으로 기어오른다(climb초, 살짝 넘어오는 호)
const HANG = { y: -0.9, drop: 0.22, grab: 0.25, deep: -2, climb: 0.35, hop: 0.3 };
function hangPose(s: Sprite, e: Entity, dt: number) {
  if (e.state === 'dead' && s.hang?.was) {
    // 매달린 채 쓰러졌다: 붙잡은 데서 그대로 떨어진다
    s.hang.t = Math.max(s.hang.t, HANG.drop + HANG.grab) + dt;
    s.mesh.position.y = HANG.y - Math.min(30, 4.9 * (s.hang.t - HANG.drop - HANG.grab) ** 2);
    return;
  }
  const hanging = !!e.hangT && e.state !== 'dead';
  if (hanging && !s.hang?.was) s.hang = { t: 0, from: [s.mesh.userData.lastX ?? e.x, s.mesh.userData.lastZ ?? e.z], was: true };
  else if (!hanging && s.hang?.was) s.hang = { t: 0, from: [s.mesh.userData.lastX ?? e.x, s.mesh.userData.lastZ ?? e.z], was: false };
  const h = s.hang;
  const p = s.mesh.position;
  if (h) {
    h.t += dt;
    const ease = (k: number) => 1 - (1 - Math.min(1, k)) ** 2;
    if (h.was && h.t < HANG.drop) p.set(h.from[0], -18 * h.t ** 2, h.from[1]);
    else if (h.was) p.y = HANG.deep + (HANG.y - HANG.deep) * ease((h.t - HANG.drop) / HANG.grab);
    else if (h.t < HANG.climb) {
      const k = h.t / HANG.climb;
      p.set(h.from[0] + (e.x - h.from[0]) * ease(k), HANG.y * (1 - ease(k)) + HANG.hop * Math.sin(Math.PI * k), h.from[1] + (e.z - h.from[1]) * ease(k));
    } else s.hang = undefined;
  }
  s.mesh.userData.lastX = p.x;
  s.mesh.userData.lastZ = p.z;
}

// 넘어짐: DOWN.fly초 동안 튕겨 오르며 쓰러지고(die 0 → 마지막 앞 칸), 그 칸에 누워 있다가, 남은 DOWN.rise초에 거꾸로 일어난다
export const DOWN = { fly: 0.4, rise: 0.4, lift: 0.55 };
export function downFrame(frames: number, past: number, left: number): number {
  const lie = Math.max(0, frames - 2); // 마지막 칸(완전히 쓰러져 사라지는 칸)은 쓰지 않는다
  if (past < DOWN.fly) return Math.min(lie, Math.floor((past / DOWN.fly) * (lie + 1)));
  if (left < DOWN.rise) return Math.min(lie, Math.floor((left / DOWN.rise) * (lie + 1)));
  return lie;
}
const downLift = (past: number) => (past < DOWN.fly ? DOWN.lift * 4 * (past / DOWN.fly) * (1 - past / DOWN.fly) : 0);

function animFor(e: Entity, hitT: number): Anim {
  if (e.state === 'dead') return 'die';
  if (e.state === 'attack') return 'attack';
  if (hitT > 0) return 'hit';
  return e.state === 'move' ? 'move' : 'stance';
}
