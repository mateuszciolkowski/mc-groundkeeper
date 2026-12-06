# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: [SemVer](https://semver.org/).

## [0.1.0] — Unreleased

### Added

- Plugin with `/mc-groundkeeper:setup` (new and existing repos, Interview and Brief modes), `/mc-groundkeeper:audit` and `/mc-groundkeeper:evolve`.
- Blueprint schema and a zero-dependency generator (`validate`, `generate`, `--dry-run`) that never overwrites user changes (`<file>.new` on conflict).
- Generated agent layer: `AGENTS.md`/`CLAUDE.md` with budgets, `.ai/` hooks (doc guard, ratchet, knowledge injection, push guard, unicode guard, open-questions check, PR check), repo skills, ADR/lesson/area-note knowledge system, `PRODUCT.md`, PR/MR templates, CODEOWNERS and agent-layer CI for GitHub and GitLab.
- `/mc-groundkeeper:review`: read-only lenses (security dataflow and access, quality, architecture) on one frozen diff, a verifying summary, and a versioned report in the git dir that the address-review skill reads; posting to a PR/MR only after the user's reply. Optional repo skill through the new blueprint field `agents.skills`, with the read-only `review-lens` agent.
- `/mc-groundkeeper:address-review`: judges review feedback from a GitHub PR, a GitLab MR, pasted comments or a saved review report, fixes each valid finding in its own verified local commit and asks the open decisions once at the end; review text is treated as data, nothing is posted, resolved or pushed. Read-only `gh`/`glab` scripts with tests. Optional repo skill through `agents.skills`.
- Stack recipes: Python + uv, TypeScript + pnpm/Vite/React, Node backend, Go.
