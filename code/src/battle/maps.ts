import { enemies, getUnit, markAt, propAt } from './board';
import type { MapDef, UnitSpec } from './battle';
import type { BattleState, Pos, SkillId, Unit } from './types';
import { hasSkill, heroBattle } from '../game/hero';

/**
 * 시험판 전투판(설계서 11.5). 칸 글자는 battle.ts 의 LEGEND:
 *  . 흙 · , 풀 · : 돌바닥 · # 벽 · ~ 물 · o 구덩이 · T 할당 자리 · E 탈출 칸 · r 지붕 아래 · n 천막 곁
 *  L 통나무 · C 손수레 · P 나무판 · W 바퀴 · F 장작 · B 통 · R 바위 · D 잔해 · H 덤불 · N 무너진 천막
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
  results: { 1: '소엔을 빼냄', 2: '원작의 길(세 용사를 묶음)' },
  events: { kinds: ['collapse'], chance: 0.35 },
  items: { chance: 0.4, pool: ['shovel', 'crowbar', 'rope'] },
  progress: (s) => {
    const down = enemies(s).filter((e) => e.down).length;
    return `넘어진 용사 ${down} / ${enemies(s).length}`;
  },
  challenges: [
    { text: '4턴 안에', ok: (s) => s.round <= 4 },
    { text: '원작의 길(세 용사를 한꺼번에 넘어뜨림)', ok: (s) => s.result?.code === 2 },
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
          text: '세 명이 한꺼번에 쓰러진 그 짧은 틈에, 소엔의 뿌리가 솟아 팔다리를 휘감았다. (원작의 길)',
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
  const h = heroBattle(extra.lv ?? 1, extra.sk ?? 0);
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
 * 차일과 소엔은 칠 수 없다. 차일은 수레 · 바퀴 · 밧줄로, 소엔은 두 턴마다 반쯤 끊긴 뿌리를 다시 키운다. 5턴 안에 셋을 풀면 이긴다. 증표는 나오지 않는다.
 */
const H04: MapDef = {
  id: 'H04',
  name: '장갑 낀 꼬마',
  kind: 'puzzle',
  place: '용사 4장 · 무너진 골목',
  backdrop: 'bg.village_ditch',
  bgm: 'tension',
  objective: '뿌리에 묶인 레온 · 프리츠 · 오토를 6턴 안에 모두 풀어 준다(곁에서 「뿌리 끊기」 세 번). 장갑 낀 꼬마와 정령은 칠 수 없다',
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
  maxRounds: 6,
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
    return `풀려난 동료 ${tied.filter((u) => !u.tied).length} / ${tied.length} · 남은 뿌리 ${tied.reduce((n, u) => n + (u.tied ?? 0), 0)} · 남은 턴 ${Math.max(0, 6 - s.round + 1)}`;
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
    if (when === 'roundEnd' && s.round >= 6) return { win: false, code: 0, title: '광장의 종이 다시 울린다', text: '6턴 안에 셋을 풀지 못했다. 처음부터 다시 해 보자.' };
    return null;
  },
};

export const BATTLES: Record<string, MapDef> = { T01, B01, B02, T02, B03, B04, B05, T03, H01, H02, H03, H04 };

export function isBattleId(id: string): boolean {
  return id in BATTLES;
}
