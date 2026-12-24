import { dist, enemies, floorDistance, getUnit, idx, inBounds, isOpen, markAt, onBoard, propAt, reach, roll, same, terrainAt } from './board';
import { spawnUnit, type MapDef, type UnitSpec } from './battle';
import { registerCommander } from './enemy';
import { damage, goAway, LUCK, type Ctx } from './rules';
import type { BattleResult, BattleState, Intent, Pos, SkillId, Unit } from './types';
import { hasSkill, heroBattle } from '../game/hero';
import { maouState } from './maou';
import { kitOf, maouStart, realmEffects } from '../story/council';
import { josa } from '../ui/josa';

/**
 * 시험판 전투판(설계서 11.5). 칸 글자는 battle.ts 의 LEGEND:
 *  . 흙 · , 풀 · : 돌바닥 · # 벽 · ~ 물 · o 구덩이 · T 할당 자리 · E 탈출 칸 · r 지붕 아래 · n 천막 곁
 *  L 통나무 · C 손수레 · P 나무판 · W 바퀴 · F 장작 · B 통 · R 바위 · D 잔해 · H 덤불 · N 무너진 천막
 *  K 광석 짐마차 · M 군중 · A 단상(3막 전반) · O 소환진(마왕 루트)
 */

const chail = (pos: Pos, skills: SkillId[]): UnitSpec => ({
  id: 'chail',
  name: '차일',
  side: 'ally',
  token: 'chail',
  color: '#e0b26a',
  pos,
  hp: 5,
  move: 3,
  skills,
  vip: true,
});

const foe = (spec: Omit<UnitSpec, 'side'>): UnitSpec => ({ ...spec, side: 'enemy' });

const count = (s: BattleState, pred: (p: Pos) => boolean): number => {
  let n = 0;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (pred({ x, y })) n += 1;
  return n;
};

/** T01: 통나무가 몇 개 할당 자리에 있나 */
const logsPlaced = (s: BattleState): number => count(s, (p) => markAt(s, p) === 'target' && propAt(s, p)?.kind === 'log');

/** T01 「손에 익다」(2장): 저장고 뒤, 통나무 셋을 할당 자리로. 적 없음. 밀기 · 던지기 · 세우기를 하나씩 익힌다. */
const T01: MapDef = {
  id: 'T01',
  name: '할당 자리',
  kind: 'tutorial',
  place: '2장 · 저장고 뒤',
  backdrop: 'bg.village_ditch',
  bgm: 'village',
  objective: '통나무 셋을 할당 자리(금빛 테두리)에 옮긴다',
  rows: [
    '......', //
    'T.....',
    '~~~~~~',
    '.LCL.T',
    '......',
    '.L.TR.',
  ],
  units: () => [chail({ x: 2, y: 4 }, ['push', 'throw', 'raise'])],
  par: 4,
  results: { 1: '할당 끝' },
  hints: [
    {
      text: '차일을 탭하면 갈 수 있는 칸이 파랗게 보인다. 아래 통나무의 왼쪽 칸으로 가서 「밀기」 — 통나무는 막힐 때까지 굴러간다.',
      done: (s) => logsPlaced(s) >= 1,
    },
    {
      text: '도랑 너머 할당 자리에는 굴려 보낼 수 없다. 통나무 곁에 서서 「던지기」 — 통나무를 고르고, 2~3칸 앞 떨어질 곳을 고른다.',
      done: (s) => logsPlaced(s) >= 2,
    },
    {
      text: '손수레가 미는 자리를 막고 있다. 「세우기」로 손수레를 옆으로 옮겨 세운 뒤, 그 자리에서 마지막 통나무를 민다.',
      done: (s) => logsPlaced(s) >= 3,
    },
  ],
  progress: (s) => `할당 자리 ${logsPlaced(s)} / 3`,
  challenges: [
    { text: '4턴 안에', ok: (s) => s.round <= 4 },
    { text: '되돌리기 없이', ok: (s) => s.stats.undos === 0 },
  ],
  check: (s, when) => {
    if (logsPlaced(s) >= 3) {
      const under = s.round <= 4;
      return {
        win: true,
        code: 1,
        title: '할당 끝',
        text: `${s.round}턴 만에 통나무 셋을 옮겼다.${under ? ' 장갑이 손에 익었다.' : ''}`,
      };
    }
    void when;
    return null;
  },
};

/** B01 「곡괭이와 밧줄」(4장): 마을 골목. 차일 혼자 세 용사에게서 소엔을 빼낸다. */
const B01: MapDef = {
  id: 'B01',
  name: '곡괭이와 밧줄',
  kind: 'puzzle',
  place: '4장 · 무너진 골목',
  backdrop: 'bg.village_ditch',
  bgm: 'tension',
  objective: '소엔을 탈출 칸으로 빼낸다 — 또는 세 용사를 한꺼번에 넘어뜨린다',
  rows: [
    '######', //
    '#...r#',
    '#.....',
    'F...C.',
    'r.....',
    '###EE#',
  ],
  units: () => [
    chail({ x: 5, y: 3 }, ['lasso', 'trip', 'push', 'throw', 'raise', 'carry', 'drop']),
    {
      id: 'soen',
      name: '소엔',
      side: 'ally',
      token: 'soen',
      color: '#8ec8ea',
      pos: { x: 1, y: 1 },
      hp: 3,
      move: 2,
      skills: ['wind'],
      carryable: true,
      vip: true,
    },
    foe({ id: 'trident', name: '세 갈래 창', token: 'hero_trident', color: '#c9a37a', pos: { x: 1, y: 2 }, hp: 5, move: 3, skills: [], ai: { shape: 'lunge', dmg: 2, targets: ['soen'] } }),
    foe({ id: 'lion', name: '사자 문장', token: 'hero_lion', color: '#d9b45b', pos: { x: 2, y: 1 }, hp: 6, move: 3, skills: [], ai: { shape: 'sweep', dmg: 2, targets: ['chail'] } }),
    foe({ id: 'flame', name: '불꽃 문장', token: 'hero_flame', color: '#e08a5a', pos: { x: 3, y: 2 }, hp: 5, move: 3, skills: [], ai: { shape: 'line', dmg: 2, targets: ['chail'] } }),
  ],
  par: 4,
  results: { 1: '소엔을 빼냄', 2: '세 용사를 한꺼번에 묶음' },
  events: { kinds: ['collapse'], chance: 0.35 },
  items: { chance: 0.4, pool: ['shovel', 'crowbar', 'rope'] },
  progress: (s) => {
    const down = enemies(s).filter((e) => e.down).length;
    return `넘어진 용사 ${down} / ${enemies(s).length}`;
  },
  challenges: [
    { text: '4턴 안에', ok: (s) => s.round <= 4 },
    { text: '세 용사를 한꺼번에 넘어뜨리기', ok: (s) => s.result?.code === 2 },
  ],
  check: (s, when) => {
    const soen = getUnit(s, 'soen');
    const carrier = soen.carriedBy ? getUnit(s, soen.carriedBy) : null;
    const at = carrier ? carrier.pos : soen.pos;
    if (!soen.gone && markAt(s, at) === 'exit') {
      soen.gone = 'escaped';
      if (carrier) carrier.carrying = null;
      soen.carriedBy = null;
      return { win: true, code: 1, title: '소엔을 빼냈다', text: '골목 끝으로 소엔이 빠져나갔다. 용사들이 욕설을 뱉으며 뒤를 돌아봤다.' };
    }
    if (when === 'playerEnd') {
      const foes = s.units.filter((u) => u.side === 'enemy');
      if (foes.every((e) => !e.gone && e.down)) {
        return {
          win: true,
          code: 2,
          title: '세 용사가 땅에 묶였다',
          text: '세 명이 한꺼번에 쓰러진 그 짧은 틈에, 소엔의 뿌리가 솟아 팔다리를 휘감았다.',
        };
      }
    }
    return null;
  },
};

/** B02 「물러나는 자들」(5장): 광장. 정령 셋과 늙은 전사들, 그리고 차일. 6턴 안에 용사 넷의 버팀을 꺾는다. */
const B02: MapDef = {
  id: 'B02',
  name: '물러나는 자들',
  kind: 'breakthrough',
  place: '5장 · 마을 광장',
  backdrop: 'bg.village_square',
  bgm: 'battle',
  objective: '6턴 안에 용사 넷의 버팀을 모두 꺾어 물러나게 한다',
  rows: [
    'nN....Nn', //
    '........',
    '........',
    '.W..o.B.',
    '........',
    '........',
    '........',
    '#..C...#',
  ],
  units: (extra) => {
    const warriors = Math.max(0, Math.min(2, extra.warriors ?? 1));
    const list: UnitSpec[] = [
      chail({ x: 3, y: 6 }, ['push', 'throw', 'raise', 'shout', 'ult']),
      { id: 'sarai', name: '사라이', side: 'ally', token: 'sarai', color: '#b9dcd2', pos: { x: 2, y: 4 }, hp: 4, move: 3, skills: ['whip', 'bind', 'heal'] },
      { id: 'dorin', name: '도린', side: 'ally', token: 'dorin', color: '#b99566', pos: { x: 5, y: 5 }, hp: 5, move: 2, skills: ['roots', 'thicket'] },
      { id: 'pei', name: '페이', side: 'ally', token: 'pei', color: '#8c93d8', pos: { x: 6, y: 5 }, hp: 3, move: 4, skills: ['pull', 'birds'] },
    ];
    const spots = [
      { x: 1, y: 6 },
      { x: 6, y: 6 },
    ];
    for (let i = 0; i < warriors; i++) {
      list.push({ id: `warrior${i + 1}`, name: '늙은 전사', side: 'ally', token: 'elder_war', color: '#c48b6a', pos: spots[i], hp: 3, move: 2, skills: ['spear', 'bash'] });
    }
    list.push(
      foe({ id: 'mane', name: '갈기 문장', token: 'hero_mane', color: '#d9b45b', pos: { x: 2, y: 1 }, hp: 8, move: 3, skills: [], maxMorale: 8, ai: { shape: 'sweep', dmg: 2, targets: ['sarai'] } }),
      foe({ id: 'hawk', name: '매 문장', token: 'hero_hawk', color: '#9fb6c9', pos: { x: 5, y: 0 }, hp: 6, move: 3, skills: [], maxMorale: 6, ai: { shape: 'line', dmg: 1 } }),
      foe({ id: 'wolf', name: '늑대 문장', token: 'hero_wolf', color: '#a7a39b', pos: { x: 6, y: 2 }, hp: 6, move: 4, skills: [], maxMorale: 6, ai: { shape: 'lunge', dmg: 2 } }),
      foe({ id: 'bull', name: '황소 문장', token: 'hero_bull', color: '#b5714f', pos: { x: 4, y: 1 }, hp: 9, move: 2, skills: [], maxMorale: 8, ai: { shape: 'melee', dmg: 3, targets: ['chail'] } }),
    );
    return list;
  },
  maxRounds: 6,
  results: { 1: '용사들이 물러남' },
  events: { kinds: ['fire'], chance: 0.4 },
  items: { chance: 0.35, pool: ['pickaxe', 'rope', 'shovel', 'crowbar'] },
  progress: (s) => {
    const left = enemies(s);
    const morale = left.reduce((n, e) => n + (e.morale ?? 0), 0);
    return `남은 용사 ${left.length} · 버팀 합계 ${morale} · ${Math.max(0, 6 - s.round + 1)}턴 남음`;
  },
  challenges: [
    { text: '4턴 안에', ok: (s) => s.round <= 4 },
    { text: '아군 피해 4 이하', ok: (s) => s.stats.allyDamage <= 4 },
  ],
  check: (s, when) => {
    if (!enemies(s).length) {
      return { win: true, code: 1, title: '용사들이 물러났다', text: '쓰러졌던 자들이 몸을 일으켜 무너진 목책 쪽으로 물러났다.' };
    }
    const spirits = ['sarai', 'dorin', 'pei'].map((id) => getUnit(s, id));
    if (spirits.every((u) => u.gone)) return { win: false, code: 0, title: '정령들이 모두 쓰러졌다', text: '처음부터 다시 해 보자.' };
    if (when === 'roundEnd' && s.round >= 6) {
      return { win: false, code: 0, title: '광장을 지키지 못했다', text: '6턴 안에 용사들을 물리치지 못했다. 처음부터 다시 해 보자.' };
    }
    return null;
  },
};

/** T02 「낫지 않는 것」(8장): 도린을 업고 동굴까지. 업은 채로는 손을 못 쓴다 — 내려놓고, 길을 열고, 다시 업는다. */
const T02: MapDef = {
  id: 'T02',
  name: '동굴까지',
  kind: 'puzzle',
  place: '8장 · 닷새째 숲길',
  backdrop: 'bg.forest_camp',
  bgm: 'sad',
  objective: '도린을 동굴(탈출 칸)까지 옮긴다. 업은 채로는 손을 쓸 수 없다',
  rows: [
    '###..EE', //
    '#r....r',
    '~~~~~~~',
    '.....r.',
    'RRRLRRR',
    '.......',
    '......#',
  ],
  units: () => [
    chail({ x: 2, y: 6 }, ['carry', 'drop', 'push', 'throw', 'raise']),
    {
      id: 'dorin',
      name: '도린',
      side: 'ally',
      token: 'dorin',
      color: '#b99566',
      pos: { x: 2, y: 6 },
      hp: 3,
      move: 0,
      skills: [],
      carryable: true,
      vip: true,
      carriedBy: 'chail',
    },
  ],
  maxRounds: 8,
  par: 6,
  results: { 1: '동굴에 닿았다' },
  events: { kinds: ['collapse'], chance: 0.3, words: { next: '비탈에서 돌이 굴러떨어진다', warn: '돌이 흔들린다', hit: '낙석!' } },
  hints: [
    {
      text: '업은 채로는 손을 쓸 수 없다. 먼저 「내려놓기」로 도린을 곁에 눕히고, 바위 줄 사이의 통나무를 치우자.',
      done: (s) => s.terrain.includes('bridge') || propAt(s, { x: 3, y: 4 })?.kind !== 'log',
    },
    {
      text: '길이 열렸다. 도린 곁으로 가서 「업기」 — 그리고 동굴까지.',
      done: (s) => !!getUnit(s, 'dorin').carriedBy || markAt(s, getUnit(s, 'dorin').pos) === 'exit',
    },
  ],
  progress: (s) => `도린이 버틸 시간 ${Math.max(0, 8 - s.round + 1)}턴`,
  challenges: [
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
    { text: '낙석에 맞지 않고', ok: (s) => s.stats.allyDamage === 0 },
  ],
  check: (s, when) => {
    const dorin = getUnit(s, 'dorin');
    const carrier = dorin.carriedBy ? getUnit(s, dorin.carriedBy) : null;
    const at = carrier ? carrier.pos : dorin.pos;
    if (!dorin.gone && markAt(s, at) === 'exit') {
      return { win: true, code: 1, title: '동굴에 닿았다', text: '차일은 도린을 등에 업은 채 동굴 안으로 들어섰다. 등 너머로 가는 떨림이 전해졌다.' };
    }
    if (when === 'roundEnd' && s.round >= 8) {
      return { win: false, code: 0, title: '해가 저물었다', text: '도린이 더 버티지 못한다. 처음부터 다시 해 보자.' };
    }
    return null;
  },
};

/** B03 의 오크들. 첫 일격(2)에는 버팀이 꺾여 달아나고, 두 번째에 쓰러진다 — 증표가 쌓이면 첫 일격에 쓰러진다 */
const orc = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '오크', token: 'orc_young', color: '#8a9a5b', pos, hp: 3, move: 3, skills: [], maxMorale: 2, ai: { shape: 'melee', dmg: 1 } });
const orcSling = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '돌팔매 오크', token: 'orc_young', color: '#7f8f5a', pos, hp: 2, move: 2, skills: [], maxMorale: 2, ai: { shape: 'line', dmg: 1, targets: ['archer'] } });
const orcWarrior = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '오크 전사', token: 'orc_warrior', color: '#6f7d45', pos, hp: 7, move: 2, skills: [], maxMorale: 4, ai: { shape: 'sweep', dmg: 2, targets: ['arthur'] } });

/** B03 「첫 증표」(아서 외전, 게임 오리지널): 오크 마을 외곽. 물결을 헤치고 목책 문을 차지한다. */
const B03: MapDef = {
  id: 'B03',
  name: '첫 증표',
  kind: 'breakthrough',
  place: '아서 외전 · 오크 숲 마을 외곽',
  backdrop: 'bg.orc_forest',
  bgm: 'battle',
  objective: '증원이 다 온 뒤(5턴부터) 아서가 목책 문(금빛 칸)에 들어선다. 곁 2칸에 버티는 오크가 없어야 한다',
  rows: [
    '##.TT.##', //
    '#..,,..#',
    '.H.,,.H.',
    '..R..R..',
    ',......,',
    '...,,...',
    '..L..L..',
    '........',
  ],
  units: () => [
    { id: 'arthur', name: '아서', side: 'ally', token: 'arthur', color: '#a9b7c9', pos: { x: 3, y: 6 }, hp: 6, move: 3, skills: ['slash', 'bash', 'mark'], vip: true },
    { id: 'captain', name: '우두머리', side: 'ally', token: 'hero_captain', color: '#c9a37a', pos: { x: 2, y: 7 }, hp: 5, move: 3, skills: ['spear', 'bash'] },
    { id: 'archer', name: '궁수', side: 'ally', token: 'archer', color: '#9fb07a', pos: { x: 5, y: 7 }, hp: 3, move: 3, skills: ['shoot'] },
    orc('orc1', { x: 1, y: 3 }),
    orc('orc2', { x: 3, y: 2 }),
    orcSling('sling1', { x: 4, y: 1 }),
    orc('orc4', { x: 6, y: 3 }),
    orcWarrior('chief', { x: 3, y: 1 }),
  ],
  waves: [
    { round: 3, units: [orc('orc5', { x: 0, y: 4 }), orc('orc6', { x: 0, y: 5 }), orcSling('sling2', { x: 0, y: 6 }), orc('orc7', { x: 0, y: 7 })] },
    { round: 5, units: [orc('orc8', { x: 7, y: 4 }), orcWarrior('chief2', { x: 7, y: 5 }), orc('orc9', { x: 7, y: 6 }), orcSling('sling3', { x: 7, y: 7 })] },
  ],
  flee: true,
  lethal: true,
  maxRounds: 9,
  results: { 1: '목책 문을 차지함(달아나는 오크를 보내 줌)', 2: '목책 문을 차지함(달아나는 오크를 쫓아 벰)' },
  hints: [
    {
      text: '「일격」으로 쓰러뜨리면 전공 증표가 쌓인다. 「방패 밀치기」로 바위·통나무에 부딪히게 하면 버팀이 꺾여 달아난다.',
      done: (s) => s.tokens > 0 || s.units.some((u) => u.fleeing),
    },
    {
      text: '달아나는 오크(초록 테두리 · ↗)는 공격하지 않는다. 쫓아가 벨지, 판 밖으로 보내 줄지는 아서가 정한다.',
      done: (s) => s.stats.spared + s.stats.cutFleeing > 0,
    },
    {
      text: '증원이 다 오면(5턴부터), 아서가 목책 문(금빛 칸)에 들어선다. 곁 2칸 안에 버티는 오크가 없어야 한다.',
      done: () => false,
    },
  ],
  progress: (s) => `보내 줌 ${s.stats.spared} · 쫓아 벰 ${s.stats.cutFleeing}${s.wavesLeft.length ? ` · 남은 증원 ${s.wavesLeft.length}번` : ''}`,
  challenges: [
    { text: '7턴 안에', ok: (s) => s.round <= 7 },
    { text: '아군 피해 4 이하', ok: (s) => s.stats.allyDamage <= 4 },
  ],
  check: (s, when) => {
    const arthur = getUnit(s, 'arthur');
    if (when !== 'roundEnd' && !s.wavesLeft.length && !arthur.gone && markAt(s, arthur.pos) === 'target') {
      const held = !enemies(s).some((e) => !e.fleeing && Math.abs(e.pos.x - arthur.pos.x) + Math.abs(e.pos.y - arthur.pos.y) <= 2);
      if (held) {
        const chased = s.stats.cutFleeing > 0 && s.stats.cutFleeing >= s.stats.spared;
        return {
          win: true,
          code: chased ? 2 : 1,
          title: '목책 문을 차지했다',
          text: chased
            ? `달아나는 등까지 벴다. 전공 증표 ${s.tokens}개. 우두머리가 휘파람을 불었다.`
            : `달아나는 오크들은 숲 안쪽으로 사라졌다. 전공 증표 ${s.tokens}개. 우두머리가 혀를 찼다.`,
        };
      }
    }
    if (when === 'roundEnd' && s.round >= 9) {
      return { win: false, code: 0, title: '해가 졌다', text: '9턴 안에 목책 문을 차지하지 못했다. 처음부터 다시 해 보자.' };
    }
    return null;
  },
};

/** 장갑 기술 고르기(재미 요소 7, 13장 끝): 1 = 돌 흩뿌리기, 2 = 허리띠 잡아채기. 대본 변수 glove_skill 이 전투로 넘어온다 */
export function gloveSkill(extra: Record<string, number>): SkillId[] {
  const k = extra.skill ?? 0;
  return k === 1 ? ['scatter'] : k === 2 ? ['grab'] : [];
}

const dwik = (pos: Pos, hp: number, more: Partial<UnitSpec> = {}): UnitSpec => ({
  id: 'dwik',
  name: '드위크',
  side: 'ally',
  token: 'dwik',
  color: '#b8643f',
  pos,
  hp,
  move: 2,
  skills: ['chop'],
  vip: true,
  ...more,
});

const soenAlly = (pos: Pos, skills: SkillId[]): UnitSpec => ({ id: 'soen', name: '소엔', side: 'ally', token: 'soen', color: '#8ec8ea', pos, hp: 3, move: 2, skills, vip: true });

/**
 * B04 「세 갈래의 틈」(13장): 버려진 채석장. 정면 · 측면 · 등 뒤로 번갈아 드는 세 용사의 합공에서 드위크를 지킨다.
 * extra.read = 12장 작은 선택(1 = 진형을 끝까지 읽음: 소엔이 도르래 곁에서 시작하지만 드위크가 더 다쳤다 · 0 = 바로 뛰어듦)
 * 셋이 한꺼번에 넘어져 있으면 드위크가 마지막 일격을 넣는다(원작 「셋 모두가 땅에 쓰러졌다」). 13장 끝에 장갑 기술을 하나 고른다.
 */
const B04: MapDef = {
  id: 'B04',
  name: '세 갈래의 틈',
  kind: 'puzzle',
  place: '13장 · 버려진 채석장',
  backdrop: 'bg.quarry',
  bgm: 'battle',
  objective: '세 용사를 한꺼번에 넘어뜨린다 — 드위크가 쓰러지면 진다',
  rows: [
    '#::::#:', //
    'Uhhhhh#',
    ':::::::',
    ':::::::',
    ':::::::',
    '##:::B:',
  ],
  units: (extra) => {
    const read = (extra.read ?? 0) === 1;
    return [
      chail(read ? { x: 6, y: 4 } : { x: 4, y: 4 }, ['push', 'throw', 'raise', 'scatter', 'grab']),
      soenAlly(read ? { x: 0, y: 2 } : { x: 1, y: 4 }, ['hook', 'wind', 'heal']),
      // 무릎을 꿇은 채라 첫 턴에는 움직이지도 치지도 못한다
      dwik({ x: 3, y: 3 }, read ? 4 : 5, { moved: true, acted: true }),
      foe({ id: 'crow', name: '까마귀 문장', token: 'hero_crow', color: '#4a4f63', pos: { x: 3, y: 1 }, hp: 6, move: 3, skills: [], ai: { shape: 'lunge', dmg: 1, targets: ['dwik'] } }),
      foe({ id: 'club', name: '곤봉', token: 'hero_club', color: '#8a6a4a', pos: { x: 5, y: 3 }, hp: 6, move: 2, skills: [], ai: { shape: 'sweep', dmg: 1, targets: ['dwik', 'chail'] } }),
      // 등 뒤는 마지막에: 처음에는 멀리서 돌아 들어온다(원작의 순서 정면 → 측면 → 등 뒤)
      foe({ id: 'dagger', name: '단검', token: 'hero_dagger', color: '#6b7a5a', pos: { x: 1, y: 0 }, hp: 5, move: 3, skills: [], ai: { shape: 'melee', dmg: 1, targets: ['dwik'], flank: true } }),
    ];
  },
  par: 4,
  stayDown: { story: 2 },
  // 12장에서 진형을 읽지 않고 뛰어들었으면, 첫 턴에는 셋이 어디를 칠지 보이지 않는다(누구를 노리는지만)
  hideIntents: (extra) => ((extra.read ?? 0) === 1 ? 0 : 1),
  results: { 1: '세 용사가 쓰러짐' },
  hints: [
    {
      text: '세 용사는 정면 · 옆 · 등 뒤에서 번갈아 드위크를 노린다. 셋이 한꺼번에 넘어져 있으면 드위크가 마지막 일격을 넣는다.',
      done: (s) => s.stats.knockdowns > 0,
    },
    {
      text: '소엔이 도르래 곁에서 「도르래 갈고리」 — 금빛 점선 줄의 적이 모두 넘어진다. 두 턴을 쉬니 때를 맞추자.',
      done: (s) => (getUnit(s, 'soen').cd.hook ?? 0) > 0,
    },
    {
      text: '「돌 흩뿌리기」로 길목에 돌을 깔아 두면, 그 칸에 들어선 적은 걸려 넘어진 채로 다음 턴을 맞는다.',
      done: () => false,
    },
  ],
  progress: (s) => {
    const down = enemies(s).filter((e) => e.down).length;
    return `넘어진 용사 ${down} / ${enemies(s).length}`;
  },
  challenges: [
    { text: '4턴 안에', ok: (s) => s.round <= 4 },
    { text: '드위크가 한 번도 맞지 않게', ok: (s) => getUnit(s, 'dwik').hp === getUnit(s, 'dwik').maxHp },
  ],
  check: (s, when) => {
    if (when !== 'playerEnd') return null;
    const left = enemies(s);
    if (left.every((e) => e.down)) {
      return {
        win: true,
        code: 1,
        title: '셋 모두가 땅에 쓰러졌다',
        text: '드워프가 비틀거리며 일어나, 마지막 힘을 다해 도끼를 내리쳤다. 채석장에 거친 숨소리만 남았다.',
      };
    }
    return null;
  },
};

/** B05 「혼자 남은 도끼」(만약 · 14장 우회 갈래): 밤길. 채석장에서 물러났던 용사 셋이 홀로 뒤따라오던 드위크를 덮친다. 되돌아가 셋의 버팀을 꺾는다 */
const B05: MapDef = {
  id: 'B05',
  name: '혼자 남은 도끼',
  kind: 'breakthrough',
  place: '만약 · 도렌하튼 가는 밤길',
  backdrop: 'bg.forest_camp',
  bgm: 'battle',
  objective: '4턴 안에 세 용사의 버팀을 꺾어 물러나게 한다 — 드위크가 쓰러지면 진다',
  rows: [
    ',,H,,,,', //
    ',.....,',
    ',.L..C,',
    ',......',
    ',..R...',
    ',,,,,,,',
  ],
  units: (extra) => [
    chail({ x: 1, y: 5 }, ['push', 'throw', 'raise', ...gloveSkill(extra), 'ult']),
    soenAlly({ x: 0, y: 4 }, ['wind', 'heal']),
    dwik({ x: 4, y: 1 }, 3),
    foe({ id: 'crow', name: '까마귀 문장', token: 'hero_crow', color: '#4a4f63', pos: { x: 4, y: 3 }, hp: 7, move: 3, skills: [], maxMorale: 5, ai: { shape: 'lunge', dmg: 1, targets: ['dwik'] } }),
    foe({ id: 'club', name: '곤봉', token: 'hero_club', color: '#8a6a4a', pos: { x: 6, y: 1 }, hp: 7, move: 2, skills: [], maxMorale: 5, ai: { shape: 'sweep', dmg: 1, targets: ['dwik', 'chail'] } }),
    foe({ id: 'dagger', name: '단검', token: 'hero_dagger', color: '#6b7a5a', pos: { x: 2, y: 3 }, hp: 5, move: 3, skills: [], maxMorale: 4, ai: { shape: 'melee', dmg: 1, targets: ['dwik'], flank: true } }),
  ],
  maxRounds: 4,
  results: { 1: '용사 셋이 물러남' },
  hints: [
    {
      text: '버팀(파란 막대)이 꺾이면 물러난다. 부딪히고 넘어질수록 빨리 꺾인다. 드위크가 쓰러지면 진다.',
      done: (s) => s.stats.knockdowns > 0,
    },
  ],
  progress: (s) => `남은 용사 ${enemies(s).length} · ${Math.max(0, 4 - s.round + 1)}턴 남음`,
  challenges: [
    { text: '3턴 안에', ok: (s) => s.round <= 3 },
    { text: '아군 피해 2 이하', ok: (s) => s.stats.allyDamage <= 2 },
  ],
  check: (s, when) => {
    if (!enemies(s).length) {
      return { win: true, code: 1, title: '용사들이 물러났다', text: '어둠 속으로 발소리가 멀어졌다. 드위크가 횃불을 다시 주워 들었다.' };
    }
    if (when === 'roundEnd' && s.round >= 4) {
      return { win: false, code: 0, title: '밤길을 지키지 못했다', text: '4턴 안에 세 용사를 물리치지 못했다. 처음부터 다시 해 보자.' };
    }
    return null;
  },
};

/**
 * T03 「습지의 밤」(만약 · 16장 우회 갈래): 습지에 빠진 샘. 물이 턴마다 차오른다.
 * 에이리스가 밧줄로 샘을 끌어내고(물 위로 끌 수 있다), 차일이 업어 둑(탈출 칸)까지. 적은 없다.
 */
const T03: MapDef = {
  id: 'T03',
  name: '습지의 밤',
  kind: 'puzzle',
  place: '만약 · 다리 아래 습지',
  backdrop: 'bg.forest_camp',
  bgm: 'sad',
  objective: '샘을 둑(탈출 칸)까지 데려간다. 물이 턴마다 차오른다',
  rows: [
    ',,,,~~,', //
    'E,,,~,,',
    'E,L,~,,',
    ',,,,~~,',
    ',,,,,~~',
    ',,,,,,~',
  ],
  units: () => [
    chail({ x: 1, y: 4 }, ['carry', 'drop', 'push', 'throw', 'raise']),
    { id: 'eiris', name: '에이리스', side: 'ally', token: 'eiris', color: '#c9d8a8', pos: { x: 2, y: 5 }, hp: 4, move: 3, skills: ['tow', 'roll'] },
    { id: 'sam', name: '샘', side: 'ally', token: 'sam', color: '#d8b27a', pos: { x: 5, y: 2 }, hp: 3, move: 0, skills: [], carryable: true, vip: true },
  ],
  maxRounds: 4,
  par: 3,
  flood: [
    { round: 1, tiles: [{ x: 6, y: 1 }, { x: 6, y: 2 }, { x: 6, y: 3 }] },
    { round: 2, tiles: [{ x: 5, y: 1 }, { x: 5, y: 2 }, { x: 3, y: 3 }, { x: 4, y: 5 }] },
    { round: 3, tiles: [{ x: 3, y: 0 }, { x: 2, y: 3 }, { x: 1, y: 3 }, { x: 3, y: 4 }] },
  ],
  results: { 1: '샘을 둑으로' },
  hints: [
    {
      text: '샘은 진흙에 빠져 움직이지 못한다. 에이리스의 「밧줄 던지기」는 한 줄 3칸 안의 샘을 2칸 끌어온다 — 물 위로도 끌 수 있다. 통나무가 줄을 막고 있다.',
      done: (s) => getUnit(s, 'sam').pos.x <= 3 || !!getUnit(s, 'sam').carriedBy,
    },
    {
      text: '차일이 샘 곁에서 「업기」 — 업은 채로 둑(초록 칸)에 들어서면 된다. 물은 정해진 칸으로 차오른다(파란 칸).',
      done: () => false,
    },
  ],
  progress: (s) => `물이 다 차기까지 ${Math.max(0, 4 - s.round + 1)}턴`,
  challenges: [
    { text: '3턴 안에', ok: (s) => s.round <= 3 },
    { text: '되돌리기 없이', ok: (s) => s.stats.undos === 0 },
  ],
  check: (s, when) => {
    const sam = getUnit(s, 'sam');
    const carrier = sam.carriedBy ? getUnit(s, sam.carriedBy) : null;
    const at = carrier ? carrier.pos : sam.pos;
    if (!sam.gone && markAt(s, at) === 'exit') {
      return { win: true, code: 1, title: '샘을 둑으로 끌어냈다', text: '진흙투성이가 된 호빗이 기침을 하며 웃었다. 에이리스가 활을 다시 주워 들었다.' };
    }
    if (when === 'roundEnd' && s.round >= 4) {
      return { win: false, code: 0, title: '물이 다 찼다', text: '샘을 끌어내지 못했다. 처음부터 다시 해 보자.' };
    }
    return null;
  },
};

// ───────── 용사 1막 「막내」(막별/용사1막.md 8절) ─────────
// 루카는 대본에서 넘어온 레벨(lv=h_level)과 연 스킬(sk=h_skills)로 짓는다(game/hero.ts). 동료는 레온 · 프리츠 · 오토 · 오델.
// 차일 · 정령은 원작에서 살아남는 이들이라 칠 수 없고, 차례마다 판을 흔든다(기믹, battle/enemy.ts).

const HERO_TOKENS = '전공 증표: 체력을 0으로 만든 적 하나에 하나. 넘어뜨리거나 묶거나 달아나게 하면 증표는 없다. 막사에서 정산하면 레벨이 오른다';

const luka = (pos: Pos, extra: Record<string, number>, more: SkillId[] = []): UnitSpec => {
  const h = heroBattle(extra.lv ?? 1, extra.sk ?? 0, (extra.bd ?? 0) === 1);
  return { id: 'luka', name: '루카', side: 'ally', token: 'luka', color: '#9fb8d0', pos, hp: h.hp, move: 3, skills: [...h.skills, ...more], bonus: h.bonus, vip: true };
};
const leon = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'leon', name: '레온', side: 'ally', token: 'hero_lion', color: '#d9b45b', pos, hp: 7, move: 3, skills: ['shove', 'cleave'], ...more });
const fritz = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'fritz', name: '프리츠', side: 'ally', token: 'hero_flame', color: '#e08a5a', pos, hp: 5, move: 3, skills: ['flame', 'blade'], ...more });
const otto = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'otto', name: '오토', side: 'ally', token: 'hero_trident', color: '#c9a37a', pos, hp: 6, move: 3, skills: ['polesweep', 'spear'], ...more });
const odel = (pos: Pos, skills: SkillId[] = ['heal', 'snare']): UnitSpec => ({ id: 'odel', name: '오델', side: 'ally', token: 'odel', color: '#7fbfb0', pos, hp: 4, move: 3, skills });
/** 칠 수 없는 상대(차일 · 정령) */
const untouchable = (id: string, name: string, token: string, color: string, pos: Pos, gimmick: UnitSpec['gimmick']): UnitSpec =>
  foe({ id, name, token, color, pos, hp: 1, move: 0, skills: [], untouchable: true, gimmick });

const slainCount = (s: BattleState): number => s.units.filter((u) => u.side === 'enemy' && u.gone === 'ko').length;

