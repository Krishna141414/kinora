// X1/X3 lab content script (isolated world) on YouTube. Starts the MAIN-world hook at
// document_start and answers `cs:*` messages from the lab panel. Acts on /watch pages only.
import { type Captured, chapterCount, type Hook, readPlayerCaptions, readTranscriptPanel, videoIdOnScreen } from '../lab/youtube';
import { serve } from '../lab/rpc';
import { acceptCaption } from '../lib/captions/tracks';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  async main() {
    const captured: Captured[] = [];
    const dropped: string[] = [];
    const pending = new Map<number, (r: { result?: unknown; error?: string }) => void>();
    let seq = 0;
    const { script } = await injectScript('/lab-hook.js', {
      keepInDom: true,
      modifyScript(s) {
        s.addEventListener('kinora:timedtext', (e) => {
          const c = JSON.parse(String((e as CustomEvent).detail)) as Captured;
          const v = videoIdOnScreen();
          // Review Focus 1: a late response for the previous video is dropped, never mixed in.
          if (v && !acceptCaption(c.url, v)) dropped.push(c.url);
          else captured.push(c);
        });
        s.addEventListener('kinora:reply', (e) => {
          const r = JSON.parse(String((e as CustomEvent).detail)) as { id: number; result?: unknown; error?: string };
          pending.get(r.id)?.(r);
          pending.delete(r.id);
        });
      },
    });
    const hook: Hook = {
      captured,
      dropped,
      cmd: (name, args = {}) =>
        new Promise((resolve, reject) => {
          const id = ++seq;
          const timer = setTimeout(() => (pending.delete(id), reject(new Error(`hook ${name} timed out`))), 30_000);
          pending.set(id, (r) => {
            clearTimeout(timer);
            if (r.error) reject(new Error(r.error));
            else resolve(r.result as never);
          });
          script.dispatchEvent(new CustomEvent('kinora:cmd', { detail: JSON.stringify({ id, cmd: name, args }) }));
        }),
    };

    serve('cs:', {
      'cs:x1': async (m) => ({
        ...(m.method === 'panel'
          ? await readTranscriptPanel()
          : await readPlayerCaptions(hook, m.tlang ? { tlang: String(m.tlang) } : {})),
        chapters: chapterCount(),
        signedIn: !!document.querySelector('#avatar-btn'), // logged-out vs signed-in YouTube
      }),
      'cs:e1': () => hook.cmd('e1'),
      'cs:navigate': async (m) => {
        const t0 = performance.now();
        await hook.cmd('navigate', { videoId: m.videoId });
        for (let i = 0; i < 75 && videoIdOnScreen() !== m.videoId; i++) await new Promise((r) => setTimeout(r, 200));
        // Still answering = same document = no reload.
        return { arrived: videoIdOnScreen() === m.videoId, ms: Math.round(performance.now() - t0) };
      },
      'cs:dropped': async () => ({ dropped: dropped.length, urls: dropped.map((u) => new URL(u, location.href).searchParams.get('v')) }),
    });
  },
});
