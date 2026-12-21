/**
 * 막간 「하루 쓰기」(재미 요소 10, 설계서 16.10): 며칠을 칸으로 나눠 할 일을 하나씩 고른다. 칸이 모자라 다 할 수 없다 — 무엇을 포기하나가 재미.
 * 게임은 고른 할 일의 비트 합만 대본 변수로 돌려주고, 무엇이 쌓이는지(숨은 수치 · 인연 · 장면)는 대본이 정한다.
 */
import type { BgmKey } from '../audio/music';

export type InterludeWhen = 'day' | 'night';

export interface InterludeActivity {
  id: string;
  /** 대본 변수에 들어가는 비트 */
  bit: number;
  when: InterludeWhen;
  name: string;
  desc: string;
  /** 쌓이는 것(카드에 작게) */
  gain: string;
  /** 함께하는 사람의 말 그림(token.<id>). 혼자면 없음 */
  with?: string;
  /** 아이콘(화면 그림 U16). 그림이 없으면 글자만 */
  icon: string;
  /** 대본이 넘긴 값(@interlude ID 변수 이름=변수)이 이것이면 보이지 않는다 — 곁에 없는 동료 */
  hideIf?: { arg: string; is: number };
}

export interface InterludeDef {
  name: string;
  place: string;
  backdrop: string;
  intro: string;
  /** 칸: 날짜(1부터) × 낮 · 저녁 */
  slots: Array<{ day: number; when: InterludeWhen }>;
  activities: InterludeActivity[];
  /** 날짜 · 때의 이름을 바꾼다(밤새 하는 막간처럼 「첫날 · 낮」이 맞지 않을 때) */
  dayNames?: string[];
  whenNames?: Partial<Record<InterludeWhen, string>>;
  /** 이 막간의 배경음악(없으면 마을) */
  bgm?: BgmKey;
}

export const WHEN_NAMES: Record<InterludeWhen, string> = { day: '낮', night: '저녁' };

/** 대본이 넘긴 값으로 보이지 않게 한 할 일을 뺀다 */
export function visibleActivities(def: InterludeDef, extra: Record<string, number> = {}): InterludeActivity[] {
  return def.activities.filter((a) => !a.hideIf || extra[a.hideIf.arg] !== a.hideIf.is);
}

