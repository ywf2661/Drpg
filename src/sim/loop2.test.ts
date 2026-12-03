import { expect, test } from 'vitest';
import { LOOP2_PICK, meetLines, prayerAsks, prayerGone } from './loop2';
import { ALL_RELICS, HORSE } from './sanctum';
import { decodeSave, encodeSave, type Run } from '../save';
import { nextLoop } from './act3end';
import { newSkills } from './world';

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
  expect(plain.at(-1)![1]).toBe('…내 기도가 그것을 불렀단 말이오.');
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
