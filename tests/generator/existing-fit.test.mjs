// Blueprint slots an existing repo needs so its own rules, hooks, base branch and files survive
// regeneration: project.baseBranch, custom.rules, custom.hooks, custom.keep, components[].conventions.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadBlueprint, BlueprintError } from "../../generator/lib/blueprint.mjs";
import { buildOutputs } from "../../generator/lib/catalog.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
const TEMPLATES = path.join(ROOT, "templates");
const CLI = path.join(ROOT, "generator/cli.mjs");
const example = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, "examples", `${n}.blueprint.json`), "utf8"));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "gk-fit-"));
const load = (bp) => {
  const f = path.join(tmp(), "bp.json");
  fs.writeFileSync(f, JSON.stringify(bp));
  return loadBlueprint(f);
};
const files = (bp) => Object.fromEntries(buildOutputs(load(bp), TEMPLATES).filter((o) => !o.symlink).map((o) => [o.dest, String(o.content)]));
const cli = (bp, target, ...flags) => {
  const f = path.join(tmp(), "bp.json");
  fs.writeFileSync(f, JSON.stringify(bp));
  return spawnSync("node", [CLI, "generate", "--blueprint", f, "--target", target, ...flags], { encoding: "utf8" });
};
const invalid = (bp, re) => assert.throws(() => load(bp), (e) => e instanceof BlueprintError && re.test(e.message));

test("baseBranch: default is main; a named branch reaches agent.mk and AGENTS.md", () => {
  const def = files(example("greenfield"));
  assert.match(def[".ai/make/agent.mk"], /^BASE \?= origin\/main$/m);
  assert.ok(!/PRs\/MRs target/.test(def["AGENTS.md"]));

  const bp = example("greenfield");
  bp.project.baseBranch = "dev";
  const f = files(bp);
  assert.match(f[".ai/make/agent.mk"], /^BASE \?= origin\/dev$/m);
  assert.match(f[".ai/make/agent.mk"], /since BASE \(origin\/dev\)/);
  assert.match(f["AGENTS.md"], /^- Branches start from the latest `dev`, and PRs\/MRs target `dev`\.$/m);
  assert.ok(!f[".ai/make/agent.mk"].includes("origin/main"));
});

test("baseBranch: rejects a value that is not a plain branch name", () => {
  for (const bad of ["dev; rm -rf /", "$(x)", "-x", "a b"]) {
    const bp = example("greenfield");
    bp.project.baseBranch = bad;
    invalid(bp, /project\.baseBranch/);
  }
});

test("custom.rules: rendered first under the easy-to-break rules, one line each", () => {
  const bp = example("greenfield");
  bp.custom = { ...bp.custom, rules: ["Every feature goes into both clients in the same branch.", "Back up the database before any migration."] };
  const a = files(bp)["AGENTS.md"].split("## Rules that are easy to break\n\n")[1].split("\n");
  assert.equal(a[0], "- Every feature goes into both clients in the same branch.");
  assert.equal(a[1], "- Back up the database before any migration.");
  bp.custom.rules = ["two\nlines"];
  invalid(bp, /custom\.rules\[0\]: must be one line/);
});

test("components[].conventions: appended to the component guide", () => {
  const bp = example("greenfield");
  bp.components[0].conventions = ["Layering: routes → controller → service → repository"];
  const a = files(bp)[`${bp.components[0].path}/AGENTS.md`];
  assert.match(a, /^- Layering: routes → controller → service → repository$/m);
  assert.match(a, /^- Packages: /m);
});

test("component commands: an existing repo lists only the targets it has a tool for", () => {
  const bp = example("greenfield");
  const all = files(bp)["backend/AGENTS.md"];
  for (const t of ["lint", "typecheck", "test", "build"]) assert.ok(all.includes(`\`make -C backend ${t}\``), t);

  bp.mode = "existing";
  bp.components[0].tools.lint = "";
  const some = files(bp)["backend/AGENTS.md"];
  assert.ok(!some.includes("make -C backend lint"));
  assert.ok(!some.includes("make -C backend build"));
  assert.ok(some.includes("`make -C backend test`"));
  bp.components[0].tools.build = "npm run build";
  assert.ok(files(bp)["backend/AGENTS.md"].includes("`make -C backend build`"));
});

