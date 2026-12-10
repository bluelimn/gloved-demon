/**
 * 아주 작은 합성기(ZzFX 식 발상을 직접 구현, 켈리game 에서 가져옴). 음 하나 = Tone 하나.
 * 파형 → (필터) → (비트 깎기) → 엔벨로프(ADSR) → 출력. 음높이 미끄럼·비브라토를 붙일 수 있다.
 */
export type Wave = 'square' | 'pulse' | 'triangle' | 'saw' | 'sine' | 'noise';

export interface Tone {
  wave: Wave;
  /** 시작 주파수(Hz). noise 는 필터 주파수 */
  freq: number;
  /** 끝 주파수(Hz) — 지수 곡선으로 미끄러진다 */
  to?: number;
  /** to 까지 걸리는 시간(초). 기본은 소리 전체 길이 */
  slide?: number;
  /** 시작 지연(초) — 여러 Tone 을 이어 붙일 때 */
  at?: number;
  /** 최대 음량(기본 0.5) */
  vol?: number;
  /** ADSR: 올라가는 시간(초, 기본 0.005) */
  attack?: number;
  /** 최대 → sustain 까지 시간(초, 기본 0.1). sustain 이 0이면 여기서 끝난다 */
  decay?: number;
  /** 유지 음량 비율 0..1(기본 0) */
  sustain?: number;
  /** 누르고 있는 시간(초). 기본 attack+decay */
  len?: number;
  /** 놓은 뒤 사라지는 시간(초, 기본 0.05) */
  release?: number;
  /** 비브라토 속도(Hz). noise 는 필터가 흔들린다 */
  vib?: number;
  /** 비브라토 깊이(주파수 비율, 기본 0.02) */
  vibDepth?: number;
  /** 진폭 계단 수 — 작을수록 거친 8비트 소리 */
  crush?: number;
  /** pulse 의 폭(기본 0.25) */
  duty?: number;
  /** noise 필터 종류(기본 lowpass). 음정 파형은 cutoff 가 있을 때만 lowpass 를 건다 */
  filter?: BiquadFilterType;
  /** 음정 파형의 lowpass 주파수(Hz) */
  cutoff?: number;
  q?: number;
}

export interface Sounding {
  /** 소리가 완전히 끝나는 시각(ctx 시간) */
  end: number;
  /** 멈출 때 stop() 할 소스들. [0] 이 본체 */
  srcs: AudioScheduledSourceNode[];
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
const pulseWaves = new WeakMap<BaseAudioContext, Map<number, PeriodicWave>>();
const crushCurves = new Map<number, ReturnType<typeof makeCurve>>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseBuffers.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buf);
  }
  return buf;
}

/** 폭이 duty 인 펄스파의 푸리에 계수로 만든 파형 */
function pulseWave(ctx: BaseAudioContext, duty: number): PeriodicWave {
  let map = pulseWaves.get(ctx);
  if (!map) pulseWaves.set(ctx, (map = new Map()));
  let wave = map.get(duty);
  if (!wave) {
    const real = [0];
    const imag = [0];
    for (let n = 1; n <= 32; n++) {
      real.push(Math.sin(2 * Math.PI * n * duty) / (n * Math.PI));
      imag.push((1 - Math.cos(2 * Math.PI * n * duty)) / (n * Math.PI));
    }
    wave = ctx.createPeriodicWave(real, imag);
    map.set(duty, wave);
  }
  return wave;
}

function makeCurve(steps: number) {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = Math.round((i / (n - 1) * 2 - 1) * steps) / steps;
  return curve;
}

function crushCurve(steps: number) {
  let c = crushCurves.get(steps);
  if (!c) crushCurves.set(steps, (c = makeCurve(steps)));
  return c;
}

/**
 * Tone 하나를 when(ctx 시간)에 예약한다. pitch 는 주파수 배율, gain 은 음량 배율.
 * 노드는 소리가 끝나면 스스로 떨어진다.
 */
export function playTone(ctx: AudioContext, out: AudioNode, tone: Tone, when: number, pitch = 1, gain = 1): Sounding {
  const t0 = when + (tone.at ?? 0);
  const attack = tone.attack ?? 0.005;
  const decay = tone.decay ?? 0.1;
  const sustain = tone.sustain ?? 0;
  const gateEnd = t0 + Math.max(tone.len ?? 0, attack + decay);
  const end = sustain > 0 ? gateEnd + (tone.release ?? 0.05) : t0 + attack + decay;
  const peak = (tone.vol ?? 0.5) * gain;
  const nyquist = ctx.sampleRate / 2 - 100;
  const hz = (f: number) => Math.min(nyquist, Math.max(10, f * pitch));
  if (!(peak > 0) || !(tone.freq > 0)) return { end: t0, srcs: [] };

  const env = ctx.createGain();
  const g = env.gain;
  g.setValueAtTime(0, t0);
  g.linearRampToValueAtTime(peak, t0 + attack);
  if (sustain > 0) {
    g.exponentialRampToValueAtTime(peak * sustain, t0 + attack + decay);
    g.setValueAtTime(peak * sustain, gateEnd);
    g.linearRampToValueAtTime(0, end);
  } else {
    g.exponentialRampToValueAtTime(peak * 0.001, end);
    g.linearRampToValueAtTime(0, end + 0.005);
  }
  env.connect(out);

  let src: AudioScheduledSourceNode;
  let head: AudioNode;
  let pitchParam: AudioParam;
  if (tone.wave === 'noise') {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuffer(ctx);
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = tone.filter ?? 'lowpass';
    f.Q.value = tone.q ?? 1;
    s.connect(f);
    s.start(t0, Math.random() * 0.9);
    src = s;
    head = f;
    pitchParam = f.frequency;
  } else {
    const o = ctx.createOscillator();
    if (tone.wave === 'pulse') o.setPeriodicWave(pulseWave(ctx, tone.duty ?? 0.25));
    else o.type = tone.wave === 'saw' ? 'sawtooth' : tone.wave;
    o.start(t0);
    src = o;
    head = o;
    pitchParam = o.frequency;
    if (tone.cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = tone.filter ?? 'lowpass';
      f.frequency.value = Math.min(nyquist, tone.cutoff);
      f.Q.value = tone.q ?? 0.7;
      o.connect(f);
      head = f;
    }
  }
  if (tone.crush) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = crushCurve(tone.crush);
    head.connect(shaper);
    head = shaper;
  }
  head.connect(env);

  const f0 = hz(tone.freq);
  pitchParam.setValueAtTime(f0, t0);
  if (tone.to) pitchParam.exponentialRampToValueAtTime(hz(tone.to), t0 + (tone.slide ?? end - t0));

  const srcs: AudioScheduledSourceNode[] = [src];
  if (tone.vib) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = tone.vib;
    depth.gain.value = f0 * (tone.vibDepth ?? 0.02);
    lfo.connect(depth).connect(pitchParam);
    lfo.start(t0);
    lfo.stop(end + 0.02);
    srcs.push(lfo);
  }

  src.stop(end + 0.02);
  src.addEventListener('ended', () => env.disconnect(), { once: true });
  return { end, srcs };
}
