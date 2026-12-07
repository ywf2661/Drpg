import { expect, test } from 'vitest';
import { createWorld, DT, step, type World } from './world';
import { BLIGHT } from './blight';
import { DARKV } from './dark';
import { dist } from './core';
import { PLAGUE_MAX } from './loop2';
import type { HeroClass } from './rules';

const run = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) step(w, []);
};
// 역병 루트·2막 보스 넷을 삼킨 검은 기사(변신 장면이 끝난 뒤). 적은 튼튼하고 기절해 있다
function blackWorld(map: string[], cls: HeroClass = 'knight') {
  const w = createWorld(1, map);
  w.cls = cls;
  Object.assign(w, { route: 'plague', plague: PLAGUE_MAX, level: 50, points: 0, gifts: 0b1111, res: 999 });
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e6, maxHp: 1e6, stunT: 99 });
  w.entities[0].maxHp = w.entities[0].hp = 1e6;
  step(w, [{ type: 'fifth' }]);
  run(w, BLIGHT.king.rise + 1.1); // 변신 장면 + 칸 대기
  Object.assign(w, { skillCd: 0, dashCd: 0, shoutCd: 0, throwCd: 0 });
  return w;
}
const lost = (w: World, i: number) => 1e6 - w.entities[i].hp;

test('검은 가르기: 뒤쪽까지 한 바퀴 베고, 벤 줄이 1초 뒤 한 번 더 터진다', () => {
  const w = blackWorld(['.....', '..m..', '..H..', '..m..', '.....']);
  const hero = w.entities[0];
  hero.facing = Math.PI; // 위(앞)를 본다 — 아래 적은 등 뒤
  step(w, [{ type: 'skill' }]);
  run(w, 0.5);
  const first = [lost(w, 1), lost(w, 2)];
  expect(first[0]).toBeGreaterThan(0);
  expect(first[1]).toBeGreaterThan(0); // 등 뒤도
  run(w, DARKV.cleave.again);
  expect(lost(w, 1)).toBeGreaterThan(first[0]);
  expect(lost(w, 2)).toBeGreaterThan(first[1]);
  expect(w.dark!.fx.some((f) => f.kind === 'again')).toBe(true);
});

test('검은 돌진: 두 배 멀리, 길 위의 적을 끌고 가다 끝에서 앞으로 내동댕이친다', () => {
  const w = blackWorld(['H.m..................']);
  const hero = w.entities[0];
  const foe = w.entities[1];
  foe.stunT = 0;
  step(w, [{ type: 'dash', x: 20.5, z: 0.5 }]);
  for (let i = 0; i < 200 && hero.phase === 'charge'; i++) step(w, []);
  expect(hero.phase).toBe('none');
  expect(hero.x).toBeGreaterThan(2.5 + 6); // 끌고 멀리 갔다
  expect(foe.x).toBeGreaterThan(hero.x); // 앞으로 내던져졌다
  expect(lost(w, 1)).toBeGreaterThan(0);
  expect(w.dark!.fx.some((f) => f.kind === 'crack')).toBe(true);
});

test('검은 도끼: 맞은 적을 검은 실로 꿰어 내 앞까지 끌어온다', () => {
  const w = blackWorld(['H.....m...']);
  const [hero, foe] = [w.entities[0], w.entities[1]];
  step(w, [{ type: 'shout', x: foe.x, z: foe.z }]); // E 칸 = 셋째 검은 판(도끼)
  run(w, 1.2);
  expect(lost(w, 1)).toBeGreaterThan(0);
  expect(dist(foe, hero)).toBeLessThan(DARKV.throw.front + 0.6);
});

test('그림자 베기: 지나친 적마다 0.5초 뒤 검은 잔상이 한 번 더 벤다', () => {
  const w = blackWorld(['H..m.......']);
  step(w, [{ type: 'throw', x: 8.5, z: 0.5 }]); // R 칸 = 넷째 검은 판(스쳐 베기, 안 배워도 1단계)
  run(w, 0.3);
  const before = lost(w, 1);
  run(w, DARKV.graze.t + 0.2);
  expect(lost(w, 1)).toBeGreaterThan(before);
  expect(w.dark!.fx.some((f) => f.kind === 'shade')).toBe(true);
});
