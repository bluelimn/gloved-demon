import {
  ALL_DIRS,
  allies,
  dirTo,
  dist,
  enemies,
  floorDistance,
  getUnit,
  idx,
  inBounds,
  isOpen,
  markAt,
  onBoard,
  posKey,
  propAt,
  reach,
  roll,
  same,
  sides,
  step,
  terrainAt,
  unitAt,
} from './board';
import { Ctx, damage, damageProp, goAway, knockDown, LUCK, propIntoHole } from './rules';
import { scarKing, veilDeflects } from './maou';
import { PROPS, type AttackShape, type BattleState, type BoardEvent, type BoardEventKind, type Dir, type Intent, type ItemKind, type Pos, type Unit } from './types';

/** 공격 모양이 덮는 칸(벽과 판 밖은 뺀다). line 은 가까운 칸부터. */
export function shapeTiles(s: BattleState, from: Pos, d: Dir, shape: AttackShape): Pos[] {
  const ok = (p: Pos) => inBounds(s, p) && terrainAt(s, p) !== 'wall';
  const front = step(from, d);
  switch (shape) {
    case 'melee':
      return ok(front) ? [front] : [];
    case 'sweep':
      return [front, ...sides(d).map((sd) => step(front, sd))].filter(ok);
    case 'lunge':
    case 'line': {
      const out: Pos[] = [];
      for (let k = 1; k <= (shape === 'lunge' ? 2 : 3); k++) {
        const p = step(from, d, k);
        if (!ok(p)) break;
        out.push(p);
      }
      return out;
    }
  }
}

/** line 공격은 처음 맞는 것(인물·사물)에서 멈춘다 */
function lineReaches(s: BattleState, tiles: Pos[], target: Pos, self: Unit): boolean {
  for (const p of tiles) {
    if (same(p, target)) return true;
    if (propAt(s, p)) return false;
    const u = unitAt(s, p);
    if (u && u.id !== self.id) return false;
  }
  return false;
}

function hits(s: BattleState, e: Unit, tiles: Pos[], target: Pos): boolean {
  if (e.ai?.shape === 'line') return lineReaches(s, tiles, target, e);
  return tiles.some((p) => same(p, target));
}

/** 노릴 아군: ai.targets 순서대로, 그다음 가까운 순. 업힌 사람은 업은 사람을 노린다. 두건을 쓴 사람(B17)은 노리지 않는다 */
function targetOrder(s: BattleState, e: Unit): Unit[] {
  const list: Unit[] = [];
  const add = (u: Unit | undefined) => {
    if (!u || u.gone || u.tied) return;
    const real = u.carriedBy ? getUnit(s, u.carriedBy) : u;
    if (real.hidden) return;
    if (!list.includes(real)) list.push(real);
  };
  for (const id of e.ai?.targets ?? []) add(s.units.find((u) => u.id === id));
  if (e.ai?.only) return list;
  const rest = allies(s)
    .filter((u) => !u.tied)
    .map((u) => (u.carriedBy ? getUnit(s, u.carriedBy) : u))
    .sort((a, b) => floorDistance(s, e.pos, a.pos) - floorDistance(s, e.pos, b.pos) || dist(e.pos, a.pos) - dist(e.pos, b.pos));
  rest.forEach(add);
  return list;
}

/**
 * 적 한 명의 계획: 노리는 아군을 칠 수 있는 칸 중 가장 덜 걷는 곳으로 가서 예고한다.
 * 같은 편이 맞는 자리(이미 예고된 칸 포함)는 피하고, 닿지 않으면 가장 가까이 다가가기만 한다.
 */
