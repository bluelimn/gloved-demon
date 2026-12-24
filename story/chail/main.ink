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
INCLUDE act3/ch32.ink
INCLUDE act3/ch34.ink
INCLUDE act3/ch34b.ink
INCLUDE act3/ch36.ink
INCLUDE act3/ch38.ink
INCLUDE act3/ch40.ink
INCLUDE act3/ch42.ink
INCLUDE act3/ch44.ink
INCLUDE act3/ch46.ink
INCLUDE act3/ch48.ink
INCLUDE act3/ch48b.ink
INCLUDE act3/tally.ink
INCLUDE act4/ch50.ink
INCLUDE act4/ch52.ink
INCLUDE act4/ch54.ink
INCLUDE act4/ch56.ink
INCLUDE act4/ch58.ink
INCLUDE act4/ch60.ink
INCLUDE act4/ch62.ink
INCLUDE act4/ch62b.ink
INCLUDE act4/ch64.ink
INCLUDE act4/ch66.ink
INCLUDE act4/ch66b.ink
INCLUDE act4/tally.ink
INCLUDE act4/endings.ink
INCLUDE act5/ch67.ink
INCLUDE act5/ch69.ink
INCLUDE act5/ch73.ink
INCLUDE act5/ch75.ink
INCLUDE act5/ch77.ink
INCLUDE act5/ch77b.ink
INCLUDE act5/ch77c.ink
INCLUDE act5/ch79.ink
INCLUDE act5/tally.ink
INCLUDE act5/endings.ink
INCLUDE act6/ch81.ink
INCLUDE act6/ch83.ink
INCLUDE act6/ch85.ink
INCLUDE act6/ch87.ink
INCLUDE act6/ch88.ink
INCLUDE act6/ch88b.ink
INCLUDE act6/ch89.ink
INCLUDE act6/ch91.ink
INCLUDE act6/ch93.ink
INCLUDE act6/ch95.ink
INCLUDE act6/ch96.ink
INCLUDE act6/ch96b.ink
INCLUDE act6/ch97.ink
INCLUDE act6/endings.ink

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

// ───────── 3막 후반 「강해지는 길」(설계서 막별/3막후반.md) ─────────
// 3막 결산(act3/tally.ink)은 3막 후반에서 움직인 양만 본다. 손 · 왕은 hand3b · king3b 로 고친다 — h3b · k3b 에도 함께 적힌다.
// 3막 후반 대본은 hand · king · names 와 앞 막의 수치(h2 · k2 · h3 · k3)를 읽지 않는다. 인연 · 아서 신뢰도 더하기만 한다.
VAR h3b = 0
VAR k3b = 0
// C4 에서 아서를 돌려보냈었나(28장에서 정한다). 3막 후반은 c4 대신 이것만 읽는다 — c4 의 1 · 3 은 이 막에서 같은 갈래다
VAR arthur_away = false
// 다른 눈을 본 뒤에만 보이는 줄: 그르 외전(gr_g2) · 용사 8장 「돌아오지 않는 골짜기」(h08) · 용사 11장 「부러진 칼」(h11)
VAR seen_gr = false
VAR seen_h08 = false
VAR seen_h11 = false
// 32장: 소엔에게 무엇을 짊어졌는지 물었나 · 여정 지도 J32(오갈 수 있으므로 노드마다 한 번만 보는 장면)
VAR asked_soen = false
VAR j32 = "road"
VAR v32_hills = false
VAR v32_tower = false
VAR v32_ridge = false
VAR v32_stake = false
// 34장: 가루를 제때 날렸나(제한 시간, 1 = 제때) · 큰 선택 C4a(1 = 도가니만 · 2 = 인부를 업고 → ch34b) · B09 · 「사람까지 업어 갔다」는 소문(B10 사냥꾼 +1)
VAR dust = 0
VAR c4_kiln = 0
VAR b09 = 0
VAR kiln_alarm = false
// 36장 막간 I02 「저수칸의 하루」: 고른 할 일의 비트 합(36장 안에서만 읽는다). 남는 것: 물길을 익힘(B10 소엔 이동 +1) · 쇠지레(B10)
VAR il_belluen = 0
VAR knew_sluice = false
VAR pried_bar = false
VAR b10 = 0
// 38장 장갑 이름: 0 = 그냥 장갑 · 1 = 지혜의 손 · 2 = 물길을 여는 손(결산에서 한 줄)
VAR glove_name = 0
// 38장 MG08 장부 읽기(38장 안에서만 읽는다)
VAR mg_ledger = -1
// 여정 지도 J40 · 사건 카드(묶음 east). 지도는 오갈 수 있으므로 노드마다 한 번만 보는 장면(v40_…)
VAR j40 = "drain"
VAR v40_edge = false
VAR v40_hunt = false
VAR v40_highway = false
VAR v40_pass = false
VAR v40_empty = false
VAR card40_edge = -1
VAR b11 = 0
VAR asked_bask = false
VAR b12 = 0
// 46장 MG05 바퀴 들기(병영의 진창): 결과(읽고 나면 -1) · 다시 하는 중인가 · 남는 것(0 = 안쪽 우리에 못 붙음 · 1 = 얼굴을 보임 · 2 = 아무도 모르게). B13 에 porter=porter
VAR mg_porter = -1
VAR porter_again = false
VAR porter = 1
// 48장 큰 선택 C4b(1 = 열둘을 싣는다 · 2 = 여덟도 걸어서 → ch48b) · 두 번째 물음(1 = 흩어 보낸다 · 2 = 수레를 돌린다 → 이른 엔딩) · B13 · B13w 결과
VAR c4_cage = 0
VAR c4_cage2 = 0
VAR b13 = 0
// 3막 결산(act3/tally.ink): act3_water · act3_break · act3_ledger · act3_burden
VAR act3 = ""

