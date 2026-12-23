import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import {
  BARRACKS,
  canLearn,
  hasSkill,
  HERO_SKILLS,
  HERO_START,
  heroBattle,
  heroVars,
  learn,
  LEVELS,
  levelFor,
  NATION_ORDER,
  NATIONS,
  nextLevelAt,
  settle,
  TIER2_REP,
  type BarracksDef,
  type HeroSkillDef,
  type HeroState,
  type Nation,
} from '../game/hero';
import { fxOn } from '../options';
import { addButton } from '../ui/button';
import { addPanel } from '../ui/frame';
import { josa } from '../ui/josa';
import { addText } from '../ui/text';
import { showToast } from '../ui/toast';
import { tokenPlaceholder } from '../ui/token';
import { fitCamera } from '../viewport';
import { introPanel } from './minigameUi';
import { returnToStory, type SubFrom } from './sub';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const CARD = { x: 32, y: 104, w: 380, h: 596 };
const BOARD = { x: 432, y: 104, w: 816, h: 520 };
const DETAIL = { x: 432, y: 636, w: 816, h: 120 };
const NODE = 92;
/** 평판 막대의 범위(막별/용사1막.md 7.4) */
const REP_MIN = -3;
const REP_MAX = 5;

export interface BarracksLaunch {
  id: string;
  hero?: HeroState;
  from?: SubFrom;
}

export interface BarracksResult {
  set: Record<string, number>;
}

/**
 * 막사(설계서 6.14, 막별/용사1막.md 7.2). 「숫자는 막사에서, 뜻은 이야기에서」 — 동료와의 대화 · 의뢰는 대본의 선택지가 맡는다.
 * 왼쪽: 루카(레벨 · 체력 · 증표 · 스킬 점수)와 증표 정산, 3국 평판. 오른쪽: 세 나라 = 세 가지 스킬 트리(1막은 1단만).
 * 나설 때 정산하지 않은 증표가 있으면 함께 정산한다. 바뀐 값은 대본 변수로 돌려준다(평판은 대본만 움직인다).
 */
export class BarracksScene extends Phaser.Scene {
  private launch!: BarracksLaunch;
  private def!: BarracksDef;
  private h: HeroState = HERO_START;
  private selected: HeroSkillDef | null = null;
  private card!: Phaser.GameObjects.Container;
  private board!: Phaser.GameObjects.Container;
  private detail!: Phaser.GameObjects.Container;
  private leaving = false;

  constructor() {
    super('Barracks');
  }

  create(data: BarracksLaunch): void {
    fitCamera(this);
    this.launch = { id: data?.id ?? 'fort', hero: data?.hero, from: data?.from ?? 'story' };
    this.def = BARRACKS[this.launch.id] ?? BARRACKS.fort;
    const h = data?.hero ?? HERO_START;
    this.h = { ...h, rep: { ...h.rep } };
    this.selected = null;
    this.leaving = false;
    this.cameras.main.setBackgroundColor('#0d0b09');
    void loadAssets(this, [this.def.backdrop, 'ui.barracks_board', 'token.luka']).then(() => this.build());
  }

