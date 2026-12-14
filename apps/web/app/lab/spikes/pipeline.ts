// Spike B step 4 + 7: the long-audio pipeline on a slice (decode → VAD → ASR per ≤ 28 s window →
// seam dedupe), plus the silence test: the same loaded model transcribes only the gaps VAD called
// silence, and any words there are invented. One model load serves both, so timings are honest.
import { packWindows, silenceGaps, toRegions } from '../audio/regions';
import { dedupeSeam, type Word } from '../audio/seam';
import { streamMono16k } from '../audio/stream';
import { labEvent } from '../bridge';
import { parseSrt, textBetween } from '../metrics/srt';
import { wordErrorRate } from '../metrics/wer';
import { transcribe } from './asr';
import type { AsrRequest } from './asr.worker';
import type { SpikeContext } from './index';
import { FRAME, sileroProbs, vadWebProbs } from './vad';

type Params = Omit<AsrRequest, 'audio' | 'segments'> & {
  vad: 'silero' | 'vadweb';
  fromSec?: number;
  toSec?: number;
  refSrtText?: string;
};
type Chunk = { timestamp: [number, number | null]; text: string };

const SR = 16000;
const slice = (a: Float32Array, s: number, e: number) =>
  a.slice(Math.floor(s * SR), Math.floor(e * SR));

// Segment-level timestamps → words with times spread evenly inside each segment (enough for dedupe).
function toWords(chunks: Chunk[], offset: number, windowSec: number): Word[] {
  return chunks.flatMap(({ timestamp: [s, e], text }) => {
    const parts = text.trim().split(/\s+/).filter(Boolean);
    const end = e ?? windowSec;
    return parts.map((t, i) => ({
      text: t,
      start: offset + s + ((end - s) * i) / parts.length,
      end: offset + s + ((end - s) * (i + 1)) / parts.length,
    }));
  });
}

export async function pipeline({ file, params }: SpikeContext) {
  if (!file) throw new Error('pipeline needs a clip');
  const p = params as unknown as Params;
  const from = p.fromSec ?? 0;
  const t0 = performance.now();
  const parts: Float32Array[] = [];
  for await (const c of streamMono16k(file, 30, from, p.toSec ?? Infinity)) parts.push(c.samples);
  const audio = new Float32Array(parts.reduce((n, c) => n + c.length, 0));
  parts.reduce((o, c) => (audio.set(c, o), o + c.length), 0);
  const audioSec = audio.length / SR;
  const decodeMs = performance.now() - t0;
  labEvent('decoded', { audioSec, decodeMs });

  const t1 = performance.now();
  const probs = p.vad === 'silero' ? await sileroProbs(audio) : await vadWebProbs(audio);
  const regions = toRegions(probs, FRAME / SR);
  const vadMs = performance.now() - t1;
  const windows = packWindows(regions, 28, 2);
  const gaps = packWindows(silenceGaps(regions, audioSec, 1), 28, 0);
  labEvent('vad', { regions: regions.length, windows: windows.length, gaps: gaps.length, vadMs });

  const r = await transcribe({
    ...p,
    audio: new Float32Array(0),
    segments: [...windows, ...gaps].map((w) => slice(audio, w.start, w.end)),
  });
  const segs = r.segments!;

  let words: Word[] = [];
  windows.forEach((w, i) => {
    const next = toWords((segs[i]!.chunks ?? []) as Chunk[], from + w.start, w.end - w.start);
    words = words.concat(dedupeSeam(words, next));
  });
  const text = words.map((w) => w.text).join(' ');
  const gapOut = gaps.map((g, i) => ({
    at: [+(from + g.start).toFixed(1), +(from + g.end).toFixed(1)],
    text: segs[windows.length + i]!.text.trim(),
  }));
  const silenceSec = gaps.reduce((s, g) => s + g.end - g.start, 0);
  const inventedWords = gapOut.reduce((n, g) => n + g.text.split(/\s+/).filter(Boolean).length, 0);

  return {
    vad: p.vad,
    audioSec,
    decodeMs,
    vadMs,
    regions: regions.length,
    windows: windows.length,
    loadMs: r.loadMs,
    inferMs: r.inferMs,
    rtf: r.inferMs / 1000 / audioSec,
    wholePathMs: performance.now() - t0,
    text,
    words: words.length,
    wer: p.refSrtText
      ? wordErrorRate(textBetween(parseSrt(p.refSrtText), from, p.toSec ?? Infinity), text)
      : null,
    silence: {
      gaps: gaps.length,
      seconds: silenceSec,
      inventedWords,
      gapsWithText: gapOut.filter((g) => g.text).length,
      wordsPerSilentMin: inventedWords / (silenceSec / 60 || 1),
      samples: gapOut.filter((g) => g.text),
    },
  };
}
