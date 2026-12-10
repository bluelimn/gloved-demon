import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { QUOTA, QuotaGame, type QuotaJudge } from '../minigame/quota';
import { fxOn, getOptions } from '../options';
import { MINIGAMES } from '../story/routes';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { introPanel, resultPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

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

/** MG01 「할당량」 화면: 도랑 열 삽. 눈금이 초록 칸에 왔을 때 아무 곳이나 탭한다. */
export class QuotaScene extends Phaser.Scene {
  private game2!: QuotaGame;
  private from: SubFrom = 'story';
  private running = false;
  private needle!: Phaser.GameObjects.Triangle;
  private digGfx!: Phaser.GameObjects.Graphics;
  private chail!: Phaser.GameObjects.Container;
  private counter!: Phaser.GameObjects.Text;

  constructor() {
    super('Quota');
  }

  create(data: { from?: SubFrom; label?: string }): void {
    fitCamera(this);
    this.from = data?.from ?? 'story';
    this.running = false;
    this.game2 = new QuotaGame(getOptions().difficulty === 'story');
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
    playBgm('village');
    introPanel(
      this,
      `「${MINIGAMES.MG01.name}」`,
      '움직이는 눈금이 초록 칸에 왔을 때 탭해서 흙을 퍼요.\n잘 팔수록 장갑 낀 손에 힘이 붙어 눈금이 빨라져요.\n오른쪽 붉은 칸에서 푸면 — 흙이 날아갑니다.',
      () => (this.running = true),
    );
  }

  update(_t: number, delta: number): void {
    if (!this.running || !this.needle) return;
    this.game2.advance(delta / 1000);
    this.needle.x = GAUGE.x + this.game2.pos * GAUGE.w;
  }

  private dig(): void {
    const j = this.game2.tap();
    if (!j) return;
    const n = this.game2.history.length;
    const [word, color, soil] = FEEDBACK[j.kind];
    const seg = DITCH.w / QUOTA.digs;
    this.digGfx.fillStyle(soil, 1).fillRect(DITCH.x + (n - 1) * seg + 2, DITCH.y + 4, seg - 4, DITCH.h - 8);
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
    const g = this.game2.history;
    const count = (k: QuotaJudge['kind']) => g.filter((x) => x.kind === k).length;
    resultPanel(
      this,
      `「${MINIGAMES.MG01.name}」 끝`,
      MINIGAMES.MG01.results[r],
      `좋아 ${count('perfect')} · 그럭저럭 ${count('good')} · 헛삽질 ${count('miss')} · 흙이 날아감 ${count('over')}`,
      [['계속', () => returnToStory(this, this.from, { result: r })]],
    );
  }
}