// ───────── 4막 「더 큰 손」(설계서 막별/4막.md) ─────────
// 4막 결산(act4/tally.ink)은 4막에서 움직인 손 · 왕만 본다. 손 · 왕은 hand4 · king4 로 고친다 — h4 · k4 에도 함께 적힌다(k4 는 2에서 멈춘다).
// 4막 대본은 앞 막의 수치 · 옛 큰 선택 변수를 읽지 않는다(arthur_away 하나만). 인연 · 아서 신뢰는 더하기 · 빼기만 한다.
VAR h4 = 0
VAR k4 = 0
// 다른 눈을 본 뒤에만 보이는 줄: 외전 샘(sam_s2) · 드위크(dwik_d2) · 에이리스(eiris_e2) · 용사 14장(h14) · 용사 16장(h16)
VAR seen_sam = false
VAR seen_dwik = false
VAR seen_eiris = false
VAR seen_h14 = false
VAR seen_h16 = false
// 동료 이탈(4막.md 4절): 4막에서 그 사람을 밀어낸 수(2에서 멈춘다). 샘 · 드위크는 58장, 에이리스는 64장 끝에 part 로 접는다(1 = 드위크 · 2 = 에이리스 · 3 = 샘)
VAR push_sam = 0
VAR push_dwik = 0
VAR push_eiris = 0
VAR part = 0
// 떠난 사람(5막에 넘긴다): 0 = 없음 · 1 = 드위크 · 2 = 에이리스 · 3 = 샘
VAR left = 0
// 큰 선택 C5a(62장: 1 = 문만 닫고 나간다 · 2 = 쏟아붓는다 → ch62b) · 두 번째 물음(1 = 묻어 준다 · 2 = 북으로 → 이른 엔딩)
VAR c5a = 0
VAR c5a2 = 0
// 큰 선택 C5b(66장: 1 = 마왕께 · 2 = 흩어진 이들부터 → ch66b) · 두 번째 물음(1 = 이름을 빌리러 북으로 · 2 = 이름 없이 → 이른 엔딩)
VAR c5b = 0
VAR c5b2 = 0
// 여정 지도 J52 · 사건 카드(묶음 ash)
VAR j52 = "mine"
VAR v52_ash = false
VAR v52_bridge = false
VAR v52_ruin = false
VAR v52_ridge = false
VAR v52_supply = false
VAR card52_ash = -1
// 52장 탈영병: 1 = 숨겨 준다 · 2 = 이름을 묻는다 · 3 = 캐묻는다
VAR deserter = 0
// 전투 결과
VAR b14 = 0
VAR b15 = 0
VAR b16 = 0
VAR b17 = 0
VAR b18 = 0
// 62장 잠입(제한 시간 선택 넷): 들킨 정도(0 ~ 3) · 물러났다 다시 들어가는 중인가 · B17 에 넘기는 심어 둔 일(traps)
VAR spot = 0
VAR spot_retry = false
VAR traps = 1
// 여정 지도 J66 · 조각을 받은 무리(이름을 물은 수)
VAR j66 = "mound"
VAR v66_elder = false
VAR v66_orcs = false
VAR v66_elf = false
VAR v66_dwarf = false
VAR v66_pool = false
VAR asked66 = 0
// 이름을 물은 무리(비트 합: 노인 1 · 오크 2 · 엘프 4 · 드워프 8) — 대본은 읽지 않고 MG06 수레 맞추기에 넘긴다 · MG06 결과(66장 안에서만 읽는다)
VAR ask66 = 0
VAR mg_cart = -1
// 66장 장갑의 이름: 1 = 헤라클레스의 일손 · 2 = 그냥 일손 · 3 = 아직(결산에서 한 줄)
VAR glove4 = 0
// 4막 결산(act4/tally.ink): act4_gather · act4_pour · act4_count · act4_work
VAR act4 = ""

