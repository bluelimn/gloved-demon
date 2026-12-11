import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../battle/types';
import { Defense, DEF } from './engine';
import { DEFENSES } from './maps';
import { FOES, MATERIALS } from './types';

/** 시험용 손: 적이 오는 길에 막이를 세우고, 모이면 굴리고, 도랑과 필살기를 쓴다(0.1초마다 생각) */
function bot(d: Defense): void {
  if (d.busy) return;
  const lanes = d.map.lanes;
  const crowd = (id: string) => d.liveFoes(id).length;
  const busiest = [...lanes].sort((a, b) => crowd(b.id) - crowd(a.id))[0];
  if (d.canUlt() && crowd(busiest.id) >= 3) {
    d.ult(busiest.id);
    return;
  }
  const roller = d.materials.find((m) => MATERIALS[m.kind].rolls);
  if (roller && crowd(busiest.id) >= 3) {
    d.roll(roller.uid, busiest.id);
    return;
  }
  for (const l of lanes) {
    const front = Math.max(-1, ...d.liveFoes(l.id).map((f) => f.d));
    if (front < 0) continue;
    const ahead = d.barricades.some((b) => b.lane === l.id && b.d > front);
    if (ahead) continue;
    const len = d.laneLen(l.id);
    const slot = l.slots.findIndex((s, i) => s * len > front + 60 && d.slotFree(l.id, i));
    const mat = d.materials.find((m) => !MATERIALS[m.kind].rolls) ?? d.materials[0];
    if (slot >= 0 && mat) {
      d.place(mat.uid, l.id, slot);
      return;
    }
  }
  const soon = d.upcoming().find((u) => u.at - d.t < 4 && u.at > d.t);
  if (soon && d.canDitch()) d.ditch(soon.lane);
}

function run(difficulty: Difficulty, seed: number, warriors: number, play: boolean): Defense {
  const d = new Defense(DEFENSES.D01, { difficulty, seed, extra: { warriors } });
  for (let i = 0; i < 20000 && !d.done; i++) {
    if (play) bot(d);
    d.step(0.1);
  }
  return d;
}

describe('디펜스전 D01 「대피로 지키기」', () => {
  it('막이·굴리기·도랑을 쓰면 구한 전사 수와 상관없이 버틸 수 있다', () => {
    for (const warriors of [0, 1, 2]) {
      const d = run('normal', 3, warriors, true);
      expect(d.result?.win, `전사 ${warriors}: 남은 내구도 ${d.goalHp}`).toBe(true);
      expect(d.stats.placed).toBeGreaterThan(0);
    }
  });

  it('아무것도 안 하면 대피로가 뚫린다', () => {
    const d = run('normal', 3, 0, false);
    expect(d.result?.win).toBe(false);
  });

  it('도랑을 파면 그 길의 다음 물결이 늦게 오고, 다시 파려면 기다려야 한다', () => {
    const d = new Defense(DEFENSES.D01, { difficulty: 'normal', seed: 1 });
    const before = d.spawns.find((s) => s.lane === 'north')!.at;
    expect(d.ditch('north')).toBe(true);
    const after = d.spawns.find((s) => s.lane === 'north')!.at;
    expect(after - before).toBeGreaterThanOrEqual(DEF.ditchDelay);
    for (let i = 0; i < 30; i++) d.step(0.1);
    expect(d.canDitch()).toBe(false);
  });

  it('막이는 적을 멈춰 세우고, 부서지면 다시 걷는다', () => {
    const d = new Defense(DEFENSES.D01, { difficulty: 'normal', seed: 1 });
    const cart = d.materials.find((m) => m.kind === 'cart')!;
    expect(d.place(cart.uid, 'north', 0)).toBe(true);
    const wall = d.barricades[0];
    for (let i = 0; i < 200; i++) d.step(0.1);
    const foe = d.liveFoes('north')[0];
    expect(foe.d).toBeLessThanOrEqual(wall.d - DEF.block + 0.01);
    expect(wall.hp).toBeLessThan(wall.maxHp);
  });
});

