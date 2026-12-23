import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { BELL, BellGame, type BellEvent, type BellHappening } from '../minigame/bell';
import { fxOn, getOptions, setOptions } from '../options';
import { MINIGAMES } from '../story/routes';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { josa } from '../ui/josa';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { introPanel, resultPanel } from './minigameUi';
import { announceAchievements } from '../ui/achievementToast';
import { recordMinigame } from '../game/bookshelf';
import { offStory, quitSub, returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const LANE_X = [440, 640, 840];
const PLAYER_Y = 600;
/** 1m 를 화면 몇 px 로 그릴까 */
const PX = 15;
const AHEAD = 40;

interface Launch {
  from?: SubFrom;
  /** 이번 이야기에서 진 횟수(두 번 지면 「이야기」 난이도를 권한다) */
  losses?: number;
}

/**
 * MG03 「두 번째 종」 화면: 불타는 밤 마을을 아래에서 위로 달린다(길이 내려온다).
 * 화면 왼쪽 절반을 탭하면 왼쪽 줄, 오른쪽 절반이면 오른쪽 줄로.
 * 붉은 테두리 = 불길에 갇힌 사람(구한다), 초록 → = 스스로 피할 수 있는 사람(가면 실랑이로 멈춘다).
 * 아래에서 불길이 쫓아온다 — 닿으면 처음부터.
 */
export class BellScene extends Phaser.Scene {
  private g!: BellGame;
  private launch: Launch = {};
  private running = false;
  private player!: Phaser.GameObjects.Container;
  private layer!: Phaser.GameObjects.Container;
  private views = new Map<BellEvent, Phaser.GameObjects.Container>();
  private hud!: Phaser.GameObjects.Text;
  private bar!: Phaser.GameObjects.Rectangle;
  private fireWall!: Phaser.GameObjects.Container;
  private fireBar!: Phaser.GameObjects.Rectangle;
  private fireText!: Phaser.GameObjects.Text;
  private danger!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Bell');
  }

  create(data: Launch): void {
    fitCamera(this);
    this.launch = { from: data?.from ?? 'story', losses: data?.losses ?? 0 };
    this.running = false;
    this.views = new Map();
    this.g = new BellGame(getOptions().difficulty);
    this.cameras.main.setBackgroundColor('#120806');
    void loadAssets(this, ['token.chail', 'map.mg03_street', 'prop.beam', 'prop.firecart', 'prop.blaze']).then(() => this.build());
  }

  /** 달린 거리만큼 내려오는 길 그림(화면 그림 U07). 한 장씩 위아래로 뒤집어 이어 붙여 이음매를 감춘다 */
  private street: Phaser.GameObjects.Image[] = [];
  private streetH = 0;

  private scrollStreet(): void {
    if (!this.street.length) return;
    const o = (this.g.dist * PX) % (this.streetH * 2);
    this.street.forEach((img, i) => img.setY(o - (2 - i) * this.streetH));
  }

  private build(): void {
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x2a0c06, 0x2a0c06, 0x0c0504, 0x0c0504, 1).fillRect(0, 0, W, H);
    this.street = [];
    if (this.textures.exists('map.mg03_street')) {
      // 그림 속 길(가로 가운데 약 40%)이 세 줄(350~930)에 오도록 너비 1450 으로 편다
      const tex = this.textures.get('map.mg03_street').getSourceImage() as { width: number; height: number };
      const s = 1450 / tex.width;
      this.streetH = tex.height * s;
      this.street = [false, true, false].map((flip) => this.add.image(W / 2, 0, 'map.mg03_street').setOrigin(0.5, 0).setScale(s).setFlipY(flip));
      this.scrollStreet();
      for (const x of [540, 740]) this.add.rectangle(x, H / 2, 3, H, 0x1a0f0a, 0.3);
    } else {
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
    }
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

    // 뒤쫓는 불길(아래쪽): 가까워질수록 위로 올라온다
    const wall: Phaser.GameObjects.GameObject[] = [];
    wall.push(this.add.rectangle(640, 70, 720, 90, 0x9a2a0a, 0.95));
    if (this.textures.exists('prop.blaze')) {
      // 화면 그림 U08의 큰 불길을 한 줄로
      for (let i = 0; i < 7; i++) {
        const f = this.add.image(330 + i * 105, 40, 'prop.blaze').setOrigin(0.5, 0.8).setDisplaySize(170, 170).setFlipX(i % 2 === 1);
        wall.push(f);
        if (fxOn()) this.tweens.add({ targets: f, scaleY: f.scaleY * 1.18, duration: 240 + i * 37, yoyo: true, repeat: -1 });
      }
    } else {
      for (let i = 0; i < 9; i++) {
        const f = this.add.triangle(330 + i * 78, 0, 0, 60, 39, -40 - (i % 3) * 18, 78, 60, i % 2 ? 0xff7a2a : 0xd2401a, 0.92);
        wall.push(f);
        if (fxOn()) this.tweens.add({ targets: f, scaleY: 1.25, duration: 220 + i * 37, yoyo: true, repeat: -1 });
      }
    }
    this.fireWall = this.add.container(0, H + 120, wall).setDepth(6);
    this.danger = this.add.rectangle(0, 0, W, H, 0xff3a1a, 0).setOrigin(0).setDepth(7);

    const tex = this.textures.exists('token.chail') ? 'token.chail' : null;
    const body: Phaser.GameObjects.GameObject[] = [this.add.ellipse(0, 34, 90, 22, 0x000000, 0.5)];
    if (tex) body.push(this.add.image(0, 0, tex).setDisplaySize(84, 84));
    else body.push(this.add.circle(0, 0, 42, 0xe0b26a));
    body.push(this.add.circle(0, 0, 44).setStrokeStyle(4, 0x8ec8ea));
    this.player = this.add.container(LANE_X[1], PLAYER_Y, body).setDepth(5);

    addText(this, 24, 20, `미니게임 「${MINIGAMES.MG03.name}」`, { size: 'heading', bold: true, color: COLORS.accent }).setDepth(10);
    this.hud = addText(this, 24, 70, '', { size: 'small', color: COLORS.text, lineSpacing: 6 }).setDepth(10);
    // 오른쪽: 대피로까지 · 왼쪽: 불길까지
    this.add.rectangle(W - 60, 120, 16, 480, 0x2a1d16).setOrigin(0.5, 0).setStrokeStyle(1, COLORS.border).setDepth(10);
    this.bar = this.add.rectangle(W - 60, 600, 12, 0, COLORS.accentHex).setOrigin(0.5, 1).setDepth(10);
    addText(this, W - 60, 104, '대피로', { size: 'tiny', color: COLORS.silver, originX: 0.5, originY: 1 }).setDepth(10);
    this.add.rectangle(60, 220, 16, 380, 0x2a1d16).setOrigin(0.5, 0).setStrokeStyle(1, COLORS.border).setDepth(10);
    this.fireBar = this.add.rectangle(60, 600, 12, 380, 0x9fd68a).setOrigin(0.5, 1).setDepth(10);
    this.fireText = addText(this, 60, 204, '불길', { size: 'tiny', color: COLORS.silver, originX: 0.5, originY: 1 }).setDepth(10);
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
    const total = this.g.trappedTotal;
    introPanel(
      this,
      `「${MINIGAMES.MG03.name}」`,
      `종이 짧고 다급하게, 세 번 울렸다. 불타는 마을을 지나 대피로까지 달려요.\n` +
        `붉은 테두리 = 불길에 갇힌 사람(${total}명). 그 줄로 달려가면 구한다. ${BELL.fair}명 이상, ${BELL.best}명이면 최고.\n` +
        `초록 → = 스스로 피할 수 있는 사람. 그쪽으로 가면 실랑이하느라 멈추고, 반대쪽 사람을 놓친다.\n` +
        `뒤에서 불길이 쫓아온다. 기둥에 넘어지거나 멈추면 가까워지고 — 닿으면 처음부터.`,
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
    this.tweens.add({ targets: this.player, x: LANE_X[this.g.lane], duration: 100, ease: 'Cubic.easeOut' });
  }

  update(_t: number, delta: number): void {
    if (!this.running) return;
    const happened = this.g.advance(Math.min(0.05, delta / 1000));
    for (const h of happened) this.react(h);
    this.scrollStreet();
    this.drawEvents();
    this.drawFire();
    this.bar.height = 480 * (this.g.dist / BELL.length);
    if (this.g.failed) {
      this.running = false;
      this.burn();
    } else if (this.g.done) {
      this.running = false;
      this.time.delayedCall(600, () => this.finish());
    }
  }

  private drawFire(): void {
    const gap = this.g.gap;
    const k = Math.max(0, Math.min(1, gap / this.g.maxGap));
    this.fireBar.height = 380 * k;
    this.fireBar.setFillStyle(k > 0.5 ? 0x9fd68a : k > 0.25 ? 0xf0c56c : 0xe8664a);
    this.fireText.setText(`불길 ${Math.ceil(gap)}m`);
    // 화면에서는 가까울수록 빠르게 올라온다(멀면 화면 밖)
    this.fireWall.y = PLAYER_Y + 30 + gap * 7;
    this.danger.setAlpha(gap < 9 ? (0.22 * (9 - gap)) / 9 + 0.05 * Math.sin(this.time.now / 90) : 0);
  }

  private drawEvents(): void {
    const d = this.g.dist;
    for (const e of this.g.events) {
      const ahead = e.at - d;
      let v = this.views.get(e);
      const visible = e.kind === 'person' ? ahead <= AHEAD : ahead <= this.g.warnFor(e);
      if (!visible || ahead < -3) {
        if (v && ahead < -3) {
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
        const [shadow, beam] = v.list as [Phaser.GameObjects.Ellipse, Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle];
        const warn = this.g.warnFor(e);
        shadow.setAlpha(Math.min(0.8, 0.3 + (warn - ahead) / warn));
        const fall = ahead < 7;
        beam.setVisible(fall);
        if (fall) beam.y = -Math.max(0, ahead - 1) * 26;
      } else if (e.kind === 'cart') {
        v.angle = Math.sin(this.time.now / 70) * 4;
      }
    }
  }

  private makeView(e: BellEvent): Phaser.GameObjects.Container {
    const x = LANE_X[e.lane];
    if (e.kind === 'pillar') {
      const shadow = this.add.ellipse(0, 0, 150, 44, 0x000000, 0);
      const beam = this.textures.exists('prop.beam')
        ? this.add.image(0, 0, 'prop.beam').setDisplaySize(190, 190).setVisible(false)
        : this.add.rectangle(0, 0, 150, 34, 0x6b4426).setStrokeStyle(3, 0xd2582a).setVisible(false);
      return this.add.container(x, 0, [shadow, beam]);
    }
    if (e.kind === 'cart') {
      const art = this.textures.exists('prop.firecart');
      const parts: Phaser.GameObjects.GameObject[] = art
        ? [this.add.ellipse(0, 40, 150, 30, 0x000000, 0.5), this.add.image(0, 0, 'prop.firecart').setDisplaySize(170, 170)]
        : [
            this.add.ellipse(0, 26, 140, 30, 0x000000, 0.5),
            this.add.rectangle(0, 0, 120, 56, 0x5a3a22).setStrokeStyle(3, 0xd2582a),
            this.add.circle(-44, 28, 14, 0x2a1d16).setStrokeStyle(2, 0x8a6a4a),
            this.add.circle(44, 28, 14, 0x2a1d16).setStrokeStyle(2, 0x8a6a4a),
            this.add.triangle(0, -38, -50, 20, 0, -34, 50, 20, 0xff7a2a, 0.9),
          ];
      parts.push(addText(this, 0, art ? -92 : -76, '불수레!', { size: 'tiny', bold: true, color: '#ffb080', originX: 0.5, originY: 0.5 }));
      return this.add.container(x, 0, parts);
    }
    if (e.trapped) {
      const parts: Phaser.GameObjects.GameObject[] = [
        this.add.triangle(-26, -30, 0, 22, 10, -6, 20, 22, 0xff7a2a, 0.9),
        this.add.triangle(24, -28, 0, 22, 9, -2, 18, 22, 0xff9a40, 0.9),
        this.add.circle(0, 0, 36, 0x5a1a10).setStrokeStyle(4, 0xff7a4a),
        addText(this, 0, 0, '!', { size: 'heading', bold: true, color: '#ffe0c8', originX: 0.5, originY: 0.5 }),
        addText(this, 0, 44, e.name ?? '', { size: 'tiny', bold: true, color: '#ffb080', originX: 0.5 }),
      ];
      return this.add.container(x, 0, parts);
    }
    const parts: Phaser.GameObjects.GameObject[] = [
      this.add.circle(0, 0, 32, 0x1f2e1c).setStrokeStyle(3, 0x9fd68a),
      addText(this, 0, 0, '→', { size: 'body', bold: true, color: '#cfeec0', originX: 0.5, originY: 0.5 }),
      addText(this, 0, 40, e.name ?? '', { size: 'tiny', color: COLORS.good, originX: 0.5 }),
      addText(this, 0, 60, '(스스로 피함)', { size: 'tiny', color: COLORS.dim, originX: 0.5 }),
    ];
    return this.add.container(x, 0, parts);
  }

  private react({ e, outcome }: BellHappening): void {
    const v = this.views.get(e);
    if (outcome === 'saved') {
      playSfx('pickup');
      this.floatText(`${josa(e.name ?? '누군가', '을')} 구했다`, COLORS.good);
      if (v) {
        this.views.delete(e);
        this.tweens.add({ targets: v, alpha: 0, scale: 0.4, x: W - 60, y: 140, duration: 400, onComplete: () => v.destroy() });
      }
    } else if (outcome === 'wrong') {
      playSfx('ui.back');
      this.floatText('「괜찮아요, 혼자 갈 수 있어요!」 — 시간만 버렸다', COLORS.quote);
      this.tweens.add({ targets: this.player, scaleX: 0.9, scaleY: 1.1, duration: 140, yoyo: true, repeat: 2 });
    } else {
      playSfx('thud');
      this.floatText(e.kind === 'cart' ? '불수레에 부딪혔다!' : '쿵! 넘어졌다', COLORS.bad);
      if (fxOn()) this.cameras.main.shake(200, 0.01);
      this.tweens.add({ targets: this.player, angle: 18, duration: 120, yoyo: true });
    }
    this.updateHud();
  }

  private floatText(text: string, color: string): void {
    const t = addText(this, this.player.x, PLAYER_Y - 90, text, { size: 'small', bold: true, color, originX: 0.5, originY: 0.5 }).setDepth(12);
    this.tweens.add({ targets: t, y: t.y - 50, alpha: 0, delay: 400, duration: 800, onComplete: () => t.destroy() });
  }

  private updateHud(): void {
    const n = this.g.saved.length;
    const goal = n >= BELL.best ? '최고!' : n >= BELL.fair ? `목표 달성 · ${BELL.best}명이면 최고` : `목표 ${BELL.fair}명`;
    this.hud.setText(`구한 사람 ${n} / ${this.g.trappedTotal}  (${goal})\n넘어짐 ${this.g.hits} · 실랑이 ${this.g.wrong.length}`);
  }

  /** 불길에 따라잡혔다: 처음부터(두 번 지면 「이야기」 난이도를 권한다) */
  private burn(): void {
    playSfx('lose');
    if (fxOn()) this.cameras.main.shake(400, 0.014);
    this.tweens.add({ targets: this.fireWall, y: PLAYER_Y - 60, duration: 500 });
    const losses = (this.launch.losses ?? 0) + 1;
    const restart = (patch?: () => void) => () => {
      patch?.();
      this.scene.restart({ ...this.launch, losses });
    };
    this.time.delayedCall(700, () => {
      const root = this.add.container(0, 0).setDepth(60);
      root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive());
      root.add(addPanel(this, W / 2, H / 2, 760, 380, { alpha: 0.97, stroke: 0xe8664a, strokeWidth: 3, tint: 0xf0a090 }));
      root.add(addText(this, W / 2, H / 2 - 140, '불길에 휩싸였다', { size: 'heading', bold: true, color: COLORS.bad, originX: 0.5 }));
      root.add(
        addText(this, W / 2, H / 2 - 70, `구한 사람 ${this.g.saved.length}명 · 넘어짐 ${this.g.hits} · 실랑이 ${this.g.wrong.length}\n멈추지 말고, 갇힌 사람(붉은 테두리)에게만.`, {
          size: 'small',
          color: COLORS.silver,
          originX: 0.5,
          align: 'center',
          lineSpacing: 8,
        }),
      );
      const buttons: Array<[string, () => void]> = [['다시 달리기', restart()]];
      if (losses >= 2 && getOptions().difficulty !== 'story') buttons.push(['「이야기」 난이도로 다시', restart(() => setOptions({ difficulty: 'story' }))]);
      if (offStory(this.launch.from)) buttons.push(['그만두기', () => quitSub(this, this.launch.from)]);
      buttons.forEach(([label, tap], i) => {
        const x = W / 2 + (i - (buttons.length - 1) / 2) * 250;
        root.add(addButton(this, x, H / 2 + 110, label, tap, { width: 230, height: 60, highlight: i === 0 }));
      });
    });
  }

  private finish(): void {
    const r = this.g.result;
    recordMinigame('MG03', r);
    announceAchievements(this);
    const warriors = this.g.warriors;
    const saved = this.g.saved.map((e) => e.name).join(', ');
    const missed = this.g.missed.map((e) => e.name).join(', ');
    const lines = [
      saved ? `구한 사람: ${saved}` : '아무도 구하지 못했다.',
      missed ? `놓친 사람: ${missed}` : '',
      `대피로에서 함께 싸울 늙은 전사: ${warriors}명`,
    ].filter(Boolean);
    resultPanel(this, `「${MINIGAMES.MG03.name}」 끝`, MINIGAMES.MG03.results[r], lines.join('\n'), [
      ['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r, extra: { warriors, saved: this.g.savedMask } })],
    ]);
  }
}
