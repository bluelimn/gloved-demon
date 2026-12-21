/**
 * 곡 악보(켈리game 형식). 성부마다 글자 한 줄: 「음이름[:길이]」를 빈칸으로 잇는다.
 *  - 음이름: C4, F#3, Bb2 … (A4 = 440Hz)   - 쉼표: -   - 마디 구분 | 는 읽을 때 무시
 *  - 길이: 칸 수(기본 1). 한 박 = Song.div 칸
 *  - 타악 성부: k 낮은 북, t 통북, s 솔 북, h 방울, b 종
 * 성부 길이가 짧으면 그 성부만 따로 되풀이된다(예: 1마디 북 무늬 × 8).
 *
 * 음색은 칩튠이 아니라 이 게임의 무겁고 서정적인 결에 맞춘다(설계서 9장): 현악·목관 흉내, 낮은 북, 종.
 * 루트마다 결을 달리한다(M9 뒤): 차일은 바이올린 · 양철 피리 · 류트 · 탬버린의 지그, 용사는 합창 · 오르간 · 하프의 성가,
 * 마왕은 금관 · 나팔 · 합창 · 오르간 · 팀파니 · 징의 옥좌와 군림.
 *
 * 「손의 동기」(G5) — 짧은 음에서 5도 위로 길게 올라섰다가 한 음씩 내려온다(사라반드 리듬, 둘째 박에 무게).
 * 타이틀과 장 끝 징글에만 쓴다. 나머지 곡은 첫머리 · 박자 · 리듬 꼴을 저마다 달리해 선율이 겹치지 않게 한다(v1.1.1).
 * 켈리game 과 겹치지 않게: 점4분 리듬 · 이끔음 종지 · 작은북 행진을 쓰지 않는다.
 */
import type { Tone } from './synth';

export const BGM_KEYS = ['title', 'village', 'jig', 'journey', 'tension', 'battle', 'sad', 'holy', 'maou', 'throne', 'dominion', 'ending'] as const;
export type BgmKey = (typeof BGM_KEYS)[number];
/** 한 번만 울리는 징글(playJingle 전용) */
export const JINGLE_KEYS = ['chapter'] as const;
export type JingleKey = (typeof JINGLE_KEYS)[number];

export type Inst = Omit<Tone, 'freq' | 'to' | 'slide' | 'at' | 'len'>;
export type Track =
  /** gate: 음 길이 중 실제로 누르는 비율(기본 0.9, 작을수록 스타카토) */
  | { inst: Inst; seq: string; gate?: number }
  /** drums: 타악 음량 배율 */
  | { drums: number; seq: string };

export interface Song {
  bpm: number;
  /** 한 박을 몇 칸으로 나누나(2 = 8분음표, 4 = 16분음표) */
  div: number;
  loop: boolean;
  tracks: Track[];
}

const SEMITONE: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

/** 'A4' → 440. 읽을 수 없으면 NaN */
export function noteFreq(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) return NaN;
  const n = SEMITONE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (n / 12);
}

export interface NoteEvent {
  step: number;
  len: number;
  token: string;
}

export function parseSeq(seq: string): { events: NoteEvent[]; steps: number } {
  const events: NoteEvent[] = [];
  let step = 0;
  for (const word of seq.split(/\s+/)) {
    if (!word || word === '|') continue;
    const [token, l] = word.split(':');
    const len = l ? Number(l) : 1;
    if (!(len > 0)) continue;
    if (token !== '-') events.push({ step, len, token });
    step += len;
  }
  return { events, steps: step };
}

export const DRUMS: Record<string, Tone[]> = {
  k: [
    { wave: 'triangle', freq: 110, to: 45, decay: 0.25, vol: 0.6 },
    { wave: 'noise', freq: 600, to: 150, decay: 0.05, vol: 0.15 },
  ],
  t: [{ wave: 'triangle', freq: 165, to: 92, decay: 0.18, vol: 0.38 }],
  s: [{ wave: 'noise', freq: 3000, filter: 'bandpass', q: 1, decay: 0.12, vol: 0.18 }],
  h: [{ wave: 'noise', freq: 8000, filter: 'highpass', decay: 0.04, vol: 0.09 }],
  b: [
    { wave: 'sine', freq: 1318, decay: 1.2, vol: 0.1 },
    { wave: 'sine', freq: 2637, decay: 0.6, vol: 0.04 },
  ],
  /** 팀파니(낮은 · 높은 — 5도 위) */
  T: [
    { wave: 'triangle', freq: 98, to: 82, slide: 0.4, decay: 0.75, vol: 0.5 },
    { wave: 'sine', freq: 196, to: 165, slide: 0.3, decay: 0.35, vol: 0.12 },
    { wave: 'noise', freq: 500, decay: 0.05, vol: 0.12 },
  ],
  U: [
    { wave: 'triangle', freq: 147, to: 123, slide: 0.4, decay: 0.65, vol: 0.42 },
    { wave: 'sine', freq: 294, to: 247, slide: 0.3, decay: 0.3, vol: 0.1 },
    { wave: 'noise', freq: 600, decay: 0.05, vol: 0.1 },
  ],
  /** 징(길게 울리며 사라진다) */
  g: [
    { wave: 'sine', freq: 98, decay: 3.2, vol: 0.22 },
    { wave: 'sine', freq: 207, decay: 2.4, vol: 0.1 },
    { wave: 'sine', freq: 331, decay: 1.6, vol: 0.05 },
    { wave: 'noise', freq: 1800, filter: 'bandpass', q: 0.8, decay: 1.4, vol: 0.05 },
  ],
  /** 심벌 */
  c: [{ wave: 'noise', freq: 6500, filter: 'highpass', decay: 1.3, vol: 0.07 }],
  /** 탬버린(방울 달린 북) */
  r: [
    { wave: 'noise', freq: 9000, filter: 'highpass', decay: 0.1, vol: 0.1 },
    { wave: 'noise', freq: 5200, filter: 'bandpass', q: 4, decay: 0.16, vol: 0.06 },
  ],
  /** 손뼉 */
  w: [
    { wave: 'noise', freq: 1400, filter: 'bandpass', q: 1.5, decay: 0.09, vol: 0.2 },
    { wave: 'noise', freq: 2600, filter: 'bandpass', q: 2, at: 0.012, decay: 0.07, vol: 0.1 },
  ],
};

