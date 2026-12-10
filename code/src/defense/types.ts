/**
 * 실시간 디펜스전(설계서 6.12)의 자료형. 판은 1000×560 좌표, 길(갈래)은 꺾은선이다.
 * 적은 길을 따라 「지킬 곳」으로 걷고, 막이를 만나면 부순다. 엔진은 화면을 모르고 step(dt)로만 흐른다.
 */
export interface Pt {
  x: number;
  y: number;
}

export interface LaneDef {
  id: string;
  name: string;
  /** 입구 → 지킬 곳 */
  points: Pt[];
  /** 막이를 세울 수 있는 자리(길 위 거리 비율 0..1) */
  slots: number[];
}

export type FoeKind = 'raider' | 'hero';

export interface FoeDef {
  name: string;
  short: string;
  hp: number;
  /** 초당 걷는 거리 */
  speed: number;
  /** 한 번 칠 때 피해(막이) — 지킬 곳에 닿으면 두 배 */
  dmg: number;
  /** 초당 치는 횟수 */
  rate: number;
  color: string;
  token: string;
}

export const FOES: Record<FoeKind, FoeDef> = {
  raider: { name: '습격자', short: '병사', hp: 3, speed: 36, dmg: 1, rate: 0.8, color: '#9a8f86', token: 'soldier' },
  hero: { name: '용사', short: '용사', hp: 9, speed: 27, dmg: 2, rate: 0.7, color: '#c9a37a', token: 'hero_lion' },
};

export type MaterialKind = 'cart' | 'door' | 'log' | 'wheel';

export const MATERIALS: Record<MaterialKind, { name: string; hp: number; rolls: boolean }> = {
  cart: { name: '손수레', hp: 10, rolls: false },
  door: { name: '문짝', hp: 14, rolls: false },
  log: { name: '통나무', hp: 8, rolls: true },
  wheel: { name: '수레바퀴', hp: 6, rolls: true },
};

export interface WaveDef {
  /** 시작 시각(초) */
  at: number;
  lane: string;
  foes: FoeKind[];
  /** 한 명씩 나오는 간격(초) */
  gap: number;
}

export interface AllySpec {
  id: string;
  name: string;
  token: string;
  color: string;
  at: Pt;
  range: number;
  dmg: number;
  rate: number;
}

export type AbilityId = 'ditch' | 'ult';

export interface DefenseMapDef {
  id: string;
  name: string;
  place: string;
  backdrop: string;
  bgm: string;
  objective: string;
  lanes: LaneDef[];
  goal: { name: string; hp: number; at: Pt };
  /** 이 시간(초)을 버티면 이긴다(대피 끝) */
  duration: number;
  waves: WaveDef[];
  materials: Array<{ kind: MaterialKind; at: Pt }>;
  /** 손에 닿는 것이 떨어질 수 있는 자리 */
  drops: Pt[];
  allies: (extra: Record<string, number>) => AllySpec[];
  abilities: AbilityId[];
  results: Record<number, string>;
  /** 이긴 장면의 한 줄(원작으로 이어지는 순간) */
  winText: string;
}

export interface Foe {
  uid: number;
  kind: FoeKind;
  lane: string;
  d: number;
  hp: number;
  maxHp: number;
  stun: number;
  atkCd: number;
  gone: boolean;
}

export interface Barricade {
  uid: number;
  kind: MaterialKind;
  lane: string;
  d: number;
  hp: number;
  maxHp: number;
}

export interface Material {
  uid: number;
  kind: MaterialKind;
  at: Pt;
}

export interface Ally extends AllySpec {
  cd: number;
}

export interface Ditch {
  lane: string;
  until: number;
}

export interface Spawn {
  at: number;
  lane: string;
  kind: FoeKind;
}

export type DefFx =
  | { t: 'spawn'; uid: number }
  | { t: 'hit'; uid: number; dmg: number; by: 'ally' | 'roll' | 'ult'; crit?: boolean }
  | { t: 'kill'; uid: number }
  | { t: 'barricade'; uid: number }
  | { t: 'barricadeHit'; uid: number }
  | { t: 'barricadeBreak'; uid: number; lane: string; d: number }
  | { t: 'goalHit'; dmg: number; lane: string }
  | { t: 'roll'; lane: string; kind: MaterialKind }
  | { t: 'ditch'; lane: string; delay: number }
  | { t: 'ult'; lane: string }
  | { t: 'crest' }
  | { t: 'drop'; uid: number }
  | { t: 'wave'; lane: string; count: number };

export interface DefenseResult {
  win: boolean;
  code: number;
  title: string;
  text: string;
  rank?: 'S' | 'A' | 'B';
}
