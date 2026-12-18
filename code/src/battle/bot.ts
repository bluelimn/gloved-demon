import { dist, getUnit, markAt, propAt, unitAt } from './board';
import { Battle } from './battle';
import { nearGrey } from './maps';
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
      // 칠 수 없는 상대(차일 · 정령)는 셈하지 않는다
      if (u.untouchable) continue;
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
      if (u?.side === 'ally' && !u.tied) v -= (i.dmg * 12 + (i.gimmick ? 8 : 0)) * (u.vip ? 2 : 1);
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
  if (s.mapId === 'H02') {
    // 정찰병: 빠져나가면 진다. 멈춰 있으면(넘어짐 · 쓰러짐) 좋고, 출구에서 멀수록 좋다
    for (const u of s.units) {
      if (u.side !== 'enemy') continue;
      if (u.gone === 'escaped') v -= 2000;
      else if (u.gone) v += 40;
      else {
        v += u.down ? 40 : 0;
        v += Math.min(u.pos.x, 7) * 12;
        const near = s.units.filter((a) => a.side === 'ally' && !a.gone).map((a) => dist(a.pos, u.pos));
        v -= Math.min(...near) * 6;
      }
    }
  }
  if (s.mapId === 'H03') {
    // 광장 어귀(위쪽 금빛 칸)까지: 가장 가까운 두 사람의 거리
    const goal = [
      { x: 3, y: 0 },
      { x: 4, y: 0 },
    ];
    const d = s.units
      .filter((u) => u.side === 'ally' && !u.gone)
      .map((u) => Math.min(...goal.map((g) => dist(u.pos, g))))
      .sort((a, b) => a - b);
    v -= ((d[0] ?? 9) + (d[1] ?? 9)) * 16;
  }
  if (s.mapId === 'H04') {
    // 묶인 동료의 남은 뿌리, 그리고 풀어 줄 사람이 묶인 동료에게서 얼마나 먼가
    const tied = s.units.filter((u) => u.side === 'ally' && (u.tied ?? 0) > 0);
    v -= tied.reduce((n, u) => n + (u.tied ?? 0), 0) * 60;
    for (const u of s.units) {
      if (u.side !== 'ally' || u.gone || u.tied) continue;
      if (tied.length) v -= Math.min(...tied.map((t) => dist(t.pos, u.pos))) * 6;
    }
  }
  if ((s.mapId === 'B06' || s.mapId === 'S01') && foes.length) {
    // 돌파전: 남은 적에게 다가간다. B06 의 소엔은 회색 광석 짐마차 곁을 피한다
    for (const u of s.units) {
      if (u.side !== 'ally' || u.gone || u.id === 'soen') continue;
      const live = foes.filter((e) => !e.untouchable);
      if (live.length) v -= Math.min(...live.map((e) => dist(u.pos, e.pos))) * 1.5;
    }
    const soen = s.units.find((u) => u.id === 'soen');
    if (s.mapId === 'B06' && soen && !soen.gone && nearGrey(s, soen.pos)) v -= 60;
    if (s.mapId === 'B06') v += s.units.filter((u) => u.side === 'enemy' && !u.gone && (u.bound > 0 || u.down)).length * 10;
  }
  if (s.mapId === 'B07' || s.mapId === 'K01' || s.mapId === 'B09' || s.mapId === 'B13' || s.mapId === 'B13w' || s.mapId === 'G01') {
    // 빠져나가기: 빠져나간 사람은 크게, 남은 사람은 가장 가까운 출구까지의 거리만큼 뺀다(B07 · B09 · B13 은 모두 · K01 · G01 은 피난민 · 가족만)
    const exits: Pos[] = [];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (markAt(s, { x, y }) === 'exit') exits.push({ x, y });
    const runners = s.mapId === 'K01' ? ['old', 'child', 'mother'] : s.mapId === 'G01' ? ['fam_old', 'fam_child', 'fam_mother', 'fam_kid'] : null;
    for (const u of s.units) {
      if (u.side !== 'ally' || (runners && !runners.includes(u.id))) continue;
      // B13: 수레가 먼저, 사람은 나중(먼저 빠져나가면 수레를 지킬 손이 준다)
      const late = (s.mapId === 'B13' || s.mapId === 'B13w') && !u.id.startsWith('cart') && !u.id.startsWith('walk');
      if (u.gone === 'escaped') v += late ? 120 : 300;
      else if (!u.gone && !u.carriedBy) v -= Math.min(...exits.map((p) => dist(u.pos, p))) * (late ? 6 : 25);
    }
    if (runners) {
      // 지키는 쪽은 피난민과 병사 사이에 선다
      for (const u of s.units) {
        if (u.side !== 'ally' || u.gone || runners.includes(u.id) || !foes.length) continue;
        const live = foes.filter((e) => !e.untouchable);
        if (live.length) v -= Math.min(...live.map((e) => dist(u.pos, e.pos))) * 2;
      }
    }
  }
  if (s.mapId === 'B10') {
    // 수문 아래 칸(7, 2)으로 차일을 보낸다
    const chail = getUnit(s, 'chail');
    if (!chail.gone) v -= dist(chail.pos, { x: 7, y: 2 }) * 25;
    for (const u of s.units) {
      if (u.side !== 'ally' || u.gone || u.id === 'chail' || u.id === 'soen' || !foes.length) continue;
      v -= Math.min(...foes.map((e) => dist(u.pos, e.pos))) * 1.5;
    }
  }
  if (s.mapId === 'B11') {
    // 차일 · 드위크는 잿빛 칼에게로, 소엔은 그 곁을 피한다. 붙잡은 턴에는 드위크가 친다
    const blade = s.units.find((u) => u.id === 'greyblade' && !u.gone);
    if (blade) {
      for (const id of ['chail', 'dwik']) {
        const u = getUnit(s, id);
        if (!u.gone) v -= dist(u.pos, blade.pos) * 10;
      }
      if (s.flags?.caught === s.round) v += 120;
      const soen = getUnit(s, 'soen');
      if (!soen.gone && Math.abs(soen.pos.x - blade.pos.x) <= 1 && Math.abs(soen.pos.y - blade.pos.y) <= 1) v -= 80;
    }
  }
  if (s.mapId === 'B12') {
    // 드위크는 돌담(Q) 곁으로, 차일은 핵심 돌 곁으로, 용사는 붉은 테 칸으로
    const key = s.props.find((o) => o.kind === 'keystone');
    const hero = getUnit(s, 'spearhero');
    if (key) {
      const dw = getUnit(s, 'dwik');
      if (!s.flags?.seen && !dw.gone) v -= dist(dw.pos, key.pos) * 15;
      const ch = getUnit(s, 'chail');
      if (!ch.gone) v -= dist(ch.pos, key.pos) * 6;
      if (!hero.gone && markAt(s, hero.pos) === 'roof') v += 150 + (hero.down || hero.rooted ? 80 : 0);
      if (!hero.gone) v -= dist(hero.pos, { x: 2, y: 3 }) * 6;
    }
  }
  if (s.mapId === 'H05') {
    // 달아나는 넷: 빠져나가면 진다. 쫓는 사람은 가까운 도망자에게
    for (const u of s.units) {
      if (u.side !== 'enemy') continue;
      if (u.gone === 'escaped') v -= 2000;
      else if (!u.gone) {
        v -= u.pos.x * 12;
        const near = s.units.filter((a) => a.side === 'ally' && !a.gone).map((a) => dist(a.pos, u.pos));
        if (near.length) v -= Math.min(...near) * 6;
      }
    }
    v += (s.flags?.caught ?? 0) * 200;
  }
  if (s.mapId === 'H06' || s.mapId === 'H08') {
    // 금빛 칸까지: 가장 가까운 두 사람의 거리
    const goal: Pos[] = [];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (markAt(s, { x, y }) === 'target') goal.push({ x, y });
    const d = s.units
      .filter((u) => u.side === 'ally' && !u.gone)
      .map((u) => Math.min(...goal.map((g) => dist(u.pos, g))))
      .sort((a, b) => a - b);
    v -= ((d[0] ?? 9) + (d[1] ?? 9)) * 16;
  }
  if (s.mapId === 'H07') {
    const cart = getUnit(s, 'sealed');
    if (cart.gone === 'escaped') v += 500;
    else if (!cart.gone) v -= (s.w - 1 - cart.pos.x) * 30;
    for (const u of s.units) {
      if (u.side !== 'ally' || u.gone || u.id === 'sealed') continue;
      v -= dist(u.pos, cart.pos) * 3;
    }
  }
  if (s.mapId === 'H09') {
    // 수레 곁에 닿는다
    const carts = s.units.filter((u) => u.id.startsWith('runcart') && !u.gone);
    for (const u of s.units) {
      if (u.side !== 'ally' || u.gone || !carts.length) continue;
      v -= Math.min(...carts.map((k) => dist(u.pos, k.pos))) * 20;
    }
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
