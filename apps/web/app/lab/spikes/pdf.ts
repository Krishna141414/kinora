// Spike F step 2: Slides PDF from kept frames (images only; text PDFs go through Chrome print,
// because pdf-lib can't keep a correct Devanagari text layer).
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { PDFDocument } from 'pdf-lib';
import { pickDecodableTracks } from '../audio/stream';
import type { SpikeContext } from './index';

export async function pdf({ file, params }: SpikeContext) {
  if (!file) throw new Error('pdf needs a clip');
  const times = params.times as number[];
  const width = Number(params.width ?? 1280);
  const quality = Number(params.quality ?? 0.82);
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const t0 = performance.now();
  const doc = await PDFDocument.create();
  let jpegBytes = 0;
  try {
    const { video } = await pickDecodableTracks(input);
    if (!video) throw new Error('No decodable video track');
    for await (const wc of new CanvasSink(video, { width }).canvasesAtTimestamps(times)) {
      if (!wc) continue;
      const c = wc.canvas as HTMLCanvasElement;
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', quality));
      const img = await doc.embedJpg(await blob.arrayBuffer());
      jpegBytes += blob.size;
      doc.addPage([img.width, img.height]).drawImage(img, { x: 0, y: 0 });
    }
  } finally {
    input.dispose();
  }
  const bytes = await doc.save();
  const ms = performance.now() - t0;
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return {
    pages: doc.getPageCount(),
    width,
    quality,
    ms,
    pdfKB: bytes.length / 1024,
    jpegKB: jpegBytes / 1024,
    pdfBase64: btoa(bin),
  };
}
