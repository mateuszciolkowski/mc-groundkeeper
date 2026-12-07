# tiny-library

A small book lending app: members borrow and return books from a shared catalog.

Status: skeleton

## Commands

- `make check` — the gate before a PR/MR (targets in the root Makefile)
- `make setup`, `make dev`, `make lint`, `make typecheck`, `make test`, `make build`
- `make guard` — doc co-change rules since BASE (origin/main) and entry-point budgets
- `make knowledge` — rebuild .ai/knowledge-index.txt
- `make pr-check` — check a PR/MR body: make pr-check PR_BODY=<file>
- `make hooks-install` — install the git hooks
- `make security` — every configured security scan
- `make security-deps` — dependency vulnerability scan
- `make security-secrets` — secret scan
- `make security-code` — static analysis (SAST)
- `make agent-help` — list the agent-layer targets

## Conventions

- Commits: Conventional Commits (`feat:`, `fix:`, `docs:`, …), small and continuous; checked by the commit-msg hook.
- a change to `frontend/**` updates `PRODUCT.md` in the same change

## Rules that are easy to break

- Push, opening a PR/MR, posting comments or reviews and merging need the user's explicit confirmation in that moment (e.g. the user writes "push").
- Before handing off, walk the manual test steps yourself wherever you can (run the command, the request, the page) and report what you saw; mark the steps only a person can do.
- Start each task by writing 3–7 checkable acceptance criteria to `$(git rev-parse --absolute-git-dir)/TASK.md`; finish-task ticks each one with its evidence.
- Run `make check` before proposing a PR/MR, and keep PRs small.
- Never weaken a guard, baseline or test to get green; fix the cause.
- Use the `Docs-Unchanged: <reason>` trailer only when the doc truly stays accurate; the reason says what changed and why the doc still holds.
- Accepted ADRs in `docs/adr/` are binding. On conflict with one, write a superseding ADR (never edit an accepted ADR) and list it under `## Decisions made` in the PR/MR.
- When you must proceed without an answer, add an entry to `docs/open-questions.md`, mark dependent code `TODO(OQ-N)` and continue with the interim decision.

## Component guides

- working in backend/ → read backend/AGENTS.md
- working in frontend/ → read frontend/AGENTS.md

## Knowledge

- Before changing an area, run `bash .ai/hooks/knowledge-lookup.sh <file>` and read what it lists (index: `.ai/knowledge-index.txt`).
- Capture decisions, lessons and area notes with the skills in `.ai/skills/`.

## Reading order

- `PRODUCT.md`
- `docs/ARCHITECTURE.md`
- `docs/adr/README.md`
- `docs/open-questions.md`
