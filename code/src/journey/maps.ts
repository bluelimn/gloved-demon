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

/** 32장 「서쪽 골짜기」: 카르소 우회 길에서 정제소 담까지(막별/3막후반.md 5절). 능선에서 소엔 · 샘과 갈라진다. 사건 카드 없음 */
const J32: JourneyMap = {
  id: 'J32',
  name: '잿빛 구릉',
  chapter: 'ch32',
  bgm: 'journey',
  start: 'road',
  party: [
    { token: 'dwik', name: '드위크', color: '#b8643f' },
    { token: 'eiris', name: '에이리스', color: '#c9d8a8' },
    { token: 'arthur', name: '아서', color: '#a9b7c9' },
    { token: 'chail', name: '차일', color: '#e0b26a' },
  ],
  nodes: link({
    road: { name: '카르소 우회 길', x: 90, y: 300, type: 'start', desc: '큰길과 능선 하나를 사이에 두고 나란히 걷는다. 흙빛이 점점 잿빛으로 바뀐다.', links: ['hills'] },
    hills: { name: '병든 구릉', x: 300, y: 330, type: 'story', desc: '나뭇가지 끝이 갈색으로 말라 있다. 소엔의 빛이 흐려진다.', links: ['ridge'] },
    ridge: { name: '능선', x: 520, y: 220, type: 'talk', desc: '골짜기가 내려다보이는 능선. 여기서부터는 넷만 내려간다.', links: ['tower', 'stake'], requires: ['hills'], lockText: '아직 골짜기가 보이지 않는다.' },
    tower: { name: '감시탑 그림자', x: 720, y: 110, type: 'explore', desc: '목책 모퉁이의 망루. 그늘에 엎드려 감시자를 셀 수 있다.', links: ['stake'] },
    stake: { name: '썩은 말뚝', x: 800, y: 330, type: 'path', desc: '목책 아래쪽, 물기에 썩은 말뚝 하나. 장갑이면 틈을 낼 수 있다.', links: ['kiln'], requires: ['ridge'], lockText: '능선에서 길을 정해야 한다.' },
    kiln: { name: '정제소 담', x: 1010, y: 280, type: 'end', desc: '그림자만 밟아 닿은 정제소의 담. 탁한 잿빛 연기가 쏟아진다.', links: [], requires: ['stake'], lockText: '목책을 먼저 넘어야 한다.' },
  }),
  forest: [
    [150, 120, 80],
    [420, 470, 70],
    [640, 470, 60],
    [1100, 110, 70],
  ],
  streams: [],
};

/** 40장 「돌아가는 길」: 벨류엔 성벽 밖에서 옛 전장 골짜기까지(막별/3막후반.md 5절). 사건 카드 묶음 east */
const J40: JourneyMap = {
  id: 'J40',
  name: '동쪽으로',
  chapter: 'ch40',
  bgm: 'journey',
  start: 'drain',
  party: [
    { token: 'dwik', name: '드위크', color: '#b8643f' },
    { token: 'eiris', name: '에이리스', color: '#c9d8a8' },
    { token: 'sam', name: '샘', color: '#d8b27a' },
    { token: 'arthur', name: '아서', color: '#a9b7c9' },
    { token: 'soen', name: '소엔', color: '#8ec8ea' },
    { token: 'chail', name: '차일', color: '#e0b26a' },
  ],
  nodes: link({
    drain: { name: '성벽 밖 배수구', x: 80, y: 320, type: 'start', desc: '물 빠진 옛 물길의 끝. 등 뒤로 빛의 도시가 멀어진다.', links: ['edge'] },
    edge: { name: '숲 가장자리', x: 250, y: 200, type: 'path', desc: '새벽과 저녁 어스름에만 걷는다. 길가에 무언가가 있다.', links: ['highway', 'hunt'] },
    hunt: { name: '사냥터', x: 380, y: 450, type: 'explore', desc: '에이리스가 활을 고쳐 멘다. 들러도 되고 안 들러도 된다.', links: ['highway'] },
    highway: { name: '큰길', x: 520, y: 260, type: 'story', desc: '용사 둘과 병사들이 순찰을 돈다. 길 밑으로 돌 물길이 지난다.', links: ['pass'] },
    pass: { name: '고갯길', x: 710, y: 140, type: 'talk', desc: '여드레째의 고갯길. 아이들을 업은 피난민들이 내려온다.', links: ['empty'], requires: ['highway'], lockText: '큰길을 먼저 건너야 한다.' },
    empty: { name: '빈 마을', x: 880, y: 330, type: 'camp', desc: '떠난 게 아니라 떠나야 했던 마을. 화덕에 재가 식어 있다.', links: ['field'], requires: ['pass'], lockText: '고갯길을 먼저 넘어야 한다.' },
    field: { name: '옛 전장 골짜기', x: 1060, y: 220, type: 'end', desc: '전투가 지나간 자리. 소엔의 빛이 다시 잿빛으로 흐려진다.', links: [], requires: ['empty'], lockText: '빈 마을에서 하룻밤을 나야 한다.' },
  }),
  forest: [
    [180, 90, 80],
    [300, 330, 60],
    [620, 460, 80],
    [960, 90, 70],
  ],
  streams: [
    [
      [440, 520],
      [500, 300],
      [560, 80],
    ],
  ],
};

