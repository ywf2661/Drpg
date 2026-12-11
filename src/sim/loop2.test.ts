import { expect, test } from 'vitest';
import { ACT1_LANDS, corners, loopFloor, LOOP2_PICK, meetLines, prayerAsks, prayerGone, prayerInTent, putAt } from './loop2';
import { ACT3_END, LIGHT_FREED, LIGHT_PATROL, PLAGUE_PATROL } from './routeend';
import { FLOORS } from './dungeon';
import { makeMap } from './wilds';
import { ALL_RELICS, HEART, HORSE } from './sanctum';
import { touchChest } from './gimmicks';
import { hurt } from './core';
import { decodeSave, encodeSave, type Run } from '../save';
import { nextLoop } from './act3end';
import { createWorld, newSkills, step } from './world';

const run: Run = { name: '용사', pity: 0, cls: 'knight', floor: 0, potions: 2, gear: { weapon: 1, armor: 1, helm: 1, boots: 1 }, mods: { weapon: [], armor: [], helm: [], boots: [] }, ...newSkills('knight'), points: 0, bag: [], autoEquip: true, level: 1, xp: 0, gold: 0, ore: 0, hearts: 0, cycle: 0, loop: 2, stats: { time: 0, kills: 0, deaths: 0 }, land: 'camp', from: 'w', stage: 0, marks: 0, news: false, took: false, runes: {}, beat: 0, marksBy: [0, 0, 0, 0], relics: 0, relicMiss: [0, 0, 0, 0], stash: [], act2: 0 };

test('조우와 선택지는 2회차 이상, 아직 안 골랐고, 이번 회차에 기도하는 자를 쓰러뜨리지 않았을 때만', () => {
  expect(prayerAsks(1, null, ALL_RELICS)).toBe(false); // 1회차는 지금 결전 그대로
  expect(prayerAsks(2, null, ALL_RELICS)).toBe(true);
  expect(prayerAsks(3, null, ALL_RELICS)).toBe(true);
  expect(prayerAsks(2, 'plague', ALL_RELICS)).toBe(false); // 거절한 뒤 다시 오면 바로 결전
  expect(prayerAsks(2, 'light', ALL_RELICS)).toBe(false);
  expect(prayerAsks(2, null, ALL_RELICS | (1 << HORSE))).toBe(false); // 이미 쓰러뜨렸다
  expect(prayerGone('light')).toBe(true);
  expect(prayerGone('plague')).toBe(false);
  expect(prayerGone(null)).toBe(false);
});

test('조우 대사: 설계서 순서, 목마 줄은 목마가 있을 때만, 선택지 둘', () => {
  const plain = meetLines(false);
  expect(plain[0][1]).toBe('…멈추시오. 칼은 아직 뽑지 마시오.');
  expect(plain.at(-1)![1]).toBe('…내 기도가 그 일을 불러왔단 말이오.');
  expect(plain.some(([, t]) => t.includes('목마'))).toBe(false);
  expect(meetLines(true).length).toBe(plain.length + 1);
  expect(meetLines(true)[3][1]).toContain('목마');
  expect(plain.filter(([who]) => who === '').length).toBe(1); // 지문 한 줄
  expect(LOOP2_PICK).toEqual(['함께 간다', '믿을 수 없다']);
});

test('저장: 루트·역병 게이지를 되읽고, 옛 저장은 null·0, 이상한 값은 버린다', () => {
  expect(decodeSave(encodeSave(run))!.route).toBeUndefined();
  expect(decodeSave(encodeSave(run))!.plague).toBeUndefined();
  const p = { ...run, route: 'plague' as const, plague: 37 };
  expect(decodeSave(encodeSave(p))).toEqual(p);
  const l = { ...run, route: 'light' as const };
  expect(decodeSave(encodeSave(l))).toEqual(l);
  const bad = (patch: object) => decodeSave(JSON.stringify({ ...JSON.parse(encodeSave(run)), ...patch }));
  expect(bad({ route: 'dark' })).toBeNull();
  expect(bad({ plague: 101 })).toBeNull();
  expect(bad({ plague: -1 })).toBeNull();
  expect(bad({ plague: 2.5 })).toBeNull();
  expect(bad({ route: null, plague: 0 })).toEqual(run);
});

