import * as Phaser from 'phaser';
import { playBgm } from '../audio';
import { BATTLES } from '../battle/maps';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { DEFENSES } from '../defense/maps';
import { announceAchievements } from '../ui/achievementToast';
import { battleRecord, minigameBest, starText, totalStars } from '../game/bookshelf';
import { isRecordedVariant, REPLAY_GROUPS, replayExtra, type ReplayEntry } from '../game/replay';
import { MINIGAMES } from '../story/routes';
import { addButton } from '../ui/button';
import { installScroll, ScrollPane } from '../ui/scroll';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const TOP = 132;
const BOTTOM = 676;
const ROW = 74;
const DEPTH = { content: 0, cover: 5, chrome: 6 };
const FIGHTS = Object.keys(BATTLES).length + Object.keys(DEFENSES).length;
/** 미니게임이 이야기의 어디쯤인지 */
const MINIGAME_PLACE: Record<string, string> = { MG01: '1장 · 저장고 길의 도랑', MG03: '3장 · 불타는 밤의 골목', MG05: '15장 · 도랑에 빠진 수레', MG04: '17장 · 숲길의 야영지', MG06: '66장 · 물웅덩이의 수레', MG08: '38장 · 젖은 장부 / 용사 5장 · 서기실', MG07: '81장 · 피란 행렬', MG09: '마왕 5막 · 외성 문 앞', MG10: '97장 · 옛 전선의 벌판' };

/** 「다시 해 보기」를 연 곳(끝나면 그리로) · 보던 자리 */
let back: { scene: string; data?: object } = { scene: 'Title' };
let lastScroll = 0;

/** 흐름도 · 모음에서 연다. 다녀온 전투 · 미니게임은 이 화면으로 돌아온다(sub.ts quitSub) */
export function openReplay(scene: Phaser.Scene, from: { scene: string; data?: object }): void {
  back = from;
  lastScroll = 0;
  scene.scene.start('Replay');
}

/**
 * 다시 해 보기: 이긴 전투 · 디펜스전과 해 본 미니게임을 이야기 순서로 보여 주고, 눌러서 다시 한다.
 * 이야기 · 저장본에는 영향이 없고 별 · 최고 결과만 남는다. 아직 이기지 못한 것은 「???」.
 */
export class ReplayScene extends Phaser.Scene {
  constructor() {
    super('Replay');
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    playBgm('title');
    this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(W, H).setDepth(4);
    const pane = new ScrollPane(this, { x: 40, y: TOP, w: W - 80, h: BOTTOM - TOP }, DEPTH.content);
    const scroll = installScroll(this, [pane]);
    // 칸 바깥은 바탕색으로 덮어 넘친 줄을 가리고, 덮인 단추가 눌리지 않게 막는다
    this.add.rectangle(0, 0, W, TOP, COLORS.bgHex).setOrigin(0).setDepth(DEPTH.cover).setInteractive();
    this.add.rectangle(0, BOTTOM, W, H - BOTTOM, COLORS.bgHex).setOrigin(0).setDepth(DEPTH.cover).setInteractive();

    const won = [...Object.keys(BATTLES), ...Object.keys(DEFENSES)].filter((id) => (battleRecord(id)?.wins ?? 0) > 0).length;
    addText(this, 40, 24, '다시 해 보기', { size: 'heading', bold: true, color: COLORS.accent }).setDepth(DEPTH.chrome);
    addText(this, 42, 76, `별 ${totalStars()} / ${FIGHTS * 3} · 이긴 싸움 ${won} / ${FIGHTS}`, { size: 'small', color: COLORS.quote }).setDepth(DEPTH.chrome);
    addText(this, W - 40, 82, '이야기와 저장본에는 영향이 없다. 별과 최고 결과만 남는다.', { size: 'tiny', color: COLORS.silver, originX: 1 }).setDepth(DEPTH.chrome);

    let y = TOP + 10;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => (pane.content.add(o), o);
    for (const g of REPLAY_GROUPS) {
      add(addText(this, 60, y + 6, g.title, { size: 'small', bold: true, color: COLORS.accent }));
      y += 44;
      for (const e of g.entries) {
        this.row(add, e, y, () => !scroll.dragged());
        y += ROW;
      }
      y += 10;
    }
    pane.setContentHeight(y - TOP + 10);
    pane.scrollTo(lastScroll);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (lastScroll = pane.scrollY));

