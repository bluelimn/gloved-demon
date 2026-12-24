import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { recordMinigame } from '../game/bookshelf';
import { GATE, GateGame, type GateEvent, type GateKind, type Walker } from '../minigame/gate';
import { fxOn, getOptions } from '../options';
import { MINIGAMES } from '../story/routes';
import { announceAchievements } from '../ui/achievementToast';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { floatNote, introPanel, resultPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const DEF = MINIGAMES.MG09;
const FIELD = { x: 110, w: 1060, top: 196, h: 470 };
const TOKEN = 62;
const PURPLE = 0xa478ff;
const LOOKS: Record<GateKind, string[]> = {
  scout: ['token.soldier'],
  refugee: ['token.elder_war', 'token.scout_b', 'token.orc_young', 'token.smith_old', 'token.orc_warrior'],
  child: ['token.old_soldier', 'token.escort'],
  grey: ['token.scout_a'],
};
const LABEL: Record<GateKind, string> = { scout: '정찰병', refugee: '피란민', child: '어린 징집병', grey: '회색 마족' };

interface Sprite {
  box: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Arc;
  face: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
  hood: Phaser.GameObjects.Container;
  glint: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
}

const sx = (x: number) => FIELD.x + x * FIELD.w;
const sy = (y: number) => FIELD.top + 34 + y * (FIELD.h - 34);

/** MG09 「결계 긋기」 화면(minigame/gate.ts): 손가락으로 둘러 그어 셈에 넣는다 */
export class GateScene extends Phaser.Scene {
  private g!: GateGame;
  private launch: { from?: SubFrom } = {};
  private running = false;
  private sprites = new Map<number, Sprite>();
  private barrier!: Phaser.GameObjects.Graphics;
  private lasso!: Phaser.GameObjects.Graphics;
  private path: Phaser.Math.Vector2[] = [];
  private bar!: Phaser.GameObjects.Rectangle;
  private ghost!: Phaser.GameObjects.Rectangle;
  private status!: Phaser.GameObjects.Text;
  private wave!: Phaser.GameObjects.Text;
  private shownWave = 0;

  constructor() {
    super('Gate');
  }

  create(data: { from?: SubFrom }): void {
    fitCamera(this);
    this.launch = { from: data?.from ?? 'story' };
    this.running = false;
    this.sprites = new Map();
    this.path = [];
    this.shownWave = 0;
    this.g = new GateGame(getOptions().difficulty);
    this.cameras.main.setBackgroundColor('#000000');
    const keys = [...new Set(Object.values(LOOKS).flat())];
    void loadAssets(this, ['bg.morhan_wall', ...keys]).then(() => this.build());
  }

  private build(): void {
    const back = this.textures.exists('bg.morhan_wall') ? 'bg.morhan_wall' : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x07060a, 0.62).setOrigin(0);
    this.add.rectangle(FIELD.x, FIELD.top, FIELD.w, FIELD.h, 0x16121a, 0.55).setOrigin(0).setStrokeStyle(1, 0x3a3046);
    addText(this, 40, 18, `미니게임 「${DEF.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    addText(this, 40, 68, '결계는 왕이 센 것만 막는다. 셈 밖의 것은 그냥 지나간다.', { size: 'small', color: COLORS.silver });
    addText(this, 880, 22, '결계', { size: 'small', bold: true, color: '#c8b0ff' });
    this.add.rectangle(940, 34, 300, 16, 0x1a1424).setOrigin(0, 0.5).setStrokeStyle(1, 0x4a3a66);
    this.ghost = this.add.rectangle(940, 34, 300, 10, PURPLE, 0.3).setOrigin(0, 0.5);
    this.bar = this.add.rectangle(940, 34, 300, 10, PURPLE).setOrigin(0, 0.5);
    this.add.rectangle(940 + 300 * (GATE.margin / 100), 34, 2, 20, 0xffffff, 0.6);
    this.status = addText(this, W - 40, 56, '', { size: 'tiny', color: COLORS.silver, originX: 1 });
    this.wave = addText(this, W / 2, FIELD.top + FIELD.h + 12, '', { size: 'small', bold: true, color: COLORS.quote, originX: 0.5 });
    addText(this, W / 2, H - 26, '손가락으로 둘러 그으면 셈에 넣는다(다시 두르면 뺀다) · 한 사람은 탭', { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 });
    this.barrier = this.add.graphics().setDepth(4);
    this.lasso = this.add.graphics().setDepth(8);
    for (const w of this.g.walkers) this.makeSprite(w);
    this.drawBarrier();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.running) return;
      this.path = [new Phaser.Math.Vector2(p.worldX, p.worldY)];
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.running || !this.path.length || !p.isDown) return;
      const last = this.path[this.path.length - 1];
      if (Phaser.Math.Distance.Between(last.x, last.y, p.worldX, p.worldY) < 8) return;
      this.path.push(new Phaser.Math.Vector2(p.worldX, p.worldY));
      this.drawLasso();
    });
    this.input.on('pointerup', () => this.closeLasso());
    this.input.on('pointerupoutside', () => this.closeLasso());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const e of ['pointerdown', 'pointermove', 'pointerup', 'pointerupoutside']) this.input.off(e);
    });
    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('tension');
    introPanel(
      this,
      `「${DEF.name}」`,
      `외성 문으로 사람들이 온다. 손가락으로 둘러 그으면 그 안의 이들이 셈에 든다(보랏빛 테).\n` +
        `셈 밖의 것은 결계를 그냥 지나간다 — 정찰병이 둘 지나가면 결계는 찢어진 것.\n` +
        `셈에 든 이를 밀어낼 때마다 결계가 얇아진다. 피란민과 아이까지 세면 남는 힘이 적다.\n` +
        `둘째 물결은 두건을 썼다. 정찰병은 이따금 칼날이 번쩍인다.`,
      () => (this.running = true),
    );
  }

  private makeSprite(w: Walker): void {
    const key = LOOKS[w.kind][w.look] ?? LOOKS[w.kind][0];
    const ring = this.add.circle(0, 0, TOKEN / 2 + 5).setStrokeStyle(2, 0x6a6470, 0.8);
    const face = this.textures.exists(key) ? this.add.image(0, 0, key).setDisplaySize(TOKEN, TOKEN) : this.add.circle(0, 0, TOKEN / 2, 0x7a6a5a);
    if (w.kind === 'grey' && face instanceof Phaser.GameObjects.Image) face.setTint(0xa0a0a8);
    const hoodG = this.add.graphics();
    hoodG.fillStyle(0x2e2620, 1).fillCircle(0, 0, TOKEN / 2 + 1);
    hoodG.fillStyle(0x120e0b, 1).fillEllipse(0, 6, TOKEN * 0.56, TOKEN * 0.5);
    hoodG.lineStyle(2, 0x4a3e32, 1).strokeCircle(0, 0, TOKEN / 2 + 1);
    const hood = this.add.container(0, 0, [hoodG]).setVisible(w.hooded);
    const glintG = this.add.graphics();
    glintG.fillStyle(0xffffff, 1).fillTriangle(-3, 0, 3, 0, 0, -16).fillTriangle(-3, 0, 3, 0, 0, 16).fillTriangle(0, -3, 0, 3, -16, 0).fillTriangle(0, -3, 0, 3, 16, 0);
    const glint = this.add.container(TOKEN / 2 - 6, -TOKEN / 2 + 8, [glintG]).setVisible(false);
    const label = addText(this, 0, TOKEN / 2 + 6, w.hooded ? '두건 쓴 이' : LABEL[w.kind], { size: 'tiny', color: COLORS.silver, originX: 0.5 });
    const box = this.add.container(sx(w.x), sy(1) + 40, [this.add.ellipse(0, TOKEN / 2, TOKEN, 14, 0x000000, 0.4), ring, face, hood, glint, label]).setVisible(false).setDepth(5);
    this.sprites.set(w.id, { box, ring, face, hood, glint, label });
  }

  private drawBarrier(): void {
    const t = this.g.thickness;
    this.barrier.clear();
    if (this.g.torn) {
      this.barrier.lineStyle(3, 0xe8463a, 0.6);
      for (let x = FIELD.x; x < FIELD.x + FIELD.w; x += 60) this.barrier.lineBetween(x, FIELD.top + (x % 120 ? -6 : 6), x + 30, FIELD.top);
      return;
    }
    this.barrier.fillStyle(PURPLE, 0.12 + 0.18 * t).fillRect(FIELD.x, FIELD.top - 10, FIELD.w, 20);
    this.barrier.lineStyle(2 + 8 * t, PURPLE, 0.45 + 0.5 * t).lineBetween(FIELD.x, FIELD.top, FIELD.x + FIELD.w, FIELD.top);
  }

  private drawLasso(): void {
    this.lasso.clear();
    if (this.path.length < 2) return;
    this.lasso.lineStyle(4, PURPLE, 0.9);
    this.lasso.strokePoints(this.path, false);
  }

  /** 손을 뗐다: 둘러 그은 선이면 그 안, 짧으면 가장 가까운 한 사람 */
  private closeLasso(): void {
    const path = this.path;
    this.path = [];
    this.lasso.clear();
    if (!this.running || !path.length) return;
    let length = 0;
    for (let i = 1; i < path.length; i++) length += path[i - 1].distance(path[i]);
    const live = this.g.walkers.filter((w) => w.state === 'walk');
    let ids: number[] = [];
    if (length > 90 && path.length >= 6) {
      const poly = new Phaser.Geom.Polygon(path);
      ids = live.filter((w) => poly.contains(sx(w.x), sy(w.y))).map((w) => w.id);
    } else {
      const p = path[path.length - 1];
      const near = live.map((w) => ({ w, d: Phaser.Math.Distance.Between(p.x, p.y, sx(w.x), sy(w.y)) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < TOKEN * 0.8) ids = [near.w.id];
    }
    const changed = this.g.toggle(ids);
    if (!changed.length) return;
    playSfx(changed.some((w) => w.counted) ? 'crest' : 'ui.back', { volume: 0.6 });
    for (const w of changed) this.paint(w);
  }

  private paint(w: Walker): void {
    const s = this.sprites.get(w.id)!;
    s.ring.setStrokeStyle(w.counted ? 5 : 2, w.counted ? PURPLE : w.kind === 'grey' ? 0xc8c8d0 : 0x6a6470, w.counted ? 1 : 0.8);
    s.hood.setVisible(w.hooded);
    if (!w.hooded) s.label.setText(LABEL[w.kind]);
  }

  update(_t: number, delta: number): void {
    if (!this.running) return;
    const events = this.g.advance(delta / 1000);
    for (const w of this.g.walkers) {
      if (w.state !== 'walk') continue;
      const s = this.sprites.get(w.id)!;
      s.box.setPosition(sx(w.x), sy(w.y));
      s.glint.setVisible(this.g.glinting(w));
      if (w.kind === 'grey' && !w.counted) s.ring.setStrokeStyle(2, 0xc8c8d0, 0.5 + 0.4 * Math.sin(this.g.time * 5));
    }
    for (const e of events) this.react(e);
    const waveNow = this.g.time >= this.g.wave2 ? 2 : 1;
    if (waveNow !== this.shownWave) {
      this.shownWave = waveNow;
      this.wave.setText(waveNow === 1 ? '첫 물결' : '둘째 물결 — 두건을 썼다. 칼날이 번쩍이는 이를 보라');
      if (waveNow === 2) playSfx('bell.alarm', { volume: 0.4 });
    }
    // 옅은 막대 = 지금 힘, 진한 막대 = 지금 셈 안의 이들을 다 밀어내면 남을 힘
    this.ghost.setSize(300 * this.g.thickness, 10);
    this.bar.setSize((300 * Math.max(0, this.g.forecast)) / 100, 10);
    this.status.setText(`셈 안 ${this.g.countedNow} · 지나간 정찰병 ${this.g.breach} / 2`);
    if (this.g.done) {
      this.running = false;
      this.drawBarrier();
      this.time.delayedCall(1100, () => this.finish());
    }
  }

  private react(e: GateEvent): void {
    if (e.what === 'torn') {
      playSfx('crit');
      if (fxOn()) this.cameras.main.shake(300, 0.01);
      this.drawBarrier();
      this.float(W / 2, FIELD.top + 40, '결계가 찢어졌다', COLORS.bad);
      return;
    }
    const w = this.g.walkers[e.id];
    const s = this.sprites.get(e.id)!;
    if (e.what === 'enter') {
      s.box.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: s.box, alpha: 1, duration: 400 });
      return;
    }
    this.paint(w);
    s.glint.setVisible(false);
    if (e.what === 'held') {
      playSfx('hit', { volume: 0.7 });
      const flash = this.add.rectangle(sx(w.x), FIELD.top, 120, 26, PURPLE, 0.7).setDepth(6);
      this.tweens.add({ targets: flash, alpha: 0, scaleX: 1.6, duration: 400, onComplete: () => flash.destroy() });
      this.drawBarrier();
    } else if (e.what === 'turned') {
      if (w.kind !== 'scout') this.float(sx(w.x), sy(0) - 10, w.kind === 'grey' ? '회색 마족이 밀려났다' : '문 밖으로 밀려났다', COLORS.silver);
      this.drawBarrier();
      this.tweens.add({ targets: s.box, y: s.box.y + 70, alpha: 0.25, duration: 900, ease: 'Cubic.easeOut' });
    } else {
      if (e.what === 'breach') {
        playSfx('warn');
        this.float(sx(w.x), sy(0) - 10, '정찰병이 지나갔다!', COLORS.bad);
      } else if (w.kind === 'grey') this.float(sx(w.x), sy(0) - 10, '회색 마족이 들어왔다', '#d8d8e0');
      this.tweens.add({ targets: s.box, y: FIELD.top - 60, alpha: 0, duration: 700 });
    }
  }

  private float(x: number, y: number, text: string, color: string): void {
    floatNote(this, x, y - 14, text, color, 1100);
  }

  private finish(): void {
    const r = this.g.result;
    const grey = this.g.greyIn ? 1 : 0;
    recordMinigame('MG09', r);
    announceAchievements(this);
    resultPanel(
      this,
      `「${DEF.name}」 끝`,
      DEF.results[r],
      `지나간 정찰병 ${this.g.breach} · 문 밖에 밀려난 피란민 · 아이 ${this.g.shut} · 남은 결계 ${Math.round(this.g.strength)}\n회색 마족은 ${grey ? '셈 밖에 남아, 문 안으로 들어왔다' : '셈에 들어, 문 밖으로 밀려났다'}.`,
      [['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r, extra: { grey } })]],
    );
  }
}
