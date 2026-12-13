// 화면 위 HTML: 체력·경험치·레벨, 물약·스킬·장비 칸, 대상·보스 체력바, 층 제목, 알림, 배너. 게임 상태를 읽어 그리기만 한다.
import { stitchState } from './sim/stitch';
import { act2Land, SKINS } from './sim/rules';
import { BLIGHT, darkOn, fifthSkill, kingOn, kingSlot } from './sim/blight';
import { recoiling, running, sandLeft, TIME } from './sim/timelegends';
import { GIFT, GIFT_END, giftCount, hasGift, LIGHT_GIFT_TEXT, LIGHT_GIFTS, PLAGUE_MAX } from './sim/loop2';
import { answerReady, LIGHT, potionMax } from './sim/light';
import gearIcons from './assets/sprites/gear_icons.png';
import wizardGearIcons from './assets/sprites/wizard_gear_icons.png';
import rangerGearIcons from './assets/sprites/ranger_gear_icons.png';
import potionIcon from './assets/sprites/potion_icon.png';
import anvilImg from './assets/sprites/anvil.png';
import { SMITH, smithState } from './sim/blacksmith';
import hammerImg from './assets/sprites/smith_hammer.png';
import runesUrl from './assets/sprites/runes.png';
import runesInfo from './assets/sprites/runes.json';
import skillIcons from './assets/sprites/skill_icons.png';
import knightPortrait from './assets/sprites/portrait_hero.png';
import wizardPortrait from './assets/sprites/portrait_wizard.png';
import rangerPortrait from './assets/sprites/portrait_ranger.png';
import necroPortrait from './assets/sprites/portrait_necromancer.png';
import { renderer } from './render/render';
import { edgeLeft } from './render/edge';
import { prayer } from './render/prayer';
import { drawHeroPortrait, drawSavedPortrait, looksOf, paintPortrait, PORTRAIT, setHeroGear } from './render/sprites';
import type { SoundSettings } from './audio/sound';
import { formatTime, type Run, type Stats } from './save';
import { offers, sellPrice, type ShopItem, type Wallet } from './shop';
import { gearName, setRuneNamer } from './render/labels';
import { FLOORS } from './sim/dungeon';
import { RELIC_FROM, RELIC_TEXT, RELICS, SANCTUM, type Line } from './sim/sanctum';
import { greatswordStat, GREATSWORD, thrustStat, resolveStat, formStat, RESOLVE, FORM, isHub, FINALE, GRAVE_KING, finaleStat, graveKingStat, GEAR_SKILLS, GEAR_SKILL_LIST, runeIcon, STAT_RUNES, GEAR_SIZE, RUNE_COLOR, runeAffix, runeGrade, plainAffixes, socketsOf, runesIn, type Rune, type RuneTarget, BUFFS, TREASURE, TRIAL, quality, setCount, SET_HUNTER, UNIQUES, uniqueOf, gearBonus, rank, canAfford, RESOURCE, resMax, skillCost, swoopStat, rideStat, assistStat, flockStat, HAWK, afterimageStat, swapStat, lingerStat, retraceStat, AFTERIMAGE, arrowStormStat, markStat, grazeStat, echoStat, flashStat, flameEdgeStat, frostEdgeStat, reforgeStat, unleashStat, TEMPER, CUT, GRAZE, FLASH, axeStat, AXES, CHAIN_AXE, BAG, STASH, bagBlocked, bagFits, BLINK, BLIZZARD, blizzardStat, BOLT, BONE_ARMOR, BONE_MASTERY, boneArmorStat, bonesStat, boltStat, bossName, bounceStat, chainStat, CLASSES, cleaveStat, COMBO, COMET, cometStat, CORPSE, corpseStat, CRIT, critStat, CURSE_MASTERY, curseStat, dashStat, DOWNPOUR, downpourStat, DRAIN, ELITE_KINDS, EMBERS, embersStat, FIREFIELD, firefieldStat, fireRainStat, fireStat, FOCUS, focusStat, FROST_ARMOR, frostArmorStat, frostStat, gearDiff, gearSize, giantStat, isPassive, KEY_CD, KEY_LABEL, KEYS, LANDS, PLATE, plateStat, unbowedStat, learnBlock, slotsOf, plagueTab, DARK_NAMES, LORD, lordStat, mastered, monsterName, outcome, pierceStat, PLAGUE, plagueStat, POTION, PRISON, prisonStat, RANGER, RAIN, rainStat, RANK_MAX, RESPEC, ROLL, shoutStat, SKILLS, SLOTS, spearStat, spreadStat, STATIC, staticStat, TEMPEST, tempestStat, EARTH, rockSpikeStat, spikeLineStat, softStat, wormStat, TREES, WARD, wardStat, xpToNext, MAX_LEVEL, type Affix, type BagItem, type GearItem, type HeroClass, type Land, type SkillId, type SkillName, type Slot, type World, LEGEND2, RIFT, type SetId, FORGE, type Awake, heroMax, hookStuck, grappleStat, flipStat, momentumStat, breathStat, GRAPPLE, FLIP, MOMENTUM } from './sim/world';
import { fillName, josa, NAME_FALLBACK } from './name';
import { awakeChoices, forgeCost, starOf } from './sim/forge';
import { crownPct } from './sim/core';

export const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!;
const heroFill = $('#hp i');
const heroBound = $('#hp b'); // 생명 묶음: 해골에 묶인 최대 체력
const heroSand = $('#hp s'); // 거꾸로 흐르는 모래: 흘러내릴 피해
const xpFill = $('#xp i');
const resBar = $('#res');
const resFill = $('#res i');
const resName = (c: HeroClass) => (RESOURCE[c] === 'energy' ? '기력' : '마나');
const levelLabel = $('#level');
const pointsHint = $('#points');
const target = $('#target');
const targetName = $('#target span');
const targetFill = $('#target i');
const targetNote = $('#target small');
const bossBar = $('#boss');
const bossFill = $('#boss i');
const bossLabel = $('#boss span');
const bossLines = $('#boss .bar');
const bossCount = $('#boss .bar b');
// 레이드 보스 체력 줄 색(마지막 줄부터): 빨강 → 주황 → 노랑 → 초록 → 하늘 → 보라 → … 되풀이
const BAR_COLORS = ['#c0281c', '#e0701c', '#d8b828', '#58a830', '#2c8cc8', '#8a4ad0'];
let shownLine = 0;
// 국왕이 나타날 때: 거인으로 커지는 동안(kingmodel.ts 1.4초) 체력바를 숨겼다가, 0에서 가득까지 줄을 하나씩 채워 올린다
const BAR_INTRO = { wait: 1.4, fill: 2 };
const barIntro = { id: -1, t0: 0 };
const banner = $('#banner');
const bannerText = $('#banner p');
const summary = $('#summary');
const restartBtn = $('#restart');
const continueBtn = $('#continue');
const title = $('#title');
const nextCycleBtn = $('#next-cycle');
const floorLabel = $('#floor');
const floorTitle = $('#floor-title');
const potionBtn = $('#potion');
const potionCount = $('#potion span');
const potionImg = $('#potion img') as HTMLImageElement;
// 기도의 응답 칸 그림: 금빛 빛줄 아래 후광(한 번 그려 둔다)
let answerArt = '';
function answerIcon() {
  if (answerArt) return answerArt;
  const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 32);
  sky.addColorStop(0, 'rgba(255,240,200,0.95)');
  sky.addColorStop(1, 'rgba(255,200,90,0.1)');
  g.fillStyle = sky;
  g.fillRect(12, 0, 8, 32);
  const glow = g.createRadialGradient(16, 13, 1, 16, 13, 13);
  glow.addColorStop(0, 'rgba(255,250,220,1)');
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 32, 32);
  g.strokeStyle = '#fff1c4';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(16, 8, 7, 2.6, 0, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#5a4020'; // 기도하는 이(머리·어깨)
  g.beginPath();
  g.arc(16, 15, 3.2, 0, Math.PI * 2);
  g.moveTo(9, 30);
  g.quadraticCurveTo(16, 16, 23, 30);
  g.fill();
  return (answerArt = c.toDataURL());
}
const skillBtn = $('#skill');
const dashBtn = $('#dash');
const shoutBtn = $('#shout');
const throwBtn = $('#throw');
const fifthBtn = $('#fifth'); // 역병 루트: 물약 칸 자리의 다섯째 스킬 칸
const gearSlots: Record<Slot, HTMLElement> = { weapon: $('#weapon'), armor: $('#armor'), helm: $('#helm'), boots: $('#boots') };
const SLOT_NAME: Record<Slot, string> = { weapon: '무기', armor: '갑옷', helm: '투구', boots: '신발' };
let cls: HeroClass = 'knight'; // 지금 판의 직업(장비 이름·아이콘·스킬 설명). 층이 바뀔 때·상점을 열 때 맞춘다
const GEAR_ICONS: Record<HeroClass, string> = { knight: gearIcons, wizard: wizardGearIcons, ranger: rangerGearIcons, necromancer: wizardGearIcons };
const nameOf = (kind: Slot, tier: number, affixes: Affix[]) => gearName(kind, tier, affixes, cls);
// 기도하는 자의 전설(빛 고리·전설 무기 넷): 아이콘 줄 대신 가방 칸 크기(2×2·2×3)에 맞춘 그림 한 장(src/assets/legend)
// 전설 그림: assets/legend/<전설 id>.png를 넣으면 저절로 붙는다(무기·갑옷 192×288, 둥근 것 192×192)
// <전설 id>_<직업>.png가 있으면 그 직업일 때 그것(세트 무기: 칼·지팡이·뼈 완드·활)
const LEGEND_ART: Record<string, string> = Object.fromEntries(Object.entries(import.meta.glob<string>('./assets/legend/*.png', { eager: true, import: 'default' })).map(([f, url]) => [f.slice(f.lastIndexOf('/') + 1, -4), url]));
const artOf = (it: GearItem) => { const u = uniqueOf(it); return u && (LEGEND_ART[`${u}_${cls}`] ?? LEGEND_ART[u]); };
// 아이콘 칸에 그림을 단다: 전설 그림이 있으면 그것(칸에 맞춰 contain), 없으면 직업 장비 줄의 그 단계 칸
function setIcon(el: HTMLElement, it: GearItem) {
  const art = artOf(it);
  el.classList.toggle('art', !!art);
  el.style.backgroundImage = `url(${art ?? GEAR_ICONS[cls]})`;
  el.style.backgroundPositionX = art ? '' : iconX(it);
}
const toast = $('#toast');
const soundBtn = $('#sound-btn');
const goldLabel = $('#gold');
const oreLabel = $('#ore');
const shop = document.querySelector<HTMLDialogElement>('#shop')!;
const shopGold = $('#shop-gold');
const shopItems = $('#shop-items');
const shopSell = $('#shop-sell');
const bagBtn = $('#bag-btn');
const bagDlg = document.querySelector<HTMLDialogElement>('#bag')!;
const DANGER = 0.35; // 체력이 이 비율 아래면 화면 가장자리가 붉어진다(낮을수록 짙게)
const danger = $('#danger');
const BOSS_BAR_RANGE = 12; // 보스와 이만큼 가까우면 상단 체력바(m)
let shownGear = '';
let shownBag = 0; // 층이 바뀌거나 보관함이 늘었는지 비교
let shownBlocked = false; // '가득 찼습니다'는 밟은 순간 한 번만
let shownLevel = 0;
let shownGateHint = false; // 사슬 문 안내는 층마다 한 번
let shownGatesOpen = 0; // 열린 사슬 문 수(늘면 알림)
let shownGimmick = ''; // 기믹 알림(성소 버프·시련 물결·보물 고블린)을 띄운 상태
let shownWorld: World | null = null; // 층이 바뀌면(이어하기·재시작 포함) 알림 없이 표시만 맞춘다

type Handlers = { drink(): void; skill(): void; dash(): void; shout(): void; throwAxe(): void; fifth(): void; roll(): void; learn(s: SkillName): void; tree(): void; bag(): void; restart(): void; nextCycle(): void; toggleMap(): void; sound(patch: Partial<SoundSettings>): void; resume(slot: number): void; pick(cls: HeroClass, name: string, slot: number): void; smart(on: boolean): void; smartOn(): boolean };

export function initHud(h: Handlers) {
  potionBtn.querySelector('img')!.src = potionIcon;
  showClass('knight');
  potionBtn.addEventListener('click', h.drink);
  skillBtn.addEventListener('click', h.skill);
  dashBtn.addEventListener('click', h.dash);
  shoutBtn.addEventListener('click', h.shout);
  throwBtn.addEventListener('click', h.throwAxe);
  fifthBtn.addEventListener('click', h.fifth);
  $('#roll').addEventListener('click', h.roll);
  // 스킬 버튼마다 단계 숫자와 [+](포인트가 있을 때). [+]를 누르면 쓰지 않고 단계만 올린다
  for (const [btn, s] of SKILL_BUTTONS()) {
    const rank = Object.assign(document.createElement('b'), { className: 'rank' });
    btn.append(Object.assign(document.createElement('em'), { className: 'charges' })); // 벼림: 남은 충전
    const up = Object.assign(document.createElement('span'), { className: 'up', textContent: '+', hidden: true });
    up.addEventListener('click', (e) => {
      e.stopPropagation();
      h.learn(s);
    });
    btn.append(rank, up);
  }
  $('#tree-btn').addEventListener('click', h.tree);
  pointsHint.addEventListener('click', h.tree);
  restartBtn.addEventListener('click', h.restart); // 모바일용
  for (const el of [bagBtn, ...Object.values(gearSlots)]) el.addEventListener('click', h.bag);
  nextCycleBtn.addEventListener('click', h.nextCycle);
  $('#map-btn').addEventListener('click', h.toggleMap);
  const panel = $('#sound-panel');
  soundBtn.addEventListener('click', () => (panel.hidden = !panel.hidden));
  const sfx = $('#sfx-vol') as HTMLInputElement;
  const music = $('#music-vol') as HTMLInputElement;
  const mute = $('#mute') as HTMLInputElement;
  sfx.addEventListener('input', () => h.sound({ sfx: +sfx.value / 100 }));
  music.addEventListener('input', () => h.sound({ music: +music.value / 100 }));
  mute.addEventListener('change', () => h.sound({ muted: mute.checked }));
  // 첫 화면에서 고르면 문이 활짝 열린 뒤 슬롯 화면으로
  const through = (mode: 'new' | 'load') => () => { if (!scene) return showSlots(mode); title.inert = true; scene.open().then(() => { title.inert = false; showSlots(mode); }); };
  continueBtn.addEventListener('click', through('load'));
  $('#title-new').addEventListener('click', through('new'));
  $('#slots-back').addEventListener('click', () => showScreen('main'));
  $('#title-slots').addEventListener('keydown', (e) => e.key === 'Escape' && showScreen('main'));
  $('#slot-go').addEventListener('click', () => {
    const n = chosenSlot;
    const s = slotList[n];
    if (slotMode === 'load') return s && h.resume(n);
    if (s && !confirm(`슬롯 ${n + 1}의 「${s.name}」 기록을 지우고 새로 시작할까요?`)) return;
    nameInput.value = '';
    showScreen('pick');
  });
  nameInput.addEventListener('keydown', (e) => e.key === 'Enter' && $('#pick-go').click());
  $('#title-sound').addEventListener('click', () => soundBtn.click());
  $('#title-help').addEventListener('click', () => $('#help-btn').click());
  $('#pick-back').addEventListener('click', () => showSlots('new'));
  $('#title-pick').addEventListener('keydown', (e) => e.key === 'Escape' && showSlots('new'));
  $('#pick-go').addEventListener('click', () => {
    nameInput.value = nameInput.value.trim();
    if (nameInput.reportValidity()) h.pick(picked, nameInput.value, chosenSlot);
  });
  for (const card of classCards()) {
    card.addEventListener('click', () => selectClass(card.dataset.cls as HeroClass));
  }
  selectClass(picked);
  const smart = $('#smart-key') as HTMLInputElement;
  smart.checked = h.smartOn();
  smart.addEventListener('change', () => h.smart(smart.checked));
}

// CSS 애니메이션을 처음부터 다시 재생
function replay(el: HTMLElement) {
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

// 구역 이름표와 그 아래 임무 줄(회차는 화면에 표시하지 않는다 — 사용자 2026-12-02)
export function showFloor(n: number, land: Land = 'dungeon', goal = '') {
  const place = isHub(land) || !LANDS[land].unit ? LANDS[land].name : `${LANDS[land].name} ${n}${LANDS[land].unit}`;
  floorLabel.textContent = place;
  floorTitle.textContent = !isHub(land) && n === FLOORS ? `${place} — ${bossName(LANDS[land].skins)}` : floorLabel.textContent;
  $('#quest').textContent = goal && `임무: ${goal}`;
  replay(floorTitle);
}

// 대사 속 {name}을 바꿀 주인공 아이디(시작·이어하기 때 main이 정한다)
let heroName = NAME_FALLBACK;
export const setHeroName = (name: string) => (heroName = name);

// 순찰대장의 말·단서 창. 닫으면 게임이 이어진다
const talkDlg = document.querySelector<HTMLDialogElement>('#talk')!;
// 여러 줄 대화: [말하는 이(빈칸 = 지문), 글]을 차례로. 마지막 줄 전까지 버튼은 [다음](닫으면 다음 줄이 열린다)
let talkQueue: Line[] = [];
const talkBtn = talkDlg.querySelector('button')!;
talkDlg.addEventListener('close', () => {
  const next = talkQueue.shift();
  if (next) showLine(next);
});
function showLine([who, text, look]: Line) {
  talkDlg.className = look ?? '';
  $('#talk-who').textContent = who;
  $('#talk-text').textContent = fillName(text, heroName);
  talkBtn.textContent = talkQueue.length ? '다음' : '닫기';
  if (!talkDlg.open) talkDlg.showModal();
}
// 주인공 속마음(글에 괄호가 들어 있다): 말하는 이 = 주인공 이름, 흐린 기울임꼴
export const monoLines = (texts: string[]): Line[] => texts.map((t) => [heroName, t, 'mono']);
// 선택지: 대화창 아래 버튼을 늘어놓고 고른 번호를 돌려준다. 고르기 전엔 닫히지 않는다(Esc로 닫히면 다시 연다)
const pickBox = $('#talk-pick');
let picking = false;
talkDlg.addEventListener('cancel', (e) => picking && e.preventDefault());
talkDlg.addEventListener('close', () => picking && talkDlg.showModal());
export function showChoice(line: Line, options: string[]): Promise<number> {
  return new Promise((done) => {
    talkQueue = [];
    picking = true;
    talkBtn.hidden = true;
    pickBox.replaceChildren(
      ...options.map((text, i) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
        b.addEventListener('click', () => {
          picking = false;
          pickBox.replaceChildren();
          talkBtn.hidden = false;
          talkDlg.close();
          done(i);
        });
        return b;
      }),
    );
    showLine(line);
  });
}
export function showTalks(lines: Line[]) {
  talkQueue = lines.slice(1);
  if (lines.length) showLine(lines[0]);
}
export const showTalk = (who: string, text: string) => showTalks([[who, text]]);
export const talking = () => talkDlg.open || talkQueue.length > 0; // 줄 사이(창이 닫히고 다음 줄이 열리기 전 — close 이벤트는 한 박자 늦게 온다)도 대화 중

