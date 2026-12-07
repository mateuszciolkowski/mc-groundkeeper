import { CI_ITEMS, resolveCiItems, securityCommand } from "./blueprint.mjs";

// Keyed by template path relative to the templates dir, without ".tmpl";
// "__each_component__" stays literal. A key may also be a directory (e.g.
// ".ai/skills/foo") and then covers everything under it. No entry = always included.
const knowledge = (bp) => bp.knowledge.enabled;

const hasSecurityDeps = (bp) => buildContext(bp).has.securityDeps;

export const CONDITIONS = {
  "docs/lessons": knowledge,
  ".ai/skills/capture-lesson": knowledge,
  "docs/areas": knowledge,
  ".ai/hooks/knowledge-index.sh": knowledge,
  ".ai/hooks/knowledge-lookup.sh": knowledge,
  ".ai/hooks/oq-check.sh": knowledge,
  ".ai/hooks/knowledge-inject.sh": knowledge,
  ".ai/hooks/dependency-scan.sh": (bp) => hasSecurityDeps(bp),
  ".ai/dependency-patterns.txt": (bp) => hasSecurityDeps(bp),
  ".ai/.gitignore": knowledge,
  ".github": (bp) => buildContext(bp).has.github,
  ".gitlab": (bp) => buildContext(bp).has.gitlab,
  ".gitlab-ci.yml": (bp) => buildContext(bp).has.gitlab,
  ".github/workflows/agent-layer.yml": (bp) => buildContext(bp).has.agentLayer,
  ".gitlab/ci/agent-layer.yml": (bp) => buildContext(bp).has.agentLayer,
  ".github/dependabot.yml": (bp) => buildContext(bp).has.depsBot,
  "renovate.json": (bp) => { const h = buildContext(bp).has; return h.gitlab && !h.github && h.depsBot; },
  ".github/workflows/release.yml": (bp) => buildContext(bp).has.release,
  "PRODUCT.md": (bp) => !!bp.product,
  ".ai/skills/product-guard": (bp) => !!bp.product,
  ".ai/skills/database-docs": (bp) => buildContext(bp).has.db,
  ".gemini": (bp) => bp.agents.adapters.includes("gemini"),
  ".cursor": (bp) => bp.agents.adapters.includes("cursor"),
  ".ai/skills/review": (bp) => bp.agents.skills.includes("review"),
  ".claude/agents/review-lens.md": (bp) => bp.agents.skills.includes("review"),
  ".ai/skills/address-review": (bp) => bp.agents.skills.includes("address-review"),
};

const UI_FRAMEWORKS = ["react", "vue", "svelte", "angular", "solid", "next", "nuxt", "astro"];

const camel = (id) => id.replace(/-(\w)/g, (_, c) => c.toUpperCase());

// Shell/make quoting for commands rendered into agent.mk recipes.
const sq = (s) => `'${s.replace(/'/g, "'\\''")}'`;
const shWord = (s) => (/^[\w./-]+$/.test(s) ? s : sq(s));
const mk = (s) => s.replace(/\$/g, "$$$$");
const inDir = (p, cmd) => (p === "." ? cmd : `cd ${shWord(p)} && ${cmd}`);
const SECURITY = [["deps", "dependency vulnerability scan"], ["secrets", "secret scan"], ["code", "static analysis (SAST)"]];
const TOOL_TARGETS = ["lint", "typecheck", "test", "build"];
// Dependabot package-ecosystem per packageManager (else per language); unknown = skipped.
const ECOSYSTEMS = { uv: "uv", pip: "pip", poetry: "pip", pipenv: "pip", npm: "npm", pnpm: "npm", yarn: "npm", bun: "bun", go: "gomod", cargo: "cargo", bundler: "bundler", composer: "composer", maven: "maven", gradle: "gradle", nuget: "nuget", mix: "mix" };
const LANG_ECOSYSTEMS = { python: "pip", typescript: "npm", javascript: "npm", go: "gomod", rust: "cargo", ruby: "bundler", php: "composer", elixir: "mix", java: "maven", kotlin: "gradle", csharp: "nuget" };

