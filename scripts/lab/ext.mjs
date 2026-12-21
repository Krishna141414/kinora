// Phase X extension-lab driver (docs/plans/phase-x-design.md). Builds the lab extension, starts
// Krishna's installed Chrome (headed, lab profile), loads the build with the DevTools command
// Extensions.loadUnpacked (branded Chrome ignores --load-extension), guards the GPU, samples
// GPU + Chrome memory with the safety stop and writes raw results to
// evals/private/spikes/extension/ (gitignored).
//   npm run lab:ext -- --spike gpu
//   npm run lab:ext -- --spike x1 --video zWg7U0OEAoE
import { chromium } from '@playwright/test';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CHROME, killLabChrome, labArgs, pollLab, profilePath, sleep, startMonitor } from './chrome.mjs';
import { LOCAL_TITLE, serveFakeYouTube } from './fake-youtube.mjs';
import { findGaps, isNvidiaAdapter } from './monitor.mjs';

const ROOT = resolve(import.meta.dirname, '..', '..');
const OUT = join(ROOT, 'evals', 'private', 'spikes', 'extension');
const CLIPS = 'D:\\kinora-test-clips';

const { values: args } = parseArgs({
  options: {
    spike: { type: 'string' },
    video: { type: 'string' },
    params: { type: 'string' },
    listen: { type: 'boolean', default: false },
    isolated: { type: 'boolean', default: false },
    offline: { type: 'boolean', default: false }, // Hugging Face unreachable (X6: do cached models still load?)
    'no-build': { type: 'boolean', default: false },
    'fresh-profile': { type: 'boolean', default: false },
    'gpu-limit-mib': { type: 'string' },
    'limit-min': { type: 'string', default: '90' }, // a run still going after this is stopped and written as aborted
    profile: { type: 'string', default: 'kinora-ext-lab-chrome' },
    'ext-dir': { type: 'string' }, // another unpacked build (Krishna's session build)
    local: { type: 'string' }, // a clip in D:\\kinora-test-clips, played in the local stand-in for YouTube
    invoke: { type: 'boolean', default: false }, // press the toolbar icon on the video tab first (opens the real side panel)
    clip: { type: 'string' }, // a file in D:\\kinora-test-clips, put into the lab page's clip input
    'close-panel': { type: 'string' }, // "a,b": close the lab page after a s, reopen it after b more s
  },
});
if (!args.spike) throw new Error('--spike is required');
const EXT = args['ext-dir'] ? resolve(args['ext-dir']) : join(ROOT, 'apps', 'extension', '.output', 'chrome-mv3-dev');
if (args.local) args.video ??= 'kinoralocal';
const PROFILE = profilePath(args.profile);
const ID_FILE = join(PROFILE, 'kinora-lab-extension-id.txt'); // the id is stable per build path
const params = {
  ...(args.params ? JSON.parse(args.params.startsWith('{') ? args.params : readFileSync(args.params, 'utf8')) : {}),
  spike: args.spike,
  ...(args.video && { video: args.video }),
};
const limits = { gpuMiB: Number(args['gpu-limit-mib'] ?? 7600), privateMB: 10240, sharedMB: 4096 };

async function launch(extensionId) {
  const context = await chromium.launchPersistentContext(PROFILE, {
    executablePath: CHROME,
    headless: false,
    viewport: null,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: labArgs({ listen: args.listen, offline: args.offline, local: !!args.local, extensionId }),
  });
  if (extensionId) {
    // Chrome kept running a service worker script cached days earlier (found in X4). Clears only the
    // worker registration; cached models (cache_storage) and saved lectures (indexeddb) stay.
    const page = context.pages()[0] ?? (await context.newPage());
    const tab = await context.newCDPSession(page);
    await tab.send('Storage.clearDataForOrigin', { origin: `chrome-extension://${extensionId}`, storageTypes: 'service_workers' });
    await tab.detach();
  }
  const cdp = await context.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: EXT });
  return { context, id, cdp };
}