function planOne(c: Ctx, e: Unit, danger: Set<string>): Intent | null {
  const s = c.s;
  const ai = e.ai!;
  const canMove = !e.rooted;
  const spots = canMove ? reach(s, e, e.move) : new Map([[posKey(e.pos), [e.pos]]]);
  const order = targetOrder(s, e);
  for (const target of order) {
    let best: { path: Pos[]; d: Dir; tiles: Pos[]; score: number } | null = null;
    for (const path of spots.values()) {
      const at = path[path.length - 1];
      for (const d of ALL_DIRS) {
        const tiles = shapeTiles(s, at, d, ai.shape);
        if (!hits(s, e, tiles, target.pos)) continue;
        const friendly = tiles.some((p) => {
          const u = unitAt(s, p);
          return u && u.side === 'enemy' && u.id !== e.id;
        });
        if (friendly) continue;
        const allyHits = tiles.filter((p) => unitAt(s, p)?.side === 'ally').length;
        let score = (path.length - 1) * 10 + (danger.has(posKey(at)) ? 40 : 0) + stonesOn(s, path) * 40 - allyHits * 3 + idx(s, at) * 0.001;
        if (ai.flank && behind(s, e, at, target)) score -= 30;
        if (!best || score < best.score) best = { path, d, tiles, score };
      }
    }
    if (best) {
      if (!walk(c, e, best.path)) return null;
      const tiles = shapeTiles(s, e.pos, best.d, ai.shape);
      return { by: e.id, shape: ai.shape, dir: best.d, tiles, dmg: Math.max(1, ai.dmg + LUCK.enemyDmg[s.difficulty]), target: target.id };
    }
  }
  const goal = order[0];
  if (goal && canMove) {
    let bestPath: Pos[] | null = null;
    let bestScore = Infinity;
    for (const path of spots.values()) {
      const at = path[path.length - 1];
      const score = floorDistance(s, at, goal.pos) * 10 + (path.length - 1) + (danger.has(posKey(at)) ? 40 : 0) + stonesOn(s, path) * 40 + idx(s, at) * 0.001;
      if (score < bestScore) {
        bestScore = score;
        bestPath = path;
      }
    }
    if (bestPath) walk(c, e, bestPath);
  }
  return null;
}

/** 길에 깔린 돌(첫 칸은 빼고) */
function stonesOn(s: BattleState, path: Pos[]): number {
  if (!s.stones?.length) return 0;
  return path.slice(1).filter((p) => s.stones.some((q) => same(p, q))).length;
}

/** at 에서 치면 노린 사람의 등 뒤인가: 그 사람에게 가장 가까이 맞선 다른 적의 반대편 */
function behind(s: BattleState, e: Unit, at: Pos, target: Unit): boolean {
  const others = enemies(s).filter((o) => o.id !== e.id && onBoard(o) && dist(o.pos, target.pos) <= 2);
  if (!others.length) return false;
  const front = others.sort((a, b) => dist(a.pos, target.pos) - dist(b.pos, target.pos))[0];
  const vx = target.pos.x - front.pos.x;
  const vy = target.pos.y - front.pos.y;
  return (at.x - target.pos.x) * vx + (at.y - target.pos.y) * vy > 0;
}

/** 길을 따라 걷는다. 흩뿌린 돌을 밟으면 그 자리에서 걸려 넘어지고(돌은 흩어진다) false */
function walk(c: Ctx, e: Unit, path: Pos[]): boolean {
  const s = c.s;
  const k = s.stones?.length ? path.findIndex((p, i) => i > 0 && s.stones.some((q) => same(p, q))) : -1;
  if (k < 0) {
    moveAlong(c, e, path);
    return true;
  }
  moveAlong(c, e, path.slice(0, k + 1));
  s.stones = s.stones.filter((q) => !same(q, e.pos));
  c.emit({ t: 'trip', id: e.id, at: { ...e.pos } });
  knockDown(c, e);
  return false;
}

function moveAlong(c: Ctx, e: Unit, path: Pos[]): void {
  if (path.length < 2) return;
  e.pos = { ...path[path.length - 1] };
  c.emit({ t: 'move', id: e.id, path: path.map((p) => ({ ...p })) });
}

/** 출구 칸(달아나는 적이 가려는 곳). 없으면 판 가장자리 어디든 */
function exitTiles(s: BattleState): Pos[] {
  const out: Pos[] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (markAt(s, { x, y }) === 'exit') out.push({ x, y });
  return out;
}

