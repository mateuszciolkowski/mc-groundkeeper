# Agent-layer targets. Include from the root Makefile: -include .ai/make/agent.mk
# Generated from .ai/blueprint.json; change the blueprint and regenerate instead of editing.
BASE ?= origin/main
PR_BODY ?=

.PHONY: guard ratchet ratchet-update knowledge pr-check hooks-install security security-deps security-secrets security-code agent-help

guard:
	bash .ai/hooks/doc-guard.sh --range $(BASE) HEAD
	bash .ai/hooks/entrypoint-budget.sh

ratchet:

ratchet-update:

knowledge:
	bash .ai/hooks/knowledge-index.sh

pr-check:
	@test -n "$(PR_BODY)" || { echo "usage: make pr-check PR_BODY=<file> [BASE=<ref>]" >&2; exit 2; }
	bash .ai/hooks/pr-check.sh "$(PR_BODY)" $(BASE) HEAD

hooks-install:
	bash .ai/hooks/install-git-hooks.sh

security: security-deps security-secrets security-code

security-deps:
	cd backend && f="$$(mktemp)" && uv export --frozen --format requirements-txt --no-hashes --no-emit-project -o "$$f" >/dev/null && uvx pip-audit --no-deps --disable-pip -r "$$f"; rc=$$?; rm -f "$$f"; exit $$rc

security-secrets:
	gitleaks git --redact .

security-code:
	cd backend && semgrep scan --config p/default --error

agent-help:
	@printf '%s\n' 'guard            doc co-change rules since BASE (origin/main) and entry-point budgets'
	@printf '%s\n' 'ratchet          no new findings against .ai/baseline/'
	@printf '%s\n' 'ratchet-update   shrink baselines after fixing findings'
	@printf '%s\n' 'knowledge        rebuild .ai/knowledge-index.txt'
	@printf '%s\n' 'pr-check         check a PR/MR body: make pr-check PR_BODY=<file>'
	@printf '%s\n' 'hooks-install    install the git hooks'
	@printf '%s\n' 'security         every configured security scan'
	@printf '%s\n' 'security-deps    dependency vulnerability scan'
	@printf '%s\n' 'security-secrets secret scan'
	@printf '%s\n' 'security-code    static analysis (SAST)'
	@printf '%s\n' 'agent-help       list the agent-layer targets'
