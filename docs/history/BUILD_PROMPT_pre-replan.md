# BUILD_PROMPT.md — Kinora V1

> **Paste this into Claude Code (VS Code panel), from the `D:\projects\Kinora` folder:**
>
> *"Please read CLAUDE.md fully, then every file in docs/, then this BUILD_PROMPT.md. Then start Phase 0. Follow every step in order and never skip one. At the end of each phase, show me the 'Done when' checklist with every box ticked and the evidence (screenshots, test output, links), remind me to check /context, and wait for me to say 'next' before starting the next phase. If any step is impossible or a bad idea, stop and tell me the alternative before changing anything."*
>
> (Start the message with "Please" — a message starting with `/` is read as a command.)

**V1 in one line:** search what was **said**, **written on screen** and **shown** in any video — every moment, which ones explain it, Play all — in English, Hindi or Hinglish, privately and free, in the browser.

**No deadlines.** Quality over speed. Each phase ends only when its checklist is truly done.
**Model:** Opus 5.5, high effort, for the whole build.

---

## 0. Before Phase 0 — Krishna's checklist (one time, ~20 minutes)

Commands go in **PowerShell** (VS Code terminal: `` Ctrl+` ``).

1. **Software check**
   ```powershell
   node -v; npm -v; git --version; python --version; gh --version
   ```
   Node 26 LTS, Git, Python 3.12+, GitHub CLI. Missing → `winget install OpenJS.NodeJS.LTS` / `Git.Git` / `Python.Python.3.12` / `GitHub.cli`, then reopen the terminal.
2. **Chrome on the RTX 5060:** Windows Settings → System → Display → Graphics → Google Chrome → **High performance** → Save. Update Chrome. Open `chrome://gpu` → **WebGPU: Hardware accelerated**.
3. **GitHub login:** `gh auth status` → if not logged in: `gh auth login` (GitHub.com → HTTPS → browser).
4. **Install the transformers-js skill** (the `/plugin` command doesn't work in the VS Code panel, so use the terminal):
   ```powershell
   claude plugin marketplace add huggingface/skills
   claude plugin install transformers-js@huggingface-skills
   ```
   Close and reopen VS Code. (If the name differs, run `claude plugin marketplace list` and pick transformers-js from the Hugging Face marketplace.)
5. **2FA** on GitHub and Vercel (Settings → Security), if not already on.
6. **Folder ready:** `D:\projects\Kinora\` has `CLAUDE.md` + `BUILD_PROMPT.md`; `D:\projects\Kinora\docs\` has the 7 docs.
7. Open the folder in VS Code → open Claude Code → model **Opus 5.5**, effort **high** → paste the start message above.

- [ ] All 7 done

---

## 1. Read order and the rules that matter most
1. `CLAUDE.md` (rules, overrides, tools, Ponytail, approved installs, folder map)
2. `docs/PRD.md` (what to build + acceptance criteria) → `docs/DESIGN_SYSTEM.md` → `docs/ARCHITECTURE.md` → `docs/DATABASE.md` → `docs/SECURITY.md` → `docs/CODE_STYLE.md` → `docs/TESTING.md`
3. This file (how, step by step)

If this file and a doc disagree, the **doc** wins for *what*, this file wins for *order*. If unsure: stop and ask.

---

## 2. The phase loop (do this in every phase)

1. **Branch:** `git switch -c <branch from the phase header>`.
2. **Ponytail:** set the mode from the phase header (`stop ponytail` for OFF). Apply the self-correction rule (CLAUDE.md §6) all phase long.
3. **Plan:** `/superpowers:brainstorm` on the phase → `/superpowers:write-plan` → save `docs/plans/phase-<n>.md`. For UI phases, first get **UI UX Pro Max**'s direction for the screens, then plan.
4. **Docs first:** Context7 for every library the phase touches; Hugging Face MCP for any model question.
5. **Build one section at a time:** build → **Playwright MCP screenshot** (desktop 1440, laptop 1280, phone 390 · light + dark) → compare with `docs/DESIGN_SYSTEM.md` → audit (Hallmark for UI) → fix → test → commit.
6. **Tests with the code** (TDD for `packages/core`). Keep CI green.
7. **Review:** GStack `/review` on the branch diff; fix findings.
8. **PR:** `gh pr create` with the PR template filled (screenshots for UI) → CI green → open the Vercel preview and check it → merge (squash) → delete branch.
9. **Records:** update `docs/PROGRESS.md` (done / next / open issues), `docs/DECISIONS.md` (anything decided), `CHANGELOG.md`.
10. **End of phase (show Krishna):**
    - the "Done when" list with every box ticked and evidence
    - what's next
    - "Check `/context` — if Messages is large, run `/clear`. CLAUDE.md and docs/ keep everything."
    - then **wait for "next"**.

---

## 3. Phase map

| # | Phase | Ponytail | Main skills |
|---|---|---|---|
| 0 | Setup, research, plan | Lighter | Last30days, Superpowers, gh, Vercel MCP, shadcn MCP |
| 1 | Tech spikes | Full | transformers-js, HF MCP, Context7, Playwright MCP |
| 2 | `packages/core` — the search brain | Full | Superpowers TDD, Matt Pocock, Karpathy, Context7 |
| 3 | `packages/ml` — workers + pipeline | Full | transformers-js, HF MCP, Context7, Addy Osmani |
| 4 | Storage + Lecture Pack format | Full | Context7 (Dexie, fflate), Matt Pocock, Security Auditor |
| 5 | Design system, logo, app shell | **OFF** | UI UX Pro Max, Color Expert, Hallmark, Taste, Interface, shadcn MCP, Emil Kowalski, Claude Design |
| 6 | Library + add-a-video flows | **OFF** | same design set |
| 7 | Processing view | **OFF** | same design set |
| 8 | Workspace: search, All Moments, jump, Ctrl+F | **OFF** | same design set |
| 9 | Play all + Topic Index | **OFF** | same design set |
| 10 | Picture search, Slides PDF, Copy code | **OFF** | same design set + Context7 (pdf-lib, Shiki) |
| 11 | Revision sheet, exports, Fix a word | **OFF** | same design set |
| 12 | YouTube mode | **OFF** | same design set + Context7 (YouTube IFrame API) |
| 13 | Lecture Packs UI + phone experience | **OFF** | same design set |
| 14 | Privacy, Report a problem, analytics, CSP | OFF (UI) / Lighter (config) | Cloudflare audit, Security Auditor, Humanizer |
| 15 | Landing page, 4 effects, sample lecture | **OFF** | UI UX Pro Max, Hallmark, GSAP skills, Emil Kowalski, Claude Design, Humanizer, Last30days |
| 16 | Tests + CI completion | Full | Playwright CLI, Vitest, Superpowers |
| 17 | Evals | Full | Superpowers |
| 18 | Polish, audits, real-world testing | **OFF** (visual fixes) | Impeccable, SlopScan, Design Auditor, Vercel guidelines, GStack `/qa`, Reality Checker |
| 19 | Ship V1 | Lighter | Vercel MCP, gh, Diagram Design, Humanizer, Remotion (optional) |

---

## Phase 0 — Setup, research, plan
**Branch:** `chore/phase-0-setup` · **Ponytail:** Lighter · **Read first:** CLAUDE.md, ARCHITECTURE §2–3, CODE_STYLE §1
**Skills:** Last30days, Superpowers, Context7, gh CLI, Vercel MCP, shadcn MCP

**Goal:** a clean monorepo, tools connected, CI basics, a written V1 plan.

**Steps**
1. Confirm Krishna's checklist (§0). If anything is missing, list it and stop.
2. **Research:** Last30days on "in-browser Whisper WebGPU", "video/lecture search UX", "Hinglish speech recognition", "CLIP in the browser", "Liquid Glass web UI". Write 10–15 useful findings (copy / avoid) to `docs/research.md`.
3. **Scaffold** exactly as ARCHITECTURE §2:
   - root `package.json` (workspaces `apps/*`, `packages/*`), `tsconfig.base.json` (CODE_STYLE §1), `.nvmrc`, `.editorconfig`, `.gitattributes`, Prettier, ESLint (boundaries via `no-restricted-imports`, `react/no-danger`, no-hex rule for `components/**`).
   - `.gitignore`: `node_modules`, `.next`, `out`, `evals/private/`, `evals/.venv/`, `*.mp4`, `*.mov`, `*.mkv`, `*.webm`, `*.mp3`, `*.wav`, `*.m4a`, `.env*`, `playwright-report`, `test-results`.
   - `apps/web`: Next.js (App Router, TS strict, Tailwind, ESLint), `output: 'export'`, `images.unoptimized: true`.
   - `packages/core` and `packages/ml` (`@kinora/core`, `@kinora/ml`): own `package.json`, `tsconfig`, Vitest.
   - `apps/extension/README.md`: "V2 — Chrome extension. Empty in V1."
   - Root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `test:smoke`, `eval`, `eval:report`, `eval:check`, `brand:export`, `build:sample`.
4. Create `docs/PROGRESS.md`, `docs/DECISIONS.md` (seed with ARCHITECTURE §18), `docs/plans/`, `CHANGELOG.md`, `README.md` (short placeholder), `LICENSE` (MIT — **ask Krishna what name to put as the copyright holder**).
5. `.github/`: `ISSUE_TEMPLATE/bug_report.yml` (issue form: what happened, steps, expected, app version, page, browser, OS, device tier, WebGPU, error code), `pull_request_template.md` (CODE_STYLE §12), `workflows/ci.yml` (lint → typecheck → test → build for now; e2e added in Phase 5).
6. **shadcn:** initialise shadcn/ui in `apps/web` (Tailwind + tokens placeholder). In the repo root run `npx shadcn@latest mcp init --client claude`; ask Krishna to restart VS Code/Claude Code and confirm `/mcp` shows **shadcn Connected**.
7. **GitHub:** `gh repo create Krishna141414/kinora --public --source . --remote origin --push` (description: "Find that part of any video — in-browser AI search for what was said, written and shown."). Topics: `whisper`, `webgpu`, `transformers-js`, `semantic-search`, `hinglish`, `nextjs`.
8. **Vercel** (Vercel MCP; CLI as backup): create/link project **`kinora`**, root directory `apps/web`, framework Next.js. Production domain: `usekinora.vercel.app` (`kinora.vercel.app` and `kinora-app` were taken; Vercel's `kinora-lake.vercel.app` stays as an alias). Confirm a preview deploy works (blank page OK). Ask Krishna to click **Enable Web Analytics** in the Vercel dashboard (used in Phase 14).
9. **Branch protection** on `main` (via `gh api` or Krishna in GitHub settings): PR required, CI required, no force-push.
10. **Plan V1:** `/superpowers:brainstorm` + `/superpowers:write-plan` over the PRD and this file → `docs/plans/v1-plan.md` (phases 1–19 with risks).

**Done when**
- [ ] `npm run dev / build / lint / typecheck / test` all succeed
- [ ] shadcn MCP Connected; transformers-js skill available
- [ ] GitHub repo `kinora` exists with CI running; Vercel preview URL works; branch protection on
- [ ] `docs/research.md`, `docs/plans/v1-plan.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `CHANGELOG.md`, `LICENSE` exist
- [ ] PR merged: `chore: scaffold Kinora monorepo`

---

## Phase 1 — Tech spikes (prove the risky parts first)
**Branch:** `feat/phase-1-spikes` · **Ponytail:** Full · **Read first:** ARCHITECTURE §5–7, SECURITY §3–4
**Skills:** transformers-js skill, Hugging Face MCP, Context7, Playwright MCP, Superpowers

**Goal:** before any product UI, prove the hard things work in the browser on Krishna's laptop **and** in Fast/WASM mode, and choose every model.

Build a dev-only route `/lab` (not in production builds) with one panel per spike. Krishna provides short test clips (or records them): 2 min English, 2 min Hinglish, 2 min VS Code coding (font 18+), 2 min with slides/diagrams, and a 60-minute file.

**Spike A — Transcription.** Device check: request the adapter with `powerPreference: 'high-performance'`, log the GPU it reports, its limits, `shader-f16`, `deviceMemory`, `hardwareConcurrency`; show the integrated-GPU tip (ARCHITECTURE §6.2) when it applies. Use `shader-f16` to choose fp16 or fp32 per tier. Run the Whisper candidates (ARCHITECTURE §6.1) on English + Hinglish clips with WebGPU and WASM. Measure download size, load time, real-time factor, memory, quality; `language: 'hi'` vs auto (Urdu-script issue). Record the **exact Hugging Face hosts** model files come from (Network panel) for the CSP. Note whether multi-threaded WASM would matter (COOP/COEP question, SECURITY §3.3).
**Spike B — Long audio + skip silence.** Stream-decode the 60-minute file with Mediabunny + WebCodecs, resample to 16 kHz mono, feed Whisper chunk by chunk; memory must stay bounded. Log **GPU memory** across the whole 60 minutes with timestamps on: Transformers.js has open reports of Whisper leaking GPU memory per chunk (`docs/research.md` #1), so pin a version where it stays flat or dispose/recreate as needed. Fallbacks (`decodeAudioData` < 20 min, `<video>` seek). Codec support in Chrome/Edge/Firefox. **VAD:** try Silero via Transformers.js vs `@ricky0123/vad-web` (`NonRealTimeVAD`); pick one (prefer one ONNX runtime). Measure time saved on a lecture with pauses and check no invented text in silences.
**Spike C — Screen + pictures.** Frame sampling at 2 s and 3 s; change detection (dHash + MAD) threshold; Tesseract on a VS Code frame, a slide, a whiteboard; code/slide/picture tagging heuristic; OCR time per frame; frames kept per hour. **CLIP:** find small and base CLIP ONNX models (HF MCP), embed kept frames, test queries ("knee joint diagram", "flowchart", "graph", "code editor") — precision of top 5. Check for a multilingual CLIP text encoder.
**Spike D — Hinglish search + moments.** Embed windows with the embedding candidates; compare English→English, Roman Hinglish→Devanagari, spelling variants. Prototype the phonetic key + Orama hybrid; compare keyword / vector / hybrid / hybrid+phonetic on 15 hand-made queries. **Prototype spans + depth labels** on one real lecture (e.g. a SQL tutorial with GROUP BY): do EXPLAINED moments rank above MENTIONED ones? Check whether a small multilingual cross-encoder reranker exists and helps (optional).
**Spike E — Subject words.** Does Transformers.js support Whisper prompting (`prompt_ids` / initial prompt)? Test SQL and medical terms with/without it. If not, test phonetic post-correction against the vocab lists. Pick the approach.
**Spike F — PDFs.** pdf-lib Slides PDF from 20 frames (size, speed). Print a revision-sheet test page with Devanagari via the browser print engine → confirm correct shaping (and confirm pdf-lib would break it).
**Spike G — Storage size.** Store one processed 60-minute lecture (segments, windows+embeddings, frames, CLIP, thumbs, Orama snapshot) in Dexie; measure size and reopen time.

**Output:** `docs/spike-results.md` (a table per spike: numbers, chosen option, reason), final **model registry entries** (ids, pinned revisions, sizes, licences) for Fast and Accurate tiers, updates in `docs/DECISIONS.md` (VAD choice, subject-words method, COOP/COEP, CSP hosts, reranker yes/no).

**Done when**
- [ ] All 7 spikes run in `/lab` with numbers recorded
- [ ] Models chosen for ASR, VAD, embeddings, CLIP, OCR (both tiers) with reasons and licences
- [ ] 60-minute file processed with bounded memory
- [ ] A Roman → Devanagari query finds the right segment; a picture query finds the right frame
- [ ] Span/depth prototype ranks a real explanation above a passing mention
- [ ] Krishna has reviewed `docs/spike-results.md`
- [ ] PR merged: `feat(lab): spikes for ASR, VAD, OCR, CLIP, Hinglish search, moments, PDFs`

---

## Phase 2 — `packages/core` (the search brain, no UI)
**Branch:** `feat/phase-2-core` · **Ponytail:** Full · **Read first:** ARCHITECTURE §5.7–7, DATABASE §2.1 + §6, TESTING §2
**Skills:** Superpowers (TDD), Matt Pocock, Karpathy, Context7 (Orama)

**Goal:** all pure logic, test-first, runs in browser **and** Node (needed by evals and the V2 extension).

**Steps** (write the tests first for each)
1. **Types + zod schemas:** Lecture, Segment, Window, Frame, TopicSegment, Topic, Moment, Depth, Tag, Source, Settings, Pack manifest; branded ids; `Result`/`KinoraError`.
2. **Parsers:** YouTube "Show transcript" copy formats (timestamp line + text line; same-line; `h:mm:ss`/`mm:ss`/`m:ss`; chapter headings; blank lines; lines without timestamps merge into the previous line; end = next start, last +5 s), `.srt`, `.vtt`; clear errors; linear-time on 5 MB.
3. **Phonetic key** exactly as ARCHITECTURE §7.0 with ≥ 40 pair tests.
4. **Segmenting + windows:** merge/split ASR output ≤ 15 s at sentence ends; 25 s windows, 50% overlap, `segmentIds` kept, `textPhonetic` filled.
5. **Vocab:** `packages/core/vocab/{general,sql,dsa,webdev,ml-ai,medical-physio}.json` — each with 80–200 terms + an abbreviations map (e.g. ACL, PCL, ROM, MMT, TENS, DBMS, SQL, DDL, DML, CTE, BFS, DFS, DP, API, DOM, CNN, RNN, LLM, RAG…) + `cues.json` (teach/example cues, EN + Hinglish). Loader + validation; post-correction function (phonetic match, conservative). The medical/physio list is built from **MeSH (NLM)**, with the MeSH version, source credit and licence in the file, marked `"status": "sourced"` (Krishna, 2026-12-15).
6. **Topics:** topic segmentation (ARCHITECTURE §5.8) + Topic Index builder (§5.9) with stopword lists (EN + Hinglish).
7. **Search:** query pipeline (§7.1), Orama schema + RRF fusion of the keyword/phonetic and vector rankings (not Orama's hybrid mode; see DECISIONS 2026-12-14) + weights file, code detection + screen boost, picture-score merge interface, keyword-first then meaning results.
8. **Moments:** hits → merge → extend within topic segment → cap → dedupe → jump point → features → depth labels → both sorts (§7.3–7.5). All thresholds/weights in one config file.
9. **Exporters:** `.txt`, `.srt`, `.vtt`, revision-sheet Markdown (escaped).
10. **Pack:** manifest + file schemas, binary layouts, checksum helpers, upgrade-converter scaffold (for `packFormat` > 1 later).
11. **Sanitisers:** Report-a-problem sanitiser, download filename sanitiser.
12. Index serialise → restore gives identical results.

**Done when**
- [ ] `npm run test` green; `packages/core` coverage ≥ 90%
- [ ] ≥ 40 phonetic pairs pass; ≥ 6 transcript fixtures parse
- [ ] Moments fixture lecture: EXPLAINED / EXAMPLE / SHOWN / MENTIONED labelled correctly; sort orders correct
- [ ] Works in Node (a tiny script searches a fixture lecture)
- [ ] PR merged: `feat(core): parsers, phonetic search, moments, topics, vocab, exporters, pack schema`

---

## Phase 3 — `packages/ml` (workers and the pipeline)
**Branch:** `feat/phase-3-ml` · **Ponytail:** Full · **Read first:** ARCHITECTURE §5–6, CODE_STYLE §7, SECURITY §4
**Skills:** transformers-js skill, Hugging Face MCP, Context7 (Transformers.js, Mediabunny, Tesseract.js, Orama, Comlink), Addy Osmani, Superpowers

**Goal:** a swappable ML layer that streams results, never blocks the UI, survives a closed tab, and can be faked in tests.

**Steps**
1. **Registry** with the Phase 1 entries (pinned revisions, sizes, licences).
2. **Device tiers** + override.
3. **Self-hosting script** (`scripts/copy-runtime.ts`, runs before build/dev): copies ORT wasm → `public/ort/`, Tesseract worker/core/traineddata → `public/tesseract/`, VAD files → `public/vad/` (if vad-web). Configure Transformers.js (`env.allowLocalModels = false`, wasm paths) and Next config stubs per the docs.
4. **Download manager:** progress per file, retry with backoff, cache, "remove models", phone consent hook.
5. **media.worker:** streaming audio (16 kHz mono chunks) + frame sampler (640 px) + fallbacks; cancellable.
6. **VAD stage** (Phase 1 choice) with exact timestamp remap; silence regions output.
7. **asr.worker:** Whisper streaming, language handling + Urdu-script warning, subject words (prompt or post-correction per Spike E), live segments, ETA.
8. **vision.worker:** change detection, slide grouping + sharpness, Tesseract OCR with line boxes, code/slide/picture tags, Copy-code layout rebuild, CLIP image embeddings (batched between ASR chunks on GPU).
9. **embed.worker:** batched window embeddings + warm query embeddings; CLIP text embeddings for queries.
10. **index.worker:** Orama hybrid index, **live inserts** (search while processing), periodic snapshots, query API returning moments via `@kinora/core`.
11. **Orchestrator:** typed event stream, tier scheduling, checkpoints after every chunk, resume from checkpoint, cancel → paused, WebGPU device-lost → WASM fallback, background-tab handling, `document.title` progress, Wake Lock + Notifications hooks (UI wires them in Phase 7).
12. **FakeMlProvider** implementing every worker interface (instant, deterministic).
13. `/lab`: run the full real pipeline on a 10-minute video with a live event log; "Export lecture data" button for evals (DATABASE §9).
14. **Early eval gate** (TESTING §8.1a): export the Phase 1 test clips with `/lab`; Krishna labels ~15 questions in `evals/questions-early.jsonl` (~1 hour); write `evals/run-search-eval.ts` (Node, real `@kinora/core` + the same embedding model; Hit@1, Hit@3, MRR, Recall@10 in TypeScript, no Python yet); save `evals/baseline.json` (`"set": "early"`); make `npm run eval` and `npm run eval:check` real. From Phase 4 on, the search-quality gate (CLAUDE.md §4.2 rule 5) applies.

**Done when**
- [ ] `/lab` processes a 10-minute video end to end (speech, screen, pictures, windows, topics, index) with live events
- [ ] Searching mid-processing returns results from the processed part
- [ ] Cancel at any stage leaks no workers; resume continues from the checkpoint
- [ ] No main-thread task > 200 ms during processing (Performance panel screenshot)
- [ ] WASM fallback path works with WebGPU disabled
- [ ] `FakeMlProvider` used by tests; ML logic coverage ≥ 80%
- [ ] `npm run eval:check` passes against the early baseline (~15 labelled questions)
- [ ] PR merged: `feat(ml): registry, workers, streaming pipeline, checkpoints`

---

## Phase 4 — Storage + Lecture Pack format
**Branch:** `feat/phase-4-storage` · **Ponytail:** Full · **Read first:** DATABASE (all), SECURITY §5.1
**Skills:** Context7 (Dexie, fflate, File System Access), Matt Pocock, Superpowers TDD, **Security Auditor** agent

**Steps**
1. Dexie `kinora` schema v1 exactly as DATABASE §2; repositories (§3) with batched writes.
2. Wire the orchestrator to repositories (progressive saving + checkpoints).
3. Re-link flow (§4): handle → permission → picker fallback → verify (name/size/lastModified → fingerprint).
4. Storage helpers: estimate, persist, space check before processing, Clear all data, Remove downloaded models.
5. **Migration harness** test (ready for V2).
6. **Pack export/import** in a worker exactly as DATABASE §6, incl. index rebuild on import.
7. All **attack fixtures** (TESTING §5) rejected with no partial writes. Run the **Security Auditor** agent on the Pack code and fix findings.

**Done when**
- [ ] Repository + migration + Pack tests green (fake-indexeddb)
- [ ] Reload → lectures still there; reopen is instant; re-link works with handle and picker
- [ ] Pack round trip gives identical search results; every attack fixture rejected
- [ ] Security Auditor findings fixed
- [ ] PR merged: `feat(storage): dexie schema v1, repositories, re-link, lecture packs`

---

## Phase 5 — Design system, logo, app shell
**Branch:** `feat/phase-5-design-system` · **Ponytail:** **OFF** · **Read first:** DESIGN_SYSTEM (all), CODE_STYLE §5–6
**Skills:** UI UX Pro Max (direction first) → Color Expert → Hallmark → Taste + Interface Skills → shadcn MCP → Emil Kowalski + Claude Design (Motion)

**Goal:** the whole look and feel — Iris & Lumen, Liquid Glass, motion, logo — before any product screen.

**Steps**
1. **UI UX Pro Max:** give it DESIGN_SYSTEM §1–8 and get the direction for the app shell, workspace, library and landing → `docs/plans/design-direction.md`. Hallmark `study` on the same.
2. **Tokens** (Color Expert): `styles/tokens.css` (light + dark, every token in DESIGN_SYSTEM §3), Tailwind theme mapping, shadcn variable mapping. Contrast report for every pair (incl. glass over glow and over video) → `docs/plans/contrast.md`.
3. **Glass:** `styles/glass.css` exactly as DESIGN_SYSTEM §6 incl. both fallbacks + the in-app "Reduce transparency" setting (`data-reduce-transparency`).
4. **Motion tokens:** `styles/motion.ts` (§7.1) + `useReducedMotion` wiring + reduce-motion setting.
5. **Fonts:** Geist Sans, Geist Mono, Noto Sans Devanagari via `next/font`; type scale utilities (§4).
6. **Theme:** `next-themes` (`attribute="class"`, `defaultTheme="system"`, `enableSystem`), `suppressHydrationWarning`, glass theme toggle. Verify **no white flash** on hard reload in dark.
7. **shadcn components** via the MCP: button, input, textarea, dialog, sheet, command, dropdown-menu, popover, tooltip, tabs, toggle-group, switch, checkbox, progress, scroll-area, badge, card, skeleton, separator, sonner. Restyle to tokens (glass where DESIGN_SYSTEM §6.2 says).
8. **Logo** (Claude Design + Color Expert): `components/brand/KinoraMark.tsx` + `KinoraLogo.tsx` exactly per DESIGN_SYSTEM §9 (variants light/dark/onIris/small; states idle/loading/found with the §9.4 motion; reduced motion = still). Script `npm run brand:export` → `public/brand/` (SVGs, favicon.ico, 16–512 PNGs, apple-touch, OG image template). Compare with the canvas reference.
9. **App shell:** glass pill nav (logo, Library, theme toggle, settings, GitHub), solid main area, footer (Privacy · GitHub · **Report a problem** placeholder · "Runs in your browser"). Settings sheet skeleton. Phone detection (`lib/device`) + phone shell.
10. **Glow layer** component (DESIGN_SYSTEM §3.2) for landing/hero and behind floating UI.
11. **Shared UI primitives:** segmented control (glass, gliding pill), tag chip, depth label + duration bar, time stamp (mono, tabular), highlighter-sweep text, glass toast, skeletons.
12. **Playwright e2e + visual setup** (TESTING §6.1): add e2e job to CI; first screenshot baselines of the shell (light/dark/reduced-transparency × 1440/1280/390).
13. Hallmark `audit` + Color Expert contrast check; fix everything.

**Done when**
- [ ] Tokens only (no hex in `components/**`, lint enforced); contrast report all passing
- [ ] Glass looks iOS-like and falls back to solid with reduced transparency / no backdrop-filter
- [ ] Logo matches DESIGN_SYSTEM §9 in all variants, sizes and states; favicons/OG generated
- [ ] No white flash; theme toggle works; reduced motion respected
- [ ] Shell screenshots approved by Krishna (light + dark, desktop + phone)
- [ ] PR merged: `feat(ui): design system, liquid glass, logo, app shell`

---

## Phase 6 — Library + add-a-video flows
**Branch:** `feat/phase-6-library` · **Ponytail:** **OFF** · **Read first:** PRD F-01–F-05, F-28, F-36; DESIGN_SYSTEM §8.3
**Skills:** UI UX Pro Max, Hallmark, Interface Skills, shadcn MCP, Emil Kowalski + Claude Design

**Steps**
1. `/app` **Library**: bento grid of lecture cards (thumbnail, title, duration, status chip: Processing % / Paused · Resume / Ready / Error), rename, delete (confirm), storage used. "Add a video" card first.
2. **Empty state:** big drop zone + "Paste a YouTube link" + "Open a Lecture Pack" + "Try the sample" (hidden until the sample exists).
3. **Drop zone** (drag anywhere in `/app`): type/duration checks, clear messages (F-01). Phone → Pack message (F-36).
4. **Before-processing sheet:** title, language segmented control, **Subject words** (segmented subjects + custom term chips), toggles (Read text on screen, Understand pictures, Notify me when done, Keep laptop awake), tier line with "change", space check.
5. **Model download screen** (logo loading motion, size, progress, retry, cached next time).
6. Wire to orchestrator + repositories; lecture appears in Library immediately with live progress.

**Done when**
- [ ] MP4, MP3 and an unsupported MKV behave correctly; > 3 h rejected kindly
- [ ] Subject words + toggles saved on the lecture and passed to the pipeline
- [ ] Model download progress shows and is skipped on the next visit
- [ ] Screenshots (light + dark, 1440/1280/390) pass Hallmark audit; e2e + visual tests added
- [ ] PR merged: `feat(app): library, add-a-video, subject words, model download`

---

## Phase 7 — Processing view
**Branch:** `feat/phase-7-processing` · **Ponytail:** **OFF** · **Read first:** PRD F-06–F-12; DESIGN_SYSTEM §8.2 (#10, #11), §8.3
**Skills:** Hallmark, Interface Skills, Emil Kowalski + Claude Design

**Steps**
1. Stage list (Extracting audio → Skipping silence → Transcribing % + ETA → Reading the screen → Understanding pictures → Building search): done / active / waiting states.
2. **Live transcript** (lines fade in, auto-scroll, mono timestamps).
3. **Search while processing:** finder bar usable from the start; timeline shows processed (solid) vs still-processing (shimmer); "Searching 1h 12m of 3h so far".
4. **Skip silence** stat + faint gaps on the timeline.
5. Notify-when-done + Keep-awake wired (permissions asked only when ticked); `document.title` progress; background-tab notice.
6. Cancel (confirm) → Paused; **Resume** from Library/lecture continues from the checkpoint.
7. Error states with fix + **Report a problem** button (error code included).
8. When the full index is ready → smooth hand-off into the Workspace (Phase 8).

**Done when**
- [ ] A 10-minute real video shows live transcript the whole time; early search works
- [ ] Close tab at ~40% → Resume continues from ~40%
- [ ] Notification fires (when allowed); wake lock held while processing
- [ ] Error + cancel states tested; screenshots pass Hallmark audit; e2e + visual added
- [ ] PR merged: `feat(app): processing view, search while processing, resume`

---

## Phase 8 — Workspace: search, All Moments, the jump, Ctrl+F
**Branch:** `feat/phase-8-workspace` · **Ponytail:** **OFF** · **Read first:** PRD F-13–F-22; DESIGN_SYSTEM §7.3, §8.1–8.2 (#1, #3); ARCHITECTURE §7–8
**Skills:** UI UX Pro Max, Hallmark, Interface Skills, shadcn MCP (command), Emil Kowalski + Claude Design, Context7

**This is the product. Spend the most care here.**

**Steps**
1. Layout exactly as DESIGN_SYSTEM §8.1 (top bar, glass finder bar, player, panel with tabs Moments / Transcript / Topics / Slides).
2. **FileAdapter** + re-link on open; player with the glass controls pill (play/pause, time, scrubber, speed, volume, fullscreen).
3. **Timeline:** moment dots (Lumen), silence gaps, processed range.
4. **Transcript tab:** virtualised, synced highlight, auto-scroll with "Back to current line", click to jump, screen text inline with code/slide icon in mono.
5. **Finder bar** (`Ctrl/Cmd+K`): results as you type (debounced), keyword/phonetic first then meaning merge, **expansion chips** (e.g. "ACL → anterior cruciate ligament"), "3 of 7" counter (NumberFlow), ‹ ›.
6. **All Moments tab:** cards (time range, depth label + duration bar, tag chips, highlighted preview with sweep, thumbnail), sort segmented control (Best / Time), "7 moments · 14 min", cascade motion.
7. **The jump** (DESIGN_SYSTEM §7.3): seek to `jumpAt`, play, transcript line sweep + glow.
8. **Ctrl+F feel:** N/P and Enter/Shift+Enter, Esc, dots pulse, keyboard-only path.
9. Empty/no-result states with suggestions + Topic shortcuts; keyboard help (`?`).

**Done when**
- [ ] On a real SQL-style lecture: "group by" (or similar) lists every moment with sensible depth labels; real explanations ranked first
- [ ] A Hinglish query and a code query each jump to the right moment with the sweep/glow
- [ ] Timeline dots match the moments; N/P work without a mouse
- [ ] Transcript smooth on a 3-hour lecture
- [ ] Screenshots (light + dark, 1440/1280/390) pass Hallmark audit; e2e + visual + axe added
- [ ] PR merged: `feat(app): workspace with all moments, jump, ctrl+f`

---

## Phase 9 — Play all + Topic Index
**Branch:** `feat/phase-9-playall-topics` · **Ponytail:** **OFF** · **Read first:** PRD F-16, F-19; DESIGN_SYSTEM §8.2 (#2, #4), §10.3; ARCHITECTURE §5.9, §8
**Skills:** Hallmark, Interface Skills, Emil Kowalski + Claude Design

**Steps**
1. **Play all controller** (ARCHITECTURE §8) + glass pill morphing from the button ("2 of 7 · GROUP BY", ‹ › ■, segmented progress), played parts glow on the timeline, crossfade between moments, manual-seek pause + Resume, finish summary.
2. **Topic Index tab:** textbook-index typography, A–Z rail, mini sparkline per topic, clip-path reveal on open, tap → morph into that topic's All Moments.

**Done when**
- [ ] Play all plays every moment in order and stops cleanly; works in both sort orders
- [ ] A 1-hour lecture gets a useful Topic Index (Krishna agrees it's not junk)
- [ ] Screenshots pass Hallmark audit; e2e + visual added
- [ ] PR merged: `feat(app): play all and topic index`

---

## Phase 10 — Picture search, Slides PDF, Copy code
**Branch:** `feat/phase-10-screen-features` · **Ponytail:** **OFF** · **Read first:** PRD F-09, F-24, F-26; DESIGN_SYSTEM §8.2 (#5, #6, #8); ARCHITECTURE §5.4–5.6, §10
**Skills:** Hallmark, Interface Skills, Emil Kowalski + Claude Design, Context7 (pdf-lib, Shiki)

**Steps**
1. **Picture search:** picture channel merged into moments; picture tag + thumbnail; hover glass lightbox; help note about English words for pictures.
2. **Slides tab:** bento gallery of slide keyframes (deal-in motion), select/deselect, "Download PDF (N slides)" with progress ring, optional timestamp footer; pdf-lib loaded lazily.
3. **Copy code:** on code moments and slide/code frames — `CodeBlock` (the only `dangerouslySetInnerHTML`, Shiki theme from tokens), language guess, best-effort label, copy → tick morph + toast.

**Done when**
- [ ] Picture queries find the right frames in the test lectures
- [ ] Slides PDF has no duplicates, opens in any reader
- [ ] Copy code gives runnable simple snippets from a clean VS Code frame
- [ ] Screenshots pass Hallmark audit; e2e + visual added
- [ ] PR merged: `feat(app): picture search, slides pdf, copy code`

---

## Phase 11 — Revision sheet, exports, Fix a word
**Branch:** `feat/phase-11-sheet-fix` · **Ponytail:** **OFF** · **Read first:** PRD F-23, F-25, F-27; DESIGN_SYSTEM §8.2 (#7, #13)
**Skills:** Hallmark, Interface Skills, Emil Kowalski + Claude Design

**Steps**
1. **Revision sheet:** view from any search (paper-like, highlights, thumbnails, times; YouTube times as `?t=` links); **PDF via print stylesheet** (motion stripped, page breaks, both themes print light); Markdown export.
2. **Exports menu:** `.txt`, `.srt`, `.vtt`, revision sheet (PDF/MD), Slides PDF, Lecture Pack (Phase 13).
3. **Fix a word:** inline edit (Lumen underline), "Fix all N", undo, search updates instantly (re-embed affected windows + index update), saved in `corrections`, included in Packs.

**Done when**
- [ ] Revision sheet prints correctly with Devanagari text
- [ ] Fixed words are searchable at once, survive reload, undo works
- [ ] Screenshots (incl. print preview) pass Hallmark audit; e2e + visual added
- [ ] PR merged: `feat(app): revision sheet, exports, fix a word`

---

## Phase 12 — YouTube mode
**Branch:** `feat/phase-12-youtube` · **Ponytail:** **OFF** · **Read first:** PRD F-02; ARCHITECTURE §8, §11; SECURITY §5.3
**Skills:** Hallmark, Interface Skills, Context7 (YouTube IFrame API)

**Steps**
1. `/app/youtube`: link field (strict id parsing) → player preview (youtube-nocookie) → transcript paste panel with the 3-step visual guide (+ `.srt`/`.vtt` upload).
2. Parse → segments → windows → embeddings → topics → index → saved as `youtube` lecture.
3. **YouTubeAdapter** (polling time) — the whole workspace works: moments, jump, Play all, Topic Index, revision sheet (with `?t=` links), Fix a word. Slides/pictures/copy code hidden with a short reason.
4. Test with a real Hinglish podcast transcript (kept in `evals/private/`).

**Done when**
- [ ] A real 1-hour+ Hinglish podcast: "paise bachane wala part"-style queries jump YouTube to the right moment
- [ ] Bad link / bad paste show clear messages
- [ ] Saved in Library; reopening is instant
- [ ] Screenshots pass Hallmark audit; e2e (player mocked) + visual added
- [ ] PR merged: `feat(app): youtube mode`

---

## Phase 13 — Lecture Packs UI + phone experience
**Branch:** `feat/phase-13-packs-phone` · **Ponytail:** **OFF** · **Read first:** PRD F-29, F-36; DATABASE §6; DESIGN_SYSTEM §8.2 (#9), §8.3 (phone)
**Skills:** Hallmark, Interface Skills, Emil Kowalski + Claude Design, Security Auditor (re-check)

**Steps**
1. **Share Pack** sheet: options (thumbnails, slide images), size shown, `Lecture title.kinora` download.
2. **Open Pack:** `/app/pack`, drop anywhere in `/app`, glass drop zone; import progress; dots fill the timeline on success; re-link prompt (YouTube ready / pick file).
3. **Phone layouts** complete (DESIGN_SYSTEM §8.3): finder on top, player, bottom sheet tabs, docked Play all pill, processing-blocked message, embedding-model consent.
4. Real test: Pack made on the laptop → sent by WhatsApp → opened on an Android phone → search + Play all work.

**Done when**
- [ ] Laptop → phone Pack test passes (screenshots from the phone)
- [ ] Malicious Pack fixtures show the error UI; no partial data
- [ ] Phone screenshots (390, light + dark) pass Hallmark audit; e2e + visual added
- [ ] PR merged: `feat(app): lecture packs and phone experience`

---

## Phase 14 — Privacy, Report a problem, analytics, headers
**Branch:** `feat/phase-14-trust` · **Ponytail:** OFF for UI, Lighter for config · **Read first:** SECURITY (all); PRD F-32–F-34
**Skills:** Cloudflare security-audit, Security Auditor agent, Hallmark, Humanizer

**Steps**
1. `/privacy` page with everything in SECURITY §11, plain words (Humanizer), solid surfaces, generous type.
2. **Report a problem:** dialog showing the exact sanitised fields → "Open on GitHub" (issue form prefilled) / "Copy details"; available in footer, app menu, every error screen.
3. **Vercel Web Analytics:** `<Analytics/>` in the root layout; "Don't count my visits" setting removes it; privacy page mentions it.
4. **Headers + CSP** in `vercel.json` (SECURITY §3) with build-time hashes for Next inline scripts; exact Hugging Face hosts from Spike A; self-hosted runtimes confirmed.
5. Run every flow on a preview deploy: **no CSP errors** in the console (models load, YouTube plays, analytics loads).
6. **Cloudflare security-audit** on the preview + **Security Auditor** agent on risky code; fix findings.
7. e2e "no content leaves" test (TESTING §6 flow 19).

**Done when**
- [ ] Privacy page live; Report opens a correctly prefilled issue with nothing private in it
- [ ] Analytics counts page views and turns off with the setting
- [ ] CSP active, zero CSP errors in all flows; audits clean
- [ ] PR merged: `feat: privacy, report a problem, analytics, security headers`

---

## Phase 15 — Landing page, the 4 effects, sample lecture
**Branch:** `feat/phase-15-landing` · **Ponytail:** **OFF** · **Read first:** DESIGN_SYSTEM §1, §8.3 (landing), §10; PRD F-30, F-31
**Skills:** Last30days (quick look at top product landings now) → UI UX Pro Max (direction) → Hallmark (builds) → GSAP skills + Lenis (scroll-scrub, clip-path, script morph) → Emil Kowalski + Claude Design (highlighter sweep, glass, logo) → Humanizer (copy)

**Steps**
1. Direction from UI UX Pro Max for the landing; Hallmark `study`.
2. **Hero:** "Find that part of any video." (highlighter sweep on "that part") + sub ("Search what was said, written and shown — in English, Hindi or Hinglish. Free, private, in your browser.") + "Search your own video" + "Try the sample" (when ready) + the **live product frame** in glass over the glow layer.
3. **Scroll-scrub demo** with the real components + sample/demo data (DESIGN_SYSTEM §10.2).
4. **Bento "what it can find":** speech · code on screen · slides · pictures · **Hinglish card with the script morph** (§10.4) · YouTube · your recordings · All Moments + Play all. Cards reveal with **clip-path** (§10.3).
5. **Privacy section:** "Your video never leaves your laptop" (laptop outline visual, clip-path reveal).
6. **Proof section:** built now, **hidden** until Phase 17's real numbers exist.
7. FAQ (free? uploaded? which videos? phone? YouTube? languages? Packs?) + final CTA + footer (Privacy · GitHub · Report a problem · made by Krishna).
8. **SEO:** title, description, OG image (from `brand:export`), favicons, `robots.txt`, `sitemap.xml`.
9. **Sample lecture pipeline:** `npm run build:sample -- --input <path-or-youtube-id+transcript>` precomputes everything into `public/samples/<name>/` (opens instantly, no processing). **The sample video is not decided yet** — build the pipeline and test it with a demo; keep "Try the sample" hidden and label any demo content "Demo". When Krishna provides the video (Appendix B), run it and un-hide.
10. Performance: no models/workers on `/`; GSAP + Lenis only on `/`; LCP < 2.5 s; 60 fps scroll.
11. Humanizer on all copy; Hallmark audit; screenshots.

**Done when**
- [ ] All 4 effects work, feel smooth (60 fps on Krishna's laptop), and respect reduced motion
- [ ] Live product frame + scroll demo use real components
- [ ] Lighthouse on preview `/`: Perf ≥ 90, A11y ≥ 95, BP ≥ 95, SEO ≥ 95
- [ ] Screenshots (light + dark, 1440/1280/390) approved by Krishna; Humanizer pass done
- [ ] PR merged: `feat(landing): landing page, effects, sample pipeline`

---

## Phase 16 — Tests + CI completion
**Branch:** `test/phase-16-ci` · **Ponytail:** Full · **Read first:** TESTING (all)
**Skills:** Playwright CLI, Vitest, Superpowers

**Steps**
1. Fill every suite in TESTING §2–6 that isn't complete yet (all 19 e2e flows, attack fixtures, migration harness).
2. Visual baselines for the full matrix (§6.1); axe on every screen (§6.2).
3. Lighthouse CI against the preview URL.
4. `npm run test:smoke` (real models, local).
5. CI = TESTING §11; branch protection requires it. Prove it: open a PR with a deliberately broken test → CI fails → revert.

**Done when**
- [ ] CI green with the full pipeline; the broken-test PR failed as expected
- [ ] Smoke test passes locally with recorded times
- [ ] PR merged: `test: complete e2e, visual, a11y and CI`

---

## Phase 17 — Evals
**Branch:** `feat/phase-17-evals` · **Ponytail:** Full · **Read first:** TESTING §8
**Skills:** Superpowers

**Steps**
1. Krishna labels ~70 questions across L1–L4 (TESTING §8.1–8.3); L1 can wait for the sample decision — run with L2–L4 first if needed.
2. Extend the Phase 3 `evals/run-search-eval.ts` to the full set (depth accuracy, latency, ablation A–F) and add `evals/report.py` (metrics, per-type, ablation, depth confusion matrix, charts). The early questions stay in the run as their own set.
3. WER (Fast vs Accurate, with/without subject words) and speed per tier.
4. Replace the early baseline with the full one in `evals/baseline.json` (`"set": "full"`); from here `npm run eval:check` gates on the full set.
5. Show the real numbers in the landing **Proof** section (un-hide) and prepare them for the README.

**Done when**
- [ ] `evals/reports/v1.0.md` with Hit@1, Hit@3, MRR, Recall@10, depth accuracy, latency, per-type, ablation, WER, speed
- [ ] Real numbers on the site (no rounding up)
- [ ] PR merged: `feat(evals): harness, baseline and report`

---

## Phase 18 — Polish, audits, real-world testing
**Branch:** `chore/phase-18-polish` · **Ponytail:** **OFF** for visual fixes · **Read first:** DESIGN_SYSTEM §15–16, TESTING §10, PRD (all ACs)
**Skills:** Impeccable + SlopScan + Design Auditor, Vercel web-design-guidelines, GStack `/qa`, Reality Checker, Superpowers verification

**Steps**
1. **Impeccable + SlopScan + Design Auditor** on every screen; fix everything.
2. **Vercel web-design-guidelines** audit; fix.
3. Keyboard-only walk-through of every flow; screen-reader labels; contrast in both themes and over glass.
4. **Manual matrix** (TESTING §10): browsers, devices (incl. forced Fast/WASM and a normal laptop), a full 3-hour lecture, Hinglish podcast, SQL tutorial, medical lecture with diagrams, Pack laptop → phone.
5. **Give it to 3–5 real users** (including at least one non-coding student, e.g. medical/physiotherapy). Collect feedback in `docs/feedback-v1.md`; fix what matters; put the rest in `docs/v2-ideas.md`.
6. Console clean in production build; no layout shift; bundle sizes within budget.
7. **GStack `/qa`** full pass; **Reality Checker** against every PRD acceptance criterion; Superpowers verification.

**Done when**
- [ ] Every PRD V1 feature verified one by one (checklist in `docs/PROGRESS.md`)
- [ ] All audits clean; matrix + 3-hour + weak-laptop results recorded
- [ ] Real-user feedback collected and the important fixes merged
- [ ] PR(s) merged: `chore: v1 polish and audits`

---

## Phase 19 — Ship V1
**Branch:** `docs/phase-19-release` · **Ponytail:** Lighter · **Read first:** global CLAUDE.md §9 (done checklist)
**Skills:** Vercel MCP, gh CLI, Diagram Design, Humanizer, Remotion (optional)

**Steps**
1. Final global §9 checklist (real phone, < 3 s page load, real content, working links, meta + favicon + OG, HTTPS, no console errors, README with diagram).
2. Merge → production deploy (Vercel MCP) → check `usekinora.vercel.app` end to end.
3. Tag **`v1.0.0`**; GitHub release with notes from `CHANGELOG.md`.
4. **README final:** logo, one-line pitch, real screenshots/GIF (light + dark), the eval numbers + ablation table, **Diagram Design** architecture diagram, how it works, privacy, run locally, licence (MIT); Humanizer pass.
5. Optional: 30–60 s **Remotion** launch video in `launch-video/` (separate from the app).
6. Drafts for Krishna to post himself: LinkedIn post (problem, demo GIF, what's different, eval number, link) and a short college WhatsApp message + a one-image "how to use".
7. Turn on Dependabot security updates; confirm branch protection.
8. `docs/PROGRESS.md` → "V1 shipped"; open `docs/v2-ideas.md` for feedback.

**Done when**
- [ ] Production live and working; `v1.0.0` tag + release exist
- [ ] README final with real screenshots, numbers and diagram
- [ ] LinkedIn post + college message drafted
- [ ] PR merged: `docs: v1.0.0 release`

---

## After V1
- Use it for 1–2 weeks; collect feedback in `docs/v2-ideas.md`.
- **V2** (extension, chat, notes, flashcards, quiz, heatmap): run Stage A → D again with Claude in chat — update the same 9 files and write `BUILD_PROMPT_V2.md`. V2 starts with: install the Chrome extension skill, move product components to `packages/ui` (screenshots must stay identical), Dexie `version(2)`.
- **V3** (own Hinglish Whisper, course-wide search, offline): same process; `hf-cli` to publish the model; it must beat the V1 WER baseline.
- `main` always = the working live version. New versions only on branches with previews.

---

## Appendix A — End-of-phase message (Claude Code → Krishna)
```
Phase N — <name>: DONE
✅ <each Done-when item> — <evidence: test output / screenshot / link>
📸 Screenshots: <paths or preview URL>
🔗 PR: <url> (merged) · Preview: <url>
📝 Decisions logged: <short list or "none">
⏭️ Next: Phase N+1 — <name>
🧹 Check /context — if Messages is large, run /clear. CLAUDE.md + docs/ keep everything.
Waiting for "next".
```

## Appendix B — Recording the sample lecture (only if Krishna records his own)
- **Tool:** OBS Studio (`winget install OBSProject.OBSStudio`), 1920×1080, 30 fps, MP4, quiet room, any decent mic.
- **Content (8–10 min, natural Hinglish):** intro (30 s) → explain a topic with a real-life example (1–2 min) → **a slide with a diagram** (1 min) → **VS Code dark theme, font 18+**: write code live (3–4 min) → say the key term clearly a few times in different places (so All Moments has several moments: one real explanation, one example, one passing mention) → **one part where code is shown but not said** → recap (30 s).
- Keep the original MP4 safe (evals L1). Upload as **Unlisted** on YouTube (or keep under ~40 MB for `/public/samples/`). Then: `npm run build:sample -- --input <file>`.
- Using someone else's lecture instead → only with written permission or a licence that allows redistribution, credited on the site.

## Appendix C — Troubleshooting (Windows)
| Problem | Fix |
|---|---|
| `/plugin …` doesn't work in the VS Code panel | Use `claude plugin …` in the terminal, then restart VS Code |
| `/mcp` doesn't show shadcn | Run the shadcn MCP command inside the project folder, fully restart VS Code |
| "running scripts is disabled" | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `chrome://gpu` shows WebGPU disabled | Update Chrome + NVIDIA drivers, set Chrome to High performance, restart |
| Native module errors after Node 26 | `npm rebuild` |
| Model downloads slow | Normal the first time (hundreds of MB); cached after |
| Fans spin while processing | Normal — the GPU is working; plug in the charger |
| Context getting big | `/context` → `/clear`; then "Please read CLAUDE.md, docs/PROGRESS.md, this phase's 'Read first' docs and its section in BUILD_PROMPT.md, then continue Phase N from where we stopped" (saves reading all docs every time) |
