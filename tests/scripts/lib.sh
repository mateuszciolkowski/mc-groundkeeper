#!/usr/bin/env bash
# Shared harness for bash tests. Source it: . "$(dirname "$0")/lib.sh"
# bash 3.2 compatible.

KIT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PASS=0
FAIL=0

# One temp base per sourcing shell; removed on exit. mk_repo makes subdirs,
# so it also works inside $(...) (a trap there would delete the repo early).
KIT_TMP="$(mktemp -d "${TMPDIR:-/tmp}/kit-test.XXXXXX")"
trap 'rm -rf "$KIT_TMP"' EXIT

pass() { PASS=$((PASS + 1)); }
fail() { FAIL=$((FAIL + 1)); echo "FAIL: $1" >&2; }

mk_repo() {
  local d
  d="$(mktemp -d "$KIT_TMP/repo.XXXXXX")"
  (
    cd "$d" || exit 1
    git init -q -b main . 2>/dev/null || { git init -q . && git symbolic-ref HEAD refs/heads/main; }
    git config user.name "Test"
    git config user.email "test@example.com"
    git config init.defaultBranch main
    if [ -d "$KIT_ROOT/templates/.ai/hooks" ]; then
      mkdir -p .ai
      cp -R "$KIT_ROOT/templates/.ai/hooks" .ai/hooks
    fi
  ) || return 1
  cd "$d" || return 1
  echo "$d"
}

assert_eq() { # expected actual msg
  if [ "$1" = "$2" ]; then pass; else fail "$3 (expected '$1', got '$2')"; fi
}

assert_contains() { # haystack needle msg
  case "$1" in *"$2"*) pass ;; *) fail "$3 ('$2' not in '$1')" ;; esac
}

assert_exit() { # code msg -- cmd...
  local code="$1" msg="$2" rc
  shift 2
  [ "$1" = "--" ] && shift
  "$@" >/dev/null 2>&1
  rc=$?
  if [ "$rc" -eq "$code" ]; then pass; else fail "$msg (expected exit $code, got $rc)"; fi
}

finish() {
  echo "passed=$PASS failed=$FAIL"
  [ "$FAIL" -eq 0 ]
  exit $?
}
