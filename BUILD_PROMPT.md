# BUILD_PROMPT.md — Kinora V1 (extension-first replan, 2026-12-15)

> **Paste this into Claude Code (VS Code panel), from the `D:\projects\Kinora` folder:**
>
> *"Please read CLAUDE.md fully, then every file in docs/, then this BUILD_PROMPT.md. Then start Phase 0. Follow every step in order and never skip one. At the end of each phase, show me the 'Done when' checklist with every box ticked and the evidence (screenshots, test output, links), remind me to check /context, and wait for me to say 'next' before starting the next phase. If any step is impossible or a bad idea, stop and tell me the alternative before changing anything."*
>
> (Start the message with "Please" — a message starting with `/` is read as a command.)

**V1 in one line:** search what was **said**, **written on screen** and **shown** in any YouTube lecture (Chrome extension, right next to the video) or your own video files (website) — every moment, which ones explain it, Play all — in English, Hindi or Hinglish, privately and free, in the browser.

> **Replanned 2026-12-15** (`docs/history/REPLAN_EXTENSION_FIRST.md`). The pre-replan version of this file: `docs/history/BUILD_PROMPT_pre-replan.md`.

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
5. **Build one section at a time:** build → **Playwright MCP screenshot** (desktop 1440, laptop 1280, phone 390 · light + dark; extension: panel at 320 and 480 px and the YouTube overlay) → compare with `docs/DESIGN_SYSTEM.md` → audit (Hallmark for UI) → fix → test → commit.
6. **Tests with the code** (TDD for `packages/core`). Keep CI green.
7. **Review:** GStack `/review` on the branch diff; fix findings.
8. **PR:** `gh pr create` with the PR template filled (screenshots for UI) → CI green → open the Vercel preview and check it (extension changes: Load unpacked from the branch build and check it on YouTube) → merge (squash) → delete branch.
9. **Records:** update `docs/PROGRESS.md` (done / next / open issues), `docs/DECISIONS.md` (anything decided), `CHANGELOG.md`.
10. **End of phase (show Krishna):**
    - the "Done when" list with every box ticked and evidence
    - what's next
    - "Check `/context` — if Messages is large, run `/clear`. CLAUDE.md and docs/ keep everything."
    - then **wait for "next"**.

---

## 3. Phase map

> **Replanned 2026-12-15** (`docs/history/REPLAN_EXTENSION_FIRST.md`): V1 = the Chrome extension on YouTube + the website. The old map is in `docs/history/BUILD_PROMPT_pre-replan.md`. Every old step was moved, not deleted; each phase says where its steps came from ("moved from old Phase N"). Order: engine → extension spikes → ml → storage → design/ui → panel → extension → website → landing → hardening → tests → evals → real-user testing → store → ship.

| # | Phase | Ponytail | Main skills |
|---|---|---|---|
| 0 ✅ | Setup, research, plan | Lighter | Last30days, Superpowers, gh, Vercel MCP, shadcn MCP |
| 1 ✅ | Tech spikes | Full | transformers-js, HF MCP, Context7, Playwright MCP |
| 2 ✅ | `packages/core` — the search brain (+ YouTube caption parsing) | Full | Superpowers TDD, Matt Pocock, Karpathy, Context7 |
| **X** | **Extension spikes** (X1–X7) | Full | `chrome-extensions` skill, Context7 (WXT, Chrome APIs), transformers-js, Playwright MCP |
| 3 | `packages/ml` — workers + pipeline (website page **and** extension offscreen document) | Full | transformers-js, HF MCP, Context7, Addy Osmani |
| 4 | `packages/db` storage + Lecture Pack format | Full | Context7 (Dexie, fflate), Matt Pocock, Security Auditor |
| 5 | Design system, logo, `packages/ui` tokens + base components, website shell | **OFF** | UI UX Pro Max, Color Expert, Hallmark, Taste, Interface, shadcn MCP, Emil Kowalski, Claude Design |
| 6 | The shared **Kinora panel** in `packages/ui` | **OFF** | same design set |
| 7 | **Extension shell** | OFF (UI) / Full (plumbing) | `chrome-extensions` skill, Context7 (WXT, Chrome APIs), design set for every visible surface |
| 8 | **Extension features end-to-end on YouTube** | OFF (UI) / Full (plumbing) | same + Security Auditor |
| 9 | Website: Library, add-a-video, processing view | **OFF** | design set |
| 10 | Website: workspace on files, screen features, Packs UI, phone | **OFF** | design set + Context7 (pdf-lib, Shiki) |
| 11 | Website YouTube paste mode (limited fallback) | **OFF** | design set + Context7 (YouTube IFrame API) |
| 12 | Landing page, `/privacy`, Add to Chrome + extension detection, sample lecture | **OFF** | UI UX Pro Max, Hallmark, GSAP skills, Emil Kowalski, Claude Design, Humanizer, Last30days |
| 13 | Trust: headers, CSP, COOP/COEP, extension CSP, analytics, Report a problem | OFF (UI) / Lighter (config) | Cloudflare audit, Security Auditor, Humanizer |
| 14 | Tests + CI completion (website + extension) | Full | Playwright CLI, Vitest, Superpowers |
| 15 | Evals (incl. YouTube caption lectures) | Full | Superpowers |
| 16 | Polish, audits, real-world testing (incl. real YouTube in the extension) | **OFF** (visual fixes) | Impeccable, SlopScan, Design Auditor, Vercel guidelines, GStack `/qa`, Reality Checker |
| 17 | Chrome Web Store: listing, Load-unpacked test by Krishna, US$5, submit, review | Lighter | `chrome-extensions` skill (Part 2: publishing), Humanizer, Cloudflare audit, Security Auditor |
| 18 | Ship V1: website release + extension published | Lighter | Vercel MCP, gh, Diagram Design, Humanizer, Remotion (optional) |

**Old → new phase numbers:** old 3 → 3 · old 4 → 4 · old 5 → 5 · old 6–7 → 9 (website screens; shared parts → 6) · old 8 → 6 (panel) + 10 (website workspace) · old 9 → 6 · old 10 → 6 (UI) + 10 (wiring) · old 11 → 6 (UI) + 10 (wiring) · old 12 → 11 · old 13 → 6 (Pack sheets) + 10 (phone) · old 14 → 12 (`/privacy` page) + 13 · old 15 → 12 · old 16 → 14 · old 17 → 15 · old 18 → 16 · old 19 → 18.

---

## Phase 0 — Setup, research, plan ✅ (done 2026-12-11; kept as it was run)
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
   - `apps/extension/README.md` placeholder (it said the extension was V2; the 2026-12-15 replan made it V1).
   - Root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `test:smoke`, `eval`, `eval:report`, `eval:check`, `brand:export`, `build:sample`.
