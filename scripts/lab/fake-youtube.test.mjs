import { describe, expect, it } from 'vitest';
import { byteRange } from './fake-youtube.mjs';

describe('byteRange', () => {
  it('sends one chunk at a time from the asked start', () => {
    expect(byteRange('bytes=0-', 100, 10)).toEqual({ start: 0, end: 9 });
    expect(byteRange('bytes=95-', 100, 10)).toEqual({ start: 95, end: 99 });
    expect(byteRange('bytes=5-7', 100, 10)).toEqual({ start: 5, end: 7 });
    expect(byteRange(undefined, 5, 10)).toEqual({ start: 0, end: 4 });
  });
  it('refuses a start past the end', () => {
    expect(byteRange('bytes=100-', 100, 10)).toBeNull();
  });
});
