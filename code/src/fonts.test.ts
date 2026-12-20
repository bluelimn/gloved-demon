import { describe, expect, it } from 'vitest';
import glyphs from 'pretendard/subset_glyphs.txt?raw';
import { SYMBOL_CHARS } from './fonts';
import { ROUTES } from './story/routes';

/** 전체 Pretendard 에도 없어 원래부터 기기 글꼴로 그려지는 기호 */
const SYSTEM_ONLY = new Set(['♮', '🔒', '✕', '❝']);
/** subset_glyphs.txt 에는 있지만 상용 한글판 글꼴 파일에는 없는 글자(fontTools 로 확인, 2026-12-20) */
const LISTED_BUT_ABSENT = new Set(['❤']);

const covered = (ch: string): boolean => (glyphs.includes(ch) && !LISTED_BUT_ABSENT.has(ch)) || SYMBOL_CHARS.includes(ch) || SYSTEM_ONLY.has(ch);

function missing(texts: Iterable<string>): string[] {
  const out = new Set<string>();
  for (const t of texts) for (const ch of t) if (ch.codePointAt(0)! > 0x7e && !/\s/.test(ch) && !covered(ch)) out.add(ch);
  return [...out];
}

function strings(node: unknown, out: string[]): string[] {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) for (const v of node) strings(v, out);
  else if (node && typeof node === 'object') for (const v of Object.values(node)) strings(v, out);
  return out;
}

const sources = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts', '!./**/*.d.ts'], { query: '?raw', import: 'default', eager: true });
/** 코드의 문자열(따옴표 · 백틱 안). 주석의 글은 화면에 나오지 않으니 세지 않는다 */
const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;

describe('글꼴(정식판 1.0: 상용 한글판 + 기호 조각)', () => {
  it('모든 루트의 대본에 쓴 글자가 글꼴에 있다 — 없으면 다른 글자로 바꾸거나 fonts.ts 에 조각을 더한다', () => {
    const texts = Object.values(ROUTES).flatMap((r) => strings(JSON.parse(r.json), []));
    expect(missing(texts)).toEqual([]);
  });

  it('코드가 화면에 쓰는 글자(문자열)가 글꼴에 있다', () => {
    const texts = Object.values(sources).flatMap((src) => src.match(LITERAL) ?? []);
    expect(texts.length).toBeGreaterThan(1000);
    expect(missing(texts)).toEqual([]);
  });
});
