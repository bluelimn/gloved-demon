/**
 * MG05 「바퀴 들기」(15장 도렌하튼, 사건 카드 「짐수레」): 망토로 몸을 숨긴 채 사람 마을 골목에서, 도랑에 빠진 짐수레 바퀴를 든다.
 * 누르고 있으면 장갑의 힘 막대가 차오르고, 초록 칸에서 손을 떼면 바퀴가 한 단 오른다. 세 단이면 길 위로.
 *  - 덜 차서 떼면(헛힘) 바퀴가 다시 내려앉는다 — 시간만 간다.
 *  - 초록 칸을 넘겨 떼거나 끝까지 차오르면(너무 세게) 수레 축이 삐걱이고 사람들이 쳐다본다: 눈길 +1, 그 단은 오르지 않는다.
 * 눈길 셋(사람 힘이 아닌 게 드러나기 전에 손을 뗀다) · 제한 시간이 다 되면 실패. 단이 오를수록 초록 칸이 좁아지고 힘이 빨리 찬다.
 */
import type { Difficulty } from '../battle/types';

export type LiftKind = 'lift' | 'weak' | 'strong';

export interface LiftJudge {
  kind: LiftKind;
  /** 손을 뗀 힘(0~1) */
  at: number;
  /** 그때의 단(0부터) */
  step: number;
}

export const LIFT = {
  steps: 3,
  /** 단마다 초록 칸(힘 막대 0~1) */
  green: [
    [0.42, 0.66],
    [0.52, 0.72],
    [0.6, 0.76],
  ] as const,
  /** 단마다 힘이 차오르는 빠르기(초당) */
  rise: [0.62, 0.78, 0.95] as const,
  /** 「이야기」 난이도: 초록 칸을 양쪽으로 넓히고, 힘이 천천히 찬다 */
  storyWiden: 0.03,
  storyRise: 0.8,
  /** 이만큼 쳐다보면 그만둔다 */
  stares: 3,
  time: { story: 30, normal: 20, hard: 16 } as Record<Difficulty, number>,
  /** 손을 뗀 뒤 다시 잡을 때까지(초): 들썩 · 헛힘이나 너무 세게 */
  lock: 0.35,
  lockBad: 0.6,
} as const;

export class LiftGame {
  /** 지금 힘(0~1). 누르고 있을 때만 찬다 */
  power = 0;
  /** 오른 단 */
  step = 0;
  /** 사람들의 눈길 */
  stares = 0;
  time = 0;
  holding = false;
  failed: 'stares' | 'time' | null = null;
  readonly history: LiftJudge[] = [];
  readonly limit: number;
  private lock = 0;
  private readonly widen: number;
  private readonly riseMul: number;

  constructor(difficulty: Difficulty = 'normal') {
    const easy = difficulty === 'story';
    this.widen = easy ? LIFT.storyWiden : 0;
    this.riseMul = easy ? LIFT.storyRise : 1;
    this.limit = LIFT.time[difficulty];
  }

  /** 지금 단의 초록 칸 */
  get green(): [number, number] {
    const [a, b] = LIFT.green[Math.min(this.step, LIFT.steps - 1)];
    return [a - this.widen, b + this.widen];
  }

  /** 지금 단에서 힘이 차오르는 빠르기(초당) */
  get rise(): number {
    return LIFT.rise[Math.min(this.step, LIFT.steps - 1)] * this.riseMul;
  }

  get done(): boolean {
    return this.failed !== null || this.step >= LIFT.steps;
  }

  get finished(): boolean {
    return this.failed === null && this.step >= LIFT.steps;
  }

  /** 다시 잡을 수 있나 */
  get ready(): boolean {
    return this.lock <= 0 && !this.done;
  }

  get left(): number {
    return Math.max(0, this.limit - this.time);
  }

  /** 누르기 시작(다시 잡을 수 있을 때만) */
  press(): boolean {
    if (!this.ready || this.holding) return false;
    this.holding = true;
    this.power = 0;
    return true;
  }

  /** 시간이 흐른다. 끝까지 차오르면 손을 놓은 것으로 친다(너무 세게) */
  advance(dt: number): LiftJudge | null {
    if (this.done) return null;
    this.time += dt;
    this.lock = Math.max(0, this.lock - dt);
    let judge: LiftJudge | null = null;
    if (this.holding) {
      this.power = Math.min(1, this.power + this.rise * dt);
      if (this.power >= 1) judge = this.release();
    }
    if (!this.done && this.time >= this.limit) {
      this.failed = 'time';
      this.holding = false;
    }
    return judge;
  }

  release(): LiftJudge | null {
    if (!this.holding || this.done) return null;
    this.holding = false;
    const at = this.power;
    const [g0, g1] = this.green;
    const kind: LiftKind = at < g0 ? 'weak' : at <= g1 ? 'lift' : 'strong';
    const judge: LiftJudge = { kind, at, step: this.step };
    this.history.push(judge);
    if (kind === 'lift') this.step += 1;
    if (kind === 'strong') {
      this.stares += 1;
      if (this.stares >= LIFT.stares) this.failed = 'stares';
    }
    this.lock = kind === 'lift' ? LIFT.lock : LIFT.lockBad;
    this.power = 0;
    return judge;
  }

  /** 0 못 들었다 · 1 들었지만 눈길을 끌었다 · 2 아무도 모르게 */
  get result(): 0 | 1 | 2 {
    if (!this.finished) return 0;
    return this.stares === 0 ? 2 : 1;
  }
}
