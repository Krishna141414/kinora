// Spike B: Silero VAD (via Transformers.js) → per-frame probabilities → toRegions().
import { AutoModel, Tensor } from '@huggingface/transformers';
import { toRegions } from '../audio/regions';
import { streamMono16k } from '../audio/stream';
import { labEvent } from '../bridge';
import type { SpikeContext } from './index';

const SILERO = {
  id: 'onnx-community/silero-vad',
  revision: 'e71cae966052b992a7eca6b17738916ce0eca4ec',
};
export const FRAME = 512; // Silero v5 at 16 kHz: 32 ms frames

// vad-web lost to Silero in Spike B (2026-12-14) and was uninstalled; results in spike-results.md.
type Params = { vad: 'silero'; fromSec?: number; toSec?: number };

// Each candidate reports its load time separately (first run includes ORT wasm + model download).
export async function sileroProbs(audio: Float32Array): Promise<number[]> {
  const t0 = performance.now();
  const model = await AutoModel.from_pretrained(SILERO.id, {
    revision: SILERO.revision,
    config: { model_type: 'custom' } as never,
    dtype: 'fp32',
    device: 'wasm',
  });
  labEvent('vad-loaded', { loadMs: performance.now() - t0 });
  try {
    const sr = new Tensor('int64', [16000n], []);
    let state = new Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
    const probs: number[] = [];
    for (let i = 0; i + FRAME <= audio.length; i += FRAME) {
      const input = new Tensor('float32', audio.slice(i, i + FRAME), [1, FRAME]);
      const out = (await model({ input, sr, state })) as Record<string, Tensor>;
      state = out.stateN!;
      probs.push((out.output!.data as Float32Array)[0]!);
    }
    return probs;
  } finally {
    await model.dispose();
  }
}

export async function vad({ file, params }: SpikeContext) {
  if (!file) throw new Error('vad needs a clip');
  const p = params as Params;
  const t0 = performance.now();
  const chunks: Float32Array[] = [];
  for await (const c of streamMono16k(file, 30, p.fromSec ?? 0, p.toSec ?? Infinity))
    chunks.push(c.samples);
  const audio = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  chunks.reduce((o, c) => (audio.set(c, o), o + c.length), 0);
  const decodeMs = performance.now() - t0;
  labEvent('decoded', { audioSec: audio.length / 16000, decodeMs });

  const t1 = performance.now();
  const probs = await sileroProbs(audio);
  const vadMs = performance.now() - t1;
  const regions = toRegions(probs, FRAME / 16000);
  const audioSec = audio.length / 16000;
  const speechSec = regions.reduce((s, r) => s + r.end - r.start, 0);
  return {
    vad: p.vad,
    audioSec,
    decodeMs,
    vadMs,
    msPerAudioMin: vadMs / (audioSec / 60),
    regions: regions.length,
    speechShare: speechSec / audioSec,
    regionList: regions.map((r) => [
      +(r.start + (p.fromSec ?? 0)).toFixed(2),
      +(r.end + (p.fromSec ?? 0)).toFixed(2),
    ]),
  };
}
