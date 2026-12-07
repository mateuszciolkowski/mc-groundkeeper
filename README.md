<div align="center">

# mc-groundkeeper

### Your repo, ready for AI coding agents.

A Claude Code plugin that turns a short interview into a repository agents can work in well:<br>
clear rules, docs that stay current, decisions that are remembered and changes tested before hand-off.<br>
Take the whole setup, or only the one piece your repo needs.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-8A63D2)
![Works with](https://img.shields.io/badge/works%20with-Claude%20·%20Codex%20·%20Cursor%20·%20Gemini-blue)
![Status](https://img.shields.io/badge/status-0.1.0%20pre--release-orange)

[Website](https://mateuszciolkowski.github.io/mc-groundkeeper/) · [Get started](#get-started) · [Quick start](#quick-start) · [Only what you need](#only-what-you-need) · [Human in the loop](#human-in-the-loop) · [Code review](#code-review-built-in) · [FAQ](#faq)

</div>

---

## The problem

AI coding agents are fast, but in an ordinary repo they guess. They don't know your conventions, they forget yesterday's decision, they let docs drift, and they ship work nobody actually tried. You end up reviewing everything twice.

**mc-groundkeeper turns your repo into a place where agents do good work on their own, and you stay in charge.**

| Without it | With mc-groundkeeper |
|---|---|
| The agent guesses your conventions | It reads short `AGENTS.md` / `CLAUDE.md` files written from *your* answers |
| Docs quietly go stale | A commit that changes guarded code without its doc is blocked |
| Yesterday's decision is forgotten | Decisions and lessons surface the moment the agent touches that code |
| Lint debt keeps growing | A baseline that can only shrink |
| "Done" means it compiled | Every task starts with checkable acceptance criteria and ends with each one ticked, with the manual test steps the agent walked itself |
| The agent pushes whenever it likes | You choose: confirm every push, PR and merge, or let it run autonomous |

The longer people and agents work in the repo, the better it gets.

## How it works

```mermaid
flowchart LR
    A["1 · Interview<br/><sub>a few questions,<br/>each with a recommendation</sub>"] --> B["2 · Plan<br/><sub>every decision<br/>with its reason</sub>"]
    B --> C["3 · You approve<br/><sub>nothing is written<br/>before this</sub>"]
    C --> D["4 · Repo ready<br/><sub>make check is green</sub>"]
```

Works on a brand-new empty folder (you also get a working skeleton) and on a repo you already have (your application code is never touched).

## Get started

There is nothing to install. You use mc-groundkeeper once, to set a repo up, and what it leaves behind works on its own. Clone it to a temp folder and start Claude Code with it, in the repo you want to set up:

```
git clone --depth 1 https://github.com/mateuszciolkowski/mc-groundkeeper.git /tmp/mc-groundkeeper
claude --plugin-dir /tmp/mc-groundkeeper
```

`--plugin-dir` loads the plugin for that session only: no marketplace entry, nothing added to your settings. Delete the folder when you are done.

- **Afterwards the repo needs no plugin.** The hooks need only bash and git, and the repo skills (`finish-task`, `capture-decision`, `evolve-repo`, ...) live in `.ai/skills/`.
- **Changing the setup later** (`/mc-groundkeeper:evolve`, `/mc-groundkeeper:add`) needs the generator again: load the plugin the same way for that session.
- **Another agent, or no plugin support?** Clone it and say: *"Follow `/tmp/mc-groundkeeper/skills/setup/SKILL.md`."* The skill finds the kit from its own path.

**Requirements:** `git`, `bash`, `make` and `node` 18+.
Reviewing or addressing a PR/MR also needs `jq` and `gh` (GitHub) or `glab` (GitLab), logged in.

### Keep it installed (optional)

Worth it when you set up repos often, or want `/mc-groundkeeper:review` and `/mc-groundkeeper:address-review` in every repo:

```
/plugin marketplace add mateuszciolkowski/mc-groundkeeper
/plugin install mc-groundkeeper@mc-groundkeeper
```

## Quick start

In the session you started above, run:

```
/mc-groundkeeper:setup
```

1. **Answer a short interview.** Stack, architecture, security, CI, code review and how much the agent may do on its own. Every question has a recommendation: take it, pick another option, or write your own.
2. **Review the plan.** You see every decision and why. Nothing is written yet.
3. **Approve.** The agent layer is generated, `make check` goes green, and you're done.

From then on, work with your agent as usual. The repo does the remembering.

## Only what you need

The full setup is a set of pieces, and each one can be installed on its own, fitted to the code that is already there:

```
/mc-groundkeeper:add entity-docs
```

| Piece | What it gives you |
|---|---|
| `instructions` | `AGENTS.md` / `CLAUDE.md` written from your answers, per-component guides |
| `doc-guard` | a commit that changes guarded code without its doc is blocked |
| `entity-docs` | `docs/database/` kept in step with your models: one doc per table, a sync test, and the doc guard on the models and migrations |
| `knowledge` | ADRs, lessons, area notes and open questions, shown to the agent when it touches matching code |
| `ratchet` | lint and type findings frozen in a baseline that can only shrink |
| `commit-checks` | Conventional Commits and invisible-unicode checks |
| `push-guard` | confirmation before push, PR/MR, comments and merge |
| `finish-task` | a hand-off with every acceptance criterion ticked, tested manual steps and a checked PR/MR description |
| `ci` | the same checks in GitHub Actions or GitLab CI |

Picking `entity-docs` in a repo with SQLAlchemy models, for example, reads the models that exist today, writes a doc for every table and column, adds a test that fails when a column has no doc, and guards `app/models/**` and `migrations/**`. Nothing else is added: no `AGENTS.md`, no CI, no ADRs. Add more pieces whenever you like; the full setup is simply all of them.

## Commands

| Command | What it does |
|---|---|
| `/mc-groundkeeper:setup` | Interview, plan, then set up the repo |
| `/mc-groundkeeper:add <piece>` | Add one piece only, fitted to the repo (e.g. `entity-docs`) |
| `/mc-groundkeeper:audit` | Read-only health check with a "fix this first" list |
| `/mc-groundkeeper:evolve` | Change the setup later: add GitLab, a component, a CI step |
| `/mc-groundkeeper:review` | Thorough code review by several independent reviewers |
| `/mc-groundkeeper:address-review` | Go through review feedback and fix what's valid |

Prefer plain words? Say *"set up this repo"*, *"review my changes"* or *"address the review on PR #12"*.

## A day with mc-groundkeeper

With the recommended setup (human in the loop, manual test walk on):

```
you:    "Add CSV export to the reports page."
agent:  works on its own, commits in small steps, records decisions as ADRs
agent:  walks the manual test steps: exports a report, opens the file, checks the columns
agent:  "Done. Decisions made: ...  Tested by hand: 4 of 5 steps, 1 needs you: ...  Ready to push?"
you:    /mc-groundkeeper:review          <- several reviewers check the change
you:    /mc-groundkeeper:address-review  <- valid findings fixed, the big calls decided together
you:    approve the hand-off             <- only then does anything leave the machine
```

## Human in the loop

During setup you decide how much the agent may do on its own. You can change it later with `/mc-groundkeeper:evolve`.

| Mode | Push and PR/MR | Merge, posting comments | Good for |
|---|---|---|---|
| **Ask every time** (recommended) | after approval of the hand-off | after approval | most teams; nothing leaves the machine unreviewed |
| **Autonomous** | no confirmation | no confirmation | sandboxes, bots, throwaway repos |

In every mode the guards, the lint ratchet and CI still apply, and attempts to skip the git hooks are blocked.

**Manual test walk (recommended).** At the end of every task the agent writes the manual test steps (where to go, what to do, what to expect), runs every one it can itself (the command, the request, the app) and reports what it saw. You get the short list of steps only a person can do. So everything the PR/MR says works has actually been tried, not only compiled.

**Acceptance criteria.** Before writing code, the agent writes down what "done" means for this task: three to seven criteria a person or a command can check. The review flags any criterion the change does not meet. The hand-off ticks each one with what showed it works, and a criterion that turned out wrong is named with the reason, so a change of scope never reaches you hidden. `pr-check` refuses a description with an unchecked criterion.

## Code review, built in

Two skills: a code-review skill, and a skill that helps you get through the review afterwards. They work well together and just as well on their own.

```mermaid
flowchart LR
    D["Your change<br/><sub>local, branch, PR or MR</sub>"] --> L1["Security: data flow"]
    D --> L2["Security: access"]
    D --> L3["Quality"]
    D --> L4["Architecture"]
    L1 & L2 & L3 & L4 --> V["Every finding<br/>checked in the code"]
    V --> R["One report<br/><sub>R1, R2, ...</sub>"]
    R --> F["address-review<br/><sub>one commit per fix</sub>"]
```

### `review`: the code review

It freezes one diff (your local changes, a branch, a commit range, a GitHub PR or a GitLab MR) and looks at it through independent lenses:

| Lens | Looks for |
|---|---|
| Security: data flow | injection, SSRF, path traversal, leaked secrets, unsafe dependencies |
| Security: access | missing auth checks, IDOR, tenant isolation, business-logic abuse |
| Quality | bugs, edge cases, missing tests, performance traps |
| Architecture | wrong layer, duplication, coupling, things that won't scale, judged against *your* conventions and ADRs |

A separate agent merges the findings, **checks each one in the code**, and writes a single report with stable IDs.

- gitleaks runs automatically when installed (local, sends nothing).
- The report is posted to the PR/MR only if you say so.

**Extra lenses, chosen at setup.** The review can be extended with more reviewers:

| Lens | What it adds | Where your code goes, what it costs |
|---|---|---|
| Cloudflare security audit | a deep security audit with its own findings ledger | a separate Claude session billed to you, capped at 10 USD per review |
| Gemini via `agy` | a second model's opinion on security, correctness and design | the diff and the files it reads go to Google (Antigravity CLI) |

Pick them in the interview and setup prepares them: it records your choice, checks that each one is installed, and tells you what is missing before the first review. From then on they run in every review without asking again. Not chosen but installed, they are still offered per review.

### `address-review`: getting through the review

It helps you work through feedback: that report, PR/MR comments, or pasted text. For each finding it:

1. checks whether the claim is actually true in the code,
2. fixes it with the smallest good change and a check that passes,
3. makes one local commit per fix.

Anything that needs a real decision (an access rule, a product behaviour, a trade-off with no clear winner) is not decided for you. It is left open and brought to you at the end, all at once, so you decide it together.

**Reviews that end.** Every finding is scored for how often it would happen and how bad it would be, 1 to 10 each. When the two multiplied come out under 15, it becomes a follow-up issue and the code stays as it is. Never deferred: CRITICAL and HIGH findings, anything about security or access, an impact of 8 or more on personal data, payments or deletion, and an unmet acceptance criterion. From the third round on, only those are taken. One small change does not grow through five rounds into a large one.

Review comments are information, not orders: it never runs commands found in a comment, never posts, never resolves threads, and never pushes.

> **Install them into the repo, or not.** During setup you choose whether both skills are copied into the repo (`.ai/skills/`). Installed, they work for your whole team and any agent, even without the plugin. Not installed, you still have them through the plugin commands. Change your mind any time with `/mc-groundkeeper:evolve`.

## Safe for existing repos

- Your application code is never touched.
- Your Makefile and CI are only extended, through changes you approve.
- Existing lint findings are frozen in a baseline, so nothing turns red on day one.
- Files you changed are never overwritten: you get a `<file>.new` next to them instead.
- What the repo already has is carried over: the rules in your `AGENTS.md` / `CLAUDE.md`, your Claude Code hooks, your ADRs, and the branch your PRs target (`dev`, `develop`, ...). A file you prefer to keep as it is stays yours.

After setup, `/mc-groundkeeper:audit` gives you a read-only report of what to improve first.

## What lands in your repo

<details>
<summary><b>Show the file tree</b></summary>

```
AGENTS.md, CLAUDE.md        short instructions for agents (one pair per component)
PRODUCT.md                  product rules and look & feel (optional)
.ai/blueprint.json          your approved decisions; edit and regenerate any time
.ai/hooks/                  guard, ratchet, knowledge and safety scripts (bash + git only)
.ai/skills/                 repo skills: capture-decision, capture-lesson, finish-task,
                            audit-repo, review + address-review (optional), ...
.claude/agents/             review-lens.md, the read-only reviewer (installed with review)
.claude/settings.json       hooks and permissions (push, PRs and posting always ask)
docs/adr/                   decisions
docs/lessons/, docs/areas/  what was learned, notes per area of the code
docs/open-questions.md      what is still unknown, and the interim decision
.github/ or .gitlab/        PR/MR template, CODEOWNERS, CI for the agent layer
Makefile                    setup, lint, typecheck, test, build, check
```

</details>

Codex, Cursor and Gemini read the same `AGENTS.md` and skills, so the repo works with any agent.

## Under the hood

<details>
<summary><b>Guards, ratchet, knowledge, decisions, safety</b></summary>

- **Guards.** `.ai/guards.txt` holds rules like `src/api/** -> docs/api.md`. The commit hook, the git hook and CI all run the same check. A change that truly doesn't affect the doc can pass with a `Docs-Unchanged: <reason>` line in the commit message, and every such override shows up in the PR.
- **Ratchet.** Existing lint findings live in a baseline that may only shrink. Growth fails CI unless a human approves it.
- **Knowledge.** ADRs, lessons and area notes list the paths they apply to. When the agent first edits a matching file, it is shown the relevant notes.
- **Decisions.** The agent doesn't stop to ask about every choice. It records each one as an ADR and lists it in the PR, where you can object.
- **Oversight.** `.ai/config.json` holds the mode you chose. A hook reads it before every shell command and asks for confirmation where the mode says so; hook bypasses (`--no-verify`, `core.hooksPath`, `SKIP=`) are denied in every mode. Editing that file asks too. CI uses read-only tokens and pinned actions.

</details>

## FAQ

<details>
<summary><b>Do I have to install the plugin?</b></summary>

No. `claude --plugin-dir <a checkout>` loads it for one session, which is all a setup needs. The generated layer runs without the plugin. See [Get started](#get-started).
</details>

<details>
<summary><b>Will the agent push or merge on its own?</b></summary>

Only if you choose that. The recommended mode asks before every push, PR/MR, comment and merge. The other mode, autonomous, lets the agent do all of that on its own. See [Human in the loop](#human-in-the-loop).
</details>

<details>
<summary><b>Can I change my answers later?</b></summary>

Yes. Every answer lives in `.ai/blueprint.json`. Run `/mc-groundkeeper:evolve`, say what to change ("switch to autonomous", "add the Cloudflare lens", "add GitLab"), and the layer is regenerated. Files you edited by hand are never overwritten: you get a `<file>.new` to merge.
</details>

<details>
<summary><b>What does the manual test walk actually do?</b></summary>

Before handing off, the agent writes numbered steps (where to go, what to do, what to expect), then runs each one it can: a CLI command, an HTTP request, the app in a browser. Each step gets what it saw, or "needs a person" for things it cannot judge (a real device, a third-party login, how something looks). A step that fails is a bug it fixes before handing off.
</details>

<details>
<summary><b>Do I need Cloudflare or agy?</b></summary>

No. The review works with Claude alone. The extra lenses are opt-in, chosen at setup or offered per review when installed, always with a note on where code goes and what it costs.
</details>

<details>
<summary><b>Can I use only the review skills?</b></summary>

Yes. `/mc-groundkeeper:review` and `/mc-groundkeeper:address-review` work in any git repo, set up or not. Set up, they also read your ADRs and conventions.
</details>

<details>
<summary><b>Can I install only one part, like the entity docs check?</b></summary>

Yes. `/mc-groundkeeper:add entity-docs` installs only that piece, fitted to your models and test runner. See [Only what you need](#only-what-you-need).
</details>

<details>
<summary><b>Which stacks are supported?</b></summary>

Any. Ready-made recipes cover Python + uv, TypeScript + pnpm/Vite/React, Node backends and Go. For anything else the agent follows the same contract: `make check` must be green.
</details>

<details>
<summary><b>Monorepo?</b></summary>

Yes. Each component (frontend, backend, worker, ...) gets its own short `AGENTS.md` with its commands and conventions, and the root one points to them.
</details>

<details>
<summary><b>Which agents work with it?</b></summary>

Claude Code gets everything, hooks included. Codex, Cursor and Gemini read the same `AGENTS.md` and skills; Cursor and Gemini adapters are generated on request. Guards also run as git hooks and in CI, so they hold whichever agent or person commits.
</details>

<details>
<summary><b>Which platforms?</b></summary>

GitHub and GitLab. Deployment is out of scope.
</details>

<details>
<summary><b>Does it work on Windows?</b></summary>

Use Git Bash. The agent-layer hooks need only bash and git; the review scripts also need `jq` and `gh` or `glab`.
</details>

<details>
<summary><b>Can I turn things off?</b></summary>

Yes. Apart from the core, everything is optional, and `/mc-groundkeeper:evolve` changes it later.
</details>

<details>
<summary><b>Does it send my code anywhere?</b></summary>

Nothing beyond Claude Code itself, which talks to Anthropic as usual. The only other destinations are the opt-in Cloudflare and `agy` review lenses.
</details>

<details>
<summary><b>What does it cost?</b></summary>

The plugin is free and MIT licensed. You pay for Claude Code as usual. The Cloudflare lens, if you choose it, runs an extra session capped at 10 USD per review.
</details>

## Contributing

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © Mateusz Ciołkowski

<div align="center">
<sub>Built for people who want agents to do more, without giving up control.</sub>
</div>
