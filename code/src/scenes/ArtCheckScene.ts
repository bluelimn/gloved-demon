import * as Phaser from 'phaser';
import sourcesJson from '../../../img/sources.json';
import { artProgress, assetSize, hasAsset, loadAssets, trimTextures } from '../assets';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { speakerColor, speakerNameOf } from '../story/speakers';
import { addButton } from '../ui/button';
import { backdropPlaceholder, portraitPlaceholder } from '../ui/placeholder';
import { addText } from '../ui/text';
import { tokenPlaceholder } from '../ui/token';
import { fitCamera } from '../viewport';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;

type Cat = 'cg' | 'bg' | 'portrait' | 'token' | 'prop' | 'ui' | 'screen';

interface Spec {
  kind: string;
  art?: string;
  novel?: string;
  keys?: string[];
}

export interface ArtItem {
  key: string;
  cat: Cat;
  /** 원본: 완성\ 의 저장 이름 또는 원작 삽화 */
  src: string;
}

const CATS: Array<{ id: Cat; name: string; cols: number; rows: number }> = [
  { id: 'cg', name: '장면', cols: 4, rows: 2 },
  { id: 'bg', name: '배경', cols: 4, rows: 2 },
  { id: 'portrait', name: '초상화', cols: 6, rows: 2 },
  { id: 'token', name: '말', cols: 8, rows: 3 },
  { id: 'prop', name: '소품', cols: 8, rows: 3 },
  { id: 'ui', name: '문양', cols: 8, rows: 3 },
  { id: 'screen', name: '화면', cols: 8, rows: 3 },
];

/** 이야기 화면과 같은 자리(StoryScene 의 BOX · SIDE_X · PORTRAIT_H) */
const BOX = { x: 40, y: 548, w: 1200, h: 196 };
const SIDE_X = { left: 300, right: 980 };
const PORTRAIT_H = 760;
/** 전투 화면의 말 반지름: 8×8 판 · 6×6 판(BattleScene 의 tw·th·r 계산과 같음) */
const BOARD_SIZES = [
  { name: '8×8 판', tw: 81, th: 65, r: 27 },
  { name: '6×6 판', tw: 108, th: 86, r: 36 },
];

function catOf(key: string): Cat {
  const head = key.split('.')[0];
  if (head === 'title') return 'cg';
  // 화면 그림(설계서 8.5): 틀 · 아이콘 · 바닥 · 탑
  if (head === 'icon' || head === 'tile' || head === 'tower' || key.startsWith('ui.frame_')) return 'screen';
  return head as Cat;
}

/** sources.json 의 모든 그림 키(묶음 그림은 나눈 키, 초상화 base 마다 말 키) */
export function allArtItems(): ArtItem[] {
  const items: ArtItem[] = [];
  for (const [key, raw] of Object.entries(sourcesJson as Record<string, unknown>)) {
    if (key.startsWith('_')) continue;
    const spec = raw as Spec;
    const src = spec.art ? `${spec.art}.png` : spec.novel ? `원작 삽화 ${spec.novel}` : '';
    const note = spec.art && spec.novel ? `${src} (없으면 원작 삽화 ${spec.novel})` : src;
    for (const k of spec.kind === 'sheet' ? (spec.keys ?? []).filter(Boolean) : [key]) {
      items.push({ key: k, cat: catOf(k), src: spec.kind === 'sheet' ? `${src} (묶음)` : note });
      if (k.startsWith('portrait.') && k.endsWith('.base')) {
        items.push({ key: `token.${k.split('.')[1]}`, cat: 'token', src: `${k} 의 얼굴(자동)` });
      }
    }
  }
  return items;
}

/**
 * 그림 점검(시험용, 설계서 12.5): 모든 그림 키를 종류별로 보여 주고, 누르면 게임에서 쓰이는 모양 그대로 보여 준다.
 * 장면은 대화창이 덮는 자리, 초상화는 이야기 화면의 자리와 크기, 말·소품은 전투판의 실제 크기.
 * 아직 없는 그림은 게임이 대신 보여 주는 임시 그림으로 보인다.
 */
