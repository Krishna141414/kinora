# TESTING — Kinora (how we prove it works, and keep it working)

> **Skills for this file**
> - **Superpowers** — TDD for `packages/core`; verification-before-completion at the end of every phase.
> - **Playwright CLI** — e2e, visual screenshot tests, accessibility (axe). **Playwright MCP** — quick visual checks while building.
> - **Vitest** (+ Testing Library, fake-indexeddb) — unit, component and storage tests.
> - **GStack `/qa`** — QA pass at the end of each feature phase. **Reality Checker** agent — "does it really work?" against `docs/PRD.md` acceptance criteria.
> - **Design Auditor** — part of the final checklist (typography/spacing/a11y).
>
> **Rule:** nothing is "done" until its tests pass, its screenshots look right in light + dark, and the eval gate (if search/ML was touched) is green.

---

## 1. Layers
| Layer | Tool | Runs in CI | Covers |
|---|---|---|---|
| Unit | Vitest | ✅ | `packages/core` logic, ML non-model logic, sanitisers |
| Storage | Vitest + fake-indexeddb | ✅ | repositories, cascades, migrations, Pack import/export |
| Component | Vitest + Testing Library + happy-dom | ✅ | tricky components (finder, moments list, segmented controls) |
| E2E | Playwright + `FakeMlProvider` | ✅ (Chromium) | every user flow in the PRD (website) |
| Extension E2E | Playwright, Chromium persistent context with the **unpacked extension** + a local **fake YouTube watch page** + `FakeMlProvider` | ✅ (Chromium) | every extension flow (§6.3); CI never opens youtube.com |
| Visual | Playwright `toHaveScreenshot` | ✅ | key screens × themes × widths |
| Accessibility | `@axe-core/playwright` + keyboard flows | ✅ | no serious/critical violations |
| Performance | Lighthouse CI | ✅ (on preview URL) | landing + privacy budgets |
| Real-model smoke | Playwright headed, real models | ❌ local only | full pipeline on real clips; the extension on real YouTube lectures |
| Evals | `evals/` runner + report | ❌ local (gate before merge) | search quality, transcription quality, speed |

---

## 2. Unit tests — `packages/core` (test-first)
Coverage target: **≥ 90% lines** in `packages/core`, **≥ 80%** in non-model `packages/ml` logic.
| Suite | Must include |
|---|---|
| `parse` | ≥ 6 real-shaped YouTube "Show transcript" copies (own or synthetic text), `h:mm:ss`/`mm:ss`/`m:ss`, chapter headings, lines without timestamps, `.srt`, `.vtt`, **YouTube caption json3** (manual track; auto track with word-level pieces, rolling/appended events and newline-only events; Devanagari track), **transcript-panel rows**, garbage input, 5 MB input (linear time). Caption fixtures use own/synthetic text in YouTube's shape, never real YouTube text |
| `phonetic` | ≥ 40 Roman ↔ Devanagari pairs (ARCHITECTURE §7.0), spelling-variant collapse, NFC = NFD; `toRoman` idempotent (the key itself drops final vowels/nasals, so it is never re-keyed) |
| `segment` / `windows` | sentence merge/split ≤ 15 s, 25 s windows with 50% overlap, ids preserved |
| `topics` | topic boundaries on a synthetic 3-topic lecture; Topic Index candidate merge; sortKey for Devanagari labels |
| `search` | query normalise, abbreviation expansion (ACL ⇄ anterior cruciate ligament), code detection, hybrid weights |
| `moments` | window → span merge/extend/cap/dedupe; **depth labels** on fixture lectures built to contain a clear EXPLAINED, EXAMPLE, SHOWN and MENTIONED; a **captions-only** lecture (no screen data: no SHOWN, nothing penalised for missing frames); both sort orders; jump point |
| `vocab` | built-in lists load and validate; custom terms merge; post-correction by phonetic match (and no false fixes on short words) |
| `export` | `.txt`, `.srt` (valid numbering + `hh:mm:ss,mmm`), `.vtt`, revision-sheet Markdown escaping |
| `pack` | schema round-trip; old-format upgrade converters (fixture per `packFormat`); YouTube manifest needs `youtubeId` and no `file`, and its entry allowlist has no `thumbs/` or `slides/` |
| `report` | sanitiser strips paths, URLs, quotes, long strings; output matches the issue form fields |
| `filenames` | sanitised download names (Windows reserved names, separators, length) |