/** 시험용 마왕의 손: 강자 앞에 결계, 무리에 짓누르기, 기세가 차면 우두머리나 큰 무리에 붕괴 */
function maouBot(d: Defense, useBait: boolean): void {
  if (d.busy) return;
  const foes = d.liveFoes();
  const pos = (f: (typeof foes)[number]) => d.pointAt(f.lane, f.d);
  const densest = () => {
    let best: { at: { x: number; y: number }; n: number } | null = null;
    for (const f of foes) {
      const p = pos(f);
      const n = foes.filter((g) => Math.hypot(pos(g).x - p.x, pos(g).y - p.y) <= DEF.crushR).length + (FOES[f.kind].boss ? 3 : 0) + f.d / d.laneLen(f.lane);
      if (!best || n > best.n) best = { at: p, n };
    }
    return best;
  };
  if (useBait && d.canBait()) {
    d.bait();
    return;
  }
  if (d.canCollapse()) {
    const boss = d.boss;
    const t = boss ? { at: pos(boss), n: 9 } : densest();
    if (t && (boss || t.n >= 4)) {
      d.collapse(t.at);
      return;
    }
  }
  if (d.canBarrier()) {
    for (const l of d.map.lanes) {
      const strong = d.liveFoes(l.id).filter((f) => FOES[f.kind].strong);
      if (!strong.length) continue;
      const front = Math.max(...strong.map((f) => f.d));
      if (d.barricades.some((b) => b.lane === l.id && b.d > front && b.kind === 'barrier')) continue;
      const len = d.laneLen(l.id);
      const slot = l.slots.findIndex((s, i) => s * len > front + 40 && d.slotFree(l.id, i));
      if (slot >= 0 && d.barrier(l.id, slot)) return;
    }
  }
  if (d.canCrush()) {
    const t = densest();
    if (t && t.n >= 2) d.crush(t.at);
  }
}

function runD02(difficulty: Difficulty, seed: number, linden: number, play: boolean, bait = false): Defense {
  const d = new Defense(DEFENSES.D02, { difficulty, seed, extra: { linden } });
  for (let i = 0; i < 4000 && !d.done; i++) {
    if (play) maouBot(d, bait && d.t > 30);
    d.step(0.1);
  }
  return d;
}

describe('디펜스전 D02 「성벽」(마왕 프롤로그)', () => {
  it('린덴차인을 어디에 두든 결계·짓누르기·붕괴로 발렌 용사를 꺾을 수 있다', () => {
    for (const [linden, code] of [
      [0, 1],
      [1, 1],
      [2, 2],
    ]) {
      const d = runD02('normal', 1, linden, true);
      expect(d.result, `린덴차인 ${linden}: 남은 내구도 ${d.goalHp}`).toMatchObject({ win: true, code });
      expect(d.bossDefeated).toBe(true);
    }
  });

  it('손을 쓰지 않으면 서문이 뚫린다', () => {
    for (const linden of [0, 1, 2]) expect(runD02('normal', 1, linden, false).result?.win, `린덴차인 ${linden}`).toBe(false);
  });

  it('결계는 강자만 막는다 — 징집병은 그대로 지나간다', () => {
    const d = new Defense(DEFENSES.D02, { difficulty: 'normal', seed: 1, extra: { linden: 0 } });
    expect(d.barrier('mid', 0)).toBe(true);
    const wall = d.barricades.find((b) => b.kind === 'barrier')!;
    let passed = false;
    for (let i = 0; i < 150 && !d.done; i++) {
      d.step(0.1);
      if (d.liveFoes('mid').some((f) => f.kind === 'conscript' && f.d > wall.d)) passed = true;
    }
    // 첫 물결(서문 큰길의 징집병 넷)은 결계를 그대로 지나갔다
    expect(passed).toBe(true);
    expect(wall.hp).toBe(wall.maxHp);
  });

  it('「린덴차인을 미끼로」: 물결이 크게 늦어지고, 부부는 돌아오지 못한다(결과 2)', () => {
    const d = new Defense(DEFENSES.D02, { difficulty: 'normal', seed: 1, extra: { linden: 1 } });
    expect(new Defense(DEFENSES.D02, { difficulty: 'normal', seed: 1, extra: { linden: 0 } }).canBait()).toBe(false);
    const before = d.spawns[0].at;
    expect(d.bait()).toBe(true);
    expect(d.spawns[0].at - before).toBe(DEF.baitDelay);
    expect(d.lost.sort()).toEqual(['linden_father', 'linden_mother']);
    expect(d.canBait()).toBe(false);
    const won = runD02('normal', 1, 1, true, true);
    expect(won.result).toMatchObject({ win: true, code: 2 });
  });
});
