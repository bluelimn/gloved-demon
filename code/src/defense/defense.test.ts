import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../battle/types';
import { Defense, DEF } from './engine';
import { DEFENSES } from './maps';
import { MATERIALS } from './types';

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
