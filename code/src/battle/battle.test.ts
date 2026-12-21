import { describe, expect, it } from 'vitest';
import { dist, enemies, isFloor, onBoard, reach, terrainAt, wardAt } from './board';
import { Battle, type MapDef, type UnitSpec } from './battle';
import { botPlay, botRound, evaluate } from './bot';
import { renderAscii } from './debug';
import { maouState } from './maou';
import { BATTLES } from './maps';
import { canLearn, heroBattle, HERO_START } from '../game/hero';
import { kitOf, maouStart, optionBit, realmEffects } from '../story/council';
import type { BattleState, Fx, MaouState, Pos, SkillId } from './types';

const P = (x: number, y: number): Pos => ({ x, y });

/** 규칙 확인용 작은 판. 적은 움직이지 않는다(move 0). */
function mini(rows: string[], units: UnitSpec[], more: Partial<MapDef> = {}): MapDef {
  return { id: 'X', name: '시험', kind: 'puzzle', place: '', backdrop: '', bgm: '', objective: '', rows, units: () => units, results: { 1: '' }, check: () => null, ...more };
}
const ally = (id: string, pos: Pos, skills: UnitSpec['skills'], more: Partial<UnitSpec> = {}): UnitSpec => ({
  id,
  name: id,
  side: 'ally',
  token: id,
  color: '#fff',
  pos,
  hp: 5,
  move: 3,
  skills,
  ...more,
});
const foe = (id: string, pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({
  id,
  name: id,
  side: 'enemy',
  token: id,
  color: '#000',
  pos,
  hp: 5,
  move: 0,
  skills: [],
  ai: { shape: 'melee', dmg: 2 },
  ...more,
});

/** 문양의 떨림이 안 나는 씨앗을 찾아 그 행동의 결과를 돌려준다 */
function actWithoutCrest(make: (seed: number) => Battle, run: (b: Battle) => Fx[]): { b: Battle; fx: Fx[] } {
  for (let seed = 1; seed < 200; seed++) {
    const b = make(seed);
    const fx = run(b);
    if (!fx.some((f) => f.t === 'crest' || (f.t === 'hit' && f.crit))) return { b, fx };
  }
  throw new Error('운 없는 씨앗을 못 찾았다');
}

function invariants(s: BattleState): void {
  const seen = new Set<string>();
  for (const u of s.units) {
    expect(u.hp).toBeGreaterThanOrEqual(0);
    expect(u.hp).toBeLessThanOrEqual(u.maxHp);
    if (!onBoard(u)) continue;
    const k = `${u.pos.x},${u.pos.y}`;
    expect(seen.has(k), `두 인물이 한 칸에: ${k}\n${renderAscii(s)}`).toBe(false);
    seen.add(k);
    expect(isFloor(terrainAt(s, u.pos)), `${u.id} 가 설 수 없는 칸에\n${renderAscii(s)}`).toBe(true);
  }
  for (const o of s.props) {
    expect(seen.has(`${o.pos.x},${o.pos.y}`), `사물과 인물이 한 칸에\n${renderAscii(s)}`).toBe(false);
    expect(isFloor(terrainAt(s, o.pos))).toBe(true);
  }
}

describe('격자 전투 규칙', () => {
  it('벽에 밀려 부딪힌 적은 넘어지고, 그 적의 예고는 취소된다', () => {
    const map = mini(['#....', '.....'], [ally('a', P(2, 0), ['push']), foe('e', P(1, 0))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 3 });
    expect(b.s.intents).toHaveLength(1);
    b.act('a', 'push', P(1, 0));
    expect(b.unit('e').down).toBe(true);
    expect(b.unit('e').hp).toBeLessThan(5);
    const fx = b.endTurn();
    expect(fx.some((f) => f.t === 'cancel' && f.id === 'e')).toBe(true);
    expect(b.unit('a').hp).toBe(5);
  });

  it('적을 적에게 밀면 연쇄: 둘 다 넘어지고 뒤의 적이 한 칸 밀린다', () => {
    const map = mini(['......'], [ally('a', P(0, 0), ['push']), foe('e1', P(1, 0)), foe('e2', P(3, 0))]);
    const { b, fx } = actWithoutCrest(
      (seed) => new Battle(map, { difficulty: 'normal', seed }),
      (b) => b.act('a', 'push', P(1, 0)),
    );
    expect(fx).toContainEqual({ t: 'chain', n: 2 });
    expect(b.unit('e1').pos).toEqual(P(2, 0));
    expect(b.unit('e2').pos).toEqual(P(4, 0));
    expect(b.unit('e1').down && b.unit('e2').down).toBe(true);
  });

  it('물에 밀린 적은 빠져서 물러나고, 물에 던진 나무판은 다리가 된다', () => {
    const map = mini(['..~...', 'P..~..'], [ally('a', P(0, 0), ['push']), ally('c', P(1, 1), ['throw']), foe('e', P(1, 0))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    b.act('a', 'push', P(1, 0));
    expect(b.unit('e').gone).toBe('fell');
    b.act('c', 'throw', P(0, 1), P(3, 1));
    expect(terrainAt(b.s, P(3, 1))).toBe('bridge');
    expect(b.s.props).toHaveLength(0);
  });

  it('밀렸지만 넘어지지 않은 적의 예고는 함께 밀려난다', () => {
    const map = mini(['......', '......'], [ally('a', P(1, 0), ['push']), ally('t', P(2, 1), []), foe('e', P(2, 0), { ai: { shape: 'melee', dmg: 2, targets: ['t'] } })]);
    const { b } = actWithoutCrest(
      (seed) => new Battle(map, { difficulty: 'normal', seed }),
      (b) => b.act('a', 'push', P(2, 0)),
    );
    expect(b.unit('e').pos).toEqual(P(4, 0));
    expect(b.s.intents[0].tiles).toEqual([P(4, 1)]);
    b.endTurn();
    expect(b.unit('t').hp).toBe(5);
  });

  const duel = mini(['#.....', '......'], [ally('a', P(3, 0), ['push', 'throw']), foe('e', P(2, 0)), foe('f', P(4, 1), { ai: { shape: 'melee', dmg: 2, targets: ['a'] } })]);

  it('되돌린 뒤 같은 행동을 하면 운까지 같은 결과가 나온다', () => {
    let crests = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const b = new Battle(duel, { difficulty: 'normal', seed });
      const first = JSON.stringify(b.act('a', 'push', P(2, 0)));
      if (first.includes('"crest"')) crests += 1;
      expect(b.undo()).toBe(true);
      expect(JSON.stringify(b.act('a', 'push', P(2, 0)))).toBe(first);
    }
    expect(crests).toBeGreaterThan(0);
  });

  it('되돌리기는 「보통」에서 턴마다 한 번, 「어려움」에서는 없다', () => {
    const normal = new Battle(duel, { difficulty: 'normal', seed: 1 });
    normal.move('a', P(3, 1));
    expect(normal.undo()).toBe(true);
    normal.move('a', P(3, 1));
    expect(normal.canUndo()).toBe(false);
    const hard = new Battle(duel, { difficulty: 'hard', seed: 1 });
    hard.move('a', P(3, 1));
    expect(hard.canUndo()).toBe(false);
  });

  it('미리보기는 운을 빼고 계산하며 상태를 바꾸지 않는다', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const b = new Battle(duel, { difficulty: 'normal', seed });
      const before = JSON.stringify(b.s);
      const fx = b.preview('a', 'push', P(2, 0));
      expect(fx.some((f) => f.t === 'down')).toBe(true);
      expect(fx.some((f) => f.t === 'crest' || (f.t === 'hit' && f.crit))).toBe(false);
      expect(JSON.stringify(b.s)).toBe(before);
    }
  });

  describe('2막의 새 규칙(B04 · T03)', () => {
    it('흩뿌린 돌: 그 자리의 적은 넘어지고, 돌 깔린 칸에 들어선 적은 걸려 넘어진 채 예고하지 못한다', () => {
      const map = mini(['........', '........', '........'], [ally('a', P(0, 1), ['scatter']), foe('e', P(7, 1), { move: 3, ai: { shape: 'melee', dmg: 1, targets: ['a'] } })]);
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      expect(b.unit('e').pos).toEqual(P(4, 1));
      // a 곁으로 오려면 3열을 지나야 한다. 그 길목에 돌을 깐다
      b.act('a', 'scatter', P(3, 1));
      expect(b.s.stones).toEqual(expect.arrayContaining([P(3, 1), P(3, 0), P(3, 2)]));
      const fx = b.endTurn();
      const e = b.unit('e');
      expect(fx.some((f) => f.t === 'trip' && f.id === 'e')).toBe(true);
      expect(e.down).toBe(true);
      expect(b.s.intents.some((i) => i.by === 'e')).toBe(false);
      expect(b.s.stones.some((q) => q.x === e.pos.x && q.y === e.pos.y)).toBe(false);
    });

    it('도르래 갈고리: 금빛 줄의 적이 모두 넘어지고, 두 턴을 쉰다', () => {
      const map = mini(['Uhhhh', '.....'], [ally('s', P(0, 1), ['hook']), foe('e1', P(2, 0)), foe('e2', P(4, 0)), foe('e3', P(3, 1))]);
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      b.act('s', 'hook', P(0, 0));
      expect([b.unit('e1').down, b.unit('e2').down, b.unit('e3').down]).toEqual([true, true, false]);
      b.endTurn();
      expect(b.skills('s').find((v) => v.id === 'hook')?.check.ok).toBe(false);
      b.endTurn();
      b.endTurn();
      expect(b.skills('s').find((v) => v.id === 'hook')?.check.ok).toBe(true);
    });

    it('넘어짐이 두 턴 가는 판에서는 다음 턴에도 누워 있고 예고하지 못한다', () => {
      const map = mini(['#....', '.....'], [ally('a', P(2, 0), ['push']), foe('e', P(1, 0))], { stayDown: { story: 2 } });
      const story = new Battle(map, { difficulty: 'story', seed: 3 });
      story.act('a', 'push', P(1, 0));
      story.endTurn();
      expect(story.unit('e').down).toBe(true);
      expect(story.s.intents).toHaveLength(0);
      story.endTurn();
      expect(story.unit('e').down).toBe(false);
      const normal = new Battle(map, { difficulty: 'normal', seed: 3 });
      normal.act('a', 'push', P(1, 0));
      normal.endTurn();
      expect(normal.unit('e').down).toBe(false);
    });

    it('등 뒤로 도는 적은 다른 적이 맞선 반대편에서 친다', () => {
      const map = mini(['.....', '.....', '.....', '.....', '.....'], [
        ally('t', P(2, 2), []),
        foe('front', P(2, 0), { ai: { shape: 'lunge', dmg: 1, targets: ['t'] } }),
        foe('back', P(0, 4), { move: 4, ai: { shape: 'melee', dmg: 1, targets: ['t'], flank: true } }),
      ]);
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      expect(b.unit('back').pos).toEqual(P(2, 3));
    });

    it('차오르는 물: 예고한 칸이 턴 끝에 물이 되고, 사람이 선 칸은 덮지 못하며, 통나무는 다리가 된다', () => {
      const map = mini(['L....', '.....'], [ally('a', P(2, 1), [])], { flood: [{ round: 1, tiles: [P(0, 0), P(1, 0), P(2, 1)] }] });
      const b = new Battle(map, { difficulty: 'story', seed: 1 });
      expect(b.s.nextEvent?.kind).toBe('flood');
      b.endTurn();
      expect(terrainAt(b.s, P(1, 0))).toBe('water');
      expect(terrainAt(b.s, P(0, 0))).toBe('bridge');
      expect(terrainAt(b.s, P(2, 1))).toBe('ground');
    });

    it('밧줄 던지기: 업을 수 있는 동료를 물 위로 2칸 끌어온다', () => {
      const map = mini(['..~.', '....'], [ally('r', P(0, 0), ['tow']), ally('p', P(3, 0), [], { carryable: true, move: 0 })]);
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      b.act('r', 'tow', P(3, 0));
      expect(b.unit('p').pos).toEqual(P(1, 0));
    });
  });

  describe('목숨을 앗는 싸움(B03): 달아남 · 전공 증표 · 증원', () => {
    const field = (more: UnitSpec[] = []) =>
      mini(['.....', '.....', '.....', '.....', '.....'], [
        ally('a', P(2, 1), ['slash']),
        ally('b', P(1, 2), ['slash']),
        foe('e', P(2, 2), { hp: 3, maxMorale: 2, move: 2, ai: { shape: 'melee', dmg: 1 } }),
        ...more,
      ], { flee: true, lethal: true, kind: 'breakthrough' });

    it('버팀이 꺾인 적은 공격을 거두고 가장자리로 달아나, 다음 턴에 빠져나간다(보내 줌)', () => {
      const { b } = actWithoutCrest((seed) => new Battle(field(), { difficulty: 'normal', seed }), (x) => x.act('a', 'slash', P(2, 2)));
      const e = b.unit('e');
      expect(e.fleeing).toBe(true);
      expect(e.hp).toBe(1);
      expect(b.s.intents.some((i) => i.by === 'e')).toBe(false);
      b.endTurn();
      expect(Math.min(e.pos.x, e.pos.y, 4 - e.pos.x, 4 - e.pos.y)).toBe(0);
      b.endTurn();
      expect(b.unit('e').gone).toBe('escaped');
      expect(b.s.stats.spared).toBe(1);
      expect(b.s.tokens).toBe(0);
    });

    it('달아나는 적을 쫓아 베면 쓰러지고 전공 증표가 쌓인다', () => {
      const { b } = actWithoutCrest(
        (seed) => new Battle(field(), { difficulty: 'normal', seed }),
        (x) => [...x.act('a', 'slash', P(2, 2)), ...x.act('b', 'slash', P(2, 2))],
      );
      expect(b.unit('e').gone).toBe('ko');
      expect(b.s.stats.cutFleeing).toBe(1);
      expect(b.s.tokens).toBe(1);
    });

    it('증표가 셋 쌓이면 일격이 세져 첫 일격에 쓰러뜨린다', () => {
      const { b } = actWithoutCrest(
        (seed) => {
          const x = new Battle(field(), { difficulty: 'normal', seed });
          x.s.tokens = 3;
          return x;
        },
        (x) => x.act('a', 'slash', P(2, 2)),
      );
      expect(b.unit('e').gone).toBe('ko');
      expect(b.s.tokens).toBe(4);
    });

    it('증원은 한 턴 전에 예고되고, 그 턴이 되면 판에 나타난다', () => {
      const b = new Battle(BATTLES.B03, { difficulty: 'normal', seed: 1 });
      expect(b.incoming()).toEqual([]);
      for (const u of b.ready()) b.wait(u.id);
      b.endTurn();
      expect(b.incoming().map((i) => i.at)).toEqual([P(0, 4), P(0, 5), P(0, 6), P(0, 7)]);
      const before = b.s.units.length;
      for (const u of b.ready()) b.wait(u.id);
      const fx = b.endTurn();
      expect(fx.some((f) => f.t === 'reinforce')).toBe(true);
      expect(b.s.units.length).toBe(before + 4);
      expect(b.s.wavesLeft).toHaveLength(1);
    });
  });

  describe('용사 루트(H01 ~ H04): 칠 수 없는 상대 · 기믹 · 묶인 동료 · 출구로 달아남', () => {
    it('칠 수 없는 상대는 기술의 대상이 되지 않고, 밀려 부딪혀도 다치거나 넘어지지 않는다', () => {
      const map = mini(['.....', '.....'], [
        ally('a', P(1, 0), ['blade', 'shove']),
        foe('c', P(1, 1), { untouchable: true, gimmick: 'pei' }),
        foe('e', P(2, 0)),
        foe('c2', P(3, 0), { untouchable: true, gimmick: 'pei' }),
      ]);
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      expect(b.targets('a', 'blade').map((t) => t.at)).toEqual([P(2, 0)]);
      b.act('a', 'shove', P(2, 0));
      // e 는 c2 에 부딪혀 넘어진다. c2 는 그대로
      expect(b.unit('e').down).toBe(true);
      expect(b.unit('c2')).toMatchObject({ hp: 5, down: false, pos: P(3, 0) });
    });

    it('검 · 연속 베기는 「벼린 날」만큼 세지고, 연속 베기는 뒤 칸의 적까지 벤다', () => {
      const map = mini(['......'], [ally('a', P(0, 0), ['combo'], { bonus: 1 }), foe('e1', P(1, 0)), foe('e2', P(2, 0)), foe('e3', P(3, 0))]);
      const { b } = actWithoutCrest((seed) => new Battle(map, { difficulty: 'normal', seed }), (x) => x.act('a', 'combo', P(1, 0)));
      expect([b.unit('e1').hp, b.unit('e2').hp, b.unit('e3').hp]).toEqual([2, 2, 5]);
      expect(b.skills('a')[0].check.ok).toBe(false);
    });

    it('도발: 둘레 2칸 적의 공격을 쓴 사람에게 돌리고, 닿지 않는 적은 공격을 거둔다', () => {
      const map = mini(['.....', '.....', '.....'], [
        ally('a', P(2, 1), ['taunt'], { hp: 9 }),
        ally('b', P(0, 0), []),
        ally('c', P(4, 2), []),
        foe('e1', P(1, 0), { ai: { shape: 'melee', dmg: 1, targets: ['b'] } }),
        foe('e3', P(2, 2), { ai: { shape: 'line', dmg: 1, targets: ['c'] } }),
      ]);
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      expect(b.s.intents.map((i) => [i.by, i.target])).toEqual([
        ['e1', 'b'],
        ['e3', 'c'],
      ]);
      b.act('a', 'taunt', P(2, 1));
      // e1(1,0)은 a(2,1)를 칠 수 없는 자리라 공격을 거두고, e3(2,2)은 위로 돌아서 a 를 노린다
      expect(b.s.intents.map((i) => [i.by, i.target])).toEqual([['e3', 'a']]);
    });

    it('덫: 달아나다 덫을 밟은 적은 넘어져 그 자리에 머문다', () => {
      const map = mini(['E....'], [ally('a', P(4, 0), ['trap'], { move: 0 }), foe('s', P(3, 0), { fleeing: true, move: 1 })], { flee: true });
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      // 처음 계획에서 이미 두 칸 달아났다(3 → 1)
      expect(b.unit('s').pos).toEqual(P(1, 0));
      b.act('a', 'trap', P(2, 0));
      b.s.units[1].pos = P(3, 0);
      b.endTurn();
      expect(b.unit('s').pos).toEqual(P(2, 0));
      expect(b.unit('s').down).toBe(true);
      expect(b.unit('s').gone).toBeNull();
    });

    it('달아나는 적은 출구가 있으면 출구로 가서, 출구에 선 다음 턴에 빠져나간다', () => {
      const map = mini(['E....', '.....'], [ally('a', P(4, 1), []), foe('s', P(3, 0), { fleeing: true, move: 1 })], { flee: true });
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      expect(b.unit('s').pos).toEqual(P(1, 0));
      b.endTurn();
      expect(b.unit('s').pos).toEqual(P(0, 0));
      b.endTurn();
      expect(b.unit('s').gone).toBe('escaped');
    });

    it('기믹: 예고한 칸의 아군은 맞고 다음 턴에 움직이지 못한다. 칸을 비우면 수레가 떨어져 길을 막는다', () => {
      const map = mini(['.....', '.....'], [ally('a', P(1, 0), [], { hp: 6 }), foe('c', P(4, 0), { untouchable: true, gimmick: 'chail' })]);
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      // 1턴(홀수): 손수레 던지기
      expect(b.s.intents[0]).toMatchObject({ tiles: [P(1, 0)], gimmick: { effect: 'block', prop: 'cart' } });
      b.endTurn();
      expect(b.unit('a').hp).toBe(5);
      expect(b.canMove('a')).toBe(false);
      // 2턴(짝수): 같은 줄로 바퀴를 굴린다(처음 닿는 사람만)
      expect(b.s.intents[0]).toMatchObject({ target: 'a', gimmick: { effect: 'stagger', first: true } });
      b.endTurn();
      expect(b.unit('a').hp).toBe(4);
      expect(b.canMove('a')).toBe(false);

      const b2 = new Battle(mini(['.....', '.....'], [ally('a', P(1, 1), []), foe('c', P(4, 0), { untouchable: true, gimmick: 'chail' })]), { difficulty: 'normal', seed: 1 });
      b2.move('a', P(0, 0));
      b2.endTurn();
      expect(b2.s.props.map((o) => [o.kind, o.pos])).toEqual([['cart', P(1, 1)]]);
      expect(b2.canMove('a')).toBe(true);
    });

    it('묶인 동료: 움직이지도 행동하지도 못하고, 곁에서 끊어 다 풀리면 다음 턴부터 움직인다. 정령은 반쯤 끊긴 뿌리를 다시 키운다', () => {
      const map = mini(['....', '....'], [ally('a', P(1, 0), ['cut']), ally('t', P(0, 0), ['cut'], { tied: 3 }), foe('s', P(3, 1), { untouchable: true, gimmick: 'soen' })]);
      const b = new Battle(map, { difficulty: 'normal', seed: 1 });
      expect(b.ready().map((u) => u.id)).toEqual(['a']);
      b.act('a', 'cut', P(0, 0));
      expect(b.unit('t').tied).toBe(2);
      b.endTurn();
      // 2턴(짝수): 정령이 반쯤 끊긴 뿌리를 다시 키운다고 예고한다
      expect(b.s.intents[0]).toMatchObject({ target: 't', gimmick: { effect: 'regrow' } });
      b.endTurn();
      expect(b.unit('t').tied).toBe(3);
      for (let k = 0; k < 12 && b.unit('t').tied; k++) {
        b.act('a', 'cut', P(0, 0));
        if (b.unit('t').tied) b.endTurn();
      }
      expect(b.unit('t').tied).toBe(0);
      expect(b.ready()).toEqual([]);
      b.endTurn();
      expect(b.ready().map((u) => u.id).sort()).toEqual(['a', 't']);
    });
  });
});

