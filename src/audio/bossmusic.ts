// 보스 결전 곡(곡은 예전 게임 dungeon-crawler audio/bgm에서 가져왔다). 1막 기도하는 자부터 2막·3막 보스까지 보스마다 한 곡.
// 레터박스 연출(이름 카드·첫 만남·화덕 폭발 등)이 끝난 뒤에 시작하고, 연출 동안은 고요하다. 1막 땅 보스는 그대로 boss_theme
import type { Entity, Skin, World } from '../sim/world';

export const BOSS_MUSIC: Partial<Record<Skin, string>> = {
  fallen_paladin: 'witchboss', // 1막 기도하는 자
  plague_ferryman: 'battle1', // 2막 호숫가
  raider_chief: 'battle2', // 2막 약탈자 진지
  mine_foreman: 'battle3', // 2막 광산
  temple_keeper: 'battle4', // 2막 사암 신전
  time_warden: 'timeguardian', // 2막 뒤틀린 차원
  raid_smith: 'battle5', // 3막 대장장이
  raid_guard: 'finalboss', // 3막 근위대장
  raid_king: 'truefinalboss', // 3막 국왕
};

// 지금 결전 곡을 어떻게 할지. null = 상관없음(곡을 건드리지 않는다).
// wait = 연출 중이라 아직 고요하게 둔다. 근위대장은 변하는(turn) 연출, 국왕은 대관(crown) 연출이 끝나야 생기므로 그동안은 보스 없이 wait
export type BossCue = { boss?: Entity; track: string; wait: boolean };
export function bossCue(w: World, waiting: boolean): BossCue | null {
  const boss = w.entities.find((e) => e.state !== 'dead' && e.skin && BOSS_MUSIC[e.skin]);
  if (boss) return { boss, track: BOSS_MUSIC[boss.skin!]!, wait: waiting };
  if (w.flight?.phase === 'turn' || w.flight?.phase === 'crown') return { track: '', wait: true };
  return null;
}
