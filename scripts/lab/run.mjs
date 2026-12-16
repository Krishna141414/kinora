// Phase 1 spike driver (docs/plans/phase-1-design.md). Runs one spike in Krishna's installed
// Chrome (headed, separate profile), guards the GPU, samples nvidia-smi + Chrome memory,
// stops on runaway memory and writes raw results to evals/private/spikes/ (gitignored).
//   npm run lab -- --spike gpu
//   npm run lab -- --spike asr --clip "GROUP BY.mp4" --params scripts/lab/matrices/a1.json
import { chromium, firefox } from '@playwright/test';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CHROME, killLabChrome, pollLab, profilePath, sleep, startMonitor } from './chrome.mjs';
import { findGaps, isNvidiaAdapter } from './monitor.mjs';

const CLIPS = 'D:\\kinora-test-clips';
const ROOT = resolve(import.meta.dirname, '..', '..');
const OUT = join(ROOT, 'evals', 'private', 'spikes');
const PORT = 3000;

const { values: args } = parseArgs({
  options: {
    spike: { type: 'string' },
    clip: { type: 'string' },
    params: { type: 'string' },
    'fresh-profile': { type: 'boolean', default: false },
    isolated: { type: 'boolean', default: false },
    'gpu-limit-mib': { type: 'string' },
    // A second profile lets GPU-free spikes run while a long run holds the main one.
    profile: { type: 'string', default: 'kinora-lab-chrome' },
    // Other browsers are for codec checks only: no GPU guard, no GPU numbers recorded.
    browser: { type: 'string', default: 'chrome' },
  },
});
if (!args.spike) throw new Error('--spike is required');
const BROWSER = args.browser;
if (BROWSER !== 'chrome' && args.spike !== 'codecs')
  throw new Error('Only the codecs spike runs outside Chrome (no GPU numbers from other browsers)');
const PROFILE = profilePath(BROWSER === 'chrome' ? args.profile : `${args.profile}-${BROWSER}`);
const params = args.params ? JSON.parse(readFileSync(args.params, 'utf8')) : {};
// A reference transcript named in the params is read here (the page can't read D:\).
if (params.refSrt) params.refSrtText = readFileSync(join(CLIPS, params.refSrt), 'utf8');
const limits = { gpuMiB: Number(args['gpu-limit-mib'] ?? 7600), privateMB: 10240, sharedMB: 4096 };

async function devServerUp() {
  return fetch(`http://localhost:${PORT}/lab`).then(
    (r) => r.ok,
    () => false,
  );
}

/** Starts `next dev` detached (it keeps running for later spikes) unless it already answers. */
async function ensureDevServer() {
  if (await devServerUp()) return;
  mkdirSync(OUT, { recursive: true });
  const log = openSync(join(OUT, 'next-dev.log'), 'a');
  const env = { ...process.env, ...(args.isolated && { LAB_ISOLATED: '1' }) };
  spawn('npm run dev -w @kinora/web', {
    cwd: ROOT,
    env,
    shell: true,
    detached: true,
    stdio: ['ignore', log, log],
  }).unref();
  for (let i = 0; i < 120 && !(await devServerUp()); i++) await sleep(1000);
  if (!(await devServerUp())) throw new Error('next dev did not answer on /lab within 120 s');
}

