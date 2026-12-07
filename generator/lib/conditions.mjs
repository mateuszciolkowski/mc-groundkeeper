import { CI_ITEMS, resolveCiItems, securityCommand } from "./blueprint.mjs";

// Keyed by template path relative to the templates dir, without ".tmpl";
// "__each_component__" stays literal. A key may also be a directory (e.g.
// ".ai/skills/foo") and then covers everything under it. No entry = always included.
const knowledge = (bp) => bp.knowledge.enabled;

const hasSecurityDeps = (bp) => buildContext(bp).has.securityDeps;

const P = (name) => (bp) => bp.pieces.includes(name);
const all = (...fs) => (bp) => fs.every((f) => f(bp));
const gitHooks = (bp) => P("doc-guard")(bp) || P("commit-checks")(bp);

export const CONDITIONS = {
  // instructions: entry points, component guides, session orientation, audit
  "AGENTS.md": P("instructions"),
  "CLAUDE.md": P("instructions"),
  "__each_component__": P("instructions"),
  "docs/README.md": P("instructions"),
  ".ai/hooks/session-start.sh": P("instructions"),
  ".ai/hooks/entrypoint-budget.sh": P("instructions"),
  ".ai/skills/audit-repo": P("instructions"),
  ".gemini": all(P("instructions"), (bp) => bp.agents.adapters.includes("gemini")),
  ".cursor": all(P("instructions"), (bp) => bp.agents.adapters.includes("cursor")),
  "PRODUCT.md": (bp) => !!bp.product,
  ".ai/skills/product-guard": (bp) => !!bp.product,
  // doc-guard (entity-docs adds the database-docs skill on top of it)
  ".ai/guards.txt": P("doc-guard"),
  ".ai/hooks/doc-guard.sh": P("doc-guard"),
  ".ai/hooks/commit-guard.sh": P("doc-guard"),
  ".ai/hooks/stop-check.sh": P("doc-guard"),
  ".ai/skills/database-docs": all(P("entity-docs"), (bp) => buildContext(bp).has.db),
  // knowledge (knowledge.enabled is false when the piece is not picked)
  "docs/adr": P("knowledge"),
  "docs/open-questions.md": P("knowledge"),
  ".ai/skills/capture-decision": P("knowledge"),
  "docs/lessons": knowledge,
  ".ai/skills/capture-lesson": knowledge,
  "docs/areas": knowledge,
  ".ai/hooks/knowledge-index.sh": knowledge,
  ".ai/hooks/knowledge-lookup.sh": knowledge,
  ".ai/hooks/oq-check.sh": knowledge,
  ".ai/hooks/knowledge-inject.sh": knowledge,
  ".ai/.gitignore": knowledge,
  // ratchet, commit checks, push guard, finish-task
  ".ai/hooks/ratchet.sh": P("ratchet"),
  ".ai/baseline": P("ratchet"),
  ".ai/hooks/commit-format.sh": P("commit-checks"),
  ".ai/hooks/unicode-guard.sh": P("commit-checks"),
  ".ai/hooks/git": gitHooks,
  ".ai/hooks/install-git-hooks.sh": gitHooks,
  ".ai/hooks/push-guard.sh": P("push-guard"),
  ".ai/skills/finish-task": P("finish-task"),
  ".ai/hooks/pr-check.sh": P("finish-task"),
  ".github/pull_request_template.md": all(P("finish-task"), (bp) => buildContext(bp).has.github),
  ".gitlab/merge_request_templates": all(P("finish-task"), (bp) => buildContext(bp).has.gitlab),
  // security scan hook
  ".ai/hooks/dependency-scan.sh": (bp) => hasSecurityDeps(bp),
  ".ai/dependency-patterns.txt": (bp) => hasSecurityDeps(bp),
  // ci
  ".github": (bp) => buildContext(bp).has.github,
  ".gitlab": (bp) => buildContext(bp).has.gitlab,
  ".gitlab-ci.yml": all(P("ci"), (bp) => buildContext(bp).has.gitlab),
  ".github/workflows": P("ci"),
  ".gitlab/ci": P("ci"),
  ".github/CODEOWNERS": P("ci"),
  ".gitlab/CODEOWNERS": P("ci"),
  ".github/workflows/agent-layer.yml": (bp) => buildContext(bp).has.agentLayer,
  ".gitlab/ci/agent-layer.yml": (bp) => buildContext(bp).has.agentLayer,
  ".github/dependabot.yml": all(P("ci"), (bp) => buildContext(bp).has.depsBot),
  "renovate.json": all(P("ci"), (bp) => { const h = buildContext(bp).has; return h.gitlab && !h.github && h.depsBot; }),
  ".github/workflows/release.yml": (bp) => buildContext(bp).has.release,
  // review skills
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

// .claude/settings.json "hooks" body: events in order, each [matcher | null, hooks]. A hook is a script
// name in .ai/hooks/ (the kit's own) or { command, timeout? } (custom.hooks, used verbatim).
function hooksBlock(events) {
  const cmd = (h) => {
    const command = typeof h === "string" ? `bash "\${CLAUDE_PROJECT_DIR}/.ai/hooks/${h}"` : h.command;
    return `          { "type": "command", "command": ${JSON.stringify(command)}${h.timeout ? `, "timeout": ${h.timeout}` : ""} }`;
  };
  const group = ([matcher, hooks]) => ["      {", ...(matcher ? [`        "matcher": ${JSON.stringify(matcher)},`] : []), '        "hooks": [', hooks.map(cmd).join(",\n"), "        ]", "      }"].join("\n");
  return events.map(([name, groups]) => `    "${name}": [\n${groups.map(group).join(",\n")}\n    ]`).join(",\n");
}

// custom.hooks join the kit group with the same event and matcher, else open their own group (and event).
function addCustomHooks(events, hooks) {
  for (const h of hooks) {
    let ev = events.find(([name]) => name === h.event);
    if (!ev) events.push((ev = [h.event, []]));
    let g = ev[1].find(([matcher]) => (matcher || null) === (h.matcher || null));
    if (!g) ev[1].push((g = [h.matcher || null, []]));
    g[1].push({ command: h.command, timeout: h.timeout });
  }
  return events;
}

export function buildContext(bp) {
  const ciItems = resolveCiItems(bp.ci);
  const components = bp.components.map((c) => ({ ...c, hasDb: !!c.db }));
  const has = {
    github: bp.platforms.includes("github"),
    gitlab: bp.platforms.includes("gitlab"),
    db: components.some((c) => c.hasDb),
    product: !!bp.product,
    remoteAsk: bp.oversight.remote === "ask",
    remoteAuto: bp.oversight.remote === "auto",
    manualTest: bp.oversight.manualTest,
  };
  has.p = Object.fromEntries(bp.pieces.map((x) => [camel(x), true]));
  has.gitHooks = !!(has.p.docGuard || has.p.commitChecks);
  // a CI job needs the CI piece and the piece whose script it runs
  const ciNeeds = { guard: "doc-guard", ratchet: "ratchet", "commit-format": "commit-checks", "pr-check": "finish-task" };
  for (const id of CI_ITEMS) has[id] = has[camel(id)] = has.p.ci === true && ciItems.includes(id) && (!ciNeeds[id] || bp.pieces.includes(ciNeeds[id]));
  has.ratchet = has.ratchet && components.some((c) => c.ratchet && c.ratchet.length); // no entries, no job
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
    // a new repo gets every target from its recipe; an existing one has only the targets it has a tool for
    c.commands = bp.taskRunner.kind === "make"
      ? TOOL_TARGETS.filter((t) => bp.mode === "new" || c.tools[t]).map((t) => `make -C ${shWord(c.path)} ${t}`)
      : ["lint", "typecheck", "test"].filter((t) => c.tools[t]).map((t) => inDir(c.path, c.tools[t]));
    c.conventions = [
      ...(c.packageManager ? [`Packages: ${c.packageManager}`] : []),
      ...(c.db ? [`Database: ${c.db.engine}${c.db.orm ? ` via ${c.db.orm}` : ""}`] : []),
      ...["lint", "format", "typecheck", "test"].filter((t) => c.tools[t]).map((t) => `${t}: \`${c.tools[t]}\``),
      ...(c.conventions || []),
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
  const ciSteps = (has.p.ci ? bp.custom.ciSteps : []).map((s, i) => ({ id: `custom-${i + 1}`, name: JSON.stringify(s.name), glName: JSON.stringify(`custom: ${s.name}`), command: JSON.stringify(s.command) }));
  has.agentLayer = has.guard || has.ratchet || has.commitFormat || has.prCheck || ciSecurity.length > 0 || ciSteps.length > 0;
  const ecosystems = components.map((c) => ({
    name: c.name, language: c.language, packageManager: c.packageManager,
    ecosystem: ECOSYSTEMS[String(c.packageManager || "").toLowerCase()] || LANG_ECOSYSTEMS[String(c.language || "").toLowerCase()],
    directory: c.path === "." ? "/" : `/${c.path}`,
  }));
  const baseBranch = bp.project.baseBranch || "main";
  has.baseBranch = !!bp.project.baseBranch;
  const customTargets = bp.custom.makeTargets.map((t) => ({ ...t, make: mk(t.command), description: t.description || t.command }));
  const targets = [
    ...(has.p.docGuard ? [{ name: "guard", description: `doc co-change rules since BASE (origin/${baseBranch})${has.p.instructions ? " and entry-point budgets" : ""}` }] : []),
    ...(has.p.ratchet ? [{ name: "ratchet", description: "no new findings against .ai/baseline/" }, { name: "ratchet-update", description: "shrink baselines after fixing findings" }] : []),
    ...(bp.knowledge.enabled ? [{ name: "knowledge", description: "rebuild .ai/knowledge-index.txt" }] : []),
    ...(has.p.finishTask ? [{ name: "pr-check", description: "check a PR/MR body: make pr-check PR_BODY=<file>" }] : []),
    ...(has.gitHooks ? [{ name: "hooks-install", description: "install the git hooks" }] : []),
    ...(security.length ? [{ name: "security", description: "every configured security scan" }] : []),
    ...security,
    ...customTargets,
    { name: "agent-help", description: "list the agent-layer targets" },
  ];
  const preBash = [...(has.p.pushGuard ? ["push-guard.sh"] : []), ...(has.p.docGuard ? ["commit-guard.sh"] : [])];
  const events = [
    ["SessionStart", has.p.instructions ? [[null, ["session-start.sh"]]] : []],
    ["PreToolUse", [...(preBash.length ? [["Bash", preBash]] : []), ...(bp.knowledge.enabled ? [["Edit|Write|MultiEdit", ["knowledge-inject.sh"]]] : [])]],
    ["PostToolUse", has.securityDeps ? [["Bash", ["dependency-scan.sh"]]] : []],
    ["Stop", has.p.docGuard ? [[null, ["stop-check.sh"]]] : []],
  ].filter(([, groups]) => groups.length);
  addCustomHooks(events, bp.custom.hooks);
  has.askRemote = has.remoteAsk && !!has.p.pushGuard;
  has.autoRemote = has.remoteAuto && !!has.p.pushGuard;
  has.manualWalk = has.manualTest && !!has.p.finishTask;
  const hookSummary = [
    ...(has.p.instructions ? ["session orientation at start"] : []),
    ...(has.p.pushGuard ? [has.remoteAsk ? "push and PR/MR creation ask first" : "remote actions run without asking", "hook bypasses are denied"] : []),
    ...(has.p.docGuard ? ["`git commit` is blocked on doc debt"] : []),
    ...(bp.knowledge.enabled ? ["editing a file injects its knowledge entries"] : []),
    ...(has.securityDeps ? ["dependency changes run `make security-deps`"] : []),
    ...(has.p.docGuard ? ["stopping is blocked while doc debt is uncommitted"] : []),
    ...bp.custom.hooks.filter((h) => h.description).map((h) => h.description),
  ].join("; ") || "none";
  const productGlobs = guardRules.filter((r) => r.doc === "PRODUCT.md").map((r) => `\`${r.glob}\``).join(", ");
  const lf = (bp.product && bp.product.lookAndFeel) || {};
  return {
    ...bp,
    guardRules,
    baseBranch,
    customRules: bp.custom.rules,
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
    hooksBlock: hooksBlock(events),
    hookSummary,
    openQuestionList: bp.openQuestions.map((q, i) => ({ ...q, id: `OQ-${i + 1}` })),
    productGlobs,
    lookAndFeel: { ...lf, any: Object.values(lf).some((v) => (Array.isArray(v) ? v.length : !!v)) },
    readingOrder: [...(has.product ? ["PRODUCT.md"] : []), "docs/ARCHITECTURE.md", "docs/adr/README.md", "docs/open-questions.md"],
  };
}
