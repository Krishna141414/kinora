// Spike B step 6: the no-WebCodecs fallbacks. decodeAudioData decodes the whole file into
// memory (so it is limited to short files), and <video> seek + canvas replaces CanvasSink.
import { labEvent } from '../bridge';
import type { SpikeContext } from './index';

const heapMB = () =>
  ((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ??
    0) /
  2 ** 20;

export async function fallbacks({ file, params }: SpikeContext) {
  if (!file) throw new Error('fallbacks needs a clip');
  const mode = String(params.mode);
  if (mode === 'decodeAudioData') {
    // Whole files only (cutting MP4 bytes can drop the index); compare a short and a long clip.
    const bytes = await file.arrayBuffer();
    const t0 = performance.now();
    const ctx = new OfflineAudioContext(2, 48000, 48000);
    const buf = await ctx.decodeAudioData(bytes);
    const ms = performance.now() - t0;
    return {
      mode,
      decodedSec: buf.duration,
      sampleRate: buf.sampleRate,
      channels: buf.numberOfChannels,
      pcmMB: (buf.length * buf.numberOfChannels * 4) / 2 ** 20,
      ms,
      heapMB: heapMB(),
    };
  }
  // <video> seek + drawImage for N frames spread across the clip.
  const n = Number(params.frames ?? 50);
  const video = Object.assign(document.createElement('video'), {
    src: URL.createObjectURL(file),
    muted: true,
    preload: 'auto',
  });
  await new Promise((r, j) => ((video.onloadedmetadata = r), (video.onerror = j)));
  const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 90 });
  const ctx = canvas.getContext('2d')!;
  const times: number[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    video.currentTime = ((i + 0.5) * video.duration) / n;
    await new Promise((r) => (video.onseeked = r));
    ctx.drawImage(video, 0, 0, 160, 90);
    times.push(performance.now() - t0);
    if (i % 10 === 0) labEvent('seek', { i, ms: times.at(-1) });
  }
  URL.revokeObjectURL(video.src);
  const sorted = [...times].sort((a, b) => a - b);
  return {
    mode,
    frames: n,
    msPerFrame: times.reduce((a, b) => a + b, 0) / n,
    p95: sorted[Math.floor(n * 0.95)],
  };
}
