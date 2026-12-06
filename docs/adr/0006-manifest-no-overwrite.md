---
paths: [generator/lib/apply.mjs, generator/lib/manifest.mjs, generator/cli.mjs]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-05
---

# ADR 0006 — The generator never overwrites files it did not write unchanged

## Context

Users and agents edit generated files, and existing repos already contain files with the same names. A tool that silently overwrites them destroys work.

## Decision

The generator records the hash of every file it writes in `.ai/manifest.json`. On re-run, a file still matching its hash is updated; a file changed since, or a pre-existing file it never wrote, is left alone and the new version goes to `<file>.new` with a `conflict` report (exit code 3). Same blueprint twice = no changes.

## Alternative considered

Overwrite with backups (still loses the user's intent silently); three-way merge (needs the old template text and a merge engine, not worth it for v0.1).

## Consequences

- Regeneration is safe to run any time; conflicts are resolved by a human or the evolve skill.
- Editing a generated file opts it out of updates until the `.new` is merged.
- **Guardrail:** `tests/generator/apply.test.mjs`, `tests/generator/cli.test.mjs` and the e2e existing-repo flow.
