.PHONY: help setup dev lint typecheck test build test-generator test-scripts test-e2e lint-skills check

help:
	@echo "targets: check lint test test-generator test-scripts test-e2e lint-skills help"
	@echo "agent-layer targets: make agent-help"

# Zero runtime dependencies and plain .mjs/.sh sources: nothing to install, compile or serve.
setup dev typecheck build:
	@echo "$@: nothing to do (zero dependencies, no build step)"

lint: lint-skills

test: test-generator test-scripts test-e2e

test-generator:
	node --test tests/generator/*.test.mjs

test-scripts:
	bash tests/scripts/run.sh

test-e2e:
	bash tests/e2e/run.sh

lint-skills:
	node tests/skills/lint.mjs
	node --test tests/skills/*.test.mjs
	node tests/recipes/lint.mjs
	node --test tests/recipes/*.test.mjs
	node --test tests/plugin/*.test.mjs

check: lint test

# Agent-layer targets (guard, ratchet, knowledge, pr-check, ...), generated from .ai/blueprint.json.
# Included last so `help` stays the default target.
-include .ai/make/agent.mk
