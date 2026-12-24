import arthurJson from '../../../story/arthur/main.ink';
import baldricJson from '../../../story/baldric/main.ink';
import chailJson from '../../../story/chail/main.ink';
import dwikJson from '../../../story/dwik/main.ink';
import eirisJson from '../../../story/eiris/main.ink';
import grJson from '../../../story/gr/main.ink';
import heroJson from '../../../story/hero/main.ink';
import kardanJson from '../../../story/kardan/main.ink';
import maouJson from '../../../story/maou/main.ink';
import samJson from '../../../story/sam/main.ink';
import soenJson from '../../../story/soen/main.ink';
import teoJson from '../../../story/teo/main.ink';
import { HEEDED_VALUES } from '../minigame/camp';

/** 루트(주인공)와 장 목록. 대본은 story/<루트>/main.ink 하나에 장 파일들이 INCLUDE 로 이어진다. */
export type RouteId = 'chail' | 'arthur' | 'maou' | 'hero' | 'soen' | 'kardan' | 'gr' | 'sam' | 'dwik' | 'eiris' | 'baldric' | 'teo';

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
  chail: { id: 'chail', name: '차일', protagonist: 'chail', json: chailJson, first: 'ch01', span: '1막 「장갑」 · 2막 「다섯의 그림자」 · 3막 「강해지는 길」 · 4막 「더 큰 손」 · 5막 「왕이 아닌 손」 · 6막 「일하는 손」' },
  // 아서는 외전(결정 2026-12-12): 차일 일행과 만나기 전의 이야기. 인간 본편 주인공은 새 용사(설계서 3.2)
  arthur: { id: 'arthur', name: '아서', protagonist: 'arthur', json: arthurJson, first: 'arthur_p', span: '아서 외전 「첫 증표」', side: true },
  // 마왕 본편(설계/마왕루트_뼈대.md): 프롤로그는 결산이 붙은 막, 지금 시대 1 ~ 5막(M7) · 6막(M8, 막별/마왕6막.md)
  maou: { id: 'maou', name: '마왕', protagonist: 'maou', json: maouJson, first: 'maou_p1', span: '프롤로그 「왕이 홀로 선 밤」 · 1막 「변경의 노래」 · 2막 「북쪽 문」 · 3막 「사슬의 광장」 · 4막 「흩어진 이들」 · 5막 「거울」 · 6막 「홀로 선 밤」' },
  // 인간 본편(설계서 3.2 ②, 막별/용사1막.md): 1막 습격 파티의 막내. 이야기 위에 얹는 전술 RPG(6.14)
  hero: { id: 'hero', name: '루카', protagonist: 'luka', json: heroJson, first: 'h01', span: '용사 1막 「막내」 · 2막 「증표의 값」 · 3막 「세 나라의 저울」 · 4막 「톱니바퀴」 · 5막 「방벽」 · 6막 「마지막 밤」' },
  // 외전 둘(막별/3막전반.md 6 · 7절): 소엔은 차일 1막을 끝내면, 카르단은 본편 20장을 끝내면 이름의 벽 아래 줄에 새겨진다
  soen: { id: 'soen', name: '소엔', protagonist: 'soen', json: soenJson, first: 'soen_s1', span: '소엔 외전 「흐름을 거스르는 것」', side: true },
  kardan: { id: 'kardan', name: '카르단', protagonist: 'kardan', json: kardanJson, first: 'kardan_k1', span: '카르단 외전 「사슬」', side: true },
  // 그르 외전(막별/3막후반.md 6절): 본편 24장 「오크의 숲」을 끝내면 이름의 벽 아래 줄에 새겨진다
  gr: { id: 'gr', name: '그르', protagonist: 'gr', json: grJson, first: 'gr_g1', span: '그르 외전 「돌산의 북」', side: true },
  // 외전 셋(막별/4막.md 7절): 본편 17장(2막 결산)을 끝내면 이름의 벽 아래 줄에 새겨진다
  sam: { id: 'sam', name: '샘', protagonist: 'sam', json: samJson, first: 'sam_s1', span: '샘 외전 「반지와 정원」', side: true },
  dwik: { id: 'dwik', name: '드위크', protagonist: 'dwik', json: dwikJson, first: 'dwik_d1', span: '드위크 외전 「다섯의 이름」', side: true },
  eiris: { id: 'eiris', name: '에이리스', protagonist: 'eiris', json: eirisJson, first: 'eiris_e1', span: '에이리스 외전 「숲을 나서지 않은 날」', side: true },
  // 외전 둘(막별/6막.md 8절): 본편 85장을 끝내면 이름의 벽 아래 줄에 새겨진다
  baldric: { id: 'baldric', name: '발데릭', protagonist: 'baldric', json: baldricJson, first: 'bal_b1', span: '발데릭 외전 「무너지지 않는 목」', side: true },
  teo: { id: 'teo', name: '테오', protagonist: 'teo', json: teoJson, first: 'teo_t1', span: '테오 외전 「형제의 이름」', side: true },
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
    // M6: 외전 샘 · 드위크 · 에이리스 · 용사 14장 · 용사 16장(막별/4막.md 8절)
    { name: 'seen_sam', cleared: 'sam_s2' },
    { name: 'seen_dwik', cleared: 'dwik_d2' },
    { name: 'seen_eiris', cleared: 'eiris_e2' },
    { name: 'seen_h14', cleared: 'h14' },
    { name: 'seen_h16', cleared: 'h16' },
    // M7: 마왕 13장 · 마왕 6장(막별/5막.md 10절)
    { name: 'seen_mo13', cleared: 'mo13' },
    { name: 'seen_mo06', cleared: 'mo06' },
    // M8: 외전 발데릭 · 테오 · 용사 21장 · 세 루트의 마지막 밤(막별/6막.md 11절, 결말.md 7절)
    { name: 'seen_baldric', cleared: 'bal_b2' },
    { name: 'seen_teo', cleared: 'teo_t2' },
    { name: 'seen_h21', cleared: 'h21' },
    { name: 'seen_h24', cleared: 'h24' },
    { name: 'seen_mo19', cleared: 'mo19' },
  ],
  arthur: [],
  // 차일 77장을 본 사람만: 그 아이가 명부 앞에서 무엇을 중얼거렸는지(막별/5막.md 10절) · 마지막 밤의 다른 두 눈(결말.md 7절)
  maou: [
    { name: 'seen_ch77', cleared: 'ch77' },
    { name: 'seen_ch95', cleared: 'ch95' },
    { name: 'seen_h24', cleared: 'h24' },
  ],
  // 아서 외전을 본 사람만: 우두머리가 그 「우두머리」라는 것을 알아본다(막별/용사1막.md 3절). 그르 외전을 본 사람만: 10장 그르의 화상 · 마지막 밤의 다른 두 눈
  hero: [
    { name: 'seen_arthur', cleared: 'arthur_p' },
    { name: 'seen_gr', cleared: 'gr_g2' },
    { name: 'seen_ch95', cleared: 'ch95' },
    { name: 'seen_mo19', cleared: 'mo19' },
  ],
  soen: [],
  kardan: [],
  // 아서 외전을 본 사람만: 목책 앞에서 망설이던 젊은 인간
  gr: [{ name: 'seen_arthur', cleared: 'arthur_p' }],
  // 그르 외전을 본 사람만: 다리를 다친 오크가 북을 치던 그 오크라는 것을 안다 · 아서 외전을 본 사람만: 목책 앞의 젊은 인간
  sam: [
    { name: 'seen_gr', cleared: 'gr_g2' },
    { name: 'seen_arthur', cleared: 'arthur_p' },
  ],
  dwik: [],
  // 샘 외전을 본 사람만: 늪의 호빗이 왜 혼자인지 안다
  eiris: [{ name: 'seen_sam', cleared: 'sam_s2' }],
  baldric: [],
  teo: [],
};

