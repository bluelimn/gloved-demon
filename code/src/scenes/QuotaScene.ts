import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { QUOTA, QuotaGame, type QuotaJudge } from '../minigame/quota';
import { fxOn, getOptions, setOptions } from '../options';
import { MINIGAMES } from '../story/routes';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { introPanel, resultPanel } from './minigameUi';
import { announceAchievements } from '../ui/achievementToast';
import { recordMinigame } from '../game/bookshelf';
import { offStory, quitSub, returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const GAUGE = { x: 290, y: 560, w: 700, h: 60 };
const DITCH = { x: 290, y: 236, w: 700, h: 56 };

const FEEDBACK: Record<QuotaJudge['kind'], [string, string, number]> = {
  perfect: ['좋아!', '#9fd68a', 0x6f5a3c],
  good: ['그럭저럭', '#f3d79e', 0x7d6648],
  miss: ['헛삽질', '#bdb4a5', 0x5a5046],
  over: ['흙이 날아갔다!', '#e8826f', 0x8f4a36],
};

/** MG01 「할당량」 화면: 물이 저장고 길을 덮기 전에 도랑 열 삽. 눈금이 초록 칸에 왔을 때 아무 곳이나 탭한다. */
export class QuotaScene extends Phaser.Scene {
  private game2!: QuotaGame;
  private launch: { from?: SubFrom; label?: string; losses?: number } = {};
  private running = false;
  private needle!: Phaser.GameObjects.Triangle;
  private digGfx!: Phaser.GameObjects.Graphics;
  private chail!: Phaser.GameObjects.Container;
  private counter!: Phaser.GameObjects.Text;
  private water!: Phaser.GameObjects.Rectangle;
  private clock!: Phaser.GameObjects.Text;

  constructor() {
    super('Quota');
  }

  create(data: { from?: SubFrom; label?: string; losses?: number }): void {
    fitCamera(this);
    this.launch = { from: data?.from ?? 'story', label: data?.label, losses: data?.losses ?? 0 };
    this.running = false;
    this.game2 = new QuotaGame(getOptions().difficulty);
    this.cameras.main.setBackgroundColor('#000000');
    void loadAssets(this, ['bg.village_ditch', 'token.chail']).then(() => this.build(data?.label));
  }

  private build(label?: string): void {
    const back = this.textures.exists('bg.village_ditch') ? 'bg.village_ditch' : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.55).setOrigin(0);
    addText(this, 40, 28, label ?? `미니게임 「${MINIGAMES.MG01.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    addText(this, 40, 78, '저장고 길이 잠기기 전에, 도랑 열 삽.', { size: 'small', color: COLORS.silver });

    // 도랑: 판 만큼 흙색이 짙어진다
    this.add.rectangle(DITCH.x, DITCH.y, DITCH.w, DITCH.h, 0x3a2f24).setOrigin(0).setStrokeStyle(2, COLORS.border);
    this.digGfx = this.add.graphics();
    this.counter = addText(this, DITCH.x + DITCH.w, DITCH.y - 12, `0 / ${QUOTA.digs}`, { size: 'small', color: COLORS.text, originX: 1, originY: 1 });
    // 차오르는 물(남은 시간)
    addText(this, DITCH.x, DITCH.y + DITCH.h + 16, '차오르는 물', { size: 'tiny', color: '#9fc8e8' });
    this.add.rectangle(DITCH.x + 110, DITCH.y + DITCH.h + 26, DITCH.w - 110, 14, 0x1a2430).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border);
    this.water = this.add.rectangle(DITCH.x + 110, DITCH.y + DITCH.h + 26, 0, 10, 0x4a8ac8).setOrigin(0, 0.5);
    this.clock = addText(this, DITCH.x + DITCH.w, DITCH.y + DITCH.h + 42, '', { size: 'tiny', color: COLORS.silver, originX: 1 });

    // 눈금판
    const zone = (a: number, b: number, color: number, alpha = 1) =>
      this.add.rectangle(GAUGE.x + a * GAUGE.w, GAUGE.y, (b - a) * GAUGE.w, GAUGE.h, color, alpha).setOrigin(0, 0.5);
    zone(0, 1, 0x2a241e);
    const [g0, g1] = QUOTA.green;
    zone(g0 - QUOTA.margin, g1 + QUOTA.margin, 0xb89a4a, 0.8);
    zone(g0, g1, 0x5f9a4e, 1);
    zone(QUOTA.over, 1, 0x9a3f2e, 0.9);
    this.add.rectangle(GAUGE.x, GAUGE.y, GAUGE.w, GAUGE.h).setOrigin(0, 0.5).setStrokeStyle(2, COLORS.border);
    addText(this, GAUGE.x + (QUOTA.over + 1) / 2 * GAUGE.w, GAUGE.y + 44, '너무 세게', { size: 'tiny', color: COLORS.bad, originX: 0.5 });
    addText(this, GAUGE.x + ((g0 + g1) / 2) * GAUGE.w, GAUGE.y + 44, '여기서 푼다', { size: 'tiny', color: COLORS.good, originX: 0.5 });
    this.needle = this.add.triangle(GAUGE.x, GAUGE.y - GAUGE.h / 2 - 4, 0, 0, 24, 0, 12, 22, 0xffffff).setOrigin(0.5, 1);

    const tex = this.textures.exists('token.chail') ? 'token.chail' : null;
    const parts: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 60, 130, 30, 0x000000, 0.4)];
    if (tex) parts.push(this.add.image(0, 0, tex).setDisplaySize(120, 120));
    else parts.push(this.add.circle(0, 0, 60, 0xe0b26a));
    this.chail = this.add.container(170, 420, parts);
    addText(this, W / 2, H - 46, '화면 아무 곳이나 탭 = 한 삽', { size: 'small', color: COLORS.dim, originX: 0.5 });

    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!this.running || over.length) return;
      this.dig();
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.running && this.dig());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown');
      this.input.keyboard?.off('keydown-SPACE');
    });
    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('jig');
    introPanel(
      this,
      `「${MINIGAMES.MG01.name}」`,
      `물이 저장고 길을 덮기 전에(${Math.round(this.game2.limit)}초) 도랑 열 삽을 채워요.\n움직이는 눈금이 초록 칸에 왔을 때 탭. 잘 팔수록 손에 힘이 붙어 눈금이 빨라져요.\n오른쪽 붉은 칸에서 푸면 흙이 날아가 판 자리가 무너지고, 헛삽질은 삽을 다시 드는 데 오래 걸려요.`,
      () => (this.running = true),
    );
  }

  update(_t: number, delta: number): void {
    if (!this.running || !this.needle) return;
    this.game2.advance(delta / 1000);
    this.needle.x = GAUGE.x + this.game2.pos * GAUGE.w;
    this.needle.setFillStyle(this.game2.ready ? 0xffffff : 0x6a625a);
    const k = this.game2.time / this.game2.limit;
    this.water.width = (DITCH.w - 110) * Math.min(1, k);
    this.water.setFillStyle(k > 0.75 ? 0xe8664a : 0x4a8ac8);
    this.clock.setText(`${Math.ceil(this.game2.left)}초`);
    if (this.game2.failed) {
      this.running = false;
      this.flooded();
    }
  }

  private dig(): void {
    const j = this.game2.tap();
    if (!j) return;
    const n = this.game2.dug;
    const [word, color, soil] = FEEDBACK[j.kind];
    const seg = DITCH.w / QUOTA.digs;
    this.digGfx.clear();
    this.digGfx.fillStyle(0x6f5a3c, 1);
    for (let i = 0; i < n; i++) this.digGfx.fillRect(DITCH.x + i * seg + 2, DITCH.y + 4, seg - 4, DITCH.h - 8);
    this.counter.setText(`${n} / ${QUOTA.digs}`);
    playSfx(j.kind === 'over' ? 'whoosh' : j.kind === 'miss' ? 'ui.back' : 'dig', { pitch: j.kind === 'perfect' ? 1.1 : 1 });
    if (j.kind === 'perfect') playSfx('glove', { volume: 0.5 });
    const t = addText(this, this.needle.x, GAUGE.y - 70, word, { size: 'body', bold: true, color, originX: 0.5, originY: 0.5 });
    this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 700, onComplete: () => t.destroy() });
    this.tweens.add({ targets: this.chail, y: 400, duration: 80, yoyo: true });
    if (fxOn()) this.throwDirt(j.kind === 'over' ? 900 : 120, soil);
    if (j.kind === 'over' && fxOn()) this.cameras.main.shake(160, 0.006);
    if (this.game2.done) {
      this.running = false;
      this.time.delayedCall(700, () => this.finish());
    }
  }

  private throwDirt(range: number, color: number): void {
    for (let i = 0; i < 10; i++) {
      const d = this.add.circle(200, 400, 4 + Math.random() * 5, color);
      this.tweens.add({
        targets: d,
        x: 200 + Math.random() * range,
        y: 400 - 80 - Math.random() * (range > 200 ? 380 : 90),
        alpha: 0,
        duration: 500 + Math.random() * 400,
        ease: 'Cubic.easeOut',
        onComplete: () => d.destroy(),
      });
    }
  }

  private finish(): void {
    const r = this.game2.result;
    recordMinigame('MG01', r);
    announceAchievements(this);
    const g = this.game2.history;
    const count = (k: QuotaJudge['kind']) => g.filter((x) => x.kind === k).length;
    resultPanel(
      this,
      `「${MINIGAMES.MG01.name}」 끝`,
      MINIGAMES.MG01.results[r],
      `좋아 ${count('perfect')} · 그럭저럭 ${count('good')} · 헛삽질 ${count('miss')} · 흙이 날아감 ${count('over')} · 남은 시간 ${Math.ceil(this.game2.left)}초`,
      [['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r })]],
    );
  }

  /** 물이 먼저 찼다: 처음부터(두 번 지면 「이야기」 난이도를 권한다) */
  private flooded(): void {
    playSfx('lose');
    const losses = (this.launch.losses ?? 0) + 1;
    const restart = (patch?: () => void) => () => {
      patch?.();
      this.scene.restart({ ...this.launch, losses });
    };
    const root = this.add.container(0, 0).setDepth(60);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive());
    root.add(addPanel(this, W / 2, H / 2, 760, 360, { alpha: 0.97, stroke: 0x4a8ac8, strokeWidth: 3, tint: 0xb0c8f0 }));
    root.add(addText(this, W / 2, H / 2 - 130, '물이 저장고 길을 덮었다', { size: 'heading', bold: true, color: '#9fc8e8', originX: 0.5 }));
    root.add(
      addText(this, W / 2, H / 2 - 64, `${this.game2.dug} / ${QUOTA.digs}삽에서 멈췄다. 할당량을 못 채웠다.\n초록 칸을 기다렸다가 — 마구 두드리면 삽을 다시 드는 데 오래 걸린다.`, {
        size: 'small',
        color: COLORS.silver,
        originX: 0.5,
        align: 'center',
        lineSpacing: 8,
      }),
    );
    const buttons: Array<[string, () => void]> = [['다시 파기', restart()]];
    if (losses >= 2 && getOptions().difficulty !== 'story') buttons.push(['「이야기」 난이도로 다시', restart(() => setOptions({ difficulty: 'story' }))]);
    if (offStory(this.launch.from)) buttons.push(['그만두기', () => quitSub(this, this.launch.from)]);
    buttons.forEach(([label, tap], i) => {
      const x = W / 2 + (i - (buttons.length - 1) / 2) * 250;
      root.add(addButton(this, x, H / 2 + 100, label, tap, { width: 230, height: 60, highlight: i === 0 }));
    });
  }
}
