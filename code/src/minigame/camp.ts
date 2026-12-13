/**
 * MG04 「야영지 고르기」(2막 문서 5절, 원작 17장의 야영지 다툼): 사흘 길의 첫 밤, 불 피울 자리를 고른다.
 * 자리마다 네 가지를 본다 — 물길(소엔) · 땅(드위크) · 바람(에이리스) · 먹을 것(샘).
 * 차일의 눈에는 ○ · × 가 분명히 보이는 것도 있고, 「?」로 알 수 없는 것도 있다(겉보기는 틀리지 않는다, 모를 뿐).
 * 두 사람에게만 물을 수 있다. 물은 사람의 몫은 「?」가 참값으로 바뀐다. 누구에게 묻느냐가 곧 추리다.
 * 결과: 넷 다 좋은 자리 = 2, 셋 = 1, 그 밖 = 0. 물어본 사람 중 그 자리가 자기 몫에서 좋았던 사람 = 「말을 따랐다」(heeded, 비트 합).
 */

export type Aspect = 'water' | 'ground' | 'wind' | 'food';
export const ASPECTS: readonly Aspect[] = ['water', 'ground', 'wind', 'food'];

export interface Advisor {
  id: 'soen' | 'dwik' | 'eiris' | 'sam';
  name: string;
  /** heeded 비트 */
  bit: number;
  /** 몫의 이름(배지에 쓰는 짧은 글자) */
  label: string;
  short: string;
  color: string;
  /** 물었을 때 첫마디 */
  ask: string;
  /** 고른 자리가 자기 몫에서 좋을 때 · 나쁠 때 · 묻지 않았는데 나쁠 때 */
  pleased: string;
  grumble: string;
  unasked: string;
  good: string;
  bad: string;
}

export const ADVISORS: Record<Aspect, Advisor> = {
  water: {
    id: 'soen',
    name: '소엔',
    bit: 1,
    label: '물길',
    short: '물',
    color: '#8ec8ea',
    ask: '물은 낮은 데를 찾아가요. 밤비가 오면 어디로 흐를지 봐야죠.',
    pleased: '물이 비켜 가는 자리네요. 오늘 밤은 발이 젖지 않겠어요.',
    grumble: '…물어봐 놓고요? 새벽에 발이 젖어도 저는 모르는 일이에요.',
    unasked: '새벽에 물이 스며 들었다. 소엔이 말없이 담요를 짰다.',
    good: '물이 비켜 간다',
    bad: '밤비가 고인다',
  },
  ground: {
    id: 'dwik',
    name: '드위크',
    bit: 2,
    label: '땅',
    short: '땅',
    color: '#c9a27a',
    ask: '땅은 내가 보지. 두드려 보면 안다.',
    pleased: '흠. 바닥이 단단하군. 이 정도면 잘 만하다.',
    grumble: '물어 놓고 딴 데를 고르나. …바닥이 울린다, 밤새.',
    unasked: '밤새 바닥이 꺼졌다 솟았다 했다. 드위크가 투덜대며 돌을 괴었다.',
    good: '바닥이 단단하다',
    bad: '흙이 무르다',
  },
  wind: {
    id: 'eiris',
    name: '에이리스',
    bit: 4,
    label: '바람',
    short: '바람',
    color: '#c9d8a8',
    ask: '바람은 나무 사이를 돌아 나와요. 잎이 어느 쪽으로 눕는지 보면 알죠.',
    pleased: '바람이 비껴가는 자리예요. 불도 곧게 타겠네요.',
    grumble: '들으셨잖아요. …불씨 날리는 건 제가 지킬게요, 밤새.',
    unasked: '밤바람이 불씨를 날렸다. 에이리스가 몇 번이나 일어나 불을 덮었다.',
    good: '바람이 막힌다',
    bad: '바람길이다',
  },
  food: {
    id: 'sam',
    name: '샘',
    bit: 8,
    label: '먹을 것',
    short: '밥',
    color: '#d8b27a',
    ask: '먹을 거라면 저죠! 덤불이랑 나무 밑을 보면 돼요.',
    pleased: '여기 좋아요! 내일 아침은 제가 차릴게요.',
    grumble: '어, 물어보시고는… 아니에요, 육포 남은 거 나눠 먹어요.',
    unasked: '저녁은 남은 육포 몇 조각. 샘의 배에서 밤새 소리가 났다.',
    good: '먹을 게 가깝다',
    bad: '먹을 게 없다',
  },
};

/** 차일의 눈: 분명히 좋음 · 분명히 나쁨 · 모름(?) */
export type Seen = 'good' | 'bad' | '?';

