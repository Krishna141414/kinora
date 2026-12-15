// Spike G: how much IndexedDB a processed lecture takes, and how fast it reopens.
// mode 'write': fills a lab-only Dexie DB shaped like DATABASE.md §2 and measures each table.
// mode 'reopen' (run after a page reload, same profile): opens it, restores Orama, runs one query.
// mode 'delete': removes the lab DB.
// Text and vectors are synthetic at given counts (params), or real when params carry `segments`
// (timed transcript) and `frames` ({ t, emb } CLIP vectors); thumbnails and keyframes come from the clip.
// eslint-disable-next-line no-restricted-imports -- lab-only DB; lib/db repositories don't exist until Phase 4
import Dexie, { type Table } from 'dexie';
import { create, insertMultiple, search } from '@orama/orama';
import { persist, restore } from '@orama/plugin-data-persistence';
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { pickDecodableTracks } from '../audio/stream';
import { toPhoneticKey } from '../search/phonetic';
import { buildWindows } from '../search/windows';
import type { SpikeContext } from './index';

const DB_NAME = 'kinora-lab-storage';
const EMBED_DIM = 384;
const CLIP_DIM = 512;
type Row = Record<string, unknown> & { id: string };

function openDb() {
  const db = new Dexie(DB_NAME) as Dexie & Record<string, Table<Row, string>>;
  db.version(1).stores({
    segments: '&id, lectureId, [lectureId+start], source, tag',
    windows: '&id, lectureId, [lectureId+start], topicSegmentId',
    windowsInt8: '&id, lectureId',
    frames: '&id, lectureId, [lectureId+t], kind, slideGroupId, isSlideKeyframe',
    indexes: '&lectureId',
  });
  return db;
}

const WORDS =
  'the recursion function call stack base case array index loop pointer value memory return ' +
  'query table group order select join where count sum average key node tree graph edge sort ' +
  'yeh wala part samjho abhi dekhte hain matlab ki agar toh phir isko usko kaise kyun bahut accha';
const vocab = WORDS.split(' ');
let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const sentence = (n: number) =>
  Array.from({ length: n }, () => vocab[(rand() * vocab.length) | 0]).join(' ');
const unitVec = (d: number) => {
  const v = new Float32Array(d);
  let s = 0;
  for (let i = 0; i < d; i++) s += (v[i] = rand() * 2 - 1) ** 2;
  const k = 1 / Math.sqrt(s);
  return v.map((x) => x * k);
};
const toInt8 = (v: Float32Array) =>
  Int8Array.from(v, (x) => Math.max(-127, Math.min(127, Math.round(x * 127))));

async function usage() {
  const e = (await navigator.storage.estimate()) as StorageEstimate & {
    usageDetails?: { indexedDB?: number };
  };
  return e.usageDetails?.indexedDB ?? e.usage ?? 0;
}

async function grabImages(
  file: File,
  times: number[],
  width: number,
  type: string,
  quality: number,
) {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const out: Blob[] = [];
  try {
    const { video } = await pickDecodableTracks(input);
    if (!video) throw new Error('No decodable video track');
    for await (const wc of new CanvasSink(video, { width }).canvasesAtTimestamps(times)) {
      if (!wc) continue;
      const c = wc.canvas as HTMLCanvasElement;
      out.push(await new Promise<Blob>((r) => c.toBlob((b) => r(b!), type, quality)));
    }
  } finally {
    input.dispose();
  }
  return out;
}

