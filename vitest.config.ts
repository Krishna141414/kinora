import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Phase 0 has no tests in core/ml yet; Phase 2 adds them test-first.
    passWithNoTests: true,
    projects: [
      'packages/*',
      { test: { name: 'scripts', environment: 'node', include: ['scripts/**/*.test.mjs'] } },
    ],
  },
});
