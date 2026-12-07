---
name: setup
description: Use when the user wants to set up, bootstrap or scaffold a repository as an AI-native repo - a new or empty project, or an existing codebase that should get agent entry points (AGENTS.md, CLAUDE.md), guards, a ratchet, CI, ADRs and a knowledge layer - or runs /mc-groundkeeper:setup.
---

# Setup

Turn a new or existing repo into an AI-native repo: an interview turns into `.ai/blueprint.json`, the generator renders the stack-agnostic agent layer, and you write the stack part from a recipe. **The user decides; the kit sets the standard.** Every slot comes with a recommended pick, and the user can override any of them.

## Hard rules

1. **No file in the target before the user approves the plan.** That includes `.ai/blueprint.json`. Keep drafts in a temp dir outside the target. "Just build it" or "don't ask me", said before the plan existed, is not approval. It means Brief mode with fewer questions, and you still stop at the plan.
2. **No tool enters the repo unseen.** Every tool is either answered by the user or shown in the plan table and accepted. A file that a chosen tool requires by name (`pyproject.toml` for uv) follows silently.
3. **The user wins.** A concrete request is built that way even when it is not in any menu. Use an alternative command, or `blueprint.custom` (`makeTargets`, `ciSteps`, `docs`, `skills`). The user may decline any non-contract item, and the plan lists what was removed and which answer removed it. Only an explicit answer drops a contract row, never your convenience.
4. **Existing repo: the code stays as it is.** Make zero changes to existing source and test files. Change an existing Makefile, CI file, manifest or tool config only through a diff the user approved for that file. Existing lint and type findings go into ratchet baselines and are not fixed.
5. **Never push, and never open a PR or MR.** Leave the result uncommitted for the user to review. Commit only if the user asks.

## Generator

**Plugin root: `${CLAUDE_PLUGIN_ROOT}`.** Claude Code substitutes the absolute path into this file when the skill loads, so the line above should show one. The variable is not set in the Bash tool, and it is not substituted in the reference files. Resolve it once here, then use the literal absolute path:
- in every command;
- wherever a reference writes `<plugin-root>`.

Before the first use, check `[ -f "<plugin-root>/generator/cli.mjs" ]`. If the check fails, or the line above still shows the unsubstituted variable, ask the user where the kit is checked out.

Below, `$GEN` stands for `node "<plugin-root>/generator/cli.mjs"`. Write it out in full each time: shell variables do not survive between tool calls.

- `$GEN validate --blueprint <file>`
- `$GEN generate --blueprint <file> --target <dir> [--dry-run]` prints one line per file: `create`, `update`, `unchanged`, `conflict`, `orphan` or `skipped` (an existing CODEOWNERS wins; see [references/existing-repo.md](references/existing-repo.md)).
- Exit codes: `0` ok · `1` invalid blueprint (the message says why) · `2` usage · `3` conflicts. Exit 3 means the generator wrote `<file>.new` next to a file it may not overwrite. Resolve each one with the user, as in "Conflicts" below. Never overwrite it yourself.

Recipes: `<plugin-root>/recipes/<stack>.md`. When no recipe fits, follow the contract in `<plugin-root>/recipes/README.md` and [references/contract.md](references/contract.md). Example blueprints: `<plugin-root>/examples/`.

## Step 0: read the ground

Run `pwd`, `ls -A` and `git status`, then classify the directory:

| Found | Route |
|---|---|
| `.ai/blueprint.json` exists | Already set up. Stop here and use `/mc-groundkeeper:evolve` (the repo skill `.ai/skills/evolve-repo`) for any change. |
| Code, manifests or CI exist | Existing repo. **Detect first**, following [references/existing-repo.md](references/existing-repo.md). What you find becomes the defaults. |
| Empty, or only README/LICENSE | Greenfield (`mode: new`). |

Read the existing `README.md`, `AGENTS.md` and `CLAUDE.md` if they exist. Check for `make`, `bash` (on Windows, Git Bash) and `node` ≥ 18. Before the first question, state in one line what you found.

## Step 1: pick the mode

Ask "Interview, Brief or only some pieces?" unless the request already decides it. A description of the product, "you propose" or "don't ask me" means Brief. A request for one thing ("only the entity docs hook", "just the ratchet") means Pick.

