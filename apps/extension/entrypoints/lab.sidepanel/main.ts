// The lab panel. scripts/lab/ext.mjs also opens it as a tab and drives it through window.__lab
// (the same contract as the website /lab: apps/web/app/lab/bridge.ts).
import { lab, labDone, labEvent, labFail } from '@lab-web/bridge';
import { getAdapterReport } from '@lab-web/gpu';
import { mountManualX1 } from '../../lab/manual-x1';
import { callOffscreen } from '../../lab/rpc';
import { spikes } from '../../lab/spikes';

type OffAdapter = { adapter: Awaited<ReturnType<typeof getAdapterReport>>; crossOriginIsolated: boolean };

const state = lab();
mountManualX1(document.getElementById('app')!);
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
