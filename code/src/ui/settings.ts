import * as Phaser from 'phaser';
import { getSoundSettings, toggleMuted } from '../audio';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import {
  cycleDifficulty,
  cycleFx,
  cycleLevel,
  DIFFICULTY_NAMES,
  FX_NAMES,
  getOptions,
  setOptions,
  TEXT_SIZE_NAMES,
  TEXT_SIZES,
  TEXT_SPEED_NAMES,
} from '../options';
import { addButton } from './button';
import { addText } from './text';

/** 설정 창: 글자 크기 · 글 속도 · 소리 · 화면 효과 · 전투 난이도 · 미니게임 건너뛰기 · 진동 · 적 차례 속도. 닫으면 풀린다. */
export function openSettings(scene: Phaser.Scene): Promise<void> {
  return new Promise((resolve) => {
    const root = scene.add.container(0, 0).setDepth(4000);
    const W = 760;
    const H = 660;
    const top = (GAME_HEIGHT - H) / 2;
    root.add(scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.7).setOrigin(0).setInteractive());
    root.add(scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, W, H, COLORS.panel, 0.97).setStrokeStyle(2, COLORS.accentHex));
    root.add(addText(scene, GAME_WIDTH / 2, top + 26, '설정', { size: 'heading', color: COLORS.accent, bold: true, originX: 0.5 }));
    const dyn = scene.add.container(0, 0);
    root.add(dyn);

    const draw = () => {
      dyn.removeAll(true);
      const o = getOptions();
      const rows: Array<[string, string, () => void]> = [
        ['글자 크기', TEXT_SIZE_NAMES[o.textSize], () => setOptions({ textSize: cycleLevel(o.textSize) })],
        ['글 나오는 속도', TEXT_SPEED_NAMES[o.textSpeed], () => setOptions({ textSpeed: cycleLevel(o.textSpeed) })],
        ['소리', getSoundSettings().muted ? '끔' : '켬', () => void toggleMuted()],
        ['화면 효과', FX_NAMES[o.fx], () => setOptions({ fx: cycleFx(o.fx) })],
        ['전투 난이도', DIFFICULTY_NAMES[o.difficulty], () => setOptions({ difficulty: cycleDifficulty(o.difficulty) })],
        ['미니게임 건너뛰기', o.skipMinigames ? '켬(보통 결과)' : '끔', () => setOptions({ skipMinigames: !o.skipMinigames })],
        ['진동', o.vibrate ? '켬' : '끔', () => setOptions({ vibrate: !o.vibrate })],
        ['적 차례 속도', TEXT_SPEED_NAMES[o.enemySpeed], () => setOptions({ enemySpeed: cycleLevel(o.enemySpeed) })],
      ];
      // 전투 난이도(4번째 줄) 아래에 설명 한 줄이 들어가므로 그 뒤 줄은 조금 내린다
      const rowY = (i: number) => top + 90 + i * 54 + (i >= 5 ? 20 : 0);
      rows.forEach(([label, value, change], i) => {
        const y = rowY(i);
        dyn.add(addText(scene, GAME_WIDTH / 2 - 300, y, label, { color: COLORS.silver, originY: 0.5 }));
        dyn.add(addButton(scene, GAME_WIDTH / 2 + 170, y, value, () => (change(), draw()), { width: 240, height: 50, sfx: 'ui.toggle' }));
      });
      const note =
        o.difficulty === 'story'
          ? '이야기: 적이 약하고 되돌리기 무제한, 나쁜 운 없음'
          : o.difficulty === 'hard'
            ? '어려움: 되돌리기 없음'
            : '보통: 턴마다 되돌리기 1번';
      dyn.add(addText(scene, GAME_WIDTH / 2 + 170, rowY(4) + 28, note, { size: 'tiny', color: COLORS.dim, originX: 0.5 }));
      dyn.add(
        addText(scene, GAME_WIDTH / 2, top + 548, '장갑을 낀 손으로 삽을 쥐었다.', {
          px: TEXT_SIZES[o.textSize],
          color: COLORS.text,
          originX: 0.5,
          originY: 0.5,
        }),
      );
    };
    draw();
    root.add(
      addButton(scene, GAME_WIDTH / 2, top + H - 46, '닫기', () => {
        root.destroy();
        resolve();
      }, { width: 220, height: 56, highlight: true, sfx: 'ui.back' }),
    );
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => resolve());
  });
}
