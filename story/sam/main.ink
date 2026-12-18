// 샘 외전 「반지와 정원」(막별/4막.md 7절) — 게임 오리지널. 호빗 정원사 샘의 눈으로 본 「숲 어귀의 아침」.
// 숨은 수치(설계서 4.2, 샘 외전): hand 손(+ 단검을 거둠 / - 겨눔), king 왕(+ 도련님의 말을 의심 / - 따름), names 이름
// 같은 아침의 세 눈: 아서 외전(목책 앞의 젊은 인간) · 그르 외전(북을 치던 오크) · 이 외전(서른 걸음의 호빗)
// 열쇠(seen_sam, routes.ts SHELF_VARS): 차일 50장에서 샘이 그르를 알아보고, 4막 끝 이탈 앞에서 「한 번 더 부른다」가 생긴다.
INCLUDE side.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 다른 눈을 본 뒤에만 보이는 줄: 그르 외전(북을 치던 오크) · 아서 외전(목책 앞의 젊은 인간)
VAR seen_gr = false
VAR seen_arthur = false
// 1장 작은 선택: 도련님을 말렸나(1 = 말렸다 · 2 = 따랐다) · 단검을 어디에(1 = 허리에 · 2 = 짐 깊숙이)
VAR sam_follow = 0
VAR sam_dagger = 0
// 전투 SM1 「서른 걸음」
VAR sm1 = 0

-> sam_s1

=== prologue_end ===
@end_prologue
-> END
