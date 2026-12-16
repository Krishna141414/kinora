# Phase 2 (`packages/core`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** all of Kinora's pure logic in `packages/core`, test-first, identical in Node and the browser: schemas, parsers (incl. YouTube json3 + transcript-panel rows), phonetic key, segmenting/windows, vocab, search, topics, moments, exporters, Pack schema, sanitisers.

**Architecture:** one folder per concern under `packages/core/src/` (layout table in the design doc), each with tests next to the code. Lab code from Phase 1 is ported, not imported (the lab stays frozen as evidence). Thresholds live in exactly two config files: `search/weights.ts` and `moments/config.ts`.

**Tech stack:** TypeScript 5.9 strict · zod 4.6.7 · @orama/orama + @orama/plugin-data-persistence 3.1.18 · Vitest 5.1.2 + @vitest/coverage-v8 5.1.2 · tsx 4.23.16 (Node scripts).

**Spec:** `docs/plans/phase-2-design.md` (how + decisions, incl. "Replan additions"), BUILD_PROMPT §Phase 2 (steps 1–12, Done when), ARCHITECTURE §5.7–7, §11.2, §14, DATABASE §2.1 + §6, TESTING §2, SECURITY §5.3a + §5.5, PRD F-25 / F-33.

## Global constraints
- `packages/core` imports nothing from the repo; `lib: ["ES2023"]`, `types: []` (no DOM, no Node types). `crypto.subtle` and `TextEncoder` via a tiny ambient declaration (`src/platform.d.ts`).
- Types come from zod schemas (`z.infer`); branded ids `LectureId`, `SegmentId`, `WindowId`, `FrameId`, `MomentId`, `TopicSegmentId` via `.brand<…>()`; no enums, no `any`, no default exports; JSDoc with an example on every exported function.
- Expected failures return `Result<T>`; throw only for programmer errors.
- Ids made inside core are deterministic: `` `${lectureId}/seg/${n}` ``, `/win/`, `/topic/`, `/tseg/`, `/m/` (Pack import gives new ids anyway, DATABASE §6.5).
- Fixtures: own or synthetic text only, in YouTube's shape where relevant; never real third-party text. Vectors in fixtures are deterministic hash vectors, dims 8.
- Run tests with `npm test -- --project core` (never bare `npx vitest` on Windows).
- One commit per task (Conventional Commits); `docs/PROGRESS.md` step row updated in the same commit.

## Review Focus
1. **Hostile or broken caption input** (5 MB of one line, `-->` with garbage, json3 with missing `segs`, negative/NaN times, Devanagari + emoji): parsers return `E_TRANSCRIPT_PARSE` / `E_YT_CAPTIONS_READ` with a line or event number, never throw, stay linear. → Task 2 tests `rejects garbage`, `5 MB in < 1 s`, `json3 bad event → E_YT_CAPTIONS_READ with index`.
2. **Auto-caption rolling duplicates** (same words repeated across overlapping events) inflating segment text and keyword scores. → Task 2 test `json3 auto: rolling events give each word once`.
3. **A query whose words were never said** (Spike D "deletion"): moments may exist but `missingWords` must name the word and no moment is EXPLAINED on coverage it doesn't have. → Task 8 test `missing word → MENTIONED + missingWords`.
4. **Captions-only lecture** (no frames, no slide titles, no screen segments): topics still form, no SHOWN, nothing penalised. → Tasks 6 and 8 captions-only tests.
5. **YouTube data leaking where it must not** (video id in a Report, thumbs in a YouTube Pack, file in a YouTube lecture). → Tasks 1, 10, 11 tests.

---

