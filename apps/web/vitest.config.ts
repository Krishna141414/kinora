import { defineConfig } from 'vitest/config';

// Unit tests sit next to the code (CODE_STYLE §3). Phase 5 switches UI tests to happy-dom.
export default defineConfig({
  test: {
    name: 'web',
    environment: 'node',
    include: ['**/*.test.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**', '.next/**', 'out/**'],
  },
});
