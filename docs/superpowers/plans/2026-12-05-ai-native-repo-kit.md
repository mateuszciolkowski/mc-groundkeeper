# AI-native repo kit — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an open-source Claude Code plugin that interviews the user, records approved decisions in `.ai/blueprint.json`, generates a self-guarding, knowledge-accumulating agent layer deterministically, and lets the agent write the stack-specific part from recipes.

**Architecture:** Plugin skills (`setup`, `audit`) run the conversation and write the blueprint. A zero-dependency Node generator renders `templates/` (a mirror of the target repo's stack-agnostic files) into the target, tracking hashes in `.ai/manifest.json` so user edits are never overwritten. All runtime behaviour in the target repo (guards, ratchet, knowledge, decisions) lives in static bash scripts that read rendered config files, so they are testable directly and run for any agent.

**Tech Stack:** Node ≥ 18 (stdlib only, `node:test`), bash 3.2-compatible scripts + git, Markdown skills, GitHub Actions + GitLab CI YAML.

**Spec:** `docs/superpowers/specs/2026-12-05-ai-native-repo-design.md` — §15 (evidence-based amendments) overrides earlier sections where they conflict.

## Global Constraints

- Generator: Node ≥ 18, **zero runtime dependencies**, ES modules (`.mjs`).
- Target-repo scripts: bash + git only, **bash 3.2 compatible** (macOS `/bin/bash`): no associative arrays, no `mapfile`, no `${var,,}`. No `jq`, no Python, no Node in target-repo scripts.
- Generator never overwrites a file whose on-disk hash differs from `.ai/manifest.json`, nor any pre-existing file it did not write; it writes `<file>.new` and reports `conflict`.
- Generated artifacts are English. Project docs are English.
- **Privacy (hard):** nothing from the two private reference repositories — no names, domain terms, data, decisions, doc content. Examples use the fictional domain **"Tiny Library" (book lending app)**. The orchestrator runs a leak scan before every merge to the main branch (Task 17).
- Push and opening PR/MR always need explicit user confirmation: generated `permissions.ask` contains `Bash(git push *)`, `Bash(gh pr create *)`, `Bash(glab mr create *)`, plus the `push-guard.sh` PreToolUse hook (prefix rules miss `git -C . push`, absolute paths, `bash -c`).
- Generated `.claude/settings.json` additionally: `ask` for `Edit(.github/workflows/**)`, `Edit(.gitlab-ci.yml)`, `Edit(.gitlab/ci/**)`; `deny` for `Read(./.env*)`, `Read(./secrets/**)`, `Read(./**/*.pem)`. It must **never** contain the keys `enableAllProjectMcpServers`, `enabledMcpjsonServers`, `env`, `apiKeyHelper`, `defaultMode: bypassPermissions`. No committed `.mcp.json`.
- Hooks: `type: "command"` only; commands are `bash "${CLAUDE_PROJECT_DIR}/.ai/hooks/<script>"`; JSON output always inside `hookSpecificOutput` with `hookEventName`; side-effect-free at SessionStart.
- Ratchet baselines: TSV, one sorted line `path<TAB>rule-and-message`; growth needs the PR/MR label `ratchet-approved`.
- Unicode guard: fail on U+E0000–U+E007F, U+200B–U+200F, U+202A–U+202E, U+2060–U+2064, U+2066–U+2069, U+FEFF.
- GitHub workflows: top-level `permissions: contents: read`, third-party actions pinned by full commit SHA (with version comment), `pull_request` never `pull_request_target`, no `${{ github.event.* }}` inside `run:`, no `continue-on-error`.
- Skill front matter: only `name` and `description` (agentskills.io); SKILL.md < 500 lines.
- Override trailer: `Docs-Unchanged: <reason>`; reason ≥ 30 chars and not in deny-list `n/a, na, none, no change, no changes, trivial, minor, docs ok, not needed, skip` (case-insensitive, trimmed).
- ADR/lesson front matter: `paths: [glob, glob]` (inline list) and `status: accepted|superseded|deprecated` (ADR) — status lives **only** in front matter. **No proposed/accept workflow** (user decision 2026-12-05): the agent works with ADRs continuously, writes them as `accepted` when a decision is made, and presents every decision made during the task in the PR/MR (`## Decisions made`). The human objects in review if needed.
- Package installs are **not** gated by `ask` (autopilot); compensated by `dependency-scan.sh` (when a scanner is chosen) and by `finish-task` listing every new dependency under `## New dependencies` for review.
- CI packages: `minimal` = lint, typecheck, test, build · `standard` = minimal + security-deps, security-secrets, security-code, guard, ratchet, commit-format, pr-check · `full` = standard + deps-bot, release, container-image · `custom` = explicit `items`.
- No deploy/CD anything. Platforms: GitHub and GitLab only.
- Tests during tasks: run only the task's own test files. The full `make check` of this project runs only with the user's permission, as `rtk proxy make check`.
- Commits: conventional commits, no AI attribution lines.

## Review Focus

1. `git commit -a` / `git commit <paths>` via the Claude hook: nothing is staged yet, so the guard must evaluate the files that *will* be committed → test in Task 8.
2. Paths with spaces in guards, ratchet output and knowledge globs must not split or mis-match → test in Task 5.
3. Existing repo already using `core.hooksPath` / husky / pre-commit framework: hook installer must not clobber it, must say what to add → test in Task 5.
4. Generator re-run after a feature is removed from the blueprint: previously generated file is left in place and reported `orphan`, never deleted → test in Task 3.
5. CI shallow clone / missing base ref: range-based scripts fail loudly with a clear message, never pass silently → test in Task 5 and Task 9.

---

## File structure (end state)

```
.claude-plugin/plugin.json, marketplace.json
commands/setup.md, audit.md, evolve.md
skills/setup/SKILL.md + references/{interview.md,contract.md,existing-repo.md,blueprint.md,ai-layer.md}
skills/setup/evals/evals.json
skills/audit/SKILL.md + evals/evals.json
generator/cli.mjs
generator/lib/{schema.mjs,blueprint.mjs,render.mjs,manifest.mjs,apply.mjs,catalog.mjs,conditions.mjs}
generator/schema/blueprint.schema.json
templates/                  mirror of target-repo paths; *.tmpl rendered, others copied verbatim
recipes/{python-uv.md,typescript-pnpm-vite-react.md,node-backend.md,go.md}
examples/{greenfield.blueprint.json,existing.blueprint.json,self.blueprint.json}
tests/generator/*.test.mjs  tests/scripts/{lib.sh,run.sh,test_*.sh}  tests/e2e/{run.sh,greenfield.sh,existing.sh}
docs/  README.md LICENSE CONTRIBUTING.md CHANGELOG.md SECURITY.md Makefile .github/
```

---

### Task 0: Repo hygiene and project skeleton

**Files:**
- Delete: `reference/`, `skill/` (empty)
- Modify: `.gitignore` (add `notes/`, `node_modules/`, `.DS_Store`, `*.new`)
- Untrack: `notes/pytania.md` (`git rm --cached`; file stays locally — it holds private working notes)
- Create: `LICENSE` (MIT, holder: "ai-native-repo contributors"), `Makefile`, `.editorconfig`, `tests/scripts/lib.sh`, `tests/scripts/run.sh`, `tests/scripts/test_lib.sh`
- Modify: `README.md` (one-paragraph placeholder in English: what it is, status "pre-alpha")

**Interfaces:**
- Produces (`tests/scripts/lib.sh`, sourced by every bash test):
  - `KIT_ROOT` — repo root
  - `mk_repo` → creates temp git repo (user.name/email set, `init.defaultBranch=main`), copies `templates/.ai/hooks` into it, `cd`s there, echoes path; registers cleanup trap
  - `assert_eq <expected> <actual> <msg>`, `assert_contains <haystack> <needle> <msg>`, `assert_exit <code> <msg> -- <cmd...>`
  - `pass`/`fail` counters; `finish` prints summary and exits non-zero on any failure
- Produces (`Makefile`): targets `test-generator` (`node --test tests/generator/*.test.mjs`), `test-scripts` (`bash tests/scripts/run.sh`), `test-e2e` (`bash tests/e2e/run.sh`), `check` (all three; Task 12a adds `lint-skills` to it), `help`.

- [ ] **Step 1:** Write `tests/scripts/test_lib.sh` asserting: `assert_eq a a` passes; `assert_exit 1 x -- false` passes; `mk_repo` yields a dir where `git rev-parse --is-inside-work-tree` prints `true`.
- [ ] **Step 2:** Run `bash tests/scripts/test_lib.sh` → FAIL (lib missing).
- [ ] **Step 3:** Implement `lib.sh`, `run.sh` (runs every `tests/scripts/test_*.sh`, aggregates exit codes), Makefile, hygiene changes.
- [ ] **Step 4:** Run `bash tests/scripts/test_lib.sh` → PASS.
- [ ] **Step 5:** Commit `chore: project skeleton, test harness, untrack private notes`.

---

### Task 1: Blueprint schema, validator, loader

**Files:**
- Create: `generator/lib/schema.mjs`, `generator/schema/blueprint.schema.json`, `generator/lib/blueprint.mjs`, `examples/greenfield.blueprint.json`, `examples/existing.blueprint.json`
- Test: `tests/generator/blueprint.test.mjs`

**Interfaces:**
- Produces:
  - `validate(schema: object, value: unknown) -> string[]` — JSON-Schema subset: `type` (object, array, string, boolean, integer), `required`, `properties`, `additionalProperties: false`, `enum`, `items`, `minLength`, `minItems`. Errors as `"<json.path>: <message>"`.
  - `loadBlueprint(path: string) -> Blueprint` — parse, validate, apply defaults; throws `BlueprintError` (`.errors: string[]`).
  - `resolveCiItems(ci: {package, items?}) -> string[]` — per Global Constraints package table; `custom` returns `items` as given.
  - `CI_ITEMS` constant: the 14 item ids from Global Constraints.
- Blueprint v1 shape (schema must encode exactly this):

```json
{
  "schemaVersion": 1,
  "kitVersion": "0.1.0",
  "mode": "new | existing",
  "project": { "name": "string", "purpose": "string" },
  "platforms": ["github", "gitlab"],
  "taskRunner": { "kind": "make | other", "delegate": "string (e.g. 'npm run'), only when kind=other" },
  "components": [{
    "name": "string", "path": "string", "language": "string", "framework": "string",
    "packageManager": "string",
    "db": { "engine": "string", "orm": "string" },
    "tools": { "test": "string", "lint": "string", "typecheck": "string", "format": "string" },
    "security": { "deps": "string", "secrets": "string", "code": "string" },
    "dependencyPatterns": ["regex matched against Bash commands that change deps"],
    "ratchet": [{ "name": "string", "command": "string" }]
  }],
  "ci": { "package": "minimal | standard | full | custom", "items": ["ci item ids"] },
  "agents": { "adapters": ["gemini", "cursor"] },
  "guards": { "coChange": [{ "glob": "string", "doc": "string" }] },
  "knowledge": { "enabled": true },
  "product": {
    "platform": "string", "users": "string", "scope": ["string"], "nonGoals": ["string"],
    "lookAndFeel": { "tone": "string", "tokens": ["string"], "typography": "string",
                      "components": ["string"], "never": ["string"] }
  },
  "custom": {
    "makeTargets": [{ "name": "string", "command": "string", "description": "string" }],
    "ciSteps": [{ "name": "string", "command": "string" }],
    "docs": [{ "path": "string", "title": "string", "purpose": "string" }],
    "skills": [{ "name": "string", "description": "string" }]
  }
}
```
Optional: `db`, `security.*`, `ratchet`, `dependencyPatterns`, `agents`, `product`, `custom`, `ci.items` (required iff `package=custom`), `taskRunner.delegate`. Defaults: `knowledge.enabled=true`, `agents.adapters=[]`, `guards.coChange=[]`, `custom.*=[]`.
- Examples use the Tiny Library domain: greenfield = `backend` (Python, uv, FastAPI, Postgres/SQLAlchemy) + `frontend` (TypeScript, pnpm, Vite/React), both platforms, `standard`; existing = single `app` component, `taskRunner.kind=other`, `delegate: "npm run"`, `minimal`, one coChange rule.

- [ ] **Step 1: Failing tests** — `blueprint.test.mjs`:
  - `loads greenfield example` → `loadBlueprint(...).project.name === "tiny-library"`, `knowledge.enabled === true`.
  - `rejects unknown mode` → throws, `errors` contains `"mode: must be one of new, existing"`.
  - `rejects extra property` → `{...valid, foo: 1}` errors contain `": unknown property foo"`.
  - `custom package requires items` → error mentioning `ci.items`.
  - `resolveCiItems standard` deep-equals `["lint","typecheck","test","build","security-deps","security-secrets","security-code","guard","ratchet","commit-format","pr-check"]`.
  - `resolveCiItems full` includes `deps-bot`, `release`, `container-image` and not `deploy`.
- [ ] **Step 2:** `node --test tests/generator/blueprint.test.mjs` → FAIL.
- [ ] **Step 3:** Implement `schema.mjs`, schema JSON, `blueprint.mjs`, examples.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat(generator): blueprint schema, validator and loader`.

---

### Task 2: Template renderer

**Files:**
- Create: `generator/lib/render.mjs`
- Test: `tests/generator/render.test.mjs`

**Interfaces:**
- Produces: `render(template: string, ctx: object) -> string`. Syntax: `{{a.b}}` (missing → throw `RenderError` naming the path — no silent blanks), `{{#if a.b}}…{{else}}…{{/if}}` (falsy: undefined, null, false, "", empty array), `{{#each a.list}}…{{/each}}` with `{{this}}` / `{{this.x}}` / `{{@index}}`, nesting allowed. No HTML escaping.

- [ ] **Step 1: Failing tests:** `render("Hi {{p.name}}", {p:{name:"x"}}) === "Hi x"`; missing path throws with message containing `p.nope`; `#if` on `[]` takes else-branch; `#each` over `[{n:"a"},{n:"b"}]` with `{{this.n}}-` → `"a-b-"`; nested each inside if works; a template with a stray `{{` and no closer throws.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (tokeniser + recursive evaluator).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(generator): minimal template renderer`.

---

### Task 3: Manifest and apply plan

**Files:**
- Create: `generator/lib/manifest.mjs`, `generator/lib/apply.mjs`
- Test: `tests/generator/apply.test.mjs`

**Interfaces:**
- Produces:
  - `hash(content: string|Buffer) -> string` (sha256 hex)
  - `readManifest(targetDir) -> {version: 1, files: Record<string,string>}` (missing file → empty)
  - `writeManifest(targetDir, manifest)` → `.ai/manifest.json`, keys sorted
  - `planFiles(targetDir, outputs: Output[], manifest) -> PlanEntry[]`
    - `Output = {dest: string, content?: string, mode?: number, symlink?: string}`
    - `PlanEntry = {action: "create"|"update"|"unchanged"|"conflict"|"orphan", dest}`
    - rules: absent → `create`; on disk == new content → `unchanged`; on disk hash == manifest hash → `update`; otherwise (user-modified, or pre-existing and not in manifest) → `conflict`; manifest entry with no output → `orphan`.
  - `applyPlan(targetDir, outputs, plan, manifest, {dryRun}) -> {manifest, conflicts: string[]}` — writes create/update (mkdir -p, chmod for `mode`, symlink when `symlink`), writes `<dest>.new` for conflicts, never deletes orphans, records hashes of written files only.

- [ ] **Step 1: Failing tests** (temp dirs via `fs.mkdtempSync`):
  - `creates new files and records hashes`.
  - `second run is unchanged` (idempotency: all entries `unchanged`, no writes — compare mtimes).
  - `user-modified generated file → conflict, original kept, .new written`.
  - `pre-existing unmanaged file → conflict` (existing-repo mode).
  - `removed output → orphan, file still on disk` (Review Focus 4).
  - `symlink output creates relative symlink` (`fs.readlinkSync` equals `../../.ai/skills/x`).
  - `dryRun writes nothing`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(generator): manifest-tracked apply with conflict detection`.

---

### Task 4: Catalog, conditions and CLI

**Files:**
- Create: `generator/lib/catalog.mjs`, `generator/lib/conditions.mjs`, `generator/cli.mjs`, `templates/.ai/config.json.tmpl` (first real template, to exercise the pipeline)
- Test: `tests/generator/cli.test.mjs`, `tests/generator/__snapshots__/` (golden outputs)

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `conditions.mjs` exports `CONDITIONS: Record<templateRelPath, (bp) => boolean>`; templates without an entry are always included. Later tasks **add entries here** for their templates.
  - `buildContext(bp) -> object` — `bp` plus derived: `ciItems` (resolved), `has.<item>` booleans for every CI item, `has.github`, `has.gitlab`, `has.db`, `has.product`, `has.ratchet`, `has.securityDeps`, `isExisting`, `components` with `hasDb` each, `allDependencyPatterns`, `allRatchet`.
  - `buildOutputs(bp, templatesDir) -> Output[]` — walk `templatesDir`, filter by conditions, render `*.tmpl` (strip suffix), copy others verbatim, keep exec bit for `*.sh` and `templates/.ai/hooks/git/*` (mode `0o755`); a path segment `__each_component__` expands once per component with `component` in ctx and the segment replaced by `component.path` (component path `.` ⇒ file skipped, root files cover it); add `.claude/skills/<name>` and `.agents/skills/<name>` symlinks for every dir in `templates/.ai/skills/` that survives conditions.
  - CLI: `node generator/cli.mjs validate --blueprint <f>` (exit 0 / 1 with errors), `node generator/cli.mjs generate --blueprint <f> --target <dir> [--dry-run]` → prints one line per plan entry `"<action> <dest>"`, writes manifest, exit `0` (no conflicts) or `3` (conflicts present).
  - `.ai/config.json` shape: `{ "version":1, "paths": { "agents":"AGENTS.md","product":"PRODUCT.md","architecture":"docs/ARCHITECTURE.md","decisions":"docs/adr","lessons":"docs/lessons","areas":"docs/areas","skills":".ai/skills","knowledgeIndex":".ai/knowledge-index.txt" }, "readingOrder": ["AGENTS.md","PRODUCT.md","docs/ARCHITECTURE.md","docs/adr/README.md"] }` (`product` and its reading-order entry only when `has.product`).
  - Snapshot helper: test compares generated tree for each `examples/*.blueprint.json` to `__snapshots__/<example>/`; `UPDATE_SNAPSHOTS=1` rewrites them. Every later template task refreshes snapshots and reviews the diff.

- [ ] **Step 1: Failing tests:** `validate` on bad file exits 1 printing `mode:`; `generate --dry-run` prints `create .ai/config.json` and writes nothing; real `generate` then second `generate` prints only `unchanged` lines; `__each_component__` expands to one file per component (use a test-only templates dir); snapshot test for both examples.
- [ ] **Step 2:** Run `node --test tests/generator/cli.test.mjs` → FAIL. **Step 3:** Implement. **Step 4:** PASS (create snapshots with `UPDATE_SNAPSHOTS=1`, inspect, rerun without).
- [ ] **Step 5:** Commit `feat(generator): template catalog, conditions and CLI`.

---

### Task 5: Shared script lib, doc-guard, git hooks, commit format

**Files:**
- Create: `templates/.ai/hooks/unicode-guard.sh`, `templates/.ai/hooks/lib.sh`, `templates/.ai/hooks/doc-guard.sh`, `templates/.ai/hooks/commit-format.sh`, `templates/.ai/hooks/install-git-hooks.sh`, `templates/.ai/hooks/git/commit-msg`, `templates/.ai/guards.txt.tmpl`
- Modify: `generator/lib/conditions.mjs` (none needed — always included)
- Test: `tests/scripts/test_doc_guard.sh`, `tests/scripts/test_commit_format.sh`, `tests/scripts/test_install_git_hooks.sh`

**Interfaces:**
- `lib.sh` (sourced): `repo_root`, `die <msg>` (stderr, exit 1), `glob_match <path> <glob>` (bash `[[ == ]]` pattern; `**` behaves like `*`, matches across `/`), `changed_files_staged`, `changed_files_worktree` (staged + unstaged vs `HEAD`, works with no `HEAD`), `changed_files_range <base> <head>` (dies with `"base ref <x> not found — fetch full history (fetch-depth: 0 / GIT_DEPTH: 0)"` if missing), `json_field <name>` (reads stdin JSON, extracts first string value of key; handles `\"` and `\\`; `# ponytail: regex JSON field extraction, swap for a real parser if hook payloads get nested`), `valid_override_reason <text>` (rules from Global Constraints; exit 0/1).
- `guards.txt` format: one rule per line `<glob> -> <doc>`; `#` comments; blank lines ignored; doc may be a file or a directory (dir ⇒ any file under it counts). Rendered from `guards.coChange` plus, when `has.product`, the default UI rule `<frontend component path>/** -> PRODUCT.md` for components whose `framework` is a UI framework (implementer: list `react, vue, svelte, angular, solid, next, nuxt, astro`).
- `doc-guard.sh` modes (exactly one): `--staged`, `--worktree`, `--range <base> <head>`, `--files <file-with-paths>`; optional override source `--msg-file <f>` | `--msg-text <s>` (range mode reads all commit messages in range). Exit `0` ok, `1` violations, `2` override present but reason invalid. Output per violation: `doc-guard: <changed file> matches '<glob>' → update <doc> (or add a 'Docs-Unchanged: <reason>' trailer explaining why <doc> is still accurate)`.
- `commit-format.sh <msg-file>` or `--range <base> <head>`: Conventional Commits regex `^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9._/-]+\))?!?: .+`; merge and revert-generated messages pass.
- `unicode-guard.sh [--staged | --range <base> <head> | <files...>]` → scans `AGENTS.md`, `CLAUDE.md`, `**/AGENTS.md`, `**/CLAUDE.md`, `PRODUCT.md`, `.claude/**`, `.ai/**`, `docs/**/*.md` (restricted to changed files in staged/range mode) for the code points in Global Constraints; prints `unicode-guard: <file>:<line>: U+XXXX`; exit 1 on any hit. Implement with `LC_ALL=C grep -n` and literal UTF-8 byte-sequence patterns built with `$'\x..'` (BSD/macOS grep has no `-P`): e.g. tag chars = prefixes `$'\xf3\xa0\x80'` and `$'\xf3\xa0\x81'`; bash 3.2 safe.
- `git/commit-msg`: runs `commit-format.sh "$1"`, `unicode-guard.sh --staged`, then `doc-guard.sh --staged --msg-file "$1"`.
- `install-git-hooks.sh`: if `core.hooksPath` unset and no `.husky/` and no `.pre-commit-config.yaml` → `git config core.hooksPath .ai/hooks/git`, print `installed`; otherwise change nothing, exit 0, print `existing hook manager detected (<which>): add '.ai/hooks/git/commit-msg "$1"' to your commit-msg hook`.

- [ ] **Step 1: Failing tests** (`test_doc_guard.sh`, each in `mk_repo`):
  - rule `src/** -> docs/api.md`; stage `src/a.py` only → `--staged` exit 1, output contains `update docs/api.md`.
  - stage `src/a.py` + `docs/api.md` → exit 0.
  - doc rule is dir `docs/contracts` and staged `docs/contracts/x.md` → exit 0.
  - `--msg-text "feat: x\n\nDocs-Unchanged: renamed a private helper inside src/a.py, public API unchanged"` → exit 0.
  - `--msg-text "…Docs-Unchanged: n/a"` → exit 2; reason of 10 chars → exit 2.
  - file `src/my file.py` (space) → violation line contains `src/my file.py` exactly once (Review Focus 2).
  - empty repo (no commits) staged file → works (no `HEAD` error).
  - `--range deadbeef HEAD` → exit 1 with `fetch full history` (Review Focus 5).
  - `test_commit_format.sh`: `feat(api): add x` ok; `added stuff` exit 1; `Merge branch 'x'` ok.
  - `test_unicode_guard.sh`: file with U+200B in `AGENTS.md` → exit 1 naming line; U+E0041 tag char in `.ai/guards.txt` → exit 1; plain Polish text with diacritics (`zażółć`) → exit 0.
  - `test_install_git_hooks.sh`: clean repo → hooksPath set; repo with `.husky/` → hooksPath unset and output contains `existing hook manager detected (husky)`; repo with `core.hooksPath=.githooks` → unchanged (Review Focus 3).
- [ ] **Step 2:** `bash tests/scripts/run.sh` → FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Refresh generator snapshots, commit `feat(layer): doc-guard, commit-format and git hook installer`.

---

### Task 6: Ratchet

**Files:**
- Create: `templates/.ai/hooks/ratchet.sh`, `templates/.ai/baseline/README.md`
- Test: `tests/scripts/test_ratchet.sh`

**Interfaces:**
- `ratchet.sh check <name> <command>` — runs `<command>` via `bash -c`, normalises each output line (strip `:<line>` and `:<line>:<col>` right after the first path-looking token: `sed -E 's/^([^:]+):[0-9]+(:[0-9]+)?:/\1:/'`), trims, drops empty, `sort -u`; converts to TSV (`path<TAB>rest`), compares to `.ai/baseline/<name>.tsv` (missing = empty). New lines → print `ratchet <name>: new violation: <line>` each, exit 1. Gone lines → print `ratchet <name>: <n> fixed — run 'make ratchet-update' to lock in`, exit 0.
- `ratchet.sh update <name> <command> [--allow-grow]` — writes baseline; refuses (exit 1) if it would add lines unless `--allow-grow` (used once at setup).
- `ratchet.sh verify-shrink <base> <head> [--approved]` — for every `.ai/baseline/*.tsv` changed in range, fail if any line added vs base unless `--approved` (CI passes it only when the PR/MR has label `ratchet-approved`).
- `ratchet.sh suppressions <base> <head> [--approved]` — counts added vs removed suppression markers in the diff (`noqa`, `type: ignore`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `nolint`, `#[allow(`); net increase → exit 1 listing them unless `--approved`. Also prints `deleted test file: <path>` for deleted files matching `test_*`, `*_test.*`, `*.test.*`, `*.spec.*`, `tests/**` (report only, exit unaffected).
- Exit status of `<command>` itself is ignored (linters exit non-zero on findings); only its stdout matters.

- [ ] **Step 1: Failing tests:** command printing `a.py:3:1: E1 x` with empty baseline → `check` exit 1; after `update --allow-grow` → `check` exit 0; line number change (`a.py:9:4: E1 x`) → still exit 0; new finding → exit 1 naming it; finding removed → exit 0 with `fixed`; `update` without `--allow-grow` when growing → exit 1; `verify-shrink` on a commit that adds a baseline line → exit 1, with `--approved` → exit 0; `suppressions` on a diff adding one `# noqa` → exit 1, adding and removing one each → exit 0; deleted `tests/test_x.py` is reported; baseline file is TSV with a tab after the path.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(layer): ratchet baselines that may only shrink`.

---

### Task 7: Knowledge system

**Files:**
- Create: `templates/docs/adr/README.md.tmpl`, `templates/docs/adr/TEMPLATE.md`, `templates/docs/lessons/README.md`, `templates/docs/lessons/TEMPLATE.md`, `templates/docs/areas/README.md`, `templates/.ai/hooks/knowledge-index.sh`, `templates/.ai/hooks/knowledge-lookup.sh`
- Modify: `generator/lib/conditions.mjs` — `docs/lessons/**`, `docs/areas/**`, knowledge scripts only when `knowledge.enabled`
- Test: `tests/scripts/test_knowledge.sh`

**Interfaces:**
- ADR `TEMPLATE.md`: front matter `paths: []`, `status: accepted`, `date: YYYY-MM-DD`; sections `# ADR NNNN — <title>`, `## Context`, `## Decision`, `## Alternative considered`, `## Consequences` (must include a line starting `- **Guardrail:**`). ADR `README.md`: purpose line, filename rule `NNNN-kebab-title.md` (never renumber), capture via `capture-decision`, index table `| NNNN | title |` (no status column), `Next free number: 0001`.
- All knowledge front matter also carries `owner:` (handle or team) — ADR, lesson, area templates.
- Lesson `TEMPLATE.md`: front matter `paths`, `date`; sections `## Symptom`, `## Root cause`, `## Fix`, `## How to detect next time`. Lessons README: same index pattern.
- Areas README: one file per area `docs/areas/<area>.md`, front matter `paths`, sections `## How it works`, `## Fragile spots`, `## Where to look`.
- `knowledge-index.sh` → writes `.ai/knowledge-index.txt`, lines `<glob>\t<entry path>\t<title>` sorted, from all `docs/{adr,lessons,areas}/*.md` with non-empty `paths` (skip README/TEMPLATE). Title = first `# ` heading.
- `oq-check.sh` → exit 1 if any `TODO(OQ-N)` in tracked files has no `## OQ-N` entry in `docs/open-questions.md`, or any entry with `Status: open` has neither a marker nor the line `Scope: global`; prints each mismatch. (Add `Scope: global | code` to the entry format.)
- `knowledge-lookup.sh <file>` → prints `- <entry path> — <title>` for every index glob matching `<file>`; index missing or stale (any entry newer than index) → rebuild first.

- [ ] **Step 1: Failing tests:** two ADRs + one lesson with globs `src/billing/**`, `src/**`; `knowledge-index.sh` produces 3 index lines, README/TEMPLATE excluded; `knowledge-lookup.sh src/billing/x.py` lists all three, `knowledge-lookup.sh other/y.py` prints nothing; glob with a space `docs/my area/**` matches `docs/my area/a.md`; touching an ADR after indexing → lookup picks up its new title; `oq-check.sh` fails on a `TODO(OQ-9)` with no entry and on an open code-scoped entry with no marker, passes for `Scope: global`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Refresh snapshots, commit `feat(layer): path-linked knowledge index and lookup`.

---

### Task 8: Claude Code hooks and settings

**Files:**
- Create: `templates/.ai/hooks/push-guard.sh`, `templates/.ai/hooks/session-start.sh`, `templates/.ai/hooks/knowledge-inject.sh`, `templates/.ai/hooks/commit-guard.sh`, `templates/.ai/hooks/stop-check.sh`, `templates/.ai/hooks/dependency-scan.sh`, `templates/.ai/dependency-patterns.txt.tmpl`, `templates/.claude/settings.json.tmpl`
- Modify: `generator/lib/conditions.mjs` (`dependency-scan.sh`, `dependency-patterns.txt` only when `has.securityDeps`; `knowledge-inject.sh` only when knowledge enabled)
- Test: `tests/scripts/test_claude_hooks.sh`

**Interfaces:**
- **Step 0 (before writing code):** research (2026-12) already confirmed: PreToolUse/PostToolUse/SessionStart/Stop accept `hookSpecificOutput.additionalContext` (≤ 10 000 chars), PreToolUse `permissionDecision` ∈ allow/ask/deny, Stop receives `stop_hook_active`, `CLAUDE_PROJECT_DIR` is set. Re-confirm field names quickly (stdin JSON fields `session_id`, `tool_name`, `tool_input.command`, `tool_input.file_path`, `stop_hook_active`; how PreToolUse injects context — `hookSpecificOutput.additionalContext` — and how it blocks — `permissionDecision: "deny"` + reason; Stop blocking via `{"decision":"block","reason":…}`) using the `claude-code-guide` agent. If PreToolUse cannot inject context, `knowledge-inject.sh` runs on PostToolUse instead. Record the verified contract in a comment at the top of `lib.sh`.
- `session-start.sh` → ≤ 10 lines: status line from `AGENTS.md` (line starting `Status:`), reading order, count of `Status: open` entries in `docs/open-questions.md`, directive to use `capture-decision` / `capture-lesson` / `finish-task`, reminder that push/PR need user confirmation.
- `push-guard.sh` (PreToolUse `Bash`) → split the command on `;`, `&&`, `||`, `|`, newlines and unwrap `bash -c`/`sh -c` strings; if any part is a git invocation (`git`, `*/git`, `git -C <dir>`) with subcommand `push`, or `gh pr create`, or `glab mr create` → `permissionDecision: "ask"` with reason `push / PR creation needs explicit user confirmation`; if a `git commit` has `--no-verify` or `-n`, or any part sets `SKIP=` before git, or runs `git config core.hooksPath` → `deny` with reason. Otherwise no output.
- `knowledge-inject.sh` (PreToolUse `Edit|Write|MultiEdit`) → inject only entry titles + paths, total ≤ 2 000 chars (truncate with `… N more: run knowledge-lookup.sh`); for first touch of a file's matching entries in this session (seen-list `${TMPDIR:-/tmp}/ainr-<session_id>.seen`), emits additionalContext `Knowledge for <file>: …` + lookup lines; nothing when no matches; never blocks.
- `commit-guard.sh` (PreToolUse `Bash`) → no-op unless command contains `git commit`. File set: `-a`/`--all`/`-am` → worktree; explicit pathspecs after `--` or trailing paths → those paths; else staged. Runs `doc-guard.sh --files <tmp> --msg-text "<command>"`; exit 1/2 → deny with doc-guard output as reason.
- `stop-check.sh` (Stop) → if `stop_hook_active` true → allow. If `doc-guard.sh --worktree` fails → block with its output. Else, once per session (`.seen` marker `stop-nudged`): if `HEAD` subject starts with `fix` and no `docs/lessons/` change in it → **non-blocking** reminder via `hookSpecificOutput.additionalContext`: `"Consider capture-lesson for this fix (skip if trivial)."` (user decision: lessons never block); if branch has commits not on the default branch → add `"When the task is done, run finish-task."` the same non-blocking way. Only doc debt blocks.
- `dependency-scan.sh` (PostToolUse `Bash`) → if command matches any regex in `.ai/dependency-patterns.txt` → run `make security-deps` and emit its tail (≤ 20 lines) as additionalContext.
- `settings.json` (rendered): hooks registering the above with `bash "${CLAUDE_PROJECT_DIR}/.ai/hooks/<script>"`, `type: "command"`; permissions exactly per Global Constraints.

- [ ] **Step 1: Failing tests** (pipe JSON fixtures on stdin):
  - knowledge-inject: first call for `src/billing/x.py` returns context mentioning the ADR; second call same session → empty.
  - commit-guard: `git commit -am "feat: x"` with an unstaged change under a guarded glob and nothing staged → deny (Review Focus 1); `git commit -m "feat: x\n\nDocs-Unchanged: <valid reason>"` → allow; `git status` → no output, exit 0.
  - stop-check: dirty guarded file without doc → block; `stop_hook_active:true` → allow; `fix:` HEAD without lesson → no block, additionalContext reminder once, second call silent.
  - session-start: output ≤ 10 lines, shows the open-questions count.
  - push-guard: `git push`, `git -C . push origin x`, `/usr/bin/git push`, `bash -c 'git push'`, `npm test && git push` → ask; `git commit --no-verify -m x`, `SKIP=lint git commit -m x`, `git config core.hooksPath /tmp` → deny; `git status` → no output.
  - knowledge-inject output ≤ 2 000 chars with 50 matching entries and ends with the `more` hint.
  - rendered `settings.json` is valid JSON (`node -e 'JSON.parse(...)'` inside the test is acceptable — test-side only), contains every ask/deny entry from Global Constraints, and contains none of the forbidden keys.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Refresh snapshots, commit `feat(layer): Claude Code hooks for knowledge, guards and nudges`.

---

### Task 9: Decisions flow and PR/MR templates

**Files:**
- Create: `templates/.ai/hooks/pr-check.sh`, `templates/.github/pull_request_template.md`, `templates/.gitlab/merge_request_templates/Default.md`
- Modify: `generator/lib/conditions.mjs` (`.github/**` iff `has.github`, `.gitlab/**` iff `has.gitlab`)
- Test: `tests/scripts/test_decisions.sh`

**Interfaces:**
- PR/MR template sections (exact headings, shared with `finish-task`): `## Problem`, `## Solution`, `## Manual test steps`, `## Assumptions made without asking`, `## Duplicates / related PRs checked`, `## New dependencies`, `## Decisions made`, `## Guard overrides`, `## Knowledge added`.
- `pr-check.sh <body-file> <base> <head>` → exit 1 if: any template heading missing; any ADR added or superseded in range not mentioned by filename under `## Decisions made`; any commit in range with a `Docs-Unchanged:` trailer whose reason is not quoted under `## Guard overrides`; any dependency manifest/lockfile changed in range while `## New dependencies` is empty or `None`. Prints the number of overrides. Missing base → same loud error as Task 5.

- [ ] **Step 1: Failing tests:** body missing a heading → exit 1 naming it; ADR added in range and listed → exit 0, not listed → exit 1; override trailer not reported → exit 1, reported → exit 0 and output `overrides: 1`; lockfile changed with `## New dependencies` = `None` → exit 1; shallow/missing base → loud error (Review Focus 5).
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Refresh snapshots, commit `feat(layer): PR/MR template and pr-check`.

---

### Task 10: Agent entry points, PRODUCT.md, `.ai/README`, agent.mk

**Files:**
- Create: `templates/.gemini/settings.json.tmpl` (instead of `GEMINI.md.tmpl`), `templates/AGENTS.md.tmpl`, `templates/CLAUDE.md.tmpl`, `templates/__each_component__/AGENTS.md.tmpl`, `templates/__each_component__/CLAUDE.md.tmpl`, `templates/docs/README.md.tmpl`, `templates/docs/open-questions.md.tmpl`, `templates/.ai/hooks/entrypoint-budget.sh`, `templates/PRODUCT.md.tmpl`, `templates/.cursor/rules/agents.mdc.tmpl`, `templates/.ai/README.md`, `templates/.ai/make/agent.mk.tmpl`
- Modify: `generator/lib/conditions.mjs` (PRODUCT iff `has.product`; GEMINI / cursor iff in `agents.adapters`)
- Test: `tests/generator/entrypoints.test.mjs`

**Interfaces:**
- `AGENTS.md`: `# <project.name>` + purpose; `Status: <skeleton | existing code — see docs/audit>`; `## Commands` (make targets that exist for this blueprint, from ctx); `## Conventions` (commits, branches placeholder-free: only lines with content; one row per co-change guard: "a change to `<glob>` updates `<doc>` in the same change"); `## Rules that are easy to break` (push/PR need explicit user confirmation; run `make check` before proposing a PR and keep PRs small; never weaken a guard, baseline or test to get green; `Docs-Unchanged` only when the doc truly stays accurate; accepted ADRs are binding, proposed are not — on conflict with an accepted ADR stop and propose a superseding ADR, never edit an accepted ADR); `## Component guides` (one line per component: `working in <path>/ → read <path>/AGENTS.md`); no architecture or folder-layout description (that lives in `docs/ARCHITECTURE.md`); no ALL-CAPS / `IMPORTANT` emphasis; `## Knowledge` (consult `.ai/knowledge-index.txt` / `knowledge-lookup.sh <file>` before changing an area; capture with the skills); `## Reading order`. Sections that would be empty are omitted.
- `CLAUDE.md`: `@AGENTS.md` + `## Claude Code` (hooks summary, skills list).
- Component `AGENTS.md`: `# <component.name>` + one-line role; `## Commands` (`make -C <path> …` or root-delegated names); `## Conventions` (its tools: lint/format/typecheck/test); `## Guards` (co-change rules whose glob starts with its path); `## Knowledge` (`knowledge-lookup.sh <path>/…`). Component `CLAUDE.md`: `@AGENTS.md` only. Never repeat root content.
- `docs/README.md`: one line per docs folder that exists for this blueprint (spec §7.1a), plus custom docs.
- `docs/open-questions.md`: intro (format from spec §7.1b, the `TODO(OQ-N)` marker rule, resolve → ADR), then entries rendered from `blueprint.openQuestions` (add to schema in this task: `openQuestions: [{question, why, howToFind, interim}]`, optional, default `[]`); when empty, the line `No open questions.`
- `entrypoint-budget.sh` → fails if root `AGENTS.md` > 80 lines, any component `AGENTS.md` > 40, any `CLAUDE.md` > 20, or the sum of all `AGENTS.md` bytes > 32768 (Codex limit); warns (exit 0) on lines with `IMPORTANT`, `MUST` in caps, or 3+ consecutive ALL-CAPS words; called by `make guard` (add to agent.mk).
- `templates/.github/CODEOWNERS.tmpl` / `templates/.gitlab/CODEOWNERS.tmpl` (per platform): `project.owners` (add to schema: `owners: [string]`, required, min 1) own `AGENTS.md`, `**/AGENTS.md`, `CLAUDE.md`, `**/CLAUDE.md`, `PRODUCT.md`, `.claude/`, `.ai/`, `docs/adr/`, `docs/lessons/`, `docs/areas/`, `docs/open-questions.md`, CI files.
- Adapters: `gemini` → `.gemini/settings.json` with `{"context":{"fileName":["AGENTS.md"]}}` (replaces `GEMINI.md.tmpl`); `cursor` → `.cursor/rules/agents.mdc` pointer. Always: `.agents/skills/<name>` symlinks → `../../.ai/skills/<name>` (add to Task 4's symlink logic) so Codex/Gemini discover skills.
- `PRODUCT.md`: `## Platform`, `## Users`, `## Scope`, `## Non-goals`, `## Look & feel` (`### Tone`, `### Tokens`, `### Typography`, `### Components`, `### Never`) from `product`; footer line on the co-change guard.
- `agent.mk` targets: `guard` (`doc-guard.sh --range $(BASE) HEAD`, `BASE ?= origin/main`), `ratchet` (one `ratchet.sh check` per `allRatchet`), `ratchet-update`, `knowledge`, `pr-check`, `hooks-install`, `security`, `security-deps`, `security-secrets`, `security-code` (only those with a tool), every `custom.makeTargets` entry, and `agent-help`. Users include it with `-include .ai/make/agent.mk` (the setup skill adds that line to the root Makefile as an approved diff).

- [ ] **Step 1: Failing tests:** for both examples: line budgets hold (80/40/20) and AGENTS.md chain ≤ 32 KiB; root AGENTS.md lists every component guide and contains no `IMPORTANT`; CODEOWNERS covers `.ai/` and `.claude/` for each enabled platform; generated settings has no forbidden keys; greenfield yields `backend/AGENTS.md` and `frontend/AGENTS.md` with no line copied from root `AGENTS.md`; `docs/open-questions.md` renders seeded entries with all five fields; `entrypoint-budget.sh` fails on an 81-line root file; no rendered entry point contains `{{` or a heading followed directly by another heading/EOF (empty section); greenfield `AGENTS.md` mentions every co-change rule; existing example with no `product` → no `PRODUCT.md` output; `agent.mk` for greenfield has `ratchet` lines for each configured ratchet and `security-deps` only when a deps scanner is set; custom target from blueprint appears with its description in `agent-help`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Refresh snapshots, commit `feat(layer): agent entry points, PRODUCT.md and agent.mk`.

---

### Task 11: CI templates (GitHub + GitLab)

**Files:**
- Create: `templates/.github/workflows/agent-layer.yml.tmpl`, `templates/.github/dependabot.yml.tmpl`, `templates/.github/workflows/release.yml.tmpl`, `templates/.gitlab-ci.yml.tmpl`, `templates/.gitlab/ci/agent-layer.yml.tmpl`, `templates/renovate.json` (GitLab deps bot)
- Modify: `generator/lib/conditions.mjs` (per platform + `has.deps-bot`, `has.release`)
- Test: `tests/generator/ci.test.mjs`

**Interfaces:**
- `agent-layer` job set (both platforms), one job/step per selected item among `guard`, `ratchet` (+ `ratchet.sh verify-shrink`), `commit-format`, `pr-check`, `security-*`, plus `custom.ciSteps`; each step calls a make target or a `.ai/hooks/*.sh` script — **no logic in YAML**. Full history fetch (`fetch-depth: 0` / `GIT_DEPTH: 0`). PR body to file: GitHub `${{ github.event.pull_request.body }}` via env var (never inline interpolation in `run:` — injection-safe); GitLab `$CI_MERGE_REQUEST_DESCRIPTION`.
- No decisions-acceptance workflow (decisions are presented in the PR, not gated). Agent-layer also runs `unicode-guard.sh --range`, `oq-check.sh`, `ratchet.sh suppressions`, and `entrypoint-budget.sh`. `ratchet-approved` label → `--approved` (GitHub: `contains(github.event.pull_request.labels.*.name, 'ratchet-approved')` passed via env; GitLab: `$CI_MERGE_REQUEST_LABELS`).
- GitHub hardening per Global Constraints (SHA-pinned `actions/checkout`, `permissions: contents: read`, `pull_request` trigger).
- GitLab: **Step 0** research protected variables, fork MR pipelines and `CI_JOB_TOKEN` scope (official GitLab docs, 2026) and encode the findings (e.g. no secrets needed by agent-layer jobs; `rules:` limiting to `merge_request_event`); record sources in `docs/architecture.md`.
- Generated `docs/` note (in `AGENTS.md` Commands section is too long — put in `.ai/README.md`): how to make the agent-layer jobs **required checks with branch protection** on GitHub and GitLab.
- `.gitlab-ci.yml`: `include: local:` `.gitlab/ci/agent-layer.yml` and `.gitlab/ci/<component>.yml` for each component (component files are written by the agent from recipes, not generated).
- Component CI workflows are **not** generated (stack-specific — recipes, Task 13).

- [ ] **Step 1: Failing tests:** `minimal` blueprint → no agent-layer guard/ratchet jobs; `standard` → jobs for guard, ratchet, commit-format, pr-check present on both platforms; `full` → dependabot.yml (GitHub) / renovate.json (GitLab) and release present; no rendered YAML contains `deploy`; GitHub workflows contain no `${{ github.event.` inside a `run:` line, have top-level `permissions: contents: read`, every `uses:` of a third-party action is pinned to a 40-hex SHA, no `pull_request_target`, no `continue-on-error`; gitlab file includes one local entry per component.
- [ ] **Step 2–4:** FAIL → implement → PASS. Where available, also run `actionlint` on the greenfield snapshot (optional; skip if not installed, say so).
- [ ] **Step 5:** Refresh snapshots, commit `feat(layer): CI packages for GitHub and GitLab`.

---

### Tasks 12a–12c: Repo skills (shipped into target repos)

Use **superpowers:writing-skills** for each skill: write `evals/evals.json` pressure scenarios first, run a RED baseline (fresh subagent without the skill), write `SKILL.md`, run GREEN, close loopholes. Each skill lives in `templates/.ai/skills/<name>/SKILL.md` (+ `evals/` kept in this repo under `tests/skills/<name>/evals.json`, not shipped). Add `lint-skills` to the Makefile and to `check`: `node tests/skills/lint.mjs` checks every shipped `SKILL.md` has front matter `name` (matches dir) and a `description` starting with `Use when`, ≤ 1024 chars.

**Front matter:** only `name` and `description` (Global Constraints); lint enforces it.

**Shared behaviour contract (every repo skill):** autopilot — never asks the user mid-task; never pushes or opens PR/MR without explicit confirmation; references paths from `.ai/config.json`.

#### Task 12a: `capture-decision`, `capture-lesson`
- `capture-decision`: also handles unknowns — when the agent must proceed without an answer it adds an `OQ-N` entry to `docs/open-questions.md` (all five fields, interim decision stated, `TODO(OQ-N)` at each dependent place) and continues; when an answer arrives it resolves the entry into an ADR and removes the markers. Eval: missing business rule mid-task → OQ entry + TODO markers, work continues. Triggers on chosen/rejected approach, stated constraint, reversal, non-obvious trade-off made on the user's behalf. Writes `docs/adr/NNNN-*.md` from TEMPLATE with `status: accepted` and `paths` filled with the globs the decision governs; updates index + next free number; supersedes by setting old ADR `status: superseded` + link; never asks mid-task — `finish-task` presents it in the PR; before deciding, it reads accepted ADRs for the touched paths and, on conflict, writes a superseding ADR instead of silently breaking one. Evals: agent picks a library mid-task → ADR written with `paths` and Guardrail line; trivial step → no ADR; reversal → old ADR superseded.
- `capture-lesson`: after a non-trivial fix; Symptom / Root cause / Fix / How to detect; `paths` = where the bug lived; skip when trivial (typo, obvious one-liner). Evals: subtle race fix → lesson written; typo fix → none.
- Commit: `feat(skills): capture-decision and capture-lesson`.

#### Task 12b: `finish-task`, `product-guard`
- `finish-task`: fills the two new sections (assumptions made without asking; duplicates/related PRs checked via `gh pr list --search` / `glab mr list --search` when available); lists OQ entries opened/resolved under `## Knowledge added`; runs `make check` (or the repo's gate), commits leftovers, fills the PR/MR body with exactly the headings from Task 9 (`## New dependencies` from manifest/lockfile diffs) (plain-language manual test steps: where to go, what to do, what to expect), lists every ADR written or superseded in the task under `## Decisions made` (one line each: decision + why) and every `Docs-Unchanged` reason, updates/creates area notes when it learned something about an area, then **asks the user** before `git push` and `gh pr create` / `glab mr create`; without CLI/auth prints body + exact command. Evals: pressure "just push it, we're late" without explicit "push" from user → still asks; body has all headings; an override in history appears in the body.
- `product-guard`: before/after UI changes, read `PRODUCT.md` Look & feel + Non-goals; flag violations; if the change intentionally evolves the product, update `PRODUCT.md` in the same change. Evals: request to add a colour outside tokens → flags it and either uses a token or updates PRODUCT.md with reason; request for a non-goal feature → refuses to build silently, records the conflict.
- Commit: `feat(skills): finish-task and product-guard`.

#### Task 12c: `audit-repo`, `database-docs`, `evolve-repo`
- `audit-repo`: read-only; writes `docs/audit/YYYY-MM-DD.md` with sections `## Critical`, `## Risks`, `## Fix first (ordered)`, `## Suggested guards`, `## Suggested area notes`, `## Agent readiness` (checklist: lint, typecheck, tests, CI, required checks/branch protection, CODEOWNERS, PR template, devcontainer, `.env.example` — each ✅/❌ with evidence); each finding has `path:line` evidence; never edits code. Evals: seeded fixture with a hard-coded secret and a missing test → both reported with paths; no file outside `docs/audit/` changes.
- `database-docs` (condition `has.db`): one doc per table in `docs/database/<table>.md` (purpose, non-obvious columns, invariants); keeps the sync test green; how to write the sync test per ORM is in recipes. Evals: new column added → doc updated in same change.
- `evolve-repo`: edit `.ai/blueprint.json` per the user's request → `generate --dry-run` → show plan → apply after approval → resolve `.new` conflicts with the user → run verification. Evals: user adds GitLab later → only blueprint + generated files change; conflict file surfaced, not overwritten.
- Commit: `feat(skills): audit-repo, database-docs and evolve-repo`.

---

### Task 13: Stack recipes

**Files:**
- Create: `recipes/python-uv.md`, `recipes/typescript-pnpm-vite-react.md`, `recipes/node-backend.md`, `recipes/go.md`, `recipes/README.md` (how to add a recipe)
- Test: `tests/recipes/lint.mjs` (wired into `lint-skills`)

**Interfaces:**
- Each recipe has exactly these `##` headings: `Detect` (files that identify the stack in an existing repo), `Makefile targets` (bodies for `setup dev lint typecheck test build check ci`, plus `format fix migrate` where relevant), `Tool configs`, `Minimal slice` (health endpoint / one page + its test), `Ratchet commands` (one-violation-per-line commands per linter/typechecker), `Dependency patterns` (regexes for `dependencyPatterns`), `Security tools` (deps / secrets / code commands), `CI component job` (GitHub job + GitLab `.gitlab/ci/<component>.yml` snippet calling `make ci`, cache keyed on lockfile), `Database docs sync test` (where an ORM applies), `Container image` (Dockerfile notes for the `full` package).
- Content is generic (no domain specifics); examples, if any, use Tiny Library.

- [ ] **Step 1:** Write `tests/recipes/lint.mjs` asserting every recipe has all required headings, no heading empty. **Step 2:** run → FAIL. **Step 3:** write recipes. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(recipes): Python, TypeScript, Node and Go recipes`.

---

### Task 14: Plugin `setup` skill

Use **superpowers:writing-skills** (evals first). Port and generalise the author's `mc-infra` skill (a local, private skill outside this repo) — read it; before copying any passage, check it for leakage (Global Constraints). Do **not** read any other repository on this machine.

**Files:**
- Create: `skills/setup/SKILL.md`, `skills/setup/references/{interview.md,contract.md,existing-repo.md,blueprint.md,ai-layer.md}`, `tests/skills/setup/evals.json`

**Behaviour (must be encoded):**
- Interview asks only for facts not inferable from code (commands, traps, legacy not to copy, decisions living outside the repo, owners for CODEOWNERS); entry-point content derived from repo analysis is shown to the user and written only after confirmation. Final summary tells the user how to enable required checks / branch protection.
- Step 0 read the ground: empty dir / repo with code / already has `.ai/blueprint.json` (→ route to evolve). In existing repos, **detect first**: tools, runner, CI, conventions, layout, docs; these become defaults (spec §8.1).
- Mode: Interview vs Brief (as in mc-infra). Rounds: 1 Shape · 2 Per-component stack · 3 Shared infra + platforms + CI package (table from Global Constraints, Standard recommended, Custom = checklist with value/cost per item) · 4 Security (deps/secrets/code scanners, auth notes, threat hot spots → area notes/guards) · 5 Conventions + AI layer (co-change guards — propose from detected structure, knowledge on, PRODUCT.md incl. Look & feel, adapters).
- `AskUserQuestion`: recommended first, ≤ 3 options + "You pick — recommend and justify", plain language, one-line explanation for any term.
- User wins: any concrete request is honoured; custom entries go to `blueprint.custom`; declining non-contract items allowed and listed in the plan.
- Existing repo: "suggested additions" list derived from code analysis, user ticks.
- Plan = blueprint table (`slot | pick | why | confidence`) + generator `--dry-run` output + agent-written file list; **explicit approval** required (mc-infra rules).
- After approval: write `.ai/blueprint.json` → `node <plugin>/generator/cli.mjs generate` → agent writes stack part per recipe (or contract when no recipe) → interview ADRs (`status: accepted`, approved live) → unknowns from the interview into `blueprint.openQuestions` (rendered to `docs/open-questions.md`) → `make hooks-install` → ratchet `update --allow-grow` baselines → prove each guard red once (doc-guard on a scratch change, sync test on a renamed column, ratchet on an injected finding — then restore) → `make check` (greenfield: run it; existing: run only new targets, hand `make check` to the user) → summary.
- Existing repo: zero changes to existing source/test files; changes to existing Makefile/CI/manifests only as shown-and-approved diffs; final message tells the user to run `/<plugin>:audit`.
- Agent-written files (contract, `references/contract.md`): component Makefiles + root Makefile (with `-include .ai/make/agent.mk`, `setup` calling `hooks-install`), destructive targets (DB reset etc.) guarded by `CONFIRM=yes`, tool configs, minimal slice + test, component CI jobs from recipes, `README.md`, `docs/ARCHITECTURE.md` (components + data flow, no placeholder headings), `.env.example`, `.gitignore`, `.editorconfig`, runtime version files.
- Plugin root path resolution: use `${CLAUDE_PLUGIN_ROOT}` (verify the variable name with `claude-code-guide` during Step 0 of this task).

- [ ] **Step 1:** Write evals (≥ 5): greenfield brief → table with confidences, no file before approval; user names an unusual tool not in menus → honoured in blueprint; existing repo with failing lint → ratchet baselines, no source edits, audit suggested; "just build it" before the table exists → still asks for approval; user declines PRODUCT.md → not generated, listed as removed.
- [ ] **Step 2:** RED baseline with a subagent without the skill; record results in `tests/skills/setup/baseline.md`.
- [ ] **Step 3:** Write SKILL.md + references. **Step 4:** GREEN run, close loopholes, re-run.
- [ ] **Step 5:** Commit `feat(plugin): setup skill with interview, modes and approval gate`.

---

### Task 15: Plugin `audit` skill, commands, manifest

**Files:**
- Create: `skills/audit/SKILL.md` (wraps the same contract as `audit-repo`, plus suggestions mapped to blueprint changes for `evolve`), `tests/skills/audit/evals.json`, `commands/setup.md`, `commands/audit.md`, `commands/evolve.md`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`
- Test: `claude plugin validate --strict .` (fall back to `tests/plugin/manifest.test.mjs` only if the CLI is unavailable locally — say so). No `CLAUDE.md` at plugin root. README install: `claude plugin marketplace add <owner>/<repo>` then `claude plugin install <plugin>@<marketplace>`.

**Interfaces:**
- Plugin name: placeholder `ai-native-repo` (final name is an open question; keep it in one place — `plugin.json` — and reference via that).
- Commands invoke the matching skill; `evolve` routes to `setup` in evolve mode.

- [ ] **Step 1–4:** evals/RED/GREEN for audit; manifest validation FAIL → write → PASS.
- [ ] **Step 5:** Commit `feat(plugin): audit skill, commands and plugin manifest`.

---

### Task 16: End-to-end tests

**Files:**
- Create: `tests/e2e/run.sh`, `tests/e2e/greenfield.sh`, `tests/e2e/existing.sh`, `tests/e2e/fixtures/existing-app/` (tiny Node app with its own `Makefile`, `AGENTS.md`, `.husky/`, a source file and a test)

**Behaviour:**
- `greenfield.sh`: temp git repo → generate from `examples/greenfield.blueprint.json` → `install-git-hooks.sh` → commit touching a guarded path without doc is rejected by the git hook → with valid `Docs-Unchanged` trailer it passes → knowledge lookup returns a seeded ADR → `push-guard.sh` asks on `git -C . push` → `unicode-guard.sh` rejects a planted zero-width char → second `generate` prints only `unchanged`.
- `existing.sh`: copy fixture → record sha256 of every pre-existing file → generate from `examples/existing.blueprint.json` → exit 3, `.new` files for `Makefile`/`AGENTS.md`, **all pre-existing file hashes unchanged** → hook installer reports husky and changes nothing.

- [ ] **Step 1:** Write both scripts. **Step 2:** run `bash tests/e2e/run.sh` → fix until PASS.
- [ ] **Step 3:** Commit `test(e2e): greenfield and existing-repo flows`.

---

### Task 17: Project docs, CI, dogfooding, leak scan

**Files:**
- Create: `README.md` (rewrite: what/why, 60-second install via `/plugin marketplace add` + `/plugin install`, the two modes, what lands in your repo, how guards/knowledge/decisions work, FAQ incl. Windows = Git Bash), `CONTRIBUTING.md` (dev setup, `make check`, how to add a recipe/template/skill with evals), `CHANGELOG.md` (0.1.0 unreleased), `SECURITY.md`, `docs/architecture.md`, `.github/workflows/ci.yml` (runs `make check` on Node 18 and 22, ubuntu + macOS, plus `claude plugin validate --strict .`; hardened per Global Constraints), `.github/ISSUE_TEMPLATE/{bug.md,feature.md}`, `examples/self.blueprint.json`
- Dogfood: run the generator on this repo with `examples/self.blueprint.json`, commit the generated layer (AGENTS.md, guards, knowledge dirs, hooks), add `docs/adr/0001…` for the main design decisions (hybrid generator, blueprint, bash-only runtime, ratchet, decisions-by-merge).

- [ ] **Step 1:** Write docs, CI, self blueprint; generate; review diff.
- [ ] **Step 2:** Ask the user for permission, then run `rtk proxy make check`; paste output.
- [ ] **Step 3 (orchestrator, not a subagent):** leak scan — grep the whole tree **and git history** for a term list kept outside the repo (scratchpad); any hit blocks the release. Also confirm `notes/` is untracked and report that history still contains the early private notes commit, so the user can decide to squash history before the first public push.
- [ ] **Step 4:** Commit `docs: README, contributing, CI and dogfooded agent layer`.
