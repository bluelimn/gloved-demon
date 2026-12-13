import type { Beat } from '../story/runner';
import { isRouteId, ROUTES, type RouteId } from '../story/routes';
import type { ChapterStart } from '../story/version';
import { activeSlot, readSlot, writeSlot } from './storage';

/**
 * 저장본 한 벌(설계서 7장). 대본의 진행(ink 상태)과, 그 순간 화면에 보이던 것(배경·곡·초상화)을 함께 둔다.
 * pending = 저장한 순간 보이던 박자(대사·선택지). 불러오면 그 박자부터 다시 보여 준다.
 */
export interface ViewState {
  bg: string | null;
  cg: string | null;
  bgm: string | null;
  /** 왼쪽(주인공)·오른쪽 초상화: 인물 id + 표정 */
  left: { id: string; face: string } | null;
  right: { id: string; face: string } | null;
}

export interface LogEntry {
  name: string;
  text: string;
  quote?: boolean;
}

export interface ChoiceRecord {
  chapter: string;
  options: string[];
  chosen: number;
  major: boolean;
}

/** 큰 선택 직전의 모습(그 분기점으로 돌아가기용) */
export interface MajorSnap {
  chapter: string;
  ink: string;
  pending: Beat;
  view: ViewState;
  log: LogEntry[];
  choices: ChoiceRecord[];
  journeys: Record<string, string[]>;
  mark?: StatMark | null;
  /** 이 모습을 적을 때의 장 지문 · 장 시작 변수(옛 기록에는 없다) */
  print?: number | null;
  start?: ChapterStart | null;
}

/** 장이 시작될 때의 숨은 수치(장 끝 「선택의 흔적」, 설계서 16.1) */
export interface StatMark {
  hand: number;
  king: number;
  names: number;
}

export interface SaveData {
  v: 1;
  name: string;
  route: RouteId;
  chapter: string;
  ink: string | null;
  pending: Beat | null;
  view: ViewState;
  log: LogEntry[];
  choices: ChoiceRecord[];
  /** 여정 지도마다 들른 곳 */
  journeys: Record<string, string[]>;
  /** 사건 카드 묶음마다 뽑은 변수(뽑은 차례, story/cards.ts) */
  cards: Record<string, string[]>;
  /** 장 → 그 장의 큰 선택 직전 */
  snaps: Record<string, MajorSnap>;
  /** 지금 장이 시작될 때의 숨은 수치 */
  mark: StatMark | null;
  /** 저장할 때의 장 지문(story/version.ts). 대본이 고쳐져 달라지면 그 장의 처음부터 다시 한다. null = 옛 저장본 */
  print: number | null;
  /** 지금 장이 시작될 때의 대본 변수(장을 처음부터 다시 할 때 되돌린다) */
  start: ChapterStart | null;
  playMs: number;
  createdAt: number;
  updatedAt: number;
}

export const LOG_LIMIT = 200;

export function emptyView(): ViewState {
  return { bg: null, cg: null, bgm: null, left: null, right: null };
}

