import arthurJson from '../../../story/arthur/main.ink';
import chailJson from '../../../story/chail/main.ink';
import grJson from '../../../story/gr/main.ink';
import heroJson from '../../../story/hero/main.ink';
import kardanJson from '../../../story/kardan/main.ink';
import maouJson from '../../../story/maou/main.ink';
import soenJson from '../../../story/soen/main.ink';
import { HEEDED_VALUES } from '../minigame/camp';

/** 루트(주인공)와 장 목록. 대본은 story/<루트>/main.ink 하나에 장 파일들이 INCLUDE 로 이어진다. */
export type RouteId = 'chail' | 'arthur' | 'maou' | 'hero' | 'soen' | 'kardan' | 'gr';

export interface RouteDef {
  id: RouteId;
  name: string;
  /** 왼쪽 초상화 자리에 서는 주인공 */
  protagonist: string;
  json: string;
  /** 처음 장 */
  first: string;
  /** 흐름도에 쓰는 이 루트의 이름(시험판 범위) */
  span: string;
  /** 외전(설계서 3.3): 이름의 벽 아래 줄에 새겨진다 */
  side?: boolean;
}

export const ROUTES: Record<RouteId, RouteDef> = {
  chail: { id: 'chail', name: '차일', protagonist: 'chail', json: chailJson, first: 'ch01', span: '1막 「장갑」 · 2막 「다섯의 그림자」 · 3막 「강해지는 길」' },
  // 아서는 외전(결정 2026-12-12): 차일 일행과 만나기 전의 이야기. 인간 본편 주인공은 새 용사(설계서 3.2)
  arthur: { id: 'arthur', name: '아서', protagonist: 'arthur', json: arthurJson, first: 'arthur_p', span: '아서 외전 「첫 증표」', side: true },
  maou: { id: 'maou', name: '마왕', protagonist: 'maou', json: maouJson, first: 'maou_p1', span: '프롤로그 「왕이 홀로 선 밤」' },
  // 인간 본편(설계서 3.2 ②, 막별/용사1막.md): 1막 습격 파티의 막내. 이야기 위에 얹는 전술 RPG(6.14)
  hero: { id: 'hero', name: '루카', protagonist: 'luka', json: heroJson, first: 'h01', span: '용사 1막 「막내」 · 2막 「증표의 값」 · 3막 「세 나라의 저울」' },
  // 외전 둘(막별/3막전반.md 6 · 7절): 소엔은 차일 1막을 끝내면, 카르단은 본편 20장을 끝내면 이름의 벽 아래 줄에 새겨진다
  soen: { id: 'soen', name: '소엔', protagonist: 'soen', json: soenJson, first: 'soen_s1', span: '소엔 외전 「흐름을 거스르는 것」', side: true },
  kardan: { id: 'kardan', name: '카르단', protagonist: 'kardan', json: kardanJson, first: 'kardan_k1', span: '카르단 외전 「사슬」', side: true },
  // 그르 외전(막별/3막후반.md 6절): 본편 24장 「오크의 숲」을 끝내면 이름의 벽 아래 줄에 새겨진다
  gr: { id: 'gr', name: '그르', protagonist: 'gr', json: grJson, first: 'gr_g1', span: '그르 외전 「돌산의 북」', side: true },
};

export function isRouteId(v: unknown): v is RouteId {
  return typeof v === 'string' && v in ROUTES;
}

/**
 * 다른 눈을 본 뒤에만 보이는 줄(설계서 16.3): 책장의 「끝낸 장」을 대본 변수(true/false)로 넘긴다.
 * 이야기를 열 때마다 다시 넣으므로, 다른 루트를 끝내고 돌아오면 이어하던 저장본에도 바로 보인다.
 */
