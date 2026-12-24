/**
 * MG07 「이름 부르기」(81장 피란 행렬, 원작 「부르면 돌아보는 이름이, 아직 저마다에게 남아 있었다」).
 *  - 듣기: 여덟이 차례로 제 이름을 말한다(탭하면 다음 사람). 다 들으면 잠깐 모두의 이름이 보인다(「어려움」은 없음).
 *  - 부르기: 자리가 섞인다. 이름이 하나씩 불리고, 그 이름의 주인을 짚는다. 틀리면 그 사람이 고개를 돌린다.
 * 실패는 없다. 같은 이름에서 여러 번 틀리면 주인이 먼저 손을 든다(막히지 않게). 원작은 이름을 주지 않아, 이름은 게임 오리지널.
 */
import type { Difficulty } from '../battle/types';

export type Kin = 'demon' | 'orc' | 'elf' | 'dwarf' | 'hobbit' | 'scaled';

export interface Refugee {
  id: string;
  name: string;
  /** 카드에 늘 보이는 생김새(원작 말씨) */
  trait: string;
  kin: Kin;
}

/** 앞의 셋은 원작이 꼽은 얼굴(뿔 부러진 노인 · 젖먹이를 업은 어린 어미 · 한쪽 팔을 잃은 오크) — 가장 좋게 끝내면 이름 수첩에 새겨진다 */
export const REFUGEES: Refugee[] = [
  { id: 'osk', name: '오스크', trait: '뿔 끝이 부러진 노인', kin: 'demon' },
  { id: 'nera', name: '네라', trait: '젖먹이를 업은 어린 어미', kin: 'demon' },
  { id: 'gurt', name: '구르트', trait: '한쪽 팔을 잃은 오크', kin: 'orc' },
  { id: 'siel', name: '시엘', trait: '빈 화살통을 멘 엘프', kin: 'elf' },
  { id: 'molly', name: '몰리', trait: '국솥을 진 호빗 할머니', kin: 'hobbit' },
  { id: 'piko', name: '피코', trait: '신발 한 짝만 신은 아이', kin: 'demon' },
  { id: 'sas', name: '사스', trait: '이마에 비늘이 돋은 낯선 이', kin: 'scaled' },
  { id: 'torm', name: '토름', trait: '눈을 붕대로 감은 드워프', kin: 'dwarf' },
];

export const NAMES_GAME = {
  /** 한 사람이 이름을 말하는 시간(초) */
  listen: { story: 3.4, normal: 2.6, hard: 2.0 } as Record<Difficulty, number>,
  /** 다 들은 뒤 모두의 이름을 한꺼번에 보는 시간(초) */
  review: { story: 6, normal: 4, hard: 0 } as Record<Difficulty, number>,
  /** 이만큼은 들어야 탭으로 넘길 수 있다(초) */
  minListen: 0.8,
  /** 같은 이름에서 이만큼 틀리면 주인이 손을 든다 */
  hintAfter: { story: 1, normal: 2, hard: 2 } as Record<Difficulty, number>,
  /** 결과: 틀린 횟수가 이 이하면 「모두 제 이름으로」 · 「몇 이름이 엇갈렸다」 */
  best: 0,
  fair: 3,
} as const;

export type NamesPhase = 'listen' | 'review' | 'call' | 'done';

export class NamesGame {
  phase: NamesPhase = 'listen';
  /** 칸(0~7, 윗줄 왼쪽부터) → 사람 ID */
  seats: string[];
  /** 듣기에서 지금 말하는 칸 */
  speaking = 0;
  /** 부르는 순서(사람 ID) */
  readonly calls: string[];
  callAt = 0;
  wrong = 0;
  /** 지금 이름에서 틀린 횟수 */
  wrongHere = 0;
  readonly found = new Set<string>();
  private clock = 0;
  private readonly listenTime: number;
  private readonly reviewTime: number;
  private readonly hintAt: number;

  constructor(
    difficulty: Difficulty = 'normal',
    private readonly rand: () => number = Math.random,
  ) {
    this.listenTime = NAMES_GAME.listen[difficulty];
    this.reviewTime = NAMES_GAME.review[difficulty];
    this.hintAt = NAMES_GAME.hintAfter[difficulty];
    this.seats = this.shuffled(REFUGEES.map((r) => r.id));
    this.calls = this.shuffled(REFUGEES.map((r) => r.id));
  }

  private shuffled<T>(list: T[]): T[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  /** 지금 불리는 사람 */
  get calling(): Refugee | null {
    return this.phase === 'call' ? (REFUGEES.find((r) => r.id === this.calls[this.callAt]) ?? null) : null;
  }

  /** 지금 이름의 주인이 손을 들었나(그 칸) */
  get hint(): number | null {
    const who = this.calling;
    return who && this.wrongHere >= this.hintAt ? this.seats.indexOf(who.id) : null;
  }

  /** 시간이 흐른다. 듣기 → (모두 보기) → 부르기로 넘어가면 그 단계를 돌려준다 */
  advance(dt: number): NamesPhase | 'next' | null {
    if (this.phase !== 'listen' && this.phase !== 'review') return null;
    this.clock += dt;
    if (this.phase === 'listen' && this.clock >= this.listenTime) return this.next();
    if (this.phase === 'review' && this.clock >= this.reviewTime) return this.startCall();
    return null;
  }

  /** 탭: 듣기에서는 다음 사람(조금은 들어야 한다), 모두 보기에서는 바로 부르기로 */
  skip(): NamesPhase | 'next' | null {
    if (this.phase === 'listen' && this.clock >= NAMES_GAME.minListen) return this.next();
    if (this.phase === 'review' && this.clock >= NAMES_GAME.minListen) return this.startCall();
    return null;
  }

  private next(): NamesPhase | 'next' {
    this.clock = 0;
    if (this.speaking < this.seats.length - 1) {
      this.speaking += 1;
      return 'next';
    }
    if (this.reviewTime > 0) {
      this.phase = 'review';
      return 'review';
    }
    return this.startCall();
  }

  /** 자리를 섞는다: 아무도 제자리에 남지 않게(오래 안 되면 한 칸씩 민다) */
  private startCall(): NamesPhase {
    const before = [...this.seats];
    for (let tries = 0; ; tries++) {
      this.seats = tries < 40 ? this.shuffled(before) : [...before.slice(1), before[0]];
      if (this.seats.every((id, i) => before[i] !== id)) break;
    }
    this.phase = 'call';
    this.clock = 0;
    return 'call';
  }

  /** 칸을 짚는다 */
  pick(seat: number): 'right' | 'wrong' | null {
    const who = this.calling;
    const id = this.seats[seat];
    if (!who || id === undefined || this.found.has(id)) return null;
    if (id !== who.id) {
      this.wrong += 1;
      this.wrongHere += 1;
      return 'wrong';
    }
    this.found.add(id);
    this.wrongHere = 0;
    this.callAt += 1;
    if (this.callAt >= this.calls.length) this.phase = 'done';
    return 'right';
  }

  /** 0 얼굴만 남았다 · 1 몇 이름이 엇갈렸다 · 2 모두 제 이름으로 */
  get result(): 0 | 1 | 2 {
    return this.wrong <= NAMES_GAME.best ? 2 : this.wrong <= NAMES_GAME.fair ? 1 : 0;
  }
}
