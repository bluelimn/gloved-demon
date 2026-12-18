import { dirTo, getUnit, inBounds, isHole, itemAt, propAt, roll, same, step, terrainAt, unitAt, idx } from './board';
import { PROPS, type BattleState, type Difficulty, type Dir, type Fx, type GoneReason, type Pos, type Prop, type Unit } from './types';

/** 운과 난이도(설계서 6.3 · 6.10) */
export const LUCK = {
  /** 문양의 떨림: 장갑 기술의 효과가 커진다 */
  crest: { story: 0.3, normal: 0.15, hard: 0.15 } as Record<Difficulty, number>,
  /** 아군의 강타(피해 +1) */
  crit: 0.15,
  /** 적의 강타(「이야기」에서는 없음) */
  enemyCrit: { story: 0, normal: 0.25, hard: 0.35 } as Record<Difficulty, number>,
  /** 적의 공격이 빗나감 */
  miss: 0.1,
  /** 그림자 새에 눈이 가려진 적은 더 빗나간다 */
  blindMiss: 0.5,
  /** 턴마다 되돌리기 횟수 */
  undo: { story: 99, normal: 1, hard: 0 } as Record<Difficulty, number>,
  /** 판 사건(나쁜 운)이 일어나는가 */
  events: { story: false, normal: true, hard: true } as Record<Difficulty, boolean>,
  /** 적의 피해 보정: 「보통」부터 서투르게 맞으면 버티지 못한다(설계서 6.10, G5 손보기) */
  enemyDmg: { story: -1, normal: 1, hard: 1 } as Record<Difficulty, number>,
  /** 기세가 이만큼 차면 필살기 */
  momentumMax: 8,
  /** 연쇄 최대 수 */
  chainMax: 3,
};

export type Source = 'player' | 'enemy' | 'event';

/** 행동 하나를 풀어 가는 동안의 맥락. 운은 key(누가·무엇을·어디에) + 순번으로 뽑는다. */
export class Ctx {
  readonly fx: Fx[] = [];
  private n = 0;
  constructor(
    readonly s: BattleState,
    readonly source: Source,
    readonly key: Array<string | number>,
    readonly breakthrough: boolean,
    /** 미리보기: 운을 모두 뺀다 */
    readonly noLuck = false,
  ) {}

  chance(tag: string, p: number): boolean {
    if (p <= 0 || this.noLuck) return false;
    return roll(this.s.seed, this.s.round, ...this.key, tag, this.n++) < p;
  }

  emit(f: Fx): void {
    this.fx.push(f);
  }

  gainMomentum(n: number): void {
    if (this.source === 'player' && this.breakthrough) this.s.momentum = Math.min(LUCK.momentumMax, this.s.momentum + n);
  }
}

export function loseMorale(c: Ctx, u: Unit, n: number): void {
  if (u.morale === undefined || u.gone || n <= 0 || u.fleeing) return;
  u.morale = Math.max(0, u.morale - n);
  c.emit({ t: 'morale', id: u.id, amount: -n });
  if (u.morale > 0) return;
  if (c.s.flee && u.side === 'enemy') startFleeing(c, u);
  else goAway(c, u, 'retreat');
}

/** 버팀이 꺾인 적이 달아나기 시작한다: 예고한 공격은 거두고, 다음 턴부터 판 가장자리로 간다 */
export function startFleeing(c: Ctx, u: Unit): void {
  if (u.fleeing || u.gone) return;
  u.fleeing = true;
  u.down = false;
  c.s.intents = c.s.intents.filter((i) => i.by !== u.id);
  c.emit({ t: 'flee', id: u.id });
}

export function goAway(c: Ctx, u: Unit, why: GoneReason): void {
  if (u.gone) return;
  u.gone = why;
  u.down = false;
  if (u.carrying) {
    const carried = getUnit(c.s, u.carrying);
    carried.carriedBy = null;
    carried.pos = { ...u.pos };
    u.carrying = null;
    c.emit({ t: 'drop', id: carried.id, at: carried.pos });
  }
  c.emit({ t: 'gone', id: u.id, why });
  if (why === 'fell') c.s.stats.fell += 1;
}

