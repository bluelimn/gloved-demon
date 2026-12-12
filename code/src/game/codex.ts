import type { BgmKey } from '../audio';

/**
 * 모음 화면의 자료(설계서 16.2 · 16.5).
 *  - NAMES: 이름 수첩. 대본의 `@name id` 로 새겨진다(책장, 루트 · 슬롯과 상관없이 쌓임).
 *  - LORE: 사전. 그 장을 끝내면 열린다.
 *  - SONGS: 음악 모음. 한 번 들은 곡만 다시 들을 수 있다.
 * 원작에 없는 인물 · 설명은 게임 오리지널(설계서 15.2: AI 초안, 플레이하며 고친다).
 */
export interface NameEntry {
  id: string;
  name: string;
  /** 누구인지 한 줄 */
  about: string;
  /** 어디서 만났는지 */
  where: string;
}

export const NAMES: NameEntry[] = [
  { id: 'tobi', name: '토비', about: '같은 일꾼. 차일의 말장난을 받아 주는 몇 안 되는 사람.', where: '1장' },
  { id: 'kardan', name: '카르단', about: '개선식의 영웅급 전사. 길을 막은 일꾼에게 장갑을 던져 주었다.', where: '1장' },
  { id: 'nia', name: '니아', about: '불타는 밤, 차일의 목에 매달려 울던 아이.', where: '3장 · 두 번째 종' },
  { id: 'orban', name: '오르반', about: '다리를 다친 노인. 불길 속에서 끌려 나왔다.', where: '3장 · 두 번째 종' },
  { id: 'grab', name: '그라브', about: '늙은 전사. 끌려 나온 뒤 부러진 창을 들고 대피로를 지켰다.', where: '3장 · 두 번째 종' },
  { id: 'twins', name: '토르와 토렌', about: '쌍둥이 형제. 누가 더 크게 우는지도 내기를 했다.', where: '3장 · 두 번째 종' },
  { id: 'mork', name: '모르크', about: '늙은 전사. 다리를 절면서도 차일의 뒤를 따랐다.', where: '3장 · 두 번째 종' },
  { id: 'berk', name: '베르크', about: '절름발이 대장장이. 빚은 쇠로 갚는다.', where: '3장 · 두 번째 종' },
  { id: 'sarai', name: '사라이', about: '키 크고 마른 정령. 손끝의 빛 채찍, 무리를 이끄는 사람.', where: '5장' },
  { id: 'soen', name: '소엔', about: '물과 바람의 정령. 처음으로 차일의 도구를 무기라고 불러 주었다.', where: '5장' },
  { id: 'hashan', name: '하샨', about: '마을에서 창을 가장 잘 쓰는 젊은 전사. 정령들과 함께 떠났다.', where: '만약 · 남은 일꾼' },
  { id: 'dorin', name: '도린', about: '다부진 정령. 서두르지 않는 나무처럼 땅에서 덤불을 키웠다.', where: '7장' },
  { id: 'pei', name: '페이', about: '가장 어린 정령. 머리카락 대신 새와 나비 모양의 그림자.', where: '7장' },
  { id: 'kruk', name: '크룩', about: '오크 숲의 젊은 오크. 아무도 부르지 않을 이름.', where: '아서 외전' },
  { id: 'valen', name: '발렌', about: '전설의 검을 든 인간의 용사. 그 밤, 검이 부러졌다.', where: '마왕 프롤로그' },
  { id: 'linden', name: '린덴차인', about: '인간의 얼굴을 한 정찰 가문의 부부.', where: '마왕 프롤로그' },
];

export interface LoreEntry {
  id: string;
  title: string;
  text: string;
  /** 이 장을 끝내면 열린다 */
  chapter: string;
}

export const LORE: LoreEntry[] = [
  { id: 'glove', title: '장갑', text: '손등에 낯선 문양이 새겨진 투박한 가죽 장갑. 인간 진영에서 되찾아 온 물건인데, 아무도 가져가려 하지 않았다.', chapter: 'ch01' },
  { id: 'ditch', title: '도랑과 할당량', text: '비가 오면 저장고 길이 잠긴다. 아무도 고마워하지 않지만, 안 파면 다들 안다.', chapter: 'ch01' },
  { id: 'bell', title: '청동 종', text: '마을 어귀의 종. 기쁜 날에는 느리고 길게, 위험한 날에는 짧고 다급하게 울린다.', chapter: 'ch03' },
  { id: 'spirits', title: '정령', text: '숲 가장자리의 마족에게도 전해 듣는 이야기 속의 존재. 물과 바람, 나무, 그림자, 빛.', chapter: 'ch03' },
  { id: 'heroes', title: '용사', text: '가슴팍에 문장을 단 인간 전사들. 사자 머리, 불꽃, 세 갈래 창. 변두리를 치러 오기엔 지나치게 잘 차려입었다.', chapter: 'ch04' },
  { id: 'grey', title: '회색 상처', text: '인간의 검에 베인 자리에서 번지는 잿빛 자국. 보통 상처와 반대로, 시간이 갈수록 커진다. 정령의 빛도 듣지 않는다.', chapter: 'ch08' },
  { id: 'spirit_village', title: '정령 마을의 경계', text: '나무껍질이 하얗게 바뀌는 곳. 마족은 들어갈 수 없다는 오래된 약속이 있다.', chapter: 'ch10b' },
  { id: 'grey_roofs', title: '회색 지붕', text: '숲의 끝 너머, 인간들이 세운 마을들. 해마다 숲 쪽으로 조금씩 가까워진다.', chapter: 'ch11' },
  { id: 'token', title: '전공 증표', text: '「정의가 지나간 자리에 남는 발자국.」 증표 하나에 한 계단. 쓰러뜨린 만큼 나온다.', chapter: 'arthur_p' },
  { id: 'valen_house', title: '발렌 가문', text: '자플랜의 이름난 용사 가문. 저택의 긴 회랑에 부러진 검 하나가 걸려 있다.', chapter: 'arthur_p' },
  { id: 'morhan', title: '모르한', text: '마족의 성. 백여 년 전, 그 서문 앞에 인간의 대군이 왔다.', chapter: 'maou_p1' },
  { id: 'song', title: '「왕이 홀로 선 밤」', text: '마족이라면 누구나 아는 노래. 노래는 짧아야 오래 불린다.', chapter: 'maou_p2' },
];

export const SONGS: Record<BgmKey, { title: string; where: string }> = {
  title: { title: '손의 동기', where: '타이틀' },
  village: { title: '도랑 옆의 오후', where: '마을' },
  journey: { title: '다섯 개의 그림자', where: '여정' },
  tension: { title: '두 번째 종', where: '긴장' },
  battle: { title: '곡괭이와 밧줄', where: '전투' },
  sad: { title: '세 개의 무덤', where: '슬픔' },
  maou: { title: '왕이 홀로 선 밤', where: '마왕' },
  ending: { title: '숲의 끝에서', where: '엔딩' },
};

export function isNameId(id: string): boolean {
  return NAMES.some((n) => n.id === id);
}