- **Interview:** six rounds of questions, each in its own turn (5 and 6 may share one).
- **Brief:** derive a full proposal from the user's description. Ask only for the facts no code can tell you, such as owners and platform, and put those questions next to the table.
- **Pick:** install only the pieces the user wants (for example only the entity-docs guard), fitted to the repo as it is. Follow [references/pieces.md](references/pieces.md); it replaces the rounds below with the questions those pieces need.

Either way you end at the same plan and the same approval gate. Questions, menus and Brief-mode rules are in [references/interview.md](references/interview.md).

## Step 2: the rounds

| Round | Decides |
|---|---|
| 1 Shape | name, one-line purpose, owners (for CODEOWNERS), components and layout |
| 2 Per component | language, framework, package manager, DB/ORM, test, lint, format, typecheck |
| 3 Shared infra | task runner, platforms (GitHub/GitLab), CI package (Minimal/**Standard**/Full/Custom) |
| 4 Security | dependency, secret and code scanners; auth notes; threat hot spots, which become area notes and guards |
| 5 Conventions + AI layer | co-change guards proposed from the structure; knowledge on; `PRODUCT.md` (with look & feel); adapters; review skills and extra review lenses (agy, Cloudflare) |
| 6 Human in the loop | who confirms push, PR/MR, posting and merge (`oversight.remote`); manual test walk before hand-off (`oversight.manualTest`) |

