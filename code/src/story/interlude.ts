/**
 * 막간 「하루 쓰기」(재미 요소 10, 설계서 16.10): 며칠을 칸으로 나눠 할 일을 하나씩 고른다. 칸이 모자라 다 할 수 없다 — 무엇을 포기하나가 재미.
 * 게임은 고른 할 일의 비트 합만 대본 변수로 돌려주고, 무엇이 쌓이는지(숨은 수치 · 인연 · 장면)는 대본이 정한다.
 */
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
}

export interface InterludeDef {
  name: string;
  place: string;
  backdrop: string;
  intro: string;
  /** 칸: 날짜(1부터) × 낮 · 저녁 */
  slots: Array<{ day: number; when: InterludeWhen }>;
  activities: InterludeActivity[];
}

export const WHEN_NAMES: Record<InterludeWhen, string> = { day: '낮', night: '저녁' };

export const INTERLUDES: Record<string, InterludeDef> = {
  // 18장 「쇠와 향의 도시」(막별/3막전반.md 5절): 첫날 아침 신전은 정해진 일, 그 뒤 칸 넷
  I01: {
    name: '사흘의 준비',
    place: '자플랜 도성 · 인정식까지 사흘',
    backdrop: 'bg.zaflan_city',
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
