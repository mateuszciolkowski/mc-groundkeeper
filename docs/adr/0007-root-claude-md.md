---
paths: [CLAUDE.md, AGENTS.md, .claude/**, .github/workflows/ci.yml]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-05
---

# ADR 0007 — Keep a root CLAUDE.md for contributors; validate the plugin without --strict

## Context

This repo is both the plugin (marketplace source `./`) and a repo that dogfoods its own agent layer, which includes a root `CLAUDE.md`. `claude plugin validate --strict .` warns that a `CLAUDE.md` at the plugin root is not loaded as project context for plugin users, and `--strict` turns that warning into a failure.

## Decision

Keep the root `CLAUDE.md`: it is for contributors working in this repo, not context shipped to plugin users (who get the `setup`/`audit` skills and the `evolve` command). CI runs `claude plugin validate .` without `--strict`; `tests/plugin/` cover the manifest rules we rely on.

## Alternative considered

Drop `CLAUDE.md` (contributors' Claude sessions lose the hooks and skills note); move the plugin into a subdirectory (changes the install path and every `${CLAUDE_PLUGIN_ROOT}` reference for one warning).

## Consequences

- Plugin users are unaffected: the file is ignored for them, as the warning says.
- Other validator warnings no longer fail CI; they show up in the job log.
- **Guardrail:** the `plugin-validate` job in `.github/workflows/ci.yml` still fails on errors.
