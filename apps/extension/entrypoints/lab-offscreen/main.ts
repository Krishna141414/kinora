// The offscreen document: where models and Listen mode run (ARCHITECTURE §11.1).
import { getAdapterReport } from '@lab-web/gpu';
import { serve } from '../../lab/rpc';

serve('off:', {
  'off:adapter': async () => ({ adapter: await getAdapterReport(), crossOriginIsolated: self.crossOriginIsolated }),
});