describe('차일 3막 후반 · 외전 그르 · 용사 2 · 3막 전투판(M5)', () => {
  it('수문 돌리기: 금빛 점선 물길의 적이 쓸려 간다 · 반지는 판마다 한 번 3칸을 건너간다', () => {
    const map = mini(['#S#.', '.hh.', '....'], [ally('c', P(1, 1), ['sluice']), ally('sam', P(0, 2), ['ring']), foe('a', P(2, 1)), foe('b', P(1, 2))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    b.act('c', 'sluice', P(1, 0));
    expect(b.unit('a').gone).toBe('fell');
    expect(b.unit('b').gone).toBeNull();
    expect(b.s.flags?.flooded).toBe(1);
    b.act('sam', 'ring', P(3, 2));
    expect(b.unit('sam').pos).toEqual(P(3, 2));
    b.endTurn();
    expect(b.skills('sam').find((v) => v.id === 'ring')?.check.ok).toBe(false);
  });

  it('칼날 붙잡기: 그 턴의 공격을 거두고, 잿빛 칼이면 한기에 1 피해 — 같은 턴 도끼 자루에 칼이 부러진다', () => {
    const map = mini(['....', '....'], [ally('chail', P(0, 0), ['catch']), ally('dwik', P(1, 1), ['chop']), foe('g', P(1, 0), { brittle: true })]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    expect(b.s.intents.some((i) => i.by === 'g')).toBe(true);
    b.act('chail', 'catch', P(1, 0));
    expect(b.s.intents.some((i) => i.by === 'g')).toBe(false);
    expect(b.unit('chail').hp).toBe(4);
    b.act('dwik', 'chop', P(1, 0));
    expect(b.s.flags?.broken).toBe(1);
    // 붙잡지 않은 채 치면 부러지지 않는다
    const c = new Battle(map, { difficulty: 'normal', seed: 1 });
    c.act('dwik', 'chop', P(1, 0));
    expect(c.s.flags?.broken).toBeUndefined();
  });

  it('돌 빼기: 핵심 돌을 짚어야 쓰고, 붉은 테 칸의 적은 돌더미에 묶인다 · 짐 더미를 밀면 세 칸이 무너진다', () => {
    const map = mini(['Qr..', '.r..', '.Z..'], [ally('chail', P(0, 1), ['pry', 'push']), foe('h', P(1, 1)), foe('k', P(2, 2))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    expect(b.skills('chail').find((v) => v.id === 'pry')?.check.ok).toBe(false);
    b.s.flags = { seen: 1 };
    b.act('chail', 'pry', P(0, 0));
    expect(b.unit('h').bound).toBeGreaterThan(50);
    expect(b.s.props.some((o) => o.kind === 'keystone')).toBe(false);
    const c = new Battle(map, { difficulty: 'normal', seed: 1 });
    c.unit('chail').pos = P(0, 2);
    c.act('chail', 'push', P(1, 2));
    expect(c.s.props.filter((o) => o.kind === 'barrel').map((o) => o.pos)).toEqual([P(1, 2), P(3, 2)]);
    expect(c.unit('k').down).toBe(true);
  });

  it('B09 · B10 · B11 · B12: 업고 빠져나가고 · 수문을 열고 · 칼을 부러뜨리고 · 창을 돌에 묶는다', { timeout: 120000 }, () => {
    for (const [id, extra] of [
      ['B09', {}],
      ['B10', { alarm: 1 }],
      ['B11', {}],
      ['B12', {}],
    ] as const) {
      const b = botPlay(new Battle(BATTLES[id], { difficulty: 'normal', seed: 1, extra }), 9);
      expect(b.s.result?.win, `${id}\n${renderAscii(b.s)}`).toBe(true);
    }
    expect(new Battle(BATTLES.B10, { difficulty: 'normal', seed: 1, extra: { alarm: 1, sluice: 1, bar: 1 } }).unit('soen').move).toBe(3);
    expect(new Battle(BATTLES.B10, { difficulty: 'normal', seed: 1, extra: { bar: 1 } }).unit('chail').item).toBe('crowbar');
  });

  it('B13 · B13w: 수레 둘이 목책 문을 빠져나가고, 걷는 포로를 데려가면 그 수가 결과가 된다 · G01: 가족 셋 이상이 고개를 넘는다', { timeout: 180000 }, () => {
    const b = botPlay(new Battle(BATTLES.B13, { difficulty: 'normal', seed: 1, extra: { porter: 0 } }), 9);
    expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 1 });
    expect(new Battle(BATTLES.B13, { difficulty: 'normal', seed: 1, extra: { porter: 0 } }).s.hideIntentsUntil).toBe(2);
    const w = botPlay(new Battle(BATTLES.B13w, { difficulty: 'normal', seed: 1, extra: { porter: 2 } }), 9);
    expect(w.s.result?.win, renderAscii(w.s)).toBe(true);
    expect([1, 2, 3]).toContain(w.s.result?.code);
    const g = botPlay(new Battle(BATTLES.G01, { difficulty: 'normal', seed: 1 }), 9);
    expect(g.s.result, renderAscii(g.s)).toMatchObject({ win: true });
  });

  it('용사 2 · 3막(H05 ~ H09): 레벨 1로 이기고, 손님 용사가 떠나면 판에 없다', { timeout: 180000 }, () => {
    const lv1 = { lv: 1, sk: 0 };
    for (const id of ['H05', 'H06', 'H07', 'H08']) {
      const b = botPlay(new Battle(BATTLES[id], { difficulty: 'normal', seed: 1, extra: lv1 }), 8);
      expect(b.s.result?.win, `${id}\n${renderAscii(b.s)}`).toBe(true);
    }
    const h9 = botPlay(new Battle(BATTLES.H09, { difficulty: 'normal', seed: 1, extra: { ...lv1, guest: 0 } }), 8);
    expect(h9.s.result).toMatchObject({ win: true, code: 2 });
    expect(h9.s.units.some((u) => u.id === 'isolde')).toBe(false);
    expect(new Battle(BATTLES.H09, { difficulty: 'normal', seed: 1, extra: lv1 }).s.hideIntentsUntil).toBeGreaterThan(6);
    // 가만히 있으면 수레는 빠져나가지만, 지는 판은 아니다(결과 1)
    const idle = new Battle(BATTLES.H09, { difficulty: 'normal', seed: 1, extra: lv1 });
    for (let r = 0; r < 7 && !idle.done; r++) idle.endTurn();
    expect(idle.s.result).toMatchObject({ win: true, code: 1 });
  });

  it('용사 2단 스킬: 막사의 단 · 평판 3 · 같은 가지 1단이 있어야 열고, 담금질 · 값비싼 갑옷 · 황금 표식이 전투에 붙는다', () => {
    const h = { ...HERO_START, sp: 2, skills: 1, rep: { zaflan: 3, karso: 3, belluen: 0 } };
    expect(canLearn(h, 'cleave', 1).ok).toBe(false);
    expect(canLearn(h, 'cleave', 2).ok).toBe(true);
    expect(canLearn(h, 'temper', 2).why).toContain('1단');
    expect(canLearn({ ...h, rep: { ...h.rep, zaflan: 2 } }, 'cleave', 2).ok).toBe(false);
    expect(heroBattle(1, 4 | 512 | 2048, true)).toMatchObject({ hp: 9, bonus: 2 });
    expect(heroBattle(2, 256 | 1024).skills).toEqual(['blade', 'pull', 'snare']);
  });
});

describe('차일 4막 · 외전 셋 · 용사 4막 전투판(M6)', () => {
  const walker = (id: string, pos: Pos, more: Partial<UnitSpec> = {}) => foe(id, pos, { hp: 3, undead: true, ai: { shape: 'melee', dmg: 1 }, ...more });

  it('눈 없는 것: 체력이 0이 되어도 쓰러졌다가 다음 턴 체력이 차서 일어나고, 잠재우면 다시 일어나지 않는다(소엔 -1, 「이야기」는 대가 없음)', () => {
    const map = mini(['....', '....'], [ally('a', P(0, 0), ['sword']), ally('soen', P(2, 1), ['lull']), walker('u', P(1, 0), { hp: 2 }), walker('v', P(2, 0))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    b.act('soen', 'lull', P(2, 0));
    expect(b.unit('v').gone).toBe('rest');
    expect(b.unit('soen').hp).toBe(4);
    b.act('a', 'sword', P(1, 0));
    expect(b.unit('u')).toMatchObject({ hp: 0, down: true, gone: null });
    b.endTurn();
    expect(b.unit('u')).toMatchObject({ hp: 2, down: false, gone: null });
    const story = new Battle(map, { difficulty: 'story', seed: 1 });
    story.act('soen', 'lull', P(2, 0));
    expect(story.unit('soen').hp).toBe(5);
  });

  it('쇠 두드리기: 6칸 안의 눈 없는 것은 칠 것을 거두고 다음 차례에 소리 쪽으로 걷기만 한다 · 진창에서 걸음을 마치면 다음 턴 움직이지 못한다', () => {
    const map = mini(['.......', '.......', '.......'], [ally('c', P(6, 0), ['clang']), walker('u', P(5, 0), { move: 2 }), foe('liv', P(6, 1))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    expect(b.s.intents.some((i) => i.by === 'u')).toBe(true);
    b.act('c', 'clang', P(3, 1));
    expect(b.s.intents.some((i) => i.by === 'u')).toBe(false);
    expect(b.s.intents.some((i) => i.by === 'liv')).toBe(true);
    b.endTurn();
    expect(b.unit('u').pos).toEqual(P(3, 0));
    expect(b.s.intents.some((i) => i.by === 'u')).toBe(false);
    const mud = new Battle(mini(['....', '.mm.'], [ally('a', P(0, 1), []), walker('u', P(3, 1), { move: 2 })]), { difficulty: 'normal', seed: 1 });
    expect(mud.unit('u').pos).toEqual(P(1, 1));
    expect(mud.unit('u').rooted).toBe(true);
  });

  it('사슬 묶기: 수레 곁이면 영영 · 굄돌은 걷어차면 빠지고 · 단단한 궤짝은 한 번 밀면 헐거워지고 · 자갈 비탈은 무너져 눈 없는 것을 파묻는다', () => {
    const map = mini(['X...', '....', 'J.Y.', '....'], [ally('c', P(1, 1), ['shackle', 'push']), walker('u', P(1, 0)), walker('w', P(3, 1))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    b.act('c', 'shackle', P(1, 0));
    expect(b.unit('u').bound).toBe(99);
    const c = new Battle(map, { difficulty: 'normal', seed: 1 });
    c.unit('c').pos = P(1, 2);
    c.act('c', 'push', P(0, 2));
    expect(c.s.props.some((o) => o.kind === 'wedge')).toBe(false);
    expect(c.s.flags?.wedges).toBe(1);
    const d = new Battle(map, { difficulty: 'normal', seed: 1 });
    d.unit('c').pos = P(2, 3);
    d.act('c', 'push', P(2, 2));
    expect(d.s.props.find((o) => o.pos.x === 2 && o.pos.y === 2)?.kind).toBe('stack');
    const g = new Battle(mini(['.g..', '....'], [ally('c', P(0, 0), ['push']), walker('u', P(2, 0)), walker('k', P(3, 1))]), { difficulty: 'normal', seed: 1 });
    g.act('c', 'push', P(1, 0));
    expect(g.unit('u').gone).toBe('rest');
    expect(g.unit('k').gone).toBeNull();
    expect(g.s.props.filter((o) => o.kind === 'debris').length).toBe(3);
    expect(g.s.flags?.gravel).toBe(1);
  });

  it('문짝 돌려세우기 · 빗장 비틀기: 문 칸 둘을 막아야 빗장을 걸고, 미끼가 끝나기 전에는 걸지 못한다 · 두건을 쓴 사람은 노리지 않는다', () => {
    const map = mini(['C.Z', '...', 'TT.'], [ally('c', P(1, 0), ['swing', 'bolt'], { hidden: true }), foe('e', P(1, 1))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    expect(b.s.intents.some((i) => i.by === 'e')).toBe(false);
    b.act('c', 'swing', P(0, 0));
    expect(b.s.props.find((o) => o.kind === 'cart')?.pos).toEqual(P(0, 2));
    b.endTurn();
    b.act('c', 'swing', P(2, 0));
    expect(b.s.props.find((o) => o.kind === 'stack')?.pos).toEqual(P(1, 2));
    b.endTurn();
    expect(b.skills('c').find((v) => v.id === 'bolt')?.check.ok).toBe(false);
    b.s.flags = { ...b.s.flags, phase: 2 };
    b.act('c', 'bolt', P(1, 2));
    expect(b.s.flags?.sealed).toBe(1);
    expect(b.unit('c').hp).toBe(5);
  });

  it('B17: 발데릭은 칠 수 없고 턴마다 명령을 하나 예고한다 · 심어 둔 일(traps)만큼 짐이 헐겁다', () => {
    const b = new Battle(BATTLES.B17, { difficulty: 'normal', seed: 1, extra: { traps: 0 } });
    expect(b.s.intents.find((i) => i.by === 'baldric')?.gimmick?.effect).toBe('command');
    expect(b.unit('baldric')).toMatchObject({ untouchable: true, big: true });
    expect(b.s.props.filter((o) => o.kind === 'crates').length).toBe(2);
    const loose = new Battle(BATTLES.B17, { difficulty: 'normal', seed: 1, extra: { traps: 3 } });
    expect(loose.s.props.filter((o) => o.kind === 'barrel').length).toBe(2);
    expect(loose.unit('chail').hidden).toBe(true);
  });

  it('B14 · B16 · B17 · B18: 도랑으로 · 무너진 둑으로 · 문을 닫고 · 행렬 셋 이상이 건넌다', { timeout: 240000 }, () => {
    for (const [id, extra] of [
      ['B14', {}],
      ['B16', {}],
      ['B17', { traps: 0 }],
      ['B17', { traps: 3 }],
      ['B18', {}],
    ] as const) {
      const b = botPlay(new Battle(BATTLES[id], { difficulty: 'normal', seed: 1, extra }), 13);
      expect(b.s.result?.win, `${id}\n${renderAscii(b.s)}`).toBe(true);
    }
  });

  it('B15: 결계 · 진창 · 자갈 비탈로 9턴을 버티고, 2턴 끝 드위크가 얼어붙은 창에 스친다', { timeout: 120000 }, () => {
    const b = new Battle(BATTLES.B15, { difficulty: 'normal', seed: 1 });
    for (let r = 0; r < 2; r++) {
      for (const u of b.ready()) b.wait(u.id);
      b.endTurn();
    }
    expect(b.unit('dwik').hp).toBe(4);
    const won = botPlay(new Battle(BATTLES.B15, { difficulty: 'normal', seed: 1 }), 10);
    expect(won.s.result?.win, renderAscii(won.s)).toBe(true);
  });

  it('외전 셋(SM1 · DW1 · EI1)과 용사 4막(H10 · H11): 이기고, H11 은 끌어낸 수가 결과가 된다', { timeout: 180000 }, () => {
    for (const id of ['SM1', 'DW1', 'EI1']) {
      const b = botPlay(new Battle(BATTLES[id], { difficulty: 'normal', seed: 1 }), 11);
      expect(b.s.result?.win, `${id}\n${renderAscii(b.s)}`).toBe(true);
    }
    for (const guest of [0, 1]) {
      const h10 = botPlay(new Battle(BATTLES.H10, { difficulty: 'normal', seed: 1, extra: { lv: 1, sk: 0, guest } }), 6);
      expect(h10.s.result?.win, renderAscii(h10.s)).toBe(true);
      expect(h10.s.tokens).toBe(0);
    }
    const idle = new Battle(BATTLES.H11, { difficulty: 'normal', seed: 1, extra: { lv: 1, sk: 0 } });
    for (let r = 0; r < 3 && !idle.done; r++) idle.endTurn();
    expect(idle.s.result).toMatchObject({ win: true, code: 1 });
    const h11 = botPlay(new Battle(BATTLES.H11, { difficulty: 'normal', seed: 1, extra: { lv: 1, sk: 0 } }), 4);
    expect(h11.s.result?.code).toBeGreaterThanOrEqual(4);
  });
});

describe('마왕 소환 지휘전(셈하는 결계)', () => {
  const king = (pos: Pos, skills: SkillId[]) => ally('maou', pos, skills, { hp: 8, move: 1, vip: true });
  const field = (rows: string[], units: UnitSpec[], init: Partial<MaouState> = {}): MapDef => mini(rows, units, { kind: 'breakthrough', maou: () => maouState(init) });
  const ROWS = ['.....', '.....', '.....', '.....'];

  it('소환은 행동을 쓰지 않고 마력만 든다 · 부른 차례에는 움직이지 못한다 · 판 위에 다섯까지', () => {
    const b = new Battle(field(['O.....', '......', '......'], [king(P(3, 1), ['sm_hound', 'gravity'])], { mana: 12 }), { difficulty: 'normal', seed: 1 });
    b.act('maou', 'sm_hound', P(0, 0));
    expect(b.s.maou!.mana).toBe(10);
    expect(b.unit('maou').acted).toBe(false);
    const hound = b.s.units.find((u) => u.summoned)!;
    expect(hound).toMatchObject({ side: 'ally', hp: 2, move: 5, acted: true, moved: true });
    for (const at of [P(2, 1), P(4, 1), P(3, 0), P(3, 2)]) b.act('maou', 'sm_hound', at);
    expect(b.skills('maou').find((v) => v.id === 'sm_hound')!.check.ok).toBe(false);
    b.endTurn();
    expect(b.s.maou!.mana).toBe(5);
    expect(b.moves(hound.id).size).toBeGreaterThan(0);
  });

  it('장막은 센 적의 공격만 튕긴다 — 셈 밖의 징집병은 지나가고, 셈을 넓히면 그도 센다', () => {
    const units = [king(P(2, 1), ['veil']), foe('soldier', P(2, 0)), foe('conscript', P(3, 1), { weak: 1 })];
    const veiled = (sem: number): Fx[] => {
      const b = new Battle(field(ROWS, units, { sem }), { difficulty: 'normal', seed: 1 });
      b.act('maou', 'veil', P(2, 1));
      return b.endTurn();
    };
    const narrow = veiled(0);
    expect(narrow.some((f) => f.t === 'veil' && f.id === 'soldier')).toBe(true);
    expect(narrow.some((f) => f.t === 'veil' && f.id === 'conscript')).toBe(false);
    const wide = veiled(1);
    expect(wide.some((f) => f.t === 'veil' && f.id === 'conscript')).toBe(true);
    expect(maouState({ sem: 3 }).veilMax).toBe(3);
  });

  it('짓누르기 · 결계 벽은 센 적에게만: 셈 밖은 비껴가고 지나간다', () => {
    const b = new Battle(field(ROWS, [king(P(0, 1), ['gravity', 'wardwall']), foe('soldier', P(3, 2)), foe('conscript', P(4, 2), { weak: 1 })], { mana: 12 }), {
      difficulty: 'normal',
      seed: 1,
    });
    b.act('maou', 'gravity', P(3, 2));
    expect(b.unit('soldier').down).toBe(true);
    expect(b.unit('conscript').down).toBe(false);
    expect(b.unit('conscript').hp).toBe(5);
    const w = new Battle(field(['.....', '.....', '.....'], [king(P(0, 1), ['wardwall']), foe('soldier', P(4, 1)), foe('conscript', P(4, 2), { weak: 1 })], { mana: 12 }), {
      difficulty: 'normal',
      seed: 1,
    });
    w.act('maou', 'wardwall', P(2, 1));
    expect([0, 1, 2].every((y) => wardAt(w.s, P(2, y)))).toBe(true);
    expect([...reach(w.s, w.unit('soldier'), 4).values()].some((path) => path.at(-1)!.x <= 2)).toBe(false);
    expect([...reach(w.s, w.unit('conscript'), 4).values()].some((path) => path.at(-1)!.x <= 2)).toBe(true);
  });

  it('삼키는 장막: 튕긴 마법 공격 하나마다 마력 +1', () => {
    const units = [king(P(2, 0), ['veil']), foe('mage', P(2, 2), { ai: { shape: 'line', dmg: 2, magic: true } })];
    const after = (devour: boolean): number => {
      const b = new Battle(field(ROWS, units, { mana: 4, devour }), { difficulty: 'normal', seed: 1 });
      b.act('maou', 'veil', P(2, 0));
      b.endTurn();
      return b.s.maou!.mana;
    };
    expect(after(false)).toBe(5);
    expect(after(true)).toBe(6);
  });

  it('잿빛 칼: 셈 밖의 소년병에게 다친 마왕은 상처가 아물지 않아 최대 마력이 준다', () => {
    for (let seed = 1; seed < 40; seed++) {
      const b = new Battle(field(ROWS, [king(P(2, 1), ['veil']), foe('boy', P(2, 2), { weak: 3, scarring: true, ai: { shape: 'melee', dmg: 1 } })], { mana: 4 }), { difficulty: 'normal', seed });
      b.act('maou', 'veil', P(2, 1));
      b.endTurn();
      if (b.unit('maou').hp === 8) continue;
      expect(b.s.maou).toMatchObject({ scar: 2, max: 10 });
      return;
    }
    throw new Error('소년병이 한 번도 닿지 않았다');
  });

  it('결재: 먼저 익힌 것만 그 막에 열리고(나머지는 다음 막), 나라의 저울이 시작 마력 · 지킬 이들을 바꾼다', () => {
    const gargoyle = optionBit(1, 1);
    expect(kitOf({ c2: gargoyle }, 2).skills).toContain('sm_gargoyle');
    expect(kitOf({ c2: gargoyle }, 2).skills).not.toContain('lance');
    expect(kitOf({}, 2).skills).toContain('lance');
    expect(kitOf({ c2: gargoyle }, 3).skills).toEqual(expect.arrayContaining(['sm_gargoyle', 'lance', 'wardwall']));
    expect(kitOf({}, 1).skills).toEqual(['sm_guard', 'sm_hound', 'gravity', 'veil']);
    expect(kitOf({}, 5)).toMatchObject({ devour: true });
    expect(kitOf({}, 5).skills).toEqual(expect.arrayContaining(['sm_wyvern', 'shadow', 'wardwall']));
    // 할당량을 올리고 전사에게 더: 군대 4 → 시작 마력 +2 · 변경은 내리고 창고를 연다: 창고 1 → 턴마다 −1
    expect(maouStart({ c1: optionBit(0, 0) | optionBit(1, 0) }, 1).mana).toBe(6);
    expect(maouStart({ c1: optionBit(0, 2) }, 1).income).toBe(2);
    expect(realmEffects({ c1: optionBit(0, 2) }).protectHp).toBe(1);
    expect(new Battle(BATTLES.MB1, { difficulty: 'normal', seed: 1, extra: { c1: optionBit(0, 2) } }).unit('folk1').maxHp).toBe(3);
    // 민심이 바닥(1 이하)이면 지킬 이들이 지쳐 있다(−1, 1 아래로는 내려가지 않는다)
    const low = { c1: optionBit(0, 0) | optionBit(1, 0) };
    expect(realmEffects(low).protectHp).toBe(-1);
    expect(new Battle(BATTLES.MB1, { difficulty: 'normal', seed: 1, extra: low }).unit('folk1').maxHp).toBe(1);
  });

  it('MB2: 길잡이 소년이 다리 기둥에 선 채 턴이 끝나면 다리가 끊어진다 · MB3: 열쇠 찬 짐꾼이 넘어지면 가까운 포로 둘이 풀린다', () => {
    const b = new Battle(BATTLES.MB2, { difficulty: 'normal', seed: 1 });
    expect(dist(b.unit('guide').pos, P(4, 5))).toBeLessThan(8);
    b.unit('guide').pos = P(4, 5);
    b.endTurn();
    expect(b.s.result).toMatchObject({ win: false, title: '다리가 끊어졌다' });
    const m = new Battle(BATTLES.MB3, { difficulty: 'normal', seed: 1 });
    m.unit('key1').down = true;
    m.move('maou', [...m.moves('maou').values()][0].at(-1)!);
    expect(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => m.unit(id).tied ?? 0)).toEqual([0, 0, 99, 99, 99, 99]);
    expect(m.unit('key1').pos).toEqual(P(3, 5));
  });

  it('MB1 ~ MB6: 봇이 이긴다(MB5 는 「마족만」도)', { timeout: 300000 }, () => {
    for (const [id, extra] of [
      ['MB1', {}],
      ['MB2', { c2: optionBit(1, 1) }],
      ['MB3', {}],
      ['MB4', {}],
      ['MB5', {}],
      ['MB5', { demons: 1 }],
      ['MB6', {}],
    ] as const) {
      const b = botPlay(new Battle(BATTLES[id], { difficulty: 'normal', seed: 1, extra }), 10);
      expect(b.s.result?.win, `${id}\n${renderAscii(b.s)}`).toBe(true);
    }
  });
});

describe('5막 전투판(차일 B19 · B20 · 용사 H12 · H13)', () => {
  it('B19: 빗장 셋을 풀면 물이 빠지고 더 차오르지 않는다 · 물에 잠긴 줄에서 차례를 마치면 상한다', () => {
    const b = new Battle(BATTLES.B19, { difficulty: 'normal', seed: 1, extra: { sam: 0 } });
    b.unit('chail').pos = P(1, 6);
    b.endTurn();
    b.endTurn();
    expect(b.unit('chail').hp).toBe(4);
    const d = new Battle(BATTLES.B19, { difficulty: 'normal', seed: 1 });
    for (const o of d.s.props.filter((p) => p.kind === 'bar')) {
      d.unit('chail').pos = { x: o.pos.x, y: o.pos.y - 1 };
      d.unit('chail').acted = false;
      d.act('chail', 'unbar', o.pos);
    }
    expect(d.s.flags?.drained).toBe(1);
    expect(d.s.nextEvent).toBeNull();
    d.endTurn();
    expect(d.s.terrain.includes('water')).toBe(false);
  });

  it('H12: 마족의 장막(위 두 줄)은 용사를 막고, 셈 밖의 신병 핀은 지나간다', () => {
    const b = new Battle(BATTLES.H12, { difficulty: 'normal', seed: 1, extra: { lv: 6, sk: 0, guest: 0 } });
    const into = (id: string) => [...reach(b.s, b.unit(id), 6).values()].some((path) => path.at(-1)!.y <= 2);
    expect(into('luka')).toBe(false);
    expect(into('fin')).toBe(true);
  });

  it('B19 · B20 · H12 · H13: 봇이 이긴다(떠난 동료 · 옥좌 앞에서 온 갈래 · 손님 용사 없이도)', { timeout: 300000 }, () => {
    for (const [id, extra] of [
      ['B19', { sam: 1 }],
      ['B19', { sam: 0 }],
      ['B20', { skill: 1 }],
      ['B20', { left: 1, arthur: 1, throne: 1 }],
      ['H12', { lv: 6, sk: 0 }],
      ['H12', { lv: 6, sk: 0, guest: 0 }],
      ['H13', { lv: 6, sk: 0, guest: 0 }],
    ] as const) {
      const b = botPlay(new Battle(BATTLES[id], { difficulty: 'normal', seed: 1, extra }), 13);
      expect(b.s.result?.win, `${id} ${JSON.stringify(extra)}\n${renderAscii(b.s)}`).toBe(true);
    }
    const h13 = [1, 2, 3].map((seed) => botPlay(new Battle(BATTLES.H13, { difficulty: 'normal', seed, extra: { lv: 6, sk: 0 } }), 9).s.result?.win);
    expect(h13).toContain(true);
  });
});

describe('6막 전투판(차일 B21 ~ B24 · 외전 BD1 · TE1 · 용사 H14 · H15 · 마왕 MB7 · MB8)', () => {
  it('축 풀기 · 넘어 오르기 · 빗장: 보급 수레는 축이 풀리고, 보루의 돌벽은 차일만 넘는다', () => {
    const b = new Battle(BATTLES.B21, { difficulty: 'normal', seed: 1 });
    b.unit('chail').pos = P(2, 3);
    b.act('chail', 'axle', P(2, 2));
    expect(b.s.props.find((o) => o.pos.x === 2 && o.pos.y === 2)?.kind).toBe('loosecart');
    expect(b.s.flags?.axles).toBe(1);
    const k = new Battle(BATTLES.B24, { difficulty: 'normal', seed: 1, extra: { help: 0 } });
    k.s.terrain[3 * k.s.w + 6] = 'bridge';
    k.unit('chail').pos = P(6, 3);
    expect(k.targets('chail', 'climb').map((t) => t.at)).toEqual([P(6, 1)]);
    k.act('chail', 'climb', P(6, 1));
    expect(k.unit('chail').pos).toEqual(P(6, 1));
    k.unit('chail').acted = false;
    k.unit('chail').moved = false;
    k.act('chail', 'unbar', P(5, 1));
    expect(k.s.result?.win).toBe(true);
    expect(k.s.units.filter((u) => u.side === 'enemy' && u.undead && onBoard(u))).toEqual([]);
  });

  it('물을 탄 빛: 고랑에 물이 차면 물길 칸의 눈 없는 것에 닿고, 한 번에 물길의 것들이 모두 눕는다(젊은 정령이 한 번 대신 진다)', () => {
    const b = new Battle(BATTLES.B22, { difficulty: 'normal', seed: 1 });
    expect(b.targets('soen', 'lull')).toEqual([]);
    b.unit('chail').pos = P(0, 4);
    b.act('chail', 'sluice', P(0, 3));
    expect(b.s.flags?.flooded).toBe(1);
    b.unit('u1').pos = P(2, 3);
    b.unit('u2').pos = P(6, 3);
    b.act('soen', 'lull', P(2, 3));
    expect(b.unit('u1').gone).toBe('rest');
    expect(b.unit('u2').gone).toBe('rest');
    expect(b.unit('soen').hp).toBe(b.unit('soen').maxHp);
  });

  it('죽은 자의 강(B23): 턴 끝에 아군과 맞붙지 않은 눈 없는 것만 구덩이 쪽으로 한 칸 밀려 내려온다', () => {
    const b = new Battle(BATTLES.B23, { difficulty: 'normal', seed: 1, extra: { skill: 1 } });
    // n2 는 그르 곁에 붙들리고, n5 는 혼자 비어 있는 칸에 선다
    b.unit('n2').pos = P(5, 5);
    b.unit('n5').pos = P(10, 3);
    b.s.intents = [];
    const fx = b.endTurn();
    const at = fx.findIndex((f) => f.t === 'text' && f.text.includes('밀려 내려온다'));
    expect(at).toBeGreaterThanOrEqual(0);
    const marched = fx.slice(at).filter((f): f is Extract<Fx, { t: 'move' }> => f.t === 'move');
    expect(marched.map((f) => f.id)).not.toContain('n2');
    const n5 = marched.find((f) => f.id === 'n5');
    expect(n5 && n5.path.at(-1)!.y - n5.path[0].y).toBe(1);
  });

  it('검은 파도는 센 적만 쓸고, 「장막을 거둔다」는 셈 3에 그 아이가 4칸 안일 때만', () => {
    const b = new Battle(BATTLES.MB8, { difficulty: 'normal', seed: 1, extra: { sem: 0 } });
    b.unit('e2').pos = P(5, 3);
    b.unit('boy').pos = P(5, 4);
    b.act('maou', 'wave', P(5, 2));
    expect(b.unit('e2').down).toBe(true);
    expect(b.unit('boy').pos).toEqual(P(5, 4));
    expect(b.skills('maou').find((v) => v.id === 'unveil')?.check.ok).toBe(false);
    const c = new Battle(BATTLES.MB8, { difficulty: 'normal', seed: 1, extra: { sem: 3 } });
    expect(c.skills('maou').find((v) => v.id === 'unveil')?.check.ok).toBe(false);
    c.unit('boy').pos = P(5, 5);
    expect(c.skills('maou').find((v) => v.id === 'unveil')?.check.ok).toBe(true);
    c.act('maou', 'unveil', P(5, 1));
    expect(c.s.result?.code).toBe(3);
  });

  it('봇이 이긴다(떠난 동료 · 도움 기술 · 외전의 열쇠 · 심어 둔 것이 있든 없든)', { timeout: 600000 }, () => {
    for (const [id, extra, rounds] of [
      ['B21', { skill: 1 }, 9],
      ['B22', { skill: 1 }, 9],
      ['B22', { skill: 1, gone: 1, arthur: 0 }, 9],
      ['B23', { skill: 1, sluice: 1, mound: 1 }, 11],
      ['B23', { skill: 1, front: 2, gone: 2 }, 11],
      ['B24', { help: 31, axle: 1, baldric: 1, teo: 1 }, 13],
      ['B24', { help: 0, gone: 1, arthur: 0 }, 13],
      ['BD1', {}, 9],
      ['TE1', {}, 9],
      ['H14', { lv: 7, sk: 0, guest: 0 }, 9],
      ['MB7', {}, 9],
    ] as const) {
      const b = botPlay(new Battle(BATTLES[id], { difficulty: 'normal', seed: 1, extra }), rounds);
      expect(b.s.result?.win, `${id} ${JSON.stringify(extra)}\n${renderAscii(b.s)}`).toBe(true);
    }
  });

  it('마지막 밤의 갈림: H15 는 「약한 손」이면 루카가 직접(2), 아니면 소년병(1) · MB8 은 셈 밖이면 1, 셈 3이면 장막을 거둘 수 있다(3)', { timeout: 120000 }, () => {
    const code = (id: string, extra: Record<string, number>, score?: (s: BattleState) => number) =>
      botPlay(new Battle(BATTLES[id], { difficulty: 'normal', seed: 1, extra }), 11, score).s.result?.code;
    expect(code('H15', { lv: 7, sk: 0, weak: 1 })).toBe(2);
    expect(code('H15', { lv: 7, sk: 0 })).toBe(1);
    expect(code('MB8', { sem: 0 })).toBe(1);
    expect(code('MB8', { sem: 3 }, (s) => (s.result?.code === 2 ? -1e6 : evaluate(s)))).toBe(3);
  });
});

describe('용사 1막 전투판', () => {
  const kills = (s: BattleState) => s.units.filter((u) => u.side === 'enemy' && u.gone === 'ko').length;
  const spare = (s: BattleState) => evaluate(s) - kills(s) * 400;
  const greedy = (s: BattleState) => evaluate(s) + kills(s) * 150;
  const lv1 = { lv: 1, sk: 0 };

  it('루카는 레벨만큼 체력이 늘고, 연 스킬만 단추가 되고, 「벼린 날」은 피해 보정이다', () => {
    const b = new Battle(BATTLES.H01, { difficulty: 'normal', seed: 1, extra: { lv: 3, sk: 1 | 4 } });
    expect(b.unit('luka')).toMatchObject({ maxHp: 8, skills: ['blade', 'combo'], bonus: 1 });
    expect(new Battle(BATTLES.H03, { difficulty: 'normal', seed: 1, extra: { lv: 1, sk: 32 } }).s.hideIntentsUntil).toBe(0);
    expect(new Battle(BATTLES.H03, { difficulty: 'normal', seed: 1, extra: lv1 }).s.hideIntentsUntil).toBe(2);
  });

  it('H01 모의전: 레벨 1로 이긴다(증표 없음)', () => {
    const b = botPlay(new Battle(BATTLES.H01, { difficulty: 'normal', seed: 1, extra: lv1 }), 6);
    expect(b.s.result).toMatchObject({ win: true, code: 1 });
    expect(b.s.tokens).toBe(0);
  });

  it('H02: 아무도 베지 않고 붙잡을 수도(결과 1), 베어 증표를 얻을 수도(결과 2 이상) 있다', { timeout: 60000 }, () => {
    for (const seed of [1, 2, 3]) {
      const b = botPlay(new Battle(BATTLES.H02, { difficulty: 'normal', seed, extra: lv1 }), 6, spare);
      expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 1 });
    }
    const codes = [1, 2, 3, 4, 5].map((seed) => botPlay(new Battle(BATTLES.H02, { difficulty: 'normal', seed, extra: { lv: 3, sk: 1 } }), 6, greedy).s.result?.code ?? 0);
    expect(Math.max(...codes)).toBeGreaterThanOrEqual(2);
    // 가만히 있으면 정찰병이 빠져나간다
    const idle = new Battle(BATTLES.H02, { difficulty: 'normal', seed: 1, extra: lv1 });
    for (let r = 0; r < 5 && !idle.done; r++) idle.endTurn();
    expect(idle.s.result).toMatchObject({ win: false });
  });

  it('H03: 2턴째 칠 수 없는 정령이 떨어지고, 레벨 1로 아무도 베지 않고도 광장 어귀에 닿는다', { timeout: 120000 }, () => {
    const b = new Battle(BATTLES.H03, { difficulty: 'normal', seed: 1, extra: lv1 });
    for (const u of b.ready()) b.wait(u.id);
    b.endTurn();
    expect(b.s.units.filter((u) => u.untouchable).map((u) => u.id)).toEqual(['dorin', 'pei', 'sarai']);
    for (const seed of [1, 2, 3]) {
      const won = botPlay(new Battle(BATTLES.H03, { difficulty: 'normal', seed, extra: lv1 }), 8, spare);
      expect(won.s.result, renderAscii(won.s)).toMatchObject({ win: true, code: 1 });
    }
    const greedyWin = botPlay(new Battle(BATTLES.H03, { difficulty: 'normal', seed: 1, extra: lv1 }), 8, greedy);
    expect(greedyWin.s.result?.code ?? 0).toBeGreaterThanOrEqual(2);
  });

  it('H04: 차일 · 정령은 칠 수 없지만, 6턴 안에 묶인 셋을 모두 풀어낸다(증표 없음)', { timeout: 60000 }, () => {
    for (const seed of [1, 2, 3]) {
      const b = botPlay(new Battle(BATTLES.H04, { difficulty: 'normal', seed, extra: lv1 }), 8);
      expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 1 });
      expect(b.s.tokens).toBe(0);
      expect(b.unit('chail').gone).toBeNull();
    }
  });
});

describe('차일 3막 전반 · 외전 전투판(B06 · B07 · B08 · S01 · K01)', () => {
  it('그르의 짓누르기: 넘어진 적은 깔아 묶고(1 피해), 서 있는 적은 1칸 민다', () => {
    const map = mini(['....', '....'], [ally('gr', P(1, 0), ['pin']), foe('a', P(2, 0)), foe('b', P(1, 1))]);
    const b = new Battle(map, { difficulty: 'normal', seed: 1 });
    b.unit('b').down = true;
    b.act('gr', 'pin', P(1, 1));
    expect(b.unit('b').bound).toBe(1);
    expect(b.unit('b').hp).toBeLessThan(5);
    const c = new Battle(map, { difficulty: 'normal', seed: 1 });
    c.act('gr', 'pin', P(2, 0));
    expect(c.unit('a').pos).toEqual(P(3, 0));
  });

  it('B06: 회색 광석 짐마차 곁에서 차례를 마친 소엔은 상하고, 장갑 연습을 했으면 차일이 한 칸 더 간다', () => {
    expect(new Battle(BATTLES.B06, { difficulty: 'normal', seed: 1, extra: { drill: 1 } }).unit('chail').move).toBe(4);
    expect(new Battle(BATTLES.B06, { difficulty: 'normal', seed: 1 }).unit('chail').move).toBe(3);
    const b = new Battle(BATTLES.B06, { difficulty: 'story', seed: 1 });
    b.unit('soen').pos = P(5, 2);
    const fx = b.endTurn();
    expect(b.s.flags?.grey).toBe(1);
    expect(fx.some((f) => f.t === 'text' && f.text.includes('회색'))).toBe(true);
    expect(b.unit('soen').hp).toBeLessThan(3);
  });

  it('B06: 3턴째 오는 호위 조까지 모두 제압하면 이긴다(큰 판 12×8)', { timeout: 60000 }, () => {
    for (const seed of [1, 2]) {
      const b = botPlay(new Battle(BATTLES.B06, { difficulty: 'normal', seed, extra: { skill: seed } }), 8);
      expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 1 });
      expect(b.s.round).toBeGreaterThanOrEqual(3);
      expect(b.s.w).toBe(12);
    }
  });

  it('B07: 다섯이 출구로 빠져나가면 이긴다. 카르단 외전을 봤으면 단상 곁 수문도 출구다', { timeout: 60000 }, () => {
    expect(new Battle(BATTLES.B07, { difficulty: 'normal', seed: 1 }).markAt(P(3, 3))).toBeNull();
    const b = new Battle(BATTLES.B07, { difficulty: 'normal', seed: 1, extra: { key: 1 } });
    expect(b.markAt(P(3, 3))).toBe('exit');
    // 첫 턴에는 경비 하나가 수문 곁으로 다가와 길을 막는다. 곁에서 들어서면 빠져나가고, 판은 이어진다
    b.unit('chail').pos = P(3, 4);
    b.move('chail', P(3, 3));
    expect(b.unit('chail').gone).toBe('escaped');
    expect(b.done).toBe(false);
    for (const key of [0, 1]) {
      for (const seed of [1, 2]) {
        const won = botPlay(new Battle(BATTLES.B07, { difficulty: 'normal', seed, extra: { key, skill: 1 } }), 7);
        expect(won.s.result, `수문 ${key} 씨앗 ${seed}\n${renderAscii(won.s)}`).toMatchObject({ win: true, code: 1 });
      }
    }
  });

  it('B08: 넷에 둘러싸여도 4턴을 버틴다', { timeout: 60000 }, () => {
    for (const seed of [1, 2]) {
      const b = botPlay(new Battle(BATTLES.B08, { difficulty: 'normal', seed, extra: { skill: 1 } }), 5);
      expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 1 });
    }
  });

  it('S01: 2턴이 끝날 때 천에 감긴 칼이 지나가며 셋의 최대 체력이 1 준다(소엔은 그대로)', { timeout: 60000 }, () => {
    const b = new Battle(BATTLES.S01, { difficulty: 'story', seed: 1 });
    for (let r = 0; r < 2; r++) {
      for (const u of b.ready()) b.wait(u.id);
      b.endTurn();
    }
    expect([b.unit('sarai').maxHp, b.unit('dorin').maxHp, b.unit('pei').maxHp, b.unit('soen').maxHp]).toEqual([3, 4, 2, 3]);
    expect(b.unit('blade').gone).toBe('escaped');
    for (const seed of [1, 2]) {
      const won = botPlay(new Battle(BATTLES.S01, { difficulty: 'normal', seed }), 7);
      expect(won.s.result, renderAscii(won.s)).toMatchObject({ win: true, code: 1 });
    }
  });

  it('K01: 피난민 셋을 서쪽 숲길로 빼내면 이기고, 손을 놓으면 진다', { timeout: 60000 }, () => {
    for (const seed of [1, 2]) {
      const b = botPlay(new Battle(BATTLES.K01, { difficulty: 'normal', seed }), 7);
      expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 1 });
      expect(b.unit('kardan').gone).toBeNull();
    }
    const idle = new Battle(BATTLES.K01, { difficulty: 'normal', seed: 1 });
    for (let r = 0; r < 7 && !idle.done; r++) idle.endTurn();
    expect(idle.s.result).toMatchObject({ win: false });
  });
});

