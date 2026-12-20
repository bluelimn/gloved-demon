import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playSfx } from '../audio';
import { COLORS, DEV_MODE, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { isUnlocked, shelfSnapshot, unlock } from '../game/bookshelf';
import { ACTS, CHAPTERS, ENDINGS, isRouteId, ROUTES, routeChapters } from '../story/routes';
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

/** 본편 주인공 셋(설계서 3.2). 인간 본편은 1막 습격 파티의 막내 용사 루카(막별/용사1막.md). */
const MAIN: Array<Slab | null> = [
  { id: 'chail', name: '차일', role: '마족의 눈 · 숲 마을의 일꾼', about: '누구도 무기로 보지 않은 장갑을,\n단 한 사람만 무기라고 믿었다.' },
  { id: 'hero', name: '루카', role: '인간의 눈 · 변경의 막내 용사', about: '적을 모두 물리치면, 더는\n어느 마을도 불타지 않는다고\n믿었다.' },
  { id: 'maou', name: '마왕', role: '왕좌의 눈 · 마족의 왕', about: '마족이라면 누구나 아는 노래가 있다.\n이것은 그 노래가 생기기 전의 밤.' },
];
/** 외전 주인공(설계서 3.3). 새겨진 외전만 이름이 보인다. 나머지 자리는 지워진 이름 */
const SIDE: Array<{ id: string; name: string; when: string }> = [
  { id: 'arthur', name: '아서', when: '차일의 1막을 끝내면 이 이름이 새겨진다.' },
  { id: 'soen', name: '소엔', when: '차일의 1막을 끝내면 이 이름이 새겨진다.' },
  { id: 'kardan', name: '카르단', when: '차일의 3막에서, 자플랜의 인정식을 보고 나면 이 이름이 새겨진다.' },
  { id: 'gr', name: '그르', when: '차일의 3막에서, 오크의 숲을 지나고 나면 이 이름이 새겨진다.' },
  { id: 'sam', name: '샘', when: '차일의 2막을 끝내면 이 이름이 새겨진다.' },
  { id: 'dwik', name: '드위크', when: '차일의 2막을 끝내면 이 이름이 새겨진다.' },
  { id: 'eiris', name: '에이리스', when: '차일의 2막을 끝내면 이 이름이 새겨진다.' },
  { id: 'baldric', name: '발데릭', when: '차일의 6막에서, 무너지지 않는 방벽 앞에 서면 이 이름이 새겨진다.' },
  { id: 'teo', name: '테오', when: '차일의 6막에서, 무너지지 않는 방벽 앞에 서면 이 이름이 새겨진다.' },
];
const SIDE_COUNT = 10;

export class NameWallScene extends Phaser.Scene {
  constructor() {
    super('NameWall');
  }

  create(): void {
    fitCamera(this);
    // 이름이 새겨지기 전에 그 장을 끝낸 책장도(예: 용사 루트가 생기기 전에 1막을 끝냄) 이름을 새긴다
    const cleared = shelfSnapshot().cleared;
    for (const [ch, def] of Object.entries(CHAPTERS)) if (def.unlocks && cleared.includes(ch)) unlock(def.unlocks);
    const back = this.add.image(0, 0, 'ph.stone').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    // 화면 그림 U10(돌벽)이 있으면 코드로 그린 돌벽 대신
    void loadAssets(this, ['ui.stone_wall']).then(() => {
      if (this.sys.isActive() && this.textures.exists('ui.stone_wall')) back.setTexture('ui.stone_wall').setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    });
    this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    addText(this, GAME_WIDTH / 2, 54, '이름의 벽', { size: 'heading', color: COLORS.accent, bold: true, originX: 0.5 });
    addText(this, GAME_WIDTH / 2, 104, '누구의 눈으로 볼 것인가', { size: 'small', color: COLORS.silver, originX: 0.5 });

    MAIN.forEach((s, i) => {
      const x = 360 + i * 280;
      if (s) this.mainSlab(s, x, 320);
      else this.erased(x, 320, 236, 300, true, '인간의 눈. 아직 새겨지지 않은 이름이다(다음 업데이트).');
    });
    addText(this, GAME_WIDTH / 2, 540, '외전 — 이야기 속에서 만나면 이름이 새겨진다', { size: 'tiny', color: COLORS.dim, originX: 0.5 });
    // 세 본편의 최종 엔딩을 모두 보면 진엔딩 힌트가 열린다(결말.md 8절)
    const ends = shelfSnapshot().endings;
    const finished = MAIN.filter((s) => s && this.finished(s.id)).length;
    if (finished === MAIN.length && !ends.includes('no_one_erased')) {
      addText(this, GAME_WIDTH / 2, 140, `세 눈의 끝을 모두 보았다 — ${ENDINGS.no_one_erased?.hint ?? ''}`, {
        size: 'tiny',
        color: COLORS.quote,
        originX: 0.5,
        wrap: 1000,
        align: 'center',
      });
    }
    for (let i = 0; i < SIDE_COUNT; i++) {
      const x = GAME_WIDTH / 2 + (i - (SIDE_COUNT - 1) / 2) * 112;
      const side = SIDE[i];
      if (side) this.sideSlab(side, x, 620);
      else this.erased(x, 620, 100, 84, false);
    }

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

  /** 외전 자리: 새겨지면 이름과 진행이 보이고, 누르면 그 외전을 시작한다 */
  private sideSlab(s: { id: string; name: string; when: string }, x: number, y: number): void {
    if (!isUnlocked(s.id) && !DEV_MODE) {
      this.erased(x, y, 100, 84, false, s.when);
      return;
    }
    const slab = this.add.rectangle(x, y, 100, 84, 0x2a2621, 1).setStrokeStyle(2, COLORS.accentHex).setInteractive({ useHandCursor: true });
    addText(this, x, y - 12, s.name, { size: 'body', bold: true, color: '#e6d3ad', originX: 0.5, originY: 0.5 });
    addText(this, x, y + 22, this.progressOf(s.id), { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 });
    this.tweens.add({ targets: slab, alpha: 0.86, duration: 1400, yoyo: true, repeat: -1 });
    slab.on('pointerup', () => {
      playSfx('carve');
      this.scene.start('Slots', { mode: 'new', route: s.id });
    });
  }

  /** 진행도: 막이 있는 루트(차일 · 용사)는 본편 장(우회 갈래 빼고)과 본 결말 수, 프롤로그 · 외전은 끝냈는지 */
  private progressOf(id: string): string {
    const shelf = shelfSnapshot();
    if (!isRouteId(id)) return '';
    const chapters = routeChapters(id);
    if (Object.values(ACTS).some((a) => a.route === id)) {
      const main = chapters.filter((c) => !CHAPTERS[c].detour);
      const all = Object.entries(ENDINGS).filter(([, e]) => e.route === id);
      const seen = all.filter(([k]) => shelf.endings.includes(k)).length;
      const cleared = main.filter((c) => shelf.cleared.includes(c)).length;
      return `${cleared} / ${main.length}장 · 결말 ${seen} / ${all.length}${this.finished(id) ? ' · 끝' : ''}`;
    }
    const done = chapters.every((c) => shelf.cleared.includes(c));
    if (ROUTES[id].side) return done ? '외전 ✓' : '외전';
    return done ? '프롤로그 끝냄 ✓' : '프롤로그';
  }

  /** 이 본편의 최종 엔딩(진엔딩 포함)을 하나라도 봤는가 */
  private finished(id: string): boolean {
    const seen = shelfSnapshot().endings;
    return Object.entries(ENDINGS).some(([k, e]) => e.route === id && (e.kind === '최종 엔딩' || e.kind === '진엔딩') && seen.includes(k));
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