/** 용사 6장 「손님 용사」: 동쪽 변경 순찰(막별/용사2-3막.md 7절). 사건 카드 묶음 border */
const JH06: JourneyMap = {
  id: 'JH06',
  name: '변경 순찰',
  chapter: 'h06',
  bgm: 'journey',
  start: 'gate',
  party: [
    { token: 'hero_lion', name: '레온', color: '#d9b45b' },
    { token: 'isolde', name: '이졸데', color: '#dcb85c' },
    { token: 'luka', name: '루카', color: '#9fb8d0' },
  ],
  nodes: link({
    gate: { name: '요새 문', x: 90, y: 300, type: 'start', desc: '동쪽 변경 요새. 순찰 명령서에는 「마족 습격대」라고 적혀 있다.', links: ['bridge'] },
    bridge: { name: '개울 다리', x: 290, y: 230, type: 'path', desc: '낡은 나무다리. 개울 건너로 그을린 냄새가 난다.', links: ['outpost', 'field'] },
    outpost: { name: '버려진 초소', x: 470, y: 90, type: 'explore', desc: '지붕이 내려앉은 초소. 들러도 되고 안 들러도 된다.', links: ['field'] },
    field: { name: '불탄 밭', x: 600, y: 330, type: 'story', desc: '그을린 밀 그루터기. 그 사이에서 무언가가 이삭을 줍는다.', links: ['village'] },
    village: { name: '변경 마을', x: 830, y: 210, type: 'talk', desc: '밭 주인들이 사는 작은 마을. 누군가 자루를 기다린다.', links: ['camp'], requires: ['field'], lockText: '밭을 먼저 살펴야 한다.' },
    camp: { name: '야영지', x: 1030, y: 320, type: 'end', desc: '순찰의 끝. 불을 피우고 장부를 편다.', links: [], requires: ['village'], lockText: '마을에 들러야 한다.' },
  }),
  forest: [
    [160, 110, 70],
    [420, 460, 70],
    [960, 100, 80],
  ],
  streams: [
    [
      [260, 40],
      [300, 260],
      [250, 520],
    ],
  ],
};

/** 차일 52장 「재를 밟는 길」(막별/4막.md 6.4): 그르의 갱도 어귀에서 버려진 초소까지. 사건 카드 묶음 ash */
const SIX: NonNullable<JourneyMap['party']> = [
  { token: 'dwik', name: '드위크', color: '#b8643f' },
  { token: 'eiris', name: '에이리스', color: '#c9d8a8' },
  { token: 'sam', name: '샘', color: '#d8b27a' },
  { token: 'arthur', name: '아서', color: '#a9b7c9' },
  { token: 'soen', name: '소엔', color: '#8ec8ea' },
  { token: 'chail', name: '차일', color: '#e0b26a' },
];
const J52: JourneyMap = {
  id: 'J52',
  name: '재를 밟는 길',
  chapter: 'ch52',
  bgm: 'journey',
  start: 'mine',
  party: SIX,
  nodes: link({
    mine: { name: '갱도 어귀', x: 80, y: 300, type: 'start', desc: '그르의 무리가 숨은 옛 광산. 남쪽은 죽은 땅이다.', links: ['ash'] },
    ash: { name: '재의 들판', x: 250, y: 220, type: 'path', desc: '발목까지 잠기는 재. 걸음마다 잿빛 가루가 피어오른다. 길가에 무언가가 있다.', links: ['bridge'] },
    bridge: { name: '끊긴 다리', x: 430, y: 300, type: 'story', desc: '불탄 다리가 끊긴 마른 개천. 그을린 기둥 하나가 비스듬히 서 있다.', links: ['ruin', 'ridge'] },
    ruin: { name: '재에 묻힌 마을', x: 560, y: 450, type: 'explore', desc: '지붕 모양이 집마다 다른 마을. 들러도 되고 안 들러도 된다.', links: ['ridge'], requires: ['bridge'], lockText: '개천을 먼저 건너야 한다.' },
    ridge: { name: '능선', x: 650, y: 170, type: 'camp', desc: '남쪽 하늘 아래 수백의 불빛이 띠처럼 이어진다. 여기서 하룻밤.', links: ['supply'], requires: ['bridge'], lockText: '개천을 먼저 건너야 한다.' },
    supply: { name: '보급선', x: 850, y: 280, type: 'path', desc: '재 위로 다져진 넓은 길. 바퀴 자국이 겹겹이 패어 있다.', links: ['post'], requires: ['ridge'], lockText: '능선에서 하룻밤을 나야 한다.' },
    post: { name: '버려진 초소', x: 1060, y: 220, type: 'end', desc: '솥에 죽이 굳어 있고, 무기는 그대로 걸려 있다. 도랑에서 신음이 난다.', links: [], requires: ['supply'], lockText: '보급선을 따라가야 한다.' },
  }),
  forest: [
    [180, 470, 60],
    [920, 470, 70],
  ],
  streams: [
    [
      [400, 40],
      [440, 300],
      [400, 520],
    ],
  ],
};