// ───────── 5막 「왕이 아닌 손」(설계서 막별/5막.md) ─────────
// 5막 결산(act5/tally.ink)은 5막에서 움직인 손 · 왕만 본다(hand5 · king5 → h5 · k5, k5 는 2에서 멈춘다). 5막 대본은 앞 막의 변수 중 left · arthur_away 만 읽는다.
VAR h5 = 0
VAR k5 = 0
// 5막에서 소엔 곁에 있은 수(2에서 멈춘다) — ch77c 의 두 번째 물음(소엔의 물빛이 닿는가)
VAR soen5 = 0
// 아서를 밀어낸 수(67 · 75장, 2에서 멈춘다). 두 번이면 77장에서 아서가 떠난다(arthur_left, 6막 83장에서 부를 수 있다)
VAR push_arthur = 0
VAR arthur_left = false
// 다른 눈: 마왕 13장(seen_mo13 → 73장 도르래의 검은 서리) · 마왕 6장(seen_mo06 → 79장 쪽문의 늙은 마족)
VAR seen_mo13 = false
VAR seen_mo06 = false
// 73장 얼어붙은 도르래(제한 시간): 1 = 결대로 바로잡음 · 0 = 사슬째 잡아당김
VAR pulley = 0
// 여정 지도 J69 · 들른 문(0 · 1)
VAR j69 = "grove"
VAR v69_elf = 0
VAR v69_dwarf = 0
VAR v69_water = 0
VAR v69_orc = 0
// 큰 선택 C6(77장: 1 = 혼자는 아니에요 · 2 = 옥좌 앞에서 → ch77b · 3 = 아무것도 묻지 않겠어요 → ch77c) · ch77c 두 번째 물음(1 = 손을 잡는다 · 2 = 놓는다 → 이른 엔딩)
VAR c6 = 0
VAR c6b = 0
// B19 에 샘이 함께 있나(4막에서 떠났거나 홀로 갔으면 0) · B20 을 옥좌 앞에서 시작하나(ch77b)
VAR sam_here = 1
VAR throne77 = 0
// 전투 결과
VAR b19 = 0
VAR b20 = 0
// 5막 결산(act5/tally.ink): act5_link · act5_close · act5_back · act5_name
VAR act5 = ""

