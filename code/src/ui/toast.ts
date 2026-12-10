import * as Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config';
import { addText } from './text';

/** 화면 위쪽 가운데에 잠깐 떴다 사라지는 알림 */
export function showToast(scene: Phaser.Scene, message: string, ms = 1600): void {
  const t = addText(scene, GAME_WIDTH / 2, 0, message, { size: 'small', color: COLORS.text, originX: 0.5, originY: 0.5 });
  const w = Math.ceil(t.width) + 48;
  const bg = scene.add.rectangle(0, 0, w, 48, COLORS.panel, 0.94).setStrokeStyle(1, COLORS.accentHex);
  t.setPosition(0, 0);
  const box = scene.add.container(GAME_WIDTH / 2, 96, [bg, t]).setDepth(5000).setAlpha(0);
  scene.tweens.add({ targets: box, alpha: 1, y: 104, duration: 160 });
  scene.time.delayedCall(ms, () =>
    scene.tweens.add({ targets: box, alpha: 0, duration: 260, onComplete: () => box.destroy() }),
  );
}

export function delay(scene: Phaser.Scene, ms: number): Promise<void> {
  return new Promise((resolve) => scene.time.delayedCall(ms, resolve));
}
