// Lab spikes the driver can start: `npm run lab:ext -- --spike <name>`.
import { getAdapterReport } from '@lab-web/gpu';
import type { Cue } from '@kinora/core';
import { lab, labEvent } from '@lab-web/bridge';
import { type Reply } from './rpc';
import { channelCall } from './channel';
import { call, callOffscreen } from './rpc';
import { buildSearch } from './search';

/** The clip the driver put into the lab page's file input (`--clip`). */
async function clipAudio(range?: { fromSec: number; toSec: number }) {
  const file = document.querySelector<HTMLInputElement>('input[data-lab="clip"]')?.files?.[0];
  if (!file) throw new Error('no clip: pass --clip to lab:ext');
  const { decodeToMono16k } = await import('@lab-web/audio/decode');
  return { name: file.name, audio: await decodeToMono16k(file, range) };
}

type JobLog = { started: number; done: boolean; events: { wallMs: number; type: string; i?: number; n?: number }[]; result: unknown; error: string | null };
async function waitJob(): Promise<JobLog> {
  for (;;) {
    const j = await callOffscreen<JobLog>({ type: 'off:job' });
    if (j.done) return j;
    await new Promise((r) => setTimeout(r, 2000));
  }
}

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
  labEvent('to-tab', { message: m.type }); // a stalled run shows its last step in the driver's log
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

type DriverAction = { action: 'press'; key: string } | { action: 'hover'; selector: string } | { action: 'resize'; width: number; height: number } | { action: 'shot'; name: string } | { action: 'newtab' } | { action: 'back' };
/** Asks scripts/lab/ext.mjs for real input on the YouTube tab and waits for it. */
async function driver(a: DriverAction): Promise<{ ok: boolean; error?: string }> {
  const state = lab() as ReturnType<typeof lab> & { driver?: DriverAction; driverDone?: { ok: boolean; error?: string } };
  delete state.driverDone;
  state.driver = a;
  for (let i = 0; i < 100 && !state.driverDone; i++) await new Promise((r) => setTimeout(r, 300));
  await new Promise((r) => setTimeout(r, 1200)); // let YouTube re-lay out
  return state.driverDone ?? { ok: false, error: 'driver timeout' };
}

export type PlayerState = { t: number; paused: boolean | null; readyState: number; ad: boolean; error: string | null };
/** Does the lecture really play past `sec` (not just accept the position)? Gives up on an error or 30 s without movement. */
export async function playsPast(tab: number, sec: number, maxMs: number) {
  const t0 = performance.now();
  const samples: (PlayerState & { ms: number })[] = [];
  for (;;) {
    const s = await toTab<PlayerState>(tab, { type: 'cs:state' });
    const ms = Math.round(performance.now() - t0);
    samples.push({ ms, ...s });
    const ok = !s.ad && s.t > sec && s.t < sec + 60;
    const maxT = Math.max(0, ...samples.filter((x) => !x.ad).map((x) => x.t));
    const dead = !!s.error || (samples.length > 30 && samples.slice(-30).every((x) => x.t === s.t));
    if (ok || dead || ms > maxMs) return { ok, ms, maxT, errorAtMs: samples.find((x) => x.error)?.ms ?? null, adSamples: samples.filter((x) => x.ad).length, first: samples[0], last: samples.at(-1) };
    await new Promise((r) => setTimeout(r, 1000));
  }
}

