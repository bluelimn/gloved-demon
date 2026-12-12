/**
 * MG03 「두 번째 종」(설계서 6.9, 원작 3장): 불타는 밤 마을을 달린다. 세 줄 길에서 좌우로 옮겨
 * 무너지는 기둥과 굴러오는 불수레를 피하고, **불길에 갇힌 사람**을 구한다.
 *  - 갈림길(같은 거리의 두 사람)의 한쪽은 갇힌 사람, 다른 쪽은 「스스로 피할 수 있는 사람」이다.
 *    피할 수 있는 사람에게 가면 실랑이하느라 멈추고(불길이 다가온다), 반대쪽의 갇힌 사람은 놓친다.
 *  - 뒤에서 불길이 쫓아온다. 넘어지거나 멈출 때마다 가까워지고, 닿으면 실패(처음부터).
 *  - 구한 사람 수 → 결과 0·1·2(이름), 실제로 구한 늙은 전사 수 → 함께 싸우는 전사 수(D01·B02).
 */
import type { Difficulty } from '../battle/types';

export type Lane = 0 | 1 | 2;

export type BellKind = 'pillar' | 'cart' | 'person';

export interface BellEvent {
  /** 출발점에서의 거리(m) */
  at: number;
  lane: Lane;
  kind: BellKind;
  name?: string;
  /** 갇힌 사람의 이름 수첩 id(설계서 16.2) */
  id?: string;
  /** 불길에 갇힌 사람(구해야 할 사람). false 면 스스로 피할 수 있는 사람 */
  trapped?: boolean;
  /** 늙은 전사(구하면 대피로에서 함께 싸운다) */
  warrior?: boolean;
}

/**
 * 갇힌 사람 6명의 이름 수첩 id. 순서가 곧 비트 자리다: 구한 사람 = 1 << 순서의 합(대본 변수 mg_saved).
 * 대본은 `(mg_saved / 2^순서) % 2 == 1` 로 한 사람씩 읽는다.
 */
export const TRAPPED_IDS = ['nia', 'orban', 'grab', 'twins', 'mork', 'berk'] as const;

export type BellOutcome = 'saved' | 'wrong' | 'hit';

export interface BellHappening {
  e: BellEvent;
  outcome: BellOutcome;
}

interface Tuning {
  /** 처음 · 끝 달리기 속도(m/s) — 갈수록 빨라진다 */
  speed: [number, number];
  /** 불길과의 처음 · 최대 거리(m) */
  gap: [number, number];
  /** 깨끗이 달릴 때 불길이 멀어지는 속도(m/s) */
  recover: number;
}

export const BELL = {
  length: 640,
  tuning: {
    story: { speed: [7, 8.6], gap: [34, 40], recover: 0.8 },
    normal: { speed: [8.5, 11], gap: [22, 30], recover: 0.3 },
    hard: { speed: [9.2, 12], gap: [18, 26], recover: 0.2 },
  } as Record<Difficulty, Tuning>,
  /** 기둥에 넘어지면: 이만큼(초) 이 빠르기로 */
  stumble: 1.1,
  stumbleSpeed: 0.35,
  /** 피할 수 있는 사람과 실랑이: 이만큼(초) 이 빠르기로 */
  argue: 1.4,
  argueSpeed: 0.2,
  /** 갇힌 사람을 끌어낼 때 */
  rescue: 0.35,
  rescueSpeed: 0.5,
  /** 그림자가 보이는 거리(m): 처음 → 끝(갈수록 짧아진다). 불수레는 절반쯤 */
  warn: [24, 13] as const,
  /** 결과 기준: 구한 갇힌 사람 수 */
  best: 5,
  fair: 3,
} as const;

/**
 * 정해진 길. 갇힌 사람 6명(늙은 전사 2), 스스로 피할 수 있는 사람 8명.
 * 뒤로 갈수록 두 줄을 막는 기둥 · 불수레가 늘고, 사람 바로 앞에 기둥이 선다.
 */
export function bellCourse(): BellEvent[] {
  const ev: BellEvent[] = [];
  const pillar = (at: number, ...lanes: Lane[]) => lanes.forEach((lane) => ev.push({ at, lane, kind: 'pillar' }));
  const cart = (at: number, lane: Lane) => ev.push({ at, lane, kind: 'cart' });
  const trapped = (at: number, lane: Lane, id: (typeof TRAPPED_IDS)[number], name: string, warrior = false) =>
    ev.push({ at, lane, kind: 'person', name, id, trapped: true, warrior });
  const walker = (at: number, lane: Lane, name: string) => ev.push({ at, lane, kind: 'person', name, trapped: false });

  // 첫 구간: 규칙을 익힌다
  trapped(30, 1, 'nia', '울던 아이 니아');
  pillar(55, 1);
  pillar(75, 0);
  walker(95, 1, '짐을 챙기는 상인');
  trapped(120, 0, 'orban', '오르반 할아버지');
  walker(120, 2, '물동이를 진 아낙');
  pillar(140, 1);
  // 둘째 구간: 두 줄 기둥, 지그재그(두 번 연달아 옮겨야 한다), 불수레
  pillar(160, 0, 1);
  pillar(173, 1, 2);
  trapped(190, 0, 'grab', '늙은 전사 그라브', true);
  walker(190, 2, '도망치는 장정');
  pillar(208, 0);
  cart(222, 1);
  pillar(240, 2);
  pillar(255, 1);
  walker(265, 1, '빵집 아주머니');
  pillar(288, 1, 2);
  pillar(299, 0, 1);
  trapped(312, 2, 'twins', '쌍둥이 토르와 토렌');
  walker(312, 0, '수레를 끄는 농부');
  // 셋째 구간: 빠르고, 예고가 짧고, 지그재그가 촘촘하다
  pillar(340, 1);
  cart(355, 0);
  pillar(370, 2);
  walker(388, 1, '말을 끄는 마부');
  pillar(398, 1, 2);
  pillar(408, 0, 2);
  trapped(430, 0, 'mork', '늙은 전사 모르크', true);
  walker(430, 1, '닭을 쫓는 소년');
  pillar(450, 0);
  cart(465, 1);
  pillar(480, 2);
  pillar(492, 1, 2);
  pillar(501, 0, 1);
  trapped(520, 0, 'berk', '대장장이 베르크');
  walker(520, 2, '토비네 염소');
  pillar(540, 1);
  cart(553, 2);
  pillar(568, 1, 2);
  pillar(576, 0, 1);
  pillar(586, 1, 2);
  pillar(600, 0);
  pillar(615, 0, 2);
  return ev.sort((a, b) => a.at - b.at || a.lane - b.lane);
}

