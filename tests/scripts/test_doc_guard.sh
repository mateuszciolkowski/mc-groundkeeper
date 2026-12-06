#!/usr/bin/env bash
# doc-guard + lib.sh behaviour. bash 3.2 compatible.
. "$(dirname "$0")/lib.sh"

G=.ai/hooks/doc-guard.sh
setup() { # prints nothing; caller already cd'd
  mkdir -p src docs
  printf 'src/** -> docs/api.md\ndocs/contracts/** -> docs/contracts\n' > .ai/guards.txt
  git add .ai/guards.txt
}
run() { out="$("$@" 2>&1)"; rc=$?; }
run_t() { out="$( ("$@" & p=$!; (sleep 5; kill $p 2>/dev/null) & wait $p) 2>&1)"; rc=$?; } # watchdog: no GNU timeout on macOS

cd "$(mk_repo)"; setup
echo a > src/a.py; git add src/a.py
run bash $G --staged
assert_eq 1 "$rc" "src only -> violation"
assert_contains "$out" "update docs/api.md" "violation names doc"
echo d > docs/api.md; git add docs/api.md
run bash $G --staged
assert_eq 0 "$rc" "src + doc -> ok"

cd "$(mk_repo)"; setup
mkdir -p docs/contracts; echo c > docs/contracts/x.md; git add docs/contracts/x.md
run bash $G --staged
assert_eq 0 "$rc" "doc dir rule satisfied by file under it"

cd "$(mk_repo)"; setup
echo a > src/a.py; git add src/a.py
run bash $G --staged --msg-text "$(printf 'feat: x\n\nDocs-Unchanged: renamed a private helper inside src/a.py, public API unchanged')"
assert_eq 0 "$rc" "valid override"
run bash $G --staged --msg-text "$(printf 'feat: x\n\nDocs-Unchanged: n/a')"
assert_eq 2 "$rc" "deny-listed reason"
run bash $G --staged --msg-text "$(printf 'feat: x\n\nDocs-Unchanged: 0123456789')"
assert_eq 2 "$rc" "short reason"
printf 'feat: x\n\nDocs-Unchanged: renamed a private helper inside src/a.py, public API unchanged\n' > m.txt
run bash $G --staged --msg-file m.txt
assert_eq 0 "$rc" "msg-file override"

cd "$(mk_repo)"; setup
echo a > "src/my file.py"; git add "src/my file.py"
run bash $G --staged
assert_eq 1 "$rc" "space file violation"
n=$(printf '%s\n' "$out" | grep -o 'src/my file.py' | wc -l | tr -d ' ')
assert_eq 1 "$n" "space file named exactly once"

cd "$(mk_repo)"; setup
echo a > src/a.py
run bash $G --worktree
assert_eq 0 "$rc" "untracked-only worktree has no changes vs HEAD-less index"
git add src/a.py; git commit -qm "feat: a"
echo b >> src/a.py
run bash $G --worktree
assert_eq 1 "$rc" "worktree modification -> violation"
printf 'src/a.py\n' > files.txt
run bash $G --files files.txt
assert_eq 1 "$rc" "--files violation"

cd "$(mk_repo)"; setup
echo a > src/a.py; git add src/a.py; git commit -qm "feat: a"
run bash $G --range deadbeef HEAD
assert_eq 1 "$rc" "missing base ref"
assert_contains "$out" "fetch full history" "missing base hint"
echo b > src/b.py; echo d > docs/api.md; git add -A; git commit -qm "feat: b"
run bash $G --range HEAD~1 HEAD
assert_eq 0 "$rc" "range with doc ok"
echo c > src/c.py; git add -A; git commit -q -m "feat: c" -m "Docs-Unchanged: renamed a private helper inside src/c.py, public API unchanged"
run bash $G --range HEAD~1 HEAD
assert_eq 0 "$rc" "range override from commit msg"

# fix round 1 regressions
cd "$(mk_repo)"; setup
echo a > src/a.py; git add -A; git commit -qm "feat: a"
git checkout -q --orphan other; git rm -rqf . >/dev/null 2>&1; mkdir -p .ai; echo x > x.txt; git add x.txt; git commit -qm "chore: orphan"
orphan_base=$(git rev-parse HEAD); git checkout -q main
run bash $G --range "$orphan_base" main
assert_eq 1 "$rc" "no merge base fails closed"
assert_contains "$out" "fetch full history" "no merge base hint"

cd "$(mk_repo)"; setup
run_t bash $G --range HEAD
assert_eq 1 "$rc" "--range missing arg dies (not hang)"
run_t bash $G --staged --msg-text
assert_eq 1 "$rc" "--msg-text missing arg dies"
run_t bash $G --files
assert_eq 1 "$rc" "--files missing arg dies"

# rules come from the index / base commit, not a deleted worktree file
cd "$(mk_repo)"; setup
git add -A; git commit -qm "chore: init"
git rm -q .ai/guards.txt; echo a > src/a.py; git add src/a.py
run bash $G --staged
assert_eq 1 "$rc" "deleted guards.txt: rules fall back to HEAD"
cd "$(mk_repo)"; setup
git add -A; git commit -qm "chore: init"
git rm -q .ai/guards.txt; echo a > src/a.py; git add -A; git commit -qm "feat: drop rules"
run bash $G --range HEAD~1 HEAD
assert_eq 1 "$rc" "range reads rules from base"
cd "$(mk_repo)"
echo a > a.txt; git add a.txt
run bash $G --staged
assert_eq 0 "$rc" "no rules: exit 0"
assert_contains "$out" "no .ai/guards.txt found" "no rules: loud warning"

# CRLF / trailing whitespace in guards.txt: the rule stays satisfiable
cd "$(mk_repo)"; mkdir -p src docs
printf 'src/** -> docs/api.md \r\n' > .ai/guards.txt; git add .ai/guards.txt
echo a > src/a.py; echo d > docs/api.md; git add src/a.py docs/api.md
run bash $G --staged
assert_eq 0 "$rc" "CRLF + trailing space guards.txt: doc change satisfies rule"
git rm -q --cached docs/api.md
run bash $G --staged
assert_eq 1 "$rc" "CRLF guards.txt: rule still enforced"

# lib.sh helpers
. .ai/hooks/lib.sh
glob_match "a/b/c.py" "a/**" && pass || fail "glob ** crosses /"
glob_match "a/b.py" "b/**" && fail "glob mismatch" || pass
assert_eq "x y" "$(printf '{"a":"q","tool_input":{"file_path":"x y"}}' | json_field file_path)" "json_field"
assert_eq 'a"b\c' "$(printf '{"k":"a\\"b\\\\c"}' | json_field k)" "json_field escapes"
valid_override_reason "short" && fail "short reason" || pass
valid_override_reason "  NONE  " && fail "deny" || pass
valid_override_reason "this is a long enough and honest reason" && pass || fail "good reason"
finish
