import { describe, expect, it } from 'vitest';
import { BELL, BellGame, TRAPPED_IDS, type BellEvent, type Lane } from './bell';
import { ADVISORS, ASPECTS, CAMP_LAYOUTS, CampGame, HEEDED_VALUES, scoreOf, type Aspect } from './camp';
import { needleAt, QUOTA, QuotaGame } from './quota';
import { LIFT, LiftGame } from './lift';
import { CART, CartGame, PILES } from './cart';
import { NAMES_GAME, NamesGame, REFUGEES } from './names';
import { LEDGER, LEDGER_BOOKS, LedgerGame } from './ledger';
import { GATE, GateGame, type GateKind } from './gate';
import { FOREST, FOREST_LAYOUTS, ForestGame, GIVERS, type Giver, type Ground } from './forest';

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

/** 시드가 있는 난수(테스트가 매번 같게) */
const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

describe('MG07 이름 부르기', () => {
  /** 듣기를 끝까지 흘려보낸다 */
  const listenAll = (g: NamesGame) => {
    for (let i = 0; i < 200 && g.phase !== 'call'; i++) g.advance(0.5);
  };

  it('들은 대로 짚으면 「모두 제 이름으로」 — 자리가 섞일 때 아무도 제자리에 남지 않는다', () => {
    for (const d of ['story', 'normal', 'hard'] as const) {
      const g = new NamesGame(d, seeded(7));
      const before = [...g.seats];
      listenAll(g);
      expect(g.seats.every((id, i) => before[i] !== id), d).toBe(true);
      while (!g.done) expect(g.pick(g.seats.indexOf(g.calling!.id))).toBe('right');
      expect(g.result, d).toBe(2);
    }
  });

  it('아무나 짚어도 끝난다(실패가 없다). 많이 엇갈리면 「얼굴만 남았다」, 몇 번이면 「몇 이름이 엇갈렸다」', () => {
    const rand = seeded(3);
    const g = new NamesGame('normal', seeded(11));
    listenAll(g);
    let taps = 0;
    while (!g.done && taps++ < 1000) g.pick(Math.floor(rand() * REFUGEES.length));
    expect(g.done).toBe(true);
    expect(g.wrong).toBeGreaterThan(NAMES_GAME.fair);
    expect(g.result).toBe(0);

    const two = new NamesGame('normal', seeded(5));
    listenAll(two);
    const wrongSeat = (x: NamesGame) => x.seats.findIndex((id) => id !== x.calling!.id && !x.found.has(id));
    two.pick(wrongSeat(two));
    two.pick(wrongSeat(two));
    while (!two.done) two.pick(two.seats.indexOf(two.calling!.id));
    expect(two.result).toBe(1);
  });

  it('같은 이름에서 여러 번 틀리면 주인이 손을 든다 · 듣기는 조금 들어야 넘길 수 있다', () => {
    const g = new NamesGame('normal', seeded(9));
    expect(g.skip()).toBeNull();
    g.advance(NAMES_GAME.minListen);
    expect(g.skip()).toBe('next');
    listenAll(g);
    const right = g.seats.indexOf(g.calling!.id);
    const wrong = (right + 1) % REFUGEES.length;
    g.pick(wrong);
    expect(g.hint).toBeNull();
    g.pick(wrong);
    expect(g.hint).toBe(right);
    g.pick(right);
    expect(g.hint).toBeNull();
    // 「어려움」은 모두 보기 없이 바로 부르기로
    const hard = new NamesGame('hard', seeded(1));
    for (let i = 0; i < REFUGEES.length - 1; i++) hard.advance(NAMES_GAME.listen.hard);
    expect(hard.advance(NAMES_GAME.listen.hard)).toBe('call');
  });
});