### Task 0: Package setup
**Files:** Modify `packages/core/package.json`, `package.json` (root devDeps), `vitest.config.ts`; Create `packages/core/src/platform.d.ts`.
- [ ] Install exact pins: `npm i -w @kinora/core -E zod@4.6.7 @orama/orama@3.1.18 @orama/plugin-data-persistence@3.1.18`; `npm i -D -E @vitest/coverage-v8@5.1.2 tsx@4.23.16`.
- [ ] `vitest.config.ts`: coverage (v8) for `packages/core/src/**`, excluding `**/*.test.ts`, `**/__fixtures__/**`, `src/index.ts`, `platform.d.ts`; thresholds `lines: 90` scoped to core. Root script `test:coverage`: `node scripts/vitest.mjs run --project core --coverage`.
- [ ] `platform.d.ts`: declare `crypto.subtle.digest`, `TextEncoder`, `TextDecoder` (only what core uses).
- [ ] `npm run typecheck && npm test` green; commit `chore(core): add zod, orama, coverage and tsx`.

### Task 1: Types, schemas, errors (step 1)
**Files:** Create `src/types/{ids,result,lecture,rows,moment,settings}.ts` + `src/types/types.test.ts`; Modify `src/index.ts` (re-export).
**Produces:** `LectureSchema`, `SegmentSchema`, `WindowSchema` (`embedding?: Float32Array`, `topicSegmentId?`), `FrameSchema` (no Blob fields: `thumb`/`full` stay in `packages/db`), `TopicSegmentSchema`, `TopicSchema`, `CorrectionSchema`, `SettingsSchema`, `MomentSchema`, `Depth = 'EXPLAINED'|'EXAMPLE'|'SHOWN'|'MENTIONED'`, `Tag = 'said'|'code'|'slide'|'picture'`, `Source = 'speech'|'screen'`, `ERROR_CODES` (every code in ARCHITECTURE §14), `KinoraError = { code; message; cause?; at?: number }` (`at` = line/event index), `Result<T>`, `ok()`, `err()`, `YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/`.
- [ ] Failing tests: valid lecture rows for `file`, `youtube` (`transcriptSource: 'captions'`, `captionTrack`, `listenedRanges`), `sample` parse; `youtube` without `youtubeId`, with a 10-char id, or with `file` → error at path `youtubeId`/`file`; `file` without `file` → error; caption lecture with `models: { embed }` only parses; `listenedRanges` with start > end fails; `ERROR_CODES` contains `E_YT_NO_CAPTIONS`, `E_YT_CAPTIONS_READ`, `E_LISTEN_PERMISSION`; branded id types: `// @ts-expect-error` assigning a plain string to `SegmentId`.
- [ ] Implement with `.superRefine()` on `LectureSchema`. Run → pass. Commit `feat(core): schemas, branded ids, Result and error codes`.

### Task 2: Parsers (step 2)
**Files:** Create `src/parse/{time,youtube-copy,srt,vtt,json3,panel-rows,detect}.ts` + tests + `src/parse/__fixtures__/` (≥ 6 copy fixtures: timestamp-line + text-line, same-line, `h:mm:ss`, chapters, blank lines, Hinglish; srt; vtt; json3 manual, json3 auto, json3 Devanagari; panel rows).
**Produces:** `type Cue = { start: number; end: number; text: string }`; `parseYouTubeCopy(text): Result<{ cues: Cue[]; chapters: { t: number; title: string }[] }>`; `parseSrt`, `parseVtt(text): Result<Cue[]>`; `parseJson3(data: unknown): Result<{ cues: Cue[]; isAuto: boolean }>`; `parsePanelRows(rows: unknown): Result<Cue[]>`; `parseTranscript(text)` (detects VTT by `WEBVTT`, SRT by `-->`, else copy format; returns `{ cues, chapters }`). Limit `MAX_TRANSCRIPT_BYTES = 5 * 1024 * 1024` (SECURITY §5.3a).
- [ ] Failing tests per format. Copy rules: end = next start, last + 5 s; text lines without a timestamp merge into the previous cue; an untimestamped line that is preceded by a blank line or file start **and** followed by a timestamp line is a chapter heading; empty → `E_TRANSCRIPT_PARSE`; garbage → `E_TRANSCRIPT_PARSE` with `at` = first bad line. json3 (zod): event text = `segs[].utf8` joined; skip events with no `segs` or whitespace-only text (newline events, `aAppend`); auto track (any `segs` with `tOffsetMs`, or `isAuto` from caller): clamp each end to the next start and drop a cue whose text equals the previous cue's text; bad shape → `E_YT_CAPTIONS_READ`. Panel rows: zod `{ time, text }[]`, times `h:mm:ss|mm:ss|m:ss`, end rule as copy. A 5 MB copy input parses in < 1 s; > 5 MB → error, no work.
- [ ] Implement (line scanner, no backtracking regex, arrays + `join`). Port `toSec` from `apps/web/app/lab/metrics/srt.ts`. Run → pass. Commit `feat(core): transcript, srt, vtt, json3 and transcript-panel parsers`.

