# AI layer: what setup adds by hand, and the summary

The generator renders the AI layer: `AGENTS.md` and `CLAUDE.md` (root and per component), `.ai/` (hooks, guards, baselines, skills, `agent.mk`), `.claude/settings.json`, `docs/` scaffolds (`adr/`, `lessons/`, `areas/`, `open-questions.md`), `PRODUCT.md` (when `product` is set), CODEOWNERS, PR/MR templates and agent-layer CI. Never hand-edit those files. Change the blueprint and regenerate instead.

## Entry points

Their content comes from the blueprint. Before approval, show the preview `AGENTS.md` (rendered into the temp dir) so the user confirms what agents will read. Facts the user adds go to the blueprint, area notes or ADRs (interview.md, "Where answers land"), not into the file.

## Interview ADRs

Write one ADR per major decision the user approved in the plan: repo shape, each component's stack, the CI package and platforms, the DB/ORM, security scanners, and every decision the user reported as made outside the repo. Leave out a meta-ADR such as "we use ADRs".

- File: `docs/adr/NNNN-<slug>.md`, numbered from `0001`, in the format of `docs/adr/TEMPLATE.md`. Update the index in `docs/adr/README.md`.
- Front matter: `paths: [<globs the decision governs>]`, `owner: <first project owner>`, `status: accepted`, `date: <today>`. The status lives only in the front matter.
- **Context:** the why from the interview. **Alternative considered:** the rejected option from the table. **Consequences:** must include a `**Guardrail:**` line naming the check that keeps the decision true.
- `accepted` because the user approved the decision live, in the plan. There is no proposed state. List every ADR in the summary.

## Area notes

Write one note per trap, legacy area, auth note and hot spot from rounds 4–5, in `docs/areas/<slug>.md`, following `docs/areas/README.md`, with `paths:` so knowledge lookup surfaces it. Run `make knowledge` afterwards.

## Open questions

Unknowns go into `openQuestions` before generation (blueprint.md). If the stack code you write depends on one, mark that place `TODO(OQ-N)`.

## Summary (the last message)

1. **Created:** generator output (counts per area), the files you wrote, and the diffs you applied.
2. **Removed or declined:** each item with the answer that removed it.
3. **Decisions made:** the ADRs, one line each.
4. **Open questions:** OQ ids and the interim decision for each.
5. **Verification:** the commands and their real output, including each guard proven red and then restored.
6. **CI job requirements:** for each job, the tools the runner needs. `ratchet` and `security-*` run `make setup` first. Name every tool that make cannot install. The fix for a missing tool goes into the root `Makefile` `setup` target or the README, never into a generated CI file.
7. **Enable the gate on the platform:**
   - GitHub: Settings → Rules → Rulesets (or branch protection) for the default branch. Require the status checks (the component jobs and the `agent-layer` jobs). Require a pull request, with review from Code Owners.
   - GitLab: "Pipelines must succeed", and Code owner approval on the protected default branch.
   - Details are in `.ai/README.md`. Without this, CI is advisory.
8. **Next:**
   - Review and commit: changes are left uncommitted. Suggest a `git add` with the explicit paths you created or changed (from the generator output and your file list), then `git commit -m "chore: set up AI-native repo layer"`. Never stage `*.new` files, and never use `git add -A` or `git add .`.
   - Pushing is the user's call.
   - Existing repo: `make check` for them to run, then `/mc-groundkeeper:audit`.
