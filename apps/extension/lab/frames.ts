// X5 in the offscreen document: OCR (Tesseract, all files from the package) and SigLIP image
// embeddings for frames that changed, from the page <video> (canvas, sent as JPEG) or the
// tab-capture video track.
import './ort-env';
import { AutoProcessor, AutoTokenizer, RawImage, SiglipTextModel, SiglipVisionModel, type Tensor } from '@huggingface/transformers';
import { createWorker, type Worker as Tess } from 'tesseract.js';
import { dHash64, hamming, meanAbsDiff, toGray64x36 } from '@lab-web/vision/dhash';

const vendor = (p: string) => new URL(`/vendor/tesseract/${p}`, self.location.origin).href;
const SIGLIP = { id: 'Xenova/siglip-base-patch16-224', revision: '4649052661e53c7000355844105f8a1792088239' };
// Phase 1 thresholds (spike-results.md): changed frame = hamming > 8 or MAD > 12.
const HAMMING = 8;
const MAD = 12;

type Kept = { t: number; ocrMs: number; lines: number; readable: number; chars: number; siglipMs?: number; emb?: number[] };
const st = {
  ocr: null as Tess | null,
  siglip: null as { vision: SiglipVisionModel; text: SiglipTextModel; processor: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>; tok: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>> } | null,
  last: null as { hash: bigint; gray: Uint8Array } | null,
  seen: 0, black: 0, kept: [] as Kept[], busy: 0, skippedBusy: 0, initMs: {} as Record<string, number>,
};

export async function initFrames(o: { siglip: 'webgpu' | 'wasm' | 'off' }) {
  Object.assign(st, { last: null, seen: 0, black: 0, kept: [], busy: 0, skippedBusy: 0 });
  let t = performance.now();
  st.ocr ??= await createWorker('eng', 1, {
    workerPath: vendor('worker.min.js'),
    corePath: vendor('core'),
    langPath: vendor('lang'),
    workerBlobURL: false, // extension CSP blocks blob: scripts
    cacheMethod: 'none',
  });
  st.initMs.ocr = performance.now() - t;
  if (o.siglip !== 'off' && !st.siglip) {
    t = performance.now();
    const opts = { revision: SIGLIP.revision, device: o.siglip, dtype: (o.siglip === 'webgpu' ? 'fp16' : 'q8') as never };
    st.siglip = {
      vision: await SiglipVisionModel.from_pretrained(SIGLIP.id, opts),
      text: await SiglipTextModel.from_pretrained(SIGLIP.id, opts),
      processor: await AutoProcessor.from_pretrained(SIGLIP.id, { revision: SIGLIP.revision }),
      tok: await AutoTokenizer.from_pretrained(SIGLIP.id, { revision: SIGLIP.revision }),
    };
    st.initMs.siglip = performance.now() - t;
  }
  return st.initMs;
}

const unit = (t: Tensor) => {
  const v = Array.from(t.data as Float32Array);
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
};

