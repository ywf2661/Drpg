// 2회차 루트(설계: docs/superpowers/specs/2026-12-03-loop2-routes-design.md).
// 2회차 성소 5층에서 기도하는 자가 시간을 건너온 걸 알아채고 손을 내민다: 잡으면 빛 루트, 뿌리치면 역병 루트.
// three.js·Math.random 금지.
import { prayerDone, type Line } from './sanctum';
import { FLOORS } from './dungeon';
import { ACT3_END } from './routeend';
import { DARK, DARK_NAMES, type HeroClass, type Land } from './rules';
import { josa } from '../name';

export type Route = 'light' | 'plague' | 'refused' | null; // refused = 손을 뿌리쳤고 아직 그를 쓰러뜨리지 못했다(쓰러뜨리면 plague)
export const PLAGUE_MAX = 100; // 역병 게이지 상한

// 2회차 이상, 아직 고르지 않았고, 이번 회차에 기도하는 자를 쓰러뜨리지 않았다: 조우 대사와 선택지
export const prayerAsks = (loop: number, route: Route, relics: number) => loop >= 2 && route === null && !prayerDone(relics);
// 빛 루트: 기도하는 자는 천막으로 갔다(성소 5층엔 없다)
export const prayerGone = (route: Route) => route === 'light';
// 그가 천막에 있나: 빛 엔딩을 보면 갚으러 떠나서 자리가 빈다(「기도의 응답」으로는 여전히 부른다)
export const prayerInTent = (route: Route, act3: number) => route === 'light' && act3 < ACT3_END;

const WHO = '기도하는 자';
// 조우 대사(§2). horse = 가방·창고에 작은 목마가 있다(지금은 2회차로 넘어오며 귀중품이 비워져 늘 없다)
export function meetLines(horse: boolean): Line[] {
  return [
    [WHO, '…멈추시오. 칼은 아직 뽑지 마시오.'],
    [WHO, '그대에게서 그분의 기운이 느껴지오. 멈췄다가 다시 흐른 시간의 기운이.'],
    [WHO, '백 년을 빌어도 닿지 않던 곳이오. 그런데 그대는 그 너머에서 걸어왔구려.'],
    ...(horse ? [[WHO, '…그 목마. 내 품에 있는 것과 똑같소. 긁힌 자리까지.'] as Line] : []),
    [WHO, '말해 주시오. 그대가 보고 온 앞날에, 이 땅은 어찌 되었소?'],
    ['', '검게 물든 왕도와 사람들, 무너진 천막. 보고 온 것을 모두 털어놓았다.'],
    [WHO, '…내 기도가 그 일을 불러왔단 말이오.'],
  ];
}
export const MEET_HUSH = 1.5; // 마지막 줄 뒤 정적(초)
export const LOOP2_ASK: Line = [WHO, '그대라면 그분께 닿을 수 있소. 나도 그 길에 데려가 주시오. 내 빛을 빌려드리리다.'];
export const LOOP2_PICK = ['함께 간다', '믿을 수 없다'];
export const LOOP2_YES: Line = [WHO, '고맙소. …이번엔, 다른 것을 빌어 보겠소.'];
export const LOOP2_NO: Line = [WHO, '그렇다면 어쩔 수 없구려. 그 길, 베어서라도 열겠소.'];
// 수락한 뒤 검은 화면(크레딧 없이) → 야영지
export const LIGHT_EPILOGUE = ['기도하는 자가 손을 거두자, 성소 넷의 빛이 하나씩 잦아들었다.', '빛기둥만이 맑게 남았다.', '그는 금 간 빛 고리를 벗어 건넸다.', '"북쪽 원정대 천막에서 기다리겠소."'];
// 빛 루트로 돌아왔을 때 순찰대장(뒤에 2막 여는 말)
export const SANCTUM_LIGHT = '땅 밑에서 들리던 웅얼거림이 그쳤네. …{name}, 무슨 일이 있었는지는 모르겠네만, 자네 표정이 한결 가벼워 보이는군.';
// 빛 루트: 천막의 기도하는 자(마당 북동쪽, 순찰대장과 상인 사이). 맵 글자 '†'
export function withPrayer(map: string[]): string[] {
  const c = Math.floor(map.length / 2);
  const spots = [[3, -3], [4, -2], [2, -4], [3, -2], [2, -3]];
  const [dx, dz] = spots.find(([dx, dz]) => map[c + dz]?.[c + dx] === '=') ?? [0, 0];
  if (!dx) return map;
  return map.map((row, z) => (z === c + dz ? row.slice(0, c + dx) + '†' + row.slice(c + dx + 1) : row));
}
// 빛 루트: 천막에서 처음 말을 걸면 이 길이 어떤 길인지 짧게(그 전엔 이름표에 느낌표)
export const PRAYER_FIRST = [
  '왔구려. 이번엔 그대와 함께, 다른 길로 그분께 닿아 보겠소.',
  '저 너머 땅의 우두머리들은 역병에 먹혀 있소. 그대가 그들을 구할 때마다 내 빛을 하나씩 나눠 주겠소.',
  '빛이 다 모이면, 그대가 부를 때 내가 곁에 내려가 함께 싸우겠소.',
];
export const PRAYER_IDLE = ['그분께 닿는 길을 찾고 있소. 서두르지는 않겠소. 백 년도 기다렸으니.', '…그대가 들려준 앞날이 밤마다 떠오르오. 이번만은 달라야 하오.'];
// 빛 루트에서 성소 5층에 다시 왔을 때 한 줄
export const SANCTUM_EMPTY = '빛기둥이 맑게 서 있다. 기도하던 자리는 비어 있다';

