// 카르단 외전 「사슬」(막별/3막전반.md 7절) — 게임 오리지널. 개선식의 영웅이 포로가 되기까지(원작 1장 → 20장 사이).
// 숨은 수치(설계서 4.2, 카르단 외전): hand 손(+ 지키는 손 / - 베는 손), king 왕(+ 명령을 의심 / - 따름), names 이름
// 열쇠(seen_kardan, routes.ts SHELF_VARS): 이 외전을 끝내면 본편 20장 C3 「뛰어든다」에서 마지막 말을 듣고, B07 에 수문 출구가 열린다.
// 외전은 처형 장면 앞에서 끝난다. 처형은 본편에서만 본다.
INCLUDE side.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 빼내기 K01 「다른 마을의 방진」
VAR k01 = 0
// 원로에게 「어느 마을인지」 물었나
VAR asked_where = false

-> kardan_k1

=== prologue_end ===
@end_prologue
-> END
