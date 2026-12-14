// Spike D helper: load a text-embedding model (feature-extraction) and time it on a few texts.
// loadOnly just fills the profile's model cache (used by prefetch-all).
import { pipeline } from '@huggingface/transformers';
import { labEvent } from '../bridge';
import type { SpikeContext } from './index';

export async function embed({ params }: SpikeContext) {
  const { modelId, revision, device, dtype } = params as {
    modelId: string;
    revision: string;
    device: string;
    dtype: string;
  };
  const t0 = performance.now();
  const extractor = await pipeline('feature-extraction', modelId, {
    revision,
    device: device as 'webgpu' | 'wasm',
    dtype: dtype as 'fp16',
    progress_callback: (p: { status: string; file?: string; progress?: number }) => {
      if (p.status === 'done') labEvent('load', { status: p.status, file: p.file });
    },
  });
  const loadMs = performance.now() - t0;
  try {
    if (params.loadOnly) return { modelId, device, dtype, loadMs, loadOnly: true };
    const texts = (params.texts as string[] | undefined) ?? [
      'recursion ka base case',
      'GROUP BY clause',
    ];
    const t1 = performance.now();
    const out = await extractor(texts, { pooling: 'mean', normalize: true });
    return {
      modelId,
      device,
      dtype,
      loadMs,
      dims: out.dims,
      msPerText: (performance.now() - t1) / texts.length,
    };
  } finally {
    await extractor.dispose();
  }
}
