import { describe, expect, it } from 'vitest';
import { bondState, BOND_MAX } from '../game/bonds';
import { afterPlan } from './after';
import { optionBit } from './council';
import { deriveVars } from './derived';

const getter = (vars: Record<string, unknown>) => (k: string) => vars[k];
const HIGH = { bond_soen: BOND_MAX.soen, bond_dwik: BOND_MAX.dwik, bond_eiris: BOND_MAX.eiris, bond_sam: BOND_MAX.sam, arthur_trust: BOND_MAX.arthur };
const ALL_SEEN = ['h24', 'mo19', 'gr_g2', 'kardan_k2', 'soen_s2'];

describe('접은 값(결말.md 2절)', () => {
  it('진엔딩 준비: 동료 모두 보통 이상 + 용사 · 마왕의 끝 + 외전 셋. 하나라도 빠지면 아니다', () => {
    expect(deriveVars('chail', getter(HIGH), ALL_SEEN)).toMatchObject({ bonds_ok: true, true_ready: true, elect: true, help: 31 });
    expect(deriveVars('chail', getter(HIGH), ALL_SEEN.filter((c) => c !== 'mo19')).true_ready).toBe(false);
    expect(deriveVars('chail', getter({ ...HIGH, bond_sam: -1 }), ALL_SEEN)).toMatchObject({ bonds_ok: false, true_ready: false });
  });

  it('떠났다가 부르지 않은 동료는 곁에 없고(도움 기술 없음), 부르면 곁에 선다', () => {
    expect(bondState(getter({ ...HIGH, left: 1 })).present).not.toContain('dwik');
    expect(bondState(getter({ ...HIGH, left: 1 })).help & 2).toBe(0);
    expect(bondState(getter({ ...HIGH, left: 1, called6: 1 })).present).toContain('dwik');
  });

  it('다시 부른 동료는 인연이 「보통」으로 접힌다 — 낮았어도 보통, 높았어도 도움 기술은 없다', () => {
    const back = bondState(getter({ ...HIGH, left: 1, called6: 1 }));
    expect(back.tiers.dwik).toBe('normal');
    expect(back.help & 2).toBe(0);
    expect(bondState(getter({ ...HIGH, bond_dwik: -3, left: 1, called6: 1 })).ok).toBe(true);
    expect(bondState(getter({ ...HIGH, bond_dwik: -3, left: 1 })).ok).toBe(false);
  });

  it('용사: 휴전은 누적 손 ≥ 0 또는 이름 ≥ 3, 「약한 손」은 증표 < 20 · 마왕: 누적 왕 ≥ 3', () => {
    expect(deriveVars('hero', getter({ hand: -2, names: 3, h_tokens: 25 }), [])).toEqual({ truce: true, weak_hand: false });
    expect(deriveVars('hero', getter({ hand: -1, names: 0, h_tokens: 10 }), [])).toEqual({ truce: false, weak_hand: true });
    expect(deriveVars('maou', getter({ king: 3 }), [])).toEqual({ can_let_go: true, unrest: false, uprising: false });
  });

  it('마왕: 결재로 민심이 1 이하면 골목이 술렁이고(unrest), 0이면 백성이 등을 돌린다(uprising)', () => {
    // C1 에서 민심을 깎는 셋(할당량 · 전사의 몫 · 성 안의 입) → 2 − 3 = 0
    const all = optionBit(0, 0) | optionBit(1, 0) | optionBit(2, 1);
    expect(deriveVars('maou', getter({ mc1: all }), [])).toMatchObject({ unrest: true, uprising: true });
    expect(deriveVars('maou', getter({ mc1: optionBit(0, 0) | optionBit(1, 1) | optionBit(2, 1) }), [])).toMatchObject({ unrest: true, uprising: false });
    expect(deriveVars('maou', getter({ mc1: all, mc2: optionBit(0, 0) }), [])).toMatchObject({ unrest: true, uprising: false });
  });
});

describe('「그 뒤의 일」 · 「걸어온 길」(결말.md 4 · 5절)', () => {
  const base = { cleared: [], endings: [], choices: [] };

  it('차일 최종 엔딩: 카드 차례와 그르 · 브란트의 갈래(91장에서 살아남았나)', () => {
    const plan = afterPlan({ ...base, route: 'chail', ending: 'work_hands', get: getter({ ...HIGH, act1: 'act1_open', gr_alive: false }) });
    expect(plan.cards.map((c) => c.title)).toEqual(['차일', '곁에 남은 사람', '동료들', '그르 · 브란트', '이름이 불린 사람들', '세상']);
    expect(plan.cards[3].portrait).toBe('brandt');
    const alive = afterPlan({ ...base, route: 'chail', ending: 'new_king', get: getter({ ...HIGH, gr_alive: true }) });
    expect(alive.cards[3].portrait).toBe('gr');
  });

  it('97장 「경계에 심는 숲」의 결과가 「세상」의 첫 문장만 바꾼다(안 했거나 건너뛰면 보통)', () => {
    const world = (mg_forest?: number) => afterPlan({ ...base, route: 'chail', ending: 'work_hands', get: getter({ ...HIGH, mg_forest }) }).cards.at(-1)!.text;
    expect(world(2)).toContain('두 세상의 아이들이 그 그늘 아래에서 저도 모르게 마주쳐 노는 숲');
    expect(world(0)).toContain('듬성듬성');
    expect(world(1)).toBe(world(undefined));
    expect(world(-1)).toBe(world(1));
    expect(world(1)).toContain('한 뼘씩 자란다. 세 나라의 왕들은');
  });

  it('이른 엔딩은 짧다 · 걸어온 길은 막 결산 → 큰 선택(만약은 금빛) → 엔딩, 다른 눈의 큰 결말이 흐리게 붙는다', () => {
    expect(afterPlan({ ...base, route: 'chail', ending: 'unfallen_wall', get: getter({}) }).cards).toHaveLength(2);
    const plan = afterPlan({
      route: 'hero',
      ending: 'hero_turned',
      get: getter({ hact1: 'hact1_first', hc7: 3 }),
      cleared: ['ch97'],
      endings: ['work_hands'],
      choices: [
        { chapter: 'h23', options: ['쥔다', '막아선다', '건너간다'], chosen: 2, major: true },
        { chapter: 'h21', options: ['묶는다', '돌아간다'], chosen: 0, major: false },
      ],
    });
    expect(plan.path[0].text).toContain('1막');
    expect(plan.path.find((p) => p.text === '◆ 건너간다')?.gold).toBe(true);
    expect(plan.path.some((p) => p.text.includes('묶는다'))).toBe(false);
    expect(plan.path.at(-2)).toMatchObject({ gold: true });
    expect(plan.path.at(-1)).toMatchObject({ dim: true });
    expect(plan.path.at(-1)?.text).toContain('일하는 손');
  });

  it('마왕: 민심이 0이었으면 「마족」 카드가 안에서 열린 성문을 기억한다', () => {
    const mc1 = optionBit(0, 0) | optionBit(1, 0) | optionBit(2, 1);
    const card = (vars: Record<string, unknown>) => afterPlan({ ...base, route: 'maou', ending: 'maou_stepdown', get: getter(vars) }).cards.find((c) => c.title === '마족')?.text ?? '';
    expect(card({ mc1 })).toContain('성문을 안에서 연');
    expect(card({})).not.toContain('성문을 안에서 연');
  });
});
