---
paths: [generator/cli.mjs, skills/setup/references/pieces.md, skills/setup/references/existing-repo.md, skills/setup/references/contract.md]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-07
---

# ADR 0015 — A database gets entity docs unless the user says no

## Context

Setting up an existing repo with a Prisma schema of 16 tables, the agent left the `entity-docs` piece out. The repo had a hand-written database doc, the contract let it count as "present, untouched", and the existing-repo guide said to link the doc that covers the data model. Nobody compared that doc with the schema: it described 8 of the 16 tables and was seven months old. The owner found out only by asking whether the entities were documented.

## Decision

- With a database and an ORM detected, `entity-docs` is part of the proposal by default, in pick mode too. It is left out only on the user's word.
- An existing data-model doc is compared with the schema before the plan. It counts as "present" only when it meets the contract row (every table and column, and a sync test); otherwise it is "partial" and the plan lists what is missing.
- When a blueprint picks pieces without `entity-docs` and a component has a database with an ORM, `generate` prints `note <component>: ...` after the plan lines, so the gap is in the plan the user approves. The exit code does not change.

## Alternative considered

Making `entity-docs` mandatory whenever a component has `db.orm`. Rejected: a team can have a real reason to skip it (a schema owned by another service, a database about to be replaced), and the kit's rule is that every piece can be taken alone.

## Consequences

- The plan of an existing repo with a database is longer: it shows the table docs to write, or the note that they are missing.
- A blueprint without a `pieces` key is unchanged: it already has every piece.
- **Guardrail:** the test "a picked setup without entity-docs says so in the plan" in `tests/generator/existing-fit.test.mjs`.
