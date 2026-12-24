/**
 * MG08 「장부 읽기」: 장부 열 줄에서 틀린 세 줄을 짚는다.
 *  - 차일 38장: 젖은 지시서 뒤에 붙은 레브넨 상회의 짐 장부. 「농기구」라 적힌 짐 셋이 봉인 상자(회색 돌)만큼 무겁다.
 *  - 용사 5장: 성역 서기실의 증표 장부(게르트 파티). 뿔 · 송곳니를 두 번 센 줄과 원정 날짜에 맞지 않는 줄.
 * 장부 맨 위의 셈법(무게 · 증표)과 칸을 맞춰 본다. 번진 칸은 길게 눌러 문질러야 읽힌다(시간이 든다).
 * 맞는 줄을 세 번 짚으면 실패(차일: 젖은 종이가 찢어진다 · 루카: 서기가 장부를 거둔다) — 처음부터. 시간이 다 되면 그때까지 짚은 만큼.
 * 결과: 0 다 읽지 못했다(0줄) · 1 한두 줄 · 2 세 줄 모두. 대본은 대사 한두 줄만 바꾼다.
 */
import type { Difficulty } from '../battle/types';

export interface LedgerLine {
  cells: string[];
  /** 번진 칸(열 번호) */
  blur: number[];
  /** 틀린 줄이면 그 까닭 */
  wrong?: string;
}

export interface LedgerBook {
  title: string;
  /** 장부 맨 위의 셈법 */
  legend: string;
  columns: string[];
  /** 열 너비(비율, 합 1) */
  widths: number[];
  lines: LedgerLine[];
  /** 맞는 줄을 너무 많이 짚었을 때 */
  caught: [string, string];
}

export const LEDGER_BOOKS: Record<'revnen' | 'clerk', LedgerBook> = {
  revnen: {
    title: '레브넨 상회 · 짐 장부(젖음)',
    legend: '무게 셈: 농기구 한 짐 2 · 소금 한 자루 1 · 천 한 필 1 · 봉인 한 상자 5',
    columns: ['날짜', '물건', '수', '무게', '가는 곳'],
    widths: [0.16, 0.18, 0.16, 0.14, 0.36],
    lines: [
      { cells: ['3월 2일', '소금', '6자루', '6', '벨류엔 장터'], blur: [] },
      { cells: ['3월 3일', '봉인', '2상자', '10', '자플랜 전선'], blur: [2] },
      { cells: ['3월 5일', '농기구', '3짐', '15', '자플랜 전선'], blur: [3], wrong: '농기구 세 짐이면 무게 6 — 15는 봉인 상자 셋의 무게' },
      { cells: ['3월 6일', '천', '4필', '4', '리벤 아래 마을'], blur: [] },
      { cells: ['3월 8일', '농기구', '2짐', '4', '리벤 아래 마을'], blur: [3] },
      { cells: ['3월 9일', '봉인', '1상자', '5', '동쪽 변방'], blur: [] },
      { cells: ['3월 11일', '농기구', '4짐', '20', '7번'], blur: [2], wrong: '농기구 네 짐이면 무게 8 — 20은 봉인 넷의 무게' },
      { cells: ['3월 12일', '소금', '3자루', '3', '동쪽 변방'], blur: [2] },
      { cells: ['3월 14일', '농기구', '2짐', '10', '자플랜 전선'], blur: [3], wrong: '농기구 두 짐이면 무게 4 — 10은 봉인 둘의 무게' },
      { cells: ['3월 15일', '천', '2필', '2', '벨류엔 장터'], blur: [1] },
    ],
    caught: ['젖은 종이가 찢어졌다', '너무 여러 번 문지르고 짚었다. 다시, 처음부터 조심스레 펼친다.'],
  },
  clerk: {
    title: '성역 서기실 · 증표 장부 — 게르트 파티',
    legend: '증표 셈: 뿔은 한 쌍이 마족 하나 · 송곳니는 한 쌍이 오크 하나 · 첫 원정 3월 2일 ~ 6일',
    columns: ['날짜', '이름', '증표', '셈', '곳'],
    widths: [0.15, 0.17, 0.22, 0.16, 0.3],
    lines: [
      { cells: ['3월 2일', '게르트', '뿔 2개', '마족 1', '퇴각로'], blur: [] },
      { cells: ['3월 3일', '레온', '송곳니 4개', '오크 2', '숲 어귀'], blur: [2] },
      { cells: ['3월 3일', '프리츠', '뿔 4개', '마족 4', '퇴각로'], blur: [3], wrong: '뿔 넷이면 마족 둘 — 하나를 두 번 셌다' },
      { cells: ['3월 4일', '오토', '뿔 2개', '마족 1', '고개 아래'], blur: [] },
      { cells: ['3월 5일', '게르트', '송곳니 2개', '오크 1', '숲 어귀'], blur: [3] },
      { cells: ['3월 9일', '레온', '뿔 2개', '마족 1', '퇴각로'], blur: [0], wrong: '첫 원정은 3월 6일에 끝났다 — 날짜가 맞지 않는다' },
      { cells: ['3월 5일', '오델', '뿔 2개', '마족 1', '고개 아래'], blur: [] },
      { cells: ['3월 6일', '오토', '송곳니 6개', '오크 6', '숲 어귀'], blur: [2], wrong: '송곳니 여섯이면 오크 셋 — 둘씩 두 번 셌다' },
      { cells: ['3월 6일', '프리츠', '송곳니 2개', '오크 1', '숲 어귀'], blur: [0] },
      { cells: ['3월 6일', '헤스', '뿔 2개', '마족 1', '퇴각로'], blur: [] },
    ],
    caught: ['서기가 장부를 거두었다', '「장부에 함부로 손대지 마세요.」 마렌이 장부를 덮었다가, 한숨을 쉬고 다시 펼쳤다.'],
  },
};

