import fs from "node:fs";
import path from "node:path";
import { render } from "./render.mjs";
import { CONDITIONS, buildContext } from "./conditions.mjs";

const EACH = "__each_component__";
// Seed-once: the repo's own skills and agents edit these (indexes, open questions, product rules).
// Created when absent, never updated or reported as a conflict afterwards (manifest value "seed").
export const SEED = new Set(["docs/adr/README.md", "docs/lessons/README.md", "docs/areas/README.md", "docs/open-questions.md", "PRODUCT.md"]);
// Git hosts read only one CODEOWNERS file: when the repo already has one, ours would override or be ignored.
export const CODEOWNERS = ["CODEOWNERS", "docs/CODEOWNERS", ".github/CODEOWNERS", ".gitlab/CODEOWNERS"];
const EXEC = (rel) => rel.endsWith(".sh") || rel.startsWith(".ai/hooks/git/");

function* walk(dir, rel = "") {
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.name === ".DS_Store") continue; // macOS Finder litter in a plugin checkout, never a template
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) yield* walk(dir, r);
    else yield r;
  }
}

function included(rel, bp) {
  const parts = rel.split("/");
  for (let i = 1; i <= parts.length; i++) {
    const cond = CONDITIONS[parts.slice(0, i).join("/")];
    if (cond && !cond(bp)) return false;
  }
  return true;
}

function checkDest(dest) {
  const norm = path.posix.normalize(dest);
  if (path.posix.isAbsolute(dest) || norm === ".." || norm.startsWith("../")) {
    throw new Error(`Output path is absolute or escapes the target: ${dest}`);
  }
}

export function buildOutputs(bp, templatesDir) {
  const skillsDir = path.join(templatesDir, ".ai/skills");
  const skills = fs.existsSync(skillsDir)
    ? fs.readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory() && included(`.ai/skills/${e.name}`, bp)).map((e) => e.name).sort()
    : [];
  const ctx = { ...buildContext(bp), skills: [...skills, ...bp.custom.skills.map((s) => s.name)].join(", ") };
  const outputs = [];
  const keep = new Set(bp.custom.keep.map((k) => path.posix.normalize(k)));
  const emit = (rel, destRel, c) => {
    const src = fs.readFileSync(path.join(templatesDir, rel));
    const isTmpl = rel.endsWith(".tmpl");
    const dest = isTmpl ? destRel.slice(0, -5) : destRel;
    checkDest(dest);
    const o = { dest, content: isTmpl ? render(src.toString("utf8"), c) : src };
    if (EXEC(dest)) o.mode = 0o755;
    if (SEED.has(dest)) o.seed = true;
    if (CODEOWNERS.includes(dest)) o.yieldTo = CODEOWNERS;
    outputs.push(o);
  };

  for (const rel of walk(templatesDir)) {
    if (!included(rel.replace(/\.tmpl$/, ""), bp)) continue;
    if (rel.split("/").includes(EACH)) {
      for (const component of ctx.components) {
        if (component.path === ".") continue;
        emit(rel, rel.split("/").map((s) => (s === EACH ? component.path : s)).join("/"), { ...ctx, component });
      }
    } else {
      emit(rel, rel, ctx);
    }
  }

  for (const name of skills) {
    for (const root of [".claude/skills", ".agents/skills"]) {
      outputs.push({ dest: `${root}/${name}`, symlink: `../../.ai/skills/${name}` });
    }
  }
  for (const o of outputs) if (keep.has(o.dest)) o.keep = true; // custom.keep: the repo owns this file
  return outputs;
}
