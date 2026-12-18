import { describe, expect, it } from 'vitest';
import { BELL, BellGame, TRAPPED_IDS, type BellEvent, type Lane } from './bell';
import { ADVISORS, ASPECTS, CAMP_LAYOUTS, CampGame, HEEDED_VALUES, scoreOf, type Aspect } from './camp';
import { needleAt, QUOTA, QuotaGame } from './quota';
import { LIFT, LiftGame } from './lift';

describe('MG05 바퀴 들기', () => {
  /** 다시 잡을 수 있을 때까지 기다렸다가, 힘 막대가 x 가 될 때까지 누르고 있다가 뗀다 */
  const liftAt = (g: LiftGame, x: number) => {
    g.advance(LIFT.lockBad);
    expect(g.press()).toBe(true);
    g.advance(x / g.rise);
    return g.release();
  };
  const mid = (g: LiftGame) => (g.green[0] + g.green[1]) / 2;

  it('초록 칸에서 떼면 한 단씩 오르고, 눈길 없이 세 단이면 「아무도 모르게」', () => {
    const g = new LiftGame('normal');
    for (let i = 0; i < LIFT.steps; i++) expect(liftAt(g, mid(g))?.kind).toBe('lift');
    expect(g.finished).toBe(true);
    expect(g.result).toBe(2);
  });

  it('덜 차면 헛힘(눈길 없음), 넘기거나 끝까지 차면 눈길 +1 · 그 단은 그대로. 눈길이 다 차면 실패', () => {
    const g = new LiftGame('normal');
    expect(liftAt(g, g.green[0] - 0.1)?.kind).toBe('weak');
    expect(liftAt(g, g.green[1] + 0.05)?.kind).toBe('strong');
    expect([g.step, g.stares]).toEqual([0, 1]);
    g.advance(LIFT.lockBad);
    g.press();
    // 손을 떼지 않으면 끝까지 차서 저절로 「너무 세게」
    expect(g.advance(3)?.kind).toBe('strong');
    expect(liftAt(g, 0.99)?.kind).toBe('strong');
    expect(g.failed).toBe('stares');
    expect(g.result).toBe(0);
  });

  it('눈길을 끌고도 다 들면 「들었지만 눈길을 끌었다」, 시간이 다 되면 실패, 「이야기」는 같은 힘으로도 들린다', () => {
    const g = new LiftGame('normal');
    liftAt(g, 0.99);
    for (let i = 0; i < LIFT.steps; i++) liftAt(g, mid(g));
    expect(g.result).toBe(1);

    const slow = new LiftGame('normal');
    slow.advance(slow.limit);
    expect(slow.failed).toBe('time');
    expect(slow.result).toBe(0);

    const x = LIFT.green[0][0] - 0.02;
    expect(liftAt(new LiftGame('normal'), x)?.kind).toBe('weak');
    expect(liftAt(new LiftGame('story'), x)?.kind).toBe('lift');
  });
});

