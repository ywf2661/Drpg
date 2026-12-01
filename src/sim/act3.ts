// 3막 「왕도」(설계: docs/superpowers/specs/2026-11-30-act3-capital-design.md). 글은 번역투 금지.
// act3 = 3막 진행 번호(0 = 아직 안 열림, 1 = 초대를 받았다, 2 = 웨이브 1을 막았다 …). act2처럼 따로 저장한다.
// ponytail: 퍼레이드·수여식·잔치(1절)는 다음 조각. 지금은 성문을 넘으면 이미 감염이 번져 있다
export const ACT3_MAX = 2;

// 틈을 꿰매고 천막에 왔을 때 순찰대장(WARP_DONE 다음 줄). 3막이 열린다
export const INVITE = '…그리고 이걸 좀 보게. 왕도에서 전령이 왔네. 국왕께서 손수 쓰신 초대장일세. 틈을 닫은 이를 왕도로 모시라는군. 상도 내리고 자리도 주신다니, 이번만큼은 칼보다 옷매무새를 챙기게. 천막 동북쪽 길 끝이 왕도 성문일세.';

// 단계마다(act3 - 1): HUD 임무 줄, 천막에서 순찰대장에게 다시 말을 걸면
export const ACT3 = [
  { goal: '국왕의 초대를 받아 왕도로 간다', again: '왕도는 천막 동북쪽 길 끝일세. 국왕을 너무 기다리게 하지 말게.' },
  { goal: '성당 문을 지켜 냈다 — 다음 물결은 아직 오지 않았다', again: '왕도에 검은 딱지가 돌았다고? …그 병은 틈이 닫히면서 끝난 줄 알았네. 몸조심하게, {name}.' },
];
export const act3Step = (act3: number) => ACT3[Math.min(Math.max(act3, 1), ACT3.length) - 1];
export const CAPITAL_GOAL = '봉화에 불을 붙이고 성당 문을 지킨다';

export const ARRIVE = '성문을 넘자 비명이 들린다. 잔치 깃발 아래로 검은 딱지가 번진 사람들이 비틀거린다. 성당 앞 봉화가 꺼져 있다.';
export const WAVE_START = '봉화가 타오른다. 골목마다 검은 그림자가 몰려온다! 성당 문을 지켜야 한다.';
export const WAVE_WON = '마지막 감염자가 쓰러졌다. 성당 안에서 숨죽인 울음소리가 새어 나온다.';
export const WAVE_LOST = '성당 문이 부서졌다! 봉화에 다시 불을 붙여 처음부터 막아야 한다.';
export const PYRE_BUSY = '봉화는 이미 타오르고 있다.';
export const PYRE_LATER = '봉화의 불씨가 식었다. 다음 물결은 아직 오지 않았다.'; // ponytail: 웨이브 2부터 만들면 지운다