### Task 3: Phonetic key (step 3)
**Files:** Create `src/phonetic/phonetic.ts` + test (port `apps/web/app/lab/search/phonetic.ts`).
**Produces:** `toPhoneticKey(text: string): string` (one key per token, space-joined); `toRoman(text: string): string` (Devanagari → Latin, lowercase, no key collapse; used for `sortKey`).
- [ ] Failing tests: the lab's 11 pairs + ≥ 29 more (total ≥ 40), including ≥ 5 English technical words in Devanagari as Hindi auto-captions write them (इनहेरिटेंस ↔ inheritance, एल्गोरिदम ↔ algorithm, डेटाबेस ↔ database, फंक्शन ↔ function, वेरिएबल ↔ variable, क्वेरी ↔ query, रिकर्शन ↔ recursion); spelling-variant collapse (`ph/f`, `w/v`, `z/j`, `ee/i`, `oo/u`); idempotence on Latin output (`key(key(x)) === key(x)`); different words stay apart (group/table, few/fovea stay equal is allowed: that is why Task 5 needs ≥ 4 letters); `toRoman('पैसे') === 'paise'`.
- [ ] Port; extend mapping only where a pair fails (record each change in the test comment). Commit `feat(core): phonetic key with 40+ Roman-Devanagari pairs`.

### Task 4: Segmenting + windows (step 4)
**Files:** Create `src/segment/{segments,windows,lang}.ts` + tests.
**Consumes:** `Cue`, `toPhoneticKey`, `SegmentSchema`, `WindowSchema`.
**Produces:** `cuesToSegments(cues: readonly Cue[], o: { lectureId: LectureId; startIndex?: number }): Segment[]` (all `source: 'speech'`, `tag: 'said'`); `isPunctuated(cues): boolean` (≥ 10 % of cues end in `. ? ! । ॥`); `detectLang(text): 'en'|'hi'|'mixed'` (> 50 % Devanagari letters → hi, any → mixed); `buildWindows(segments: readonly Segment[], o: { lectureId; sizeSec?: 25; overlap?: 0.5 }): Window[]` (speech + screen segments; port lab windows).
- [ ] Failing tests: punctuated cues close at a sentence end, never > 15 s (a cue that would push past 15 s starts a new segment; a single cue > 15 s splits at inner sentence ends, else at the word nearest the time midpoint with time split by character share); unpunctuated (auto) cues close at a gap ≥ 1.0 s or before exceeding 15 s; `textPhonetic` and `lang` filled; ids `L/seg/0…`; windows 25 s step 12.5 s, last reaches the end, `segmentIds` exact, `textPhonetic` filled, empty input → `[]`.
- [ ] Implement. Commit `feat(core): segments from cues (punctuated and auto captions) and windows`.