/** 차일 66장 「흩어진 이들」(막별/4막.md 6.4): 피란 행렬 곁의 둔덕에서 갈림 어귀까지. 무리마다 조각을 받고 이름을 묻는다(사건 카드 없음) */
const J66: JourneyMap = {
  id: 'J66',
  name: '흩어진 이들',
  chapter: 'ch66',
  bgm: 'journey',
  start: 'mound',
  party: SIX,
  nodes: link({
    mound: { name: '행렬 곁의 둔덕', x: 90, y: 280, type: 'start', desc: '불을 피우고 국을 나눈다. 성한 수레가 하나도 없는 행렬.', links: ['elder', 'orcs', 'elf', 'dwarf'] },
    elder: { name: '뿔 부러진 노인', x: 300, y: 120, type: 'talk', desc: '편자를 갈던 손. 성한 바퀴 하나가 있다.', links: ['pool'] },
    orcs: { name: '오크 가족', x: 300, y: 440, type: 'talk', desc: '아이를 등 뒤로 감추는 어미. 부러진 수레에서 성한 축을 뺄 수 있다.', links: ['pool'] },
    elf: { name: '숲을 잃은 엘프', x: 520, y: 200, type: 'talk', desc: '숨을 곳이 없어서야 세상으로 나왔다. 짐칸 하나가 남아 있다.', links: ['pool'] },
    dwarf: { name: '광맥을 잃은 드워프', x: 520, y: 400, type: 'talk', desc: '늙은 드워프 몇. 짐이 무겁다. 쇠 이음쇠를 가졌다.', links: ['pool'] },
    pool: { name: '물웅덩이', x: 780, y: 300, type: 'story', desc: '조각을 모아 수레를 잇는 곳. 물길은 여전히 갈래다.', links: ['fork'], requires: ['elder'], lockText: '바퀴가 있어야 수레를 이을 수 있다.' },
    fork: { name: '갈림 어귀', x: 1050, y: 240, type: 'end', desc: '행렬이 다시 흩어지는 곳. 서쪽과 북쪽.', links: [], requires: ['pool'], lockText: '수레를 먼저 이어야 한다.' },
  }),
  forest: [
    [700, 90, 70],
    [960, 450, 80],
  ],
  streams: [
    [
      [620, 520],
      [700, 300],
      [640, 40],
    ],
  ],
};

/** 차일 69장 「흩어진 문들」(막별/5막.md 3절): 검은 숲의 갈림길에서 네 종족의 문을 모두 두드린 뒤(순서는 마음대로) 북으로 꺾는 길. 사건 카드 없음 */
const J69: JourneyMap = {
  id: 'J69',
  name: '흩어진 문들',
  chapter: 'ch69',
  bgm: 'journey',
  start: 'grove',
  party: SIX,
  nodes: link({
    grove: { name: '검은 숲의 갈림길', x: 560, y: 260, type: 'start', desc: '쓰러진 경계석이 하나 더. 길이 넷으로 갈라진다.', links: ['elf', 'dwarf', 'water', 'orc'] },
    elf: { name: '엘프의 숲', x: 260, y: 110, type: 'talk', desc: '나무 위의 마을. 가지 사이에서 원로가 내려다본다.', links: [] },
    dwarf: { name: '드워프의 산', x: 260, y: 420, type: 'talk', desc: '붉은 지하 도시. 모루 앞의 족장은 망치를 내려놓지 않는다.', links: [] },
    water: { name: '가장 깊은 물', x: 860, y: 110, type: 'story', desc: '집도 길도 없는 물의 땅. 가장 오래된 정령이 산다.', links: ['north'] },
    orc: { name: '야만이라 불린 이들의 돌산', x: 860, y: 420, type: 'story', desc: '불탄 마을과 갱도. 살아남은 이들이 모여 있다.', links: ['north'] },
    north: {
      name: '북으로 꺾는 길',
      x: 1070,
      y: 260,
      type: 'end',
      desc: '네 문을 지나온 뒤, 북으로. 그 아래 산 전체가 하나의 성이다.',
      links: [],
      requires: ['elf', 'dwarf', 'water', 'orc'],
      lockText: '네 문을 모두 두드려야 한다.',
    },
  }),
  forest: [
    [400, 250, 80],
    [140, 260, 60],
    [700, 470, 60],
  ],
  streams: [
    [
      [700, 20],
      [760, 260],
      [700, 520],
    ],
  ],
};

export const JOURNEYS: Record<string, JourneyMap> = { J07, J11, J15, J17, JH02, J24, J32, J40, JH06, J52, J66, J69 };

/** 지금 노드에서 갈 수 있는 곳(들른 곳에 따라 잠긴 곳은 locked) */
export function neighbors(map: JourneyMap, at: string, visited: string[]): Array<{ id: string; locked: boolean }> {
  const here = map.nodes[at] ?? map.nodes[map.start];
  return here.links.map((id) => {
    const req = map.nodes[id].requires ?? [];
    return { id, locked: !req.every((r) => visited.includes(r)) };
  });
}
