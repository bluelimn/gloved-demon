import { josa } from '../ui/josa';
import { allies, dist, getUnit, isOpen, markAt, onBoard, posKey, reach, same } from './board';
import { applyEvent, executeEnemies, planEnemies, rollEvent, spawnItem, type EventRule, type ItemRule } from './enemy';
import { Ctx, LUCK, pickUp, syncCarried, type Source } from './rules';
import { checkSkill, isValidTarget, resolveSkill, SKILLS, skillsOf, targetsFor, type SkillCheck, type SkillMeta, type Target } from './skills';
import { maouNewRound } from './maou';
import {
  PROPS,
  type BattleKind,
  type BattleResult,
  type BattleState,
  type ChallengeCheck,
  type Difficulty,
  type Fx,
  type MaouState,
  type Mark,
  type Pos,
  type PropKind,
  type SkillId,
  type Terrain,
  type Unit,
} from './types';

/** 전투판 정의(maps.ts). 칸은 글자 한 자씩: rows[y][x] */
export interface MapDef {
  id: string;
  name: string;
  kind: BattleKind;
  /** 원작 장·장소(화면 위에 작게) */
  place: string;
  backdrop: string;
  bgm: string;
  objective: string;
  /** 칸 글자들. 대본에서 넘어온 값에 따라 판이 달라지면 함수로(B07: 카르단 외전을 봤으면 수문이 출구) */
  rows: string[] | ((extra: Record<string, number>) => string[]);
  units: (extra: Record<string, number>) => UnitSpec[];
  /** 이 턴까지 끝내야 한다(돌파전) */
  maxRounds?: number;
  /** 이만큼 안에 끝내면 칭찬(퍼즐) */
  par?: number;
  events?: EventRule;
  items?: ItemRule;
  /** 처음 하는 사람에게 보이는 안내(차례로, 끝나면 다음 것) */
  hints?: Array<{ text: string; done: (s: BattleState) => boolean }>;
  /** 이기면 대본으로 넘어가는 결과 번호와 그 이름(흐름도·기록용). 예: B01 1 = 탈출, 2 = 원작의 길 */
  results: Record<number, string>;
  /** 이기고 지는 조건. when = 행동 직후 · 아군 턴 끝(적이 움직이기 전) · 턴 끝 */
  check: (s: BattleState, when: 'action' | 'playerEnd' | 'roundEnd', c: Ctx) => BattleResult | null;
  /** 지금 목표 진행(화면 오른쪽) */
  progress?: (s: BattleState) => string;
  /** 증원 물결: 그 턴이 시작될 때 나타난다(한 턴 전에 판에 예고) */
  waves?: Array<{ round: number; units: UnitSpec[] }>;
  /** 버팀이 꺾인 적이 물러나지 않고 달아난다(쫓아 벨 수 있다) */
  flee?: boolean;
  /** 체력이 0이 된 적이 쓰러진다(목숨을 앗는 싸움, 전공 증표) */
  lethal?: boolean;
  /** 도전 과제 2개(설계서 16.6): 이기면 별 1, 과제마다 별 1. s.result 는 이미 정해져 있다 */
  challenges?: Array<{ text: string; ok: (s: BattleState) => boolean }>;
  /** 물이 차오르는 칸(T03): 그 턴이 끝날 때 물이 된다(한 턴 전에 예고, 난이도와 상관없이). kind = collapse 면 무너진다(H11 둑) */
  flood?: Array<{ round: number; tiles: Pos[]; kind?: 'flood' | 'collapse' }>;
  /** 판 중간에 나타날 수 있는 말(명령으로 불려 오는 기병 · 눈 없는 것 등). 그림을 미리 불러 둔다 */
  tokens?: string[];
  /** 넘어진 적이 일어나기까지의 턴(없으면 1). 예: B04 「이야기」 = 2 */
  stayDown?: Partial<Record<Difficulty, number>>;
  /** 숨은 예고(설계서 6.11 「칸 숨김」): 이 턴까지 적이 칠 칸을 숨긴다. 대본에서 넘어온 값으로 정한다 */
  hideIntents?: (extra: Record<string, number>) => number;
  /** 전공 증표 줄(오른쪽 판). 없으면 아서 외전의 「3개부터 일격 +1」 */
  tokenText?: string;
  /** 소환 지휘전(마왕 루트): 처음 마력 · 셈 단계 · 장막 등. 대본에서 넘어온 값(결재 · 셈 목록)으로 정한다 */
  maou?: (extra: Record<string, number>) => MaouState;
  /** 판의 처음 표시값(예: 소리 난 칸 noiseX · noiseY — 처음부터 어딘가로 걷는 적) */
  flags?: (extra: Record<string, number>) => Record<string, number>;
}