  private build(): void {
    if (this.textures.exists(this.def.backdrop)) {
      const bg = this.add.image(W / 2, H / 2, this.def.backdrop);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    }
    this.add.rectangle(0, 0, W, H, 0x0b0907, 0.74).setOrigin(0);
    const titleIcon = this.textures.exists('icon.barracks');
    if (titleIcon) this.add.image(54, 44, 'icon.barracks').setDisplaySize(44, 44);
    addText(this, titleIcon ? 86 : 32, 18, `막사 — ${this.def.name}`, { size: 'heading', bold: true, color: COLORS.accent });
    addText(this, titleIcon ? 88 : 34, 66, '숫자는 막사에서, 뜻은 이야기에서. 동료와의 말은 막사를 나서면 이어진다.', { size: 'tiny', color: COLORS.silver });

    addPanel(this, CARD.x, CARD.y, CARD.w, CARD.h, { originX: 0, originY: 0 });
    if (this.textures.exists('ui.barracks_board')) {
      this.add.image(BOARD.x, BOARD.y, 'ui.barracks_board').setOrigin(0).setDisplaySize(BOARD.w, BOARD.h);
    } else {
      addPanel(this, BOARD.x, BOARD.y, BOARD.w, BOARD.h, { originX: 0, originY: 0 });
    }
    addPanel(this, DETAIL.x, DETAIL.y, DETAIL.w, DETAIL.h, { originX: 0, originY: 0 });
    this.card = this.add.container(0, 0);
    this.board = this.add.container(0, 0);
    this.detail = this.add.container(0, 0);

    addButton(this, CARD.x + CARD.w / 2, 732, '막사를 나선다', () => this.leave(), { width: CARD.w, height: 52, size: 'body', sfx: 'ui.back' });

    this.refresh();
    playBgm('holy');
    this.cameras.main.fadeIn(400, 0, 0, 0);
    if (this.def.tutorial && this.h.settled === 0 && this.h.skills === 0) {
      introPanel(
        this,
        '막사',
        '전투에서 모은 증표를 정산해 레벨을 올리고, 스킬 트리에서 기술을 익힌다.\n' +
          '· 증표: 전투에서 쓰러뜨린 적 하나 = 1. 살려 둔 적은 증표가 없다.\n' +
          `· 레벨이 오르면 체력 +1, 스킬 점수 +1. 이 막은 Lv${this.def.cap}까지.\n` +
          '· 스킬은 스킬 점수 1과 그 나라 평판 1이 있어야 익힌다. 익힌 스킬은 되돌리지 않는다.\n' +
          '· 3국 평판은 이야기 속 선택이 움직인다.',
        () => undefined,
      );
    }
  }

  private refresh(): void {
    this.drawCard();
    this.drawBoard();
    this.drawDetail();
  }

  // ───────── 왼쪽: 루카 ─────────