export function newSave(name: string, route: RouteId): SaveData {
  const now = Date.now();
  return {
    v: 1,
    name,
    route,
    chapter: ROUTES[route].first,
    ink: null,
    pending: null,
    view: emptyView(),
    log: [],
    choices: [],
    journeys: {},
    cards: {},
    snaps: {},
    mark: null,
    print: null,
    start: null,
    playMs: 0,
    createdAt: now,
    updatedAt: now,
  };
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const portrait = (v: unknown): ViewState['left'] => {
  const o = v as { id?: unknown; face?: unknown } | null;
  return o && typeof o.id === 'string' && typeof o.face === 'string' ? { id: o.id, face: o.face } : null;
};
const statMark = (v: unknown): StatMark | null => {
  const o = v as Partial<StatMark> | null;
  return o && typeof o.hand === 'number' && typeof o.king === 'number' && typeof o.names === 'number' ? { hand: o.hand, king: o.king, names: o.names } : null;
};
const chapterStart = (v: unknown): ChapterStart | null => {
  const o = v as Partial<ChapterStart> | null;
  if (!o || typeof o.chapter !== 'string' || !o.vars || typeof o.vars !== 'object') return null;
  const vars: ChapterStart['vars'] = {};
  for (const [k, x] of Object.entries(o.vars)) if (typeof x === 'number' || typeof x === 'string' || typeof x === 'boolean') vars[k] = x;
  return { chapter: o.chapter, vars };
};

/** 읽어 온 저장본을 지금 형식으로 맞춘다. 알아볼 수 없으면 null. */
export function normalize(raw: unknown): SaveData | null {
  const o = raw as Partial<SaveData> | null;
  if (!o || typeof o !== 'object' || !isRouteId(o.route)) return null;
  const view = (o.view ?? {}) as Partial<ViewState>;
  return {
    v: 1,
    name: str(o.name) ?? '이름 없는 기록',
    route: o.route,
    chapter: str(o.chapter) ?? ROUTES[o.route].first,
    ink: str(o.ink),
    pending: (o.pending as Beat | null) ?? null,
    view: { bg: str(view.bg), cg: str(view.cg), bgm: str(view.bgm), left: portrait(view.left), right: portrait(view.right) },
    log: Array.isArray(o.log) ? o.log.slice(-LOG_LIMIT) : [],
    choices: Array.isArray(o.choices) ? o.choices : [],
    journeys: o.journeys && typeof o.journeys === 'object' ? o.journeys : {},
    cards: o.cards && typeof o.cards === 'object' ? o.cards : {},
    snaps: o.snaps && typeof o.snaps === 'object' ? o.snaps : {},
    mark: statMark(o.mark),
    print: typeof o.print === 'number' ? o.print : null,
    start: chapterStart(o.start),
    playMs: typeof o.playMs === 'number' ? o.playMs : 0,
    createdAt: typeof o.createdAt === 'number' ? o.createdAt : Date.now(),
    updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : Date.now(),
  };
}

export function loadSave(n = activeSlot()): SaveData | null {
  return normalize(readSlot(n));
}

export function storeSave(save: SaveData, n = activeSlot()): boolean {
  save.updatedAt = Date.now();
  return writeSlot(n, save);
}

export function formatPlayTime(ms: number): string {
  const min = Math.floor(ms / 60000);
  return min < 60 ? `${min}분` : `${Math.floor(min / 60)}시간 ${min % 60}분`;
}

/** 저장본을 그 장의 큰 선택 직전으로 되돌린다(그 뒤의 큰 선택 기록은 지운다). 없으면 false */
export function rewindTo(save: SaveData, chapter: string): boolean {
  const snap = save.snaps[chapter];
  if (!snap) return false;
  save.chapter = snap.chapter;
  save.ink = snap.ink;
  save.pending = snap.pending;
  save.view = JSON.parse(JSON.stringify(snap.view)) as ViewState;
  save.log = snap.log.map((e) => ({ ...e }));
  save.choices = snap.choices.map((r) => ({ ...r, options: [...r.options] }));
  save.journeys = JSON.parse(JSON.stringify(snap.journeys)) as SaveData['journeys'];
  save.mark = statMark(snap.mark);
  save.print = typeof snap.print === 'number' ? snap.print : null;
  save.start = chapterStart(snap.start);
  const order = Object.keys(save.snaps);
  for (const k of order.slice(order.indexOf(chapter) + 1)) delete save.snaps[k];
  return true;
}

/**
 * 대본이 고쳐져 그 장을 처음부터 다시 할 때: 그 장에서 남긴 것(보던 박자 · 선택 기록 · 분기점 · 여정 지도)을 지운다.
 * journeyIds = 그 장의 여정 지도.
 */
export function forgetChapter(save: SaveData, chapter: string, journeyIds: string[]): void {
  save.pending = null;
  save.choices = save.choices.filter((r) => r.chapter !== chapter);
  const order = Object.keys(save.snaps);
  const at = order.indexOf(chapter);
  if (at >= 0) for (const k of order.slice(at)) delete save.snaps[k];
  for (const id of journeyIds) delete save.journeys[id];
}
