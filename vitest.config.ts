import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // `npm run test:coverage` (core only, TESTING §2: ≥ 90 % lines).
    coverage: {
      provider: 'v8',
      include: ['packages/core/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/__fixtures__/**', 'packages/core/src/index.ts', '**/*.d.ts'],
      thresholds: { lines: 90 },
    },
    projects: [
      // Every project lives here (no per-package configs) so the test layout is in one place.
      { test: { name: 'core', environment: 'node', include: ['packages/core/src/**/*.test.ts'] } },
      { test: { name: 'ml', environment: 'node', include: ['packages/ml/src/**/*.test.ts'] } },
      // Inline, not apps/web/vitest.config.ts: Next type-checks every .ts in apps/web, and
      // Vercel's install has no vitest. Unit tests sit next to the code (CODE_STYLE §3);
      // Phase 5 switches UI tests to happy-dom.
      {
        test: {
          name: 'web',
          environment: 'node',
          include: ['apps/web/**/*.test.{ts,tsx}'],
          exclude: [
            ...configDefaults.exclude,
            'apps/web/e2e/**',
            'apps/web/.next/**',
            'apps/web/out/**',
          ],
        },
      },
      { test: { name: 'scripts', environment: 'node', include: ['scripts/**/*.test.mjs'] } },
      {
        test: {
          name: 'extension',
          environment: 'node',
          include: ['apps/extension/{lib,lab}/**/*.test.ts'],
        },
      },
    ],
  },
});
