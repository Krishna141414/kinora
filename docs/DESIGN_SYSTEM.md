# DESIGN SYSTEM — Kinora

> **Skills for this file** (in this order — one tool per job)
> 1. **UI UX Pro Max** — read this whole file first and set the direction for each screen before building.
> 2. **Color Expert** — turn §3 into tokens; check every text/background pair in light, dark and over glass.
> 3. **Hallmark** — builds every screen and section (`study` before, `audit` after).
> 4. **Taste** + **Interface Skills** — minimalism details, spacing, states, micro-UX; keep it from looking generic.
> 5. **shadcn** + **shadcn MCP** — base components and bento grids.
> 6. **Emil Kowalski skills** + **Claude Design** (`authoring-motion`) with **Motion** — Liquid Glass, iOS-style springs, the highlighter sweep, every in-app animation, the logo motion.
> 7. **GSAP skills** (+ Lenis) — landing page only: scroll-scrub demo, clip-path reveal, script morph.
> 8. **Impeccable** + **SlopScan** + **Design Auditor** — review at the end; **Vercel web-design-guidelines** — final polish.
>
> **Applies to both surfaces:** the website and the Chrome extension (side panel, and the UI on top of YouTube). Extension specifics: §8.5.
>
> **Ponytail is OFF for everything in this file.** No compromise on a single line of frontend design code: glass, colour, texture, motion and polish always win over shorter code.

---

## 1. Direction in one paragraph

Kinora should feel like a **calm, precise, Apple-grade tool**: warm off-white (or deep midnight) canvas, soft violet **Iris** for actions, and one highlighter-yellow — **Lumen** — that only ever means *"found it."* Floating controls are **Liquid Glass** (iOS-like: blurred, saturated, a thin bright edge, a top shine, springy motion) over a quiet colourful **glow layer**. Anything you read — transcripts, moments, sheets — sits on **solid** surfaces. The real product is always the hero; nothing decorative competes with it.

**Principles**
1. **Yellow means found.** Lumen is used only for found moments: highlights, timeline dots, played parts, the lit logo card. Never for buttons or decoration.
2. **Glass floats, text sits.** Glass only on floating UI. Long text is always on solid surfaces.
3. **Motion has meaning.** Every animation explains something (a jump, a result arriving, a reveal). Nothing loops for decoration inside the app.
4. **Quiet by default, alive when it matters.** Calm screens; the moment of finding something gets the richest motion.
5. **Never break in dark mode, reduced motion or reduced transparency.**

---

## 2. Design styles (locked: three)

| Style | Where | Tools |
|---|---|---|
| **Minimalism** | Everything: lots of space, few colours, strong type hierarchy, no ornaments | Hallmark, Taste, Interface Skills |
| **Bento Grid** | Landing "what it can find" grid, Library cards, Slides gallery, Settings groups | Hallmark, Interface Skills, shadcn |
| **Liquid Glass** (iOS-like) | Floating UI only (§6.2) | Claude Design, Emil Kowalski, Color Expert |

No 3D anywhere. No Claymorphism, Maximalism, neon, rainbow gradients or dark-SaaS "glow" templates.

---

## 3. Colour — "Iris & Lumen"

All accents share similar softness/brightness so nothing shouts. **Every colour is a CSS variable in `packages/ui/styles/tokens.css` (shared by the website and the extension). No hex values inside components — ever.**

### 3.1 Core tokens
| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F5F3EE` Cloud | `#0E0D14` Midnight | Page background |
| `--surface` | `#FFFFFF` | `#17161F` | Cards, panels, transcript |
| `--surface-2` | `#FBFAF7` | `#1D1C27` | Subtle sections, inputs |
| `--ink` | `#16151C` | `#EEECF4` | Main text |
| `--muted` | `#6E6A78` | `#A19DB0` | Secondary text |
| `--border` | `#E5E1DA` | `#272533` | 1 px borders |
| `--iris` | `#5A4FE0` | `#8B83FF` | Primary actions, links, focus ring |
| `--iris-hover` | `#4C41D6` | `#9D96FF` | Hover |
| `--iris-pressed` | `#3F35C4` | `#7A71F2` | Pressed |
| `--on-iris` | `#FFFFFF` | `#0E0D14` | Text on Iris |
| `--iris-deep` | `#3A31B0` | `#B9B3FF` | Logo outline (light), emphasis text |
| `--lumen` | `#EEF26B` | `#E4EC5C` | **Found moments only** |
| `--on-lumen` | `#16151C` | `#0E0D14` | Text on Lumen |
| `--danger` | `#B42318` | `#F97066` | Errors, destructive |
| `--success` | `#15684E` | `#7FDDBD` | Done states |
| `--warning` | `#8A4316` | `#F6B78F` | Warnings |

