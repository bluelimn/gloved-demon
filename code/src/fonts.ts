// 쓰는 굵기(보통·굵게)의 woff2 만 직접 등록한다. Pretendard — SIL Open Font License 1.1.
import pretendardBold from 'pretendard/dist/web/static/woff2/Pretendard-Bold.woff2?url';
import pretendardRegular from 'pretendard/dist/web/static/woff2/Pretendard-Regular.woff2?url';

export const FONT_FAMILY = 'Pretendard';

const FACES: Array<[url: string, descriptors: FontFaceDescriptors]> = [
  [pretendardRegular, { weight: '400' }],
  [pretendardBold, { weight: '700' }],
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
