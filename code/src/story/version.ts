import { CHAPTERS } from './routes';
import { hashText, StoryRunner } from './runner';

/**
 * 저장본 버전 관리(설계서 15.2): 업데이트로 대본이 고쳐져도 옛 저장본이 엉뚱한 자리에서 이어지지 않게 한다.
 *  - 장 지문 = 그 장 매듭 + 거기서 닿는 「장이 아닌」 매듭(결산 · 이른 엔딩 · 함수)의 내용 해시.
 *    다른 장이나 새 막을 덧붙이는 업데이트는 지문을 바꾸지 않으므로, 고친 장에 있던 저장본만 영향을 받는다.
 *  - 지문이 달라졌으면 그 장의 처음부터: 장이 시작될 때 적어 둔 대본 변수로 되돌리고 장 매듭으로 간다.
 */
export type VarValue = number | string | boolean;
export type VarSnap = Record<string, VarValue>;

/** 장이 시작될 때의 대본 변수(@chapter 명령에서 적는다) */
export interface ChapterStart {
  chapter: string;
  vars: VarSnap;
}

type Json = unknown;

interface Parsed {
  named: Record<string, Json>;
  prints: Map<string, number>;
}

let cache: { json: string; parsed: Parsed } | null = null;

function parse(json: string): Parsed {
  if (cache?.json !== json) {
    const root = (JSON.parse(json) as { root: Json[] }).root;
    const named = (root[root.length - 1] ?? {}) as Record<string, Json>;
    cache = { json, parsed: { named, prints: new Map() } };
  }
  return cache.parsed;
}

const DIVERT_KEYS = ['->', 'f()', '->t->', '*', '^->'];

/** 매듭 안에서 절대 경로로 가리키는 매듭 이름들(「.^」로 시작하는 상대 경로와 변수 divert 는 뺀다) */
function targets(node: Json, out: Set<string>): void {
  if (Array.isArray(node)) {
    for (const it of node) targets(it, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const o = node as Record<string, Json>;
  for (const k of DIVERT_KEYS) {
    const t = o[k];
    if (typeof t === 'string' && !t.startsWith('.') && o.var !== true) out.add(t.split('.')[0]);
  }
  for (const v of Object.values(o)) targets(v, out);
}

export function hasKnot(json: string, knot: string): boolean {
  return knot in parse(json).named;
}

/** 장 지문. 없는 장이면 0 */
export function chapterPrint(json: string, chapter: string): number {
  const p = parse(json);
  const known = p.prints.get(chapter);
  if (known !== undefined) return known;
  if (!(chapter in p.named)) return 0;
  const knots = [chapter];
  for (let i = 0; i < knots.length; i++) {
    const found = new Set<string>();
    targets(p.named[knots[i]], found);
    for (const k of found) if (k in p.named && !CHAPTERS[k] && !knots.includes(k)) knots.push(k);
  }
  const print = hashText(knots.map((k) => `${k}=${JSON.stringify(p.named[k])}`).join('\n'));
  p.prints.set(chapter, print);
  return print;
}

/** 대본의 전역 변수 이름(main.ink 의 VAR) */
export function globalNames(json: string): string[] {
  const names: string[] = [];
  const walk = (node: Json) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') {
      const o = node as Record<string, Json>;
      if (typeof o['VAR='] === 'string') names.push(o['VAR=']);
      for (const v of Object.values(o)) walk(v);
    }
  };
  walk(parse(json).named['global decl']);
  return names;
}

export function snapVars(json: string, runner: StoryRunner): VarSnap {
  const vars: VarSnap = {};
  for (const name of globalNames(json)) {
    const v = runner.getVar(name);
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') vars[name] = v;
  }
  return vars;
}

/** 새 대본에서 그 장의 처음으로 간다. 지금 대본에 있는 변수만 되돌린다 */
export function restartChapter(json: string, chapter: string, vars: VarSnap | null): StoryRunner {
  const r = new StoryRunner(json);
  for (const [name, v] of Object.entries(vars ?? {})) {
    if (r.story.variablesState.GlobalVariableExistsWithName(name)) r.setVar(name, v);
  }
  r.story.ChoosePathString(chapter);
  return r;
}
