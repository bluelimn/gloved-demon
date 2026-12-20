/**
 * 소환 지휘전(마왕 루트, 막별/마왕1-4막.md 5 · 6절). 기존 격자 엔진 위에 얹는다.
 *  - 마력: 턴마다 차고(MaouState.income), 소환과 마법에 쓴다.
 *  - 소환(sm_*): 마왕의 행동을 쓰지 않는다. 소환진(보랏빛 원)이나 마왕 곁 빈칸에 부른다. 부른 차례에는 움직이지 못한다.
 *  - 마법: 마왕의 행동 하나. 셈하는 결계 — 장막 · 결계 벽 · 마법은 센 적에게만 닿는다(셈 밖의 약한 손은 지나간다).
 */
import { ALL_DIRS, counted, dist, getUnit, inBounds, isFloor, isOpen, markAt, onBoard, propAt, step, terrainAt, unitAt, wardAt } from './board';
import { Ctx, critFor, damage, knockDown, pushUnit } from './rules';
import type { BattleState, MaouState, Pos, SkillId, Unit } from './types';

/** 마력 값(소환 · 마법) */
export const MANA_COST: Partial<Record<SkillId, number>> = {
  sm_guard: 3,
  sm_hound: 2,
  sm_gargoyle: 4,
  sm_wyvern: 5,
  gravity: 3,
  veil: 2,
  lance: 2,
  wardwall: 3,
  shadow: 2,
  wave: 4,
};

export type SummonKind = 'guard' | 'hound' | 'gargoyle' | 'wyvern';
export const SUMMON_OF: Partial<Record<SkillId, SummonKind>> = { sm_guard: 'guard', sm_hound: 'hound', sm_gargoyle: 'gargoyle', sm_wyvern: 'wyvern' };

export const SUMMONS: Record<SummonKind, { name: string; token: string; color: string; hp: number; move: number; skill: SkillId; flier?: boolean }> = {
  guard: { name: '근위 정예', token: 'royal_guard', color: '#8a6ad0', hp: 4, move: 3, skill: 'pike' },
  hound: { name: '그림자 사냥개', token: 'hound', color: '#6a5a9a', hp: 2, move: 5, skill: 'bite' },
  gargoyle: { name: '돌 가고일', token: 'gargoyle', color: '#7a7480', hp: 7, move: 2, skill: 'smash' },
  wyvern: { name: '와이번', token: 'wyvern', color: '#5a4a8a', hp: 3, move: 5, skill: 'swoop', flier: true },
};

export const MAOU_SKILLS = new Set<SkillId>(['sm_guard', 'sm_hound', 'sm_gargoyle', 'sm_wyvern', 'gravity', 'veil', 'lance', 'wardwall', 'shadow', 'wave', 'unveil']);
const SUMMON_SKILLS = new Set<SkillId>(['pike', 'bite', 'smash', 'swoop']);

export function isMaouSkill(skill: SkillId): boolean {
  return MAOU_SKILLS.has(skill) || SUMMON_SKILLS.has(skill);
}

/** 소환 지휘전의 처음 상태 */
export function maouState(init: Partial<MaouState> = {}): MaouState {
  const sem = init.sem ?? 0;
  return {
    mana: 4,
    max: 12,
    income: 3,
    sem,
    veil: 0,
    veilMax: Math.max(3, 6 - sem),
    veilR: 2,
    devour: false,
    walls: [],
    scar: 0,
    cap: 5,
    summoned: 0,
    ...init,
  };
}

export const maouUnit = (s: BattleState): Unit | null => s.units.find((u) => u.id === 'maou' && onBoard(u)) ?? null;

const enemyAt = (s: BattleState, p: Pos): Unit | null => {
  const u = unitAt(s, p);
  return u && u.side === 'enemy' && !u.untouchable ? u : null;
};
/** 마법이 닿는 적: 센 적만 */
const countedAt = (s: BattleState, p: Pos): Unit | null => {
  const u = enemyAt(s, p);
  return u && counted(s, u) ? u : null;
};
const within = (s: BattleState, p: Pos, r: number): Pos[] => {
  const out: Pos[] = [];
  for (let y = p.y - r; y <= p.y + r; y++)
    for (let x = p.x - r; x <= p.x + r; x++) {
      const q = { x, y };
      if (inBounds(s, q) && dist(p, q) <= r) out.push(q);
    }
  return out;
};
const block3 = (s: BattleState, p: Pos): Pos[] => {
  const out: Pos[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const q = { x: p.x + dx, y: p.y + dy };
    if (inBounds(s, q)) out.push(q);
  }
  return out;
};

