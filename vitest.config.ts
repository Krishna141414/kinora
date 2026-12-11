import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'packages/*',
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
    ],
  },
});
