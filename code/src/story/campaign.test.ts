import { describe, expect, it } from 'vitest';
import { BATTLES } from '../battle/maps';
import { DEFENSES } from '../defense/maps';
import { JOURNEYS, neighbors } from '../journey/maps';
import { BOND_VAR, COMPANIONS } from '../game/bonds';
import type { ChoiceRecord, SaveData } from '../game/save';
import { afterPlan } from './after';
import { DECKS } from './cards';
import { COUNCILS, councilMasks } from './council';
import { deriveVars, ROUTE_ENDS, TRUE_KEYS } from './derived';
import { allMasks, INTERLUDES } from './interlude';
import { actOf, CHAPTERS, ENDINGS, MINIGAMES, ROUTES, SHELF_VARS, type RouteId } from './routes';
import { StoryRunner, type Beat } from './runner';
import { globalNames } from './version';

/**
 * 전체 회차 테스트(M9): 새 기기의 책장에서 시작해 게임과 같은 규칙으로 대본을 끝까지 몰아 본다.
 *  - 장이 시작될 때마다 접은 값, 장이 끝날 때마다 끝낸 장 · 이름의 벽 · 책장 변수(StoryScene 의 chapter · chapter_end · create)
 *  - 막 결산 뒤에는 다음 막의 첫 장으로(StoryScene.finishAct), 이른 엔딩 · 최종 엔딩에서 멈춘다
 * 갈래는 깊이 우선으로 고르되, 앞을 조금 내다보아 「만약」 우회 갈래 · 이른 엔딩 · 인연을 깎는 쪽을 뒤로 미룬다.
 * 목표가 아닌 끝에 닿으면 마지막 갈림으로 돌아가 다른 쪽을 고른다(같은 자리 · 같은 변수는 한 번만).
 * 저장본 크기도 함께 잰다 — 게임은 큰 선택마다 그 직전 상태를 저장본에 남긴다(StoryScene.snapshotMajor).
 */

interface Shelf {
  cleared: Set<string>;
  unlocked: Set<string>;
  endings: Set<string>;
}

const newShelf = (): Shelf => ({ cleared: new Set(), unlocked: new Set(['chail']), endings: new Set() });

interface Snap {
  ink: string;
  log: string[];
  choices: number;
}

/** 한 갈래를 따라온 기록 */
interface Trail {
  ch: string;
  cleared: string[];
  unlocked: string[];
  endings: string[];
  chapters: string[];
  log: string[];
  choices: ChoiceRecord[];
  snaps: Array<[string, Snap]>;
}

const copy = (t: Trail): Trail => ({
  ch: t.ch,
  cleared: [...t.cleared],
  unlocked: [...t.unlocked],
  endings: [...t.endings],
  chapters: [...t.chapters],
  log: [...t.log],
  choices: [...t.choices],
  snaps: [...t.snaps],
});

interface Played {
  route: RouteId;
  outcome: string;
  trail: Trail;
  ink: string;
  get: (name: string) => unknown;
  /** 갈림 지점을 몇 번 열었나(되돌아간 것 포함) */
  nodes: number;
}

const LOG_LIMIT = 200;
const SNAP_LOG = 40;
const BOND_VARS = COMPANIONS.map((c) => BOND_VAR[c]);
/** 한 회차에서 열어 볼 갈림 지점의 한도(이보다 많으면 길 찾기가 헤맨다는 뜻) */
const BUDGET = 6000;

const DECISIONS = new Set(['battle', 'defense', 'minigame', 'journey', 'card', 'interlude', 'council']);

