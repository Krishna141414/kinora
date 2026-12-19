// X1 caption reading inside the YouTube tab (content script side). Two methods, measured
// separately: captions the player loads (via the MAIN-world hook) and the transcript panel.
import {
  buildWindows,
  type Cue,
  cuesToSegments,
  type LectureId,
  parseJson3,
  parsePanelRows,
} from '@kinora/core';
import {
  acceptCaption,
  type CaptionTrack,
  devanagariShare,
  pickTrack,
  spokenLang,
  timedTextInfo,
} from '../lib/captions/tracks';

export type Captured = { url: string; body: string; at: number; via: 'fetch' | 'xhr'; status: number; rtype?: string };
export type Hook = {
  cmd: <T = Record<string, unknown>>(name: string, args?: Record<string, unknown>) => Promise<T>;
  captured: Captured[];
  /** Responses dropped because they belonged to another video than the one on screen. */
  dropped: string[];
};
type Info = {
  ready: boolean;
  videoId: string | null;
  durationSec: number | null;
  adShowing: boolean;
  currentTrack: Record<string, unknown>;
  tracks: CaptionTrack[];
  audioTracks: { audioTrackId?: string }[];
  defaultAudioTrackIndex: number | null;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const videoIdOnScreen = () => new URLSearchParams(location.search).get('v');

async function waitFor<T>(fn: () => T | null | undefined | false, ms: number, step = 200): Promise<T | null> {
  const end = performance.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (performance.now() > end) return null;
    await sleep(step);
  }
}

/** Player ready, on the right video, and no ad playing (ads are waited out, never skipped). */
async function readyInfo(hook: Hook): Promise<{ info: Info; adWaitMs: number }> {
  const t0 = performance.now();
  for (;;) {
    const info = await hook.cmd<Info>('info');
    if (info.ready && info.videoId === videoIdOnScreen() && !info.adShowing) return { info, adWaitMs: performance.now() - t0 };
    if (performance.now() - t0 > 180_000) throw new Error(`player not ready after 180 s (ad: ${String(info.adShowing)})`);
    await sleep(500);
  }
}

function summarise(cues: Cue[], durationSec: number | null, videoId: string) {
  const segments = cuesToSegments(cues, { lectureId: `yt:${videoId}` as LectureId });
  const windows = buildWindows(segments, { lectureId: `yt:${videoId}` as LectureId });
  const text = cues.map((c) => c.text).join(' ');
  return {
    cues: cues.length,
    cuesPerMin: durationSec ? +(cues.length / (durationSec / 60)).toFixed(1) : null,
    lastCueSec: cues.at(-1)?.end ?? null,
    segments: segments.length,
    windows: windows.length,
    devanagariShare: +devanagariShare(text).toFixed(3),
    chars: text.length,
  };
}

