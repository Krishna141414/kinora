// Spike registry. Each spike loads its heavy libraries lazily, so a page load only pays for its own.
export type SpikeContext = { file: File | null; params: Record<string, unknown> };
export type Spike = (ctx: SpikeContext) => Promise<unknown>;

export const spikes: Record<string, () => Promise<Spike>> = {
  gpu: async () => (await import('./gpu')).gpu,
  'gpu-burn': async () => (await import('./gpu')).gpuBurn,
};
