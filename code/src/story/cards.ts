/**
 * 여정 사건 카드(설계서 16.8): 여정 지도의 노드에서 묶음(deck) 하나를 뽑는다. 대본은 `@card 묶음 변수`.
 * 게임은 저장본마다 다른 순서(씨앗 = 저장본을 만든 시각)로 섞어 둔 묶음에서 차례로 뽑아 변수에 카드 번호를 넣는다.
 * 같은 변수는 다시 뽑아도 같은 카드다(앱이 꺼졌다 켜져도, 장을 처음부터 다시 해도). 한 묶음 안에서는 겹치지 않는다(카드 수만큼).
 * 카드에서 무슨 일이 일어날지는 대본이 정한다. 탐색 테스트는 모든 카드를 따라간다.
 */
export interface CardDef {
  title: string;
  /** 카드에 적힌 한 줄 */
  line: string;
}

export interface DeckDef {
  name: string;
  cards: CardDef[];
}

export const DECKS: Record<string, DeckDef> = {
  town: {
    name: '도렌하튼의 하루',
    cards: [
      { title: '떠돌이 땜장이', line: '솥을 때우던 사람이, 망토 아래의 장갑을 오래 본다.' },
      { title: '길 잃은 아이', line: '장터 한복판에서 아이 하나가 울고 있다.' },
      { title: '증표를 단 용사', line: '가슴에 반짝이는 것을 단 사내가 목소리를 높인다.' },
      { title: '빵집 노파', line: '「피곤해 보이는구먼.」 따뜻한 빵 냄새.' },
      { title: '도랑에 빠진 수레', line: '짐수레 바퀴 하나가 골목 도랑에 깊이 박혔다.' },
    ],
  },
  road: {
    name: '자플랜 가는 길',
    cards: [
      { title: '소나기', line: '맑던 하늘이 한순간에 쏟아진다. 비 피할 곳은 좁다.' },
      { title: '쓰러진 이정표', line: '길가의 이정표가 쓰러져 진흙에 반쯤 묻혀 있다.' },
      { title: '순찰대의 말발굽', line: '큰길 쪽에서 말발굽 소리가 다가온다.' },
      { title: '샘의 질문', line: '「차일, 하나만 더 물어봐도 돼요?」' },
      { title: '삐걱이는 널다리', line: '개울 위 널다리가 반쯤 썩었다. 건너는 법을 두고 또 말이 갈린다.' },
    ],
  },
  // 용사 2장(막별/용사1막.md 8절): 파티 안의 세 나라 사람과 엮인다
  raid: {
    name: '습격 전야의 숲',
    cards: [
      { title: '헤스의 기침', line: '밤새 마른기침 소리. 감싼 칼 쪽으로 손이 자꾸 간다.' },
      { title: '오델의 장부', line: '「막내, 셈할 줄 알아요?」 펼쳐진 장부에 숫자가 빼곡하다.' },
      { title: '레온의 이야기', line: '「내가 첫 증표를 받던 날 말이야.」 레온이 불 꺼진 자리에서 웃는다.' },
      { title: '늪의 발자국', line: '진흙 위에 작은 발자국이 줄지어 있다. 사람의 것도, 짐승의 것도 아니다.' },
      { title: '프리츠의 내기', line: '「누가 먼저 뿔을 따나, 내기할래?」 프리츠가 동전을 튕긴다.' },
    ],
  },
  // 차일 40장(막별/3막후반.md 5절): 전선으로 되짚는 길
  east: {
    name: '동쪽으로 되짚는 길',
    cards: [
      { title: '떨어진 짐', line: '길가에 짐수레가 기울어 곡물 자루가 쏟아져 있다. 주인은 혼자다.' },
      { title: '현상금 벽보', line: '이정표에 붙은 벽보. 낯익은 얼굴 그림 아래에 숫자가 크다.' },
      { title: '길 잃은 아이', line: '인간 아이 하나가 길가에 쪼그려 울고 있다.' },
      { title: '버려진 덫', line: '쇠 이빨 덫에 여우 한 마리가 걸려 있다. 아직 숨이 붙어 있다.' },
      { title: '저녁 사냥', line: '에이리스가 토끼 두 마리를 들고 돌아왔다. 나눌 사람은 여섯.' },
    ],
  },
  // 용사 6장(막별/용사2-3막.md 7절): 동쪽 변경 순찰
  border: {
    name: '변경 순찰',
    cards: [
      { title: '불탄 이정표', line: '반쯤 탄 이정표 하나가 동쪽을 가리킨다. 「리벤」.' },
      { title: '피난 가는 가족', line: '인간 가족이 수레에 살림을 싣고 서쪽으로 간다.' },
      { title: '이졸데의 셈', line: '「전리품은 어떻게 나눌까요? 정해 두는 게 서로 편해요.」' },
      { title: '작은 신발', line: '길가 덤불에 작은 가죽 신발 한 짝. 마족 아이의 것이다.' },
    ],
  },
  // 차일 52장(막별/4막.md 6.4): 재를 밟는 길
  ash: {
    name: '재를 밟는 길',
    cards: [
      { title: '잿더미의 그릇', line: '잿더미 속에 금 간 그릇 하나. 누군가 매일 밥을 담던 그릇이다.' },
      { title: '바퀴 자국', line: '재 위에 바퀴 자국이 여러 겹. 모두 남쪽, 전선 쪽이다.' },
      { title: '말라 죽은 우물', line: '두레박 줄이 끊긴 우물. 바닥이 보이지 않는다.' },
      { title: '쌍두 매 이정표', line: '「전선, 이틀.」 쌍두 매를 새긴 이정표가 재 위에 박혀 있다.' },
      { title: '재 속의 장난감', line: '재 속에서 나무로 깎은 말 인형 하나. 한쪽 다리가 그을렸다.' },
    ],
  },
};

/** 문자열 → 32비트 씨앗 */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 씨앗으로 섞은 카드 순서 */
export function deckOrder(seed: number, deck: string): number[] {
  const n = DECKS[deck]?.cards.length ?? 0;
  const order = [...Array(n).keys()];
  let s = hash(`${seed}:${deck}`) || 1;
  const rnd = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * 묶음에서 한 장 뽑는다. drawn = 이 저장본이 이 묶음에서 이미 뽑은 변수들(뽑은 차례대로, 이 함수가 채운다).
 * 같은 변수면 같은 카드를 돌려준다.
 */
export function drawCard(seed: number, deck: string, drawn: string[], varName: string): number {
  const order = deckOrder(seed, deck);
  if (!order.length) return 0;
  let k = drawn.indexOf(varName);
  if (k < 0) {
    drawn.push(varName);
    k = drawn.length - 1;
  }
  return order[k % order.length];
}
