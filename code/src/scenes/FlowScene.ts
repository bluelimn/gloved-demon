import * as Phaser from 'phaser';
import { playBgm, playSfx } from '../audio';
import { BATTLES } from '../battle/maps';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { DEFENSES } from '../defense/maps';
import { battleRecord, shelfSnapshot } from '../game/bookshelf';
import { loadSave, rewindTo, storeSave } from '../game/save';
import { CHAPTERS, ENDINGS, ROUTES, routeChapters } from '../story/routes';
import { addButton } from '../ui/button';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;

/**
 * 흐름도 · 엔딩(설계서 4.5): 왼쪽은 이 저장본의 장 줄기와 큰 선택(누르면 그 분기점에서 다시),
 * 오른쪽은 이 기기에서 본 엔딩과 전투 기록. 못 본 엔딩은 「???」, 엔딩을 하나라도 보면 힌트가 한 줄 열린다.
 */
export class FlowScene extends Phaser.Scene {
  constructor() {
    super('Flow');
  }

  create(data: { back?: string }): void {
    fitCamera(this);
    const back = data?.back ?? 'Title';
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.add.image(0, 0, 'ph.stone').setOrigin(0).setDisplaySize(W, H).setAlpha(0.35);
    this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(W, H);
    playBgm('title');
    addText(this, 40, 24, '흐름도 · 엔딩', { size: 'heading', bold: true, color: COLORS.accent });

    const save = loadSave();
    const shelf = shelfSnapshot();
    const route = save?.route ?? 'chail';
    // 왼쪽: 이 루트의 장 줄기
    const x0 = 70;
    let y = 128;
    const g = this.add.graphics();
    addText(this, x0 - 20, 76, save ? `${save.name}의 흐름 — ${ROUTES[route].span}` : '저장본이 없다', { size: 'small', color: COLORS.silver });
    const chapters = routeChapters(route);
    chapters.forEach((ch, i) => {
      const cleared = shelf.cleared.includes(ch);
      const here = save?.chapter === ch;
      const color = here ? COLORS.majorHex : cleared ? COLORS.accentHex : COLORS.border;
      if (i) g.lineStyle(3, color, 0.9).lineBetween(x0, y - 44, x0, y - 6);
      g.fillStyle(color, 1).fillCircle(x0, y, here ? 9 : 7);
      addText(this, x0 + 22, y, CHAPTERS[ch].title, { size: 'small', color: cleared || here ? COLORS.text : COLORS.dim, originY: 0.5 });
      const major = save?.choices.find((r) => r.chapter === ch && r.major);
      if (major) {
        addText(this, x0 + 300, y, `◆ ${major.options[major.chosen]}`, { size: 'tiny', color: COLORS.quote, originY: 0.5, wrap: 300 });
      }
      if (save?.snaps[ch]) {
        addButton(this, x0 + 700, y, '여기서 다시', () => this.rewind(ch), { width: 150, height: 40, size: 'tiny' });
      }
      y += 50;
    });
    if (route !== 'chail') {
      g.lineStyle(3, COLORS.border, 0.6).lineBetween(x0, y - 44, x0, y - 6);
      g.fillStyle(COLORS.border, 1).fillCircle(x0, y, 7);
      addText(this, x0 + 22, y, `${ROUTES[route].name} 본편 — ???`, { size: 'small', color: COLORS.dim, originY: 0.5 });
    }

    // 오른쪽: 엔딩(프롤로그는 기억된 선택)과 전투 기록
    const rx = 880;
    let ry = 110;
    if (route === 'chail') {
      addText(this, rx, 76, '엔딩', { size: 'small', bold: true, color: COLORS.accent });
      const anySeen = shelf.endings.length > 0;
      for (const [id, e] of Object.entries(ENDINGS).filter(([, x]) => x.route === route)) {
        const seen = shelf.endings.includes(id);
        addText(this, rx, ry, seen ? `「${e.name}」` : '「???」', { size: 'body', bold: true, color: seen ? COLORS.quote : COLORS.dim });
        addText(this, rx, ry + 34, seen ? e.kind : anySeen ? `힌트: ${e.hint}` : '엔딩을 하나 보면 힌트가 열린다', {
          size: 'tiny',
          color: COLORS.silver,
          wrap: 360,
        });
        ry += 96;
      }
    } else {
      addText(this, rx, 76, '기억된 선택', { size: 'small', bold: true, color: COLORS.accent });
      const majors = save?.choices.filter((r) => r.major) ?? [];
      for (const r of majors) {
        const t = addText(this, rx, ry, `◆ ${r.options[r.chosen]}`, { size: 'tiny', color: COLORS.quote, wrap: 360 });
        ry += t.height + 14;
      }
      if (!majors.length) {
        addText(this, rx, ry, '아직 없다', { size: 'tiny', color: COLORS.dim });
        ry += 30;
      }
      addText(this, rx, ry, '이 선택들은 본편에서 다시 불린다.', { size: 'tiny', color: COLORS.silver, wrap: 360 });
      ry += 50;
    }
    addText(this, rx, ry + 6, '전투 기록', { size: 'small', bold: true, color: COLORS.accent });
    ry += 40;
    const fights = { ...BATTLES, ...DEFENSES } as Record<string, { name: string }>;
    for (const [id, m] of Object.entries(fights)) {
      const r = battleRecord(id);
      addText(this, rx, ry, `${id} 「${m.name}」 ${r ? `이김 ${r.wins}${r.best ? ` · 최고 ${r.best}` : ''}` : '—'}`, { size: 'tiny', color: r ? COLORS.text : COLORS.dim });
      ry += 26;
    }

    addButton(this, W - 140, H - 50, '닫기', () => this.scene.start(back), { width: 200, height: 56, highlight: true, sfx: 'ui.back' });
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private rewind(chapter: string): void {
    const s = loadSave();
    if (!s || !rewindTo(s, chapter)) return;
    storeSave(s);
    playSfx('choice.major');
    this.scene.start('Story');
  }
}
