import type { AllySpec, DefenseMapDef, Pt } from './types';

/**
 * 디펜스전 판(설계서 6.12 · 11.5). 판 좌표는 1000×560, 왼쪽 끝이 지킬 곳, 오른쪽에서 적이 들어온다.
 */

/** 꺾은선 위 비율 k(0..1) 자리 */
function along(points: Pt[], k: number): Pt {
  const segs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let left = segs.reduce((a, b) => a + b, 0) * k;
  for (let i = 0; i < segs.length; i++) {
    if (left <= segs[i]) {
      const a = points[i];
      const b = points[i + 1];
      const t = segs[i] ? left / segs[i] : 0;
      return { x: Math.round(a.x + (b.x - a.x) * t), y: Math.round(a.y + (b.y - a.y) * t) };
    }
    left -= segs[i];
  }
  return { ...points[points.length - 1] };
}

/** D01 「대피로 지키기」(3장, 게임 오리지널): 아이들을 데리고 뒤쪽 숲으로 달아나는 사람들이 빠져나갈 때까지 골목을 막는다. */
const D01: DefenseMapDef = {
  id: 'D01',
  name: '대피로 지키기',
  place: '3장 · 불타는 밤의 골목',
  backdrop: 'cg.ch03',
  bgm: 'tension',
  objective: '사람들이 뒤쪽 숲으로 다 빠져나갈 때까지, 두 골목에서 오는 습격자를 대피로 입구 앞에서 막는다',
  how: [
    '• 재료(수레·문짝·통나무)를 탭하고, 길 위의 점선 고리를 탭하면 차일이 막이를 세운다.',
    '• 통나무·바퀴는 길 끝의 「굴리기」 화살표를 탭하면 길을 따라 굴러가 적을 넘어뜨린다.',
    '• 「도랑 파기」: 단추 → 길을 탭. 그 길의 다음 물결이 늦게 오고 입구에서 느려진다.',
    '• 일시정지 중에도 명령할 수 있다. 차일이 일하는 동안(노란 고리)은 잠깐 기다린다.',
  ],
  hero: { token: 'chail', name: '차일', color: '#e0b26a' },
  lanes: [
    {
      id: 'north',
      name: '윗골목',
      points: [
        { x: 1000, y: 120 },
        { x: 760, y: 120 },
        { x: 600, y: 200 },
        { x: 330, y: 210 },
        { x: 70, y: 280 },
      ],
      slots: [0.38, 0.62, 0.84],
    },
    {
      id: 'south',
      name: '아랫골목',
      points: [
        { x: 1000, y: 450 },
        { x: 740, y: 450 },
        { x: 560, y: 370 },
        { x: 320, y: 350 },
        { x: 70, y: 280 },
      ],
      slots: [0.38, 0.62, 0.84],
    },
  ],
  goal: { name: '대피로 입구', hp: 12, at: { x: 50, y: 280 }, label: '숲' },
  win: 'time',
  duration: 100,
  progressLabel: '대피',
  waves: [
    { at: 5, lane: 'north', foes: ['raider', 'raider', 'raider'], gap: 2 },
    { at: 22, lane: 'south', foes: ['raider', 'raider', 'raider', 'raider'], gap: 2 },
    { at: 40, lane: 'north', foes: ['raider', 'raider', 'raider'], gap: 1.8 },
    { at: 42, lane: 'south', foes: ['raider', 'raider', 'raider'], gap: 1.8 },
    { at: 60, lane: 'north', foes: ['hero', 'raider', 'raider'], gap: 2.2 },
    { at: 62, lane: 'south', foes: ['raider', 'raider', 'raider', 'raider'], gap: 1.6 },
    { at: 80, lane: 'north', foes: ['raider', 'raider', 'raider'], gap: 1.5 },
    { at: 82, lane: 'south', foes: ['hero', 'raider', 'raider', 'raider'], gap: 1.6 },
  ],
  materials: [
    { kind: 'cart', at: { x: 190, y: 110 } },
    { kind: 'door', at: { x: 150, y: 430 } },
    { kind: 'log', at: { x: 230, y: 470 } },
    { kind: 'cart', at: { x: 270, y: 90 } },
  ],
  drops: [
    { x: 140, y: 170 },
    { x: 200, y: 380 },
    { x: 330, y: 470 },
    { x: 360, y: 90 },
  ],
  allies: (extra) => {
    const list: AllySpec[] = [
      { id: 'guard', name: '남은 전사', token: 'elder_war', color: '#c48b6a', at: { x: 250, y: 280 }, range: 170, dmg: 1, rate: 0.8 },
    ];
    const warriors = Math.max(0, Math.min(2, extra.warriors ?? 0));
    const spots = [
      { x: 470, y: 160 },
      { x: 450, y: 420 },
    ];
    for (let i = 0; i < warriors; i++) {
      list.push({ id: `warrior${i + 1}`, name: '구한 늙은 전사', token: 'elder_war', color: '#c48b6a', at: spots[i], range: 160, dmg: 1, rate: 0.75 });
    }
    return list;
  },
  abilities: ['ditch', 'ult'],
  results: { 1: '사람들이 숲으로 빠져나갔다' },
  winText: '마지막 사람이 숲으로 사라진 순간 — 하늘에서 초록빛과 푸른빛이 쏟아져 내렸다.',
  rankBonus: (d) => (d.extra.warriors ?? 0) >= 1,
  scenery: [
    [420, 250, 200, 70],
    [700, 230, 160, 120],
    [120, 0, 260, 60],
    [440, 0, 260, 120],
    [780, 0, 220, 60],
    [140, 500, 260, 60],
    [400, 450, 120, 110],
    [780, 510, 220, 50],
  ],
  glow: [
    { x: 1000, y: 120 },
    { x: 1000, y: 450 },
  ],
  winFx: 'spirits',
};