describe('MG04 야영지 고르기', () => {
  const PAIRS: Aspect[][] = ASPECTS.flatMap((a, i) => ASPECTS.slice(i + 1).map((b) => [a, b]));
  /** 아는 것만으로 고르는 사람: 드러난 × 가 없는 자리 중 분명한 ○ 가 가장 많은 곳(같으면 앞의 것) */
  const smartPick = (g: CampGame) => {
    const known = (i: number) => ASPECTS.filter((a) => g.shown(i, a) === 'good').length;
    const alive = g.spots.map((_, i) => i).filter((i) => ASPECTS.every((a) => g.shown(i, a) !== 'bad'));
    const best = alive.reduce((p, i) => (known(i) > known(p) ? i : p), alive[0]);
    const certain = alive.length === 1 || known(best) === ASPECTS.length;
    return { best, alive, certain };
  };

  it('배치마다 넷 다 좋은 자리는 하나뿐이고, 겉보기만으로는 그 자리를 알 수 없다', () => {
    for (const layout of CAMP_LAYOUTS) {
      const perfect = layout.spots.filter((s) => scoreOf(s) === 4);
      expect(perfect, layout.name).toHaveLength(1);
      expect(ASPECTS.some((a) => perfect[0].seen[a] === '?'), layout.name).toBe(true);
      // 겉보기에 × 가 없는 자리가 여럿(함정이 섞여 있다)
      expect(layout.spots.filter((s) => ASPECTS.every((a) => s.seen[a] !== 'bad')).length, layout.name).toBeGreaterThanOrEqual(3);
      for (const s of layout.spots) for (const a of ASPECTS) if (s.seen[a] === '?') expect(s.hidden[a]?.[1], `${s.name} ${a}`).toBeTruthy();
    }
  });

  it('맞는 두 사람에게 물으면 반드시 찾고, 누구에게 물어도 아는 대로 고르면 적어도 「그럭저럭」', () => {
    for (let k = 0; k < CAMP_LAYOUTS.length; k++) {
      let certainPairs = 0;
      for (const pair of PAIRS) {
        const g = new CampGame(k);
        pair.forEach((a) => g.ask(a));
        const { best, certain } = smartPick(g);
        expect(g.pick(best)).toBe(true);
        expect(g.result, `${CAMP_LAYOUTS[k].name} ${pair.join('+')}`).toBeGreaterThanOrEqual(1);
        if (certain) {
          certainPairs += 1;
          expect(g.result, `${CAMP_LAYOUTS[k].name} ${pair.join('+')}`).toBe(2);
        }
      }
      expect(certainPairs, CAMP_LAYOUTS[k].name).toBeGreaterThanOrEqual(1);
      expect(certainPairs, CAMP_LAYOUTS[k].name).toBeLessThan(PAIRS.length);
    }
  });

  it('두 사람에게 물어야 고를 수 있고, 세 번째는 물을 수 없다. 물은 몫의 「?」만 드러난다', () => {
    const g = new CampGame(0);
    expect(g.pick(1)).toBe(false);
    const told = g.ask('ground');
    expect(told?.map((t) => t.spot)).toEqual([0]);
    expect(told?.[0].good).toBe(false);
    expect(g.ask('ground')).toBeNull();
    expect(g.shown(1, 'wind')).toBe('?');
    g.ask('wind');
    expect(g.shown(1, 'wind')).toBe('good');
    expect(g.ask('food')).toBeNull();
    expect(g.heardMask).toBe(ADVISORS.ground.bit | ADVISORS.wind.bit);
    expect(g.pick(0)).toBe(true);
    // 너럭바위: 땅은 나빴고(드위크의 말을 안 따름) 바람은 좋았다
    expect(g.heeded).toBe(ADVISORS.wind.bit);
    expect(g.result).toBe(1);
    expect(g.pick(1)).toBe(false);
  });

  it('heeded 값의 목록은 두 사람 묶음의 부분집합 전부다(탐색 테스트가 이 값들로 갈라진다)', () => {
    expect(HEEDED_VALUES).toEqual([0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12]);
  });
});

describe('MG01 할당량', () => {
  /** 눈금이 target 근처에 오는 순간을 기다렸다 탭한다(삽을 다시 들 수 있을 때만) */
  const digAt = (g: QuotaGame, target: number, tol = 0.01) => {
    while (!g.done) {
      let guard = 0;
      while (!g.done && (!g.ready || Math.abs(g.pos - target) > tol) && guard++ < 20000) g.advance(0.002);
      g.tap();
    }
  };

  it('초록 칸에서만 파면 시간 안에 「깔끔하게」', () => {
    for (const d of ['story', 'normal', 'hard'] as const) {
      const g = new QuotaGame(d);
      digAt(g, 0.53);
      expect(g.finished, d).toBe(true);
      expect(g.result, d).toBe(2);
    }
    expect(new QuotaGame().speed).toBe(QUOTA.speed);
  });

  it('너무 세게만 퍼면 판 자리가 무너져 물이 먼저 찬다(실패)', () => {
    const g = new QuotaGame('normal');
    digAt(g, 0.96, 0.03);
    expect(g.failed).toBe(true);
    expect(g.history.every((j) => j.kind === 'over')).toBe(true);
  });

  it('아무 때나 마구 두드리면 시간 안에 못 채운다', () => {
    const g = new QuotaGame('normal');
    while (!g.done) {
      g.advance(0.05);
      g.tap();
    }
    expect(g.failed).toBe(true);
  });

  it('노란 칸(그럭저럭)으로만 파도 보통에서는 시간 안에 채운다', () => {
    const g = new QuotaGame('normal');
    digAt(g, 0.66);
    expect(g.finished).toBe(true);
    expect(g.result).toBe(1);
  });

  it('눈금은 0과 1 사이를 오간다', () => {
    expect(needleAt(0)).toBe(0);
    expect(needleAt(0.5)).toBeCloseTo(0.5);
    expect(needleAt(1.5)).toBeCloseTo(0.5);
    expect(needleAt(2)).toBe(0);
  });
});