async function main() {
  await ensureDevServer();
  if (args['fresh-profile']) rmSync(PROFILE, { recursive: true, force: true });
  const context =
    BROWSER === 'firefox'
      ? await firefox.launchPersistentContext(PROFILE, { headless: false, viewport: null })
      : await chromium.launchPersistentContext(PROFILE, {
          ...(BROWSER === 'chrome' ? { executablePath: CHROME } : { channel: BROWSER }),
          headless: false,
          viewport: null,
        });
  const page = context.pages()[0] ?? (await context.newPage());
  const hosts = new Set();
  context.on('request', (r) => hosts.add(new URL(r.url()).host));

  await page.goto(`http://localhost:${PORT}/lab?spike=${encodeURIComponent(args.spike)}`);
  await page.waitForFunction(() => window.__lab?.adapter !== undefined, null, { timeout: 120_000 });
  const adapter = await page.evaluate(() => window.__lab.adapter);
  const crossOriginIsolated = await page.evaluate(() => self.crossOriginIsolated);
  console.log('GPU adapter:', JSON.stringify(adapter));
  if (BROWSER === 'chrome' && !isNvidiaAdapter(adapter)) {
    // Krishna's rule: never record numbers from the Intel chip.
    console.error('\nSTOP: Chrome did not get the NVIDIA GPU. Nothing recorded. Tell Krishna.');
    await context.close();
    process.exit(3);
  }

  // GPU memory every second; baseline = first sample, taken before the spike starts.
  const monitor = await startMonitor(PROFILE, limits);
  const { gpuSamples, memSamples } = monitor;
  const gpuBaselineMiB = gpuSamples[0].usedMiB;

  if (args.clip) await page.locator('input[data-lab="clip"]').setInputFiles(join(CLIPS, args.clip));
  const startedAt = new Date().toISOString();
  await page.evaluate((p) => window.__labStart(p), params);

  const lab = await pollLab(page, monitor);
  const aborted = monitor.aborted;
  monitor.stop();
  await Promise.race([context.close(), sleep(15_000)]);
  await killLabChrome(PROFILE);

  mkdirSync(OUT, { recursive: true });
  const slug = (args.clip ?? 'none').replace(/[^\w.-]+/g, '_');
  const file = join(OUT, `${args.spike}-${slug}-${startedAt.replace(/[:.]/g, '-')}.json`);
  // A PDF made in the page goes to a file next to the JSON.
  if (typeof lab?.result?.pdfBase64 === 'string') {
    writeFileSync(file.replace(/\.json$/, '.pdf'), Buffer.from(lab.result.pdfBase64, 'base64'));
    lab.result.pdfBase64 = `(written to ${basename(file.replace(/\.json$/, '.pdf'))})`;
  }
  // Frame thumbnails go to files (so Claude can look at them), not into the JSON.
  if (Array.isArray(lab?.result?.frames)) {
    const dir = join(OUT, 'frames', slug);
    mkdirSync(dir, { recursive: true });
    for (const f of lab.result.frames) {
      if (!f.thumb) continue;
      const name = `${String(Math.round(f.t * 10)).padStart(6, '0')}.jpg`;
      writeFileSync(join(dir, name), Buffer.from(f.thumb.split(',')[1], 'base64'));
      f.thumb = name;
    }
  }
  const gaps = findGaps(gpuSamples.map((s) => s.t));
  writeFileSync(
    file,
    JSON.stringify(
      {
        spike: args.spike,
        clip: args.clip ?? null,
        params,
        startedAt,
        crossOriginIsolated,
        adapter,
        tipShown: lab?.tipShown ?? null,
        limits,
        gpuBaselineMiB,
        gpuPeakMiB: Math.max(...gpuSamples.map((s) => s.usedMiB)),
        gpuSamples,
        memSamples,
        gaps,
        hosts: [...hosts].sort(),
        events: lab?.events ?? [],
        result: lab?.result ?? null,
        error: lab?.error ?? null,
        aborted,
      },
      null,
      1,
    ),
  );
  console.log(`${aborted ? `ABORTED (${aborted})` : (lab?.status ?? 'no state')} → ${file}`);
  if (gaps.length)
    console.warn(`WARNING: ${gaps.length} sampling gap(s) > 10 s (sleep/throttling?)`);
  process.exit(aborted ? 4 : lab?.status === 'done' ? 0 : 1);
}

if (existsSync(CHROME)) await main();
else throw new Error(`Chrome not found at ${CHROME}`);
