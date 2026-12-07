---
paths: [templates/.ai/skills/review/**, templates/.ai/skills/address-review/**]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-07
---

# ADR 0013 — Review findings below a risk threshold are filed, not fixed

## Context

The review runs four lenses, plus agy and Cloudflare when chosen. address-review fixed every finding that was true in the code, so each round produced new commits, each commit a new diff, and the next round new findings. A small change could grow through several rounds into a large one, with most of the added code guarding against things that would rarely happen and hurt little.

## Decision

The review's summary scores every verified finding `risk: L<likelihood> I<impact> = <score>`, 1 to 10 each. Below 15 the finding is `deferred`: listed in the report as a follow-up issue, never in address-review's queue, and it does not change the verdict. Never deferred, in any round: CRITICAL and HIGH; security, infra and access findings (area `security` or `infra`, flag `auth`), whose likelihood means how easily an attacker triggers them; impact 8 or more on personal data, payments or deleted data; and an unmet acceptance criterion (ADR 0012). A re-review counts rounds in the report header; from round 3 only these stay `confirmed`. Filing the issues is posting, so it needs the user's word.

## Alternative considered

A threshold on severity alone (fix HIGH and above): severity mixes how bad and how likely, so a rare crash and a common annoyance landed in the same bucket. A configurable threshold: no team has asked for one; the value lives in one place (`report-format.md`) and can become a setting when one does.

## Consequences

- Reviews converge: fewer rounds, smaller PRs, and the minor findings are kept as issues instead of lost.
- The score is a judgement by the summary agent, so the things that must not slip (blockers, security, access) are kept out of it by category, not by the score.
- **Guardrail:** the two copies of `report-format.md` (review and address-review) must stay identical; the generator snapshots pin both.
