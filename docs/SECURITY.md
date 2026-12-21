# SECURITY — Kinora

> **Skills for this file**
> - **Cloudflare security-audit** — CSP, headers, privacy and permissions review (Phase 13 and before every release).
> - **AI-Generated Code Security Auditor** agent — reviews risky code: Pack import, transcript parsing, file handling, Report builder, anything rendering user/third-party text.
> - **GStack `/review`** — every PR, with this file as the checklist.
> - **Context7** — current Next.js static-export + CSP guidance, Vercel headers, Transformers.js/ORT/Tesseract self-hosting options, Chrome MV3 rules (manifest CSP, permissions, offscreen, tabCapture) and WXT.
>
> Kinora's promise is **"your video never leaves your laptop"** — on the website and in the Chrome extension. Security here mostly means keeping that promise provably true and treating every outside input as hostile.

---

## 1. What we protect, and from what

| Asset | Threat | Defence |
|---|---|---|
| The user's videos and what's in them (lectures, private recordings) | Leaking over the network (bugs, analytics, error reports, third-party scripts) | No backend; CSP `connect-src` allowlist; no content in analytics or reports (§6–7) |
| The user's browser | Malicious **Lecture Packs**, pasted transcripts, **YouTube captions and page data**, file names, OCR text containing script/HTML | zod validation, allowlisted zip entries, size limits, render as text only (§5) |
| The app's integrity | Compromised npm packages, swapped model files, injected scripts | Pinned deps + lockfile + audit; pinned model revisions; self-hosted runtimes; strict CSP (§3–4, §8) |
| Krishna's accounts | GitHub/Vercel/**Chrome Web Store** takeover (a hijacked extension update reaches every user) | 2FA everywhere, branch protection, least-privilege CI, store uploads only by Krishna from tagged builds (§9, §10) |

**Trust boundaries:** files the user opens · Packs from other people · pasted transcripts · YouTube links · **the YouTube page** (captions, DOM, anything the content script reads) · messages between extension contexts and from the website · model downloads from Hugging Face · npm dependencies · GitHub/Vercel/Chrome Web Store.

---

## 2. Privacy guarantees (and how each is enforced)
| Guarantee | Enforced by |
|---|---|
| Video/audio never uploaded | No backend exists; CSP blocks unknown hosts; e2e test asserts no request bodies leave during processing (website and extension) |
| Listen mode audio stays on the device and is never stored | Tab audio goes from the stream into the ASR in the offscreen document; only text is saved; the stream stops when the user stops or leaves the video |
| Transcripts, search text, file names never sent anywhere | Same + Report builder sanitiser + analytics = page views only |
| No accounts, no tracking cookies | Vercel Web Analytics is cookie-less, website only; the extension has no analytics at all |
| User can delete everything | Delete lecture, Clear all data, Remove downloaded models (DATABASE §8) |
| Honest about what is stored | `/privacy` page (§11) |

---

## 3. Headers and Content-Security-Policy (`apps/web/vercel.json`)

### 3.1 Starting CSP (tighten after the spikes; every host must be **(verify)**-ed)
```
default-src 'self';
script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com https://s.ytimg.com <hashes-of-next-inline-scripts>;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https://i.ytimg.com;
media-src 'self' blob:;
font-src 'self';
connect-src 'self' https://huggingface.co https://*.hf.co;
frame-src https://www.youtube-nocookie.com https://www.youtube.com;
worker-src 'self' blob:;
object-src 'none';
base-uri 'self';
form-action 'self';
frame-ancestors 'none';
upgrade-insecure-requests;
```
Notes:
- `'wasm-unsafe-eval'` is required for WASM (ONNX Runtime, Tesseract). **No** `'unsafe-eval'`.
- Next.js static export emits inline scripts. Generate **SHA-256 hashes** of them at build (post-build script writes them into the CSP in `vercel.json`) **(verify approach with Context7)**. Only if that proves impossible, fall back to `'unsafe-inline'` for `script-src` — log it in `docs/DECISIONS.md` and keep everything else strict.
- `style-src 'unsafe-inline'` is accepted (Motion/inline styles); styles can't exfiltrate data with this CSP.
- Hugging Face file hosts change (LFS/CDN/Xet storage). **Phase 1 result:** every model download in every spike went to `huggingface.co` (API + redirects) and `us.aws.cdn.hf.co` (files). The CDN host is region-dependent, so `https://*.hf.co` stays (it also covers Xet bridge hosts); `*.huggingface.co` was never seen and is dropped. Re-check on the Vercel preview with the CSP in Report-Only before enforcing (Phase 3).
- **`cdn.jsdelivr.net` is not allowed.** Transformers.js 4.3.2 loads ONNX Runtime's WASM files from it by default, and Tesseract.js 7 loads its worker, core and language data from it. Phase 3 self-hosts all of them (`env.backends.onnx.wasm.wasmPaths`, Tesseract `workerPath`/`corePath`/`langPath`) under `'self'`.
- Vercel Web Analytics loads from the same origin (`/_vercel/insights/…`) → covered by `'self'` **(verify)**.

