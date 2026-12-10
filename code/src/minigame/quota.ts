/**
 * MG01 「할당량」(설계서 6.9): 움직이는 눈금이 초록 칸에 왔을 때 탭해 도랑을 판다.
 * 장갑을 낀 손은 힘이 세서, 잘 팔수록 눈금이 빨라진다. 오른쪽 끝(너무 세게)에서 퍼면 흙이 날아간다(원작 1장 「삽이 너무 가벼웠다」).
 */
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
  /** 결과 기준(10번 × 최대 2점 = 20점) */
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
  readonly history: QuotaJudge[] = [];
  private readonly widen: number;

  constructor(easy = false) {
    this.speed = easy ? QUOTA.speedStory : QUOTA.speed;
    this.widen = easy ? 0.03 : 0;
  }

  get pos(): number {
    return needleAt(this.phase);
  }

  get done(): boolean {
    return this.history.length >= QUOTA.digs;
  }

  advance(dt: number): void {
    if (!this.done) this.phase += dt * this.speed;
  }

  tap(): QuotaJudge | null {
    if (this.done) return null;
    const j = judgeAt(this.pos, this.widen);
    this.history.push(j);
    this.score += j.points;
    if (j.kind === 'perfect') this.speed = Math.min(QUOTA.maxSpeed, this.speed + QUOTA.speedUp);
    return j;
  }

  /** 0 흙이 사방으로 · 1 그럭저럭 · 2 깔끔하게 */
  get result(): 0 | 1 | 2 {
    return this.score >= QUOTA.best ? 2 : this.score >= QUOTA.fair ? 1 : 0;
  }
}
