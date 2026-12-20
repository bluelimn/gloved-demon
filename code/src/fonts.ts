// Pretendard — SIL Open Font License 1.1(public/licenses). 글꼴 저자가 배포한 파일을 고치지 않고 그대로 쓴다.
// 본문: 상용 한글 2,350자 + 라틴판(woff2-subset, 굵기마다 약 270KB — 전체판의 1/3). 게임 글에 쓰는 한글은 모두 들어 있다(fonts.test.ts).
import bold from 'pretendard/dist/web/static/woff2-subset/Pretendard-Bold.subset.woff2?url';
import regular from 'pretendard/dist/web/static/woff2-subset/Pretendard-Regular.subset.woff2?url';
// 상용 한글판에 없는 기호(＋ Ⅱ ◆ ▼ ◀ ▶ ▲)는 저자가 나눠 둔 조각(woff2-dynamic-subset) 가운데 그 기호가 든 것만 그 글자 범위에 붙인다.
// 대신 그리게 두면 안드로이드에서 ▶ · ◀ 가 컬러 이모지로 나올 수 있다.
import b0 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Bold.subset.0.woff2?url';
import b76 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Bold.subset.76.woff2?url';
import b77 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Bold.subset.77.woff2?url';
import b82 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Bold.subset.82.woff2?url';
import b83 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Bold.subset.83.woff2?url';
import b85 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Bold.subset.85.woff2?url';
import r0 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Regular.subset.0.woff2?url';
import r76 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Regular.subset.76.woff2?url';
import r77 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Regular.subset.77.woff2?url';
import r82 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Regular.subset.82.woff2?url';
import r83 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Regular.subset.83.woff2?url';
import r85 from 'pretendard/dist/web/static/woff2-dynamic-subset/Pretendard-Regular.subset.85.woff2?url';

export const FONT_FAMILY = 'Pretendard';

/** 조각에서 가져오는 기호(조각 번호 → 그 조각에서 쓰는 글자) */
const SYMBOL_CHUNKS: Array<[regular: string, bold: string, chars: string]> = [
  [r0, b0, '＋'],
  [r76, b76, 'Ⅱ'],
  [r77, b77, '◆'],
  [r82, b82, '▼'],
  [r83, b83, '◀'],
  [r85, b85, '▶▲'],
];

/** 상용 한글판에 없어 조각에서 가져오는 기호 전부(fonts.test.ts 가 읽는다) */
export const SYMBOL_CHARS = SYMBOL_CHUNKS.map(([, , c]) => c).join('');

const hex = (cp: number) => cp.toString(16).toUpperCase();

/** 기호를 뺀 나머지 전부 — 본문 글꼴이 맡는 범위 */
function bodyRange(): string {
  const cuts = [...SYMBOL_CHARS].map((c) => c.codePointAt(0)!).sort((a, b) => a - b);
  const parts: string[] = [];
  let from = 0;
  for (const cp of cuts) {
    if (cp > from) parts.push(`U+${hex(from)}-${hex(cp - 1)}`);
    from = cp + 1;
  }
  parts.push(`U+${hex(from)}-10FFFF`);
  return parts.join(', ');
}

const FACES: Array<[url: string, descriptors: FontFaceDescriptors]> = [
  [regular, { weight: '400', unicodeRange: bodyRange() }],
  [bold, { weight: '700', unicodeRange: bodyRange() }],
  ...SYMBOL_CHUNKS.flatMap(([r, b, chars]): Array<[string, FontFaceDescriptors]> => {
    const unicodeRange = [...chars].map((c) => `U+${hex(c.codePointAt(0)!)}`).join(', ');
    return [
      [r, { weight: '400', unicodeRange }],
      [b, { weight: '700', unicodeRange }],
    ];
  }),
];

export async function loadFonts(): Promise<void> {
  await Promise.all(
    FACES.map(async ([url, descriptors]) => {
      const face = new FontFace(FONT_FAMILY, `url(${url}) format('woff2')`, descriptors);
      await face.load();
      document.fonts.add(face);
    }),
  );
}
