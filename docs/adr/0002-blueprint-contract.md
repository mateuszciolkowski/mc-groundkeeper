---
paths: [generator/schema/**, generator/lib/blueprint.mjs, skills/setup/**, commands/**, examples/*.blueprint.json]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-05
---

# ADR 0002 — The blueprint is the contract of approved decisions

## Context

The setup conversation produces many decisions (stack, CI package, guards, knowledge, adapters). They must be reviewable, re-appliable later and independent of the conversation that produced them.

## Decision

The interview ends in one committed file, `.ai/blueprint.json`, validated against `generator/schema/blueprint.schema.json`. Nothing is written to the target before the user approves the plan derived from it. The generator reads only the blueprint; evolving a repo means editing the blueprint and regenerating.

## Alternative considered

Generating straight from the conversation (no durable record, no re-run); a free-form config (no validation, every consumer interprets it differently).

## Consequences

- Re-running setup or `/mc-groundkeeper:evolve` is a diff of one file; a future front end can fill the same file.
- Every new option is a schema change plus generator support.
- **Guardrail:** schema validation in `generator/lib/blueprint.mjs` and `tests/generator/blueprint.test.mjs`; co-change rule `generator/schema/** -> skills/setup/references/blueprint.md`.
