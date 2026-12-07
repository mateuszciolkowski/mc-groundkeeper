import { readFileSync } from "node:fs";
import { validate } from "./schema.mjs";

const schema = JSON.parse(readFileSync(new URL("../schema/blueprint.schema.json", import.meta.url), "utf8"));

const MINIMAL = ["lint", "typecheck", "test", "build"];
const STANDARD = [...MINIMAL, "security-deps", "security-secrets", "security-code", "guard", "ratchet", "commit-format", "pr-check"];
const FULL = [...STANDARD, "deps-bot", "release", "container-image"];

export const CI_ITEMS = FULL;

// Pieces of the agent layer. A blueprint without `pieces` gets all of them (the full setup).
export const PIECES = ["instructions", "doc-guard", "entity-docs", "knowledge", "ratchet", "commit-checks", "push-guard", "finish-task", "ci"];

// security.<kind> = a known tool name (mapped to an invocation that exits non-zero on findings,
// per each tool's docs) or a full command containing a space (used verbatim).
const UV_PIP_AUDIT = 'f="$(mktemp)" && uv export --frozen --format requirements-txt --no-hashes --no-emit-project -o "$f" >/dev/null && uvx pip-audit --no-deps --disable-pip -r "$f"; rc=$?; rm -f "$f"; exit $rc';
export const SECURITY_TOOLS = {
  secrets: { gitleaks: () => "gitleaks git --redact .", trufflehog: () => "trufflehog git file://. --fail" },
  code: { semgrep: () => "semgrep scan --config p/default --error" },
  deps: {
    "pip-audit": (c) => (c.packageManager === "uv" ? UV_PIP_AUDIT : "pip-audit -r requirements.txt"),
    "npm-audit": () => "npm audit",
    "pnpm-audit": () => "pnpm audit",
    govulncheck: () => "govulncheck ./...",
    "cargo-audit": () => "cargo audit",
    "bundler-audit": () => "bundle-audit check --update",
  },
};

// securityCommand(kind, component): shell command or null when the kind is unset.
export function securityCommand(kind, c) {
  const v = c.security && c.security[kind];
  if (!v) return null;
  if (/\s/.test(v)) return v;
  const f = SECURITY_TOOLS[kind][v];
  if (!f) throw new BlueprintError([`components: unknown ${kind} tool "${v}"`]);
  return f(c);
}

export const AGENT_TARGETS = ["guard", "ratchet", "ratchet-update", "knowledge", "pr-check", "hooks-install", "security", "security-deps", "security-secrets", "security-code", "agent-help"];