  private drawCard(): void {
    const c = this.card;
    c.removeAll(true);
    const h = this.h;
    const x0 = CARD.x + 24;
    const tex = this.textures.exists('token.luka') ? 'token.luka' : tokenPlaceholder(this, { token: 'luka', name: '루카', color: '#9fb8d0' });
    c.add(this.add.image(x0 + 52, CARD.y + 74, tex).setDisplaySize(104, 104));
    c.add(addText(this, x0 + 124, CARD.y + 28, '루카', { size: 'heading', bold: true }));
    const lvIcon = this.textures.exists('icon.level');
    if (lvIcon) c.add(this.add.image(x0 + 138, CARD.y + 96, 'icon.level').setDisplaySize(30, 30));
    c.add(addText(this, x0 + (lvIcon ? 158 : 124), CARD.y + 80, `Lv ${h.level}`, { size: 'body', bold: true, color: COLORS.accent }));
    c.add(addText(this, x0 + 240, CARD.y + 84, `체력 ${heroBattle(h.level, h.skills, h.badge).hp}`, { size: 'small', color: COLORS.text }));
    if (h.badge) {
      const badgeIcon = this.textures.exists('icon.badge');
      if (badgeIcon) c.add(this.add.image(x0 + 214, CARD.y + 40, 'icon.badge').setDisplaySize(30, 30));
      c.add(addText(this, x0 + (badgeIcon ? 234 : 214), CARD.y + 30, '황금 표식', { size: 'tiny', bold: true, color: COLORS.quote }));
    }

    // 증표와 다음 레벨
    let y = CARD.y + 148;
    const tokIcon = this.textures.exists('icon.token');
    if (tokIcon) c.add(this.add.image(x0 + 14, y + 14, 'icon.token').setDisplaySize(28, 28));
    const fresh = h.tokens - h.settled;
    c.add(addText(this, x0 + (tokIcon ? 36 : 0), y, `증표 ${h.tokens}`, { size: 'body', bold: true }));
    c.add(addText(this, x0 + 200, y + 4, fresh > 0 ? `새 증표 ${fresh}` : '새 증표 없음', { size: 'small', color: fresh > 0 ? COLORS.good : COLORS.dim }));
    y += 44;
    const next = nextLevelAt(h.level, this.def.cap);
    const barW = CARD.w - 48;
    c.add(this.add.rectangle(x0, y, barW, 14, 0x000000, 0.5).setOrigin(0).setStrokeStyle(1, COLORS.border));
    let note: string;
    if (next === null) {
      c.add(this.add.rectangle(x0, y, barW, 14, COLORS.accentHex, 0.8).setOrigin(0));
      note = `이 막의 상한(Lv ${this.def.cap})에 닿았다.`;
    } else {
      const base = LEVELS[h.level - 1];
      const t = Phaser.Math.Clamp((h.tokens - base) / (next - base), 0, 1);
      if (t > 0) c.add(this.add.rectangle(x0, y, barW * t, 14, COLORS.accentHex, 0.8).setOrigin(0));
      note = levelFor(h.tokens, this.def.cap) > h.level ? '정산하면 레벨이 오른다!' : `다음 레벨까지 증표 ${next - h.tokens}`;
    }
    c.add(addText(this, x0, y + 22, note, { size: 'tiny', color: COLORS.silver }));
    y += 56;
    c.add(addText(this, x0, y, `스킬 점수 ${h.sp}`, { size: 'body', bold: true, color: h.sp > 0 ? COLORS.quote : COLORS.dim }));

    y += 58;
    c.add(
      addButton(this, CARD.x + CARD.w / 2, y, '증표 정산', () => this.doSettle(), {
        width: CARD.w - 48,
        height: 52,
        highlight: fresh > 0,
        disabled: fresh <= 0,
        onDisabledTap: () => showToast(this, '정산할 새 증표가 없다'),
        icon: 'icon.token',
      }),
    );
    c.add(addText(this, x0, y + 36, this.def.settleLine, { size: 'tiny', color: COLORS.dim, wrap: CARD.w - 48 }));

    // 3국 평판
    y = CARD.y + 430;
    const repIcon = this.textures.exists('icon.rep');
    if (repIcon) c.add(this.add.image(x0 + 12, y + 12, 'icon.rep').setDisplaySize(26, 26));
    c.add(addText(this, x0 + (repIcon ? 32 : 0), y, '3국 평판', { size: 'small', bold: true, color: COLORS.accent }));
    y += 38;
    for (const n of NATION_ORDER) {
      this.repRow(c, n, x0, y);
      y += 40;
    }
  }

  private crest(c: Phaser.GameObjects.Container, n: Nation, x: number, y: number, size: number): void {
    const def = NATIONS[n];
    if (this.textures.exists(def.icon)) {
      c.add(this.add.image(x, y, def.icon).setDisplaySize(size, size));
      return;
    }
    const col = Phaser.Display.Color.HexStringToColor(def.color).color;
    c.add(this.add.circle(x, y, size / 2, 0x1d1813).setStrokeStyle(2, col));
    c.add(addText(this, x, y, def.name[0], { size: size > 40 ? 'body' : 'small', bold: true, color: def.color, originX: 0.5, originY: 0.5 }));
  }

  private repRow(c: Phaser.GameObjects.Container, n: Nation, x: number, y: number): void {
    const def = NATIONS[n];
    const v = this.h.rep[n];
    this.crest(c, n, x + 14, y + 14, 30);
    c.add(addText(this, x + 36, y + 2, def.name, { size: 'small', color: def.color }));
    const bx = x + 120;
    const bw = 170;
    const zero = bx + (bw * -REP_MIN) / (REP_MAX - REP_MIN);
    const col = Phaser.Display.Color.HexStringToColor(def.color).color;
    c.add(this.add.rectangle(bx, y + 8, bw, 12, 0x000000, 0.5).setOrigin(0).setStrokeStyle(1, COLORS.border));
    const cv = Phaser.Math.Clamp(v, REP_MIN, REP_MAX);
    const px = bx + (bw * (cv - REP_MIN)) / (REP_MAX - REP_MIN);
    if (cv !== 0) c.add(this.add.rectangle(Math.min(zero, px), y + 8, Math.abs(px - zero), 12, cv > 0 ? col : 0x9a3f2e, 0.85).setOrigin(0));
    c.add(this.add.rectangle(zero, y + 5, 2, 18, 0xece4d4, 0.7).setOrigin(0.5, 0));
    c.add(addText(this, bx + bw + 14, y + 2, v > 0 ? `+${v}` : `${v}`, { size: 'small', bold: true, color: v > 0 ? COLORS.text : v < 0 ? COLORS.bad : COLORS.dim }));
  }

