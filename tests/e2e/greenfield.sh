#!/usr/bin/env bash
# Greenfield flow: generate, install hooks, guards reject/accept. bash 3.2 compatible.
. "$(dirname "$0")/../scripts/lib.sh"

CLI="$KIT_ROOT/generator/cli.mjs"
BP="$KIT_ROOT/examples/greenfield.blueprint.json"
run() { out="$("$@" 2>&1)"; rc=$?; }

T="$(mktemp -d "$KIT_TMP/greenfield.XXXXXX")"
cd "$T" || exit 1
git init -q -b main . 2>/dev/null || { git init -q . && git symbolic-ref HEAD refs/heads/main; }
git config user.name Test
git config user.email test@example.com

run node "$CLI" generate --blueprint "$BP" --target "$T"
assert_eq 0 "$rc" "generate exits 0"
run bash .ai/hooks/install-git-hooks.sh
assert_eq "installed" "$out" "hooks installed"
git add -A
run git commit -q -m "chore: bootstrap agent layer"
assert_eq 0 "$rc" "initial commit passes hooks"

# guarded path (guards.txt: frontend/** -> PRODUCT.md) without doc is rejected
mkdir -p frontend/src
echo 'export const x = 1;' > frontend/src/a.ts
git add -A
run git commit -q -m "feat: add x"
assert_eq 1 "$rc" "guarded change without doc is rejected"
assert_contains "$out" "doc-guard" "rejection comes from doc-guard"

# valid trailer passes; too-short reason does not
run git commit -q -m "feat: add x" -m "Docs-Unchanged: n/a"
assert_eq 1 "$rc" "short trailer rejected"
assert_contains "$out" "invalid Docs-Unchanged reason" "short trailer rejection names doc-guard"
run git commit -q -m "feat: add x" -m "Docs-Unchanged: PRODUCT.md is still accurate, constant only"
assert_eq 0 "$rc" "valid Docs-Unchanged trailer passes"

# knowledge lookup returns a seeded ADR
mkdir -p docs/adr
printf -- '---\npaths: [frontend/**]\nstatus: accepted\n---\n\n# ADR 0001 — Use React\n' > docs/adr/0001-use-react.md
run bash .ai/hooks/knowledge-index.sh
assert_eq 0 "$rc" "knowledge-index runs"
run bash .ai/hooks/knowledge-lookup.sh frontend/src/a.ts
assert_contains "$out" "- docs/adr/0001-use-react.md — ADR 0001 — Use React" "lookup returns seeded ADR"

# push-guard asks on a prefix-rule bypass
out="$(printf '%s' '{"tool_input":{"command":"git -C . push"}}' | CLAUDE_PROJECT_DIR="$T" bash .ai/hooks/push-guard.sh 2>&1)"
assert_contains "$out" '"permissionDecision":"ask"' "push-guard asks on git -C . push"

# unicode-guard rejects a planted zero-width space (U+200B)
printf 'hello\342\200\213world\n' > docs/planted.md
run bash .ai/hooks/unicode-guard.sh docs/planted.md
assert_eq 1 "$rc" "unicode-guard rejects zero-width char"
assert_contains "$out" "unicode-guard: docs/planted.md:1: U+200B-200F" "unicode-guard names file and range"
rm docs/planted.md

# second generate: only unchanged
run node "$CLI" generate --blueprint "$BP" --target "$T"
assert_eq 0 "$rc" "regenerate exits 0"
assert_eq "" "$(printf '%s\n' "$out" | grep -v '^unchanged ')" "regenerate prints only unchanged"
[ "$(printf '%s\n' "$out" | grep -c '^unchanged ')" -ge 1 ] && pass || fail "regenerate printed no unchanged lines"

finish
