import * as Phaser from 'phaser';
import { playSfx, type SfxKey } from '../audio';
import { COLORS } from '../config';
import { addFrame } from './frame';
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
  /** 글자 왼쪽의 아이콘(icon.* 그림 키). 그림이 없으면 글자만 */
  icon?: string;
}

/** 틀 그림(U01)이 있을 때 상태별 빛깔: 곱하기 색조 + 안쪽 금빛 덧칠 */
const FRAME_TINT = { idle: 0xd2c8ba, lit: 0xffffff, major: 0xffe2a8, off: 0x6f6862 };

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
  const frame = addFrame(scene, 0, 0, width, height, 'button');
  const bg = scene.add.rectangle(0, 0, width, height, idle, frame ? 0 : 0.92).setInteractive({ useHandCursor: !opts.disabled });
  const items: Phaser.GameObjects.GameObject[] = [bg];
  let glow: Phaser.GameObjects.Rectangle | null = null;
  const inset = frame ? Math.max(6, frame.border) : 0;
  if (frame) {
    glow = scene.add.rectangle(0, 0, width - inset * 2, height - inset * 2, COLORS.accentHex, 0);
    items.push(frame.obj, glow);
  } else bg.setStrokeStyle(opts.major ? 3 : 2, stroke);
  const paint = (down: boolean) => {
    if (!frame || !glow) {
      bg.setFillStyle(down && !opts.disabled ? COLORS.panelLight : idle, down && !opts.disabled ? 1 : 0.92);
      return;
    }
    const lit = down || opts.highlight || opts.major;
    frame.obj.setTint(opts.disabled ? FRAME_TINT.off : opts.major ? FRAME_TINT.major : lit ? FRAME_TINT.lit : FRAME_TINT.idle);
    glow.setFillStyle(COLORS.accentHex, opts.disabled ? 0 : down ? 0.26 : opts.major ? 0.2 : opts.highlight ? 0.14 : 0);
  };
  paint(false);

  const color = opts.disabled ? COLORS.dim : opts.major ? COLORS.quote : COLORS.text;
  let left = -width / 2 + Math.max(22, inset + 10);
  const iconKey = opts.icon && scene.textures.exists(opts.icon) ? opts.icon : null;
  if (iconKey) {
    const size = Math.min(height - inset * 2 - 4, 46, width * 0.28);
    const icon = scene.add.image(left + size / 2, 0, iconKey).setDisplaySize(size, size);
    if (opts.disabled) icon.setTint(0x777777).setAlpha(0.7);
    items.push(icon);
    left += size + 8;
  }
  const right = width / 2 - Math.max(18, inset + 8);
  const textOpts = { size: opts.size ?? 'small', color, originY: 0.5, wrap: Math.max(40, right - left) } as const;
  if (opts.align === 'left') items.push(addText(scene, left, 0, label, textOpts));
  else if (iconKey) items.push(addText(scene, (left + right) / 2, 0, label, { ...textOpts, originX: 0.5, align: 'center' }));
  else items.push(addText(scene, 0, 0, label, { ...textOpts, wrap: width - 40, originX: 0.5, align: 'center' }));
  if (opts.right) {
    items.push(addText(scene, width / 2 - Math.max(16, inset + 6), 0, opts.right, { size: 'tiny', color: COLORS.dim, originX: 1, originY: 0.5 }));
  }

  let pressed = false;
  bg.on('pointerdown', () => {
    pressed = true;
    if (!opts.disabled) paint(true);
  });
  bg.on('pointerout', () => {
    pressed = false;
    paint(false);
  });
  bg.on('pointerup', () => {
    paint(false);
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