    addButton(this, W - 140, H - 50, '돌아가기', () => this.scene.start(back.scene, back.data), { width: 200, height: 56, highlight: true, sfx: 'ui.back' }).setDepth(DEPTH.chrome);
    if (pane.max > 0) addText(this, W / 2, H - 50, '끌어서 위아래로 넘긴다', { size: 'tiny', color: COLORS.dim, originX: 0.5, originY: 0.5 }).setDepth(DEPTH.chrome);
    this.cameras.main.fadeIn(300, 0, 0, 0);
    announceAchievements(this);
  }

  private row(add: <T extends Phaser.GameObjects.GameObject>(o: T) => T, e: ReplayEntry, y: number, tap: () => boolean): void {
    const isGame = e.scene !== 'Battle' && e.scene !== 'Defense';
    const map = e.scene === 'Defense' ? DEFENSES[e.id] : BATTLES[e.id];
    const rec = isGame ? null : battleRecord(e.id);
    const best = isGame ? minigameBest(e.id) : null;
    const open = isGame ? best !== null : (rec?.wins ?? 0) > 0;
    add(this.add.rectangle(60, y, W - 140, ROW - 8, open ? 0x221d17 : 0x15120f, 0.92).setOrigin(0).setStrokeStyle(1, open ? COLORS.border : 0x3a352e));
    if (!open) {
      add(addText(this, 80, y + (ROW - 8) / 2, '???', { size: 'small', bold: true, color: COLORS.dim, originY: 0.5 }));
      add(addText(this, 160, y + (ROW - 8) / 2, isGame ? '아직 해 보지 못한 미니게임' : '아직 이기지 못한 싸움', { size: 'tiny', color: COLORS.dim, originY: 0.5 }));
      return;
    }
    const name = isGame ? `미니게임 「${MINIGAMES[e.id].name}」` : `「${map?.name ?? e.id}」`;
    const place = isGame ? MINIGAME_PLACE[e.id] : (map?.place ?? '');
    add(addText(this, 80, y + 10, name, { size: 'small', bold: true, color: COLORS.text }));
    add(addText(this, 80, y + 38, place, { size: 'tiny', color: COLORS.silver }));
    const score = isGame ? `최고 「${MINIGAMES[e.id].results[best!]}」` : `${starText(rec?.best)}  이김 ${rec?.wins ?? 0}`;
    add(addText(this, 610, y + (ROW - 8) / 2, score, { size: 'small', color: COLORS.quote, originY: 0.5 }));

    const go = (extra?: Record<string, number>) => () => {
      if (!tap()) return;
      this.scene.start(e.scene, { id: e.id, from: 'replay', extra });
    };
    const recorded = rec?.extra;
    const buttons = e.variants?.length
      ? e.variants.map((v) => ({ label: v.label, onTap: go(replayExtra(e, recorded, v)), lit: isRecordedVariant(recorded, v) }))
      : [{ label: '다시 하기', onTap: go(replayExtra(e, recorded)), lit: true }];
    const bw = buttons.length > 2 ? 104 : 132;
    buttons.forEach((b, i) => {
      const x = W - 100 - (buttons.length - 1 - i) * (bw + 8) - bw / 2;
      add(addButton(this, x, y + (ROW - 8) / 2, b.label, b.onTap, { width: bw, height: 48, size: 'tiny', highlight: b.lit }));
    });
  }
}
