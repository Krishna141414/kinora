// Lab messaging: small JSON messages over chrome.runtime. The service worker answers `lab:*`,
// the offscreen document answers `off:*` (both hear every runtime message, so the prefix routes).
// zod validation of every message is Phase 7 (ARCHITECTURE §11.3); the lab only checks the sender.
export type Msg = { type: string } & Record<string, unknown>;
export type Reply<T = unknown> = { ok: true; r: T } | { ok: false; error: string };
type Handler = (m: Msg, sender: Browser.runtime.MessageSender) => Promise<unknown>;

/** Answers messages whose type starts with `prefix`, only from this extension's own contexts. */
export function serve(prefix: string, handlers: Record<string, Handler>): void {
  browser.runtime.onMessage.addListener((m: Msg, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id || !m?.type?.startsWith(prefix)) return;
    const h = handlers[m.type];
    if (!h) return;
    h(m, sender).then(
      (r) => sendResponse({ ok: true, r }),
      (e: unknown) => sendResponse({ ok: false, error: e instanceof Error ? `${e.message}\n${e.stack}` : String(e) }),
    );
    return true; // async reply
  });
}

export async function call<T>(m: Msg): Promise<T> {
  const reply = (await browser.runtime.sendMessage(m)) as Reply<T> | undefined;
  if (!reply) throw new Error(`no handler answered ${m.type}`);
  if (!reply.ok) throw new Error(reply.error);
  return reply.r;
}

/** Messages for the offscreen document: the service worker creates it first if needed. */
export async function callOffscreen<T>(m: Msg): Promise<T> {
  await call({ type: 'lab:ensure-offscreen' });
  return call<T>(m);
}
