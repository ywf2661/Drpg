import { expect, test } from 'vitest';
import { createWorld, useClass } from '../sim/world';
import { blast, fireBurst, firefield } from '../sim/wizard';
import { snapshot, soundEvents } from './events';

const names = (e: { name: string }[]) => e.map((x) => x.name);

test('변화가 없으면 소리도 없다', () => {
  const w = createWorld(1, ['H.mM']);
  expect(soundEvents(snapshot(w), w)).toEqual([]);
});

test('공격 시작: 상태가 attack이 되거나 attackT가 줄어 다음 휘두르기', () => {
  const w = createWorld(1, ['H.mM']);
  const [hero, m, boss] = w.entities;
  let prev = snapshot(w);
  hero.state = 'attack';
  m.state = 'attack';
  boss.state = 'attack';
  expect(names(soundEvents(prev, w))).toEqual(['swing', 'skel_attack', 'boss_attack']);
  hero.attackT = 0.5;
  prev = snapshot(w);
  hero.attackT = 0.02; // 다음 휘두르기로 넘어감
  expect(names(soundEvents(prev, w))).toEqual(['swing']);
});

test('피격과 사망: 죽는 틱에는 피격음 대신 사망음, 위치는 그 엔티티', () => {
  const w = createWorld(1, ['H.m.M']);
  const [hero, m, boss] = w.entities;
  const prev = snapshot(w);
  hero.hp -= 5;
  m.hp = 0;
  m.state = 'dead';
  boss.hp -= 10;
  const ev = soundEvents(prev, w);
  expect(names(ev)).toEqual(['hero_hit', 'skel_die', 'boss_hit']);
  expect(ev[1]).toMatchObject({ x: m.x, z: m.z });
  const p2 = snapshot(w);
  hero.hp = 0;
  hero.state = 'dead';
  expect(names(soundEvents(p2, w))).toEqual(['hero_die']);
});

test('물약·아이템·장비', () => {
  const w = createWorld(1, ['H..']);
  w.potions = 2;
  let prev = snapshot(w);
  w.potions = 1;
  expect(names(soundEvents(prev, w))).toEqual(['potion']);
  prev = snapshot(w);
  w.potions = 2;
  w.items.push({ id: 7, x: 1, z: 0.5, kind: 'weapon', tier: 3 });
  expect(names(soundEvents(prev, w))).toEqual(['potion', 'loot']);
  prev = snapshot(w);
  w.gear = { ...w.gear, weapon: w.gear.weapon + 1, armor: w.gear.armor + 1 };
  expect(names(soundEvents(prev, w))).toEqual(['equip_weapon', 'equip_armor']);
  prev = snapshot(w);
  w.gear = { ...w.gear, helm: 2, boots: 2 }; // 방어구 소리는 한 번만
  expect(names(soundEvents(prev, w))).toEqual(['equip_armor']);
});

test('층이 바뀌면(다른 world) 소리 없이 넘어간다', () => {
  const a = createWorld(1, ['H.m']);
  const b = createWorld(2, ['H..mm']);
  b.potions = 5;
  expect(soundEvents(snapshot(a), b)).toEqual([]);
});

test('레벨업', () => {
  const w = createWorld(1, ['H..']);
  const prev = snapshot(w);
  w.level = 2;
  expect(names(soundEvents(prev, w))).toEqual(['level_up']);
});

test('궁수: 활을 당길 때가 아니라 화살이 나갈 때 shoot, 피격·사망은 스켈레톤 소리', () => {
  const w = createWorld(1, ['H...a']);
  const a = w.entities[1];
  let prev = snapshot(w);
  a.state = 'attack';
  expect(names(soundEvents(prev, w))).toEqual([]);
  prev = snapshot(w);
  w.shots.push({ id: 9, x: a.x, z: a.z, dx: -1, dz: 0, dmg: 5, left: 8, kind: 'arrow' });
  a.hp -= 3;
  expect(names(soundEvents(prev, w))).toEqual(['skel_hit', 'shoot']);
});

test('가르기 타격', () => {
  const w = createWorld(1, ['H..']);
  const prev = snapshot(w);
  w.cleaves = 1;
  expect(names(soundEvents(prev, w))).toEqual(['cleave']);
});

