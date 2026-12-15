import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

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

// Dev-only spike lab (Phase 1): `page.lab.tsx` files are routes only under `next dev`, so
// /lab never reaches the static export. LAB_ISOLATED=1 adds COOP/COEP for the
// multi-threaded WASM test (SECURITY §3.3); production headers live in vercel.json.
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return nextConfig;
  return {
    ...nextConfig,
    pageExtensions: ['tsx', 'ts', 'jsx', 'js', 'lab.tsx'],
    ...(process.env.LAB_ISOLATED === '1' && {
      headers: async () => [
        {
          source: '/:path*',
          headers: [
            { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
            { key: 'Cross-Origin-Embedder-Policy', value: 'credentialless' },
          ],
        },
      ],
    }),
  };
}
