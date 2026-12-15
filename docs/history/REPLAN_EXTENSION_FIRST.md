# REPLAN: Kinora V1 = Chrome extension (YouTube) + website

> **For Claude Code.** Krishna approved this replan on 2026-12-15. It changes **where Kinora runs and in what order we build it**. It does **not** change the engine, the 13 features, or the design system.
> Read this whole file first. Follow the steps in §9 exactly, and stop where it says to stop.

---

## 1. Why we are replanning

People watch lectures on **YouTube**. Almost nobody downloads a video just to search it. The old plan made the website (video files) V1 and the YouTube extension V2. That puts most users in V2.

**New rule:** YouTube comes first. **V1 = the Chrome extension on YouTube + the website.** Both ship together.

**Nothing built so far is thrown away.**
- Phase 0 (repo, CI, Vercel at usekinora.vercel.app) stays.
- Phase 1 (all spikes and model picks) stays: Apex/Swift, Silero, e5-small + RRF, SigLIP-B16, Tesseract with an automatic skip, Orama json, the 4-letter rule, the junk/repeat filter, the Quality plan.
- Phase 2 (`packages/core`) stays exactly as designed. The same engine runs in the extension and the website.

---

## 2. The product in one picture

**A user on YouTube:**
1. Opens any lecture (for example a 2-hour Python course).
2. Clicks the Kinora icon or presses the shortcut. The Kinora **side panel** opens next to the video.
3. Kinora reads the video's captions in a few seconds and shows "Ready".
4. They type "OOP inheritance" or "inheritance kab samjhaya".
5. They get **every moment**, each with a label (EXPLAINED / EXAMPLE / SHOWN / MENTIONED), yellow dots on **YouTube's own progress bar**, Next/Previous, "1 of 3", and **Play all**.
6. Clicking a moment jumps the YouTube video there.
7. Tabs: **Moments · Topics · Sheet**.
8. If a video has **no captions**, Kinora offers **Listen mode**: it transcribes the tab's audio on the device while the video plays (the Phase 1 models: Swift/Apex + Silero).

**A user on the website (usekinora.vercel.app):**
- **Landing page:** the showcase, with the big scroll effects, a main **"Add to Chrome"** button (to the Web Store listing), and a smaller **"Have a video file? Open it here"**.
- **/app:** video-file mode. Full pipeline (speech + screen text + pictures), with the **same panel** as the extension.
- **YouTube paste mode** stays on the website as a limited fallback (link + pasted transcript or .srt/.vtt), with the honest wording already in PRD.md.

---

## 3. New version map

### V1 — Extension + website (all 13 features)
| # | Feature | Extension (YouTube) | Website (files) |
|---|---|---|---|
| 1 | All Moments + depth labels | ✅ | ✅ |
| 2 | Play all | ✅ | ✅ |
| 3 | Ctrl+F feel (dots on timeline, N/P, "3 of 7") | ✅ dots on YouTube's progress bar | ✅ |
| 4 | Topic Index | ✅ | ✅ |
| 5 | Picture search (SigLIP) | ⚠️ only if spike X5 passes (frames captured while the video plays) | ✅ |
| 6 | Slides PDF | ⚠️ only if X5 passes | ✅ |
| 7 | Revision sheet | ✅ (times link back to YouTube) | ✅ |
| 8 | Copy code | ⚠️ only if X5 passes (OCR) | ✅ |
| 9 | Lecture Packs (.kinora) | ✅ stores the video id + index, **never the video** | ✅ |
| 10 | Search while processing | ✅ (captions are near-instant; Listen mode is progressive) | ✅ |
| 11 | Skip silence (Silero) | ✅ in Listen mode | ✅ |
| 12 | Subject words | ✅ | ✅ |
| 13 | Fix a word | ✅ | ✅ |

Extension-only: caption reading, Listen mode, dots on YouTube's progress bar, side panel, keyboard shortcut.

⚠️ means the feature ships on YouTube only if Phase X spikes prove it works reliably and stays inside Chrome Web Store and YouTube rules. If not, the UI says plainly: "Screen and picture search work with video files on the website."