function semanticErrors(bp) {
  const errors = [];
  bp.components.forEach((c, i) => {
    for (const kind of Object.keys(SECURITY_TOOLS)) {
      const v = c.security && c.security[kind];
      if (v && !/\s/.test(v) && !SECURITY_TOOLS[kind][v]) {
        errors.push(`components[${i}].security.${kind}: unknown tool "${v}"; use one of ${Object.keys(SECURITY_TOOLS[kind]).join(", ")} or a full command`);
      }
    }
  });
  if ((bp.pieces || []).includes("entity-docs") && !bp.components.some((c) => c.db)) {
    errors.push("pieces: entity-docs needs a component with db.engine (the database whose entities get docs)");
  }
  // rendered into a Makefile and shell commands: a plain branch name only
  if (bp.project.baseBranch !== undefined && !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(bp.project.baseBranch)) {
    errors.push("project.baseBranch: must be a plain branch name (letters, digits, . _ / -)");
  }
  const custom = bp.custom || {};
  const oneLine = (v, at) => { if (/[\r\n]/.test(v)) errors.push(`${at}: must be one line`); };
  (custom.rules || []).forEach((r, i) => oneLine(r, `custom.rules[${i}]`));
  bp.components.forEach((c, i) => (c.conventions || []).forEach((r, j) => oneLine(r, `components[${i}].conventions[${j}]`)));
  (custom.hooks || []).forEach((h, i) => {
    if (!/^[A-Z][A-Za-z]+$/.test(h.event)) errors.push(`custom.hooks[${i}].event: must be a Claude Code hook event name such as PreToolUse`);
    oneLine(h.command, `custom.hooks[${i}].command`);
    if (h.description) oneLine(h.description, `custom.hooks[${i}].description`);
    if (h.timeout !== undefined && h.timeout < 1) errors.push(`custom.hooks[${i}].timeout: must be at least 1 (seconds)`);
  });
  (custom.keep || []).forEach((k, i) => {
    const norm = k.replace(/\\/g, "/");
    if (norm.startsWith("/") || norm.split("/").includes("..")) errors.push(`custom.keep[${i}]: must be a path inside the repo`);
  });
  const seen = new Set();
  ((bp.custom && bp.custom.makeTargets) || []).forEach((t, i) => {
    const at = `custom.makeTargets[${i}]`;
    if (!/^[a-z][a-z0-9-]*$/.test(t.name)) errors.push(`${at}.name: must match ^[a-z][a-z0-9-]*$`);
    else if (AGENT_TARGETS.includes(t.name)) errors.push(`${at}.name: "${t.name}" is a built-in agent.mk target`);
    else if (seen.has(t.name)) errors.push(`${at}.name: duplicate "${t.name}"`);
    seen.add(t.name);
    if (/[\r\n]/.test(t.command)) errors.push(`${at}.command: must be one line`);
    if (t.description && /[\r\n]/.test(t.description)) errors.push(`${at}.description: must be one line`);
  });
  return errors;
}

export class BlueprintError extends Error {
  constructor(errors) {
    super(`Invalid blueprint:\n  ${errors.join("\n  ")}`);
    this.name = "BlueprintError";
    this.errors = errors;
  }
}

export function resolveCiItems(ci) {
  if (ci.package === "custom") return ci.items;
  return { minimal: MINIMAL, standard: STANDARD, full: FULL }[ci.package].slice();
}

export function loadBlueprint(path) {
  let bp;
  try {
    bp = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new BlueprintError([`(root): cannot read JSON from ${path}: ${e.message}`]);
  }
  const errors = validate(schema, bp);
  if (!errors.length) {
    if (bp.ci.package === "custom" && !bp.ci.items) errors.push("ci.items: is required when ci.package is custom");
    if (bp.ci.package !== "custom" && bp.ci.items) errors.push(`ci.items: only used when ci.package is custom (package "${bp.ci.package}" ignores it); to add an item, switch to custom with the full item list, or raise the package`);
    if (bp.taskRunner.kind === "other" && !bp.taskRunner.delegate) errors.push("taskRunner.delegate: is required when taskRunner.kind is other");
    if (bp.taskRunner.kind === "make" && bp.taskRunner.delegate) errors.push("taskRunner.delegate: only allowed when taskRunner.kind is other");
    errors.push(...semanticErrors(bp));
  } else if (bp && bp.ci && bp.ci.package === "custom" && !bp.ci.items) {
    errors.push("ci.items: is required when ci.package is custom");
  }
  if (errors.length) throw new BlueprintError(errors);
  const pieces = new Set(bp.pieces || PIECES);
  if (pieces.has("entity-docs")) pieces.add("doc-guard"); // entity docs are enforced by the doc guard
  bp.pieces = PIECES.filter((p) => pieces.has(p));
  bp.knowledge = { enabled: true, ...bp.knowledge };
  if (!pieces.has("knowledge")) bp.knowledge.enabled = false;
  bp.agents = { adapters: [], skills: [], reviewLenses: [], ...bp.agents };
  bp.oversight = { remote: "ask", manualTest: true, ...bp.oversight };
  bp.guards = { coChange: [], ...bp.guards };
  bp.openQuestions = bp.openQuestions || [];
  bp.custom = { makeTargets: [], ciSteps: [], docs: [], skills: [], rules: [], hooks: [], keep: [], ...bp.custom };
  return bp;
}