async function main() {
  if (!args['no-build'])
    execSync('npm run build:extension:lab', {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, ...(args.isolated && { LAB_ISOLATED: '1' }), ...(args.listen && { LAB_LISTEN: '1' }) },
    });
  if (args['fresh-profile']) rmSync(PROFILE, { recursive: true, force: true });
  mkdirSync(PROFILE, { recursive: true });
  const knownId = existsSync(ID_FILE) ? readFileSync(ID_FILE, 'utf8').trim() : undefined;
  if (args.listen && !knownId) throw new Error('Run any spike once without --listen first (it records the extension id).');
  const { context, id, cdp } = await launch(knownId);
  if (knownId && knownId !== id) console.warn(`extension id changed: ${knownId} → ${id}`);
  writeFileSync(ID_FILE, id);
  const hosts = new Set();
  context.on('request', (r) => hosts.add(new URL(r.url()).host));
  // Status codes of the player's own video requests (never their content): is YouTube sending the stream?
  const media = {};
  const countMedia = (url, what) => {
    if (!new URL(url).host.endsWith('.googlevideo.com')) return;
    media[what] = (media[what] ?? 0) + 1;
  };
  context.on('response', (r) => countMedia(r.url(), r.status()));
  context.on('requestfailed', (r) => countMedia(r.url(), r.failure()?.errorText ?? 'failed'));

  // The video tab first (spikes find it by its URL), then the lab panel as a tab.
  if (args.video) {
    const yt = context.pages()[0] ?? (await context.newPage());
    if (args.local) await serveFakeYouTube(yt, join(CLIPS, args.local));
    await yt.goto(`https://www.youtube.com/watch?v=${args.video}`, { waitUntil: 'domcontentloaded' });
    if (args.local && (await yt.title()) !== LOCAL_TITLE) {
      await context.close();
      throw new Error('STOP: the real YouTube loaded instead of the local page');
    }
  }
  let page = await context.newPage();
  page.on('pageerror', (e) => console.error('lab page error:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('lab console:', m.text().slice(0, 300)));
  await page.goto(`chrome-extension://${id}/lab.html`);
  if (args.clip) await page.locator('input[data-lab="clip"]').setInputFiles(join(CLIPS, args.clip));
  await page.waitForFunction(() => window.__lab?.adapter !== undefined, null, { timeout: 120_000 });
  const adapter = await page.evaluate(() => window.__lab.adapter);
  console.log('GPU adapter (offscreen document):', JSON.stringify(adapter));
  if (!isNvidiaAdapter(adapter)) {
    // Krishna's rule: never record numbers from the Intel chip.
    console.error('\nSTOP: the extension did not get the NVIDIA GPU. Nothing recorded. Tell Krishna.');
    await context.close();
    process.exit(3);
  }

  if (args.invoke) {
    const yt = context.pages().find((p) => p.url().includes('youtube.com/watch'));
    await yt.bringToFront();
    // The action needs the tab's own target, not the page inside it.
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const target = targetInfos.find((t) => t.url.includes('youtube.com/watch'));
    if (!target) throw new Error('no tab target for the YouTube tab');
    await cdp.send('Extensions.triggerAction', { id, targetId: target.targetId });
  }
  const monitor = await startMonitor(PROFILE, limits);
  const { gpuSamples, memSamples } = monitor;
  const startedAt = new Date().toISOString();
  await page.evaluate((p) => window.__labStart(p), params);
  // Driver actions a spike asks for (real input the page can't fake: keys, hover, resize, screenshots).
  let driving = true;
  let otherTab = null; // driver action 'newtab' (orphan-check)
  const driverLoop = (async () => {
    while (driving) {
      const a = await page.evaluate(() => { const a = window.__lab.driver; delete window.__lab.driver; return a ?? null; }).catch(() => null);
      if (a) {
        const yt = context.pages().find((p) => p.url().includes('youtube.com/watch'));
        let done = { ok: true };
        try {
          if (!yt) throw new Error('no YouTube tab');
          await yt.bringToFront();
          if (a.action === 'press') await yt.keyboard.press(a.key);
          else if (a.action === 'hover') {
            const box = await yt.locator(a.selector).first().boundingBox();
            if (!box) throw new Error(`nothing to hover: ${a.selector}`);
            await yt.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          } else if (a.action === 'resize') await yt.setViewportSize({ width: a.width, height: a.height });
          else if (a.action === 'newtab') {
            otherTab = await context.newPage();
            await otherTab.goto('about:blank');
          } else if (a.action === 'back') {
            await otherTab?.close();
            await yt.bringToFront();
          } else if (a.action === 'shot') {
            mkdirSync(join(OUT, 'shots'), { recursive: true });
            await yt.screenshot({ path: join(OUT, 'shots', `${args.spike}-${args.video}-${a.name}.png`) });
          } else throw new Error(`unknown driver action ${a.action}`);
        } catch (e) {
          done = { ok: false, error: String(e) };
        }
        await page.evaluate((d) => (window.__lab.driverDone = d), done).catch(() => {});
      }
      await sleep(300);
    }
  })();
  let panelClosed = null;
  if (args['close-panel']) {
    // X2: the job must keep going in the offscreen document while no extension page is open.
    const [a, b] = args['close-panel'].split(',').map(Number);
    await sleep(a * 1000);
    panelClosed = { from: Date.now() };
    await page.close();
    await sleep(b * 1000);
    page = await context.newPage();
    await page.goto(`chrome-extension://${id}/lab.html`);
    panelClosed.to = Date.now();
    await page.waitForFunction(() => window.__lab?.adapter !== undefined, null, { timeout: 120_000 });
    await page.evaluate((s) => window.__labStart({ spike: `${s}-resume` }), args.spike);
  }
  const lab = await pollLab(page, monitor, Number(args['limit-min']) * 60_000);
  driving = false;
  await driverLoop;
  const aborted = monitor.aborted;
  // A stopped run: what was YouTube showing (stall, ad, sign-in or bot check)?
  let stuck = null;
  const ytStuck = aborted && context.pages().find((p) => p.url().includes('youtube.com/'));
  if (ytStuck) {
    mkdirSync(join(OUT, 'shots'), { recursive: true });
    await ytStuck.screenshot({ path: join(OUT, 'shots', `${args.spike}-stuck-${Date.now()}.png`), timeout: 10_000 }).catch(() => {});
    const look = ytStuck.evaluate(() => {
      const v = document.querySelector('video');
      const mp = document.querySelector('#movie_player');
      const ps = mp?.getPlayerResponse?.()?.playabilityStatus;
      return {
        playerState: mp?.getPlayerState?.() ?? null, playability: ps && { status: ps.status, reason: ps.reason ?? null }, playerTime: mp?.getCurrentTime?.() ?? null,
        url: location.pathname, visibility: document.visibilityState, player: document.querySelector('#movie_player')?.className,
        error: document.querySelector('.ytp-error')?.textContent ?? null,
        video: v && { t: v.currentTime, paused: v.paused, seeking: v.seeking, readyState: v.readyState, networkState: v.networkState, rate: v.playbackRate, error: v.error?.message ?? null,
          buffered: [...Array(v.buffered.length).keys()].map((i) => [v.buffered.start(i), v.buffered.end(i)]) },
      };
    });
    stuck = await Promise.race([look.catch((e) => ({ error: String(e) })), sleep(10_000).then(() => ({ error: 'page did not answer' }))]);
    console.log('stuck:', JSON.stringify({ ...stuck, media }));
  }
  monitor.stop();
  await Promise.race([context.close(), sleep(15_000)]);
  await killLabChrome(PROFILE);

  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `${args.spike}-${args.video ?? 'none'}-${startedAt.replace(/[:.]/g, '-')}.json`);
  const gaps = findGaps(gpuSamples.map((s) => s.t));
  writeFileSync(
    file,
    JSON.stringify(
      {
        spike: args.spike,
        video: args.video ?? null,
        local: args.local ?? null,
        params,
        startedAt,
        extensionId: id,
        isolatedBuild: args.isolated,
        offline: args.offline,
        adapter,
        limits,
        gpuBaselineMiB: gpuSamples[0].usedMiB,
        gpuPeakMiB: Math.max(...gpuSamples.map((s) => s.usedMiB)),
        gpuSamples,
        memSamples,
        gaps,
        hosts: [...hosts].sort(),
        events: lab?.events ?? [],
        result: lab?.result ?? null,
        error: lab?.error ?? null,
        aborted,
        panelClosed,
        stuck,
        media,
      },
      null,
      1,
    ),
  );
  console.log(`${aborted ? `ABORTED (${aborted})` : (lab?.status ?? 'no state')} → ${file}`);
  if (gaps.length) console.warn(`WARNING: ${gaps.length} sampling gap(s) > 10 s (sleep/throttling?)`);
  process.exit(aborted ? 4 : lab?.status === 'done' ? 0 : 1);
}

if (existsSync(CHROME)) await main();
else throw new Error(`Chrome not found at ${CHROME}`);
