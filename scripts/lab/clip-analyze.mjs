// Spike C step 6, offline: precision@5 per CLIP config over all clips' frames, with three
// scorings: raw cosine, per-lecture z-score, and margin over a bank of unrelated descriptions.
//   node scripts/lab/clip-analyze.mjs evals/private/spikes/clip-*.json
import { readFileSync } from 'node:fs';

const labels = JSON.parse(readFileSync('evals/private/spikes/clip-labels.json', 'utf8'));
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const label = (clip, t) => {
  const keys = Object.keys(labels).filter((k) => k.startsWith(`${clip}@`));
  const best = keys.reduce(
    (p, k) => {
      const d = Math.abs(Number(k.split('@')[1]) - t);
      return d < p.d ? { k, d } : p;
    },
    { k: null, d: 1.01 },
  );
  return best.k ? labels[best.k] : null;
};

const configs = new Map();
for (const f of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(f, 'utf8'));
  if (!j.result) continue;
  const r = j.result;
  const key = `${r.model} ${r.device} ${r.dtype}`;
  const c = configs.get(key) ?? { frames: [], q: j.params.queries, ms: [], load: [], text: [] };
  c.ms.push(r.imageMsPerFrame);
  c.load.push(r.loadMs);
  c.text.push(r.textMsPerQuery);
  for (const im of r.images) {
    const rel = label(j.clip, im.t);
    if (!rel) continue;
    const sims = r.textEmb.map((t) => dot(im.emb, t));
    c.frames.push({ clip: j.clip, rel, sims });
  }
  configs.set(key, c);
}

const p5 = (frames, score, q) => {
  const ranked = [...frames].sort((a, b) => score(b, q) - score(a, q)).slice(0, 5);
  return ranked.filter((f) => f.rel.includes(q)).length / 5;
};
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

for (const [key, c] of configs) {
  const queries = [...Array(c.q).keys()].filter((q) => c.frames.some((f) => f.rel.includes(q)));
  // z-score each query's similarity within its own lecture.
  const stats = new Map();
  for (const clip of new Set(c.frames.map((f) => f.clip))) {
    const fs = c.frames.filter((f) => f.clip === clip);
    stats.set(
      clip,
      fs[0].sims.map((_, q) => {
        const v = fs.map((f) => f.sims[q]);
        const m = mean(v);
        return { m, sd: Math.sqrt(mean(v.map((x) => (x - m) ** 2))) || 1 };
      }),
    );
  }
  const raw = (f, q) => f.sims[q];
  const z = (f, q) => (f.sims[q] - stats.get(f.clip)[q].m) / stats.get(f.clip)[q].sd;
  const bank = (f, q) => f.sims[q] - Math.max(...f.sims.slice(c.q));
  const row = { config: key, frames: c.frames.length, queries: queries.length };
  for (const [name, s] of [
    ['raw', raw],
    ['z', z],
    ['bank', bank],
  ])
    row[`P@5 ${name}`] = +mean(queries.map((q) => p5(c.frames, s, q))).toFixed(3);
  row['ms/frame'] = +mean(c.ms).toFixed(1);
  row['ms/query'] = +mean(c.text).toFixed(1);
  row['load ms (min)'] = Math.round(Math.min(...c.load));
  console.log(JSON.stringify(row));
}
