import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { fits, INTERLUDES, maskOf, visibleActivities, WHEN_NAMES, type InterludeActivity, type InterludeDef, type InterludeWhen } from '../story/interlude';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { backdropPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { showToast } from '../ui/toast';
import { tokenPlaceholder } from '../ui/token';
import { fitCamera } from '../viewport';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const BOARD = { x: 32, y: 128, w: 584, h: 488 };
const LIST = { x: 640, y: 128, w: 608 };
const CARD = { w: 298, h: 92, gap: 10 };
const DAY_NAMES = ['', '첫날', '둘째 날', '셋째 날', '넷째 날'];

export interface InterludeLaunch {
  id: string;
  /** 대본이 넘긴 값(곁에 없는 동료의 할 일을 숨긴다) */
  extra?: Record<string, number>;
  from?: SubFrom;
}

export interface InterludeResult {
  /** 고른 할 일의 비트 합 */
  mask: number;
}

/**
 * 막간 「하루 쓰기」 화면(story/interlude.ts, 설계서 16.10).
 * 왼쪽: 날짜 × 낮 · 저녁 달력판. 오른쪽: 할 일 카드. 카드를 탭하면 맞는 빈칸에 놓이고, 칸(또는 놓인 카드)을 탭하면 뺀다.
 * 칸을 다 채우면 「…을 보낸다」. 무엇이 쌓이는지는 대본이 정한다.
 */
export class InterludeScene extends Phaser.Scene {
  private def!: InterludeDef;
  private launch!: InterludeLaunch;
  private picks: Array<string | null> = [];
  private board!: Phaser.GameObjects.Container;
  private list!: Phaser.GameObjects.Container;
  private footer!: Phaser.GameObjects.Container;
  private leaving = false;

  constructor() {
    super('Interlude');
  }

  create(data: InterludeLaunch): void {
    fitCamera(this);
    this.launch = { id: data?.id ?? 'I01', extra: data?.extra ?? {}, from: data?.from ?? 'story' };
    const base = INTERLUDES[this.launch.id] ?? INTERLUDES.I01;
    this.def = { ...base, activities: visibleActivities(base, this.launch.extra) };
    this.picks = this.def.slots.map(() => null);
    this.leaving = false;
    this.cameras.main.setBackgroundColor('#0d0b09');
    const tokens = this.def.activities.flatMap((a) => (a.with ? [`token.${a.with}`] : []));
    void loadAssets(this, [this.def.backdrop, 'ui.interlude_board', 'token.chail', ...tokens]).then(() => this.build());
  }

  private build(): void {
    const back = this.textures.exists(this.def.backdrop) ? this.def.backdrop : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.74).setOrigin(0);
    addText(this, 32, 16, `막간 「${this.def.name}」`, { size: 'heading', bold: true, color: COLORS.accent });
    addText(this, 34, 62, this.def.place, { size: 'tiny', color: COLORS.silver });
    addText(this, 34, 84, this.def.intro, { size: 'tiny', color: COLORS.text, wrap: W - 80, lineSpacing: 2 });

    if (this.textures.exists('ui.interlude_board')) {
      this.add.image(BOARD.x, BOARD.y, 'ui.interlude_board').setOrigin(0).setDisplaySize(BOARD.w, BOARD.h);
    } else {
      addPanel(this, BOARD.x, BOARD.y, BOARD.w, BOARD.h, { originX: 0, originY: 0 });
    }
    this.board = this.add.container(0, 0);
    this.list = this.add.container(0, 0);
    this.footer = this.add.container(0, 0);
    this.refresh();
    playBgm(this.def.bgm ?? 'village');
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private refresh(): void {
    this.drawBoard();
    this.drawList();
    this.drawFooter();
  }

  private dayName(d: number): string {
    return (this.def.dayNames ?? DAY_NAMES)[d] ?? `${d}일째`;
  }

  private whenName(w: InterludeWhen): string {
    return this.def.whenNames?.[w] ?? WHEN_NAMES[w];
  }

  private days(): number[] {
    return [...new Set(this.def.slots.map((s) => s.day))];
  }

  private icon(c: Phaser.GameObjects.Container, a: InterludeActivity, x: number, y: number, size: number): void {
    if (this.textures.exists(a.icon)) {
      c.add(this.add.image(x, y, a.icon).setDisplaySize(size, size));
      return;
    }
    if (a.with) {
      const key = `token.${a.with}`;
      const tex = this.textures.exists(key) ? key : tokenPlaceholder(this, { token: a.with, name: a.name, color: '#8ec8ea' });
      c.add(this.add.image(x, y, tex).setDisplaySize(size, size));
      return;
    }
    c.add(this.add.circle(x, y, size / 2, 0x2c241b).setStrokeStyle(2, COLORS.border));
    c.add(addText(this, x, y, a.name[0], { size: size > 50 ? 'body' : 'small', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 }));
  }

  // ───────── 달력판 ─────────

  private drawBoard(): void {
    const b = this.board;
    b.removeAll(true);
    const days = this.days();
    const colW = BOARD.w / days.length;
    const rowY = { day: BOARD.y + 70, night: BOARD.y + 70 + 206 };
    days.forEach((d, i) => {
      const cx = BOARD.x + colW * i + colW / 2;
      b.add(addText(this, cx, BOARD.y + 26, this.dayName(d), { size: 'body', bold: true, color: COLORS.accent, originX: 0.5 }));
    });
    this.def.slots.forEach((slot, i) => {
      const col = days.indexOf(slot.day);
      const x = BOARD.x + colW * col + 16;
      const y = rowY[slot.when];
      const w = colW - 32;
      const h = 190;
      const id = this.picks[i];
      const a = id ? this.def.activities.find((x2) => x2.id === id) : null;
      const box = this.add
        .rectangle(x, y, w, h, a ? 0x2c241b : 0x0f0c0a, 0.9)
        .setOrigin(0)
        .setStrokeStyle(a ? 3 : 2, a ? COLORS.accentHex : COLORS.border)
        .setInteractive({ useHandCursor: !!a });
      box.on('pointerup', () => {
        if (!this.picks[i]) return;
        playSfx('ui.back');
        this.picks[i] = null;
        this.refresh();
      });
      b.add(box);
      const whenIcon = slot.when === 'day' ? 'icon.day' : 'icon.night';
      if (this.textures.exists(whenIcon)) b.add(this.add.image(x + 22, y + 22, whenIcon).setDisplaySize(30, 30));
      b.add(addText(this, x + (this.textures.exists(whenIcon) ? 44 : 14), y + 10, this.whenName(slot.when), { size: 'small', bold: true, color: slot.when === 'day' ? '#f0d080' : '#9fb8e0' }));
      if (a) {
        this.icon(b, a, x + w / 2, y + 82, 70);
        b.add(addText(this, x + w / 2, y + 126, a.name, { size: 'small', bold: true, color: COLORS.quote, originX: 0.5, align: 'center', wrap: w - 16 }));
        b.add(addText(this, x + w / 2, y + 156, '칸을 누르면 뺀다', { size: 'tiny', color: COLORS.dim, originX: 0.5 }));
      } else {
        b.add(addText(this, x + w / 2, y + h / 2 + 8, `비어 있음\n오른쪽에서 ${this.whenName(slot.when)}${this.def.whenNames ? '' : '에 할 일'}을 고른다`, { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5, align: 'center', wrap: w - 20 }));
      }
    });
  }

  // ───────── 할 일 카드 ─────────

  private drawList(): void {
    const l = this.list;
    l.removeAll(true);
    let y = LIST.y;
    for (const when of ['day', 'night'] as const) {
      const acts = this.def.activities.filter((a) => a.when === when);
      const slots = this.def.slots.filter((s) => s.when === when).length;
      l.add(addText(this, LIST.x, y, `${this.whenName(when)}${this.def.whenNames ? '' : '에 할 일'} — ${acts.length}가지 중 ${slots}`, { size: 'small', bold: true, color: when === 'day' ? '#f0d080' : '#9fb8e0' }));
      y += 34;
      acts.forEach((a, k) => {
        const cx = LIST.x + (k % 2) * (CARD.w + CARD.gap);
        const cy = y + Math.floor(k / 2) * (CARD.h + CARD.gap);
        this.card(a, cx, cy);
      });
      y += Math.ceil(acts.length / 2) * (CARD.h + CARD.gap) + 10;
    }
  }

  private card(a: InterludeActivity, x: number, y: number): void {
    const l = this.list;
    const at = this.picks.indexOf(a.id);
    const placed = at >= 0;
    const room = this.def.slots.some((s, i) => fits(a, s) && !this.picks[i]);
    const box = this.add
      .rectangle(x, y, CARD.w, CARD.h, placed ? 0x2c241b : 0x15110d, 0.95)
      .setOrigin(0)
      .setStrokeStyle(placed ? 3 : 2, placed ? COLORS.accentHex : room ? 0x8a7454 : COLORS.border)
      .setInteractive({ useHandCursor: true });
    box.on('pointerup', () => this.toggle(a));
    l.add(box);
    this.icon(l, a, x + 40, y + CARD.h / 2, 56);
    const title = addText(this, x + 78, y + 8, a.name, { size: 'small', bold: true, color: placed ? COLORS.quote : COLORS.text });
    l.add(title);
    const slot = placed ? this.def.slots[at] : null;
    // 고른 칸은 날만 적는다(낮 · 저녁은 위 구역 제목이 이미 말한다)
    const tag = addText(this, x + CARD.w - 8, y + 10, slot ? `✓ ${this.dayName(slot.day)}` : a.gain, { size: 'tiny', color: slot ? COLORS.good : '#c9a870', originX: 1 });
    // 제목 오른쪽에 자리가 모자라면 제목 아래 줄로 내리고 설명도 그만큼 내린다
    const below = tag.x - tag.displayWidth < title.x + title.displayWidth + 10;
    if (below) {
      title.setY(y + 5);
      tag.setOrigin(0, 0).setPosition(x + 78, y + 30);
    }
    l.add(tag);
    l.add(addText(this, x + 78, y + (below ? 49 : 34), a.desc, { size: 'tiny', color: COLORS.silver, wrap: CARD.w - 88, lineSpacing: 0 }));
  }

  private toggle(a: InterludeActivity): void {
    const at = this.picks.indexOf(a.id);
    if (at >= 0) {
      playSfx('ui.back');
      this.picks[at] = null;
      this.refresh();
      return;
    }
    const free = this.def.slots.findIndex((s, i) => fits(a, s) && !this.picks[i]);
    if (free < 0) {
      showToast(this, `${this.whenName(a.when)} 칸이 다 찼다 — 칸을 눌러 빼고 다시 고른다`);
      return;
    }
    playSfx('ui.page');
    this.picks[free] = a.id;
    this.refresh();
  }

  // ───────── 아래 ─────────

  private drawFooter(): void {
    const f = this.footer;
    f.removeAll(true);
    const filled = this.picks.filter(Boolean).length;
    const total = this.picks.length;
    f.add(addText(this, BOARD.x, BOARD.y + BOARD.h + 18, `칸 ${filled} / ${total}`, { size: 'small', bold: true, color: filled === total ? COLORS.good : COLORS.silver }));
    f.add(
      addButton(this, BOARD.x + 300, BOARD.y + BOARD.h + 30, '모두 비우기', () => {
        this.picks = this.picks.map(() => null);
        this.refresh();
      }, { width: 180, height: 46, size: 'tiny', sfx: 'ui.back', disabled: filled === 0 }),
    );
    const days = this.days().length;
    f.add(
      addButton(this, W - 190, H - 50, `${days === 2 ? '이틀' : `${days}일`}을 보낸다`, () => this.finish(), {
        width: 300,
        height: 64,
        size: 'body',
        highlight: filled === total,
        major: filled === total,
        disabled: filled < total,
        onDisabledTap: () => showToast(this, '칸을 다 채워야 한다'),
      }),
    );
  }

  private finish(): void {
    if (this.leaving || this.picks.some((p) => !p)) return;
    this.leaving = true;
    playSfx('choice.major');
    const out: InterludeResult = { mask: maskOf(this.def, this.picks) };
    returnToStory(this, this.launch.from ?? 'story', out);
  }
}
