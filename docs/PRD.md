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

**Kinora — find that part of any video.** Type what you remember, in English, Hindi or Hinglish. Kinora lists every moment that topic was **said**, **written on screen** or **shown**, tells you which moments actually **explain** it, and jumps the video there. On YouTube it works right next to the video (Chrome extension); for your own video files it works on the website. All of it runs privately in your browser, free.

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
| **Coding student** | Watching a 3-hour CampusX SQL video **on YouTube**. "Where did he explain GROUP BY?" | Opens the Kinora side panel, searches the captions. All Moments: the 2 real explanations first, then the examples, the code shown on screen, the passing mentions. Play all, with dots on YouTube's own progress bar. Copy the query from the screen (on YouTube while the video plays at 1080p or higher; always for files). |
| **Physiotherapy / medical student** | A 2-hour anatomy lecture. "Rotator cuff" and "the knee joint diagram". | Medical terms transcribed correctly (Subject words), every moment listed, diagrams found by description (Picture search), slides saved as PDF, a revision sheet for exams. Works on her phone through a Lecture Pack. |
| **Podcast listener** | A Raj Shamani episode on YouTube, Hinglish. "Paise bachane wala part." | The extension reads the episode's captions (Hindi auto-captions often come in Devanagari); Roman → Devanagari matching; the YouTube video jumps there. No captions → Listen mode. |
| **College student with recordings** | Class recordings from the college LMS. | Local file, private, processed once, searchable forever. Share a Pack with classmates so they don't wait. |

**Primary device:** laptop or desktop with Chrome (also Edge and Brave, which install from the Chrome Web Store), strong ones like Krishna's RTX 5060 and normal college laptops.
**Secondary:** phones, for searching Packs and pasted-transcript YouTube lectures on the website (no extensions on mobile Chrome; no processing 3-hour files).

---

## 4. V1 feature list (the contract)

Legend: ★ = one of the **13 upgrade features** chosen on Dec 9. Every feature has acceptance criteria (AC). Visual and motion details are in `docs/DESIGN_SYSTEM.md` §8. **Which surface has what:** §6 (extension on YouTube vs website). Feature ids stay stable; the extension-only features are F-37–F-42 at the end of this section.

### A. Getting a video in

**F-01 Drop a file.** MP4, WebM, MOV video; MP3, M4A, WAV, OGG audio; up to **3 hours**.
- AC: drag-and-drop or browse; unsupported container (MKV, AVI, WMV) → "Convert this to MP4 first" with a one-line why; > 3 h → clear message; never crashes the tab.

**F-02 YouTube paste mode (website, limited fallback).** For people without the extension (other browsers, phones). Paste a YouTube link → official YouTube player. Paste the transcript from YouTube's "Show transcript" panel, or upload `.srt`/`.vtt`. The page points Chrome users to the extension.
- AC: works with `watch?v=`, `youtu.be/`, `shorts/`, `embed/`, extra params; a 3-step visual guide shows how to copy the transcript; Devanagari, Roman and mixed transcripts all parse; bad link / no timestamps → clear message; no screen or picture search in this mode, and the UI says so.

**F-03 Laptop check.** Detects WebGPU, memory and GPU limits → **Fast** or **Accurate** mode, shown to the user ("Your laptop: Strong — Accurate mode"), changeable in settings. Asks for the high-performance GPU; if the browser got an integrated GPU on a laptop that also has a dedicated one, shows a tip on switching.
- AC: correct tier on Krishna's laptop (Accurate) and with WebGPU disabled (Fast, WASM, "This browser will be slower" notice).

**F-04 One-time model download.** Explains what downloads and why, shows size and progress, retries, cached forever after. The extension and the website each download their own copy (browser caches are per site); onboarding says so plainly ("one-time download of about N MB"). Fast tier first, the rest in the background (Quality plan §3).
- AC: progress visible; reload mid-download resumes from cache; second visit skips the screen.

**★ F-05 Subject words.** Before processing, pick a subject (**General, SQL, DSA, Web dev, ML/AI, Medical / Physiotherapy**) and/or type your own key terms.
- Used for: (a) helping transcription spell terms right (Whisper prompt if supported, otherwise post-correction by phonetic match), (b) **abbreviations** in search (ACL ⇄ anterior cruciate ligament, DBMS ⇄ database management system), (c) boosting the Topic Index.
- AC: on a test clip, a term like "quadriceps" or "GROUP BY" that base Whisper misspells is transcribed or corrected right with the subject on; searching "ACL" finds "anterior cruciate ligament".

### B. Processing (all in the browser)

