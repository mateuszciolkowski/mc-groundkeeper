---
paths: [generator/lib/apply.mjs, generator/lib/catalog.mjs, templates/.ai/skills/evolve-repo/**]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-05
---

# ADR 0008 — Knowledge docs are seed-once; an existing CODEOWNERS wins

## Context

The kit's own skills edit some generated files: the ADR, lessons and areas indexes, `docs/open-questions.md` and `PRODUCT.md`. Under [ADR 0006](0006-manifest-no-overwrite.md) every such edit made the next regeneration a `conflict`, and "take the generated version" would delete knowledge. Blueprint open questions rendered as `OQ-<index>` could also reuse an ID a skill had already handed out. Separately, GitHub and GitLab read only one CODEOWNERS file, so ours either overrode the repo's rules or was ignored.

## Decision

- Those five files are **seed-once**: created when missing, never updated afterwards, recorded as `seed` in the manifest and planned as `unchanged`. A pre-existing one conflicts once (`.new`), then is left alone. Later blueprint open questions and product changes are added by `evolve-repo` through the skills, with the next free `OQ-<n>`.
- When any CODEOWNERS the generator did not write exists (`CODEOWNERS`, `docs/`, `.github/`, `.gitlab/`), the generator skips its own (`skipped <path> (existing CODEOWNERS at <x>)`); setup and evolve append the agent-layer owner block to that file as an approved diff.

## Alternative considered

An "adopt" command that records the current disk hash (keeps the files conflicting until someone runs it, and still re-renders open questions by index). Writing our CODEOWNERS anyway (silently changes review routing or loses the tamper protection).

## Consequences

- Regenerating never fights the skills, and no choice offered by evolve can delete an index, an open question or product rules.
- Blueprint edits to seed-once content need the evolve skill's carry-over step; the generator alone does not apply them.
- **Guardrail:** `tests/generator/apply.test.mjs` (seed tests) and `tests/generator/cli.test.mjs` ("seed-once docs", "existing CODEOWNERS anywhere").
