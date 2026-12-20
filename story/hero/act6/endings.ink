// 용사 6막의 끝 — 최종 엔딩 다섯(막별/용사6막.md 3절, 결말.md). hact6 에 엔딩 ID 를 넣고 @final 로 끝낸다.
// 명대사를 넣지 않고 변수도 읽지 않는다(장이 아닌 매듭).

=== hend_witness ===
// 「마지막 밤의 증인」 — 소년병의 칼(HC8 = 1) · 창을 내렸다(HC9 = 1)
창이 내려간 밤, 노래가 하나 생겼다. 망토를 두른 아이의 노래. # bg: bg.morhan_gate # cg: cg.end_witness # bgm: ending
루카는 그 노래에 없는 줄들을 적었다. 창끝 앞에 선 셋, 숨은 이들, 내려진 창들.
~ hact6 = "hero_witness"
@final hero_witness
-> END

=== hend_champion ===
// 「영웅 용사」 — 소년병의 칼(HC8 = 1) · 창을 거두지 않았다(HC9 = 2)
망토는 아이의 어깨에 둘렸다. 노래는 아이의 것이 되었다. 그리고 다음 전쟁의 장부는, 루카의 이름으로 열렸다. # bg: bg.three_banners # cg: cg.end_champion # bgm: ending
협의회는 루카를 장군의 자리에 올렸다. 다음 전쟁을 기다리는 자리였다.
~ hact6 = "hero_champion"
@final hero_champion
-> END

=== hend_endwar ===
// 「전쟁을 끝낸 손」 — 루카가 직접(HC8 = 2) · 창을 내렸다(HC9 = 1)
「마왕을 벤 용사」라는 이름이 루카에게 붙었다. 루카는 그 이름으로 받은 첫 연단에서, 칼을 내려놓았다. # bg: bg.zaflan_plaza # cg: cg.end_endwar # bgm: ending
「이 칼로 끝낸 것은 전쟁이지, 다음 토벌의 시작이 아니다.」
~ hact6 = "hero_endwar"
@final hero_endwar
-> END

=== hend_endless ===
// 「끝나지 않는 토벌」 — 루카가 직접(HC8 = 2) · 창을 거두지 않았다(HC9 = 2)
왕을 벤 자의 목소리가 세 나라를 움직였다. 마족, 다음은 오크, 그다음은 엘프의 숲. # bg: bg.three_banners # cg: cg.end_endless # bgm: ending
루카는 이겼고, 또 이겼다. 증표는 셀 수 없게 되었다. 셀 사람이 없어졌으니까.
~ hact6 = "hero_endless"
@final hero_endless
-> END

=== hend_turned ===
// 「돌아선 방패」 — 대회전에서 창을 내려놓고 건너갔다(HC7 = 3)
루카는 남쪽으로 돌아가지 않았다. 경계의 숲 바깥쪽, 인간의 땅 쪽 어귀에서 파수꾼이 되었다. # bg: bg.border_forest # cg: cg.end_turned # bgm: ending
그 방패는 이제 안쪽이 아니라, 바깥을 향한다.
~ hact6 = "hero_turned"
@final hero_turned
-> END
