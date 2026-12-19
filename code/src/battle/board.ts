import type { BattleState, Dir, Item, Mark, Pos, Prop, Terrain, Unit } from './types';

/** 칸 계산과 판 조회. 모두 상태를 바꾸지 않는다. */
export const DIRS: readonly Pos[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];
export const ALL_DIRS: readonly Dir[] = [0, 1, 2, 3];

export const step = (p: Pos, d: Dir, k = 1): Pos => ({ x: p.x + DIRS[d].x * k, y: p.y + DIRS[d].y * k });
export const same = (a: Pos, b: Pos): boolean => a.x === b.x && a.y === b.y;
export const dist = (a: Pos, b: Pos): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const posKey = (p: Pos): string => `${p.x},${p.y}`;
/** 양옆 방향 */
export const sides = (d: Dir): [Dir, Dir] => [((d + 1) % 4) as Dir, ((d + 3) % 4) as Dir];

/** a 에서 b 로 곧게 가는 방향(같은 줄이 아니면 null) */
export function dirTo(a: Pos, b: Pos): Dir | null {
  if (same(a, b)) return null;
  if (a.x === b.x) return b.y < a.y ? 0 : 2;
  if (a.y === b.y) return b.x > a.x ? 1 : 3;
  return null;
}

export const inBounds = (s: BattleState, p: Pos): boolean => p.x >= 0 && p.y >= 0 && p.x < s.w && p.y < s.h;
export const idx = (s: BattleState, p: Pos): number => p.y * s.w + p.x;

export function terrainAt(s: BattleState, p: Pos): Terrain {
  return inBounds(s, p) ? s.terrain[idx(s, p)] : 'wall';
}

export function markAt(s: BattleState, p: Pos): Mark | null {
  return inBounds(s, p) ? s.marks[idx(s, p)] : null;
}

/** 서거나 지나갈 수 있는 땅 */
export const isFloor = (t: Terrain): boolean => t !== 'water' && t !== 'pit' && t !== 'wall';
/** 빠지는 땅 */
export const isHole = (t: Terrain): boolean => t === 'water' || t === 'pit';

/** 판 위에 서 있는 인물(물러났거나 업힌 인물은 빼고) */
export function onBoard(u: Unit): boolean {
  return !u.gone && !u.carriedBy;
}

export function unitAt(s: BattleState, p: Pos): Unit | null {
  return s.units.find((u) => onBoard(u) && same(u.pos, p)) ?? null;
}

export function propAt(s: BattleState, p: Pos): Prop | null {
  return s.props.find((o) => same(o.pos, p)) ?? null;
}

export function itemAt(s: BattleState, p: Pos): Item | null {
  return s.items.find((i) => same(i.pos, p)) ?? null;
}

export function getUnit(s: BattleState, id: string): Unit {
  const u = s.units.find((x) => x.id === id);
  if (!u) throw new Error(`없는 인물: ${id}`);
  return u;
}

export function getProp(s: BattleState, id: number): Prop | null {
  return s.props.find((o) => o.id === id) ?? null;
}

/** 인물이 들어설 수 있는 빈칸 */
export function isOpen(s: BattleState, p: Pos): boolean {
  return inBounds(s, p) && isFloor(terrainAt(s, p)) && !unitAt(s, p) && !propAt(s, p);
}

export const allies = (s: BattleState): Unit[] => s.units.filter((u) => u.side === 'ally' && !u.gone);
export const enemies = (s: BattleState): Unit[] => s.units.filter((u) => u.side === 'enemy' && !u.gone);

/** 셈하는 결계(마왕 루트): 마왕이 위협으로 센 적인가. 셈 밖의 약한 손(weak)은 셈 목록 단계가 그 단계에 닿아야 센다 */
export function counted(s: BattleState, u: Unit): boolean {
  const foe = s.maou?.owner === 'enemy' ? 'ally' : 'enemy';
  return u.side === foe && (!u.weak || (s.maou?.sem ?? 0) >= u.weak);
}

/** 결계 벽 칸(센 적이 들어서지 못한다) */
export function wardAt(s: BattleState, p: Pos): boolean {
  return !!s.maou?.walls.some((w) => w.x === p.x && w.y === p.y);
}

/**
 * from 에서 move 칸 안에 갈 수 있는 칸과 그 길(BFS). 다른 인물·사물·물은 지나가지 못한다.
 * 같은 편 인물은 지나갈 수 있지만 멈출 수는 없다(켈리game·전술 게임의 흔한 약속).
 * 날개(flier)는 벽 · 물 · 구덩이 · 사물 · 사람 위를 날아 넘는다 — 내려앉는 칸만 비어 있으면 된다.
 * 결계 벽(마왕 루트)은 센 적만 막는다.
 */
export function reach(s: BattleState, who: Unit, move: number): Map<string, Pos[]> {
  const out = new Map<string, Pos[]>();
  const seen = new Set<string>([posKey(who.pos)]);
  out.set(posKey(who.pos), [who.pos]);
  let frontier: Pos[][] = [[who.pos]];
  const fly = !!who.flier;
  const warded = !!s.maou?.walls.length && counted(s, who);
  for (let k = 0; k < move; k++) {
    const next: Pos[][] = [];
    for (const path of frontier) {
      const cur = path[path.length - 1];
      for (const d of ALL_DIRS) {
        const p = step(cur, d);
        const key = posKey(p);
        if (seen.has(key) || !inBounds(s, p)) continue;
        const land = isFloor(terrainAt(s, p)) && !propAt(s, p);
        if (!land && !fly) continue;
        if (warded && wardAt(s, p)) continue;
        const other = unitAt(s, p);
        if (other && other.side !== who.side && !fly) continue;
        seen.add(key);
        const np = [...path, p];
        next.push(np);
        if (!other && land) out.set(key, np);
      }
    }
    frontier = next;
  }
  return out;
}

/** 인물 없이 땅과 사물만 보고 잰 거리(적이 다가갈 곳을 고를 때) */
export function floorDistance(s: BattleState, from: Pos, to: Pos): number {
  const seen = new Set<string>([posKey(from)]);
  let frontier = [from];
  for (let d = 0; frontier.length; d++) {
    const next: Pos[] = [];
    for (const p of frontier) {
      if (same(p, to)) return d;
      for (const dir of ALL_DIRS) {
        const q = step(p, dir);
        const k = posKey(q);
        if (seen.has(k) || !inBounds(s, q) || !isFloor(terrainAt(s, q))) continue;
        if (propAt(s, q) && !same(q, to)) continue;
        seen.add(k);
        next.push(q);
      }
    }
    frontier = next;
  }
  return 999;
}

/**
 * 운(설계서 6.3): 결과는 「누가 · 무엇을 · 어디에」로 정해진다.
 * 되돌린 뒤 같은 행동을 하면 같은 결과가 나와서, 운을 다시 뽑는 데 되돌리기를 쓰지 못한다.
 */
export function roll(seed: number, ...parts: Array<string | number>): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (const part of parts) {
    const t = String(part);
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 0x2f;
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
