// 차일 루트 — 원작의 눈(설계서 3.2). 장 파일을 INCLUDE 로 잇는다.
// 숨은 수치(설계서 4.2): hand 손(+ 여는 손 / - 부수는 손), king 왕(+ 의심 / - 따름), names 이름(불러 준 이름의 수)
INCLUDE ch01.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 미니게임·작은 선택 결과(-1 = 아직)
VAR mg_quota = -1
VAR kardan_pun = -1

-> ch01

=== trial_end ===
// G1 시험판은 1장까지. 2장부터는 G3 에서 이어 붙인다.
@end_trial
-> END