export const SHELF_VARS: Record<RouteId, Array<{ name: string; cleared: string }>> = {
  chail: [
    { name: 'seen_maou', cleared: 'maou_p2' },
    { name: 'seen_arthur', cleared: 'arthur_p' },
    { name: 'seen_soen', cleared: 'soen_s2' },
    { name: 'seen_kardan', cleared: 'kardan_k2' },
    // M5: 그르 외전 · 용사 8장 · 용사 11장(막별/3막후반.md 7절)
    { name: 'seen_gr', cleared: 'gr_g2' },
    { name: 'seen_h08', cleared: 'h08' },
    { name: 'seen_h11', cleared: 'h11' },
  ],
  arthur: [],
  maou: [],
  // 아서 외전을 본 사람만: 우두머리가 그 「우두머리」라는 것을 알아본다(막별/용사1막.md 3절). 그르 외전을 본 사람만: 10장 그르의 화상
  hero: [
    { name: 'seen_arthur', cleared: 'arthur_p' },
    { name: 'seen_gr', cleared: 'gr_g2' },
  ],
  soen: [],
  kardan: [],
  // 아서 외전을 본 사람만: 목책 앞에서 망설이던 젊은 인간
  gr: [{ name: 'seen_arthur', cleared: 'arthur_p' }],
};

export interface ChapterDef {
  route: RouteId;
  act: string;
  title: string;
  /** 원작의 장을 옮긴 장(명대사 2~5개 규칙, 설계서 5.1). 게임 오리지널 장은 원작 문장을 따로 세지 않는다 */
  original?: boolean;
  /** 이 장을 끝내면 이름의 벽에 새겨지는 주인공(설계서 3.1 · 15.2) */
  unlocks?: RouteId[];
  /** 「만약」 우회 갈래(설계서 4.1): from 장의 큰 선택에서 갈라져 to 장에서 원작 줄기로 돌아온다 */
  detour?: { from: string; to: string };
}