// ── 2회차 지름길(주인공은 길을 기억한다) ──
// 1막 지역(STORY 순서 = shrines 비트)과 2막 땅
export const ACT1_LANDS: Land[] = ['field', 'snow', 'dungeon', 'ruins'];
const ACT2_LANDS: Land[] = ['lake', 'raid', 'mine', 'temple', 'warp'];
// 다음 구역 번호: 2회차면 1막 지역·성소는 곧장 보스 층(초원은 야영지에서 오면 갈림길 1구역), 2막 땅은 1·2구역 다음 결전장. 아니면 normal
export function loopFloor(loop: number, here: Land, floor: number, to: Land, normal: number): number {
  if (loop < 2) return normal;
  if (ACT1_LANDS.includes(to) || to === 'sanctum') return to === 'field' && here !== 'field' ? 1 : FLOORS;
  if (ACT2_LANDS.includes(to) && to === here && floor >= 2) return FLOORS;
  return normal;
}

// 보스 맵의 구석: 주인공(H)과 보스(M) 양쪽에서 걸어서 가장 먼 트인 바닥 칸들(먼 순서, 서로 SPREAD칸 넘게 떨어진 것만 n개)
const SPREAD = 8;
export function corners(map: string[], n = 2): [number, number][] {
  const H = map.length, W = map[0].length;
  const pass = (x: number, z: number) => z >= 0 && z < H && x >= 0 && x < W && !'#~U'.includes(map[z][x]);
  const from = (ch: string) => {
    const d = new Array<number>(W * H).fill(-1);
    const q: number[] = [];
    map.forEach((row, z) => [...row].forEach((c, x) => c === ch && (d[z * W + x] = 0, q.push(z * W + x))));
    for (let i = 0; i < q.length; i++) {
      const [x, z] = [q[i] % W, Math.floor(q[i] / W)];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (pass(x + dx, z + dz) && d[(z + dz) * W + x + dx] < 0) (d[(z + dz) * W + x + dx] = d[q[i]] + 1), q.push((z + dz) * W + x + dx);
    }
    return d;
  };
  const [dh, dm] = [from('H'), from('M')];
  const open = (x: number, z: number) => [-1, 0, 1].every((dz) => [-1, 0, 1].every((dx) => map[z + dz]?.[x + dx] === '.'));
  const cells: [number, number, number][] = [];
  for (let z = 1; z < H - 1; z++)
    for (let x = 1; x < W - 1; x++) {
      const [a, b] = [dh[z * W + x], dm[z * W + x]];
      if (a > 0 && open(x, z)) cells.push([x, z, b > 0 ? Math.min(a, b) : a]);
    }
  cells.sort((p, q) => q[2] - p[2]);
  const out: [number, number][] = [];
  for (const [x, z] of cells) if (out.length < n && out.every(([ox, oz]) => Math.max(Math.abs(ox - x), Math.abs(oz - z)) > SPREAD)) out.push([x, z]);
  return out;
}
export const putAt = (map: string[], [x, z]: [number, number], ch: string) => map.map((row, i) => (i === z ? row.slice(0, x) + ch + row.slice(x + 1) : row));

