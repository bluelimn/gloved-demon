import * as Phaser from 'phaser';
import { COLORS } from '../config';
import { FONT_FAMILY } from '../fonts';
import { currentZoom } from '../viewport';

export type TextSize = 'title' | 'heading' | 'body' | 'small' | 'tiny';

// 크기는 1280×768 설계 좌표 기준. 실제 화면에서는 확대 배율만큼 커지고, 글자는 그 해상도로 선명하게 그려진다.
export const SIZES: Record<TextSize, number> = { title: 64, heading: 34, body: 26, small: 20, tiny: 16 };

export interface TextOptions {
  size?: TextSize;
  /** 크기를 직접 정할 때(설정의 글자 크기 등) */
  px?: number;
  color?: string;
  bold?: boolean;
  shadow?: boolean;
  originX?: number;
  originY?: number;
  /** 줄바꿈 너비 */
  wrap?: number;
  lineSpacing?: number;
  align?: 'left' | 'center' | 'right';
}

export function textStyle(opts: TextOptions): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: FONT_FAMILY,
    fontSize: `${opts.px ?? SIZES[opts.size ?? 'body']}px`,
    fontStyle: opts.bold ? 'bold' : 'normal',
    color: opts.color ?? COLORS.text,
    align: opts.align ?? 'left',
  };
}

export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  opts: TextOptions = {},
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, textStyle(opts));
  t.setResolution(currentZoom());
  if (opts.shadow !== false) t.setShadow(1.5, 1.5, COLORS.shadow, 3, false, true);
  if (opts.wrap) t.setWordWrapWidth(opts.wrap, true);
  if (opts.lineSpacing !== undefined) t.setLineSpacing(opts.lineSpacing);
  t.setOrigin(opts.originX ?? 0, opts.originY ?? 0);
  return t;
}
