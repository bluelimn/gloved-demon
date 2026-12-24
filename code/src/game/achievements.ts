import { BGM_KEYS } from '../audio/music';
import { BATTLES } from '../battle/maps';
import { DEFENSES } from '../defense/maps';
import { ENDINGS, MINIGAMES, ROUTES, routeChapters, type RouteId } from '../story/routes';
import { shelfSnapshot } from './bookshelf';
import { LORE, NAMES } from './codex';

/**
 * 업적(모음의 「업적」): 책장(이 기기)에 쌓인 것만으로 판정한다 — 새로 따로 세는 값이 없다.
 * 결말 이름처럼 줄거리를 알려 주는 것은 조건에 쓰지 않는다. 화면 알림은 ui/achievementToast.ts.
 */
export type ShelfView = ReturnType<typeof shelfSnapshot>;

export interface Achievement {
  id: string;
  title: string;
  /** 따는 조건(못 딴 업적에도 보인다) */
  how: string;
  check: (s: ShelfView) => boolean;
  /** 진행(지금 · 목표) */
  progress?: (s: ShelfView) => [number, number];
}

const FIGHTS = [...Object.keys(BATTLES), ...Object.keys(DEFENSES)];
const SIDE_ROUTES = (Object.keys(ROUTES) as RouteId[]).filter((r) => ROUTES[r].side);
const FINAL_KINDS = new Set(['최종 엔딩', '진엔딩']);

const stars = (s: ShelfView) => Object.values(s.battles).reduce((n, r) => n + (r.best ?? 0), 0);
const endingsOf = (pred: (route: RouteId, kind: string) => boolean) => Object.keys(ENDINGS).filter((id) => pred(ENDINGS[id].route, ENDINGS[id].kind));
const seenCount = (s: ShelfView, ids: string[]) => ids.filter((id) => s.endings.includes(id)).length;
const finalsOf = (route: RouteId) => endingsOf((r, k) => r === route && FINAL_KINDS.has(k));
const sideDone = (s: ShelfView, route: RouteId) => routeChapters(route).every((ch) => s.cleared.includes(ch));
const topResult = (id: string) => MINIGAMES[id].results.length - 1;
const chapterLore = LORE.filter((l) => !l.stars);

function count(target: number, now: (s: ShelfView) => number): Pick<Achievement, 'check' | 'progress'> {
  return { check: (s) => now(s) >= target, progress: (s) => [Math.min(now(s), target), target] };
}

function minigame(id: string, title: string): Achievement {
  return { id: `mg_${id}`, title, how: `「${MINIGAMES[id].name}」에서 「${MINIGAMES[id].results[topResult(id)]}」`, check: (s) => (s.minigames[id] ?? -1) >= topResult(id) };
}

export const ACHIEVEMENTS: Achievement[] = [
  // 이야기
  { id: 'first_end', title: '첫 결말', how: '세 본편 가운데 하나의 결말을 본다', check: (s) => (['chail', 'hero', 'maou'] as RouteId[]).some((r) => seenCount(s, finalsOf(r)) > 0) },
  { id: 'end_chail', title: '일꾼의 끝', how: '차일 이야기의 결말을 본다', check: (s) => seenCount(s, finalsOf('chail')) > 0 },
  { id: 'end_hero', title: '막내의 끝', how: '루카 이야기의 결말을 본다', check: (s) => seenCount(s, finalsOf('hero')) > 0 },
  { id: 'end_maou', title: '왕의 끝', how: '마왕 이야기의 결말을 본다', check: (s) => seenCount(s, finalsOf('maou')) > 0 },
  { id: 'true_end', title: '진엔딩', how: '차일 이야기의 진엔딩을 본다', check: (s) => seenCount(s, endingsOf((r, k) => r === 'chail' && k === '진엔딩')) > 0 },
  { id: 'all_finals', title: '모든 끝', how: '세 본편의 결말을 모두 본다', ...count(endingsOf((_, k) => FINAL_KINDS.has(k)).length, (s) => seenCount(s, endingsOf((_, k) => FINAL_KINDS.has(k)))) },
  { id: 'early_all', title: '이른 끝', how: '이른 엔딩을 모두 본다', ...count(endingsOf((_, k) => k === '이른 엔딩').length, (s) => seenCount(s, endingsOf((_, k) => k === '이른 엔딩'))) },
  { id: 'side_all', title: '곁의 이야기', how: '외전을 모두 끝낸다', ...count(SIDE_ROUTES.length, (s) => SIDE_ROUTES.filter((r) => sideDone(s, r)).length) },
  // 전투
  { id: 'wins_all', title: '모든 싸움터', how: '모든 전투를 한 번씩 이긴다', ...count(FIGHTS.length, (s) => FIGHTS.filter((id) => (s.battles[id]?.wins ?? 0) > 0).length) },
  { id: 'stars_50', title: '별 쉰', how: '별을 50개 모은다', ...count(50, stars) },
  { id: 'stars_100', title: '별 백', how: '별을 100개 모은다', ...count(100, stars) },
  { id: 'stars_150', title: '별 백오십', how: '별을 150개 모은다', ...count(150, stars) },
  { id: 'defense_3', title: '무너지지 않는 줄', how: '디펜스전 둘에서 모두 ★★★', ...count(Object.keys(DEFENSES).length, (s) => Object.keys(DEFENSES).filter((id) => s.battles[id]?.best === 3).length) },
  { id: 'all_3', title: '흠 없는 손', how: '모든 전투에서 ★★★', ...count(FIGHTS.length, (s) => FIGHTS.filter((id) => s.battles[id]?.best === 3).length) },
  // 미니게임
  minigame('MG01', '반듯한 도랑'),
  minigame('MG03', '아무도 두고 오지 않는다'),
  minigame('MG05', '바퀴를 든 손'),
  minigame('MG04', '좋은 잠자리'),
  minigame('MG06', '소리로 고른 조각'),
  minigame('MG07', '부르면 돌아보는 이름'),
  minigame('MG08', '장부를 읽는 눈'),
  minigame('MG09', '셀 것만 센다'),
  minigame('MG10', '벽 대신, 숲'),
  // 모음
  { id: 'names_all', title: '모든 이름', how: '이름 수첩을 모두 채운다', ...count(NAMES.length, (s) => NAMES.filter((n) => s.names.includes(n.id)).length) },
  { id: 'lore_all', title: '사전을 덮다', how: '장마다 열리는 사전 항목을 모두 연다', ...count(chapterLore.length, (s) => chapterLore.filter((l) => s.cleared.includes(l.chapter ?? '')).length) },
  { id: 'music_all', title: '열두 곡', how: '음악을 모두 들어 본다', ...count(BGM_KEYS.length, (s) => BGM_KEYS.filter((k) => s.bgm.includes(k)).length) },
  { id: 'art_50', title: '눈에 새긴 것', how: '그림을 50장 본다', ...count(50, (s) => s.art.length) },
];

/** 별 합계로 열리는 사전 「전장의 기록」 — 열린 것을 알릴 때 쓰는 표시(업적 목록에는 보이지 않는다) */
export const LORE_MARK = 'lore_stars_';

/** 지금 조건을 채운 것: 업적 ID와 별 사전 표시 */
export function earnedNow(s: ShelfView): string[] {
  const total = stars(s);
  return [...ACHIEVEMENTS.filter((a) => a.check(s)).map((a) => a.id), ...LORE.filter((l) => l.stars && total >= l.stars).map((l) => `${LORE_MARK}${l.stars}`)];
}

/** 별 합계 */
export function starsOf(s: ShelfView): number {
  return stars(s);
}
