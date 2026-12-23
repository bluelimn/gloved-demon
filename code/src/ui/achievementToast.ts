import type * as Phaser from 'phaser';
import { playSfx } from '../audio';
import { ACHIEVEMENTS, earnedNow, LORE_MARK } from '../game/achievements';
import { markAchievements, shelfSnapshot } from '../game/bookshelf';
import { showToast } from './toast';

/** 지금 조건을 채운 업적 · 별 사전을 새기고, 새로 딴 것이 있으면 알린다(전투 · 미니게임 결과, 장 끝, 엔딩, 모음) */
export function announceAchievements(scene: Phaser.Scene): void {
  const fresh = markAchievements(earnedNow(shelfSnapshot()));
  if (!fresh.length) return;
  const titles = fresh.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.title).filter((t): t is string => !!t);
  const opened = fresh.filter((id) => id.startsWith(LORE_MARK)).length;
  const parts = [titles.length ? `업적 — ${titles.join(' · ')}` : '', opened ? `사전에 「전장의 기록」 ${opened}편이 열렸다` : ''].filter(Boolean);
  playSfx('carve');
  showToast(scene, parts.join('   '), 3200);
}
