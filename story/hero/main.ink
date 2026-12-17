// 용사 루트 — 인간 쪽의 눈(설계서 3.2 ②, 막별/용사1막.md). 주인공은 자플랜 동쪽 변경의 막내 용사 루카.
// 1막 「막내」는 차일 1막 3~5장의 습격 밤을 인간 쪽에서 겪는다. 교차점(종 · 장갑 낀 꼬마 · 광장 · 퇴각)만 원작대로 두고, 그 앞뒤는 게임 오리지널이다.
// 숨은 수치(설계서 4.2): hand 손(+ 살려 줌 / - 증표를 위해 벰), king 왕(+ 묻는다 / - 따른다), names 이름(쓰러뜨린 이의 이름을 아는가)
// 숫자로 보이는 것(설계서 6.14 「숫자는 막사에서」): 증표 · 레벨 · 스킬 · 3국 평판. 막사(@barracks)가 읽고 고친다(game/hero.ts). 평판은 대본만 움직인다.
// 대본 약속: 로직에 방문 횟수를 쓰지 않고 변수(vh_…)를 쓴다(테스트가 같은 상태를 합쳐 셀 수 있게).
INCLUDE act1/h01.ink
INCLUDE act1/h02.ink
INCLUDE act1/h03.ink
INCLUDE act1/h04.ink
INCLUDE act1/tally.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 다른 눈을 본 뒤에만 보이는 줄(설계서 16.3): 아서 외전을 봤으면 게임이 책장에서 넣는다(routes.ts SHELF_VARS)
VAR seen_arthur = false
// RPG 층(game/hero.ts HERO_VARS · HERO_START): 모은 증표 · 정산한 증표 · 레벨 · 스킬 점수 · 연 스킬(비트 합)
VAR h_tokens = 0
VAR h_settled = 0
VAR h_level = 1
VAR h_sp = 1
VAR h_skills = 0
// 3국 평판(자플랜 · 카르소 · 벨류엔). 시작은 고향의 자플랜 1
VAR rep_z = 1
VAR rep_k = 0
VAR rep_b = 0
// 동료 인연(뒤 막의 배신 · 이탈 조건, 막별/용사1막.md 7.2). 1막 대본은 더하기만 하고 읽지 않는다
VAR bond_leon = 0
VAR bond_hess = 0
VAR bond_odel = 0
// 출정 전 의뢰: 1 = 게르트(자플랜) · 2 = 헤스(카르소) · 3 = 오델(벨류엔)
VAR quest = 0
// 전투 결과(battle/maps.ts H01 ~ H04). H02 · H03 은 1 + 벤 수
VAR hb01 = 0
VAR hb02 = 0
VAR hb03 = 0
VAR hb04 = 0
// 작은 선택
VAR flag = 0
VAR scouts = 0
VAR asked_blade = false
VAR fire = 0
VAR ledger = 0
// 큰 선택 CH1 「물러나는 길의 늙은 전사」: 1 = 벤다 · 2 = 막아선다 · 3 = 비켜선다
VAR hc1 = 0
VAR asked_sern = false
// 여정 지도 JH02 · 사건 카드(묶음 raid)
VAR jh02 = "fort"
VAR vh_creek = false
VAR vh_tower = false
VAR vh_hut = false
VAR vh_sentries = false
VAR cardh_creek = -1
VAR cardh_hut = -1
// 1막 결산(act1/tally.ink): hact1_blood · hact1_unclimbed · hact1_lookback · hact1_first
VAR hact1 = ""

-> h01