/** H01 「모의전」(용사 1장): 요새 마당에서 나무 검으로. 파티 전투를 익힌다(연습판이라 되돌리기는 마음껏). */
const H01: MapDef = {
  id: 'H01',
  name: '모의전',
  kind: 'tutorial',
  place: '용사 1장 · 동쪽 변경 요새 마당',
  backdrop: 'bg.fort_barracks',
  bgm: 'tension',
  objective: '나무 검 모의전. 프리츠와 오토를 같은 턴 끝에 함께 넘어뜨려 두거나, 둘 다 쓰러뜨린다',
  rows: [
    '.....', //
    '.R...',
    '.....',
    '...R.',
    '.....',
  ],
  units: (extra) => [
    luka({ x: 2, y: 4 }, extra),
    leon({ x: 1, y: 4 }),
    foe({ id: 'fritz', name: '프리츠', token: 'hero_flame', color: '#e08a5a', pos: { x: 1, y: 0 }, hp: 4, move: 2, skills: [], ai: { shape: 'melee', dmg: 1, targets: ['luka'] } }),
    foe({ id: 'otto', name: '오토', token: 'hero_trident', color: '#c9a37a', pos: { x: 3, y: 0 }, hp: 4, move: 2, skills: [], ai: { shape: 'lunge', dmg: 1 } }),
  ],
  par: 3,
  results: { 1: '모의전에서 이김' },
  hints: [
    {
      text: '루카를 탭하면 갈 칸이 파랗게 보인다. 상대 곁으로 가서 「검」 — 나무 검이라도 2 피해. 붉은 칸은 상대가 이번 턴 끝에 칠 곳이다.',
      done: (s) => s.units.some((u) => u.side === 'enemy' && u.hp < u.maxHp),
    },
    {
      text: '레온의 「방패 치기」는 곁의 상대를 밀어 넘어뜨린다. 넘어진 상대의 공격은 취소된다. 둘을 같은 턴에 넘어뜨려 두면 이긴다.',
      done: (s) => s.units.some((u) => u.side === 'enemy' && (u.down || u.gone)),
    },
  ],
  progress: (s) => `넘어지거나 쓰러진 상대 ${s.units.filter((u) => u.side === 'enemy' && (u.down || u.gone)).length} / 2`,
  challenges: [
    { text: '3턴 안에', ok: (s) => s.round <= 3 },
    { text: '루카가 한 번도 맞지 않게', ok: (s) => getUnit(s, 'luka').hp === getUnit(s, 'luka').maxHp },
  ],
  check: (s, when) => {
    const foes = s.units.filter((u) => u.side === 'enemy');
    if (foes.every((e) => e.gone) || (when === 'playerEnd' && foes.every((e) => e.gone || e.down))) {
      return { win: true, code: 1, title: '모의전에서 이겼다', text: '프리츠가 나무 검을 내던지며 웃었다. 「막내가 제법인데.」' };
    }
    if (when === 'roundEnd' && s.round >= 6) return { win: false, code: 0, title: '해가 졌다', text: '6턴 안에 끝내지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

const scout = (id: string, name: string, token: string, pos: Pos): UnitSpec =>
  foe({ id, name, token, color: '#8fa36a', pos, hp: 3, move: 1, skills: [], fleeing: true, ai: { shape: 'melee', dmg: 1 } });

/**
 * H02 「숲의 파수꾼」(용사 2장, 추격전): 마족 정찰병 둘이 마을 쪽 출구로 달아난다. 같은 턴 끝에 둘 다 멈춰 있으면 이긴다.
 * 체력을 0으로 만들면 증표(결과 2 · 3). 넘어뜨려 붙잡으면 증표가 없고 대본에서 벨지 묶어 둘지 고른다(결과 1).
 */
const H02: MapDef = {
  id: 'H02',
  name: '숲의 파수꾼',
  kind: 'puzzle',
  place: '용사 2장 · 마을로 가는 숲길',
  backdrop: 'bg.forest_camp',
  bgm: 'tension',
  objective: '정찰병 둘이 왼쪽 출구(초록 칸)로 달아난다. 같은 턴 끝에 둘 다 넘어져 있거나 쓰러져 있으면 이긴다. 하나라도 빠져나가면 진다',
  rows: [
    'E...H...', //
    '.,.,..,.',
    'E..~~.H.',
    '...~~...',
    'E...H.,.',
    '.,......',
  ],
  units: (extra) => [
    luka({ x: 7, y: 2 }, extra),
    leon({ x: 7, y: 1 }),
    otto({ x: 7, y: 4 }),
    scout('scout_a', '젊은 정찰병', 'scout_a', { x: 4, y: 1 }),
    scout('scout_b', '어린 정찰병', 'scout_b', { x: 5, y: 4 }),
  ],
  flee: true,
  lethal: true,
  maxRounds: 4,
  results: { 1: '둘 다 붙잡음', 2: '하나를 벰', 3: '둘 다 벰' },
  tokenText: HERO_TOKENS,
  hints: [
    {
      text: '정찰병은 공격하지 않고 출구로만 달린다(↗). 레온의 「방패 치기」, 오토의 「창 자루 걸기」는 넘어뜨리기만 한다 — 넘어진 정찰병은 그 자리에 머문다.',
      done: (s) => s.units.some((u) => u.side === 'enemy' && (u.down || u.gone === 'ko')),
    },
    {
      text: '둘이 같은 턴 끝에 함께 멈춰 있어야 한다. 검으로 베어 쓰러뜨려도 되지만, 그러면 대본이 그것을 기억한다.',
      done: () => false,
    },
  ],
  progress: (s) => {
    const scouts = s.units.filter((u) => u.side === 'enemy');
    return `멈춘 정찰병 ${scouts.filter((u) => u.gone === 'ko' || (!u.gone && u.down)).length} / 2 · 남은 턴 ${Math.max(0, 4 - s.round + 1)}`;
  },
  challenges: [
    { text: '3턴 안에', ok: (s) => s.round <= 3 },
    { text: '아무도 베지 않고', ok: (s) => slainCount(s) === 0 },
  ],
  check: (s, when) => {
    const scouts = s.units.filter((u) => u.side === 'enemy');
    if (scouts.some((u) => u.gone === 'escaped')) {
      return { win: false, code: 0, title: '정찰병이 빠져나갔다', text: '마을에 알려지면 임무는 끝이다. 처음부터 다시 해 보자.' };
    }
    const stopped = (u: Unit) => u.gone === 'ko' || (!u.gone && u.down);
    if (scouts.every((u) => u.gone === 'ko') || (when === 'playerEnd' && scouts.every(stopped))) {
      const slain = slainCount(s);
      return {
        win: true,
        code: 1 + slain,
        title: slain ? `정찰병 ${slain}을 베었다` : '정찰병 둘을 붙잡았다',
        text: slain === 2 ? `전공 증표 ${s.tokens}개. 숲이 다시 조용해졌다.` : slain ? '하나는 쓰러지고, 하나는 넘어진 채 숨을 몰아쉰다.' : '둘 다 넘어진 채 숨을 몰아쉰다. 이제 어떻게 할지 정해야 한다.',
      };
    }
    if (when === 'roundEnd' && s.round >= 4) return { win: false, code: 0, title: '놓쳤다', text: '4턴 안에 붙잡지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

const elder = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '늙은 전사', token: 'elder_war', color: '#c48b6a', pos, hp: 3, move: 2, skills: [], maxMorale: 3, ai: { shape: 'melee', dmg: 1 } });

/**
 * H03 「목책」(용사 3장, 돌파전): 무너진 목책에서 광장 어귀(금빛 칸)까지. 늙은 전사들이 막고, 2턴째 하늘에서 정령 넷 중 셋이 떨어진다(칠 수 없다).
 * 밤 연기에 처음 두 턴은 적이 칠 칸이 안 보인다(「값을 아는 눈」이면 보인다). 결과 = 1 + 벤 늙은 전사 수.
 */
const H03: MapDef = {
  id: 'H03',
  name: '목책',
  kind: 'breakthrough',
  place: '용사 3장 · 무너진 목책 안쪽',
  backdrop: 'bg.village_square',
  bgm: 'battle',
  objective: '두 사람이 광장 어귀(위쪽 금빛 칸)에 들어선다. 2턴째 정령이 떨어진다 — 칠 수 없고, 발을 묶는다',
  rows: [
    '#..TT..#', //
    '.D.....D',
    '..n..n..',
    'DD.D..DD',
    '........',
    '.,..D.,.',
    '........',
    '........',
  ],
  units: (extra) => [luka({ x: 3, y: 7 }, extra), leon({ x: 2, y: 7 }), otto({ x: 4, y: 7 }), fritz({ x: 5, y: 7 }), elder('elder1', { x: 2, y: 2 }), elder('elder2', { x: 5, y: 1 }), elder('elder3', { x: 6, y: 4 })],
  waves: [
    {
      round: 2,
      units: [
        untouchable('dorin', '도린', 'dorin', '#b99566', { x: 1, y: 0 }, 'dorin'),
        untouchable('pei', '페이', 'pei', '#8c93d8', { x: 6, y: 0 }, 'pei'),
        untouchable('sarai', '사라이', 'sarai', '#b9dcd2', { x: 7, y: 2 }, 'sarai'),
      ],
    },
  ],
  flee: true,
  lethal: true,
  maxRounds: 7,
  results: { 1: '광장 어귀에 닿음(아무도 베지 않음)', 2: '광장 어귀에 닿음(늙은 전사 하나를 벰)', 3: '광장 어귀에 닿음(늙은 전사 둘을 벰)', 4: '광장 어귀에 닿음(늙은 전사 셋을 벰)' },
  events: { kinds: ['fire'], chance: 0.3 },
  hideIntents: (extra) => (hasSkill(extra.sk ?? 0, 'appraise') ? 0 : 2),
  tokenText: HERO_TOKENS,
  hints: [
    {
      text: '밤 연기에 처음 두 턴은 적이 칠 칸이 보이지 않는다(「?」). 늙은 전사는 버팀이 꺾이면 달아난다 — 쫓아 벨지는 루카가 정한다.',
      done: (s) => s.round >= 3,
    },
    {
      text: '정령은 칠 수 없다. 붉은 칸에서 턴을 마치면 다음 턴에 움직이지 못한다. 그 칸을 비우고, 두 사람이 금빛 칸에 들어서자.',
      done: () => false,
    },
  ],
  progress: (s) => {
    const on = allyOnTargets(s);
    return `광장 어귀 ${on} / 2 · 벤 늙은 전사 ${slainCount(s)}${s.wavesLeft.length ? ' · 곧 하늘에서 무언가가' : ''}`;
  },
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '동료가 하나도 쓰러지지 않게', ok: (s) => !s.units.some((u) => u.side === 'ally' && u.gone === 'ko') },
  ],
  check: (s, when) => {
    if (when !== 'roundEnd' && allyOnTargets(s) >= 2) {
      const slain = Math.min(3, slainCount(s));
      return {
        win: true,
        code: 1 + slain,
        title: '광장 어귀에 닿았다',
        text: slain ? `늙은 전사 ${slain}을 베었다. 전공 증표 ${s.tokens}개.` : '늙은 전사들은 연기 속으로 물러났다. 증표는 없다.',
      };
    }
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '날이 밝아 온다', text: '7턴 안에 광장 어귀에 닿지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

function allyOnTargets(s: BattleState): number {
  return s.units.filter((u) => u.side === 'ally' && !u.gone && markAt(s, u.pos) === 'target').length;
}

/**
 * H04 「장갑 낀 꼬마」(용사 4장, 기믹 전투, 원작 4장을 반대편에서): 레온 · 프리츠 · 오토가 뿌리에 묶여 있다(곁에서 세 번 끊으면 풀림).
 * 차일과 소엔은 칠 수 없다. 차일은 수레 · 바퀴 · 밧줄로, 소엔은 두 턴마다 반쯤 끊긴 뿌리를 다시 키운다. 7턴 안에 셋을 풀면 이긴다. 증표는 나오지 않는다.
 */
const H04: MapDef = {
  id: 'H04',
  name: '장갑 낀 꼬마',
  kind: 'puzzle',
  place: '용사 4장 · 무너진 골목',
  backdrop: 'bg.village_ditch',
  bgm: 'tension',
  objective: '뿌리에 묶인 레온 · 프리츠 · 오토를 7턴 안에 모두 풀어 준다(곁에서 「뿌리 끊기」 세 번). 장갑 낀 꼬마와 정령은 칠 수 없다',
  rows: [
    '######', //
    '#....#',
    'C.....',
    '......',
    '##..##',
  ],
  units: (extra) => [
    luka({ x: 2, y: 4 }, extra, ['cut']),
    odel({ x: 3, y: 4 }, ['cut', 'heal']),
    leon({ x: 1, y: 1 }, { tied: 3, skills: ['cut', 'shove'] }),
    otto({ x: 2, y: 1 }, { tied: 3, skills: ['cut', 'polesweep'] }),
    fritz({ x: 1, y: 2 }, { tied: 3, skills: ['cut', 'flame'] }),
    untouchable('chail', '장갑 낀 꼬마', 'chail', '#e0b26a', { x: 4, y: 1 }, 'chail'),
    untouchable('soen', '정령', 'soen', '#8ec8ea', { x: 4, y: 2 }, 'soen'),
  ],
  maxRounds: 7,
  results: { 1: '셋을 풀어냈다' },
  hints: [
    {
      text: '셋은 뿌리에 묶여 움직이지 못한다. 곁에 서서 「뿌리 끊기」 — 세 번 끊으면 풀려나, 다음 턴부터 함께 움직인다(풀려난 사람도 끊을 수 있다).',
      done: (s) => s.units.some((u) => u.side === 'ally' && u.id !== 'luka' && u.id !== 'odel' && u.tied === 0),
    },
    {
      text: '꼬마는 칠 수 없다. 붉은 칸(수레 · 바퀴 · 밧줄)을 비우면 피할 수 있다. 정령은 두 턴마다 반쯤 끊긴 뿌리를 다시 키운다 — 끊기 시작했으면 그 턴에 끝내자.',
      done: () => false,
    },
  ],
  progress: (s) => {
    const tied = s.units.filter((u) => u.side === 'ally' && u.tied !== undefined);
    return `풀려난 동료 ${tied.filter((u) => !u.tied).length} / ${tied.length} · 남은 뿌리 ${tied.reduce((n, u) => n + (u.tied ?? 0), 0)} · 남은 턴 ${Math.max(0, 7 - s.round + 1)}`;
  },
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '한 번도 맞지 않고', ok: (s) => s.stats.allyDamage === 0 },
  ],
  check: (s, when) => {
    const tied = s.units.filter((u) => u.side === 'ally' && u.tied !== undefined);
    if (tied.every((u) => !u.tied)) {
      return { win: true, code: 1, title: '셋을 풀어냈다', text: '뿌리를 끊고 일어선 레온이 욕설을 뱉었다. 꼬마와 정령은 이미 광장 쪽으로 달려간 뒤였다.' };
    }
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '광장의 종이 다시 울린다', text: '7턴 안에 셋을 풀지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

// ───────── 차일 3막 전반 「강해지는 길」(막별/3막전반.md 5절) · 외전 소엔 · 카르단(6 · 7절) ─────────

const eirisAlly = (pos: Pos, skills: SkillId[]): UnitSpec => ({ id: 'eiris', name: '에이리스', side: 'ally', token: 'eiris', color: '#c9d8a8', pos, hp: 4, move: 3, skills });
const samAlly = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'sam', name: '샘', side: 'ally', token: 'sam', color: '#d8b27a', pos, hp: 3, move: 3, skills: ['trap'], ...more });
const grAlly = (pos: Pos): UnitSpec => ({ id: 'gr', name: '그르', side: 'ally', token: 'gr', color: '#7d8f5a', pos, hp: 7, move: 2, skills: ['pin'] });

/** 탈출 칸(초록) */
const isExit = (s: BattleState) => (p: Pos) => markAt(s, p) === 'exit';

/** 탈출 칸에 선 아군이 빠져나간다(업힌 사람도 함께). who 가 있으면 그 사람들만 */
function escapeOnExits(s: BattleState, c: Ctx, who?: string[]): void {
  const exit = isExit(s);
  for (const u of s.units) {
    if (u.side !== 'ally' || !onBoard(u) || !exit(u.pos)) continue;
    if (who && !who.includes(u.id)) continue;
    if (u.carrying) {
      const carried = getUnit(s, u.carrying);
      carried.carriedBy = null;
      u.carrying = null;
      goAway(c, carried, 'escaped');
    }
    goAway(c, u, 'escaped');
  }
}

/** 아군 중 쓰러진 사람(지켜야 할 사람이 아니어도) */
const fallenAlly = (s: BattleState): Unit | undefined => s.units.find((u) => u.side === 'ally' && u.gone === 'ko');

/** 제압된 적: 판에서 사라졌거나(물러남 · 빠짐) 묶여 있다. 넘어진 것만으로는 곧 일어난다 */
const subdued = (u: Unit): boolean => !!u.gone || u.bound > 0;

/** 회색 광석 짐마차 둘레 1칸(대각선 포함) */
export const nearGrey = (s: BattleState, p: Pos): boolean =>
  s.props.some((o) => o.kind === 'orecart' && Math.abs(o.pos.x - p.x) <= 1 && Math.abs(o.pos.y - p.y) <= 1);

const escort = (id: string, pos: Pos, shape: 'melee' | 'lunge' | 'sweep' = 'melee'): UnitSpec =>
  foe({ id, name: '짐마차 호위', token: 'escort', color: '#8a7a64', pos, hp: 6, move: 3, skills: [], maxMorale: 5, ai: { shape, dmg: 1 } });

/**
 * B06 「진창의 짐마차」(26장, 큰 판 첫 판): 짐마차 행렬이 지나는 숲길. 바퀴가 진창에 빠진 짐마차에 호위 셋이 몰려 있다.
 * 회색 광석 짐마차 둘레 1칸에서 차례를 마친 소엔은 체력 -1(원작 「가까이 가면 저도 다시—」). 3턴째 다른 호위 조 둘이 온다(샘의 단검이 빛난다).
 * extra.skill = 장갑 기술(13장) · extra.drill = 막간 「사흘의 준비」에서 장갑 연습을 했다(차일 이동 +1)
 */
const B06: MapDef = {
  id: 'B06',
  name: '진창의 짐마차',
  kind: 'breakthrough',
  place: '26장 · 짐마차가 지나는 숲길',
  backdrop: 'bg.cart_road',
  bgm: 'battle',
  objective: '호위를 모두 제압한다(물리치거나 · 묶어 둔다). 3턴째 다른 호위 조가 온다 — 소엔은 회색 광석 짐마차 곁에서 차례를 마치면 상한다',
  rows: [
    ',,H,,,,,,H,,', //
    ',,,,,,,,,,,,',
    ',..........,',
    '......K...K.',
    '.....~~W....',
    ',..........,',
    ',,,H,,,,,,,,',
    ',,,,,,,,,,H,',
  ],
  units: (extra) => {
    const drill = (extra.drill ?? 0) === 1;
    return [
      { ...chail({ x: 6, y: 0 }, ['push', 'throw', 'raise', ...gloveSkill(extra), 'ult']), move: drill ? 4 : 3 },
      soenAlly({ x: 1, y: 1 }, ['roots', 'heal']),
      dwik({ x: 4, y: 1 }, 6),
      eirisAlly({ x: 9, y: 1 }, ['shoot', 'roll']),
      samAlly({ x: 3, y: 0 }),
      grAlly({ x: 7, y: 1 }),
      escort('escort1', { x: 5, y: 3 }),
      escort('escort2', { x: 7, y: 3 }, 'sweep'),
      escort('escort3', { x: 6, y: 2 }),
    ];
  },
  waves: [{ round: 3, units: [escort('escort4', { x: 11, y: 4 }, 'lunge'), escort('escort5', { x: 11, y: 2 })] }],
  maxRounds: 7,
  items: { chance: 0.3, pool: ['rope', 'crowbar'] },
  results: { 1: '호위를 모두 제압함' },
  hints: [
    {
      text: '판이 화면보다 크다. 빈 곳을 끌어서 옮기고, 두 손가락으로 벌리거나 오므려 확대 · 축소한다. 말을 고르면 그쪽으로 화면이 따라간다.',
      done: (s) => s.round >= 2,
    },
    {
      text: '진창 곁의 수레바퀴를 밀면 막힐 때까지 굴러가 처음 닿는 호위를 넘어뜨린다. 그르의 「짓누르기」는 넘어진 호위를 깔아 묶는다.',
      done: (s) => s.units.some((u) => u.side === 'enemy' && u.bound > 0),
    },
    {
      text: '회색 광석 짐마차 둘레(대각선 포함 1칸)에서 차례를 마친 소엔은 체력이 1 준다. 소엔은 멀리서 「뿌리 묶기」로 돕게 하자.',
      done: () => false,
    },
  ],
  progress: (s) => {
    const foes = s.units.filter((u) => u.side === 'enemy');
    const total = foes.length + (s.wavesLeft.length ? 2 : 0);
    return `제압한 호위 ${foes.filter(subdued).length} / ${total} · ${Math.max(0, 7 - s.round + 1)}턴 남음${s.wavesLeft.length ? ' · 샘의 단검이 옅게 빛난다' : ''}`;
  },
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '소엔이 회색에 한 번도 닿지 않게', ok: (s) => !(s.flags?.grey ?? 0) },
  ],
  check: (s, when, c) => {
    if (when === 'playerEnd') {
      const soen = getUnit(s, 'soen');
      if (onBoard(soen) && nearGrey(s, soen.pos)) {
        s.flags = { ...s.flags, grey: (s.flags?.grey ?? 0) + 1 };
        c.emit({ t: 'text', at: { ...soen.pos }, text: '회색 광석 — 빛이 흐려진다', color: '#b8b8c4' });
        damage(c, soen, 1);
        if (soen.gone) return { win: false, code: 0, title: '소엔의 빛이 꺼져 간다', text: '회색 광석 곁에 너무 오래 있었다. 처음부터 다시 해 보자.' };
      }
      if (!s.wavesLeft.length && s.units.filter((u) => u.side === 'enemy').every(subdued)) {
        return {
          win: true,
          code: 1,
          title: '짧지만 빈틈없이',
          text: '마지막 호위가 진창 바닥에 깔렸다. 숲이 다시 고요해졌다. 소엔은 짐마차에서 가장 먼 자리에 서 있었다.',
        };
      }
    }
    if (when === 'roundEnd' && s.round >= 7) {
      return { win: false, code: 0, title: '행렬이 다시 움직인다', text: '7턴 안에 호위를 제압하지 못했다. 처음부터 다시 해 보자.' };
    }
    return null;
  },
};

const guard = (id: string, pos: Pos, shape: 'melee' | 'lunge' = 'melee'): UnitSpec =>
  foe({ id, name: '광장 경비', token: 'soldier', color: '#8f9aa8', pos, hp: 4, move: 2, skills: [], maxMorale: 3, ai: { shape, dmg: 1 } });

/** B07 의 판. G = 단상 곁 수문(카르단 외전을 봤으면 출구, 아니면 돌바닥) */
const B07_ROWS = [
  '###::::::###', //
  '#::MAA::M::#',
  'E:M:AA:::M:E',
  'E::G:::::::E',
  '#MM::::::MM#',
  '#:::M::M:::#',
  '#:::::::::M#',
  '#M:MM::MM::#',
  '#::::::::::#',
  '####EEEE####',
];

/**
 * B07 「광장의 그늘」(만약 · 20장 우회 갈래, 큰 판 · 빠져나가기): 인정식 광장. 군중 칸은 지나갈 수 없다(밀면 한 칸 물러선다).
 * 경비가 사방에서 모여든다. 다섯이 모두 골목 출구(초록 칸)로 빠져나가면 이긴다.
 * extra.key = 카르단 외전을 봤다: 단상 곁의 수문(남쪽 쇠살대)도 출구가 된다.
 */
const B07: MapDef = {
  id: 'B07',
  name: '광장의 그늘',
  kind: 'puzzle',
  place: '만약 · 자플랜 인정식 광장',
  backdrop: 'bg.zaflan_plaza',
  bgm: 'tension',
  objective: '다섯이 모두 출구(초록 칸)로 빠져나간다. 7턴 — 한 사람이라도 붙잡히면 진다',
  rows: (extra) => B07_ROWS.map((r) => r.replace('G', (extra.key ?? 0) === 1 ? 'E' : ':')),
  units: (extra) => [
    chail({ x: 6, y: 3 }, ['push', 'throw', 'raise', 'carry', 'drop', ...gloveSkill(extra)]),
    { ...soenAlly({ x: 5, y: 5 }, ['roots', 'heal']), carryable: true },
    dwik({ x: 6, y: 5 }, 6),
    eirisAlly({ x: 4, y: 6 }, ['shoot', 'tow']),
    samAlly({ x: 7, y: 6 }, { carryable: true }),
    guard('guard1', { x: 3, y: 2 }),
    guard('guard2', { x: 8, y: 2 }, 'lunge'),
    guard('guard3', { x: 5, y: 8 }),
    guard('guard4', { x: 6, y: 8 }),
  ],
  waves: [{ round: 2, units: [guard('guard5', { x: 1, y: 3 }), guard('guard6', { x: 10, y: 3 }, 'lunge')] }],
  maxRounds: 7,
  results: { 1: '다섯이 광장을 빠져나감' },
  hints: [
    {
      text: '다섯이 모두 초록 칸에 들어서야 한다. 군중은 지나갈 수 없지만, 차일이 밀면 한 칸 물러선다. 차일은 소엔을, 에이리스는 밧줄로 샘 · 소엔을 끌 수 있다.',
      done: (s) => s.units.some((u) => u.side === 'ally' && u.gone === 'escaped'),
    },
    {
      text: '경비가 출구 쪽으로 모여든다. 먼저 빠져나갈 길을 정하고, 길목의 경비를 밀어내자.',
      done: () => false,
    },
  ],
  progress: (s) => {
    const out = s.units.filter((u) => u.side === 'ally' && u.gone === 'escaped').length;
    return `빠져나간 사람 ${out} / 5 · ${Math.max(0, 7 - s.round + 1)}턴 남음`;
  },
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '아군 피해 3 이하', ok: (s) => s.stats.allyDamage <= 3 },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c);
    const fallen = fallenAlly(s);
    if (fallen) return { win: false, code: 0, title: `${josa(fallen.name, '이')} 붙잡혔다`, text: '경비들이 사슬을 끌고 다가왔다. 처음부터 다시 해 보자.' };
    if (s.units.filter((u) => u.side === 'ally').every((u) => u.gone === 'escaped')) {
      return { win: true, code: 1, title: '광장을 빠져나왔다', text: '골목의 그늘이 다섯을 삼켰다. 등 뒤에서 종이 울리고, 단상 위의 빛은 이미 떨어진 뒤였다.' };
    }
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '광장이 닫혔다', text: '7턴 안에 다섯이 빠져나가지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

const patrol = (id: string, pos: Pos, shape: 'melee' | 'lunge' | 'sweep'): UnitSpec =>
  foe({ id, name: '카르소 순찰병', token: 'soldier', color: '#7d6f62', pos, hp: 6, move: 3, skills: [], maxMorale: 7, ai: { shape, dmg: 1 } });

/**
 * B08 「돌아온 발소리」(만약 · 28장 우회 갈래, 버티기): 카르소 가는 산길. 아서를 돌려보낸 다섯이 순찰대 넷에 둘러싸인다.
 * 4턴을 아무도 쓰러지지 않고 버티면 이긴다(대본: 멀리서 따라오던 아서가 막아선다). 순찰병의 버팀을 다 꺾어도 이긴다.
 */
const B08: MapDef = {
  id: 'B08',
  name: '돌아온 발소리',
  kind: 'breakthrough',
  place: '만약 · 카르소 가는 산길',
  backdrop: 'bg.mountain_path',
  bgm: 'battle',
  objective: '4턴을 버틴다 — 한 사람이라도 쓰러지면 진다',
  rows: [
    '##,..,##', //
    '#,,.R,,#',
    ',,..,,,,',
    ',R.,,.R,',
    ',,,.,,,,',
    ',,,,.R,,',
    '#,,..,,#',
    '##,..,##',
  ],
  units: (extra) => [
    chail({ x: 3, y: 3 }, ['push', 'throw', 'raise', ...gloveSkill(extra), 'ult']),
    soenAlly({ x: 4, y: 3 }, ['roots', 'heal']),
    dwik({ x: 3, y: 4 }, 6),
    eirisAlly({ x: 4, y: 4 }, ['shoot', 'roll']),
    samAlly({ x: 2, y: 4 }),
    patrol('patrol1', { x: 3, y: 0 }, 'melee'),
    patrol('patrol2', { x: 6, y: 1 }, 'lunge'),
    patrol('patrol3', { x: 2, y: 7 }, 'sweep'),
    patrol('patrol4', { x: 5, y: 7 }, 'melee'),
  ],
  maxRounds: 4,
  results: { 1: '아서가 막아설 때까지 버팀' },
  hints: [
    {
      text: '이기려 하지 말고 버티자. 넘어진 순찰병은 그 턴에 치지 못한다. 쓰러질 것 같은 동료는 붉은 칸에서 빼내고, 소엔의 치유로 채운다.',
      done: (s) => s.round >= 3,
    },
  ],
  progress: (s) => `버틸 턴 ${Math.max(0, 4 - s.round + 1)} · 남은 순찰병 ${enemies(s).length}`,
  challenges: [
    { text: '아군 피해 4 이하', ok: (s) => s.stats.allyDamage <= 4 },
    { text: '순찰병 둘 이상을 물리치기', ok: (s) => s.units.filter((u) => u.side === 'enemy' && u.gone).length >= 2 },
  ],
  check: (s, when) => {
    const fallen = fallenAlly(s);
    if (fallen) return { win: false, code: 0, title: `${josa(fallen.name, '이')} 쓰러졌다`, text: '산길이 너무 좁았다. 처음부터 다시 해 보자.' };
    if (!enemies(s).length || (when === 'roundEnd' && s.round >= 4)) {
      return { win: true, code: 1, title: '버텨 냈다', text: '등 뒤에서 낯익은 쇳소리가 났다. 낡은 갑옷이 순찰대 앞을 막아섰다.' };
    }
    return null;
  },
};

/** B02 와 같은 광장(외전에서는 정령 쪽에서 본다) */
const SQUARE_ROWS = [
  'nN....Nn', //
  '........',
  '........',
  '.W..o.B.',
  '........',
  '........',
  '........',
  '#..C...#',
];

/**
 * S01 「네 개의 빛」(소엔 외전 1장, 돌파전): 5장의 광장을 정령 넷의 눈으로. 6턴 안에 용사 넷의 버팀을 꺾는다.
 * 2턴째 천에 감긴 칼(칠 수 없음)이 지나가며 사라이 · 도린 · 페이의 최대 체력이 1 준다(용사 4장의 같은 장면, 낫지 않는 상처의 시작).
 */
const S01: MapDef = {
  id: 'S01',
  name: '네 개의 빛',
  kind: 'breakthrough',
  place: '소엔 외전 · 정령 마을 광장',
  backdrop: 'bg.village_square',
  bgm: 'battle',
  objective: '6턴 안에 용사 넷의 버팀을 모두 꺾는다. 2턴째 천에 감긴 칼이 지나간다 — 칠 수 없고, 막을 수도 없다',
  rows: SQUARE_ROWS,
  units: () => [
    soenAlly({ x: 3, y: 6 }, ['wind', 'heal']),
    { id: 'sarai', name: '사라이', side: 'ally', token: 'sarai', color: '#b9dcd2', pos: { x: 2, y: 4 }, hp: 4, move: 3, skills: ['whip', 'bind', 'heal'] },
    { id: 'dorin', name: '도린', side: 'ally', token: 'dorin', color: '#b99566', pos: { x: 5, y: 5 }, hp: 5, move: 2, skills: ['roots', 'thicket'] },
    { id: 'pei', name: '페이', side: 'ally', token: 'pei', color: '#8c93d8', pos: { x: 6, y: 5 }, hp: 3, move: 4, skills: ['pull', 'birds'] },
    foe({ id: 'mane', name: '갈기 문장', token: 'hero_mane', color: '#d9b45b', pos: { x: 2, y: 1 }, hp: 7, move: 3, skills: [], maxMorale: 6, ai: { shape: 'sweep', dmg: 1, targets: ['sarai'] } }),
    foe({ id: 'hawk', name: '매 문장', token: 'hero_hawk', color: '#9fb6c9', pos: { x: 5, y: 0 }, hp: 5, move: 3, skills: [], maxMorale: 5, ai: { shape: 'line', dmg: 1 } }),
    foe({ id: 'wolf', name: '늑대 문장', token: 'hero_wolf', color: '#a7a39b', pos: { x: 6, y: 2 }, hp: 5, move: 4, skills: [], maxMorale: 5, ai: { shape: 'lunge', dmg: 1 } }),
    foe({ id: 'bull', name: '황소 문장', token: 'hero_bull', color: '#b5714f', pos: { x: 4, y: 1 }, hp: 8, move: 2, skills: [], maxMorale: 6, ai: { shape: 'melee', dmg: 2 } }),
  ],
  waves: [{ round: 2, units: [untouchable('blade', '천에 감긴 칼', 'hess', '#a8a49a', { x: 4, y: 7 }, 'blade')] }],
  maxRounds: 6,
  results: { 1: '용사들이 물러남' },
  events: { kinds: ['fire'], chance: 0.3 },
  hints: [
    {
      text: '사라이의 빛의 채찍은 공격을 흘려보내고, 도린의 뿌리와 페이의 새는 발과 눈을 묶는다. 소엔은 다친 셋을 채운다.',
      done: (s) => s.stats.knockdowns > 0,
    },
    {
      text: '천에 감긴 칼은 칠 수 없다. 2턴이 끝날 때 셋을 스치고 지나간다 — 그 뒤로 셋의 최대 체력이 1 줄어 있다.',
      done: (s) => !!s.flags?.drained,
    },
  ],
  progress: (s) => {
    const left = enemies(s).filter((e) => !e.untouchable);
    return `남은 용사 ${left.length} · 버팀 합계 ${left.reduce((n, e) => n + (e.morale ?? 0), 0)} · ${Math.max(0, 6 - s.round + 1)}턴 남음`;
  },
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '정령이 하나도 쓰러지지 않게', ok: (s) => !fallenAlly(s) },
  ],
  check: (s, when, c) => {
    if (when === 'roundEnd' && s.round === 2 && !s.flags?.drained) {
      s.flags = { ...s.flags, drained: 1 };
      for (const id of ['sarai', 'dorin', 'pei']) {
        const u = getUnit(s, id);
        if (u.gone) continue;
        u.maxHp = Math.max(1, u.maxHp - 1);
        u.hp = Math.min(u.hp, u.maxHp);
        c.emit({ t: 'text', at: { ...u.pos }, text: '잿빛 상처 — 최대 체력 -1', color: '#b8b8c4' });
      }
      const blade = s.units.find((u) => u.id === 'blade');
      if (blade && !blade.gone) goAway(c, blade, 'escaped');
    }
    if (!enemies(s).some((e) => !e.untouchable)) {
      return { win: true, code: 1, title: '용사들이 물러났다', text: '광장에 연기만 남았다. 소엔은 셋의 상처를 짚다가 손을 멈췄다. 빛이 그 자리에서 거꾸로 돌고 있었다.' };
    }
    const spirits = ['sarai', 'dorin', 'pei', 'soen'].map((id) => getUnit(s, id));
    if (spirits.filter((u) => u.gone).length >= 2) return { win: false, code: 0, title: '빛이 둘이나 꺼졌다', text: '처음부터 다시 해 보자.' };
    if (when === 'roundEnd' && s.round >= 6) {
      return { win: false, code: 0, title: '광장을 지키지 못했다', text: '6턴 안에 용사들을 물리치지 못했다. 처음부터 다시 해 보자.' };
    }
    return null;
  },
};

const REFUGEES = ['old', 'child', 'mother'];
const soldier = (id: string, pos: Pos, shape: 'melee' | 'lunge' | 'sweep' = 'melee'): UnitSpec =>
  foe({ id, name: '토벌대 병사', token: 'soldier', color: '#8f9aa8', pos, hp: 4, move: 3, skills: [], maxMorale: 3, ai: { shape, dmg: 1, targets: REFUGEES } });

/**
 * K01 「다른 마을의 방진」(카르단 외전 2장, 빼내기): 숲 너머 마족 마을. 카르단과 늙은 전사 둘이 방진을 짜고,
 * 늙은이 · 아이 · 아이 엄마가 서쪽 숲길(초록 칸)로 빠져나갈 때까지 버틴다. 병사들은 피난민을 노린다. 3턴째 베른하르트가 온다.
 */
const K01: MapDef = {
  id: 'K01',
  name: '다른 마을의 방진',
  kind: 'breakthrough',
  place: '카르단 외전 · 숲 너머 마을',
  backdrop: 'bg.border_village',
  bgm: 'battle',
  objective: '6턴 안에 피난민 셋을 서쪽 숲길(초록 칸)로 빼낸다. 병사들은 피난민을 노린다 — 피난민이나 카르단이 쓰러지면 진다',
  rows: [
    'E,,n,,,,,,', //
    'E,,...,,,,',
    'E,....D..,',
    'E,........',
    'E,....D..,',
    'E,,...,,,,',
    'E,,n,,,,,,',
  ],
  units: () => [
    { id: 'kardan', name: '카르단', side: 'ally', token: 'kardan', color: '#c0583f', pos: { x: 6, y: 3 }, hp: 7, move: 3, skills: ['cleave', 'bash'], vip: true },
    { id: 'warrior1', name: '늙은 전사', side: 'ally', token: 'elder_war', color: '#c48b6a', pos: { x: 6, y: 1 }, hp: 4, move: 2, skills: ['spear', 'bash'] },
    { id: 'warrior2', name: '늙은 전사', side: 'ally', token: 'demon_guard', color: '#a87a5c', pos: { x: 6, y: 5 }, hp: 4, move: 2, skills: ['spear', 'bash'] },
    { id: 'old', name: '늙은이', side: 'ally', token: 'refugee_old', color: '#b0a08a', pos: { x: 4, y: 2 }, hp: 2, move: 1, skills: [] },
    { id: 'child', name: '아이', side: 'ally', token: 'refugee_child', color: '#d8c08a', pos: { x: 3, y: 3 }, hp: 2, move: 2, skills: [] },
    { id: 'mother', name: '아이 엄마', side: 'ally', token: 'refugee_mother', color: '#c09a8a', pos: { x: 4, y: 4 }, hp: 3, move: 2, skills: [] },
    soldier('soldier1', { x: 9, y: 1 }),
    soldier('soldier2', { x: 9, y: 5 }, 'lunge'),
  ],
  waves: [
    { round: 2, units: [soldier('soldier3', { x: 9, y: 0 }), soldier('soldier4', { x: 9, y: 6 }, 'sweep')] },
    {
      round: 3,
      units: [
        foe({ id: 'bernhard', name: '베른하르트', token: 'bernhard', color: '#6f7f99', pos: { x: 9, y: 3 }, hp: 9, move: 3, skills: [], maxMorale: 9, ai: { shape: 'sweep', dmg: 2, targets: ['kardan'] } }),
        soldier('soldier5', { x: 9, y: 2 }),
      ],
    },
  ],
  maxRounds: 6,
  results: { 1: '피난민이 모두 빠져나감' },
  hints: [
    {
      text: '피난민은 싸우지 못하고 걷기만 한다. 서쪽 초록 칸에 들어서면 빠져나간다. 카르단과 전사들은 병사가 피난민에게 닿지 못하게 막자.',
      done: (s) => REFUGEES.some((id) => getUnit(s, id).gone === 'escaped'),
    },
    {
      text: '「방패 밀치기」로 밀어 부딪히면 넘어진다. 넘어진 병사는 그 턴에 치지 못한다.',
      done: () => false,
    },
  ],
  progress: (s) => {
    const out = REFUGEES.filter((id) => getUnit(s, id).gone === 'escaped').length;
    return `빠져나간 피난민 ${out} / 3 · ${Math.max(0, 6 - s.round + 1)}턴 남음${s.wavesLeft.length ? '' : ' · 베른하르트'}`;
  },
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '전사가 하나도 쓰러지지 않게', ok: (s) => !fallenAlly(s) },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c, REFUGEES);
    const lost = REFUGEES.map((id) => getUnit(s, id)).find((u) => u.gone === 'ko');
    if (lost) return { win: false, code: 0, title: `${josa(lost.name, '이')} 쓰러졌다`, text: '방진이 뚫렸다. 처음부터 다시 해 보자.' };
    if (REFUGEES.every((id) => getUnit(s, id).gone === 'escaped')) {
      return { win: true, code: 1, title: '마지막 사람이 숲으로 사라졌다', text: '카르단은 뒤를 돌아보지 않았다. 앞에는 쌍두 매의 깃발과, 처음 보는 기사가 서 있었다.' };
    }
    if (when === 'roundEnd' && s.round >= 6) return { win: false, code: 0, title: '숲길이 막혔다', text: '6턴 안에 피난민을 다 빼내지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

// ───────── 차일 3막 후반 「강해지는 길」(막별/3막후반.md 5절) · 외전 그르(6절) ─────────

const arthurAlly = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'arthur', name: '아서', side: 'ally', token: 'arthur', color: '#b8a888', pos, hp: 6, move: 3, skills: ['sword'], ...more });
/** 아군이 모두 빠져나갔나(who 가 있으면 그 사람들만) */
const allOut = (s: BattleState, who?: string[]): boolean => s.units.filter((u) => u.side === 'ally' && (!who || who.includes(u.id))).every((u) => u.gone === 'escaped');
/** 4방향 곁인가 */
const touching = (a: Pos, b: Pos): boolean => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
/** 둘레 8칸 안인가 */
const around = (a: Pos, b: Pos): boolean => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && !(a.x === b.x && a.y === b.y);

const watcher = (id: string, pos: Pos, shape: 'melee' | 'lunge' = 'lunge'): UnitSpec =>
  foe({ id, name: '목책 감시자', token: 'soldier', color: '#7d6f62', pos, hp: 4, move: 2, skills: [], maxMorale: 3, ai: { shape, dmg: 1, targets: ['chail'] } });

/**
 * B09 「등에 업은 사람」(만약 · 34장 우회 갈래, 빠져나가기): 밤의 정제 마을. 차일은 인부를 업은 채(손을 못 쓴다) 목책 틈으로.
 * 감시자들의 창끝은 마을 안쪽을 향해 있다 — 밖으로 나가는 자를 막는 자리. 2턴째 용사와 감독관 둘이 되돌아온다.
 */
