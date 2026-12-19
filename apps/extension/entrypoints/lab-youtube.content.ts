// X1/X3 lab content script (isolated world) on YouTube. Starts the MAIN-world hook at
// document_start and answers `cs:*` messages from the lab panel. Acts on /watch pages only.
import { type Captured, chapterCount, type Hook, readPlayerCaptions, readTranscriptPanel, videoIdOnScreen } from '../lab/youtube';
import { serve } from '../lab/rpc';
import { parsePanelRows } from '@kinora/core';
import { acceptCaption } from '../lib/captions/tracks';
import { dotLefts } from '../lib/overlay/dots';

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
      'cs:seek': async (m) => {
        await hook.cmd('seek', { sec: m.sec });
        await new Promise((r) => setTimeout(r, 800));
        const v = video();
        return { asked: m.sec, currentTime: v?.currentTime ?? null, paused: v?.paused ?? null };
      },
      'cs:perf': async () => {
        const q = video()?.getVideoPlaybackQuality();
        return { longTasks: longTasks.length, longTaskMaxMs: Math.max(0, ...longTasks), ourMs: Math.round(ourMs), droppedFrames: q?.droppedVideoFrames ?? null, totalFrames: q?.totalVideoFrames ?? null };
      },
      'cs:dropped': async () => ({ dropped: dropped.length, urls: dropped.map((u) => new URL(u, location.href).searchParams.get('v')) }),
    });
  },
});
