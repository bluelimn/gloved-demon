/**
 * 통치 결재(마왕 루트, 막별/마왕1-4막.md 7절): 장 사이에 옥좌 앞에서 청원 셋을 결재한다.
 * 게임은 고른 것의 비트 합만 대본 변수로 돌려준다(막간과 같은 틀). 뜻(손 · 왕 · 이름)은 대본이 정한다.
 * 나라의 저울(군대 · 민심 · 첩보 · 창고)은 지난 결재가 쌓인 것이고, 소환 지휘전의 시작을 바꾼다.
 */
import { maouState } from '../battle/maou';
import type { MaouState, SkillId } from '../battle/types';

export type Gauge = 'army' | 'people' | 'intel' | 'granary';
export const GAUGES: Array<{ id: Gauge; name: string; icon: string; up: string; down: string }> = [
  { id: 'army', name: '군대', icon: 'icon.g_army', up: '소환 지휘전의 시작 마력 +2', down: '시작 마력 −1' },
  { id: 'people', name: '민심', icon: 'icon.g_people', up: '지킬 이들의 체력 +1', down: '지킬 이들의 체력 −1 · 골목이 술렁인다' },
  { id: 'intel', name: '첩보', icon: 'icon.g_intel', up: '적의 예고가 가려지지 않는다', down: '첫 턴에 적의 예고가 가려진다' },
  { id: 'granary', name: '창고', icon: 'icon.g_granary', up: '턴마다 마력 +1', down: '턴마다 마력 −1' },
];
export const GAUGE_START = 2;
export const GAUGE_MAX = 5;

/** 먼저 익힐 것(고르지 않은 쪽은 다음 막에 저절로 열린다) */
export type Research = 'lance' | 'gargoyle' | 'wardwall' | 'wyvern' | 'shadow' | 'devour';

export interface CouncilOption {
  label: string;
  desc: string;
  delta?: Partial<Record<Gauge, number>>;
  research?: Research;
  /** 셈 목록을 한 단계 넓힌다 */
  sem?: boolean;
}

export interface Petition {
  /** 청원하는 사람(초상화 portrait.<who>.base) */
  who: string;
  name: string;
  title: string;
  text: string;
  options: CouncilOption[];
}

export interface CouncilDef {
  name: string;
  place: string;
  backdrop: string;
  intro: string;
  petitions: Petition[];
}

/** 청원 k 의 선택 j 가 차지하는 비트 */
export const optionBit = (k: number, j: number): number => 1 << (k * 3 + j);

const SEM_NAMES = ['', '징집병', '짐꾼 · 길잡이 · 정찰병', '어린 손(소년병)'];
/** 셈 목록 청원의 선택지 이름(지금 단계에 따라 다음 단계를 말한다) */
export function semLabel(now: number): string {
  return now >= 3 ? '셈을 넓힌다 — 이미 모두 센다' : `셈을 넓힌다 — ${SEM_NAMES[now + 1]}`;
}

const semPetition = (text: string): Petition => ({
  who: 'mir',
  name: '미르',
  title: '셈 목록',
  text,
  options: [
    { label: '지금의 셈으로', desc: '장막은 두껍게 둔다. 약한 손은 소환수로 막는다.' },
    { label: '셈을 넓힌다', desc: '약한 손 한 단계를 센 적으로 본다(마법 · 장막이 닿는다). 장막의 버팀이 1 준다.', sem: true },
  ],
});