/** 달아나는 적: 출구(없으면 판 가장자리)에 서 있으면 빠져나가고, 아니면 그쪽으로 간다. 넘어져 있으면 그 자리에 있다 */
function fleeStep(c: Ctx, e: Unit): void {
  const s = c.s;
  const edge = (p: Pos) => Math.min(p.x, p.y, s.w - 1 - p.x, s.h - 1 - p.y);
  const exits = exitTiles(s);
  const away = (p: Pos) => (exits.length ? Math.min(...exits.map((x) => floorDistance(s, p, x))) : edge(p));
  if (away(e.pos) === 0) {
    s.stats.spared += 1;
    c.emit({ t: 'text', at: { ...e.pos }, text: '달아났다', color: '#9fd68a' });
    goAway(c, e, 'escaped');
    return;
  }
  if (e.down || e.bound > 0 || e.rooted) return;
  let best: Pos[] | null = null;
  let bestScore = Infinity;
  for (const path of reach(s, e, e.move + 1).values()) {
    const at = path[path.length - 1];
    const score = away(at) * 100 + (path.length - 1) + idx(s, at) * 0.001;
    if (score < bestScore) {
      bestScore = score;
      best = path;
    }
  }
  // 달아나다 덫(흩뿌린 돌)을 밟으면 걸려 넘어진다
  if (best) walk(c, e, best);
}

/** 묶인 동료를 감은 뿌리의 처음 수(H04). 소엔은 반쯤 끊긴 뿌리를 여기까지 다시 키운다 */
export const ROOTS_MAX = 3;

/** 장군의 명령(B16 · B17 발데릭): 전투판(maps.ts)이 등록한다. plan 은 턴 처음에 명령 하나를 정해 예고하고, exec 는 턴 끝에 그것을 일으킨다 */
export interface Commander {
  plan: (c: Ctx, e: Unit) => Intent | null;
  exec: (c: Ctx, e: Unit, intent: Intent) => void;
}
const COMMANDERS: Record<string, Commander> = {};
export function registerCommander(mapId: string, cmd: Commander): void {
  COMMANDERS[mapId] = cmd;
}

/** 쇠 소리를 들은 눈 없는 것: 치지 않고 소리 난 칸 쪽으로 걷기만 한다 */
function approach(c: Ctx, e: Unit, goal: Pos): void {
  const s = c.s;
  let best: Pos[] | null = null;
  let bestScore = Infinity;
  for (const path of reach(s, e, e.move).values()) {
    const at = path[path.length - 1];
    const score = floorDistance(s, at, goal) * 10 + (path.length - 1) * 0.1 + idx(s, at) * 0.001;
    if (score < bestScore) {
      bestScore = score;
      best = path;
    }
  }
  if (best && best.length > 1) walk(c, e, best);
}