export type UnitSpec = Pick<Unit, 'id' | 'name' | 'side' | 'token' | 'color' | 'pos' | 'hp' | 'move' | 'skills'> &
  Partial<Pick<Unit, 'ai' | 'maxMorale' | 'carryable' | 'vip' | 'item' | 'carriedBy' | 'moved' | 'acted' | 'fleeing' | 'untouchable' | 'gimmick' | 'tied' | 'bonus' | 'brittle' | 'undead' | 'hidden' | 'big' | 'weak' | 'summoned' | 'flier' | 'armored' | 'scarring' | 'lured'>> & {
    /** 처음 체력이 최대보다 낮다(다친 채로 시작) */
    maxHp?: number;
  };

export interface BattleOptions {
  difficulty: Difficulty;
  seed?: number;
  /** 대본에서 넘어오는 값(예: B02 의 늙은 전사 수) */
  extra?: Record<string, number>;
}

interface Cell {
  terrain: Terrain;
  mark?: Mark;
  prop?: PropKind;
}

export const LEGEND: Record<string, Cell> = {
  '.': { terrain: 'ground' },
  ',': { terrain: 'grass' },
  ':': { terrain: 'stone' },
  '#': { terrain: 'wall' },
  '~': { terrain: 'water' },
  o: { terrain: 'pit' },
  '=': { terrain: 'bridge' },
  T: { terrain: 'ground', mark: 'target' },
  E: { terrain: 'ground', mark: 'exit' },
  r: { terrain: 'ground', mark: 'roof' },
  n: { terrain: 'ground', mark: 'tent' },
  L: { terrain: 'ground', prop: 'log' },
  C: { terrain: 'ground', prop: 'cart' },
  P: { terrain: 'ground', prop: 'plank' },
  W: { terrain: 'ground', prop: 'wheel' },
  F: { terrain: 'ground', prop: 'firewood' },
  B: { terrain: 'ground', prop: 'barrel' },
  R: { terrain: 'ground', prop: 'rock' },
  D: { terrain: 'ground', prop: 'debris' },
  H: { terrain: 'grass', prop: 'bush' },
  N: { terrain: 'ground', mark: 'tent', prop: 'tent' },
  U: { terrain: 'stone', prop: 'pulley' },
  h: { terrain: 'stone', mark: 'hook' },
  K: { terrain: 'ground', prop: 'orecart' },
  M: { terrain: 'stone', prop: 'crowd' },
  A: { terrain: 'stone', prop: 'dais' },
  // 3막 후반: S 녹슨 수문 · V 광차 · Q 맞물린 돌(핵심 돌) · Z 짐 더미
  S: { terrain: 'stone', prop: 'sluice' },
  V: { terrain: 'stone', prop: 'minecart' },
  Q: { terrain: 'stone', prop: 'keystone' },
  Z: { terrain: 'ground', prop: 'stack' },
  // 4막: m 진창 · w 빛의 결계 칸 · J 굄돌 · X 서리 낀 수레 · Y 단단한 궤짝 더미 · g 자갈 비탈
  m: { terrain: 'ground', mark: 'mud' },
  w: { terrain: 'stone', mark: 'ward' },
  J: { terrain: 'ground', prop: 'wedge' },
  X: { terrain: 'ground', prop: 'frostcart' },
  Y: { terrain: 'ground', prop: 'crates' },
  g: { terrain: 'ground', prop: 'gravel' },
  // 마왕 루트: O 소환진(보랏빛 원)
  O: { terrain: 'stone', mark: 'circle' },
  // 5막: I 굵은 빗장(B19) · G 무쇠 문짝(B20)
  I: { terrain: 'stone', prop: 'bar' },
  G: { terrain: 'ground', prop: 'door' },
  // 6막: k 보급 수레(B21) · q 보루의 돌벽(B24) · d 흙더미(B23)
  k: { terrain: 'ground', prop: 'supplycart' },
  q: { terrain: 'stone', prop: 'keepwall' },
  d: { terrain: 'ground', prop: 'mound' },
};

