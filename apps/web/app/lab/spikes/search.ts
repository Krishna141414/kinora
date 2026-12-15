// Spike D: keyword vs vector vs hybrid vs hybrid+phonetic over real Apex transcripts, per lecture.
// Params: one embedding model config + lectures (timed segments) + labelled queries. Returns
// per-query ranks for every mode, Hit@3 / Recall@10 / MRR, latencies, and the moments the
// prototype builds from the best mode's scores (Step 5 checks their depth order offline).
import { create, insertMultiple, search as oramaSearch, type AnyOrama } from '@orama/orama';
import {
  AutoModelForSequenceClassification,
  AutoTokenizer,
  pipeline,
} from '@huggingface/transformers';
import { buildWindows } from '../search/windows';
import { findMoments, type Moment } from '../search/moments';
import { toPhoneticKey } from '../search/phonetic';
import { labEvent } from '../bridge';
import type { SpikeContext } from './index';

type Seg = { start: number; end: number; text: string };
type Query = { id: string; lecture: string; q: string; targets: [number, number][] };
type Params = {
  modelId: string;
  revision: string;
  device: 'webgpu' | 'wasm';
  dtype: string;
  prefix?: { query: string; passage: string };
  // screen: OCR text per kept frame (end = next kept frame), indexed as separate windows.
  lectures: { id: string; segments: Seg[]; screen?: Seg[] }[];
  queries: Query[];
  // Optional cross-encoder: re-orders the top 10 of the vector and hybrid+phon lists.
  rerank?: { modelId: string; revision: string; fileName: string; device: 'webgpu' | 'wasm' };
};
type Win = ReturnType<typeof buildWindows>[number] & { screen?: boolean };
const MODES = ['keyword', 'keyword+phon', 'vector', 'hybrid', 'hybrid+phon'] as const;
type Mode = (typeof MODES)[number];
type ModeResult = {
  mode: Mode;
  ms: number;
  top: number[][];
  hit3: number;
  recall10: number;
  mrr: number;
  // Raw signals for the "nothing matches" check (hybrid scores are min-max normalised per query).
  count: number;
  topCos: number | null;
  rank: number[]; // every returned window index, best first (offline fusion)
};

const overlaps = (w: { start: number; end: number }, [a, b]: [number, number]) =>
  w.start < b && w.end > a;

