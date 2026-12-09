// 2회차 국왕(설계 2026-12-07 §8-7): 봇이 직업 넷 × 두 루트로 들판의 국왕을 끝까지 싸운다 — 2단계에 닿고, 루트 패턴을 겪고, 쓰러뜨린다.
// 국왕 체력은 5%로 줄여 잰다(probeKing hpScale): 봇 장비엔 옵션·전설이 없어 화력이 플레이어보다 훨씬 낮다(봇 기사 초당 ~40, 2회차 국왕 체력 346,500).
// 물약·회복은 줄이지 않았으니 실제 싸움보다 쉽다 — 비교(루트·직업 사이)용이다
import { expect, test } from 'vitest';
import { probeKing } from './bot';
import type { HeroClass } from './rules';
import type { Route } from './loop2';

const SEEDS = [11, 23, 37, 41, 53];
const CLASSES: HeroClass[] = ['knight', 'wizard', 'ranger', 'necromancer'];
const runs = (route: Route) => CLASSES.map((cls) => ({ cls, rs: SEEDS.map((s) => probeKing(s, cls, route, 480, 0.05)) }));
const sum = (xs: { rs: ReturnType<typeof probeKing>[] }[], f: (r: ReturnType<typeof probeKing>) => number) => xs.reduce((a, x) => a + x.rs.reduce((b, r) => b + f(r), 0), 0);

test('2회차 국왕(봇): 빛 루트 — 왕의 역병을 떼어 내고 쓰러뜨린다, 스며드는 줄을 끊는다', { timeout: 120_000 }, () => {
  const light = runs('light');
  expect(sum(light, (r) => +r.won)).toBeGreaterThanOrEqual(13); // 지금 16/20(기사 2·마법사 4·궁수 5·강령술사 4)
  expect(sum(light, (r) => +(r.second >= 0))).toBeGreaterThanOrEqual(16); // 지금 18: 2단계(50%)에 닿는다
  for (const { rs } of light) expect(rs.some((r) => r.won)).toBe(true); // 직업마다 한 판은 이긴다
  expect(sum(light, (r) => r.cut)).toBeGreaterThanOrEqual(5); // 지금 19: 스며드는 줄을 끊는다
  expect(sum(light, (r) => r.hearts + r.sunk)).toBe(0); // 호수의 심장은 역병 루트만
});

test('2회차 국왕(봇): 역병 루트 — 변신해 맞서고, 커진 국왕을 쓰러뜨린다', { timeout: 120_000 }, () => {
  const plague = runs('plague');
  expect(sum(plague, (r) => +r.won)).toBeGreaterThanOrEqual(8); // 지금 10/20(기사 0·마법사 5·궁수 4·강령술사 1) — 빛보다 어렵다(2단계에 광폭화가 겹친다)
  expect(sum(plague, (r) => +(r.second >= 0))).toBeGreaterThanOrEqual(13); // 지금 16
  for (const { cls, rs } of plague) if (cls !== 'knight') expect(rs.some((r) => r.won)).toBe(true); // 기사는 봇 화력이 낮아 아직 못 이긴다
  expect(sum(plague, (r) => +(r.kings > 0))).toBe(20); // 모두 한 번은 검은 기사가 된다
  expect(sum(plague, (r) => r.cut + r.seep)).toBe(0); // 빛 패턴은 없다
  expect(sum(plague, (r) => r.hearts)).toBeGreaterThanOrEqual(10); // 지금 깸 11·가라앉음 4(기사는 막 두른 국왕의 내려찍기를 피하느라 두 번째 칼을 못 넣는다)
});
