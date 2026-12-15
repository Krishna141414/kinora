# DATABASE — Kinora (browser storage)

> **Skills for this file**
> - **Context7** — Dexie (schema syntax, `version().upgrade()`, transactions, typed arrays/Blobs), `navigator.storage`, File System Access API, fflate.
> - **Matt Pocock skills** — typed tables, zod schemas shared between DB rows and Pack files.
> - **Superpowers** TDD — every repository function and every migration is written test-first (fake-indexeddb).
>
> Global Skill Roles say "Supabase MCP" for databases — **not for Kinora.** There is no server database. Everything lives in the user's browser (IndexedDB via Dexie).
>
> **Two origins, one schema.** The website (`usekinora.vercel.app`) and the Chrome extension (`chrome-extension://<id>`) each have their own `kinora` database, built from the same code in `packages/db`. They never sync; a Lecture Pack moves a lecture between them (§6).

---

## 1. Principles
1. **The video is never stored.** Only what's needed to search it: text, embeddings, small images, the index.
2. **Saved data is sacred.** Schema changes only through new Dexie versions with upgrade functions and tests. Never rename/delete in place.
3. **One write path.** Components never touch Dexie; they call repositories in `packages/db/src/repos/*` (through the host app's services; `packages/ui` never imports `packages/db`).
4. **Progressive saving.** Processing writes as it goes, so a closed tab can resume.
5. **Everything deletable.** Per lecture, all data, and downloaded models — each with one button.

---

## 2. Database `kinora` — schema version 1

```ts
db.version(1).stores({
  lectures:      '&id, createdAt, updatedAt, status, sourceType, youtubeId, file.fingerprint',
  segments:      '&id, lectureId, [lectureId+start], source, tag',
  windows:       '&id, lectureId, [lectureId+start], topicSegmentId',
  frames:        '&id, lectureId, [lectureId+t], kind, slideGroupId, isSlideKeyframe',
  topicSegments: '&id, lectureId, [lectureId+start]',
  topics:        '&id, lectureId, [lectureId+sortKey]',
  indexes:       '&lectureId',
  checkpoints:   '&lectureId',
  corrections:   '&id, lectureId, segmentId, createdAt',
  vocab:         '&id',
  fileHandles:   '&lectureId',
  settings:      '&key',
});
```
(Only indexed fields are listed in `stores()`; all other fields below are stored normally. **verify** compound-index and nested-key syntax with Context7.)

### 2.1 Row shapes (TypeScript, zod schemas live in `packages/core/src/types`)

**lectures**
| Field | Type | Notes |
|---|---|---|
| `id` | string (ULID) | |
| `title` | string | |
| `sourceType` | `'file' \| 'youtube' \| 'sample' \| 'pack'` | |
| `youtubeId?` | string | validated 11-char id; required when `sourceType` is `youtube`. **In the extension, YouTube lectures are looked up by this id** (at most one lecture per video id per origin, enforced by the repository's upsert) |
| `transcriptSource` | `'asr' \| 'captions' \| 'listen' \| 'paste'` | `asr` = own file through Whisper; `captions` = YouTube captions (extension); `listen` = Listen mode; `paste` = website paste mode |
| `captionTrack?` | `{ lang, kind: 'manual' \| 'auto', translated: boolean, label }` | which YouTube track was read (`transcriptSource: 'captions'`) |
| `listenedRanges?` | `[start, end][]` (s) | video time already heard in Listen mode (drives "Searching 12m of 58m so far") |
| `file?` | `{ name, size, lastModified, type, durationSec, fingerprint }` | fingerprint = SHA-256 of first 4 MB + size |
| `durationSec` | number | |
| `language` | `'auto' \| 'en' \| 'hi'` | |
| `subject` | `'general' \| 'sql' \| 'dsa' \| 'webdev' \| 'ml-ai' \| 'medical-physio'` | |
| `customTerms` | string[] | user's subject words |
| `tier` | `'fast' \| 'accurate'` | tier used |
| `models` | `{ asr?, vad?, embed, clip?, ocr? }` each `{ id, revision }` | needed for re-index/compat; caption and paste lectures have no `asr`/`vad`/`ocr` |
| `features` | `{ screenText: boolean, pictures: boolean }` | |
| `status` | `'queued' \| 'processing' \| 'paused' \| 'ready' \| 'error'` | |
| `progress` | `{ stage, processedSec, totalSec }` | |
| `stats` | `{ speechSec, silenceSkippedSec, framesSampled, framesKept, ocrFrames, rtf }` | shown in UI + evals |
| `error?` | `{ code, message }` | codes from ARCHITECTURE §14 |
| `pack?` | `{ importedAt, packFormat, appVersion }` | if imported |
| `createdAt`, `updatedAt` | number (ms) | |

**segments** — `id, lectureId, source ('speech'|'screen'), tag ('said'|'code'|'slide'), start, end, text, textPhonetic, lang ('en'|'hi'|'mixed'), frameId?, confidence?, edited?` (caption cues become `speech` segments)

**windows** — `id, lectureId, start, end, segmentIds[], text, textPhonetic, embedding (Float32Array), topicSegmentId`

**frames** — `id, lectureId, t, kind ('code'|'slide'|'picture'|'other'), hash (dHash hex), sharpness, ocrText, ocrLines [{text,x,y,w,h,conf}], clipEmbedding (Float32Array), thumb (Blob, WebP ~320 px), full? (Blob, JPEG ~1280 px, slide keyframes only), slideGroupId?, isSlideKeyframe (0|1)`

**topicSegments** — `id, lectureId, start, end, title?, centroid (Float32Array)`

**topics** — `id, lectureId, label, sortKey, source ('slide'|'phrase'|'subject'), score, occurrences, moments [{start, end, depth}]`

**indexes** — `lectureId, snapshot (Uint8Array), embedModel {id, revision}, builtAt, complete (boolean)`

**checkpoints** — `lectureId, stage, audioSec, frameSec, windowsDone, updatedAt`

**corrections** — `id, lectureId, segmentId, before, after, scope ('one'|'all'), affectedSegmentIds[], createdAt, undone?`

**vocab** — `id, name, terms[], abbreviations { short: string[] }` (user lists only; built-in lists ship as JSON in `packages/core/vocab/`)

**fileHandles** — `lectureId, handle (FileSystemFileHandle)` (website, Chrome/Edge only; unused in the extension)

**settings** — `key, value`. Keys:
`theme ('system'|'light'|'dark')`, `reduceTransparency ('system'|'on'|'off')`, `reduceMotion ('system'|'on'|'off')`, `tierOverride (null|'fast'|'accurate')`, `defaultLanguage`, `defaultSubject`, `notifyWhenDone`, `keepAwake`, `analyticsOptOut` (website), `mobileModelConsent` (website), `onboardingSeen`, `momentsSort ('best'|'time')`. Extension-only keys (preferred caption language, show dots on the progress bar, Listen mode tips seen) are fixed in Phase 7; `settings` is key/value, so adding keys needs no migration.
Dexie is the main record for every setting. `theme` is also kept in `localStorage` by `next-themes`, and `reduceMotion` / `reduceTransparency` are copied to `localStorage` for a pre-paint read (DESIGN_SYSTEM §13). On load, Dexie wins if the two disagree.

---

## 3. Repositories (`packages/db/src/repos/`)
`lectures.ts` create/get/getByYoutubeId/upsertYoutube/list/rename/updateStatus/updateProgress/delete (cascades in one transaction across every table) · `segments.ts` appendMany/getRange/update · `windows.ts` appendMany/updateEmbeddings · `frames.ts` appendMany/getSlides/getThumb · `topics.ts` replaceForLecture · `indexes.ts` saveSnapshot/load · `checkpoints.ts` save/get/clear · `corrections.ts` apply/undo/list · `vocab.ts` · `handles.ts` save/get/verifyPermission · `settings.ts` get/set/subscribe · `storage.ts` estimate/persist/clearAll.

All writes during processing are **batched** (e.g. every 50 segments / 20 frames) inside transactions.

---

## 4. Re-linking the video file
1. Chrome/Edge: store the `FileSystemFileHandle`; on open → `queryPermission` → if needed `requestPermission` (user click).
2. Otherwise: ask the user to pick the file once.
3. Verify `name + size + lastModified` (fast); if any differ, verify `fingerprint`. Mismatch → `E_RELINK_MISMATCH`.
4. Lectures without the video still open: search, moments, transcript, topics, slides, revision sheet all work; only playback asks for the file.
5. YouTube lectures need no re-linking: the extension finds them by video id when that video is open; the website plays them in the embed.

---

## 5. Migrations (the "saved data is sacred" rules)
- New version = new `db.version(n).stores({...}).upgrade(tx => …)`. Old versions stay in the code.
- Allowed: add tables, add indexes, add fields with defaults, backfill in `upgrade`.
- Not allowed: rename/delete tables or fields in place, change a field's meaning.
- **Every migration has a test**: create a `v(n-1)` DB with fixture rows (fake-indexeddb) → open with the new schema → assert data is intact and new fields are filled.
- Embedding model change = a migration that marks lectures `needsReembed` and re-embeds windows in the background on next open (text kept, vectors replaced, index rebuilt).
- **Planned:** V2 → `version(2)` adds `notes`, `flashcards`, `quizzes`, `chats`. V3 → `version(3)` adds `courses`, `courseLectures`.

---

## 6. Lecture Pack format (`.kinora`) — `packFormat: 1`

A zip (fflate) with **no video and no audio**.

```
manifest.json
segments.json
windows.json            # without embeddings
embeddings.bin          # Float32 LE, windows order, dims in manifest
frames.json             # frame meta + OCR text/lines (no images)
clip.bin                # Int8-quantised CLIP vectors + per-vector scale (optional)
thumbs/<frameId>.webp   # optional, ~320 px
slides/<frameId>.jpg    # optional ("Include slide images")
topicSegments.json
topics.json
corrections.json
```

**manifest.json**
```json
{
  "app": "kinora",
  "packFormat": 1,
  "appVersion": "1.0.0",
  "createdAt": "2026-…",
  "lecture": {
    "title": "…", "sourceType": "file|youtube|sample",
    "youtubeId": "…", "file": { "name": "…", "size": 0, "durationSec": 0, "fingerprint": "…" },
    "transcriptSource": "asr|captions|listen|paste", "captionTrack": { "lang": "hi", "kind": "auto", "translated": false, "label": "…" },
    "language": "hi", "subject": "sql", "customTerms": []
  },
  "models": { "embed": {"id":"…","revision":"…"}, "clip": {"id":"…","revision":"…"} },
  "dims": { "embed": 384, "clip": 512 },
  "counts": { "segments": 0, "windows": 0, "frames": 0, "topics": 0 },
  "files": { "segments.json": "sha256…", "…": "sha256…" }
}
```

**YouTube Packs = index + video id only, never media.** When `sourceType` is `youtube`: `youtubeId` required, no `file`, and **no `thumbs/` or `slides/` entries** (the import rejects them). Text and vectors from frames (OCR text, CLIP vectors, if spike X5 ships screen search on YouTube) are index data and may be included. A file Pack has `file` and no `youtubeId`. Enforced by the manifest's zod schema.

**Export:** user picks options (include thumbnails / slide images; file lectures only) → size shown before saving → `Lecture title.kinora`. Works the same in the extension's side panel and on the website.

**Import (worker):**
1. Size checks (file ≤ 300 MB; total uncompressed ≤ 400 MB; ≤ 5,000 entries; ratio guard against zip bombs).
2. Entry names from an **allowlist** only (exact names + `thumbs/*.webp`, `slides/*.jpg`); reject `..`, absolute paths, anything else.
3. Every JSON parsed with **zod**; binaries length-checked against `counts` × `dims`; SHA-256 checksums verified.
4. Compatibility: `packFormat` ≤ current (older formats upgraded by converters in `packages/core/pack/upgrade`). Embed model mismatch → keep text, re-embed with the current model (warn). CLIP mismatch → picture search off for that lecture until re-processed with the video.
5. Write all rows in one transaction with **new IDs** (never trust incoming IDs).
6. **Rebuild the Orama index** from the data in `index.worker` (never deserialize an index from a Pack).
7. Re-link: YouTube → ready (extension: open `youtube.com/watch?v=<id>`; website: the embed); file → ask to pick the same file (verify as §4). If a YouTube lecture with the same video id already exists in this origin, ask before replacing it.

**Versioning rule:** any change to the Pack layout bumps `packFormat` and adds an upgrade converter + a fixture Pack of the old format to the tests. Old Packs must open forever.

---

## 7. Storage budget (estimate per hour of lecture)
| Data | Approx. |
|---|---|
| Segments (speech + screen) | < 1 MB |
| Windows + text embeddings (~240 × 384-dim) | ~0.4 MB |
| Frames: thumbnails (300–900 × ~15 KB) | 5–13 MB |
| CLIP vectors | ~1–2 MB |
| Slide keyframes full JPEG (~40–80 × ~120 KB) | 5–10 MB |
| Orama snapshot | 1–4 MB |
| **Total** | **~15–30 MB/hour** (3-hour lecture ≈ 45–90 MB) |

- Before processing: estimate space needed vs `navigator.storage.estimate()`; warn if tight.
- After the first lecture: `navigator.storage.persist()`.
- Library shows used / available.
- Downloaded models live in the browser cache (separate); Settings → "Remove downloaded models".

---

## 8. Deleting
- **Delete lecture** → one transaction across every table + its file handle.
- **Clear all data** (Settings, double confirm) → delete the database, clear model cache, reset settings.
- The privacy page explains both, plus "clear site data" in the browser.

---

## 9. Eval data (not in IndexedDB)
- `/lab` → "Export lecture data" writes `evals/lectures/<L>.json` (segments, windows, frames meta, topics, settings, models). The extension's dev build has the same export for YouTube caption lectures (Phase X / 8); their text is third-party, so it goes to `evals/private/` only.
- Own lectures → `evals/lectures/`. Third-party → `evals/private/` (gitignored).
- Format = the Pack JSON shapes (same zod schemas), so the eval runner reuses `packages/core` loaders.