### Task 5: Vocab + post-correction (step 5)
**Files:** Create `packages/core/vocab/{general,sql,dsa,webdev,ml-ai,medical-physio}.json`, `packages/core/vocab/cues.json`, `src/vocab/{schema,load,post-correct,stopwords}.ts` + tests; Create `packages/core/scripts/build-mesh-vocab.ts` (one-off, dev only).
**Produces:** `VocabFileSchema = { subject, status: 'curated'|'sourced', source?: { name, version, licence, url }, terms: string[] (80–200, unique), abbreviations: Record<string, string[]> }`; `getVocab(subject): Vocab`; `mergeCustomTerms(vocab, terms)`; `CUES: { teach: string[]; example: string[] }`; `STOPWORDS: ReadonlySet<string>` (EN + Hinglish); `postCorrect(words: readonly string[], terms: readonly string[]): { words: string[]; changes: { i: number; from: string; to: string }[] }`.
- [ ] Failing tests: every file validates (counts 80–200; the abbreviations named in BUILD_PROMPT step 5 present in their subject); `medical-physio.json` has `status: 'sourced'`, MeSH version and NLM credit + licence; custom terms merge without duplicates; post-correct: "group buy" → GROUP BY, "few" not → fovea (heard word < 4 letters), frequent word (≥ 3×) untouched, every change in `changes`.
- [ ] Build JSON lists (curated by hand from public syllabi for 5 subjects, `status: 'curated'`; medical from MeSH via `id.nlm.nih.gov/mesh` lookup, script writes the file and prints the MeSH year). Port `subject.ts` + the heard-word ≥ 4 letters rule. Commit `feat(core): subject vocab, cues, stopwords and post-correction`.

### Task 6: Search (step 7)
**Files:** Create `src/search/{weights,query,index,rank,coverage,search}.ts` + tests + `src/search/__fixtures__/lecture.ts` (shared fixture lecture: ~10 min synthetic Hinglish DBMS lecture with screen segments, used by Tasks 6–8, 12).
**Produces:** `WEIGHTS = { rrfK: 60, keyword: 1, vector: 1, tolerance: 1, screenBoost: 1.2, codeBoost: 1.5, pictureZ: 2 }`; `prepareQuery(text, o: { subject; customTerms? }): PreparedQuery = { normalized, tokens, phonetic, expansions: string[], contentWords: string[], isCode: boolean }`; `createLectureIndex(dims: number)`; `indexWindows(index, windows, segments)` (each doc stores `speechText`, `screenText` unindexed); `rankWindows(index, q: PreparedQuery, vector?: ArrayLike<number>): ScoredWindow[]` with `ScoredWindow = { windowId, start, end, score /* RRF ÷ max possible, in [0,1] */, speechHit: boolean, screenHit: boolean, wordsFound: string[] }`; `type PictureHit = { frameId: FrameId; t: number; z: number }`.
- [ ] Failing tests: normalise (NFC, lowercase, punctuation); `ACL` expands to `anterior cruciate ligament` and back; code detection (`select … group by`, `=>`, `likha`, `query`); keyword-only call returns BM25 over `text` + `textPhonetic` ranking (Devanagari query finds Roman text and back); with a vector, RRF k = 60 fusion (hand-computed ranks on a 4-window index); a window matching only on screen text with `isCode` gets ×1.2×1.5; `wordsFound` drives `speechHit`/`screenHit`; meaning-only hit (no words found) counts as speech.
- [ ] Implement with Orama: `search(db, { term, properties: ['text','textPhonetic'], tolerance, limit: all })` and `search(db, { mode: 'vector', vector: { value, property: 'embedding' }, similarity: 0, limit: all })`. Commit `feat(core): query pipeline, Orama index, RRF ranking, screen boost`.

### Task 7: Topics (step 6)
**Files:** Create `src/topics/{segment-topics,topic-index}.ts` + tests.
**Produces:** `segmentTopics(windows: readonly Window[] /* with embeddings */, o: { lectureId; titleTimes?: number[] }): TopicSegment[]` (TextTiling: 3 windows each side, boundary where depth > mean + 0.5·std, plus `titleTimes` (slide titles or YouTube chapters), min 60 s; centroid = normalised mean; no embeddings → one segment); `buildTopicIndex(o: { lectureId; windows; topicSegments; slideTitles: { t; text }[]; subjectTerms: string[]; findMoments: (label: string) => Moment[] }): Topic[]`.
- [ ] Failing tests: synthetic 3-topic lecture (hash vectors per topic) → 2 boundaries near the true ones; chapters force a boundary; no segment < 60 s; captions-only lecture (no slide titles) still yields phrase topics; near-duplicates merged by phonetic key (`normalisation`/`normalization`); ≤ 80 topics, phrases need ≥ 2 occurrences, slide titles always kept; Devanagari label `sortKey` sorts among Roman ones via `toRoman`.
- [ ] Implement (TF-IDF over topic segments × centrality = mean cosine of containing windows to their segment centroid; shortcut: no phrase embeddings in core, so the > 0.85 embedding merge happens in Phase 3). Commit `feat(core): topic segmentation and Topic Index builder`.