const B09: MapDef = {
  id: 'B09',
  name: '등에 업은 사람',
  kind: 'puzzle',
  place: '만약 · 서쪽 골짜기의 정제 마을',
  backdrop: 'bg.west_valley',
  bgm: 'tension',
  objective: '넷이 모두 목책 틈(초록 칸)으로 빠져나간다. 차일은 인부를 업고 있다 — 한 사람이라도 붙잡히면 진다',
  rows: [
    '##########', //
    'E,........',
    'E,.R......',
    '#.........',
    '#......D..',
    'E,.R......',
    'E,........',
    '##########',
  ],
  units: () => [
    chail({ x: 6, y: 3 }, ['push', 'carry', 'drop']),
    { id: 'beno', name: '인부', side: 'ally', token: 'beno', color: '#b0a8a0', pos: { x: 6, y: 3 }, hp: 2, move: 1, skills: [], carryable: true, carriedBy: 'chail' },
    dwik({ x: 5, y: 4 }, 6),
    eirisAlly({ x: 6, y: 5 }, ['shoot', 'tow']),
    arthurAlly({ x: 5, y: 2 }),
    watcher('watch1', { x: 2, y: 1 }),
    watcher('watch2', { x: 2, y: 6 }),
    watcher('watch3', { x: 3, y: 3 }, 'melee'),
    watcher('watch4', { x: 3, y: 5 }, 'melee'),
  ],
  waves: [
    {
      round: 2,
      units: [
        foe({ id: 'wing', name: '매 날개 문장의 용사', token: 'wing_hero', color: '#9fb6c9', pos: { x: 9, y: 1 }, hp: 6, move: 3, skills: [], maxMorale: 4, ai: { shape: 'melee', dmg: 2, targets: ['chail'] } }),
        foe({ id: 'overseer', name: '감독관', token: 'overseer', color: '#6f6458', pos: { x: 9, y: 6 }, hp: 4, move: 2, skills: [], maxMorale: 3, ai: { shape: 'melee', dmg: 1 } }),
      ],
    },
  ],
  maxRounds: 7,
  results: { 1: '인부를 업고 목책을 빠져나감' },
  hints: [
    {
      text: '차일은 인부를 업고 있어 손을 못 쓴다(「내려놓기」로 잠깐 내려놓을 수는 있다). 드위크 · 아서 · 에이리스가 목책 틈의 감시자를 밀어내자.',
      done: (s) => s.units.some((u) => u.side === 'ally' && u.gone === 'escaped'),
    },
    {
      text: '2턴째 뒤에서 용사와 감독관이 온다. 넷이 모두 초록 칸에 들어서야 한다.',
      done: () => false,
    },
  ],
  progress: (s) => `빠져나간 사람 ${s.units.filter((u) => u.side === 'ally' && u.id !== 'beno' && u.gone === 'escaped').length} / 4 · ${Math.max(0, 7 - s.round + 1)}턴 남음`,
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '아군 피해 3 이하', ok: (s) => s.stats.allyDamage <= 3 },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c);
    const fallen = fallenAlly(s);
    if (fallen) return { win: false, code: 0, title: `${josa(fallen.name, '이')} 붙잡혔다`, text: '목책의 창끝이 안쪽으로 모여들었다. 처음부터 다시 해 보자.' };
    if (allOut(s)) return { win: true, code: 1, title: '목책을 넘었다', text: '등에 업힌 사람이 가볍게 기침했다. 목책 너머의 공기는, 처음으로 잿빛이 아니었다.' };
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '날이 밝아 온다', text: '7턴 안에 목책을 넘지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

const hunter = (id: string, pos: Pos, shape: 'melee' | 'lunge' = 'melee'): UnitSpec =>
  foe({ id, name: '현상금 사냥꾼', token: 'escort', color: '#6c6a5e', pos, hp: 5, move: 2, skills: [], maxMorale: 4, ai: { shape, dmg: 1 } });

/**
 * B10 「물길을 여는 손」(38장): 레브넨 상회 지하의 막다른 곁수로. 드위크가 좁은 목을 막고, 차일은 녹슨 수문(판 위쪽)으로.
 * 장갑으로 수문을 돌리면 금빛 점선의 물길이 쏟아져 그 줄의 사냥꾼이 쓸려 간다(죽지 않는다). 샘의 반지는 판마다 한 번.
 * extra.alarm = C4a 우회 갈래(인부를 업고 나왔다): 사냥꾼 하나 더 · extra.sluice = 막간에서 물길을 익혔다(소엔 이동 +1) · extra.bar = 쇠지레를 들고 시작
 */
const B10: MapDef = {
  id: 'B10',
  name: '물길을 여는 손',
  kind: 'breakthrough',
  place: '38장 · 벨류엔 지하의 곁수로',
  backdrop: 'bg.belluen_canal',
  bgm: 'battle',
  objective: '차일이 녹슨 수문(위쪽)을 돌리거나, 사냥꾼을 모두 물리친다. 7턴 — 한 사람이라도 쓰러지면 진다',
  rows: [
    '##########', //
    '#:::###S##',
    '#::::hhhh#',
    '#:::#hhhh#',
    '#::::hhhh#',
    '#:::#hhhh#',
    '##########',
  ],
  units: (extra) => [
    { ...chail({ x: 2, y: 3 }, ['push', 'throw', 'raise', ...gloveSkill(extra), 'sluice']), item: (extra.bar ?? 0) === 1 ? ('crowbar' as const) : null },
    { ...soenAlly({ x: 1, y: 3 }, ['wind', 'heal']), move: (extra.sluice ?? 0) === 1 ? 3 : 2 },
    dwik({ x: 3, y: 2 }, 6),
    eirisAlly({ x: 1, y: 2 }, ['shoot', 'tow']),
    samAlly({ x: 1, y: 4 }, { skills: ['trap', 'ring'] }),
    arthurAlly({ x: 3, y: 4 }),
    hunter('hunt1', { x: 6, y: 2 }),
    hunter('hunt2', { x: 6, y: 4 }, 'lunge'),
    hunter('hunt3', { x: 7, y: 3 }),
    hunter('hunt4', { x: 7, y: 5 }),
    foe({ id: 'hunt_lead', name: '사냥꾼 우두머리', token: 'hunter', color: '#57544a', pos: { x: 8, y: 3 }, hp: 8, move: 1, skills: [], maxMorale: 6, ai: { shape: 'sweep', dmg: 2, targets: ['arthur'] } }),
    ...((extra.alarm ?? 0) === 1 ? [hunter('hunt5', { x: 8, y: 5 }, 'lunge')] : []),
  ],
  maxRounds: 7,
  results: { 1: '수문을 열어 사냥꾼을 쓸어 냄', 2: '수문을 열어 사냥꾼을 쓸어 냄(샘이 반지를 꼈다)' },
  hints: [
    {
      text: '위쪽의 녹슨 수문은 장갑으로만 돌린다. 차일이 수문 바로 아래 칸에 서서 「수문 돌리기」 — 금빛 점선 물길에 선 사냥꾼이 모두 쓸려 간다.',
      done: (s) => !!s.flags?.flooded,
    },
    {
      text: '드위크는 좁은 목을 막는 데 제격이다. 샘의 「반지」는 판마다 한 번, 적 사이를 지나 3칸을 건너간다.',
      done: () => false,
    },
  ],
  progress: (s) => `남은 사냥꾼 ${enemies(s).length} · ${Math.max(0, 7 - s.round + 1)}턴 남음${s.flags?.ring ? ' · 샘이 반지를 한 번 꼈다' : ''}`,
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '반지를 쓰지 않고', ok: (s) => !s.flags?.ring },
  ],
  check: (s, when) => {
    const fallen = fallenAlly(s);
    if (fallen) return { win: false, code: 0, title: `${josa(fallen.name, '이')} 쓰러졌다`, text: '막다른 물길이었다. 처음부터 다시 해 보자.' };
    if (s.flags?.flooded || !enemies(s).length) {
      return {
        win: true,
        code: s.flags?.ring ? 2 : 1,
        title: '물길이 열렸다',
        text: '물살이 사냥꾼들을 곁수로 밖으로 쓸어 갔다. 죽은 자는 없었다. 마지막으로 돌아본 우두머리의 눈만이, 잊지 않겠다고 말하고 있었다.',
      };
    }
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '포위가 닫혔다', text: '7턴 안에 수문을 열지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

const spearman = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '창 병사', token: 'soldier', color: '#8f9aa8', pos, hp: 4, move: 2, skills: [], maxMorale: 3, ai: { shape: 'lunge', dmg: 1 } });

/**
 * B11 「잿빛 칼날」(42장): 두 돌산 사이 협곡. 젊은 용사의 칼은 사멸정 합금 — 둘레 1칸에서 차례를 마친 소엔은 상한다.
 * 차일이 「칼날 붙잡기」로 움켜쥔 그 턴에 드위크의 도끼 자루가 치면 칼이 부러진다(정면 충격에 무른 쇠). 칼이 부러지면 이긴다.
 */
const B11: MapDef = {
  id: 'B11',
  name: '잿빛 칼날',
  kind: 'breakthrough',
  place: '42장 · 두 돌산 사이 협곡',
  backdrop: 'bg.grey_canyon',
  bgm: 'battle',
  objective: '잿빛 칼을 부러뜨린다: 차일이 칼날을 붙잡은 그 턴에 드위크가 도끼 자루로 친다. 소엔은 그 칼 곁에서 차례를 마치면 상한다',
  rows: [
    '###:::###', //
    '##:::::##',
    '#::::R::#',
    '#:::::::#',
    '#:R:::::#',
    '#:::::R:#',
    '##:::::##',
    '###:::###',
  ],
  units: (extra) => [
    chail({ x: 3, y: 6 }, ['push', 'throw', 'raise', ...gloveSkill(extra), 'catch']),
    soenAlly({ x: 4, y: 7 }, ['wind', 'heal']),
    dwik({ x: 5, y: 6 }, 6),
    eirisAlly({ x: 3, y: 7 }, ['shoot', 'tow']),
    samAlly({ x: 5, y: 7 }),
    arthurAlly({ x: 4, y: 6 }),
    foe({ id: 'greyblade', name: '젊은 용사', token: 'hero_lion', color: '#d9b45b', pos: { x: 4, y: 0 }, hp: 10, move: 2, skills: [], brittle: true, ai: { shape: 'melee', dmg: 2, targets: ['arthur', 'chail'] } }),
    spearman('spear1', { x: 2, y: 2 }),
    spearman('spear2', { x: 6, y: 2 }),
    spearman('spear3', { x: 3, y: 1 }),
    spearman('spear4', { x: 5, y: 1 }),
  ],
  maxRounds: 7,
  results: { 1: '잿빛 칼을 부러뜨림' },
  hints: [
    {
      text: '잿빛 칼 둘레(대각선 포함 1칸)에서 차례를 마친 소엔은 체력이 1 준다. 소엔은 멀리서 바람으로 돕게 하자.',
      done: (s) => s.round >= 2,
    },
    {
      text: '차일이 용사 곁에서 「칼날 붙잡기」 — 그 턴에는 칠 수 없다. 같은 턴에 드위크가 「도끼 자루」로 치면 칼이 부러진다.',
      done: (s) => !!s.flags?.caught,
    },
  ],
  progress: (s) => `${s.flags?.caught === s.round ? '칼날을 붙잡았다! 드위크, 지금이다 · ' : ''}남은 병사 ${enemies(s).filter((e) => e.id !== 'greyblade').length} · ${Math.max(0, 7 - s.round + 1)}턴 남음`,
  challenges: [
    { text: '소엔이 잿빛에 한 번도 닿지 않게', ok: (s) => !(s.flags?.grey ?? 0) },
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
  ],
  check: (s, when, c) => {
    if (when === 'playerEnd') {
      const soen = getUnit(s, 'soen');
      const blade = getUnit(s, 'greyblade');
      if (onBoard(soen) && onBoard(blade) && blade.brittle && around(soen.pos, blade.pos)) {
        s.flags = { ...s.flags, grey: (s.flags?.grey ?? 0) + 1 };
        c.emit({ t: 'text', at: { ...soen.pos }, text: '잿빛 칼 — 빛이 흐려진다', color: '#b8b8c4' });
        damage(c, soen, 1);
      }
    }
    const fallen = fallenAlly(s);
    if (fallen) return { win: false, code: 0, title: `${josa(fallen.name, '이')} 쓰러졌다`, text: '협곡이 너무 좁았다. 처음부터 다시 해 보자.' };
    if (s.flags?.broken || getUnit(s, 'greyblade').gone) {
      return { win: true, code: 1, title: '칼날이 부러졌다', text: '「대장간의 분노」가 잿빛 칼의 허리를 내리쳤다. 부러진 칼날이 바위에 부딪혀 둔하게 울렸다.' };
    }
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '협곡이 막혔다', text: '7턴 안에 칼을 부러뜨리지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

/** B12 의 무너질 담 아래(붉은 테 칸) */
const B12_ROWS = [
  '##########', //
  '#::V:.:..#',
  '#:::.....#',
  '#Qrr.....#',
  '##rr..R..#',
  '#.......,#',
  '#.,....,,#',
  '###....###',
];

/**
 * B12 「혼자 온 자」(45장, 퍼즐 보스): 드워프 옛 채석장. 창의 용사 하나는 정면으로는 이길 수 없다(체력이 많고 물러서지 않는다).
 * 궤도 위 광차를 굴리면 막힐 때까지 내려가 처음 닿는 사람을 넘어뜨린다. 드위크가 맞물린 돌담(Q) 곁에 서면 핵심 돌이 드러나고,
 * 용사가 붉은 테 칸(무너질 자리)에 있을 때 차일이 그 돌을 빼면 담이 무너져 창째 묶인다. 용사는 아서를 먼저 노린다.
 */
const B12: MapDef = {
  id: 'B12',
  name: '혼자 온 자',
  kind: 'puzzle',
  place: '45장 · 드워프 옛 채석장',
  backdrop: 'bg.quarry',
  bgm: 'battle',
  objective: '창의 용사를 돌더미에 묶는다: 드위크가 돌담(왼쪽) 곁에서 핵심 돌을 짚고, 용사가 붉은 테 칸에 들어서면 차일이 그 돌을 뺀다. 8턴 — 아무도 쓰러지지 않게',
  rows: B12_ROWS,
  units: (extra) => [
    chail({ x: 4, y: 2 }, ['push', 'throw', 'raise', 'roll', ...gloveSkill(extra), 'pry']),
    soenAlly({ x: 7, y: 2 }, ['roots', 'heal']),
    dwik({ x: 5, y: 2 }, 6),
    eirisAlly({ x: 8, y: 1 }, ['shoot', 'tow']),
    samAlly({ x: 6, y: 1 }),
    arthurAlly({ x: 4, y: 3 }),
    foe({ id: 'spearhero', name: '창의 용사', token: 'spear_hero', color: '#c9c2b0', pos: { x: 4, y: 7 }, hp: 14, move: 2, skills: [], ai: { shape: 'lunge', dmg: 2, targets: ['arthur'] } }),
  ],
  maxRounds: 8,
  results: { 1: '창의 용사를 돌더미에 묶음' },
  hints: [
    {
      text: '정면으로는 이길 수 없다. 드위크를 왼쪽 돌담(Q) 바로 곁에 세우면 「왼쪽 아래서 셋째!」 — 핵심 돌이 드러난다.',
      done: (s) => !!s.flags?.seen,
    },
    {
      text: '용사는 아서를 노린다. 붉은 테 칸으로 끌어들이고, 넘어뜨리거나 발을 묶은 뒤 차일이 핵심 돌을 「돌 빼기」. 위쪽 광차를 굴리면 막힐 때까지 내려간다.',
      done: () => false,
    },
  ],
  progress: (s) => `${s.flags?.seen ? '핵심 돌을 찾았다' : '핵심 돌을 아직 모른다'} · ${Math.max(0, 8 - s.round + 1)}턴 남음`,
  challenges: [
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
    { text: '아군 피해 4 이하', ok: (s) => s.stats.allyDamage <= 4 },
  ],
  check: (s, when, c) => {
    const key = s.props.find((o) => o.kind === 'keystone');
    const dw = getUnit(s, 'dwik');
    if (key && !s.flags?.seen && onBoard(dw) && touching(dw.pos, key.pos)) {
      s.flags = { ...s.flags, seen: 1 };
      c.emit({ t: 'text', at: { ...key.pos }, text: '「왼쪽 아래서 셋째! 모서리가 튀어나온 놈!」', color: '#e0c080' });
    }
    const fallen = fallenAlly(s);
    if (fallen) return { win: false, code: 0, title: `${josa(fallen.name, '이')} 쓰러졌다`, text: '창은 간격을 지켰고, 그 간격 안에선 아무도 손을 뻗지 못했다. 처음부터 다시 해 보자.' };
    const hero = getUnit(s, 'spearhero');
    if (hero.bound > 0 || hero.gone) {
      return { win: true, code: 1, title: '창이 돌에 물렸다', text: '「칼 한 번 안 대고, 창 하나를 이렇게 봉하다니.」 용사는 놓지도 쥐지도 못하는 창을 붙든 채 무릎을 꿇었다.' };
    }
    if (when === 'roundEnd' && s.round >= 8) return { win: false, code: 0, title: '채석장이 버티지 못했다', text: '8턴 안에 창을 봉하지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

/** B13 · B13w 의 판: 서쪽 목책 문(초록 칸) · 동쪽 포로 우리 · 문 양옆의 짐 더미(Z) */
const B13_ROWS = [
  '############', //
  '#,,........#',
  '#..Z.......#',
  'E.....n...:#',
  'E.........:#',
  'E.........:#',
  'E.....n...:#',
  '#..Z.......#',
  '#,,........#',
  '############',
];
const CARTS = ['cart1', 'cart2'];
const WALKERS = ['walk1', 'walk2', 'walk3', 'walk4'];
const rescueCart = (id: string, pos: Pos): UnitSpec => ({ id, name: '짐수레', side: 'ally', token: 'cart', color: '#8a7a64', pos, hp: 6, move: 2, skills: [], vip: true });
const camp = (id: string, pos: Pos, shape: 'melee' | 'lunge' = 'melee'): UnitSpec =>
  foe({ id, name: '병영 병사', token: 'soldier', color: '#8f9aa8', pos, hp: 4, move: 3, skills: [], maxMorale: 3, ai: { shape, dmg: 1, targets: CARTS } });

/**
 * B13 「짐칸에 실은 것」(48장, 큰 판): 자정의 자플랜 뒤란. 열둘을 실은 수레 둘을 서쪽 목책 문 밖으로.
 * 2턴째 장교가 아서를 알아보고 병사들이 모여든다(수레를 노린다). 문 옆 짐 더미를 차일이 밀면 미는 쪽으로 세 칸이 무너져 길을 막는다.
 * extra.porter = 46장 MG05(0 = 안쪽 우리에 붙지 못함: 처음 2턴 적의 예고가 가려짐) · extra.walk = C4b 우회 갈래(B13w)
 */
function rescueMap(walk: boolean): MapDef {
  return {
    id: walk ? 'B13w' : 'B13',
    name: walk ? '짐칸과 스물' : '짐칸에 실은 것',
    kind: 'breakthrough',
    place: walk ? '만약 · 자플랜 뒤란의 병영' : '48장 · 자플랜 뒤란의 병영',
    backdrop: 'bg.rear_camp',
    bgm: 'battle',
    objective: walk
      ? '수레 둘과 여섯이 서쪽 목책 문(초록 칸)으로 빠져나간다. 걷는 포로 넷(여덟)도 함께 — 맞으면 다시 붙잡힌다. 9턴'
      : '수레 둘과 여섯이 서쪽 목책 문(초록 칸)으로 빠져나간다. 9턴 — 수레나 동료가 쓰러지면 진다',
    rows: B13_ROWS,
    units: (extra) => [
      chail({ x: 8, y: 4 }, ['push', 'throw', 'raise', ...gloveSkill(extra), 'carry', 'drop']),
      dwik({ x: 8, y: 5 }, 6),
      arthurAlly({ x: 7, y: 4 }),
      eirisAlly({ x: 7, y: 5 }, ['shoot', 'tow']),
      rescueCart('cart1', { x: 9, y: 4 }),
      rescueCart('cart2', { x: 9, y: 5 }),
      ...(walk
        ? WALKERS.map((id, i): UnitSpec => ({ id, name: '걷는 포로', side: 'ally', token: 'captive', color: '#9a8f86', pos: { x: 10, y: 3 + i }, hp: 2, move: 2, skills: [], carryable: true }))
        : []),
      foe({ id: 'officer', name: '쌍두 매 장교', token: 'officer', color: '#6f7f99', pos: { x: 1, y: 4 }, hp: 6, move: 2, skills: [], maxMorale: 4, ai: { shape: 'melee', dmg: 2, targets: ['arthur'] } }),
      camp('camp1', { x: 5, y: 2 }),
      camp('camp2', { x: 5, y: 7 }, 'lunge'),
      // 3막 전반 C3 에서 광장에 뛰어들었다(쫓기는 몸): 자플랜 경비가 하나 더
      ...((extra.hunt ?? 0) === 1 ? [camp('camp7', { x: 3, y: 5 })] : []),
    ],
    waves: [{ round: 2, units: [camp('camp3', { x: 2, y: 1 }), camp('camp4', { x: 2, y: 8 }, 'lunge'), camp('camp5', { x: 6, y: 1 }), camp('camp6', { x: 6, y: 8 })] }],
    maxRounds: 9,
    hideIntents: (extra) => ((extra.porter ?? 1) === 0 ? 2 : 0),
    results: walk ? { 1: '수레만 빠져나감(여덟은 다시 붙잡힘)', 2: '걷는 포로 몇이 함께 빠져나감', 3: '여덟이 모두 함께 빠져나감' } : { 1: '열둘을 실은 수레가 목책 문을 빠져나감' },
    hints: [
      {
        text: '수레 둘(열둘이 숨어 있다)이 서쪽 초록 칸으로 나가야 한다. 2턴째 병사들이 몰려와 수레를 노린다.',
        done: (s) => s.round >= 2,
      },
      {
        text: '문 옆의 짐 더미(Z)를 차일이 밀면, 미는 쪽으로 세 칸이 통으로 무너져 길을 막는다. 그 자리의 병사는 넘어진다.',
        done: (s) => !s.props.some((o) => o.kind === 'stack'),
      },
    ],
    progress: (s) => {
      const carts = CARTS.filter((id) => getUnit(s, id).gone === 'escaped').length;
      const walkers = walk ? ` · 걷는 포로 ${WALKERS.filter((id) => getUnit(s, id).gone === 'escaped').length} / 4` : '';
      return `빠져나간 수레 ${carts} / 2${walkers} · ${Math.max(0, 9 - s.round + 1)}턴 남음`;
    },
    challenges: [
      { text: '6턴 안에', ok: (s) => s.round <= 6 },
      { text: '수레가 한 번도 맞지 않게', ok: (s) => CARTS.every((id) => getUnit(s, id).hp === getUnit(s, id).maxHp) },
    ],
    check: (s, when, c) => {
      if (when === 'action') escapeOnExits(s, c);
      const fallen = s.units.find((u) => u.side === 'ally' && u.gone === 'ko' && !WALKERS.includes(u.id));
      if (fallen) return { win: false, code: 0, title: `${josa(fallen.name, '이')} 붙잡혔다`, text: '횃불이 수레를 둘러쌌다. 처음부터 다시 해 보자.' };
      const main = s.units.filter((u) => u.side === 'ally' && !WALKERS.includes(u.id));
      if (main.every((u) => u.gone === 'escaped')) {
        if (!walk) return { win: true, code: 1, title: '목책 문을 빠져나왔다', text: '차일이 쇠빗장을 엿가락처럼 비틀었다. 「이래서, 짐꾼한테 문을 맡기면 안 되는 거예요.」' };
        const out = WALKERS.filter((id) => getUnit(s, id).gone === 'escaped').length;
        const code = out === 0 ? 1 : out < WALKERS.length ? 2 : 3;
        return { win: true, code, title: '목책 문을 빠져나왔다', text: out ? `걷는 포로 ${out * 2}이 함께 문을 넘었다.` : '걸어서 따라오던 이들은, 문 안쪽에서 다시 붙잡혔다.' };
      }
      if (when === 'roundEnd' && s.round >= 9) return { win: false, code: 0, title: '문이 닫혔다', text: '9턴 안에 문을 빠져나가지 못했다. 처음부터 다시 해 보자.' };
      return null;
    },
  };
}
const B13 = rescueMap(false);
const B13w = rescueMap(true);

const FAMILIES = ['fam_old', 'fam_child', 'fam_mother', 'fam_kid'];
const raider = (id: string, pos: Pos, shape: 'melee' | 'lunge' = 'melee'): UnitSpec =>
  foe({ id, name: '토벌대 병사', token: 'soldier', color: '#8f9aa8', pos, hp: 4, move: 3, skills: [], maxMorale: 3, ai: { shape, dmg: 1, targets: FAMILIES } });

/**
 * G01 「돌산의 북」(그르 외전 2장, 빼내기): 돌산 마을 뒷길. 가족 넷을 북쪽 고개(초록 칸)로 빼낸다. 병사들은 가족을 노린다.
 * 반지를 낀 보이지 않는 칼(칠 수 없음)이 두 턴마다 고개에서 가장 먼 가족 곁에 나타난다. 셋 이상 빠져나가면 이긴다(넷 모두면 결과 2).
 */
const G01: MapDef = {
  id: 'G01',
  name: '돌산의 북',
  kind: 'breakthrough',
  place: '그르 외전 · 돌산 마을 뒷길',
  backdrop: 'bg.stone_mountain',
  bgm: 'battle',
  objective: '가족 넷을 북쪽 고개(초록 칸)로 빼낸다 — 셋 이상. 보이지 않는 칼은 칠 수 없다. 둘을 잃거나 그르가 쓰러지면 진다',
  rows: [
    '##EEEE####', //
    '#,,..,,,,#',
    '#,.R..,..#',
    '#..,..R.,#',
    '#,.......#',
    '#.,..,...#',
    '#,.......#',
    '##.......#',
  ],
  units: () => [
    { ...grAlly({ x: 4, y: 5 }), hp: 8, vip: true },
    { id: 'karak', name: '카락', side: 'ally', token: 'karak', color: '#8a7d5a', pos: { x: 3, y: 5 }, hp: 5, move: 2, skills: ['bash', 'chop'] },
    { id: 'urga', name: '젊은 오크', side: 'ally', token: 'orc_young', color: '#8a9a5b', pos: { x: 6, y: 5 }, hp: 4, move: 3, skills: ['spear'] },
    { id: 'fam_old', name: '늙은이', side: 'ally', token: 'orc_old', color: '#9a9070', pos: { x: 3, y: 4 }, hp: 2, move: 1, skills: [] },
    { id: 'fam_child', name: '아이', side: 'ally', token: 'orc_child', color: '#a8b070', pos: { x: 4, y: 4 }, hp: 2, move: 2, skills: [] },
    { id: 'fam_mother', name: '어미', side: 'ally', token: 'orc_mother', color: '#988a6a', pos: { x: 5, y: 4 }, hp: 3, move: 2, skills: [] },
    { id: 'fam_kid', name: '어린것', side: 'ally', token: 'orc_child', color: '#b0b878', pos: { x: 2, y: 5 }, hp: 2, move: 1, skills: [] },
    raider('raid1', { x: 3, y: 7 }),
    raider('raid2', { x: 6, y: 7 }, 'lunge'),
    raider('raid3', { x: 8, y: 6 }),
    foe({ id: 'ringblade', name: '보이지 않는 칼', token: 'young_master', color: '#c0c8b0', pos: { x: 8, y: 1 }, hp: 1, move: 0, skills: [], untouchable: true, gimmick: 'ring', ai: { shape: 'melee', dmg: 1, targets: FAMILIES } }),
  ],
  waves: [{ round: 2, units: [raider('raid4', { x: 8, y: 7 }, 'lunge'), raider('raid5', { x: 2, y: 7 })] }],
  maxRounds: 8,
  results: { 1: '가족 셋이 고개를 넘음', 2: '가족 넷이 모두 고개를 넘음' },
  hints: [
    {
      text: '가족은 싸우지 못하고 걷기만 한다(늙은이 · 어린것은 한 칸). 북쪽 초록 칸에 들어서면 고개를 넘는다. 그르 · 카락 · 젊은 오크가 병사를 막자.',
      done: (s) => FAMILIES.some((id) => getUnit(s, id).gone === 'escaped'),
    },
    {
      text: '보이지 않는 칼은 칠 수 없다. 두 턴마다 고개에서 가장 먼 가족 곁에 나타난다 — 붉은 칸에서 비켜서게 하자.',
      done: () => false,
    },
  ],
  progress: (s) => `고개를 넘은 가족 ${FAMILIES.filter((id) => getUnit(s, id).gone === 'escaped').length} / 4 · ${Math.max(0, 8 - s.round + 1)}턴 남음`,
  challenges: [
    { text: '넷 모두', ok: (s) => FAMILIES.every((id) => getUnit(s, id).gone === 'escaped') },
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c, FAMILIES);
    const fam = FAMILIES.map((id) => getUnit(s, id));
    if (fam.filter((u) => u.gone === 'ko').length >= 2) return { win: false, code: 0, title: '둘을 잃었다', text: '북소리가 끊겼다. 처음부터 다시 해 보자.' };
    if (getUnit(s, 'gr').gone === 'ko') return { win: false, code: 0, title: '그르가 쓰러졌다', text: '길목이 무너졌다. 처음부터 다시 해 보자.' };
    const out = fam.filter((u) => u.gone === 'escaped').length;
    if (out >= 3 && fam.every((u) => u.gone)) {
      return { win: true, code: out === 4 ? 2 : 1, title: '고개를 넘었다', text: out === 4 ? '마지막 어린것까지 고개 너머로 사라졌다. 그르의 다리에서 피가 흘렀다.' : '셋이 고개를 넘었다. 남은 하나의 이름을, 그르는 오래 불렀다.' };
    }
    if (when === 'roundEnd' && s.round >= 8) {
      if (out >= 3) return { win: true, code: 1, title: '고개를 넘었다', text: '셋이 고개를 넘었다. 남은 하나의 이름을, 그르는 오래 불렀다.' };
      return { win: false, code: 0, title: '고개가 막혔다', text: '8턴 안에 가족을 빼내지 못했다. 처음부터 다시 해 보자.' };
    }
    return null;
  },
};

// ───────── 용사 2 · 3막(막별/용사2-3막.md 7절) ─────────

const isolde = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'isolde', name: '이졸데', side: 'ally', token: 'isolde', color: '#dcb85c', pos, hp: 5, move: 3, skills: ['spear', 'snare'], ...more });
/** 대본이 넘긴 손님 용사(extra.guest = 0 이면 떠났다) */
const withGuest = (extra: Record<string, number>, u: UnitSpec): UnitSpec[] => ((extra.guest ?? 1) === 0 ? [] : [u]);

const gleaner = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '이삭 줍는 마족', token: 'gleaner', color: '#a08a6a', pos, hp: 3, move: 1, skills: [], fleeing: true, ai: { shape: 'melee', dmg: 1 } });

/**
 * H05 「불탄 밭」(용사 6장, 추격전): 이삭 자루를 멘 마족 넷이 동쪽 숲(초록 칸)으로 달아난다.
 * 넘어뜨리거나 발을 묶으면 붙잡은 것, 체력을 0으로 만들면 벤 것. 넷을 다 처리하면 이기고(하나는 놓쳐도 된다), 둘이 빠져나가면 진다. 결과 = 1 + 벤 수.
 */
const H05: MapDef = {
  id: 'H05',
  name: '불탄 밭',
  kind: 'puzzle',
  place: '용사 6장 · 동쪽 변경의 불탄 밭',
  backdrop: 'bg.burnt_field',
  bgm: 'tension',
  objective: '달아나는 넷을 붙잡는다(넘어뜨리거나 발을 묶으면 붙잡힌다). 하나는 놓쳐도 되지만, 둘이 숲으로 빠져나가면 진다',
  rows: [
    ',,,,,,,,E', //
    ',..#...,E',
    ',.......E',
    ',..#.,..E',
    ',.......E',
    ',...#..,E',
    ',,,,,,,,E',
  ],
  units: (extra) => [
    luka({ x: 1, y: 3 }, extra),
    leon({ x: 1, y: 1 }),
    ...withGuest(extra, isolde({ x: 1, y: 5 })),
    gleaner('glean1', { x: 2, y: 1 }),
    gleaner('glean2', { x: 2, y: 4 }),
    gleaner('glean3', { x: 3, y: 5 }),
    gleaner('glean4', { x: 3, y: 2 }),
  ],
  flee: true,
  lethal: true,
  maxRounds: 5,
  results: { 1: '넷을 붙잡음(아무도 베지 않음)', 2: '하나를 벰', 3: '둘을 벰', 4: '셋을 벰', 5: '넷을 벰' },
  tokenText: HERO_TOKENS,
  hints: [
    {
      text: '이삭 줍는 마족들은 공격하지 않고 동쪽 숲으로만 달린다. 넘어뜨리거나(레온의 방패 치기) 발을 묶으면(이졸데의 주문) 그 자리에서 붙잡힌다.',
      done: (s) => !!s.flags?.caught,
    },
  ],
  progress: (s) => {
    const g = s.units.filter((u) => u.side === 'enemy');
    return `붙잡음 ${s.flags?.caught ?? 0} · 벰 ${slainCount(s)} · 놓침 ${g.filter((u) => u.gone === 'escaped').length} · ${Math.max(0, 5 - s.round + 1)}턴 남음`;
  },
  challenges: [
    { text: '4턴 안에', ok: (s) => s.round <= 4 },
    { text: '아무도 베지 않고', ok: (s) => slainCount(s) === 0 },
  ],
  check: (s, when, c) => {
    const g = s.units.filter((u) => u.side === 'enemy');
    for (const u of g) {
      if (u.gone || !(u.down || u.rooted || u.bound > 0)) continue;
      s.flags = { ...s.flags, caught: (s.flags?.caught ?? 0) + 1 };
      c.emit({ t: 'text', at: { ...u.pos }, text: '붙잡았다', color: '#ffd27a' });
      goAway(c, u, 'retreat');
    }
    if (g.filter((u) => u.gone === 'escaped').length >= 2) return { win: false, code: 0, title: '둘이 숲으로 사라졌다', text: '처음부터 다시 해 보자.' };
    if (g.every((u) => u.gone)) {
      const slain = slainCount(s);
      return { win: true, code: 1 + slain, title: '밭이 조용해졌다', text: slain ? `${slain}을 베었다. 전공 증표 ${s.tokens}개.` : '이삭 자루가 그을린 밭에 나뒹굴었다. 아무도 베지 않았다.' };
    }
    if (when === 'roundEnd' && s.round >= 5) return { win: false, code: 0, title: '숲이 그들을 삼켰다', text: '처음부터 다시 해 보자.' };
    return null;
  },
};

const towerGuard = (id: string, pos: Pos, archer: boolean): UnitSpec =>
  foe({
    id,
    name: archer ? '망루 궁수' : '망루 파수꾼',
    token: archer ? 'tower_guard' : 'elder_war',
    color: archer ? '#9a8a6a' : '#c48b6a',
    pos,
    hp: archer ? 3 : 4,
    move: 2,
    skills: [],
    maxMorale: 3,
    ai: { shape: archer ? 'line' : 'melee', dmg: 1 },
  });

/** H06 「무너진 망루」(용사 7장 · 자플랜 의뢰, 돌파전): 마족 파수꾼 넷. 둘이 망루 꼭대기(금빛 칸)에 닿거나 모두 물리치면 이긴다. */
const H06: MapDef = {
  id: 'H06',
  name: '무너진 망루',
  kind: 'breakthrough',
  place: '용사 7장 · 국경 숲의 무너진 망루',
  backdrop: 'bg.ruined_tower',
  bgm: 'battle',
  objective: '두 사람이 망루 꼭대기(금빛 칸)에 들어서거나 파수꾼을 모두 물리친다. 7턴',
  rows: [
    '##TT####', //
    '#.::.,,#',
    '#:#..R,#',
    '#.:..,.#',
    '#..,.#.#',
    '#.R..,.#',
    '#,..,,.#',
    '#,,...,#',
  ],
  units: (extra) => [
    luka({ x: 3, y: 7 }, extra),
    leon({ x: 2, y: 7 }),
    fritz({ x: 5, y: 7 }),
    ...withGuest(extra, isolde({ x: 4, y: 6 })),
    towerGuard('tower1', { x: 2, y: 1 }, true),
    towerGuard('tower2', { x: 4, y: 1 }, true),
    towerGuard('tower3', { x: 3, y: 3 }, false),
    towerGuard('tower4', { x: 5, y: 3 }, false),
  ],
  flee: true,
  lethal: true,
  maxRounds: 7,
  results: { 1: '망루를 차지함(아무도 베지 않음)', 2: '하나를 벰', 3: '둘을 벰', 4: '셋을 벰', 5: '넷을 벰' },
  tokenText: HERO_TOKENS,
  hints: [{ text: '파수꾼은 버팀이 꺾이면 달아난다. 쫓아 벨지는 루카가 정한다. 두 사람이 위쪽 금빛 칸에 서면 망루를 차지한다.', done: () => false }],
  progress: (s) => `망루 꼭대기 ${allyOnTargets(s)} / 2 · 벤 수 ${slainCount(s)} · ${Math.max(0, 7 - s.round + 1)}턴 남음`,
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '아무도 베지 않고', ok: (s) => slainCount(s) === 0 },
  ],
  check: (s, when) => {
    if (s.units.some((u) => u.side === 'ally' && u.gone === 'ko' && u.id === 'luka')) return { win: false, code: 0, title: '루카가 쓰러졌다', text: '처음부터 다시 해 보자.' };
    if ((when !== 'roundEnd' && allyOnTargets(s) >= 2) || !enemies(s).length) {
      const slain = Math.min(4, slainCount(s));
      return { win: true, code: 1 + slain, title: '망루를 차지했다', text: slain ? `${slain}을 베었다. 전공 증표 ${s.tokens}개.` : '파수꾼들은 숲으로 물러났다. 증표는 없다.' };
    }
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '해가 졌다', text: '처음부터 다시 해 보자.' };
    return null;
  },
};

/** H07 「봉인된 수레」(용사 7장 · 카르소 의뢰, 호송): 덮개 씌운 수레를 동쪽 끝(초록 칸)까지. 2턴째 오크 셋이 수레를 노린다. */
const H07: MapDef = {
  id: 'H07',
  name: '봉인된 수레',
  kind: 'breakthrough',
  place: '용사 7장 · 변경의 숲길',
  backdrop: 'bg.cart_road',
  bgm: 'battle',
  objective: '봉인된 수레를 동쪽 끝(초록 칸)까지 보낸다. 2턴째 오크가 숲에서 나와 수레를 노린다. 수레가 부서지면 진다',
  rows: [
    ',H,,,,H,,,', //
    ',,,,,,,,,,',
    '.........E',
    '.........E',
    ',,,,,,,,,,',
    ',,,H,,,,H,',
  ],
  units: (extra) => [
    luka({ x: 1, y: 2 }, extra),
    otto({ x: 2, y: 3 }),
    ...withGuest(extra, isolde({ x: 0, y: 2 })),
    { id: 'sealed', name: '봉인된 수레', side: 'ally', token: 'cart', color: '#7a6a54', pos: { x: 1, y: 3 }, hp: 6, move: 2, skills: [], vip: true },
  ],
  waves: [
    {
      round: 2,
      units: [
        foe({ id: 'orc1', name: '오크 전사', token: 'orc_warrior', color: '#6f7d45', pos: { x: 5, y: 0 }, hp: 6, move: 2, skills: [], maxMorale: 4, ai: { shape: 'sweep', dmg: 1, targets: ['sealed'] } }),
        foe({ id: 'orc2', name: '오크', token: 'orc_young', color: '#8a9a5b', pos: { x: 6, y: 5 }, hp: 4, move: 3, skills: [], maxMorale: 3, ai: { shape: 'melee', dmg: 1, targets: ['sealed'] } }),
        foe({ id: 'orc3', name: '오크', token: 'orc_young', color: '#7f8f5a', pos: { x: 8, y: 0 }, hp: 4, move: 3, skills: [], maxMorale: 3, ai: { shape: 'melee', dmg: 1, targets: ['sealed'] } }),
      ],
    },
  ],
  flee: true,
  lethal: true,
  maxRounds: 7,
  results: { 1: '수레를 지켜 냄(아무도 베지 않음)', 2: '하나를 벰', 3: '둘을 벰', 4: '셋을 벰' },
  tokenText: HERO_TOKENS,
  hints: [{ text: '수레는 루카 쪽이 움직인다(한 번에 2칸). 오크들은 수레만 노린다 — 그들은 그 수레에 무엇이 실렸는지 안다.', done: () => false }],
  progress: (s) => `수레 체력 ${getUnit(s, 'sealed').hp} · ${Math.max(0, 7 - s.round + 1)}턴 남음`,
  challenges: [
    { text: '수레가 한 번도 맞지 않게', ok: (s) => getUnit(s, 'sealed').hp === getUnit(s, 'sealed').maxHp },
    { text: '아무도 베지 않고', ok: (s) => slainCount(s) === 0 },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c, ['sealed']);
    const cart = getUnit(s, 'sealed');
    if (cart.gone === 'ko') return { win: false, code: 0, title: '수레가 부서졌다', text: '덮개 틈으로 잿빛 가루가 쏟아졌다. 처음부터 다시 해 보자.' };
    if (getUnit(s, 'luka').gone === 'ko') return { win: false, code: 0, title: '루카가 쓰러졌다', text: '처음부터 다시 해 보자.' };
    if (cart.gone === 'escaped') {
      const slain = Math.min(3, slainCount(s));
      return { win: true, code: 1 + slain, title: '수레가 숲을 빠져나갔다', text: slain ? `${slain}을 베었다. 전공 증표 ${s.tokens}개.` : '오크들은 숲으로 물러났다. 증표는 없다.' };
    }
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '날이 저물었다', text: '처음부터 다시 해 보자.' };
    return null;
  },
};

