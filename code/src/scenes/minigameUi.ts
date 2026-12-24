import * as Phaser from 'phaser';
import { playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { getOptions, setOptions } from '../options';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { addText } from '../ui/text';
import { offStory, quitSub, type SubFrom } from './sub';

/** 미니게임·디펜스전이 함께 쓰는 시작 안내판과 결과판 */
export function introPanel(scene: Phaser.Scene, title: string, how: string, onStart: () => void): Phaser.GameObjects.Container {
  const W = GAME_WIDTH;
  const H = GAME_HEIGHT;
  const root = scene.add.container(0, 0).setDepth(50);
  root.add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.62).setOrigin(0).setInteractive());
  root.add(addPanel(scene, W / 2, H / 2, 820, 380));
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
  root.add(addPanel(scene, W / 2, H / 2, 760, 400, { alpha: 0.97, stroke: COLORS.majorHex, strokeWidth: 3, tint: 0xffe2a8 }));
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

/**
 * 실패했을 때: 처음부터 다시(두 번 지면 「이야기」 난이도를 권한다). 이야기 밖에서 열었으면 「그만두기」도.
 * restart 는 지는 횟수를 하나 올려 장면을 다시 연다.
 */
export function retryPanel(
  scene: Phaser.Scene,
  opts: { title: string; body: string; stroke: number; tint: number; color: string; from: SubFrom | undefined; losses: number; restart: () => void; again?: string },
): Phaser.GameObjects.Container {
  const W = GAME_WIDTH;
  const H = GAME_HEIGHT;
  playSfx('lose');
  const root = scene.add.container(0, 0).setDepth(60);
  root.add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive());
  root.add(addPanel(scene, W / 2, H / 2, 760, 360, { alpha: 0.97, stroke: opts.stroke, strokeWidth: 3, tint: opts.tint }));
  root.add(addText(scene, W / 2, H / 2 - 130, opts.title, { size: 'heading', bold: true, color: opts.color, originX: 0.5 }));
  root.add(addText(scene, W / 2, H / 2 - 64, opts.body, { size: 'small', color: COLORS.silver, originX: 0.5, align: 'center', wrap: 660, lineSpacing: 8 }));
  const buttons: Array<[string, () => void]> = [[opts.again ?? '다시', opts.restart]];
  if (opts.losses >= 2 && getOptions().difficulty !== 'story')
    buttons.push([
      '「이야기」 난이도로 다시',
      () => {
        setOptions({ difficulty: 'story' });
        opts.restart();
      },
    ]);
  if (offStory(opts.from)) buttons.push(['그만두기', () => quitSub(scene, opts.from)]);
  buttons.forEach(([label, tap], i) => {
    const x = W / 2 + (i - (buttons.length - 1) / 2) * 250;
    root.add(addButton(scene, x, H / 2 + 100, label, tap, { width: 230, height: 60, highlight: i === 0 }));
  });
  return root;
}

/** 잠깐 떴다 사라지는 한 줄(어두운 판 위 글자 — 밝은 바탕 위에서도 읽힌다). x 는 화면 안으로 당긴다 */
export function floatNote(scene: Phaser.Scene, x: number, y: number, text: string, color: string, ms = 1000): Phaser.GameObjects.Container {
  const t = addText(scene, 0, 0, text, { size: 'small', bold: true, color, originX: 0.5, originY: 0.5 });
  const bg = scene.add.rectangle(0, 0, t.width + 20, t.height + 8, 0x140f0b, 0.88).setStrokeStyle(1, 0x6e5c44);
  const half = bg.width / 2 + 8;
  const box = scene.add.container(Phaser.Math.Clamp(x, half, GAME_WIDTH - half), y, [bg, t]).setDepth(20);
  scene.tweens.add({ targets: box, y: y - 24, alpha: 0, delay: Math.max(0, ms - 450), duration: 450, onComplete: () => box.destroy() });
  return box;
}
