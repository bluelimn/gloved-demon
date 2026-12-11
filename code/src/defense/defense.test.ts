import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../battle/types';
import { Defense, DEF } from './engine';
import { DEFENSES } from './maps';
import { ABILITIES, FOES, TOWERS, type Pt, type TowerKind } from './types';

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** 길 위의 점들(20px 간격)과 그 점이 지킬 곳에 얼마나 가까운지(0..1) */
function samples(d: Defense): Array<{ p: Pt; k: number }> {
  const out: Array<{ p: Pt; k: number }> = [];
  for (const l of d.map.lanes) {
    const len = d.laneLen(l.id);
    for (let s = 0; s <= len; s += 20) out.push({ p: d.pointAt(l.id, s), k: s / len });
  }
  return out;
}

/** 탑 하나가 이 자리에서 얼마나 쓸모 있나(사거리 안 길의 양 × 이 판 적들의 갑옷을 뺀 피해) */
function value(d: Defense, kind: TowerKind, at: Pt, level = 0): number {
  const lv = TOWERS[kind].levels[level];
  const cover = samples(d)
    .filter((s) => dist(s.p, at) <= lv.range)
    .reduce((a, s) => a + 0.5 + s.k, 0);
  if (lv.slow) return cover * (1 - lv.slow) * 2.2;
  const kinds = d.map.waves.flatMap((w) => w.foes);
  const eff =
    kinds.reduce((a, k) => {
      const f = FOES[k];
      const hit = Math.max(0, lv.dmg + (f.strong ? (lv.strongBonus ?? 0) : 0) - (f.armor ?? 0));
      return a + hit * (f.strong ? 3 : 1);
    }, 0) / kinds.reduce((a, k) => a + (FOES[k].strong ? 3 : 1), 0);
  let dps = eff * lv.rate;
  if (lv.splash) dps *= 2.4;
  if (lv.stun) dps *= 1.3;
  return cover * dps;
}

/** 가장 붐비는 자리(반지름 r 안의 적 수, 지킬 곳에 가까울수록 · 우두머리면 더) */
function crowd(d: Defense, r: number): { at: Pt; n: number } | null {
  let best: { at: Pt; n: number } | null = null;
  for (const f of d.liveFoes()) {
    const p = d.foeAt(f);
    const n = d.liveFoes().filter((g) => dist(d.foeAt(g), p) <= r).length + (FOES[f.kind].boss ? 3 : 0);
    if (!best || n > best.n) best = { at: p, n };
  }
  return best;
}

/** 시험용 손(잘하는 사람): 붐비는 곳에 손을 쓰고, 값어치가 큰 자리에 탑을 세우고, 강화하고, 강자가 오면 길을 막는다 */
function goodBot(d: Defense): void {
  for (const id of d.map.abilities) {
    if (!d.canCast(id) || id === 'bait') continue;
    const a = ABILITIES[id];
    const c = crowd(d, a.r);
    if (!c) continue;
    const need = a.ult ? 3 : a.slow ? 3 : 2;
    if (c.n >= need || (a.ult && d.boss)) {
      d.cast(id, a.ult && d.boss ? d.foeAt(d.boss) : c.at);
      return;
    }
  }
  // 길 막기: 강자가 오는 길(또는 아직 막이가 없는 길)
  const road = d.map.towers.find((k) => TOWERS[k].road)!;
  if (d.towers.filter((t) => !TOWERS[t.kind].road).length >= 3) {
    for (const u of d.upcoming().slice(0, 2)) {
      const walled = d.towers.some((t) => TOWERS[t.kind].road && d.spot(t.spot)!.road!.lane === u.lane);
      if (walled || (TOWERS[road].strongOnly && !u.strong)) continue;
      const spot = d.spots.find((s) => s.road?.lane === u.lane && s.road.k > 0.6 && !d.towerAt(s.id));
      if (spot && d.build(spot.id, road)) return;
    }
  }
  // 세우기와 강화 중 값어치/값이 큰 쪽
  let best: { score: number; act: () => boolean } | null = null;
  for (const s of d.spots) {
    if (s.road || d.towerAt(s.id)) continue;
    for (const kind of d.buildable(s.id)) {
      const cost = TOWERS[kind].levels[0].cost;
      const score = value(d, kind, s.at) / cost;
      if (!best || score > best.score) best = { score, act: () => d.build(s.id, kind) };
    }
  }
  for (const t of d.towers) {
    const cost = d.upgradeCost(t.uid);
    if (cost === null || TOWERS[t.kind].road) continue;
    const at = d.spot(t.spot)!.at;
    const score = (value(d, t.kind, at, t.level + 1) - value(d, t.kind, at, t.level)) / cost;
    if (!best || score > best.score) best = { score, act: () => d.upgrade(t.uid) };
  }
  best?.act();
}

