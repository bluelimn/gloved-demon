/**
 * AudioContext 를 게으르게 만들고, 브라우저 자동재생 정책(첫 터치 전에는 소리 금지)을 푼다.
 * 소리 흐름: (곡별 gain) → bgm/sfx 버스 → master(음소거) → 압축기(겹쳐도 찢어지지 않게) → 스피커
 */
import { getSoundSettings, onSoundSettingsChange } from './settings';

export interface Graph {
  ctx: AudioContext;
  master: GainNode;
  bgm: GainNode;
  sfx: GainNode;
}

/** 배경음악은 효과음보다 한 단계 낮게 깐다. */
const BGM_LEVEL = 0.8;
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const;

let graph: Graph | null = null;
let unavailable = false;
let resumeAskedAt = -Infinity;
let hiddenSuspend = false;
let installed = false;
let armed = false;
const readyHooks: Array<() => void> = [];

const isRunning = (ctx: BaseAudioContext): boolean => ctx.state === 'running';

function create(): Graph | null {
  if (graph || unavailable) return graph;
  const w = typeof window === 'undefined' ? undefined : (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext });
  const Ctor = w?.AudioContext ?? w?.webkitAudioContext;
  if (!Ctor) {
    unavailable = true;
    return null;
  }
  try {
    const ctx = new Ctor({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 4;
    comp.ratio.value = 16;
    comp.attack.value = 0.002;
    comp.release.value = 0.15;
    comp.connect(ctx.destination);
    const master = ctx.createGain();
    const bgm = ctx.createGain();
    const sfx = ctx.createGain();
    master.connect(comp);
    bgm.connect(master);
    sfx.connect(master);
    graph = { ctx, master, bgm, sfx };
    applyMix(true);
    onSoundSettingsChange(() => applyMix(false));
    ctx.addEventListener('statechange', () => {
      if (isRunning(ctx)) fireReady();
      else if (installed && !hiddenSuspend) arm();
    });
  } catch {
    unavailable = true;
    graph = null;
  }
  return graph;
}

/** 음소거는 master 를 0으로 부드럽게 내린다 — 배경음악은 계속 흐르므로 풀면 그 자리에서 다시 들린다. */
function applyMix(instant: boolean): void {
  if (!graph) return;
  const s = getSoundSettings();
  const t = graph.ctx.currentTime;
  const set = (p: AudioParam, v: number) => {
    p.cancelScheduledValues(t);
    if (instant) p.setValueAtTime(v, t);
    else p.setTargetAtTime(v, t, 0.06);
  };
  set(graph.master.gain, s.muted ? 0 : 1);
  set(graph.bgm.gain, s.bgm * BGM_LEVEL);
  set(graph.sfx.gain, s.sfx);
}

function fireReady(): void {
  for (const fn of readyHooks) fn();
}

/** 오디오가 소리를 낼 수 있게 되는 순간마다 불린다(배경음악 모듈이 미뤄 둔 곡을 튼다). */
export function onAudioReady(fn: () => void): void {
  readyHooks.push(fn);
}

/** 지금 소리를 예약해도 되는 그래프. 깨기 직전(resume 진행 중 1초 이내)도 허용한다. */
export function readyGraph(): Graph | null {
  if (!graph) return null;
  if (isRunning(graph.ctx)) return graph;
  if (!hiddenSuspend && graph.ctx.state === 'suspended' && Date.now() - resumeAskedAt < 1000) return graph;
  return null;
}

/** 깨어 있든 아니든 이미 만들어진 그래프(멈출 때 쓴다). */
export function existingGraph(): Graph | null {
  return graph;
}

export function isAudioReady(): boolean {
  return readyGraph() !== null;
}

/**
 * 사용자 입력(탭·키) 처리 중에 부른다. 처음이면 AudioContext 를 만들고 깨운다.
 * 소리를 낼 수 있게 되면 true. 오디오가 없는 환경이면 false.
 */
export function unlockAudio(): Promise<boolean> {
  const g = create();
  if (!g) return Promise.resolve(false);
  const { ctx } = g;
  if (isRunning(ctx)) {
    fireReady();
    return Promise.resolve(true);
  }
  if (ctx.state === 'closed') return Promise.resolve(false);
  resumeAskedAt = Date.now();
  try {
    // iOS 사파리는 제스처 안에서 소리를 한 번 내야 풀린다(1샘플 무음).
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    s.connect(ctx.destination);
    s.start();
  } catch {
    // 무음 재생 실패는 무시한다.
  }
  return ctx.resume().then(
    () => {
      const ok = isRunning(ctx);
      if (ok) fireReady();
      return ok;
    },
    () => false,
  );
}

function onGesture(): void {
  void unlockAudio().then((ok) => {
    if (ok) disarm();
  });
}

function arm(): void {
  if (armed || typeof window === 'undefined') return;
  armed = true;
  for (const e of GESTURES) window.addEventListener(e, onGesture, { capture: true, passive: true });
}

function disarm(): void {
  if (!armed) return;
  armed = false;
  for (const e of GESTURES) window.removeEventListener(e, onGesture, { capture: true });
}

function onVisibility(): void {
  if (!graph) return;
  if (document.hidden) {
    // 앱이 뒤로 가면 소리를 멈춘다(태블릿에서 홈 화면으로 나갔을 때).
    if (isRunning(graph.ctx)) {
      hiddenSuspend = true;
      void graph.ctx.suspend();
    }
  } else if (hiddenSuspend) {
    hiddenSuspend = false;
    arm();
    void unlockAudio().then((ok) => {
      if (ok) disarm();
    });
  }
}

/**
 * 첫 터치/클릭/키 입력에서 오디오를 깨우는 리스너를 window 에 단다(깨면 스스로 떨어진다).
 * 앱이 가려지면 멈추고 돌아오면 다시 켠다. 돌려받은 함수로 모두 해제한다.
 */
export function installAudioUnlock(): () => void {
  if (installed || typeof window === 'undefined') return () => {};
  installed = true;
  if (!graph || !isRunning(graph.ctx)) arm();
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  return () => {
    installed = false;
    disarm();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
  };
}
