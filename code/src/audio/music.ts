/**
 * 곡 악보(켈리game 형식). 성부마다 글자 한 줄: 「음이름[:길이]」를 빈칸으로 잇는다.
 *  - 음이름: C4, F#3, Bb2 … (A4 = 440Hz)   - 쉼표: -   - 마디 구분 | 는 읽을 때 무시
 *  - 길이: 칸 수(기본 1). 한 박 = Song.div 칸
 *  - 타악 성부: k 낮은 북, t 통북, s 솔 북, h 방울, b 종
 * 성부 길이가 짧으면 그 성부만 따로 되풀이된다(예: 1마디 북 무늬 × 8).
 *
 * 음색은 칩튠이 아니라 이 게임의 무겁고 서정적인 결에 맞춘다(설계서 9장): 현악·목관 흉내, 낮은 북, 종.
 * G1 에서는 8곡의 뼈대만 두었다. 곡을 다듬는 일은 G5(그림·연출·소리)에서 한다.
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
/** 천천히 부풀어 오르는 현악 바탕 */
const STRINGS: Inst = { wave: 'saw', cutoff: 1300, q: 0.7, vol: 0.05, attack: 0.35, decay: 0.3, sustain: 0.85, release: 0.6, vib: 4.5, vibDepth: 0.004 };
/** 낮은 현(첼로 흉내) */
const CELLO: Inst = { wave: 'saw', cutoff: 700, q: 0.7, vol: 0.09, attack: 0.2, decay: 0.3, sustain: 0.8, release: 0.4 };
/** 퉁기고 사라지는 하프 */
const HARP: Inst = { wave: 'triangle', vol: 0.13, attack: 0.003, decay: 0.9, sustain: 0, release: 0.05 };
const BASS: Inst = { wave: 'triangle', vol: 0.26, attack: 0.004, decay: 0.06, sustain: 0.8, release: 0.05 };

// ───────── 곡 ─────────

