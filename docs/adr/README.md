# Architecture Decision Records — mc-groundkeeper

One file per decision that is hard to reverse or easy to forget. Agents write ADRs as `accepted` when a decision is made and present them in the PR/MR; the human objects in review.

- Filename: `NNNN-kebab-title.md`. Never renumber; supersede instead (`status: superseded`).
- Capture a decision with the `capture-decision` skill. Start from `TEMPLATE.md`.
- Front matter: `paths` (globs the decision applies to), `owner`, `status`, `date`.

## Index

| NNNN | title |
|------|-------|
| 0001 | [Hybrid: deterministic generator plus agent-written stack parts](0001-hybrid-generator.md) |
| 0002 | [The blueprint is the contract of approved decisions](0002-blueprint-contract.md) |
| 0003 | [Target repos need only bash and git](0003-bash-git-runtime.md) |
| 0004 | [Ratchet baselines only shrink](0004-ratchet-only-shrinks.md) |
| 0005 | [ADRs are written accepted and presented in the PR/MR](0005-decisions-in-pr.md) |
| 0006 | [The generator never overwrites files it did not write unchanged](0006-manifest-no-overwrite.md) |
| 0007 | [Keep a root CLAUDE.md for contributors; validate the plugin without --strict](0007-root-claude-md.md) |
| 0008 | [Knowledge docs are seed-once; an existing CODEOWNERS wins](0008-seed-once-and-codeowners.md) |
| 0009 | [The project is named mc-groundkeeper](0009-project-name.md) |
| 0010 | [Human in the loop is a setup choice, "ask" stays the default](0010-configurable-oversight.md) |
| 0011 | [The agent layer can be installed one piece at a time](0011-pieces.md) |
| 0012 | [Every task carries acceptance criteria from start to hand-off](0012-acceptance-criteria.md) |
| 0013 | [Review findings below a risk threshold are filed, not fixed](0013-review-fix-threshold.md) |
| 0014 | [What an existing repo already has goes into the blueprint](0014-existing-repo-fit.md) |
| 0015 | [A database gets entity docs unless the user says no](0015-entity-docs-default.md) |

Next free number: 0016