// 2회차 의뢰: 시간이 돌며 뒤틀렸다. 1회차의 부탁(2~4구역 셋)이 보스 층(5구역)의 물건 하나로 바뀐다(STORY 순서).
// ask = 의뢰인 주민의 뒤틀린 부탁(1회차에 부탁이 있던 초원·설원만), name·sign = 임무 줄·이름표, text = 찾았을 때
export const LOOP2_QUESTS: { ask?: string; name: string; sign: string; text: string }[] = [
  {
    ask: '오라버니가 정찰을 나간 뒤로 돌아오지… 어라? 오라버니는 어제 돌아왔는데. 제가 왜 이런 말을…. 아, 맞다. 오라버니가 초원 가장 깊은 곳에 정찰 일지를 두고 왔대요. 찾아다 주시겠어요?',
    name: '두고 온 정찰 일지',
    sign: '정찰 일지',
    text: "일지 마지막 장에 낯익은 글씨가 있다. 내 글씨다. '모래가 꺼진 자리. 개미귀신. 이번에도.' 쓴 기억은 없다.",
  },
  {
    ask: '설원 봉화가 하나둘 꺼졌… 아니, 다 잘 타고 있다고 들었는데. 이상하네요. 그런데 가장 깊은 곳 봉화 하나만은 아무리 올려도 자꾸 꺼진대요. 한번 봐 주시겠어요?',
    name: '다시 꺼지는 봉화',
    sign: '꺼진 봉화',
    text: '봉화 속 재를 헤치자 타다 만 심지가 나온다. 심지에 감긴 천 조각은 내 망토 자락이다. 망토는 멀쩡한데.',
  },
  {
    name: '맞춰진 열쇠',
    sign: '잠긴 궤',
    text: '궤를 열자 녹슨 열쇠가 이미 다 맞춰진 채 들어 있다. 이음매마다 내 손때가 묻어 있다.',
  },
  {
    name: '이미 깨진 봉인',
    sign: '봉인 제단',
    text: '봉인 제단은 이미 깨져 있다. 갈라진 돌 위에 내 손과 꼭 맞는 손자국이 찍혀 있다. 언제 깼는지 기억나지 않는다.',
  },
];

