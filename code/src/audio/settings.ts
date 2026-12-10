/** 소리 설정(음소거·음량). localStorage 'glove-sound' 에 JSON 으로 저장한다. */
export interface SoundSettings {
  muted: boolean;
  /** 배경음악 음량 0..1 */
  bgm: number;
  /** 효과음 음량 0..1 */
  sfx: number;
}

export type VolumeKind = 'bgm' | 'sfx';

const KEY = 'glove-sound';
const DEFAULTS: SoundSettings = { muted: false, bgm: 0.5, sfx: 0.7 };

let state: SoundSettings | null = null;
const listeners = new Set<(s: Readonly<SoundSettings>) => void>();

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const unit = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;

function load(): SoundSettings {
  try {
    const raw = storage()?.getItem(KEY);
    const o = (raw ? JSON.parse(raw) : {}) as Partial<Record<keyof SoundSettings, unknown>>;
    return {
      muted: typeof o.muted === 'boolean' ? o.muted : DEFAULTS.muted,
      bgm: unit(o.bgm, DEFAULTS.bgm),
      sfx: unit(o.sfx, DEFAULTS.sfx),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

function current(): SoundSettings {
  return (state ??= load());
}

function update(patch: Partial<SoundSettings>): void {
  state = { ...current(), ...patch };
  try {
    storage()?.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장이 막힌 환경(시크릿 창 등)에서는 이번 실행 동안만 유지된다.
  }
  const snapshot = getSoundSettings();
  for (const fn of listeners) fn(snapshot);
}

export function getSoundSettings(): Readonly<SoundSettings> {
  return { ...current() };
}

export function setMuted(muted: boolean): void {
  if (current().muted !== muted) update({ muted });
}

/** 음소거를 뒤집고, 바뀐 뒤의 음소거 여부를 돌려준다. */
export function toggleMuted(): boolean {
  update({ muted: !current().muted });
  return current().muted;
}

export function setVolume(kind: VolumeKind, value: number): void {
  if (!Number.isFinite(value)) return;
  update({ [kind]: unit(value, current()[kind]) });
}

/** 설정이 바뀔 때마다 불린다(음소거 버튼 그림 갱신 등). 돌려받은 함수로 해제한다. */
export function onSoundSettingsChange(fn: (s: Readonly<SoundSettings>) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
