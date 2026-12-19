// Lab spikes the driver can start: `npm run lab:ext -- --spike <name>`.
import { getAdapterReport } from '@lab-web/gpu';
import { callOffscreen, type Reply } from './rpc';

type Params = Record<string, unknown>;

/** The watch tab in this window that is in front (manual runs), else any watch tab (driver runs). */
export async function youtubeTab(): Promise<number> {
  const watch = 'https://www.youtube.com/watch*';
  const [tab] = [
    ...(await browser.tabs.query({ url: watch, active: true, currentWindow: true })),
    ...(await browser.tabs.query({ url: watch })),
  ];
  if (tab?.id === undefined) throw new Error('no YouTube watch tab open');
  return tab.id;
}

/** A message to the YouTube tab's content script, retried while it is still starting. */
export async function toTab<T>(tabId: number, m: { type: string } & Params): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      const reply = (await browser.tabs.sendMessage(tabId, m)) as Reply<T> | undefined;
      if (!reply) throw new Error(`no answer to ${m.type}`);
      if (!reply.ok) throw new Error(reply.error);
      return reply.r;
    } catch (e) {
      if (i > 60 || !String(e).includes('Receiving end does not exist')) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

export const spikes: Record<string, (p: Params) => Promise<unknown>> = {
  /** GPU guard check: the adapter seen by the offscreen document and by the panel page. */
  gpu: async () => ({
    offscreen: await callOffscreen({ type: 'off:adapter' }),
    panel: await getAdapterReport(),
  }),

  /** X1: both caption methods on the open video (+ optional auto-translate check). */
  x1: async (p) => {
    const tab = await youtubeTab();
    const player = await toTab(tab, { type: 'cs:x1', method: 'player', ...(p.tlang ? { tlang: p.tlang } : {}) }).catch((e: unknown) => ({ ok: false, error: String(e) }));
    const panel = await toTab(tab, { type: 'cs:x1', method: 'panel' }).catch((e: unknown) => ({ ok: false, error: String(e) }));
    return { player, panel };
  },

  /** X1 SPA: move between videos inside YouTube (no reload) and read captions on each. */
  'x1-spa': async (p) => {
    const tab = await youtubeTab();
    const ids = p.ids as string[];
    const steps = [];
    for (const [i, videoId] of ids.entries()) {
      const nav = i === 0 ? { arrived: true, ms: 0, first: true } : await toTab(tab, { type: 'cs:navigate', videoId });
      type Read = { ok: boolean; videoId: string; cues?: number; error?: string };
      const r = await toTab<Read>(tab, { type: 'cs:x1', method: String(p.method ?? 'panel') }).catch((e: unknown): Read => ({ ok: false, videoId: '', error: String(e) }));
      steps.push({ videoId, nav, ok: r.ok, cues: r.cues ?? null, readFrom: r.videoId, wrongVideo: r.ok && r.videoId !== videoId, error: r.error ?? null });
    }
    return { steps, dropped: await toTab(tab, { type: 'cs:dropped' }) };
  },

  /** Checks Krishna's manual "Run X1" button: click it, wait, report the status line. */
  'x1-button': async () => {
    const buttons = [...document.querySelectorAll('button')];
    const run = buttons.find((b) => b.textContent?.startsWith('Run X1'));
    if (!run) throw new Error('no Run X1 button');
    run.click();
    await new Promise((r) => setTimeout(r, 500));
    while (run.disabled) await new Promise((r) => setTimeout(r, 500));
    return { status: document.querySelector('[role=status]')?.textContent, saved: document.querySelectorAll('p')[1]?.textContent };
  },

  /** Research E1 (lab only): does a plain request to the caption URL come back empty? */
  'x1-e1': async () => toTab(await youtubeTab(), { type: 'cs:e1' }),
};
