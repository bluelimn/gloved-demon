/**
 * MG03 「두 번째 종」(설계서 6.9, 원작 3장): 불타는 밤 마을을 달린다. 세 줄 길에서 좌우로 옮겨
 * 무너지는 기둥(그림자로 먼저 보인다)을 피하고, 길 위의 사람을 구한다. 같은 거리에 두 사람이 있으면 한 명만 구할 수 있다(갈림길).
 * 구한 사람 수 → 결과 0·1·2 → 「이름」 수치와 함께 싸우는 늙은 전사 수(D01·B02).
 */
export type Lane = 0 | 1 | 2;

export interface BellEvent {
  /** 출발점에서의 거리(m) */
  at: number;
  lane: Lane;
  kind: 'pillar' | 'person';
  name?: string;
}

export const BELL = {
  length: 560,
  speed: 8.5,
  speedStory: 7,
  /** 넘어지면 이만큼(초) 느려진다 */
  stumble: 1.1,
  stumbleSpeed: 0.35,
  /** 기둥 그림자가 이만큼(m) 앞에서 보인다 */
  warn: 26,
  /** 결과 기준: 구한 사람 수 */
  best: 5,
  fair: 3,
} as const;

/** 정해진 길(갈림길 셋 = 같은 거리의 두 사람). 사람 8명, 최대 5명을 구할 수 있다. */
export function bellCourse(): BellEvent[] {
  const ev: BellEvent[] = [];
  const pillar = (at: number, lane: Lane) => ev.push({ at, lane, kind: 'pillar' });
  const person = (at: number, lane: Lane, name: string) => ev.push({ at, lane, kind: 'person', name });
  person(40, 1, '울고 있는 아이');
  pillar(70, 1);
  pillar(95, 0);
  pillar(120, 2);
  person(150, 0, '다리를 다친 노인');
  person(150, 2, '늙은 전사 그라브');
  pillar(180, 1);
  pillar(200, 0);
  pillar(215, 2);
  person(250, 1, '빵집 아주머니');
  pillar(280, 0);
  pillar(280, 2);
  pillar(310, 1);
  person(345, 0, '늙은 전사 모르크');
  person(345, 2, '쌍둥이 형제');
  pillar(375, 1);
  pillar(395, 2);
  pillar(420, 0);
  pillar(440, 1);
  person(480, 2, '절름발이 대장장이');
  person(480, 0, '토비네 염소');
  pillar(505, 1);
  pillar(525, 0);
  return ev.sort((a, b) => a.at - b.at);
}

export class BellGame {
  lane: Lane = 1;
  dist = 0;
  stumbleLeft = 0;
  readonly saved: BellEvent[] = [];
  hits = 0;
  readonly events: BellEvent[];
  private next = 0;
  private readonly base: number;

  constructor(easy = false) {
    this.events = bellCourse();
    this.base = easy ? BELL.speedStory : BELL.speed;
  }

  get done(): boolean {
    return this.dist >= BELL.length;
  }

  get speed(): number {
    return this.stumbleLeft > 0 ? this.base * BELL.stumbleSpeed : this.base;
  }

  move(dir: -1 | 1): void {
    if (this.done) return;
    this.lane = Math.max(0, Math.min(2, this.lane + dir)) as Lane;
  }

  /** dt 초만큼 달린다. 지나친 일(구함·부딪힘)을 돌려준다. */
  advance(dt: number): BellEvent[] {
    if (this.done) return [];
    this.stumbleLeft = Math.max(0, this.stumbleLeft - dt);
    this.dist = Math.min(BELL.length, this.dist + this.speed * dt);
    const happened: BellEvent[] = [];
    while (this.next < this.events.length && this.events[this.next].at <= this.dist) {
      const e = this.events[this.next++];
      if (e.lane !== this.lane) continue;
      if (e.kind === 'person') this.saved.push(e);
      else {
        this.hits += 1;
        this.stumbleLeft = BELL.stumble;
      }
      happened.push(e);
    }
    return happened;
  }

  /** 0 거의 못 구함 · 1 몇 사람 · 2 여럿 */
  get result(): 0 | 1 | 2 {
    const n = this.saved.length;
    return n >= BELL.best ? 2 : n >= BELL.fair ? 1 : 0;
  }
}