**F-06 Transcription.** English / Hindi / Hinglish, timestamps on every line, streamed in chunks (no crash on 3-hour files).
- AC: 60-minute file processes with bounded memory; Hindi speech isn't output in Urdu script (language detected once per lecture, never forced to `hi`; other-script output removed by the junk filter, DECISIONS 2026-12-15).

**★ F-07 Skip silence.** Voice detection removes silent stretches before transcription.
- AC: faster processing on lectures with pauses; no invented text in silent parts; "Skipped 18 min of silence" shown after processing; silent stretches drawn as faint gaps on the timeline.

**F-08 Reading the screen (OCR).** Frames sampled every ~2–3 s, unchanged frames skipped, the rest OCR'd and tagged **code** or **slide**.
- AC: code in VS Code (dark theme, font 18+) and a typical slide are read well enough to search; frames OCR'd per hour is reported.

**★ F-09 Picture understanding.** The same changed frames get an image embedding (CLIP), so diagrams, X-rays, charts and demonstrations can be found by description.
- AC: "knee joint diagram", "flowchart", "graph" find the right frames in test lectures; toggle "Understand pictures" (on by default for video).

**★ F-10 Search while processing.** Results appear as soon as the first parts are done. Shows "Searching 1h 12m of 3h so far". On YouTube, captions make a video searchable in seconds; Listen mode grows the searchable part as the video plays.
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

**★ F-16 Play all.** Plays only the found moments back-to-back, skipping everything else ("3-hour lecture → 14 minutes of GROUP BY"). Works with YouTube's own page player (extension), the file player and the YouTube embed (website).
- AC: plays each span in order, moves to the next automatically, shows "2 of 7 · GROUP BY", next/previous/stop controls, respects the sort order.

