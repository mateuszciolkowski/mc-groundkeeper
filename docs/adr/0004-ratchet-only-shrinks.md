---
paths: [templates/.ai/hooks/ratchet.sh, templates/.ai/baseline/**, recipes/**]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-05
---

# ADR 0004 — Ratchet baselines only shrink

## Context

New gates on a repo with existing debt are red on day one, and an agent then gets stuck on someone else's findings.

## Decision

Each ratcheted check prints one finding per line; findings are normalised into a sorted TSV baseline in `.ai/baseline/`. New findings fail; fixed findings shrink the baseline. Growth fails CI unless a human sets the PR/MR label `ratchet-approved`. Suppression comments added in the diff are counted the same way.

## Alternative considered

Fix everything first (blocks adoption); warn-only gates (debt grows silently).

## Consequences

- Existing repos adopt strict gates immediately; greenfield repos start with an empty baseline (strict gate).
- Agents never regenerate a baseline to make it grow.
- **Guardrail:** `ratchet.sh verify-shrink` and `suppressions` in agent-layer CI; `tests/scripts/test_ratchet.sh`.
