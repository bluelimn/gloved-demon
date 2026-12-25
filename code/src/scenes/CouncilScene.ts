import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { COUNCILS, GAUGE_MAX, GAUGES, optionBit, realmOf, semLabel, type CouncilDef, type Gauge } from '../story/council';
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
const LIST = { x: 28, y: 128, w: 852 };
const CARD_H = 158;
const SIDE = { x: 900, y: 128, w: 352, h: 500 };
const SEM_NAMES = ['좁음(센 적만)', '징집병까지', '짐꾼 · 길잡이까지', '어린 손까지'];
const RESEARCH_NAMES: Record<string, string> = { lance: '어둠의 창', gargoyle: '돌 가고일', wardwall: '결계 벽', wyvern: '와이번', shadow: '그림자 사슬', devour: '삼키는 장막' };

export interface CouncilLaunch {
  id: string;
  /** 지난 결재(c1 ~ c4 비트 합)와 지금 셈 단계(sem) — 저울을 그리는 데만 쓴다 */
  extra?: Record<string, number>;
  from?: SubFrom;
}

export interface CouncilResult {
  /** 고른 선택의 비트 합(청원 k 의 선택 j = 1 << (k * 3 + j)) */
  mask: number;
}

/**
 * 통치 결재 화면(story/council.ts, 막별/마왕1-4막.md 7절): 옥좌 앞에서 청원 셋을 결재한다.
 * 왼쪽: 청원 카드(청원하는 사람 · 사연 · 고를 것). 오른쪽: 나라의 저울(지금 → 결재 뒤)과 셈 목록 · 먼저 익힐 것.
 * 다 고르면 「결재한다」. 무엇을 뜻하는지(손 · 왕 · 이름)는 대본이 정한다.
 */
export class CouncilScene extends Phaser.Scene {
  private def!: CouncilDef;
  private launch!: CouncilLaunch;
  private picks: Array<number | null> = [];
  private list!: Phaser.GameObjects.Container;
  private side!: Phaser.GameObjects.Container;
  private footer!: Phaser.GameObjects.Container;
  private leaving = false;

  constructor() {
    super('Council');
  }

  create(data: CouncilLaunch): void {
    fitCamera(this);
    this.launch = { id: data?.id ?? 'C1', extra: data?.extra ?? {}, from: data?.from ?? 'story' };
    this.def = COUNCILS[this.launch.id] ?? COUNCILS.C1;
    this.picks = this.def.petitions.map(() => null);
    this.leaving = false;
    this.cameras.main.setBackgroundColor('#0d0b09');
    const faces = this.def.petitions.map((p) => `portrait.${p.who}.base`);
    void loadAssets(this, [this.def.backdrop, 'icon.seal', 'icon.throne', 'icon.petition', 'icon.sem', 'icon.research', ...GAUGES.map((g) => g.icon), ...faces]).then(() => this.build());
  }

  private build(): void {
    const back = this.textures.exists(this.def.backdrop) ? this.def.backdrop : backdropPlaceholder(this);
    const bg = this.add.image(W / 2, H / 2, back);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.76).setOrigin(0);
    const throne = this.textures.exists('icon.throne');
    if (throne) this.add.image(48, 34, 'icon.throne').setDisplaySize(40, 40);
    addText(this, throne ? 76 : 28, 14, `통치 결재 「${this.def.name}」`, { size: 'heading', bold: true, color: '#c8a8f0' });
    addText(this, 30, 60, this.def.place, { size: 'tiny', color: COLORS.silver });
    addText(this, 30, 82, this.def.intro, { size: 'tiny', color: COLORS.text, wrap: W - 80, lineSpacing: 2 });
    addPanel(this, SIDE.x, SIDE.y, SIDE.w, SIDE.h, { originX: 0, originY: 0, alpha: 0.9, stroke: COLORS.border, strokeWidth: 1, scale: 0.22 });
    this.list = this.add.container(0, 0);
    this.side = this.add.container(0, 0);
    this.footer = this.add.container(0, 0);
    this.refresh();
    playBgm('throne');
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private refresh(): void {
    this.drawList();
    this.drawSide();
    this.drawFooter();
  }

  private sem(): number {
    return Math.max(0, Math.min(3, this.launch.extra?.sem ?? 0));
  }

  private mask(): number {
    return this.picks.reduce<number>((m, j, k) => (j === null ? m : m | optionBit(k, j)), 0);
  }

  // ───────── 청원 카드 ─────────

