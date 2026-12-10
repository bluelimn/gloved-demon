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
}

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

export const JOURNEYS: Record<string, JourneyMap> = { J07, J11 };

/** 지금 노드에서 갈 수 있는 곳(들른 곳에 따라 잠긴 곳은 locked) */
export function neighbors(map: JourneyMap, at: string, visited: string[]): Array<{ id: string; locked: boolean }> {
  const here = map.nodes[at] ?? map.nodes[map.start];
  return here.links.map((id) => {
    const req = map.nodes[id].requires ?? [];
    return { id, locked: !req.every((r) => visited.includes(r)) };
  });
}