/** 피해. 아군이 준 피해는 강타(15%)가 붙을 수 있다. 돌려준 값 = 실제 피해 */
export function damage(c: Ctx, u: Unit, base: number, opts: { crit?: number } = {}): number {
  // 칠 수 없는 상대(차일 · 정령)는 맞지 않는다
  if (u.gone || base <= 0 || u.untouchable) return 0;
  let dmg = base;
  let crit = false;
  if (opts.crit && c.chance(`crit:${u.id}`, opts.crit)) {
    dmg += 1;
    crit = true;
  }
  u.hp = Math.max(0, u.hp - dmg);
  c.emit({ t: 'hit', id: u.id, dmg, crit });
  if (u.side === 'ally') c.s.stats.allyDamage += dmg;
  else c.gainMomentum(1);
  if (u.hp <= 0) {
    if (u.side === 'enemy' && u.undead) {
      // 눈 없는 것(4막): 쓰러져도 다음 턴 다시 일어난다. 증표도 없다
      if (!u.down) {
        u.down = true;
        u.downLeft = c.s.downTurns ?? 1;
        c.emit({ t: 'down', id: u.id });
        c.s.stats.knockdowns += 1;
      }
      c.emit({ t: 'text', at: { ...u.pos }, text: '쓰러졌다 — 다시 일어난다', color: '#b8b8c4' });
      return dmg;
    }
    if (u.side === 'enemy' && c.s.lethal) {
      // 목숨을 앗는 싸움(B03): 쓰러뜨린 만큼 전공 증표가 쌓인다
      if (c.source === 'player') {
        c.s.stats.slain += 1;
        if (u.fleeing) c.s.stats.cutFleeing += 1;
        c.s.tokens += 1;
        c.emit({ t: 'token', id: u.id, total: c.s.tokens });
      }
      goAway(c, u, 'ko');
      return dmg;
    }
    goAway(c, u, u.side === 'enemy' ? 'retreat' : 'ko');
    return dmg;
  }
  loseMorale(c, u, dmg);
  return dmg;
}

/** 전공 증표가 쌓일수록 세진다(설계서 3.2 아서): 3개부터 +1, 6개부터 +2 */
export const tokenBonus = (s: BattleState): number => (s.tokens >= 6 ? 2 : s.tokens >= 3 ? 1 : 0);

/** 아군이 일으킨 피해의 강타 확률(적이 일으킨 피해에는 붙지 않는다) */
export const critFor = (c: Ctx): number => (c.source === 'player' ? LUCK.crit : 0);

export function knockDown(c: Ctx, u: Unit): void {
  if (u.side !== 'enemy' || u.gone || u.down || u.untouchable) return;
  u.down = true;
  u.downLeft = c.s.downTurns ?? 1;
  c.emit({ t: 'down', id: u.id });
  c.s.stats.knockdowns += 1;
  c.gainMomentum(1);
  loseMorale(c, u, 1);
}

export function damageProp(c: Ctx, o: Prop, dmg: number): void {
  if (PROPS[o.kind].hp >= 99) return;
  o.hp -= dmg;
  c.emit({ t: 'hitProp', prop: o.id, dmg });
  if (o.hp <= 0) removeProp(c, o, 'break');
}

export function removeProp(c: Ctx, o: Prop, how: 'break' | 'sink'): void {
  c.s.props = c.s.props.filter((p) => p.id !== o.id);
  c.emit(how === 'break' ? { t: 'breakProp', prop: o.id, at: o.pos } : { t: 'sink', prop: o.id, at: o.pos });
}

/** 사물이 물·구덩이에 들어갔을 때: 나무판·통나무는 다리가 되고 나머지는 가라앉는다 */
export function propIntoHole(c: Ctx, o: Prop, at: Pos): void {
  if (PROPS[o.kind].bridge) {
    c.s.terrain[idx(c.s, at)] = 'bridge';
    c.s.props = c.s.props.filter((p) => p.id !== o.id);
    c.emit({ t: 'bridge', at, prop: o.id });
  } else removeProp(c, o, 'sink');
}

/** 밀린 적의 공격 예고도 같이 밀려난다(넘어지지 않았을 때만 남아 있다) */
function shiftIntent(c: Ctx, u: Unit, from: Pos): void {
  const intent = c.s.intents.find((i) => i.by === u.id);
  if (!intent || same(from, u.pos)) return;
  const dx = u.pos.x - from.x;
  const dy = u.pos.y - from.y;
  intent.tiles = intent.tiles.map((t) => ({ x: t.x + dx, y: t.y + dy })).filter((t) => inBounds(c.s, t));
}

/**
 * 인물을 d 쪽으로 n칸 민다(설계서 6.5 연쇄).
 *  - 벽·사물에 부딪히면: 1 피해 + 넘어짐(사물도 1 피해)
 *  - 다른 인물에 부딪히면: 둘 다 1 피해, 민 쪽은 넘어짐. 부딪힌 쪽이 적이면 넘어지며 1칸 밀린다(최대 3연쇄)
 *  - 물·구덩이: 빠져서 물러난다
 * 아군은 밀리지 않는다(버틴다) — 적을 아군 쪽으로 밀면 아군도 1 피해를 입는다.
 */
