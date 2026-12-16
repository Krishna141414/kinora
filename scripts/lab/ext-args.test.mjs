import { describe, expect, it } from 'vitest';
import { labArgs } from './chrome.mjs';

describe('labArgs', () => {
  it('always allows loading the unpacked build over the DevTools pipe', () => {
    const a = labArgs({ listen: false });
    expect(a).toContain('--enable-unsafe-extension-debugging');
    expect(a.some((x) => x.startsWith('--auto-accept-this-tab-capture'))).toBe(false);
  });
  it('adds the tab-capture test flags only for automated Listen runs', () => {
    const a = labArgs({ listen: true, extensionId: 'abc' });
    expect(a).toContain('--auto-accept-this-tab-capture');
    expect(a).toContain('--allowlisted-extension-id=abc');
  });
  it('refuses Listen flags without the extension id', () => {
    expect(() => labArgs({ listen: true })).toThrow(/extension id/);
  });
});
