import * as Phaser from 'phaser';
import { COLORS } from '../config';

/**
 * 손가락으로 끌어 올리고 내리는 칸(흐름도처럼 화면을 넘는 목록).
 * 내용은 content 컨테이너에 설계 좌표 그대로 넣고, 칸이 content 를 위아래로 옮긴다.
 * Phaser 4 의 WebGL 에서는 모양 마스크가 듣지 않는다 — 칸 바깥으로 넘친 부분은 장면이 칸 위아래를 같은 바탕으로 덮어 가린다.
 */
export interface ScrollArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 이만큼 움직이면 탭이 아니라 끌기 */
const DRAG_START = 10;

export class ScrollPane {
  readonly content: Phaser.GameObjects.Container;
  /** 손을 뗀 뒤 미끄러지는 속도(초당, 설계 좌표) */
  velocity = 0;
  private offset = 0;
  private total = 0;
  private readonly track: Phaser.GameObjects.Rectangle;
  private readonly thumb: Phaser.GameObjects.Rectangle;

  constructor(
    scene: Phaser.Scene,
    readonly area: ScrollArea,
    depth = 0,
  ) {
    this.content = scene.add.container(0, 0).setDepth(depth);
    const bx = area.x + area.w - 4;
    this.track = scene.add.rectangle(bx, area.y, 4, area.h, 0x000000, 0.4).setOrigin(0.5, 0).setDepth(depth + 1).setVisible(false);
    this.thumb = scene.add.rectangle(bx, area.y, 4, 40, COLORS.accentHex, 0.85).setOrigin(0.5, 0).setDepth(depth + 1).setVisible(false);
  }

  get scrollY(): number {
    return this.offset;
  }

  get max(): number {
    return Math.max(0, this.total - this.area.h);
  }

  /** 내용의 높이(칸 위 끝부터 잰 것) */
  setContentHeight(h: number): void {
    this.total = h;
    this.scrollTo(this.offset);
  }

  scrollTo(v: number): void {
    this.offset = Phaser.Math.Clamp(v, 0, this.max);
    this.content.y = -this.offset;
    const show = this.max > 0;
    this.track.setVisible(show);
    this.thumb.setVisible(show);
    if (!show) return;
    const th = Math.max(36, (this.area.h * this.area.h) / this.total);
    this.thumb.setSize(4, th);
    this.thumb.y = this.area.y + (this.area.h - th) * (this.offset / this.max);
  }

  scrollBy(d: number): void {
    this.scrollTo(this.offset + d);
  }

  /** 설계 좌표 y(스크롤 전)가 칸 가운데 오게 */
  centerOn(y: number): void {
    this.scrollTo(y - this.area.y - this.area.h / 2);
  }

  contains(x: number, y: number): boolean {
    const a = this.area;
    return x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h;
  }
}

/**
 * 여러 칸의 끌기(손을 떼면 조금 미끄러짐) · 마우스 휠을 맡는다.
 * dragged() = 이번 누름이 끌기였나. 버튼은 손을 뗄 때 눌리므로, 끌다가 버튼 위에서 손을 뗀 것을 탭으로 치지 않는 데 쓴다.
 */
export function installScroll(scene: Phaser.Scene, panes: ScrollPane[]): { dragged: () => boolean } {
  let active: ScrollPane | null = null;
  let dragging = false;
  let moved = false;
  let startY = 0;
  let startOffset = 0;
  let lastY = 0;
  let lastT = 0;
  const world = (p: Phaser.Input.Pointer) => scene.cameras.main.getWorldPoint(p.x, p.y);
  const paneAt = (x: number, y: number) => panes.find((s) => s.contains(x, y)) ?? null;

  const onDown = (p: Phaser.Input.Pointer) => {
    const w = world(p);
    moved = false;
    dragging = false;
    for (const s of panes) s.velocity = 0;
    active = paneAt(w.x, w.y);
    if (!active) return;
    startY = lastY = w.y;
    startOffset = active.scrollY;
    lastT = scene.time.now;
  };
  const onMove = (p: Phaser.Input.Pointer) => {
    if (!active || !p.isDown) return;
    const w = world(p);
    if (!dragging && Math.abs(w.y - startY) > DRAG_START) {
      dragging = true;
      moved = true;
    }
    if (!dragging) return;
    active.scrollTo(startOffset - (w.y - startY));
    const now = scene.time.now;
    active.velocity = (-(w.y - lastY) / Math.max(1, now - lastT)) * 1000;
    lastY = w.y;
    lastT = now;
  };
  const onUp = () => {
    // 멈췄다가 뗐으면 미끄러지지 않는다
    if (active && dragging && scene.time.now - lastT > 90) active.velocity = 0;
    active = null;
    dragging = false;
  };
  const onWheel = (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
    const w = world(p);
    paneAt(w.x, w.y)?.scrollBy(dy * 0.6);
  };
  const onUpdate = (_t: number, delta: number) => {
    for (const s of panes) {
      if ((s === active && dragging) || s.velocity === 0) continue;
      const before = s.scrollY;
      s.scrollBy((s.velocity * delta) / 1000);
      s.velocity *= Math.pow(0.05, delta / 1000);
      if (Math.abs(s.velocity) < 30 || s.scrollY === before) s.velocity = 0;
    }
  };

  scene.input.on(Phaser.Input.Events.POINTER_DOWN, onDown);
  scene.input.on(Phaser.Input.Events.POINTER_MOVE, onMove);
  scene.input.on(Phaser.Input.Events.POINTER_UP, onUp);
  scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, onUp);
  scene.input.on(Phaser.Input.Events.POINTER_WHEEL, onWheel);
  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.input.off(Phaser.Input.Events.POINTER_DOWN, onDown);
    scene.input.off(Phaser.Input.Events.POINTER_MOVE, onMove);
    scene.input.off(Phaser.Input.Events.POINTER_UP, onUp);
    scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, onUp);
    scene.input.off(Phaser.Input.Events.POINTER_WHEEL, onWheel);
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
  });
  return { dragged: () => moved };
}
