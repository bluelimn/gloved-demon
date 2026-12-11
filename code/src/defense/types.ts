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

export type FoeKind = 'raider' | 'hero' | 'conscript' | 'knight' | 'valen';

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
  /** 말 크기(반지름) */
  size: number;
  /** 강자: 결계에 막힌다(마왕의 결계는 위협이 되는 강자만 향한다 — 원작 95장의 복선) */
  strong?: boolean;
  /** 우두머리: 꺾어야 이긴다 */
  boss?: boolean;
  /** 지킬 곳에 닿아도 사라지지 않고 계속 친다 */
  siege?: boolean;
}

export const FOES: Record<FoeKind, FoeDef> = {
  raider: { name: '습격자', short: '병사', hp: 3, speed: 36, dmg: 1, rate: 0.8, color: '#9a8f86', token: 'soldier', size: 20 },
  hero: { name: '용사', short: '용사', hp: 9, speed: 27, dmg: 2, rate: 0.7, color: '#c9a37a', token: 'hero_lion', size: 26 },
  conscript: { name: '징집병', short: '병사', hp: 2, speed: 40, dmg: 1, rate: 0.8, color: '#9a8f86', token: 'old_soldier', size: 19 },
  knight: { name: '기사', short: '기사', hp: 8, speed: 26, dmg: 2, rate: 0.7, color: '#c9c9d8', token: 'old_soldier', size: 24, strong: true },
  valen: { name: '발렌 용사', short: '발렌', hp: 22, speed: 26, dmg: 3, rate: 0.6, color: '#efe6c4', token: 'valen_elder', size: 31, strong: true, boss: true, siege: true },
};

export type MaterialKind = 'cart' | 'door' | 'log' | 'wheel';

export const MATERIALS: Record<MaterialKind, { name: string; hp: number; rolls: boolean }> = {
  cart: { name: '손수레', hp: 10, rolls: false },
  door: { name: '문짝', hp: 14, rolls: false },
  log: { name: '통나무', hp: 8, rolls: true },
  wheel: { name: '수레바퀴', hp: 6, rolls: true },
};

/** 길 위의 막이: 재료(차일) · 결계(마왕) · 길을 막고 선 아군(선봉) */
export type BarrierKind = MaterialKind | 'barrier' | 'ally';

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
  /** 길을 막고 선다(선봉): 그 자리에 버팀이 있는 막이가 생기고, 막이가 부서지면 쓰러진다 */
  block?: { lane: string; at: number; hp: number };
  /** 이 시각이 되면 쓰러진다(대본이 정한 운명: 선봉의 린덴차인) */
  fallAt?: number;
  /** 「린덴차인을 미끼로」로 보낼 수 있는 아군 */
  bait?: boolean;
  /** 정찰: 다음 물결을 더 멀리까지 알려 준다 */
  scout?: boolean;
}

export type AbilityId = 'ditch' | 'ult' | 'barrier' | 'crush' | 'collapse' | 'bait';

export interface DefenseMapDef {
  id: string;
  name: string;
  place: string;
  backdrop: string;
  bgm: string;
  objective: string;
  /** 시작 안내(한 줄씩) */
  how: string[];
  /** 손을 쓰는 주인공(D01 차일 · D02 마왕) */
  hero: { token: string; name: string; color: string };
  /** 주인공이 스스로 치는 공격(마왕의 어둠의 창). 그 자리에 선다 */
  heroAttack?: { range: number; dmg: number; rate: number; at: Pt; name: string };
  lanes: LaneDef[];
  goal: { name: string; hp: number; at: Pt; label: string };
  /** time = duration 을 버티면 이긴다(대피) · boss = 우두머리를 꺾으면 이긴다 */
  win: 'time' | 'boss';
  /** 이 시간(초)까지 물결이 온다(time 이면 버틸 시간) */
  duration: number;
  /** 위쪽 진행 막대의 이름(대피 · 밤) */
  progressLabel: string;
  waves: WaveDef[];
  materials: Array<{ kind: MaterialKind; at: Pt }>;
  /** 손에 닿는 것이 떨어질 수 있는 자리(없으면 떨어지지 않는다) */
  drops: Pt[];
  allies: (extra: Record<string, number>) => AllySpec[];
  abilities: AbilityId[];
  results: Record<number, string>;
  /** 이긴 장면의 한 줄(원작으로 이어지는 순간) */
  winText: string;
  /** 이긴 결과 번호(없으면 1) */
  resultCode?: (d: { lost: string[]; baitUsed: boolean }) => number;
  /** 평가 셋째 조건(첫째 남은 내구도 70%, 둘째 뚫린 적 2 이하) */
  rankBonus: (d: { extra: Record<string, number>; lost: string[] }) => boolean;
  /** 판 그림: 건물 덩어리[x, y, w, h], 불빛 자리 */
  scenery: Array<[number, number, number, number]>;
  glow: Pt[];
  /** 이겼을 때의 연출 */
  winFx: 'spirits' | 'sword';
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
  kind: BarrierKind;
  lane: string;
  d: number;
  hp: number;
  maxHp: number;
  /** 강자만 막는다(결계) */
  strongOnly?: boolean;
  /** 길을 막고 선 아군 */
  allyId?: string;
}

export interface Material {
  uid: number;
  kind: MaterialKind;
  at: Pt;
}

export interface Ally extends AllySpec {
  cd: number;
  down: boolean;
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
  | { t: 'hit'; uid: number; dmg: number; by: 'ally' | 'roll' | 'ult' | 'magic'; crit?: boolean }
  | { t: 'kill'; uid: number }
  | { t: 'barricade'; uid: number }
  | { t: 'barricadeHit'; uid: number }
  | { t: 'barricadeBreak'; uid: number; lane: string; d: number }
  | { t: 'goalHit'; dmg: number; lane: string }
  | { t: 'roll'; lane: string; kind: MaterialKind }
  | { t: 'ditch'; lane: string; delay: number }
  | { t: 'ult'; lane: string }
  | { t: 'crush'; at: Pt; r: number }
  | { t: 'collapse'; at: Pt; r: number }
  | { t: 'bait'; delay: number }
  | { t: 'allyDown'; id: string; why: 'block' | 'fate' | 'bait' }
  | { t: 'bossDown'; uid: number }
  | { t: 'crest' }
  | { t: 'drop'; uid: number }
  | { t: 'wave'; lane: string; count: number; boss: boolean };

export interface DefenseResult {
  win: boolean;
  code: number;
  title: string;
  text: string;
  rank?: 'S' | 'A' | 'B';
}
