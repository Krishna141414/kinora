// Spike C steps 4–5: OCR full-resolution frames at given times (Tesseract runs in its own
// web worker), with timing, line confidences and the code/slide/picture tag.
// Lab only: Tesseract's default CDN hosts for worker, core and language data (recorded).
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { createWorker } from 'tesseract.js';
import { pickDecodableTracks } from '../audio/stream';
import { labEvent } from '../bridge';
import { tagFrame } from '../vision/tag';
import type { SpikeContext } from './index';

type Line = {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
};

export async function ocr({ file, params }: SpikeContext) {
  if (!file) throw new Error('ocr needs a clip');
  const times = params.times as number[];
  const langs = String(params.langs ?? 'eng');
  const t0 = performance.now();
  const worker = await createWorker(langs.split('+'), 1);
  const initMs = performance.now() - t0;
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    const { video } = await pickDecodableTracks(input);
    if (!video) throw new Error('No decodable video track');
    const out = [];
    for await (const wc of new CanvasSink(video).canvasesAtTimestamps(times)) {
      if (!wc) continue;
      const t1 = performance.now();
      const { data } = await worker.recognize(
        wc.canvas as HTMLCanvasElement,
        {},
        { text: true, blocks: true },
      );
      const ms = performance.now() - t1;
      const lines: Line[] = (data.blocks ?? []).flatMap((b) =>
        b.paragraphs.flatMap((p) => p.lines),
      );
      out.push({
        t: wc.timestamp,
        ms,
        tag: tagFrame(data.text),
        text: data.text,
        readableShare: lines.length
          ? lines.filter((l) => l.confidence >= 70).length / lines.length
          : 0,
        lines: lines.map((l) => ({
          text: l.text.trim(),
          conf: Math.round(l.confidence),
          bbox: l.bbox,
        })),
      });
      labEvent('ocr', { t: wc.timestamp, ms });
    }
    return {
      langs,
      initMs,
      frames: out,
      meanMs: out.reduce((s, f) => s + f.ms, 0) / (out.length || 1),
    };
  } finally {
    input.dispose();
    await worker.terminate();
  }
}
