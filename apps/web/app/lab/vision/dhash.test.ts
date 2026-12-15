import { describe, expect, it } from 'vitest';
import { dHash64, hamming, meanAbsDiff, toGray64x36 } from './dhash';

// 64×36 grayscale frames (ARCHITECTURE §5.4 downscale size).
const frame = (f: (x: number, y: number) => number) =>
  Uint8Array.from({ length: 64 * 36 }, (_, i) => f(i % 64, Math.floor(i / 64)));

describe('dHash64', () => {
  it('is 0 for a flat frame', () => {
    expect(dHash64(frame(() => 128))).toBe(0n);
  });
  it('flips every bit for a mirrored horizontal gradient', () => {
    const a = dHash64(frame((x) => x * 4));
    const b = dHash64(frame((x) => 255 - x * 4));
    expect(hamming(a, b)).toBe(64);
  });
});

describe('meanAbsDiff', () => {
  it('is 0 for identical frames and 10 for a uniform +10 shift', () => {
    const a = frame((x, y) => (x + y) % 200);
    expect(meanAbsDiff(a, a)).toBe(0);
    expect(
      meanAbsDiff(
        a,
        a.map((v) => v + 10),
      ),
    ).toBe(10);
  });
});

describe('toGray64x36', () => {
  it('turns RGBA into one luma byte per pixel', () => {
    const rgba = new Uint8ClampedArray(64 * 36 * 4);
    for (let i = 0; i < rgba.length; i += 4) rgba.set([255, 0, 0, 255], i);
    const g = toGray64x36({ data: rgba, width: 64, height: 36 });
    expect(g).toHaveLength(64 * 36);
    expect(g[0]).toBe(76); // Rec. 601: 0.299 × 255
  });
});
