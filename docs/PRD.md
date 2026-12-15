# PRD — Kinora (Product Requirements)

> **Skills for this file**
> - **Superpowers** `/superpowers:brainstorm` — challenge each feature before a phase starts; turn acceptance criteria into tests.
> - **Last30days** — before Phase 0 and the landing page: what people say about lecture search, in-browser AI, Hinglish tools.
> - **Reality Checker** agent — at the end, verify every acceptance criterion below actually works.
> - **Humanizer** — any user-facing copy that comes from this file.
>
> This file is the **contract**: what Kinora does and how we know it works. If code and this file disagree, this file wins (or update it with Krishna's OK and log it in `docs/DECISIONS.md`).

---

## 1. One-liner

**Kinora — find that part of any video.** Type what you remember, in English, Hindi or Hinglish. Kinora lists every moment that topic was **said**, **written on screen** or **shown**, tells you which moments actually **explain** it, and jumps the video there. All of it runs privately in your browser, free.

---

## 2. The problem

- Long videos (3-hour lectures, 2-hour podcasts, recorded classes) are impossible to search. People scrub the timeline for 10–20 minutes to find one part.
- YouTube's search handles Hinglish badly and can't search what's **on the screen** (code, slides, diagrams).
- Even when a tool finds a keyword, it finds the **first mention**, not the part where the topic is **actually explained**.
- Existing AI tools need uploads, accounts, subscriptions, or only work on YouTube.

---

## 3. Who it's for (and the real stories we design around)

| User | Story | What Kinora must do |
|---|---|---|
| **Coding student** | Watching a 3-hour CampusX SQL video. "Where did he explain GROUP BY?" | All Moments: the 2 real explanations first, then the examples, the code shown on screen, the passing mentions. Play all. Copy the query from the screen. |
| **Physiotherapy / medical student** | A 2-hour anatomy lecture. "Rotator cuff" and "the knee joint diagram". | Medical terms transcribed correctly (Subject words), every moment listed, diagrams found by description (Picture search), slides saved as PDF, a revision sheet for exams. Works on her phone through a Lecture Pack. |
| **Podcast listener** | A Raj Shamani episode, Hinglish. "Paise bachane wala part." | YouTube mode (V1: pasted transcript, V2: extension), Roman → Devanagari matching, jump in the YouTube player. |
| **College student with recordings** | Class recordings from the college LMS. | Local file, private, processed once, searchable forever. Share a Pack with classmates so they don't wait. |

**Primary device:** laptop with Chrome/Edge (strong ones like Krishna's RTX 5060 and normal college laptops).
**Secondary:** phones, for searching Packs and YouTube lectures (not for processing 3-hour files).

---

## 4. V1 feature list (the contract)

Legend: ★ = one of the **13 upgrade features** chosen on Dec 9. Every feature has acceptance criteria (AC). Visual and motion details are in `docs/DESIGN_SYSTEM.md` §8.

### A. Getting a video in

**F-01 Drop a file.** MP4, WebM, MOV video; MP3, M4A, WAV, OGG audio; up to **3 hours**.
- AC: drag-and-drop or browse; unsupported container (MKV, AVI, WMV) → "Convert this to MP4 first" with a one-line why; > 3 h → clear message; never crashes the tab.

**F-02 YouTube link mode.** Paste a YouTube link → official YouTube player. Paste the transcript from YouTube's "Show transcript" panel, or upload `.srt`/`.vtt`.
- AC: works with `watch?v=`, `youtu.be/`, `shorts/`, `embed/`, extra params; a 3-step visual guide shows how to copy the transcript; Devanagari, Roman and mixed transcripts all parse; bad link / no timestamps → clear message; no screen or picture search in this mode, and the UI says so.

**F-03 Laptop check.** Detects WebGPU, memory and GPU limits → **Fast** or **Accurate** mode, shown to the user ("Your laptop: Strong — Accurate mode"), changeable in settings. Asks for the high-performance GPU; if the browser got an integrated GPU on a laptop that also has a dedicated one, shows a tip on switching.
- AC: correct tier on Krishna's laptop (Accurate) and with WebGPU disabled (Fast, WASM, "This browser will be slower" notice).

**F-04 One-time model download.** Explains what downloads and why, shows size and progress, retries, cached forever after.
- AC: progress visible; reload mid-download resumes from cache; second visit skips the screen.

**★ F-05 Subject words.** Before processing, pick a subject (**General, SQL, DSA, Web dev, ML/AI, Medical / Physiotherapy**) and/or type your own key terms.
- Used for: (a) helping transcription spell terms right (Whisper prompt if supported, otherwise post-correction by phonetic match), (b) **abbreviations** in search (ACL ⇄ anterior cruciate ligament, DBMS ⇄ database management system), (c) boosting the Topic Index.
- AC: on a test clip, a term like "quadriceps" or "GROUP BY" that base Whisper misspells is transcribed or corrected right with the subject on; searching "ACL" finds "anterior cruciate ligament".

### B. Processing (all in the browser)

**F-06 Transcription.** English / Hindi / Hinglish, timestamps on every line, streamed in chunks (no crash on 3-hour files).
- AC: 60-minute file processes with bounded memory; Hindi speech isn't output in Urdu script (forced `hi` + detection warning).

**★ F-07 Skip silence.** Voice detection removes silent stretches before transcription.
- AC: faster processing on lectures with pauses; no invented text in silent parts; "Skipped 18 min of silence" shown after processing; silent stretches drawn as faint gaps on the timeline.

**F-08 Reading the screen (OCR).** Frames sampled every ~2–3 s, unchanged frames skipped, the rest OCR'd and tagged **code** or **slide**.
- AC: code in VS Code (dark theme, font 18+) and a typical slide are read well enough to search; frames OCR'd per hour is reported.

**★ F-09 Picture understanding.** The same changed frames get an image embedding (CLIP), so diagrams, X-rays, charts and demonstrations can be found by description.
- AC: "knee joint diagram", "flowchart", "graph" find the right frames in test lectures; toggle "Understand pictures" (on by default for video).

**★ F-10 Search while processing.** Results appear as soon as the first parts are done. Shows "Searching 1h 12m of 3h so far".
- AC: searching after 1 minute of processing returns results from the processed part; the timeline shows processed vs still-working regions.

**F-11 Live transcript.** Lines appear while processing.

**F-12 Resume + notify + keep awake.** Progress is saved continuously. If the tab closes, the lecture shows **Paused → Resume** and continues from the last checkpoint. Optional "Notify me when done" (Notifications API) and "Keep laptop awake while processing" (Screen Wake Lock).
- AC: close the tab at 40% → reopen → Resume continues from ~40%, not 0; notification fires when done (if allowed).

### C. Searching — the heart of Kinora

**F-13 One search bar** (`Ctrl/Cmd+K`) over speech + screen text + pictures, by keyword, sound-alike spelling and meaning.

**F-14 Hinglish + transliteration.** Roman Hinglish queries match Devanagari text and vice versa; spelling variants match (bachane / bachaane, zaroori / jaruri).
- AC: ≥ 40 Roman ↔ Devanagari unit-test pairs pass; real Hinglish podcast queries find the right moment.

**★ F-15 All Moments.** A search returns a **list of moments** (spans with start–end), not one jump. Each moment has a **depth label**:
  - **EXPLAINED** — the speaker stays on the topic (long span, teaching cues like "matlab", "for example", "let's understand", questions, slide/code backing it up)
  - **EXAMPLE** — a worked example (code on screen, "maan lo", "for example", query/answer pattern)
  - **SHOWN** — on screen (code, slide or picture) but not said
  - **MENTIONED** — a passing mention (one short window, then the topic changes)
  - **No label** — when the label's confidence is low, the moment is still listed (and played by Play all) but shows no depth chip. A missing label is better than a wrong one.
- Sort: **Best explanation first** (default) or **Time order**. Shows duration of each moment, a preview with matched words highlighted, tag chips (said / code / slide / picture).
- AC: for multi-moment eval questions, Recall@10 meets the baseline; depth labels match Krishna's labels on the eval set at a recorded accuracy; "GROUP BY" in a SQL lecture puts the real explanations above passing mentions.

**★ F-16 Play all.** Plays only the found moments back-to-back, skipping everything else ("3-hour lecture → 14 minutes of GROUP BY"). Works for file and YouTube players.
- AC: plays each span in order, moves to the next automatically, shows "2 of 7 · GROUP BY", next/previous/stop controls, respects the sort order.

**★ F-17 Ctrl+F feel.** Every match is a dot on the timeline; "3 of 7" counter; **N / P** (and Enter / Shift+Enter) jump next/previous; Esc closes.
- AC: dots match results; keyboard works without a mouse.

**F-18 The jump.** Selecting a moment seeks to `start − 2 s`, plays, and the matching transcript line scrolls into view and **glows**.

**★ F-19 Topic Index.** Like the index at the back of a textbook: every topic in the lecture with where it appears, made automatically (slide titles, key phrases, subject words). Click a topic → its All Moments.
- AC: a 1-hour lecture gets a useful index (not junk words); A–Z rail; each topic shows a mini timeline of where it occurs.

**F-20 Smart empty states.** No results → suggestions ("Try fewer words", "Try Hindi or English", "Turn on screen reading"), and Topic Index shortcuts.

### D. The workspace

**F-21 Player** (file or YouTube) with Kinora controls: play/pause, time, scrubber with dots and processed/silent regions, speed 0.75–2×, volume, fullscreen, keyboard shortcuts (`?` shows them).

**F-22 Synced transcript.** Current line highlighted and auto-scrolling; pauses when the user scrolls ("Back to current line"); click a line to jump; screen text inline with a code/slide icon; virtualised (smooth on 3-hour lectures).

**★ F-23 Fix a word.** Click a wrong word, correct it; search updates instantly. Offers **"Fix all 12"** when the same mistake appears elsewhere. Undo available; originals kept.
- AC: fixed words are searchable immediately; undo restores; fixes survive reload and go into Packs.

### E. Take it with you

**★ F-24 Slides PDF.** Every unique slide/board frame from the recording in a gallery; select/deselect; download as PDF.
- AC: duplicates removed; best (sharpest) frame kept per slide; PDF opens in any reader; timestamp under each slide optional.

**★ F-25 Revision sheet.** Any search → one clean page: the topic, every moment with time, depth label, what was said (highlighted), the slide/code screenshot. Export **PDF** (browser print engine, so Devanagari renders right) and **Markdown**. For YouTube lectures, times are clickable `youtu.be/…?t=` links.
- AC: Hindi/Devanagari text prints correctly; one topic = one or two pages, readable when printed.

**★ F-26 Copy code.** On code moments: "Copy code" with syntax highlighting, indentation rebuilt from OCR layout. Labelled best-effort.
- AC: a clean VS Code frame gives runnable code for simple snippets; never claims to be exact.

**F-27 Export transcript.** `.txt` (with timestamps), `.srt`, `.vtt`.

### F. Library & sharing

**F-28 My Library.** Transcripts, indexes, thumbnails and slide frames saved in the browser; reopening is instant; the video is re-linked (file handle or one-time pick), never copied. Rename, delete, storage used.

**★ F-29 Lecture Packs.** Export a lecture as a small `.kinora` file (no video): transcript, screen text, picture embeddings, topics, fixes, slide thumbnails. Anyone opens it with the same YouTube link or video file and searches instantly — **no processing**. Works on phones.
- AC: a Pack made on the laptop opens on a phone and search works; a broken/malicious Pack is rejected with a clear message; Pack size shown before export.

### G. The website, trust and feedback

**F-30 Landing page** with the 4 effects, live demo from the real app, proof section with real eval numbers, FAQ (`docs/DESIGN_SYSTEM.md` §10).

**F-31 Sample lecture** — try instantly with no upload and no processing (precomputed). **Status: video not decided yet** (see §11). Until then the landing demo uses a clearly labelled demo script, and the "Try the sample" button stays hidden.

**F-32 Privacy page** in plain words (also the extension's privacy link in V2).

**F-33 Report a problem.** Button in the footer, app menu and on every error screen. Opens a prefilled **GitHub Issue** (bug form) with app version, page, browser, OS, device tier, WebGPU yes/no and the error code. **Never** transcript, file names or search text. The user sees exactly what will be sent first. Fallback: "Copy details" (for people without GitHub, to send by WhatsApp/email).
- AC: the issue opens with the fields filled; nothing private included.

**F-34 Visitor count.** Vercel Web Analytics — cookie-less page views only. A "Don't count my visits" switch in settings.

**F-35 Light + dark mode** that never breaks: system default, manual toggle, no white flash, every screen tested in both.

### H. Devices and browsers

**F-36 Device support.**
| | Laptop / desktop | Phone |
|---|---|---|
| Process own video files | ✅ (Chrome/Edge best) | ❌ friendly message: "Process it on a laptop, then send yourself a Lecture Pack" |
| YouTube mode, Packs, sample, search, Play all, revision sheet | ✅ | ✅ |
| Meaning search | ✅ | ✅ after a one-time model download that the user agrees to first (keyword + sound-alike search work instantly without it) |

Browsers: Chrome and Edge = full; Firefox and Safari = supported with the slower fallback where WebGPU isn't available; a notice explains it.

---

## 5. Not in V1
Chat with the video, notes, flashcards, quiz, heatmap, the Chrome extension (V2) · own Hinglish model, course-wide search, offline/installable app (V3) · accounts, cloud sync, comments, sharing links (never — Packs are the sharing method).

---

## 6. Website vs Chrome extension

The website is the full studio for any video; the extension (V2) is quick search right where people already watch. **Same search engine inside (`packages/core`), so the same search gives the same results.**

| | Website (V1) | Extension (V2) |
|---|---|---|
| Where | Its own link | On YouTube, next to the video |
| Videos | Any: own files, YouTube | YouTube only |
| Waiting | Processes once | None — uses YouTube's own captions |
| Searches | Speech + screen text + pictures | Speech only (we never download YouTube video) |
| All Moments, Play all, Ctrl+F, Topic Index | ✅ | ✅ dots on YouTube's own progress bar |
| Slides PDF, Copy code, Picture search | ✅ | ❌ (need video frames) |
| Lecture Packs | Make + open | "Send to app" → make a Pack on the website |
| Library | Everything | Recent videos |
| Devices | Laptop + phone, any browser | Desktop Chrome / Edge / Brave |
| Chat, notes, flashcards, quiz | V2 | V2 |

"Open in full app" in the extension carries the video + captions over to the website library (`externally_connectable` messaging).

---

## 7. Later versions (so V1 is built ready for them)

**V2**
- Chrome extension (Manifest V3, no remote code, permissions: youtube.com + storage). Tested with "Load unpacked" by Krishna and friends first, then published on the Chrome Web Store (one-time US$5).
- Chat with the video: Gemini Nano via Chrome's Prompt API where available, WebLLM fallback; answers cite clickable timestamps.
- Notes on moments, flashcards and quiz generated from moments, a heatmap of important parts.

**V3**
- Fine-tuned Hinglish Whisper (trained on Krishna's RTX 5060, published on Hugging Face, plugged in as a registry entry). Must beat V1's WER baseline.
- Course-wide search across many lectures.
- Offline / installable app (PWA).

---

## 8. Success metrics (honest, measured — `docs/TESTING.md` §8)

| Metric | V1 target (goal, not a claim) |
|---|---|
| Hit@3 on single-answer questions | ≥ 80% |
| Recall@10 on multi-moment questions | ≥ 75% |
| Depth label accuracy (EXPLAINED vs MENTIONED) | recorded, then improved |
| Search latency after index load | p50 < 150 ms, p95 < 300 ms on Krishna's laptop |
| Landing page | LCP < 2.5 s; Lighthouse Perf ≥ 90, A11y ≥ 95, BP ≥ 95, SEO ≥ 95 |
| Processing a 1-hour lecture | measured and shown honestly per tier |
| Crashes on a 3-hour file | 0 |

Only real measured numbers appear on the site and README. Never rounded up.

---

## 9. Constraints
- ₹0 running cost at any number of users. Only cost: the one-time US$5 Chrome Web Store fee (V2).
- No backend, no accounts, no paid APIs, no keys.
- Static hosting on Vercel (free plan).
- Must work on normal student laptops (Fast tier), not just strong GPUs.

---

## 10. Risks and how we handle them

| Risk | Plan |
|---|---|
| Whisper too slow on weak laptops | Device tiers, skip silence, search-while-processing, Packs so one person processes for a class |
| Hinglish transcription quality | Forced `hi` + Subject words + Fix a word now; V3 fine-tuned model later |
| OCR misreads code | Best-effort label, change detection, larger-font guidance, Copy code never claims exact |
| CLIP doesn't understand Hinglish queries | Picture search uses the English-capable text side; Hinglish words mapped through Subject words / abbreviations; limitation stated in the UI help |
| Storage quota on big lectures | Store only thumbnails + slide frames, not video; show usage; `navigator.storage.persist()` |
| Browser differences (WebGPU) | WASM fallback, clear notices, test matrix in Phase 18 |
| Pack files from strangers | Strict validation, size limits, no code, text rendered as text (`docs/SECURITY.md` §5) |
| YouTube terms | Official player only; never download; transcripts pasted by the user |

---

## 11. Open items
| Item | Status | Owner |
|---|---|---|
| Sample lecture video | **Not decided.** Options: Krishna records his own 8–10 min Hinglish lecture (guide in `BUILD_PROMPT.md` Appendix B), or a lecture used with written permission / a licence that allows it. Build uses a placeholder until then. | Krishna |
| Logo | v2 chosen; may change later. Swappable by design (`DESIGN_SYSTEM.md` §9). | Krishna |
| Custom domain | Later, optional. | Krishna |

---

## 12. Glossary
- **Segment** — one transcript line or one screen-text block, with start/end.
- **Window** — ~20–30 s overlapping chunk of segments; the unit we index.
- **Frame** — a sampled video frame that changed enough to be read (OCR) and understood (CLIP).
- **Topic segment** — a stretch of the lecture about one thing (found by topic segmentation).
- **Moment / span** — a search result: a continuous stretch (start–end) about the query, built from windows.
- **Depth label** — EXPLAINED / EXAMPLE / SHOWN / MENTIONED.
- **Lecture Pack** — `.kinora` file with everything needed to search a lecture, without the video.
- **Tier** — Fast or Accurate model set, picked from the laptop check.
