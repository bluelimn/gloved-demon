import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { BELL, BellGame, type BellEvent } from '../minigame/bell';
import { fxOn, getOptions } from '../options';
import { MINIGAMES } from '../story/routes';
import { josa } from '../ui/josa';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { introPanel, resultPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const LANE_X = [440, 640, 840];
const PLAYER_Y = 640;
/** 1m 를 화면 몇 px 로 그릴까 */
const PX = 15;
const AHEAD = 42;

/**
 * MG03 「두 번째 종」 화면: 불타는 밤 마을을 아래에서 위로 달린다(길이 내려온다).
 * 화면 왼쪽 절반을 탭하면 왼쪽 줄, 오른쪽 절반이면 오른쪽 줄로. 그림자가 진 줄에는 기둥이 무너진다.
 */
export class BellScene extends Phaser.Scene {
  private g!: BellGame;
  private from: SubFrom = 'story';
  private running = false;
  private player!: Phaser.GameObjects.Container;
  private layer!: Phaser.GameObjects.Container;
  private views = new Map<BellEvent, Phaser.GameObjects.Container>();
  private hud!: Phaser.GameObjects.Text;
  private bar!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Bell');
  }

  create(data: { from?: SubFrom }): void {
    fitCamera(this);
    this.from = data?.from ?? 'story';
    this.running = false;
    this.views = new Map();
    this.g = new BellGame(getOptions().difficulty === 'story');
    this.cameras.main.setBackgroundColor('#120806');
    void loadAssets(this, ['token.chail']).then(() => this.build());
  }

  private build(): void {
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x2a0c06, 0x2a0c06, 0x0c0504, 0x0c0504, 1).fillRect(0, 0, W, H);
    // 양옆에 불타는 집들
    for (let i = 0; i < 7; i++) {
      for (const side of [0, 1]) {
        const x = side ? 1010 + (i % 2) * 40 : 150 + (i % 2) * 40;
        const y = 40 + i * 110;
        this.add.rectangle(x, y, 150, 90, 0x241712).setStrokeStyle(2, 0x3a2418);
        const flame = this.add.rectangle(x, y - 46, 120, 26, 0xd2582a, 0.55);
        if (fxOn()) this.tweens.add({ targets: flame, alpha: 0.2, scaleX: 0.8, duration: 300 + i * 40, yoyo: true, repeat: -1 });
      }
    }
    for (const x of LANE_X) this.add.rectangle(x, H / 2, 180, H, 0x3b2a1e, 0.85);
    for (const x of [540, 740]) this.add.rectangle(x, H / 2, 4, H, 0x1a0f0a, 0.8);
    if (fxOn()) {
      this.add.particles(0, 0, 'fx.mote', {
        x: { min: 300, max: 980 },
        y: { min: -10, max: 0 },
        lifespan: 2600,
        speedY: { min: 220, max: 320 },
        scale: { min: 0.4, max: 1 },
        tint: 0xffa060,
        frequency: 90,
        blendMode: 'ADD',
      });
    }
    this.layer = this.add.container(0, 0);
    const tex = this.textures.exists('token.chail') ? 'token.chail' : null;
    const body: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 34, 90, 22, 0x000000, 0.5)];
    if (tex) body.push(this.add.image(0, 0, tex).setDisplaySize(84, 84));
    else body.push(this.add.circle(0, 0, 42, 0xe0b26a));
    body.push(this.add.circle(0, 0, 44).setStrokeStyle(4, 0x8ec8ea));
    this.player = this.add.container(LANE_X[1], PLAYER_Y, body).setDepth(5);

    addText(this, 24, 20, `미니게임 「${MINIGAMES.MG03.name}」`, { size: 'heading', bold: true, color: COLORS.accent }).setDepth(10);
    this.hud = addText(this, 24, 70, '', { size: 'small', color: COLORS.text }).setDepth(10);
    this.add.rectangle(W - 60, 120, 16, 520, 0x2a1d16).setOrigin(0.5, 0).setStrokeStyle(1, COLORS.border).setDepth(10);
    this.bar = this.add.rectangle(W - 60, 640, 12, 0, COLORS.accentHex).setOrigin(0.5, 1).setDepth(10);
    addText(this, W - 60, 104, '대피로', { size: 'tiny', color: COLORS.silver, originX: 0.5, originY: 1 }).setDepth(10);
    addText(this, W / 2, H - 22, '왼쪽 절반 탭 = 왼쪽으로 · 오른쪽 절반 탭 = 오른쪽으로', { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 1 }).setDepth(10);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!this.running || over.length) return;
      this.shift(p.worldX < W / 2 ? -1 : 1);
    });
    this.input.keyboard?.on('keydown-LEFT', () => this.running && this.shift(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.running && this.shift(1));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown');
      this.input.keyboard?.off('keydown-LEFT');
      this.input.keyboard?.off('keydown-RIGHT');
    });
    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('tension');
    this.updateHud();
    introPanel(
      this,
      `「${MINIGAMES.MG03.name}」`,
      '종이 짧고 다급하게, 세 번 울렸다.\n불타는 마을을 지나 대피로까지 달려요. 그림자가 진 줄에는 기둥이 무너집니다.\n길에 쓰러진 사람에게 달려가면 구할 수 있어요. 같은 곳에 둘이면 — 한 명만.',
      () => {
        playSfx('bell.alarm');
        this.time.delayedCall(900, () => (this.running = true));
      },
    );
  }

  private shift(dir: -1 | 1): void {
    const before = this.g.lane;
    this.g.move(dir);
    if (this.g.lane === before) return;
    playSfx('step');
    this.tweens.add({ targets: this.player, x: LANE_X[this.g.lane], duration: 110, ease: 'Cubic.easeOut' });
  }

  update(_t: number, delta: number): void {
    if (!this.running) return;
    const happened = this.g.advance(Math.min(0.05, delta / 1000));
    for (const e of happened) this.react(e);
    this.drawEvents();
    this.bar.height = 520 * (this.g.dist / BELL.length);
    if (this.g.done) {
      this.running = false;
      this.time.delayedCall(600, () => this.finish());
    }
  }

  private drawEvents(): void {
    const d = this.g.dist;
    for (const e of this.g.events) {
      const ahead = e.at - d;
      let v = this.views.get(e);
      if (ahead > AHEAD || ahead < -3) {
        if (v) {
          v.destroy();
          this.views.delete(e);
        }
        continue;
      }
      if (!v) {
        v = this.makeView(e);
        this.views.set(e, v);
        this.layer.add(v);
      }
      v.y = PLAYER_Y - ahead * PX;
      if (e.kind === 'pillar') {
        const [shadow, beam] = v.list as [Phaser.GameObjects.Ellipse, Phaser.GameObjects.Rectangle];
        const warn = ahead <= BELL.warn;
        shadow.setAlpha(warn ? Math.min(0.75, 0.25 + (BELL.warn - ahead) / BELL.warn) : 0);
        const fall = ahead < 7;
        beam.setVisible(fall);
        if (fall) beam.y = -Math.max(0, ahead - 1) * 26;
      }
    }
  }

  private makeView(e: BellEvent): Phaser.GameObjects.Container {
    const x = LANE_X[e.lane];
    if (e.kind === 'pillar') {
      const shadow = this.add.ellipse(0, 0, 150, 44, 0x000000, 0);
      const beam = this.add.rectangle(0, 0, 150, 34, 0x6b4426).setStrokeStyle(3, 0xd2582a).setVisible(false);
      return this.add.container(x, 0, [shadow, beam]);
    }
    const ring = this.add.circle(0, 0, 34, 0x2b4a3a).setStrokeStyle(3, 0x9fd68a);
    const mark = addText(this, 0, 0, '!', { size: 'heading', bold: true, color: '#e9ffe0', originX: 0.5, originY: 0.5 });
    const name = addText(this, 0, 44, e.name ?? '', { size: 'tiny', color: COLORS.good, originX: 0.5 });
    return this.add.container(x, 0, [ring, mark, name]);
  }

  private react(e: BellEvent): void {
    const v = this.views.get(e);
    if (e.kind === 'person') {
      playSfx('pickup');
      this.floatText(`${josa(e.name ?? '누군가', '을')} 구했다`, COLORS.good);
      if (v) {
        this.views.delete(e);
        this.tweens.add({ targets: v, alpha: 0, scale: 0.4, x: W - 60, y: 140, duration: 400, onComplete: () => v.destroy() });
      }
    } else {
      playSfx('thud');
      this.floatText('쿵! 넘어졌다', COLORS.bad);
      if (fxOn()) this.cameras.main.shake(200, 0.01);
      this.tweens.add({ targets: this.player, angle: 18, duration: 120, yoyo: true });
    }
    this.updateHud();
  }

  private floatText(text: string, color: string): void {
    const t = addText(this, this.player.x, PLAYER_Y - 80, text, { size: 'small', bold: true, color, originX: 0.5, originY: 0.5 }).setDepth(12);
    this.tweens.add({ targets: t, y: t.y - 50, alpha: 0, delay: 300, duration: 700, onComplete: () => t.destroy() });
  }

  private updateHud(): void {
    this.hud.setText(`구한 사람 ${this.g.saved.length} · 넘어짐 ${this.g.hits}`);
  }

  private finish(): void {
    const r = this.g.result;
    const names = this.g.saved.map((e) => e.name).join(', ');
    resultPanel(this, `「${MINIGAMES.MG03.name}」 끝`, MINIGAMES.MG03.results[r], names ? `구한 사람: ${names}` : '아무도 구하지 못했다.', [
      ['계속', () => returnToStory(this, this.from, { result: r })],
    ]);
  }
}
