import { counted, dist, getUnit, markAt, propAt, unitAt } from './board';
import { Battle } from './battle';
import { B16_WEDGE_SPOTS, B17_GATE, b19Wet, nearGrey } from './maps';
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
      else if (u.undead) {
        // 눈 없는 것은 체력을 깎아도 다시 일어난다: 넘어뜨리고 · 묶고 · 소리로 끌어내는 것만 셈한다
        v += (u.down ? 8 : 0) + (u.bound >= 50 ? 55 : u.bound ? 12 : 0) + (u.rooted ? 4 : 0) + (u.lured ? 5 : 0);
      } else {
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
  return v + evaluateAct4(s) + evaluateMaou(s) + evaluateAct5(s) + evaluateAct6(s);
}

/** 6막(차일 B21 ~ B24 · 외전 BD1 · TE1 · 용사 H14 · H15 · 마왕 MB8)의 길잡이 */
function evaluateAct6(s: BattleState): number {
  if (!/^(B2[1-4]|BD1|TE1|H1[45]|MB8)$/.test(s.mapId)) return 0;
  let v = 0;
  const allies = s.units.filter((u) => u.side === 'ally');
  const incoming = new Map<string, number>();
  for (const i of s.intents) {
    const e = s.units.find((u) => u.id === i.by);
    if (!e || e.gone || e.down || e.bound) continue;
    for (const p of i.tiles) {
      const u = unitAt(s, p);
      if (u?.side === 'ally' && !u.tied && !u.untouchable) incoming.set(u.id, (incoming.get(u.id) ?? 0) + i.dmg);
    }
  }
  for (const [id, dmg] of incoming) if (dmg >= getUnit(s, id).hp) v -= 300;
  const undead = s.units.filter((u) => u.side === 'enemy' && u.undead && !u.gone && u.bound < 50);
  switch (s.mapId) {
    case 'B21': {
      const ch = getUnit(s, 'chail');
      if (ch.gone) return v;
      const axles = s.flags?.axles ?? 0;
      v += axles * 500;
      const seen = s.intents.some((i) => i.tiles.some((t) => t.x === ch.pos.x && t.y === ch.pos.y));
      if (seen) v -= (s.flags?.watch ?? 0) >= 1 ? 5000 : 150;
      const carts = s.props.filter((o) => o.kind === 'supplycart');
      if (axles >= 3 || (axles >= 2 && s.round >= 6) || !carts.length) v -= Math.min(...exitTiles(s).map((p) => dist(ch.pos, p))) * 40;
      else v -= Math.min(...carts.map((o) => dist(ch.pos, o.pos))) * 30;
      return v;
    }
    case 'B22':
    case 'B23': {
      v += s.units.filter((u) => u.side === 'enemy' && u.undead && (u.gone === 'rest' || u.gone === 'fell')).length * 120;
      const ch = getUnit(s, 'chail');
      const gate = s.props.find((o) => o.kind === 'sluice');
      if (!s.flags?.flooded && gate && !ch.gone) v -= dist(ch.pos, gate.pos) * 25;
      // 아래로 밀고 드는 것은 크게 뺀다(B23 은 구덩이 끝에 닿으면 진다)
      for (const u of undead) v -= u.pos.y * (s.mapId === 'B23' ? 25 : 6);
      // B23: 아군과 맞붙지 않은 것은 턴 끝에 한 칸 밀려 내려온다 — 구덩이 가까이에서 풀려 있으면 위험하다
      if (s.mapId === 'B23') {
        for (const u of undead) {
          const held = allies.some((a) => !a.gone && !a.carriedBy && dist(a.pos, u.pos) <= 1);
          if (!held && !u.down && u.pos.y >= s.h - 4) v -= u.pos.y >= s.h - 3 ? 900 : 250;
        }
      }
      // 방패벽은 눈 없는 것 쪽으로
      for (const a of allies) {
        if (a.gone || a.id === 'soen' || a.id === 'chail' || !undead.length) continue;
        v -= Math.min(...undead.map((e) => dist(a.pos, e.pos))) * 3;
      }
      const soen = getUnit(s, 'soen');
      if (!soen.gone) v += soen.hp * 30;
      return v;
    }
    case 'B24': {
      const ch = getUnit(s, 'chail');
      if (ch.gone) return v;
      // 돌벽의 빈 틈(6, 1) 아래 세로 줄(6, 3) · (6, 4)에 다리 둘
      const bridges = [3, 4].filter((y) => s.terrain[y * s.w + 6] === 'bridge').length;
      v += bridges * 700;
      if (ch.pos.y <= 1) v += 3000;
      else if (bridges >= 2) v += 600 - dist(ch.pos, { x: 6, y: 3 }) * 50;
      else {
        const logs = s.props.filter((o) => o.kind === 'log');
        v -= dist(ch.pos, { x: 6, y: 6 }) * 30;
        if (logs.length) v -= Math.min(...logs.map((o) => dist(ch.pos, o.pos))) * 10;
      }
      const b = s.units.find((u) => u.id === 'baldric' && !u.gone);
      const arthur = s.units.find((u) => u.id === 'arthur' && !u.gone);
      if (b && arthur) v -= dist(arthur.pos, b.pos) * 15;
      for (const a of allies) {
        if (a.gone || a.id === 'chail' || a.id === 'arthur' || !undead.length) continue;
        v -= Math.min(...undead.map((e) => dist(a.pos, e.pos))) * 2;
      }
      return v;
    }
    case 'BD1': {
      v += s.units.filter((u) => u.side === 'enemy' && u.gone).length * 40;
      for (const id of ['zs1', 'zs2', 'zs3', 'zs4']) {
        const z = getUnit(s, id);
        if (!z.gone) v -= Math.abs(z.pos.y - 3) * 20;
      }
      return v;
    }
    case 'TE1':
    case 'H14': {
      const exits = exitTiles(s);
      const carriers = allies.filter((u) => !u.gone && !u.carriedBy && (u.skills.includes('carry') || s.mapId === 'H14'));
      const need = s.mapId === 'TE1' ? ['w1', 'w2', 'w3'] : ['teo', 'r1', 'r2'];
      for (const id of need) {
        const u = getUnit(s, id);
        if (u.gone === 'escaped') v += 500;
        else if (u.gone) v -= 500;
        else if (u.carriedBy) v -= Math.min(...exits.map((p) => dist(getUnit(s, u.carriedBy!).pos, p))) * 25 + 50;
        else if (s.mapId === 'TE1') v -= Math.min(...carriers.filter((c) => !c.carrying).map((c) => dist(c.pos, u.pos)), 20) * 15 + 200;
        else v -= Math.min(...exits.map((p) => dist(u.pos, p))) * 30;
        if (!u.gone && s.mapId === 'H14' && u.hp < u.maxHp) v -= 40;
      }
      if (s.mapId === 'TE1') {
        const fin = getUnit(s, 'fin');
        if (fin.hp < fin.maxHp) v -= 200;
      } else {
        for (const a of allies) {
          if (a.gone || need.includes(a.id) || !undead.length) continue;
          v -= Math.min(...undead.map((e) => dist(a.pos, e.pos))) * 3;
        }
      }
      return v;
    }
    case 'H15': {
      const k = getUnit(s, 'maou');
      const luka = getUnit(s, 'luka');
      if (s.flags?.pierce && !luka.gone) {
        v += (k.maxHp - k.hp) * 200;
        v -= dist(luka.pos, k.pos) * 30;
      }
      return v;
    }
    case 'MB8': {
      // 그 아이를 「본」 왕: 짓누르지 않고, 가까이 올 때까지 기다린다(장막을 거두는 길)
      const boy = s.units.find((u) => u.id === 'boy' && !u.gone);
      const king = s.units.find((u) => u.id === 'maou' && !u.gone);
      if (boy && king && s.maou && s.maou.sem >= 3) v -= (boy.down ? 500 : 0) + dist(boy.pos, king.pos) * 10;
      return v;
    }
  }
  return v;
}

