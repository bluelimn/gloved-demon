import { describe, expect, it } from 'vitest';
import sources from '../../../img/sources.json';
import { BGM_KEYS } from '../audio/music';
import { SFX_KEYS } from '../audio/sfx';
import { BATTLES } from '../battle/maps';
import { DEFENSES } from '../defense/maps';
import { JOURNEYS, neighbors } from '../journey/maps';
import { DECKS, deckOrder, drawCard } from './cards';
import { allMasks, INTERLUDES } from './interlude';
import { COUNCILS, councilMasks } from './council';
import { actOf, ACTS, CHAPTERS, DERIVED_VARS, ENDINGS, MINIGAMES, ROUTES, routeChapters, SHELF_VARS, type RouteId } from './routes';
import { parseTags, StoryRunner, type Beat } from './runner';
import { parseSpeaker } from './speakers';
import { statDelta, traceLines } from './trace';
import { chapterPrint, globalNames, restartChapter, snapVars } from './version';
import { isNameId } from '../game/codex';
import { BARRACKS } from '../game/hero';
import { BOND_MAX, BOND_VAR, COMPANIONS } from '../game/bonds';

/** 그림 키: sources.json 의 항목 이름 + 한 장을 나눈 그림(sheet)의 keys */
const declared = new Set<string>();
for (const [key, src] of Object.entries(sources as Record<string, { keys?: string[] }>)) {
  declared.add(key);
  for (const k of src.keys ?? []) declared.add(k);
}

type Json = unknown;
const isObj = (v: Json): v is Record<string, Json> => !!v && typeof v === 'object' && !Array.isArray(v);

/** `~ x += 1` 처럼 자기 자신을 고치려고 읽는 것은 「읽기」로 치지 않는다. */
function isSelfUpdate(arr: Json[], i: number, name: string): boolean {
  for (let j = i + 1; j < arr.length; j++) {
    const it = arr[j];
    if (Array.isArray(it) || (typeof it === 'string' && (it.startsWith('^') || it === '\n'))) return false;
    if (isObj(it)) {
      if ('VAR=' in it) return it['VAR='] === name;
      if ('->' in it) return false;
    }
  }
  return false;
}

function collectReads(node: Json, out: Set<string>): void {
  if (Array.isArray(node)) {
    node.forEach((it, i) => {
      if (isObj(it) && typeof it['VAR?'] === 'string') {
        if (!isSelfUpdate(node, i, it['VAR?'])) out.add(it['VAR?']);
      } else if (typeof it === 'string' && it.startsWith('^@')) {
        // 명령이 읽는 변수: 이름=변수(미니게임이 돌려주는 값), @journey 지도 변수.
        // 전투 · 디펜스전 · 통치 결재 · 미니게임에 넘기는 값(skill=glove_skill · c1=mc1 · ask=ask66 등)은 판의 모양 · 저울 그림만 바꾸고 대본을 가르지 않는다 — 읽기로 치지 않는다
        const [cmd, ...args] = it.slice(2).trim().split(/\s+/);
        if (cmd !== 'battle' && cmd !== 'defense' && cmd !== 'council') {
          for (const a of args) {
            const m = /^(\w+)=(\w+)$/.exec(a);
            if (m && !(cmd === 'minigame' && MINIGAMES[args[0]]?.ins?.includes(m[1]))) out.add(m[2]);
          }
        }
        if (cmd === 'journey' && args[1]) out.add(args[1]);
      } else collectReads(it, out);
    });
  } else if (isObj(node)) {
    for (const v of Object.values(node)) collectReads(v, out);
  }
}

/**
 * 매듭마다 읽는 변수를 장 순서로 모은다. 막 결산 매듭(act1_tally …)은 그 막의 마지막 장에서만 닿는다 —
 * 다음 막에서는 그 변수들이 이미 다 쓰였다. 장이 아닌 매듭(엔딩 등)에서 읽는 변수는 always.
 */
function chapterReads(json: string, route: RouteId): { order: string[]; perChapter: Array<Set<string>>; always: Set<string> } {
  const root = (JSON.parse(json) as { root: Json[] }).root;
  const named = root[root.length - 1] as Record<string, Json>;
  const order = routeChapters(route);
  const tallyAt = new Map<string, number>(
    Object.values(ACTS)
      .filter((a) => a.route === route)
      .map((a) => [`${a.result}_tally`, order.indexOf(a.chapters[a.chapters.length - 1])] as const),
  );
  const always = new Set<string>();
  const perChapter = order.map(() => new Set<string>());
  for (const [knot, body] of Object.entries(named)) {
    if (knot === 'global decl' || knot === '#f') continue;
    const reads = new Set<string>();
    collectReads(body, reads);
    const at = tallyAt.get(knot) ?? order.indexOf(knot);
    for (const v of reads) (at >= 0 ? perChapter[at] : always).add(v);
  }
  return { order, perChapter, always };
}

/**
 * 게임이 장마다 다시 넣는 변수: 책장 변수(SHELF_VARS)와 접은 값(DERIVED_VARS, 결말.md 2절).
 * 탐색은 둘 다 그 변수를 읽는 장에서 참 · 거짓으로 갈라 본다(접은 값은 누적값으로 정해지지만, 두 값 모두 대본이 받아야 한다).
 */
function forkNames(route: RouteId): string[] {
  return [...SHELF_VARS[route].map((v) => v.name), ...DERIVED_VARS[route]];
}