export interface CampSpot {
  name: string;
  /** 지도 위 자리(0~1) */
  x: number;
  y: number;
  seen: Record<Aspect, Seen>;
  /** 「?」 칸의 참값과 까닭(분명한 칸은 seen 이 곧 참값) */
  hidden: Partial<Record<Aspect, [boolean, string]>>;
  /** 차일이 이 자리를 보며 하는 말 */
  look: string;
}

export type DecoKind = 'stream' | 'pool' | 'tree' | 'rock' | 'bush' | 'hill' | 'ruin' | 'stone';

export interface CampLayout {
  name: string;
  /** 지도 꾸밈(0~1 좌표). stream = 물줄기 꺾은선, 나머지 = 점 하나 */
  deco: Array<{ k: DecoKind; pts: Array<[number, number]>; r?: number }>;
  spots: CampSpot[];
}

const S = (water: Seen, ground: Seen, wind: Seen, food: Seen): Record<Aspect, Seen> => ({ water, ground, wind, food });

export const CAMP_LAYOUTS: CampLayout[] = [
  {
    name: '개울 굽이',
    deco: [
      { k: 'stream', pts: [[0.62, 0], [0.66, 0.3], [0.78, 0.5], [0.74, 0.78], [0.9, 1]] },
      { k: 'pool', pts: [[0.4, 0.9]], r: 0.06 },
      { k: 'rock', pts: [[0.2, 0.22]], r: 0.07 },
      { k: 'tree', pts: [[0.5, 0.12], [0.58, 0.18], [0.47, 0.24]], r: 0.05 },
      { k: 'hill', pts: [[0.86, 0.2]], r: 0.08 },
      { k: 'bush', pts: [[0.06, 0.62], [0.16, 0.56], [0.3, 0.68]], r: 0.03 },
      { k: 'bush', pts: [[0.32, 0.78], [0.48, 0.66]], r: 0.025 },
    ],
    spots: [
      {
        name: '너럭바위 위',
        x: 0.22,
        y: 0.32,
        seen: S('good', '?', 'good', 'good'),
        hidden: { ground: [false, '바위 밑이 비었다. 누우면 밤새 울린다'] },
        look: '넓적한 바위. 높아서 물은 안 차겠고, 덤불도 가깝다. 바위가 단단한지는… 모르겠다.',
      },
      {
        name: '오래된 참나무 아래',
        x: 0.53,
        y: 0.3,
        seen: S('good', 'good', '?', '?'),
        hidden: { wind: [true, '가지가 바람을 갈라 준다'], food: [true, '도토리와 버섯이 지천이다'] },
        look: '뿌리가 땅을 꽉 잡고 있다. 바람이 어떨지, 먹을 게 있을지는 잘 모르겠다.',
      },
      {
        name: '개울가 자갈밭',
        x: 0.7,
        y: 0.64,
        seen: S('?', 'good', 'good', 'good'),
        hidden: { water: [false, '윗물이 불면 여기까지 찬다'] },
        look: '자갈이 고르고, 둑이 바람을 막는다. 물고기도 보인다. 물이 여기까지 올라올까?',
      },
      {
        name: '둔덕 너머 풀밭',
        x: 0.42,
        y: 0.76,
        seen: S('bad', 'good', 'good', 'good'),
        hidden: {},
        look: '푹신한 풀밭. 둔덕이 바람을 막고 덤불도 있다. 다만 바로 옆 웅덩이가 마음에 걸린다.',
      },
      {
        name: '언덕 꼭대기',
        x: 0.88,
        y: 0.3,
        seen: S('good', 'good', 'bad', '?'),
        hidden: { food: [false, '풀 말고는 아무것도 없다'] },
        look: '멀리까지 보인다. 그만큼 바람도 맨몸으로 분다.',
      },
      {
        name: '덤불 옆 오목한 땅',
        x: 0.12,
        y: 0.74,
        seen: S('?', 'bad', 'good', 'good'),
        hidden: { water: [true, '오목해도 물길은 비켜 간다'] },
        look: '덤불이 감싸 아늑하다. 그런데 바닥이 질척하다.',
      },
    ],
  },
  {
    name: '갈림길 둔덕',
    deco: [
      { k: 'stream', pts: [[0, 0.62], [0.2, 0.6], [0.36, 0.5], [0.4, 0.3], [0.36, 0]] },
      { k: 'tree', pts: [[0.1, 0.14], [0.2, 0.12], [0.28, 0.2], [0.06, 0.28]], r: 0.045 },
      { k: 'rock', pts: [[0.66, 0.28]], r: 0.08 },
      { k: 'stone', pts: [[0.55, 0.84]], r: 0.03 },
      { k: 'bush', pts: [[0.88, 0.52], [0.92, 0.64], [0.78, 0.68]], r: 0.03 },
      { k: 'tree', pts: [[0.8, 0.12]], r: 0.04 },
      { k: 'hill', pts: [[0.88, 0.88]], r: 0.08 },
    ],
    spots: [
      {
        name: '마른 개울 바닥',
        x: 0.3,
        y: 0.56,
        seen: S('?', 'good', 'good', '?'),
        hidden: { water: [false, '마른 개울은 밤비 한 번이면 다시 개울이다'], food: [true, '돌 밑에 가재가 숨어 있다'] },
        look: '평평한 모래. 둑이 양쪽 바람을 막는다. 개울이 말라 있는 게… 언제부터일까.',
      },
      {
        name: '바위 그늘',
        x: 0.62,
        y: 0.4,
        seen: S('good', '?', 'good', 'bad'),
        hidden: { ground: [true, '통바위다. 두드리면 맑게 운다'] },
        look: '큰 바위가 바람을 막는다. 둘레에 풀 한 포기 없다.',
      },
      {
        name: '자작나무 숲 가장자리',
        x: 0.18,
        y: 0.3,
        seen: S('good', '?', '?', 'good'),
        hidden: { ground: [true, '뿌리가 얽혀 단단하다'], wind: [true, '숲이 바람을 걸러 준다'] },
        look: '숲 가장자리라 물은 멀고, 버섯이 보인다. 땅과 바람은… 모르겠다.',
      },
      {
        name: '갈림길 표지석 옆',
        x: 0.48,
        y: 0.76,
        seen: S('good', 'good', '?', 'good'),
        hidden: { wind: [false, '두 길이 바람을 모아 이리로 보낸다'] },
        look: '다져진 길바닥. 길손이 버린 사과도 몇 알. 바람은 어떨까.',
      },
      {
        name: '산딸기 덤불 곁',
        x: 0.82,
        y: 0.6,
        seen: S('good', '?', 'bad', 'good'),
        hidden: { ground: [false, '두더지 굴투성이다'] },
        look: '산딸기가 잔뜩. 그런데 탁 트여 바람이 세다.',
      },
      {
        name: '쓰러진 나무 뒤',
        x: 0.78,
        y: 0.22,
        seen: S('?', 'good', 'good', '?'),
        hidden: { water: [true, '나무가 물길을 돌려 놓았다'], food: [false, '벌레 먹은 나무뿐이다'] },
        look: '쓰러진 둥치가 벽처럼 바람을 막는다. 그 밖은 잘 모르겠다.',
      },
    ],
  },
  {
    name: '물레방아 터',
    deco: [
      { k: 'stream', pts: [[0.3, 0], [0.42, 0.14], [0.62, 0.16], [0.7, 0.5], [0.92, 0.66], [1, 0.7]] },
      { k: 'ruin', pts: [[0.25, 0.24]], r: 0.07 },
      { k: 'ruin', pts: [[0.54, 0.12]], r: 0.05 },
      { k: 'tree', pts: [[0.8, 0.34]], r: 0.04 },
      { k: 'rock', pts: [[0.12, 0.8], [0.18, 0.86]], r: 0.04 },
      { k: 'pool', pts: [[0.48, 0.58]], r: 0.04 },
      { k: 'hill', pts: [[0.52, 0.32]], r: 0.1 },
    ],
    spots: [
      {
        name: '허물어진 방앗간 벽 밑',
        x: 0.24,
        y: 0.38,
        seen: S('?', '?', 'good', 'good'),
        hidden: { water: [true, '벽이 물길을 막아 준다'], ground: [false, '벽돌 무더기라 바닥이 기울었다'] },
        look: '남은 벽이 바람을 막고, 옛 텃밭에 무가 남아 있다. 바닥과 물은… 모르겠다.',
      },
      {
        name: '물레방아 둑 위',
        x: 0.5,
        y: 0.24,
        seen: S('good', 'good', 'bad', '?'),
        hidden: { food: [true, '둑에 물고기가 걸린다'] },
        look: '다진 둑이라 높고 단단하다. 그만큼 바람을 다 맞는다.',
      },
      {
        name: '사과나무 그루터기 곁',
        x: 0.76,
        y: 0.42,
        seen: S('good', '?', 'good', '?'),
        hidden: { ground: [true, '그루터기 뿌리가 땅을 잡았다'], food: [true, '곁가지에 사과가 남았다'] },
        look: '둔덕 뒤라 바람이 덜하고 물길과도 멀다. 나머지는 모르겠다.',
      },
      {
        name: '둑 아래 풀밭',
        x: 0.42,
        y: 0.66,
        seen: S('?', 'good', 'good', 'good'),
        hidden: { water: [false, '둑이 새어 밤새 땅이 젖는다'] },
        look: '바닥이 단단하고 둑이 바람을 막는다. 냉이도 보인다. 물은 괜찮을까?',
      },
      {
        name: '수로 옆 평지',
        x: 0.84,
        y: 0.78,
        seen: S('bad', 'good', 'good', 'good'),
        hidden: {},
        look: '평평하고 아늑하다. 다만 수로 물이 바로 옆에서 넘실댄다.',
      },
      {
        name: '돌무지 곁',
        x: 0.18,
        y: 0.7,
        seen: S('good', 'good', '?', 'bad'),
        hidden: { wind: [false, '돌 틈으로 바람이 새어 든다'] },
        look: '돌무지가 높고 단단하다. 먹을 건 하나도 없다.',
      },
    ],
  },
];

