// 아서 루트 — 인간의 눈(설계서 3.2). 시험판에는 프롤로그 「첫 증표」만 있다(설계서 11.3, 게임 오리지널).
// 숨은 수치(설계서 4.2): hand 손(+ 살려 줌 / - 증표를 위해 벰), king 왕(+ 성역·가문을 의심 / - 따름), names 이름(쓰러뜨린 이의 이름을 아는가)
// 대본 약속: 로직에 방문 횟수를 쓰지 않고 변수를 쓴다(테스트가 같은 상태를 합쳐 셀 수 있게).
INCLUDE prologue.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 돌파전 B03: 1 = 달아나는 오크를 보내 줌, 2 = 쫓아 벰
VAR b03 = 0
// 큰 선택: 1 = 벴다, 2 = 검을 거뒀다
VAR cut = 0
VAR asked = false

-> arthur_p

=== prologue_end ===
@end_prologue
-> END
