/**
 * 여정 지도(설계서 5장): 노드를 탭하면 일행이 길을 따라 걸어가고, 도착한 노드의 이름이 대본 변수에 들어간다.
 * 노드에서 무슨 일이 일어날지는 대본(ink)이 정한다. 식량·돈은 없다(켈리game 과 다른 점).
 * 좌표는 지도 그림(1180×500) 기준.
 */
export type NodeType = 'start' | 'path' | 'story' | 'talk' | 'explore' | 'camp' | 'end';

export interface JourneyNode {
  name: string;
  x: number;
  y: number;
  type: NodeType;
  desc: string;
  links: string[];
  /** 이 노드들에 먼저 들러야 갈 수 있다 */
  requires?: string[];
  lockText?: string;
}

export interface JourneyMap {
  id: string;
  name: string;
  chapter: string;
  bgm: string;
  start: string;
  nodes: Record<string, JourneyNode>;
  /** 숲 덩어리(원 중심·반지름), 개울(꺾은선) */
  forest: Array<[number, number, number]>;
  streams: Array<Array<[number, number]>>;
  /** 지도 위를 걷는 일행의 말(뒤 사람부터). 없으면 소엔 · 차일 */
  party?: Array<{ token: string; name: string; color: string }>;
}

export const DEFAULT_PARTY: NonNullable<JourneyMap['party']> = [
  { token: 'soen', name: '소엔', color: '#8ec8ea' },
  { token: 'chail', name: '차일', color: '#e0b26a' },
];

export const NODE_COLORS: Record<NodeType, number> = {
  start: 0x8a8170,
  path: 0xb89a6a,
  story: 0xd9a441,
  talk: 0x6f9a52,
  explore: 0x5f86b8,
  camp: 0xc8743c,
  end: 0xb84a3e,
};

export const NODE_TYPE_NAMES: Record<NodeType, string> = {
  start: '떠난 곳',
  path: '길',
  story: '이야기',
  talk: '대화',
  explore: '살펴보기',
  camp: '노숙지',
  end: '목적지',
};

const link = (nodes: Record<string, JourneyNode>): Record<string, JourneyNode> => {
  for (const [id, n] of Object.entries(nodes)) {
    for (const to of n.links) if (!nodes[to].links.includes(id)) nodes[to].links.push(id);
  }
  return nodes;
};

/** 7장 「다섯 개의 그림자」: 마을 어귀에서 첫 노숙지까지 */
const J07: JourneyMap = {
  id: 'J07',
  name: '첫날의 숲길',
  chapter: 'ch07',
  bgm: 'journey',
  start: 'gate',
  nodes: link({
    gate: { name: '마을 어귀', x: 80, y: 270, type: 'start', desc: '토비가 준 마른 빵과 소금. 뒤로 마을이 멀어진다.', links: ['trail'] },
    trail: { name: '숲길', x: 260, y: 270, type: 'path', desc: '끝에 무엇이 있는지 모르는 길.', links: ['thicket', 'creek'] },
    thicket: { name: '덤불 오솔길', x: 400, y: 120, type: 'talk', desc: '도린이 걸음을 늦추고 덤불을 살핀다.', links: ['tower'] },
    creek: { name: '개울가', x: 500, y: 300, type: 'story', desc: '해가 높이 떴다. 잠시 쉬어 갈 만한 곳.', links: ['pool', 'ridge'] },
    pool: { name: '그림자 웅덩이', x: 620, y: 440, type: 'talk', desc: '페이가 물에 비친 그림자를 들여다본다.', links: ['ridge'] },
    tower: { name: '쓰러진 망루', x: 740, y: 130, type: 'explore', desc: '오래전 누군가 세웠다가 버린 망루. 깃발 조각이 걸려 있다.', links: ['ridge'] },
    ridge: { name: '오르막', x: 860, y: 290, type: 'path', desc: '해가 기운다. 오늘 묵을 곳을 찾아야 한다.', links: ['camp'] },
    camp: {
      name: '첫 노숙지',
      x: 1070,
      y: 270,
      type: 'camp',
      desc: '불을 피우고 첫 밤을 보낼 자리.',
      links: [],
      requires: ['creek'],
      lockText: '아직 해가 높다. 개울가에서 한 번 쉬어 가자.',
    },
  }),
  forest: [
    [180, 90, 90],
    [330, 440, 110],
    [560, 110, 100],
    [800, 450, 120],
    [950, 120, 110],
    [1120, 440, 90],
    [430, 260, 50],
    [700, 300, 60],
  ],
  streams: [
    [
      [470, 0],
      [500, 160],
      [470, 300],
      [540, 420],
      [520, 500],
    ],
  ],
};