export class ArtCheckScene extends Phaser.Scene {
  private items: ArtItem[] = [];
  private cat: Cat = 'portrait';
  private page = 0;
  private grid: Phaser.GameObjects.Container | null = null;
  private tabs: Phaser.GameObjects.Container | null = null;
  private overlay: Phaser.GameObjects.Container | null = null;
  private drawSeq = 0;

  constructor() {
    super('ArtCheck');
  }

  create(): void {
    fitCamera(this);
    this.items = allArtItems();
    this.grid = null;
    this.tabs = null;
    this.overlay = null;
    this.add.rectangle(0, 0, W, H, COLORS.bgHex).setOrigin(0);
    addText(this, 40, 22, '그림 점검 (시험용)', { size: 'heading', bold: true, color: COLORS.accent });
    const prog = artProgress();
    const real = this.items.filter((i) => hasAsset(i.key)).length;
    addText(this, W - 40, 34, `${prog ? `받은 그림 ${prog.received}/${prog.total} · ` : ''}게임 그림 ${real}/${this.items.length}키`, {
      size: 'small',
      color: COLORS.silver,
      originX: 1,
    });
    addText(this, W / 2, H - 46, '누르면 게임에서 쓰이는 모양으로 본다 · 금빛 테두리 = 진짜 그림, 흐린 테두리 = 임시 그림', {
      size: 'tiny',
      color: COLORS.dim,
      originX: 0.5,
    });
    addButton(this, 110, H - 44, '돌아가기', () => this.scene.start('Title'), { width: 160, height: 48, size: 'small', sfx: 'ui.back' });
    this.drawTabs();
    void this.drawGrid();
  }

  private inCat(): ArtItem[] {
    return this.items.filter((i) => i.cat === this.cat);
  }

  private drawTabs(): void {
    this.tabs?.destroy();
    const list: Phaser.GameObjects.GameObject[] = [];
    CATS.forEach((c, i) => {
      const all = this.items.filter((x) => x.cat === c.id);
      const real = all.filter((x) => hasAsset(x.key)).length;
      list.push(
        addButton(this, 120 + i * 173, 96, `${c.name} ${real}/${all.length}`, () => {
          this.cat = c.id;
          this.page = 0;
          this.drawTabs();
          void this.drawGrid();
        }, { width: 162, height: 46, size: 'tiny', highlight: c.id === this.cat }),
      );
    });
    this.tabs = this.add.container(0, 0, list);
  }

  private async drawGrid(): Promise<void> {
    const seq = ++this.drawSeq;
    const def = CATS.find((c) => c.id === this.cat)!;
    const all = this.inCat();
    const per = def.cols * def.rows;
    const pages = Math.max(1, Math.ceil(all.length / per));
    this.page = Math.min(this.page, pages - 1);
    const shown = all.slice(this.page * per, this.page * per + per);
    this.grid?.destroy();
    this.grid = null;
    await loadAssets(this, shown.map((i) => i.key));
    if (seq !== this.drawSeq || !this.sys.isActive()) return;
    trimTextures(this, shown.map((i) => i.key));

    const root = this.add.container(0, 0);
    const area = { x: 40, y: 130, w: W - 80, h: 540 };
    const cw = area.w / def.cols;
    const ch = area.h / def.rows;
    shown.forEach((item, i) => {
      const x = area.x + (i % def.cols) * cw;
      const y = area.y + Math.floor(i / def.cols) * ch;
      const real = hasAsset(item.key) && this.textures.exists(item.key);
      const cell = this.add
        .rectangle(x + 4, y + 4, cw - 8, ch - 8, COLORS.panel, 1)
        .setOrigin(0)
        .setStrokeStyle(real ? 2 : 1, real ? COLORS.accentHex : COLORS.border)
        .setInteractive({ useHandCursor: true });
      cell.on('pointerup', () => void this.openPreview(item));
      root.add(cell);
      const tex = real ? item.key : this.placeholderFor(item);
      const img = this.add.image(x + cw / 2, y + 4 + (ch - 38) / 2, tex);
      img.setScale(Math.min((cw - 20) / img.width, (ch - 48) / img.height));
      if (!real) img.setAlpha(0.55);
      root.add(img);
      const label = item.key.replace(/^(portrait|token|prop|cg|bg|ui|icon|tile|tower)\./, '');
      root.add(addText(this, x + 12, y + ch - 30, label, { size: 'tiny', color: real ? COLORS.text : COLORS.dim }));
      if (!real) root.add(addText(this, x + cw - 12, y + ch - 30, '임시', { size: 'tiny', color: COLORS.bad, originX: 1 }));
    });
    if (pages > 1) {
      root.add(addButton(this, W - 290, H - 44, '◀', () => this.turn(-1, pages), { width: 70, height: 48 }));
      root.add(addText(this, W - 200, H - 44, `${this.page + 1}/${pages}`, { size: 'small', originX: 0.5, originY: 0.5 }));
      root.add(addButton(this, W - 110, H - 44, '▶', () => this.turn(1, pages), { width: 70, height: 48 }));
    }
    this.grid = root;
  }