// ───────── 악보 줄이기 도우미 ─────────

/** 화음을 오르내리는 분산화음 n칸 */
const arp = (chord: string, n = 8) => {
  const c = chord.split(' ');
  const cycle = [...c, ...c.slice(1, -1).reverse()];
  return Array.from({ length: n }, (_, i) => cycle[i % cycle.length]).join(' ');
};
/** 마디마다 온음표 하나(len 칸) */
const whole = (notes: string, len = 8) =>
  notes
    .split(' ')
    .map((n) => `${n}:${len}`)
    .join(' ');
/** 낮은 현의 걸음: 뿌리음과 그 옥타브를 8분음표로 번갈아 n칸 */
const pump = (lo: string, hi: string, n = 8) => Array.from({ length: n }, (_, i) => (i % 2 ? hi : lo)).join(' ');
/** 몰아치는 베이스 한 마디(3 + 3 + 2 — 둘째 박 앞당김) */
const drive = (lo: string, hi: string) => `${lo}:2 ${lo} ${lo} ${hi}:2 ${lo} ${hi}`;
/** 화음 이름 → 소리 줄(분산화음 · 류트에 쓴다) */
const spread = (chords: string[], shapes: Record<string, string>) => chords.map((c) => shapes[c]).join(' ');

// ───────── 악기 ─────────

/** 숨 섞인 피리 */
const FLUTE: Inst = { wave: 'sine', vol: 0.2, attack: 0.05, decay: 0.2, sustain: 0.75, release: 0.18, vib: 5, vibDepth: 0.007 };
/** 활로 긋는 바이올린 흉내 */
const FIDDLE: Inst = { wave: 'saw', cutoff: 2200, q: 1, vol: 0.07, attack: 0.04, decay: 0.15, sustain: 0.7, release: 0.12, vib: 6, vibDepth: 0.006 };
/** 어둡게 긋는 비올라(타이틀 · 마왕의 윗선율) */
const VIOLA: Inst = { wave: 'saw', cutoff: 1500, q: 0.8, vol: 0.075, attack: 0.12, decay: 0.3, sustain: 0.8, release: 0.35, vib: 5, vibDepth: 0.006 };
/** 천천히 부풀어 오르는 현악 바탕 */
const STRINGS: Inst = { wave: 'saw', cutoff: 1300, q: 0.7, vol: 0.045, attack: 0.35, decay: 0.3, sustain: 0.85, release: 0.6, vib: 4.5, vibDepth: 0.004 };
/** 낮은 현(첼로 흉내) */
const CELLO: Inst = { wave: 'saw', cutoff: 700, q: 0.7, vol: 0.09, attack: 0.2, decay: 0.3, sustain: 0.8, release: 0.4 };
/** 퉁기고 사라지는 하프 */
const HARP: Inst = { wave: 'triangle', vol: 0.13, attack: 0.003, decay: 0.9, sustain: 0, release: 0.05 };
/** 오르골 · 유리종(길게 울리고 사라진다) */
const CHIME: Inst = { wave: 'sine', vol: 0.07, attack: 0.002, decay: 1.8, sustain: 0, release: 0.05 };
/** 현을 손가락으로 퉁기는 베이스 */
const PIZZ: Inst = { wave: 'triangle', vol: 0.22, attack: 0.003, decay: 0.28, sustain: 0, release: 0.04 };
/** 일꾼의 피리(코맹맹이 목관) */
const REED: Inst = { wave: 'pulse', duty: 0.3, cutoff: 1700, q: 0.8, vol: 0.075, attack: 0.04, decay: 0.15, sustain: 0.75, release: 0.12, vib: 5.5, vibDepth: 0.005 };
/** 멀리서 부는 둥근 뿔피리 */
const HORN: Inst = { wave: 'triangle', vol: 0.16, attack: 0.18, decay: 0.3, sustain: 0.8, release: 0.4, vib: 4, vibDepth: 0.003 };
const BASS: Inst = { wave: 'triangle', vol: 0.26, attack: 0.004, decay: 0.06, sustain: 0.8, release: 0.05 };
/** 금관(호른 · 트롬본 묶음): 둥글고 무겁게 부푼다 — 마왕의 옥좌 */
const BRASS: Inst = { wave: 'saw', cutoff: 1150, q: 1.1, vol: 0.1, attack: 0.07, decay: 0.2, sustain: 0.85, release: 0.25, vib: 4.5, vibDepth: 0.003 };
/** 나팔(트럼펫): 밝고 곧게 뻗는다 */
const TRUMPET: Inst = { wave: 'saw', cutoff: 2600, q: 1.4, vol: 0.07, attack: 0.03, decay: 0.12, sustain: 0.78, release: 0.12, vib: 5, vibDepth: 0.004 };
/** 합창(「아」 소리): 톱니파를 모음 하나의 울림 자리에 가둔다 */
const CHOIR: Inst = { wave: 'saw', filter: 'bandpass', cutoff: 950, q: 1.1, vol: 0.16, attack: 0.45, decay: 0.3, sustain: 0.9, release: 0.7, vib: 5, vibDepth: 0.007 };
/** 파이프 오르간: 비브라토 없이 곧게, 누르는 동안 그대로 */
const ORGAN: Inst = { wave: 'pulse', duty: 0.5, cutoff: 1500, q: 0.7, vol: 0.045, attack: 0.03, decay: 0.05, sustain: 1, release: 0.18 };
/** 양철 피리: 피리보다 밝고 떨림이 빠르다 */
const WHISTLE: Inst = { wave: 'triangle', vol: 0.065, attack: 0.015, decay: 0.08, sustain: 0.8, release: 0.06, vib: 6.5, vibDepth: 0.008 };
/** 류트: 퉁기면 밝게 튀고 금방 잦아든다 */
const LUTE: Inst = { wave: 'saw', cutoff: 2600, q: 0.9, vol: 0.1, attack: 0.002, decay: 0.45, sustain: 0, release: 0.05 };
/** 콘트라베이스: 첼로보다 한 옥타브 아래를 어둡게 */
const CONTRABASS: Inst = { wave: 'saw', cutoff: 480, q: 0.7, vol: 0.08, attack: 0.08, decay: 0.3, sustain: 0.85, release: 0.3 };

