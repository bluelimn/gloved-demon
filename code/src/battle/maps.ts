import { enemies, getUnit, markAt, onBoard, propAt } from './board';
import type { MapDef, UnitSpec } from './battle';
import { damage, goAway, type Ctx } from './rules';
import type { BattleState, Pos, SkillId, Unit } from './types';
import { hasSkill, heroBattle } from '../game/hero';
import { josa } from '../ui/josa';

/**
 * 시험판 전투판(설계서 11.5). 칸 글자는 battle.ts 의 LEGEND:
 *  . 흙 · , 풀 · : 돌바닥 · # 벽 · ~ 물 · o 구덩이 · T 할당 자리 · E 탈출 칸 · r 지붕 아래 · n 천막 곁
 *  L 통나무 · C 손수레 · P 나무판 · W 바퀴 · F 장작 · B 통 · R 바위 · D 잔해 · H 덤불 · N 무너진 천막
 *  K 광석 짐마차 · M 군중 · A 단상(3막 전반)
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
  objective: '다섯이 모두 출구(초록 칸)로 빠져나간다. 6턴 — 한 사람이라도 붙잡히면 진다',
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
  maxRounds: 6,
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
    return `빠져나간 사람 ${out} / 5 · ${Math.max(0, 6 - s.round + 1)}턴 남음`;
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
    if (when === 'roundEnd' && s.round >= 6) return { win: false, code: 0, title: '광장이 닫혔다', text: '6턴 안에 다섯이 빠져나가지 못했다. 처음부터 다시 해 보자.' };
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
      ? '수레 둘과 여섯이 서쪽 목책 문(초록 칸)으로 빠져나간다. 걷는 포로 넷(여덟)도 함께 — 맞으면 다시 붙잡힌다. 8턴'
      : '수레 둘과 여섯이 서쪽 목책 문(초록 칸)으로 빠져나간다. 8턴 — 수레나 동료가 쓰러지면 진다',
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
    maxRounds: 8,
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
      return `빠져나간 수레 ${carts} / 2${walkers} · ${Math.max(0, 8 - s.round + 1)}턴 남음`;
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
      if (when === 'roundEnd' && s.round >= 8) return { win: false, code: 0, title: '문이 닫혔다', text: '8턴 안에 문을 빠져나가지 못했다. 처음부터 다시 해 보자.' };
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
};

export function isBattleId(id: string): boolean {
  return id in BATTLES;
}
