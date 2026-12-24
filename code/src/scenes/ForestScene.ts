import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_WIDTH } from '../config';
import { recordMinigame } from '../game/bookshelf';
import { FOREST, FOREST_LAYOUTS, ForestGame, GIVERS, GROUND_NAME, type Giver, type Ground } from '../minigame/forest';
import { MINIGAMES } from '../story/routes';
import { announceAchievements } from '../ui/achievementToast';
import { addButton } from '../ui/button';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { floatNote, introPanel, resultPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const DEF = MINIGAMES.MG10;
const TILE = 88;
const BOARD = { x: (W - TILE * FOREST.cols) / 2, y: 112 };
const ORDER: Giver[] = ['soen', 'elf', 'orc', 'dwarf'];
const GROUND_TEX: Record<Ground, [string, number]> = {
  soil: ['tile.ground', 0xffffff],
  ash: ['tile.ground', 0x8a8886],
  water: ['tile.water', 0xffffff],
  stone: ['tile.stone', 0xffffff],
};
const GROUND_FILL: Record<Ground, number> = { soil: 0x7a5a3a, ash: 0x6a6866, water: 0x3a6a8a, stone: 0x7a7a74 };

const cellXY = (r: number, c: number) => ({ x: BOARD.x + c * TILE + TILE / 2, y: BOARD.y + r * TILE + TILE / 2 });

/** MG10 「경계에 심는 숲」 화면(minigame/forest.ts): 묘목을 고르고 칸을 탭해 심는다. 실패 · 제한 시간이 없다 */
export class ForestScene extends Phaser.Scene {
  private g!: ForestGame;
  private launch: { from?: SubFrom } = {};
  private running = false;
  private selected: Giver = 'soen';
  private buttons = new Map<Giver, Phaser.GameObjects.Container>();
  private treeObjs: Phaser.GameObjects.Container[] = [];
  private glow!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private buttonLayer!: Phaser.GameObjects.Container;

  constructor() {
    super('Forest');
  }

  create(data: { from?: SubFrom }): void {
    fitCamera(this);
    this.launch = { from: data?.from ?? 'story' };
    this.running = false;
    this.selected = 'soen';
    this.buttons = new Map();
    this.treeObjs = [];
    this.g = new ForestGame(Math.floor(Math.random() * FOREST_LAYOUTS.length));
    this.cameras.main.setBackgroundColor('#0d0f0b');
    void loadAssets(this, ['tile.ground', 'tile.water', 'tile.stone']).then(() => this.build());
  }

  private build(): void {
    addText(this, 40, 16, `미니게임 「${DEF.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    addText(this, 40, 64, '벽 대신, 숲을. 네 손이 건넨 묘목을 맞는 땅에.', { size: 'small', color: COLORS.silver });
    this.status = addText(this, W - 40, 26, '', { size: 'small', color: COLORS.text, originX: 1 });
    for (let r = 0; r < FOREST.rows; r++)
      for (let c = 0; c < FOREST.cols; c++) {
        const ground = this.g.grid[r][c];
        const { x, y } = cellXY(r, c);
        const [key, tint] = GROUND_TEX[ground];
        if (this.textures.exists(key)) this.add.image(x, y, key).setDisplaySize(TILE - 2, TILE - 2).setTint(tint);
        else this.add.rectangle(x, y, TILE - 2, TILE - 2, GROUND_FILL[ground]);
        // 잿빛 흙: 맨흙과 한눈에 갈리게 잿빛을 덮는다
        if (ground === 'ash') this.add.rectangle(x, y, TILE - 2, TILE - 2, 0x9a9894, 0.5);
        addText(this, x, y + TILE / 2 - 4, GROUND_NAME[ground], { size: 'tiny', color: '#e8e0d0', originX: 0.5, originY: 1 }).setAlpha(0.8);
        const hit = this.add.rectangle(x, y, TILE - 2, TILE - 2, 0xffffff, 0.001).setInteractive({ useHandCursor: true }).setStrokeStyle(1, 0x000000, 0.4);
        hit.on('pointerdown', () => this.tapCell(r, c));
      }
    this.glow = this.add.graphics().setDepth(3);
    const midY = BOARD.y + (TILE * FOREST.rows) / 2;
    addText(this, BOARD.x - 16, midY, '인간의\n땅', { size: 'small', bold: true, color: COLORS.silver, originX: 1, originY: 0.5, align: 'right' });
    addText(this, BOARD.x + TILE * FOREST.cols + 16, midY, '마족의\n땅', { size: 'small', bold: true, color: COLORS.silver, originY: 0.5 });
    this.hint = addText(this, W / 2, BOARD.y + TILE * FOREST.rows + 14, '', { size: 'small', color: COLORS.quote, originX: 0.5 });
    this.buttonLayer = this.add.container(0, 0);
    this.drawButtons();
    addButton(this, W - 130, 690, '계절을 보낸다', () => this.end(), { width: 220, height: 60, highlight: true });
    this.refresh();
    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('village');
    introPanel(
      this,
      `「${DEF.name}」`,
      `아래에서 묘목을 고르고, 벌판의 칸을 탭해 심어요.\n물빛 버들은 물길에, 그늘나무는 맨흙에, 잿빛 가시나무는 잿빛 흙에, 돌틈 소나무는 돌밭에.\n` +
        `맞지 않는 땅에 심으면 시들어요. 묘목은 몇 그루뿐이에요.\n인간의 땅에서 마족의 땅까지 나무를 이어 그늘 길을 내요 — 네 손의 나무가 다 들면 가장 좋아요.`,
      () => (this.running = true),
    );
  }

  private drawButtons(): void {
    this.buttonLayer.removeAll(true);
    this.buttons.clear();
    ORDER.forEach((giver, i) => {
      const d = GIVERS[giver];
      const x = 40 + 120 + i * 252;
      const b = addButton(this, x, 690, `${d.name} · ${d.tree} ×${this.g.left[giver]}`, () => this.select(giver), {
        width: 240,
        height: 60,
        size: 'tiny',
        disabled: this.g.left[giver] <= 0,
        major: giver === this.selected && this.g.left[giver] > 0,
      });
      this.buttonLayer.add(b);
      this.buttons.set(giver, b);
      this.buttonLayer.add(addText(this, x, 652, `→ ${GROUND_NAME[d.ground]}`, { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 }));
    });
  }

  private select(giver: Giver): void {
    if (this.g.left[giver] <= 0) return;
    this.selected = giver;
    this.drawButtons();
  }

  /** 나무 한 그루(종류마다 모양이 다르다) */
  private drawTree(giver: Giver): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    g.fillStyle(0x5a3e26, 1).fillRect(-4, 4, 8, 26);
    if (giver === 'soen') {
      g.fillStyle(0x8fd0c0, 0.95).fillEllipse(0, -6, 52, 34);
      g.fillStyle(0x6ab8a8, 0.9).fillEllipse(-16, 10, 14, 30).fillEllipse(16, 10, 14, 30).fillEllipse(0, 12, 12, 26);
    } else if (giver === 'elf') {
      g.fillStyle(0x2f6a3a, 1).fillCircle(-14, -4, 18).fillCircle(14, -4, 18).fillCircle(0, -18, 20);
      g.fillStyle(0x3f8a4a, 1).fillCircle(0, -6, 16);
    } else if (giver === 'orc') {
      g.fillStyle(0x5a6a3a, 1).fillTriangle(-24, 8, 0, -30, 24, 8);
      g.fillStyle(0x7a8a4a, 1).fillTriangle(-20, -6, -30, -14, -12, -12).fillTriangle(20, -6, 30, -14, 12, -12).fillTriangle(-6, -26, 0, -40, 6, -26);
    } else {
      g.fillStyle(0x1f4a32, 1).fillTriangle(-24, 10, 0, -14, 24, 10).fillTriangle(-19, -4, 0, -26, 19, -4).fillTriangle(-13, -18, 0, -38, 13, -18);
    }
    return this.add.container(0, 0, [g]).setDepth(4);
  }

  private tapCell(r: number, c: number): void {
    if (!this.running) return;
    const giver = this.selected;
    const res = this.g.plant(r, c, giver);
    if (!res) {
      if (this.g.trees[r][c]) this.float(cellXY(r, c).x, cellXY(r, c).y - 30, '이미 자라고 있다', COLORS.silver);
      return;
    }
    const { x, y } = cellXY(r, c);
    playSfx('dig', { volume: 0.7 });
    if (res === 'sprout') {
      const tree = this.drawTree(giver).setPosition(x, y).setScale(0.2);
      this.treeObjs.push(tree);
      this.tweens.add({ targets: tree, scale: 0.9, duration: 500, ease: 'Back.easeOut' });
      this.time.delayedCall(250, () => playSfx('crest', { volume: 0.5, pitch: 1.2 }));
    } else {
      playSfx('miss');
      const stick = this.add.rectangle(x, y + 8, 6, 26, 0x5a3e26).setDepth(4);
      this.tweens.add({ targets: stick, angle: 40, alpha: 0, delay: 300, duration: 700, onComplete: () => stick.destroy() });
      this.float(x, y - 30, `시들었다 — ${GIVERS[giver].tree}는 ${GROUND_NAME[GIVERS[giver].ground]}에`, COLORS.bad);
    }
    if (this.g.left[giver] <= 0) this.selected = ORDER.find((k) => this.g.left[k] > 0) ?? giver;
    this.drawButtons();
    this.refresh();
    if (this.g.done) this.end();
  }

  private refresh(): void {
    const bridge = this.g.bridge;
    this.glow.clear();
    if (bridge) {
      this.glow.fillStyle(0xf0d070, 0.22).lineStyle(2, 0xf0d070, 0.7);
      for (const k of bridge) {
        const [r, c] = k.split(',').map(Number);
        const { x, y } = cellXY(r, c);
        this.glow.fillRect(x - TILE / 2 + 2, y - TILE / 2 + 2, TILE - 4, TILE - 4).strokeRect(x - TILE / 2 + 2, y - TILE / 2 + 2, TILE - 4, TILE - 4);
      }
    }
    const hands = this.g.handsInBridge.size;
    this.status.setText(`남은 묘목 ${this.g.saplings} · 시든 묘목 ${this.g.withered}`);
    this.hint.setText(
      bridge
        ? hands === ORDER.length
          ? '그늘 길이 이어졌다 — 네 손의 나무가 모두 들었다. 「계절을 보낸다」'
          : `그늘 길이 이어졌다 — 길에 든 손 ${hands} / ${ORDER.length}. 더 심거나 「계절을 보낸다」`
        : '인간의 땅에서 마족의 땅까지, 나무를 잇는다',
    );
  }

  private float(x: number, y: number, text: string, color: string): void {
    floatNote(this, x, y - 14, text, color, 1400);
  }

  /** 계절이 지난다: 나무가 자라고, 이어졌으면 두 세상의 아이가 그늘 아래에서 마주친다 */
  private end(): void {
    if (!this.running) return;
    this.running = false;
    this.g.finish();
    this.buttonLayer.setAlpha(0.4);
    const seasons: Array<[string, number]> = [
      ['봄', 0x9fd68a],
      ['여름', 0x4f8a3e],
      ['가을', 0xd9a85b],
      ['겨울', 0xe8eef5],
      ['다시 봄', 0x9fd68a],
    ];
    const veil = this.add.rectangle(BOARD.x, BOARD.y, TILE * FOREST.cols, TILE * FOREST.rows, 0xffffff, 0).setOrigin(0).setDepth(5);
    const label = addText(this, W / 2, BOARD.y - 8, '', { size: 'body', bold: true, color: COLORS.quote, originX: 0.5, originY: 1 }).setDepth(6);
    seasons.forEach(([name, color], i) =>
      this.time.delayedCall(i * 650, () => {
        label.setText(name);
        veil.setFillStyle(color, 0.22);
        if (i === 0) playSfx('chapter', { volume: 0.5 });
      }),
    );
    this.tweens.add({ targets: this.treeObjs, scale: 1.3, duration: seasons.length * 650, ease: 'Sine.easeOut' });
    const after = seasons.length * 650;
    this.time.delayedCall(after, () => {
      veil.setFillStyle(0x000000, 0);
      label.setText(this.g.bridge ? '그늘 길' : '');
      if (this.g.result === 2) this.children2();
    });
    this.time.delayedCall(after + (this.g.result === 2 ? 2200 : 600), () => this.finish());
  }

  /** 두 세상의 아이가 이어진 숲 한가운데에서 마주친다 */
  private children2(): void {
    const bridge = [...(this.g.bridge ?? [])].map((k) => k.split(',').map(Number));
    const mid = Math.floor(FOREST.cols / 2);
    const [r] = bridge.find(([, c]) => c === mid) ?? bridge[0];
    const { x, y } = cellXY(r, mid);
    const kid = (fromX: number, horns: boolean) => {
      const g = this.add.graphics();
      g.fillStyle(0x6a5a8a, 1).fillEllipse(0, 14, 18, 20);
      g.fillStyle(0xe0b896, 1).fillCircle(0, 0, 9);
      if (horns) g.fillStyle(0x3a2e2e, 1).fillTriangle(-6, -6, -10, -16, -2, -8).fillTriangle(6, -6, 10, -16, 2, -8);
      else g.fillStyle(0x6a4a2a, 1).fillEllipse(0, -6, 18, 8);
      const c = this.add.container(fromX, y + 26, [g]).setDepth(7);
      this.tweens.add({ targets: c, x: x + (horns ? 12 : -12), duration: 1400, ease: 'Sine.easeInOut' });
      return c;
    };
    kid(BOARD.x - 20, false);
    kid(BOARD.x + TILE * FOREST.cols + 20, true);
    this.time.delayedCall(1450, () => playSfx('pickup', { volume: 0.5, pitch: 1.3 }));
  }

  private finish(): void {
    const r = this.g.result;
    recordMinigame('MG10', r);
    announceAchievements(this);
    const hands = this.g.handsInBridge.size;
    resultPanel(this, `「${DEF.name}」 끝`, DEF.results[r], `${this.g.bridge ? `그늘 길에 든 손 ${hands} / ${ORDER.length}` : '그늘 길이 이어지지 않았다'} · 시든 묘목 ${this.g.withered}`, [
      ['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r })],
    ]);
  }
}