// ───────── 곡 ─────────

export const SONGS: Record<BgmKey | JingleKey, Song> = {
  /**
   * 타이틀 「누구의 손으로」 — 라 도리아(시♮), 3/4 사라반드. 비올라가 손의 동기를 처음 부르고,
   * 열린 5도의 현이 받치며, 악구 끝마다 오르골이 대답한다. 종지는 이끔음 없이 VII → i(다장조 → 라단조).
   */
  title: {
    bpm: 66,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: VIOLA,
        gate: 0.95,
        seq: `D4:2 A4:4 | G4:2 F4:2 E4:2 | F4:2 D4:4 | C4:6 |
              D4:2 A4:4 | B4:2 A4:2 G4:2 | G4:2 E4:2 C4:2 | D4:6 |
              F4:2 C5:4 | B4:2 A4:2 G4:2 | A4:2 E5:4 | D5:6 |
              C5:2 A4:4 | G4:2 F4:2 E4:2 | A4:2 G4:2 E4:2 | D4:6`,
      },
      { inst: CELLO, seq: whole('D2 C2 D2 C2 D2 G1 C2 D2 F2 G1 A1 G1 F2 C2 C2 D2', 6) },
      { inst: STRINGS, seq: whole('A3 G3 A3 G3 A3 D4 G3 A3 C4 D4 E4 D4 C4 G3 G3 A3', 6) },
      { inst: STRINGS, seq: whole('F3 E3 F3 E3 F3 B3 E3 F3 A3 B3 C4 B3 A3 E3 E3 F3', 6) },
      {
        inst: CHIME,
        seq: `-:18 -:2 G5:2 E5:2 | -:18 -:2 A5:2 D5:2 | -:18 -:2 B5:2 G5:2 | -:18 -:2 E5:2 D5:2`,
      },
      { drums: 0.35, seq: 'k:12' },
      { drums: 0.5, seq: 'b:48' },
    ],
  },

  /** 마을 「일꾼의 노래」 — 라 믹솔리디아(도♮). 삽질 같은 낮은 북 위로 피리가 부르고, 두 번째에는 바이올린이 높게 얹힌다. */
  village: {
    bpm: 96,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: REED,
        seq: `D4:2 F#4:2 A4:2 A4:2 | B4 A4 G4 F#4 E4:4 | D4:2 F#4:2 A4:2 D5:2 | C5 B4 A4 G4 A4:4 |
              F#5:2 E5:2 D5:2 C5:2 | B4 C5 D5 B4 A4:4 | G4:2 B4:2 A4 G4 F#4 E4 | D4:6 -:2`,
      },
      {
        inst: { ...FIDDLE, vol: 0.045 },
        seq: `-:64 | A5:8 | B5:4 A5:4 | F#5:8 | G5:4 E5:4 | F#5:8 | G5:4 A5:4 | A5:4 G5:2 E5:2 | F#5:8`,
      },
      {
        inst: PIZZ,
        gate: 0.6,
        seq: `D2:2 A2:2 D2:2 A2:2 | G2:2 D3:2 G2:2 D3:2 | D2:2 A2:2 D2:2 A2:2 | C3:2 G2:2 C3:2 G2:2 |
              D2:2 A2:2 D2:2 F#2:2 | G2:2 D3:2 G2:2 B2:2 | A2:2 E3:2 A2:2 C#3:2 | D2:2 A2:2 D2:4`,
      },
      { inst: STRINGS, seq: whole('F#3 B3 F#3 E3 F#3 B3 C#4 F#3') },
      // 둘째 · 넷째 박에 퉁기는 류트와 탬버린(M9 뒤: 악기 보강)
      { inst: LUTE, seq: '-:2 F#4:2 -:2 A4:2 | -:2 B3:2 -:2 D4:2 | -:2 F#4:2 -:2 A4:2 | -:2 E4:2 -:2 G4:2 | -:2 F#4:2 -:2 A4:2 | -:2 B3:2 -:2 D4:2 | -:2 C#4:2 -:2 E4:2 | -:2 F#4:2 -:2 A4:2' },
      { drums: 0.5, seq: 'k:2 h h t:2 h h' },
      { drums: 0.3, seq: '-:2 r:2 -:2 r:2' },
    ],
  },

  /** 여정 — 가 에올리아. 퉁기는 베이스가 걷고, 피리가 8분음표로 종종걸음 치다 길게 멈춘다(종지는 VII → i). */
  journey: {
    bpm: 88,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `E4 E4 A4 B4 C5:2 B4 A4 | B4:2 G4 A4 B4:4 | C5 C5 B4 A4 E5:2 D5 C5 | B4:6 G4:2 |
              A4 A4 C5 D5 F5:2 E5 D5 | E5:2 C5 D5 E5:4 | D5 D5 B4 A4 G4:2 B4:2 | A4:8`,
      },
      {
        inst: PIZZ,
        gate: 0.55,
        seq: `A2:2 C3:2 E3:2 C3:2 | G2:2 B2:2 D3:2 B2:2 | A2:2 C3:2 E3:2 G3:2 | E2:2 G2:2 B2:2 G2:2 |
              F2:2 A2:2 C3:2 A2:2 | C3:2 E3:2 G3:2 E3:2 | G2:2 B2:2 D3:2 B2:2 | A2:2 E3:2 A2:4`,
      },
      { inst: STRINGS, seq: whole('C4 B3 C4 B3 A3 G3 B3 C4') },
      { drums: 0.3, seq: 'k:4 t:4' },
    ],
  },

  /** 긴장 — 반음으로 맴도는 현의 떨림, 낮은 지속음, 심장 같은 북, 멀리서 한 번씩 울리는 유리종 */
  tension: {
    bpm: 66,
    div: 4,
    loop: true,
    tracks: [
      {
        inst: { ...FIDDLE, vol: 0.045 },
        gate: 0.5,
        seq: `A3:2 Bb3:2 A3:2 G#3:2 A3:2 Bb3:2 A3:2 F3:2 | A3:2 Bb3:2 A3:2 G#3:2 A3:2 C4:2 Bb3:2 A3:2`,
      },
      { inst: CELLO, seq: 'D2:32 Eb2:32 D2:32 C#2:32' },
      { inst: STRINGS, seq: 'D3:32 Eb3:32 F3:32 E3:32' },
      { inst: CHIME, seq: '-:56 G#5:8 -:56 A5:8' },
      { drums: 0.55, seq: 'k:2 t:2 -:12' },
    ],
  },

  /** 전투 — 라단조, 7/8(3+2+2)로 기우뚱 몰아친다. 바이올린이 라단조 화음을 차고 올라 한 음씩 쏟아져 내린다. */
  battle: {
    bpm: 150,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FIDDLE,
        gate: 0.85,
        seq: `A4:3 D5:2 F5:2 | F5:3 E5:2 D5:2 | C5:3 D5:2 E5:2 | A4:7 |
              F5:3 E5:2 F5:2 | A5:3 G5:2 F5:2 | E5:3 F5:2 G5:2 | A5:7 |
              Bb5:3 A5:2 G5:2 | F5:3 G5:2 A5:2 | G5:3 F5:2 E5:2 | D5:3 E5:2 C5:2 |
              D5:2 D5 A4:2 D5:2 | F5:2 F5 D5:2 F5:2 | A5:2 G5 F5:2 E5:2 | D5:7`,
      },
      {
        inst: BASS,
        gate: 0.6,
        seq: `D2:3 D3:2 A2:2 | D2:3 D3:2 A2:2 | C2:3 C3:2 G2:2 | A1:3 A2:2 E2:2 |
              D2:3 D3:2 A2:2 | F2:3 F3:2 C3:2 | C2:3 C3:2 G2:2 | A1:3 A2:2 E2:2 |
              G1:3 G2:2 D2:2 | F2:3 F3:2 C3:2 | C2:3 C3:2 G2:2 | C2:3 C3:2 G2:2 |
              D2:3 D3:2 A2:2 | Bb1:3 Bb2:2 F2:2 | C2:3 C3:2 G2:2 | D2:3 D3:2 A2:2`,
      },
      { inst: STRINGS, seq: 'F4:14 E4:14 F4:14 E4:14 D4:14 E4:14 F4:14 E4:7 F4:7' },
      // 마디 첫머리의 금관 한 방 · 팀파니(M9 뒤: 악기 보강)
      {
        inst: BRASS,
        gate: 0.7,
        seq: `D3:3 -:4 D3:3 -:4 C3:3 -:4 A2:3 -:4 | D3:3 -:4 F3:3 -:4 C3:3 -:4 A2:3 -:4 |
              G2:3 -:4 F3:3 -:4 C3:3 -:4 C3:3 -:4 | D3:3 -:4 Bb2:3 -:4 C3:3 -:4 D3:3 -:4`,
      },
      { drums: 0.6, seq: 'k h s k s k s' },
      { drums: 0.4, seq: 'T:7' },
    ],
  },

  /** 슬픔 — 바장조 3/4 자장가. 피리가 긴 음에서 3도 내려앉는 한숨으로 시작하고, 오르골이 화음을 하나씩 짚는다. */
  sad: {
    bpm: 54,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `C5:4 A4:2 | Bb4:2 A4:2 G4:2 | A4:4 F4:2 | G4:6 |
              C5:4 A4:2 | D5:2 C5:2 Bb4:2 | C5:2 Bb4:2 G4:2 | A4:6 |
              E5:4 C5:2 | D5:2 C5:2 Bb4:2 | C5:2 A4:2 F4:2 | G4:6 |
              Bb4:4 G4:2 | A4:2 F4:2 D4:2 | E4:2 G4:2 Bb4:2 | A4:6`,
      },
      {
        inst: CHIME,
        seq: [
          arp('C5 F5 A5', 6), arp('D5 G5 Bb5', 6), arp('C5 F5 A5', 6), arp('C5 E5 G5', 6),
          arp('C5 F5 A5', 6), arp('D5 F5 Bb5', 6), arp('C5 E5 G5', 6), arp('C5 F5 A5', 6),
          arp('C5 E5 A5', 6), arp('D5 F5 Bb5', 6), arp('C5 F5 A5', 6), arp('C5 E5 G5', 6),
          arp('D5 G5 Bb5', 6), arp('D5 F5 A5', 6), arp('C5 E5 G5', 6), arp('C5 F5 A5', 6),
        ].join(' | '),
      },
      { inst: CELLO, seq: whole('F2 G2 F2 C2 F2 Bb1 C2 F2 A1 Bb1 F2 C2 G2 D2 C2 F2', 6) },
      { inst: { ...STRINGS, vol: 0.035 }, seq: whole('A3 Bb3 A3 G3 A3 D4 G3 A3 C4 D4 C4 G3 Bb3 A3 G3 A3', 6) },
    ],
  },

  /**
   * 마왕 — 바단조 파사칼리아. 반음씩 내려앉는 「탄식의 베이스」가 되풀이되고(행진 북 없음),
   * 비올라가 한 음에 오래 머물다 반음 위를 스치고 내려오는 탄식을 부르면 먼 뿔피리가 대답한다. 네 마디마다 종.
   * 합창 · 오르간을 쓰지 않는다 — 현과 뿔피리만으로 홀로 선 밤(성가 「성역의 빛」과 결을 가른다).
   */
  maou: {
    bpm: 56,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: VIOLA,
        gate: 0.95,
        seq: `C5:4 Db5:2 C5:2 | Bb4:4 G4:4 | Ab4:2 C5:2 Eb5:4 | D5:4 B4:2 Ab4:2 |
              F4:4 Ab4:2 Db5:2 | C5:6 Bb4:2 | Ab4:2 Db5:2 F5:2 Eb5:2 | G4:8`,
      },
      { inst: HORN, seq: '-:32 | Ab3:8 | G3:8 | Ab3:4 Bb3:4 | G3:8' },
      { inst: CELLO, seq: 'F2:8 E2:8 Eb2:8 D2:8 Db2:8 C2:8 Db2:8 C2:8' },
      { inst: STRINGS, seq: whole('C4 C4 C4 B3 Ab3 G3 Ab3 G3') },
      { inst: STRINGS, seq: whole('Ab3 G3 Ab3 Ab3 F3 E3 F3 E3') },
      { drums: 0.5, seq: 'b:32' },
      { drums: 0.4, seq: 'k:16' },
    ],
  },

  /** 엔딩 — 라장조 3/4. 바이올린이 화음을 딛고 올라서며 길게 긋고, 하프가 받친다. 마지막은 IV → I(아멘 종지). */
  ending: {
    bpm: 76,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: { ...FIDDLE, vol: 0.13, attack: 0.1, release: 0.3, vib: 5.5, vibDepth: 0.008 },
        gate: 0.95,
        seq: `F#4:2 A4:2 D5:2 | E5:6 | D5:2 F#5:2 A5:2 | G5:6 |
              F#5:2 E5:2 D5:2 | B4:6 | E5:2 D5:2 C#5:2 | A4:6 |
              D5:2 F#5:2 B5:2 | A5:6 | G5:2 F#5:2 E5:2 | F#5:6 |
              E5:2 G5:2 B5:2 | A5:6 | B5:2 A5:2 G5:2 | F#5:6`,
      },
      {
        inst: HARP,
        seq: [
          arp('D3 A3 D4 F#4', 6), arp('A2 E3 A3 C#4', 6), arp('D3 A3 D4 F#4', 6), arp('A2 E3 A3 C#4', 6),
          arp('D3 A3 D4 F#4', 6), arp('G2 D3 G3 B3', 6), arp('A2 E3 A3 C#4', 6), arp('D3 A3 D4 F#4', 6),
          arp('B2 F#3 B3 D4', 6), arp('A2 E3 A3 C#4', 6), arp('G2 D3 G3 B3', 6), arp('D3 A3 D4 F#4', 6),
          arp('E3 B3 E4 G4', 6), arp('D3 A3 D4 F#4', 6), arp('G2 D3 G3 B3', 6), arp('D3 A3 D4 F#4', 6),
        ].join(' | '),
      },
      { inst: CELLO, seq: whole('D2 A1 D2 A1 D2 G1 A1 D2 B1 A1 G1 D2 E2 D2 G1 D2', 6) },
      { inst: STRINGS, seq: whole('F#4 E4 F#4 E4 F#4 D4 E4 F#4 D4 C#4 B3 A3 G3 F#3 B3 F#3', 6) },
      // 현의 선을 합창이 함께 부른다(M9 뒤: 악기 보강)
      { inst: { ...CHOIR, vol: 0.1 }, seq: whole('F#4 E4 F#4 E4 F#4 D4 E4 F#4 D4 C#4 B3 A3 G3 F#3 B3 F#3', 6) },
      { drums: 0.45, seq: 'b:48' },
    ],
  },

  /**
   * 마왕 · 옥좌 「검은 옥좌」 — 다단조 4/4. 금관이 한 음을 세 번 두드리고 올라서는 부름을 화음마다 옮겨 놓고(셋째 악구는 나팔이 겹친다),
   * 합창과 오르간이 깔리며 낮은 현이 8분음표로 걷는다. 팀파니 · 징 · 심벌. 프리기아의 ♭II(내림라장조)로 어둡게 부풀고, 종지는 VII → i.
   */
  throne: {
    bpm: 72,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: BRASS,
        gate: 0.85,
        seq: `C4:2 C4:2 C4:2 Eb4:2 | G4:4 C4:4 | Eb4:2 Eb4:2 Eb4:2 Ab4:2 | C5:4 Bb4:2 Ab4:2 |
              F4:2 F4:2 F4:2 Ab4:2 | C5:4 Db5:2 C5:2 | Ab4:2 Db5:2 F5:4 | F5:2 Eb5:2 Db5:4 |
              G4:2 G4:2 G4:2 C5:2 | Eb5:2 Eb5:2 Eb5:2 G5:2 | Ab5:4 Eb5:4 | F5:2 F5:2 D5:2 Bb4:2 |
              C5:2 C5:2 Ab4:2 F4:2 | G4:2 Bb4:2 D5:4 | C5:4 D5:4 | C5:8`,
      },
      { inst: TRUMPET, gate: 0.85, seq: '-:64 | G4:2 G4:2 G4:2 C5:2 | Eb5:2 Eb5:2 Eb5:2 G5:2 | Ab5:4 Eb5:4 | F5:2 F5:2 D5:2 Bb4:2 | -:32' },
      { inst: CHOIR, seq: 'Eb4:8 Eb4:8 Eb4:8 Eb4:8 F4:8 F4:8 F4:8 F4:8 | Eb4:8 Eb4:8 Eb4:8 F4:8 F4:8 G4:8 Eb4:4 F4:4 Eb4:8' },
      { inst: { ...CHOIR, vol: 0.13 }, seq: 'C4:8 C4:8 C4:8 C4:8 C4:8 C4:8 Db4:8 Db4:8 | C4:8 C4:8 C4:8 D4:8 C4:8 D4:8 C4:4 D4:4 C4:8' },
      { inst: STRINGS, seq: 'G3:8 G3:8 Ab3:8 Ab3:8 Ab3:8 Ab3:8 Ab3:8 Ab3:8 | G3:8 G3:8 Ab3:8 Bb3:8 Ab3:8 Bb3:8 Ab3:4 Bb3:4 G3:8' },
      { inst: { ...ORGAN, cutoff: 900, vol: 0.035 }, seq: 'C3:16 Ab2:16 F2:16 Db3:16 | C3:16 Ab2:8 Bb2:8 F2:8 G2:8 Ab2:4 Bb2:4 C3:8' },
      {
        inst: { ...CELLO, vol: 0.07 },
        gate: 0.5,
        seq: [
          pump('C2', 'C3'), pump('C2', 'C3'), pump('Ab1', 'Ab2'), pump('Ab1', 'Ab2'), pump('F1', 'F2'), pump('F1', 'F2'), pump('Db2', 'Db3'), pump('Db2', 'Db3'),
          pump('C2', 'C3'), pump('C2', 'C3'), pump('Ab1', 'Ab2'), pump('Bb1', 'Bb2'), pump('F1', 'F2'), pump('G1', 'G2'), `${pump('Ab1', 'Ab2', 4)} ${pump('Bb1', 'Bb2', 4)}`, pump('C2', 'C3'),
        ].join(' | '),
      },
      { inst: CONTRABASS, seq: whole('C2 C2 Ab1 Ab1 F1 F1 Db2 Db2 C2 C2 Ab1 Bb1 F1 G1 Ab1 C2') },
      { drums: 0.5, seq: 'T:4 T:2 U:2' },
      { drums: 0.6, seq: 'g:64 c:64' },
    ],
  },

  /**
   * 마왕 · 소환 지휘전 「군림」 — 라단조 4/4, 빠르게. 몰아치는 베이스 위로 금관이 3 + 3 + 2로 끊어 치는 리프
   * (화음을 차고 올랐다가 한 음 위에서 내려앉는다)를 네 화음에 옮겨 놓고, 둘째 반은 나팔이 높이서 내리꽂으며 잇는다.
   * 합창 · 팀파니 · 징. 종지는 ♭VI · ♭VII → i.
   */
  dominion: {
    bpm: 138,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: { ...BRASS, vol: 0.11 },
        gate: 0.8,
        seq: `D4:3 F4:3 A4:2 | G4:3 F4:3 E4:2 | D4:3 F4:3 Bb4:2 | C5:3 Bb4:3 F4:2 |
              D4:3 G4:3 Bb4:2 | A4:3 G4:3 D4:2 | E4:3 G4:3 C5:2 | D5:3 C5:3 G4:2 |
              F3:8 | F3:8 | F3:8 | E3:8 | D3:8 | E3:8 | D3:4 E3:4 | F3:8`,
      },
      {
        inst: { ...TRUMPET, vol: 0.09 },
        gate: 0.8,
        seq: `-:64 | A5:3 F5:3 D5:2 | E5:3 F5:3 A5:2 | Bb5:3 F5:3 D5:2 | E5:3 G5:3 E5:2 |
              D5:3 G5:3 Bb5:2 | A5:3 E5:3 C5:2 | F5:3 D5 E5:3 G5 | F5:3 E5:3 D5:2`,
      },
      { inst: { ...CHOIR, vol: 0.13 }, seq: 'F4:8 F4:8 F4:8 F4:8 D4:8 D4:8 E4:8 E4:8 | F4:8 F4:8 F4:8 E4:8 D4:8 E4:8 F4:4 E4:4 F4:8' },
      { inst: { ...CHOIR, vol: 0.12 }, seq: 'A3:8 A3:8 Bb3:8 Bb3:8 Bb3:8 Bb3:8 C4:8 C4:8 | A3:8 A3:8 Bb3:8 C4:8 Bb3:8 C4:8 Bb3:4 C4:4 A3:8' },
      {
        inst: { ...BASS, vol: 0.18 },
        gate: 0.7,
        seq: [
          drive('D2', 'D3'), drive('D2', 'D3'), drive('Bb1', 'Bb2'), drive('Bb1', 'Bb2'), drive('G1', 'G2'), drive('G1', 'G2'), drive('C2', 'C3'), drive('C2', 'C3'),
          drive('D2', 'D3'), drive('D2', 'D3'), drive('Bb1', 'Bb2'), drive('C2', 'C3'), drive('G1', 'G2'), drive('A1', 'A2'), 'Bb1:2 Bb1 Bb1 C2:2 C2 C2', drive('D2', 'D3'),
        ].join(' | '),
      },
      { inst: CELLO, seq: 'D3:16 Bb2:16 G2:16 C3:16 | D3:16 Bb2:8 C3:8 G2:8 A2:8 Bb2:4 C3:4 D3:8' },
      { drums: 0.55, seq: 'T:2 k T k:2 U:2' },
      { drums: 0.3, seq: '- h' },
      { drums: 0.6, seq: 'g:64 c:64' },
    ],
  },

  /**
   * 차일 · 신나는 날 「손이 가벼운 날」 — 라장조 6/8 지그(한 박 = 점4분, 세 칸). 바이올린이 쉬지 않고 8분음표로
   * 굴러 내려왔다가 화음을 타고 튀어 오르고, 둘째 반은 양철 피리가 한 박씩 긴 음으로 받친다. 류트가 화음을 퉁기고,
   * 탬버린 · 손뼉. 종지 앞은 ♭VII(다장조)로 비켜 간다.
   */
  jig: {
    bpm: 112,
    div: 3,
    loop: true,
    tracks: [
      {
        inst: { ...FIDDLE, vol: 0.09 },
        gate: 0.8,
        seq: `F#5 E5 D5 A4 D5 F#5 | G5 F#5 E5 F#5 E5 D5 | E5 F#5 G5 A5 F#5 D5 | E5:2 G5 E5:2 C5 |
              F#5 E5 D5 A4 D5 F#5 | B5 A5 G5 F#5 A5 D5 | A5 F#5 D5 E5 G5 C5 | D5:2 A4 D5:3 |
              D5 G5 B5 A5 G5 D5 | F#5 E5 D5 F#5 A5 F#5 | G5 F#5 E5 B4 E5 G5 | E5:3 G5:2 E5 |
              D5 G5 B5 A5 G5 D5 | C5 E5 A5 G5 E5 C5 | G5 E5 C5 D5 F#5 A5 | D5:3 -:3`,
      },
      {
        inst: WHISTLE,
        gate: 0.85,
        seq: `-:48 | B4:3 D5:3 | A4:3 D5:3 | B4:3 E5:3 | G4:3 C5:3 | D5:3 B4:3 | C5:3 E5:3 | C5:3 A4:3 | D5:3 -:3`,
      },
      {
        inst: LUTE,
        seq: spread(
          ['D', 'D', 'G', 'D', 'Em', 'D', 'C', 'C', 'D', 'D', 'G', 'D', 'D', 'C', 'D', 'D', 'G', 'G', 'D', 'D', 'Em', 'Em', 'C', 'C', 'G', 'G', 'Am', 'Am', 'C', 'D', 'D', 'D'],
          { D: 'D4 F#4 A4', G: 'D4 G4 B4', Em: 'E4 G4 B4', C: 'C4 E4 G4', Am: 'C4 E4 A4' },
        ),
      },
      {
        inst: PIZZ,
        gate: 0.6,
        seq: `D2:3 A2:3 | G2:3 D2:3 | E2:3 D2:3 | C2:3 G2:3 | D2:3 A2:3 | G2:3 D2:3 | D2:3 C2:3 | D2:3 A1:3 |
              G2:3 D2:3 | D2:3 A2:3 | E2:3 B2:3 | C2:3 G2:3 | G2:3 D2:3 | A2:3 E2:3 | C2:3 D2:3 | D2:3 A1:3`,
      },
      { drums: 0.45, seq: 'k:2 r t:2 r' },
      { drums: 0.4, seq: `-:48 ${'-:3 w:3 '.repeat(8)}` },
    ],
  },

  /**
   * 용사 · 성역 「성역의 빛」 — 사장조 4/4 찬송가(한 박에 한 음씩 걷는 4분음표). 합창 네 성부와 오르간, 하프의 분산화음,
   * 악구 끝마다 높은 유리종이 내려 울린다. 둘째 악구에서 ♭VII(바장조)의 파♮로 빛이 꺾이고, 마지막은 ♭VII → IV → I(아멘).
   */
  holy: {
    bpm: 80,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: { ...CHOIR, vol: 0.19, attack: 0.12, release: 0.4 },
        seq: `G4:2 A4:2 B4:2 D5:2 | E5:4 D5:4 | C5:2 A4:2 B4:2 G4:2 | B4:8 |
              D5:2 B4:2 D5:2 F#5:2 | G5:4 E5:4 | A5:2 F5:2 G5:2 E5:2 | D5:8 |
              E5:2 G5:2 F#5:2 E5:2 | G5:4 A5:4 | B5:2 A5:2 G5:4 | A5:8 |
              G5:2 E5:2 D5:2 B4:2 | C5:2 E5:2 B4:4 | A4:2 C5:2 E5:2 C5:2 | B4:8`,
      },
      {
        inst: { ...CHOIR, vol: 0.12, attack: 0.2 },
        seq: `D4:8 | G4:8 | E4:8 | D4:8 | G4:4 F#4:4 | E4:8 | C5:8 | B4:8 |
              B4:8 | E5:4 D5:4 | D5:4 B4:4 | C5:4 D5:4 | C5:4 G4:4 | A4:4 G4:4 | F4:4 G4:4 | G4:8`,
      },
      {
        inst: { ...ORGAN, vol: 0.035 },
        seq: `B3:8 | C4:4 B3:4 | A3:4 G3:4 | B3:8 | B3:8 | C4:4 A3:4 | A3:4 G3:4 | G3:8 |
              G3:8 | G3:4 F#3:4 | G3:8 | A3:8 | G3:8 | E4:8 | C4:8 | D4:8`,
      },
      {
        inst: { ...ORGAN, cutoff: 700, vol: 0.04 },
        seq: `G2:8 | C3:4 G2:4 | A2:4 E2:4 | G2:8 | G2:4 B2:4 | C3:4 A2:4 | F2:4 C3:4 | G2:8 |
              E2:8 | C3:4 D3:4 | G2:4 E2:4 | A2:4 D2:4 | C3:4 G2:4 | A2:4 E2:4 | F2:4 C3:4 | G2:8`,
      },
      {
        inst: HARP,
        seq: spread(
          ['G', 'G', 'C', 'G', 'Am', 'Em', 'G', 'G', 'G', 'Bm', 'C', 'Am', 'F', 'C', 'G', 'G', 'Em', 'Em', 'C', 'D', 'G', 'Em', 'Am', 'D', 'C', 'G', 'Am', 'Em', 'F', 'C', 'G', 'G'],
          { G: 'G3 B3 D4 G4', C: 'C4 E4 G4 C5', Em: 'E3 G3 B3 E4', D: 'D3 F#3 A3 D4', Bm: 'B2 D3 F#3 B3', Am: 'A3 C4 E4 A4', F: 'F3 A3 C4 F4' },
        ),
      },
      { inst: CHIME, seq: '-:24 D6 B5 A5 G5:5 | -:24 D6 B5 A5 G5:5 | -:24 E6 D6 C6 A5:5 | -:24 D6 B5 G5 D5:5' },
      { drums: 0.5, seq: 'b:64' },
    ],
  },

  /** 장이 끝날 때 — 한 번만. 손의 동기 한 마디와 종 */
  chapter: {
    bpm: 66,
    div: 2,
    loop: false,
    tracks: [
      { inst: FLUTE, seq: 'D4:2 A4:4 E4:2 D4:6' },
      { inst: STRINGS, seq: 'D3:14' },
      { inst: { ...STRINGS, vol: 0.03 }, seq: 'A3:14' },
      { drums: 0.6, seq: 'b:14' },
    ],
  },
};