  // ───────── 오른쪽: 스킬 트리 ─────────

  private drawBoard(): void {
    const b = this.board;
    b.removeAll(true);
    const colW = BOARD.w / 3;
    const tierY = [BOARD.y + 170, BOARD.y + 316, BOARD.y + 436];
    const art = this.textures.exists('ui.barracks_board');
    const CREST = 48;
    NATION_ORDER.forEach((n, i) => {
      const def = NATIONS[n];
      const cx = BOARD.x + colW * i + colW / 2;
      const open = this.h.rep[n] >= 1;
      // 게시판 그림의 두꺼운 윗테 · 장식 위에서도 읽히게 어두운 이름판을 깐다
      if (art) b.add(this.add.rectangle(cx, BOARD.y + 51, colW - 48, 60, 0x0d0b09, 0.78).setStrokeStyle(1, COLORS.border, 0.7));
      const title = addText(this, 0, BOARD.y + 26, `${def.name} 「${def.branch}」`, { size: 'small', bold: true, color: def.color });
      const sub = addText(this, 0, BOARD.y + 56, open ? def.crest : '평판 1부터 열린다', { size: 'tiny', color: open ? COLORS.silver : COLORS.bad });
      // 방패 + 글자를 한 덩어리로 칸 가운데에
      const left = cx - (CREST + 10 + Math.max(title.displayWidth, sub.displayWidth)) / 2;
      this.crest(b, n, left + CREST / 2, BOARD.y + 50, CREST);
      title.setX(left + CREST + 10);
      sub.setX(left + CREST + 10);
      b.add([title, sub]);
      if (i > 0 && !art) b.add(this.add.rectangle(BOARD.x + colW * i, BOARD.y + 20, 1, BOARD.h - 40, COLORS.border, 0.6).setOrigin(0.5, 0));

      const g = this.add.graphics();
      b.add(g);
      g.lineStyle(3, COLORS.border, 0.7);
      const tier2 = this.def.tier >= 2;
      if (tier2) {
        g.lineBetween(cx - 66, tierY[0] + NODE / 2, cx - 66, tierY[1] - NODE / 2);
        g.lineBetween(cx + 66, tierY[0] + NODE / 2, cx + 66, tierY[1] - NODE / 2);
        g.lineBetween(cx - 66, tierY[1] + NODE / 2 + 34, cx, tierY[2] - NODE / 2 + 12);
        g.lineBetween(cx + 66, tierY[1] + NODE / 2 + 34, cx, tierY[2] - NODE / 2 + 12);
      } else {
        g.lineBetween(cx - 66, tierY[0] + NODE / 2, cx, tierY[1] - NODE / 2 + 18);
        g.lineBetween(cx + 66, tierY[0] + NODE / 2, cx, tierY[1] - NODE / 2 + 18);
        g.lineBetween(cx, tierY[1] + NODE / 2 + 20, cx, tierY[2] - NODE / 2 + 12);
      }

      HERO_SKILLS.filter((s) => s.nation === n && s.tier === 1).forEach((s, k) => this.skillNode(b, s, cx + (k ? 66 : -66), tierY[0]));
      // 2단: 2막부터(막별/용사2-3막.md 6.2)
      if (tier2) HERO_SKILLS.filter((s) => s.nation === n && s.tier === 2).forEach((s, k) => this.skillNode(b, s, cx + (k ? 66 : -66), tierY[1]));
      else this.lockedNode(b, cx, tierY[1], 'icon.sk_locked', '🔒', '2단 · 다음 막에');
      // 카르소 3단 자리: 4막부터 「사멸정 바르기」(잿빛 칼을 쥐었을 때만), 그 전에는 이름이 없다
      if (n === 'karso') {
        const ash = HERO_SKILLS.find((s) => s.tier === 3 && s.nation === 'karso')!;
        if (this.def.tier >= 3 && (this.h.ash || hasSkill(this.h.skills, ash.id))) this.skillNode(b, ash, cx, tierY[2]);
        else this.lockedNode(b, cx, tierY[2], 'icon.sk_unknown', '???', this.def.tier >= 3 ? '3단 · 잿빛 칼을 쥐지 않았다' : '3단 · ???');
      } else {
        // 자플랜 · 벨류엔 3단: 6막 막사(단 4)부터(용사6막.md 5절)
        const t3 = HERO_SKILLS.find((s) => s.tier === 3 && s.nation === n);
        if (t3 && (this.def.tier >= (t3.opens ?? 3) || hasSkill(this.h.skills, t3.id))) this.skillNode(b, t3, cx, tierY[2]);
        else this.lockedNode(b, cx, tierY[2], 'icon.sk_locked', '🔒', '3단 · 다음 막에');
      }
    });
  }

