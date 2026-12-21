import type { AllySpec, DefenseMapDef, Pt } from './types';

/**
 * 디펜스전 판(설계서 6.12 · 11.5). 판 좌표는 1000×560, 왼쪽 끝이 지킬 곳, 오른쪽에서 적이 들어온다.
 * 길가의 탑 자리(spots)는 두 길 사이 · 굽이 · 입구 쪽에 둔다. 길 위 자리는 lanes.slots 에서 나온다.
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

/**
 * D01 「대피로 지키기」(3장, 게임 오리지널): 아이들을 데리고 뒤쪽 숲으로 달아나는 사람들이 빠져나갈 때까지 골목을 막는다.
 * extra.warriors = MG03 에서 실제로 구한 늙은 전사 수(그라브 · 모르크): 창 울타리 2단계로 처음부터 서 있다.
 */
const D01: DefenseMapDef = {
  id: 'D01',
  name: '대피로 지키기',
  place: '3장 · 불타는 밤의 골목',
  backdrop: 'cg.ch03',
  bgm: 'tension',
  objective: '사람들이 뒤쪽 숲으로 다 빠져나갈 때까지, 두 골목에서 오는 습격자를 대피로 입구 앞에서 막는다',
  how: [
    '• 습격자를 쓰러뜨리면 「자재」가 모인다. 사람들도 조금씩 날라 온다.',
    '• 길가의 ＋ 자리를 탭해 탑을 세운다: 돌팔매 더미(싸고 멀리) · 창 울타리(가까이, 붙잡음) · 기름 항아리(둘레가 탄다).',
    '• 길 위의 고리에는 수레 막이. 세운 탑을 다시 탭하면 강화(3단계)하거나 판다(절반을 돌려받음).',
    '• 차일의 손은 단추 → 판을 탭: 그 둘레에 미친다. 「던지기」 · 「도랑 파기」, 기세가 차면 「헤라클레스의 일손」.',
    '• 일시정지 중에도 세우고 쓸 수 있다.',
  ],
  hero: { token: 'chail', name: '차일', color: '#e0b26a' },
  // 판 그림(화면 그림 U05). 길 · 탑 자리 좌표는 그림 속 흙길과 빈터에 맞췄다(2026-12-13)
  art: 'map.d01',
  lanes: [
    {
      id: 'north',
      name: '윗골목',
      points: [
        { x: 1000, y: 122 },
        { x: 760, y: 118 },
        { x: 700, y: 128 },
        { x: 650, y: 158 },
        { x: 570, y: 180 },
        { x: 470, y: 192 },
        { x: 400, y: 192 },
        { x: 320, y: 203 },
        { x: 250, y: 222 },
        { x: 180, y: 250 },
        { x: 120, y: 269 },
        { x: 70, y: 285 },
      ],
      slots: [0.38, 0.62, 0.84],
    },
    {
      id: 'south',
      name: '아랫골목',
      points: [
        { x: 1000, y: 462 },
        { x: 760, y: 462 },
        { x: 680, y: 445 },
        { x: 620, y: 405 },
        { x: 560, y: 384 },
        { x: 470, y: 377 },
        { x: 400, y: 368 },
        { x: 320, y: 360 },
        { x: 260, y: 350 },
        { x: 200, y: 330 },
        { x: 150, y: 310 },
        { x: 110, y: 298 },
        { x: 70, y: 285 },
      ],
      slots: [0.38, 0.62, 0.84],
    },
  ],
  goal: { name: '대피로 입구', hp: 12, at: { x: 50, y: 285 }, label: '숲' },
  win: 'time',
  duration: 120,
  progressLabel: '대피',
  // 물결 세기(tough)는 판 그림에 맞춰 탑 자리를 옮긴 뒤(2026-12-13) 5% 올렸다 — 서투르면 보통에서 지게(defense.test)
  waves: [
    { at: 5, lane: 'north', foes: ['raider', 'raider', 'raider', 'raider'], gap: 1.6, tough: 1.05 },
    { at: 16, lane: 'south', foes: ['raider', 'raider', 'raider', 'raider', 'raider'], gap: 1.4, tough: 1.05 },
    { at: 28, lane: 'north', foes: ['torch', 'torch', 'torch', 'torch', 'torch', 'torch'], gap: 0.9, tough: 1.05 },
    { at: 36, lane: 'south', foes: ['raider', 'raider', 'torch', 'raider', 'torch', 'raider'], gap: 1.3, tough: 1.26 },
    { at: 48, lane: 'north', foes: ['hero', 'raider', 'raider', 'raider', 'raider'], gap: 1.6, tough: 1.26 },
    { at: 54, lane: 'south', foes: ['raider', 'raider', 'raider', 'raider', 'raider', 'raider'], gap: 1.1, tough: 1.37 },
    { at: 66, lane: 'north', foes: ['torch', 'torch', 'torch', 'torch', 'raider', 'raider', 'raider', 'raider'], gap: 1, tough: 1.47 },
    { at: 70, lane: 'south', foes: ['hero', 'hero', 'raider', 'raider', 'raider'], gap: 1.8, tough: 1.37 },
    { at: 82, lane: 'north', foes: ['raider', 'raider', 'raider', 'raider', 'raider', 'raider'], gap: 1, tough: 1.68 },
    { at: 86, lane: 'south', foes: ['hero', 'torch', 'torch', 'torch', 'torch', 'raider', 'raider', 'raider'], gap: 1.2, tough: 1.68 },
    { at: 96, lane: 'north', foes: ['hero', 'hero', 'raider', 'raider', 'raider', 'raider'], gap: 1.4, tough: 1.79 },
    { at: 100, lane: 'south', foes: ['raider', 'raider', 'raider', 'raider', 'raider', 'raider', 'torch', 'torch', 'torch'], gap: 0.9, tough: 1.89 },
  ],
  currency: { name: '자재', start: 55, trickle: { every: 3, amount: 1 } },
  towers: ['sling', 'spear', 'oil', 'cart'],
  spots: [
    { id: 'a', at: { x: 850, y: 180 } },
    { id: 'b', at: { x: 850, y: 385 } },
    { id: 'c', at: { x: 700, y: 300 } },
    { id: 'd', at: { x: 390, y: 280 } },
    { id: 'e', at: { x: 285, y: 286 } },
    { id: 'f', at: { x: 520, y: 115 } },
    { id: 'g', at: { x: 520, y: 455 } },
    { id: 'h', at: { x: 175, y: 180 } },
    { id: 'i', at: { x: 170, y: 380 } },
  ],
  preset: (extra) => {
    const names = ['그라브', '모르크'];
    const spots = ['d', 'e'];
    const n = Math.max(0, Math.min(2, extra.warriors ?? 0));
    return Array.from({ length: n }, (_, i) => ({ spot: spots[i], kind: 'spear' as const, level: 1, name: names[i] }));
  },
  allies: () => [],
  abilities: ['throw', 'ditch', 'ult'],
  results: { 1: '사람들이 숲으로 빠져나갔다' },
  winText: '마지막 사람이 숲으로 사라진 순간 — 하늘에서 초록빛과 푸른빛이 쏟아져 내렸다.',
  challenges: [
    { text: '내구도를 70% 이상 지키고', ok: (d) => d.goalHp / d.goalMax >= 0.7 },
    { text: '뚫린 적 2 이하', ok: (d) => d.through <= 2 },
  ],
  scenery: [
    [420, 250, 200, 70],
    [700, 230, 160, 120],
    [120, 0, 260, 60],
    [440, 0, 260, 60],
    [780, 0, 220, 60],
    [140, 500, 260, 60],
    [400, 500, 120, 60],
    [780, 510, 220, 50],
  ],
  glow: [
    { x: 1000, y: 122 },
    { x: 1000, y: 462 },
  ],
  winFx: 'spirits',
};