/** 판 위에 서 있는 소환수 */
export const summonsOnBoard = (s: BattleState): Unit[] => s.units.filter((u) => u.summoned && onBoard(u));

/** 소환할 수 있는 칸: 소환진(보랏빛 원) · 마왕 곁의 빈칸 */
export function summonTiles(s: BattleState): Pos[] {
  const m = maouUnit(s);
  const out: Pos[] = [];
  const seen = new Set<string>();
  const add = (p: Pos) => {
    const k = `${p.x},${p.y}`;
    if (seen.has(k) || !isOpen(s, p)) return;
    seen.add(k);
    out.push(p);
  };
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (markAt(s, { x, y }) === 'circle') add({ x, y });
  if (m) for (const d of ALL_DIRS) add(step(m.pos, d));
  return out;
}

/** 마왕 기술을 지금 쓸 수 있나(마력 · 소환수 수). 대상이 있는지는 targetsFor 가 본다 */
export function checkMaou(s: BattleState, skill: SkillId): string | null {
  const cost = MANA_COST[skill];
  if (cost === undefined) return null;
  if (!s.maou) return '마력이 없다';
  if (s.maou.mana < cost) return `마력이 모자라다(${cost} 필요)`;
  if (SUMMON_OF[skill] && summonsOnBoard(s).length >= s.maou.cap) return `소환수는 판 위에 ${s.maou.cap}까지`;
  if (skill === 'veil' && s.maou.veil > 0) return '장막이 이미 쳐져 있다';
  return null;
}

/** 검은 파도가 쓸고 가는 줄: 마왕 곁 d 쪽으로 다섯 칸(벽에서 멈춘다) */
export function waveTiles(s: BattleState, from: Pos, at: Pos): Pos[] {
  const d = ALL_DIRS.find((dd) => {
    const q = step(from, dd);
    return q.x === at.x && q.y === at.y;
  });
  if (d === undefined) return [];
  const out: Pos[] = [];
  for (let k = 1; k <= 5; k++) {
    const q = step(from, d, k);
    if (!inBounds(s, q) || terrainAt(s, q) === 'wall') break;
    out.push(q);
  }
  return out;
}

/** 장막을 거둘 수 있나(마왕 6막 MB8): 셈 목록이 「어린 손」까지 닿고, 그 아이가 4칸 안까지 다가왔을 때 */
const canUnveil = (s: BattleState): boolean => {
  const king = maouUnit(s);
  return !!s.maou && !!king && s.maou.sem >= 3 && !!s.flags?.unveilable && s.units.some((u) => u.weak === 3 && onBoard(u) && dist(u.pos, king.pos) <= 4);
};

/** 마왕 · 소환수 기술의 대상 */
export function maouTargets(s: BattleState, u: Unit, skill: SkillId): Pos[] {
  const here = u.pos;
  const adjacent = ALL_DIRS.map((d) => step(here, d)).filter((q) => inBounds(s, q));
  switch (skill) {
    case 'sm_guard':
    case 'sm_hound':
    case 'sm_gargoyle':
    case 'sm_wyvern':
      return summonTiles(s);
    case 'gravity':
      return within(s, here, 4).filter((q) => terrainAt(s, q) !== 'wall' && block3(s, q).some((p) => !!countedAt(s, p)));
    case 'veil':
      return s.maou && s.maou.veil <= 0 ? [{ ...here }] : [];
    case 'lance':
      return within(s, here, 5).filter((q) => !!countedAt(s, q));
    case 'wardwall':
      return within(s, here, 4).filter((q) => dist(q, here) >= 1 && isFloor(terrainAt(s, q)) && !propAt(s, q) && !unitAt(s, q) && !wardAt(s, q));
    case 'shadow':
      return within(s, here, 4).filter((q) => {
        const e = countedAt(s, q);
        return !!e && e.bound <= 0;
      });
    case 'wave':
      return adjacent.filter((q) => terrainAt(s, q) !== 'wall' && waveTiles(s, here, q).some((p) => !!countedAt(s, p)));
    case 'unveil':
      return canUnveil(s) ? [{ ...here }] : [];
    case 'pike': {
      const out: Pos[] = [];
      for (const d of ALL_DIRS) {
        const a = step(here, d);
        if (enemyAt(s, a)) {
          out.push(a);
          continue;
        }
        if (!inBounds(s, a) || terrainAt(s, a) === 'wall' || propAt(s, a) || unitAt(s, a)) continue;
        const b = step(here, d, 2);
        if (enemyAt(s, b)) out.push(b);
      }
      return out;
    }
    case 'bite':
    case 'smash':
    case 'swoop':
      return adjacent.filter((q) => !!enemyAt(s, q));
    default:
      return [];
  }
}