/**
 * 접은 값(결말.md 2절): 게임이 누적값(손 · 왕 · 인연)과 책장으로 계산해 대본에 넣는 참/거짓(story/derived.ts).
 * 책장 변수처럼 이야기를 열 때와 장이 시작될 때마다 다시 넣고, 탐색 테스트는 그 값을 읽는 장에서 참 · 거짓으로 갈라 본다.
 * 대본은 이 값을 장(매듭) 안에서만 읽는다(장이 아닌 매듭에서 읽으면 탐색이 처음부터 갈라진다).
 */
export const DERIVED_VARS: Record<RouteId, string[]> = {
  chail: ['elect', 'bonds_ok', 'true_ready'],
  hero: ['truce', 'weak_hand'],
  maou: ['can_let_go', 'unrest', 'uprising'],
  arthur: [],
  soen: [],
  kardan: [],
  gr: [],
  sam: [],
  dwik: [],
  eiris: [],
  baldric: [],
  teo: [],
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
  ch17: { route: 'chail', act: '2막 · 다섯의 그림자', title: '17장. 다섯이 걷는 길', original: true, unlocks: ['sam', 'dwik', 'eiris'] },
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
  // 4막 「더 큰 손」(막별/4막.md 2절)
  ch50: { route: 'chail', act: '4막 · 더 큰 손', title: '50장. 오래 묵은 빚', original: true },
  ch52: { route: 'chail', act: '4막 · 더 큰 손', title: '52장. 재를 밟는 길', original: true },
  ch54: { route: 'chail', act: '4막 · 더 큰 손', title: '54장. 굶기지 않는 나라', original: true },
  ch56: { route: 'chail', act: '4막 · 더 큰 손', title: '56장. 눈 없이 걷는 것', original: true },
  ch58: { route: 'chail', act: '4막 · 더 큰 손', title: '58장. 낫지 않던 상처의 이름', original: true },
  ch60: { route: 'chail', act: '4막 · 더 큰 손', title: '60장. 물러설 수 없는 자리', original: true },
  ch62: { route: 'chail', act: '4막 · 더 큰 손', title: '62장. 가장 약한 손이 여는 문', original: true },
  ch62b: { route: 'chail', act: '4막 · 더 큰 손 · 만약', title: '만약. 쏟아부은 성벽', detour: { from: 'ch62', to: 'ch64' } },
  ch64: { route: 'chail', act: '4막 · 더 큰 손', title: '64장. 여섯으로는 닿지 않는', original: true },
  ch66: { route: 'chail', act: '4막 · 더 큰 손', title: '66장. 더 큰 손을 향해', original: true },
  ch66b: { route: 'chail', act: '4막 · 더 큰 손 · 만약', title: '만약. 왕 없는 강', detour: { from: 'ch66', to: 'act4_tally' } },
  // 5막 「왕이 아닌 손」(막별/5막.md 2절): 원작 14장 → 6장 + 우회 갈래 둘
  ch67: { route: 'chail', act: '5막 · 왕이 아닌 손', title: '67장. 북으로 난 길', original: true },
  ch69: { route: 'chail', act: '5막 · 왕이 아닌 손', title: '69장. 흩어진 문들', original: true },
  ch73: { route: 'chail', act: '5막 · 왕이 아닌 손', title: '73장. 모르한의 문', original: true },
  ch75: { route: 'chail', act: '5막 · 왕이 아닌 손', title: '75장. 같은 문양', original: true },
  ch77: { route: 'chail', act: '5막 · 왕이 아닌 손', title: '77장. 린덴차인', original: true },
  ch77b: { route: 'chail', act: '5막 · 왕이 아닌 손 · 만약', title: '만약. 옥좌 앞의 명부', detour: { from: 'ch77', to: 'ch79' } },
  ch77c: { route: 'chail', act: '5막 · 왕이 아닌 손 · 만약', title: '만약. 왕의 손', detour: { from: 'ch77', to: 'ch79' } },
  ch79: { route: 'chail', act: '5막 · 왕이 아닌 손', title: '79장. 복종하지 않는 무리', original: true },
  // 6막(막별/6막.md 2절): 원작 2 ~ 3장을 게임 1장으로. 85장을 끝내면 외전 발데릭 · 테오가 새겨진다
  ch81: { route: 'chail', act: '6막 · 일하는 손', title: '81장. 이름을 부르는 자리', original: true },
  ch83: { route: 'chail', act: '6막 · 일하는 손', title: '83장. 흩어진 손을 부르다', original: true },
  ch85: { route: 'chail', act: '6막 · 일하는 손', title: '85장. 무너지지 않는 방벽', original: true, unlocks: ['baldric', 'teo'] },
  ch87: { route: 'chail', act: '6막 · 일하는 손', title: '87장. 첫 함성', original: true },
  ch88: { route: 'chail', act: '6막 · 일하는 손', title: '88장. 양날의 진군', original: true },
  ch88b: { route: 'chail', act: '6막 · 일하는 손 · 만약', title: '만약. 정면', detour: { from: 'ch88', to: 'ch89' } },
  ch89: { route: 'chail', act: '6막 · 일하는 손', title: '89장. 죽은 자를 눕히는 빛', original: true },
  ch91: { route: 'chail', act: '6막 · 일하는 손', title: '91장. 가장 약한 손의 자리', original: true },
  ch93: { route: 'chail', act: '6막 · 일하는 손', title: '93장. 지워진 이름들', original: true },
  ch95: { route: 'chail', act: '6막 · 일하는 손', title: '95장. 왕이 홀로 서는 밤', original: true },
  ch96: { route: 'chail', act: '6막 · 일하는 손', title: '96장. 왕이라는 자리', original: true },
  ch96b: { route: 'chail', act: '6막 · 일하는 손 · 만약', title: '만약. 새 왕', detour: { from: 'ch96', to: 'ch97' } },
  ch97: { route: 'chail', act: '6막 · 일하는 손', title: '97장. 일하는 손', original: true },
  arthur_p: { route: 'arthur', act: '아서 외전 · 몇 년 전, 자플랜', title: '외전. 첫 증표' },
  maou_p1: { route: 'maou', act: '마왕 · 100여 년 전, 모르한', title: '프롤로그 1. 성벽 위의 밤' },
  maou_p2: { route: 'maou', act: '마왕 · 100여 년 전, 모르한', title: '프롤로그 2. 왕이 홀로 선 밤' },
  // 마왕 1 ~ 4막(막별/마왕1-4막.md 3절): 모두 게임 오리지널. 5막(막별/5막.md 4절)은 원작 73 ~ 80장을 옥좌에서
  mo01: { route: 'maou', act: '마왕 1막 · 변경의 노래', title: '마왕 1장. 백 년 뒤의 노래' },
  mo02: { route: 'maou', act: '마왕 1막 · 변경의 노래', title: '마왕 2장. 불타는 변경' },
  mo03: { route: 'maou', act: '마왕 1막 · 변경의 노래', title: '마왕 3장. 회색 상처' },
  mo04: { route: 'maou', act: '마왕 2막 · 북쪽 문', title: '마왕 4장. 돌산의 연기' },
  mo05: { route: 'maou', act: '마왕 2막 · 북쪽 문', title: '마왕 5장. 갈라진 다리' },
  mo06: { route: 'maou', act: '마왕 2막 · 북쪽 문', title: '마왕 6장. 맹세의 돌' },
  mo07: { route: 'maou', act: '마왕 3막 · 사슬의 광장', title: '마왕 7장. 인정식의 소식' },
  mo08: { route: 'maou', act: '마왕 3막 · 사슬의 광장', title: '마왕 8장. 사슬의 행렬' },
  mo09: { route: 'maou', act: '마왕 3막 · 사슬의 광장', title: '마왕 9장. 광장의 재' },
  mo10: { route: 'maou', act: '마왕 4막 · 흩어진 이들', title: '마왕 10장. 흰 깃발' },
  mo11: { route: 'maou', act: '마왕 4막 · 흩어진 이들', title: '마왕 11장. 눈 없는 것들의 국경' },
  mo12: { route: 'maou', act: '마왕 4막 · 흩어진 이들', title: '마왕 12장. 문 앞의 행렬' },
  mo13: { route: 'maou', act: '마왕 5막 · 거울', title: '마왕 13장. 외성의 아침' },
  mo14: { route: 'maou', act: '마왕 5막 · 거울', title: '마왕 14장. 자애로운 얼굴', original: true },
  mo15: { route: 'maou', act: '마왕 5막 · 거울', title: '마왕 15장. 봉인된 구석' },
  mo16: { route: 'maou', act: '마왕 5막 · 거울', title: '마왕 16장. 닫힌 성문' },
  // 마왕 6막(막별/마왕6막.md 2절): 대회전 동안의 북쪽 국경(창작) · 원작 94 · 95장을 옥좌에서
  mo17: { route: 'maou', act: '마왕 6막 · 홀로 선 밤', title: '마왕 17장. 북쪽 국경' },
  mo18: { route: 'maou', act: '마왕 6막 · 홀로 선 밤', title: '마왕 18장. 돌아오는 이름들', original: true },
  mo19: { route: 'maou', act: '마왕 6막 · 홀로 선 밤', title: '마왕 19장. 왕이 홀로 서는 밤', original: true },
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
  // 용사 4막 「톱니바퀴」(막별/용사4막.md 2절)
  h13: { route: 'hero', act: '용사 4막 · 톱니바퀴', title: '용사 13장. 세 깃발 아래' },
  h14: { route: 'hero', act: '용사 4막 · 톱니바퀴', title: '용사 14장. 서리 낀 수레', original: true },
  h15: { route: 'hero', act: '용사 4막 · 톱니바퀴', title: '용사 15장. 잿빛 칼의 이름' },
  h16: { route: 'hero', act: '용사 4막 · 톱니바퀴', title: '용사 16장. 둑과 문', original: true },
  // 용사 5막 「방벽」(막별/용사5막.md 2절): 원작 교차점 없음 — 6막의 테오 · 핀을 미리 만난다
  h17: { route: 'hero', act: '용사 5막 · 방벽', title: '용사 17장. 방벽의 밑돌' },
  h18: { route: 'hero', act: '용사 5막 · 방벽', title: '용사 18장. 북쪽 고개' },
  h19: { route: 'hero', act: '용사 5막 · 방벽', title: '용사 19장. 형제의 이름' },
  h20: { route: 'hero', act: '용사 5막 · 방벽', title: '용사 20장. 무너지지 않는다는 벽' },
  // 용사 6막 「마지막 밤」(막별/용사6막.md 2절): 원작 85 ~ 95장을 죽은 대열의 뒤에서, 왕 직속 정예 파티에서
  h21: { route: 'hero', act: '용사 6막 · 마지막 밤', title: '용사 21장. 무너지지 않는 방벽', original: true },
  h22: { route: 'hero', act: '용사 6막 · 마지막 밤', title: '용사 22장. 죽은 대열의 뒤' },
  h23: { route: 'hero', act: '용사 6막 · 마지막 밤', title: '용사 23장. 전의가 꺾이는 소리', original: true },
  h24: { route: 'hero', act: '용사 6막 · 마지막 밤', title: '용사 24장. 마지막 밤', original: true },
  soen_s1: { route: 'soen', act: '소엔 외전 · 정령 마을', title: '외전. 내려온 빛' },
  soen_s2: { route: 'soen', act: '소엔 외전 · 숲길', title: '외전. 흐름을 거스르는 것' },
  kardan_k1: { route: 'kardan', act: '카르단 외전 · 개선식', title: '외전. 개선식 다음 날' },
  kardan_k2: { route: 'kardan', act: '카르단 외전 · 숲 너머 마을', title: '외전. 사슬' },
  gr_g1: { route: 'gr', act: '그르 외전 · 여덟 해 전, 돌산', title: '외전. 불의 밤' },
  gr_g2: { route: 'gr', act: '그르 외전 · 숲 어귀', title: '외전. 돌산의 북' },
  // 외전 셋(막별/4막.md 7절): 본편 17장(2막 결산)을 끝내면 이름의 벽 아래 줄에 새겨진다
  sam_s1: { route: 'sam', act: '샘 외전 · 호빗 마을', title: '외전. 정원의 아침' },
  sam_s2: { route: 'sam', act: '샘 외전 · 숲 어귀', title: '외전. 서른 걸음' },
  dwik_d1: { route: 'dwik', act: '드위크 외전 · 드워프 도시의 변두리', title: '외전. 여섯이 떠나던 날' },
  dwik_d2: { route: 'dwik', act: '드위크 외전 · 인간이 파 들어간 갱도', title: '외전. 광맥을 읽는 자' },
  eiris_e1: { route: 'eiris', act: '에이리스 외전 · 엘프 숲의 가장자리', title: '외전. 검은 연기' },
  eiris_e2: { route: 'eiris', act: '에이리스 외전 · 숲속의 늪', title: '외전. 늪의 호빗' },
  // 외전 둘(막별/6막.md 8절)
  bal_b1: { route: 'baldric', act: '발데릭 외전 · 3국 진영의 첫 겨울', title: '외전. 장군이라 불리는 자' },
  bal_b2: { route: 'baldric', act: '발데릭 외전 · 방벽의 뒤', title: '외전. 서리 낀 수레' },
  teo_t1: { route: 'teo', act: '테오 외전 · 방벽 위', title: '외전. 첫 돌격' },
  teo_t2: { route: 'teo', act: '테오 외전 · 죽은 대열의 뒤', title: '외전. 물빛 아래' },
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
  /** 막 결산 이름이 들어 있는 대본 변수(@act_end {act1}). 마지막 막은 큰 결말(엔딩 ID)이 들어 있는 변수 */
  result: string;
  /** 다음 막의 첫 장(ink 매듭). 없으면 결산 화면에서 「다음 업데이트에서 이어집니다」 */
  next?: string;
  /** 결산 화면 맨 아래에 붙는 한 줄 */
  note?: string;
  /** 루트의 마지막 막: 결산 대신 최종 엔딩(@final)으로 끝난다(결말.md 1절) */
  final?: boolean;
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
    note: '이름의 벽 아래 줄에 외전 「샘」 · 「드위크」 · 「에이리스」가 새겨졌다.',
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
    next: 'ch50',
  },
  // 4막(막별/4막.md, M6): 동료 이탈은 결산 매듭 앞에 있다(act4/tally.ink). 62 · 66장의 우회 갈래는 64장 · 결산에서 합류한다
  chail4: {
    route: 'chail',
    name: '4막 「더 큰 손」',
    kind: '4막 결산',
    chapters: ['ch50', 'ch52', 'ch54', 'ch56', 'ch58', 'ch60', 'ch62', 'ch62b', 'ch64', 'ch66', 'ch66b'],
    result: 'act4',
    next: 'ch67',
  },
  // 5막(막별/5막.md, M7): 77장의 우회 갈래 둘(ch77b · ch77c)은 79장에서 합류한다
  chail5: {
    route: 'chail',
    name: '5막 「왕이 아닌 손」',
    kind: '5막 결산',
    chapters: ['ch67', 'ch69', 'ch73', 'ch75', 'ch77', 'ch77b', 'ch77c', 'ch79'],
    result: 'act5',
    next: 'ch81',
  },
  // 6막(막별/6막.md, M8): 결산 대신 최종 엔딩. 88 · 96장의 우회 갈래는 89 · 97장에서 합류한다
  chail6: {
    route: 'chail',
    name: '6막 「일하는 손」',
    kind: '최종 엔딩',
    chapters: ['ch81', 'ch83', 'ch85', 'ch87', 'ch88', 'ch88b', 'ch89', 'ch91', 'ch93', 'ch95', 'ch96', 'ch96b', 'ch97'],
    result: 'act6',
    final: true,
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
    next: 'h13',
  },
  hero4: {
    route: 'hero',
    name: '용사 4막 「톱니바퀴」',
    kind: '4막 결산',
    chapters: ['h13', 'h14', 'h15', 'h16'],
    result: 'hact4',
    next: 'h17',
  },
  hero5: {
    route: 'hero',
    name: '용사 5막 「방벽」',
    kind: '5막 결산',
    chapters: ['h17', 'h18', 'h19', 'h20'],
    result: 'hact5',
    next: 'h21',
  },
  // 용사 6막(막별/용사6막.md): 결산 대신 최종 엔딩 다섯
  hero6: {
    route: 'hero',
    name: '용사 6막 「마지막 밤」',
    kind: '최종 엔딩',
    chapters: ['h21', 'h22', 'h23', 'h24'],
    result: 'hact6',
    final: true,
  },
  // 마왕 루트(막별/마왕1-4막.md · 5막.md 4절): 프롤로그는 결산이 붙은 막. 프롤로그를 끝낸 옛 저장본은 결산 화면의 「다음 막으로」로 지금 시대에 들어간다
  maou0: {
    route: 'maou',
    name: '프롤로그 「왕이 홀로 선 밤」',
    kind: '프롤로그 결산',
    chapters: ['maou_p1', 'maou_p2'],
    result: 'mact0',
    next: 'mo01',
    note: '백 년 뒤, 지금의 모르한으로. 장 사이의 「통치 결재」와 소환 지휘전이 기다린다.',
  },
  maou1: { route: 'maou', name: '마왕 1막 「변경의 노래」', kind: '1막 결산', chapters: ['mo01', 'mo02', 'mo03'], result: 'mact1', next: 'mo04' },
  maou2: { route: 'maou', name: '마왕 2막 「북쪽 문」', kind: '2막 결산', chapters: ['mo04', 'mo05', 'mo06'], result: 'mact2', next: 'mo07' },
  maou3: { route: 'maou', name: '마왕 3막 「사슬의 광장」', kind: '3막 결산', chapters: ['mo07', 'mo08', 'mo09'], result: 'mact3', next: 'mo10' },
  maou4: { route: 'maou', name: '마왕 4막 「흩어진 이들」', kind: '4막 결산', chapters: ['mo10', 'mo11', 'mo12'], result: 'mact4', next: 'mo13' },
  maou5: {
    route: 'maou',
    name: '마왕 5막 「거울」',
    kind: '5막 결산',
    chapters: ['mo13', 'mo14', 'mo15', 'mo16'],
    result: 'mact5',
    next: 'mo17',
  },
  // 마왕 6막(막별/마왕6막.md): 결산 대신 최종 엔딩 셋
  maou6: {
    route: 'maou',
    name: '마왕 6막 「홀로 선 밤」',
    kind: '최종 엔딩',
    chapters: ['mo17', 'mo18', 'mo19'],
    result: 'mact6',
    final: true,
  },
};

