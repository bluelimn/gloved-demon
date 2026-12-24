/**
 * MG06 「수레 맞추기」(66장 물웅덩이, 여정 J66 에서 무리마다 받은 조각): 부서진 수레 넷의 조각으로 빈 수레 한 대를 맞춘다.
 *  - 무리마다 한 종류: 브란트(노인) 바퀴 · 오크 가족 축 · 엘프 짐칸 · 드워프 이음쇠. 성한 것과 금 간 것은 겉으로 똑같다.
 *  - 길게 누르면 장갑으로 두드려 본다(시간이 든다) — 성한지 금 갔는지 드러난다. 여정에서 이름을 물은 무리의 조각은 처음부터 안다.
 *  - 짧게 누르면 그 조각을 빈 자리에 놓고, 이음매를 여민다: 움직이는 눈금이 초록 칸일 때 탭. 덜 차면 헐거워 다시, 너무 세면 조각에 금이 간다.
 *  - 놓은 조각은 길게 눌러 빼낼 수 있다(버린다). 제한 시간 안에 여섯 자리를 다 여미지 못하면 실패 — 처음부터.
 * 결과는 다 맞춘 수레에 든 금 간 조각 수: 없으면 2, 하나면 1, 둘 이상이면 0.
 */
import type { Difficulty } from '../battle/types';

export type PartKind = 'wheel' | 'axle' | 'bed' | 'fitting';

export interface PileDef {
  kind: PartKind;
  /** 그 조각을 내준 무리 */
  giver: string;
  part: string;
  /** 여정에서 이름을 물었는지(MINIGAMES.MG06 ins: ask 의 비트) */
  bit: number;
  count: number;
  cracked: number;
  /** 수레에 드는 수 */
  need: number;
}

export const PILES: PileDef[] = [
  { kind: 'wheel', giver: '브란트의 수레', part: '바퀴', bit: 1, count: 5, cracked: 2, need: 2 },
  { kind: 'axle', giver: '오크 가족의 수레', part: '축', bit: 2, count: 3, cracked: 1, need: 1 },
  { kind: 'bed', giver: '엘프의 수레', part: '짐칸', bit: 4, count: 3, cracked: 1, need: 1 },
  { kind: 'fitting', giver: '드워프의 수레', part: '이음쇠', bit: 8, count: 5, cracked: 2, need: 2 },
];

export const CART = {
  /** 이음매 눈금: 초록 칸 · 이 위는 너무 세게 · 한 번 오가는 빠르기(초당) */
  green: [0.42, 0.62] as const,
  over: 0.88,
  speed: 0.8,
  /** 「이야기」: 초록 칸을 양쪽으로 넓힌다 */
  storyWiden: 0.05,
  /** 두드려 보는 데 드는 시간(초) */
  inspect: { story: 0.7, normal: 1.0, hard: 1.2 } as Record<Difficulty, number>,
  time: { story: 100, normal: 75, hard: 55 } as Record<Difficulty, number>,
  /** 헐겁게 여민 뒤 다시 탭할 때까지(초) */
  lock: 0.5,
} as const;

export interface Piece {
  id: number;
  kind: PartKind;
  cracked: boolean;
  /** 성한지 아는가(두드려 봤거나, 이름을 물은 무리가 일러 줬거나, 여미다 금이 갔거나) */
  known: boolean;
  where: 'pile' | 'slot' | 'gone';
}

export interface Slot {
  kind: PartKind;
  piece: number | null;
  fastened: boolean;
}

export type SeamKind = 'fast' | 'loose' | 'over';

export class CartGame {
  readonly pieces: Piece[] = [];
  readonly slots: Slot[];
  /** 지금 여미는 자리 */
  seam: number | null = null;
  /** 이음매 눈금(0 → 1 → 0) */
  phase = 0;
  /** 두드려 보는 중: 조각과 지난 시간 */
  tapping: { id: number; t: number } | null = null;
  time = 0;
  failed = false;
  readonly limit: number;
  readonly inspectTime: number;
  readonly seams: SeamKind[] = [];
  private lock = 0;
  private readonly widen: number;