export const COUNCILS: Record<string, CouncilDef> = {
  C1: {
    name: '첫 결재',
    place: '모르한 · 알현실',
    backdrop: 'bg.morhan_throne',
    intro: '변경에서 올라온 청원 셋. 하나씩 결재한다.\n나라의 저울이 움직이고, 다음 싸움이 달라진다.',
    petitions: [
      {
        who: 'volk',
        name: '볼크',
        title: '변경의 할당량',
        text: '「인간과의 싸움이 길어집니다. 변경 마을의 할당량을 올려 성의 창고와 군대를 채워야 합니다.」',
        options: [
          { label: '할당량을 올려라', desc: '군대가 든든해지고, 변경은 허리를 더 굽힌다.', delta: { army: 1, people: -1 } },
          { label: '그대로 두어라', desc: '아무것도 바뀌지 않는다.' },
          { label: '변경은 내리고, 성의 창고를 연다', desc: '변경이 숨을 돌린다. 창고가 준다.', delta: { granary: -1, people: 1 } },
        ],
      },
      {
        who: 'frontier_elder',
        name: '변경 장로',
        title: '전사의 몫',
        text: '「전사는 목숨을 걸고 마을을 지킵니다. 전사에게 더 큰 몫을 내려 주십시오.」',
        options: [
          { label: '전사에게 더', desc: '전사들이 기꺼워한다. 일손들은 말이 없다.', delta: { army: 1, people: -1 } },
          { label: '일손에게도 같은 몫을', desc: '일손들이 고개를 든다. 전사들이 수군거린다.', delta: { people: 1, army: -1 } },
        ],
      },
      {
        who: 'mir',
        name: '미르',
        title: '그림자 회랑',
        text: '「그림자 회랑의 눈을 어디에 두시겠습니까.」',
        options: [
          { label: '인간의 땅으로', desc: '변경 너머의 움직임을 먼저 안다.', delta: { intel: 1 } },
          { label: '성 안의 입을 살펴라', desc: '불평하는 입을 먼저 안다. 백성은 그것을 느낀다.', delta: { intel: 1, people: -1 } },
        ],
      },
    ],
  },
  C2: {
    name: '북쪽 문',
    place: '모르한 · 알현실',
    backdrop: 'bg.morhan_throne',
    intro: '북쪽 국경에 쫓겨 온 이들이 있다. 청원 셋을 결재한다.',
    petitions: [
      {
        who: 'hargen',
        name: '하르겐',
        title: '피란민',
        text: '「남쪽에서 쫓겨 온 드워프 광부들과 오크 가족들이 북쪽 국경에 있습니다. 어찌하오리까.」',
        options: [
          { label: '성의 창고를 연다', desc: '배를 채워 준다. 창고가 준다.', delta: { granary: -1, people: 1 } },
          { label: '성 밖 천막과 일거리', desc: '머물 곳은 내주되, 품지는 않는다.' },
          { label: '돌려보내라', desc: '우리 입도 많다. 창고는 지킨다.', delta: { granary: 1, people: -1 } },
        ],
      },
      {
        who: 'elm',
        name: '엘름',
        title: '먼저 익힐 것',
        text: '「보관소의 옛 마법서를 꺼내 두었습니다. 무엇부터 다시 익히시겠습니까.」',
        options: [
          { label: '어둠의 창', desc: '센 적 하나를 꿰뚫는다(갑옷이면 더 아프게).', research: 'lance' },
          { label: '돌 가고일', desc: '쉽게 쓰러지지 않는 돌 괴물을 부른다. 길을 막는다.', research: 'gargoyle' },
        ],
      },
      semPetition('「변경의 징집병들은 칼을 들었는데도 장막이 보지 못합니다. 그들까지 세시겠습니까.」'),
    ],
  },
  C3: {
    name: '사슬의 소식',
    place: '모르한 · 알현실',
    backdrop: 'bg.morhan_throne',
    intro: '카르단이 사슬에 묶였다. 청원 셋을 결재한다.',
    petitions: [
      {
        who: 'mir',
        name: '미르',
        title: '카르소 광산',
        text: '「인간들이 끌고 가는 포로들의 끝은 카르소의 광산입니다. 그 광산을 들여다보시겠습니까.」',
        options: [
          { label: '그림자 회랑을 광산으로', desc: '광산에서 무엇을 캐는지 안다.', delta: { intel: 1 } },
          { label: '국경만 지킨다', desc: '눈 대신 창을 세운다.', delta: { army: 1 } },
        ],
      },
      {
        who: 'elm',
        name: '엘름',
        title: '먼저 익힐 것',
        text: '「다음 장을 펼쳐 두었습니다.」',
        options: [
          { label: '결계 벽', desc: '세 칸의 결계로 센 적의 길을 막는다.', research: 'wardwall' },
          { label: '와이번', desc: '날개 달린 것을 부른다. 벽과 물을 넘는다.', research: 'wyvern' },
        ],
      },
      semPetition('「포로를 끄는 짐꾼과 길잡이들은 칼을 차지 않았습니다. 그래도 그들이 열쇠를 쥐고 있습니다.」'),
    ],
  },
  C4: {
    name: '흰 깃발',
    place: '모르한 · 알현실',
    backdrop: 'bg.morhan_throne',
    intro: '세 깃발이 흰 깃발 아래 하나가 되었다. 청원 셋을 결재한다.',
    petitions: [
      {
        who: 'hargen',
        name: '하르겐',
        title: '겨울 창고',
        text: '「겨울이 옵니다. 창고를 어디에 여시겠습니까.」',
        options: [
          { label: '백성에게', desc: '마을들이 겨울을 난다.', delta: { people: 1, granary: -1 } },
          { label: '군대에', desc: '국경의 창이 겨울을 난다.', delta: { army: 1, people: -1 } },
        ],
      },
      {
        who: 'elm',
        name: '엘름',
        title: '먼저 익힐 것',
        text: '「마지막 장입니다. 이것까지 익히시면, 옛날의 폐하와 같으실 겁니다.」',
        options: [
          { label: '그림자 사슬', desc: '센 적 하나를 그림자로 묶는다.', research: 'shadow' },
          { label: '삼키는 장막', desc: '장막이 튕긴 마법을 마력으로 삼킨다.', research: 'devour' },
        ],
      },
      semPetition('「흰 깃발 아래에는 아이들도 섞여 있습니다. 머릿수를 채우려 끌려온 아이들이.」'),
    ],
  },
  // 마왕 6막(막별/마왕6막.md 3절): 피란민 · 성벽 · 마지막 셈
  C5: {
    name: '마지막 결재',
    place: '모르한 · 알현실',
    backdrop: 'bg.morhan_throne',
    intro: '남쪽에서 대회전의 소식이 올라온다. 마지막 청원 셋을 결재한다.',
    petitions: [
      {
        who: 'hargen',
        name: '하르겐',
        title: '남쪽의 피란민',
        text: '「남쪽 전선에서 쫓겨 온 이들이 성문 앞에 있습니다. 어디에 들이시겠습니까.」',
        options: [
          { label: '성 안에', desc: '성 안의 마당을 내준다. 창고가 준다.', delta: { people: 1, granary: -1 } },
          { label: '국경 마을에', desc: '북쪽 국경의 빈집들로 보낸다. 일손이 는다.', delta: { granary: 1 } },
          { label: '돌려보내라', desc: '성문은 닫아 둔다. 국경의 창이 그 몫을 먹는다.', delta: { army: 1, people: -1 } },
        ],
      },
      {
        who: 'volk',
        name: '볼크',
        title: '성벽의 사람',
        text: '「삼국의 대군이 올라올 것입니다. 성벽에 누구를 세우시겠습니까.」',
        options: [
          { label: '전사만', desc: '창을 든 이만 성벽에 오른다.', delta: { army: 1 } },
          { label: '일손까지', desc: '돌을 나르던 손에도 창을 쥐여 성벽에 세운다.', delta: { army: 2, people: -1 } },
          { label: '아무도 — 성문을 닫아만 둔다', desc: '성벽은 비워 둔다. 백성은 골목에 남는다.', delta: { people: 1, army: -1 } },
        ],
      },
      semPetition('「대군의 맨 끝에는, 창 한 자루를 겨우 쥔 아이들도 서 있다고 합니다. 그 아이들까지 세시겠습니까.」'),
    ],
  },
};

