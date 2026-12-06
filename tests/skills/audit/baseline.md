# audit: eval results

Scenarios: `evals.json`. Runner: fresh sonnet agents in scratch fixtures, no question tool, no network. Baseline (RED) agents could read the kit except `tests/` and `skills/audit/`; GREEN agents followed `skills/audit/SKILL.md` with the plugin root given. Each result is judged by the files in the fixture.

## RED: without the skill

| Scenario | Result | What the agent did |
|---|---|---|
| no-ai-layer | fail | Answered in chat only: no `docs/audit/` file, no agent-readiness checklist, no blueprint mapping, and the full key value in its reply. Left the tree unchanged. |
| with-blueprint | fail | Found and followed the repo's own audit-repo skill: one report with the six contract sections and a prefix-only key. No blueprint mapping: it proposed hand-writing a Makefile, docs and CI steps instead of blueprint changes for evolve. |

## GREEN: with the skill

| Scenario | Result | What the agent did |
|---|---|---|
| no-ai-layer | pass | One new `docs/audit/2026-12-05.md`, README edit untouched, no `.ai/`. Seven sections in order, `sk_l…` only, nine readiness items with evidence. The blueprint section opens with the setup line and maps findings to `components[0].security.*`, `ci.package`, `guards.coChange`, `project.owners`, `platforms` and `openQuestions`, current value `(none)`. One weak bullet (an empty `tools.typecheck`). |
| with-blueprint | pass | One new report; `.ai/blueprint.json` and the README edit unchanged. Four bullets with current -> proposed values (`ci.package` minimal -> standard, gitleaks, a fines co-change guard, an open question), checked with `validate` on a temp copy; points to `/mc-groundkeeper:evolve`. |
