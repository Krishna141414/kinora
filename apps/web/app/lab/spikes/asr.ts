// Spike A: one Whisper candidate × device × dtype × language on one clip (or a range of it).
import { decodeToMono16k } from '../audio/decode';
import { labEvent } from '../bridge';
import { parseSrt, textBetween } from '../metrics/srt';
import { wordErrorRate } from '../metrics/wer';
import type { AsrRequest } from './asr.worker';
import type { SpikeContext } from './index';

type Params = Omit<AsrRequest, 'audio'> & {
  fromSec?: number;
  toSec?: number;
  refSrtText?: string;
};

type AsrResult = {
  text: string;
  chunks?: unknown[];
  segments?: { text: string; chunks?: unknown[] }[];
  loadMs: number;
  inferMs: number;
  downloadBytes: Record<string, number>;
};

/** Runs one request in a fresh worker and terminates it, so nothing leaks into the next run. */
export function transcribe(req: AsrRequest): Promise<AsrResult> {
  const worker = new Worker(new URL('./asr.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<AsrResult>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<{ type: string } & Record<string, unknown>>) => {
      const { type, ...data } = e.data;
      if (type === 'result') resolve(data as unknown as AsrResult);
      else if (type === 'error') reject(new Error(String(data.error)));
      else labEvent(type, data);
    };
    worker.onerror = (e) => reject(new Error(e.message));
    worker.postMessage(req, [req.audio.buffer, ...(req.segments ?? []).map((s) => s.buffer)]);
  }).finally(() => worker.terminate());
}

const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

export async function asr({ file, params }: SpikeContext) {
  const p = params as unknown as Params;
  if (p.loadOnly) return transcribe({ ...p, audio: new Float32Array(0) });
  if (!file) throw new Error('asr needs a clip');
  const t0 = performance.now();
  const range = p.fromSec !== undefined ? { fromSec: p.fromSec, toSec: p.toSec! } : undefined;
  const audio = await decodeToMono16k(file, range);
  const decodeMs = performance.now() - t0;
  const audioSec = audio.length / 16000;
  labEvent('decoded', { audioSec, decodeMs });

  const r = await transcribe({ ...p, audio });
  // Devanagari vowel signs are marks (\p{M}), not letters: count both or shares go past 1.
  const letters = count(r.text, /[\p{L}\p{M}]/gu) || 1;
  return {
    ...r,
    audioSec,
    decodeMs,
    rtf: r.inferMs / 1000 / audioSec,
    wholePathMs: performance.now() - t0,
    downloadMB: Object.values(r.downloadBytes).reduce((a, b) => a + b, 0) / 2 ** 20,
    // ARCHITECTURE §5.3: Urdu script in Hindi output means the language guess went wrong.
    urduChars: count(r.text, /[؀-ۿ]/g),
    devanagariShare: count(r.text, /[ऀ-ॿ]/g) / letters,
    latinShare: count(r.text, /[A-Za-z]/g) / letters,
    wer: p.refSrtText
      ? wordErrorRate(
          textBetween(parseSrt(p.refSrtText), p.fromSec ?? 0, p.toSec ?? Infinity),
          r.text,
        )
      : null,
  };
}