### 3.2 Other headers
```
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=()
Cross-Origin-Opener-Policy: same-origin-allow-popups
Cross-Origin-Resource-Policy: same-origin
Strict-Transport-Security: max-age=63072000; includeSubDomains
```
(Don't restrict `autoplay`, `fullscreen`, `picture-in-picture`, `encrypted-media` — the YouTube player needs them via the iframe `allow` attribute.)

### 3.3 COOP/COEP decision
(Website. The extension sets its own isolation through manifest keys, §10.)
Cross-origin isolation (needed for multi-threaded WASM / `SharedArrayBuffer`) is **off by default**: COEP can break the YouTube embed, and WebGPU doesn't need it. Only if Spike A shows a big WASM-tier gain, enable `COEP: credentialless` on processing routes only, then re-test YouTube paste mode. Log the decision.
**Phase 1 result (2026-12-15):** 5.1× faster CPU transcription when isolated (Swift WASM RTF 0.489 → 0.095), so the gain is big. **Approved by Krishna (2026-12-15):** `COOP: same-origin` + `COEP` on `/app/**` only, added in Phase 13 (was Phase 14 before the 2026-12-15 replan); off for YouTube paste mode and the landing page. The header is `COEP: credentialless`; `COEP: require-corp` is only the fallback if `credentialless` causes a problem. Phase 13 tests that Hugging Face model downloads, the self-hosted runtime files and Vercel Analytics still load with the headers on (DECISIONS, `docs/plans/v1-plan.md` Phase 13).

---

## 4. Third-party runtime code and models
- **Self-host** runtime files so `script-src`/`connect-src` stay tight: ONNX Runtime wasm (`/public/ort/`), Tesseract worker/core/traineddata (`/public/tesseract/`), VAD model/worklet if used (`/public/vad/`). Copied at build from `node_modules` by a script, versions pinned.
- **Model weights** come only from Hugging Face, each pinned to a **commit `revision`** in the registry (ARCHITECTURE §6.1). A changed upstream repo can't silently change Kinora.
- Check every model's **licence** (registry `licence` field) before shipping; record in `docs/DECISIONS.md`.
- No `<script>` tags to CDNs. The only external script is the official YouTube IFrame API, loaded only in website YouTube paste mode.
- **Extension:** every JS and WASM file is inside the package (Chrome Web Store "remotely hosted code" rule, research E6): ONNX Runtime WASM and Tesseract worker/core are bundled, never fetched from jsDelivr. Model weights and Tesseract language data are data, downloaded from pinned Hugging Face revisions (and bundled or self-hosted for Tesseract data), explained in the store listing.

---

## 5. Untrusted inputs

### 5.1 Lecture Packs (`.kinora`) — highest risk
Follow `docs/DATABASE.md` §6 exactly. Summary of the security-critical parts:
- Size limits (≤ 300 MB file, ≤ 400 MB uncompressed, ≤ 5,000 entries, compression-ratio guard → no zip bombs).
- **Allowlisted entry names only**; reject `..`, absolute paths, backslashes, unknown files (no zip-slip).
- **zod** on every JSON; binaries length-checked against `counts × dims`; SHA-256 checksums verified.
- **New IDs** on import; never trust incoming IDs.
- **Never deserialize an index** from a Pack — rebuild it from data.
- Images are decoded with `createImageBitmap` inside a worker; failures skip the image, never the whole import silently (tell the user).
- Text from Packs is rendered as text only.
- Fixtures for every attack (zip-slip, bomb, bad JSON, wrong dims, checksum mismatch, huge strings) live in tests (`docs/TESTING.md` §5).

### 5.2 Pasted transcripts and `.srt`/`.vtt`
≤ 5 MB, parsed by `packages/core/parse` (no regex catastrophes: linear-time patterns, tested with long inputs), text only.

### 5.3 YouTube links
Extract the 11-char id with a strict regex; build the embed URL ourselves (`https://www.youtube-nocookie.com/embed/<id>`); never put user input directly into an iframe `src`.

### 5.3a YouTube captions and the YouTube page (extension)
- Everything read from YouTube's page is **untrusted**: caption text, track names, video titles, transcript-panel rows, the video id. Parsed by `packages/core/parse` (zod, linear time, ≤ 5 MB per track), rendered as text only, never as HTML.
- The MAIN-world hook only reads the caption response the player already loaded and posts it to the content script; the content script validates the message (origin, shape, size) before using it. The hook makes **no network requests** and changes nothing on the page.
- Shadow DOM UI is built with DOM APIs / React, never `innerHTML` with page data.

### 5.4 Video/audio files
Check type + container by sniffing (Mediabunny), enforce the 3-hour limit, decode in workers; a malformed file can only fail its own job.

### 5.5 Rendering rule
- **No `dangerouslySetInnerHTML`** anywhere (ESLint `react/no-danger`) **except** the single `CodeBlock` component rendering Shiki output (Shiki escapes code). That exception is commented and reviewed.
- Highlights are built by splitting text into React spans, never by HTML strings.
- Markdown export escapes special characters. Download file names are sanitised (no path separators, control chars, reserved Windows names; max 120 chars).

---

## 6. Report a problem
- Only runs when the user clicks it. Shows exactly what will be sent before opening GitHub.
- Included: app version, route (no query string), browser + OS, device tier, WebGPU yes/no, error code, sanitised error message.
- **Never included:** transcripts, search text, lecture titles, file names, YouTube ids, Pack contents, stack traces containing paths. The sanitiser strips URLs, file paths, quoted strings and anything longer than 200 chars; unit-tested.
- Destination: `github.com/Krishna141414/kinora/issues/new?template=bug_report.yml&…` (issue form in `.github/ISSUE_TEMPLATE/bug_report.yml`). "Copy details" fallback copies the same sanitised text.

---

## 7. Analytics
- Vercel Web Analytics: **page views only**, cookie-less. No custom events carrying content.
- Settings → "Don't count my visits" → the `<Analytics/>` component isn't rendered.
- Disclosed on `/privacy`.

---

## 8. Dependencies and supply chain
- Exact versions, committed lockfile, installs via `npm ci` in CI.
- `npm audit --omit=dev --audit-level=high` in CI — fails on high/critical in runtime dependencies.
- GitHub **Dependabot security updates** on (Krishna enables once); their PRs go through full CI + eval gate.
- Before adding any dependency not in CLAUDE.md §7: check size, maintenance, downloads, licence, and ask Krishna.
- No runtime code from CDNs (§4).

---

## 9. Repo, CI and accounts
- No secrets exist in Kinora. `.env*` is gitignored anyway; a pre-commit check refuses files named `.env*`, `*.pem`, `*.key`.
- **Branch protection** on `main`: PR required, CI required, no force-push.
- GitHub Actions: `permissions: contents: read` by default; pin third-party actions to a commit SHA; never use `pull_request_target`.
- Krishna: **2FA on GitHub and Vercel** (one-time setup).
- Vercel preview deployments contain no user data, so they can stay public.

---

## 10. Chrome extension (V1)
**Manifest V3**, built with WXT. Single purpose (store listing): **"Search inside YouTube lectures and jump to any moment."**

**Permissions** (each justified in the store listing; nothing more without Krishna's OK):
| Permission | Why | When |
|---|---|---|
| host `https://www.youtube.com/*` (content script on `watch*` only; `live*` only if trivial) | Read captions, add the dots/mini bar, control the player | Install |
| `sidePanel` | The Kinora panel | Install |
| `storage` | Small settings mirror for the content script (the library lives in IndexedDB) | Install |
| `offscreen` | Run the models and Listen mode where they can't be interrupted | Install |
| `tabCapture` | Listen mode hears the YouTube tab | **Optional**, requested only when the user starts Listen mode |
| `unlimitedStorage` | Keeps cached models and saved lectures from being evicted when the disk is low (X6: `persist()` is refused) | Install (approved by Krishna 2026-12-21) |
No `<all_urls>`, no `tabs`, no `scripting`, no `activeTab`: Phase X needed none of them (X7). The content script is declared in the manifest, and the toolbar-icon click alone allows tab capture.

**Code and CSP**
- **No remotely hosted code** (§4). No `eval`, no `new Function`, no inline scripts. `extension_pages` CSP: `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'` (Chrome's floor, research E5), plus `connect-src 'self' https://huggingface.co https://*.hf.co` to mirror the website. Final CSP decided in Phase 13.
- **No cross-origin isolation in the extension** (decided 2026-12-21): with the COEP/COOP manifest keys the offscreen document can't start tab capture, so Listen mode would break (X2/X4). CPU models run one-threaded there. The website's `/app/**` keeps its COOP/COEP plan (§3.3).
- The release build fails on any `http(s)` URL in shipped code outside a 2-entry list of Tesseract's built-in defaults (`apps/extension/scripts/check-no-lab.mjs`).

**Messaging**
- One typed message union, **zod-validated on receipt** in every context (§5.3a). The side panel and offscreen document accept messages only from the extension's own contexts.
- `externally_connectable` matches only `https://usekinora.vercel.app/*` (and the alias); the only accepted message is the install check, which returns `{ installed, version }` and nothing else.

**Data**
- Captions, transcripts, the index and settings stay in the extension's IndexedDB. Nothing is sent anywhere; the only requests are model downloads from Hugging Face.
- Packs from YouTube: index + video id only, never media (DATABASE §6). Pack import in the extension uses the same rules as §5.1.

**YouTube Terms (risk note)**
YouTube's terms forbid downloading content and accessing it other than through YouTube's own player and pages. Kinora's approach: it **never downloads** video or audio files; it reads captions the player already loads in the user's own session; Listen mode and frame reading (picture search and Copy code, only at ≥ 1080p) process what the user is **watching, while they watch**, on their device, and store only derived text and vectors, never media. So the extension makes **no Slides PDF and no screenshots** of YouTube videos (Phase X verdict, 2026-12-21). This lowers the risk but doesn't remove it: YouTube could object to an extension that analyses its pages. Mitigations: no media in storage or Packs, no automation (Kinora never plays videos on its own; Play all only seeks the player the user is watching), clear wording in the listing and privacy policy. Reviewed again at X7 and before the store submission (Phase 17).

**Chrome Web Store**
- Listing: single-purpose statement, a justification per permission, a link to `/privacy` (the privacy policy), the data-use disclosures matching §2 (no data collected). The July 2026 policy update (data collection and disclosure) is checked at Phase 17.
- Krishna's developer account has 2FA. Uploads are built from a tagged commit (`wxt zip`), version = manifest version = git tag.

## 11. `/privacy` page must say (plain words)
- Everything runs on your device; your videos are never uploaded. This page is also the **Chrome extension's privacy policy**.
- On YouTube (extension): Kinora reads the video's captions on your device, and Listen mode hears the tab's audio only while you use it; no audio or video is stored, nothing is sent anywhere, and the extension has no analytics. What each permission is for.
- What's stored in your browser (transcripts, screen text, small thumbnails, search index) and how to delete it (per lecture, Clear all data, browser site data).
- AI models are downloaded once from Hugging Face and cached.
- YouTube videos play through YouTube's own player (YouTube's privacy policy applies to that player).
- Anonymous page-view counting on the website (Vercel Web Analytics, no cookies) and how to switch it off.
- Report a problem sends only what you see before sending.
- Open source (MIT) — link to the code.

---

## 12. When to run security checks
| When | What |
|---|---|
| Every PR | GStack `/review` with this file as checklist; CI audit |
| Phase X (extension spikes) | Permission + Web Store policy review (spike X7) |
| Phase 4 (Packs) | Security Auditor agent on import/export code + attack fixtures green |
| Phase 8 (extension features) | Security Auditor agent on the caption adapter, MAIN-world hook, messaging and Pack import in the extension |
| Phase 13 (headers/CSP, extension CSP) | Cloudflare security-audit on a preview deploy; no CSP errors in any flow, website or extension |
| Phase 17 (Web Store) | Permission justifications, privacy policy and data disclosures match the code |
| Before `v1.0.0` | Full Cloudflare audit + Security Auditor on the whole repo + e2e "no content leaves" test (website and extension) |

---

## 13. If something goes wrong
Website: Vercel instant rollback. Extension: upload the previous tagged build as a new version (the store has no instant rollback, so extension releases get the Load-unpacked check first). Then fix on a `fix/` branch with a failing test first → note it in `CHANGELOG.md` and, if user data could be affected, a short honest note in the GitHub release.
