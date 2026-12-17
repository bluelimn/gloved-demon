/**
 * 실시간 디펜스전(설계서 6.12)의 자료형. 판은 1000×560 좌표, 길(갈래)은 꺾은선이다.
 * 타워 디펜스: 적을 쓰러뜨려 자원을 모으고, 길가의 자리에 탑을 세워 강화한다. 주인공의 손은 탭한 곳 둘레에 미친다.
 * 엔진은 화면을 모르고 step(dt)로만 흐른다.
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
  /** 길 위에 막이 · 결계를 세울 수 있는 자리(길 위 거리 비율 0..1) */
  slots: number[];
}

export type FoeKind = 'raider' | 'torch' | 'hero' | 'conscript' | 'knight' | 'valen';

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
  /** 갑옷: 탑 · 아군의 한 번 피해에서 이만큼을 막는다(주인공의 손은 갑옷을 무시한다) */
  armor?: number;
  /** 쓰러뜨리면 얻는 자원 */
  bounty: number;
  color: string;
  token: string;
  /** 말 크기(반지름) */
  size: number;
  /** 강자: 결계에 막히고, 어둠의 창이 더 아프게 찌른다 */
  strong?: boolean;
  /** 우두머리: 꺾어야 이긴다 */
  boss?: boolean;
  /** 지킬 곳에 닿아도 사라지지 않고 계속 친다 */
  siege?: boolean;
}

export const FOES: Record<FoeKind, FoeDef> = {
  raider: { name: '습격자', short: '병사', hp: 3, speed: 36, dmg: 1, rate: 0.8, bounty: 4, color: '#9a8f86', token: 'soldier', size: 20 },
  torch: { name: '횃불잡이', short: '횃불', hp: 2, speed: 60, dmg: 1, rate: 1, bounty: 3, color: '#e0905a', token: 'soldier', size: 18 },
  hero: { name: '용사', short: '용사', hp: 12, speed: 27, dmg: 2, rate: 0.7, armor: 1, bounty: 14, color: '#c9a37a', token: 'hero_lion', size: 26, strong: true },
  conscript: { name: '징집병', short: '병사', hp: 2, speed: 40, dmg: 1, rate: 0.8, bounty: 3, color: '#9a8f86', token: 'old_soldier', size: 19 },
  knight: { name: '기사', short: '기사', hp: 9, speed: 26, dmg: 2, rate: 0.7, armor: 1, bounty: 10, color: '#c9c9d8', token: 'old_soldier', size: 24, strong: true },
  valen: { name: '발렌 용사', short: '발렌', hp: 30, speed: 26, dmg: 3, rate: 0.6, armor: 2, bounty: 0, color: '#efe6c4', token: 'valen_elder', size: 31, strong: true, boss: true, siege: true },
};

// ───────── 탑 ─────────

export type TowerKind = 'sling' | 'spear' | 'oil' | 'cart' | 'archers' | 'lance' | 'obelisk' | 'barrier';

export interface TowerLevel {
  /** 세우는 값(1단계) · 강화하는 값(2 · 3단계) */
  cost: number;
  range: number;
  dmg: number;
  /** 초당 치는 횟수(0 이면 치지 않는다: 막이 · 결계 · 오벨리스크) */
  rate: number;
  /** 길 위의 막이 · 결계의 버팀 */
  hp?: number;
  /** 맞은 자리 둘레(반지름)에도 같은 피해 */
  splash?: number;
  /** 사거리 안 적의 걷는 빠르기 배수(중력 오벨리스크) */
  slow?: number;
  /** 맞은 적이 이만큼(초) 멈춘다(창으로 붙잡기) */
  stun?: number;
  /** 강자에게 더하는 피해 */
  strongBonus?: number;
  /** 갑옷을 뚫는다(두 번 강화한 근위 궁수대) */
  pierce?: boolean;
}

export interface TowerDef {
  name: string;
  /** 판 위에 쓰는 한 글자 */
  glyph: string;
  /** 길 위(막이 · 결계)에 세우나 */
  road: boolean;
  /** 강자만 막는다(결계) */
  strongOnly?: boolean;
  desc: string;
  color: number;
  levels: [TowerLevel, TowerLevel, TowerLevel];
}