/**
 * 장마다 「아직 읽힐 변수」. 이미 다 쓴 변수(1장의 할당량 결과 등)는 같은 상태를 합칠 때 무시한다.
 * 장이 아닌 매듭(엔딩 등)에서 읽는 변수는 언제나 살아 있다고 본다.
 * 책장 변수 · 접은 값은 게임이 이야기를 열 때 · 장이 시작될 때마다 다시 넣으므로 장 사이에 바뀔 수 있다 — 그 변수를 읽는 장에서만 센다.
 */
function liveness(json: string, route: RouteId): (chapter: string) => string[] {
  const { order, perChapter, always } = chapterReads(json, route);
  const shelf = new Set(forkNames(route).filter((v) => !always.has(v)));
  const cache = new Map<string, string[]>();
  return (chapter) => {
    let live = cache.get(chapter);
    if (!live) {
      const from = Math.max(0, order.indexOf(chapter));
      const set = new Set(always);
      for (let i = from; i < order.length; i++) for (const v of perChapter[i]) if (!shelf.has(v) || i === from) set.add(v);
      live = [...set].sort();
      cache.set(chapter, live);
    }
    return live;
  };
}

/**
 * 책장 변수(SHELF_VARS)를 읽는 장들. 탐색은 그 장이 시작될 때마다 켜짐 · 꺼짐 둘로 갈라 본다(다른 루트를 그 사이에 끝냈을 수 있다).
 * 장이 아닌 매듭(엔딩 등)에서도 읽으면 처음부터 모든 짝으로 시작한다(start).
 */
function shelfForks(json: string, route: RouteId): { start: string[]; at: Map<string, string[]> } {
  const { order, perChapter, always } = chapterReads(json, route);
  const start: string[] = [];
  const at = new Map<string, string[]>();
  for (const name of forkNames(route)) {
    if (always.has(name)) start.push(name);
    else
      order.forEach((ch, i) => {
        if (perChapter[i].has(name)) at.set(ch, [...(at.get(ch) ?? []), name]);
      });
  }
  return { start, at };
}

interface Exploration {
  /** 닿은 끝: 막 결산 id · prologue(프롤로그 · 외전 끝) · 엔딩 id */
  outcomes: Set<string>;
  /** 장마다 명대사 수(갈래별로 따로) — [장, 개수] */
  quoteCounts: Array<[string, number]>;
  unknownNames: string[];
  /** 갈래를 나눈 지점 수(같은 상태는 한 번만) */
  states: number;
  /** 들른 여정 노드 「지도:노드」 */
  journeyNodes: Set<string>;
  /** 뽑힌 사건 카드 「묶음:번호」 */
  cards: Set<string>;
  /** 대본이 이름 수첩에 새기는 이름 */
  names: Set<string>;
  /** 나온 줄(다른 눈을 본 뒤에만 보이는 줄을 찾는 데 쓴다) */
  texts: Set<string>;
  /** 차일 루트: 최종 엔딩에 닿았을 때 인연 변수(BOND_VAR 순서)의 최댓값 */
  bondMax: number[];
  errors: string[];
}

/** 인연은 더하고 빼기만 하고 대본이 읽지 않는다 — 갈림 지점 사이 구간의 증감으로 최종 엔딩까지의 최댓값을 잰다 */
const BOND_VARS = COMPANIONS.map((c) => BOND_VAR[c]);

/**
 * 모든 갈래(선택지 × 미니게임 결과 × 전투·디펜스전 결과 × 여정 지도 노드)를 끝까지 따라간다.
 * 같은 자리 · 같은 「아직 읽힐 변수」 · 같은 장의 명대사 수면 같은 상태로 보고 한 번만 따라간다.
 * (대본 약속: 로직에 방문 횟수를 쓰지 않는다 — main.ink 머리말)
 */