/** 서투른 손: 가장 싼 탑만, 자리 목록 순서대로 세운다. 강화 · 손 · 막이는 쓰지 않는다 */
function naiveBot(d: Defense): void {
  const cheap = d.map.towers.filter((k) => !TOWERS[k].road).sort((a, b) => TOWERS[a].levels[0].cost - TOWERS[b].levels[0].cost)[0];
  const spot = d.spots.find((s) => !s.road && !d.towerAt(s.id));
  if (spot) d.build(spot.id, cheap);
}

type Bot = 'good' | 'naive' | 'idle';

function play(id: string, difficulty: Difficulty, extra: Record<string, number>, bot: Bot, seed = 1, also?: (d: Defense) => void): Defense {
  const d = new Defense(DEFENSES[id], { difficulty, seed, extra });
  let think = 0;
  for (let i = 0; i < 6000 && !d.done; i++) {
    think -= 0.1;
    if (think <= 0) {
      think = 0.25;
      also?.(d);
      if (bot === 'good') goodBot(d);
      if (bot === 'naive') naiveBot(d);
    }
    d.step(0.1);
  }
  return d;
}

describe('디펜스전 D01 「대피로 지키기」(타워 디펜스)', () => {
  it('잘 세우고 강화하고 손을 쓰면, 구한 전사 수와 상관없이 보통 · 이야기에서 버틴다', () => {
    for (const difficulty of ['normal', 'story'] as const) {
      for (const warriors of [0, 1, 2]) {
        const d = play('D01', difficulty, { warriors }, 'good');
        expect(d.result?.win, `${difficulty} 전사 ${warriors}: 남은 내구도 ${d.goalHp}`).toBe(true);
        expect(d.stats.upgrades).toBeGreaterThan(0);
        expect(d.stats.casts).toBeGreaterThan(0);
      }
    }
  });

  it('아무것도 안 하면 뚫리고, 싼 탑만 늘어놓으면 보통에서 뚫린다', () => {
    expect(play('D01', 'normal', { warriors: 0 }, 'idle').result?.win).toBe(false);
    expect(play('D01', 'story', { warriors: 0 }, 'idle').result?.win).toBe(false);
    // 전사 둘을 다 구했으면(MG03 의 보답) 서툴러도 버틸 수 있다
    for (const warriors of [0, 1]) expect(play('D01', 'normal', { warriors }, 'naive').result?.win, `전사 ${warriors}`).toBe(false);
  });

  it('구한 늙은 전사는 창 울타리 2단계로 처음부터 서 있고, 팔아도 자원이 돌아오지 않는다', () => {
    const d = new Defense(DEFENSES.D01, { difficulty: 'normal', seed: 1, extra: { warriors: 2 } });
    expect(d.towers.map((t) => [t.kind, t.level, t.name])).toEqual([
      ['spear', 1, '그라브'],
      ['spear', 1, '모르크'],
    ]);
    const before = d.gold;
    expect(d.sell(d.towers[0].uid)).toBe(true);
    expect(d.gold).toBe(before);
  });

  it('쓰러뜨리면 자원이 들어오고, 세우기 · 강화 · 팔기가 자원을 쓰고 돌려준다', () => {
    const d = new Defense(DEFENSES.D01, { difficulty: 'normal', seed: 1, extra: {} });
    d.gold = 50;
    const g0 = d.gold;
    expect(d.build('d', 'oil')).toBe(false);
    expect(d.build('d', 'sling')).toBe(true);
    expect(d.gold).toBe(g0 - TOWERS.sling.levels[0].cost);
    expect(d.build('d', 'sling')).toBe(false);
    expect(d.build('north:1', 'sling')).toBe(false);
    d.gold = 25;
    expect(d.build('north:1', 'cart')).toBe(true);
    const sling = d.towerAt('d')!;
    for (let i = 0; i < 400 && d.stats.kills === 0; i++) d.step(0.1);
    expect(d.stats.earned).toBeGreaterThan(0);
    d.gold = 100;
    expect(d.upgrade(sling.uid)).toBe(true);
    expect(sling.level).toBe(1);
    const spent = sling.spent;
    const gold = d.gold;
    expect(d.sell(sling.uid)).toBe(true);
    expect(d.gold).toBe(gold + Math.floor(spent * DEF.refund));
    expect(d.towerAt('d')).toBeUndefined();
  });

  it('손은 탭한 곳 둘레에만 미치고, 다시 쓰려면 기다려야 한다', () => {
    const d = new Defense(DEFENSES.D01, { difficulty: 'normal', seed: 1, extra: {} });
    for (let i = 0; i < 150; i++) d.step(0.1);
    const f = d.liveFoes()[0];
    const at = d.foeAt(f);
    const far = { x: at.x + ABILITIES.throw.r + 60, y: at.y };
    const hp = f.hp;
    expect(d.cast('throw', far)).toBe(true);
    expect(f.hp).toBe(hp);
    expect(d.cast('throw', at)).toBe(false);
    for (let i = 0; i < ABILITIES.throw.cd * 10 + 1; i++) d.step(0.1);
    const g = d.liveFoes()[0];
    const before = g.hp;
    expect(d.cast('throw', d.foeAt(g))).toBe(true);
    expect(g.hp).toBeLessThan(before);
    expect(g.stun).toBeGreaterThan(0);
    expect(d.canCast('ult')).toBe(false);
  });

  it('도랑을 판 자리를 지나는 적은 느려진다', () => {
    const base = new Defense(DEFENSES.D01, { difficulty: 'normal', seed: 1, extra: {} });
    const dug = new Defense(DEFENSES.D01, { difficulty: 'normal', seed: 1, extra: {} });
    dug.cast('ditch', dug.pointAt('north', 60));
    for (let i = 0; i < 80; i++) {
      base.step(0.1);
      dug.step(0.1);
    }
    expect(dug.liveFoes('north')[0].d).toBeLessThan(base.liveFoes('north')[0].d);
  });
});