/** 11장 「숲의 끝에서」: 세 무덤에서 능선까지 */
const J11: JourneyMap = {
  id: 'J11',
  name: '숲의 경계로',
  chapter: 'ch11',
  bgm: 'journey',
  start: 'graves',
  nodes: link({
    graves: { name: '세 무덤', x: 80, y: 300, type: 'start', desc: '작은 나무 한 그루가 더디게 자란다.', links: ['woods'] },
    woods: { name: '깊은 숲길', x: 290, y: 300, type: 'path', desc: '사라이가 남긴 말을 따라, 처음 가는 방향.', links: ['spring', 'cliff'] },
    spring: { name: '마지막 샘', x: 420, y: 130, type: 'talk', desc: '숲이 끝나기 전 마지막 맑은 샘. 소엔이 걸음을 멈춘다.', links: ['hut'] },
    cliff: { name: '바위 언덕', x: 470, y: 440, type: 'explore', desc: '깎아낸 듯한 작은 절벽. 어디서 본 듯하다.', links: ['slope'] },
    hut: { name: '무너진 오두막', x: 720, y: 160, type: 'explore', desc: '사냥꾼의 오두막이었던 것. 낯선 덫이 남아 있다.', links: ['slope'] },
    slope: { name: '오르막', x: 840, y: 360, type: 'path', desc: '숲이 점점 옅어진다.', links: ['ridge'] },
    ridge: { name: '능선', x: 1070, y: 280, type: 'end', desc: '숲과 들판이 맞닿은 경계.', links: [] },
  }),
  forest: [
    [160, 110, 110],
    [200, 460, 100],
    [380, 300, 70],
    [600, 80, 90],
    [640, 330, 90],
    [930, 120, 70],
  ],
  streams: [
    [
      [560, 0],
      [600, 200],
      [560, 500],
    ],
  ],
};

/** 15장 「처음 듣는 이름」: 도렌하튼 외곽의 여관에서. 마을로 나가려면 빨랫줄의 망토가 있어야 한다(대본이 막는다) */
const J15: JourneyMap = {
  id: 'J15',
  name: '도렌하튼',
  chapter: 'ch15',
  bgm: 'village',
  start: 'yard',
  nodes: link({
    yard: { name: '여관 마당', x: 170, y: 280, type: 'start', desc: '짐을 정리하는 척 기다리는 자리. 장작더미와 빨랫줄.', links: ['flag', 'window', 'laundry', 'room'] },
    flag: { name: '깃발 아래', x: 300, y: 110, type: 'explore', desc: '마당 한쪽에 길게 늘어진 빛바랜 깃발.', links: ['laundry'] },
    window: { name: '술집 창가', x: 330, y: 430, type: 'talk', desc: '여관 안쪽 술집. 창 너머로 드위크의 넓은 등이 보인다.', links: ['laundry'] },
    laundry: { name: '빨랫줄', x: 460, y: 280, type: 'story', desc: '마른 빨래 사이에 낡은 회색 망토 한 장.', links: ['market', 'smithy'] },
    market: { name: '시장', x: 680, y: 130, type: 'talk', desc: '채소와 빵이 쌓인 장터. 소엔이 망토를 쓰고 사람들 사이에 섞여 있다.', links: ['stone', 'smithy'] },
    smithy: { name: '대장간', x: 720, y: 420, type: 'explore', desc: '쇠 두드리는 소리. 가슴에 무언가를 단 사람들이 드나든다.', links: ['stone'] },
    stone: { name: '마을 어귀 표지석', x: 980, y: 280, type: 'explore', desc: '닳아 희미해진 글자. 그 옆에 새 종이 한 장이 붙어 있다.', links: [] },
    room: {
      name: '여관 구석방',
      x: 90,
      y: 450,
      type: 'end',
      desc: '저녁에 셋이 다시 모일 곳.',
      links: [],
      requires: ['flag'],
      lockText: '해가 지려면 아직 멀었다. 마당에서 조금 더 지켜보자.',
    },
  }),
  forest: [
    [60, 70, 70],
    [1120, 80, 80],
    [1110, 450, 70],
    [560, 470, 50],
  ],
  streams: [
    [
      [590, 0],
      [570, 200],
      [600, 330],
      [580, 500],
    ],
  ],
};

