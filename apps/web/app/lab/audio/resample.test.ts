import { describe, expect, it } from 'vitest';
import { downmix, resample } from './resample';

const sine = (hz: number, rate: number, sec = 1) =>
  Float32Array.from({ length: rate * sec }, (_, i) => Math.sin((2 * Math.PI * hz * i) / rate));
const rms = (x: Float32Array, skip = 200) => {
  let s = 0;
  for (let i = skip; i < x.length - skip; i++) s += x[i]! ** 2;
  return Math.sqrt(s / (x.length - 2 * skip));
};

describe('resample', () => {
  it('keeps a 1 kHz tone when going 48 kHz → 16 kHz', () => {
    const x = sine(1000, 48000);
    const y = resample(x, 48000, 16000);
    expect(Math.abs(y.length - 16000)).toBeLessThanOrEqual(1);
    expect(rms(y) / rms(x)).toBeGreaterThan(0.98);
    expect(rms(y) / rms(x)).toBeLessThan(1.02);
  });
  it('removes a 12 kHz tone instead of aliasing it down', () => {
    expect(rms(resample(sine(12000, 48000), 48000, 16000))).toBeLessThan(0.05);
  });
  it('handles a non-integer ratio (44.1 kHz) with the right length', () => {
    expect(Math.abs(resample(sine(1000, 44100), 44100, 16000).length - 16000)).toBeLessThanOrEqual(
      1,
    );
  });
});

describe('downmix', () => {
  it('averages channels', () => {
    expect([...downmix([Float32Array.of(1, 0), Float32Array.of(0, 1)])]).toEqual([0.5, 0.5]);
  });
});
