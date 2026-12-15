// Starts Vitest with an upper-case Windows drive letter (`npm test` runs this).
// With a `d:\…` cwd (VS Code opens folders that way) the test workers load vitest from
// file:///d:/… while test files import it from file:///D:/…: two copies, and every suite
// fails with "Cannot read properties of undefined (reading 'config')". Root cause and
// repro: docs/DECISIONS.md (Phase 1). No-op on Linux/macOS.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const upperDrive = (p) => p.replace(/^[a-z]:/, (d) => d.toUpperCase());
const bin = upperDrive(
  fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url)),
);

const run = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], {
  cwd: upperDrive(process.cwd()),
  stdio: 'inherit',
});
if (run.error) throw run.error;
process.exit(run.status ?? 1);
