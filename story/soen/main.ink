// 소엔 외전 「흐름을 거스르는 것」(막별/3막전반.md 6절) — 게임 오리지널. 정령 마을의 치유사 소엔의 눈으로, 차일 1막 3~9장의 날들을 다시 본다.
// 숨은 수치(설계서 4.2, 소엔 외전): hand 손(+ 빛을 나눔 / - 아껴 둠), king 왕(+ 원로의 말을 의심 / - 따름), names 이름
// 열쇠(seen_soen, routes.ts SHELF_VARS): 이 외전을 끝내면 본편 24 · 26 · 30장에서 소엔이 「거꾸로 도는 흐름」을 알아본다.
// 대본 약속: 로직에 방문 횟수를 쓰지 않고 변수를 쓴다.
INCLUDE side.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 돌파전 S01 「네 개의 빛」
VAR s01 = 0
// 숲길의 첫 밤 곁에 앉은 이(1 도린 · 2 페이 · 3 사라이)
VAR sat_by = 0

-> soen_s1

=== prologue_end ===
@end_prologue
-> END