describe('MG03 두 번째 종', () => {
  /**
   * 사람처럼 달리는 봇: 그림자가 보이는 것만 보고(warnFor), 탭 사이에 react 초가 걸린다.
   * want 가 갈 줄을 고른다(없으면 지금 줄).
   */
  function run(g: BellGame, want: (g: BellGame, seen: BellEvent[]) => Lane | null, react = 0.22, reach = 1, avoidWalkers = true): void {
    let cd = 0;
    while (!g.done) {
      const seen = g.events.filter((e) => e.at > g.dist && e.at - g.dist <= (e.kind === 'person' ? 30 : g.warnFor(e)) * reach);
      let target = want(g, seen) ?? g.lane;
      // 가장 가까운 장애물 줄만 보고 피한다(다음 줄에서도 열린 쪽을 고른다)
      const hz = seen.filter((e) => e.kind !== 'person' || (avoidWalkers && !e.trapped)).sort((a, b) => a.at - b.at);
      if (hz.length && hz[0].at - g.dist <= 16) {
        const row = new Set(hz.filter((e) => e.at === hz[0].at).map((e) => e.lane));
        const nextAt = hz.find((e) => e.at > hz[0].at)?.at;
        const row2 = new Set(hz.filter((e) => e.at === nextAt).map((e) => e.lane));
        if (row.has(target)) {
          const free = ([0, 1, 2] as Lane[]).filter((l) => !row.has(l));
          free.sort((a, b) => Number(row2.has(a)) - Number(row2.has(b)) || Math.abs(a - g.lane) - Math.abs(b - g.lane));
          target = free[0] ?? target;
        }
      }
      cd -= 0.05;
      if (cd <= 0 && target !== g.lane) {
        g.move(target < g.lane ? -1 : 1);
        cd = react;
      }
      g.advance(0.05);
    }
  }
  const toTrapped = (_g: BellGame, seen: BellEvent[]): Lane | null => seen.find((e) => e.trapped)?.lane ?? null;

  it('갇힌 사람만 골라 구하고 기둥을 피하면 끝까지 가서 「여럿을 구함」, 늙은 전사 둘', () => {
    for (const d of ['story', 'normal', 'hard'] as const) {
      const g = new BellGame(d);
      run(g, toTrapped);
      expect(g.finished, d).toBe(true);
      expect(g.saved.length, d).toBeGreaterThanOrEqual(BELL.best);
      expect(g.wrong.length, d).toBe(0);
      expect(g.result, d).toBe(2);
      expect(g.warriors, d).toBe(2);
    }
  });

  it('구한 갇힌 사람은 비트 합(mg_saved)으로 돌아간다: 그라브 4 · 모르크 16 은 늙은 전사 수와 맞다', () => {
    const g = new BellGame('normal');
    run(g, toTrapped);
    const expected = g.saved.reduce((m, e) => m | (1 << TRAPPED_IDS.indexOf(e.id as (typeof TRAPPED_IDS)[number])), 0);
    expect(g.savedMask).toBe(expected);
    expect(((g.savedMask >> 2) & 1) + ((g.savedMask >> 4) & 1)).toBe(g.warriors);
    expect(new BellGame().savedMask).toBe(0);
    expect(g.events.filter((e) => e.trapped).map((e) => e.id)).toEqual([...TRAPPED_IDS]);
  });

  it('가만히 가운데만 달리면 불길에 따라잡힌다', () => {
    const g = new BellGame('normal');
    while (!g.done) g.advance(0.05);
    expect(g.failed).toBe(true);
    expect(g.hits).toBeGreaterThan(0);
  });

  it('보이는 사람 아무에게나 달려가면(피할 수 있는 사람까지) 대개 실패하거나 놓친다', () => {
    let bad = 0;
    for (let seed = 1; seed <= 10; seed++) {
      let s = seed * 7919;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const g = new BellGame('normal');
      run(g, (_g, seen) => {
        const people = seen.filter((e) => e.kind === 'person');
        return people.length ? people[Math.floor(rnd() * people.length)].lane : null;
      }, 0.22, 1, false);
      if (g.failed || g.result < 2) bad += 1;
    }
    expect(bad).toBeGreaterThanOrEqual(7);
  });

  it('아무렇게나 좌우로 두드리면 거의 늘 실패한다', () => {
    let failed = 0;
    for (let seed = 1; seed <= 10; seed++) {
      let s = seed * 104729;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const g = new BellGame('normal');
      let t = 0;
      while (!g.done) {
        t += 0.05;
        if (t >= 0.4) {
          t = 0;
          g.move(rnd() < 0.5 ? -1 : 1);
        }
        g.advance(0.05);
      }
      if (g.failed) failed += 1;
    }
    expect(failed).toBeGreaterThanOrEqual(8);
  });

  it('갈림길마다 피할 수 있는 사람에게 가면 보통에서는 불길에 따라잡히고, 「이야기」에서는 끝까지 간다', () => {
    const wrongWay = (d: 'story' | 'normal') => {
      const g = new BellGame(d);
      run(g, (_g, seen) => seen.find((e) => e.kind === 'person' && !e.trapped)?.lane ?? null, 0.22, 1, false);
      return g;
    };
    const normal = wrongWay('normal');
    expect(normal.failed).toBe(true);
    expect(normal.wrong.length).toBeGreaterThanOrEqual(2);
    const story = wrongWay('story');
    expect(story.finished).toBe(true);
    expect(story.result).toBe(0);
  });

  it('반응이 늦으면(그림자를 반도 못 보고 탭이 느리면) 기둥에 걸린다', () => {
    const g = new BellGame('normal');
    run(g, toTrapped, 0.55, 0.4);
    expect(g.hits).toBeGreaterThanOrEqual(1);
  });
});