### 3.2 Glow layer (only behind glass, heavily blurred, low opacity)
| | Light | Dark |
|---|---|---|
| `--glow-1` | `#C9C3FF` | `#3C33A8` |
| `--glow-2` | `#FFD2B8` | `#7A3B22` |
| `--glow-3` | `#F3F7B0` | `#4A4F1C` |
| `--glow-4` | `#BFEBDD` | `#145444` |
Blobs: 3–4 soft radial shapes, `filter: blur(80–120px)`, opacity 0.35–0.55 (light) / 0.25–0.4 (dark), slow drift (60 s+, landing only; static inside the app).

### 3.3 Result tags (always icon + label, never colour alone)
| Tag | Icon (lucide) | Light bg / text | Dark bg / text |
|---|---|---|---|
| said | `Mic` | `#ECEAFD` / `#3A31B0` | `#25214A` / `#B9B3FF` |
| code | `Code2` | `#DDF3EA` / `#15684E` | `#10312A` / `#7FDDBD` |
| slide | `Presentation` | `#FDE8D9` / `#8A4316` | `#3A2416` / `#F6B78F` |
| picture | `Image` | `#EFEDE8` / `#4A4656` | `#24232E` / `#CFCBDA` |

### 3.4 Depth labels — neutral on purpose (no new colours, never rainbow)
| Label | Icon | Look |
|---|---|---|
| EXPLAINED | `BookOpen` | 11 px uppercase, `--ink`, + duration bar |
| EXAMPLE | `FlaskConical` | same |
| SHOWN | `MonitorPlay` | same |
| MENTIONED | `Dot` | same, `--muted` |
**Duration bar:** 48 × 4 px track (`--border`), fill `--iris` at 70%, length ∝ moment duration relative to the longest moment in the list.

### 3.5 Contrast (checked)
Light: ink/cloud 16.4 · muted/cloud 4.74 · muted/white 5.26 · white/iris 5.79 · iris/cloud 5.22 · ink/lumen 15.2 · tags 5.8–7.9.
Dark: ink/midnight 16.5 · muted/surface 6.8 · midnight/iris 6.25 · iris/surface 5.8 · midnight/lumen 15.1 · tags 7.9–9.8.
**Rule:** body text ≥ 4.5:1, large text/icons ≥ 3:1 — including the **worst case behind glass** (Color Expert checks glass over glow and over video).

### 3.6 shadcn mapping
`--background→--bg`, `--foreground→--ink`, `--card→--surface`, `--popover→--surface`, `--primary→--iris`, `--primary-foreground→--on-iris`, `--secondary→--surface-2`, `--muted-foreground→--muted`, `--accent→--surface-2`, `--destructive→--danger`, `--border/--input→--border`, `--ring→--iris`.

---

## 4. Typography
| Role | Font | Notes |
|---|---|---|
| UI + headings | **Geist Sans** (website: `next/font`; extension: bundled font files) | |
| Timestamps, code, OCR text | **Geist Mono** | `font-variant-numeric: tabular-nums` on all times |
| Hindi / Devanagari | **Noto Sans Devanagari** (same loading as above) | in the font stack after Geist so mixed lines render right |
| Wordmark | Geist SemiBold (600) | §9 |

| Style | Size / line-height / tracking / weight |
|---|---|
| Display (landing hero) | 64 / 1.02 / −0.04em / 650 (desktop) · 40 on phone |
| H1 | 40 / 1.1 / −0.03em / 650 |
| H2 | 28 / 1.2 / −0.02em / 600 |
| H3 | 20 / 1.3 / −0.01em / 600 |
| Body | 16 / 1.6 / 0 / 400 (transcript 15 / 1.65) |
| Small | 13 / 1.5 / 0 / 450 |
| Micro label | 11 / 1.3 / +0.08em / 600, uppercase |
Max line length for reading: ~70 characters.