  private drawList(): void {
    const l = this.list;
    l.removeAll(true);
    this.def.petitions.forEach((p, k) => {
      const y = LIST.y + k * (CARD_H + 10);
      const picked = this.picks[k];
      l.add(this.add.rectangle(LIST.x, y, LIST.w, CARD_H, 0x15110d, 0.94).setOrigin(0).setStrokeStyle(2, picked === null ? COLORS.border : 0x8a6ad0));
      const key = `portrait.${p.who}.base`;
      const tex = this.textures.exists(key) ? key : tokenPlaceholder(this, { token: p.who, name: p.name, color: '#8a7a9a' });
      const face = this.add.image(LIST.x + 56, y + 62, tex);
      face.setScale(92 / Math.max(face.width, face.height));
      l.add(face);
      l.add(addText(this, LIST.x + 56, y + 120, p.name, { size: 'tiny', bold: true, color: COLORS.quote, originX: 0.5 }));
      const scroll = this.textures.exists('icon.petition');
      if (scroll) l.add(this.add.image(LIST.x + 125, y + 20, 'icon.petition').setDisplaySize(26, 26));
      l.add(addText(this, LIST.x + (scroll ? 144 : 112), y + 8, `${k + 1}. ${p.title}`, { size: 'small', bold: true, color: '#c8a8f0' }));
      l.add(addText(this, LIST.x + 112, y + 36, p.text, { size: 'tiny', color: COLORS.text, wrap: LIST.w - 128, lineSpacing: 2 }));
      const n = p.options.length;
      const gap = 8;
      const ow = (LIST.w - 120 - gap * (n - 1)) / n;
      p.options.forEach((o, j) => {
        const x = LIST.x + 112 + j * (ow + gap);
        const oy = y + 84;
        const on = picked === j;
        const box = this.add
          .rectangle(x, oy, ow, 66, on ? 0x2e2340 : 0x1d1812, 0.96)
          .setOrigin(0)
          .setStrokeStyle(on ? 3 : 1, on ? 0xb48ae8 : 0x6a5a48)
          .setInteractive({ useHandCursor: true });
        box.on('pointerup', () => this.pick(k, j));
        l.add(box);
        const label = o.sem ? semLabel(this.sem()) : o.label;
        l.add(addText(this, x + 8, oy + 5, `${on ? '✓ ' : ''}${label}`, { size: 'tiny', bold: true, color: on ? '#e8d8ff' : COLORS.text, wrap: ow - 16 }));
        l.add(addText(this, x + 8, oy + 30, o.desc, { size: 'tiny', color: COLORS.silver, wrap: (ow - 16) / 0.86, lineSpacing: -2 }).setScale(0.86));
      });
    });
  }

  private pick(k: number, j: number): void {
    const p = this.def.petitions[k];
    if (p.options[j].sem && this.sem() >= 3) {
      showToast(this, '셈 목록은 이미 모두를 센다');
      return;
    }
    playSfx(this.picks[k] === j ? 'ui.back' : 'ui.page');
    this.picks[k] = this.picks[k] === j ? null : j;
    this.refresh();
  }

  // ───────── 나라의 저울 ─────────

