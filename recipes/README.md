# Stack recipes

The setup agent reads a recipe to write the stack-specific part of a target repo: component
Makefiles, tool configs, a minimal slice, component CI jobs. The generator writes the agent
layer (`.ai/`, entry points, `agent.mk`, agent-layer CI); a recipe never repeats that.
No recipe for a stack → the agent derives the same parts from the contract.

## Shared shape

Root `Makefile` (one component at `.`: the recipe's targets live here directly):

```make
-include .ai/make/agent.mk
.DEFAULT_GOAL := check
COMPONENTS := backend frontend

.PHONY: setup dev lint typecheck test build check
setup:
	$(foreach c,$(COMPONENTS),$(MAKE) -C $(c) setup &&) true
	$(MAKE) hooks-install
lint typecheck test build:
	$(foreach c,$(COMPONENTS),$(MAKE) -C $(c) $@ &&) true
check: lint typecheck test build guard ratchet
dev:
	$(MAKE) -j $(COMPONENTS:%=dev-%)
dev-%:
	$(MAKE) -C $* dev
```

- `make check` = the stack gates + `guard` + `ratchet` (both from `agent.mk`); add `security` when scanners are chosen.
- Root `make setup` installs everything `check` and CI need, including the configured linters and scanners. The generated agent-layer `ratchet` and `security-*` CI jobs run `make setup` before their target. A tool that make cannot install is named in the root `README.md` as a runner requirement.
- `make ci` (per component) installs from the lockfile and runs the gates, exactly what the CI job runs. It never calls `hooks-install`; `guard`/`ratchet` run in the agent-layer CI jobs.
- Destructive targets (DB reset, drop) require `CONFIRM=yes`.
- Blueprint fields a recipe feeds: `components[].tools`, `ratchet`, `dependencyPatterns`, `security`, `db`, and `guards.coChange` (regenerate after editing the blueprint).
- CI: GitHub `.github/workflows/<component>.yml`, GitLab `.gitlab/ci/<component>.yml` (already included by the generated `.gitlab-ci.yml` once it exists). Replace `<component>` and `<path>`; for a component at `.` use `make ci` and drop the `<path>/` prefixes.

## Adding a recipe

1. Create `recipes/<stack>.md` with exactly these `##` headings, in order: `Detect`, `Makefile targets`, `Tool configs`, `Minimal slice`, `Ratchet commands`, `Dependency patterns`, `Security tools`, `CI component job`, `Database docs sync test`, `Container image`.
2. None may be empty. Only `Database docs sync test` and `Container image` may read `Not applicable: <reason>`.
3. Ratchet commands print one `path:line[:col]: message` per violation, paths relative to the component directory (see `.ai/hooks/ratchet.sh`). Check the flags against the tool's current docs.
4. GitHub snippets: `pull_request` trigger, `permissions: contents: read`, every action pinned by full commit SHA with a version comment, no `${{ github.event.* }}` inside `run:`. Cache keyed on the lockfile.
5. Examples use the fictional Tiny Library (book lending) domain only.
6. Run `node tests/recipes/lint.mjs`.