export const CHAPTERS: Record<string, ChapterDef> = {
  ch01: { route: 'chail', act: '1막 · 장갑', title: '1장. 개선식', original: true },
  ch02: { route: 'chail', act: '1막 · 장갑', title: '2장. 손에 익다', original: true },
  ch03: { route: 'chail', act: '1막 · 장갑', title: '3장. 두 번째 종', original: true },
  ch04: { route: 'chail', act: '1막 · 장갑', title: '4장. 곡괭이와 밧줄', original: true },
  ch05: { route: 'chail', act: '1막 · 장갑', title: '5장. 물러나는 자들', original: true },
  ch06: { route: 'chail', act: '1막 · 장갑', title: '6장. 뛰어난 전사를 보내겠다', original: true },
  ch06b: { route: 'chail', act: '1막 · 장갑 · 만약', title: '만약. 남은 일꾼', detour: { from: 'ch06', to: 'ch08' } },
  ch07: { route: 'chail', act: '1막 · 장갑', title: '7장. 다섯 개의 그림자', original: true },
  ch08: { route: 'chail', act: '1막 · 장갑', title: '8장. 낫지 않는 것', original: true },
  ch09: { route: 'chail', act: '1막 · 장갑', title: '9장. 셋째와 넷째', original: true },
  ch10: { route: 'chail', act: '1막 · 장갑', title: '10장. 남은 둘이 할 수 있는 일', original: true },
  ch10b: { route: 'chail', act: '1막 · 장갑 · 만약', title: '만약. 정령 마을의 경계', detour: { from: 'ch10', to: 'ch11' } },
  ch11: { route: 'chail', act: '1막 · 장갑', title: '11장. 숲의 끝에서', original: true, unlocks: ['arthur', 'maou', 'hero', 'soen'] },
  ch12: { route: 'chail', act: '2막 · 다섯의 그림자', title: '12장. 채석장의 소리', original: true },
  ch13: { route: 'chail', act: '2막 · 다섯의 그림자', title: '13장. 세 갈래의 틈', original: true },
  ch14: { route: 'chail', act: '2막 · 다섯의 그림자', title: '14장. 다섯 중 하나', original: true },
  ch14b: { route: 'chail', act: '2막 · 다섯의 그림자 · 만약', title: '만약. 혼자 남은 도끼', detour: { from: 'ch14', to: 'ch15' } },
  ch15: { route: 'chail', act: '2막 · 다섯의 그림자', title: '15장. 처음 듣는 이름', original: true },
  ch16: { route: 'chail', act: '2막 · 다섯의 그림자', title: '16장. 길 위의 둘', original: true },
  ch16b: { route: 'chail', act: '2막 · 다섯의 그림자 · 만약', title: '만약. 습지의 밤', detour: { from: 'ch16', to: 'ch17' } },
  ch17: { route: 'chail', act: '2막 · 다섯의 그림자', title: '17장. 다섯이 걷는 길', original: true },
  // 3막 전반(막별/3막전반.md): 원작 두 장을 게임 한 장으로, 번호는 앞 원작 장의 번호
  ch18: { route: 'chail', act: '3막 · 강해지는 길', title: '18장. 쇠와 향의 도시', original: true },
  ch20: { route: 'chail', act: '3막 · 강해지는 길', title: '20장. 증표', original: true, unlocks: ['kardan'] },
  ch20b: { route: 'chail', act: '3막 · 강해지는 길 · 만약', title: '만약. 단상 위로', detour: { from: 'ch20', to: 'ch22' } },
  ch22: { route: 'chail', act: '3막 · 강해지는 길', title: '22장. 남겨진 것들', original: true },
  ch24: { route: 'chail', act: '3막 · 강해지는 길', title: '24장. 오크의 숲', original: true, unlocks: ['gr'] },
  ch26: { route: 'chail', act: '3막 · 강해지는 길', title: '26장. 수레바퀴 자국', original: true },
  ch28: { route: 'chail', act: '3막 · 강해지는 길', title: '28장. 같은 갑옷', original: true },
  ch28b: { route: 'chail', act: '3막 · 강해지는 길 · 만약', title: '만약. 홀로 걷는 갑옷', detour: { from: 'ch28', to: 'ch30' } },
  ch30: { route: 'chail', act: '3막 · 강해지는 길', title: '30장. 연기의 나라', original: true },
  // 3막 후반(막별/3막후반.md 2절): 원작 2장 = 게임 1장, 마지막 48장만 한 장
  ch32: { route: 'chail', act: '3막 · 강해지는 길', title: '32장. 서쪽 골짜기', original: true },
  ch34: { route: 'chail', act: '3막 · 강해지는 길', title: '34장. 빌려 온 얼굴', original: true },
  ch34b: { route: 'chail', act: '3막 · 강해지는 길 · 만약', title: '만약. 등에 업은 사람', detour: { from: 'ch34', to: 'ch36' } },
  ch36: { route: 'chail', act: '3막 · 강해지는 길', title: '36장. 빛으로 지은 도시', original: true },
  ch38: { route: 'chail', act: '3막 · 강해지는 길', title: '38장. 물길을 여는 손', original: true },
  ch40: { route: 'chail', act: '3막 · 강해지는 길', title: '40장. 돌아가는 길', original: true },
  ch42: { route: 'chail', act: '3막 · 강해지는 길', title: '42장. 잿빛 칼날', original: true },
  ch44: { route: 'chail', act: '3막 · 강해지는 길', title: '44장. 쇠에 새긴 말', original: true },
  ch46: { route: 'chail', act: '3막 · 강해지는 길', title: '46장. 얼굴을 아는 땅', original: true },
  ch48: { route: 'chail', act: '3막 · 강해지는 길', title: '48장. 짐칸에 실은 것', original: true },
  // 48장의 우회 갈래는 다음 장이 아니라 3막 결산에서 합류한다(흐름도에서는 줄기 끝으로 돌아온다)
  ch48b: { route: 'chail', act: '3막 · 강해지는 길 · 만약', title: '만약. 걸어서 넘는 스물', detour: { from: 'ch48', to: 'act3_tally' } },
  arthur_p: { route: 'arthur', act: '아서 외전 · 몇 년 전, 자플랜', title: '외전. 첫 증표' },
  maou_p1: { route: 'maou', act: '마왕 · 100여 년 전, 모르한', title: '프롤로그 1. 성벽 위의 밤' },
  maou_p2: { route: 'maou', act: '마왕 · 100여 년 전, 모르한', title: '프롤로그 2. 왕이 홀로 선 밤' },
  h01: { route: 'hero', act: '용사 1막 · 막내', title: '용사 1장. 막내' },
  h02: { route: 'hero', act: '용사 1막 · 막내', title: '용사 2장. 숲으로 가는 길' },
  // 원작 3 · 4 · 5장을 인간 쪽에서(원작 장면의 명대사를 원문 그대로 쓴다)
  h03: { route: 'hero', act: '용사 1막 · 막내', title: '용사 3장. 두 번째 종', original: true },
  h04: { route: 'hero', act: '용사 1막 · 막내', title: '용사 4장. 장갑 낀 꼬마', original: true },
  // 용사 2막 「증표의 값」(막별/용사2-3막.md 3절): 모두 게임 오리지널
  h05: { route: 'hero', act: '용사 2막 · 증표의 값', title: '용사 5장. 서기의 장부' },
  h06: { route: 'hero', act: '용사 2막 · 증표의 값', title: '용사 6장. 손님 용사' },
  h07: { route: 'hero', act: '용사 2막 · 증표의 값', title: '용사 7장. 세 장의 의뢰' },
  h08: { route: 'hero', act: '용사 2막 · 증표의 값', title: '용사 8장. 돌아오지 않는 골짜기' },
  // 용사 3막 「세 나라의 저울」: 원작 교차점 셋(인정식 · 잿빛 칼날과 행렬 · 포로 구출)에 창작 하나(돌산)
  h09: { route: 'hero', act: '용사 3막 · 세 나라의 저울', title: '용사 9장. 황금 표식', original: true },
  h10: { route: 'hero', act: '용사 3막 · 세 나라의 저울', title: '용사 10장. 돌산의 잔당' },
  h11: { route: 'hero', act: '용사 3막 · 세 나라의 저울', title: '용사 11장. 부러진 칼', original: true },
  h12: { route: 'hero', act: '용사 3막 · 세 나라의 저울', title: '용사 12장. 짐칸', original: true },
  soen_s1: { route: 'soen', act: '소엔 외전 · 정령 마을', title: '외전. 내려온 빛' },
  soen_s2: { route: 'soen', act: '소엔 외전 · 숲길', title: '외전. 흐름을 거스르는 것' },
  kardan_k1: { route: 'kardan', act: '카르단 외전 · 개선식', title: '외전. 개선식 다음 날' },
  kardan_k2: { route: 'kardan', act: '카르단 외전 · 숲 너머 마을', title: '외전. 사슬' },
  gr_g1: { route: 'gr', act: '그르 외전 · 여덟 해 전, 돌산', title: '외전. 불의 밤' },
  gr_g2: { route: 'gr', act: '그르 외전 · 숲 어귀', title: '외전. 돌산의 북' },
};