  constructor(difficulty: Difficulty = 'normal', ask = 0, rand: () => number = Math.random) {
    this.limit = CART.time[difficulty];
    this.inspectTime = CART.inspect[difficulty];
    this.widen = difficulty === 'story' ? CART.storyWiden : 0;
    for (const p of PILES) {
      const cracks = Array.from({ length: p.count }, (_, i) => i < p.cracked);
      for (let i = cracks.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [cracks[i], cracks[j]] = [cracks[j], cracks[i]];
      }
      for (const cracked of cracks) this.pieces.push({ id: this.pieces.length, kind: p.kind, cracked, known: (ask & p.bit) !== 0, where: 'pile' });
    }
    this.slots = PILES.flatMap((p) => Array.from({ length: p.need }, (): Slot => ({ kind: p.kind, piece: null, fastened: false })));
  }

  get green(): [number, number] {
    return [CART.green[0] - this.widen, CART.green[1] + this.widen];
  }

  /** 이음매 눈금의 자리(0~1) */
  get needle(): number {
    const p = ((this.phase % 2) + 2) % 2;
    return p < 1 ? p : 2 - p;
  }

  get finished(): boolean {
    return !this.failed && this.slots.every((s) => s.fastened);
  }

  get done(): boolean {
    return this.failed || this.finished;
  }

  get left(): number {
    return Math.max(0, this.limit - this.time);
  }

  /** 다 맞춘 수레에 든 금 간 조각 */
  get crackedIn(): number {
    return this.slots.filter((s) => s.piece !== null && this.pieces[s.piece].cracked).length;
  }

  /** 시간이 흐른다. 두드려 보기가 끝나면 그 조각을 돌려준다 */
  advance(dt: number): Piece | null {
    if (this.done) return null;
    this.time += dt;
    this.lock = Math.max(0, this.lock - dt);
    if (this.seam !== null) this.phase += dt * CART.speed;
    let known: Piece | null = null;
    if (this.tapping) {
      this.tapping.t += dt;
      if (this.tapping.t >= this.inspectTime) {
        known = this.pieces[this.tapping.id];
        known.known = true;
        this.tapping = null;
      }
    }
    if (this.time >= this.limit) {
      this.failed = true;
      this.tapping = null;
    }
    return known;
  }

  /** 길게 누르기 시작: 더미의 조각을 두드려 본다(여미는 중에는 안 된다) */
  startTap(id: number): boolean {
    const p = this.pieces[id];
    if (this.done || this.seam !== null || !p || p.where !== 'pile' || p.known) return false;
    this.tapping = { id, t: 0 };
    return true;
  }

  stopTap(): void {
    this.tapping = null;
  }

  /** 그 종류의 빈 자리 */
  freeSlot(kind: PartKind): number {
    return this.slots.findIndex((s) => s.kind === kind && s.piece === null);
  }

  /** 조각을 빈 자리에 놓고 여미기 시작한다. 놓은 자리를 돌려준다 */
  place(id: number): number | null {
    const p = this.pieces[id];
    if (this.done || this.seam !== null || !p || p.where !== 'pile') return null;
    const slot = this.freeSlot(p.kind);
    if (slot < 0) return null;
    this.tapping = null;
    p.where = 'slot';
    this.slots[slot].piece = id;
    this.seam = slot;
    this.phase = 0;
    return slot;
  }

  /** 이음매를 여민다(탭) */
  fasten(): SeamKind | null {
    if (this.done || this.seam === null || this.lock > 0) return null;
    const x = this.needle;
    const [g0, g1] = this.green;
    const kind: SeamKind = x >= CART.over ? 'over' : x >= g0 && x <= g1 ? 'fast' : 'loose';
    this.seams.push(kind);
    if (kind === 'loose') {
      this.lock = CART.lock;
      return kind;
    }
    const slot = this.slots[this.seam];
    slot.fastened = true;
    if (kind === 'over') {
      const p = this.pieces[slot.piece!];
      p.cracked = true;
      p.known = true;
    }
    this.seam = null;
    return kind;
  }

  /** 놓은 조각을 빼내 버린다(여미는 중에는 그 자리만) */
  remove(slotIndex: number): boolean {
    const slot = this.slots[slotIndex];
    if (this.done || !slot || slot.piece === null || (this.seam !== null && this.seam !== slotIndex)) return false;
    this.pieces[slot.piece].where = 'gone';
    slot.piece = null;
    slot.fastened = false;
    if (this.seam === slotIndex) this.seam = null;
    return true;
  }

  /** 0 몇 걸음 만에 삐걱 · 1 금 하나를 안고 굴렀다 · 2 덜컹 소리 하나 없이 */
  get result(): 0 | 1 | 2 {
    if (!this.finished) return 0;
    const n = this.crackedIn;
    return n === 0 ? 2 : n === 1 ? 1 : 0;
  }
}