/** 5막(차일 B19 · B20, 용사 H12 · H13)의 길잡이 */
function evaluateAct5(s: BattleState): number {
  if (!/^(B19|B20|H12|H13)$/.test(s.mapId)) return 0;
  let v = 0;
  const allies = s.units.filter((u) => u.side === 'ally');
  // 이번 예고에 맞으면 쓰러지는 아군은 크게 피한다(지켜야 할 신병 · 동료가 쓰러지면 진다)
  const incoming = new Map<string, number>();
  for (const i of s.intents) {
    const e = s.units.find((u) => u.id === i.by);
    if (!e || e.gone || e.down || e.bound) continue;
    for (const p of i.tiles) {
      const u = unitAt(s, p);
      if (u?.side === 'ally' && !u.tied) incoming.set(u.id, (incoming.get(u.id) ?? 0) + i.dmg);
    }
  }
  for (const [id, dmg] of incoming) if (dmg >= getUnit(s, id).hp) v -= 300;
  switch (s.mapId) {
    case 'B19': {
      const ch = getUnit(s, 'chail');
      if (ch.gone) return v;
      v += (s.flags?.bars ?? 0) * 400;
      if (s.flags?.drained) v -= Math.min(...exitTiles(s).map((p) => dist(ch.pos, p))) * 40;
      else {
        // 가장 낮은 빗장부터(먼저 잠긴다)
        const bars = s.props.filter((o) => o.kind === 'bar').sort((a, b) => b.pos.y - a.pos.y);
        if (bars.length) v -= dist(ch.pos, bars[0].pos) * 25;
      }
      if (b19Wet(s, ch.pos.y)) v -= 60;
      return v;
    }
    case 'B20': {
      const ch = getUnit(s, 'chail');
      const pulley = s.props.find((o) => o.kind === 'pulley');
      if (!s.flags?.gate && pulley && !ch.gone) v -= dist(ch.pos, pulley.pos) * 30;
      if (s.flags?.gate) v += 1500 + escapeScore(s, () => true);
      const foes = s.units.filter((u) => u.side === 'enemy' && !u.gone);
      for (const u of allies) {
        if (u.gone || u.id === 'chail' || !foes.length || s.flags?.gate) continue;
        v -= Math.min(...foes.map((e) => dist(u.pos, e.pos))) * 2;
      }
      return v;
    }
    case 'H12': {
      if (s.flags?.scouted) {
        const exits = exitTiles(s);
        for (const u of allies) if (!u.gone) v -= Math.min(...exits.map((p) => dist(u.pos, p))) * 25;
        return v + 1500 + (s.flags?.fin ? 200 : 0);
      }
      const d = allies.filter((u) => !u.gone).map((u) => dist(u.pos, { x: 5, y: 3 }));
      v -= Math.min(...d) * 30;
      return v;
    }
    case 'H13': {
      const recruits = ['teo', 'fin', 'recruit'];
      v += escapeScore(s, (id) => recruits.includes(id), exitTiles(s), 30);
      const foes = s.units.filter((u) => u.side === 'enemy' && !u.gone && u.bound < 50);
      for (const u of allies) {
        if (u.gone || recruits.includes(u.id) || !foes.length) continue;
        v -= Math.min(...foes.map((e) => dist(u.pos, e.pos))) * 3;
      }
      for (const id of recruits) {
        const r = getUnit(s, id);
        if (!r.gone && r.hp < r.maxHp) v -= 40;
      }
      return v;
    }
  }
  return v;
}

