// Lab spikes the driver can start: `npm run lab:ext -- --spike <name>`.
import { getAdapterReport } from '@lab-web/gpu';
import type { Cue } from '@kinora/core';
import { lab } from '@lab-web/bridge';
import { callOffscreen, type Reply } from './rpc';
import { buildSearch } from './search';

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

type DriverAction = { action: 'press'; key: string } | { action: 'hover'; selector: string } | { action: 'resize'; width: number; height: number } | { action: 'shot'; name: string };
/** Asks scripts/lab/ext.mjs for real input on the YouTube tab and waits for it. */
async function driver(a: DriverAction): Promise<{ ok: boolean; error?: string }> {
  const state = lab() as ReturnType<typeof lab> & { driver?: DriverAction; driverDone?: { ok: boolean; error?: string } };
  delete state.driverDone;
  state.driver = a;
  for (let i = 0; i < 100 && !state.driverDone; i++) await new Promise((r) => setTimeout(r, 300));
  await new Promise((r) => setTimeout(r, 1200)); // let YouTube re-lay out
  return state.driverDone ?? { ok: false, error: 'driver timeout' };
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

  /**
   * X3 + Done-when 2: captions → moments in the panel → click one → the video seeks; dots on the
   * progress bar through theater, fullscreen, hover, resize and SPA navigation.
   */
  x3: async (p) => {
    const tab = await youtubeTab();
    const geom = () => toTab<Record<string, unknown>>(tab, { type: 'cs:geom' });
    const cap = await toTab<{ videoId: string; durationSec: number; cues: Cue[] }>(tab, { type: 'cs:cues' });
    const s = buildSearch(cap.videoId, cap.cues);
    const queries = (p.queries as string[]) ?? [];
    const searches = queries.map((q) => {
      const r = s.search(q);
      return { query: q, ms: r.ms, moments: r.moments.length, missingWords: r.missingWords, top: r.moments.slice(0, 5).map((m) => ({ start: m.start, end: m.end, jumpAt: m.jumpAt, depth: m.depth, tags: m.tags })) };
    });
    const first = s.search(queries[0] ?? '');
    // The panel's results list, as a user sees it: one button per moment; click → seek.
    const list = document.createElement('ol');
    const seeks: unknown[] = [];
    for (const m of first.moments.slice(0, 10)) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${Math.floor(m.jumpAt / 60)}:${String(Math.floor(m.jumpAt % 60)).padStart(2, '0')} ${m.depth ?? ''}`;
      b.onclick = async () => seeks.push(await toTab(tab, { type: 'cs:seek', sec: m.jumpAt }));
      li.append(b);
      list.append(li);
    }
    document.body.append(list);
    for (const b of [...list.querySelectorAll('button')].slice(0, 3)) {
      b.click();
      while (seeks.length < [...list.querySelectorAll('button')].indexOf(b) + 1) await new Promise((r) => setTimeout(r, 200));
    }
    const placed = await toTab(tab, { type: 'cs:dots', starts: first.moments.map((m) => m.jumpAt) });
    const views: Record<string, unknown> = {};
    views.normal = await geom();
    await driver({ action: 'shot', name: 'normal' });
    await driver({ action: 'press', key: 't' });
    views.theater = await geom();
    await driver({ action: 'shot', name: 'theater' });
    await driver({ action: 'press', key: 't' });
    await driver({ action: 'press', key: 'f' });
    views.fullscreen = await geom();
    await driver({ action: 'shot', name: 'fullscreen' });
    await driver({ action: 'press', key: 'f' });
    await driver({ action: 'hover', selector: '.ytp-progress-bar' });
    views.hover = await geom();
    await driver({ action: 'shot', name: 'hover' });
    await driver({ action: 'resize', width: 900, height: 700 });
    views.resized = await geom();
    await driver({ action: 'resize', width: 1280, height: 720 });
    views.restored = await geom();
    const perf = await toTab(tab, { type: 'cs:perf' });
    let spa: unknown = null;
    if (p.next) {
      const nav = await toTab(tab, { type: 'cs:navigate', videoId: p.next });
      spa = { nav, after: await geom() };
    }
    return { videoId: cap.videoId, cues: cap.cues.length, indexMs: s.indexMs, windows: s.windows, searches, seeks, placed, views, perf, spa };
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