  private skillNode(b: Phaser.GameObjects.Container, s: HeroSkillDef, x: number, y: number): void {
    const learned = hasSkill(this.h.skills, s.id);
    const ok = canLearn(this.h, s.id, this.def.tier).ok;
    const nationOpen = this.h.rep[s.nation] >= (s.tier >= 2 ? TIER2_REP : 1);
    const col = Phaser.Display.Color.HexStringToColor(NATIONS[s.nation].color).color;
    const sel = this.selected?.id === s.id;
    const box = this.add
      .rectangle(x, y, NODE, NODE, learned ? 0x3a2f1d : 0x15110d, 0.95)
      .setStrokeStyle(sel ? 4 : learned ? 3 : 2, sel ? 0xffffff : learned ? COLORS.accentHex : ok ? col : COLORS.border)
      .setInteractive({ useHandCursor: true });
    box.on('pointerup', () => {
      playSfx('ui.tap');
      this.selected = s;
      this.drawBoard();
      this.drawDetail();
    });
    b.add(box);
    const hasIcon = this.textures.exists(s.icon);
    if (hasIcon) {
      const img = this.add.image(x, y, s.icon).setDisplaySize(NODE - 18, NODE - 18);
      if (!learned && !nationOpen) img.setTint(0x666666).setAlpha(0.7);
      b.add(img);
    } else {
      b.add(addText(this, x, y, s.name, { size: 'tiny', bold: true, color: learned ? COLORS.quote : nationOpen ? COLORS.text : COLORS.dim, originX: 0.5, originY: 0.5, wrap: NODE - 12, align: 'center' }));
    }
    if (learned) b.add(addText(this, x + NODE / 2 - 4, y - NODE / 2 + 2, '✓', { size: 'small', bold: true, color: COLORS.good, originX: 1 }));
    else if (ok && fxOn()) {
      const glow = this.add.rectangle(x, y, NODE + 8, NODE + 8).setStrokeStyle(2, col, 0.8);
      b.add(glow);
      this.tweens.add({ targets: glow, alpha: 0.2, duration: 700, yoyo: true, repeat: -1 });
    }
    // 아이콘이 있으면 이름을 아래에, 없으면 이름은 칸 안에 있으니 종류만
    b.add(addText(this, x, y + NODE / 2 + 6, hasIcon ? `${s.name}\n(${s.kind})` : `(${s.kind})`, { size: 'tiny', color: learned ? COLORS.quote : COLORS.silver, originX: 0.5, align: 'center' }));
  }

  private lockedNode(b: Phaser.GameObjects.Container, x: number, y: number, icon: string, inner: string, label: string): void {
    const size = NODE - 24;
    b.add(this.add.rectangle(x, y, size, size, 0x0f0c0a, 0.85).setStrokeStyle(2, 0x3a332c));
    if (this.textures.exists(icon)) b.add(this.add.image(x, y, icon).setDisplaySize(size - 14, size - 14).setAlpha(0.75));
    else b.add(addText(this, x, y, inner, { size: 'small', color: COLORS.dim, originX: 0.5, originY: 0.5 }));
    b.add(addText(this, x, y + size / 2 + 4, label, { size: 'tiny', color: COLORS.dim, originX: 0.5 }));
  }