// 소리 버튼 글자와 패널의 값을 설정에 맞춘다
export function showSound(s: SoundSettings) {
  soundBtn.textContent = s.muted ? '설정 (음소거)' : '설정';
  ($('#sfx-vol') as HTMLInputElement).value = String(Math.round(s.sfx * 100));
  ($('#music-vol') as HTMLInputElement).value = String(Math.round(s.music * 100));
  ($('#mute') as HTMLInputElement).checked = s.muted;
}

export function showLoadError(err: unknown) {
  bannerText.textContent = `그림을 불러오지 못했습니다: ${err instanceof Error ? err.message : err}`;
}

const PORTRAITS: Record<HeroClass, string> = { knight: knightPortrait, wizard: wizardPortrait, ranger: rangerPortrait, necromancer: necroPortrait };
const classCards = () => title.querySelectorAll<HTMLElement>('.class-icon');
let picked: HeroClass = 'knight';
const nameInput = $('#pick-name') as HTMLInputElement;
let slotList: (Run | null)[] = [];
let slotMode: 'new' | 'load' = 'new';
let chosenSlot = 0;
let scene: ReturnType<typeof prayer> | null = null;

// 직업 선택: 왼쪽 작은 아이콘을 고르면 가운데 캐릭터와 설명(아이콘의 data-role·data-desc)이 바뀐다
function selectClass(c: HeroClass) {
  picked = c;
  for (const card of classCards()) {
    card.setAttribute('aria-pressed', String(card.dataset.cls === c));
    if (card.dataset.cls !== c) continue;
    $('#pick-role').textContent = card.dataset.role!;
    $('#pick-desc').textContent = card.dataset.desc!;
  }
  $('#pick-stage').dataset.cls = c;
  ($('#pick-hero') as HTMLImageElement).src = PORTRAITS[c];
  $('#pick-cls').textContent = CLASSES[c].name;
  $('#pick-go').textContent = `${CLASSES[c].name}로 시작`; // 네 직업 이름이 모두 받침 없음
}

// 타이틀 안의 세 화면: 메뉴 → 저장 슬롯 → (새 게임이면) 아이디·직업 선택
function showScreen(which: 'main' | 'slots' | 'pick', focus = true) {
  for (const s of ['main', 'slots', 'pick']) $(`#title-${s}`).hidden = s !== which;
  if (!focus) return;
  const first = { main: () => $('#title-new'), slots: () => $('#slot-go'), pick: () => nameInput }[which]();
  first.focus();
}

const placeOf = (r: Run) => (isHub(r.land) ? LANDS[r.land].name : `${LANDS[r.land].name} ${r.floor}${LANDS[r.land].unit}`);

// 저장 슬롯: 왼쪽 작은 칸을 고르면 가운데에 그 판의 캐릭터(입은 장비 그대로)와 아래 정보. 이어하기면 빈 슬롯은 못 고르고, 새 게임이면 찬 슬롯은 덮어쓸지 묻는다
function showSlots(mode: 'new' | 'load') {
  slotMode = mode;
  $('#slots-mode').textContent = mode === 'new' ? '새 게임' : '이어하기';
  $('#slot-list').replaceChildren(
    ...slotList.map((r, i) => {
      const b = Object.assign(document.createElement('button'), { className: r ? 'slot-pick' : 'slot-pick empty', disabled: mode === 'load' && !r, ariaLabel: `슬롯 ${i + 1}${r ? ` ${r.name}` : ' 비어 있음'}` });
      if (r) {
        const c = b.appendChild(document.createElement('canvas'));
        void drawSavedPortrait(c, r.gear, r.cls, looksOf({ mods: r.mods }), 1);
      }
      b.append(Object.assign(document.createElement('span'), { textContent: r ? r.name : '비어 있음' }));
      b.addEventListener('click', () => selectSlot(i));
      return b;
    }),
  );
  const first = mode === 'load' ? slotList.findIndex(Boolean) : Math.max(0, slotList.findIndex((r) => !r));
  selectSlot(first);
  showScreen('slots');
}

let slotDrawn = 0; // 늦게 끝난 미리보기가 나중에 고른 슬롯 그림을 덮지 않게
function selectSlot(n: number) {
  chosenSlot = n;
  const r = slotList[n];
  $('#slot-list').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)));
  $('#slot-stage').dataset.cls = r?.cls ?? '';
  $('#slot-no').textContent = `슬롯 ${n + 1}`;
  $('#slot-name').textContent = r ? r.name : '비어 있음';
  $('#slot-desc').textContent = r ? `${CLASSES[r.cls].name} · Lv ${r.level}\n${placeOf(r)}\n${gearName('weapon', r.gear.weapon, r.mods.weapon, r.cls)}` : '새 기록을 시작할 수 있다.';
  $('#slot-go').textContent = slotMode === 'load' ? '이어하기' : r ? '덮어쓰고 새로 시작' : '여기서 새로 시작';
  const c = $('#slot-hero') as HTMLCanvasElement;
  const ticket = ++slotDrawn;
  if (!r) return void Object.assign(c, { width: 0, height: 0 });
  const off = document.createElement('canvas');
  void drawSavedPortrait(off, r.gear, r.cls, looksOf({ mods: r.mods }), 8).then(() => {
    if (ticket !== slotDrawn) return;
    Object.assign(c, { width: off.width, height: off.height });
    c.getContext('2d')!.drawImage(off, 0, 0);
  });
}

// 첫 화면: 제목·메뉴와 기도하는 자. 저장이 있으면 이어하기를 맨 위에
export function showTitle(open: boolean, slots: (Run | null)[] = slotList) {
  title.hidden = !open;
  scene?.stop();
  scene = null;
  if (!open) return;
  banner.hidden = true;
  slotList = slots;
  const saved = slots.find(Boolean) ?? null;
  continueBtn.hidden = !saved;
  continueBtn.classList.toggle('primary', !!saved);
  $('#title-new').classList.toggle('primary', !saved);
  showScreen('main', false);
  scene = prayer($('#prayer') as HTMLCanvasElement);
}

