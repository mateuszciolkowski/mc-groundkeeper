# Pieces

The full setup is every piece. A team can also take only the pieces it needs, one at a time, fitted to the repo as it is: `pieces` in the blueprint lists them, and the generator emits only their files and wiring. No `pieces` key means all of them.

| Piece | What lands in the repo | Agent-written, fitted to this repo |
|---|---|---|
| `instructions` | `AGENTS.md`, `CLAUDE.md`, per-component guides, `docs/README.md`, session orientation hook, `audit-repo` skill, adapters | the facts in `AGENTS.md` from the detection and answers |
| `doc-guard` | `.ai/guards.txt`, the doc guard in the commit hook, the git commit-msg hook and the Stop hook, `make guard` | the co-change rules: narrow globs from the detected structure (routes → API doc, CLI → usage doc, env → `.env.example`) |
| `entity-docs` | `doc-guard` plus the `database-docs` skill | a rule `<models glob> -> docs/database` (and one for migrations), `docs/database/README.md` with one row per existing table, one `docs/database/<table>.md` per existing table, and the sync test from the stack's recipe (`## Database docs sync test`) |
| `knowledge` | `docs/adr/`, `docs/lessons/`, `docs/areas/`, `docs/open-questions.md`, `capture-decision`, `capture-lesson`, knowledge injection on edit | ADRs for decisions already made, area notes for traps the user names |
| `ratchet` | `.ai/hooks/ratchet.sh`, `.ai/baseline/`, `make ratchet` | the baseline of today's lint and type findings |
| `commit-checks` | Conventional Commits and invisible-unicode checks in the commit-msg hook | none |
| `push-guard` | the hook that asks before push, PR/MR, posting and merge (per `oversight.remote`) | none |
| `finish-task` | `finish-task` skill, `make pr-check`, PR/MR templates | none |
| `ci` | agent-layer CI (the jobs of the other picked pieces), CODEOWNERS, dependency bot, release | the CI runner requirements in the plan |

`entity-docs` always brings `doc-guard` (the generator adds it). `.ai/config.json`, `.ai/README.md`, `.claude/settings.json` (only the hooks of the picked pieces), `.ai/make/agent.mk` (only their targets) and the `evolve-repo` skill come with any piece. The review skills (`agents.skills`) and `PRODUCT.md` (`product`) stay their own opt-ins.

## Pick mode in setup

1. **Detect** as for an existing repo ([existing-repo.md](existing-repo.md)): stack, components, task runner, remote, owners from `git log`. Fill the required blueprint fields from what you found and show them in the plan as `detected`; ask only what cannot be detected.
2. **Ask which pieces** (multi-select, `AskUserQuestion`), unless the request already names them ("only the entity docs hook" = `entity-docs`). With a database and an ORM detected, `entity-docs` is in the proposal by default; it is left out only when the user says so, never because a database doc already exists, and the plan then carries the generator's `note` line that nothing checks the tables. Then ask only the questions those pieces need, from the interview rounds: `doc-guard` → the co-change rules; `entity-docs` → the ORM, where the models and migrations live, which tables are in scope; `knowledge` → decisions and traps; `push-guard` → round 6; `ci` → round 3's CI package.
3. **Plan, stop, apply** exactly as in setup steps 3 and 4, with only the picked pieces' files. The plan names what is not installed, so nobody expects a guard that is not there.
4. **Write the agent-written column** for each picked piece, fitted to the repo: for `entity-docs`, read the existing models or migrations and document every table and column that exists today; write the sync test with the repo's own test runner, in the repo's test directory; prove the guard and the test red once (contract.md), then restore.
5. **Wiring the repo already has wins.** No root Makefile: say in the summary how to call the scripts (`bash .ai/hooks/doc-guard.sh --staged`) instead of creating one; an existing Makefile gets `-include .ai/make/agent.mk` only through an approved diff. Another hook manager: give its one line, as `make hooks-install` prints it.

## Adding a piece later

`/mc-groundkeeper:add <piece>` or `/mc-groundkeeper:evolve add <piece>`: add it to `pieces` in the draft blueprint (a blueprint without `pieces` already has everything), plan, apply, then do step 4 above for that piece.
