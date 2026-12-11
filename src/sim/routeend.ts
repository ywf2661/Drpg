// 2회차 루트 엔딩(설계: docs/superpowers/specs/2026-12-07-loop2-final-routes-design.md §6). 연출은 main.ts routeEnding.
//   빛 — 놓아주는 자(설계: docs/superpowers/specs/2026-12-11-light-ending-design.md): 왕의 역병이 빛 속에 흩어지고 국왕이 사람으로 숨 쉰다 →
//        마지막 빛이 성소로 날아가고 주인공이 따라 걷는다(설계: 2026-12-11-light-ending-bridge-design.md) → 먼저 와 있던 기도하는 자가 검을 짚고 짧게 속죄의 기도를 올리고, 검을 차고 걸어 나간다 → 주인공이 그 자리에 남아 기도한다 →
//        하얀 화면 「4막」 → 패트롤 → 크레딧 → 타이틀
//   역병 — 기도하지 않는 자(설계: docs/superpowers/specs/2026-12-11-plague-ending-void-design.md): 국왕까지 삼키자 왕도의 검은 것이 모두 빨려 들고
//        사람들이 살아서 달아난다 → 홀로 남은 역병의 왕이 짐을 진 걸음으로 멀어지고, 세상의 색과 빛이 그에게서부터 빠져 칠흑만 남는다(한 장면) → 「4막」 → 패트롤 → 크레딧 → 타이틀
// 엔딩 뒤: 같은 2회차 세상을 자유롭게(act3 = ACT3_END). 3회차는 만들지 않는다.
import type { Line } from './sanctum';

export const ACT3_END = 10; // 2회차 루트 엔딩을 봤다(천막에서 자유롭게)
export const routed = (loop: number, route: string | null) => loop >= 2 && (route === 'light' || route === 'plague');

export const LIGHT_FREED: Line[] = [
  ['국왕', '…따뜻하구려. 이렇게 숨이 쉬어지는 건… 얼마 만인지.'],
  ['국왕', '{name} 경. 짐을… 놓아주었구려.'],
];
// 성소 5층. 두 사람 사이가 애틋해 보이는 말은 쓰지 않는다(사용자 2026-12-11)
export const LIGHT_SHRINE: Line[] = [
  ['기도하는 자', '아이 하나를 돌려받겠다고, 잠든 역병을 내가 깨웠소.'],
  ['기도하는 자', '용서를 빌지는 않겠소. 선대의 기도를 제자리로 돌려놓을 뿐이오.'],
];
// 그의 가문이 본디 올리던 기도(「서리 낀 기도서」 앞장). 그가 '돌아오소서'로 바꿔 썼던 것을 되돌린다
export const LIGHT_PRAYER: Line[] = [['기도하는 자', '멈춘 시간 속에 고이 잠드소서. 누구도 깨우지 않게 하소서.']];
export const LIGHT_LEAVE: Line[] = [['기도하는 자', '내가 병들게 한 땅을 하나씩 찾아가 갚겠소. 평생이 모자라더라도.']];
export const LIGHT_TITLE: [string, string] = ['4막', '놓아주는 자'];

export const PLAGUE_SWALLOW: Line[] = [
  ['', '국왕까지 삼켰다. 왕도에 번진 검은 것이 모두 — 내 안으로 빨려 들어온다.'],
  ['', '쓰러져 있던 행렬 사람들이 숨을 몰아쉬며 일어난다. …살아 있다.'],
];
export const PLAGUE_TITLE: [string, string] = ['4막', '기도하지 않는 자']; // 1막 「기도하는 자」를 뒤집는다: 모두 그분께 빌었고, 마지막 한 사람만 빌지 않았다
// 4막 제목 뒤 칠흑 속 패트롤(툴툴거리는 말투, 사용자 2026-12-09): 처음부터 화면 밖의 플레이어를 보고 묻는다 → 마녀를 쫓는 이야기 → 경례하고 스스로 사라진다
export const PLAGUE_PATROL_ASK = '자, 이제 진짜 끝이야. 만족했어?';
export const PLAGUE_PATROL_PICK = ['만족했다', '아직이다'];
export const PLAGUE_PATROL_REPLY = ['…흥, 그럼 됐고.', '하, 욕심은. 안 돼. 이번엔 진짜 끝이야.'];
export const PLAGUE_PATROL = [
  '난 그 마녀를 쫓고 있어. 지긋지긋할 만큼 오래.',
  '백 년 전엔 왕국 시간을 통째로 멈춰 놓고, 저번엔 시간을 되감아 놓고. 뒷수습은 매번 내 몫이었지.',
  '쫓아가 보면 늘 이미 사라지고 없어. 남는 건 뒤틀린 시간뿐이고.',
  '근데 이번엔 흔적이 하나도 없네. …저 녀석, 끝까지 아무한테도 안 빌더라.',
  '덕분에 이번엔 놓쳤어. 쳇.',
  '됐으니까 너도 이제 그만 놔줘. 되감기는 없어. 저 녀석 좀 쉬게 하라고.',
];
// 빛 엔딩: 같은 이야기에서 두 줄만 다르다(주인공도 그도 기도했으니 '아무한테도 안 빌더라'가 맞지 않는다)
export const LIGHT_PATROL = [...PLAGUE_PATROL.slice(0, 3), '음… 해피엔딩…? 인가? 뭐 아무튼.', '이번에도 놓쳤어. 쳇.', ...PLAGUE_PATROL.slice(5)];
export const FREE_GOAL2 = '2회차를 마쳤다 — 이 땅을 자유롭게 돌아본다';