/** 결계 벽 세 칸: 고른 칸과, 마왕에게서 본 방향의 옆 두 칸 */
export function wallTiles(s: BattleState, from: Pos, at: Pos): Pos[] {
  const vertical = Math.abs(at.x - from.x) >= Math.abs(at.y - from.y);
  const side = vertical ? [{ x: at.x, y: at.y - 1 }, { x: at.x, y: at.y + 1 }] : [{ x: at.x - 1, y: at.y }, { x: at.x + 1, y: at.y }];
  return [at, ...side].filter((q) => inBounds(s, q) && isFloor(terrainAt(s, q)) && !propAt(s, q));
}

/** 마왕 · 소환수 기술을 쓴다 */
export function resolveMaou(c: Ctx, u: Unit, skill: SkillId, at: Pos): void {
  const s = c.s;
  const m = s.maou;
  const cost = MANA_COST[skill] ?? 0;
  if (m && cost) m.mana -= cost;
  const kind = SUMMON_OF[skill];
  if (kind && m) {
    const spec = SUMMONS[kind];
    m.summoned += 1;
    const id = `${kind}${m.summoned}`;
    const unit: Unit = {
      id,
      name: spec.name,
      side: 'ally',
      token: spec.token,
      color: spec.color,
      pos: { ...at },
      hp: spec.hp,
      maxHp: spec.hp,
      move: spec.move,
      skills: [spec.skill],
      summoned: true,
      flier: spec.flier,
      down: false,
      bound: 0,
      rooted: false,
      blind: false,
      item: null,
      carrying: null,
      carriedBy: null,
      moved: true,
      acted: true,
      cd: {},
      gone: null,
    };
    s.units.push(unit);
    c.emit({ t: 'summon', id });
    return;
  }
  const foe = enemyAt(s, at);
  switch (skill) {
    case 'gravity': {
      c.emit({ t: 'sweep', id: u.id, tiles: block3(s, at) });
      c.emit({ t: 'text', at: { ...at }, text: '중력 짓누르기', color: '#b48ae8' });
      for (const p of block3(s, at)) {
        const e = countedAt(s, p);
        if (!e) continue;
        knockDown(c, e);
        damage(c, e, 1);
      }
      break;
    }
    case 'veil':
      if (m) m.veil = m.veilMax;
      c.emit({ t: 'text', at: { ...u.pos }, text: '어둠의 장막', color: '#b48ae8' });
      break;
    case 'lance':
      if (foe) damage(c, foe, 2 + (foe.armored ? 2 : 0));
      break;
    case 'wardwall':
      if (m) {
        const tiles = wallTiles(s, u.pos, at);
        for (const q of tiles) m.walls.push({ x: q.x, y: q.y, until: s.round + 3 });
        c.emit({ t: 'sweep', id: u.id, tiles });
        c.emit({ t: 'text', at: { ...at }, text: '결계 벽', color: '#b48ae8' });
      }
      break;
    case 'shadow':
      if (foe) {
        foe.bound = 2;
        s.intents = s.intents.filter((i) => i.by !== foe.id);
        c.emit({ t: 'bind', id: foe.id });
      }
      break;
    case 'pike':
      if (foe) damage(c, foe, 2, { crit: critFor(c) });
      break;
    case 'bite':
      if (foe) {
        damage(c, foe, 1, { crit: critFor(c) });
        knockDown(c, foe);
      }
      break;
    case 'smash': {
      const d = ALL_DIRS.find((dd) => {
        const q = step(u.pos, dd);
        return q.x === at.x && q.y === at.y;
      });
      if (foe && d !== undefined) {
        pushUnit(c, foe, d, 1, 1, true);
        knockDown(c, foe);
      }
      break;
    }
    case 'swoop':
      if (foe) damage(c, foe, 2, { crit: critFor(c) });
      break;
    case 'wave': {
      // 원작 95장: 손을 저으면 검은 파도가 수십을 쓸어 낸다
      const tiles = waveTiles(s, u.pos, at);
      const d = ALL_DIRS.find((dd) => {
        const q = step(u.pos, dd);
        return q.x === at.x && q.y === at.y;
      });
      c.emit({ t: 'sweep', id: u.id, tiles });
      c.emit({ t: 'text', at: { ...at }, text: '검은 파도', color: '#b48ae8' });
      if (d === undefined) break;
      // 먼 쪽부터 민다(앞의 적이 뒤의 적에 막히지 않게)
      for (const p of [...tiles].reverse()) {
        const e = countedAt(s, p);
        if (!e) continue;
        pushUnit(c, e, d, 2, 1, true);
        knockDown(c, e);
      }
      break;
    }
    case 'unveil':
      // 원작 95장의 다른 밤: 장막을 거두고, 칼도 마법도 없이 그 아이 앞에 선다
      s.flags = { ...s.flags, unveil: 1 };
      if (m) m.veil = 0;
      c.emit({ t: 'text', at: { ...u.pos }, text: '장막을 거두었다', color: '#e0d0f0' });
      break;
  }
}

