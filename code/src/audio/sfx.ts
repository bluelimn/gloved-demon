/** 효과음 — 키마다 Tone 몇 개를 겹치거나 이어 붙여 만든다(켈리game 방식, 소리는 이 게임 것). */
import { existingGraph, readyGraph } from './context';
import { getSoundSettings } from './settings';
import { playTone, type Tone, type Wave } from './synth';

export const SFX_KEYS = [
  'ui.tap', 'ui.back', 'ui.page', 'ui.toggle',
  'choice.minor', 'choice.major', 'quote',
  'bell.slow', 'bell.alarm', 'crowd', 'catch', 'whoosh', 'glove', 'dig', 'carve', 'chapter',
  'step', 'hit', 'crit', 'thud', 'splash', 'crest', 'chain', 'miss', 'ult', 'warn', 'win', 'lose', 'pickup',
] as const;
export type SfxKey = (typeof SFX_KEYS)[number];

export interface SfxOptions {
  /** 음높이 배율(1 = 그대로, 2 = 한 옥타브 위) */
  pitch?: number;
  /** 음량 배율(0..2) */
  volume?: number;
}

const MAX_VOICES = 12;
/** 같은 효과음이 이 간격(초)보다 촘촘하면 하나로 친다 */
const MIN_GAP = 0.025;

type Opt = Omit<Tone, 'wave' | 'freq'>;
const mk = (wave: Wave) => (freq: number, o: Opt = {}): Tone => ({ wave, freq, ...o });
const tri = mk('triangle');
const saw = mk('saw');
const sin = mk('sine');
const nz = mk('noise');

/** 청동 종 한 번: 기음 + 어긋난 배음들이 길게 운다 */
const bell = (at: number, f: number, vol: number, len = 2.4): Tone[] => [
  sin(f, { at, decay: len, vol }),
  sin(f * 2.4, { at, decay: len * 0.55, vol: vol * 0.45 }),
  sin(f * 2.98, { at, decay: len * 0.4, vol: vol * 0.3 }),
  nz(f * 4, { at, filter: 'bandpass', q: 6, decay: 0.04, vol: vol * 0.5 }),
];

const SFX: Record<SfxKey, Tone[]> = {
  'ui.tap': [tri(880, { to: 990, decay: 0.05, vol: 0.18 }), nz(5000, { filter: 'highpass', decay: 0.015, vol: 0.08 })],
  'ui.back': [tri(660, { to: 440, decay: 0.08, vol: 0.18 })],
  'ui.page': [nz(2600, { filter: 'bandpass', q: 2, decay: 0.03, vol: 0.06 })],
  'ui.toggle': [tri(740, { decay: 0.05, vol: 0.15 }), tri(988, { at: 0.05, decay: 0.07, vol: 0.15 })],
  'choice.minor': [sin(660, { decay: 0.25, vol: 0.18 }), sin(990, { at: 0.06, decay: 0.3, vol: 0.12 })],
  'choice.major': [
    ...bell(0, 523, 0.22, 1.8),
    sin(784, { at: 0.12, decay: 1.2, vol: 0.12 }),
    saw(131, { at: 0, cutoff: 600, attack: 0.05, decay: 0.6, vol: 0.1 }),
  ],
  quote: [
    sin(1568, { attack: 0.08, decay: 1.4, vol: 0.06, vib: 5, vibDepth: 0.004 }),
    sin(2093, { at: 0.15, attack: 0.08, decay: 1.2, vol: 0.04 }),
  ],
  'bell.slow': [...bell(0, 392, 0.3, 3.2), ...bell(1.6, 392, 0.26, 3.2)],
  'bell.alarm': [...bell(0, 523, 0.25, 0.8), ...bell(0.28, 523, 0.25, 0.8), ...bell(0.56, 523, 0.25, 1.2)],
  crowd: [
    nz(900, { filter: 'bandpass', q: 0.6, attack: 0.5, decay: 0.6, sustain: 0.7, len: 1.4, release: 0.9, vol: 0.18 }),
    nz(2400, { filter: 'bandpass', q: 0.8, at: 0.2, attack: 0.4, decay: 0.5, sustain: 0.6, len: 1.1, release: 0.8, vol: 0.1 }),
  ],
  catch: [nz(1400, { filter: 'lowpass', decay: 0.07, vol: 0.35 }), tri(180, { to: 120, decay: 0.08, vol: 0.3 })],
  whoosh: [nz(500, { to: 3000, filter: 'bandpass', q: 1.2, attack: 0.05, decay: 0.25, vol: 0.25 })],
  glove: [
    tri(140, { to: 60, decay: 0.25, vol: 0.45 }),
    sin(1175, { at: 0.08, attack: 0.03, decay: 0.9, vol: 0.08 }),
    sin(1760, { at: 0.14, attack: 0.03, decay: 0.7, vol: 0.05 }),
  ],
  dig: [nz(700, { to: 250, decay: 0.12, vol: 0.3 }), tri(90, { to: 60, decay: 0.08, vol: 0.2 })],
  carve: [
    nz(3200, { filter: 'bandpass', q: 3, decay: 0.05, vol: 0.25 }),
    nz(2600, { filter: 'bandpass', q: 3, at: 0.09, decay: 0.05, vol: 0.22 }),
    tri(220, { at: 0.18, decay: 0.3, vol: 0.2 }),
  ],
  chapter: [saw(65, { cutoff: 400, attack: 0.1, decay: 1.6, vol: 0.18 }), ...bell(0.05, 196, 0.2, 2.5)],
  // ── 전투(설계서 6.1 손맛 연출) ──
  step: [nz(900, { filter: 'bandpass', q: 3, decay: 0.04, vol: 0.12 })],
  hit: [nz(1600, { filter: 'lowpass', decay: 0.09, vol: 0.4 }), tri(160, { to: 90, decay: 0.1, vol: 0.35 })],
  crit: [
    nz(1800, { filter: 'lowpass', decay: 0.12, vol: 0.45 }),
    tri(180, { to: 80, decay: 0.14, vol: 0.4 }),
    sin(1320, { at: 0.03, decay: 0.3, vol: 0.12 }),
  ],
  thud: [tri(90, { to: 50, decay: 0.18, vol: 0.5 }), nz(400, { filter: 'lowpass', decay: 0.12, vol: 0.3 })],
  splash: [
    nz(2500, { to: 700, filter: 'bandpass', q: 0.8, attack: 0.01, decay: 0.4, vol: 0.35 }),
    nz(5000, { filter: 'highpass', at: 0.05, decay: 0.3, vol: 0.12 }),
  ],
  crest: [
    tri(110, { decay: 0.3, vol: 0.25 }),
    sin(880, { attack: 0.02, decay: 0.5, vol: 0.14 }),
    sin(1320, { at: 0.06, decay: 0.5, vol: 0.12 }),
    sin(1760, { at: 0.12, decay: 0.7, vol: 0.1 }),
  ],
  chain: [tri(523, { decay: 0.08, vol: 0.2 }), tri(659, { at: 0.06, decay: 0.08, vol: 0.2 }), tri(784, { at: 0.12, decay: 0.14, vol: 0.22 })],
  miss: [nz(3000, { to: 6000, filter: 'bandpass', q: 2, decay: 0.15, vol: 0.15 })],
  ult: [
    saw(65, { cutoff: 500, attack: 0.05, decay: 1.2, vol: 0.25 }),
    ...bell(0.1, 262, 0.22, 1.6),
    nz(600, { to: 2400, filter: 'bandpass', q: 1, at: 0.25, attack: 0.1, decay: 0.5, vol: 0.25 }),
  ],
  warn: [tri(440, { decay: 0.12, vol: 0.18 }), tri(440, { at: 0.18, decay: 0.12, vol: 0.18 })],
  win: [
    tri(523, { decay: 0.15, vol: 0.2 }),
    tri(659, { at: 0.12, decay: 0.15, vol: 0.2 }),
    tri(784, { at: 0.24, decay: 0.2, vol: 0.22 }),
    ...bell(0.36, 523, 0.2, 1.6),
  ],
  lose: [tri(392, { decay: 0.3, vol: 0.2 }), tri(330, { at: 0.25, decay: 0.3, vol: 0.2 }), tri(262, { at: 0.5, decay: 0.8, vol: 0.22 })],
  pickup: [sin(988, { decay: 0.08, vol: 0.16 }), sin(1319, { at: 0.07, decay: 0.14, vol: 0.16 })],
};

