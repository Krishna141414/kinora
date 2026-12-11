import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Fully static: no server, no API routes (ARCHITECTURE §3).
  output: 'export',
  images: { unoptimized: true },
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@kinora/core', '@kinora/ml'],
  // CLAUDE.md is the one rulebook, and upgrades are pinned per phase: no generated AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