### Task 8: Moments (step 8)
**Files:** Create `src/moments/{config,spans,depth,sort,moments}.ts` + tests + `src/moments/__fixtures__/captions-only.ts`.
**Consumes:** `ScoredWindow`, `PictureHit`, `TopicSegment`, `Segment`, `PreparedQuery`, `CUES`.
**Produces:** `MOMENT_CONFIG = { floor: 0.3, rel: 0.6, extendRel: 0.4, gapSec: 20, capSec: 720, jumpLeadSec: 2, dedupeOverlap: 0.5, maxMoments: 20, depthMethod: 'improved', labelCutoff: 0, sortWeights: {...}, improved: {...}, fallback: {...} }`; `findMoments(o: { lectureId; windows: ScoredWindow[]; segments; topicSegments; query: PreparedQuery; pictureHits?: PictureHit[]; config? }): { moments: Moment[]; missingWords: string[] }`; `sortMoments(moments, by: 'best'|'time')`.
- [ ] Failing tests on the Task 6 fixture: queries built to hit one clear EXPLAINED, EXAMPLE, SHOWN (screen-only) and MENTIONED, labelled correctly by **both** `depthMethod`s; extension stops at a topic boundary; cap 12 min; dedupe > 50 %; jump = best-matching segment start − 2 s (≥ 0); picture hit (z ≥ 2) adds a SHOWN moment with `frameId` and tag `picture`; `labelCutoff: 0.9` turns low-confidence labels into `depth: null` (still listed); both sorts; `missing word → MENTIONED + missingWords` ("deletion"); captions-only fixture: no SHOWN, EXPLAINED still reachable without screen backing.
- [ ] Implement (port lab `moments.ts`; improved = z-score of window score within the lecture, teach cues without `?`/how/why; fallback per design; confidence = smallest margin to a deciding threshold ÷ that threshold, clamped [0,1]). Commit `feat(core): All Moments with two depth methods and both sorts`.

### Task 9: Exporters (step 9)
**Files:** Create `src/export/{txt,subtitles,revision-sheet,escape}.ts` + tests.
**Produces:** `toTxt(segments)` (`[mm:ss] text` lines, `h:mm:ss` past an hour); `toSrt(segments)` (1-based, `hh:mm:ss,mmm`); `toVtt(segments)` (`WEBVTT`, `hh:mm:ss.mmm`); `toRevisionMarkdown(o: { title; query; moments; youtubeId? }): string` (PRD F-25: topic, each moment time + depth + what was said with highlights as `**…**`; YouTube times → `https://youtu.be/<id>?t=<s>`; screenshots are added by the UI phase).
- [ ] Failing tests: SRT/VTT round-trip through Task 2 parsers; Markdown escapes `* _ [ ] ( ) # > \` | <` in user/caption text; link only when `youtubeId` valid. Implement. Commit `feat(core): txt, srt, vtt and revision-sheet exporters`.