### V2 — The AI layer (after V1 ships)
Chat with the lecture (Gemini Nano via Chrome's built-in AI / WebLLM), an AI lecture summary (Chrome Summarizer API where available), notes, flashcards, quiz, and an engagement heatmap.

### V3 — Own models + scale
Our own fine-tuned Hinglish Whisper on Hugging Face, course/playlist-wide search, offline/PWA, and other browsers (Firefox).

**Dropped:** the website "Capture mode" idea (getDisplayMedia on the website) from the Phase 12 open items. The extension does the same thing better (Listen mode + X5). Remove that item and log why in DECISIONS.md.

---

## 4. Design: nothing disappears

**DESIGN_SYSTEM.md stays in full.** Apply it to the extension too:
- **Everywhere (website + extension):** Iris & Lumen colors (Lumen yellow only for found moments, per D1), Geist Sans/Mono + Noto Sans Devanagari, the logo and its flip-card loader, dark mode, high-contrast/forced-colors solid glass (D5), accessibility, and copy voice.
- **The panel (identical in both):** the full **"13-feature look + motion" table** (highlighter sweep on matched words, moment cards animating in, dots popping onto the timeline, Play all transitions, label chips). In-app animation stays on **Motion**.
- **Liquid glass in the extension:** use it on the elements that **float over YouTube**: the mini bar/popup on the video, dot tooltips, and toasts. The side panel has nothing behind it, so there it uses the solid/tinted surface tokens and the glass tokens only where they render meaningfully.
- **Landing page only:** GSAP + ScrollTrigger + Lenis effects (scroll-scrub demo, clip-path reveal, script morph). That was already the rule in DESIGN_SYSTEM.md.
- **Panel width:** the extension side panel is user-resizable by Chrome (~320–500 px). Make the panel layout work from 320 px up, and keep the website's D2 widths (400/440/480 px).
- **Content-script UI on YouTube** (dots, mini bar, tooltips) renders inside a **Shadow DOM**, so YouTube's CSS and ours never clash.

### One panel, built once
Create **`packages/ui`**: the shared Kinora panel (search box, moment cards, labels, N/P, Play all, Topics, Sheet, Fix a word, settings) and the design tokens. Both `apps/web` and `apps/extension` import it. The panel talks to a small **PlayerAdapter** (already planned): a YouTube adapter (extension), a file adapter (website), and a YouTube-embed adapter (paste mode).

---

## 5. Architecture changes for the extension

These are planning notes. Verify each against current Chrome docs, and log the final choices in ARCHITECTURE.md + DECISIONS.md.
- **Manifest V3.** Side panel via the `chrome.sidePanel` API. Content script on `youtube.com/watch*` only (and `youtube.com/live*` only if trivial). Host permission is **youtube.com only**.
- **Permissions:** keep them minimal. `sidePanel`, `storage`, `scripting`/`activeTab` as needed. **`tabCapture` (Listen mode) is requested as an optional permission only when the user starts Listen mode.** No `<all_urls>`. Every permission must be explained in the Web Store listing.
- **Where the models run:** extension pages (side panel and/or an offscreen document) with WebGPU, falling back to WASM. Research which context fits best for long jobs (the side panel can close; an offscreen document survives). Workers + Comlink as on the website.
- **No remotely hosted code** (Web Store policy). The ONNX Runtime wasm, Tesseract and all JS are bundled inside the extension. Model **weights** download from the pinned Hugging Face revisions (data, not code) and are cached.
- **Model cache is per origin.** The extension and the website each download their models once. Show this honestly in onboarding ("one-time download of about X MB"). Apply the Quality plan: fast tier first, SigLIP and the accurate tier in the background, resumable downloads, a progress screen.
- **Captions:** read the video's caption track from the YouTube page (content script). Prefer manual captions over auto captions, and the video's own language. Handle: auto vs manual captions, Hindi/Devanagari captions (the phonetic key handles Roman↔Devanagari), translated tracks, and SPA navigation (YouTube changes videos without a page reload). This **will** break when YouTube changes its page, so build it behind one small adapter with good error messages and a fallback chain: caption track → transcript panel → Listen mode.
- **Storage:** IndexedDB/Dexie inside the extension origin, the same schema as DATABASE.md. Lectures are keyed by **YouTube video id**. Re-opening a video you already indexed loads instantly.
- **Build tool:** research a current MV3 framework for React + Vite monorepos (e.g. **WXT**, the current favourite, vs. plain Vite + CRXJS). WXT is **not** on the pre-approved list. Propose it in DECISIONS.md and ask Krishna before installing.
- **Website ↔ extension:** the landing page detects whether the extension is installed (via `externally_connectable` or a simple message) and switches the main button from "Add to Chrome" to "Open YouTube and try it".
- **Security:** the extension's CSP (`wasm-unsafe-eval` only as needed), no `eval`, captions treated as untrusted text (render with `textContent`), and the Packs import rules (zod, allowlist, size limits) apply in the extension too.

---

## 6. Chrome Web Store + legal

- One-time **$5** developer registration (Krishna pays it **after** testing with Load unpacked, as agreed).
- A **privacy policy page** on the website (`/privacy`), required for the listing. Short and true: everything runs on the device, no transcripts or videos leave it, opt-out analytics on the website only.
- Listing assets: icon set from the logo (16/32/48/128), screenshots, a short promo video/GIF, a description in the copy voice, a permission justification for each permission, and the "single purpose" statement ("Search inside YouTube lectures and jump to any moment").
- **YouTube rules:** never download videos or audio files. Reading captions and transcribing audio/frames **while the user watches** stays on the device and is never stored as media. Add a short "YouTube Terms" risk note in SECURITY.md, and keep Packs from YouTube to **index + video id only, never media**.
- Edge/Brave users can install from the Chrome Web Store too. Mention it on the landing page later.

---

## 7. New phase map (renumber BUILD_PROMPT.md to match)

Keep every useful detail from the old phases. Move it, don't delete it. Where an old phase's content goes, say so in a short "moved from old Phase N" note.

| New phase | Content |
|---|---|
| 0 ✅ | Setup (done) |
| 1 ✅ | Tech spikes (done) |
| 2 ⏳ | `packages/core` (unchanged, in progress) |
| **X** (new, right after 2) | **Extension spikes**, Phase 1-style, in a dev-only extension build. **X1** caption reading on 20+ real YouTube lectures (manual/auto, English, Hindi, Hinglish, none), success rate + speed. **X2** side panel + WebGPU model load + a Swift transcription inside the extension. **X3** dots injected into YouTube's progress bar + seeking via the player, surviving SPA navigation and theater/fullscreen. **X4** Listen mode: tabCapture audio → Silero → Swift/Apex at 1×/1.5×/2× playback, accuracy vs captions. **X5** frame capture from YouTube's `<video>` while it plays → OCR + SigLIP (works? tainted canvas? speed? rules?), which decides ⚠️ features 5/6/8 on YouTube. **X6** model cache/storage + reopen speed in the extension origin. **X7** Web Store policy + permission review. Results in `docs/spike-results.md` (extension section) and decisions in DECISIONS.md. Gate: Krishna approves which YouTube features ship. |
| 3 | `packages/ml`: pipeline + models (old Phase 3, plus the tests moved from Phase 2: fp16-vs-q8 Pack test, e5 prefix test) |
| 4 | Design system, logo, and **`packages/ui`** shared tokens + base components |
| 5 | The shared **Kinora panel** in `packages/ui`: the 13 features' panel UI with the full look + motion table, against mock data, plus Storybook/visual tests if planned |
| 6 | **Extension shell:** MV3, side panel, content script (Shadow DOM), YouTube PlayerAdapter, caption adapter, dots, shortcut, onboarding + model download screen |
| 7 | **Extension features wired end-to-end on YouTube:** search, moments, Play all, Topics, Sheet, Subject words, Fix a word, Packs, Listen mode (+ features 5/6/8 if X5 passed) |
| 8 | **Website app (files):** /app workspace, file PlayerAdapter, full pipeline, same panel |
| 9 | **Website YouTube paste mode** (limited fallback) + the "Can't play inside Kinora" embed-blocked message |
| 10 | **Landing page:** showcase effects (GSAP/ScrollTrigger/Lenis), Add to Chrome, extension detection, /privacy |
| 11 | Security headers, CSP, COOP/COEP (`credentialless`) for /app/** only, extension CSP |
| 12 | Analytics (opt-out, website only), Report a problem (prefilled GitHub Issues) in both |
| 13 | Evals: the full ~70-question set **including YouTube caption-based lectures**, Hinglish WER (Krishna's corrected transcript), depth-label method pick |
| 14 | Real-user testing: Slow 4G, 4–6× CPU throttle, WASM-only, a low-end laptop profile, **on real YouTube lectures in the extension** |
| 15 | Web Store listing + Load-unpacked test by Krishna → pay $5 → submit → review |
| 16 | Ship V1: website release + extension published, README, demo video, CHANGELOG, tag |

Adjust the numbering if a phase is clearly too big or too small, but keep this **order**: engine → extension spikes → ml → design/ui → panel → extension → website → landing → hardening → evals → testing → store → ship. Keep the Quality plan items attached to their new phases.

---

## 8. Docs to update (all of them, in one PR)

- **PRD.md:** versions (§3 above), the per-surface feature table, the "website vs extension" section rewritten, the YouTube promise ("Search any YouTube lecture right on YouTube"), metrics, risks (YouTube page changes, Web Store review, per-origin model downloads).
- **ARCHITECTURE.md:** extension architecture (§5), `packages/ui`, the PlayerAdapters, the caption adapter, model contexts, messaging, routes, budgets.
- **DESIGN_SYSTEM.md:** §4 above (extension application, glass on floating elements, Shadow DOM, 320 px+ panel). Keep everything else.
- **DATABASE.md:** extension storage, lectures keyed by YouTube video id, Packs for YouTube = index + video id only.
- **SECURITY.md:** extension permissions, extension CSP, no remote code, the YouTube Terms note, captions as untrusted input, privacy policy.
- **TESTING.md:** extension e2e (Playwright loading the unpacked extension), the YouTube caption fixtures plan (no committed YouTube text, use `evals/private/`), the new evals.
- **CODE_STYLE.md:** `packages/ui` boundaries (the UI never imports models directly; it talks through interfaces).
- **CLAUDE.md:** the folder → docs → skills map with `apps/extension` and `packages/ui`, quick facts (V1 = extension + website), and the Ponytail table (Ponytail stays **OFF** for all frontend design/animation/effects work, extension UI included).
- **BUILD_PROMPT.md:** the new phase map (§7) with the full per-phase detail (branch, Ponytail mode, skills, steps, "Done when"). Archive the old one to `docs/history/BUILD_PROMPT_pre-replan.md` first.
- **docs/plans/v1-plan.md:** the roadmap + Quality plan mapped to the new phases.
- **DECISIONS.md:** one entry per change (extension-first, the new version map, `packages/ui`, Capture mode dropped, per-origin cache, Web Store/privacy, the YouTube Terms approach).
- **PROGRESS.md, CHANGELOG.md, README.md:** updated.

---

## 9. Exact steps for Claude Code

1. **Save Phase 2 safely.** On `feat/phase-2-core`, make sure everything is committed (design doc etc.). Don't merge it yet.
2. **Branch from main:** `docs/replan-extension-first`.
3. **Archive** the current BUILD_PROMPT.md to `docs/history/BUILD_PROMPT_pre-replan.md`.
4. **Research first** (Last30days / docs, keep it short, save findings to `docs/research.md` under "Extension replan"): current MV3 side panel + offscreen + tabCapture patterns, WebGPU in extension pages, reading YouTube caption tracks from a content script in 2026, WXT vs alternatives, Chrome Web Store policies (remote code, permissions, single purpose, privacy policy). Flag anything in this file that research shows is wrong or risky.
5. **Update every doc** in §8 to match §1–§7. Where research changed something, follow the research and log it in DECISIONS.md.
6. **Self-check:** no doc still says "V1 = website only" or "extension = V2". Grep for "V2" and "extension" and fix the stale lines. The 13 features, the Phase 1 picks, the Quality plan and DESIGN_SYSTEM's effects are all still present.
7. **Commit**, open a PR, and **STOP. Show Krishna:**
   - the new phase map (table),
   - the per-surface feature table,
   - anything research said was risky or changed,
   - the list of new dependencies that need his approval (e.g. WXT).
   Wait for his OK before merging.
8. **After he approves:** squash-merge, then **rebase `feat/phase-2-core` on main** and continue Phase 2. If `packages/core` needs anything new for the extension (e.g. a caption-track parser for YouTube's format), add it to the Phase 2 task list and tell Krishna.

**Rules:** don't install anything that isn't pre-approved without asking. Update PROGRESS.md and commit after each step. Don't poll long jobs constantly. If the usage limit gets close, save to PROGRESS.md and stop at a safe point.