  private turn(d: number, pages: number): void {
    this.page = (this.page + d + pages) % pages;
    void this.drawGrid();
  }

  /** 그림이 없을 때 게임이 대신 보여 주는 것 */
  private placeholderFor(item: ArtItem): string {
    const who = item.key.split('.')[1] ?? '';
    switch (item.cat) {
      case 'portrait':
        return portraitPlaceholder(this, who);
      case 'token':
        return tokenPlaceholder(this, { token: who, name: speakerNameOf(who), color: speakerColor(who) });
      default:
        return backdropPlaceholder(this);
    }
  }

  // ───────── 게임 속 모양으로 보기 ─────────

  private async openPreview(item: ArtItem): Promise<void> {
    const who = item.key.split('.')[1] ?? '';
    const base = `portrait.${who}.base`;
    const backdrop = ['bg.village_ditch', 'cg.ch01'].find((k) => hasAsset(k));
    await loadAssets(this, [item.key, item.cat === 'portrait' ? base : null, item.cat === 'portrait' ? backdrop : null]);
    if (!this.sys.isActive()) return;
    this.overlay?.destroy();
    const root = this.add.container(0, 0).setDepth(50);
    this.overlay = root;
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 1).setOrigin(0).setInteractive());
    const real = hasAsset(item.key) && this.textures.exists(item.key);
    const tex = real ? item.key : this.placeholderFor(item);

    if (item.cat === 'cg' || item.cat === 'bg') {
      const img = this.add.image(W / 2, H / 2, tex);
      img.setScale(Math.max(W / img.width, H / img.height));
      root.add(img);
      this.mockDialog(root, null, '대화창이 그림의 이 부분을 덮는다. 얼굴이나 중요한 것이 가리지 않는지 본다.');
    } else if (item.cat === 'portrait') {
      if (backdrop && this.textures.exists(backdrop)) {
        const bg = this.add.image(W / 2, H / 2, backdrop).setTint(0x8a857c);
        bg.setScale(Math.max(W / bg.width, H / bg.height));
        root.add(bg);
      }
      const left = this.add.image(SIDE_X.left, 30, tex).setOrigin(0.5, 0);
      left.setScale(PORTRAIT_H / left.height);
      root.add(left);
      if (item.key !== base) {
        const btex = hasAsset(base) && this.textures.exists(base) ? base : portraitPlaceholder(this, who);
        const right = this.add.image(SIDE_X.right, 30, btex).setOrigin(0.5, 0).setTint(0x7a7670);
        right.setScale(PORTRAIT_H / right.height);
        root.add(right);
        root.add(addText(this, SIDE_X.right, 84, '(기본 얼굴 · 듣는 쪽)', { size: 'tiny', color: COLORS.silver, originX: 0.5 }));
      }
      this.mockDialog(root, speakerNameOf(who), '말하는 사람은 밝게, 듣는 사람은 어둡게 보인다. 이 위로는 대화창이 덮는다.');
    } else if (item.cat === 'token' || item.cat === 'prop') {
      this.mockBoard(root, item, tex, real);
    } else {
      root.add(this.add.rectangle(W / 2, 330, 520, 520, 0x15110d).setStrokeStyle(1, COLORS.border));
      const big = this.add.image(W / 2, 330, tex);
      big.setScale(440 / Math.max(big.width, big.height));
      root.add(big);
      [96, 48, 24].forEach((s, i) => {
        const im = this.add.image(W / 2 + 330 + i * 90, 330, tex);
        im.setScale(s / Math.max(im.width, im.height));
        root.add(im);
      });
    }

    const size = assetSize(item.key);
    const info = `${item.key}  ·  ${real && size ? `${size.w}×${size.h}` : '임시 그림(아직 없음)'}  ·  원본 ${item.src}`;
    const bar = this.add.rectangle(0, 0, W, 40, 0x000000, 0.72).setOrigin(0);
    root.add(bar);
    root.add(addText(this, 20, 20, info, { size: 'tiny', color: real ? COLORS.text : COLORS.bad, originY: 0.5 }));
    const list = this.inCat();
    const at = list.findIndex((i) => i.key === item.key);
    const step = (d: number) => void this.openPreview(list[(at + d + list.length) % list.length]);
    root.add(addButton(this, W - 300, 20, '◀', () => step(-1), { width: 70, height: 34, size: 'tiny' }));
    root.add(addButton(this, W - 220, 20, '▶', () => step(1), { width: 70, height: 34, size: 'tiny' }));
    root.add(
      addButton(this, W - 90, 20, '닫기', () => {
        root.destroy();
        this.overlay = null;
        void this.drawGrid();
      }, { width: 130, height: 34, size: 'tiny', highlight: true, sfx: 'ui.back' }),
    );
  }

  private mockDialog(root: Phaser.GameObjects.Container, name: string | null, text: string): void {
    root.add(this.add.rectangle(BOX.x, BOX.y, BOX.w, BOX.h, 0x0e0c0a, 0.9).setOrigin(0).setStrokeStyle(2, COLORS.border));
    if (name) {
      root.add(this.add.rectangle(BOX.x + 30, BOX.y - 4, 200, 50, COLORS.panelLight, 0.97).setOrigin(0, 0.5).setStrokeStyle(2, COLORS.accentHex));
      root.add(addText(this, BOX.x + 56, BOX.y - 4, name, { px: 24, bold: true, originY: 0.5 }));
    }
    root.add(addText(this, BOX.x + 56, BOX.y + 42, text, { size: 'body', wrap: BOX.w - 112, lineSpacing: 10 }));
  }

  /** 전투판의 실제 크기로: 말은 테두리 고리와 함께, 소품은 칸에 맞춰 */
  private mockBoard(root: Phaser.GameObjects.Container, item: ArtItem, tex: string, real: boolean): void {
    const big = this.add.image(280, 360, tex);
    big.setScale(380 / Math.max(big.width, big.height));
    root.add(this.add.rectangle(280, 360, 420, 420, 0x5c4e3a).setStrokeStyle(1, COLORS.border));
    root.add(big);
    BOARD_SIZES.forEach((b, n) => {
      const ox = 560 + n * 340;
      const oy = 220;
      root.add(addText(this, ox, oy - 44, b.name, { size: 'small', color: COLORS.silver }));
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const shade = (r + c) % 2 ? 0x6b5a42 : 0x62533d;
          root.add(this.add.rectangle(ox + c * b.tw, oy + r * b.th, b.tw - 2, b.th - 2, shade).setOrigin(0));
        }
      }
      const cx = ox + b.tw * 1.5;
      const cy = oy + b.th * 1.5;
      if (item.cat === 'token') {
        root.add(this.add.ellipse(cx, cy + b.r * 0.82, b.r * 1.9, b.r * 0.6, 0x000000, 0.45));
        root.add(this.add.circle(cx, cy, b.r + 3, 0x000000, 0).setStrokeStyle(4, 0x8ec8ea));
        root.add(this.add.image(cx, cy, tex).setDisplaySize(b.r * 2, b.r * 2));
      } else {
        const img = this.add.image(cx, cy, tex);
        img.setScale((real ? 1 : 0.9) * Math.min(b.tw / img.width, (b.th * 1.15) / img.height));
        root.add(img);
      }
    });
    root.add(
      addText(this, 560, 520, item.cat === 'token' ? '말은 초상화 base 의 얼굴을 자동으로 잘라 만든다.\n얼굴이 치우쳤으면 sources.json 의 face 로 조정한다.' : '소품은 묶음 그림을 칸대로 잘라 만든다.\n잘렸거나 다른 칸이 섞였으면 sources.json 의 boxes 로 조정한다.', {
        size: 'small',
        color: COLORS.silver,
        lineSpacing: 8,
      }),
    );
  }
}