export const TOWERS: Record<TowerKind, TowerDef> = {
  // D01 마을(차일): 자원 「자재」
  sling: {
    name: '돌팔매 더미',
    glyph: '돌',
    road: false,
    desc: '아이들과 아낙이 돌을 던진다. 싸고 멀리 닿는다.',
    color: 0xbda57a,
    levels: [
      { cost: 30, range: 150, dmg: 1, rate: 1 },
      { cost: 25, range: 165, dmg: 1, rate: 1.5 },
      { cost: 35, range: 180, dmg: 2, rate: 1.5 },
    ],
  },
  spear: {
    name: '창 울타리',
    glyph: '창',
    road: false,
    desc: '늙은 전사가 창으로 찔러 붙잡는다. 가까이만 닿지만 아프다.',
    color: 0xc48b6a,
    levels: [
      { cost: 45, range: 100, dmg: 2, rate: 0.8, stun: 0.5 },
      { cost: 35, range: 105, dmg: 3, rate: 0.9, stun: 0.6 },
      { cost: 45, range: 115, dmg: 4, rate: 1, stun: 0.7 },
    ],
  },
  oil: {
    name: '기름 항아리',
    glyph: '불',
    road: false,
    desc: '불붙은 항아리를 던진다. 느리지만 맞은 자리 둘레가 모두 탄다.',
    color: 0xe0703a,
    levels: [
      { cost: 70, range: 140, dmg: 2, rate: 0.35, splash: 60 },
      { cost: 50, range: 140, dmg: 3, rate: 0.4, splash: 70 },
      { cost: 60, range: 150, dmg: 4, rate: 0.45, splash: 80 },
    ],
  },
  cart: {
    name: '수레 막이',
    glyph: '막',
    road: true,
    desc: '길 위에 수레를 엎어 세운다. 부서질 때까지 적을 멈춘다(강화하면 고쳐진다).',
    color: 0xd9a85b,
    levels: [
      { cost: 25, range: 0, dmg: 0, rate: 0, hp: 10 },
      { cost: 20, range: 0, dmg: 0, rate: 0, hp: 18 },
      { cost: 30, range: 0, dmg: 0, rate: 0, hp: 28 },
    ],
  },
  // D02 성벽(마왕): 자원 「마력」
  archers: {
    name: '근위 궁수대',
    glyph: '궁',
    road: false,
    desc: '성벽 위의 궁수. 싸고 멀리 닿는다. 두 번 강화하면 화살이 갑옷을 뚫는다.',
    color: 0x9aa7b8,
    levels: [
      { cost: 30, range: 170, dmg: 1, rate: 1 },
      { cost: 25, range: 185, dmg: 1, rate: 1.5 },
      { cost: 35, range: 200, dmg: 2, rate: 1.5, pierce: true },
    ],
  },
  lance: {
    name: '어둠의 창 망루',
    glyph: '창',
    road: false,
    desc: '검은 창을 내리꽂는다. 기사 · 용사 같은 강자에게 훨씬 아프다.',
    color: 0x8a5ab8,
    levels: [
      { cost: 55, range: 150, dmg: 2, rate: 0.55, strongBonus: 2 },
      { cost: 40, range: 150, dmg: 3, rate: 0.6, strongBonus: 3 },
      { cost: 50, range: 160, dmg: 4, rate: 0.7, strongBonus: 4 },
    ],
  },
  obelisk: {
    name: '중력 오벨리스크',
    glyph: '중',
    road: false,
    desc: '둘레의 적을 무겁게 짓눌러 느리게 걷게 한다(치지는 않는다).',
    color: 0x6a3a9a,
    levels: [
      { cost: 60, range: 120, dmg: 0, rate: 0, slow: 0.6 },
      { cost: 45, range: 130, dmg: 0, rate: 0, slow: 0.5 },
      { cost: 55, range: 140, dmg: 0, rate: 0, slow: 0.4 },
    ],
  },
  barrier: {
    name: '결계',
    glyph: '결',
    road: true,
    strongOnly: true,
    desc: '길 위의 결계. 기사 · 용사 같은 강자만 막고, 약한 징집병은 그대로 지나간다(원작 95장의 복선).',
    color: 0xb17ad1,
    levels: [
      { cost: 40, range: 0, dmg: 0, rate: 0, hp: 14 },
      { cost: 30, range: 0, dmg: 0, rate: 0, hp: 22 },
      { cost: 40, range: 0, dmg: 0, rate: 0, hp: 32 },
    ],
  },
};