/** Spoken language guess when there are several auto tracks: none (pickTrack then takes a manual one). */
export async function readPlayerCaptions(hook: Hook, o: { tlang?: string } = {}) {
  const videoId = videoIdOnScreen() ?? '';
  const { info, adWaitMs } = await readyInfo(hook);
  const spoken = spokenLang(info.audioTracks, info.defaultAudioTrackIndex ?? undefined);
  const base: Record<string, unknown> = { method: 'player' as const, videoId, adWaitMs, durationSec: info.durationSec, tracksOffered: info.tracks, audioTracks: info.audioTracks, spoken };
  const picked = pickTrack(info.tracks, spoken);
  if (!picked) return { ...base, ok: false, error: 'E_YT_NO_CAPTIONS' };
  const mark = hook.captured.length;
  const t0 = performance.now();
  const set = await hook.cmd<{ set: boolean; tracklist?: string[] }>('setTrack', { ...picked });
  if (!set.set) return { ...base, ok: false, picked, error: `track not in player tracklist: ${set.tracklist?.join(' ')}` };
  const matches = (c: Captured) => {
    const i = timedTextInfo(c.url);
    return acceptCaption(c.url, videoId) && i?.lang === picked.languageCode && i.kind === picked.kind && !i.tlang;
  };
  // A fresh response after setTrack, or (player cache) one already captured for this track.
  const full = (c: Captured) => matches(c) && c.body.length > 0;
  let got = await waitFor(() => hook.captured.slice(mark).find(full), 15_000);
  // Second ask after an empty answer: tells a token race (second one full) from a wall (empty again).
  let secondAsk = false;
  if (!got && hook.captured.slice(mark).some(matches)) {
    secondAsk = true;
    await hook.cmd('restore', { prev: {} });
    await sleep(3000);
    await hook.cmd('setTrack', { ...picked });
    got = await waitFor(() => hook.captured.slice(mark).find(full), 15_000);
  }
  const fromCache = !got;
  got ??= hook.captured.slice(0, mark).reverse().find(full) ?? null;
  // Every response for this track, to tell "player got nothing" from "hook read nothing".
  const responses = hook.captured.filter(matches).map((c) => {
    const q = new URL(c.url, location.href).searchParams;
    return { via: c.via, status: c.status, rtype: c.rtype ?? null, bytes: c.body.length, fmt: q.get('fmt'), pot: q.has('pot'), fresh: hook.captured.indexOf(c) >= mark };
  });
  const msToText = got ? Math.round((fromCache ? 0 : got.at) - (fromCache ? 0 : t0)) : null;
  const captionsVisible = !!(await waitFor(() => document.querySelector('.ytp-caption-segment'), 6000));

  let translated: unknown = null;
  if (o.tlang) {
    const mark2 = hook.captured.length;
    await hook.cmd('translate', { tlang: o.tlang });
    const tr = await waitFor(() => hook.captured.slice(mark2).find((c) => timedTextInfo(c.url)?.tlang === o.tlang), 15_000);
    const during = await hook.cmd<Info>('info');
    translated = {
      requested: o.tlang,
      arrived: !!tr,
      info: tr ? timedTextInfo(tr.url) : null,
      // Translations are requested with tlang and never join the track list: the pick stays the same.
      pickUnchanged: pickTrack(during.tracks, spoken)?.vssId === picked.vssId,
    };
  }

  await hook.cmd('restore', { prev: info.currentTrack });
  await sleep(500);
  const after = await hook.cmd<Info>('info');
  const restored = JSON.stringify(after.currentTrack ?? {}) === JSON.stringify(info.currentTrack ?? {});
  Object.assign(base, { responses, captionsVisible, secondAsk });
  if (!got) return { ...base, ok: false, picked, restored, error: responses.length ? 'only empty timedtext responses' : 'no timedtext response within 15 s' };

  let data: unknown;
  try {
    data = JSON.parse(got.body);
  } catch {
    return { ...base, ok: false, picked, restored, error: `not json3: ${got.body.slice(0, 80)}`, format: timedTextInfo(got.url) };
  }
  const parsed = parseJson3(data);
  if (!parsed.ok) return { ...base, ok: false, picked, restored, error: parsed.error.code };
  return {
    ...base,
    ok: true,
    picked,
    fromCache,
    msToText,
    isAuto: parsed.value.isAuto,
    captionsVisible,
    restored,
    translated,
    ...summarise(parsed.value.cues, info.durationSec, videoId),
    privateText: got.body, // raw json3: evals/private only
  };
}

const ROW = 'transcript-segment-view-model, ytd-transcript-segment-renderer';
/**
 * Rows of the open transcript panel only. After SPA navigation YouTube keeps earlier videos'
 * transcript panels in the page (hidden): a document-wide query mixed their rows in (X1 SPA run).
 */
const openRows = () => {
  const panel = [...document.querySelectorAll('ytd-engagement-panel-section-list-renderer')].find(
    (p) => p.getAttribute('visibility') === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED' && p.querySelector(ROW),
  );
  return panel ? [...panel.querySelectorAll(ROW)] : [];
};
let lastRead: { videoId: string; sig: string } | null = null;
const signature = (rows: Element[]) => rows.slice(0, 5).map((r) => r.textContent?.trim()).join('|');
const rowOf = (el: Element) => ({
  time:
    el.querySelector('.ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp')?.textContent?.trim() ?? '',
  text:
    el.querySelector('.ytAttributedStringHost, .segment-text')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
});