---

## 5. Space, shape, depth
- **Grid:** 4 px. Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 56, 80, 120.
- **Radius:** controls 10 · inputs 12 · cards 18 · panels 22 · bento/hero frames 28 · glass pills 999.
- **Borders:** 1 px `--border`. **Shadows** (soft, warm): `--shadow-sm: 0 1px 2px rgb(22 21 28 / .06)`, `--shadow-md: 0 6px 20px rgb(22 21 28 / .08)`, `--shadow-lg: 0 16px 48px rgb(22 21 28 / .12)`; dark mode uses darker, wider shadows at lower opacity + the glass edge highlight.
- **Breakpoints:** phone < 768 · tablet 768–1023 · laptop 1024–1439 · desktop ≥ 1440. Max content width 1200 (landing), app is full-width.

---

## 6. Liquid Glass

### 6.1 Recipe (`packages/ui/styles/glass.css`)
```css
.glass {
  background: color-mix(in oklab, var(--surface) 58%, transparent);
  backdrop-filter: blur(22px) saturate(180%);
  -webkit-backdrop-filter: blur(22px) saturate(180%);
  border: 1px solid var(--glass-edge);            /* light: rgb(255 255 255 / .55)  dark: rgb(255 255 255 / .10) */
  box-shadow:
    inset 0 1px 0 var(--glass-shine),               /* light: rgb(255 255 255 / .70)  dark: rgb(255 255 255 / .14) */
    inset 0 -1px 0 rgb(0 0 0 / .04),
    var(--shadow-md);
}
.glass--over-video {                                  /* player controls */
  background: rgb(14 13 20 / .52); color: #EEECF4;    /* same in both themes, via tokens */
}
/* Solid fallbacks: no blur support · reduced transparency (system or in-app) · more contrast (system) */
@supports not (backdrop-filter: blur(1px)) { .glass { background: var(--surface); } }
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .glass { background: var(--surface); backdrop-filter: none; -webkit-backdrop-filter: none; }
  .glass.glass--over-video { background: rgb(14 13 20); }   /* stays dark so its light text keeps contrast */
}
:root[data-reduce-transparency="on"] .glass { background: var(--surface); backdrop-filter: none; -webkit-backdrop-filter: none; }
:root[data-reduce-transparency="on"] .glass.glass--over-video { background: rgb(14 13 20); }
@media (prefers-contrast: more) {
  .glass { border-color: var(--muted); box-shadow: var(--shadow-md); }   /* visible edge (≥ 3:1), shine removed */
}
@media (forced-colors: active) {                       /* Windows High Contrast: let the system colours win */
  .glass, .glass.glass--over-video {
    background: Canvas; color: CanvasText;
    backdrop-filter: none; -webkit-backdrop-filter: none;
    border: 1px solid CanvasText; box-shadow: none;
  }
}
```
(Hex values above live only in the token/glass files — never in components.)

**Fallback notes**
- Every fallback is **fully opaque** (`--surface`), never "a bit less transparent".
- `-webkit-backdrop-filter` gets literal values and is reset to `none` in every fallback. Safari still needs the prefix and doesn't resolve custom properties inside it, so never tokenise that line.
- Safari (macOS and iOS) ignores `prefers-reduced-transparency`, so on Safari the in-app **Reduce transparency** setting is the only path. The default glass must therefore pass §3.5 contrast on its own, without relying on the fallback.
- `prefers-contrast: more` and `forced-colors: active` are covered by the screenshot tests (`docs/TESTING.md` §6.1), next to reduced transparency.

### 6.2 Where glass is used (and only here)
Pill navigation bar · `Ctrl+K` finder bar · player controls pill (over-video variant) · Play all pill · moment hover preview · popovers, menus, tooltips · toasts · theme toggle · iOS-style segmented controls (language, sort, subject) · Report and Settings sheets' headers · landing hero frame and bento cards over the glow · **on YouTube (extension):** the mini bar on the video, dot tooltips and toasts (over-video variant, §8.5).

### 6.3 Never glass
Transcript, All Moments list, Topic Index list, revision sheet, privacy page text, forms with long content, anything printed.