/** 탑을 세울 자리. road 면 길 위(막이 · 결계), 아니면 길가 */
export interface SpotDef {
  id: string;
  at: Pt;
  road?: { lane: string; k: number };
}

export interface Tower {
  uid: number;
  kind: TowerKind;
  spot: string;
  /** 0 · 1 · 2 단계 */
  level: number;
  /** 들인 자원(팔 때 절반을 돌려받는다) */
  spent: number;
  cd: number;
  /** 길 위의 막이 · 결계(그 버팀) */
  wall?: number;
  /** 이야기에서 데려온 이(이름이 붙는다: 그라브 · 모르크) */
  name?: string;
}

// ───────── 주인공의 손(탭한 곳 둘레) ─────────

export type AbilityId = 'throw' | 'ditch' | 'ult' | 'crush' | 'collapse' | 'bait';

export interface AbilityDef {
  name: string;
  /** 탭한 곳 둘레 반지름(미끼는 0: 자리를 고르지 않는다) */
  r: number;
  dmg: number;
  stun: number;
  /** 그 자리에 남는 느린 땅(도랑): 빠르기 배수와 시간 */
  slow?: number;
  slowTime?: number;
  /** 다시 쓸 때까지(초) */
  cd: number;
  /** 필살기: 기세(쓰러뜨린 수)가 차야 쓴다 */
  ult?: boolean;
  desc: string;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  throw: { name: '던지기', r: 70, dmg: 2, stun: 1.5, cd: 7, desc: '탭한 곳에 통나무를 던진다. 둘레의 적이 다치고 넘어진다.' },
  ditch: { name: '도랑 파기', r: 90, dmg: 0, stun: 0, slow: 0.45, slowTime: 10, cd: 16, desc: '탭한 곳 둘레를 파헤친다. 그곳을 지나는 적이 한동안 느려진다(원작 1장의 도랑).' },
  ult: { name: '헤라클레스의 일손', r: 150, dmg: 4, stun: 3, cd: 0, ult: true, desc: '기세가 차면, 탭한 곳 둘레를 통째로 쓸어 낸다.' },
  crush: { name: '중력 짓누르기', r: 95, dmg: 1, stun: 2.5, cd: 9, desc: '탭한 곳 둘레의 적을 짓눌러 잠시 멈춘다.' },
  collapse: { name: '중력 붕괴', r: 150, dmg: 4, stun: 4, cd: 0, ult: true, desc: '기세가 차면, 탭한 곳 둘레를 통째로 짓누른다.' },
  bait: {
    name: '린덴차인을 미끼로',
    r: 0,
    dmg: 0,
    stun: 0,
    cd: 0,
    desc: '기사 · 용사 같은 강자가 린덴차인을 쫓아 길 뒤로 끌려가고, 곧 올 강자도 14초 늦어진다. 징집병은 그대로 온다. 대신 그들은 돌아오지 못한다.',
  },
};

/** 도랑처럼 그 자리에 남아 적을 느리게 하는 땅 */
export interface Zone {
  at: Pt;
  r: number;
  slow: number;
  until: number;
}

export interface WaveDef {
  /** 시작 시각(초) */
  at: number;
  lane: string;
  foes: FoeKind[];
  /** 한 명씩 나오는 간격(초) */
  gap: number;
  /** 체력 배수(뒤 물결일수록 질기다, 기본 1) */
  tough?: number;
}