export function chapterTitle(id: string): string {
  return CHAPTERS[id]?.title ?? id;
}

export function routeChapters(route: RouteId): string[] {
  return Object.keys(CHAPTERS).filter((id) => CHAPTERS[id].route === route);
}

/**
 * 막(설계서 4.4 · 10.3): 막 끝의 결산(@act_end 결산ID) 뒤에 결산 화면을 보여 주고, 다음 막이 있으면 그 첫 장으로 잇는다.
 * 대본은 결산 뒤에 -> END 로 끝나고, 다음 막으로 넘어가는 것은 게임이 한다(막을 붙여도 앞 막 대본의 장 지문이 그대로다).
 */
export interface ActDef {
  route: RouteId;
  /** 결산 화면 · 흐름도에 쓰는 이름 */
  name: string;
  /** 이 막 결산의 종류(ENDINGS 의 kind) */
  kind: EndingKind;
  /** 이 막의 장(우회 갈래 포함) */
  chapters: string[];
  /** 막 결산 이름이 들어 있는 대본 변수(@act_end {act1}) */
  result: string;
  /** 다음 막의 첫 장(ink 매듭). 없으면 결산 화면에서 「다음 업데이트에서 이어집니다」 */
  next?: string;
  /** 결산 화면 맨 아래에 붙는 한 줄 */
  note?: string;
}

