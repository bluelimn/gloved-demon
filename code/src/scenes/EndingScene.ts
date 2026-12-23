import * as Phaser from 'phaser';
import { loadAssets } from '../assets';
import { playBgm, playSfx } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { announceAchievements } from '../ui/achievementToast';
import { markArtSeen } from '../game/bookshelf';
import { loadSave, rewindTo, storeSave } from '../game/save';
import { ENDINGS } from '../story/routes';
import { addButton } from '../ui/button';
import { airOf, Ambience } from '../ui/ambience';
import { addText } from '../ui/text';
import { fitCamera } from '../viewport';
import { addEmbers } from './TitleScene';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;

/**
 * 엔딩 화면(설계서 4.4 · 4.5): 엔딩 이름을 새기고, 그 엔딩으로 갈라진 큰 선택으로 바로 돌아갈 수 있게 한다.
 * 엔딩의 내용(슬라이드)은 대본이 앞에서 보여 주고, 이 화면은 마무리만 맡는다.
 */
export class EndingScene extends Phaser.Scene {
  constructor() {
    super('Ending');
  }

  create(data: { id: string }): void {
    fitCamera(this);
    const def = ENDINGS[data.id];
    this.cameras.main.setBackgroundColor('#000000');
    const cg = def?.cg ?? `cg.end_${data.id}`;
    void loadAssets(this, [cg]).then(() => {
      if (this.textures.exists(cg)) {
        markArtSeen(cg);
        const img = this.add.image(W / 2, H / 2, cg).setAlpha(0.35);
        img.setScale(Math.max(W / img.width, H / img.height));
      }
      this.add.image(0, 0, 'fx.vignette').setOrigin(0).setDisplaySize(W, H);
      if (airOf(cg)) new Ambience(this, 1).set(cg);
      else addEmbers(this, 1);
      const kind = addText(this, W / 2, H / 2 - 150, def?.kind ?? '엔딩', { size: 'small', color: COLORS.accent, originX: 0.5 }).setAlpha(0);
      const name = addText(this, W / 2, H / 2 - 100, `「${def?.name ?? data.id}」`, { size: 'title', bold: true, color: COLORS.quote, originX: 0.5 }).setAlpha(0);
      const note = addText(this, W / 2, H / 2 + 6, '이 엔딩이 흐름도에 새겨졌다.', { size: 'small', color: COLORS.silver, originX: 0.5 }).setAlpha(0);
      this.tweens.add({ targets: kind, alpha: 1, duration: 800, delay: 300 });
      this.tweens.add({ targets: name, alpha: 1, duration: 1200, delay: 900 });
      this.tweens.add({ targets: note, alpha: 1, duration: 800, delay: 2000, onStart: () => playSfx('carve') });

      const save = loadSave();
      const canRewind = !!(def && save?.snaps[def.chapter]);
      const buttons: Array<[string, () => void, boolean]> = [];
      if (canRewind) {
        buttons.push([
          '그 분기점으로 돌아가기',
          () => {
            const s = loadSave();
            if (s && def && rewindTo(s, def.chapter)) {
              storeSave(s);
              this.scene.start('Story');
            }
          },
          true,
        ]);
      }
      buttons.push(['흐름도 · 엔딩', () => this.scene.start('Flow', { back: 'Title' }), false]);
      buttons.push(['타이틀로', () => this.scene.start('Title'), !canRewind]);
      buttons.forEach(([label, tap, hi], i) => {
        const b = addButton(this, W / 2 + (i - (buttons.length - 1) / 2) * 290, H / 2 + 150, label, tap, { width: 270, height: 62, highlight: hi });
        b.setAlpha(0);
        this.tweens.add({ targets: b, alpha: 1, duration: 600, delay: 2600 });
      });
      this.cameras.main.fadeIn(1200, 0, 0, 0);
      playBgm('ending');
      this.time.delayedCall(3200, () => announceAchievements(this));
    });
  }
}
