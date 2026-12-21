import { bondState } from '../game/bonds';
import { realmOf, UNREST_AT } from './council';
import type { RouteId } from './routes';

/**
 * 접은 값(결말.md 2절): 누적값(손 · 왕 · 이름 · 인연)과 책장으로 계산해 대본 변수에 넣는다.
 * 대본은 참/거짓(routes.ts DERIVED_VARS)만 읽고, 숫자(help)는 전투에 넘기기만 한다.
 */
export const TRUE_KEYS = ['gr_g2', 'kardan_k2', 'soen_s2'] as const;
/** 본편 세 루트를 끝까지 봤다: 용사 · 마왕의 마지막 장(차일 쪽 진엔딩 조건) */
export const ROUTE_ENDS = ['h24', 'mo19'] as const;
/** 「약한 손」의 기준(15.1 #23): 모은 증표가 이것보다 적다 */
export const WEAK_HAND_TOKENS = 20;

type Get = (name: string) => unknown;

export function deriveVars(route: RouteId, get: Get, cleared: readonly string[]): Record<string, boolean | number> {
  const num = (name: string): number => Number(get(name)) || 0;
  switch (route) {
    case 'chail': {
      const b = bondState(get);
      const done = ROUTE_ENDS.every((c) => cleared.includes(c)) && TRUE_KEYS.every((c) => cleared.includes(c));
      return { elect: b.elect, bonds_ok: b.ok, true_ready: b.ok && done, help: b.help };
    }
    case 'hero':
      return { truce: num('hand') >= 0 || num('names') >= 3, weak_hand: num('h_tokens') < WEAK_HAND_TOKENS };
    case 'maou': {
      // 나라의 저울의 민심(지난 결재 mc1 ~ mc5): 바닥이면 골목이 술렁이고(unrest), 0이면 백성이 등을 돌린다(uprising)
      const people = realmOf({ c1: num('mc1'), c2: num('mc2'), c3: num('mc3'), c4: num('mc4'), c5: num('mc5') }).people;
      return { can_let_go: num('king') >= 3, unrest: people <= UNREST_AT, uprising: people === 0 };
    }
    default:
      return {};
  }
}