export function actOf(chapter: string): ActDef | null {
  return Object.values(ACTS).find((a) => a.chapters.includes(chapter)) ?? null;
}

/**
 * 미니게임(설계서 6.9). scene = 따로 여는 놀이 화면. 말장난(MG02)은 선택지에 붙는 제한 시간(@timed)이라 화면이 없다.
 * results = 0·1·2 결과 이름. 「미니게임 건너뛰기」를 켜면 1(보통)로 처리한다.
 * outs = 결과 말고 대본에 돌려주는 값(`@minigame ID 결과변수 이름=변수`): 나올 수 있는 값들과 건너뛸 때의 값.
 * ins = 대본이 미니게임에 넘기는 값(같은 꼴 `이름=변수`, 변수를 읽기만 하고 되돌려 쓰지 않는다).
 */
export interface MinigameDef {
  name: string;
  how: string;
  scene: string | null;
  results: [string, string, string];
  outs?: Record<string, { values: number[]; skip: number }>;
  ins?: string[];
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
  // 66장 물웅덩이(minigame/cart.ts). ask = 여정에서 이름을 물은 무리(비트 합: 노인 1 · 오크 2 · 엘프 4 · 드워프 8) — 그 무리의 조각은 성한지 미리 안다
  MG06: {
    name: '수레 맞추기',
    how: '부서진 수레 넷에서 성한 조각을 골라 빈 수레에 맞추고, 이음매를 알맞은 힘으로 여민다. 금 간 조각은 길게 눌러 두드려 봐야 안다',
    scene: 'Cart',
    results: ['몇 걸음 만에 삐걱', '금 하나를 안고 굴렀다', '덜컹 소리 하나 없이'],
    ins: ['ask'],
  },
  // 81장 피란 행렬(minigame/names.ts). 실패가 없다
  MG07: {
    name: '이름 부르기',
    how: '행렬 여덟의 이름을 듣고, 자리가 바뀐 뒤 불리는 이름의 주인을 찾는다',
    scene: 'Names',
    results: ['얼굴만 남았다', '몇 이름이 엇갈렸다', '모두 제 이름으로'],
  },
  // 38장 젖은 지시서 · 용사 5장 서기의 장부(minigame/ledger.ts). 결과는 그 장의 한두 줄만 바꾼다
  MG08: {
    name: '장부 읽기',
    how: '장부 열 줄에서 틀린 세 줄을 짚는다. 번진 칸은 길게 눌러 읽고, 맞는 줄을 세 번 짚으면 들킨다',
    scene: 'Ledger',
    results: ['다 읽지 못했다', '한두 줄을 짚었다', '세 줄을 모두 짚었다'],
  },
  // 마왕 5막 외성(minigame/gate.ts). grey = 회색 마족을 셈 밖에 두어 들여보냈나(1)
  MG09: {
    name: '결계 긋기',
    how: '외성 문으로 오는 이들을 손가락으로 둘러 그어 셈에 넣는다. 셈 밖의 정찰병은 결계를 지나가고, 많이 셀수록 결계가 얇아진다',
    scene: 'Gate',
    results: ['찢어졌다', '버텼지만 얇았다', '넉넉히 버텼다'],
    outs: { grey: { values: [0, 1], skip: 1 } },
  },
  // 97장 경계의 숲(minigame/forest.ts). 실패 · 제한 시간이 없다. 결과는 「그 뒤의 일」의 「세상」 한 줄만 바꾼다(story/after.ts)
  MG10: {
    name: '경계에 심는 숲',
    how: '네 손이 건넨 묘목을 맞는 땅에 심어, 두 세상 사이를 잇는 그늘 길을 낸다',
    scene: 'Forest',
    results: ['듬성듬성한 숲', '이어진 그늘 길', '네 손이 함께 심은 숲'],
  },
};

