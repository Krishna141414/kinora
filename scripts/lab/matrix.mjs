// Runs a spike matrix: one fresh Chrome per row (each row gets its own GPU guard and a clean
// GPU), so one row's leak can't skew the next. Stops everything if the GPU guard fails.
//   node scripts/lab/matrix.mjs scripts/lab/matrices/A.json [--only <substring> | --prefetch]
// --prefetch: load each distinct model config once with no clip (loadOnly), to fill the lab
// profile's cache before the timed runs, so download time never lands in a timing.
// Matrix file: { "spike": "asr", "defaults": {...}, "rows": [{ "clip": "…", ...params }] }
// Extension lab: "driver": "ext.mjs" (the clip then plays in the local watch page) and "runArgs" for
// every row; a row's own "runArgs" replace them.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const [file, flag, only] = process.argv.slice(2);
const m = JSON.parse(readFileSync(file, 'utf8'));
const out = resolve(import.meta.dirname, '..', '..', 'evals', 'private', 'spikes');
mkdirSync(out, { recursive: true });
// One params file per matrix, so two matrices can run side by side.
const tmp = join(out, `matrix-row-${basename(file, '.json')}.json`);

let rows = m.rows.filter((r) => flag !== '--only' || JSON.stringify(r).includes(only));
if (flag === '--prefetch') {
  // Model caches are per profile, so a row's --profile is kept (and is part of the key).
  const profile = (r) =>
    r.runArgs?.slice(r.runArgs.indexOf('--profile'), r.runArgs.indexOf('--profile') + 2);
  const key = (r) =>
    JSON.stringify([r.modelId ?? r.model, r.revision, r.device, r.dtype, profile(r)]);
  rows = [...new Map(rows.map((r) => [key(r), r])).values()].map((r) => ({
    ...r,
    clip: undefined,
    runArgs: r.runArgs?.includes('--profile') ? profile(r) : undefined,
    loadOnly: true,
  }));
}
for (const [i, row] of rows.entries()) {
  const { clip, runArgs = m.runArgs ?? [], spike = m.spike, ...rowParams } = row;
  writeFileSync(tmp, JSON.stringify({ ...m.defaults, ...rowParams }));
  console.log(`\n[${i + 1}/${rows.length}] ${JSON.stringify(row)}`);
  const args = [`scripts/lab/${m.driver ?? 'run.mjs'}`, '--spike', spike, '--params', tmp, ...runArgs];
  if (clip) args.push(m.driver ? '--local' : '--clip', clip);
  const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (r.status === 3) {
    console.error('GPU guard failed: stopping the matrix.');
    process.exit(3);
  }
}