function exploreRoute(route: RouteId): Exploration {
  const json = ROUTES[route].json;
  const r = new StoryRunner(json);
  const liveAt = liveness(json, route);
  const out: Exploration = { outcomes: new Set(), quoteCounts: [], unknownNames: [], states: 0, journeyNodes: new Set(), cards: new Set(), names: new Set(), texts: new Set(), bondMax: BOND_VARS.map(() => -99), errors: [] };
  const bgm = new Set<string>([...BGM_KEYS, 'none']);
  const sfx = new Set<string>(SFX_KEYS);
  const fail = (msg: string) => out.errors.push(msg);
  const seen = new Set<string>();
  const tracksBonds = route === 'chail';
  const bonds = (): number[] => (tracksBonds ? BOND_VARS.map((v) => Number(r.getVar(v)) || 0) : []);
  /**
   * 인연의 최댓값: 인연은 더하고 빼기만 하고 대본이 읽지 않으므로, 합친 상태(갈림 지점) 사이의 한 구간에서 인연이 바뀌는 양은 늘 같다.
   * 구간마다 그 양을 적어 두고, 끝에서 처음부터 최종 엔딩까지 가장 긴 길을 인연마다 잰다.
   */
  const edges = new Map<string, Array<{ to: string; d: number[] }>>();
  const edge = (from: string, to: string, base: number[]) => {
    const d = bonds().map((v, i) => v - base[i]);
    const list = edges.get(from) ?? [];
    list.push({ to, d });
    edges.set(from, list);
  };
  const longest = (): number[] => {
    const memo = new Map<string, number[]>();
    const none = BOND_VARS.map(() => -1e9);
    const best = (node: string): number[] => {
      if (node === 'END') return BOND_VARS.map(() => 0);
      const got = memo.get(node);
      if (got) return got;
      memo.set(node, none);
      const v = [...none];
      for (const e of edges.get(node) ?? []) best(e.to).forEach((x, i) => (v[i] = Math.max(v[i], x + e.d[i])));
      memo.set(node, v);
      return v;
    };
    return best('START');
  };
  /** 지금 따라가는 갈래의 장(checkBeat 가 읽는다) */
  let current = '';
  // q = 지금 장의 명대사 수(-1 = 장이 이미 닫힘)
  // 책장에서 넣는 변수(다른 눈을 본 뒤의 줄, SHELF_VARS)는 그 변수를 읽는 장이 시작될 때마다 갈라진다
  const stack: Array<{ state: string; ch: string; q: number; from: string; base: number[] }> = [];
  const forks = shelfForks(json, route);
  for (let mask = 0; mask < 1 << forks.start.length; mask++) {
    const start = new StoryRunner(json);
    forks.start.forEach((v, i) => start.setVar(v, ((mask >> i) & 1) === 1));
    stack.push({ state: start.saveState(), ch: '', q: -1, from: 'START', base: BOND_VARS.map(() => 0) });
  }

  const checkBeat = (b: Beat) => {
    if (b.type === 'end' || b.type === 'choices') return;
    const t = b.tags;
    if (t.bg && !declared.has(t.bg)) fail(`그림 없음: ${t.bg}`);
    if (t.cg && t.cg !== 'none' && !declared.has(t.cg)) fail(`그림 없음: ${t.cg}`);
    if (t.bgm && !bgm.has(t.bgm)) fail(`음악 없음: ${t.bgm}`);
    if (t.sfx && !sfx.has(t.sfx)) fail(`소리 없음: ${t.sfx}`);
    if (b.type === 'line' && b.speaker?.id) {
      if (!declared.has(`portrait.${b.speaker.id}.base`)) fail(`초상화 없음: ${b.speaker.id}`);
      if (t.face && !declared.has(`portrait.${b.speaker.id}.${t.face}`)) fail(`표정 없음: ${b.speaker.id}.${t.face}`);
    }
    if (b.type !== 'command') return;
    const [id, varName] = b.args;
    switch (b.name) {
      case 'chapter':
      case 'chapter_end':
        if (CHAPTERS[id]?.route !== route) fail(`이 루트의 장이 아님: ${id}`);
        break;
      case 'minigame':
        if (!MINIGAMES[id]) fail(`미니게임 없음: ${id}`);
        for (const kv of b.args.slice(2)) {
          const [k, v] = kv.split('=');
          if (!/^\w+=\w+$/.test(kv)) fail(`돌려받는 값은 이름=변수: ${kv}`);
          else if (MINIGAMES[id]?.ins?.includes(k)) {
            if (r.getVar(v) === undefined) fail(`${id} 에 넘길 변수 없음: ${v}`);
          } else if (!MINIGAMES[id]?.outs?.[k]) fail(`${id} 가 돌려주지 않는 값: ${k}`);
        }
        break;
      case 'battle':
      case 'defense':
        if (!(b.name === 'battle' ? BATTLES : DEFENSES)[id]) fail(`${b.name} 없음: ${id}`);
        for (const kv of b.args.slice(2)) if (!/^\w+=\w+$/.test(kv)) fail(`넘기는 값은 이름=변수: ${kv}`);
        break;
      case 'journey':
        if (!JOURNEYS[id]) fail(`여정 지도 없음: ${id}`);
        else if (!JOURNEYS[id].nodes[String(r.getVar(varName))]) fail(`${varName} 가 ${id} 의 노드가 아님: ${String(r.getVar(varName))}`);
        break;
      case 'card':
        if (!DECKS[id]) fail(`사건 카드 묶음 없음: ${id}`);
        if (!varName || r.getVar(varName) === undefined) fail(`사건 카드를 받을 변수 없음: ${varName}`);
        break;
      case 'ending':
        if (ENDINGS[id]?.route !== route || ENDINGS[id].kind !== '이른 엔딩') fail(`엔딩 없음: ${id}`);
        break;
      case 'final': {
        // 최종 엔딩 · 진엔딩: 마지막 막의 결산 변수에 같은 이름을 넣고 나서(이어하기 · 「그 뒤의 일」이 읽는다)
        const act = actOf(current);
        if (ENDINGS[id]?.route !== route || (ENDINGS[id].kind !== '최종 엔딩' && ENDINGS[id].kind !== '진엔딩')) fail(`최종 엔딩 없음: ${id}`);
        else if (!act?.final || String(r.getVar(act.result)) !== id) fail(`@final 앞에 ${act?.result ?? '마지막 막'} = ${id} 가 없다 (${current})`);
        break;
      }
      case 'act_end':
      case 'end_trial':
        if (id && (ENDINGS[id]?.route !== route || !ENDINGS[id].kind.endsWith('결산'))) fail(`막 결산 없음: ${id}`);
        break;
      case 'name':
        if (!id || !isNameId(id)) fail(`이름 수첩에 없는 이름: ${id}`);
        out.names.add(id);
        break;
      case 'barracks':
        if (route !== 'hero' || !BARRACKS[id]) fail(`막사 없음: ${id}`);
        break;
      case 'interlude':
        if (!INTERLUDES[id]) fail(`막간 없음: ${id}`);
        if (!varName || r.getVar(varName) === undefined) fail(`막간을 받을 변수 없음: ${varName}`);
        break;
      case 'council':
        if (route !== 'maou' || !COUNCILS[id]) fail(`통치 결재 없음: ${id}`);
        if (!varName || r.getVar(varName) === undefined) fail(`결재를 받을 변수 없음: ${varName}`);
        for (const kv of b.args.slice(2)) if (!/^\w+=\w+$/.test(kv)) fail(`넘기는 값은 이름=변수: ${kv}`);
        break;
    }
  };

  /** 이 박자에서 갈라지는 방법들(없으면 null) */
  const branchesOf = (b: Beat): Array<() => void> | null => {
    if (b.type === 'choices') return b.choices.map((c) => () => r.choose(c.index));
    if (b.type !== 'command') return null;
    const [id, varName] = b.args;
    const setTo = (values: Array<number | string>) => values.map((v) => () => r.setVar(varName, v));
    if (b.name === 'minigame' && varName) {
      // 결과(0·1·2) × 돌려받는 값들(outs)의 모든 짝
      let combos: Array<Array<[string, number]>> = [0, 1, 2].map((x) => [[varName, x]]);
      for (const kv of b.args.slice(2)) {
        const [k, v] = kv.split('=');
        if (MINIGAMES[id]?.ins?.includes(k)) continue;
        const values = MINIGAMES[id]?.outs?.[k]?.values ?? [0];
        combos = combos.flatMap((c) => values.map((x): Array<[string, number]> => [...c, [v, x]]));
      }
      return combos.map((c) => () => c.forEach(([n, x]) => r.setVar(n, x)));
    }
    if ((b.name === 'battle' || b.name === 'defense') && varName) {
      const map = b.name === 'battle' ? BATTLES[id] : DEFENSES[id];
      return setTo(Object.keys(map?.results ?? { 1: '' }).map(Number));
    }
    if (b.name === 'journey') {
      const map = JOURNEYS[id];
      // 잠긴 노드(requires)도 고른다 — 대본이 스스로 막아야 한다
      const next = neighbors(map, String(r.getVar(varName)), []).map((n) => n.id);
      for (const n of next) out.journeyNodes.add(`${id}:${n}`);
      return setTo(next);
    }
    if (b.name === 'card' && varName) {
      // 게임은 저장본마다 섞인 순서로 겹치지 않게 뽑지만, 탐색은 어느 카드든 나올 수 있다고 본다
      const all = [...Array(DECKS[id]?.cards.length ?? 0).keys()];
      for (const i of all) out.cards.add(`${id}:${i}`);
      return setTo(all);
    }
    if (b.name === 'interlude' && varName && INTERLUDES[id]) return setTo(allMasks(INTERLUDES[id]));
    if (b.name === 'council' && varName && COUNCILS[id]) return setTo(councilMasks(COUNCILS[id]));
    return null;
  };

  while (stack.length) {
    const node = stack.pop()!;
    r.loadState(node.state);
    let { ch, q } = node;
    const { from, base } = node;
    for (let guard = 0; ; guard++) {
      if (guard > 3000) {
        fail(`끝나지 않는 갈래 (${ch})`);
        break;
      }
      current = ch;
      const b = r.next();
      checkBeat(b);
      if (b.type === 'line') out.texts.add(b.text);
      if (b.type === 'line' && 'quote' in b.tags) q += 1;
      if (b.type === 'command' && b.name === 'chapter') {
        ch = b.args[0];
        q = 0;
        // 이 장에서 읽는 책장 변수: 반대 값의 갈래를 따로 쌓는다
        for (const v of forks.at.get(ch) ?? []) {
          const snap = r.saveState();
          r.setVar(v, r.getVar(v) !== true);
          stack.push({ state: r.saveState(), ch, q, from, base });
          r.loadState(snap);
        }
      }
      if (b.type === 'command' && b.name === 'chapter_end') {
        out.quoteCounts.push([ch, q]);
        q = -1;
      }
      if (b.type === 'end') {
        if (q >= 0) out.quoteCounts.push([ch, q]);
        fail(`@act_end · @end_prologue · @ending · @final 없이 대본이 끝난다 (${ch})`);
        break;
      }
      const isActEnd = b.type === 'command' && (b.name === 'act_end' || b.name === 'end_trial');
      if (b.type === 'command' && (isActEnd || b.name === 'end_prologue' || b.name === 'ending' || b.name === 'final')) {
        // 막 끝은 결산 이름(@act_end act1_…)으로 센다
        out.outcomes.add(b.name === 'end_prologue' ? 'prologue' : (b.args[0] ?? 'act_end'));
        if (b.name === 'final' && tracksBonds) edge(from, 'END', base);
        if (q >= 0) out.quoteCounts.push([ch, q]);
        const act = isActEnd ? actOf(ch) : null;
        if (isActEnd && (!act || act.route !== route || (b.args[0] && ENDINGS[b.args[0]]?.kind !== act.kind))) fail(`막 결산이 이 막의 것이 아님: ${b.args[0]} (${ch})`);
        const tail = r.next();
        if (tail.type !== 'end') fail(`${b.name} 다음에 대본이 이어진다 (${ch})`);
        if (act?.next) {
          // 게임처럼 결산 화면 뒤에 다음 막의 첫 장으로 잇는다(StoryScene.finishAct)
          r.story.ChoosePathString(act.next);
          q = -1;
          continue;
        }
        break;
      }
      const branches = branchesOf(b);
      if (!branches) continue;
      const pos =
        b.type === 'choices'
          ? r.story.currentChoices.map((c) => c.pathStringOnChoice).join(',')
          : `${r.story.state.callStack.depth}:${r.story.state.currentPathString}`;
      const key = `${pos}|${ch}|${q}|${liveAt(ch).map((v) => JSON.stringify(r.getVar(v))).join(',')}`;
      if (tracksBonds) edge(from, key, base);
      if (seen.has(key)) break;
      seen.add(key);
      out.states += 1;
      const snap = r.saveState();
      const here = bonds();
      for (const apply of branches) {
        r.loadState(snap);
        apply();
        stack.push({ state: r.saveState(), ch, q, from: key, base: here });
      }
      break;
    }
  }
  if (tracksBonds) out.bondMax = longest();
  out.unknownNames = [...new Set(r.unknownNames)];
  return out;
}

