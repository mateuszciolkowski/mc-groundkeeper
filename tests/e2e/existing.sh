#!/usr/bin/env bash
# Existing-repo flow: generator must not touch pre-existing files. bash 3.2 compatible.
. "$(dirname "$0")/../scripts/lib.sh"

CLI="$KIT_ROOT/generator/cli.mjs"
BP="$KIT_ROOT/examples/existing.blueprint.json"
run() { out="$("$@" 2>&1)"; rc=$?; }
sha() { if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$@"; else sha256sum "$@"; fi; }
hashes() { find . -type f -not -path './.git/*' | LC_ALL=C sort | while IFS= read -r f; do sha "$f"; done; }

T="$(mktemp -d "$KIT_TMP/existing.XXXXXX")"
cp -R "$(dirname "$0")/fixtures/existing-app/." "$T/"
cd "$T" || exit 1
before="$(hashes)"
git init -q -b main . 2>/dev/null || { git init -q . && git symbolic-ref HEAD refs/heads/main; }

run node "$CLI" generate --blueprint "$BP" --target "$T"
assert_eq 3 "$rc" "conflicts exit 3"
assert_contains "$out" "conflict AGENTS.md" "AGENTS.md reported as conflict"
[ -f AGENTS.md.new ] && pass || fail "AGENTS.md.new written"
# the generator emits no root Makefile (agent targets live in .ai/make/agent.mk)
case "$out" in *"Makefile"*) fail "Makefile must not be touched/listed: $out" ;; *) pass ;; esac
[ -f .ai/make/agent.mk ] && pass || fail ".ai/make/agent.mk generated"
[ ! -f Makefile.new ] && pass || fail "no Makefile.new"

# every pre-existing file is byte-identical
preexisting() { printf '%s\n' "$(hashes)" | while IFS= read -r l; do
  printf '%s\n' "$before" | grep -qxF "$l" && printf '%s\n' "$l"; done; }
assert_eq "$before" "$(preexisting)" "all pre-existing file hashes unchanged"
snap="$(hashes; ls -la .git/hooks)"

run bash .ai/hooks/install-git-hooks.sh
assert_contains "$out" "husky" "installer reports husky"
assert_eq "" "$(git config --get core.hooksPath)" "installer left core.hooksPath unset"
assert_eq "$snap" "$(hashes; ls -la .git/hooks)" "installer changed no files or .git/hooks"
assert_eq "$before" "$(preexisting)" "pre-existing hashes unchanged after installer"

finish