function play(route: RouteId, shelf: Shelf, goal: (outcome: string) => boolean): Played | null {
  const json = ROUTES[route].json;
  const r = new StoryRunner(json);
  const names = globalNames(json);
  const bonds = (): number[] => BOND_VARS.map((v) => (names.includes(v) ? Number(r.getVar(v)) || 0 : 0));
  const cleared = (t: Trail) => [...shelf.cleared, ...t.cleared];
  const set = (k: string, v: number | string | boolean) => {
    if (names.includes(k)) r.setVar(k, v);
  };
  const applyShelf = (t: Trail) => {
    const done = cleared(t);
    for (const v of SHELF_VARS[route]) set(v.name, done.includes(v.cleared));
  };
  const applyDerived = (t: Trail) => {
    for (const [k, v] of Object.entries(deriveVars(route, (n) => r.getVar(n), cleared(t)))) set(k, v);
  };

  /** 이 박자에서 고를 수 있는 것들(게임 화면이 돌려줄 수 있는 값) */
  const optionsOf = (b: Beat): Array<() => void> | null => {
    if (b.type === 'choices') return b.choices.map((c) => () => r.choose(c.index));
    if (b.type !== 'command' || !DECISIONS.has(b.name)) return null;
    const [id, varName] = b.args;
    const setTo = (values: Array<number | string>) => values.map((v) => () => r.setVar(varName, v));
    switch (b.name) {
      case 'battle':
        return setTo(Object.keys(BATTLES[id].results).map(Number));
      case 'defense':
        return setTo(Object.keys(DEFENSES[id].results).map(Number));
      case 'minigame': {
        const outs = b.args
          .slice(2)
          .map((kv) => kv.split('='))
          .filter(([k]) => !MINIGAMES[id]?.ins?.includes(k));
        return [2, 1, 0].map((x) => () => {
          if (varName) r.setVar(varName, x);
          for (const [k, v] of outs) r.setVar(v, MINIGAMES[id]?.outs?.[k]?.skip ?? 0);
        });
      }
      case 'journey':
        return setTo(neighbors(JOURNEYS[id], String(r.getVar(varName)), []).map((n) => n.id));
      case 'card':
        return setTo([...Array(DECKS[id].cards.length).keys()]);
      case 'interlude':
        return setTo(allMasks(INTERLUDES[id]));
      case 'council':
        return setTo(councilMasks(COUNCILS[id]));
    }
    return null;
  };

  /**
   * 고를 것을 내다보고 점수를 매긴다: 다음 갈림까지 따라가 「만약」 갈래에 들거나 이른 엔딩에 닿으면 뒤로, 인연이 오르면 앞으로.
   * 점수가 같으면 원래 차례(대본에 먼저 쓴 것)를 지킨다.
   */
  const lookahead = (snap: string, apply: () => void): number => {
    r.loadState(snap);
    apply();
    const before = bonds();
    let score = 0;
    for (let i = 0; i < 600; i++) {
      const b = r.next();
      if (b.type === 'choices' || b.type === 'end') break;
      if (b.type !== 'command') continue;
      if (b.name === 'chapter' && CHAPTERS[b.args[0]]?.detour) score -= 100;
      if (b.name === 'ending') score -= 1000;
      if (DECISIONS.has(b.name) || b.name === 'act_end' || b.name === 'final' || b.name === 'ending' || b.name === 'end_prologue') break;
    }
    bonds().forEach((v, i) => (score += v > before[i] ? 5 * (v - before[i]) : v < before[i] ? -50 : 0));
    return score;
  };

  const start: Trail = { ch: '', cleared: [], unlocked: [], endings: [], chapters: [], log: [], choices: [], snaps: [] };
  applyShelf(start);
  applyDerived(start);
  const stack: Array<{ state: string; trail: Trail }> = [{ state: r.saveState(), trail: start }];
  const seen = new Set<string>();
  let nodes = 0;
  while (stack.length) {
    const node = stack.pop()!;
    r.loadState(node.state);
    const t = copy(node.trail);
    let outcome: string | null = null;
    let pendingMajor = false;
    for (let guard = 0; guard < 20000; guard++) {
      const b = r.next();
      if (b.type === 'line') {
        t.log.push(b.text);
        if (t.log.length > LOG_LIMIT) t.log.shift();
        continue;
      }
      if (b.type === 'end') break;
      if (b.type === 'command') {
        const id = b.args[0];
        if (b.name === 'chapter') {
          t.ch = id;
          t.chapters.push(id);
          applyDerived(t);
          continue;
        }
        if (b.name === 'chapter_end') {
          const ch = id ?? t.ch;
          t.cleared.push(ch);
          t.unlocked.push(...(CHAPTERS[ch]?.unlocks ?? []));
          // 장 끝 화면 뒤에 이야기 화면을 다시 열며 책장 변수 · 접은 값을 다시 넣는다(StoryScene.create)
          applyShelf(t);
          applyDerived(t);
          continue;
        }
        if (b.name === 'act_end' || b.name === 'end_trial') {
          if (id) t.endings.push(id);
          const act = actOf(t.ch);
          r.next();
          if (act?.next) {
            r.story.ChoosePathString(act.next);
            continue;
          }
          outcome = id ?? 'act_end';
          break;
        }
        if (b.name === 'ending' || b.name === 'final') {
          t.endings.push(id);
          outcome = id;
          break;
        }
        if (b.name === 'end_prologue') {
          outcome = 'prologue';
          break;
        }
      }
      const options = optionsOf(b);
      if (!options) continue;
      const pos =
        b.type === 'choices'
          ? r.story.currentChoices.map((c) => c.pathStringOnChoice).join(',')
          : `${r.story.state.callStack.depth}:${r.story.state.currentPathString}`;
      const key = `${pos}|${names.map((n) => JSON.stringify(r.getVar(n))).join(',')}`;
      if (seen.has(key)) break;
      seen.add(key);
      if (++nodes > BUDGET) return null;
      const snap = r.saveState();
      if (b.type === 'choices' && b.major) {
        pendingMajor = true;
        // 게임은 장마다 하나, 큰 선택 직전 상태를 남긴다
        t.snaps = t.snaps.filter(([c]) => c !== t.ch);
        t.snaps.push([t.ch, { ink: snap, log: t.log.slice(-SNAP_LOG), choices: t.choices.length }]);
      }
      const order = options.map((apply, i) => ({ apply, i, score: lookahead(snap, apply) })).sort((a, b2) => b2.score - a.score || a.i - b2.i);
      for (const o of [...order].reverse()) {
        r.loadState(snap);
        o.apply();
        const next = copy(t);
        if (b.type === 'choices') next.choices.push({ chapter: t.ch, options: b.choices.map((c) => c.text), chosen: o.i, major: pendingMajor });
        stack.push({ state: r.saveState(), trail: next });
      }
      break;
    }
    if (outcome !== null && goal(outcome)) {
      const ink = r.saveState();
      return { route, outcome, trail: t, ink, get: (n) => (names.includes(n) ? r.getVar(n) : undefined), nodes };
    }
  }
  return null;
}

