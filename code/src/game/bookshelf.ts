import { hashText } from '../story/runner';
import { storage } from './storage';

/**
 * 책장(설계서 7장): 저장 슬롯과 따로, 이 기기에서 본 것을 모아 둔다. 새로 시작해도 남는다.
 *  - read: 읽은 문장(건너뛰기용)  - seen: 본 선택지(흐름도에서 「???」를 걷어 냄)
 *  - endings: 본 엔딩  - cleared: 끝낸 장  - unlocked: 이름의 벽에 새겨진 주인공
 * 읽은 문장은 자주 바뀌므로 모아 두었다가 2초 뒤에 한 번에 쓴다.
 */
interface Shelf {
  v: 1;
  read: number[];
  seen: string[];
  endings: string[];
  cleared: string[];
  unlocked: string[];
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
    return {
      v: 1,
      read: arr(o.read, isNum),
      seen: arr(o.seen, isStr),
      endings: arr(o.endings, isStr),
      cleared: arr(o.cleared, isStr),
      unlocked: [...new Set([...DEFAULT_UNLOCKED, ...unlocked])],
    };
  } catch {
    return { v: 1, read: [], seen: [], endings: [], cleared: [], unlocked: [...DEFAULT_UNLOCKED] };
  }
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

export function isUnlocked(id: string): boolean {
  return current().unlocked.includes(id);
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