/** 이 판의 칸 글자들(대본 값에 따라 달라질 수 있다) */
export function mapRows(map: MapDef, extra: Record<string, number> = {}): string[] {
  return typeof map.rows === 'function' ? map.rows(extra) : map.rows;
}

export function createState(map: MapDef, opts: BattleOptions): BattleState {
  const rows = mapRows(map, opts.extra);
  const h = rows.length;
  const w = rows[0].length;
  const s: BattleState = {
    mapId: map.id,
    kind: map.kind,
    w,
    h,
    terrain: [],
    marks: [],
    units: [],
    props: [],
    items: [],
    round: 1,
    phase: 'player',
    intents: [],
    nextEvent: null,
    seed: (opts.seed ?? 1) >>> 0,
    difficulty: opts.difficulty,
    undoLeft: undoPerRound(map.kind, opts.difficulty),
    shoutUsed: false,
    momentum: 0,
    tokens: 0,
    flee: !!map.flee,
    lethal: !!map.lethal,
    wavesLeft: (map.waves ?? []).map((_, i) => i),
    stones: [],
    downTurns: map.stayDown?.[opts.difficulty] ?? 1,
    hideIntentsUntil: map.hideIntents?.(opts.extra ?? {}) ?? 0,
    flags: { ...(map.flags?.(opts.extra ?? {}) ?? {}) },
    maou: map.maou?.(opts.extra ?? {}),
    stats: { maxChain: 0, allyDamage: 0, knockdowns: 0, fell: 0, slain: 0, spared: 0, cutFleeing: 0, undos: 0 },
    result: null,
    nextPropId: 1,
  };
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`${map.id}: ${y}번째 줄 길이가 다르다`);
    [...row].forEach((ch, x) => {
      const cell = LEGEND[ch];
      if (!cell) throw new Error(`${map.id}: 모르는 칸 글자 「${ch}」`);
      s.terrain.push(cell.terrain);
      s.marks.push(cell.mark ?? null);
      if (cell.prop) s.props.push({ id: s.nextPropId++, kind: cell.prop, pos: { x, y }, hp: PROPS[cell.prop].hp, raised: false });
    });
  });
  for (const spec of map.units(opts.extra ?? {})) s.units.push(makeUnit(spec));
  // 처음부터 업혀 있는 사람(T02 도린)
  for (const u of s.units) {
    if (!u.carriedBy) continue;
    const carrier = s.units.find((c) => c.id === u.carriedBy);
    if (!carrier) throw new Error(`${map.id}: ${u.id} 를 업은 ${u.carriedBy} 가 없다`);
    carrier.carrying = u.id;
    u.pos = { ...carrier.pos };
  }
  return s;
}

function makeUnit(spec: UnitSpec): Unit {
  const { maxHp, ...rest } = spec;
  return {
    ...rest,
    pos: { ...spec.pos },
    maxHp: maxHp ?? spec.hp,
    morale: spec.maxMorale,
    down: false,
    bound: 0,
    rooted: false,
    blind: false,
    item: spec.item ?? null,
    carrying: null,
    carriedBy: spec.carriedBy ?? null,
    moved: spec.moved ?? false,
    acted: spec.acted ?? false,
    cd: {},
    gone: null,
  };
}

/** 증원이 나올 칸: 정한 칸이 막혀 있으면 가장 가까운 빈칸 */
function spawnSpot(s: BattleState, want: Pos): Pos | null {
  if (isOpen(s, want)) return want;
  let best: Pos | null = null;
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const p = { x, y };
      if (!isOpen(s, p)) continue;
      if (!best || dist(p, want) < dist(best, want) || (dist(p, want) === dist(best, want) && p.y * s.w + p.x < best.y * s.w + best.x)) best = p;
    }
  return best;
}

