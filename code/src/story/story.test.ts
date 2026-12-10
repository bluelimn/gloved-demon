import { describe, expect, it } from 'vitest';
import sources from '../../../img/sources.json';
import { BGM_KEYS } from '../audio/music';
import { SFX_KEYS } from '../audio/sfx';
import { BATTLES } from '../battle/maps';
import { CHAPTERS, MINIGAMES, ROUTES } from './routes';
import { parseTags, StoryRunner, type Beat } from './runner';
import { parseSpeaker } from './speakers';

const declared = new Set(Object.keys(sources));

interface PathResult {
  beats: Beat[];
  quotes: Record<string, number>;
  vars: Record<string, unknown>;
}

/** 모든 갈래(선택지 × 미니게임 결과)를 끝까지 따라간다. */
function explore(json: string): { paths: PathResult[]; unknownNames: string[] } {
  const paths: PathResult[] = [];
  const unknownNames: string[] = [];
  const walk = (state: string | null, prefix: Beat[], quotes: Record<string, number>, chapter: string, depth: number) => {
    expect(depth).toBeLessThan(50);
    const r = new StoryRunner(json, state);
    const beats = [...prefix];
    const q = { ...quotes };
    let ch = chapter;
    for (let guard = 0; guard < 5000; guard++) {
      const b = r.next();
      beats.push(b);
      if (b.type === 'line' && 'quote' in b.tags) q[ch] = (q[ch] ?? 0) + 1;
      if (b.type === 'command' && b.name === 'chapter') ch = b.args[0];
      const branchVar =
        b.type === 'command' && b.name === 'minigame'
          ? { name: b.args[1], values: [0, 1, 2] }
          : b.type === 'command' && b.name === 'battle' && b.args[1]
            ? { name: b.args[1], values: Object.keys(BATTLES[b.args[0]]?.results ?? { 1: '' }).map(Number) }
            : null;
      if (branchVar) {
        const snap = r.saveState();
        for (const result of branchVar.values) {
          const branch = new StoryRunner(json, snap);
          branch.setVar(branchVar.name, result);
          walk(branch.saveState(), beats, q, ch, depth + 1);
        }
        unknownNames.push(...r.unknownNames);
        return;
      }
      if (b.type === 'choices') {
        const snap = r.saveState();
        for (const c of b.choices) {
          const branch = new StoryRunner(json, snap);
          branch.choose(c.index);
          walk(branch.saveState(), beats, q, ch, depth + 1);
        }
        unknownNames.push(...r.unknownNames);
        return;
      }
      if (b.type === 'end') {
        const vars: Record<string, unknown> = {};
        for (const v of ['hand', 'king', 'names']) vars[v] = r.getVar(v);
        paths.push({ beats, quotes: q, vars });
        unknownNames.push(...r.unknownNames);
        return;
      }
    }
    throw new Error('끝나지 않는 갈래');
  };
  walk(null, [], {}, '', 0);
  return { paths, unknownNames };
}

describe('대본 형식', () => {
  it('「이름: 대사」를 말하는 사람과 대사로 나눈다', () => {
    expect(parseSpeaker('차일: 차일입니다.').speaker?.id).toBe('chail');
    expect(parseSpeaker('누군가: 이게 뭐야.').speaker).toEqual({ name: '누군가', id: null, color: '#bdb4a5' });
    expect(parseSpeaker('무기다.').speaker).toBeNull();
    expect(parseSpeaker('그러니까: 아무개').unknownName).toBe('그러니까');
  });

  it('태그를 읽는다', () => {
    expect(parseTags(['bg: bg.village_ditch', ' quote ', 'face:smile'])).toEqual({ bg: 'bg.village_ditch', quote: '', face: 'smile' });
  });
});

describe('차일 루트 대본', () => {
  const { paths, unknownNames } = explore(ROUTES.chail.json);

  it('모든 갈래가 장 끝과 시험판 끝에 닿는다', () => {
    expect(paths.length).toBe(9);
    for (const p of paths) {
      const cmds = p.beats.filter((b) => b.type === 'command').map((b) => (b as { name: string }).name);
      expect(cmds).toContain('chapter');
      expect(cmds).toContain('chapter_end');
      expect(cmds.at(-1)).toBe('end_trial');
      expect(p.beats.filter((b) => b.type === 'line').length).toBeGreaterThan(40);
    }
  });

  it('모르는 이름으로 말하는 줄이 없다', () => {
    expect(unknownNames).toEqual([]);
  });

  it('원작 명대사는 장마다 2~5개다(설계서 5.1)', () => {
    for (const p of paths) {
      for (const [ch, n] of Object.entries(p.quotes)) {
        expect(n, ch).toBeGreaterThanOrEqual(2);
        expect(n, ch).toBeLessThanOrEqual(5);
      }
    }
  });

  it('태그와 명령이 가리키는 그림·소리·장·미니게임이 모두 있다', () => {
    const bgm = new Set<string>([...BGM_KEYS, 'none']);
    const sfx = new Set<string>(SFX_KEYS);
    for (const p of paths) {
      for (const b of p.beats) {
        if (b.type === 'end' || b.type === 'choices') continue;
        const t = b.tags;
        if (t.bg) expect(declared.has(t.bg), t.bg).toBe(true);
        if (t.cg && t.cg !== 'none') expect(declared.has(t.cg), t.cg).toBe(true);
        if (t.bgm) expect(bgm.has(t.bgm), t.bgm).toBe(true);
        if (t.sfx) expect(sfx.has(t.sfx), t.sfx).toBe(true);
        if (b.type === 'line' && b.speaker?.id) {
          expect(declared.has(`portrait.${b.speaker.id}.base`), b.speaker.id).toBe(true);
          if (t.face) expect(declared.has(`portrait.${b.speaker.id}.${t.face}`), `${b.speaker.id}.${t.face}`).toBe(true);
        }
        if (b.type === 'command') {
          if (b.name === 'chapter' || b.name === 'chapter_end') expect(CHAPTERS[b.args[0]], b.args[0]).toBeTruthy();
          if (b.name === 'minigame') expect(MINIGAMES[b.args[0]], b.args[0]).toBeTruthy();
          if (b.name === 'battle') {
            expect(BATTLES[b.args[0]], b.args[0]).toBeTruthy();
            for (const kv of b.args.slice(2)) expect(kv, '전투에 넘기는 값은 이름=변수').toMatch(/^\w+=\w+$/);
          }
        }
      }
    }
  });

  it('카르단에게 원작대로 받아치면 「이름」이 오른다', () => {
    const named = paths.filter((p) => p.vars.names === 1).length;
    expect(named).toBe(3);
  });
});

describe('저장과 이어하기', () => {
  it('저장한 상태에서 다시 열면 같은 다음 박자가 나온다', () => {
    const json = ROUTES.chail.json;
    const a = new StoryRunner(json);
    for (let i = 0; i < 12; i++) a.next();
    const state = a.saveState();
    const expected = a.next();
    const b = new StoryRunner(json, state);
    expect(b.next()).toEqual(expected);
  });
});
