import { registerSW } from 'virtual:pwa-register';
import { allImageKeys } from './assets';

/**
 * 새 버전 받기(설계서 12.5). 그림을 받을 때마다 새 버전이 배포된다.
 * 새 버전은 뒤에서 내려받아 기다리게 두고, 플레이 중에는 끼어들지 않는다.
 * 타이틀 화면(앱을 다시 켤 때 포함)에서만 적용하고 다시 불러온다.
 */
let apply: ((reload?: boolean) => Promise<void>) | null = null;
let ready = false;
const listeners = new Set<() => void>();

const CHECK_EVERY_MS = 60 * 60 * 1000;

export function installPwa(): void {
  apply = registerSW({
    immediate: true,
    onNeedRefresh() {
      ready = true;
      listeners.forEach((cb) => cb());
    },
    onRegisteredSW(_url, reg) {
      // 앱을 며칠씩 켜 두어도 새 버전을 알아채게
      if (reg) setInterval(() => void reg.update(), CHECK_EVERY_MS);
    },
  });
}

export function updateReady(): boolean {
  return ready;
}

/** 새 버전이 준비되면 부른다(이미 준비됐으면 바로). 돌려준 함수로 그만 듣는다. */
export function onUpdateReady(cb: () => void): () => void {
  if (ready) cb();
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** 기다리던 새 버전을 켜고 다시 불러온다 */
export function applyUpdate(): void {
  if (ready && apply) void apply(true);
}

const SEEN_KEY = 'glove-seen-art';

/**
 * 지난번에 본 뒤로 새로 들어온 그림 키(말 token 은 초상화에서 따라 나오므로 뺀다).
 * 처음 켠 기기는 아무것도 새롭지 않다고 본다. 부르면 지금 그림을 「본 것」으로 적어 둔다.
 */
export function takeNewArt(): string[] {
  const now = allImageKeys().filter((k) => !k.startsWith('token.'));
  let seen: string[] | null = null;
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    seen = raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    seen = null;
  }
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(now));
  } catch {
    // 저장 공간이 막혀도 게임은 계속
  }
  if (!seen) return [];
  const old = new Set(seen);
  return now.filter((k) => !old.has(k));
}
