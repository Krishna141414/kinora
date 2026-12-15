// Spike registry. Each spike loads its heavy libraries lazily, so a page load only pays for its own.
export type SpikeContext = { file: File | null; params: Record<string, unknown> };
export type Spike = (ctx: SpikeContext) => Promise<unknown>;

export const spikes: Record<string, () => Promise<Spike>> = {
  gpu: async () => (await import('./gpu')).gpu,
  'gpu-burn': async () => (await import('./gpu')).gpuBurn,
  asr: async () => (await import('./asr')).asr,
  vad: async () => (await import('./vad')).vad,
  pipeline: async () => (await import('./pipeline')).pipeline,
  tracks: async () => (await import('./tracks')).tracks,
  codecs: async () => (await import('./codecs')).codecs,
  frames: async () => (await import('./frames')).frames,
  ocr: async () => (await import('./ocr')).ocr,
  clip: async () => (await import('./clip')).clip,
  fallbacks: async () => (await import('./fallbacks')).fallbacks,
  pdf: async () => (await import('./pdf')).pdf,
  embed: async () => (await import('./embed')).embed,
  search: async () => (await import('./search')).search,
  storage: async () => (await import('./storage')).storage,
};
