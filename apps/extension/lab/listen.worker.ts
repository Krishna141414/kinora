// X4: one ASR model loaded once, transcribing Listen-mode chunks as they arrive.
import { netStats } from './ort-env';
import { pipeline } from '@huggingface/transformers';

type Load = { type: 'load'; modelId: string; revision: string; device: 'webgpu' | 'wasm'; dtype: string };
type Chunk = { type: 'chunk'; id: number; audio: Float32Array };
let asr: ((a: Float32Array, o: object) => Promise<unknown>) | null = null;

self.onmessage = async (e: MessageEvent<Load | Chunk>) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      const t0 = performance.now();
      asr = (await pipeline('automatic-speech-recognition', m.modelId, { revision: m.revision, device: m.device, dtype: m.dtype as never })) as never;
      self.postMessage({ type: 'loaded', loadMs: performance.now() - t0, ...netStats() });
      return;
    }
    if (!asr) throw new Error('model not loaded');
    const t0 = performance.now();
    const out = (await asr(m.audio, { chunk_length_s: 30, stride_length_s: 5, task: 'transcribe' })) as { text: string };
    self.postMessage({ type: 'text', id: m.id, text: out.text, inferMs: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ type: 'error', id: (m as Chunk).id, error: err instanceof Error ? err.message : String(err) });
  }
};
