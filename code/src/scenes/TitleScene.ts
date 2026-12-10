import * as Phaser from 'phaser';
import { playBgm } from '../audio';
import { BATTLES } from '../battle/maps';
import { COLORS, DEV_MODE, GAME_HEIGHT, GAME_WIDTH, VERSION } from '../config';
import { battleRecord } from '../game/bookshelf';
import { formatPlayTime, loadSave } from '../game/save';
import { activeSlot } from '../game/storage';
import { DIFFICULTY_NAMES, fxOn, getOptions } from '../options';
import { chapterTitle } from '../story/routes';
import { addButton } from '../ui/button';
import { backdropPlaceholder } from '../ui/placeholder';
import { openSettings } from '../ui/settings';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import type { BattleLaunch } from './BattleScene';

/** 「Ken Burns」: 정지 그림을 천천히 밀고 당긴다(설계서 8.1). 그림을 화면에 꽉 차게 놓고 돌려준다. */
export function addBackdrop(scene: Phaser.Scene, key: string, depth = 0): Phaser.GameObjects.Image {
  const img = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDepth(depth);
  const cover = Math.max(GAME_WIDTH / img.width, GAME_HEIGHT / img.height);
  img.setScale(cover);
  if (fxOn()) {
    scene.tweens.add({
      targets: img,
      scale: cover * 1.06,
      x: GAME_WIDTH / 2 - 14,
      duration: 22000,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }
  return img;
}

/** 떠오르는 불티(화면 효과가 켜져 있을 때) */
export function addEmbers(scene: Phaser.Scene, depth = 2): void {
  if (!fxOn()) return;
  scene.add
    .particles(0, 0, 'fx.mote', {
      x: { min: 0, max: GAME_WIDTH },
      y: { min: GAME_HEIGHT * 0.4, max: GAME_HEIGHT + 20 },
      lifespan: 7000,
      speedX: { min: -10, max: 6 },
      speedY: { min: -26, max: -10 },
      scale: { min: 0.4, max: 1.1 },
      alpha: { onUpdate: (_p: Phaser.GameObjects.Particles.Particle, _k: string, t: number) => Math.sin(t * Math.PI) * 0.7 },
      tint: 0xffc27a,
      frequency: 260,
      blendMode: 'ADD',
    })
    .setDepth(depth);
}

export class TitleScene extends Phaser.Scene {
  private leaving = false;

  constructor() {
    super('Title');
  }

  create(): void {
    fitCamera(this);
    this.leaving = false;
    addBackdrop(this, this.textures.exists('title.bg') ? 'title.bg' : backdropPlaceholder(this));
    this.add.image(0, 0, 'fx.leftshade').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(1);
    addEmbers(this);

    addText(this, 96, 150, '장갑을 낀 마족', { size: 'title', bold: true }).setDepth(3);
    addText(this, 100, 232, '— 누구의 손으로 —', { size: 'heading', color: COLORS.accent }).setDepth(3);

    const save = loadSave(activeSlot());
    const menu: Array<[string, () => void, boolean]> = [
      ['이어하기', () => this.leave(() => this.scene.start('Story')), !!save],
      ['새로 시작', () => this.leave(() => this.scene.start('NameWall')), true],
      ['불러오기 · 슬롯', () => this.leave(() => this.scene.start('Slots', { mode: 'load' })), true],
      ['설정', () => void openSettings(this).then(() => this.scene.restart()), true],
    ];
    menu.forEach(([label, onTap, enabled], i) =>
      addButton(this, 250, 360 + i * 76, label, onTap, {
        width: 300,
        height: 60,
        size: 'body',
        disabled: !enabled,
        highlight: i === 0 && enabled,
      }).setDepth(3),
    );
    if (save) {
      addText(this, 420, 360, `${save.name}\n${chapterTitle(save.chapter)} · ${formatPlayTime(save.playMs)}`, {
        size: 'tiny',
        color: COLORS.silver,
        originY: 0.5,
        lineSpacing: 4,
      }).setDepth(3);
    }
    if (DEV_MODE) {
      addButton(this, 250, 360 + 4 * 76, '전투 연습 (시험용)', () => this.openPractice(), { width: 300, height: 56, size: 'small' }).setDepth(3);
    }

    addText(this, GAME_WIDTH - 20, GAME_HEIGHT - 16, VERSION, { size: 'tiny', color: COLORS.dim, originX: 1, originY: 1 }).setDepth(3);
    if (DEV_MODE) addText(this, GAME_WIDTH - 20, 16, '시험용 기능 켬', { size: 'tiny', color: COLORS.dim, originX: 1 }).setDepth(3);
    this.cameras.main.fadeIn(700, 0, 0, 0);
    playBgm('title');
  }

  private leave(next: () => void): void {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(320, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, next);
  }

  /** 시험용: 이야기 없이 전투만 해 본다(2~5장 대본은 G3 에서 이어진다) */
  private openPractice(): void {
    const W = GAME_WIDTH;
    const H = GAME_HEIGHT;
    const root = this.add.container(0, 0).setDepth(50);
    root.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.8).setOrigin(0).setInteractive());
    root.add(this.add.rectangle(W / 2, H / 2, 860, 600, COLORS.panel, 0.97).setStrokeStyle(2, COLORS.accentHex));
    root.add(addText(this, W / 2, H / 2 - 270, '전투 연습 (시험용)', { size: 'heading', bold: true, color: COLORS.accent, originX: 0.5 }));
    root.add(
      addText(this, W / 2, H / 2 - 226, `난이도 「${DIFFICULTY_NAMES[getOptions().difficulty]}」 — 설정에서 바꿀 수 있다`, {
        size: 'tiny',
        color: COLORS.dim,
        originX: 0.5,
      }),
    );
    const record = (id: string) => {
      const r = battleRecord(id);
      return r ? `이김 ${r.wins}${r.best ? ` · 최고 ${r.best}` : ''}` : '';
    };
    const go = (launch: BattleLaunch) => this.leave(() => this.scene.start('Battle', launch));
    const rows: Array<[string, string, Array<[string, BattleLaunch]>]> = [
      ['T01', '2장 · 연습(밀기 · 던지기 · 세우기)', [['시작', { id: 'T01', from: 'practice' }]]],
      ['B01', '4장 · 퍼즐전(소엔 구출)', [['시작', { id: 'B01', from: 'practice' }]]],
      [
        'B02',
        '5장 · 돌파전(늙은 전사 수)',
        [
          ['전사 0', { id: 'B02', from: 'practice', extra: { warriors: 0 } }],
          ['전사 1', { id: 'B02', from: 'practice', extra: { warriors: 1 } }],
          ['전사 2', { id: 'B02', from: 'practice', extra: { warriors: 2 } }],
        ],
      ],
    ];
    rows.forEach(([id, note, launches], i) => {
      const y = H / 2 - 150 + i * 120;
      root.add(addText(this, W / 2 - 390, y - 18, `${id} 「${BATTLES[id].name}」`, { size: 'body', bold: true }));
      root.add(addText(this, W / 2 - 390, y + 18, `${note}  ${record(id)}`, { size: 'tiny', color: COLORS.silver }));
      launches.forEach(([label, launch], k) => {
        const x = W / 2 + 390 - (launches.length - 1 - k) * 132 - 60;
        root.add(addButton(this, x, y, label, () => go(launch), { width: 120, height: 60, highlight: launches.length === 1 }));
      });
    });
    root.add(addButton(this, W / 2, H / 2 + 240, '닫기', () => root.destroy(), { width: 220, height: 56, sfx: 'ui.back' }));
  }
}
