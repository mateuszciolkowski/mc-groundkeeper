#!/usr/bin/env bash
# Run every tests/scripts/test_*.sh; non-zero if any fails.
dir="$(cd "$(dirname "$0")" && pwd)"
rc=0
for t in "$dir"/test_*.sh; do
  [ -e "$t" ] || continue
  echo "== $(basename "$t")"
  bash "$t" || rc=1
done
exit $rc
