import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'ml',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
