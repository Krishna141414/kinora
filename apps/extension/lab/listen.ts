// X4 Listen mode in the offscreen document: tab audio → played back (tab stays audible) →
// 16 kHz mono → ~20 s pieces cut at the quietest moment → ASR worker → heard stretches in video time.
// shortcut: energy-based cut points, not Silero VAD (Phase 1 already measured Silero); Phase 3 adds it.
import { downmix, resample } from '@lab-web/audio/resample';
import { type Heard, mergeHeard, type Stamp, toVideoTime } from '../lib/listen/heard';

const SR = 16000;
const PIECE_SEC = 20;
const now = () => performance.timeOrigin + performance.now(); // same clock as the content script's stamps

type Piece = { id: number; wallStart: number; wallEnd: number; audioSec: number; sentAt: number };
const state = {
  on: false,
  stamps: [] as Stamp[],
  heard: [] as Heard[],
  pieces: [] as (Piece & { inferMs?: number; doneAt?: number; text?: string; dropped?: string })[],
  levels: [] as { t: number; rms: number; playing: boolean }[],
  loaded: null as unknown,
  errors: [] as string[],
};
let stop: (() => Promise<void>) | null = null;

export const listenState = () => ({ ...state, stamps: state.stamps.length });
export const addStamp = (s: Stamp) => state.stamps.push(s);

export async function startListen(o: { streamId: string; modelId: string; revision: string; device: 'webgpu' | 'wasm'; dtype: string; video?: boolean }) {
  if (state.on) throw new Error('already listening');
  Object.assign(state, { on: true, stamps: [], heard: [], pieces: [], levels: [], loaded: null, errors: [] });
  const media = { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: o.streamId } };
  const stream = await navigator.mediaDevices.getUserMedia({ audio: media, video: o.video ? media : false } as MediaStreamConstraints);
  // Captured tab audio is muted unless played back: route it to the speakers (Review Focus 5).
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  src.connect(ctx.destination);
  src.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  const meter = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    const rms = Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length);
    const last = state.stamps.at(-1);
    state.levels.push({ t: now(), rms, playing: !!last && !last.paused && !last.isAd });
  }, 500);

  const worker = new Worker(new URL('./listen.worker.ts', import.meta.url), { type: 'module' });
  const loaded = new Promise<void>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<{ type: string; id?: number } & Record<string, unknown>>) => {
      const m = e.data;
      if (m.type === 'loaded') {
        state.loaded = m;
        return resolve();
      }
      if (m.type === 'error' && m.id === undefined) return reject(new Error(String(m.error)));
      const p = state.pieces.find((x) => x.id === m.id);
      if (!p) return;
      if (m.type === 'error') return void state.errors.push(String(m.error));
      Object.assign(p, { inferMs: m.inferMs, doneAt: now(), text: m.text });
      const start = toVideoTime(p.wallStart, state.stamps);
      const end = toVideoTime(p.wallEnd, state.stamps);
      // Heard during an ad or a pause, or across a seek (end before start): not lecture text.
      if (start === null || end === null || end <= start) p.dropped = start === null || end === null ? 'paused-or-ad' : 'seek';
      else state.heard = mergeHeard(state.heard, { start, end, text: String(m.text).trim() });
    };
  });
  worker.postMessage({ type: 'load', modelId: o.modelId, revision: o.revision, device: o.device, dtype: o.dtype });

  // PCM from the audio track, resampled to 16 kHz with wall-clock times.
  const track = stream.getAudioTracks()[0]!;
  const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
  let pending: Float32Array[] = [];
  let pendingLen = 0;
  let pieceStart = 0;
  let id = 0;
  const send = (audio: Float32Array, wallStart: number) => {
    const p = { id: id++, wallStart, wallEnd: wallStart + (audio.length / SR) * 1000, audioSec: audio.length / SR, sentAt: now() };
    state.pieces.push(p);
    worker.postMessage({ type: 'chunk', id: p.id, audio }, [audio.buffer]);
  };
  const pump = (async () => {
    await loaded.catch((e: unknown) => state.errors.push(String(e)));
    for (;;) {
      const { value: frame, done } = await reader.read();
      if (done || !frame) break;
      const wall = now();
      const ch: Float32Array[] = [];
      for (let c = 0; c < frame.numberOfChannels; c++) {
        const a = new Float32Array(frame.numberOfFrames);
        frame.copyTo(a, { planeIndex: c, format: 'f32-planar' });
        ch.push(a);
      }
      const mono = resample(downmix(ch), frame.sampleRate, SR);
      frame.close();
      if (!pendingLen) pieceStart = wall - (mono.length / SR) * 1000;
      pending.push(mono);
      pendingLen += mono.length;
      if (pendingLen >= PIECE_SEC * SR) {
        const all = new Float32Array(pendingLen);
        let o2 = 0;
        for (const p of pending) {
          all.set(p, o2);
          o2 += p.length;
        }
        // Cut at the quietest 200 ms in the last 4 s, carry the rest into the next piece.
        const win = SR / 5;
        let cut = all.length, best = Infinity;
        for (let i = all.length - 4 * SR; i + win <= all.length; i += win / 2) {
          let e = 0;
          for (let j = i; j < i + win; j++) e += all[j]! * all[j]!;
          if (e < best) {
            best = e;
            cut = i + win / 2;
          }
        }
        send(all.slice(0, cut), pieceStart);
        const rest = all.slice(cut);
        pending = [rest];
        pendingLen = rest.length;
        pieceStart = pieceStart + (cut / SR) * 1000;
      }
    }
  })();

  stop = async () => {
    clearInterval(meter);
    stream.getTracks().forEach((t) => t.stop());
    await pump.catch(() => {});
    const deadline = now() + 120_000; // let queued pieces finish
    while (state.pieces.some((p) => p.doneAt === undefined) && now() < deadline) await new Promise((r) => setTimeout(r, 500));
    worker.terminate();
    await ctx.close();
    state.on = false;
  };
  return { started: now(), stream };
}

export async function stopListen() {
  if (!stop) throw new Error('not listening');
  await stop();
  stop = null;
  return state;
}
