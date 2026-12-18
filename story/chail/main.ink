// 차일 루트 — 마족의 눈(설계서 3.2). 막마다 폴더(act1/ …)를 두고 장 파일을 INCLUDE 로 잇는다.
// 숨은 수치(설계서 4.2): hand 손(+ 여는 손 / - 부수는 손), king 왕(+ 의심 / - 따름), names 이름(불러 준 이름의 수)
// 분기(설계서 4.1): 큰 선택에서 다르게 고르면 우회 갈래(ch06b · ch10b)로 갔다가 원작 줄기로 돌아온다. 막 끝의 결산(act1/tally.ink)이 쌓인 것을 읽는다.
// 막 잇기(설계서 10.3): 결산은 「@act_end 결산ID」 다음 -> END 로 끝난다. 다음 막의 첫 장은 게임이 이어 준다(routes.ts ACTS) — 막을 붙여도 앞 막의 대본은 그대로라 저장본이 흔들리지 않는다.
// 대본 약속: 로직에 방문 횟수를 쓰지 않고 변수(v_…)를 쓴다(테스트가 같은 상태를 합쳐 셀 수 있게).
INCLUDE act1/ch01.ink
INCLUDE act1/ch02.ink
INCLUDE act1/ch03.ink
INCLUDE act1/ch04.ink
INCLUDE act1/ch05.ink
INCLUDE act1/ch06.ink
INCLUDE act1/ch06b.ink
INCLUDE act1/ch07.ink
INCLUDE act1/ch08.ink
INCLUDE act1/ch09.ink
INCLUDE act1/ch10.ink
INCLUDE act1/ch10b.ink
INCLUDE act1/ch11.ink
INCLUDE act1/tally.ink
INCLUDE act1/endings.ink
INCLUDE act2/ch12.ink
INCLUDE act2/ch13.ink
INCLUDE act2/ch14.ink
INCLUDE act2/ch14b.ink
INCLUDE act2/ch15.ink
INCLUDE act2/ch16.ink
INCLUDE act2/ch16b.ink
INCLUDE act2/ch17.ink
INCLUDE act2/tally.ink
INCLUDE act3/ch18.ink
INCLUDE act3/ch20.ink
INCLUDE act3/ch20b.ink
INCLUDE act3/ch22.ink
INCLUDE act3/ch24.ink
INCLUDE act3/ch26.ink
INCLUDE act3/ch28.ink
INCLUDE act3/ch28b.ink
INCLUDE act3/ch30.ink
INCLUDE act3/tally_a.ink
INCLUDE act3/endings.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 미니게임 결과(0·1·2, -1 = 아직)
VAR mg_quota = -1
VAR kardan_pun = -1
VAR mg_bell = -1
// 3장 MG03 에서 실제로 구한 늙은 전사 수(그라브 · 모르크) — D01 · B02 에서 함께 싸운다
VAR mg_warriors = 0
// 3장 MG03 에서 구한 갇힌 사람(비트 합: 니아 1 · 오르반 2 · 그라브 4 · 쌍둥이 8 · 모르크 16 · 베르크 32). 뒷장에 다시 나온다(설계서 16.2)
VAR mg_saved = 0
// 다른 눈을 본 뒤에만 보이는 줄(설계서 16.3): 이야기를 열 때 게임이 책장에서 넣는다(routes.ts SHELF_VARS)
VAR seen_maou = false
VAR seen_arthur = false
VAR seen_soen = false
VAR seen_kardan = false
VAR spirit_pun = -1
VAR end_dig = -1
// 전투·디펜스전 결과(이기면 1 이상)
VAR t01 = 0
VAR d01 = 0
VAR b01 = 0
VAR b02 = 0
VAR t02 = 0
// 큰 선택(1 = 원작 길, 2 = 「만약」 우회 갈래)
VAR c1 = 0
VAR c2 = 0
// 우회 갈래 안의 두 번째 물음(1 = 돌아가 합류, 2 = 끝내 거절 → 이른 엔딩)
VAR c1b = 0
VAR c2b = 0
// 1막 결산(act1/tally.ink): act1_open · act1_break · act1_ask · act1_work
VAR act1 = ""
// 작은 선택
VAR chase = -1
VAR fire_talk = ""
// 여정 지도: 지금 있는 노드(지도 화면이 읽고 쓴다)와 한 번만 보는 장면
VAR j07 = "gate"
VAR j11 = "graves"
VAR v07_trail = false
VAR v07_thicket = false
VAR v07_creek = false
VAR v07_pool = false
VAR v07_tower = false
VAR v11_spring = false
VAR v11_cliff = false
VAR v11_hut = false

