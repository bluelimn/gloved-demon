import * as Phaser from 'phaser';
import { playBgm, playSfx } from '../audio';
import { BATTLES } from '../battle/maps';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { DEFENSES } from '../defense/maps';
import { battleRecord, shelfSnapshot, starText } from '../game/bookshelf';
import { loadSave, rewindTo, storeSave } from '../game/save';
import { ACTS, CHAPTERS, ENDINGS, ROUTES, routeChapters } from '../story/routes';
import { addButton } from '../ui/button';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;

/**
 * 흐름도 · 엔딩(설계서 4.1 · 4.5): 왼쪽은 이 저장본의 장 줄기와 큰 선택(누르면 그 분기점에서 다시).
 * 「만약」 우회 갈래는 줄기 옆으로 갈라졌다가 돌아오는 가지로 그린다(아직 안 간 가지는 「???」).
 * 오른쪽은 이 기기에서 본 막 결산 · 이른 엔딩과 전투 기록. 못 본 것은 「???」, 하나라도 보면 힌트가 한 줄 열린다.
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
    // 왼쪽: 이 루트의 장 줄기(우회 갈래는 오른쪽으로 비켜 선 가지)
    const x0 = 70;
    const xd = x0 + 34;
    const ROW = 46;
    let y = 128;
    const g = this.add.graphics();
    addText(this, x0 - 20, 76, save ? `${save.name}의 흐름 — ${ROUTES[route].span}` : '저장본이 없다', { size: 'small', color: COLORS.silver });
    const chapters = routeChapters(route);
    const rowY: Record<string, number> = {};
    chapters.forEach((ch) => {
      rowY[ch] = y;
      y += ROW;
    });
    let prevMain: number | null = null;
    for (const ch of chapters) {
      const def = CHAPTERS[ch];
      const cy = rowY[ch];
      const cleared = shelf.cleared.includes(ch);
      const here = save?.chapter === ch;
      const color = here ? COLORS.majorHex : cleared ? COLORS.accentHex : COLORS.border;
      const visited = cleared || here || !!save?.choices.some((r) => r.chapter === ch);
      if (def.detour) {
        // 갈라지는 가지: from 장에서 비켜 나와 to 장으로 돌아간다
        const from = rowY[def.detour.from] ?? cy - ROW;
        const to = rowY[def.detour.to] ?? cy + ROW;
        g.lineStyle(2, visited ? COLORS.accentHex : COLORS.border, visited ? 0.9 : 0.5);
        g.lineBetween(x0, from, xd, from + 16).lineBetween(xd, from + 16, xd, cy - 8);
        g.lineBetween(xd, cy + 8, xd, to - 16).lineBetween(xd, to - 16, x0, to);
        g.fillStyle(color, 1).fillCircle(xd, cy, here ? 8 : 6);
        addText(this, xd + 18, cy, visited ? def.title : '만약. ???', { size: 'tiny', color: visited ? COLORS.quote : COLORS.dim, originY: 0.5 });
      } else {
        if (prevMain !== null) g.lineStyle(3, color, 0.9).lineBetween(x0, prevMain + 8, x0, cy - 8);
        g.fillStyle(color, 1).fillCircle(x0, cy, here ? 9 : 7);
        addText(this, x0 + 22, cy, def.title, { size: 'small', color: cleared || here ? COLORS.text : COLORS.dim, originY: 0.5 });
        prevMain = cy;
      }
      const major = save?.choices.find((r) => r.chapter === ch && r.major);
      if (major) {
        addText(this, x0 + 330, cy, `◆ ${major.options[major.chosen]}`, { size: 'tiny', color: COLORS.quote, originY: 0.5, wrap: 330 });
      }
      if (save?.snaps[ch]) {
        addButton(this, x0 + 730, cy, '여기서 다시', () => this.rewind(ch), { width: 140, height: 38, size: 'tiny' });
      }
    }
    if (route !== 'chail') {
      g.lineStyle(3, COLORS.border, 0.6).lineBetween(x0, y - ROW + 8, x0, y - 8);
      g.fillStyle(COLORS.border, 1).fillCircle(x0, y, 7);
      addText(this, x0 + 22, y, ROUTES[route].side ? `${ROUTES[route].name} 외전 — 다음 장 ???` : `${ROUTES[route].name} 본편 — ???`, { size: 'small', color: COLORS.dim, originY: 0.5 });
    }

    // 오른쪽: 결산 · 엔딩(프롤로그 · 외전은 기억된 선택)과 전투 기록
    const rx = 900;
    let ry = 76;
    if (Object.values(ACTS).some((a) => a.route === route)) {
      const anySeen = shelf.endings.length > 0;
      const kinds = [...new Set([...Object.values(ACTS).filter((a) => a.route === route).map((a) => a.kind), '이른 엔딩' as const])].filter((kind) =>
        Object.values(ENDINGS).some((e) => e.route === route && e.kind === kind),
      );
      for (const kind of kinds) {
        addText(this, rx, ry, kind, { size: 'small', bold: true, color: COLORS.accent });
        ry += 36;
        for (const [id, e] of Object.entries(ENDINGS).filter(([, x]) => x.route === route && x.kind === kind)) {
          const seen = shelf.endings.includes(id);
          addText(this, rx, ry, seen ? `「${e.name}」` : '「???」', { size: 'small', bold: true, color: seen ? COLORS.quote : COLORS.dim });
          const t = addText(this, rx, ry + 28, seen ? e.about : anySeen ? `힌트: ${e.hint}` : '결말을 하나 보면 힌트가 열린다', {
            size: 'tiny',
            color: COLORS.silver,
            wrap: 340,
          });
          ry += 34 + t.height + 8;
        }
        ry += 6;
      }
    } else {
      addText(this, rx, ry, '기억된 선택', { size: 'small', bold: true, color: COLORS.accent });
      ry += 34;
      const majors = save?.choices.filter((r) => r.major) ?? [];
      for (const r of majors) {
        const t = addText(this, rx, ry, `◆ ${r.options[r.chosen]}`, { size: 'tiny', color: COLORS.quote, wrap: 340 });
        ry += t.height + 14;
      }
      if (!majors.length) {
        addText(this, rx, ry, '아직 없다', { size: 'tiny', color: COLORS.dim });
        ry += 30;
      }
      addText(this, rx, ry, ROUTES[route].side ? '이 선택들은 본편에서 열쇠가 된다.' : '이 선택들은 본편에서 다시 불린다.', { size: 'tiny', color: COLORS.silver, wrap: 340 });
      ry += 50;
    }
    // 전투 기록: 두 줄로 나눠 좁게
    addText(this, rx, ry + 4, '전투 기록', { size: 'small', bold: true, color: COLORS.accent });
    ry += 38;
    const fights = Object.entries({ ...BATTLES, ...DEFENSES } as Record<string, { name: string }>);
    fights.forEach(([id], i) => {
      const r = battleRecord(id);
      const col = i % 2;
      const rowAt = ry + Math.floor(i / 2) * 24;
      addText(this, rx + col * 175, rowAt, `${id} ${r ? `이김 ${r.wins}${r.best ? ` · ${starText(r.best)}` : ''}` : '—'}`, { size: 'tiny', color: r ? COLORS.text : COLORS.dim });
    });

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
