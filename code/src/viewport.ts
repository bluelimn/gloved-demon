import * as Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './config';

/**
 * 화면 맞추기(켈리game 방식).
 * 캔버스는 기기 픽셀 그대로 쓰고, 1280×768 설계 좌표는 카메라 확대로 화면에 맞춘다.
 * 그래서 그림은 기기 해상도로 부드럽게 늘어나고, 글자는 실제 해상도로 선명하게 그려진다.
 * 비율이 다른 기기(16:10, 16:9)에서는 남는 쪽에 검은 띠가 생긴다.
 */
let zoom = 1;

export function deviceSize(): { w: number; h: number; dpr: number } {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  return { w: Math.round(window.innerWidth * dpr), h: Math.round(window.innerHeight * dpr), dpr };
}

export function computeZoom(w: number, h: number): number {
  return Math.min(w / GAME_WIDTH, h / GAME_HEIGHT);
}

/** 설계 좌표 1픽셀이 기기 픽셀 몇 개인지. 글자 해상도로도 쓴다. */
export function currentZoom(): number {
  return zoom;
}

export function fitCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(zoom);
  cam.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
}

function refreshTexts(list: Phaser.GameObjects.GameObject[]): void {
  for (const obj of list) {
    if (obj instanceof Phaser.GameObjects.Text) obj.setResolution(zoom);
    else if (obj instanceof Phaser.GameObjects.Container) refreshTexts(obj.list);
  }
}

export function initialGameSize(): { width: number; height: number; zoom: number } {
  const { w, h, dpr } = deviceSize();
  zoom = computeZoom(w, h);
  return { width: w, height: h, zoom: 1 / dpr };
}

/** 창 크기가 바뀌면(회전·주소창 숨김 등) 캔버스·카메라·글자 해상도를 다시 맞춘다. */
export function installViewport(game: Phaser.Game): void {
  const apply = () => {
    const { w, h, dpr } = deviceSize();
    zoom = computeZoom(w, h);
    game.scale.resize(w, h);
    game.scale.setZoom(1 / dpr);
    for (const scene of game.scene.getScenes(true)) {
      fitCamera(scene);
      refreshTexts(scene.children.list);
    }
  };
  window.addEventListener('resize', apply);
}