test('찌르기·결단의 일격: 파고든 찌르기·땅 가르기는 휘두르는 소리에 무거운 소리가 겹친다, 보통 찌르기는 휘두르는 소리만', () => {
  const w = createWorld(1, ['H..']);
  let prev = snapshot(w);
  Object.assign(w, { cleaves: 1, cutFx: { n: 1, seg: [0, 0, 1, 0], full: true } });
  expect(names(soundEvents(prev, w))).toEqual(['cleave', 'blast']);
  prev = snapshot(w);
  Object.assign(w, { cleaves: 2, cutFx: { n: 2, seg: [0, 0, 1, 0], full: false } });
  expect(names(soundEvents(prev, w))).toEqual(['cleave']);
});

test('거인의 칼: 켤 때 한 번 쇠 소리', () => {
  const w = createWorld(1, ['H..']);
  let prev = snapshot(w);
  w.bigT = 6;
  expect(names(soundEvents(prev, w))).toEqual(['equip_weapon']);
  prev = snapshot(w);
  w.bigT = 5.9;
  expect(names(soundEvents(prev, w))).toEqual([]);
});

test('일섬·납도·그어두기 터짐 소리', () => {
  const w = createWorld(1, ['H..']);
  let prev = snapshot(w);
  w.entities[0].phase = 'flash';
  expect(names(soundEvents(prev, w))).toEqual(['dash']);
  prev = snapshot(w);
  w.blasts.push({ id: 99, x: 1, z: 1, age: 0, kind: 'slash', n: 1 });
  expect(names(soundEvents(prev, w))).toEqual(['blast']);
});

test('상자가 열림', () => {
  const w = createWorld(1, ['Hc']);
  const prev = snapshot(w);
  w.chests[0].open = true;
  expect(names(soundEvents(prev, w))).toEqual(['chest']);
});

test('보스 돌진 예고 시작', () => {
  const w = createWorld(1, ['H....M']);
  const prev = snapshot(w);
  w.entities[1].phase = 'windup';
  expect(names(soundEvents(prev, w))).toEqual(['boss_attack']);
});

test('마법사: 시전할 때가 아니라 화염구가 나갈 때 fireball, 폭발은 blast', () => {
  const w = createWorld(1, ['H....g']);
  const g = w.entities[1];
  let prev = snapshot(w);
  g.state = 'attack';
  expect(names(soundEvents(prev, w))).toEqual([]);
  prev = snapshot(w);
  w.shots.push({ id: 5, x: g.x, z: g.z, dx: -1, dz: 0, dmg: 5, left: 9, kind: 'fire' });
  w.blasts.push({ id: 6, x: 1, z: 0.5, age: 0, kind: 'fire' });
  expect(names(soundEvents(prev, w))).toEqual(['fireball', 'blast']);
});

test('금화를 주움', () => {
  const w = createWorld(1, ['H..']);
  const prev = snapshot(w);
  w.gold += 12;
  expect(names(soundEvents(prev, w))).toEqual(['gold']);
});

test('돌진 베기 시작', () => {
  const w = createWorld(1, ['H..']);
  const prev = snapshot(w);
  w.dashes = 1;
  expect(names(soundEvents(prev, w))).toEqual(['dash']);
});

test('해골 왕 소환: 새로 생긴 엔티티는 비교하지 않고 소환음 하나', () => {
  const w = createWorld(1, ['H...K....']);
  const prev = snapshot(w);
  const k = w.entities[1];
  w.entities.push({ ...k, id: 2, kind: 'minion', summoner: 1, hp: 30, maxHp: 30 }, { ...k, id: 3, kind: 'minion', summoner: 1, hp: 30, maxHp: 30 });
  expect(names(soundEvents(prev, w))).toEqual(['summon']);
});

test('같은 단계라도 옵션이 바뀌면 장착음', () => {
  const w = createWorld(1, ['H..']);
  const prev = snapshot(w);
  w.mods.weapon = [{ kind: 'dmg', value: 20 }];
  expect(names(soundEvents(prev, w))).toEqual(['equip_weapon']);
});