/** 판 중간에 한 사람을 세운다(장군의 명령 · 판의 사건). exact 면 그 칸이 비어 있을 때만 */
export function spawnUnit(c: Ctx, spec: UnitSpec, exact = false): Unit | null {
  const s = c.s;
  if (s.units.some((u) => u.id === spec.id)) return null;
  const at = exact ? (isOpen(s, spec.pos) ? spec.pos : null) : spawnSpot(s, spec.pos);
  if (!at) return null;
  const u = makeUnit({ ...spec, pos: at });
  s.units.push(u);
  c.emit({ t: 'reinforce', ids: [u.id] });
  return u;
}

export interface SkillView {
  id: SkillId;
  meta: SkillMeta;
  check: SkillCheck;
}

/** 턴마다 되돌리기 횟수. 연습판(튜토리얼)은 난이도와 상관없이 마음껏 */
export function undoPerRound(kind: BattleKind, difficulty: Difficulty): number {
  return kind === 'tutorial' ? 99 : LUCK.undo[difficulty];
}

/** 별(설계서 16.6): 이기면 1, 도전 과제마다 1 */
export function starsOf(map: MapDef, s: BattleState): { stars: number; checks: ChallengeCheck[] } {
  const checks = (map.challenges ?? []).map((ch) => ({ text: ch.text, ok: ch.ok(s) }));
  return { stars: 1 + checks.filter((c) => c.ok).length, checks };
}

/**
 * 전투 한 판. 화면은 이것의 메서드를 부르고, 돌려받은 Fx 를 차례로 그린 뒤 상태(s)를 다시 읽는다.
 * 한 턴: [적이 움직이고 예고] → [아군이 한 명씩 이동 + 행동] → [턴 끝: 예고대로 실행 → 판 사건] → 다음 턴
 */
export class Battle {
  s: BattleState;
  /** 처음 판을 펼칠 때 일어난 일(첫 예고 등) */
  readonly opening: Fx[];
  private history: string[] = [];
  private lastActor: string | null = null;

  constructor(
    readonly map: MapDef,
    readonly opts: BattleOptions,
  ) {
    this.s = createState(map, opts);
    const c = this.ctx('enemy', ['open']);
    planEnemies(c);
    this.warnEvent(c);
    this.opening = c.fx;
  }

  private ctx(source: Source, key: Array<string | number>): Ctx {
    return new Ctx(this.s, source, key, this.s.kind === 'breakthrough');
  }

  get done(): boolean {
    return this.s.phase === 'done';
  }

  unit(id: string): Unit {
    return getUnit(this.s, id);
  }

  /** 아직 할 일이 남은 아군(움직이지도 기술을 쓰지도 못하는 사람 · 뿌리에 묶인 사람은 빼고) */
  ready(): Unit[] {
    return allies(this.s).filter((u) => onBoard(u) && !u.acted && !u.tied && (u.move > 0 || u.skills.length > 0 || !!u.item));
  }

  /** 행동을 쓰지 않는 기술(소환 등)을 지금 쓸 수 있나 — 행동한 뒤에도 고를 수 있다 */
  hasFree(id: string): boolean {
    const u = this.unit(id);
    return u.side === 'ally' && onBoard(u) && skillsOf(u).some((sk) => SKILLS[sk].free && sk !== 'shout' && checkSkill(this.s, u, sk).ok);
  }

  canMove(id: string): boolean {
    const u = this.unit(id);
    return this.s.phase === 'player' && u.side === 'ally' && onBoard(u) && !u.moved && !u.acted && !u.tied;
  }

  /** 갈 수 있는 칸과 길(제자리는 빼고) */
  moves(id: string): Map<string, Pos[]> {
    if (!this.canMove(id)) return new Map();
    const u = this.unit(id);
    const m = reach(this.s, u, u.move);
    m.delete(posKey(u.pos));
    return m;
  }