const SKILL_BUTTONS = (): [HTMLElement, SkillName][] => [[skillBtn, 'cleave'], [dashBtn, 'dash'], [shoutBtn, 'shout'], [throwBtn, 'throw'], [fifthBtn, 'fifth']]; // fifth: 역병 루트에서만 보인다
const pct = (v: number) => `${Math.round(v * 100)}%`;
const sec = (v: number) => `${+v.toFixed(1)}초`;
const m = (v: number) => `${+v.toFixed(1)}m`;
const wd = (v: number) => `무기 피해의 ${pct(v)}`;
const cd = (v: number) => ` · 재사용 대기 ${sec(v)}`;
// 스킬 설명: 이름, 한 줄 설명, 지금 단계의 수치(stat), 5단계 완성 효과(cap)
type SkillText = { name: string; desc: string; stat?: (w: World) => string; cap?: string };
const SKILL_TEXT: Record<SkillId, SkillText> = {
  // 기사
  cleave: {
    get name() { return learned.chainAxe ? '사슬 가르기' : '가르기'; },
    get desc() { return learned.chainAxe ? '사슬 도끼를 던져 처음 맞은 적을 끌어온 뒤 앞쪽을 벤다. 보스처럼 무거운 적에게는 도끼가 1.5초 동안 박혀 있다가 빠지면서 가르기만큼 피해를 준다. 박혀 있는 동안 가르기 칸이 빛나고, 다시 누르면 사슬을 당겨 그 적에게 날아가 벤다. 날아가는 동안은 피해를 받지 않는다. Q는 가까운 적 쪽으로, 우클릭은 커서 쪽으로 던진다' : '앞쪽의 적을 한꺼번에 벤다. Q는 가까운 적 쪽으로, 우클릭은 커서 쪽으로 벤다'; },
    cap: '앞쪽 반원이 아니라 주위를 한 바퀴 벤다',
    stat: (w) => { const s = cleaveStat(w); return `${mastered(w, 'cleave') ? '주위' : '앞쪽 반원'} ${m(s.radius)} 안의 적 모두에게 ${wd(s.mult)}${s.swing > 1 ? ` · 휘두르기 ${Math.round((s.swing - 1) * 100)}% 빠르게` : ''}${cd(s.cd)}`; },
  },
  thrust: { name: '찌르기', desc: '한 걸음 내디디며 앞을 일직선으로 찌른다. 가르기를 쓰고 2초 안에 찌르면 가르기의 빈틈을 끊고 세 걸음 깊이 파고들고, 맞은 적이 휘청인다', stat: (w) => `칼끝이 닿는 데까지 ${wd(thrustStat(w).mult)}${cd(thrustStat(w).cd)}` },
  form: { name: '기사의 검식', desc: '패시브 — 검술·발도 스킬을 2초 안에 다른 스킬로 이어 쓰면 연계가 한 단 오른다(최대 3단). 단마다 주는 피해가 늘고 받는 피해가 준다. 연계 중에 그은 발도 칼선은 단마다 한 줄씩 늘어난다. 남은 시간은 머리 위 막대로 보인다', stat: (w) => `단마다 피해 +${pct(formStat(w).dmg)} · 받는 피해 −${pct(formStat(w).guard)}` },
  resolve: { name: '하늘의 대검', desc: '가리킨 자리에 하늘에서 거대한 빛의 칼이 내리꽂혀 둘레의 적을 기절시킨다. 칼은 잠시 땅에 꽂혀 있고, 그 곁에서 적을 벨 때마다 칼도 함께 둘레를 내리친다. 쌓인 연계 단을 모두 실어, 단이 높을수록 칼이 크고 세고 오래 남는다. 단을 실으면 바닥의 칼선도 함께 베인다', stat: (w) => { const [a, b] = [resolveStat(w, 0), resolveStat(w, FORM.max)]; return `꽂힐 때 ${wd(a.mult)}~${wd(b.mult)} · ${sec(RESOLVE.stun)} 기절 · 반경 ${m(a.r)}~${m(b.r)} · ${sec(a.time)}~${sec(b.time)} 꽂혀 있음(0~3단)${cd(a.cd)}`; } },
  greatsword: { name: '거인의 칼', desc: '잠시 칼이 몸집만큼 커진다. 그동안 평타는 앞쪽의 적을 한꺼번에 베고, 가르기·찌르기는 더 넓고 세진다. 대신 휘두르는 속도가 느려진다. 맞은 적은 멀리 밀려나고, 무거운 적은 휘청인다', cap: '끝날 때 거대한 칼로 한 바퀴 크게 벤다', stat: (w) => { const s = greatswordStat(w); return `${sec(s.time)} 동안 · 피해 ×${GREATSWORD.dmg} · 휘두르는 간격 ×${GREATSWORD.slow}${cd(s.cd)}`; } },
  dash: { name: '돌진 베기', desc: '커서 쪽으로 돌진하며 지나는 길의 적을 벤다. 적을 맞히면 가르기를 바로 다시 쓸 수 있다', cap: '돌진으로 적을 처치하면 바로 다시 돌진할 수 있다', stat: (w) => { const s = dashStat(w); return `${s.dist}m 돌진, 지나는 길의 적에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  shout: { name: '전투의 함성', desc: '주변 적을 기절시켜 밀어내고, 잠시 동안 받는 피해가 줄어든다', cap: '외칠 때 최대 체력의 15%를 회복한다', stat: (w) => { const s = shoutStat(w); return `${m(s.radius)} 안의 적 ${sec(s.stun)} 기절 · 받는 피해 −${pct(s.reduce)}${cd(s.cd)}`; } },
  plate: { name: '철갑', desc: '패시브 — 가까이 붙은 적을 벨 때마다 작은 보호막이 쌓인다. 붙어 싸울수록 단단해지고, 4초 동안 베지 않으면 사라진다', stat: (w) => `벨 때마다 최대 체력의 ${pct(PLATE.gain)} · 최대 ${pct(plateStat(w).max)}` },
  unbowed: { name: '불굴', desc: '잠시 동안 어떤 공격을 받아도 쓰러지지 않는다(체력이 1 밑으로 내려가지 않는다). 끝날 때 그동안 입힌 피해의 일부만큼 체력을 되찾는다', stat: (w) => { const s = unbowedStat(w); return `${sec(s.time)} 동안 · 입힌 피해의 ${pct(s.heal)} 회복${cd(s.cd)}`; } },
  throw: { name: '도끼 던지기', desc: '도끼를 던져 처음 맞는 적에게 피해를 준다. 사슬 문도 끊을 수 있다', cap: '도끼가 적을 꿰뚫고 날아간다', stat: (w) => { const s = axeStat(w); return `${mastered(w, 'throw') ? '지나는 길의 적 모두' : '처음 맞는 적'}에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  bounce: { name: '튕기는 도끼', desc: '맞은 적에게서 가까운 적으로 튕겨 다니는 도끼를 던진다', cap: '튕기는 횟수가 두 배로 늘어난다', stat: (w) => { const s = bounceStat(w); return `${wd(s.mult)} · ${s.count}번 튕김${cd(s.cd)}`; } },
  axes: { name: '도끼 숙련', desc: '패시브 — 도끼 스킬(던지기·튕기는 도끼)을 더 자주, 더 세게 쓴다', stat: (w) => `재사용 대기 −${pct(AXES.cd * Math.max(1, w.ranks.axes ?? 0))} · 피해 +${pct(AXES.dmg * Math.max(1, w.ranks.axes ?? 0))}` },
  chainAxe: { name: '사슬 도끼', desc: '패시브 — 가르기가 사슬 가르기로 바뀐다. 사슬 도끼를 던져 처음 맞은 적을 끌어온 뒤 벤다. 피해와 범위는 가르기 단계를 따른다', cap: '끌려온 적이 1초 동안 기절한다', stat: (w) => `사슬 사거리 ${m(CHAIN_AXE.range + CHAIN_AXE.grow * Math.max(0, (w.ranks.chainAxe ?? 1) - 1))}` },
  mark: { name: '그어두기', desc: '앞을 베어 바닥에 칼선을 남긴다. 칼선은 1초 뒤에 베이고, 그때 칼선 위에 있는 적과 처음에 벤 적이 맞는다', cap: '앞쪽 반원이 아니라 주위를 한 바퀴 벤다', stat: (w) => { const s = markStat(w); return `벨 때 ${wd(s.mult)} · ${sec(CUT.delay)} 뒤 칼선 ${wd(s.cut)}${cd(s.cd)}`; } },
  graze: { name: '스쳐 베기', desc: '순식간에 앞으로 지나간다. 지나간 길에 칼선이 남고, 1초 뒤에 베인다. 지나가는 동안은 맞지 않는다', cap: '칼선에 베여 죽은 적이 있으면 바로 다시 쓸 수 있다', stat: (w) => { const s = grazeStat(w); return `${m(GRAZE.dist)} 지나간 길에 칼선 ${wd(s.cut)}${cd(s.cd)}`; } },
  echo: { name: '칼의 여운', desc: '패시브 — 베는 스킬을 두 번 쓰면, 다음에 쓰는 가르기·찌르기·돌진 베기가 벤 모양 그대로 칼선을 남긴다', stat: (w) => `칼선 ${wd(echoStat(w).cut)}` },
  flash: { name: '일섬', desc: '적 사이를 번개처럼 꿰뚫는다. 지나는 동안은 맞지 않는다. 끝에서 칼을 넣는 순간 바닥의 칼선이 모두 한꺼번에 베인다', stat: (w) => { const s = flashStat(w); return `${m(FLASH.range)} 안의 적 최대 ${s.max}명 · 지날 때 ${wd(s.mult)} · 지나온 길에 칼선 ${wd(s.cut)}${cd(s.cd)}`; } },
  flameEdge: { name: '불 벼림', desc: '칼에 불을 입힌다. 칼로 벨 때마다 충전 하나를 쓰고, 맞은 적마다 불꽃 피해를 더 준다', cap: '충전을 다 쓰는 마지막 휘두름이 맞힌 적 자리에서 작은 화염 폭발', stat: (w) => { const s = flameEdgeStat(w); return `충전 ${s.charges} · 맞은 적마다 ${wd(s.mult)} 불꽃 피해${cd(s.cd)}`; } },
  frostEdge: { name: '서리 벼림', desc: '칼에 서리를 입힌다. 칼로 벨 때마다 충전 하나를 쓰고, 같은 적을 여러 번 베면 얼어붙는다', cap: '두 번만 맞혀도 언다', stat: (w) => { const s = frostEdgeStat(w); return `충전 ${s.charges} · 같은 적을 ${s.hits}번 베면 ${sec(s.freeze)} 빙결${cd(s.cd)}`; } },
  reforge: { name: '덧벼림', desc: '패시브 — 충전이 남은 채 다른 벼림을 쓰면 남은 충전이 주위로 한꺼번에 터진다(서리는 얼린다). 벼림 충전도 늘어난다', stat: (w) => { const s = reforgeStat(w); return `${m(s.radius)} 안의 적에게 남은 충전 하나당 ${wd(s.mult)} · 서리는 ${sec(TEMPER.reforgeFreeze)} 빙결 · 벼림 충전 ${flameEdgeStat(w).charges}`; } },
  unleash: { name: '검기 해방', desc: '불과 서리가 함께 깃든다(충전 없이). 그동안 휘두를 때마다 칼날의 빛이 앞으로 날아가 벤다. 해방 중엔 다른 벼림을 쓸 수 없다', stat: (w) => { const s = unleashStat(w); return `${sec(s.time)} 동안 · 앞쪽 ${m(TEMPER.len)} 참격 ${wd(s.mult)}${cd(s.cd)}`; } },
  // 마법사
  fireball: { name: '화염구', desc: '부딪히면 터지는 불덩이를 던진다. 우클릭은 커서 쪽으로 던진다', cap: '불덩이가 세 갈래로 날아간다', stat: (w) => { const s = fireStat(w); return `폭발 반경 ${m(s.radius)} 안의 적 모두에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  firefield: { name: '불벽', desc: '지정한 곳에 불벽을 가로로 세운다. 벽을 넘어오는 적은 불에 탄다', stat: (w) => { const s = firefieldStat(w); return `길이 ${m(s.len)}, ${sec(FIREFIELD.time)} 동안 0.5초마다 ${wd(s.mult)}${cd(s.cd)}`; } },
  embers: { name: '번지는 불길', desc: `패시브 — 화염구가 터진 자리에 불이 남는다. 불타는 자리(화염구·불벽·운석) 둘이 ${EMBERS.link}m 안에 있으면 그 사이까지 불길이 번진다`, stat: (w) => { const s = embersStat(w); return `${sec(s.time)} 동안 0.5초마다 ${wd(s.mult)}`; } },
  comet: { name: '운석', desc: '잠시 뒤 지정한 곳에 운석이 떨어지고, 떨어진 자리가 불탄다', stat: (w) => { const s = cometStat(w); return `${sec(COMET.delay)} 뒤 반경 ${s.radius}m 안의 적 모두에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  frost: { name: '서리 고리', desc: `주변 적에게 피해를 주고 얼린다. 얼어붙은 적은 스킬에 ${COMBO.stunned}배 피해를 입는다`, cap: '주변의 화살과 화염구도 얼려서 없앤다', stat: (w) => { const s = frostStat(w); return `${m(s.radius)} 안의 적에게 ${wd(s.mult)}, ${sec(s.freeze)} 빙결${cd(s.cd)}`; } },
  ward: { name: '얼음 껍질', desc: '피해를 막는 얼음 껍질을 두른다. 깨질 때까지 남고, 깨지면 둘레의 적이 얼어붙는다. 재사용 대기는 깨진 뒤부터 돈다', cap: '깨질 때 더 넓게 얼린다', stat: (w) => { const s = wardStat(w); return `최대 체력의 ${pct(s.absorb)}까지 막음 · 깨지면 ${m(s.r)} 안 ${sec(WARD.freeze)} 빙결${cd(s.cd)}`; } },
  frostArmor: { name: '서리 갑옷', desc: `패시브 — 나를 때린 적은 그 자리에서 얼어붙는다. 껍질에 막힌 공격도 마찬가지다. 같은 적은 ${FROST_ARMOR.gap}초에 한 번`, stat: (w) => `${sec(frostArmorStat(w).freeze)} 빙결` },
  blizzard: { name: '눈보라', desc: `몸 주위를 따라다니는 눈보라를 일으킨다. 닿는 적을 계속 때리고 얼리며, 날아오는 화살도 얼려 없앤다. 그동안 받는 피해가 ${pct(BLIZZARD.guard)} 줄어든다`, stat: (w) => { const s = blizzardStat(w); return `${sec(s.time)} 동안 반경 ${s.radius}m, 0.5초마다 ${wd(s.mult)}${cd(s.cd)}`; } },
  lightning: { name: '낙뢰', desc: '지정한 곳에 벼락을 내린다. 맞은 적은 기절한다', cap: '범위 1.3배, 기절 시간 2배', stat: (w) => { const s = boltStat(w); return `사거리 ${BOLT.range}m · 반경 ${m(s.radius)} 안의 적 모두에게 ${wd(s.mult)}, ${sec(s.stun)} 기절${cd(s.cd)}`; } },
  chain: { name: '연쇄 번개', desc: '적을 맞힌 벼락이 가까운 적에게 차례로 옮겨 가며, 옮겨 가도 약해지지 않는다. 전하가 걸린 적에게서는 두 갈래로 갈라진다', stat: (w) => { const s = chainStat(w); return `${wd(s.mult)} · ${s.count}번 옮겨 감${cd(s.cd)}`; } },
  static: { name: '전하', desc: `패시브 — 번개에 맞은 적에게 ${STATIC.time}초 동안 전하가 걸린다. 전하가 걸린 적이 다른 주문에 맞으면 터져 둘레 ${STATIC.range}m의 적을 감전시키고, 감전된 적에게도 전하가 옮겨 붙는다`, stat: (w) => `감전 ${wd(staticStat(w).mult)}` },
  afterimage: { name: '잔상 남기기', desc: '선 자리에 잔상을 남긴다. 잔상은 내가 쓰는 마력탄과 주문을 제 자리에서 똑같이 따라 쓴다', cap: '잔상을 둘까지 남길 수 있다', stat: (w) => { const s = afterimageStat(w); return `${sec(s.time)} 동안 남는다 · 따라 쓰는 주문은 원래 피해의 ${pct(s.mult)}${cd(s.cd)}`; } },
  swap: { name: '자리 바꾸기', desc: '가장 최근에 생긴 잔상과 자리를 맞바꾼다. 두 자리 사이를 빛줄기가 꿰뚫어 그 길의 적을 잠깐 기절시킨다', cap: '자리를 바꾼 잔상이 처음처럼 오래 남는다', stat: (w) => { const s = swapStat(w); return `빛줄기 ${wd(s.mult)} · ${sec(AFTERIMAGE.stun)} 기절${cd(s.cd)}`; } },
  lingering: { name: '떠난 자리', desc: '패시브 — 순간이동하면 떠난 자리에 잔상이 남는다', stat: (w) => `${sec(lingerStat(w).time)} 동안 남는다` },
  retrace: { name: '지나온 길', desc: '최근에 쓴 주문을, 쓴 자리마다 잔상이 서서 잇달아 다시 쓴다(마력탄은 빼고)', stat: (w) => { const s = retraceStat(w); return `지난 ${sec(s.memory)} 동안 쓴 주문 · 원래 피해의 ${pct(s.mult)}${cd(s.cd)}`; } },
  tempest: { name: '뇌운', desc: `먹구름이 머리 위를 따라다니며 ${TEMPEST.range}m 안의 적에게 저절로 벼락을 내린다. 전하가 걸린 적을 먼저 노린다`, stat: (w) => { const s = tempestStat(w); return `${sec(s.time)} 동안 ${sec(TEMPEST.every)}마다 ${wd(s.mult)}${cd(s.cd)}`; } },
  rockSpike: { name: '바위 가시', desc: '땅속의 벌레가 지정한 곳에서 땅을 뚫고 나온다. 그 자리의 적은 튕겨 올라 넘어지고, 뚫고 나온 자리에 바위 가시가 남아 적의 길과 화살을 막는다. 번개는 가까운 가시로 끌려가 둘레에 퍼지고, 불에 닿은 가시는 달아올라 둘레를 태우며, 냉기에 닿은 가시는 얼어 터진다', cap: '더 넓게 솟고, 더 오래 넘어뜨린다', stat: (w) => { const s = rockSpikeStat(w); return `사거리 ${EARTH.spike.range}m · 반경 ${m(s.r)} 안의 적에게 ${wd(s.mult)}, ${sec(s.down)} 넘어짐 · 가시는 ${sec(EARTH.spike.life)} 남음${cd(s.cd)}`; } },
  spikeLine: { name: '가시 길', desc: '벌레가 내 앞으로 땅속을 내달린다. 지나간 자리 위로 바위 가시가 줄지어 솟아 위에 있던 적을 넘어뜨리고, 한동안 벽처럼 남는다', cap: '길이가 1.5배로 늘어난다', stat: (w) => { const s = spikeLineStat(w); return `길이 ${m(s.len)} · 가시마다 ${wd(s.mult)}, ${sec(EARTH.line.down)} 넘어짐 · 가시는 ${sec(EARTH.line.life)} 남음${cd(s.cd)}`; } },
  softGround: { name: '무른 땅', desc: '패시브 — 벌레가 지나간 땅속 자국이 무른 흙으로 남는다. 그 위를 걷는 적은 발이 빠져 느려진다', cap: '더 깊이 빠져 더 느려진다', stat: (w) => { const s = softStat(w); return `${sec(s.t)} 동안 남음 · 걸음 ${pct(1 - s.slow)} 느려짐`; } },
  worm: { name: '땅굴벌레', desc: '벌레가 적 하나를 정해 땅속으로 쫓아다닌다. 따라잡으면 발밑을 뚫고 나와 넘어뜨리고, 지나간 길에는 작은 가시를 남긴다. 끝날 때 그 적의 발밑에서 크게 솟구친다. 쫓던 적이 쓰러지면 가까운 적으로 옮겨 간다', cap: '더 자주 문다', stat: (w) => { const s = wormStat(w); return `${sec(s.time)} 동안 · ${sec(s.bite)}마다 ${wd(s.mult)} · 끝에 ${wd(s.mult * EARTH.worm.last)}${cd(s.cd)}`; } },
  // 궁수
  pierce: { name: '관통 사격', desc: '지나는 길의 적을 모두 꿰뚫는 화살을 쏜다. 우클릭은 커서 쪽으로 쏜다', cap: '한 발이 더 뒤따라 날아간다', stat: (w) => { const s = pierceStat(w); return `일직선 위의 적 모두에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  spread: { name: '세 갈래', desc: '적을 꿰뚫는 화살을 부채꼴로 여러 발 쏜다', cap: '다섯 발을 쏜다', stat: (w) => { const s = spreadStat(w); return `${s.count}발, 각각 ${wd(s.mult)}${cd(s.cd)}`; } },
  crit: { name: '치명', desc: '패시브 — 화살(평타·스킬)이 일정 확률로 2배 피해를 준다', stat: (w) => `확률 ${pct(Math.max(CRIT.chance, critStat(w).chance))}` },
  focus: { name: '집중', desc: '잠시 공격 속도가 빨라지고 화살을 두 발씩 쏜다', cap: '집중 중에 적을 처치하면 재사용 대기 시간이 1초 줄어든다', stat: (w) => { const s = focusStat(w); return `${sec(s.time)} 동안 공격 속도 +${pct(FOCUS.speed)}${cd(s.cd)}`; } },
  grapple: { name: '갈고리 화살', desc: '겨눈 쪽으로 갈고리를 쏜다. 벽·기둥에 걸리면 그 앞까지 날아가고, 작은 적은 내 앞으로 끌어오고, 큰 적에겐 날아가 걷어찬 뒤 튕겨 나온다. 날아가는 동안은 맞지 않는다', cap: '연달아 두 번 쓸 수 있다', stat: (w) => { const s = grappleStat(w); return `사거리 ${GRAPPLE.range}m · 걷어차기 ${wd(s.mult)}, ${sec(GRAPPLE.stun)} 기절 · 빗나가면 대기 절반${cd(s.cd)}`; } },
  flip: { name: '공중제비 사격', desc: '뒤로 공중제비를 돌며 물러나고, 방금 서 있던 자리에 화살을 쏟아붓는다. 도는 동안은 맞지 않는다', cap: '내려서며 떠난 자리로 관통 화살을 한 발 더 쏜다', stat: (w) => { const s = flipStat(w); return `${FLIP.dist}m 물러남 · 반경 ${m(FLIP.radius)} 안의 적 모두에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  momentum: { name: '기세', desc: '패시브 — 구르기·갈고리·공중제비로 내려선 직후 쏜 화살은 반드시 치명타가 되고 더 빨리 날아간다', stat: (w) => `내려선 뒤 ${sec(momentumStat(w).time)} · 화살 속도 ×${MOMENTUM.speed}` },
  breath: { name: '숨 멈춤', desc: '세상이 거의 멈추고 나만 움직인다. 그동안 쏜 화살과 화살비는 허공에 떠 있다가 풀리는 순간 한꺼번에 날아간다. 갈고리 화살은 대기 없이 쓸 수 있다. 다시 누르면 바로 풀리고, 남은 시간만큼 대기가 준다', cap: '0.5초 더 길다', stat: (w) => { const s = breathStat(w); return `${sec(s.time)} 동안${cd(s.cd)}`; } },
  swoop: { name: '덮쳐라', desc: '조준한 적에게 매가 내리꽂혀 기절시킨다. 배우면 매가 생겨 늘 곁을 맴돌며 내가 노리는 적을 쫀다', cap: '덮친 자리 둘레의 적도 기절한다', stat: (w) => { const s = swoopStat(w); return `${wd(s.mult)} · ${sec(HAWK.stun)} 기절 · 평소 쪼기 ${wd(HAWK.pecks)}${cd(s.cd)}`; } },
  ride: { name: '매 타기', desc: '매를 타고 조준한 쪽으로 날아간다. 날아가는 동안은 맞지 않고, 지나는 길 아래 적에게 화살을 떨군다', cap: '내려앉는 순간 매가 가까운 적을 덮친다', stat: (w) => { const s = rideStat(w); return `${m(HAWK.dist)} · 화살 ${wd(s.mult)}${cd(s.cd)}`; } },
  assist: { name: '협공', desc: '패시브 — 내 스킬 화살에 맞은 적에게 매가 곧바로 따라 덮친다(1초에 한 번)', stat: (w) => `덮쳐라 피해의 ${pct(assistStat(w).ratio)}` },
  flock: { name: '매 떼', desc: '하늘에서 매들이 내려와 내 매와 함께 주변 적을 차례로 덮친다', stat: (w) => { const s = flockStat(w); return `매 ${s.count}마리가 두 번씩, 각각 ${wd(s.mult)} · ${sec(HAWK.flockStun)} 기절${cd(s.cd)}`; } },
  rain: { name: '화살비', desc: '잠시 뒤 지정한 곳에 화살이 비처럼 쏟아진다', cap: '범위 1.3배', stat: (w) => { const s = rainStat(w); return `사거리 ${RAIN.range}m · ${sec(RAIN.delay)} 뒤 반경 ${m(s.radius)} 안의 적 모두에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  fireRain: { name: '불화살', desc: '불붙은 화살비를 내린다. 떨어진 자리가 3초 동안 불탄다', stat: (w) => { const s = fireRainStat(w); return `반경 ${m(s.radius)} 안의 적 모두에게 ${wd(s.mult)}, 이어서 불길${cd(s.cd)}`; } },
  downpour: { name: '폭우', desc: `패시브 — 화살비·불화살이 몇 차례 더 쏟아진다(한 번에 ${pct(DOWNPOUR.mult)} 피해)`, stat: (w) => `${Math.max(1, downpourStat(w).waves)}번 더` },
  arrowStorm: { name: '화살 폭풍', desc: '주변 곳곳에 화살비가 연달아 쏟아진다', stat: (w) => { const s = arrowStormStat(w); return `화살비 ${s.count}번, 각각 ${wd(s.mult)}${cd(s.cd)}`; } },
  // 강령술사
  bones: { name: '해골 소환', desc: '함께 싸울 해골을 일으킨다. 2단계부터 궁수, 4단계부터 법사가 섞인다. 다시 쓰면 쓰러진 자리만 채운다(살아 있는 해골은 다친 그대로). 궁수·마법사·정예는 해골에게 맞아도 술사를 노린다. 해골이 한 기 서 있을 때마다 술사의 최대 체력이 6%씩 줄고, 해골이 쓰러지면 돌아온다', cap: '해골을 한 기 더 일으킨다', stat: (w) => { const s = bonesStat(w); return `${s.count}기(최대 ${s.max}기) · 체력 ${s.hp} · ${wd(s.mult)}${cd(s.cd)}`; } },
  giant: { name: '시체 거인', desc: '튼튼한 시체 거인을 하나 불러낸다. 나타날 때 주변 적의 시선을 끈다', cap: '쓰러질 때 터지며 주변 적에게 피해를 준다', stat: (w) => { const s = giantStat(w); return `체력 ${s.hp} · ${wd(s.mult)}${cd(s.cd)}`; } },
  boneMastery: { name: '해골 숙련', desc: `패시브 — 해골이 더 강하고 튼튼해진다. ${BONE_MASTERY.at}단계부터 해골이 한 기 더 나온다`, stat: (w) => `피해 +${pct(BONE_MASTERY.mult * Math.max(1, w.ranks.boneMastery ?? 0))} · 체력 +${pct(BONE_MASTERY.hp * Math.max(1, w.ranks.boneMastery ?? 0))}` },
  lord: { name: '해골 왕 강림', desc: '가장 강한 소환수인 해골 왕을 불러낸다. 휘두르면 주변 적까지 함께 베고, 머무는 동안 다른 소환수가 강해진다', cap: '해골 둘을 거느리고 온다', stat: (w) => { const s = lordStat(w); return `${sec(s.life)} 동안 · 체력 ${s.hp} · 반경 ${LORD.splash}m 안의 적에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  curse: { name: '죽음의 표식', desc: '땅에 표식을 새긴다. 표식 안의 적은 피해를 더 받고, 소환수가 먼저 공격한다. 사슬 문도 녹인다', cap: '표식 안의 시체가 해골로 일어난다', stat: (w) => { const s = curseStat(w); return `반경 ${m(s.radius)}, ${sec(s.time)} 동안 받는 피해 +${pct(s.amp)}${cd(s.cd)}`; } },
  plague: { name: '역병', desc: '지정한 곳에 역병을 퍼뜨린다. 그 안의 적은 계속 피해를 입는다', stat: (w) => { const s = plagueStat(w); return `반경 ${m(s.radius)}, ${sec(PLAGUE.time)} 동안 0.5초마다 ${wd(s.mult)}${cd(s.cd)}`; } },
  curseMastery: { name: '표식 숙련', desc: '패시브 — 죽음의 표식이 넓어지고, 표식 안의 적이 받는 피해가 더 커진다', stat: (w) => `범위 +${pct(CURSE_MASTERY.radius * Math.max(1, w.ranks.curseMastery ?? 0))} · 받는 피해 +${pct(CURSE_MASTERY.amp * Math.max(1, w.ranks.curseMastery ?? 0))}p` },
  corpseBlast: { name: '시체 폭발', desc: '지정한 곳 주변의 시체를 모두 터뜨린다. 폭발로 죽은 적도 연달아 터진다. 시체가 없으면 쓸 수 없다', stat: (w) => { const s = corpseStat(w); return `시체 최대 체력의 ${pct(s.hp)} 피해 · 반경 ${CORPSE.blast}m${cd(s.cd)}`; } },
  spear: { name: '뼈 창', desc: '지나는 길의 적을 모두 꿰뚫는 뼈 창을 던진다', stat: (w) => { const s = spearStat(w); return `${wd(s.mult)}${cd(s.cd)}`; } },
  boneArmor: { name: '뼈 갑옷', desc: '피해를 흡수하는 뼈 갑옷을 두른다', stat: (w) => { const s = boneArmorStat(w); return `${BONE_ARMOR.time}초 동안 최대 체력의 ${pct(s.absorb)}까지 흡수${cd(s.cd)}`; } },
  drain: { name: '생명 흡수', desc: '패시브 — 나와 해골이 준 피해의 일부만큼 체력을 회복한다', stat: (w) => `준 피해의 ${pct(DRAIN.per * Math.max(1, w.ranks.drain ?? 0))}` },
  // 전설 무기가 주는 스킬(GEAR_SKILLS) — 수치 줄은 효과를 넣을 때
  finale: { name: '종언', desc: '최대 체력의 일부를 잃고(체력 1은 남는다) 앞쪽 넓은 부채꼴로 불길한 검붉은 검기를 날린다', stat: (w) => { const s = finaleStat(w); return `최대 체력 ${pct(FINALE.hp)}를 잃고 반경 ${m(FINALE.radius)} · ${FINALE.arc}° 안의 적 모두에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  march: { name: '행진', desc: '해골 병사들을 한 줄로 세워 가리킨 쪽으로 돌격시킨다. 지나가며 닿는 적을 들이받는다. 해골이 없으면 쓸 수 없다', stat: () => `재사용 ${LEGEND2.marchCd}초` },
  runaway: { name: '폭주하는 시간', desc: '시간을 풀어 놓는다. 그동안은 재사용 대기도 마력도 보지 않고 스킬을 쓴다. 끝나면 시간의 반동으로 모든 스킬이 잠긴다', stat: () => `${TIME.run.time}초 동안 · 반동 ${TIME.run.recoil}초 · 재사용 ${TIME.run.cd}초` },
  banner: { name: '깃발 꽂기', desc: '가리킨 곳에 원정대 깃발을 꽂는다. 원정대 병사 둘이 달려와 함께 싸운다', stat: () => `${LEGEND2.bannerLife}초 · 재사용 ${LEGEND2.bannerCd}초` },
  graveKing: { name: '무덤 왕의 귀환', desc: '땅을 가르고 거대한 해골 왕의 상반신을 불러낸다. 곁을 따라다니며 다가오는 적을 양팔로 번갈아 내리친다', stat: (w) => { const s = graveKingStat(w); return `${sec(GRAVE_KING.life)} 동안 따라다님 · 체력 ${s.hp} · 둘레 ${m(GRAVE_KING.reach)} 안의 적 모두에게 ${wd(s.mult)}${cd(s.cd)}`; } },
  prison: { name: '뼈 감옥', desc: '지정한 곳 주변의 적을 뼈 감옥에 가둔다', stat: (w) => { const s = prisonStat(w); return `반경 ${m(s.radius)} 안의 적에게 ${wd(s.mult)} · ${sec(s.time)} 속박(보스 ${sec(PRISON.big)})${cd(s.cd)}`; } },
  // 역병 루트의 물약 칸(배우지 않는다)
  plagueKing: { name: '역병의 왕', desc: '역병 게이지가 가득 차야 쓸 수 있다. 게이지를 모두 써서 30초 동안 검은 기사가 된다. 밀려나지 않고, 받는 피해가 줄고, 준 피해의 일부를 체력으로 빨아들인다. Q W E R에 끼운 스킬은 단계가 오르고, 그중 기억한 것은 검은 스킬로 깨어난다', stat: () => `게이지를 모두(${PLAGUE_MAX}) 써서 ${sec(BLIGHT.king.time)} 동안 · 받는 피해 −${pct(BLIGHT.king.guard)} · 준 피해의 ${pct(BLIGHT.king.leech)} 흡수 · 칸 스킬 +${BLIGHT.king.lift}단계` },
  kingEnd: { name: '역병의 군주', desc: '긴 검을 땅에 꽂는다. 둘레의 적을 모두 끌어당기고 검은 웅덩이가 크게 터진다. 변신은 풀리지 않는다', stat: () => `둘레 ${m(BLIGHT.king.lord.pull)}를 끌어당겨 ${sec(BLIGHT.king.lord.stun)} 묶음 · 반경 ${m(BLIGHT.king.lord.r)} ${wd(BLIGHT.king.lord.mult)}${cd(BLIGHT.king.lord.cd)}` },
};
export const skillName = (id: SkillId) => SKILL_TEXT[id].name;
// 검은 판(역병 루트, 검은 기사인 동안 그 칸에서): 원래 스킬로 친다(단계·룬·전설이 그대로)
const DARK_TEXT: Partial<Record<SkillId, string>> = {
  cleave: '긴 검으로 둘레를 거의 한 바퀴 벤다. 벤 줄이 1초 뒤 한 번 더 터진다',
  dash: '두 배 길게 내달려 길 위의 적을 끌고 가다 끝에서 내동댕이친다',
  throw: '도끼가 검은 실을 끌고 날아가, 맞은 적들을 꿰어 내 앞으로 끌어온다',
  graze: '지나친 적마다 0.5초 뒤 검은 잔상이 한 번 더 벤다',
  fireball: '터진 자리에 검은 불길이 3초 동안 남는다',
  frost: '얼었던 적이 깨질 때 검은 가시 파편이 사방으로 튄다',
  lightning: '세 줄기가 연달아 떨어진다',
  rockSpike: '솟은 자리를 작은 검은 가시가 빙 둘러 솟아, 가운데 적을 3초 동안 가둔다',
  pierce: '굵은 검은 화살. 꿰뚫은 적마다 가시가 터진다',
  spread: '일곱 갈래로 쏜다',
  rain: '떨어진 자리에 가시 장판이 남는다',
  swoop: '매 대신 까마귀 떼가 덮친다',
  bones: '해골 대신 작은 검은 기사들이 선다',
  curse: '표식이 붙은 적이 죽으면 표식이 둘레의 적에게 옮는다',
  spear: '바닥에서 검은 창이 줄지어 솟는다',
  corpseBlast: '터진 자리에 검은 가시가 솟아 둘레 적을 붙잡는다',
};

// 스킬 아이콘: skill_icons.png(64px 8×11, tools/skill_sheet.py)의 몇 번째 칸인가. 줄 순서는 TABS(한 줄에 탭 둘) + 전설 스킬. 23·71번은 빈 칸. 80~83 대지(tools/earth_icons.py)
const ICON: Record<SkillId, number> = {
  cleave: 0, thrust: 1, form: 2, resolve: 3, dash: 4, shout: 5, plate: 6, unbowed: 7,
  throw: 8, bounce: 9, axes: 10, chainAxe: 11, mark: 12, graze: 13, echo: 14, flash: 15,
  flameEdge: 16, frostEdge: 17, reforge: 18, unleash: 19, greatsword: 20, finale: 21, banner: 22,
  fireball: 24, firefield: 25, embers: 26, comet: 27, frost: 28, ward: 29, frostArmor: 30, blizzard: 31,
  lightning: 32, chain: 33, static: 34, tempest: 35, afterimage: 36, swap: 37, lingering: 38, retrace: 39,
  pierce: 40, spread: 41, crit: 42, focus: 43, grapple: 44, flip: 45, momentum: 46, breath: 47,
  rain: 48, fireRain: 49, downpour: 50, arrowStorm: 51, swoop: 52, ride: 53, assist: 54, flock: 55,
  bones: 56, giant: 57, boneMastery: 58, lord: 59, curse: 60, plague: 61, curseMastery: 62, corpseBlast: 63,
  spear: 64, boneArmor: 65, drain: 66, prison: 67, graveKing: 68, march: 69, runaway: 70,
  plagueKing: 75, kingEnd: 79,
  rockSpike: 80, spikeLine: 81, softGround: 82, worm: 83,
};
function paintIcon(el: HTMLElement, id: SkillId | null, size: number) {
  const i = id && ICON[id === 'cleave' && learned.chainAxe ? 'chainAxe' : id]; // 사슬 도끼를 배우면 가르기 자리에 사슬 그림
  el.style.backgroundImage = id ? `url(${skillIcons})` : 'none';
  el.style.backgroundSize = `${size * 8}px ${size * 11}px`;
  el.style.backgroundPosition = id ? `${-(i! % 8) * size}px ${-((i! / 8) | 0) * size}px` : '';
  el.classList.toggle('plague-ic', !!id && SKILLS[id].cls === 'plague');
}

// 직업에 맞게 구르기 글자·장비 칸 아이콘을 바꾼다(스킬 버튼 그림은 끼운 스킬을 따라 showKeys가)
function showClass(c: HeroClass) {
  cls = c;
  const roll = $('#roll');
  roll.hidden = !ROLL.on;
  roll.firstChild!.textContent = c === 'wizard' ? '이동' : '구르기';
  roll.title = c === 'wizard' ? `순간이동 (스페이스): 바라보는 쪽으로 ${BLINK.dist}m, 잠깐 무적, ${BLINK.cd}초` : `구르기 (스페이스): 바라보는 쪽으로 ${ROLL.dist}m 구르는 동안 무적, ${ROLL.cd}초`;
  for (const slot of Object.values(gearSlots)) slot.style.backgroundImage = `url(${GEAR_ICONS[c]})`;
  resBar.className = RESOURCE[c]; // 기력 초록, 마나 파랑
  shownKeys = '';
}

// 스킬 한 줄 설명(툴팁·스킬 창): 지금 단계(안 배웠으면 1단계) 수치, 다음 단계, 5단계 효과
function skillLines(w: World, id: SkillId): string[] {
  const t = SKILL_TEXT[id];
  if (SKILLS[id].cls === 'plague') return [t.desc, t.stat?.(w) ?? ''].filter(Boolean); // 물약 칸: 단계 없음
  const r = w.ranks[id] ?? 0;
  const at = (n: number) => t.stat?.({ ...w, ranks: { ...w.ranks, [id]: n } }) ?? '';
  return [t.desc, isPassive(id) ? '' : `비용: ${resName(w.cls)} ${skillCost(w.cls, id)}`, r ? `현재: ${at(r)}` : `배우면: ${at(1)}`, r && r < RANK_MAX ? `다음 단계: ${at(r + 1)}` : '', t.cap ? `5단계 달성 시: ${t.cap}${mastered(w, id) ? ' ✓' : ''}` : '', r && gearBonus(w, id) ? `장비: +${rank(w, id) - r}단계${rank(w, id) > RANK_MAX ? ' (초월)' : ''}` : ''].filter(Boolean);
}

// 스킬 버튼: 끼운 스킬의 그림·단계·[+]·툴팁(칸·단계·포인트가 바뀔 때만 다시 씀)
const SKILL_PX = matchMedia('(pointer: coarse)').matches ? 56 : 40; // 터치 화면은 버튼이 크다(index.html의 @media (pointer: coarse))
let shownKeys = '';
function showKeys(w: World) {
  learned = w.ranks; // 되돌리기(respec)는 ranks를 새 객체로 바꾼다
  const key = JSON.stringify([w.ranks, w.points, w.keys, w.level, w.mods, w.route, kingOn(w), w.gifts]);
  if (key === shownKeys) return;
  shownKeys = key;
  for (const [btn, k] of SKILL_BUTTONS()) {
    const id = k === 'fifth' ? (w.route === 'plague' ? fifthSkill(w) : null) : kingSlot(w, k); // 역병 루트의 물약 칸: 역병의 왕, 변신 중엔 역병의 군주(2막 엔딩 전엔 잠김). 변신 중 칸 스킬이 기억한 것이면 검은 판
    const dark = k !== 'fifth' && !!id && darkOn(w, id);
    btn.classList.toggle('dark', dark);
    const r = id ? w.ranks[id] ?? 0 : 0;
    paintIcon(btn, id, SKILL_PX);
    const rk = btn.querySelector<HTMLElement>('.rank')!;
    rk.textContent = id && r ? String(rank(w, id)) : '';
    rk.classList.toggle('boost', !!id && rank(w, id) > r); // 장비 보너스: 초록, 초월(6·7): 금색
    rk.classList.toggle('over', !!id && rank(w, id) > RANK_MAX);
    btn.classList.toggle('locked', !id);
    const up = !!id && !learnBlock(w, id);
    btn.classList.toggle('can', up || (!id && !!w.points));
    (btn.querySelector('.up') as HTMLElement).hidden = !up;
    btn.title = k === 'fifth' && !id ? '역병의 군주 — 2막 엔딩을 지나면 깨어난다' : id && dark ? `${DARK_NAMES[id]} (${KEY_LABEL[k]}) · ${r}단계 — 검은 판\n${DARK_TEXT[id] ?? ''}\n${skillLines(w, id).join('\n')}` : id ? `${SKILL_TEXT[id].name} (${KEY_LABEL[k]}) · ${r}단계\n${skillLines(w, id).join('\n')}` + (up ? '\n[+] 또는 Shift+키: 단계 올리기' : '') + '\nT: 스킬 창' : `${KEY_LABEL[k]} 칸 비어 있음 — T(스킬 창)에서 배운 스킬을 끼운다`;
  }
}

// 스킬 트리 창: 계열 탭 셋 중 고른 탭의 [1단계, 2단계, 패시브, 궁극기]. 배우기 [+], 칸 끼우기 Q W E R, 모두 되돌리기(금화)
let treeTab = 0; // 고른 탭(창을 닫았다 열어도 그대로)
export function showTree(w: World, h: { learn(id: SkillId): void; bind(key: SkillName, id: SkillId): void; respec(): void }) {
  learned = w.ranks;
  const dlg = document.querySelector<HTMLDialogElement>('#tree')!;
  const el = (tag: string, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  $('#tree-title').textContent = `스킬 — 포인트 ${w.points}` + (w.points ? ' (+로 배우기)' : '');
  // 탭 머리: 계열 이름 · 찍은 포인트, 지금 배울 수 있는 스킬이 있으면 ●
  const barX = document.querySelector('#tree .tabbar')?.scrollLeft ?? 0; // 탭을 눌러 다시 그려도 밀어 둔 자리 그대로
  const bar = el('nav', 'tabbar');
  TREES[w.cls].forEach((tab, i) => {
    const spent = tab.skills.reduce((s, id) => s + (w.ranks[id] ?? 0), 0);
    const b = el('button', i === treeTab ? 'on' : '', `${tab.name}${spent ? ` · ${spent}` : ''}${tab.skills.some((id) => !learnBlock(w, id)) ? ' ●' : ''}`);
    b.addEventListener('click', () => {
      treeTab = i;
      showTree(w, h);
    });
    bar.insertBefore(b, tab.name === '대지' ? bar.lastElementChild : null); // 대지는 잔상 왼쪽에 보인다. TREES 순서는 그대로(장비 옵션이 탭 번호로 저장된다)
  });
  // 빛 루트: 빛 탭(sim/light.ts), 역병 루트: 역병 탭(직업 주력 넷의 검은 판) — 직업 탭 뒤에 하나 더. 둘 다 배우지 않는다(2막 보스를 쓰러뜨리면 열린다)
  const lightTab = w.route === 'light' ? TREES[w.cls].length : -1;
  const darkTab = w.route === 'plague' ? TREES[w.cls].length : -1;
  if (treeTab >= TREES[w.cls].length && treeTab !== lightTab && treeTab !== darkTab) treeTab = 0;
  const opened = [0, 1, 2, 3, GIFT_END].filter((b) => hasGift(w.gifts, b)).length;
  if (darkTab >= 0 || lightTab >= 0) {
    const b = el('button', `${darkTab >= 0 ? 'plague' : 'light'}${treeTab === TREES[w.cls].length ? ' on' : ''}`, `${darkTab >= 0 ? '역병' : '빛'} · ${opened}/5`);
    b.addEventListener('click', () => ((treeTab = TREES[w.cls].length), showTree(w, h)));
    bar.append(b);
  }
  if (treeTab === lightTab || treeTab === darkTab) {
    const light = treeTab === lightTab;
    const col = el('section', light ? 'light-tab' : 'plague-tab');
    col.append(el('p', 'light-note', light ? '내 스킬·장비는 그대로, 그 위에 빛이 얹힌다. 2막 우두머리를 구할 때마다 하나씩 열린다.' : `역병 게이지 ${Math.round(w.plague ?? 0)}/${PLAGUE_MAX} — 평타가 적을 맞힐 때마다 조금, 스킬을 쓸 때마다 더 찬다. 가득 차면 물약 칸(1)에서 「역병의 왕」을 쓸 수 있다. 검은 기사가 되면 Q W E R에 끼운 스킬은 단계가 오르고, 그중 기억한 것은 검은 스킬로 깨어난다.`));
    const rows: [string, string, boolean, SkillId | null][] = light
      ? LIGHT_GIFTS.map((name, i) => [name, LIGHT_GIFT_TEXT[i], hasGift(w.gifts, i === 4 ? GIFT_END : i), null])
      : [...plagueTab(w.cls).skills.map((id, i): [string, string, boolean, SkillId | null] => [DARK_NAMES[id]!, DARK_TEXT[id] ?? '', i < giftCount(w.gifts), id]), ['역병의 군주', SKILL_TEXT.kingEnd.desc, hasGift(w.gifts, GIFT_END), 'kingEnd']];
    const where = ['뱃사공', '약탈자 우두머리', '광산 감독관', '문지기 사제', '2막 엔딩'];
    rows.forEach(([name, text, on, id], i) => {
      const card = el('div', `sk ${light ? 'light' : 'dark'}${on ? '' : ' unlearned'}`);
      const icon = el('div', light ? 'ic light-ic' : 'ic');
      if (id) paintIcon(icon, id, 32);
      else icon.textContent = '✦';
      const body = el('div', 'body');
      const head = el('div', 'head');
      head.append(el('b', '', name), el('span', 'lv', on ? (light ? '열림' : '기억함') : '잠김'));
      if (!light && id && id !== 'kingEnd') head.append(el('i', '', `${KEY_LABEL[KEYS[i]]} 칸 · ${SKILL_TEXT[id].name}`));
      body.append(head, el('small', '', text));
      if (!on) body.append(el('small', 'why', `🔒 ${i < 4 ? `${josa(where[i], '을/를')} ${light ? '구하면' : '쓰러뜨리면'}` : '2막 엔딩에서'}`));
      card.append(icon, body);
      col.append(card);
    });
    $('#tree-tabs').replaceChildren(bar, col);
  } else $('#tree-tabs').replaceChildren(
    bar,
    ...[TREES[w.cls][treeTab]].map((tab) => {
      const col = el('section', '');
      // 탭의 스킬 4개 + 입은 전설이 이 탭에 주는 스킬(주황 테두리, 포인트로 못 올린다)
      const gear = GEAR_SKILL_LIST.filter((id) => SKILLS[id].cls === w.cls && SKILLS[id].tab === treeTab && rank(w, id));
      for (const id of [...tab.skills, ...gear]) {
        const legend = !!GEAR_SKILLS[id];
        const r = legend ? 1 : (w.ranks[id] ?? 0);
        const block = legend ? '최고 단계' : learnBlock(w, id); // 전설 스킬은 + 버튼·잠금 줄 없이
        const card = el('div', `sk${r ? '' : ' unlearned'}${legend ? ' legend' : ''}`);
        const icon = el('div', 'ic');
        paintIcon(icon, id, 32);
        const body = el('div', 'body');
        const head = el('div', 'head');
        const lv = el('span', 'lv', legend ? '전설' : `${r}/${RANK_MAX}`);
        const extra = r ? rank(w, id) - r : 0;
        if (extra) lv.append(el('em', rank(w, id) > RANK_MAX ? 'over' : 'boost', ` +${extra} → ${rank(w, id)}`)); // 장비 보너스(초록), 초월(금색)
        head.append(el('b', '', SKILL_TEXT[id].name), lv);
        if (isPassive(id)) head.append(el('i', '', '패시브'));
        if (!block) {
          const up = el('button', 'up', '+');
          up.title = r ? '단계 올리기' : '배우기';
          up.addEventListener('click', () => h.learn(id));
          head.append(up);
        }
        body.append(head);
        for (const line of skillLines(w, id)) body.append(el('small', '', line));
        if (block && block !== '스킬 포인트 없음' && block !== '최고 단계') body.append(el('small', 'why', `🔒 ${block}`));
        if (r && !isPassive(id)) {
          const keys = el('div', 'keys');
          for (const k of slotsOf(w)) {
            const b = el('button', w.keys[k] === id ? 'on' : '', KEY_LABEL[k]);
            b.title = `${KEY_LABEL[k]} 칸에 끼우기` + (w.keys[k] && w.keys[k] !== id ? ` (지금: ${SKILL_TEXT[w.keys[k]!].name})` : '');
            b.addEventListener('click', () => h.bind(k, id));
            keys.append(b);
          }
          body.append(keys);
        }
        card.append(icon, body);
        col.append(card);
      }
      return col;
    }),
  );
  bar.scrollLeft = barX;
  const spent = Object.values(w.ranks).reduce((s, r) => s + (r ?? 0), 0) - 1;
  const respecBtn = $('#tree-respec') as HTMLButtonElement;
  respecBtn.textContent = `포인트 모두 되돌리기 — 금화 ${RESPEC} (지금 ${w.gold})`;
  respecBtn.disabled = spent <= 0 || w.gold < RESPEC;
  respecBtn.onclick = () => h.respec();
  if (!dlg.open) dlg.showModal();
}

// 옵션 한 줄 설명
// 스킬 옵션: 대상 스킬·탭 이름, 안 배운 스킬이면 표시(learned는 장비 칸·보관함을 그릴 때 맞춘다)
let learned: World['ranks'] = {};
let setNow: Record<SetId, number> = { hunter: 0, rift: 0 }; // 입은 세트 조각 수(세트 줄을 밝힐 때)
const skillAffix = (a: Affix) => `${SKILL_TEXT[a.skill!].name} +${a.value}${learned[a.skill!] ? '' : ' (아직 배우지 않음)'}`;
const AFFIX_TEXT: Record<Affix['kind'], (v: number, a: Affix) => string> = {
  dmg: (v) => `피해 +${v}%`,
  speed: (v) => `공격 속도 +${v}%`,
  leech: (v) => `준 피해의 ${v}%만큼 체력 회복`,
  crit: (v) => `${v}% 확률로 치명타(피해 2배)`,
  life: (v) => `최대 체력 +${v}`,
  guard: (v) => `받는 피해 −${v}%`,
  regen: (v) => `초당 체력 ${v / 10} 회복`,
  thorns: (v) => `받은 근접 피해의 ${v}% 반사`,
  move: (v) => `이동 속도 +${v}%`,
  mana: (v) => `최대 ${resName(cls)} +${v}`,
  manaRegen: (v) => `${resName(cls)} 회복 속도 +${v}%`,
  skill: (_, a) => skillAffix(a),
  tab: (v, a) => `${TREES[cls][a.tab!].name} 탭의 모든 스킬 +${v}`,
  allSkills: (v) => `모든 스킬 +${v}`,
  unique: () => '',
  socket: () => '',
  keyCd: (v, a) => `${KEY_LABEL[a.key!]} 칸 스킬의 재사용 대기 −${v}%`,
  awake: (_, a) => (a.u ? `「${UNIQUES[a.u].name}」 ${UNIQUES[a.u].desc}` : '아직 고르지 않음 — 대장장이에게서 고를 수 있다'),
};
// 담금질 줄: ★ 수치, 깨어남들
const STAR_FULL = (n: number) => '★'.repeat(n) + '☆'.repeat(FORGE.max - n);
function forgeLines(list: Affix[]): string[] {
  const s = list.find((a) => a.star);
  return [...(s ? [`담금질 ${STAR_FULL(s.star!)} — ${AFFIX_TEXT[s.kind](s.value, s)}`] : []), ...list.filter((a) => a.awake || a.kind === 'awake').map((a) => `깨어남: ${AFFIX_TEXT[a.kind](a.value, a)}`)];
}

// 룬 이름: '질풍 룬', '가르기 룬 +2', 'Q 칸 룬'. 효과: 옵션 한 줄과 같은 글
export function runeName(r: Rune): string {
  const a = runeAffix(r);
  if (!a) return '룬';
  if (a.kind === 'keyCd') return `${KEY_LABEL[a.key!]} 칸 룬`;
  if (a.kind === 'skill') return `${SKILL_TEXT[a.skill!].name} 룬 +${a.value}`;
  return `${STAT_RUNES[r].name} 룬`;
}
setRuneNamer(runeName);
const runeEffect = (a: Affix) => (a.kind === 'skill' ? `${SKILL_TEXT[a.skill!].name} +${a.value}${learned[a.skill!] ? '' : ' (아직 배우지 않음)'}` : AFFIX_TEXT[a.kind](a.value, a));
// 소켓 줄: 꽂힌 룬(◆ 이름: 효과)과 빈 소켓(◇)
const socketLines = (list: Affix[]) => [...runesIn(list).map((a) => `◆ ${runeName(a.r!)}: ${runeEffect(a)}`), ...Array.from({ length: socketsOf(list) - runesIn(list).length }, () => '◇ 빈 소켓')];

// 세트 이름과 효과 줄(입은 수만큼 ●)
const SET_NAME: Record<SetId, string> = { hunter: '정예 사냥꾼', rift: '틈에서 나온 자' };
const SET_LINES: Record<SetId, [number, string][]> = {
  hunter: [
    [2, `정예·보스에게 주는 피해 +${Math.round((SET_HUNTER.dmg - 1) * 100)}%, 정예를 잡으면 기력·마나 +${SET_HUNTER.res}`],
    [4, `정예를 잡으면 ${SET_HUNTER.time}초 동안 그 정예의 특성을 얻는다`],
  ],
  rift: [
    [2, `결빙의 궤적 — 스킬에 맞은 적의 발밑에 얼음 궤적이 생기고, ${CUT.delay}초 뒤 터져 냉기 피해를 주고 ${RIFT.freeze}초 동안 얼린다`],
    [4, `잔상 — 스킬을 쓰면 얼음 분신이 바로 전에 쓴 다른 스킬을 함께 쓴다(피해 ${Math.round(RIFT.echoMult * 100)}%, 기력·마나 소모와 재사용 대기 없음)`],
  ],
};

// 장비 설명의 조각: 기본 수치, 고유 효과, 옵션 줄들, 세트 효과([줄, 켜짐] — 세트 조각만)
function gearParts(it: GearItem) {
  const t = it.tier - 1;
  const c = CLASSES[cls];
  const wpn = c.weapons[t];
  const base = {
    weapon: `${{ knight: '공격', wizard: '마력탄', ranger: '화살', necromancer: '뼈 화살' }[cls]} ${wpn.dmg[0]}–${wpn.dmg[1]}, ${wpn.interval}초${cls === 'ranger' ? ` (${RANGER.far}m 밖 +${Math.round((RANGER.farMult - 1) * 100)}%)` : ''}`,
    armor: `받는 피해 −${Math.round(c.armors[t].reduce * 100)}%`,
    helm: `최대 체력 +${c.helms[t].hp}`,
    boots: `이동 속도 +${Math.round(c.boots[t].move * 100)}%`,
  }[it.kind];
  const u = uniqueOf(it);
  return {
    base,
    desc: u ? UNIQUES[u].desc + (u === 'collectorCrown' && shownWorld ? ` — 지금 +${crownPct(shownWorld)}%` : '') : '',
    lore: (u && UNIQUES[u].lore) || '', // 시간 전설: 설명 아래 한 줄
    affixes: plainAffixes(it.affixes).map((a) => AFFIX_TEXT[a.kind](a.value, a)).filter(Boolean),
    sockets: socketLines(it.affixes),
    forge: forgeLines(it.affixes),
    set: u && UNIQUES[u].set ? setOf(UNIQUES[u].set!) : null,
  };
}

const setOf = (id: SetId) => ({ title: `${SET_NAME[id]} (${setNow[id]}/4)`, lines: SET_LINES[id].map(([n, t]): [string, boolean] => [`${n}부위: ${t}`, setNow[id] >= n]) });

// 장비의 수치·옵션 설명 줄들(한 줄 요약용)
function gearLines(it: GearItem): string[] {
  const p = gearParts(it);
  const set = p.set ? [p.set.title, ...p.set.lines.map(([t, on]) => `${on ? '●' : '○'} ${t}`)] : [];
  return [p.base, ...(p.desc ? [`★ ${p.desc}`] : []), ...p.affixes, ...p.forge, ...p.sockets, ...set];
}

// 장비 그림 색: 아이템마다 다르다(등급은 테두리로만). 고유 장비는 입었을 때와 같은 원색(look), 아니면 첫 옵션의 색, 일반은 원래 색
// 아이콘 색: 고유 장비의 제 색만. 옵션 색은 입히지 않는다(치명 주황·생명 초록이 등급 색과 겹쳐 마법이 전설처럼 보였다)
const iconColor = (it: GearItem) => {
  if (artOf(it)) return undefined; // 전설 그림은 제 색 그대로
  const u = uniqueOf(it);
  return (u && UNIQUES[u].look) || undefined;
};
// 색 하나 = svg 색 필터 하나(처음 쓸 때 #tints에 만든다): 밝기 × 색 × 1.5를 90% + 원래 색 10%. 어두운 아이콘 바탕은 어두운 채로 남는다
function tint(color?: string): string {
  if (!color) return 'none';
  const id = `tint-${color.slice(1)}`;
  if (!document.getElementById(id)) {
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
    const lum = [0.3, 0.59, 0.11];
    const rows = rgb.map((c, i) => [...lum.map((l, j) => (i === j ? 0.1 : 0) + 0.9 * 1.5 * c * l), 0, 0].map((v) => v.toFixed(3)).join(' '));
    const ns = 'http://www.w3.org/2000/svg';
    const f = document.createElementNS(ns, 'filter');
    const m = document.createElementNS(ns, 'feColorMatrix');
    f.id = id;
    f.setAttribute('color-interpolation-filters', 'sRGB');
    m.setAttribute('values', `${rows.join(' ')} 0 0 0 1 0`);
    f.append(m);
    document.querySelector('#tints')!.append(f);
  }
  return `url(#${id})`;
}
// 아이콘 칸(.slot)에 그 장비의 그림 색: 칸의 ::before가 같은 그림을 이 필터로 다시 그린다(테두리는 물들지 않는다)
// 시간 전설: 칸에 푸른 잔광·시계 문양(.time)
const timeMark = (el: HTMLElement, it: GearItem) => el.classList.toggle('time', !!UNIQUES[uniqueOf(it)!]?.time);
const paintSlot = (el: HTMLElement, it: GearItem) => (el.style.setProperty('--tint', tint(iconColor(it))), timeMark(el, it));

// 장비 툴팁(디아블로식): 마우스를 올리면 커서 옆에. 터치는 누르면 아래에 설명이 나오므로 띄우지 않는다
const tip = $('#tip');
const Q_NAME = ['일반', '마법', '희귀', '전설', '세트'];
const Q_COLOR = ['#e8e0d0', 'var(--magic)', 'var(--rare)', 'var(--legend)', 'var(--set)'];
const mk = (tag: string, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
function fillTip(it: GearItem, note: string, foot: string) {
  const q = quality(it);
  const p = gearParts(it);
  tip.style.setProperty('--q', Q_COLOR[q]);
  const head = mk('header', '');
  head.append(mk('b', '', nameOf(it.kind, it.tier, it.affixes)), mk('small', '', `${Q_NAME[q]} ${SLOT_NAME[it.kind]} · ${it.tier}단계`));
  const parts = [head, mk('section', 'base', p.base)];
  if (p.desc) parts.push(mk('section', 'uniq', p.desc));
  if (p.lore) parts.push(mk('section', 'lore', p.lore));
  if (p.affixes.length) {
    const s = mk('section', 'aff');
    s.append(...p.affixes.map((a) => mk('div', '', a)));
    parts.push(s);
  }
  if (p.forge.length) {
    const s = mk('section', 'forge');
    s.append(...p.forge.map((a) => mk('div', '', a)));
    parts.push(s);
  }
  if (p.sockets.length) {
    const s = mk('section', 'sock-lines');
    s.append(...p.sockets.map((a) => mk('div', a.startsWith('◇') ? 'off' : '', a)));
    parts.push(s);
  }
  if (p.set) {
    const s = mk('section', 'set');
    s.append(mk('div', 'set-name', p.set.title), ...p.set.lines.map(([t, on]) => mk('div', on ? '' : 'off', `${on ? '●' : '○'} ${t}`)));
    parts.push(s);
  }
  if (note) parts.push(mk('section', note.startsWith('▲') ? 'up' : note.startsWith('▼') ? 'down' : 'worn', note));
  if (foot) parts.push(mk('footer', '', foot));
  tip.replaceChildren(...parts);
}
// 마우스: 커서 오른쪽 아래(넘치면 왼쪽). 손가락(touch): 가리지 않게 손가락 위, 가로는 가운데
function placeTip(x: number, y: number, touch: boolean) {
  const r = tip.getBoundingClientRect();
  const left = touch ? x - r.width / 2 : x + 18 + r.width > innerWidth - 8 ? x - 18 - r.width : x + 18;
  const top = touch ? y - r.height - 36 : y + 18;
  tip.style.left = `${Math.max(8, Math.min(left, innerWidth - r.width - 8))}px`;
  tip.style.top = `${Math.max(8, Math.min(top, innerHeight - r.height - 8))}px`;
}
export const hideTip = () => tip.matches(':popover-open') && tip.hidePopover();
const HOLD = { ms: 450, slop: 10 }; // 휴대폰: 이만큼 꾹 누르면(움직임이 slop px 안) 툴팁
// get: [장비, 비교 한 줄, 맨 아래 도움말]. 같은 칸을 다시 그려도 이벤트가 쌓이지 않게 칸마다 한 번만 달고 get만 바꾼다
const tipGet = new WeakMap<HTMLElement, () => [GearItem, string, string]>();
function tipOn(target: HTMLElement, get: () => [GearItem, string, string]) {
  if (!tipGet.has(target)) {
    let hold = 0;
    let held = false; // 꾹 눌러 띄웠다 — 손을 뗄 때의 click(HUD 칸 = 보관함 열기)은 삼킨다
    let at = [0, 0];
    const open = (x: number, y: number, touch: boolean) => {
      fillTip(...tipGet.get(target)!());
      hideTip();
      tip.showPopover(); // 맨 위 층(열린 창 위)에 띄운다
      placeTip(x, y, touch);
    };
    const stop = () => {
      clearTimeout(hold);
      hold = 0;
      hideTip();
    };
    target.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && open(e.clientX, e.clientY, false));
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      at = [e.clientX, e.clientY];
      held = false;
      hold = setTimeout(() => ((hold = 0), (held = true), open(at[0], at[1], true)), HOLD.ms);
    });
    target.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') return void (tip.matches(':popover-open') && placeTip(e.clientX, e.clientY, false));
      if (hold && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > HOLD.slop) stop(); // 끌기로 넘어간다
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) target.addEventListener(ev, stop);
    target.addEventListener('contextmenu', (e) => e.preventDefault()); // 안드로이드: 꾹 누르면 뜨는 메뉴
    target.addEventListener('click', (e) => held && ((held = false), e.stopImmediatePropagation()), true);
  }
  tipGet.set(target, get);
}

// 장비 아이콘 위치(gear_icons.png = 무기 4 + 갑옷 4 + 투구 4 + 신발 4)
// 강령술사는 마법사 아이콘 띠를 빌리되 무기는 완드(1·2단계)·로드(3·4단계)만 — 스태프는 마법사 전용
const iconTier = (it: GearItem) => (cls === 'necromancer' && it.kind === 'weapon' ? (it.tier + 1) >> 1 : it.tier);
const iconX = (it: GearItem) => `${-(SLOTS.indexOf(it.kind) * 4 + iconTier(it) - 1) * 40}px`;

// 장비 칸: 아이콘과 이름·수치·옵션(툴팁)
function showGear(w: World) {
  learned = w.ranks;
  setNow = { hunter: setCount(w, 'hunter'), rift: setCount(w, 'rift') };
  for (const kind of SLOTS) {
    const it: GearItem = { kind, tier: w.gear[kind], affixes: w.mods[kind] };
    const slot = gearSlots[kind];
    setIcon(slot, it);
    slot.dataset.q = String(quality(it));
    paintSlot(slot, it);
    tipOn(slot, () => [it, '입은 장비', '눌러서 보관함 열기']);
  }
}

// 줍는 순간 카드: 더 좋은 장비를 주우면 오른쪽에 PICK_SHOW초. 이미 입었으면 알리기만, 아니면 누르면 입는다(wear가 입었으면 true)
const PICK_SHOW = 3.5;
const pickCard = $('#pick-card');
let pickTimer = 0;
let pickSaid = false; // 카드를 띄운 프레임: 같은 내용의 장착·줍기 알림은 생략(updateHud)
export function showPick(p: GearItem & { up: number; worn: boolean }, wear: () => boolean) {
  const q = quality(p);
  const icon = Object.assign(document.createElement('div'), { className: 'slot' });
  setIcon(icon, p);
  icon.dataset.q = String(q);
  paintSlot(icon, p);
  const name = Object.assign(document.createElement('b'), { className: `q${q}`, textContent: nameOf(p.kind, p.tier, p.affixes) });
  const sub = Object.assign(document.createElement('small'), { textContent: `${Q_NAME[q]} ${SLOT_NAME[p.kind]} · ${p.tier}단계` });
  const head = document.createElement('div');
  head.append(name, sub);
  const gain = Object.assign(document.createElement('strong'), { textContent: `${p.kind === 'weapon' ? '공격' : '생존'} +${Math.max(1, Math.round(p.up * 100))}%` });
  const foot = Object.assign(document.createElement('small'), { textContent: p.worn ? '입었습니다' : '눌러서 입기 · 두면 보관함에' });
  pickCard.replaceChildren(icon, head, gain, foot);
  pickCard.style.setProperty('--q', Q_COLOR[q]);
  pickCard.classList.toggle('can-wear', !p.worn);
  pickCard.onclick = p.worn ? null : () => {
    if (wear()) foot.textContent = '입었습니다';
    pickCard.onclick = null;
    pickCard.classList.remove('can-wear');
  };
  pickCard.hidden = false;
  pickSaid = true;
  replay(pickCard);
  clearTimeout(pickTimer);
  pickTimer = window.setTimeout(() => (pickCard.hidden = true), PICK_SHOW * 1000);
}

let hintUntil = 0; // 힌트가 떠 있는 동안(ms)은 다른 알림이 덮어쓰지 않는다
export function say(text: string) {
  if (performance.now() < hintUntil) return;
  toast.classList.remove('hint');
  toast.textContent = fillName(text, heroName);
  replay(toast);
}

// 퍼즐·보스 힌트: 오래(index.html #toast.hint, HINT_SHOW초) 떠 있고 그동안 다른 알림에 덮이지 않는다
const HINT_SHOW = 7;
export function hint(text: string) {
  hintUntil = 0;
  say(text);
  toast.classList.add('hint');
  hintUntil = performance.now() + HINT_SHOW * 1000 * 0.9;
}

// 기력·마나가 모자란 스킬을 쓰려 할 때
export function sayShort(w: World, id: SkillId) {
  say(`${SKILL_TEXT[id].name}: ${resName(w.cls)}${RESOURCE[w.cls] === 'energy' ? '이' : '가'} 부족합니다 (${skillCost(w.cls, id)} 필요)`);
}

// 안 배운 스킬을 쓰려 할 때
export function sayLocked(key: SkillName) {
  say(`${KEY_LABEL[key]} 칸이 비어 있습니다 — 레벨이 오르면 스킬 포인트로 배우고, T(스킬 창)에서 끼웁니다`);
}

// 팔기·버리기는 목록이 바로 올라오므로, 더블클릭의 두 번째가 아래 장비까지 없애지 않게 무시한다
const once = (fn: () => void) => (e: MouseEvent) => {
  if (e.detail <= 1) fn();
};

// 보관함 창의 장비 한 줄: 아이콘, 등급 색 이름(mark 포함), 수치·옵션, 버튼들
function gearRow(it: GearItem, mark: string, buttons: [string, () => void][]) {
  const row = Object.assign(document.createElement('div'), { className: 'gear-row' });
  const icon = Object.assign(document.createElement('div'), { className: 'slot' });
  setIcon(icon, it);
  icon.dataset.q = String(quality(it));
  paintSlot(icon, it);
  const info = document.createElement('div');
  const name = Object.assign(document.createElement('b'), { className: `q${quality(it)}`, textContent: nameOf(it.kind, it.tier, it.affixes) + mark });
  info.append(name, Object.assign(document.createElement('small'), { textContent: gearLines(it).join(' · ') }));
  row.append(icon, info);
  for (const [text, fn] of buttons) {
    const b = Object.assign(document.createElement('button'), { textContent: text });
    b.addEventListener('click', once(fn));
    row.append(b);
  }
  return row;
}

// 보관함에서 장비가 차지한 칸 수 / 전체 칸 수
const bagCount = (bag: BagItem[], grid = BAG) => `${bag.reduce((n, it) => n + gearSize(it)[0] * gearSize(it)[1], 0)}/${grid.w * grid.h}`;
// 보관함 창에 함께 여는 야영지 창고. move: a 격자의 i번을 b 격자의 at 칸(없으면 첫 빈자리)으로 옮기고 다시 그린다. 옮겼으면 true
type Box = 'bag' | 'stash';
export type Stash = { items: BagItem[]; move(a: Box, i: number, b: Box, at?: [number, number]): boolean };
const area = (x: number, y: number, [gw, gh]: [number, number]) => `${y + 1} / ${x + 1} / span ${gh} / span ${gw}`;
let selected: number | Slot = -1; // 보관함 창에서 고른 장비: 보관함 번호 또는 입은 부위(아래에 설명·버튼)
// 인형 위 장비 칸의 가운데(PORTRAIT 영역 픽셀): 머리·무기를 든 손·몸통·발
// 인형 칸의 가운데(PORTRAIT 영역 픽셀): 머리·무기를 든 손(왼쪽)·몸통·발. 틀 크기는 그 부위 가장 큰 장비(무기·갑옷 2×3, 투구·신발 2×2)
const DOLL_AT: Record<Slot, [number, number]> = { helm: [32, 11], weapon: [14, 28], armor: [33, 29], boots: [32, 51] };
const DOLL_SIZE = (kind: Slot) => GEAR_SIZE[kind].reduce(([a, b], [c, d]) => [Math.max(a, c), Math.max(b, d)], [1, 1]) as [number, number];
const DOLL_SCALE = 5;

// 룬 아이콘: 룬 돌 그림(runes.png 한 줄 시트) + 등급 색 테두리. 스킬 룬은 왼쪽 위에 스킬 이름 첫 글자, +2는 오른쪽 아래
function runeEl(r: Rune): HTMLElement {
  const a = runeAffix(r);
  const el = Object.assign(document.createElement('span'), { className: 'rune' });
  el.style.setProperty('--rc', RUNE_COLOR[runeGrade(r)]);
  el.style.backgroundImage = `url(${runesUrl})`;
  el.style.backgroundPositionY = `${(runeIcon(r) / (runesInfo.rows - 1)) * 100}%`;
  el.style.backgroundSize = `100% ${runesInfo.rows * 100}%`;
  if (a?.kind === 'skill') el.dataset.skill = SKILL_TEXT[a.skill!].name[0];
  if (a?.kind === 'skill' && a.value > 1) el.dataset.plus = `+${a.value}`;
  return el;
}

// 장비 그림(보관함·인형 공용): 등급 색 바탕·테두리, 아이콘(고유 장비 색), 소켓 동그라미(꽂힌 룬은 그 안에),
// 왼쪽 아래 단계 점(1~4), cmp(입은 것과 비교: 양수 ▲ 음수 ▼)가 있으면 오른쪽 위 배지
function gearEl(it: GearItem, cell: number, className: string, cmp = 0): HTMLElement {
  const size = gearSize(it);
  const el = Object.assign(document.createElement('div'), { className });
  el.dataset.q = String(quality(it));
  const icon = document.createElement('i');
  setIcon(icon, it);
  // 전설 그림은 차지한 칸 전체(w×h)를 채우고, 아이콘은 짧은 변에 맞춘 정사각형
  if (artOf(it)) Object.assign(icon.style, { width: `${size[0] * cell - 4}px`, height: `${size[1] * cell - 4}px`, margin: `${-(size[1] * cell - 4) / 2}px 0 0 ${-(size[0] * cell - 4) / 2}px` });
  else icon.style.scale = String((Math.min(...size) * cell - 4) / 40);
  icon.style.filter = tint(iconColor(it));
  timeMark(el, it);
  el.append(icon);
  const n = socketsOf(it.affixes);
  if (n) {
    const socks = Object.assign(document.createElement('div'), { className: 'socks' });
    const runes = runesIn(it.affixes);
    for (let k = 0; k < n; k++) {
      const s = Object.assign(document.createElement('span'), { className: 'sock' });
      if (runes[k]) s.append(runeEl(runes[k].r!));
      socks.append(s);
    }
    el.append(socks);
  }
  const pips = Object.assign(document.createElement('div'), { className: 'pips' });
  for (let t = 1; t <= 4; t++) pips.append(Object.assign(document.createElement('b'), { className: t <= it.tier ? 'on' : '' }));
  el.append(pips);
  if (Math.abs(cmp) > 1e-9) el.append(Object.assign(document.createElement('em'), { className: cmp > 0 ? 'up' : 'down', textContent: cmp > 0 ? '▲' : '▼' }));
  if (holding) el.classList.add(runesIn(it.affixes).length < n ? 'can-sock' : 'no-sock');
  return el;
}

// 손에 든 룬(우클릭·터치로 집는다): 커서 대신 룬이 따라다니고, 장비를 누르면 그 장비의 빈 소켓에 꽂힌다
let holding: Rune | null = null;
const heldEl = document.createElement('div');
heldEl.id = 'held-rune';
function hold(r: Rune | null) {
  holding = r;
  bagDlg.classList.toggle('holding', !!r);
  heldEl.replaceChildren(...(r ? [runeEl(r)] : []));
  if (r && !heldEl.isConnected) bagDlg.append(heldEl);
}
let bagRedraw = () => {};
bagDlg.addEventListener('pointermove', (e) => (heldEl.style.translate = `${e.clientX}px ${e.clientY}px`));
bagDlg.addEventListener('close', () => hold(null));
// 룬을 든 채 창 어디든 우클릭하면 내려놓는다(룬 칸의 우클릭은 집기라 빼고). 창 안에서는 브라우저 메뉴를 띄우지 않는다
bagDlg.addEventListener('pointerdown', (e) => {
  if (e.button !== 2 || !holding || (e.target as Element).closest('.rune-slot')) return;
  hold(null);
  bagRedraw();
});
bagDlg.addEventListener('contextmenu', (e) => e.preventDefault());
bagDlg.addEventListener('cancel', (e) => {
  if (!holding) return;
  e.preventDefault(); // Esc: 창을 닫지 않고 든 룬만 내려놓는다
  hold(null);
  bagRedraw();
});

// 인형: 지금 장비를 입은 주인공 위에 부위별 칸. 칸을 누르면 고르고, 보관함 장비를 끌어다 놓으면 입는다
function showDoll(w: World, cell: number, onPick: (s: Slot) => void) {
  const doll = $('#doll');
  const hero = doll.querySelector('canvas')!;
  void setHeroGear(w.gear, w.cls, looksOf(w)).then(() => drawHeroPortrait(hero, DOLL_SCALE));
  doll.replaceChildren(
    hero,
    ...SLOTS.map((kind) => {
      const it: GearItem = { kind, tier: w.gear[kind], affixes: w.mods[kind] };
      const el = Object.assign(document.createElement('div'), { className: `doll-slot${selected === kind ? ' sel' : ''}` });
      el.dataset.slot = kind;
      el.dataset.name = SLOT_NAME[kind];
      const [fw, fh] = DOLL_SIZE(kind);
      el.style.left = `${(DOLL_AT[kind][0] / PORTRAIT.w) * 100}%`;
      el.style.top = `${(DOLL_AT[kind][1] / PORTRAIT.h) * 100}%`;
      el.style.width = `calc(var(--c) * ${fw})`;
      el.style.height = `calc(var(--c) * ${fh})`;
      const g = gearEl(it, cell, 'bag-item worn');
      const [gw, gh] = gearSize(it);
      g.style.width = `${gw * cell - 1}px`;
      g.style.height = `${gh * cell - 1}px`;
      el.append(g);
      tipOn(el, () => [it, '입은 장비', holding ? '누르면 룬을 꽂는다' : '보관함 장비를 여기로 끌어다 놓으면 갈아입기']);
      el.onclick = () => onPick(kind);
      el.oncontextmenu = (e) => {
        e.preventDefault();
        if (holding) (hold(null), bagRedraw());
      };
      return el;
    }),
  );
}

// 끄는 장비 아래의 인형 칸(같은 부위일 때만). 끄는 그림 자체는 잠깐 숨기고 찾는다
function dollUnder(el: HTMLElement, kind: Slot, x: number, y: number): HTMLElement | null {
  el.style.visibility = 'hidden';
  const t = document.elementFromPoint(x, y)?.closest<HTMLElement>('.doll-slot');
  el.style.visibility = '';
  return t?.dataset.slot === kind ? t : null;
}

// 보관함 창: 격자에 놓인 장비를 누르면 고르고, 끌면 옮기고(인형 칸에 놓으면 입는다), 우클릭하면 입는다. 고친 뒤에는 다시 불러 갱신한다
// stash가 있으면(야영지 창고를 눌러 열었다) 창고 격자도 보이고, 우클릭은 장착 대신 반대편 빈자리로, 끌면 두 격자 사이를 오간다
export function showBag(w: World, h: { equip(i: number): boolean; discard(i: number): void; move(i: number, x: number, y: number): void; auto(on: boolean): void; socket(t: RuneTarget, r: Rune): boolean; unsocket(t: RuneTarget, k: number): void }, stash?: Stash) {
  const again = () => showBag(w, h, stash);
  learned = w.ranks;
  setNow = { hunter: setCount(w, 'hunter'), rift: setCount(w, 'rift') };
  const mark = (it: GearItem) => {
    const d = gearDiff(w, it);
    return d > 1e-9 ? ' ▲' : d < -1e-9 ? ' ▼' : '';
  };
  const compare = (it: GearItem) => {
    const d = gearDiff(w, it);
    return d > 1e-9 ? '▲ 지금 입은 장비보다 좋다' : d < -1e-9 ? '▼ 지금 입은 장비보다 약하다' : '';
  };
  hideTip(); // 다시 그리면 올려 둔 칸이 사라진다(떠날 때 이벤트가 오지 않는다)
  bagDlg.onclose = () => !bagDlg.open && hideTip(); // 닫고 바로 다시 열면 늦게 온 close가 열린 창의 툴팁을 끄지 않게
  if (!bagDlg.open) {
    selected = -1;
    bagDlg.showModal(); // 먼저 열어야 칸 크기를 잴 수 있다
  }
  const note = $('#bag-note');
  note.textContent = holding ? `${runeName(holding)} — 꽂을 장비를 누르세요(우클릭·Esc: 내려놓기)` : '';
  // 든 룬을 그 장비에 꽂는다. 꽂으면 손에서 내려놓는다
  const putRune = (t: RuneTarget) => {
    if (!h.socket(t, holding!)) return void (note.textContent = '빈 소켓이 없습니다.');
    hold(null);
    again();
  };
  const equip = (i: number) => {
    if (!h.equip(i)) note.textContent = '벗은 장비를 둘 자리가 없습니다. 먼저 자리를 비우세요.';
  };
  const grid = $('#bag-grid');
  const cell = grid.clientWidth / BAG.w;
  const grids = { bag: grid, stash: $('#stash-grid') };
  const lists = { bag: w.bag, stash: stash?.items ?? [] };
  const sizes = { bag: BAG, stash: STASH };
  $('#stash-box').hidden = !stash;
  $('#stash-h').textContent = `창고 ${bagCount(lists.stash, STASH)}`;
  // 손가락 아래의 격자(창고는 열렸을 때만)
  const gridAt = (x: number, y: number) =>
    (stash ? (['bag', 'stash'] as const) : (['bag'] as const)).find((b) => {
      const r = grids[b].getBoundingClientRect();
      return x >= r.left && x < r.right && y >= r.top && y < r.bottom;
    });
  const shadow = Object.assign(document.createElement('div'), { id: 'bag-shadow', hidden: true }); // 끄는 동안 놓일 자리
  const piece = (box: Box) => (it: BagItem, i: number) => {
    const size = gearSize(it);
    const el = gearEl(it, cell, box === 'bag' && i === selected ? 'bag-item sel' : 'bag-item', gearDiff(w, it));
    el.style.gridArea = area(it.x, it.y, size);
    const other: Box = box === 'bag' ? 'stash' : 'bag';
    const right = stash ? `우클릭: ${other === 'bag' ? '보관함으로' : '창고로'}` : '우클릭: 장착';
    tipOn(el, () => [it, compare(it), holding ? (box === 'bag' ? '누르면 룬을 꽂는다 · 우클릭: 내려놓기' : '우클릭: 내려놓기') : `${right} · 끌어서 옮기기`]);
    el.onpointerdown = (e) => {
      hideTip();
      if (holding) {
        if (e.button !== 2 && box === 'bag') return putRune(i);
        hold(null);
        return again();
      }
      if (e.button === 2) {
        if (!stash) return equip(i);
        selected = -1;
        if (!stash.move(box, i, other)) note.textContent = `${other === 'bag' ? '보관함' : '창고'}에 빈자리가 없습니다.`;
        return;
      }
      if (e.button) return;
      el.setPointerCapture(e.pointerId);
      const r0 = el.getBoundingClientRect();
      let to: Box | undefined = box;
      let [tx, ty] = [it.x, it.y];
      let target: HTMLElement | null = null; // 놓으면 입을 인형 칸(보관함 장비만)
      el.onpointermove = (m) => {
        const [dx, dy] = [m.clientX - e.clientX, m.clientY - e.clientY];
        el.classList.add('drag');
        el.style.translate = `${dx}px ${dy}px`;
        to = gridAt(m.clientX, m.clientY);
        if (to) {
          const g = grids[to].getBoundingClientRect();
          [tx, ty] = [Math.round((r0.left + dx - g.left) / cell), Math.round((r0.top + dy - g.top) / cell)];
          if (shadow.parentElement !== grids[to]) grids[to].append(shadow);
        }
        target = box === 'bag' ? dollUnder(el, it.kind, m.clientX, m.clientY) : null;
        for (const s of document.querySelectorAll('.doll-slot')) s.classList.toggle('drop', s === target);
        shadow.hidden = !!target || !to || tx < 0 || ty < 0 || tx + size[0] > sizes[to].w || ty + size[1] > sizes[to].h;
        shadow.style.gridArea = area(tx, ty, size);
        shadow.classList.toggle('bad', !to || !bagFits(lists[to], it, tx, ty, to === box ? i : -1, sizes[to]));
      };
      el.onpointercancel = again;
      el.onpointerup = () => {
        if (target) return equip(i);
        if (to && (to !== box || tx !== it.x || ty !== it.y)) {
          if (to === 'bag' && box === 'bag') return h.move(i, tx, ty); // 못 놓는 자리면 제자리로
          if (to !== box) selected = -1;
          return void stash!.move(box, i, to, [tx, ty]);
        }
        if (box === 'bag' && to) selected = i;
        again();
      };
    };
    return el;
  };
  grid.oncontextmenu = grids.stash.oncontextmenu = (e) => e.preventDefault();
  grid.replaceChildren(shadow, ...w.bag.map(piece('bag')));
  grids.stash.replaceChildren(...lists.stash.map(piece('stash')));
  bagRedraw = again;
  showDoll(w, cell, (s) => {
    if (holding) return putRune(s);
    selected = s;
    again();
  });
  const i = selected;
  const sel = typeof i === 'number' ? w.bag[i] : null;
  // 꽂힌 룬 빼기 버튼(고른 장비의 룬마다)
  const unsock = (t: RuneTarget, list: Affix[]) => runesIn(list).map((a, k): [string, () => void] => [`${runeName(a.r!)} 빼기`, () => h.unsocket(t, k)]);
  $('#bag-sel').replaceChildren(
    typeof i === 'string'
      ? gearRow({ kind: i, tier: w.gear[i], affixes: w.mods[i] }, ' — 입은 장비', unsock(i, w.mods[i]))
      : sel
        ? gearRow(sel, mark(sel), [
            ['장착', () => equip(i)],
            ['버리기', () => {
              selected = -1;
              h.discard(i);
            }],
            ...unsock(i, sel.affixes),
          ])
        : Object.assign(document.createElement('small'), { textContent: stash ? '우클릭하면 보관함 ↔ 창고 빈자리로, 끌면 원하는 칸으로 옮깁니다.' : w.bag.length ? '장비를 누르면 설명, 인형의 칸으로 끌거나 우클릭하면 장착.' : '비어 있습니다. 바닥의 장비를 누르면 주워서 여기로 들어옵니다.' }),
  );
  // 귀중품(성물·목마): 가진 것만 이름으로. 몇 개인지·어디서 나오는지는 보여 주지 않는다. 없으면 칸째 숨김. 버릴 수 없다(가방 칸이 아니다)
  // 올리거나 누르면 아래에 생김새 한 줄(RELIC_TEXT) — 어디에 쓰는지는 말하지 않는다
  const relicInfo = $('#relic-info');
  $('#bag-relics-h').hidden = relicInfo.hidden = !w.relics;
  relicInfo.textContent = '';
  $('#bag-relics').replaceChildren(
    ...RELICS.flatMap((name, k) => {
      if (!((w.relics >> k) & 1)) return [];
      const el = Object.assign(document.createElement('span'), { className: 'relic', textContent: name });
      el.onpointerenter = el.onpointerdown = () => (relicInfo.textContent = `${RELIC_FROM[k]}에게서 거뒀다. ${RELIC_TEXT[k]}`);
      return [el];
    }),
  );
  // 룬 주머니: 아이콘 + 개수. 올리거나 누르면 아래에 이름·효과, 우클릭(손가락은 누르기)하면 집는다
  const runes = (Object.keys(w.runes) as Rune[]).filter((r) => w.runes[r]).sort((a, b) => runeGrade(b) - runeGrade(a) || runeName(a).localeCompare(runeName(b)));
  const info = $('#rune-info');
  const tell = (r: Rune) => {
    info.textContent = `${runeName(r)} — ${runeEffect(runeAffix(r)!)}`;
    info.style.color = RUNE_COLOR[runeGrade(r)];
  };
  info.textContent = runes.length ? '룬을 우클릭(모바일은 누르기)해서 집고, 꽂을 장비를 누른다' : '비어 있습니다.';
  info.style.color = '';
  $('#bag-runes').replaceChildren(
    ...runes.map((r) => {
      const b = Object.assign(document.createElement('button'), { className: `rune-slot${holding === r ? ' held' : ''}` });
      b.append(runeEl(r), Object.assign(document.createElement('b'), { textContent: String(w.runes[r]) }));
      b.onpointerenter = () => tell(r);
      b.oncontextmenu = (e) => e.preventDefault();
      b.onpointerdown = (e) => {
        tell(r);
        if (e.button !== 2 && e.pointerType !== 'touch') return;
        hold(holding === r ? null : r);
        again();
      };
      return b;
    }),
  );
  if (holding) tell(holding);
  $('#bag-count').textContent = bagCount(w.bag);
  const auto = $('#auto-equip') as HTMLInputElement;
  auto.checked = w.autoEquip;
  auto.onchange = () => h.auto(auto.checked);
}

// 상인·대장장이 창의 장비 칸: 가방 칸 그림(gearEl)을 한 칸 크기로, 아래에 담금질 ★ 마름모 다섯
const TILE = 50;
function tileEl(it: GearItem, on: boolean, cmp: number, pick: () => void, tipNote: string, tipFoot: string) {
  const el = gearEl(it, TILE, on ? 'bag-item on' : 'bag-item', cmp);
  const icon = el.querySelector('i')!;
  if (artOf(it)) Object.assign(icon.style, { width: `${TILE - 6}px`, height: `${TILE - 6}px`, margin: `${-(TILE - 6) / 2}px` }); // 2×3 그림도 한 칸에
  else icon.style.scale = String((TILE - 6) / 40);
  const star = starOf(it.affixes);
  if (star) {
    const stars = mk('span', 'stars');
    for (let n = 1; n <= FORGE.max; n++) stars.append(mk('b', n <= star ? 'on' : ''));
    el.append(stars);
  }
  el.onclick = pick;
  tipOn(el, () => [it, tipNote, tipFoot]);
  return el;
}

// 상점 화면. 물약 사기, (야영지) 가방 칸을 눌러 고른 뒤 팔기. '다음 구역으로'는 onLeave, '여기 남기'·닫기·Esc는 onStay. 사고판 뒤에는 다시 불러 갱신한다.
// camp = 야영지 상인(사고팔기, 닫기만), 아니면 구역 사이의 떠돌이 상인(물약 사기만, 다음 구역으로·남기). diff: 장착한 것과 비교(▲▼)
let shopSel = 0;
export function showShop(c: Wallet & { cls: HeroClass }, onBuy: (item: ShopItem) => void, onSell: (i: number) => void, onLeave: () => void, onStay: () => void, dest = '다음 층', camp = false, diff: (it: GearItem) => number = () => 0) {
  cls = c.cls;
  hideTip();
  $('#shop-title').textContent = camp ? '상인' : '떠돌이 상인';
  $('#shop-note').textContent = camp ? '물약을 사고, 쓰지 않는 장비를 팝니다.' : '길에서 만난 상인입니다. 물약만 팝니다.';
  $('#shop-leave').hidden = camp;
  $('#shop-stay').textContent = camp ? '닫기' : '◀ 여기 남기';
  $('#shop-leave').textContent = `${dest}으로 ▶`; // 층·구역 모두 받침으로 끝난다
  shopGold.textContent = String(c.gold);
  const flasks = mk('div', c.route === 'light' ? 'flasks holy-flask' : 'flasks');
  const max = potionMax(c, POTION.max);
  for (let k = 0; k < max; k++) flasks.append(Object.assign(document.createElement('img'), { src: potionIcon, alt: '', className: k < c.potions ? 'on' : '' }));
  shopItems.replaceChildren(
    Object.assign(document.createElement('img'), { src: potionIcon, alt: '', className: 'pot' }),
    mk('b', '', c.route === 'light' ? '성수' : '체력 물약'),
    flasks,
    mk('small', '', `지금 ${c.potions} / ${max}`),
    ...offers(c).map((o) => {
      const b = document.createElement('button');
      b.append('사기 · ', mk('i', 'coin'), ` ${o.price}`);
      b.disabled = !o.ok;
      b.addEventListener('click', () => onBuy(o.item));
      return b;
    }),
  );
  shopSell.hidden = !camp;
  shopSel = Math.max(0, Math.min(shopSel, c.bag.length - 1));
  $('#shop-sell-items').replaceChildren(
    ...c.bag.map((it, i) => {
      const d = diff(it);
      const el = tileEl(it, i === shopSel, d, () => ((shopSel = i), showShop(c, onBuy, onSell, onLeave, onStay, dest, camp, diff)), d > 1e-9 ? '▲ 지금 장착한 장비보다 좋다' : '', `팔면 금화 ${sellPrice(it)}`);
      el.append(mk('span', 'price', String(sellPrice(it))));
      return el;
    }),
  );
  const it = c.bag[shopSel];
  const pick = $('#shop-pick');
  if (!it) pick.replaceChildren(mk('div', '', '가방이 비었습니다.'));
  else {
    const d = diff(it);
    const info = mk('div', '');
    info.append(mk('b', `q${quality(it)}`, nameOf(it.kind, it.tier, it.affixes)), gearLines(it).join(' · '), ...(d > 1e-9 ? [mk('div', 'up', '▲ 지금 장착한 장비보다 좋다')] : []));
    const b = document.createElement('button');
    b.append('팔기 · ', mk('i', 'coin'), ` ${sellPrice(it)}`);
    b.addEventListener('click', once(() => onSell(shopSel)));
    pick.replaceChildren(info, b);
  }
  let stay = true; // Esc는 되돌릴 수 있는 쪽(남기)으로
  $('#shop-leave').onclick = () => {
    stay = false;
    shop.close();
  };
  $('#shop-stay').onclick = () => shop.close();
  shop.onclose = () => (hideTip(), stay ? onStay() : onLeave());
  if (!shop.open) shop.showModal();
}

// 대장장이 창: 왼쪽 장착중·가방 칸 → 고른 장비가 모루 위에. 별 길(★1~5, ★3·★5는 깨어남), 지금 ▶ 다음 수치, 재료(가진 것 / 드는 것), 담금질 버튼.
// 담금질을 누르면 망치가 내리치는 순간(HIT) h.temper를 부른다. 기다리는 깨어남이면 후보 카드 셋.
// 창이 열린 동안 sim이 멈추므로 main이 world를 바로 바꾸고 다시 부른다(보관함과 같다)
const forgeDlg = $('#forge') as HTMLDialogElement;
($('#forge-anvil') as HTMLImageElement).src = anvilImg;
($('#forge-hammer-img') as HTMLImageElement).src = hammerImg;
const HIT = 420; // 망치 휘두름(0.52초)에서 모루에 닿는 순간(ms)
let forgeSel: RuneTarget = 'weapon';
let forgeJust = 0; // 방금 켜진 ★(다시 그릴 때 한 번 번쩍이고 장비가 달아오른다)
let striking = false;
const awakeText = (o: Awake) => AFFIX_TEXT[o.u ? 'awake' : o.kind!](o.value ?? 0, { kind: o.u ? 'awake' : o.kind!, value: o.value ?? 0, u: o.u });
const restart = (el: HTMLElement, cls: string) => (el.classList.remove(cls), void el.offsetWidth, el.classList.add(cls)); // 같은 애니메이션을 처음부터 다시
function sparks() {
  const fx = $('#forge-fx');
  const bits: HTMLElement[] = [mk('div', 'flash')];
  for (let k = 0; k < 10; k++) {
    const a = Math.PI * (1.05 + (k / 9) * 0.9) + (Math.random() - 0.5) * 0.3;
    const r = 60 + Math.random() * 60;
    const s = mk('i', 'spark');
    s.style.cssText = `--dx: ${(Math.cos(a) * r).toFixed(0)}px; --dy: ${(Math.sin(a) * r + 30).toFixed(0)}px; animation-delay: ${(Math.random() * 0.05).toFixed(2)}s`;
    bits.push(s);
  }
  fx.replaceChildren(...bits);
}
export function showForge(w: World, h: { temper(t: RuneTarget): void; awaken(t: RuneTarget, k: number): void }) {
  cls = w.cls;
  learned = w.ranks;
  hideTip();
  const gearAt = (t: RuneTarget): GearItem | undefined => (typeof t === 'number' ? w.bag[t] : { kind: t, tier: w.gear[t], affixes: w.mods[t] });
  if (!gearAt(forgeSel)) forgeSel = 'weapon';
  const it = gearAt(forgeSel)!;
  const star = starOf(it.affixes);
  const max = star >= FORGE.max;
  const cost = max ? { ore: 0, gold: 0, hearts: 0 } : forgeCost(star);
  const purse = (label: string, have: number, need: number, coin = false) => {
    const el = mk('div', !max && have < need ? 'purse short' : 'purse');
    el.append(...(coin ? [mk('i', 'coin')] : [label]), mk('b', '', need ? `${have} / ${need}` : String(have)));
    return el;
  };
  $('#forge-purse').replaceChildren(purse('보랏빛 광석', w.ore, cost.ore), purse('심장 조각', w.hearts, cost.hearts), purse('금화', w.gold, cost.gold, true));
  const tile = (t: RuneTarget, g: GearItem) => tileEl(g, t === forgeSel, 0, () => !striking && ((forgeSel = t), (forgeJust = 0), showForge(w, h)), typeof t === 'number' ? '가방' : '장착중', '눌러서 모루에 올리기');
  $('#forge-worn').replaceChildren(...SLOTS.map((s) => tile(s, gearAt(s)!)));
  $('#forge-bag').replaceChildren(...w.bag.map((g, i) => tile(i, g)));
  // 모루 위 장비
  const item = $('#forge-item');
  setIcon(item, it);
  item.style.filter = tint(iconColor(it));
  if (forgeJust) restart(item, 'hot');
  const name = $('#forge-name');
  name.className = `q${quality(it)}`;
  name.textContent = nameOf(it.kind, it.tier, it.affixes); // 이름에 ★이 붙어 있다
  $('#forge-lines').textContent = gearLines(it).filter((l) => !l.startsWith('담금질 ')).join(' · '); // ★ 수치는 별 길이 보여 준다
  // 별 길
  $('#forge-track').replaceChildren(
    ...Array.from({ length: FORGE.max }, (_, k) => {
      const n = k + 1;
      const el = mk('i', [FORGE.awakeAt.includes(n) && 'wake', n <= star && 'on', n === star + 1 && 'next', n === forgeJust && 'just'].filter(Boolean).join(' '));
      el.append(mk('span', '', n <= star ? '' : String(n)));
      return el;
    }),
  );
  const [kind, up] = FORGE.up[it.kind];
  const line = (s: number) => AFFIX_TEXT[kind](up * s, { kind, value: up * s });
  $('#forge-next').replaceChildren(
    ...(max ? [mk('span', 'to', `${line(star)} — 끝까지 담금질했다`)] : [mk('span', 'was', star ? line(star) : '담금질 없음'), mk('span', 'arrow', '▶'), mk('span', 'to', line(star + 1))]),
  );
  $('#forge-note').textContent = !max && FORGE.awakeAt.includes(star + 1) ? '이번 담금질로 잠든 힘이 깨어난다 — 셋 중 하나를 고른다' : '';
  const short = !max && (w.ore < cost.ore || w.gold < cost.gold || w.hearts < cost.hearts);
  const go = $('#forge-go') as HTMLButtonElement;
  go.textContent = max ? `★${FORGE.max} — 더 담금질할 수 없다` : short ? '재료가 모자란다' : '담금질';
  go.disabled = max || short;
  $('#forge-short').textContent = short ? '광석은 2막의 정예·보스가, 심장 조각은 보스가 떨군다' : '';
  go.onclick = () => {
    if (striking) return;
    striking = true;
    go.disabled = true;
    restart($('#forge-hammer'), 'swing');
    setTimeout(() => {
      striking = false;
      sparks();
      forgeJust = star + 1;
      h.temper(forgeSel);
    }, HIT);
  };
  // 깨어남 후보
  const choices = awakeChoices(it.affixes, it.kind, w.cls);
  $('#forge-wake').hidden = !choices;
  $('#forge-wake-star').textContent = `★${star}`;
  $('#forge-cards').replaceChildren(
    ...(choices ?? []).map((o, k) => {
      const b = document.createElement('button');
      const text = awakeText(o);
      const m = text.match(/^「(.+?)」 (.*)$/); // 전설 효과: 이름과 설명을 나눠 보인다
      b.append(mk('b', '', m ? m[1] : text), ...(m ? [m[2]] : ['옵션 한 줄이 새로 붙는다']));
      b.onclick = once(() => ((forgeJust = 0), h.awaken(forgeSel, k)));
      return b;
    }),
  );
  forgeDlg.onclose = () => ((forgeJust = 0), hideTip());
  if (!forgeDlg.open) forgeDlg.showModal();
  forgeJust = 0;
}

// 매 프레임. hovered: 마우스가 올라간 몬스터 id, choosing: 이어하기를 고르는 중(배너를 건드리지 않음)
// lostGold: 이번 죽음에서 잃은 금화
// 소환수 초상화 줄: id마다 칸 하나(새로 생기면 만들고, 사라지면 치운다)
const ALLY_NAME: Partial<Record<string, string>> = { minion: '해골 검사', archer: '해골 궁수', mage: '해골 법사', warrior: '시체 거인', king: '해골 왕' };
const ALLY_END = 3; // 남은 시간이 이만큼(초)이면 깜빡인다
const allyCards = new Map<number, HTMLElement>();
function showAllies(w: World) {
  const box = $('#allies');
  const shown = w.allies.filter((a) => !a.decoy); // 허수아비는 초상화가 없다
  const live = new Set(shown.map((a) => a.id));
  for (const [id, card] of allyCards) {
    if (live.has(id)) continue;
    card.remove();
    allyCards.delete(id);
  }
  for (const a of shown) {
    let card = allyCards.get(a.id);
    if (!card) {
      card = Object.assign(document.createElement('div'), { className: `ally ${a.kind}`, title: a.from === 'banner' ? '원정대 병사' : (ALLY_NAME[a.kind] ?? '') });
      card.innerHTML = '<div class="pic"></div><div class="hp"><i></i></div>';
      if (a.from === 'banner') {
        const c = document.createElement('canvas'); // 원정대 병사: 기사(주인공) 얼굴
        drawHeroPortrait(c, 0.5);
        Object.assign(c.style, { width: '100%', height: '100%', imageRendering: 'pixelated' });
        card.firstElementChild!.append(c);
      } else paintPortrait(card.firstElementChild as HTMLElement, a, 28);
      allyCards.set(a.id, card);
      box.append(card);
    }
    (card.firstElementChild as HTMLElement).style.setProperty('--gone', String(isFinite(a.lifeMax) ? 1 - Math.max(0, a.life) / a.lifeMax : 0)); // 시간제(해골 왕)만 어둠이 찬다
    card.classList.toggle('ending', a.life < ALLY_END);
    (card.querySelector('.hp i') as HTMLElement).style.width = `${(Math.max(0, a.hp) / a.maxHp) * 100}%`;
  }
}

// 정예 사냥꾼 4부위로 얻은 특성: 이름·남은 초(특성 색). 바뀔 때만 다시 쓴다
let shownTrophies = '';
function showTrophies(w: World) {
  const list = (Object.keys(w.trophies) as (keyof World['trophies'])[]).map((k) => [k, Math.ceil(w.trophies[k]!)] as const);
  const buff = w.buff && ([w.buff.kind, Math.ceil(w.buff.t)] as const); // 성소 버프도 같은 줄에
  const key = JSON.stringify([list, buff]);
  if (key === shownTrophies) return;
  shownTrophies = key;
  $('#trophies').replaceChildren(
    ...list.map(([k, t]) => Object.assign(document.createElement('span'), { textContent: `${ELITE_KINDS[k].name} ${t}`, title: ELITE_KINDS[k].desc, style: `color: ${ELITE_KINDS[k].color}` })),
    ...(buff ? [Object.assign(document.createElement('span'), { textContent: `${BUFFS[buff[0]].name.replace(' 성소', '')} ${buff[1]}`, title: BUFFS[buff[0]].desc, style: 'color: #9cff6a' })] : []),
  );
}

export function updateHud(world: World, hovered: number | null, choosing: boolean, stats: Stats, lostGold = 0, clearReady = true) {
  const hero = world.entities[0];
  if (world !== shownWorld) {
    shownWorld = world;
    if (world.cls !== cls) showClass(world.cls);
    shownLevel = 0;
    shownGear = '';
    shownBag = world.bag.length;
    shownBlocked = false;
    shownGateHint = false;
    shownGatesOpen = 0;
    shownGimmick = '';
  }
  const full = Math.max(hero.maxHp, heroMax(world)); // 묶이기 전 최대 체력이 바 전체
  heroFill.style.width = `${(hero.hp / full) * 100}%`;
  heroBound.style.width = `${(1 - hero.maxHp / full) * 100}%`;
  const sand = Math.min(hero.hp, sandLeft(world));
  heroSand.style.left = `${((hero.hp - sand) / full) * 100}%`;
  heroSand.style.width = `${(sand / full) * 100}%`;
  showTrophies(world);
  danger.style.opacity = String(hero.state === 'dead' ? 0 : Math.min(1, Math.max(0, 1 - hero.hp / hero.maxHp / DANGER) * 1.5)); // 약 12% 아래에서 가장 짙다
  xpFill.style.width = `${(world.xp / xpToNext(world.level)) * 100}%`;
  resFill.style.width = `${(world.res / resMax(world)) * 100}%`;
  resBar.title = `${resName(world.cls)} ${Math.floor(world.res)}/${resMax(world)}`;
  levelLabel.textContent = `Lv ${world.level}` + (world.level >= MAX_LEVEL ? ' (만렙)' : '') + (world.points ? ` · 스킬 +${world.points}` : '');
  pointsHint.hidden = !world.points;
  pointsHint.textContent = `스킬 포인트 ${world.points} — 눌러서 또는 T로 스킬 창`;
  if (shownLevel && world.level > shownLevel) say(`레벨 업! Lv ${world.level}` + (world.points ? ' — 스킬 포인트를 얻었습니다' : ''));
  shownLevel = world.level;
  // 재사용 대기 남은 비율(칸마다 마지막으로 건 대기 기준)
  const pull = !!hookStuck(world); // 거대적에 사슬이 박혀 있다: 가르기 칸이 빛나고 대기와 상관없이 쓸 수 있다
  for (const [btn, k] of SKILL_BUTTONS()) {
    const id = world.keys[k];
    const pulling = pull && id === 'cleave';
    (btn.querySelector('i') as HTMLElement).style.height = pulling ? '0%' : `${Math.min(1, world[KEY_CD[k]] / world.cdFull[k]) * 100}%`;
    btn.style.boxShadow = pulling ? '0 0 10px 3px #ffd36a, inset 0 0 8px #ffd36a' : '';
    btn.style.borderColor = pulling ? '#ffd36a' : '';
    btn.classList.toggle('short', !!id && (!canAfford(world, id) || (world.edge.kind === 'both' && (id === 'flameEdge' || id === 'frostEdge')))); // 기력·마나 부족, 해방 중의 벼림(어둡게)
    btn.querySelector<HTMLElement>('.charges')!.textContent = String(edgeLeft(world, k) ?? '');
    btn.classList.toggle('rush', running(world) && !!id && id !== 'runaway'); // 폭주하는 시간: 대기가 금빛으로 멈춘다
    btn.classList.toggle('recoil', recoiling(world)); // 시간의 반동
  }
  $('#roll i').style.height = `${(world.rollCd / (world.cls === 'wizard' ? BLINK.cd : ROLL.cd)) * 100}%`;
  showKeys(world);
  showAllies(world);
  potionCount.textContent = String(world.potions);
  const plagued = world.route === 'plague';
  potionBtn.hidden = plagued;
  fifthBtn.hidden = !plagued;
  if (plagued) {
    const g = Math.round(world.plague ?? 0);
    fifthBtn.style.setProperty('--g', String(g));
    fifthBtn.classList.toggle('full', g >= PLAGUE_MAX);
    fifthBtn.dataset.gauge = String(g);
  }
  // 빛 루트: 성수. 2막 엔딩부터 칸 테두리에 빛 게이지가 차고, 가득하면 칸이 「기도의 응답」(금빛으로 숨 쉰다)
  const holy = world.route === 'light';
  const lit = holy && hasGift(world.gifts, GIFT_END);
  const ready = holy && answerReady(world);
  potionBtn.classList.toggle('holy', holy);
  potionBtn.classList.toggle('lit', lit);
  potionBtn.classList.toggle('answer', ready);
  if (lit) potionBtn.style.setProperty('--g', String(Math.round((100 * (world.lit?.gauge ?? 0)) / LIGHT.gauge.max)));
  const art = ready ? answerIcon() : potionIcon;
  if (potionImg.getAttribute('src') !== art) potionImg.src = art;
  if (holy) potionBtn.title = ready ? '기도의 응답 (1) — 기도하는 자가 곁에 내려꽂혀 16초 동안 빛의 사슬과 성검의 비를 내리고, 떠나며 심판한다(성수는 그대로)' : `성수 (1) — 체력을 채운다${hasGift(world.gifts, GIFT.ferryman) ? ' · 성역: 나를 따라다니는 빛의 원(스킬 재사용 대기 두 배, 든 적은 타고 느려진다)' : ''}${lit ? ` · 빛 게이지 ${Math.floor(world.lit?.gauge ?? 0)}/${LIGHT.gauge.max}` : ''}`;
  $('#potion i').style.height = `${world.healing ? (1 - world.healing.t / POTION.time) * 100 : 0}%`; // 차는 동안은 다시 못 마신다
  goldLabel.textContent = String(world.gold);
  oreLabel.hidden = !act2Land(world.land) && world.land !== 'tent' && !world.ore;
  oreLabel.textContent = String(world.ore);
  potionBtn.classList.toggle('empty', world.potions === 0 && !ready);
  bagBtn.querySelector('span')!.textContent = bagCount(world.bag);
  let worn = false;
  const key = JSON.stringify([world.gear, world.mods]);
  if (key !== shownGear) {
    // 주운 장비는 알림. 층에 들어와 처음 그릴 때는 알리지 않는다
    if (shownGear) {
      // 바뀐 부위의 전체 이름으로 알림
      const [g0, m0] = JSON.parse(shownGear) as [World['gear'], World['mods']];
      const changed = (k: Slot) => g0[k] !== world.gear[k] || JSON.stringify(m0[k]) !== JSON.stringify(world.mods[k]);
      for (const k of SLOTS) {
        if (!changed(k)) continue;
        worn = true;
        if (!pickSaid) say(`${nameOf(k, world.gear[k], world.mods[k])} 장착`);
      }
    }
    shownGear = key;
    showGear(world);
    void setHeroGear(world.gear, world.cls, looksOf(world));
  }
  // 장착 알림이 없을 때만 줍기 알림(자동 장착은 벗은 장비가 보관함으로 들어온다)
  const got = world.bag.at(-1);
  if (got && world.bag.length > shownBag && !worn && !pickSaid) say(`${nameOf(got.kind, got.tier, got.affixes)} — 보관함으로`);
  pickSaid = false;
  shownBag = world.bag.length;
  const blocked = bagBlocked(world);
  if (blocked && !shownBlocked && !worn) say('보관함에 자리가 없습니다');
  shownBlocked = blocked;
  // 닫힌 사슬 문에 처음 다가가면 여는 법을 알린다
  if (!shownGateHint && world.gates.some((g) => !g.open && Math.hypot(g.x + 0.5 - hero.x, g.z + 0.5 - hero.z) < 3.5)) {
    shownGateHint = true;
    say({ knight: '사슬 문 — 도끼(R)로 끊거나', wizard: '사슬 문 — 화염구(Q)로 끊거나', ranger: '사슬 문 — 관통 사격(Q)으로 끊거나', necromancer: '사슬 문 — 죽음의 표식(E)으로 녹이거나' }[world.cls] + ' 문 앞을 지키는 몬스터를 모두 쓰러뜨리세요');
  }
  const gatesOpen = world.gates.filter((g) => g.open).length;
  if (gatesOpen > shownGatesOpen) say('사슬이 풀려 문이 열렸습니다');
  shownGatesOpen = gatesOpen;
  // 기믹 알림: 상태가 바뀐 것만
  const trial = world.chests.find((c) => c.kind === 'trial' && c.wave && !c.open);
  const trialDone = trial && trial.wave === TRIAL.waves.length && trial.guards!.every((id) => world.entities[id].state === 'dead');
  const goblin = world.entities.some((e) => e.skin === 'treasure' && e.cd && e.state !== 'dead');
  const gimmick = [world.buff?.kind ?? '', trial ? `${trial.wave}${trialDone ? '!' : ''}` : '', goblin ? 'g' : ''];
  const before = shownGimmick.split('|');
  if (gimmick[0] && gimmick[0] !== before[0]) say(`${BUFFS[world.buff!.kind].name} — ${BUFFS[world.buff!.kind].desc}`);
  if (gimmick[1] && gimmick[1] !== before[1]) say(trialDone ? '시련을 이겨냈습니다 — 제단의 상자를 여세요' : `시련 ${trial!.wave}/${TRIAL.waves.length} — 몬스터가 몰려옵니다`);
  if (gimmick[2] && !before[2]) say(`보물 고블린이 도망칩니다! ${TREASURE.run}초 안에 잡으세요`);
  shownGimmick = gimmick.join('|');
  // 상단 체력바: 가까이 있는 보스(미노타우르스) 또는 해골 왕
  // 성소 5층은 거리와 상관없이 성기사(빛 고리·깨진 창·바치는 진행이 여기 붙는다)
  const altar = world.land === 'sanctum' && world.chests.some((c) => c.kind === 'altar');
  const boss = world.entities.find((e) => (altar ? e.kind === 'boss' : e.kind === 'boss' || e.kind === 'king') && e.state !== 'dead' && (altar || Math.hypot(e.x - hero.x, e.z - hero.z) <= BOSS_BAR_RANGE));
  if (boss?.skin === 'raid_king' && barIntro.id !== boss.id) [barIntro.id, barIntro.t0] = [boss.id, performance.now()];
  const introT = boss?.id === barIntro.id ? (performance.now() - barIntro.t0) / 1000 - BAR_INTRO.wait : 9;
  const fillK = introT >= BAR_INTRO.fill ? 1 : Math.max(0, introT / BAR_INTRO.fill) ** 1.5; // 처음엔 천천히, 갈수록 쭉쭉
  bossBar.hidden = !boss || introT < 0;
  if (boss && introT >= 0) {
    const ward = !altar ? '' : world.bareT > 0 ? ' — 고리가 깨졌다' : ' — 빛 고리';
    const offer = world.offer ? ` · 성물을 바치는 중 ${Math.min(100, Math.round((world.offer.t / SANCTUM.offer) * 100))}%` : '';
    const ss = boss.skin === 'raid_smith' ? smithState(world) : null; // 대장장이: 칼을 달구는 진행·달군 칼이 식기까지
    const heat = !ss ? '' : ss.heatT > 0 ? ` · 칼이 달궈졌다 ${Math.ceil(ss.heatT)}초` : ss.heating ? ` · 칼을 달구는 중 ${Math.min(100, Math.round((ss.heating.t / SMITH.heat.stand) * 100))}%` : '';
    bossLabel.textContent = monsterName(boss) + ward + offer + heat;
    // 레이드 보스(skin raid_*): 체력을 기존 보스 한 마리 몫씩 여러 줄로(사용자: 던파 보스처럼 ×n, 줄마다 색). 그 밖의 보스는 한 줄
    const n = boss.bars ?? (boss.skin?.startsWith('raid_') ? Math.max(1, Math.round(SKINS[boss.skin].hp)) : 1);
    const left = (boss.hp / boss.maxHp) * n * fillK; // 남은 줄(소수). 나타날 때는 0에서 차오른다
    const line = Math.max(1, Math.ceil(left - 1e-9));
    bossLines.classList.toggle('lines', n > 1);
    bossCount.textContent = n > 1 ? `×${line}` : '';
    if (n > 1) {
      bossLines.style.setProperty('--c', BAR_COLORS[(line - 1) % BAR_COLORS.length]);
      bossLines.style.setProperty('--under', line > 1 ? BAR_COLORS[(line - 2) % BAR_COLORS.length] : '#1a0806');
    }
    bossFill.style.transition = line !== shownLine || fillK < 1 ? 'none' : ''; // 줄이 넘어갈 때 0 → 가득으로 차오르는 듯 보이지 않게
    shownLine = line;
    bossFill.style.width = `${(n > 1 ? left - (line - 1) : left) * 100}%`;
  }
  target.classList.toggle('below', !bossBar.hidden);
  const id = hovered ?? hero.target; // 마우스 오버가 없으면(모바일) 공격 중인 대상
  const m = id === null ? null : world.entities[id];
  target.hidden = !m || m === boss; // 위 보스 체력바에 이미 나온다 — 두 줄로 겹쳐 보이지 않게
  if (m) {
    const k = m.eliteKind && ELITE_KINDS[m.eliteKind];
    targetName.textContent = (k ? `${k.name} ` : m.elite ? '정예 ' : '') + monsterName(m);
    targetNote.textContent = k ? `정예 · ${k.desc}` : '';
    target.classList.toggle('elite', m.elite);
    target.style.setProperty('--elite', k ? k.color : '');
    targetFill.style.width = `${(m.hp / m.maxHp) * 100}%`;
  }
  renderer.domElement.classList.toggle('attack', hovered !== null); // 몬스터 위에서는 공격 커서
  if (choosing) return;
  const o = outcome(world);
  banner.hidden = (o !== 'dead' && o !== 'clear') || !!stitchState(world); // 2막 엔딩(틈을 꿰매는 동안)은 클리어 문구를 띄우지 않는다
  banner.classList.toggle('clear', o === 'clear'); // 클리어는 화면을 덮지 않고 위에 — 떨어진 전리품을 보고 주울 수 있게
  restartBtn.hidden = o !== 'dead'; // 클리어는 '야영지로' 하나
  if (o === 'dead') bannerText.textContent = '사망했습니다' + (lostGold ? ` — 금화 ${lostGold}을 잃었습니다` : '');
  if (o === 'clear') {
    const name = bossName(world.skins);
    bannerText.textContent = world.calm ?? `${name}${(name.charCodeAt(name.length - 1) - 0xac00) % 28 ? '을' : '를'} 쓰러뜨렸습니다! 클리어!`;
    summary.textContent = `플레이 시간 ${formatTime(stats.time)} · 처치 ${stats.kills} · 사망 ${stats.deaths} · Lv ${world.level}`;
  }
  summary.hidden = o !== 'clear' || !!world.calm;
  nextCycleBtn.hidden = !(o === 'clear' && clearReady);
  restartBtn.textContent = '야영지로 (R)';
  nextCycleBtn.textContent = '야영지로';
}
