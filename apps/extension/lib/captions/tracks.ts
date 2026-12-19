// Caption track helpers (ARCHITECTURE §11.2). Pure: used by the X1 lab now, by the caption
// adapter in Phase 7. Everything here reads what the YouTube player itself requested.

export type CaptionTrack = {
  languageCode: string;
  kind: 'asr' | 'manual';
  name: string;
  vssId: string;
};

export type TimedTextInfo = {
  videoId: string | null;
  lang: string | null;
  kind: 'asr' | 'manual';
  /** Set when the player asked YouTube to auto-translate the track. */
  tlang: string | null;
};

const parse = (url: string): URL | null => {
  try {
    return new URL(url, 'https://www.youtube.com');
  } catch {
    return null;
  }
};

export function isTimedTextUrl(url: string): boolean {
  return parse(url)?.pathname === '/api/timedtext';
}

export function timedTextInfo(url: string): TimedTextInfo | null {
  const u = parse(url);
  if (u?.pathname !== '/api/timedtext') return null;
  const q = u.searchParams;
  return {
    videoId: q.get('v'),
    lang: q.get('lang'),
    kind: q.get('kind') === 'asr' ? 'asr' : 'manual',
    tlang: q.get('tlang'),
  };
}

export const captionVideoId = (url: string): string | null => timedTextInfo(url)?.videoId ?? null;

/** A caption response belongs to the video on screen (a late one after SPA navigation doesn't). */
export const acceptCaption = (url: string, currentVideoId: string): boolean =>
  captionVideoId(url) === currentVideoId;

const base = (code: string) => code.toLowerCase().split('-')[0] ?? '';

/**
 * Manual over auto, the spoken language over others (a manual track in another language is
 * usually a translation). The spoken language defaults to the one auto track's language: YouTube
 * makes auto tracks from the audio. Translated tracks never appear here (they're requested with
 * `tlang`, see `timedTextInfo`).
 */
export function pickTrack(tracks: CaptionTrack[], spokenLang?: string): CaptionTrack | null {
  const auto = tracks.filter((t) => t.kind === 'asr');
  const spoken = spokenLang ?? (auto.length === 1 ? auto[0]?.languageCode : undefined);
  const inSpoken = spoken ? tracks.filter((t) => base(t.languageCode) === base(spoken)) : [];
  const order = (list: CaptionTrack[]) => list.find((t) => t.kind === 'manual') ?? list[0] ?? null;
  return order(inSpoken) ?? order(tracks);
}

/**
 * The video's spoken language: the language part of the default audio track's id (`hi.4` → `hi`).
 * With auto-dubbing, YouTube's default caption track can point at a dub's language; the default
 * audio track is the original (X1, #4 and #5).
 */
export function spokenLang(audioTracks: readonly { audioTrackId?: string }[], defaultIndex: number | undefined): string | undefined {
  const id = audioTracks[defaultIndex ?? 0]?.audioTrackId;
  return id ? id.split('.')[0] : undefined;
}

/** Share of letters (incl. vowel signs) written in Devanagari, 0–1; 0 when there are no letters. */
export function devanagariShare(text: string): number {
  const letters = text.match(/[\p{L}\p{M}]/gu)?.length ?? 0;
  if (!letters) return 0;
  return (text.match(/\p{Script=Devanagari}/gu)?.length ?? 0) / letters;
}
