import { expect, test } from 'vitest';
import { createWorld } from '../sim/world';
import { BOSS_MUSIC, bossCue } from './bossmusic';

const MUSIC = import.meta.glob('../assets/music/*.mp3');

test('결전 보스마다 곡이 있고, 그 파일이 음악 폴더에 있다', () => {
  for (const track of Object.values(BOSS_MUSIC)) expect(MUSIC[`../assets/music/${track}.mp3`], track).toBeDefined();
  expect(new Set(Object.values(BOSS_MUSIC)).size, '보스마다 다른 곡').toBe(Object.keys(BOSS_MUSIC).length);
});

test('살아 있는 결전 보스: 연출 중엔 기다리고, 끝나면 그 보스 곡. 쓰러지면 상관없음', () => {
  const w = createWorld(1, ['H...M']);
  const boss = w.entities[1];
  expect(bossCue(w, false), '스킨 없는 보스(1막 땅 보스 등)는 그대로').toBeNull();
  boss.skin = 'raider_chief';
  expect(bossCue(w, true)).toEqual({ boss, track: 'battle2', wait: true });
  expect(bossCue(w, false)).toEqual({ boss, track: 'battle2', wait: false });
  boss.state = 'dead';
  expect(bossCue(w, false)).toBeNull();
});

test('근위대장·국왕: 변하는·대관 연출 동안은 보스가 아직 없어도 고요하게', () => {
  const w = createWorld(1, ['H...']);
  w.flight = { phase: 'turn', t: 0, d: 0, wait: false, ambushed: 0 };
  expect(bossCue(w, true)).toEqual({ track: '', wait: true });
  w.flight.phase = 'crown';
  expect(bossCue(w, true)).toEqual({ track: '', wait: true });
  w.flight.phase = 'king';
  expect(bossCue(w, false)).toBeNull();
});
