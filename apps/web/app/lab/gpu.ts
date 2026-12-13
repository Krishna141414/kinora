// Spike A device check (ARCHITECTURE §6.2): what the browser's WebGPU adapter really is.
export type AdapterReport = {
  vendor: string;
  architecture: string;
  device: string;
  description: string;
  isFallbackAdapter: boolean;
  shaderF16: boolean;
  maxBufferSize: number;
  maxStorageBufferBindingSize: number;
  deviceMemory: number | null;
  hardwareConcurrency: number;
};

type GpuAdapterLike = {
  info?: { vendor?: string; architecture?: string; device?: string; description?: string };
  isFallbackAdapter?: boolean;
  features: { has(name: string): boolean };
  limits: { maxBufferSize: number; maxStorageBufferBindingSize: number };
};

export async function requestAdapter(): Promise<GpuAdapterLike | null> {
  const gpu = (
    navigator as Navigator & {
      gpu?: { requestAdapter(o: object): Promise<GpuAdapterLike | null> };
    }
  ).gpu;
  return gpu ? gpu.requestAdapter({ powerPreference: 'high-performance' }) : null;
}

export async function getAdapterReport(): Promise<AdapterReport | null> {
  const a = await requestAdapter();
  if (!a) return null;
  const info = a.info ?? {};
  return {
    vendor: info.vendor ?? '',
    architecture: info.architecture ?? '',
    device: info.device ?? '',
    description: info.description ?? '',
    isFallbackAdapter: a.isFallbackAdapter ?? false,
    shaderF16: a.features.has('shader-f16'),
    maxBufferSize: a.limits.maxBufferSize,
    maxStorageBufferBindingSize: a.limits.maxStorageBufferBindingSize,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
    hardwareConcurrency: navigator.hardwareConcurrency,
  };
}

/** ARCHITECTURE §6.2 tip: the browser got an integrated GPU (laptops often also have a dedicated one). */
export function looksIntegrated(r: AdapterReport | null): boolean {
  return !!r && /intel|uhd|iris|radeon\(tm\) graphics/i.test(`${r.vendor} ${r.description}`);
}
