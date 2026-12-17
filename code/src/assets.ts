import * as Phaser from 'phaser';
import manifestJson from '../../img/manifest.json';

/**
 * 그림은 전부 에셋 키로 부른다(설계서 8.1). 키 → 파일은 img/manifest.json(그림 처리 스크립트가 만든다)에 있다.
 * 큰 그림(장면·초상화)은 태블릿 메모리를 아끼려고 필요할 때 불러오고, 오래 안 쓴 것부터 내린다.
 * manifest 에 없는 키(아직 안 그려진 그림)는 hasAsset 이 false — 화면이 임시 그림을 대신 쓴다.
 */
interface Entry {
  file: string;
  w: number;
  h: number;
}

const manifest = manifestJson as { art?: { received: number; total: number }; images: Record<string, Entry> };

/** 그림 주문 진행(받은 그림 수 / 주문한 그림 수). 그림 처리 스크립트가 manifest 에 적는다. */
export function artProgress(): { received: number; total: number } | null {
  return manifest.art ?? null;
}

/** 키의 원본 크기(manifest 기준). 없으면 null. */
export function assetSize(key: string): { w: number; h: number } | null {
  const e = manifest.images[key];
  return e ? { w: e.w, h: e.h } : null;
}

/** 지금 게임에 들어 있는 그림 키 전부 */
export function allImageKeys(): string[] {
  return Object.keys(manifest.images);
}

const urls = import.meta.glob<string>('../../img/**/*.webp', { eager: true, query: '?url', import: 'default' });

function urlFor(key: string): string | undefined {
  const e = manifest.images[key];
  return e ? urls[`../../img/${e.file}`] : undefined;
}

export function hasAsset(key: string): boolean {
  return !!urlFor(key);
}

/** 화면 그림(틀 · 아이콘 · 바닥 · 탑, 설계서 8.5): 작고 모든 화면에서 쓰므로 처음에 다 불러 두고 내리지 않는다 */
export function isUiArt(key: string): boolean {
  return /^(ui\.frame_|icon\.|tile\.|tower\.)/.test(key);
}

export function uiArtKeys(): string[] {
  return allImageKeys().filter(isUiArt);
}

/** 한 번에 메모리에 둘 큰 그림 수(장면 2~3 + 초상화 몇 장) */
const KEEP = 10;
const used: string[] = [];

function touch(key: string): void {
  if (isUiArt(key)) return;
  const i = used.indexOf(key);
  if (i >= 0) used.splice(i, 1);
  used.push(key);
}

const queues = new WeakMap<Phaser.Scene, Promise<void>>();

/** 키들을 불러온다(이미 있으면 건너뜀). 없는 키는 조용히 넘어간다. 장면이 닫히면 기다리던 것도 풀린다. */
export function loadAssets(scene: Phaser.Scene, keys: Array<string | null | undefined>): Promise<void> {
  const wanted = [...new Set(keys.filter((k): k is string => !!k && hasAsset(k)))];
  wanted.forEach(touch);
  const before = queues.get(scene) ?? Promise.resolve();
  const missing = wanted.filter((k) => !scene.textures.exists(k));
  if (!missing.length) return before;
  const next = before.then(
    () =>
      new Promise<void>((resolve) => {
        const todo = missing.filter((k) => !scene.textures.exists(k));
        // 줄을 서 있는 사이 장면이 닫혔으면 불러오지 않는다(닫힌 로더는 시작되지 않아 뒤의 불러오기까지 멈춘다)
        if (!todo.length || scene.load.state === Phaser.Loader.LOADER_SHUTDOWN) return resolve();
        for (const k of todo) scene.load.image(k, urlFor(k)!);
        scene.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
        scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => resolve());
        scene.load.start();
      }),
  );
  queues.set(scene, next);
  return next;
}

/** 열려 있는 장면들이 지금 화면에 놓아 둔 그림의 키(컨테이너 안까지). 이것을 내리면 그리다가 멈춘다. */
function drawnKeys(scene: Phaser.Scene): string[] {
  const out: string[] = [];
  const walk = (list: Phaser.GameObjects.GameObject[]): void => {
    for (const o of list) {
      if (o instanceof Phaser.GameObjects.Container) walk(o.list);
      else if ('texture' in o) out.push((o as Phaser.GameObjects.Image).texture.key);
    }
  };
  for (const s of scene.game.scene.getScenes(false)) walk(s.children.list);
  return out;
}

/** 오래 안 쓴 큰 그림을 내린다. keep 에 든 것과 지금 화면에 놓인 것(사라지는 중인 옛 배경 등)은 남긴다. */
export function trimTextures(scene: Phaser.Scene, keep: Array<string | null | undefined>): void {
  const hold = new Set([...keep, ...drawnKeys(scene)].filter(Boolean) as string[]);
  while (used.length > KEEP) {
    const i = used.findIndex((k) => !hold.has(k));
    if (i < 0) break;
    const [key] = used.splice(i, 1);
    if (scene.textures.exists(key)) scene.textures.remove(key);
  }
}
