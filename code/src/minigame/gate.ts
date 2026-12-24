/**
 * MG09 「결계 긋기」(마왕 5막 1장, MB6 뒤 외성 문 앞): 셈하는 결계는 왕이 센 것만 막는다.
 * 문으로 다가오는 열둘을 손가락으로 둘러 그어 셈에 넣는다(다시 두르면 뺀다).
 *  - 정찰병(인간): 셈에 넣으면 결계를 밀다 물러난다. 셈 밖이면 결계를 그냥 지나간다 — 둘이 지나가면 찢어진 것.
 *  - 피란민(마족 · 오크) · 끌려온 어린 징집병: 해가 없다. 셈에 넣으면 문 밖으로 밀려난다.
 *  - 회색 마족(인간의 땅에서 돌아온 이): 결계가 스스로 정하지 못한다. 셈 밖에 두면 들어온다(대본: 손 +1).
 *  - 셈에 든 이를 밀어낼 때마다 결계가 얇아진다(정찰병은 세게 밀어 더 깎인다). 많이 셀수록 얇다.
 *  - 둘째 물결은 두건을 썼다. 정찰병은 이따금 칼날이 번쩍인다.
 * 결과: 0 찢어졌다(지나간 정찰병 2 이상이거나 힘이 다함) · 1 버텼지만 얇았다 · 2 넉넉히 버텼다. sem 은 바꾸지 않는다.
 */
import type { Difficulty } from '../battle/types';

export type GateKind = 'scout' | 'refugee' | 'child' | 'grey';
export type WalkerState = 'wait' | 'walk' | 'passed' | 'turned';

export interface Walker {
  id: number;
  kind: GateKind;
  /** 그림(같은 종류라도 얼굴이 다르다) */
  look: number;
  wave: 1 | 2;
  hooded: boolean;
  /** 들어서는 때(초) */
  enter: number;
  /** 기본 자리(0 왼쪽 ~ 1 오른쪽) · 흔들림 위상 */
  lane: number;
  sway: number;
  x: number;
  /** 1 = 들판 아래 끝, 0 = 결계 */
  y: number;
  counted: boolean;
  state: WalkerState;
}

export type GateEvent = { id: number; what: 'enter' | 'held' | 'turned' | 'passed' | 'breach' } | { id: -1; what: 'torn' };

export const GATE = {
  /** 들판을 건너는 데 걸리는 시간(초) */
  walk: { story: 20, normal: 16, hard: 13 } as Record<Difficulty, number>,
  /** 첫 물결이 다 건넌 뒤 둘째 물결까지(초) */
  gap: 2,
  /** 한 물결이 들어서는 데 걸리는 시간(초) */
  spread: 4,
  /** 밀어낼 때 깎이는 결계의 힘: 정찰병 · 그 밖 */
  cost: { scout: 10, other: 5 },
  /** 결과 2 의 남은 힘 */
  margin: 55,
  /** 칼날이 번쩍이는 주기 · 길이(초) */
  glint: { story: [1.8, 0.8], normal: [2.4, 0.5], hard: [2.8, 0.35] } as Record<Difficulty, [number, number]>,
} as const;

/** 물결마다의 사람들: 종류 · 그림 번호 */
const ROSTER: Array<{ wave: 1 | 2; kind: GateKind; look: number }> = [
  { wave: 1, kind: 'scout', look: 0 },
  { wave: 1, kind: 'refugee', look: 0 },
  { wave: 1, kind: 'child', look: 0 },
  { wave: 1, kind: 'refugee', look: 1 },
  { wave: 1, kind: 'scout', look: 0 },
  { wave: 1, kind: 'refugee', look: 2 },
  { wave: 2, kind: 'refugee', look: 3 },
  { wave: 2, kind: 'scout', look: 0 },
  { wave: 2, kind: 'grey', look: 0 },
  { wave: 2, kind: 'child', look: 1 },
  { wave: 2, kind: 'scout', look: 0 },
  { wave: 2, kind: 'refugee', look: 4 },
];

export class GateGame {
  readonly walkers: Walker[];
  strength = 100;
  breach = 0;
  torn = false;
  time = 0;
  readonly walkTime: number;
  /** 둘째 물결이 들어서는 때(초) */
  readonly wave2: number;
  private readonly glintAt: [number, number];

