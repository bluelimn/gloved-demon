import { Story } from 'inkjs';
import { parseSpeaker, type Speaker } from './speakers';

/**
 * ink 대본을 한 박자(beat)씩 꺼내 주는 실행기. 화면(Phaser)과 떨어져 있어서 테스트에서 그대로 돈다.
 *
 * 대본 약속(설계서 10.3)
 *  - 「이름: 대사」 = 대사, 그 밖의 줄 = 해설
 *  - 줄 끝의 태그: # bg: 키 · # cg: 키(none 이면 걷기) · # bgm: 곡(none 이면 끄기) · # sfx: 소리 · # face: 표정 · # quote(원작 명대사)
 *  - 「@이름 인자…」 줄 = 게임 명령. @major / @timed 초 는 바로 다음 선택지에 붙고, 나머지는 화면이 처리한다
 *    (@chapter 장 · @chapter_end 장 · @minigame ID 변수 · @battle 전투ID 변수 [이름=변수…] · @defense 디펜스ID 변수 [이름=변수…] ·
 *    @journey 지도ID 변수 · @ending 엔딩ID(이른 엔딩) · @final 엔딩ID(최종 엔딩 · 진엔딩, 결말.md) · @leave 인물 · @clear · @shake · @flash · @wait ms · @act_end 결산ID(막 결산, 옛 이름 @end_trial) · @end_prologue · @name 이름수첩ID)
 *    @battle 의 변수에는 이긴 결과 번호(1 이상)가 들어가고, 이름=변수 는 전투에 넘기는 값이다(예: warriors=elders_saved).
 *    @journey 의 변수에는 지금 노드가 들어 있고, 지도에서 고른 노드로 바뀐다.
 */
export type Tags = Record<string, string>;

export interface LineBeat {
  type: 'line';
  speaker: Speaker | null;
  text: string;
  tags: Tags;
  /** 읽은 문장 표시용(말한 사람 + 대사) */
  hash: number;
}

export interface CommandBeat {
  type: 'command';
  name: string;
  args: string[];
  tags: Tags;
}

export interface ChoiceOption {
  index: number;
  text: string;
}

export interface ChoiceBeat {
  type: 'choices';
  choices: ChoiceOption[];
  /** 큰 선택(금빛 테두리, 흐름도에 남음) */
  major: boolean;
  /** 제한 시간(초) — 말장난(MG02). 시간이 다 되면 마지막 선택지 */
  timed: number | null;
  /** 제한 시간 선택지 위의 말(`@timed 초 말…`). 없으면 「말장난」 */
  timedLabel?: string;
}

export interface EndBeat {
  type: 'end';
}

export type Beat = LineBeat | CommandBeat | ChoiceBeat | EndBeat;

export function parseTags(raw: string[] | null | undefined): Tags {
  const tags: Tags = {};
  for (const t of raw ?? []) {
    const s = t.trim();
    if (!s) continue;
    const i = s.indexOf(':');
    if (i < 0) tags[s] = '';
    else tags[s.slice(0, i).trim()] = s.slice(i + 1).trim();
  }
  return tags;
}

/** FNV-1a 32비트 */
export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class StoryRunner {
  readonly story: Story;
  private pendingMajor = false;
  private pendingTimed: number | null = null;
  private pendingTimedLabel: string | undefined = undefined;
  /** 대본에서 「이름: 」꼴인데 모르는 이름(테스트가 확인) */
  readonly unknownNames: string[] = [];

  constructor(json: string, state?: string | null) {
    this.story = new Story(json);
    this.story.onError = (message, type) => {
      if (type === 2) throw new Error(`ink: ${message}`);
      console.warn(`ink: ${message}`);
    };
    if (state) this.story.state.LoadJson(state);
  }

  next(): Beat {
    for (;;) {
      if (this.story.canContinue) {
        const raw = (this.story.Continue() ?? '').trim();
        const tags = parseTags(this.story.currentTags);
        if (!raw) {
          if (Object.keys(tags).length) return { type: 'command', name: 'tags', args: [], tags };
          continue;
        }
        if (raw.startsWith('@')) {
          const [name, ...args] = raw.slice(1).trim().split(/\s+/);
          if (name === 'major') {
            this.pendingMajor = true;
            continue;
          }
          if (name === 'timed') {
            this.pendingTimed = Number(args[0]) || null;
            this.pendingTimedLabel = args.slice(1).join(' ') || undefined;
            continue;
          }
          return { type: 'command', name, args, tags };
        }
        const { speaker, body, unknownName } = parseSpeaker(raw);
        if (unknownName) this.unknownNames.push(unknownName);
        return { type: 'line', speaker, text: body, tags, hash: hashText(`${speaker?.name ?? ''}|${body}`) };
      }
      const choices = this.story.currentChoices;
      if (choices.length) {
        return {
          type: 'choices',
          choices: choices.map((c) => ({ index: c.index, text: c.text })),
          major: this.pendingMajor,
          timed: this.pendingTimed,
          ...(this.pendingTimedLabel ? { timedLabel: this.pendingTimedLabel } : {}),
        };
      }
      return { type: 'end' };
    }
  }

  choose(index: number): void {
    this.story.ChooseChoiceIndex(index);
    this.pendingMajor = false;
    this.pendingTimed = null;
    this.pendingTimedLabel = undefined;
  }

  saveState(): string {
    return this.story.state.toJson();
  }

  /** 같은 대본에서 저장해 둔 상태로 되돌린다(대본을 다시 읽지 않아 빠르다). */
  loadState(state: string): void {
    this.story.state.LoadJson(state);
    this.pendingMajor = false;
    this.pendingTimed = null;
    this.pendingTimedLabel = undefined;
  }

  getVar(name: string): unknown {
    return this.story.variablesState.$(name);
  }

  setVar(name: string, value: number | string | boolean): void {
    this.story.variablesState.$(name, value);
  }
}
