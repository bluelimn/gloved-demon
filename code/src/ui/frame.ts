import * as Phaser from 'phaser';
import { COLORS } from '../config';

/**
 * 늘려 쓰는 틀(화면 그림 U01, 설계서 8.5). 모서리 장식은 그대로 두고 변만 늘린다(NineSlice).
 * 그림이 없거나 WebGL 이 아니면(NineSlice 는 WebGL 전용) null — 부르는 쪽이 지금처럼 도형으로 그린다.
 */
export type FrameKind = 'dialog' | 'panel' | 'name' | 'button';

/** side = 왼쪽 · 오른쪽 장식 폭, cap = 위 · 아래 장식 높이(그림 픽셀). cap 이 없으면 가로로만 늘리는 3조각(높이는 배율로 맞춘다) */
const FRAMES: Record<FrameKind, { key: string; side: number; cap?: number; border: number }> = {
  dialog: { key: 'ui.frame_dialog', side: 92, cap: 92, border: 30 },
  panel: { key: 'ui.frame_panel', side: 92, cap: 92, border: 30 },
  name: { key: 'ui.frame_name', side: 74, border: 26 },
  button: { key: 'ui.frame_button', side: 68, border: 28 },
};

export function hasFrame(scene: Phaser.Scene, kind: FrameKind): boolean {
  return scene.renderer.type === Phaser.WEBGL && scene.textures.exists(FRAMES[kind].key);
}

export interface FrameOptions {
  /** 9조각 틀의 장식 배율(기본 0.5). 틀이 작으면 저절로 더 줄인다 */
  scale?: number;
  originX?: number;
  originY?: number;
}

export interface Frame {
  obj: Phaser.GameObjects.NineSlice;
  /** 화면에서 테두리 두께(글자 · 덧칠을 그 안쪽에 둘 때) */
  border: number;
  /** 너비를 바꾼다(이름표처럼 글자에 맞출 때) */
  setWidth(w: number): void;
}

export function addFrame(scene: Phaser.Scene, x: number, y: number, w: number, h: number, kind: FrameKind, opts: FrameOptions = {}): Frame | null {
  if (!hasFrame(scene, kind)) return null;
  const f = FRAMES[kind];
  const texH = scene.textures.get(f.key).getSourceImage().height;
  let obj: Phaser.GameObjects.NineSlice;
  let sx: number;
  let sy: number;
  if (f.cap === undefined) {
    sy = h / texH;
    obj = scene.add.nineslice(x, y, f.key, undefined, Math.max(w / sy, f.side * 2 + 2), texH, f.side, f.side);
    sx = w / obj.width;
  } else {
    const s = Math.min(opts.scale ?? 0.5, w / (f.side * 2 + 2), h / (f.cap * 2 + 2));
    obj = scene.add.nineslice(x, y, f.key, undefined, w / s, h / s, f.side, f.side, f.cap, f.cap);
    sx = sy = s;
  }
  obj.setScale(sx, sy).setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
  return {
    obj,
    border: f.border * sy,
    setWidth(nw: number) {
      obj.width = Math.max(nw / sy, f.side * 2 + 2);
      obj.setScale(f.cap === undefined ? nw / obj.width : sx, sy);
    },
  };
}

export interface PanelOptions {
  originX?: number;
  originY?: number;
  /** 틀 그림이 없을 때의 네모: 불투명도 · 테두리 색 · 두께 */
  alpha?: number;
  stroke?: number;
  strokeWidth?: number;
  /** 아래로 탭이 새지 않게 막는다 */
  interactive?: boolean;
  /** 틀 그림에 입힐 색조(승리 금빛 · 패배 붉은빛처럼 테두리 색이 뜻을 가질 때) */
  tint?: number;
  /** 모서리 장식 배율(기본 0.45). 글자가 모서리에 붙는 판은 더 작게 */
  scale?: number;
}

/** 정보판 · 메뉴 판(U01 정보판 틀). 틀 그림이 없으면 지금까지의 네모(판 색 + 테두리) */
export function addPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOptions = {}): Phaser.GameObjects.NineSlice | Phaser.GameObjects.Rectangle {
  const ox = opts.originX ?? 0.5;
  const oy = opts.originY ?? 0.5;
  const frame = addFrame(scene, x, y, w, h, 'panel', { scale: opts.scale ?? 0.45, originX: ox, originY: oy });
  if (frame && opts.tint !== undefined) frame.obj.setTint(opts.tint);
  const obj = frame
    ? frame.obj
    : scene.add
        .rectangle(x, y, w, h, COLORS.panel, opts.alpha ?? 0.96)
        .setOrigin(ox, oy)
        .setStrokeStyle(opts.strokeWidth ?? 2, opts.stroke ?? COLORS.accentHex);
  if (opts.interactive) obj.setInteractive();
  return obj;
}