4. Create `docs/PROGRESS.md`, `docs/DECISIONS.md` (seed with ARCHITECTURE §18), `docs/plans/`, `CHANGELOG.md`, `README.md` (short placeholder), `LICENSE` (MIT — **ask Krishna what name to put as the copyright holder**).
5. `.github/`: `ISSUE_TEMPLATE/bug_report.yml` (issue form: what happened, steps, expected, app version, page, browser, OS, device tier, WebGPU, error code), `pull_request_template.md` (CODE_STYLE §12), `workflows/ci.yml` (lint → typecheck → test → build for now; e2e added in Phase 5).
6. **shadcn:** initialise shadcn/ui in `apps/web` (Tailwind + tokens placeholder). In the repo root run `npx shadcn@latest mcp init --client claude`; ask Krishna to restart VS Code/Claude Code and confirm `/mcp` shows **shadcn Connected**.
7. **GitHub:** `gh repo create Krishna141414/kinora --public --source . --remote origin --push` (description: "Find that part of any video — in-browser AI search for what was said, written and shown."). Topics: `whisper`, `webgpu`, `transformers-js`, `semantic-search`, `hinglish`, `nextjs`.
8. **Vercel** (Vercel MCP; CLI as backup): create/link project **`kinora`**, root directory `apps/web`, framework Next.js. Production domain: `usekinora.vercel.app` (`kinora.vercel.app` and `kinora-app` were taken; Vercel's `kinora-lake.vercel.app` stays as an alias). Confirm a preview deploy works (blank page OK). Ask Krishna to click **Enable Web Analytics** in the Vercel dashboard (used in Phase 14).
9. **Branch protection** on `main` (via `gh api` or Krishna in GitHub settings): PR required, CI required, no force-push.
10. **Plan V1:** `/superpowers:brainstorm` + `/superpowers:write-plan` over the PRD and this file → `docs/plans/v1-plan.md` (phases with risks; remapped by the replan).

**Done when**
- [ ] `npm run dev / build / lint / typecheck / test` all succeed
- [ ] shadcn MCP Connected; transformers-js skill available
- [ ] GitHub repo `kinora` exists with CI running; Vercel preview URL works; branch protection on
- [ ] `docs/research.md`, `docs/plans/v1-plan.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `CHANGELOG.md`, `LICENSE` exist
- [ ] PR merged: `chore: scaffold Kinora monorepo`

---

## Phase 1 — Tech spikes (prove the risky parts first) ✅ (done 2026-12-15; kept as it was run)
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

## Phase 2 — `packages/core` (the search brain, no UI) ✅ (done 2026-12-16)
**Branch:** `feat/phase-2-core` · **Ponytail:** Full · **Read first:** ARCHITECTURE §5.7–7 + §11.2, DATABASE §2.1 + §6, TESTING §2
**Skills:** Superpowers (TDD), Matt Pocock, Karpathy, Context7 (Orama)

**Goal:** all pure logic, test-first, runs in browser **and** Node (needed by evals, the website and the extension). Design: `docs/plans/phase-2-design.md`.

**Steps** (write the tests first for each)
1. **Types + zod schemas:** Lecture, Segment, Window, Frame, TopicSegment, Topic, Moment, Depth, Tag, Source, Settings, Pack manifest; branded ids; `Result`/`KinoraError`. **Added by the replan:** Lecture `transcriptSource` (`asr | captions | listen | paste`), `captionTrack?`, `listenedRanges?`, `models.asr/vad/ocr` optional, a refinement that `sourceType: 'youtube'` needs a valid 11-char `youtubeId` and no `file`; error codes `E_YT_NO_CAPTIONS`, `E_YT_CAPTIONS_READ`, `E_LISTEN_PERMISSION` (ARCHITECTURE §14).
2. **Parsers:** YouTube "Show transcript" copy formats (timestamp line + text line; same-line; `h:mm:ss`/`mm:ss`/`m:ss`; chapter headings; blank lines; lines without timestamps merge into the previous line; end = next start, last +5 s), `.srt`, `.vtt`; clear errors; linear-time on 5 MB. **Added by the replan:** **YouTube caption json3** (events with `tStartMs`/`dDurationMs` and `segs[].utf8`; auto tracks with word pieces, appended/rolling events and newline-only events deduped) and **transcript-panel rows** (`{ time: "1:23", text }[]`) → speech segments.
3. **Phonetic key** exactly as ARCHITECTURE §7.0 with ≥ 40 pair tests, **including ≥ 5 English technical words written in Devanagari** the way Hindi auto-captions write them (e.g. इनहेरिटेंस ↔ inheritance).
4. **Segmenting + windows:** merge/split ASR output ≤ 15 s at sentence ends; 25 s windows, 50% overlap, `segmentIds` kept, `textPhonetic` filled. **Added:** caption cues without punctuation (auto captions) split on pauses/time, not sentence ends.
5. **Vocab:** `packages/core/vocab/{general,sql,dsa,webdev,ml-ai,medical-physio}.json` — each with 80–200 terms + an abbreviations map (e.g. ACL, PCL, ROM, MMT, TENS, DBMS, SQL, DDL, DML, CTE, BFS, DFS, DP, API, DOM, CNN, RNN, LLM, RAG…) + `cues.json` (teach/example cues, EN + Hinglish). Loader + validation; post-correction function (phonetic match, conservative). The medical/physio list is built from **MeSH (NLM)**, with the MeSH version, source credit and licence in the file, marked `"status": "sourced"` (Krishna, 2026-12-15).
6. **Topics:** topic segmentation (ARCHITECTURE §5.8) + Topic Index builder (§5.9) with stopword lists (EN + Hinglish); works with no slide titles (caption lectures).
7. **Search:** query pipeline (§7.1), Orama schema + RRF fusion of the keyword/phonetic and vector rankings (not Orama's hybrid mode; see DECISIONS 2026-12-14) + weights file, code detection + screen boost, picture-score merge interface, keyword-first then meaning results.
8. **Moments:** hits → merge → extend within topic segment → cap → dedupe → jump point → features → depth labels → both sorts (§7.3–7.5). All thresholds/weights in one config file. **Added:** a captions-only fixture lecture (no screen data never counts against a moment).
9. **Exporters:** `.txt`, `.srt`, `.vtt`, revision-sheet Markdown (escaped; YouTube times as `youtu.be/<id>?t=` links).
10. **Pack:** manifest + file schemas, binary layouts, checksum helpers, upgrade-converter scaffold (for `packFormat` > 1 later). **Added:** YouTube Packs = index + video id only: the entry allowlist for `sourceType: 'youtube'` has no `thumbs/` or `slides/`.
11. **Sanitisers:** Report-a-problem sanitiser (**added:** `surface: 'website' | 'extension'` and the extension version as fields; YouTube video ids stripped like file names), download filename sanitiser.
12. Index serialise → restore gives identical results.

**Done when**
- [ ] `npm run test` green; `packages/core` coverage ≥ 90%
- [ ] ≥ 40 phonetic pairs pass (≥ 5 Devanagari-written English terms); ≥ 6 transcript fixtures + json3 (manual, auto, Devanagari) + transcript-panel fixtures parse
- [ ] Moments fixture lecture: EXPLAINED / EXAMPLE / SHOWN / MENTIONED labelled correctly; sort orders correct; captions-only fixture correct
- [ ] Works in Node (a tiny script searches a fixture lecture)
- [ ] PR merged: `feat(core): parsers, phonetic search, moments, topics, vocab, exporters, pack schema`

---

## Phase X — Extension spikes (prove YouTube works first) ✅ (done 2026-12-21)
**Branch:** `feat/phase-x-extension-spikes` · **Ponytail:** Full · **Read first:** ARCHITECTURE §11, SECURITY §10, `docs/research.md` (Extension replan E1–E10)
**Skills:** `chrome-extensions` skill (installed; WXT's docs win where they differ, WXT generates the manifest), Context7 (WXT, Chrome sidePanel/offscreen/tabCapture/runtime), transformers-js, HF MCP, Playwright MCP, Superpowers

**Goal:** Phase 1-style spikes in a **dev-only extension build** (Load unpacked, never published) that prove the YouTube side works, and decide which ⚠️ features (picture search, Slides PDF, Copy code) ship on YouTube.

**Setup:** `apps/extension` with **WXT** (pre-approved, exact pin) (`@wxt-dev/module-react`, approved 2026-12-16, is installed in Phase 7 with the real panel; the lab pages are plain TypeScript), `npm run dev:extension`, `.gitignore` for `.output/`, `.wxt/`, `*.zip`, `*.crx`. Spike code lives under `apps/extension/entrypoints/lab*` and is excluded from release builds (like `/lab`). Uses `packages/core` from Phase 2 and the Phase 1 lab model code (the community Swift port is allowed here because nothing ships; Phase 3 swaps in our own export). Raw results go to `evals/private/spikes/extension/` (gitignored); no YouTube text is ever committed.

**X1 — Caption reading** on **20+ real YouTube lectures** (manual / auto captions; English, Hindi, Hinglish; one or more with none). For each method of the caption chain (player-loaded captions via a MAIN-world hook → transcript panel → none): success rate, time to text, cue count vs duration, Devanagari vs Roman, translated-track handling, SPA navigation between videos. Confirm research E1 (re-fetching the caption URL returns nothing) and that we never need to.
**X2 — Side panel + models:** panel opens from icon + shortcut; WebGPU adapter in the offscreen document (and the side panel, for comparison); load Swift + e5 there; transcribe a 2-minute clip; measure load time and RTF vs the Phase 1 tab numbers; panel closed mid-job → the offscreen job keeps going. Try cross-origin isolation (manifest COEP/COOP) for multi-threaded WASM.
**X3 — Dots + player control:** Lumen dots injected into YouTube's progress bar in a Shadow DOM; seek/play/pause through the page `<video>`; survives SPA navigation, theater, fullscreen, ads, hover-expanded bar.
**X4 — Listen mode:** optional `tabCapture` permission flow → stream id → offscreen document → audio played back (no muted tab) → Silero → Swift/Apex at **1×, 1.5×, 2×** playback; RTF, whether it keeps pace, WER vs the video's manual captions, seeking/pausing handling, CPU-only (WASM) run.
**X5 — Frames on YouTube:** frames from the page `<video>` (canvas) and from the tabCapture video track while it plays → change detection → OCR + SigLIP. Does it work (taint, DRM, black frames)? Speed and readable % at YouTube's quality levels? Any Web Store or YouTube-rules problem? **This decides features 5/6/8 on YouTube.**
**X6 — Storage + cache:** model cache in the extension origin (download once, survives restart), Dexie in the extension, reopen speed for an indexed video id, quota.
**X7 — Web Store + permissions review:** the final permission list with a justification each, `tabCapture` as optional, no remote code (ORT/Tesseract bundled), CSP, single purpose, privacy policy needs, YouTube Terms risk; a dry-run of the listing's privacy questions.

**Output:** `docs/spike-results.md` → new "Extension spikes" section (a table per spike), DECISIONS (caption chain, model context, isolation yes/no, permission list, ⚠️ feature verdicts), research updates if anything changed.

**Done when**
- [ ] X1–X7 run with numbers recorded (X1 on ≥ 20 lectures)
- [ ] A YouTube lecture becomes searchable from its captions in the dev build, with moments jumping the video
- [ ] Listen mode transcribes a caption-less video with the audio still playing
- [ ] Krishna has reviewed the results and **approved which YouTube features ship** (incl. 5/6/8)
- [ ] PR merged: `feat(extension-lab): spikes for captions, side panel, dots, listen mode, frames, storage, store policy`

---

## Phase 3 — `packages/ml` (workers and the pipeline)
**Branch:** `feat/phase-3-ml` · **Ponytail:** Full · **Read first:** ARCHITECTURE §5–6 + §11, CODE_STYLE §7, SECURITY §4
**Skills:** transformers-js skill, Hugging Face MCP, Context7 (Transformers.js, Mediabunny, Tesseract.js, Orama, Comlink), Addy Osmani, Superpowers

**Goal:** a swappable ML layer that streams results, never blocks the UI, survives a closed tab or side panel, can be faked in tests, and runs **both in a website page and in the extension's offscreen document**. (Moved from old Phase 3, unchanged except the bold parts.)

**Steps**
0. **First step (Krishna, 2026-12-14):** our own ONNX export of `Oriserve/Whisper-Hindi2Hinglish-Swift` (see `docs/plans/v1-plan.md` Phase 3), plus the default-model check (term recall + WER).
1. **Registry** with the Phase 1 entries (pinned revisions, sizes, licences).
2. **Device tiers** + override.
3. **Self-hosting script** (`scripts/copy-runtime.ts`, runs before build/dev): copies ORT wasm → `apps/web/public/ort/` **and `apps/extension/public/ort/`**, Tesseract worker/core/traineddata → `public/tesseract/` (both), VAD files if vad-web. Configure Transformers.js (`env.allowLocalModels = false`, wasm paths) and Next config stubs per the docs.
4. **Download manager:** progress per file, retry with backoff, cache, "remove models", phone consent hook, Fast tier first (Quality plan §3). Works in the extension origin too.
5. **media.worker:** streaming audio (16 kHz mono chunks) + frame sampler (640 px) + fallbacks; cancellable. **Plus a MediaStream audio source** (Listen mode) that stamps chunks with video playback time.
6. **VAD stage** (Phase 1 choice) with exact timestamp remap; silence regions output.
7. **asr.worker:** Whisper streaming, language handling (once per lecture), repeat/junk filter, subject words (post-correction per Spike E), live segments, ETA.
8. **vision.worker:** change detection, slide grouping + sharpness, Tesseract OCR with line boxes (automatic per-lecture skip), code/slide/picture tags, Copy-code layout rebuild, CLIP image embeddings (batched between ASR chunks on GPU).
9. **embed.worker:** batched window embeddings + warm query embeddings; CLIP text embeddings for queries. One embed function adds the e5 prefixes.
10. **index.worker:** Orama index, **live inserts** (search while processing), periodic snapshots, query API returning moments via `@kinora/core`. **Caption input path:** parsed caption segments → windows → embeddings → index with no ASR.
11. **Orchestrator:** typed event stream, tier scheduling, checkpoints after every chunk, resume from checkpoint, cancel → paused, WebGPU device-lost → WASM fallback, background-tab handling, progress hooks (`document.title` on the website; panel badge in the extension), Wake Lock + Notifications hooks (website UI wires them in Phase 9).
12. **FakeMlProvider** implementing every worker interface (instant, deterministic), usable in both hosts.
13. `/lab`: run the full real pipeline on a 10-minute video with a live event log; "Export lecture data" button for evals (DATABASE §9).
14. **Early eval gate** (TESTING §8.1a): export the Phase 1 test clips with `/lab` **and one YouTube caption lecture from the Phase X build**; Krishna labels ~15 questions (+2 on the caption lecture) in `evals/questions-early.jsonl` (~1 hour); write `evals/run-search-eval.ts` (Node, real `@kinora/core` + the same embedding model; Hit@1, Hit@3, MRR, Recall@10 in TypeScript, no Python yet); save `evals/baseline.json` (`"set": "early"`); make `npm run eval` and `npm run eval:check` real. From Phase 4 on, the search-quality gate (CLAUDE.md §4.2 rule 5) applies.
15. **Moved from Phase 2 (Krishna, 2026-12-15):** e5 prefix test; fp16-vs-q8 Lecture Pack compatibility test.

**Done when**
- [ ] `/lab` processes a 10-minute video end to end (speech, screen, pictures, windows, topics, index) with live events
- [ ] The same pipeline runs inside the Phase X extension build's offscreen document (captions path + a Listen-mode chunk stream)
- [ ] Searching mid-processing returns results from the processed part
- [ ] Cancel at any stage leaks no workers; resume continues from the checkpoint
- [ ] No main-thread task > 200 ms during processing (Performance panel screenshot)
- [ ] WASM fallback path works with WebGPU disabled
- [ ] `FakeMlProvider` used by tests; ML logic coverage ≥ 80%
- [ ] `npm run eval:check` passes against the early baseline
- [ ] PR merged: `feat(ml): registry, workers, streaming pipeline, checkpoints`

---

## Phase 4 — `packages/db` storage + Lecture Pack format
**Branch:** `feat/phase-4-storage` · **Ponytail:** Full · **Read first:** DATABASE (all), SECURITY §5.1
**Skills:** Context7 (Dexie, fflate, File System Access), Matt Pocock, Superpowers TDD, **Security Auditor** agent

(Moved from old Phase 4; now a shared package so both origins use the same code.)

**Steps**
1. Create `packages/db` (`@kinora/db`, `file:` dependency like the others); move the ESLint "Dexie only here" rule from `apps/web/lib/db/**` to `packages/db/**`.
2. Dexie `kinora` schema v1 exactly as DATABASE §2; repositories (§3) with batched writes, incl. `getByYoutubeId` / `upsertYoutube`.
3. Wire the orchestrator to repositories (progressive saving + checkpoints), in a website page and in the offscreen document.
4. Re-link flow (§4): handle → permission → picker fallback → verify (name/size/lastModified → fingerprint). YouTube lectures need none.
5. Storage helpers: estimate, persist, space check before processing, Clear all data, Remove downloaded models.
6. **Migration harness** test (ready for V2).
7. **Pack export/import** in a worker exactly as DATABASE §6, incl. index rebuild on import and the YouTube rules (no media, video id required, ask before replacing an existing lecture for the same video).
8. All **attack fixtures** (TESTING §5) rejected with no partial writes. Run the **Security Auditor** agent on the Pack code and fix findings.

**Done when**
- [ ] Repository + migration + Pack tests green (fake-indexeddb)
- [ ] Reload → lectures still there; reopen is instant; re-link works with handle and picker; a YouTube lecture is found by video id
- [ ] Pack round trip gives identical search results (file and YouTube Packs); every attack fixture rejected
- [ ] Security Auditor findings fixed
- [ ] PR merged: `feat(db): dexie schema v1, repositories, re-link, lecture packs`

---

## Phase 5 — Design system, logo, `packages/ui` foundations, website shell
**Branch:** `feat/phase-5-design-system` · **Ponytail:** **OFF** · **Read first:** DESIGN_SYSTEM (all, incl. §8.5), CODE_STYLE §5–6
**Skills:** UI UX Pro Max (direction first) → Color Expert → Hallmark → Taste + Interface Skills → shadcn MCP → Emil Kowalski + Claude Design (Motion)

**Goal:** the whole look and feel — Iris & Lumen, Liquid Glass, motion, logo — in **`packages/ui`**, used by the website and the extension, before any product screen. (Moved from old Phase 5; target changed from `apps/web/styles` to `packages/ui`.)

**Steps**
1. **UI UX Pro Max:** give it DESIGN_SYSTEM §1–8 and get the direction for the website shell, the panel (website workspace **and** 320–500 px side panel), the YouTube overlay (dots, mini bar), library and landing → `docs/plans/design-direction.md`. Hallmark `study` on the same.
2. **Create `packages/ui`** (`@kinora/ui`, `file:` dependency): Tailwind setup that both Next.js and WXT/Vite can consume; ESLint boundaries (no `ml`/`db`/Dexie/Transformers.js/Next/`chrome.*`) and the no-colour-literal rule extended to it.
3. **Tokens** (Color Expert): `packages/ui/styles/tokens.css` (light + dark, every token in DESIGN_SYSTEM §3), Tailwind theme mapping (start the `@theme` block with `--color-*: initial;`), shadcn variable mapping. Contrast report for every pair (incl. glass over glow, over video, and over YouTube's player) → `docs/plans/contrast.md`.
4. **Glass:** `styles/glass.css` exactly as DESIGN_SYSTEM §6 incl. both fallbacks + the in-app "Reduce transparency" setting (`data-reduce-transparency`); check it inside a Shadow DOM too. Ask Krishna about the 22 vs 16 px blur test and "no glass inside glass" (research #15).
5. **Motion tokens:** `styles/motion.ts` (§7.1) + `useReducedMotion` wiring + reduce-motion setting.
6. **Fonts:** Geist Sans, Geist Mono, Noto Sans Devanagari via `next/font` on the website; **bundled font files for the extension** from `@fontsource-variable/geist`, `geist-mono` and `noto-sans-devanagari` (OFL, approved 2026-12-16); type scale utilities (§4).
7. **Theme:** `next-themes` on the website (`attribute="class"`, `defaultTheme="system"`, `enableSystem`), `suppressHydrationWarning`, glass theme toggle; the same pre-paint approach for extension pages. Verify **no white flash** on hard reload in dark.
8. **shadcn components** via the MCP into `packages/ui`: button, input, textarea, dialog, sheet, command, dropdown-menu, popover, tooltip, tabs, toggle-group, switch, checkbox, progress, scroll-area, badge, card, skeleton, separator, sonner. Restyle to tokens (glass where DESIGN_SYSTEM §6.2 says). Move the Phase 0 `apps/web/components/ui/button.tsx` there.
9. **Logo** (Claude Design + Color Expert): `packages/ui/src/brand/KinoraMark.tsx` + `KinoraLogo.tsx` exactly per DESIGN_SYSTEM §9 (variants light/dark/onIris/small; states idle/loading/found with the §9.4 motion; reduced motion = still). Script `npm run brand:export` → `apps/web/public/brand/` (SVGs, favicon.ico, 16–512 PNGs, apple-touch, OG image template) **and the extension icons (16/32/48/128)**. Compare with the canvas reference.
10. **Website shell:** glass pill nav (logo, Library, theme toggle, settings, GitHub), solid main area, footer (Privacy · GitHub · **Report a problem** placeholder · "Runs in your browser"). Settings sheet skeleton. Phone detection (`lib/device`) + phone shell.
11. **Glow layer** component (DESIGN_SYSTEM §3.2) for landing/hero and behind floating UI.
12. **Shared UI primitives:** segmented control (glass, gliding pill), tag chip, depth label + duration bar (and the unlabelled state), time stamp (mono, tabular), highlighter-sweep text, glass toast, skeletons.
13. **Playwright e2e + visual setup** (TESTING §6.1): add the e2e job to CI; a dev-only `/dev/ui` route in `apps/web` (excluded from production like `/lab`) renders the primitives for screenshots; first baselines of the shell + primitives (light/dark/reduced-transparency × 1440/1280/390). Add an "update snapshots" CI job (baselines only from Linux CI). Switch the `web` Vitest project to `happy-dom`.
14. Hallmark `audit` + Color Expert contrast check; fix everything.

**Done when**
- [ ] Tokens only (no colour literals in `apps/web` or `packages/ui`, lint enforced); contrast report all passing
- [ ] Glass looks iOS-like and falls back to solid with reduced transparency / no backdrop-filter, also inside a Shadow DOM
- [ ] Logo matches DESIGN_SYSTEM §9 in all variants, sizes and states; favicons, OG and extension icons generated
- [ ] No white flash; theme toggle works; reduced motion respected
- [ ] Shell + primitives screenshots approved by Krishna (light + dark, desktop + phone)
- [ ] PR merged: `feat(ui): design system, liquid glass, logo, packages/ui, website shell`

---

## Phase 6 — The shared Kinora panel (`packages/ui`)
**Branch:** `feat/phase-6-panel` · **Ponytail:** **OFF** · **Read first:** PRD F-05, F-10, F-13–F-20, F-23–F-29, §6; DESIGN_SYSTEM §7.3, §8.1–8.2, §8.5; ARCHITECTURE §7–8; CODE_STYLE §2
**Skills:** UI UX Pro Max, Hallmark, Interface Skills, shadcn MCP (command), Emil Kowalski + Claude Design, Context7

**This is the product. Spend the most care here.** One panel, built once, against **mock data**: fake `PanelServices` + a fake `PlayerAdapter`, so it is finished before either host wires it.

**Steps** (UI parts moved from old Phases 6, 7, 8, 9, 10, 11, 13)
1. **Contracts:** `PanelServices` (search, lecture data, corrections, Packs, settings, Report) and `PlayerAdapter` types in `packages/ui`; fakes for tests and the dev route.
2. **Layouts:** side-panel layout from **320 px** (tabs Moments · Topics · Sheet) and the website workspace panel (400/440/480 px; tabs Moments · Transcript · Topics · Slides), same components.
3. **Finder** (`Ctrl/Cmd+K`): results as you type (debounced), keyword/phonetic first then meaning merge, **expansion chips** (e.g. "ACL → anterior cruciate ligament"), "3 of 7" counter (NumberFlow), ‹ › (old 8).
4. **All Moments:** cards (time range, depth label + duration bar or no label when confidence is low, tag chips, highlighted preview with sweep, thumbnail when present), sort segmented control (Best / Time), "7 moments · 14 min", cascade motion; picture results with thumbnail + glass lightbox and a help note that picture search understands English descriptions best (old 8, 10).
5. **The jump + Ctrl+F feel** as panel behaviour: seek via `PlayerAdapter`, N/P and Enter/Shift+Enter, Esc, keyboard-only path, live-region announcements (old 8).
6. **Play all controller** (pure TS, unit-tested with the fake adapter) + glass pill ("2 of 7 · GROUP BY", ‹ › ■, segmented progress), manual-seek pause + Resume, finish summary (old 9).
7. **Topic Index tab:** textbook-index typography, A–Z rail, mini sparkline per topic, clip-path reveal on open, tap → morph into that topic's All Moments (old 9).
8. **Sheet tab / Revision sheet:** paper-like view from any search, highlights, times (YouTube times as `?t=` links), thumbnails when present; **PDF via print stylesheet** (motion stripped, page breaks, both themes print light); Markdown export (old 11).
9. **Fix a word:** inline edit (Iris-tint underline), "Fix all N", undo, "Search updated" toast (old 11).
10. **Slides tab** (website only; not on YouTube, Phase X verdict 2026-12-21): bento gallery with deal-in motion, select/deselect, "Download PDF (N slides)" with progress ring and an optional timestamp footer (pdf-lib lazy) (old 10). **CodeBlock** with Shiki (the only `dangerouslySetInnerHTML`), copy → tick morph + toast (old 10).
11. **Subject words picker**, **model download screen** component (logo loading motion, size, time left, per-origin note), **processing/partial states** ("Searching 1h 12m of 3h so far", processed range) (old 6, 7).
12. **Pack sheets:** Share Pack (options, size shown) and Open Pack (glass drop zone, import progress) (old 13).
13. Empty/no-result states with suggestions + Topic shortcuts; keyboard help (`?`); error states with the Report button slot.
14. A dev-only `/dev/panel` route in `apps/web` renders the panel at 320/400/440/480 px with fixture lectures (file + captions-only); Playwright screenshots + axe on it.

**Done when**
- [ ] With fixture data: "group by" lists every moment with labels (and an unlabelled one), best explanations first; a Hinglish query and a code query each "jump" (fake adapter) with the sweep/glow
- [ ] Play all, N/P, Topic Index, Sheet print (Devanagari prints correctly), Fix a word, Pack sheets all work against the fakes
- [ ] Panel works from 320 px to 480 px; keyboard-only path complete
- [ ] Screenshots (light + dark, all widths) pass Hallmark audit; unit + visual + axe tests added
- [ ] PR merged: `feat(ui): the kinora panel`

---

## Phase 7 — Extension shell
**Branch:** `feat/phase-7-extension-shell` · **Ponytail:** OFF for every visible surface, Full for plumbing · **Read first:** ARCHITECTURE §11, SECURITY §10, DESIGN_SYSTEM §8.5, Phase X results
**Skills:** `chrome-extensions` skill (WXT's docs win where they differ), Context7 (WXT, Chrome APIs), Hallmark, Interface Skills, Emil Kowalski + Claude Design, Matt Pocock

**Goal:** a production extension skeleton built from what Phase X proved: everything is wired, nothing is searched yet.

**Steps**
1. **Manifest + permissions** exactly as SECURITY §10 (from X7); WXT config; release builds exclude the Phase X lab entrypoints.
2. **Service worker:** typed message router (zod), side panel enabled only on YouTube watch tabs, icon + keyboard shortcut (`commands`), offscreen document lifecycle (one, created on demand).
3. **Side panel host:** mounts the Phase 6 panel with extension `PanelServices` (messages to the offscreen document) and the YouTubePageAdapter (messages to the content script).
4. **Content script:** video-id + SPA navigation tracking, **YouTubePageAdapter**, **caption adapter** (the X1 chain made production: MAIN-world hook → transcript panel → offer Listen mode, with error codes), **Shadow DOM UI**: dots on the progress bar, glass mini bar, tooltips, toasts.
5. **Offscreen document:** hosts `packages/ml` + `packages/db` (from Phases 3–4).
6. **Onboarding + model download screen** (first run, per-origin size note, shortcut, privacy promise).
7. **CI:** `npm run build:extension` (wxt build) in CI; lint/typecheck/test cover `apps/extension`; the Playwright extension harness (TESTING §6.3) with the local fake YouTube page; add any new required check to branch protection (Krishna or `gh api`). Confirm Vercel's install still works with the extension workspace present.

**Done when**
- [ ] Load unpacked: panel opens from icon and shortcut on watch pages only; onboarding + model download work on a fresh profile
- [ ] On the fake YouTube page and on one real video: captions are read into the offscreen document; dots render; SPA navigation, theater and fullscreen handled
- [ ] Extension e2e (flows 1, 3, 5, 6, 11 of TESTING §6.3) green in CI
- [ ] Screenshots of every extension surface (panel 320/480, overlay in 3 player modes, light + dark) pass Hallmark audit
- [ ] PR merged: `feat(extension): shell, side panel, caption adapter, dots, onboarding`

---

## Phase 8 — Extension features end-to-end on YouTube
**Branch:** `feat/phase-8-extension-features` · **Ponytail:** OFF (UI) / Full (plumbing) · **Read first:** PRD F-37–F-42 + §6, ARCHITECTURE §11, SECURITY §5.3a + §10
**Skills:** same as Phase 7 + **Security Auditor** agent

**Steps**
1. Captions → segments → windows → embeddings → topics → index in the offscreen document; "Ready" in seconds; keyword search before the models finish.
2. **Search, moments, dots, N/P, Play all, Topics, Sheet** (print from an extension page), **Subject words**, **Fix a word**, all through the Phase 6 panel.
3. **Library:** recent indexed videos (by video id), instant reopen, delete.
4. **Packs:** export (index + video id only) and import in the side panel.
5. **Listen mode** (from X4): permission flow, playback routed back, live transcript, progress = heard ranges, stop/pause/seek handling, panel close/reopen.
6. Features 5/6/8 (picture search, Slides PDF, Copy code) **only if Krishna approved them at the Phase X gate**; else the panel's plain note.
7. Errors: every error state with a Report button (dialog arrives in Phase 13).
8. **Security Auditor** on the caption adapter, MAIN-world hook, messaging and Pack import; fix findings. Eval gate on any search change.

**Done when**
- [ ] On a real 2-hour YouTube lecture: "group by"-style queries list every moment with labels; dots match; Play all works; a Hinglish query on Hindi auto-captions jumps right
- [ ] Listen mode makes a caption-less video searchable while it plays, audio audible throughout
- [ ] Reopen an indexed video → instant; a Pack from the extension opens on another profile
- [ ] Extension e2e flows 1–11 green; screenshots pass Hallmark audit; Security Auditor findings fixed
- [ ] PR merged: `feat(extension): search, moments, play all, topics, sheet, packs, listen mode`

---

## Phase 9 — Website: Library, add-a-video, processing view
**Branch:** `feat/phase-9-web-library` · **Ponytail:** **OFF** · **Read first:** PRD F-01–F-12, F-28, F-36; DESIGN_SYSTEM §8.2 (#10, #11), §8.3
**Skills:** UI UX Pro Max, Hallmark, Interface Skills, shadcn MCP, Emil Kowalski + Claude Design

(Moved from old Phases 6 and 7.)

**Steps**
1. `/app` **Library**: bento grid of lecture cards (thumbnail, title, duration, status chip: Processing % / Paused · Resume / Ready / Error), rename, delete (confirm), storage used. "Add a video" card first.
2. **Empty state:** big drop zone + "Paste a YouTube link" + "Open a Lecture Pack" + "Try the sample" (hidden until the sample exists) + a pointer to the extension for YouTube.
3. **Drop zone** (drag anywhere in `/app`): type/duration checks, clear messages (F-01). Phone → Pack message (F-36).
4. **Before-processing sheet:** title, language segmented control, **Subject words** (Phase 6 picker), toggles (Read text on screen, Understand pictures, Notify me when done, Keep laptop awake), tier line with "change", space check.
5. **Model download screen** (Phase 6 component).
6. **Processing view:** stage list (Extracting audio → Skipping silence → Transcribing % + ETA → Reading the screen → Understanding pictures → Building search), live transcript, search while processing in the panel, skip-silence stat + faint gaps, notify + keep-awake (permissions only when ticked), `document.title` progress, background-tab notice, cancel → Paused → Resume from checkpoint, error states with Report.
7. Wire to the orchestrator + repositories; the lecture appears in the Library immediately with live progress; when the index is ready → smooth hand-off into the workspace (Phase 10).

**Done when**
- [ ] MP4, MP3 and an unsupported MKV behave correctly; > 3 h rejected kindly
- [ ] A 10-minute real video shows live transcript the whole time; early search works; close at ~40% → Resume continues from ~40%
- [ ] Model download progress shows and is skipped on the next visit
- [ ] Screenshots (light + dark, 1440/1280/390) pass Hallmark audit; e2e + visual tests added
- [ ] PR merged: `feat(web): library, add-a-video, processing view`

---

## Phase 10 — Website: workspace on files, screen features, Packs UI, phone
**Branch:** `feat/phase-10-web-workspace` · **Ponytail:** **OFF** · **Read first:** PRD F-09, F-13–F-29, F-36; DESIGN_SYSTEM §8.1–8.3; ARCHITECTURE §5.4–5.6, §8, §10
**Skills:** UI UX Pro Max, Hallmark, Interface Skills, Emil Kowalski + Claude Design, Context7 (pdf-lib, Shiki)

(Moved from old Phases 8, 10, 11 (wiring) and 13.)

**Steps**
1. Workspace layout exactly as DESIGN_SYSTEM §8.1 (top bar, glass finder bar, player, the Phase 6 panel).
2. **FileAdapter** + re-link on open; player with the glass controls pill (play/pause, time, scrubber, speed, volume, fullscreen); timeline with moment dots, silence gaps, processed range.
3. **Transcript tab:** virtualised, synced highlight, auto-scroll with "Back to current line", click to jump, screen text inline with code/slide icon in mono; the jump's line sweep + glow.
4. **Screen features wired:** picture channel into moments, Slides tab with real keyframes + PDF, Copy code from real frames.
5. **Fix a word wired:** re-embed affected windows + index update, saved in `corrections`, in Packs.
6. **Exports menu:** `.txt`, `.srt`, `.vtt`, revision sheet (PDF/MD), Slides PDF, Lecture Pack.
7. **Packs on the website:** `/app/pack`, drop anywhere in `/app`; dots fill the timeline on success; re-link prompt (YouTube ready / pick file); a Pack from the extension opens here.
8. **Phone layouts** complete (DESIGN_SYSTEM §8.3): finder on top, player, bottom sheet tabs, docked Play all pill, processing-blocked message, embedding-model consent. Real test: laptop Pack → WhatsApp → Android phone → search + Play all.

**Done when**
- [ ] On a real SQL-style lecture file: every moment listed with sensible labels; a Hinglish query and a code query jump right; picture queries find the right frames; Slides PDF has no duplicates; Copy code gives runnable simple snippets
- [ ] Transcript smooth on a 3-hour lecture; fixed words searchable at once, survive reload, undo works
- [ ] Laptop → phone Pack test passes (screenshots from the phone); extension Pack opens on the website
- [ ] Screenshots (light + dark, 1440/1280/390, incl. print preview) pass Hallmark audit; e2e + visual + axe added
- [ ] PR merged: `feat(web): workspace, screen features, packs, phone`

---

## Phase 11 — Website YouTube paste mode (limited fallback)
**Branch:** `feat/phase-11-web-youtube` · **Ponytail:** **OFF** · **Read first:** PRD F-02; ARCHITECTURE §8, §11.7; SECURITY §5.3
**Skills:** Hallmark, Interface Skills, Context7 (YouTube IFrame API)

(Moved from old Phase 12, now a fallback.)

**Steps**
1. `/app/youtube`: link field (strict id parsing) → player preview (youtube-nocookie) → transcript paste panel with the 3-step visual guide (+ `.srt`/`.vtt` upload); honest wording, and "On Chrome? The extension does this on YouTube itself."
2. Parse → segments → windows → embeddings → topics → index → saved as `youtube` lecture with `transcriptSource: 'paste'`.
3. **YouTubeEmbedAdapter** (polling time): the panel works — moments, jump, Play all, Topic Index, revision sheet (with `?t=` links), Fix a word. Slides/pictures/copy code hidden with a short reason.
4. The "Can't play inside Kinora" message when the owner blocks embedding (search still works; times open YouTube).
5. Test with a real Hinglish podcast transcript (kept in `evals/private/`).

**Done when**
- [ ] A real 1-hour+ Hinglish podcast: "paise bachane wala part"-style queries jump the embed to the right moment
- [ ] Bad link / bad paste / embed-blocked show clear messages
- [ ] Saved in Library; reopening is instant
- [ ] Screenshots pass Hallmark audit; e2e (player mocked) + visual added
- [ ] PR merged: `feat(web): youtube paste mode`

---

## Phase 12 — Landing page, `/privacy`, Add to Chrome, sample lecture
**Branch:** `feat/phase-12-landing` · **Ponytail:** **OFF** · **Read first:** DESIGN_SYSTEM §1, §8.3 (landing), §10; PRD F-30–F-32, F-42; SECURITY §11
**Skills:** Last30days (quick look at top product landings now) → UI UX Pro Max (direction) → Hallmark (builds) → GSAP skills + Lenis (scroll-scrub, clip-path, script morph) → Emil Kowalski + Claude Design (highlighter sweep, glass, logo) → Humanizer (copy)

(Moved from old Phase 15, plus the `/privacy` page from old Phase 14 step 1.)

**Steps**
1. Direction from UI UX Pro Max for the landing; Hallmark `study`.
2. **Hero:** "Find that part of any video." (highlighter sweep on "that part") + sub (e.g. "Search what was said, written and shown in any YouTube lecture or your own videos — in English, Hindi or Hinglish. Free, private, in your browser.") + main CTA **"Add to Chrome"** (Web Store link; switches to **"Open YouTube and try it"** when the extension is detected, F-42) + smaller **"Have a video file? Open it here"** + the **live product frame** in glass over the glow layer (the real panel next to a YouTube-like player).
3. **Extension detection** (`lib/extension`): `externally_connectable` ping, zod-checked reply, no flash of the wrong button (reserve the button width).
4. **Scroll-scrub demo** with the real components + sample/demo data (DESIGN_SYSTEM §10.2).
5. **Bento "what it can find":** speech · code on screen · slides · pictures · **Hinglish card with the script morph** (§10.4) · on YouTube · your recordings · All Moments + Play all. Cards reveal with **clip-path** (§10.3).
6. **Privacy section:** "Your video never leaves your laptop" (laptop outline visual, clip-path reveal).
7. **Proof section:** built now, **hidden** until Phase 15's real numbers exist.
8. FAQ (free? uploaded? which videos? YouTube? extension permissions? phone? languages? Packs? Edge/Brave?) + final CTA + footer (Privacy · GitHub · Report a problem · made by Krishna).
9. **`/privacy`** with everything in SECURITY §11 (it is also the extension's privacy policy), plain words (Humanizer), solid surfaces, generous type.
10. **SEO:** title, description, OG image (from `brand:export`), favicons, `robots.txt`, `sitemap.xml`.
11. **Sample lecture pipeline:** `npm run build:sample -- --input <path-or-youtube-id+transcript>` precomputes everything into `public/samples/<name>/` (opens instantly, no processing). **The sample video is not decided yet** — build the pipeline and test it with a demo; keep "Try the sample" hidden and label any demo content "Demo". When Krishna provides the video (Appendix B), run it and un-hide.
12. Performance: no models/workers on `/`; GSAP + Lenis only on `/`; LCP < 2.5 s; 60 fps scroll.
13. Humanizer on all copy; Hallmark audit; screenshots.

**Done when**
- [ ] All 4 effects work, feel smooth (60 fps on Krishna's laptop), and respect reduced motion
- [ ] Live product frame + scroll demo use real components; the main button switches with the extension installed
- [ ] `/privacy` live and complete
- [ ] Lighthouse on preview `/`: Perf ≥ 90, A11y ≥ 95, BP ≥ 95, SEO ≥ 95
- [ ] Screenshots (light + dark, 1440/1280/390) approved by Krishna; Humanizer pass done
- [ ] PR merged: `feat(landing): landing page, privacy, add to chrome, sample pipeline`

---

## Phase 13 — Trust: headers, CSP, COOP/COEP, extension CSP, analytics, Report a problem
**Branch:** `feat/phase-13-trust` · **Ponytail:** OFF for UI, Lighter for config · **Read first:** SECURITY (all); PRD F-33–F-34
**Skills:** Cloudflare security-audit, Security Auditor agent, Hallmark, Humanizer

(Moved from old Phase 14; the replan's "hardening" and "analytics + report" phases are one phase here, as before, because they are tested together under the CSP.)

**Steps**
1. **Report a problem** (both surfaces): dialog showing the exact sanitised fields (incl. surface + version) → "Open on GitHub" (issue form prefilled) / "Copy details"; footer, app menu, extension panel menu, every error screen. Update `.github/ISSUE_TEMPLATE/bug_report.yml` with a surface field and the extension version.
2. **Vercel Web Analytics** (website only): `<Analytics/>` in the root layout; "Don't count my visits" removes it; privacy page mentions it.
3. **Website headers + CSP** in `vercel.json` (SECURITY §3) with build-time hashes for Next inline scripts; exact Hugging Face hosts; self-hosted runtimes confirmed. **COOP/COEP** on `/app/**` only (DECISIONS 2026-12-15): `credentialless` first, `require-corp` fallback; check `crossOriginIsolated`, model downloads, self-hosted files, Analytics.
4. **Extension CSP + isolation:** final `extension_pages` CSP (SECURITY §10), and manifest COEP/COOP only if X2/X6 showed the gain; check model downloads and every extension flow with it.
5. Run every flow on a preview deploy and the unpacked extension: **no CSP errors** in any console.
6. **Cloudflare security-audit** on the preview + **Security Auditor** agent on risky code (both surfaces); fix findings.
7. e2e "no content leaves" tests (TESTING §6 flow 19, §6.3 flow 10).

**Done when**
- [ ] Report opens a correctly prefilled issue with nothing private in it, from both surfaces
- [ ] Analytics counts website page views and turns off with the setting; the extension has none
- [ ] CSP active on both surfaces, zero CSP errors in all flows; audits clean
- [ ] PR merged: `feat: report a problem, analytics, security headers, extension csp`

---

## Phase 14 — Tests + CI completion
**Branch:** `test/phase-14-ci` · **Ponytail:** Full · **Read first:** TESTING (all)
**Skills:** Playwright CLI, Vitest, Superpowers

(Moved from old Phase 16, plus the extension suites.)

**Steps**
1. Fill every suite in TESTING §2–6 that isn't complete yet (all website e2e flows, all extension flows §6.3, attack fixtures, migration harness).
2. Visual baselines for the full matrix (§6.1, incl. the extension panel widths and the YouTube overlay); axe on every screen (§6.2).
3. Lighthouse CI against the preview URL.
4. `npm run test:smoke` (real models, local), incl. the extension on real YouTube lectures.
5. CI = TESTING §11; branch protection requires it. Prove it: open a PR with a deliberately broken test → CI fails → revert.

**Done when**
- [ ] CI green with the full pipeline (website + extension); the broken-test PR failed as expected
- [ ] Smoke test passes locally with recorded times
- [ ] PR merged: `test: complete e2e, visual, a11y and CI`

---

## Phase 15 — Evals
**Branch:** `feat/phase-15-evals` · **Ponytail:** Full · **Read first:** TESTING §8
**Skills:** Superpowers

(Moved from old Phase 17, plus YouTube caption lectures.)

**Steps**
1. Krishna labels ~70 questions across L1–L5 (TESTING §8.1–8.3), **including YouTube caption lectures (L3, L5)**; L1 can wait for the sample decision — run with L2–L5 first if needed.
2. Extend the Phase 3 `evals/run-search-eval.ts` to the full set (depth accuracy, latency, ablation A–F) and add `evals/report.py` (metrics, per-type, ablation, depth confusion matrix, charts). The early questions stay in the run as their own set.
3. WER (Fast vs Accurate, with/without subject words), **Hinglish WER** from Krishna's corrected ~20-min transcript, Listen mode vs captions, caption read success rate (X1 set), and speed per tier.
4. Depth-label method + cut-off confirmed on the full set (Quality plan §2).
5. Replace the early baseline with the full one in `evals/baseline.json` (`"set": "full"`); from here `npm run eval:check` gates on the full set.
6. Show the real numbers in the landing **Proof** section (un-hide) and prepare them for the README and the store listing.

**Done when**
- [ ] `evals/reports/v1.0.md` with Hit@1, Hit@3, MRR, Recall@10, depth accuracy, latency, per-type, ablation, WER (incl. Hinglish), YouTube caption + Listen mode numbers, speed
- [ ] Real numbers on the site (no rounding up)
- [ ] PR merged: `feat(evals): harness, baseline and report`

---

## Phase 16 — Polish, audits, real-world testing
**Branch:** `chore/phase-16-polish` · **Ponytail:** **OFF** for visual fixes · **Read first:** DESIGN_SYSTEM §15–16, TESTING §10, PRD (all ACs), `docs/plans/v1-plan.md` Quality plan §4
**Skills:** Impeccable + SlopScan + Design Auditor, Vercel web-design-guidelines, GStack `/qa`, Reality Checker, Superpowers verification

(Moved from old Phase 18, plus the replan's real-user testing on YouTube.)

**Steps**
1. **Impeccable + SlopScan + Design Auditor** on every screen, website and extension; fix everything.
2. **Vercel web-design-guidelines** audit; fix.
3. Keyboard-only walk-through of every flow; screen-reader labels; contrast in both themes, over glass and over YouTube.
4. **Manual matrix** (TESTING §10): browsers, devices (incl. forced Fast/WASM and a normal laptop), a full 3-hour lecture, Hinglish podcast, SQL tutorial, medical lecture with diagrams, Pack laptop → phone, **the extension on real YouTube lectures** (manual/auto/no captions, Listen mode, a playlist).
5. **Slow setups** (Quality plan §4): main flows with DevTools "Slow 4G" + 4–6× CPU throttling and one WASM-only run, **in the extension and on the website**, plus a low-end laptop profile; timings recorded in `docs/feedback-v1.md`.
6. **Give it to 3–5 real users** (including at least one non-coding student, e.g. medical/physiotherapy), mostly through the extension on their own YouTube lectures. Collect feedback in `docs/feedback-v1.md`; fix what matters; put the rest in `docs/v2-ideas.md`.
7. Console clean in production builds; no layout shift; bundle sizes within budget (ARCHITECTURE §13, incl. the content script).
8. **GStack `/qa`** full pass; **Reality Checker** against every PRD acceptance criterion; Superpowers verification.

**Done when**
- [ ] Every PRD V1 feature verified one by one, per surface (checklist in `docs/PROGRESS.md`)
- [ ] All audits clean; matrix + 3-hour + slow-setup + real-YouTube results recorded
- [ ] Real-user feedback collected and the important fixes merged
- [ ] PR(s) merged: `chore: v1 polish and audits`

---

## Phase 17 — Chrome Web Store
**Branch:** `chore/phase-17-web-store` · **Ponytail:** Lighter · **Read first:** SECURITY §10, PRD F-32, `docs/spike-results.md` (X7)
**Skills:** `chrome-extensions` skill (Part 2: listing, permission justifications, privacy disclosures, `references/webstore/review-checklist.md`), Humanizer (listing copy), Cloudflare security-audit + Security Auditor (permissions/data review), Playwright MCP (screenshots)

**Steps**
1. **Listing assets:** icon set from the logo (16/32/48/128, `brand:export`), 1280×800 screenshots of the real extension on YouTube (light + dark), small promo tile, a short promo video/GIF, a description in the copy voice (Humanizer), the single-purpose statement ("Search inside YouTube lectures and jump to any moment"), a justification per permission, privacy policy link (`/privacy`), data-use disclosures (nothing collected).
2. Re-check the current Web Store policies (remote code, permissions, July 2026 data/disclosure update) against the build; update SECURITY §10 if anything changed.
3. **Release build** from a tag-ready commit: `wxt zip`; version = manifest = upcoming tag.
4. **Krishna tests with Load unpacked** (the zip's contents) on his laptop and, if possible, a second machine; fix anything found.
5. **Krishna pays the US$5** developer fee (after the Load-unpacked test, as agreed), with 2FA on the account; Krishna submits (Claude prepares every field).
6. Review: answer reviewer questions; if rejected, fix on a `fix/` branch and resubmit. The website does not wait on the review.

**Done when**
- [ ] Listing complete and accurate; permission justifications match the manifest
- [ ] Krishna's Load-unpacked test passed
- [ ] Submitted; review approved (or the open reviewer question is written in PROGRESS)
- [ ] PR merged: `chore: chrome web store listing`

---

## Phase 18 — Ship V1
**Branch:** `docs/phase-18-release` · **Ponytail:** Lighter · **Read first:** global CLAUDE.md §9 (done checklist)
**Skills:** Vercel MCP, gh CLI, Diagram Design, Humanizer, Remotion (optional)

(Moved from old Phase 19, plus the extension release.)

**Steps**
1. Final global §9 checklist (real phone, < 3 s page load, real content, working links, meta + favicon + OG, HTTPS, no console errors, README with diagram), plus the extension: installed from the store on a clean profile, works on a real lecture.
2. Merge → production deploy (Vercel MCP) → check `usekinora.vercel.app` end to end; the landing's "Add to Chrome" points to the live listing.
3. Tag **`v1.0.0`**; GitHub release with notes from `CHANGELOG.md` and the extension zip attached.
4. **README final:** logo, one-line pitch, real screenshots/GIF of the extension on YouTube and the website (light + dark), the eval numbers + ablation table, **Diagram Design** architecture diagram, how it works, privacy, install (store + Load unpacked), run locally, licence (MIT); Humanizer pass.
5. Optional: 30–60 s **Remotion** launch video in `launch-video/` (separate from the app).
6. Drafts for Krishna to post himself: LinkedIn post (problem, demo GIF, what's different, eval number, links) and a short college WhatsApp message + a one-image "how to use".
7. Turn on Dependabot security updates; confirm branch protection.
8. `docs/PROGRESS.md` → "V1 shipped"; open `docs/v2-ideas.md` for feedback.

**Done when**
- [ ] Website live and working; extension live on the Chrome Web Store; `v1.0.0` tag + release exist
- [ ] README final with real screenshots, numbers and diagram
- [ ] LinkedIn post + college message drafted
- [ ] PR merged: `docs: v1.0.0 release`

---

## After V1
- Use it for 1–2 weeks; collect feedback in `docs/v2-ideas.md`.
- **V2** (the AI layer: chat with the lecture, AI summary, notes, flashcards, quiz, heatmap): run Stage A → D again with Claude in chat — update the same 9 files and write `BUILD_PROMPT_V2.md`. V2 starts with: Dexie `version(2)` (`notes`, `flashcards`, `quizzes`, `chats`), Vercel AI Elements for the chat UI in `packages/ui`, Gemini Nano / Chrome built-in AI checks in the extension.
- **V3** (own Hinglish Whisper, course/playlist-wide search, offline, Firefox): same process; `hf-cli` to publish the model; it must beat the V1 WER baseline.
- `main` always = the working live version. New versions only on branches with previews; the store gets only tagged releases.

---

## Appendix A — End-of-phase message (Claude Code → Krishna)
```
Phase N — <name>: DONE
✅ <each Done-when item> — <evidence: test output / screenshot / link>
📸 Screenshots: <paths or preview URL>
🔗 PR: <url> (merged) · Preview: <url>
📝 Decisions logged: <short list or "none">
⏭️ Next: Phase <next> — <name>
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