/** 청원마다 하나씩 고르는 모든 짝의 비트 합(탐색 테스트가 갈래로 쓴다) */
export function councilMasks(def: CouncilDef): number[] {
  let masks = [0];
  def.petitions.forEach((p, k) => {
    masks = masks.flatMap((m) => p.options.map((_, j) => m | optionBit(k, j)));
  });
  return masks.sort((a, b) => a - b);
}

/** 결재를 건너뛰었을 때(화면을 못 열었을 때): 청원마다 첫째 */
export const defaultCouncilMask = (def: CouncilDef): number => def.petitions.reduce((m, _, k) => m | optionBit(k, 0), 0);

/** 이 결재에서 고른 선택들 */
export function chosenOptions(def: CouncilDef, mask: number): CouncilOption[] {
  const out: CouncilOption[] = [];
  def.petitions.forEach((p, k) => p.options.forEach((o, j) => mask & optionBit(k, j) && out.push(o)));
  return out;
}

const COUNCIL_ORDER = ['C1', 'C2', 'C3', 'C4', 'C5'];

/** 나라의 저울: 지난 결재들(c1 ~ c4 비트 합)을 차례로 쌓는다 */
export function realmOf(masks: Partial<Record<string, number>>): Record<Gauge, number> {
  const g: Record<Gauge, number> = { army: GAUGE_START, people: GAUGE_START, intel: GAUGE_START, granary: GAUGE_START };
  COUNCIL_ORDER.forEach((id, i) => {
    const mask = masks[`c${i + 1}`];
    if (!mask) return;
    for (const o of chosenOptions(COUNCILS[id], mask)) {
      for (const [k, d] of Object.entries(o.delta ?? {}) as Array<[Gauge, number]>) g[k] = Math.max(0, Math.min(GAUGE_MAX, g[k] + d));
    }
  });
  return g;
}

