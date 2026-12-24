// 마왕 루트 — 왕좌의 눈(설계서 3.2, 설계/마왕루트_뼈대.md). 프롤로그 「왕이 홀로 선 밤」(100여 년 전)은 결산이 붙은 막이고,
// 지금 시대 1 ~ 6막은 차일 1 ~ 6막과 같은 때를 모르한의 옥좌에서 산다(막별/마왕1-4막.md · 5막.md · 마왕6막.md). 6막은 최종 엔딩으로 끝난다(@final).
// 숨은 수치(설계서 4.2): hand 손(+ 맡김 / - 짓누름), king 왕(+ 내려놓음 / - 움켜쥠), names 이름(승전가 · 명부에 남긴 이름)
// 스포일러 처리(15.2): 미끼는 「냉정한 전술」로만 보여 주고, 린덴차인을 없앤 진짜 이유는 여기서 말하지 않는다.
// 대본 약속: 로직에 방문 횟수를 쓰지 않고 변수를 쓴다. 지금 시대 대본은 hand · king · names 를 읽지 않는다(막 결산은 mh · mk).
INCLUDE prologue1.ink
INCLUDE prologue2.ink
INCLUDE act1/mo01.ink
INCLUDE act1/mo02.ink
INCLUDE act1/mo03.ink
INCLUDE act1/tally.ink
INCLUDE act2/mo04.ink
INCLUDE act2/mo05.ink
INCLUDE act2/mo06.ink
INCLUDE act2/tally.ink
INCLUDE act3/mo07.ink
INCLUDE act3/mo08.ink
INCLUDE act3/mo09.ink
INCLUDE act3/tally.ink
INCLUDE act4/mo10.ink
INCLUDE act4/mo11.ink
INCLUDE act4/mo12.ink
INCLUDE act4/tally.ink
INCLUDE act5/mo13.ink
INCLUDE act5/mo14.ink
INCLUDE act5/mo15.ink
INCLUDE act5/mo16.ink
INCLUDE act5/tally.ink
INCLUDE act6/mo17.ink
INCLUDE act6/mo18.ink
INCLUDE act6/mo19.ink
INCLUDE act6/endings.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 큰 선택 M1: 린덴차인 부부의 자리 — 0 후방(성 안) · 1 곁의 정찰 · 2 선봉 미끼(원작)
VAR linden = 2
// 디펜스전 D02: 1 = 부부가 살아남음, 2 = 쓰러짐
VAR d02 = 0
VAR alive = false
// 큰 선택 M2: 1 = 왕 홀로(원작), 2 = 린덴차인도
VAR song = 0
// 갓난아기: 1 먼 마을(원작) · 2 먼 마을, 이름은 지킴 · 3 성에서 · 4 · 5 부모 곁에서
VAR child = 0
// 프롤로그 결산(mact0_tally): mact0_two · mact0_alive · mact0_alone
VAR mact0 = ""

// ── 지금 시대(막별/마왕1-4막.md · 5막.md) ──
// 「노래가 기억하는 쪽으로」(뼈대 2절): 1막 첫 장에서 프롤로그의 선택을 둘로 접는다. 미끼로 썼나(linden == 2) · 이름을 지웠나(song == 1)
VAR baited = false
VAR erased = false
// 막 결산은 그 막에서 움직인 손 · 왕만 본다(막 첫 장에서 0). 왕은 2에서 멈춘다(결산은 2 이상인지만 본다)
VAR mh = 0
VAR mk = 0
// 통치 결재(@council, story/council.ts): 고른 선택의 비트 합. 전투에 c1=mc1 … 로 넘긴다(대본을 가르지 않는다)
VAR mc1 = 0
VAR mc2 = 0
VAR mc3 = 0
VAR mc4 = 0
// 셈 목록(0 ~ 3): 결재에서 넓힐 때마다 +1. 대본은 읽지 않고 결재 · 전투에 넘긴다(셈하는 결계)
VAR sem = 0
// 큰 선택 M3 변경의 위계 · M4 맹세 · M5 카르단의 이름 · M6 문 앞의 행렬 · M7 그 아이를 어찌할까(5막)
VAR m3 = 0
VAR m4 = 0
VAR m5 = 0
VAR m6 = 0
VAR m7 = 0
// C2 에서 피란민을 돌려보냈나(mo05 가 읽는다 — 결재 비트 합 대신 하나만 넘긴다)
VAR turned = false
// 3막: 카르단에게 정예를 보냈나 · C3 에서 광산에 눈을 보냈나(mo09 가 읽는다)
VAR sent = false
VAR spied = false
// M6 「마족만 들여라」(MB5 에 넘긴다)
VAR m6d = 0
// 소환 지휘전 결과(battle/maps.ts MB1 ~ MB6)
VAR mb1 = 0
VAR mb2 = 0
VAR mb3 = 0
VAR mb4 = 0
VAR mb5 = 0
VAR mb6 = 0
// 5막 1장 MG09 결계 긋기: 결과 · 회색 마족을 셈 밖에 두어 들여보냈나(13장 안에서만 읽는다)
VAR mg_gate = -1
VAR mg_grey = 0
// 다른 눈(책장): 차일 77장을 봤으면 mo15 에 줄이 하나 더 나온다
VAR seen_ch77 = false
// 막 결산(act*/tally.ink)
VAR mact1 = ""
VAR mact2 = ""
VAR mact3 = ""
VAR mact4 = ""
VAR mact5 = ""

// ── 6막 「홀로 선 밤」(막별/마왕6막.md · 결말.md) ──
// 6막 대본이 앞 막에서 읽는 것: baited · m7, 접은 값 let_go(누적 왕 ≥ 3), 책장 변수
VAR mc5 = 0
// 큰 선택 M8 「돌아오는 이름들」(18장): 1 = 지우라 · 2 = 하르겐을 불러라 · 3 = 성벽에서 내려보내라
VAR m8 = 0
// 소환 지휘전 MB7 「북쪽 국경」 · MB8 「마지막 밤」(1 = 셈 밖의 칼 · 2 = 짓눌렀다 · 3 = 장막을 거두었다)
VAR mb7 = 0
VAR mb8 = 0
// 접은 값(게임이 장마다 넣는다, story/derived.ts): 움켜쥔 것을 내려놓을 수 있나(누적 왕 ≥ 3)
VAR can_let_go = false
// 접은 값: 나라의 저울의 민심이 바닥(≤ 1) — 결재 뒤의 장에서 골목이 술렁인다 · 0 — 백성이 등을 돌린다(18 · 19장)
VAR unrest = false
VAR uprising = false
// 다른 눈: 차일 95장 · 용사 24장
VAR seen_ch95 = false
VAR seen_h24 = false
// 6막의 끝(최종 엔딩 ID)
VAR mact6 = ""

-> maou_p1

=== function mhand(n) ===
~ hand += n
~ mh += n

=== function mking(n) ===
~ king += n
~ mk = MIN(mk + n, 2)

// 비트 합 m 에 b 가 들어 있나(통치 결재의 고른 선택)
=== function has_bit(m, b)
~ return (m / b) % 2 == 1

// 프롤로그 결산 — 그 밤 뒤에 남은 노래(막별/마왕1-4막.md 4절). 이름을 남겼으면 「홀로 서지 않은 밤」, 린덴차인이 살아남았으면 「살아 돌아온 그림자」, 그 밖 「왕이 홀로 선 밤」
=== mact0_tally ===
{
- song == 2:
    ~ mact0 = "mact0_two"
- alive:
    ~ mact0 = "mact0_alive"
- else:
    ~ mact0 = "mact0_alone"
}
@act_end {mact0}
-> END
