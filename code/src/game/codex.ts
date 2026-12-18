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
  // 3막 후반 · 외전 그르 · 용사 2 · 3막(막별/3막후반.md 9절 · 용사2-3막.md 9절)
  { id: 'beno', name: '베노', about: '서쪽 정제 마을의 인부. 잿빛 기침, 손목의 검은 모루 쇠 팔찌. 원망 없는 눈으로 도가니를 가리켰다.', where: '만약 · 등에 업은 사람 / 용사 8장' },
  { id: 'bask', name: '바스크', about: '행렬에서 버려진 늙은 마족. 「잊지만 말아 주게.」', where: '42장 · 도랑' },
  { id: 'karak', name: '카락', about: '돌산 오크의 늙은 전쟁 우두머리. 부러진 송곳니. 여덟 해 전, 인간의 마을에도 불을 놓으라 했다.', where: '그르 외전 / 용사 10장' },
  { id: 'urga', name: '우르가', about: '그르의 동생. 불탄 목책 옆에서 칠이 벗겨진 갑옷의 젊은 인간과 마주쳤다. 그 뒤는 연기가 가렸다.', where: '그르 외전' },
  { id: 'isolde', name: '이졸데', about: '벨류엔의 손님 용사. 굵게 땋은 금발, 금빛 저울. 「싸움은 셈이 맞을 때만 해요.」', where: '용사 6장' },
  { id: 'maren', name: '마렌', about: '성역 원로회의 서기. 「기록되지 않은 증표는, 없는 증표예요.」', where: '용사 5장' },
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
  // 3막 후반 · 외전 그르(막별/3막후반.md 9절)
  { id: 'refinery', title: '정제 마을과 도가니', text: '창끝이 안쪽을 향한 목책. 회색 돌을 부수고 끓여 잿빛만 걸러 낸다. 손바닥만 한 도가니 하나로 무기 수십 자루. 일하는 이들은 조금씩 무너진다.', chapter: 'ch32' },
  { id: 'borrowed_face', title: '빌려 온 얼굴', text: '아서가 옛 용사의 걸음과 말투를 걸칠 때. 어디서든 문을 열어 주던 그 얼굴이, 이제는 표식이 되어 간다.', chapter: 'ch34' },
  { id: 'belluen', title: '벨류엔', text: '마법과 돈의 나라. 흰 첨탑과 색유리, 빛의 기둥이 사람인지 아닌지를 살피는 성문. 물 나가는 구멍에는 마법을 쓰지 않는다.', chapter: 'ch36' },
  { id: 'revnen', title: '레브넨 상회', text: '흰 탑 아래 상인 조합 구역. 카르소의 쇠붙이를 들여와 값을 매겨 용사들에게 넘긴다. 원로회의 돈을 굴리는 손.', chapter: 'ch36' },
  { id: 'wet_order', title: '젖은 지시서', text: '「카르소발, 특급, 봉인.」 물건 이름은 없고, 수량과 값과 목적지만은 또렷하다.', chapter: 'ch38' },
  { id: 'ring', title: '은신 반지', text: '샘의 주인집에서 내려온 보물. 끼면 세상이 한 겹 얇아지듯 모습이 사라진다. 쓸수록 다시 끼고 싶어진다.', chapter: 'ch38' },
  { id: 'alloy', title: '사멸정 합금', text: '회색 돌에서 걸러 낸 잿빛을 섞어 벼린 칼. 그 상처는 낫지 않는다. 다만 정면으로 부딪히는 충격에는 무른 쇠다.', chapter: 'ch42' },
  { id: 'dwarf_stone', title: '맞물린 돌쌓기', text: '회반죽 한 줌 없이 아귀만 맞춰 쌓은 드워프의 돌담. 돌 하나가 나머지를 다 붙들고 있다. 그 하나를 빼면 무너진다.', chapter: 'ch44' },
  { id: 'rear_camp', title: '자플랜 뒤란', text: '싸움을 잘하는 게 아니라, 싸움을 굶기지 않는 나라. 수백 명분의 취사 연기, 끝없는 짐수레, 그리고 뒤편의 우리.', chapter: 'ch46' },
  { id: 'trophy_cage', title: '자랑거리 창고', text: '살려서 가둬 둔 포로는 인정식마다 끌려 나가는 살아 있는 증표다. 우리는 감옥이면서, 전공을 쟁여 두는 선반이다.', chapter: 'ch48' },
  { id: 'stone_taboo', title: '돌산의 금기', text: '돌산의 오크는 붉은 흙으로 둘레를 그린 잿빛 바위를 파지 않는다. 그 둘레에는 풀이 자라지 않는다. 인간은 그 돌을 노리고 말뚝을 박았다.', chapter: 'gr_g1' },
  // 용사 2 · 3막(막별/용사2-3막.md 9절)
  { id: 'clerk_hall', title: '성역 서기실', text: '증표를 내려놓고 장부에 이름을 올리는 곳. 어느 나라의 이름으로 올리느냐에 따라, 그 계단이 누구의 것이 되는지가 정해진다.', chapter: 'h05' },
  { id: 'guest_hero', title: '손님 용사', text: '다른 나라에서 와 파티에 섞이는 용사. 함께 싸우지만, 저울이 기울면 등을 돌리기도 한다.', chapter: 'h06' },
  { id: 'golden_badge', title: '황금 표식', text: '인정식에서 가슴에 달아 주는 둥근 표식. 다는 순간 기운이 달라진다. 받지 못한 이의 가슴은 그 자리만 비어 보인다.', chapter: 'h09' },
  { id: 'old_mine', title: '돌산의 옛 갱도', text: '인간이 파다가 버린 굴. 쫓겨난 오크들이 마지막 둥지로 삼았다. 굴 어귀의 바위에 잿빛 얼룩이 스며 있다.', chapter: 'h10' },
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
