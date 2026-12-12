/**
 * 소리 모듈 — 음원 파일 없이 Web Audio 로 효과음·배경음악을 그 자리에서 합성한다(설계서 9장, 켈리game 엔진).
 *
 *  1. main.ts 에서 한 번: installAudioUnlock() — 태블릿은 첫 터치 전에는 소리를 막으므로 첫 입력 때 깨운다.
 *  2. playBgm('village') — 같은 곡이면 이어지고, 다른 곡이면 크로스페이드, playBgm(null) 은 페이드아웃.
 *  3. playSfx('ui.tap') — 음소거·잠김 상태면 아무것도 안 한다.
 *  4. playJingle('chapter') — 배경음악을 내리고 한 번만 울린다.
 *  5. 설정: getSoundSettings() / toggleMuted() / setVolume(...) — localStorage 'glove-sound'.
 * AudioContext 가 없는 환경(테스트·node)에서는 모든 함수가 조용히 아무것도 하지 않는다.
 */
import { stopAllMusic } from './bgm';
import { BGM_KEYS as KEYS, type BgmKey as Key } from './music';
import { stopAllSfx } from './sfx';

export { installAudioUnlock, isAudioReady, unlockAudio } from './context';
export { getSoundSettings, onSoundSettingsChange, setMuted, setVolume, toggleMuted } from './settings';
export type { SoundSettings, VolumeKind } from './settings';
export { isSfxKey, onSfx, playSfx, SFX_KEYS } from './sfx';
export type { SfxKey, SfxOptions } from './sfx';
export { currentBgm, onBgm, playBgm, playJingle } from './bgm';
export { BGM_KEYS, JINGLE_KEYS } from './music';
export type { BgmKey, JingleKey } from './music';

/** 배경음악·징글·효과음을 모두 멈춘다(배경음악 기억도 지운다). */
export function stopAll(): void {
  stopAllMusic();
  stopAllSfx();
}

export function isBgmKey(key: string): key is Key {
  return (KEYS as readonly string[]).includes(key);
}