describe('MG06 수레 맞추기', () => {
  /** 눈금이 초록 칸 한가운데에 올 때까지 기다렸다 여민다 */
  const fastenMid = (g: CartGame, at = (g.green[0] + g.green[1]) / 2) => {
    let guard = 0;
    while (g.seam !== null && guard++ < 50) {
      while (Math.abs(g.needle - at) > 0.01 && guard++ < 50000) g.advance(0.002);
      g.fasten();
    }
  };
  /** 아는 것만 믿는 손: 모르는 조각은 두드려 보고, 성한 것만 놓는다 */
  const careful = (g: CartGame) => {
    for (const p of g.pieces) {
      if (g.freeSlot(p.kind) < 0) continue;
      if (!p.known) {
        g.startTap(p.id);
        g.advance(g.inspectTime);
      }
      if (p.cracked) continue;
      g.place(p.id);
      fastenMid(g);
    }
  };

  it('두드려 보고 성한 것만 놓아 알맞게 여미면 「덜컹 소리 하나 없이」(어느 난이도든 시간 안에)', () => {
    for (const d of ['story', 'normal', 'hard'] as const) {
      const g = new CartGame(d, 0, seeded(21));
      careful(g);
      expect(g.finished, d).toBe(true);
      expect(g.crackedIn, d).toBe(0);
      expect(g.result, d).toBe(2);
    }
  });

  it('두드려 보지 않고 앞에서부터 놓으면 금 간 조각이 든다 · 이름을 물은 무리의 조각은 처음부터 안다', () => {
    // 섞지 않으면(난수가 늘 끝) 금 간 조각이 더미 앞에 있다
    const g = new CartGame('normal', 0, () => 0.999);
    for (const p of g.pieces) {
      if (g.freeSlot(p.kind) < 0) continue;
      g.place(p.id);
      fastenMid(g);
    }
    expect(g.finished).toBe(true);
    expect(g.crackedIn).toBe(PILES.reduce((n, p) => n + Math.min(p.need, p.cracked), 0));
    expect(g.result).toBe(0);
    const asked = new CartGame('normal', 1 | 8);
    expect(asked.pieces.filter((p) => p.known).map((p) => p.kind)).toEqual(Array(10).fill(0).map((_, i) => (i < 5 ? 'wheel' : 'fitting')));
    expect(asked.startTap(0)).toBe(false);
  });

  it('너무 세게 여미면 그 조각에 금이 가고, 빼내고 다른 조각을 놓을 수 있다 · 헐거우면 다시', () => {
    const g = new CartGame('normal', 15, seeded(4));
    const sound = g.pieces.filter((p) => p.kind === 'axle' && !p.cracked);
    const slot = g.place(sound[0].id)!;
    fastenMid(g, 0.2);
    expect(g.seams).toContain('loose');
    expect(g.seam).toBe(slot);
    fastenMid(g, 0.97);
    expect(g.seams.at(-1)).toBe('over');
    expect(g.crackedIn).toBe(1);
    expect(g.remove(slot)).toBe(true);
    expect(g.place(sound[1].id)).toBe(slot);
    fastenMid(g);
    expect(g.crackedIn).toBe(0);
  });

  it('시간이 다 되면 실패(결과 0)', () => {
    const g = new CartGame('normal');
    g.advance(CART.time.normal);
    expect(g.failed).toBe(true);
    expect(g.result).toBe(0);
  });
});