/** 이 회차를 책장에 적는다(게임의 markCleared · unlock · markEnding) */
function record(shelf: Shelf, p: Played): void {
  for (const c of p.trail.cleared) shelf.cleared.add(c);
  for (const u of p.trail.unlocked) shelf.unlocked.add(u);
  for (const e of p.trail.endings) shelf.endings.add(e);
}

/** 게임이 이 회차 끝에 슬롯에 쓰는 저장본(save.ts SaveData)의 크기(글자 수) */
function saveSize(p: Played): number {
  const lines = (log: string[]) => log.map((text) => ({ name: '', text }));
  const save: Partial<SaveData> = {
    v: 1,
    name: '전체 회차',
    route: p.route,
    chapter: p.trail.ch,
    ink: p.ink,
    log: lines(p.trail.log),
    choices: p.trail.choices,
    snaps: Object.fromEntries(
      p.trail.snaps.map(([ch, s]) => [
        ch,
        { chapter: ch, ink: s.ink, pending: { type: 'end' }, view: { bg: null, cg: null, bgm: null, left: null, right: null }, log: lines(s.log), choices: p.trail.choices.slice(0, s.choices), journeys: {} },
      ]),
    ) as SaveData['snaps'],
  };
  return JSON.stringify(save).length;
}

const kindOf = (id: string) => ENDINGS[id]?.kind;
const isFinal = (route: RouteId) => (id: string) => ENDINGS[id]?.route === route && (kindOf(id) === '최종 엔딩' || kindOf(id) === '진엔딩');

