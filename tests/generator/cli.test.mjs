import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadBlueprint } from "../../generator/lib/blueprint.mjs";
import { buildOutputs } from "../../generator/lib/catalog.mjs";
import { buildContext } from "../../generator/lib/conditions.mjs";

const CLI = new URL("../../generator/cli.mjs", import.meta.url).pathname;
const ROOT = new URL("../../", import.meta.url).pathname;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "cli-"));
const cli = (...args) => spawnSync("node", [CLI, ...args], { encoding: "utf8", cwd: os.tmpdir() });
const example = (n) => path.join(ROOT, "examples", `${n}.blueprint.json`);

function write(dir, rel, content) {
  const p = path.join(dir, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

test("validate rejects a bad blueprint with exit 1", () => {
  const dir = tmp();
  write(dir, "bad.json", JSON.stringify({ schemaVersion: 1 }));
  const r = cli("validate", "--blueprint", path.join(dir, "bad.json"));
  assert.equal(r.status, 1);
  assert.match(r.stderr + r.stdout, /mode:/);
});

test("validate accepts an example", () => {
  assert.equal(cli("validate", "--blueprint", example("greenfield")).status, 0);
});

test("generate --dry-run prints plan and writes nothing", () => {
  const dir = tmp();
  const r = cli("generate", "--blueprint", example("greenfield"), "--target", dir, "--dry-run");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^create \.ai\/config\.json$/m);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("generate twice: second run only unchanged", () => {
  const dir = tmp();
  assert.equal(cli("generate", "--blueprint", example("greenfield"), "--target", dir).status, 0);
  assert.ok(fs.existsSync(path.join(dir, ".ai/manifest.json")));
  const r = cli("generate", "--blueprint", example("greenfield"), "--target", dir);
  assert.equal(r.status, 0);
  const lines = r.stdout.trim().split("\n");
  assert.ok(lines.length > 0 && lines.every((l) => l.startsWith("unchanged ")), r.stdout);
});

test("generate exits 3 on conflict", () => {
  const dir = tmp();
  write(dir, ".ai/config.json", "mine");
  const r = cli("generate", "--blueprint", example("greenfield"), "--target", dir);
  assert.equal(r.status, 3);
  assert.match(r.stdout, /^conflict \.ai\/config\.json$/m);
});

test("config.json: product entries only with product", () => {
  const withP = tmp();
  const without = tmp();
  cli("generate", "--blueprint", example("greenfield"), "--target", withP);
  cli("generate", "--blueprint", example("existing"), "--target", without);
  const a = JSON.parse(fs.readFileSync(path.join(withP, ".ai/config.json"), "utf8"));
  const b = JSON.parse(fs.readFileSync(path.join(without, ".ai/config.json"), "utf8"));
  assert.deepEqual(a.readingOrder, ["AGENTS.md", "PRODUCT.md", "docs/ARCHITECTURE.md", "docs/adr/README.md", "docs/open-questions.md"]);
  assert.equal(a.paths.product, "PRODUCT.md");
  assert.deepEqual(b.readingOrder, ["AGENTS.md", "docs/ARCHITECTURE.md", "docs/adr/README.md", "docs/open-questions.md"]);
  assert.equal("product" in b.paths, false);
});

function fixture(files) {
  const t = tmp();
  for (const [k, v] of Object.entries(files)) write(t, k, v);
  return t;
}

test("__each_component__ expands per component path; '.' skipped", () => {
  const t = fixture({ "x/__each_component__/f.txt.tmpl": "{{component.name}}" });
  const bp = loadBlueprint(example("greenfield"));
  const outs = buildOutputs(bp, t);
  assert.deepEqual(outs.map((o) => [o.dest, o.content]), [["x/backend/f.txt", "backend"], ["x/frontend/f.txt", "frontend"]]);
  assert.deepEqual(buildOutputs(loadBlueprint(example("existing")), t), []);
});

test("conditions, modes and skill symlinks", () => {
  const t = fixture({
    ".ai/skills/alpha/SKILL.md": "a",
    ".ai/hooks/git/pre-push": "x",
    "run.sh": "x",
    "x.sh.tmpl": "x",
    "plain.txt": "x",
  });
  const outs = buildOutputs(loadBlueprint(example("greenfield")), t);
  const by = Object.fromEntries(outs.map((o) => [o.dest, o]));
  assert.equal(by[".claude/skills/alpha"].symlink, "../../.ai/skills/alpha");
  assert.equal(by[".agents/skills/alpha"].symlink, "../../.ai/skills/alpha");
  assert.equal(by[".ai/hooks/git/pre-push"].mode, 0o755);
  assert.equal(by["run.sh"].mode, 0o755);
  assert.equal(by["x.sh"].mode, 0o755);
  assert.equal(by["plain.txt"].mode, undefined);
});

test("buildContext has aliases", async () => {
  const { buildContext } = await import("../../generator/lib/conditions.mjs");
  const g = buildContext(loadBlueprint(example("greenfield")));
  assert.equal(g.has["security-deps"], true);
  assert.equal(g.has.securityDeps, true);
  assert.equal(g.has.depsBot, false);
  assert.equal(g.has.github && g.has.gitlab && g.has.db && g.has.product, true);
  assert.equal(g.isExisting, false);
  const e = buildContext(loadBlueprint(example("existing")));
  assert.equal(e.has.securityDeps, false);
  assert.equal(e.isExisting, true);
});

test("guardRules: coChange + default UI rule only with product and a UI framework", async () => {
  const { buildContext } = await import("../../generator/lib/conditions.mjs");
  const bp = loadBlueprint(example("greenfield"));
  bp.guards.coChange = [{ glob: "backend/api/**", doc: "docs/api.md" }];
  assert.deepEqual(buildContext(bp).guardRules, [
    { glob: "backend/api/**", doc: "docs/api.md" },
    { glob: "frontend/**", doc: "PRODUCT.md" },
  ]);
  delete bp.product;
  bp.components[1].framework = "React";
  assert.deepEqual(buildContext(bp).guardRules, [{ glob: "backend/api/**", doc: "docs/api.md" }]);
  const bp2 = loadBlueprint(example("greenfield"));
  bp2.components[1].framework = "React";
  assert.equal(buildContext(bp2).guardRules.length, 1);
  bp2.components[1].framework = "express";
  assert.deepEqual(buildContext(bp2).guardRules, []);
});

test("rejects dest that is absolute or escapes target", () => {
  for (const bad of ["/abs.txt", "../x.txt", "a/../../x.txt"]) {
    const t = fixture({});
    // directory names cannot contain "/" so use a nested name via __each_component__
    const bp = loadBlueprint(example("greenfield"));
    bp.components[0].path = bad;
    write(t, "__each_component__/f.txt", "x");
    assert.throws(() => buildOutputs(bp, t), /escapes|absolute/, bad);
  }
});

// Snapshots: generated tree (including .ai/manifest.json) vs tests/generator/__snapshots__/<example>/
function walk(dir, base = dir, acc = {}) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const rel = path.relative(base, p);
    if (e.isSymbolicLink()) acc[rel] = `-> ${fs.readlinkSync(p)}`;
    else if (e.isDirectory()) walk(p, base, acc);
    else acc[rel] = fs.readFileSync(p, "utf8");
  }
  return acc;
}

for (const name of ["greenfield", "existing"]) {
  test(`snapshot: ${name}`, () => {
    const dir = tmp();
    assert.equal(cli("generate", "--blueprint", example(name), "--target", dir).status, 0);
    const snap = path.join(ROOT, "tests/generator/__snapshots__", name);
    if (process.env.UPDATE_SNAPSHOTS) {
      fs.rmSync(snap, { recursive: true, force: true });
      fs.cpSync(dir, snap, { recursive: true, verbatimSymlinks: true });
    }
    assert.ok(fs.existsSync(snap), "snapshot missing; run with UPDATE_SNAPSHOTS=1");
    assert.deepEqual(walk(dir), walk(snap));
  });
}

test("knowledge files only when knowledge.enabled", () => {
  const files = ["docs/lessons/README.md", "docs/areas/README.md", ".ai/hooks/knowledge-index.sh", ".ai/hooks/knowledge-lookup.sh", ".ai/hooks/oq-check.sh", ".ai/.gitignore",
    ".ai/skills/capture-lesson/SKILL.md", ".claude/skills/capture-lesson", ".agents/skills/capture-lesson"];
  const bp = loadBlueprint(example("greenfield"));
  const has = (b) => new Set(buildOutputs(b, path.join(ROOT, "templates")).map((o) => o.dest));
  assert.ok(files.every((f) => has(bp).has(f)));
  bp.knowledge.enabled = false;
  const off = has(bp);
  assert.ok(files.every((f) => !off.has(f)));
  assert.ok(off.has("docs/adr/README.md") && off.has("docs/adr/TEMPLATE.md"));
  assert.ok(off.has(".ai/skills/capture-decision/SKILL.md") && off.has(".claude/skills/capture-decision"));
  const claude = buildOutputs(bp, path.join(ROOT, "templates")).find((o) => o.dest === "CLAUDE.md").content;
  assert.doesNotMatch(claude, /capture-lesson/);
});

test("CLAUDE.md skills list = shipped skill dirs passing their gate", () => {
  const skillsLine = (b) => String(buildOutputs(b, path.join(ROOT, "templates")).find((o) => o.dest === "CLAUDE.md").content).match(/^- Skills .*$/m)[0];
  const bp = loadBlueprint(example("greenfield"));
  const all = fs.readdirSync(path.join(ROOT, "templates/.ai/skills"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  const listed = (b) => skillsLine(b).replace(/^- Skills \(`\.claude\/skills\/`\): /, "").replace(/\.$/, "").split(", ");
  assert.deepEqual(listed(bp).sort(), all.sort());
  bp.knowledge.enabled = false;
  delete bp.product;
  for (const c of bp.components) delete c.db;
  const off = skillsLine(bp);
  for (const s of ["capture-lesson", "product-guard", "database-docs"]) assert.doesNotMatch(off, new RegExp(s), s);
  assert.match(off, /capture-decision/);
});

test("settings.json: valid JSON, permissions, no forbidden keys, conditional hooks", () => {
  const cmds = (s) => Object.values(s.hooks).flat().flatMap((m) => m.hooks.map((h) => h.command)).join("\n");
  for (const name of ["greenfield", "existing"]) {
    const bp = loadBlueprint(example(name));
    const out = (b) => buildOutputs(b, path.join(ROOT, "templates")).find((o) => o.dest === ".claude/settings.json");
    const s = JSON.parse(out(bp).content);
    assert.deepEqual(s.permissions.ask, ["Bash(git push *)", "Bash(gh pr create *)", "Bash(glab mr create *)", "Bash(gh pr merge *)", "Bash(glab mr merge *)", "Bash(gh pr edit * --add-label *)", "Bash(glab mr update * --label *)", "Bash(gh api * -X *)", "Bash(gh api * --method *)", "Bash(gh api * -f *)", "Bash(gh api * -F *)", "Bash(glab api * -X *)", "Bash(glab api * --method *)", "Edit(.ai/config.json)", "Write(.ai/config.json)", "Edit(.ai/blueprint.json)", "Write(.ai/blueprint.json)", "Edit(.github/workflows/**)", "Edit(.gitlab-ci.yml)", "Edit(.gitlab/ci/**)"]);
    assert.deepEqual(s.permissions.deny, ["Read(./.env*)", "Read(./secrets/**)", "Read(./**/*.pem)"]);
    for (const k of ["enableAllProjectMcpServers", "enabledMcpjsonServers", "env", "apiKeyHelper"]) assert.ok(!(k in s), k);
    assert.notEqual(s.permissions.defaultMode, "bypassPermissions");
    const all = Object.values(s.hooks).flat().flatMap((m) => m.hooks);
    assert.ok(all.every((h) => h.type === "command" && /^bash "\$\{CLAUDE_PROJECT_DIR\}\/\.ai\/hooks\/[a-z-]+\.sh"$/.test(h.command)));
    const c = cmds(s);
    for (const h of ["session-start", "push-guard", "commit-guard", "stop-check"]) assert.match(c, new RegExp(h));
    const sec = buildContext(bp).has.securityDeps;
    assert.equal(c.includes("dependency-scan"), sec, `${name} dependency-scan iff securityDeps`);
    assert.equal(c.includes("knowledge-inject"), true);
    bp.knowledge.enabled = false;
    assert.equal(cmds(JSON.parse(out(bp).content)).includes("knowledge-inject"), false);
    const flip = loadBlueprint(example(name));
    flip.components.forEach((x) => (x.security = { ...x.security, deps: false }));
    assert.equal(cmds(JSON.parse(out(flip).content)).includes("dependency-scan"), false, `${name} without scanner`);
  }
});

test("oversight: remote mode shapes permissions, config, AGENTS.md and CLAUDE.md", () => {
  const render = (remote, manualTest, lenses) => {
    const bp = loadBlueprint(example("greenfield"));
    bp.oversight = { remote, manualTest };
    bp.agents.reviewLenses = lenses;
    return Object.fromEntries(buildOutputs(bp, path.join(ROOT, "templates")).filter((o) => !o.symlink).map((o) => [o.dest, String(o.content)]));
  };
  const asks = (f) => JSON.parse(f[".claude/settings.json"]).permissions.ask;
  const ask = render("ask", true, []);
  assert.ok(asks(ask).includes("Bash(git push *)") && asks(ask).includes("Bash(gh pr merge *)"));
  assert.deepEqual(JSON.parse(ask[".ai/config.json"]).oversight, { remote: "ask", manualTest: true });
  assert.match(ask["AGENTS.md"], /Push, opening a PR\/MR, posting comments or reviews and merging need the user's explicit confirmation/);
  assert.match(ask["AGENTS.md"], /walk the manual test steps yourself/);
  assert.match(ask["CLAUDE.md"], /push and PR\/MR creation ask first/);
  const withLenses = render("ask", true, ["agy", "cloudflare"]);
  assert.deepEqual(JSON.parse(withLenses[".ai/config.json"]).review, { lenses: ["agy", "cloudflare"] });
  const auto = render("auto", false, []);
  assert.deepEqual(asks(auto), ["Edit(.ai/config.json)", "Write(.ai/config.json)", "Edit(.ai/blueprint.json)", "Write(.ai/blueprint.json)", "Edit(.github/workflows/**)", "Edit(.gitlab-ci.yml)", "Edit(.gitlab/ci/**)"]);
  assert.match(auto["AGENTS.md"], /without asking; guards, the ratchet and CI still apply/);
  assert.doesNotMatch(auto["AGENTS.md"], /manual test steps/);
  assert.match(auto["CLAUDE.md"], /remote actions run without asking/);
  assert.deepEqual(JSON.parse(auto[".ai/config.json"]).oversight, { remote: "auto", manualTest: false });
});

test("pieces: one picked piece emits only its files and wiring", () => {
  const bp = JSON.parse(fs.readFileSync(example("greenfield"), "utf8"));
  bp.pieces = ["entity-docs"];
  delete bp.product; // PRODUCT.md and the review skills are opt-ins of their own
  bp.agents = { skills: [] };
  bp.guards = { coChange: [{ glob: "backend/app/models/**", doc: "docs/database" }] };
  const dir = tmp();
  write(dir, "bp.json", JSON.stringify(bp));
  const picked = loadBlueprint(path.join(dir, "bp.json"));
  assert.deepEqual(picked.pieces, ["doc-guard", "entity-docs"], "entity-docs brings the doc guard");
  assert.equal(picked.knowledge.enabled, false);
  const outs = buildOutputs(picked, path.join(ROOT, "templates"));
  const dests = outs.filter((o) => !o.symlink).map((o) => o.dest).sort();
  assert.deepEqual(dests, [
    ".ai/README.md", ".ai/config.json", ".ai/guards.txt", ".ai/hooks/commit-guard.sh", ".ai/hooks/doc-guard.sh",
    ".ai/hooks/git/commit-msg", ".ai/hooks/install-git-hooks.sh", ".ai/hooks/lib.sh", ".ai/hooks/stop-check.sh",
    ".ai/make/agent.mk", ".ai/skills/database-docs/SKILL.md", ".ai/skills/evolve-repo/SKILL.md", ".claude/settings.json",
  ]);
  const f = (d) => String(outs.find((o) => o.dest === d).content);
  assert.match(f(".ai/guards.txt"), /^backend\/app\/models\/\*\* -> docs\/database$/m);
  const s = JSON.parse(f(".claude/settings.json"));
  assert.deepEqual(Object.keys(s.hooks), ["PreToolUse", "Stop"]);
  assert.ok(!s.permissions.ask.includes("Bash(git push *)"), "no push guard picked, no push asks");
  assert.match(f(".ai/make/agent.mk"), /^guard:$/m);
  assert.doesNotMatch(f(".ai/make/agent.mk"), /^(ratchet|pr-check|knowledge):$/m);
  assert.doesNotMatch(f(".ai/make/agent.mk"), /entrypoint-budget/);
});

test("pieces: entity-docs without a database is rejected; no pieces means the full setup", () => {
  const bp = JSON.parse(fs.readFileSync(example("existing"), "utf8"));
  bp.pieces = ["entity-docs"];
  for (const c of bp.components) delete c.db;
  const dir = tmp();
  write(dir, "bp.json", JSON.stringify(bp));
  const r = cli("validate", "--blueprint", path.join(dir, "bp.json"));
  assert.equal(r.status, 1);
  assert.match(r.stderr + r.stdout, /pieces: entity-docs needs a component with db\.engine/);
  assert.equal(loadBlueprint(example("existing")).pieces.length, 9);
});

test("PR/MR templates follow the platforms", () => {
  const dests = (bp) => buildOutputs(bp, path.join(ROOT, "templates")).map((o) => o.dest);
  const both = dests(loadBlueprint(example("greenfield")));
  assert.ok(both.includes(".github/pull_request_template.md"));
  assert.ok(both.includes(".gitlab/merge_request_templates/Default.md"));
  const gh = dests(loadBlueprint(example("existing")));
  assert.ok(gh.includes(".github/pull_request_template.md"));
  assert.ok(!gh.some((d) => d.startsWith(".gitlab/")));
  const bp = loadBlueprint(example("greenfield"));
  bp.platforms = ["gitlab"];
  const gl = dests(bp);
  assert.ok(!gl.some((d) => d.startsWith(".github/")) && gl.some((d) => d.startsWith(".gitlab/")));
});

test("seed-once docs: skill edits survive regeneration, no conflict, no new OQ id", () => {
  const dir = tmp();
  assert.equal(cli("generate", "--blueprint", example("greenfield"), "--target", dir).status, 0);
  const seeds = ["docs/adr/README.md", "docs/lessons/README.md", "docs/areas/README.md", "docs/open-questions.md", "PRODUCT.md"];
  const edited = {};
  for (const f of seeds) {
    edited[f] = fs.readFileSync(path.join(dir, f), "utf8") + "\n<!-- edited by a skill -->\n";
    fs.writeFileSync(path.join(dir, f), edited[f]);
  }
  // the blueprint gains an open question and a non-goal later
  const bp = JSON.parse(fs.readFileSync(example("greenfield"), "utf8"));
  bp.openQuestions.push({ question: "Can a member renew a loan?", why: "Renewals change due dates.", howToFind: "Ask the librarians.", interim: "No renewals." });
  bp.product.nonGoals.push("audio books");
  write(dir, "bp2.json", JSON.stringify(bp));
  const r = cli("generate", "--blueprint", path.join(dir, "bp2.json"), "--target", dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const f of seeds) {
    assert.match(r.stdout, new RegExp(`^unchanged ${f.replace(/\./g, "\\.")}$`, "m"));
    assert.equal(fs.readFileSync(path.join(dir, f), "utf8"), edited[f], f);
    assert.equal(fs.existsSync(path.join(dir, f + ".new")), false, f + ".new");
  }
  const m = JSON.parse(fs.readFileSync(path.join(dir, ".ai/manifest.json"), "utf8"));
  for (const f of seeds) assert.equal(m.files[f], "seed", f);
});

test("existing CODEOWNERS anywhere: ours is skipped, theirs untouched", () => {
  for (const theirs of ["CODEOWNERS", "docs/CODEOWNERS", ".github/CODEOWNERS", ".gitlab/CODEOWNERS"]) {
    const dir = tmp();
    write(dir, theirs, "* @someone\n");
    const r = cli("generate", "--blueprint", example("greenfield"), "--target", dir);
    assert.equal(r.status, 0, theirs + "\n" + r.stdout);
    for (const ours of [".github/CODEOWNERS", ".gitlab/CODEOWNERS"]) {
      assert.match(r.stdout, new RegExp(`^skipped ${ours.replace(/\./g, "\\.")} \\(existing CODEOWNERS at ${theirs.replace(/\./g, "\\.")}\\)$`, "m"), theirs);
      if (ours !== theirs) assert.equal(fs.existsSync(path.join(dir, ours)), false, ours);
      assert.equal(fs.existsSync(path.join(dir, ours + ".new")), false, ours + ".new");
    }
    assert.equal(fs.readFileSync(path.join(dir, theirs), "utf8"), "* @someone\n");
    const again = cli("generate", "--blueprint", example("greenfield"), "--target", dir);
    assert.equal(again.status, 0);
    assert.match(again.stdout, /^skipped \.github\/CODEOWNERS /m);
  }
});

test("our own generated CODEOWNERS does not count as existing", () => {
  const dir = tmp();
  cli("generate", "--blueprint", example("greenfield"), "--target", dir);
  const r = cli("generate", "--blueprint", example("greenfield"), "--target", dir);
  assert.match(r.stdout, /^unchanged \.github\/CODEOWNERS$/m);
  assert.match(r.stdout, /^unchanged \.gitlab\/CODEOWNERS$/m);
});
