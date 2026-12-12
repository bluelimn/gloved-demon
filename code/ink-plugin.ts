import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { Compiler, CompilerOptions } from 'inkjs/full';

/**
 * ink 대본(story/<루트>/main.ink)을 빌드할 때 JSON 으로 바꾼다.
 * 게임 코드는 `import json from '../../story/chail/main.ink'` 로 받아 inkjs 의 Story 에 넣는다.
 * INCLUDE 로 불러온 장 파일이 바뀌어도 다시 변환되도록 감시 목록에 넣는다.
 */
export interface InkCompileResult {
  json: string;
  files: string[];
  warnings: string[];
}

const stripBom = (s: string) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

export function compileInk(file: string): InkCompileResult {
  const root = dirname(file);
  const files = new Set<string>([file]);
  const errors: string[] = [];
  const warnings: string[] = [];
  const fileHandler = {
    ResolveInkFilename: (name: string) => resolve(root, name),
    LoadInkFileContents: (name: string) => {
      const path = resolve(root, name);
      files.add(path);
      return stripBom(readFileSync(path, 'utf8'));
    },
  };
  const options = new CompilerOptions(
    file,
    [],
    false,
    (message, type) => {
      if (type === 2) errors.push(message);
      else warnings.push(message);
    },
    fileHandler,
  );
  const compiler = new Compiler(stripBom(readFileSync(file, 'utf8')), options);
  const story = compiler.Compile();
  if (errors.length || !story) {
    throw new Error(`ink 변환 실패 (${file}):\n${errors.join('\n')}`);
  }
  return { json: story.ToJson() as string, files: [...files], warnings };
}

export function inkPlugin(): Plugin {
  return {
    name: 'ink-story',
    load(id) {
      const path = id.split('?')[0];
      if (!path.endsWith('.ink')) return null;
      const result = compileInk(path);
      for (const f of result.files) this.addWatchFile(f);
      for (const w of result.warnings) this.warn(w);
      return { code: `export default ${JSON.stringify(result.json)};`, map: null };
    },
    // Vitest 의 파일 캐시는 main.ink 내용만 보고 INCLUDE 한 장 파일의 변경을 모른다 — 대본은 캐시하지 않는다
    configureVitest(ctx) {
      ctx.defineCacheKeyGenerator(({ id }) => (id.split('?')[0].endsWith('.ink') ? false : undefined));
    },
  };
}