/** 턴이 바뀔 때: 마력이 차고, 장막이 걷히고, 다 된 결계 벽이 사라진다 */
export function maouNewRound(c: Ctx): void {
  const m = c.s.maou;
  if (!m) return;
  m.mana = Math.min(m.max, m.mana + m.income);
  m.veil = 0;
  m.walls = m.walls.filter((w) => w.until >= c.s.round);
}

/**
 * 적의 공격이 p 칸에 떨어질 때: 장막이 덮는 칸이고 센 적의 공격이면 튕긴다(true).
 * 삼키는 장막이면 튕긴 마법이 마력이 된다.
 */
export function veilDeflects(c: Ctx, e: Unit, p: Pos, dmg: number): boolean {
  const s = c.s;
  const m = s.maou;
  const king = maouUnit(s);
  if (!m || !king || m.veil <= 0 || !counted(s, e) || dist(p, king.pos) > m.veilR) return false;
  m.veil = Math.max(0, m.veil - dmg);
  const magic = !!e.ai?.magic;
  if (magic && m.devour) m.mana = Math.min(m.max, m.mana + 1);
  c.emit({ t: 'veil', id: e.id, at: { ...p }, magic: magic && m.devour });
  return true;
}

/** 잿빛 칼(MB5의 소년병)에 다친 마왕: 상처가 아물지 않아 마력 상한이 준다 */
export function scarKing(c: Ctx, e: Unit, victim: Unit): void {
  const m = c.s.maou;
  if (!m || !e.scarring || victim.id !== 'maou') return;
  m.scar += 2;
  m.max = Math.max(4, m.max - 2);
  m.mana = Math.min(m.mana, m.max);
  c.emit({ t: 'text', at: { ...victim.pos }, text: '상처가 아물지 않는다', color: '#9a9aa6' });
}

/** 지금 마왕의 장막이 덮는 칸(화면용) */
export function veilTiles(s: BattleState): Pos[] {
  const m = s.maou;
  const king = maouUnit(s);
  if (!m || !king || m.veil <= 0) return [];
  return within(s, king.pos, m.veilR).filter((q) => terrainAt(s, q) !== 'wall');
}

export const maouName = (s: BattleState): string => (maouUnit(s) ? getUnit(s, 'maou').name : '마왕');
