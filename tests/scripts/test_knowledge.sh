#!/usr/bin/env bash
# knowledge-index / knowledge-lookup / oq-check behaviour. bash 3.2 compatible.
. "$(dirname "$0")/lib.sh"

IDX=.ai/hooks/knowledge-index.sh
LKP=.ai/hooks/knowledge-lookup.sh
OQ=.ai/hooks/oq-check.sh
run() { out="$("$@" 2>&1)"; rc=$?; }
entry() { # <file> <paths-inline> <title> [extra front matter]
  mkdir -p "$(dirname "$1")"
  printf -- '---\npaths: [%s]\nowner: team\n%s---\n\n# %s\n' "$2" "${4:-}" "$3" > "$1"
}

cd "$(mk_repo)"
entry docs/adr/0001-a.md "src/billing/**" "ADR 0001 — Billing split" "status: accepted
"
entry docs/adr/0002-b.md "src/**, other/z/**" "ADR 0002 — Layout" "status: accepted
"
entry docs/lessons/2026-01-x.md "src/billing/**" "Lesson X"
entry docs/adr/README.md "src/**" "README"
entry docs/adr/TEMPLATE.md "src/**" "TEMPLATE"
entry docs/areas/empty.md "" "No paths"
run bash $IDX
assert_eq 0 "$rc" "index builds"
assert_eq 4 "$(wc -l < .ai/knowledge-index.txt | tr -d ' ')" "4 lines (2 globs in ADR 0002), README/TEMPLATE/empty excluded"
assert_eq "$(LC_ALL=C sort .ai/knowledge-index.txt)" "$(cat .ai/knowledge-index.txt)" "sorted"
assert_contains "$(cat .ai/knowledge-index.txt)" "$(printf 'src/billing/**\tdocs/adr/0001-a.md\tADR 0001 — Billing split')" "tsv line"

run bash $LKP src/billing/x.py
assert_contains "$out" "- docs/adr/0001-a.md — ADR 0001 — Billing split" "lookup adr1"
assert_contains "$out" "- docs/adr/0002-b.md — ADR 0002 — Layout" "lookup adr2"
assert_contains "$out" "- docs/lessons/2026-01-x.md — Lesson X" "lookup lesson"
run bash $LKP other/y.py
assert_eq "" "$out" "no match prints nothing"
run bash $LKP "$(git rev-parse --show-toplevel)/src/billing/x.py"
assert_contains "$out" "- docs/adr/0001-a.md" "absolute path under repo matches"
run bash $LKP ./src/billing/x.py
assert_contains "$out" "- docs/adr/0001-a.md" "./ prefix stripped"
run bash $LKP /elsewhere/src/billing/x.py
assert_eq "0:" "$rc:$out" "outside repo prints nothing, exit 0"

entry docs/areas/spaced.md "docs/my area/**" "Spaced area"
run bash $LKP "docs/my area/a.md"
assert_contains "$out" "- docs/areas/spaced.md — Spaced area" "glob with space (rebuilt as stale)"

entry docs/adr/0001-a.md "src/billing/**" "ADR 0001 — Renamed" "status: accepted
"
run bash $LKP src/billing/x.py
assert_contains "$out" "ADR 0001 — Renamed" "stale index rebuilt"
rm .ai/knowledge-index.txt
run bash $LKP src/billing/x.py
assert_contains "$out" "ADR 0001 — Renamed" "missing index rebuilt"

# oq-check
cd "$(mk_repo)"
run bash $OQ
assert_eq 0 "$rc" "no file, no markers -> 0"
mkdir -p src docs
echo '# TODO(OQ-9) fix' > src/a.py
git add -A
run bash $OQ
assert_eq 1 "$rc" "marker without file -> 1"
assert_contains "$out" "OQ-9" "names OQ-9"
printf '## OQ-1 — q\nStatus: open\nScope: code\n' > docs/open-questions.md
git add -A
run bash $OQ
assert_eq 1 "$rc" "marker without entry + open code entry without marker"
assert_contains "$out" "OQ-9" "names missing entry"
assert_contains "$out" "OQ-1" "names unmarked open entry"
printf '## OQ-9 — q\nStatus: open\nScope: code\n\n## OQ-1 — g\nStatus: open\nScope: global\n\n## OQ-2 — r\nStatus: resolved → ADR 0003\nScope: code\n' > docs/open-questions.md
git add -A
run bash $OQ
assert_eq 0 "$rc" "consistent -> 0"
finish
