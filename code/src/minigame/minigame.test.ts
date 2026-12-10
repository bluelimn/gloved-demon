import { describe, expect, it } from 'vitest';
import { BELL, BellGame, type Lane } from './bell';
import { needleAt, QUOTA, QuotaGame } from './quota';

describe('MG01 할당량', () => {
  it('초록 칸에서만 파면 「깔끔하게」, 너무 세게만 퍼면 「흙이 사방으로」', () => {
    const good = new QuotaGame();
    while (!good.done) {
      // 눈금이 초록 칸 한가운데에 오는 순간까지 기다렸다 탭한다
      let guard = 0;
      while (Math.abs(good.pos - 0.53) > 0.01 && guard++ < 10000) good.advance(0.002);
      good.tap();
    }
    expect(good.result).toBe(2);
    expect(good.speed).toBeGreaterThan(QUOTA.speed);

    const strong = new QuotaGame();
    while (!strong.done) {
      let guard = 0;
      while (strong.pos < 0.95 && guard++ < 10000) strong.advance(0.002);
      expect(strong.tap()?.kind).toBe('over');
    }
    expect(strong.result).toBe(0);
  });

  it('눈금은 0과 1 사이를 오간다', () => {
    expect(needleAt(0)).toBe(0);
    expect(needleAt(0.5)).toBeCloseTo(0.5);
    expect(needleAt(1.5)).toBeCloseTo(0.5);
    expect(needleAt(2)).toBe(0);
  });
});

describe('MG03 두 번째 종', () => {
  /** 앞을 내다보고 기둥을 피하며 사람 쪽으로 가는 달리기 */
  function play(g: BellGame, pick: (lanes: Lane[]) => Lane): void {
    while (!g.done) {
      const ahead = g.events.filter((e) => e.at > g.dist && e.at <= g.dist + 20);
      const danger = new Set(ahead.filter((e) => e.kind === 'pillar' && e.at <= g.dist + 6).map((e) => e.lane));
      const people = ahead.filter((e) => e.kind === 'person').map((e) => e.lane);
      let want: Lane = g.lane;
      if (people.length) want = pick(people);
      if (danger.has(want)) want = ([0, 1, 2] as Lane[]).find((l) => !danger.has(l)) ?? want;
      if (want < g.lane) g.move(-1);
      else if (want > g.lane) g.move(1);
      g.advance(0.05);
    }
  }

  it('기둥을 피하며 갈림길마다 한 명씩 구하면 「여럿을 구함」', () => {
    const g = new BellGame();
    play(g, (lanes) => lanes[0]);
    expect(g.saved.length).toBeGreaterThanOrEqual(BELL.best);
    expect(g.hits).toBe(0);
    expect(g.result).toBe(2);
  });

  it('가만히 가운데만 달리면 기둥에 부딪히고 거의 못 구한다', () => {
    const g = new BellGame();
    while (!g.done) g.advance(0.05);
    expect(g.hits).toBeGreaterThan(0);
    expect(g.result).toBeLessThan(2);
  });
});