const D02_LANES = {
  north: [
    { x: 1000, y: 92 },
    { x: 900, y: 106 },
    { x: 800, y: 118 },
    { x: 730, y: 140 },
    { x: 660, y: 168 },
    { x: 560, y: 196 },
    { x: 450, y: 207 },
    { x: 370, y: 218 },
    { x: 290, y: 238 },
    { x: 210, y: 250 },
    { x: 150, y: 242 },
  ],
  mid: [
    { x: 1000, y: 290 },
    { x: 860, y: 288 },
    { x: 740, y: 280 },
    { x: 620, y: 277 },
    { x: 500, y: 268 },
    { x: 400, y: 272 },
    { x: 320, y: 262 },
    { x: 230, y: 256 },
    { x: 150, y: 242 },
  ],
  south: [
    { x: 1000, y: 482 },
    { x: 900, y: 478 },
    { x: 830, y: 452 },
    { x: 760, y: 428 },
    { x: 680, y: 412 },
    { x: 580, y: 395 },
    { x: 480, y: 380 },
    { x: 420, y: 360 },
    { x: 370, y: 330 },
    { x: 300, y: 290 },
    { x: 220, y: 262 },
    { x: 150, y: 242 },
  ],
};

/**
 * D02 「성벽」(마왕 프롤로그, 100여 년 전): 모르한 서문. 발렌 가문의 용사가 전설의 검을 들고 대군과 함께 온다.
 * extra.linden = 린덴차인 부부의 자리(결정 M1): 0 후방(없음) · 1 곁의 정찰(물결을 멀리 알려 주고 마력을 더 얻음, 「미끼로」를 쓸 수 있음) · 2 선봉(맨 앞 길을 막고 서다 쓰러짐, 원작)
 */