describe('MG08 장부 읽기', () => {
  it('두 장부 모두 열 줄에 틀린 줄 셋 — 틀린 줄은 셈법과 칸을 맞춰 보면 드러난다', () => {
    const weight: Record<string, number> = { 농기구: 2, 소금: 1, 천: 1, 봉인: 5 };
    for (const l of LEDGER_BOOKS.revnen.lines) {
      const [, item, qty, w] = l.cells;
      expect(parseInt(qty) * weight[item] !== Number(w), l.cells.join(' ')).toBe(!!l.wrong);
    }
    const per: Record<string, number> = { 뿔: 2, 송곳니: 2 };
    for (const l of LEDGER_BOOKS.clerk.lines) {
      const [date, , token, count] = l.cells;
      const [kind, n] = token.split(' ');
      const day = parseInt(date.split(' ')[1]);
      const ok = parseInt(n) / per[kind] === parseInt(count.split(' ')[1]) && day >= 2 && day <= 6;
      expect(!ok, l.cells.join(' ')).toBe(!!l.wrong);
    }
    for (const b of Object.values(LEDGER_BOOKS)) {
      expect(b.lines).toHaveLength(10);
      expect(b.lines.filter((l) => l.wrong)).toHaveLength(3);
      expect(b.widths.reduce((a, x) => a + x, 0)).toBeCloseTo(1);
    }
  });

  it('틀린 줄 셋을 짚으면 「세 줄을 모두」, 맞는 줄을 세 번 짚으면 실패, 시간이 다 되면 짚은 만큼', () => {
    const g = new LedgerGame('revnen', 'normal');
    const wrong = g.book.lines.map((l, i) => (l.wrong ? i : -1)).filter((i) => i >= 0);
    wrong.forEach((i) => expect(g.mark(i)).toBe('found'));
    expect(g.done).toBe(true);
    expect(g.result).toBe(2);

    const caught = new LedgerGame('clerk', 'normal');
    const right = caught.book.lines.map((l, i) => (l.wrong ? -1 : i)).filter((i) => i >= 0);
    for (let i = 0; i < LEDGER.mistakes; i++) expect(caught.mark(right[i])).toBe('mistake');
    expect(caught.caught).toBe(true);
    expect(caught.mark(wrong[0])).toBeNull();

    const late = new LedgerGame('clerk', 'hard');
    late.mark(late.book.lines.findIndex((l) => l.wrong));
    late.advance(LEDGER.time.hard);
    expect(late.done).toBe(true);
    expect(late.result).toBe(1);
    expect(new LedgerGame('revnen').result).toBe(0);
  });

  it('번진 칸은 문질러야 읽히고, 손을 떼면 처음부터 다시 문지른다', () => {
    const g = new LedgerGame('revnen', 'normal');
    const line = g.book.lines.findIndex((l) => l.blur.length > 0);
    const col = g.book.lines[line].blur[0];
    expect(g.startRub(line, 0 === col ? 1 : 0)).toBe(false);
    expect(g.startRub(line, col)).toBe(true);
    g.advance(g.rubTime / 2);
    g.stopRub();
    expect(g.blurred(line, col)).toBe(true);
    g.startRub(line, col);
    expect(g.advance(g.rubTime)).toEqual({ line, col });
    expect(g.blurred(line, col)).toBe(false);
  });
});

describe('MG09 결계 긋기', () => {
  /** 들어서는 대로 고른 종류만 셈에 넣는다(두건 쓴 정찰병은 칼날이 번쩍일 때만 알아본다) */
  const play = (d: 'story' | 'normal' | 'hard', pick: (k: GateKind) => boolean, seed = 1) => {
    const g = new GateGame(d, seeded(seed));
    while (!g.done) {
      for (const e of g.advance(0.05)) {
        const w = g.walkers[e.id];
        if (e.what === 'enter' && pick(w.kind) && !(w.hooded && w.kind === 'scout')) g.toggle([e.id]);
      }
      if (pick('scout')) for (const w of g.walkers) if (w.kind === 'scout' && w.state === 'walk' && !w.counted && g.glinting(w)) g.toggle([w.id]);
    }
    return g;
  };

  it('정찰병만 세면 「넉넉히 버텼다」, 아무도 안 세면 찢어진다, 다 세면 얇다 — 어느 난이도든', () => {
    for (const d of ['story', 'normal', 'hard'] as const) {
      expect(play(d, (k) => k === 'scout').result, d).toBe(2);
      expect(play(d, () => false).result, d).toBe(0);
      const all = play(d, () => true);
      expect(all.result, d).toBe(1);
      expect(all.greyIn, d).toBe(false);
      expect(all.shut, d).toBe(7);
    }
  });

  it('두건 쓴 정찰병은 칼날이 번쩍여야 알아본다 · 하나만 놓치면 「버텼지만 얇았다」 · 회색 마족은 셈 밖이면 들어온다', () => {
    const g = new GateGame('normal', seeded(2));
    let missed = false;
    while (!g.done)
      for (const e of g.advance(0.05)) {
        const w = g.walkers[e.id];
        if (e.what !== 'enter' || w.kind !== 'scout') continue;
        if (w.hooded && !missed) missed = true;
        else g.toggle([e.id]);
      }
    expect(g.breach).toBe(1);
    expect(g.result).toBe(1);
    expect(g.greyIn).toBe(true);
    expect(g.walkers.filter((w) => w.hooded)).toHaveLength(0);
    // 칼날은 두건 쓴 정찰병에게만, 이따금
    const h = new GateGame('normal', seeded(3));
    let seen = 0;
    while (!h.done) {
      for (const e of h.advance(0.05)) if (e.what === 'enter' && h.walkers[e.id].kind === 'scout' && !h.walkers[e.id].hooded) h.toggle([e.id]);
      for (const w of h.walkers)
        if (h.glinting(w)) {
          expect(w.kind).toBe('scout');
          seen += 1;
        }
    }
    expect(seen).toBeGreaterThan(0);
    expect(GATE.cost.scout).toBeGreaterThan(GATE.cost.other);
  });
});

