import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { recordMinigame } from '../game/bookshelf';
import { CART, CartGame, PILES, type PartKind, type Piece, type SeamKind } from '../minigame/cart';
import { fxOn, getOptions } from '../options';
import { MINIGAMES } from '../story/routes';
import { announceAchievements } from '../ui/achievementToast';
import { addButton } from '../ui/button';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { floatNote, introPanel, resultPanel, retryPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const DEF = MINIGAMES.MG06;
const PILE = { w: 300, h: 250, x: [40, 360], y: [128, 398] };
/** 빈 수레의 자리(PILES 차례: 바퀴 둘 · 축 · 짐칸 · 이음쇠 둘) */
const SLOT_AT: Array<{ x: number; y: number; w: number; h: number }> = [
  { x: 830, y: 470, w: 124, h: 124 },
  { x: 1090, y: 470, w: 124, h: 124 },
  { x: 960, y: 470, w: 250, h: 40 },
  { x: 960, y: 340, w: 360, h: 120 },
  { x: 790, y: 276, w: 56, h: 56 },
  { x: 1130, y: 276, w: 56, h: 56 },
];
const GAUGE = { x: 720, y: 640, w: 470, h: 40 };
/** 짧게 누르기와 길게 누르기를 가르는 시간(초) */
const HOLD = 0.22;
/** 놓은 조각을 빼낼 때 누르고 있는 시간(초) */
const PULL = 0.6;

const SEAM_WORD: Record<SeamKind, [string, string]> = {
  fast: ['여몄다', COLORS.good],
  loose: ['헐겁다 — 다시', COLORS.silver],
  over: ['너무 세게 — 금이 갔다!', COLORS.bad],
};

interface Launch {
  from?: SubFrom;
  extra?: Record<string, number>;
  losses?: number;
}

/** MG06 「수레 맞추기」 화면(minigame/cart.ts) */
export class CartScene extends Phaser.Scene {
  private g!: CartGame;
  private launch: Launch = {};
  private running = false;
  private layer!: Phaser.GameObjects.Container;
  private cartLayer!: Phaser.GameObjects.Container;
  private ring!: Phaser.GameObjects.Graphics;
  private needle!: Phaser.GameObjects.Triangle;
  private gauge!: Phaser.GameObjects.Container;
  private clock!: Phaser.GameObjects.Text;
  private clockBar!: Phaser.GameObjects.Rectangle;
  private cartBox!: Phaser.GameObjects.Container;
  /** 누르고 있는 것: 더미의 조각 · 수레의 자리 */
  private pressed: { piece?: number; slot?: number; t: number } | null = null;

  constructor() {
    super('Cart');
  }

  create(data: Launch): void {
    fitCamera(this);
    this.launch = { from: data?.from ?? 'story', extra: data?.extra, losses: data?.losses ?? 0 };
    this.running = false;
    this.pressed = null;
    // 이야기 밖(연습 · 다시 해 보기)에서는 브란트의 바퀴만 안다 — 이야기에서는 노인의 이름을 늘 묻는다
    const ask = (data?.extra?.ask ?? 0) | 1;
    this.g = new CartGame(getOptions().difficulty, ask);
    this.cameras.main.setBackgroundColor('#000000');
    void loadAssets(this, ['bg.cart_road', 'prop.wheel', 'prop.plank']).then(() => this.build());
  }

  private build(): void {
    const back = this.textures.exists('bg.cart_road') ? 'bg.cart_road' : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.66).setOrigin(0);
    addText(this, 40, 22, `미니게임 「${DEF.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    addText(this, 40, 72, '성한 조각과 금 간 조각은 겉으로 똑같다. 두드려 보면 소리가 다르다.', { size: 'small', color: COLORS.silver });
    this.add.rectangle(820, 44, 420, 10, 0x1a2430).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border);
    this.clockBar = this.add.rectangle(820, 44, 420, 6, COLORS.accentHex).setOrigin(0, 0.5);
    this.clock = addText(this, 1240, 60, '', { size: 'tiny', color: COLORS.silver, originX: 1 });

    PILES.forEach((p, i) => {
      const x = PILE.x[i % 2];
      const y = PILE.y[Math.floor(i / 2)];
      this.add.rectangle(x, y, PILE.w, PILE.h, 0x1d1813, 0.9).setOrigin(0).setStrokeStyle(2, COLORS.border);
      addText(this, x + 14, y + 10, `${p.giver} — ${p.part}`, { size: 'small', bold: true, color: COLORS.text });
      addText(this, x + 14, y + 38, (this.g.pieces.find((q) => q.kind === p.kind)?.known ?? false) ? '이름을 물었더니, 성한 것을 일러 주었다' : `수레에 ${p.need}개 · 길게 눌러 두드려 본다`, {
        size: 'tiny',
        color: COLORS.dim,
      });
    });

    // 빈 수레: 짐칸 · 축 · 바퀴 · 이음쇠 자리
    this.cartBox = this.add.container(0, 0);
    const frame = this.add.graphics();
    frame.lineStyle(2, 0x8a7a62, 0.5);
    frame.strokeRect(780, 280, 360, 120);
    frame.lineBetween(835, 470, 1085, 470);
    frame.strokeCircle(830, 470, 62).strokeCircle(1090, 470, 62);
    this.cartBox.add(frame);
    addText(this, 960, 160, '빈 수레', { size: 'small', bold: true, color: COLORS.silver, originX: 0.5 });
    this.layer = this.add.container(0, 0);
    this.cartLayer = this.add.container(0, 0);
    this.ring = this.add.graphics().setDepth(5);

    // 이음매 눈금
    const g0 = this.g.green[0];
    const g1 = this.g.green[1];
    const zone = (a: number, b: number, color: number) => this.add.rectangle(GAUGE.x + a * GAUGE.w, 0, (b - a) * GAUGE.w, GAUGE.h, color).setOrigin(0, 0.5);
    this.needle = this.add.triangle(GAUGE.x, -GAUGE.h / 2 - 2, 0, 0, 22, 0, 11, 18, 0xffffff).setOrigin(0.5, 1);
    this.gauge = this.add.container(0, GAUGE.y, [
      zone(0, 1, 0x2a241e),
      zone(g0, g1, 0x5f9a4e),
      zone(CART.over, 1, 0x9a3f2e),
      this.add.rectangle(GAUGE.x, 0, GAUGE.w, GAUGE.h).setOrigin(0, 0.5).setStrokeStyle(2, COLORS.border),
      addText(this, GAUGE.x, -GAUGE.h / 2 - 46, '이음매를 여미는 힘 — 초록 칸에서 탭', { size: 'tiny', color: COLORS.good }),
      addText(this, GAUGE.x + GAUGE.w, GAUGE.h / 2 + 6, '너무 세게', { size: 'tiny', color: COLORS.bad, originX: 1 }),
      this.needle,
      addButton(this, GAUGE.x + GAUGE.w / 2, GAUGE.h / 2 + 48, '도로 빼기', () => this.cancelSeam(), { width: 150, height: 44, size: 'tiny', sfx: 'ui.back' }),
    ]);
    this.gauge.setVisible(false);
    addText(this, W / 2, H - 26, '짧게 누르면 수레에 놓는다 · 길게 누르면 두드려 본다 · 놓은 조각을 길게 누르면 빼낸다', { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 });
    this.refresh();

    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!this.running || this.g.seam === null) return;
      if (over.some((o) => this.gauge.list.includes(o.parentContainer ?? o))) return;
      this.fasten();
    });
    this.input.on('pointerup', () => this.release());
    this.input.on('pointerupoutside', () => this.release());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown');
      this.input.off('pointerup');
      this.input.off('pointerupoutside');
    });
    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('jig');
    introPanel(
      this,
      `「${DEF.name}」`,
      `부서진 수레 넷에서 성한 조각을 골라, 빈 수레에 바퀴 둘 · 축 · 짐칸 · 이음쇠 둘을 맞춰요.\n` +
        `금 간 조각은 겉으로 똑같아요. 길게 누르면 장갑으로 두드려 봐요(시간이 들어요).\n` +
        `짧게 누르면 수레에 놓고, 눈금이 초록 칸일 때 탭해 이음매를 여며요. 너무 세면 금이 가요.\n` +
        `${Math.round(this.g.limit)}초 안에 다 맞춰야 해요. 금 간 조각이 적을수록 좋아요.`,
      () => (this.running = true),
    );
  }

  private pieceAt(p: Piece): { x: number; y: number } {
    const i = PILES.findIndex((q) => q.kind === p.kind);
    const n = this.g.pieces.filter((q) => q.kind === p.kind).indexOf(p);
    return { x: PILE.x[i % 2] + 58 + (n % 3) * 92, y: PILE.y[Math.floor(i / 2)] + 102 + Math.floor(n / 3) * 84 };
  }

  /** 조각 그림(크기 w × h). 금 간 것을 알면 붉은 금, 성한 것을 알면 초록 테 */
  private drawPiece(kind: PartKind, w: number, h: number, piece: Piece | null): Phaser.GameObjects.Container {
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (kind === 'wheel' && this.textures.exists('prop.wheel')) parts.push(this.add.image(0, 0, 'prop.wheel').setDisplaySize(w, h));
    else if (kind === 'bed' && this.textures.exists('prop.plank')) parts.push(this.add.image(0, 0, 'prop.plank').setDisplaySize(w, h));
    else {
      const gfx = this.add.graphics();
      if (kind === 'axle') {
        gfx.fillStyle(0x7a5a3a, 1).fillRoundedRect(-w / 2, -h / 4, w, h / 2, 6);
        gfx.fillStyle(0x4a4a4a, 1).fillRect(-w / 2, -h / 4, 10, h / 2).fillRect(w / 2 - 10, -h / 4, 10, h / 2);
      } else if (kind === 'fitting') {
        gfx.fillStyle(0x5a5a5e, 1).fillRect(-w / 2 + 4, -h / 2 + 4, w * 0.32, h - 8).fillRect(-w / 2 + 4, h / 2 - 4 - h * 0.32, w - 8, h * 0.32);
        gfx.fillStyle(0x9a9aa0, 1).fillCircle(-w / 2 + 4 + w * 0.16, -h / 4, Math.max(2, w * 0.06)).fillCircle(w / 4, h / 2 - 4 - h * 0.16, Math.max(2, w * 0.06));
      } else {
        gfx.fillStyle(0x6a5038, 1).fillRect(-w / 2, -h / 2, w, h);
        if (kind === 'wheel') gfx.fillStyle(0x6a5038, 1).fillCircle(0, 0, w / 2);
      }
      parts.push(gfx);
    }
    if (piece?.known) {
      const mark = this.add.graphics();
      if (piece.cracked) {
        mark.lineStyle(4, 0xe8463a, 1);
        mark.beginPath();
        mark.moveTo(-w * 0.3, -h * 0.35);
        mark.lineTo(-w * 0.05, -h * 0.05);
        mark.lineTo(-w * 0.2, h * 0.1);
        mark.lineTo(w * 0.15, h * 0.38);
        mark.strokePath();
      } else mark.lineStyle(3, 0x9fd68a, 0.9).strokeRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 8);
      parts.push(mark);
    }
    return this.add.container(0, 0, parts);
  }

  /** 더미와 수레를 지금 상태대로 다시 그린다 */
  private refresh(): void {
    this.layer.removeAll(true);
    this.cartLayer.removeAll(true);
    for (const p of this.g.pieces) {
      if (p.where !== 'pile') continue;
      const { x, y } = this.pieceAt(p);
      const c = this.drawPiece(p.kind, p.kind === 'axle' ? 72 : 58, 58, p).setPosition(x, y);
      const hit = this.add.rectangle(x, y, 84, 78, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => this.pressPiece(p.id));
      this.layer.add([c, hit]);
      if (p.known) this.layer.add(addText(this, x, y + 32, p.cracked ? '금 갔다' : '성하다', { size: 'tiny', bold: true, color: p.cracked ? COLORS.bad : COLORS.good, originX: 0.5 }));
    }
    this.g.slots.forEach((s, i) => {
      const at = SLOT_AT[i];
      if (s.piece === null) {
        const empty = this.add.rectangle(at.x, at.y, at.w, at.h).setStrokeStyle(2, i === this.g.seam ? COLORS.majorHex : 0x8a7a62, 0.6);
        this.cartLayer.add(empty);
        return;
      }
      const p = this.g.pieces[s.piece];
      const c = this.drawPiece(p.kind, at.w, at.h, p.known && p.cracked ? p : null).setPosition(at.x, at.y);
      this.cartLayer.add(c);
      if (s.fastened) this.cartLayer.add(this.add.circle(at.x + at.w / 2 - 8, at.y - at.h / 2 + 8, 6, 0xd9a85b).setStrokeStyle(1, 0x000000));
      else this.cartLayer.add(this.add.rectangle(at.x, at.y, at.w + 10, at.h + 10).setStrokeStyle(3, COLORS.majorHex));
      const hit = this.add.rectangle(at.x, at.y, Math.max(at.w, 70), Math.max(at.h, 70), 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => this.pressSlot(i));
      this.cartLayer.add(hit);
    });
    this.gauge.setVisible(this.g.seam !== null);
  }

  private pressPiece(id: number): void {
    if (!this.running || this.g.seam !== null) return;
    this.pressed = { piece: id, t: 0 };
  }

  private pressSlot(i: number): void {
    if (!this.running || this.g.seam !== null) return;
    this.pressed = { slot: i, t: 0 };
  }

  /** 손을 뗐다: 짧게 눌렀으면 놓기, 두드리던 중이면 그만 */
  private release(): void {
    const pr = this.pressed;
    this.pressed = null;
    this.ring.clear();
    if (!this.running || !pr) return;
    if (this.g.tapping) {
      this.g.stopTap();
      return;
    }
    if (pr.piece !== undefined && pr.t < HOLD) this.place(pr.piece);
  }

  private place(id: number): void {
    const p = this.g.pieces[id];
    const slot = this.g.place(id);
    if (slot === null) {
      if (this.g.freeSlot(p.kind) < 0) this.float(this.pieceAt(p).x, this.pieceAt(p).y - 40, '그 자리는 이미 찼다', COLORS.silver);
      return;
    }
    playSfx('pickup');
    this.refresh();
  }

  private fasten(): void {
    const slot = this.g.seam;
    const k = this.g.fasten();
    if (!k || slot === null) return;
    const [word, color] = SEAM_WORD[k];
    this.float(this.needle.x, GAUGE.y - 50, word, color);
    if (k === 'loose') playSfx('ui.back');
    else {
      playSfx('glove');
      playSfx(k === 'over' ? 'crit' : 'thud', { volume: 0.6 });
      if (k === 'over' && fxOn()) this.cameras.main.shake(140, 0.005);
      this.refresh();
      if (this.g.finished) this.end();
    }
  }

  private cancelSeam(): void {
    if (!this.running || this.g.seam === null) return;
    if (this.g.remove(this.g.seam)) {
      playSfx('ui.back');
      this.refresh();
    }
  }

  private float(x: number, y: number, text: string, color: string): void {
    floatNote(this, x, y, text, color, 900);
  }

  update(_t: number, delta: number): void {
    if (!this.running || !this.needle) return;
    const dt = delta / 1000;
    const pr = this.pressed;
    if (pr) {
      pr.t += dt;
      if (pr.piece !== undefined && pr.t >= HOLD && !this.g.tapping && !this.g.pieces[pr.piece].known) this.g.startTap(pr.piece);
      if (pr.slot !== undefined && pr.t >= PULL) {
        this.pressed = null;
        if (this.g.remove(pr.slot)) {
          playSfx('whoosh');
          this.float(SLOT_AT[pr.slot].x, SLOT_AT[pr.slot].y - 70, '빼냈다', COLORS.silver);
          this.refresh();
        }
      }
    }
    const known = this.g.advance(dt);
    this.ring.clear();
    if (this.g.tapping) {
      const at = this.pieceAt(this.g.pieces[this.g.tapping.id]);
      const k = this.g.tapping.t / this.g.inspectTime;
      this.ring.lineStyle(5, COLORS.accentHex, 1).beginPath().arc(at.x, at.y, 40, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2).strokePath();
      // 두드리는 손
      if (fxOn() && Math.floor(this.g.tapping.t * 6) !== Math.floor((this.g.tapping.t - dt) * 6)) playSfx('ui.tap', { volume: 0.35, pitch: 0.8 });
    } else if (pr?.slot !== undefined && pr.t > 0.15) {
      const at = SLOT_AT[pr.slot];
      this.ring.lineStyle(5, 0xe8826f, 1).beginPath().arc(at.x, at.y, Math.max(at.w, at.h) / 2 + 10, -Math.PI / 2, -Math.PI / 2 + (pr.t / PULL) * Math.PI * 2).strokePath();
    }
    if (known) {
      this.pressed = null;
      const at = this.pieceAt(known);
      playSfx(known.cracked ? 'thud' : 'carve', { pitch: known.cracked ? 0.7 : 1.4 });
      this.float(at.x, at.y - 46, known.cracked ? '둔한 소리 — 금 갔다' : '맑은 소리 — 성하다', known.cracked ? COLORS.bad : COLORS.good);
      this.refresh();
    }
    this.needle.x = GAUGE.x + this.g.needle * GAUGE.w;
    const k = this.g.left / this.g.limit;
    this.clockBar.setSize(420 * k, 6).setFillStyle(k < 0.25 ? 0xe8664a : COLORS.accentHex);
    this.clock.setText(`${Math.ceil(this.g.left)}초`);
    if (this.g.failed) {
      this.running = false;
      this.ring.clear();
      this.time.delayedCall(300, () => this.lost());
    }
  }

  private end(): void {
    this.running = false;
    this.gauge.setVisible(false);
    // 굴려 본다: 금 간 조각이 드러난다
    this.time.delayedCall(400, () => {
      playSfx('step');
      this.tweens.add({ targets: [this.cartBox, this.cartLayer], x: 30, duration: 600, yoyo: true, ease: 'Sine.easeInOut' });
      this.g.slots.forEach((s, i) => {
        if (s.piece === null || !this.g.pieces[s.piece].cracked) return;
        const at = SLOT_AT[i];
        const mark = this.add.rectangle(at.x, at.y, at.w + 12, at.h + 12, 0xe8463a, 0.35).setStrokeStyle(3, 0xe8463a).setDepth(6);
        this.tweens.add({ targets: mark, alpha: 0.1, duration: 300, yoyo: true, repeat: 2 });
      });
      if (this.g.crackedIn > 0) this.time.delayedCall(500, () => playSfx('warn'));
      this.time.delayedCall(1500, () => this.finish());
    });
  }

  private finish(): void {
    const r = this.g.result;
    recordMinigame('MG06', r);
    announceAchievements(this);
    const tapped = this.g.pieces.filter((p) => p.known).length;
    const over = this.g.seams.filter((s) => s === 'over').length;
    resultPanel(this, `「${DEF.name}」 끝`, DEF.results[r], `금 간 조각 ${this.g.crackedIn} · 알아본 조각 ${tapped} · 너무 세게 ${over} · 남은 시간 ${Math.ceil(this.g.left)}초`, [
      ['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r })],
    ]);
  }

  private lost(): void {
    const losses = (this.launch.losses ?? 0) + 1;
    const fastened = this.g.slots.filter((s) => s.fastened).length;
    retryPanel(this, {
      title: '해가 기울었다',
      body: `${fastened} / ${this.g.slots.length}자리를 여몄을 때, 행렬이 다시 떠날 채비를 했다.\n두드려 보는 데 너무 오래 머물지 않았나 — 이름을 물은 무리의 조각은 이미 안다.`,
      stroke: 0x9a7a3e,
      tint: 0xf0d0a0,
      color: COLORS.accent,
      from: this.launch.from,
      losses,
      restart: () => this.scene.restart({ ...this.launch, losses }),
    });
  }
}