### Task 10: Pack schema (step 10)
**Files:** Create `src/pack/{manifest,entries,limits,binary,checksum,upgrade}.ts` + tests.
**Produces:** `PACK_FORMAT = 1`; `PackManifestSchema` (DATABASE §6, YouTube refinement: `youtubeId` required, no `file`; file Pack: `file`, no `youtubeId`); `PACK_LIMITS = { fileBytes: 300 MB, totalBytes: 400 MB, entries: 5000, maxRatio: 100 }`; `isAllowedEntry(name, sourceType): boolean` (exact names + `thumbs/<id>.webp`, `slides/<id>.jpg` for non-YouTube only; rejects `..`, `/`-absolute, `\`); `encodeEmbeddings(vectors: Float32Array[], dims): Uint8Array` / `decodeEmbeddings(bytes, count, dims): Result<Float32Array[]>` (Float32 LE); `encodeClip`/`decodeClip` (Int8 + per-vector Float32 scale); `sha256Hex(bytes): Promise<string>`; `upgradeManifest(raw: unknown): Result<PackManifest>` (format 1 = identity; > current → `E_PACK_INVALID`).
- [ ] Failing tests: manifest round-trip; YouTube manifest with `file` or without id fails; `isAllowedEntry('thumbs/a.webp', 'youtube') === false`, `('thumbs/a.webp','file') === true`, `('../x','file') === false`; binary round-trips and wrong length → error; clip quantise error ≤ 1/127 of the max; known SHA-256 vector; `packFormat: 2` rejected. Commit `feat(core): Pack manifest, entry allowlist, binary layouts, checksums`.

### Task 11: Sanitisers (step 11)
**Files:** Create `src/sanitise/{report,filename}.ts` + tests.
**Produces:** `sanitiseReport(input: { surface: 'website'|'extension'; version; page; browser; os; tier; webgpu; errorCode?; what?; steps?; expected? }): Record<'surface'|'version'|'page'|'browser'|'os'|'tier'|'webgpu'|'error'|'what'|'steps'|'expected', string>` (ids match `.github/ISSUE_TEMPLATE/bug_report.yml`; add a `surface` field to that form); `safeFilename(name: string, ext: string): string`.
- [ ] Failing tests: strips Windows/Unix paths, URLs, quoted text, YouTube video ids (bare 11-char tokens next to `v=`/`youtu.be/` and bare ids with digits + mixed case), file names with media extensions, emails; caps each free-text field at 500 chars; `errorCode` must be in `ERROR_CODES` else dropped; `safeFilename('CON', 'txt') === '_CON.txt'`, separators and control chars removed, ≤ 120 chars incl. extension, empty → `kinora.<ext>`.
- [ ] Implement; add the `surface` dropdown to the issue form. Commit `feat(core): report and filename sanitisers`.

### Task 12: Serialise, Node demo, re-measure, coverage (step 12 + Done when)
**Files:** Create `src/search/persist.ts` + test; `packages/core/scripts/search-fixture.ts`; `packages/core/scripts/remeasure-subject-words.ts`; root scripts `core:demo`, `core:remeasure`.
**Produces:** `serialiseIndex(index): Promise<string>` / `restoreIndex(snapshot): Promise<Index>` (Orama `persist(db,'json')` / `restore('json', …)`).
- [ ] Failing test: fixture index → serialise → restore → `rankWindows` and `findMoments` deep-equal for 5 queries (keyword-only and with vector).
- [ ] Node demo (`tsx`): indexes the fixture lecture and prints moments for 3 queries (EN, Hinglish Roman, Devanagari). Run `npm run core:demo`; expected: moments printed, exit 0.
- [ ] Re-measure (local only, reads `evals/private/spikes/`, prints counts only): wrong-change count with the strict + ≥ 4 letters rule on SQL clips, long-algo, MIT 9.04; plus plural and two-word variants (off). Numbers → `docs/spike-results.md` + PROGRESS for Krishna.
- [ ] `npm run test:coverage` ≥ 90 % lines; `npm run lint && npm run typecheck && npm test` green. Commit `feat(core): index persistence, Node demo, subject-word re-measure`.

Then the phase loop: GStack `/review` → fix → PR `feat(core): parsers, phonetic search, moments, topics, vocab, exporters, pack schema` → CI → merge → PROGRESS/DECISIONS/CHANGELOG → show Krishna the Done-when list.
