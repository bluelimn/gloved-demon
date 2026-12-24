// 용사 루트 — 인간 쪽의 눈(설계서 3.2 ②, 막별/용사1막.md). 주인공은 자플랜 동쪽 변경의 막내 용사 루카.
// 1막 「막내」는 차일 1막 3~5장의 습격 밤을 인간 쪽에서 겪는다. 교차점(종 · 장갑 낀 꼬마 · 광장 · 퇴각)만 원작대로 두고, 그 앞뒤는 게임 오리지널이다.
// 숨은 수치(설계서 4.2): hand 손(+ 살려 줌 / - 증표를 위해 벰), king 왕(+ 묻는다 / - 따른다), names 이름(쓰러뜨린 이의 이름을 아는가)
// 숫자로 보이는 것(설계서 6.14 「숫자는 막사에서」): 증표 · 레벨 · 스킬 · 3국 평판. 막사(@barracks)가 읽고 고친다(game/hero.ts). 평판은 대본만 움직인다.
// 대본 약속: 로직에 방문 횟수를 쓰지 않고 변수(vh_…)를 쓴다(테스트가 같은 상태를 합쳐 셀 수 있게).
INCLUDE act1/h01.ink
INCLUDE act1/h02.ink
INCLUDE act1/h03.ink
INCLUDE act1/h04.ink
INCLUDE act1/tally.ink
INCLUDE act2/h05.ink
INCLUDE act2/h06.ink
INCLUDE act2/h07.ink
INCLUDE act2/h08.ink
INCLUDE act2/tally.ink
INCLUDE act3/h09.ink
INCLUDE act3/h10.ink
INCLUDE act3/h11.ink
INCLUDE act3/h12.ink
INCLUDE act3/tally.ink
INCLUDE act4/h13.ink
INCLUDE act4/h14.ink
INCLUDE act4/h15.ink
INCLUDE act4/h16.ink
INCLUDE act4/tally.ink
INCLUDE act5/h17.ink
INCLUDE act5/h18.ink
INCLUDE act5/h19.ink
INCLUDE act5/h20.ink
INCLUDE act5/tally.ink
INCLUDE act6/h21.ink
INCLUDE act6/h22.ink
INCLUDE act6/h23.ink
INCLUDE act6/h24.ink
INCLUDE act6/endings.ink

VAR hand = 0
VAR king = 0
VAR names = 0
// 다른 눈을 본 뒤에만 보이는 줄(설계서 16.3): 아서 외전을 봤으면 게임이 책장에서 넣는다(routes.ts SHELF_VARS)
VAR seen_arthur = false
// RPG 층(game/hero.ts HERO_VARS · HERO_START): 모은 증표 · 정산한 증표 · 레벨 · 스킬 점수 · 연 스킬(비트 합)
VAR h_tokens = 0
VAR h_settled = 0
VAR h_level = 1
VAR h_sp = 1
VAR h_skills = 0
// 3국 평판(자플랜 · 카르소 · 벨류엔). 시작은 고향의 자플랜 1
VAR rep_z = 1
VAR rep_k = 0
VAR rep_b = 0
// 동료 인연(뒤 막의 배신 · 이탈 조건, 막별/용사1막.md 7.2). 1막 대본은 더하기만 하고 읽지 않는다
VAR bond_leon = 0
VAR bond_hess = 0
VAR bond_odel = 0
// 출정 전 의뢰: 1 = 게르트(자플랜) · 2 = 헤스(카르소) · 3 = 오델(벨류엔)
VAR quest = 0
// 전투 결과(battle/maps.ts H01 ~ H04). H02 · H03 은 1 + 벤 수
VAR hb01 = 0
VAR hb02 = 0
VAR hb03 = 0
VAR hb04 = 0
// 작은 선택
VAR flag = 0
VAR scouts = 0
VAR asked_blade = false
VAR fire = 0
VAR ledger = 0
// 큰 선택 CH1 「물러나는 길의 늙은 전사」: 1 = 벤다 · 2 = 막아선다 · 3 = 비켜선다
VAR hc1 = 0
VAR asked_sern = false
// 여정 지도 JH02 · 사건 카드(묶음 raid)
VAR jh02 = "fort"
VAR vh_creek = false
VAR vh_tower = false
VAR vh_hut = false
VAR vh_sentries = false
VAR cardh_creek = -1
VAR cardh_hut = -1
// 1막 결산(act1/tally.ink): hact1_blood · hact1_unclimbed · hact1_lookback · hact1_first
VAR hact1 = ""

