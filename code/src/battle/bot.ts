import { dist, getUnit, markAt, propAt, unitAt } from './board';
import { Battle } from './battle';
import type { BattleState, Pos, SkillId } from './types';

/**
 * 시험용 봇(테스트에서만 쓴다): 아군 한 명씩, 이동 + 행동의 모든 조합을 돌려 보고 판이 가장 좋아지는 것을 고른다.
 * 전투판이 이길 수 있는지, 엔진이 어떤 수에도 깨지지 않는지 확인하는 데 쓴다.
 */
export function cloneBattle(b: Battle): Battle {
  const c = new Battle(b.map, b.opts);
  c.s = JSON.parse(JSON.stringify(b.s)) as BattleState;
  return c;
}

export function evaluate(s: BattleState): number {
  if (s.result) return s.result.win ? 1e6 + s.result.code : -1e6;
  let v = 0;
  for (const u of s.units) {
    if (u.side === 'enemy') {
      if (u.gone) v += 60;
      else {
        v += (u.maxHp - u.hp) * 4 + ((u.maxMorale ?? 0) - (u.morale ?? 0)) * 8;
        v += (u.down ? 6 : 0) + (u.bound ? 6 : 0) + (u.rooted ? 2 : 0) + (u.blind ? 2 : 0);
      }
    } else {
      if (u.gone === 'ko') v -= 80;
      v -= (u.maxHp - u.hp) * 8;
    }
  }
  for (const i of s.intents) {
    const e = s.units.find((u) => u.id === i.by);
    if (!e || e.gone || e.down || e.bound) continue;
    for (const p of i.tiles) {
      const u = unitAt(s, p);
      if (u?.side === 'ally') v -= i.dmg * 12 * (u.vip ? 2 : 1);
      else if (u && u.id !== e.id) v += i.dmg * 4;
    }
  }
  for (const p of s.nextEvent?.tiles ?? []) if (unitAt(s, p)?.side === 'ally') v -= 10;
  v += s.momentum * 2;
  // 멀리 있는 적에게 다가가게(돌파전에서 남은 적을 쫓도록)
  const foes = s.units.filter((u) => u.side === 'enemy' && !u.gone && !u.carriedBy);
  if (s.mapId === 'B02' && foes.length) {
    for (const u of s.units) {
      if (u.side !== 'ally' || u.gone) continue;
      v -= Math.min(...foes.map((e) => dist(u.pos, e.pos))) * 1.5;
    }
  }
  if (s.mapId === 'T01') {
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) if (markAt(s, { x, y }) === 'target' && propAt(s, { x, y })?.kind === 'log') v += 200;
  }
  if (s.mapId === 'B01') {
    const soen = getUnit(s, 'soen');
    const at = soen.carriedBy ? getUnit(s, soen.carriedBy).pos : soen.pos;
    v -= Math.min(dist(at, { x: 3, y: 5 }), dist(at, { x: 4, y: 5 })) * 15;
  }
  if (s.mapId === 'B03') {
    const arthur = getUnit(s, 'arthur');
    const gate = Math.min(dist(arthur.pos, { x: 3, y: 0 }), dist(arthur.pos, { x: 4, y: 0 }));
    v -= gate * (s.wavesLeft.length ? 2 : 14);
    v += s.tokens * 3;
    const held = !s.units.some((u) => u.side === 'enemy' && !u.gone && !u.fleeing && dist(u.pos, arthur.pos) <= 2);
    if (!s.wavesLeft.length && gate === 0 && held) v += 500;
  }
  return v;
}

export interface BotMove {
  id: string;
  to: Pos | null;
  skill: SkillId | null;
  at?: Pos;
  then?: Pos;
}

function apply(b: Battle, m: BotMove): void {
  if (m.to) b.move(m.id, m.to);
  if (b.done) return;
  if (m.skill && m.at) b.act(m.id, m.skill, m.at, m.then);
  else if (!m.skill) b.wait(m.id);
}

/** 지금 판에서 가장 좋은 한 수(한 사람의 이동 + 행동) */
export function bestMove(b: Battle, score: (s: BattleState) => number = evaluate): BotMove | null {
  let best: { m: BotMove; v: number } | null = null;
  const consider = (m: BotMove) => {
    const c = cloneBattle(b);
    try {
      apply(c, m);
    } catch {
      return;
    }
    const v = score(c.s);
    if (!best || v > best.v) best = { m, v };
  };
  for (const u of b.ready()) {
    const dests: Array<Pos | null> = [null, ...[...b.moves(u.id).values()].map((path) => path[path.length - 1])];
    for (const to of dests) {
      const c = cloneBattle(b);
      if (to) c.move(u.id, to);
      if (c.done) {
        consider({ id: u.id, to, skill: null });
        continue;
      }
      consider({ id: u.id, to, skill: null });
      for (const sv of c.skills(u.id)) {
        if (!sv.check.ok) continue;
        for (const t of c.targets(u.id, sv.id)) {
          if (t.to) for (const then of t.to) consider({ id: u.id, to, skill: sv.id, at: t.at, then });
          else consider({ id: u.id, to, skill: sv.id, at: t.at });
        }
      }
    }
  }
  return best ? (best as { m: BotMove }).m : null;
}

/** 아군 턴 하나를 봇이 둔다(턴 끝까지) */
export function botRound(b: Battle, score: (s: BattleState) => number = evaluate): void {
  for (let guard = 0; guard < 12 && !b.done && b.ready().length; guard++) {
    const m = bestMove(b, score);
    if (!m) break;
    apply(b, m);
  }
  if (!b.done) b.endTurn();
}

export function botPlay(b: Battle, maxRounds = 12, score: (s: BattleState) => number = evaluate): Battle {
  for (let r = 0; r < maxRounds && !b.done; r++) botRound(b, score);
  return b;
}
