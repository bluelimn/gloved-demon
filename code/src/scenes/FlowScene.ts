import * as Phaser from 'phaser';
import { playBgm, playSfx } from '../audio';
import { BATTLES } from '../battle/maps';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { DEFENSES } from '../defense/maps';
import { battleRecord, shelfSnapshot, starText } from '../game/bookshelf';
import { loadSave, rewindTo, storeSave } from '../game/save';
import { ACTS, CHAPTERS, ENDINGS, ROUTES, routeChapters } from '../story/routes';
import { addButton } from '../ui/button';
import { openDialog } from '../ui/dom';
import { installScroll, ScrollPane } from '../ui/scroll';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
/** 스크롤 칸의 위아래(그 바깥은 제목 · 닫기 단추 자리) */
const TOP = 108;
const BOTTOM = 676;
const DEPTH = { content: 0, cover: 5, chrome: 6 };

/**
 * 흐름도 · 엔딩(설계서 4.1 · 4.5): 왼쪽은 이 저장본의 장 줄기와 큰 선택(누르면 그 분기점에서 다시).
 * 「만약」 우회 갈래는 줄기 옆으로 갈라졌다가 돌아오는 가지로 그린다(아직 안 간 가지는 「???」).
 * 오른쪽은 이 기기에서 본 막 결산 · 이른 엔딩과 전투 기록. 못 본 것은 「???」, 하나라도 보면 힌트가 한 줄 열린다.
 * 두 칸은 따로 끌어서(휠도) 스크롤한다. 열면 지금 있는 장이 왼쪽 칸 가운데에 온다.
 */
export class FlowScene extends Phaser.Scene {
  private busy = false;

  constructor() {
    super('Flow');
  }

