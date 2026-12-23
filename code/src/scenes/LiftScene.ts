import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { LIFT, LiftGame, type LiftJudge } from '../minigame/lift';
import { fxOn, getOptions } from '../options';
import { MINIGAMES } from '../story/routes';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { propPlaceholder } from '../ui/token';
import { fitCamera } from '../viewport';
import { introPanel, resultPanel } from './minigameUi';
import { announceAchievements } from '../ui/achievementToast';
import { recordMinigame } from '../game/bookshelf';
import { offStory, quitSub, returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const DEF = MINIGAMES.MG05;
/** 길바닥 높이와 수레 손잡이 끝(수레가 기우는 축) */
const ROAD = 470;
const PIVOT = { x: 280, y: ROAD };
const CART = 330;
/** 수레 그림 안의 바퀴 자리(손잡이 끝에서, 그림 크기 비율) */
const WHEEL = { dx: 0.74, dy: -0.27 };
/** 단마다 바퀴가 길보다 낮은 정도 */
const DROP = [96, 64, 32, 0];
const DITCH = { cx: PIVOT.x + CART * WHEEL.dx, half: 92, depth: 150 };
const GAUGE = { x: 1070, top: 150, bottom: 620, w: 74 };

const FEEDBACK: Record<LiftJudge['kind'], [string, string]> = {
  lift: ['들썩!', COLORS.good],
  weak: ['헛힘 — 다시 내려앉았다', COLORS.silver],
  strong: ['삐걱! 사람들이 쳐다본다', COLORS.bad],
};

interface Launch {
  from?: SubFrom;
}

/** MG05 「바퀴 들기」 화면(minigame/lift.ts): 화면을 누르고 있다가 힘 막대가 초록 칸에 왔을 때 손을 뗀다. */
export class LiftScene extends Phaser.Scene {
  private g!: LiftGame;
  private launch: Launch = {};
  private running = false;
  private cart!: Phaser.GameObjects.Image;
  private chail!: Phaser.GameObjects.Container;
  private fill!: Phaser.GameObjects.Rectangle;
  private green!: Phaser.GameObjects.Rectangle;
  private over!: Phaser.GameObjects.Rectangle;
  private greenLabel!: Phaser.GameObjects.Text;
  private eyes: Phaser.GameObjects.Arc[] = [];
  private stepText!: Phaser.GameObjects.Text;
  private clock!: Phaser.GameObjects.Text;
  private clockBar!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Lift');
  }

  create(data: Launch): void {
    fitCamera(this);
    this.launch = { from: data?.from ?? 'story' };
    this.running = false;
    this.eyes = [];
    this.g = new LiftGame(getOptions().difficulty);
    this.cameras.main.setBackgroundColor('#000000');
    void loadAssets(this, ['bg.dorenhatten', 'prop.cart', 'token.chail']).then(() => this.build());
  }

  private build(): void {
    const back = this.textures.exists('bg.dorenhatten') ? 'bg.dorenhatten' : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.6).setOrigin(0);
    addText(this, 40, 28, `미니게임 「${DEF.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    addText(this, 40, 78, '망토 속 장갑의 힘을 들키지 않게 — 사람 힘만큼만.', { size: 'small', color: COLORS.silver });
    this.add.rectangle(40, 124, 420, 10, 0x1a2430).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.border);
    this.clockBar = this.add.rectangle(40, 124, 420, 6, COLORS.accentHex).setOrigin(0, 0.5);
    this.clock = addText(this, 470, 124, '', { size: 'tiny', color: COLORS.silver, originY: 0.5 });

    // 골목 길바닥과 도랑
    const gfx = this.add.graphics();
    gfx.fillStyle(0x4a3c2c, 0.95).fillRect(80, ROAD, 840, 160);
    gfx.fillStyle(0x3b3024, 1).fillRect(80, ROAD, 840, 10);
    const d0 = DITCH.cx - DITCH.half;
    const d1 = DITCH.cx + DITCH.half;
    gfx.fillStyle(0x1a140f, 1).fillPoints(
      [new Phaser.Math.Vector2(d0, ROAD), new Phaser.Math.Vector2(d1, ROAD), new Phaser.Math.Vector2(d1 - 22, ROAD + DITCH.depth), new Phaser.Math.Vector2(d0 + 22, ROAD + DITCH.depth)],
      true,
    );
    gfx.fillStyle(0x3a3326, 1).fillRect(d0 + 26, ROAD + DITCH.depth - 26, d1 - d0 - 52, 22);

    const tex = this.textures.exists('prop.cart') ? 'prop.cart' : propPlaceholder(this, 'cart');
    this.cart = this.add.image(PIVOT.x, PIVOT.y, tex).setOrigin(0.06, 0.9).setDisplaySize(CART, CART);
    this.cart.setRotation(this.tilt(0));
    // 도랑 앞턱(수레 바퀴가 그 뒤로 빠져 보이게)
    this.add.rectangle(d0 - 4, ROAD + 2, d1 - d0 + 8, 8, 0x3b3024).setOrigin(0, 0.5);

    const parts: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 58, 110, 24, 0x000000, 0.4)];
    if (this.textures.exists('token.chail')) parts.push(this.add.image(0, 0, 'token.chail').setDisplaySize(112, 112));
    else parts.push(this.add.circle(0, 0, 56, 0xe0b26a));
    this.chail = this.add.container(d1 + 70, ROAD - 40, parts);
    this.stepText = addText(this, 40, 150, '', { size: 'body', bold: true, color: COLORS.text });

    // 사람들의 눈길(셋이면 그만둔다)
    addText(this, W - 40, 28, '사람들의 눈길', { size: 'small', color: COLORS.silver, originX: 1 });
    for (let i = 0; i < LIFT.stares; i++) {
      const x = W - 64 - (LIFT.stares - 1 - i) * 46;
      this.add.ellipse(x, 84, 38, 22, 0x000000, 0.5).setStrokeStyle(2, COLORS.border);
      this.eyes.push(this.add.circle(x, 84, 7, 0x3a342d));
    }

    // 힘 막대(아래가 0, 위가 1)
    const gx = GAUGE.x - GAUGE.w / 2;
    this.add.rectangle(gx, GAUGE.top, GAUGE.w, GAUGE.bottom - GAUGE.top, 0x2a241e).setOrigin(0);
    this.over = this.add.rectangle(gx, GAUGE.top, GAUGE.w, 0, 0x9a3f2e, 0.9).setOrigin(0);
    this.green = this.add.rectangle(gx, GAUGE.top, GAUGE.w, 0, 0x5f9a4e, 1).setOrigin(0);
    this.fill = this.add.rectangle(GAUGE.x, GAUGE.bottom, GAUGE.w - 26, 0, COLORS.accentHex, 0.9).setOrigin(0.5, 1);
    this.add.rectangle(gx, GAUGE.top, GAUGE.w, GAUGE.bottom - GAUGE.top).setOrigin(0).setStrokeStyle(2, COLORS.border);
    addText(this, GAUGE.x, GAUGE.bottom + 14, '장갑의 힘', { size: 'tiny', color: COLORS.silver, originX: 0.5 });
    addText(this, gx - 12, GAUGE.top + 14, '너무 세다', { size: 'tiny', color: COLORS.bad, originX: 1 });
    this.greenLabel = addText(this, gx - 12, 0, '여기서 뗀다', { size: 'tiny', color: COLORS.good, originX: 1, originY: 0.5 });
    addText(this, W / 2, H - 40, '화면을 누르고 있으면 힘이 찬다 · 초록 칸에서 손을 뗀다', { size: 'small', color: COLORS.dim, originX: 0.5, originY: 0.5 });
    this.refreshZones();

    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.running && !over.length) this.hold();
    });
    this.input.on('pointerup', () => this.letGo());
    this.input.on('pointerupoutside', () => this.letGo());
    this.input.keyboard?.on('keydown-SPACE', () => this.hold());
    this.input.keyboard?.on('keyup-SPACE', () => this.letGo());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown');
      this.input.off('pointerup');
      this.input.off('pointerupoutside');
      this.input.keyboard?.off('keydown-SPACE');
      this.input.keyboard?.off('keyup-SPACE');
    });
    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('jig');
    introPanel(
      this,
      `「${DEF.name}」`,
      `망토를 쓴 채, 도랑에 빠진 짐수레 바퀴를 들어요.\n` +
        `화면을 누르고 있으면 장갑의 힘이 차올라요. 초록 칸에서 손을 떼면 바퀴가 한 단 올라요.\n` +
        `세 단이면 길 위로. 덜 차면 헛힘, 넘치면 수레가 삐걱여 사람들이 쳐다봐요.\n` +
        `눈길이 ${['', '한', '두', '세', '네'][LIFT.stares] ?? LIFT.stares} 번 쏠리거나 ${Math.round(this.g.limit)}초가 지나면 그만둬야 해요.`,
      () => (this.running = true),
    );
  }

  /** 단마다 수레가 기운 각도: 바퀴가 길보다 DROP 만큼 낮게 */
  private tilt(step: number): number {
    return Math.asin(DROP[Math.min(step, DROP.length - 1)] / (CART * WHEEL.dx));
  }

  private gaugeY(v: number): number {
    return GAUGE.bottom - v * (GAUGE.bottom - GAUGE.top);
  }

  private refreshZones(): void {
    const [g0, g1] = this.g.green;
    this.green.setPosition(this.green.x, this.gaugeY(g1)).setSize(GAUGE.w, this.gaugeY(g0) - this.gaugeY(g1));
    this.over.setSize(GAUGE.w, this.gaugeY(g1) - GAUGE.top);
    this.greenLabel.setY(this.gaugeY((g0 + g1) / 2));
    this.stepText.setText(`바퀴 ${Math.min(this.g.step, LIFT.steps)} / ${LIFT.steps}`);
    this.eyes.forEach((e, i) => e.setFillStyle(i < this.g.stares ? 0xe8664a : 0x3a342d));
  }

  update(_t: number, delta: number): void {
    if (!this.running || !this.fill) return;
    const judge = this.g.advance(delta / 1000);
    this.fill.setSize(GAUGE.w - 26, this.g.power * (GAUGE.bottom - GAUGE.top));
    const k = this.g.left / this.g.limit;
    this.clockBar.setSize(420 * k, 6).setFillStyle(k < 0.25 ? 0xe8664a : COLORS.accentHex);
    this.clock.setText(`${Math.ceil(this.g.left)}초`);
    if (this.g.holding) {
      // 힘을 줄수록 차일이 떨린다
      this.chail.x = DITCH.cx + DITCH.half + 70 + (Math.random() - 0.5) * 6 * this.g.power;
      this.cart.setRotation(this.tilt(this.g.step) - this.g.power * 0.05);
    }
    if (judge) this.react(judge);
    if (this.g.failed === 'time') this.end();
  }

  private hold(): void {
    if (!this.running) return;
    this.g.press();
  }

  private letGo(): void {
    if (!this.running) return;
    const j = this.g.release();
    if (j) this.react(j);
  }

  private react(j: LiftJudge): void {
    const [word, color] = FEEDBACK[j.kind];
    const t = addText(this, GAUGE.x - GAUGE.w, this.gaugeY(j.at), word, { size: 'body', bold: true, color, originX: 1, originY: 0.5 });
    this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 900, onComplete: () => t.destroy() });
    const mark = this.add.rectangle(GAUGE.x, this.gaugeY(j.at), GAUGE.w + 10, 3, 0xffffff);
    this.tweens.add({ targets: mark, alpha: 0, duration: 700, onComplete: () => mark.destroy() });
    this.fill.setSize(GAUGE.w - 26, 0);
    this.chail.x = DITCH.cx + DITCH.half + 70;
    this.tweens.add({ targets: this.cart, rotation: this.tilt(this.g.step), duration: j.kind === 'lift' ? 260 : 360, ease: j.kind === 'weak' ? 'Bounce.easeOut' : 'Back.easeOut' });
    if (j.kind === 'lift') {
      playSfx('glove');
      playSfx('thud', { volume: 0.6 });
      this.tweens.add({ targets: this.chail, y: ROAD - 60, duration: 110, yoyo: true });
    } else if (j.kind === 'weak') {
      playSfx('ui.back');
    } else {
      playSfx('warn');
      playSfx('crowd', { volume: 0.5 });
      if (fxOn()) this.cameras.main.shake(140, 0.005);
    }
    this.refreshZones();
    if (this.g.done) this.end();
  }

  private end(): void {
    if (!this.running) return;
    this.running = false;
    this.time.delayedCall(800, () => (this.g.finished ? this.finish() : this.failed()));
  }

  private finish(): void {
    const r = this.g.result;
    recordMinigame('MG05', r);
    announceAchievements(this);
    const weak = this.g.history.filter((x) => x.kind === 'weak').length;
    resultPanel(this, `「${DEF.name}」 끝`, DEF.results[r], `눈길 ${this.g.stares} · 헛힘 ${weak} · 걸린 시간 ${Math.round(this.g.time)}초`, [
      ['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r })],
    ]);
  }

  /** 못 들었다: 이야기로 돌아가 다시 해 볼지는 대본이 묻는다(한 번만). 연습이면 바로 다시 */
  private failed(): void {
    playSfx('lose');
    const stares = this.g.failed === 'stares';
    const root = this.add.container(0, 0).setDepth(60);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive());
    root.add(addPanel(this, W / 2, H / 2, 760, 360, { alpha: 0.97, stroke: 0x9a3f2e, strokeWidth: 3, tint: 0xf0b0a0 }));
    root.add(addText(this, W / 2, H / 2 - 130, stares ? '사람들이 너무 쳐다본다' : '바퀴가 꿈쩍하지 않는다', { size: 'heading', bold: true, color: COLORS.bad, originX: 0.5 }));
    root.add(
      addText(
        this,
        W / 2,
        H / 2 - 64,
        stares ? '망토가 흘러내리기 전에, 차일은 바퀴에서 손을 뗐다.' : `${this.g.step} / ${LIFT.steps}단에서 시간이 다 됐다. 농부들이 고개를 젓는다.`,
        { size: 'small', color: COLORS.silver, originX: 0.5, align: 'center', wrap: 660 },
      ),
    );
    const from = this.launch.from ?? 'story';
    const buttons: Array<[string, () => void]> =
      offStory(from)
        ? [
            ['다시', () => this.scene.restart(this.launch)],
            ['그만두기', () => quitSub(this, from)],
          ]
        : [['계속', () => returnToStory(this, from, { result: 0 })]];
    buttons.forEach(([label, tap], i) => {
      const x = W / 2 + (i - (buttons.length - 1) / 2) * 250;
      root.add(addButton(this, x, H / 2 + 100, label, tap, { width: 230, height: 60, highlight: i === 0 }));
    });
  }
}