### 6.4 Glass rules
- Glass sits over the glow layer, a photo/video frame, or the product — never over long text.
- Max **4 glass layers visible at once** (performance); no glass inside scrolling lists.
- Glass shape = pills (999) or 22–28 px radius panels; edges always visible.
- Text on glass: weight ≥ 500, contrast checked against the worst background behind it.

---

## 7. Motion

### 7.1 Tokens (`packages/ui/styles/motion.ts`)
| Token | Value | Use |
|---|---|---|
| `ease.out` | `cubic-bezier(0.22, 1, 0.36, 1)` | entrances |
| `ease.inOut` | `cubic-bezier(0.65, 0, 0.35, 1)` | moves |
| `ease.ios` | `cubic-bezier(0.32, 0.72, 0, 1)` | sheets, glass panels |
| `dur.fast / base / slow / story` | 120 / 220 / 380 / 700 ms | |
| `spring.snappy` | stiffness 520, damping 34 | toggles, chips, counters |
| `spring.glass` | stiffness 380, damping 30, mass 0.9 | glass pills, finder, sheets |
| `spring.soft` | stiffness 220, damping 26 | cards, lists |
| `spring.bounce` | stiffness 420, damping 18 | logo snap, the "found" moment |
| `stagger.list` | 35 ms per item (max 10 animated, rest instant) | moments cascade |

### 7.2 Reduced motion
`prefers-reduced-motion: reduce` or Settings → Reduce motion: no movement, no scale, no parallax; keep short opacity fades (≤ 120 ms); scroll effects become static sections; the logo stays still.

### 7.3 Signature interactions (must feel great)
1. **The jump:** select a moment → player seeks (`jumpAt`) → transcript scrolls (`spring.soft`) → matching line gets a Lumen **highlighter sweep** (§10.1) that fades to a soft tint over 1.5 s.
2. **Moments arrive:** cards slide up 8 px + fade, `stagger.list`; matched words get the highlighter sweep.
3. **Finder opens:** glass bar scales 0.96 → 1 with `spring.glass`, blur fades in.
4. **Segmented controls:** selected pill glides (Motion `layoutId`).
5. **"3 of 7" counter:** digits roll (NumberFlow).
6. **Toasts:** glass, slide from bottom with `spring.glass`.

---

## 8. Screens and the 13 features

### 8.1 Workspace (desktop ≥ 1024) — the core screen
```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│  [K kinora]   Lecture title ▾                     [Export ▾] [Share Pack] [⚙] [☾]     │ ← solid top bar
│                   ┌───────── glass finder bar (Ctrl+K) ─────────┐                     │
│                   │ 🔍 group by            ACL → anterior… │ 3 of 7 ‹ › │            │
│                   └──────────────────────────────────────────────┘                    │
│ ┌──────────────── Player 16:9 ───────────────┐  ┌──── Panel (solid) ──────────────────┐ │
│ │                                            │  │ [Moments] Transcript  Topics  Slides │ │
│ │                                            │  │ Sort: (Best ●|Time)  7 moments 14 min│ │
│ │                                            │  │ ┌──────────────────────────────────┐ │ │
│ │  ╭── glass controls pill (over video) ──╮  │  │ │12:40–18:05  EXPLAINED ▬▬▬▬  said  │ │ │
│ │  ╰──────────────────────────────────────╯  │  │ │"group by se rows ko groups…" slide│ │ │
│ └────────────────────────────────────────────┘  │ └──────────────────────────────────┘ │ │
│  timeline: ━━●━━━━━●━━━━━━●━━━░░░░ (dots = moments,│ …                                  │ │
│            faint gaps = silence, ░ = still processing)│ [▶ Play all]                      │ │
└──────────────────────────────────────────────────────────────────────────────────────┘
```
- Panel tabs: **Moments** (search results; opens automatically on search) · **Transcript** · **Topics** · **Slides**. YouTube lectures hide Slides and show a note. The panel itself is the shared `packages/ui` panel; in the extension it has **Moments · Topics · Sheet** (§8.5).
- Panel width: **400 px** at 1024–1279 · **440 px** at 1280–1439 · **480 px** from 1440. Tablet: player on top, panel below.

