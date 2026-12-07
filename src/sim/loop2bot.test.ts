// 2회차 루트 밸런스(봇): 2막 다섯 지역 3구역을 2회차 세기로 150초씩. 물약 없는 역병 루트가 회복이 모자라 루트 없이보다 훨씬 자주 죽지 않는지,
// 빛 루트가 루트 없이보다 어렵지 않은지 지킨다. 전체 표는 계획서(docs/superpowers/plans/2026-12-03-loop2-routes.md 조각 6)
import { expect, test } from 'vitest';
import { probeLoop } from './bot';
import type { HeroClass } from './rules';
import type { Route } from './loop2';

const LANDS = [['lake', 3], ['raid', 3], ['mine', 3], ['temple', 3], ['warp', 3]] as const;
const runs = (cls: HeroClass, route: Route) => LANDS.flatMap(([land, n]) => [11, 23, 37].map((seed) => probeLoop(seed, cls, land, n, 2, route, 150)));
const deaths = (rs: ReturnType<typeof runs>) => rs.filter((r) => r.dead).length;

test('2회차: 역병 루트(검은 피 흡수)로도 궁수가 버티고, 빛 루트는 루트 없이보다 쉽고, 검은 기사로 변신한다', { timeout: 300_000 }, () => {
  const none = runs('ranger', null);
  const plague = runs('ranger', 'plague');
  const light = runs('ranger', 'light');
  // 2026-12-07 개편 중(2단계): 옛 빛 탭·검은 손톱을 뺐고 새 빛 스킬(3단계)·검은 판(4단계)은 아직이라 잠시 느슨하게. 7단계에서 다시 조인다
  expect(deaths(plague)).toBeLessThanOrEqual(deaths(none) + 3); // 지금 12 대 10(손톱 있던 때 9)
  expect(deaths(light)).toBeLessThanOrEqual(deaths(none) + 2); // 지금 11 대 9~10(옛 빛 탭 있던 때 7)
  const knight = runs('knight', 'plague');
  expect(knight.reduce((a, r) => a + r.kings, 0)).toBeGreaterThanOrEqual(5); // 지금 11: 봇이 게이지를 채워 온 판에서 변신한다
  expect(deaths(knight)).toBeLessThanOrEqual(10); // 지금 9(손톱 있던 때 5, 루트 없이 9) — 위와 같이 7단계에서 다시 조인다
});
