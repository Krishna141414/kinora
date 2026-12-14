// Downloads every remaining Phase 1 model into the lab profiles, so the timed spikes never wait
// on the network. Safe to stop (Ctrl+C) and re-run: finished files load from the profile's
// cache in seconds; only a file that was mid-download starts again.
//   node scripts/lab/prefetch-all.mjs
// Needs: charger in + NVIDIA GPU (the GPU guard stops it otherwise). Starts `next dev` itself.
import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MATRICES = [
  ['ASR (Spike A)', 'scripts/lab/matrices/A.json', 'kinora-lab-chrome'],
  ['CLIP (Spike C)', 'scripts/lab/matrices/C-clip.json', 'kinora-lab-b'],
  ['Embeddings (Spike D)', 'scripts/lab/matrices/D-embed.json', 'kinora-lab-chrome'],
];
const PASSES = 3; // a pass that only hits the cache is quick, so retrying a dropped download is cheap

const dirMB = (dir) => {
  let n = 0;
  const walk = (d) => {
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return; // Chrome deletes temp folders while we walk
    }
    for (const e of entries) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else
        try {
          n += statSync(p).size;
        } catch {}
    }
  };
  walk(dir);
  return Math.round(n / 1e6);
};
const profileDir = (name) => join(process.env.LOCALAPPDATA, 'Temp', name);

function run(file) {
  return new Promise((done) => {
    const child = spawn(process.execPath, ['scripts/lab/matrix.mjs', file, '--prefetch'], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let failed = 0;
    child.stdout.on('data', (b) => {
      for (const line of b.toString().split('\n')) {
        if (/^\[\d+\/\d+\]/.test(line)) console.log('  model', line.slice(0, 150));
        if (/^(done|error) →/.test(line)) console.log('   ', line.split(' →')[0]);
        if (/^error →/.test(line)) failed++;
        if (/GPU guard|not NVIDIA|STOP|ABORT/.test(line)) console.log('   !', line);
      }
    });
    child.on('exit', (code) => done({ code, failed }));
  });
}

for (let pass = 1; pass <= PASSES; pass++) {
  let failures = 0;
  for (const [label, file, profile] of MATRICES) {
    console.log(
      `\n== Pass ${pass}/${PASSES}: ${label} -> profile ${profile} (${dirMB(profileDir(profile))} MB now)`,
    );
    const tick = setInterval(
      () => console.log(`   ... ${profile}: ${dirMB(profileDir(profile))} MB on disk`),
      60_000,
    );
    const { code, failed } = await run(file);
    clearInterval(tick);
    if (code === 3) {
      console.log(
        '\nStopped: the GPU guard did not find the NVIDIA GPU. Plug in the charger and re-run.',
      );
      process.exit(3);
    }
    failures += failed + (code ? 1 : 0);
  }
  if (!failures) {
    console.log('\nAll models cached. You can close this window.');
    process.exit(0);
  }
  console.log(`\n${failures} model load(s) failed this pass; retrying (cached files are skipped).`);
}
console.log(
  '\nSome models still failed after all passes. Check evals/private/spikes/*.json "error" fields.',
);
process.exit(1);