/** 칠 수 없는 상대의 기믹(설계서 6.13 · 6.14): 차례마다 판을 흔든다. 예고는 적의 공격처럼 붉은 칸으로 보이고, 그 칸을 비우면 피할 수 있다 */
function planGimmick(c: Ctx, e: Unit): Intent | null {
  const s = c.s;
  const active = allies(s).filter((u) => onBoard(u) && !u.tied);
  const byDist = (list: Unit[]) => [...list].sort((a, b) => dist(a.pos, e.pos) - dist(b.pos, e.pos) || idx(s, a.pos) - idx(s, b.pos));
  const near = (r: number) => byDist(active.filter((u) => dist(u.pos, e.pos) <= r));
  // 「이야기」 난이도에서는 기믹이 피해를 주지 않는다(멈칫만)
  const hurt = (n: number) => Math.max(0, n + Math.min(0, LUCK.enemyDmg[s.difficulty]));
  const mk = (tiles: Pos[], dmg: number, label: string, target: Unit | null, g: NonNullable<Intent['gimmick']>, shape: AttackShape = 'melee'): Intent => ({
    by: e.id,
    shape,
    dir: (target ? (dirTo(e.pos, target.pos) ?? 2) : 2) as Dir,
    tiles: tiles.map((p) => ({ ...p })),
    dmg,
    target: target?.id ?? null,
    label,
    gimmick: g,
  });
  switch (e.gimmick) {
    case 'chail': {
      // 원작 4 · 5장에서 쓴 것만: 밧줄 걸기 · 바퀴 굴리기 · 손수레 던지기
      const adj = near(1)[0];
      if (adj) return mk([adj.pos], 0, '밧줄 걸기 — 발목을 걸어 넘어뜨린다(다음 턴에 움직이지 못한다)', adj, { effect: 'stagger' });
      if (s.round % 2 === 0) {
        for (const d of ALL_DIRS) {
          const tiles: Pos[] = [];
          for (let k = 1; k <= 5; k++) {
            const p = step(e.pos, d, k);
            if (!inBounds(s, p) || terrainAt(s, p) === 'wall' || propAt(s, p)) break;
            tiles.push(p);
            const u = unitAt(s, p);
            if (!u || u.tied) continue;
            if (u.side === 'ally') return mk(tiles, hurt(1), '바퀴 굴리기 — 한 줄로 굴러가 처음 닿는 사람을 넘어뜨린다(1 피해 · 다음 턴에 움직이지 못한다)', u, { effect: 'stagger', first: true }, 'line');
            break;
          }
        }
      }
      const t = near(4)[0];
      if (t) return mk([t.pos], hurt(1), '손수레 던지기 — 그 칸에 수레가 떨어진다(1 피해 · 다음 턴에 움직이지 못한다). 칸을 비우면 수레가 길을 막는다', t, { effect: 'block', prop: 'cart' });
      return null;
    }
    case 'soen': {
      // 반쯤 끊긴 뿌리를 두 턴마다 다시 키운다. 그 턴 안에 다 끊으면 막을 수 있다
      if (s.round % 2 !== 0) return null;
      const half = byDist(s.units.filter((u) => u.side === 'ally' && onBoard(u) && (u.tied ?? 0) > 0 && (u.tied ?? 0) < ROOTS_MAX))[0];
      return half ? mk([half.pos], 0, '뿌리가 다시 자란다 — 끊던 뿌리가 한 줄 늘어난다(이번 턴에 다 끊으면 막는다)', half, { effect: 'regrow' }) : null;
    }
    case 'dorin':
    case 'trapper': {
      // 가장 앞선 아군(목표 쪽, 판 위쪽)의 앞 두 칸에 뿌리 자리(덫 사냥꾼은 올가미)
      const lead = [...active].sort((a, b) => a.pos.y - b.pos.y || idx(s, a.pos) - idx(s, b.pos))[0];
      if (!lead) return null;
      const tiles = [1, 2].map((k) => step(lead.pos, 0, k)).filter((p) => inBounds(s, p) && terrainAt(s, p) !== 'wall');
      const label = e.gimmick === 'trapper' ? '올가미 — 이 칸에서 턴을 마치면 발이 묶인다(다음 턴에 움직이지 못한다)' : '뿌리 자리 — 이 칸에서 턴을 마치면 발이 묶인다(다음 턴에 움직이지 못한다)';
      return tiles.length ? mk(tiles, 0, label, lead, { effect: 'stagger' }) : null;
    }
    case 'pei': {
      const t = near(5)[0];
      return t ? mk([t.pos], 0, '그림자 새 — 눈앞을 가린다(다음 턴에 움직이지 못한다)', t, { effect: 'stagger' }) : null;
    }
    case 'sarai': {
      const t = near(3)[0];
      return t ? mk([t.pos], hurt(1), '빛의 채찍 — 1 피해, 다음 턴에 움직이지 못한다', t, { effect: 'stagger' }) : null;
    }
    case 'gr': {
      // 용사 h10: 갱도 어귀를 막아선 그르 — 곁에 온 하나를 깔아 누른다
      const adj = near(1)[0];
      return adj ? mk([adj.pos], hurt(1), '짓누르기 — 깔아 누른다(1 피해 · 다음 턴에 움직이지 못한다)', adj, { effect: 'stagger' }) : null;
    }
    case 'axe': {
      // 용사 h16: 둑 위의 드워프 — 곁에 온 하나를 도끼 자루로 후린다
      const adj = near(1)[0];
      return adj ? mk([adj.pos], hurt(1), '도끼 자루 — 후려 넘어뜨린다(1 피해 · 다음 턴에 움직이지 못한다)', adj, { effect: 'stagger' }) : null;
    }
    case 'general':
      return COMMANDERS[s.mapId]?.plan(c, e) ?? null;
    case 'eiris': {
      // 용사 h12: 어둠 속의 마비 화살. 두 턴에 한 번, 출구(목책 문)에 가장 가까운 쫓는 사람을 노린다
      if (s.round % 2 === 0) return null;
      const exits = exitTiles(s);
      const lead = [...active].sort((a, b) => {
        const da = exits.length ? Math.min(...exits.map((x) => floorDistance(s, a.pos, x))) : 0;
        const db = exits.length ? Math.min(...exits.map((x) => floorDistance(s, b.pos, x))) : 0;
        return da - db || idx(s, a.pos) - idx(s, b.pos);
      })[0];
      return lead ? mk([lead.pos], 0, '마비 화살 — 어둠 속에서 날아온다(다음 턴에 움직이지 못한다)', lead, { effect: 'stagger' }) : null;
    }
    case 'ring': {
      // 그르 외전 G01: 반지를 낀 보이지 않는 칼. 두 턴에 한 번, 고개에서 가장 먼 가족 곁에 나타난다
      if (s.round % 2 !== 0) return null;
      const exits = exitTiles(s);
      const far = (u: Unit) => (exits.length ? Math.min(...exits.map((x) => floorDistance(s, u.pos, x))) : 0);
      const prey = active.filter((u) => (e.ai?.targets ?? []).includes(u.id)).sort((a, b) => far(b) - far(a) || idx(s, a.pos) - idx(s, b.pos))[0];
      if (!prey) return null;
      const spot = ALL_DIRS.map((d) => step(prey.pos, d)).find((p) => isOpen(s, p));
      if (spot) moveAlong(c, e, [e.pos, spot]);
      return mk([prey.pos], hurt(1), '보이지 않는 칼 — 허공에서 칼날이 번뜩인다(1 피해 · 다음 턴에 움직이지 못한다)', prey, { effect: 'stagger' });
    }
    default:
      return null;
  }
}