**★ F-17 Ctrl+F feel.** Every match is a dot on the timeline (on YouTube: on YouTube's own progress bar, F-40); "3 of 7" counter; **N / P** (and Enter / Shift+Enter) jump next/previous; Esc closes.
- AC: dots match results; keyboard works without a mouse.

**F-18 The jump.** Selecting a moment seeks to `start − 2 s`, plays, and the matching transcript line scrolls into view and **glows**.

**★ F-19 Topic Index.** Like the index at the back of a textbook: every topic in the lecture with where it appears, made automatically (slide titles, key phrases, subject words). Click a topic → its All Moments.
- AC: a 1-hour lecture gets a useful index (not junk words); A–Z rail; each topic shows a mini timeline of where it occurs.

**F-20 Smart empty states.** No results → suggestions ("Try fewer words", "Try Hindi or English", "Turn on screen reading"), and Topic Index shortcuts.

### D. The workspace

**F-21 Player** (website: file or YouTube embed) with Kinora controls: play/pause, time, scrubber with dots and processed/silent regions, speed 0.75–2×, volume, fullscreen, keyboard shortcuts (`?` shows them).

**F-22 Synced transcript.** Current line highlighted and auto-scrolling; pauses when the user scrolls ("Back to current line"); click a line to jump; screen text inline with a code/slide icon; virtualised (smooth on 3-hour lectures).

**★ F-23 Fix a word.** Click a wrong word, correct it; search updates instantly. Offers **"Fix all 12"** when the same mistake appears elsewhere. Undo available; originals kept.
- AC: fixed words are searchable immediately; undo restores; fixes survive reload and go into Packs.

### E. Take it with you

**★ F-24 Slides PDF.** Every unique slide/board frame from the recording in a gallery; select/deselect; download as PDF.
- AC: duplicates removed; best (sharpest) frame kept per slide; PDF opens in any reader; timestamp under each slide optional.

**★ F-25 Revision sheet.** Any search → one clean page: the topic, every moment with time, depth label, what was said (highlighted), the slide/code screenshot (not for YouTube lectures: times and links only). Export **PDF** (browser print engine, so Devanagari renders right) and **Markdown**. For YouTube lectures, times are clickable `youtu.be/…?t=` links.
- AC: Hindi/Devanagari text prints correctly; one topic = one or two pages, readable when printed.

**★ F-26 Copy code.** On code moments: "Copy code" with syntax highlighting, indentation rebuilt from OCR layout. Labelled best-effort.
- AC: a clean VS Code frame gives runnable code for simple snippets; never claims to be exact.

**F-27 Export transcript.** `.txt` (with timestamps), `.srt`, `.vtt`.

### F. Library & sharing

**F-28 My Library.** Transcripts, indexes, thumbnails and slide frames saved in the browser; reopening is instant; the video is re-linked (file handle or one-time pick), never copied. Rename, delete, storage used. In the extension: a list of indexed YouTube videos (keyed by video id); reopening one you already indexed loads instantly. The two libraries are separate (different origins); Packs move a lecture between them.

**★ F-29 Lecture Packs.** Export a lecture as a small `.kinora` file (no video): transcript, screen text, picture embeddings, topics, fixes, slide thumbnails. Anyone opens it with the same YouTube link or video file and searches instantly — **no processing**. Works on phones (website). A Pack from YouTube holds the index + video id only: **no media, no frames or thumbnails**.
- AC: a Pack made on the laptop opens on a phone and search works; a Pack made in the extension opens on the website and in another person's extension; a broken/malicious Pack is rejected with a clear message; Pack size shown before export.

### G. The website, trust and feedback

**F-30 Landing page** with the 4 effects, live demo from the real app, proof section with real eval numbers, FAQ (`docs/DESIGN_SYSTEM.md` §10). Main button **"Add to Chrome"** (Web Store listing) that becomes **"Open YouTube and try it"** when the extension is installed (F-42); a smaller "Have a video file? Open it here".

**F-31 Sample lecture** — try instantly with no upload and no processing (precomputed). **Status: video not decided yet** (see §11). Until then the landing demo uses a clearly labelled demo script, and the "Try the sample" button stays hidden.

**F-32 Privacy page** in plain words. It is also the extension's privacy policy for the Chrome Web Store listing (required).

**F-33 Report a problem.** Button in the footer, app menu, the extension panel's menu and on every error screen. Opens a prefilled **GitHub Issue** (bug form) with surface (website/extension), app or extension version, page, browser, OS, device tier, WebGPU yes/no and the error code. **Never** transcript, file names, YouTube video ids or search text. The user sees exactly what will be sent first. Fallback: "Copy details" (for people without GitHub, to send by WhatsApp/email).
- AC: the issue opens with the fields filled; nothing private included.

**F-34 Visitor count.** Vercel Web Analytics — cookie-less page views only, **website only** (the extension counts nothing). A "Don't count my visits" switch in settings.

**F-35 Light + dark mode** that never breaks: system default, manual toggle, no white flash, every screen tested in both.

### H. Devices and browsers

**F-36 Device support.**
| | Laptop / desktop | Phone |
|---|---|---|
| Kinora extension on YouTube | ✅ desktop Chrome, Edge, Brave | ❌ (mobile browsers don't run extensions) |
| Process own video files | ✅ (Chrome/Edge best) | ❌ friendly message: "Process it on a laptop, then send yourself a Lecture Pack" |
| YouTube paste mode, Packs, sample, search, Play all, revision sheet | ✅ | ✅ |
| Meaning search | ✅ | ✅ after a one-time model download that the user agrees to first (keyword + sound-alike search work instantly without it) |

Browsers: Chrome and Edge = full; Firefox and Safari = website only, with the slower fallback where WebGPU isn't available; a notice explains it. Firefox extension: V3.

### I. On YouTube — the extension (V1)

**F-37 Side panel + shortcut.** On a YouTube watch page, the Kinora icon or a keyboard shortcut opens the Kinora **side panel** next to the video, with the same panel as the website (Moments · Topics · Sheet). The panel works from 320 px wide (Chrome lets users resize it).
- AC: opens from the icon and from the shortcut; enabled only on YouTube watch pages; follows the video when YouTube changes videos without a page reload.

**F-38 Caption reading.** Kinora reads the video's captions in a few seconds and shows "Ready". Prefers manual captions over auto captions, and the video's own language over translated tracks; Hindi/Devanagari captions are searchable with Roman queries (phonetic key). Fallback chain: the captions YouTube's player loads → the transcript panel → Listen mode (F-39), with a plain message at each step.
- AC: on the spike X1 set of 20+ real lectures (manual, auto, English, Hindi, Hinglish, none), the success rate and time to Ready are measured and published as measured; a video with no captions offers Listen mode instead of failing.

**F-39 Listen mode.** For videos without captions: Kinora transcribes the tab's audio **on the device while the video plays** (Phase 1 models: Swift/Apex + Silero, skip silence on). The audio keeps playing normally; nothing is recorded or stored as audio. Needs a one-time permission, asked only when the user starts Listen mode. Search works on the part heard so far.
- AC: at 1× (and 1.5×/2× where spike X4 shows the laptop keeps up) the transcript keeps pace; accuracy vs captions measured in X4; stopping, pausing or seeking never corrupts the lecture.

**F-40 Dots on YouTube's progress bar.** Found moments appear as Lumen dots on YouTube's own progress bar, with a small glass mini bar on the video ("1 of 3", ‹ ›, Play all) and dot tooltips. Survive theater mode, fullscreen and video changes.
- AC: dots match the results; N/P and the mini bar work in normal, theater and fullscreen; nothing of ours breaks YouTube's own controls.

**F-41 Extension onboarding.** First run: what Kinora does on YouTube, the one-time model download (size, progress, "this is separate from the website's download"), the shortcut, and the privacy promise. Everything else works with captions before the models finish (keyword + sound-alike search).
- AC: first-run flow completes on a fresh profile; a slow connection shows time left; reopening skips onboarding.

**F-42 Website ↔ extension.** The landing page detects the installed extension (a validated message through `externally_connectable`, limited to our domain) and switches its main button (F-30). A Pack exported in the extension opens on the website and vice versa.
- AC: button switches within a second of load when installed, and stays "Add to Chrome" otherwise; no other data passes between them.

---

## 5. Not in V1
Chat with the lecture, AI summary, notes, flashcards, quiz, heatmap (V2) · own Hinglish model, course/playlist-wide search, offline/installable app, Firefox extension (V3) · accounts, cloud sync, comments, sharing links (never — Packs are the sharing method) · a website "capture mode" that records a tab with `getDisplayMedia` (dropped 2026-12-15: the extension's Listen mode does it better) · syncing the extension's library with the website's (separate origins; Packs move lectures).

---

## 6. Extension vs website (V1 ships both)

**YouTube first.** People watch lectures on YouTube, so the extension is the main way in; the website is the full studio for the user's own files, the landing page, and a fallback for YouTube without the extension. **Same engine (`packages/core` + `packages/ml`) and the same panel (`packages/ui`) inside both, so the same search gives the same results.**

| # | Feature | Extension (YouTube) | Website (files) |
|---|---|---|---|
| 1 | All Moments + depth labels (F-15) | ✅ | ✅ |
| 2 | Play all (F-16) | ✅ | ✅ |
| 3 | Ctrl+F feel (F-17) | ✅ dots on YouTube's progress bar (F-40) | ✅ |
| 4 | Topic Index (F-19) | ✅ | ✅ |
| 5 | Picture search (F-09) | ✅ **only while the video plays at 1080p or higher** (Phase X verdict, 2026-12-21; Phase 8 measures 720p and may relax this) | ✅ |
| 6 | Slides PDF (F-24) | ❌ not on YouTube: a PDF of the video's frames is a copy of YouTube media (Phase X verdict). The panel says "Slides PDF works with video files on the website." | ✅ |
| 7 | Revision sheet (F-25) | ✅ times link back to YouTube; **no screenshots** for YouTube lectures | ✅ |
| 8 | Copy code (F-26) | ✅ **only while the video plays at 1080p or higher** (Phase X verdict: OCR reads 46–67 % of lines at 1080p, 0–23 % below) | ✅ |
| 9 | Lecture Packs (F-29) | ✅ stores the video id + index, **never the video** | ✅ |
| 10 | Search while processing (F-10) | ✅ (captions are near-instant; Listen mode is progressive) | ✅ |
| 11 | Skip silence (F-07) | ✅ in Listen mode | ✅ |
| 12 | Subject words (F-05) | ✅ | ✅ |
| 13 | Fix a word (F-23) | ✅ | ✅ |

**Extension-only:** caption reading (F-38), Listen mode (F-39), dots + mini bar on YouTube (F-40), the side panel and shortcut (F-37), onboarding (F-41).
**Website-only:** own video and audio files (F-01, resume F-12, file player F-21, synced Transcript tab F-22; the extension panel's tabs are Moments · Topics · Sheet), the landing page (F-30), sample lecture (F-31), privacy page (F-32, also the extension's policy), visitor count (F-34), phones, YouTube paste mode (F-02).

**Screen reading on YouTube (decided by Krishna at the Phase X gate, 2026-12-21):** Kinora reads the screen only while the decoded video is 1080 lines or more (quality can change mid-video under Auto). Below that the panel shows "Switch to 1080p for screen search" and nothing is indexed from those stretches; on a video YouTube doesn't offer in 1080p it says screen search is off for that video. Protected (DRM) videos that give black or blocked frames get the plain note "Screen and picture search work with video files on the website." (DRM is still untested.)

| | Extension | Website |
|---|---|---|
| Where | A side panel next to any YouTube video | `usekinora.vercel.app` |
| Videos | YouTube | Own files (+ YouTube by pasted transcript) |
| Waiting | Seconds with captions; Listen mode works as the video plays | Processes once, search while processing |
| Library | Indexed YouTube videos, keyed by video id | Everything processed or imported |
| Devices | Desktop Chrome / Edge / Brave | Laptop + phone, any modern browser |
| Install | Chrome Web Store (Load unpacked first, for testing) | Nothing |

---

## 7. Later versions (so V1 is built ready for them)

**V2 — the AI layer**
- Chat with the lecture: Gemini Nano via Chrome's built-in AI where available, WebLLM fallback; answers cite clickable timestamps (RAG over the same moments).
- An AI lecture summary (Chrome's Summarizer API where available).
- Notes on moments, flashcards and quiz generated from moments, an engagement heatmap.

**V3 — own models + scale**
- Fine-tuned Hinglish Whisper (trained on Krishna's RTX 5060, published on Hugging Face, plugged in as a registry entry). Must beat V1's WER baseline.
- Course/playlist-wide search across many lectures.
- Offline / installable app (PWA); other browsers (Firefox extension).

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
| YouTube caption reading | success rate and time to "Ready" on the X1 set of 20+ lectures, measured and shown as measured |
| Listen mode | keeps pace at 1× on Krishna's laptop and on the Fast/WASM tier; accuracy vs captions recorded (X4) |
| Extension first run | download size and time per tier, shown in onboarding |
| Crashes on a 3-hour file | 0 |

Only real measured numbers appear on the site and README. Never rounded up.

---

## 9. Constraints
- ₹0 running cost at any number of users. Only cost: the one-time US$5 Chrome Web Store developer fee (V1; Krishna pays it after testing with Load unpacked).
- No backend, no accounts, no paid APIs, no keys.
- Static hosting on Vercel (free plan) for the website; the extension ships through the Chrome Web Store.
- Must work on normal student laptops (Fast tier), not just strong GPUs.

---

## 10. Risks and how we handle them

| Risk | Plan |
|---|---|
| Whisper too slow on weak laptops | Device tiers, skip silence, search-while-processing, Packs so one person processes for a class |
| Hinglish transcription quality | Hinglish-tuned Whisper (Apex/Swift) + Subject words + Fix a word now; V3 fine-tuned model later |
| OCR misreads code | Best-effort label, change detection, larger-font guidance, Copy code never claims exact |
| CLIP doesn't understand Hinglish queries | Picture search uses the English-capable text side; Hinglish words mapped through Subject words / abbreviations; limitation stated in the UI help |
| Storage quota on big lectures | Store only thumbnails + slide frames, not video; show usage; `navigator.storage.persist()` |
| Browser differences (WebGPU) | WASM fallback, clear notices, test matrix in Phase 16 |
| Pack files from strangers | Strict validation, size limits, no code, text rendered as text (`docs/SECURITY.md` §5) |
| YouTube terms | Never download videos or audio. The extension reads the captions YouTube already loads and transcribes audio on the device while the user watches; nothing is stored as media; Packs from YouTube hold index + video id only. Website: official player + pasted transcripts. Note in `docs/SECURITY.md` §10 |
| **YouTube page changes break caption reading or the dots** | Captions are read behind one small adapter with clear errors and the fallback chain (player captions → transcript panel → Listen mode); YouTube already requires a token on caption URLs, so we never re-fetch them (`docs/research.md` E1); a fake-YouTube e2e fixture + a manual check on real YouTube before every release |
| **Chrome Web Store review** (rejection or delay) | Minimal permissions with a justification each, `tabCapture` optional, no remote code (all JS/WASM bundled), single-purpose statement, privacy policy; Load-unpacked testing first so a delay never blocks the website |
| **Models download twice** (extension and website are separate origins) | Said plainly in onboarding with the size; Fast tier first; most users only use one surface |
| Listen mode can't keep up on CPU-only laptops at 1.5–2× | Measured in X4; the panel suggests 1× (or captions) when the laptop falls behind |

---

## 11. Open items
| Item | Status | Owner |
|---|---|---|
| Which YouTube screen features ship (picture search, Slides PDF, Copy code) | **Decided 2026-12-21:** picture search and Copy code at ≥ 1080p; no Slides PDF on YouTube (DECISIONS) | Krishna |
| Chrome Web Store developer fee (US$5) | Paid after the Load-unpacked test (Phase 17) | Krishna |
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
- **Surface** — where Kinora runs: the extension (on YouTube) or the website.
- **Side panel** — Chrome's panel next to the page, where the extension shows the Kinora panel.
- **Caption adapter** — the one module that reads a YouTube video's captions, with the fallback chain.
- **Listen mode** — on-device transcription of a YouTube tab's audio while it plays (no captions needed).
