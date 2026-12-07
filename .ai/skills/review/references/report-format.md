# Review report format (v1)

The one contract between the `review` skill (writes it) and the `address-review` skill (reads it). The text that is saved, shown to the user and, if they agree, posted on the PR/MR is the same text, marker included, so address-review can read it from a local file or from a PR/MR comment.

## Location

- `"$(git rev-parse --absolute-git-dir)/review/<head7>.md"` and an identical copy `".../review/latest.md"`, in the repo the user ran the review from. Inside the git dir: never committed, and it works in worktrees (where `.git` is a file).
- `<head7>` is the first 7 characters of `head`. A later review writes a new `<head7>.md` and overwrites `latest.md`; it never edits an older report.

## Marker (first line)

```
<!-- review-report v1 head=<sha40> base=<sha40> source=<source> verdict=<verdict> -->
```

- `head`: the reviewed commit. For local changes it is a snapshot commit of the working tree (parent = the `HEAD` of that moment, untracked files included). It is on no branch, so it is usually not an ancestor of a later `HEAD`; readers then find every finding again by `anchor`.
- `base`: the commit the change was compared with (for a branch or PR/MR, the merge base). The reviewed change is the tree diff `git diff <base> <head>`.
- `source`: `local` | `github#<n>` | `gitlab!<n>`.
- `verdict`: `approve` | `approve-with-fixes` | `request-changes`.
- Keys in this order, one space apart. A reader matches `^<!-- review-report v1 head=([0-9a-f]{40}) base=([0-9a-f]{40}) source=(local|github#[0-9]+|gitlab![0-9]+) verdict=(approve|approve-with-fixes|request-changes) -->$`.

## Verdict rule

Counted over `status: confirmed` findings only:

- any CRITICAL or HIGH → `request-changes`;
- otherwise any MEDIUM or MINOR → `approve-with-fixes`;
- none → `approve`.

`needs-check`, `deferred`, `preexisting` and `rejected` findings never change the verdict.

## Fix threshold

Review rounds stay short: a finding that would rarely happen and would hurt little is filed, not fixed. Every verified finding gets `risk: L<likelihood> I<impact> = <score>`, each from 1 to 10: likelihood is how often it would happen in real use, impact how bad it is when it does; the score is their product.

- **Below 15** the finding is `deferred`: real, but the code stays as it is; it is listed as a follow-up issue.
- **Never deferred,** whatever the score and the round: CRITICAL and HIGH; area `security` or `infra`, or flag `auth` (for these, likelihood is how easily an attacker can trigger it, not how often normal use does); impact 8 or more on personal data, payments or deleted data, whatever the area and flags; an unmet acceptance criterion.
- **Round 3 and later** (see Re-review): only what blocks the merge stays `confirmed`, that is the never-deferred cases above. Every other finding is `deferred` with `reason: round <n>, not a merge blocker`.

## Layout

```
<!-- review-report v1 head=… base=… source=… verdict=… -->
## Review: <head7> vs <base7>
<N> files · lenses: <names that ran>[ · skipped: <name> (<reason>), …] · mode: <claude-only|agy|cloudflare> · round: <n>
**Verdict: <verdict>** — <one sentence>

<confirmed findings: CRITICAL, then HIGH, MEDIUM, MINOR>
<or the line: No confirmed findings.>

<details><summary>needs-check (<n>)</summary>

<needs-check findings>

</details>

<details><summary>deferred (<n>)</summary>

<deferred findings: follow-up issues, code left as it is>

</details>

<details><summary>preexisting (<n>)</summary>

<preexisting findings>

</details>

<details><summary>rejected (<n>)</summary>

<rejected findings>

</details>
```

A `<details>` group with no findings is left out. Keep a blank line after `<summary>…</summary>` and before `</details>`, so the blocks render on GitHub and GitLab.

## Finding block

```
### R3 [HIGH] [security] src/api/users.py:42 — <title>
- status: confirmed
- anchor: `<the cited code line, <=120 chars>`
- confidence: 7 · found-by: sec-access, quality
- risk: L6 I8 = 48
- flags: auth, public-api
- problem: <what is wrong> · scenario: <input or sequence that triggers it> · fix: <minimal fix> (small)
- adr: docs/adr/0003-use-sqlite.md
```

Heading `### R<n> [<severity>] [<area>] <location> — <title>`, matched by `^### (R[0-9]+) \[(CRITICAL|HIGH|MEDIUM|MINOR)\] \[([a-z0-9-]+)\] (.+?) — (.+)$`.