## 3. ML layer — `packages/ml`
Registry (no duplicate ids, pinned revisions present) · device tiers (mocked `navigator.gpu` limits → right tier) · orchestrator with `FakeMlProvider` (event order, progress math, ETA) · **checkpoints/resume** (stop at 40% → resume continues from 40%) · cancel (no leaked workers) · WebGPU device-lost → WASM fallback path · error-code mapping · VAD region → timestamp remap (speech offsets exact).

## 4. Storage
Repositories CRUD · **cascade delete** removes rows in every table · settings subscribe · storage estimate helper · **migration harness** (create v(n−1) DB with fixtures → open new schema → assert intact + backfilled) — ready even while only v1 exists.

## 5. Lecture Pack tests (security-critical)
Round trip: export → import → same search results (index rebuilt). **Attack fixtures** must all be rejected with `E_PACK_INVALID` and no partial writes: zip-slip names (`../x`, absolute, backslashes) · zip bomb (ratio/size) · > 5,000 entries · unknown file names · invalid JSON / schema · wrong `dims` / binary length · checksum mismatch · 10 MB single string field · future `packFormat`. Plus: embed-model mismatch → re-embed path; CLIP mismatch → picture search off for that lecture.

---

## 6. End-to-end (Playwright, `FakeMlProvider`, Chromium in CI)
Flows (one spec each):
1. Landing → (when ready) "Try the sample" → search → moments → jump (player time changes, line highlighted).
2. Add a tiny fixture MP4 (generated, CC0, a few seconds) → before-processing sheet (subject, toggles) → processing → **search while processing** returns early results → workspace.
3. **All Moments:** sort Best/Time; depth labels visible; tag chips; preview highlights.
4. **Play all:** plays spans in order, advances, "2 of 7", stop; manual seek pauses Play all.
5. **Ctrl+F feel:** `Ctrl+K`, N/P, Enter/Shift+Enter, Esc, counter, timeline dots match results.
6. **Topic Index:** list, A–Z rail, topic → moments.
7. **Picture search:** query → picture-tagged moment with thumbnail.
8. **Slides PDF:** gallery dedupe, select/deselect, download produces a valid PDF (parse header + page count).
9. **Revision sheet:** opens, print view renders Devanagari text, Markdown export.
10. **Copy code:** copies expected text from a code fixture frame.
11. **Fix a word:** edit → search finds the fixed word; "Fix all"; undo; survives reload.
12. **Lecture Pack:** export → clear DB → import → search works; malicious Pack shows the error.
13. **Website YouTube paste mode:** link parsing (good/bad), transcript paste (Devanagari + Roman), player mocked, search → seek called, pointer to the extension shown.
14. **Resume:** interrupt processing → "Paused · Resume" → continues.
15. **Library:** rename, delete (cascade), reload persistence, storage shown.
16. **Report a problem:** dialog shows sanitised fields; opened URL contains no transcript/search text.
17. **Settings:** theme, reduce motion, reduce transparency, tier override, analytics opt-out (Analytics component absent).
18. **Phone (390 px):** processing own file blocked with the Pack message; Pack/YouTube/search work; bottom sheet.
19. **No content leaves:** during flow 2, assert no request to any host except allowed ones and no request bodies containing transcript text.
20. **Extension detection:** landing with the extension loaded shows "Open YouTube and try it"; without it, "Add to Chrome".