/** 그 자리 그 몫의 참값 */
export function truthOf(spot: CampSpot, a: Aspect): boolean {
  const v = spot.seen[a];
  return v === '?' ? (spot.hidden[a]?.[0] ?? false) : v === 'good';
}

export function scoreOf(spot: CampSpot): number {
  return ASPECTS.filter((a) => truthOf(spot, a)).length;
}

export const CAMP = {
  /** 물을 수 있는 사람 수 */
  asks: 2,
} as const;

export class CampGame {
  readonly layout: CampLayout;
  readonly heard: Aspect[] = [];
  picked: number | null = null;

  constructor(layout = 0) {
    this.layout = CAMP_LAYOUTS[((layout % CAMP_LAYOUTS.length) + CAMP_LAYOUTS.length) % CAMP_LAYOUTS.length];
  }

  get spots(): CampSpot[] {
    return this.layout.spots;
  }

  get canAsk(): boolean {
    return this.picked === null && this.heard.length < CAMP.asks;
  }

  get canPick(): boolean {
    return this.picked === null && this.heard.length >= CAMP.asks;
  }

  get done(): boolean {
    return this.picked !== null;
  }

  /** 물어본다. 물은 사람의 몫에서 「?」였던 자리들(까닭과 함께)을 돌려준다 */
  ask(a: Aspect): Array<{ spot: number; good: boolean; why: string }> | null {
    if (!this.canAsk || this.heard.includes(a)) return null;
    this.heard.push(a);
    return this.spots.flatMap((s, i) => (s.seen[a] === '?' ? [{ spot: i, good: truthOf(s, a), why: s.hidden[a]?.[1] ?? '' }] : []));
  }

