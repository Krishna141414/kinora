// X1 MAIN-world hook (ARCHITECTURE §11.1): observes the caption responses the YouTube player
// itself loads and answers a few player commands for the content script. It never requests
// captions itself, except the lab-only E1 check (`e1`), which Phase 7 does not carry over.
// Channel: CustomEvents on this script element; details are JSON strings (objects don't
// cross worlds).
import { isTimedTextUrl } from '../lib/captions/tracks';

type Player = HTMLElement & {
  getOption(module: string, key: string): unknown;
  setOption(module: string, key: string, value: unknown): void;
  loadModule(module: string): void;
  unloadModule(module: string): void;
  getPlayerResponse(): PlayerResponse | undefined;
  getVideoData(): { video_id?: string };
  getDuration(): number;
  seekTo(sec: number, allowSeekAhead: boolean): void;
  setPlaybackRate(rate: number): void;
  setPlaybackQualityRange(min: string, max: string): void;
  getPlaybackQuality(): string;
};
type RawTrack = { languageCode: string; kind?: string; vssId: string; name?: { simpleText?: string }; baseUrl?: string };
type PlayerResponse = {
  captions?: {
    playerCaptionsTracklistRenderer?: { captionTracks?: RawTrack[]; audioTracks?: unknown[]; defaultAudioTrackIndex?: number };
  };
};
type TracklistEntry = { languageCode?: string; kind?: string; vss_id?: string } & Record<string, unknown>;