/** 루트마다 한 번만 따라간다(여러 describe 가 같은 결과를 쓴다) */
const explored = new Map<RouteId, Exploration>();
function explore(route: RouteId): Exploration {
  let ex = explored.get(route);
  if (!ex) explored.set(route, (ex = exploreRoute(route)));
  return ex;
}

/**
 * 차일 루트: from 매듭에서 until 장이 시작될 때까지 모든 선택을 따라가, 큰 선택 변수 값마다 인연의 최댓값과 지나간 장을 모은다
 * (놀이 · 전투 결과는 1). 우회 갈래가 합류하는지, 거기서 얻는 것이 원작 길보다 높지 않은지 본다.
 */
function detourSpan(from: string, until: string, choice: string, bonds: string[]): Map<number, { bond: number[]; chapters: Set<string> }> {
  const best = new Map<number, { bond: number[]; chapters: Set<string> }>();
  const r = new StoryRunner(ROUTES.chail.json);
  r.story.ChoosePathString(from);
  const stack = [{ state: r.saveState(), chapters: [] as string[] }];
  while (stack.length) {
    const node = stack.pop()!;
    r.loadState(node.state);
    const chapters = [...node.chapters];
    for (let guard = 0; guard < 2000; guard++) {
      const b = r.next();
      if (b.type === 'command' && b.name === 'chapter') {
        if (b.args[0] === until) {
          const k = Number(r.getVar(choice));
          const got = best.get(k) ?? { bond: bonds.map(() => -99), chapters: new Set<string>() };
          bonds.forEach((v, i) => (got.bond[i] = Math.max(got.bond[i], Number(r.getVar(v)))));
          chapters.forEach((c) => got.chapters.add(c));
          best.set(k, got);
          break;
        }
        chapters.push(b.args[0]);
      }
      if (b.type === 'command' && (b.name === 'battle' || b.name === 'minigame') && b.args[1]) r.setVar(b.args[1], 1);
      if (b.type === 'command' && b.name === 'interlude' && b.args[1]) r.setVar(b.args[1], 0);
      if (b.type === 'choices') {
        const snap = r.saveState();
        for (const c of b.choices) {
          r.loadState(snap);
          r.choose(c.index);
          stack.push({ state: r.saveState(), chapters });
        }
        break;
      }
      if (b.type === 'end') break;
    }
  }
  return best;
}