export const SONGS: Record<BgmKey | JingleKey, Song> = {
  /** 타이틀 — 라단조, 느린 피리와 현, 하프 */
  title: {
    bpm: 72,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `A4:3 G4 F4:2 E4:2 | D4:4 F4:2 A4:2 | C5:3 Bb4 A4:2 G4:2 | E4:6 -:2 |
              A4:3 C5 D5:2 C5:2 | Bb4:3 A4 G4:2 F4:2 | G4:2 Bb4:2 A4:2 G4:2 | E4:2 C#4:2 A3:4`,
      },
      { inst: CELLO, seq: whole('D3 Bb2 F3 C3 D3 Bb2 G2 A2') },
      { inst: STRINGS, seq: whole('F3 D3 A3 E3 F3 D3 Bb3 C#4') },
      {
        inst: HARP,
        seq: [
          arp('D3 A3 D4 F4 A4'), arp('Bb2 F3 Bb3 D4 F4'), arp('F3 C4 F4 A4 C5'), arp('C3 G3 C4 E4 G4'),
          arp('D3 A3 D4 F4 A4'), arp('Bb2 F3 Bb3 D4 F4'), arp('G2 D3 G3 Bb3 D4'), arp('A2 E3 A3 C#4 E4'),
        ].join(' '),
      },
      { drums: 0.5, seq: 'k:4 t:2 t:2' },
    ],
  },

  /** 마을 — 사장조, 잔치의 피리와 바이올린, 통통 튀는 베이스 */
  village: {
    bpm: 112,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FIDDLE,
        seq: `D5 B4 G4 B4 D5:2 B4:2 | E5 C5 G4 C5 E5:2 G5:2 | D5:2 B4 C5 D5:2 G4:2 | A4 B4 C5 A4 D5:4 |
              B4 D5 G5 D5 B4:2 G4:2 | C5 E5 G5 E5 C5:2 E5:2 | D5:2 F#5:2 E5 D5 C5 A4 | B4 A4 G4:4 -:2`,
      },
      { inst: { ...FLUTE, vol: 0.12 }, seq: whole('B4 C5 B4 A4 D5 E5 C5 B4') },
      {
        inst: BASS,
        gate: 0.7,
        seq: `G2:2 D3:2 G2:2 D3:2 | C3:2 G3:2 C3:2 G3:2 | G2:2 D3:2 G2:2 D3:2 | D3:2 A3:2 D3:2 A3:2 |
              G2:2 D3:2 G2:2 D3:2 | C3:2 G3:2 C3:2 G3:2 | D3:2 A3:2 D3:2 A2:2 | G2:2 D3:2 G2:4`,
      },
      { drums: 0.6, seq: 'k:2 h:2 s:2 h:2' },
    ],
  },

  /** 여정 — 가단조, 걷는 박자 */
  journey: {
    bpm: 92,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `E4:2 A4:2 B4:2 C5:2 | B4:3 A4 G4:4 | F4:2 A4:2 C5:2 E5:2 | D5:6 -:2 |
              E5:2 D5:2 C5:2 B4:2 | A4:3 G4 F4:4 | E4:2 G#4:2 B4:2 D5:2 | C5:2 B4:2 A4:4`,
      },
      { inst: CELLO, seq: whole('A2 E2 F2 G2 C3 D3 E2 A2') },
      { inst: BASS, gate: 0.5, seq: 'A2:2 E3:2 A2:2 E3:2 | E2:2 B2:2 E2:2 B2:2 | F2:2 C3:2 F2:2 C3:2 | G2:2 D3:2 G2:2 D3:2 | C3:2 G3:2 C3:2 G3:2 | D3:2 A3:2 D3:2 A3:2 | E2:2 B2:2 E2:2 B2:2 | A2:2 E3:2 A2:4' },
      { drums: 0.4, seq: 'k:4 h:2 h:2' },
    ],
  },

  /** 긴장 — 낮은 현의 지속음과 심장 같은 북 */
  tension: {
    bpm: 70,
    div: 2,
    loop: true,
    tracks: [
      { inst: CELLO, seq: whole('D2 D2 Eb2 D2 D2 D2 Eb2 C#2') },
      { inst: STRINGS, seq: 'A3:8 Bb3:8 A3:8 G#3:8 A3:8 Bb3:8 C4:8 A3:8' },
      { drums: 0.6, seq: 'k t - - - - - -' },
    ],
  },

  /** 전투 — 라단조, 몰아치는 현과 북 */
  battle: {
    bpm: 132,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FIDDLE,
        seq: `D5 D5 A4 D5 F5:2 E5:2 | D5 C5 Bb4 A4 G4:2 A4:2 | D5 D5 A4 D5 F5:2 G5:2 | A5:4 G5:2 E5:2 |
              F5 E5 D5 C5 Bb4:2 D5:2 | C5 Bb4 A4 G4 F4:2 A4:2 | Bb4:2 A4:2 G4:2 E4:2 | D4:4 A4:4`,
      },
      { inst: BASS, gate: 0.6, seq: 'D2 D2 D3 D2 D2 D2 D3 D2 | Bb1 Bb1 Bb2 Bb1 C2 C2 C3 C2' },
      { drums: 0.7, seq: 'k k s - k - s k' },
    ],
  },

  /** 슬픔 — 느린 현 위의 피리 */
  sad: {
    bpm: 58,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `F4:4 E4:2 D4:2 | C4:6 -:2 | D4:3 E4 F4:2 G4:2 | A4:8 |
              Bb4:4 A4:2 G4:2 | F4:4 E4:4 | D4:3 C4 D4:2 E4:2 | D4:8`,
      },
      { inst: STRINGS, seq: whole('D4 A3 Bb3 F3 G3 D3 Bb3 A3') },
      { inst: CELLO, seq: whole('D3 F2 Bb2 F2 G2 D2 E2 D2') },
    ],
  },

  /** 마왕 — 다단조, 무겁게 내려앉는 현과 종 */
  maou: {
    bpm: 64,
    div: 2,
    loop: true,
    tracks: [
      { inst: CELLO, seq: whole('C2 Ab1 F1 G1 C2 Ab1 Db2 G1') },
      { inst: STRINGS, seq: whole('Eb3 C3 Ab3 B2 G3 Eb3 F3 D3') },
      { inst: { ...FIDDLE, vol: 0.05 }, seq: `G4:8 Ab4:6 G4:2 | F4:8 D4:8 | G4:4 C5:4 | Bb4:4 Ab4:4 | Ab4:8 B3:8` },
      { drums: 0.5, seq: 'k:8 | b:8' },
    ],
  },

  /** 엔딩 — 다장조, 따뜻하게 */
  ending: {
    bpm: 76,
    div: 2,
    loop: true,
    tracks: [
      {
        inst: FLUTE,
        seq: `E5:3 D5 C5:2 G4:2 | A4:4 C5:4 | D5:3 E5 F5:2 E5:2 | D5:6 -:2 |
              E5:3 D5 C5:2 E5:2 | F5:4 A5:4 | G5:2 F5:2 E5:2 D5:2 | C5:8`,
      },
      { inst: STRINGS, seq: whole('C4 A3 F3 G3 C4 F3 G3 C4') },
      {
        inst: HARP,
        seq: [
          arp('C3 G3 C4 E4 G4'), arp('A2 E3 A3 C4 E4'), arp('F2 C3 F3 A3 C4'), arp('G2 D3 G3 B3 D4'),
          arp('C3 G3 C4 E4 G4'), arp('F2 C3 F3 A3 C4'), arp('G2 D3 G3 B3 D4'), arp('C3 G3 C4 E4 G4'),
        ].join(' '),
      },
    ],
  },

  /** 장이 끝날 때 — 한 번만 */
  chapter: {
    bpm: 66,
    div: 2,
    loop: false,
    tracks: [
      { inst: FLUTE, seq: 'D5:2 A4:2 F4:2 D4:6' },
      { inst: STRINGS, seq: 'D3:12' },
      { drums: 0.6, seq: 'b:12' },
    ],
  },
};
