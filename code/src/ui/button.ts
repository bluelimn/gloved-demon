import * as Phaser from 'phaser';
import { playSfx, type SfxKey } from '../audio';
import { COLORS } from '../config';
import { addText, type TextSize } from './text';

export interface ButtonOptions {
  width?: number;
  height?: number;
  size?: TextSize;
  align?: 'center' | 'left';
  disabled?: boolean;
  /** 비활성 버튼을 눌렀을 때(이유를 알려 줄 때) */
  onDisabledTap?: () => void;
  /** 눈에 띄게(첫 메뉴 등) */
  highlight?: boolean;
  /** 큰 선택: 금빛 굵은 테두리 */
  major?: boolean;
  /** 누를 때 소리(기본 ui.tap) */
  sfx?: SfxKey | null;
  /** 오른쪽 끝의 작은 글자 */
  right?: string;
}

/** 터치·마우스 공용 버튼. 누르는 동안 색이 바뀌고, 손을 뗄 때 실행된다. (x, y)는 버튼 가운데. */
export function addButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onTap: () => void,
  opts: ButtonOptions = {},
): Phaser.GameObjects.Container {
  const width = opts.width ?? 220;
  const height = opts.height ?? 56;
  const idle = opts.disabled ? COLORS.disabled : opts.highlight ? COLORS.panelLight : COLORS.panel;
  const stroke = opts.disabled ? COLORS.border : opts.major ? COLORS.majorHex : opts.highlight ? COLORS.accentHex : COLORS.border;
  const bg = scene.add
    .rectangle(0, 0, width, height, idle, 0.92)
    .setStrokeStyle(opts.major ? 3 : 2, stroke)
    .setInteractive({ useHandCursor: !opts.disabled });
  const color = opts.disabled ? COLORS.dim : opts.major ? COLORS.quote : COLORS.text;
  const items: Phaser.GameObjects.GameObject[] = [bg];
  const textOpts = { size: opts.size ?? 'small', color, originY: 0.5, wrap: width - 40 } as const;
  if (opts.align === 'left') items.push(addText(scene, -width / 2 + 22, 0, label, textOpts));
  else items.push(addText(scene, 0, 0, label, { ...textOpts, originX: 0.5, align: 'center' }));
  if (opts.right) {
    items.push(addText(scene, width / 2 - 16, 0, opts.right, { size: 'tiny', color: COLORS.dim, originX: 1, originY: 0.5 }));
  }

  let pressed = false;
  bg.on('pointerdown', () => {
    pressed = true;
    if (!opts.disabled) bg.setFillStyle(COLORS.panelLight, 1);
  });
  bg.on('pointerout', () => {
    pressed = false;
    bg.setFillStyle(idle, 0.92);
  });
  bg.on('pointerup', () => {
    bg.setFillStyle(idle, 0.92);
    if (pressed) {
      if (opts.disabled) opts.onDisabledTap?.();
      else {
        if (opts.sfx !== null) playSfx(opts.sfx ?? 'ui.tap');
        onTap();
      }
    }
    pressed = false;
  });

  return scene.add.container(Math.round(x), Math.round(y), items);
}