describe('대본 형식', () => {
  it('「이름: 대사」를 말하는 사람과 대사로 나눈다', () => {
    expect(parseSpeaker('차일: 차일입니다.').speaker?.id).toBe('chail');
    expect(parseSpeaker('누군가: 이게 뭐야.').speaker).toEqual({ name: '누군가', id: null, color: '#bdb4a5' });
    expect(parseSpeaker('정령: 고마워요.').speaker?.id).toBe('soen');
    expect(parseSpeaker('무기다.').speaker).toBeNull();
    expect(parseSpeaker('그러니까: 아무개').unknownName).toBe('그러니까');
  });

  it('태그를 읽는다', () => {
    expect(parseTags(['bg: bg.village_ditch', ' quote ', 'face:smile'])).toEqual({ bg: 'bg.village_ditch', quote: '', face: 'smile' });
  });
});

describe.each([
  ['chail', null],
  ['arthur', 'prologue'],
  ['maou', null],
  ['hero', null],
  ['soen', 'prologue'],
  ['kardan', 'prologue'],
  ['gr', 'prologue'],
  ['sam', 'prologue'],
  ['dwik', 'prologue'],
  ['eiris', 'prologue'],
  ['baldric', 'prologue'],
  ['teo', 'prologue'],
] as const)('%s 루트 대본', (route, finish) => {
  const ex = explore(route);

  it('모든 갈래가 끝(1막 결산 · 프롤로그 끝 · 엔딩)에 닿고, 결산 · 엔딩 목록이 모두 나온다', () => {
    expect(ex.errors).toEqual([]);
    const endings = Object.entries(ENDINGS)
      .filter(([, e]) => e.route === route)
      .map(([id]) => id);
    expect([...ex.outcomes].sort()).toEqual([...(finish ? [finish] : []), ...endings].sort());
    expect(ex.states).toBeGreaterThan(route === 'chail' ? 20 : 4);
  });

  it('모르는 이름으로 말하는 줄이 없다', () => {
    expect(ex.unknownNames).toEqual([]);
  });

  it('대본이 이름 수첩에 새기는 이름(설계서 16.2)', () => {
    const expected: Record<RouteId, string[]> = {
      chail: [
        'arthur', 'baldric', 'bask', 'beno', 'berk', 'boy_soldier', 'brandt', 'deserter', 'dorin', 'dwik', 'eiris', 'gr', 'grab', 'gurt', 'hag', 'hashan', 'jorn', 'kardan', 'kvel', 'marde', 'mork', 'nera', 'nia', 'orban', 'osk', 'pei', 'roi', 'sam', 'sarai',
        'scattered', 'skal', 'soen', 'teo', 'ter', 'tobi', 'tun', 'twins', 'yan',
      ],
      arthur: ['kruk'],
      maou: ['boy_soldier', 'bron', 'gara', 'joa', 'kardan', 'linden', 'ter', 'valen'],
      hero: ['gert', 'hess', 'leon', 'odel', 'otto', 'fritz', 'sern', 'isolde', 'maren', 'beno', 'karak', 'baldric', 'teo', 'fin', 'boy_soldier'].sort(),
      soen: [],
      kardan: ['bernhard'],
      gr: ['karak', 'urga'],
      sam: ['young_master'],
      dwik: ['hag', 'kvel', 'marde', 'mira', 'skal', 'tun'],
      eiris: ['sam'],
      baldric: ['elder_envoy'],
      teo: ['fin'],
    };
    expect([...ex.names].sort()).toEqual(expected[route]);
  });

  it('원작을 옮긴 장은 명대사가 2~5개, 게임 오리지널 장은 5개 이하(설계서 5.1)', () => {
    const chapters = new Set(ex.quoteCounts.map(([ch]) => ch));
    expect([...chapters].sort()).toEqual(routeChapters(route).sort());
    for (const [ch, n] of ex.quoteCounts) {
      if (CHAPTERS[ch].original) expect(n, ch).toBeGreaterThanOrEqual(2);
      expect(n, ch).toBeLessThanOrEqual(5);
    }
  });
});

