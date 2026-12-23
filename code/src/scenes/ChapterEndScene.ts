import * as Phaser from 'phaser';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { announceAchievements } from '../ui/achievementToast';
import { isSeen } from '../game/bookshelf';
import { loadSave } from '../game/save';
import { chapterTitle, CHAPTERS, isRouteId, ROUTES, type RouteId } from '../story/routes';
import { traceLines, type Stats } from '../story/trace';
import { addButton } from '../ui/button';
import { addCrest } from '../ui/crest';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { addEmbers } from './TitleScene';

/**
 * 장 끝 흐름도(기초, 설계서 4.5): 이번 장에서 고른 것을 줄기로 그린다.
 * 고른 갈래는 금빛, 예전에 본 다른 갈래는 흐리게, 아직 안 본 갈래는 「???」.
 * 오른쪽은 「이 장의 흔적」(설계서 16.1): 숨은 수치가 움직인 방향만 숫자 없이, 차일은 장갑 문양의 빛깔도.
 */
export class ChapterEndScene extends Phaser.Scene {
  private chapter = 'ch01';
  private unlocked: string[] = [];
  private trace: Stats | null = null;
  private hand = 0;
  private route: RouteId = 'chail';

  constructor() {
    super('ChapterEnd');
  }

  init(data: { chapter?: string; unlocked?: string[]; trace?: Stats; hand?: number; route?: string }): void {
    this.chapter = data?.chapter ?? 'ch01';
    this.unlocked = data?.unlocked ?? [];
    this.trace = data?.trace ?? null;
    this.hand = data?.hand ?? 0;
    this.route = isRouteId(data?.route) ? data.route : (CHAPTERS[this.chapter]?.route ?? 'chail');
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.add.image(0, 0, 'ph.stone').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setAlpha(0.45);
    this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    addEmbers(this, 1);
    playBgm(null);

    addText(this, GAME_WIDTH / 2, 48, CHAPTERS[this.chapter]?.act ?? '', { size: 'small', color: COLORS.dim, originX: 0.5 });
    addText(this, GAME_WIDTH / 2, 84, `${chapterTitle(this.chapter)} — 끝`, { size: 'heading', color: COLORS.accent, bold: true, originX: 0.5 });

    const save = loadSave();
    const records = (save?.choices ?? []).filter((r) => r.chapter === this.chapter);
    const g = this.add.graphics();
    const x0 = 260;
    let y = 180;
    const node = (yy: number, color: number, r = 10) => g.fillStyle(color, 1).fillCircle(x0, yy, r);
    g.lineStyle(3, COLORS.border, 1);
    node(y, COLORS.border);
    addText(this, x0 + 30, y, '장의 시작', { size: 'small', color: COLORS.silver, originY: 0.5 });

    for (const r of records) {
      const top = y;
      y += 90;
      g.lineStyle(3, r.major ? COLORS.majorHex : COLORS.accentHex, 1).lineBetween(x0, top + 10, x0, y - 12);
      node(y, r.major ? COLORS.majorHex : COLORS.accentHex, r.major ? 14 : 10);
      addText(this, x0 + 30, y, r.options[r.chosen], { size: 'small', color: COLORS.quote, originY: 0.5, wrap: 560 });
      const others = r.options
        .map((text, i) => ({ text, i }))
        .filter((o) => o.i !== r.chosen)
        .map((o) => `· ${isSeen(this.chapter, o.text) ? o.text : '???'}`);
      if (others.length) {
        const t = addText(this, x0 + 52, y + 30, others.join('\n'), { size: 'tiny', color: COLORS.dim, wrap: 540, lineSpacing: 6 });
        y += t.height + 10;
      }
    }
    if (!records.length) {
      addText(this, x0 + 30, y + 60, '이 장에는 갈림길이 없었다.', { size: 'small', color: COLORS.dim, originY: 0.5 });
      y += 60;
    }
    const top = y;
    y += 90;
    g.lineStyle(3, COLORS.border, 1).lineBetween(x0, top + 12, x0, y - 10);
    node(y, COLORS.border);
    addText(this, x0 + 30, y, '장의 끝', { size: 'small', color: COLORS.silver, originY: 0.5 });
    this.drawTrace();

    const names = this.unlocked.filter(isRouteId).map((id) => ROUTES[id].name);
    const note = addText(
      this,
      GAME_WIDTH / 2,
      GAME_HEIGHT - 128,
      names.length ? `이 장의 갈래가 흐름도에 새겨졌다. 이름의 벽에 새 이름이 새겨졌다: ${names.join(' · ')}` : '이 장의 갈래가 흐름도에 새겨졌다.',
      { size: 'small', color: COLORS.accent, originX: 0.5 },
    ).setAlpha(0);
    this.time.delayedCall(700, () => {
      playSfx('carve');
      this.tweens.add({ targets: note, alpha: 1, duration: 600 });
    });

    addButton(this, GAME_WIDTH / 2 - 140, GAME_HEIGHT - 52, '다음으로', () => this.scene.start('Story'), {
      width: 240,
      height: 56,
      highlight: true,
    });
    addButton(this, GAME_WIDTH / 2 + 140, GAME_HEIGHT - 52, '타이틀로', () => this.scene.start('Title'), {
      width: 240,
      height: 56,
      sfx: 'ui.back',
    });
    this.cameras.main.fadeIn(600, 0, 0, 0);
    this.time.delayedCall(900, () => announceAchievements(this));
  }

  /** 오른쪽 「이 장의 흔적」: 숫자 없이 방향만. 차일은 장갑 문양이 쌓인 쪽 빛깔로 */
  private drawTrace(): void {
    const x = 900;
    let y = 160;
    addText(this, x, y, '이 장의 흔적', { size: 'small', bold: true, color: COLORS.accent });
    y += 52;
    if (this.route === 'chail') {
      const crest = addCrest(this, x + 30, y + 10, 28, this.hand).setAlpha(0);
      this.tweens.add({ targets: crest, alpha: 1, duration: 700, delay: 300 });
      addText(this, x + 74, y + 10, '장갑의 문양', { size: 'tiny', color: COLORS.silver, originY: 0.5 });
      y += 66;
    }
    const lines = this.trace ? traceLines(this.route, this.trace) : [];
    if (!lines.length) {
      addText(this, x, y, '이 장에서는 흔적이 남지 않았다.', { size: 'tiny', color: COLORS.dim, wrap: 340 });
      return;
    }
    lines.forEach((line, i) => {
      const t = addText(this, x, y + i * 40, `· ${line}`, { size: 'small', color: COLORS.quote, wrap: 340 }).setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, duration: 500, delay: 500 + i * 250 });
    });
  }
}
