// The lab panel. scripts/lab/ext.mjs also opens it as a tab and drives it through window.__lab
// (the same contract as the website /lab: apps/web/app/lab/bridge.ts).
import { lab, labDone, labEvent, labFail } from '@lab-web/bridge';
import { getAdapterReport } from '@lab-web/gpu';
import { mountSession } from '../../lab/session';
import { callOffscreen } from '../../lab/rpc';
import { spikes } from '../../lab/spikes';

type OffAdapter = { adapter: Awaited<ReturnType<typeof getAdapterReport>>; crossOriginIsolated: boolean };

// X5: opened as a small popup, this page only times its own frames (another window's smoothness).
if (new URLSearchParams(location.search).has('jank')) {
  const ch = new BroadcastChannel('kinora-jank');
  const j = { frames: 0, over50: 0, maxMs: 0 };
  let last = performance.now();
  const tick = (t: number) => {
    const d = t - last;
    last = t;
    j.frames++;
    if (d > 50) j.over50++;
    j.maxMs = Math.max(j.maxMs, Math.round(d));
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  setInterval(() => ch.postMessage(j), 1000);
  document.body.textContent = 'Kinora lab: timing this window';
  throw new Error('jank meter only'); // stop here: no lab controls in the popup
}
const state = lab();
// Download progress from whichever context loads a model (lab/ort-env.ts).
new BroadcastChannel('kinora-lab-downloads').onmessage = (e: MessageEvent<Record<string, unknown>>) => labEvent('download', e.data);
void mountSession(document.getElementById('app')!);
// The driver's `--clip` goes here (X2 model runs).
const clip = Object.assign(document.createElement('input'), { type: 'file', hidden: true });
clip.dataset.lab = 'clip';
document.body.append(clip);
window.__labStart = (params) => {
  const run = spikes[String(params.spike)];
  if (!run) return labFail(`unknown spike ${String(params.spike)}`);
  state.status = 'running';
  run(params).then(labDone, labFail);
};

// GPU guard input: the offscreen document's adapter (where the models run).
void (async () => {
  try {
    const off = await callOffscreen<OffAdapter>({ type: 'off:adapter' });
    labEvent('offscreen', { crossOriginIsolated: off.crossOriginIsolated });
    state.adapter = off.adapter;
  } catch (e) {
    labFail(e);
    state.adapter = null;
  }
})();
