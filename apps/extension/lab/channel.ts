// Bulk data between extension pages (audio, frames): BroadcastChannel in the extension origin
// (structured clone), because chrome.runtime messages are JSON only. Lab only checks ids.
type Req = { id: string; op: string; payload: unknown };
type Res = { id: string; ok: boolean; r?: unknown; error?: string };
const NAME = 'kinora-lab';

export function channelServe(handlers: Record<string, (payload: never) => Promise<unknown>>): void {
  const ch = new BroadcastChannel(NAME);
  ch.onmessage = async (e: MessageEvent<Req | Res>) => {
    const m = e.data;
    if (!('op' in m) || !handlers[m.op]) return;
    try {
      ch.postMessage({ id: m.id, ok: true, r: await handlers[m.op]!(m.payload as never) } satisfies Res);
    } catch (err) {
      ch.postMessage({ id: m.id, ok: false, error: err instanceof Error ? `${err.message}\n${err.stack}` : String(err) } satisfies Res);
    }
  };
}

export function channelCall<T>(op: string, payload: unknown): Promise<T> {
  const ch = new BroadcastChannel(NAME);
  const id = crypto.randomUUID();
  return new Promise<T>((resolve, reject) => {
    ch.onmessage = (e: MessageEvent<Req | Res>) => {
      const m = e.data;
      if ('op' in m || m.id !== id) return;
      if (m.ok) resolve(m.r as T);
      else reject(new Error(m.error));
    };
    ch.postMessage({ id, op, payload } satisfies Req);
  }).finally(() => ch.close());
}
