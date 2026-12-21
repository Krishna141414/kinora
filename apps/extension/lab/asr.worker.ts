// The Phase 1 ASR worker with the extension's ORT settings applied first; its result message
// also carries this worker's network bytes (X6). Imports run in order: ort-env, then the worker
// (which looks up self.postMessage at send time, so the wrapper below still applies).
import { netStats, ortThreadsAfterLoad } from './ort-env';
import '@lab-web/spikes/asr.worker';

const post = self.postMessage.bind(self);
self.postMessage = ((m: { type?: string }) =>
  post(m?.type === 'result' ? { ...m, ...netStats(), threads: ortThreadsAfterLoad() } : m)) as typeof self.postMessage;