/** 17장 「다섯이 걷는 길」: 다리에서 첫 야영지까지(그 뒤 도성이 보이는 언덕은 대본이 잇는다) */
const J17: JourneyMap = {
  id: 'J17',
  name: '자플랜 가는 외곽 길',
  chapter: 'ch17',
  bgm: 'journey',
  start: 'bridge',
  nodes: link({
    bridge: { name: '다리', x: 90, y: 300, type: 'start', desc: '다섯이 처음 함께 건넌 작은 다리.', links: ['field'] },
    field: { name: '들판 길', x: 260, y: 300, type: 'path', desc: '큰길을 피해 숲과 들판이 섞인 길. 샘의 질문이 끝이 없다.', links: ['creek', 'mound'] },
    creek: { name: '개울', x: 420, y: 120, type: 'explore', desc: '물소리. 에이리스가 걸음을 늦춘다.', links: ['fork'] },
    mound: { name: '둔덕', x: 440, y: 440, type: 'talk', desc: '바람이 낮게 지나가는 둔덕.', links: ['fork'] },
    fork: { name: '갈림길', x: 660, y: 290, type: 'story', desc: '큰길과 샛길이 갈린다. 드위크와 에이리스가 또 서로 다른 쪽을 가리킨다.', links: ['camp'] },
    camp: { name: '첫 야영지', x: 900, y: 290, type: 'end', desc: '다섯이 처음 함께 불을 피울 곳. 어디에 피울지는 아직 정하지 못했다. 저 너머가 자플랜 도성이다.', links: [] },
  }),
  forest: [
    [180, 110, 90],
    [200, 470, 80],
    [560, 90, 90],
    [560, 470, 90],
    [780, 130, 70],
    [960, 450, 80],
  ],
  streams: [
    [
      [330, 0],
      [400, 200],
      [470, 260],
      [520, 500],
    ],
  ],
};

/** 용사 2장 「숲으로 가는 길」: 변경 요새에서 숲 야영지까지. 망루의 깃발(→ 차일 7장의 찢어진 조각), 숲의 파수꾼(H02) */
const JH02: JourneyMap = {
  id: 'JH02',
  name: '숲으로 가는 길',
  chapter: 'h02',
  bgm: 'journey',
  start: 'fort',
  party: [
    { token: 'hero_lion', name: '레온', color: '#d9b45b' },
    { token: 'luka', name: '루카', color: '#9fb8d0' },
  ],
  nodes: link({
    fort: { name: '변경 요새', x: 80, y: 290, type: 'start', desc: '목책 문이 닫힌다. 일곱의 발소리만 남았다.', links: ['creek'] },
    creek: { name: '얕은 개울', x: 250, y: 290, type: 'path', desc: '숲의 첫 물길. 발자국이 남기 쉬운 곳.', links: ['tower', 'hut'] },
    tower: { name: '버려진 망루', x: 440, y: 120, type: 'explore', desc: '오래전 누군가 세웠다가 버린 망루. 썩은 기둥 끝에 낡은 깃발이 걸려 있다.', links: ['hut', 'sentries'] },
    hut: { name: '사냥꾼 오두막', x: 460, y: 450, type: 'talk', desc: '지붕이 내려앉은 오두막. 하룻밤 쉬어 가기에는 모자라다.', links: ['tower', 'sentries'] },
    sentries: { name: '숲의 파수꾼', x: 700, y: 290, type: 'story', desc: '나무 사이로 뿔 달린 그림자 둘. 마을이 가깝다.', links: ['camp'] },
    camp: {
      name: '숲 야영지',
      x: 960,
      y: 290,
      type: 'camp',
      desc: '불을 피우지 않는 야영. 내일 밤이 습격이다.',
      links: [],
      requires: ['sentries'],
      lockText: '파수꾼을 지나지 않고는 마을에 다가갈 수 없다.',
    },
  }),
  forest: [
    [170, 100, 90],
    [180, 470, 90],
    [600, 80, 100],
    [620, 470, 100],
    [840, 130, 90],
    [1100, 120, 80],
    [1100, 460, 90],
  ],
  streams: [
    [
      [230, 0],
      [270, 200],
      [240, 500],
    ],
  ],
};