/** H08 「돌산의 갱도」(용사 10장, 돌파전): 갱도 어귀를 지키는 오크 셋, 칠 수 없는 거구(그르). 둘이 안쪽 갱도(금빛)에 닿거나 전사를 모두 물리치면 이긴다. */
const H08: MapDef = {
  id: 'H08',
  name: '돌산의 갱도',
  kind: 'breakthrough',
  place: '용사 10장 · 돌산 북쪽의 옛 갱도',
  backdrop: 'bg.old_mine',
  bgm: 'battle',
  objective: '두 사람이 안쪽 갱도(금빛 칸)에 들어서거나 오크 전사를 모두 물리친다. 그르는 칠 수 없다 — 곁에 서면 깔아 누른다',
  rows: [
    '###TTT###', //
    '###:::###',
    '##:::::##',
    '#::::::.#',
    '#.:R:.:.#',
    '#..:::..#',
    '#,......#',
    '#,,...,,#',
  ],
  units: (extra) => [
    luka({ x: 4, y: 7 }, extra),
    leon({ x: 3, y: 7 }),
    fritz({ x: 5, y: 7 }),
    ...withGuest(extra, isolde({ x: 4, y: 6 })),
    untouchable('gr', '거구의 오크', 'gr', '#7d8f5a', { x: 4, y: 2 }, 'gr'),
    foe({ id: 'warrior1', name: '오크 전사', token: 'orc_warrior', color: '#6f7d45', pos: { x: 2, y: 3 }, hp: 7, move: 2, skills: [], maxMorale: 5, ai: { shape: 'sweep', dmg: 1 } }),
    foe({ id: 'warrior2', name: '오크 전사', token: 'orc_warrior', color: '#6f7d45', pos: { x: 6, y: 3 }, hp: 7, move: 2, skills: [], maxMorale: 5, ai: { shape: 'melee', dmg: 2 } }),
    foe({ id: 'warrior3', name: '오크', token: 'orc_young', color: '#8a9a5b', pos: { x: 5, y: 4 }, hp: 5, move: 3, skills: [], maxMorale: 4, ai: { shape: 'melee', dmg: 1 } }),
  ],
  flee: true,
  lethal: true,
  maxRounds: 7,
  results: { 1: '갱도 안쪽에 닿음(아무도 베지 않음)', 2: '하나를 벰', 3: '둘을 벰', 4: '셋을 벰' },
  tokenText: HERO_TOKENS,
  hints: [{ text: '가운데의 거구는 칠 수 없다. 곁에 선 사람을 깔아 눌러 다음 턴에 움직이지 못하게 한다. 양옆으로 돌아 안쪽 금빛 칸으로.', done: () => false }],
  progress: (s) => `안쪽 갱도 ${allyOnTargets(s)} / 2 · 벤 수 ${slainCount(s)} · ${Math.max(0, 7 - s.round + 1)}턴 남음`,
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '아무도 베지 않고', ok: (s) => slainCount(s) === 0 },
  ],
  check: (s, when) => {
    if (getUnit(s, 'luka').gone === 'ko') return { win: false, code: 0, title: '루카가 쓰러졌다', text: '처음부터 다시 해 보자.' };
    if ((when !== 'roundEnd' && allyOnTargets(s) >= 2) || !enemies(s).some((e) => !e.untouchable)) {
      const slain = Math.min(3, slainCount(s));
      return { win: true, code: 1 + slain, title: '갱도 안쪽으로', text: slain ? `${slain}을 베었다. 전공 증표 ${s.tokens}개.` : '오크들은 어둠 속으로 물러났다. 증표는 없다.' };
    }
    if (when === 'roundEnd' && s.round >= 7) return { win: false, code: 0, title: '횃불이 꺼져 간다', text: '처음부터 다시 해 보자.' };
    return null;
  },
};

const runawayCart = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '짐수레', token: 'cart', color: '#8a7a64', pos, hp: 1, move: 0, skills: [], untouchable: true, fleeing: true });
const H09_CARTS = ['runcart1', 'runcart2'];

/**
 * H09 「열기 없는 불」(용사 12장, 추격): 연기에 덮인 밤의 병영. 짐수레 둘이 서쪽 목책 문(초록 칸)으로 간다.
 * 루카 쪽 누구든 수레 곁에 닿으면 결과 2. 수레가 다 빠져나가면 결과 1(지는 판이 아니다). 어둠 속 마비 화살(칠 수 없음)이 두 턴에 한 번 앞선 사람을 묶는다.
 * 3턴이 끝날 때 문 옆 짐 더미가 무너져 길이 막힌다. 「값을 아는 눈」이 없으면 연기 때문에 칠 칸이 보이지 않는다.
 */
const H09: MapDef = {
  id: 'H09',
  name: '열기 없는 불',
  kind: 'puzzle',
  place: '용사 12장 · 자플랜 뒤란의 병영',
  backdrop: 'bg.rear_camp',
  bgm: 'tension',
  objective: '연기 속을 달려 짐수레 곁에 닿는다. 수레는 서쪽 목책 문(초록 칸)으로 간다 — 어둠 속에서 무언가가 쫓는 사람을 노린다',
  rows: [
    '############', //
    '#...,......#',
    '#..........#',
    'E.....n....#',
    'E..........#',
    '#.....n....#',
    '#...,......#',
    '############',
  ],
  units: (extra) => [
    luka({ x: 10, y: 2 }, extra),
    otto({ x: 10, y: 5 }),
    ...withGuest(extra, isolde({ x: 10, y: 3 })),
    runawayCart('runcart1', { x: 4, y: 3 }),
    runawayCart('runcart2', { x: 4, y: 4 }),
    untouchable('dark', '어둠 속의 궁수', 'eiris', '#c9d8a8', { x: 1, y: 1 }, 'eiris'),
  ],
  maxRounds: 6,
  hideIntents: (extra) => (hasSkill(extra.sk ?? 0, 'appraise') ? 0 : 99),
  results: { 1: '수레를 놓쳤다', 2: '수레 곁에 닿았다' },
  hints: [{ text: '수레는 칠 수 없다. 곁(앞뒤 양옆 한 칸)에 닿기만 하면 된다. 어둠 속 화살에 맞으면 다음 턴에 움직이지 못한다.', done: () => false }],
  progress: (s) => `남은 수레 ${H09_CARTS.filter((id) => !getUnit(s, id).gone).length} · ${Math.max(0, 6 - s.round + 1)}턴 남음`,
  check: (s, when, c) => {
    if (when === 'roundEnd' && s.round === 3 && !s.flags?.stack) {
      s.flags = { ...s.flags, stack: 1 };
      c.emit({ t: 'text', at: { x: 1, y: 2 }, text: '문 옆의 짐 더미가 무너졌다!', color: '#e0c080' });
      for (const q of [
        { x: 2, y: 2 },
        { x: 2, y: 5 },
        { x: 3, y: 2 },
        { x: 3, y: 5 },
      ]) {
        if (!isOpenTile(s, q)) continue;
        const id = s.nextPropId++;
        s.props.push({ id, kind: 'barrel', pos: q, hp: 2, raised: false });
        c.emit({ t: 'spawnProp', prop: id, at: { ...q } });
      }
    }
    const carts = H09_CARTS.map((id) => getUnit(s, id));
    const chasers = s.units.filter((u) => u.side === 'ally' && onBoard(u));
    if (carts.some((k) => onBoard(k) && chasers.some((a) => touching(a.pos, k.pos)))) {
      return { win: true, code: 2, title: '수레에 닿았다', text: '거친 천 끝이 손에 닿았다. 그 아래에서, 무언가가 숨을 죽였다.' };
    }
    if (carts.every((k) => k.gone) || getUnit(s, 'luka').gone || (when === 'roundEnd' && s.round >= 6)) {
      return { win: true, code: 1, title: '수레가 문을 나갔다', text: '연기 너머로 바퀴 소리가 멀어졌다. 문 옆의 빗장은 엿가락처럼 비틀려 있었다.' };
    }
    return null;
  },
};

/** 빈칸인가(사물 · 사람 · 벽이 없다) */
const isOpenTile = (s: BattleState, p: Pos): boolean =>
  p.x >= 0 && p.y >= 0 && p.x < s.w && p.y < s.h && s.terrain[p.y * s.w + p.x] !== 'wall' && !propAt(s, p) && !s.units.some((u) => onBoard(u) && u.pos.x === p.x && u.pos.y === p.y);

// ───────── 차일 4막 · 외전 셋 · 용사 4막(막별/4막.md 6 · 7절, 용사4막.md 6절) ─────────

const lose = (title: string, text: string): BattleResult => ({ win: false, code: 0, title, text });
const turnsLeft = (s: BattleState, max: number): string => `${Math.max(0, max - s.round + 1)}턴 남음`;

/** 눈 없는 것(4막 6.1): 쓰러져도 다음 턴 다시 일어난다. 잠재우기 · 파묻기 · 사슬 · 판 밖으로만 없앤다 */
const undeadFoe = (id: string, pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec =>
  foe({ id, name: '눈 없는 것', token: id.length % 2 ? 'undead2' : 'undead', color: '#9aa0a8', pos, hp: 3, move: 2, skills: [], undead: true, ai: { shape: 'melee', dmg: 1 }, ...more });
const UNDEAD_TOKENS = ['undead', 'undead2', 'frost_spear'];
const isUndead = (u: Unit): boolean => u.side === 'enemy' && !!u.undead;
/** 잠재웠거나 · 파묻었거나 · 영영 묶었다 */
const laid = (u: Unit): boolean => u.gone === 'rest' || u.gone === 'fell' || u.gone === 'escaped' || u.bound >= 50;
const laidCount = (s: BattleState): number => s.units.filter((u) => isUndead(u) && laid(u)).length;

/** 소엔과 죽음의 기운(원작 56 · 57장): 눈 없는 것이 3칸 안에 있으면 아군 턴 끝에 소엔 체력 -1 */
function deathAura(s: BattleState, c: Ctx): BattleResult | null {
  const soen = s.units.find((u) => u.id === 'soen');
  if (!soen || soen.gone) return null;
  const at = soen.carriedBy ? getUnit(s, soen.carriedBy).pos : soen.pos;
  if (!s.units.some((e) => isUndead(e) && onBoard(e) && e.bound < 50 && dist(e.pos, at) <= 3)) return null;
  s.flags = { ...s.flags, aura: (s.flags?.aura ?? 0) + 1 };
  c.emit({ t: 'text', at: { ...at }, text: '죽음의 기운 — 물빛이 흐려진다', color: '#b8b8c4' });
  damage(c, soen, 1);
  return soen.gone ? lose('소엔의 빛이 꺼져 간다', '눈 없는 것들 곁에 너무 오래 있었다. 처음부터 다시 해 보자.') : null;
}

/** 한 칸씩 다가간다(장군의 명령: 그물을 조여라 · 한 걸음 좁혀라) */
function stepToward(c: Ctx, u: Unit, goal: Pos, n = 1): void {
  if (!onBoard(u) || u.down || u.bound > 0 || u.fleeing) return;
  let best: Pos[] | null = null;
  let bestScore = floorDistance(c.s, u.pos, goal) * 10;
  for (const path of reach(c.s, u, n).values()) {
    const at = path[path.length - 1];
    const score = floorDistance(c.s, at, goal) * 10 + (path.length - 1) * 0.1 + idx(c.s, at) * 0.001;
    if (score < bestScore) {
      bestScore = score;
      best = path;
    }
  }
  if (!best || best.length < 2) return;
  u.pos = { ...best[best.length - 1] };
  c.emit({ t: 'move', id: u.id, path: best.map((p) => ({ ...p })) });
}

/** 보이는(두건을 쓰지 않은) 아군 가운데 가장 가까운 사람 */
const nearestVisible = (s: BattleState, p: Pos): Unit | null =>
  s.units.filter((a) => a.side === 'ally' && onBoard(a) && !a.hidden).sort((a, b) => dist(a.pos, p) - dist(b.pos, p) || idx(s, a.pos) - idx(s, b.pos))[0] ?? null;

/** 장군의 명령 하나(예고). 칸이 있으면 붉게, 없으면 말로만 */
const order = (e: Unit, cmd: string, label: string, tiles: Pos[], dmg = 0, target: string | null = null): Intent => ({
  by: e.id,
  shape: 'melee',
  dir: 2,
  tiles: tiles.map((p) => ({ ...p })),
  dmg,
  target,
  label,
  gimmick: { effect: 'command', cmd },
});
const pickOrder = (s: BattleState, pool: string[]): string => pool[Math.floor(roll(s.seed, s.round, 'baldric') * pool.length)];
/** 창끝을 모아라: 노린 사람의 칸과 그 양옆(또는 둑의 한 줄) */
function spearTiles(s: BattleState, t: Unit, column = false): Pos[] {
  const cand = column ? [0, 1, 2, 3, 4, 5].map((y) => ({ x: t.pos.x, y })) : [{ x: t.pos.x - 1, y: t.pos.y }, t.pos, { x: t.pos.x + 1, y: t.pos.y }];
  return cand.filter((p) => inBounds(s, p) && terrainAt(s, p) !== 'wall' && terrainAt(s, p) !== 'pit' && (!column || Math.abs(p.y - t.pos.y) <= 1));
}
const volley = (c: Ctx, tiles: Pos[], dmg: number): void => {
  for (const p of tiles) {
    const u = c.s.units.find((a) => a.side === 'ally' && onBoard(a) && same(a.pos, p));
    if (u) damage(c, u, dmg);
  }
};
const orderDmg = (s: BattleState): number => Math.max(1, 1 + LUCK.enemyDmg[s.difficulty]);
const baldric = (pos: Pos): UnitSpec =>
  foe({ id: 'baldric', name: '철벽 발데릭', token: 'baldric', color: '#3a3a44', pos, hp: 1, move: 0, skills: [], untouchable: true, gimmick: 'general', big: true });

/**
 * B14 「눈 없이 걷는 것」(56장): 밤의 진영 안쪽 마당. 1턴 끝 뿔피리 — 서리 낀 수레의 것들이 일어선다(2턴에 나타남).
 * 모두 서쪽 배수 도랑(초록 칸)으로 빠져나간다. 소엔은 업혀야 한다(아서). 눈 없는 것이 3칸 안이면 소엔이 상한다.
 */
const B14: MapDef = {
  id: 'B14',
  name: '눈 없이 걷는 것',
  kind: 'puzzle',
  place: '56장 · 진영 안쪽 마당',
  backdrop: 'bg.frost_yard',
  bgm: 'tension',
  objective: '모두 서쪽 배수 도랑(초록 칸)으로 빠져나간다. 아무도 쓰러지면 안 된다 — 수레의 것들은 쓰러뜨려도 다시 일어난다. 8턴',
  rows: [
    '##########', //
    '#,,....:.#',
    '#,,.:X:..#',
    'E...:::..#',
    'E...:::..#',
    '#,,.:X:..#',
    '#,,....:.#',
    '##########',
  ],
  units: () => [
    chail({ x: 7, y: 3 }, ['push', 'clang', 'shackle']),
    samAlly({ x: 7, y: 4 }, { skills: ['ring'] }),
    { ...soenAlly({ x: 2, y: 2 }, []), hp: 4, move: 1, carryable: true },
    arthurAlly({ x: 1, y: 2 }, { skills: ['sword', 'carry', 'drop'] }),
    eirisAlly({ x: 1, y: 4 }, ['shoot']),
    dwik({ x: 2, y: 5 }, 6),
    foe({ id: 'watch', name: '파수꾼', token: 'soldier', color: '#8f9aa8', pos: { x: 8, y: 1 }, hp: 4, move: 2, skills: [], maxMorale: 3, ai: { shape: 'lunge', dmg: 1 } }),
  ],
  waves: [
    {
      round: 2,
      units: [
        undeadFoe('u1', { x: 4, y: 2 }),
        undeadFoe('u2', { x: 6, y: 2 }),
        undeadFoe('u3', { x: 4, y: 5 }),
        undeadFoe('u4', { x: 6, y: 5 }),
        undeadFoe('u5', { x: 5, y: 1 }, { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1 } }),
        undeadFoe('u6', { x: 5, y: 6 }),
      ],
    },
  ],
  maxRounds: 8,
  results: { 1: '모두 배수 도랑으로 빠져나옴' },
  hints: [
    { text: '1턴이 끝나면 뿔피리 — 서리 낀 수레의 것들이 일어선다(점선 칸). 모두 서쪽 초록 칸으로. 소엔은 아서가 「업기」로 업는다.', done: (s) => s.round >= 2 },
    {
      text: '눈 없는 것은 쓰러뜨려도 다음 턴 다시 일어난다. 차일의 「쇠 두드리기」로 엉뚱한 쪽으로 끌어내고, 「사슬 묶기」로 수레 곁에 옭아매자.',
      done: (s) => s.flags?.noiseX !== undefined || s.units.some((u) => isUndead(u) && u.bound >= 50),
    },
    { text: '눈 없는 것이 3칸 안에 있으면 소엔은 턴 끝에 상한다. 업은 사람도 그 곁을 피하자.', done: () => false },
  ],
  progress: (s) => `빠져나간 사람 ${s.units.filter((u) => u.side === 'ally' && u.gone === 'escaped').length} / 6 · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
    { text: '소엔이 한 번도 상하지 않게', ok: (s) => getUnit(s, 'soen').hp === getUnit(s, 'soen').maxHp },
  ],
  tokens: UNDEAD_TOKENS,
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c);
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '서걱, 서걱 — 눈 없는 것들은 서두르지 않았다. 처음부터 다시 해 보자.');
    if (when === 'playerEnd') {
      const r = deathAura(s, c);
      if (r) return r;
    }
    if (allOut(s)) return { win: true, code: 1, title: '도랑을 빠져나왔다', text: '「소문이 아니었어요. 처음부터, 사실이었어요.」 마른 개울 바닥에서, 차일의 손이 아직 떨리고 있었다.' };
    if (when === 'roundEnd' && s.round >= 8) return lose('횃불에 둘러싸였다', '8턴 안에 도랑으로 빠져나가지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

/** B15 의 결계 칸(금빛 결계 자리에 소엔이 서 있으면 켜진다) */
const wardLit = (s: BattleState): boolean => {
  const soen = s.units.find((u) => u.id === 'soen');
  return !!soen && onBoard(soen) && markAt(s, soen.pos) === 'target';
};

/**
 * B15 「쓰러지지 않는 적」(57장, 큰 판): 안개 낀 마른 늪. 동쪽에서 눈 없는 것 여덟(3턴째 넷 더).
 * 좁은 목의 빛의 결계 칸(소엔이 결계 자리에 서 있는 동안 켜짐): 거기서 아군 턴 끝을 맞은 눈 없는 것은 잠든다(소엔 체력 -1).
 * 늪 바닥(진창)에서 걸음을 마치면 발이 빠지고, 자갈 비탈을 밀면 무너져 세 칸을 파묻는다. 2턴 끝 드위크가 얼어붙은 창에 스친다(-2).
 * 열을 잠재우거나 파묻거나 영영 묶으면, 또는 9턴을 버티면 이긴다.
 */
const B15: MapDef = {
  id: 'B15',
  name: '쓰러지지 않는 적',
  kind: 'breakthrough',
  place: '57장 · 안개 낀 마른 늪',
  backdrop: 'bg.dry_marsh',
  bgm: 'battle',
  objective: '눈 없는 것 열을 잠재우거나 · 파묻거나 · 영영 묶는다. 또는 9턴을 버틴다. 소엔이 쓰러지면 진다',
  rows: [
    '############', //
    '#,,,,..,,,,#',
    '#,,,##..mg.#',
    '#,..##..mm..',
    '#,.T:w..mm..',
    '#,.T:w..mm..',
    '#,..##..mm..',
    '#,,,##..mg.#',
    '#,,,,..,,,,#',
    '############',
  ],
  units: () => [
    chail({ x: 3, y: 3 }, ['push', 'clang', 'shackle']),
    { ...soenAlly({ x: 3, y: 4 }, ['lull']), hp: 6 },
    dwik({ x: 4, y: 4 }, 6),
    arthurAlly({ x: 4, y: 5 }),
    eirisAlly({ x: 2, y: 1 }, ['shoot', 'tow']),
    samAlly({ x: 2, y: 6 }),
    ...[3, 4, 5, 6].map((y, i) => undeadFoe(`m${i + 1}`, { x: 10, y })),
    ...[3, 4, 5, 6].map((y, i) => undeadFoe(`n${i + 1}`, { x: 11, y }, i % 2 ? {} : { token: 'frost_spear' })),
  ],
  waves: [{ round: 3, units: [3, 4, 5, 6].map((y, i) => undeadFoe(`k${i + 1}`, { x: 11, y })) }],
  maxRounds: 9,
  results: { 1: '눈 없는 것들을 잠재우고 빠져나옴' },
  hints: [
    {
      text: '소엔이 결계 자리(금빛 칸)에 서 있으면 좁은 목의 빛 칸이 켜진다. 거기서 아군 턴 끝을 맞은 눈 없는 것은 잠든다(소엔 체력 -1). 드위크 · 아서는 목 앞을 막자.',
      done: (s) => laidCount(s) >= 1,
    },
    {
      text: '늪 바닥(갈색 칸)에서 걸음을 마친 눈 없는 것은 발이 빠진다. 차일의 쇠 소리로 늪에 모은 뒤, 자갈 비탈(위 · 아래)을 밀면 세 칸을 파묻는다.',
      done: (s) => !s.props.some((o) => o.kind === 'gravel'),
    },
  ],
  progress: (s) => `잠든 것 ${laidCount(s)} / 10 · ${turnsLeft(s, 9)}${wardLit(s) ? ' · 결계가 켜져 있다' : ''}`,
  challenges: [
    { text: '자갈 비탈 없이', ok: (s) => !(s.flags?.gravel ?? 0) },
    { text: '소엔 체력 3 이상 남기고', ok: (s) => getUnit(s, 'soen').hp >= 3 },
  ],
  tokens: UNDEAD_TOKENS,
  check: (s, when, c) => {
    s.flags = { ...s.flags, ward: wardLit(s) ? 1 : 0 };
    if (when === 'playerEnd' && wardLit(s)) {
      let n = 0;
      for (const e of s.units) {
        if (!isUndead(e) || !onBoard(e) || markAt(s, e.pos) !== 'ward') continue;
        c.emit({ t: 'text', at: { ...e.pos }, text: '빛 앞에서 실이 끊겼다', color: '#9fd0ff' });
        goAway(c, e, 'rest');
        n += 1;
      }
      const soen = getUnit(s, 'soen');
      if (n && s.difficulty !== 'story') {
        c.emit({ t: 'text', at: { ...soen.pos }, text: '「조금만… 더.」', color: '#b8b8c4' });
        damage(c, soen, 1);
      }
    }
    if (when === 'roundEnd' && s.round === 2 && !s.flags?.frost) {
      const dw = getUnit(s, 'dwik');
      s.flags = { ...s.flags, frost: 1 };
      if (onBoard(dw)) {
        c.emit({ t: 'text', at: { ...dw.pos }, text: '얼어붙은 창에 스쳤다 — 상처가 검게 엉긴다', color: '#b8b8c4' });
        damage(c, dw, Math.min(2, dw.hp - 1));
      }
    }
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '밑 빠진 독처럼, 쓰러뜨려도 밑에서 자꾸 차올랐다. 처음부터 다시 해 보자.');
    if (laidCount(s) >= 10) return { win: true, code: 1, title: '잠재웠다', text: '「무너뜨린 게 아니에요. 잠재운 거예요.」 차일이 고꾸라지는 소엔을 받아 안았다.' };
    if (when === 'roundEnd' && s.round >= 9) return { win: true, code: 1, title: '버텼다', text: '마지막 쇠소리가 늪 한복판에 울렸다. 그 틈에, 여섯은 덤불 뒤로 몸을 뺐다.' };
    return null;
  },
};

/** 둑 위 창병의 벽(B16): 쓰러뜨려도 뒤에서 한 사람이 나와 메운다 */
const wallSpear = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '창병', token: 'soldier', color: '#8f9aa8', pos, hp: 5, move: 1, skills: [], maxMorale: 3, ai: { shape: 'lunge', dmg: 1 } });
const cavalry = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '기병', token: 'officer', color: '#6f7f99', pos, hp: 6, move: 1, skills: [], maxMorale: 3, ai: { shape: 'melee', dmg: 1 } });
export const B16_WEDGE_SPOTS = [3, 4, 5].map((x) => ({ x, y: 3 }));

registerCommander('B16', {
  plan: (c, e) => {
    const s = c.s;
    if (s.flags?.collapsed) return order(e, 'rein', '「쫓지 마라.」 — 장군이 고삐를 돌린다', []);
    const arthur = s.units.find((u) => u.id === 'arthur' && onBoard(u));
    const pool = ['narrow', 'spears', ...(arthur && !s.flags?.valen ? ['valen'] : [])];
    const cmd = pickOrder(s, pool);
    if (cmd === 'valen' && arthur) {
      s.flags = { ...s.flags, valen: 1 };
      return order(e, cmd, '「발렌 가문의 아들이.」 — 아서가 흔들린다(1 피해 · 다음 턴에 움직이지 못한다)', [arthur.pos], 1, 'arthur');
    }
    if (cmd === 'spears') {
      const allies = s.units.filter((a) => a.side === 'ally' && onBoard(a));
      const t = allies[Math.floor(roll(s.seed, s.round, 'baldric-t') * allies.length)];
      if (t) return order(e, cmd, '「창끝을 모아라.」 — 둑의 한 줄에 일제히 찌른다', spearTiles(s, t, true), orderDmg(s), t.id);
    }
    return order(e, 'narrow', '「한 걸음 좁혀라.」 — 창의 벽이 한 걸음씩 다가온다', []);
  },
  exec: (c, e, intent) => {
    const s = c.s;
    const cmd = intent.gimmick?.cmd;
    if (cmd === 'narrow') {
      for (const u of s.units) if (u.side === 'enemy' && !u.untouchable && /^[we]/.test(u.id)) stepToward(c, u, { x: 5, y: 2 });
    } else if (cmd === 'spears') volley(c, intent.tiles, intent.dmg);
    else if (cmd === 'valen') {
      const a = getUnit(s, 'arthur');
      c.emit({ t: 'text', at: { ...e.pos }, text: '「네가 무엇을 등지고 왔는지, 그 값을 아직 다 치르지 않았을 텐데.」', color: '#c0c0d0' });
      if (onBoard(a) && same(a.pos, intent.tiles[0])) {
        damage(c, a, 1);
        if (!a.gone) {
          a.rooted = true;
          c.emit({ t: 'root', id: a.id });
        }
      }
    }
  },
});

/**
 * B16 「물러설 수 없는 자리」(60장): 마른 저수지의 석축 둑. 앞뒤 창병의 벽은 쓰러뜨리면 뒤에서 메운다. 발데릭(칠 수 없음)이 명령을 내린다.
 * 둑 밑동의 굄돌 셋 — 첫 굄돌을 빼면 그 아래 이미 기병이 와 있다(「…읽혔어.」). 셋을 다 빼면 둑 한 자락이 무너져 흙먼지(두 턴 적의 예고가 가려지고 눈이 먼다) — 무너진 비탈이 출구다.
 * 이기는 판이 아니라 빠져나가는 판.
 */
const B16: MapDef = {
  id: 'B16',
  name: '물러설 수 없는 자리',
  kind: 'breakthrough',
  place: '60장 · 마른 저수지의 둑',
  backdrop: 'bg.dry_dam',
  bgm: 'battle',
  objective: '둑 밑동의 굄돌 셋을 차일이 걷어차 둑을 무너뜨리고, 무너진 비탈(초록 칸)로 모두 빠져나간다. 아무도 쓰러지면 안 된다. 10턴',
  rows: [
    'oooooooooooo', //
    '.::::::::::.',
    '.::::::::::.',
    '.::::::::::.',
    'oooJJJoooo:#',
    'oo.....ooo##',
  ],
  units: () => [
    chail({ x: 4, y: 3 }, ['push', 'clang', 'shackle']),
    { ...soenAlly({ x: 5, y: 2 }, ['lull']), move: 1, carryable: true },
    dwik({ x: 3, y: 2 }, 6),
    arthurAlly({ x: 7, y: 2 }, { skills: ['sword', 'carry', 'drop'] }),
    eirisAlly({ x: 6, y: 1 }, ['shoot']),
    samAlly({ x: 6, y: 3 }),
    wallSpear('ws1', { x: 1, y: 1 }),
    undeadFoe('wu1', { x: 1, y: 2 }, { move: 1 }),
    wallSpear('ws2', { x: 1, y: 3 }),
    wallSpear('es1', { x: 9, y: 1 }),
    undeadFoe('eu1', { x: 9, y: 2 }, { move: 1 }),
    wallSpear('es2', { x: 9, y: 3 }),
    baldric({ x: 10, y: 4 }),
  ],
  maxRounds: 10,
  results: { 1: '무너진 둑으로 빠져나옴' },
  hints: [
    { text: '창의 벽은 쓰러뜨려도 뒤에서 메운다(「벽 한 장」). 드위크 · 아서가 앞뒤를 붙드는 동안, 차일이 둑 밑동의 굄돌(아래)을 「밀기」로 걷어찬다.', done: (s) => (s.flags?.wedges ?? 0) >= 1 },
    { text: '읽혔다 — 그래도 굄돌 셋을 다 빼면 둑 한 자락이 무너지고, 흙먼지가 모두의 눈을 가린다. 무너진 비탈(초록 칸)로!', done: (s) => !!s.flags?.collapsed },
  ],
  progress: (s) =>
    s.flags?.collapsed
      ? `빠져나간 사람 ${s.units.filter((u) => u.side === 'ally' && u.gone === 'escaped').length} / 6 · ${turnsLeft(s, 10)}`
      : `뺀 굄돌 ${s.flags?.wedges ?? 0} / 3 · ${turnsLeft(s, 10)}`,
  challenges: [
    { text: '8턴 안에', ok: (s) => s.round <= 8 },
    { text: '아서가 한 번도 상하지 않게', ok: (s) => getUnit(s, 'arthur').hp === getUnit(s, 'arthur').maxHp },
  ],
  tokens: [...UNDEAD_TOKENS, 'soldier', 'officer', 'baldric'],
  check: (s, when, c) => {
    const wedges = s.flags?.wedges ?? 0;
    if (wedges >= 1 && !s.flags?.read) {
      s.flags = { ...s.flags, read: 1 };
      c.emit({ t: 'text', at: { ...getUnit(s, 'chail').pos }, text: '「…읽혔어.」 둑 아래에 이미 기병이 와 있다', color: '#ffb0a0' });
      spawnUnit(c, cavalry('cav1', { x: 3, y: 5 }));
      spawnUnit(c, cavalry('cav2', { x: 5, y: 5 }));
    }
    if (wedges >= 3 && !s.flags?.collapsed) {
      for (let x = 2; x <= 6; x++) {
        s.terrain[idx(s, { x, y: 4 })] = 'ground';
        s.marks[idx(s, { x, y: 4 })] = 'exit';
        s.marks[idx(s, { x, y: 5 })] = 'exit';
      }
      s.flags = { ...s.flags, collapsed: 1, dust: s.round + 2 };
      s.hideIntentsUntil = s.round + 2;
      c.emit({ t: 'event', event: { kind: 'collapse', tiles: [2, 3, 4, 5, 6].map((x) => ({ x, y: 4 })) } });
      c.emit({ t: 'text', at: { x: 4, y: 4 }, text: '둑이 무너졌다 — 흙먼지!', color: '#e0c080' });
    }
    if (when === 'action' && s.flags?.collapsed) escapeOnExits(s, c);
    if (when === 'playerEnd' && (s.flags?.dust ?? 0) >= s.round) for (const e of enemies(s)) e.blind = true;
    if (when === 'roundEnd') {
      // 벽 한 장: 쓰러진 자리를 뒤에서 메운다(양쪽에 셋씩 더)
      for (const side of ['w', 'e'] as const) {
        const left = s.units.filter((u) => u.side === 'enemy' && u.id.startsWith(side) && onBoard(u)).length;
        const used = s.flags?.[`res_${side}`] ?? 0;
        if (left < 3 && used < 3 && !s.flags?.collapsed) {
          s.flags = { ...s.flags, [`res_${side}`]: used + 1 };
          spawnUnit(c, wallSpear(`${side}s${used + 3}`, { x: side === 'w' ? 0 : 11, y: 2 }));
        }
      }
    }
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '벽은 끝내 이가 하나도 빠지지 않았다. 처음부터 다시 해 보자.');
    if (allOut(s)) return { win: true, code: 1, title: '무너진 쪽으로', text: '흙먼지 속으로 여섯이 굴러떨어졌다. 발데릭은 쫓지 않았다. 고삐를 돌렸을 뿐이었다.' };
    if (when === 'roundEnd' && s.round >= 10) return lose('창의 벽이 닫혔다', '10턴 안에 둑을 빠져나가지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

/** B17 의 판. 금빛 칸(T) = 닫을 문 · Z = 헐겁게 해 둔 짐 더미(Y = 단단한 궤짝, 한 번 밀어야 헐거워진다) · C = 가장 무거운 보급 수레 · B = 굄목을 깎아 둔 통 · 왼쪽 위 E = 성벽 아래 틈 */
function b17Rows(extra: Record<string, number>): string[] {
  const traps = extra.traps ?? 1;
  return [
    '############', //
    '#E.Y....:#.#',
    '#.......##.#',
    `#...C.${traps >= 1 ? 'Z' : 'Y'}....#`,
    `#..${traps >= 2 ? 'B' : '.'}...${traps >= 3 ? 'B' : '.'}...#`,
    '####TT######',
    '#..........#',
    'E....R.....#',
    'E..........#',
    '############',
  ];
}
const B17_SPEARS = ['sp1', 'sp2', 'sp3', 'sp4', 'sp5', 'sp6'];
const B17_DECOYS = ['arthur', 'dwik', 'eiris'];
export const B17_GATE = [
  { x: 4, y: 5 },
  { x: 5, y: 5 },
];
const lureCount = (s: BattleState): number => B17_SPEARS.filter((id) => s.units.some((u) => u.id === id && (u.gone || u.pos.y >= 6))).length;
const b17Phase = (s: BattleState): number => (s.flags?.sealed ? 3 : (s.flags?.phase ?? 1));
const campSpear = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '창병', token: 'soldier', color: '#8f9aa8', pos, hp: 5, move: 2, skills: [], maxMorale: 3, ai: { shape: 'lunge', dmg: 1, targets: ['arthur'] } });
const hillGuard = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '언덕 경비', token: 'soldier', color: '#7f8a98', pos, hp: 5, move: 2, skills: [], maxMorale: 3, ai: { shape: 'melee', dmg: 1, targets: ['chail'], only: true } });
function reveal(s: BattleState, c: Ctx, why: string): void {
  const ch = getUnit(s, 'chail');
  if (!ch.hidden) return;
  ch.hidden = false;
  s.flags = { ...s.flags, seen: 1 };
  c.emit({ t: 'text', at: { ...ch.pos }, text: `두건이 벗겨졌다 — ${why}`, color: '#ffb0a0' });
}

registerCommander('B17', {
  plan: (c, e) => {
    const s = c.s;
    const phase = b17Phase(s);
    if (phase === 3) return order(e, 'clear', '「짐을 치워라.」 — 아무도 오지 않는다', []);
    const cmd = pickOrder(s, phase === 1 ? ['tighten', 'spears', 'collect', 'cavalry'] : ['spears', 'guard', 'collect']);
    if (cmd === 'spears') {
      const seen = s.units.filter((a) => a.side === 'ally' && onBoard(a) && !a.hidden);
      const t = seen[Math.floor(roll(s.seed, s.round, 'baldric-t') * seen.length)];
      if (t) return order(e, cmd, '「창끝을 모아라.」 — 예고된 세 칸에 일제히 찌른다', spearTiles(s, t), orderDmg(s), t.id);
    }
    if (cmd === 'collect') {
      const at = [6, 7, 8].map((y) => ({ x: 10, y })).find((p) => isOpen(s, p));
      if (at) return order(e, cmd, '「회수반, 앞으로.」 — 판 가장자리에 눈 없는 것이 선다', [at]);
    }
    if (cmd === 'cavalry') {
      const at = [7, 8].map((y) => ({ x: 0, y })).find((p) => isOpen(s, p));
      if (at) return order(e, cmd, '「기병, 퇴로를 막아라.」 — 출구 칸에 기병이 와 선다(두 턴)', [at]);
    }
    if (cmd === 'guard') return order(e, cmd, '「짐을 지켜라.」 — 언덕 발치의 경비가 짐 쪽으로 온다', []);
    return order(e, 'tighten', '「그물을 조여라.」 — 창병들이 한 걸음씩 더 다가온다', []);
  },
  exec: (c, e, intent) => {
    const s = c.s;
    const cmd = intent.gimmick?.cmd;
    const n = (s.flags?.spawned ?? 0) + 1;
    if (cmd === 'tighten') {
      for (const u of s.units) {
        if (!B17_SPEARS.includes(u.id)) continue;
        const t = nearestVisible(s, u.pos);
        if (t) stepToward(c, u, t.pos);
      }
    } else if (cmd === 'spears') volley(c, intent.tiles, intent.dmg);
    else if (cmd === 'collect' && intent.tiles[0]) {
      s.flags = { ...s.flags, spawned: n };
      spawnUnit(c, undeadFoe(`rec${n}`, intent.tiles[0]), true);
    } else if (cmd === 'cavalry' && intent.tiles[0]) {
      s.flags = { ...s.flags, spawned: n, [`cav${n}`]: s.round + 2 };
      spawnUnit(c, cavalry(`cav${n}`, intent.tiles[0]), true);
    } else if (cmd === 'guard') {
      const ch = getUnit(s, 'chail');
      for (const g of ['guard1', 'guard2']) {
        const u = getUnit(s, g);
        stepToward(c, u, ch.pos, 2);
        if (onBoard(u) && onBoard(ch) && dist(u.pos, ch.pos) <= 1) reveal(s, c, '「저 인부, 뭐 하는 거야!」');
      }
    } else if (cmd === 'clear') c.emit({ t: 'text', at: { ...e.pos }, text: '「…너였나.」', color: '#c0c0d0' });
  },
});