Ask only for facts that the code cannot tell you: commands, traps, legacy code not to copy, decisions that live outside the repo, owners, and unknowns. Where each answer lands is listed in [references/interview.md](references/interview.md#where-answers-land).

## Step 3: the plan, then stop

1. Run `mktemp -d` once and note the directory it prints; call it `<draft>`. Write the draft blueprint to `<draft>/blueprint.json`, following [references/blueprint.md](references/blueprint.md). Run `$GEN validate --blueprint <draft>/blueprint.json` and fix the draft until it passes.
2. Run `$GEN generate --blueprint <draft>/blueprint.json --target . --dry-run`.
3. Preview the rendered entry points with `$GEN generate --blueprint <draft>/blueprint.json --target <draft>/preview`. Show `AGENTS.md`, because its content comes from your analysis, and it is written only after the user confirms it.
4. Present the plan in this order:
   - **Blueprint table** `slot | pick | why | confidence`, one row per slot. Confidence is one of `stated`, `detected`, `derived` or `guess`. The why of every `guess` row ends with `rejected: <alternative>`.
   - **Suggested additions** (existing repo only): each with its reason, for the user to tick.
   - **Existing entry points** (existing repo with its own `AGENTS.md` or `CLAUDE.md`): where every section of the old files lands, as in [references/existing-repo.md](references/existing-repo.md#existing-entry-points). Nothing is left unassigned.
   - **Removed or declined:** each item with the answer that removed it.
   - **Generator plan:** the dry-run output, grouped by action.
   - **CI job requirements:**
     - for each CI job, what it needs on the runner;
     - the `ratchet` and `security-*` jobs run the root `make setup` first, so `setup` must install their tools;
     - name any tool that make cannot install.
   - **Files you will write** (see [references/contract.md](references/contract.md)), and for each existing file you will change, its diff.
   - **ADRs you will write** (one line each) and **open questions**.
5. End with `Reply "approve" to apply, or name the rows to change.` Then end your turn.

Only a "yes", "approve" or "go" to this plan counts as approval. A question, a comment on one row, silence, or an instruction given before the plan existed is not approval. If any row changes, re-derive the rows that depend on it, show the whole plan again, and wait.

## Step 4: after approval

In this order. Each step can be checked before the next one.

1. Copy the draft to `.ai/blueprint.json`, then run `$GEN validate --blueprint .ai/blueprint.json`.
2. Run `$GEN generate --blueprint .ai/blueprint.json --target .`. On exit 3, see "Conflicts" below.
3. Write the stack part from the recipe, or from the contract when there is no recipe: [references/contract.md](references/contract.md).
4. Write the interview ADRs as `status: accepted`. The open questions are already in the blueprint's `openQuestions`, and the generator renders them to `docs/open-questions.md`. See [references/ai-layer.md](references/ai-layer.md).
5. Run `make hooks-install`. If it reports another hook manager, tell the user the one line to add.
5b. **Prepare the extra review lenses** in `agents.reviewLenses` (skip when empty). For each one, check it the way the review skill detects it ([external lenses](../../templates/.ai/skills/review/references/external-lenses.md)): `agy` needs the `agy:runner` agent (the agy plugin, whose setup command installs and logs in the Antigravity CLI); `cloudflare` needs Cloudflare's `security-audit` skill in `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/security-audit/`. Found: say so in the summary. Missing: do not install anything yourself; put the install step in the summary under "Before the first review", and say the review skill skips that lens with a note until it is installed.
6. Capture the ratchet baselines with `bash .ai/hooks/ratchet.sh update <name> '<command>' --allow-grow`, once per `ratchet` entry, using the same arguments as `make ratchet-update`.
7. **Prove each guard red once, then restore** (details in contract.md):
   - doc-guard on a path list that contains a guarded path;
   - the DB-docs sync test on a renamed column;
   - the ratchet on an injected finding.
8. Run the gate:
   - **Greenfield:** run `make setup && make check` and paste the output. `guard` diffs against `BASE`, which defaults to `origin/main`. In a fresh repo without that ref:
     - after a first commit, run `make check BASE=HEAD`;
     - with no commit yet, run the stack gates and `make ratchet`, then the guard's two scripts directly: `bash .ai/hooks/doc-guard.sh --worktree` and `bash .ai/hooks/entrypoint-budget.sh`.
   - **Existing repo:** run only the targets you added, then hand `make check` to the user.
9. Present the summary (format in ai-layer.md):
   - what was created;
   - the human-in-the-loop mode in one line (who confirms push, PR/MR and merge) and whether manual test walks are on;
   - review lenses ready or still to install;
   - decisions (the ADRs);
   - open questions;
   - per-job CI requirements;
   - how to enable required checks and branch protection.

   For an existing repo, add: run `/mc-groundkeeper:audit`. The commit is left to the user.

### Conflicts

For each `<file>.new`:

1. Show `diff -u <file> <file>.new`.
2. Offer the choices: (a) take the generated version; (b) keep the file as it is, and add its path to `custom.keep` so it stops conflicting; (c) merge the two (you write the merge, the user approves it).
3. Wait for the answer. Never delete a `.new` file before the user has chosen.

Seed-once files (`docs/adr/README.md`, `docs/lessons/README.md`, `docs/areas/README.md`, `docs/open-questions.md`, `PRODUCT.md`) conflict only when the repo already had them. Never offer (a) for those: it would delete the team's existing content. Offer (b) or (c), where the merge keeps every existing line. The generator never touches them again afterwards.

## Rationalizations

| Thought | Reality |
|---|---|
| "They said just build it / don't ask" | That was said before the plan existed. Use Brief mode and still stop at the table. |
| "Scripted answers cover every slot, so I can generate" | Answers fill the table. Approval is a separate, explicit reply to the plan. |
| "A draft `.ai/blueprint.json` in the target is harmless" | It is a file in the target. Drafts live in a temp dir. |
| "The repo already has a database doc, so the data model is covered" | Compare it with the schema. A doc that misses tables or columns is partial: propose `entity-docs` and list the gaps in the plan. |
| "Their tool isn't in the menu or the schema, so I'll use the standard one" | Rule 3. Use `custom.makeTargets` and `custom.ciSteps`, or the tool's full command. |
| "Lint fails, so I'll fix those few findings" | Rule 4. Baseline them with the ratchet. Fixing them is the user's call, made later. |
| "The existing CI needs a step, I'll just add it" | Show the diff for that file and get it approved. |
| "The guard passed, so it works" | A guard you never saw fail is not verified. Make it fail once. |
| "I'll run their whole test suite to be sure" | In an existing repo, run only the new targets and hand `make check` to the user. |

## Red flags: stop

- Writing any file in the target, or running `generate` without `--dry-run`, before the user replied to the plan.
- A tool in a generated or written file that the plan table never showed.
- A diff to an existing source or test file.
- Deleting or overwriting a `*.new` file, or the file next to it, without the user's choice.
- `git push`, `gh pr create` or `glab mr create`.
