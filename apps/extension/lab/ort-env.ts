// Import first in any extension page or worker that loads a model: ORT's WASM from the package
// (no CDN, X7) and no WASM cache (it loads ORT's loader from a blob: URL, which extension CSP blocks).
import { env } from '@huggingface/transformers';

const base = new URL('/vendor/ort/', self.location.origin).href;
env.backends.onnx.wasm!.wasmPaths = {
  mjs: `${base}ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${base}ort-wasm-simd-threaded.asyncify.wasm`,
};
env.useWasmCache = false;
// Krishna's session build carries the Swift model files, so his session needs no download.
env.allowLocalModels = import.meta.env.WXT_LAB_SESSION === '1';

export const ortThreadsAfterLoad = () => env.backends.onnx.wasm?.numThreads ?? null;

// X6: model bytes that really came over the network in this context (cache hits never fetch).
let netBytes = 0;
const netHosts = new Set<string>();
const netFiles: string[] = [];
const downloads = new BroadcastChannel('kinora-lab-downloads');
/**
 * Size of a model file we already have, at any revision. Transformers.js 4.3.2 size-checks files on
 * every load without passing the pinned revision, so it misses its own cache, contacts Hugging Face
 * each time and can't load a fully cached model offline (found in X6).
 */
async function cachedSize(url: string): Promise<string | null> {
  const anyRevision = (u: string) => u.replace(/\/resolve\/[^/]+\//, '/resolve/*/');
  const cache = await caches.open(env.cacheKey);
  const key = (await cache.keys()).find((r) => anyRevision(r.url) === anyRevision(url));
  return (key && (await cache.match(key))?.headers.get('content-length')) ?? null;
}
env.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  const sizeCheck = new Headers(init?.headers).get('range') === 'bytes=0-0';
  const cached = sizeCheck ? await cachedSize(url) : null;
  if (cached !== null) return new Response(null, { status: 206, headers: { 'content-range': `bytes 0-0/${cached}` } });
  netFiles.push(`${sizeCheck ? 'check ' : ''}${url.split('/').at(-1)}`);
  const res = await fetch(input, init);
  netHosts.add(new URL(res.url || url).host);
  const total = Number(res.headers.get('content-length') ?? 0);
  netBytes += total;
  if (!res.body || total < 1e6) return res;
  // Big files: count the bytes as they arrive, so the driver's log shows a slow download as one.
  const file = url.split('/').at(-1);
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
export const netStats = () => ({ netBytes, netHosts: [...netHosts], netFiles });
