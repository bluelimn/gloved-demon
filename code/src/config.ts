/** 설계 좌표. 기준 기기 갤럭시 Tab S6 Lite 가로 화면(5:3)에 꽉 맞는다(설계서 7장). */
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 768;

export const VERSION = `시험판 v${__APP_VERSION__}`;

/**
 * 시험용 기능(미니게임 결과 고르기, 그림 키 표시, FPS 등)을 보이는가.
 * 개발 서버(npm run dev)에서는 늘 보이고, 배포판에서는 주소 끝에 ?dev 를 붙였을 때만 보인다.
 */
export const DEV_MODE: boolean =
  import.meta.env.DEV || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev'));

export const COLORS = {
  bg: '#0b0a09',
  text: '#ece4d4',
  silver: '#bdb4a5',
  dim: '#7f776b',
  accent: '#d9a85b',
  quote: '#f3d79e',
  good: '#9fd68a',
  bad: '#e8826f',
  shadow: '#000000',
  bgHex: 0x0b0a09,
  panel: 0x15110d,
  panelLight: 0x2c241b,
  border: 0x6e5c44,
  accentHex: 0xd9a85b,
  majorHex: 0xf0c56c,
  disabled: 0x1a1612,
} as const;
