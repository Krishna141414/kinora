# CLAUDE.md — Kinora

> **Read this file at the start of every session**, then all 7 files in `docs/`, then `BUILD_PROMPT.md`.
> This is the permanent rulebook for Kinora. The global file `C:\Users\ASUS\.claude\CLAUDE.md` (Skill Roles) also loads every session.
> **Where this file and the global file disagree, this file wins for Kinora.**
> Progress and decisions live in `docs/PROGRESS.md` and `docs/DECISIONS.md` (created in Phase 0).

---

## 1. What Kinora is

**Kinora** — *"Find that part of any video."*

A website (and in V2 a Chrome extension) that searches inside long videos for **what was said**, **what was written on screen** (code, slides) and **what was shown** (diagrams, pictures), then lists **every moment** where a topic comes up, tells you which moments actually **explain** it, and jumps the video to that second.

- **Runs 100% in the user's browser.** No backend. No paid API. No user content ever leaves the device.
- **Hinglish-first.** English, Hindi and Hinglish. Typing `paise bachane wala part` finds `पैसे कैसे बचाएं`.
- **Any video.** The user's own files (lecture recordings, downloaded courses) and YouTube (pasted transcript in V1, the extension in V2).
- **Free and unlimited, forever.** Cost never grows with users.

**Name story:** the Kinora was a flip-card movie reel made by the Lumière brothers in 1895. You turned a handle to flip through moments of a film. Kinora flips through a video's moments and stops on the one you need. The palette ("Iris & Lumen") nods to Lumière (light).

