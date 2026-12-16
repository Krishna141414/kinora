# Phase 2 design: `packages/core`, the search brain

> Spec for *what*: BUILD_PROMPT.md §Phase 2 (steps 1–12), ARCHITECTURE §5.7–7 + §14, DATABASE §2.1 + §6, TESTING §2, CODE_STYLE, `docs/plans/v1-plan.md` Phase 2 (Spike D/E additions). This file covers *how*, and the calls made for it. Task plan: `docs/plans/phase-2.md`.

## Intent
All of Kinora's pure logic in one package with no DOM, no React and no models, so the web app (Phase 3+), the Node eval runner (Phase 3/15), the website and the V1 extension all run the **same** search and get the same results. Phase 1 proved the methods in `/lab`; Phase 2 makes them production code, test-first, and adds the parts the lab skipped (schemas, parsers, topics, exporters, Pack schema, sanitisers).

## Goals
- Every BUILD_PROMPT Phase 2 step, test-first, `packages/core` line coverage ≥ 90 %.
- ≥ 40 Roman ↔ Devanagari phonetic pairs; ≥ 6 transcript fixtures; a moments fixture lecture with a clear EXPLAINED, EXAMPLE, SHOWN and MENTIONED, labelled correctly by **both** depth methods, in both sort orders.
- A Node script searches a fixture lecture (proves "runs in Node").
- Subject-word rule (strict + heard word ≥ 4 letters) re-measured on the real Phase 1 transcripts, numbers shown to Krishna.

## Non-goals (later phases)
- Loading or running any model; the e5 prefix test and the fp16-vs-q8 Pack test (→ Phase 3, DECISIONS 2026-12-15).
- Workers, Comlink, the orchestrator (Phase 3); Dexie, zip read/write with fflate, Pack import flow (Phase 4); any UI.
- Choosing the shipped depth method or label cut-offs (Phase 3, from the labelled set).

## Anti-goals (would be a failure even if tests pass)
- A wrong depth label shown where a missing one was the honest answer (PRD F-15).
- A subject-word rule that rewrites what the speaker said (DECISIONS 2026-12-14: wrong rewrite > missed fix).
- Thresholds scattered through code instead of one config file each (search weights, moment config).
- Search that only works in the browser (Node must give identical results).
- Third-party transcript text committed as a fixture (`evals/private/` stays private).

## Constraints
- `packages/core` imports nothing else in the repo; no DOM types in its API (works in Node 26 and browsers). `crypto.subtle`, `TextEncoder` are fine (both runtimes).
- Strict TS per CODE_STYLE §1/§4: zod-inferred types, branded ids, `Result`/`KinoraError` for expected failures, no enums, no `any`, no default exports, JSDoc with an example on public functions.
- Ponytail Full: no speculative options; but never cut validation, error handling or tests.
- New dependencies (all pre-approved, CLAUDE.md §7), exact pins: `zod` 4.6.7 and `@orama/orama` + `@orama/plugin-data-persistence` 3.1.18 in `packages/core` (same Orama pin as `apps/web`); dev: `@vitest/coverage-v8` (matching Vitest 5.1.2), `tsx` for Node scripts.
- `npm test` (not bare `npx vitest`) on Windows.

