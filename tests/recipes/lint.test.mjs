import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HEADINGS } from "./lint.mjs";

const lint = fileURLToPath(new URL("lint.mjs", import.meta.url));
const recipe = (body) => HEADINGS.map((h) => `## ${h}\n\n${body(h)}\n`).join("\n");

function recipesDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-recipes-"));
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
}

test("shipped recipes pass", () => {
  execFileSync("node", [lint], { stdio: "pipe" });
});

test("valid fixture passes; README and fenced ## lines are ignored", () => {
  const dir = recipesDir({
    "good.md": `# Good\n\n${recipe((h) => (h === "Container image" ? "Not applicable: no server" : "```make\n## not a heading\n```"))}`,
    "README.md": "# How to add a recipe\n\n## Anything\n",
  });
  execFileSync("node", [lint, dir], { stdio: "pipe" });
});

test("bad fixtures fail with a reason each", () => {
  const dir = recipesDir({
    "missing.md": recipe(() => "x").replace("## Detect\n", ""),
    "extra.md": `${recipe(() => "x")}\n## Extra\n\nx\n`,
    "order.md": recipe(() => "x").replace("## Detect", "## Tmp").replace("## Tool configs", "## Detect").replace("## Tmp", "## Tool configs"),
    "empty.md": recipe((h) => (h === "Minimal slice" ? "" : "x")),
    "na-required.md": recipe((h) => (h === "Security tools" ? "Not applicable: none" : "x")),
    "na-no-reason.md": recipe((h) => (h === "Container image" ? "Not applicable" : "x")),
  });
  const r = spawnSync("node", [lint, dir], { encoding: "utf8" });
  assert.equal(r.status, 1);
  for (const name of ["missing", "extra", "order", "empty", "na-required", "na-no-reason"]) {
    assert.match(r.stderr, new RegExp(`^${name}\\.md: `, "m"), name);
  }
});