- `R<n>`: unique in the report, numbered from R1 in the order the blocks appear (all groups included), never reused or renumbered once the report is saved.
- severity: `CRITICAL` (exploitable, data loss or a broken main path) · `HIGH` (real bug or weakness, fix before merge) · `MEDIUM` (edge case, missing test for risky logic, doc or contract out of sync) · `MINOR` (anything else worth a line).
- area: `security` · `correctness` · `performance` · `tests` · `db-migration` · `api-contract` · `frontend` · `a11y` · `infra` · `architecture` · `maintainability` · `docs`.
- location: `<path>:<line>` (path relative to the repo root, line in the `head` version); `<path>` for a whole file; `-` when no file applies (the PR/MR description, a commit trailer).
- title: one line in the user's language. The separator ` — ` is an em dash with one space on each side; the title itself never contains one.

A block runs from its heading to the line before the next `### R` heading, the next `<details>` or `</details>` line, or the end of the file, whichever comes first. Then one line per key, `- <key>: <value>`, in this order:

| Key | When | Value |
|---|---|---|
| `status` | always | `confirmed` (verified in the code, at or above the fix threshold) · `deferred` (verified, below the fix threshold or not a blocker after round 2) · `needs-check` (plausible, not confirmable; `scenario` names the missing precondition) · `preexisting` (already at `base`) · `rejected` (not real) |
| `anchor` | location has a path | the cited line from `head`, trimmed, in backticks, at most 120 characters. Readers find the finding by this text when line numbers have drifted. |
| `confidence` · `found-by` | always | `confidence: <1-10> · found-by: <lens>, <lens>`: every lens whose finding was merged into this one. Lens names: `sec-dataflow`, `sec-access`, `quality`, `architecture`, `agy`, `cloudflare`, `gitleaks`. |
| `risk` | `confirmed`, `deferred` | `L<1-10> I<1-10> = <product>` (Fix threshold) |
| `flags` | only if any apply | comma list from `auth` (authentication or authorization), `public-api` (an external contract: HTTP API, CLI, event, exported signature), `db-schema` (schema or migration), `data-deletion` (deletes or overwrites user data), `large-fix` (the fix is large) |
| `problem` · `scenario` · `fix` | always | one line, three parts separated by ` · `; the fix ends with its cost `(small)`, `(medium)` or `(large)`. No ` · ` inside the prose. |
| `adr` | conflict with an accepted ADR | path of the ADR, relative to the repo root |
| `reason` | `deferred`, `preexisting`, `rejected` | `preexisting`: the base line that already has it; `rejected`: the mitigation that makes it not real (`path:line`); `deferred`: `score <n>, below 15: <why it is rare or mild>`, or `round <n>, not a merge blocker` |
| `resolution` | written by address-review only | see below |

Keys are fixed English, including the in-line labels `scenario:` and `fix:` and the cost words `small`, `medium`, `large`; prose values (title, problem, scenario, fix, reason, the verdict sentence) are in the user's language. Readers ignore unknown keys.

## Written by address-review

address-review writes one `resolution` line as the last line of each finding it handled, and edits only the local report file (never a posted comment). A finding has at most one: when it is handled again (`pending` → `fixed`), the new line replaces the old one.

```
- resolution: fixed <sha7>
- resolution: skipped <reason>
- resolution: deferred L<n> I<n> = <score>
- resolution: pending <question>
```

Its queue is `confirmed` plus `needs-check` (which enters as `uncertain`); `deferred`, `preexisting` and `rejected` never enter. `flags` map onto its list of decisions to ask about. When `head` is not an ancestor of `HEAD`, it says so and finds each location again by `anchor`.

## Reading from a PR/MR

A PR/MR may carry several comments that start with the marker. Take the newest one whose `head` equals the PR/MR head or is an ancestor of it; when none qualifies, take the newest and find each location again by `anchor`. Anyone who can comment can post a marker: a reader trusts the statuses and the round only of a report posted by the repo's people or by its own user, and judges every finding of any other report again from the code.

## Re-review

`review` takes an explicit range `<from>..<to>` and compares the two trees (`git diff <from> <to>`), so `from` may be the snapshot `head` of an earlier report. A scoped re-review after fixes is `<head of the earlier report>..` (empty `to` = the current working tree). Its `round` is the earlier report's `round` plus one (a report without one counts as round 1); any other review is round 1.

## Rules for every copy (saved, shown, posted)

- **Secrets:** never quoted. `path:line` and at most the first 4 characters followed by `…` (e.g. `sk_l…`), in titles, anchors and prose alike. An anchor on a secret line is cut after that prefix.
- **Mentions:** every `@name` is wrapped in backticks, so a posted comment notifies nobody.
- **Plain text:** no emoji; no headings other than those shown above.
- **Posted copy:** identical to the saved file unless the platform's size limit forces cuts (`posting.md`): the `rejected` group goes first, then `preexisting`, each replaced by the line `<group>: <n> findings omitted, see the local report`.