const D02_LANES = {
  north: [
    { x: 1000, y: 100 },
    { x: 760, y: 110 },
    { x: 560, y: 170 },
    { x: 300, y: 220 },
    { x: 80, y: 280 },
  ],
  mid: [
    { x: 1000, y: 290 },
    { x: 740, y: 300 },
    { x: 500, y: 265 },
    { x: 260, y: 295 },
    { x: 80, y: 280 },
  ],
  south: [
    { x: 1000, y: 460 },
    { x: 760, y: 450 },
    { x: 560, y: 390 },
    { x: 300, y: 340 },
    { x: 80, y: 280 },
  ],
};

/**
 * D02 「성벽」(마왕 프롤로그, 100여 년 전): 모르한 서문. 발렌 가문의 용사가 전설의 검을 들고 대군과 함께 온다.
 * extra.linden = 린덴차인 부부의 자리(결정 M1): 0 후방(없음) · 1 곁의 정찰(물결을 멀리 알려 줌, 「미끼로」를 쓸 수 있음) · 2 선봉(맨 앞 길을 막고 서다 쓰러짐, 원작)
 */
const D02: DefenseMapDef = {
  id: 'D02',
  name: '성벽',
  place: '마왕 프롤로그 · 모르한 서문, 100여 년 전',
  backdrop: 'bg.morhan_wall',
  bgm: 'maou',
  objective: '세 갈래로 오는 인간의 대군에게서 서문을 지키고, 마지막 물결의 발렌 용사를 꺾는다',
  how: [
    '• 「결계」: 단추 → 길 위의 고리를 탭. 기사·용사 같은 강자만 막는다. 약한 징집병은 그대로 지나간다.',
    '• 「중력 짓누르기」: 단추 → 판을 탭. 그 둘레의 적을 짓눌러 잠시 멈춘다.',
    '• 「중력 붕괴」: 기세가 차면 넓은 곳을 통째로 짓누른다.',
    '• 마왕은 가까이 온 적을 어둠의 창으로 스스로 친다. 마지막 물결의 발렌 용사를 꺾으면 이긴다.',
    '• 일시정지 중에도 명령할 수 있다.',
  ],
  hero: { token: 'maou', name: '마왕', color: '#b17ad1' },
  lanes: [
    { id: 'north', name: '북쪽 비탈', points: D02_LANES.north, slots: [0.38, 0.62, 0.84] },
    { id: 'mid', name: '서문 큰길', points: D02_LANES.mid, slots: [0.38, 0.62, 0.84] },
    { id: 'south', name: '남쪽 개울가', points: D02_LANES.south, slots: [0.38, 0.62, 0.84] },
  ],
  goal: { name: '서문', hp: 14, at: { x: 50, y: 280 }, label: '성문' },
  win: 'boss',
  duration: 100,
  progressLabel: '밤',
  waves: [
    { at: 4, lane: 'mid', foes: ['conscript', 'conscript', 'conscript', 'conscript'], gap: 1.6 },
    { at: 16, lane: 'north', foes: ['knight', 'conscript', 'conscript'], gap: 2 },
    { at: 28, lane: 'south', foes: ['conscript', 'conscript', 'knight', 'conscript'], gap: 1.8 },
    { at: 42, lane: 'mid', foes: ['knight', 'knight', 'conscript', 'conscript'], gap: 2 },
    { at: 44, lane: 'north', foes: ['conscript', 'conscript', 'conscript'], gap: 1.5 },
    { at: 60, lane: 'south', foes: ['knight', 'conscript', 'conscript', 'conscript'], gap: 1.6 },
    { at: 62, lane: 'north', foes: ['knight', 'conscript', 'conscript'], gap: 1.8 },
    { at: 78, lane: 'mid', foes: ['conscript', 'conscript', 'conscript', 'knight', 'conscript'], gap: 1.4 },
    { at: 80, lane: 'south', foes: ['knight', 'knight'], gap: 2.5 },
    { at: 96, lane: 'mid', foes: ['valen', 'knight', 'knight'], gap: 2.5 },
  ],
  materials: [],
  drops: [],
  heroAttack: { range: 200, dmg: 1, rate: 0.8, at: { x: 150, y: 280 }, name: '마왕(어둠의 창)' },
  allies: (extra) => {
    const linden = Math.max(0, Math.min(2, extra.linden ?? 2));
    const father = { id: 'linden_father', name: '린덴차인', token: 'linden_father', color: '#9aa7b8' };
    const mother = { id: 'linden_mother', name: '린덴차인 부인', token: 'linden_mother', color: '#a89ab8' };
    if (linden === 1) {
      return [
        { ...father, at: { x: 230, y: 170 }, range: 150, dmg: 1, rate: 0.35, bait: true, scout: true },
        { ...mother, at: { x: 230, y: 390 }, range: 150, dmg: 1, rate: 0.35, bait: true, scout: true },
      ];
    }
    if (linden === 2) {
      return [
        { ...father, at: along(D02_LANES.north, 0.3), range: 120, dmg: 1, rate: 0.9, block: { lane: 'north', at: 0.3, hp: 14 }, fallAt: 94 },
        { ...mother, at: along(D02_LANES.south, 0.3), range: 120, dmg: 1, rate: 0.9, block: { lane: 'south', at: 0.3, hp: 14 }, fallAt: 94 },
      ];
    }
    return [];
  },
  abilities: ['barrier', 'crush', 'collapse', 'bait'],
  results: { 1: '서문을 지켰다(린덴차인이 살아남음)', 2: '서문을 지켰다(린덴차인이 쓰러짐)' },
  winText: '전설의 검이 결계에 부딪혀 두 동강 났다. 인간의 대군이 무너지기 시작했다.',
  resultCode: (d) => (d.lost.some((id) => id.startsWith('linden')) ? 2 : 1),
  rankBonus: (d) => !d.lost.some((id) => id.startsWith('linden')),
  scenery: [
    [0, 0, 36, 236],
    [0, 324, 36, 236],
    [840, 0, 160, 50],
    [860, 510, 140, 50],
    [600, 0, 120, 70],
    [380, 470, 140, 90],
  ],
  glow: [
    { x: 1000, y: 100 },
    { x: 1000, y: 290 },
    { x: 1000, y: 460 },
  ],
  winFx: 'sword',
};

export const DEFENSES: Record<string, DefenseMapDef> = { D01, D02 };
