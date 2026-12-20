// Shared by the lab drivers (run.mjs: website /lab; ext.mjs: the extension lab). Krishna's
// installed Chrome, headed, separate profile; GPU + memory sampling with the safety stop.
import { execFile, spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { overLimit, parseNvidiaSmiLine } from './monitor.mjs';

export const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = promisify(execFile);

/**
 * Lab profiles hold the cached models (GBs), so they live outside the repo and outside Temp, which
 * Windows Storage Sense empties. Profile names must not contain one another: Chrome processes are
 * found by name in their command line.
 */
export const profilePath = (name) => join('D:\\kinora-lab\\profiles', name);

/**
 * Chrome flags for the extension lab. Branded Chrome ignores --load-extension, so the build is
 * loaded with the DevTools command Extensions.loadUnpacked, which needs this flag. Automated
 * Listen runs skip the tab-capture click with Chrome's test flags (Krishna, 2026-12-16).
 */
export function labArgs({ listen = false, offline = false, local = false, extensionId } = {}) {
  const args = ['--enable-unsafe-extension-debugging'];
  // The local page has no click before playing; YouTube's own page starts by itself.
  if (local) args.push('--autoplay-policy=no-user-gesture-required');
  // X6: Hugging Face unreachable for every context, workers included.
  if (offline) args.push('--host-resolver-rules=MAP huggingface.co ~NOTFOUND, MAP *.hf.co ~NOTFOUND');
  if (listen) {
    if (!extensionId) throw new Error('Listen flags need the extension id');
    args.push('--auto-accept-this-tab-capture', `--allowlisted-extension-id=${extensionId}`);
  }
  return args;
}

/**
 * Memory of the Chrome processes that use the profile, in MB: private RAM, plus GPU memory
 * from the Windows "GPU Process Memory" counters (dedicated VRAM and shared system RAM).
 */
export async function chromeMemory(profile) {
  const ps = `$ids = @((Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${profile}*' }).ProcessId)
if (-not $ids.Count) { '0,0,0,0'; return }
$procs = Get-Process -Id $ids -ErrorAction SilentlyContinue
$priv = ($procs | Measure-Object PrivateMemorySize64 -Sum).Sum
$cpu = ($procs | Measure-Object CPU -Sum).Sum
$s = (Get-Counter '\\GPU Process Memory(*)\\Dedicated Usage','\\GPU Process Memory(*)\\Shared Usage' -ErrorAction SilentlyContinue).CounterSamples | Where-Object { $ids -contains [int]($_.InstanceName -replace '^pid_(\\d+)_.*','$1') }
$ded = ($s | Where-Object Path -like '*dedicated usage' | Measure-Object CookedValue -Sum).Sum
$sh = ($s | Where-Object Path -like '*shared usage' | Measure-Object CookedValue -Sum).Sum
'{0},{1},{2},{3}' -f [math]::Round($priv/1MB), [math]::Round($ded/1MB), [math]::Round($sh/1MB), [math]::Round($cpu,1)`;
  const { stdout } = await sh('powershell', ['-NoProfile', '-Command', ps]);
  // cpuSec: CPU time of all lab-Chrome processes so far (X5 usability: delta / wall time = cores busy).
  const [privateMB, dedicatedMB, sharedMB, cpuSec] = stdout.trim().split(',').map(Number);
  return { privateMB, dedicatedMB, sharedMB, cpuSec };
}

export async function killLabChrome(profile) {
  const ps = `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${profile}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  await sh('powershell', ['-NoProfile', '-Command', ps]).catch(() => {});
}

/**
 * GPU memory/utilisation/temperature every second (nvidia-smi) and Chrome memory every 5 s;
 * `aborted` is set by the safety stop. Resolves once the first GPU sample (the baseline) is in.
 */
export async function startMonitor(profile, limits) {
  const m = { gpuSamples: [], memSamples: [], aborted: null };
  const smi = spawn('nvidia-smi', [
    '--query-gpu=timestamp,memory.used,utilization.gpu,temperature.gpu',
    '--format=csv,noheader',
    '-lms',
    '1000',
  ]);
  createInterface({ input: smi.stdout }).on('line', (line) => {
    const s = parseNvidiaSmiLine(line);
    m.gpuSamples.push(s);
    m.aborted ??= overLimit(s, limits);
  });
  let running = true;
  void (async () => {
    while (running) {
      const mem = await chromeMemory(profile).catch(() => ({}));
      m.memSamples.push({ t: Date.now(), ...mem });
      m.aborted ??= overLimit(mem, limits);
      await sleep(5000);
    }
  })();
  while (!m.gpuSamples.length) await sleep(100);
  m.stop = () => {
    running = false;
    smi.kill();
  };
  return m;
}

/**
 * Waits until the page's window.__lab leaves 'running', with a 30 s heartbeat. The safety stop or
 * the time limit ends the wait through `monitor.aborted`, so a hung run can't stall a batch.
 */
export async function pollLab(page, monitor, limitMs = Infinity) {
  let ticks = 0;
  const started = Date.now();
  while (!monitor.aborted) {
    if (Date.now() - started > limitMs) {
      monitor.aborted = `time limit: ${Math.round(limitMs / 60_000)} min`;
      break;
    }
    const state = await page
      .evaluate(() => ({ status: window.__lab.status, n: window.__lab.events.length }))
      .catch(() => null);
    if (state && state.status !== 'running') break;
    if (++ticks % 30 === 0) {
      const last = await page.evaluate(() => window.__lab.events.at(-1)).catch(() => null);
      console.log(`[${ticks}s] ${state?.n ?? '?'} events, last: ${JSON.stringify(last)}`);
    }
    await sleep(1000);
  }
  return Promise.race([page.evaluate(() => window.__lab).catch(() => null), sleep(10_000).then(() => null)]);
}
