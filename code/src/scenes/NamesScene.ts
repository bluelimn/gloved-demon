import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { recordMinigame } from '../game/bookshelf';
import { NamesGame, REFUGEES, type Kin, type Refugee } from '../minigame/names';
import { fxOn, getOptions } from '../options';
import { MINIGAMES } from '../story/routes';
import { announceAchievements } from '../ui/achievementToast';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { introPanel, resultPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const DEF = MINIGAMES.MG07;
const CARD = { w: 236, h: 220, gap: 22, top: 222 };
const ROWS_Y = [CARD.top + CARD.h / 2, CARD.top + CARD.h * 1.5 + CARD.gap];
const X0 = (W - (CARD.w * 4 + CARD.gap * 3)) / 2 + CARD.w / 2;

/** 종족마다 얼굴 · 옷 색 */
const SKIN: Record<Kin, { face: number; cloth: number }> = {
  demon: { face: 0xb98f7c, cloth: 0x5a4a5e },
  orc: { face: 0x7d9460, cloth: 0x5c4a36 },
  elf: { face: 0xe0c7a6, cloth: 0x4a6450 },
  dwarf: { face: 0xc8966e, cloth: 0x6a4a3a },
  hobbit: { face: 0xdcb48e, cloth: 0x7a6440 },
  scaled: { face: 0x86a894, cloth: 0x4a5560 },
};

interface Card {
  who: Refugee;
  box: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  figure: Phaser.GameObjects.Container;
  plate: Phaser.GameObjects.Container;
  plateText: Phaser.GameObjects.Text;
  busy: boolean;
}

/** 칸 번호 → 화면 자리 */
const seatXY = (seat: number) => ({ x: X0 + (seat % 4) * (CARD.w + CARD.gap), y: ROWS_Y[Math.floor(seat / 4)] });

/** MG07 「이름 부르기」 화면(minigame/names.ts): 듣고 → 자리가 섞이면 → 불리는 이름의 주인을 짚는다. 실패가 없다. */
export class NamesScene extends Phaser.Scene {
  private g!: NamesGame;
  private launch: { from?: SubFrom } = {};
  private running = false;
  private cards = new Map<string, Card>();
  private prompt!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private lock = 0;

  constructor() {
    super('Names');
  }

  create(data: { from?: SubFrom }): void {
    fitCamera(this);
    this.launch = { from: data?.from ?? 'story' };
    this.running = false;
    this.cards = new Map();
    this.lock = 0;
    this.g = new NamesGame(getOptions().difficulty);
    this.cameras.main.setBackgroundColor('#000000');
    void loadAssets(this, ['bg.cart_road']).then(() => this.build());
  }

  private build(): void {
    const back = this.textures.exists('bg.cart_road') ? 'bg.cart_road' : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.66).setOrigin(0);
    addText(this, 40, 24, `미니게임 「${DEF.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    addText(this, 40, 74, '부르면 돌아보는 이름이, 아직 저마다에게 남아 있었다.', { size: 'small', color: COLORS.silver });
    this.status = addText(this, W - 40, 34, '', { size: 'small', color: COLORS.text, originX: 1 });
    this.prompt = addText(this, W / 2, 140, '', { size: 'heading', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 });
    this.sub = addText(this, W / 2, 184, '', { size: 'small', color: COLORS.silver, originX: 0.5, originY: 0.5 });
    this.hintText = addText(this, W / 2, H - 34, '', { size: 'small', color: COLORS.dim, originX: 0.5, originY: 0.5 });

    this.g.seats.forEach((id, seat) => this.makeCard(REFUGEES.find((r) => r.id === id)!, seat));

    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!this.running || over.length) return;
      this.onPhase(this.g.skip());
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input.off('pointerdown'));
    this.cameras.main.fadeIn(400, 0, 0, 0);
    playBgm('village');
    const hard = getOptions().difficulty === 'hard';
    introPanel(
      this,
      `「${DEF.name}」`,
      `행렬의 여덟이 차례로 제 이름을 말해요. 생김새와 함께 외워 두세요.${hard ? '' : '\n다 들으면 잠깐 모두의 이름이 함께 보여요.'}\n` +
        `그다음 자리가 섞이고, 이름이 하나씩 불려요. 그 이름의 주인을 짚어요.\n틀리면 그 사람이 고개를 돌려요. 실패는 없어요 — 덜 엇갈릴수록 좋아요.`,
      () => {
        this.running = true;
        this.showSpeaker();
      },
    );
  }

  private makeCard(who: Refugee, seat: number): void {
    const { x, y } = seatXY(seat);
    const frame = this.add.rectangle(0, 0, CARD.w, CARD.h, 0x1d1813, 0.94).setStrokeStyle(2, COLORS.border).setInteractive({ useHandCursor: true });
    const figure = this.drawFigure(who);
    figure.setPosition(0, -14);
    const trait = addText(this, 0, CARD.h / 2 - 54, who.trait, { size: 'small', color: COLORS.text, originX: 0.5, align: 'center', wrap: CARD.w - 24, lineSpacing: 4 });
    const plateBg = this.add.rectangle(0, 0, CARD.w - 40, 36, 0x2c2216, 0.96).setStrokeStyle(2, COLORS.accentHex);
    const plateText = addText(this, 0, 0, who.name, { size: 'body', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 });
    const plate = this.add.container(0, -CARD.h / 2 + 24, [plateBg, plateText]).setVisible(false);
    const box = this.add.container(x, y, [frame, figure, trait, plate]);
    const card: Card = { who, box, frame, figure, plate, plateText, busy: false };
    frame.on('pointerdown', () => this.tapCard(card));
    this.cards.set(who.id, card);
  }

  /** 종족과 생김새를 도형으로: 어깨 · 얼굴 · 종족 표시 · 생김새 하나 */
  private drawFigure(who: Refugee): Phaser.GameObjects.Container {
    const { face, cloth } = SKIN[who.kin];
    const g = this.add.graphics();
    const small = who.id === 'piko';
    const s = small ? 0.8 : 1;
    const headY = small ? -2 : -10;
    // 등에 진 것(어깨 뒤)
    if (who.id === 'molly') g.fillStyle(0x2a2a2a, 1).fillCircle(34, 14, 24).fillStyle(0x4a4a4a, 1).fillRect(12, -4, 44, 6);
    if (who.id === 'siel') g.fillStyle(0x6a4a2a, 1).fillRect(-46, -34, 12, 64);
    // 어깨
    g.fillStyle(cloth, 1).fillEllipse(0, 44, 112 * s, 56 * s);
    if (who.id === 'gurt') g.fillStyle(0x1d1813, 1).fillRect(28, 26, 40, 50);
    if (who.id === 'nera') g.fillStyle(0xe8d8c0, 1).fillCircle(-34, 20, 15).fillStyle(face, 1).fillCircle(-34, 16, 9);
    // 종족 표시(얼굴 뒤)
    if (who.kin === 'elf') g.fillStyle(face, 1).fillTriangle(-30, headY - 6, -48, headY - 24, -26, headY + 6).fillTriangle(30, headY - 6, 48, headY - 24, 26, headY + 6);
    if (who.kin === 'hobbit') {
      g.fillStyle(0x6a4a2a, 1);
      for (const [hx, hy] of [[-22, -28], [-8, -36], [8, -36], [22, -28], [-28, -14], [28, -14]]) g.fillCircle(hx, headY + hy + 8, 11);
    }
    // 얼굴
    g.fillStyle(face, 1).fillCircle(0, headY, 30 * s);
    if (who.kin === 'demon') {
      g.fillStyle(0x3a2e2e, 1);
      g.fillTriangle(-18 * s, headY - 22 * s, -30 * s, headY - 52 * s, -8 * s, headY - 26 * s);
      // 오스크: 오른쪽 뿔 끝이 부러졌다
      if (who.id === 'osk') g.fillTriangle(18, headY - 22, 24, headY - 36, 8, headY - 26).lineStyle(2, 0xd8c8b0, 1).lineBetween(16, headY - 37, 27, headY - 34);
      else g.fillTriangle(18 * s, headY - 22 * s, 30 * s, headY - 52 * s, 8 * s, headY - 26 * s);
    }
    if (who.kin === 'orc') g.fillStyle(0xf0e8d0, 1).fillTriangle(-12, headY + 16, -8, headY + 2, -4, headY + 16).fillTriangle(12, headY + 16, 8, headY + 2, 4, headY + 16);
    if (who.kin === 'dwarf') g.fillStyle(0x8a6a4a, 1).fillTriangle(-26, headY + 4, 26, headY + 4, 0, headY + 46);
    if (who.kin === 'scaled') {
      g.fillStyle(0x4a7a64, 1);
      for (const [sx, sy] of [[-10, -20], [0, -24], [10, -20], [-5, -14], [5, -14]]) g.fillCircle(sx, headY + sy, 4);
    }
    // 눈(드워프 토름은 붕대)
    if (who.id === 'torm') g.fillStyle(0xe8e0d0, 1).fillRect(-30, headY - 8, 60, 10);
    else g.fillStyle(0x1a1410, 1).fillCircle(-10 * s, headY - 2, 3.5).fillCircle(10 * s, headY - 2, 3.5);
    if (who.id === 'piko') g.fillStyle(0x3a2a1e, 1).fillRect(-30, 62, 18, 8);
    return this.add.container(0, 0, [g]);
  }

  private showSpeaker(): void {
    const hard = getOptions().difficulty === 'hard';
    const id = this.g.seats[this.g.speaking];
    const who = REFUGEES.find((r) => r.id === id)!;
    this.cards.forEach((c) => {
      const now = c.who.id === id;
      c.frame.setStrokeStyle(now ? 4 : 2, now ? COLORS.majorHex : COLORS.border);
      if (now) c.plate.setVisible(true);
      else if (hard) c.plate.setVisible(false);
    });
    const card = this.cards.get(id)!;
    this.tweens.add({ targets: card.figure, y: -22, duration: 160, yoyo: true });
    this.prompt.setText(`「…${who.name}.」`);
    this.sub.setText(`${who.trait} — 차일이 이름을 묻자, 한참 만에 대답했다`);
    this.status.setText(`들은 이름 ${this.g.speaking + 1} / ${REFUGEES.length}`);
    this.hintText.setText('빈 곳을 탭하면 다음 사람');
    playSfx('ui.page', { volume: 0.6 });
  }

  private showReview(): void {
    this.cards.forEach((c) => {
      c.plate.setVisible(true);
      c.frame.setStrokeStyle(2, COLORS.border);
    });
    this.prompt.setText('모두의 이름');
    this.sub.setText('곧 자리가 섞인다. 얼굴과 이름을 한 번 더.');
    this.hintText.setText('빈 곳을 탭하면 바로 시작');
  }

  private startCall(): void {
    this.lock = 0.9;
    this.cards.forEach((c) => {
      c.plate.setVisible(false);
      c.frame.setStrokeStyle(2, COLORS.border);
    });
    this.prompt.setText('행렬이 자리를 옮긴다…');
    this.sub.setText('');
    this.hintText.setText('');
    playSfx('step');
    this.g.seats.forEach((id, seat) => {
      const { x, y } = seatXY(seat);
      this.tweens.add({ targets: this.cards.get(id)!.box, x, y, duration: 700, ease: 'Cubic.easeInOut', delay: seat * 30 });
    });
    this.time.delayedCall(900, () => this.showCall());
  }

  private showCall(): void {
    const who = this.g.calling;
    if (!who) return;
    this.prompt.setText(`「${who.name}!」`);
    this.sub.setText('불렀다. 누가 돌아볼까?');
    this.refreshStatus();
    this.hintText.setText('이름의 주인을 짚는다');
  }

  private refreshStatus(): void {
    this.status.setText(`찾은 이름 ${this.g.found.size} / ${REFUGEES.length} · 엇갈림 ${this.g.wrong}`);
    const hint = this.g.hint;
    this.cards.forEach((c) => {
      if (this.g.found.has(c.who.id)) return;
      const lit = hint !== null && this.g.seats[hint] === c.who.id;
      c.frame.setStrokeStyle(lit ? 4 : 2, lit ? 0x9fd68a : COLORS.border);
    });
    if (hint !== null) this.sub.setText('불린 이가, 머뭇거리며 손을 든다.');
  }

  private onPhase(p: ReturnType<NamesGame['advance']>): void {
    if (p === 'next') this.showSpeaker();
    else if (p === 'review') this.showReview();
    else if (p === 'call') this.startCall();
  }

  update(_t: number, delta: number): void {
    if (!this.running) return;
    this.lock = Math.max(0, this.lock - delta / 1000);
    this.onPhase(this.g.advance(delta / 1000));
  }

  private tapCard(card: Card): void {
    if (!this.running) return;
    if (this.g.phase !== 'call') {
      this.onPhase(this.g.skip());
      return;
    }
    if (this.lock > 0 || card.busy) return;
    const res = this.g.pick(this.g.seats.indexOf(card.who.id));
    if (res === 'right') {
      this.lock = 0.5;
      card.plate.setVisible(true);
      card.frame.setStrokeStyle(4, COLORS.majorHex).setFillStyle(0x2c2418, 0.96);
      playSfx('pickup');
      this.tweens.add({ targets: card.figure, scale: 1.12, duration: 160, yoyo: true });
      const t = addText(this, card.box.x, card.box.y - CARD.h / 2 - 6, '돌아보았다', { size: 'small', bold: true, color: COLORS.good, originX: 0.5, originY: 1 });
      this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, duration: 900, onComplete: () => t.destroy() });
      if (this.g.done) {
        this.running = false;
        this.prompt.setText('여덟이 모두 돌아보았다');
        this.sub.setText('');
        this.refreshStatus();
        this.time.delayedCall(1000, () => this.finish());
      } else this.time.delayedCall(500, () => this.showCall());
    } else if (res === 'wrong') {
      card.busy = true;
      playSfx('miss');
      // 고개를 돌린다: 뒤돌아섰다가 다시
      this.tweens.add({ targets: card.figure, scaleX: -1, duration: 180, yoyo: true, hold: 600, onComplete: () => (card.busy = false) });
      if (fxOn()) this.tweens.add({ targets: card.box, x: card.box.x + 6, duration: 50, yoyo: true, repeat: 2 });
      const t = addText(this, card.box.x, card.box.y - CARD.h / 2 - 6, '고개를 돌렸다', { size: 'small', bold: true, color: COLORS.bad, originX: 0.5, originY: 1 });
      this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, duration: 900, onComplete: () => t.destroy() });
      this.refreshStatus();
    }
  }

  private finish(): void {
    const r = this.g.result;
    recordMinigame('MG07', r);
    announceAchievements(this);
    resultPanel(this, `「${DEF.name}」 끝`, DEF.results[r], `엇갈린 이름 ${this.g.wrong} · 돌아본 얼굴 ${this.g.found.size} / ${REFUGEES.length}`, [
      ['계속', () => returnToStory(this, this.launch.from ?? 'story', { result: r })],
    ]);
  }
}
