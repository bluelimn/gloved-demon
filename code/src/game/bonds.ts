/**
 * 동료 인연의 단계(설계서 4.6 · 16.9, 결말.md 3절). 인연은 대본 변수에 숨긴 채 쌓이고, 결말에서만 쓰인다.
 *  - 높음 = 그 동료가 얻을 수 있는 최대치의 절반 이상 · 보통 = 0 이상 · 아주 낮음 = 음수
 *  - 아서의 인연은 「신뢰」(arthur_trust)로 잰다. C4 에서 돌려보냈으면(arthur_away) 아서는 동료가 아니다.
 */
export type Companion = 'soen' | 'dwik' | 'eiris' | 'sam' | 'arthur';

export const COMPANIONS: Companion[] = ['soen', 'dwik', 'eiris', 'sam', 'arthur'];

export const COMPANION_NAMES: Record<Companion, string> = { soen: '소엔', dwik: '드위크', eiris: '에이리스', sam: '샘', arthur: '아서' };

export const BOND_VAR: Record<Companion, string> = { soen: 'bond_soen', dwik: 'bond_dwik', eiris: 'bond_eiris', sam: 'bond_sam', arthur: 'arthur_trust' };

/** 차일 대본을 따라가 잰 인연의 최대치(story.test.ts 「인연의 최대치」가 대본과 맞는지 본다) */
export const BOND_MAX: Record<Companion, number> = { soen: 15, dwik: 20, eiris: 17, sam: 17, arthur: 14 };

/** 83장에서 다시 부른 사람(대본 변수 called6 의 비트). 소엔은 떠나지 않는다 */
export const CALLED_BIT: Record<Companion, number> = { soen: 0, dwik: 1, eiris: 2, sam: 4, arthur: 8 };

/** 대회전 도움 기술(막별/6막.md 7절, 전투에 help=help 로 넘긴다) */
export const HELP_BIT: Record<Companion, number> = { soen: 1, dwik: 2, eiris: 4, sam: 8, arthur: 16 };

export type BondTier = 'high' | 'normal' | 'low';

export function bondTier(c: Companion, value: number): BondTier {
  if (value < 0) return 'low';
  return value * 2 >= BOND_MAX[c] ? 'high' : 'normal';
}

type Get = (name: string) => unknown;
const num = (get: Get, name: string): number => Number(get(name)) || 0;

/** 차일 일행에 합류했던 동료(아서는 C4 에서 받아들였을 때만) */
export function joined(get: Get): Companion[] {
  return COMPANIONS.filter((c) => c !== 'arthur' || get('arthur_away') !== true);
}

/** 떠났다(4막 left · 5막 arthur_left) */
export function hasLeft(get: Get, c: Companion): boolean {
  const left = num(get, 'left');
  if (c === 'arthur') return get('arthur_left') === true;
  return (c === 'dwik' && left === 1) || (c === 'eiris' && left === 2) || (c === 'sam' && left === 3);
}

/** 지금 곁에 있는 동료: 떠났다가 83장에서 부르지 않은 사람은 빠진다 */
export function present(get: Get): Companion[] {
  const called = num(get, 'called6');
  return joined(get).filter((c) => !hasLeft(get, c) || (called & CALLED_BIT[c]) !== 0);
}

export interface BondState {
  tiers: Record<Companion, BondTier>;
  present: Companion[];
  /** 곁에 있고 인연이 「높음」인 동료의 비트 합 */
  help: number;
  /** 곁에 있는 동료의 과반이 「높음」 — 「선출된 첫 대표」가 열린다 */
  elect: boolean;
  /** 합류했던 동료 모두 「보통」 이상 — 아무도 소홀히 하지 않았다 */
  ok: boolean;
}

/** 83장에서 다시 불러 돌아온 사람 */
function recalled(get: Get, c: Companion): boolean {
  return hasLeft(get, c) && (num(get, 'called6') & CALLED_BIT[c]) !== 0;
}

/** 다시 부른 사람은 인연이 「보통」에서 다시 시작하고 「높음」은 될 수 없다(막별/6막.md 4절). 대본은 인연을 더하기만 하므로 여기서 접는다 */
function tierOf(get: Get, c: Companion): BondTier {
  return recalled(get, c) ? 'normal' : bondTier(c, num(get, BOND_VAR[c]));
}

export function bondState(get: Get): BondState {
  const tiers = Object.fromEntries(COMPANIONS.map((c) => [c, tierOf(get, c)])) as Record<Companion, BondTier>;
  const here = present(get);
  const high = here.filter((c) => tiers[c] === 'high');
  return {
    tiers,
    present: here,
    help: high.reduce((m, c) => m | HELP_BIT[c], 0),
    elect: high.length * 2 > here.length,
    ok: joined(get).every((c) => tiers[c] !== 'low'),
  };
}

/** 인연 1위(「곁에 남은 사람」 카드): 곁에 있는 동료 중 최대치 대비 비율이 가장 높은 사람. 모두 「높음」이면 null(「다섯」) */
export function closest(get: Get): Companion | null {
  const st = bondState(get);
  if (st.present.length && st.present.every((c) => st.tiers[c] === 'high')) return null;
  let best: Companion = 'soen';
  let score = -Infinity;
  for (const c of st.present) {
    const s = recalled(get, c) ? 0 : num(get, BOND_VAR[c]) / BOND_MAX[c];
    if (s > score) [best, score] = [c, s];
  }
  return best;
}
