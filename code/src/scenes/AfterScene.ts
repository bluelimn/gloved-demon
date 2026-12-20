import * as Phaser from 'phaser';
import { hasAsset, loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { markArtSeen, shelfSnapshot } from '../game/bookshelf';
import { loadSave } from '../game/save';
import { afterPlan, type AfterPlan } from '../story/after';
import { ENDINGS, ROUTES } from '../story/routes';
import { StoryRunner } from '../story/runner';
import { addButton } from '../ui/button';
import { installScroll, ScrollPane } from '../ui/scroll';
import { addText, SIZES } from '../ui/text';
import { fitCamera } from '../viewport';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const TOP = 120;
const BOTTOM = 610;
const DEPTH = { content: 2, cover: 5, chrome: 6 };

/**
 * 「그 뒤의 일」 · 「걸어온 길」(결말.md 4 · 5절): 엔딩 그림을 흐리게 깔고 카드를 한 장씩 넘긴 뒤,
 * 걸어온 길을 한 칸에 펼치고 엔딩 화면(이름 새기기 · 분기점으로 돌아가기)으로 넘어간다.
 * 저장본의 대본 상태를 열어 변수만 읽는다. 못 열면 카드 없이 엔딩 화면으로.
 */
export class AfterScene extends Phaser.Scene {
  private plan: AfterPlan = { cards: [], path: [] };
  private page: Phaser.GameObjects.GameObject[] = [];
  private index = 0;
  private endingId = '';
  private leaving = false;

  constructor() {
    super('After');
  }

  create(data: { id: string }): void {
    fitCamera(this);
    this.endingId = data.id;
    this.leaving = false;
    this.index = 0;
    this.page = [];
    this.cameras.main.setBackgroundColor('#000000');
    this.plan = this.buildPlan(data.id);
    if (!this.plan.cards.length && !this.plan.path.length) {
      this.scene.start('Ending', { id: data.id });
      return;
    }
    const def = ENDINGS[data.id];
    const cg = def?.cg ?? `cg.end_${data.id}`;
    const portraits = this.plan.cards.map((c) => (c.portrait ? `portrait.${c.portrait}.base` : null)).filter((k): k is string => !!k && hasAsset(k));
    void loadAssets(this, [cg, ...portraits]).then(() => {
      if (this.textures.exists(cg)) {
        markArtSeen(cg);
        const img = this.add.image(W / 2, H / 2, cg).setAlpha(0.22);
        img.setScale(Math.max(W / img.width, H / img.height));
      }
      this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(W, H);
      playBgm('ending');
      this.cameras.main.fadeIn(1000, 0, 0, 0);
      if (this.plan.cards.length) this.showCard();
      else this.showPath();
    });
  }

  private buildPlan(id: string): AfterPlan {
    const save = loadSave();
    if (!save) return { cards: [], path: [] };
    let runner: StoryRunner | null = null;
    try {
      runner = save.ink ? new StoryRunner(ROUTES[save.route].json, save.ink) : null;
    } catch (e) {
      console.error(e);
    }
    if (!runner) return { cards: [], path: [] };
    const r = runner;
    const shelf = shelfSnapshot();
    return afterPlan({
      route: save.route,
      ending: id,
      get: (k) => {
        try {
          return r.getVar(k);
        } catch {
          return undefined;
        }
      },
      cleared: shelf.cleared,
      endings: shelf.endings,
      choices: save.choices,
    });
  }

  private clearPage(): void {
    for (const o of this.page) o.destroy();
    this.page = [];
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.page.push(o);
    return o;
  }

  private showCard(): void {
    this.clearPage();
    const card = this.plan.cards[this.index];
    const total = this.plan.cards.length;
    const key = card.portrait ? `portrait.${card.portrait}.base` : '';
    const withFace = !!key && this.textures.exists(key);
    if (withFace) markArtSeen(key);

    // 화면 아무 곳이나 눌러도 넘어간다(먼저 깔아 두어 단추가 위에서 받는다)
    const zone = this.keep(this.add.zone(0, 0, W, H).setOrigin(0).setInteractive());
    zone.on('pointerup', () => this.advance());
    this.keep(addText(this, 60, 40, `그 뒤의 일  ${this.index + 1} / ${total}`, { size: 'small', color: COLORS.accent }));
    this.keep(addButton(this, W - 130, 50, '건너뛰기', () => this.toEnding(), { width: 170, height: 48, size: 'small' }).setAlpha(0.8));

    const panelX = withFace ? 420 : 170;
    const panelW = W - panelX - 110;
    if (withFace) {
      const img = this.keep(this.add.image(240, H - 40, key).setOrigin(0.5, 1).setAlpha(0));
      img.setScale(Math.min(560 / img.height, 360 / img.width));
      this.tweens.add({ targets: img, alpha: 1, duration: 700 });
    }
    const title = this.keep(addText(this, panelX, 150, card.title, { size: 'heading', bold: true, color: COLORS.quote }).setAlpha(0));
    const body = this.keep(
      addText(this, panelX, 220, card.text, { size: 'body', color: COLORS.text, wrap: panelW, lineSpacing: 12 }).setAlpha(0),
    );
    // 긴 카드(동료들)는 아래 단추에 닿지 않게 글씨를 줄인다
    const room = H - 110 - body.y;
    for (let px = SIZES.body - 2; body.height > room && px >= SIZES.tiny + 2; px -= 2) body.setFontSize(px).setLineSpacing(Math.round(px * 0.4));
    this.tweens.add({ targets: title, alpha: 1, duration: 600 });
    this.tweens.add({ targets: body, alpha: 1, duration: 900, delay: 250 });

    const last = this.index === total - 1;
    const next = this.keep(
      addButton(this, W - 190, H - 70, last ? '걸어온 길' : '다음', () => this.advance(), { width: 220, height: 60, highlight: last }),
    );
    next.setAlpha(0);
    this.tweens.add({ targets: next, alpha: 1, duration: 500, delay: 700 });
  }

  private advance(): void {
    if (this.leaving) return;
    if (this.index < this.plan.cards.length - 1) {
      this.index += 1;
      playSfx('ui.page');
      this.showCard();
    } else {
      playSfx('carve');
      this.showPath();
    }
  }

  private showPath(): void {
    this.clearPage();
    const cover = (y0: number, y1: number) => this.keep(this.add.rectangle(0, y0, W, y1 - y0, 0x000000, 0.92).setOrigin(0).setDepth(DEPTH.cover));
    this.keep(this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0));
    cover(0, TOP);
    cover(BOTTOM, H);
    this.keep(addText(this, W / 2, 50, '걸어온 길', { size: 'heading', bold: true, color: COLORS.accent, originX: 0.5 }).setDepth(DEPTH.chrome));

    const pane = new ScrollPane(this, { x: 200, y: TOP, w: W - 400, h: BOTTOM - TOP }, DEPTH.content);
    this.page.push(pane.content);
    const scroll = installScroll(this, [pane]);
    let y = TOP + 10;
    for (const row of this.plan.path) {
      const t = addText(this, W / 2, y, row.text, {
        size: 'body',
        color: row.gold ? COLORS.quote : row.dim ? COLORS.dim : COLORS.text,
        originX: 0.5,
        wrap: W - 460,
        align: 'center',
      });
      pane.content.add(t);
      y += t.height + 14;
    }
    pane.setContentHeight(y - TOP);
    if (pane.max > 0) pane.scrollTo(pane.max);

    const go = this.keep(
      addButton(this, W / 2, H - 60, '엔딩으로', () => !scroll.dragged() && this.toEnding(), { width: 260, height: 62, highlight: true }).setDepth(DEPTH.chrome),
    );
    go.setAlpha(0);
    this.tweens.add({ targets: go, alpha: 1, duration: 600, delay: 600 });
  }

  private toEnding(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(700, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Ending', { id: this.endingId }));
  }
}