/** 빠져나가기(4막 판들): 빠져나간 사람은 크게, 남은 사람은 가장 가까운 출구까지의 거리만큼 뺀다 */
function escapeScore(s: BattleState, who: (id: string) => boolean, exits = exitTiles(s), w = 25): number {
  let v = 0;
  for (const u of s.units) {
    if (u.side !== 'ally' || !who(u.id)) continue;
    if (u.gone === 'escaped') v += 300;
    else if (!u.gone && !u.carriedBy && exits.length) v -= Math.min(...exits.map((p) => dist(u.pos, p))) * w;
  }
  return v;
}
const exitTiles = (s: BattleState): Pos[] => {
  const out: Pos[] = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (markAt(s, { x, y }) === 'exit') out.push({ x, y });
  return out;
};

/** 4막 · 외전 셋 · 용사 4막(M6)의 판마다 길잡이 */
function evaluateAct4(s: BattleState): number {
  let v = 0;
  const all = () => true;
  if (!/^(B1[4-8]|SM1|DW1|EI1|H1[01])$/.test(s.mapId)) return 0;
  // 이번 예고들에 맞으면 쓰러지는 아군은 크게 피한다(여럿이 같은 칸을 노리면 더해서)
  const incoming = new Map<string, number>();
  for (const i of s.intents) {
    const e = s.units.find((u) => u.id === i.by);
    if (!e || e.gone || e.down || e.bound) continue;
    for (const p of i.tiles) {
      const u = unitAt(s, p);
      if (u?.side === 'ally' && !u.tied) incoming.set(u.id, (incoming.get(u.id) ?? 0) + i.dmg);
    }
  }
  for (const [id, dmg] of incoming) if (dmg >= getUnit(s, id).hp) v -= 150;
  switch (s.mapId) {
    case 'B14':
    case 'SM1':
      return v + escapeScore(s, all);
    case 'EI1':
      return v + escapeScore(s, (id) => id === 'sam', exitTiles(s), 40);
    case 'B15': {
      v += s.units.filter((u) => u.side === 'enemy' && u.undead && (u.gone || u.bound >= 50)).length * 150;
      const soen = getUnit(s, 'soen');
      if (!soen.gone && markAt(s, soen.pos) === 'target') v += 60;
      for (const id of ['dwik', 'arthur']) {
        const u = getUnit(s, id);
        if (!u.gone) v -= Math.min(dist(u.pos, { x: 4, y: 4 }), dist(u.pos, { x: 4, y: 5 })) * 8;
      }
      return v;
    }
    case 'B16': {
      if (s.flags?.collapsed) return v + 1000 + escapeScore(s, all);
      v += (s.flags?.wedges ?? 0) * 300;
      const ch = getUnit(s, 'chail');
      const spots = B16_WEDGE_SPOTS.filter((p) => propAt(s, { x: p.x, y: p.y + 1 })?.kind === 'wedge');
      if (!ch.gone && spots.length) v -= Math.min(...spots.map((p) => dist(ch.pos, p))) * 20;
      return v;
    }
    case 'B17': {
      const ch = getUnit(s, 'chail');
      const lured = ['sp1', 'sp2', 'sp3', 'sp4', 'sp5', 'sp6'].filter((id) => s.units.some((u) => u.id === id && (u.gone || u.pos.y >= 6))).length;
      v += Math.min(lured, 4) * 80 + (ch.hidden ? 60 : 0);
      if (s.flags?.sealed) {
        v += 2000 + escapeScore(s, (id) => id !== 'chail');
        if (ch.gone === 'escaped') v += 300;
        else if (!ch.gone) v -= Math.min(...exitTiles(s).map((p) => dist(ch.pos, p))) * 25;
        return v;
      }
      const [g1, g2] = B17_GATE.map((p) => propAt(s, p));
      if ((s.flags?.phase ?? 1) >= 2 && !ch.gone) {
        v += (g1 ? 250 : 0) + (g2 ? 250 : 0);
        // 단단한 궤짝은 한 번 밀어 헐겁게 해 둔다
        if (s.props.some((o) => o.kind === 'crates' && dist(o.pos, { x: 5, y: 5 }) <= 3)) v -= 120;
        v -= dist(ch.pos, { x: 5, y: 3 }) * 15;
        v += escapeScore(s, (id) => id === 'arthur' || id === 'dwik' || id === 'eiris', exitTiles(s).filter((p) => p.y >= 6), 4);
      } else if (!ch.gone) v -= dist(ch.pos, { x: 3, y: 3 }) * 4 - (ch.hidden ? 100 : 0);
      return v;
    }
    case 'B18': {
      const refugees = ['brandt', 'orc_mom', 'elf_lone', 'spirit_lone'];
      v += escapeScore(s, (id) => refugees.includes(id));
      const foes = s.units.filter((u) => u.side === 'enemy' && !u.gone && !u.untouchable);
      for (const u of s.units) {
        if (u.side !== 'ally' || u.gone || refugees.includes(u.id) || u.id === 'soen' || !foes.length) continue;
        v -= Math.min(...foes.map((e) => dist(u.pos, e.pos))) * 2;
      }
      const soen = getUnit(s, 'soen');
      if (!soen.gone && foes.some((e) => e.undead && dist(e.pos, soen.pos) <= 3)) v -= 60;
      return v;
    }
    case 'DW1': {
      if (s.flags?.read) return v + 800 + escapeScore(s, (id) => id === 'marde' || id === 'kvel', exitTiles(s), 40);
      const marde = getUnit(s, 'marde');
      const at = marde.carriedBy ? getUnit(s, marde.carriedBy).pos : marde.pos;
      v -= dist(at, { x: 6, y: 2 }) * 15;
      const kvel = getUnit(s, 'kvel');
      if (!kvel.gone && !marde.carriedBy) v -= dist(kvel.pos, marde.pos) * 10;
      // 나머지 넷은 앞장서서 경비를 붙든다
      const foes = s.units.filter((u) => u.side === 'enemy' && !u.gone);
      for (const u of s.units) {
        if (u.side !== 'ally' || u.gone || u.id === 'marde' || u.id === 'kvel' || !foes.length) continue;
        v -= Math.min(...foes.map((e) => dist(u.pos, e.pos))) * 3;
      }
      return v;
    }
    case 'H10': {
      const th = getUnit(s, 'threader');
      for (const u of s.units) if (u.side === 'ally' && !u.gone && u.id !== 'threader') v -= dist(u.pos, th.pos) * 4;
      // 실잡이 곁(앞뒤 양옆)을 막아선다
      for (const p of [
        { x: th.pos.x + 1, y: th.pos.y },
        { x: th.pos.x - 1, y: th.pos.y },
        { x: th.pos.x, y: th.pos.y + 1 },
        { x: th.pos.x, y: th.pos.y - 1 },
      ])
        if (unitAt(s, p)?.side === 'ally') v += 120;
      return v;
    }
    case 'H11': {
      const mates = ['otto', 'fritz', 'rider1', 'rider2'].map((id) => getUnit(s, id));
      for (const m of mates) {
        if (m.gone) continue;
        if (!m.tied) v += 200;
        if (markAt(s, m.pos) !== 'roof') v += 200;
      }
      const tied = mates.filter((m) => !m.gone && m.tied);
      for (const u of s.units) {
        if (u.side !== 'ally' || u.gone || u.tied || !tied.length) continue;
        if (mates.includes(u) && markAt(s, u.pos) === 'roof') continue;
        v -= Math.min(...tied.map((m) => dist(u.pos, m.pos))) * 15;
      }
      return v;
    }
  }
  return v;
}

