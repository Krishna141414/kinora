// Import first in any extension page or worker that loads a model: ORT's WASM from the package
// (no CDN, X7) and no WASM cache (it loads ORT's loader from a blob: URL, which extension CSP blocks).
import { env } from '@huggingface/transformers';

const base = new URL('/vendor/ort/', self.location.origin).href;
env.backends.onnx.wasm!.wasmPaths = {
  mjs: `${base}ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${base}ort-wasm-simd-threaded.asyncify.wasm`,
};
env.useWasmCache = false;
env.allowLocalModels = false;

export const ortThreadsAfterLoad = () => env.backends.onnx.wasm?.numThreads ?? null;

// X6: model bytes that really came over the network in this context (cache hits never fetch).
let netBytes = 0;
const netHosts = new Set<string>();
env.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const res = await fetch(input, init);
  netHosts.add(new URL(res.url || (input instanceof Request ? input.url : String(input))).host);
  netBytes += Number(res.headers.get('content-length') ?? 0);
  return res;
}) as typeof fetch;
export const netStats = () => ({ netBytes, netHosts: [...netHosts] });
