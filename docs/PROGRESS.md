# PROGRESS — Kinora

## Now
**Phase 0 (Setup, research, plan): in progress, paused at step 2 (research) on 2026-12-10 at Krishna's request.**
Branch `chore/phase-0-setup` · Ponytail `lite` ("Lighter") · nothing pushed yet (no GitHub remote exists).

## Phase 0 steps (BUILD_PROMPT §Phase 0)

| Step | What | Status |
|---|---|---|
| 1 | Confirm pre-flight checklist (§0) | ✅ Done. All 7 items confirmed by Krishna on 2026-12-10 (see notes) |
| 2 | Last30days research → `docs/research.md` | ⏸️ **Paused here.** Topics 1–4: engine run done, post-engine web supplements not run. Topic 5 (Liquid Glass): engine run stopped, not done. 21 draft findings saved. Details in `docs/research.md` → "Topic status" |
| 3 | Scaffold monorepo (ARCHITECTURE §2) | ⬜ Not started (only `.gitignore` exists) |
| 4 | `PROGRESS.md`, `DECISIONS.md`, `plans/`, `CHANGELOG.md`, `README.md`, `LICENSE` | 🟡 `PROGRESS.md` only |
| 5 | `.github/` issue form, PR template, CI | ⬜ |
| 6 | shadcn init + shadcn MCP (needs VS Code restart) | ⬜ |
| 7 | GitHub repo `Krishna141414/kinora` + push | ⬜ (the name was still free on 2026-12-10) |
| 8 | Vercel project `kinora` (root `apps/web`) + preview deploy | ⬜ |
| 9 | Branch protection on `main` (after CI has run once) | ⬜ |
| 10 | `/superpowers:brainstorm` + `write-plan` → `docs/plans/v1-plan.md` | ⬜ |

**To resume:** finish step 2 (run the Liquid Glass engine run, then 2–3 web supplements per topic, then cut `docs/research.md` to 10–15 findings), then continue from step 3.

## Done so far
- Pre-flight verified: Node v26.14.0, npm 11.21.3, Git 2.52, Python 3.12.10, gh 2.106 (logged in as `Krishna141414`), Vercel MCP logged in (`krishna141414`, Hobby). Krishna confirmed Chrome WebGPU is hardware-accelerated on the RTX 5060 and 2FA is on for GitHub + Vercel.
- **transformers-js skill** installed globally: copied from the `huggingface-skills` marketplace into `~/.claude/skills/transformers-js/`. The marketplace's public manifest only offers `hf-cli`, so `claude plugin install transformers-js@huggingface-skills` doesn't work. The skill already shows as available in this session.
- `git init`; first commit on `main` = docs only (`CLAUDE.md`, `BUILD_PROMPT.md`, `docs/`, `.gitignore`): `5b8fd8b`. Branch `chore/phase-0-setup` created from it.

## Approved by Krishna, not applied yet (do these in the Phase 0 PR)
Log each one in `docs/DECISIONS.md` when it's created (step 4).
- **D1:** Lumen (yellow) is only for found moments. The processed part of the timeline and the Fix-a-word underline use a soft Iris tint. → edit DESIGN_SYSTEM §8.2 (#10, #13).
- **D2:** Workspace panel width: 400 px at 1024–1279, 440 px at 1280–1439, 480 px from 1440. → edit DESIGN_SYSTEM §8.1.
- **D3:** ARCHITECTURE §12 should point to DESIGN_SYSTEM §8.3 (not §7) for phone layouts.
- **D4:** `next-themes` keeps the theme in localStorage; reduce-motion and reduce-transparency are copied to localStorage for a pre-paint read; Dexie `settings` stays the main record. → edit DATABASE §2.1 (settings) + DESIGN_SYSTEM §13; finalise the details in Phase 5.
- **Spike A + device check:** request the WebGPU adapter with `powerPreference: 'high-performance'`, log the GPU the adapter reports, and show users a tip if it looks like an integrated GPU on a laptop that also has a dedicated one. → edit ARCHITECTURE §6.2 + BUILD_PROMPT Phase 1 Spike A (+ PRD F-03 if needed).
- **LICENSE:** MIT, copyright holder "Krishna Kushwah".
- **Secrets pre-commit check:** a Node script in `.githooks/`, enabled through `core.hooksPath` (set by the `prepare` script), with no new dependency.
- **Branch protection:** turn it on only after CI has run once on the Phase 0 PR.
- **Placeholder scripts** (`eval`, `eval:report`, `eval:check`, `test:smoke`, `brand:export`, `build:sample`) exit with an error naming the phase that adds them.

## Heads-ups noted (no decision needed)
- Visual screenshot baselines must be made on Linux in CI. Add an "update snapshots" CI job in Phase 5.
- Check Vercel's supported Node versions in step 8. If 26 isn't offered, Vercel builds with the newest it has, and CI stays on 26.
- Vercel may need its GitHub app authorised once (Krishna clicks).
- Krishna is gathering Phase 1 test clips: 2 min English, 2 min Hinglish, 2 min VS Code (font 18+), 2 min slides/diagrams, one 60-min file.

## Open issues
- Last30days: Reddit returned HTTP 403/429 for most requests this session, and X/YouTube aren't configured, so research coverage is mostly HN + dev.to + GitHub.
