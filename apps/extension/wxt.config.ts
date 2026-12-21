import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'wxt';

// Release builds keep only non-lab entrypoints (Phase X spikes never ship); `check-no-lab.mjs` verifies.
const entrypointNames = readdirSync(resolve(import.meta.dirname, 'entrypoints')).map((f) =>
  f.replace(/\/index\.html$/, '').replace(/(\.content)?\.(ts|html)$/, '').replace(/\.sidepanel$/, ''),
);
const isProduction = process.argv.includes('build') && !process.argv.includes('development');

export default defineConfig({
  // Krishna's guided session gets its own folder, so later lab builds can't change the copy he loaded.
  ...(process.env.WXT_LAB_SESSION === '1' && { outDirTemplate: 'session-mv{{manifestVersion}}' }),
  webExt: { disabled: true }, // branded Chrome ignores --load-extension; scripts/lab/ext.mjs loads the build
  ...(isProduction && { filterEntrypoints: entrypointNames.filter((n) => !n.startsWith('lab')) }),
  alias: {
    '@lab-web': resolve(import.meta.dirname, '../web/app/lab'),
    // Orama's persistence plugin imports dpack, whose main entry pulls in Node streams; dpack ships
    // a browser entry without them (found in Phase X: the lab page failed to load).
    dpack: resolve(import.meta.dirname, '../../node_modules/dpack/browser.js'),
  },
  manifest: ({ mode }) => ({
    name: mode === 'development' ? 'Kinora (lab)' : 'Kinora',
    description: 'Search inside YouTube lectures and jump to any moment.',
    minimum_chrome_version: '116',
    // Automated Listen runs (LAB_LISTEN=1) grant tabCapture up front; every other build keeps it optional.
    // X6: LAB_UNLIMITED=1 measures what unlimitedStorage changes (quota, persistence).
    permissions: [
      'sidePanel',
      'storage',
      'offscreen',
      ...(process.env.LAB_LISTEN === '1' ? ['tabCapture'] : []),
      ...(mode === 'development' ? ['system.cpu'] : []), // lab load checks; never in a release build
      // Approved 2026-12-21 for release; lab builds keep it off unless LAB_UNLIMITED=1 (X6 compares both).
      ...(mode !== 'development' || process.env.LAB_UNLIMITED === '1' ? ['unlimitedStorage'] : []),
    ],
    optional_permissions: ['tabCapture'],
    host_permissions: ['https://www.youtube.com/*'],
    action: {},
    commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+K' } } },
    content_security_policy: {
      extension_pages:
        "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'; connect-src 'self' https://huggingface.co https://*.hf.co",
    },
    ...(mode === 'development' && {
      // The MAIN-world caption hook the lab content script injects into YouTube.
      web_accessible_resources: [{ resources: ['lab-hook.js'], matches: ['https://www.youtube.com/*'] }],
    }),
    ...(process.env.LAB_ISOLATED === '1' && {
      cross_origin_embedder_policy: { value: 'require-corp' },
      cross_origin_opener_policy: { value: 'same-origin' },
    }),
  }),
});