export const ACTS: Record<string, ActDef> = {
  chail1: {
    route: 'chail',
    name: '1막 「장갑」',
    kind: '1막 결산',
    chapters: ['ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06', 'ch06b', 'ch07', 'ch08', 'ch09', 'ch10', 'ch10b', 'ch11'],
    result: 'act1',
    next: 'ch12',
    note: '이름의 벽에 마왕과 용사 루카의 이름, 외전 「아서」 · 「소엔」이 새겨졌다. 「새로 시작」에서 할 수 있다.',
  },
  chail2: {
    route: 'chail',
    name: '2막 「다섯의 그림자」',
    kind: '2막 결산',
    chapters: ['ch12', 'ch13', 'ch14', 'ch14b', 'ch15', 'ch16', 'ch16b', 'ch17'],
    result: 'act2',
    next: 'ch18',
  },
  // 3막은 둘로 나눠 붙인다(M4 전반 · M5 후반). 전반 끝에도 결산이 하나 있다(막별/3막전반.md 4절)
  chail3a: {
    route: 'chail',
    name: '3막 전반 「강해지는 길」',
    kind: '3막 전반 결산',
    chapters: ['ch18', 'ch20', 'ch20b', 'ch22', 'ch24', 'ch26', 'ch28', 'ch28b', 'ch30'],
    result: 'act3a',
    next: 'ch32',
    note: '이름의 벽에 외전 「카르단」 · 「그르」가 새겨졌다.',
  },
  // 3막 후반(막별/3막후반.md, M5): 48장의 우회 갈래(ch48b)는 결산에서 합류한다
  chail3b: {
    route: 'chail',
    name: '3막 후반 「강해지는 길」',
    kind: '3막 결산',
    chapters: ['ch32', 'ch34', 'ch34b', 'ch36', 'ch38', 'ch40', 'ch42', 'ch44', 'ch46', 'ch48', 'ch48b'],
    result: 'act3',
    note: '4막은 다음 업데이트에서 이어진다.',
  },
  hero1: {
    route: 'hero',
    name: '용사 1막 「막내」',
    kind: '1막 결산',
    chapters: ['h01', 'h02', 'h03', 'h04'],
    result: 'hact1',
    next: 'h05',
  },
  hero2: {
    route: 'hero',
    name: '용사 2막 「증표의 값」',
    kind: '2막 결산',
    chapters: ['h05', 'h06', 'h07', 'h08'],
    result: 'hact2',
    next: 'h09',
  },
  hero3: {
    route: 'hero',
    name: '용사 3막 「세 나라의 저울」',
    kind: '3막 결산',
    chapters: ['h09', 'h10', 'h11', 'h12'],
    result: 'hact3',
    note: '용사 4막은 다음 업데이트에서 이어진다.',
  },
};

export function actOf(chapter: string): ActDef | null {
  return Object.values(ACTS).find((a) => a.chapters.includes(chapter)) ?? null;
}

/**
 * 미니게임(설계서 6.9). scene = 따로 여는 놀이 화면. 말장난(MG02)은 선택지에 붙는 제한 시간(@timed)이라 화면이 없다.
 * results = 0·1·2 결과 이름. 「미니게임 건너뛰기」를 켜면 1(보통)로 처리한다.
 * outs = 결과 말고 대본에 돌려주는 값(`@minigame ID 결과변수 이름=변수`): 나올 수 있는 값들과 건너뛸 때의 값.
 */
export interface MinigameDef {
  name: string;
  how: string;
  scene: string | null;
  results: [string, string, string];
  outs?: Record<string, { values: number[]; skip: number }>;
}

export const MINIGAMES: Record<string, MinigameDef> = {
  MG01: { name: '할당량', how: '물이 차오르기 전에, 움직이는 눈금이 초록 칸에 올 때 탭해 도랑 열 삽을 판다', scene: 'Quota', results: ['흙이 사방으로', '그럭저럭', '깔끔하게'] },
  MG02: { name: '말장난', how: '제한 시간 안에 받아칠 말을 고른다', scene: null, results: ['싱겁게', '배짱 있게', '멋지게'] },
  MG03: {
    name: '두 번째 종',
    how: '쫓아오는 불길보다 빨리 달려, 기둥을 피하고 불길에 갇힌 사람을 구한다',
    scene: 'Bell',
    results: ['거의 못 구함', '몇 사람을 구함', '여럿을 구함'],
    outs: {
      warriors: { values: [0, 1, 2], skip: 1 },
      // 구한 갇힌 사람(비트 합, minigame/bell.ts TRAPPED_IDS). 건너뛰면 니아 · 오르반 · 그라브 · 쌍둥이(4명 = 「몇 사람을 구함」)
      saved: { values: [0, 63], skip: 15 },
    },
  },
  MG04: {
    name: '야영지 고르기',
    how: '두 동료에게만 물어, 물길 · 땅 · 바람 · 먹을 것이 모두 좋은 불 피울 자리를 찾는다',
    scene: 'Camp',
    results: ['밤새 투덜투덜', '그럭저럭 하룻밤', '모두 푹 잤다'],
    outs: {
      // 물어본 사람 중 고른 자리가 그 사람 몫에서 좋았던 사람(비트 합: 소엔 1 · 드위크 2 · 에이리스 4 · 샘 8, minigame/camp.ts HEEDED_VALUES)
      heeded: { values: HEEDED_VALUES, skip: 0 },
    },
  },
  // 15장 사건 카드 「짐수레」(minigame/lift.ts). 대본이 실패(0)를 받으면 한 번만 다시 해 볼 수 있다
  MG05: {
    name: '바퀴 들기',
    how: '누르고 있으면 장갑의 힘이 찬다. 초록 칸에서 손을 떼 바퀴를 세 단 들되, 너무 세게 들어 사람들의 눈길을 끌지 않는다',
    scene: 'Lift',
    results: ['못 들었다', '들었지만 눈길을 끌었다', '아무도 모르게'],
  },
};