describe('차일 루트 대본', () => {
  const ex = explore('chail');

  it('인연의 최대치(game/bonds.ts BOND_MAX)는 대본을 최종 엔딩까지 따라가 잰 값이다', () => {
    expect(Object.fromEntries(COMPANIONS.map((c, i) => [c, ex.bondMax[i]]))).toEqual(BOND_MAX);
  });

  it('장은 모두 한 막에 속하고, 막 결산 변수와 다음 막의 첫 장이 대본에 있다(설계서 10.3)', () => {
    for (const ch of routeChapters('chail')) expect(Object.values(ACTS).filter((a) => a.chapters.includes(ch)).length, ch).toBe(1);
    for (const a of Object.values(ACTS)) {
      expect(a.chapters.every((ch) => CHAPTERS[ch]?.route === a.route)).toBe(true);
      expect(globalNames(ROUTES[a.route].json)).toContain(a.result);
      if (a.next) expect(CHAPTERS[a.next]?.route).toBe(a.route);
    }
  });

  it('여정 지도의 노드를 모두 대본이 받는다(지도가 속한 루트의 대본)', () => {
    for (const map of Object.values(JOURNEYS)) {
      const seen = explore(CHAPTERS[map.chapter].route).journeyNodes;
      for (const node of Object.keys(map.nodes)) {
        if (node === map.start) continue;
        expect(seen.has(`${map.id}:${node}`), `${map.id}:${node}`).toBe(true);
      }
    }
  });

  it('사건 카드는 묶음의 모든 카드가 어느 루트 어느 갈래에선가 나온다(설계서 16.8)', () => {
    const all = Object.entries(DECKS).flatMap(([id, d]) => d.cards.map((_, i) => `${id}:${i}`));
    const got = new Set((Object.keys(ROUTES) as RouteId[]).flatMap((r) => [...explore(r).cards]));
    expect([...got].sort()).toEqual(all.sort());
  });

  it('2막 우회 갈래는 다음 장에서 합류하고, 거기서 얻는 인연은 원작 길보다 높지 않다(2막 문서 3절)', () => {
    const dwik = detourSpan('ch14', 'ch15', 'c2_dwik', ['bond_dwik']);
    expect([...dwik.get(2)!.chapters]).toContain('ch14b');
    expect(dwik.get(2)!.bond[0]).toBeLessThan(dwik.get(1)!.bond[0]);
    const elf = detourSpan('ch16', 'ch17', 'c2_elf', ['bond_eiris', 'bond_sam']);
    expect([...elf.get(2)!.chapters]).toContain('ch16b');
    elf.get(2)!.bond.forEach((v, i) => expect(v).toBeLessThan(elf.get(1)!.bond[i]));
  });

  it('3막 전반: 우회 갈래는 합류하고(C4 의 에이리스 인연은 원작 길보다 낮다), 카르단 외전을 봐야 마지막 말을 듣는다(막별/3막전반.md 3절)', () => {
    const arthur = detourSpan('ch28', 'ch30', 'c4', ['bond_eiris', 'arthur_trust']);
    expect([...arthur.get(2)!.chapters]).toContain('ch28b');
    expect(arthur.get(2)!.bond[0]).toBeLessThan(arthur.get(1)!.bond[0]);
    expect(arthur.get(2)!.bond[1]).toBeLessThan(arthur.get(1)!.bond[1]);
    expect([...detourSpan('ch20', 'ch22', 'c3', []).get(2)!.chapters]).toContain('ch20b');
    /** 20장에서 뛰어들고, 두 번째 물음에서 빠져나가 B07 에 닿을 때까지 */
    const leap = (seenKardan: boolean) => {
      const r = new StoryRunner(ROUTES.chail.json);
      r.setVar('seen_kardan', seenKardan);
      r.story.ChoosePathString('ch20');
      let majors = 0;
      for (let i = 0; i < 400; i++) {
        const b = r.next();
        if (b.type === 'choices') r.choose(b.choices[b.major && majors++ === 0 ? 1 : 0].index);
        else if (b.type === 'command' && b.name === 'battle') return { words: r.getVar('kardan_words'), args: b.args };
      }
      return null;
    };
    expect(leap(true)).toEqual({ words: true, args: ['B07', 'b07', 'key=seen_kardan', 'skill=glove_skill'] });
    expect(leap(false)?.words).toBe(false);
  });

  it('카르단에게 원작대로 받아치면 「이름」이 오른다', () => {
    const r = new StoryRunner(ROUTES.chail.json);
    let b = r.next();
    while (b.type !== 'choices') b = r.next();
    expect(b.timed).toBeGreaterThan(0);
    const snap = r.saveState();
    const namesAfter = (index: number) => {
      r.loadState(snap);
      r.choose(index);
      for (let i = 0; i < 200; i++) {
        const n = r.next();
        if (n.type === 'command' && n.name === 'minigame') break;
      }
      return r.getVar('names');
    };
    expect(namesAfter(0)).toBe(1);
    expect(namesAfter(2)).toBe(0);
  });

  it('6장에서 남아도 바로 끝나지 않는다: 우회 갈래를 지나 8장으로 돌아오고, 한 번 더 남아야 「할당량」(설계서 4.1)', () => {
    const r = new StoryRunner(ROUTES.chail.json);
    let ch = '';
    /** 다음 큰 선택까지 간다(작은 선택은 첫째, 놀이 · 전투 결과는 1). 지나간 장을 돌려준다 */
    const toMajor = (): string[] => {
      const passed: string[] = [];
      for (let i = 0; i < 5000; i++) {
        const b = r.next();
        if (b.type === 'choices') {
          if (b.major) return passed;
          r.choose(b.choices[0].index);
        } else if (b.type === 'command') {
          if (b.name === 'chapter') passed.push((ch = b.args[0]));
          if ((b.name === 'minigame' || b.name === 'battle' || b.name === 'defense') && b.args[1]) r.setVar(b.args[1], 1);
          if (b.name === 'ending') return [...passed, `ending:${b.args[0]}`];
        } else if (b.type === 'end') break;
      }
      return passed;
    };
    toMajor();
    expect(ch).toBe('ch06');
    r.choose(1);
    expect(toMajor()).toEqual(['ch06b']);
    const second = r.saveState();
    r.choose(0);
    expect(toMajor()).toEqual(['ch08', 'ch09', 'ch10']);
    r.loadState(second);
    r.choose(1);
    expect(toMajor()).toEqual(['ending:quota']);
  });

  it('다른 눈의 줄은 그 루트를 끝내야 보인다(설계서 16.3)', () => {
    const songLine = (seenMaou: boolean) => {
      const r = new StoryRunner(ROUTES.chail.json);
      r.setVar('seen_maou', seenMaou);
      for (let i = 0; i < 400; i++) {
        const b = r.next();
        if (b.type === 'choices') r.choose(b.choices[0].index);
        else if (b.type === 'line' && b.text.includes('「왕이 홀로 선 밤」이었다')) return true;
        else if (b.type === 'command' && b.name === 'minigame') return false;
      }
      return false;
    };
    expect(songLine(false)).toBe(false);
    expect(songLine(true)).toBe(true);
    // 아서 외전을 본 사람의 줄도 어딘가의 갈래에 있다
    expect([...ex.texts].some((t) => t.includes('증표를 받아 본 사람'))).toBe(true);
  });

  it('4막 동료 이탈: 두 번 밀어낸 사람이 떠나되 샘 → 에이리스 → 드위크 차례로 한 사람만, 그 외전을 봤으면 다시 부를 수 있다(막별/4막.md 4절)', () => {
    /** 58장부터 4막 끝까지(선택은 첫째, 놀이 · 전투 결과는 1, 여정은 노인 → 물웅덩이 → 갈림 어귀) */
    const leftAfter = (vars: Record<string, number | boolean>) => {
      const r = new StoryRunner(ROUTES.chail.json);
      for (const [k, v] of Object.entries(vars)) r.setVar(k, v);
      r.story.ChoosePathString('ch58');
      const road = ['elder', 'pool', 'fork'];
      for (let i = 0; i < 5000; i++) {
        const b = r.next();
        if (b.type === 'choices') r.choose(b.choices[0].index);
        else if (b.type === 'command' && b.name === 'journey') r.setVar(b.args[1], road.shift()!);
        else if (b.type === 'command' && (b.name === 'minigame' || b.name === 'battle') && b.args[1]) r.setVar(b.args[1], 1);
        else if (b.type === 'command' && b.name === 'act_end') return r.getVar('left');
        else if (b.type === 'end') break;
      }
      return null;
    };
    expect(leftAfter({})).toBe(0);
    expect(leftAfter({ push_dwik: 2 })).toBe(1);
    expect(leftAfter({ push_dwik: 2, push_eiris: 2 })).toBe(2);
    expect(leftAfter({ push_dwik: 2, push_eiris: 2, push_sam: 2 })).toBe(3);
    expect(leftAfter({ push_sam: 2, seen_sam: true })).toBe(0);
  });

  it('5막: 아서를 두 번 밀어내면 77장에서 떠나고, 끝까지 따르면 소엔 곁에 두 번 있었어야 두 번째 물음이 온다(막별/5막.md 5절)', () => {
    /** 67장부터 5막 끝까지. want 에 든 말이 있는 선택지를 고르고(없으면 첫째), 여정은 네 문을 차례로 */
    const run = (want: string[]) => {
      const r = new StoryRunner(ROUTES.chail.json);
      r.story.ChoosePathString('ch67');
      const road = ['elf', 'grove', 'dwarf', 'grove', 'water', 'grove', 'orc', 'north'];
      for (let i = 0; i < 5000; i++) {
        const b = r.next();
        if (b.type === 'choices') {
          const k = b.choices.findIndex((c) => want.some((w) => c.text.includes(w)));
          r.choose(b.choices[Math.max(0, k)].index);
        } else if (b.type === 'command' && b.name === 'journey') r.setVar(b.args[1], road.shift()!);
        else if (b.type === 'command' && (b.name === 'minigame' || b.name === 'battle') && b.args[1]) r.setVar(b.args[1], 1);
        else if (b.type === 'command' && (b.name === 'act_end' || b.name === 'ending')) return { end: String(b.args[0]), arthur: r.getVar('arthur_left') };
        else if (b.type === 'end') break;
      }
      return null;
    };
    expect(run(['혼자 삼키죠', '왜 이제야'])?.arthur).toBe(true);
    expect(run([])?.arthur).toBe(false);
    expect(run(['아무것도 묻지', '먼저 잔다', '물러서 둔다'])?.end).toBe('king_hand');
    expect(run(['곁에 앉는다', '아무것도 묻지', '놓는다'])?.end).toBe('king_hand');
    const rescued = run(['곁에 앉는다', '아무것도 묻지', '손을 잡는다']);
    expect(rescued?.end).not.toBe('king_hand');
  });
});