// ───────── 6막 「일하는 손」(설계서 막별/6막.md · 결말.md) ─────────
// 6막은 결산 대신 최종 엔딩으로 끝난다(@final). 6막 대본이 앞 막에서 읽는 것: left · arthur_left(누가 곁에 있나), 책장 변수, 접은 값.
// 인연 · 아서 신뢰는 더하기만 한다(읽지 않는다). 누적값은 게임이 접어 넣는다(routes.ts DERIVED_VARS, story/derived.ts).
VAR h6 = 0
VAR k6 = 0
// 83장 떠난 동료 부르기: 다시 부른 사람의 비트(드위크 1 · 에이리스 2 · 샘 4 · 아서 8)
VAR called6 = 0
// 83장 끝에서 접는다: 6막에 곁에 없는 사람(0 = 없음 · 1 = 드위크 · 2 = 에이리스 · 3 = 샘) · 아서가 곁에 있나
VAR gone6 = 0
VAR arthur6 = true
// 큰 선택 C8(88장: 1 = 버틴다 · 2 = 정면으로 → ch88b) · 두 번째 물음(1 = 물러서 버틴다 · 2 = 끝까지 민다 → 이른 엔딩)
VAR c8 = 0
VAR c8b = 0
// 큰 선택 C7(96장: 1 = 왕이 되지 않는다 · 2 = 함께 뽑는다(elect) · 3 = 앉는다 → ch96b) · 두 번째 물음(1 = 내려놓는다 · 2 = 앉아서 지킨다 → 「새 왕」)
VAR c7 = 0
VAR c7b = 0
// 85장 테오를 제 발로 돌려보냈나
VAR teo_back = false
// 81장 MG07 이름 부르기(81장 안에서만 읽는다) · 97장 MG10 경계에 심는 숲(대본은 읽지 않는다 — 「그 뒤의 일」의 「세상」이 읽는다)
VAR mg_names = -1
VAR mg_forest = -1
// 막간 I03 「밤새 심어 둔 것」(88장): 고른 할 일의 비트 합 → 전투에 넘기는 심어 둔 것
VAR il_eve = 0
VAR eve_sluice = 0
VAR eve_mound = 0
VAR eve_axle = 0
// 전투 결과
VAR b21 = 0
VAR b22 = 0
VAR b23 = 0
VAR b24 = 0
// 접은 값(게임이 장마다 넣는다): 「선출된 첫 대표」가 열리나 · 동료 모두 보통 이상 · 진엔딩의 준비가 되었나 · 인연 「높음」 동료의 비트 합(B24 에만 넘긴다)
VAR elect = false
VAR bonds_ok = false
VAR true_ready = false
VAR help = 0
// 91장에서 그르 · 브란트가 살아남았나(진엔딩 갈래)
VAR gr_alive = false
// 다른 눈: 외전 발데릭 · 테오, 용사 21 · 24장, 마왕 19장
VAR seen_baldric = false
VAR seen_teo = false
VAR seen_h21 = false
VAR seen_h24 = false
VAR seen_mo19 = false
// 6막의 끝(최종 엔딩 · 진엔딩 ID). 「그 뒤의 일」과 이어하기가 읽는다
VAR act6 = ""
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

=== function hand3b(n)
~ hand += n
~ h3b += n

=== function king3b(n)
~ king += n
~ k3b += n

=== function hand4(n)
~ hand += n
~ h4 += n

// 왕은 결산이 2 이상인지만 보므로 2에서 멈춘다(탐색이 덜 갈라진다)
=== function king4(n)
~ king += n
~ k4 = MIN(k4 + n, 2)

// 동료를 밀어낸다(4막.md 4절): 그 사람의 인연이 1 깎이고, 두 번이면 4막 끝에 떠난다
=== function push_sam_away()
~ push_sam = MIN(push_sam + 1, 2)
~ bond_sam -= 1

=== function push_dwik_away()
~ push_dwik = MIN(push_dwik + 1, 2)
~ bond_dwik -= 1

=== function push_eiris_away()
~ push_eiris = MIN(push_eiris + 1, 2)
~ bond_eiris -= 1


=== function hand5(n)
~ hand += n
~ h5 += n

=== function king5(n)
~ king += n
~ k5 = MIN(k5 + n, 2)

=== function hand6(n)
~ hand += n
~ h6 += n

=== function king6(n)
~ king += n
~ k6 = MIN(k6 + n, 2)

// 비트 합 m 에 b 가 들어 있나(막간의 고른 할 일)
=== function has_bit(m, b)
~ return (m / b) % 2 == 1