test("custom.hooks: joins the kit group with the same matcher, or opens its own", () => {
  const bp = example("greenfield");
  bp.custom = {
    ...bp.custom,
    hooks: [
      { event: "PreToolUse", matcher: "Bash", command: '"$CLAUDE_PROJECT_DIR"/.claude/hooks/check-two-clients.sh', timeout: 15, description: "a commit touching one client only is blocked" },
      { event: "UserPromptSubmit", command: "bash tools/remind.sh" },
    ],
  };
  const f = files(bp);
  const s = JSON.parse(f[".claude/settings.json"]);
  const bash = s.hooks.PreToolUse.filter((g) => g.matcher === "Bash");
  assert.equal(bash.length, 1);
  assert.ok(bash[0].hooks[0].command.includes(".ai/hooks/push-guard.sh"));
  assert.deepEqual(bash[0].hooks.at(-1), { type: "command", command: '"$CLAUDE_PROJECT_DIR"/.claude/hooks/check-two-clients.sh', timeout: 15 });
  assert.deepEqual(s.hooks.UserPromptSubmit, [{ hooks: [{ type: "command", command: "bash tools/remind.sh" }] }]);
  assert.ok(f["CLAUDE.md"].includes("a commit touching one client only is blocked"));
});

test("custom.hooks: rejects a bad event name and a multi-line command", () => {
  const bp = example("greenfield");
  bp.custom = { ...bp.custom, hooks: [{ event: "pre tool", command: "x" }] };
  invalid(bp, /custom\.hooks\[0\]\.event/);
  bp.custom.hooks = [{ event: "Stop", command: "a\nb" }];
  invalid(bp, /custom\.hooks\[0\]\.command: must be one line/);
});

test("custom.keep: a kept file is skipped, never conflicts and leaves no .new", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "docs"));
  fs.writeFileSync(path.join(dir, "docs/README.md"), "ours\n");
  const bp = example("existing");

  const before = cli(bp, dir, "--dry-run");
  assert.equal(before.status, 3);
  assert.match(before.stdout, /^conflict docs\/README\.md$/m);

  bp.custom = { ...bp.custom, keep: ["docs/README.md"] };
  const r = cli(bp, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^skipped docs\/README\.md \(kept: listed in custom\.keep\)$/m);
  assert.equal(fs.readFileSync(path.join(dir, "docs/README.md"), "utf8"), "ours\n");
  assert.ok(!fs.existsSync(path.join(dir, "docs/README.md.new")));
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, ".ai/manifest.json"), "utf8"));
  assert.ok(!("docs/README.md" in manifest.files));
  assert.equal(cli(bp, dir).status, 0);
});

test("custom.keep: rejects a path that leaves the repo", () => {
  for (const bad of ["../x", "/etc/passwd"]) {
    const bp = example("existing");
    bp.custom = { keep: [bad] };
    invalid(bp, /custom\.keep\[0\]/);
  }
});

test("a picked setup without entity-docs says so in the plan", () => {
  const note = /^note backend: database \(postgres via sqlalchemy\) without the entity-docs piece/m;
  const bp = example("greenfield");
  assert.ok(!note.test(cli(bp, tmp(), "--dry-run").stdout), "no pieces key means every piece");

  bp.pieces = ["instructions", "doc-guard"];
  const without = cli(bp, tmp(), "--dry-run");
  assert.equal(without.status, 0, without.stdout + without.stderr);
  assert.match(without.stdout, note);

  bp.pieces = ["instructions", "entity-docs"];
  assert.ok(!note.test(cli(bp, tmp(), "--dry-run").stdout));
});
