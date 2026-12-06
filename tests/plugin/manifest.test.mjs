// Plugin wiring: manifest, marketplace entry, and every `/<plugin>:<cmd>` reference
// in shipped text resolving to a command file or a plugin skill.
// `claude plugin validate .` (CI, without --strict: see docs/adr/0007) checks the manifests; this covers wiring it does not.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../..", import.meta.url));
const read = (p) => fs.readFileSync(path.join(repo, p), "utf8");
const plugin = JSON.parse(read(".claude-plugin/plugin.json"));
const commands = fs.readdirSync(path.join(repo, "commands")).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
const skills = fs.readdirSync(path.join(repo, "skills"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);

function mdFiles(dir) {
  return fs.readdirSync(path.join(repo, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) return mdFiles(rel);
    return /\.md(\.tmpl)?$/.test(e.name) ? [rel] : [];
  });
}

test("marketplace lists the plugin from the repo root under the manifest name", () => {
  const market = JSON.parse(read(".claude-plugin/marketplace.json"));
  assert.ok(market.name && market.owner?.name);
  assert.deepEqual(market.plugins.map((p) => [p.name, p.source]), [[plugin.name, "./"]]);
});

test("no command shares a name with a plugin skill (the command would shadow the skill)", () => {
  assert.deepEqual(commands.filter((c) => skills.includes(c)), []);
});

test("every /<plugin>:<cmd> reference uses the manifest name and resolves", () => {
  const bad = [];
  for (const file of [...mdFiles("skills"), ...mdFiles("commands"), ...mdFiles("templates")]) {
    for (const m of read(file).matchAll(/(?<![\w.\/])\/([a-z0-9-]+):([a-z][a-z0-9-]*)\b/g)) {
      if (m[1] !== plugin.name || !(commands.includes(m[2]) || skills.includes(m[2]))) bad.push(`${file}: ${m[0]}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("the plugin's review-lens agent is byte-identical to the template the review skill installs", () => {
  assert.ok(fs.readFileSync(path.join(repo, "agents/review-lens.md")).equals(fs.readFileSync(path.join(repo, "templates/.claude/agents/review-lens.md"))));
});

test("address-review carries a byte-identical copy of the review report format", () => {
  const read = (skill) => fs.readFileSync(path.join(repo, `templates/.ai/skills/${skill}/references/report-format.md`));
  assert.ok(read("address-review").equals(read("review")));
});