type Perf = { droppedFrames: number | null; totalFrames: number | null; longTasks: number };
/** Whole-laptop CPU and YouTube's smoothness between this call and the returned function's. */
async function loadMeter(tab: number) {
  const cpu = async () => {
    const { processors } = await browser.system.cpu.getInfo();
    return processors.reduce((a, p) => ({ idle: a.idle + (p.usage?.idle ?? 0), total: a.total + (p.usage?.total ?? 0) }), { idle: 0, total: 0 });
  };
  const t0 = performance.now();
  const [c0, p0] = [await cpu(), await toTab<Perf>(tab, { type: 'cs:perf' })];
  return async () => {
    const [c1, p1] = [await cpu(), await toTab<Perf>(tab, { type: 'cs:perf' })];
    return {
      sec: Math.round((performance.now() - t0) / 1000),
      laptopCpuPct: Math.round(100 * (1 - (c1.idle - c0.idle) / (c1.total - c0.total))),
      droppedFrames: (p1.droppedFrames ?? 0) - (p0.droppedFrames ?? 0),
      totalFrames: (p1.totalFrames ?? 0) - (p0.totalFrames ?? 0),
      longTasks: p1.longTasks - p0.longTasks,
    };
  };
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
      type Read = { ok: boolean; videoId: string; cues?: number; error?: string; rowsSeen?: number; attempts?: number };
      const r = await toTab<Read>(tab, { type: 'cs:x1', method: String(p.method ?? 'panel') }).catch((e: unknown): Read => ({ ok: false, videoId: '', error: String(e) }));
      steps.push({ videoId, nav, ok: r.ok, cues: r.cues ?? null, rowsSeen: r.rowsSeen ?? null, attempts: r.attempts ?? null, readFrom: r.videoId, wrongVideo: r.ok && r.videoId !== videoId, error: r.error ?? null });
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
    const adWait = await toTab<{ adWaitMs: number }>(tab, { type: 'cs:ad-wait' });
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
    return { videoId: cap.videoId, adWaitMs: adWait.adWaitMs, cues: cap.cues.length, indexMs: s.indexMs, windows: s.windows, searches, seeks, placed, views, perf, spa };
  },

  /** X3 follow-up: after a seek, does the lecture really play on from there (not just accept the position)? */
  'x3-seek': async (p) => {
    const tab = await youtubeTab();
    await browser.tabs.update(tab, { active: true });
    await toTab(tab, { type: 'cs:pause', pause: false });
    const before = await playsPast(tab, Number(p.playFirstSec ?? 0), 300_000);
    const seeks = [];
    for (const sec of p.seeks as number[]) {
      const seek = await toTab(tab, { type: 'cs:seek', sec });
      seeks.push({ sec, seek, plays: await playsPast(tab, sec + 3, 120_000) });
    }
    return { before, seeks };
  },

  /** X2: one model run in the offscreen document or in the panel page (Phase 1 numbers to compare). */
  'x2-models': async (p) => {
    const m = await import('./models');
    const context = String(p.context ?? 'offscreen');
    const model = String(p.model) as keyof typeof m.MODELS;
    const where = { context, crossOriginIsolated: context === 'panel' ? self.crossOriginIsolated : undefined };
    if (model === 'e5') {
      const params = { ...m.MODELS.e5, device: p.device, dtype: p.dtype };
      if (context !== 'panel') await call({ type: 'lab:ensure-offscreen' });
      const r = context === 'panel' ? await m.embedTexts(params) : await channelCall('embed', params);
      return { ...where, model, r };
    }
    const range = p.toSec !== undefined ? { fromSec: Number(p.fromSec ?? 0), toSec: Number(p.toSec) } : undefined;
    const { name, audio } = p.loadOnly ? { name: null, audio: new Float32Array(16000) } : await clipAudio(range);
    const audioSec = audio.length / 16000;
    const req = { ...m.MODELS[model], device: p.device as 'webgpu' | 'wasm', dtype: String(p.dtype), language: null, timestamps: true as const, audio, loadOnly: !!p.loadOnly };
    let r: Record<string, unknown>;
    if (context === 'panel') r = { ...(await m.transcribe(req)) };
    else {
      await call({ type: 'lab:ensure-offscreen' });
      r = await channelCall('asr', req);
    }
    return { ...where, model, clip: name, audioSec, rtf: p.loadOnly ? null : Number(r.inferMs) / 1000 / audioSec, loadMs: r.loadMs, netBytes: r.netBytes, netHosts: r.netHosts, netFiles: r.netFiles, crossOriginIsolatedOffscreen: r.crossOriginIsolated, threads: r.threads, words: String(r.text ?? '').split(/\s+/).length, text: r.text };
  },

  /** X2: a 10-minute job in the offscreen document; the driver closes the panel page meanwhile. */
  'x2-close': async (p) => {
    const { audio } = await clipAudio({ fromSec: 0, toSec: Number(p.toSec ?? 600) });
    const m = await import('./models');
    const segments: Float32Array[] = [];
    for (let i = 0; i < audio.length; i += 30 * 16000) segments.push(audio.slice(i, i + 30 * 16000));
    await call({ type: 'lab:ensure-offscreen' });
    await channelCall('asr-job', { ...m.MODELS.swift, device: 'webgpu', dtype: 'fp32', language: null, timestamps: false, audio: new Float32Array(0), segments });
    return waitJob();
  },
  'x2-close-resume': async () => waitJob(),

  /** X6: save a lecture's index in the extension's IndexedDB, then time reopening it to a first result. */
  'x6-reopen': async (p) => {
    const tab = await youtubeTab();
    const cap = await toTab<{ videoId: string; cues: Cue[] }>(tab, { type: 'cs:cues' });
    const { store } = await import('./store');
    const { openSaved } = await import('./search');
    const built = buildSearch(cap.videoId, cap.cues);
    const t0 = performance.now();
    await store.lectures.put(await built.save());
    const saveMs = Math.round(performance.now() - t0);
    await browser.tabs.reload(tab); // the user comes back to the video
    const t1 = performance.now();
    const saved = await store.lectures.get(cap.videoId);
    const search = saved ? await openSaved(saved) : null;
    const first = search?.(String(p.query ?? 'introduction'));
    const reopenMs = Math.round(performance.now() - t1);
    const est = await navigator.storage.estimate();
    return {
      videoId: cap.videoId, cues: cap.cues.length, indexMs: built.indexMs, saveMs, snapshotKB: Math.round((saved?.snapshot.length ?? 0) / 1024),
      reopenToFirstResultMs: reopenMs, firstResultMoments: first?.moments.length ?? null,
      quotaMB: Math.round((est.quota ?? 0) / 2 ** 20), usageMB: Math.round((est.usage ?? 0) / 2 ** 20),
      persisted: await navigator.storage.persisted(), persist: await navigator.storage.persist(),
    };
  },

  /**
   * Diagnosis, 2026-12-21 ("Cannot capture a tab with an active stream" in Krishna's session). Needs
   * --invoke and no --listen (the icon grants capture, as for a person). Does a Listen that is never
   * stopped block the next capture? Does the real side panel survive a switch to another tab?
   */
  'orphan-check': async () => {
    const m = await import('./models');
    const tab = await youtubeTab();
    const panels = async () => (await browser.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] })).map((c) => c.documentId);
    const streamId = () => call<string>({ type: 'lab:stream-id', tabId: tab }).then(() => 'got an id', (e: unknown) => String(e).split('\n')[0]);
    const captured = () => call({ type: 'lab:captured-tabs' });
    await call({ type: 'lab:ensure-offscreen' });
    await toTab(tab, { type: 'cs:pause', pause: false });
    const out: Record<string, unknown> = { panelsAtStart: await panels() };
    await channelCall('listen-start', { streamId: await call<string>({ type: 'lab:stream-id', tabId: tab }), ...m.MODELS.swift, device: 'webgpu', dtype: 'fp32' });
    await new Promise((r) => setTimeout(r, 5000));
    out.capturedWhileListening = await captured();
    out.secondIdWhileListening = await streamId(); // the orphan is released first, so this gets an id
    out.capturedAfterRelease = await captured();
    out.listenAfterRelease = await callOffscreen<{ on: boolean }>({ type: 'off:listen' });
    out.newTab = await driver({ action: 'newtab' });
    await new Promise((r) => setTimeout(r, 3000));
    out.panelsOnOtherTab = await panels();
    out.back = await driver({ action: 'back' });
    await new Promise((r) => setTimeout(r, 3000));
    out.panelsBack = await panels();
    out.capturedAfterStop = await captured();
    out.idAfterStop = await streamId(); // this id is never used
    await new Promise((r) => setTimeout(r, 15_000));
    out.capturedAfterUnusedId = await captured();
    out.idAfterUnusedId = await streamId();
    return out;
  },

  /**
   * X4 Listen mode: tab audio → offscreen ASR while the video plays at `rate` for `minutes`;
   * optional handling script (seek back, pause, speed change); Done-when 3 search over what was heard.
   */
  x4: async (p) => {
    const m = await import('./models');
    const tab = await youtubeTab();
    const minutes = Number(p.minutes ?? 1);
    const model = String(p.model ?? 'swift') as 'swift' | 'apex';
    await call({ type: 'lab:ensure-offscreen' });
    await browser.tabs.update(tab, { active: true }); // watched, not in the background: ads can hang there (X1)
    await toTab(tab, { type: 'cs:pause', pause: false }); // a pre-roll ad only shows once playback starts
    await toTab(tab, { type: 'cs:ad-wait' }); // YouTube ignores seeks during ads (X3)
    if (p.startSec !== undefined) await toTab(tab, { type: 'cs:seek', sec: Number(p.startSec) });
    await toTab(tab, { type: 'cs:rate', rate: Number(p.rate ?? 1) });
    await toTab(tab, { type: 'cs:pause', pause: false });
    await toTab(tab, { type: 'cs:stamps', on: true });
    let idle: unknown = null; // the video alone, before Kinora works
    if (p.baselineSec) {
      const stopMeter = await loadMeter(tab);
      await new Promise((r) => setTimeout(r, Number(p.baselineSec) * 1000));
      idle = await stopMeter();
    }
    if (p.frames) await channelCall('frames-init', { siglip: p.siglip ?? 'off' });
    let streamId: string;
    try {
      streamId = await call<string>({ type: 'lab:stream-id', tabId: tab });
    } catch (e) {
      await toTab(tab, { type: 'cs:stamps', on: false });
      return { streamIdOk: false, streamIdError: String(e), capturedTabs: await call({ type: 'lab:captured-tabs' }) };
    }
    const t0 = Date.now();
    await channelCall('listen-start', { streamId, ...m.MODELS[model], device: p.device ?? 'webgpu', dtype: p.dtype ?? 'fp32' });
    if (p.frames) await toTab(tab, { type: 'cs:frames', on: true, everySec: 2 });
    const stopWorkMeter = await loadMeter(tab);
    const audible: unknown[] = [];
    const handled: unknown[] = [];
    const steps = p.handling ? [
      { at: 120, name: 'seek back 60 s', run: async () => toTab(tab, { type: 'cs:seekBy', by: -60 }) },
      { at: 240, name: 'pause 30 s', run: async () => {
        await toTab(tab, { type: 'cs:pause', pause: true });
        await new Promise((r) => setTimeout(r, 30_000));
        return toTab(tab, { type: 'cs:pause', pause: false });
      } },
      { at: 330, name: 'speed 1.5x', run: async () => toTab(tab, { type: 'cs:rate', rate: 1.5 }) },
    ] : [];
    for (let sec = 0; sec < minutes * 60; sec += 5) {
      await new Promise((r) => setTimeout(r, 5000));
      const st = await callOffscreen<Record<string, unknown>>({ type: 'off:listen' });
      labEvent('listen', { sec, ...st, player: await toTab(tab, { type: 'cs:state' }) });
      if (sec % 30 === 0) audible.push({ sec, ...(await call<object>({ type: 'lab:tab-audible', tabId: tab })) });
      const step = steps.find((x) => x.at === sec);
      if (step) handled.push({ name: step.name, at: sec, r: await step.run() });
    }
    const working = await stopWorkMeter();
    const canvasStats = p.frames ? await toTab(tab, { type: 'cs:frames', on: false }) : null;
    const frames = p.frames ? { canvasStats, report: await channelCall('frames-report', { queries: [] }) } : null;
    const state = await channelCall<{ heard: { start: number; end: number; text: string }[]; pieces: { audioSec: number; inferMs?: number; wallEnd: number; doneAt?: number; dropped?: string }[]; levels: { t: number; rms: number; playing: boolean }[]; loaded: unknown; errors: string[] }>('listen-stop', null);
    const capturedAfterStop = await call({ type: 'lab:captured-tabs' });
    await new Promise((r) => setTimeout(r, 3000));
    const capturedAfterStop3s = await call({ type: 'lab:captured-tabs' });
    const audibleAfterStop = { ...(await call<object>({ type: 'lab:tab-audible', tabId: tab })), player: await toTab(tab, { type: 'cs:state' }) };
    await toTab(tab, { type: 'cs:stamps', on: false });
    await toTab(tab, { type: 'cs:rate', rate: 1 });
    const done = state.pieces.filter((x) => x.inferMs !== undefined);
    const audioSec = done.reduce((a, x) => a + x.audioSec, 0);
    const lags = done.map((x) => (x.doneAt! - x.wallEnd) / 1000);
    // Audible: a 5 s stretch of playback with any level above about -54 dBFS.
    const buckets = new Map<number, boolean>();
    for (const l of state.levels) if (l.playing) buckets.set(Math.floor(l.t / 5000), (buckets.get(Math.floor(l.t / 5000)) ?? false) || l.rms > 0.002);
    let search: unknown = null;
    if (p.searchQuery && state.heard.length) {
      const s2 = buildSearch(String(p.videoId ?? 'listen'), state.heard);
      search = (p.searchQuery as string[]).map((q) => ({ query: q, moments: s2.search(q).moments.length }));
    }
    return {
      streamIdOk: true, model, device: p.device ?? 'webgpu', dtype: p.dtype ?? 'fp32', rate: Number(p.rate ?? 1), minutes, wallSec: (Date.now() - t0) / 1000,
      loaded: state.loaded, pieces: state.pieces.length, piecesDone: done.length, droppedPieces: state.pieces.filter((x) => x.dropped).map((x) => x.dropped),
      audioSec, rtf: audioSec ? done.reduce((a, x) => a + x.inferMs!, 0) / 1000 / audioSec : null,
      lagSec: { last: lags.at(-1) ?? null, max: lags.length ? Math.max(...lags) : null, median: lags.length ? [...lags].sort((a, b) => a - b)[Math.floor(lags.length / 2)] : null },
      audibleShare: buckets.size ? [...buckets.values()].filter(Boolean).length / buckets.size : null,
      load: { idle, working }, frames, audible, audibleAfterStop, capturedAfterStop, capturedAfterStop3s, handled, errors: state.errors, search, heard: state.heard,
    };
  },

  /**
   * X5 frames while the video plays: source canvas (page <video>) or capture (tab stream), one quality
   * level, `minutes` long; OCR + SigLIP in the offscreen document; usability numbers alongside.
   */
  x5: async (p) => {
    const tab = await youtubeTab();
    const source = String(p.source ?? 'canvas');
    const everySec = Number(p.everySec ?? 2);
    await call({ type: 'lab:ensure-offscreen' });
    const initMs = await channelCall('frames-init', { siglip: p.siglip ?? 'webgpu' });
    const quality = await toTab(tab, { type: 'cs:quality', level: p.quality ?? 'hd720' });
    await browser.tabs.update(tab, { active: true }); // watched, not in the background: ads can hang there (X1)
    await toTab(tab, { type: 'cs:pause', pause: false }); // a pre-roll ad only shows once playback starts
    await toTab(tab, { type: 'cs:ad-wait' }); // YouTube ignores seeks during ads (X3)
    if (p.startSec !== undefined) await toTab(tab, { type: 'cs:seek', sec: Number(p.startSec) });
    await toTab(tab, { type: 'cs:pause', pause: false });
    await toTab(tab, { type: 'cs:stamps', on: true });
    const perfBefore = await toTab<{ droppedFrames: number | null; totalFrames: number | null; longTasks: number }>(tab, { type: 'cs:perf' });
    // Another window's smoothness (Krishna's "no lag in other tabs"): a small popup timing its frames.
    const jank = { frames: 0, over50: 0, maxMs: 0 };
    const jc = new BroadcastChannel('kinora-jank');
    jc.onmessage = (e: MessageEvent<typeof jank>) => Object.assign(jank, e.data);
    const popup = p.jank === false ? null : await call<number | null>({ type: 'lab:jank-window' });
    let capture: unknown = null;
    if (source === 'canvas') await toTab(tab, { type: 'cs:frames', on: true, everySec, scaleHeight: p.scaleHeight });
    else capture = await channelCall('capture-start', { streamId: await call<string>({ type: 'lab:stream-id', tabId: tab }), everySec });
    for (let sec = 0; sec < Number(p.minutes ?? 1) * 60; sec += 10) {
      await new Promise((r) => setTimeout(r, 10_000));
      labEvent('frames', { sec, ...jank });
    }
    const canvasStats = source === 'canvas' ? await toTab(tab, { type: 'cs:frames', on: false }) : null;
    const report = await channelCall('frames-report', { queries: (p.queries as string[]) ?? [] });
    const perfAfter = await toTab<{ droppedFrames: number | null; totalFrames: number | null; longTasks: number; longTaskMaxMs: number }>(tab, { type: 'cs:perf' });
    await toTab(tab, { type: 'cs:stamps', on: false });
    if (popup !== null) await call({ type: 'lab:jank-window', close: popup });
    jc.close();
    return {
      source, quality: p.quality ?? 'hd720', qualityNow: quality, scaleHeight: p.scaleHeight ?? null, everySec, siglip: p.siglip ?? 'webgpu', initMs, capture, canvasStats, report,
      droppedFramesDelta: perfAfter.droppedFrames !== null && perfBefore.droppedFrames !== null ? perfAfter.droppedFrames - perfBefore.droppedFrames : null,
      totalFramesDelta: perfAfter.totalFrames !== null && perfBefore.totalFrames !== null ? perfAfter.totalFrames - perfBefore.totalFrames : null,
      longTasksDelta: perfAfter.longTasks - perfBefore.longTasks, longTaskMaxMs: perfAfter.longTaskMaxMs, otherWindow: jank,
    };
  },

  /**
   * Dry run of Krishna's session on the local page: presses each step's main button like they would
   * (results go to the extension's private file system instead of evals/private).
   */
  'session-dry': async (p) => {
    const root = document.getElementById('app')!;
    (window as unknown as { __labDir: () => Promise<FileSystemDirectoryHandle> }).__labDir = () => navigator.storage.getDirectory();
    const log: { title: string; sec: number; status: string }[] = [];
    const only = p.only as string | undefined;
    for (const end = Date.now() + Number(p.maxMin ?? 30) * 60_000; Date.now() < end; ) {
      const title = root.querySelector('h1')?.textContent ?? '';
      if (title.startsWith('All done')) return { finished: true, log };
      const skip = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Skip this step');
      if (only && skip && !new RegExp(only).test(title)) {
        skip.click();
        while (root.querySelector('h1')?.textContent === title) await new Promise((r) => setTimeout(r, 50));
        continue;
      }
      const t0 = Date.now();
      while ((root.querySelector('h1')?.textContent ?? '') === title) {
        const status = root.querySelector('[role=status]')?.textContent ?? '';
        if (status.startsWith('Did not work')) return { finished: false, log, stoppedAt: title, status };
        const b = root.querySelector<HTMLButtonElement>('button[data-main]');
        if (b) {
          if (/Next step|Yes|Good|Normal/.test(b.textContent ?? '')) log.push({ title, sec: Math.round((Date.now() - t0) / 1000), status });
          b.click();
        }
        await new Promise((r) => setTimeout(r, 300));
      }
      labEvent('session', { done: title });
    }
    return { finished: false, log, stoppedAt: 'time limit' };
  },

  /** Task 11, after ext.mjs --invoke: does the toolbar icon open the panel and allow capture, also on the next lecture? */
  'invoke-check': async () => {
    const tab = await youtubeTab();
    const look = async () => ({
      panels: (await browser.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] })).map((c) => c.documentId),
      capture: await call<string>({ type: 'lab:stream-id', tabId: tab }).then(() => 'allowed', (e: unknown) => String(e).split('\n')[0]),
    });
    for (let i = 0; i < 20 && !(await browser.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] })).length; i++) await new Promise((r) => setTimeout(r, 250));
    const afterIcon = await look();
    const open = async (url: string, ready: () => Promise<boolean>) => {
      await browser.tabs.update(tab, { url });
      for (let i = 0; i < 60 && !(await ready().catch(() => false)); i++) await new Promise((r) => setTimeout(r, 250));
      return look();
    };
    const nextLecture = await open('https://www.youtube.com/watch?v=kinoralocal2', async () => (await toTab<{ videoId: string }>(tab, { type: 'cs:geom' })).videoId === 'kinoralocal2');
    const homePage = await open('https://www.youtube.com/', async () => (await browser.tabs.get(tab)).status === 'complete');
    return { afterIcon, nextLecture, homePage };
  },

  /** Research E1 (lab only): does a plain request to the caption URL come back empty? */
  'x1-e1': async () => toTab(await youtubeTab(), { type: 'cs:e1' }),
};
