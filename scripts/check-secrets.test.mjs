import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { blockedReason, decodeText, findSecrets } from './check-secrets.mjs';

// Fake tokens are assembled at runtime so this file doesn't trip the hook itself.
const fake = (...parts) => parts.join('');

describe('findSecrets', () => {
  it.each([
    ['GitHub token', fake('gh', 'p_', 'a'.repeat(36))],
    ['Hugging Face token', fake('hf', '_', 'b'.repeat(34))],
    ['AWS access key', fake('AK', 'IA', 'ABCDEFGHIJKLMNOP')],
    ['private key', fake('-----BEGIN ', 'PRIVATE KEY-----')],
    ['private key', fake('-----BEGIN ENCRYPTED ', 'PRIVATE KEY-----')],
    ['npm token', fake('np', 'm_', 'c'.repeat(36))],
    ['OpenAI / Anthropic key', fake('sk', '-ant-', 'd'.repeat(24))],
    ['Google API key', fake('AI', 'za', 'e'.repeat(34), '-')],
    ['Slack token', fake('xo', 'xb-', '1'.repeat(12))],
    ['Stripe key', fake('sk', '_live_', 'f'.repeat(24))],
    ['Vercel token', fake('ver', 'cel_', 'g'.repeat(24))],
  ])('flags a %s', (kind, token) => {
    expect(findSecrets(`key = "${token}"`)).toEqual([kind]);
  });

  it.each([
    ['GitHub', fake('gh', 'p_', 'a'.repeat(35))],
    ['Hugging Face', fake('hf', '_', 'b'.repeat(29))],
    ['npm', fake('np', 'm_', 'c'.repeat(35))],
    ['Google', fake('AI', 'za', 'e'.repeat(34))],
  ])('ignores a %s-shaped string one character too short', (_, token) => {
    expect(findSecrets(`key = "${token}"`)).toEqual([]);
  });

  it('ignores ordinary code and prose', () => {
    expect(findSecrets('const skip = 1; // ask-me about hf_ models')).toEqual([]);
    expect(findSecrets('background: #5A4FE0;')).toEqual([]);
  });
});

describe('blockedReason', () => {
  it.each([
    '.env',
    '.ENV',
    'apps/web/.env.local',
    'apps/web/.Env.Production',
    '.env-local',
    '.envrc',
    'config/prod.env',
    'certs/site.pem',
    'certs/site.key',
    'certs/site.p12',
    'certs/site.pfx',
    'evals/clip.MP4',
    'evals/talk.avi',
    'evals/talk.flac',
    'evals/talk.opus',
    'evals/private/lecture1.json',
    'Evals/Private/lecture1.json',
  ])('blocks %s', (path) => {
    expect(blockedReason(path)).not.toBeNull();
  });

  it.each(['.env.example', 'apps/web/app/page.tsx', 'docs/environment.md', 'evals/README.md'])(
    'allows %s',
    (path) => {
      expect(blockedReason(path)).toBeNull();
    },
  );
});

describe('decodeText', () => {
  it('reads UTF-8 text and skips binary', () => {
    expect(decodeText(Buffer.from('hello'))).toBe('hello');
    expect(decodeText(Buffer.from([0x89, 0x50, 0x00, 0x01]))).toBeNull();
  });

  it('decodes UTF-16 with a BOM so secrets in it are still found', () => {
    const token = fake('hf', '_', 'b'.repeat(34));
    const le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(token, 'utf16le')]);
    const be = Buffer.from(le.subarray(2)).swap16();
    expect(findSecrets(decodeText(le) ?? '')).toEqual(['Hugging Face token']);
    expect(findSecrets(decodeText(Buffer.concat([Buffer.from([0xfe, 0xff]), be])) ?? '')).toEqual([
      'Hugging Face token',
    ]);
  });
});

// Runs the real entry point in a throwaway repo, so a broken main() or entry guard fails here.
describe('check-secrets CLI', { timeout: 30_000 }, () => {
  const script = resolve('scripts/check-secrets.mjs');
  let dir = '';

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = '';
  });

  function repoWith(files) {
    dir = mkdtempSync(join(tmpdir(), 'kinora-secrets-'));
    execFileSync('git', ['init', '-q'], { cwd: dir, stdio: 'ignore' });
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    execFileSync('git', ['add', '.'], { cwd: dir, stdio: 'ignore' });
  }

  const run = (...args) =>
    spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });

  it('passes clean staged files', () => {
    repoWith({ 'a.ts': 'export const a = 1;\n' });
    expect(run().status).toBe(0);
  });

  it('blocks a staged env file', () => {
    repoWith({ '.env': 'X=1\n' });
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('.env: env file');
  });

  it('--all catches a secret in a UTF-16 file', () => {
    const token = fake('hf', '_', 'b'.repeat(34));
    repoWith({
      'notes.txt': Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(token, 'utf16le')]),
    });
    const result = run('--all');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('notes.txt: looks like a Hugging Face token');
  });
});
