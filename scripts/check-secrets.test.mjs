import { describe, expect, it } from 'vitest';
import { blockedReason, findSecrets } from './check-secrets.mjs';

// Fake tokens are assembled at runtime so this file doesn't trip the hook itself.
const fake = (...parts) => parts.join('');

describe('findSecrets', () => {
  it('flags common token shapes', () => {
    expect(findSecrets(fake('token = "gh', 'p_', 'a'.repeat(36), '"'))).toEqual(['GitHub token']);
    expect(findSecrets(fake('hf', '_', 'b'.repeat(34)))).toEqual(['Hugging Face token']);
    expect(findSecrets(fake('AK', 'IA', 'ABCDEFGHIJKLMNOP'))).toEqual(['AWS access key']);
    expect(findSecrets(fake('-----BEGIN ', 'PRIVATE KEY-----'))).toEqual(['private key']);
  });

  it('ignores ordinary code and prose', () => {
    expect(findSecrets('const skip = 1; // ask-me about hf_ models')).toEqual([]);
    expect(findSecrets('background: #5A4FE0;')).toEqual([]);
  });
});

describe('blockedReason', () => {
  it('blocks env files, keys and media', () => {
    expect(blockedReason('.env')).not.toBeNull();
    expect(blockedReason('apps/web/.env.local')).not.toBeNull();
    expect(blockedReason('certs/site.pem')).not.toBeNull();
    expect(blockedReason('evals/clip.MP4')).not.toBeNull();
    expect(blockedReason('evals/private/lecture1.json')).not.toBeNull();
  });

  it('allows .env.example and normal files', () => {
    expect(blockedReason('.env.example')).toBeNull();
    expect(blockedReason('apps/web/app/page.tsx')).toBeNull();
    expect(blockedReason('docs/environment.md')).toBeNull();
  });
});
