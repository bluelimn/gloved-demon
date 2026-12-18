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
  { id: 'dwik', name: '드위크', about: '여섯 중 홀로 남은 드워프. 도끼보다 무거운 것을 짊어지고 걷는다.', where: '14장' },
  { id: 'hag', name: '하그', about: '드워프 부대장. 방패를 든 자. 마지막까지 앞에 섰다.', where: '14장 · 다섯 개의 무덤' },
  { id: 'marde', name: '마르데', about: '광맥을 읽는 드워프 학자. 그 광맥을 캐서는 안 된다고 한 사람.', where: '14장 · 다섯 개의 무덤' },
  { id: 'skal', name: '스칼', about: '쌍도끼를 쓰던 드워프. 웃음소리가 돌벽에 오래 울렸다고 한다.', where: '14장 · 다섯 개의 무덤' },
  { id: 'tun', name: '툰', about: '가장 어린 드워프. 드위크와 같은 마을에서 자랐다.', where: '14장 · 다섯 개의 무덤' },
  { id: 'kvel', name: '크벨', about: '드워프 정찰병. 땅 위의 길을 가장 잘 알았다.', where: '14장 · 다섯 개의 무덤' },
  { id: 'roi', name: '로이', about: '도렌하튼 장터에서 엄마를 잃어버린 아이. 망토 쓴 손을 겁내지 않았다.', where: '15장 · 사건 카드' },
  { id: 'eiris', name: '에이리스', about: '또렷한 목소리의 엘프. 철을 녹이는 인간들의 연기를 쫓아 숲을 나왔다.', where: '16장' },
  { id: 'sam', name: '샘', about: '맨발의 호빗. 무엇이든 묻고, 무엇이든 자루에 담는다.', where: '16장' },
  // 용사 1막(게임 오리지널, 막별/용사1막.md 10절)
  { id: 'gert', name: '게르트', about: '습격 파티의 우두머리. 「증표 하나에 한 계단.」 칼 얘기는 없던 것으로 한다.', where: '용사 1장' },
  { id: 'leon', name: '레온', about: '사자 문장의 용사. 이름난 가문의 아들. 막내가 우러러보는 등.', where: '용사 1장' },
  { id: 'fritz', name: '프리츠', about: '불꽃 문장의 용사. 재미는 짧게 끝낸다고 웃는 사람.', where: '용사 1장' },
  { id: 'otto', name: '오토', about: '세 갈래 창 문장의 용사. 말 대신 증표를 센다.', where: '용사 1장' },
  { id: 'hess', name: '헤스', about: '천으로 감싼 칼을 찬 늙은 사내. 카르소 말씨, 잿빛 기침.', where: '용사 1장' },
  { id: 'odel', name: '오델', about: '금빛 저울 브로치의 마법사. 쓰러뜨린 것을 하나하나 장부에 적는다.', where: '용사 1장' },
  { id: 'sern', name: '세른', about: '물러나는 용사들 앞을 부러진 낫 하나로 막아선 늙은 마족 전사.', where: '용사 4장 · 퇴각로' },
  // 3막 전반 · 외전(막별/3막전반.md 9절)
  { id: 'yan', name: '얀', about: '자플랜 대장간의 견습 아이. 제 몸통만 한 쇳덩이를 끌면서도, 용사가 되고 싶다고 했다.', where: '18장 · 사흘의 준비' },
  { id: 'gr', name: '그르 무라크', about: '베어진 숲의 오크. 흩어진 마을의 마지막 하나. 다리를 절면서도 길을 잃지 않는다.', where: '24장' },
  { id: 'arthur', name: '아서 발렌', about: '발렌 가문의 아들. 표식 없는 낡은 갑옷, 부러진 걸 다시 벼린 검. 「인간이 먼저 시작했다.」', where: '28장' },
  { id: 'bernhard', name: '베른하르트', about: '쌍두 매 깃발 아래의 기사. 「포획, 한 건.」 그날 처음으로 표식을 받았다.', where: '카르단 외전' },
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
  { id: 'dwarf_city', title: '드워프의 땅속 도시', text: '인간이 다른 모두를 밀어낼 때, 드워프는 숨지 않고 땅을 팠다. 인간이 모르는 깊이에 그들의 도시가 있다고 한다.', chapter: 'ch12' },
  { id: 'grey_vein', title: '회색 광맥', text: '드워프의 도시 근처까지 뻗은 깊은 광맥. 드워프 학자들도 손대지 말라고 한 것. 사람을 마르게 하는 회색과 닮았다.', chapter: 'ch14' },
  { id: 'dorenhatten', title: '도렌하튼', text: '자플랜 변경의 마을. 붉은 기와, 낮은 돌담, 빨래가 널린 골목. 차일이 처음 본 「평범한」 인간의 마을.', chapter: 'ch15' },
  { id: 'sanctuary', title: '성역 동맹', text: '자플랜 · 카르소 · 벨류엔 세 나라가 함께 만든 무언가. 마족과 「다른 것들」로부터 인간을 지킨다는 명분으로 움직인다고 한다.', chapter: 'ch15' },
  { id: 'licence', title: '용사의 자격증', text: '시장에서 들은 말. 전공을 인정받는 표식인데, 그게 있으면 더 강해진다고들 한다. 마법인지 장비인지는 아무도 모른다.', chapter: 'ch15' },
  { id: 'elf_dwarf', title: '엘프와 드워프', text: '처음 봐도 서로 날을 세운다. 소엔의 말로는 「그게 기본값」. 둘 다 자기 방식이 최고라고 믿는다 — 그게 제일 닮은 점이다.', chapter: 'ch17' },
  // 용사 1막(게임 오리지널)
  { id: 'liben', title: '리벤 마을', text: '자플랜 동쪽 변경의 작은 마을. 루카가 아홉 살 때 오크의 습격으로 불탔다. 멀리 회색 돌산이 보이는 곳.', chapter: 'h01' },
  { id: 'crests', title: '세 나라의 문장', text: '자플랜의 쌍두 매, 카르소의 검은 모루, 벨류엔의 금빛 저울. 한 파티 안에서도 셋은 서로를 곁눈질한다.', chapter: 'h01' },
  { id: 'barracks', title: '막사', text: '증표를 셈하고, 계단을 세고, 다음에 무엇을 배울지 정하는 곳. 숫자는 막사에서, 뜻은 이야기에서.', chapter: 'h01' },
  { id: 'wrapped_blade', title: '천에 감긴 칼', text: '헤스가 한 번도 풀지 않던 칼. 정령의 빛이 그 칼날에 닿자 잿빛으로 흐려졌다. 무엇으로 벼린 것인지 아무도 말하지 않는다.', chapter: 'h04' },
  { id: 'sanctuary_priest', title: '성역의 사제', text: '증표를 내어 주는 사람. 「정의가 지나간 자리에 남는 발자국이다.」 이름 대신 숫자를 부른다.', chapter: 'h04' },
  // 3막 전반(막별/3막전반.md 9절)
  { id: 'zaflan', title: '자플랜 도성', text: '쌍두 매가 양각된 철판의 성문. 같은 모양의 건물, 땅땅 울리는 대장간 거리. 효율을 아름다움보다 앞에 두는 군사 도시.', chapter: 'ch18' },
  { id: 'temple_relief', title: '오래된 신전의 부조', text: '자플랜이 세워지기 전부터 있었다는 신전. 둥글게 이어진 사람들의 형상 한가운데, 장갑 문양과 닮았지만 같지 않은 표식.', chapter: 'ch18' },
  { id: 'ceremony', title: '인정식', text: '해마다 광장에서 용사의 전공을 읽고 황금 표식을 달아 준다. 표식이 달리면 기운이 달라진다. 그해의 마지막 순서는 마족의 영웅 카르단 그라이드였다.', chapter: 'ch20' },
  { id: 'ore_pit', title: '회색 광석과 채굴 구덩이', text: '베어진 숲 한가운데의 거대한 구덩이. 끌려온 인부들이 짙은 회색 돌을 캔다. 그 돌 곁에서는 풀이 시들고, 정령의 빛이 흐려진다.', chapter: 'ch24' },
  { id: 'forge_fury', title: '대장간의 분노', text: '드위크의 도끼 이름. 막 나온 쇠가 아직 뜨거웠고, 그 뜨거움이 분노 같았다고 한다. 엘프는 웃었다.', chapter: 'ch26' },
  { id: 'karso', title: '카르소', text: '제련의 나라. 서쪽 하늘을 덮은 잿빛 연기는 밤낮으로 멈추지 않는다. 도시 안에서는 아무도 회색 돌 얘기를 하지 않는다.', chapter: 'ch30' },
  { id: 'west_valley', title: '서쪽 골짜기', text: '카르소를 지나쳐 서쪽 변방으로 빠지는 짐마차들. 그 골짜기에서 일하던 이들이 돌아오는 걸 본 사람은 거의 없다.', chapter: 'ch30' },
  { id: 'reforged', title: '다시 벼린 검', text: '아서의 검. 한때 제법 이름이 있던 검이 부러졌고, 그 쇠를 녹여 새로 만들었다. 어지간한 철검은 정면으로 부딪치면 이쪽이 부러뜨린다.', chapter: 'ch30' },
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
