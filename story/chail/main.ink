// 차일 루트 — 원작의 눈(설계서 3.2). 막마다 폴더(act1/ …)를 두고 장 파일을 INCLUDE 로 잇는다.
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

-> ch01
