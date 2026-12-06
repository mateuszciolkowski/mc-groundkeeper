---
name: audit
description: Use when the user wants a read-only audit or health check of a repository - just adopted, just set up with /mc-groundkeeper:setup, or asking "what should we fix first", how ready the repo is for agents, or what to change in its AI-native setup - or runs /mc-groundkeeper:audit.
---

# Audit

The audit contract lives in one place: the repo skill **audit-repo**. Follow it in full: read-only, the single file `docs/audit/YYYY-MM-DD.md`, the `git status` snapshot and verify, `path:line` evidence, secrets as a 4-character prefix only, the `## Agent readiness` checklist, no questions mid-audit, never push. This skill adds one section, `## Suggested blueprint changes`, so that `/mc-groundkeeper:evolve` can apply the fixes that belong to the agent layer.

## Plugin root

**Plugin root: `${CLAUDE_PLUGIN_ROOT}`.** Claude Code substitutes the absolute path into this file when the skill loads; the variable is not set in the Bash tool. Use the literal path below wherever `<plugin-root>` appears.

## Steps

1. **Load the contract.** Read `.ai/skills/audit-repo/SKILL.md` in the repo. If the repo has none, read `<plugin-root>/templates/.ai/skills/audit-repo/SKILL.md`. Do its steps 1–7, with the three changes below.
2. **Repo without the AI layer** (no `.ai/config.json`): read `README.md`, `AGENTS.md` and `CLAUDE.md` if they exist, then the manifests, CI config and code. Docs drift is checked against the paths those files name.
3. **One extra section.** Append `## Suggested blueprint changes` after `## Agent readiness`. Its shape is below. It is the only section added to the contract's report shape, and it comes last.
4. **Report** to the user as the contract says, then add one line: apply the blueprint changes with `/mc-groundkeeper:evolve` (or, without `.ai/blueprint.json`, take them into `/mc-groundkeeper:setup`).

## Suggested blueprint changes

Field names and allowed values come from `<plugin-root>/generator/schema/blueprint.schema.json`; read it. Read `.ai/blueprint.json` for the current values.

- First line of the section: `Apply with /mc-groundkeeper:evolve.` If `.ai/blueprint.json` does not exist: `No .ai/blueprint.json: take these into /mc-groundkeeper:setup.`, and the current value of every bullet is `(none)`.
- One bullet per change: `` - `<json path>`: <current> -> <proposed> — answers `<evidence of the finding>` ``. The path uses the schema's names with array indexes (`components[0].security.secrets`); for an array addition write `+= <item as JSON>`.
- Only values the schema accepts (enums such as `ci.package`, `ci.items`, `platforms`, `agents.adapters`).
- CI items: `ci.items` counts only with `ci.package` `custom`, and the generator rejects it with any other package. To add an item, raise `ci.package` (`minimal` → `standard` → `full`), or switch to `custom` and write the full item list (the current package's items plus the new one).
- A finding that no blueprint field can fix (rotating a key, writing a test, adding `.env.example` or a devcontainer) stays in `## Fix first (ordered)` and does not appear here. If no finding maps to a field, the section is `None` after its first line.
- With a blueprint, check the result: copy it to a temp dir outside the repo (`mktemp -d`), apply the bullets there, run `node "<plugin-root>/generator/cli.mjs" validate --blueprint <temp>/blueprint.json`, and fix the bullets until it passes. The repo's `.ai/blueprint.json` is never edited during an audit.

| Finding | Blueprint field |
|---|---|
| Secret in code | `components[i].security.secrets` (scanner), and `ci.package` → `standard` (or `custom` with the full list including `"security-secrets"`) |
| Vulnerable or unpinned dependencies | `components[i].security.deps`, and `ci.package` → `standard` (`security-deps`) or `full` (`deps-bot`), or `custom` with the full list |
| Unsafe input handling | `components[i].security.code`, and `ci.package` → `standard` (or `custom` with the full list including `"security-code"`) |
| CI misses lint, typecheck, test or build | `ci.package` raised, or `custom` with the full item list |
| No lint, typecheck or test command | `components[i].tools.lint` / `.typecheck` / `.test` |
| Existing lint or type findings | `components[i].ratchet` += `{"name": ..., "command": ...}` |
| Code that must change together with a doc (routes, schema, fragile area) | `guards.coChange` += `{"glob": ..., "doc": ...}` |
| No CODEOWNERS or PR/MR template | `project.owners`, `platforms` (both are generated per platform) |
| A fact the code cannot tell (owner of a risk, intended limit) | `openQuestions` += `{"question", "why", "howToFind", "interim"}` |
| A tool with no slot | `custom.makeTargets` / `custom.ciSteps` += `{"name": ..., "command": ...}` |

Example:

```markdown
## Suggested blueprint changes
Apply with /mc-groundkeeper:evolve.
- `components[0].security.secrets`: (none) -> `"gitleaks"` — answers `src/payments.js:1`
- `ci.package`: `"minimal"` -> `"standard"` — answers `.github/workflows/ci.yml` (runs only tests)
- `guards.coChange`: += `{"glob": "src/fines.js", "doc": "docs/areas/fines.md"}` — answers `src/fines.js`
```

## Red flags: stop

- Editing `.ai/blueprint.json`, running `generate`, or creating `.ai/` during an audit. The audit suggests; evolve applies.
- A blueprint path or value that is not in the schema.
- `## Suggested blueprint changes` anywhere but last, or any other added section.
- Anything the audit-repo contract lists under its own red flags.