  move(id: string, to: Pos): Fx[] {
    const path = this.moves(id).get(posKey(to));
    if (!path) throw new Error(`${id}: 갈 수 없는 칸 ${posKey(to)}`);
    this.snapshot(id);
    const u = this.unit(id);
    const c = this.ctx('player', [id, 'move', to.x, to.y]);
    u.pos = { ...to };
    u.moved = true;
    syncCarried(this.s, u);
    c.emit({ t: 'move', id, path });
    pickUp(c, u);
    this.after(c, 'action');
    return c.fx;
  }

  skills(id: string): SkillView[] {
    const u = this.unit(id);
    return skillsOf(u).map((sk) => ({ id: sk, meta: SKILLS[sk], check: checkSkill(this.s, u, sk) }));
  }

  targets(id: string, skill: SkillId): Target[] {
    const u = this.unit(id);
    return checkSkill(this.s, u, skill).ok ? targetsFor(this.s, u, skill) : [];
  }

  /** 미리보기: 운을 빼고(문양·강타·빗나감 없이) 돌려 본 결과. 상태는 바뀌지 않는다. */
  preview(id: string, skill: SkillId, at: Pos, to?: Pos): Fx[] {
    const copy = JSON.parse(JSON.stringify(this.s)) as BattleState;
    const c = new Ctx(copy, 'player', [id, skill], copy.kind === 'breakthrough', true);
    resolveSkill(c, getUnit(copy, id), skill, at, to);
    return c.fx;
  }

  act(id: string, skill: SkillId, at: Pos, to?: Pos): Fx[] {
    const u = this.unit(id);
    if (!checkSkill(this.s, u, skill).ok || !isValidTarget(this.s, u, skill, at, to)) {
      throw new Error(`${id}: ${skill} 을(를) 거기에 쓸 수 없다`);
    }
    this.snapshot(id);
    const c = this.ctx('player', [id, skill, at.x, at.y, to?.x ?? '-', to?.y ?? '-']);
    resolveSkill(c, u, skill, at, to);
    this.after(c, 'action');
    return c.fx;
  }

  /** 행동하지 않고 이 인물의 차례를 끝낸다 */
  wait(id: string): void {
    const u = this.unit(id);
    if (u.acted) return;
    this.snapshot(id);
    u.moved = true;
    u.acted = true;
  }

  canUndo(): boolean {
    return this.s.phase === 'player' && this.history.length > 0 && this.s.undoLeft > 0;
  }

  /** 마지막 한 명이 한 일(이동 + 행동)을 되돌린다 */
  undo(): boolean {
    if (!this.canUndo()) return false;
    const left = this.s.undoLeft;
    const undos = this.s.stats.undos + 1;
    this.s = JSON.parse(this.history.pop()!) as BattleState;
    this.s.undoLeft = left - 1;
    this.s.stats.undos = undos;
    this.lastActor = null;
    return true;
  }

  private snapshot(id: string): void {
    if (this.lastActor === id) return;
    this.history.push(JSON.stringify(this.s));
    this.lastActor = id;
  }

  /** 턴 끝: 예고된 공격 → 판 사건 → 승패 → 다음 턴 계획 */
  endTurn(): Fx[] {
    if (this.s.phase !== 'player') return [];
    const c = this.ctx('enemy', ['end']);
    this.after(c, 'playerEnd');
    if (this.done) return c.fx;
    // 지난 턴의 멈칫(기믹)은 이번 턴에 이미 치렀다. 적 차례에 새로 맞으면 다음 턴에 다시 움직이지 못한다
    for (const u of allies(this.s)) u.rooted = false;
    executeEnemies(c);
    if (this.s.nextEvent) {
      applyEvent(c, this.s.nextEvent);
      this.s.nextEvent = null;
    }
    this.after(c, 'roundEnd');
    if (this.done) return c.fx;
    this.nextRound(c);
    return c.fx;
  }

