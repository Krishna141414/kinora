// Spike A/B ASR worker: load one Whisper candidate, transcribe, report timings, dispose.
import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;

export type AsrRequest = {
  modelId: string;
  revision: string;
  device: 'webgpu' | 'wasm';
  dtype: string | Record<string, string>;
  language: string | null;
  timestamps: boolean | 'word';
  /** Download and load only (cache warm-up), no transcription. */
  loadOnly?: boolean;
  audio: Float32Array;
};

type Progress = { status: string; file?: string; loaded?: number; total?: number };

self.onmessage = async (e: MessageEvent<AsrRequest>) => {
  const m = e.data;
  const post = (msg: object) => self.postMessage(msg);
  try {
    const files: Record<string, number> = {};
    const t0 = performance.now();
    const asr = await pipeline('automatic-speech-recognition', m.modelId, {
      revision: m.revision,
      device: m.device,
      dtype: m.dtype as never,
      progress_callback: (p: Progress) => {
        if (p.status === 'progress' && p.file && p.total) files[p.file] = p.total;
        if ((p.status === 'initiate' || p.status === 'done') && p.file)
          post({ type: 'load', status: p.status, file: p.file, ms: performance.now() - t0 });
      },
    });
    const loadMs = performance.now() - t0;
    post({ type: 'loaded', loadMs });
    if (m.loadOnly) {
      await asr.dispose();
      post({ type: 'result', text: '', loadMs, inferMs: 0, downloadBytes: files });
      return;
    }
    const t1 = performance.now();
    const out = await asr(m.audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: m.timestamps,
      task: 'transcribe',
      ...(m.language && { language: m.language }),
    });
    const inferMs = performance.now() - t1;
    await asr.dispose();
    const { text, chunks } = out as { text: string; chunks?: unknown[] };
    post({ type: 'result', text, chunks, loadMs, inferMs, downloadBytes: files });
  } catch (err) {
    post({
      type: 'error',
      error: err instanceof Error ? `${err.message}\n${err.stack}` : String(err),
    });
  }
};