  constructor(difficulty: Difficulty = 'normal', rand: () => number = Math.random) {
    this.walkTime = GATE.walk[difficulty];
    this.wave2 = GATE.spread + this.walkTime + GATE.gap;
    this.glintAt = GATE.glint[difficulty];
    // 물결마다 자리를 섞는다: 정찰병이 한쪽에 몰리지 않게 사람 사이에 끼운다
    const lanes = (n: number) => Array.from({ length: n }, (_, i) => (i + 0.5) / n);
    const byWave = (w: 1 | 2) => ROSTER.filter((r) => r.wave === w);
    this.walkers = [];
    for (const w of [1, 2] as const) {
      const ls = lanes(byWave(w).length);
      byWave(w).forEach((r, i) => {
        const id = this.walkers.length;
        const lane = 0.06 + ls[i] * 0.88 + (rand() - 0.5) * 0.06;
        const enter = (w === 1 ? 0 : this.wave2) + rand() * GATE.spread;
        this.walkers.push({ id, kind: r.kind, look: r.look, wave: w, hooded: w === 2 && r.kind !== 'grey', enter, lane, sway: rand() * Math.PI * 2, x: lane, y: 1, counted: false, state: 'wait' });
      });
    }
  }

  /** 아직 결계에 닿지 않은 이 */
  private get live(): Walker[] {
    return this.walkers.filter((w) => w.state === 'wait' || w.state === 'walk');
  }

  /** 지금 셈 안에 든 수(들판에 있는 이만) */
  get countedNow(): number {
    return this.walkers.filter((w) => w.state === 'walk' && w.counted).length;
  }

  /** 결계의 두께(0~1) */
  get thickness(): number {
    return Math.max(0, this.strength / 100);
  }

  /** 지금 셈 안의 이들을 모두 밀어내면 남을 힘(보이기만 한다) */
  get forecast(): number {
    return this.strength - this.walkers.filter((w) => w.state === 'walk' && w.counted).reduce((n, w) => n + (w.kind === 'scout' ? GATE.cost.scout : GATE.cost.other), 0);
  }

  get done(): boolean {
    return this.torn || this.live.length === 0;
  }

  /** 문 밖으로 밀려난 피란민 · 아이 */
  get shut(): number {
    return this.walkers.filter((w) => (w.kind === 'refugee' || w.kind === 'child') && w.state === 'turned').length;
  }

  /** 회색 마족을 셈 밖에 두었나(끝났을 때 밀려나지 않았고 셈에도 없다) */
  get greyIn(): boolean {
    const g = this.walkers.find((w) => w.kind === 'grey');
    return !!g && g.state !== 'turned' && !g.counted;
  }

  /** 두건 쓴 정찰병의 칼날이 지금 번쩍이나 */
  glinting(w: Walker): boolean {
    if (w.kind !== 'scout' || !w.hooded || w.state !== 'walk') return false;
    const [every, len] = this.glintAt;
    const t = (this.time - w.enter + w.sway) % every;
    return t >= 0 && t < len;
  }

  /** 셈에 넣거나 뺀다(들판에 있는 이만). 바뀐 이를 돌려준다 */
  toggle(ids: number[]): Walker[] {
    if (this.done) return [];
    const out: Walker[] = [];
    for (const id of ids) {
      const w = this.walkers[id];
      if (!w || w.state !== 'walk') continue;
      w.counted = !w.counted;
      out.push(w);
    }
    return out;
  }

  advance(dt: number): GateEvent[] {
    if (this.done) return [];
    this.time += dt;
    const events: GateEvent[] = [];
    for (const w of this.walkers) {
      if (w.state === 'wait' && this.time >= w.enter) {
        w.state = 'walk';
        events.push({ id: w.id, what: 'enter' });
      }
      if (w.state !== 'walk') continue;
      w.y = Math.max(0, 1 - (this.time - w.enter) / this.walkTime);
      w.x = Math.min(0.97, Math.max(0.03, w.lane + 0.035 * Math.sin((this.time - w.enter) * 0.9 + w.sway)));
      if (w.y > 0) continue;
      w.hooded = false;
      if (!w.counted) {
        w.state = 'passed';
        events.push({ id: w.id, what: w.kind === 'scout' ? 'breach' : 'passed' });
        if (w.kind === 'scout') this.breach += 1;
        continue;
      }
      // 결계가 밀어낸다: 정찰병은 밀다가 물러나고, 그 밖은 문 밖으로 밀려난다
      this.strength -= w.kind === 'scout' ? GATE.cost.scout : GATE.cost.other;
      if (w.kind === 'scout') events.push({ id: w.id, what: 'held' });
      w.state = 'turned';
      events.push({ id: w.id, what: 'turned' });
      if (this.strength <= 0) {
        this.strength = 0;
        this.torn = true;
        events.push({ id: -1, what: 'torn' });
        break;
      }
    }
    if (this.breach >= 2 && !this.torn) {
      this.torn = true;
      events.push({ id: -1, what: 'torn' });
    }
    return events;
  }

  /** 0 찢어졌다 · 1 버텼지만 얇았다 · 2 넉넉히 버텼다 */
  get result(): 0 | 1 | 2 {
    if (this.torn || this.breach >= 2) return 0;
    return this.breach === 0 && this.strength >= GATE.margin ? 2 : 1;
  }
}
