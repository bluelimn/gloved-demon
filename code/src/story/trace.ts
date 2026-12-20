import type { RouteId } from './routes';

/**
 * 선택의 흔적(설계서 16.1): 장 하나에서 숨은 수치가 움직인 방향을 숫자 없이 한 줄씩.
 * 수치의 뜻은 루트마다 다르다(설계서 4.2).
 */
export interface Stats {
  hand: number;
  king: number;
  names: number;
}

const TEXT: Record<RouteId, { hand: [string, string]; king: [string, string]; names: string }> = {
  chail: {
    hand: ['손이 여는 쪽으로 기울었다', '손이 부수는 쪽으로 기울었다'],
    king: ['묻는 마음이 자랐다', '따르는 마음이 굳었다'],
    names: '부를 이름이 늘었다',
  },
  arthur: {
    hand: ['살려 보낸 손이 늘었다', '증표를 위해 벤 손이 늘었다'],
    king: ['가문과 성역을 의심하기 시작했다', '따르는 마음이 굳었다'],
    names: '쓰러뜨린 이의 이름을 알았다',
  },
  maou: {
    hand: ['짓누르기보다 맡기는 손을 썼다', '짓누르는 손이 무거워졌다'],
    king: ['움켜쥔 것을 조금 내려놓았다', '더 굳게 움켜쥐었다'],
    names: '노래에 남길 이름이 늘었다',
  },
  hero: {
    hand: ['살려 보낸 손이 늘었다', '증표를 위해 벤 손이 늘었다'],
    king: ['칼과 명령을 묻기 시작했다', '시키는 대로 따르는 마음이 굳었다'],
    names: '쓰러뜨린 이의 이름을 알았다',
  },
  soen: {
    hand: ['빛을 아끼지 않고 나눴다', '빛을 아껴 두었다'],
    king: ['원로들의 말을 의심했다', '원로들의 말을 따랐다'],
    names: '부를 이름이 늘었다',
  },
  kardan: {
    hand: ['지키는 손이 무거워졌다', '베는 손이 무거워졌다'],
    king: ['명령을 묻기 시작했다', '명령을 따르는 마음이 굳었다'],
    names: '이름을 하나 더 기억했다',
  },
  gr: {
    hand: ['지키는 손이 늘었다', '불을 놓는 손이 무거워졌다'],
    king: ['우두머리의 명을 의심했다', '우두머리의 명을 따랐다'],
    names: '부를 이름이 늘었다',
  },
  // 외전 셋(막별/4막.md 7절)
  sam: {
    hand: ['단검을 거두는 손이 늘었다', '단검을 겨누는 손이 무거워졌다'],
    king: ['도련님의 말을 의심했다', '도련님의 말을 따랐다'],
    names: '부를 이름이 늘었다',
  },
  dwik: {
    hand: ['지키는 도끼가 무거워졌다', '두들기는 도끼가 무거워졌다'],
    king: ['부대의 명령을 의심했다', '부대의 명령을 따랐다'],
    names: '부를 이름이 늘었다',
  },
  eiris: {
    hand: ['숲 밖으로 손을 뻗었다', '활을 쥔 채 서 있었다'],
    king: ['원로들의 중립을 의심했다', '원로들의 중립을 따랐다'],
    names: '부를 이름이 늘었다',
  },
  // 외전 둘(막별/6막.md 8절)
  baldric: {
    hand: ['산 자로만 버티려 했다', '수레의 천을 걷었다'],
    king: ['원로회의 장부를 의심했다', '원로회의 장부를 따랐다'],
    names: '쓰러진 병사의 이름을 기억했다',
  },
  teo: {
    hand: ['업어서 데려가는 손이 늘었다', '칼을 쥔 손이 무거워졌다'],
    king: ['벽의 명령을 의심했다', '벽의 명령을 따랐다'],
    names: '부를 이름이 늘었다',
  },
};

export function statDelta(now: Stats, before: Stats | null | undefined): Stats {
  const b = before ?? now;
  return { hand: now.hand - b.hand, king: now.king - b.king, names: now.names - b.names };
}

/** 움직인 수치만, 손 · 왕 · 이름 순서로 */
export function traceLines(route: RouteId, d: Stats): string[] {
  const t = TEXT[route];
  const out: string[] = [];
  if (d.hand) out.push(t.hand[d.hand > 0 ? 0 : 1]);
  if (d.king) out.push(t.king[d.king > 0 ? 0 : 1]);
  if (d.names > 0) out.push(t.names);
  return out;
}

/** 장갑 문양의 빛깔: 여는 쪽은 푸른빛, 부수는 쪽은 붉은빛, 가운데는 금빛 */
export function crestTint(hand: number): number {
  if (hand >= 2) return 0x8ec8ea;
  if (hand === 1) return 0xb6cfc0;
  if (hand === 0) return 0xd9a85b;
  if (hand === -1) return 0xe0906a;
  return 0xe8664a;
}