describe('전체 회차(새 기기에서 진엔딩까지)', () => {
  const shelf = newShelf();
  const runs: Played[] = [];
  const must = (p: Played | null, what: string): Played => {
    if (!p) throw new Error(`${what}: 끝에 닿는 길을 찾지 못했다`);
    runs.push(p);
    record(shelf, p);
    return p;
  };

  it('차일 1회차: 최종 엔딩까지 가며 이름의 벽에 모든 주인공 · 외전이 새겨진다', { timeout: 300000 }, () => {
    const p = must(play('chail', shelf, isFinal('chail')), '차일 1회차');
    expect(kindOf(p.outcome)).toBe('최종 엔딩');
    expect([...shelf.unlocked].sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it('용사 · 마왕: 처음부터 최종 엔딩까지, 「그 뒤의 일」이 그 회차의 값으로 조립된다', { timeout: 300000 }, () => {
    for (const route of ['hero', 'maou'] as const) {
      expect(shelf.unlocked.has(route)).toBe(true);
      const p = must(play(route, shelf, isFinal(route)), route);
      expect(kindOf(p.outcome)).toBe('최종 엔딩');
      const plan = afterPlan({ route, ending: p.outcome, get: p.get, cleared: [...shelf.cleared], endings: [...shelf.endings], choices: p.trail.choices });
      expect(plan.cards.length, route).toBeGreaterThanOrEqual(4);
      expect(plan.cards.every((c) => c.text.length > 0)).toBe(true);
    }
    for (const c of ROUTE_ENDS) expect(shelf.cleared.has(c), c).toBe(true);
  });

  it('외전 아홉: 모두 끝까지(진엔딩 열쇠 그르 · 카르단 · 소엔 포함)', { timeout: 300000 }, () => {
    for (const route of Object.keys(ROUTES) as RouteId[]) {
      if (!ROUTES[route].side) continue;
      must(play(route, shelf, (o) => o === 'prologue'), route);
    }
    for (const c of TRUE_KEYS) expect(shelf.cleared.has(c), c).toBe(true);
  });

  it('차일 2회차: 진엔딩 「아무도 지워지지 않는」에 닿는다 · 「그 뒤의 일」이 그르와 브란트를 살려 둔다', { timeout: 300000 }, () => {
    const p = must(play('chail', shelf, (o) => o === 'no_one_erased'), '차일 진엔딩');
    expect(p.get('gr_alive')).toBe(true);
    const plan = afterPlan({ route: 'chail', ending: p.outcome, get: p.get, cleared: [...shelf.cleared], endings: [...shelf.endings], choices: p.trail.choices });
    expect(plan.cards.length).toBeGreaterThanOrEqual(5);
    expect(plan.cards.find((c) => c.title.includes('그르'))?.portrait).toBe('gr');
    expect(plan.path.at(-1)?.text ?? '').not.toBe('');
  });

  it('저장본: 한 회차 끝의 저장본이 슬롯 셋을 합쳐도 브라우저 저장 공간(약 500만 자) 안에 든다', () => {
    const sizes = runs.map((p) => [p.route, saveSize(p), p.trail.snaps.length, p.outcome, p.trail.chapters.length] as const);
    console.log(sizes.map(([r, n, s, o, c]) => `${r} → ${o}: 장 ${c} · 큰 선택 ${s} · 저장본 ${(n / 1000).toFixed(0)}k자`).join('\n'));
    const biggest = Math.max(...sizes.map(([, n]) => n));
    expect(biggest * 3).toBeLessThan(4_500_000);
  });
});
