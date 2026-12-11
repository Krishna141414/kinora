// Pre-commit guard: blocks staged secrets, env files and media (CLAUDE.md §4.1, §9).
// Run by .githooks/pre-commit. No dependencies, so it works on a fresh clone.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const SECRET_PATTERNS = [
  ['private key', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/],
  ['Hugging Face token', /\bhf_[A-Za-z0-9]{30,}\b/],
  ['OpenAI / Anthropic key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}/],
  ['Stripe key', /\b[rs]k_live_[A-Za-z0-9]{20,}\b/],
  ['Vercel token', /\bvercel_[A-Za-z0-9]{24,}\b/i],
];

const BLOCKED_PATHS = [
  [/(^|\/)\.env($|\.(?!example$))/, 'env file (only .env.example may be committed)'],
  [/\.(pem|key|p12|pfx)$/i, 'key/certificate file'],
  [/\.(mp4|mov|mkv|webm|mp3|wav|m4a)$/i, 'video/audio file (never commit media)'],
  [/(^|\/)evals\/private\//, 'evals/private/ is for local third-party data only'],
];

/** @returns {string[]} names of the secret kinds found in `text` */
export function findSecrets(text) {
  return SECRET_PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
}

/** @returns {string | null} why `path` may not be committed, or null if it may */
export function blockedReason(path) {
  const hit = BLOCKED_PATHS.find(([re]) => re.test(path));
  return hit ? hit[1] : null;
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function main() {
  const files = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'])
    .split('\0')
    .filter(Boolean);
  const problems = [];
  for (const file of files) {
    const reason = blockedReason(file);
    if (reason) {
      problems.push(`${file}: ${reason}`);
      continue;
    }
    const content = git(['show', `:${file}`]);
    if (content.includes('\0')) continue; // binary
    for (const kind of findSecrets(content)) problems.push(`${file}: looks like a ${kind}`);
  }
  if (problems.length > 0) {
    console.error('Commit blocked by the secrets check:\n  ' + problems.join('\n  '));
    console.error(
      'Remove these from the commit. If one is a false positive, tell Krishna before bypassing.',
    );
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