/**
 * 결말(설계서 4.1 · 4.4).
 *  - 막 결산: 막 끝에서 쌓인 손 · 왕 수치로 정해지는 마지막 장면(act1/tally.ink, @act_end). 프린세스 메이커의 연말 평가처럼 여럿 중 하나를 본다.
 *  - 이른 엔딩: 우회 갈래에서 돌아갈 기회를 한 번 더 거절했을 때만(@ending).
 *  - 최종 엔딩 · 진엔딩: 루트의 마지막 막 끝의 큰 결말(@final, 결말.md). 뒤에 「그 뒤의 일」 · 「걸어온 길」이 붙는다.
 * chapter = 돌아가기용 분기점(그 장의 큰 선택 직전). hint = 아직 못 본 결말의 한 줄 힌트. cg = 엔딩 화면 뒤 그림.
 */
export type EndingKind = `${number}막 결산` | `${number}막 전반 결산` | '프롤로그 결산' | '이른 엔딩' | '최종 엔딩' | '진엔딩';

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
  // 4막 결산(act4/tally.ink, 막별/4막.md 5절)
  act4_gather: {
    name: '모으는 손',
    kind: '4막 결산',
    route: 'chail',
    chapter: 'ch66',
    hint: '4막에서, 흩어진 것을 보면 그냥 지나치지 않는다면.',
    about: '바퀴도, 축도, 사람도. 차일 손은 흩어진 걸 보면 가만히 못 있다고, 소엔이 말했다.',
  },
  act4_pour: {
    name: '쏟아붓는 손',
    kind: '4막 결산',
    route: 'chail',
    chapter: 'ch66',
    hint: '4막에서, 부수고 쏟아붓는 쪽으로 손이 먼저 나간다면.',
    about: '쏟아붓는 건 한 번이다. 그 아래 깔린 게 누군지는, 두고두고 남는다.',
  },
  act4_count: {
    name: '톱니를 세는 손',
    kind: '4막 결산',
    route: 'chail',
    chapter: 'ch66',
    hint: '4막에서, 저 나라의 톱니를 하나하나 세어 본다면.',
    about: '세 깃발, 회수반, 발데릭. 아서는 그 톱니의 맨 위를 말하려다, 끝내 말하지 못했다.',
  },
  act4_work: {
    name: '일손',
    kind: '4막 결산',
    route: 'chail',
    chapter: 'ch66',
    hint: '4막에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '헤라클레스는 빼고. 일손, 그게 제일 차일 같다고 했다.',
  },
  risen_heap: {
    name: '되일어선 병사들',
    kind: '이른 엔딩',
    route: 'chail',
    chapter: 'ch62b',
    cg: 'cg.end_risen',
    hint: '62장에서 성벽을 쏟아붓고, 회수반이 거두러 온 밤에도 돌아선다면.',
    about: '그 갑옷에는 콩 가마니의 낟알이 박혀 있었다. 쏟아부은 손은, 그 밤 저들의 톱니가 되었다.',
  },
  scattered_river: {
    name: '흩어진 강',
    kind: '이른 엔딩',
    route: 'chail',
    chapter: 'ch66b',
    cg: 'cg.end_river',
    hint: '66장에서 흩어진 이들부터 모으고, 부를 이름 없이 그대로 간다면.',
    about: '왕 없는 행렬은 사흘을 버텼다. 부를 이름이 없는 손들은, 쫓겨날 때에만 한 줄로 걸었다.',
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
  // 용사 4막 결산(hero/act4/tally.ink, 막별/용사4막.md 4절)
  hact4_ash: {
    name: '잿빛 계단',
    kind: '4막 결산',
    route: 'hero',
    chapter: 'h16',
    hint: '4막에서, 명령과 잿빛 칼 쪽으로 손이 기운다면.',
    about: '계단은 명령으로 오른다. 너는 잘 올랐다. 발데릭이 그렇게 말했다.',
  },
  hact4_buried: {
    name: '묻은 계단',
    kind: '4막 결산',
    route: 'hero',
    chapter: 'h16',
    hint: '4막에서, 무너질 자리에서 사람을 끌어낸다면.',
    about: '…셋이다. 장부엔 없지만. 오토가 둑에서 끌어낸 이들의 이름을 셌다.',
  },
  hact4_gears: {
    name: '톱니를 본 계단',
    kind: '4막 결산',
    route: 'hero',
    chapter: 'h16',
    hint: '4막에서, 저 바퀴가 어떻게 도는지 묻는다면.',
    about: '톱니 하나가 자기가 톱니라는 걸 알면, 그 바퀴는 어떻게 될까.',
  },
  hact4_front: {
    name: '전선의 계단',
    kind: '4막 결산',
    route: 'hero',
    chapter: 'h16',
    hint: '4막에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '전선엔 막내도 장부도 없다. 살아 있는 놈과 아닌 놈뿐이다.',
  },
  // 용사 5막 결산(hero/act5/tally.ink, 막별/용사5막.md 4절)
  hact5_dead: {
    name: '죽은 자와 오른 계단',
    kind: '5막 결산',
    route: 'hero',
    chapter: 'h19',
    hint: '5막에서, 죽은 자 곁에 나란히 서라는 명을 따른다면.',
    about: '방벽은 무너지지 않는다. 무너질 것은 처음부터 세우지 않았으니.',
  },
  hact5_brothers: {
    name: '형제를 업은 계단',
    kind: '5막 결산',
    route: 'hero',
    chapter: 'h19',
    hint: '5막에서, 신병 형제의 곁에 선다면.',
    about: '형이 업어 줄 수 있는 날까지만이야. 테오가 핀의 투구 끈을 다시 묶었다.',
  },
  hact5_count: {
    name: '벽을 센 계단',
    kind: '5막 결산',
    route: 'hero',
    chapter: 'h19',
    hint: '5막에서, 벽 안에 든 이름을 센다면.',
    about: '벽돌을 세는 사람은 많아도, 벽 안에 든 이름을 세는 사람은 없다.',
  },
  hact5_wall: {
    name: '방벽의 계단',
    kind: '5막 결산',
    route: 'hero',
    chapter: 'h19',
    hint: '5막에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '벽은 높을수록 안쪽이 안 보이는 법이다.',
  },
  // 차일 5막(act5/tally.ink · act5/endings.ink, 막별/5막.md 5 · 6절)
  act5_link: {
    name: '잇는 손',
    kind: '5막 결산',
    route: 'chail',
    chapter: 'ch77',
    hint: '5막에서, 먼저 나누고 먼저 고마워한다면.',
    about: '차일 손은, 이제 왕 대신 서로를 향한다. 소엔이 그렇게 말했다.',
  },
  act5_close: {
    name: '닫는 손',
    kind: '5막 결산',
    route: 'chail',
    chapter: 'ch77',
    hint: '5막에서, 사슬째 잡아당기고 홀로 짊어진다면.',
    about: '닫는 법을 아는 손이, 열 줄도 알아야지.',
  },
  act5_back: {
    name: '등을 돌린 손',
    kind: '5막 결산',
    route: 'chail',
    chapter: 'ch77',
    hint: '5막에서, 「아래」가 아니라 「곁」이라고 말한다면.',
    about: '왕이 아니라, 모두의 손으로. 산 전체가 성인 그 성에 등을 돌렸다.',
  },
  act5_name: {
    name: '제 이름을 쥔 손',
    kind: '5막 결산',
    route: 'chail',
    chapter: 'ch77',
    hint: '5막에서, 어느 쪽으로도 크게 기울지 않는다면.',
    about: '린덴차인. 그리고 그 옆에, 차일. 지워진 줄은 없었다.',
  },
  king_hand: {
    name: '왕의 손',
    kind: '이른 엔딩',
    route: 'chail',
    chapter: 'ch77c',
    cg: 'cg.end_kinghand',
    hint: '77장에서 아무것도 묻지 않고, 수문 앞의 물빛도 뿌리친다면.',
    about: '성벽 위에서 다섯의 등을 보았다. 백 년 전 그 자리에, 장갑 낀 손 하나가 다시 섰다.',
  },
  // 마왕 루트 결산(maou/main.ink mact0_tally · act*/tally.ink, 막별/마왕1-4막.md 4절 · 5막.md 4절)
  mact0_two: {
    name: '홀로 서지 않은 밤',
    kind: '프롤로그 결산',
    route: 'maou',
    chapter: 'maou_p2',
    hint: '그 밤의 승전가에, 왕 말고 다른 이름도 남긴다면.',
    about: '노래는 조금 길어졌다. 그래도 사람들은, 결국 짧게 불렀다.',
  },
  mact0_alive: {
    name: '살아 돌아온 그림자',
    kind: '프롤로그 결산',
    route: 'maou',
    chapter: 'maou_p1',
    hint: '그 밤, 린덴차인 부부를 선봉의 미끼로 세우지 않는다면.',
    about: '린덴차인 부부는 살아서 성벽에 올라왔다. 노래에는 남지 않았다.',
  },
  mact0_alone: {
    name: '왕이 홀로 선 밤',
    kind: '프롤로그 결산',
    route: 'maou',
    chapter: 'maou_p2',
    hint: '노래가 기억하는 대로.',
    about: '흩어진 종족을 묶는 데에는 이름 하나면 되었다. 지워진 줄들을 세는 이는 없었다.',
  },
  mact1_share: {
    name: '나눠 친 장막',
    kind: '1막 결산',
    route: 'maou',
    chapter: 'mo03',
    hint: '1막에서, 지키는 손을 변경에까지 나눈다면.',
    about: '한 곳을 두껍게 지키던 장막을, 여럿에게 얇게 나누어 쳤다.',
  },
  mact1_press: {
    name: '짓누르는 장막',
    kind: '1막 결산',
    route: 'maou',
    chapter: 'mo03',
    hint: '1막에서, 변경의 허리를 더 굽힌다면.',
    about: '지키는 무게인지 누르는 무게인지, 그 아래 사는 이들은 구별하지 못했다.',
  },
  mact1_lift: {
    name: '걷어 올린 장막',
    kind: '1막 결산',
    route: 'maou',
    chapter: 'mo03',
    hint: '1막에서, 봉해 둔 것을 꺼내고 일손의 몫을 묻는다면.',
    about: '백 년 만에 처음으로, 장막 아래에서 올려다보는 눈들이 보였다.',
  },
  mact1_alone: {
    name: '홀로 친 장막',
    kind: '1막 결산',
    route: 'maou',
    chapter: 'mo03',
    hint: '1막에서, 어느 쪽으로도 기울지 않는다면.',
    about: '백 년 전 그 밤처럼, 왕 하나가 그 모든 무게를 받쳤다.',
  },
  mact2_door: {
    name: '문을 단 장막',
    kind: '2막 결산',
    route: 'maou',
    chapter: 'mo06',
    hint: '2막에서, 쫓겨 온 이들에게 창고를 열고 맹세 없이 품는다면.',
    about: '결계에 문을 다는 왕은 없었다. 이 왕이 처음이었다.',
  },
  mact2_oath: {
    name: '맹세를 받는 장막',
    kind: '2막 결산',
    route: 'maou',
    chapter: 'mo06',
    hint: '2막에서, 날개 아래 서는 자에게 무릎을 요구한다면.',
    about: '맹세한 자만이 장막 아래 섰다. 그 등이 조금씩 굽어 갔다.',
  },
  mact2_low: {
    name: '낮게 친 장막',
    kind: '2막 결산',
    route: 'maou',
    chapter: 'mo06',
    hint: '2막에서, 셈을 넓히고 맹세 없이 품는다면.',
    about: '장막이 천막의 지붕 높이로 내려왔다. 얼굴들이 보였다.',
  },
  mact2_thick: {
    name: '두꺼운 장막',
    kind: '2막 결산',
    route: 'maou',
    chapter: 'mo06',
    hint: '2막에서, 어느 쪽으로도 기울지 않는다면.',
    about: '화살도, 눈도, 바깥의 울음소리도 닿지 않았다.',
  },
  mact3_names: {
    name: '이름을 덮지 않은 장막',
    kind: '3막 결산',
    route: 'maou',
    chapter: 'mo09',
    hint: '3막에서, 늦더라도 손을 보내고 풀려난 이를 먼저 돌본다면.',
    about: '덮으면 잊힌다. 왕은 이름들을 덮지 않았다.',
  },
  mact3_example: {
    name: '본보기의 장막',
    kind: '3막 결산',
    route: 'maou',
    chapter: 'mo09',
    hint: '3막에서, 카르단의 이름을 미움으로 외치게 한다면.',
    about: '아이들은 그 이름 아래에서 칼 쥐는 법을 먼저 배웠다.',
  },
  mact3_gap: {
    name: '틈을 본 장막',
    kind: '3막 결산',
    route: 'maou',
    chapter: 'mo09',
    hint: '3막에서, 셈을 넓히고 카르단을 승전가에 새긴다면.',
    about: '잿빛 칼이 낸 틈으로, 왕이 처음 바깥을 보았다.',
  },
  mact3_sealed: {
    name: '굳게 닫힌 장막',
    kind: '3막 결산',
    route: 'maou',
    chapter: 'mo09',
    hint: '3막에서, 어느 쪽으로도 기울지 않는다면.',
    about: '봉해 둔 것은 봉해 둔 채로. 모르는 편이 지키기 쉬웠다.',
  },
  mact4_column: {
    name: '행렬을 덮은 장막',
    kind: '4막 결산',
    route: 'maou',
    chapter: 'mo12',
    hint: '4막에서, 창고를 백성에게 열고 문 앞의 행렬을 모두 들인다면.',
    about: '행렬도 성이다. 걷는 성.',
  },
  mact4_closed: {
    name: '문을 닫은 장막',
    kind: '4막 결산',
    route: 'maou',
    chapter: 'mo12',
    hint: '4막에서, 문 앞의 행렬에게 문을 닫는다면.',
    about: '두드리던 소리가 그친 뒤에도, 왕의 귀에는 그 소리가 남았다.',
  },
  mact4_thin: {
    name: '얇아진 장막',
    kind: '4막 결산',
    route: 'maou',
    chapter: 'mo12',
    hint: '4막에서, 늙은 신하의 말을 듣고 어린 손까지 센다면.',
    about: '얇은 장막은 많은 것을 튕기지 못한다. 대신 많은 것을 본다.',
  },
  mact4_castle: {
    name: '성만 덮은 장막',
    kind: '4막 결산',
    route: 'maou',
    chapter: 'mo12',
    hint: '4막에서, 어느 쪽으로도 기울지 않는다면.',
    about: '성 안은 따뜻했다. 성 밖의 일은, 성 밖의 일이었다.',
  },
  mact5_open: {
    name: '문을 열어 둔 장막',
    kind: '5막 결산',
    route: 'maou',
    chapter: 'mo15',
    hint: '5막에서, 그 아이를 보내 주고 고개를 드는 일꾼을 그대로 둔다면.',
    about: '열어 둔 문으로 나간 것은, 돌아올 수도 있다.',
  },
  mact5_water: {
    name: '물을 가둔 장막',
    kind: '5막 결산',
    route: 'maou',
    chapter: 'mo15',
    hint: '5막에서, 그 아이에게 「영예로운 소임」을 내린다면.',
    about: '장막은 물을 가두었다. 물은 빠져나갔다.',
  },
  mact5_mirror: {
    name: '거울을 본 장막',
    kind: '5막 결산',
    route: 'maou',
    chapter: 'mo15',
    hint: '5막에서, 늙은 신하가 끝까지 말하게 두고 그 아이에게 직접 말한다면.',
    about: '웃음을 벗은 얼굴. 백 년 전 성벽 위의 그 얼굴이었다.',
  },
  mact5_hidden: {
    name: '얼굴을 감춘 장막',
    kind: '5막 결산',
    route: 'maou',
    chapter: 'mo15',
    hint: '5막에서, 어느 쪽으로도 기울지 않는다면.',
    about: '왕은 그 웃음을 오래 보다가, 거울의 덮개를 다시 덮었다.',
  },
  // ───────── 최종 엔딩(결말.md, M8) ─────────
  // 차일(막별/6막.md 3절): 큰 결말은 C7 에서 갈리고, 「그 뒤의 일」 카드가 붙는다
  work_hands: {
    name: '일하는 손',
    kind: '최종 엔딩',
    route: 'chail',
    chapter: 'ch96',
    cg: 'cg.end_workhands',
    hint: '왕좌 앞에서, 끝까지 일꾼으로 남는다면.',
    about: '무너진 것을 다시 세우는 손. 세상은 그 손을 노래하지 않았지만, 그 손이 세상을 다시 세웠다.',
  },
  all_hands: {
    name: '모두의 손',
    kind: '최종 엔딩',
    route: 'chail',
    chapter: 'ch96',
    cg: 'cg.end_allhands',
    hint: '곁의 동료 과반이 끝까지 곁을 지켰다면, 왕좌 앞에서 다른 말이 하나 더 생긴다.',
    about: '여러 손이 함께 들어 올린 첫 자리. 차일은 잠깐만 앉았다가, 약속대로 내려왔다.',
  },
  new_king: {
    name: '새 왕',
    kind: '최종 엔딩',
    route: 'chail',
    chapter: 'ch96',
    cg: 'cg.end_newking',
    hint: '왕좌 앞에서 「잠깐만」 앉고, 말리는 손까지 뿌리친다면.',
    about: '사람들은 새 노래를 지었다. 백 년 전의 노래와 아주 많이 닮은.',
  },
  no_one_erased: {
    name: '아무도 지워지지 않는',
    kind: '진엔딩',
    route: 'chail',
    chapter: 'ch96',
    cg: 'cg.end_true',
    hint: '세 눈의 끝을 모두 보고, 외전의 열쇠를 모으고, 동료 누구도 소홀히 하지 않았다면.',
    about: '그르의 넓은 등과 브란트의 굽은 등이, 표석 앞에 나란히 섰다. 불러 준 이름이, 이번엔 살아서 대답했다.',
  },
  unfallen_wall: {
    name: '무너지지 않는 방벽',
    kind: '이른 엔딩',
    route: 'chail',
    chapter: 'ch88',
    cg: 'cg.end_wall',
    hint: '대회전에서 정면으로 부수려 하고, 물러설 기회까지 뿌리친다면.',
    about: '방벽은 서 있었다. 그 위에서, 검은 말 위의 장군이 천천히 한 손을 들었다.',
  },
  // 용사(막별/용사6막.md 3절): 누가 왕을 쓰러뜨렸나(HC8) × 창을 내렸나(HC9), 그리고 돌아선 방패
  hero_witness: {
    name: '마지막 밤의 증인',
    kind: '최종 엔딩',
    route: 'hero',
    chapter: 'h24',
    cg: 'cg.end_witness',
    hint: '마지막 밤, 이름 없는 칼이 왕을 스치고 — 창끝 앞의 목소리에 창을 내린다면.',
    about: '망토를 두른 아이 대신, 그 밤의 진짜 이야기를 기억하는 사람이 하나 남았다.',
  },
  hero_champion: {
    name: '영웅 용사',
    kind: '최종 엔딩',
    route: 'hero',
    chapter: 'h24',
    cg: 'cg.end_champion',
    hint: '마지막 밤이 끝나고, 창을 거두지 않는다면.',
    about: '사다리는 계속 높아졌다. 다음 전쟁을 기다리는 장군의 자리까지.',
  },
  hero_endwar: {
    name: '전쟁을 끝낸 손',
    kind: '최종 엔딩',
    route: 'hero',
    chapter: 'h24',
    cg: 'cg.end_endwar',
    hint: '장막이 세지 않는 손으로 왕을 끝내고, 창끝 앞의 목소리에 창을 내린다면.',
    about: '마지막 적을 쓰러뜨린 손이, 그 자리에서 칼을 내려놓았다. 소년병의 손은 더러워지지 않았다.',
  },
  hero_endless: {
    name: '끝나지 않는 토벌',
    kind: '최종 엔딩',
    route: 'hero',
    chapter: 'h24',
    cg: 'cg.end_endless',
    hint: '왕을 직접 끝내고, 창을 거두지 않는다면.',
    about: '왕을 벤 자의 목소리가 세 나라를 움직였다. 마지막에, 모든 종족이 그를 「새 마왕」이라 불렀다.',
  },
  hero_turned: {
    name: '돌아선 방패',
    kind: '최종 엔딩',
    route: 'hero',
    chapter: 'h23',
    cg: 'cg.end_turned',
    hint: '대회전에서 창을 내려놓고 물가로 건너간다면.',
    about: '마지막 밤, 창끝 앞의 넷째 사람. 그 방패는 처음으로 안쪽이 아니라 바깥을 향했다.',
  },
  // 마왕(막별/마왕6막.md 5절): 마지막 밤(MB8)에 그 아이를 보았는가
  maou_alone: {
    name: '왕이 홀로 서는 밤',
    kind: '최종 엔딩',
    route: 'maou',
    chapter: 'mo18',
    cg: 'cg.ch95',
    hint: '노래가 기억하는 대로 — 끝까지, 가장 약한 손을 세지 않는다면.',
    about: '거짓이었던 노래의 제목이, 마지막 밤에 참이 되었다.',
  },
  maou_stepdown: {
    name: '왕이 물러난 밤',
    kind: '최종 엔딩',
    route: 'maou',
    chapter: 'mo18',
    cg: 'cg.end_stepdown',
    hint: '그 밤 미끼를 쓰지 않았고, 오래 내려놓아 왔다면 — 마지막 밤에 그 아이를 보고, 장막을 거둔다면.',
    about: '왕관 대신 지팡이. 다음 날 아침의 첫 자리는, 왕 없이 열렸다.',
  },
  maou_eternal: {
    name: '영원한 왕좌',
    kind: '최종 엔딩',
    route: 'maou',
    chapter: 'mo18',
    cg: 'cg.end_eternal',
    hint: '마지막 밤, 셈에 넣은 그 아이를 짓누른다면.',
    about: '대군은 물러갔고, 왕은 살아남았다. 골목의 이름들이, 다시 지워졌다.',
  },
};