/**
 * B17 「가장 약한 손이 여는 문」(62장, 보스전 · 큰 판): 새벽 안개의 발데릭 진영. 북쪽 언덕(2×2)의 발데릭은 칠 수 없고, 턴마다 명령을 하나 내린다(무작위 · 예고).
 * 1단계 미끼: 아서 · 드위크 · 에이리스가 창병을 문 밖으로 끌어낸다(셋이 나오면 2단계). 2단계 문 닫기: 두건을 쓴 차일이 수레와 헐거운 짐 더미를 문짝처럼 돌려 앉히고 빗장을 비튼다.
 * 3단계 빠져나가기: 모두 출구로(차일은 성벽 아래 틈으로도). extra.traps = 61장 잠입에서 심어 둔 일(헐거운 짐 더미 수).
 */
const B17: MapDef = {
  id: 'B17',
  name: '가장 약한 손이 여는 문',
  kind: 'breakthrough',
  place: '62장 · 발데릭의 진영',
  backdrop: 'bg.baldric_camp',
  bgm: 'battle',
  objective: '미끼가 창병을 문 밖으로 끌어내면, 차일이 문(금빛 두 칸)을 막고 빗장을 건다. 문을 닫고 모두 빠져나가면 이긴다. 12턴',
  rows: b17Rows,
  units: () => [
    { ...chail({ x: 2, y: 3 }, ['push', 'swing', 'bolt']), hidden: true },
    arthurAlly({ x: 9, y: 7 }, { vip: true }),
    dwik({ x: 10, y: 8 }, 6),
    eirisAlly({ x: 10, y: 6 }, ['shoot']),
    campSpear('sp1', { x: 5, y: 1 }),
    campSpear('sp2', { x: 6, y: 1 }),
    campSpear('sp3', { x: 7, y: 1 }),
    campSpear('sp4', { x: 6, y: 2 }),
    campSpear('sp5', { x: 7, y: 2 }),
    campSpear('sp6', { x: 7, y: 3 }),
    hillGuard('guard1', { x: 8, y: 3 }),
    hillGuard('guard2', { x: 9, y: 3 }),
    baldric({ x: 8, y: 1 }),
  ],
  maxRounds: 12,
  results: { 1: '문을 닫고 빠져나옴' },
  hints: [
    { text: '1단계 「미끼」: 창병은 아서를 노린다. 미끼 셋이 들판에서 버티며 창병을 문 밖으로 끌어내자(셋이 나오면 2단계). 두건을 쓴 차일은 아무도 노리지 않는다.', done: (s) => b17Phase(s) >= 2 },
    {
      text: '2단계 「문 닫기」: 차일이 수레 곁에서 「문짝 돌려세우기」, 헐거운 짐 더미 곁에서 또 한 번 — 문 칸 둘이 막히면 「빗장 비틀기」. (1단계에 문을 막으면 경비가 알아챈다 · 단단한 궤짝은 한 번 밀어야 헐거워진다)',
      done: (s) => !!s.flags?.sealed,
    },
    { text: '3단계 「빠져나가기」: 모두 출구로. 차일은 왼쪽 위 성벽 아래 틈(초록 칸)으로도 나갈 수 있다.', done: () => false },
  ],
  progress: (s) => {
    const phase = b17Phase(s);
    const head = phase === 1 ? `1단계 미끼 · 문 밖의 창병 ${lureCount(s)} / 3` : phase === 2 ? '2단계 문 닫기' : `3단계 빠져나가기 · ${s.units.filter((u) => u.side === 'ally' && u.gone === 'escaped').length} / 4`;
    return `${head} · ${turnsLeft(s, 12)}${getUnit(s, 'chail').hidden ? ' · 두건' : ''}`;
  },
  challenges: [
    { text: '두건이 벗겨지기 전에 문을 닫는다', ok: (s) => (s.flags?.sealedHidden ?? 0) === 1 },
    { text: '미끼가 한 번도 상하지 않게', ok: (s) => B17_DECOYS.every((id) => getUnit(s, id).hp === getUnit(s, id).maxHp) },
  ],
  tokens: [...UNDEAD_TOKENS, 'soldier', 'officer', 'baldric'],
  check: (s, when, c) => {
    const ch = getUnit(s, 'chail');
    if (b17Phase(s) === 1 && lureCount(s) >= 3) {
      s.flags = { ...s.flags, phase: 2 };
      c.emit({ t: 'text', at: { x: 5, y: 5 }, text: '창병 대오가 문 밖으로 쏟아졌다 — 지금이에요!', color: '#f0c56c' });
    }
    if (b17Phase(s) === 1 && ch.hidden && B17_GATE.some((p) => propAt(s, p))) reveal(s, c, '「문 앞에서 뭘 하는 거냐!」');
    if (ch.hidden && ch.hp < ch.maxHp) reveal(s, c, '맞은 인부가 장갑을 드러냈다');
    if (s.flags?.sealed && s.flags.sealedHidden === undefined) {
      s.flags = { ...s.flags, sealedHidden: ch.hidden ? 1 : 0 };
      c.emit({ t: 'text', at: { x: 8, y: 1 }, text: '그 무엇도 뚫지 못한 방벽이, 오늘 처음으로 제 주인을 가두었다', color: '#f0c56c' });
    }
    if (when === 'action') {
      const who = [...(b17Phase(s) >= 2 ? B17_DECOYS : []), ...(s.flags?.sealed ? ['chail'] : [])];
      if (who.length) escapeOnExits(s, c, who);
    }
    if (when === 'roundEnd') {
      for (const u of s.units) {
        const until = s.flags?.[u.id];
        if (u.id.startsWith('cav') && onBoard(u) && until !== undefined && s.round >= until) {
          c.emit({ t: 'text', at: { ...u.pos }, text: '기병이 물러갔다', color: '#9fd68a' });
          goAway(c, u, 'retreat');
        }
      }
    }
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '그물이 조여들었다. 처음부터 다시 해 보자.');
    if (s.flags?.sealed && allOut(s)) {
      return { win: true, code: 1, title: '문이 닫혔다', text: '소금에 절인 무 자루와 마초 더미와 콩 가마니 한복판에서, 장군이 처음으로 눈썹을 꿈틀했다. 「…너였나.」' };
    }
    if (when === 'roundEnd' && s.round >= 12) return lose('날이 밝았다', '12턴 안에 문을 닫고 빠져나가지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

const B18_REFUGEES = ['brandt', 'orc_mom', 'elf_lone', 'spirit_lone'];
const threader = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '실잡이', token: 'threader', color: '#b89ad8', pos, hp: 4, move: 1, skills: [], maxMorale: 2, ai: { shape: 'line', dmg: 1, targets: B18_REFUGEES } });

/**
 * B18 「행렬을 지키는 손」(만약 · 왕 없는 강): 서쪽 행렬의 여울목. 행렬 넷이 북쪽 둑(초록 칸)으로 건넌다.
 * 남쪽에서 회수반의 눈 없는 것들(2턴째 둘 더), 3턴째 벨류엔의 실잡이 — 실잡이를 물리치면 쓰러져 있던 눈 없는 것들의 실이 끊긴다.
 * 셋 이상 건너면 이긴다(넷 모두면 결과 2).
 */
const B18: MapDef = {
  id: 'B18',
  name: '행렬을 지키는 손',
  kind: 'breakthrough',
  place: '만약 · 서쪽 행렬의 여울목',
  backdrop: 'bg.ford_column',
  bgm: 'battle',
  objective: '행렬 넷(브란트 · 오크 어미 · 엘프 · 정령)이 여울을 건너 북쪽 둑(초록 칸)으로 — 셋 이상. 둘을 잃거나 동료가 쓰러지면 진다. 8턴',
  rows: [
    '###EEEE###', //
    '#,,,..,,,#',
    '#~~~::~~~#',
    '#~~~::~~~#',
    '#,,.....,#',
    '#,.......#',
    '#........#',
    '#........#',
  ],
  units: () => [
    chail({ x: 4, y: 6 }, ['push', 'clang', 'shackle', 'carry', 'drop']),
    { ...soenAlly({ x: 5, y: 1 }, ['lull']), hp: 4 },
    dwik({ x: 3, y: 6 }, 6),
    arthurAlly({ x: 6, y: 6 }),
    eirisAlly({ x: 7, y: 5 }, ['shoot']),
    { id: 'orc_guard', name: '행렬의 오크 전사', side: 'ally', token: 'orc_warrior', color: '#7d8f5a', pos: { x: 2, y: 5 }, hp: 6, move: 2, skills: ['bash'] },
    { id: 'brandt', name: '브란트', side: 'ally', token: 'brandt', color: '#9a8f86', pos: { x: 4, y: 5 }, hp: 3, move: 1, skills: [], carryable: true },
    { id: 'orc_mom', name: '오크 어미와 아이', side: 'ally', token: 'orc_mother', color: '#988a6a', pos: { x: 5, y: 5 }, hp: 4, move: 2, skills: [] },
    { id: 'elf_lone', name: '숲을 잃은 엘프', side: 'ally', token: 'elf_elder', color: '#c9d8a8', pos: { x: 3, y: 4 }, hp: 3, move: 2, skills: [] },
    { id: 'spirit_lone', name: '홀로 남은 정령', side: 'ally', token: 'spirit_lone', color: '#9fc8e0', pos: { x: 6, y: 4 }, hp: 2, move: 2, skills: [] },
    undeadFoe('r1', { x: 2, y: 7 }),
    undeadFoe('r2', { x: 4, y: 7 }),
    undeadFoe('r3', { x: 6, y: 7 }),
    undeadFoe('r4', { x: 8, y: 7 }),
  ],
  waves: [
    { round: 2, units: [undeadFoe('r5', { x: 1, y: 7 }), undeadFoe('r6', { x: 8, y: 6 })] },
    { round: 3, units: [threader('threader', { x: 5, y: 7 })] },
  ],
  maxRounds: 8,
  results: { 1: '행렬 셋이 여울을 건넘', 2: '행렬 넷이 모두 건넘' },
  hints: [
    { text: '행렬은 싸우지 못하고 걷기만 한다(브란트는 한 칸 — 차일이 업을 수 있다). 여울(돌 칸)을 건너 북쪽 초록 칸으로.', done: (s) => B18_REFUGEES.some((id) => getUnit(s, id).gone === 'escaped') },
    { text: '3턴째 오는 실잡이를 물리치면, 쓰러져 있던 눈 없는 것들의 실이 끊긴다. 소엔은 눈 없는 것 곁에서 상한다.', done: () => false },
  ],
  progress: (s) => `건넌 행렬 ${B18_REFUGEES.filter((id) => getUnit(s, id).gone === 'escaped').length} / 4 · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '넷 모두', ok: (s) => B18_REFUGEES.every((id) => getUnit(s, id).gone === 'escaped') },
    { text: '실잡이를 물리친다', ok: (s) => !!s.flags?.cut },
  ],
  tokens: UNDEAD_TOKENS,
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c, B18_REFUGEES);
    const th = s.units.find((u) => u.id === 'threader');
    if (th?.gone && !s.flags?.cut) {
      s.flags = { ...s.flags, cut: 1 };
      for (const e of s.units) {
        if (!isUndead(e) || !onBoard(e) || !e.down) continue;
        c.emit({ t: 'text', at: { ...e.pos }, text: '실이 끊겼다', color: '#9fd0ff' });
        goAway(c, e, 'rest');
      }
    }
    const refugees = B18_REFUGEES.map((id) => getUnit(s, id));
    if (refugees.filter((u) => u.gone === 'ko').length >= 2) return lose('행렬 둘을 잃었다', '여울이 붉게 물들었다. 처음부터 다시 해 보자.');
    const fallen = s.units.find((u) => u.side === 'ally' && u.gone === 'ko' && !B18_REFUGEES.includes(u.id));
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '행렬을 지키던 손 하나가 꺾였다. 처음부터 다시 해 보자.');
    if (when === 'playerEnd') {
      const r = deathAura(s, c);
      if (r) return r;
    }
    const out = refugees.filter((u) => u.gone === 'escaped').length;
    const win = (code: number): BattleResult => ({
      win: true,
      code,
      title: '여울을 건넜다',
      text: code === 2 ? '마지막으로 브란트가 둑에 올라섰다. 「…이 늙은이 이름을 기억해 준다면, 그걸로 됐네.」' : '셋이 건넜다. 건너지 못한 하나의 이름을, 차일은 입속으로 여러 번 불렀다.',
    });
    if (out >= 3 && refugees.every((u) => u.gone)) return win(out === 4 ? 2 : 1);
    if (when === 'roundEnd' && s.round >= 8) return out >= 3 ? win(1) : lose('여울이 막혔다', '8턴 안에 행렬을 건네지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

const orcWarden = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '가족을 지키는 오크', token: 'orc_warrior', color: '#6f7d4a', pos, hp: 6, move: 0, skills: [], maxMorale: 4, ai: { shape: 'melee', dmg: 1 } });
const orcYouth = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '성난 젊은 오크', token: 'orc_young', color: '#8a9a5b', pos, hp: 3, move: 2, skills: [], maxMorale: 2, ai: { shape: 'melee', dmg: 1, targets: ['rory', 'sam'] } });

/**
 * SM1 「서른 걸음」(샘 외전 2장): 숲 어귀의 새벽. 반지를 낀 도련님(로리)이 2턴 끝에 반지 앓이로 쓰러진다 — 샘이 업어 진영(서쪽 초록 칸)으로.
 * 오크 전사들은 가족 곁만 지킨다(움직이지 않는다 — 곁에 서지 않으면 치지 않는다). 3턴째 성난 젊은 오크 둘이 쫓아온다. 반지는 한 번.
 */
const SM1: MapDef = {
  id: 'SM1',
  name: '서른 걸음',
  kind: 'puzzle',
  place: '샘 외전 · 숲 어귀의 새벽',
  backdrop: 'bg.hobbit_garden',
  bgm: 'tension',
  objective: '도련님(로리)과 함께 서쪽 진영(초록 칸)으로 돌아간다. 오크 전사 곁(단검이 빛나는 칸)은 피하자. 둘 중 하나라도 쓰러지면 진다. 8턴',
  rows: [
    '#########', //
    'E,,,,H,,#',
    'E,.,,,,.,',
    '#,N.,,N,,',
    '#,,,.,,,,',
    '#,,H,,,,#',
    '#########',
  ],
  units: () => [
    samAlly({ x: 8, y: 3 }, { skills: ['ring', 'carry', 'drop', 'trap'], move: 2, vip: true }),
    { id: 'rory', name: '로리', side: 'ally', token: 'young_master', color: '#c0c8b0', pos: { x: 8, y: 4 }, hp: 3, move: 2, skills: [], carryable: true, vip: true },
    orcWarden('w1', { x: 2, y: 1 }),
    orcWarden('w2', { x: 4, y: 5 }),
    orcWarden('w3', { x: 6, y: 4 }),
  ],
  waves: [{ round: 3, units: [orcYouth('y1', { x: 8, y: 2 }), orcYouth('y2', { x: 7, y: 5 })] }],
  maxRounds: 8,
  results: { 1: '도련님을 업고 진영으로 돌아옴' },
  hints: [
    { text: '오크 전사는 움직이지 않는다 — 곁(앞뒤 양옆 한 칸)에 서지 않으면 치지 않는다. 그들은 가족을 지키고 있을 뿐이다.', done: (s) => s.round >= 2 },
    { text: '도련님이 쓰러졌다. 샘이 「업기」로 업자. 반지는 한 번, 3칸을 보이지 않게 건너간다.', done: (s) => !!getUnit(s, 'rory').carriedBy || getUnit(s, 'rory').gone === 'escaped' },
  ],
  progress: (s) => `진영까지 · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '아무도 상하지 않게', ok: (s) => s.stats.allyDamage === 0 },
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
  ],
  tokens: ['orc_young'],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c);
    const rory = getUnit(s, 'rory');
    if (when === 'roundEnd' && s.round === 2 && rory.move > 0 && !rory.gone) {
      rory.move = 0;
      c.emit({ t: 'text', at: { ...(rory.carriedBy ? getUnit(s, rory.carriedBy).pos : rory.pos) }, text: '도련님이 무릎을 꿇었다 — 반지를 낀 손이 떨린다', color: '#d8c8a0' });
    }
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '서른 걸음이, 그날은 너무 멀었다. 처음부터 다시 해 보자.');
    if (allOut(s)) return { win: true, code: 1, title: '진영으로 돌아왔다', text: '샘의 단검은 끝내 오크 쪽을 겨누지 않았다. 등 뒤의 도련님은, 반지를 빼지 않았다.' };
    if (when === 'roundEnd' && s.round >= 8) return lose('해가 떴다', '8턴 안에 진영으로 돌아가지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

const DW1_SIX = ['dwik', 'hag', 'marde', 'skal', 'kvel', 'tun'];
const DW1_VEIN = { x: 6, y: 2 };
const mineGuard = (id: string, pos: Pos, shape: 'melee' | 'lunge' = 'melee'): UnitSpec =>
  foe({ id, name: '갱도 경비', token: 'soldier', color: '#8f9aa8', pos, hp: 4, move: 2, skills: [], maxMorale: 3, ai: { shape, dmg: 1 } });
const dwarf = (id: string, name: string, pos: Pos, hp: number, skills: SkillId[], more: Partial<UnitSpec> = {}): UnitSpec => ({ id, name, side: 'ally', token: id, color: '#b8643f', pos, hp, move: 2, skills, ...more });

/**
 * DW1 「광맥을 읽는 자」(드위크 외전 2장): 인간이 파 들어간 갱도. 마르데가 광맥 칸(금빛)에 닿아 한 턴을 머물고(턴 끝을 맞고) 갱도 입구(초록 칸)로 돌아온다.
 * 여섯 모두 살아서 나온다 — 그 뒤의 일은 이야기가 정한다. 크벨(길잡이)은 마르데를 업을 수 있다.
 */
const DW1: MapDef = {
  id: 'DW1',
  name: '광맥을 읽는 자',
  kind: 'breakthrough',
  place: '드위크 외전 · 인간이 파 들어간 갱도',
  backdrop: 'bg.dwarf_town',
  bgm: 'battle',
  objective: '마르데가 광맥 칸(금빛)에서 한 턴을 머문 뒤 갱도 입구(서쪽 초록 칸)로 돌아오면 이긴다. 여섯 가운데 아무도 쓰러지면 안 된다. 10턴',
  rows: [
    '##########', //
    '#..:#::::#',
    '#..:::T::#',
    'E...#:::.#',
    'E....:R..#',
    '#..#::...#',
    '#.....:..#',
    '##########',
  ],
  units: () => [
    dwik({ x: 2, y: 4 }, 6, { vip: false }),
    dwarf('hag', '보그문', { x: 2, y: 3 }, 7, ['shove']),
    dwarf('marde', '마르데', { x: 1, y: 4 }, 3, [], { carryable: true }),
    dwarf('skal', '헬가', { x: 3, y: 4 }, 5, ['cleave']),
    dwarf('kvel', '크벨', { x: 1, y: 2 }, 5, ['carry', 'drop'], { move: 4 }),
    dwarf('tun', '툰', { x: 2, y: 5 }, 4, ['trip']),
    foe({ id: 'overseer', name: '갱도 감독', token: 'overseer', color: '#6f7f99', pos: { x: 8, y: 3 }, hp: 5, move: 2, skills: [], maxMorale: 4, ai: { shape: 'melee', dmg: 1, targets: ['marde'] } }),
    mineGuard('g1', { x: 6, y: 1 }),
    mineGuard('g2', { x: 8, y: 2 }, 'lunge'),
    mineGuard('g3', { x: 7, y: 5 }),
  ],
  maxRounds: 10,
  results: { 1: '광맥을 읽고 여섯이 함께 나옴' },
  hints: [
    { text: '마르데가 광맥 칸(금빛)에서 턴 끝을 맞으면 돌을 읽는다. 크벨이 업고 달리면 빠르다(업힌 채로도 읽는다).', done: (s) => !!s.flags?.read },
    { text: '읽었다 — 이제 여섯 모두 서쪽 갱도 입구로. 아무도 두고 가지 않는다.', done: () => false },
  ],
  progress: (s) => `${s.flags?.read ? `광맥을 읽었다 · 나온 사람 ${DW1_SIX.filter((id) => getUnit(s, id).gone === 'escaped').length} / 6` : '광맥까지'} · ${turnsLeft(s, 10)}`,
  challenges: [
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
    { text: '마르데가 한 번도 상하지 않게', ok: (s) => getUnit(s, 'marde').hp === getUnit(s, 'marde').maxHp },
  ],
  check: (s, when, c) => {
    const marde = getUnit(s, 'marde');
    const at = marde.carriedBy ? getUnit(s, marde.carriedBy).pos : marde.pos;
    if (when === 'roundEnd' && !s.flags?.read && !marde.gone && same(at, DW1_VEIN)) {
      s.flags = { ...s.flags, read: 1 };
      c.emit({ t: 'text', at: { ...at }, text: '「…캐서는 안 돼. 이 돌은.」', color: '#f0c56c' });
    }
    if (when === 'action') escapeOnExits(s, c, s.flags?.read ? undefined : DW1_SIX.filter((id) => id !== 'marde' && id !== 'kvel'));
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '여섯이 들어간 갱도에서, 여섯이 나와야 했다. 처음부터 다시 해 보자.');
    if (s.flags?.read && marde.gone === 'escaped') return { win: true, code: 1, title: '여섯이 나왔다', text: '마르데가 돌가루 묻은 손을 털었다. 「저 광맥은, 캐서는 안 되는 거였어.」 그날 저녁까지는, 여섯이었다.' };
    if (when === 'roundEnd' && s.round >= 10) return lose('갱도가 막혔다', '10턴 안에 광맥을 읽고 나오지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

const wolf = (id: string, pos: Pos): UnitSpec => foe({ id, name: '늑대', token: 'wolf', color: '#7a7a80', pos, hp: 3, move: 3, skills: [], maxMorale: 2, ai: { shape: 'melee', dmg: 1, targets: ['sam'] } });

/**
 * EI1 「늪의 호빗」(에이리스 외전 2장): 숲속의 늪. 길을 잃은 샘(이동 2)을 늪 밖(북서쪽 초록 칸)으로. 늑대 넷이 샘을 노리고, 덫 사냥꾼 둘(사람 — 에이리스는 쏘지 않는다)이 앞길에 올가미를 놓는다.
 * 진창에서 걸음을 마친 늑대는 발이 빠진다. 에이리스는 밧줄로 샘을 끌어올 수 있다.
 */
const EI1: MapDef = {
  id: 'EI1',
  name: '늪의 호빗',
  kind: 'puzzle',
  place: '에이리스 외전 · 숲속의 늪',
  backdrop: 'bg.forest_bog',
  bgm: 'tension',
  objective: '샘을 늪 밖(북서쪽 초록 칸)으로 데려간다. 샘이나 에이리스가 쓰러지면 진다. 7턴',
  rows: [
    '#EE#######', //
    '#,,,mm,,,#',
    '#,mmmm,H,#',
    '#,m,,mm,,#',
    '#,,mmm,m,#',
    '#H,,m,,,,#',
    '#,,,,,mm,#',
    '##########',
  ],
  units: () => [
    samAlly({ x: 6, y: 5 }, { skills: ['trap'], move: 2, carryable: true, vip: true }),
    { ...eirisAlly({ x: 7, y: 4 }, ['shoot', 'tow']), move: 4, vip: true },
    wolf('wolf1', { x: 8, y: 1 }),
    wolf('wolf2', { x: 8, y: 6 }),
    wolf('wolf3', { x: 1, y: 6 }),
    wolf('wolf4', { x: 4, y: 6 }),
    untouchable('trap1', '덫 사냥꾼', 'trapper', '#8a7a5a', { x: 1, y: 3 }, 'trapper'),
    untouchable('trap2', '덫 사냥꾼', 'trapper', '#8a7a5a', { x: 8, y: 3 }, 'trapper'),
  ],
  maxRounds: 7,
  results: { 1: '샘을 늪 밖으로 데려감' },
  hints: [
    { text: '늑대는 샘을 노린다. 진창(갈색 칸)에서 걸음을 마친 늑대는 발이 빠진다. 에이리스의 「밧줄 던지기」는 한 줄 3칸 안의 샘을 2칸 끌어온다.', done: (s) => s.round >= 2 },
    { text: '덫 사냥꾼은 사람이다 — 에이리스는 쏘지 않는다. 붉은 칸(올가미)에서 턴을 마치면 발이 묶인다.', done: () => false },
  ],
  progress: (s) => `늪 밖까지 · ${turnsLeft(s, 7)}`,
  challenges: [
    { text: '샘이 한 번도 상하지 않게', ok: (s) => getUnit(s, 'sam').hp === getUnit(s, 'sam').maxHp },
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c, ['sam']);
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '늪은 길을 잃은 이에게 너그럽지 않았다. 처음부터 다시 해 보자.');
    if (getUnit(s, 'sam').gone === 'escaped') return { win: true, code: 1, title: '늪을 빠져나왔다', text: '「…길만 알려 주려고 했는데.」 에이리스는 활을 내리고, 호빗의 젖은 신발을 내려다보았다.' };
    if (when === 'roundEnd' && s.round >= 7) return lose('해가 졌다', '7턴 안에 늪을 빠져나가지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

/**
 * H10 「일어선 것들」(용사 14장): 밤의 진영 안쪽. 실이 끊긴 눈 없는 것 다섯이 소리를 좇아 천막 쪽으로 걷는다.
 * 벨류엔의 실잡이(움직이지 않는다)가 실을 다시 꿰는 동안(5턴) 그를 지킨다. 베어도 다시 일어난다 — 넘어뜨리고, 묶고, 길을 막는다. 증표 없음.
 */
const H10: MapDef = {
  id: 'H10',
  name: '일어선 것들',
  kind: 'breakthrough',
  place: '용사 14장 · 진영 안쪽',
  backdrop: 'bg.frost_yard',
  bgm: 'tension',
  objective: '실잡이가 실을 다시 꿰는 5턴 동안 그를 지킨다. 눈 없는 것은 베어도 다시 일어난다. 실잡이나 루카가 쓰러지면 진다',
  rows: [
    '####.####', //
    '#,,...,,#',
    '#.......#',
    '#..N.N..#',
    '.........',
    '#.......#',
    '#.N...N.#',
    '####.####',
  ],
  units: (extra) => [
    luka({ x: 4, y: 2 }, extra),
    otto({ x: 4, y: 4 }),
    leon({ x: 3, y: 4 }, { skills: ['shove', 'shackle'] }),
    ...withGuest(extra, isolde({ x: 5, y: 4 })),
    { id: 'threader', name: '실잡이', side: 'ally', token: 'threader', color: '#b89ad8', pos: { x: 4, y: 3 }, hp: 6, move: 0, skills: [], vip: true },
    undeadFoe('h1', { x: 4, y: 0 }, { ai: { shape: 'melee', dmg: 1, targets: ['threader'] } }),
    undeadFoe('h2', { x: 0, y: 4 }, { ai: { shape: 'melee', dmg: 1, targets: ['threader'] } }),
    undeadFoe('h3', { x: 8, y: 4 }, { ai: { shape: 'melee', dmg: 1, targets: ['threader'] } }),
    undeadFoe('h4', { x: 4, y: 7 }, { ai: { shape: 'melee', dmg: 1, targets: ['threader'] } }),
    undeadFoe('h5', { x: 1, y: 1 }, { token: 'frost_spear', ai: { shape: 'melee', dmg: 1, targets: ['threader'] } }),
  ],
  maxRounds: 5,
  results: { 1: '실잡이를 지켰다' },
  hints: [
    { text: '눈 없는 것은 체력이 0이 되어도 다음 턴 다시 일어난다. 실잡이 곁을 막아서고, 넘어뜨리고(창 자루 걸기 · 방패 치기), 묶자(사슬 · 발 묶는 주문).', done: (s) => s.round >= 2 },
  ],
  progress: (s) => `실을 꿰는 중 · ${turnsLeft(s, 5)}`,
  challenges: [
    { text: '실잡이가 한 번도 상하지 않게', ok: (s) => getUnit(s, 'threader').hp === getUnit(s, 'threader').maxHp },
    { text: '눈 없는 것 둘 이상을 사슬로 묶는다', ok: (s) => s.units.filter((u) => isUndead(u) && u.bound > 0).length >= 2 },
  ],
  tokenText: '이 판은 전공 증표가 나오지 않는다(눈 없는 것은 쓰러지지 않는다)',
  check: (s, when) => {
    if (when === 'roundEnd' && s.round >= 5) return { win: true, code: 1, title: '실이 다시 꿰였다', text: '실잡이가 손가락을 튕기자, 눈 없는 것들이 일제히 멈춰 섰다. 루카는 그중 하나의 얼굴을 알고 있었다.' };
    return null;
  },
};

const H11_MATES = ['otto', 'fritz', 'rider1', 'rider2'];
const H11_ROWS = [
  '::::::::::', //
  '::::::::::',
  '.rrrrrrrr.',
  '.rrrrrrrr.',
  ',,,,,,,,,,',
  ',,,,,,,,,,',
  ',,,,,,,,,,',
];
const rider = (id: string, pos: Pos): UnitSpec => ({ id, name: '기병', side: 'ally', token: 'officer', color: '#6f7f99', pos, hp: 5, move: 3, skills: ['haul'], tied: 1 });

/**
 * H11 「무너지는 둑」(용사 16장): 저수지 둑의 남쪽 비탈. 둑 위의 칠 수 없는 이들(짐꾼 · 도끼의 드워프 · 마비 화살의 엘프)이 판을 흔든다.
 * 3턴 끝에 둑 한 자락이 무너진다(붉은 테 칸). 진창에 빠진 동료(오토 · 프리츠 · 기병 둘)를 끌어내 그 칸 밖으로. 결과 = 1 + 살린 수. 증표 없음.
 */
const H11: MapDef = {
  id: 'H11',
  name: '무너지는 둑',
  kind: 'puzzle',
  place: '용사 16장 · 저수지 둑의 남쪽 비탈',
  backdrop: 'bg.dry_dam',
  bgm: 'tension',
  objective: '3턴 끝에 붉은 테 칸이 무너진다. 진창에 빠진 동료를 「끌어내기」로 빼내 그 칸 밖으로. 루카가 쓰러지면 진다',
  rows: H11_ROWS,
  units: (extra) => [
    luka({ x: 3, y: 5 }, extra, ['haul']),
    ...withGuest(extra, isolde({ x: 6, y: 5 }, { skills: ['spear', 'snare', 'haul'] })),
    otto({ x: 2, y: 3 }, { skills: ['polesweep', 'haul'], tied: 1 }),
    fritz({ x: 4, y: 2 }, { skills: ['blade', 'haul'], tied: 1 }),
    rider('rider1', { x: 6, y: 3 }),
    rider('rider2', { x: 8, y: 2 }),
    untouchable('porter', '두건의 짐꾼', 'chail', '#e0b26a', { x: 2, y: 0 }, 'chail'),
    untouchable('axe', '도끼의 드워프', 'dwik', '#b8643f', { x: 5, y: 1 }, 'axe'),
    untouchable('archer', '마비 화살의 엘프', 'eiris', '#c9d8a8', { x: 8, y: 0 }, 'eiris'),
  ],
  maxRounds: 3,
  flood: [{ round: 3, kind: 'collapse', tiles: H11_ROWS.flatMap((row, y) => [...row].flatMap((ch, x) => (ch === 'r' ? [{ x, y }] : []))) }],
  events: { kinds: [], chance: 0, words: { next: '둑이 무너진다', warn: '둑이 흔들린다', hit: '둑이 무너졌다!' } },
  results: { 1: '아무도 끌어내지 못함', 2: '하나를 끌어냄', 3: '둘을 끌어냄', 4: '셋을 끌어냄', 5: '넷 모두 끌어냄' },
  hints: [
    { text: '붉은 테 칸은 3턴 끝에 무너진다. 진창에 빠진 동료 곁에서 「끌어내기」 — 빠져나온 동료는 다음 턴부터 움직이고, 다른 동료를 끌어낼 수도 있다.', done: () => false },
  ],
  progress: (s) => `끌어낸 동료 ${H11_MATES.filter((id) => !getUnit(s, id).tied).length} / 4 · ${turnsLeft(s, 3)}`,
  challenges: [
    { text: '넷 모두', ok: (s) => (s.result?.code ?? 0) === 5 },
    { text: '루카가 한 번도 상하지 않게', ok: (s) => getUnit(s, 'luka').hp === getUnit(s, 'luka').maxHp },
  ],
  tokenText: '이 판은 전공 증표가 나오지 않는다',
  check: (s, when, c) => {
    const onRoof = (u: Unit) => onBoard(u) && markAt(s, u.pos) === 'roof';
    const mates = H11_MATES.map((id) => getUnit(s, id));
    if (when === 'roundEnd' && s.round >= 3) {
      for (const u of mates) {
        if (!onRoof(u)) continue;
        c.emit({ t: 'text', at: { ...u.pos }, text: '둑과 함께 쓸려 갔다', color: '#c8a878' });
        goAway(c, u, 'fell');
      }
      const saved = mates.filter((u) => !u.gone).length;
      return { win: true, code: 1 + saved, title: '둑이 무너졌다', text: saved ? `흙먼지가 가라앉았을 때, ${saved}이 루카의 곁에서 기침을 하고 있었다.` : '흙먼지가 가라앉았을 때, 진창에는 아무도 남아 있지 않았다.' };
    }
    if (when === 'playerEnd' && mates.every((u) => !u.tied && !onRoof(u) && !u.gone)) {
      return { win: true, code: 5, title: '모두 끌어냈다', text: '마지막 기병이 비탈을 기어오른 순간, 등 뒤에서 둑이 통째로 내려앉았다.' };
    }
    return null;
  },
};

// ───────── 차일 5막 · 용사 5막(막별/5막.md 7절, 용사5막.md 6절) ─────────

const B19_ROWS = [
  '##SS####', //
  '#......#',
  '#......#',
  '#..I...#',
  '#....I.#',
  '#.I....#',
  'E......#',
];
/** 물은 턴마다 아래 줄부터 한 줄씩 차오른다(빗장 칸은 그대로) */
const B19_FLOOD = [1, 2, 3, 4, 5, 6].map((round) => {
  const y = B19_ROWS.length - round;
  return { round, kind: 'flood' as const, tiles: [...B19_ROWS[y]].flatMap((ch, x) => (ch === '.' || ch === 'E' ? [{ x, y }] : [])) };
});
/** y 줄이 물에 잠겼나: 지난 턴들의 차오름(소엔의 물방울이 멈춘 턴은 빼고) */
export const b19Wet = (s: BattleState, y: number): boolean => {
  if (s.flags?.drained) return false;
  const k = s.h - y;
  return k >= 1 && k < s.round && k !== (s.flags?.skip ?? 0);
};
const b19Rows = (s: BattleState): number => [...Array(s.h).keys()].filter((y) => b19Wet(s, y)).length;

/**
 * B19 「되풀이되는 밤」(77장, 퍼즐): 성 아래 지하 저수칸. 닫으라는 수문(위쪽) 아래로 검은 물이 아래 줄부터 차오른다.
 * 굵은 빗장 셋을 「빗장 풀기」로 빼면 수문이 젖혀지고 물이 옛 물길(왼쪽 아래 초록 칸)로 빠진다 — 그 뒤 옛 물길로 빠져나가면 이긴다.
 * 물에 잠긴 줄에서 차례를 마치면 체력 -1(곁에 샘이 있으면 끌어올린다). 차일 체력이 2 이하가 되면 한 번, 소엔의 물방울이 물을 한 번 멈춘다. 7턴.
 * extra.sam = 0 이면 샘이 없다(4막에서 떠났다)
 */
const B19: MapDef = {
  id: 'B19',
  name: '되풀이되는 밤',
  kind: 'puzzle',
  place: '77장 · 성 아래 지하 저수칸',
  backdrop: 'bg.morhan_cistern',
  bgm: 'tension',
  objective: '굵은 빗장 셋을 풀어 물을 빼고, 옛 물길(초록 칸)로 빠져나간다. 물에 잠긴 줄에서 차례를 마치면 상한다. 7턴',
  rows: B19_ROWS,
  units: (extra) => [
    { ...chail({ x: 3, y: 1 }, ['unbar', 'push']), hp: 5 },
    ...((extra.sam ?? 1) === 0 ? [] : [{ ...samAlly({ x: 4, y: 1 }, { skills: [] }), hidden: true }]),
  ],
  flood: B19_FLOOD,
  maxRounds: 7,
  results: { 1: '수문을 열고 빠져나옴' },
  hints: [
    { text: '물은 턴이 끝날 때마다 아래 줄부터 한 줄씩 찬다(파란 칸 예고). 가장 낮은 빗장부터 — 물에 잠기기 전에 그 곁에 서서 「빗장 풀기」.', done: (s) => (s.flags?.bars ?? 0) >= 1 },
    { text: '빗장 셋이 다 빠지면 물이 옛 물길로 빠진다. 왼쪽 아래 초록 칸으로 빠져나가자. 샘(보이지 않음) 곁이면 물에 잠겨도 끌어올려 준다.', done: () => false },
  ],
  progress: (s) => `푼 빗장 ${s.flags?.bars ?? 0} / 3${s.flags?.drained ? ' · 물이 빠졌다' : ` · 물 ${b19Rows(s)}줄`} · ${turnsLeft(s, 7)}`,
  challenges: [
    { text: '한 번도 물에 잠기지 않고', ok: (s) => !s.flags?.soaked },
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
  ],
  check: (s, when, c) => {
    const ch = getUnit(s, 'chail');
    if ((s.flags?.bars ?? 0) >= 3 && !s.flags?.drained) {
      s.flags = { ...s.flags, drained: 1 };
      s.nextEvent = null;
      for (let i = 0; i < s.terrain.length; i++) if (s.terrain[i] === 'water') s.terrain[i] = 'ground';
      c.emit({ t: 'text', at: { x: 2, y: 0 }, text: '수문이 젖혀졌다 — 물이 옛 물길로 빠진다', color: '#9fd0ff' });
    }
    if (when === 'action' && s.flags?.drained) escapeOnExits(s, c, ['chail']);
    if (ch.gone === 'escaped') return { win: true, code: 1, title: '수문을 열어 버렸다', text: '…수문을 닫으라 하셨는데 그만 열어 버렸으니, 이 일을 어쩌죠.' };
    if (when === 'playerEnd' && onBoard(ch)) {
      if (b19Wet(s, ch.pos.y)) {
        const sam = s.units.find((u) => u.id === 'sam' && onBoard(u));
        if (sam && dist(sam.pos, ch.pos) === 1) c.emit({ t: 'text', at: { ...ch.pos }, text: '샘이 끌어올렸다', color: '#d8b27a' });
        else {
          s.flags = { ...s.flags, soaked: 1 };
          c.emit({ t: 'text', at: { ...ch.pos }, text: '물에 잠겼다', color: '#9fd0ff' });
          damage(c, ch, 1);
          if (ch.gone) return lose('물이 다 찼다', '검은 물이 차일을 삼켰다. 처음부터 다시 해 보자.');
        }
      }
      if (ch.hp <= 2 && !s.flags?.drop && !s.flags?.drained) {
        s.flags = { ...s.flags, drop: 1, skip: s.round };
        s.nextEvent = null;
        c.emit({ t: 'text', at: { ...ch.pos }, text: '소매의 물방울이 흔들렸다 — 물이 한 번 멈춘다', color: '#8ec8ea' });
      }
    }
    if (when === 'roundEnd' && s.round >= 7) return lose('물이 다 찼다', '7턴 안에 수문을 열고 빠져나가지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

const B20_GATE = [4, 5, 6, 7].map((x) => ({ x, y: 0 }));
const B20_SIDE = { x: 3, y: 4 };
const b20Party = (extra: Record<string, number>): string[] =>
  ['chail', 'soen', 'dwik', 'eiris', 'sam', 'arthur'].filter((id) => !(id === 'dwik' && extra.left === 1) && !(id === 'eiris' && extra.left === 2) && !(id === 'sam' && extra.left === 3) && !(id === 'arthur' && (extra.arthur ?? 0) === 1));
const shieldGuard = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '방패병', token: 'escort', color: '#7a8090', pos, hp: 5, move: 1, skills: [], maxMorale: 4, ai: { shape: 'melee', dmg: 1 } });
const castleSpear = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '성의 창병', token: 'demon_guard', color: '#8f7a9a', pos, hp: 4, move: 3, skills: [], maxMorale: 3, ai: { shape: 'lunge', dmg: 1 } });

/**
 * B20 「복종하지 않는 무리」(79장, 큰 판, 죽이지 않는 판): 모르한의 안마당에서 바깥 성문까지. 성의 창병은 쓰러뜨려도 물러날 뿐이다.
 * 방패 벽과 성문 장교가 성문 마당 어귀를 막는다. 2턴 끝에 쪽문이 열린다(늙은 일꾼) — 옥좌 앞에서 왔으면(extra.throne) 3턴 끝.
 * 차일이 도르래 곁에서 「사슬 풀기」 → 성문이 오른다 → 모두 성문(초록 칸)으로. 아무도 쓰러지지 않고 모두 나가면 이긴다. 12턴.
 * extra.left = 4막에서 떠난 동료(1 드위크 · 2 에이리스 · 3 샘), extra.arthur = 1 이면 아서가 떠났다
 */
const B20: MapDef = {
  id: 'B20',
  name: '복종하지 않는 무리',
  kind: 'breakthrough',
  place: '79장 · 모르한의 안마당과 성문',
  backdrop: 'bg.morhan_gate',
  bgm: 'battle',
  objective: '도르래 곁에서 「사슬 풀기」로 성문을 올리고, 모두 성문(초록 칸) 밖으로. 아무도 쓰러지면 안 된다. 12턴',
  rows: [
    '############', //
    '#,,,,,,,U,,#',
    '#,,,,,,,,,,#',
    '#..........#',
    '###.##..####',
    '#..........#',
    '.....G.....#',
    '#..........#',
    '#..........#',
    '#####..#####',
  ],
  units: (extra) => {
    const party = b20Party(extra);
    const all: UnitSpec[] = [
      chail({ x: 5, y: 8 }, ['push', 'throw', 'raise', 'winch', ...gloveSkill(extra)]),
      { ...soenAlly({ x: 4, y: 8 }, ['wind', 'heal']), hp: 4, move: 3 },
      dwik({ x: 6, y: 7 }, 6, { skills: ['chop', 'bash'] }),
      eirisAlly({ x: 3, y: 7 }, ['shoot']),
      samAlly({ x: 7, y: 8 }),
      arthurAlly({ x: 8, y: 7 }),
    ];
    return [
      ...all.filter((u) => party.includes(u.id)),
      foe({ id: 'officer', name: '성문 장교', token: 'gate_officer', color: '#8a8aa0', pos: { x: 5, y: 2 }, hp: 6, move: 2, skills: [], maxMorale: 5, ai: { shape: 'sweep', dmg: 1 } }),
      shieldGuard('shield1', { x: 6, y: 3 }),
      shieldGuard('shield2', { x: 7, y: 3 }),
      castleSpear('cs1', { x: 2, y: 5 }),
      castleSpear('cs2', { x: 9, y: 5 }),
    ];
  },
  waves: [
    { round: 2, units: [castleSpear('cs3', { x: 0, y: 6 }), castleSpear('cs4', { x: 1, y: 7 })] },
    { round: 4, units: [castleSpear('cs5', { x: 5, y: 9 }), castleSpear('cs6', { x: 6, y: 9 })] },
  ],
  maxRounds: 12,
  results: { 1: '모두 성문 밖으로' },
  hints: [
    { text: '이 판의 창병은 쓰러뜨려도 물러날 뿐이다(죽이지 않는다). 무쇠 문짝은 들어서 방패로 세울 수 있다. 방패 벽 너머 도르래까지, 길을 열자.', done: (s) => !!s.flags?.side },
    { text: '쪽문이 열렸다(마당 왼쪽 벽). 차일이 도르래 곁에서 「사슬 풀기」 — 성문이 오르면 모두 초록 칸으로.', done: (s) => !!s.flags?.gate },
  ],
  progress: (s) => {
    const party = s.units.filter((u) => u.side === 'ally');
    const out = party.filter((u) => u.gone === 'escaped').length;
    return `${s.flags?.gate ? `성문 밖 ${out} / ${party.length}` : '성문이 닫혀 있다'}${s.flags?.side ? ' · 쪽문이 열렸다' : ''} · ${turnsLeft(s, 12)}`;
  },
  challenges: [
    { text: '9턴 안에', ok: (s) => s.round <= 9 },
    { text: '아무도 상하지 않게', ok: (s) => s.stats.allyDamage === 0 },
  ],
  check: (s, when, c) => {
    if (s.flags?.gate && !s.flags.gateOpen) {
      s.flags = { ...s.flags, gateOpen: 1 };
      for (const p of B20_GATE) {
        s.terrain[idx(s, p)] = 'ground';
        s.marks[idx(s, p)] = 'exit';
      }
    }
    if (when === 'action' && s.flags?.gateOpen) escapeOnExits(s, c);
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '「죽이지만 말아요.」 — 그 말은 우리 쪽에도 해당되었다. 처음부터 다시 해 보자.');
    const party = s.units.filter((u) => u.side === 'ally');
    if (party.every((u) => u.gone === 'escaped')) {
      return { win: true, code: 1, title: '성문이 내려앉았다', text: '마지막으로 나온 차일이 이음쇠를 비틀어 끊었다. 「여는 법을 아는 이가, 잠그는 법도 제일 잘 아는 법이거든요.」' };
    }
    if (when === 'roundEnd') {
      const openAt = (s.flags?.throne ?? 0) ? 3 : 2;
      if (s.round >= openAt && !s.flags?.side) {
        s.flags = { ...s.flags, side: 1 };
        s.terrain[idx(s, B20_SIDE)] = 'ground';
        c.emit({ t: 'text', at: { ...B20_SIDE }, text: '쪽문이 열렸다 — 늙은 일꾼이 손짓한다', color: '#f0c56c' });
      }
      if (s.round >= 12) return lose('성이 닫혔다', '12턴 안에 모두 성문 밖으로 나가지 못했다. 처음부터 다시 해 보자.');
    }
    return null;
  },
  flags: (extra) => ({ throne: extra.throne ?? 0 }),
};

const teo = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'teo', name: '테오', side: 'ally', token: 'teo', color: '#a8b0b8', pos, hp: 4, move: 3, skills: ['spear'], ...more });
/** 핀: 나이를 속인 신병. 셈 밖(마족의 장막이 보지 않는다) */
const fin = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'fin', name: '핀', side: 'ally', token: 'fin', color: '#c8c0a8', pos, hp: 3, move: 3, skills: [], weak: 1, ...more });
const hound = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '그림자 사냥개', token: 'hound', color: '#6a5a9a', pos, hp: 2, move: 5, skills: [], maxMorale: 2, ai: { shape: 'melee', dmg: 1 } });
const H12_ROWS = [
  '###RR#####', //
  '#,,,T,,,,#',
  '#,,,,,,,,#',
  '#....T...#',
  '#........#',
  '#..H..H..#',
  '#........#',
  '##EEEEEE##',
];
/** 마족의 망루 둘레(장막): 용사는 들어서지 못한다. 셈 밖의 핀만 지나간다 */
const H12_VEIL = [1, 2].flatMap((y) => [1, 2, 3, 4, 5, 6, 7, 8].map((x) => ({ x, y, until: 99 })));
const H12_SCOUT = { x: 5, y: 3 };
const H12_TOWER = { x: 4, y: 1 };

