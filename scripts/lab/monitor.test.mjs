import { describe, expect, it } from 'vitest';
import { findGaps, isNvidiaAdapter, overLimit, parseNvidiaSmiLine } from './monitor.mjs';

const adapter = (over) => ({
  vendor: '',
  architecture: '',
  device: '',
  description: '',
  isFallbackAdapter: false,
  shaderF16: true,
  maxBufferSize: 0,
  maxStorageBufferBindingSize: 0,
  deviceMemory: null,
  hardwareConcurrency: 8,
  ...over,
});

describe('isNvidiaAdapter', () => {
  it('accepts an NVIDIA vendor', () => {
    expect(isNvidiaAdapter(adapter({ vendor: 'nvidia' }))).toBe(true);
  });
  it('rejects Intel', () => {
    expect(isNvidiaAdapter(adapter({ vendor: 'intel' }))).toBe(false);
  });
  it('rejects a blank adapter (Chrome can hide adapter info)', () => {
    expect(isNvidiaAdapter(adapter({}))).toBe(false);
  });
  it('accepts NVIDIA named only in the description', () => {
    expect(isNvidiaAdapter(adapter({ description: 'NVIDIA GeForce RTX 5060 Laptop GPU' }))).toBe(
      true,
    );
  });
  it('rejects a missing adapter (no WebGPU)', () => {
    expect(isNvidiaAdapter(null)).toBe(false);
  });
});

describe('parseNvidiaSmiLine', () => {
  it('reads memory and utilisation from a csv,noheader line', () => {
    const s = parseNvidiaSmiLine('2026/12/13 16:20:01.123, 4120, 87');
    expect(s).toMatchObject({ usedMiB: 4120, util: 87 });
    expect(s.t).toBe(new Date(2026, 11, 13, 16, 20, 1, 123).getTime());
  });
  it('reads the GPU temperature when the query asks for it', () => {
    expect(parseNvidiaSmiLine('2026/12/16 18:00:00.000, 2048, 40, 67')).toMatchObject({ tempC: 67 });
    expect(parseNvidiaSmiLine('2026/12/16 18:00:00.000, 2048, 40').tempC).toBeUndefined();
  });
});

describe('overLimit', () => {
  it('stops on GPU memory above 7,600 MiB', () => {
    expect(overLimit({ usedMiB: 7601 })).toContain('GPU');
  });
  it('stops on Chrome private memory above 10,240 MB', () => {
    expect(overLimit({ privateMB: 10241 })).toContain('RAM');
  });
  it('stops when Chrome spills over 4,096 MB of GPU memory into shared system RAM', () => {
    expect(overLimit({ sharedMB: 4097 })).toContain('shared');
  });
  it('allows values exactly at the limits', () => {
    expect(overLimit({ usedMiB: 7600, privateMB: 10240, sharedMB: 4096 })).toBeNull();
  });
});

describe('findGaps', () => {
  it('returns the index before each gap longer than 10 s', () => {
    expect(findGaps([0, 1000, 12500, 13500])).toEqual([1]);
  });
});