/** 기믹을 예고대로 일으킨다: 칸의 아군은 맞고 멈칫, 빈칸이면 사물이 떨어지거나, 묶인 동료의 뿌리가 다시 자란다 */
function executeGimmick(c: Ctx, e: Unit, intent: Intent): void {
  const s = c.s;
  const g = intent.gimmick!;
  c.emit({ t: 'attack', id: e.id, intent: { ...intent, tiles: intent.tiles.map((p) => ({ ...p })) } });
  if (g.effect === 'command') {
    COMMANDERS[s.mapId]?.exec(c, e, intent);
    return;
  }
  if (g.effect === 'regrow') {
    for (const p of intent.tiles) {
      const u = unitAt(s, p);
      if (u?.tied && u.tied < ROOTS_MAX) {
        u.tied += 1;
        c.emit({ t: 'text', at: { ...p }, text: '뿌리가 다시 자랐다', color: '#9fd68a' });
      }
    }
    return;
  }
  for (const p of intent.tiles) {
    const u = unitAt(s, p);
    if (u && u.side === 'ally' && !u.tied) {
      if (intent.dmg > 0) damage(c, u, intent.dmg);
      if (!u.gone) {
        u.rooted = true;
        c.emit({ t: 'root', id: u.id });
      }
      if (g.first) break;
      continue;
    }
    if (g.effect === 'block' && g.prop && isOpen(s, p)) {
      const id = s.nextPropId++;
      s.props.push({ id, kind: g.prop, pos: { ...p }, hp: PROPS[g.prop].hp, raised: false });
      c.emit({ t: 'spawnProp', prop: id, at: { ...p } });
    }
  }
}

