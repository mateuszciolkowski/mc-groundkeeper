#!/usr/bin/env bash
# Run every tests/e2e flow; non-zero if any fails.
dir="$(cd "$(dirname "$0")" && pwd)"
rc=0
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
for t in greenfield existing; do
  echo "== $t"
  bash "$dir/$t.sh" || rc=1
done
exit $rc
