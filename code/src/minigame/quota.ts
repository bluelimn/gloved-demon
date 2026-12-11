/**
 * MG01 「할당량」(설계서 6.9): 움직이는 눈금이 초록 칸에 왔을 때 탭해 도랑을 판다.
 * 장갑을 낀 손은 힘이 세서, 잘 팔수록 눈금이 빨라진다. 오른쪽 끝(너무 세게)에서 퍼면 흙이 날아가 판 자리가 도로 무너진다(원작 1장 「삽이 너무 가벼웠다」).
 * 물이 차오르기 전에(제한 시간) 열 삽을 채우지 못하면 실패 — 처음부터. 헛삽질 · 너무 세게는 삽을 다시 드는 데 오래 걸린다(마구 두드리기 방지).
 */
import type { Difficulty } from '../battle/types';

export type QuotaKind = 'perfect' | 'good' | 'miss' | 'over';

export interface QuotaJudge {
  kind: QuotaKind;
  points: number;
  at: number;
}

export const QUOTA = {
  digs: 10,
  /** 초록 칸 */
  green: [0.46, 0.6] as const,
  /** 초록 칸 양옆 노란 칸 너비 */
  margin: 0.09,
  /** 이 위쪽은 「너무 세게」 */
  over: 0.9,
  /** 한 번 쓸고 지나가는 데 드는 횟수(초당) */
  speed: 0.55,
  speedStory: 0.42,
  speedUp: 0.08,
  maxSpeed: 1.35,
  /** 물이 저장고 길을 덮기까지(초) */
  time: { story: 38, normal: 24, hard: 20 } as Record<Difficulty, number>,
  /** 삽을 다시 들 때까지(초): 잘 팠을 때 · 헛삽질이나 너무 세게 */
  lock: 0.45,
  lockBad: 0.9,
  /** 결과 기준(잘 판 삽의 점수 합) */
  best: 15,
  fair: 8,
} as const;

/** 0 → 1 → 0 으로 오가는 눈금 */
export function needleAt(phase: number): number {
  const p = ((phase % 2) + 2) % 2;
  return p < 1 ? p : 2 - p;
}

export function judgeAt(x: number, greenWiden = 0): QuotaJudge {
  const g0 = QUOTA.green[0] - greenWiden;
  const g1 = QUOTA.green[1] + greenWiden;
  if (x >= g0 && x <= g1) return { kind: 'perfect', points: 2, at: x };
  if (x >= QUOTA.over) return { kind: 'over', points: 0, at: x };
  if (x >= g0 - QUOTA.margin && x <= g1 + QUOTA.margin) return { kind: 'good', points: 1, at: x };
  return { kind: 'miss', points: 0, at: x };
}

export class QuotaGame {
  phase = 0;
  speed: number;
  score = 0;
  /** 채운 삽(잘 판 삽 +1, 너무 세게 −1) */
  dug = 0;
  /** 지난 시간(초) */
  time = 0;
  failed = false;
  readonly history: QuotaJudge[] = [];
  readonly limit: number;
  private lock = 0;
  private readonly widen: number;

  constructor(difficulty: Difficulty = 'normal') {
    const easy = difficulty === 'story';
    this.speed = easy ? QUOTA.speedStory : QUOTA.speed;
    this.widen = easy ? 0.03 : 0;
    this.limit = QUOTA.time[difficulty];
  }

  get pos(): number {
    return needleAt(this.phase);
  }

  get done(): boolean {
    return this.failed || this.dug >= QUOTA.digs;
  }

  get finished(): boolean {
    return !this.failed && this.dug >= QUOTA.digs;
  }

  /** 삽을 다시 들 수 있나 */
  get ready(): boolean {
    return this.lock <= 0;
  }

  /** 남은 시간(초) */
  get left(): number {
    return Math.max(0, this.limit - this.time);
  }

  advance(dt: number): void {
    if (this.done) return;
    this.phase += dt * this.speed;
    this.lock = Math.max(0, this.lock - dt);
    this.time += dt;
    if (this.time >= this.limit) this.failed = true;
  }

  tap(): QuotaJudge | null {
    if (this.done || !this.ready) return null;
    const j = judgeAt(this.pos, this.widen);
    this.history.push(j);
    this.score += j.points;
    if (j.kind === 'perfect' || j.kind === 'good') this.dug += 1;
    if (j.kind === 'over') this.dug = Math.max(0, this.dug - 1);
    if (j.kind === 'perfect') this.speed = Math.min(QUOTA.maxSpeed, this.speed + QUOTA.speedUp);
    this.lock = j.points > 0 ? QUOTA.lock : QUOTA.lockBad;
    return j;
  }

  /** 0 흙이 사방으로 · 1 그럭저럭 · 2 깔끔하게 */
  get result(): 0 | 1 | 2 {
    return this.score >= QUOTA.best ? 2 : this.score >= QUOTA.fair ? 1 : 0;
  }
}
