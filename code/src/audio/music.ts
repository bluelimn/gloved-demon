/**
 * 곡 악보(켈리game 형식). 성부마다 글자 한 줄: 「음이름[:길이]」를 빈칸으로 잇는다.
 *  - 음이름: C4, F#3, Bb2 … (A4 = 440Hz)   - 쉼표: -   - 마디 구분 | 는 읽을 때 무시
 *  - 길이: 칸 수(기본 1). 한 박 = Song.div 칸
 *  - 타악 성부: k 낮은 북, t 통북, s 솔 북, h 방울, b 종
 * 성부 길이가 짧으면 그 성부만 따로 되풀이된다(예: 1마디 북 무늬 × 8).
 *
 * 음색은 칩튠이 아니라 이 게임의 무겁고 서정적인 결에 맞춘다(설계서 9장): 현악·목관 흉내, 낮은 북, 종.
 *
 * 곡을 잇는 동기(G5): 「손의 동기」 — 짧은 음에서 5도 위로 길게 올라섰다가 한 음씩 내려온다(사라반드 리듬, 둘째 박에 무게).
 * 타이틀(라 도리아)에서 처음 나오고, 여정·슬픔·마왕·엔딩이 저마다 다른 조와 빠르기로 되부른다.
 * 켈리game 과 겹치지 않게: 점4분 리듬 · 이끔음 종지 · 작은북 행진을 쓰지 않는다.
 */
import type { Tone } from './synth';

export const BGM_KEYS = ['title', 'village', 'journey', 'tension', 'battle', 'sad', 'maou', 'ending'] as const;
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
      { drums: 0.5, seq: 'k:2 h h t:2 h h' },
    ],
  },

  /** 여정 — 가 에올리아. 퉁기는 베이스가 걷고, 피리가 손의 동기를 길 위에서 되부른다(종지는 VII → i). */
  journey: {
    bpm: 88,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `A4:2 E5:4 D5:2 | C5 B4 A4:2 G4:4 | A4:2 C5:2 B4:2 G4:2 | E4:8 |
              F4:2 C5:4 B4:2 | A4 G4 F4:2 E4:4 | D4:2 F4:2 G4:2 B4:2 | A4:8`,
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

  /** 전투 — 라단조, 7/8(3+2+2)로 기우뚱 몰아친다. 첫 마디가 손의 동기를 빠르게 비튼다. */
  battle: {
    bpm: 150,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FIDDLE,
        gate: 0.85,
        seq: `D5:3 A5:2 G5:2 | F5:3 E5:2 D5:2 | C5:3 D5:2 E5:2 | A4:7 |
              D5:3 A5:2 Bb5:2 | A5:3 G5:2 F5:2 | E5:3 F5:2 G5:2 | A5:7 |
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
      { drums: 0.6, seq: 'k h s k s k s' },
    ],
  },

  /** 슬픔 — 바장조 3/4 자장가. 피리가 손의 동기를 느리게 부르고, 오르골이 화음을 하나씩 짚는다. */
  sad: {
    bpm: 54,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `F4:2 C5:4 | Bb4:2 A4:2 G4:2 | A4:2 F4:4 | E4:6 |
              F4:2 C5:4 | D5:2 C5:2 Bb4:2 | A4:2 G4:2 E4:2 | F4:6 |
              A4:2 E5:4 | D5:2 C5:2 Bb4:2 | C5:2 A4:4 | G4:6 |
              Bb4:2 A4:2 G4:2 | A4:2 F4:2 D4:2 | E4:2 G4:2 C5:2 | F4:6`,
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
   * 비올라가 손의 동기를 낮게 부르면 먼 뿔피리가 대답한다. 네 마디마다 종.
   */
  maou: {
    bpm: 56,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: VIOLA,
        gate: 0.95,
        seq: `F4:2 C5:6 | C5:2 Bb4:2 G4:4 | Ab4:2 G4:2 F4:4 | F4:4 D4:4 |
              Db5:4 C5:2 Bb4:2 | C5:8 | Db5:2 F5:2 Eb5:2 Db5:2 | C5:8`,
      },
      { inst: HORN, seq: '-:32 | Ab3:8 | G3:8 | Ab3:4 Bb3:4 | G3:8' },
      { inst: CELLO, seq: 'F2:8 E2:8 Eb2:8 D2:8 Db2:8 C2:8 Db2:8 C2:8' },
      { inst: STRINGS, seq: whole('C4 C4 C4 B3 Ab3 G3 Ab3 G3') },
      { inst: STRINGS, seq: whole('Ab3 G3 Ab3 Ab3 F3 E3 F3 E3') },
      { drums: 0.5, seq: 'b:32' },
      { drums: 0.4, seq: 'k:16' },
    ],
  },

  /** 엔딩 — 라장조 3/4. 손의 동기가 밝은 조로 돌아오고, 하프가 받친다. 마지막은 IV → I(아멘 종지). */
  ending: {
    bpm: 76,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `D5:2 A5:4 | G5:2 F#5:2 E5:2 | F#5:2 D5:4 | E5:6 |
              D5:2 A5:4 | B5:2 A5:2 G5:2 | G5:2 E5:2 A4:2 | D5:6 |
              B4:2 F#5:4 | E5:2 D5:2 A4:2 | D5:2 B4:4 | A4:6 |
              G5:2 F#5:2 E5:2 | F#5:2 D5:2 A4:2 | B4:2 D5:2 E5:2 | D5:6`,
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
      { drums: 0.45, seq: 'b:48' },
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