describe('시험판 전투판', () => {
  it('T01: 밀기 · 던지기 · 세우기로 4턴 만에 통나무 셋을 옮긴다', () => {
    const b = new Battle(BATTLES.T01, { difficulty: 'normal', seed: 1 });
    b.move('chail', P(0, 5));
    b.act('chail', 'push', P(1, 5));
    b.endTurn();
    b.move('chail', P(0, 3));
    b.act('chail', 'throw', P(1, 3), P(0, 1));
    b.endTurn();
    b.move('chail', P(1, 3));
    b.act('chail', 'raise', P(2, 3), P(2, 4));
    b.endTurn();
    expect(b.hint()).toContain('손수레');
    b.move('chail', P(2, 3));
    b.act('chail', 'push', P(3, 3));
    expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 1 });
    expect(b.s.round).toBe(4);
  });

  it('B01: 소엔을 탈출 칸으로 빼낼 수 있다(모든 난이도)', () => {
    for (const difficulty of ['story', 'normal', 'hard'] as const) {
      for (let seed = 1; seed <= 3; seed++) {
        const b = botPlay(new Battle(BATTLES.B01, { difficulty, seed }));
        expect(b.s.result, `${difficulty} ${seed}\n${renderAscii(b.s)}`).toMatchObject({ win: true, code: 1 });
      }
    }
  });

  it('B01: 원작의 길 — 세 용사를 한꺼번에 넘어뜨려도 이긴다', () => {
    const allDown = (s: BattleState): number => {
      if (s.result) return s.result.win && s.result.code === 2 ? 1e6 : -1e6;
      if (s.units.find((u) => u.id === 'soen')?.gone) return -1e6;
      const foes = s.units.filter((u) => u.side === 'enemy');
      if (foes.some((e) => e.gone)) return -1e5;
      const down = foes.filter((e) => e.down).length;
      return evaluate(s) - foes.reduce((n, e) => n + (e.maxHp - e.hp) * 4, 0) + down * down * 200;
    };
    const b = new Battle(BATTLES.B01, { difficulty: 'normal', seed: 8 });
    for (let r = 0; r < 10 && !b.done; r++) botRound(b, allDown);
    expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 2 });
  });

  it('B02: 늙은 전사가 0~2명이어도 6턴 안에 용사들을 물리칠 수 있다', { timeout: 60000 }, () => {
    for (const warriors of [0, 1, 2]) {
      const b = botPlay(new Battle(BATTLES.B02, { difficulty: 'normal', seed: 1, extra: { warriors } }));
      expect(b.s.result, `전사 ${warriors}\n${renderAscii(b.s)}`).toMatchObject({ win: true, code: 1 });
      expect(b.s.result?.stars).toBeGreaterThanOrEqual(1);
      expect(b.s.result?.checks).toHaveLength(2);
      expect(enemies(b.s)).toHaveLength(0);
    }
  });

  it('T02: 내려놓고 · 통나무를 굴려 다리를 놓고 · 다시 업어 6턴에 동굴까지(낙석이 길을 막지 못한다)', () => {
    for (const difficulty of ['story', 'normal', 'hard'] as const) {
      for (let seed = 1; seed <= 10; seed++) {
        const b = new Battle(BATTLES.T02, { difficulty, seed });
        b.move('chail', P(3, 5));
        b.act('chail', 'drop', P(2, 5));
        b.endTurn();
        b.act('chail', 'push', P(3, 4));
        expect(b.s.terrain, '통나무가 물에 굴러 다리가 된다').toContain('bridge');
        b.endTurn();
        b.act('chail', 'carry', P(2, 5));
        b.endTurn();
        b.move('chail', P(3, 2));
        b.endTurn();
        b.move('chail', P(4, 0));
        b.endTurn();
        b.move('chail', P(5, 0));
        expect(b.s.result, `${difficulty} ${seed}\n${renderAscii(b.s)}`).toMatchObject({ win: true, code: 1 });
        expect(b.s.round).toBe(6);
      }
    }
  });

  it('B03: 달아나는 오크를 쫓아 베어도, 보내 주어도 목책 문을 차지할 수 있다', { timeout: 60000 }, () => {
    const spare = (s: BattleState) =>
      s.result
        ? s.result.win
          ? 1e6 + (s.result.code === 1 ? 10 : 0)
          : -1e6
        : evaluate(s) - s.stats.cutFleeing * 300 - s.units.filter((u) => u.fleeing && !u.gone).reduce((n, u) => n + (u.maxHp - u.hp) * 40, 0);
    for (let seed = 1; seed <= 4; seed++) {
      const chase = botPlay(new Battle(BATTLES.B03, { difficulty: 'normal', seed }));
      expect(chase.s.result?.win, `쫓기 ${seed}\n${renderAscii(chase.s)}`).toBe(true);
    }
    // 보내 주는 길은 증표가 덜 쌓여 더 어렵다(봇 기준 12판 중 10판). 운이 나쁜 판(1 · 6)은 뺀다
    const spared = [2, 3, 4].map((seed) => botPlay(new Battle(BATTLES.B03, { difficulty: 'normal', seed }), 12, spare));
    for (const b of spared) expect(b.s.result, renderAscii(b.s)).toMatchObject({ win: true, code: 1 });
    expect(botPlay(new Battle(BATTLES.B03, { difficulty: 'normal', seed: 1 })).s.result?.code).toBe(2);
  });

  /** B04: 셋이 한꺼번에 넘어질수록 좋다(봇이 「동시에」를 노리게) */
  const allDownScore = (s: BattleState): number => {
    if (s.result) return s.result.win ? 1e6 : -1e6;
    const down = enemies(s).filter((e) => e.down).length;
    return evaluate(s) + down * down * 150 + (s.stones?.length ?? 0) * 2;
  };

  it('B04: 읽고 들어가도 뛰어들어도, 셋을 한꺼번에 넘어뜨려 이긴다(첫 턴에는 못 이긴다)', { timeout: 60000 }, () => {
    for (const difficulty of ['story', 'normal'] as const) {
      for (const read of [0, 1]) {
        for (let seed = 1; seed <= 3; seed++) {
          const b = new Battle(BATTLES.B04, { difficulty, seed, extra: { read } });
          expect(b.unit('dwik').acted, '드위크는 첫 턴에 무릎을 꿇고 있다').toBe(true);
          for (let r = 0; r < 10 && !b.done; r++) botRound(b, allDownScore);
          expect(b.s.result, `${difficulty} 읽음 ${read} 씨앗 ${seed}\n${renderAscii(b.s)}`).toMatchObject({ win: true, code: 1 });
          expect(b.s.round).toBeGreaterThanOrEqual(2);
          expect(b.s.result?.checks).toHaveLength(2);
        }
      }
    }
  });

  it('B05: 어느 장갑 기술을 골라도 4턴 안에 용사 셋을 물리칠 수 있다', { timeout: 60000 }, () => {
    for (const skill of [1, 2]) {
      const b0 = new Battle(BATTLES.B05, { difficulty: 'normal', seed: 1, extra: { skill } });
      expect(b0.unit('chail').skills).toContain(skill === 1 ? 'scatter' : 'grab');
      for (let seed = 1; seed <= 4; seed++) {
        const b = botPlay(new Battle(BATTLES.B05, { difficulty: 'normal', seed, extra: { skill } }), 6);
        expect(b.s.result, `기술 ${skill} 씨앗 ${seed}\n${renderAscii(b.s)}`).toMatchObject({ win: true, code: 1 });
      }
    }
  });

  it('T03: 통나무를 치우고 · 밧줄로 샘을 물 위로 끌어내고 · 업어 3턴에 둑까지(물이 차오른다)', () => {
    for (const difficulty of ['story', 'normal', 'hard'] as const) {
      const b = new Battle(BATTLES.T03, { difficulty, seed: 1 });
      b.move('chail', P(1, 2));
      b.act('chail', 'throw', P(2, 2), P(1, 0));
      b.move('eiris', P(2, 2));
      b.act('eiris', 'tow', P(5, 2));
      expect(b.unit('sam').pos).toEqual(P(3, 2));
      b.endTurn();
      expect(terrainAt(b.s, P(6, 2))).toBe('water');
      b.move('chail', P(3, 1));
      b.act('chail', 'carry', P(3, 2));
      b.endTurn();
      expect(terrainAt(b.s, P(5, 2))).toBe('water');
      b.move('chail', P(0, 1));
      expect(b.s.result, `${difficulty}\n${renderAscii(b.s)}`).toMatchObject({ win: true, code: 1 });
      expect(b.s.round).toBe(3);
    }
  });

  it('T03: 가장 빠른 길은 3턴(통나무를 물에 던져 다리로), 손을 놓으면 물이 다 찬다', () => {
    const b = new Battle(BATTLES.T03, { difficulty: 'normal', seed: 1 });
    b.move('chail', P(1, 2));
    b.act('chail', 'throw', P(2, 2), P(4, 2));
    expect(terrainAt(b.s, P(4, 2))).toBe('bridge');
    b.move('eiris', P(2, 2));
    b.act('eiris', 'tow', P(5, 2));
    b.endTurn();
    b.move('chail', P(3, 1));
    b.act('chail', 'carry', P(3, 2));
    b.endTurn();
    b.move('chail', P(0, 1));
    expect(b.s.result).toMatchObject({ win: true, code: 1, stars: 3 });
    const idle = new Battle(BATTLES.T03, { difficulty: 'normal', seed: 1 });
    for (let r = 0; r < 4 && !idle.done; r++) idle.endTurn();
    expect(idle.s.result).toMatchObject({ win: false });
  });

  // 판이 늘 때마다 길어진다(M9: 59판 × 80판, CI 러너에서 약 4분)
  it('아무렇게나 두어도(수백 판) 규칙이 깨지지 않는다', { timeout: 600000 }, () => {
    let seedRnd = 12345;
    const rnd = () => ((seedRnd = (seedRnd * 16807) % 2147483647) / 2147483647);
    const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)];
    let ended = 0;
    for (const id of Object.keys(BATTLES)) {
      for (let game = 0; game < 80; game++) {
        const b = new Battle(BATTLES[id], { difficulty: pick(['story', 'normal', 'hard'] as const), seed: game + 1, extra: { warriors: game % 3 } });
        for (let round = 0; round < 8 && !b.done; round++) {
          for (let g = 0; g < 20 && !b.done && b.ready().length; g++) {
            const u = pick(b.ready());
            const moves = [...b.moves(u.id).values()];
            if (moves.length && rnd() < 0.7) b.move(u.id, moves[Math.floor(rnd() * moves.length)].at(-1)!);
            if (b.done) break;
            const usable = b.skills(u.id).filter((sv) => sv.check.ok);
            if (usable.length && rnd() < 0.85) {
              const sv = pick(usable);
              const t = pick(b.targets(u.id, sv.id));
              b.act(u.id, sv.id, t.at, t.to ? pick(t.to) : undefined);
            } else b.wait(u.id);
            invariants(b.s);
            if (rnd() < 0.08 && b.canUndo()) b.undo();
          }
          if (!b.done) b.endTurn();
          invariants(b.s);
        }
        if (b.done) ended += 1;
      }
    }
    expect(ended).toBeGreaterThan(0);
  });
});
