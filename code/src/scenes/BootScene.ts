import * as Phaser from 'phaser';
import { loadAssets, uiArtKeys } from '../assets';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { backdropPlaceholder, leftShade, mote, stoneWall, vignette } from '../ui/placeholder';
import { fitCamera } from '../viewport';

/** 타이틀 그림 · 화면 그림(틀 · 아이콘 · 바닥 · 탑)과 코드로 그리는 질감을 준비하고 타이틀로 간다. 큰 그림은 장면마다 필요할 때 불러온다. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    fitCamera(this);
    const barWidth = 360;
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, barWidth + 6, 12).setStrokeStyle(2, COLORS.accentHex);
    const bar = this.add.rectangle(GAME_WIDTH / 2 - barWidth / 2, GAME_HEIGHT / 2, 0, 6, COLORS.accentHex).setOrigin(0, 0.5);
    this.load.on('progress', (p: number) => (bar.width = Math.round(barWidth * p)));
    for (const make of [backdropPlaceholder, vignette, mote, leftShade, stoneWall]) make(this);
    void loadAssets(this, ['title.bg', 'portrait.chail.base', ...uiArtKeys()]).then(() => this.scene.start('Title'));
  }
}
