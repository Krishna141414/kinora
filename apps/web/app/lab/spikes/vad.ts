// Spike B: VAD candidates on the same audio. Both end in toRegions(), so only the
// per-frame probabilities differ.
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

type Params = { vad: 'silero' | 'vadweb'; fromSec?: number; toSec?: number };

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

export async function vadWebProbs(audio: Float32Array): Promise<number[]> {
  const t0 = performance.now();
  const { NonRealTimeVAD } = await import('@ricky0123/vad-web');
  // Lab only: assets from jsDelivr. vad-web brings its own nested onnxruntime-web (1.31.1) and
  // the legacy (v4) Silero model for non-real-time use; production would self-host both.
  const vad = await NonRealTimeVAD.new({
    modelURL: 'https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.31/dist/silero_vad_legacy.onnx',
    ortConfig: (ort) => {
      ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
    },
  });
  labEvent('vad-loaded', { loadMs: performance.now() - t0 });
  // vad-web returns segments, not frame probabilities: rasterise them onto the same 32 ms grid.
  const probs = new Array<number>(Math.floor(audio.length / FRAME)).fill(0);
  for await (const { start, end } of vad.run(audio, 16000)) {
    for (let f = Math.floor(start / 32); f < Math.min(probs.length, Math.ceil(end / 32)); f++)
      probs[f] = 1;
  }
  return probs;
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
  const probs = p.vad === 'silero' ? await sileroProbs(audio) : await vadWebProbs(audio);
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