## Approaches
| | Approach | Trade-off | Picked |
|---|---|---|---|
| **a** | Port the Phase 1 lab logic (phonetic, windows, subject words, moments) into `core` test-first, adding the Spike D/E fixes; lab stays frozen as Phase 1 evidence | Reuses proven code and numbers; two copies exist until the lab is deleted (dev-only, never shipped) | ✅ (Claude's call; the lab is evidence for `spike-results.md`) |
| b | Rewrite from the spec without the lab | Loses Spike D/E tuning | — |
| c | Move the lab to import from `core` now | Would change Phase 1 numbers retroactively (old rules) | — |

For the two open method questions, Krishna decided (2026-12-15): **depth labels = both methods behind one config value**; **e5 prefix + Pack dtype tests → Phase 3**.

## Decided (by Krishna, with dates in DECISIONS)
- **Ranking:** RRF (k = 60) of (a) Orama BM25 over `text` + `textPhonetic` with typo tolerance 1, query = text + phonetic key, and (b) Orama vector search with `similarity: 0`, `limit: all` (a full cosine ranking). Not Orama's `mode: 'hybrid'`. k and weights in `search/weights.ts`.
- **Keyword-first:** a search call without a query vector returns the keyword + phonetic ranking; with one, the fused ranking. The caller (index worker, Phase 3) runs it twice.
- **Query-word coverage:** share of the query's content words (stopwords removed, EN + Hinglish) found in a span by text or phonetic key. Per moment `coverage`, per result `missingWords[]` (Spike D negative: "deletion" never said → the UI can say so).
- **Depth labels:** `moments/config.ts` → `depthMethod: 'improved' | 'fallback'`.
  - *improved:* spans cut at topic-segment boundaries; window standing = z-score of its score within the lecture (not min-max); no `?`/how/why teach cues.
  - *fallback:* SHOWN = only screen/picture hits; MENTIONED = short span, low coverage, brief hit; EXPLAINED = long span, high coverage, sustained score over consecutive windows.
  - EXAMPLE uses the ARCHITECTURE §7.4 rule (example cues or a code frame with the term, ≥ 20 s) in both methods (Claude's call: the Done-when needs EXAMPLE and the fallback list didn't name it).
  - Each method returns `{ depth, confidence ∈ [0,1] }`; `labelCutoff` (default **0**, so nothing is hidden until Phase 3 sets it) → below it the moment has `depth: null` (still listed, still in Play all).
- **Subject words:** strict rule + heard word ≥ 4 letters; every change kept for undo. Re-measure locally (`scripts/remeasure-subject-words.ts`, reads `evals/private/spikes/`, not in CI, prints counts only, never transcript text to committed files). It also measures plurals and one-term-two-words; those stay **off**.
- **Medical list:** `vocab/medical-physio.json` from MeSH (NLM), `"status": "sourced"`, source credit + MeSH version + licence in the file; abbreviations only from MeSH entry terms; no MTMS files.

## Module layout (`packages/core/src/`)
| Folder | Contents | Spec |
|---|---|---|
| `types/` | zod schemas for every DATABASE §2.1 row + Moment, Depth, Tag, Source, Settings, Pack manifest; branded ids; `Result`, `KinoraError`, error codes (ARCHITECTURE §14) | step 1 |
| `parse/` | YouTube "Show transcript" copy formats, `.srt`, `.vtt` → speech segments; `E_TRANSCRIPT_PARSE` with line number; linear time (5 MB test) | step 2 |
| `phonetic/` | `toPhoneticKey` exactly as ARCHITECTURE §7.0 (port + extend lab) | step 3 |
| `segment/` | ASR output → segments ≤ 15 s at sentence ends; 25 s windows, 50 % overlap, `segmentIds`, `textPhonetic` | step 4 |
| `vocab/` + `packages/core/vocab/*.json` | 6 subject lists (80–200 terms + abbreviations) + `cues.json`; loader + zod validation; `postCorrect` | step 5 |
| `topics/` | TextTiling segmentation on window vectors; Topic Index builder (§5.9) + stopwords | step 6 |
| `search/` | query pipeline (§7.1), Orama schema/create/insert, RRF, coverage, code detection + screen boost, picture-hit merge (takes `{frameId, t, z}`; CLIP itself is Phase 3), serialise/restore (`json`, DECISIONS 2026-12-15) | steps 7, 12 |
| `moments/` | hits → merge → extend (within topic) → cap → dedupe → jump → features → depth (2 methods) → sorts; `config.ts` | step 8 |
| `export/` | `.txt`, `.srt`, `.vtt`, revision-sheet Markdown (escaped) | step 9 |
| `pack/` | manifest + file schemas, entry-name allowlist, size limits as constants, `embeddings.bin` (Float32 LE) / `clip.bin` (Int8 + per-vector scale) encode/decode with length checks, SHA-256 helper, `upgrade/` scaffold (identity for format 1) | step 10 |
| `sanitise/` | Report-a-problem sanitiser, download filename sanitiser | step 11 |

Fixtures (`src/**/__fixtures__/`): own/synthetic text only, Hinglish included. Vector fixtures use deterministic hash vectors (same idea as `FakeMlProvider`), small dims (e.g. 8) where the test isn't about dims. The Node demo (`packages/core/scripts/search-fixture.ts`) indexes the moments fixture lecture and prints the moments for a few queries.

## Left to the builder (Claude, in the plan)
- Exact sentence-split heuristics, TextTiling block/threshold details within §5.8, stopword lists, cue lists (§7.4 as the seed), term lists per subject (80–200 each; MeSH tree choice for anatomy/physio), fixture contents.
- MeSH fetch: look up the chosen descriptors (preferred term + entry terms) with NLM's free MeSH lookup API (`id.nlm.nih.gov/mesh`) at build time instead of the full XML; record the MeSH year it reports. A one-off dev step; the app never calls NLM.
- Span extension stays inside the topic segment for both depth methods (ARCHITECTURE §7.3); per-window speech vs screen hit flags feed SHOWN.
- Confidence formula per depth method (distance from the nearest rule threshold, scaled to [0,1]); documented in `moments/config.ts`.
- Order of tasks: types → parse → phonetic → segment → vocab → search → topics → moments → export → pack → sanitise → serialise round trip → Node demo → subject-word re-measure → coverage check.

## Replan additions (2026-12-16, from BUILD_PROMPT Phase 2 after the extension-first replan)
Approved with the replan (PR #4); this section only says how they land in the modules above. Task plan: `docs/plans/phase-2.md`.
- **types/**: Lecture `transcriptSource`, `captionTrack?`, `listenedRanges?`, `models.asr/vad/ocr` optional; `superRefine`: `sourceType: 'youtube'` needs an 11-char `youtubeId` and no `file`; error codes `E_YT_NO_CAPTIONS`, `E_YT_CAPTIONS_READ`, `E_LISTEN_PERMISSION`.
- **parse/**: json3 (manual + auto: word pieces joined, newline/append events skipped, rolling duplicates dropped, ends clamped to the next start) and transcript-panel rows; both untrusted (zod, ≤ 5 MB, linear time). YouTube copy chapters are returned and used as topic boundaries for caption lectures.
- **segment/**: auto captions without punctuation split on pauses (gap ≥ 1 s) or the 15 s cap instead of sentence ends.
- **phonetic/**: ≥ 5 pairs of English technical words written in Devanagari the way Hindi auto-captions write them.
- **topics/, moments/**: a captions-only fixture (no screen data): topics still form from phrases, no SHOWN, nothing penalised for missing frames.
- **pack/**: YouTube Packs = index + video id only; the entry allowlist has no `thumbs/` or `slides/` for `sourceType: 'youtube'`.
- **sanitise/**: Report fields gain `surface: 'website' | 'extension'` and the extension version; YouTube video ids are stripped like file names. The GitHub bug form gets a matching `surface` field.
- Ids made in core are deterministic (`<lectureId>/seg/<n>`…), so the same input gives the same index in Node and the browser.
