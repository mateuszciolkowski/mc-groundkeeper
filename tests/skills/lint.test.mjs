import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const lint = fileURLToPath(new URL("lint.mjs", import.meta.url));

function skillsDir(skills) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-skills-"));
  for (const [name, text] of Object.entries(skills)) {
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, "SKILL.md"), text);
  }
  return dir;
}

test("shipped skills pass", () => {
  execFileSync("node", [lint], { stdio: "pipe" });
});

test("default run covers repo skills and plugin skills", () => {
  const out = execFileSync("node", [lint], { encoding: "utf8" });
  assert.match(out, /templates\/\.ai\/skills\/evolve-repo\/SKILL\.md/);
  assert.match(out, /(^|\s)skills\/setup\/SKILL\.md/);
});

test("valid fixture passes", () => {
  const dir = skillsDir({ good: "---\nname: good\ndescription: Use when testing: a colon is fine\n---\n\n# Good\n" });
  execFileSync("node", [lint, dir], { stdio: "pipe" });
});

test("bad fixtures fail with a reason each", () => {
  const dir = skillsDir({
    "name-mismatch": "---\nname: other\ndescription: Use when x\n---\n",
    "bad-start": "---\nname: bad-start\ndescription: Captures things\n---\n",
    "extra-key": "---\nname: extra-key\ndescription: Use when x\nversion: 1\n---\n",
    "too-long": `---\nname: too-long\ndescription: Use when ${"x".repeat(1020)}\n---\n`,
    "no-front-matter": "# Nothing\n",
  });
  fs.mkdirSync(path.join(dir, "missing-file"));
  const r = spawnSync("node", [lint, dir], { encoding: "utf8" });
  assert.equal(r.status, 1);
  for (const name of ["name-mismatch", "bad-start", "extra-key", "too-long", "no-front-matter", "missing-file"]) {
    assert.match(r.stderr, new RegExp(`${name}/SKILL.md`), name);
  }
});