export default defineUnlistedScript(() => {
  const script = document.currentScript;
  if (!script) return;
  const emit = (type: string, detail: unknown) =>
    script.dispatchEvent(new CustomEvent(type, { detail: JSON.stringify(detail) }));
  const caption = (url: string, body: string, meta: { via: 'fetch' | 'xhr'; status: number; rtype?: string }) =>
    emit('kinora:timedtext', { url, body, at: performance.now(), ...meta });

  // Observe fetch: read a clone, so the player still gets an unread body (Review Focus 2).
  const origFetch = window.fetch;
  window.fetch = async function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    const res = await origFetch.call(this, input, init);
    const url = input instanceof Request ? input.url : String(input);
    if (isTimedTextUrl(url)) res.clone().text().then((b) => caption(res.url || url, b, { via: 'fetch', status: res.status }), () => {});
    return res;
  } as typeof fetch;

  // Observe XMLHttpRequest the same way.
  const urls = new WeakMap<XMLHttpRequest, string>();
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...a: Parameters<typeof open>) {
    urls.set(this, String(a[1]));
    return open.apply(this, a);
  } as typeof open;
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const url = urls.get(this);
    if (url && isTimedTextUrl(url))
      this.addEventListener('load', () => {
        const r: unknown = this.response;
        const text =
          this.responseType === '' || this.responseType === 'text'
            ? this.responseText
            : r instanceof ArrayBuffer
              ? new TextDecoder().decode(r)
              : JSON.stringify(r);
        caption(this.responseURL || url, text, { via: 'xhr', status: this.status, rtype: this.responseType });
      });
    return send.call(this, body);
  };

  const player = () => document.getElementById('movie_player') as Player | null;
  const commands: Record<string, (a: Record<string, unknown>) => unknown> = {
    info: () => {
      const p = player();
      if (!p?.getPlayerResponse) return { ready: false };
      const r = p.getPlayerResponse()?.captions?.playerCaptionsTracklistRenderer;
      return {
        ready: true,
        videoId: p.getVideoData?.().video_id ?? null,
        durationSec: p.getDuration?.() ?? null,
        adShowing: p.classList.contains('ad-showing'),
        currentTrack: p.getOption('captions', 'track') ?? {},
        tracks: (r?.captionTracks ?? []).map((t) => ({
          languageCode: t.languageCode,
          kind: t.kind === 'asr' ? 'asr' : 'manual',
          name: t.name?.simpleText ?? '',
          vssId: t.vssId,
        })),
        audioTracks: r?.audioTracks ?? [],
        defaultAudioTrackIndex: r?.defaultAudioTrackIndex ?? null,
      };
    },
    setTrack: async ({ vssId, languageCode, kind }) => {
      const p = player();
      if (!p) throw new Error('no player');
      p.loadModule('captions');
      // The tracklist fills in a moment after the module loads (empty at once on auto-only videos).
      let list: TracklistEntry[] = [];
      for (let i = 0; i < 50 && !list.length; i++) {
        list = (p.getOption('captions', 'tracklist') as TracklistEntry[] | undefined) ?? [];
        if (!list.length) await new Promise((r) => setTimeout(r, 100));
      }
      const t =
        list.find((x) => x.vss_id === vssId) ??
        list.find((x) => x.languageCode === languageCode && (x.kind === 'asr') === (kind === 'asr'));
      // Not in the tracklist (it can be empty, or list only manual tracks while an auto track exists
      // in the player data, X1 #6): set the track from the player data directly.
      p.setOption('captions', 'track', t ?? { languageCode, kind: kind === 'asr' ? 'asr' : '', vss_id: vssId });
      return { set: true, direct: !t, tracklist: list.map((x) => `${x.languageCode}:${x.kind ?? ''}:${x.vss_id ?? ''}`) };
    },
    translate: ({ tlang }) => {
      const p = player();
      const cur = p?.getOption('captions', 'track') as Record<string, unknown> | undefined;
      if (!p || !cur?.languageCode) return { set: false };
      p.setOption('captions', 'track', { ...cur, translationLanguage: { languageCode: tlang } });
      return { set: true };
    },
    restore: ({ prev }) => {
      const p = player();
      if (!p) return { restored: false };
      const was = (prev ?? {}) as Record<string, unknown>;
      if (was.languageCode) p.setOption('captions', 'track', was);
      else {
        p.setOption('captions', 'track', {});
        p.unloadModule('captions');
      }
      return { restored: true };
    },
    /** Lab only (research E1): one plain request to the player's caption URL, without YouTube's token. */
    e1: async () => {
      const r = player()?.getPlayerResponse()?.captions?.playerCaptionsTracklistRenderer;
      const url = r?.captionTracks?.[0]?.baseUrl;
      if (!url) return { tried: false };
      const res = await origFetch(`${url}&fmt=json3`);
      const body = await res.text();
      return { tried: true, status: res.status, bodyLength: body.length };
    },
    /** X3: seek through the player API (keeps YouTube's own UI in step). */
    seek: ({ sec }) => {
      const p = player();
      if (!p?.seekTo) throw new Error('no player');
      p.seekTo(Number(sec), true);
      return { ok: true };
    },
    /** X4: playback speed through the player (YouTube keeps its own menu in step). */
    rate: ({ rate }) => {
      player()?.setPlaybackRate(Number(rate));
      return { ok: true };
    },
    /** X5: pin a quality level (360p…1080p = small/medium/large/hd720/hd1080). */
    quality: ({ level }) => {
      const p = player();
      p?.setPlaybackQualityRange(String(level), String(level));
      return { now: p?.getPlaybackQuality() ?? null };
    },
    /** SPA navigation the way YouTube's own links do it (no page reload). */
    navigate: ({ videoId }) => {
      const app = document.querySelector('ytd-app');
      if (!app) throw new Error('no ytd-app');
      app.dispatchEvent(
        new CustomEvent('yt-navigate', {
          bubbles: true,
          detail: {
            endpoint: {
              commandMetadata: { webCommandMetadata: { url: `/watch?v=${String(videoId)}`, webPageType: 'WEB_PAGE_TYPE_WATCH' } },
              watchEndpoint: { videoId },
            },
          },
        }),
      );
      return { sent: true };
    },
  };

  script.addEventListener('kinora:cmd', (e) => {
    const { id, cmd, args } = JSON.parse(String((e as CustomEvent).detail)) as { id: number; cmd: string; args: Record<string, unknown> };
    Promise.resolve()
      .then(() => {
        const run = commands[cmd];
        if (!run) throw new Error(`unknown command ${cmd}`);
        return run(args ?? {});
      })
      .then(
        (result) => emit('kinora:reply', { id, result }),
        (err: unknown) => emit('kinora:reply', { id, error: String(err) }),
      );
  });
  emit('kinora:ready', {});
});
