import type { AllySpec, DefenseMapDef } from './types';

/**
 * 디펜스전 판(설계서 6.12 · 11.5). 판 좌표는 1000×560, 왼쪽 끝이 지킬 곳, 오른쪽에서 적이 들어온다.
 */

/** D01 「대피로 지키기」(3장, 게임 오리지널): 아이들을 데리고 뒤쪽 숲으로 달아나는 사람들이 빠져나갈 때까지 골목을 막는다. */
const D01: DefenseMapDef = {
  id: 'D01',
  name: '대피로 지키기',
  place: '3장 · 불타는 밤의 골목',
  backdrop: 'cg.ch03',
  bgm: 'tension',
  objective: '사람들이 뒤쪽 숲으로 다 빠져나갈 때까지, 두 골목에서 오는 습격자를 대피로 입구 앞에서 막는다',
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
  goal: { name: '대피로 입구', hp: 12, at: { x: 50, y: 280 } },
  duration: 100,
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
};

export const DEFENSES: Record<string, DefenseMapDef> = { D01 };