async function write({ file, params }: SpikeContext) {
  if (!file) throw new Error('storage write needs a clip for real thumbnails');
  const minutes = Number(params.minutes ?? 60);
  const segPerMin = Number(params.segPerMin ?? 12);
  const screenSegs = Number(params.screenSegs ?? 300);
  const framesKept = Number(params.framesKept ?? 900);
  const keyframes = Number(params.keyframes ?? 60);
  const times = params.times as number[];
  const realSegs = params.segments as { start: number; end: number; text: string }[] | undefined;
  const realFrames = params.frames as { t: number; emb: number[] }[] | undefined;
  const clipDim = realFrames?.[0]?.emb.length ?? CLIP_DIM;
  const lectureId = 'lab-lecture';
  await Dexie.delete(DB_NAME);
  const db = openDb();
  await db.open();
  const parts: Record<string, { rows: number; rawKB: number; idbKB: number; writeMs: number }> = {};
  const put = async (name: string, table: string, rows: Row[], rawBytes: number) => {
    const before = await usage();
    const t0 = performance.now();
    await db.table(table).bulkPut(rows);
    const writeMs = performance.now() - t0;
    parts[name] = {
      rows: rows.length,
      rawKB: rawBytes / 1024,
      idbKB: ((await usage()) - before) / 1024,
      writeMs,
    };
  };

  // segments: speech every ~5 s plus screen (OCR) segments
  const nSpeech = realSegs?.length ?? minutes * segPerMin;
  const segments: Row[] = [];
  for (let i = 0; i < nSpeech + screenSegs; i++) {
    const speech = i < nSpeech;
    const real = speech ? realSegs?.[i] : undefined;
    const text = real?.text ?? sentence(speech ? 14 : 30);
    const start = real?.start ?? (speech ? i * (60 / segPerMin) : rand() * minutes * 60);
    segments.push({
      id: `s${i}`,
      lectureId,
      source: speech ? 'speech' : 'screen',
      tag: speech ? 'said' : rand() < 0.5 ? 'code' : 'slide',
      start,
      end: real?.end ?? start + 5,
      text,
      textPhonetic: text.split(' ').map(toPhoneticKey).join(' '),
      lang: 'mixed',
    });
  }
  await put(
    'segments',
    'segments',
    segments,
    segments.reduce((s, r) => s + JSON.stringify(r).length, 0),
  );

  // windows: 25 s, stride 12.5 s, 384-dim embeddings, Float32 and Int8 variants
  // Real windows come from the real segments; their embeddings stay random (size is the same).
  const realWins = realSegs && buildWindows(realSegs);
  const nWin = realWins?.length ?? Math.ceil((minutes * 60) / 12.5);
  const windows: Row[] = [];
  const windowsInt8: Row[] = [];
  for (let i = 0; i < nWin; i++) {
    const text = realWins?.[i]!.text ?? sentence(70);
    const embedding = unitVec(EMBED_DIM);
    const base = {
      id: `w${i}`,
      lectureId,
      start: i * 12.5,
      end: i * 12.5 + 25,
      text,
      topicSegmentId: `t${(i / 20) | 0}`,
    };
    windows.push({
      ...base,
      textPhonetic: text.split(' ').map(toPhoneticKey).join(' '),
      embedding,
    });
    windowsInt8.push({ id: `w${i}`, lectureId, embedding: toInt8(embedding) });
  }
  await put(
    'windows (text + f32 emb)',
    'windows',
    windows,
    windows.reduce((s, r) => s + (r.text as string).length * 2 + EMBED_DIM * 4, 0),
  );
  await put('int8 embeddings only', 'windowsInt8', windowsInt8, nWin * EMBED_DIM);

  // frames: real thumbnails cycled from the clip, OCR text, CLIP vectors, full JPEG on slide keyframes
  const t0 = performance.now();
  const thumbs = await grabImages(file, times, 320, 'image/webp', 0.75);
  if (!thumbs.length) throw new Error('No frames decoded for thumbnails');
  const thumbs160 = await grabImages(file, times, 160, 'image/webp', 0.75);
  const fulls = await grabImages(file, times, 1280, 'image/jpeg', 0.82);
  const grabMs = performance.now() - t0;
  const avg = (b: Blob[]) => b.reduce((s, x) => s + x.size, 0) / b.length;
  const frameRows: Row[] = [];
  let frameRaw = 0;
  const nFrames = realFrames?.length ?? framesKept;
  for (let i = 0; i < nFrames; i++) {
    const key = i < keyframes;
    const thumb = thumbs[i % thumbs.length]!;
    const full = key ? fulls[i % fulls.length] : undefined;
    const ocrText = !realFrames && rand() < 0.6 ? sentence(40) : ''; // real: OCR auto-skipped (camera)
    frameRows.push({
      id: `f${i}`,
      lectureId,
      t: realFrames?.[i]!.t ?? (i * minutes * 60) / framesKept,
      kind: key ? 'slide' : 'picture',
      hash: '0123456789abcdef',
      sharpness: rand(),
      ocrText,
      ocrLines: ocrText ? [{ text: ocrText, x: 0, y: 0, w: 100, h: 20, conf: 90 }] : [],
      clipEmbedding: realFrames ? Float32Array.from(realFrames[i]!.emb) : unitVec(clipDim),
      thumb,
      ...(full && { full }),
      slideGroupId: key ? `g${i}` : undefined,
      isSlideKeyframe: key ? 1 : 0,
    });
    frameRaw += thumb.size + (full?.size ?? 0) + clipDim * 4 + ocrText.length * 2;
  }
  await put('frames (thumb + clip + ocr + keyframe jpeg)', 'frames', frameRows, frameRaw);

  // Orama index over windows + screen segments, persisted as one snapshot row
  const t1 = performance.now();
  const orama = create({
    schema: {
      text: 'string',
      textPhonetic: 'string',
      start: 'number',
      embedding: `vector[${EMBED_DIM}]`,
    },
  });
  await insertMultiple(
    orama,
    windows.map((w) => ({
      id: w.id,
      text: w.text as string,
      textPhonetic: w.textPhonetic as string,
      start: w.start as number,
      embedding: Array.from(w.embedding as Float32Array),
    })),
  );
  const buildMs = performance.now() - t1;
  // Try every snapshot format; keep the smallest that persists AND restores.
  type Fmt = 'binary' | 'json' | 'dpack';
  const formats: Record<
    string,
    { persistMs?: number; restoreMs?: number; kB?: number; error?: string }
  > = {};
  let best: { format: Fmt; snapshot: unknown; bytes: number } | null = null;
  for (const format of ['binary', 'dpack', 'json'] as Fmt[]) {
    try {
      const t2 = performance.now();
      const snapshot = await persist(orama, format);
      const persistMs = performance.now() - t2;
      const bytes =
        typeof snapshot === 'string' ? snapshot.length * 2 : (snapshot as ArrayBuffer).byteLength;
      const t3 = performance.now();
      await restore(format, snapshot as string);
      formats[format] = { persistMs, restoreMs: performance.now() - t3, kB: bytes / 1024 };
      if (!best || bytes < best.bytes) best = { format, snapshot, bytes };
    } catch (e) {
      formats[format] = { error: String(e).slice(0, 200) };
    }
  }
  if (!best) throw new Error('No Orama snapshot format worked: ' + JSON.stringify(formats));
  await put(
    'orama snapshot',
    'indexes',
    [
      {
        id: lectureId,
        lectureId,
        snapshot: best.snapshot,
        format: best.format,
        builtAt: Date.now(),
      },
    ],
    best.bytes,
  );
  db.close();

  const totalIdbKB = Object.values(parts).reduce((s, p) => s + p.idbKB, 0);
  return {
    mode: 'write',
    minutes,
    counts: { segments: segments.length, windows: nWin, frames: nFrames, keyframes, clipDim },
    images: {
      grabMs,
      avgThumb320KB: avg(thumbs) / 1024,
      avgThumb160KB: avg(thumbs160) / 1024,
      avgFullJpegKB: avg(fulls) / 1024,
    },
    orama: { buildMs, stored: best.format, formats },
    parts,
    totalIdbKB,
    perHourMB: totalIdbKB / 1024 / (minutes / 60),
  };
}

