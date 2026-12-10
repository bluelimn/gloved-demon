import chailJson from '../../../story/chail/main.ink';

/** 루트(주인공)와 장 목록. 대본은 story/<루트>/main.ink 하나에 장 파일들이 INCLUDE 로 이어진다. */
export type RouteId = 'chail';

export interface RouteDef {
  id: RouteId;
  name: string;
  /** 왼쪽 초상화 자리에 서는 주인공 */
  protagonist: string;
  json: string;
}

export const ROUTES: Record<RouteId, RouteDef> = {
  chail: { id: 'chail', name: '차일', protagonist: 'chail', json: chailJson },
};

export function isRouteId(v: unknown): v is RouteId {
  return typeof v === 'string' && v in ROUTES;
}

export interface ChapterDef {
  act: string;
  title: string;
}

export const CHAPTERS: Record<string, ChapterDef> = {
  ch01: { act: '1막 · 장갑', title: '1장. 개선식' },
  ch02: { act: '1막 · 장갑', title: '2장. 손에 익다' },
  ch03: { act: '1막 · 장갑', title: '3장. 두 번째 종' },
  ch04: { act: '1막 · 장갑', title: '4장. 곡괭이와 밧줄' },
  ch05: { act: '1막 · 장갑', title: '5장. 물러나는 자들' },
  ch06: { act: '1막 · 장갑', title: '6장. 뛰어난 전사를 보내겠다' },
  ch07: { act: '1막 · 장갑', title: '7장. 다섯 개의 그림자' },
  ch08: { act: '1막 · 장갑', title: '8장. 낫지 않는 것' },
  ch09: { act: '1막 · 장갑', title: '9장. 셋째와 넷째' },
  ch10: { act: '1막 · 장갑', title: '10장. 남은 둘이 할 수 있는 일' },
  ch11: { act: '1막 · 장갑', title: '11장. 숲의 끝에서' },
};

export function chapterTitle(id: string): string {
  return CHAPTERS[id]?.title ?? id;
}

/**
 * 미니게임(설계서 6.9). scene = 따로 여는 놀이 화면. 말장난(MG02)은 선택지에 붙는 제한 시간(@timed)이라 화면이 없다.
 * results = 0·1·2 결과 이름. 「미니게임 건너뛰기」를 켜면 1(보통)로 처리한다.
 */
export const MINIGAMES: Record<string, { name: string; how: string; scene: string | null; results: [string, string, string] }> = {
  MG01: { name: '할당량', how: '움직이는 눈금이 초록 칸에 올 때 탭해 도랑을 판다', scene: 'Quota', results: ['흙이 사방으로', '그럭저럭', '깔끔하게'] },
  MG02: { name: '말장난', how: '제한 시간 안에 받아칠 말을 고른다', scene: null, results: ['싱겁게', '배짱 있게', '멋지게'] },
  MG03: { name: '두 번째 종', how: '불타는 마을을 달려 기둥을 피하고 사람들을 구한다', scene: 'Bell', results: ['거의 못 구함', '몇 사람을 구함', '여럿을 구함'] },
};

/** 엔딩(설계서 4.4). chapter = 그 엔딩으로 갈라지는 큰 선택이 있는 장(돌아가기용). hint = 아직 못 본 엔딩의 한 줄 힌트 */
export const ENDINGS: Record<string, { name: string; kind: string; route: RouteId; chapter: string; hint: string }> = {
  quota: { name: '할당량', kind: '이른 엔딩', route: 'chail', chapter: 'ch06', hint: '6장. 정령들이 일꾼을 데려가겠다고 했을 때, 다른 대답.' },
  forest_edge: { name: '숲의 가장자리', kind: '이른 엔딩', route: 'chail', chapter: 'ch10', hint: '10장. 둘만 남은 밤, 무서운 쪽이 더 컸다면.' },
};