/** 턴 처음: 적이 움직이고 다음 공격을 예고한다 */
export function planEnemies(c: Ctx): void {
  const s = c.s;
  s.intents = [];
  const danger = new Set<string>();
  for (const e of enemies(s)) {
    if (!onBoard(e)) continue;
    if (e.gimmick) {
      const intent = planGimmick(c, e);
      if (intent) s.intents.push(intent);
      continue;
    }
    if (e.fleeing) {
      fleeStep(c, e);
      e.rooted = false;
      if (e.bound > 0) e.bound -= 1;
      continue;
    }
    if (e.bound > 0) {
      e.bound -= 1;
      c.emit({ t: 'text', at: { ...e.pos }, text: '묶여 있다' });
      continue;
    }
    if (e.down) {
      // 넘어짐이 두 턴 가는 판(B04 「이야기」): 아직 일어나지 못했다
      c.emit({ t: 'text', at: { ...e.pos }, text: '아직 넘어져 있다' });
      continue;
    }
    const from = { ...e.pos };
    if (e.lured) {
      // 쇠 소리를 좇는다(4막): 치지 않고 소리 난 칸 쪽으로 걷기만 한다
      e.lured = false;
      const noise = { x: s.flags?.noiseX ?? e.pos.x, y: s.flags?.noiseY ?? e.pos.y };
      if (!e.rooted) approach(c, e, noise);
      e.rooted = false;
    } else {
      const intent = planOne(c, e, danger);
      e.rooted = false;
      if (intent) {
        s.intents.push(intent);
        for (const p of intent.tiles) danger.add(posKey(p));
      }
    }
    // 진창(4막): 여기서 걸음을 마치면 발이 빠져 다음 턴 움직이지 못한다
    if (!same(from, e.pos) && !e.gone && markAt(s, e.pos) === 'mud') {
      e.rooted = true;
      c.emit({ t: 'text', at: { ...e.pos }, text: '진창에 발이 빠졌다', color: '#c8a878' });
    }
  }
  c.emit({ t: 'plan', intents: s.intents.map((i) => ({ ...i, tiles: i.tiles.map((p) => ({ ...p })) })) });
}

/** 아군 턴이 끝나면: 예고된 공격을 차례로 실행하고, 넘어진 적은 일어난다 */
export function executeEnemies(c: Ctx): void {
  const s = c.s;
  for (const intent of [...s.intents]) {
    const e = s.units.find((u) => u.id === intent.by);
    if (!e || e.gone) continue;
    if (intent.gimmick) {
      executeGimmick(c, e, intent);
      continue;
    }
    if (e.down) {
      c.emit({ t: 'cancel', id: e.id, why: '넘어져서 헛손질' });
      continue;
    }
    if (e.bound > 0) {
      c.emit({ t: 'cancel', id: e.id, why: '묶여서 못 움직인다' });
      continue;
    }
    c.emit({ t: 'attack', id: e.id, intent: { ...intent, tiles: intent.tiles.map((p) => ({ ...p })) } });
    const missP = LUCK.miss + (e.blind ? LUCK.blindMiss : 0);
    for (const p of intent.tiles) {
      if (!inBounds(s, p) || terrainAt(s, p) === 'wall') break;
      const o = propAt(s, p);
      if (o) {
        damageProp(c, o, intent.dmg);
        if (intent.shape === 'line') break;
        continue;
      }
      const u = unitAt(s, p);
      if (!u || u.id === e.id) continue;
      // 셈하는 결계(마왕 루트): 장막이 덮는 칸에 떨어진 센 적의 공격은 튕긴다
      if (u.side === 'ally' && veilDeflects(c, e, p, intent.dmg)) {
        if (intent.shape === 'line') break;
        continue;
      }
      if (roll(s.seed, s.round, e.id, 'miss', u.id) < missP) c.emit({ t: 'miss', id: u.id });
      else {
        const crit = roll(s.seed, s.round, e.id, 'crit', u.id) < LUCK.enemyCrit[s.difficulty];
        const dealt = damage(c, u, intent.dmg + (crit ? 1 : 0));
        if (crit) c.emit({ t: 'text', at: { ...p }, text: '강타!', color: '#e8826f' });
        if (dealt > 0) scarKing(c, e, u);
      }
      if (intent.shape === 'line') break;
    }
    e.blind = false;
  }
  s.intents = [];
  for (const e of enemies(s)) {
    if (e.down) {
      e.downLeft = (e.downLeft ?? 1) - 1;
      if (e.downLeft > 0) continue;
      e.down = false;
      c.emit({ t: 'standup', id: e.id });
      if (e.undead && e.hp <= 0) {
        e.hp = e.maxHp;
        c.emit({ t: 'text', at: { ...e.pos }, text: '다시 일어섰다', color: '#b8b8c4' });
      }
    }
    e.blind = false;
  }
}