/**
 * H12 「그림자 사냥개」(용사 18장): 북녘 국경의 고갯마루. 북쪽에 마족의 망루 — 그 둘레(위 두 줄)는 어둠의 장막이라 용사는 들어서지 못한다.
 * 그림자 사냥개 넷이 내려오고, 2턴째 돌 가고일. 망루 앞 금빛 칸(가운데)을 누군가 밟아 정찰을 마치고, 남쪽 출구로 모두 물러나면 이긴다.
 * 셈 밖의 핀은 장막을 지나갈 수 있다 — 핀이 망루 곁 금빛 칸까지 밟으면 결과 2. 증표 없음.
 */
const H12: MapDef = {
  id: 'H12',
  name: '그림자 사냥개',
  kind: 'breakthrough',
  place: '용사 18장 · 북녘 국경의 고갯마루',
  backdrop: 'bg.snow_pass',
  bgm: 'battle',
  objective: '망루 앞 금빛 칸을 밟아 정찰을 마치고, 모두 남쪽 출구(초록 칸)에 서서 물러난다. 위 두 줄은 장막 — 용사는 들어서지 못한다. 루카나 신병이 쓰러지면 진다',
  rows: H12_ROWS,
  units: (extra) => [
    luka({ x: 4, y: 6 }, extra),
    otto({ x: 3, y: 6 }),
    ...withGuest(extra, isolde({ x: 6, y: 6 })),
    teo({ x: 5, y: 6 }),
    fin({ x: 5, y: 5 }),
    hound('hd1', { x: 2, y: 2 }),
    hound('hd2', { x: 7, y: 2 }),
    hound('hd3', { x: 1, y: 1 }),
    hound('hd4', { x: 8, y: 1 }),
  ],
  waves: [{ round: 2, units: [foe({ id: 'gargoyle', name: '돌 가고일', token: 'gargoyle', color: '#7a7480', pos: { x: 5, y: 1 }, hp: 7, move: 2, skills: [], maxMorale: 4, ai: { shape: 'melee', dmg: 2 } })] }],
  maou: () => ({ ...maouState({ owner: 'enemy', mana: 0, income: 0 }), walls: H12_VEIL.map((w) => ({ ...w })) }),
  maxRounds: 8,
  results: { 1: '정찰을 마치고 물러남', 2: '핀이 장막 안까지 들어감' },
  hints: [
    { text: '위 두 줄은 마족의 장막이다. 칼도 발도 들어서지 못한다. 망루 앞 금빛 칸(장막 바로 아래)을 밟으면 정찰이 끝난다.', done: (s) => !!s.flags?.scouted },
    { text: '정찰을 마쳤다. 남쪽 초록 칸에 모두 서서 턴을 마치면 물러난다. 신병 핀은 이상하게도 장막을 지나간다 — 망루 곁 금빛 칸까지.', done: () => false },
  ],
  progress: (s) => {
    const party = s.units.filter((u) => u.side === 'ally' && onBoard(u));
    return `${s.flags?.scouted ? `출구에 선 사람 ${party.filter((u) => markAt(s, u.pos) === 'exit').length} / ${party.length}` : '정찰 전'}${s.flags?.fin ? ' · 핀이 장막 안에' : ''} · ${turnsLeft(s, 8)}`;
  },
  challenges: [
    { text: '핀이 장막 안까지', ok: (s) => !!s.flags?.fin },
    { text: '아무도 상하지 않게', ok: (s) => s.stats.allyDamage === 0 },
  ],
  check: (s, when, c) => {
    for (const u of s.units) {
      if (u.side !== 'ally' || !onBoard(u)) continue;
      if (!s.flags?.scouted && same(u.pos, H12_SCOUT)) {
        s.flags = { ...s.flags, scouted: 1 };
        c.emit({ t: 'text', at: { ...u.pos }, text: '정찰을 마쳤다', color: '#9fd68a' });
      }
      if (u.id === 'fin' && same(u.pos, H12_TOWER) && !s.flags?.fin) {
        s.flags = { ...s.flags, fin: 1, scouted: 1 };
        c.emit({ t: 'text', at: { ...u.pos }, text: '장막이 핀만은 보지 않았다', color: '#b48ae8' });
      }
    }
    const lost = s.units.find((u) => (u.id === 'teo' || u.id === 'fin') && u.gone === 'ko');
    if (lost) return lose(`${josa(lost.name, '이')} 쓰러졌다`, '신병을 잃었다. 처음부터 다시 해 보자.');
    // 「모두 물러난다」: 살아 있는 모두가 남쪽 출구 칸에 서서 아군 턴을 마치면(먼저 닿은 이는 기다리며 막아선다)
    const party = s.units.filter((u) => u.side === 'ally' && onBoard(u));
    if (when === 'playerEnd' && s.flags?.scouted && party.every((u) => markAt(s, u.pos) === 'exit')) {
      return { win: true, code: s.flags?.fin ? 2 : 1, title: '고갯마루를 내려왔다', text: s.flags?.fin ? '핀이 숨을 몰아쉬며 말했다. 「…장막이, 저는 못 본 것 같았어요.」' : '사냥개들은 장막 너머에서 멈춰 섰다. 쫓아오지 않았다.' };
    }
    if (when === 'roundEnd' && s.round >= 8) return lose('해가 졌다', '8턴 안에 정찰을 마치고 물러나지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

const H13_RECRUITS = ['teo', 'fin', 'recruit'];
/** 실이 엉킨 눈 없는 것: 움직이는 것은 모두 친다 */
const tangled = (id: string, pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => undeadFoe(id, pos, { name: '실이 엉킨 것', ...more });

/**
 * H13 「벽 위의 밤」(용사 20장): 폭풍의 방벽 위. 실이 엉킨 눈 없는 것 여섯이 움직이는 것은 모두 친다(아군 · 신병 가리지 않음).
 * 신병 셋(테오 · 핀 · 신병 하나)을 계단(왼쪽 초록 칸)으로 내려보내면 이긴다. 결과 = 1 + 다치지 않은 신병 수. 증표 없음.
 */
const H13: MapDef = {
  id: 'H13',
  name: '벽 위의 밤',
  kind: 'breakthrough',
  place: '용사 20장 · 폭풍의 방벽 위',
  backdrop: 'bg.storm_wall',
  bgm: 'battle',
  objective: '신병 셋(테오 · 핀 · 신병)을 왼쪽 계단(초록 칸)으로 내려보낸다. 눈 없는 것은 베어도 다시 일어난다. 루카나 신병이 쓰러지면 진다. 8턴',
  rows: [
    '##########', //
    'E,,,,,,,,#',
    'E........#',
    'E........#',
    '#,,,,,,,,#',
    '#........#',
    '##########',
  ],
  units: (extra) => [
    luka({ x: 5, y: 2 }, extra),
    otto({ x: 5, y: 4 }),
    ...withGuest(extra, isolde({ x: 5, y: 3 })),
    teo({ x: 7, y: 2 }),
    fin({ x: 7, y: 3 }),
    { id: 'recruit', name: '신병', side: 'ally', token: 'recruit', color: '#a8a090', pos: { x: 7, y: 4 }, hp: 3, move: 3, skills: [] },
    tangled('t1', { x: 2, y: 1 }),
    tangled('t2', { x: 3, y: 3 }),
    tangled('t3', { x: 2, y: 5 }, { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1 } }),
    tangled('t4', { x: 8, y: 1 }),
    tangled('t5', { x: 8, y: 5 }),
  ],
  waves: [{ round: 2, units: [tangled('t6', { x: 8, y: 2 }), tangled('t7', { x: 8, y: 4 })] }],
  maxRounds: 8,
  results: { 1: '신병을 내려보냄', 2: '하나가 다치지 않음', 3: '둘이 다치지 않음', 4: '셋 모두 다치지 않음' },
  tokens: UNDEAD_TOKENS,
  tokenText: '이 판은 전공 증표가 나오지 않는다(눈 없는 것은 쓰러지지 않는다)',
  hints: [
    { text: '실이 엉킨 것들은 움직이는 것은 모두 친다. 넘어뜨리고(창 자루 걸기 · 방패 치기) 막아서서, 신병들이 지나갈 길을 연다.', done: (s) => s.round >= 2 },
    { text: '신병 셋이 왼쪽 계단(초록 칸)에 들어서면 내려간다. 다치지 않은 신병이 많을수록 좋다.', done: () => false },
  ],
  progress: (s) => `내려간 신병 ${H13_RECRUITS.filter((id) => getUnit(s, id).gone === 'escaped').length} / 3 · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '셋 모두 다치지 않게', ok: (s) => s.result?.code === 4 },
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c, H13_RECRUITS);
    const lost = H13_RECRUITS.map((id) => getUnit(s, id)).find((u) => u.gone === 'ko');
    if (lost) return lose(`${josa(lost.name, '이')} 쓰러졌다`, '폭풍 속에서 신병 하나를 잃었다. 처음부터 다시 해 보자.');
    if (H13_RECRUITS.every((id) => getUnit(s, id).gone === 'escaped')) {
      const whole = H13_RECRUITS.filter((id) => getUnit(s, id).hp === getUnit(s, id).maxHp).length;
      return { win: true, code: 1 + whole, title: '계단 아래로', text: whole === 3 ? '셋 모두 생채기 하나 없이 계단을 내려갔다. 테오가 핀의 투구 끈을 다시 묶어 주었다.' : '신병들이 계단을 내려갔다. 폭풍 속에서, 실이 엉킨 것들이 아직 벽 위를 서성였다.' };
    }
    if (when === 'roundEnd' && s.round >= 8) return lose('폭풍이 그치지 않았다', '8턴 안에 신병들을 내려보내지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

// ───────── 마왕 루트 소환 지휘전(막별/마왕1-4막.md 6절 · 5막.md MB6) ─────────

/** 마왕: 판 뒤의 소환진 곁. 체력 8 · 한 걸음. 쓸 수 있는 소환 · 마법은 이 판의 막과 지난 결재(c1 ~ c4)로 정한다 */
const maouKing = (pos: Pos, extra: Record<string, number>, act: number): UnitSpec => ({
  id: 'maou',
  name: '마왕',
  side: 'ally',
  token: 'maou',
  color: '#6a4aa8',
  pos,
  hp: 8,
  move: 1,
  skills: kitOf(extra, act).skills,
  vip: true,
});
/** 지킬 이들(피란민 · 포로 · 마을 사람): 싸우지 못하고 걷기만 한다. 민심이 높으면 체력 +1, 바닥이면 −1(1 아래로는 내려가지 않는다) */
const kept = (extra: Record<string, number>, id: string, name: string, token: string, color: string, pos: Pos, hp: number, move = 2, more: Partial<UnitSpec> = {}): UnitSpec => ({
  id,
  name,
  side: 'ally',
  token,
  color,
  pos,
  hp: Math.max(1, hp + realmEffects(extra).protectHp),
  move,
  skills: [],
  ...more,
});
/** 지켜야 할 문(성문 · 외성 문): 움직이지 않는다. 부서지면 진다 */
const gateUnit = (pos: Pos, hp: number): UnitSpec => ({ id: 'gate', name: '성문', side: 'ally', token: 'gate', color: '#6a5a48', pos, hp, move: 0, skills: [] });

type Shape = 'melee' | 'lunge' | 'sweep';
const mSoldier = (id: string, pos: Pos, shape: Shape = 'melee', targets?: string[]): UnitSpec =>
  foe({ id, name: '병사', token: 'soldier', color: '#8f9aa8', pos, hp: 4, move: 3, skills: [], maxMorale: 3, ai: { shape, dmg: 1, targets } });
const mSpear = (id: string, pos: Pos, targets?: string[]): UnitSpec =>
  foe({ id, name: '창병', token: 'soldier', color: '#8f9aa8', pos, hp: 5, move: 2, skills: [], maxMorale: 3, ai: { shape: 'lunge', dmg: 1, targets } });
/** 셈 밖 1단계 */
const mConscript = (id: string, pos: Pos, targets?: string[]): UnitSpec =>
  foe({ id, name: '징집병', token: 'conscript', color: '#a89a80', pos, hp: 3, move: 3, skills: [], maxMorale: 2, weak: 1, ai: { shape: 'melee', dmg: 1, targets } });
const mKnight = (id: string, pos: Pos, targets?: string[]): UnitSpec =>
  foe({ id, name: '기사', token: 'knight', color: '#6f7f99', pos, hp: 6, move: 2, skills: [], maxMorale: 4, armored: true, ai: { shape: 'sweep', dmg: 2, targets } });
/** 마법 공격(삼키는 장막이 튕기면 마력이 된다) */
const mMage = (id: string, pos: Pos, targets?: string[]): UnitSpec =>
  foe({ id, name: '벨류엔 마법사', token: 'war_mage', color: '#b89ad8', pos, hp: 3, move: 2, skills: [], maxMorale: 2, ai: { shape: 'line', dmg: 2, magic: true, targets } });
const mRider = (id: string, pos: Pos, targets?: string[]): UnitSpec =>
  foe({ id, name: '동맹 기병', token: 'rider', color: '#7a8aa8', pos, hp: 5, move: 4, skills: [], maxMorale: 3, ai: { shape: 'lunge', dmg: 1, targets } });
/** 셈 밖 2단계(짐꾼 · 길잡이 · 정찰병) */
const mPorter = (id: string, pos: Pos, name = '짐꾼', targets?: string[]): UnitSpec =>
  foe({ id, name, token: 'porter', color: '#9a8a70', pos, hp: 3, move: 2, skills: [], maxMorale: 2, weak: 2, ai: { shape: 'melee', dmg: 1, targets } });
const mHunter = (id: string, pos: Pos, targets?: string[]): UnitSpec =>
  foe({ id, name: '현상금 사냥꾼', token: 'hunter', color: '#8a7a5a', pos, hp: 4, move: 3, skills: [], maxMorale: 3, ai: { shape: 'lunge', dmg: 1, targets } });

/** 마왕 판의 공통: 시작 마력 · 셈 단계(결재) · 첩보가 낮으면 첫 턴 예고를 가린다 */
const maouCommon = (act: number): Pick<MapDef, 'maou' | 'hideIntents'> => ({
  maou: (extra) => maouStart(extra, act),
  hideIntents: (extra) => realmEffects(extra).hideIntents,
});

const escapedOf = (s: BattleState, ids: string[]): number => ids.filter((id) => s.units.some((u) => u.id === id && u.gone === 'escaped')).length;
const lostOf = (s: BattleState, ids: string[]): number => ids.filter((id) => s.units.some((u) => u.id === id && u.gone === 'ko')).length;
const unhurt = (s: BattleState, ids: string[]): boolean => ids.every((id) => s.units.some((u) => u.id === id && u.hp === u.maxHp));

/**
 * 지킬 이들을 문(초록 칸)으로 빼내는 판의 승패: need 이상 빠져나가야 한다.
 * 모두 판을 떠났거나 마지막 턴이 끝나면 정한다. 모두 빠져나가고 full 이면 결과 2
 */
function convoy(
  s: BattleState,
  c: Ctx,
  when: 'action' | 'playerEnd' | 'roundEnd',
  ids: string[],
  need: number,
  max: number,
  full: boolean,
  words: { title: string; one: string; two: string; lost: string; late: string },
): BattleResult | null {
  if (when === 'action') escapeOnExits(s, c, ids);
  if (ids.length - lostOf(s, ids) < need) return lose(words.lost, '처음부터 다시 해 보자.');
  const out = escapedOf(s, ids);
  const win = (): BattleResult => {
    const two = out === ids.length && full;
    return { win: true, code: two ? 2 : 1, title: words.title, text: two ? words.two : words.one };
  };
  if (out >= need && ids.every((id) => getUnit(s, id).gone)) return win();
  if (when === 'roundEnd' && s.round >= max) return out >= need ? win() : lose('시간이 다 됐다', words.late);
  return null;
}

const MB1_FOLK = ['folk1', 'folk2', 'folk3', 'folk4'];

/**
 * MB1 「변경의 망루」(mo02, 첫 소환 지휘전): 북쪽 고개 망루 앞. 마을 사람 넷이 망루 문(초록 칸)으로 달아난다.
 * 동서에서 병사 셋 · 셈 밖의 징집병 둘, 3턴째 남쪽에서 기사와 병사 둘. 처음 배우는 판(소환 · 짓누르기 · 장막 · 셈 밖).
 */
const MB1: MapDef = {
  id: 'MB1',
  name: '변경의 망루',
  kind: 'breakthrough',
  place: '마왕 1막 · 북쪽 고개 망루',
  backdrop: 'bg.border_tower',
  bgm: 'dominion',
  objective: '마을 사람 넷을 북쪽 망루 문(초록 칸)으로 — 7턴 안에 셋 이상. 둘을 잃거나 마왕이 쓰러지면 진다',
  rows: [
    '###EE#####', //
    '#,,,::,,,#',
    '#,O,::,O,#',
    '.,,,,,,,,.',
    '.,H,,,,H,.',
    '.,,,,,,,,.',
    ',,,,,,,,,,',
    '##,,,,,,##',
  ],
  units: (extra) => [
    maouKing({ x: 5, y: 1 }, extra, 1),
    kept(extra, 'folk1', '변경의 늙은이', 'refugee_old', '#b0a08a', { x: 2, y: 6 }, 2),
    kept(extra, 'folk2', '아이 엄마', 'refugee_mother', '#c09a8a', { x: 4, y: 6 }, 3),
    kept(extra, 'folk3', '변경의 아이', 'refugee_child', '#d8c08a', { x: 5, y: 6 }, 2),
    kept(extra, 'folk4', '젊은 일꾼', 'villager', '#a8906a', { x: 7, y: 6 }, 3),
    mSoldier('s1', { x: 0, y: 3 }, 'melee', MB1_FOLK),
    mSoldier('s2', { x: 9, y: 3 }, 'lunge', MB1_FOLK),
    mSoldier('s3', { x: 9, y: 5 }, 'melee', MB1_FOLK),
    mConscript('c1', { x: 0, y: 5 }, MB1_FOLK),
    mConscript('c2', { x: 9, y: 6 }, MB1_FOLK),
  ],
  waves: [{ round: 3, units: [mKnight('knight', { x: 5, y: 7 }), mSoldier('s4', { x: 3, y: 7 }, 'melee', MB1_FOLK), mSoldier('s5', { x: 7, y: 7 }, 'lunge', MB1_FOLK)] }],
  ...maouCommon(1),
  maxRounds: 7,
  results: { 1: '셋 이상 망루 문으로', 2: '넷 모두 다치지 않고' },
  hints: [
    {
      text: '마왕을 탭하면 소환 · 마법 단추가 나온다. 소환은 행동을 쓰지 않는다 — 마력이 있는 만큼 보랏빛 원이나 마왕 곁 빈칸에 부른다. 부른 차례에는 움직이지 못한다.',
      done: (s) => (s.maou?.summoned ?? 0) > 0,
    },
    {
      text: '「중력 짓누르기」는 3×3 안의 센 적(보랏빛 테)을 모두 넘어뜨린다. 넘어진 적은 이번에 치지 못한다. 회색 테의 「셈 밖」 징집병은 마법이 비껴간다 — 사냥개로 물어 넘어뜨리자.',
      done: (s) => s.units.some((u) => u.weak && (u.down || u.gone)),
    },
    { text: '「어둠의 장막」은 마왕 둘레 2칸에 떨어지는 센 적의 공격을 튕긴다. 문 가까이 온 사람들을 덮는다. 셈 밖의 손은 장막을 그냥 지나간다.', done: () => false },
  ],
  progress: (s) => `망루 문으로 ${escapedOf(s, MB1_FOLK)} / 4 · 마력 ${s.maou?.mana ?? 0} · ${turnsLeft(s, 7)}`,
  challenges: [
    { text: '5턴 안에', ok: (s) => s.round <= 5 },
    { text: '마왕이 한 번도 상하지 않게', ok: (s) => getUnit(s, 'maou').hp === getUnit(s, 'maou').maxHp },
  ],
  check: (s, when, c) =>
    convoy(s, c, when, MB1_FOLK, 3, 7, unhurt(s, MB1_FOLK), {
      title: '망루 문이 닫혔다',
      one: '마지막 사람이 문 안으로 굴러들었다. 문이 닫히고, 왕의 장막이 천천히 걷혔다.',
      two: '넷이 모두, 생채기 하나 없이 문 안에 섰다. 늙은이가 무릎을 꿇으려 하자, 왕이 먼저 손을 내저었다.',
      lost: '마을 사람 둘을 잃었다',
      late: '7턴 안에 셋을 망루 문으로 들이지 못했다. 처음부터 다시 해 보자.',
    }),
};

const MB2_FOLK = ['bron', 'gara', 'gara_kid', 'miner'];
const MB2_POST = { x: 4, y: 5 };

/**
 * MB2 「갈라진 다리」(mo05): 협곡을 가로지르는 밧줄 다리. 피란민 넷(느린 브론 · 가라와 아이 · 젊은 광부)이 남쪽에서 북쪽 문으로.
 * 현상금 사냥꾼 · 병사, 그리고 셈 밖의 길잡이 소년이 다리 기둥(금빛 칸)으로 달려간다 — 기둥에 선 채 아군 턴이 끝나면 다리가 끊어진다.
 */
const MB2: MapDef = {
  id: 'MB2',
  name: '갈라진 다리',
  kind: 'breakthrough',
  place: '마왕 2막 · 협곡의 밧줄 다리',
  backdrop: 'bg.rope_bridge',
  bgm: 'dominion',
  objective: '피란민 넷을 다리 건너 북쪽 문(초록 칸)으로 — 셋 이상. 길잡이 소년이 다리 기둥(금빛 칸)에 선 채 턴이 끝나면 다리가 끊어진다. 8턴',
  rows: [
    '####EEE#####', //
    '#,,,,::,,,,#',
    '#,O,,::,,O,#',
    'ooooo==ooooo',
    'ooooo==ooooo',
    ',,,,T..,,,O,',
    ',,H,,..,,H,,',
    ',,,,,..,,,,,',
  ],
  units: (extra) => [
    maouKing({ x: 7, y: 1 }, extra, 2),
    kept(extra, 'bron', '브론', 'bron', '#b8643f', { x: 5, y: 5 }, 4, 1),
    kept(extra, 'gara', '가라', 'gara', '#7d8f5a', { x: 6, y: 6 }, 4),
    kept(extra, 'gara_kid', '가라의 아이', 'orc_young', '#8a9a5b', { x: 6, y: 7 }, 2),
    kept(extra, 'miner', '젊은 광부', 'miner', '#a8704a', { x: 4, y: 6 }, 3),
    mHunter('h1', { x: 0, y: 7 }, MB2_FOLK),
    mHunter('h2', { x: 11, y: 5 }, MB2_FOLK),
    mSoldier('s1', { x: 0, y: 5 }, 'melee', MB2_FOLK),
    mSoldier('s2', { x: 11, y: 7 }, 'melee', MB2_FOLK),
    foe({ id: 'guide', name: '길잡이 소년', token: 'boy_soldier', color: '#c8b088', pos: { x: 11, y: 6 }, hp: 2, move: 3, skills: [], maxMorale: 2, weak: 2, lured: true, ai: { shape: 'melee', dmg: 1, targets: [], only: true } }),
  ],
  waves: [{ round: 3, units: [mSoldier('s3', { x: 0, y: 6 }, 'lunge', MB2_FOLK), mHunter('h3', { x: 11, y: 7 }, MB2_FOLK)] }],
  ...maouCommon(2),
  flags: () => ({ noiseX: MB2_POST.x, noiseY: MB2_POST.y }),
  maxRounds: 8,
  results: { 1: '셋이 다리를 건넘', 2: '넷 모두 건넘' },
  hints: [
    { text: '길잡이 소년은 셈 밖이다 — 마법도 장막도 닿지 않는다. 사냥개로 물어 넘어뜨리거나, 다리 기둥 칸을 소환수로 먼저 차지하자.', done: (s) => !onBoard(getUnit(s, 'guide')) },
    { text: '브론은 한 번에 한 칸밖에 못 걷는다. 다리 위에서 사냥꾼의 창에 닿지 않게, 소환수로 다리 어귀를 막자.', done: () => false },
  ],
  progress: (s) => {
    const g = getUnit(s, 'guide');
    const post = onBoard(g) ? ` · 소년 → 기둥 ${dist(g.pos, MB2_POST)}칸` : '';
    return `건넌 피란민 ${escapedOf(s, MB2_FOLK)} / 4${post} · 마력 ${s.maou?.mana ?? 0} · ${turnsLeft(s, 8)}`;
  },
  challenges: [
    { text: '넷 모두', ok: (s) => escapedOf(s, MB2_FOLK) === 4 },
    { text: '길잡이 소년을 다치게 하지 않고', ok: (s) => getUnit(s, 'guide').hp === getUnit(s, 'guide').maxHp },
  ],
  check: (s, when, c) => {
    const g = getUnit(s, 'guide');
    if (when === 'playerEnd' && onBoard(g) && same(g.pos, MB2_POST) && !g.down && g.bound <= 0) {
      s.flags = { ...s.flags, cut: 1 };
      c.emit({ t: 'text', at: { ...MB2_POST }, text: '밧줄이 끊어졌다', color: '#e8826f' });
      const out = escapedOf(s, MB2_FOLK);
      if (out >= 3) return { win: true, code: 1, title: '다리가 끊어졌다', text: '셋이 건넌 뒤였다. 끊어진 밧줄이 협곡 아래로 길게 떨어졌다.' };
      return lose('다리가 끊어졌다', '길잡이 소년이 다리 기둥의 밧줄을 끊었다. 처음부터 다시 해 보자.');
    }
    if (when === 'roundEnd' && onBoard(g)) g.lured = true;
    return convoy(s, c, when, MB2_FOLK, 3, 8, true, {
      title: '다리를 건넜다',
      one: '셋이 북쪽 문 안에 섰다. 건너지 못한 하나의 이름을, 가라가 오래 불렀다.',
      two: '마지막으로 브론이 문턱을 넘었다. 「…드워프가 마족의 문을 넘다니, 산이 들으면 웃겠구먼.」',
      lost: '피란민 둘을 잃었다',
      late: '8턴 안에 셋을 건네지 못했다. 처음부터 다시 해 보자.',
    });
  },
};

const MB3_CAPTIVES = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
const MB3_KEYS = ['key1', 'key2', 'key3'];
const captive = (extra: Record<string, number>, id: string, pos: Pos): UnitSpec => kept(extra, id, '사슬의 포로', 'captive', '#8a7a9a', pos, 3, 2, { tied: 99 });

/**
 * MB3 「사슬의 행렬」(mo08, 큰 판): 회색 협곡. 사슬에 묶인 마족 포로 여섯이 카르소 광산으로 끌려간다.
 * 열쇠는 셈 밖의 짐꾼 셋이 찼다 — 짐꾼을 넘어뜨리거나 물리치면 가까운 포로 둘의 사슬이 풀린다. 벨류엔의 마법사(마법 공격).
 */
const MB3: MapDef = {
  id: 'MB3',
  name: '사슬의 행렬',
  kind: 'breakthrough',
  place: '마왕 3막 · 회색 협곡',
  backdrop: 'bg.grey_gorge',
  bgm: 'dominion',
  objective: '열쇠를 찬 짐꾼을 넘어뜨려 사슬을 풀고, 포로를 북쪽 출구(초록 칸)로 — 넷 이상. 셋을 잃거나 마왕이 쓰러지면 진다. 10턴',
  rows: [
    '###EEEE#####', //
    '#,,,,::,,,,#',
    '#,O,,::,,O,#',
    '#..........#',
    '#.R......R.#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#.R......R.#',
    '#..........#',
  ],
  units: (extra) => [
    maouKing({ x: 7, y: 1 }, extra, 3),
    captive(extra, 'p1', { x: 4, y: 5 }),
    captive(extra, 'p2', { x: 5, y: 5 }),
    captive(extra, 'p3', { x: 6, y: 5 }),
    captive(extra, 'p4', { x: 7, y: 5 }),
    captive(extra, 'p5', { x: 5, y: 6 }),
    captive(extra, 'p6', { x: 6, y: 6 }),
    { ...mPorter('key1', { x: 3, y: 5 }, '열쇠 찬 짐꾼'), ai: { shape: 'melee', dmg: 1, targets: MB3_CAPTIVES, only: true } },
    { ...mPorter('key2', { x: 8, y: 5 }, '열쇠 찬 짐꾼'), ai: { shape: 'melee', dmg: 1, targets: MB3_CAPTIVES, only: true } },
    { ...mPorter('key3', { x: 6, y: 7 }, '열쇠 찬 짐꾼'), ai: { shape: 'melee', dmg: 1, targets: MB3_CAPTIVES, only: true } },
    mSoldier('g1', { x: 3, y: 7 }, 'melee', MB3_CAPTIVES),
    mSoldier('g2', { x: 8, y: 7 }, 'lunge', MB3_CAPTIVES),
    mSoldier('g3', { x: 5, y: 3 }, 'melee', MB3_CAPTIVES),
    mMage('m1', { x: 4, y: 9 }),
    mMage('m2', { x: 7, y: 9 }),
  ],
  waves: [{ round: 3, units: [mKnight('knight', { x: 6, y: 9 }, MB3_CAPTIVES), mSoldier('g4', { x: 2, y: 9 }, 'lunge', MB3_CAPTIVES)] }],
  ...maouCommon(3),
  maxRounds: 10,
  results: { 1: '넷 이상 풀어 보냄', 2: '여섯 모두 풀어 보냄' },
  hints: [
    { text: '열쇠를 찬 짐꾼은 셈 밖이다(셈 목록 2단계부터 센다). 사냥개 · 근위로 넘어뜨리거나 물리치면, 가까운 포로 둘의 사슬이 풀린다.', done: (s) => MB3_KEYS.some((id) => !!s.flags?.[id]) },
    { text: '벨류엔 마법사의 공격은 마법이다. 장막이 튕기고 — 삼키는 장막이면 마력이 된다.', done: () => false },
  ],
  progress: (s) => {
    const free = MB3_CAPTIVES.filter((id) => !getUnit(s, id).tied).length;
    return `풀린 포로 ${free} / 6 · 빠져나감 ${escapedOf(s, MB3_CAPTIVES)} · 마력 ${s.maou?.mana ?? 0} · ${turnsLeft(s, 10)}`;
  },
  challenges: [
    { text: '여섯 모두', ok: (s) => escapedOf(s, MB3_CAPTIVES) === 6 },
    { text: '7턴 안에', ok: (s) => s.round <= 7 },
  ],
  check: (s, when, c) => {
    for (const k of MB3_KEYS.map((id) => getUnit(s, id))) {
      if (s.flags?.[k.id] || !(k.down || k.gone)) continue;
      s.flags = { ...s.flags, [k.id]: 1 };
      const chained = MB3_CAPTIVES.map((id) => getUnit(s, id))
        .filter((u) => onBoard(u) && u.tied)
        .sort((a, b) => dist(a.pos, k.pos) - dist(b.pos, k.pos) || idx(s, a.pos) - idx(s, b.pos))
        .slice(0, 2);
      for (const p of chained) {
        p.tied = 0;
        c.emit({ t: 'text', at: { ...p.pos }, text: '사슬이 풀렸다', color: '#9fd68a' });
      }
    }
    return convoy(s, c, when, MB3_CAPTIVES, 4, 10, true, {
      title: '사슬이 끊겼다',
      one: '풀려난 이들이 협곡을 빠져나갔다. 남은 사슬 소리가 오래 귀에 남았다.',
      two: '여섯이 모두 협곡을 빠져나갔다. 맨 끝의 늙은 포로가 돌아서서, 왕이 선 쪽으로 오래 고개를 숙였다.',
      lost: '포로 셋을 잃었다',
      late: '10턴 안에 넷을 풀어 보내지 못했다. 처음부터 다시 해 보자.',
    });
  },
};

/**
 * MB4 「눈 없는 것들의 국경」(mo11): 국경 요새의 마당. 눈 없는 것 여섯(베어도 일어선다)이 성문을 노린다.
 * 뒤편의 실잡이를 물리치면 모두 잠든다. 8턴을 버텨도 이긴다. 성문(체력 6)이 부서지거나 마왕이 쓰러지면 진다.
 */
const MB4: MapDef = {
  id: 'MB4',
  name: '눈 없는 것들의 국경',
  kind: 'breakthrough',
  place: '마왕 4막 · 국경 요새',
  backdrop: 'bg.border_fort',
  bgm: 'dominion',
  objective: '실잡이를 물리치거나 8턴을 버틴다. 눈 없는 것은 쓰러져도 다시 일어난다. 성문(체력 6)이 부서지거나 마왕이 쓰러지면 진다',
  rows: [
    '####:#####', //
    '#,,,::,,,#',
    '#,O,::,O,#',
    '#........#',
    '#..#..#..#',
    '#........#',
    '#........#',
    '##......##',
    '###....###',
  ],
  units: (extra) => [
    maouKing({ x: 6, y: 1 }, extra, 4),
    gateUnit({ x: 4, y: 0 }, 6),
    undeadFoe('u1', { x: 1, y: 5 }, { ai: { shape: 'melee', dmg: 1, targets: ['gate'] } }),
    undeadFoe('u2', { x: 3, y: 5 }, { ai: { shape: 'melee', dmg: 1, targets: ['gate'] } }),
    undeadFoe('u3', { x: 6, y: 5 }, { ai: { shape: 'melee', dmg: 1, targets: ['gate'] } }),
    undeadFoe('u4', { x: 8, y: 5 }, { ai: { shape: 'melee', dmg: 1, targets: ['gate'] } }),
    undeadFoe('u5', { x: 2, y: 6 }, { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1, targets: ['gate'] } }),
    undeadFoe('u6', { x: 7, y: 6 }, { ai: { shape: 'melee', dmg: 1, targets: ['gate'] } }),
    // 실잡이: 버팀이 없다(꺾이지 않고, 체력으로만 쓰러진다). 뒤편에서 움직이지 않는다
    foe({ id: 'threader', name: '실잡이', token: 'threader', color: '#b89ad8', pos: { x: 4, y: 8 }, hp: 6, move: 0, skills: [], ai: { shape: 'line', dmg: 1, magic: true } }),
  ],
  waves: [{ round: 3, units: [undeadFoe('u7', { x: 3, y: 8 }, { ai: { shape: 'melee', dmg: 1, targets: ['gate'] } }), undeadFoe('u8', { x: 6, y: 8 }, { ai: { shape: 'melee', dmg: 1, targets: ['gate'] } })] }],
  ...maouCommon(4),
  maxRounds: 8,
  results: { 1: '8턴을 버팀', 2: '실잡이를 물리침' },
  tokens: UNDEAD_TOKENS,
  hints: [
    { text: '눈 없는 것은 체력이 0이 되어도 다음 턴 다시 일어난다. 짓누르기로 넘어뜨려 성문 앞을 비우고, 소환수로 성문 어귀를 막자.', done: (s) => s.round >= 3 },
    { text: '뒤편의 실잡이를 물리치면 눈 없는 것이 모두 잠든다. 와이번은 머리 위를 날아 넘는다. 어둠의 창은 5칸 안에 닿는다.', done: () => false },
  ],
  progress: (s) => `성문 ${getUnit(s, 'gate').hp} / ${getUnit(s, 'gate').maxHp} · 마력 ${s.maou?.mana ?? 0} · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '실잡이를 물리친다', ok: (s) => s.result?.code === 2 },
    { text: '성문이 한 번도 상하지 않게', ok: (s) => getUnit(s, 'gate').hp === getUnit(s, 'gate').maxHp },
  ],
  check: (s, when, c) => {
    if (getUnit(s, 'gate').gone) return lose('성문이 부서졌다', '눈 없는 것들이 요새 안으로 밀려들었다. 처음부터 다시 해 보자.');
    const th = getUnit(s, 'threader');
    if (th.gone) {
      for (const e of s.units) if (isUndead(e) && onBoard(e)) goAway(c, e, 'rest');
      return { win: true, code: 2, title: '실이 끊겼다', text: '실잡이가 쓰러지자, 마당의 것들이 한꺼번에 무릎을 꺾었다. 다시는 일어나지 않았다.' };
    }
    if (when === 'roundEnd' && s.round >= 8) return { win: true, code: 1, title: '날이 밝았다', text: '동이 트자 실잡이가 물러갔다. 눈 없는 것들이 그 뒤를 비틀비틀 따라갔다.' };
    return null;
  },
};

const MB5_ALL = ['d1', 'd2', 'd3', 'o1', 'o2', 'e1'];
const mb5Folk = (extra: Record<string, number>): string[] => ((extra.demons ?? 0) === 1 ? MB5_ALL.slice(0, 3) : MB5_ALL);

/**
 * MB5 「문 앞의 행렬」(mo12, 큰 판): 모르한 외성 문 앞. 남쪽에서 온 피란 행렬을 문(초록 칸) 안으로.
 * 동맹 기병 · 창병, 셈 밖의 회수반 짐꾼, 그리고 잿빛 칼을 쥔 소년병(셈 3단계 밖) — 그 칼에 다친 마왕은 최대 마력이 준다.
 * extra.demons = 1 이면 「마족만 들여라」(마족 셋만, 둘 이상)
 */
const MB5: MapDef = {
  id: 'MB5',
  name: '문 앞의 행렬',
  kind: 'breakthrough',
  place: '마왕 4막 · 모르한 외성 문 앞',
  backdrop: 'bg.morhan_gate',
  bgm: 'dominion',
  objective: '행렬을 외성 문(초록 칸) 안으로 — 여섯이면 넷 이상, 마족만이면 둘 이상. 9턴. 마왕이 쓰러지면 진다',
  rows: [
    '####EEEE####', //
    '#,,,,::,,,,#',
    '#,O,,::,,O,#',
    ',,,,,,,,,,,,',
    ',,H,,,,,,H,,',
    ',,,O,,,,O,,,',
    ',,,,,,,,,,,,',
    ',,,R,,,,R,,,',
    ',,,,,,,,,,,,',
    ',,,,,,,,,,,,',
  ],
  units: (extra) => {
    const folk = mb5Folk(extra);
    const all: UnitSpec[] = [
      kept(extra, 'd1', '마족 변경민', 'refugee_elder', '#a08aa8', { x: 5, y: 7 }, 3),
      kept(extra, 'd2', '마족 노인', 'refugee_old', '#b0a08a', { x: 6, y: 7 }, 2),
      kept(extra, 'd3', '마족 아이', 'refugee_child', '#d8c08a', { x: 5, y: 8 }, 2),
      kept(extra, 'o1', '오크 어미', 'orc_mother', '#988a6a', { x: 6, y: 8 }, 4),
      kept(extra, 'o2', '오크 아이', 'orc_young', '#8a9a5b', { x: 4, y: 8 }, 2),
      kept(extra, 'e1', '숲을 잃은 엘프', 'elf_elder', '#c9d8a8', { x: 7, y: 8 }, 3),
    ];
    return [
      maouKing({ x: 8, y: 1 }, extra, 4),
      ...all.filter((u) => folk.includes(u.id)),
      mRider('r1', { x: 0, y: 6 }, folk),
      mRider('r2', { x: 11, y: 6 }, folk),
      mSpear('sp1', { x: 3, y: 9 }, folk),
      mSpear('sp2', { x: 8, y: 9 }, folk),
      mPorter('pt1', { x: 1, y: 9 }, '회수반 짐꾼', folk),
      mPorter('pt2', { x: 10, y: 9 }, '회수반 짐꾼', folk),
      foe({ id: 'ashboy', name: '잿빛 칼의 소년병', token: 'boy_soldier', color: '#9a9aa6', pos: { x: 6, y: 9 }, hp: 2, move: 3, skills: [], maxMorale: 2, weak: 3, scarring: true, ai: { shape: 'melee', dmg: 1, targets: ['maou'], only: true } }),
    ];
  },
  waves: [{ round: 3, units: [mRider('r3', { x: 0, y: 3 }, MB5_ALL), mMage('m1', { x: 11, y: 8 })] }],
  ...maouCommon(4),
  maxRounds: 9,
  results: { 1: '행렬이 문 안으로', 2: '행렬 모두 문 안으로' },
  hints: [
    { text: '기병은 빠르다(다섯 칸). 소환수로 행렬의 옆구리를 막자. 회수반 짐꾼은 셈 밖이다.', done: (s) => s.round >= 3 },
    { text: '잿빛 칼을 쥔 소년병은 셈 밖(셈 3단계)이라 장막이 보지 못한다. 그 칼에 다치면 상처가 아물지 않고 최대 마력이 준다 — 소환수로 막아서자.', done: () => false },
  ],
  progress: (s) => {
    const folk = MB5_ALL.filter((id) => s.units.some((u) => u.id === id));
    const scar = s.maou?.scar ? ` · 아물지 않는 상처(최대 마력 ${s.maou.max})` : '';
    return `문 안으로 ${escapedOf(s, folk)} / ${folk.length} · 마력 ${s.maou?.mana ?? 0}${scar} · ${turnsLeft(s, 9)}`;
  },
  challenges: [
    { text: '행렬 모두', ok: (s) => s.result?.code === 2 },
    { text: '잿빛 칼에 한 번도 다치지 않게', ok: (s) => !s.maou?.scar },
  ],
  check: (s, when, c) => {
    const folk = MB5_ALL.filter((id) => s.units.some((u) => u.id === id));
    const few = folk.length <= 3;
    return convoy(s, c, when, folk, few ? 2 : 4, 9, true, {
      title: '외성 문이 닫혔다',
      one: '문 안으로 들어선 이들이 서로의 얼굴을 확인했다. 문 밖에 남은 이름들을, 성문 장교가 받아 적었다.',
      two: '마지막 아이가 문턱을 넘자 성문이 내려앉았다. 문 밖에서는 말 울음소리만 오래 맴돌았다.',
      lost: '행렬을 너무 많이 잃었다',
      late: '9턴 안에 행렬을 문 안으로 들이지 못했다. 처음부터 다시 해 보자.',
    });
  },
};

/**
 * MB6 「외성의 아침」(mo13, 5막, 큰 판): 모르한 외성. 동맹 선봉이 외성을 떠본다.
 * 기사 둘 · 창병 · 벨류엔 마법사 셋 · 공성 망치(성문을 친다), 셈 밖의 짐꾼 · 징집병. 마법과 소환이 모두 열려 있다.
 * 8턴을 버티거나 기사 둘과 망치를 꺾으면 이긴다. 성문(체력 6)이 부서지면 진다. 문이 상하지 않으면 결과 2.
 */
const MB6: MapDef = {
  id: 'MB6',
  name: '외성의 아침',
  kind: 'breakthrough',
  place: '마왕 5막 · 모르한 외성',
  backdrop: 'bg.morhan_outer',
  bgm: 'dominion',
  objective: '8턴을 버티거나 기사 둘과 공성 망치를 꺾는다. 성문(체력 6)이 부서지거나 마왕이 쓰러지면 진다',
  rows: [
    '#####:######', //
    '#,,,,::,,,,#',
    '#,O,,::,,O,#',
    ',,,,,,,,,,,,',
    ',,R,,,,,,R,,',
    ',,,,,,,,,,,,',
    ',,,,,,,,,,,,',
    ',,,H,,,,H,,,',
    ',,,,,,,,,,,,',
    ',,,,,,,,,,,,',
  ],
  units: (extra) => [
    maouKing({ x: 7, y: 1 }, extra, 5),
    gateUnit({ x: 5, y: 0 }, 6),
    foe({ id: 'ram', name: '공성 망치', token: 'ram', color: '#6a5040', pos: { x: 5, y: 8 }, hp: 8, move: 1, skills: [], armored: true, ai: { shape: 'melee', dmg: 2, targets: ['gate'], only: true } }),
    mKnight('k1', { x: 3, y: 8 }),
    mKnight('k2', { x: 8, y: 8 }),
    mSpear('sp1', { x: 4, y: 7 }),
    mSpear('sp2', { x: 7, y: 7 }),
    mMage('m1', { x: 2, y: 9 }),
    mMage('m2', { x: 6, y: 9 }),
    mMage('m3', { x: 10, y: 9 }),
    mPorter('pt1', { x: 5, y: 9 }, '망치를 끄는 짐꾼', ['gate']),
    mConscript('c1', { x: 0, y: 6 }),
    mConscript('c2', { x: 11, y: 6 }),
  ],
  waves: [{ round: 4, units: [mSoldier('s1', { x: 0, y: 4 }, 'lunge'), mSoldier('s2', { x: 11, y: 4 }, 'lunge')] }],
  ...maouCommon(5),
  maxRounds: 8,
  results: { 1: '외성을 지킴', 2: '문이 상하지 않음' },
  hints: [
    { text: '공성 망치는 성문만 노린다. 성문 둘레가 장막 안이면 망치도 튕긴다. 갑옷 — 어둠의 창이 더 아프다.', done: (s) => !onBoard(getUnit(s, 'ram')) },
    { text: '마법사의 공격은 마법이다. 삼키는 장막이면 튕긴 만큼 마력이 된다. 짐꾼 · 징집병은 셈 밖 — 소환수로.', done: () => false },
  ],
  progress: (s) => {
    const k = ['k1', 'k2'].filter((id) => !onBoard(getUnit(s, id))).length;
    return `성문 ${getUnit(s, 'gate').hp} / ${getUnit(s, 'gate').maxHp} · 꺾은 기사 ${k} / 2${onBoard(getUnit(s, 'ram')) ? '' : ' · 망치 꺾음'} · 마력 ${s.maou?.mana ?? 0} · ${turnsLeft(s, 8)}`;
  },
  challenges: [
    { text: '기사 둘과 망치를 꺾는다', ok: (s) => ['k1', 'k2', 'ram'].every((id) => !onBoard(getUnit(s, id))) },
    { text: '마왕이 한 번도 상하지 않게', ok: (s) => getUnit(s, 'maou').hp === getUnit(s, 'maou').maxHp },
  ],
  check: (s, when) => {
    const gate = getUnit(s, 'gate');
    if (gate.gone) return lose('성문이 부서졌다', '외성 문이 무너지고, 선봉의 깃발이 성 안으로 들어섰다. 처음부터 다시 해 보자.');
    const whole = gate.hp === gate.maxHp;
    const win = (title: string, text: string): BattleResult => ({ win: true, code: whole ? 2 : 1, title, text });
    if (['k1', 'k2', 'ram'].every((id) => !onBoard(getUnit(s, id)))) return win('선봉이 물러났다', '기사들이 쓰러지고 망치가 멈추자, 선봉은 깃발을 거두었다. 외성 위로 검은 서리가 내려앉았다.');
    if (when === 'roundEnd' && s.round >= 8) return win('아침이 왔다', '해가 오르자 선봉이 물러갔다. 외성의 문은 그대로 서 있었다.');
    return null;
  },
};

// ───────── 6막(M8): 차일 B21 ~ B24 · 외전 BD1 · TE1 · 용사 H14 · H15 · 마왕 MB7 · MB8 ─────────

const orcShield = (id: string, pos: Pos): UnitSpec => ({ id, name: '오크 방패병', side: 'ally', token: 'orc_warrior', color: '#6f7d4a', pos, hp: 5, move: 2, skills: ['bash'] });
/** 6막에 곁에 있는 동료(대본의 gone6 · arthur6, 83장에서 접는다) */
const here6 = (extra: Record<string, number>, id: string): boolean =>
  !(id === 'dwik' && extra.gone === 1) && !(id === 'eiris' && extra.gone === 2) && !(id === 'sam' && extra.gone === 3) && !(id === 'arthur' && (extra.arthur ?? 1) === 0);
const undeadOnBoard = (s: BattleState): Unit[] => s.units.filter((u) => isUndead(u) && onBoard(u) && u.bound < 50);

/** 경비의 눈(B21): 경비 앞쪽 두 칸 깊이, 세 칸 너비 */
function cone(s: BattleState, p: Pos, d: 0 | 1 | 2 | 3): Pos[] {
  const dx = [0, 1, 0, -1][d];
  const dy = [-1, 0, 1, 0][d];
  const out: Pos[] = [];
  for (let k = 1; k <= 2; k++)
    for (let off = -1; off <= 1; off++) {
      const q = { x: p.x + dx * k + (dy !== 0 ? off : 0), y: p.y + dy * k + (dx !== 0 ? off : 0) };
      if (inBounds(s, q) && terrainAt(s, q) !== 'wall') out.push(q);
    }
  return out;
}
/** 경비마다 돌아보는 쪽(홀수 턴 · 짝수 턴) */
const B21_FACING: Record<string, [0 | 1 | 2 | 3, 0 | 1 | 2 | 3]> = { g1: [2, 3], g2: [0, 1], g3: [3, 0] };
const supplyGuard = (id: string, pos: Pos): UnitSpec =>
  foe({ id, name: '보급로 경비', token: 'soldier', color: '#8f9aa8', pos, hp: 1, move: 0, skills: [], untouchable: true, gimmick: 'general' });

registerCommander('B21', {
  plan: (c, e) => {
    const facing = B21_FACING[e.id] ?? [2, 2];
    const d = facing[c.s.round % 2 === 1 ? 0 : 1];
    return order(e, 'watch', '경비의 눈 — 두 턴 잇달아 이 칸에서 차례를 마치면 들킨다', cone(c.s, e.pos, d));
  },
  exec: () => {},
});

/**
 * B21 「보급 대열」(85장, 퍼즐 · 잠입): 발데릭 구역의 보급로. 차일은 짐꾼 앞치마를 두르고(경비가 짐꾼으로 본다) 보급 수레 셋의 축을 푼다.
 * 경비의 눈(붉은 칸)에서 두 턴 잇달아 차례를 마치면 들킨다. 둘 이상 풀고 협로 끝(초록 칸)으로 나가면 이긴다. 셋 다면 결과 2. 8턴.
 */
const B21: MapDef = {
  id: 'B21',
  name: '보급 대열',
  kind: 'puzzle',
  place: '85장 · 발데릭 구역의 보급로',
  backdrop: 'bg.supply_post',
  bgm: 'tension',
  objective: '보급 수레의 축을 둘 이상 풀고 협로 끝(초록 칸)으로 나간다. 경비의 눈(붉은 칸)에서 두 턴 잇달아 차례를 마치면 들킨다. 8턴',
  rows: [
    '##########', //
    '#,,,,,,,,#',
    '#.k...k..#',
    '.........E',
    '#...k....#',
    '#,,,,,,,,#',
    '##########',
  ],
  units: (extra) => [{ ...chail({ x: 0, y: 3 }, ['axle', ...gloveSkill(extra)]), hidden: true }, supplyGuard('g1', { x: 4, y: 1 }), supplyGuard('g2', { x: 7, y: 5 }), supplyGuard('g3', { x: 8, y: 1 })],
  maxRounds: 8,
  results: { 1: '둘 이상 풀고 빠져나감', 2: '셋 모두 풀고 빠져나감' },
  hints: [
    { text: '차일은 짐꾼이다 — 경비는 짐꾼을 치지 않는다. 다만 붉은 칸(경비의 눈)에서 두 턴 잇달아 차례를 마치면 들킨다. 보급 수레 곁에서 「축 풀기」.', done: (s) => (s.flags?.axles ?? 0) >= 1 },
    { text: '경비는 턴마다 돌아본다. 둘 이상 풀었으면 협로 끝 초록 칸으로 — 셋이면 더 좋다.', done: () => false },
  ],
  progress: (s) => `푼 수레 ${s.flags?.axles ?? 0} / 3${(s.flags?.watch ?? 0) > 0 ? ' · 경비가 이쪽을 보았다' : ''} · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '셋 모두', ok: (s) => (s.flags?.axles ?? 0) >= 3 },
    { text: '한 번도 경비의 눈에 들지 않고', ok: (s) => !s.flags?.glimpsed },
  ],
  check: (s, when, c) => {
    const ch = getUnit(s, 'chail');
    const axles = s.flags?.axles ?? 0;
    if (when === 'action' && axles >= 2) escapeOnExits(s, c, ['chail']);
    if (ch.gone === 'escaped') {
      return {
        win: true,
        code: axles >= 3 ? 2 : 1,
        title: '협로에서 수레가 엉겼다',
        text: axles >= 3 ? '수레 셋이 한꺼번에 엉겼다. 굴러 나간 바퀴 하나가 길을 통째로 막았다.' : '수레 둘이 협로에서 엉겼다. 방벽이 한 뼘, 뒤로 밀렸다.',
      };
    }
    if (when === 'playerEnd' && onBoard(ch)) {
      const seen = s.intents.some((i) => i.tiles.some((t) => same(t, ch.pos)));
      const watch = seen ? (s.flags?.watch ?? 0) + 1 : 0;
      s.flags = { ...s.flags, watch, ...(seen ? { glimpsed: 1 } : {}) };
      if (seen) c.emit({ t: 'text', at: { ...ch.pos }, text: watch >= 2 ? '「…너, 어느 조 짐꾼이냐?」' : '경비가 짐꾼을 흘끗 본다', color: '#ffb0a0' });
      if (watch >= 2) return lose('들켰다', '같은 경비의 눈에 두 번 잇달아 들었다. 처음부터 다시 해 보자.');
    }
    if (when === 'roundEnd' && s.round >= 8) return lose('보급 대열이 지나갔다', '8턴 안에 축을 풀고 빠져나가지 못했다. 처음부터 다시 해 보자.');
    return null;
  },
};

/**
 * B22 「첫 함성」(87장, 돌파): 마른 고랑이 가로지르는 벌판. 오크의 방패벽(그르 · 오크 둘)이 앞줄을 버티고, 눈 없는 것 여섯이 밀려든다(쓰러져도 다시 일어난다). 3턴에 셋 · 5턴에 둘이 더 온다(M9 균형).
 * 차일이 묻힌 수문(왼쪽)을 「수문 돌리기」로 열면 고랑(금빛 점선)에 물이 흐른다. 물에 선 눈 없는 것은 — 소엔이 물가에 서면 — 잠재우기 한 번에 모두 눕는다.
 * 소엔은 잠재울 때마다 체력 −1(젊은 정령이 한 번 대신 진다). 8턴 버티거나 모두 눕히면 이긴다. 결과 2 = 소엔이 체력 2 이상.
 * extra.gone = 6막에 곁에 없는 동료(1 드위크 · 2 에이리스)
 */
const B22_UNDEAD = 11;
const B22: MapDef = {
  id: 'B22',
  name: '첫 함성',
  kind: 'breakthrough',
  place: '87장 · 마른 고랑의 벌판',
  backdrop: 'bg.battle_plain',
  bgm: 'battle',
  objective: '8턴을 버티거나 눈 없는 것을 모두 눕힌다. 수문을 열면 고랑에 물이 흐르고, 물가의 소엔이 물에 선 것들을 한꺼번에 재운다. 아무도 쓰러지면 안 된다',
  rows: [
    ',,,,,,,,,,', //
    ',,,,,,,,,,',
    '..........',
    'Shhhhhhhhh',
    '..........',
    '..........',
    ',,,,,,,,,,',
    '##,,,,,,##',
  ],
  units: (extra) => [
    chail({ x: 1, y: 6 }, ['push', 'sluice', ...gloveSkill(extra)]),
    { ...soenAlly({ x: 5, y: 6 }, ['lull']), hp: 4 },
    grAlly({ x: 3, y: 5 }),
    orcShield('orc1', { x: 5, y: 5 }),
    orcShield('orc2', { x: 7, y: 5 }),
    ...(here6(extra, 'dwik') ? [dwik({ x: 4, y: 6 }, 6, { skills: ['chop'] })] : []),
    ...(here6(extra, 'eiris') ? [eirisAlly({ x: 8, y: 6 }, ['shoot'])] : []),
    undeadFoe('u1', { x: 1, y: 0 }),
    undeadFoe('u2', { x: 3, y: 1 }),
    undeadFoe('u3', { x: 5, y: 0 }, { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1 } }),
    undeadFoe('u4', { x: 6, y: 1 }),
    undeadFoe('u5', { x: 8, y: 0 }),
    undeadFoe('u6', { x: 9, y: 1 }),
  ],
  waves: [
    { round: 3, units: [undeadFoe('u7', { x: 2, y: 0 }), undeadFoe('u8', { x: 7, y: 0 }), undeadFoe('u9', { x: 5, y: 0 }, { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1 } })] },
    { round: 5, units: [undeadFoe('u10', { x: 1, y: 0 }), undeadFoe('u11', { x: 9, y: 0 })] },
  ],
  flags: () => ({ wetLull: 1, shares: 1 }),
  maxRounds: 8,
  results: { 1: '첫 물결을 눕힘', 2: '소엔이 버팀' },
  tokens: UNDEAD_TOKENS,
  hints: [
    { text: '눈 없는 것은 쓰러뜨려도 다시 일어난다. 오크의 방패벽이 버티는 동안, 차일이 왼쪽 묻힌 수문 곁에서 「수문 돌리기」.', done: (s) => !!s.flags?.flooded },
    { text: '고랑에 물이 흐른다. 소엔이 물가(금빛 점선 곁)에 서서 물에 선 것을 「잠재우기」 — 물길의 것들이 한꺼번에 눕는다. 한 번 쓸 때마다 소엔이 상한다.', done: () => false },
  ],
  progress: (s) => `눕힌 것 ${laidCount(s)} / ${B22_UNDEAD}${s.flags?.flooded ? ' · 고랑에 물이 흐른다' : ''} · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '모두 눕힌다', ok: (s) => laidCount(s) >= B22_UNDEAD },
    { text: '소엔이 체력 3 이상', ok: (s) => getUnit(s, 'soen').hp >= 3 },
  ],
  check: (s, when) => {
    const fallen = fallenAlly(s);
    if (fallen) return lose(`${josa(fallen.name, '이')} 쓰러졌다`, '첫 물결에 줄이 무너졌다. 처음부터 다시 해 보자.');
    const soen = getUnit(s, 'soen');
    const win = (title: string, text: string): BattleResult => ({ win: true, code: soen.hp >= 2 ? 2 : 1, title, text });
    if (s.round >= 3 && laidCount(s) >= B22_UNDEAD) return win('모두 누웠다', '물빛 아래에서 서걱거리던 소리가 멎었다. 벽 위의 병사들이, 그것을 보았다.');
    if (when === 'roundEnd' && s.round >= 8) return win('첫 물결을 버텼다', '밀려들던 대열이 멈췄다. 벌판에, 「어쩌면」이라는 말이 처음 돋아났다.');
    return null;
  },
};

