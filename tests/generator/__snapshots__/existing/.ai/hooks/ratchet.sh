#!/usr/bin/env bash
# Ratchet: baselines (.ai/baseline/<name>.tsv) may only shrink.
#   check <name> <command>
#   update <name> <command> [--allow-grow]
#   verify-shrink <base> <head> [--approved]
#   suppressions <base> <head> [--approved]
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"

export LC_ALL=C
TAB="$(printf '\t')"
usage() { die "ratchet: usage: check <name> <cmd> | update <name> <cmd> [--allow-grow] | verify-shrink <base> <head> [--approved] | suppressions <base> <head> [--approved]"; }

# current <command>: normalised TSV (sorted multiset) of the command's stdout. Exit codes
# are ignored (linters exit non-zero on findings) except 126/127 (missing command).
# Lines without a leading "path:" (summaries like "Found 3 errors.") are dropped.
current() {
  local out rc
  out="$(bash -c "$1")"
  rc=$?
  if [ "$rc" -eq 126 ] || [ "$rc" -eq 127 ]; then
    echo "ratchet $name: command not found or not executable" >&2
    return 1
  fi
  printf '%s\n' "$out" |
    sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//' |
    grep -E '^[^:[:space:]]+:' |
    sed -E 's/^([^:]+):[0-9]+(:[0-9]+)?:/\1:/' |
    sed -E "s/^([^:]+):[[:space:]]*/\\1${TAB}/" |
    sort
  return 0
}

baseline_file() { echo "$(repo_root)/.ai/baseline/$1.tsv"; }

# Prints the file (or nothing) at <ref>:<path>; fails only on a bad ref.
blob() { # <ref> <path>
  git cat-file -e "$1:$2" 2>/dev/null || return 0
  git show "$1:$2"
}

# added_lines <old> <new>: lines in new beyond old, as multisets (duplicates count).
added_lines() { comm -13 <(printf '%s\n' "$1" | grep -v '^$' | sort) <(printf '%s\n' "$2" | grep -v '^$' | sort); }

[ $# -ge 1 ] || usage
sub="$1"; shift
case "$sub" in
  check)
    [ $# -eq 2 ] || usage
    name="$1"
    cur="$(current "$2")" || exit 1
    f="$(baseline_file "$name")" || exit 1
    old="$(cat "$f" 2>/dev/null)"
    new="$(added_lines "$old" "$cur")" || exit 1
    gone="$(added_lines "$cur" "$old")" || exit 1
    if [ -n "$new" ]; then
      while IFS= read -r l; do
        echo "ratchet $name: new violation: $(printf '%s' "$l" | sed "s/${TAB}/: /")"
      done <<EOT
$new
EOT
      exit 1
    fi
    if [ -n "$gone" ]; then
      n="$(printf '%s\n' "$gone" | wc -l | tr -d ' ')"
      echo "ratchet $name: $n fixed — run 'make ratchet-update' to lock in"
    fi
    exit 0
    ;;
  update)
    [ $# -ge 2 ] || usage
    name="$1" cmd="$2" grow=0
    shift 2
    case "${1:-}" in "") ;; --allow-grow) grow=1 ;; *) usage ;; esac
    cur="$(current "$cmd")" || exit 1
    f="$(baseline_file "$name")" || exit 1
    old="$(cat "$f" 2>/dev/null)"
    new="$(added_lines "$old" "$cur")" || exit 1
    if [ -n "$new" ] && [ "$grow" -ne 1 ]; then
      echo "ratchet $name: refusing to grow the baseline; new lines:" >&2
      printf '%s\n' "$new" >&2
      exit 1
    fi
    mkdir -p "$(dirname "$f")" || exit 1
    if [ -n "$cur" ]; then printf '%s\n' "$cur" > "$f"; else : > "$f"; fi
    exit 0
    ;;
  verify-shrink)
    [ $# -ge 2 ] || usage
    base="$1" head="$2" approved=0
    shift 2
    case "${1:-}" in "") ;; --approved) approved=1 ;; *) usage ;; esac
    files="$(changed_files_range "$base" "$head")" || exit 1
    mb="$(git merge-base "$base" "$head")" || exit 1
    bad=""
    while IFS= read -r p; do
      case "$p" in .ai/baseline/*.tsv) ;; *) continue ;; esac
      o="$(blob "$mb" "$p")" || exit 1
      n="$(blob "$head" "$p")" || exit 1
      a="$(added_lines "$o" "$n")" || exit 1
      [ -z "$a" ] || bad="$bad$(printf '%s\n' "$a" | sed "s|^|$p: grew: |")
"
    done <<EOT
$files
EOT
    if [ -n "$bad" ] && [ "$approved" -ne 1 ]; then
      printf '%s' "$bad" >&2
      echo "ratchet: baselines may only shrink — growth needs the 'ratchet-approved' label" >&2
      exit 1
    fi
    exit 0
    ;;
  suppressions)
    [ $# -ge 2 ] || usage
    base="$1" head="$2" approved=0
    shift 2
    case "${1:-}" in "") ;; --approved) approved=1 ;; *) usage ;; esac
    changed_files_range "$base" "$head" >/dev/null || exit 1
    diff="$(git -c core.quotepath=off diff -U0 --no-renames "$base...$head")" || exit 1
    pat='noqa|type:[[:space:]]*ignore|@ts-ignore|@ts-expect-error|@ts-nocheck|eslint-disable|nolint|#!?\[allow\('
    add="$(printf '%s\n' "$diff" | grep -E '^\+[^+]|^\+$' | grep -iE "$pat")"
    rem="$(printf '%s\n' "$diff" | grep -E '^-[^-]|^-$' | grep -iE "$pat")"
    na=0; nr=0
    [ -z "$add" ] || na="$(printf '%s\n' "$add" | wc -l | tr -d ' ')"
    [ -z "$rem" ] || nr="$(printf '%s\n' "$rem" | wc -l | tr -d ' ')"
    dels="$(git -c core.quotepath=off diff --name-only --no-renames --diff-filter=D "$base...$head")" || exit 1
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      b="${p##*/}"
      case "$b" in test_* | *_test.* | *.test.* | *.spec.*) echo "deleted test file: $p"; continue ;; esac
      case "$p" in tests/* | */tests/*) echo "deleted test file: $p" ;; esac
    done <<EOT
$dels
EOT
    if [ "$na" -gt "$nr" ] && [ "$approved" -ne 1 ]; then
      echo "ratchet: suppressions grew (+$na/-$nr); added:" >&2
      printf '%s\n' "$add" >&2
      exit 1
    fi
    exit 0
    ;;
  *) usage ;;
esac
