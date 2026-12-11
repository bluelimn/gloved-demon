// 차일 루트 — 원작의 눈(설계서 3.2). 장 파일을 INCLUDE 로 잇는다.
// 숨은 수치(설계서 4.2): hand 손(+ 여는 손 / - 부수는 손), king 왕(+ 의심 / - 따름), names 이름(불러 준 이름의 수)
// 대본 약속: 로직에 방문 횟수를 쓰지 않고 변수(v_…)를 쓴다(테스트가 같은 상태를 합쳐 셀 수 있게).
INCLUDE ch01.ink
INCLUDE ch02.ink
INCLUDE ch03.ink
INCLUDE ch04.ink
INCLUDE ch05.ink
INCLUDE ch06.ink
INCLUDE ch07.ink
INCLUDE ch08.ink
INCLUDE ch09.ink
INCLUDE ch10.ink
INCLUDE ch11.ink
INCLUDE endings.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 미니게임 결과(0·1·2, -1 = 아직)
VAR mg_quota = -1
VAR kardan_pun = -1
VAR mg_bell = -1
// 3장 MG03 에서 실제로 구한 늙은 전사 수(그라브 · 모르크) — D01 · B02 에서 함께 싸운다
VAR mg_warriors = 0
VAR spirit_pun = -1
VAR end_dig = -1
// 전투·디펜스전 결과(이기면 1 이상)
VAR t01 = 0
VAR d01 = 0
VAR b01 = 0
VAR b02 = 0
VAR t02 = 0
// 큰 선택(1 = 원작 길, 2 = 「만약」)
VAR c1 = 0
VAR c2 = 0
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

=== trial_end ===
// 시험판은 1막(ch01~ch11)까지
@end_trial
-> END
