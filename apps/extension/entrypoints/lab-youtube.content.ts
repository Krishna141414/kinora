// X1/X3 lab content script (isolated world) on YouTube. Starts the MAIN-world hook at
// document_start and answers `cs:*` messages from the lab panel. Acts on /watch pages only.
import { type Captured, chapterCount, type Hook, readPlayerCaptions, readTranscriptPanel, videoIdOnScreen } from '../lab/youtube';
import { serve } from '../lab/rpc';
import { parsePanelRows } from '@kinora/core';
import { acceptCaption } from '../lib/captions/tracks';
import { dotLefts } from '../lib/overlay/dots';
import { dHash64, hamming, meanAbsDiff, toGray64x36 } from '@lab-web/vision/dhash';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_start',
  async main(ctx) {
    // X3: long tasks on the page while the lab runs (ours and YouTube's: attribution can't split them).
    const longTasks: number[] = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => longTasks.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: false });
    let dots: { ui: Awaited<ReturnType<typeof createShadowRootUi>>; els: HTMLElement[]; lefts: number[] } | null = null;
    let ourMs = 0; // main-thread time spent in our dot code
    ctx.addEventListener(window, 'wxt:locationchange', () => {
      dots?.ui.remove(); // a new video: the old moments' dots go
      dots = null;
    });
    const video = () => document.querySelector<HTMLVideoElement>('video.html5-main-video, video');
    const adGone = async (maxMs = 180_000) => {
      const t0 = performance.now();
      while (document.querySelector('#movie_player.ad-showing') && performance.now() - t0 < maxMs) {
        (document.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button-modern') as HTMLElement | null)?.click();
        await new Promise((r) => setTimeout(r, 500));
      }
      return Math.round(performance.now() - t0);
    };
    // Plays until the lecture itself is running. YouTube swaps the media while it loads and around
    // ads, so play()'s promise can reject or never settle: the player's state is the answer.
    const play = async (maxMs = 180_000) => {
      const t0 = performance.now();
      let lastError = '';
      for (;;) {
        await adGone();
        const v = video();
        if (v && !v.paused && v.readyState >= 3 && !document.querySelector('#movie_player.ad-showing')) return;
        if (performance.now() - t0 > maxMs)
          throw new Error(`video did not start: paused ${v?.paused}, readyState ${v?.readyState}, at ${v?.currentTime}; ${lastError}`);
        if (v?.paused) v.play().catch((e: unknown) => (lastError = String(e)));
        await new Promise((r) => setTimeout(r, 250));
      }
    };
    let stampTimer: ReturnType<typeof setInterval> | undefined;
    let frameTimer: ReturnType<typeof setInterval> | undefined;
    const frameStats = { ticks: 0, black: 0, tainted: 0, unchanged: 0, sent: 0, busySkips: 0, ms: 0, width: 0, height: 0 };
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
      'cs:cues': async () => {
        const r = await readTranscriptPanel();
        if (!r.ok || !('privateText' in r)) throw new Error(r.error ?? 'no transcript');
        const parsed = parsePanelRows(JSON.parse(r.privateText) as { time: string; text: string }[]);
        if (!parsed.ok) throw new Error(parsed.error.code);
        return { videoId: r.videoId, durationSec: video()?.duration ?? null, cues: parsed.value };
      },
      'cs:dots': async (m) => {
        const t0 = performance.now();
        dots?.ui.remove();
        const lefts = dotLefts(m.starts as number[], video()?.duration ?? NaN);
        const els: HTMLElement[] = [];
        const ui = await createShadowRootUi(ctx, {
          name: 'kinora-lab-dots',
          position: 'inline',
          anchor: '.ytp-progress-bar',
          append: 'last',
          onMount(container, _shadow, host) {
            host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:60';
            for (const f of lefts) {
              const d = document.createElement('i');
              // shortcut: lab colours by name; the real overlay uses Lumen tokens (Phase 8)
              d.style.cssText = `position:absolute;left:${f * 100}%;top:50%;width:8px;height:8px;border-radius:50%;background:gold;outline:1px solid black;transform:translate(-50%,-50%)`;
              container.append(d);
              els.push(d);
            }
          },
        });
        ui.mount();
        dots = { ui, els, lefts };
        ourMs += performance.now() - t0;
        return { placed: els.length, ms: Math.round(performance.now() - t0) };
      },
      'cs:geom': async () => {
        const bar = document.querySelector('.ytp-progress-bar')?.getBoundingClientRect();
        const errs = dots && bar ? dots.els.map((d, i) => {
          const r = d.getBoundingClientRect();
          return Math.abs(r.left + r.width / 2 - (bar.left + dots!.lefts[i]! * bar.width));
        }) : [];
        return {
          videoId: videoIdOnScreen(),
          mounted: !!dots?.els[0]?.isConnected,
          dots: dots?.els.length ?? 0,
          visible: !!dots?.els[0] && dots.els[0].getBoundingClientRect().width > 0,
          maxErrPx: errs.length ? +Math.max(...errs).toFixed(1) : null,
          barWidth: bar ? Math.round(bar.width) : null,
          barHeight: bar ? Math.round(bar.height) : null,
          theater: !!document.querySelector('ytd-watch-flexy[theater]'),
          fullscreen: !!document.fullscreenElement,
          ad: !!document.querySelector('#movie_player.ad-showing'),
        };
      },
      // Ads replace the progress bar and ignore seeks (X3 first run): wait them out, up to 3 min.
      'cs:ad-wait': async () => ({ adWaitMs: await adGone() }),
      'cs:seek': async (m) => {
        const adWaitMs = await adGone();
        await hook.cmd('seek', { sec: m.sec });
        await new Promise((r) => setTimeout(r, 800));
        const v = video();
        return { asked: m.sec, currentTime: v?.currentTime ?? null, paused: v?.paused ?? null, adWaitMs };
      },
      'cs:state': async () => {
        const v = video();
        return { t: v?.currentTime ?? 0, paused: v?.paused ?? null, readyState: v?.readyState ?? 0, ad: !!document.querySelector('#movie_player.ad-showing'), error: document.querySelector('.ytp-error')?.textContent?.trim() || null };
      },
      'cs:perf': async () => {
        const q = video()?.getVideoPlaybackQuality();
        return { longTasks: longTasks.length, longTaskMaxMs: Math.max(0, ...longTasks), ourMs: Math.round(ourMs), droppedFrames: q?.droppedVideoFrames ?? null, totalFrames: q?.totalVideoFrames ?? null };
      },
      // Page-load spot check: how long this page took to open, in ms from the click.
      'cs:load': async () => {
        const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        const paint = performance.getEntriesByName('first-contentful-paint')[0];
        return { firstPaint: paint ? Math.round(paint.startTime) : null, domReady: n ? Math.round(n.domContentLoadedEventEnd) : null, loaded: n?.loadEventEnd ? Math.round(n.loadEventEnd) : null, longTasks: longTasks.length, longTaskMaxMs: Math.round(Math.max(0, ...longTasks)) };
      },
      // X4/X5: player state for the offscreen document every 250 ms (maps heard audio/frames to video time).
      'cs:stamps': async (m) => {
        clearInterval(stampTimer);
        if (m.on)
          stampTimer = setInterval(() => {
            const v = video();
            if (!v) return;
            void browser.runtime.sendMessage({
              type: 'off:stamp', t: performance.timeOrigin + performance.now(), videoTime: v.currentTime,
              rate: v.playbackRate, paused: v.paused, isAd: !!document.querySelector('#movie_player.ad-showing'),
            }).catch(() => {});
          }, 250);
        return { on: !!m.on };
      },
      'cs:seekBy': async (m) => {
        const from = video()?.currentTime ?? 0;
        await hook.cmd('seek', { sec: Math.max(0, from + Number(m.by)) });
        return { from, to: video()?.currentTime ?? null };
      },
      'cs:rate': async (m) => hook.cmd('rate', { rate: m.rate }),
      'cs:quality': async (m) => hook.cmd('quality', { level: m.level }),
      'cs:pause': async (m) => {
        const v = video();
        if (m.pause) v?.pause();
        else await play();
        return { paused: video()?.paused ?? null };
      },
      // X5 source a: the page <video> on a canvas every `everySec`; a tiny dHash decides what changed,
      // only changed frames go on (JPEG) to the offscreen document. Never queues: one frame in flight.
      'cs:frames': async (m) => {
        clearInterval(frameTimer);
        if (!m.on) return frameStats;
        Object.assign(frameStats, { ticks: 0, black: 0, tainted: 0, unchanged: 0, sent: 0, busySkips: 0, ms: 0, width: 0, height: 0 });
        const small = new OffscreenCanvas(64, 36);
        const sctx = small.getContext('2d', { willReadFrequently: true })!;
        let last: { hash: bigint; gray: Uint8Array } | null = null;
        let inFlight = false;
        frameTimer = setInterval(() => {
          const v = video();
          if (!v || v.paused || document.querySelector('#movie_player.ad-showing')) return;
          const t0 = performance.now();
          frameStats.ticks++;
          try {
            sctx.drawImage(v, 0, 0, 64, 36);
            const gray = toGray64x36(sctx.getImageData(0, 0, 64, 36));
            if (gray.reduce((a, b) => a + b, 0) / gray.length < 8) return void frameStats.black++;
            const hash = dHash64(gray);
            if (last && hamming(last.hash, hash) <= 8 && meanAbsDiff(last.gray, gray) <= 12) return void frameStats.unchanged++;
            if (inFlight) return void frameStats.busySkips++;
            last = { hash, gray };
            // scaleHeight (quality runs): resize to that height first, so one clip stands in for 360p…1080p.
            // shortcut: resizes only, no YouTube low-bitrate blur; real YouTube qualities stay the manual session's.
            const h = m.scaleHeight ? Number(m.scaleHeight) : v.videoHeight;
            const w = Math.round((v.videoWidth * h) / v.videoHeight);
            const full = Object.assign(document.createElement('canvas'), { width: w, height: h });
            full.getContext('2d')!.drawImage(v, 0, 0, w, h);
            Object.assign(frameStats, { width: w, height: h });
            const dataUrl = full.toDataURL('image/jpeg', 0.85);
            inFlight = true;
            frameStats.sent++;
            void browser.runtime.sendMessage({ type: 'off:frame', dataUrl, t: v.currentTime }).finally(() => (inFlight = false));
          } catch (e) {
            if (e instanceof DOMException && e.name === 'SecurityError') frameStats.tainted++;
            else throw e;
          } finally {
            frameStats.ms += performance.now() - t0;
          }
        }, Number(m.everySec ?? 2) * 1000);
        return { on: true };
      },
      'cs:dropped': async () => ({ dropped: dropped.length, urls: dropped.map((u) => new URL(u, location.href).searchParams.get('v')) }),
    });
  },
});