/**
 * B23 「죽은 자의 강」(89장, 큰 판): 대회전 첫날. 등 뒤(아래)는 노천 구덩이 — 눈 없는 것이 아래 두 줄에 닿으면 진다.
 * 아군과 맞붙지 않은 눈 없는 것은 턴 끝마다 구덩이 쪽으로 한 칸씩 밀려 내려온다(M9 균형: 곁에 서서 줄을 붙든다).
 * 흙더미(밀면 무너져 묻는다)로 대열을 묻고, 고랑에 물을 대어 소엔이 물가에서 재운다(젊은 정령 둘이 두 번 짐을 나눈다). 10턴 버티면 이긴다. 결과 2 = 소엔이 쓰러지지 않음.
 * extra.sluice = 1 이면 밤새 수문을 손봐 두었다(처음부터 물이 흐른다) · mound = 1 이면 흙더미가 하나 더 · front = 2 면 정면으로 부딪힌 뒤라 오크가 하나 적다
 */
function b23Rows(extra: Record<string, number>): string[] {
  const mound = (extra.mound ?? 0) === 1;
  return [
    ',,,,,,,,,,,,', //
    ',,,,,,,,,,,,',
    `.d...${mound ? 'd' : '.'}....d.`,
    '............',
    'Shhhhhhhhhhh',
    '............',
    '..d......d..',
    '............',
    ',,,,,,,,,,,,',
    'oooooooooooo',
  ];
}
const b23Undead = (id: string, pos: Pos): UnitSpec => undeadFoe(id, pos, id.endsWith('3') ? { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1 } } : {});
const B23: MapDef = {
  id: 'B23',
  name: '죽은 자의 강',
  kind: 'breakthrough',
  place: '89장 · 대회전의 벌판(옛 물길)',
  backdrop: 'bg.battle_plain',
  bgm: 'battle',
  objective: '10턴을 버틴다. 눈 없는 것이 아래 두 줄(구덩이 끝)에 닿거나 차일이 쓰러지면 진다. 아군과 맞붙지 않은 것은 턴 끝마다 한 칸씩 밀려 내려온다',
  rows: b23Rows,
  units: (extra) => [
    chail({ x: 6, y: 7 }, ['push', 'sluice', 'throw', ...gloveSkill(extra)]),
    { ...soenAlly({ x: 1, y: 6 }, ['lull']), hp: 4, vip: false },
    grAlly({ x: 5, y: 6 }),
    orcShield('orc1', { x: 4, y: 6 }),
    ...((extra.front ?? 1) === 2 ? [] : [orcShield('orc2', { x: 7, y: 6 })]),
    ...(here6(extra, 'dwik') ? [dwik({ x: 8, y: 7 }, 6, { skills: ['chop'], vip: false })] : []),
    ...(here6(extra, 'eiris') ? [eirisAlly({ x: 10, y: 7 }, ['shoot'])] : []),
    ...(here6(extra, 'arthur') ? [arthurAlly({ x: 3, y: 7 })] : []),
    b23Undead('n1', { x: 1, y: 0 }),
    b23Undead('n2', { x: 3, y: 1 }),
    b23Undead('n3', { x: 5, y: 0 }),
    b23Undead('n4', { x: 7, y: 1 }),
    b23Undead('n5', { x: 9, y: 0 }),
    b23Undead('n6', { x: 11, y: 1 }),
  ],
  waves: [
    { round: 2, units: [b23Undead('m1', { x: 2, y: 0 }), b23Undead('m2', { x: 6, y: 0 }), b23Undead('m3', { x: 10, y: 0 })] },
    { round: 4, units: [b23Undead('k1', { x: 1, y: 0 }), b23Undead('k2', { x: 5, y: 0 }), b23Undead('k3', { x: 9, y: 0 })] },
    { round: 6, units: [b23Undead('j1', { x: 3, y: 0 }), b23Undead('j2', { x: 7, y: 0 }), b23Undead('j3', { x: 11, y: 0 })] },
  ],
  flags: (extra) => ({ wetLull: 1, shares: 2, ...((extra.sluice ?? 0) === 1 ? { flooded: 1 } : {}) }),
  maxRounds: 10,
  results: { 1: '첫날을 버팀', 2: '소엔이 쓰러지지 않음' },
  tokens: UNDEAD_TOKENS,
  hints: [
    { text: '죽은 자의 강: 아군 곁에 붙지 않은 눈 없는 것은 턴이 끝날 때마다 구덩이 쪽으로 한 칸 밀려 내려온다. 곁에 서서 줄을 붙들고, 흙더미(갈색)를 「밀기」로 무너뜨려 앞 세 칸의 것들을 파묻는다.', done: (s) => (s.flags?.gravel ?? 0) >= 1 },
    { text: '고랑에 물이 흐르면, 소엔이 물가에 서서 물에 선 것을 「잠재우기」 — 물길의 것들이 한꺼번에 눕는다. 젊은 정령이 두 번 짐을 나눈다.', done: () => false },
  ],
  progress: (s) => {
    const near = Math.min(...undeadOnBoard(s).map((u) => s.h - 2 - u.pos.y), 99);
    const soen = getUnit(s, 'soen');
    return `눕힌 것 ${laidCount(s)}${near < 99 ? ` · 구덩이까지 ${near}줄` : ''}${s.flags?.flooded ? ' · 물길이 찼다' : ''} · 소엔 ${soen.gone ? '쓰러짐' : `체력 ${soen.hp}`} · ${turnsLeft(s, 10)}`;
  },
  challenges: [
    { text: '소엔이 체력 2 이상', ok: (s) => !getUnit(s, 'soen').gone && getUnit(s, 'soen').hp >= 2 },
    { text: '눈 없는 것 열 이상을 눕힌다', ok: (s) => laidCount(s) >= 10 },
  ],
  check: (s, when, c) => {
    const ch = getUnit(s, 'chail');
    if (ch.gone === 'ko') return lose('차일이 쓰러졌다', '서릿김의 강이 성근 줄을 삼켰다. 처음부터 다시 해 보자.');
    if (when === 'roundEnd') {
      // 죽은 자의 강: 아군과 맞붙지 않은 눈 없는 것은 턴 끝마다 구덩이 쪽으로 한 칸씩 밀려 내려온다(곁에 선 아군이 줄을 붙든다)
      const held = (u: Unit) => s.units.some((a) => a.side === 'ally' && onBoard(a) && dist(a.pos, u.pos) <= 1);
      const flowing = undeadOnBoard(s).filter((u) => !held(u) && !u.down && !u.bound);
      if (flowing.length) c.emit({ t: 'text', at: { ...flowing[0].pos }, text: '죽은 자의 강이 한 칸 밀려 내려온다', color: '#b8b8c4' });
      for (const u of flowing) stepToward(c, u, { x: u.pos.x, y: s.h - 2 });
      const broke = undeadOnBoard(s).find((u) => u.pos.y >= s.h - 2);
      if (broke) return lose('줄이 밀렸다', '눈 없는 것이 구덩이 끝까지 밀고 들어왔다. 처음부터 다시 해 보자.');
      if (s.round >= 10) {
        const soen = getUnit(s, 'soen');
        return { win: true, code: soen.gone ? 1 : 2, title: '첫날이 저물었다', text: soen.gone ? '물빛이 꺼졌다. 그래도 줄은 버텼다.' : '「저것들이… 이제야 좀, 쉬네요.」 소엔의 나뭇가지 몇 마디가, 다시 펴지지 않았다.' };
      }
    }
    return null;
  },
};

/** 발데릭(B24): 칠 수 없다. 차일을 쫓는다. 아서가 곁에 서 있으면 움직이지 못한다 */
const baldricChaser = (pos: Pos): UnitSpec =>
  foe({ id: 'baldric', name: '철벽 발데릭', token: 'baldric', color: '#3a3a44', pos, hp: 9, move: 2, skills: [], untouchable: true, ai: { shape: 'sweep', dmg: 2, targets: ['chail'] } });
const B24_HELP = { soen: 1, dwik: 2, eiris: 4, sam: 8, arthur: 16 };
const b24Rows = (extra: Record<string, number>): string[] => [
  '####qqqq####', //
  '####qI:q####',
  '####qqqq####',
  ',,,oooooo,,,',
  ',,,oooooo,,,',
  '............',
  '.....L.L....',
  '............',
  `,,,,,,${(extra.axle ?? 0) === 1 ? ',' : 'Y'},,,,,`,
  ',,,,,,,,,,,,',
];

/**
 * B24 「가장 약한 손의 자리」(91장, 큰 판): 대회전 마지막 날. 위쪽 가운데 실잡이의 보루(돌벽 · 안에서 지른 빗장), 그 앞은 깊은 도랑.
 * 차일이 통나무를 도랑에 던져 다리를 놓고 → 돌벽을 「넘어 오르기」 → 안쪽 빗장을 「빗장 풀기」 하면 실잡이들이 손을 놓아 눈 없는 것이 모두 눕는다(이긴다).
 * 발데릭(칠 수 없음)이 차일을 쫓는다 — 아서가 곁에 서 있으면 움직이지 못한다. 그르는 4턴 끝에 길목에 선다(그 뒤로 칠 수 없다). 12턴. 결과 2 = 아무도 쓰러지지 않음.
 * 도움 기술(extra.help, 인연 「높음」): 소엔 1 · 드위크 2 · 에이리스 4 · 샘 8 · 아서 16. extra.baldric = 외전 발데릭을 봤다(새 눈 없는 것이 준다) · teo = 외전 테오(자플랜 창병 둘이 없다) · axle = 밤새 굄목을 어긋내 둠
 */
