// Lint shipped skills: node tests/skills/lint.mjs [skills-dir...]
// Default: repo skills (templates/.ai/skills) and plugin skills (skills/).
// Each <dir>/SKILL.md: front matter with exactly `name` (== dir) and `description`
// (single line, starts "Use when", <= 1024 chars); file under 500 lines.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../..", import.meta.url));
const roots = process.argv.length > 2 ? process.argv.slice(2) : ["templates/.ai/skills", "skills"].map((d) => path.join(repo, d));
const errors = [];
const checked = [];

function check(root, name) {
  const file = path.join(root, name, "SKILL.md");
  checked.push(path.relative(repo, file));
  const err = (msg) => errors.push(`${name}/SKILL.md: ${msg}`);
  if (!fs.existsSync(file)) return err("missing");
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return err("no front matter");
  const fm = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) return err(`unsupported front matter line: ${line}`);
    fm[kv[1]] = kv[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  const extra = Object.keys(fm).filter((k) => k !== "name" && k !== "description");
  if (extra.length) err(`only name and description allowed, found: ${extra.join(", ")}`);
  if (fm.name !== name) err(`name "${fm.name}" does not match directory`);
  const d = fm.description || "";
  if (!d.startsWith("Use when")) err('description must start with "Use when"');
  if (d.length > 1024) err(`description is ${d.length} chars (max 1024)`);
  if (text.split("\n").length >= 500) err("500 lines or more");
}

for (const root of roots) {
  if (!fs.existsSync(root)) continue;
  for (const e of fs.readdirSync(root, { withFileTypes: true })) if (e.isDirectory()) check(root, e.name);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`checked ${checked.join(" ")}`);