### 6.1 Visual screenshot tests (design can't silently break)
- Screens: landing hero, bento, library (empty + full), before-processing sheet, processing view, workspace (moments, transcript, topics, slides tabs), Play all pill, finder open, revision sheet, settings, report dialog, privacy, 404.
- Extension: side panel (onboarding, model download, Ready, moments, topics, sheet, Listen mode, errors) at **320 and 480 px**, and the fake YouTube page with dots + mini bar + tooltip in default, theater and fullscreen.
- Matrix: **light · dark · reduced-transparency** × **1440 · 1280 · 390**.
- Plus a small high-contrast set: workspace, finder open and player controls at 1440, light + dark, with **more contrast** and with **forced colours** emulated (glass must turn solid, DESIGN_SYSTEM §6.1).
- Deterministic: `animations: 'disabled'`, fonts loaded, video frames masked, fixed data, fixed date.
- Baselines change **only** in a PR where Krishna approves the new screenshots ("visual change approved" in the PR).

### 6.2 Accessibility
axe on every screen above: **0 serious/critical**. Keyboard-only spec: complete flow 2 → 5 without a mouse. Focus visible on every interactive element.


### 6.3 Extension end-to-end (Playwright, Chromium, unpacked build)
Setup: `chromium.launchPersistentContext` with `--disable-extensions-except` / `--load-extension` on the `wxt build` output; the extension's offscreen document uses `FakeMlProvider`. YouTube is replaced by a **local fake watch page** served by the test (own HTML: a `<video class="html5-main-video">` playing a tiny generated clip, a progress bar with YouTube's class names, a fake player object, and caption json3 + transcript-panel rows built from our own text). Its shape is refreshed from real YouTube by hand when X1 or a real-YouTube check finds a change.
1. **Open:** icon click and shortcut open the side panel on a watch page only; onboarding on first run.
2. **Captions → Ready:** manual track chosen over auto; Devanagari track searchable with a Roman query; "Ready" shown.
3. **Fallback chain:** player-captions step fails → transcript panel used; both fail → Listen mode offered (`E_YT_CAPTIONS_READ` / `E_YT_NO_CAPTIONS` messages).
4. **Moments + dots:** search → moments in the panel, Lumen dots on the progress bar, N/P, "1 of 3", jump seeks the page video; Play all advances and stops.
5. **SPA navigation:** the fake page switches video ids without a reload → old dots removed, new lecture loaded (or "Ready" again), no stale results.
6. **Theater + fullscreen:** dots and mini bar stay placed; Shadow DOM styles don't leak either way (YouTube-class element styles unchanged).
7. **Listen mode:** optional permission flow (granted / denied), fake audio stream → live segments, panel closed and reopened mid-run keeps going (offscreen document), audio still audible (playback routed).
8. **Reopen:** reload → the indexed video loads instantly from IndexedDB by video id.
9. **Packs:** export in the extension (no `thumbs/` or `slides/`) → import on the website → search works; malicious Pack rejected in the extension.
10. **No content leaves:** no requests from any extension context except to the allowed Hugging Face hosts (none with FakeMlProvider).
11. **Messages:** malformed messages to every context are rejected (zod) without crashing it.

