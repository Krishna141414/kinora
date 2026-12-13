import { labEvent } from '../bridge';
import { getAdapterReport, requestAdapter } from '../gpu';
import type { SpikeContext } from './index';

/** Spike "gpu": only the device check. */
export async function gpu() {
  return getAdapterReport();
}

type Buf = object;
type Device = {
  createBuffer(d: { size: number; usage: number }): Buf;
  createCommandEncoder(): { clearBuffer(b: Buf): void; finish(): object };
  queue: { submit(c: object[]): void; onSubmittedWorkDone(): Promise<void> };
};

/** Spike "gpu-burn": grows GPU memory in 100 MiB steps until the driver's safety stop fires. */
export async function gpuBurn({ params }: SpikeContext) {
  const adapter = (await requestAdapter()) as unknown as {
    requestDevice(): Promise<Device>;
  } | null;
  if (!adapter) throw new Error('No WebGPU adapter');
  const device = await adapter.requestDevice();
  const maxSteps = Number(params.maxSteps ?? 70);
  const held: Buf[] = [];
  for (let i = 1; i <= maxSteps; i++) {
    // STORAGE | COPY_DST; clearing it on the GPU makes the driver really back it with memory.
    const buf = device.createBuffer({ size: 100 * 2 ** 20, usage: 0x0080 | 0x0008 });
    const enc = device.createCommandEncoder();
    enc.clearBuffer(buf);
    device.queue.submit([enc.finish()]);
    await device.queue.onSubmittedWorkDone();
    held.push(buf);
    labEvent('alloc', { mib: i * 100 });
    await new Promise((r) => setTimeout(r, 300));
  }
  return { allocatedMiB: held.length * 100 };
}
