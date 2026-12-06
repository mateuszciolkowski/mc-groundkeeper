---
paths: [generator/**, templates/**, recipes/**, skills/setup/**]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-05
---

# ADR 0001 — Hybrid: deterministic generator plus agent-written stack parts

## Context

The kit must work for any stack. Templating every stack excludes the ones we did not template; letting the agent write everything makes the core layer different on every run and untestable.

## Decision

The stack-agnostic agent layer (entry points, `.ai/`, hooks, skills, knowledge dirs, agent-layer CI) is rendered by a deterministic generator from `templates/`. Stack-specific parts (component Makefiles, tool configs, minimal slice, component CI) are written by the agent, guided by `recipes/` and verified by the same contract (`make check` green).

## Alternative considered

Templates only (deterministic but a closed stack list); agent only (any stack, but the layer that makes the kit valuable would drift between runs and could not be tested).

## Consequences

- The layer is identical for every repo and covered by snapshot tests; new stacks need a recipe, not generator code.
- Stack output varies between runs; the contract, not the text, is what is verified.
- **Guardrail:** `tests/generator/` golden snapshots; `tests/recipes/lint.mjs` checks recipe shape.