/** 이야기가 정해 주는 아군(탑이 아닌 사람): 린덴차인 부부, 마왕의 어둠의 창 */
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
  /** 정찰: 다음 물결을 더 멀리까지 알려 주고, 약점을 알려 자원을 더 얻는다 */
  scout?: boolean;
  /** 마법으로 친다: 갑옷을 뚫는다(마왕의 어둠의 창) */
  magic?: boolean;
}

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
  /** 주인공이 스스로 치는 공격(마왕의 어둠의 창). 그 자리에 선다. magic = 갑옷을 뚫는다 */
  heroAttack?: { range: number; dmg: number; rate: number; at: Pt; name: string; magic?: boolean };
  lanes: LaneDef[];
  goal: { name: string; hp: number; at: Pt; label: string };
  /** time = duration 을 버티면 이긴다(대피) · boss = 우두머리를 꺾으면 이긴다 */
  win: 'time' | 'boss';
  /** 이 시간(초)까지 물결이 온다(time 이면 버틸 시간) */
  duration: number;
  /** 위쪽 진행 막대의 이름(대피 · 밤) */
  progressLabel: string;
  waves: WaveDef[];
  /** 자원: 이름, 처음 가진 양, 저절로 들어오는 양(몇 초마다 얼마) */
  currency: { name: string; start: number; trickle: { every: number; amount: number } };
  /** 세울 수 있는 탑 */
  towers: TowerKind[];
  /** 길가의 탑 자리(길 위 자리는 lanes.slots 에서 나온다) */
  spots: SpotDef[];
  /** 처음부터 서 있는 탑(이야기에서 데려온 이: 구한 늙은 전사) */
  preset: (extra: Record<string, number>) => Array<{ spot: string; kind: TowerKind; level: number; name: string }>;
  allies: (extra: Record<string, number>) => AllySpec[];
  abilities: AbilityId[];
  results: Record<number, string>;
  /** 이긴 장면의 한 줄(원작으로 이어지는 순간) */
  winText: string;
  /** 이긴 결과 번호(없으면 1) */
  resultCode?: (d: { lost: string[]; baitUsed: boolean }) => number;
  /** 도전 과제 2개(설계서 16.6): 이기면 별 1, 과제마다 별 1 */
  challenges: Array<{ text: string; ok: (d: { goalHp: number; goalMax: number; through: number; extra: Record<string, number>; lost: string[] }) => boolean }>;
  /** 판 그림: 건물 덩어리[x, y, w, h], 불빛 자리 */
  scenery: Array<[number, number, number, number]>;
  glow: Pt[];
  /**
   * 판 그림(화면 그림 map.*, 설계서 8.5): 3:2 그림을 판 너비에 맞추고 위아래를 잘라 깐다(판 좌표 (x, y) = 그림 (x·w/1000, h·82/1024 + y·w/1000)).
   * 그림이 있으면 코드로 그린 땅 · 건물 · 길 대신 쓴다. 길 · 탑 자리 좌표는 그림에 맞춘다.
   */
  art?: string;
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

/** 길 위에서 적을 멈추는 것: 막이 · 결계(탑) · 길을 막고 선 아군(선봉) */
export interface Barricade {
  uid: number;
  lane: string;
  d: number;
  hp: number;
  maxHp: number;
  /** 강자만 막는다(결계) */
  strongOnly?: boolean;
  /** 이 막이를 세운 탑 */
  towerUid?: number;
  /** 길을 막고 선 아군 */
  allyId?: string;
}

export interface Ally extends AllySpec {
  cd: number;
  down: boolean;
}

export interface Spawn {
  at: number;
  lane: string;
  kind: FoeKind;
  tough: number;
}

export type DefFx =
  | { t: 'spawn'; uid: number }
  | { t: 'hit'; uid: number; dmg: number; by: 'tower' | 'ally' | 'hand' | 'magic'; crit?: boolean; blocked?: boolean }
  | { t: 'shot'; from: Pt; to: Pt; kind: TowerKind | 'ally' | 'hero' }
  | { t: 'kill'; uid: number; bounty: number; at: Pt }
  | { t: 'build'; uid: number }
  | { t: 'upgrade'; uid: number }
  | { t: 'sell'; uid: number; refund: number }
  | { t: 'barricadeHit'; uid: number }
  | { t: 'barricadeBreak'; uid: number; lane: string; d: number }
  | { t: 'goalHit'; dmg: number; lane: string }
  | { t: 'cast'; id: AbilityId; at: Pt; r: number }
  | { t: 'bait'; delay: number }
  | { t: 'allyDown'; id: string; why: 'block' | 'fate' | 'bait' }
  | { t: 'bossDown'; uid: number }
  | { t: 'crest' }
  | { t: 'wave'; lane: string; count: number; boss: boolean };

export interface DefenseResult {
  win: boolean;
  code: number;
  title: string;
  text: string;
  /** 별(1~3, 설계서 16.6) */
  stars?: number;
  checks?: Array<{ text: string; ok: boolean }>;
}