/** One frame (video time `t`): skip if unchanged or still busy with the last one, else OCR (+ SigLIP). */
export async function onFrame(canvas: OffscreenCanvas, t: number) {
  st.seen++;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const gray = toGray64x36(img);
  if (gray.reduce((a, b) => a + b, 0) / gray.length < 8) return void st.black++;
  const hash = dHash64(gray);
  if (st.last && hamming(st.last.hash, hash) <= HAMMING && meanAbsDiff(st.last.gray, gray) <= MAD) return;
  if (st.busy) return void st.skippedBusy++; // never queue: a slow frame is dropped, playback first
  st.last = { hash, gray };
  st.busy++;
  try {
    let t0 = performance.now();
    // Phase 1's pick: grayscale, inverted when the frame is dark (dark code editors), native size.
    const prep = new OffscreenCanvas(canvas.width, canvas.height);
    const pctx = prep.getContext('2d', { willReadFrequently: true })!;
    const px = pctx.createImageData(canvas.width, canvas.height);
    const dark = gray.reduce((a, b) => a + b, 0) / gray.length < 128;
    for (let i = 0; i < img.data.length; i += 4) {
      const y = img.data[i]! * 0.299 + img.data[i + 1]! * 0.587 + img.data[i + 2]! * 0.114;
      px.data[i] = px.data[i + 1] = px.data[i + 2] = dark ? 255 - y : y;
      px.data[i + 3] = 255;
    }
    pctx.putImageData(px, 0, 0);
    const { data } = await st.ocr!.recognize(prep as unknown as HTMLCanvasElement, {}, { text: true, blocks: true });
    const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
    const k: Kept = { t, ocrMs: performance.now() - t0, lines: lines.length, readable: lines.filter((l) => l.confidence >= 70).length, chars: data.text.length };
    if (st.siglip) {
      t0 = performance.now();
      const out = await st.siglip.vision(await st.siglip.processor([RawImage.fromCanvas(canvas as never)]));
      k.emb = unit(out.pooler_output as Tensor);
      k.siglipMs = performance.now() - t0;
    }
    st.kept.push(k);
  } finally {
    st.busy--;
  }
}

/** Best frame per picture query (SigLIP), and the summary numbers. */
export async function framesReport(queries: string[]) {
  let pictures: { query: string; bestT: number | null; score: number | null }[] = [];
  if (st.siglip && queries.length && st.kept.some((k) => k.emb)) {
    const tok = st.siglip.tok(queries, { padding: 'max_length', truncation: true });
    const te = (await st.siglip.text(tok)).pooler_output as Tensor;
    const d = te.dims[1] as number;
    const all = te.data as Float32Array;
    pictures = queries.map((query, i) => {
      const q = unit({ data: all.slice(i * d, (i + 1) * d) } as unknown as Tensor);
      let best: { t: number; s: number } | null = null;
      for (const k of st.kept) if (k.emb) {
        const s = k.emb.reduce((a, x, j) => a + x * q[j]!, 0);
        if (!best || s > best.s) best = { t: k.t, s };
      }
      return { query, bestT: best?.t ?? null, score: best ? +best.s.toFixed(4) : null };
    });
  }
  const ocrLines = st.kept.reduce((a, k) => a + k.lines, 0);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  return {
    initMs: st.initMs, framesSeen: st.seen, black: st.black, kept: st.kept.length, skippedBusy: st.skippedBusy,
    // Same measure as Phase 1 (mean per-frame share of lines with confidence ≥ 70; a frame without lines = 0).
    ocrReadablePct: st.kept.length ? Math.round((100 * st.kept.reduce((a, k) => a + (k.lines ? k.readable / k.lines : 0), 0)) / st.kept.length) : null,
    ocrLines,
    ocrMsPerFrame: avg(st.kept.map((k) => k.ocrMs)), siglipMsPerFrame: avg(st.kept.flatMap((k) => (k.siglipMs ? [k.siglipMs] : []))),
    pictures,
  };
}

/** Frames from the tab-capture video track, one every `everySec` (X5 source b). */
export async function captureFrames(track: MediaStreamVideoTrack, everySec: number, videoTimeAt: () => number | null, signal: AbortSignal) {
  const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
  let lastAt = 0;
  while (!signal.aborted) {
    const { value: frame, done } = await reader.read();
    if (done || !frame) break;
    const at = performance.now();
    if (at - lastAt >= everySec * 1000 && !st.busy) {
      lastAt = at;
      const c = new OffscreenCanvas(frame.displayWidth, frame.displayHeight);
      c.getContext('2d')!.drawImage(frame, 0, 0);
      frame.close();
      const t = videoTimeAt();
      if (t !== null) void onFrame(c, t);
    } else frame.close();
  }
  reader.releaseLock();
}

/** A JPEG data URL from the content script's canvas (X5 source a). */
export async function onJpeg(dataUrl: string, t: number) {
  // Not fetch(dataUrl): extension CSP connect-src doesn't allow data:.
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  c.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  await onFrame(c, t);
}
