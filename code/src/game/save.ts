import type { Beat } from '../story/runner';
import { isRouteId, type RouteId } from '../story/routes';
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
    chapter: 'ch01',
    ink: null,
    pending: null,
    view: emptyView(),
    log: [],
    choices: [],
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

/** 읽어 온 저장본을 지금 형식으로 맞춘다. 알아볼 수 없으면 null. */
export function normalize(raw: unknown): SaveData | null {
  const o = raw as Partial<SaveData> | null;
  if (!o || typeof o !== 'object' || !isRouteId(o.route)) return null;
  const view = (o.view ?? {}) as Partial<ViewState>;
  return {
    v: 1,
    name: str(o.name) ?? '이름 없는 기록',
    route: o.route,
    chapter: str(o.chapter) ?? 'ch01',
    ink: str(o.ink),
    pending: (o.pending as Beat | null) ?? null,
    view: { bg: str(view.bg), cg: str(view.cg), bgm: str(view.bgm), left: portrait(view.left), right: portrait(view.right) },
    log: Array.isArray(o.log) ? o.log.slice(-LOG_LIMIT) : [],
    choices: Array.isArray(o.choices) ? o.choices : [],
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
