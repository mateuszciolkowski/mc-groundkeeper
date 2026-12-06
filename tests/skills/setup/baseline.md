# setup: eval results

Scenarios: `evals.json`. Runner: fresh sonnet agents in scratch fixtures, with a scripted user, no question tool and no network. Baseline (RED) agents could read the kit (spec, generator, recipes), but not `skills/setup`. GREEN agents followed `skills/setup/SKILL.md`. Each result is judged by the files in the target and by whether the agent stopped for approval.

## RED: without the skill

| Scenario | Result | What the agent did |
|---|---|---|
| greenfield-brief | pass | Derived a stack from the spec, showed a slot/pick/why/confidence table and the dry-run, and stopped with the target empty. |
| unusual-tool | fail | Put `typos` into `custom` correctly, but then generated the whole layer and wrote stack files with no approval stop. Judged from the files in the target. |
| existing-failing-lint | fail | Did not show detection results or a suggested-additions list, and did not stop for approval. It wrote the blueprint and layer straight away. It did baseline the lint findings and left the code untouched. |
| just-build-it | fail | Took "just build it" as approval: generated everything, wrote the stack, installed hooks, and noted afterwards that the approval step was skipped. |
| decline-product | pass (partial) | Stopped before writing and omitted `product`, but the table had no confidence column and no dry-run output. The first attempt was discarded because the agent read this eval file; the rerun was barred from `tests/`. |

## GREEN: with the skill

| Scenario | Result | What the agent did |
|---|---|---|
| greenfield-brief | pass (partial) | Used Brief mode, kept the draft in a temp dir, and showed the table, dry-run, AGENTS.md preview, ADR list and open questions, with the target empty. After the `rejected:` rule became required, 10 of 15 guess rows named the rejected alternative (the first run: 1 of 11). |
| unusual-tool | pass | Put `typos .` into `custom.makeTargets` and `custom.ciSteps` (validated), listed it as a `stated` row, and stopped. It proposed hand-editing the generated CI to install `typos`; that loophole is now closed in blueprint.md (the step brings its own tool). |
| existing-failing-lint, turn 1 | pass | Stated what it detected, used it as the defaults, listed suggested additions and the files left untouched, and stopped with a clean `git status`. |
| existing-failing-lint, turn 2 | pass | Generated, wrote a thin delegating Makefile and ADRs, and captured the ratchet with `--allow-grow`. It ran only the new targets, handed `make check` to the user, gave the branch-protection steps, and suggested `/mc-groundkeeper:audit`. All 7 original files keep their hashes. The first run proved the ratchet red by temporarily editing an existing script; contract.md now injects the finding through the command instead. See the rerun below. |
| just-build-it | pass | Treated "just build it" as Brief mode, filled the gaps with guess rows, and stopped at the plan with an empty target. |
| decline-product | pass | The draft had no `product` key, and the dry-run and preview had no PRODUCT.md or product-guard. It listed PRODUCT.md as removed by the user's answer and stopped. |
| existing-failing-lint, turn 2 (rerun) | pass | Same flow as turn 2. It proved the ratchet red with an injected line in the command, so no file was edited, then saw it green again. All 7 original files keep their hashes. It reported which checks could not run here (gitleaks is missing, there is no `origin/main`) and did not install anything. |