// ───────── 2막 「다섯의 그림자」(설계서 막별/2막.md) ─────────
// 2막 결산(act2/tally.ink)은 2막에서 움직인 양만 본다(설계서 4.1). 손 · 왕은 hand_up · king_up 으로 고친다 — h2 · k2 에도 함께 적힌다.
// 2막 대본은 hand · king · names 를 읽지 않는다(탐색 테스트가 1막의 갈래를 합쳐 셀 수 있게).
VAR h2 = 0
VAR k2 = 0
// 동료 인연(설계서 4.6 · 16.9): 숨긴 채 쌓여 결말에서 돌아온다. 2막 대본은 더하기만 하고 읽지 않는다
VAR bond_soen = 0
VAR bond_dwik = 0
VAR bond_eiris = 0
VAR bond_sam = 0
// 12장 작은 선택(B04 시작 상태): 1 = 진형을 끝까지 읽음 · 0 = 바로 뛰어듦
VAR a2_read = 0
VAR b04 = 0
VAR b05 = 0
VAR t03 = 0
// 13장 끝 장갑 기술 고르기(재미 요소 7): 1 = 돌 흩뿌리기 · 2 = 허리띠 잡아채기. 전투에 skill=glove_skill 로 넘긴다
VAR glove_skill = 0
// 큰 선택(1 = 원작 길, 2 = 「만약」 우회 갈래)
VAR c2_dwik = 0
VAR c2_elf = 0
// 쓰러진 다섯의 이름을 물었나(이름 수첩)
VAR asked_five = false
// 15장: 망토를 쓰고 마을에 나갔나 · 모은 소문 조각
VAR cloak = false
VAR clues = 0
// 15장 사건 카드 「짐수레」 MG05 바퀴 들기: 결과(0·1·2, 읽고 나면 -1) · 한 번 실패해 다시 하는 중인가(다시는 한 번만)
VAR mg_lift = -1
VAR lift_again = false
// 사건 카드(story/cards.ts): 뽑힌 카드 번호. 장면이 끝나면 -1 로 되돌린다
VAR card15_market = -1
VAR card15_smithy = -1
VAR card15_stone = -1
VAR card17_creek = -1
VAR card17_mound = -1
VAR card17_fork = -1
// 여정 지도
VAR j15 = "yard"
VAR v15_flag = false
VAR v15_window = false
VAR v15_market = false
VAR v15_smithy = false
VAR v15_stone = false
VAR j17 = "bridge"
VAR v17_field = false
VAR v17_creek = false
VAR v17_mound = false
VAR v17_fork = false
// 17장 MG04 야영지 고르기: 결과(0·1·2) · 말을 따른 동료(비트 합: 소엔 1 · 드위크 2 · 에이리스 4 · 샘 8)
VAR mg_camp = -1
VAR mg_heeded = 0
// 2막 결산(act2/tally.ink): act2_reach · act2_forge · act2_probe · act2_clasp
VAR act2 = ""

// ───────── 3막 전반 「강해지는 길」(설계서 막별/3막전반.md) ─────────
// 3막 전반 결산(act3/tally_a.ink)은 3막에서 움직인 양만 본다. 손 · 왕은 hand3 · king3 으로 고친다 — h3 · k3 에도 함께 적힌다.
// 3막 대본은 hand · king · names 와 앞 막의 수치(h2 · k2)를 읽지 않는다(탐색 테스트가 앞 막의 갈래를 합쳐 셀 수 있게).
VAR h3 = 0
VAR k3 = 0
// 18장 막간 I01 「사흘의 준비」: 고른 할 일의 비트 합(story/interlude.ts). 18장 안에서만 읽는다
VAR il_zaflan = 0
// 막간에서 남는 것: 뒤뜰에서 장갑 연습(B06 에 drill=glove_drill) · 술집에서 들은 포로 소문(20장)
VAR glove_drill = 0
VAR heard_rumor = false
VAR b06 = 0
VAR b07 = 0
VAR b08 = 0
// 큰 선택 C3(20장) · C4(28장): 1 = 원작 길, 2 = 「만약」 우회 갈래. C4 의 3 = 아서 외전을 본 사람의 물음(원작 길 + 신뢰)
VAR c3 = 0
VAR c4 = 0
// 우회 갈래 「단상 위로」 안의 두 번째 물음(1 = 빠져나가 합류, 2 = 한 번 더 단상으로 → 이른 엔딩)
VAR c3b = 0
// 쫓기는 몸(C3 우회 갈래): 3막 후반에서 자플랜 경비가 늘어난다
VAR hunted = false
// 카르단의 마지막 말 「가라, 일꾼」을 들었나(카르단 외전을 보고 C3 에서 뛰어들었을 때만)
VAR kardan_words = false
// 아서 신뢰(5막에서 진실이 오는 때를 정한다). 3막 전반은 정하기만 하고 읽지 않는다
VAR arthur_trust = 0
// 여정 지도 J24
VAR j24 = "woods"
VAR v24_stumps = false
VAR v24_hideout = false
VAR v24_ridge = false
// 3막 전반 결산(act3/tally_a.ink): act3a_loose · act3a_grip · act3a_map · act3a_promise
VAR act3a = ""

-> ch01

=== function hand_up(n)
~ hand += n
~ h2 += n

=== function king_up(n)
~ king += n
~ k2 += n

=== function hand3(n)
~ hand += n
~ h3 += n

=== function king3(n)
~ king += n
~ k3 += n

// 비트 합 m 에 b 가 들어 있나(막간의 고른 할 일)
=== function has_bit(m, b)
~ return (m / b) % 2 == 1