  private nextRound(c: Ctx): void {
    const s = this.s;
    s.round += 1;
    s.shoutUsed = false;
    s.undoLeft = undoPerRound(s.kind, s.difficulty);
    this.history = [];
    this.lastActor = null;
    for (const u of allies(s)) {
      // 기믹에 맞아 멈칫한 아군은 이번 턴에 움직이지 못한다(행동은 할 수 있다)
      u.moved = !!u.rooted;
      u.acted = false;
      for (const k of Object.keys(u.cd) as SkillId[]) u.cd[k] = Math.max(0, (u.cd[k] ?? 0) - 1);
    }
    c.emit({ t: 'round', round: s.round });
    maouNewRound(c);
    spawnItem(c, this.map.items);
    this.spawnWaves(c);
    planEnemies(c);
    this.warnEvent(c);
  }

  /** 이번 턴에 나올 증원 물결을 판에 세운다 */
  private spawnWaves(c: Ctx): void {
    const s = this.s;
    const waves = this.map.waves ?? [];
    const due = s.wavesLeft.filter((i) => waves[i].round <= s.round);
    if (!due.length) return;
    s.wavesLeft = s.wavesLeft.filter((i) => !due.includes(i));
    const ids: string[] = [];
    for (const i of due) {
      for (const spec of waves[i].units) {
        const at = spawnSpot(s, spec.pos);
        if (!at) continue;
        s.units.push(makeUnit({ ...spec, pos: at }));
        ids.push(spec.id);
      }
    }
    if (ids.length) c.emit({ t: 'reinforce', ids });
  }

  /** 다음 턴에 나올 증원(화면이 판에 예고한다) */
  incoming(): Array<{ at: Pos; name: string }> {
    const waves = this.map.waves ?? [];
    return this.s.wavesLeft
      .filter((i) => waves[i].round === this.s.round + 1)
      .flatMap((i) => waves[i].units.map((u) => ({ at: { ...u.pos }, name: u.name })));
  }

  private warnEvent(c: Ctx): void {
    // 물이 차오르는 판(T03)은 정해진 대로, 난이도와 상관없이 한 턴 전에 알린다
    // 물을 뺀 판(B19: 빗장을 다 풀었다)은 더 차오르지 않는다
    const flood = this.s.flags?.drained ? undefined : this.map.flood?.find((f) => f.round === this.s.round);
    this.s.nextEvent = flood ? { kind: flood.kind ?? 'flood', tiles: flood.tiles.map((p) => ({ ...p })) } : rollEvent(this.s, this.map.events);
    if (this.s.nextEvent) c.emit({ t: 'warn', event: this.s.nextEvent });
  }

  /** 승패 확인: 지켜야 할 사람이 쓰러지면 지고, 그 밖은 전투판이 정한다 */
  private after(c: Ctx, when: 'action' | 'playerEnd' | 'roundEnd'): void {
    // 사물이 내려앉은 칸의 물건은 깔려서 없어진다
    this.s.items = this.s.items.filter((i) => !this.s.props.some((o) => same(o.pos, i.pos)));
    if (this.done) return;
    const lost = this.s.units.find((u) => u.side === 'ally' && u.vip && u.gone === 'ko');
    // 빠져나간 사람이 있으면(B07 · K01) 판이 정한다
    const wiped = !allies(this.s).length && !this.s.units.some((u) => u.side === 'ally' && u.gone === 'escaped');
    const result: BattleResult | null = lost
      ? { win: false, code: 0, title: `${josa(lost.name, '이')} 쓰러졌다`, text: '처음부터 다시 해 보자.' }
      : wiped
        ? { win: false, code: 0, title: '모두 쓰러졌다', text: '처음부터 다시 해 보자.' }
        : this.map.check(this.s, when, c);
    if (!result) return;
    this.s.result = result;
    this.s.phase = 'done';
    if (result.win) Object.assign(result, starsOf(this.map, this.s));
  }

  hint(): string | null {
    return this.map.hints?.find((h) => !h.done(this.s))?.text ?? null;
  }

  progress(): string {
    return this.map.progress?.(this.s) ?? '';
  }

  /** 이 칸에 탈출 표시가 있는가 등(화면용) */
  markAt(p: Pos): Mark | null {
    return markAt(this.s, p);
  }
}
