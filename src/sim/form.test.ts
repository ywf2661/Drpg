// 기사 검술 연계: 찌르기(가르기 뒤 2초 안이면 파고든다), 기사의 검식(연계 단), 하늘의 대검(단을 실어 빛의 칼을 꽂는다)
import { expect, test } from 'vitest';
import { createWorld, DT, FORM, formMult, hurt, RESOLVE, step, THRUST, useClass, type Command, type SkillId, type World } from './world';

const run = (w: World, sec: number, cmds: Command[] = []) => {
  step(w, cmds);
  for (let i = Math.round(sec / DT) - 1; i > 0; i--) step(w, []);
};
// 기사: Q 가르기, W 찌르기, E 그어두기, R 하늘의 대검. 적은 체력이 크다(stun이면 제자리에 서 있다)
const make = (map: string[], more: Partial<Record<SkillId, number>> = {}, stun = true) => {
  const w = createWorld(1, map);
  useClass(w, 'knight');
  Object.assign(w.ranks, { cleave: 1, thrust: 1, mark: 1, resolve: 1 }, more);
  w.keys = { cleave: 'cleave', dash: 'thrust', shout: 'mark', throw: 'resolve' };
  w.res = 1e4;
  for (const e of w.entities.slice(1)) Object.assign(e, { hp: 1e5, maxHp: 1e5, stunT: stun ? 1e9 : 0 });
  return w;
};
const lost = (w: World, i: number) => 1e5 - w.entities[i].hp;

test('찌르기: 한 걸음 내디디며 찌른다. 가르기 뒤 2초 안이면 세 걸음 파고든다', () => {
  const plain = make(['H.......']);
  run(plain, 0.5, [{ type: 'dash', x: 7.5, z: 0.5 }]);
  expect(plain.entities[0].x).toBeCloseTo(0.5 + THRUST.step, 1);
  expect(plain.entities[0].phase).toBe('none');
  const after = make(['H.......']);
  run(after, 0.1, [{ type: 'skill', x: 7.5, z: 0.5 }]);
  run(after, 0.5, [{ type: 'dash', x: 7.5, z: 0.5 }]); // 가르기 후딜 중에 끊는다
  expect(after.entities[0].x).toBeCloseTo(0.5 + THRUST.far, 1);
});

test('찌르기: 칼끝이 닿는 곳의 적을 맞히고, 파고든 찌르기는 맞은 적을 휘청이게 한다', () => {
  const plain = make(['H.m.....'], {}, false);
  run(plain, 0.1, [{ type: 'dash', x: 7.5, z: 0.5 }]);
  expect(lost(plain, 1)).toBeGreaterThan(0);
  expect(plain.entities[1].stunT).toBe(0);
  const after = make(['H...m...'], {}, false);
  run(after, 0.1, [{ type: 'skill', x: 7.5, z: 0.5 }]);
  run(after, 0.1, [{ type: 'dash', x: 7.5, z: 0.5 }]);
  expect(lost(after, 1)).toBeGreaterThan(0);
  expect(after.entities[1].stunT).toBeGreaterThan(0);
});

test('기사의 검식: 다른 스킬로 이어 쓰면 단이 오르고(최대 3), 같은 스킬 연속은 안 오르고, 2초가 지나면 끊긴다', () => {
  const w = make(['H.m.....'], { form: 1 });
  run(w, 0.6, [{ type: 'skill' }]);
  expect(w.form.n).toBe(0); // 첫 스킬은 이을 것이 없다
  run(w, 0.3, [{ type: 'dash' }]);
  expect(w.form.n).toBe(1);
  run(w, 0.6, [{ type: 'shout' }]);
  expect(w.form.n).toBe(2);
  w.form.n = FORM.max;
  w.dashCd = 0;
  run(w, 0.3, [{ type: 'dash' }]);
  expect(w.form.n).toBe(FORM.max); // 3단 위로는 안 오른다
  run(w, FORM.window + 0.1);
  expect(w.form).toEqual({ last: null, t: 0, n: 0 });
  const same = make(['H.m.....'], { form: 1 });
  run(same, 0.6, [{ type: 'shout' }]);
  run(same, 0.6, [{ type: 'shout' }]); // 그어두기 재사용 대기 1.5초 → 안 나간다
  run(same, 1, [{ type: 'shout' }]);
  expect(same.form.n).toBe(0);
});

