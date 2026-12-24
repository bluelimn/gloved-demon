import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { recordMinigame } from '../game/bookshelf';
import { LEDGER, LEDGER_BOOKS, LedgerGame } from '../minigame/ledger';
import { fxOn, getOptions } from '../options';
import type { RouteId } from '../story/routes';
import { MINIGAMES } from '../story/routes';
import { announceAchievements } from '../ui/achievementToast';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { floatNote, introPanel, resultPanel, retryPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const DEF = MINIGAMES.MG08;
const PAGE = { x: 150, y: 96, w: 980 };
const ROW = { top: PAGE.y + 132, h: 46 };
const INK = '#2a1d12';
const INK_DIM = '#5a4632';
/** 짧게 누르기와 문지르기를 가르는 시간(초) */
const HOLD = 0.18;

interface Launch {
  from?: SubFrom;
  route?: RouteId;
  extra?: Record<string, number>;
  losses?: number;
}

/** MG08 「장부 읽기」 화면(minigame/ledger.ts): 줄을 짚고, 번진 칸은 길게 눌러 문지른다 */
export class LedgerScene extends Phaser.Scene {
  private g!: LedgerGame;
  private launch: Launch = {};
  private running = false;
  private cellText = new Map<string, Phaser.GameObjects.Text>();
  private smudge = new Map<string, Phaser.GameObjects.Container>();
  private ring!: Phaser.GameObjects.Graphics;
  private marks!: Phaser.GameObjects.Graphics;
  private blots: Phaser.GameObjects.Arc[] = [];
  private clock!: Phaser.GameObjects.Text;
  private clockBar!: Phaser.GameObjects.Rectangle;
  private pressed: { line: number; col: number; t: number; rubbed: boolean } | null = null;
  private colX: number[] = [];

  constructor() {
    super('Ledger');
  }

  create(data: Launch): void {
    fitCamera(this);
    this.launch = { from: data?.from ?? 'story', route: data?.route, extra: data?.extra, losses: data?.losses ?? 0 };
    this.running = false;
    this.pressed = null;
    this.cellText = new Map();
    this.smudge = new Map();
    this.blots = [];
    const hero = (data?.extra?.book ?? (data?.route === 'hero' ? 1 : 0)) === 1;
    this.g = new LedgerGame(hero ? 'clerk' : 'revnen', getOptions().difficulty);
    this.cameras.main.setBackgroundColor('#0b0907');
    void loadAssets(this, ['ui.parchment']).then(() => this.build());
  }

  private build(): void {
    const book = this.g.book;
    addText(this, 40, 14, `미니게임 「${DEF.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    this.add.rectangle(560, 36, 360, 10, 0x1a2430).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border);
    this.clockBar = this.add.rectangle(560, 36, 360, 6, COLORS.accentHex).setOrigin(0, 0.5);
    this.clock = addText(this, 930, 36, '', { size: 'tiny', color: COLORS.silver, originY: 0.5 });
    addText(this, W - 160, 36, '잘못 짚음', { size: 'tiny', color: COLORS.silver, originX: 1, originY: 0.5 });
    for (let i = 0; i < LEDGER.mistakes; i++) {
      this.add.circle(W - 140 + i * 32, 36, 11).setStrokeStyle(2, COLORS.border);
      this.blots.push(this.add.circle(W - 140 + i * 32, 36, 8, 0xc04030).setVisible(false));
    }

    // 장부 한 장
    if (this.textures.exists('ui.parchment')) this.add.image(W / 2, 410, 'ui.parchment').setDisplaySize(1120, 650);
    else this.add.rectangle(W / 2, 410, 1060, 640, 0xd8c49a).setStrokeStyle(2, 0x6e5c44);
    addText(this, PAGE.x, PAGE.y + 8, book.title, { size: 'body', bold: true, color: INK, shadow: false });
    addText(this, PAGE.x, PAGE.y + 46, book.legend, { size: 'small', color: '#6a2a1a', shadow: false, wrap: PAGE.w });
    let x = PAGE.x;
    this.colX = book.widths.map((w) => {
      const at = x;
      x += w * PAGE.w;
      return at;
    });
    book.columns.forEach((c, i) => addText(this, this.colX[i] + 6, PAGE.y + 94, c, { size: 'small', bold: true, color: INK_DIM, shadow: false }));
    const lines = this.add.graphics();
    lines.lineStyle(2, 0x6a5440, 0.7).lineBetween(PAGE.x, ROW.top - 6, PAGE.x + PAGE.w, ROW.top - 6);
    book.lines.forEach((l, i) => {
      const y = ROW.top + i * ROW.h;
      if (i % 2) this.add.rectangle(PAGE.x, y, PAGE.w, ROW.h, 0x6a5440, 0.08).setOrigin(0);
      lines.lineStyle(1, 0x6a5440, 0.3).lineBetween(PAGE.x, y + ROW.h, PAGE.x + PAGE.w, y + ROW.h);
      l.cells.forEach((c, j) => {
        const t = addText(this, this.colX[j] + 6, y + ROW.h / 2, c, { size: 'small', color: INK, shadow: false, originY: 0.5 });
        this.cellText.set(`${i}:${j}`, t);
        if (l.blur.includes(j)) {
          t.setAlpha(0);
          this.smudge.set(`${i}:${j}`, this.drawSmudge(this.colX[j] + (book.widths[j] * PAGE.w) / 2, y + ROW.h / 2, book.widths[j] * PAGE.w - 14));
        }
      });
      const hit = this.add.rectangle(PAGE.x, y, PAGE.w, ROW.h, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', (p: Phaser.Input.Pointer) => this.press(i, p.worldX));
    });
    this.marks = this.add.graphics().setDepth(4);
    this.ring = this.add.graphics().setDepth(5);
    addText(this, W / 2, H - 22, '틀린 줄을 탭 · 번진 칸은 길게 눌러 문지른다 · 맞는 줄을 세 번 짚으면 처음부터', { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 });

    this.input.on('pointerup', () => this.release());
    this.input.on('pointerupoutside', () => this.release());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerup');
      this.input.off('pointerupoutside');
    });
    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('tension');
    const hero = book === LEDGER_BOOKS.clerk;
    introPanel(
      this,
      `「${DEF.name}」`,
      `${hero ? '서명하기 전에, 게르트 파티의 증표 장부를 읽어요.' : '젖은 장부 한 장. 무엇이 어디로 갔는지 읽어요.'}\n` +
        `맨 위의 셈법과 칸을 맞춰 보고, 틀린 줄 셋을 탭해요.\n번진 칸은 길게 눌러 문질러야 읽혀요(시간이 들어요).\n` +
        `맞는 줄을 세 번 짚으면 처음부터. ${Math.round(this.g.limit)}초가 지나면 그때까지 짚은 만큼이에요.`,
      () => (this.running = true),
    );
  }

  private drawSmudge(cx: number, cy: number, w: number): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    g.fillStyle(0x4a5a6a, 0.42).fillEllipse(0, 0, w, 30);
    g.fillStyle(0x34424e, 0.35).fillEllipse(-w * 0.18, -3, w * 0.5, 22).fillEllipse(w * 0.2, 4, w * 0.45, 18);
    return this.add.container(cx, cy, [g]);
  }

  private colAt(x: number): number {
    for (let j = this.colX.length - 1; j >= 0; j--) if (x >= this.colX[j]) return j;
    return 0;
  }

  private press(line: number, x: number): void {
    if (!this.running) return;
    this.pressed = { line, col: this.colAt(x), t: 0, rubbed: false };
  }

  private release(): void {
    const pr = this.pressed;
    this.pressed = null;
    this.ring.clear();
    if (!this.running || !pr) return;
    if (pr.rubbed) {
      this.g.stopRub();
      return;
    }
    this.mark(pr.line);
  }

  private mark(line: number): void {
    const res = this.g.mark(line);
    if (!res) return;
    const y = ROW.top + line * ROW.h;
    if (res === 'found') {
      playSfx('carve');
      this.marks.lineStyle(3, 0xb03020, 0.9).lineBetween(PAGE.x + 4, y + ROW.h / 2, PAGE.x + PAGE.w - 4, y + ROW.h / 2);
      this.marks.lineStyle(3, 0xb03020, 0.9).strokeCircle(PAGE.x - 18, y + ROW.h / 2, 12);
      this.float(W / 2, y - 2, this.g.book.lines[line].wrong ?? '', '#ffb0a0', 2600);
      if (this.g.done) this.end();
    } else {
      playSfx('miss');
      this.blots.forEach((b, i) => b.setVisible(i < this.g.mistakes));
      const flash = this.add.rectangle(PAGE.x, y, PAGE.w, ROW.h, 0x000000, 0.25).setOrigin(0);
      this.tweens.add({ targets: flash, alpha: 0, duration: 500, onComplete: () => flash.destroy() });
      if (fxOn()) this.cameras.main.shake(100, 0.003);
      this.float(W / 2, y - 2, '맞게 적힌 줄이다', COLORS.silver, 1000);
      if (this.g.caught) {
        this.running = false;
        this.time.delayedCall(600, () => this.lost());
      }
    }
  }

  private float(x: number, y: number, text: string, color: string, ms: number): void {
    floatNote(this, x, y - 14, text, color, ms);
  }

  update(_t: number, delta: number): void {
    if (!this.running) return;
    const dt = delta / 1000;
    const pr = this.pressed;
    if (pr) {
      pr.t += dt;
      if (!pr.rubbed && pr.t >= HOLD && this.g.startRub(pr.line, pr.col)) pr.rubbed = true;
    }
    const done = this.g.advance(dt);
    this.ring.clear();
    const r = this.g.rubbing;
    if (r) {
      const cx = this.colX[r.col] + (this.g.book.widths[r.col] * PAGE.w) / 2;
      const cy = ROW.top + r.line * ROW.h + ROW.h / 2;
      this.ring.lineStyle(4, COLORS.accentHex, 1).beginPath().arc(cx, cy, 24, -Math.PI / 2, -Math.PI / 2 + (r.t / this.g.rubTime) * Math.PI * 2).strokePath();
      this.smudge.get(`${r.line}:${r.col}`)?.setAlpha(1 - 0.6 * (r.t / this.g.rubTime));
    }
    if (done) {
      const key = `${done.line}:${done.col}`;
      playSfx('ui.page');
      this.smudge.get(key)?.setVisible(false);
      const t = this.cellText.get(key);
      if (t) this.tweens.add({ targets: t, alpha: 1, duration: 250 });
      if (this.pressed) this.pressed.rubbed = true;
    }
    const k = this.g.left / this.g.limit;
    this.clockBar.setSize(360 * k, 6).setFillStyle(k < 0.25 ? 0xe8664a : COLORS.accentHex);
    this.clock.setText(`${Math.ceil(this.g.left)}초`);
    if (this.g.done && !this.g.caught) this.end();
  }

  private end(): void {
    if (!this.running) return;
    this.running = false;
    this.ring.clear();
    this.time.delayedCall(this.g.found.size >= this.g.wrongCount ? 1400 : 600, () => this.finish());
  }

  private finish(): void {
    const r = this.g.result;
    recordMinigame('MG08', r);
    announceAchievements(this);
    resultPanel(this, `「${DEF.name}」 끝`, DEF.results[r], `짚은 줄 ${this.g.found.size} / ${this.g.wrongCount} · 잘못 짚음 ${this.g.mistakes} · 문질러 읽은 칸 ${this.g.revealed.size}`, [
      ['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r })],
    ]);
  }

  private lost(): void {
    const losses = (this.launch.losses ?? 0) + 1;
    const [title, body] = this.g.book.caught;
    retryPanel(this, {
      title,
      body,
      stroke: 0x6e5c44,
      tint: 0xe0d0b0,
      color: COLORS.bad,
      from: this.launch.from,
      losses,
      restart: () => this.scene.restart({ ...this.launch, losses }),
    });
  }
}