/** 지킬 이들(마왕 판마다) */
const MAOU_KEPT: Record<string, string[]> = {
  MB1: ['folk1', 'folk2', 'folk3', 'folk4'],
  MB2: ['bron', 'gara', 'gara_kid', 'miner'],
  MB3: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
  MB5: ['d1', 'd2', 'd3', 'o1', 'o2', 'e1'],
  MB7: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'],
};

/** 마왕 루트의 소환 지휘전: 마력 · 소환수 · 장막이 튕길 공격, 그리고 판마다 길잡이 */
function evaluateMaou(s: BattleState): number {
  const m = s.maou;
  if (!m || m.owner === 'enemy') return 0;
  let v = m.mana * 2;
  const king = s.units.find((u) => u.id === 'maou' && !u.gone);
  for (const u of s.units) if (u.summoned && !u.gone) v += 12 + u.hp * 3;
  // 장막이 튕길 센 적의 공격은 evaluate 가 뺀 만큼 되돌린다
  if (king && m.veil > 0) {
    let budget = m.veil;
    for (const i of s.intents) {
      const e = s.units.find((u) => u.id === i.by);
      if (!e || e.gone || e.down || e.bound || !counted(s, e)) continue;
      for (const p of i.tiles) {
        const u = unitAt(s, p);
        if (budget <= 0 || u?.side !== 'ally' || u.tied || dist(p, king.pos) > m.veilR) continue;
        v += i.dmg * 12 * (u.vip ? 2 : 1);
        budget -= i.dmg;
      }
    }
  }
  if (king) v += king.hp * 6;
  const foes = s.units.filter((u) => u.side === 'enemy' && !u.gone && !u.untouchable);
  const kept = MAOU_KEPT[s.mapId] ?? [];
  if (kept.length) v += escapeScore(s, (id) => kept.includes(id));
  // 소환수는 적에게 다가가 막아선다
  for (const u of s.units) {
    if (!u.summoned || u.gone || !foes.length) continue;
    v -= Math.min(...foes.map((e) => dist(u.pos, e.pos))) * 2;
  }
  switch (s.mapId) {
    case 'MB2': {
      const g = s.units.find((u) => u.id === 'guide' && !u.gone);
      if (g) v += dist(g.pos, { x: 4, y: 5 }) * 25 + (g.down ? 60 : 0) - 120;
      break;
    }
    case 'MB3':
      v -= kept.filter((id) => (getUnit(s, id).tied ?? 0) > 0).length * 80;
      break;
    case 'MB4': {
      const th = s.units.find((u) => u.id === 'threader' && !u.gone);
      if (th) for (const u of s.units) if (u.summoned && !u.gone) v -= dist(u.pos, th.pos) * 2;
      const gate = getUnit(s, 'gate');
      v += gate.hp * 30;
      // 성문 어귀를 막아선다
      if (unitAt(s, { x: 4, y: 1 })?.side === 'ally') v += 60;
      break;
    }
    case 'MB6': {
      const gate = getUnit(s, 'gate');
      v += gate.hp * 30;
      const ram = s.units.find((u) => u.id === 'ram' && !u.gone);
      if (ram) v += dist(ram.pos, gate.pos) * 15 + (ram.down ? 40 : 0);
      if (unitAt(s, { x: 5, y: 1 })?.side === 'ally') v += 60;
      break;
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
  /** 그 수를 둔 뒤의 판 점수 */
  v?: number;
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
    if (!best || v > best.v) best = { m: { ...m, v }, v };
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
  // 이미 행동한 사람의 행동을 쓰지 않는 기술(마왕의 소환)
  for (const u of b.s.units) {
    if (u.side !== 'ally' || !u.acted || !b.hasFree(u.id)) continue;
    for (const sv of b.skills(u.id)) {
      if (!sv.check.ok || !sv.meta.free || sv.id === 'shout') continue;
      for (const t of b.targets(u.id, sv.id)) consider({ id: u.id, to: null, skill: sv.id, at: t.at });
    }
  }
  return best ? (best as { m: BotMove }).m : null;
}

/** 아군 턴 하나를 봇이 둔다(턴 끝까지). 모두 행동한 뒤에도 판이 나아지는 소환이 남아 있으면 마저 부른다 */
export function botRound(b: Battle, score: (s: BattleState) => number = evaluate): void {
  for (let guard = 0; guard < 40 && !b.done; guard++) {
    const ready = b.ready().length > 0;
    const m = bestMove(b, score);
    if (!m) break;
    if (!ready && (m.v ?? -Infinity) <= score(b.s)) break;
    apply(b, m);
  }
  if (!b.done) b.endTurn();
}

export function botPlay(b: Battle, maxRounds = 12, score: (s: BattleState) => number = evaluate): Battle {
  for (let r = 0; r < maxRounds && !b.done; r++) botRound(b, score);
  return b;
}
