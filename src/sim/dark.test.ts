import { expect, test } from 'vitest';
import { createWorld, DT, frostStat, step, useClass, type World } from './world';
import { BLIGHT } from './blight';
import { DARKV } from './dark';
import { dist } from './core';
import { PLAGUE_MAX } from './loop2';
import { DARK, KEYS, type HeroClass } from './rules';

const run = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) step(w, []);
};
// 역병 루트·2막 보스 넷을 삼킨 검은 기사(변신 장면이 끝난 뒤). 주력 넷을 배워 DARK 순서로 Q W E R에 끼웠다. 적은 튼튼하고 기절해 있다
function blackWorld(map: string[], cls: HeroClass = 'knight') {
  const w = createWorld(1, map);
  useClass(w, cls);
  DARK[cls].forEach((id, i) => ((w.ranks[id] = Math.max(1, w.ranks[id] ?? 0)), (w.keys[KEYS[i]] = id)));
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

test('검은 불덩이: 터진 자리에 검은 불길이 3초 남아 계속 태운다', () => {
  const w = blackWorld(['H....m....'], 'wizard');
  step(w, [{ type: 'skill', x: 5.5, z: 0.5 }]);
  run(w, 0.8);
  const fire = w.fires.find((f) => f.r === DARKV.fireball.r);
  expect(fire).toBeTruthy();
  const after = lost(w, 1);
  run(w, 1.5);
  expect(lost(w, 1)).toBeGreaterThan(after);
});

test('검은 서리: 얼었던 적이 깨질 때 검은 가시 파편이 둘레로 튄다', () => {
  const w = blackWorld(['.......', '...m...', '...H...', '.......', '.......', '.......', '...m...'], 'wizard');
  for (const e of w.entities.slice(1)) e.stunT = 0;
  step(w, [{ type: 'dash' }]); // W 칸 = 둘째 검은 판(서리 고리)
  const st = frostStat(w);
  run(w, st.freeze - 0.1);
  const before = lost(w, 1);
  run(w, 0.3);
  expect(lost(w, 1)).toBeGreaterThan(before);
  expect(w.dark!.fx.some((f) => f.kind === 'shard')).toBe(true);
});

test('검붉은 낙뢰: 같은 자리에 벼락이 세 줄기', () => {
  const w = blackWorld(['H....m....'], 'wizard');
  step(w, [{ type: 'shout', x: 5.5, z: 0.5 }]); // E 칸 = 셋째 검은 판(낙뢰)
  run(w, 0.1);
  const one = lost(w, 1);
  expect(one).toBeGreaterThan(0);
  run(w, DARKV.lightning.gap * DARKV.lightning.n + 0.1);
  expect(lost(w, 1)).toBeGreaterThan(one * 2);
  expect(w.blasts.filter((b) => b.kind === 'thunder').length + w.dark!.fx.filter((f) => f.kind === 'bolt').length).toBeGreaterThan(1);
});

test('검은 가시 우리: 솟은 자리를 작은 검은 가시가 빙 둘러 솟아 가둔다', () => {
  const w = blackWorld(['...........', '...........', '...........', 'H......m...', '...........', '...........', '...........'], 'wizard');
  step(w, [{ type: 'throw', x: 7.5, z: 3.5 }]); // R 칸 = 넷째 검은 판(바위 가시)
  expect(lost(w, 1)).toBeGreaterThan(0);
  run(w, DARKV.rockSpike.at + 0.05);
  const ring = w.rocks.filter((r) => r.black && r.small);
  expect(ring).toHaveLength(DARKV.rockSpike.n);
  for (const r of ring) expect(Math.hypot(r.x - 7.5, r.z - 3.5)).toBeCloseTo(DARKV.rockSpike.r, 5);
  run(w, DARKV.rockSpike.life);
  expect(w.rocks.some((r) => r.small)).toBe(false); // 우리는 잠깐, 가운데 가시는 남는다
  expect(w.rocks.some((r) => r.black && !r.small)).toBe(true);
});

test('검은 창 화살: 꿰뚫은 적마다 그 자리에 검은 가시가 터진다', () => {
  const w = blackWorld(['H..m..m..m....'], 'ranger');
  for (const e of w.entities.slice(1)) e.stunT = 0;
  step(w, [{ type: 'skill', x: 13.5, z: 0.5 }]); // Q 칸 = 첫째 검은 판(관통 사격)
  expect(w.shots.filter((s) => s.kind === 'pierce' && s.black).length).toBeGreaterThan(0);
  const spikes = new Set<number>();
  for (let i = 0; i < Math.round(1.5 / DT); i++) {
    step(w, []);
    for (const f of w.dark?.fx ?? []) if (f.kind === 'spike') spikes.add(f.id);
  }
  expect(spikes.size).toBe(3);
  for (const i of [1, 2, 3]) expect(lost(w, i)).toBeGreaterThan(0);
});

test('일곱 갈래: 부채꼴 화살이 일곱 발', () => {
  const w = blackWorld(['H.........'], 'ranger');
  step(w, [{ type: 'dash', x: 9.5, z: 0.5 }]); // W 칸 = 둘째 검은 판(세 갈래)
  expect(w.shots.filter((s) => s.kind === 'pierce').length).toBe(DARKV.spread.n);
});

test('검은 비: 떨어진 자리에 가시 장판이 남아 계속 찌른다', () => {
  const w = blackWorld(['H....m....'], 'ranger');
  step(w, [{ type: 'shout', x: 5.5, z: 0.5 }]); // E 칸 = 셋째 검은 판(화살비)
  run(w, 1);
  expect(w.dark!.fields.some((f) => f.kind === 'spikes')).toBe(true);
  expect(w.volleys.length).toBe(0); // 화살비는 다 떨어졌다
  const after = lost(w, 1);
  run(w, 1.2);
  expect(lost(w, 1)).toBeGreaterThan(after);
  run(w, DARKV.rain.t);
  expect(w.dark!.fields.length).toBe(0);
});

test('검은 까마귀: 매와 함께 까마귀 떼가 둘레의 다른 적을 한 번씩 덮친다', () => {
  const w = blackWorld(['.......', '.m...m.', '.......', '...H.m.', '.......', '.m...m.', '.......'], 'ranger');
  step(w, [{ type: 'throw', x: 5.5, z: 3.5 }]); // R 칸 = 넷째 검은 판(덮쳐라)
  expect(w.hawk).toBeTruthy();
  expect(w.flock.length).toBe(DARKV.swoop.n);
  run(w, 2.5);
  const hit = w.entities.slice(1).filter((e) => e.hp < 1e6).length;
  expect(hit).toBe(5);
});

test('검은 기사단: 해골 대신 작은 검은 기사들이 선다(조금 더 튼튼하다)', () => {
  const w = blackWorld(['.....', '.....', '..H..', '.....', '.....'], 'necromancer');
  step(w, [{ type: 'skill' }]); // Q 칸 = 첫째 검은 판(해골 소환)
  const knights = w.allies.filter((a) => a.from === 'bones');
  expect(knights.length).toBeGreaterThan(0);
  expect(knights.every((a) => a.black)).toBe(true);
});

test('역병 표식: 표식 안에서 죽은 적의 역병이 둘레 적에게 옮는다(검은 실)', () => {
  const w = blackWorld(['H...m.m...'], 'necromancer');
  const [a] = [w.entities[1]];
  step(w, [{ type: 'dash', x: a.x, z: a.z }]); // W 칸 = 둘째 검은 판(죽음의 표식)
  Object.assign(a, { hp: 0, state: 'dead' });
  run(w, 0.1);
  expect(w.curses.some((c) => c.thread && Math.hypot(c.x - w.entities[2].x, c.z - w.entities[2].z) < 0.5)).toBe(true);
  expect(w.threads.length).toBeGreaterThan(0);
});

test('검은 창: 바닥에서 검은 창이 조준 방향으로 줄지어 솟는다', () => {
  const w = blackWorld(['H...........m'], 'necromancer');
  step(w, [{ type: 'shout', x: 12.5, z: 0.5 }]); // E 칸 = 셋째 검은 판(뼈 창)
  const spikes = new Map<number, number>();
  for (let i = 0; i < Math.round(1 / DT); i++) {
    step(w, []);
    for (const f of w.dark?.fx ?? []) if (f.kind === 'spike') spikes.set(f.id, f.x);
  }
  const xs = [...spikes.values()].sort((p, q) => p - q);
  expect(xs.length).toBe(DARKV.spear.n);
  expect(xs[xs.length - 1] - xs[0]).toBeCloseTo(DARKV.spear.gap * (DARKV.spear.n - 1), 1);
});

test('검은 폭발: 터진 시체 자리에 가시가 솟아 둘레 적을 붙잡는다', () => {
  const w = blackWorld(['H...mm....'], 'necromancer');
  const [corpse, near] = [w.entities[1], w.entities[2]];
  Object.assign(corpse, { hp: 0, state: 'dead' });
  near.stunT = 0;
  step(w, [{ type: 'throw', x: corpse.x, z: corpse.z }]); // R 칸 = 넷째 검은 판(시체 폭발)
  run(w, 0.3);
  expect(near.stunT).toBeGreaterThan(DARKV.corpseBlast.hold - 0.3);
  expect(w.dark!.fx.some((f) => f.kind === 'hold')).toBe(true);
  run(w, 1);
  expect(w.dark!.fx.some((f) => f.kind === 'hold')).toBe(true); // 붙잡는 동안 가시가 서 있다
});
