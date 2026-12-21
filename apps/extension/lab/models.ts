// X2: run the Phase 1 models in whichever extension context imports this (offscreen or panel).
export { netStats, ortThreadsAfterLoad } from './ort-env';
import type { AsrRequest } from '@lab-web/spikes/asr.worker';
import { embed } from '@lab-web/spikes/embed';

export const MODELS = {
  swift: { modelId: 'Hirecentive-D3l/Whisper-Hindi2Hinglish-Swift-ONNX', revision: '5f3742e111fdb0ee9f6d5356e325a47bd7783b98' },
  apex: { modelId: 'onnx-community/Whisper-Hindi2Hinglish-Apex-ONNX', revision: '805e4515dcbd6a289b64b73c6b5e69130610f8ab' },
  e5: { modelId: 'Xenova/multilingual-e5-small', revision: '761b726dd34fb83930e26aab4e9ac3899aa1fa78' },
} as const;

export type AsrOut = { text: string; segments?: { text: string; chunks?: unknown[] }[]; loadMs: number; inferMs: number; downloadBytes: Record<string, number> };

/** One request in a fresh worker (terminated after), with progress events passed to `onEvent`. */
export function transcribe(req: AsrRequest, onEvent: (type: string, data: Record<string, unknown>) => void = () => {}): Promise<AsrOut> {
  const worker = new Worker(new URL('./asr.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<AsrOut>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<{ type: string } & Record<string, unknown>>) => {
      const { type, ...data } = e.data;
      if (type === 'result') resolve(data as unknown as AsrOut);
      else if (type === 'error') reject(new Error(String(data.error)));
      else onEvent(type, data);
    };
    worker.onerror = (e) => reject(new Error(e.message || 'worker failed to start'));
    worker.postMessage(req);
  }).finally(() => worker.terminate());
}

export const embedTexts = (params: Record<string, unknown>) => embed({ file: null, params });