const D02: DefenseMapDef = {
  id: 'D02',
  name: '성벽',
  place: '마왕 프롤로그 · 모르한 서문, 100여 년 전',
  backdrop: 'bg.morhan_wall',
  bgm: 'dominion',
  objective: '세 갈래로 오는 인간의 대군에게서 서문을 지키고, 마지막 물결의 발렌 용사를 꺾는다',
  how: [
    '• 적을 쓰러뜨리면 「마력」이 모인다. 성 안에서도 조금씩 모여든다.',
    '• 길가의 ＋ 자리: 근위 궁수대(싸고 멀리) · 어둠의 창 망루(강자에게 아픔) · 중력 오벨리스크(둘레를 느리게).',
    '• 길 위의 고리에는 결계: 기사 · 용사 같은 강자만 막고, 약한 징집병은 그대로 지나간다. 세운 탑을 다시 탭하면 강화 · 팔기.',
    '• 마왕의 손은 단추 → 판을 탭: 「중력 짓누르기」, 기세가 차면 「중력 붕괴」. 마왕은 가까이 온 적을 어둠의 창으로 스스로 친다(마법이라 갑옷을 뚫는다).',
    '• 마지막 물결의 발렌 용사를 꺾으면 이긴다. 일시정지 중에도 세우고 쓸 수 있다.',
  ],
  hero: { token: 'maou', name: '마왕', color: '#b17ad1' },
  // 판 그림(화면 그림 U06). 길은 그림 속 세 갈래 길을 따라 서문 앞마당으로 모인다(2026-12-13)
  art: 'map.d02',
  heroAttack: { range: 200, dmg: 3, rate: 0.8, at: { x: 84, y: 336 }, name: '마왕(어둠의 창)', magic: true },
  lanes: [
    { id: 'north', name: '북쪽 비탈', points: D02_LANES.north, slots: [0.38, 0.62, 0.84] },
    { id: 'mid', name: '서문 큰길', points: D02_LANES.mid, slots: [0.38, 0.62, 0.84] },
    { id: 'south', name: '남쪽 개울가', points: D02_LANES.south, slots: [0.38, 0.62, 0.84] },
  ],
  goal: { name: '서문', hp: 14, at: { x: 128, y: 232 }, label: '성문' },
  win: 'boss',
  duration: 100,
  progressLabel: '밤',
  waves: [
    { at: 4, lane: 'mid', foes: ['conscript', 'conscript', 'conscript', 'conscript', 'conscript', 'conscript'], gap: 1.2 },
    { at: 14, lane: 'north', foes: ['knight', 'conscript', 'conscript', 'conscript', 'conscript'], gap: 1.5 },
    { at: 24, lane: 'south', foes: ['conscript', 'conscript', 'conscript', 'conscript', 'knight', 'conscript'], gap: 1.3, tough: 1.3 },
    { at: 36, lane: 'mid', foes: ['knight', 'knight', 'conscript', 'conscript', 'conscript', 'conscript'], gap: 1.5, tough: 1.4 },
    { at: 40, lane: 'north', foes: ['conscript', 'conscript', 'conscript', 'conscript', 'conscript'], gap: 1.1, tough: 1.5 },
    { at: 52, lane: 'south', foes: ['knight', 'knight', 'conscript', 'conscript', 'conscript', 'conscript'], gap: 1.3, tough: 1.7 },
    { at: 56, lane: 'north', foes: ['knight', 'conscript', 'conscript', 'conscript', 'conscript', 'conscript'], gap: 1.2, tough: 1.7 },
    { at: 68, lane: 'mid', foes: ['conscript', 'conscript', 'conscript', 'conscript', 'conscript', 'conscript', 'knight', 'knight'], gap: 1.1, tough: 1.9 },
    { at: 72, lane: 'south', foes: ['knight', 'knight', 'knight', 'conscript', 'conscript', 'conscript'], gap: 1.5, tough: 2 },
    { at: 84, lane: 'north', foes: ['knight', 'knight', 'conscript', 'conscript', 'conscript', 'conscript', 'conscript'], gap: 1.3, tough: 2.2 },
    // 발렌 용사(체력 30 · 갑옷 2)는 1.2배로 — 처음 하는 사람도 꺾을 수 있게(2026-12-17, 2 → 1.2)
    { at: 96, lane: 'mid', foes: ['valen', 'knight', 'knight', 'conscript', 'conscript', 'conscript'], gap: 2, tough: 1.2 },
  ],
  currency: { name: '마력', start: 60, trickle: { every: 3, amount: 1 } },
  towers: ['archers', 'lance', 'obelisk', 'barrier'],
  spots: [
    { id: 'a', at: { x: 860, y: 200 } },
    { id: 'b', at: { x: 860, y: 375 } },
    { id: 'c', at: { x: 760, y: 192 } },
    { id: 'd', at: { x: 520, y: 326 } },
    { id: 'e', at: { x: 270, y: 160 } },
    { id: 'f', at: { x: 520, y: 128 } },
    { id: 'g', at: { x: 450, y: 450 } },
    { id: 'h', at: { x: 230, y: 368 } },
    { id: 'i', at: { x: 620, y: 470 } },
  ],
  preset: () => [],
  allies: (extra) => {
    const linden = Math.max(0, Math.min(2, extra.linden ?? 2));
    const father = { id: 'linden_father', name: '린덴차인', token: 'linden_father', color: '#9aa7b8' };
    const mother = { id: 'linden_mother', name: '린덴차인 부인', token: 'linden_mother', color: '#a89ab8' };
    if (linden === 1) {
      return [
        { ...father, at: { x: 330, y: 120 }, range: 150, dmg: 1, rate: 0.35, bait: true, scout: true },
        { ...mother, at: { x: 330, y: 445 }, range: 150, dmg: 1, rate: 0.35, bait: true, scout: true },
      ] satisfies AllySpec[];
    }
    if (linden === 2) {
      return [
        { ...father, at: along(D02_LANES.north, 0.3), range: 120, dmg: 1, rate: 0.9, block: { lane: 'north', at: 0.3, hp: 14 }, fallAt: 94 },
        { ...mother, at: along(D02_LANES.south, 0.3), range: 120, dmg: 1, rate: 0.9, block: { lane: 'south', at: 0.3, hp: 14 }, fallAt: 94 },
      ] satisfies AllySpec[];
    }
    return [];
  },
  abilities: ['crush', 'collapse', 'bait'],
  results: { 1: '서문을 지켰다(린덴차인이 살아남음)', 2: '서문을 지켰다(린덴차인이 쓰러짐)' },
  winText: '전설의 검이 결계에 부딪혀 두 동강 났다. 인간의 대군이 무너지기 시작했다.',
  resultCode: (d) => (d.lost.some((id) => id.startsWith('linden')) ? 2 : 1),
  challenges: [
    { text: '서문 내구도를 70% 이상 지키고', ok: (d) => d.goalHp / d.goalMax >= 0.7 },
    { text: '린덴차인을 잃지 않고', ok: (d) => !d.lost.some((id) => id.startsWith('linden')) },
  ],
  scenery: [
    [0, 0, 36, 236],
    [0, 324, 36, 236],
    [840, 0, 160, 50],
    [860, 510, 140, 50],
    [600, 0, 120, 60],
    [380, 500, 140, 60],
  ],
  glow: [
    { x: 1000, y: 92 },
    { x: 1000, y: 290 },
    { x: 1000, y: 482 },
  ],
  winFx: 'sword',
};

export const DEFENSES: Record<string, DefenseMapDef> = { D01, D02 };