describe('디펜스전 D02 「성벽」(마왕 프롤로그, 타워 디펜스)', () => {
  it('린덴차인을 어디에 두든 잘 세우고 손을 쓰면 발렌 용사를 꺾는다', () => {
    for (const [linden, code] of [
      [0, 1],
      [1, 1],
      [2, 2],
    ]) {
      for (const difficulty of ['normal', 'story'] as const) {
        const d = play('D02', difficulty, { linden }, 'good');
        expect(d.result, `${difficulty} 린덴차인 ${linden}: 남은 내구도 ${d.goalHp}`).toMatchObject({ win: true, code });
        expect(d.bossDefeated).toBe(true);
      }
    }
  });

  it('손을 쓰지 않으면 뚫리고, 싼 탑만 늘어놓으면 보통에서 뚫린다', () => {
    for (const linden of [0, 1, 2]) {
      expect(play('D02', 'normal', { linden }, 'idle').result?.win, `idle ${linden}`).toBe(false);
      expect(play('D02', 'normal', { linden }, 'naive').result?.win, `naive ${linden}`).toBe(false);
    }
  });

  it('결계는 강자만 막는다 — 징집병은 그대로 지나간다', () => {
    const d = new Defense(DEFENSES.D02, { difficulty: 'normal', seed: 1, extra: { linden: 0 } });
    expect(d.build('mid:0', 'barrier')).toBe(true);
    const wall = d.barricades.find((b) => b.strongOnly)!;
    let passed = false;
    for (let i = 0; i < 150 && !d.done; i++) {
      d.step(0.1);
      if (d.liveFoes('mid').some((f) => f.kind === 'conscript' && f.d > wall.d)) passed = true;
    }
    expect(passed).toBe(true);
    expect(wall.hp).toBe(wall.maxHp);
  });

  it('곁의 정찰은 물결을 더 멀리 알려 주고 마력을 더 얻게 한다', () => {
    const scout = new Defense(DEFENSES.D02, { difficulty: 'normal', seed: 1, extra: { linden: 1 } });
    const none = new Defense(DEFENSES.D02, { difficulty: 'normal', seed: 1, extra: { linden: 0 } });
    expect(scout.forecast).toBe(3);
    expect(none.forecast).toBe(2);
    for (const d of [scout, none]) {
      d.build('c', 'archers');
      d.build('d', 'archers');
      for (let i = 0; i < 300; i++) d.step(0.1);
    }
    expect(scout.stats.earned).toBeGreaterThan(none.stats.earned);
  });

  it('「린덴차인을 미끼로」: 물결이 크게 늦어지고, 부부는 돌아오지 못한다(결과 2)', () => {
    const d = new Defense(DEFENSES.D02, { difficulty: 'normal', seed: 1, extra: { linden: 1 } });
    expect(new Defense(DEFENSES.D02, { difficulty: 'normal', seed: 1, extra: { linden: 0 } }).canCast('bait')).toBe(false);
    const before = d.spawns[0].at;
    expect(d.cast('bait', { x: 0, y: 0 })).toBe(true);
    expect(d.spawns[0].at - before).toBe(DEF.baitDelay);
    expect(d.lost.sort()).toEqual(['linden_father', 'linden_mother']);
    expect(d.canCast('bait')).toBe(false);
    const won = play('D02', 'normal', { linden: 1 }, 'good', 1, (g) => {
      if (g.t > 30 && g.canCast('bait')) g.cast('bait', { x: 0, y: 0 });
    });
    expect(won.result).toMatchObject({ win: true, code: 2 });
  });
});

