import { expect, test } from 'vitest';
import { finResume, generateWreck, nextLoop, startWreck, stepWreck, WRECK } from './act3end';
import { decodeSave, encodeSave, type Run } from '../save';
import { newSkills } from './world';
import { createWorld, hurt } from './world';

test('이어하기 지점: 국왕 뒤(8)는 들판이면 그대로(직접 걸어간다), 천막·야영지면 무너진 천막, 9는 깨달음부터', () => {
  expect(finResume(8, 'outskirts')).toBeNull();
  expect(finResume(8, 'tent')).toBe('wreck');
  expect(finResume(8, 'camp')).toBe('wreck');
  expect(finResume(9, 'wreck')).toBe('realize');
  expect(finResume(9, 'camp')).toBe('realize');
  expect(finResume(7, 'outskirts')).toBeNull();
  expect(finResume(10, 'tent')).toBeNull(); // 2회차 루트 엔딩 뒤(자유롭게)
});

test('2회차 빛·역병 루트: 국왕 뒤에도 무너진 천막·깨달음으로 끌고 가지 않는다(루트 엔딩이 이어받는다)', () => {
  expect(finResume(8, 'tent', true)).toBeNull();
  expect(finResume(8, 'camp', true)).toBeNull();
  expect(finResume(9, 'camp', true)).toBeNull();
});

test('무너진 천막: 출구·NPC가 없고, 좀비가 된 순찰대장·대장장이(정예)와 병사들이 등을 돌리고 섰다가 다 쓰러뜨리면 won', () => {
  const map = generateWreck();
  expect(map.join('')).not.toMatch(/[EV}hylz&"ΩΨ]/);
  const w = createWorld(1, map, 2, 2);
  startWreck(w);
  const foes = w.entities.slice(1);
  expect(foes.filter((e) => e.elite).map((e) => e.title).sort()).toEqual(['대장장이', '순찰대장']);
  expect(foes.length).toBeGreaterThanOrEqual(2 + WRECK.soldiers);
  expect(w.wreck!.phase).toBe('enter');
  w.wreck!.phase = 'fight';
  for (const e of foes) e.state = 'dead';
  stepWreck(w, 0.1);
  expect(w.wreck!.phase).toBe('won');
});

test('무너진 천막: 주인공이 자리에 닿으면 둘러보기 → 돌아섬 → 싸움', () => {
  const w = createWorld(1, generateWreck(), 2, 2);
  startWreck(w);
  const hero = w.entities[0];
  [hero.x, hero.z] = WRECK.spot;
  stepWreck(w, 0.1);
  expect(w.wreck!.phase).toBe('look');
  stepWreck(w, WRECK.look + 0.1);
  expect(w.wreck!.phase).toBe('turn');
  stepWreck(w, WRECK.turn + 0.1);
  expect(w.wreck!.phase).toBe('fight');
  expect(w.entities.slice(1).every((e) => e.target === 0)).toBe(true);
});

const plate = { kind: 'armor' as const, tier: 4, affixes: [] };
const endRun: Run = { name: '용사', pity: 0.5, cls: 'knight', floor: 1, potions: 4, gear: { weapon: 4, armor: 3, helm: 4, boots: 2 }, mods: { weapon: [{ kind: 'dmg', value: 20 }], armor: [], helm: [], boots: [] }, ...newSkills('knight'), points: 9, bag: [{ ...plate, x: 0, y: 0 }], autoEquip: true, level: 50, xp: 300, gold: 9000, ore: 40, hearts: 3, cycle: 1, loop: 1, stats: { time: 9000, kills: 3000, deaths: 9 }, land: 'wreck', from: 'w', stage: 2, marks: 3, news: false, took: true, runes: { gale: 2 }, beat: 15, marksBy: [1, 2, 3, 4], relics: 31, relicMiss: [1, 0, 0, 0], stash: [{ ...plate, x: 0, y: 0 }], act2: 7, act3: 9, hands: [1, 2], heard: true, heard2: true, smith: true, fieldSeed: 77, card: 2 };
const start = { potions: 2, gear: { weapon: 2, armor: 2, helm: 2, boots: 2 }, mods: { weapon: [], armor: [], helm: [], boots: [] }, ...newSkills('knight'), points: 0 };

test('2회차: 아이템(가방·창고·룬)과 이름·직업·기록·초원 시드만 남고 나머지는 처음으로, 끼던 장비 넷은 가방에', () => {
  const r = nextLoop(endRun, start);
  expect(r.loop).toBe(2);
  expect([r.level, r.xp, r.gold, r.ore, r.hearts, r.points, r.potions]).toEqual([1, 0, 0, 0, 0, 0, 2]);
  expect([r.act3 ?? 0, r.act2, r.relics, r.stage, r.cycle, r.card ?? 0, r.beat, r.marks]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  expect([r.news, r.took, r.heard ?? false, r.heard2 ?? false, r.smith ?? false, r.hands ?? []]).toEqual([true, false, false, false, false, []]);
  expect([r.land, r.floor]).toEqual(['camp', 0]);
  expect(r.runes).toEqual({ gale: 2 }); // 룬 주머니는 그대로
  expect(r.gear).toEqual(start.gear);
  expect([r.name, r.cls, r.fieldSeed, r.stats]).toEqual([endRun.name, endRun.cls, endRun.fieldSeed, endRun.stats]);
  expect(r.bag.length).toBe(endRun.bag.length + 4);
  expect(r.bag.some((b) => b.kind === 'weapon' && b.tier === 4 && b.affixes[0]?.kind === 'dmg')).toBe(true);
  expect(r.drop ?? []).toEqual([]);
  expect(decodeSave(encodeSave(r))).toEqual(r);
});

test('2회차: 가방·창고가 꽉 차면 남는 장비는 바닥(drop)으로 — 하나도 안 사라지고 저장 왕복', () => {
  const fill = (w: number, h: number) => Array.from({ length: (w / 2) * (h / 2) }, (_, i) => ({ ...plate, tier: 1, x: (i % (w / 2)) * 2, y: Math.floor(i / (w / 2)) * 2 }));
  const full = { ...endRun, bag: fill(10, 4), stash: fill(10, 8) };
  const r = nextLoop(full, start);
  expect(r.bag.length + r.stash.length + (r.drop?.length ?? 0)).toBe(full.bag.length + full.stash.length + 4);
  expect(r.drop?.length).toBe(4);
  expect(decodeSave(encodeSave(r))?.drop).toEqual(r.drop);
});

test('무너진 천막: 좀비가 된 천막 사람들은 장비·금화·물약을 떨구지 않는다', () => {
  const w = createWorld(3, generateWreck(), 2, 2);
  w.land = 'wreck';
  startWreck(w);
  for (const e of w.entities.slice(1)) hurt(w, e, e.maxHp * 10, w.entities[0]);
  expect(w.entities.slice(1).every((e) => e.state === 'dead')).toBe(true);
  expect(w.items).toEqual([]);
});
