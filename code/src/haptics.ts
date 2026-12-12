import { onSfx, type SfxKey } from './audio';
import { getOptions } from './options';

/**
 * 진동(설계서 16.4): 효과음에 맞춰 짧게 떨린다. 소리를 꺼도 진동은 설정을 따른다.
 * navigator.vibrate 가 없는 기기(아이패드 · PC)에서는 아무 일도 없다.
 */
const PATTERNS: Partial<Record<SfxKey, number | number[]>> = {
  hit: 16,
  crit: [28, 40, 28],
  thud: 26,
  chain: 18,
  crest: [12, 30, 12],
  ult: [40, 30, 90],
  'bell.alarm': [60, 50, 60, 50, 60],
  'choice.major': 22,
  lose: [90, 60, 90],
  win: [20, 50, 20, 50, 40],
};

/** 같은 진동이 연달아 겹치지 않게 */
const MIN_GAP_MS = 70;
let last = 0;

export function vibrateFor(key: SfxKey): void {
  const pattern = PATTERNS[key];
  if (!pattern || !getOptions().vibrate) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  const now = Date.now();
  if (now - last < MIN_GAP_MS) return;
  last = now;
  try {
    navigator.vibrate(pattern);
  } catch {
    // 막힌 브라우저에서는 조용히 넘어간다.
  }
}

export function installHaptics(): void {
  onSfx(vibrateFor);
}