/** 매번 똑같지 않게 음높이를 살짝 흔드는 정도 */
const JITTER: Partial<Record<SfxKey, number>> = { 'ui.tap': 0.02, 'ui.page': 0.08, dig: 0.08, step: 0.1, hit: 0.06, thud: 0.06 };

interface Live {
  out: GainNode;
  srcs: AudioScheduledSourceNode[];
  end: number;
}

let live: Live[] = [];
const lastPlayed = new Map<SfxKey, number>();

function kill(v: Live, now: number): void {
  v.out.gain.setTargetAtTime(0, now, 0.008);
  for (const s of v.srcs) {
    try {
      s.stop(now + 0.04);
    } catch {
      // 이미 멈춘 소스
    }
  }
}

/** playSfx 를 부를 때마다 듣는다(진동 등, 소리를 끈 때도). 그만 들으려면 돌려준 함수를 부른다. */
const sfxListeners = new Set<(key: SfxKey) => void>();
export function onSfx(cb: (key: SfxKey) => void): () => void {
  sfxListeners.add(cb);
  return () => sfxListeners.delete(cb);
}

/** 효과음 한 번. 음소거거나 오디오가 아직 안 깨어났으면 아무것도 안 한다. 동시 12개를 넘으면 가장 오래된 것을 끊는다. */
export function playSfx(key: SfxKey, opts: SfxOptions = {}): void {
  sfxListeners.forEach((cb) => cb(key));
  const g = readyGraph();
  const tones = SFX[key];
  if (!g || !tones || getSoundSettings().muted) return;
  const { ctx } = g;
  const now = ctx.currentTime;
  if (now - (lastPlayed.get(key) ?? -1) < MIN_GAP) return;
  lastPlayed.set(key, now);

  live = live.filter((v) => v.end > now);
  while (live.length >= MAX_VOICES) kill(live.shift()!, now);

  const jitter = JITTER[key] ?? 0;
  const pitch = Math.min(4, Math.max(0.25, opts.pitch ?? 1)) * (1 + (Math.random() * 2 - 1) * jitter);
  const out = ctx.createGain();
  out.gain.value = Math.min(2, Math.max(0, opts.volume ?? 1));
  out.connect(g.sfx);

  const when = now + 0.005;
  const v: Live = { out, srcs: [], end: when };
  let last: AudioScheduledSourceNode | null = null;
  for (const t of tones) {
    const s = playTone(ctx, out, t, when, pitch);
    v.srcs.push(...s.srcs);
    if (s.end >= v.end && s.srcs.length) {
      v.end = s.end;
      last = s.srcs[0];
    }
  }
  last?.addEventListener('ended', () => out.disconnect(), { once: true });
  live.push(v);
}

/** 울리고 있는 효과음을 모두 끊는다. */
export function stopAllSfx(): void {
  const g = existingGraph();
  if (g) for (const v of live) kill(v, g.ctx.currentTime);
  live = [];
}

export function isSfxKey(key: string): key is SfxKey {
  return (SFX_KEYS as readonly string[]).includes(key);
}
