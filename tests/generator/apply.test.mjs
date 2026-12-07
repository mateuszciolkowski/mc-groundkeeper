import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readManifest, writeManifest, hash } from "../../generator/lib/manifest.mjs";
import { planFiles, applyPlan } from "../../generator/lib/apply.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "apply-"));
const outs = [{ dest: "a/b.txt", content: "one" }, { dest: "run.sh", content: "#!/bin/sh\n", mode: 0o755 }];

function run(dir, outputs, opts) {
  const manifest = readManifest(dir);
  const plan = planFiles(dir, outputs, manifest);
  const res = applyPlan(dir, outputs, plan, manifest, opts);
  if (!opts?.dryRun) writeManifest(dir, res.manifest);
  return { plan, ...res };
}
const actions = (plan) => plan.map((p) => p.action);

test("creates new files and records hashes", () => {
  const dir = tmp();
  const r = run(dir, outs);
  assert.deepEqual(actions(r.plan), ["create", "create"]);
  assert.equal(fs.readFileSync(path.join(dir, "a/b.txt"), "utf8"), "one");
  assert.equal(fs.statSync(path.join(dir, "run.sh")).mode & 0o777, 0o755);
  assert.equal(readManifest(dir).files["a/b.txt"], hash("one"));
});

test("second run is unchanged", () => {
  const dir = tmp();
  run(dir, outs);
  const before = fs.statSync(path.join(dir, "a/b.txt")).mtimeMs;
  const r = run(dir, outs);
  assert.deepEqual(actions(r.plan), ["unchanged", "unchanged"]);
  assert.equal(fs.statSync(path.join(dir, "a/b.txt")).mtimeMs, before);
});

test("generated file updates when untouched on disk", () => {
  const dir = tmp();
  run(dir, outs);
  const r = run(dir, [{ dest: "a/b.txt", content: "two" }, outs[1]]);
  assert.deepEqual(actions(r.plan), ["update", "unchanged"]);
  assert.equal(fs.readFileSync(path.join(dir, "a/b.txt"), "utf8"), "two");
});

test("user-modified generated file → conflict, original kept, .new written", () => {
  const dir = tmp();
  run(dir, outs);
  fs.writeFileSync(path.join(dir, "a/b.txt"), "mine");
  const r = run(dir, [{ dest: "a/b.txt", content: "two" }, outs[1]]);
  assert.deepEqual(r.conflicts, ["a/b.txt"]);
  assert.equal(fs.readFileSync(path.join(dir, "a/b.txt"), "utf8"), "mine");
  assert.equal(fs.readFileSync(path.join(dir, "a/b.txt.new"), "utf8"), "two");
  assert.equal(readManifest(dir).files["a/b.txt"], hash("one"));
  assert.equal(readManifest(dir).files["a/b.txt.new"], undefined);
});

test("pre-existing unmanaged file → conflict", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "run.sh"), "mine");
  const r = run(dir, outs);
  assert.deepEqual(actions(r.plan), ["create", "conflict"]);
  assert.equal(fs.readFileSync(path.join(dir, "run.sh"), "utf8"), "mine");
  assert.ok(fs.existsSync(path.join(dir, "run.sh.new")));
});

test("removed output → orphan, file still on disk", () => {
  const dir = tmp();
  run(dir, outs);
  const r = run(dir, [outs[0]]);
  assert.deepEqual(r.plan.at(-1), { action: "orphan", dest: "run.sh" });
  assert.ok(fs.existsSync(path.join(dir, "run.sh")));
});

test("a deleted orphan is forgotten: gone from the plan and the manifest", () => {
  const dir = tmp();
  run(dir, outs);
  run(dir, [outs[0]]);
  fs.rmSync(path.join(dir, "run.sh"));
  const r = run(dir, [outs[0]]);
  assert.deepEqual(actions(r.plan), ["unchanged"]);
  assert.ok(!("run.sh" in readManifest(dir).files));
});

test("symlink output creates relative symlink", () => {
  const dir = tmp();
  const o = [{ dest: ".claude/skills/x", symlink: "../../.ai/skills/x" }];
  run(dir, o);
  assert.equal(fs.readlinkSync(path.join(dir, ".claude/skills/x")), "../../.ai/skills/x");
  assert.deepEqual(actions(run(dir, o).plan), ["unchanged"]);
});

test("dryRun writes nothing", () => {
  const dir = tmp();
  const r = run(dir, outs, { dryRun: true });
  assert.deepEqual(actions(r.plan), ["create", "create"]);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("existing directory at dest is a conflict, not a crash", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "a/b.txt"), { recursive: true });
  const plan = planFiles(dir, outs, readManifest(dir));
  assert.equal(plan[0].action, "conflict");
});

// seed-once: created when absent, never updated, never a conflict afterwards
const seed = (content) => [{ dest: "docs/adr/README.md", content, seed: true }];

test("seed output: created once, recorded as seed", () => {
  const dir = tmp();
  const r = run(dir, seed("index v1"));
  assert.deepEqual(actions(r.plan), ["create"]);
  assert.equal(readManifest(dir).files["docs/adr/README.md"], "seed");
});

test("seed output edited by a skill: next generate leaves it alone, no conflict", () => {
  const dir = tmp();
  run(dir, seed("index v1"));
  fs.writeFileSync(path.join(dir, "docs/adr/README.md"), "index v1\n| 0001 | x |\n");
  const r = run(dir, seed("index v2"));
  assert.deepEqual(actions(r.plan), ["unchanged"]);
  assert.deepEqual(r.conflicts, []);
  assert.equal(fs.readFileSync(path.join(dir, "docs/adr/README.md"), "utf8"), "index v1\n| 0001 | x |\n");
  assert.equal(fs.existsSync(path.join(dir, "docs/adr/README.md.new")), false);
});

test("seed output with a legacy hash in the manifest is not a conflict", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "docs/adr"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs/adr/README.md"), "edited");
  writeManifest(dir, { version: 1, files: { "docs/adr/README.md": hash("index v1") } });
  const r = run(dir, seed("index v2"));
  assert.deepEqual(actions(r.plan), ["unchanged"]);
  assert.equal(readManifest(dir).files["docs/adr/README.md"], "seed");
});

test("pre-existing unmanaged seed file: one-time conflict, then quiet", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "docs/adr"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs/adr/README.md"), "theirs");
  const r = run(dir, seed("ours"));
  assert.deepEqual(r.conflicts, ["docs/adr/README.md"]);
  assert.equal(fs.readFileSync(path.join(dir, "docs/adr/README.md"), "utf8"), "theirs");
  fs.rmSync(path.join(dir, "docs/adr/README.md.new"));
  const r2 = run(dir, seed("ours"));
  assert.deepEqual(actions(r2.plan), ["unchanged"]);
  assert.deepEqual(r2.conflicts, []);
});
