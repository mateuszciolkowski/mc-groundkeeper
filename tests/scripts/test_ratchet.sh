#!/usr/bin/env bash
# ratchet.sh behaviour. bash 3.2 compatible.
. "$(dirname "$0")/lib.sh"

R=.ai/hooks/ratchet.sh
run() { out="$("$@" 2>&1)"; rc=$?; }
mkcmd() { printf '#!/bin/sh\n' > lint.sh; for l in "$@"; do printf 'echo "%s"\n' "$l" >> lint.sh; done; echo 'exit 3' >> lint.sh; }

cd "$(mk_repo)"
mkcmd "a.py:3:1: E1 x"
run bash $R check lint "sh lint.sh"
assert_eq 1 "$rc" "empty baseline + finding -> 1"
assert_contains "$out" "ratchet lint: new violation: a.py: E1 x" "names violation"
run bash $R update lint "sh lint.sh"
assert_eq 1 "$rc" "update growing without --allow-grow"
run bash $R update lint "sh lint.sh" --allow-grow
assert_eq 0 "$rc" "update --allow-grow"
assert_eq "$(printf 'a.py\tE1 x')" "$(cat .ai/baseline/lint.tsv)" "baseline is TSV with tab after path"
run bash $R check lint "sh lint.sh"
assert_eq 0 "$rc" "baselined -> 0"
mkcmd "a.py:9:4: E1 x"
run bash $R check lint "sh lint.sh"
assert_eq 0 "$rc" "line number change tolerated"
mkcmd "a.py:9:4: E1 x" "b.py:1: E2 y"
run bash $R check lint "sh lint.sh"
assert_eq 1 "$rc" "new finding -> 1"
assert_contains "$out" "b.py: E2 y" "names new finding"
mkcmd
run bash $R check lint "sh lint.sh"
assert_eq 0 "$rc" "removed -> 0"
assert_contains "$out" "1 fixed" "reports fixed"
run bash $R update lint "sh lint.sh"
assert_eq 0 "$rc" "shrinking update ok"
assert_eq "" "$(cat .ai/baseline/lint.tsv)" "baseline emptied"
run bash $R check
assert_eq 1 "$rc" "check without args"
run bash $R update lint
assert_eq 1 "$rc" "update without command"
run bash $R bogus
assert_eq 1 "$rc" "unknown subcommand"

# verify-shrink + suppressions
cd "$(mk_repo)"
mkdir -p .ai/baseline tests src
printf 'a.py\tE1 x\n' > .ai/baseline/lint.tsv
echo 'x = 1' > src/a.py; echo 't' > tests/test_x.py
git add -A; git commit -q -m base; git branch base
printf 'a.py\tE1 x\nb.py\tE2 y\n' > .ai/baseline/lint.tsv
echo 'x = 1  # noqa' > src/a.py
git rm -q tests/test_x.py
git add -A; git commit -q -m grow
run bash $R verify-shrink base HEAD
assert_eq 1 "$rc" "baseline growth -> 1"
assert_contains "$out" "b.py" "names added line"
run bash $R verify-shrink base HEAD --approved
assert_eq 0 "$rc" "approved growth -> 0"
run bash $R verify-shrink base
assert_eq 1 "$rc" "verify-shrink missing head"
run bash $R verify-shrink nope HEAD
assert_eq 1 "$rc" "verify-shrink bad ref"
run bash $R suppressions base HEAD
assert_eq 1 "$rc" "added noqa -> 1"
assert_contains "$out" "noqa" "lists suppression"
assert_contains "$out" "deleted test file: tests/test_x.py" "reports deleted test"
run bash $R suppressions base HEAD --approved
assert_eq 0 "$rc" "approved suppression -> 0"
git checkout -q base; git checkout -q -b swap
echo 'x = 1  # noqa' > src/a.py; git commit -qam s1; git branch mid
echo 'y = 1  # noqa' > src/a.py; git commit -qam s2
run bash $R suppressions mid HEAD
assert_eq 0 "$rc" "one added one removed -> 0"
run bash $R suppressions nope HEAD
assert_eq 1 "$rc" "suppressions bad ref"

# fix round 1: multiset, missing command, summary lines
cd "$(mk_repo)"
mkcmd "a.py:3: E1 x" "Found 1 error."
run bash $R update lint "sh lint.sh" --allow-grow
assert_eq "$(printf 'a.py\tE1 x')" "$(cat .ai/baseline/lint.tsv)" "summary line not in baseline"
mkcmd "a.py:3: E1 x" "a.py:4: E1 x" "a.py:5: E1 x"
run bash $R check lint "sh lint.sh"
assert_eq 1 "$rc" "extra copies of baselined finding -> 1"
assert_eq 2 "$(printf '%s\n' "$out" | grep -c 'new violation')" "reports the 2 new copies"
run bash $R update lint "sh lint.sh"
assert_eq 1 "$rc" "update refuses duplicate growth"
run bash $R check lint "nonexistent-linter-xyz ."
assert_eq 1 "$rc" "missing linter fails check"
assert_contains "$out" "command not found or not executable" "missing linter message"
run bash $R update lint "nonexistent-linter-xyz ."
assert_eq 1 "$rc" "missing linter fails update"
assert_eq "$(printf 'a.py\tE1 x')" "$(cat .ai/baseline/lint.tsv)" "baseline untouched after missing linter"

# suppression variants
for v in '# NOQA' '# type:ignore' '#![allow(clippy::all)]' '// @ts-nocheck' '# type:  ignore'; do
  cd "$(mk_repo)"; mkdir -p src; echo 'x = 1' > src/a.py; git add -A; git commit -q -m b; git branch base
  printf 'x = 1 %s\n' "$v" > src/a.py; git commit -qam v
  run bash $R suppressions base HEAD
  assert_eq 1 "$rc" "suppression variant '$v'"
done

finish