  create(data: { back?: string }): void {
    fitCamera(this);
    this.busy = false;
    const back = data?.back ?? 'Title';
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.backdrop(0, H);
    playBgm('title');

    const save = loadSave();
    const shelf = shelfSnapshot();
    const route = save?.route ?? 'chail';
    const left = new ScrollPane(this, { x: 30, y: TOP, w: 850, h: BOTTOM - TOP }, DEPTH.content);
    const right = new ScrollPane(this, { x: 890, y: TOP, w: 380, h: BOTTOM - TOP }, DEPTH.content);
    const scroll = installScroll(this, [left, right]);
    const L = <T extends Phaser.GameObjects.GameObject>(o: T): T => (left.content.add(o), o);
    const R = <T extends Phaser.GameObjects.GameObject>(o: T): T => (right.content.add(o), o);

    // 칸 바깥(제목 · 닫기 줄)은 같은 바탕으로 덮어 넘친 내용을 가린다
    this.backdrop(0, TOP, DEPTH.cover);
    this.backdrop(BOTTOM, H, DEPTH.cover);
    addText(this, 40, 24, '흐름도 · 엔딩', { size: 'heading', bold: true, color: COLORS.accent }).setDepth(DEPTH.chrome);

    // 왼쪽: 이 루트의 장 줄기(우회 갈래는 오른쪽으로 비켜 선 가지)
    const x0 = 70;
    const xd = x0 + 34;
    const ROW = 46;
    let y = TOP + 26;
    const g = L(this.add.graphics());
    addText(this, x0 - 20, 76, save ? `${save.name}의 흐름 — ${ROUTES[route].span}` : '저장본이 없다', { size: 'small', color: COLORS.silver }).setDepth(DEPTH.chrome);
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
        L(addText(this, xd + 18, cy, visited ? def.title : '만약. ???', { size: 'tiny', color: visited ? COLORS.quote : COLORS.dim, originY: 0.5 }));
      } else {
        if (prevMain !== null) g.lineStyle(3, color, 0.9).lineBetween(x0, prevMain + 8, x0, cy - 8);
        g.fillStyle(color, 1).fillCircle(x0, cy, here ? 9 : 7);
        L(addText(this, x0 + 22, cy, def.title, { size: 'small', color: cleared || here ? COLORS.text : COLORS.dim, originY: 0.5 }));
        prevMain = cy;
      }
      const major = save?.choices.find((r) => r.chapter === ch && r.major);
      if (major) {
        L(addText(this, x0 + 330, cy, `◆ ${major.options[major.chosen]}`, { size: 'tiny', color: COLORS.quote, originY: 0.5, wrap: 330 }));
      }
      if (save?.snaps[ch]) {
        // 끌다가 이 단추 위에서 손을 뗀 것은 누름으로 치지 않는다
        L(addButton(this, x0 + 730, cy, '여기서 다시', () => !scroll.dragged() && void this.rewind(ch), { width: 140, height: 38, size: 'tiny' }));
      }
    }
    if (route !== 'chail') {
      g.lineStyle(3, COLORS.border, 0.6).lineBetween(x0, y - ROW + 8, x0, y - 8);
      g.fillStyle(COLORS.border, 1).fillCircle(x0, y, 7);
      L(addText(this, x0 + 22, y, ROUTES[route].side ? `${ROUTES[route].name} 외전 — 다음 장 ???` : `${ROUTES[route].name} 본편 — ???`, { size: 'small', color: COLORS.dim, originY: 0.5 }));
      y += ROW;
    }
    left.setContentHeight(y - ROW / 2 - TOP + 12);
    const at = save ? rowY[save.chapter] : undefined;
    if (at !== undefined) left.centerOn(at);

    // 오른쪽: 결산 · 엔딩(프롤로그 · 외전은 기억된 선택)과 전투 기록
    const rx = 900;
    let ry = TOP + 6;
    if (Object.values(ACTS).some((a) => a.route === route)) {
      const anySeen = shelf.endings.length > 0;
      const kinds = [
        ...new Set([...Object.values(ACTS).filter((a) => a.route === route).map((a) => a.kind), '진엔딩' as const, '이른 엔딩' as const]),
      ].filter((kind) =>
        Object.values(ENDINGS).some((e) => e.route === route && e.kind === kind),
      );
      for (const kind of kinds) {
        R(addText(this, rx, ry, kind, { size: 'small', bold: true, color: COLORS.accent }));
        ry += 36;
        for (const [id, e] of Object.entries(ENDINGS).filter(([, x]) => x.route === route && x.kind === kind)) {
          const seen = shelf.endings.includes(id);
          R(addText(this, rx, ry, seen ? `「${e.name}」` : '「???」', { size: 'small', bold: true, color: seen ? COLORS.quote : COLORS.dim }));
          const t = R(
            addText(this, rx, ry + 28, seen ? e.about : anySeen ? `힌트: ${e.hint}` : '결말을 하나 보면 힌트가 열린다', {
              size: 'tiny',
              color: COLORS.silver,
              wrap: 340,
            }),
          );
          ry += 34 + t.height + 8;
        }
        ry += 6;
      }
    } else {
      R(addText(this, rx, ry, '기억된 선택', { size: 'small', bold: true, color: COLORS.accent }));
      ry += 34;
      const majors = save?.choices.filter((r) => r.major) ?? [];
      for (const r of majors) {
        const t = R(addText(this, rx, ry, `◆ ${r.options[r.chosen]}`, { size: 'tiny', color: COLORS.quote, wrap: 340 }));
        ry += t.height + 14;
      }
      if (!majors.length) {
        R(addText(this, rx, ry, '아직 없다', { size: 'tiny', color: COLORS.dim }));
        ry += 30;
      }
      R(addText(this, rx, ry, ROUTES[route].side ? '이 선택들은 본편에서 열쇠가 된다.' : '이 선택들은 본편에서 다시 불린다.', { size: 'tiny', color: COLORS.silver, wrap: 340 }));
      ry += 50;
    }
    // 전투 기록: 두 줄로 나눠 좁게
    R(addText(this, rx, ry + 4, '전투 기록', { size: 'small', bold: true, color: COLORS.accent }));
    ry += 38;
    const fights = Object.entries({ ...BATTLES, ...DEFENSES } as Record<string, { name: string }>);
    fights.forEach(([id], i) => {
      const r = battleRecord(id);
      const col = i % 2;
      const rowAt = ry + Math.floor(i / 2) * 24;
      R(addText(this, rx + col * 175, rowAt, `${id} ${r ? `이김 ${r.wins}${r.best ? ` · ${starText(r.best)}` : ''}` : '—'}`, { size: 'tiny', color: r ? COLORS.text : COLORS.dim }));
    });
    ry += Math.ceil(fights.length / 2) * 24;
    right.setContentHeight(ry - TOP + 12);

    if (left.max > 0 || right.max > 0) {
      addText(this, W / 2 - 100, H - 50, '끌어서 위아래로 넘긴다', { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 }).setDepth(DEPTH.chrome);
    }
    addButton(this, W - 140, H - 50, '닫기', () => this.scene.start(back), { width: 200, height: 56, highlight: true, sfx: 'ui.back' }).setDepth(DEPTH.chrome);
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  /**
   * 바탕(돌결 + 가장자리 어둠)의 y0 ~ y1 띠. depth 를 주면 그 아래의 스크롤 내용을 덮고, 덮인 단추가 눌리지 않게 막는다.
   */
  private backdrop(y0: number, y1: number, depth?: number): void {
    const band = (key: string, alpha: number) => {
      const img = this.add.image(0, 0, key).setOrigin(0).setDisplaySize(W, H).setAlpha(alpha);
      const f = img.frame;
      img.setCrop(0, (y0 / H) * f.height, f.width, ((y1 - y0) / H) * f.height);
      return img;
    };
    const parts: Array<Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle> = [];
    if (depth !== undefined) parts.push(this.add.rectangle(0, y0, W, y1 - y0, COLORS.bgHex).setOrigin(0).setInteractive());
    parts.push(band('ph.stone', 0.35), band('fx.vignette', 1));
    if (depth !== undefined) for (const p of parts) p.setDepth(depth);
  }

  private async rewind(chapter: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const ok = await openDialog({
      title: `${CHAPTERS[chapter]?.title ?? chapter} — 여기서 다시`,
      message: '이 장의 큰 선택 직전으로 돌아갑니다.\n이 저장본에서 그 뒤에 한 진행은 지워집니다(본 결말 · 모음은 남습니다).',
      ok: '여기서 다시',
    });
    this.busy = false;
    if (ok === null || !this.scene.isActive()) return;
    const s = loadSave();
    if (!s || !rewindTo(s, chapter)) return;
    storeSave(s);
    playSfx('choice.major');
    this.scene.start('Story');
  }
}