export function buildContext(bp) {
  const ciItems = resolveCiItems(bp.ci);
  const components = bp.components.map((c) => ({ ...c, hasDb: !!c.db }));
  const has = {
    github: bp.platforms.includes("github"),
    gitlab: bp.platforms.includes("gitlab"),
    db: components.some((c) => c.hasDb),
    product: !!bp.product,
    remoteAsk: bp.oversight.remote === "ask",
    remotePr: bp.oversight.remote === "pr",
    remoteAuto: bp.oversight.remote === "auto",
    remoteGuarded: bp.oversight.remote !== "auto",
    manualTest: bp.oversight.manualTest,
  };
  for (const id of CI_ITEMS) has[id] = has[camel(id)] = ciItems.includes(id);
  has.ratchet = ciItems.includes("ratchet") && components.some((c) => c.ratchet && c.ratchet.length); // no entries, no job
  has.securityDeps = has["security-deps"] = has["security-deps"] && components.some((c) => c.security && c.security.deps);
  const guardRules = [...bp.guards.coChange];
  if (has.product) {
    for (const c of components) {
      if (UI_FRAMEWORKS.includes(String(c.framework || "").toLowerCase())) {
        guardRules.push({ glob: `${c.path === "." ? "" : c.path + "/"}**`, doc: "PRODUCT.md" });
      }
    }
  }
  const prefix = (c) => (c.path === "." ? "" : c.path + "/");
  for (const c of components) {
    c.guards = c.path === "." ? [] : guardRules.filter((r) => r.glob.startsWith(prefix(c)));
    c.commands = bp.taskRunner.kind === "make"
      ? TOOL_TARGETS.map((t) => `make -C ${shWord(c.path)} ${t}`)
      : ["lint", "typecheck", "test"].filter((t) => c.tools[t]).map((t) => inDir(c.path, c.tools[t]));
    c.conventions = [
      ...(c.packageManager ? [`Packages: ${c.packageManager}`] : []),
      ...(c.db ? [`Database: ${c.db.engine}${c.db.orm ? ` via ${c.db.orm}` : ""}`] : []),
      ...["lint", "format", "typecheck", "test"].filter((t) => c.tools[t]).map((t) => `${t}: \`${c.tools[t]}\``),
    ];
  }
  const allRatchet = components.flatMap((c) => (c.ratchet || []).map((r) => ({ ...r, component: c.name, path: c.path })));
  for (const r of allRatchet) r.make = mk(`${shWord(r.name)} ${sq(inDir(r.path, r.command))}`);
  // secrets: once at the repo root (whole history); deps and code: per component directory
  const security = SECURITY.map(([kind, description]) => {
    const cmds = components.map((c) => [c, securityCommand(kind, c)]).filter(([, cmd]) => cmd)
      .map(([c, cmd]) => mk(kind === "secrets" ? cmd : inDir(c.path, cmd)));
    return { name: `security-${kind}`, description, commands: [...new Set(cmds)] };
  }).filter((t) => t.commands.length);
  // CI: security jobs only for selected items that have a make target; custom steps quoted for YAML.
  const ciSecurity = security.filter((t) => has[t.name]).map((t) => t.name);
  const ciSteps = bp.custom.ciSteps.map((s, i) => ({ id: `custom-${i + 1}`, name: JSON.stringify(s.name), glName: JSON.stringify(`custom: ${s.name}`), command: JSON.stringify(s.command) }));
  has.agentLayer = has.guard || has.ratchet || has.commitFormat || has.prCheck || ciSecurity.length > 0 || ciSteps.length > 0;
  const ecosystems = components.map((c) => ({
    name: c.name, language: c.language, packageManager: c.packageManager,
    ecosystem: ECOSYSTEMS[String(c.packageManager || "").toLowerCase()] || LANG_ECOSYSTEMS[String(c.language || "").toLowerCase()],
    directory: c.path === "." ? "/" : `/${c.path}`,
  }));
  const customTargets = bp.custom.makeTargets.map((t) => ({ ...t, make: mk(t.command), description: t.description || t.command }));
  const targets = [
    { name: "guard", description: "doc co-change rules since BASE (origin/main) and entry-point budgets" },
    { name: "ratchet", description: "no new findings against .ai/baseline/" },
    { name: "ratchet-update", description: "shrink baselines after fixing findings" },
    ...(bp.knowledge.enabled ? [{ name: "knowledge", description: "rebuild .ai/knowledge-index.txt" }] : []),
    { name: "pr-check", description: "check a PR/MR body: make pr-check PR_BODY=<file>" },
    { name: "hooks-install", description: "install the git hooks" },
    ...(security.length ? [{ name: "security", description: "every configured security scan" }] : []),
    ...security,
    ...customTargets,
    { name: "agent-help", description: "list the agent-layer targets" },
  ];
  const productGlobs = guardRules.filter((r) => r.doc === "PRODUCT.md").map((r) => `\`${r.glob}\``).join(", ");
  const lf = (bp.product && bp.product.lookAndFeel) || {};
  return {
    ...bp,
    guardRules,
    ciItems,
    has,
    isExisting: bp.mode === "existing",
    components,
    allDependencyPatterns: components.flatMap((c) => c.dependencyPatterns || []),
    allRatchet,
    status: bp.mode === "existing" ? "existing code — run `/mc-groundkeeper:audit`; reports land in docs/audit/" : "skeleton",
    componentGuides: components.filter((c) => c.path !== "."),
    makeTargets: targets,
    // AGENTS.md lists guard/ratchet only when the blueprint turns them on (agent.mk keeps every target).
    entryTargets: targets.filter((t) => (t.name === "guard" ? has.guard : t.name.startsWith("ratchet") ? allRatchet.length > 0 : true)),
    helpLines: targets.map((t) => sq(`${t.name.padEnd(16)} ${t.description}`).replace(/\$/g, "$$$$")),
    security,
    customTargets,
    ci: { security: ciSecurity, steps: ciSteps, ecosystems, componentFiles: components.map((c) => `.gitlab/ci/${c.name}.yml`), gitlabImage: bp.ci.gitlabImage || "buildpack-deps:bookworm" },
    codeOwners: bp.project.owners.join(" "),
    ownedPaths: [
      "/AGENTS.md", "**/AGENTS.md", "/CLAUDE.md", "**/CLAUDE.md",
      ...(has.product ? ["/PRODUCT.md"] : []),
      "/.claude/", "/.ai/", "/.agents/",
      ...(bp.agents.adapters.includes("gemini") ? ["/.gemini/"] : []),
      ...(bp.agents.adapters.includes("cursor") ? ["/.cursor/"] : []),
      "/docs/adr/",
      ...(bp.knowledge.enabled ? ["/docs/lessons/", "/docs/areas/"] : []),
      "/docs/open-questions.md",
      ...(has.github ? ["/.github/"] : []),
      ...(has.gitlab ? ["/.gitlab-ci.yml", "/.gitlab/"] : []),
    ],
    reviewLensesJson: JSON.stringify(bp.agents.reviewLenses),
    openQuestionList: bp.openQuestions.map((q, i) => ({ ...q, id: `OQ-${i + 1}` })),
    productGlobs,
    lookAndFeel: { ...lf, any: Object.values(lf).some((v) => (Array.isArray(v) ? v.length : !!v)) },
    readingOrder: [...(has.product ? ["PRODUCT.md"] : []), "docs/ARCHITECTURE.md", "docs/adr/README.md", "docs/open-questions.md"],
  };
}
