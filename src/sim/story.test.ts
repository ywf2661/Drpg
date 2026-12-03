import { expect, test } from 'vitest';
import { afterClear, bossHpScale, captainNews, depthOf, markBit, markCount, markGold, OPENING, openLands, questOn, STORY } from './rules';
import { bossScale, floorPower } from './dungeon';
import { createWorld, toughenBoss } from './world';

test('이야기 순서: 초원 → 설원 → 미궁 → 폐허, 열린 지역은 지금 단계까지', () => {
  expect(STORY.map((s) => s.land)).toEqual(['field', 'snow', 'dungeon', 'ruins']);
  expect(openLands(0)).toEqual(['field']);
  expect(openLands(2)).toEqual(['field', 'snow', 'dungeon']);
});

test('afterClear(1회차): 지금 단계 보스면 다음 단계, 지난 지역이면 그대로, 마지막이면 회차 + 1·처음 단계', () => {
  expect(afterClear(0, 0, 'field')).toEqual({ stage: 1, cycle: 0, beat: 0, advanced: true, newCycle: false });
  expect(afterClear(2, 0, 'field')).toEqual({ stage: 2, cycle: 0, beat: 0, advanced: false, newCycle: false });
  expect(afterClear(2, 0, 'dungeon')).toEqual({ stage: 3, cycle: 0, beat: 0, advanced: true, newCycle: false });
  expect(afterClear(3, 0, 'ruins')).toEqual({ stage: 0, cycle: 1, beat: 0, advanced: true, newCycle: true });
});

test('1막을 깬 뒤: 지역이 모두 열리고, 네 보스를 다 깨도 회차는 넘어가지 않는다(회차 = 3막 엔딩 뒤)', () => {
  expect(openLands(0, 1)).toEqual(['field', 'snow', 'dungeon', 'ruins']);
  expect(afterClear(3, 1, 'ruins', 0)).toEqual({ stage: 3, cycle: 1, beat: 8, advanced: true, newCycle: false });
  expect(afterClear(3, 1, 'ruins', 8)).toEqual({ stage: 3, cycle: 1, beat: 8, advanced: false, newCycle: false });
  expect(afterClear(0, 1, 'field', 8)).toMatchObject({ beat: 9, advanced: true });
  expect(afterClear(1, 1, 'snow', 13)).toEqual({ stage: 1, cycle: 1, beat: 15, advanced: true, newCycle: false });
  expect(afterClear(0, 1, 'camp', 0)).toMatchObject({ advanced: false });
});

test('이야기 깊이 = 5k + n: 설원 1구역은 초원 5구역 다음, 야영지는 0', () => {
  expect(depthOf('field', 1)).toBe(1);
  expect(depthOf('snow', 1)).toBe(6);
  expect(depthOf('dungeon', 3)).toBe(13);
  expect(depthOf('ruins', 5)).toBe(20);
  expect(depthOf('camp', 0)).toBe(0);
});

test('지역 의뢰: 지역마다 종류가 다르고 조각 셋, 2·3·4구역 비트, 끝낸 수만큼 보스 약화', () => {
  expect(STORY.map((s) => s.quest.kind)).toEqual(['note', 'beacon', 'keeper', 'seal']);
  for (const s of STORY) expect(s.quest.marks).toHaveLength(3);
  expect([1, 2, 3, 4, 5].map(markBit)).toEqual([0, 1, 2, 4, 0]);
  expect(markCount(5)).toBe(2);
  expect(markCount(7)).toBe(3);
  expect(bossHpScale(0)).toBe(1);
  expect(bossHpScale(3)).toBeCloseTo(0.7);
});

test('보스 깊이 배율: 초원 5구역 보스가 기준(1), 깊은 지역 보스는 그 구역 몬스터 배율만큼 세진다', () => {
  expect(bossScale(depthOf('field', 5))).toBe(1);
  expect(bossScale(depthOf('ruins', 5))).toBeCloseTo(floorPower(20) / floorPower(5));
  const w = createWorld(1, ['#######', '#H...M#', '#######']);
  const boss = w.entities.find((e) => e.kind === 'boss')!;
  const [hp, power] = [boss.maxHp, boss.power];
  toughenBoss(w, 2);
  expect([boss.maxHp, boss.hp, boss.power]).toEqual([hp * 2, hp * 2, power * 2]);
});

test('야영지 의뢰: 대장이 할 새 이야기, 부탁을 받아야 켜지는 의뢰, 의뢰 보상', () => {
  expect(captainNews(0, 0)).toBe(OPENING);
  expect(captainNews(1, 0)).toBe(STORY[0].done);
  expect(captainNews(0, 1)).toBe(STORY[3].done);
  expect(STORY.map((s) => [!!s.quest.ask, s.quest.reward])).toEqual([[true, 'gold'], [true, 'gold'], [false, 'weaken'], [false, 'weaken']]);
  expect([questOn(0, false), questOn(0, true), questOn(2, false)]).toEqual([false, true, true]);
  expect(markGold('snow', 3)).toBe(80);
});