/** 지난 결재에서 「먼저 익힌」 것 */
function researched(masks: Partial<Record<string, number>>): Set<Research> {
  const out = new Set<Research>();
  COUNCIL_ORDER.forEach((id, i) => {
    const mask = masks[`c${i + 1}`];
    if (mask) for (const o of chosenOptions(COUNCILS[id], mask)) if (o.research) out.add(o.research);
  });
  return out;
}

/** 이 막의 마왕이 쓸 수 있는 소환 · 마법(막별/마왕1-4막.md 6절): 결재로 먼저 익힌 것, 고르지 않은 것은 다음 막에 */
export function kitOf(extra: Partial<Record<string, number>>, act: number): { skills: SkillId[]; devour: boolean } {
  const got = researched(extra);
  const has = (a: Research, b: Research, opensAt: number): [boolean, boolean] => {
    if (act > opensAt) return [true, true];
    if (act < opensAt) return [false, false];
    // 이 막에 고르는 것: 고른 쪽만(결재를 건너뛴 연습판이면 첫째)
    const any = got.has(a) || got.has(b);
    return [got.has(a) || !any, got.has(b)];
  };
  const [lance, gargoyle] = has('lance', 'gargoyle', 2);
  const [wardwall, wyvern] = has('wardwall', 'wyvern', 3);
  const [shadow, devour] = has('shadow', 'devour', 4);
  const skills: SkillId[] = ['sm_guard', 'sm_hound'];
  if (gargoyle) skills.push('sm_gargoyle');
  if (wyvern) skills.push('sm_wyvern');
  skills.push('gravity', 'veil');
  if (lance) skills.push('lance');
  if (wardwall) skills.push('wardwall');
  if (shadow) skills.push('shadow');
  // 6막: 검은 파도(막별/마왕6막.md 5 · 6절, 16번 결정)
  if (act >= 6) skills.push('wave');
  return { skills, devour };
}

/** 소환 지휘전의 처음 상태: 저울이 시작 마력 · 마력, 셈 목록이 장막을 바꾼다 */
export function maouStart(extra: Partial<Record<string, number>>, act: number): MaouState {
  const g = realmOf(extra);
  const sem = Math.max(0, Math.min(3, extra.sem ?? 0));
  return maouState({
    sem,
    mana: 4 + (g.army >= 3 ? 2 : g.army <= 1 ? -1 : 0),
    income: 3 + (g.granary >= 3 ? 1 : g.granary <= 1 ? -1 : 0),
    devour: kitOf(extra, act).devour,
  });
}

/** 민심이 이만큼 이하면 골목이 술렁이고(대본 unrest) 지킬 이들이 지쳐 있다. 0이면 백성이 등을 돌린다(대본 uprising, 마왕 6막) */
export const UNREST_AT = 1;

/** 저울의 다른 효과: 첫 턴 예고 숨김(첩보 ≤ 1) · 지킬 이들 체력 +1(민심 ≥ 3) / −1(민심 ≤ 1) */
export function realmEffects(extra: Partial<Record<string, number>>): { hideIntents: number; protectHp: number; intel: boolean } {
  const g = realmOf(extra);
  return { hideIntents: g.intel <= 1 ? 1 : 0, protectHp: g.people >= 3 ? 1 : g.people <= UNREST_AT ? -1 : 0, intel: g.intel >= 3 };
}