describe('사건 카드 뽑기(설계서 16.8)', () => {
  it('한 묶음 안에서는 겹치지 않고, 같은 변수는 다시 뽑아도 같은 카드, 저장본마다 순서가 다르다', () => {
    const n = DECKS.town.cards.length;
    const drawn: string[] = [];
    const got = ['a', 'b', 'c', 'd', 'e'].map((v) => drawCard(1234, 'town', drawn, v));
    expect(new Set(got).size).toBe(n);
    expect(drawCard(1234, 'town', drawn, 'b')).toBe(got[1]);
    expect(drawn).toEqual(['a', 'b', 'c', 'd', 'e']);
    const orders = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => deckOrder(seed, 'town').join()));
    expect(orders.size).toBeGreaterThan(3);
  });
});

describe('막간 「하루 쓰기」(설계서 16.10)', () => {
  it('칸을 다 채우는 고르기만 갈래가 되고, 낮 일은 낮 칸에 저녁 일은 저녁 칸에만, 같은 일은 한 번', () => {
    const def = INTERLUDES.I01;
    const masks = allMasks(def);
    // 낮 넷 중 둘(6) × 저녁 셋 중 둘(3)
    expect(masks).toHaveLength(18);
    const bits = (when: string, m: number) => def.activities.filter((a) => a.when === when && m & a.bit).length;
    for (const m of masks) expect([bits('day', m), bits('night', m)]).toEqual([2, 2]);
  });
});