const B24: MapDef = {
  id: 'B24',
  name: '가장 약한 손의 자리',
  kind: 'breakthrough',
  place: '91장 · 실잡이의 보루',
  backdrop: 'bg.threader_keep',
  bgm: 'battle',
  objective: '통나무 둘을 도랑(두 줄)에 던져 다리를 놓고, 보루의 돌벽을 넘어 안쪽 빗장을 푼다. 차일이 쓰러지면 진다. 발데릭은 칠 수 없다 — 아서가 곁에 서면 멈춘다. 12턴',
  rows: b24Rows,
  units: (extra) => {
    const help = extra.help ?? 0;
    const has = (id: string) => here6(extra, id);
    return [
      chail({ x: 6, y: 9 }, ['push', 'throw', 'climb', 'unbar', ...(help & B24_HELP.dwik && has('dwik') ? (['fling'] as SkillId[]) : [])]),
      { ...soenAlly({ x: 4, y: 9 }, ['lull', 'heal']), vip: false },
      grAlly({ x: 5, y: 8 }),
      ...(has('arthur') ? [arthurAlly({ x: 8, y: 8 })] : []),
      ...(has('dwik') ? [dwik({ x: 7, y: 9 }, 6, { skills: ['chop'], vip: false })] : []),
      ...(has('eiris') ? [eirisAlly({ x: 3, y: 9 }, ['shoot'])] : []),
      ...(has('sam') ? [samAlly({ x: 9, y: 9 }, help & B24_HELP.sam ? { hidden: true } : {})] : []),
      undeadFoe('s1', { x: 2, y: 5 }),
      undeadFoe('s2', { x: 4, y: 5 }),
      undeadFoe('s3', { x: 8, y: 5 }, { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1 } }),
      undeadFoe('s4', { x: 10, y: 5 }),
      undeadFoe('s5', { x: 1, y: 7 }),
      undeadFoe('s6', { x: 10, y: 7 }),
      undeadFoe('s7', { x: 6, y: 5 }),
      ...((extra.teo ?? 0) === 1 ? [] : [spearman('z1', { x: 0, y: 6 }), spearman('z2', { x: 11, y: 6 })]),
      baldricChaser({ x: 11, y: 9 }),
    ];
  },
  waves: [
    { round: 2, units: [undeadFoe('w1', { x: 0, y: 5 }), undeadFoe('w2', { x: 11, y: 5 })] },
    { round: 4, units: [undeadFoe('w3', { x: 1, y: 5 }), undeadFoe('w4', { x: 10, y: 5 })] },
  ],
  hideIntents: (extra) => ((extra.help ?? 0) & B24_HELP.sam && here6(extra, 'sam') ? 0 : 1),
  flags: (extra) => {
    const help = extra.help ?? 0;
    const eiris = here6(extra, 'eiris');
    return {
      fling: help & B24_HELP.dwik ? 1 : 0,
      blueArrow: help & B24_HELP.soen && eiris ? 1 : 0,
      shares: help & B24_HELP.soen && !eiris ? 99 : 0,
      dropArrow: help & B24_HELP.eiris ? 1 : 0,
      pinRange: help & B24_HELP.arthur ? 2 : 1,
      lessWaves: (extra.baldric ?? 0) === 1 ? 1 : 0,
    };
  },
  maxRounds: 12,
  results: { 1: '보루의 빗장을 풀었다', 2: '아무도 쓰러지지 않음' },
  tokens: [...UNDEAD_TOKENS, 'soldier', 'baldric'],
  hints: [
    { text: '보루 앞은 두 줄 깊이의 도랑이다. 통나무를 들어 도랑에 「던지기」 — 떨어진 자리가 다리가 된다(돌벽의 빈 틈 아래 세로 한 줄에 둘). 발데릭은 칠 수 없다. 아서를 그 곁에 세우면 멈춘다.', done: (s) => s.terrain.filter((t) => t === 'bridge').length >= 2 },
    { text: '다리 위에서 돌벽을 「넘어 오르기」 — 차일만 오른다. 안쪽의 굵은 빗장을 「빗장 풀기」 하면 실잡이들이 손을 놓는다.', done: () => false },
  ],
  progress: (s) => {
    const bridged = s.terrain.some((t) => t === 'bridge');
    const inside = onBoard(getUnit(s, 'chail')) && getUnit(s, 'chail').pos.y <= 1;
    return `${inside ? '보루 안' : bridged ? '도랑에 다리를 놓았다' : '도랑 앞'}${s.flags?.grHold ? ' · 그르가 길목에 섰다' : ''} · ${turnsLeft(s, 12)}`;
  },
  challenges: [
    { text: '아무도 쓰러지지 않게', ok: (s) => s.result?.code === 2 },
    { text: '9턴 안에', ok: (s) => s.round <= 9 },
  ],
  check: (s, when, c) => {
    if ((s.flags?.bars ?? 0) >= 1 && !s.flags?.released) {
      s.flags = { ...s.flags, released: 1 };
      c.emit({ t: 'text', at: { x: 5, y: 1 }, text: '문이 안에서 열렸다 — 실잡이들이 손을 놓는다', color: '#f0c56c' });
      for (const u of undeadOnBoard(s)) goAway(c, u, 'rest');
    }
    const ch = getUnit(s, 'chail');
    if (ch.gone === 'ko') return lose('차일이 쓰러졌다', '보루의 문은 끝내 안에서 열리지 않았다. 처음부터 다시 해 보자.');
    if (s.flags?.released) {
      const clean = !s.units.some((u) => u.side === 'ally' && u.gone === 'ko');
      return {
        win: true,
        code: clean ? 2 : 1,
        title: '모두의 손이 길을 열었다',
        text: '보루 안에서 빗장이 들렸다. 벌판의 죽은 것들이, 한 자락씩 누웠다. 모두의 손이 한 자락씩 되찾은 벌판이었다.',
      };
    }
    const b = s.units.find((u) => u.id === 'baldric' && onBoard(u));
    const arthur = s.units.find((u) => u.id === 'arthur' && onBoard(u));
    if (when === 'playerEnd' && b && arthur && dist(arthur.pos, b.pos) <= (s.flags?.pinRange ?? 1)) {
      b.bound = 1;
      if (s.intents.some((i) => i.by === b.id)) {
        s.intents = s.intents.filter((i) => i.by !== b.id);
        c.emit({ t: 'cancel', id: b.id, why: '「네 상대는, 저 아이가 아니라, 나다.」' });
      }
    }
    if (when === 'roundEnd') {
      if (s.round >= 4 && !s.flags?.grHold) {
        const gr = s.units.find((u) => u.id === 'gr' && onBoard(u));
        s.flags = { ...s.flags, grHold: 1 };
        if (gr) {
          gr.untouchable = true;
          gr.move = 0;
          c.emit({ t: 'text', at: { ...gr.pos }, text: '「맨 앞은, 우리 오크가 막는다.」', color: '#c8d0a0' });
        }
      }
      // 외전 발데릭을 봤으면 새로 오는 눈 없는 것이 하나씩 적다(물결의 둘째를 눕힌다)
      if (s.flags?.lessWaves && (s.round === 2 || s.round === 4)) {
        const id = s.round === 2 ? 'w2' : 'w4';
        const u = s.units.find((x) => x.id === id && onBoard(x));
        if (u) goAway(c, u, 'rest');
      }
      if (s.round >= 12) return lose('해가 졌다', '12턴 안에 보루의 빗장을 풀지 못했다. 처음부터 다시 해 보자.');
    }
    return null;
  },
};

/**
 * BD1 「무너지지 않는 목」(발데릭 외전, 방어): 3국 진영 첫 겨울의 목책. 발데릭과 자플랜 창병 넷이 목을 지킨다. 돌산을 빼앗긴 오크들이 밤에 넘어온다(뒤의 아이들은 싸우지 않는다).
 * 3턴째부터 천 덮인 수레 곁에서 「천을 걷는다」 — 되세운 병사 넷이 목을 메운다(결과 1). 걷지 않고 8턴을 버티면 결과 2(「산 자로만」).
 * 발데릭이 쓰러지거나 창병 둘이 쓰러지면 진다.
 */
const BD1_SPEARS = ['zs1', 'zs2', 'zs3', 'zs4'];
const zSpear = (id: string, pos: Pos): UnitSpec => ({ id, name: '자플랜 창병', side: 'ally', token: 'soldier', color: '#8f9aa8', pos, hp: 4, move: 2, skills: ['spear'] });
const raised = (id: string, pos: Pos): UnitSpec => ({ id, name: '되세운 병사', side: 'ally', token: 'frost_spear', color: '#9aa0a8', pos, hp: 3, move: 1, skills: ['spear'], untouchable: true });
const orcKid = (id: string, pos: Pos): UnitSpec => foe({ id, name: '오크 아이', token: 'orc_young', color: '#a8b87a', pos, hp: 2, move: 0, skills: [], ai: { shape: 'melee', dmg: 1, targets: [], only: true } });
const BD1: MapDef = {
  id: 'BD1',
  name: '무너지지 않는 목',
  kind: 'breakthrough',
  place: '발데릭 외전 · 3국 진영의 첫 겨울',
  backdrop: 'bg.baldric_camp',
  bgm: 'battle',
  objective: '8턴 동안 목을 지킨다. 발데릭이 쓰러지거나 창병 둘이 쓰러지면 진다. 3턴부터 뒤의 수레 곁에서 「천을 걷는다」를 쓸 수 있다',
  rows: [
    ',,,,,,,,,,', //
    ',,,,,,,,,,',
    '###....###',
    '###....###',
    '#........#',
    '#.X......#',
    '##########',
  ],
  units: () => [
    { id: 'baldric', name: '발데릭', side: 'ally', token: 'baldric', color: '#3a3a44', pos: { x: 4, y: 4 }, hp: 8, move: 2, skills: ['sword', 'uncover'], vip: true },
    zSpear('zs1', { x: 3, y: 3 }),
    zSpear('zs2', { x: 4, y: 3 }),
    zSpear('zs3', { x: 5, y: 3 }),
    zSpear('zs4', { x: 6, y: 3 }),
    orc('o1', { x: 2, y: 1 }),
    orc('o2', { x: 4, y: 0 }),
    orc('o3', { x: 6, y: 1 }),
    orc('o4', { x: 8, y: 0 }),
    orcKid('kid1', { x: 0, y: 0 }),
    orcKid('kid2', { x: 9, y: 0 }),
  ],
  waves: [
    { round: 3, units: [orc('o5', { x: 3, y: 0 }), orc('o6', { x: 6, y: 0 }), orcWarrior('ow1', { x: 5, y: 0 })] },
    { round: 5, units: [orc('o7', { x: 2, y: 0 }), orc('o8', { x: 7, y: 0 })] },
  ],
  flags: () => ({ cartAt: 3 }),
  maxRounds: 8,
  results: { 1: '수레의 천을 걷었다', 2: '산 자로만 버텼다' },
  tokens: ['orc_young', 'orc_warrior', 'frost_spear'],
  hints: [
    { text: '목(가운데 네 칸)을 창병이 막는다. 넘어온 오크는 발데릭의 검으로. 뒤쪽 아이들은 싸우지 않는다.', done: (s) => s.round >= 3 },
    { text: '수레가 왔다(왼쪽 아래). 발데릭이 곁에서 「천을 걷는다」 — 되세운 병사들이 목을 메운다. 걷지 않고 버틸 수도 있다.', done: () => false },
  ],
  progress: (s) => `${s.flags?.uncovered ? '천을 걷었다' : s.round >= (s.flags?.cartAt ?? 3) ? '수레가 와 있다' : '수레를 기다린다'} · 쓰러진 창병 ${BD1_SPEARS.filter((id) => getUnit(s, id).gone).length} · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '천을 걷지 않고', ok: (s) => !s.flags?.uncovered },
    { text: '오크 아이들을 다치게 하지 않고', ok: (s) => ['kid1', 'kid2'].every((id) => getUnit(s, id).hp === getUnit(s, id).maxHp) },
  ],
  check: (s, when, c) => {
    if (s.flags?.uncovered && !s.flags?.risen) {
      s.flags = { ...s.flags, risen: 1 };
      [3, 4, 5, 6].forEach((x, i) => spawnUnit(c, raised(`raised${i + 1}`, { x, y: 2 })));
    }
    if (getUnit(s, 'baldric').gone) return lose('발데릭이 쓰러졌다', '한 번도 뚫린 적 없는 목이, 그 밤 뚫렸다. 처음부터 다시 해 보자.');
    if (BD1_SPEARS.filter((id) => getUnit(s, id).gone).length >= 2) return lose('창병 둘이 쓰러졌다', '목이 무너졌다. 처음부터 다시 해 보자.');
    if (when === 'roundEnd' && s.round >= 8) {
      return s.flags?.uncovered
        ? { win: true, code: 1, title: '목이 버텼다', text: '서리 낀 얼굴들이 목 앞에 서 있었다. 오크의 창을 몸으로 받아 내고, 쓰러지지 않고.' }
        : { win: true, code: 2, title: '산 자로만', text: '천 한 자락 걷히지 않았다. 목 앞에는 산 병사들의 시신이 쌓여 있었다.' };
    }
    return null;
  },
};

/** 물빛이 턴마다 위에서 한 줄씩 번진다(TE1 · H14): 번진 줄의 눈 없는 것은 눕는다 */
function lightRows(s: BattleState, c: Ctx): void {
  const y = s.round - 1;
  if (y < 0 || y >= s.h) return;
  const row = [...Array(s.w).keys()].map((x) => ({ x, y }));
  c.emit({ t: 'sweep', id: 'light', tiles: row });
  for (const u of s.units) if (isUndead(u) && onBoard(u) && u.pos.y <= y) goAway(c, u, 'rest');
}
const wounded = (id: string, pos: Pos): UnitSpec => ({ id, name: '쓰러진 병사', side: 'ally', token: 'recruit', color: '#a8a090', pos, hp: 2, move: 0, skills: [], carryable: true });
const TE1_WOUNDED = ['w1', 'w2', 'w3'];

/**
 * TE1 「물빛 아래」(테오 외전, 구출): 죽은 대열의 뒤. 테오와 신병 둘이 쓰러진 산 병사 셋을 업어 뒤(아래 초록 칸)로 나른다.
 * 위에서부터 물빛이 한 줄씩 번지며 눈 없는 것들이 눕는다. 실이 끊긴 것들이 마지막으로 비틀거린다. 핀(눈 없는 것)은 치지 않는다 — 3턴째 물빛 아래 눕는다.
 * 셋을 다 나르면 이긴다. 결과 2 = 핀을 치지 않음.
 */
const TE1: MapDef = {
  id: 'TE1',
  name: '물빛 아래',
  kind: 'breakthrough',
  place: '테오 외전 · 죽은 대열의 뒤',
  backdrop: 'bg.battle_plain',
  bgm: 'battle',
  objective: '쓰러진 병사 셋을 「업기」로 업어 아래 초록 칸으로 나른다. 테오나 쓰러진 병사가 쓰러지면 진다. 핀은 치지 않는다. 8턴',
  rows: [
    ',,,,,,,,,,', //
    ',,,,,,,,,,',
    '..........',
    '..........',
    '..........',
    '..........',
    ',,,,,,,,,,',
    'EEEEEEEEEE',
  ],
  units: () => [
    { ...teo({ x: 5, y: 6 }), skills: ['spear', 'carry', 'drop'], vip: true },
    { id: 'r1', name: '신병', side: 'ally', token: 'recruit', color: '#a8a090', pos: { x: 2, y: 6 }, hp: 3, move: 3, skills: ['carry', 'drop'] },
    { id: 'r2', name: '신병', side: 'ally', token: 'recruit', color: '#a8a090', pos: { x: 8, y: 6 }, hp: 3, move: 3, skills: ['carry', 'drop'] },
    wounded('w1', { x: 2, y: 1 }),
    wounded('w2', { x: 5, y: 1 }),
    wounded('w3', { x: 8, y: 1 }),
    foe({ id: 'fin', name: '핀', token: 'fin', color: '#c8c0a8', pos: { x: 5, y: 2 }, hp: 3, move: 0, skills: [], undead: true, ai: { shape: 'melee', dmg: 1, targets: [], only: true } }),
    tangled('t1', { x: 0, y: 4 }, { ai: { shape: 'melee', dmg: 1, targets: ['teo', 'r1', 'r2'], only: true } }),
    tangled('t2', { x: 9, y: 5 }, { ai: { shape: 'melee', dmg: 1, targets: ['teo', 'r1', 'r2'], only: true } }),
    tangled('t3', { x: 3, y: 2 }, { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1, targets: ['teo', 'r1', 'r2'], only: true } }),
  ],
  waves: [{ round: 3, units: [tangled('t4', { x: 0, y: 6 }, { ai: { shape: 'melee', dmg: 1, targets: ['teo', 'r1', 'r2'], only: true } }), tangled('t5', { x: 9, y: 6 }, { ai: { shape: 'melee', dmg: 1, targets: ['teo', 'r1', 'r2'], only: true } })] }],
  maxRounds: 8,
  results: { 1: '셋을 업어 나름', 2: '핀을 치지 않음' },
  tokens: [...UNDEAD_TOKENS, 'fin'],
  hints: [
    { text: '쓰러진 병사 곁에서 「업기」 — 업은 채 아래 초록 칸에 들어서면 함께 빠져나간다. 업은 동안은 손을 못 쓴다.', done: (s) => s.units.some((u) => !!u.carrying) },
    { text: '물빛이 턴마다 위에서 한 줄씩 번진다. 번진 줄의 것들은 눕는다. 핀은 3턴째 스스로 눕는다 — 치지 말자.', done: () => false },
  ],
  progress: (s) => `나른 병사 ${escapedOf(s, TE1_WOUNDED)} / 3 · 물빛 ${Math.max(0, s.round - 1)}줄 · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '핀을 치지 않고', ok: (s) => getUnit(s, 'fin').hp === getUnit(s, 'fin').maxHp },
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c);
    const lost = ['teo', ...TE1_WOUNDED].map((id) => getUnit(s, id)).find((u) => u.gone === 'ko');
    if (lost) return lose(`${josa(lost.name, '이')} 쓰러졌다`, '물빛이 닿기 전에 한 사람을 잃었다. 처음부터 다시 해 보자.');
    if (TE1_WOUNDED.every((id) => getUnit(s, id).gone === 'escaped')) {
      const fin = getUnit(s, 'fin');
      const spared = fin.hp === fin.maxHp;
      return { win: true, code: spared ? 2 : 1, title: '셋을 데려왔다', text: spared ? '핀은 물빛 아래에서 스스로 누웠다. 테오의 칼은 끝내 그 몸에 닿지 않았다.' : '셋을 데려왔다. 테오는 칼을 쥔 손을, 오래 펴지 못했다.' };
    }
    if (when === 'roundEnd') {
      lightRows(s, c);
      const fin = getUnit(s, 'fin');
      if (s.round >= 3 && onBoard(fin)) {
        c.emit({ t: 'text', at: { ...fin.pos }, text: '물빛 아래 — 핀이 눕는다', color: '#9fd0ff' });
        goAway(c, fin, 'rest');
      }
      if (s.round >= 8) return lose('대열이 지나갔다', '8턴 안에 셋을 나르지 못했다. 처음부터 다시 해 보자.');
    }
    return null;
  },
};

const H14_RECRUITS = ['teo', 'r1', 'r2'];
const hess = (pos: Pos, more: Partial<UnitSpec> = {}): UnitSpec => ({ id: 'hess', name: '헤스', side: 'ally', token: 'hess', color: '#9a8a7a', pos, hp: 6, move: 2, skills: ['blade'], ...more });

/**
 * H14 「죽은 대열의 뒤」(용사 22장): 대회전 첫날의 벌판. 물빛이 턴마다 위에서 한 줄씩 번지며 죽은 대열이 눕는다.
 * 실이 엉킨 것들이 아래로 비틀거리며 움직이는 것은 모두 친다. 신병 셋(테오 · 신병 둘)을 아래 대열(초록 칸)로 물린다. 결과 = 1 + 다치지 않은 신병 수. 증표 없음.
 */
const H14: MapDef = {
  id: 'H14',
  name: '죽은 대열의 뒤',
  kind: 'breakthrough',
  place: '용사 22장 · 대회전 첫날의 벌판',
  backdrop: 'bg.battle_plain',
  bgm: 'battle',
  objective: '신병 셋(테오 · 신병 둘)을 아래 대열(초록 칸)로 물린다. 실이 엉킨 것은 베어도 다시 일어난다. 루카나 신병이 쓰러지면 진다. 8턴',
  rows: [
    ',,,,,,,,,,', //
    ',,,,,,,,,,',
    '..........',
    '..........',
    '..........',
    ',,,,,,,,,,',
    ',,,,,,,,,,',
    'EEEEEEEEEE',
  ],
  units: (extra) => [
    luka({ x: 5, y: 3 }, extra),
    leon({ x: 3, y: 3 }),
    odel({ x: 7, y: 4 }),
    ...withGuest(extra, isolde({ x: 6, y: 3 })),
    teo({ x: 5, y: 1 }),
    { id: 'r1', name: '신병', side: 'ally', token: 'recruit', color: '#a8a090', pos: { x: 2, y: 1 }, hp: 3, move: 3, skills: [] },
    { id: 'r2', name: '신병', side: 'ally', token: 'recruit', color: '#a8a090', pos: { x: 8, y: 1 }, hp: 3, move: 3, skills: [] },
    tangled('t1', { x: 1, y: 4 }),
    tangled('t2', { x: 4, y: 5 }),
    tangled('t3', { x: 8, y: 5 }, { token: 'frost_spear', ai: { shape: 'lunge', dmg: 1 } }),
    tangled('t4', { x: 9, y: 3 }),
  ],
  waves: [{ round: 2, units: [tangled('t5', { x: 0, y: 6 }), tangled('t6', { x: 9, y: 6 })] }],
  maxRounds: 8,
  results: { 1: '신병을 물림', 2: '하나가 다치지 않음', 3: '둘이 다치지 않음', 4: '셋 모두 다치지 않음' },
  tokens: UNDEAD_TOKENS,
  tokenText: '이 판은 전공 증표가 나오지 않는다(눈 없는 것은 쓰러지지 않는다)',
  hints: [
    { text: '실이 엉킨 것들은 움직이는 것은 모두 친다. 넘어뜨리고 막아서서, 신병들이 아래 초록 칸으로 갈 길을 연다.', done: (s) => s.round >= 2 },
    { text: '물빛이 턴마다 위에서 한 줄씩 번진다. 번진 줄의 것들은 다시 일어나지 않는다.', done: () => false },
  ],
  progress: (s) => `물린 신병 ${escapedOf(s, H14_RECRUITS)} / 3 · 물빛 ${Math.max(0, s.round - 1)}줄 · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '셋 모두 다치지 않게', ok: (s) => s.result?.code === 4 },
    { text: '6턴 안에', ok: (s) => s.round <= 6 },
  ],
  check: (s, when, c) => {
    if (when === 'action') escapeOnExits(s, c, H14_RECRUITS);
    const lost = ['luka', ...H14_RECRUITS].map((id) => getUnit(s, id)).find((u) => u.gone === 'ko');
    if (lost) return lose(`${josa(lost.name, '이')} 쓰러졌다`, '죽은 대열의 뒤에서 한 사람을 잃었다. 처음부터 다시 해 보자.');
    if (H14_RECRUITS.every((id) => getUnit(s, id).gone === 'escaped')) {
      const whole = H14_RECRUITS.filter((id) => getUnit(s, id).hp === getUnit(s, id).maxHp).length;
      return { win: true, code: 1 + whole, title: '대열 뒤로', text: '신병들이 아래 대열에 섰다. 벌판 위로, 물빛이 마지막 줄까지 번졌다.' };
    }
    if (when === 'roundEnd') {
      lightRows(s, c);
      if (s.round >= 8) return lose('벌판이 닫혔다', '8턴 안에 신병들을 물리지 못했다. 처음부터 다시 해 보자.');
    }
    return null;
  },
};

/** 마지막 밤의 왕(H15, 적 쪽): 장막 — 칠 수 없다. 턴마다 셋 중 하나를 예고한다 */
const lastKing = (pos: Pos): UnitSpec => foe({ id: 'maou', name: '마왕', token: 'maou', color: '#6a4aa8', pos, hp: 8, move: 0, skills: [], untouchable: true, gimmick: 'general' });
const kingTarget = (s: BattleState, p: Pos): Unit | null =>
  s.units.filter((a) => a.side === 'ally' && onBoard(a) && !a.weak && !a.hidden).sort((a, b) => dist(a.pos, p) - dist(b.pos, p) || idx(s, a.pos) - idx(s, b.pos))[0] ?? null;

registerCommander('H15', {
  plan: (c, e) => {
    const s = c.s;
    const t = kingTarget(s, e.pos);
    if (!t) return null;
    const cmd = pickOrder(s, ['press', 'wave', 'lance']);
    if (cmd === 'press') {
      const tiles: Pos[] = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const q = { x: t.pos.x + dx, y: t.pos.y + dy };
        if (inBounds(s, q) && terrainAt(s, q) !== 'wall') tiles.push(q);
      }
      return order(e, cmd, '짓누르기 — 3×3 안의 모두 1 피해 · 다음 턴에 움직이지 못한다', tiles, 1, t.id);
    }
    if (cmd === 'wave') {
      const tiles = [...Array(s.w).keys()].map((x) => ({ x, y: t.pos.y })).filter((q) => terrainAt(s, q) !== 'wall');
      return order(e, cmd, '검은 파도 — 그 줄의 모두 1 피해', tiles, 1, t.id);
    }
    return order(e, cmd, '어둠의 창 — 한 사람에게 2 피해', [t.pos], 2, t.id);
  },
  exec: (c, _e, intent) => {
    const s = c.s;
    for (const p of intent.tiles) {
      // 셈 밖의 아이(소년병)는 장막도 마법도 보지 않는다
      const u = s.units.find((a) => a.side === 'ally' && onBoard(a) && same(a.pos, p) && !a.weak);
      if (!u) continue;
      damage(c, u, intent.dmg);
      if (!u.gone && intent.gimmick?.cmd === 'press') {
        u.rooted = true;
        c.emit({ t: 'root', id: u.id });
      }
    }
  },
});

/**
 * H15 「마지막 밤」(용사 24장, 보스전): 모르한 성문 안 마당. 마왕(장막 — 칠 수 없다)이 턴마다 짓누르기 · 검은 파도 · 어둠의 창 중 하나를 예고한다.
 * 대열 끝의 소년병(셈 밖, 회색)은 뒤에서 밀려 턴마다 한 칸씩 마왕에게 다가간다 — 닿으면 칼끝이 스친다(결과 1).
 * 「약한 손」(extra.weak) 이거나 잿빛 칼(extra.ash)이면 루카에게 「장막을 뚫는 칼」이 열린다 — 마왕의 체력(8)을 먼저 0으로 만들면 결과 2. 루카가 쓰러지면 진다. 증표 없음.
 */
const H15_BOY_START = { x: 5, y: 8 };
const H15: MapDef = {
  id: 'H15',
  name: '마지막 밤',
  kind: 'breakthrough',
  place: '용사 24장 · 모르한 성문 안 마당',
  backdrop: 'bg.morhan_gate',
  bgm: 'dominion',
  objective: '마왕의 장막은 칼을 튕긴다. 대열 끝의 소년병이 왕에게 닿을 때까지 버티거나 — 장막이 세지 않는 칼이면 — 왕을 먼저 쓰러뜨린다. 루카가 쓰러지면 진다. 10턴',
  rows: [
    '##########', //
    '#::::::::#',
    '#,,,,,,,,#',
    '#,,,,,,,,#',
    '#,,R,,R,,#',
    '#,,,,,,,,#',
    '#,,,,,,,,#',
    '#,,,,,,,,#',
    '#,,,,,,,,#',
  ],
  units: (extra) => {
    const pierce = (extra.weak ?? 0) === 1 || (extra.ash ?? 0) === 1;
    return [
      luka({ x: 5, y: 6 }, extra, pierce ? ['pierce'] : []),
      leon({ x: 3, y: 6 }),
      hess({ x: 7, y: 6 }),
      odel({ x: 4, y: 7 }),
      ...withGuest(extra, isolde({ x: 6, y: 7 })),
      { id: 'boy', name: '대열 끝의 소년병', side: 'ally', token: 'boy_soldier', color: '#9a9aa6', pos: H15_BOY_START, hp: 2, move: 0, skills: [], weak: 3, untouchable: true },
      lastKing({ x: 5, y: 1 }),
    ];
  },
  flags: (extra) => ({ pierce: (extra.weak ?? 0) === 1 || (extra.ash ?? 0) === 1 ? 1 : 0 }),
  maxRounds: 10,
  results: { 1: '소년병의 칼', 2: '루카가 직접' },
  tokenText: '이 판은 전공 증표가 나오지 않는다',
  hints: [
    { text: '마왕의 장막은 센 칼을 튕긴다 — 쳐도 닿지 않는다. 예고(붉은 칸)를 피하며 버티자. 회색 테의 소년병은 셈 밖이라 마법이 비껴간다.', done: (s) => s.round >= 2 },
    { text: '루카에게 「장막을 뚫는 칼」이 있으면 — 장막이 그 칼만은 세지 않는다. 왕 곁에 서서 베자.', done: () => false },
  ],
  progress: (s) => {
    const k = getUnit(s, 'maou');
    const boy = getUnit(s, 'boy');
    return `${s.flags?.pierce ? `왕 체력 ${k.hp} / ${k.maxHp} · ` : ''}소년병 → 왕 ${dist(boy.pos, k.pos)}칸 · ${turnsLeft(s, 10)}`;
  },
  challenges: [
    { text: '루카가 한 번도 상하지 않게', ok: (s) => getUnit(s, 'luka').hp === getUnit(s, 'luka').maxHp },
    { text: '아무도 쓰러지지 않게', ok: (s) => !s.units.some((u) => u.side === 'ally' && u.gone === 'ko') },
  ],
  check: (s, when, c) => {
    const k = getUnit(s, 'maou');
    if (k.hp <= 0) return { win: true, code: 2, title: '루카의 칼이 닿았다', text: '장막이 세지 않은 칼이었다. 왕의 눈이, 처음으로 루카를 보았다.' };
    if (getUnit(s, 'luka').gone === 'ko') return lose('루카가 쓰러졌다', '마지막 밤의 어둠이 정예의 맨 앞을 삼켰다. 처음부터 다시 해 보자.');
    if (when === 'roundEnd') {
      const boy = getUnit(s, 'boy');
      // 뒤에서 밀려 한 칸씩(아이는 스스로 걷지 않는다)
      if (dist(boy.pos, k.pos) > 1) stepToward(c, boy, k.pos, 1);
      if (dist(boy.pos, k.pos) <= 1) return { win: true, code: 1, title: '값싼 칼끝', text: '뒤에서 밀린 아이의 칼끝이 갑주의 틈으로 들어갔다. 상처가 아물지 않았다. 검게 엉겼다.' };
      if (s.round >= 10) return lose('밤이 끝나지 않았다', '10턴이 지났다. 처음부터 다시 해 보자.');
    }
    return null;
  },
};

const MB7_FOLK = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'];

/**
 * MB7 「북쪽 국경」(mo17): 북쪽 고개의 변경 마을. 남쪽에서 쫓겨 오는 피란민 여섯을 국경 문(초록 칸) 안으로.
 * 값을 받지 못한 벨류엔 용병(센 적) · 현상금 사냥꾼, 셈 밖의 짐꾼 · 회수반 수레꾼이 마을을 턴다. 마법과 소환이 모두 열려 있다(검은 파도 포함). 넷 이상이면 이기고, 여섯이면 결과 2. 8턴.
 */
const MB7: MapDef = {
  id: 'MB7',
  name: '북쪽 국경',
  kind: 'breakthrough',
  place: '마왕 6막 · 북쪽 고개의 변경 마을',
  backdrop: 'bg.border_tower',
  bgm: 'dominion',
  objective: '피란민 여섯을 국경 문(초록 칸) 안으로 — 넷 이상. 8턴. 마왕이 쓰러지면 진다',
  rows: [
    '####EEEE####', //
    '#,,,,::,,,,#',
    '#,O,,::,,O,#',
    ',,,,,,,,,,,,',
    ',,H,,,,,,H,,',
    ',,,,,,,,,,,,',
    ',,,R,,,,R,,,',
    ',,,,,,,,,,,,',
    ',,,,,,,,,,,,',
  ],
  units: (extra) => [
    maouKing({ x: 8, y: 1 }, extra, 6),
    kept(extra, 'f1', '늙은 오크', 'refugee_old', '#988a6a', { x: 4, y: 7 }, 3),
    kept(extra, 'f2', '드워프 아이', 'refugee_child', '#d8c08a', { x: 5, y: 8 }, 2),
    kept(extra, 'f3', '뿔 덜 여문 마족', 'refugee_child', '#c8b0d8', { x: 6, y: 8 }, 2),
    kept(extra, 'f4', '뿔 덜 여문 마족', 'refugee_child', '#c8b0d8', { x: 7, y: 7 }, 2),
    kept(extra, 'f5', '마족 어미', 'refugee_mother', '#c09a8a', { x: 5, y: 7 }, 3),
    kept(extra, 'f6', '숲을 잃은 엘프', 'elf_elder', '#c9d8a8', { x: 6, y: 7 }, 3),
    mHunter('h1', { x: 0, y: 7 }, MB7_FOLK),
    mHunter('h2', { x: 11, y: 7 }, MB7_FOLK),
    mSoldier('s1', { x: 0, y: 5 }, 'lunge', MB7_FOLK),
    mSoldier('s2', { x: 11, y: 5 }, 'melee', MB7_FOLK),
    mPorter('pt1', { x: 2, y: 8 }, '용병의 짐꾼', MB7_FOLK),
    mPorter('pt2', { x: 9, y: 8 }, '회수반 수레꾼', MB7_FOLK),
  ],
  waves: [{ round: 3, units: [mMage('m1', { x: 11, y: 3 }), mSoldier('s3', { x: 0, y: 3 }, 'lunge', MB7_FOLK)] }],
  ...maouCommon(6),
  maxRounds: 8,
  results: { 1: '넷 이상 국경 문으로', 2: '여섯 모두' },
  hints: [
    { text: '6막에는 「검은 파도」가 열린다 — 마왕 곁 한쪽으로 다섯 칸, 센 적을 쓸어 민다. 짐꾼 · 수레꾼은 셈 밖이다 — 소환수로.', done: (s) => s.round >= 3 },
  ],
  progress: (s) => `국경 문으로 ${escapedOf(s, MB7_FOLK)} / 6 · 마력 ${s.maou?.mana ?? 0} · ${turnsLeft(s, 8)}`,
  challenges: [
    { text: '여섯 모두', ok: (s) => s.result?.code === 2 },
    { text: '마왕이 한 번도 상하지 않게', ok: (s) => getUnit(s, 'maou').hp === getUnit(s, 'maou').maxHp },
  ],
  check: (s, when, c) =>
    convoy(s, c, when, MB7_FOLK, 4, 8, true, {
      title: '국경 문이 닫혔다',
      one: '문 안으로 들어선 이들이 서로의 얼굴을 보았다. 넘지 못한 이름들은, 용병의 짐수레에 실려 남쪽으로 갔다.',
      two: '여섯이 모두 문턱을 넘었다. 늙은 오크가 고개를 숙이려 하자, 왕이 먼저 손을 내저었다.',
      lost: '피란민 셋을 잃었다',
      late: '8턴 안에 넷을 국경 문으로 들이지 못했다. 처음부터 다시 해 보자.',
    }),
};

/** 마지막 밤의 마왕(MB8): 소환진은 비었다 — 마법만. 셈 3이면 「장막을 거둔다」 */
const MB8_HEROES = ['e1', 'e2', 'e3', 'e4'];
const elite = (id: string, pos: Pos, token: string, shape: Shape = 'melee'): UnitSpec =>
  foe({ id, name: '정예 용사', token, color: '#c8b890', pos, hp: 6, move: 2, skills: [], maxMorale: 5, armored: true, ai: { shape, dmg: 2, targets: ['maou'] } });

/**
 * MB8 「마지막 밤」(mo19, 보스 쪽에서 하는 보스전): 성문 안 마당. 마왕 혼자, 마법만(검은 파도 포함). 세 나라의 정예 용사 넷이 몰려오고, 장막이 그 칼을 튕긴다.
 * 대열 끝의 소년병(셈 3단계 밖)은 뒤에서 밀려 다가온다 — 그 칼에 다치면 상처가 아물지 않는다(결과 1, 원작).
 * 셈이 3이면 소년병이 보인다: 마법으로 짓누르면 결과 2 · 「장막을 거둔다」면 결과 3. 8턴을 넘기면 용사들의 칼이 닿는다(결과 1).
 */
const MB8: MapDef = {
  id: 'MB8',
  name: '마지막 밤',
  kind: 'breakthrough',
  place: '마왕 6막 · 모르한 성문 안 마당',
  backdrop: 'bg.morhan_gate',
  bgm: 'dominion',
  objective: '정예 용사 넷을 마법과 장막으로 막는다. 대열 끝의 소년병은 셈 밖이면 보이지 않는다. 그 아이를 「본다」면 — 짓누를 수도, 장막을 거둘 수도 있다',
  rows: [
    '##########', //
    '#::::::::#',
    '#,,,,,,,,#',
    '#,,,,,,,,#',
    '#,,R,,R,,#',
    '#,,,,,,,,#',
    '#,,,,,,,,#',
    '#,,,,,,,,#',
    '#,,,,,,,,#',
  ],
  units: (extra) => [
    { ...maouKing({ x: 5, y: 1 }, extra, 6), skills: [...kitOf(extra, 6).skills.filter((k) => !k.startsWith('sm_')), 'unveil'] },
    elite('e1', { x: 2, y: 6 }, 'hero_captain'),
    elite('e2', { x: 4, y: 7 }, 'knight', 'lunge'),
    elite('e3', { x: 6, y: 7 }, 'knight'),
    elite('e4', { x: 8, y: 6 }, 'hero_captain', 'lunge'),
    foe({ id: 'boy', name: '대열 끝의 소년병', token: 'boy_soldier', color: '#9a9aa6', pos: { x: 5, y: 8 }, hp: 2, move: 1, skills: [], maxMorale: 2, weak: 3, scarring: true, ai: { shape: 'melee', dmg: 1, targets: ['maou'], only: true } }),
  ],
  ...maouCommon(6),
  flags: () => ({ unveilable: 1 }),
  maxRounds: 8,
  results: { 1: '셈 밖의 칼', 2: '그 아이를 짓눌렀다', 3: '장막을 거두었다' },
  hints: [
    { text: '소환진은 비었다. 장막 · 짓누르기 · 어둠의 창 · 검은 파도로 정예 용사를 막는다. 대열 끝의 아이는 — 셈 목록이 「어린 손」까지 닿지 않았다면 — 보이지 않는다.', done: (s) => s.round >= 2 },
    { text: '그 아이에게 보랏빛 테가 둘렸다면, 왕은 그 아이를 「본다」. 짓누를 수도 있고 — 4칸 안까지 다가오면 — 「장막을 거둔다」를 쓸 수도 있다.', done: () => false },
  ],
  progress: (s) => {
    const k = getUnit(s, 'maou');
    const boy = getUnit(s, 'boy');
    const seen = s.maou && s.maou.sem >= 3 ? '보인다' : '셈 밖';
    return `마왕 체력 ${k.hp} · 마력 ${s.maou?.mana ?? 0} · 소년병(${seen}) → ${onBoard(boy) ? dist(boy.pos, k.pos) : '-'}칸 · ${turnsLeft(s, 8)}`;
  },
  challenges: [
    { text: '그 아이를 「본다」', ok: (s) => (s.result?.code ?? 0) >= 2 },
    { text: '정예 용사 둘 이상을 물린다', ok: (s) => MB8_HEROES.filter((id) => getUnit(s, id).gone).length >= 2 },
  ],
  check: (s, when) => {
    if (s.flags?.unveil) return { win: true, code: 3, title: '장막을 거두었다', text: '왕은 칼도 마법도 없이, 떨고 있는 아이 앞에 섰다. 창 한 자루를 겨우 쥔 손이었다.' };
    const boy = getUnit(s, 'boy');
    // 그 아이를 「본」 왕만 짓누를 수 있다(셈 밖이면 밀려 넘어져도 다시 일어나 걷는다)
    const seen = (s.maou?.sem ?? 0) >= 3;
    if (seen && (boy.down || boy.gone === 'retreat' || boy.gone === 'ko')) return { win: true, code: 2, title: '아이가 쓰러졌다', text: '짓누르는 손이 내려갔다. 값싼 칼이 돌바닥에 굴렀다. 장막이 다시 두꺼워졌다.' };
    const king = getUnit(s, 'maou');
    if ((s.maou?.scar ?? 0) > 0 || king.gone) return { win: true, code: 1, title: '셈하지 않은 쪽에서', text: '값싼 칼끝 하나가 갑주의 틈으로 들어왔다. 상처가 아물지 않았다. 검게 엉겼다.' };
    if (when === 'roundEnd' && s.round >= 8) return { win: true, code: 1, title: '칼들이 닿았다', text: '마지막 어둠이 꺼지고, 여러 자루의 칼이 닿았다.' };
    return null;
  },
};

export const BATTLES: Record<string, MapDef> = {
  T01,
  B01,
  B02,
  T02,
  B03,
  B04,
  B05,
  T03,
  H01,
  H02,
  H03,
  H04,
  B06,
  B07,
  B08,
  S01,
  K01,
  B09,
  B10,
  B11,
  B12,
  B13,
  B13w,
  G01,
  H05,
  H06,
  H07,
  H08,
  H09,
  B14,
  B15,
  B16,
  B17,
  B18,
  SM1,
  DW1,
  EI1,
  H10,
  H11,
  B19,
  B20,
  H12,
  H13,
  MB1,
  MB2,
  MB3,
  MB4,
  MB5,
  MB6,
  B21,
  B22,
  B23,
  B24,
  BD1,
  TE1,
  H14,
  H15,
  MB7,
  MB8,
};

export function isBattleId(id: string): boolean {
  return id in BATTLES;
}
