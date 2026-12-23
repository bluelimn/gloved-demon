import { hashText } from '../story/runner';
import { storage } from './storage';

/**
 * 책장(설계서 7장): 저장 슬롯과 따로, 이 기기에서 본 것을 모아 둔다. 새로 시작해도 남는다.
 *  - read: 읽은 문장(건너뛰기용)  - seen: 본 선택지(흐름도에서 「???」를 걷어 냄)
 *  - endings: 본 엔딩  - cleared: 끝낸 장  - unlocked: 이름의 벽에 새겨진 주인공
 *  - battles: 전투 기록(이긴 횟수·가장 많이 딴 별·본 결과) — 엔딩 목록 옆 「전투 기록」(설계서 6.5 · 16.6)
 *  - names · art · bgm: 이름 수첩 · 본 그림 · 들어 본 곡 — 모음 화면(설계서 16.2 · 16.5)
 *  - minigames · achv: 미니게임 최고 결과(「다시 해 보기」) · 딴 업적(모음의 업적)
 * 읽은 문장은 자주 바뀌므로 모아 두었다가 2초 뒤에 한 번에 쓴다.
 */
export interface BattleRecord {
  wins: number;
  /** 가장 많이 딴 별(1~3). 옛 평가(S · A · B)는 읽을 때 3 · 2 · 1로 옮긴다 */
  best: number | null;
  /** 이겨 본 결과 번호(예: B01 의 1 = 탈출, 2 = 원작의 길) */
  codes: number[];
  /** 이야기에서 마지막으로 싸울 때 넘겨받은 값(구한 전사 수 · 용사 레벨 등) — 「다시 해 보기」가 같은 조건으로 연다 */
  extra?: Record<string, number>;
}

/** 별 표시(★★☆) */
export function starText(n: number | null | undefined, of = 3): string {
  const k = Math.max(0, Math.min(of, n ?? 0));
  return '★'.repeat(k) + '☆'.repeat(of - k);
}

const OLD_RANK: Record<string, number> = { S: 3, A: 2, B: 1 };

interface Shelf {
  v: 1;
  read: number[];
  seen: string[];
  endings: string[];
  cleared: string[];
  unlocked: string[];
  battles: Record<string, BattleRecord>;
  /** 이름 수첩에 새겨진 이름(codex.ts NAMES 의 id, 설계서 16.2) */
  names: string[];
  /** 게임에서 본 그림 키(모음 화면의 그림, 설계서 16.5) */
  art: string[];
  /** 들어 본 배경음악(모음 화면의 음악) */
  bgm: string[];
  /** 미니게임마다 가장 좋았던 결과 번호(MINIGAMES 의 results 순서) */
  minigames: Record<string, number>;
  /** 딴 업적(achievements.ts 의 id) */
  achv: string[];
}

const KEY = 'glove-bookshelf';
const DEFAULT_UNLOCKED = ['chail'];

let shelf: Shelf | null = null;
let readSet: Set<number> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function load(): Shelf {
  try {
    const o = JSON.parse(storage()?.getItem(KEY) ?? '{}') as Partial<Shelf>;
    const arr = <T>(v: unknown, f: (x: unknown) => x is T): T[] => (Array.isArray(v) ? v.filter(f) : []);
    const isStr = (x: unknown): x is string => typeof x === 'string';
    const isNum = (x: unknown): x is number => typeof x === 'number';
    const unlocked = arr(o.unlocked, isStr);
    const battles: Record<string, BattleRecord> = {};
    for (const [id, r] of Object.entries((o.battles ?? {}) as Record<string, Partial<BattleRecord>>)) {
      if (!r || typeof r !== 'object') continue;
      battles[id] = {
        wins: typeof r.wins === 'number' ? r.wins : 0,
        best: typeof r.best === 'number' ? Math.max(1, Math.min(3, r.best)) : typeof r.best === 'string' ? (OLD_RANK[r.best] ?? null) : null,
        codes: arr(r.codes, isNum),
        ...(r.extra && typeof r.extra === 'object' ? { extra: numbers(r.extra) } : {}),
      };
    }
    return {
      v: 1,
      read: arr(o.read, isNum),
      seen: arr(o.seen, isStr),
      endings: arr(o.endings, isStr),
      cleared: arr(o.cleared, isStr),
      unlocked: [...new Set([...DEFAULT_UNLOCKED, ...unlocked])],
      battles,
      names: arr(o.names, isStr),
      art: arr(o.art, isStr),
      bgm: arr(o.bgm, isStr),
      minigames: o.minigames && typeof o.minigames === 'object' ? numbers(o.minigames) : {},
      achv: arr(o.achv, isStr),
    };
  } catch {
    return { v: 1, read: [], seen: [], endings: [], cleared: [], unlocked: [...DEFAULT_UNLOCKED], battles: {}, names: [], art: [], bgm: [], minigames: {}, achv: [] };
  }
}

