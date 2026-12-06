// Lint stack recipes: node tests/recipes/lint.mjs [recipes-dir]
// Each <dir>/*.md except README.md has exactly the HEADINGS below as its `##` headings, in order,
// none empty. Only OPTIONAL sections may be "Not applicable: <reason>".
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const HEADINGS = ["Detect", "Makefile targets", "Tool configs", "Minimal slice", "Ratchet commands", "Dependency patterns", "Security tools", "CI component job", "Database docs sync test", "Container image"];
const OPTIONAL = ["Database docs sync test", "Container image"];

const root = process.argv[2] || fileURLToPath(new URL("../../recipes", import.meta.url));
const errors = [];

function check(file) {
  const err = (msg) => errors.push(`${file}: ${msg}`);
  const sections = [];
  let fence = false;
  for (const line of fs.readFileSync(path.join(root, file), "utf8").split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = !fence && line.match(/^##\s+(.+?)\s*$/);
    if (h) sections.push({ name: h[1], body: "" });
    else if (sections.length) sections[sections.length - 1].body += line + "\n";
  }
  const names = sections.map((s) => s.name);
  if (names.join("|") !== HEADINGS.join("|")) err(`## headings must be exactly, in order: ${HEADINGS.join(", ")}; found: ${names.join(", ") || "none"}`);
  for (const s of sections) {
    const body = s.body.trim();
    if (!body) err(`section "${s.name}" is empty`);
    else if (/^not applicable\b/i.test(body)) {
      if (!OPTIONAL.includes(s.name)) err(`section "${s.name}" cannot be "Not applicable"`);
      else if (!/^Not applicable:\s*\S/.test(body)) err(`section "${s.name}": write "Not applicable: <reason>"`);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!fs.existsSync(root)) errors.push(`${root}: missing`);
  else {
    const files = fs.readdirSync(root).filter((f) => f.endsWith(".md") && f !== "README.md");
    if (!files.length) errors.push(`${root}: no recipes`);
    for (const f of files) check(f);
  }
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
}