test('함성과 도끼 던지기', () => {
  const w = createWorld(1, ['H..']);
  const prev = snapshot(w);
  w.shouts = 1;
  w.shots.push({ id: 11, x: 0.5, z: 0.5, dx: 1, dz: 0, dmg: 5, left: 8, kind: 'axe' });
  expect(names(soundEvents(prev, w))).toEqual(['throw', 'shout']);
});

test('보관함에 장비가 들어오면 줍는 소리', () => {
  const w = createWorld(1, ['H..']);
  const prev = snapshot(w);
  w.bag.push({ kind: 'weapon', tier: 1, affixes: [], x: 0, y: 0 });
  expect(names(soundEvents(prev, w))).toEqual(['loot']);
});

test('갑옷을 바꿔 체력이 줄어도 맞은 소리는 나지 않는다', () => {
  const w = createWorld(1, ['H..']);
  const hero = w.entities[0];
  hero.maxHp = hero.hp = 130;
  const prev = snapshot(w);
  hero.maxHp = hero.hp = 100;
  expect(names(soundEvents(prev, w))).toEqual([]);
});

test('벼림: 해방 참격은 가르기 소리, 서리 폭발은 얼음 소리', () => {
  const w = createWorld(1, ['H..']);
  let prev = snapshot(w);
  w.edgeSlashes = 1;
  expect(names(soundEvents(prev, w))).toEqual(['cleave']);
  prev = snapshot(w);
  w.blasts.push({ id: 98, x: 1, z: 1, age: 0, kind: 'ice', r: 2.5 });
  expect(names(soundEvents(prev, w))).toEqual(['freeze']);
  prev = snapshot(w);
  w.blasts.push({ id: 97, x: 1, z: 1, age: 0, kind: 'ice' }); // 얼어붙은 적 하나는 소리 없음(예전대로)
  expect(names(soundEvents(prev, w))).toEqual([]);
});

test('벼림: 강화 타격은 프레임에 소리 하나(불·해방 = 불 소리, 서리 = 얼음 소리)', () => {
  const w = createWorld(1, ['H..']);
  const hit = (id: number, kind: 'flame' | 'frost' | 'both') => ({ id, ent: 1, x: 1, z: 1, kind, dmg: 3, freeze: false, age: 0 });
  let prev = snapshot(w);
  w.edgeHits.push(hit(90, 'flame'), hit(91, 'flame'));
  expect(names(soundEvents(prev, w))).toEqual(['fireball']);
  prev = snapshot(w);
  w.edgeHits.push(hit(92, 'frost'));
  expect(names(soundEvents(prev, w))).toEqual(['freeze']);
  prev = snapshot(w);
  w.edgeHits.push(hit(93, 'both'));
  expect(names(soundEvents(prev, w))).toEqual(['fireball']);
  prev = snapshot(w);
  expect(names(soundEvents(prev, w))).toEqual([]);
});

test('마법사 화염: 화염구 폭발은 fire_strike, 불벽은 fire_wave 한 번, 운석(반경 있는 불 폭발)은 fire_storm. 다른 직업 불 폭발은 그대로 blast', () => {
  const w = createWorld(1, ['H...m']);
  useClass(w, 'wizard');
  const hero = w.entities[0];
  let prev = snapshot(w);
  fireBurst(w, hero, 3.5, 0.5, 10);
  expect(names(soundEvents(prev, w))).toContain('fire_strike');
  expect(names(soundEvents(prev, w))).not.toContain('blast');
  prev = snapshot(w);
  firefield(w, hero, 3.5, 0.5);
  expect(names(soundEvents(prev, w)).filter((n) => n.startsWith('fire'))).toEqual(['fire_wave']); // 불벽이 함께 터뜨리는 불꽃은 따로 울리지 않는다
  prev = snapshot(w);
  blast(w, 'fire', 3.5, 0.5, 2.5); // 운석이 떨어짐(tickVolleys가 반경을 넣는다)
  expect(names(soundEvents(prev, w))).toEqual(['fire_storm']);
  const k = createWorld(1, ['H...m']); // 기사(벼림 폭발도 반경이 있다)
  const kp = snapshot(k);
  blast(k, 'fire', 3.5, 0.5, 2.5);
  expect(names(soundEvents(kp, k))).toEqual(['blast']);
});
