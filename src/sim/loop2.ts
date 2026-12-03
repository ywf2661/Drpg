// 2회차 루트(설계: docs/superpowers/specs/2026-12-03-loop2-routes-design.md).
// 2회차 성소 5층에서 기도하는 자가 시간을 건너온 걸 알아채고 손을 내민다: 잡으면 빛 루트, 뿌리치면 역병 루트.
// three.js·Math.random 금지.
import { prayerDone, type Line } from './sanctum';

export type Route = 'light' | 'plague' | 'refused' | null; // refused = 손을 뿌리쳤고 아직 그를 쓰러뜨리지 못했다(쓰러뜨리면 plague)
export const PLAGUE_MAX = 100; // 역병 게이지 상한

// 2회차 이상, 아직 고르지 않았고, 이번 회차에 기도하는 자를 쓰러뜨리지 않았다: 조우 대사와 선택지
export const prayerAsks = (loop: number, route: Route, relics: number) => loop >= 2 && route === null && !prayerDone(relics);
// 빛 루트: 기도하는 자는 천막으로 갔다(성소 5층엔 없다)
export const prayerGone = (route: Route) => route === 'light';

const WHO = '기도하는 자';
// 조우 대사(§2). horse = 가방·창고에 작은 목마가 있다(지금은 2회차로 넘어오며 귀중품이 비워져 늘 없다)
export function meetLines(horse: boolean): Line[] {
  return [
    [WHO, '…멈추시오. 칼은 아직 뽑지 마시오.'],
    [WHO, '그대에게서 그분의 기운이 느껴지오. 멈췄다가 다시 흐른 시간의 기운이.'],
    [WHO, '백 년을 빌어도 닿지 않던 곳이오. 그런데 그대는 그 너머에서 걸어왔구려.'],
    ...(horse ? [[WHO, '…그 목마. 내 품에 있는 것과 똑같소. 긁힌 자리까지.'] as Line] : []),
    [WHO, '말해 주시오. 그대가 본 앞날에서, 이 땅은 어찌 되었소?'],
    ['', '무너진 왕도, 검게 물든 사람들, 무너진 천막. 본 것을 털어놓았다.'],
    [WHO, '…내 기도가 그것을 불렀단 말이오.'],
  ];
}
export const MEET_HUSH = 1.5; // 마지막 줄 뒤 정적(초)
export const LOOP2_ASK: Line = [WHO, '그분께 닿는 길이 그대에게 있소. 그 길을 함께 걷게 해 주시오. 내 빛을 빌려드리겠소.'];
export const LOOP2_PICK = ['함께 간다', '믿을 수 없다'];
export const LOOP2_YES: Line = [WHO, '고맙소. …이번엔, 다른 것을 빌어 보겠소.'];
export const LOOP2_NO: Line = [WHO, '그렇다면 어쩔 수 없구려. 그 길, 베어서라도 열겠소.'];
// 수락한 뒤 검은 화면(크레딧 없이) → 야영지
export const LIGHT_EPILOGUE = ['기도하는 자가 손을 거두자, 성소 넷의 빛이 하나씩 잦아들었다.', '빛기둥만이 맑게 남았다.', '그는 금 간 빛 고리를 벗어 건넸다.', '"북쪽 원정대 천막에서 기다리겠소."'];
// 빛 루트로 돌아왔을 때 순찰대장(뒤에 2막 여는 말)
export const SANCTUM_LIGHT = '땅 밑에서 들리던 웅얼거림이 그쳤네. …{name}, 무슨 일이 있었는지는 모르겠네만, 자네 얼굴이 한결 가벼워 보이는군.';
// 빛 루트: 천막의 기도하는 자(마당 북동쪽, 순찰대장과 상인 사이). 맵 글자 '†'
export function withPrayer(map: string[]): string[] {
  const c = Math.floor(map.length / 2);
  const spots = [[3, -3], [4, -2], [2, -4], [3, -2], [2, -3]];
  const [dx, dz] = spots.find(([dx, dz]) => map[c + dz]?.[c + dx] === '=') ?? [0, 0];
  if (!dx) return map;
  return map.map((row, z) => (z === c + dz ? row.slice(0, c + dx) + '†' + row.slice(c + dx + 1) : row));
}
export const PRAYER_IDLE = ['그분께 닿는 길을 찾고 있소. 서두르지는 않겠소. 백 년도 기다렸으니.', '…그대가 본 앞날을, 나도 밤마다 떠올리오. 이번엔 다르게 흘러가야 하오.'];
export const PRAYER_OPEN = '그대의 손에 빛을 얹어 드리겠소.';
export const PRAYER_ALL = '내가 가진 빛은 모두 건넸소. 나머지는 그대의 몫이오.';
// 빛 루트에서 성소 5층에 다시 왔을 때 한 줄
export const SANCTUM_EMPTY = '빛기둥이 맑게 서 있다. 기도하던 자리는 비어 있다';
