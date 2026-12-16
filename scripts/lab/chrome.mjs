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

/** Profile names must not contain one another: Chrome processes are found by name in their command line. */
export const profilePath = (name) => join(process.env.LOCALAPPDATA ?? '', 'Temp', name);

/**
 * Chrome flags for the extension lab. Branded Chrome ignores --load-extension, so the build is
 * loaded with the DevTools command Extensions.loadUnpacked, which needs this flag. Automated
 * Listen runs skip the tab-capture click with Chrome's test flags (Krishna, 2026-12-16).
 */
export function labArgs({ listen = false, extensionId } = {}) {
  const args = ['--enable-unsafe-extension-debugging'];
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
if (-not $ids.Count) { '0,0,0'; return }
$priv = (Get-Process -Id $ids -ErrorAction SilentlyContinue | Measure-Object PrivateMemorySize64 -Sum).Sum
$s = (Get-Counter '\\GPU Process Memory(*)\\Dedicated Usage','\\GPU Process Memory(*)\\Shared Usage' -ErrorAction SilentlyContinue).CounterSamples | Where-Object { $ids -contains [int]($_.InstanceName -replace '^pid_(\\d+)_.*','$1') }
$ded = ($s | Where-Object Path -like '*dedicated usage' | Measure-Object CookedValue -Sum).Sum
$sh = ($s | Where-Object Path -like '*shared usage' | Measure-Object CookedValue -Sum).Sum
'{0},{1},{2}' -f [math]::Round($priv/1MB), [math]::Round($ded/1MB), [math]::Round($sh/1MB)`;
  const { stdout } = await sh('powershell', ['-NoProfile', '-Command', ps]);
  const [privateMB, dedicatedMB, sharedMB] = stdout.trim().split(',').map(Number);
  return { privateMB, dedicatedMB, sharedMB };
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

/** Waits until the page's window.__lab leaves 'running' (or the safety stop fires), with a 30 s heartbeat. */
export async function pollLab(page, monitor) {
  let ticks = 0;
  while (!monitor.aborted) {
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