export const LEDGER = {
  /** 번진 칸을 문지르는 데 드는 시간(초) */
  rub: { story: 0.45, normal: 0.7, hard: 0.9 } as Record<Difficulty, number>,
  time: { story: 90, normal: 60, hard: 45 } as Record<Difficulty, number>,
  /** 이만큼 맞는 줄을 짚으면 실패 */
  mistakes: 3,
} as const;

export type MarkResult = 'found' | 'mistake' | null;

export class LedgerGame {
  readonly book: LedgerBook;
  /** 문질러 읽은 칸: 「줄:열」 */
  readonly revealed = new Set<string>();
  readonly found = new Set<number>();
  mistakes = 0;
  time = 0;
  rubbing: { line: number; col: number; t: number } | null = null;
  readonly limit: number;
  readonly rubTime: number;

  constructor(book: 'revnen' | 'clerk', difficulty: Difficulty = 'normal') {
    this.book = LEDGER_BOOKS[book];
    this.limit = LEDGER.time[difficulty];
    this.rubTime = LEDGER.rub[difficulty];
  }

  get wrongCount(): number {
    return this.book.lines.filter((l) => l.wrong).length;
  }

  get caught(): boolean {
    return this.mistakes >= LEDGER.mistakes;
  }

  get done(): boolean {
    return this.caught || this.time >= this.limit || this.found.size >= this.wrongCount;
  }

  get left(): number {
    return Math.max(0, this.limit - this.time);
  }

  /** 그 칸이 지금 번져 있나 */
  blurred(line: number, col: number): boolean {
    return this.book.lines[line]?.blur.includes(col) === true && !this.revealed.has(`${line}:${col}`);
  }

  /** 번진 칸을 문지르기 시작 */
  startRub(line: number, col: number): boolean {
    if (this.done || !this.blurred(line, col)) return false;
    this.rubbing = { line, col, t: 0 };
    return true;
  }

  stopRub(): void {
    this.rubbing = null;
  }

  /** 시간이 흐른다. 문지르기가 끝나면 그 칸을 돌려준다 */
  advance(dt: number): { line: number; col: number } | null {
    if (this.done) return null;
    this.time = Math.min(this.limit, this.time + dt);
    const r = this.rubbing;
    if (!r) return null;
    r.t += dt;
    if (r.t < this.rubTime) return null;
    this.revealed.add(`${r.line}:${r.col}`);
    this.rubbing = null;
    return { line: r.line, col: r.col };
  }

  /** 줄을 짚는다 */
  mark(line: number): MarkResult {
    const l = this.book.lines[line];
    if (this.done || !l || this.found.has(line)) return null;
    if (l.wrong) {
      this.found.add(line);
      return 'found';
    }
    this.mistakes += 1;
    return 'mistake';
  }

  /** 0 다 읽지 못했다 · 1 한두 줄을 짚었다 · 2 세 줄을 모두 짚었다 */
  get result(): 0 | 1 | 2 {
    const n = this.found.size;
    return n >= this.wrongCount ? 2 : n > 0 ? 1 : 0;
  }
}
