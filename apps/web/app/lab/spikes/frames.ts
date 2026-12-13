// Spike C step 3: sample every stepSec, keep a 160 px thumbnail and the 64×36 gray frame + dHash
// of each sample. Threshold choice happens offline (scripts/lab/frames-analyze.mjs).
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { pickDecodableTracks } from '../audio/stream';
import { labEvent } from '../bridge';
import { dHash64, toGray64x36 } from '../vision/dhash';
import type { SpikeContext } from './index';

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));

export async function frames({ file, params }: SpikeContext) {
  if (!file) throw new Error('frames needs a clip');
  const step = Number(params.stepSec ?? 1);
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    const { video } = await pickDecodableTracks(input);
    if (!video) throw new Error('No decodable video track');
    const end = Math.min(Number(params.toSec ?? Infinity), await video.computeDuration());
    const from = Math.max(Number(params.fromSec ?? 0), await video.getFirstTimestamp());
    const times = Array.from(
      { length: Math.floor((end - from) / step) },
      (_, i) => from + i * step,
    );
    const small = Object.assign(document.createElement('canvas'), { width: 64, height: 36 });
    const ctx = small.getContext('2d', { willReadFrequently: true })!;
    const out = [];
    const t0 = performance.now();
    for await (const wc of new CanvasSink(video, { width: 160 }).canvasesAtTimestamps(times)) {
      if (!wc) continue;
      const canvas = wc.canvas as HTMLCanvasElement;
      ctx.drawImage(canvas, 0, 0, 64, 36);
      const gray = toGray64x36(ctx.getImageData(0, 0, 64, 36));
      out.push({
        t: +wc.timestamp.toFixed(3),
        dhash: dHash64(gray).toString(16).padStart(16, '0'),
        gray: b64(gray),
        thumb: canvas.toDataURL('image/jpeg', 0.7),
      });
      if (out.length % 100 === 0) labEvent('frames', { n: out.length, of: times.length });
    }
    const ms = performance.now() - t0;
    return {
      width: video.displayWidth,
      height: video.displayHeight,
      stepSec: step,
      sampled: out.length,
      msPerFrame: ms / out.length,
      frames: out,
    };
  } finally {
    input.dispose();
  }
}
