---
paths: [generator/**, templates/**, skills/setup/**, commands/add.md]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-07
---

# ADR 0011 — The agent layer can be installed one piece at a time

## Context

Setup installed the whole layer: entry points, guards, knowledge, ratchet, CI. Some teams want one thing only, for example a guard that keeps entity docs in step with the models, in a repo that already has its own conventions and CI. Taking everything to get one piece meant deleting generated files by hand, which the manifest then reports as orphans or conflicts.

## Decision

The blueprint gets an optional `pieces` list (`instructions`, `doc-guard`, `entity-docs`, `knowledge`, `ratchet`, `commit-checks`, `push-guard`, `finish-task`, `ci`). Without it, every piece is installed, as before. With it, the generator emits only the files of those pieces and builds the shared wiring (`.claude/settings.json` hooks, `agent.mk` targets, CI jobs, entry-point lines) from them. `entity-docs` brings `doc-guard`. Setup gets a Pick mode that detects the rest of the blueprint from the repo, and `/mc-groundkeeper:add <piece>` adds one piece to a new or set-up repo. The commit-msg hook runs only the checks whose scripts are installed.

## Alternative considered

A separate installer per piece outside the blueprint: no regeneration, no evolve, no manifest, and each installer would duplicate the wiring logic.

## Consequences

- A repo can start with one piece and grow through `/mc-groundkeeper:add` or evolve; the full setup is the same blueprint without `pieces`.
- Shared files are built from the picked pieces, so a piece never wires a hook whose script is missing.
- **Guardrail:** `tests/generator/cli.test.mjs` pins the exact file list for an `entity-docs`-only blueprint and checks that a blueprint without `pieces` renders as before (snapshots).