describe('선택의 흔적(설계서 16.1)', () => {
  it('장에서 움직인 수치만, 숫자 없이 방향으로 말한다', () => {
    const d = statDelta({ hand: 2, king: 0, names: 4 }, { hand: 1, king: 1, names: 2 });
    expect(d).toEqual({ hand: 1, king: -1, names: 2 });
    expect(traceLines('chail', d)).toEqual(['손이 여는 쪽으로 기울었다', '따르는 마음이 굳었다', '부를 이름이 늘었다']);
    expect(traceLines('maou', { hand: -1, king: 1, names: 0 })).toEqual(['짓누르는 손이 무거워졌다', '움켜쥔 것을 조금 내려놓았다']);
    // 장의 시작 기록이 없으면(옛 저장본) 아무것도 말하지 않는다
    expect(traceLines('chail', statDelta({ hand: 3, king: 1, names: 5 }, null))).toEqual([]);
  });
});

describe('저장과 이어하기', () => {
  it('저장한 상태에서 다시 열면 같은 다음 박자가 나온다', () => {
    const json = ROUTES.chail.json;
    const a = new StoryRunner(json);
    for (let i = 0; i < 12; i++) a.next();
    const state = a.saveState();
    const expected = a.next();
    const b = new StoryRunner(json, state);
    expect(b.next()).toEqual(expected);
  });

  it('장 지문은 고친 장(과 그 장에서 닿는 결산 · 이른 엔딩)에서만 바뀌고, 새 매듭을 붙여도 그대로다(설계서 15.2)', () => {
    const json = ROUTES.chail.json;
    const edit = (change: (named: Record<string, unknown[]>) => void) => {
      const o = JSON.parse(json) as { root: unknown[] };
      change(o.root[o.root.length - 1] as Record<string, unknown[]>);
      return JSON.stringify(o);
    };
    const before = Object.fromEntries(routeChapters('chail').map((ch) => [ch, chapterPrint(json, ch)]));
    const changed = (other: string) => routeChapters('chail').filter((ch) => chapterPrint(other, ch) !== before[ch]);
    expect(new Set(Object.values(before)).size).toBe(routeChapters('chail').length);
    expect(changed(edit((n) => n.ch05.unshift('^고친 줄', '\n')))).toEqual(['ch05']);
    expect(changed(edit((n) => n.act1_tally.unshift('^고친 줄', '\n')))).toEqual(['ch11']);
    expect(changed(edit((n) => n.end_quota.unshift('^고친 줄', '\n')))).toEqual(['ch06b']);
    expect(changed(edit((n) => (n.act2_new = ['^새 막', '\n', 'done', null])))).toEqual([]);
  });

  it('장을 처음부터 다시 하면 그 장이 시작될 때의 변수로 돌아간다', () => {
    const json = ROUTES.chail.json;
    const r = new StoryRunner(json);
    let start: ReturnType<typeof snapVars> | null = null;
    for (let i = 0; i < 2000 && !start; i++) {
      const b = r.next();
      if (b.type === 'choices') r.choose(b.choices[0].index);
      else if (b.type === 'command' && b.name === 'chapter' && b.args[0] === 'ch02') start = snapVars(json, r);
      else if (b.type === 'command' && b.name === 'minigame' && b.args[1]) r.setVar(b.args[1], 2);
    }
    expect(start).not.toBeNull();
    expect(Object.keys(start!)).toEqual(expect.arrayContaining(['hand', 'act1', 'mg_saved', 'seen_maou']));
    expect(start!.mg_quota).toBe(2);
    r.setVar('hand', 9);
    const again = restartChapter(json, 'ch02', { ...start!, gone_var: 3 });
    const first = again.next();
    expect(first.type === 'command' && first.name === 'chapter' ? first.args[0] : null).toBe('ch02');
    expect(snapVars(json, again)).toEqual(start);
  });
});