// ── 보스를 쓰러뜨린 뒤 — 레터박스 이벤트(설계: 2026-12-07-loop2-final-routes-design.md §1·§2) ──
// 2막 보스 넷은 순서가 고정이라 보스마다 열리는 것도 고정이다(gifts 비트). 2막 엔딩 = GIFT_END. 3막 대장장이·근위대장은 이야기만(STORY_SMITH·STORY_GUARD 비트로 한 번)
export type BossKey = 'ferryman' | 'chief' | 'foreman' | 'priest' | 'smith' | 'guard';
export const BOSS_OF: Record<string, BossKey> = { plague_ferryman: 'ferryman', raider_chief: 'chief', mine_foreman: 'foreman', temple_keeper: 'priest', raid_smith: 'smith', raid_guard: 'guard' };
export const GIFT: Record<BossKey, number> = { ferryman: 0, chief: 1, foreman: 2, priest: 3, smith: 5, guard: 6 };
export const GIFT_END = 4;
export const hasGift = (gifts: number | undefined, bit: number) => !!(((gifts ?? 0) >> bit) & 1);
export const giftCount = (gifts: number | undefined) => [0, 1, 2, 3].filter((b) => hasGift(gifts, b)).length; // 2막 보스 넷 중 쓰러뜨린 수
// 빛: 보스가 스스로 기도하며 하는 말 / 역병: 검은 것을 빼앗기고 제정신이 든 그 사람이 주인공에게 하는 말
export const BOSS_LIGHT: Record<BossKey, string> = {
  ferryman: '…물이 맑소. 얼마 만인지.',
  chief: '보랏빛 솥을 깨 다오. …아니, 이미 깼구나.',
  foreman: '등불이 다시 켜지는군. 아이들이 기다릴 텐데.',
  priest: '문은 닫아걸기만 하는 게 아니었소. 열어 두면 빛이 드는 것을.',
  smith: '자네 칼은 내가 갈았지. …잘 써 주었구먼. 고맙네.',
  guard: '폐하를… 부탁하오. 아직 늦지 않았소.',
};
export const BOSS_PLAGUE: Partial<Record<BossKey, string>> = { // 2막 보스 넷은 BOSS_MEMORY
  smith: '손이 안 떨리는구먼. …자네, 그 짐을 지고 어쩌려고.',
  guard: '정신이 드는군. …그 힘이면 폐하를 멈출 수 있겠소.',
};
// 역병 2막 보스 넷: 빨아들인 역병에 섞여 든 그 사람의 기억과 주인공의 감상(말하는 이 = 주인공, 속마음). 있으면 BOSS_PLAGUE 대신
export const BOSS_MEMORY: Partial<Record<BossKey, string[]>> = {
  ferryman: [
    '(…차가운 물비린내. 이 사람의 기억이 흘러든다.)',
    '(검은 물 위로 등불을 하나씩 띄워 보냈다. 끝내 건너지 못한 사람들 몫이었던 것 같다.)',
    '(마지막 등불은 제 몫으로 남겨 두었구나. …그 등불은 이제 내가 들고 간다.)',
  ],
  chief: [
    '(연기와 쇠 냄새. 누군가의 기억이 밀려든다.)',
    '(굶주린 무리를 보랏빛 솥 앞에 앉히던 첫 밤. 한 숟갈 뜨면 다들 배고픔을 잊었다.)',
    '(그 국을 맨 먼저 떠먹은 게 이자였다. 약탈자라고만 생각했는데… 제 무리를 먹이려던 거였나.)',
  ],
  foreman: [
    '(어둠과 돌가루. 이 사람의 기억이다.)',
    '(갱도 깊은 곳에서 등불이 하나씩 꺼져 갔다. 광부들을 먼저 올려 보내고 끝까지 남은 게 이 사람이었다.)',
    '(집에서 기다리는 아이들 생각뿐이었던 것 같다. …그 어둠은 이제 내 안에 있다.)',
  ],
  priest: [
    '(모래바람 너머로 누군가의 기억이 떠오른다.)',
    '(틈 너머에서 무언가 긁어 대는 소리가 났다. 이 사람은 떨리는 손으로 처음 문을 잠갔다.)',
    '(그 뒤로 한 번도 문 앞을 떠나지 않았구나. 그 긴 세월을, 혼자서.)',
  ],
};
export const BOSS_NAME: Record<BossKey, string> = { ferryman: '뱃사공', chief: '약탈자 우두머리', foreman: '광산 감독관', priest: '문지기 사제', smith: '대장장이', guard: '근위대장' };
// 빛 루트에서 열리는 것(비트 순서 0~4)
export const LIGHT_GIFTS = ['성역', '빛의 사슬', '빛벼림', '성역·빛의 사슬 강화', '기도의 응답'];
export const LIGHT_GIFT_TEXT = [
  '성수를 마시면 나를 따라다니는 빛의 원이 생긴다. 원이 있는 동안 스킬 재사용 대기가 두 배 빨리 돈다',
  '스킬에 맞은 적끼리 빛의 사슬로 이어진다. 하나가 맞으면 나머지도 그 피해를 나눠 받는다',
  '스킬이 적에게 맞을 때마다 금빛 칼빛과 함께 빛 속성 추가타가 들어간다',
  '빛의 원이 더 넓고 오래간다. 사슬은 더 많은 적을 잇고, 피해도 더 많이 나눈다',
  '스킬을 맞힐수록 빛 게이지가 찬다. 가득 차면 성수 칸이 「기도의 응답」으로 바뀐다 — 기도하는 자가 성소 5층의 모습 그대로 내려와 빛의 사슬·성검의 비를 내리고, 떠나며 심판한다',
];
const quote = (s: string) => `「${s}」${josa(s, '을/를').slice(s.length)}`; // 「강화」를·「검은 가르기」를
// 레터박스가 걷히며 뜨는 알림. 3막 대장장이·근위대장은 늘어나는 것이 없어 알림도 없다
export function giftNotice(route: Route, bit: number, cls: HeroClass): string | null {
  if (bit > GIFT_END) return null;
  if (route === 'light') return `${quote(LIGHT_GIFTS[bit])} 얻었다`;
  if (route !== 'plague') return null;
  return bit === GIFT_END ? '검은 기사가 「역병의 군주」를 깨웠다' : `검은 기사가 ${quote(DARK_NAMES[DARK[cls][bit]]!)} 기억했다`;
}