export interface EventRule {
  kinds: BoardEventKind[];
  /** 턴마다 일어날 확률 */
  chance: number;
  /** 사건을 부르는 말(없으면 지붕·불길). 예: 숲길의 낙석 */
  words?: { next: string; warn: string; hit: string };
}

/** 판 사건을 하나 정해 예고한다(다음 턴 끝에 일어난다). 「이야기」 난이도에서는 없다. */
export function rollEvent(s: BattleState, rule: EventRule | undefined): BoardEvent | null {
  if (!rule || !LUCK.events[s.difficulty]) return null;
  if (roll(s.seed, s.round, 'event') >= rule.chance) return null;
  const kind = rule.kinds[Math.floor(roll(s.seed, s.round, 'event-kind') * rule.kinds.length)];
  if (kind === 'flood') return null;
  const want = kind === 'collapse' ? 'roof' : 'tent';
  const marked: Pos[] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (markAt(s, { x, y }) === want) marked.push({ x, y });
  if (!marked.length) return null;
  const first = marked[Math.floor(roll(s.seed, s.round, 'event-at') * marked.length)];
  const tiles = [first];
  const near = ALL_DIRS.map((d) => step(first, d)).filter((p) => inBounds(s, p) && terrainAt(s, p) !== 'wall' && !propAt(s, p));
  if (near.length) tiles.push(near[Math.floor(roll(s.seed, s.round, 'event-near') * near.length)]);
  return { kind, tiles };
}

/** 예고된 판 사건이 일어난다: 그 칸에 있는 누구든 1 피해. 무너진 지붕은 잔해를 남긴다. 물은 빈 땅을 덮는다(사물은 다리가 되거나 가라앉는다). */
export function applyEvent(c: Ctx, ev: BoardEvent): void {
  const s = c.s;
  c.emit({ t: 'event', event: ev });
  if (ev.kind === 'flood') {
    for (const p of ev.tiles) {
      // 사람이 버티고 선 칸은 이번에는 덮지 못한다
      if (!inBounds(s, p) || unitAt(s, p) || terrainAt(s, p) === 'wall' || terrainAt(s, p) === 'bridge') continue;
      s.terrain[idx(s, p)] = 'water';
      s.items = s.items.filter((i) => !same(i.pos, p));
      s.stones = (s.stones ?? []).filter((q) => !same(q, p));
      const o = propAt(s, p);
      if (o) propIntoHole(c, o, p);
    }
    return;
  }
  for (const p of ev.tiles) {
    const u = unitAt(s, p);
    if (u) damage(c, u, 1);
    const o = propAt(s, p);
    if (o && ev.kind === 'fire') damageProp(c, o, 1);
    if (ev.kind === 'collapse' && !u && !propAt(s, p) && terrainAt(s, p) !== 'water' && terrainAt(s, p) !== 'pit') {
      const id = s.nextPropId++;
      s.props.push({ id, kind: 'debris', pos: { ...p }, hp: PROPS.debris.hp, raised: false });
      c.emit({ t: 'spawnProp', prop: id, at: { ...p } });
    }
  }
}

export interface ItemRule {
  chance: number;
  pool: ItemKind[];
}

/** 손에 닿는 것: 판 위 빈칸에 도구가 하나 나타난다(판에 둘까지). */
export function spawnItem(c: Ctx, rule: ItemRule | undefined): void {
  const s = c.s;
  if (!rule || s.items.length >= 2) return;
  if (roll(s.seed, s.round, 'item') >= rule.chance) return;
  const spots: Pos[] = [];
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const p = { x, y };
      if (isOpen(s, p) && !markAt(s, p) && !s.items.some((i) => same(i.pos, p)) && terrainAt(s, p) !== 'bridge') spots.push(p);
    }
  if (!spots.length) return;
  const at = spots[Math.floor(roll(s.seed, s.round, 'item-at') * spots.length)];
  const kind = rule.pool[Math.floor(roll(s.seed, s.round, 'item-kind') * rule.pool.length)];
  s.items.push({ kind, pos: at });
  c.emit({ t: 'spawn', item: kind, at });
}