Real YouTube is never used in CI. Before each release, Krishna (or Claude with Playwright on Krishna's machine) runs flows 1–8 on 3 real lectures (manual captions, auto Hindi captions, no captions) and records the result in `docs/PROGRESS.md`.

---

## 7. Real-model smoke tests (local, headed Chrome)
`npm run test:smoke`: real models on (a) a 1-minute English clip, (b) a 1-minute Hinglish clip, (c) a 1-minute code-on-screen clip → full pipeline → search known phrases → record times. Also a weekly-ish manual run of a 60-minute file and one 3-hour file (Phase 16), and the extension with real models on real YouTube lectures (captions + Listen mode, §6.3 last paragraph).

---

## 8. Evals — measuring search quality honestly
The only source of numbers on the website and README. **Never round up, never invent.**

### 8.1 Test set (~70 questions, 4 lectures)
| Lecture | Content | Commit to repo? |
|---|---|---|
| L1 | The sample lecture (**TBD**: Krishna's own recording or a permitted lecture) — Hinglish, code + slide | Yes if Krishna's own; otherwise questions only |
| L2 | An English lecture with slides (e.g. an OCW lecture used locally) | Questions + timestamps only; data in `evals/private/` |
| L3 | A Hinglish YouTube coding tutorial or podcast, **captions read by the extension** (auto Hindi captions if available) | Questions only; captions in `evals/private/` |
| L4 | A medical/physiotherapy lecture with diagrams (picture search + subject words) | Questions only; data in `evals/private/` |
| L5 | An English YouTube lecture with **auto captions** (extension), plus the same lecture through Listen mode for the captions-vs-Listen comparison | Questions only; data in `evals/private/` |

### 8.1a Early set (Phase 3 → Phase 15)
So the search-quality gate works from Phase 4 instead of waiting for Phase 15:
- **Data:** Krishna's Phase 1 test clips (2 min English, 2 min Hinglish, 2 min VS Code, 2 min slides/diagrams, the 60-minute file), exported with `/lab` → `evals/lectures/` if they're Krishna's own recordings, else `evals/private/`.
- **Data (YouTube):** one YouTube lecture's captions exported by the Phase X spike build (X1), kept in `evals/private/`.
- **Questions:** ~15 in `evals/questions-early.jsonl`, same format and labelling guide as §8.3: said-en 3 · said-hinglish 3 · screen-code 3 · screen-picture 2 · vague 1 · multi-moment 3 (on the 60-minute file), plus 2 on the YouTube caption lecture.
- **Runner:** `evals/run-search-eval.ts` with Hit@1, Hit@3, MRR and Recall@10 computed in TypeScript (scoring rules of §8.4). No Python, ablation or WER yet.
- **Gate:** `evals/baseline.json` with `"set": "early"`; `npm run eval:check` uses it from Phase 4 to Phase 14. Phase 15 adds the full set and replaces the baseline; the early questions keep running as a separate set.

### 8.2 Question types
| Type | Count | Example |
|---|---|---|
| `said-en` | 12 | "where he explains the base case" |
| `said-hinglish` | 12 | "paise bachane wala part", "recursion kab rukta hai" |
| `screen-code` | 10 | "where he wrote the GROUP BY query" |
| `screen-picture` | 10 | "knee joint diagram", "the flowchart" |
| `vague` | 8 | "the part about why the program never stops" |
| `multi-moment` | 18 | "group by" → **all** correct spans, each labelled explained/example/shown/mentioned |

### 8.3 Labelling guide (Krishna)
Watch at 1.25×; whenever something is search-worthy, write the query **the way a student would type it**, the correct span(s) `start`/`end` (5–60 s for single; every occurrence for multi-moment, with its depth), and the type. Don't look at Kinora's results while labelling. Include ≥ 5 questions where the exact words are never said. ~2 hours for all four.

`evals/questions.jsonl`
```json
{"id":"q001","lecture":"L1","type":"said-hinglish","query":"base case kab likhte hai","answers":[{"start":212,"end":236}]}
{"id":"q051","lecture":"L2","type":"multi-moment","query":"group by","answers":[{"start":760,"end":1085,"depth":"explained"},{"start":1085,"end":1290,"depth":"example"},{"start":5410,"end":5422,"depth":"mentioned"}]}
```

### 8.4 Scoring
- A result **hits** an answer if `answer.start − 10 s ≤ jumpAt ≤ answer.end + 5 s`, or the result span overlaps the answer by ≥ 50%. The tolerance is fixed forever (changing it means re-running every version).
- **Hit@1 / Hit@3** — single-answer questions.
- **MRR** — 1/rank of the first hit (0 if none in top 10).
- **Recall@10** — multi-moment: share of answers hit by the top 10 moments.
- **Depth accuracy** — for hit answers with a labelled depth: label correct? (+ confusion matrix).
- **Latency** p50/p95 — all queries × 3 runs, index loaded.
- **Ablation:** A keyword → B + phonetic → C + vector (hybrid) → D + code boost → E + spans & depth ranking → F + picture channel. Report Hit@3, Recall@10, per type.
- **Transcription WER** (`jiwer`) on a 5-minute hand-corrected Hinglish clip: Fast vs Accurate, with vs without Subject words. This is the **V3 baseline**.
- **Speed** per tier (Fast/WASM, Fast/WebGPU, Accurate/WebGPU) on the same 10-minute clip: download size, first load, real-time factor, frames kept/OCR'd, silence skipped, total time to searchable.
- **YouTube:** caption read success rate and time to "Ready" (X1 set); Listen mode WER vs the video's manual captions and whether it keeps pace at 1×/1.5×/2× (X4); search quality on caption lectures (L3, L5) next to the file lectures.

### 8.5 Running
```
npm run eval          # evals/run-search-eval.ts → evals/results/<date>.jsonl (uses real packages/core + same embedding model in Node) — from Phase 3
npm run eval:report   # python evals/report.py → evals/reports/<version>.md + charts — from Phase 15
npm run eval:check    # fails if Hit@3 or Recall@10 drops > 3 points vs evals/baseline.json — from Phase 3 (early set), full set from Phase 15
```
Python: `python -m venv evals\.venv`, activate, `pip install -r evals\requirements.txt` (pandas, matplotlib, jiwer).

### 8.6 Baseline + regression gate
`evals/baseline.json` is first saved in Phase 3 from the early set (§8.1a, only `hit1`, `hit3`, `mrr`, `recall10`), then replaced after the first full V1 run in Phase 15:
```json
{"set":"full","version":"1.0.0","date":"YYYY-MM-DD","hit1":0,"hit3":0,"mrr":0,"recall10":0,"depthAcc":0,"byType":{},"latencyMs":{"p50":0,"p95":0},"wer":{"fast":0,"accurate":0,"accurateWithSubject":0}}
```
Any change touching search, transcription, OCR, CLIP, segmenting, spans/depth or indexing runs `npm run eval:check` before merge. A genuine improvement updates the baseline in the same PR with the new report.

### 8.7 What we show publicly
Landing proof section + README: "Finds the right moment in the top 3 for **X%** of our test questions, and **Y%** of all the places a topic comes up" + test-set size + "questions written by the author" + link to the report. Plus the ablation table in the README (great interview material).

---

## 9. Performance checks
Lighthouse CI on the preview URL for `/` and `/privacy`: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95, LCP < 2.5 s. Bundle sizes vs ARCHITECTURE §13 after each UI phase. During the smoke test, record a performance trace: no main-thread task > 200 ms while processing.

---

## 10. Manual test matrix (Phase 16)
| Area | Cases |
|---|---|
| Browsers | Chrome, Edge (full) · Firefox (Windows WebGPU / fallback) · Safari 26 (if a Mac/iPhone is available) |
| Devices | Krishna's laptop (Accurate) · forced Fast + WASM · a normal college/lab laptop if possible · Android phone · iPhone if available |
| Content | 3-hour lecture · Hinglish podcast on YouTube via the extension (captions + Listen mode) and via website paste mode · SQL tutorial (GROUP BY) · medical lecture with diagrams · silent-heavy lecture |
| Sharing | Pack laptop → phone (WhatsApp transfer) → search works; extension Pack → website |
| Extension on real YouTube | Chrome, Edge, Brave · manual captions, auto Hindi captions, no captions (Listen mode) · a 2-hour lecture · theater/fullscreen · SPA navigation through a playlist · Load unpacked from the release build |
| Settings | dark/light/system, reduce motion, reduce transparency, analytics opt-out |

---

## 11. CI (`.github/workflows/ci.yml`)
On every push and PR: `npm ci` → lint → typecheck → unit + storage + component tests (coverage) → `npm audit --omit=dev --audit-level=high` → build (website static export **and** extension `wxt build`) → Playwright e2e + visual + axe (Chromium; website and unpacked extension) → upload report/screenshots on failure. Lighthouse CI runs against the Vercel preview URL. **Branch protection** requires CI green before merging to `main`.

---

## 12. End-of-phase verification
1. All tests green; screenshots reviewed (light + dark, desktop + phone).
2. **GStack `/qa`** on the phase's features.
3. **Reality Checker** against the PRD acceptance criteria touched in the phase.
4. **Superpowers verification-before-completion.**
5. Show Krishna the "Done when" list with evidence; wait for "next".

---

## 13. Bugs
Report a problem → GitHub issue (label `bug`, plus area label) → **write a failing test first** → fix on `fix/…` → link the issue in the PR → close on merge → `CHANGELOG.md`.
