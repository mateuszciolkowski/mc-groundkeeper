import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadBlueprint, BlueprintError } from "../../generator/lib/blueprint.mjs";
import { buildOutputs } from "../../generator/lib/catalog.mjs";
import { buildContext } from "../../generator/lib/conditions.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
const TEMPLATES = path.join(ROOT, "templates");
const example = (n) => path.join(ROOT, "examples", `${n}.blueprint.json`);
const files = (bp) => Object.fromEntries(buildOutputs(bp, TEMPLATES).filter((o) => !o.symlink).map((o) => [o.dest, String(o.content)]));
const lines = (s) => s.replace(/\n$/, "").split("\n");
const isEntry = (d) => /(^|\/)(AGENTS|CLAUDE)\.md$/.test(d) || d === "PRODUCT.md" || d === ".cursor/rules/agents.mdc";
const NAMES = ["greenfield", "existing"];

for (const name of NAMES) {
  test(`${name}: entry-point budgets and AGENTS.md chain size`, () => {
    const f = files(loadBlueprint(example(name)));
    assert.ok(f["AGENTS.md"] && f["CLAUDE.md"]);
    let bytes = 0;
    for (const [d, c] of Object.entries(f)) {
      if (d === "AGENTS.md") assert.ok(lines(c).length <= 80, d);
      else if (d.endsWith("/AGENTS.md")) assert.ok(lines(c).length <= 40, d);
      if (/(^|\/)CLAUDE\.md$/.test(d)) assert.ok(lines(c).length <= 20, d);
      if (/(^|\/)AGENTS\.md$/.test(d)) bytes += Buffer.byteLength(c);
    }
    assert.ok(bytes <= 32768);
  });

  test(`${name}: root AGENTS.md lists component guides, no emphasis caps`, () => {
    const bp = loadBlueprint(example(name));
    const a = files(bp)["AGENTS.md"];
    assert.match(a, new RegExp(`^# ${bp.project.name}$`, "m"));
    assert.match(a, /^Status: /m);
    for (const c of bp.components.filter((c) => c.path !== ".")) {
      assert.ok(a.includes(`working in ${c.path}/ → read ${c.path}/AGENTS.md`), c.path);
    }
    assert.ok(!/IMPORTANT|\bMUST\b/.test(a));
    assert.match(a, /explicit confirmation/);
    assert.match(a, /superseding ADR/);
    assert.ok(!/proposed/i.test(a));
  });

  test(`${name}: rendered entry points have no tags and no empty sections`, () => {
    for (const [d, c] of Object.entries(files(loadBlueprint(example(name))))) {
      const md = isEntry(d) || d === "docs/README.md" || d === "docs/open-questions.md";
      if (!md && !d.startsWith(".ai/make/") && !d.endsWith("CODEOWNERS")) continue;
      assert.ok(!c.includes("{{"), `${d} has {{`);
      if (!md) continue;
      const ls = lines(c).filter((l) => l.trim() !== "");
      ls.forEach((l, i) => {
        if (/^#{1,6} /.test(l)) {
          const next = ls[i + 1];
          const deeper = next && /^#{1,6} /.test(next) && next.match(/^#+/)[0].length > l.match(/^#+/)[0].length;
          assert.ok(next !== undefined && (!/^#{1,6} /.test(next) || deeper), `${d}: empty section "${l}"`);
        }
      });
    }
  });

  test(`${name}: CODEOWNERS per platform covers the agent layer`, () => {
    const bp = loadBlueprint(example(name));
    const f = files(bp);
    for (const p of ["github", "gitlab"]) {
      const co = f[`.${p}/CODEOWNERS`];
      assert.equal(!!co, bp.platforms.includes(p), p);
      if (!co) continue;
      for (const pat of ["/.ai/", "/.agents/", "/.claude/", "/AGENTS.md", "**/AGENTS.md", "/CLAUDE.md", "**/CLAUDE.md", "/docs/adr/", "/docs/open-questions.md"]) {
        assert.match(co, new RegExp(`^${pat.replace(/[.*/]/g, "\\$&")} ${bp.project.owners.join(" ")}$`, "m"), `${p} ${pat}`);
      }
    }
  });

  test(`${name}: settings.json has no forbidden keys`, () => {
    const s = files(loadBlueprint(example(name)))[".claude/settings.json"];
    for (const k of ["enableAllProjectMcpServers", "enabledMcpjsonServers", '"env"', "apiKeyHelper", "bypassPermissions"]) assert.ok(!s.includes(k), k);
  });
}

test("greenfield: component entry points, nothing copied from root", () => {
  const f = files(loadBlueprint(example("greenfield")));
  const root = new Set(lines(f["AGENTS.md"]).filter((l) => l.trim() && !l.startsWith("#")));
  for (const c of ["backend", "frontend"]) {
    const a = f[`${c}/AGENTS.md`];
    assert.ok(a, c);
    assert.match(a, new RegExp(`^# ${c}$`, "m"));
    for (const l of lines(a)) assert.ok(!root.has(l), `${c}: copied "${l}"`);
    assert.equal(f[`${c}/CLAUDE.md`], "@AGENTS.md\n");
  }
  assert.match(f["frontend/AGENTS.md"], /^## Guards$/m);
  assert.match(f["frontend/AGENTS.md"], /`frontend\/\*\*`.*`PRODUCT\.md`/);
  assert.ok(!/^## Guards$/m.test(f["backend/AGENTS.md"]));
  assert.match(f["backend/AGENTS.md"], /knowledge-lookup\.sh backend\//);
});

test("greenfield: AGENTS.md mentions every co-change rule", () => {
  const bp = loadBlueprint(example("greenfield"));
  bp.guards.coChange = [{ glob: "backend/app/api/**", doc: "docs/contracts/" }];
  const a = files(bp)["AGENTS.md"];
  for (const r of buildContext(bp).guardRules) {
    assert.ok(a.includes(`a change to \`${r.glob}\` updates \`${r.doc}\` in the same change`), r.glob);
  }
});

test("CLAUDE.md imports AGENTS.md and adds Claude Code notes", () => {
  const c = files(loadBlueprint(example("greenfield")))["CLAUDE.md"];
  assert.equal(lines(c)[0], "@AGENTS.md");
  assert.match(c, /^## Claude Code$/m);
});

test("open questions: seeded entries render all five fields; empty → No open questions.", () => {
  const bp = loadBlueprint(example("greenfield"));
  assert.ok(bp.openQuestions.length >= 1);
  const oq = files(bp)["docs/open-questions.md"];
  bp.openQuestions.forEach((q, i) => {
    const block = oq.split(`## OQ-${i + 1} — ${q.question}\n`)[1];
    assert.ok(block, `OQ-${i + 1} heading`);
    const head = block.split("\n## ")[0];
    for (const l of ["Status: open", `What we don't know: ${q.question}`, `Why it matters: ${q.why}`, `How to find out: ${q.howToFind}`, `Current interim decision: ${q.interim}`]) {
      assert.ok(head.includes(l), `OQ-${i + 1}: ${l}`);
    }
  });
  assert.match(oq, /TODO\(OQ-/);
  const e = loadBlueprint(example("existing"));
  assert.deepEqual(e.openQuestions, []);
  assert.match(files(e)["docs/open-questions.md"], /^No open questions\.$/m);
});

test("PRODUCT.md only with product", () => {
  const g = files(loadBlueprint(example("greenfield")))["PRODUCT.md"];
  assert.ok(g);
  for (const h of ["## Platform", "## Users", "## Scope", "## Non-goals"]) assert.match(g, new RegExp(`^${h}$`, "m"));
  assert.ok(files(loadBlueprint(example("greenfield")))[".ai/skills/product-guard/SKILL.md"]);
  const e = files(loadBlueprint(example("existing")));
  assert.equal(e["PRODUCT.md"], undefined);
  assert.equal(e[".ai/skills/product-guard/SKILL.md"], undefined);
  assert.ok(e[".ai/skills/finish-task/SKILL.md"]);
  const bp = loadBlueprint(example("greenfield"));
  bp.product.lookAndFeel = { tone: "calm", never: ["autoplay sound"] };
  const p = files(bp)["PRODUCT.md"];
  assert.match(p, /^## Look & feel$/m);
  assert.match(p, /^### Tone\ncalm$/m);
  assert.match(p, /^### Never\n- autoplay sound$/m);
  assert.ok(!/^### Tokens$/m.test(p));
});

test("adapters only when chosen", () => {
  const bp = loadBlueprint(example("greenfield"));
  let f = files(bp);
  assert.deepEqual(JSON.parse(f[".gemini/settings.json"]), { context: { fileName: ["AGENTS.md"] } });
  assert.equal(f[".cursor/rules/agents.mdc"], undefined);
  bp.agents.adapters = ["cursor"];
  f = files(bp);
  assert.equal(f[".gemini/settings.json"], undefined);
  assert.match(f[".cursor/rules/agents.mdc"], /AGENTS\.md/);
  assert.match(f[".github/CODEOWNERS"], /^\/\.cursor\/ /m);
  assert.ok(!/^\/\.gemini\//m.test(f[".github/CODEOWNERS"]));
});

test("review skills only when chosen in agents.skills", () => {
  const tree = (d) => {
    const abs = path.join(TEMPLATES, d);
    return fs.existsSync(abs) ? fs.readdirSync(abs, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(TEMPLATES, path.join(e.parentPath ?? e.path, e.name))) : [];
  };
  const review = [...tree(".ai/skills/review"), ".claude/agents/review-lens.md", ".claude/skills/review", ".agents/skills/review"];
  const address = [...tree(".ai/skills/address-review"), ".claude/skills/address-review", ".agents/skills/address-review"];
  assert.ok(review.includes(".ai/skills/review/references/report-format.md"));
  assert.ok(address.includes(".ai/skills/address-review/SKILL.md") && address.includes(".ai/skills/address-review/scripts/check-pr-context.sh"));
  const dests = (skills) => {
    const bp = loadBlueprint(example("existing"));
    bp.agents.skills = skills;
    return new Set(buildOutputs(bp, TEMPLATES).map((o) => o.dest));
  };
  const hasAll = (set, list) => list.every((f) => set.has(f));
  const hasNone = (set, list) => list.every((f) => !set.has(f));
  assert.deepEqual(loadBlueprint(example("existing")).agents.skills, []);
  let d = dests([]);
  assert.ok(hasNone(d, review) && hasNone(d, address));
  d = dests(["review", "address-review"]);
  assert.ok(hasAll(d, review) && hasAll(d, address));
  d = dests(["review"]);
  assert.ok(hasAll(d, review) && hasNone(d, address));
  d = dests(["address-review"]);
  assert.ok(hasNone(d, review) && hasAll(d, address));
});

test("agents.skills accepts only known skills", () => {
  const bp = JSON.parse(fs.readFileSync(example("existing"), "utf8"));
  bp.agents = { skills: ["review", "bogus"] };
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bp-")), "bp.json");
  fs.writeFileSync(p, JSON.stringify(bp));
  assert.throws(() => loadBlueprint(p), BlueprintError);
});

test("docs/README.md maps existing docs folders", () => {
  const g = files(loadBlueprint(example("greenfield")))["docs/README.md"];
  for (const d of ["adr/", "lessons/", "areas/", "open-questions.md", "database/"]) assert.ok(g.includes(d), d);
  const bp = loadBlueprint(example("greenfield"));
  bp.knowledge.enabled = false;
  bp.custom.docs = [{ path: "docs/contracts/", title: "API contracts", purpose: "request and response shapes" }];
  const r = files(bp)["docs/README.md"];
  assert.ok(!r.includes("lessons/") && r.includes("contracts/"));
  assert.ok(files(loadBlueprint(example("existing")))["docs/README.md"].includes("audit/"));
  // database/ ships with the database-docs skill: any component with a db, ORM or not
  delete bp.components[0].db.orm;
  const noOrm = files(bp);
  assert.ok(noOrm["docs/README.md"].includes("database/") && noOrm[".ai/skills/database-docs/SKILL.md"]);
});

test("agent.mk: ratchet per configured check, security only with a tool, custom targets in agent-help", () => {
  const bp = loadBlueprint(example("greenfield"));
  bp.components[0].ratchet = [{ name: "ruff", command: "uv run ruff check --output-format concise ." }];
  bp.components[1].ratchet = [{ name: "eslint", command: "pnpm eslint -f unix ." }];
  bp.custom.makeTargets = [{ name: "seed", command: "bash scripts/seed.sh", description: "load demo books" }];
  const mk = files(bp)[".ai/make/agent.mk"];
  assert.match(mk, /^\tbash \.ai\/hooks\/ratchet\.sh check ruff 'cd backend && uv run ruff check --output-format concise \.'$/m);
  assert.match(mk, /^\tbash \.ai\/hooks\/ratchet\.sh check eslint 'cd frontend && pnpm eslint -f unix \.'$/m);
  assert.match(mk, /^\tbash \.ai\/hooks\/doc-guard\.sh --range \$\(BASE\) HEAD$/m);
  assert.match(mk, /^\tbash \.ai\/hooks\/entrypoint-budget\.sh$/m);
  assert.match(mk, /^BASE \?= origin\/main$/m);
  assert.match(mk, /^security-deps:$/m);
  assert.match(mk, /^seed:$/m);
  assert.match(mk, /^\tbash scripts\/seed\.sh$/m);
  const help = mk.split(/^agent-help:$/m)[1];
  assert.ok(help && help.includes("seed") && help.includes("load demo books"));
  for (const l of lines(mk)) assert.ok(!/^ {2,}\S/.test(l), `space-indented recipe: ${l}`);
  bp.components.forEach((c) => delete c.security);
  const off = files(bp)[".ai/make/agent.mk"];
  assert.ok(!/^security-deps:/m.test(off) && !/^security:/m.test(off));
  const e = files(loadBlueprint(example("existing")))[".ai/make/agent.mk"];
  assert.ok(!/^security-deps:/m.test(e));
});

const loadObj = (obj) => {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bp-")), "bp.json");
  fs.writeFileSync(p, JSON.stringify(obj));
  return loadBlueprint(p);
};
const greenObj = () => JSON.parse(fs.readFileSync(example("greenfield"), "utf8"));
const recipe = (mk, target) => (mk.split(new RegExp(`^${target}:.*$`, "m"))[1] || "").split(/\n(?!\t)/)[0];

test("security: tool names map to scanning invocations", () => {
  const cases = {
    secrets: { gitleaks: /^gitleaks git /, trufflehog: /^trufflehog git file:\/\/\. --fail$/ },
    code: { semgrep: /^cd backend && semgrep scan .*--error/ },
    deps: {
      "pip-audit": /^cd backend && .*uv export .*&& uvx pip-audit --no-deps --disable-pip -r /,
      "npm-audit": /^cd backend && npm audit$/, "pnpm-audit": /^cd backend && pnpm audit$/,
      govulncheck: /^cd backend && govulncheck \.\/\.\.\.$/, "cargo-audit": /^cd backend && cargo audit$/,
      "bundler-audit": /^cd backend && bundle-audit check/,
    },
  };
  for (const [kind, tools] of Object.entries(cases)) {
    for (const [tool, re] of Object.entries(tools)) {
      const o = greenObj();
      o.components[0].security = { [kind]: tool };
      const mk = files(loadObj(o))[".ai/make/agent.mk"];
      const lines = recipe(mk, `security-${kind}`).split("\n").filter(Boolean).map((l) => l.replace(/^\t/, "").replace(/\$\$/g, "$"));
      assert.equal(lines.length, 1, `${tool}: ${lines}`);
      assert.match(lines[0], re, tool);
    }
  }
});

test("security: unknown bare name rejected, spaced command verbatim, secrets once at root", () => {
  const o = greenObj();
  o.components[0].security = { secrets: "leakfinder" };
  assert.throws(() => loadObj(o), BlueprintError);
  o.components[0].security = { code: "gitleaks" };
  assert.throws(() => loadObj(o), BlueprintError, "tool of another kind");
  o.components[0].security = { secrets: "gitleaks", deps: "uv run my-audit --strict" };
  o.components[1].security = { secrets: "gitleaks" };
  const mk = files(loadObj(o))[".ai/make/agent.mk"];
  assert.equal(recipe(mk, "security-deps").trim(), "cd backend && uv run my-audit --strict");
  const sec = recipe(mk, "security-secrets").split("\n").filter(Boolean);
  assert.equal(sec.length, 1);
  assert.match(sec[0], /^\tgitleaks git /);
  const o2 = greenObj();
  o2.components[0].security = { secrets: "gitleaks" };
  const mk2 = files(loadObj(o2))[".ai/make/agent.mk"];
  assert.match(mk2, /^security-secrets:$/m);
  assert.ok(!/^security-deps:/m.test(mk2));
});

test("custom make targets validated", () => {
  for (const t of [
    { name: "Seed", command: "x" }, { name: "guard", command: "x" }, { name: "agent-help", command: "x" },
    { name: "seed", command: "a\nb" }, { name: "seed", command: "x", description: "a\nb" },
  ]) {
    const o = greenObj();
    o.custom = { makeTargets: [t] };
    assert.throws(() => loadObj(o), BlueprintError, JSON.stringify(t));
  }
  const o = greenObj();
  o.custom = { makeTargets: [{ name: "seed-db", command: "x" }] };
  assert.doesNotThrow(() => loadObj(o));
});

test("config.json reading order matches AGENTS.md", () => {
  const f = files(loadBlueprint(example("greenfield")));
  const order = JSON.parse(f[".ai/config.json"]).readingOrder;
  const listed = f["AGENTS.md"].split("## Reading order\n")[1].match(/`[^`]+`/g).map((x) => x.slice(1, -1));
  assert.deepEqual(order, ["AGENTS.md", ...listed]);
});

test("schema: project.owners required, openQuestions validated", () => {
  const bad = (mut) => {
    const obj = JSON.parse(fs.readFileSync(example("greenfield"), "utf8"));
    mut(obj);
    const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bp-")), "bp.json");
    fs.writeFileSync(p, JSON.stringify(obj));
    assert.throws(() => loadBlueprint(p), BlueprintError);
  };
  bad((o) => delete o.project.owners);
  bad((o) => (o.project.owners = []));
  bad((o) => (o.openQuestions = [{ question: "x" }]));
});

test("entrypoint-budget.sh fails on an 81-line root AGENTS.md", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "budget-"));
  spawnSync("git", ["init", "-q", dir]);
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "x\n".repeat(81));
  const r = spawnSync("bash", [path.join(TEMPLATES, ".ai/hooks/entrypoint-budget.sh")], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 1, r.stderr + r.stdout);
});

test("AGENTS.md lists make guard only with the guard item, make ratchet only with ratchet commands", () => {
  const listed = (bp, t) => files(bp)["AGENTS.md"].includes(`- \`make ${t}\` —`);
  const g = loadBlueprint(example("greenfield"));
  assert.ok(listed(g, "guard") && !listed(g, "ratchet"));
  g.components[0].ratchet = [{ name: "ruff", command: "uv run ruff check ." }];
  assert.ok(listed(g, "ratchet") && listed(g, "ratchet-update"));
  const e = loadBlueprint(example("existing"));
  assert.ok(!listed(e, "guard") && /^\.PHONY:.* guard /m.test(files(e)[".ai/make/agent.mk"]));
  assert.match(files(e)["AGENTS.md"], /^Status: existing code — run `\/mc-groundkeeper:audit`/m);
});

test("macOS .DS_Store litter in templates is never an output", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ainr-tpl-"));
  fs.cpSync(TEMPLATES, dir, { recursive: true });
  fs.writeFileSync(path.join(dir, ".DS_Store"), "x");
  fs.writeFileSync(path.join(dir, ".ai/.DS_Store"), "x");
  const dests = buildOutputs(loadBlueprint(example("greenfield")), dir).map((o) => o.dest);
  assert.ok(dests.length > 0);
  assert.deepEqual(dests.filter((d) => d.includes(".DS_Store")), []);
});
