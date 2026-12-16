// Lab spikes the driver can start: `npm run lab:ext -- --spike <name>`.
import { getAdapterReport } from '@lab-web/gpu';
import { callOffscreen } from './rpc';

export const spikes: Record<string, (p: Record<string, unknown>) => Promise<unknown>> = {
  /** GPU guard check: the adapter seen by the offscreen document and by the panel page. */
  gpu: async () => ({
    offscreen: await callOffscreen({ type: 'off:adapter' }),
    panel: await getAdapterReport(),
  }),
};