### 8.2 The 13 features — look + motion
| # | Feature | Look | Motion |
|---|---|---|---|
| 1 | **All Moments** | Solid list of moment cards (website panel and extension side panel): time range (mono), depth label + duration bar, tag chips, 2-line preview with matched words highlighted, slide/code thumbnail on the right when present | Cards cascade in (`stagger.list`); highlighter sweep on matches; hover lifts 2 px + glass preview of the frame |
| 2 | **Play all** | Glass pill over the player: "2 of 7 · GROUP BY" with ‹ › ■ and a segmented progress bar (one segment per moment) | Played parts glow Lumen on the timeline; 180 ms crossfade between moments; pill morphs from the Play all button (`layoutId`) |
| 3 | **Ctrl+F feel** | Glass finder bar with "3 of 7" and ‹ › | Lumen dots pop onto the timeline (`spring.snappy`, staggered); N/P pulses the target dot; counter rolls |
| 4 | **Topic Index** | Textbook-index typography: label + page-like time list, A–Z rail on the right, each topic with a mini sparkline of where it occurs | Panel opens with clip-path reveal (§10.3, Motion version); tapping a topic morphs into its All Moments list |
| 5 | **Picture search** | Results with a frame thumbnail and `picture` tag; a thumbnail strip in bento style when several | Hover lifts the frame into a glass lightbox |
| 6 | **Slides PDF** | Bento gallery of slides with checkboxes, "Download PDF (24 slides)" button | Slides "deal in" one by one as found (`stagger`); progress ring on the download button |
| 7 | **Revision sheet** | Clean paper-like page (solid `--surface`, print-perfect): topic title, moments with time/depth/excerpt/thumbnail | Highlighter sweep on key lines when opened; print stylesheet strips all motion |
| 8 | **Copy code** | Code block with Shiki theme built from our tokens (light + dark), "Best-effort copy — check before running" | Copy icon morphs into a tick; toast |
| 9 | **Lecture Packs** | Glass drop zone over the glow; export sheet shows size and options | On import, timeline fills with dots instantly; a soft success toast |
| 10 | **Search while processing** | Timeline: processed part solid, unprocessed part with a subtle moving shimmer; label "Searching 1h 12m of 3h so far" | A soft Iris-tinted fill grows as parts finish (Lumen stays for found moments only) |
| 11 | **Skip silence** | Silent stretches as faint gaps on the timeline; "Skipped 18 min of silence" stat | Stat fades in at the end of processing |
| 12 | **Subject words** | iOS-style glass segmented control (General / SQL / DSA / Web / ML / Medical) + chips for custom terms | Chips spring in; selected pill glides |
| 13 | **Fix a word** | Inline edit with a soft Iris-tint underline; "Fix all 12" button | Word settles with `spring.snappy`; glass toast "Search updated" with Undo |

### 8.3 Other screens
- **Landing** — §10 effects; sections: Hero (headline, sub, 2 CTAs, live product frame in glass over the glow) → Scroll-scrub demo → "What it can find" bento (speech · code on screen · slides · pictures · Hinglish with script morph · YouTube · your recordings · All Moments) → Privacy ("Your video never leaves your laptop") → Proof (real eval numbers; hidden until Phase 15) → FAQ → Final CTA → Footer (Privacy · GitHub · Report a problem · made by Krishna).
- **Library (`/app`)** — bento grid of lecture cards (thumbnail, title, duration, status chip: Processing 42% / Paused · Resume / Ready / Error), storage used, "Add a video" card first. Empty state: big drop zone + "Paste a YouTube link" + "Open a Lecture Pack" + "Try the sample" (when ready).
- **Before processing sheet** — title, language (segmented: Auto / English / Hindi-Hinglish), **Subject words**, toggles "Read text on screen" and "Understand pictures", "Notify me when done", "Keep laptop awake", tier line ("Your laptop: Strong — Accurate mode · change").
- **Model download** — what/why/size, progress, retry; calm illustration of the logo flipping (logo loading motion).
- **Processing view** — stage list (Extracting audio → Skipping silence → Transcribing → Reading the screen → Understanding pictures → Building search) with done/active/waiting states; live transcript; the search bar is already usable (feature 10).
- **YouTube paste mode** (website fallback; on YouTube itself the extension is used) — link field → player preview → transcript paste panel with a 3-step visual guide → "Make it searchable".
- **Settings sheet** — Appearance (theme, reduce motion, reduce transparency), Performance (tier), Defaults (language, subject), Privacy ("Don't count my visits", Remove downloaded models, Clear all data), About (version, licence, GitHub).
- **Report a problem dialog** — what will be sent (readable list), "Open on GitHub" / "Copy details".
- **Privacy page** — plain words, generous type, no glass.
- **Phone layouts** — single column: finder bar on top (glass), player, then a bottom sheet with Moments / Transcript / Topics; processing own files shows the Pack message; Play all pill docked above the bottom sheet.
- **404** — short, friendly, links back.