  /** 지금 보이는 것: 분명함(차일의 눈 또는 물어서 앎) / 모름 */
  shown(i: number, a: Aspect): Seen {
    const s = this.spots[i];
    if (s.seen[a] !== '?' || this.heard.includes(a) || this.done) return truthOf(s, a) ? 'good' : 'bad';
    return '?';
  }

  pick(i: number): boolean {
    if (!this.canPick || i < 0 || i >= this.spots.length) return false;
    this.picked = i;
    return true;
  }

  get score(): number {
    return this.picked === null ? 0 : scoreOf(this.spots[this.picked]);
  }

  /** 0 밤새 투덜투덜 · 1 그럭저럭 하룻밤 · 2 모두 푹 잤다 */
  get result(): 0 | 1 | 2 {
    const n = this.score;
    return n >= 4 ? 2 : n === 3 ? 1 : 0;
  }

  /** 물어본 사람 비트 합 */
  get heardMask(): number {
    return this.heard.reduce((m, a) => m | ADVISORS[a].bit, 0);
  }

  /** 물어본 사람 중, 고른 자리가 그 사람 몫에서 좋았던 사람(말을 따랐다) 비트 합 */
  get heeded(): number {
    if (this.picked === null) return 0;
    const s = this.spots[this.picked];
    return this.heard.filter((a) => truthOf(s, a)).reduce((m, a) => m | ADVISORS[a].bit, 0);
  }
}

/** heeded 가 가질 수 있는 값: 두 사람 묶음(6가지)의 부분집합 전부 */
export const HEEDED_VALUES: number[] = (() => {
  const bits = ASPECTS.map((a) => ADVISORS[a].bit);
  const out = new Set<number>([0]);
  for (let i = 0; i < bits.length; i++) {
    out.add(bits[i]);
    for (let j = i + 1; j < bits.length; j++) out.add(bits[i] | bits[j]);
  }
  return [...out].sort((a, b) => a - b);
})();
