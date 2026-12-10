import * as Phaser from 'phaser';
import { playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { addButton } from '../ui/button';
import { addText } from '../ui/text';

/** 미니게임·디펜스전이 함께 쓰는 시작 안내판과 결과판 */
export function introPanel(scene: Phaser.Scene, title: string, how: string, onStart: () => void): Phaser.GameObjects.Container {
  const W = GAME_WIDTH;
  const H = GAME_HEIGHT;
  const root = scene.add.container(0, 0).setDepth(50);
  root.add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.62).setOrigin(0).setInteractive());
  root.add(scene.add.rectangle(W / 2, H / 2, 820, 380, COLORS.panel, 0.96).setStrokeStyle(2, COLORS.accentHex));
  root.add(addText(scene, W / 2, H / 2 - 150, title, { size: 'heading', bold: true, color: COLORS.accent, originX: 0.5 }));
  root.add(addText(scene, W / 2, H / 2 - 88, how, { size: 'small', color: COLORS.text, originX: 0.5, wrap: 720, align: 'center', lineSpacing: 8 }));
  root.add(
    addButton(scene, W / 2, H / 2 + 120, '시작', () => {
      root.destroy();
      onStart();
    }, { width: 260, height: 64, size: 'body', highlight: true }),
  );
  return root;
}

export function resultPanel(
  scene: Phaser.Scene,
  title: string,
  result: string,
  detail: string,
  buttons: Array<[string, () => void]>,
): Phaser.GameObjects.Container {
  const W = GAME_WIDTH;
  const H = GAME_HEIGHT;
  const root = scene.add.container(0, 0).setDepth(60).setAlpha(0);
  root.add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.7).setOrigin(0).setInteractive());
  root.add(scene.add.rectangle(W / 2, H / 2, 760, 400, COLORS.panel, 0.97).setStrokeStyle(3, COLORS.majorHex));
  root.add(addText(scene, W / 2, H / 2 - 160, title, { size: 'small', color: COLORS.accent, bold: true, originX: 0.5 }));
  root.add(addText(scene, W / 2, H / 2 - 110, result, { size: 'heading', bold: true, color: COLORS.quote, originX: 0.5 }));
  root.add(addText(scene, W / 2, H / 2 - 40, detail, { size: 'small', color: COLORS.silver, originX: 0.5, wrap: 660, align: 'center', lineSpacing: 6 }));
  buttons.forEach(([label, tap], i) => {
    const x = W / 2 + (i - (buttons.length - 1) / 2) * 250;
    root.add(addButton(scene, x, H / 2 + 130, label, tap, { width: 230, height: 62, highlight: i === 0 }));
  });
  playSfx('win');
  scene.tweens.add({ targets: root, alpha: 1, duration: 350 });
  return root;
}
