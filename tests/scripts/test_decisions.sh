#!/usr/bin/env bash
. "$(dirname "$0")/lib.sh"
C=.ai/hooks/pr-check.sh
cd "$(mk_repo)"

# body [decisions] [overrides] [deps] [criteria]: full PR body with the ten sections
body() {
  cat <<EOT
## Problem
p
## Solution
s
## Acceptance criteria
${4:-- [x] c — seen}
## Manual test steps
m
## Assumptions made without asking
<!-- x -->
## Duplicates / related PRs checked
d
## New dependencies
${3:-None}
## Decisions made
${1:-}
## Guard overrides
${2:-}
## Knowledge added
k
EOT
}

git commit -q --allow-empty -m "chore: init"
git branch base

# complete body, no changes
body >b.txt
assert_exit 0 "clean body" -- bash $C b.txt base HEAD
out="$(bash $C b.txt base HEAD 2>&1)"
assert_contains "$out" "overrides: 0" "prints overrides: 0"

# missing heading
grep -v '^## Knowledge added' b.txt >nh.txt
assert_exit 1 "missing heading" -- bash $C nh.txt base HEAD
out="$(bash $C nh.txt base HEAD 2>&1)"
assert_contains "$out" "## Knowledge added" "names missing heading"

# usage / missing base
assert_exit 1 "no args" -- bash $C
out="$(bash $C b.txt nope HEAD 2>&1)"
assert_contains "$out" "fetch full history" "missing base is loud"

# ADR added
mkdir -p docs/adr
printf -- '---\nstatus: accepted\npaths: [a/**]\n---\n# x\n' >docs/adr/0001-use-x.md
git add -A; git commit -q -m "docs: adr"
body "- 0001-use-x.md: chose x" >b.txt
assert_exit 0 "ADR listed" -- bash $C b.txt base HEAD
body "nothing" >b.txt
assert_exit 1 "ADR not listed" -- bash $C b.txt base HEAD
body "" "- 0001-use-x.md" >b.txt
assert_exit 1 "ADR mentioned outside Decisions" -- bash $C b.txt base HEAD

# ADR superseded
git branch base2
printf -- '---\nstatus: superseded\npaths: [a/**]\n---\n# x\n' >docs/adr/0001-use-x.md
git commit -q -am "docs: supersede"
body "- 0002-other.md" >b.txt
assert_exit 1 "superseded ADR not listed" -- bash $C b.txt base2 HEAD
body "- 0001-use-x.md superseded" >b.txt
assert_exit 0 "superseded ADR listed" -- bash $C b.txt base2 HEAD

# override trailer
git branch base3
git commit -q --allow-empty -m "feat: y" -m "Docs-Unchanged: internal refactor, public behavior is untouched"
body >b.txt
assert_exit 1 "override not reported" -- bash $C b.txt base3 HEAD
body "" "- internal refactor, public behavior is untouched" >b.txt
assert_exit 0 "override reported" -- bash $C b.txt base3 HEAD
out="$(bash $C b.txt base3 HEAD 2>&1)"
assert_contains "$out" "overrides: 1" "prints overrides: 1"

# lockfile
git branch base4
echo '{}' >package-lock.json
git add -A; git commit -q -m "build: lock"
body "" "" None >b.txt
assert_exit 1 "lockfile + None" -- bash $C b.txt base4 HEAD
body "" "" "<!-- none -->" >b.txt
assert_exit 1 "lockfile + comment only" -- bash $C b.txt base4 HEAD
body "" "" "- left-pad 1.0 (tiny helper)" >b.txt
assert_exit 0 "lockfile + listed" -- bash $C b.txt base4 HEAD
# acceptance criteria
body "" "" "" "- [x] a — seen
- [ ] b" >b.txt
assert_exit 1 "unchecked criterion" -- bash $C b.txt HEAD HEAD
out="$(bash $C b.txt HEAD HEAD 2>&1)"
assert_contains "$out" "- [ ] b" "names the unchecked criterion"
body "" "" "" None >b.txt
assert_exit 0 "no criteria (None)" -- bash $C b.txt HEAD HEAD
grep -v '^## Acceptance criteria' b.txt >nh.txt
assert_exit 1 "missing criteria heading" -- bash $C nh.txt HEAD HEAD
finish