export function pushUnit(c: Ctx, u: Unit, d: Dir, n: number, chain = 1, forceDown = false): void {
  if (u.gone || u.side === 'ally' || u.untouchable) return;
  const start = { ...u.pos };
  const flush = () => {
    if (!same(start, u.pos)) c.emit({ t: 'push', id: u.id, from: start, to: { ...u.pos } });
  };
  for (let k = 0; k < n; k++) {
    const p = step(u.pos, d);
    const t = terrainAt(c.s, p);
    if (!inBounds(c.s, p) || t === 'wall') {
      flush();
      c.emit({ t: 'bump', at: p });
      damage(c, u, 1, { crit: critFor(c) });
      knockDown(c, u);
      return;
    }
    const prop = propAt(c.s, p);
    if (prop) {
      flush();
      c.emit({ t: 'bump', at: p });
      damage(c, u, 1, { crit: critFor(c) });
      knockDown(c, u);
      damageProp(c, prop, 1);
      return;
    }
    const other = unitAt(c.s, p);
    if (other) {
      flush();
      c.emit({ t: 'bump', at: p });
      damage(c, u, 1, { crit: critFor(c) });
      knockDown(c, u);
      const link = chain + 1;
      c.s.stats.maxChain = Math.max(c.s.stats.maxChain, link);
      c.emit({ t: 'chain', n: link });
      c.gainMomentum(1);
      damage(c, other, 1, { crit: critFor(c) });
      if (other.side === 'enemy' && !other.gone) {
        knockDown(c, other);
        if (link < LUCK.chainMax) pushUnit(c, other, d, 1, link);
      }
      return;
    }
    u.pos = p;
    if (isHole(t)) {
      flush();
      c.emit({ t: 'fall', id: u.id, at: p });
      c.gainMomentum(2);
      goAway(c, u, 'fell');
      return;
    }
  }
  flush();
  if (forceDown) knockDown(c, u);
  if (!u.down) shiftIntent(c, u, start);
}

/**
 * 사물을 민다. 구르는 것(통나무·바퀴·통)은 막힐 때까지 간다.
 * 사람에게 굴러가 부딪히면 그 사람이 1 피해 + 넘어짐(원작 5장: 바퀴에 발이 걸려 쓰러진 용사).
 */
export function pushProp(c: Ctx, o: Prop, d: Dir, n: number): void {
  const def = PROPS[o.kind];
  const start = { ...o.pos };
  const roll = def.rolls;
  const limit = roll ? 99 : n;
  const flush = () => {
    if (!same(start, o.pos)) c.emit({ t: 'pushProp', prop: o.id, from: start, to: { ...o.pos }, roll });
  };
  for (let k = 0; k < limit; k++) {
    const p = step(o.pos, d);
    const t = terrainAt(c.s, p);
    if (!inBounds(c.s, p) || t === 'wall' || propAt(c.s, p)) {
      flush();
      if (k === 0) c.emit({ t: 'bump', at: p });
      return;
    }
    const other = unitAt(c.s, p);
    if (other) {
      flush();
      c.emit({ t: 'bump', at: p });
      damage(c, other, 1, { crit: critFor(c) });
      knockDown(c, other);
      return;
    }
    o.pos = p;
    const item = itemAt(c.s, p);
    if (item) c.s.items = c.s.items.filter((i) => i !== item);
    if (isHole(t)) {
      flush();
      propIntoHole(c, o, p);
      return;
    }
  }
  flush();
}

/** 끌어당기기: 사이가 비어 있어야 한다. 물을 건너 당기면 빠진다. */
export function pullUnit(c: Ctx, puller: Unit, u: Unit, n: number, down: boolean): void {
  const d = dirTo(u.pos, puller.pos);
  if (d === null) return;
  const room = Math.max(0, Math.abs(u.pos.x - puller.pos.x) + Math.abs(u.pos.y - puller.pos.y) - 1);
  const k = Math.min(n, room);
  if (k > 0) pushUnit(c, u, d, k, 1, down);
  else if (down) knockDown(c, u);
}

/** 서 있는 칸의 물건을 줍는다(한 사람이 하나만) */
export function pickUp(c: Ctx, u: Unit): void {
  if (u.side !== 'ally' || u.item) return;
  const item = itemAt(c.s, u.pos);
  if (!item) return;
  c.s.items = c.s.items.filter((i) => i !== item);
  u.item = item.kind;
  c.emit({ t: 'pickup', id: u.id, item: item.kind, at: { ...u.pos } });
}

/** 업은 사람의 위치를 업은 사람에게 맞춘다 */
export function syncCarried(s: BattleState, carrier: Unit): void {
  if (!carrier.carrying) return;
  const carried = getUnit(s, carrier.carrying);
  carried.pos = { ...carrier.pos };
}