test('기사의 검식: 안 배웠으면 단이 오르지 않는다(찌르기의 가르기 연계는 그대로)', () => {
  const w = make(['H.m.....']);
  run(w, 0.3, [{ type: 'skill' }]);
  run(w, 0.3, [{ type: 'dash' }]);
  expect(w.form.n).toBe(0);
  expect(w.form.last).toBe('thrust');
});

test('기사의 검식: 단마다 주는 피해 +15%, 받는 피해 −10%', () => {
  const w = make(['H.m.....'], { form: 1 });
  expect(formMult(w)).toBe(1);
  w.form = { last: 'cleave', t: 1, n: 2 };
  expect(formMult(w)).toBeCloseTo(1 + 2 * FORM.dmg);
  const hero = w.entities[0];
  const hp = hero.hp;
  w.form.n = 0;
  hurt(w, hero, 100);
  const plain = hp - hero.hp;
  hero.hp = hp;
  w.form.n = 2;
  hurt(w, hero, 100);
  expect(hp - hero.hp).toBeLessThan(plain);
});

test('하늘의 대검: 조준한 자리에 잠시 뒤 꽂혀 둘레의 적이 맞고 기절한다. 단이 높을수록 크고 세고, 단을 다 쓰고, 시간이 지나면 사라진다', () => {
  const hit = (n: number) => {
    const w = make(['H....m..m']);
    w.form = { last: 'cleave', t: 1, n };
    w.entities[1].stunT = 0; // 기절하는지 보려고 하나만 풀어 둔다
    step(w, [{ type: 'throw', x: 5.5, z: 0.5 }]);
    expect(lost(w, 1)).toBe(0); // 아직 떨어지는 중
    run(w, RESOLVE.fall + 0.05);
    return w;
  };
  const [zero, three] = [hit(0), hit(3)];
  expect(lost(zero, 1)).toBeGreaterThan(0);
  expect(zero.entities[1].stunT).toBeGreaterThan(RESOLVE.stun - 0.1);
  expect(lost(three, 1)).toBeGreaterThan(lost(zero, 1) * 2);
  expect(three.form.n).toBe(0);
  expect(lost(zero, 2)).toBe(0); // 3m 떨어진 적: 단 0의 칼은 안 닿고 3단의 큰 칼은 닿는다
  expect(lost(three, 2)).toBeGreaterThan(0);
  expect(zero.sky).not.toBeNull();
  run(zero, RESOLVE.time + 0.1);
  expect(zero.sky).toBeNull();
});

test('하늘의 대검: 꽂힌 칼 곁에서 적을 베면 칼도 둘레를 함께 내리친다', () => {
  const after = (attack: boolean) => {
    const w = make(['Hm.m....']);
    run(w, RESOLVE.fall + 0.05, [{ type: 'throw', x: 3, z: 0.5 }]); // 칼이 주인공 2.5m 앞에 꽂힌다
    const before = lost(w, 2);
    run(w, 1.5, attack ? [{ type: 'attack', targetId: 1 }] : []);
    return lost(w, 2) - before; // 주인공 칼이 안 닿는 적
  };
  expect(after(false)).toBe(0);
  expect(after(true)).toBeGreaterThan(0);
});

test('발도 덤: 연계 중의 그어두기는 단마다 칼선이 한 줄 더, 단을 실은 하늘의 대검은 바닥의 칼선을 함께 벤다', () => {
  const w = make(['H.m.....'], { form: 1 });
  w.form = { last: 'cleave', t: 1, n: 1 };
  run(w, 0.35, [{ type: 'shout' }]); // 그어두기: 단 2가 되어 칼선 셋
  expect(w.form.n).toBe(2);
  expect(w.cuts.filter((c) => c.src === 'mark')).toHaveLength(3);
  run(w, RESOLVE.fall + 0.05, [{ type: 'throw', x: 2.5, z: 0.5 }]); // 칼선이 베이기(1초) 전에 꽂힌다
  expect(w.cuts).toEqual([]);
  expect(w.snapped.filter((c) => c.src === 'mark')).toHaveLength(3);
});
