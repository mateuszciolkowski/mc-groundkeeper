# Blueprint

The schema is `<plugin-root>/generator/schema/blueprint.schema.json`, and `$GEN validate` is the authority. Examples are in `<plugin-root>/examples/`: `greenfield.blueprint.json` and `existing.blueprint.json`.

## Fields

| Field | From |
|---|---|
| `schemaVersion: 1`, `kitVersion` | kit (`0.1.0`) |
| `mode` | `new` for greenfield, `existing` when code was there |
| `project.name`, `.purpose`, `.owners[]` | round 1 (owners feed CODEOWNERS; at least one) |
| `project.baseBranch` | the branch PRs/MRs target when it is not `main` (`dev`, `develop`). Sets `BASE` in `agent.mk` (`origin/<baseBranch>`) and adds the branch rule to `AGENTS.md`. Omit for `main` |
| `platforms[]` | `github` and/or `gitlab` |
| `taskRunner` | `{ "kind": "make" }`, or `{ "kind": "other", "delegate": "npm run" }` to keep an existing runner |
| `components[]` | round 2: `name`, `path` (`.` for a single root component), `language`, `framework`, `packageManager`, `tools.{test,lint,typecheck,format}` (full commands, `""` when none; optional `tools.build`), optional `db.{engine,orm}`, `security`, `dependencyPatterns`, `ratchet`, `conventions`. With `mode: existing` and make, the component guide lists a `make -C <path> <target>` line only for the tools that are set |
| `components[].conventions[]` | one-line facts about the component that no tool config reveals (layering, runtime version, state pattern); appended to its `AGENTS.md` |
| `components[].security.{deps,secrets,code}` | round 4: a known tool name (`deps`: pip-audit, npm-audit, pnpm-audit, govulncheck, cargo-audit, bundler-audit · `secrets`: gitleaks, trufflehog · `code`: semgrep), or any full command containing a space |
| `components[].ratchet[]` | `{ name, command }`: a command printing `path:line[:col]: message` per finding (recipes have them). Required for an existing repo whose lint or typecheck fails today |
| `components[].dependencyPatterns[]` | regexes for install commands (recipes), used by the dependency-scan hook |
| `ci.package` | `minimal` · `standard` · `full` · `custom` (+ `items[]`) |
| `ci.gitlabImage` | GitLab only. The image for the `ratchet` and `security-*` jobs; it must carry the runtimes that `make setup` needs. One stack: the recipe's CI-job image (for example `ghcr.io/astral-sh/uv:…`, `node:24-trixie`). Several stacks: propose one image that covers all of them as a plan row the user approves. Default `buildpack-deps:bookworm` has no node, uv, go or pipx. |
| `agents.adapters[]` | `gemini`, `cursor` |
| `agents.skills[]` | optional repo skills: `review` (multi-lens code review of local changes or a PR/MR, with the read-only `review-lens` agent in `.claude/agents/`), `address-review` (triage and fix review findings). Omit or `[]` for none |
| `agents.reviewLenses[]` | round 5, only with review: `agy` (Gemini via the Antigravity CLI; sends code to Google), `cloudflare` (Cloudflare's security audit; separate billed session, 10 USD cap). Rendered to `review.lenses` in `.ai/config.json`; the review skill runs them without asking again. Omit or `[]` for none |
| `pieces[]` | Pick mode only ([pieces.md](pieces.md)): `instructions`, `doc-guard`, `entity-docs`, `knowledge`, `ratchet`, `commit-checks`, `push-guard`, `finish-task`, `ci`. **Omit the key for the full setup.** `entity-docs` needs a component with `db` and brings `doc-guard`; without `knowledge`, `knowledge.enabled` is false |
| `oversight.remote` | round 6: `ask` (default, recommended: push, PR/MR, posting and merge wait for the user) · `auto` (no confirmations; guards and hook-bypass denies stay). Shapes `.claude/settings.json`, the push-guard hook, `AGENTS.md` and finish-task |
| `oversight.manualTest` | round 6: default `true`: finish-task walks the manual test steps it can and reports what it saw |
| `guards.coChange[]` | `{ glob, doc }` from round 5 |
| `knowledge.enabled` | default `true` |
| `openQuestions[]` | `{ question, why, howToFind, interim }`, rendered to `docs/open-questions.md` as OQ-1, OQ-2… |
| `product` | `platform`, `users`, `scope[]`, `nonGoals[]`, `lookAndFeel.{tone,tokens[],typography,components[],never[]}`. **Omit the key when the user declines `PRODUCT.md`**: no PRODUCT.md and no product-guard skill are rendered |
| `custom.makeTargets[]` | `{ name, command, description? }`: one-line command; name matches `^[a-z][a-z0-9-]*$` and is not a built-in agent target |
| `custom.ciSteps[]` | `{ name, command }`: run in the agent-layer CI |
| `custom.docs[]`, `custom.skills[]` | extra docs (`path`, `title`, `purpose`) and repo skills (`name`, `description`) |
| `custom.rules[]` | project rules that hold for every task, one line each; rendered first under "Rules that are easy to break" in the root `AGENTS.md` (budget: 80 lines) |
| `custom.hooks[]` | `{ event, matcher?, command, timeout?, description? }`: Claude Code hooks the repo already has or wants. Rendered into `.claude/settings.json`, in the kit's group for the same event and matcher or in a group of their own; `command` is used as written; `description` is listed in `CLAUDE.md` |
| `custom.keep[]` | paths of generated files the repo keeps its own version of (`docs/README.md`). The generator reports them as `skipped` and never writes or proposes them |

## User-named tools

Example: the user wants the `typos` spell checker in CI and as a make target.

```json
"custom": {
  "makeTargets": [{ "name": "spellcheck", "command": "typos .", "description": "spell check (typos)" }],
  "ciSteps": [{ "name": "spellcheck", "command": "typos ." }]
}
```

The plan table shows `spellcheck | typos . | your requirement | stated`. A `ciSteps` command runs on a bare runner, inside a generated CI file that is never hand-edited. It must therefore bring its own tool, for example `uvx typos .` or `npx --yes <tool>`. If it can't, the plan names the tool as a runner requirement. When a tool replaces a standard slot, such as a different linter, put its full command in `tools.lint` instead.

## Validation loop

Write the draft to the temp dir, then run `$GEN validate --blueprint "$D/blueprint.json"`. Exit 1 prints one line per error with its JSON path. Fix the draft and repeat until the exit code is 0. Never weaken a user's answer to get past validation. If the schema cannot express it, use `custom`, and if `custom` cannot express it either, it becomes an agent-written file listed in the plan.
