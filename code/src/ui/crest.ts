import * as Phaser from 'phaser';
import { crestTint } from '../story/trace';

/**
 * 장갑 손등 문양(설계서 16.1): 쌓인 「손」 수치에 따라 빛깔이 바뀐다(여는 쪽 푸른빛 · 부수는 쪽 붉은빛).
 * 그려 온 문양(ui.glove_crest)이 있으면 그 그림을 물들이고, 없으면 코드로 그린 둥근 문양을 쓴다.
 */
export function addCrest(scene: Phaser.Scene, x: number, y: number, r: number, hand: number): Phaser.GameObjects.Container {
  const tint = crestTint(hand);
  const parts: Phaser.GameObjects.GameObject[] = [scene.add.circle(0, 0, r * 1.25, tint, 0.14)];
  if (scene.textures.exists('ui.glove_crest')) {
    parts.push(scene.add.image(0, 0, 'ui.glove_crest').setDisplaySize(r * 2, r * 2).setTint(tint));
  } else {
    const g = scene.add.graphics();
    g.lineStyle(Math.max(2, r * 0.1), tint, 0.95).strokeCircle(0, 0, r);
    g.lineStyle(Math.max(1.5, r * 0.07), tint, 0.85).strokeCircle(0, 0, r * 0.45);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      g.lineBetween(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, Math.cos(a + 0.5) * r * 0.86, Math.sin(a + 0.5) * r * 0.86);
    }
    parts.push(g);
  }
  return scene.add.container(x, y, parts);
}
