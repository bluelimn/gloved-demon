/**
 * 배경음악 재생기. 25ms 마다 깨어나 0.1초 앞까지의 음을 미리 예약한다(룩어헤드 스케줄러).
 * 곡을 바꾸면 0.6초 동안 엇갈려 페이드(크로스페이드)한다.
 */
import { existingGraph, onAudioReady, readyGraph } from './context';
import { BGM_KEYS, DRUMS, JINGLE_KEYS, noteFreq, parseSeq, SONGS, type BgmKey, type JingleKey, type NoteEvent, type Song, type Track } from './music';
import { playTone } from './synth';

const FADE = 0.6;
const LOOKAHEAD = 0.1;
const TICK_MS = 25;
/** 징글이 끝난 뒤 마지막 음이 사라질 여유 */
const TAIL = 1;

interface Lane {
  track: Track;
  events: NoteEvent[];
  steps: number;
  next: number;
  /** 이 성부의 이번 회차가 시작된 시각 */
  base: number;
}

interface Player {
  key: BgmKey | JingleKey;
  out: GainNode;
  lanes: Lane[];
  stepSec: number;
  loop: boolean;
  /** 이 시각이 지나면 정리한다(되풀이 곡은 페이드아웃을 걸 때 정해진다) */
  endAt: number;
}

const parsed = new Map<Song, { track: Track; events: NoteEvent[]; steps: number }[]>();

let players: Player[] = [];
let current: Player | null = null;
let wanted: BgmKey | null = null;
let jingleEnd = 0;
let timer: ReturnType<typeof setInterval> | null = null;

function lanesOf(song: Song) {
  let p = parsed.get(song);
  if (!p) parsed.set(song, (p = song.tracks.map((track) => ({ track, ...parseSeq(track.seq) }))));
  return p;
}

function start(ctx: AudioContext, dest: AudioNode, key: BgmKey | JingleKey, at: number, fadeIn: number): Player {
  const song = SONGS[key];
  const out = ctx.createGain();
  out.connect(dest);
  if (fadeIn > 0) {
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(1, at + fadeIn);
  }
  const stepSec = 60 / song.bpm / song.div;
  const lanes = lanesOf(song).map((l) => ({ ...l, next: 0, base: at }));
  const length = Math.max(0, ...lanes.map((l) => l.steps)) * stepSec;
  const p: Player = { key, out, lanes, stepSec, loop: song.loop, endAt: song.loop ? Infinity : at + length + TAIL };
  players.push(p);
  return p;
}

function playEvent(ctx: AudioContext, p: Player, lane: Lane, ev: NoteEvent, t: number): void {
  const tr = lane.track;
  if ('drums' in tr) {
    for (const tone of DRUMS[ev.token] ?? []) playTone(ctx, p.out, tone, t, 1, tr.drums);
    return;
  }
  const freq = noteFreq(ev.token);
  if (freq > 0) playTone(ctx, p.out, { ...tr.inst, freq, len: ev.len * p.stepSec * (tr.gate ?? 0.9) }, t);
}

function pump(ctx: AudioContext, p: Player, now: number): void {
  const until = Math.min(now + LOOKAHEAD, p.endAt);
  for (const lane of p.lanes) {
    if (!lane.events.length || !(lane.steps > 0)) continue;
    const loopSec = lane.steps * p.stepSec;
    // 탭이 가려져 타이머가 늦었으면 지나간 회차는 통째로 건너뛴다.
    if (p.loop && lane.base + loopSec < now) {
      lane.base += Math.floor((now - lane.base) / loopSec) * loopSec;
      lane.next = 0;
    }
    for (;;) {
      if (lane.next >= lane.events.length) {
        if (!p.loop) break;
        lane.next = 0;
        lane.base += loopSec;
      }
      const ev = lane.events[lane.next];
      const t = lane.base + ev.step * p.stepSec;
      if (t >= until) break;
      if (t >= now - 0.02) playEvent(ctx, p, lane, ev, t);
      lane.next++;
    }
  }
}

function fadeOut(p: Player, now: number, dur: number): void {
  const g = p.out.gain;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(0, now + dur);
  p.endAt = Math.min(p.endAt, now + dur);
}

function tick(): void {
  const g = existingGraph();
  if (!g) return stopTimer();
  const now = g.ctx.currentTime;
  players = players.filter((p) => {
    if (now >= p.endAt) {
      p.out.disconnect();
      return false;
    }
    pump(g.ctx, p, now);
    return true;
  });
  if (!players.length) stopTimer();
}

function ensureTimer(): void {
  if (timer !== null || !players.length) return;
  tick();
  if (players.length) timer = setInterval(tick, TICK_MS);
}

function stopTimer(): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
}

/** 원하는 곡(wanted)과 지금 곡을 맞춘다. 오디오가 아직 잠겨 있으면 깨어날 때 다시 불린다. */
function sync(): void {
  const g = readyGraph();
  if (!g || current?.key === wanted) return;
  const now = g.ctx.currentTime;
  if (current) fadeOut(current, now, FADE);
  current = wanted ? start(g.ctx, g.bgm, wanted, Math.max(now + 0.05, jingleEnd), FADE) : null;
  ensureTimer();
}

onAudioReady(sync);

/** 배경음악이 바뀔 때마다 듣는다(모음 화면의 「들어 본 곡」). 그만 들으려면 돌려준 함수를 부른다. */
const bgmListeners = new Set<(key: BgmKey) => void>();
export function onBgm(cb: (key: BgmKey) => void): () => void {
  bgmListeners.add(cb);
  return () => bgmListeners.delete(cb);
}

/**
 * 배경음악을 튼다. 같은 곡이면 그대로 둔다(처음부터 다시 틀지 않음), 다른 곡이면 크로스페이드, null 이면 페이드아웃.
 * 오디오가 잠겨 있을 때 불러도 곡을 기억해 두었다가 깨는 순간 튼다.
 */
export function playBgm(key: BgmKey | null): void {
  wanted = key !== null && (BGM_KEYS as readonly string[]).includes(key) ? key : null;
  if (wanted) bgmListeners.forEach((cb) => cb(wanted!));
  sync();
}

/** 지금 원하는 배경음악(잠겨 있어 아직 안 나오는 경우도 포함). */
export function currentBgm(): BgmKey | null {
  return wanted;
}

/**
 * 한 번만 울리는 징글. 배경음악은 0.3초 만에 내리고 멈춘다.
 * 징글이 울리는 동안 playBgm 을 부르면 새 곡은 징글이 끝난 뒤에 시작된다.
 */
export function playJingle(key: JingleKey): void {
  const g = readyGraph();
  if (!g || !(JINGLE_KEYS as readonly string[]).includes(key)) return;
  const now = g.ctx.currentTime;
  wanted = null;
  if (current) fadeOut(current, now, 0.3);
  current = null;
  const p = start(g.ctx, g.bgm, key, now + 0.05, 0);
  jingleEnd = p.endAt - TAIL;
  ensureTimer();
}

/** 배경음악·징글을 모두 짧게 페이드아웃하고 타이머를 멈춘다. */
export function stopAllMusic(): void {
  wanted = null;
  current = null;
  jingleEnd = 0;
  const g = existingGraph();
  if (!g) {
    players = [];
    return stopTimer();
  }
  for (const p of players) fadeOut(p, g.ctx.currentTime, 0.05);
}
