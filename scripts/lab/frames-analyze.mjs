// Spike C step 3, offline: for each frames-*.json, how many frames each change-detection
// setting keeps (per hour), and which ones, so the kept thumbnails can be looked at.
//   node scripts/lab/frames-analyze.mjs evals/private/spikes/frames-<clip>-<iso>.json ...
import { readFileSync, writeFileSync } from 'node:fs';
import { hamming, meanAbsDiff } from '../../apps/web/app/lab/vision/dhash.ts';

const SETTINGS = [];
for (const step of [2, 3])
  for (const h of [4, 6, 8, 10])
    for (const mad of [8, 12, 16])
      for (const gap of [Infinity, 20]) SETTINGS.push({ step, h, mad, gap });

/**
 * Keep a frame when it differs from the last *kept* one by dHash distance OR mean abs diff, or
 * when `gap` seconds have passed and anything changed (small-text edits such as typed code).
 */
export function keptFrames(frames, { step, h, mad, gap }) {
  const kept = [];
  for (const f of frames.filter((f) => Math.round(f.t) % step === 0)) {
    const last = kept.at(-1);
    if (!last) kept.push(f);
    else {
      const d = meanAbsDiff(f.g, last.g);
      if (hamming(f.hash, last.hash) >= h || d >= mad || (f.t - last.t >= gap && d >= 0.3))
        kept.push(f);
    }
  }
  return kept;
}

const report = [];
for (const file of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(file, 'utf8'));
  const frames = j.result.frames.map((f) => ({
    t: f.t,
    thumb: f.thumb,
    hash: BigInt(`0x${f.dhash}`),
    g: Buffer.from(f.gray, 'base64'),
  }));
  const hours = (frames.at(-1).t - frames[0].t) / 3600 || 1 / 3600;
  for (const s of SETTINGS) {
    const kept = keptFrames(frames, s);
    report.push({
      clip: j.clip,
      ...s,
      kept: kept.length,
      perHour: Math.round(kept.length / hours),
      thumbs: kept.map((k) => k.thumb),
    });
  }
}
writeFileSync('evals/private/spikes/frames-analysis.json', JSON.stringify(report, null, 1));
console.table(report.map((r) => ({ ...r, thumbs: r.thumbs.length })));
