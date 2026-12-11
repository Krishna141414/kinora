# Changelog

All notable changes to Kinora are listed here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org/).

## [Unreleased]

### Added
- Monorepo scaffold: `apps/web` (Next.js static export), `packages/core`, `packages/ml`, `apps/extension` placeholder.
- Strict TypeScript base config, Prettier, ESLint with package boundaries and a no-colour-literal rule for components.
- Vitest across workspaces; a secrets pre-commit check with tests.
- CI (lint, typecheck, test, build), bug report form and PR template.
- Specs, Phase 0 research (`docs/research.md`), decisions log and progress log.
- V1 roadmap (`docs/plans/v1-plan.md`) and an early eval gate planned for Phase 3, so `npm run eval:check` guards search changes from Phase 4.