test('다음 회차로 넘어가면 루트와 게이지가 비워진다(회차마다 다시 고른다)', () => {
  const r = nextLoop({ ...run, route: 'plague', plague: 80 }, { potions: 2, gear: run.gear, mods: run.mods, ...newSkills('knight'), points: 0 });
  expect(r.loop).toBe(3);
  expect(r.route ?? null).toBeNull();
  expect(r.plague ?? 0).toBe(0);
});

test('2회차 지름길: 1막은 곧장 보스 층(야영지→초원은 1구역), 2막은 1·2구역 다음 결전장, 1회차는 그대로', () => {
  expect(loopFloor(1, 'field', 1, 'field', 2)).toBe(2);
  expect(loopFloor(2, 'camp', 0, 'field', 1)).toBe(1);
  expect(loopFloor(2, 'field', 1, 'field', 2)).toBe(FLOORS);
  expect(loopFloor(2, 'field', 1, 'snow', 1)).toBe(FLOORS);
  expect(loopFloor(2, 'field', 1, 'sanctum', 1)).toBe(FLOORS);
  expect(loopFloor(2, 'field', 1, 'dungeon', 1)).toBe(FLOORS);
  expect(loopFloor(2, 'tent', 0, 'lake', 1)).toBe(1);
  expect(loopFloor(2, 'lake', 1, 'lake', 2)).toBe(2);
  expect(loopFloor(2, 'lake', 2, 'lake', 3)).toBe(FLOORS);
  expect(loopFloor(2, 'field', 5, 'camp', 0)).toBe(0);
});

test('보스 맵 구석: 1막 네 지역 보스 층마다 주인공·보스에서 먼 트인 자리 둘, 서로 떨어져 있다', () => {
  for (const land of ACT1_LANDS)
    for (const seed of [1, 7, 42]) {
      const map = makeMap(seed, FLOORS, land, 'w', ACT1_LANDS);
      const spots = corners(map);
      expect(spots.length).toBe(2);
      for (const [x, z] of spots) expect(map[z][x]).toBe('.');
      expect(putAt(map, spots[0], '¤')[spots[0][1]][spots[0][0]]).toBe('¤');
    }
});

test('검게 물든 정예는 검은 심장을 떨구고(성물 비트에는 안 들어간다), 꺼진 제단은 누르면 한 번 밝혀진다', () => {
  const w = createWorld(1, ['H.W', '..¤']);
  const elite = w.entities[1];
  elite.eliteKind = 'blackened';
  hurt(w, elite, elite.maxHp * 10, w.entities[0]);
  const heart = w.items.find((it) => it.kind === 'relic');
  expect(heart?.relic).toBe(HEART);
  for (let i = 0; i < 200 && w.items.includes(heart!); i++) step(w, [{ type: 'move', x: heart!.x, z: heart!.z }]);
  expect([w.relicGot, w.relics]).toEqual([HEART, 0]);
  const lamp = w.chests.find((c) => c.kind === 'lamp')!;
  expect(touchChest(w, lamp)).toBe(true);
  expect([lamp.open, w.talk]).toEqual([true, 'lamp']);
  w.talk = null;
  touchChest(w, lamp);
  expect(w.talk).toBeNull();
});

test('천막의 기도하는 자: 빛 루트에서만 있고, 엔딩을 보면 떠나서 없다', () => {
  expect(prayerInTent('light', 0)).toBe(true);
  expect(prayerInTent('light', ACT3_END - 1)).toBe(true);
  expect(prayerInTent('light', ACT3_END)).toBe(false);
  expect(prayerInTent('plague', 0)).toBe(false);
  expect(prayerInTent(null, 0)).toBe(false);
});

test('빛 엔딩: 국왕은 해설 없이 두 마디만 한다', () => {
  expect(LIGHT_FREED.map(([who]) => who)).toEqual(['국왕', '국왕']);
});

test('빛 엔딩 패트롤: 역병 엔딩과 같은 이야기에서 두 줄만 다르다', () => {
  const diff = LIGHT_PATROL.filter((l, i) => l !== PLAGUE_PATROL[i]);
  expect(LIGHT_PATROL.length).toBe(PLAGUE_PATROL.length);
  expect(diff).toEqual(['음… 해피엔딩…? 인가? 뭐 아무튼.', '이번에도 놓쳤어. 쳇.']);
});
