import * as Phaser from 'phaser';
import { playSfx } from '../audio';
import { COLORS, DEV_MODE, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { isUnlocked, shelfSnapshot } from '../game/bookshelf';
import { ENDINGS, isRouteId, routeChapters } from '../story/routes';
import { addButton } from '../ui/button';
import { addText } from '../ui/text';
import { showToast } from '../ui/toast';
import { fitCamera } from '../viewport';

/**
 * 이름의 벽(설계서 3.4): 주인공 고르기. 새겨진 이름만 고를 수 있고, 아직 만나지 않은 이름은 깎여 지워져 있다.
 * 지워진 자리에는 이름을 쓰지 않는다(누가 나올지 미리 알려 주지 않으려고).
 */
interface Slab {
  id: string;
  name: string;
  role: string;
  about: string;
}

const MAIN: Slab[] = [
  { id: 'chail', name: '차일', role: '원작의 눈 · 마족 일꾼', about: '누구도 무기로 보지 않은 장갑을,\n단 한 사람만 무기라고 믿었다.' },
  { id: 'arthur', name: '아서', role: '인간의 눈 · 이름 없는 용사', about: '증표 하나에 한 계단.\n그 계단 아래를 묻는 이는 없었다.' },
  { id: 'maou', name: '마왕', role: '왕좌의 눈 · 마족의 왕', about: '마족이라면 누구나 아는 노래가 있다.\n이것은 그 노래가 생기기 전의 밤.' },
];
/** 외전 주인공 자리(설계서 3.3) — 이름은 새겨질 때까지 보이지 않는다 */
const SIDE_COUNT = 9;

export class NameWallScene extends Phaser.Scene {
  constructor() {
    super('NameWall');
  }

  create(): void {
    fitCamera(this);
    this.add.image(0, 0, 'ph.stone').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    addText(this, GAME_WIDTH / 2, 54, '이름의 벽', { size: 'heading', color: COLORS.accent, bold: true, originX: 0.5 });
    addText(this, GAME_WIDTH / 2, 104, '누구의 눈으로 볼 것인가', { size: 'small', color: COLORS.silver, originX: 0.5 });

    MAIN.forEach((s, i) => this.mainSlab(s, 360 + i * 280, 320));
    addText(this, GAME_WIDTH / 2, 540, '외전 — 이야기 속에서 만나면 이름이 새겨진다', { size: 'tiny', color: COLORS.dim, originX: 0.5 });
    for (let i = 0; i < SIDE_COUNT; i++) this.erased(GAME_WIDTH / 2 + (i - (SIDE_COUNT - 1) / 2) * 118, 620, 100, 84, false);

    addButton(this, 120, GAME_HEIGHT - 44, '돌아가기', () => this.scene.start('Title'), { width: 180, height: 52, sfx: 'ui.back' });
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private mainSlab(s: Slab, x: number, y: number): void {
    if (!isUnlocked(s.id) && !DEV_MODE) {
      this.erased(x, y, 236, 300, true, '차일의 1막을 끝내면 이 이름이 새겨진다.');
      return;
    }
    const slab = this.add.rectangle(x, y, 236, 300, 0x2a2621, 1).setStrokeStyle(2, COLORS.accentHex).setInteractive({ useHandCursor: true });
    addText(this, x, y - 72, s.name, { size: 'title', bold: true, color: '#e6d3ad', originX: 0.5, originY: 0.5 });
    addText(this, x, y - 14, s.role, { size: 'tiny', color: COLORS.accent, originX: 0.5, originY: 0.5 });
    addText(this, x, y + 46, s.about, { size: 'tiny', color: COLORS.silver, originX: 0.5, originY: 0.5, align: 'center', lineSpacing: 4 });
    this.add.rectangle(x, y + 94, 168, 1, COLORS.accentHex, 0.35);
    addText(this, x, y + 120, this.progressOf(s.id), { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 });
    this.tweens.add({ targets: slab, alpha: 0.86, duration: 1400, yoyo: true, repeat: -1 });
    slab.on('pointerup', () => {
      playSfx('carve');
      this.scene.start('Slots', { mode: 'new', route: s.id });
    });
  }

  /** 진행도: 차일은 본 엔딩 수, 프롤로그는 끝냈는지 */
  private progressOf(id: string): string {
    const shelf = shelfSnapshot();
    if (!isRouteId(id)) return '';
    const chapters = routeChapters(id);
    if (id === 'chail') {
      const all = Object.entries(ENDINGS).filter(([, e]) => e.route === id);
      const seen = all.filter(([k]) => shelf.endings.includes(k)).length;
      const cleared = chapters.filter((c) => shelf.cleared.includes(c)).length;
      return `1막 ${cleared} / ${chapters.length}장 · 엔딩 ${seen} / ${all.length}`;
    }
    return chapters.every((c) => shelf.cleared.includes(c)) ? '프롤로그 끝냄 ✓' : '프롤로그';
  }

  private erased(x: number, y: number, w: number, h: number, big: boolean, why = '아직 새겨지지 않은 이름이다.'): void {
    const slab = this.add.rectangle(x, y, w, h, 0x1e1c19, 1).setStrokeStyle(1, 0x3a352e).setInteractive();
    const g = this.add.graphics();
    g.lineStyle(big ? 3 : 2, 0x4a443b, 0.9);
    let seed = Math.round(x * 7 + y);
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < (big ? 9 : 5); i++) {
      const yy = y - h * 0.28 + rnd() * h * 0.5;
      g.lineBetween(x - w * 0.32, yy + (rnd() - 0.5) * 12, x + w * 0.32, yy + (rnd() - 0.5) * 12);
    }
    if (big) addText(this, x, y + h / 2 - 34, '— 지워진 이름 —', { size: 'tiny', color: COLORS.dim, originX: 0.5 });
    slab.on('pointerup', () => showToast(this, why));
  }
}
