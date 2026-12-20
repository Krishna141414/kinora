import { describe, expect, it } from 'vitest';
import { pollLab } from './chrome.mjs';

const page = (status) => ({ evaluate: async () => ({ status, n: 0, events: [] }) });

describe('pollLab', () => {
  it('returns a finished run without touching the monitor', async () => {
    const monitor = { aborted: null };
    expect((await pollLab(page('done'), monitor, 1000)).status).toBe('done');
    expect(monitor.aborted).toBeNull();
  });
  it('stops a run that never finishes at the time limit', async () => {
    const monitor = { aborted: null };
    await pollLab(page('running'), monitor, 50);
    expect(monitor.aborted).toMatch(/time limit/);
  });
});