// ── 2막 「증표의 값」 · 3막 「세 나라의 저울」(막별/용사2-3막.md) ──
// 그르 외전을 봤으면(책장) 10장에서 그르의 팔뚝 화상이 보인다
VAR seen_gr = false
// 막 결산은 그 막에서 움직인 손 · 왕만 본다(hand_a2 · king_a2 · hand_a3 · king_a3 가 hand · king 과 함께 움직인다)
VAR ha2 = 0
VAR ka2 = 0
VAR ha3 = 0
VAR ka3 = 0
// 큰 선택 HC2 「첫 신고」: 1 = 자플랜 · 2 = 카르소 · 3 = 벨류엔 · 4 = 올리지 않음(1막 CH1에서 막아섰을 때만)
VAR h_patron = 0
// 5장 MG08 장부 읽기(5장 안에서만 읽는다)
VAR mg_ledger = -1
// 황금 표식(9장): 증표 6 이상 + 신고한 나라가 있으면. tok6 = 2막부터 센 증표(6에서 멈춘다 — 탐색이 증표 수마다 갈라지지 않게).
// 어느 나라에도 올리지 않았으면(HC2 = 4) tok6 을 크게 빼 두어 표식 조건에서 뺀다(뒤 장은 h_patron 대신 tok6 < 0 을 본다)
VAR h_badge = false
VAR tok6 = 0
// 손님 용사 이졸데(6 ~ 12장). 11장 저울에서 떠나면 isolde_in = false(전투 인자 guest)
// 저울(벨류엔 평판 2 이상이면 남는다)은 2막 결산에서 미리 잰다(isolde_stays) — 9 ~ 11장 대본은 rep_b 를 바꾸지 않으므로 같다
VAR isolde_in = true
VAR isolde_stays = false
VAR isolde_left = false
VAR bond_isolde = 0
// 큰 선택 HC3 「갱도 끝의 카락」: 1 = 벤다 · 2 = 검을 거둔다 · 3 = 묻는다 / HC4 「수레의 천」: 1 = 소리친다 · 2 = 다시 덮는다 · 3 = 칼을 겨눈다
VAR hc3 = 0
VAR hc4 = 0
// 7장 의뢰: 1 = 무너진 망루(자플랜) · 2 = 봉인된 수레(카르소) · 3 = 빚 장부(벨류엔)
VAR quest2 = 0
// 전투 결과(battle/maps.ts H05 ~ H09). H05 ~ H08 은 1 + 벤 수, H09 는 2 = 수레 곁에 닿음 · 1 = 놓침
VAR hb05 = 0
VAR hb06 = 0
VAR hb07 = 0
VAR hb08 = 0
VAR hb09 = 0
// 6장 이삭 자루: 1 = 마을에 돌려준다 · 2 = 아이들 몫을 남긴다 · 3 = 이졸데에게 판다
VAR sack = 0
// 여정 지도 JH06 · 사건 카드(묶음 border, 한 장)
VAR jh06 = "gate"
VAR vh6_bridge = false
VAR vh6_outpost = false
VAR vh6_field = false
VAR vh6_village = false
VAR cardh6 = -1
// 2막 결산(act2/tally.ink): hact2_priced · hact2_stepdown · hact2_shaken · hact2_second
VAR hact2 = ""
// 3막 결산(act3/tally.ink): hact3_gold · hact3_turned · hact3_scale · hact3_last
VAR hact3 = ""

// ── 4막 「톱니바퀴」(막별/용사4막.md) ──
// 4막 결산은 4막에서 움직인 손 · 왕만 본다(hand_a4 · king_a4). 4막 대본은 isolde_in · h_badge 말고 앞 막의 변수를 읽지 않는다
VAR ha4 = 0
VAR ka4 = 0
// 큰 선택 HC5 「사멸정을 쥘까」(15장): 1 = 칼을 쥔다 · 2 = 부러뜨려 묻는다 · 3 = 장부로 넘긴다. 쥐었으면 h_ash(카르소 3단 「사멸정 바르기」, game/hero.ts)
VAR hc5 = 0
VAR h_ash = false
// 전투 결과(battle/maps.ts H10 · H11). H11 은 1 + 끌어낸 동료 수
VAR hb10 = 0
VAR hb11 = 0
// 4막 결산(act4/tally.ink): hact4_ash · hact4_buried · hact4_gears · hact4_front
VAR hact4 = ""

