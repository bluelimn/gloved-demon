import * as Phaser from 'phaser';

/**
 * 이야기 화면이 불러 쓰는 장면들(전투·디펜스전·미니게임·여정 지도)의 공통 약속.
 * 이야기 화면은 잠들어 기다리고, 불린 장면은 끝나면 returnToStory 로 결과를 돌려준다.
 * from = practice(시험용 연습)이면 이야기 대신 타이틀로, replay(「다시 해 보기」)면 그 목록으로 돌아간다.
 */
export const SUB_DONE = 'sub-done';

export type SubFrom = 'story' | 'practice' | 'replay';

/** 이야기 밖에서 연 것(연습 · 다시 해 보기): 결과 창에 「다시 하기」 · 「그만두기」를 둔다 */
export function offStory(from: SubFrom | undefined): boolean {
  return from === 'practice' || from === 'replay';
}

/** 이야기 밖에서 연 것을 그만두고 돌아간다 */
export function quitSub(scene: Phaser.Scene, from: SubFrom | undefined): void {
  scene.scene.start(from === 'replay' ? 'Replay' : 'Title');
}

export function returnToStory(scene: Phaser.Scene, from: SubFrom, result: unknown): void {
  const cam = scene.cameras.main;
  cam.fadeOut(300, 0, 0, 0);
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    if (from === 'story') {
      scene.scene.wake('Story');
      scene.game.events.emit(SUB_DONE, result);
      scene.scene.stop();
    } else {
      quitSub(scene, from);
    }
  });
}