async function reopen({ params }: SpikeContext) {
  const t0 = performance.now();
  const db = openDb();
  await db.open();
  const row = await db.table('indexes').get('lab-lecture');
  if (!row) throw new Error('No lab DB: run mode write first');
  const openMs = performance.now() - t0;
  const orama = await restore(row.format as 'binary', row.snapshot as string);
  const restoreMs = performance.now() - t0 - openMs;
  const term = String(params.term ?? 'recursion base case');
  const res = await search(orama, { term, limit: 10 });
  const firstResultMs = performance.now() - t0;
  const seg = await db
    .table('segments')
    .where('[lectureId+start]')
    .between(['lab-lecture', 600], ['lab-lecture', 660])
    .toArray();
  const frame = await db.table('frames').get('f0');
  db.close();
  return {
    mode: 'reopen',
    openMs,
    restoreMs,
    firstResultMs,
    hits: res.count,
    segmentsIn600to660: seg.length,
    thumbIsBlob: frame?.thumb instanceof Blob,
    clipIsFloat32: frame?.clipEmbedding instanceof Float32Array,
    usageKB: (await usage()) / 1024,
  };
}

export async function storage(ctx: SpikeContext) {
  const mode = String(ctx.params.mode ?? 'write');
  if (mode === 'write') return write(ctx);
  if (mode === 'reopen') return reopen(ctx);
  if (mode === 'delete') {
    await Dexie.delete(DB_NAME);
    return { mode, usageKB: (await usage()) / 1024 };
  }
  throw new Error(`Unknown storage mode ${mode}`);
}
