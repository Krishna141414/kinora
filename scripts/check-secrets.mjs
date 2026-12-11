// Secrets guard: blocks secrets, env files and media (CLAUDE.md §4.1, §9).
// Pre-commit (.githooks/pre-commit) scans staged files; CI runs `--all` over every tracked file,
// so a skipped hook (--no-verify, --ignore-scripts, web edits) is still caught before merge.
// No dependencies, so it works on a fresh clone.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const SECRET_PATTERNS = [
  ['private key', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/],
  ['Hugging Face token', /\bhf_[A-Za-z0-9]{30,}\b/],
  ['npm token', /\bnpm_[A-Za-z0-9]{36,}\b/],
  ['OpenAI / Anthropic key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}/],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}/],
  ['Stripe key', /\b[rs]k_live_[A-Za-z0-9]{20,}\b/],
  ['Vercel token', /\bvercel_[A-Za-z0-9]{24,}\b/i],
];

const BLOCKED_PATHS = [
  [/\.(pem|key|p12|pfx)$/i, 'key/certificate file'],
  [
    /\.(mp4|m4v|mov|mkv|webm|avi|mp3|wav|m4a|aac|flac|ogg|opus)$/i,
    'video/audio file (never commit media)',
  ],
  [/(^|\/)evals\/private\//i, 'evals/private/ is for local third-party data only'],
];

/** @returns {string[]} names of the secret kinds found in `text` */
export function findSecrets(text) {
  return SECRET_PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
}

/** @returns {string | null} why `path` may not be committed, or null if it may */
export function blockedReason(path) {
  // Windows file names are case-insensitive, so compare lower-case.
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  if ((name.startsWith('.env') || name.endsWith('.env')) && name !== '.env.example') {
    return 'env file (only .env.example may be committed)';
  }
  const hit = BLOCKED_PATHS.find(([re]) => re.test(path));
  return hit ? hit[1] : null;
}

/** @returns {string | null} the text of a file, or null if it is binary */
export function decodeText(buf) {
  // UTF-16 (Windows PowerShell 5.1's default) is full of NUL bytes but is still text.
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  if (buf.includes(0)) return null;
  return buf.toString('utf8');
}

function git(args) {
  return execFileSync('git', args, { maxBuffer: 64 * 1024 * 1024 });
}

function main() {
  const all = process.argv.includes('--all');
  const list = all
    ? ['ls-files', '-z']
    : ['diff', '--cached', '--name-only', '--diff-filter=ACMRT', '-z'];
  const files = git(list).toString('utf8').split('\0').filter(Boolean);
  const problems = [];
  for (const file of files) {
    const reason = blockedReason(file);
    if (reason) {
      problems.push(`${file}: ${reason}`);
      continue;
    }
    let text;
    try {
      text = decodeText(git(['show', `:${file}`]));
    } catch (error) {
      // Fail closed with a readable reason (too big, submodule, unreadable blob).
      problems.push(`${file}: could not be scanned (${String(error.message).split('\n')[0]})`);
      continue;
    }
    if (text === null) continue; // binary
    for (const kind of findSecrets(text)) problems.push(`${file}: looks like a ${kind}`);
  }
  if (problems.length > 0) {
    console.error('Blocked by the secrets check:\n  ' + problems.join('\n  '));
    console.error(
      'Remove these from the commit. If one is a false positive, tell Krishna before bypassing.',
    );
    process.exit(1);
  }
  if (all) console.log(`Secrets check: ${files.length} tracked files clean.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
