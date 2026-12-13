/**
 * 플레이어 설정(설계서 7장): 글자 크기 3단계, 글 나오는 속도 3단계, 화면 효과, 전투 난이도(설계서 6.10).
 * localStorage 'glove-options' 에 저장한다. 소리 설정은 audio/settings.ts 가 따로 맡는다.
 */
import type { Difficulty } from './battle/types';

export type Level = 0 | 1 | 2;
export type FxLevel = 'full' | 'light' | 'off';

export interface Options {
  textSize: Level;
  textSpeed: Level;
  fx: FxLevel;
  difficulty: Difficulty;
  /** 미니게임을 건너뛰고 「보통」 결과로(설계서 6.9) */
  skipMinigames: boolean;
  /** 타격 · 종소리 · 큰 선택에 진동(설계서 16.4, 지원하는 기기만) */
  vibrate: boolean;
  /** 전투에서 적 차례를 보여 주는 빠르기(느리게 · 보통 · 빠르게) */
  enemySpeed: Level;
}

export const TEXT_SIZES: Record<Level, number> = { 0: 22, 1: 26, 2: 30 };
export const TEXT_SIZE_NAMES: Record<Level, string> = { 0: '작게', 1: '보통', 2: '크게' };
/** 글자 하나가 나오는 간격(ms) */
export const TEXT_SPEEDS: Record<Level, number> = { 0: 42, 1: 24, 2: 9 };
export const TEXT_SPEED_NAMES: Record<Level, string> = { 0: '느리게', 1: '보통', 2: '빠르게' };
/** 적 차례 연출 시간 배율(「빠르게」가 예전 빠르기에 가깝다) */
export const ENEMY_PACE: Record<Level, number> = { 0: 1.6, 1: 1, 2: 0.45 };
export const FX_NAMES: Record<FxLevel, string> = { full: '켬', light: '가볍게', off: '끔' };
const FX_ORDER: FxLevel[] = ['full', 'light', 'off'];
export const DIFFICULTY_NAMES: Record<Difficulty, string> = { story: '이야기', normal: '보통', hard: '어려움' };
const DIFFICULTY_ORDER: Difficulty[] = ['story', 'normal', 'hard'];

const KEY = 'glove-options';
const DEFAULTS: Options = { textSize: 1, textSpeed: 1, fx: 'full', difficulty: 'normal', skipMinigames: false, vibrate: true, enemySpeed: 1 };
let state: Options | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const level = (v: unknown, fallback: Level): Level => (v === 0 || v === 1 || v === 2 ? v : fallback);

function load(): Options {
  try {
    const o = JSON.parse(storage()?.getItem(KEY) ?? '{}') as Partial<Record<keyof Options, unknown>>;
    return {
      textSize: level(o.textSize, DEFAULTS.textSize),
      textSpeed: level(o.textSpeed, DEFAULTS.textSpeed),
      fx: FX_ORDER.includes(o.fx as FxLevel) ? (o.fx as FxLevel) : DEFAULTS.fx,
      difficulty: DIFFICULTY_ORDER.includes(o.difficulty as Difficulty) ? (o.difficulty as Difficulty) : DEFAULTS.difficulty,
      skipMinigames: o.skipMinigames === true,
      vibrate: o.vibrate !== false,
      enemySpeed: level(o.enemySpeed, DEFAULTS.enemySpeed),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function getOptions(): Readonly<Options> {
  return (state ??= load());
}

export function setOptions(patch: Partial<Options>): void {
  state = { ...getOptions(), ...patch };
  try {
    storage()?.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장이 막힌 환경에서는 이번 실행 동안만 유지된다.
  }
}

export const cycleLevel = (v: Level): Level => ((v + 1) % 3) as Level;
export const cycleFx = (v: FxLevel): FxLevel => FX_ORDER[(FX_ORDER.indexOf(v) + 1) % FX_ORDER.length];
export const cycleDifficulty = (v: Difficulty): Difficulty => DIFFICULTY_ORDER[(DIFFICULTY_ORDER.indexOf(v) + 1) % DIFFICULTY_ORDER.length];

/** 입자·천천히 움직이는 그림 등 꾸밈을 쓰는가 */
export function fxOn(): boolean {
  return getOptions().fx !== 'off';
}
