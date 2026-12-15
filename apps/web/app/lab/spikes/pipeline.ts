// Spike B step 4 + 7: the long-audio pipeline on a slice (decode → VAD → ASR per window of joined
// regions), plus the silence test: a second run transcribes only the gaps VAD called silence, and
// any words there are invented. Separate runs, so the speech timing excludes the silence test.
import { joinRegions, silenceGaps, splitRegion, toRegions } from '../audio/regions';
import type { Word } from '../audio/seam';
import { streamMono16k } from '../audio/stream';
import { labEvent } from '../bridge';
import { parseSrt, textBetween } from '../metrics/srt';
import { wordErrorRate } from '../metrics/wer';
import { transcribe } from './asr';
import type { AsrRequest } from './asr.worker';
import type { SpikeContext } from './index';
import { FRAME, sileroProbs } from './vad';

type Params = Omit<AsrRequest, 'audio' | 'segments'> & {
  vad: 'silero';
  fromSec?: number;
  toSec?: number;
  refSrtText?: string;
  /** false skips the silence test (the long run only needs the transcript). */
  silenceTest?: boolean;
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
  const probs = await sileroProbs(audio);
  const regions = toRegions(probs, FRAME / SR);
  const vadMs = performance.now() - t1;
  const windows = joinRegions(regions, 28);
  const gaps = silenceGaps(regions, audioSec, 1).flatMap((g) => splitRegion(g, 28));
  labEvent('vad', { regions: regions.length, windows: windows.length, gaps: gaps.length, vadMs });

  const pieces = (rs: typeof windows) => rs.map((w) => slice(audio, w.start, w.end));
  const r = await transcribe({ ...p, audio: new Float32Array(0), segments: pieces(windows) });
  const segs = r.segments!;
  const sil =
    p.silenceTest === false
      ? { inferMs: 0, segments: [] }
      : await transcribe({ ...p, audio: new Float32Array(0), segments: pieces(gaps) });
  const testedGaps = p.silenceTest === false ? [] : gaps;

  const words: Word[] = windows.flatMap((w, i) =>
    toWords((segs[i]!.chunks ?? []) as Chunk[], from + w.start, w.end - w.start),
  );
  const text = words.map((w) => w.text).join(' ');
  // Timed segments for Tasks 6 and 9 (spans, moments, storage counts).
  const segments = windows.flatMap((w, i) =>
    ((segs[i]!.chunks ?? []) as Chunk[]).map(({ timestamp: [s, e], text: t }) => ({
      start: +(from + w.start + s).toFixed(2),
      end: +(from + w.start + (e ?? w.end - w.start)).toFixed(2),
      text: t.trim(),
    })),
  );
  const gapOut = testedGaps.map((g, i) => ({
    at: [+(from + g.start).toFixed(1), +(from + g.end).toFixed(1)],
    text: sil.segments![i]!.text.trim(),
  }));
  const silenceSec = testedGaps.reduce((s, g) => s + g.end - g.start, 0);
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
    segments,
    words: words.length,
    // Letters outside Latin and Devanagari: a short window whose language guess went wrong.
    otherScriptLetters: (text.match(/[^\P{L}A-Za-z\u0900-\u097F]/gu) ?? []).length,
    silenceInferMs: sil.inferMs,
    wer: p.refSrtText
      ? wordErrorRate(textBetween(parseSrt(p.refSrtText), from, p.toSec ?? Infinity), text)
      : null,
    silence: {
      gaps: testedGaps.length,
      seconds: silenceSec,
      inventedWords,
      gapsWithText: gapOut.filter((g) => g.text).length,
      wordsPerSilentMin: inventedWords / (silenceSec / 60 || 1),
      samples: gapOut.filter((g) => g.text),
    },
  };
}