const closePanel = () =>
  document
    .querySelector<HTMLElement>(
      'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"] #visibility-button button',
    )
    ?.click();

/**
 * After SPA navigation the URL changes at once but the watch page's data (description, transcript
 * section) catches up later, so the first click can reopen the previous video's transcript (X1 SPA
 * runs). Wait for the page to carry the new id, and on a stale read close, wait and try again.
 */
export async function readTranscriptPanel() {
  const videoId = videoIdOnScreen() ?? '';
  await waitFor(() => document.querySelector('ytd-watch-flexy')?.getAttribute('video-id') === videoId, 10_000);
  let r = await readTranscriptPanelOnce(videoId);
  let attempts = 1;
  for (; !r.ok && attempts < 3 && /previous video|never appeared|E_YT_NO_CAPTIONS/.test(String(r.error)); attempts++) {
    closePanel();
    await sleep(2000);
    r = await readTranscriptPanelOnce(videoId);
  }
  return { ...r, attempts };
}

async function readTranscriptPanelOnce(videoId: string) {
  const t0 = performance.now();
  (document.querySelector('#description-inline-expander #expand') as HTMLElement | null)?.click();
  const button = await waitFor(
    () => document.querySelector<HTMLElement>('ytd-video-description-transcript-section-renderer button'),
    8000,
  );
  if (!button) return { method: 'panel' as const, videoId, ok: false, error: 'no "Show transcript" button' };
  button.click();
  // After SPA navigation the rows appear before their text does (X1 SPA run: empty rows parsed as
  // "no captions"), so wait for text, not just rows.
  const filled = () => openRows().some((r) => rowOf(r).text !== '');
  const first = await waitFor(filled, 15_000);
  if (!first) return { method: 'panel' as const, videoId, ok: false, error: 'transcript rows never appeared' };
  // The previous video's rows still showing (same first rows, other video): wait for the new ones.
  let staleWaitMs = 0;
  if (lastRead && lastRead.videoId !== videoId) {
    const prev = lastRead.sig;
    const t1 = performance.now();
    const fresh = await waitFor(() => filled() && signature(openRows()) !== prev, 10_000);
    staleWaitMs = Math.round(performance.now() - t1);
    if (!fresh) return { method: 'panel' as const, videoId, ok: false, error: 'transcript panel still shows the previous video', staleWaitMs };
  }
  // Scroll to the end until the row count stops growing (the list may be virtualised).
  let count = 0;
  for (let stable = 0; stable < 3; ) {
    const rows = openRows();
    rows[rows.length - 1]?.scrollIntoView({ block: 'end' });
    await sleep(400);
    const n = openRows().length;
    stable = n === count ? stable + 1 : 0;
    count = n;
  }
  const rowEls = openRows();
  lastRead = { videoId, sig: signature(rowEls) };
  const rows = rowEls.map(rowOf);
  const msToText = Math.round(performance.now() - t0);
  // Close the panel again (leave YouTube as we found it).
  closePanel();
  window.scrollTo(0, 0);
  const parsed = parsePanelRows(rows);
  if (!parsed.ok) return { method: 'panel' as const, videoId, ok: false, error: parsed.error.code, rowsSeen: rows.length };
  const durationSec = (document.querySelector('video') as HTMLVideoElement | null)?.duration ?? null;
  return {
    method: 'panel' as const,
    videoId,
    ok: true,
    msToText,
    rowsSeen: rows.length,
    staleWaitMs,
    ...summarise(parsed.value, durationSec, videoId),
    privateText: JSON.stringify(rows), // evals/private only
  };
}

export const chapterCount = () => document.querySelectorAll('.ytp-chapter-hover-container').length;
