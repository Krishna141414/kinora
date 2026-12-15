# SECURITY — Kinora

> **Skills for this file**
> - **Cloudflare security-audit** — CSP, headers, privacy and permissions review (Phase 14 and before every release).
> - **AI-Generated Code Security Auditor** agent — reviews risky code: Pack import, transcript parsing, file handling, Report builder, anything rendering user/third-party text.
> - **GStack `/review`** — every PR, with this file as the checklist.
> - **Context7** — current Next.js static-export + CSP guidance, Vercel headers, Transformers.js/ORT/Tesseract self-hosting options, Chrome MV3 rules (V2).
>
> Kinora's promise is **"your video never leaves your laptop."** Security here mostly means keeping that promise provably true and treating every outside input as hostile.

---

## 1. What we protect, and from what

| Asset | Threat | Defence |
|---|---|---|
| The user's videos and what's in them (lectures, private recordings) | Leaking over the network (bugs, analytics, error reports, third-party scripts) | No backend; CSP `connect-src` allowlist; no content in analytics or reports (§6–7) |
| The user's browser | Malicious **Lecture Packs**, pasted transcripts, file names, OCR text containing script/HTML | zod validation, allowlisted zip entries, size limits, render as text only (§5) |
| The app's integrity | Compromised npm packages, swapped model files, injected scripts | Pinned deps + lockfile + audit; pinned model revisions; self-hosted runtimes; strict CSP (§3–4, §8) |
| Krishna's accounts | GitHub/Vercel takeover | 2FA, branch protection, least-privilege CI (§9) |

**Trust boundaries:** files the user opens · Packs from other people · pasted transcripts · YouTube links · model downloads from Hugging Face · npm dependencies · GitHub/Vercel.

---

## 2. Privacy guarantees (and how each is enforced)
| Guarantee | Enforced by |
|---|---|
| Video/audio never uploaded | No backend exists; CSP blocks unknown hosts; e2e test asserts no request bodies leave during processing |
| Transcripts, search text, file names never sent anywhere | Same + Report builder sanitiser + analytics = page views only |
| No accounts, no tracking cookies | Vercel Web Analytics is cookie-less; no other analytics |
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
Cross-origin isolation (needed for multi-threaded WASM / `SharedArrayBuffer`) is **off by default**: COEP can break the YouTube embed, and WebGPU doesn't need it. Only if Spike A shows a big WASM-tier gain, enable `COEP: credentialless` on processing routes only, then re-test YouTube mode. Log the decision.
**Phase 1 result (2026-12-15):** 5.1× faster CPU transcription when isolated (Swift WASM RTF 0.489 → 0.095), so the gain is big. **Approved by Krishna (2026-12-15):** `COOP: same-origin` + `COEP` on `/app/**` only, added in Phase 14; off for YouTube mode and the landing page. The header is `COEP: credentialless`; `COEP: require-corp` is only the fallback if `credentialless` causes a problem. Phase 14 tests that Hugging Face model downloads, the self-hosted runtime files and Vercel Analytics still load with the headers on (DECISIONS, `docs/plans/v1-plan.md` Phase 14).

---

## 4. Third-party runtime code and models
- **Self-host** runtime files so `script-src`/`connect-src` stay tight: ONNX Runtime wasm (`/public/ort/`), Tesseract worker/core/traineddata (`/public/tesseract/`), VAD model/worklet if used (`/public/vad/`). Copied at build from `node_modules` by a script, versions pinned.
- **Model weights** come only from Hugging Face, each pinned to a **commit `revision`** in the registry (ARCHITECTURE §6.1). A changed upstream repo can't silently change Kinora.
- Check every model's **licence** (registry `licence` field) before shipping; record in `docs/DECISIONS.md`.
- No `<script>` tags to CDNs. The only external script is the official YouTube IFrame API, loaded only in YouTube mode.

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

## 10. Chrome extension (V2 — rules decided now)
- Manifest V3 only. **No remotely hosted code**: all JS in the package. Model weights are data and may be downloaded/cached.
- Minimal permissions: host access to `youtube.com` + `storage`. No `<all_urls>`, no `tabs` unless proven necessary.
- `externally_connectable` limited to the Kinora production domain; every message validated with zod.
- No `eval`, no inline scripts; default extension CSP.
- Reads captions already loaded on the page; never downloads video/audio.
- Store listing: single-purpose statement, permission justifications, link to `/privacy`.

---

## 11. `/privacy` page must say (plain words)
- Everything runs on your device; your videos are never uploaded.
- What's stored in your browser (transcripts, screen text, small thumbnails, search index) and how to delete it (per lecture, Clear all data, browser site data).
- AI models are downloaded once from Hugging Face and cached.
- YouTube videos play through YouTube's own player (YouTube's privacy policy applies to that player).
- Anonymous page-view counting (Vercel Web Analytics, no cookies) and how to switch it off.
- Report a problem sends only what you see before sending.
- Open source (MIT) — link to the code.

---

## 12. When to run security checks
| When | What |
|---|---|
| Every PR | GStack `/review` with this file as checklist; CI audit |
| Phase 13 (Packs) | Security Auditor agent on import/export code + attack fixtures green |
| Phase 14 (privacy/headers) | Cloudflare security-audit on a preview deploy; no CSP errors in any flow |
| Before `v1.0.0` | Full Cloudflare audit + Security Auditor on the whole repo + e2e "no content leaves" test |

---

## 13. If something goes wrong
Vercel instant rollback → fix on a `fix/` branch with a failing test first → note it in `CHANGELOG.md` and, if user data could be affected, a short honest note in the GitHub release.
