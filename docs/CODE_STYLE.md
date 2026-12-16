# CODE STYLE — Kinora

> **Skills for this file**
> - **Karpathy Skills** — read before you edit, small surgical diffs, no drive-by refactors, verify after every change.
> - **Matt Pocock skills** — strict TypeScript, discriminated unions, zod at boundaries, inference over annotation.
> - **Addy Osmani agent skills** — production habits: performance, loading strategy, error handling.
> - **Ponytail** — lean code **only where allowed** (§13). OFF for all frontend design work.
> - **GStack `/review`** — every PR is reviewed against this file.

---

## 1. Toolchain
- **Node 26 LTS** (`.nvmrc`), npm workspaces, ESM everywhere.
- **TypeScript strict** in `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `isolatedModules`.
- **Prettier**: `printWidth 100`, `singleQuote`, `trailingComma: 'all'`, `semi: true`.
- **ESLint**: Next.js config (website only) + jsx-a11y + `react/no-danger` (only exception: `CodeBlock`) + `no-restricted-imports` for package boundaries (§2) + a rule banning colour literals in `apps/web/components/**`, `apps/web/app/**`, `packages/ui/src/**` and `apps/extension/**` (tokens live only in `packages/ui/styles/`).
- `.gitattributes`: `* text=auto eol=lf`. Scripts are Node scripts (`tsx`), never bash-only — Krishna is on Windows.

---

## 2. Where code goes
| Code | Place | May import |
|---|---|---|
| Pure logic (parse incl. YouTube captions, phonetic, segment, topics, search, moments, vocab, export, pack schema, sanitisers) | `packages/core/src/**` | nothing else in the repo; no DOM, no React |
| Models, workers, pipelines | `packages/ml/src/**` | `@kinora/core` |
| DB schema + repositories | `packages/db/src/**` (the only place Dexie is imported) | `@kinora/core`, Dexie |
| Shared UI: the Kinora panel, shadcn components, Play all controller, `PlayerAdapter` type, stores | `packages/ui/src/**` | `@kinora/core`, React, Motion, UI libraries. **Never** `@kinora/ml`, `@kinora/db`, Dexie, Transformers.js, Next or `chrome.*` |
| Logo | `packages/ui/src/brand/**` only | tokens |
| Tokens (colour, glass, motion, fonts) | `packages/ui/styles/**` | — |
| User-facing strings | `packages/ui/src/copy.ts` (one place, easy to Humanize; app-only strings in each app's `copy.ts`) | — |
| Website routes and screens | `apps/web/app/**`, `apps/web/components/**` | all packages |
| Website players | `apps/web/lib/player/**` | `@kinora/ui` (types) |
| Extension | `apps/extension/**` (entrypoints, messaging, caption adapter, page player) | all packages; `chrome.*`/WXT APIs only here |

**The panel talks only through interfaces.** Each app passes the panel a `PanelServices` object (search, lecture data, corrections, Packs, settings, Report) and a `PlayerAdapter`; the website implements them over its workers and `packages/db`, the extension over messages to its offscreen document and content script. That is what keeps one panel working on both surfaces, and it makes the panel testable with fakes. `apps/web` and `apps/extension` never import each other.

---

## 3. Naming
- Files: `kebab-case.ts`; React components `PascalCase.tsx`; workers `*.worker.ts`; tests next to code `*.test.ts(x)`; e2e in `apps/web/e2e/*.spec.ts` and `apps/extension/e2e/*.spec.ts`.
- Types/interfaces `PascalCase`; functions/vars `camelCase`; constants `SCREAMING_SNAKE` only for true constants.
- Branded ids: `type LectureId = string & { __brand: 'LectureId' }` (also `SegmentId`, `WindowId`, `FrameId`, `MomentId`).
- Booleans read as questions: `isReady`, `hasScreenText`.
- Names say the domain: `moment`, `span`, `window`, `frame`, `depth` — match the glossary in `docs/PRD.md` §12.

---

## 4. TypeScript rules
- **No `any`.** Use `unknown` + zod at the boundary. Types come from schemas: `type Segment = z.infer<typeof SegmentSchema>`.
- **Discriminated unions** for state and events: `type ProcessingEvent = { type: 'progress'; … } | { type: 'segments'; … } | …`; exhaustive `switch` ending in `const _: never = event`.
- **Expected failures return values**, not throws: `type Result<T, E extends KinoraError = KinoraError> = { ok: true; value: T } | { ok: false; error: E }`. Throw only for programmer errors.
- `readonly` arrays/objects for data passed around; no mutation of store state outside actions.
- Prefer inference; annotate public function signatures in `packages/*`.
- No enums — use `as const` objects + union types.
- No default exports except Next.js pages/layouts.

---

## 5. React rules
- `'use client'` only where needed; pages are thin, components do the work.
- One component per file; keep files under ~250 lines — split by responsibility, not by line count alone.
- State: local `useState` for UI-only state; **zustand** stores (ARCHITECTURE §9) for shared state; no prop-drilling past two levels.
- Side effects live in hooks/services (`useSearch`, `useProcessing`, `usePlayer`), not in JSX.
- Heavy panels and libraries load lazily: `pdf-lib`, `shiki`, `fflate`, `gsap`, `lenis`, the Slides gallery, the Revision sheet.
- Lists that can be long (transcript, moments, gallery) are virtualised.
- `memo`/`useMemo` only after measuring a real problem.
- Accessibility is part of the component: real elements, labels, focus management, `aria-live` for result counts.
- Every async UI has loading, empty and error states (DESIGN_SYSTEM §8.4).
- `ErrorBoundary` around each panel (player, panel tabs) so one failure doesn't blank the workspace.

---

## 6. Styling rules
- Tailwind classes mapped to tokens (`bg-surface`, `text-ink`, `text-muted`, `border-border`, `bg-iris`, `bg-lumen`, `rounded-panel`, `shadow-md`). Defined once in the Tailwind theme from `tokens.css`.
- **No hex, rgb or arbitrary colour values in components** (`bg-[#…]` is banned). Colours change in `tokens.css` only.
- Glass only through `.glass` / `.glass--over-video` (DESIGN_SYSTEM §6). Never hand-roll `backdrop-filter`.
- Motion only through tokens in `styles/motion.ts`; always check `useReducedMotion()`.
- `cn()` for class merging; `cva` for variants.
- Fonts: `next/font` on the website; the bundled font files from `packages/ui/styles` in the extension (same families, same tokens).
- Extension UI on YouTube's page lives inside a Shadow DOM (WXT `createShadowRootUi`); no global styles are injected into YouTube.

---

## 7. Workers and ML rules
- Each worker exposes a **typed Comlink API**; message types shared from `packages/ml/src/types`.
- Extension contexts talk with one typed message union (`apps/extension/lib/messages.ts`), parsed with zod on receipt. Long work lives in the offscreen document, never in the service worker or the content script.
- Large data moves as **transferables** (`ArrayBuffer`, `ImageBitmap`); close `ImageBitmap`s and dispose tensors after use.
- Every long operation accepts an `AbortSignal` and emits typed progress events.
- Model ids come **only** from the registry. No `from_pretrained('…')` strings anywhere else.
- Workers never touch the DOM or Dexie directly from the UI thread's perspective — they return data; the orchestrator client saves via repositories (exception: `index.worker` keeps the Orama instance).
- WebGPU first, WASM fallback, both paths tested.

---

## 8. Errors and logging
- All user-visible errors use codes from ARCHITECTURE §14 and messages from `packages/ui/src/copy.ts`.
- Never swallow errors. Catch at the boundary, convert to a `KinoraError { code, message, cause? }`, show a state with an action + Report button.
- Logging: `console.*` only in development (a tiny `log` wrapper that's silent in production). **No remote logging.**

---

## 9. Performance habits
- Budgets in ARCHITECTURE §13. Check the bundle after every UI phase.
- Debounce search input (~120 ms). Batch DB writes during processing.
- No heavy loops on the main thread; anything > 16 ms goes to a worker.
- Images: WebP thumbnails, explicit sizes (no layout shift).

---

## 10. Comments and docs
- Comment **why**, not what. Public functions in `packages/*` get a short JSDoc with an example.
- No commented-out code. `TODO(#issue): …` only with a GitHub issue number.
- When behaviour changes, update the relevant doc in `docs/` in the same PR.

---

## 11. Tests (details in `docs/TESTING.md`)
- `packages/core`: **test-first** (Superpowers TDD). Tests next to the code.
- Bug fix = a failing test first, then the fix.
- No real network or real models in unit/e2e tests — `FakeMlProvider`.

---

## 12. Git and PRs
- Branches `feat/…`, `fix/…`, `chore/…`, `test/…`, `docs/…`; one phase = one branch (sub-branches if large).
- **Conventional Commits**; small commits; message says why when not obvious.
- PR template: what/why, screenshots (light + dark) for UI, tests added, eval result if search/ML touched, docs updated.
- **GStack `/review`** before merge; CI green; preview checked; `CHANGELOG.md` updated.

---

## 13. Ponytail (lean code) — the Kinora rules
| Phase type | Mode |
|---|---|
| Spikes (incl. Phase X), `packages/core`, `packages/ml`, `packages/db`, Packs, extension plumbing (service worker, messaging, caption adapter, offscreen) | Full |
| **Any frontend design/UI/animation/effects/styles/logo/landing/visual polish**, incl. `packages/ui` and every extension surface (side panel, dots, mini bar, tooltips, onboarding) | **OFF** |
| Tests, CI, evals | Full |
| Repo setup/scaffold, headers/CSP config, manifest/permissions, deploy, store listing, README | Lighter |

**Lean means:** no dead code, no needless abstraction, no duplicate helpers, no speculative options.
**Lean never means cutting:** error handling, validation, loading/empty/error states, accessibility, tests, readable names, comments that explain why, security checks, animations, glass, design polish, or any feature in the PRD.
**Self-correction:** if Ponytail trims any of those, switch it lighter/off yourself, restore what was cut, and tell Krishna in one line. To turn it off: type `stop ponytail`.

---

## 14. Karpathy discipline (every change)
1. Read the surrounding code and the relevant doc first.
2. Make the smallest change that solves the task; no unrelated refactors in the same PR.
3. Run the tests/screenshots that cover it.
4. Re-read the diff before committing.