export async function search({ params }: SpikeContext) {
  const p = params as unknown as Params;
  const t0 = performance.now();
  const extractor = await pipeline('feature-extraction', p.modelId, {
    revision: p.revision,
    device: p.device,
    dtype: p.dtype as 'fp16',
  });
  const loadMs = performance.now() - t0;
  const rr = p.rerank && {
    tok: await AutoTokenizer.from_pretrained(p.rerank.modelId, { revision: p.rerank.revision }),
    model: await AutoModelForSequenceClassification.from_pretrained(p.rerank.modelId, {
      revision: p.rerank.revision,
      device: p.rerank.device,
      dtype: 'fp32',
      model_file_name: p.rerank.fileName,
    }),
  };
  const rerankTop = async (q: string, idx: number[], windows: Win[]) => {
    const top = idx.slice(0, 10);
    const inputs = rr!.tok(Array(top.length).fill(q), {
      text_pair: top.map((i) => windows[i]!.text),
      padding: true,
      truncation: true,
    });
    const { logits } = await rr!.model(inputs);
    const sc = Array.from(logits.data as Float32Array);
    return top
      .map((i, k) => [i, sc[k]!] as const)
      .sort((a, b) => b[1] - a[1])
      .map(([i]) => i);
  };
  const embed = async (texts: string[]) => {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += 16) {
      const t = await extractor(texts.slice(i, i + 16), { pooling: 'mean', normalize: true });
      out.push(...(t.tolist() as number[][]));
    }
    return out;
  };

  try {
    // Index every lecture: windows → embeddings → one Orama DB each.
    const dbs = new Map<string, { db: AnyOrama; windows: Win[]; vecs: number[][] }>();
    let embedMs = 0;
    let embedCount = 0;
    for (const lec of p.lectures) {
      const windows: Win[] = [
        ...buildWindows(lec.segments),
        ...buildWindows(lec.screen ?? []).map((w) => ({ ...w, screen: true })),
      ];
      const t = performance.now();
      const vecs = await embed(windows.map((w) => (p.prefix?.passage ?? '') + w.text));
      embedMs += performance.now() - t;
      embedCount += windows.length;
      const db = create({
        schema: { text: 'string', phon: 'string', emb: `vector[${vecs[0]!.length}]` } as const,
      });
      await insertMultiple(
        db,
        windows.map((w, i) => ({
          id: String(i),
          text: w.text,
          phon: toPhoneticKey(w.text),
          emb: vecs[i]!,
        })),
      );
      dbs.set(lec.id, { db, windows, vecs });
      labEvent('indexed', { lecture: lec.id, windows: windows.length });
    }

    const rows: {
      id: string;
      lecture: string;
      negative: boolean;
      queryEmbedMs: number;
      cos: number[];
      reranked: { base: Mode; ms: number; hit3: number; mrr: number; rank: number[] }[];
      modes: ModeResult[];
      moments: Moment[];
    }[] = [];
    for (const q of p.queries) {
      const { db, windows, vecs } = dbs.get(q.lecture)!;
      const cos = (i: number) => vecs[i]!.reduce((s, x, k) => s + x * qv![k]!, 0);
      const tq = performance.now();
      const [qv] = await embed([(p.prefix?.query ?? '') + q.q]);
      const queryEmbedMs = performance.now() - tq;
      const phonTerm = toPhoneticKey(q.q);
      const all = windows.length;
      const vector = { value: qv!, property: 'emb' };
      const run = async (mode: Mode) => {
        const ts = performance.now();
        const r =
          mode === 'keyword'
            ? await oramaSearch(db, { term: q.q, properties: ['text'], limit: all })
            : mode === 'keyword+phon'
              ? await oramaSearch(db, {
                  term: `${q.q} ${phonTerm}`,
                  properties: ['text', 'phon'],
                  limit: all,
                })
              : mode === 'vector'
                ? await oramaSearch(db, { mode: 'vector', vector, similarity: 0, limit: all })
                : await oramaSearch(db, {
                    mode: 'hybrid',
                    term: mode === 'hybrid' ? q.q : `${q.q} ${phonTerm}`,
                    properties: mode === 'hybrid' ? ['text'] : ['text', 'phon'],
                    vector,
                    similarity: 0,
                    limit: all,
                  });
        const ms = performance.now() - ts;
        const hits = r.hits.map((h) => ({ i: Number(h.id), score: h.score }));
        const relevant = (i: number) => q.targets.some((t) => overlaps(windows[i]!, t));
        const firstRel = hits.findIndex((h) => relevant(h.i));
        const top10 = hits.slice(0, 10).map((h) => windows[h.i]!);
        const negative = !q.targets.length;
        return {
          mode,
          ms,
          top: hits
            .slice(0, 5)
            .map((h) => [windows[h.i]!.start, +h.score.toFixed(4), windows[h.i]!.screen ? 1 : 0]),
          hit3: firstRel >= 0 && firstRel < 3 ? 1 : 0,
          recall10: negative
            ? 0
            : q.targets.filter((t) => top10.some((w) => overlaps(w, t))).length / q.targets.length,
          mrr: firstRel >= 0 && firstRel < 10 ? 1 / (firstRel + 1) : 0,
          count: hits.length,
          topCos: hits.length ? cos(hits[0]!.i) : null,
          rank: hits.map((h) => h.i),
          scores: hits,
        };
      };
      const modes: ModeResult[] = [];
      let bestScores: { i: number; score: number }[] = [];
      for (const m of MODES) {
        const { scores, ...rest } = await run(m);
        modes.push(rest);
        bestScores = scores; // the last mode, hybrid+phon
      }
      // Moments from hybrid+phon scores over every window (missing windows score 0).

      const byIdx = new Map(bestScores.map((h) => [h.i, h.score]));
      const moments = findMoments(
        windows.map((w, i) => ({
          start: w.start,
          end: w.end,
          text: w.text,
          screen: !!w.screen,
          score: byIdx.get(i) ?? 0,
        })),
      );
      const relevant = (i: number) => q.targets.some((t) => overlaps(windows[i]!, t));
      const reranked = [];
      if (rr)
        for (const k of [2, 4]) {
          const tr = performance.now();
          const order = await rerankTop(q.q, modes[k]!.rank, windows);
          const first = order.findIndex(relevant);
          reranked.push({
            base: modes[k]!.mode,
            ms: performance.now() - tr,
            hit3: first >= 0 && first < 3 ? 1 : 0,
            mrr: first >= 0 ? 1 / (first + 1) : 0,
            rank: order,
          });
        }
      rows.push({
        id: q.id,
        lecture: q.lecture,
        negative: !q.targets.length,
        queryEmbedMs,
        cos: windows.map((_, i) => +cos(i).toFixed(4)),
        reranked,
        modes,
        moments,
      });
    }

    const summary = Object.fromEntries(
      MODES.map((m, k) => {
        const r = rows.filter((row) => !row.negative).map((row) => row.modes[k]!);
        const avg = (f: (x: (typeof r)[number]) => number) =>
          r.reduce((s, x) => s + f(x), 0) / r.length;
        return [
          m,
          {
            hit3: avg((x) => x.hit3),
            recall10: avg((x) => x.recall10),
            mrr: avg((x) => x.mrr),
            ms: avg((x) => x.ms),
          },
        ];
      }),
    );
    return {
      modelId: p.modelId,
      device: p.device,
      dtype: p.dtype,
      loadMs,
      msPerWindow: embedMs / embedCount,
      windows: embedCount,
      queryEmbedMs: rows.reduce((s, r) => s + r.queryEmbedMs, 0) / rows.length,
      summary,
      rows,
    };
  } finally {
    await extractor.dispose();
    await rr?.model.dispose();
  }
}