  private drawSide(): void {
    const c = this.side;
    c.removeAll(true);
    const x = SIDE.x + 16;
    let y = SIDE.y + 10;
    const n = Number(this.launch.id.slice(1));
    const before = realmOf(this.launch.extra ?? {});
    const after = realmOf({ ...this.launch.extra, [`c${n}`]: this.mask() });
    c.add(addText(this, x, y, '나라의 저울', { size: 'small', bold: true, color: COLORS.accent }));
    y += 34;
    for (const g of GAUGES) {
      const a = before[g.id];
      const b = after[g.id];
      if (this.textures.exists(g.icon)) c.add(this.add.image(x + 16, y + 14, g.icon).setDisplaySize(30, 30));
      else c.add(this.add.circle(x + 16, y + 14, 14, 0x2c241b).setStrokeStyle(2, COLORS.border));
      c.add(addText(this, x + 40, y + 2, g.name, { size: 'small', bold: true }));
      for (let i = 0; i < GAUGE_MAX; i++) {
        const fill = i < Math.min(a, b) ? 0xb48ae8 : i < b ? 0x9fd68a : i < a ? 0xe0705a : 0x2e2638;
        c.add(this.add.rectangle(x + 110 + i * 34, y + 14, 28, 16, fill).setOrigin(0, 0.5));
      }
      const arrow = b > a ? ` ▲${b - a}` : b < a ? ` ▼${a - b}` : '';
      c.add(addText(this, x + 284, y + 4, `${b}${arrow}`, { size: 'tiny', bold: true, color: b > a ? COLORS.good : b < a ? COLORS.bad : COLORS.silver }));
      c.add(addText(this, x + 40, y + 30, this.effect(g.id, b), { size: 'tiny', color: COLORS.dim, wrap: SIDE.w - 60 }));
      y += 62;
    }
    y += 6;
    const semNow = this.sem();
    const widen = this.picks.some((j, k) => j !== null && this.def.petitions[k].options[j].sem);
    const semNext = Math.min(3, semNow + (widen ? 1 : 0));
    const semIcon = this.lineIcon(c, 'icon.sem', x, y);
    c.add(addText(this, x + semIcon, y, `셈 목록: ${SEM_NAMES[semNow]}${semNext !== semNow ? ` → ${SEM_NAMES[semNext]}` : ''}`, { size: 'tiny', bold: true, color: '#c8a8f0', wrap: SIDE.w - 32 - semIcon }));
    y += 26;
    c.add(addText(this, x, y, `장막의 버팀 ${Math.max(3, 6 - semNext)} · 셈 밖의 손에는 장막 · 마법 · 결계 벽이 닿지 않는다`, { size: 'tiny', color: COLORS.dim, wrap: SIDE.w - 32 }));
    y += 46;
    if (this.def.petitions.some((p) => p.options.some((o) => o.research))) {
      const research = this.picks.flatMap((j, k) => {
        const r = j === null ? undefined : this.def.petitions[k].options[j].research;
        return r ? [r] : [];
      });
      const book = this.lineIcon(c, 'icon.research', x, y);
      c.add(addText(this, x + book, y, `먼저 익힐 것: ${research.length ? RESEARCH_NAMES[research[0]] : '아직 고르지 않음'}`, { size: 'tiny', bold: true, color: COLORS.quote, wrap: SIDE.w - 32 - book }));
      y += 22;
      c.add(addText(this, x, y, '고르지 않은 쪽은 다음 막에 저절로 열린다.', { size: 'tiny', color: COLORS.dim, wrap: SIDE.w - 32 }));
    }
  }

  /** 저울 옆 한 줄 앞의 작은 아이콘(없으면 자리를 비우지 않는다). 글자를 밀어낼 너비를 돌려준다 */
  private lineIcon(c: Phaser.GameObjects.Container, key: string, x: number, y: number): number {
    if (!this.textures.exists(key)) return 0;
    c.add(this.add.image(x + 12, y + 10, key).setDisplaySize(24, 24));
    return 30;
  }

  private effect(g: Gauge, v: number): string {
    const def = GAUGES.find((x) => x.id === g)!;
    if (g === 'people' && v === 0) return '백성이 등을 돌린다 — 지킬 이들의 체력 −1';
    if (v >= 3) return def.up;
    if (v <= 1 && def.down !== '—') return def.down;
    return '보통';
  }

  // ───────── 아래 ─────────

  private drawFooter(): void {
    const f = this.footer;
    f.removeAll(true);
    const filled = this.picks.filter((j) => j !== null).length;
    const total = this.picks.length;
    f.add(addText(this, LIST.x, H - 62, `결재 ${filled} / ${total}`, { size: 'small', bold: true, color: filled === total ? COLORS.good : COLORS.silver }));
    f.add(
      addButton(this, W - 190, H - 50, '결재한다', () => this.finish(), {
        width: 300,
        height: 64,
        size: 'body',
        icon: this.textures.exists('icon.seal') ? 'icon.seal' : undefined,
        highlight: filled === total,
        major: filled === total,
        disabled: filled < total,
        onDisabledTap: () => showToast(this, '청원을 모두 결재해야 한다'),
      }),
    );
  }

  private finish(): void {
    if (this.leaving || this.picks.some((j) => j === null)) return;
    this.leaving = true;
    playSfx('choice.major');
    if (this.textures.exists('icon.seal')) {
      const seal = this.add.image(W / 2, H / 2, 'icon.seal').setDisplaySize(220, 220).setAlpha(0);
      this.tweens.add({ targets: seal, alpha: 0.95, scale: seal.scale * 0.8, duration: 260 });
    }
    const out: CouncilResult = { mask: this.mask() };
    this.time.delayedCall(320, () => returnToStory(this, this.launch.from ?? 'story', out));
  }
}
