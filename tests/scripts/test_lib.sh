#!/usr/bin/env bash
# Self-test for the bash test harness.
. "$(dirname "$0")/lib.sh"

assert_eq a a "assert_eq equal strings"
assert_contains "hello world" "wor" "assert_contains substring"
assert_exit 1 "assert_exit false" -- false
r=$(mk_repo)
assert_eq true "$(cd "$r" && git rev-parse --is-inside-work-tree)" "mk_repo is a git work tree"
finish