### 8.4 States (every screen has all of them)
Loading (skeletons in the shape of real content, no spinners where avoidable) · Empty (helpful, with the next action) · Error (plain words + fix + Report) · Partial (search while processing) · Offline (Packs and saved lectures still work).


### 8.5 The extension (same look, two new places)
The extension uses everything in this file: Iris & Lumen (Lumen only for found moments, D1), Geist + Noto Sans Devanagari, the logo and its flip-card loader, dark mode, the high-contrast / forced-colours solid glass (D5), accessibility, copy voice, and the **whole §8.2 "13 features — look + motion" table** (highlighter sweep on matched words, moment cards cascading in, dots popping onto the timeline, Play all transitions, label chips). In-app motion stays on **Motion**; GSAP and Lenis stay on the landing page only.

**Side panel** (Chrome's panel next to YouTube, user-resizable ~320–500 px)
- The shared panel: search box, Moments · Topics · Sheet, N/P, "1 of 3", Play all, Fix a word, settings, onboarding and the model-download screen (logo loading motion, size, time left, "separate from the website's download").
- Layout works from **320 px** up (one column; time + label + tags wrap to two lines under 360 px); the website keeps its D2 widths (400/440/480 px).
- Nothing sits behind the side panel, so it uses **solid / tinted surface tokens**; glass tokens only where something real is behind them (the finder over a scrolled list, popovers, toasts). Never glass on the moments list (§6.3).
- Theme: follows the Kinora setting (system by default), set before first paint like the website (§13).

**On YouTube's page** (content script, inside a **Shadow DOM** so YouTube's CSS and ours never clash; fonts and tokens loaded inside the shadow root)
- **Dots on YouTube's own progress bar:** Lumen dots at each moment's start (`spring.snappy` pop, staggered), the active dot pulses on N/P; sized to stay clickable on YouTube's thin bar and its hover-expanded state.
- **Mini bar** on the video: a glass over-video pill (`.glass--over-video`) with "1 of 3", ‹ ›, Play all; hides with YouTube's controls when the mouse rests; never covers captions or YouTube's own buttons.
- **Dot tooltips** (time, depth label, two-word preview) and **toasts** ("Ready · 2h 04m searchable", "Listening…"): glass, over-video variant.
- Works in default, theater and fullscreen; respects reduced motion and reduced transparency (and YouTube's dark theme makes no difference: over-video glass is dark in both).
- Max one Kinora glass element visible on the video at once (plus a tooltip), on top of YouTube's own UI.

---

## 9. Logo — "a K made of flip-cards, one of them lit"

**Idea:** the vertical bar is the **axle** (the video's timeline). Cards spin off it and form a **K**. The lower leg is the reel **in motion** (fading trail). The upper leg is the card that **lit up** — the moment you found. The dot on the **i** in the wordmark is the same Lumen yellow.
Design reference (Krishna's canvas): `https://claude.ai/artifact/36Er8zU4YoVJK4dmQhocS9` (artboards "Kinora logo v2" and "Kinora logo motion").

### 9.1 Geometry (SVG, `viewBox="0 0 200 200"`)
| Part | Shape | Light | Dark | On Iris (app icon) |
|---|---|---|---|---|
| Axle | `rect x=44 y=30 w=28 h=140 rx=14` | `--iris` | `--iris` (dark) | white |
| Trail card 2 | `rect x=86 y=88 w=70 h=24 rx=12`, `rotate(71 86 100)` | iris @ 20% | iris @ 20% | white @ 26% |
| Trail card 1 | same, `rotate(58 86 100)` | iris @ 45% | iris @ 45% | white @ 52% |
| Lower leg | `rect x=86 y=88 w=84 h=24 rx=12`, `rotate(45 86 100)` | `--iris` | `--iris` | white |
| Lit card outline (light only) | `rect x=83 y=85 w=90 h=30 rx=15`, `rotate(-45 86 100)` | `--iris-deep` | — | — |
| Lit card glow (dark + icon) | `rect x=84 y=84 w=92 h=32 rx=16`, blur 7, opacity .5–.55 | — | `--lumen` | `--lumen` |
| Lit card (upper leg) | `rect x=86 y=88 w=84 h=24 rx=12`, `rotate(-45 86 100)` | `--lumen` | `--lumen` | `--lumen` |

**Small variant (≤ 32 px):** no trail, thicker parts — axle `x=40 y=26 w=34 h=148 rx=17`; legs `x=84 y=85 w=88 h=30 rx=15` rotated ±45 around `(84,100)`; lit leg Lumen.

### 9.2 Wordmark
`kinora` lowercase, Geist SemiBold (600), tracking −0.055em, ink colour. The **i** uses a dotless ı with a round Lumen dot (diameter 0.17em, top ≈ 0.03em — fine-tune optically); light mode adds a thin `--iris-deep` ring (0.022em) so yellow reads on white; dark mode uses a soft Lumen glow instead. Lockup: mark height ≈ 1.45× wordmark cap height, gap 0.14em.

### 9.3 App / extension icon
Rounded square (radius 23%) with an Iris vertical gradient (lighter top-left → Iris → slightly deeper bottom-right), inner top shine 1 px; white mark with Lumen lit card. Midnight variant for dark contexts. Sizes: 16, 32, 48, 64, 128, 180 (Apple touch), 192, 512, favicon.ico, OG image 1200×630. **Extension:** toolbar/store icons 16, 32, 48, 128 (small variant at 16 and 32), Web Store promo tiles, all from `npm run brand:export`.

### 9.4 Motion
- **Loading (in app):** lower leg + trail swing down to ~82°/92°/102° and back like flip-book pages (`ease.inOut`, ~1.2 s per cycle, trail delayed 70/140 ms). The lit card is hidden under the lower leg while loading.
- **Found:** the lit card springs from 45° to −45° (`spring.bounce`: overshoot to about −56°, back to −41°, settle at −45°), then one soft glow pulse; the i-dot pulses once.
- **Idle:** completely still. **Reduced motion:** never animates.
- The axle never moves.

### 9.5 Swap rule (the logo may change later)
- The logo is drawn **only** in `packages/ui/src/brand/KinoraMark.tsx` (props: `variant: 'light'|'dark'|'onIris'|'small'`, `state: 'idle'|'loading'|'found'`, `size`) and `KinoraLogo.tsx` (mark + wordmark), plus static exports in `apps/web/public/brand/` and the extension icons.
- Nothing else may draw or import logo SVG paths. Changing the logo = editing those files + regenerating `public/brand/*` (script `npm run brand:export`).

---

## 10. Effects (four, all locked)

### 10.1 Highlighter sweep (app + landing) — Motion / CSS
A Lumen highlight draws left → right behind matched words, like a real highlighter.
- CSS: `background-image: linear-gradient(var(--lumen), var(--lumen)); background-size: 0% 72%; background-position: 0 85%; background-repeat: no-repeat;` → animate to `100% 72%` over 420 ms `ease.out`; slight 2° skew and rounded ends via `box-decoration-break: clone`.
- Used on: matched words in moments, the transcript line on jump (then fades to a 20% tint), revision sheet key lines, landing headline words "that part".
- Reduced motion: appears instantly.

### 10.2 Scroll-scrub demo (landing) — GSAP ScrollTrigger + Lenis
A pinned section where scrolling drives the **real app components** fed with sample data (not a video/GIF): query types itself → moments cascade → the player jumps → the transcript line sweeps yellow → Play all pill appears. `scrub: true`, 4 beats, captions change per beat. Built with real components so it's always current. Mobile: shorter pin, simplified beats. Reduced motion: four static frames with captions.

### 10.3 Clip-path reveal — GSAP (landing) / Motion (app)
Sections and panels reveal through an expanding `clip-path: inset(…round 28px)` (landing sections, bento cards, privacy laptop visual) and the Topic Index panel open in the app. 600–700 ms `ease.ios`. Reduced motion: opacity fade.

### 10.4 Script morph — GSAP (landing bento Hinglish card + hero sub-demo)
`पैसे कैसे बचाएं` morphs word by word into `paise kaise bachaye` (and back): each word blurs (0 → 6 px) and fades while its Roman twin fades in from 6 px blur; widths interpolate so the line doesn't jump; 80 ms stagger; loops only while in view, pauses after 3 cycles. Uses Noto Sans Devanagari + Geist. Reduced motion: both lines shown statically, one above the other.

Plus the **logo motion** (§9.4) as a micro-effect for loading/found states.

**Performance:** animate only `transform`, `opacity`, `clip-path`, `filter: blur` on small elements; GSAP and Lenis load only on the landing route; target 60 fps on Krishna's laptop and smooth on a normal college laptop.

---

## 11. Icons, imagery, illustration
- Icons: **lucide-react**, stroke 1.75, sizes 16/20/24. No emoji in the UI.
- Imagery: the real product (screens, frames from the sample lecture). No stock photos, no AI-generated people, no fake dashboards.
- Illustrations: only simple product-native diagrams (the laptop outline in the privacy section, the stage list).

---

## 12. Accessibility
- Contrast as §3.5, including over glass and video.
- Focus ring: 2 px `--iris` + 2 px offset, visible in both themes, never removed.
- Keyboard: `Ctrl/Cmd+K` finder · `Enter` jump · `N`/`P` (and `Enter`/`Shift+Enter`) next/previous · `Esc` close · `Space` play/pause · `←/→` 5 s · `J/L` 10 s · `?` shortcuts help. Everything reachable by Tab in a logical order.
- Real `<button>`, `<a>`, `<input>` + `<label>`; `aria-label` on icon buttons; live region announces "7 moments found".
- Touch targets ≥ 44 px on phones. Never colour alone (tags and depth labels always have icon + text).
- Captions/transcript always available. Respect reduced motion and reduced transparency (system + in-app setting).

---

## 13. Dark mode — must never break
- One system: tokens only; `next-themes` (`attribute="class"`, `defaultTheme="system"`, `enableSystem`), `suppressHydrationWarning` on `<html>` → **no white flash**.
- **Pre-paint settings:** `next-themes` keeps the theme in `localStorage`. Reduce motion and reduce transparency are also copied to `localStorage`, so a tiny inline script can set `data-reduce-motion` / `data-reduce-transparency` on `<html>` before first paint. Dexie `settings` stays the main record (DATABASE §2.1). Exact keys are fixed in Phase 5.
- Every screen screenshotted in light **and** dark (+ reduced transparency) in CI; any diff fails until approved.
- Images/thumbnails get a subtle 1 px inner border in dark mode so they don't float.
- Shiki theme generated from tokens for both modes.

---

## 14. Copy voice
Short, plain, warm, confident. Sentence case. No "successfully", no "Oops!", no exclamation marks in system messages, no jargon (say "laptop check", not "capability detection").
Examples: *"Find that part of any video."* · *"7 moments · 14 min"* · *"Searching 1h 12m of 3h so far"* · *"Your video never leaves your laptop."* · *"Best-effort copy — check before running."* · *"This needs a laptop. Process it there, then send yourself a Lecture Pack."*
Run **Humanizer** on all landing, privacy and README copy.

---

## 15. Don'ts (anti-slop)
No rainbow/neon gradients · no glow-everything dark SaaS look · no glass on reading surfaces · no Lumen on buttons · no more than 4 glass layers at once · no emoji UI · no lorem ipsum or fake numbers · no stock photos · no spinner where a skeleton fits · no layout shift when results arrive · no motion that loops inside the app · no hex in components · no default navy + white.

---

## 16. Per-screen review checklist (before a UI phase is "done")
- [ ] UI UX Pro Max direction followed; Hallmark audit clean
- [ ] Desktop 1440 · laptop 1280 · phone 390 screenshots, light + dark + reduced transparency; extension panel at 320 and 480 px; YouTube overlay in default, theater and fullscreen
- [ ] Tokens only (grep finds no hex in `components/`)
- [ ] Contrast checked by Color Expert (incl. glass over glow/video)
- [ ] Loading / empty / error / partial states present
- [ ] Keyboard path works; focus visible; reduced motion respected
- [ ] Motion uses tokens; 60 fps in the Performance panel
- [ ] Copy short and human (Humanizer for longer text)
- [ ] Impeccable + SlopScan + Design Auditor pass (end of UI phases)