/** 24장 「오크의 숲」: 깊은 숲길에서 비계가 보이는 능선까지(막별/3막전반.md 5절). 사건 카드 없음 — 무거운 장 */
const J24: JourneyMap = {
  id: 'J24',
  name: '베어진 숲',
  chapter: 'ch24',
  bgm: 'journey',
  start: 'woods',
  party: [
    { token: 'dwik', name: '드위크', color: '#b8643f' },
    { token: 'eiris', name: '에이리스', color: '#c9d8a8' },
    { token: 'sam', name: '샘', color: '#d8b27a' },
    { token: 'soen', name: '소엔', color: '#8ec8ea' },
    { token: 'chail', name: '차일', color: '#e0b26a' },
  ],
  nodes: link({
    woods: { name: '깊은 숲길', x: 90, y: 290, type: 'start', desc: '나무가 점점 굵어지고 빛이 줄어든다. 샘의 걸음이 느려졌다.', links: ['stumps'] },
    stumps: { name: '그루터기 들판', x: 330, y: 300, type: 'story', desc: '숲이었던 자리. 베어진 그루터기가 끝없이 늘어서 있다. 그 사이에서 무언가 움직였다.', links: ['hideout', 'ridge'] },
    hideout: { name: '그르의 은신처', x: 540, y: 120, type: 'talk', desc: '쓰러진 나무 밑동을 파서 만든 굴. 벽에 작은 칼자국이 줄지어 있다.', links: ['ridge'] },
    ridge: {
      name: '비계가 보이는 능선',
      x: 740,
      y: 320,
      type: 'explore',
      desc: '나무 그늘 너머로 거대한 구덩이와 비계, 도르래가 보인다.',
      links: ['camp'],
      requires: ['stumps'],
      lockText: '길을 아는 이 없이는 경비를 피해 다가갈 수 없다.',
    },
    camp: {
      name: '불 없는 야영지',
      x: 980,
      y: 290,
      type: 'end',
      desc: '구덩이가 보이지 않는 곳까지 물러나 쉰다. 불은 피우지 않는다.',
      links: [],
      requires: ['ridge'],
      lockText: '구덩이를 보지 않고는 돌아갈 수 없다.',
    },
  }),
  forest: [
    [120, 110, 100],
    [140, 470, 90],
    [430, 470, 70],
    [700, 90, 80],
    [1080, 120, 90],
    [1080, 460, 80],
  ],
  streams: [],
};

export const JOURNEYS: Record<string, JourneyMap> = { J07, J11, J15, J17, JH02, J24 };

/** 지금 노드에서 갈 수 있는 곳(들른 곳에 따라 잠긴 곳은 locked) */
export function neighbors(map: JourneyMap, at: string, visited: string[]): Array<{ id: string; locked: boolean }> {
  const here = map.nodes[at] ?? map.nodes[map.start];
  return here.links.map((id) => {
    const req = map.nodes[id].requires ?? [];
    return { id, locked: !req.every((r) => visited.includes(r)) };
  });
}