describe('MG10 경계에 심는 숲', () => {
  const byGround = Object.fromEntries(Object.entries(GIVERS).map(([g, d]) => [d.ground, g])) as Record<Ground, Giver>;

  it('모든 벌판에 묘목이 닿는 일곱 칸의 그늘 길이 있고, 네 손의 나무가 다 들면 「네 손이 함께 심은 숲」', () => {
    FOREST_LAYOUTS.forEach((_, L) => {
      const g = new ForestGame(L);
      // 묘목이 닿는 길을 찾는다(깊이 우선)
      const best: Array<[number, number]> = [];
      const left = { ...g.left };
      const path: Array<[number, number]> = [];
      const go = (r: number, c: number): boolean => {
        const giver = byGround[g.grid[r][c]];
        if (left[giver] <= 0 || path.some(([y, x]) => y === r && x === c)) return false;
        left[giver] -= 1;
        path.push([r, c]);
        const kinds = new Set(path.map(([y, x]) => byGround[g.grid[y][x]]));
        if (c === FOREST.cols - 1 && kinds.size === 4) return (best.push(...path), true);
        for (const [dr, dc] of [[0, 1], [1, 0], [-1, 0]])
          if (r + dr >= 0 && r + dr < FOREST.rows && c + dc < FOREST.cols && go(r + dr, c + dc)) return true;
        path.pop();
        left[giver] += 1;
        return false;
      };
      expect([...Array(FOREST.rows).keys()].some((r) => go(r, 0)), `벌판 ${L}`).toBe(true);
      for (const [r, c] of best) expect(g.plant(r, c, byGround[g.grid[r][c]])).toBe('sprout');
      expect(g.bridge?.size).toBe(FOREST.cols);
      expect(g.result).toBe(2);
    });
  });

  it('맞지 않는 땅에서는 시들고(다시 심을 수 있다), 이어지지 않으면 「듬성듬성」, 묘목이 다 떨어지면 끝', () => {
    const g = new ForestGame(0);
    const water = g.grid.flat().indexOf('water');
    const [r, c] = [Math.floor(water / FOREST.cols), water % FOREST.cols];
    expect(g.plant(r, c, 'orc')).toBe('wither');
    expect(g.withered).toBe(1);
    expect(g.plant(r, c, 'soen')).toBe('sprout');
    expect(g.plant(r, c, 'soen')).toBeNull();
    g.finish();
    expect(g.done).toBe(true);
    expect(g.result).toBe(0);
    const out = new ForestGame(1);
    for (const k of Object.keys(out.left) as Giver[]) while (out.left[k] > 0) out.plant(0, 0, k) ?? (out.left[k] -= 1);
    expect(out.done).toBe(true);
  });

  it('이어졌어도 네 손이 다 들지 않으면 「이어진 그늘 길」', () => {
    // 벌판 0: 셋째 줄 잿빛으로 가다가 넷째 줄 돌밭 여울로 물길을 건너고, 맨흙을 따라 마족의 땅으로 — 물빛 버들 없이
    const g = new ForestGame(0);
    const cells: Array<[number, number, Giver]> = [[2, 0, 'orc'], [2, 1, 'orc'], [2, 2, 'orc'], [3, 2, 'orc'], [3, 3, 'dwarf'], [3, 4, 'elf'], [4, 4, 'elf'], [4, 5, 'elf']];
    for (const [r, c, k] of cells) g.plant(r, c, k);
    expect(g.bridge).toBeNull();
    expect(g.plant(4, 6, 'dwarf')).toBe('sprout');
    expect(g.bridge).not.toBeNull();
    expect(g.handsInBridge.has('soen')).toBe(false);
    expect(g.result).toBe(1);
  });
});
