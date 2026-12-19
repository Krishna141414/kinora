// The Phase 1 ASR worker with the extension's ORT settings applied first; its result message
// also carries this worker's network bytes (X6).
import { netStats, ortThreadsAfterLoad } from './ort-env';

const post = self.postMessage.bind(self);
self.postMessage = ((m: { type?: string }) =>
  post(m?.type === 'result' ? { ...m, ...netStats(), threads: ortThreadsAfterLoad() } : m)) as typeof self.postMessage;

await import('@lab-web/spikes/asr.worker');
