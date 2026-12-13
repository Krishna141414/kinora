# DECISIONS — Kinora

Every real decision: date, what, why, alternatives. Newest at the bottom of each section.

## Seeded from ARCHITECTURE §18 (made before the build started)

| Decision | Why | Alternatives |
|---|---|---|
| In-browser AI, no backend | ₹0 at any scale, private | Server inference (costs grow with users, content leaves the device) |
| Static export on Vercel | Free, previews, rollback | Server-rendered Next.js (needs a server, nothing to render) |
| Orama hybrid + phonetic key | Hinglish spelling + meaning in one engine | Separate keyword and vector engines |
| Spans + depth labels instead of single hits | Users want every explanation, not the first keyword | Single best match |
| CLIP on changed frames only | Picture search at low cost | Every sampled frame |
| pdf-lib for slides, print for revision sheet | Devanagari shaping | pdf-lib for both (breaks Devanagari) |
| Packs rebuild the index on import | Never deserialize untrusted index data | Ship the Orama snapshot inside Packs |
| One embedding model across tiers | Index compatibility | Per-tier models (would need re-embedding) |
| COOP/COEP off by default | Keeps the YouTube embed working (SECURITY §3.3) | On (multi-threaded WASM, breaks the embed) |

## Phase 0

| Date | Decision | Why | Alternatives |
|---|---|---|---|
| 2026-12-10 | **D1:** Lumen (yellow) is only for found moments. The processed part of the timeline (feature 10) and the Fix-a-word underline (feature 13) use a soft Iris tint. → DESIGN_SYSTEM §8.2 | Lumen keeps one meaning: "found it" | Lumen everywhere (dilutes the signal) |
| 2026-12-10 | **D2:** Workspace panel 400 px at 1024–1279, 440 px at 1280–1439, 480 px from 1440. → DESIGN_SYSTEM §8.1 | The old "440–480" range was ambiguous | A fluid width (harder to screenshot-test) |
| 2026-12-10 | **D3:** ARCHITECTURE §12 points to DESIGN_SYSTEM §8.3 for phone layouts | §7 is Motion; it was a wrong reference | — |
| 2026-12-10 | **D4:** `next-themes` keeps the theme in localStorage; reduce motion and reduce transparency are copied to localStorage for a pre-paint read; Dexie `settings` stays the main record. Exact keys in Phase 5. → DATABASE §2.1, DESIGN_SYSTEM §13 | No flash of the wrong theme or of glass/motion before Dexie opens | Read Dexie before paint (async, causes a flash) |
| 2026-12-10 | **Spike A device check:** request the WebGPU adapter with `powerPreference: 'high-performance'`, log the GPU it reports, and show a tip if it looks like an integrated GPU on a laptop that also has a dedicated one. → ARCHITECTURE §6.2, BUILD_PROMPT Phase 1, PRD F-03 | Laptops like the RTX 5060 one can hand Chrome the integrated GPU, making Accurate mode slow | Trust the default adapter |
| 2026-12-10 | **LICENSE:** MIT, copyright holder "Krishna Kushwah" | Krishna's choice | — |
| 2026-12-10 | **Secrets pre-commit check:** `scripts/check-secrets.mjs` run by `.githooks/pre-commit`, enabled through `core.hooksPath` by the `prepare` script. No new dependency. Blocks token shapes, env files, keys, media and `evals/private/` | Catches mistakes before they reach a public repo | husky + secretlint (two new dependencies) |
| 2026-12-10 | **Branch protection** on `main` only after CI has run once on the Phase 0 PR | GitHub can only require a check it has seen | Turn it on first (the required check can't be selected yet) |
| 2026-12-10 | **Placeholder scripts** (`eval`, `eval:report`, `eval:check`, `test:smoke`, `brand:export`, `build:sample`) exit with an error naming the phase that adds them. `test:e2e` does the same (Phase 5) | A script that silently "passes" would hide missing work | Leave them out of `package.json` |
| 2026-12-11 | **D5: High-contrast solid glass fallback.** `prefers-contrast: more` turns glass solid with a visible ≥ 3:1 edge; `forced-colors: active` uses system colours (`Canvas` / `CanvasText`). Every fallback also resets `-webkit-backdrop-filter`, and the over-video variant stays dark when solid. Added a small high-contrast screenshot set. → DESIGN_SYSTEM §6.1, TESTING §6.1 | Safari ignores `prefers-reduced-transparency`, so contrast settings must work on their own; research #14. The `-webkit` reset and the over-video fix close two gaps in the old fallback: Safari kept blurring under the in-app setting, and over-video text would have been light on white in the light theme | Keep only the reduced-transparency fallback |
| 2026-12-11 | **TypeScript pinned to 5.9.3** (not 7.x) | `eslint-config-next` 16.5.1 supports TypeScript `>=4.8.4 <6.1.0`, and `create-next-app` 16.5.1 templates TypeScript 5 | 6.0.x (allowed, but not what Next tests against); 7.x (outside the supported range) |
| 2026-12-11 | **Tailwind via `@tailwindcss/turbopack`** (as `create-next-app` 16.5.1 sets it up) instead of the PostCSS plugin | It's Tailwind's own plugin for Next's default bundler; CLAUDE.md §7 allows "its PostCSS/Vite plugin as the docs say" | `@tailwindcss/postcss` |
| 2026-12-11 | **`next dev` may not write `AGENTS.md`** (`agentRules: false`, `experimental.agentUpgrade: false`) | CLAUDE.md is the one rulebook; the upgrade nudges clash with "no major upgrades mid-phase" (CLAUDE.md §4.2); the file kept dirtying the tree | Commit the generated file |
| 2026-12-11 | **One root ESLint flat config** with boundaries (`no-restricted-imports`), `react/no-danger`, extra jsx-a11y rules and a no-colour-literal rule for `apps/web/components/**`. Cache Components and React Compiler are off | One place for all lint rules; Cache Components targets server rendering, which a static export doesn't use | Per-package configs |
| 2026-12-11 | **shadcn init:** Radix base, `radix-nova` style, neutral placeholder palette (replaced by Iris & Lumen tokens in Phase 5, DESIGN_SYSTEM §3.6). The CLI added `cn` (shadcn's own replacement for clsx + tailwind-merge, `github.com/shadcn-ui/cn`) and `shadcn` (for `shadcn/tailwind.css`); both kept under CLAUDE.md §7 "whatever the shadcn CLI adds". All versions pinned exactly, and `.mcp.json` pins `shadcn@4.24.1` instead of `@latest` | Follows the CLI's current defaults; pinning keeps installs reproducible (CLAUDE.md §4.2 rule 8) | Base UI base; keep `@latest` in `.mcp.json` |
| 2026-12-11 | **Early eval gate (option B):** at the end of Phase 3, a TypeScript-only `evals/run-search-eval.ts` + ~15 labelled questions on the Phase 1 test clips + an early `evals/baseline.json`, so `npm run eval:check` works from Phase 4. Phase 17 still builds the full ~70-question set, Python report, ablations and WER, and replaces the baseline. → BUILD_PROMPT Phase 3 + 17, TESTING §8.1a/§8.5/§8.6, CLAUDE.md §4.2 rule 5, `eval`/`eval:check` placeholders now name Phase 3 | CLAUDE.md §4.2 rule 5 required `eval:check` on every search change, but the script only arrived in Phase 17, so Phases 2–16 (where ranking and depth labels get tuned) had no regression gate. Cost: ~half a day + ~1 hour of Krishna's labelling | A: gate starts at Phase 17, per-phase "Done when" checks only until then |
| 2026-12-11 | **Workspace deps use `file:` paths** (`"@kinora/core": "file:../../packages/core"`), not `"*"`. Package names stay `@kinora/*` as the docs name them | `@kinora/core` is a live public npm package owned by an unrelated third party (found in the PR #1 review). Today's installs are workspace-aware and link locally (lockfile `link: true`, Vercel installs from the root), but any non-workspace install would fetch their code. `file:` specs never hit the registry | Rename to a scope we own (touches every doc); keep `*` and rely on workspaces |
| 2026-12-11 | **Secrets check runs in CI too** (`node scripts/check-secrets.mjs --all`, first step after setup-node) | The pre-commit hook is skipped by `--no-verify`, `npm install --ignore-scripts`, GitHub web edits and bot commits; this repo is public | gitleaks action (new dependency; ours already has tests) |
| 2026-12-11 | **Production domain `usekinora.vercel.app`**; Vercel's auto-assigned `kinora-lake.vercel.app` kept as an alias | Krishna's pick. `kinora.vercel.app` and `kinora-app.vercel.app` were taken; `usekinora`, `getkinora`, `kinora-search`, `kinoraapp` looked free | `getkinora`, `kinora-search`, `kinoraapp` |
| 2026-12-11 | **GitHub Actions pinned to commit SHAs** (`checkout` v7.0.1, `setup-node` v7.2.0, tag in a comment); Vitest projects all in the root config; root `shadcn` devDependency dropped (hoisted from `apps/web`) | Tags can move, SHAs can't (public repo, supply chain); one place for the test layout; one declaration per dependency. PR #1 review advisories, approved by Krishna | Keep `@v7` tags; per-package Vitest configs |

## Phase 1

| Date | Decision | Why | Alternatives |
|---|---|---|---|
| 2026-12-13 | **`npm test` runs `scripts/vitest.mjs`**, which starts Vitest with an upper-case drive letter in both the bin path and the cwd | The Phase 0 "flake" was deterministic: with a `d:\…` cwd, npm/npx build the bin path as `d:\…\vitest.mjs`, so the test worker loads the runner from `file:///d:/…`, while Vite resolves the test file's `import 'vitest'` from the upper-cased root (`file:///D:/…`). Node keeps two module instances and `describe` hits the one with no collector (`reading 'config'`). Repro: spawn vitest with cwd `d:\projects\Kinora` → 10/10 fail; `D:\` → 0/10. Fixing it in `vitest.config.ts` (`process.chdir`) doesn't work: the bin path is fixed before the config loads | `process.chdir` in the config (tried, no effect); always open the folder as `D:\` (fragile); wait for an upstream Vitest fix |