  // ───────── 아래: 고른 스킬 ─────────

  private drawDetail(): void {
    const d = this.detail;
    d.removeAll(true);
    const x0 = DETAIL.x + 24;
    const s = this.selected;
    if (!s) {
      d.add(addText(this, x0, DETAIL.y + 22, '스킬을 눌러 보면 여기에 설명이 나온다.', { size: 'small', color: COLORS.silver }));
      d.add(
        addText(
          this,
          x0,
          DETAIL.y + 60,
          this.def.tier >= 3
            ? '2단은 그 나라 평판 3과 같은 가지 1단 하나, 3단은 평판 3과 같은 가지 2단 하나가 있어야 연다.'
            : this.def.tier >= 2
              ? '2단은 그 나라 평판 3과, 같은 가지 1단 하나가 있어야 연다. 3단은 다음 막에.'
              : '1막은 가지마다 1단 둘. 2 · 3단은 다음 막에 열린다.',
          { size: 'tiny', color: COLORS.dim },
        ),
      );
      return;
    }
    const nation = NATIONS[s.nation];
    d.add(addText(this, x0, DETAIL.y + 14, `${s.name}`, { size: 'body', bold: true, color: COLORS.accent }));
    d.add(addText(this, x0 + 190, DETAIL.y + 20, `${nation.name} 「${nation.branch}」 ${s.tier}단 · ${s.kind}`, { size: 'tiny', color: nation.color }));
    d.add(addText(this, x0, DETAIL.y + 54, s.desc, { size: 'small', wrap: DETAIL.w - 300 }));
    const bx = DETAIL.x + DETAIL.w - 130;
    const by = DETAIL.y + DETAIL.h / 2;
    if (hasSkill(this.h.skills, s.id)) {
      d.add(addText(this, bx, by, '익혔다', { size: 'body', bold: true, color: COLORS.good, originX: 0.5, originY: 0.5 }));
      return;
    }
    const chk = canLearn(this.h, s.id, this.def.tier);
    d.add(
      addButton(this, bx, by, '익힌다', () => this.doLearn(s), {
        width: 220,
        height: 60,
        size: 'body',
        highlight: chk.ok,
        disabled: !chk.ok,
        onDisabledTap: () => showToast(this, chk.why ?? '아직 익힐 수 없다'),
        right: '점수 1',
      }),
    );
  }

  // ───────── 동작 ─────────

  private doSettle(): void {
    const { hero, levels } = settle(this.h, this.def.cap);
    this.h = hero;
    playSfx(levels > 0 ? 'crest' : 'pickup');
    this.refresh();
    if (levels > 0) this.levelUp();
    else showToast(this, '증표를 장부에 올렸다');
  }

  private levelUp(): void {
    const msg = `레벨 업! Lv ${this.h.level} — 체력 +1, 스킬 점수 +1`;
    if (!fxOn()) {
      showToast(this, msg, 2000);
      return;
    }
    const t = addText(this, CARD.x + CARD.w / 2, CARD.y + 120, `Lv ${this.h.level}!`, { size: 'title', bold: true, color: COLORS.quote, originX: 0.5, originY: 0.5 }).setDepth(40);
    this.tweens.add({ targets: t, y: t.y - 60, alpha: 0, duration: 1200, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
    showToast(this, msg, 2000);
  }

  private doLearn(s: HeroSkillDef): void {
    if (!canLearn(this.h, s.id, this.def.tier).ok) return;
    this.h = learn(this.h, s.id, this.def.tier);
    playSfx('crest');
    this.refresh();
    showToast(this, `${josa(`「${s.name}」`, '을')} 익혔다`, 1600);
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    // 정산하지 않은 증표는 나설 때 함께 셈한다
    const { hero } = settle(this.h, this.def.cap);
    const out: BarracksResult = { set: heroVars(hero) };
    returnToStory(this, this.launch.from ?? 'story', out);
  }
}
