/**
 * 한국어 조사: 앞말의 받침에 따라 「이/가」「을/를」「은/는」「와/과」「으로/로」를 고른다. 「켈리가」「쇠뇌 수레가」「오벨이」처럼.
 * 끝이 숫자면 읽는 소리로 본다(1·7·8 = ㄹ 받침, 0·3·6 = 받침, 나머지 = 받침 없음): 「식량 1을」「3으로」.
 * 그 밖에 한글이 아닌 끝 글자는 받침 없음으로 본다. 끝의 닫는 괄호(」』)는 건너뛰고 그 앞 글자로 판단한다.
 * 「으로」는 ㄹ 받침 뒤에서도 「로」다(타르실로).
 */
const PAIRS = { 이: ['이', '가'], 을: ['을', '를'], 은: ['은', '는'], 과: ['과', '와'], 으로: ['으로', '로'] } as const;
const RIEUL = 8;
/** 숫자 끝자리의 받침: 영(ㅇ)·일(ㄹ)·이·삼(ㅁ)·사·오·육(ㄱ)·칠(ㄹ)·팔(ㄹ)·구 */
const DIGIT_FINAL = [21, RIEUL, 0, 16, 0, 0, 1, RIEUL, RIEUL, 0];

export function josa(word: string, kind: keyof typeof PAIRS): string {
  const core = word.replace(/[」』)\]\s]+$/u, '');
  const last = core.charCodeAt(core.length - 1);
  const hangul = last >= 0xac00 && last <= 0xd7a3;
  const digit = last >= 0x30 && last <= 0x39;
  const final = hangul ? (last - 0xac00) % 28 : digit ? DIGIT_FINAL[last - 0x30] : 0;
  const batchim = final !== 0 && !(kind === '으로' && final === RIEUL);
  return word + PAIRS[kind][batchim ? 0 : 1];
}

/** 확률을 할·푼으로: 0.15 → 「1할 5푼」, 0.3 → 「3할」, 0.05 → 「5푼」 */
export function halPun(p: number): string {
  const pun = Math.round(p * 20) * 5;
  const hal = Math.floor(pun / 10);
  const rest = pun % 10;
  return rest ? `${hal ? `${hal}할 ` : ''}${rest}푼` : `${hal}할`;
}