// ── 5막 「방벽」(막별/용사5막.md) ──
// 5막 결산은 5막에서 움직인 손 · 왕만 본다(hand_a5 · king_a5). 5막 대본은 앞 막의 변수 중 isolde_in · h_ash 만 읽는다
VAR ha5 = 0
VAR ka5 = 0
// 큰 선택 HC6 「언데드와 나란히 설까」(19장): 1 = 명을 따른다 · 2 = 전출을 청한다 · 3 = 이름을 장부에 적는다
VAR hc6 = 0
// 전투 결과(battle/maps.ts H12 · H13). H12 는 2 = 핀이 장막 안까지, H13 은 1 + 다치지 않은 신병 수
VAR hb12 = 0
VAR hb13 = 0
// 5막 결산(act5/tally.ink): hact5_dead · hact5_brothers · hact5_count · hact5_wall
VAR hact5 = ""

// ── 6막 「마지막 밤」(막별/용사6막.md · 결말.md) ──
// 6막은 결산 대신 최종 엔딩으로 끝난다(@final). 6막 대본이 앞 막에서 읽는 것: isolde_in, 접은 값(truce · weak_hand), 책장 변수
VAR ha6 = 0
VAR ka6 = 0
// 큰 선택 HC7 「창을 내려놓을까」(23장): 1 = 창을 쥔 채 선다 · 2 = 테오 앞을 막아선다 · 3 = 건너간다(「돌아선 방패」)
VAR hc7 = 0
// HC8 「누가 왕을 쓰러뜨리나」(24장 H15 의 결과): 1 = 소년병의 칼 · 2 = 루카가 직접
VAR hc8 = 0
// HC9 「창을 내릴까」(24장, truce 일 때만): 1 = 내린다 · 2 = 거두지 않는다(오지 않으면 2)
VAR hc9 = 0
// 전투 결과(battle/maps.ts H14 · H15). H14 는 1 + 다치지 않은 신병 수
VAR hb14 = 0
VAR hb15 = 0
// 접은 값(게임이 장마다 넣는다, story/derived.ts): 휴전 제안이 오나(누적 손 ≥ 0 또는 이름 ≥ 3) · 「약한 손」(증표 < 20, 전투에만 넘긴다)
VAR truce = false
VAR weak_hand = false
// 다른 눈: 차일 95장 · 마왕 19장
VAR seen_ch95 = false
VAR seen_mo19 = false
// 6막의 끝(최종 엔딩 ID)
VAR hact6 = ""
-> h01

=== function hand_a2(n) ===
~ hand += n
~ ha2 += n

=== function king_a2(n) ===
// 왕은 2막 · 3막 모두 더하기만 한다 — 결산은 2 이상인지만 보므로 2에서 멈춰도 같다(탐색이 덜 갈라진다)
~ king += n
~ ka2 = MIN(ka2 + n, 2)

=== function hand_a3(n) ===
~ hand += n
~ ha3 += n

=== function king_a3(n) ===
~ king += n
~ ka3 = MIN(ka3 + n, 2)

=== function hand_a4(n) ===
~ hand += n
~ ha4 += n

=== function king_a4(n) ===
~ king += n
~ ka4 = MIN(ka4 + n, 2)

=== function hand_a5(n) ===
~ hand += n
~ ha5 += n

=== function king_a5(n) ===
~ king += n
~ ka5 = MIN(ka5 + n, 2)

=== function hand_a6(n) ===
~ hand += n
~ ha6 += n

=== function king_a6(n) ===
~ king += n
~ ka6 = MIN(ka6 + n, 2)

// 2막부터 증표를 더하거나 뺀다(h_tokens 는 막사가 레벨로 정산한다)
=== function token(n) ===
~ h_tokens += n
~ tok6 = MIN(tok6 + n, 6)