**Owner:** Krishna — GitHub `Krishna141414`.
**Repo:** `github.com/Krishna141414/kinora` (lowercase). **Local folder:** `D:\projects\Kinora\`.
**Live URL:** `usekinora.vercel.app` (alias `kinora-lake.vercel.app`; `kinora.vercel.app` and `kinora-app.vercel.app` were taken). **License:** MIT.

### 1.1 The six things that make Kinora different (never lose these)
1. **All Moments, not one match.** Every place a topic comes up, labelled EXPLAINED / EXAMPLE / SHOWN / MENTIONED, with "Play all".
2. **Searches the screen**, not just the transcript: code and slides (OCR) and pictures/diagrams (CLIP).
3. **Hinglish-first search**: meaning-based (multilingual embeddings) + transliteration (Roman ↔ Devanagari phonetic key).
4. **Private**: the video never leaves the laptop.
5. **Free and unlimited**, no account, no API bill.
6. **Proof**: real accuracy numbers from our own evals, shown on the site.

---

## 2. Versions — one project, built in stages, nothing replaced

| Version | Adds | Status |
|---|---|---|
| **V1** | Core website + all 13 features (see `docs/PRD.md` §4) | **Building now** |
| V2 | Chrome extension for YouTube, chat with the video (Gemini Nano / WebLLM), notes, flashcards, quiz, heatmap | Later |
| V3 | Own fine-tuned Hinglish Whisper on Hugging Face, search across a whole course, offline app | Later |

V1, V2, V3 = **same repo, same site, same URL**. Each version adds on top. V1 must keep working while V2 is built.

### 2.1 Build V1 ready for V2/V3 (future-proofing)
- All pure logic (parsers, phonetic key, segmenting, spans, ranking, exporters, Pack schema) lives in **`packages/core`** — no React, no DOM. The V2 extension imports it.
- All ML (model registry, workers, pipelines) lives in **`packages/ml`**. Models are swappable by registry id, so V3's Hinglish model is one new entry.
- Product UI components live in `apps/web/components/kinora/*`, free of page-specific logic, so V2 can move them to `packages/ui`.
- Database changes only through new Dexie versions with migrations (`docs/DATABASE.md` §5).
- The player is used only through `PlayerAdapter` (file, YouTube, and V2's YouTube page all implement it).

---

## 3. Overrides of the global CLAUDE.md (Kinora only)

| Global says | Kinora does instead | Why |
|---|---|---|
| §2 build order backend → frontend | **No backend.** Order: spikes → core → ML → storage → design system → screens → landing → tests → evals → polish → ship (see `BUILD_PROMPT.md`) | Everything runs in the browser |
| §8 FastAPI, Langfuse, Supabase | **Off.** Evals run through our own runner in `evals/` | No server, no database server |
| §4 Graphify / Understand Anything | **Off.** New codebase | Not needed |
| §9 "Loads in under 3s" | Means the **page itself** (LCP < 2.5 s). AI models download *after* first load, with progress, and are cached | Models are hundreds of MB |
| Line 17 "ask before installing" | Libraries in §7 below are **pre-approved**. Anything not listed still needs Krishna's OK | Avoid 15 interruptions |
| §8 default stack | Next.js **static export** + Transformers.js in the browser (see `docs/ARCHITECTURE.md`) | No server |

Everything else in the global file applies as written (golden rules, one tool per job, done checklist, Windows notes).

---

## 4. Non-negotiable rules

### 4.1 Privacy and cost
- **No backend.** No API routes that process user content. No servers. No databases outside the browser.
- **No paid APIs, no API keys** anywhere in the code.
- **No user content over the network.** Allowed requests only: the site itself, model files from Hugging Face, the official YouTube player, and Vercel Web Analytics page views (no content). Enforced by CSP (`docs/SECURITY.md`).
- **Never download YouTube videos or audio.** YouTube is used only through its official embedded player + transcripts the user pastes (V1) or captions read on the page by the extension (V2).
- Never claim features that aren't built. Never show invented numbers.

### 4.2 "Nothing breaks" rules (V1 → V2 → V3)
1. **Never commit to `main` directly.** Branches: `feat/…`, `fix/…`, `chore/…`, `test/…`, `docs/…`. Merge only with green CI.
2. **Save points:** every finished version is tagged (`v1.0.0`, `v2.0.0`…).
3. **Preview before live:** every branch gets a Vercel preview URL. Check it before merging. Production = `main` only.
4. **CI must pass before merge:** lint, typecheck, unit tests, build, Playwright e2e (ML mocked), visual screenshot tests (light, dark, reduced transparency).
5. **Search-quality gate:** from Phase 4 on, anything touching search, transcription, OCR, CLIP, segmenting, spans or indexing runs `npm run eval:check`. If Hit@3 or Recall@10 drops more than 3 points vs `evals/baseline.json`, fix it before merging. The baseline is the early ~15-question set from Phase 3 until Phase 17 replaces it with the full set (`docs/TESTING.md` §8.1a).
6. **Saved data is sacred:** IndexedDB changes only through a new Dexie `version(n).upgrade(…)`. Never rename or delete a table/field in place. Every migration has a test. Lecture Pack format changes bump `packFormat` and old Packs must still open.
7. **Rollback:** if production breaks, Vercel instant rollback first, then fix on a branch.
8. **Dependencies:** exact versions pinned; no major upgrades mid-phase; lockfile committed.
9. **`CHANGELOG.md`** updated on every merge (Keep a Changelog).
10. **Design can't silently break:** all colours/motion/glass come from tokens; screenshot tests catch visual changes (`docs/TESTING.md` §6).

### 4.3 Working style
- **Phase loop** (every phase): Superpowers plan → build one section → Playwright screenshot → audit → fix → GStack `/review` → commit → PR → CI → preview → merge. Details in `BUILD_PROMPT.md` §2.
- **Check current docs with Context7 before using any library.** Never rely on memory for APIs (Transformers.js, Next.js, Orama, Dexie, Tesseract.js, Mediabunny, GSAP, Motion, shadcn, pdf-lib…).
- After every step, update `docs/PROGRESS.md`. Record every real decision in `docs/DECISIONS.md` (date, decision, why, alternatives).
- A phase is done only when every "Done when" box is ticked **and shown to Krishna**. Then stop and wait for **"next"**.
- If something in the plan is impossible or a bad idea: **stop and explain the alternative.** Never silently change the plan.
- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`, `perf:`). Small commits, often.
- Krishna uses **Windows + PowerShell + VS Code**. Give commands in PowerShell form. Messages to Claude Code that start with `/` are commands.
- **Context hygiene:** at the end of each phase, tell Krishna to check `/context` and run `/clear` if Messages is large. This file and `docs/` hold everything, so nothing is lost.
- **Model:** Opus 5.5, high effort, for the whole build.

---

## 5. Tools for Kinora (one tool per job)

Global Skill Roles apply. These are the ones **active** for Kinora and exactly what each does here.

### 5.1 Plan & research
| Job | Tool |
|---|---|
| Phase plans, test-first, verify before "done" | **Superpowers** (`/superpowers:brainstorm`, `/superpowers:write-plan`, TDD, verification-before-completion) |
| Trend check (in-browser AI, video-search UX, landing patterns) | **Last30days** |
| Current library docs | **Context7 MCP** |
| Find + verify models (ids, sizes, ONNX availability, licences) | **Hugging Face MCP** |
| Running models in the browser | **transformers-js skill** |

### 5.2 Code
| Job | Tool |
|---|---|
| Careful, surgical changes | **Karpathy Skills** |
| TypeScript patterns (strict types, zod at boundaries) | **Matt Pocock skills** |
| Production + web performance | **Addy Osmani agent skills** |
| Lean code (mode per phase, §6) | **Ponytail** |
| Code review before every merge | **GStack `/review`** |

### 5.3 Design (direction → build → review)
| Job | Tool |
|---|---|
| Design direction first | **UI UX Pro Max** |
| Builds screens and sections | **Hallmark** (+ UI Designer / Frontend Developer agents when helpful) |
| Minimalism details, anti-generic | **Taste** + **Interface Skills** |
| Bento + base components | **shadcn** + **shadcn MCP** (project scope) |
| Liquid Glass, iOS-spring motion, highlighter sweep | **Emil Kowalski skills** + **Claude Design** (`authoring-motion`) with **Motion** |
| Tokens, palette, contrast | **Color Expert** |
| Scroll-scrub, clip-path reveal, script morph (landing) | **GSAP skills** (+ Lenis) |

### 5.4 Test, secure, ship
| Job | Tool |
|---|---|
| Screenshots while building | **Playwright MCP** |
| Automated e2e + visual tests | **Playwright CLI** |
| QA pass | **GStack `/qa`** |
| "Does it really work?" | **Reality Checker** agent |
| Code security review | **AI-Generated Code Security Auditor** agent |
| CSP, headers, privacy, permissions | **Cloudflare security-audit** |
| Design review at the end | **Impeccable** + **SlopScan** + **Design Auditor** |
| Final polish | **Vercel web-design-guidelines** |
| Repo, branches, PRs, tags | **GitHub CLI (`gh`)** |
| Deploy, previews, rollback | **Vercel MCP** (Vercel CLI as backup) |
| Architecture diagram | **Diagram Design** |
| Landing copy, README, LinkedIn post | **Humanizer** |
| Launch video (optional, `launch-video/`) | **Remotion** |

### 5.5 Later versions
- **V2:** Chrome extension skill (install when V2 starts), Vercel AI Elements (chat UI with timestamp citations).
- **V3:** `hf-cli` (publish the Hinglish Whisper model).

### 5.6 Off for Kinora (and why)
Supabase, Langfuse, FastAPI, Render (no server) · Graphify, Understand Anything, Repomix (new codebase) · Scroll World, Archify (GSAP and Diagram Design already do those jobs) · BMAD, GStack `/office-hours` `/autoplan` (Superpowers plans) · Nothing Design, Stitch, Figma, Website Cloner (not this style) · Scrapling (no scraping) · ffmpeg.wasm (too heavy; WebCodecs + Mediabunny instead) · Three.js/R3F (no 3D in Kinora) · Caveman, Headroom (optional only, never allowed to lower quality).

---

## 6. Ponytail rules for Kinora

Ponytail auto-starts in **full** mode every session. Switch it per phase as below. To turn it off, type `stop ponytail`.

| Work | Ponytail |
|---|---|
| Tech spikes (throwaway lab code) | **Full** |
| `packages/core`, `packages/ml`, storage, Pack format | **Full** |
| **Anything frontend that affects how it looks or moves**: design system, tokens, logo, every screen's UI, glass, animation, effects, landing page, visual polish | **OFF — always. No compromise on a single line of frontend design code.** |
| Tests, CI, evals | **Full** |
| Repo setup/scaffold, headers/CSP config, deploy, README | **Lighter** |

**Self-correction rule:** in any phase, if Ponytail cuts too much (missing error handling, validation, loading/empty/error states, accessibility, logging, tests, readability or features), switch it lighter or off **yourself, without asking**, restore everything that was over-trimmed, and tell Krishna in one line what you switched and restored.

---

## 7. Pre-approved installs (install with exact versions; check docs via Context7 first)

**Runtime**
`next`, `react`, `react-dom`, `tailwindcss` (+ its PostCSS/Vite plugin as the docs say), `@huggingface/transformers`, `tesseract.js`, `mediabunny`, `@orama/orama`, `@orama/plugin-data-persistence`, `dexie`, `dexie-react-hooks`, `zustand`, `zod`, `comlink`, `@tanstack/react-virtual`, `motion`, `gsap`, `lenis`, `next-themes`, `lucide-react`, `@number-flow/react`, `shiki`, `pdf-lib`, `fflate`, `@vercel/analytics`, `@ricky0123/vad-web` (only if Spike B picks it over Silero via Transformers.js), plus whatever the **shadcn CLI** adds for its components (`radix-ui` packages, `cmdk`, `sonner`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`).

**Dev**
`typescript`, `eslint` (+ Next config), `prettier`, `vitest`, `@vitest/coverage-v8`, `happy-dom`, `@testing-library/react`, `@testing-library/user-event`, `fake-indexeddb`, `@playwright/test`, `@axe-core/playwright`, `tsx`, `@lhci/cli`.

**Python (evals only, in `evals/.venv`)**
`pandas`, `matplotlib`, `jiwer`.

Anything else → ask Krishna first, with the reason and size.

---

## 8. Folder → docs → skills map

| Folder / file | Read first | Skills to use |
|---|---|---|
| `apps/web/app/(marketing)/` landing, privacy | DESIGN_SYSTEM, PRD | UI UX Pro Max → Hallmark, Taste, GSAP skills, Emil Kowalski + Claude Design, Humanizer |
| `apps/web/app/app/**` (the app routes) | DESIGN_SYSTEM, PRD, ARCHITECTURE | Hallmark, Interface Skills, shadcn MCP, Emil Kowalski + Claude Design |
| `apps/web/components/kinora/` | DESIGN_SYSTEM, CODE_STYLE | Hallmark, Interface Skills, Emil Kowalski, Matt Pocock |
| `apps/web/components/ui/` (shadcn) | DESIGN_SYSTEM | shadcn MCP |
| `apps/web/styles/` tokens, glass, motion tokens | DESIGN_SYSTEM | Color Expert, Emil Kowalski, Claude Design |
| `apps/web/components/brand/` + `public/brand/` (logo) | DESIGN_SYSTEM §9 | Claude Design, Color Expert |
| `apps/web/lib/db/` | DATABASE | Context7 (Dexie), Matt Pocock |
| `apps/web/lib/player/` | ARCHITECTURE §8 | Context7 (YouTube IFrame API), Matt Pocock |
| `packages/core/` | ARCHITECTURE, CODE_STYLE, TESTING | Matt Pocock, Karpathy, Superpowers TDD, Context7 (Orama) |
| `packages/ml/` | ARCHITECTURE | transformers-js skill, Hugging Face MCP, Context7, Addy Osmani |
| `evals/` | TESTING §8 | Superpowers, (Python) |
| `apps/web/e2e/`, `**/*.test.ts` | TESTING | Playwright CLI, Superpowers TDD, Reality Checker, GStack `/qa` |
| `vercel.json`, CSP, privacy page | SECURITY | Cloudflare security-audit, Security Auditor agent |
| `.github/` (CI, issue forms) | TESTING, SECURITY | gh CLI |
| `README.md`, `docs/` diagrams | PRD, ARCHITECTURE | Diagram Design, Humanizer |
| `launch-video/` (optional) | DESIGN_SYSTEM | Remotion |
| `apps/extension/` (V2 only, empty in V1) | — | Chrome extension skill (V2) |

---

## 9. Quick facts Claude Code must not get wrong
- Static export: **no dynamic route segments**. Use query params: `/app/lecture?id=…`.
- Heavy work (decode, VAD, ASR, OCR, CLIP, embeddings, indexing) **always in Web Workers**. The UI thread never blocks.
- Models load **only inside the app**, never on the landing page.
- The video file is **never copied** into IndexedDB. It's re-linked by file handle or one-time pick.
- Every colour, radius, shadow, blur and spring comes from tokens in `apps/web/styles/`. **No hex values in components.**
- The logo is used **only** through `<KinoraLogo/>` / `<KinoraMark/>` and `public/brand/*` so it can be swapped in one place.
- Report a problem never attaches transcripts, video names or search text automatically.
- `evals/private/` is gitignored. Never commit third-party videos, audio or transcripts.

---

## 10. Definition of done (every task)
- [ ] Matches `docs/PRD.md` and the `BUILD_PROMPT.md` step
- [ ] Context7 checked for every library touched
- [ ] Tests added/updated and passing (unit, e2e, visual where UI changed)
- [ ] Playwright screenshots: desktop 1440 + laptop 1280 + phone 390, light + dark — compared with `docs/DESIGN_SYSTEM.md`
- [ ] UI work: Hallmark audit passed; glass/contrast checked (Color Expert)
- [ ] Loading, empty and error states exist and read well
- [ ] Keyboard works; focus visible; reduced motion + reduced transparency respected
- [ ] `docs/PROGRESS.md`, `docs/DECISIONS.md` (if decided something) and `CHANGELOG.md` updated
- [ ] GStack `/review` clean; committed on a branch; preview URL checked