export const INTERLUDES: Record<string, InterludeDef> = {
  // 18장 「쇠와 향의 도시」(막별/3막전반.md 5절): 첫날 아침 신전은 정해진 일, 그 뒤 칸 넷
  I01: {
    name: '사흘의 준비',
    place: '자플랜 도성 · 인정식까지 사흘',
    backdrop: 'bg.zaflan_city',
    bgm: 'jig',
    intro: '인정식은 사흘 뒤. 그동안 최대한 많이 알아내야 한다.\n낮에 할 일 넷 중 둘, 저녁에 할 일 셋 중 둘만 할 수 있다. 무엇을 할지 칸에 놓아 보자.',
    slots: [
      { day: 1, when: 'day' },
      { day: 1, when: 'night' },
      { day: 2, when: 'day' },
      { day: 2, when: 'night' },
    ],
    activities: [
      { id: 'forge', bit: 1, when: 'day', name: '대장간 거리', desc: '드위크와 대장간을 돈다. 일꾼들 사이에 떠도는 말.', gain: '드위크 · 소문', with: 'dwik', icon: 'icon.act_forge' },
      { id: 'market', bit: 2, when: 'day', name: '시장', desc: '에이리스와 상인들에게서 세 나라 이야기를 듣는다.', gain: '에이리스 · 소문', with: 'eiris', icon: 'icon.act_market' },
      { id: 'alley', bit: 4, when: 'day', name: '골목', desc: '샘과 골목 구석구석을 돈다. 아이들이 뭔가를 하며 논다.', gain: '샘', with: 'sam', icon: 'icon.act_alley' },
      { id: 'help', bit: 8, when: 'day', name: '대장간 견습 돕기', desc: '망토를 쓰고, 무거운 쇠를 못 드는 견습 아이를 돕는다.', gain: '손 · 이름', icon: 'icon.act_help' },
      { id: 'clues', bit: 16, when: 'night', name: '여관에서 단서 짚기', desc: '소엔과 남아 신전의 문양과 장갑을 다시 들여다본다.', gain: '소엔', with: 'soen', icon: 'icon.act_clues' },
      { id: 'drill', bit: 32, when: 'night', name: '뒤뜰에서 장갑 연습', desc: '여관 뒤뜰의 장작과 통을 들고 굴려 본다.', gain: '다음 큰 싸움에서 한 걸음 더', icon: 'icon.act_drill' },
      { id: 'listen', bit: 64, when: 'night', name: '술집에서 엿듣기', desc: '망토를 깊이 쓰고 용사들의 술자리 곁에 앉는다.', gain: '왕 · 소문', icon: 'icon.act_listen' },
    ],
  },
  // 36장 「빛으로 지은 도시」(막별/3막후반.md 5절): 아서와 샘이 위로 올라간 하루, 남은 이들의 저수칸
  I02: {
    name: '저수칸의 하루',
    place: '벨류엔 · 물이 빠진 지하 저수칸',
    backdrop: 'bg.cistern',
    intro: '아서와 샘이 두건을 쓰고 위로 올라간다. 남은 이들은 하루를 저수칸에서 보낸다.\n낮에 할 일 넷 중 하나, 저녁에 할 일 셋 중 하나만 할 수 있다.',
    slots: [
      { day: 1, when: 'day' },
      { day: 1, when: 'night' },
    ],
    activities: [
      { id: 'upstairs', bit: 1, when: 'day', name: '위로 따라 올라간다', desc: '두건을 깊이 쓰고 아서와 샘을 따라 흰 탑 아래 상인 거리로.', gain: '왕 · 레브넨 상회', with: 'arthur', icon: 'icon.il_hood' },
      { id: 'canals', bit: 2, when: 'day', name: '물길을 익힌다', desc: '소엔과 저수칸에서 갈라지는 물길을 하나씩 짚어 본다.', gain: '소엔 · 다음 싸움에서 소엔이 한 걸음 더', with: 'soen', icon: 'icon.il_canal' },
      { id: 'axe', bit: 4, when: 'day', name: '도끼 손질을 듣는다', desc: '드위크가 「대장간의 분노」를 숫돌에 간다. 그 이름의 내력.', gain: '드위크', with: 'dwik', icon: 'icon.il_whetstone' },
      { id: 'scrap', bit: 8, when: 'day', name: '바닥의 쇠붙이', desc: '바닥에 녹슨 쇠막대가 굴러다닌다. 장갑으로 쓸 만하게 펴 본다.', gain: '손 · 다음 싸움에 쇠지레', icon: 'icon.il_crowbar' },
      { id: 'stars', bit: 16, when: 'night', name: '지붕 틈의 별', desc: '에이리스와 천장 틈으로 보이는 별 몇 개를 센다.', gain: '에이리스', with: 'eiris', icon: 'icon.il_stars' },
      { id: 'ring', bit: 32, when: 'night', name: '반지 이야기', desc: '샘이 손가락의 반지를 만지작거린다. 주인집 아들의 이야기.', gain: '샘', with: 'sam', icon: 'icon.il_ring' },
      { id: 'bounty', bit: 64, when: 'night', name: '현상금 이야기', desc: '아서에게, 목에 걸린 값에 대해 묻는다.', gain: '아서', with: 'arthur', icon: 'icon.il_poster' },
    ],
  },
  // 88장 「양날의 진군」(막별/6막.md 6절): 대회전 전날 밤. 손을 쓰는 일 셋 중 둘(B23 · B24 에 남는다), 곁에 앉을 사람 다섯 중 둘
  I03: {
    name: '밤새 심어 둔 것',
    place: '대회전의 벌판 · 전날 밤',
    backdrop: 'bg.battle_plain',
    intro: '내일이면 서릿김의 강이 밀려온다. 오늘 밤 할 수 있는 일은 많지 않다.\n손을 쓰는 일 셋 중 둘, 곁에 앉을 사람 중 둘만 고를 수 있다.',
    slots: [
      { day: 1, when: 'day' },
      { day: 1, when: 'night' },
      { day: 2, when: 'day' },
      { day: 2, when: 'night' },
    ],
    dayNames: ['', '한밤', '새벽 전'],
    whenNames: { day: '손을 쓰는 일', night: '곁에 앉을 사람' },
    activities: [
      { id: 'sluice', bit: 1, when: 'day', name: '낡은 수문 손보기', desc: '녹슨 수문을 바로잡아 둔다. 내일 물길이 먼저 찬다.', gain: '물길', icon: 'icon.il_sluice' },
      { id: 'mound', bit: 2, when: 'day', name: '흙더미 밑동 파기', desc: '흙더미 밑동을 파 둔다. 내일 흙더미가 하나 더.', gain: '흙더미', icon: 'icon.il_mound' },
      { id: 'axle', bit: 4, when: 'day', name: '짐 더미 굄목 빼기', desc: '짐 더미의 굄목을 빼 둔다. 마지막 날 길이 트인다.', gain: '길목', icon: 'icon.il_axle' },
      { id: 'soen', bit: 8, when: 'night', name: '소엔 곁에', desc: '물길 곁에 앉은 소엔 옆에 앉는다.', gain: '소엔', with: 'soen', icon: 'icon.il_soen' },
      { id: 'dwik', bit: 16, when: 'night', name: '드위크와 숫돌', desc: '「대장간의 분노」를 같이 간다.', gain: '드위크', with: 'dwik', icon: 'icon.il_whetstone', hideIf: { arg: 'gone', is: 1 } },
      { id: 'eiris', bit: 32, when: 'night', name: '에이리스와 흙더미 위', desc: '내일 설 자리를 함께 본다.', gain: '에이리스', with: 'eiris', icon: 'icon.il_stars', hideIf: { arg: 'gone', is: 2 } },
      { id: 'sam', bit: 64, when: 'night', name: '샘과 국 한 그릇', desc: '샘이 끓인 국을 나눠 먹는다.', gain: '샘', with: 'sam', icon: 'icon.il_ring', hideIf: { arg: 'gone', is: 3 } },
      { id: 'arthur', bit: 128, when: 'night', name: '아서와 지도', desc: '실잡이의 보루가 있을 자리를 함께 짚는다.', gain: '아서', with: 'arthur', icon: 'icon.il_map', hideIf: { arg: 'arthur', is: 0 } },
    ],
  },
};

/** 할 일이 이 칸에 들어갈 수 있나 */
export function fits(a: InterludeActivity, slot: { when: InterludeWhen }): boolean {
  return a.when === slot.when;
}

/** 고른 할 일(칸 순서)의 비트 합 */
export function maskOf(def: InterludeDef, picks: Array<string | null>): number {
  return picks.reduce((m, id) => m | (def.activities.find((a) => a.id === id)?.bit ?? 0), 0);
}

/** 칸을 모두 채우는 모든 고르기의 비트 합(같은 할 일은 한 번만). 탐색 테스트가 갈래로 쓴다 */
export function allMasks(def: InterludeDef): number[] {
  const out = new Set<number>();
  const walk = (i: number, used: number) => {
    if (i === def.slots.length) {
      out.add(used);
      return;
    }
    for (const a of def.activities) if (fits(a, def.slots[i]) && !(used & a.bit)) walk(i + 1, used | a.bit);
  };
  walk(0, 0);
  return [...out].sort((a, b) => a - b);
}

/** 화면을 건너뛸 때(그럴 일은 거의 없다): 칸마다 앞에서부터 */
export function defaultMask(def: InterludeDef): number {
  return allMasks(def)[0] ?? 0;
}