/**
 * 결말(설계서 4.1 · 4.4).
 *  - 막 결산: 막 끝에서 쌓인 손 · 왕 수치로 정해지는 마지막 장면(act1/tally.ink, @act_end). 프린세스 메이커의 연말 평가처럼 여럿 중 하나를 본다.
 *  - 이른 엔딩: 우회 갈래에서 돌아갈 기회를 한 번 더 거절했을 때만(@ending).
 * chapter = 돌아가기용 분기점(그 장의 큰 선택 직전). hint = 아직 못 본 결말의 한 줄 힌트. cg = 엔딩 화면 뒤 그림.
 */
export type EndingKind = `${number}막 결산` | `${number}막 전반 결산` | '이른 엔딩';

export interface EndingDef {
  name: string;
  kind: EndingKind;
  route: RouteId;
  chapter: string;
  hint: string;
  /** 본 뒤에 흐름도와 결산 화면에 나오는 한 줄 */
  about: string;
  cg?: string;
}

export const ENDINGS: Record<string, EndingDef> = {
  act1_open: {
    name: '여는 손',
    kind: '1막 결산',
    route: 'chail',
    chapter: 'ch11',
    hint: '덫이든 물러나는 적이든, 부수기보다 열어 준다면.',
    about: '장갑은 부수기보다 여는 쪽을 먼저 배웠다.',
  },
  act1_break: {
    name: '부수는 손',
    kind: '1막 결산',
    route: 'chail',
    chapter: 'ch11',
    hint: '쫓고, 끊고, 부순다면.',
    about: '쫓고, 끊고, 부쉈다. 장갑은 그 힘을 기억한다.',
  },
  act1_ask: {
    name: '묻는 손',
    kind: '1막 결산',
    route: 'chail',
    chapter: 'ch11',
    hint: '따라가기보다, 누가 왜 그랬는지 묻는다면.',
    about: '따라가던 손이 묻기 시작했다. 누가, 왜, 무엇을 위해.',
  },
  act1_work: {
    name: '삽을 쥔 손',
    kind: '1막 결산',
    route: 'chail',
    chapter: 'ch11',
    hint: '어느 쪽으로도 기울지 않는다면.',
    about: '장갑은 아직 연장이다. 무엇을 만들지는 정하지 않았다.',
  },
  act2_reach: {
    name: '내민 손',
    kind: '2막 결산',
    route: 'chail',
    chapter: 'ch17',
    hint: '2막에서, 처음 보는 이에게도 먼저 손을 내민다면.',
    about: '처음 보는 사람에게도 먼저 손을 내밀었다. 샘이 그걸 가장 먼저 알아봤다.',
  },
  act2_forge: {
    name: '벼린 손',
    kind: '2막 결산',
    route: 'chail',
    chapter: 'ch17',
    hint: '2막에서, 쫓고 넘어뜨리고 끝장을 낸다면.',
    about: '채석장에서 배운 싸움이 손에 붙었다. 드위크는 그것을 좋게도 나쁘게도 말하지 않았다.',
  },
  act2_probe: {
    name: '짚어 보는 손',
    kind: '2막 결산',
    route: 'chail',
    chapter: 'ch17',
    hint: '2막에서, 소문 하나하나를 손가락으로 짚어 본다면.',
    about: '증표, 동맹, 세 나라. 지도 위를 하나씩 짚어 가는 손.',
  },
  act2_clasp: {
    name: '맞잡은 손',
    kind: '2막 결산',
    route: 'chail',
    chapter: 'ch17',
    hint: '2막에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '어디로 가는지보다, 같이 걷는 법을 먼저 배웠다.',
  },
  // 3막 전반 결산(act3/tally_a.ink)
  act3a_loose: {
    name: '풀어 준 손',
    kind: '3막 전반 결산',
    route: 'chail',
    chapter: 'ch30',
    hint: '3막에서, 상처와 매듭을 먼저 풀어 준다면.',
    about: '묶는 것보다 푸는 걸 더 잘하는 손. 샘이 그걸 먼저 알아봤다.',
  },
  act3a_grip: {
    name: '움켜쥔 손',
    kind: '3막 전반 결산',
    route: 'chail',
    chapter: 'ch30',
    hint: '3막에서, 적의를 품고 매듭을 풀지 않는다면.',
    about: '광장 이후로, 쥐면 잘 펴지지 않았다. 드위크는 쥔 채로는 아무것도 받을 수 없다고 했다.',
  },
  act3a_map: {
    name: '지도를 그리는 손',
    kind: '3막 전반 결산',
    route: 'chail',
    chapter: 'ch30',
    hint: '3막에서, 본 것을 하나도 놓치지 않고 이어 본다면.',
    about: '자플랜, 광석, 카르소, 서쪽 골짜기. 흙바닥 위의 선이 하나로 이어졌다.',
  },
  act3a_promise: {
    name: '약속을 쥔 손',
    kind: '3막 전반 결산',
    route: 'chail',
    chapter: 'ch30',
    hint: '3막에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '그르, 토비, 카르단. 약속이 늘어날수록 쥐고 있는 것이 분명해졌다.',
  },
  // 3막 결산(act3/tally.ink, 막별/3막후반.md 4절)
  act3_water: {
    name: '물길을 여는 손',
    kind: '3막 결산',
    route: 'chail',
    chapter: 'ch48',
    hint: '3막 후반에서, 막힌 것을 부수기보다 열어 준다면.',
    about: '수문도, 목책 틈도, 쇠창살도. 차일이 지어 놓고 낯간지러워 그만둔 이름을, 소엔이 불러 주었다.',
  },
  act3_break: {
    name: '무너뜨리는 손',
    kind: '3막 결산',
    route: 'chail',
    chapter: 'ch48',
    hint: '3막 후반에서, 꺾고 부수는 쪽으로 손이 먼저 나간다면.',
    about: '채석장 돌담과 문 옆의 짐 더미. 드위크는 다시 쌓는 손도 잊지 말라고 했다.',
  },
  act3_ledger: {
    name: '장부를 읽는 손',
    kind: '3막 결산',
    route: 'chail',
    chapter: 'ch48',
    hint: '3막 후반에서, 본 것들의 끝을 따져 묻는다면.',
    about: '도가니, 지시서, 칼날, 사슬. 따로 주운 것들이 한 장부의 줄이었다.',
  },
  act3_burden: {
    name: '짐을 지는 손',
    kind: '3막 결산',
    route: 'chail',
    chapter: 'ch48',
    hint: '3막 후반에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '안 내려놓으니까요. 샘은 다들 차일에게 짐을 맡기는 까닭을 그렇게 말했다.',
  },
  ledger_line: {
    name: '장부의 한 줄',
    kind: '이른 엔딩',
    route: 'chail',
    chapter: 'ch48b',
    cg: 'cg.end_ledger',
    hint: '48장에서 걷는 이들도 데려가고, 능선에서 한 번 더 수레를 돌린다면.',
    about: '「장갑 한 짝. 특급. 봉인.」 장부를 덮는 손은 그 주인을 묻지 않았다.',
  },
  chain: {
    name: '사슬의 광장',
    kind: '이른 엔딩',
    route: 'chail',
    chapter: 'ch20b',
    cg: 'cg.end_chain',
    hint: '20장에서 뛰어들고, 물러나라는 외침에도 한 번 더 단상으로 간다면.',
    about: '다음 해 인정식, 포획 다섯 건. 아이들은 쓰러지는 연습을 했다.',
  },
  quota: {
    name: '할당량',
    kind: '이른 엔딩',
    route: 'chail',
    chapter: 'ch06b',
    cg: 'cg.ch06b',
    hint: '6장에서 남고, 하샨이 돌아와 다시 물어도 끝내 남는다면.',
    about: '마을에 남아 도랑을 팠다. 삽이 가벼웠다.',
  },
  forest_edge: {
    name: '숲의 가장자리',
    kind: '이른 엔딩',
    route: 'chail',
    chapter: 'ch10b',
    cg: 'cg.ch10b',
    hint: '10장에서 돌아서고, 정령 마을의 경계에서도 돌아선다면.',
    about: '장갑은 다시 도구가 되었다. 회색 지붕은 해마다 가까워졌다.',
  },
  // 용사 1막 결산(hero/act1/tally.ink): 결산 이름은 용사 루트의 말 「계단」(증표 하나에 한 계단)으로 잇는다
  hact1_blood: {
    name: '피로 오른 계단',
    kind: '1막 결산',
    route: 'hero',
    chapter: 'h04',
    hint: '증표가 나오는 쪽으로, 망설이지 않고 벤다면.',
    about: '막내가 가장 높이 올랐다. 손바닥의 증표는 생각보다 가벼웠다.',
  },
  hact1_unclimbed: {
    name: '오르지 않은 계단',
    kind: '1막 결산',
    route: 'hero',
    chapter: 'h04',
    hint: '증표가 될 수 있었던 것들을 살려 보낸다면.',
    about: '장부에 적을 것이 없었다. 오델은 그 빈칸을 오래 들여다보았다.',
  },
  hact1_lookback: {
    name: '돌아본 계단',
    kind: '1막 결산',
    route: 'hero',
    chapter: 'h04',
    hint: '칼이 무엇인지, 명령이 왜인지 묻는다면.',
    about: '오르는 대신 뒤를 돌아보았다. 헤스는 그런 놈이 오래 가거나, 일찍 간다고 했다.',
  },
  hact1_first: {
    name: '첫 계단',
    kind: '1막 결산',
    route: 'hero',
    chapter: 'h04',
    hint: '어느 쪽으로도 크게 기울지 않는다면.',
    about: '첫 계단에 발을 올렸다. 위가 어디로 이어지는지는 아직 몰랐다.',
  },
  // 용사 2막 결산(hero/act2/tally.ink, 막별/용사2-3막.md 5절)
  hact2_priced: {
    name: '값이 매겨진 계단',
    kind: '2막 결산',
    route: 'hero',
    chapter: 'h08',
    hint: '2막에서, 쓰러뜨리고 받아 내고 판다면.',
    about: '이번엔 셈이 잘 맞았다. 오델의 장부에 빈칸이 하나도 없었다.',
  },
  hact2_stepdown: {
    name: '내려선 계단',
    kind: '2막 결산',
    route: 'hero',
    chapter: 'h08',
    hint: '2막에서, 받은 것보다 내려놓은 것이 많다면.',
    about: '셈이 안 맞는 사람. 이졸데는 그래서 궁금하다고 했다.',
  },
  hact2_shaken: {
    name: '흔들리는 계단',
    kind: '2막 결산',
    route: 'hero',
    chapter: 'h08',
    hint: '2막에서, 장부에 없는 것을 묻는다면.',
    about: '골짜기를 본 놈은 계단을 다르게 센다. 헤스가 그렇게 말했다.',
  },
  hact2_second: {
    name: '두 번째 계단',
    kind: '2막 결산',
    route: 'hero',
    chapter: 'h08',
    hint: '2막에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '다음은 인정식. 두 번째 계단은 아직 셀 수 있었다.',
  },
  // 용사 3막 결산(hero/act3/tally.ink)
  hact3_gold: {
    name: '금빛 계단',
    kind: '3막 결산',
    route: 'hero',
    chapter: 'h12',
    hint: '3막에서, 칼과 명령으로 계단을 오른다면.',
    about: '가슴의 자리를 만졌다. 레온은 부럽다고 했다. 둘 다 웃는 법을 조금 잊었다.',
  },
  hact3_turned: {
    name: '돌아선 계단',
    kind: '3막 결산',
    route: 'hero',
    chapter: 'h12',
    hint: '3막에서, 칼을 거두고 천을 덮는다면.',
    about: '「…너, 그 수레 봤지.」 오토는 그 뒤로 아무 말도 하지 않았다.',
  },
  hact3_scale: {
    name: '저울의 계단',
    kind: '3막 결산',
    route: 'hero',
    chapter: 'h12',
    hint: '3막에서, 죄와 셈과 봉인을 묻는다면.',
    about: '누가 오르고 누가 내려가는지는, 저울을 쥔 손이 정한다.',
  },
  hact3_last: {
    name: '막내의 계단',
    kind: '3막 결산',
    route: 'hero',
    chapter: 'h12',
    hint: '3막에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '전선이다. 막내는 이제 없다. 그날이 생각보다 조용했다.',
  },
};