/** 숫자 값만 남긴 사본 */
function numbers(o: object): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return out;
}

function current(): Shelf {
  return (shelf ??= load());
}

function reads(): Set<number> {
  return (readSet ??= new Set(current().read));
}

/** 모아 둔 변경을 지금 쓴다(앱이 뒤로 갈 때·장이 끝날 때 부른다). */
export function flushShelf(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  const s = current();
  s.read = [...reads()];
  try {
    storage()?.setItem(KEY, JSON.stringify(s));
  } catch {
    // 저장이 막힌 환경에서는 이번 실행 동안만.
  }
}

function later(): void {
  if (timer) return;
  timer = setTimeout(flushShelf, 2000);
}

export function isRead(hash: number): boolean {
  return reads().has(hash);
}

export function markRead(hash: number): void {
  const r = reads();
  if (r.has(hash)) return;
  r.add(hash);
  later();
}

export const seenKey = (chapter: string, text: string) => `${chapter}:${hashText(text).toString(36)}`;

export function isSeen(chapter: string, text: string): boolean {
  return current().seen.includes(seenKey(chapter, text));
}

export function markSeen(chapter: string, text: string): void {
  const key = seenKey(chapter, text);
  const s = current();
  if (!s.seen.includes(key)) {
    s.seen.push(key);
    later();
  }
}

export function markCleared(chapter: string): void {
  const s = current();
  if (!s.cleared.includes(chapter)) s.cleared.push(chapter);
  flushShelf();
}

export function markEnding(id: string): void {
  const s = current();
  if (!s.endings.includes(id)) s.endings.push(id);
  flushShelf();
}

export function hasEnding(id: string): boolean {
  return current().endings.includes(id);
}

export function isUnlocked(id: string): boolean {
  return current().unlocked.includes(id);
}

/** 이름의 벽에 이름을 새긴다. 새로 새겨진 것만 돌려준다 */
export function unlock(ids: string[]): string[] {
  const s = current();
  const fresh = ids.filter((id) => !s.unlocked.includes(id));
  if (!fresh.length) return [];
  s.unlocked.push(...fresh);
  flushShelf();
  return fresh;
}

/** 이긴 전투를 기록한다(별은 더 많이 딴 쪽만 남긴다). extra = 이야기에서 넘겨받은 값(이야기에서 싸웠을 때만) */
export function recordBattle(id: string, code: number, stars?: number, extra?: Record<string, number>): void {
  const s = current();
  const r = (s.battles[id] ??= { wins: 0, best: null, codes: [] });
  r.wins += 1;
  if (stars && (!r.best || stars > r.best)) r.best = stars;
  if (!r.codes.includes(code)) r.codes.push(code);
  if (extra) r.extra = numbers(extra);
  flushShelf();
}

export function battleRecord(id: string): BattleRecord | null {
  return current().battles[id] ?? null;
}

/** 모든 전투(디펜스전 포함)에서 딴 별의 합 */
export function totalStars(): number {
  return Object.values(current().battles).reduce((n, r) => n + (r.best ?? 0), 0);
}

/** 미니게임 결과를 기록한다(더 좋은 결과만 남긴다) */
export function recordMinigame(id: string, result: number): void {
  const s = current();
  if (s.minigames[id] !== undefined && s.minigames[id] >= result) return;
  s.minigames[id] = result;
  flushShelf();
}

export function minigameBest(id: string): number | null {
  return current().minigames[id] ?? null;
}

/** 새로 딴 업적만 새기고 돌려준다 */
export function markAchievements(ids: string[]): string[] {
  const s = current();
  const fresh = ids.filter((id) => !s.achv.includes(id));
  if (!fresh.length) return [];
  s.achv.push(...fresh);
  flushShelf();
  return fresh;
}

/** 이름 수첩에 새긴다. 처음 새긴 것이면 true */
export function markName(id: string): boolean {
  const s = current();
  if (s.names.includes(id)) return false;
  s.names.push(id);
  later();
  return true;
}

/** 모음 화면: 게임에서 본 그림(진짜 그림만 부른다) */
export function markArtSeen(key: string): void {
  const s = current();
  if (s.art.includes(key)) return;
  s.art.push(key);
  later();
}

/** 모음 화면: 들어 본 배경음악 */
export function markBgmHeard(key: string): void {
  const s = current();
  if (s.bgm.includes(key)) return;
  s.bgm.push(key);
  later();
}

export function shelfSnapshot(): Readonly<Omit<Shelf, 'read'>> & { readCount: number } {
  const { read: _read, ...rest } = current();
  return { ...rest, readCount: reads().size };
}

/** 테스트용: 메모리에 든 책장을 버린다. */
export function resetShelfCache(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  shelf = null;
  readSet = null;
}