export class BellGame {
  lane: Lane = 1;
  dist = 0;
  /** 불길까지 거리(m). 0 이 되면 실패 */
  gap: number;
  failed = false;
  readonly saved: BellEvent[] = [];
  readonly wrong: BellEvent[] = [];
  hits = 0;
  readonly events: BellEvent[];
  private next = 0;
  private slowLeft = 0;
  private slowSpeed = 1;
  private readonly tune: Tuning;

  constructor(difficulty: Difficulty = 'normal') {
    this.events = bellCourse();
    this.tune = BELL.tuning[difficulty];
    this.gap = this.tune.gap[0];
  }

  get done(): boolean {
    return this.failed || this.dist >= BELL.length;
  }

  get finished(): boolean {
    return !this.failed && this.dist >= BELL.length;
  }

  /** 지금 구간의 달리기 속도(넘어짐 · 실랑이를 빼고) */
  get baseSpeed(): number {
    const [a, b] = this.tune.speed;
    return a + (b - a) * Math.min(1, this.dist / BELL.length);
  }

  get speed(): number {
    return this.slowLeft > 0 ? this.baseSpeed * this.slowSpeed : this.baseSpeed;
  }

  get maxGap(): number {
    return this.tune.gap[1];
  }

  /** 그림자가 보이는 거리(m). 갈수록 짧아지고, 불수레는 더 늦게 보인다 */
  warnFor(e: BellEvent): number {
    const [a, b] = BELL.warn;
    const w = a + (b - a) * Math.min(1, e.at / BELL.length);
    return e.kind === 'cart' ? w * 0.55 : w;
  }

  get trappedTotal(): number {
    return this.events.filter((e) => e.trapped).length;
  }

  /** 지나친 갇힌 사람 중 구하지 못한 이들 */
  get missed(): BellEvent[] {
    return this.events.filter((e) => e.trapped && e.at <= this.dist && !this.saved.includes(e));
  }

  get warriors(): number {
    return this.saved.filter((e) => e.warrior).length;
  }

  /** 구한 갇힌 사람(TRAPPED_IDS 의 비트 합). 대본 변수 mg_saved 로 돌아간다(설계서 16.2) */
  get savedMask(): number {
    return this.saved.reduce((m, e) => {
      const bit = TRAPPED_IDS.indexOf(e.id as (typeof TRAPPED_IDS)[number]);
      return bit >= 0 ? m | (1 << bit) : m;
    }, 0);
  }

  move(dir: -1 | 1): void {
    if (this.done) return;
    this.lane = Math.max(0, Math.min(2, this.lane + dir)) as Lane;
  }

  private slow(sec: number, speed: number): void {
    if (this.slowLeft > 0 && this.slowSpeed <= speed) {
      this.slowLeft = Math.max(this.slowLeft, sec);
      return;
    }
    this.slowLeft = sec;
    this.slowSpeed = speed;
  }

  /** dt 초만큼 달린다. 지나친 일(구함 · 실랑이 · 부딪힘)을 돌려준다. */
  advance(dt: number): BellHappening[] {
    if (this.done) return [];
    const speed = this.speed;
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.dist = Math.min(BELL.length, this.dist + speed * dt);
    // 불길은 지금 구간의 달리기보다 조금 느리게 따라온다 — 깨끗이 달리면 조금씩 멀어진다
    const fire = this.baseSpeed - this.tune.recover;
    this.gap = Math.min(this.tune.gap[1], this.gap + (speed - fire) * dt);
    const happened: BellHappening[] = [];
    while (this.next < this.events.length && this.events[this.next].at <= this.dist) {
      const e = this.events[this.next++];
      if (e.lane !== this.lane) continue;
      if (e.kind === 'person' && e.trapped) {
        this.saved.push(e);
        this.slow(BELL.rescue, BELL.rescueSpeed);
        happened.push({ e, outcome: 'saved' });
      } else if (e.kind === 'person') {
        this.wrong.push(e);
        this.slow(BELL.argue, BELL.argueSpeed);
        happened.push({ e, outcome: 'wrong' });
      } else {
        this.hits += 1;
        this.slow(BELL.stumble, BELL.stumbleSpeed);
        happened.push({ e, outcome: 'hit' });
      }
    }
    if (this.gap <= 0) {
      this.gap = 0;
      this.failed = true;
    }
    return happened;
  }

  /** 0 거의 못 구함 · 1 몇 사람 · 2 여럿 */
  get result(): 0 | 1 | 2 {
    const n = this.saved.length;
    return n >= BELL.best ? 2 : n >= BELL.fair ? 1 : 0;
  }
}
