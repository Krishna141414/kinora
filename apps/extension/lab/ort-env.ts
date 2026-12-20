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
const downloads = new BroadcastChannel('kinora-lab-downloads');
env.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const res = await fetch(input, init);
  netHosts.add(new URL(res.url || (input instanceof Request ? input.url : String(input))).host);
  const total = Number(res.headers.get('content-length') ?? 0);
  netBytes += total;
  if (!res.body || total < 1e6) return res;
  // Big files: count the bytes as they arrive, so the driver's log shows a slow download as one.
  const file = String(input instanceof Request ? input.url : input).split('/').at(-1);
  let got = 0;
  let last = performance.now();
  const count = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, c) {
      got += chunk.byteLength;
      if (performance.now() - last > 10_000 || got === total) {
        last = performance.now();
        downloads.postMessage({ file, mb: Math.round(got / 1e5) / 10, ofMb: Math.round(total / 1e5) / 10 });
      }
      c.enqueue(chunk);
    },
  });
  return new Response(res.body.pipeThrough(count), { status: res.status, statusText: res.statusText, headers: res.headers });
}) as typeof fetch;
export const netStats = () => ({ netBytes, netHosts: [...netHosts] });
